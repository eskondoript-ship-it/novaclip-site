/* R3X-01, R3X-07, R3X-14, R3X-15, R3A-06, R3A-08, R3A-09, R3I-13. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { setup } from './helpers/server.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const rules = read('moderation-rules.js');
const screen = new Function(rules.slice(rules.indexOf('/* NC-CARE-BEGIN'), rules.indexOf('/* NC-SCREEN-END */')) + '; return NC_SCREEN;')();

export const REACH = ['wa 081234567890', 'wa: 0812-3456-7890', 'my wa is 0812 3456 7890', 'line id: rafi_99', 'line: rafi99', 'id line rafi99', 'ig rafi.edits', 'ig: @rafi.edits', 'follow ig aku rafi.edits', 'insta rafi_edits_', 'instagram: rafi.edits', 'ig ku rafi.edits', 'dm ig rafi.edits', 'cek ig aku ya rafi.edits', 'wa.me/6281234567890', 'line.me/ti/p/abc', 'discord rafi#1234', 'my discord is rafi_edits', 'dc aku rafi.edits', 'tele @rafi99', 'telegram rafi99 ya', 'snap: rafi.k', 'nomer aku 08123456789', 'hp 081234567890', 'chat aku di line rafi99', 'w a 081234567890', 'whatsapp me', 'follow @rafi.edits di ig', 'whats app 0812 3456 789', 'add line rafi99', 'my number 351 912 345 678', 'bio aku ada nomor wa', 'cari aku di ig rafi.edits', 'ig nya rafi.edits_'];
export const OKAY = ['how do I grow on instagram', 'instagram reels are 1080x1920', 'edit for ig reels', 'upload ke ig dulu', 'line up the clips', 'the line is too thick', 'draw a line across the screen', 'posting ke ig jam 7', 'ig story ukuran berapa', 'tiktok vs instagram', 'my discord bot video', 'snap the clip to the beat', 'snap zoom effect', 'cut at 00:01:30 and 00:02:45', 'I got 1200000000 views in my dreams lol'.replace('1200000000', '1.200.000.000'), 'whatsapp status size', 'cara bikin video untuk status wa', 'filter ig yang bagus apa', 'ig aku sepi banget', 'line art animation', 'first line of the script', 'export for whatsapp status', 'tele lens look', 'dc comics intro', 'algoritma ig berubah lagi'];
test('R3X-07 ways to be reached in private are stopped', () => assert.deepEqual(REACH.filter((s) => screen(s).kind !== 'contact').map((s) => s + ' -> ' + (screen(s).kind || 'POSTED')), []));
test('R3X-07 talking about those apps is not', () => assert.deepEqual(OKAY.filter((s) => !screen(s).ok).map((s) => s + ' -> ' + screen(s).kind), []));

const lesson = { title: 'Cutting on the beat', blurb: 'Make cuts land with the music', desc: 'You will learn to mark beats.', cat: 'editing', level: 'starter', price: 0, coins: 0,
  content: 'Mark the beats first: 00 01 30 00 02 45 00 04 10 00 05 55. Then cut at 1920 x 1080, 60 fps, 12000 kbps. Move each clip to the nearest mark and listen again.' };
