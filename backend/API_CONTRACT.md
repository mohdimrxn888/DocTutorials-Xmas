# Registration API contract

This is exactly what the front end (`index.html`) sends and expects. Any backend that follows it can be plugged in by setting `otpApi` in `config.js`. `Code.gs` is a complete reference implementation and `test/test.js` encodes the rules below as tests.

## Transport

- **One endpoint**, `POST {otpApi}`, JSON body, two actions (`send_otp`, `verify_otp`).
- The browser sends the JSON as a **plain string with no `Content-Type` header** (so the browser treats it as `text/plain` and skips the CORS preflight; this is what Google Apps Script needs). Your server must therefore **parse the body as JSON regardless of Content-Type**. If you prefer `application/json`, change `api()` in `index.html` to add `headers:{'Content-Type':'application/json'}` and handle the preflight.
- Respond with `Content-Type: application/json`. The front end reads the JSON body whatever the HTTP status, but use **HTTP 200 with `{ok:false,error:"..."}`** for business errors to keep it simple. 5xx or network errors show a generic "could not reach the server" message.
- CORS: `Access-Control-Allow-Origin: <the site's origin>` (not `*` in production), and answer `OPTIONS` if you add the JSON header.
- Timeout on the client: 25 s per call.

## `send_otp`

Request:

```json
{
  "action": "send_otp",
  "name": "Aarav Sharma",
  "email": "aarav@example.com",
  "phone": "+998901234567",
  "year": "3rd Year",
  "asmu": true,
  "website": ""
}
```

| Field | Rules |
|---|---|
| `name` | 3 to 80 chars after trimming / collapsing spaces |
| `email` | lower-case, `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$`, max 120 chars |
| `phone` | E.164 style: `+` then country code then number, 9 to 15 digits in total. Strip non-digits and a leading `00`. |
| `year` | one of `1st Year`, `2nd Year`, `3rd Year`, `4th Year`, `5th Year`, `6th Year`, `Intern` |
| `asmu` | must be `true` (the student ticked "I am a student of Andijan State Medical University and so I am eligible"). Reject otherwise. |
| `website` | honeypot, must be empty. If not empty, reject (`bad_input`). |

Server steps, in order:

1. Validate fields, else `bad_input`.
2. If now is after the deadline (`2026-12-16T23:59:59+05:00`), `closed`.
3. Duplicate check against **already verified** entries (see keys below): `duplicate_email` or `duplicate_phone`.
4. Resend gap: if a code was sent to this phone in the last **30 s**, `too_soon` (include `"wait":30`).
5. Rate limit: max **3 codes per phone per hour**, else `rate_limited`.
6. Generate a random 6-digit code (CSPRNG). Store only a **hash** of it (salted, bound to the session id) with the pending entry, TTL **10 minutes**. Only the **newest** code for a phone is valid.
7. Send it on WhatsApp. If the provider call fails, `send_failed` and store nothing.
8. Return success.

Success response:

```json
{ "ok": true, "sid": "<opaque session id>", "ttl": 600, "resendIn": 30 }
```

**Never include the code in the response or in logs.**

## `verify_otp`

Request: `{ "action": "verify_otp", "sid": "<from send_otp>", "code": "123456" }`

Server steps:

1. Missing/invalid `sid` or code not 6 digits, `bad_input`.
2. After the deadline, `closed`.
3. Unknown, expired or superseded (a newer code was sent) session, `otp_expired`.
4. Already 5 wrong tries, `too_many_attempts`.
5. Wrong code: count the try; respond `otp_wrong` with `"left": <tries remaining>` (or `too_many_attempts` on the 5th).
6. Right code: **re-check duplicates inside a lock/transaction**, then store the entry, delete the pending session, return `{ "ok": true }`.

## Error codes (and what the front end shows)

| `error` | Meaning | UI message |
|---|---|---|
| `bad_input` | validation failed / honeypot / `asmu` missing | "Please check your details and try again." |
| `closed` | after the deadline | switches the page to the "Registration is closed" state |
| `duplicate_email` | email (normalised) already registered | "This email is already registered. Each email can enter only once." |
| `duplicate_phone` | phone (normalised) already registered | "This number is already registered. Each number can enter only once." |
| `too_soon` | resend within 30 s (`wait` in seconds) | "Please wait a few seconds before asking for another code." |
| `rate_limited` | over 3 codes/hour for that number | "Too many codes were requested for this number..." |
| `send_failed` | WhatsApp provider error | "We couldn't send the WhatsApp message. Check that this number is on WhatsApp and try again." |
| `otp_wrong` (+`left`) | wrong code | "That code is not right. N attempts left." |
| `otp_expired` | expired / superseded / unknown session | "This code has expired. Please request a new one." |
| `too_many_attempts` | 5 wrong tries | "Too many wrong attempts. Please request a new code." |
| `server_error` | anything unexpected | "Something went wrong on our side. Please try again." |

Always return `{ "ok": false, "error": "<code>" }` for these (plus `left` / `wait` where noted). Do not invent new codes without also adding a message in `ERR` in `index.html`.

## Normalisation and duplicate keys

- **Email key:** lower-case; for `gmail.com` / `googlemail.com` drop dots and everything after `+` in the local part (`a.b+x@googlemail.com` equals `ab@gmail.com`).
- **Phone key:** the **last 9 digits** of the number, so `+998901234567` and `901234567` are the same person.
- Duplicate means *either* key matches an existing verified entry.

## What to store (one row per verified entry)

| Column | Notes |
|---|---|
| timestamp | server time, UTC |
| name | trimmed, spaces collapsed |
| email | lower-case |
| phone | `+<digits>` stored as text, not a number |
| year | one of the allowed values |
| email_key, phone_key | for fast duplicate checks (unique indexes if you use a database) |
| asmu_confirmed | `Yes` (always, the API rejects anything else) |
| source | free text, e.g. `landing+whatsapp-otp` |

## WhatsApp message (Meta WhatsApp Cloud API)

Category **Authentication** template with a *Copy code* button. The reference implementation sends:

```json
POST https://graph.facebook.com/v21.0/{PHONE_NUMBER_ID}/messages
Authorization: Bearer {TOKEN}
{
  "messaging_product": "whatsapp",
  "to": "998901234567",
  "type": "template",
  "template": {
    "name": "{TEMPLATE_NAME}",
    "language": { "code": "en" },
    "components": [
      { "type": "body",   "parameters": [ { "type": "text", "text": "123456" } ] },
      { "type": "button", "sub_type": "url", "index": "0", "parameters": [ { "type": "text", "text": "123456" } ] }
    ]
  }
}
```

If you use another WhatsApp provider (or the system behind `info.doctutorials.com`), keep the same behaviour: one message containing the 6-digit code, delivered to the number the student typed.

## Security checklist for the implementation

- Secrets (WhatsApp token, salt) only in server-side config, never in the page or the repo.
- Constant-time compare for the code hash is nice to have; the 5-try limit is the main protection.
- Per-IP rate limiting at the edge (the contract only limits per phone).
- Log failures without logging the token, the code or full phone numbers.
- Make the duplicate check + insert atomic (unique index or lock) so two simultaneous verifications cannot both succeed.
