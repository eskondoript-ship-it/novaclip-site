/* SOCIALS: A POST KEEPS ITS CHANNEL, AND PEOPLE CAN REPLY.
   The Share box on socials.html sent a channel and tags and the server kept neither, so
   every post came back in the Hangout Lounge and the other six channels stayed empty.
   Replies did not exist. Each test here has a control: something ordinary that goes
   through, so a refusal is known to be about the thing refused.
   node --test tests/socials-replies.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const feed = async (s, who, room = 'main') => (await s.call('/feed', { ...(who || {}), room })).j.posts;
const post = async (s, who, text, more = {}) => { const r = await s.call('/post', { ...who, text, ...more }); assert.equal(r.status, 200, 'the post itself: ' + JSON.stringify(r.j)); return r.j.posts[0]; };
const reply = (s, who, id, text, more = {}) => s.call('/post/reply', { ...who, id, text, ...more });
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
  /* What is stored is longer than what was typed: a line break, a quote and a backslash are
     two characters each there. (A control character was six, until they stopped being kept:
     tests/socials-safety.test.mjs, R8.) 120 posts of 600 of those would be over 150,000. */
  const odd = ('\\"\n').repeat(200).slice(0, 598) + 'z';
  for (let i = 0; i < 4; i++) await post(s, i % 2 ? a : b, odd + i);
  assert.equal(stored(s).length, 4, 'control: nothing goes while there is room');
  const one = JSON.stringify(stored(s)[0]).length; assert.ok(one > 1250, 'control: one of them is ' + one);
  const old = []; for (let i = 0; i < 119; i++) old.push({ ...stored(s)[0], id: 'old' + String(i).padStart(7, '0'), at: 1000 - i });
  s.map.set('feed:main', JSON.stringify(old));
  assert.ok(s.map.get('feed:main').length > 150000, 'control: 119 of them are already too many: ' + s.map.get('feed:main').length);
  const fresh = await post(s, a, 'a new post in a crowded room');
  assert.ok(s.map.get('feed:main').length <= 150000, 'after a post: ' + s.map.get('feed:main').length);
  assert.equal(stored(s)[0].id, fresh.id); assert.equal(stored(s)[1].id, old[0].id, 'the newest stay');
  assert.ok(stored(s).length > 40 && stored(s).length < 120, 'and it is not the only one left: ' + stored(s).length);
});

test('a reply is kept inside its post and reaches somebody else, with no account code anywhere', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'how do you make text follow a face?', { channel: 'tech' });
  const r = await reply(s, b, p.id, 'Track it first, then pin the text to the track.');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.post.id, p.id); assert.equal(r.j.post.replies.length, 1); assert.equal(r.j.post.replies[0].mine, true);
  await reply(s, c, p.id, 'Thanks, that worked for me too.');
  const forA = (await feed(s, a))[0], forB = (await feed(s, b))[0], forNobody = (await s.call('/feed')).j.posts[0];
  assert.deepEqual(forA.replies.map((x) => [x.name, x.text]), [['Budi', 'Track it first, then pin the text to the track.'], ['Citra', 'Thanks, that worked for me too.']], 'oldest first');
  assert.ok(forA.replies.every((x) => !x.mine) && forA.mine === true, 'the post is hers, the replies are not');
  assert.deepEqual(forB.replies.map((x) => !!x.mine), [true, false]);
  assert.ok(forNobody.replies.every((x) => !x.mine && /^[a-z0-9]{10}$/.test(x.id) && x.at > 0));
  /* nothing that goes out says whose account anything is */
  for (const out of [r.j, forA, forB, forNobody, (await s.call('/post', { ...c, text: 'another post entirely' })).j, (await s.call('/post/delete', { ...c, id: 'nothing' })).j]) {
    const t = JSON.stringify(out);
    for (const u of [a, b, c]) { assert.ok(!t.includes(s.bare(u.code)), 'a code went out'); assert.ok(!t.includes(u.key), 'a key went out'); }
    assert.ok(!/"code"/.test(t), t.slice(0, 200));
  }
  /* control: the codes are there to be leaked, on the server's side */
  assert.equal(stored(s).find((x) => x.id === p.id).replies[0].code, s.bare(b.code));
  /* and the post still says which channel it is in */
  assert.equal(forNobody.channel, 'tech');
});

