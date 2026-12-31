/* Old months given back, disputes that were won, a card on top of prepaid time, k-ID. node --test tests/pay-periods.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { setup, sec, DAY } from './helpers/money-rig.mjs';
const J = (s, k) => JSON.parse(s.map.get(k) || 'null'), pro = (s, u) => J(s, 'pro:' + s.bare(u.code));
const month = async (s, a, sub, n, from, end) => { await s.renew(sub, 'cus_1', end, from, { id: 'in_m' + n }); await s.hook('invoice_payment.paid', { invoice: 'in_m' + n, payment: { payment_intent: 'pi_m' + n } }, from); };
test('SRV-19 giving back an old month leaves the month that was paid after it', async () => {
  const s = await setup(), a = await s.user(), t0 = sec() - 32 * DAY; await s.start(a, 'sub_1', 'tools', 'cus_1', t0);
  await month(s, a, 'sub_1', 1, t0 + 1, t0 + 30 * DAY); await month(s, a, 'sub_1', 2, t0 + 30 * DAY, t0 + 60 * DAY); const was = pro(s, a).until.tools;
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_m1', customer: 'cus_1' }); assert.deepEqual(await s.plans(a), ['tools']); assert.equal(pro(s, a).until.tools, was);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_m2', customer: 'cus_1' }); assert.deepEqual(await s.plans(a), [], 'control: the month that is running');
});
test('SRV-19 a dispute that is won gives the course, the plan and the coins back; one that is lost does not', async () => {
  const s = await setup(), a = await s.user(), b = await s.user(), t = sec();
  await s.course(a, 'pi_c', 'basic'); await s.hook('charge.dispute.created', { payment_intent: 'pi_c', status: 'needs_response' }, t + 5); assert.deepEqual(await s.plans(a), []);
  await s.hook('charge.dispute.closed', { payment_intent: 'pi_c', status: 'lost' }, t + 6); assert.deepEqual(await s.plans(a), []);
  await s.hook('charge.dispute.closed', { payment_intent: 'pi_c', status: 'won' }, t + 7); assert.deepEqual(await s.plans(a), ['basic']); assert.equal(pro(s, a).took, undefined);
  await s.start(b, 'sub_2', 'tools', 'cus_2', t); await s.renew('sub_2', 'cus_2', t + 30 * DAY, t + 1, { id: 'in_z' }); await s.hook('invoice_payment.paid', { invoice: 'in_z', payment: { payment_intent: 'pi_z' } }, t + 1);
  const till = pro(s, b).until.tools; await s.hook('charge.dispute.created', { payment_intent: 'pi_z' }, t + 5); assert.deepEqual(await s.plans(b), []);
  await s.hook('charge.dispute.closed', { payment_intent: 'pi_z', status: 'won' }, t + 9); assert.equal(pro(s, b).until.tools, till, 'the old end');
  await s.hook('charge.dispute.closed', { payment_intent: 'pi_z', status: 'won' }, t + 10); assert.equal(pro(s, b).until.tools, till);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_c', customer: 'cus_1' }, t + 20); assert.deepEqual(await s.plans(a), []);
});
test('SRV-18 a card on top of time that is paid already is asked about once', async () => {
  const s = await setup(), a = await s.user(), code = s.bare(a.code), at = (d) => Date.now() + d * DAY * 1000, ask = (plans, more) => s.call('/entitlement/ticket', { ...a, pin: '24680', plans, ...more });
  const has = (by, x = {}) => s.map.set('pro:' + code, JSON.stringify({ plans: Object.keys(by), by, until: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.max(...Object.values(v))])), updated: 1, ...x }));
  has({ tools: { 'ps-1': at(365) } }); const r = await ask(['tools'], { how: 'card' }); assert.equal(r.status, 409); assert.equal(r.j.error, 'prepaid'); assert.ok(r.j.until > at(364));
  assert.equal((await ask(['tools'], { how: 'card', anyway: true })).status, 200); assert.equal((await ask(['tools'])).status, 200, 'a wallet adds its days'); assert.equal((await ask(['family'], { how: 'card' })).status, 200, 'another plan');
  has({ bundle: { 'ps-1': at(300) } }); assert.equal((await ask(['tools'], { how: 'card' })).status, 409, 'it is in the bundle');
  has({ tools: { 'ps-1': at(2) } }); assert.equal((await ask(['tools'], { how: 'card' })).status, 200, 'nearly over');
  has({ tools: { sub_1: at(20) } }, { stops: ['sub_1'] }); assert.equal((await ask(['tools'], { how: 'card' })).status, 409, 'cancelled, with days left');
  has({ tools: { sub_1: at(20) } }); assert.equal((await ask(['tools'], { how: 'card', anyway: true })).j.have, 'tools', 'control: one that renews is never sold twice');
});
test('SRV-10 one live number for each course, whatever name was asked for in between', async () => {
  const s = await setup({ senv: { CERT_SECRET: 'cs' } }), a = await s.user(), check = async (c) => (await s.get('/cert/verify?c=' + c)).valid, ALL = Object.fromEntries('yt_connect edit_export trend_scan ai_ask idea_save focus editing community thumbnail music title analytics reaction'.split(' ').map((k) => [k, 900]));
  s.map.set('save:' + a.key, JSON.stringify({ data: { nc_points: '99999', nc_points_lifetime: '99999', nc_skills: JSON.stringify(ALL) }, at: 1 })); s.map.set('pro:' + s.bare(a.code), JSON.stringify({ plans: ['basic', 'advanced'], until: {}, updated: 1 }));
  const got = []; for (const [t, n] of [['Basic', 'Ana'], ['Advanced', 'Ana'], ['Basic', 'Budi'], ['Advanced', 'Budi'], ['Basic', 'Cici']]) got.push((await s.call('/cert/issue', { ...a, tier: t + ' Certificate', name: n })).j.serial);
  assert.deepEqual(await Promise.all(got.map(check)), [false, false, false, true, true]); assert.equal(J(s, 'certof:' + a.key).tier, 'Advanced Certificate', 'the Academy shows the higher one');
});
test('SRV-10 a certificate that went back with its course is not had again under another name', async () => {
  const s = await setup({ senv: { CERT_SECRET: 'cs' } }), a = await s.user(), ALL = Object.fromEntries('yt_connect edit_export trend_scan ai_ask idea_save focus editing community thumbnail music title analytics reaction'.split(' ').map((k) => [k, 900]));
  s.map.set('save:' + a.key, JSON.stringify({ data: { nc_points: '99999', nc_points_lifetime: '99999', nc_skills: JSON.stringify(ALL) }, at: 1 })); await s.course(a, 'pi_1', 'basic');
  const ask = (name) => s.call('/cert/issue', { ...a, tier: 'Basic Certificate', name }); assert.equal((await ask('Ana')).status, 200);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_1', customer: 'cus_1' }, sec() + 9); assert.equal((await ask('Budi')).status, 402);
  await s.course(a, 'pi_2', 'basic', 'cus_1', sec() + 20); assert.equal((await ask('Budi')).status, 200);
});
test('EXT-10 a parent who takes everything back does not give the AI back', async () => {
  const s = await setup({ senv: { AI_TOKEN_SECRET: 'token-secret-token-secret', KID_SECRET_KEY: 'k'.repeat(20), KID_WEBHOOK_SECRET: 'w'.repeat(20) } }), a = await s.user(), code = s.bare(a.code), sid = '11111111-2222-4333-8444-555555555555';
  const tok = async () => (await s.call('/ai/token', { ...a })).status, set = (on) => s.map.set('kid:s:' + sid, JSON.stringify({ parent: true, permissions: { 'ai-chat': on } }));
  assert.equal(await tok(), 200, 'never checked'); s.map.set('kid:a:' + code, sid); set(true); assert.equal(await tok(), 200); set(false); assert.equal(await tok(), 403);
  const { default: srv } = await import('../leaderboard-worker.js').catch(() => ({})); const src = await import('node:fs').then((f) => f.readFileSync((process.env.SRC || '.') + '/leaderboard-worker.js', 'utf8'));
  const w = srv || (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default, raw = JSON.stringify({ eventType: 'Session.Delete', data: { sessionId: sid } }), ts = String(sec());
  const head = [...src.matchAll(/headers\.get\('([^']*(?:signature|timestamp)[^']*)'\)/gi)].map((m) => m[1]), h = {}; for (const k of head) h[k] = /time/i.test(k) ? ts : createHmac('sha256', 'w'.repeat(20)).update(ts + raw).digest('hex');
  const r = await w.fetch(new Request('https://s.test/kid/webhook', { method: 'POST', headers: h, body: raw }), s.env, {}); assert.equal(r.status, 200, await r.text());
  assert.ok(!(s.map.get('kid:s:' + sid) || '').includes('ai-chat'), 'what k-ID said is gone'); assert.equal(await tok(), 403); s.map.delete('kid:s:' + sid); assert.equal(await tok(), 403, 'one that was deleted before there was a mark');
});
