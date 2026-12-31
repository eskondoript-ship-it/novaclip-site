/* TWO PEOPLE AT ONCE. A room, the moderators' list, a username, a gift: rows in KV
   that many people write. Every test runs twice, with the ROWS object and without.
   node --test tests/shared-rows.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const both = (name, fn) => { for (const rows of [false, true]) test(name + (rows ? ' (ROWS)' : ' (KV alone)'), () => fn({ rows })); };
const J = (s, k) => JSON.parse(s.map.get(k) || 'null');
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };
const post = async (s, u, text) => (await s.call('/post', { ...u, text })).j.posts[0].id;
const queue = async (s, m) => (await s.call('/mod/queue', m)).j.queue;

both('SRV-01 a report made while a moderator elsewhere is at work is still there', async (o) => {
  const s = await setup(o), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p1 = await post(s, a, 'the first one'), p2 = await post(s, a, 'the second one');
  await s.call('/report', { ...b, postId: p1, room: 'main', reason: 'Spam' });
  const there = s.faraway();
  assert.equal((await s.call('/mod/queue', m, { env: there })).j.queue.length, 1);
  assert.equal((await s.call('/report', { ...c, postId: p2, room: 'main', reason: 'Someone is in danger' })).j.ok, true);
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: p1 }, { env: there, wait: 15000 })).j.ok, true);
  const q = await s.call('/mod/queue', m, { wait: 300000 });
  assert.deepEqual(q.j.queue.map((r) => [r.postId, r.state]), [[p2, 'open'], [p1, 'hidden']]);
});
both('SRV-01 two reports at the same moment are two rows, and a report during "suspend" does not undo it', async (o) => {
  const s = await setup({ ...o, slow: true }), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p1 = await post(s, a, 'the first one'), p2 = await post(s, a, 'the second one');
  await Promise.all([s.call('/report', { ...b, postId: p1, room: 'main', reason: 'Spam' }), s.call('/report', { ...c, postId: p2, room: 'main', reason: 'Mean' })]);
  assert.equal((await queue(s, m)).length, 2);
  await Promise.all([s.call('/mod/act', { ...m, act: 'suspend', postId: p1 }), s.call('/mod/act', { ...m, act: 'dismiss', postId: p2 })]);
  assert.deepEqual((await queue(s, m)).map((r) => r.state).sort(), ['actioned', 'dismissed']);
});
both('SRV-02 ten people post at once, and ten posts are there', async (o) => {
  const s = await setup({ ...o, slow: true }), us = []; for (let i = 0; i < 10; i++) us.push(await s.user('Kid' + 'abcdefghij'[i]));
  const r = await Promise.all(us.map((u, i) => s.call('/post', { ...u, text: 'hello number ' + 'abcdefghij'[i] })));
  assert.ok(r.every((x) => x.status === 200)); assert.equal(J(s, 'feed:main').length, 10);
  const id = J(s, 'feed:main')[0].id;
  const rr = await Promise.all(us.map((u, i) => s.call('/post/reply', { ...u, id, text: 'an answer ' + 'abcdefghij'[i] })));
  assert.ok(rr.every((x) => x.status === 200)); assert.equal(J(s, 'feed:main')[0].replies.length, 10);
});
test('SRV-02 a post from a place that has an older copy of the room (ROWS)', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'), b = await s.user('Budi'), there = s.faraway();
  await s.call('/feed?room=main', undefined, { env: there });
  await post(s, a, 'from Jakarta');
  assert.equal((await s.call('/post', { ...b, text: 'from Singapore' }, { env: there })).status, 200);
  assert.deepEqual(J(s, 'feed:main').map((p) => p.text).sort(), ['from Jakarta', 'from Singapore']);
});
both('a post that was taken down at once does not come back', async (o) => {
  const s = await setup({ ...o, slow: true }), a = await s.user('Ana'), b = await s.user('Budi'), id = await post(s, a, 'one');
  await Promise.all([s.call('/post/delete', { ...a, id }), s.call('/post', { ...b, text: 'two' })]);
  assert.deepEqual(J(s, 'feed:main').map((p) => p.text), ['two']);
});
test('switching ROWS on takes what is in KV, and off and on again takes what was written meanwhile', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'), R = s.env.ROWS;
  delete s.env.ROWS; await post(s, a, 'before'); s.env.ROWS = R;
  await post(s, a, 'with it');
  assert.deepEqual(J(s, 'feed:main').map((p) => p.text), ['with it', 'before'], 'KV has it all: every reader and backup goes on');
  delete s.env.ROWS; await post(s, a, 'while off'); s.env.ROWS = R; R.restart();
  for (let i = 0; i < 7; i++) await s.call('/health');            /* two minutes later */
  await post(s, a, 'on again');
  assert.deepEqual(J(s, 'feed:main').map((p) => p.text), ['on again', 'while off', 'with it', 'before']);
});
test('KV takes nothing more today: the post is kept, and brought there later', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'), b = await s.user('Budi');
  await post(s, a, 'first'); s.io.dies = s.io.puts;
  assert.equal((await s.call('/post', { ...b, text: 'second' })).status, 200);
  assert.equal(J(s, 'feed:main').length, 1); s.env.ROWS.restart(); await s.env.ROWS.alarms(); assert.equal(J(s, 'feed:main').length, 1);
  s.io.dies = Infinity; await s.env.ROWS.alarms(); assert.equal(J(s, 'feed:main').length, 2);
});
test('one post is one KV write with ROWS too', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'); await post(s, a, 'first'); const n = s.io.puts;
  await post(s, a, 'second'); assert.equal(s.io.puts - n, 1);
});
test('a route that writes a shared row the ordinary way still goes through ROWS', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'); await s.call('/groups/create', { ...a, groupName: 'club' });
  assert.ok([...s.env.ROWS.stores.keys()].some((k) => /^grp:/.test(k)));
});
both('GROUP-01 a second child on the same connection opens the report again, and one person counts once', async (o) => {
  const s = await setup(o), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), id = await post(s, a, 'hello there'), ip = '9.9.9.9';
  const rep = (u, reason, x = ip) => s.call('/report', { ...u, postId: id, room: 'main', reason }, { ip: x });
  await rep(b, 'Spam'); await s.call('/mod/act', { ...m, act: 'dismiss', postId: id });
  assert.equal((await rep(c, 'Unsafe')).j.already, undefined);
  let r = (await queue(s, m))[0]; assert.equal(r.state, 'open'); assert.equal(r.count, 2); assert.equal(r.done, undefined);
  await s.call('/mod/act', { ...m, act: 'dismiss', postId: id });
  await rep(c, 'Unsafe'); r = (await queue(s, m))[0]; assert.equal(r.state, 'open', 'the same person asking again'); assert.equal(r.count, 2);
  for (let i = 0; i < 5; i++) await rep(b, 'Spam', '8.8.8.' + i);
  assert.equal((await queue(s, m))[0].count, 2, 'one account five times is one');
  await s.call('/report', { postId: id, room: 'main', reason: 'mean' }, { ip }); await s.call('/report', { postId: id, room: 'main', reason: 'mean' }, { ip });
  assert.equal((await queue(s, m))[0].count, 3, 'without an account the connection counts');
  assert.ok(!('by' in r) && !('code' in r));
});
test('GROUP-09 three posts reported one after the other all arrive; twelve do not', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), ids = [];
  for (let i = 0; i < 12; i++) ids.push(await post(s, a, 'post number ' + 'abcdefghijkl'[i]));
  const rep = (u, id) => s.call('/report', { ...u, postId: id, room: 'main', reason: 'mean' }, { ip: '9.9.9.9', wait: 700 });
  for (const id of ids.slice(0, 3)) assert.equal((await rep(b, id)).status, 200);
  assert.equal(J(s, 'mod:queue').length, 3); assert.equal((await rep(c, ids[3])).status, 200, 'the next child on this connection');
  let last; for (const id of ids) last = await rep(b, id);
  assert.equal(last.status, 429); assert.ok(last.j.wait > 0 && /was not sent/.test(last.j.why));
});
test('GROUP-02 every reason is kept, and an unsafe one comes first', async () => {
  const s = await setup(), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), id = await post(s, a, 'hello there'), other = await post(s, a, 'something else');
  await s.call('/report', { ...b, postId: id, room: 'main', reason: 'Spam' }); await s.call('/report', { ...c, postId: id, room: 'main', reason: 'dia minta foto' }); await s.call('/report', { ...c, postId: id, room: 'main', reason: 'dia minta foto' });
  await s.call('/report', { ...c, postId: other, room: 'main', reason: 'boring' });
  const q = await queue(s, m); assert.equal(q[0].postId, id); assert.deepEqual(q[0].reasons, ['Spam', 'dia minta foto']); assert.equal(q[0].reason, 'Spam / dia minta foto');
  for (let i = 0; i < 14; i++) await s.call('/report', { ...(await s.user('Kid')), postId: id, room: 'main', reason: 'x'.repeat(190) + i }); assert.equal((await queue(s, m))[0].reasons.length, 10);
});
test('GROUP-22 a report about an old post stands above what is done', async () => {
  const s = await setup(), m = await mod(s), c = await s.user('Citra'), a = await s.user('Ana'), id = await post(s, a, 'hello there');
  s.map.set('mod:queue', JSON.stringify([...Array(29)].map((_, i) => ({ postId: 'row' + String(i).padStart(7, 'a'), count: 1, at: Date.now() + i, state: 'dismissed', done: Date.now() })).concat({ postId: id, room: 'main', count: 1, by: ['x'], at: 1, state: 'dismissed', done: Date.now(), reason: 'Spam' })));
  await s.call('/report', { ...c, postId: id, room: 'main', reason: 'hm' });
  assert.equal((await queue(s, m))[0].postId, id); assert.equal(J(s, 'mod:queue')[0].postId, id);
});
test('SRV-16 closed rows make room, an open one never does', async () => {
  const s = await setup(), m = await mod(s), a = await s.user('Ana');
  const row = (i, state) => ({ postId: 'row' + String(i).padStart(7, 'a'), count: 1, at: i, state, done: state === 'open' ? undefined : Date.now() });
  s.map.set('mod:queue', JSON.stringify([...Array(199)].map((_, i) => row(i, 'dismissed')).concat(row(500, 'open'))));
  await s.call('/post', { ...a, text: 'send me your nudes' });
  const q = J(s, 'mod:queue'); assert.equal(q.length, 200); assert.equal(q.filter((r) => r.state === 'open').length, 2);
});
test('GROUP-13 a reply comes with the words it answers and its room', async () => {
  const s = await setup(), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi'), id = await post(s, a, 'how was your week');
  const rid = (await s.call('/post/reply', { ...b, id, text: 'not so good' })).j.post.replies[0].id;
  await s.call('/report', { ...a, postId: id, reply: rid, room: 'main', reason: 'mean' });
  const r = (await queue(s, m))[0]; assert.deepEqual([r.postId, r.re, r.reText, r.room], [rid, id, 'how was your week', 'main']);
});
both('SRV-14 deleting the account does not delete the report', async (o) => {
  const s = await setup(o), m = await mod(s), a = await s.user('Ana Unik'), b = await s.user('Budi'), id = await post(s, a, 'words that hurt'), old = await post(s, a, 'something handled');
  await s.call('/report', { ...b, postId: old, room: 'main', reason: 'Spam' }); await s.call('/mod/act', { ...m, act: 'dismiss', postId: old });
  await s.call('/report', { ...b, postId: id, room: 'main', reason: 'Unsafe' });
  s.map.set('susp:' + s.bare(a.code), String(Date.now() + 9e9)); await s.call('/appeal', { ...a, text: 'please look again' }); assert.equal((await queue(s, m)).length, 3);
  assert.equal((await s.call('/account/delete', { ...a })).j.deleted, true);
  const q = await queue(s, m); assert.equal(q.length, 1); assert.equal(q[0].text, 'words that hurt'); assert.equal(q[0].reason, 'Unsafe'); assert.ok(q[0].gone);
  assert.ok(![...s.map.values()].some((v) => v.includes('Ana Unik') && v.includes('postId'))); assert.ok(!JSON.stringify(J(s, 'mod:queue')).includes(s.bare(a.code)));
  for (const k of [...s.map.keys()]) if (k.startsWith('mq:')) s.map.delete(k);      /* a week */
  assert.equal((await s.call('/mod/queue', m, { wait: 31 * 86400000 })).j.queue.length, 0, 'thirty days');
});