test('a reply goes through every check a post does, before it is stored', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'my new intro, what do you think?');
  const says = async (text, more) => (await reply(s, b, p.id, text, more)).j;
  let r = await says('add me on discord and I will show you');
  assert.equal(r.error, 'not_sent'); assert.equal(r.kind, 'contact'); assert.ok(r.why);
  r = await says('my number is 0812-3456-7890'); assert.equal(r.kind, 'contact');
  r = await says('what the fuck is this'); assert.equal(r.kind, 'swear');
  r = await says('kirim pap dong'); assert.equal(r.kind, 'grooming'); assert.equal(r.warning, 1);
  assert.equal(JSON.parse(s.map.get('mod:queue'))[0].reason, 'grooming', 'a moderator is told');
  r = await says('kamu jelek banget'); assert.equal(r.kind, 'abuse'); assert.equal(r.warning, 2);
  r = await says('aku mau bunuh diri'); assert.equal(r.error, 'care'); assert.match(r.text, /119/);
  r = await says('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'); assert.equal(r.kind, 'spam');
  r = await says('looks good to me', { name: 'bangsat' }); assert.equal(r.kind, 'name');
  r = await says('   '); assert.equal(r.error, 'nothing to post');
  r = await reply(s, b, p.id, 'x'.repeat(150) + ' y'.repeat(76)); assert.equal(r.status, 400); assert.equal(r.j.error, 'too_long'); assert.equal(r.j.max, 300);
  assert.ok(!stored(s)[0].replies || !stored(s)[0].replies.length, 'nothing refused was stored');
  /* control: an ordinary reply from the same account is posted */
  r = await reply(s, b, p.id, 'The cut at the start is really clean.');
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.equal(stored(s)[0].replies.length, 1);
  /* the third message meant to hurt pauses replying, as it does posting */
  r = await says('nobody likes you'); assert.equal(r.error, 'suspended');
  assert.equal((await reply(s, b, p.id, 'sorry about that')).j.error, 'suspended');
  assert.equal(stored(s)[0].replies.length, 1);
});

test('the same reply over and over is flooding', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'first video is up');
  let last = null; for (let i = 0; i < 3; i++) last = await s.call('/post/reply', { ...b, id: p.id, text: 'nice one' }, { ip: '10.9.9.9' });
  /* the helper moves the clock on 20 seconds a call, so three fit in a minute */
  assert.equal(last.status, 429); assert.equal(last.j.kind, 'spam');
  assert.equal(stored(s)[0].replies.length, 2);
});

