/* The editor's add-ons that work on words: the photo filter, captions, emoji search, the chosen photo. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { editor } from './helpers/editor-store.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const real = editor(['editor-moves.js', 'editor-core.js', 'late-sound.js', 'media-credit.js', 'captions.js', 'editor-tools.js']), w = real.w;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('R4CORE-18: food and places can be searched', () => {
  const ok = ['nasi goreng', 'pisang goreng', 'gorengan', 'Essex', 'penisilin', 'breaststroke swimming', 'snaked road', 'dinosaur', 'kucing', 'sexagesimal', 'category', 'pemandangan gunung'];
  assert.deepEqual(ok.filter((q) => w.NC_MEDIA.blocked(q)), []);
});
test('R4CORE-18: what was refused still is, and in Indonesian and other languages too', () => {
  const no = ['nude', 'nudes', 'naked woman', 'sex', 'sexy girl', 'gore', 'gory scene', 'freeporn', 'self-harm', 'suicide', 'suicidal', 'tortured', 'corpses', 'beheading', 'penis', 'bugil', 'cewek telanjang', 'foto BUGIL', 'bunuh diri', 'mayat', 'video bokep', 'desnuda', 'nackt', '裸', 'голый'];
  assert.deepEqual(no.filter((q) => !w.NC_MEDIA.blocked(q)), []);
});
test('R4CORE-19: prices, times and addresses stay whole', () => {
  const l = plain(w.NC_CAPTIONS.plan('Harganya cuma Rp10.000 di toko. Buka novaclip.org jam 7.30 ya!', [], 10, 6)).map((r) => r.text);
  assert.deepEqual(l, ['Harganya cuma Rp10.000 di toko.', 'Buka novaclip.org jam 7.30 ya!']);
});
test('R4CORE-19 control: sentences still end where they end', () => {
  const l = plain(w.NC_CAPTIONS.plan('Stop. Here is the "end." Really? Yes… ok\nnew line', [], 20, 8)).map((r) => r.text);
  assert.deepEqual(l, ['Stop.', 'Here is the "end."', 'Really?', 'Yes…', 'ok', 'new line']);
});
test('R4CORE-20: a long script stays inside its clip, in order and with nothing on top of anything', () => {
  const many = Array.from({ length: 100 }, (_, i) => 'word' + i).join(' ');
  for (const speech of [[], [[0, 1], [2, 4.5]]]) { const r = w.NC_CAPTIONS.plan(many, speech, 5, 4), l = plain(r);
    assert.equal(l.length, 25); assert.ok(l.at(-1).start + l.at(-1).duration <= 5.001, String(l.at(-1).start)); assert.ok(l.every((x, i) => !i || x.start >= l[i - 1].start + l[i - 1].duration - 1e-6)); assert.ok(r.tight); }
  assert.ok(!w.NC_CAPTIONS.plan('Just a few words here.', [], 5, 4).tight);
});
test('R4CORE-21: the chosen photo comes at 1920 wide, a small one as it is', async () => {
  const asked = [], pages = { 1: { title: 'Cat', pageimage: 'Big_cat.jpg', thumbnail: { source: 'https://u/480px-Big_cat.jpg' }, original: { source: 'https://u/Big_cat.jpg' }, index: 1 }, 2: { title: 'Dot', pageimage: 'Dot.jpg', thumbnail: { source: 'https://u/480px-Dot.jpg' }, original: { source: 'https://u/Dot.jpg' }, index: 2 } };
  const meta = { License: { value: 'cc0' }, LicenseShortName: { value: 'CC0' } };
  const info = (n, width) => ({ title: 'File:' + n, imageinfo: [{ extmetadata: meta, width, thumburl: /iiurlwidth=1920/.test(asked.at(-1)) ? 'https://u/1920px-' + n : undefined }] });
  w.fetch = async (u) => { asked.push(u); return { ok: true, json: async () => /generator=search/.test(u) ? { query: { pages } } : { query: { pages: { a: info('Big cat.jpg', 6000), b: info('Dot.jpg', 800) } } }, blob: async () => new Blob(['x'], { type: 'image/jpeg' }) }; };
  w.File = File; w.ncEscape = String;
  vm.runInContext('window.__photos = (function(){' + read('photos.js').replace(/window\.NC_PHOTOS = /, 'window.__ph = { search: search, fileFor: fileFor }; $&') + '})()', w);
  const list = await w.__ph.search('cat'); assert.equal(list.length, 2);
  await w.__ph.fileFor(list[0]); assert.equal(asked.at(-1), 'https://u/1920px-Big cat.jpg');
  await w.__ph.fileFor(list[1]); assert.equal(asked.at(-1), 'https://u/Dot.jpg');
});
test('R4CORE-29: emojis are found by a word, in English and Indonesian', () => {
  const h = read('editor.html'), a = h.indexOf('const th=[...new Set([') + 9, all = vm.runInNewContext(h.slice(a, h.indexOf('])]', a) + 3));
  const find = (q) => [...w.__ncEmojiFind(q, all)];
  for (const [q, e] of [['cat', '🐱'], ['kucing', '🐱'], ['Dog', '🐶'], ['api', '🔥'], ['nasi', '🍚'], ['heart', '❤️'], ['car', '🚗'], ['uang', '💸'], ['bola', '⚽'], ['ketawa', '😂']]) assert.ok(find(q).slice(0, 20).includes(e), q + ' ' + find(q).slice(0, 12));
  assert.deepEqual(find('zzzz'), []); assert.deepEqual(find('🔥'), ['🔥']); assert.equal(find('').length, all.length); assert.ok(!find('cat').includes('🚗'));
});
test('R4CORE-29: the keyframe presets do something, and Undo takes it back', () => {
  const { S, press } = real; press('click', () => S().addAssets([{ id: 'v', name: 'v', kind: 'video', url: 'https://x/v', duration: 20, width: 640, height: 360, thumbnail: '', createdAt: 1 }]));
  press('click', () => S().addClipFromAsset('v', real.track('video'), 0)); const id = S().clips[0].id, ks = () => plain(S().clips[0].keyframes.scale);
  press('click', () => { S().addKeyframe(id, 'scale', { time: 0, value: 1, easing: 'linear' }); S().addKeyframe(id, 'scale', { time: 2, value: 2, easing: 'linear' }); }); assert.equal(ks().length, 2);
  press('click', () => w.NC_CORE.ease(id, 'scale', 'Ease In Out')); assert.deepEqual(ks().map((k) => k.easing), ['easeInOut', 'easeInOut']);
  press('click', () => w.NC_CORE.ease(id, 'scale', 'Bounce')); assert.equal(ks().length, 6); const at = (t) => w.__bundle.kt(S().clips[0].keyframes.scale, t, 1); assert.ok(at(1.24) < 1.9 && at(1.24) > 1.7 && Math.abs(at(2) - 2) < 1e-6);
  press('click', () => w.NC_CORE.ease(id, 'scale', 'Elastic')); assert.equal(ks().length, 5); assert.ok(at(.8) > 2.1);
  press('click', () => w.NC_CORE.ease(id, 'scale', 'Linear')); assert.deepEqual(ks().map((k) => [k.time, k.value, k.easing]), [[0, 1, 'linear'], [2, 2, 'linear']]);
  press('click', () => S().undo()); assert.equal(ks().length, 5);
});
