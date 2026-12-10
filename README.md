# AI-Powered Portfolio Chatbot

> Full-stack AI engineering project demonstrating Model Context Protocol (MCP), a production RAG pipeline, LiteLLM gateway, LangFuse observability, and automated CI/CD. Containerized and deployed on a self-managed Vultr VPS (migrated from AWS EC2 with zero downtime).

**Live site:** [limjiajing.com](https://www.limjiajing.com) · **Author:** [Lim Jia Jing](https://www.linkedin.com/in/limjiajing123)

---

## What this project is

A personal portfolio website with an AI chatbot that answers questions about my background, skills, and experience. Built not just as a portfolio showcase, but as a real-world AI engineering system — with tool-augmented inference, a hybrid RAG pipeline for semantic questions, observability, caching, and a three-layer CI/CD pipeline.

> **Claude Certified Architect Foundation** — Score: 983/1000

---

## Architecture

```
User (Browser)
      │
      ▼
React Frontend (Nginx · port 82)
      │  HTTPS via reverse proxy
      ▼
Node.js / Express Backend (port 5000)
      │              │               │
      ▼              ▼               ▼
MCP Server      LiteLLM           Redis
(Python,        Gateway           Cache
 10 tools)      (port 4000)
 port 8000           │
      │        ┌──────┴──────────┐
      │        ▼                 ▼
      │    Gemini AI         OpenRouter
      │    (primary)         (fallback)
      │        │
      │        ▼
      │    LangFuse
      │  (observability)
      ▼
RAG semantic search tool
      ├──▶ Cohere embeddings (query vectorization)
      ├──▶ Pinecone (vector search)
      ├──▶ BM25 (local keyword search)
      └──▶ Cohere rerank (cross-encoder reranking)

All services containerized · Vultr VPS · Cloudflare DNS · GitHub Actions CI/CD
```

---

## How the AI chatbot works

The chatbot uses a **two-stage inference pattern** via Model Context Protocol (MCP):

### Why MCP instead of context injection?

Traditional approach: dump the entire knowledge base into every prompt — wasteful, expensive, and imprecise.

MCP approach: define specific tools. Gemini selects only the relevant tool and fetches precise data. Fewer tokens, higher accuracy, scales cleanly as portfolio data grows.

### Stage 1 — Tool selection

```
User: "what is jia jing's current job?"
              │
              ▼
    First Gemini call
    (receives list of 10 MCP tools)
              │
              ▼
    Gemini decides: call get_experience()
```

### Stage 2 — Response generation

```
    MCP server executes get_experience()
    Returns: raw work history JSON
              │
              ▼
    Second Gemini call
    (summarises tool result into natural language)
              │
              ▼
    "Jia Jing currently works at Cognizant/UOB
     as a Test Automation Software Analyst..."
```

### Two kinds of search

The chatbot has two complementary retrieval tools, and Gemini chooses based on the question:

| Question type | Tool used | How it works |
|---|---|---|
| Specific ("what's his email") | structured tools | direct lookup from structured data |
| Exact term ("has he used Docker") | `search_portfolio` | keyword matching |
| Open-ended ("what makes him unique") | `search_portfolio_semantic` | RAG pipeline |

RAG is encapsulated as one MCP tool rather than replacing the others — combining the precision of structured tools with the flexibility of semantic search.

---

## The RAG pipeline

The `search_portfolio_semantic` tool runs a production-grade retrieve-then-rerank pipeline:

```
Query
  │
  ▼
HYBRID RETRIEVAL (wide net)
  ├─ BM25 keyword search (local)      catches exact term matches
  └─ Cohere embeddings + Pinecone     catches semantic matches
        │
        ▼  weighted fusion (40% keyword / 60% semantic), top 6
  │
  ▼
RERANKING (precise)
  Cohere rerank (cross-encoder) scores query against each candidate
        │
        ▼  top 3 most relevant chunks
  │
  ▼
Returned to Gemini for answer generation
```

### Why hosted services (Cohere + Pinecone)?

The pipeline uses hosted APIs rather than local ML models. This is a deliberate resource decision — the production server is a 1GB Vultr VPS already running five containers, with limited free RAM. Local embedding and reranking models would need ~250MB that isn't available. Hosting them externally keeps the chatbot deployable while demonstrating the same architecture.

### Retrieval evaluation

Measured on a 12-query labelled test set:

| Metric | Semantic Only | Hybrid | Hybrid + Rerank |
|---|---|---|---|
| Hit Rate | 83% | 92% | **100%** |
| MRR | 0.750 | 0.556 | **0.806** |

Each stage measurably improved retrieval. Hybrid search caught exact-match queries that pure embeddings missed; reranking fixed the ranking quality that hybrid alone degraded. Measuring multiple metrics revealed what a single metric would have hidden.

---

## MCP Tools (10 total)

| Tool | Returns |
|---|---|
| `get_contact` | Email, phone, LinkedIn, website |
| `get_summary` | Professional summary |
| `get_education` | NTU degree, coursework |
| `get_experience` | Full work history with responsibilities |
| `get_projects` | Projects with tech stack and highlights |
| `get_skills` | Languages, frameworks, cloud, AI/ML, testing |
| `get_achievements` | Awards and certifications |
| `get_leadership` | Leadership and co-curricular roles |
| `search_portfolio` | Keyword search across all portfolio data |
| `search_portfolio_semantic` | RAG semantic search (hybrid + rerank) |

---

## Tech stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React, Styled Components, Nginx | Portfolio UI |
| Backend | Node.js, Express.js | Chat API, orchestration |
| MCP Server | Python, FastMCP | 10 portfolio tools via Streamable HTTP |
| LLM Gateway | LiteLLM | Provider-agnostic routing and fallback |
| Primary LLM | Gemini AI (free tier) | Two-stage inference |
| Fallback LLM | OpenRouter | Automatic failover on rate limits |
| RAG embeddings | Cohere `embed-english-v3.0` | Query and document vectorization |
| Vector DB | Pinecone | Semantic vector search |
| Keyword search | BM25 (`rank_bm25`) | Exact-term matching in hybrid search |
| Reranking | Cohere `rerank-english-v3.0` | Cross-encoder relevance scoring |
| Cache | Redis | Response caching (~40% latency improvement) |
| Observability | LangFuse | Token usage, latency, cost, error tracking |
| Containers | Docker, Docker Compose | All services containerized |
| Registry | GitHub Container Registry (GHCR) | Private container image storage |
| Hosting | Vultr Cloud Compute (VPS) | Production deployment |
| DNS | Cloudflare (DNS-only) | Domain name management |
| SSL | Let's Encrypt + Certbot | Auto-renewing HTTPS certificates |
| CI/CD | GitHub Actions | Automated testing and deployment |
| Reverse Proxy | Nginx | HTTPS, routing |
| Alerts | Discord Webhooks | API error notifications with cooldown |

---

## CI/CD pipeline

```
Push to preproduction branch
          │
          ▼
┌──────────────────────────────────┐
│        GitHub Actions CI         │
│                                  │
│  Step 1 — Unit tests             │
│  • LiteLLM and MCP mocked        │
│  • Tests backend logic only      │
│  • Deterministic, always pass    │
│                                  │
│  Step 2 — MCP integration tests  │
│  • Real Python MCP server        │
│  • Verifies tools return         │
│    correct data                  │
│  • No LLM involved               │
│                                  │
│  Step 3 — Smoke tests            │
│  • Health checks all services    │
│  • Backend, LiteLLM, MCP, Redis  │
└──────────────────────────────────┘
          │ all pass
          ▼
   Merge / push to main branch
          │
          ▼
┌──────────────────────────────────┐
│       Deploy Workflow            │
│  • Build Docker images           │
│  • Push to GitHub Container Reg.  │
│  • SSH into Vultr VPS            │
│  • git pull + docker compose pull │
│  • Restart containers            │
└──────────────────────────────────┘
          │
          ▼
   Discord notification
   (success or failure)
```

### Why mocked LLM tests in CI?

LLM calls are non-deterministic and rate-limited — they make unreliable CI tests. Unit tests mock the LLM to test whether the backend *handles* a successful response correctly. MCP integration tests verify tool correctness without any LLM involvement. Only deterministic tests run in CI.

The RAG tool degrades gracefully in CI: without Cohere/Pinecone keys, `search_portfolio_semantic` returns a fallback message and the other tools are unaffected, so tests pass without exposing secrets to CI.

---

## LangFuse observability

Every LLM call is tracked automatically via LiteLLM's native LangFuse callback integration:

- Full prompt and response for every request
- Token usage and estimated cost per call
- Latency breakdown across both Gemini calls
- Error tracking with stack traces
- Usage trends over time

Enabled by adding `success_callback: ["langfuse"]` and `failure_callback: ["langfuse"]` to `litellm_config.yaml` — no code changes required.

---

## Folder structure

```
portfolio_instance_only/
│
├── backend/
│   ├── server.js                 # Main Express server, MCP client, LiteLLM calls
│   ├── redis.js                  # Redis client setup
│   ├── discordAlertApiFail.js    # Discord webhook alerts
│   ├── axiosMock.js              # Axios mock for unit tests
│   ├── package.json
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Chatbot/          # AI chatbot UI component
│   │   │   └── UI/               # Shared UI components
│   │   ├── pages/
│   │   └── App.js
│   ├── package.json
│   └── Dockerfile
│
├── mcp-server/
│   ├── server.py                 # FastMCP server with 10 portfolio tools
│   ├── portfolio_data.py         # Answer-style content for the RAG pipeline
│   ├── index_documents.py        # One-time script to index data into Pinecone
│   ├── requirements.txt
│   └── Dockerfile
│
├── tests/
│   ├── smoke_test.py             # Health checks for all services
│   ├── test_backend.py           # Unit tests (mocked LLM)
│   ├── test_mcp.py               # MCP integration tests
│   └── test_frontend.py
│
├── .github/workflows/
│   ├── preprod.yml               # CI: test pipeline
│   └── deploy.yml                # CD: build → GHCR → SSH deploy to Vultr
│
├── docker-compose.yml            # Full production stack (5 services; builds from source / pulls GHCR)
├── docker-compose.preprod.yml    # Preprod test environment
├── litellm_config.example.yaml   # LiteLLM config template
└── deploy.sh                     # Legacy AWS EC2 deploy script (superseded by compose + CI)
```

---

## Local setup

### Prerequisites
- Docker and Docker Compose
- Gemini API key — free at [aistudio.google.com](https://aistudio.google.com)
- OpenRouter API key — free at [openrouter.ai](https://openrouter.ai)
- Cohere API key — free at [cohere.com](https://cohere.com)
- Pinecone API key — free at [pinecone.io](https://pinecone.io)
- LangFuse account — free at [cloud.langfuse.com](https://cloud.langfuse.com)

### 1. Clone the repo
```bash
git clone https://github.com/limjiajing123/portfolio_instance_only.git
cd portfolio_instance_only
```

### 2. Set up LiteLLM config
```bash
cp litellm_config.example.yaml litellm_config.yaml
# Add your API keys to litellm_config.yaml
```

### 3. Set environment variables
Create a `.env` file in the root:
```env
GEMINI_API_KEY=your_gemini_key
OPENROUTER_API_KEY=your_openrouter_key
DISCORD_WEBHOOK_URL=your_webhook_url
COHERE_API_KEY=your_cohere_key
PINECONE_API_KEY=your_pinecone_key
LANGFUSE_SECRET_KEY=your_langfuse_secret
LANGFUSE_PUBLIC_KEY=your_langfuse_public
LANGFUSE_HOST=https://cloud.langfuse.com
```

### 4. Index portfolio data into Pinecone (run once)
```bash
cd mcp-server
python index_documents.py
cd ..
```

### 5. Start all services
```bash
docker compose up -d --build
```

### 6. Test
```bash
# Health check
curl http://localhost:5000/health

# Test a structured-tool question
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "what is jia jing email?"}'

# Test a semantic (RAG) question
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "what makes jia jing unique as an engineer?"}'
```

### Local service ports
| Service | Port |
|---|---|
| Frontend | http://localhost:82 |
| Backend | http://localhost:5000 |
| MCP Server | http://localhost:8000 |
| LiteLLM | http://localhost:4000 |
| Redis | redis://localhost:6379 |

---

## Key engineering decisions

### Why LiteLLM instead of calling Gemini directly?
Vendor lock-in avoidance. LiteLLM provides a single OpenAI-compatible interface. Switching from Gemini to Claude or Llama requires changing one line in a config file. It also handles automatic fallback routing when Gemini hits rate limits.

### Why MCP instead of context injection?
Token efficiency and precision. Injecting the full portfolio as context on every request wastes tokens. MCP lets Gemini fetch only the data relevant to each question — reducing cost and improving answer accuracy.

### Why RAG as an MCP tool rather than replacing MCP?
Structured tools stay precise for specific lookups; the RAG tool adds flexibility for open-ended questions. Gemini chooses which to call. RAG complexity is encapsulated behind the same MCP interface as everything else — the rest of the system doesn't know or care that one tool uses RAG internally.

### Why hosted RAG services (Cohere + Pinecone)?
The 1GB EC2 instance can't fit local embedding and reranking models alongside five containers. Hosting them externally is the right resource tradeoff for this deployment, and mirrors how production systems separate model serving from application logic.

### Why answer-style RAG content?
Source content is phrased the way answers are phrased, not as resume entries — "Jia Jing currently works as..." instead of "Work Experience:". This dramatically improved retrieval relevance by matching how questions are actually asked.

### Why Redis caching?
The same question asked twice does not need two LLM calls. Redis caches responses with a 1-hour TTL, reducing API costs and improving response latency by approximately 40%.

### Why not ECS or EKS for production?
Intentional choice to learn deployment fundamentals. Understanding what managed services abstract away makes you a better engineer. The self-managed VPS approach — Docker Compose on a Linux box, host Nginx, Let's Encrypt, and a CI pipeline that SSHes in to deploy — teaches networking, SSL, container orchestration, and deployment directly. Managed platforms (ECS) were explored during earlier phases of the project.

### Why migrate from AWS to Vultr?
Once the AWS free tier lapsed, the EC2 + Elastic IP + ECR + Route 53 stack ran ~$18–24/month for a personal project. I migrated the entire five-container stack to a $5/month Vultr VPS with **zero downtime**:
- **Registry:** AWS ECR → GitHub Container Registry (GHCR), building images in CI instead of on the 1GB box (which can't build the React bundle without running out of memory)
- **DNS:** Route 53 → Cloudflare (DNS-only / grey-cloud), leaving the on-box Let's Encrypt cert untouched
- **SSL:** copied the existing Let's Encrypt certs across before cutover, so HTTPS had zero re-issue and zero downtime
- **Deploy:** replaced ECR pulls + a hand-rolled `deploy.sh` with a single Docker Compose stack and a CI pipeline that SSHes in to `git pull` and restart

AWS kept serving throughout; DNS was cut over only after verifying the new box end-to-end, with the old A record kept as an instant rollback.

---

## Hardest bugs fixed

**MCP SDK ESM/CommonJS incompatibility — `ERR_REQUIRE_ASYNC_MODULE`**

The backend crashed on startup because the MCP SDK (`@modelcontextprotocol/sdk`) uses ESM modules with top-level `await`, which CommonJS `require()` cannot load synchronously. The error message looked like a URL format issue — misleading and hard to trace.

Fix: switched from `require()` to dynamic `await import()` inside the MCP client functions, and pinned compatible versions between the Python server (`mcp==1.9.0`) and Node.js client (`@modelcontextprotocol/sdk@1.10.0`). They need to speak the same MCP protocol version.

**Lesson:** Error messages from module loaders are often symptoms, not root causes. Always check SDK changelogs when upgrading. Pin exact versions in production.

**Dependency drift on rebuild — `ImportError: cannot import name 'eval_type_backport'`**

Surfaced during the Vultr migration. The MCP server's `requirements.txt` pinned `mcp` and `langchain` but left `pydantic` and several transitive dependencies unpinned. The original image happened to resolve `pydantic 2.13.4`; a fresh CI rebuild months later pulled a newer `pydantic` that had moved the internal symbol `mcp 1.9.0` imports — crash-looping the container on startup. The old AWS image kept working only because its dependencies were frozen at build time.

Fix: captured the exact working versions from the still-running container (`pip freeze`) and committed a fully-pinned lockfile.

**Lesson:** pin *everything* for reproducible builds. "Works in my current image" is not the same as "builds identically tomorrow."

**Preview model emitting `tool_code` instead of structured tool calls**

Also surfaced during migration. After re-enabling the 10th MCP tool, the chatbot leaked ```tool_code blocks instead of calling tools — but only on a fresh build, not the older deployed image. The preview model (`gemini-3.1-flash-lite-preview`) reacted to the larger tool set by *describing* calls as Python-style text rather than emitting structured `tool_calls`, which LiteLLM then passed straight through. Isolating it meant ruling out schema issues, caching, and model fallback by comparing a never-before-asked (uncached) question against the old deployment.

Fix: a small parser in the backend that recovers a `tool_code` text block into a structured tool call, so the tool loop still fires — making the integration robust to the model's quirk.

**Lesson:** preview/lite models have rough edges; make the orchestration layer tolerant rather than assuming clean structured output.

---

## What I'd build next

- **Streaming responses** — stream Gemini output token by token for better perceived latency
- **Latency instrumentation** — measure each stage, then optimize the actual bottleneck
- **LangFuse evals** — automated scoring of response quality (LLM-as-judge), not just logging
- **Cache key normalization** — catch more cache hits by normalizing query phrasing
- **Blue-green deploys** — deploy to a parallel container set and switch only after health checks pass, for truly zero-downtime releases
- **Cloudflare proxy + origin certs** — enable CDN caching and DDoS protection, hiding the origin IP

---

## Author

**Lim Jia Jing** — Software Engineer, Singapore

- Email: limjiajing123@gmail.com
- LinkedIn: [linkedin.com/in/limjiajing123](https://www.linkedin.com/in/limjiajing123)
- Website: [limjiajing.com](https://limjiajing.com)

---

*Built entirely from scratch — no boilerplate AI project templates.*