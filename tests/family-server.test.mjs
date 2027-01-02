/* The parent's side of the server and of nova.js: R4FAM-18, 20, 34, 36, R4NOVA-06. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm'; import { langFiles } from './helpers/lang.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const NOVA = read('nova.js');
const cut = (name) => { const a = NOVA.search(new RegExp('(?:async )?function ' + name + '\\(')); assert.ok(a >= 0, name); let i = NOVA.indexOf('{', a), d = 0; for (; i < NOVA.length; i++) { if (NOVA[i] === '{') d++; if (NOVA[i] === '}' && !--d) break; } return NOVA.slice(a, i + 1); };
const store = (o = {}) => { const m = new Map(Object.entries(o)); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };

async function server(extra) {
  const srv = (await import('data:text/javascript;base64,' + Buffer.from(read('leaderboard-worker.js') + '\n//fam' + Math.random()).toString('base64'))).default;
  const map = new Map(), mails = [];
  const DB = { get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; }, put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
  const env = { DB, PEPPER: 'p', GRANT_SECRET: 'g', ...extra }; let ip = 0;
  const call = async (path, body) => { const was = globalThis.fetch; globalThis.fetch = async (u, i) => { mails.push(JSON.parse(i.body)); return new Response('{}'); };
    try { const r = await srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': '10.0.0.' + (++ip & 255) }, body: JSON.stringify(body) }), env, {}); return { status: r.status, j: await r.json() }; } finally { globalThis.fetch = was; } };
  const u = (await call('/account', {})).j, c = u.code.replace(/^NOVA|-/g, '');
  map.set('rpin:' + c, createHash('sha256').update('novaclip-salt-v1:24680').digest('hex'));
  map.set('pmailok:' + c, JSON.stringify({ email: 'mum@example.com', at: 1 }));
  return { call, map, mails, u, c };
}

test('R4FAM-18 guessing on purpose keeps a parent out for an hour at the most, and the parent is told once', async () => {
  const s = await server({ MAIL_KEY: 'k', MAIL_FROM: 'a@b.c' }), waits = [];
  const open = () => { const k = 'pintry:' + s.c, t = JSON.parse(s.map.get(k)); t.until = 0; s.map.set(k, JSON.stringify(t)); };
  const now = Date.now; let on = 0; Date.now = () => now() + on;      /* a round every eleven minutes, not all in one */
  try { for (let round = 0; round < 6; round++) {
    let r; for (let i = 0; i < 5; i++) r = await s.call('/parent/pin/check', { ...s.u, pin: '1111' + i });
    assert.equal(r.status, 429); waits.push(r.j.wait);
    assert.equal((await s.call('/parent/pin/check', { ...s.u, pin: '24680' })).status, 429, 'still closed for guessing');
    open(); on += 11 * 60000;
  }
  assert.ok(Math.max(...waits) <= 60, String(waits)); assert.equal(waits[0], 15);
  assert.equal(s.mails.length, 1); assert.deepEqual(s.mails[0].to, ['mum@example.com']);
  assert.equal((await s.call('/parent/pin/check', { ...s.u, pin: '24680' })).status, 200);
  } finally { Date.now = now; }
});
test('R4FAM-18 the message says that a parent need not wait', () => {
  const says = new Function("const lang = () => 'en';" + cut('ncPinSays') + ';return ncPinSays;')();
  assert.match(says({ body: { locked: true, wait: 60 } }), /Forgot PIN/);
  assert.doesNotMatch(says({ body: { left: 3 } }), /Forgot PIN/);
});
test('R4FAM-36 the server gives its clock, and quiet hours use it with the parent\'s time zone', async () => {
  const s = await server(); assert.ok(Math.abs((await s.call('/account/state', s.u)).j.now - Date.now()) < 5000);
  const ls = store(), hour = new Function('localStorage', cut('ncRuleHour') + ';return ncRuleHour;')(ls);
  const want = (tz) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(new Date()));
  assert.equal(hour('Asia/Jakarta'), want('Asia/Jakarta')); assert.equal(hour('Pacific/Kiritimati'), want('Pacific/Kiritimati'));
  ls.setItem('nc_clock_off', String(5 * 3600000)); assert.equal(hour('Asia/Jakarta'), (want('Asia/Jakarta') + 5) % 24);
});
test('R4FAM-20 resetting today\'s clock gives the time back, and the log keeps what was used', () => {
  const day = new Function(cut('ncStDay') + ';return ncStDay;')()(), ls = store({ nc_st_log: JSON.stringify({ [day]: { ms: 70 * 60000 } }) });
  const today = new Function('localStorage', [cut('ncStDay'), cut('ncStRead'), cut('ncStToday')].join('\n') + ';return ncStToday;')(ls);
  assert.equal(today(), 70 * 60000);
  const reset = NOVA.slice(NOVA.indexOf('window.ncScreenTimeReset = function'), NOVA.indexOf('/* Same screen, from the console'));
  new Function('localStorage', 'window', 'let preview;const unlockScreen=()=>{},set=(k,v)=>localStorage.setItem(k,v);' + cut('ncStDay') + cut('ncStRead') + reset + 'window.ncScreenTimeReset();')(ls, {});
  assert.equal(today(), 0);
  ls.setItem('nc_st_log', JSON.stringify({ [day]: { ms: 95 * 60000 } })); assert.equal(today(), 25 * 60000);
  ls.setItem('nc_st_spared', JSON.stringify({ day: '2020-01-01', ms: 9e9 })); assert.equal(today(), 95 * 60000, 'yesterday\'s does not count');
});
test('R4NOVA-06 leaving an account with rules needs the parent', async () => {
  const src = NOVA.slice(NOVA.indexOf('function ncRulesHold()'), NOVA.indexOf('/* Signing in with a recovery code'));
  const go = async (rules, typed, next) => { const asked = [], w = {};
    const ctx = { window: w, localStorage: store(rules ? { nc_rules: JSON.stringify(rules) } : {}), prompt: () => { asked.push(1); return typed; }, ncKey: () => 'k', ncCode: () => 'NOVA-A', ncOwnTag: (x) => x,
      ncPinSays: (e) => e.message, ncParentPin: async (p) => { if (p !== '24680') throw Object.assign(new Error('Wrong PIN'), { body: { left: 4 } }); return 'pass'; } };
    vm.runInNewContext(src, ctx); let r; try { r = await w.ncMayLeave(next); } catch (e) { r = e.message; } return [r, asked.length]; };
  const R = { dailyMinutes: 0, quietFrom: null, quietTo: null, locks: { games: true } }, NONE = { dailyMinutes: 0, quietFrom: null, quietTo: null, locks: { games: false } };
  assert.deepEqual(await go(R, null), [false, 1]); assert.deepEqual(await go(R, '11111'), ['Wrong PIN', 1]); assert.deepEqual(await go(R, '24680'), [true, 1]);
  assert.deepEqual(await go({ ...NONE, dailyMinutes: 60 }, null), [false, 1]); assert.deepEqual(await go({ ...NONE, quietFrom: 0, quietTo: 7 }, null), [false, 1]);
  assert.deepEqual(await go(null, null), [true, 0]); assert.deepEqual(await go(NONE, null), [true, 0]);
  assert.deepEqual(await go(R, null, 'NOVA-A'), [true, 0], 'the same account again'); assert.deepEqual(await go(R, null, 'NOVA-B'), [false, 1]);
  assert.match(read('profile.html'), /ncMayLeave\(\)\)\) return;/); assert.match(read('account.js'), /ncMayLeave\(out\.code\)/); assert.match(cut('ncSignIn'), /ncMayLeave\(out\.code\)[\s\S]*ncSwitchTo\(out\.code/);
});
test('R4FAM-34 no page promises an alert that is never sent', () => {
  for (const f of ['parent.html', 'pricing.html', 'pro.html', 'nova.js', ...langFiles, 'i18n-id.js', 'i18n-ui.js']) assert.deepEqual(read(f).match(/instant alerts|an alert the moment|and get alerts if harassment|alerts you, with one-tap|dapatkan peringatan jika|peringatan instan|alertas instant/g), null, f);
});
test('the shield the site asks for is the one it hands out, whole', () => {
  const v = JSON.parse(read('extension/manifest.json')), page = read('shield.html');
  assert.equal(/var NOW = '([\d.]+)'/.exec(read('shield-state.js'))[1], v.version);
  const files = ['background.js', 'options.html', 'options.js', ...v.content_scripts.flatMap((c) => [...c.js, ...(c.css || [])])];
  for (const f of new Set(files)) assert.ok(page.includes("'" + f + "'"), f + ' is not in the download');
});
test('every line the shield says has Indonesian', () => {
  const g = {}; new Function('globalThis', 'navigator', read('extension/words.js'))(g, { language: 'id' });
  const F = {}; new Function('globalThis', 'window', 'module', read('family-filter.js'))(F, F, undefined);
  const lines = [...read('extension/options.html').matchAll(/data-w[^>]*>([^<]+)</g)].map((m) => m[1]).concat([...read('extension/options.js').matchAll(/say\('((?:[^'\\]|\\.)+)'/g), ...read('extension/block.js').matchAll(/say\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]), F.NCFilter.CATEGORIES.map((c) => c.label));
  assert.ok(lines.length > 35); assert.deepEqual(lines.filter((x) => !g.NCWords.ID[x]), []);
});
test('R4FAM-37 what a parent reads on these pages has Indonesian', () => {
  const src = read('i18n-id.js');
  const has = (t) => src.includes('\n ' + JSON.stringify(t) + ':') || src.includes(JSON.stringify(t) + ': ');
  const plain = (t) => t.replace(/&nbsp;/g, ' ').replace(/&mdash;/g, '—').replace(/&rarr;/g, '→').replace(/&larr;/g, '←').replace(/&rsquo;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  for (const f of ['shield.html', 'parent.html', 'report.html']) {
    const page = read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|title)\b[\s\S]*?<\/\1>/g, '');
    const left = [...page.matchAll(/<(\/?[a-z0-9]+)([^>]*)>([^<]+)/gi)].filter((m) => !/data-t=/.test(m[2])).map((m) => plain(m[3])).filter((t) => (t.match(/[A-Za-z]{2,}/g) || []).length > 3 && / /.test(t) && !has(t));
    assert.deepEqual(left, [], f); assert.deepEqual([...page.matchAll(/>([^<]{400,})</g)].map((m) => plain(m[1])).filter((t) => t.length > 400 && !/data-t/.test(t)), [], f + ': longer than the translator reads');
  }
});
