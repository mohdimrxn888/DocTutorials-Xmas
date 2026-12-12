/* ------------------------------------------------------------------
   DocTutorials Uzbekistan - Christmas Lucky Draw : settings
   The only file you need to edit for normal changes.
   See HANDOVER.md for what each setting does.
   ------------------------------------------------------------------ */
window.XMAS_CONFIG = {

  // Registration closes 16 Dec 2026, 11:59:59 PM Tashkent / Andijan time (UTC+5)
  deadline: "2026-12-16T23:59:59+05:00",

  // Event details shown on the page
  eventDateLabel: "Thursday, 17 December",
  eventTime: "",            // e.g. "5:00 PM". Leave "" to hide the time row until confirmed.
  venueName: "Talabalar Uyi",
  venueAddress: "Chorguzar Street 6, Andijan",
  mapsQuery: "Talabalar uyi, Chorguzar street 6, Andijan, Uzbekistan",

  instagram: "doctutorials_uzbek",

  // Points of contact. The WhatsApp button only appears when a number is filled in
  // (international format, digits only, e.g. "998901234567").
  contacts: [
    { name: "Imran", role: "Country Lead, DocTutorials Uzbekistan", whatsapp: "" },
    { name: "Arsh",  role: "DocTutorials Uzbekistan team",          whatsapp: "" }
  ],

  // ---- WhatsApp OTP backend (Google Apps Script web app, see backend/ + README) ----
  // Paste the web app URL here (https://script.google.com/macros/s/.../exec).
  // When set, entries go through "send OTP on WhatsApp -> verify -> save" and the
  // Google Form below is no longer used. Leave "" to keep the plain Google Form flow.
  otpApi: "",

  // ---- Google Form backend ------------------------------------------
  // 1. Create the Google Form with 4 SHORT-ANSWER / DROPDOWN questions:
  //    Name, Email, Phone, Year of study.
  // 2. Open the form's "Get pre-filled link", fill dummy values, copy the link.
  //    It contains  entry.123456789=...  for each question -> paste those below.
  // 3. formAction = the form's URL with  /viewform  replaced by  /formResponse
  // Until formAction is filled in, the page runs in DEMO mode (nothing is sent).
  formAction: "https://docs.google.com/forms/d/e/1FAIpQLSe-bUzfj2tZ0EfEHlZcCb3VoGo9-CB6eSGqaec8QM1kyzkD3w/formResponse",
  entries: {
    name:  "entry.1613405854",
    email: "entry.1585018296",
    phone: "entry.2058774481",
    year:  "entry.1612487693"
  }
};
