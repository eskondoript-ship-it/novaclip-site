/* Sound and export in the running editor (R4MED).   node tests/browser/fxmed-media.cjs [part,part]
   song: Reverse on a sound clip is heard in the preview too.   dead: an encoder that dies is noticed at once. */
const { open } = require('./edit-rig.cjs'), only = (process.argv[2] || '').split(',').filter(Boolean); let bad = 0;
const say = (ok, name, got) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); };
const T = {
  song: async ({ p }) => {
    const o = await p.evaluate(async () => {
      const sr = 48000, n = sr * 4, dv = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, s) => { for (let i = 0; i < 4; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
      str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
      for (let i = sr; i < sr * 1.5; i++) dv.setInt16(44 + i * 2, 12000 * Math.sin(i * .06), true);                 /* a beep at 1.0 s */
      S().addAssets([{ id: 'beep', name: 'beep.wav', kind: 'audio', url: URL.createObjectURL(new Blob([dv.buffer], { type: 'audio/wav' })), duration: 4, thumbnail: '', createdAt: Date.now() }]);
      S().addClipFromAsset('beep', S().tracks.filter((t) => t.kind === 'audio')[0].id, 0); const id = S().clips[S().clips.length - 1].id;
      const heard = async () => { const c = S().clips.filter((c) => c.kind === 'audio')[0], a = S().assets.filter((a) => a.id === c.assetId)[0], b = await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await (await fetch(a.url)).arrayBuffer()), d = b.getChannelData(0); return { at: +(d.findIndex((v) => Math.abs(v) > .1) / 48000).toFixed(2), secs: +b.duration.toFixed(2), kind: a.kind }; };
      const before = await heard(); S().updateClip(id, { speed: { ...S().clips.filter((c) => c.id === id)[0].speed, reverse: true } });
      for (let i = 0; i < 40 && !S().clips.some((c) => c.ncRev); i++) await new Promise((r) => setTimeout(r, 100));
      const after = await heard(), c = S().clips.filter((c) => c.kind === 'audio')[0]; S().updateClip(c.id, { speed: { ...c.speed, reverse: false } }); await new Promise((r) => setTimeout(r, 200));
      const off = await heard(); window.__ncStore.setState({ clips: [] }); return { before, after, off };
    });
    say(o.before.at === 1 && o.after.at === 2.5 && o.after.secs === 4 && o.after.kind === 'audio' && o.off.at === 1, 'a reversed sound clip plays backwards in the editor, and forwards again after', o);
  },
  voice: async ({ p }) => {
    const o = await p.evaluate(async () => {
      const z = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}; __ncStore.setState({ clips: [], assets: [] }); S().addAssets([{ id: 'talk', name: 'talk.wav', kind: 'audio', url: wav(6, (t) => (t % 1 < .3 ? Math.sin(t * 2600) * .4 : 0)), duration: 6, thumbnail: '', createdAt: 1 }]);
      const at = S().tracks.filter((t) => t.kind === 'audio')[0].id; S().addClipFromAsset('talk', at, 0); const a = S().clips[0].id; S().updateClip(a, { start: 1, sourceStart: 3, duration: 1.5, speed: { ...S().clips[0].speed, rate: 2 } }); S().setPlayhead(3);
      let decoded = 0; const real = window.ncDecodeSound; window.ncDecodeSound = function () { decoded++; return real.apply(this, arguments); };
      const q = (id) => document.getElementById(id), done = async () => { for (let i = 0; i < 100 && q('ncVcAdd').disabled; i++) await z(100); for (let i = 0; i < 100 && q('ncVcGo').disabled; i++) await z(100); };
      __ncOpenVoice(); q('ncVcUse').click(); for (let i = 0; i < 50 && q('ncVcGo').disabled; i++) await z(100); out.late = decoded; window.ncDecodeSound = real; const pick = (n) => [...document.querySelectorAll('#ncVcVoices [data-v]')].filter((b) => new RegExp(n, 'i').test(b.textContent))[0];
      pick('cave').click(); q('ncVcGo').click(); await done(); pick('ghost').click(); const past = S().past.length; q('ncVcAdd').click(); await z(100); out.steps = S().past.length - past;
      const old = S().clips.find((c) => c.id === a), n = S().clips.find((c) => c.id !== a), as = S().assets.find((x) => n && x.id === n.assetId); out.old = old.volume; out.neu = n && { start: n.start, from: n.sourceStart, dur: n.duration, vol: n.volume, rate: n.speed.rate }; out.name = as && as.name; out.secs = as && +as.duration.toFixed(2);
      q('ncVcGo').click(); await z(100); await done(); q('ncVcAdd').click(); await z(100); out.again = S().clips.length; S().undo(); S().undo(); out.undone = [S().clips.length, S().clips[0].volume];
      let track = { stopped: false, stop() { this.stopped = true; } }, answer; Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: () => new Promise((r) => { answer = r; }) }); let rec = 0; const MR = window.MediaRecorder; window.MediaRecorder = function () { rec++; return { start() {}, stop() {} }; }; window.MediaRecorder.isTypeSupported = () => true;
      q('ncVcRec').click(); q('ncVcX').click(); answer({ getTracks: () => [track] }); await z(100); out.mic = [track.stopped, rec]; window.MediaRecorder = MR; return out;
    });
    say(o.old === 0 && o.neu && o.neu.start === 1 && o.neu.from === 3 && o.neu.vol === 1 && o.neu.rate === 2 && o.steps === 1 && o.undone.join() === '1,1', 'R4MED-05 the new voice takes the old one\'s place, in one step', o); say(o.again === 2, 'and a second try takes the place of the first', o.again);
    say(o.late === 1, 'R4MED-06 sound that starts late is read as everywhere else', o.late); say(/Cave/.test(o.name) && o.secs > 7, 'R4MED-11 it keeps its echo, and the name of the voice that was made', [o.name, o.secs]); say(o.mic[0] && o.mic[1] === 0, 'R4MED-12 a microphone allowed after closing is let go', o.mic);
  },
  beats: async ({ p }) => {
    const o = await p.evaluate(async () => {
      const z = (ms) => new Promise((r) => setTimeout(r, ms)), out = {}; __ncStore.setState({ clips: [], assets: [], markers: [] }); S().addAssets([{ id: 'drum', name: 'drum.wav', kind: 'audio', url: wav(6, (t) => (t % .5 < .03 && t > .4 ? .9 * Math.sin(t * 900) : 0)), duration: 6, thumbnail: '', createdAt: 1 }]);
      S().addClipFromAsset('drum', S().tracks.filter((t) => t.kind === 'audio')[0].id, 0); const id = S().clips[0].id; document.querySelector('.ncbeat-btn').click(); const b = (c) => document.querySelector('.ncbeat .' + c); b('every').value = '1'; b('find').click(); for (let i = 0; i < 60 && b('mark').disabled; i++) await z(100);
      b('mark').click(); await z(50); out.first = S().markers.map((m) => m.time).sort((a, b) => a - b)[0]; b('clear').click(); S().updateClip(id, { start: 2 }); b('mark').click(); await z(50); out.moved = S().markers.map((m) => m.time).sort((a, b) => a - b)[0]; b('clear').click(); __ncStore.setState({ clips: [] }); b('mark').click(); out.gone = S().markers.length; b('x').click(); return out;
    }); say(o.first < 1.1 && Math.abs(o.moved - o.first - 2) < .02 && o.gone === 0, 'R4MED-13 beats are marked where the music is now', o);
  },
  reframe: async ({ p }) => {
    const o = await p.evaluate(async () => {
      const z = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
      const film = async (w, h, secs, draw) => { const M = window.Mp4Muxer, t = new M.ArrayBufferTarget(), mx = new M.Muxer({ target: t, video: { codec: 'vp9', width: w, height: h }, fastStart: 'in-memory' }), e = new VideoEncoder({ output: (c, m) => mx.addVideoChunk(c, m), error: () => {} }); e.configure({ codec: 'vp09.00.31.08', width: w, height: h, bitrate: 1e6 });
        const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'); for (let i = 0; i < secs * 10; i++) { g.fillStyle = '#333'; g.fillRect(0, 0, w, h); const [x, y] = draw(i / 10); for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { g.fillStyle = (a + b + i) % 2 ? '#fff' : '#c22'; g.fillRect(x + a * 8 - 24, y + b * 8 - 24, 8, 8); } const f = new VideoFrame(k, { timestamp: i * 1e5, duration: 1e5 }); e.encode(f, { keyFrame: i % 10 === 0 }); f.close(); } await e.flush(); mx.finalize(); return URL.createObjectURL(new Blob([t.buffer], { type: 'video/mp4' })); };
      const go = async (shape) => { if (!document.querySelector('.ncrf')) document.querySelector('.ncrf-btn').click(); document.querySelector('.ncrf .shape').value = shape; document.querySelector('.ncrf .go').click(); for (let i = 0; i < 120 && !/reframed/i.test(document.querySelector('.ncrf .note').textContent); i++) await z(100); return S().clips[0].transform; };
      const wide = await film(320, 180, 8, (t) => [t < 6 ? 40 : 280, 90]), tall = await film(180, 320, 3, () => [90, 270]); const put = (id, url, w, h, d, c) => { __ncStore.setState({ clips: [], assets: [] }); S().addAssets([{ id, name: id, kind: 'video', url, duration: d, width: w, height: h, thumbnail: '', createdAt: 1 }]); S().addClipFromAsset(id, vtrack(), 0); S().updateClip(S().clips[0].id, c); };
      put('w', wide, 320, 180, 8, { sourceStart: 6, duration: 2, start: 0 }); out.end = { ...(await go('9:16')) }; put('w2', wide, 320, 180, 8, { sourceStart: 0, duration: 6, start: 0 }); out.start = { ...(await go('9:16')) }; put('t', tall, 180, 320, 3, {}); out.tall = { ...(await go('1:1')) }; document.querySelector('.ncrf .x').click(); return out;
    }); const t = (x) => [x.scale, x.positionX, x.positionY];
    say(o.end.positionX < -1 && o.start.positionX > 1, 'R4MED-10 a trimmed clip is cropped to who is in that piece', [t(o.end), t(o.start)]); say(o.tall.scale > 1.7 && o.tall.positionY < -.3 && o.tall.positionX === 0, 'R4MED-14 a tall film fills a square, on its subject', t(o.tall));
  },
  dead: async ({ p }) => {
    const o = await p.evaluate(async () => {
      addPic('pic', 0, 12); const E = window.VideoEncoder, enc = E.prototype.encode, tries = []; let n = 0;
      E.prototype.encode = function (f, x) { if (++n === 20) { tries.push(performance.now()); this.close(); throw new Error('the encoder died'); } return enc.call(this, f, x); };
      const con = E.prototype.configure; E.prototype.configure = function (c) { if (n >= 20) n = 0; return con.call(this, c); };
      window.__died = tries; window.__ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 480, fps: 30, bitrate: 2, codec: 'H.264', format: 'MP4' } });
      await new Promise((r) => setTimeout(r, 700)); [...document.querySelectorAll('button')].filter((b) => /Start Export/.test(b.textContent))[0].click();
      const t0 = performance.now(), real = []; while (performance.now() - t0 < 60000 && !real.length) { await new Promise((r) => setTimeout(r, 100)); if (tries.length && window.NC_EXPORT_OFFLINE.log && /attempt 1 stopped|attempt 2/.test(JSON.stringify(window.NC_EXPORT_OFFLINE.log))) real.push(performance.now()); if (tries.length > 1) real.push(tries[1]); }
      E.prototype.encode = enc; E.prototype.configure = con; return { secondTryAfter: real.length ? +((real[0] - tries[0]) / 1000).toFixed(1) : null };
    });
    say(o.secondTryAfter !== null && o.secondTryAfter < 4, 'an encoder that dies is noticed at once', o);
  }
};
(async () => {
  const e = await open();
  await e.p.evaluate(() => { window.wav = (secs, f) => { const sr = 24000, n = sr * secs, dv = new DataView(new ArrayBuffer(44 + n * 2)), str = (o, s) => { for (let i = 0; i < 4; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, 32000 * f(i / sr), true); return URL.createObjectURL(new Blob([dv.buffer], { type: 'audio/wav' })); }; });
  for (const k of Object.keys(T)) { if (only.length && !only.includes(k)) continue; try { await T[k](e); } catch (x) { say(false, k, String(x).slice(0, 400)); } }
  await e.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
