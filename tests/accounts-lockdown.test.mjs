/* leaderboard-worker + pay-worker — the account cannot be taken, and what was
   paid for is what is switched on
   ==========================================================================
   Drives both real handlers, wired to each other, over a stub KV. Findings
   BE-01, BE-02, BE-04, BE-20..24, SJ2-01, SJ2-06, SJ-12, SJ-24, PAY-01..04.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHmac, createHash } from 'node:crypto';

let n = 0;
const load = (f) => import('data:text/javascript;base64,' + Buffer.from(readFileSync(new URL('../' + f, import.meta.url), 'utf8') + '\n//' + (++n)).toString('base64'));
function kv() {
  const map = new Map(); const w = { n: 0 };
  return { map, w, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    put: async (k, v) => { w.n++; map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
}
/* a PIN as the oldest accounts have it; a new one takes an email, tested elsewhere */
const setPin = (map, u, pin) => map.set('rpin:' + u.code.replace(/^NOVA|-/g, ''), createHash('sha256').update('novaclip-salt-v1:' + pin).digest('hex'));
const GRANT = 'grant-secret-for-tests', HOOK = 'whsec_test', OWNER = 'the owner phrase';
async function setup() {
  const srv = (await load('leaderboard-worker.js')).default, payMod = (await load('pay-worker.js')).default;
  const DB = kv(); let ip = 0;
  const env = { DB, GRANT_SECRET: GRANT, OWNER_PASS: OWNER, PEPPER: 'p' };
  const call = async (path, body, o = {}) => {
    const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST',
      headers: { 'CF-Connecting-IP': o.ip || '10.0.' + (++ip >> 8) + '.' + (ip & 255), ...(o.h || {}) },
      body: body === undefined ? undefined : JSON.stringify(body) }), env, {});
    return { status: r.status, j: await r.json() };
  };
  const user = async (name) => {
    const u = { ...(await call('/account', {})).j, name };
    await call('/account/age', { ...u, age: 15 });
    setPin(DB.map, u, '24680');
    return u;
  };
  const stripe = [];
  const penv = { STRIPE_SECRET_KEY: 'rk_live_abc', STRIPE_WEBHOOK_SECRET: HOOK, GRANT_URL: 'https://s.test', GRANT_SECRET: GRANT };
  const pay = async (path, init = {}, e = penv) => {
    const was = globalThis.fetch;
    globalThis.fetch = async (u, i) => {
      u = String(u);
      if (u.startsWith('https://s.test')) return pay.down ? new Response('no', { status: 503 }) : srv.fetch(new Request(u, i), env, {});
      stripe.push(new URLSearchParams(i.body)); return new Response(JSON.stringify(pay.session || { id: 'cs_live_1', url: 'https://checkout.stripe.com/x' }));
    };
    try { const r = await payMod.fetch(new Request('https://p.test' + path, init), e, {}); return { status: r.status, j: await r.json() }; }
    finally { globalThis.fetch = was; }
  };
  const hook = (type, object, created = Math.floor(Date.now() / 1000)) => {
    const raw = JSON.stringify({ id: 'evt_' + (++n), type, created, data: { object } }), t = Math.floor(Date.now() / 1000);
    return pay('/webhook', { method: 'POST', body: raw, headers: { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', HOOK).update(t + '.' + raw).digest('hex') } });
  };
  const plans = async (u) => ((await call('/account/state', { code: u.code, key: u.key })).j.pro || { plans: [] }).plans;
  const buy = (u, body, o) => pay('/checkout', { method: 'POST', headers: { Origin: 'https://novaclip.org', 'CF-Connecting-IP': '9.9.9.' + (++ip & 255) }, body: JSON.stringify(body) }, o);
  const ticket = async (u) => (await call('/entitlement/ticket', { code: u.code, key: u.key, pin: '24680' })).j.ticket;
  return { srv, call, user, DB, env, pay, hook, plans, buy, ticket, stripe, penv };
}
const session = () => { const exp = Date.now() + 1e6, nonce = 'ab'.repeat(12);
  return 'o1.' + exp + '.' + nonce + '.' + createHmac('sha256', OWNER).update('nc-owner-session|o1|' + exp + '|' + nonce).digest('hex'); };
const bare = (c) => c.replace(/^NOVA|-/g, '');

/* ---- the takeover -------------------------------------------------------- */
test('nothing public or shared carries an account code or a key', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  await s.call('/post', { ...a, text: 'hello everyone' });
  const h = (await s.call('/account/handle', a)).j.handle;
  assert.match(h, /^NC-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal((await s.call('/friends/add', { ...b, friend: h })).status, 200);
  const seen = [await s.call('/feed'), await s.call('/feed', { ...b, room: 'main' }), await s.call('/friends', a)];
  const req = seen[2].j.requests[0];
  assert.equal((await s.call('/friends/accept', { ...a, friend: req.id })).status, 200);
  seen.push(await s.call('/friends', a), await s.call('/friends', b), await s.call('/post', { ...b, text: 'hi Ana' }));
  assert.equal(seen[3].j.friends[0].name, 'Budi'); assert.equal(seen[4].j.friends.length, 1);
  const all = JSON.stringify(seen);
  for (const x of [a, b]) for (const secret of [bare(x.code), x.code, x.key]) assert.ok(!all.includes(secret), secret);
  assert.equal(seen[1].j.posts[0].mine, undefined);
  assert.equal((await s.call('/feed', { ...a, room: 'main' })).j.posts.find((p) => p.name === 'Ana').mine, true);
});
test('the short code signs nobody in; a recovery code does, and a new one ends the old', async () => {
  const s = await setup(), a = await s.user('Ana');
  const old = await s.call('/account/resolve', { code: a.code });
  assert.equal(old.status, 410); assert.ok(!JSON.stringify(old.j).includes(a.key));
  const r1 = (await s.call('/account/recovery', a)).j.recovery;
  assert.match(r1, /^NOVA(-[A-Z2-9]{4}){4}$/); assert.ok(![...s.DB.map.entries()].flat().join().includes(r1.replace(/-/g, '').slice(4)));
  assert.deepEqual((await s.call('/account/resolve', { recovery: r1.toLowerCase() })).j, { key: a.key, code: a.code });
  assert.equal((await s.call('/account/recovery', { code: a.code, key: 'x'.repeat(32) })).status, 403);
  /* a second one, past the cooldown */
  const real = Date.now; Date.now = () => real() + 10000;
  try { const r2 = (await s.call('/account/recovery', a)).j.recovery;
    assert.equal((await s.call('/account/resolve', { recovery: r1 })).status, 404);
    assert.equal((await s.call('/account/resolve', { recovery: r2 })).status, 200); } finally { Date.now = real; }
});
test('a changed key: the old one is dead, the save, plans, name and password follow', async () => {
  const s = await setup(), a = await s.user('Ana');
  await s.call('/save', { key: a.key, data: { nc_points: '50' } });
  await s.call('/scores', { game: 'flap', score: 9, name: 'Ana', key: a.key, code: a.code });
  await s.call('/account/register', { username: 'ana.p', authKey: 'a'.repeat(64), key: a.key, code: a.code });
  assert.equal((await s.call('/account/state', a)).j.rotate, false);
  await s.call('/post', { ...a, text: 'hello' });
  /* from the days when a post went out with its account code on it */
  s.DB.map.set('feed:main', JSON.stringify(JSON.parse(s.DB.map.get('feed:main')).map((p) => ({ ...p, at: Date.UTC(2026, 11, 1) }))));
  assert.equal((await s.call('/admin/exposed', { owner: 'nope', apply: true })).status, 403);
  assert.deepEqual((await s.call('/admin/exposed', { owner: session() })).j, { ok: true, accounts: 1, applied: false });
  await s.call('/admin/exposed', { owner: session(), apply: true });
  const real = Date.now; Date.now = () => real() + 700000;
  try {
    assert.equal((await s.call('/account/state', a)).j.rotate, true);
    const r = (await s.call('/account/rotate', a)).j;
    assert.notEqual(r.key, a.key); const b = { ...a, key: r.key };
    assert.equal((await s.call('/save', undefined, { h: { 'X-NC-Key': r.key } })).j.data.nc_points, '50');
    const dead = await s.call('/save', undefined, { h: { 'X-NC-Key': a.key } });
    assert.equal(dead.status, 401); assert.ok(!JSON.stringify(dead.j).includes(r.key));
    assert.equal((await s.call('/post', { ...a, text: 'x' })).status, 401);
    assert.equal((await s.call('/account/state', b)).j.rotate, false);
    assert.equal((await s.call('/scores', { game: 'flap', score: 99, name: 'Ana', key: r.key, code: a.code })).status, 200);
    const back = (await s.call('/account/login', { username: 'ana.p', authKey: 'a'.repeat(64) })).j;
    assert.equal(back.key, r.key); assert.equal(back.code, a.code);
  } finally { Date.now = real; }
});
test('a code alone tells a stranger nothing', async () => {
  const s = await setup(), a = await s.user('Ana');
  s.DB.map.set('lst:L1', JSON.stringify({ id: 'L1', code: bare(a.code), by: 'Ana Real Name', title: 't', blurb: 'b', cat: 'editing', level: 'starter', price: 5, coins: 0, content: 'secret lesson' }));
  const r = await s.call('/academy/item', { id: 'L1', code: a.code });
  assert.equal(r.j.owner, false); assert.equal(r.j.certName, '');
  s.DB.map.set('susp:' + bare(a.code), String(Date.now() + 1e6));
  assert.equal((await s.call('/me', { code: a.code })).j.suspended, false);
  assert.equal((await s.call('/me', a)).j.suspended, true);
});
test('a group is read by its members', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const id = (await s.call('/groups/create', { ...a, groupName: 'film club' })).j.id;
  await s.call('/post', { ...a, room: 'g-' + id, text: 'members only' });
  assert.equal((await s.call('/feed?room=g-' + id)).status, 403);
  assert.equal((await s.call('/feed', { ...b, room: 'g-' + id })).status, 403);
  assert.equal((await s.call('/feed', { ...a, room: 'g-' + id })).j.posts.length, 1);
});

/* ---- reports ------------------------------------------------------------- */
test('a report is about a post that exists, and one person is one report', async () => {
  const s = await setup(), a = await s.user('Ana'); s.env.MOD_KEYS = a.key;
  assert.equal((await s.call('/report', { postId: "x' onmouseover='alert(1)" })).status, 400);
  assert.equal((await s.call('/report', { postId: 'aaaaaaaaaa' })).status, 404);
  await s.call('/post', { ...a, text: 'hello' });
  const id = (await s.call('/feed')).j.posts[0].id;
  assert.equal((await s.call('/report', { postId: id }, { ip: '1.1.1.1' })).status, 200);
  const w = s.DB.w.n, real = Date.now; Date.now = () => real() + 20000;
  try { assert.equal((await s.call('/report', { postId: id }, { ip: '1.1.1.1' })).j.already, true); } finally { Date.now = real; }
  assert.equal(s.DB.w.n, w);
  s.DB.map.set('mod:queue', JSON.stringify([...JSON.parse(s.DB.map.get('mod:queue')), { postId: "' onclick='x", state: 'open' }]));
  const q = (await s.call('/mod/queue', { key: a.key })).j.queue;
  assert.equal(q.length, 1); assert.equal(q[0].by, undefined); assert.equal(q[0].text, 'hello');
  await s.call('/mod/act', { key: a.key, act: 'suspend', postId: id, reason: 'test' });
  assert.ok(s.DB.map.has('susp:' + bare(a.code)));
});

/* ---- writes -------------------------------------------------------------- */
test('a thousand wrong passwords do not spend the day\'s writes', async () => {
  const s = await setup(); const real = Date.now; let t = real();
  Date.now = () => (t += 2000);
  try { let last; for (let i = 0; i < 1000; i++) last = await s.call('/account/login', { username: 'victim', authKey: 'b'.repeat(64) }, { ip: '6.6.6.6' });
    assert.ok(s.DB.w.n <= 10, 'writes: ' + s.DB.w.n); assert.ok([401, 429].includes(last.status)); } finally { Date.now = real; }
});
test('scores that would not show, and saves that change nothing, write nothing', async () => {
  const s = await setup(), a = await s.user('newcomer'); s.DB.w.n = 0;
  s.DB.map.set('scores:flap', JSON.stringify(Array.from({ length: 25 }, (_, i) => ({ name: 'p' + i, score: 1000 - i, at: 1 }))));
  const r = await s.call('/scores', { game: 'flap', score: 3, name: 'newcomer', key: a.key, code: a.code });
  assert.equal(r.status, 200); assert.equal(s.DB.w.n, 0);
  assert.equal((await s.call('/scores', { game: 'flap', score: 1900, name: 'winner', key: a.key, code: a.code })).j.rank, 1);
});

/* ---- money --------------------------------------------------------------- */
test('no signed ticket, no checkout; and none on a live key without the webhook', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
  for (const bad of [undefined, 'tkt_' + 'a'.repeat(32), t.slice(0, -1) + (t.endsWith('0') ? '1' : '0')]) assert.equal((await s.buy(a, { plan: 'tools', ticket: bad })).status, 401);
  assert.equal(s.stripe.length, 0);
  assert.equal((await s.buy(a, { plan: 'tools', ticket: t }, { ...s.penv, STRIPE_WEBHOOK_SECRET: undefined })).status, 503);
  assert.equal((await s.buy(a, { plan: 'tools', ticket: t })).status, 200);
  assert.equal(s.stripe[0].get('subscription_data[metadata][nc_ticket]'), t);
  let last; for (let i = 0; i < 10; i++) last = await s.buy(a, { plan: 'tools', ticket: t });
  assert.equal(last.status, 429);
});
test('finished is not paid', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
  const o = { id: 'cs_1', mode: 'payment', status: 'complete', payment_status: 'unpaid', payment_intent: 'pi_1', metadata: { nc_ticket: t, plan: 'basic', plans: 'basic' } };
  await s.hook('checkout.session.completed', o); assert.deepEqual(await s.plans(a), []);
  s.pay.session = o; const v = (await s.pay('/verify?session_id=cs_1')).j;
  assert.equal(v.paid, false); assert.equal(v.waiting, true); assert.ok(!('email' in v));
  await s.hook('checkout.session.async_payment_succeeded', { ...o, payment_status: 'paid' });
  assert.deepEqual(await s.plans(a), ['basic']);
});
test('every line of the cart is switched on', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
  await s.hook('checkout.session.completed', { id: 'cs_2', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_2', metadata: { nc_ticket: t, plan: 'basic', plans: 'basic,master' } });
  assert.deepEqual((await s.plans(a)).sort(), ['basic', 'master']);
});
test('a subscription ends when it is cancelled, when it lapses, and when it is refunded', async () => {
  const now = Math.floor(Date.now() / 1000), day = 86400;
  const start = async () => { const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
    await s.hook('checkout.session.completed', { id: 'cs', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', customer: 'cus_1', metadata: { nc_ticket: t, plan: 'tools', plans: 'tools', cycle: 'month' } }, now);
    assert.deepEqual(await s.plans(a), ['tools']); return [s, a]; };
  { const [s, a] = await start(); await s.hook('customer.subscription.deleted', { id: 'sub_1', customer: 'cus_1', metadata: {} }, now + 9);
    assert.deepEqual(await s.plans(a), []);
    await s.hook('invoice.paid', { subscription: 'sub_1', customer: 'cus_1', lines: { data: [{ period: { end: now + 60 * day } }] } }, now + 5);
    assert.deepEqual(await s.plans(a), [], 'an older event must not bring it back'); }
  { const [s, a] = await start(); const real = Date.now; Date.now = () => real() + 40 * day * 1000;
    try { assert.deepEqual(await s.plans(a), [], 'nobody renewed it'); } finally { Date.now = real; } }
  { const [s, a] = await start();
    await s.hook('invoice.paid', { customer: 'cus_1', parent: { subscription_details: { subscription: 'sub_1', metadata: {} } }, lines: { data: [{ period: { end: now + 62 * day } }] } }, now + 31 * day);
    const real = Date.now; Date.now = () => real() + 40 * day * 1000;
    try { assert.deepEqual(await s.plans(a), ['tools'], 'renewed'); } finally { Date.now = real; } }
  { const [s, a] = await start(); await s.hook('charge.refunded', { refunded: false, customer: 'cus_1' }, now + 9); assert.deepEqual(await s.plans(a), ['tools']);
    await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_x', customer: 'cus_1' }, now + 10); assert.deepEqual(await s.plans(a), []); }
});
test('ending one payment leaves what another one is paying for', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a), now = Math.floor(Date.now() / 1000);
  await s.hook('checkout.session.completed', { mode: 'payment', payment_status: 'paid', payment_intent: 'pi_9', customer: 'cus_1', metadata: { nc_ticket: t, plans: 'master' } }, now);
  await s.hook('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', subscription: 'sub_9', customer: 'cus_1', metadata: { nc_ticket: t, plans: 'family' } }, now + 1);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_9', customer: 'cus_1' }, now + 2);
  assert.deepEqual(await s.plans(a), ['family']);
});
test('if the accounts server is down Stripe is told to try again', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
  const o = { mode: 'payment', payment_status: 'paid', payment_intent: 'pi_3', metadata: { nc_ticket: t, plans: 'basic' } };
  s.pay.down = true; assert.equal((await s.hook('checkout.session.completed', o)).status, 500);
  s.pay.down = false; assert.equal((await s.hook('checkout.session.completed', o)).status, 200);
  assert.deepEqual(await s.plans(a), ['basic']);
});
test('forged and replayed grants are refused', async () => {
  const s = await setup(), a = await s.user('Ana'), t = await s.ticket(a);
  const p = JSON.stringify({ kind: 'paid', event: 'e', ticket: t, plans: ['bundle'], ts: Date.now() });
  assert.equal((await s.call('/entitlement/sync', { p, sig: 'f'.repeat(64) })).status, 403);
  const old = JSON.stringify({ kind: 'paid', event: 'e', ticket: t, plans: ['bundle'], ts: Date.now() - 3600000 });
  assert.equal((await s.call('/entitlement/sync', { p: old, sig: createHmac('sha256', GRANT).update('sync|' + old).digest('hex') })).status, 400);
  assert.deepEqual(await s.plans(a), []);
});
