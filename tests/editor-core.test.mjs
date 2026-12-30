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
/* a 20 second video, cut twice at times that are not whole, the middle taken out */
const cuts = (a = 3.33333, b = 7.77777) => { const e = editor(); e.asset('v'); e.S().addClipFromAsset('v', e.track('video'), 0); e.S().splitClip(e.S().clips[0].id, a); e.S().splitClip(e.S().selectedClipId, b); const l = e.S().clips.slice().sort((x, y) => x.start - y.start); e.S().deleteClip(l[1].id); return [e, l[0].id, l[2].id]; };
test('Duplicate and Speed never put a clip on another after a cut (R4CORE-01)', () => {
  for (const [a, b] of [[3.33333, 7.77777], [3, 7], [1.23456, 9.87654]]) {
    const [e, one] = cuts(a, b); assert.deepEqual(e.over(), [], 'the join itself'); e.S().duplicateClip(one); assert.deepEqual(e.over(), [], 'duplicate ' + a);
    const [f, two] = cuts(a, b); f.S().updateClipSpeed(two, { rate: .5 }); assert.deepEqual(f.over(), [], 'speed ' + a); f.S().updateClipSpeed(two, { rate: 2 }); assert.deepEqual(f.over(), []);
    const o = f.S().clips.slice().sort((x, y) => x.start - y.start); assert.ok(near(o[1].start, o[0].duration), 'and no hole either');
  }
  /* a project saved with the old rounding: the second clip 0.33 ms too early */
  for (const act of ['duplicateClip', 'updateClipSpeed']) { const [e, one, far] = cuts(); e.S().updateClip(far, { start: 3.333 }); e.S()[act](one, { rate: .5 }); assert.deepEqual(e.over(5e-4), [], act + ' on an old project'); }
  let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, bad = [];
  for (let k = 0; k < 60; k++) { const a = 1 + rnd() * 8, b = a + .2 + rnd() * 9; for (const act of ['duplicateClip', 'updateClipSpeed']) { const [e, one] = cuts(a, b); e.S()[act](one, { rate: .5 }); if (e.over().length) bad.push([act, a, b]); } }
  assert.deepEqual(bad, []);
});
const lane = (e) => JSON.parse(JSON.stringify(e.S().clips.filter((c) => c.trackId === e.track('video')).sort((a, b) => a.start - b.start).map((c) => [c.name, c.start])));
test('Add to timeline takes the first free place, for pictures too (R4CORE-13)', () => {
  const e = editor(), V = e.track('video'), add = (id, at = 0) => e.S().addClipFromAsset(id, V, at); e.asset('v'); for (const i of ['a', 'b', 'c']) e.asset(i, 5, 'image');
  add('a'); add('b'); add('c'); assert.deepEqual(lane(e), [['a', 0], ['b', 5], ['c', 10]], 'a slideshow');
  const f = editor(), W = f.track('video'); f.asset('v'); f.asset('a', 5, 'image'); f.S().addClipFromAsset('v', W, 0); f.S().addClipFromAsset('a', W, 20.1); f.S().addClipFromAsset('v', W, 0); assert.deepEqual(lane(f), [['v', 0], ['a', 20], ['v', 25]], 'a second video goes behind the picture');
  const g = editor(), X = g.track('video'); g.asset('a', 5, 'image'); for (const at of [0, 12, 30]) g.S().addClipFromAsset('a', X, at); g.S().addClipFromAsset('a', X, 2); assert.deepEqual(lane(g).map((x) => x[1]), [0, 5, 12, 30], 'the first gap it fits in'); g.S().undo(); assert.equal(g.S().clips.length, 3, 'one step to undo');
});
test('control: where there is room it goes where it was put, and a meme still lies over the video', () => {
  const e = editor(), V = e.track('video'); e.asset('v'); e.asset('a', 5, 'image'); e.S().addClipFromAsset('a', V, 7); assert.deepEqual(lane(e), [['a', 7]]);
  const f = editor(); f.asset('v'); f.asset('meme_1', 5, 'image'); f.S().addTrack('video'); f.S().addClipFromAsset('v', f.track('video'), 0); f.S().addClipFromAsset('meme_1', f.track('video'), 3); const m = f.S().clips[1]; assert.equal(m.start, 3); assert.notEqual(m.trackId, f.track('video'));
});
test('a clip that is unfrozen is no longer than its film (R4CORE-14)', () => {
  const e = editor(), V = e.track('video'); e.asset('v'); e.S().addClipFromAsset('v', V, 0); const id = e.S().clips[0].id; e.S().updateClipSpeed(id, { freezeFrame: true }); e.S().resizeClip(id, 0, 60); assert.equal(e.clip(id).duration, 60, 'control: a held frame can be any length');
  e.S().updateClipSpeed(id, { freezeFrame: false }); assert.equal(e.clip(id).duration, 20); e.S().updateClipSpeed(id, { freezeFrame: true }); e.S().updateClipSpeed(id, { freezeFrame: false }); assert.equal(e.clip(id).duration, 20);
});
test('Undo leaves the project name alone, and takes back a new shape (R4CORE-15)', () => {
  const e = editor(), id = pic(e); e.run(2000); e.S().updateSettings({ name: 'Skate edit' }); e.S().undo(); assert.equal(e.S().settings.name, 'Skate edit'); e.S().redo(); assert.equal(e.S().settings.name, 'Skate edit'); assert.ok(id);
  e.press('click', () => e.S().updateSettings({ width: 1080, height: 1920 })); e.S().undo(); assert.deepEqual([e.S().settings.width, e.S().clips.length], [1920, 1], 'the shape, and only the shape'); e.S().redo(); assert.equal(e.S().settings.width, 1080);
});
test('control: half opacity halves a fade, and a height still moves it', () => {
  const e = editor(), id = pic(e); e.w.NC_MOVES.run('fadein'); e.S().updateClipTransform(id, { opacity: .5 }); assert.deepEqual(rows(e, id).map((r) => r[1]), [0, .5]);
  e.w.NC_MOVES.run('drop'); const y = rows(e, id, 'positionY'); e.S().updateClipTransform(id, { positionY: .25 }); assert.deepEqual(rows(e, id, 'positionY').map((r, i) => +(r[1] - y[i][1]).toFixed(4)), y.map(() => .25));
});
