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
