/* The timeline's own rules, on the editor's real store with its real add-on scripts (no browser). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from './helpers/editor-store.mjs';
const near = (a, b, by = 1e-3) => Math.abs(a - b) <= by;
const pic = (e, at = 0, dur = 4) => { if (!e.S().assets.some((a) => a.id === 'p')) e.asset('p', 5, 'image'); e.S().addClipFromAsset('p', e.track('video'), at); const id = e.S().selectedClipId; e.S().updateClip(id, { start: at, duration: dur }); return id; };
const rows = (e, id, p = 'opacity') => JSON.parse(JSON.stringify(e.clip(id).keyframes[p].map((k) => [k.time, k.value])));

test('a fade survives its Opacity slider going to 0 and back (R5-06)', () => {
  for (const move of ['fadein', 'fadeout', 'shrink']) {
    const e = editor(), id = pic(e); e.w.NC_MOVES.run(move); const was = JSON.stringify(e.clip(id).keyframes);
    for (const v of [.7, .2, 0]) e.S().updateClipTransform(id, { opacity: v });
    assert.ok(rows(e, id).every((r) => r[1] === 0), 'at 0 nothing is seen');
    e.set({ clips: JSON.parse(JSON.stringify(e.S().clips)) });                     /* saved and opened again */
    for (const v of [.3, 1]) e.S().updateClipTransform(id, { opacity: v });
    assert.equal(JSON.stringify(e.clip(id).keyframes), was, move);
  }
});
test('and so do a zoom, a cut made at 0 and a fade added at 0', () => {
  const e = editor(), id = pic(e); e.w.NC_MOVES.run('pop'); const was = rows(e, id, 'scale');
  e.S().updateClipTransform(id, { scale: 0 }); e.S().updateClipTransform(id, { scale: 1 }); assert.deepEqual(rows(e, id, 'scale'), was);
  e.w.NC_MOVES.run('fadein'); e.S().updateClipTransform(id, { opacity: 0 }); e.S().splitClip(id, 2); const two = e.S().selectedClipId;
  for (const i of [id, two]) e.S().updateClipTransform(i, { opacity: 1 });
  assert.deepEqual([rows(e, id)[0][1], rows(e, id).at(-1)[1], rows(e, two)[0][1]], [0, 1, 1]);
  const f = editor(), b = pic(f); f.S().updateClipTransform(b, { opacity: 0 }); f.w.NC_MOVES.run('fadein'); assert.ok(rows(f, b).every((r) => r[1] === 0));
  f.S().updateClipTransform(b, { opacity: .5 }); assert.deepEqual(rows(f, b).map((r) => r[1]), [0, .5]);
});
test('a closing move stays at the end when the end is dragged (R5-23)', () => {
  for (const kind of ['image', 'video']) {
    const e = editor(); e.asset('a', 30, kind); e.S().addClipFromAsset('a', e.track('video'), 0); const id = e.S().selectedClipId; e.S().updateClip(id, { duration: 4 });
    e.w.NC_MOVES.run('fadeout'); assert.deepEqual(rows(e, id), [[0, 1], [3.55, 1], [4, 0]]);
    e.S().resizeClip(id, 0, 2.5); assert.deepEqual(rows(e, id), [[0, 1], [2.05, 1], [2.5, 0]], kind + ' shorter');
    for (const d of [2, 1, .3, .1, .8, 4]) e.S().resizeClip(id, 0, d);
    assert.deepEqual(rows(e, id), [[0, 1], [3.55, 1], [4, 0]], kind + ' very short and back');
    e.S().resizeClip(id, 0, 6); assert.deepEqual(rows(e, id), [[0, 1], [5.55, 1], [6, 0]], kind + ' longer');
    e.S().resizeClip(id, 1, 5); assert.deepEqual(rows(e, id).slice(1), [[4.55, 1], [5, 0]], kind + ' from the front');
  }
  const e = editor(), id = pic(e); e.w.NC_MOVES.run('shrink'); e.S().resizeClip(id, 0, 3); assert.deepEqual([rows(e, id, 'scale').at(-1)[0], rows(e, id).at(-1)[0], rows(e, id)[1][0]], [3, 3, 2.65]);
});
test('control: a fade in, and a zoom over the whole clip, are not moved by the end', () => {
  const e = editor(), id = pic(e); e.w.NC_MOVES.run('fadein'); e.w.NC_MOVES.run('zoomin'); const a = rows(e, id), b = rows(e, id, 'scale'); e.S().resizeClip(id, 0, 2.5); assert.deepEqual([rows(e, id), rows(e, id, 'scale')], [a, b]);
});
test('control: half opacity halves a fade, and a height still moves it', () => {
  const e = editor(), id = pic(e); e.w.NC_MOVES.run('fadein'); e.S().updateClipTransform(id, { opacity: .5 }); assert.deepEqual(rows(e, id).map((r) => r[1]), [0, .5]);
  e.w.NC_MOVES.run('drop'); const y = rows(e, id, 'positionY'); e.S().updateClipTransform(id, { positionY: .25 }); assert.deepEqual(rows(e, id, 'positionY').map((r, i) => +(r[1] - y[i][1]).toFixed(4)), y.map(() => .25));
});
