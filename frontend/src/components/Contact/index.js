import React from 'react'
import styled from 'styled-components'
import { useRef } from 'react';
import emailjs from '@emailjs/browser';
import { Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button } from '@mui/material';
import { Bio } from '../../data/constants';

const Container = styled.div`
display: flex;
flex-direction: column;
justify-content: center;
position: relative;
z-index: 1;
align-items: center;
@media (max-width: 960px) {
    padding: 0px;
}
`

const Wrapper = styled.div`
position: relative;
display: flex;
justify-content: space-between;
align-items: center;
flex-direction: column;
width: 100%;
max-width: 1350px;
padding: 0px 0px 80px 0px;
gap: 12px;
@media (max-width: 960px) {
    flex-direction: column;
}
`

const Title = styled.div`
font-size: 42px;
text-align: center;
font-weight: 600;
margin-top: 20px;
  color: ${({ theme }) => theme.text_primary};
  @media (max-width: 768px) {
      margin-top: 12px;
      font-size: 32px;
  }
`;

const Desc = styled.div`
    font-size: 18px;
    text-align: center;
    max-width: 600px;
    color: ${({ theme }) => theme.text_secondary};
    @media (max-width: 768px) {
        margin-top: 12px;
        font-size: 16px;
    }
`;


const ContactForm = styled.form`
  width: 95%;
  max-width: 600px;
  display: flex;
  flex-direction: column;
  background-color: ${({ theme }) => theme.card};
  padding: 32px;
  border-radius: 16px;
  box-shadow: rgba(23, 92, 230, 0.15) 0px 4px 24px;
  margin-top: 28px;
  gap: 12px;
`

const ContactTitle = styled.div`
  font-size: 24px;
  margin-bottom: 6px;
  font-weight: 600;
  color: ${({ theme }) => theme.text_primary};
`

const ContactInput = styled.input`
  flex: 1;
  background-color: transparent;
  border: 1px solid ${({ theme }) => theme.text_secondary};
  outline: none;
  font-size: 18px;
  color: ${({ theme }) => theme.text_primary};
  border-radius: 12px;
  padding: 12px 16px;
  &:focus {
    border: 1px solid ${({ theme }) => theme.primary};
  }
`

const ContactInputMessage = styled.textarea`
  flex: 1;
  background-color: transparent;
  border: 1px solid ${({ theme }) => theme.text_secondary};
  outline: none;
  font-size: 18px;
  color: ${({ theme }) => theme.text_primary};
  border-radius: 12px;
  padding: 12px 16px;
  &:focus {
    border: 1px solid ${({ theme }) => theme.primary};
  }
`

// const ContactButton = styled.input`
//   width: 100%;
//   text-decoration: none;
//   text-align: center;
//   background: hsla(271, 100%, 50%, 1);
//   background: linear-gradient(225deg, hsla(271, 100%, 50%, 1) 0%, hsla(294, 100%, 50%, 1) 100%);
//   background: -moz-linear-gradient(225deg, hsla(271, 100%, 50%, 1) 0%, hsla(294, 100%, 50%, 1) 100%);
//   background: -webkit-linear-gradient(225deg, hsla(271, 100%, 50%, 1) 0%, hsla(294, 100%, 50%, 1) 100%);
//   padding: 13px 16px;
//   margin-top: 2px;
//   border-radius: 12px;
//   border: none;
//   color: ${({ theme }) => theme.text_primary};
//   font-size: 18px;
//   font-weight: 600;
// `

const StyledButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  text-decoration: none;
  text-align: center;
  background: linear-gradient(225deg, hsla(271, 100%, 50%, 1) 0%, hsla(294, 100%, 50%, 1) 100%);
  padding: 13px 16px;
  margin-top: 2px;
  border-radius: 12px;
  border: none;
  color: ${({ theme }) => theme.text_primary};
  font-size: 18px;
  font-weight: 600;
  cursor: pointer;
  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const Spinner = styled.div`
  border: 3px solid ${({ theme }) => theme.text_primary};
  border-top: 3px solid transparent;
  border-radius: 50%;
  width: 18px;
  height: 18px;
  animation: spin 0.8s linear infinite;
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
`;


const Contact = () => {

  //hooks
  const [open, setOpen] = React.useState(false);         // ✅ Snackbar state
  const [errorOpen, setErrorOpen] = React.useState(false);  // Pop-up shown when sending fails
  const [isSending, setIsSending] = React.useState(false); // ✅ Spinner state
  const [isSent, setIsSent] = React.useState(false);       // ✅ Sent! state  
  const form = useRef();

  const handleSubmit = (e) => {
    e.preventDefault();
    setIsSending(true); // ✅ Start loading spinner

    emailjs.sendForm('service_bxbf90g', 'template_f3evmaf', form.current, 'LH06EkSS-wUSB1kg6')
      .then((result) => {
        setOpen(true);
        setIsSending(false); // ✅ Stop spinner
        setIsSent(true);     // ✅ Show "Sent!"
        form.current.reset();


// ✅ Reset to "Send" after 3s
        setTimeout(() => {
          setIsSent(false);
        }, 3000);
      }, (error) => {
        // Keep the form contents so the visitor doesn't lose their message.
        console.error('EmailJS send failed:', error?.status, error?.text);
        setIsSending(false);
        setErrorOpen(true);
      });
  }
  



  return (
    <Container id ="contact">
      <Wrapper>
        <Title>Contact</Title>
        <Desc>Feel free to reach out to me for any questions or opportunities!</Desc>
        <ContactForm ref={form} onSubmit={handleSubmit}>
          <ContactTitle>Email Me 🚀</ContactTitle>
          <ContactInput placeholder="Your Email" name="from_email" />
          <ContactInput placeholder="Your Name" name="from_name" />
          <ContactInput placeholder="Subject" name="subject" />
          <ContactInputMessage placeholder="Message" rows="4" name="message" />
          <StyledButton type="submit" disabled={isSending || isSent}>
                {isSending ? (
                  <>
                    <Spinner />
                    Sending...
                  </>
                ) : isSent ? (
                  'Sent!'
                ) : (
                  'Send'
                )}
        </StyledButton>
        </ContactForm>
        <Snackbar
            open={open}
            autoHideDuration={6000}
            onClose={() => setOpen(false)}
          anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
          >
        <Alert onClose={() => setOpen(false)} severity="success" sx={{ width: '100%' }}>
          Email sent successfully!
        </Alert>
</Snackbar>
        <Dialog
          open={errorOpen}
          onClose={() => setErrorOpen(false)}
          aria-labelledby="send-error-title"
          aria-describedby="send-error-text"
        >
          <DialogTitle id="send-error-title">Message not sent 😕</DialogTitle>
          <DialogContent>
            <DialogContentText id="send-error-text">
              Sorry, something went wrong and your message couldn't be sent.
              Your message is still in the form, so you can try again later,
              or reach me directly on LinkedIn instead.
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setErrorOpen(false)}>Close</Button>
            <Button
              variant="contained"
              href={Bio.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setErrorOpen(false)}
            >
              Message me on LinkedIn
            </Button>
          </DialogActions>
        </Dialog>
      </Wrapper>
    </Container>
  )
}

export default Contact