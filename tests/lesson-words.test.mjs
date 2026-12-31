/* What a lesson may say. node --test tests/lesson-words.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const teacher = async (s) => { const u = await s.user('Ana'); s.map.set('teach:' + s.bare(u.code), JSON.stringify({ ok: true, by: 'pin', age: 15, payee: {} })); s.map.set('certof:' + u.key, JSON.stringify({ serial: 'NC-BA-XXXX', tier: 'Basic Certificate', iso: '2026-01-01', name: 'Ana' })); return u; };
const body = 'Cut on the beat and keep every clip short, then listen to it again before you go on.\n';
const send = async (s, a, x, more) => s.call('/academy/publish', { ...a, title: 'How to cut on the beat', blurb: 'Cutting', cat: 'editing', level: 'starter', coins: 1, content: body + x, ...more });
test('LEARN-09 what a lesson about videos says is not a name on another app', async () => {
  const s = await setup(), a = await teacher(s), id = (await send(s, a, '')).j.id;
  for (const x of ['First line: Stop scrolling', 'Opening line: never say hello', 'Punch line: datang di detik 7', 'TikTok: pakai rasio 9:16', 'Instagram: gunakan rasio 4:5', 'Tiktok = 1080x1920', '1080p @60fps', '4K @30fps', 'Text me: tulis judul besar', 'YouTube: 1920x1080 @24fps', 'Snapchat: rasio 9:16', 'Rasio 9:16 untuk TikTok dan 4:5 untuk Instagram'])
    { const r = await send(s, a, x, { id }); assert.equal(r.status, 200, x + JSON.stringify(r.j)); const d = await send(s, a, '', { id, desc: x }); assert.equal(d.status, 200, 'description: ' + x); }
});
test('LEARN-09 a name on another app is refused as before, and the answer says which words', async () => {
  const s = await setup(), a = await teacher(s);
  for (const [x, found] of [['line: budi99', /budi99/], ['id line budi99', /budi99/], ['punch line: budi99', /budi99/], ['ig: @ayu', /ayu/], ['tiktok: @ayu_01', /ayu_01/], ['tiktok: budi.99', /budi/], ['instagram: ayucantik', /ayucantik/], ['TikTok: pakai rasio 9:16, ig ayu_cantik', /ig ayu_cantik/], ['Text me: 0812 3456 7890', /0812|./]])
    { const r = await send(s, a, 'one two three\n' + 'words before it ' + x + ' and words after'); assert.equal(r.status, 400, x); assert.match(r.j.found, found); assert.ok(r.j.found.length < 60, r.j.found); }
});
