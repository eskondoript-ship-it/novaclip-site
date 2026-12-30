/* The sound of an export, on the real editor-export-offline.js with a small stand-in for Web Audio that keeps its
   rules: a source takes its samples once, a mix has the length it was asked for. (R4MED-01, -02, -04, -21, -22, -26) */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const file = (f) => readFileSync((process.env.SITE ? process.env.SITE + '/' : new URL('../', import.meta.url).pathname) + f, 'utf8'), SR = 48000;
class Buf { constructor(ch, n, sr) { this.numberOfChannels = ch; this.length = n; this.sampleRate = sr; this.duration = n / sr; this.d = Array.from({ length: ch }, () => new Float32Array(n)); } getChannelData(c) { return this.d[c]; } }
const param = (v) => ({ value: v, ev: [], setValueAtTime(x, t) { this.ev.push([0, x, t]); }, linearRampToValueAtTime(x, t) { this.ev.push([1, x, t]); } });
class Mix { constructor(ch, n, sr) { if (Mix.refuse) throw new Error('NotSupportedError'); this.n = n; this.sr = sr; this.src = []; this.destination = {}; }
  createBuffer(c, n, sr) { return new Buf(c, n, sr); }
  createGain() { return { gain: param(1), connect() {} }; }
  createBufferSource() { let b = null; const s = { playbackRate: param(1), connect(g) { s.to = g; }, start: (at, off = 0, take = Infinity) => { s.at = at; s.off = off; s.take = take; this.src.push(s); } };
    Object.defineProperty(s, 'buffer', { get: () => b, set: (v) => { if (b) throw new Error('InvalidStateError: buffer already set'); b = v; } }); return s; }
  decodeAudioData(ab) { const v = Mix.files[new TextDecoder().decode(new Uint8Array(ab, 16))]; return v ? Promise.resolve(v) : Promise.reject(new Error('EncodingError')); }
  startRendering() { const o = new Buf(2, this.n, this.sr); for (const s of this.src) { const r = s.playbackRate.value; for (let i = 0; i < this.n; i++) { const t = i / this.sr - s.at; if (t < -1e-9 || t * r >= s.take) continue; const j = Math.round((s.off + Math.max(0, t) * r) * this.sr); if (j >= s.buffer.length) continue; for (let c = 0; c < 2; c++) o.d[c][i] += s.buffer.getChannelData(Math.min(c, s.buffer.numberOfChannels - 1))[j]; } } return Promise.resolve(o); } }
const tone = (hz, secs, on = () => 1) => { const b = new Buf(1, SR * secs, SR); for (let i = 0; i < b.length; i++) b.d[0][i] = .5 * Math.sin(2 * Math.PI * hz * i / SR) * on(i / SR); return b; };
/* a minimal mp4: moov with one track of the kind given, and a name after it for the stand-in decoder */
const box = (t, ...k) => { const b = Buffer.concat(k); const h = Buffer.alloc(8); h.writeUInt32BE(b.length + 8); h.write(t, 4); return Buffer.concat([h, b]); };
function open(files, clips, kind = 'audio') {
  Mix.files = files; Mix.refuse = false; const said = [];
  const st = { clips: clips.map((c, i) => ({ id: 'c' + i, kind, trackId: 't', assetId: c.file, start: 0, volume: 1, ...c })), tracks: [{ id: 't' }], assets: Object.keys(files).map((id) => ({ id, name: id, kind, url: id })) };
  const w = { __ncStore: { getState: () => st, subscribe() {} }, OfflineAudioContext: Mix, addEventListener() {}, setTimeout: () => 0, clearTimeout() {}, performance: { now: () => 0 }, console, requestAnimationFrame: () => 0, localStorage: { getItem: () => null, setItem() {} }, said,
    document: { createElement: () => ({ style: {}, getContext: () => null }), addEventListener() {}, body: null }, HTMLCanvasElement: function () {}, HTMLMediaElement: function () {}, HTMLVideoElement: function () {}, TextEncoder, TextDecoder, Blob, DataView, Uint8Array, Float32Array, ArrayBuffer, Promise, navigator: { hardwareConcurrency: 4, userAgent: '' },
    fetch: async (u) => ({ arrayBuffer: async () => { const b = Buffer.concat([Buffer.alloc(16), Buffer.from(u)]); (files[u] && files[u].head || Buffer.alloc(0)).copy(b, 0, 0, 16); return new Uint8Array(b).buffer; } }) };
  w.window = w; w.globalThis = w; vm.createContext(w); vm.runInContext(file('late-sound.js'), w); vm.runInContext(file('editor-export-offline.js'), w); return w;
}
const level = (b, hz, from, to) => { let s = 0, c = 0, n = 0; for (let i = Math.round(from * SR); i < Math.round(to * SR); i++, n++) { s += b.d[0][i] * Math.sin(2 * Math.PI * hz * i / SR); c += b.d[0][i] * Math.cos(2 * Math.PI * hz * i / SR); } return 2 * Math.hypot(s, c) / n; };
const first = (b) => b.d[0].findIndex((x) => Math.abs(x) > .1) / SR;
const mix = async (w, secs) => { const rows = await w.NC_EXPORT_OFFLINE._sound.rows(), p = rows.length ? await w.NC_EXPORT_OFFLINE._sound.piece(rows, 0, secs) : null; return p ? p.buf : new Buf(2, SR * secs, SR); };

