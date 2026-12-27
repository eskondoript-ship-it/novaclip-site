/* A page with the editor open, a striped test picture on the timeline, and a way to see every frame an
   export writes: each one is drawn small as it reaches the encoder, so a test can say "this frame was grey". */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
exports.open = async (opt = {}) => {
  const r = await rig(), c = await r.newCtx({ acceptDownloads: true, ...(opt.ctx || {}) }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e && e.message || e))); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await p.addInitScript(() => {
    window.__frames = [];
    const patch = () => { if (!window.VideoEncoder || VideoEncoder.prototype.__nc) return; VideoEncoder.prototype.__nc = 1; const enc = VideoEncoder.prototype.encode;
      const k = document.createElement('canvas'); k.width = 32; k.height = 18; const g = k.getContext('2d', { willReadFrequently: true });
      VideoEncoder.prototype.encode = function (f, o) { try { g.clearRect(0, 0, 32, 18); g.drawImage(f, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = [0, 0, 0], q = 0;
        for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } const n = d.length / 4, m = s.map((x) => x / n);
        for (let i = 0; i < d.length; i += 4) q += (d[i] - m[0]) ** 2 + (d[i + 1] - m[1]) ** 2 + (d[i + 2] - m[2]) ** 2;
        window.__frames.push({ t: f.timestamp / 1e6, m: m.map(Math.round), sd: Math.round(Math.sqrt(q / n / 3)), px: window.__keepPx ? Array.from(d) : undefined }); } catch (e) { window.__frames.push({ err: String(e) }); }
        return enc.call(this, f, o); }; };
    patch(); document.addEventListener('DOMContentLoaded', patch);
  });
  await seed(p, { nc_trial_off: '1', ...(opt.seed || {}) }); await p.goto('https://novaclip.org/editor.html' + (opt.hash || ''));
  await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE && window.__ncStamp && window.NC_FX, null, { timeout: 40000 });
  await p.evaluate(() => {
    /* colour bars over a ramp: a look, a grade or a broken shader each leave a different mark on it */
    window.card = (w = 640, h = 360, mark = '') => { const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d');
      ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#2980b9', '#8e44ad', '#ecf0f1', '#2c3e50'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / 8, 0, w / 8 + 1, h * 0.7); });
      const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, '#000'); r.addColorStop(1, '#fff'); g.fillStyle = r; g.fillRect(0, h * 0.7, w, h * 0.3);
      if (mark) { g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.fillText(mark, 30, 90); } return k.toDataURL('image/png'); };
    window.S = () => window.__ncStore.getState();
    window.vtrack = () => S().tracks.filter((x) => x.kind === 'video')[0].id;
    window.addPic = (id, at = 0, dur = 3, mark = '') => { S().addAssets([{ id, name: id + '.png', kind: 'image', url: card(640, 360, mark), duration: 5, width: 640, height: 360, thumbnail: '', createdAt: Date.now() }]);
      S().addClipFromAsset(id, vtrack(), at); const l = S().clips[S().clips.length - 1]; S().updateClip(l.id, { start: at, duration: dur }); S().selectClip && S().selectClip(l.id); return l.id; };
  });
  const exportIt = async (set = {}, wait = 120000) => {
    await p.evaluate((set) => { window.__frames = []; window.__ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 480, fps: 30, bitrate: 2, codec: 'H.264', format: 'MP4', ...set } }); }, set);
    await p.waitForTimeout(700); const dl = p.waitForEvent('download', { timeout: wait }); await p.getByRole('button', { name: 'Start Export' }).click(); const d = await dl; await p.waitForTimeout(300);
    return { file: d, frames: await p.evaluate(() => window.__frames), last: await p.evaluate(() => JSON.parse(JSON.stringify(NC_EXPORT_OFFLINE.last || {}))) };
  };
  return { r, c, p, errs, exportIt, close: () => r.b.close() };
};
