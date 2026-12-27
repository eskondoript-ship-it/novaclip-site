/* SOCIALS: A POST KEEPS ITS CHANNEL.
   The Share box on socials.html sent a channel and tags and the server kept neither, so
   every post came back in the Hangout Lounge and the other six channels stayed empty.
   Each test here has a control: something ordinary that goes through, so a refusal is
   known to be about the thing refused.
   node --test tests/socials-replies.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const feed = async (s, who, room = 'main') => (await s.call('/feed', { ...(who || {}), room })).j.posts;
const post = async (s, who, text, more = {}) => { const r = await s.call('/post', { ...who, text, ...more }); assert.equal(r.status, 200, 'the post itself: ' + JSON.stringify(r.j)); return r.j.posts[0]; };
const stored = (s, room = 'main') => JSON.parse(s.map.get('feed:' + room) || '[]');
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };

test('a post keeps the channel it was written to, and its tags', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'my first beat, made on a phone', { channel: 'music', tags: ['#FirstBeat', 'lofi', 'lofi', ''] });
  assert.equal(p.channel, 'music'); assert.deepEqual(p.tags, ['firstbeat', 'lofi']);
  /* somebody else reads the same, with or without signing in */
  for (const seen of [(await feed(s, b))[0], (await s.call('/feed')).j.posts[0]]) { assert.equal(seen.channel, 'music'); assert.deepEqual(seen.tags, ['firstbeat', 'lofi']); }
  /* every channel the page offers, and nothing else */
  for (const ch of ['creative', 'study', 'tech', 'music', 'advice', 'wellness', 'general'])
    assert.equal((await post(s, b, 'something for the ' + ch + ' channel', { channel: ch })).channel, ch, ch);
  for (const ch of ['secret', 'all', '<b>', 7, null, ['music']])
    assert.equal((await post(s, a, 'a post sent to a channel called ' + JSON.stringify(ch), { channel: ch })).channel, 'general', JSON.stringify(ch));
  /* control: no channel at all, the way community.html posts, is the lounge */
  const plain = await post(s, a, 'posted with no channel'); assert.equal(plain.channel, 'general'); assert.ok(!plain.tags || !plain.tags.length);
});

test('tags are counted, cut short and cleaned', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'lots of tags on this one', { tags: ['one', 'two', 'three', 'four', 'five', 'six', 'seven'] });
  assert.deepEqual(p.tags, ['one', 'two', 'three', 'four', 'five']);
  const q = await post(s, a, 'a very long tag and an odd one', { tags: ['a'.repeat(60), '<img src=x>', 'editing tips'] });
  assert.ok(q.tags.every((t) => t.length <= 20 && /^[\p{L}\p{N}_]+$/u.test(t)), JSON.stringify(q.tags));
  /* not a list at all */
  assert.ok(!(await post(s, a, 'tags that are not a list', { tags: 'editing' })).tags);
});

test('a tag is shown to other people, so it is checked like the post is', async () => {
  const s = await setup(), a = await s.user('Ana');
  const text = 'here is the edit I made last night';
  /* control: the same words with ordinary tags are posted */
  assert.deepEqual((await post(s, a, text, { tags: ['editing', 'night'] })).tags, ['editing', 'night']);
  const before = stored(s).length;
  const swear = await s.call('/post', { ...a, text: text + ' again', tags: ['editing', 'bangsat'] });
  assert.equal(swear.j.error, 'not_sent'); assert.equal(swear.j.kind, 'swear'); assert.ok(swear.j.why);
  /* a phone number in pieces: no one tag is one, the row of them is */
  const phone = await s.call('/post', { ...a, text: text + ' part two', tags: ['0812', '3456', '7890'] });
  assert.equal(phone.j.error, 'not_sent'); assert.equal(phone.j.kind, 'contact');
  /* started in the post and finished in a tag */
  const split = await s.call('/post', { ...a, text: 'the rest of my clips, add me on', tags: ['discord'] });
  assert.equal(split.j.error, 'not_sent'); assert.equal(split.j.kind, 'contact');
  /* meant to hurt: counted as a warning, the same as in a post */
  const hurt = await s.call('/post', { ...a, text: text + ' part three', tags: ['kys'] });
  assert.equal(hurt.j.error, 'not_sent'); assert.equal(hurt.j.warning, 1);
  assert.equal(stored(s).length, before, 'none of them was stored');
});

