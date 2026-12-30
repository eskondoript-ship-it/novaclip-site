/* Payments, certificates and what is left after an account is deleted: the two real workers. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { setup, SRC, DAY, sec, cut } from './helpers/money-rig.mjs';

test('R4PAY-03 a certificate course already on the account is not sold again', async () => {
  const s = await setup(), u = await s.user(); await s.course(u, 'pi_c', 'basic');
  const r = await s.ticket(u, ['basic']); assert.equal(r.status, 409); assert.equal(r.j.have, 'basic');
  assert.equal((await s.ticket(u, ['advanced', 'basic'])).status, 409);
  assert.equal((await s.ticket(u, ['advanced'])).status, 200, 'the next one is still for sale');
  await s.hook('charge.refunded', { refunded: true, payment_intent: 'pi_c', customer: 'cus_1' }, sec() + 9);
  assert.equal((await s.ticket(u, ['basic'])).status, 200, 'and after a refund');
});
test('R4PAY-04 the Bundle and its two halves are never charged side by side', async () => {
  for (const one of ['tools', 'family']) {
    const s = await setup(), u = await s.user(); await s.start(u, 'sub_1', one);
    const r = await s.ticket(u, ['bundle']); assert.equal(r.status, 409, one); assert.equal(r.j.have, one);
    assert.equal((await s.ticket(u, [one === 'tools' ? 'family' : 'tools'])).status, 200, 'the other half alone is fine');
    await s.hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: true, current_period_end: sec() + 20 * DAY, metadata: { plans: one } }, sec() + 5, { cancel_at_period_end: false });
    assert.equal((await s.ticket(u, ['bundle'])).status, 200, 'cancelled first: may change to the Bundle');
  }
  const s = await setup(), u = await s.user(), t = (await s.ticket(u)).j.ticket;
  for (const path of ['/checkout', '/checkout/local']) {
    const r = await s.buy({ items: [{ plan: 'family' }, { plan: 'tools' }, { plan: 'bundle' }], currency: 'eur', ticket: t }, path);
    assert.equal(r.status, 400); assert.equal(r.j.error, 'overlap'); assert.equal(s.asked.length, 0);
  }
  assert.equal((await s.buy({ items: [{ plan: 'family' }, { plan: 'tools' }], currency: 'eur', ticket: t })).status, 200);
});
test('R4PAY-06 a subscription Stripe is still trying to charge is not sold a second time', async () => {
  const s = await setup(), u = await s.user(), now = sec(); await s.start(u, 'sub_1', 'tools');
  await s.hook('customer.subscription.updated', { id: 'sub_1', customer: 'cus_1', status: 'past_due', current_period_end: now + 61 * DAY, metadata: { plans: 'tools' } }, now + 31 * DAY, { status: 'active' });
  assert.deepEqual(await s.plans(u, 40), [], 'the plan itself has stopped');
  const real = Date.now; Date.now = () => real() + 40 * DAY * 1000;
  try {
    assert.equal((await s.ticket(u, ['tools'])).status, 409); assert.equal((await s.ticket(u, ['bundle'])).status, 409);
    /* a month paid by wallet meanwhile must not make it forget */
    s.xendit.session = { status: 'COMPLETED', metadata: { nc_ticket: (await s.ticket(u)).j.ticket, plans: 'family', days: '30' } };
    await s.pay('/webhook/xendit', { method: 'POST', headers: { 'x-callback-token': 'cb' }, body: JSON.stringify({ event: 'payment_session.completed', data: { payment_session_id: 'ps-abcdefghij' } }) });
    assert.equal((await s.ticket(u, ['tools'])).status, 409);
  } finally { Date.now = real; }
  await s.hook('customer.subscription.deleted', { id: 'sub_1', customer: 'cus_1', metadata: { plans: 'tools' } }, now + 60 * DAY);
  Date.now = () => real() + 61 * DAY * 1000;
  try { assert.equal((await s.ticket(u, ['tools'])).status, 200, 'over at Stripe: may be bought again'); } finally { Date.now = real; }
});