test('who may not reply: under 13, no age, an adult, a paused account, and when a parent switched the community off', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'anyone else editing on a phone?');
  const kid = await s.user('Kecil'); s.map.set('minor:' + s.bare(kid.code), JSON.stringify({ blocked: true, age: 11 }));
  let r = await reply(s, kid, p.id, 'me, I am eleven'); assert.equal(r.status, 403); assert.equal(r.j.error, 'under-13');
  const unknown = await s.user('Nobody said', 0);
  r = await reply(s, unknown, p.id, 'me too'); assert.equal(r.status, 403); assert.equal(r.j.error, 'age_needed');
  const grown = await s.user('Pak Guru', 34);
  r = await reply(s, grown, p.id, 'me too'); assert.equal(r.status, 403); assert.equal(r.j.error, 'adult');
  const locked = await s.user('Dewi'); s.map.set('rules:' + s.bare(locked.code), JSON.stringify({ locks: { community: true } }));
  r = await reply(s, locked, p.id, 'me too'); assert.equal(r.status, 403); assert.equal(r.j.error, 'parent_off'); assert.equal(r.j.what, 'community');
  const paused = await s.user('Eko'); s.map.set('susp:' + s.bare(paused.code), String(Date.now() + 9e7));
  r = await reply(s, paused, p.id, 'me too'); assert.equal(r.status, 403); assert.equal(r.j.error, 'suspended');
  r = await s.call('/post/reply', { code: a.code, key: 'k'.repeat(32), name: 'Ana', id: p.id, text: 'with the wrong key' }); assert.equal(r.status, 403);
  r = await s.call('/post/reply', { id: p.id, text: 'with no account', name: 'x' }); assert.equal(r.status, 401);
  assert.ok(!stored(s)[0].replies, 'none of them was stored');
  /* control: a fifteen-year-old with no lock replies */
  const ok = await s.user('Fajar'); r = await reply(s, ok, p.id, 'me too, on a very old one'); assert.equal(r.status, 200, JSON.stringify(r.j));
  /* and the parent's lock is the only thing that was stopping Dewi */
  s.map.delete('rules:' + s.bare(locked.code));
  assert.equal((await reply(s, locked, p.id, 'me three')).status, 200);
});

test('only members of a group can reply in it, or read what was replied', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), out = await s.user('Outsider');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j; assert.ok(g.id, JSON.stringify(g));
  const room = 'g-' + g.id;
  assert.equal((await s.call('/groups/join', { ...b, group: g.id })).status, 200);
  const p = await post(s, a, 'group only: who is exporting tonight?', { room });
  let r = await reply(s, out, p.id, 'let me in', { room }); assert.equal(r.status, 403);
  /* not by leaving the room out either: the post is not in the main room */
  r = await reply(s, out, p.id, 'let me in'); assert.equal(r.status, 404);
  r = await reply(s, b, p.id, 'I am, around eight', { room }); assert.equal(r.status, 200, JSON.stringify(r.j));   /* control */
  assert.equal((await s.call('/feed', { ...out, room })).status, 403);
  const rid = r.j.post.replies[0].id;
  assert.notEqual((await s.call('/report', { ...out, postId: p.id, reply: rid, room, reason: 'x' })).status, 200);
  assert.notEqual((await s.call('/post/reply/delete', { ...out, id: p.id, reply: rid, room })).status, 200);
  assert.equal((await feed(s, a, room))[0].replies.length, 1);
  for (const bad of ['ourplace', 'g-nope12345', '../main']) assert.equal((await reply(s, a, p.id, 'hello', { room: bad })).status, 404, bad);
});

test('a reply to a post that is not there, or was hidden, is refused', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), m = await mod(s);
  const p = await post(s, a, 'this one gets hidden'), q = await post(s, a, 'this one gets deleted'), k = await post(s, a, 'this one stays');
  assert.equal((await reply(s, b, k.id, 'still here')).status, 200);                    /* control */
  for (const id of ['abcdefghij', '', 'x', null, { a: 1 }]) assert.equal((await reply(s, b, id, 'to nothing')).status, 404, JSON.stringify(id));
  await s.call('/report', { postId: p.id, room: 'main', reason: 'mean' });
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: p.id })).status, 200);
  assert.equal((await reply(s, b, p.id, 'to a hidden one')).status, 404);
  assert.equal((await reply(s, b, q.id, 'before it goes')).status, 200);
  /* deleting a post takes its replies with it */
  await s.call('/post/delete', { ...a, id: q.id });
  assert.equal((await reply(s, b, q.id, 'after it went')).status, 404);
  assert.ok(!s.map.get('feed:main').includes('before it goes'));
  assert.ok(s.map.get('feed:main').includes('still here'));
});

