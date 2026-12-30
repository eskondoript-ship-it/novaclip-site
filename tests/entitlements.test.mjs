/* What an account is entitled to, and who gets to say so.
   Findings SJ-02, SJ-03, SJ-11, PAY-02, FAKE-05, SEC-01, BE-03, SJ2-09. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';

let n = 0;
const load = (f) => import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../' + f, import.meta.url), 'utf8') + '\n//' + (++n)).toString('base64'));
function kv() {
  const map = new Map();
  return { map, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
}
const OWNER = 'the owner phrase', DAY = 86400000, RULE = Date.UTC(2026, 11, 24);
export async function setup(extra = {}) {
  const srv = (await load('leaderboard-worker.js')).default, DB = kv(); let ip = 0;
  const env = { DB, OWNER_PASS: OWNER, PEPPER: 'p', AI_TOKEN_SECRET: 'token-secret-token-secret', CERT_SECRET: 'cert-secret', ...extra };
  const call = async (path, body) => {
    const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST',
      headers: { 'CF-Connecting-IP': '10.0.' + (++ip >> 8) + '.' + (ip & 255) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, {});
    return { status: r.status, j: await r.json() };
  };
  const user = async () => (await call('/account', {})).j;
  return { call, user, DB, env, bare: (c) => c.replace(/^NOVA|-/g, '') };
}
export async function at(ms, fn) { const real = Date.now; Date.now = () => ms; try { return await fn(); } finally { Date.now = real; } }
const session = () => { const exp = Date.now() + 1e6, nonce = 'ab'.repeat(12);
  return 'o1.' + exp + '.' + nonce + '.' + createHmac('sha256', OWNER).update('nc-owner-session|o1|' + exp + '|' + nonce).digest('hex'); };
const left = (t, now) => Math.round((t.until - now) / DAY);

test('a new account gets four weeks, once, and nothing restarts it', async () => {
  const s = await setup(), now = RULE + 3 * DAY;
  const a = await at(now, s.user);
  const t = (await at(now, () => s.call('/account/state', a))).j.trial;
  assert.equal(left(t, now), 28);
  const later = now + 20 * DAY;
  assert.equal(left((await at(later, () => s.call('/account/state', { ...a, trial: { started: new Date(RULE - DAY).toISOString(), until: new Date(later + 40 * DAY).toISOString() } }))).j.trial, later), 8);
  assert.equal((await at(now + 27 * DAY, () => s.call('/ai/token', a))).j.tier, 'trial');
  assert.equal((await at(now + 29 * DAY, () => s.call('/ai/token', a))).j.tier, 'free');
});

test('somebody already on a trial finishes the round they are in, and there is no next one', async () => {
  const s = await setup(), now = RULE + DAY;
  const a = await at(RULE - 30 * DAY, s.user), code = s.bare(a.code);
  /* the browser kept it: round three, five days to go */
  s.DB.map.set('save:' + a.key, JSON.stringify({ at: 1, data: { nc_trial: JSON.stringify({ started: new Date(now - 37 * DAY).toISOString(), until: new Date(now + 5 * DAY).toISOString(), rounds: 3 }) } }));
  assert.equal(left((await at(now, () => s.call('/account/state', a))).j.trial, now), 5);
  /* only the server knew, from the AI: 30 days in is round three, which ends on day 42 */
  const b = await at(RULE - 30 * DAY, s.user);
  s.DB.map.set('aitrial:' + s.bare(b.code), String(RULE - 30 * DAY));
  assert.equal(left((await at(now, () => s.call('/account/state', b))).j.trial, now), 11);
  /* only the browser knows, and it cannot ask for more than a round */
  const c = await at(RULE - DAY, s.user);
  const got = (await at(now, () => s.call('/account/state', { ...c, trial: { started: '2026-01-01T00:00:00Z', until: '2030-01-01T00:00:00Z' } }))).j.trial;
  assert.ok(left(got, now) <= 13);
  /* one that had ended stays ended */
  const d = await at(RULE - 90 * DAY, s.user);
  s.DB.map.set('save:' + d.key, JSON.stringify({ at: 1, data: { nc_trial: JSON.stringify({ started: new Date(RULE - 80 * DAY).toISOString(), ended: true }) } }));
  assert.ok((await at(now, () => s.call('/account/state', d))).j.trial.until <= now);
  assert.ok(code);
});

