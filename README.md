# DocTutorials Uzbekistan: Christmas Lucky Draw (landing page)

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
