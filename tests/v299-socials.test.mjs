/* Socials, v299 review: people were warned and paused for words they never wrote
   as one message, a barred child could not take their own posts down, and more.
   Every test has a control: something that has to go on being stopped, or going
   through. node --test tests/v299-socials.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const post = async (s, who, text, more = {}) => { const r = await s.call('/post', { ...who, text, ...more }); assert.equal(r.status, 200, text + ': ' + JSON.stringify(r.j)); return r.j.posts[0]; };
const reply = (s, who, id, text, more = {}) => s.call('/post/reply', { ...who, id, text, ...more });
const warned = (s) => [...s.map.keys()].some((k) => /^(warn|susp):/.test(k));
const queue = (s) => JSON.parse(s.map.get('mod:queue') || '[]');
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };

test('R5-01: a word of one or two is never a warning', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const own = await post(s, a, 'my first video, is it any good');
  for (const w of ['jelek ya', 'jelek', 'sampah', 'trash', 'ugly', 'fat']) assert.equal((await reply(s, a, own.id, w)).status, 200, 'on your own post: ' + w);
  assert.ok(!warned(s));
  /* under somebody else's post it is still not published, and still no warning */
  const q = await post(s, b, 'which thumbnail is ugly, one or two?');
  for (const w of ['ugly', 'bego', 'cacat']) { const r = await reply(s, a, q.id, w); assert.equal(r.status, 400, w); assert.ok(!r.j.warning, w); assert.ok(r.j.why); }
  assert.ok(!warned(s));
  /* control: said to somebody, it is a warning as before */
  assert.equal((await reply(s, a, q.id, 'kamu jelek')).j.warning, 1);
});
test('R5-01: every pause has a row in the moderator queue', async () => {
  const s = await setup(), a = await s.user('Ana');
  for (const t of ['kamu jelek', 'kamu bodoh', 'dasar kamu sampah']) await s.call('/post', { ...a, text: t });
  assert.ok([...s.map.keys()].some((k) => k.startsWith('susp:')), 'control: the third one pauses');
  const row = queue(s).find((r) => r.reason === 'abuse'); assert.ok(row); assert.match(row.text, /sampah/); assert.equal(row.paused, true);
});
test('R5-02: a harmless name and a harmless sentence are not grooming', async () => {
  const s = await setup(), a = await s.user('Aku Cantik'), b = await s.user('Budi');
  const p = await post(s, b, 'I changed my profile picture');
  assert.equal((await reply(s, a, p.id, 'foto profil kamu keren')).status, 200);
  await post(s, a, 'single ini bagus');
  assert.ok(!warned(s)); assert.equal(queue(s).length, 0);
  /* control: a number split between the two is refused, with no warning */
  const r = await s.call('/post', { ...a, name: 'wa 0812', text: '3456 7890' }); assert.equal(r.j.kind, 'contact'); assert.ok(!r.j.warning);
});
test('R5-24: two replies read together are held, never a warning', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), m = await mod(s), p = await post(s, b, 'new colours on my edit');
  assert.equal((await reply(s, a, p.id, 'kamu')).status, 200);
  const r = await reply(s, a, p.id, 'jelek sih warnanya');
  assert.equal(r.j.kind, 'held'); assert.ok(!warned(s));
  const row = queue(s)[0]; assert.equal(row.text, 'jelek sih warnanya'); assert.match(row.seen, /kamu/);
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: row.postId })).status, 200);
  assert.deepEqual((await s.call('/feed')).j.posts[0].replies.map((x) => x.text), ['kamu', 'jelek sih warnanya']);
  /* control: alone it is fine */
  const c = await s.user('Citra'); assert.equal((await reply(s, c, p.id, 'jelek sih warnanya')).status, 200);
});
test('R5-04: short numbers in replies of their own are not a phone number', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), p = await post(s, b, 'what score did you get');
  for (const n of ['1250', '1380', '1420', '1510']) assert.equal((await reply(s, a, p.id, n)).status, 200, n);
  /* controls: numbers that could be a phone */
  for (const parts of [['0812', '3456', '7890'], ['+62 812', '3456 7890'], ['912', '345', '678']]) {
    const c = await s.user('Citra' + parts[0].replace(/\D/g, '')), q = await post(s, b, 'another post about scores ' + parts[0].length);
    let last; for (const n of parts) last = await reply(s, c, q.id, n);
    assert.equal(last.j.kind, 'contact', parts.join(' / '));
  }
});