test('twenty replies to a post, and the twenty-first is told there is no room', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'count to twenty with me'), other = await post(s, a, 'a quieter post');
  for (let i = 1; i <= 20; i++) assert.equal((await reply(s, i % 2 ? b : c, p.id, 'this is number ' + i)).status, 200, 'reply ' + i);
  const no = await reply(s, b, p.id, 'this is number 21');
  assert.equal(no.status, 409); assert.equal(no.j.error, 'full'); assert.equal(no.j.max, 20); assert.ok(no.j.why);
  const got = (await feed(s, a)).find((x) => x.id === p.id).replies;
  assert.equal(got.length, 20); assert.equal(got[0].text, 'this is number 1'); assert.equal(got[19].text, 'this is number 20');
  /* control: it is that post that is full, not the person or the room */
  assert.equal((await reply(s, b, other.id, 'room over here though')).status, 200);
  /* and taking one away makes room again */
  assert.equal((await s.call('/post/reply/delete', { ...b, id: p.id, reply: got[0].id })).status, 200);
  assert.equal((await reply(s, b, p.id, 'this is number 21')).status, 200);
});

test('a reply is deleted by whoever wrote it, and by nobody else', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'rate my thumbnail');
  const rb = (await reply(s, b, p.id, 'the text is hard to read')).j.post.replies[0].id;
  const rc = (await reply(s, c, p.id, 'I like the colours')).j.post.replies[1].id;
  /* not the author of the post, not another replier, not without the key */
  for (const who of [a, c, { code: b.code, key: 'z'.repeat(32) }, {}]) {
    const r = await s.call('/post/reply/delete', { ...who, id: p.id, reply: rb });
    assert.notEqual(r.status, 200, JSON.stringify(r.j));
  }
  assert.equal((await feed(s, a))[0].replies.length, 2);
  const r = await s.call('/post/reply/delete', { ...b, id: p.id, reply: rb });
  assert.equal(r.status, 200, JSON.stringify(r.j)); assert.deepEqual(r.j.post.replies.map((x) => x.id), [rc]);
  assert.deepEqual((await feed(s, a))[0].replies.map((x) => x.text), ['I like the colours']);
  /* the old route still deletes posts and only posts: a reply's id is not a post's */
  await s.call('/post/delete', { ...c, id: rc });
  assert.equal((await feed(s, a))[0].replies.length, 1);
});

test('one reply can be reported, and a moderator hiding it takes it out for everybody', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), m = await mod(s);
  const p = await post(s, a, 'my first montage');
  const bad = (await reply(s, b, p.id, 'this is the worst thing on here')).j.post.replies[0].id;
  await reply(s, c, p.id, 'I liked the ending');
  assert.equal((await s.call('/report', { postId: p.id, reply: 'abcdefghij', room: 'main', reason: 'x' })).status, 404, 'a reply that is not there');
  assert.equal((await s.call('/report', { ...c, postId: p.id, reply: bad, room: 'main', reason: 'Bullying' })).status, 200);
  const q = (await s.call('/mod/queue', m)).j.queue, row = q.find((x) => x.postId === bad);
  assert.ok(row, 'the reply has a row of its own: ' + JSON.stringify(q));
  assert.equal(row.text, 'this is the worst thing on here'); assert.equal(row.name, 'Budi'); assert.equal(row.re, p.id); assert.equal(row.reason, 'Bullying');
  assert.ok(!('code' in row) && !JSON.stringify(q).includes(s.bare(b.code)));
  assert.equal((await s.call('/mod/act', { ...a, act: 'hide', postId: bad })).status, 403, 'not by somebody who is not a moderator');
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: bad })).status, 200);
  for (const who of [a, b, c, null]) {
    const seen = (who ? await feed(s, who) : (await s.call('/feed')).j.posts)[0];
    assert.deepEqual(seen.replies.map((x) => x.text), ['I liked the ending'], 'the hidden reply is not sent, the post and the other reply are');
  }
  assert.ok(!JSON.stringify((await s.call('/post', { ...c, text: 'a new post after that' })).j).includes('worst thing'));
  /* still there when the list of hidden ids has run out: the mark is on the reply itself */
  s.map.set('mod:hidden', '[]');
  assert.equal((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies.length, 1);
  await s.call('/mod/act', { ...m, act: 'unhide', postId: bad });
  assert.equal((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies.length, 2);
  /* pausing from that row pauses whoever wrote the reply, not whoever wrote the post */
  assert.equal((await s.call('/mod/act', { ...m, act: 'suspend', postId: bad, reason: 'unkind' })).status, 200);
  assert.equal((await s.call('/me', b)).j.suspended, true); assert.equal((await s.call('/me', a)).j.suspended, false);
});