test('R4MED-01: a reversed sound clip is heard, and backwards', async () => {
  const song = tone(440, 4, (t) => (t >= 1 && t < 1.5 ? 1 : 0));
  assert.ok(Math.abs(first(await mix(open({ song }, [{ file: 'song', duration: 4 }]), 4)) - 1) < .01, 'control: forwards it starts at 1 s');
  const b = await mix(open({ song }, [{ file: 'song', duration: 4, speed: { rate: 1, reverse: true } }]), 4);
  assert.ok(Math.abs(first(b) - 2.5) < .01, 'starts at ' + first(b)); assert.ok(level(b, 440, 2.6, 2.9) > .4);
});
test('R4MED-02: sound shorter than the picture stays with the picture when reversed', async () => {
  const s = tone(440, 4, (t) => (t >= 2 && t < 2.1 ? 1 : 0));                        /* a beep 2 s into a 6 s clip */
  const b = await mix(open({ s }, [{ file: 's', duration: 6, speed: { rate: 1, reverse: true } }]), 6);
  assert.ok(Math.abs(first(b) - 3.9) < .02, 'the beep is at ' + first(b));
});
test('R4MED-21: a faster or slower clip keeps its pitch and its length', async () => {
  for (const rate of [2, .5, 1.3]) {
    const b = await mix(open({ a: tone(440, 8) }, [{ file: 'a', duration: 3, speed: { rate } }]), 4);
    assert.ok(level(b, 440, .2, 2.8) > .4, rate + 'x: 440 Hz is at ' + level(b, 440, .2, 2.8).toFixed(2)); assert.ok(level(b, 440 * rate, .2, 2.8) < .05);
    assert.ok(Math.abs(b.d[0].findLastIndex((x) => Math.abs(x) > .1) / SR - 3) < .02);
  }
  /* the timing: a beep 4 s into the file is 2 s into a clip at 2x */
  const b = await mix(open({ a: tone(440, 8, (t) => (t >= 4 && t < 4.4 ? 1 : 0)) }, [{ file: 'a', duration: 4, speed: { rate: 2 } }]), 4);
  assert.ok(Math.abs(first(b) - 2) < .025, 'the beep is at ' + first(b));
});
test('R4MED-04: sound that could not be read is not the same as no sound', async () => {
  const moov = Buffer.concat([Buffer.from([0, 0, 0, 16]), Buffer.from('ftypisom'), Buffer.alloc(4)]);
  let w = open({ gone: null }, [{ file: 'gone', duration: 2 }]); let r = await w.NC_EXPORT_OFFLINE._sound.prepare(false);
  assert.ok(r.failed, 'an unreadable song: ' + JSON.stringify(r)); assert.match(r.failed, /gone/);
  w = open({ film: { head: moov, length: 0 } }, [{ file: 'film', duration: 2 }], 'video'); Mix.files = {}; r = await w.NC_EXPORT_OFFLINE._sound.prepare(false);
  assert.ok(r.none, 'control: a film nobody can say has sound is a silent film');
  w = open({ a: tone(440, 2) }, [{ file: 'a', duration: 2 }]); Mix.refuse = true; r = await w.NC_EXPORT_OFFLINE._sound.prepare(false); assert.ok(r.failed, 'a mix that is refused: ' + JSON.stringify(r)); Mix.refuse = false;
});
test('R4MED-04: the file says whether it has a sound track', () => {
  const w = open({}, []), u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
  const trak = (k) => box('trak', box('tkhd', Buffer.alloc(84)), box('mdia', box('mdhd', Buffer.alloc(12), u32(48000), Buffer.alloc(8)), box('hdlr', Buffer.alloc(8), Buffer.from(k), Buffer.alloc(12))));
  const mp4 = (...k) => new Uint8Array(Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', box('mvhd', Buffer.alloc(12), u32(1000), Buffer.alloc(80)), ...k.map(trak))])).buffer;
  assert.equal(w.ncHasSound(mp4('vide')), false); assert.equal(w.ncHasSound(mp4('vide', 'soun')), true); assert.equal(w.ncHasSound(new Uint8Array(64).buffer), null); assert.equal(w.ncSoundOffset(mp4('vide')), 0);
});
test('R4MED-22: the H.264 level allows the frame rate, and is never lowered', () => {
  const src = file('editor-export-offline.js'), a = src.indexOf('  function levelFor('), b = src.indexOf('  /* THE CODEC BOX', a);
  assert.ok(a > 0, 'the level is worked out from the size alone');
  const { levelFor, honestLevel } = new Function(src.slice(a, b) + ';return { levelFor, honestLevel };')();
  assert.deepEqual([[1920, 1080, 30], [1920, 1080, 60], [854, 480, 120], [1280, 720, 60], [2560, 1440, 60], [3840, 2160, 60]].map((x) => levelFor(...x)), [40, 42, 32, 32, 51, 52]);
  const meta = { decoderConfig: { codec: 'avc1.640028', description: new Uint8Array([1, 100, 0, 40, 255, 225, 0, 5, 0x67, 100, 0, 40, 9, 1, 0, 2, 0x68, 1]).buffer } };
  const out = [...new Uint8Array(honestLevel(meta, 1920, 1080, 60).decoderConfig.description)]; assert.equal(out[3], 42); assert.equal(out[11], 42); assert.equal(out[12], 9);
  assert.equal(honestLevel(meta, 640, 360, 30), meta);
});
