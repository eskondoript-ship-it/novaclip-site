/* Accounts, v299 review (R4ACC). Each has a control.  node --test tests/v300-accounts.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const K = (c) => c.repeat(32);
test('R4ACC-04: somebody else\'s code does not use up their day', async () => {
  const s = await setup(), a = await s.user('Ana');
  for (let i = 0; i < 130; i++) await s.call('/account/age', { code: a.code, key: K('x'), age: 14 + i % 2 });
  assert.equal((await s.call('/post', { ...a, text: 'still here' })).status, 200);
});
test('R4ACC-05: a search for a code is for a key with a save, by the one who started it, and not without end', async () => {
  const s = await setup(), a = await s.user('Ana');
  assert.notEqual((await s.call('/account/code', { key: K('q'), cursor: 'c:800' })).status, 200, 'a key that never existed');
  assert.ok(![...s.map.keys()].includes('k2c:' + K('q')));
  assert.equal((await s.call('/account/code', { key: a.key, cursor: 'made up' })).status, 400, 'a cursor nobody gave');
  let n = 0; for (let i = 0; i < 30; i++) if ((await s.call('/account/code', { key: a.key }, { ip: '10.6.0.1' })).status === 200) n++; assert.ok(n >= 5 && n <= 12, 'answered ' + n);
});
test('R4ACC-06: the same key change again never empties the save', async () => {
  const s = await setup(), a = await s.user('Ana'), next = K('n'), bare = s.bare(a.code);
  await s.call('/save', { ...a, data: { nc_points: '900' } });
  assert.equal((await s.call('/account/rotate', { ...a, next })).status, 200);
  assert.match(s.map.get('save:' + next), /900/, 'control');
  s.map.set('code:' + bare, a.key);                       /* what another place still reads for a minute */
  await s.call('/account/rotate', { ...a, next });
  assert.match(s.map.get('save:' + next), /900/);
});
test('R4ACC-07: a name on a friend request is held to the rules of a name on a post', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), hb = (await s.call('/friends', b)).j.handle, ha = (await s.call('/friends', a)).j.handle;
  for (const name of ['ig rafi.edits99', 'kirim foto kamu', 'kamu jelek', 'NovaClip Moderator']) assert.equal((await s.call('/friends/add', { ...a, name, friend: hb })).status, 400, name);
  assert.equal((await s.call('/friends/add', { ...a, friend: hb, face: 'ig:rafi9' })).status, 200, 'control');
  assert.equal((await s.call('/friends', b)).j.requests[0].face, '\u2b50');
  assert.equal((await s.call('/friends/accept', { ...b, name: 'kirim foto kamu', friend: ha })).status, 400);
  assert.equal((await s.call('/friends/accept', { ...b, friend: ha, face: '\u{1f98a}' })).status, 200);
  assert.equal((await s.call('/friends', a)).j.friends[0].face, '\u{1f98a}', 'control: a picture is kept');
});
test('R4ACC-09, 10: a barred account and a replaced key put nothing on a board', async () => {
  const s = await setup(), a = await s.user('Ana'), kid = await s.user('Kid'), next = K('m');
  s.map.set('minor:' + s.bare(kid.code), JSON.stringify({ age: 11, blocked: true }));
  assert.equal((await s.call('/scores', { ...kid, game: 'flap', score: 5 })).status, 403);
  assert.equal((await s.call('/scores', { ...a, game: 'flap', score: 5 })).status, 200, 'control');
  s.map.set('k2c:' + a.key, s.bare(a.code)); await s.call('/account/rotate', { ...a, next });
  assert.equal((await s.call('/scores', { key: a.key, name: 'Ana', game: 'flap', score: 50 })).status, 401);
  s.map.set('k2c:' + next, s.bare(a.code));
  assert.equal((await s.call('/scores', { key: next, name: 'Ana', game: 'aim', score: 50 })).status, 200, 'control: the new key alone');
});
test('R4ACC-11: a dismissed report opens again when somebody else reports it', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const id = (await s.call('/post', { ...a, text: 'a post' })).j.posts[0].id;
  await s.call('/report', { ...b, postId: id }, { ip: '10.7.0.1' }); await s.call('/mod/act', { ...m, act: 'dismiss', postId: id });
  await s.call('/report', { ...b, postId: id }, { ip: '10.7.0.2' }); assert.equal(JSON.parse(s.map.get('mod:queue')).find((r) => r.postId === id).state, 'open');
});
test('R4ACC-12: a hundred PIN guesses at once are still counted', async () => {
  const s = await setup(), a = await s.user('Ana');
  await s.call('/parent/pin/set', { ...a, pin: '48151' });
  const r = await Promise.all(Array.from({ length: 60 }, (_, i) => s.call('/parent/pin/check', { ...a, pin: String(10000 + i) })));
  assert.ok(r.filter((x) => x.status === 403).length <= 5, r.map((x) => x.status).join());
});
test('R4ACC-13: changing passwords is limited per address like signing in', async () => {
  const s = await setup(); let n = 0;
  /* a second apart: the clock in the helper jumps further than the ten minutes this counts over */
  const real = Date.now, from = real(); try { for (let i = 0; i < 200; i++) { Date.now = () => from + i * 1000;
    const r = await s.srv.fetch(new Request('https://s.test/account/password', { method: 'POST', headers: { 'CF-Connecting-IP': '10.8.0.1' }, body: JSON.stringify({ username: 'someone' + i, authKey: 'a'.repeat(64), newAuthKey: 'b'.repeat(64) }) }), s.env, {});
    if (r.status !== 429) n++; } } finally { Date.now = real; }
  assert.ok(n >= 50 && n <= 120, 'answered ' + n);
});
test('R4ACC-16: small ones', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), m = await s.user('Citra');
  const g = (await s.call('/groups/create', { ...a, groupName: 'team edit' })).j, id = g.id;
  assert.equal((await s.call('/groups/join', { ...b, group: id[0].toUpperCase() + id.slice(1) })).status, 200, 'a capital first letter');
  /* a message from outside a group is not held for it */
  s.env.AI = { run: async () => ({ response: 'unsafe\nS4' }) };
  assert.equal((await s.call('/post', { ...m, text: 'hello weird', room: 'g-' + id })).status, 403); assert.ok(!s.map.get('mod:queue'));
  assert.equal((await s.call('/post', { ...a, text: 'hello weird', room: 'g-' + id })).j.kind, 'held', 'control');
  /* writes have run out: friends are still shown */
  const put = s.DB.put; s.DB.put = async () => { throw new Error('KV put() limit exceeded for the day.'); };
  const f = await s.call('/friends', m); s.DB.put = put; assert.equal(f.status, 200); assert.deepEqual(f.j.friends, []);
  /* a username is not taken off by whoever holds the key, unless a key change asked about it */
  s.map.set('user:ana.edits', JSON.stringify({ code: s.bare(a.code), key: a.key, at: 1 }));
  assert.notEqual((await s.call('/account/names', { ...a, username: 'ana.edits', act: 'remove' })).status, 200); assert.ok(s.map.has('user:ana.edits'));
  s.map.set('uok:' + s.bare(a.code), '[]');
  assert.equal((await s.call('/account/names', { ...a, username: 'ana.edits', act: 'remove' })).status, 200, 'control: after a key change');
});
test('R4ACC-16: a save that crosses a key change says so', async () => {
  const s = await setup(), a = await s.user('Ana'), put = s.DB.put;
  s.DB.put = async (k, v, o) => { await put(k, v, o); if (k === 'save:' + a.key) { s.DB.put = put; await put('rot:' + a.key, K('r')); } };
  assert.notEqual((await s.call('/save', { ...a, data: { nc_points: '5' } })).status, 200);
  assert.ok(!s.map.has('save:' + a.key));
});
test('R4ACC-17: names on a board are checked when they are stored, not on every look', async () => {
  const s = await setup(), a = await s.user('Ana'); await s.call('/scores', { ...a, game: 'flap', score: 5 });
  assert.equal(JSON.parse(s.map.get('scores:flap'))[0].ok, 1);
  const row = (await s.call('/scores?game=flap')).j.board[0]; assert.deepEqual(Object.keys(row).sort(), ['at', 'name', 'score']);
  s.map.set('scores:aim', JSON.stringify([{ name: 'kontol', score: 9, at: 1 }, { name: 'Budi', score: 8, at: 1 }]));
  assert.deepEqual((await s.call('/scores?game=aim')).j.board.map((r) => r.name), ['Budi'], 'control: an old row is still checked');
});
