# Christmas Lucky Draw landing page: handover to DocTutorials IT

**Project:** DocTutorials Uzbekistan, Christmas Lucky Draw for students of Andijan State Medical University (ASMU)
**What it is:** a single-page, mobile-first landing page and lead form. Students register for the lucky draw; the winner is drawn live at the event.
**Status:** front end is finished and tested. The registration backend (WhatsApp OTP, duplicate checks, storage) is **not connected to your systems**: that is what this handover is for.

| | |
|---|---|
| Registration closes | **16 Dec 2026, 11:59 PM Andijan time (UTC+5)** |
| Live draw / event | **Thu 17 Dec 2026**, Talabalar Uyi, Chorguzar Street 6, Andijan |
| Prize | Cash prize + a DocTutorials App subscription (one winner, same person gets both) |
| Mentors at the event | Dr. Yashaank Kumar, Dr. Niharika Singh (+ the DocTutorials team) |
| Page language | English |

Screenshots of the intended design are in `docs/screenshots/`.

---

## 1. What you need to do (summary)

1. **Host the site** on the company domain. It is plain static files (section 3). No build step.
2. **Build or connect the registration API** with the WhatsApp OTP step. The exact contract is in [`backend/API_CONTRACT.md`](backend/API_CONTRACT.md). A working reference implementation (Google Apps Script) and a local mock are included, but you are free to implement it in your own stack and reuse the OTP / WhatsApp setup you already use on `info.doctutorials.com`.
3. **Fill in `config.js`** (section 4): API URL, event time, contact numbers.
4. **Go through the open items and go-live checklist** (sections 9 and 10).

The deadline is tight, so the minimum viable path is: host the files, deploy the API, set `otpApi` in `config.js`.

---

## 2. What is in this folder

```
index.html            the whole page: HTML + CSS + JS in one file (no framework, no build)
config.js             every setting you are expected to edit (dates, venue, contacts, API URL)
assets/               logos, mentor cut-outs, Poppins font files (SIL Open Font License)
backend/
  API_CONTRACT.md     <- the spec the front end expects from the registration API
  Code.gs             reference implementation (Google Apps Script + Google Sheet + WhatsApp Cloud API)
  test/               unit tests for the reference backend + a local mock server for front-end work
docs/screenshots/     how it should look (desktop, mobile, OTP step, confirmation dialog, closed state)
HANDOVER.md           this file
README.md             shorter technical notes
```

No third-party scripts, trackers, CDNs or external fonts are loaded. Everything the page needs is in this folder, so it works from any path or sub-path.

## 3. Hosting on your domain

