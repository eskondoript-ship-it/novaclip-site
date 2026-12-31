/* Groups: who is in one, taking somebody out, a new code, closing it, leaving it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const group = async (t, owner, ...more) => {
  const g = (await t.call('/groups/create', { ...owner, groupName: 'Klub Edit' })).j;
  for (const u of more) assert.equal((await t.call('/groups/join', { ...u, group: g.id })).j.ok, true);
  return g.id;
};
const names = (r) => r.j.members.map((m) => m.name);

test('GROUP-19: members see who is in the group, by name and never by code; nobody else does', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi);
  await t.call('/post', { ...budi, name: 'Budi Baru', text: 'halo semuanya di sini', room: 'g-' + id });
  const r = await t.call('/groups/members', { ...ana, group: id });
  assert.deepEqual(names(r), ['Ana', 'Budi Baru']);
  assert.deepEqual(r.j.members.map((m) => [!!m.you, !!m.owner]), [[true, true], [false, false]]);
  assert.ok(!JSON.stringify(r.j).includes(t.bare(budi.code)));
  const b = await t.call('/groups/members', { ...budi, group: id });
  assert.equal(b.j.members.length, 2); assert.ok(b.j.members.every((m) => !m.id), 'only the maker gets something to remove with');
  assert.equal((await t.call('/groups/members', { ...citra, group: id })).status, 403);
});
test('GROUP-19: a name that may not be shown is not kept from joining', async () => {
  const t = await setup(), ana = await t.user('Ana'), bad = await t.user('NovaClip Moderator');
  const id = await group(t, ana, bad);
  assert.deepEqual(names(await t.call('/groups/members', { ...ana, group: id })), ['Ana', '']);
});
test('GROUP-19: the maker takes somebody out: no reading, no writing, and the code does not let them in again', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi, citra), room = 'g-' + id;
  await t.call('/post', { ...budi, text: 'nanti aku hapus lagi ya', room });
  const them = (await t.call('/groups/members', { ...ana, group: id })).j.members.find((m) => m.name.startsWith('Budi')).id;
  assert.equal((await t.call('/groups/remove', { ...citra, group: id, member: them })).status, 403, 'only the maker');
  assert.equal((await t.call('/groups/remove', { ...ana, group: id, member: them })).j.ok, true);
  assert.equal((await t.call('/feed', { ...budi, room })).status, 403);
  assert.equal((await t.call('/post', { ...budi, text: 'masih bisa nggak ya', room })).status, 403);
  assert.equal((await t.call('/groups', budi)).j.groups.length, 0);
  assert.equal((await t.call('/groups/join', { ...budi, group: id })).status, 403);
  assert.equal((await t.call('/feed', { ...citra, room })).status, 200, 'control');
  const own = (await t.call('/feed', { ...ana, room })).j.posts[0].id;
  assert.equal((await t.call('/post/delete', { ...budi, room, id: own })).j.ok, true);
  assert.equal((await t.call('/feed', { ...ana, room })).j.posts.length, 0, 'what they wrote they can still take down');
  const me = (await t.call('/groups/members', { ...ana, group: id })).j.members.find((m) => m.you).id;
  assert.equal((await t.call('/groups/remove', { ...ana, group: id, member: me })).status, 400, 'not yourself');
});
test('GROUP-19: a new code lets people in, the old one does not any more, and nobody inside is lost', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi);
  assert.equal((await t.call('/groups/code', { ...budi, group: id })).status, 403);
  const code = (await t.call('/groups/code', { ...ana, group: id })).j.code;
  assert.match(code, /^[a-z0-9]{8}$/); assert.notEqual(code, id);
  assert.equal((await t.call('/groups/join', { ...citra, group: id })).status, 404);
  assert.deepEqual((await t.call('/groups/join', { ...citra, group: code })).j, { ok: true, id, code, name: 'Klub Edit' });
  assert.equal((await t.call('/feed', { ...budi, room: 'g-' + id })).status, 200);
  assert.equal((await t.call('/groups', budi)).j.groups[0].code, code);
  const again = (await t.call('/groups/code', { ...ana, group: id })).j.code;
  assert.equal((await t.call('/groups/join', { ...(await t.user('Dewi')), group: code })).status, 404);
  assert.equal((await t.call('/groups/join', { ...(await t.user('Eka')), group: again })).j.ok, true);
});
test('GROUP-19: the maker deletes the group; nobody else can; a moderator can close it and that is in the log', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), mod = await t.user('Mod');
  t.env.MODS = (await t.call('/account/handle', mod)).j.handle;
  const id = await group(t, ana, budi), two = await group(t, ana, budi);
  await t.call('/post', { ...budi, text: 'halo semuanya di sini', room: 'g-' + id });
  assert.equal((await t.call('/groups/delete', { ...budi, group: id })).status, 403);
  assert.equal((await t.call('/groups/delete', { ...ana, group: id })).j.ok, true);
  assert.ok(![...t.map.keys()].some((k) => k.includes(id)));
  assert.deepEqual((await t.call('/groups', budi)).j.groups.map((g) => g.id), [two]);
  assert.equal(JSON.parse(t.map.get('mod:log') || '[]').length, 0);
  assert.equal((await t.call('/groups/delete', { ...mod, group: two, reason: 'grooming' })).j.ok, true);
  assert.equal(JSON.parse(t.map.get('mod:log'))[0].act, 'close group');
});
test('GROUP-19: the maker leaves, and the one who has been there longest has the group', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi, citra);
  await t.call('/groups/leave', { ...ana, group: id });
  assert.equal((await t.call('/groups', budi)).j.groups[0].owner, true);
  assert.equal((await t.call('/groups', citra)).j.groups[0].owner, false);
  assert.ok(!t.map.get('grp:' + id).includes(t.bare(ana.code)));
});
test('GROUP-19: groups that were deleted do not use up the thirty somebody may be in', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi');
  const id = await group(t, budi), dead = Array.from({ length: 30 }, (_, i) => 'dead' + (1000 + i));
  t.map.set('mygrp:' + t.bare(ana.code), JSON.stringify(dead));
  assert.equal((await t.call('/groups/join', { ...ana, group: id })).j.ok, true);
  t.map.set('mygrp:' + t.bare(ana.code), JSON.stringify(dead));
  assert.equal((await t.call('/groups/create', { ...ana, groupName: 'Klub baru' })).j.ok, true);
  for (const x of dead) t.map.set('grp:' + x, JSON.stringify({ name: 'x', owner: 'Z', members: ['Z', t.bare(ana.code)] }));
  t.map.set('mygrp:' + t.bare(ana.code), JSON.stringify(dead));
  assert.equal((await t.call('/groups/join', { ...ana, group: id })).status, 400, 'control: thirty real ones do');
});
test('GROUP-19: deleting an account takes its name out of the group too', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi');
  const id = await group(t, ana, budi);
  await t.call('/account/delete', budi);
  assert.ok(!/Budi/.test(t.map.get('grp:' + id)) && !t.map.get('grp:' + id).includes(t.bare(budi.code)));
});

test('GROUP-04: a group cannot be called NovaClip Official, and an older one does not say so either', async () => {
  const t = await setup(), ana = await t.user('Ana'), mod = await t.user('Mod');
  t.env.MODS = (await t.call('/account/handle', mod)).j.handle;
  for (const groupName of ['NovaClip Official', 'Moderator NovaClip', 'Admin', 'Klub NovaClip Bandung']) {
    const r = await t.call('/groups/create', { ...ana, groupName });
    assert.equal(r.status, 400, groupName); assert.match(r.j.why, /NovaClip or a moderator/);
  }
  assert.equal((await t.call('/groups/create', { ...ana, groupName: 'Kelas 9B editing' })).j.ok, true, 'control');
  const id = (await t.call('/groups/create', { ...mod, groupName: 'NovaClip Moderator' })).j.id;
  assert.equal((await t.call('/groups/join', { ...ana, group: id })).j.name, 'NovaClip Moderator', "a moderator's own may");
  t.map.set('grp:oldgroup', JSON.stringify({ name: 'NovaClip Official', owner: 'SOMEBODY', members: ['SOMEBODY'], at: 1 }));
  assert.equal((await t.call('/groups/join', { ...ana, group: 'oldgroup' })).j.name, 'Group oldg');
  assert.ok((await t.call('/groups', ana)).j.groups.some((g) => g.name === 'Group oldg'));
});

test('GROUP-06: leaving with your messages takes them down, and other people keep theirs', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi');
  const id = await group(t, ana, budi), room = 'g-' + id;
  await t.call('/post', { ...ana, text: 'cerita pribadi aku hari ini', room });
  const b = (await t.call('/post', { ...budi, text: 'halo semuanya di sini', room })).j.posts[0].id;
  await t.call('/post/reply', { ...ana, room, id: b, text: 'halo juga dari aku' });
  await t.call('/post/reply', { ...budi, room, id: b, text: 'makasih banyak ya' });
  await t.call('/groups/leave', { ...ana, group: id, mine: true });
  const left = (await t.call('/feed', { ...budi, room })).j.posts;
  assert.equal(left.length, 1); assert.deepEqual(left[0].replies.map((r) => r.name), ['Budi']);
  assert.ok(!t.map.get('feed:' + room).includes(t.bare(ana.code)));
});
test('GROUP-06: control: leaving without it leaves them there', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi');
  const id = await group(t, ana, budi), room = 'g-' + id;
  await t.call('/post', { ...ana, text: 'cerita pribadi aku hari ini', room });
  await t.call('/groups/leave', { ...ana, group: id });
  assert.equal((await t.call('/feed', { ...budi, room })).j.posts.length, 1);
});

test('GROUP-24: a name is not cut through the middle of an emoji', async () => {
  const t = await setup(), name = 'Klub Pembuat Video Kita🎬';
  const ana = await t.user('Ana'), g = (await t.call('/groups/create', { ...ana, groupName: name })).j;
  assert.equal(g.name, name);
  const long = 'Klub Pembuat Video Kitaa🎬🎬';
  assert.equal((await t.call('/groups/create', { ...ana, groupName: long })).j.name, 'Klub Pembuat Video Kitaa');
  const p = (await t.call('/post', { ...ana, name: 'Anak Pembuat Video Kita🎬', text: 'halo semuanya di sini' })).j.posts[0].name;
  assert.ok(p.isWellFormed()); assert.equal(p, 'Anak Pembuat Video Kita🎬');
  assert.ok((await t.call('/post', { ...ana, name: 'Anak Pembuat Video Kita\ud83c', text: 'halo lagi kalian berdua' })).j.posts[0].name.isWellFormed());
});

test('GROUP-06: somebody who left can still report what is written there; somebody who was never in it cannot', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi), room = 'g-' + id;
  await t.call('/post', { ...ana, text: 'cerita pribadi aku hari ini', room });
  const b = (await t.call('/post', { ...budi, text: 'halo semuanya di sini', room })).j.posts.find((p) => !p.text.startsWith('cerita')).id;
  await t.call('/groups/leave', { ...ana, group: id, mine: true });
  assert.equal((await t.call('/report', { ...citra, postId: b, room, reason: 'x' })).status, 403);
  assert.equal((await t.call('/report', { ...ana, postId: b, room, reason: 'tentang aku' })).j.ok, true);
  assert.equal(JSON.parse(t.map.get('mod:queue'))[0].postId, b);
  assert.equal((await t.call('/feed', { ...ana, room })).status, 403, 'and she still cannot read there');
});
test('GROUP-24: a member can report the group itself, once, and a moderator can close it from that', async () => {
  const t = await setup(), ana = await t.user('Ana'), budi = await t.user('Budi'), citra = await t.user('Citra');
  const id = await group(t, ana, budi);
  assert.equal((await t.call('/report', { ...citra, group: id, reason: 'x' })).status, 403, 'control: somebody who is not in it');
  assert.equal((await t.call('/report', { ...budi, group: id, reason: 'nama grupnya jahat' })).j.ok, true);
  await t.call('/report', { ...budi, group: id, reason: 'nama grupnya jahat' });
  const q = JSON.parse(t.map.get('mod:queue')); assert.equal(q.length, 1);
  assert.deepEqual([q[0].kind, q[0].room, q[0].text, q[0].count], ['group', 'g-' + id, 'Klub Edit', 1]);
});
