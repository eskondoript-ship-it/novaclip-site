/* No sound effect is many times louder than the rest ("WhatsApp button" was 12 dB over, two others 24 dB).
   Needs ffmpeg; without it the test says so and passes.   node --test tests/sfx-loudness.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const DIR = new URL('..', import.meta.url).pathname, have = spawnSync('ffmpeg', ['-version']).status === 0;
const lufs = (f) => { const o = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', DIR + f, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.slice(-500); const m = /I:\s+(-?[\d.]+) LUFS/.exec(o); return m ? +m[1] : NaN; };
test('sound effects are all at a level somebody can leave the volume at', { skip: have ? false : 'ffmpeg is not installed here' }, () => {
  const files = readdirSync(DIR).filter((f) => /^sfx-.*\.mp3$/.test(f)); assert.ok(files.length >= 60, 'control: the sounds are there');
  const all = files.map((f) => [f, lufs(f)]); assert.ok(all.every((x) => Number.isFinite(x[1])), 'control: every one was measured');
  assert.ok(all.some((x) => x[1] < -13 && x[1] > -16), 'control: the measure reads ordinary sounds as ordinary');
  assert.deepEqual(all.filter((x) => x[1] > -11.5).map((x) => x[0] + ' ' + x[1]), []);
});
