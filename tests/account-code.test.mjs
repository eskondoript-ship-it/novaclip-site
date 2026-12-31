/* A new recovery code whose answer is lost on the way must not leave somebody with none. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { setup } from './helpers/server.mjs';
test('PHONE-09 the old code goes on working until the page has shown the new one', async () => {
  const s = await setup(), a = await s.user('ana'), code = async (o = {}) => (await s.call('/account/recovery', { ...a, ...o })).j.recovery, opens = async (r) => (await s.call('/account/resolve', { recovery: r })).status;
  const r1 = await code({ hold: true }), r2 = await code({ hold: true }); assert.deepEqual([await opens(r1), await opens(r2)], [200, 200]);
  assert.equal((await s.call('/account/recovery', { ...a, seen: true })).status, 200); assert.deepEqual([await opens(r1), await opens(r2)], [404, 200]);
  for (let i = 0; i < 4; i++) await code({ hold: true }); assert.equal(await opens(r2), 200, 'however often the answer is lost'); assert.ok([...s.map.keys()].filter((k) => k.startsWith('rec:')).length <= 4);
  assert.equal((await s.call('/account/recovery', { ...a, hold: true })).j.held, true); assert.equal((await s.call('/account/recovery', a)).j.held, undefined, 'the page asks before it says "seen"'); await code({ hold: true });
  const r3 = await code(); assert.deepEqual([await opens(r2), await opens(r3)], [404, 200], 'control: an older page still replaces it at once'); assert.equal([...s.map.keys()].filter((k) => k.startsWith('rec:')).length, 1);
  await code({ hold: true }); await s.call('/account/delete', { ...a, confirm: a.code }); assert.equal([...s.map.keys()].filter((k) => k.startsWith('rec:')).length, 0, 'deleting takes both');
});
test('PHONE-35 the account knows whether a code was ever made', async () => {
  const s = await setup(), a = await s.user('ana'), has = async () => (await s.call('/account/state', { ...a, rec: 1 })).j.hasCode;
  assert.equal(await has(), false); await s.call('/account/recovery', a); assert.equal(await has(), true);
});