- Upload `index.html`, `config.js` and the `assets/` folder to any static host (nginx/Apache, S3 + CloudFront, Vercel, Netlify, your CMS's static area). **HTTPS is required** (the OTP calls go to an API and the phone number is personal data).
- All links are relative, so it can live at `https://example.com/xmas/` or on its own subdomain.
- Do **not** upload `backend/` or `docs/` to the public web root (not secret, just not needed). Deploy `backend/` code separately if you use the reference implementation.
- Caching: `index.html` and `config.js` should be served with a short cache (or `no-cache`) so edits (for example the event time) go live immediately. `assets/` can be cached for long.
- Suggested response headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`. If you use a Content-Security-Policy, the page needs: inline `<style>` and `<script>` (`'unsafe-inline'`, or add nonces/hashes), `img-src 'self' data:`, `font-src 'self'`, and `connect-src 'self' <your API origin>` (plus `https://docs.google.com` only if you use the Google Form fallback). The only outbound navigations are plain links (Google Maps, the app stores, doctutorials.com policy pages, wa.me, Instagram).
- Optional but recommended: add an `og:image` (1200x630) for the link preview when the page is shared on WhatsApp/Instagram. Meta tags are at the top of `index.html`; there is no image yet.

Quick local run: open `index.html` in a browser, or `python -m http.server 8080` in this folder.

## 4. Configuration (`config.js`)

Only this file needs editing for normal changes.

| Key | Meaning |
|---|---|
| `deadline` | Registration close, ISO-8601 with offset (`2026-12-16T23:59:59+05:00`). Drives the countdown and locks the form. **Your API must enforce the same deadline** (the browser clock can be wrong or changed). |
| `eventDateLabel`, `venueName`, `venueAddress`, `mapsQuery` | Event text and the "Open in Maps" search query. |
| `eventTime` | e.g. `"5:00 PM"`. Empty = the time tile says "To be announced" and the time row is hidden. **Not yet confirmed: please fill in.** |
| `instagram` | Handle shown in the footer (no `@`). |
| `contacts` | Points of contact (Imran, Arsh). Add each person's WhatsApp number, **digits only with country code** (e.g. `"998901234567"`). The WhatsApp button only appears once a number is set. **Numbers not yet provided.** |
| `otpApi` | URL of the registration API (contract below). When set, entries go through send OTP, verify OTP, save. |
| `formAction`, `entries` | Legacy/fallback: posts straight to a Google Form with no OTP. Used only when `otpApi` is empty. In the handover copy these are blank (the form that was used during development belongs to the developer's personal Google account and must not be relied on). |

If both `otpApi` and `formAction` are empty the page runs in **demo mode**: the form works but nothing is sent (it logs to the console). Use this for design review.

## 5. How registration works

1. Student fills **name, email, phone (with country-code picker), year of study** and ticks the consent box (links to the existing DocTutorials Privacy Policy and Terms).
2. Client-side validation (formats, per-country phone length).
3. **Confirmation dialog:** the student confirms *"I am a student of Andijan State Medical University and so I am eligible for this lucky draw."* Nothing is sent before this.
4. `send_otp` call. API validates, rejects duplicates/late entries, sends a 6-digit code on WhatsApp.
5. Student enters the code, `verify_otp` call. **Only now is the entry stored.**
6. Success card with a WhatsApp "share with batchmates" button.

Rules the API must enforce (details in the contract): one entry per email and per phone number, server-side deadline, resend/attempt limits, OTP never returned to the browser.

## 6. Registration API: your options

**Option A (recommended): implement the contract in your own backend.** Reuse your existing WhatsApp/OTP provider and database. Then set `otpApi` to your endpoint. Spec: [`backend/API_CONTRACT.md`](backend/API_CONTRACT.md).

**Option B: deploy the reference implementation** (`backend/Code.gs`) as a Google Apps Script web app bound to a Google Sheet. It is complete and tested (17 unit tests), but it runs in a Google account, stores data in a Google Sheet, and has Apps Script quotas. Fine for a one-off event; use a company-owned Google account, not a personal one. Setup steps are in `README.md`.

**Option C (fallback only): Google Form.** No OTP, and Google Forms cannot reject duplicates. Not recommended unless the OTP backend is not ready in time.

WhatsApp OTP needs: a WhatsApp Business Account, a registered sender number and an approved **Authentication** message template (with a "Copy code" button). Meta bills each message. The registration page on `info.doctutorials.com` already sends OTPs on WhatsApp, so you may already have all of this.

## 7. Data and privacy

Collected per entry: **name, email, phone number, year of study**, plus a flag that the student confirmed ASMU enrolment, and timestamp. Phone numbers are personal data.

- The consent line on the form links to the official Privacy Policy and Terms (`doctutorials.com/privacy-policy`, `doctutorials.com/terms-conditions`); the footer carries the same links and `help@doctutorials.com`.
- Decide **who owns and can access the entries** (the sheet or table), how long they are kept (suggest: delete or archive after the draw and any follow-up), and whether entrants may be contacted for marketing. The consent text says "may contact me about this draw and FMGE preparation"; adjust the wording if your policy differs.
- The OTP, the WhatsApp token and any secrets must live only on the server (environment variables / secret manager). **Nothing in `index.html` or `config.js` is secret**; they are public by design.

## 8. Testing

**Front end (manual, 10 minutes).** Open the page on a phone and a desktop:
- Countdown runs; set `deadline` into the past to see the "Registration closed" state (also `?preview=closed`; `?preview=success` and `?preview=otp` show the other screens).
- Submit with empty/invalid fields: errors appear, no dialog.
- Country picker: search, keyboard, paste `+91 98765 43210` while Uzbekistan is selected (it switches to +91).
- Valid submit opens the confirmation dialog; "Go back" / Esc / clicking outside sends nothing.
- With `otpApi` set: OTP arrives on WhatsApp; wrong code shows attempts left; resend is disabled for 30 s; duplicate email or phone is rejected.
- Test at 360 px width, and with the browser language set to English (India) which makes +91 the default country.

**Back end.** `node backend/test/test.js` (Node 18+, no dependencies) runs 17 checks against the reference implementation. If you build your own, port those checks; they encode the intended behaviour (duplicate normalisation, rate limits, deadline, token not logged, code not leaked).

**Front end against a local API.** `node backend/test/server.js` starts a stand-in API on port 8787 running the reference code in test mode. Set `otpApi: "http://localhost:8787"`; the "WhatsApp" code is available at `http://localhost:8787/__otp` (test server only).

## 9. Open items (need a decision or input before go-live)

| # | Item | Owner |
|---|---|---|
| 1 | **Event start time**: set `eventTime` in `config.js` (currently "To be announced"). | DocTutorials UZ |
| 2 | **WhatsApp numbers** for Imran and Arsh in `contacts`. | DocTutorials UZ |
| 3 | **Prize wording**: the page says "Cash prize" and "DocTutorials App subscription" with no amount or plan. Add the amount/plan if wanted. Offers need DocTutorials approval before publishing. | DocTutorials |
| 4 | **Draw rules / terms**: the page lists simple rules (one entry per person, deadline, ASMU students, live draw). Have the final rules reviewed; add anything legal needs (eligibility checks for the winner, what happens if the winner is absent, tax on cash prizes, etc.). | DocTutorials / Legal |
| 5 | **Registration API + WhatsApp template** (sections 6 and `API_CONTRACT.md`). | IT |
| 6 | **Domain / URL** and CORS allow-list for the API (the page's origin). | IT |
| 7 | **Data ownership/retention** (section 7). | DocTutorials |
| 8 | **Mentor photos** (`assets/yashaank.png`, `assets/niharika.png`): confirm both are happy for them to be used on the page. | DocTutorials |
| 9 | Optional: `og:image` for link previews; analytics (none included). | Marketing |

## 10. Go-live checklist

- [ ] Files hosted over HTTPS on the official domain; page loads on mobile data in Uzbekistan.
- [ ] `config.js`: `otpApi` set, `eventTime` set, contact numbers set, `deadline` correct.
- [ ] API deadline equals `deadline` in `config.js` (both `+05:00`).
- [ ] OTP received on WhatsApp for an Uzbek (+998) and an Indian (+91) number.
- [ ] Duplicate email and duplicate phone are rejected; entries appear in the data store **only after OTP verification**.
- [ ] One full test entry made, then **deleted** from the data store before launch.
- [ ] Rate limiting at the edge (per IP) in front of the API, in addition to the per-number limits.
- [ ] Someone owns the data store and knows how to export the list for the live draw.
- [ ] After 16 Dec 11:59 PM: confirm the API rejects new entries and export the final list.

## 11. Known limitations

- The countdown uses the visitor's device clock. The API deadline is the real cut-off.
- The "already entered on this device" check is browser-side (localStorage) and can be bypassed; the API does the real duplicate check.
- The country list has about 75 countries; any other country works by typing the full `+` number.
- Year-of-study options: 1st to 6th year and Intern (change both in `index.html` and in the API's allowed list if needed).
- The student's ASMU enrolment is self-declared (the confirmation dialog). If you need to verify the winner, check their student ID at the event.

## 12. Who to ask

Questions about the design, copy or event details: **Imran**, DocTutorials Uzbekistan Country Lead (the page's points of contact are Imran and Arsh).
