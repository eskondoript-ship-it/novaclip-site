/* WHERE THE CHILD'S AGE IS KEPT. The account's own answer stays the account's; years are added to it; a
   parent's answer goes with the account and only the PIN can give or correct it. */
import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs'; import { setup } from './helpers/server.mjs';
const YEAR = 31557600000, NOVA = readFileSync(new URL('../nova.js', import.meta.url), 'utf8');
/* the answer was given `years` ago */
const older = (s, u, years) => { const k = 'minor:' + s.bare(u.code), r = JSON.parse(s.map.get(k)); r.at -= years * YEAR; if (r.kid) r.kid.at -= years * YEAR; s.map.set(k, JSON.stringify(r)); };
const state = async (s, u) => (await s.call('/account/state', u)).j, group = (s, u) => s.call('/groups/create', { ...u, groupName: 'team' });
const { createHash } = await import('node:crypto'), parent = (s, u) => { s.map.set('rpin:' + s.bare(u.code), createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); return '24680'; };
test('SRV-15 a browser where somebody else answered does not change the age of an account', async () => {
  const s = await setup(), u = await s.user('ana', 14);
  for (const age of [40, 17]) { const r = await s.call('/account/age', { ...u, age }); assert.equal(r.status, 200); assert.equal(r.j.age, 14); assert.equal(!!r.j.adult, false); }
  assert.equal((await state(s, u)).age, 14); assert.equal((await group(s, u)).status, 200);
  const o = await s.user('old', 40); assert.equal((await s.call('/account/age', { ...o, age: 15 })).j.adult, true); assert.equal((await group(s, o)).status, 403, 'nor does an adult get younger');
});
test('control: an answer under 13 bars the account, and nothing lifts that', async () => {
  const s = await setup(), u = await s.user('kid', 14); assert.equal((await s.call('/account/age', { ...u, age: 11 })).j.blocked, true); assert.equal((await s.call('/account/age', { ...u, age: 15 })).j.blocked, true);
  assert.equal((await group(s, u)).status, 403); older(s, u, 5); const st = await state(s, u); assert.equal(st.blocked, true); assert.equal(st.age, 11);
});
test('SRV-21 whole years are added to the age', async () => {
  const s = await setup(), a = await s.user('a', 18), b = await s.user('b', 13); assert.equal((await group(s, a)).status, 200);
  await s.call('/account/age', { ...a, age: 18 }); older(s, a, 1.01); older(s, b, 3.01);
  assert.equal((await state(s, a)).age, 19); const r = await group(s, a); assert.equal(r.status, 403); assert.equal(r.j.error, 'adult'); assert.equal((await state(s, b)).age, 16); assert.equal((await group(s, b)).status, 200);
  assert.equal((await s.call('/account/age', { ...a, age: 18 })).j.adult, true, 'sending it again does not start the count again');
});
test('SRV-21 also for the age a parent gave the Academy', async () => {
  const s = await setup(), u = await s.user('t', 15); s.map.set('teach:' + s.bare(u.code), JSON.stringify({ ok: true, by: 'pin', age: 15, at: Date.now() - 1.1 * YEAR, payee: {} }));
  const r = await s.call('/academy/standing', u); assert.match(JSON.stringify(r.j), /"age":16/);
});
test('NEW-05 the age a parent enters goes with the account, behind the PIN', async () => {
  const s = await setup(), u = await s.user('ana', 17); assert.equal((await s.call('/parent/kid-age', { ...u, age: 14 })).status, 403); const pin = await parent(s, u);
  assert.equal((await s.call('/parent/kid-age', { ...u, age: 12, pin })).status, 400); assert.equal((await s.call('/parent/kid-age', { ...u, age: 14, pin })).status, 200);
  let st = await state(s, u); assert.equal(st.kidAge, 14); assert.equal(st.age, 17, 'the account keeps its own'); await s.call('/account/age', { ...u, age: 16 }); older(s, u, 2.01); st = await state(s, u); assert.equal(st.kidAge, 16);
});
test('SRV-15 a parent can correct the age, but not for a barred account', async () => {
  const s = await setup(), u = await s.user('ana', 40), pin = await parent(s, u); assert.equal((await group(s, u)).status, 403);
  assert.equal((await s.call('/parent/kid-age', { ...u, age: 14, fix: true, pin: '11111' })).status, 403); assert.equal((await state(s, u)).age, 40);
  assert.equal((await s.call('/parent/kid-age', { ...u, age: 14, fix: true, pin })).status, 200); assert.equal((await state(s, u)).age, 14); assert.equal((await group(s, u)).status, 200);
  const k = await s.user('kid', 11), p2 = await parent(s, k); await s.call('/parent/kid-age', { ...k, age: 14, fix: true, pin: p2 }); assert.equal((await state(s, k)).blocked, true);
});
test('NEW-05 the page: a parent without an answer here is not "from sixteen"', () => {
  const at = NOVA.indexOf('window.ncControlsRelaxed = function'), src = NOVA.slice(at, NOVA.indexOf('window.ncAgeAllowed', at));
  const go = (ls, age, set) => { const w = { ncParentSet: () => set }; vm.runInNewContext(src, { window: w, ncAge: () => age, localStorage: { getItem: (k) => k in ls ? ls[k] : null } }); return w.ncControlsRelaxed(); };
  assert.equal(go({}, 17, false), true); assert.equal(go({}, 17, true), false); assert.equal(go({ nc_kid_age: '14', nc_kid_at: String(Date.now()) }, 17, true), false);
  assert.equal(go({ nc_kid_age: '14', nc_kid_at: String(Date.now() - 2.1 * YEAR) }, 13, true), true); assert.equal(go({ nc_kid_age: '16' }, 13, true), true);
});
