import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
let n = 0;
const load = (f) => import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../' + f, import.meta.url), 'utf8') + '\n//' + (++n)).toString('base64'));
function kv() { const map = new Map(); const w = { n: 0 };
  return { map, w, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    put: async (k, v) => { w.n++; map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) }; }

async function rig() {
  const srv = (await load('leaderboard-worker.js')).default;
  const DB = kv(); let ip = 0;
  const env = { DB, GRANT_SECRET: 'g', OWNER_PASS: 'o', PEPPER: 'p' };
  const call = (path, body, o = {}) => srv.fetch(new Request('https://s.test' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'CF-Connecting-IP': o.ip || '10.0.0.' + (++ip & 255), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body) }), env, {})
    .then(async r => ({ status: r.status, j: await r.json().catch(() => ({})) }));
  const clean = (c) => String(c).replace(/^NOVA|-/g, '');
  const newUser = async (age) => { const u = (await call('/account', {})).j; await call('/account/age', { ...u, age }); DB.map.set('k2c:' + u.key, clean(u.code)); u.ccode = clean(u.code); return u; };
  return { DB, call, newUser };
}

test('a barred under-13 account cannot post a score (R4ACC-09/R4SOC-31)', async () => {
  const { call, newUser } = await rig();
  const kid = await newUser(11);               // under 13 -> blocked
  const r = await call('/scores', { key: kid.key, game: 'flap', score: 500, name: 'KidQu' });
  assert.equal(r.status, 403, 'under-13 score should be refused');
  assert.equal(r.j.error, 'under-13');
});

test('a parent games lock applies even when only the key is sent (R4ACC-10)', async () => {
  const { DB, call, newUser } = await rig();
  const teen = await newUser(15);
  const code = teen.ccode;
  DB.map.set('rules:' + code, JSON.stringify({ locks: { games: true }, quietFrom: null, quietTo: null, tz: 'Asia/Jakarta', dailyMinutes: 0 }));
  const r = await call('/scores', { key: teen.key, game: 'flap', score: 500, name: 'TeenQ' }); // key only, no code
  assert.equal(r.status, 403, 'games lock should apply');
  assert.equal(r.j.error, 'parent_off');
});

test('CONTROL: an ordinary teen can still post a score', async () => {
  const { call, newUser } = await rig();
  const teen = await newUser(15);
  const r = await call('/scores', { key: teen.key, game: 'flap', score: 500, name: 'GoodQ' });
  assert.equal(r.status, 200);
  assert.equal(r.j.ok, true);
});

test('a burst of parallel PIN guesses cannot escape the five-try limit (R4FAM-17)', async () => {
  const { DB, call, newUser } = await rig();
  const teen = await newUser(15);
  const code = teen.ccode;
  DB.map.set('rpin:' + code, createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); // real PIN 24680
  const tries = await Promise.all(Array.from({ length: 60 }, () =>
    call('/parent/pin/check', { code, key: teen.key, pin: '00000' })));           // all wrong
  const locked = tries.filter(t => t.status === 429).length;
  assert.ok(locked >= 50, 'most of a 60-guess burst must be locked out, got locked=' + locked);
  const t = await DB.get('pintry:' + code, 'json');
  assert.ok(t && (t.until > Date.now()), 'the account must end locked, not with the counter reset');
});
