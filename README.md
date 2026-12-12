# DocTutorials Uzbekistan: Christmas Lucky Draw (landing page)

> **Handing this over? Start with [HANDOVER.md](HANDOVER.md)** (what it is, how to host it, what is left to do) and [backend/API_CONTRACT.md](backend/API_CONTRACT.md) (the registration API the page expects).

Static page (no build step): `index.html` + `config.js` + `assets/`.
Open `index.html` in a browser, or host the folder on GitHub Pages / Vercel / Netlify.

## Settings (`config.js`)
- `deadline`: registration close, `2026-12-16T23:59:59+05:00` (Andijan time). The countdown and form lock follow this.
- `eventTime`: leave `""` until the start time is confirmed. The time row stays hidden.
- `formAction` + `entries`: the Google Form hookup (connected 2026-12-12 to the "DocTutorials Christmas Lucky Draw - Andijan" form; entry ids are in the file). Empty `formAction` = DEMO mode.

## Connect the Google Form
1. Create a Google Form with 4 questions: Name (short answer), Email (short answer), Phone (short answer), Year of study (short answer or dropdown).
2. Form menu, **Get pre-filled link**, type any value in each field, **Get link**, then copy it. Each field shows as `entry.123456789=...`.
3. Put those ids into `config.js` > `entries`.
4. Set `formAction` to the form's public URL with `/viewform` replaced by `/formResponse`.
5. Submit once from the page and check the form's Responses tab.

Notes
- The browser sends the entry with `no-cors`, so the page cannot read Google's reply. It shows success once the request leaves the device.
- Google Forms cannot refuse duplicates by itself. Duplicate email/phone detection is the next step (Apps Script or a Sheet formula).
- The browser-side "already entered on this device" check is only a soft guard.

## Preview helpers
- `index.html?preview=success` shows the thank-you card.
- `index.html?preview=closed` shows the closed state.

## WhatsApp OTP (confirm the entry) - `backend/`
Flow: form -> **Send OTP on WhatsApp** -> student types the 6-digit code -> entry is saved. Nothing is saved until the code is verified.
The backend (`backend/Code.gs`, Google Apps Script) also enforces, **on the server**: the deadline, one entry per email (Gmail dots / `+tags` ignored) and per phone number (same number with or without country code), 3 codes/hour/number, 30 s resend gap, 5 wrong tries per code, newest code only. The code is never sent to the browser.

### Set up (about 15 minutes)
1. Create a Google Sheet (e.g. "Christmas Draw Entries"). **Extensions > Apps Script**, paste `backend/Code.gs`, save.
2. **Project Settings > Script properties**, add:
   - `WA_TOKEN`: permanent access token (system user) of the WhatsApp Business account
   - `WA_PHONE_ID`: the WhatsApp "Phone number ID"
   - `WA_TEMPLATE`: name of the approved **Authentication** template that has a *Copy code* button
   - `WA_LANG`: template language code, e.g. `en`
   - (testing only) `DEV_MODE` = `1`: nothing is sent; the code is written to **Executions** (log) instead. Remove it before going live.
3. **Deploy > New deployment > Web app**: Execute as *Me*, Who has access *Anyone*. Authorise when asked. Copy the `/exec` URL.
4. Put the URL in `config.js` > `otpApi`. Done. Verified entries appear in the sheet's **Entries** tab.
5. After any change to `Code.gs`: **Deploy > Manage deployments > edit > New version**.

Meta requires a WhatsApp Business Account, a registered sender number and an approved Authentication template; each OTP message is billed by Meta.

### Tests
`node backend/test/test.js` runs 17 checks on the backend logic. `node backend/test/server.js` starts a local stand-in on port 8787 (use `otpApi: "http://localhost:8787"`, read the code at `/__otp`).

## Contacts
`config.js` > `contacts`: add each person's WhatsApp number (digits only, with country code). The WhatsApp button appears once a number is set.