test('R5-05: two people with one name can both reply, and are told apart', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Budi'), p = await post(s, a, 'say hello');
  assert.equal((await reply(s, b, p.id, 'hello from me')).status, 200);
  assert.equal((await reply(s, c, p.id, 'and from me')).status, 200);
  assert.equal((await reply(s, c, p.id, 'I am not Ana', { name: 'An\u200ba' })).status, 200);
  await reply(s, a, p.id, 'hello both'); await reply(s, b, p.id, 'hi again');
  const t = (await s.call('/feed')).j.posts[0];
  assert.deepEqual(t.replies.map((r) => r.name), ['Budi', 'Budi (2)', 'Ana (2)', 'Ana', 'Budi']);
  assert.deepEqual(t.replies.map((r) => !!r.op), [false, false, false, true, false], 'the writer of the post is marked');
});
test('R5-03: an account barred for being under 13 can take its things down, and they are hidden', async () => {
  const s = await setup(), a = await s.user('Ana'), kid = await s.user('Kid'), p = await post(s, a, 'say hello'), q = await post(s, kid, 'my school is great');
  const rep = (await reply(s, kid, p.id, 'hello from me')).j.post.replies[0];
  s.map.set('minor:' + s.bare(kid.code), JSON.stringify({ age: 15, blocked: false, at: 1 }));
  assert.equal((await s.call('/account/age', { ...kid, age: 11 })).j.blocked, true);
  const f = (await s.call('/feed')).j.posts;
  assert.deepEqual(f.map((x) => x.name), ['Ana'], 'the post is hidden'); assert.ok(!f[0].replies, 'and the reply');
  assert.ok(!JSON.stringify((await s.call('/mod/hidden')).j).includes(s.bare(kid.code)), 'the public list says nothing about the account');
  assert.equal((await s.call('/post/reply/delete', { ...kid, id: p.id, reply: rep.id })).status, 200);
  assert.equal((await s.call('/post/delete', { ...kid, id: q.id })).status, 200);
  assert.ok(!s.map.get('feed:main').includes('my school'));
  /* controls: it still cannot post, and cannot take down somebody else's */
  assert.equal((await s.call('/post', { ...kid, text: 'hi' })).status, 403);
  await s.call('/post/delete', { ...kid, id: p.id }); assert.equal((await s.call('/feed')).j.posts.length, 1);
});
test('R5-03: an account barred before this rule existed is hidden the next time it is seen', async () => {
  const s = await setup(), kid = await s.user('Kid'); await post(s, kid, 'my school is great');
  s.map.set('minor:' + s.bare(kid.code), JSON.stringify({ age: 11, blocked: true, at: 1 }));
  await s.call('/post', { ...kid, text: 'hi' });
  assert.equal((await s.call('/feed')).j.posts.length, 0);
});
test('R5-21: the same post twice within a minute is one post', async () => {
  const s = await setup(), a = await s.user('Ana');
  const [x, y] = [await s.call('/post', { ...a, text: 'my new edit', tags: ['lofi'] }), await s.call('/post', { ...a, text: 'my new edit', tags: ['lofi'] })];
  assert.equal(x.status, 200); assert.equal(y.status, 200); assert.equal(y.j.posts.length, 1);
  /* controls: another text, another channel */
  await post(s, a, 'my other edit'); await post(s, a, 'my new edit', { channel: 'music' });
  assert.equal((await s.call('/feed')).j.posts.length, 3);
});
test('R5-25: kind short replies are not flooding; links and long ones still are', async () => {
  const s = await setup(), a = await s.user('Ana'), o = [];
  for (const n of ['Budi', 'Citra', 'Dewi', 'Eka']) o.push(await post(s, await s.user(n), 'a post by ' + n));
  for (const p of o) assert.equal((await reply(s, a, p.id, 'semangat ya!')).status, 200);
  const s2 = await setup(), b = await s2.user('Ana'), own = await post(s2, b, 'thanks for a hundred subscribers');
  for (let i = 0; i < 4; i++) assert.equal((await reply(s2, b, own.id, 'makasih')).status, 200);
  /* controls */
  const s3 = await setup(), c = await s3.user('Ana'), q = await post(s3, await s3.user('Budi'), 'one post'), q2 = await post(s3, await s3.user('Citra'), 'two post');
  await reply(s3, c, q.id, 'makasih'); await reply(s3, c, q.id, 'makasih');
  assert.equal((await reply(s3, c, q.id, 'makasih')).status, 429, 'three times to one person');
  const link = 'watch youtube.com/watch?v=abc'; for (const p of [q, q2]) await reply(s3, c, p.id, link);
  assert.equal((await reply(s3, c, q.id, link)).status, 429, 'a link everywhere');
});
test('R5-27: accepting clears the request on both sides', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), h = async (u) => (await s.call('/friends', u)).j.handle, ha = await h(a), hb = await h(b);
  await s.call('/friends/add', { ...a, friend: hb }); await s.call('/friends/add', { ...b, friend: ha });
  assert.equal((await s.call('/friends/accept', { ...a, friend: hb })).status, 200);
  for (const u of [a, b]) { const f = (await s.call('/friends', u)).j; assert.equal(f.friends.length, 1); assert.equal(f.requests.length, 0); }
});
test('R5-28: a save with no data is refused and nothing is lost', async () => {
  const s = await setup(), a = await s.user('Ana');
  assert.equal((await s.call('/save', { ...a, data: { nc_points: '5' } })).status, 200, 'control');
  for (const data of [undefined, null, 'text', [1], 7]) assert.equal((await s.call('/save', { ...a, data })).status, 400, JSON.stringify(data));
  assert.match(s.map.get('save:' + a.key), /nc_points/);
});
test('R5-26, R4AI-02: a harmless-looking meeting is held for a person with no warning; a clear one is a warning', async () => {
  const s = await setup(), a = await s.user('Ana');
  const r = await s.call('/post', { ...a, text: 'ketemuan yuk' }); assert.equal(r.j.kind, 'held'); assert.ok(!warned(s)); assert.equal(queue(s)[0].kind, 'held');
  await post(s, a, 'lets meet in minecraft tonight');
  assert.equal((await s.call('/post', { ...a, text: 'mau pulsa gratis? kirim foto' })).j.warning, 1, 'control');
});
