/* What a moderator decides, and who hears of it. node --test tests/mod-decides.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const both = (name, fn) => { for (const rows of [false, true]) test(name + (rows ? ' (ROWS)' : ' (KV alone)'), () => fn({ rows })); };
const start = async (o) => { const s = await setup(o), m = await s.user('Mod'), a = await s.user('Ana'), b = await s.user('Budi'); s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const act = (act, postId, more) => s.call('/mod/act', { ...m, act, postId, ...more }), queue = async () => (await s.call('/mod/queue', m)).j.queue, news = async (u) => (await s.call('/me', u)).j.news.map((x) => x.kind);
  return { s, m, a, b, act, queue, news }; };
const HELD = 'ketemuan yuk';
both('GROUP-18 the writer and the reporter hear what was decided, and nothing about each other', async (o) => {
  const { s, a, b, act, news } = await start(o), id = (await s.call('/post', { ...a, text: 'hello there everybody' })).j.posts[0].id;
  await s.call('/report', { ...b, postId: id, reason: 'he is Raka from my class' }); assert.deepEqual([await news(a), await news(b)], [[], []]);
  await act('hide', id); assert.deepEqual([await news(a), await news(b)], [['hidden'], ['thanks']]);
  const all = JSON.stringify([(await s.call('/me', a)).j, (await s.call('/me', b)).j]); assert.ok(!all.includes('Raka') && !/Mod|Budi/.test(all) && !JSON.stringify((await s.call('/me', b)).j).includes('hello there'));
  await act('unhide', id); assert.deepEqual([await news(a), await news(b)], [['shown', 'hidden'], ['thanks']], 'thanked once');
  assert.deepEqual(await news(await s.user('Citra')), []);
});
both('GROUP-18 a held message: posted, or not', async (o) => {
  const { s, a, act, queue, news } = await start(o);
  for (const [how, kind] of [['dismiss', 'not_posted'], ['post', 'posted']]) { const r = await s.call('/post', { ...a, text: HELD }); assert.equal(r.j.kind, 'held', JSON.stringify(r.j)); assert.equal((await act(how, (await queue()).find((x) => x.state === 'open').postId)).status, 200); assert.equal((await news(a))[0], kind); }
});
both('GROUP-18, SRV-13 an appeal is answered, and the next pause can be appealed too', async (o) => {
  const { s, a, act, queue, news } = await start(o), id = (await s.call('/post', { ...a, text: 'hello there everybody' })).j.posts[0].id, me = async () => (await s.call('/me', a)).j, open = async () => (await queue()).filter((x) => x.kind === 'appeal' && x.state === 'open');
  await act('suspend', id); assert.equal((await s.call('/appeal', { ...a, text: 'I did nothing wrong' })).status, 200); assert.equal((await me()).appealed, true); assert.equal((await me()).answer, undefined);
  await act('dismiss', (await open())[0].postId); assert.equal((await me()).answer, 'no'); assert.equal((await news(a))[0], 'appeal_no'); assert.equal((await s.call('/appeal', { ...a, text: 'please look again' })).j.already, true);
  assert.equal((await act('lift', (await queue()).find((x) => x.kind === 'appeal').postId)).status, 200); assert.equal((await me()).suspended, false); assert.equal((await news(a))[0], 'lifted');
  await new Promise((k) => setTimeout(k, 5)); await act('suspend', id); assert.equal((await me()).appealed, false);
  assert.equal((await s.call('/appeal', { ...a, text: 'and this time too' })).j.already, undefined); assert.equal((await open()).length, 1);
  s.map.set('appeal:' + s.bare(a.code), '1'); assert.equal((await me()).appealed, true, 'one from before the end was kept with it');
});
both('GROUP-12 pausing somebody can take the message down too, and the pause can be lifted', async (o) => {
  const { s, a, b, act, queue } = await start(o), post = async (t) => (await s.call('/post', { ...a, text: t })).j.posts[0].id, feed = async () => (await s.call('/feed', b)).j.posts.map((p) => p.text);
  const one = await post('the first one'); await s.call('/report', { ...b, postId: one, reason: 'x' });
  await act('suspend', one); assert.deepEqual(await feed(), ['the first one'], 'an older page does not ask'); assert.equal((await queue())[0].state, 'actioned');
  await act('lift', one); assert.equal((await s.call('/post', { ...a, text: 'the second one' })).status, 200);
  await act('suspend', one, { hide: true }); assert.deepEqual(await feed(), ['the second one']);
  await act('lift', undefined, { friend: (await s.call('/account/handle', a)).j.handle }); assert.equal((await s.call('/post', { ...a, text: 'the third one' })).status, 200);
});
both('GROUP-20 a held message is not posted for somebody who may not post any more', async (o) => {
  const { s, a, b, act, queue } = await start(o), code = s.bare(a.code), top = (await s.call('/post', { ...b, text: 'who wants to edit' })).j.posts[0].id;
  assert.equal((await s.call('/post', { ...a, text: HELD })).j.kind, 'held'); assert.equal((await s.call('/post/reply', { ...a, id: top, text: HELD })).j.kind, 'held');
  const rows = (await queue()).filter((r) => r.state === 'open'), was = s.map.get('minor:' + code); assert.equal(rows.length, 2);
  for (const [k, v] of [['rules:' + code, '{"locks":{"community":true}}'], ['susp:' + code, String(Date.now() + 1e7)], ['minor:' + code, '{"age":25}'], ['minor:' + code, '{"age":11,"blocked":true}']]) {
    s.map.set(k, v); for (const r of rows) { const x = await act('post', r.postId); assert.equal(x.status, 409, k); assert.ok(x.j.error.length > 20); } if (k.startsWith('minor')) s.map.set(k, was); else s.map.delete(k);
  }
  assert.equal((await queue()).filter((r) => r.state === 'open').length, 2, 'still waiting');
  for (const r of rows) assert.equal((await act('post', r.postId)).status, 200); const f = (await s.call('/feed', b)).j.posts; assert.equal(f.length, 2); assert.equal(f.find((p) => p.id === top).replies.length, 1);
});
