/* The site as a whole: search texts, addresses, wording and small page faults (R4SITE). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8'), pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
test('R4SITE-06 the home page advertises what is there', () => {
  const h = read('index.html'), n = read('nova.js');
  assert.doesNotMatch(h, /channel your size|sized to your channel|win a duel|ganha um duelo|gagne un duel|Duell gewinnen|دوئل/);
  const lines = new Function('return ' + /const linesByLang = (\{[\s\S]*?\n\});/.exec(h)[1])(); assert.deepEqual(Object.keys(lines), ['en', 'pt', 'fr', 'de', 'fa']); for (const l of Object.values(lines)) assert.equal(l.length, 5);
  assert.match(h, /data-count='4'>0<\/div><div class='stat-label' data-t='st_games'/); assert.match(h, /data-count='10' data-suffix='K\+'>0<\/div><div class='stat-label' data-t='st_tools'/);
  for (const g of ['typing', 'flap', 'reaction', 'aim']) assert.ok(pages.includes(g + '.html')); assert.match(read('game.html'), /name='description' content='[^']*four/);
  const row = /^ {2}rw2_d: (\{.*\}),$/m.exec(n)[1], w = new Function('return ' + row)(); assert.equal(Object.keys(w).length, 20);
  assert.doesNotMatch(row + h + n, /Reviewed by a coach|a coach checks it|教练审核|Ditinjau pelatih|Revisto por um coach|von einem Coach|huấn luyện viên xem|наставником перед/);
});
