/* REVERSE AGAIN AFTER THE REVERSED FILE WAS REMOVED (EDIT-12): the page froze for good. On the real add-ons, with a
   sound, because node has no video encoder; the path is the same. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from './helpers/editor-store.mjs';
const make = () => { const e = editor(undefined, { fetch: async () => ({ blob: async () => ({ size: 9, arrayBuffer: async () => new ArrayBuffer(8) }) }), OfflineAudioContext: class {}, File: class { constructor(p, n) { this.name = n; } }, URL: { createObjectURL: () => 'blob:x' + Math.random(), revokeObjectURL() {} },
  ncDecodeSound: async () => ({ sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(2000) }) });
  e.asset('song', 10, 'audio'); e.press('pointerdown', () => {}); return e; };
const settle = async (e) => { for (let i = 0; i < 30; i++) { await new Promise((r) => setImmediate(r)); e.press('x', () => {}); } };
const add = (e, at = 0) => { e.S().addClipFromAsset('song', e.track('audio'), at); return e.S().selectedClipId; };
const copies = (e) => e.S().assets.filter((a) => /reversed/.test(a.name)), good = (e) => e.S().clips.every((c) => c.ncRev && copies(e).some((a) => a.id === c.assetId));

test('the copy is made again, and two clips of one stretch share it', async () => {
  const e = make(); e.S().updateClipSpeed(add(e), { reverse: true }); await settle(e); assert.ok(good(e) && copies(e).length === 1, 'control: reversed once');
  const gone = copies(e)[0].id; e.S().removeAsset(gone); assert.equal(e.S().clips.length, 0);
  e.S().updateClipSpeed(add(e), { reverse: true }); await settle(e); assert.ok(good(e) && e.S().clips.length === 1 && copies(e).length === 1 && copies(e)[0].id !== gone);
  e.S().updateClipSpeed(add(e, 20), { reverse: true }); await settle(e); assert.ok(good(e) && e.S().clips.length === 2 && copies(e).length === 1, 'the copy that is there is used again');
});
test('Undo after removing the copy', async () => {
  const e = make(); e.S().updateClipSpeed(add(e), { reverse: true }); await settle(e); e.S().removeAsset(copies(e)[0].id); e.S().undo(); await settle(e); assert.ok(good(e) && e.S().clips.length === 1);
});
test('a copy that keeps disappearing is given up with a message, not tried for ever', async () => {
  const e = make(), said = []; let n = 0; e.w.__ncStore.subscribe((s) => { if (copies(e).length && n < 50) { n++; e.set({ assets: s.assets.filter((a) => !/reversed/.test(a.name)) }); } });
  e.S().updateClipSpeed(add(e), { reverse: true }); await settle(e); assert.ok(n >= 1 && n < 6, 'tries: ' + n); assert.ok(e.S().clips.length === 1 && !e.S().clips[0].speed.reverse && e.S().clips[0].assetId === 'song');
});
