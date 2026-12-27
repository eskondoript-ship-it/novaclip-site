/* SOCIALS: WHAT TWO REVIEWS OF THE REPLIES FOUND, AND THAT IT STAYS FIXED.
   The first half is about children's safety (who is sent what, what gets past the word
   rules, who a name says you are); the second about limits (what a reply writes, what
   it holds while it is checked). Every test has a control: the ordinary thing that must
   work, or the plain form that IS stopped, so a failure is about the thing in its name.
   node --test tests/socials-safety.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const post = async (s, who, text, more = {}) => { const r = await s.call('/post', { ...who, text, ...more }); assert.equal(r.status, 200, 'the post itself: ' + JSON.stringify(r.j)); return r.j.posts[0]; };
const reply = (s, who, id, text, more = {}) => s.call('/post/reply', { ...who, id, text, ...more });
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };
const txt = (x) => JSON.stringify(x);
/* Somebody new each time, and no two with one name: in a thread one name is one person
   (F6), so twenty accounts all called Budi would be refused for that and prove nothing. */
let kids = 0;
const kid = (s, age) => { const n = kids++; return s.user('Kid' + String.fromCharCode(97 + n % 26) + String.fromCharCode(97 + Math.floor(n / 26) % 26) + String.fromCharCode(97 + Math.floor(n / 676) % 26), age); };

test('F1 a post a moderator hid does not come back from /post/reply/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), m = await mod(s);
  const p = await post(s, a, 'the post a moderator is going to hide');
  const rb = (await reply(s, b, p.id, 'first reply, from budi')).j.post.replies[0].id;
  await reply(s, c, p.id, 'second reply, from citra');
  await s.call('/report', { ...c, postId: p.id, room: 'main', reason: 'x' });
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: p.id })).status, 200);
  /* control: it is hidden everywhere else */
  for (const who of [a, b, c]) assert.ok(!txt((await s.call('/feed', { ...who, room: 'main' })).j).includes('going to hide'));
  assert.equal((await reply(s, b, p.id, 'to a hidden one')).status, 404);
  const d = await s.call('/post/reply/delete', { ...b, id: p.id, reply: rb });
  assert.ok(!txt(d.j).includes('going to hide'), 'the hidden post was sent: ' + txt(d.j));
  assert.ok(!txt(d.j).includes('second reply'), 'and the replies under it: ' + txt(d.j));
});

test('F2 a group\'s posts and replies are not sent to somebody who is not in it by /post/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), out = await s.user('Outsider'), grown = await s.user('Pak Guru', 34);
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  const p = await post(s, a, 'group only: we film at my house on friday', { room });
  await reply(s, b, p.id, 'group only: I will bring the tripod', { room });
  /* controls: the doors that are there */
  for (const who of [out, grown]) assert.equal((await s.call('/feed', { ...who, room })).status, 403);
  assert.equal((await s.call('/groups/join', { ...grown, group: g.id })).status, 403, 'an adult cannot join');
  /* control: a member deleting nothing still gets the room back, which is what the page uses */
  assert.ok(txt((await s.call('/post/delete', { ...b, room, id: 'nothing' })).j).includes('film at my house'));
  for (const [who, label] of [[out, 'a teenager who is not a member'], [grown, 'an adult']]) {
    const d = await s.call('/post/delete', { ...who, room, id: 'nothing' });
    assert.ok(!txt(d.j).includes('film at my house') && !txt(d.j).includes('tripod'), label + ' was sent the group: ' + txt(d.j).slice(0, 300));
  }
});

test('F2b somebody who left a group cannot read its thread through /post/reply/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  const p = await post(s, a, 'group only: we film at my house on friday', { room });
  const rb = (await reply(s, b, p.id, 'I will bring the tripod', { room })).j.post.replies[0].id;
  await s.call('/groups/leave', { ...b, group: g.id });
  assert.equal((await s.call('/feed', { ...b, room })).status, 403, 'control: he is out');
  assert.equal((await reply(s, b, p.id, 'still here?', { room })).status, 403, 'control: and cannot reply');
  await reply(s, a, p.id, 'said after he left: the new time is six', { room });
  const d = await s.call('/post/reply/delete', { ...b, id: p.id, reply: rb, room });
  assert.ok(!txt(d.j).includes('new time is six'), 'he was sent what was said after he left: ' + txt(d.j).slice(0, 300));
});

