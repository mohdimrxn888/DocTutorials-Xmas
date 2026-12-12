/**
 * DocTutorials Uzbekistan - Christmas Lucky Draw backend (Google Apps Script web app)
 *
 *  action "send_otp"   -> validates the entry, blocks duplicates + late entries,
 *                         sends a 6-digit code on WhatsApp (Meta WhatsApp Cloud API template)
 *  action "verify_otp" -> checks the code and ONLY THEN writes the entry to the sheet
 *
 * Secrets live in Project Settings > Script properties (never in this file):
 *   WA_TOKEN       permanent access token of the WhatsApp Business app (system user token)
 *   WA_PHONE_ID    WhatsApp Business "Phone number ID"
 *   WA_TEMPLATE    name of the approved AUTHENTICATION template (with the "Copy code" button)
 *   WA_LANG        template language code, default "en"
 *   DEV_MODE       "1" = do NOT send, write the code to the execution log instead (testing)
 *   DEADLINE       optional override, default below
 */
var CFG = {
  DEADLINE: '2026-12-16T23:59:59+05:00',   // registration closes (Andijan time)
  SHEET_NAME: 'Entries',
  OTP_TTL_SEC: 600,                        // code valid for 10 minutes
  MAX_TRIES: 5,                            // wrong codes allowed per code
  RESEND_GAP_SEC: 30,                      // min gap between two sends to one number
  MAX_SENDS_PER_HOUR: 3,                   // per phone number
  YEARS: ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year', '6th Year', 'Intern'],
  GRAPH: 'https://graph.facebook.com/v21.0/'
};
var HEAD = ['Timestamp', 'Name', 'Email', 'Phone', 'Year of study', 'EmailKey', 'PhoneKey', 'Source', 'ASMU student confirmed'];

function doGet() { return out_({ ok: true, service: 'xmas-lucky-draw' }); }

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.website) return out_({ ok: false, error: 'bad_input' });          // honeypot
    if (body.action === 'send_otp') return out_(sendOtp_(body));
    if (body.action === 'verify_otp') return out_(verifyOtp_(body));
    return out_({ ok: false, error: 'bad_action' });
  } catch (err) {
    console.error('doPost: ' + err);
    return out_({ ok: false, error: 'server_error' });
  }
}

/* ---------------- send ---------------- */
function sendOtp_(b) {
  var d = clean_(b);
  if (!d) return { ok: false, error: 'bad_input' };
  if (isClosed_()) return { ok: false, error: 'closed' };

  var dup = findDuplicate_(d);
  if (dup) return { ok: false, error: dup };

  var cache = CacheService.getScriptCache();
  if (cache.get('gap_' + d.phoneKey)) return { ok: false, error: 'too_soon', wait: CFG.RESEND_GAP_SEC };
  var rl = JSON.parse(cache.get('rl_' + d.phoneKey) || '{"n":0}');
  if (rl.n >= CFG.MAX_SENDS_PER_HOUR) return { ok: false, error: 'rate_limited' };

  var sid = Utilities.getUuid();
  var code = newCode_();
  var props = PropertiesService.getScriptProperties();
  var sent = (props.getProperty('DEV_MODE') === '1') ? devSend_(d, code) : waSend_(d.phoneDigits, code);
  if (!sent) return { ok: false, error: 'send_failed' };

  cache.put('otp_' + sid, JSON.stringify({ h: hash_(code, sid), d: d, tries: 0 }), CFG.OTP_TTL_SEC);
  cache.put('sid_' + d.phoneKey, sid, CFG.OTP_TTL_SEC);          // only the newest code works
  cache.put('gap_' + d.phoneKey, '1', CFG.RESEND_GAP_SEC);
  cache.put('rl_' + d.phoneKey, JSON.stringify({ n: rl.n + 1 }), 3600);
  return { ok: true, sid: sid, ttl: CFG.OTP_TTL_SEC, resendIn: CFG.RESEND_GAP_SEC };
}

