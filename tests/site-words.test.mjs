/* What the site says after a button is pressed, in Indonesian too (PHONE-13, PHONE-07), with the real lookup of
   nova.js and the two real phrase files. A new message without Indonesian makes the last test fail: add it to
   i18n-id.js. */
import { test } from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), nova = read('nova.js');
const part = (a, b) => { const i = nova.indexOf(a), j = nova.indexOf(b, i); assert.ok(i > 0 && j > i, a); return nova.slice(i, j); };
const asked = [], win = { NC_AI_WORKER: 'https://ai.example', confirm: (...a) => { asked.push(a[0]); return true; }, alert: (...a) => asked.push(a[0]), prompt: (...a) => { asked.push(a[0]); return a[1]; } };
let cur = 'id'; win.window = win; win.lang = () => cur; win.document = {}; win.console = { warn: (t) => win.warned.push(t) }; win.warned = []; vm.createContext(win);
for (const f of ['i18n-ui.js', 'i18n-id.js']) vm.runInContext(read(f), win);
vm.runInContext(part('const P = {\n  Media:', '/* ---- GOING BACK TO ENGLISH') + part("window.ncSay = function", 'function ncPhrase() {') + part('function ncSayWhy(', '/* =====') + ';window.look = (k) => { const r = ncLookup(k); return (r && r.id) || ncPatternPhrase(k, "id"); };', win);

test('PHONE-13: the question before an account is deleted is asked in Indonesian', () => {
  win.confirm('Sign out on this device?\n\nYour things are put aside in this browser and come back when you sign in here again. You will need your username and password, or your recovery code.');
  assert.match(asked.pop(), /^Keluar di perangkat ini\?\n\nBarang-barangmu/);
  win.confirm('Make a new recovery code?\n\nIt is shown once, here.  Any recovery code you had before stops working.'); assert.match(asked.pop(), /^Buat kode pemulihan baru\?\n\nKodenya/);
});
test('PHONE-13: a message with a name or a number in it too', () => {
  assert.equal(win.ncSay('Exported 214 KB'), 'Sudah diekspor, 214 KB'); assert.equal(win.ncSay('3 worth cutting'), '3 bagian layak dipotong');
  assert.match(win.ncSay('Your recovery code is NOVA-AB12. Write it down now and do not share it: it is the only way back if you forget the password.'), /^Kode pemulihanmu NOVA-AB12\. Catat/);
});
test('what is not known, and English, stay as they are', () => {
  assert.equal(win.ncSay('Rafi said hello to nobody'), 'Rafi said hello to nobody'); win.prompt('Name?', 'x'); assert.equal(asked.pop(), 'Name?');
  cur = 'en'; assert.equal(win.ncSay('Exported 214 KB'), 'Exported 214 KB'); cur = 'id';
});
test('PHONE-07: a visitor is not told to open the server', () => {
  const plain = 'The AI is having trouble. Try again in a few minutes.';
  assert.equal(win.ncPlainWhy('The AI service answered 500. That usually means the NovaClip worker is misconfigured — open https://ai.example/health to see.', 500), plain); assert.match(win.warned.pop(), /misconfigured/);
  assert.equal(win.ncPlainWhy('This NovaClip AI worker has no GEMINI_API_KEY secret set.', 503), plain); assert.equal(win.ncPlainWhy(win.ncSayWhy('API key not valid', 400), 400), plain);
  const limit = win.ncSayWhy('Too many requests from this connection.', 429); assert.equal(win.ncPlainWhy(limit, 429), limit); assert.match(win.look(limit), /per menit/);
  for (const [r, s] of [['quota', 429], ['blocked by safety', 400], ['overloaded', 503]]) { const w = win.ncSayWhy(r, s); assert.equal(win.ncPlainWhy(w, s), w); assert.ok(win.look(w), w); } assert.ok(win.look(plain));
  assert.match(nova, /if \(route\.kind === 'worker'\) why = ncPlainWhy\(why, r\.status\);/);
});
/* say('id', 'yes', 'Words', 'More words'), toast('Words'), confirm('Words') … with the words written out in full */
const CALLS = /\b(?:say|toast|confirm|alert|prompt|fail|note|cannot)\(((?:[^()'"`]|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")*)\)/g, STR = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;
const PAGES = ['publish.html', 'profile.html', 'community.html', 'ai.html', 'gift.html', 'hype.html', 'parent.html', 'report.html', 'photo.html', 'photo-fx.js', 'academy.js', 'account.js', 'nova-ask.js', 'crosspost.js', 'study.html', 'tools.html', 'reaction.html', 'aim.html', 'coder.html'];
test('PHONE-13: every message written out in these pages has Indonesian', () => {
  const missing = []; let seen = 0;
  for (const f of PAGES) for (const m of read(f).matchAll(CALLS)) {
    if (/\bL\($/.test(m[1])) continue;
    const args = m[1].split(/\bL\(/)[0]; if (/[+?]/.test(args.replace(STR, ''))) continue;
    for (const s of args.matchAll(STR)) { const t = new Function('return ' + s[0])().trim().replace('&hellip;', '…'); if (!/[a-z]{3}.* .*[a-z]{2}/i.test(t) || /[<{]|^#|\.\w+ /.test(t)) continue; seen++; if (win.ncSay(t) === t) missing.push(f + ': ' + t); }
  }
  assert.ok(seen > 90, 'only ' + seen + ' messages were found'); assert.deepEqual(missing, []);
});
