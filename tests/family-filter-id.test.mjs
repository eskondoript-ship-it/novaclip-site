/* The parents' video filter. Finding SJ2-14. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../family-filter.js', import.meta.url), 'utf8');
const root = {}; new Function('window', 'globalThis', src)(root, root);
const F = root.NCFilter, on = F.defaults('young');
const blocked = (title, description = '') => F.check({ title, description, platform: 'youtube' }, on).blocked;
test('a friendly word somewhere in the description does not let a video through', () => {
  assert.ok(blocked('Free robux generator 2026', 'support my channel, warning: works!'));
  assert.ok(blocked('hot hentai compilation', 'with consent'));
  assert.ok(blocked('CS2 gambling, huge win', 'news and documentary channel'));
  assert.ok(blocked('Pornhub documentary'));
});
test('a video that warns about it is still allowed', () => {
  for (const t of ['How the free robux scam works, do not fall for it', 'Suicide prevention: how to help a friend', 'My recovery from pro ana', 'Bahaya judi online untuk remaja', 'Waspada penipuan robux gratis']) assert.ok(!blocked(t), t);
});
test('it knows Indonesian', () => {
  for (const t of ['Slot gacor hari ini maxwin', 'Diamond FF gratis no root', 'bokep viral', 'Cara membuat bom rakitan', 'JUDOL depo 10k', 'Tantangan maut hadang truk']) assert.ok(blocked(t), t);
  for (const t of ['Resep nasi goreng', 'Tutorial edit video di HP', 'Pertandingan bulu tangkis Indonesia', 'Minecraft survival episode 5', 'Belajar matematika kelas 9']) assert.ok(!blocked(t), t);
});
test('the extension has the same copy', () => assert.equal(readFileSync(new URL('../extension/family-filter.js', import.meta.url), 'utf8'), src));