test('a plan typed into a browser never reaches the account or another device', async () => {
  const s = await setup(), a = await s.user();
  await s.call('/save', { key: a.key, data: { nc_points: '5', nc_pro: '{"tier":"bundle","tools":true}', nc_trial: '{"started":"2020"}', nc_subscription: 'x', nc_cert_enrolled: '["Master Certificate"]' } });
  const back = JSON.parse(s.DB.map.get('save:' + a.key)).data;
  assert.deepEqual(back, { nc_points: '5' });
  assert.equal((await s.call('/account/state', a)).j.pro, null);
});

test('the owner can put a plan back by hand, and nobody else can', async () => {
  const s = await setup(), a = await s.user();
  const handle = (await s.call('/account/handle', a)).j.handle;
  assert.equal((await s.call('/admin/plan', { owner: 'nope', handle, plan: 'bundle', months: 1 })).status, 403);
  assert.equal((await s.call('/admin/plan', { owner: session(), handle, plan: 'everything', months: 1 })).status, 400);
  assert.equal((await s.call('/admin/plan', { owner: session(), handle, plan: 'bundle', months: 1 })).status, 200);
  assert.deepEqual((await s.call('/account/state', a)).j.pro.plans, ['bundle']);
});

/* ---- the parent's PIN ---------------------------------------------------- */
async function family(s) {                     /* an account whose parent confirmed an address */
  const a = await s.user(); let mail = '';
  const was = globalThis.fetch;
  globalThis.fetch = async (u, i) => { mail = (JSON.parse(i.body).text.match(/\b\d{6}\b/) || [])[0]; return new Response('{}'); };
  try { await s.call('/parent/email/start', { ...a, email: 'mum@example.com' }); } finally { globalThis.fetch = was; }
  const ok = (await s.call('/parent/email/check', { ...a, code6: mail })).j;
  return { a, pass: ok.pass, ok };
}
const MAIL = { MAIL_KEY: 'k', MAIL_FROM: 'NovaClip <hi@novaclip.org>' };

test('a child with the account key can neither set, guess nor reset the parent PIN', async () => {
  const s = await setup(MAIL), { a, pass, ok } = await family(s);
  assert.equal(ok.email.includes('mum@'), false, 'the address comes back masked');
  assert.equal((await s.call('/parent/pin/set', { ...a, pin: '11111' })).status, 403);
  assert.equal((await s.call('/parent/pin/set', { ...a, pin: '11111', device: true })).status, 403, 'not once an address is confirmed');
  assert.equal((await s.call('/parent/pin/set', { ...a, pin: '48213', pass })).status, 200);
  assert.ok(!s.DB.map.get('rpin:' + s.bare(a.code)).includes('48213'));
  /* somebody else's inbox does not make somebody a parent */
  assert.equal((await s.call('/parent/email/start', { ...a, email: 'kid@example.com' })).status, 403);
  const t0 = Date.now(); let last;
  for (let i = 0; i < 5; i++) last = await s.call('/parent/pin/check', { ...a, pin: '0000' + i });
  assert.equal(last.status, 429); assert.equal(last.j.wait, 15);
  assert.equal((await s.call('/parent/pin/check', { ...a, pin: '48213' })).status, 429, 'closed for the right one too');
  await at(t0 + 16 * 60000, async () => {
    assert.equal((await s.call('/parent/pin/check', { ...a, pin: '48213' })).status, 200);
    for (let i = 0; i < 5; i++) last = await s.call('/parent/pin/check', { ...a, pin: '0000' + i });
    assert.equal(last.j.locked, true);
  });
});

test('a PIN from before still works, and is moved to the keyed kind', async () => {
  const s = await setup(), a = await s.user(), code = s.bare(a.code);
  const { createHash } = await import('node:crypto');
  s.DB.map.set('rpin:' + code, createHash('sha256').update('novaclip-salt-v1:13579').digest('hex'));
  assert.equal((await s.call('/parent/pin/check', { ...a, pin: '13578' })).status, 403);
  const r = await s.call('/parent/pin/check', { ...a, pin: '13579' });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(s.DB.map.get('rpin:' + code)).v, 2);
  assert.equal((await s.call('/parent/pin/check', { ...a, pin: '13579' })).status, 200);
});

