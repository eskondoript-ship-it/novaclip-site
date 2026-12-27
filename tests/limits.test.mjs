/* LIMITS (R3A-05, R3I-04, 05, 06, 08): one home is one address, the count is exact, it hardly
   writes, and a question that got no answer is not paid for.   node --test tests/limits.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const DIR = process.env.SRC || new URL('..', import.meta.url).pathname; let n = 0;
const load = (f) => import('data:text/javascript;base64,' + Buffer.from(readFileSync(DIR + '/' + f, 'utf8') + '\n//' + (++n)).toString('base64'));
const kv = () => { const map = new Map(), meta = new Map(); let writes = 0; return { map, getWithMetadata: async (k) => ({ value: map.has(k) ? map.get(k) : null, metadata: meta.get(k) || null }), get writes() { return writes; }, get: async (k, t) => { await new Promise((r) => setTimeout(r, 2)); const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; }, put: async (k, v, o) => { writes++; map.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); else meta.delete(k); }, delete: async (k) => { writes++; map.delete(k); meta.delete(k); }, list: async ({ prefix = '' } = {}) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) }; };
const meter = (Meter) => { const objs = new Map(); return { idFromName: (k) => k, get: (k) => { if (!objs.has(k)) { const m = new Map(); let q = Promise.resolve(); const o = new Meter({ storage: { get: async (x) => m.get(x), put: async (x, v) => { m.set(x, v); }, setAlarm: async () => {}, deleteAll: async () => m.clear() } }); objs.set(k, { fetch: (u, i) => (q = q.then(() => o.fetch(new Request(u, i)))) }); } return objs.get(k); } }; };
async function ai(env = {}, bind) {
  const mod = await load('ai-worker.js'), e = { GEMINI_API_KEY: 'k', RL: kv(), ...env }; if (bind) e.METER = meter(mod.Meter); let status = 200;
  globalThis.fetch = async () => { await new Promise((r) => setTimeout(r, 2)); return new Response(JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: 'hello' }] }, finishReason: 'STOP' }] } : { error: { message: 'no' } }), { status }); };
  const post = async (ip, path = '/', body) => { const r = await mod.default.fetch(new Request('https://w.test' + path, { method: 'POST', headers: { Origin: 'https://novaclip.org', 'CF-Connecting-IP': ip }, body: JSON.stringify(body || { provider: 'gemini', model: 'gemini-3.6-flash', payload: { contents: [{ parts: [{ text: 'hi' }] }] } }) }), e, {}); return { status: r.status, left: +r.headers.get('X-NC-Budget-Left') }; };
  return { post, e, fail: (s) => { status = s; } };
}
test('R3I-04 a new IPv6 address on the same line is not a new person', async () => {
  const s = await ai({ BUDGET_CREDITS: '10' }); let ok = 0;
  for (let i = 0; i < 14; i++) if ((await s.post('2001:db8:aa:1:' + (i + 1).toString(16) + '::' + i)).status === 200) ok++;
  assert.equal(ok, 10); assert.equal((await s.post('2001:db8:aa:2::1')).status, 200, 'the neighbour is somebody else');
  assert.equal((await s.post('::ffff:198.51.100.9')).left, 9); assert.equal((await s.post('198.51.100.9')).left, 8, 'the same IPv4 either way it is written');
});
for (const bind of [false, true]) test('R3I-05 asked all at once, the allowance is still the allowance' + (bind ? ' (METER)' : ''), async () => {
  const s = await ai({ BUDGET_CREDITS: '10' }, bind); const r = await Promise.all(Array.from({ length: 18 }, () => s.post('198.51.100.1')));
  assert.equal(r.filter((x) => x.status === 200).length, 10); if (bind) assert.equal(s.e.RL.writes, 0);
});
test('R3I-06 a month of questions costs the database a handful of writes, and is remembered', async () => {
  const s = await ai({ BUDGET_CREDITS: '100' }); for (let i = 0; i < 100; i++) { const t = Date.now; Date.now = () => t() + i * 4000; try { assert.equal((await s.post('198.51.100.2')).status, 200, 'question ' + i); } finally { Date.now = t; } }
  assert.ok(s.e.RL.writes <= 10, 'writes: ' + s.e.RL.writes);
  const again = await ai({ BUDGET_CREDITS: '100', RL: s.e.RL }); assert.equal((await again.post('198.51.100.2')).status, 429, 'another copy of the worker knows');
});
test('R3I-08 a question that got no answer is not charged, and not written down', async () => {
  const s = await ai({ BUDGET_CREDITS: '10' }); assert.equal((await s.post('198.51.100.3')).left, 9); const w = s.e.RL.writes;
  s.fail(503); for (let i = 0; i < 5; i++) assert.ok((await s.post('198.51.100.3')).status >= 500); assert.equal((await s.post('198.51.100.3', '/tts', { text: 'hello' })).status, 503); assert.equal(s.e.RL.writes, w);
  s.fail(200); assert.equal((await s.post('198.51.100.3')).left, 8);
});
/* ---- the accounts database: 1,000 writes a day for everybody ---- */
async function accounts(bind) {
  const mod = await load('leaderboard-worker.js'), env = { DB: kv(), PEPPER: 'p' }; if (bind) { const objs = new Map(); env.METER = { idFromName: (k) => k, get: (k) => { if (!objs.has(k)) { const m = new Map(); objs.set(k, new mod.Meter({ storage: { get: async (x) => m.get(x), put: async (x, v) => { m.set(x, v); }, setAlarm: async () => {}, deleteAll: async () => m.clear() } })); } return { fetch: (u, i) => objs.get(k).fetch(new Request(u, i)) }; } }; }
  let shift = 0; const real = Date.now, call = async (path, body, ip = '10.1.1.1', srv = mod) => { shift += 6000; Date.now = () => real() + shift; try { const r = await srv.default.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), env, {}); return { status: r.status, j: await r.json().catch(() => ({})) }; } finally { Date.now = real; } };
  const user = async (ip, age = 15) => { const u = (await call('/account', {}, ip)).j; await call('/account/age', { ...u, age }, ip); return u; };
  return { call, user, env };
}
for (const bind of [false, true]) test('R3A-05 one account cannot use up the day' + (bind ? ' (METER)' : ''), async () => {
  const s = await accounts(bind), a = await s.user('10.1.1.1'); let w = s.env.DB.writes;
  for (let i = 0; i < 150; i++) await s.call('/account/age', { ...a, age: 14 + i % 2 });
  assert.ok(s.env.DB.writes - w <= 4, 'ages: ' + (s.env.DB.writes - w)); w = s.env.DB.writes;
  for (let i = 0; i < 40; i++) await s.call('/groups/create', { ...a, groupName: 'team ' + i });
  assert.ok(s.env.DB.writes - w <= 22, 'groups: ' + (s.env.DB.writes - w)); assert.equal(JSON.parse(s.env.DB.map.get('mygrp:' + a.code.replace(/^NOVA|-/g, ''))).length, 10);
  /* and round every limit of its own: make one, leave it, make one */
  for (let i = 0; i < 200; i++) { const g = (await s.call('/groups', { ...a })).j.groups; if (!g || !g.length) break; await s.call('/groups/leave', { ...a, group: g[0].id }); if ((await s.call('/groups/create', { ...a, groupName: 'again' })).status === 429) break; }
  assert.ok(s.env.DB.writes < 150, 'all of it: ' + s.env.DB.writes);
  const no = await s.call('/groups/create', { ...a, groupName: 'more' }); assert.equal(no.status, 429); assert.match(no.j.detail, /midnight UTC/);
  assert.equal((await s.call('/account/delete', { ...a, confirm: a.code })).status, 200, 'and it can still be deleted');
  const b = await s.user('10.9.9.9'); assert.equal((await s.call('/groups/create', { ...b, groupName: 'others' }, '10.9.9.9')).status, 200, 'nobody else notices');
});
test('R3A-05 nor can one connection, with many accounts or many IPv6 addresses', async () => {
  const s = await accounts(); let i = 0;
  for (; i < 400; i++) { const ip = '2001:db8:1:1::' + i.toString(16), u = (await s.call('/account', {}, ip)).j; if (!u.code) break; await s.call('/account/age', { ...u, age: 15 }, ip); for (const n of ['a', 'b']) await s.call('/groups/create', { ...u, groupName: n + ' team' }, ip); }
  assert.ok(s.env.DB.writes <= 470, 'writes: ' + s.env.DB.writes);
  const more = await load('leaderboard-worker.js'), w = s.env.DB.writes; await s.call('/account', {}, '2001:db8:1:1::ffff', more); assert.equal(s.env.DB.writes, w, 'another copy of the server knows too');
});