/* ---------------- verify ---------------- */
function verifyOtp_(b) {
  var sid = String(b.sid || ''), code = String(b.code || '').replace(/\D/g, '');
  if (!sid || code.length !== 6) return { ok: false, error: 'bad_input' };
  if (isClosed_()) return { ok: false, error: 'closed' };

  var cache = CacheService.getScriptCache();
  var raw = cache.get('otp_' + sid);
  if (!raw) return { ok: false, error: 'otp_expired' };
  var rec = JSON.parse(raw), d = rec.d;
  if (cache.get('sid_' + d.phoneKey) !== sid) return { ok: false, error: 'otp_expired' };   // superseded by a resend
  if (rec.tries >= CFG.MAX_TRIES) return { ok: false, error: 'too_many_attempts' };

  if (hash_(code, sid) !== rec.h) {
    rec.tries++;
    cache.put('otp_' + sid, JSON.stringify(rec), CFG.OTP_TTL_SEC);
    return { ok: false, error: rec.tries >= CFG.MAX_TRIES ? 'too_many_attempts' : 'otp_wrong', left: CFG.MAX_TRIES - rec.tries };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var dup = findDuplicate_(d);                         // re-check inside the lock
    if (dup) return { ok: false, error: dup };
    var sh = sheet_();
    var row = sh.getLastRow() + 1;
    sh.getRange(row, 3, 1, 5).setNumberFormat('@');      // keep +998... as text
    sh.getRange(row, 1, 1, HEAD.length).setValues([[new Date(), d.name, d.email, '+' + d.phoneDigits, d.year, d.emailKey, d.phoneKey, 'landing+whatsapp-otp', 'Yes']]);
  } finally { lock.releaseLock(); }
  cache.remove('otp_' + sid);
  return { ok: true };
}

/* ---------------- helpers ---------------- */
function clean_(b) {
  var name = String(b.name || '').replace(/\s+/g, ' ').trim();
  var email = String(b.email || '').trim().toLowerCase();
  var phoneDigits = String(b.phone || '').replace(/\D/g, '').replace(/^00/, '');
  var year = String(b.year || '');
  if (name.length < 3 || name.length > 80) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) return null;
  if (phoneDigits.length < 9 || phoneDigits.length > 15) return null;
  if (CFG.YEARS.indexOf(year) < 0) return null;
  if (b.asmu !== true) return null;                       // student must have ticked the "I am an ASMU student" confirmation
  return { name: name, email: email, phoneDigits: phoneDigits, year: year, emailKey: emailKey_(email), phoneKey: phoneDigits.slice(-9) };
}
// gmail ignores dots and +tags, so a.b+x@gmail.com == ab@gmail.com
function emailKey_(email) {
  var p = email.split('@'), local = p[0], host = p[1];
  if (host === 'googlemail.com') host = 'gmail.com';
  if (host === 'gmail.com') local = local.split('+')[0].replace(/\./g, '');
  return local + '@' + host;
}
function findDuplicate_(d) {
  var sh = sheet_(), n = sh.getLastRow();
  if (n < 2) return null;
  var keys = sh.getRange(2, 6, n - 1, 2).getValues();    // EmailKey, PhoneKey
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0]) === d.emailKey) return 'duplicate_email';
    if (String(keys[i][1]) === d.phoneKey) return 'duplicate_phone';
  }
  return null;
}
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CFG.SHEET_NAME);
  if (!sh) { sh = ss.insertSheet(CFG.SHEET_NAME); sh.appendRow(HEAD); sh.setFrozenRows(1); }
  return sh;
}
function isClosed_() {
  var dl = PropertiesService.getScriptProperties().getProperty('DEADLINE') || CFG.DEADLINE;
  return Date.now() > new Date(dl).getTime();
}
function newCode_() {
  var hex = Utilities.getUuid().replace(/-/g, '').slice(0, 8);      // random bits from a v4 uuid
  return ('000000' + (parseInt(hex, 16) % 1000000)).slice(-6);
}
function hash_(code, sid) {
  var salt = PropertiesService.getScriptProperties().getProperty('OTP_SALT');
  if (!salt) { salt = Utilities.getUuid(); PropertiesService.getScriptProperties().setProperty('OTP_SALT', salt); }
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, code + '|' + sid + '|' + salt);
  return bytes.map(function (x) { return ('0' + (x & 0xff).toString(16)).slice(-2); }).join('');
}
function devSend_(d, code) {                // testing only: DEV_MODE=1
  console.log('[DEV_MODE] OTP for +' + d.phoneDigits + ' = ' + code);
  return true;
}
function waSend_(toDigits, code) {
  var p = PropertiesService.getScriptProperties();
  var token = p.getProperty('WA_TOKEN'), pid = p.getProperty('WA_PHONE_ID'), tpl = p.getProperty('WA_TEMPLATE');
  if (!token || !pid || !tpl) { console.error('WhatsApp properties missing'); return false; }
  var payload = {
    messaging_product: 'whatsapp', to: toDigits, type: 'template',
    template: {
      name: tpl, language: { code: p.getProperty('WA_LANG') || 'en' },
      components: [
        { type: 'body', parameters: [{ type: 'text', text: code }] },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] }   // "Copy code" button
      ]
    }
  };
  var res = UrlFetchApp.fetch(CFG.GRAPH + pid + '/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify(payload)
  });
  var ok = res.getResponseCode() >= 200 && res.getResponseCode() < 300;
  if (!ok) console.error('WhatsApp API ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));   // never logs the token or the code
  return ok;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
