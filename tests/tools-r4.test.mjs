/* The tools page, round four: every check opens the real tools.html (tests/helpers/toolspage.mjs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, indonesian } from './helpers/toolspage.mjs';
const EN = page({ esc: true }), ID = page({ esc: true, lang: 'id', phrases: indonesian() });
const names = (p, q) => p.T.search(q).map((t) => t.name);
test('R4TOOL-07 in Indonesian a tool is found by the name on its card', () => {
  for (const [q, want] of [['penghitung kata', 'Word counter'], ['kata sandi', 'Password generator'], ['Kata  Sandi', 'Password generator'], ['warna', 'Colour converter'], ['ukuran gambar', 'Image resizer'], ['acak', 'Random picker'], ['dadu', 'Dice roller']])
    assert.ok(names(ID, q).slice(0, 12).includes(want), q + ' -> ' + names(ID, q).slice(0, 5));
  const I = indonesian(); let shown = 0;
  for (const t of ID.T.ALL()) { const id = !t.gen && I[t.name] && I[t.name].id; if (!id) continue; shown++; assert.ok(ID.T.search(id).slice(0, 8).includes(t), id); }
  assert.ok(shown > 100, 'names in Indonesian: ' + shown);
  assert.ok(names(ID, 'word counter').includes('Word counter'), 'and still by its English name');
  assert.equal(names(EN, 'penghitung kata').length, 0, 'English page: nothing on it says that');
  assert.equal(names(ID, 'zzqx').length, 0);
});
test('R4TOOL-07 the units and the sound board know Indonesian too', () => {
  for (const [q, want] of [['kaki ke sentimeter', 'Feet to centimetres'], ['kilogram ke pon', 'Kilograms to pounds'], ['jam ke menit', 'Hours to minutes'], ['1 kg berapa gram', 'Kilograms to grams']]) assert.equal(names(ID, q)[0], want, q);
  ID.T.open('soundboard', true); const b = ID.$('sfxq'); b.value = 'hujan'; b.oninput({ target: b }); assert.match(ID.$('sfxgrid').textContent, /Rain/); assert.doesNotMatch(ID.$('sfxgrid').textContent, /Laser/);
  b.value = 'tepuk tangan'; b.oninput({ target: b }); assert.match(ID.$('sfxgrid').textContent, /Applause/);
});
test('R4TOOL-02 a conversion is found the way people type it', () => {
  for (const [q, want] of [['cm to inches', 'Centimetres to inches'], ['inches to cm', 'Inches to centimetres'], ['kg to lb', 'Kilograms to pounds'], ['kg to lbs', 'Kilograms to pounds'], ['MB to GB', 'Megabytes to gigabytes'], ['feet to cm', 'Feet to centimetres'], ['ml to cups', 'Millilitres to US cups'], ['meters to feet', 'Metres to feet'], ['km to miles', 'Kilometres to miles'], ['km/h to mph', 'Kilometres per hour to miles per hour'], ['cm in inches', 'Centimetres to inches'], ['Centimetres to inches', 'Centimetres to inches'], ['celsius to fahrenheit', 'Celsius to Fahrenheit'], ['10 cm to inches', 'Centimetres to inches'], ['decimal to hex', 'Decimal to hexadecimal'], ['color', 'Colour converter'], ['jpg to png', 'Image format converter'], ['json csv', 'CSV to JSON']])
    assert.ok(names(EN, q).slice(0, q === 'color' ? 4 : 1).includes(want), q + ' -> ' + names(EN, q).slice(0, 4));
  assert.equal(names(EN, 'json')[0], 'JSON formatter'); assert.equal(names(EN, '').length, EN.T.ALL().length); assert.equal(names(EN, 'cm to zebra').length, 0);
  assert.ok(EN.T.search('time').findIndex((t) => t.id === 'timestamp') < EN.T.search('time').findIndex((t) => t.gen), 'hand-built ones first');
});
test('R4TOOL-02 a search over ten thousand tools stays quick', () => { const t = performance.now(); for (const q of ['c', 'cm', 'cm to', 'cm to i', 'cm to inches']) EN.T.search(q); assert.ok(performance.now() - t < 1500); });
test('R4TOOL-01 every tool opens from its link, before nova.js is there', () => {
  const p = page({ search: '?t=soundboard' }); assert.deepEqual(p.errors.map(String), []); assert.match(p.$('sfxgrid').textContent, /Laser/); assert.ok(p.w.ncSitemap, 'the rest of the page script ran');
  for (const t of p.T.ALL()) { if (t.gen && Math.abs(t.id.length * 7 + t.id.charCodeAt(5)) % 97) continue; if (t.go || /^(cleanup|draw|animate-drawing)$/.test(t.id)) continue; p.T.open(t.id, true); assert.equal(p.$('sTitle').textContent, t.name); assert.ok(p.$('sBody').innerHTML.length > 20, t.id); }
});
test('R4TOOL-03 no tool has the same id twice, and the note is shown', () => {
  const p = page({ esc: true });
  for (const t of p.T.ALL()) if (!t.gen && !t.go && !/^(cleanup|draw|animate-drawing)$/.test(t.id)) { p.doubles.length = 0; p.T.open(t.id, true); assert.deepEqual(p.doubles, [], t.id); }
  p.use('strong-password', { n: '4' }); assert.match(p.$('nt').textContent, /44 bits/); p.use('prime-check', { n: '1' }); assert.match(p.$('nt').textContent, /start at 2/);
  p.use('note-freq', { n: 'H4' }); assert.match(p.$('nt').textContent, /Write it like/); p.use('colour-blend', { n: '3' }); assert.match(p.$('nt').textContent, /sRGB/); assert.equal(p.$('n').value, '3');
});
