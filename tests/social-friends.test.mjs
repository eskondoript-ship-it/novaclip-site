/* GROUP-21: friend requests from both sides. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const world = async () => { const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'); const h = async (u) => (await t.call('/friends', u)).j.handle; return { t, ana, budi, h, ha: await h(ana), hb: await h(budi) }; };
test('GROUP-21: a request can be taken back, and then it cannot be accepted', async () => {
  const { t, ana, budi, ha, hb } = await world();
  await t.call('/friends/add', { ...ana, friend: hb }); assert.equal((await t.call('/friends', budi)).j.requests.length, 1);
  assert.equal((await t.call('/friends/remove', { ...ana, friend: hb })).j.ok, true);
  assert.equal((await t.call('/friends', budi)).j.requests.length, 0);
  assert.equal((await t.call('/friends/accept', { ...budi, friend: ha })).status, 404);
  await t.call('/friends/add', { ...ana, friend: hb }); assert.equal((await t.call('/friends/accept', { ...budi, friend: ha })).j.ok, true, 'control');
  assert.equal((await t.call('/friends', ana)).j.friends.length, 1);
});
test('GROUP-21: a full list says so and nobody falls off it', async () => {
  const { t, ana, budi, hb } = await world(), key = 'frq:' + t.bare(budi.code);
  t.map.set(key, JSON.stringify(Array.from({ length: 40 }, (_, i) => ({ code: 'X' + i, h: 'NCAAAAAA' + (10 + i), name: 'n' + i, at: 1 }))));
  const r = await t.call('/friends/add', { ...ana, friend: hb }); assert.equal(r.status, 409); assert.match(r.j.error, /too many requests waiting/);
  assert.equal(JSON.parse(t.map.get(key))[0].code, 'X0');
});
test('GROUP-21: friends are called what they write as now, without a write', async () => {
  const { t, ana, budi, ha, hb } = await world();
  await t.call('/friends/add', { ...ana, friend: hb }); await t.call('/friends/accept', { ...budi, friend: ha });
  await t.call('/post', { ...ana, name: 'Anisa', face: '🎧', text: 'halo semuanya di sini' });
  const n = t.io.puts, f = (await t.call('/friends', budi)).j.friends[0];
  assert.equal(f.name, 'Anisa'); assert.equal(f.face, '🎧'); assert.equal(t.io.puts, n);
});
test('GROUP-21: an account that can never accept is not told to have been asked', async () => {
  const { t, ana, h } = await world();
  for (const age of [19, 0]) { const x = await t.user('Kak', age), hx = (await t.call('/account/handle', x)).j.handle; const r = await t.call('/friends/add', { ...ana, friend: hx }); assert.equal(r.status, 400); assert.equal(r.j.error, 'this person cannot be added here'); }
  assert.ok(h);
});
