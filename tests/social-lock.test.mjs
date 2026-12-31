/* GROUP-16: Community switched off by a parent is off for reading too, and what makes things safer still works. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const NONE = { dailyMinutes: 0, quietFrom: null, quietTo: null, tz: '', locks: {} };
test('GROUP-16: locked: no feed, friends or groups; own post, leaving and removing still work; unlocked: all back', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi');
  const g = (await t.call('/groups/create', { ...ana, groupName: 'Klub Edit' })).j.id; await t.call('/groups/join', { ...budi, group: g });
  const id = (await t.call('/post', { ...ana, text: 'halo semuanya di sini' })).j.posts[0].id;
  const rules = (r) => t.map.set('rules:' + t.bare(ana.code), JSON.stringify({ ...NONE, ...r }));
  const reads = async () => { const out = []; for (const [p, b] of [['/feed', { room: 'main' }], ['/feed', { room: 'g-' + g }], ['/friends', {}], ['/groups', {}], ['/groups/members', { group: g }]]) out.push(await t.call(p, { ...ana, ...b })); return out; };
  assert.ok((await reads()).every((r) => r.status === 200), 'control: nothing set');
  rules({ locks: { community: true } });
  for (const r of await reads()) { assert.equal(r.status, 403); assert.equal(r.j.error, 'parent_off'); assert.equal(r.j.off, 'lock'); }
  rules({ quietFrom: 0, quietTo: 23, tz: 'UTC' }); if (new Date().getUTCHours() !== 23) assert.equal((await t.call('/feed', { ...ana, room: 'main' })).j.off, 'quiet');
  rules({ locks: { games: true, ai: true } }); assert.ok((await reads()).every((r) => r.status === 200), 'control: another lock');
  rules({ locks: { community: true } });
  assert.equal((await t.call('/post/delete', { ...ana, id })).j.ok, true);
  assert.equal((await t.call('/friends/remove', { ...ana, friend: (await t.call('/friends', budi)).j.handle })).j.ok, true);
  assert.equal((await t.call('/groups/leave', { ...ana, group: g })).j.ok, true);
  assert.equal((await t.call('/account/state', ana)).status, 200);
  assert.equal((await t.call('/feed', { ...budi, room: 'main' })).status, 200, 'control: somebody else');
  rules({}); assert.equal((await t.call('/feed', { ...ana, room: 'main' })).status, 200);
});
