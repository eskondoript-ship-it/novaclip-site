/* The edges of paying: certificates, refunds that arrive early, writes that run out, an account
   that was deleted, what is left of it, and putting a plan back by hand.
   SRC=/another/copy runs them there. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHmac } from 'node:crypto';
import { setup, sec, DAY, SRC } from './helpers/money-rig.mjs';
const OWNER = 'the owner phrase', J = (s, k) => JSON.parse(s.map.get(k) || 'null');
const session = () => { const exp = Date.now() + 1e9, x = 'ab'.repeat(12); return 'o1.' + exp + '.' + x + '.' + createHmac('sha256', OWNER).update('nc-owner-session|o1|' + exp + '|' + x).digest('hex'); };
const ALL = { yt_connect: 1, edit_export: 900, trend_scan: 900, ai_ask: 900, idea_save: 900, focus: 900, editing: 900, community: 900, thumbnail: 900, music: 900, title: 900, analytics: 900, reaction: 900 };
const rig = async () => { const s = await setup({ senv: { CERT_SECRET: 'cs', OWNER_PASS: OWNER, ALERT_WEBHOOK: 'https://s.test/alert' } });
  s.earned = (u) => { s.map.set('save:' + u.key, JSON.stringify({ data: { nc_points: '99999', nc_points_lifetime: '99999', nc_skills: JSON.stringify(ALL) }, at: 1 })); };
  s.held = (u, plans) => s.map.set('pro:' + s.bare(u.code), JSON.stringify({ plans, until: {}, updated: 1 }));
  s.cert = (u, tier, name) => s.call('/cert/issue', { key: u.key, code: u.code, tier, name });
  s.check = (c) => s.get('/cert/verify?c=' + c); return s; };
test('R4SOC-35 two people with one name have two numbers, and one changing theirs leaves the other alone', async () => {
  const s = await rig(), a = await s.user(), b = await s.user(); for (const u of [a, b]) { s.earned(u); s.held(u, ['basic']); }
  const x = (await s.cert(a, 'Basic Certificate', 'Putri Ayu')).j, y = (await s.cert(b, 'Basic Certificate', 'Putri Ayu')).j;
  assert.ok(x.serial && y.serial); assert.notEqual(x.serial, y.serial);
  await s.cert(b, 'Basic Certificate', 'Putri A.'); assert.equal((await s.check(x.serial)).valid, true); assert.equal((await s.check(y.serial)).valid, false);
});
test('R4SOC-35 a certificate from before still checks out, and a changed record does not', async () => {
  const s = await rig(), sig = createHmac('sha256', 'cs').update('Ana|BA|2026-11-02').digest('hex'), abc = /const CODE_ALPHABET = '([^']+)'/.exec(readFileSync(SRC + '/leaderboard-worker.js', 'utf8'))[1];
  const serial = 'NC-BA-' + [0, 4, 8].map((o) => [0, 1, 2, 3].map((i) => abc[parseInt(sig.slice((o + i) * 2, (o + i) * 2 + 2), 16) % abc.length]).join('')).join('-');
  s.map.set('cert:' + serial, JSON.stringify({ name: 'Ana', tier: 'Basic Certificate', iso: '2026-11-02', at: 1 })); assert.equal((await s.check(serial)).valid, true);
  s.map.set('cert:' + serial, JSON.stringify({ name: 'Eve', tier: 'Basic Certificate', iso: '2026-11-02', at: 1 })); assert.equal((await s.check(serial)).valid, false);
});
test('R4PAY-09 deleting the account takes down every certificate', async () => {
  const s = await rig(), a = await s.user(); s.earned(a); s.held(a, ['basic', 'advanced']);
  const x = (await s.cert(a, 'Basic Certificate', 'Ana')).j.serial, y = (await s.cert(a, 'Advanced Certificate', 'Ana')).j.serial; assert.ok(x && y);
  assert.equal((await s.cert(a, 'Basic Certificate', 'Ana')).j.serial, x, 'asking again gives the same number');
  assert.equal((await s.call('/account/delete', { ...a, pin: '24680' })).status, 200);
  for (const c of [x, y]) assert.equal((await s.check(c)).valid, false); assert.deepEqual([...s.map.keys()].filter((k) => k.startsWith('cert')), []);
});
test('R4PAY-18 a refunded course takes its certificate back, and paying again returns it', async () => {
  const s = await rig(), a = await s.user(), other = await s.user(); s.earned(a); await s.course(a, 'pi_1', 'basic');
  const c = (await s.cert(a, 'Basic Certificate', 'Ana')).j.serial; assert.equal((await s.check(c)).valid, true);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_1', customer: 'cus_1' }, sec() + 9);
  assert.equal((await s.check(c)).valid, false); await s.course(a, 'pi_2', 'basic', 'cus_1', sec() + 20); assert.equal((await s.check(c)).valid, true); assert.ok(other);
});
test('R4PAY-18 a refund that arrives before the payment is not forgotten', async () => {
  const s = await rig(), a = await s.user(); await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_1', customer: 'cus_9' }, sec() + 5);
  await s.course(a, 'pi_1', 'basic', 'cus_9'); assert.deepEqual(await s.plans(a), []); await s.course(a, 'pi_2', 'basic', 'cus_9', sec() + 30); assert.deepEqual(await s.plans(a), ['basic']);
});
test('R4PAY-18 money given back while the card is still charged every month is reported to the owner', async () => {
  const s = await rig(), a = await s.user(); await s.start(a, 'sub_1', 'tools');
  await s.hook('invoice_payment.paid', { invoice: 'in_sub_1', payment: { payment_intent: 'pi_7' } }); await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_7', customer: 'cus_1' }, sec() + 9);
  assert.deepEqual(await s.plans(a), []); assert.ok([...s.map].some(([k, v]) => /refunded-still-renewing/.test(k + v)), 'an alarm'); assert.equal((await s.ticket(a, ['tools'])).status, 409, 'and it is not sold a second time meanwhile');
});
test('R4PAY-18 a renewal does not bring a deleted account back', async () => {
  const s = await rig(), a = await s.user(); await s.start(a, 'sub_1', 'tools'); await s.call('/account/delete', { ...a, pin: '24680' });
  await s.renew('sub_1', 'cus_1', sec() + 60 * DAY, sec() + 30 * DAY); assert.equal(s.map.has('pro:' + s.bare(a.code)), false); assert.ok([...s.map].some(([k, v]) => /paid-after-delete/.test(k + v)));
});
test('R4PAY-17 writes that run out half way do not give a month twice, lose coins or take them for nothing', async () => {
  const s = await rig(), a = await s.user(), put = s.env.DB.put, dies = (re) => { s.env.DB.put = async (k, v, o) => { if (re.test(k)) throw new Error('KV put() limit exceeded for the day.'); return put(k, v, o); }; };
  const t = (await s.ticket(a)).j.ticket; s.xendit.session = { status: 'COMPLETED', metadata: { nc_ticket: t, plans: 'tools', days: '30' } };
  const tell = () => s.pay('/webhook/xendit', { method: 'POST', headers: { 'x-callback-token': 'cb' }, body: JSON.stringify({ event: 'payment_session.completed', data: { payment_session_id: 'ps-abcdefghij' } }) });
  dies(/^gsess:/); assert.notEqual((await tell()).status, 200); s.env.DB.put = put; await tell();
  const left = (J(s, 'pro:' + s.bare(a.code)).until.tools - Date.now()) / 864e5; assert.ok(left > 29 && left < 32, 'days: ' + left);
  /* coins */
  const now = sec(), tc = (await s.ticket(a)).j.ticket, coins = () => (J(s, 'wal:' + s.bare(a.code)) || { bal: 0 }).bal;
  const sign = async () => { const real = Date.now; for (let shift = 0; shift < 4e7; shift += 2e5) { const p = JSON.stringify({ ts: real() + shift, event: 'evt_c', kind: 'paid', at: now * 1000, plans: [PACK], src: { pi: 'pi_c' }, ticket: tc }); const r = await s.call('/entitlement/sync', { p, sig: createHmac('sha256', 'grant-secret-for-tests').update('sync|' + p).digest('hex') }); if (r.j.error !== 'stale') return r; } };
  const PACK = (readFileSync(SRC + '/leaderboard-worker.js', 'utf8').match(/id: '(c\d+)'/) || [])[1];
  dies(/^wal:/); await sign(); s.env.DB.put = put; await sign(); const once = coins(); assert.ok(once > 0, 'coins that were paid for arrive'); await sign(); assert.equal(coins(), once, 'and once');
  /* a lesson for coins */
  s.map.set('lst:l1', JSON.stringify({ id: 'l1', code: 'SELLER11', title: 'A lesson', coins: 50, price: 0, content: 'x' })); s.map.set('wal:' + s.bare(a.code), JSON.stringify({ bal: 100, bought: 100, earned: 0, spent: 0 }));
  dies(/^ord:/); await s.call('/academy/buy', { ...a, id: 'l1' }); s.env.DB.put = put; const r = await s.call('/academy/buy', { ...a, id: 'l1' }); assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(coins(), 50, 'paid for once'); assert.ok(s.map.has('ord:' + s.bare(a.code) + ':l1'));
});
test('R4PAY-07 the owner can put a course back, with no end date', async () => {
  const s = await rig(), a = await s.user(), handle = (await s.call('/account/handle', a)).j.handle, put = (x) => s.call('/admin/plan', { owner: session(), handle, ...x });
  assert.equal((await put({ plan: 'basic' })).status, 200); assert.deepEqual(await s.plans(a, 900), ['basic']);
  assert.equal((await put({ plan: 'tools' })).status, 400, 'a subscription still needs its months'); assert.equal((await put({ plan: 'tools', months: 1 })).status, 200); assert.deepEqual(await s.plans(a, 40), ['basic']);
  assert.equal((await s.call('/admin/plan', { owner: 'no', handle, plan: 'basic' })).status, 403);
});
test('R4ACC-08 nothing of a deleted account is left behind', async () => {
  const s = await rig(), a = await s.user(), b = await s.user(), A = s.bare(a.code), B = s.bare(b.code), pw = 'a'.repeat(64), h = (await s.call('/account/handle', a)).j.handle, hb = (await s.call('/account/handle', b)).j.handle;
  for (const n of ['ana.one', 'ana.two']) await s.call('/account/register', { username: n, authKey: pw, key: a.key, code: a.code }); await s.call('/account/register', { username: 'ben.one', authKey: pw, key: b.key, code: b.code });
  s.map.set('frq:' + B, JSON.stringify([{ code: A, h: h.replace(/-/g, ''), name: 'Ana', at: 1 }])); s.map.set('name:ana old', a.key); s.map.set('name:ben', b.key);
  s.map.set('scores:typing', JSON.stringify([{ name: 'Ana Old', score: 9 }, { name: 'Ben', score: 8 }]));
  assert.equal((await s.call('/account/delete', { ...a, pin: '24680', username: 'ana.one' })).status, 200);
  assert.deepEqual(J(s, 'frq:' + B), []); assert.deepEqual(J(s, 'scores:typing').map((x) => x.name), ['Ben']); assert.equal(s.map.has('user:ana.two'), false); assert.ok(s.map.has('user:ben.one') && s.map.has('name:ben'));
  assert.equal((await s.call('/account/login', { username: 'ana.two', authKey: pw })).status, 401);
  const other = await s.call('/account/state', a); assert.equal(other.status, 410); assert.equal(other.j.error, 'account_deleted', 'the other phone hears why'); assert.equal((await s.call('/account/state', b)).status, 200); assert.ok(hb);
});
test('R4ACC-08 a request or a username left by an account deleted earlier can be cleared', async () => {
  const s = await rig(), b = await s.user(), B = s.bare(b.code), pw = 'a'.repeat(64);
  s.map.set('frq:' + B, JSON.stringify([{ code: 'GONEGONE', h: 'NCABCDEFGH', name: 'Ana', at: 1 }])); const id = (await s.call('/friends', b)).j.requests[0].id;
  assert.equal((await s.call('/friends/remove', { ...b, friend: id })).status, 200); assert.deepEqual(J(s, 'frq:' + B), []);
  const c = await s.user(); await s.call('/account/register', { username: 'left.over', authKey: pw, key: c.key, code: c.code }); for (const k of ['code:' + s.bare(c.code), 'save:' + c.key]) s.map.delete(k);
  assert.equal((await s.call('/account/login', { username: 'left.over', authKey: pw })).status, 401); assert.equal((await s.call('/account/register', { username: 'left.over', authKey: pw, key: b.key, code: b.code })).status, 200, 'and the name is free');
});
test('R4ACC-02 the account can be asked, at this moment, which usernames open it', async () => {
  const s = await rig(), a = await s.user(), b = await s.user(), pw = 'a'.repeat(64);
  for (const n of ['ana.one', 'ana.two']) await s.call('/account/register', { username: n, authKey: pw, key: a.key, code: a.code }); await s.call('/account/register', { username: 'ben.one', authKey: pw, key: b.key, code: b.code });
  const next = 'n'.repeat(32), r = await s.call('/account/rotate', { ...a, next, username: 'ana.one' }); assert.deepEqual(r.j.names, [], 'the list made earlier does not know');
  const me = { code: a.code, key: next }, l = (await s.call('/account/names', { ...me, act: 'list' })).j; assert.deepEqual(l.names.map((x) => [x.name, x.held]), [['ana.one', false], ['ana.two', true]]); assert.ok(!JSON.stringify(l).includes(next));
  assert.equal((await s.call('/account/names', { ...a, act: 'list' })).status, 401, 'the old key does not see it');
  await s.call('/account/names', { ...me, username: 'ana.two', act: 'keep' }); assert.equal((await s.call('/account/login', { username: 'ana.two', authKey: pw })).status, 200);
});
test('R4PAY-21 a lesson taken down gives its place back', async () => {
  const src = readFileSync(SRC + '/leaderboard-worker.js', 'utf8'), max = Number(/ACADEMY_MAX_LISTINGS = (\d+)/.exec(src)[1]), s = await rig(), a = await s.user(), A = s.bare(a.code), ids = Array.from({ length: max }, (_, i) => 'L' + i);
  s.map.set('mine:' + A, JSON.stringify(ids)); for (const id of ids) s.map.set('lst:' + id, JSON.stringify({ id, code: A, title: 'x', hidden: id === 'L0' }));
  s.earned(a); s.held(a, ['basic']); await s.cert(a, 'Basic Certificate', 'Ana'); s.map.set('teach:' + A, JSON.stringify({ ok: true, at: 1, by: 'pin', age: 15 })); s.map.set('age:' + A, JSON.stringify({ ok: true, at: 1, by: 'x' })); s.map.set('prof:' + A, JSON.stringify({ name: 'Ana T' }));
  const pub = (x) => s.call('/academy/publish', { ...a, title: 'How to cut on the beat', blurb: 'Cutting to music', desc: 'You learn to cut on the beat.', content: 'Listen first. '.repeat(20), coins: 10, ...x });
  const r = await pub(); assert.notEqual(r.j.error, 'that is as many lessons as one account can have up at once'); assert.equal(r.status, 200, JSON.stringify(r.j)); const no = await pub(); assert.match(no.j.error || '', /as many lessons/, 'twelve up is still the most');
  assert.match((await pub({ id: 'L0' })).j.error || '', /as many lessons/, 'nor by bringing back the hidden one');
});
test('R4PAY-25 a plan called "constructor" is refused, and two signatures are fine while a secret is changed', async () => {
  const s = await rig(), a = await s.user(), t = (await s.ticket(a)).j.ticket; for (const plan of ['constructor', 'toString', '__proto__']) assert.equal((await s.buy({ items: [{ plan }], currency: 'eur', ticket: t })).status, 400);
  const raw = JSON.stringify({ id: 'evt_two', type: 'ping', created: sec(), data: { object: {} } }), now = sec(), good = createHmac('sha256', 'whsec_test').update(now + '.' + raw).digest('hex'), bad = 'f'.repeat(64);
  for (const [sig, ok] of [[[good, bad], true], [[bad, good], true], [[bad, bad], false]]) assert.equal((await s.pay('/webhook', { method: 'POST', body: raw, headers: { 'stripe-signature': 't=' + now + ',' + sig.map((x) => 'v1=' + x).join(',') } })).status === 200, ok, sig.map((x) => x[0]).join());
});
test('R4PAY-24 /health says selling is on only when a sale can arrive', async () => {
  const s = await rig(), h = async (x) => (await s.pay('/health', {}, { ...s.penv, ...x })).j.selling; assert.equal(await h({}), 'on'); for (const x of [{ GRANT_SECRET: '' }, { GRANT_URL: '' }, { STRIPE_SECRET_KEY: '' }]) assert.notEqual(await h(x), 'on');
});
test('R4PAY-13 a deploy of the payment worker leaves the variables set in the dashboard alone', () => { const f = readFileSync(SRC + '/wrangler.pay.toml', 'utf8'); assert.match(f, /^keep_vars = true/m); assert.match(f, /wrangler\.pay\.toml --keep-vars/); });
