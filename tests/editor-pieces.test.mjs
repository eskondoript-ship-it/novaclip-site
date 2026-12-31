/* CUTS AND TOOLS ON THE REAL STORE (EDIT-19, 27, 28, 30, 32): what is left of a clip's movement, its soft ends, its
   place in the film, and how many times Undo has to be pressed. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from './helpers/editor-store.mjs';
const make = () => { const e = editor(['editor-moves.js', 'editor-core.js', 'editor-tidy.js', 'editor-edits.js']); e.asset('film'); e.asset('two'); e.press('pointerdown', () => {}); return e; };
const put = (e, id = 'film', at = 0, len = 6) => { e.S().addClipFromAsset(id, e.track('video'), at); const c = e.S().selectedClipId; e.S().resizeClip(c, at, len); return c; };
const change = (e, id, x) => e.set({ clips: e.S().clips.map((c) => c.id === id ? { ...c, ...x } : c) });
const row = (e) => e.S().clips.filter((c) => c.kind === 'video').sort((a, b) => a.start - b.start);
const ease = { linear: {}, easeIn: {}, easeOut: {}, easeInOut: {}, bezier: { bezier: { cp1x: .2, cp1y: 1.6, cp2x: .7, cp2y: -.4 } } };

test('EDIT-19 a cut cannot be seen in any easing, also cut twice, saved and undone', () => {
  for (const [name, more] of Object.entries(ease)) for (const cuts of [[1], [.6, 1.7], [.31, 1.0]]) {
    const e = make(), id = put(e, 'film', 0, 3), kt = e.w.__bundle.kt; change(e, id, { keyframes: { scale: [{ id: 'a', time: .2, value: 1, easing: 'linear' }, { id: 'b', time: 2.1, value: 2, easing: name, ...more }, { id: 'c', time: 2.6, value: 1.4, easing: 'easeOut' }] } });
    const old = structuredClone(e.clip(id).keyframes.scale), at = (t) => { const c = row(e).find((c) => t >= c.start - 1e-9 && t < c.start + c.duration); return kt(JSON.parse(JSON.stringify(c.keyframes.scale)), t - c.start, 1); };
    for (const t of cuts) e.press('keydown', () => e.S().splitClip(row(e).at(-1).id, t)); assert.equal(row(e).length, cuts.length + 1);
    for (let t = .01; t < 3; t += .037) assert.ok(Math.abs(at(t) - kt(old, t, 1)) < .004, `${name} cut at ${cuts}, moment ${t.toFixed(2)}: ${at(t)} is not ${kt(old, t, 1)}`);
    for (const t of cuts) e.S().undo(); assert.deepEqual(JSON.parse(JSON.stringify(e.clip(id).keyframes.scale)), JSON.parse(JSON.stringify(old)));
  }
});
test('EDIT-19 the ready-made moves, and a piece played backwards', () => {
  const e = make(), M = e.w.NC_MOVES, kt = e.w.__bundle.kt;
  const keys = { scale: [{ id: 'a', time: 0, value: 1, easing: 'linear' }, { id: 'b', time: 2, value: 2, easing: 'easeInOut' }] }, half = M._slice(keys, .3, 1.4), back = M._mirror(half, 1.1);
  for (let t = 0; t <= 1.1; t += .05) { assert.ok(Math.abs(kt(half.scale, t, 1) - kt(keys.scale, t + .3, 1)) < .004); assert.ok(Math.abs(kt(back.scale, 1.1 - t, 1) - kt(half.scale, t, 1)) < .004, 'backwards at ' + t); }
});
test('EDIT-27 speed ramps, zoom reverse and rewind are soft at the clip\'s own ends only', () => {
  for (const id of ['ramp_up', 'ramp_down', 'velocity', 'zoomrev', 'boomerang']) for (const f of [.5, 0]) {
    const e = make(), c = put(e); change(e, c, { fadeIn: f, fadeOut: f }); e.set({ playhead: 2, selectedClipId: c }); e.w.NC_MOVES.run(id); const l = row(e); assert.ok(l.length > 1, id);
    l.forEach((x, i) => { assert.equal((x.fadeIn || 0) > 0, f > 0 && i === 0, `${id} piece ${i} fades in ${x.fadeIn}`); assert.equal((x.fadeOut || 0) > 0, f > 0 && i === l.length - 1, `${id} piece ${i} fades out ${x.fadeOut}`); });
  }
});
test('EDIT-28 a title is not a half, and one video is not two', () => {
  const e = make(), a = put(e, 'film', 0, 4), b = put(e, 'two', 4, 4); e.S().addTextClip(e.track('text'), 0); const t = e.S().selectedClipId; e.set({ selectedClipId: a });
  const r = e.w.NC_EDITS.build({}); assert.ok(r.ok); assert.deepEqual([r.top, r.bottom], [a, b]); assert.equal(e.clip(b).start, 0); assert.equal(e.S().tracks.find((x) => x.id === e.clip(t).trackId).kind, 'text');
  const o = make(); put(o); o.S().addTextClip(o.track('text'), 0); const no = o.w.NC_EDITS.build({}); assert.ok(!no.ok && /two clips/.test(no.why), JSON.stringify(no));
});
test('EDIT-32 the split with two lines is one press of Undo', () => {
  for (const lines of [{ topText: 'ONE' }, { topText: 'ONE', bottomText: 'TWO' }]) { const e = make(); put(e, 'film', 0, 4); put(e, 'two', 4, 4); const was = JSON.stringify(e.S().clips), n = e.S().past.length;
    e.press('click', () => assert.ok(e.w.NC_EDITS.build(lines).ok)); assert.equal(e.S().clips.filter((c) => c.kind === 'text').length, Object.keys(lines).length); assert.equal(e.S().past.length, n + 1); e.S().undo(); assert.equal(JSON.stringify(e.S().clips), was); }
});

/* a clip whose reversed copy is not there yet: which moments of the film play, in order */
const sound = () => { let go; const gate = new Promise((r) => { go = r; }); const e = editor(undefined, { fetch: async () => { await gate; return { blob: async () => ({ size: 9, arrayBuffer: async () => new ArrayBuffer(8) }) }; }, OfflineAudioContext: class {}, File: class { constructor(p, n) { this.name = n; } }, URL: { createObjectURL: () => 'blob:x' + Math.random(), revokeObjectURL() {} },
  ncDecodeSound: async () => ({ sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(2000) }) }); e.asset('song', 20, 'audio'); e.press('pointerdown', () => {});
  e.S().addClipFromAsset('song', e.track('audio'), 0); const id = e.S().selectedClipId; e.S().resizeClip(id, 0, 8); change(e, id, { sourceStart: 2 });
  const settle = async () => { for (let i = 0; i < 40; i++) { await new Promise((r) => setImmediate(r)); e.press('x', () => {}); } }; return { e, id, go, settle }; };
