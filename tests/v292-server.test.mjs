/* v292 repair, the accounts server: R4ACC-03, R4ACC-06 and the ones that follow.
   node --test tests/v292-server.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const SCHOOL = '203.0.113.7';
/* An account from before today: the day it was made is not on it. */
const old = (s, u) => { s.DB.meta.delete('code:' + s.bare(u.code)); return u; };
/* One person at the school address making accounts until the address is refused. */
async function fillAddress(s) {
  let made = 0, last = null;
  for (let i = 0; i < 400; i++) { last = await s.call('/account', {}, { ip: SCHOOL }); if (last.status !== 200) break; made++; }
  return { made, last };
}

test('R4ACC-03 one person using up a shared address does not shut out the accounts already on it', async () => {
  const s = await setup({ AI_TOKEN_SECRET: 'x'.repeat(20) });
  const ana = old(s, await s.user('Ana')), budi = old(s, await s.user('Budi'));
  const f = await fillAddress(s);
  /* control: the address really is used up, for somebody with no account */
  assert.equal(f.last.status, 429, 'made ' + f.made + ' and was never refused'); assert.equal(f.last.j.of, 'connection');
  assert.equal((await s.call('/message', { text: 'hello there, this is a message', about: 'bug' }, { ip: SCHOOL })).status, 429, 'writing with no account is still held to the address');
  const at = { ip: SCHOOL };
  for (const [path, body] of [['/feed', { ...ana, room: 'main' }], ['/friends', ana], ['/me', ana], ['/ai/token', ana], ['/account/state', ana], ['/groups', ana]])
    assert.equal((await s.call(path, body, at)).status, 200, path + ' from the shared address');
  const saved = await s.call('/save', { key: ana.key, data: { nc_points: '5' } }, at); assert.equal(saved.status, 200, JSON.stringify(saved.j));
  assert.equal((await s.call('/post', { ...ana, text: 'my first edit is done', room: 'main' }, at)).status, 200, 'and posting');
  assert.equal((await s.call('/groups/create', { ...budi, groupName: 'Editors' }, at)).status, 200, 'somebody else there too');
});
test('R4ACC-03 accounts made today still share their address, so making many is not a way round the day', async () => {
  const s = await setup(); let n = 0;
  for (let i = 0; i < 300; i++) { const u = (await s.call('/account', {}, { ip: SCHOOL })).j; if (!u.code) break; n++; await s.call('/account/age', { ...u, age: 15 }, { ip: SCHOOL }); for (const g of ['a', 'b']) await s.call('/groups/create', { ...u, groupName: g + ' team' }, { ip: SCHOOL }); }
  assert.ok(n > 10, 'control: accounts were made'); assert.ok(s.io.puts <= 470, 'writes: ' + s.io.puts);
});
test('R4ACC-03 when the whole site is near the end of its day, a busy address waits again', async () => {
  const s = await setup(); const us = [];
  for (let i = 0; i < 9; i++) { const u = old(s, await s.user('U' + i)); await s.call('/account/state', u); us.push(u); }
  const before = s.io.puts;
  /* nine old accounts on one address, each spending its own day */
  let refused = '';
  out: for (let r = 0; r < 140; r++) for (const u of us) { const x = await s.call('/save', { key: u.key, data: { nc_points: String(r + 1) } }, { ip: SCHOOL }); if (x.status === 429 && x.j.of === 'connection') { refused = x.j.of; break out; } }
  assert.equal(refused, 'connection', 'the address was never held back'); assert.ok(s.io.puts - before <= 800, 'writes: ' + (s.io.puts - before));
  assert.ok(s.io.puts >= 650, 'and not before the site was near its end: ' + s.io.puts);
  const far = old(s, await s.user('Far away'));
  assert.equal((await s.call('/save', { key: far.key, data: { nc_points: '1' } })).status, 200, 'somebody on another address still saves');
});

test('R4ACC-06 with the day used up, the under-13 block, the rules and the plan still arrive', async () => {
  const s = await setup({ AI_TOKEN_SECRET: 'x'.repeat(20) });
  const ana = old(s, await s.user('Ana')), kid = old(s, await s.user('Kecil', 0));
  s.map.set('minor:' + s.bare(kid.code), JSON.stringify({ blocked: true, age: 11 }));
  s.map.set('rules:' + s.bare(ana.code), JSON.stringify({ dailyMinutes: 60, locks: { ai: true } })); s.map.set('pro:' + s.bare(ana.code), JSON.stringify({ plans: ['tools'] }));
  /* the address: past its share and past the part kept back for signing in and deleting */
  await fillAddress(s);
  for (let i = 0; i < 40; i++) { const u = await s.user('gone' + i); const d = await s.call('/account/delete', { ...u, confirm: u.code }, { ip: SCHOOL }); if (d.status === 429) break; }
  const gone = await s.user('one more');
  assert.equal((await s.call('/account/delete', { ...gone, confirm: gone.code }, { ip: SCHOOL })).status, 429, 'control: even the kept-back part of the address is spent');
  const y = await s.call('/account/state', kid, { ip: SCHOOL }); assert.equal(y.status, 200, JSON.stringify(y.j)); assert.equal(y.j.blocked, true);
  /* the account: its own day spent */
  let no = null; for (let i = 0; i < 200; i++) { no = await s.call('/save', { key: ana.key, data: { nc_points: String(i + 1) } }); if (no.status === 429) break; }
  assert.equal(no.status, 429, 'control: the account has used its day'); assert.equal(no.j.of, 'account');
  const r = await s.call('/account/state', ana, { ip: SCHOOL }); assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.rules.dailyMinutes, 60); assert.deepEqual(r.j.pro.plans, ['tools']); assert.equal(r.j.blocked, false);
  assert.equal((await s.call('/feed', { ...ana, room: 'main' }, { ip: SCHOOL })).status, 200);
  assert.equal((await s.call('/post', { ...kid, text: 'hello everybody', room: 'main' })).status, 403, 'and the bar still holds');
});
