/* BEATS (EDIT-15): "once a bar" stays on the bar through a fill, a rest and a hi-hat. Real sound samples through the
   real finder.   */
import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from './helpers/editor-store.mjs';
const B = editor(['editor-core.js', 'beats.js']).w.NC_BEATS, SR = 8000;
const song = (hits, dur = 30) => { const d = new Float32Array(SR * dur); let x = 7; const rnd = () => (x = x * 16807 % 2147483647) / 1073741824 - 1; for (const [t, v] of hits) for (let i = 0; i < SR * .06; i++) { const k = Math.round(t * SR) + i; if (k < d.length) d[k] += v * rnd() * Math.exp(-i / (SR * .015)); } return { length: d.length, sampleRate: SR, numberOfChannels: 1, getChannelData: () => d }; };
const kicks = Array.from({ length: 59 }, (_, i) => [.5 + i * .5, 1]);
const find = (hits, n, dur) => { const all = B.onsets(B.energy(song(hits, dur)), .5), t = B.tempo(all); return { all, t, got: B.every ? B.every(all, t, n) : all.filter((_, i) => i % n === 0) }; };
const off = (got, bar, from = .5) => got.filter((x) => { const r = (((x - from) % bar) + bar) % bar; return Math.min(r, bar - r) > .07; });
for (const [what, hits] of [['only kicks', kicks], ['one hit more', [...kicks, [5.25, 1]]], ['one kick left out', kicks.filter((k) => k[0] !== 6.5)], ['three in a row left out', kicks.filter((k) => k[0] < 10 || k[0] > 11)],
  ['a soft hi-hat between', [...kicks, ...kicks.map(([t]) => [t + .25, .3])]], ['a hi-hat first', [[.25, .3], ...kicks, ...kicks.map(([t]) => [t + .25, .3])]], ['fills everywhere', [...kicks, ...[3, 7, 11, 15, 19, 23].flatMap((t) => [[t + .25, 1], [t + 1.25, .8]])]]])
  test('120 bpm, ' + what, () => { for (const n of [2, 4, 8]) { const { got } = find(hits, n); assert.deepEqual(off([...got], n * .5, got[0]), [], n + ': ' + [...got]); assert.deepEqual(off([...got], .5), [], 'on a kick'); assert.ok(Math.abs(got.length - 59 / n) <= 1, n + ' -> ' + got.length); } });
test('a song that slows down is followed', () => { const l = []; let t = .5, g = .5; while (t < 29) { l.push([t, 1]); t += g; g *= 1.004; } l.splice(9, 1); const { got } = find(l, 4); assert.ok(got.length >= Math.floor(l.length / 4)); const all = []; t = .5; g = .5; for (let i = 0; i < 60; i++) { all.push(t); t += g; g *= 1.004; } assert.deepEqual([...got].filter((x) => { const k = all.findIndex((y) => Math.abs(y - x) < .07); return k < 0 || k % 4; }), []); });
test('control: no steady beat, or every beat, counts the hits as before', () => { const l = [.5, 1.7, 2.1, 4, 4.4, 7.7, 8.1, 9, 12].map((t) => [t, 1]), r = find(l, 2); assert.deepEqual([...r.got], [...r.all].filter((_, i) => i % 2 === 0)); assert.deepEqual([...find(kicks, 1).got].length, 59); if (B.every) assert.deepEqual([...B.every([1, 2, 3], null, 2)], [1, 3]); });
