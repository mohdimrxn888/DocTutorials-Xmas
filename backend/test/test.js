const { makeEnv } = require('./harness');
const assert = require('assert');
let pass = 0; const t = (n, f) => { f(); pass++; console.log('ok  -', n); };
const entry = (o = {}) => Object.assign({ action: 'send_otp', name: 'Aarav Sharma', email: 'aarav@example.com', phone: '+998 90 123 45 67', year: '3rd Year', asmu: true }, o);
const lastOtp = logs => logs.filter(l => l.includes('OTP for')).pop().match(/= (\d{6})/)[1];

// DEV mode (no WhatsApp call)
let s = makeEnv({ DEV_MODE: '1', DEADLINE: '2099-01-01T00:00:00+05:00' });
t('bad input rejected', () => { assert.equal(s.call(entry({ email: 'nope' })).error, 'bad_input'); assert.equal(s.call(entry({ year: '9th Year' })).error, 'bad_input'); assert.equal(s.call(entry({ phone: '123' })).error, 'bad_input'); });
t('entry without the ASMU confirmation is rejected', () => assert.equal(s.call(entry({ asmu: false })).error, 'bad_input'));
t('honeypot ignored', () => assert.equal(s.call(entry({ website: 'x' })).ok, false));
let r = s.call(entry()); t('send ok -> sid, nothing written yet', () => { assert.ok(r.ok && r.sid); assert.equal(s.rows.length, 1); });
t('too soon on immediate resend', () => assert.equal(s.call(entry()).error, 'too_soon'));
t('wrong code counts down', () => { const w = s.call({ action: 'verify_otp', sid: r.sid, code: '000000' }); assert.equal(w.error === 'otp_wrong' || lastOtp(s.logs) === '000000', true); if (w.error) assert.equal(w.left, 4); });
t('correct code writes the entry once', () => {
  const v = s.call({ action: 'verify_otp', sid: r.sid, code: lastOtp(s.logs) }); assert.ok(v.ok, JSON.stringify(v));
  const row = s.rows[s.rows.length - 1]; assert.equal(row[1], 'Aarav Sharma'); assert.equal(row[3], '+998901234567'); assert.equal(row[2], 'aarav@example.com'); assert.equal(row[8], 'Yes');
});
t('same code cannot be reused', () => assert.equal(s.call({ action: 'verify_otp', sid: r.sid, code: lastOtp(s.logs) }).error, 'otp_expired'));
t('duplicate email blocked (incl. gmail dots/plus)', () => {
  assert.equal(s.call(entry({ phone: '+998 91 000 00 01' })).error, 'duplicate_email');
  const g = makeEnv({ DEV_MODE: '1', DEADLINE: '2099-01-01T00:00:00+05:00' });
  let a = g.call(entry({ email: 'ab@gmail.com' })); g.call({ action: 'verify_otp', sid: a.sid, code: lastOtp(g.logs) });
  assert.equal(g.call(entry({ email: 'a.b+x@googlemail.com', phone: '+91 98765 43210' })).error, 'duplicate_email');
});
t('duplicate phone blocked (with/without country code)', () => assert.equal(s.call(entry({ email: 'other@example.com', phone: '901234567' })).error, 'duplicate_phone'));
t('too many wrong codes locks the code', () => {
  const x = makeEnv({ DEV_MODE: '1', DEADLINE: '2099-01-01T00:00:00+05:00' }); const a = x.call(entry({ email: 'z@example.com' })); const good = lastOtp(x.logs);
  const bad = good === '111111' ? '222222' : '111111'; let last;
  for (let i = 0; i < 5; i++) last = x.call({ action: 'verify_otp', sid: a.sid, code: bad });
  assert.equal(last.error, 'too_many_attempts'); assert.equal(x.call({ action: 'verify_otp', sid: a.sid, code: good }).error, 'too_many_attempts');
});
t('resend supersedes the old code', () => {
  const x = makeEnv({ DEV_MODE: '1', DEADLINE: '2099-01-01T00:00:00+05:00' }); const a = x.call(entry());
  x.cache.delete('gap_' + '901234567'); const b = x.call(entry()); assert.ok(b.ok);
  assert.equal(x.call({ action: 'verify_otp', sid: a.sid, code: lastOtp(x.logs) }).error, 'otp_expired');
  assert.ok(x.call({ action: 'verify_otp', sid: b.sid, code: lastOtp(x.logs) }).ok);
});
t('rate limit: 3 sends/hour/number', () => {
  const x = makeEnv({ DEV_MODE: '1', DEADLINE: '2099-01-01T00:00:00+05:00' }); const out = [];
  for (let i = 0; i < 4; i++) { x.cache.delete('gap_901234567'); out.push(x.call(entry()).error || 'ok'); }
  assert.deepEqual(out, ['ok', 'ok', 'ok', 'rate_limited']);
});
t('closed after deadline (server side)', () => {
  const x = makeEnv({ DEV_MODE: '1', DEADLINE: '2020-01-01T00:00:00+05:00' }); assert.equal(x.call(entry()).error, 'closed');
});

// Real WhatsApp path (fake Graph API)
const w = makeEnv({ WA_TOKEN: 'SECRET-TOKEN', WA_PHONE_ID: '12345', WA_TEMPLATE: 'dt_otp', WA_LANG: 'en', DEADLINE: '2099-01-01T00:00:00+05:00' });
const wr = w.call(entry());
t('WhatsApp template call is well formed and the code is not leaked to the browser', () => {
  assert.ok(wr.ok); assert.equal(Object.keys(wr).sort().join(), 'ok,resendIn,sid,ttl');
  const f = w.fetches[0]; assert.equal(f.u, 'https://graph.facebook.com/v21.0/12345/messages');
  assert.equal(f.o.headers.Authorization, 'Bearer SECRET-TOKEN');
  const p = JSON.parse(f.o.payload); assert.equal(p.to, '998901234567'); assert.equal(p.template.name, 'dt_otp');
  assert.match(p.template.components[0].parameters[0].text, /^\d{6}$/);
  assert.equal(p.template.components[0].parameters[0].text, p.template.components[1].parameters[0].text);
  assert.ok(!JSON.stringify(wr).includes(p.template.components[0].parameters[0].text));
  assert.ok(!w.logs.some(l => l.includes('SECRET-TOKEN')));
});
t('WhatsApp failure -> send_failed, nothing stored, token not logged', () => {
  const x = makeEnv({ WA_TOKEN: 'SECRET-TOKEN', WA_PHONE_ID: '1', WA_TEMPLATE: 't', DEADLINE: '2099-01-01T00:00:00+05:00' }); x.env.__waStatus = 400;
  assert.equal(x.call(entry()).error, 'send_failed'); assert.ok(!x.logs.join('').includes('SECRET-TOKEN'));
});
t('missing WhatsApp properties -> send_failed', () => assert.equal(makeEnv({ DEADLINE: '2099-01-01T00:00:00+05:00' }).call(entry()).error, 'send_failed'));
console.log('\nall', pass, 'checks passed');