const plays = (e) => e.S().clips.slice().sort((a, b) => a.start - b.start).map((c) => { const r = c.speed.rate || 1, k = c.ncRev; assert.ok(k, 'reversed'); return [k.to - c.sourceStart, k.to - c.sourceStart - c.duration * r].map((x) => +x.toFixed(2)); });
for (const rate of [1, 2]) test('EDIT-30 cut and trimmed while it is being reversed, at speed ' + rate, async () => {
  const acts = { cut: [(e, id) => e.S().splitClip(id, 3), [[10, 7], [7, 2]], [[18, 12], [12, 2]]], 'left edge': [(e, id) => e.S().resizeClip(id, 1, 7), [[9, 2]], [[16, 2]]], 'right edge': [(e, id) => e.S().resizeClip(id, 0, 6), [[10, 4]], [[18, 6]]] };
  for (const [name, [act, one, two]] of Object.entries(acts)) for (const early of [true, false]) {
    const { e, id, go, settle } = sound(); change(e, id, { speed: { ...e.clip(id).speed, rate, reverse: true } }); e.press('x', () => {}); if (!early) { go(); await settle(); }
    e.press('keydown', () => act(e, e.S().clips[0].id)); go(); await settle(); assert.deepEqual(JSON.parse(JSON.stringify(plays(e))), rate === 1 ? one : two, `${name}, ${early ? 'during' : 'after'}`);
    const rev = e.S().assets.filter((a) => a.ncReversedOf); assert.ok(rev.every((a) => e.S().clips.some((c) => c.assetId === a.id)), name + ': no copy that nothing uses');
  }
});
