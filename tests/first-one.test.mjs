/* One name, one gift, two people. node --test tests/first-one.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const both = (name, fn) => { for (const rows of [false, true]) test(name + (rows ? ' (ROWS)' : ' (KV alone)'), () => fn({ rows, slow: true })); };
both('SRV-03 one username asked for by five at once goes to one of them', async (o) => {
  const s = await setup(o), auth = (i) => String(i).repeat(64), n = s.map.size;
  const r = await Promise.all([1, 2, 3, 4, 5].map((i) => s.call('/account/register', { username: 'raffi', authKey: auth(i) })));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409, 409, 409]);
  const won = r.findIndex((x) => x.status === 200), l = await s.call('/account/login', { username: 'raffi', authKey: auth(won + 1) });
  assert.equal(l.status, 200); assert.equal(l.j.key, r[won].j.key);
  assert.equal([...s.map.keys()].filter((k) => k.startsWith('code:')).length, 1, 'no accounts are left behind');
  assert.equal((await s.call('/account/register', { username: 'raffi', authKey: auth(7) })).status, 409); assert.equal((await s.call('/account/register', { username: 'raffi2', authKey: auth(7) })).status, 200);
});
both('SRV-04 one gift opened by five at once pays once', async (o) => {
  const s = await setup(o), a = await s.user('Ana'), us = []; for (let i = 0; i < 5; i++) us.push(await s.user('Kid'));
  const id = (await s.call('/gift/new', { ...a, pts: 200 })).j.id;
  const r = await Promise.all(us.map((u, i) => s.call('/gift/take', { ...u, id, word: 'abcdefghijk' + i })));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409, 409, 409]);
  const won = r.findIndex((x) => x.status === 200); assert.equal((await s.call('/gift/take', { ...us[won], id, word: 'abcdefghijk' + won })).j.pts, 200, 'the answer got lost: the same again');
  assert.equal((await s.call('/gift/take', { ...us[won], id, word: 'zzzzzzzzzzzz' })).status, 409);
});
test('SRV-04 from two places within a minute (ROWS)', async () => {
  const s = await setup({ rows: true }), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), there = s.faraway(), id = (await s.call('/gift/new', { ...a, pts: 200 })).j.id;
  await there.DB.get('gift:' + id); assert.equal((await s.call('/gift/take', { ...b, id })).status, 200); assert.equal((await s.call('/gift/take', { ...c, id }, { env: there })).status, 409);
});
