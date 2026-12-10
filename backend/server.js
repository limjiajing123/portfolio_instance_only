require('dotenv').config();
const sendDiscordAlert = require("./discordAlertApiFail.js");

console.log("NODE_ENV =", process.env.NODE_ENV);

// Only patch axios mock in test mode
if (process.env.NODE_ENV === "test") {
  console.log("Running in test mode: axios is mocked");
  require('./axiosMock.js');

  // Mock native fetch for LiteLLM calls
  global.fetch = async (url, options) => {
    if (url.includes('litellm')) {
      return {
        ok: true,
        json: async () => ({
          choices: [{
            finish_reason: 'stop',
            message: {
              content: 'This is a mocked response from LiteLLM ✅',
              tool_calls: null
            }
          }]
        })
      };
    }
    return globalThis.fetch(url, options);
  };
}

const express = require('express');
const axios = require('axios');
const cors = require('cors');
const redisClient = require('./redis');

const app = express();
const port = 5000;

const corsOptions = {
  origin: ['https://www.limjiajing.com'],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

console.log("Server starting...");
console.log("NODE_ENV:", process.env.NODE_ENV || "not set");
console.log("GEMINI API Key:", process.env.GEMINI_API_KEY ? "Loaded" : "Not Found");
console.log("OpenRouter API Key (fallback):", process.env.OPENROUTER_API_KEY ? "Loaded" : "Not Found");

// LiteLLM helper using native fetch (Node v18+)
async function litellmChat(body) {
  const response = await fetch('http://litellm:4000/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer dummy'
    },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LiteLLM ${response.status}: ${err}`);
  }
  return response.json();
}

// MCP Client helpers

async function getMCPTools() {
  if (process.env.NODE_ENV === 'test') {
    return [{
      type: 'function',
      function: {
        name: 'get_contact',
        description: "Get Jia Jing's contact information",
        parameters: { type: 'object', properties: {} }
      }
    }];
  }

  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');

  const transport = new StreamableHTTPClientTransport(
    new URL('http://mcp-server:8000/mcp')
  );
  const client = new Client({ name: 'portfolio-backend', version: '1.0.0' });
  await client.connect(transport);
  const { tools } = await client.listTools();
  await client.close();

  return tools.map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema
        ? JSON.parse(JSON.stringify(tool.inputSchema))
        : { type: 'object', properties: {} }
    }
  }));
}

async function callMCPTool(toolName, args) {
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');

  const transport = new StreamableHTTPClientTransport(
    new URL('http://mcp-server:8000/mcp')
  );
  const client = new Client({ name: 'portfolio-backend', version: '1.0.0' });
  await client.connect(transport);
  const result = await client.callTool({ name: toolName, arguments: args });
  await client.close();
  return result.content[0].text;
}

// Gemini flash-lite-preview sometimes emits a `tool_code` block as plain TEXT
// instead of a structured tool_call. Parse it back into a tool call so the
// tool loop still fires. Handles:
//   ```tool_code\n[get_skills(params={})]\n```
//   [search_portfolio_semantic(params={"query": "his AI work"})]
//   search_portfolio(query="AI")
function parseToolCode(content, tools) {
  if (!content || typeof content !== 'string') return null;
  let text = content.trim();

  const fence = text.match(/```[a-zA-Z_]*\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();

  const call = text.match(/\[?\s*([a-zA-Z_]\w*)\s*\(([\s\S]*?)\)\s*\]?/);
  if (!call) return null;

  const name = call[1];
  const known = tools.some(t => t.function && t.function.name === name);
  if (!known) return null;

  let args = {};
  const argStr = (call[2] || '').trim();
  if (argStr) {
    const dict = argStr.match(/\{[\s\S]*\}/);
    if (dict) {
      try { args = JSON.parse(dict[0].replace(/'/g, '"')); } catch (e) { args = {}; }
    } else {
      const kw = argStr.match(/["']([^"']+)["']/);
      if (kw) args = { query: kw[1] };
    }
  }
  if (args && typeof args.params === 'object') args = args.params;
  return { name, args };
}
// Chat endpoint

app.post('/api/chat', async (req, res) => {
  const { message } = req.body;

  if (!message) {
    return res.status(400).json({ error: 'Message is required' });
  }

  try {
    const cachedResponse = await redisClient.get(message);
    if (cachedResponse) {
      console.log('Returning cached response');
      return res.json({ botResponse: cachedResponse });
    }

    const tools = await getMCPTools();
    console.log(`Loaded ${tools.length} MCP tools`);

    const messages = [
      {
        role: 'system',
        content: `You are an AI assistant for Lim Jia Jing's personal portfolio website at limjiajing.com.
                  Jia Jing is a male software engineer from Singapore who graduated from NTU.
                  Always refer to Jia Jing using he/him pronouns.
                  Use the available tools to fetch accurate information about Jia Jing.
                  Always use tools to answer questions — never guess.
                  Format responses as plain conversational text — no bullet points, no markdown, no asterisks.
                  Keep answers concise and friendly.`
      },
      { role: 'user', content: message }
    ];

    // First LLM call - with tools
    const firstData = await litellmChat({ model: 'portfolio-default', messages, tools });
    const firstChoice = firstData.choices[0];
    console.log('First response finish_reason:', firstChoice.finish_reason);
    console.log('First response tool_calls:', firstChoice.message.tool_calls ? 'yes' : 'none');

      // Recover a tool_code text block into a structured call if needed
    let toolCalls = firstChoice.message.tool_calls;
    if (!toolCalls || toolCalls.length === 0) {
      const parsed = parseToolCode(firstChoice.message.content, tools);
      if (parsed) {
        console.log(`Recovered tool_code call: ${parsed.name}`, parsed.args);
        toolCalls = [{
          id: 'toolcode_0',
          type: 'function',
          function: { name: parsed.name, arguments: JSON.stringify(parsed.args) }
        }];
      }
    }

    // Direct response - no tool call (and nothing recoverable)
    if (!toolCalls || toolCalls.length === 0) {
      const botReply = firstChoice.message.content;
      if (!botReply) {
        console.log('LLM returned null with no tool calls');
        return res.status(500).json({ error: 'No response from AI' });
      }
      await redisClient.set(message, botReply, { EX: 3600 });
      return res.json({ botResponse: botReply });
    }

    // Tool call path
    const toolCall = toolCalls[0];
    const toolName = toolCall.function.name;
    const toolArgs = JSON.parse(toolCall.function.arguments || '{}');
    console.log(`MCP tool called: ${toolName}`, toolArgs);

    const toolResult = await callMCPTool(toolName, toolArgs);
    console.log(`Tool result preview: ${String(toolResult).substring(0, 100)}`);

    messages.push({
      role: 'assistant',
      content: null,
       tool_calls: toolCalls.map(tc => ({
        id: tc.id,
        type: tc.type,
        function: { name: tc.function.name, arguments: tc.function.arguments }
      }))
    });

    messages.push({
      role: 'tool',
      tool_call_id: toolCall.id,
      content: typeof toolResult === 'string' ? toolResult : JSON.stringify(toolResult)
    });

    const secondData = await litellmChat({ model: 'portfolio-default', messages });
    const botReply = secondData.choices[0].message.content;

    if (!botReply) {
      console.log('Second LLM returned null:', JSON.stringify(secondData.choices[0]));
      return res.status(500).json({ error: 'No response from AI' });
    }

    const botReplyStr = typeof botReply === 'string' ? botReply : JSON.stringify(botReply);
    await redisClient.set(message, botReplyStr, { EX: 3600 });
    return res.json({ botResponse: botReplyStr });

  } catch (error) {
    console.error('Error interacting with LiteLLM:', error.message);
    console.error('Stack:', error.stack);
    sendDiscordAlert(error, message).catch(e =>
    console.error("Failed to send Discord alert:", e.message));
    res.status(500).json({ error: 'Something went wrong' });
  }
});
// Health check

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Server running on port ${port}`);
});