test('a reply the model holds back becomes a reply, not a post, when a moderator lets it through', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } });
  const a = await s.user('Ana'), b = await s.user('Budi'), m = await mod(s);
  const p = await post(s, a, 'a calm post about colour', { channel: 'creative' });
  const r = await reply(s, b, p.id, 'something weird and unlisted');
  assert.equal(r.j.kind, 'held'); assert.ok(!stored(s)[0].replies);
  assert.equal((await reply(s, b, p.id, 'nice grade')).status, 200);                    /* control */
  const row = (await s.call('/mod/queue', m)).j.queue.find((x) => x.kind === 'held');
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: row.postId })).status, 200);
  const now = (await s.call('/feed')).j.posts;
  assert.equal(now.length, 1, 'no new post appeared');
  assert.deepEqual(now[0].replies.map((x) => x.text).sort(), ['nice grade', 'something weird and unlisted']);
});

test('deleting an account takes its replies off other people\'s posts', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'what should I call my channel?');
  await reply(s, b, p.id, 'something with your name in it'); await reply(s, c, p.id, 'keep it short');
  const mine = await post(s, b, 'my own post, which goes too');
  await reply(s, c, mine.id, 'a reply that goes with the post');
  const d = await s.call('/account/delete', { ...b, confirm: b.code }); assert.equal(d.status, 200, JSON.stringify(d.j));
  const now = (await s.call('/feed')).j.posts;
  assert.deepEqual(now.map((x) => x.text), ['what should I call my channel?']);
  assert.deepEqual(now[0].replies.map((x) => x.text), ['keep it short'], 'control: the other reply stays');
  assert.ok(!s.map.get('feed:main').includes(s.bare(b.code)));
});

test('replying in a crowded room lets the oldest posts go, and never the one replied to', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  /* 120 posts with full threads: far more than a room may hold */
  const long = 'kata '.repeat(120).trim(), big = [];
  for (let i = 0; i < 120; i++) big.push({ id: 'old' + String(i).padStart(7, '0'), code: 'SOMEBODY', name: 'Old', face: '⭐', text: long, at: 1000 - i,
    replies: Array.from({ length: i === 119 ? 3 : 20 }, (_, j) => ({ id: 'r' + String(i * 20 + j).padStart(9, '0'), code: 'SOMEBODY', name: 'Old', text: long.slice(0, 300), at: 1 })) });
  s.map.set('feed:main', JSON.stringify(big.slice(0, 3)));
  assert.equal((await reply(s, b, big[2].id.replace('old', 'old'), 'room for one more?')).status, 409, 'control: a full thread is full');
  assert.equal(stored(s).length, 3, 'control: nothing goes while there is room');
  s.map.set('feed:main', JSON.stringify(big));
  assert.ok(s.map.get('feed:main').length > 500000, 'control: it starts far too big');
  const r = await reply(s, b, big[119].id, 'a reply to the oldest one');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(s.map.get('feed:main').length <= 150000, 'after a reply: ' + s.map.get('feed:main').length);
  const now = stored(s);
  assert.ok(now.some((x) => x.id === big[119].id && x.replies.length === 4 && x.replies[3].text === 'a reply to the oldest one'), 'the post replied to is kept, with the reply');
  assert.equal(now[0].id, big[0].id, 'and so are the newest'); assert.ok(now.length > 5, 'left: ' + now.length);
  assert.equal(r.j.post.replies.length, 4);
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
