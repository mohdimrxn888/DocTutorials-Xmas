// Local stand-in for the Apps Script web app (runs the real Code.gs with in-memory fakes, DEV_MODE on).
// GET /__otp returns the last code that would have been sent on WhatsApp (testing only).
const http = require('http'); const { makeEnv } = require('./harness');
const s = makeEnv({ DEV_MODE: '1', DEADLINE: process.env.DEADLINE || '2099-01-01T00:00:00+05:00' });
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req.url === '/__otp') { const l = s.logs.filter(x => x.includes('OTP for')).pop() || ''; res.end(l); return; }
  if (req.url === '/__rows') { res.end(JSON.stringify(s.rows)); return; }
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    const r = s.env.doPost({ postData: { contents: b } }); res.setHeader('Content-Type', 'application/json'); res.end(r.text);
  });
}).listen(8787, () => console.log('mock backend on 8787'));
