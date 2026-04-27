const express = require('express');
const twilio = require('twilio');
 
const app = express();
app.use(express.json());
 
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});
 
const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);
 
// Health check
app.get('/ping', (req, res) => {
  res.json({ ok: true, message: 'Wholesale dialer backend is live' });
});
 
// Send SMS
app.post('/send-sms', async (req, res) => {
  const { to, from, body } = req.body;
  if (!to || !from || !body) {
    return res.status(400).json({ success: false, error: 'Missing to, from, or body' });
  }
  try {
    const message = await client.messages.create({ to, from, body });
    res.json({ success: true, sid: message.sid, status: message.status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
 
// Initiate outbound call (calls YOU first, then bridges to lead)
app.post('/make-call', async (req, res) => {
  const { to, from, script } = req.body;
  const yourNumber = process.env.YOUR_PERSONAL_NUMBER; // your cell
  if (!to || !from) {
    return res.status(400).json({ success: false, error: 'Missing to or from' });
  }
  try {
    // TwiML: read the script to the lead when they answer
    const twiml = `
      <Response>
        <Say voice="alice">${script ? script.replace(/[<>]/g, '') : 'Hello, I am calling about your property. Please hold.'}</Say>
        <Pause length="1"/>
        <Say voice="alice">Press any key to be connected to our team.</Say>
        <Gather numDigits="1" action="/connect" method="POST">
          <Pause length="5"/>
        </Gather>
      </Response>
    `;
 
    const call = await client.calls.create({
      to,
      from,
      twiml,
    });
 
    res.json({ success: true, sid: call.sid, status: call.status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});
 
// TwiML callback to connect call to your number
app.post('/connect', (req, res) => {
  const yourNumber = process.env.YOUR_PERSONAL_NUMBER;
  const twiml = `
    <Response>
      <Dial>${yourNumber}</Dial>
    </Response>
  `;
  res.type('text/xml').send(twiml);
});
 
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Dialer backend running on port ${PORT}`));