test('F3 deleting an account takes its replies out of a group it had already left', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  for (const u of [b, c]) await s.call('/groups/join', { ...u, group: g.id });
  const p = await post(s, a, 'in the group', { room });
  await reply(s, b, p.id, 'budi wrote this reply and then left', { room });
  await reply(s, c, p.id, 'citra wrote this reply and stayed', { room });
  await s.call('/groups/leave', { ...b, group: g.id });
  /* control: a member who is still in it when they delete is cleaned out */
  assert.equal((await s.call('/account/delete', { ...c, confirm: c.code })).status, 200);
  assert.ok(!s.map.get('feed:' + room).includes('citra wrote this'), 'control');
  assert.equal((await s.call('/account/delete', { ...b, confirm: b.code })).status, 200);
  const left = s.map.get('feed:' + room);
  assert.ok(!left.includes('budi wrote this reply'), 'the reply of a deleted account is still stored and shown to the group');
  assert.ok(!left.includes(s.bare(b.code)), 'with its account code');
});

test('F3b when the last member leaves a group, what was said in it is not kept', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  await post(s, a, 'in the group', { room });
  await s.call('/groups/leave', { ...b, group: g.id });
  assert.ok(s.map.get('feed:' + room).includes('in the group'), 'control: one member is left, so the room is too');
  await s.call('/groups/leave', { ...a, group: g.id });
  assert.ok(!s.map.has('grp:' + g.id), 'control: an empty group is deleted');
  assert.ok(!s.map.has('feed:' + room), 'its posts were left behind with nobody able to read or remove them');
});

test('F7 a report about a reply reaches a moderator even when the row for it was closed before', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } });
  const a = await s.user('Ana'), b = await kid(s), c = await s.user('Citra'), d = await s.user('Dewi'), m = await mod(s);
  const p = await post(s, a, 'a calm post about colour');
  const open = async () => (await s.call('/mod/queue', m)).j.queue.filter((x) => x.state === 'open');
  /* control: a first report of an ordinary reply is open in the queue */
  const plain = (await reply(s, b, p.id, 'an ordinary reply')).j.post.replies[0].id;
  await s.call('/report', { ...c, postId: p.id, reply: plain, room: 'main', reason: 'Bullying' });
  assert.equal((await open()).filter((x) => x.postId === plain).length, 1, 'control');
  /* dismissed once, then reported by somebody else */
  await s.call('/mod/act', { ...m, act: 'dismiss', postId: plain });
  assert.equal((await s.call('/report', { ...d, postId: p.id, reply: plain, room: 'main', reason: 'Bullying' })).j.ok, true);
  const again = (await open()).filter((x) => x.postId === plain).length;
  /* held by the model, let through by a moderator, then reported */
  assert.equal((await reply(s, b, p.id, 'something weird and unlisted')).j.kind, 'held');
  const row = (await open()).find((x) => x.kind === 'held');
  await s.call('/mod/act', { ...m, act: 'post', postId: row.postId });
  assert.equal((await s.call('/report', { ...c, postId: p.id, reply: row.postId, room: 'main', reason: 'Bullying' })).j.ok, true, 'the child is told it was reported');
  const held = (await open()).filter((x) => x.postId === row.postId).length;
  const q = (await s.call('/mod/queue', m)).j.queue.map((x) => [x.kind || 'report', x.state, x.count]);
  assert.deepEqual([again, held], [1, 1], 'open rows for [the dismissed one reported again, the let-through one reported]; the queue is ' + txt(q));
});

test('F8 hiding a reply marks the reply itself, also when there is no row for it', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await kid(s), m = await mod(s);
  const p = await post(s, a, 'a calm post about colour');
  const rid = (await reply(s, b, p.id, 'the reply to hide')).j.post.replies[0].id;
  /* control: the post-level hide with no row marks the post itself */
  const q = await post(s, a, 'a second post');
  await s.call('/mod/act', { ...m, act: 'hide', postId: q.id });
  assert.equal(JSON.parse(s.map.get('feed:main')).find((x) => x.id === q.id).hidden, true, 'control');
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: rid })).status, 200);
  assert.ok(!((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies || []).length, 'control: gone while the list of hidden ids has it');
  s.map.set('mod:hidden', '[]');            /* the list only remembers the last five hundred */
  assert.ok(!((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies || []).length, 'the hidden reply is back for everybody');
});
