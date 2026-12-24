/* Job 4, payments. The two real workers, talking to each other; Stripe and Xendit stand in at
   the fetch boundary. SRC=/some/other/copy runs the same tests on another version. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHmac } from 'node:crypto';
const SRC = process.env.SRC || new URL('..', import.meta.url).pathname, G = 'grant-secret-for-tests', HOOK = 'whsec_test'; let n = 0;
const load = async (f) => (await import('data:text/javascript;base64,' + Buffer.from(readFileSync(SRC + '/' + f, 'utf8') + '\n//' + (++n)).toString('base64'))).default;
const DAY = 86400, sec = () => Math.floor(Date.now() / 1000);
async function setup(o = {}) {
  const srv = await load('leaderboard-worker.js'), worker = await load('pay-worker.js'), map = new Map(), mails = [];
  const DB = { get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; }, put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
  const env = { DB, GRANT_SECRET: G, PEPPER: 'p', ...(o.senv || {}) }; let ip = 0;
  const penv = { STRIPE_SECRET_KEY: 'rk_live_abc', STRIPE_WEBHOOK_SECRET: HOOK, GRANT_URL: 'https://s.test', GRANT_SECRET: G, XENDIT_SECRET_KEY: 'xnd_development_abcdefghijkl', XENDIT_CALLBACK_TOKEN: 'cb', ...(o.penv || {}) };
  const real = Date.now; let shift = 0;
  const call = async (path, body) => { shift += 20000; const t = Date.now; Date.now = () => t() + shift; try { const r = await srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': '10.1.' + (++ip >> 8) + '.' + (ip & 255) }, body: JSON.stringify(body) }), env, {}); return { status: r.status, j: await r.json() }; } finally { Date.now = t; } };
  const asked = [], xendit = {};
  const pay = async (path, init, e = penv) => { const was = globalThis.fetch;
    globalThis.fetch = async (u, i = {}) => { u = String(u); if (u.startsWith('https://s.test')) return srv.fetch(new Request(u, i), env, {});
      if (u.includes('xendit')) { if (i.method === 'POST') { asked.push({ xendit: JSON.parse(i.body) }); return Response.json({ payment_link_url: 'https://xendit/x', payment_session_id: 'ps-abcdefghij' }); } return Response.json(xendit.session || {}); }
      asked.push({ form: new URLSearchParams(i.body), once: (i.headers || {})['Idempotency-Key'] }); return Response.json({ id: 'cs_1', url: 'https://checkout.stripe.com/x' }); };
    try { const r = await worker.fetch(new Request('https://p.test' + path, init), e, {}); return { status: r.status, j: await r.json() }; } finally { globalThis.fetch = was; } };
  const user = async () => { const u = (await call('/account', {})).j; await call('/account/age', { ...u, age: 15 }); map.set('rpass:' + 'x', '1');
    const { createHash } = await import('node:crypto'); map.set('rpin:' + u.code.replace(/^NOVA|-/g, ''), createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); return u; };
  const ticket = (u, plans) => call('/entitlement/ticket', { code: u.code, key: u.key, pin: '24680', plans });
  const buy = (body, path = '/checkout') => pay(path, { method: 'POST', headers: { Origin: 'https://novaclip.org', 'CF-Connecting-IP': '9.9.' + (++ip >> 8) + '.' + (ip & 255) }, body: JSON.stringify(body) });
  const hook = (type, object, at = sec(), prev) => { const raw = JSON.stringify({ id: 'evt_' + (++n), type, created: at, data: { object, previous_attributes: prev } }), t = sec();
    return pay('/webhook', { method: 'POST', body: raw, headers: { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', HOOK).update(t + '.' + raw).digest('hex') } }); };
  const plans = async (u, days = 0) => { Date.now = () => real() + days * DAY * 1000; try { return (((await call('/account/state', { code: u.code, key: u.key })).j.pro || {}).plans || []).sort(); } finally { Date.now = real; } };
  const start = async (u, sub, plan, cus = 'cus_1', at = sec()) => { const t = (await ticket(u)).j.ticket;
    await hook('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', subscription: sub, customer: cus, invoice: 'in_' + sub, metadata: { nc_ticket: t, plans: plan, cycle: 'month' } }, at); };
  const course = async (u, pi, plan, cus = 'cus_1', at = sec()) => { const t = (await ticket(u)).j.ticket; await hook('checkout.session.completed', { mode: 'payment', payment_status: 'paid', payment_intent: pi, customer: cus, metadata: { nc_ticket: t, plans: plan } }, at); };
  const renew = (sub, cus, end, at, x = {}) => hook('invoice.paid', { id: 'in_' + (++n), customer: cus, parent: { subscription_details: { subscription: sub, metadata: {} } }, lines: { data: [{ period: { end } }] }, ...x }, at);
  return { call, pay, user, ticket, buy, hook, plans, start, course, renew, asked, map, env, xendit, penv, bare: (c) => c.replace(/^NOVA|-/g, '') };
}

test('R3P-01 the AI add-on that did nothing is refused, and never charged', async () => {
  const s = await setup(), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  for (const aiTier of ['premium', 'pro']) { assert.equal((await s.buy({ plan: 'tools', aiTier, ticket: t })).status, 400); assert.equal((await s.buy({ plan: 'tools', aiTier, ticket: t }, '/checkout/local')).status, 400); }
  assert.equal(s.asked.length, 0);
  assert.equal((await s.buy({ plan: 'tools', aiTier: 'basic', ticket: t })).status, 200);
});
test('R3P-03 the same plan twice in the cart is charged once', async () => {
  const s = await setup(), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  await s.buy({ items: [{ plan: 'tools', qty: 2 }, { plan: 'tools', qty: 1 }], currency: 'eur', ticket: t });
  const f = s.asked[0].form; assert.equal(f.get('line_items[0][quantity]'), '1'); assert.equal(f.get('line_items[1][quantity]'), null); assert.equal(f.get('line_items[0][price_data][unit_amount]'), '1100');
  await s.buy({ items: [{ plan: 'tools', qty: 3 }], ticket: t }, '/checkout/local'); assert.equal(s.asked[1].xendit.amount, 189000);
});
test('R3P-03 asking twice opens one Stripe page, and a plan that renews is not sold again', async () => {
  const s = await setup(), u = await s.user(), a = (await s.ticket(u)).j.ticket, b = (await s.ticket(u)).j.ticket;
  await s.buy({ plan: 'tools', ticket: a }); await s.buy({ plan: 'tools', ticket: b }); await s.buy({ plan: 'family', ticket: b });
  assert.ok(s.asked[0].once); assert.equal(s.asked[0].once, s.asked[1].once); assert.notEqual(s.asked[0].once, s.asked[2].once);
  await s.start(u, 'sub_A', 'bundle');
  assert.equal((await s.ticket(u, ['tools'])).status, 409); assert.equal((await s.ticket(u, ['basic'])).status, 200);
  await s.hook('customer.subscription.updated', { id: 'sub_A', customer: 'cus_1', status: 'active', cancel_at_period_end: true, current_period_end: sec() + 20 * DAY, metadata: { plans: 'bundle' } }, sec() + 5, { cancel_at_period_end: false });
  assert.equal((await s.ticket(u, ['bundle'])).status, 200, 'cancelled: may be bought again');
  assert.deepEqual(await s.plans(u, 19), ['bundle']); assert.deepEqual(await s.plans(u, 21), []);
});
test('R3P-05 no wallet checkout opens without the token its answer needs', async () => {
  const s = await setup({ penv: { XENDIT_CALLBACK_TOKEN: undefined } }), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  assert.equal((await s.buy({ plan: 'tools', ticket: t }, '/checkout/local')).status, 503); assert.equal(s.asked.length, 0);
  assert.equal((await s.pay('/health', {})).j.local, false, 'and the page does not offer it');
});
test('a wallet payment with the token gives its month', async () => {
  const s = await setup(), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  s.xendit.session = { status: 'COMPLETED', metadata: { nc_ticket: t, plans: 'tools', days: '30' } };
  assert.equal((await s.pay('/webhook/xendit', { method: 'POST', headers: { 'x-callback-token': 'cb' }, body: JSON.stringify({ event: 'payment_session.completed', data: { payment_session_id: 'ps-abcdefghij' } }) })).status, 200);
  assert.deepEqual(await s.plans(u, 29), ['tools']); assert.deepEqual(await s.plans(u, 31), []);
});
test('R3P-06 a renewal that was not paid gives no new month', async () => {
  const s = await setup(), u = await s.user(), now = sec(); await s.start(u, 'sub_1', 'tools');
  /* Stripe moves the period on, says "active", and only then tries the card */
  await s.hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', status: 'active', current_period_end: now + 61 * DAY, metadata: { plans: 'tools' } }, now + 31 * DAY, { current_period_end: now + 31 * DAY });
  await s.hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', status: 'past_due', current_period_end: now + 61 * DAY, metadata: { plans: 'tools' } }, now + 31 * DAY + 3600, { status: 'active' });
  assert.deepEqual(await s.plans(u, 40), []);
  await s.renew('sub_1', 'cus_1', now + 61 * DAY, now + 33 * DAY); assert.deepEqual(await s.plans(u, 40), ['tools'], 'and once it is paid it does');
});
test('R3P-07 cancelling the second of two leaves the plan the first is paying for', async () => {
  for (const gone of ['sub_A', 'sub_B']) {
    const s = await setup(), u = await s.user(), now = sec(); await s.start(u, 'sub_A', 'tools', 'cus_1', now); await s.start(u, 'sub_B', 'tools', 'cus_1', now + 2);
    await s.hook('customer.subscription.deleted', { id: gone, customer: 'cus_1', metadata: { plans: 'tools' } }, now + 9); assert.deepEqual(await s.plans(u), ['tools'], gone);
    await s.hook('customer.subscription.deleted', { id: gone === 'sub_A' ? 'sub_B' : 'sub_A', customer: 'cus_1', metadata: { plans: 'tools' } }, now + 10); assert.deepEqual(await s.plans(u), []);
  }
});
test('R3P-08 an older subscriber who buys a course keeps the plan at the next renewal', async () => {
  const s = await setup(), u = await s.user(), now = sec(), code = s.bare(u.code);
  /* from before a subscription carried its own notes: known only by the customer */
  s.map.set('pro:' + code, JSON.stringify({ plans: ['tools'], until: { tools: (now + 5 * DAY) * 1000 }, src: { tools: 'cus_7' }, updated: 1 })); s.map.set('src:cus_7', JSON.stringify({ code, plans: ['tools'], main: 'cus_7', at: 1 }));
  await s.course(u, 'pi_c', 'basic', 'cus_7', now);
  await s.renew('sub_old', 'cus_7', now + 35 * DAY, now + 5 * DAY);
  assert.deepEqual(await s.plans(u, 30), ['basic', 'tools']); assert.deepEqual(await s.plans(u, 400), ['basic'], 'the course has no end date');
});
test('R3P-09 a dispute ends the plan on Stripe versions where the invoice does not name the payment', async () => {
  for (const order of ['link first', 'invoice first']) {
    const s = await setup(), u = await s.user(), now = sec(); await s.start(u, 'sub_1', 'tools');
    const link = () => s.hook('invoice_payment.paid', { id: 'inpay_1', object: 'invoice_payment', invoice: 'in_55', status: 'paid', payment: { type: 'payment_intent', payment_intent: 'pi_55' } }, now + 30 * DAY);
    const inv = () => s.renew('sub_1', 'cus_1', now + 61 * DAY, now + 30 * DAY, { id: 'in_55' });
    if (order === 'link first') { await link(); await inv(); } else { await inv(); await link(); }
    assert.deepEqual(await s.plans(u, 40), ['tools']);
    await s.hook('charge.dispute.created', { id: 'dp_1', payment_intent: 'pi_55', charge: 'ch_1' }, now + 40 * DAY); assert.deepEqual(await s.plans(u, 40), [], order);
  }
});
test('a refund that names nothing known ends nothing by guessing', async () => {
  const s = await setup(), u = await s.user(), now = sec(); await s.start(u, 'sub_1', 'tools'); await s.course(u, 'pi_c', 'basic');
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_who', customer: 'cus_1' }, now + 9); assert.deepEqual(await s.plans(u), ['basic', 'tools']);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_c', customer: 'cus_1' }, now + 10); assert.deepEqual(await s.plans(u), ['tools']);
});
test('R3P-12 no certificate for progress nobody paid for, or typed in at once', async () => {
  const s = await setup({ senv: { CERT_SECRET: 'c' } }), u = await s.user();
  const data = { nc_points: '99999', nc_points_lifetime: '99999', nc_skills: JSON.stringify(Object.fromEntries(['export', 'trend', 'ai_ask', 'idea', 'analytics', 'video_export', 'trend_scan'].map((k) => [k, 999]))) };
  await s.call('/save', { key: u.key, data });
  assert.equal((await s.call('/cert/issue', { ...u, tier: 'Master Certificate', name: 'X' })).status, 402);
  await s.course(u, 'pi_m', 'master'); assert.equal((await s.call('/cert/issue', { ...u, tier: 'Master Certificate', name: 'X' })).status, 403);
});
test('R3X-03 coins that are paid for arrive once, and a refund takes them back', async () => {
  const s = await setup({ senv: { SELL_COINS: 'on' } }), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  assert.equal((await s.call('/coins/checkout', { ...u, pack: 'c300' })).j.needpin, true);
  assert.equal((await s.call('/coins/checkout', { ...u, pack: 'c300', pin: '24680' })).status, 200);
  assert.equal((await s.buy({ items: [{ plan: 'c300' }], currency: 'eur', ticket: t })).status, 200); assert.equal(s.asked[0].form.get('line_items[0][price_data][unit_amount]'), '299');
  const o = { mode: 'payment', payment_status: 'paid', payment_intent: 'pi_k', customer: 'cus_1', metadata: { nc_ticket: s.asked[0].form.get('metadata[nc_ticket]'), plans: s.asked[0].form.get('metadata[plans]') } };
  await s.hook('checkout.session.completed', o); assert.equal((await s.call('/coins/balance', u)).j.bal, 300); assert.deepEqual(await s.plans(u), []);
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_k', customer: 'cus_1' }, sec() + 5); assert.equal((await s.call('/coins/balance', u)).j.bal, 0);
  assert.equal((await (await setup()).call('/coins/checkout', { ...u, pack: 'c300' })).status !== 200, true);
});
test('coins cost the same in both workers', async () => {
  const a = readFileSync(SRC + '/pay-worker.js', 'utf8'), b = readFileSync(SRC + '/leaderboard-worker.js', 'utf8');
  for (const m of b.matchAll(/id: '(c\d+)',\s+coins: (\d+),\s+eur: ([\d.]+)/g)) assert.match(a, new RegExp(m[1] + ": \\{ name: '" + Number(m[2]).toLocaleString('en') + " NovaCoins'.*eur: " + Math.round(m[3] * 100) + ' '));
});
test('R3X-05 a lesson that was bought stays, or its coins come back', async () => {
  const s = await setup(), u = await s.user(), t = await s.user(), tc = s.bare(t.code), uc = s.bare(u.code);
  const lesson = (id, x = {}) => s.map.set('lst:' + id, JSON.stringify({ id, code: tc, title: 'Cuts ' + id, blurb: '', content: 'the whole lesson', coins: 40, price: 0, by: 'T', at: 1, ...x }));
  lesson('l1'); lesson('l2'); s.map.set('wal:' + uc, JSON.stringify({ bal: 100, bought: 0, earned: 0, spent: 0 }));
  for (const id of ['l1', 'l2']) assert.equal((await s.call('/academy/buy', { ...u, id })).status, 200);
  lesson('l1', { hidden: true }); lesson('l2', { hidden: true, pulled: true });
  const r = await s.call('/academy/item', { ...u, id: 'l1' }); assert.equal(r.status, 200); assert.equal(r.j.content, 'the whole lesson');
  assert.equal((await s.call('/academy/item', { ...(await s.user()), id: 'l1' })).status, 404, 'nobody else');
  assert.equal((await s.call('/academy/item', { ...u, id: 'l2' })).j.refunded, 40); await s.call('/academy/item', { ...u, id: 'l2' });
  assert.equal((await s.call('/coins/balance', u)).j.bal, 60, 'once');
  assert.deepEqual((await s.call('/academy/mine', u)).j.bought.map((x) => x.id).sort(), ['l1', 'l2']);
});
