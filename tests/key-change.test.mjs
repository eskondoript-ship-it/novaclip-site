/* Changing an account's key, on the server: R3A-01, R3A-02, R3X-02, R3A-04,
   R3A-11, R3A-12. The real handler over a stub KV that can be made to fail. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
let n = 0;
const OWNER = 'the owner phrase', A64 = 'a'.repeat(64), T64 = 'b'.repeat(64);
const SRC = readFileSync(new URL('../leaderboard-worker.js', import.meta.url), 'utf8');
export async function setup() {
  const srv = (await import('data:text/javascript;base64,' + Buffer.from(SRC + '\n//kc' + (++n)).toString('base64'))).default;
  const map = new Map(), io = { puts: 0, dies: Infinity };
  const DB = { map, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    put: async (k, v) => { if (++io.puts > io.dies) throw new Error('KV put() limit exceeded for the day.'); map.set(k, String(v)); },
    delete: async (k) => { if (io.puts >= io.dies) throw new Error('KV delete() limit exceeded for the day.'); map.delete(k); },
    list: async ({ prefix, cursor, limit = 1000 }) => { const all = [...map.keys()].filter((k) => k.startsWith(prefix)).sort(), from = Number(cursor || 0), keys = all.slice(from, from + limit);
      return { keys: keys.map((name) => ({ name })), list_complete: from + limit >= all.length, cursor: String(from + limit) }; } };
  const env = { DB, OWNER_PASS: OWNER, PEPPER: 'p' };
  let ip = 0, shift = 0; const real = Date.now;
  const call = async (path, body, h = {}) => {
    shift += 20000; Date.now = () => real() + shift;                     /* past every cooldown */
    try {
      const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST',
        headers: { 'CF-Connecting-IP': '10.1.' + (++ip >> 8) + '.' + (ip & 255), ...h }, body: body === undefined ? undefined : JSON.stringify(body) }), env, {});
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } finally { Date.now = real; }
  };
  const user = async () => { const u = (await call('/account', {})).j; await call('/account/state', u); return u; };
  const expose = (codes) => map.set('exposed', JSON.stringify({ codes: codes.map(bare), at: 1 }));
  const session = () => { const exp = Date.now() + 1e7, x = 'ab'.repeat(12); return 'o1.' + exp + '.' + x + '.' + createHmac('sha256', OWNER).update('nc-owner-session|o1|' + exp + '|' + x).digest('hex'); };
  return { call, user, map, env, io, expose, session };
}
const bare = (c) => c.replace(/^NOVA|-/g, '');
const NEXT = 'n'.repeat(31), nx = (c) => NEXT + c;

