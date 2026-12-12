// Runs backend/Code.gs outside Google with in-memory fakes, so the logic can be tested.
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path');
function makeEnv(props = {}) {
  const logs = [], fetches = [];
  const store = new Map();
  const cache = { get: k => (store.has(k) && store.get(k).exp > Date.now()) ? store.get(k).v : null,
    put: (k, v, ttl) => store.set(k, { v, exp: Date.now() + ttl * 1000 }), remove: k => store.delete(k) };
  const rows = [['Timestamp','Name','Email','Phone','Year of study','EmailKey','PhoneKey','Source','ASMU student confirmed']];   // rows[0] = header, like the real sheet
  const sheet = { getLastRow: () => rows.length, appendRow: r => rows.push(r), setFrozenRows() {},
    getRange: (r, c, nr = 1, nc = 1) => ({ getValues: () => rows.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)),
      setNumberFormat() {}, setValues: v => { rows[r - 1] = v[0]; } }) };
  const P = Object.assign({}, props);
  const env = {
    console: { log: m => logs.push(String(m)), error: m => logs.push('ERR ' + m) },
    Date, Math, JSON, parseInt, String, Number,
    CacheService: { getScriptCache: () => cache },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => P[k] ?? null, setProperty: (k, v) => { P[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
    Utilities: { getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()].map(x => (x > 127 ? x - 256 : x)) },
    UrlFetchApp: { fetch: (u, o) => { fetches.push({ u, o }); return { getResponseCode: () => env.__waStatus || 200, getContentText: () => '{}' }; } },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ text: s, setMimeType() { return this; } }) },
  };
  vm.createContext(env);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8'), env);
  const call = body => JSON.parse(env.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  return { env, call, logs, fetches, rows, P, cache: store };
}
module.exports = { makeEnv };
