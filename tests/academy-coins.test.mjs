/* The Academy's coins, totals and shelf. node --test tests/academy-coins.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const both = (name, fn, extra) => { for (const rows of [false, true]) test(name + (rows ? ' (ROWS)' : ' (KV alone)'), () => fn({ rows, ...extra })); };
const J = (s, k) => JSON.parse(s.map.get(k) || 'null');
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };
const LONG = 'Cut on the beat and keep every clip short. '.repeat(4);
export async function teacher(s, name = 'Ana', age = 15) {
  const u = await s.user(name); s.map.set('teach:' + s.bare(u.code), JSON.stringify({ ok: true, by: 'pin', age, payee: {} }));
  s.map.set('certof:' + u.key, JSON.stringify({ serial: 'NC-BA-XXXX', tier: 'Basic Certificate', iso: '2026-01-01', name })); return u;
}
const lesson = async (s, t, more = {}) => { const r = await s.call('/academy/publish', { ...t, title: 'How to cut on the beat', blurb: 'Cutting', content: LONG, cat: 'editing', level: 'starter', ...more }); assert.equal(r.status, 200, JSON.stringify(r.j)); return r.j.id; };
const rich = (s, u, bal) => { s.map.set('wal:' + s.bare(u.code), JSON.stringify({ bal, bought: bal, earned: 0, spent: 0 })); if (s.env.ROWS) s.env.ROWS.restart(); };
const wal = (s, u) => J(s, 'wal:' + s.bare(u.code)) || { bal: 0 };

both('EXT-07 a lesson that is taken down pays the buyers back at once, out of the teacher\'s coins', async (o) => {
  const s = await setup(o), m = await mod(s), t = await teacher(s), b = await s.user('Budi'), c = await s.user('Citra'), id = await lesson(s, t, { coins: 500 });
  rich(s, b, 1000); rich(s, c, 500);
  assert.equal((await s.call('/academy/buy', { ...b, id, coins: 500 })).status, 200); assert.equal((await s.call('/academy/buy', { ...c, id, coins: 500 })).status, 200);
  assert.equal(wal(s, t).bal, 800);
  const post = (act) => s.call('/mod/act', { ...m, act, postId: J(s, 'mod:queue')[0].postId });
  await s.call('/report', { ...b, lesson: id, reason: 'unsafe' }); assert.equal((await post('hide')).status, 200);
  assert.deepEqual([wal(s, b).bal, wal(s, c).bal, wal(s, t).bal], [1000, 500, 0]);
  const e = J(s, 'earn:' + s.bare(t.code)); assert.deepEqual([e.coins, e.fee, e.sales, J(s, 'tstats:' + s.bare(t.code)).sales], [0, 0, 0, 0]);
  const r = await s.call('/academy/item', { ...b, id }); assert.equal(r.status, 410); assert.match(r.j.detail, /500/); assert.equal(wal(s, b).bal, 1000, 'once');
  await post('unhide'); const back = (await s.call('/academy/item', { ...b, id })).j; assert.equal(back.bought, false); assert.equal(back.open, false);
  assert.equal((await s.call('/academy/buy', { ...b, id, coins: 500 })).j.already, undefined); assert.equal(wal(s, b).bal, 500); assert.equal((await s.call('/academy/item', { ...b, id })).j.open, true);
  assert.ok(!(await s.call('/academy/mine', c)).j.bought.length, 'not in the list of the one who was paid back'); assert.equal((await s.call('/academy/mine', b)).j.bought.length, 1);
});
both('EXT-07 every coin is accounted for, whatever happens in which order', async (o) => {
  const s = await setup(o), m = await mod(s), t = await teacher(s), us = []; for (let i = 0; i < 4; i++) { const u = await s.user('Kid'); rich(s, u, 1000); us.push(u); }
  const ids = [await lesson(s, t, { coins: 100 }), await lesson(s, t, { coins: 37 })], all = us.concat(t); let seed = 7; const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
  await s.call('/report', { ...us[0], lesson: ids[0], reason: 'x' }); await s.call('/report', { ...us[0], lesson: ids[1], reason: 'x' });
  const row = Object.fromEntries(J(s, 'mod:queue').map((r) => [r.lesson, r.postId]));
  for (let i = 0; i < 120; i++) {
    const id = ids[rnd(2)], u = us[rnd(4)], k = rnd(10);
    if (k < 6) await s.call('/academy/buy', { ...u, id }); else if (k < 7) await s.call('/mod/act', { ...m, act: 'hide', postId: row[id] }); else if (k < 9) await s.call('/mod/act', { ...m, act: 'unhide', postId: row[id] }); else await s.call('/academy/item', { ...u, id });
    /* the teacher spends some */
    if (k === 5) { const c = wal(s, t); if (c.bal > 20) { c.bal -= 20; s.gone = (s.gone || 0) + 20; s.map.set('wal:' + s.bare(t.code), JSON.stringify(c)); if (s.env.ROWS) { s.env.ROWS.stores.delete('wal:' + s.bare(t.code)); s.env.ROWS.restart(); } } }
    const sum = all.reduce((n, x) => n + wal(s, x).bal, 0) - (wal(s, t).owe || 0) + (s.gone || 0) + ((J(s, 'earn:' + s.bare(t.code)) || {}).fee || 0);
    assert.equal(sum, 4000, 'step ' + i); assert.ok(all.every((x) => wal(s, x).bal >= 0));
  }
});
both('SRV-05 five buyers at once are five sales', async (o) => {
  const s = await setup(o), t = await teacher(s), us = []; for (let i = 0; i < 5; i++) { const u = await s.user('Kid'); rich(s, u, 100); us.push(u); }
  const id = await lesson(s, t, { coins: 100 }), r = await Promise.all(us.map((u) => s.call('/academy/buy', { ...u, id, coins: 100 })));
  assert.ok(r.every((x) => x.status === 200)); assert.equal(wal(s, t).bal, 400); assert.equal(J(s, 'tstats:' + s.bare(t.code)).sales, 5); assert.equal(J(s, 'earn:' + s.bare(t.code)).coins, 400);
  await Promise.all(us.map((u) => s.call('/academy/rate', { ...u, id, stars: 5 }))); const x = J(s, 'tstats:' + s.bare(t.code)); assert.deepEqual([x.n, x.sum, J(s, 'lst:' + id).n], [5, 25, 5]);
}, { slow: true });
test('SRV-06 the price that was shown is the price, or nothing', async () => {
  const s = await setup(), t = await teacher(s), b = await s.user('Budi'), id = await lesson(s, t, { coins: 20 }); rich(s, b, 1000);
  await lesson(s, t, { id, coins: 500 }); const r = await s.call('/academy/buy', { ...b, id, coins: 20 });
  assert.equal(r.status, 409); assert.equal(r.j.coins, 500); assert.equal(wal(s, b).bal, 1000);
  assert.equal((await s.call('/academy/buy', { ...b, id, coins: 500 })).status, 200); assert.equal(wal(s, b).bal, 500);
  const c = await s.user('Citra'); rich(s, c, 500); assert.equal((await s.call('/academy/buy', { ...c, id })).status, 200, 'a page from before does not send it');
});
test('EXT-08 a lesson for nothing is not a sale', async () => {
  const s = await setup(), t = await teacher(s), id = await lesson(s, t, { coins: 0 }), paid = await lesson(s, t, { coins: 5 });
  for (let i = 0; i < 3; i++) { const u = await s.user('Kid'); await s.call('/academy/buy', { ...u, id }); assert.equal((await s.call('/academy/rate', { ...u, id, stars: 5 })).status, 200); }
  const st = (await s.call('/academy/standing', t)).j.stats; assert.deepEqual([st.sales, st.level, st.ratings], [0, 0, 3]); assert.equal((await s.call('/academy/mine', t)).j.earned.free, 3);
  const u = await s.user('Dewi'); rich(s, u, 5); await s.call('/academy/buy', { ...u, id: paid, coins: 5 }); assert.equal((await s.call('/academy/standing', t)).j.stats.sales, 1);
});
test('EXT-09 the note about coins is about the age somebody has', async () => {
  const s = await setup(); for (const [age, want] of [[15, /^under 16/], [17, /age has not been checked/]]) { const t = await teacher(s, 'Ana', age); assert.match((await s.call('/academy/publish', { ...t, title: 'How to cut on the beat', content: LONG })).j.note, want); }
});
test('SRV-07 what is up is on the shelf, page after page, whatever was taken down', async () => {
  const s = await setup(), t = await teacher(s), code = s.bare(t.code), ids = [];
  for (let i = 0; i < 230; i++) { const id = 'L' + i; ids.unshift(id); s.map.set('lst:' + id, JSON.stringify({ id, code, title: 'Lesson ' + i, content: LONG, cat: i < 8 ? 'sound' : 'editing', coins: 1, at: i, hidden: i >= 130 })); }
  s.map.set('lstidx', JSON.stringify(ids)); s.map.set('mine:' + code, JSON.stringify([]));
  const list = async (q) => (await s.call('/academy/list' + q)).j;
  assert.equal((await list('?cat=sound')).length, 8);
  const got = []; for (let page = await list(''); page.length; page = page.length < 60 ? [] : await list('?after=' + page[page.length - 1].id)) got.push(...page.map((x) => x.id)); assert.equal(new Set(got).size, 130); assert.equal(got.length, 130);
  await s.call('/academy/unpublish', { ...t, id: 'L129' }); assert.ok(!J(s, 'lstidx').some((x) => x.startsWith('L129')));
  const own = await lesson(s, t, { cat: 'sound' }); assert.equal((await list('?cat=sound'))[0].id, own); assert.equal((await s.call('/academy/unpublish', { ...t, id: own })).status, 200); assert.equal((await list('?cat=sound')).length, 8);
  await lesson(s, t, { id: own, cat: 'growth' }); assert.equal((await list('?cat=growth')).length, 1);
  s.map.set('lstidx', JSON.stringify([])); await s.call('/academy/mine', t); assert.equal((await list('')).length, 1, 'a lesson that is up and was on no shelf');
});
both('SRV-07 two teachers who publish at the same moment are both on the shelf', async (o) => {
  const s = await setup(o), a = await teacher(s), b = await teacher(s, 'Budi'); await Promise.all([lesson(s, a), lesson(s, b)]); assert.equal((await s.call('/academy/list')).j.length, 2);
}, { slow: true });