test('a post that is too long is refused whole, not cut', async () => {
  const s = await setup(), a = await s.user('Ana');
  const words = (n) => { let t = ''; for (let i = 0; t.length < n; i++) t += 'kata' + i + ' '; return t.slice(0, n - 1) + 'z'; };
  const fits = await post(s, a, words(600));
  assert.equal(fits.text.length, 600, 'control: the longest post there is arrives whole');
  const no = await s.call('/post', { ...a, text: words(601) });
  assert.equal(no.status, 400); assert.equal(no.j.error, 'too_long'); assert.equal(no.j.max, 600); assert.ok(no.j.why);
  assert.equal(stored(s).length, 1);
});

test('a post the model holds back keeps its channel and tags when a moderator lets it through', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } });
  const a = await s.user('Ana'), m = await mod(s);
  assert.equal((await post(s, a, 'a calm post about colour', { channel: 'creative' })).channel, 'creative');          /* control */
  assert.equal((await s.call('/post', { ...a, text: 'a weird post for the study channel', channel: 'study', tags: ['exam'] })).j.kind, 'held');
  const row = (await s.call('/mod/queue', m)).j.queue.find((x) => x.kind === 'held' && x.state === 'open');
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: row.postId })).status, 200);
  const held = (await s.call('/feed')).j.posts.find((x) => /study channel/.test(x.text));
  assert.equal(held.channel, 'study'); assert.deepEqual(held.tags, ['exam']);
});

test('a room is kept small enough to read on a free plan, by letting the oldest posts go first', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  /* What is stored is longer than what was typed: a line break is two characters there and
     an odd one is six. 120 posts of 600 of those would be over 400,000. */
  const odd = ('ka\u0001\u0002').repeat(150).slice(0, 598) + 'z';
  for (let i = 0; i < 4; i++) await post(s, i % 2 ? a : b, odd + i);
  assert.equal(stored(s).length, 4, 'control: nothing goes while there is room');
  const one = JSON.stringify(stored(s)[0]).length; assert.ok(one > 1400, 'control: one of them is ' + one);
  const old = []; for (let i = 0; i < 119; i++) old.push({ ...stored(s)[0], id: 'old' + String(i).padStart(7, '0'), at: 1000 - i });
  s.map.set('feed:main', JSON.stringify(old));
  assert.ok(s.map.get('feed:main').length > 150000, 'control: 119 of them are already too many: ' + s.map.get('feed:main').length);
  const fresh = await post(s, a, 'a new post in a crowded room');
  assert.ok(s.map.get('feed:main').length <= 150000, 'after a post: ' + s.map.get('feed:main').length);
  assert.equal(stored(s)[0].id, fresh.id); assert.equal(stored(s)[1].id, old[0].id, 'the newest stay');
  assert.ok(stored(s).length > 40 && stored(s).length < 120, 'and it is not the only one left: ' + stored(s).length);
});

test('community.html goes on working: it sends a room and the words, and reads what it always read', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const out = await s.call('/post', { code: a.code, key: a.key, name: 'Ana', room: 'main', text: 'hello from the old page' });
  assert.equal(out.status, 200); assert.ok(Array.isArray(out.j.posts));
  const p = out.j.posts[0];
  for (const k of ['id', 'name', 'face', 'text', 'at']) assert.ok(p[k], k);
  assert.equal(p.mine, true); assert.equal(p.text, 'hello from the old page');
  const theirs = (await s.call('/feed', { code: b.code, key: b.key, room: 'main' })).j.posts;
  assert.equal(theirs.length, 1); assert.ok(!theirs[0].mine);
  assert.equal((await s.call('/feed?room=main')).j.posts.length, 1);
  assert.equal((await s.call('/report', { code: b.code, key: b.key, postId: p.id, room: 'main', reason: 'testing' })).status, 200);
  assert.equal((await s.call('/post/delete', { code: b.code, key: b.key, room: 'main', id: p.id })).j.posts.length, 1, 'not by somebody else');
  assert.equal((await s.call('/post/delete', { code: a.code, key: a.key, room: 'main', id: p.id })).j.posts.length, 0);
});
