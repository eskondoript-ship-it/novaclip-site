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
  for (const k of Object.keys(T)) { if (only.length && !only.includes(k)) continue; try { await T[k](e); } catch (x) { say(false, k, String(x).slice(0, 400)); } }
  await e.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
