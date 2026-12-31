/* The service worker itself, with a small store and a network that can answer, refuse or say nothing. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), O = 'https://novaclip.org';
function worker({ held = {}, net }) {
  const store = new Map(Object.entries(held)), on = {}, slow = [], url = (r) => new URL(typeof r === 'string' ? r : r.url, O).href, res = (body, ok = true) => ({ body, ok, status: ok ? 200 : 500, type: 'basic', headers: new Headers(), clone() { return this; } });
  const match = async (r, o = {}) => { const u = url(r); for (const [k, v] of store) if (new URL(k, O).href === u || (o.ignoreSearch && new URL(k, O).href.split('?')[0] === u.split('?')[0])) return res(v); };
  const cache = { match, put: async (r, x) => { store.set(url(r).slice(O.length), x.body); }, keys: async () => [...store.keys()].map((k) => ({ url: O + k })) };
  const self = { location: { origin: O }, addEventListener: (n, f) => { on[n] = f; }, skipWaiting() {}, clients: {} };
  new Function('self', 'caches', 'fetch', 'setTimeout', 'Request', src)(self, { open: async () => cache, match, keys: async () => [], delete: async () => {} }, async (r) => net(url(r).slice(O.length), res), (f, ms) => { slow.push(ms); return setTimeout(f, 5); }, class { constructor(u) { this.url = O + u; } });
  const go = async (path, mode = 'navigate') => { let out; const more = []; on.fetch({ request: { url: O + path, method: 'GET', mode, headers: new Headers() }, respondWith: (p) => { out = p; }, waitUntil: (p) => more.push(p) }); const r = await Promise.race([out, new Promise((ok) => setTimeout(() => ok('NOTHING'), 150))]); await new Promise((ok) => setTimeout(ok, 5)); return r && r.body ? r.body : r; };
  return { go, store, slow, on };
}
const down = () => { throw new TypeError('no network'); };
test('R4SITE-08 without a network the home page opens at every address it has', async () => {
  const w = worker({ held: { '/': 'home', '/offline.html': 'offline', '/start.html': 'start' }, net: down });
  assert.equal(await w.go('/'), 'home'); assert.equal(await w.go('/index.html'), 'home'); assert.equal(await w.go('/index.html?x=1'), 'home'); assert.equal(await w.go('/start'), 'start'); assert.equal(await w.go('/start.html?a=1'), 'start');
  assert.equal(await w.go('/study.html'), 'offline', 'never opened: still the honest page');
  const seen = worker({ net: (p, res) => res('x' + p) }); await seen.go('/index.html'); await seen.go('/tools'); assert.deepEqual([...seen.store.keys()], ['/', '/tools.html'], 'one copy of a page, not one for each way to write its address');
  assert.match(readFileSync(new URL('../offline.html', import.meta.url), 'utf8'), /<a href='\/'>Go to the home page/);
});
test('R4SITE-09 what follows the question mark is not kept, and the payment page not at all', async () => {
  const w = worker({ net: (p, res) => res('x' + p) }); await w.go('/pay-return.html?session_id=cs_1'); await w.go('/pay-return?session_id=cs_1'); await w.go('/tools.html?t=charcount'); await w.go('/a.js?v=2', 'no-cors');
  assert.deepEqual([...w.store.keys()], ['/tools.html', '/a.js?v=2']);
  let p; w.on.message({ data: { type: 'KEEP', paths: ['/pay-return.html', '/start.html?x=1', '/ok.js'] }, waitUntil: (x) => { p = x; } }); await p; assert.ok(![...w.store.keys()].some((k) => /pay-return|start\.html\?/.test(k))); assert.ok(w.store.has('/ok.js'));
});
test('R4SITE-20 a server that never answers gives way to the stored copy', async () => {
  const w = worker({ held: { '/start.html': 'old', '/nova.js': 'old js' }, net: () => new Promise(() => {}) }); assert.equal(await w.go('/start.html'), 'old'); assert.equal(await w.go('/nova.js', 'no-cors'), 'old js'); assert.ok(w.slow.length === 2 && w.slow.every((ms) => ms >= 3000 && ms <= 6000)); assert.equal(await w.go('/new.html'), 'NOTHING', 'nothing stored: it goes on waiting for the server');
  const fast = worker({ held: { '/start.html': 'old' }, net: (p, res) => res('new') }); assert.equal(await fast.go('/start.html'), 'new'); assert.equal(fast.store.get('/start.html'), 'new');
  const late = worker({ held: { '/start.html': 'old' }, net: (p, res) => new Promise((ok) => setTimeout(() => ok(res('late')), 40)) }); assert.equal(await late.go('/start.html'), 'old'); await new Promise((ok) => setTimeout(ok, 60)); assert.equal(late.store.get('/start.html'), 'late', 'the answer that came late is there next time');
});
test('PHONE-20 an error of the server for a moment gives way to the stored copy, a 404 does not', async () => {
  const says = (n) => (p, res) => ({ ...res('error ' + n, false), status: n }), held = { '/start.html': 'old', '/nova.js': 'old js' };
  for (const n of [500, 503, 429]) { const w = worker({ held: { ...held }, net: says(n) }); assert.equal(await w.go('/start.html'), 'old', String(n)); assert.equal(await w.go('/nova.js', 'no-cors'), 'old js'); assert.equal(w.store.get('/start.html'), 'old'); }
  assert.equal(await worker({ held: { ...held }, net: says(404) }).go('/start.html'), 'error 404'); assert.equal(await worker({ net: says(503) }).go('/start.html'), 'error 503', 'no copy: the error itself');
});
