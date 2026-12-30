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

const lesson = { title: 'Cutting on the beat', blurb: 'Make cuts land with the music', desc: 'You will learn to mark beats.', cat: 'editing', level: 'starter', price: 0, coins: 0, content: 'Mark the beats first: 00 01 30 00 02 45 00 04 10 00 05 55. Then cut at 1920 x 1080, 60 fps, 12000 kbps. Move each clip to the nearest mark and listen again.' };
const teacher = async (s) => { const a = await s.user('Ana'); s.map.set('teach:' + s.bare(a.code), JSON.stringify({ ok: true, by: 'pin', age: 15, at: 1 })); s.map.set('certof:' + a.key, JSON.stringify({ serial: 'NC-ED-X', tier: 'basic', iso: '2026-01-01', name: 'Ana' })); return a; };
test('R4SOC-08: a lesson carries no way to be reached, and a harmless one is taken', async () => {
  const s = await setup(), a = await teacher(s), pub = (more) => s.call('/academy/publish', { ...a, ...lesson, ...more });
  for (const x of ['WA aku ya kalau bingung', 'line ku budi99', 'add line gue budi', 'ig ayu_cantik', 'my insta is ayucantik', 'dc ku rafi#1234', 'kita pindah ke wa yuk', 'lanjut di wa aja', 'minta wa dong', 'bagi nomer hp dong', 'nol delapan satu dua tiga empat lima enam tujuh', '08 12 34 56 78 90', 'budi at gmail dot com'])
    { assert.equal((await pub({ content: lesson.content + '\n' + x })).status, 400, 'body: ' + x); assert.equal((await pub({ desc: x })).status, 400, 'description: ' + x); }
  for (const x of ['cek youtube.com/watch?v=abc', 'buka novaclip.org', 'discord server is fun', 'whatsapp bass sound lucu', 'Set the line height to 120', 'cut at 1, 4, 9, 16, 25, 36, 49, 64, 81'])
    assert.equal((await pub({ content: lesson.content + '\n' + x })).status, 200, x);
});
test('R4SOC-10: a lesson keeps its lines and its signs', async () => {
  const s = await setup(), a = await teacher(s), steps = 'Langkah 1: buka editor dan pilih klip yang mau dipotong.\r\nLangkah 2: pilih klip.\n\n\n\n- satu\n- dua\nJika volume < 50 naikkan, jika > 80 turunkan lagi.';
  const id = (await s.call('/academy/publish', { ...a, ...lesson, content: steps })).j.id;
  assert.equal((await s.call('/academy/item', { ...a, id })).j.content, 'Langkah 1: buka editor dan pilih klip yang mau dipotong.\nLangkah 2: pilih klip.\n\n- satu\n- dua\nJika volume < 50 naikkan, jika > 80 turunkan lagi.');
});
test('R4SOC-12: a free first lesson that is taken down gives the free claim back', async () => {
  const s = await setup(), a = await teacher(s), b = await s.user('Budi'), m = await mod(s), id = (await s.call('/academy/publish', { ...a, ...lesson, coins: 5 })).j.id;
  assert.equal((await s.call('/academy/free', { ...b, id })).status, 200);
  await s.call('/report', { ...b, lesson: id, reason: 'bad' }); await s.call('/mod/act', { ...m, act: 'hide', postId: queue(s)[0].postId });
  assert.equal((await s.call('/academy/item', { ...b, id })).status, 410); assert.ok(!s.map.has('free:' + s.bare(b.code)));
  assert.equal((await s.call('/academy/mine', a)).j.listings[0].pulled, true, 'the teacher is told it was a moderator');
});
test('R4SOC-01, 05: a report is kept whole, and a friend request can be reported', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), p = await post(s, a, 'a post'), why = 'dia terus menerus menghina adik saya dan minta foto, tolong cepat';
  await s.call('/report', { ...b, postId: p.id, reason: why }); assert.equal(queue(s)[0].reason, why);
  await s.call('/report', { postId: p.id, reason: 'he also asks where I live' }); assert.match(queue(s)[0].reason, /where I live/);
  const ha = (await s.call('/friends', a)).j.handle, hb = (await s.call('/friends', b)).j.handle;
  assert.equal((await s.call('/report', { ...a, friend: hb, reason: 'x' })).status, 404, 'control: no request, nothing to report');
  await s.call('/friends/add', { ...b, friend: ha }); assert.equal((await s.call('/report', { ...a, friend: hb, reason: 'I do not know this person' })).status, 200);
  assert.equal(queue(s)[0].kind, 'request'); assert.equal((await s.call('/friends', a)).j.requests.length, 0);
  const seen = JSON.stringify((await s.call('/mod/queue', await mod(s))).j); assert.ok(!seen.includes(s.bare(b.code)));
});
test('R4SOC-06: capitals are not flooding', async () => {
  const s = await setup(), a = await s.user('Ana'); await post(s, a, 'MANTAP BANGET EDITANNYA');
  const w = await s.call('/post', { ...a, text: 'aaaaaaaaaaaaaaaaaaaa' }); assert.equal(w.status, 429, 'control'); assert.match(w.j.why, /one letter/);
});
test('R4SOC-32: one account has one place on a board', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), go = (u, name, score) => s.call('/scores', { ...u, name, game: 'aim', score });
  await go(a, 'Ana', 50); await go(a, 'ana', 60); await go(a, 'Ana Dua', 55); await go(b, 'Budi', 40);
  assert.deepEqual((await s.call('/scores?game=aim')).j.board.map((r) => [r.name, r.score]), [['ana', 60], ['Budi', 40]]);
});
test('R4SOC-34: a held message is not put in a group its writer has left', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } }), a = await s.user('Ana'), b = await s.user('Budi'), m = await mod(s);
  const id = (await s.call('/groups/create', { ...a, groupName: 'team edit' })).j.id; await s.call('/groups/join', { ...b, group: id });
  await s.call('/post', { ...b, text: 'weird one', room: 'g-' + id }); await s.call('/post', { ...b, text: 'weird two', room: 'g-' + id });
  const [two, one] = queue(s); assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: one.postId })).status, 200, 'control: still in it');
  await s.call('/groups/leave', { ...b, group: id }); assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: two.postId })).status, 400);
});
test('R5-29: a score is a number, and nothing else is a nought', async () => {
  const s = await setup(), a = await s.user('Ana'), go = (score) => s.call('/scores', { ...a, name: 'Ana', game: 'aim', score }).then((r) => r.status);
  for (const x of [null, '', false, [], undefined, '  ']) assert.equal(await go(x), 400, JSON.stringify(x));
  assert.equal(await go(0), 200, 'control: 0 is a score'); assert.equal(await go('12'), 200, 'control: written as text');
});
