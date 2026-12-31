/* Friends, blocking and groups on the server. node --test tests/people.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const both = (name, fn) => { for (const rows of [false, true]) test(name + (rows ? ' (ROWS)' : ' (KV alone)'), () => fn({ rows })); };
const J = (s, k) => JSON.parse(s.map.get(k) || 'null');
const handle = async (s, u) => (await s.call('/account/handle', u)).j.handle;

both('SRV-09 after Ignore there is no new request from that account, and it is not told', async (o) => {
  const s = await setup(o), a = await s.user('Ana', 13), b = await s.user('Budi', 18), ha = await handle(s, a), hb = await handle(s, b);
  const ask = () => s.call('/friends/add', { ...b, friend: ha }), waiting = async () => (await s.call('/friends', a)).j.requests.length;
  assert.equal((await ask()).j.sent, true); assert.equal(await waiting(), 1);
  await s.call('/friends/remove', { ...a, friend: hb }); assert.equal(await waiting(), 0);
  for (let i = 0; i < 6; i++) assert.deepEqual((await ask()).j, { ok: true, sent: true });
  assert.equal(await waiting(), 0);
  assert.equal((await s.call('/friends/add', { ...a, friend: hb })).j.sent, true, 'the one who said no may still ask');
  await s.call('/friends/remove', { ...b, friend: ha });
  const c = await s.user('Citra'); await s.call('/friends/add', { ...c, friend: ha }); assert.equal(await waiting(), 1, 'somebody else can ask');
});
both('SRV-09 blocking: no requests, no posts, no replies; and undone', async (o) => {
  const s = await setup(o), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), ha = await handle(s, a), hb = await handle(s, b);
  const pb = (await s.call('/post', { ...b, text: 'from Budi' })).j.posts[0].id, pc = (await s.call('/post', { ...c, text: 'from Citra' })).j.posts[0].id;
  await s.call('/post/reply', { ...b, id: pc, text: 'a reply by Budi' });
  assert.equal((await s.call('/friends/block', { ...a, postId: pb, room: 'main' })).j.ok, true);
  let f = (await s.call('/feed', a)).j.posts; assert.deepEqual(f.map((p) => p.text), ['from Citra']); assert.ok(!f[0].replies);
  assert.equal((await s.call('/post', { ...a, text: 'from Ana' })).j.posts.length, 2);
  assert.equal((await s.call('/feed', c)).j.posts.length, 3, 'only for the one who blocked');
  const bl = (await s.call('/friends/blocked', a)).j.blocked; assert.deepEqual(bl.map((x) => x.name), ['Budi']); assert.ok(!JSON.stringify(bl).includes(s.bare(b.code)) && !JSON.stringify(bl).includes(hb), 'neither the account nor the friend code');
  await s.call('/friends/add', { ...b, friend: ha }); assert.equal((await s.call('/friends', a)).j.requests.length, 0);
  await s.call('/friends/remove', { ...a, friend: hb }); assert.equal((await s.call('/friends/blocked', a)).j.blocked.length, 1, 'removing does not unblock');
  assert.equal((await s.call('/friends/add', { ...a, friend: hb })).status, 409);
  await s.call('/friends/unblock', { ...a, friend: bl[0].id });
  await s.call('/friends/block', { ...a, friend: hb }); assert.equal((await s.call('/friends/blocked', a)).j.blocked[0].id, hb); await s.call('/friends/unblock', { ...a, friend: hb });
  assert.equal((await s.call('/feed', a)).j.posts.length, 3); await s.call('/friends/add', { ...b, friend: ha }); assert.equal((await s.call('/friends', a)).j.requests.length, 1);
  assert.equal((await s.call('/friends/block', { ...a, friend: ha })).status, 400);
});
test('SRV-09 a post in a group cannot be used to find out who is in it', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), g = (await s.call('/groups/create', { ...b, groupName: 'club' })).j.id;
  const p = (await s.call('/post', { ...b, room: 'g-' + g, text: 'inside' })).j.posts[0].id;
  assert.equal((await s.call('/friends/block', { ...a, postId: p, room: 'g-' + g })).status, 404);
});
both('SRV-08 a full list says so on both sides, and nobody is pushed off', async (o) => {
  const s = await setup(o), a = await s.user('Ana'), b = await s.user('Budi'), ha = await handle(s, a), hb = await handle(s, b);
  const many = (n) => JSON.stringify([...Array(n)].map((_, i) => ({ code: 'X' + i, h: 'NC' + String(i).padStart(8, 'A'), name: 'n' + i, at: 1 })));
  await s.call('/friends/add', { ...b, friend: ha });
  s.map.set('fr:' + s.bare(a.code), many(100)); s.env.ROWS && s.env.ROWS.restart();
  assert.equal((await s.call('/friends/accept', { ...a, friend: hb })).status, 409); assert.equal(J(s, 'fr:' + s.bare(a.code))[0].code, 'X0'); assert.equal((await s.call('/friends', a)).j.requests.length, 1);
  s.map.set('fr:' + s.bare(a.code), many(99)); s.env.ROWS && s.env.ROWS.restart();
  assert.equal((await s.call('/friends/accept', { ...a, friend: hb })).status, 200); assert.equal(J(s, 'fr:' + s.bare(a.code)).length, 100); assert.equal(J(s, 'fr:' + s.bare(b.code)).length, 1);
  const c = await s.user('Citra'), hc = await handle(s, c); s.map.set('frq:' + s.bare(c.code), many(40)); assert.equal((await s.call('/friends/add', { ...a, friend: hc })).status, 409, 'Ana is full');
  assert.equal((await s.call('/friends/add', { ...b, friend: hc })).status, 409); assert.equal(J(s, 'frq:' + s.bare(c.code)).length, 40);
});
both('GROUP-03 somebody who turns out to be an adult is out of the groups and cannot read them', async (o) => {
  const s = await setup(o), a = await s.user('Ana', 15), b = await s.user('Budi', 17), hb = await handle(s, b), ha = await handle(s, a);
  const g = (await s.call('/groups/create', { ...a, groupName: 'club' })).j.id; await s.call('/groups/join', { ...b, group: g });
  await s.call('/friends/add', { ...b, friend: ha }); await s.call('/friends/accept', { ...a, friend: hb });
  await s.call('/post', { ...a, room: 'g-' + g, text: 'only us' });
  await s.call('/account/age', { ...b, age: 18 }); assert.equal((await s.call('/feed', { ...b, room: 'g-' + g })).j.posts.length, 1, '18 stays');
  /* another browser's answer does not change an account (SRV-15); the years do */
  await s.call('/account/age', { ...b, age: 34 }); assert.equal((await s.call('/groups', a)).j.groups[0].members, 2);
  const row = 'minor:' + s.bare(b.code), rec = JSON.parse(s.map.get(row)); s.map.set(row, JSON.stringify({ ...rec, at: rec.at - 2.1 * 31557600000 }));
  assert.equal((await s.call('/feed', { ...b, room: 'g-' + g })).status, 403, 'from the day itself, before anything is tidied');
  await s.call('/account/state', b);
  assert.equal((await s.call('/feed', { ...b, room: 'g-' + g })).status, 403); assert.equal((await s.call('/groups', b)).j.error, 'adult'); assert.equal((await s.call('/friends', b)).j.error, 'adult');
  assert.equal((await s.call('/groups', a)).j.groups[0].members, 1); assert.equal((await s.call('/friends', a)).j.friends.length, 0);
});
test('GROUP-03 an adult who was in a group from before cannot read it either', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi', 17), g = (await s.call('/groups/create', { ...a, groupName: 'club' })).j.id; await s.call('/groups/join', { ...b, group: g });
  s.map.set('minor:' + s.bare(b.code), '{"age":34}'); assert.equal((await s.call('/feed', { ...b, room: 'g-' + g })).status, 403);
});