test('rules, buying and consent to earn need the parent, and the rules hold on the server', async () => {
  const s = await setup(MAIL), { a, pass } = await family(s);
  await s.call('/parent/pin/set', { ...a, pin: '48213', pass });
  await s.call('/account/age', { ...a, age: 15 });
  const p2 = (await s.call('/parent/pin/check', { ...a, pin: '48213' })).j.pass;
  const rules = { locks: { ai: true, community: true } };
  assert.equal((await s.call('/parent/rules', { ...a, rules })).status, 403);
  assert.equal((await s.call('/parent/rules', { ...a, rules, pass: p2.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')) })).status, 403);
  assert.equal((await s.call('/parent/rules', { ...a, rules, pass: p2 })).status, 200);
  assert.equal((await s.call('/post', { ...a, name: 'Ana', text: 'hello there' })).j.error, 'parent_off');
  assert.equal((await s.call('/ai/token', a)).j.error, 'parent_off');
  assert.equal((await s.call('/entitlement/ticket', a)).j.needpin, true);
  assert.ok((await s.call('/entitlement/ticket', { ...a, pass: p2 })).j.ticket);
  assert.equal((await s.call('/academy/consent', { ...a, allow: true, age: 16, parentName: 'Mum' })).status, 403);
  await at(Date.now() + 4000, async () => {
    assert.equal((await s.call('/academy/consent', { ...a, allow: true, age: 16, parentName: 'Mum', pass: p2 })).status, 200);
    assert.equal(JSON.parse(s.DB.map.get('teach:' + s.bare(a.code))).payee.email, 'mum@example.com');
  });
});

test('quiet hours use the family clock', async () => {
  const s = await setup(), a = await s.user(), code = s.bare(a.code);
  await s.call('/account/age', { ...a, age: 15 });
  s.DB.map.set('rules:' + code, JSON.stringify({ quietFrom: 22, quietTo: 7, tz: 'Asia/Jakarta', locks: {} }));
  await at(Date.UTC(2027, 0, 5, 16), async () => assert.equal((await s.call('/post', { ...a, name: 'A', text: 'good evening' })).j.off, 'quiet'));   /* 23:00 there */
  await at(Date.UTC(2027, 0, 5, 9), async () => assert.equal((await s.call('/post', { ...a, name: 'A', text: 'good afternoon' })).status, 200));
});

test('an account that never said its age gets into nothing with other people in it', async () => {
  const s = await setup(), a = await s.user();
  assert.equal((await s.call('/post', { ...a, name: 'A', text: 'hello' })).j.error, 'age_needed');
});

/* ---- certificates and gifts ---------------------------------------------- */
test('a certificate needs the course and work that was not all typed in one go', async () => {
  const s = await setup(), a = await s.user(), code = s.bare(a.code), now = Date.now();
  const data = { nc_points_lifetime: '99999', nc_skills: JSON.stringify({ yt_connect: 99, edit_export: 99, trend_scan: 99, ai_ask: 99, idea_save: 99, analytics: 99, focus: 99, editing: 99, community: 99, reaction: 99, aim: 99, fair_fight: 99 }) };
  await s.call('/save', { key: a.key, data });
  assert.equal((await s.call('/cert/issue', { ...a, tier: 'Master Certificate', name: 'Ana' })).status, 402);
  s.DB.map.set('pro:' + code, JSON.stringify({ plans: ['master', 'basic'], until: {} }));
  await at(now + 6000, async () => assert.equal((await s.call('/cert/issue', { ...a, tier: 'Master Certificate', name: 'Ana' })).j.error, 'not earned yet'));
  for (let d = 1; d <= 3; d++) await at(now + d * DAY, () => s.call('/save', { key: a.key, data: { ...data, nc_ideas: 'x' + d } }));
  await at(now + 4 * DAY, async () => {
    assert.equal((await s.call('/cert/issue', { ...a, tier: 'Master Certificate', name: 'kontol' })).status, 400, 'R4ACC-16: not a name');
    const c = (await s.call('/cert/issue', { ...a, tier: 'Master Certificate', name: 'Ana' })).j;
    assert.ok(c.serial, JSON.stringify(c));
    assert.equal((await s.call('/cert/verify?c=' + c.serial)).j.valid, true);
  });
});

test('the coins in a gift are given once', async () => {
  const s = await setup(), [a, b, c] = [await s.user(), await s.user(), await s.user()];
  assert.equal((await s.call('/gift/new', { ...a, pts: 5000 })).status, 400);
  const id = (await s.call('/gift/new', { ...a, pts: 50 })).j.id;
  assert.equal((await s.call('/gift/take', { ...a, id })).status, 403);
  assert.equal((await s.call('/gift/take', { ...b, id })).j.pts, 50);
  assert.equal((await s.call('/gift/take', { ...c, id })).status, 409);
  assert.equal((await s.call('/gift/take', { ...b, id })).status, 409);
});