test('R3A-02: an account can be asked which code it is, from its key', async () => {
  const s = await setup(), us = []; for (let i = 0; i < 30; i++) us.push((await s.call('/account', {})).j);
  for (const k of [...s.map.keys()]) if (k.startsWith('k2c:')) s.map.delete(k);
  const r = await s.call('/account/code', { key: us[17].key });
  assert.equal(r.j.code, us[17].code);
  assert.ok(s.map.has('k2c:' + us[17].key), 'and remembers it');
  assert.equal((await s.call('/account/code', { key: 'z'.repeat(32) })).status, 404);
  s.map.set('save:' + 'q'.repeat(32), JSON.stringify({ data: { nc_points: '7' }, at: 1 }));      /* a save whose code is lost gets a code, not a new save */
  const lost = (await s.call('/account/code', { key: 'q'.repeat(32) })).j.code;
  assert.match(lost, /^NOVA-/); assert.equal(s.map.get('code:' + bare(lost)), 'q'.repeat(32));
});
test('R3A-02: a search too long for one request goes on where it stopped', async () => {
  const s = await setup(); for (let i = 0; i < 1900; i++) s.map.set('code:' + String(i).padStart(8, 'A'), 'k'.repeat(28) + String(i).padStart(4, '0'));
  const key = 'k'.repeat(28) + '1899'; s.map.set('save:' + key, '{"data":{},"at":1}');
  let r, cursor, asks = 0; do { r = (await s.call('/account/code', { key, cursor })).j; cursor = r.cursor; asks++; } while (!r.code && asks < 9);
  assert.ok(r.code); assert.ok(asks > 1 && asks < 9);
});
test('R3A-01: a username somebody else added does not get the new key', async () => {
  const s = await setup(), a = await s.user();
  await s.call('/account/register', { username: 'ana.real', authKey: A64, key: a.key, code: a.code });
  await s.call('/account/register', { username: 'the.thief', authKey: T64, key: a.key, code: a.code });
  s.expose([a.code]);
  const r = await s.call('/account/rotate', { ...a, next: nx('1'), username: 'ana.real' });
  assert.equal(r.status, 200);
  const thief = await s.call('/account/login', { username: 'the.thief', authKey: T64 });
  assert.equal(thief.status, 403); assert.equal(thief.j.error, 'name_held'); assert.ok(!JSON.stringify(thief.j).includes(r.j.key));
  assert.equal((await s.call('/account/login', { username: 'ana.real', authKey: A64 })).j.key, r.j.key);
  /* it was hers after all, from another device: she says so with the new key */
  assert.equal((await s.call('/account/names', { ...a, username: 'the.thief', act: 'keep' })).status, 401);
  assert.equal((await s.call('/account/names', { code: a.code, key: r.j.key, username: 'the.thief', act: 'keep' })).status, 200);
  assert.equal((await s.call('/account/login', { username: 'the.thief', authKey: T64 })).j.key, r.j.key);
});
test('R3A-01: the owner of the site can settle a held name, either way', async () => {
  const s = await setup(), a = await s.user();
  await s.call('/account/register', { username: 'ana.real', authKey: A64, key: a.key, code: a.code });
  await s.call('/account/rotate', { ...a, next: nx('2'), username: '' });
  assert.equal((await s.call('/account/login', { username: 'ana.real', authKey: A64 })).j.error, 'name_held');
  assert.equal((await s.call('/admin/name', { owner: 'no', username: 'ana.real' })).status, 403);
  const look = (await s.call('/admin/name', { owner: s.session(), username: 'ana.real' })).j;
  assert.equal(look.held, true); assert.ok(look.at); assert.ok(!JSON.stringify(look).includes(nx('2')));
  await s.call('/admin/name', { owner: s.session(), username: 'ana.real', act: 'keep' });
  assert.equal((await s.call('/account/login', { username: 'ana.real', authKey: A64 })).status, 200);
  await s.call('/admin/name', { owner: s.session(), username: 'ana.real', act: 'remove' });
  assert.equal((await s.call('/account/login', { username: 'ana.real', authKey: A64 })).status, 401);
});
test('R3X-02: a teacher keeps the certificate', async () => {
  const s = await setup(), a = await s.user();
  s.map.set('certof:' + a.key, JSON.stringify({ serial: 'NC-ED-X', tier: 'basic', iso: '2026-01-01', name: 'Ana P' }));
  const r = (await s.call('/account/rotate', { ...a, next: nx('3'), username: '' })).j;
  assert.equal(JSON.parse(s.map.get('certof:' + r.key)).serial, 'NC-ED-X'); assert.ok(!s.map.has('certof:' + a.key));
});
test('R3A-04: a moderator listed by an old key moderates with the new one, and the old one is nobody', async () => {
  const s = await setup(), a = await s.user(); s.env.MOD_KEYS = a.key;
  assert.equal((await s.call('/mod/queue', a)).status, 200);
  const r = (await s.call('/account/rotate', { ...a, next: nx('4'), username: '' })).j;
  assert.equal((await s.call('/mod/queue', { code: a.code, key: r.key })).status, 200);
  assert.notEqual((await s.call('/mod/queue', a)).status, 200);
  assert.notEqual((await s.call('/mod/queue', { key: a.key })).status, 200);
});
test('R3A-11: wherever a key change stops, the account opens, and asking again finishes it', async () => {
  for (let at = 0; at < 14; at++) {
    const s = await setup(), a = await s.user();
    await s.call('/save', { key: a.key, data: { nc_points: '50' } });
    await s.call('/account/register', { username: 'ana.real', authKey: A64, key: a.key, code: a.code });
    s.map.set('certof:' + a.key, '{"serial":"S1"}');
    s.io.dies = s.io.puts + at;
    const ask = { ...a, next: nx('5'), username: 'ana.real' };
    await s.call('/account/rotate', ask).catch(() => {});
    s.io.dies = Infinity;
    const opens = async (key) => (await s.call('/save', undefined, { 'X-NC-Key': key })).j.data?.nc_points === '50' && s.map.get('code:' + bare(a.code)) === key;
    assert.ok(await opens(a.key) || await opens(nx('5')), 'stopped after ' + at + ' writes: one of the two keys opens it');
    assert.ok(await opens((await s.call('/account/login', { username: 'ana.real', authKey: A64 })).j.key), 'stopped after ' + at + ': the username opens it');
    const again = await s.call('/account/rotate', ask);
    assert.equal(again.status, 200, 'stopped after ' + at); assert.equal(again.j.key, nx('5')); assert.ok(again.j.recovery);
    assert.ok(await opens(nx('5'))); assert.ok(!s.map.has('save:' + a.key)); assert.ok(s.map.has('certof:' + nx('5')));
    assert.equal((await s.call('/save', undefined, { 'X-NC-Key': a.key })).status, 401);
  }
});
test('R3A-12: the list has everybody who was shown, and nobody who was not', async () => {
  const s = await setup(), old = Date.UTC(2026, 11, 20), now = Date.UTC(2026, 11, 28);
  s.map.set('feed:main', JSON.stringify([{ id: '1', code: 'POSTEDNW', at: now }, { id: '2', code: 'POSTEDOL', at: old }]));
  s.map.set('fr:FRIENDOF', JSON.stringify([{ code: 'FRIENDAA', at: old }]));
  s.map.set('fr:NEWFRND1', JSON.stringify([{ code: 'NEWFRND2', h: 'NCAAAABBBB', at: now }]));
  s.map.set('frq:ASKEDXXX', JSON.stringify([{ code: 'ASKERXXX', at: old }]));
  s.map.set('mod:queue', JSON.stringify([{ postId: 'x', code: 'REPORTED', at: old }]));
  const count = async (apply) => { let cursor, r; do { r = (await s.call('/admin/exposed', { owner: s.session(), apply, cursor })).j; cursor = r.cursor; } while (cursor); return r; };
  assert.equal((await count(false)).accounts, 6);
  assert.ok(!s.map.has('exposed'));
  await count(true);
  assert.deepEqual(JSON.parse(s.map.get('exposed')).codes.sort(), ['ASKEDXXX', 'ASKERXXX', 'FRIENDAA', 'FRIENDOF', 'POSTEDOL', 'REPORTED']);
});
test('R3A-12: a big site is read in pieces', async () => {
  const s = await setup(); for (let i = 0; i < 1500; i++) s.map.set('fr:' + String(i).padStart(8, 'B'), JSON.stringify([{ code: String(i).padStart(8, 'C'), at: 1 }]));
  let cursor, r, asks = 0; do { r = (await s.call('/admin/exposed', { owner: s.session(), apply: true, cursor })).j; cursor = r.cursor; asks++; } while (cursor);
  assert.ok(asks > 1); assert.equal(JSON.parse(s.map.get('exposed')).codes.length, 3000);
});