const teacher = async (s) => { const a = await s.user('Ana Putri Asli'); s.map.set('teach:' + s.bare(a.code), JSON.stringify({ ok: true, by: 'pin', age: 15, at: 1 })); s.map.set('certof:' + a.key, JSON.stringify({ serial: 'NC-ED-SECRET99', tier: 'basic', iso: '2026-01-01', name: 'Ana Putri Asli' })); s.map.set('cert:NC-ED-SECRET99', JSON.stringify({ name: 'Ana Putri Asli', tier: 'basic', iso: '2026-01-01' })); return a; };
test('R3X-07 a lesson carries no phone number and no handle; timecodes are fine', async () => {
  const s = await setup(), a = await teacher(s);
  const ok = await s.call('/academy/publish', { ...a, ...lesson }); assert.equal(ok.status, 200, JSON.stringify(ok.j));
  for (const x of ['call 0812 3456 7890 for more', 'my number is +62 812-3456-7890', 'wa 081234567890', 'ask me on line: rafi99', 'ig: rafi.edits for help'])
    assert.equal((await s.call('/academy/publish', { ...a, ...lesson, title: 'Another good one', content: lesson.content + ' ' + x })).status, 400, x);
});
test('R3X-01 no answer about a lesson leads to the teacher\'s name', async () => {
  const s = await setup(), a = await teacher(s), b = await s.user('Budi');
  const id = (await s.call('/academy/publish', { ...a, ...lesson })).j.id;
  const seen = [await s.call('/academy/list'), await s.call('/academy/item', { id }), await s.call('/academy/item', { ...b, id }), await s.call('/academy/free', { ...b, id }), await s.call('/academy/item', { ...b, id }), await s.call('/academy/mine', b)];
  assert.ok(!/SECRET99|Putri|serial/i.test(JSON.stringify(seen.map((x) => x.j))), JSON.stringify(seen.map((x) => x.j)).slice(0, 400));
});
test('R3X-14 a lesson can be reported, and a moderator can take it down', async () => {
  const s = await setup(), a = await teacher(s), b = await s.user('Budi'), m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const id = (await s.call('/academy/publish', { ...a, ...lesson })).j.id;
  assert.equal((await s.call('/report', { lesson: 'nothere00', reason: 'x' })).status, 404);
  assert.equal((await s.call('/report', { ...b, lesson: id, reason: 'Asks for contact' })).status, 200);
  const row = (await s.call('/mod/queue', m)).j.queue[0];
  assert.equal(row.kind, 'lesson'); assert.match(row.text, /Cutting on the beat/); assert.ok(!('code' in row));
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: row.postId })).status, 200);
  assert.equal((await s.call('/academy/list')).j.length, 0); assert.equal((await s.call('/academy/item', { ...b, id })).status, 404);
  assert.equal((await s.call('/academy/publish', { ...a, ...lesson, id })).status, 403, 'and the teacher cannot simply put it back');
  assert.equal((await s.call('/mod/act', { ...m, act: 'unhide', postId: row.postId })).status, 200);
  assert.equal((await s.call('/academy/list')).j.length, 1);
  assert.equal((await s.call('/mod/act', { ...m, act: 'suspend', postId: row.postId, reason: 'test' })).status, 200);
  assert.ok(s.map.has('susp:' + s.bare(a.code)));
});
test('R3X-14 a post in a group can be reported by a member, and R3A-08 deleting it changes nothing', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j.id; await s.call('/groups/join', { ...b, group: g });
  const id = (await s.call('/post', { ...a, room: 'g-' + g, text: 'something not nice' })).j.posts[0].id;
  assert.equal((await s.call('/report', { postId: id, room: 'g-' + g, reason: 'mean' })).status, 403, 'not by somebody outside it');
  assert.equal((await s.call('/report', { ...b, postId: id, room: 'g-' + g, reason: 'mean' })).status, 200);
  await s.call('/post/delete', { ...a, room: 'g-' + g, id });
  const row = (await s.call('/mod/queue', m)).j.queue[0]; assert.match(row.text, /not nice/);
  assert.equal((await s.call('/mod/act', { ...m, act: 'suspend', postId: id, reason: 'x' })).status, 200);
  assert.ok(s.map.has('susp:' + s.bare(a.code)));
});
test('R3A-06 with no writes left today, the block, the rules and the plan still arrive', async () => {
  const s = await setup(), a = await s.user('Ana'), k = await s.user('Kecil', 0);
  s.map.set('minor:' + s.bare(k.code), JSON.stringify({ blocked: true, age: 11 }));
  s.map.set('rules:' + s.bare(a.code), JSON.stringify({ dailyMinutes: 60, locks: { ai: true } })); s.map.set('pro:' + s.bare(a.code), JSON.stringify({ plans: ['tools'] }));
  for (const x of [...s.map.keys()]) if (/^(k2c|aitrial):/.test(x)) s.map.delete(x);
  s.io.dies = s.io.puts;
  const r = await s.call('/account/state', a); assert.equal(r.status, 200); assert.equal(r.j.rules.dailyMinutes, 60); assert.deepEqual(r.j.pro.plans, ['tools']); assert.ok(r.j.trial);
  const y = await s.call('/account/state', k); assert.equal(y.status, 200); assert.equal(y.j.blocked, true);
  s.env.AI_TOKEN_SECRET = 'x'.repeat(20); const c = await s.user2(); assert.equal((await s.call('/ai/token', c)).status, 200);
});
test('R3I-13 the AI answers nobody it cannot place, so "AI off" cannot be walked round', async () => {
  const mod = (await import('data:text/javascript;base64,' + Buffer.from(read('ai-worker.js') + '\n//s2').toString('base64'))).default, S = 'token-secret-token-secret';
  let asked = 0; const was = globalThis.fetch; globalThis.fetch = async () => { asked++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hello' }] }, finishReason: 'STOP' }] })); };
  const go = async (h, path = '/', b = { payload: { contents: [{ parts: [{ text: 'ideas please' }] }] } }) => (await mod.fetch(new Request('https://w.test' + path, { method: 'POST', headers: { Origin: 'https://novaclip.org', 'CF-Connecting-IP': '1.2.3.4', ...h }, body: JSON.stringify(b) }), { GEMINI_API_KEY: 'k', AI_TOKEN_SECRET: S }, {}));
  try {
    const no = await go({}); assert.equal(no.status, 401); assert.equal(no.headers.get('X-NC-Need-Token'), '1'); assert.equal((await go({ 'X-NC-Token': 'v1.x' })).status, 401); assert.equal((await go({}, '/tts', { text: 'hi' })).status, 401); assert.equal(asked, 0);
    const exp = Date.now() + 1e6, acct = 'a'.repeat(24), t = ['v1', acct, 'free', exp, createHmac('sha256', S).update(['v1', acct, 'free', exp].join('|')).digest('hex')].join('.');
    assert.equal((await go({ 'X-NC-Token': t })).status, 200);
    /* somebody in trouble is answered whoever they are */
    const care = await go({}, '/', { payload: { contents: [{ parts: [{ text: 'aku pengen mati' }] }] } }); assert.equal(care.status, 200); assert.equal(care.headers.get('X-NovaClip-Care'), 'id');
  } finally { globalThis.fetch = was; }
});
