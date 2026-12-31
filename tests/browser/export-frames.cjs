/* DOES EVERY FRAME OF AN EXPORT SHOW THE FRAME IT SHOULD?
   A 22.17 s clip whose every frame carries its own number (as black and white squares, so it survives
   a zoom, a look and an encoder) is cut at exact frame times, given looks, slow zooms and titles,
   and exported for real. The FILE is then decoded and every frame of it is compared: the source frame,
   which title is on it, and which look it has.   node tests/browser/export-frames.cjs [scenario ...]
   Needs ffmpeg. KEEP=dir keeps the files. */
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { open } = require('./edit-rig.cjs');
const FPS = 30, N = 665, W = 540, H = 960, dir = process.env.KEEP || fs.mkdtempSync(path.join(os.tmpdir(), 'ncframes-'));
const CUTS = [55, 97, 138, 180, 222, 261, 300, 345, 388, 443, 471, 498, 526, 560, 595, 630];
const ff = (a, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { input, maxBuffer: 4e9 }); if (r.status) throw new Error('ffmpeg: ' + r.stderr); return r.stdout; };

/* The picture, at half size: a red bar (for the look) over five columns of four squares. The top two rows are
   the number, the bottom two are its opposite, so a square that cannot be read is noticed rather than guessed. */
const C = 60, X = (c) => W / 2 + (c - 2) * C, Y = (r) => H / 2 + (r - 1.5) * C, BAR = H / 2 - 3.6 * C, TITLE = H / 2 + 5 * C;
function source(file) {
  const all = Buffer.alloc(W * H * 3 * N);
  for (let n = 0; n < N; n++) {
    const f = all.subarray(n * W * H * 3, (n + 1) * W * H * 3).fill(0x60);
    const box = (cx, cy, w, h, col) => { for (let y = cy - h / 2; y < cy + h / 2; y++) for (let x = cx - w / 2; x < cx + w / 2; x++) { const i = (y * W + x) * 3; f[i] = col[0]; f[i + 1] = col[1]; f[i + 2] = col[2]; } };
    box(W / 2, H / 2 - 4 * C, W, 3 * C, [190, 90, 60]);
    for (let b = 0; b < 10; b++) { const on = (n >> b) & 1, c = b % 5, r = b < 5 ? 0 : 1; box(X(c), Y(r), C, C, on ? [235, 235, 235] : [16, 16, 16]); box(X(c), Y(r + 2), C, C, on ? [16, 16, 16] : [235, 235, 235]); }
  }
  ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', W + 'x' + H, '-r', '' + FPS, '-i', '-', '-vf', 'scale=1080:1920:flags=neighbor', '-c:v', 'libvpx', '-b:v', '6M', '-deadline', 'realtime', '-cpu-used', '8', '-g', '120', '-pix_fmt', 'yuv420p', file], all);
}
/* What each frame of a file shows. */
function look(file) {
  const raw = ff(['-i', file, '-fps_mode', 'passthrough', '-vf', `scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']), out = [], S = W * H * 3;
  const at = (o, x, y) => { let s = [0, 0, 0]; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = o + ((Math.round(y) + j) * W + Math.round(x) + i) * 3; for (let c = 0; c < 3; c++) s[c] += raw[k + c]; } return s.map((v) => Math.round(v / 81)); };
  for (let o = 0; o + S <= raw.length; o += S) {
    let n = 0, bad = false;
    for (let b = 0; b < 10; b++) { const c = b % 5, r = b < 5 ? 0 : 1, a = at(o, X(c), Y(r))[1], z = at(o, X(c), Y(r + 2))[1]; if (Math.abs(a - z) < 60) bad = true; if (a > z) n |= 1 << b; }
    out.push({ n: bad ? 'unreadable' : n, bar: at(o, 60, BAR), title: at(o, W / 2 - 50, TITLE) });
  }
  return out;
}
const far = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

/* A title is a block of one colour, so which title is on a frame is a colour. */
const COL = ['#ff00ff', '#00ff00', '#0060ff'], RGB = [[255, 0, 255], [0, 255, 0], [0, 96, 255]], LOOK = ['', 'punch-contrast', 'mono-noir'];
const SCENARIOS = {
  /* nothing done to it: what is wrong here is wrong with the test */
  control: { cuts: [] },
  cuts: { cuts: CUTS, dress: true },
  /* the pieces in another order, so a frame from the wrong side of a cut is a long way off */
  shuffled: { cuts: CUTS, dress: true, shuffle: true },
  /* cuts kept to the millisecond, as Beats and the old frame buttons made them: 4.667 is still frame 140 */
  rounded: { cuts: CUTS, dress: true, shuffle: true, ms: true },
  /* no VideoDecoder in this browser: every source is seeked instead */
  seeked: { cuts: CUTS, dress: true, shuffle: true, noDecoder: true },
  /* not an export: the playhead is put on every frame around every cut, and stepped with the button */
  preview: { cuts: CUTS, dress: true, shuffle: true, preview: true },
};
async function preview(name, e, plan) {
  const { p } = e, bad = [], L = {}, near = [...new Set(CUTS.flatMap((c) => [c - 1, c, c + 1]))];
  await p.waitForTimeout(3000);
  const read = (f) => p.evaluate(async ({ f, N, X, Y, BAR, TITLE, W, H }) => {
    const S = () => window.__ncStore.getState(); if (f !== null) S().setPlayhead(f);
    const cv = [...document.querySelectorAll('canvas')].filter((c) => c.isConnected && Math.abs(c.width / c.height - 9 / 16) < .02).sort((a, b) => b.width - a.width)[0];
    const k = document.createElement('canvas'); k.width = W; k.height = H; const g = k.getContext('2d', { willReadFrequently: true });
    const see = () => { g.drawImage(cv, 0, 0, W, H); const at = (x, y) => { const d = g.getImageData(x - 4, y - 4, 9, 9).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) s[c] += d[i + c]; return s.map((v) => Math.round(v / 81)); };
      let n = 0; for (let b = 0; b < 10; b++) { const c = b % 5, r = b < 5 ? 0 : 1, a = at(X[c], Y[r])[1], z = at(X[c], Y[r + 2])[1]; if (Math.abs(a - z) < 60) return { n: 'unreadable', bar: at(60, BAR), title: at(W / 2 - 50, TITLE) }; if (a > z) n |= 1 << b; }
      return { n, bar: at(60, BAR), title: at(W / 2 - 50, TITLE) }; };
    /* what it settles on: the same answer for half a second */
    let last = '', since = performance.now(), out; const t0 = since;
    while (performance.now() - since < 1500 && performance.now() - t0 < 8000) { await new Promise(requestAnimationFrame); out = see(); const s = JSON.stringify([out.n, out.title.map((v) => v >> 5)]); if (s !== last) { last = s; since = performance.now(); } }
    return out;
  }, { f, N, X: [0, 1, 2, 3, 4].map(X), Y: [0, 1, 2, 3].map(Y), BAR, TITLE, W, H });
  const check = (how, f, s) => { const x = plan.expect.find((q) => f >= q.from && f < q.to), want = x.src + f - x.from, t = RGB.findIndex((c) => far(c, s.title) < 60);
    if (s.n !== want || t !== x.title) bad.push(`   ${how} ${f}: shows ${s.n}, not ${want}; title ${t}, not ${x.title}`); };
  let looked = 0;
  for (const f of near) { check('exactly on', f, await read(f / FPS)); check('to the millisecond on', f, await read(Math.round(f / FPS * 1000) / 1000)); looked += 2; }
  await p.waitForSelector('.ncframe-b', { state: 'attached' }); await p.evaluate(() => window.__ncStore.getState().setPlayhead(0)); const next = p.locator('.ncframe-b').filter({ hasText: '\u25B6' });
  for (let f = 1; f <= 140; f++) { await next.evaluate((b) => b.click()); if (f % 10 === 0 || near.includes(f)) { check('stepped to', f, await read(null)); looked++; } }
  console.log(bad.length ? 'FAIL' : 'ok  ', name, `${looked} looked at, ${bad.length} wrong`); if (bad.length) console.log(bad.join('\n'));
  if (e.errs.length) console.log('   page errors:', e.errs.slice(0, 5));
  await e.close(); return bad.length;
}
async function run(name, src) {
  const sc = SCENARIOS[name], e = await open(), { p } = e;
  if (sc.noDecoder) await p.evaluate(() => { delete window.VideoDecoder; });
  await p.route('https://novaclip.org/__src.webm', (r) => r.fulfill({ path: src, contentType: 'video/webm' }));
  const plan = await p.evaluate(async ({ sc, N, FPS, COL, LOOK }) => {
    const T = (f) => sc.ms ? Math.round(f / FPS * 1000) / 1000 : f / FPS;
    const url = URL.createObjectURL(await (await fetch('/__src.webm')).blob()), S = () => window.__ncStore.getState();
    S().updateSettings ? S().updateSettings({ width: 1080, height: 1920, fps: FPS }) : window.__ncStore.setState({ settings: { ...S().settings, width: 1080, height: 1920, fps: FPS } });
    S().addAssets([{ id: 'src', name: 'src.webm', kind: 'video', url, duration: N / FPS, width: 1080, height: 1920, thumbnail: '', createdAt: Date.now() }]);
    const vt = S().tracks.find((t) => t.kind === 'video').id; let tt = S().tracks.find((t) => t.kind === 'text');
    if (!tt) { S().addTrack('text'); tt = S().tracks.find((t) => t.kind === 'text'); }
    S().addClipFromAsset('src', vt, 0);
    for (const c of sc.cuts) { const last = S().clips.filter((x) => x.trackId === vt).sort((a, b) => b.start - a.start)[0]; S().splitClip(last.id, T(c)); }
    const edges = [0, ...sc.cuts, N], parts = S().clips.filter((x) => x.trackId === vt).sort((a, b) => a.start - b.start);
    if (parts.length !== edges.length - 1) throw new Error('split into ' + parts.length);
    const expect = parts.map((c, i) => ({ from: edges[i], to: edges[i + 1], src: edges[i], look: 0, title: -1 }));
    if (sc.shuffle) parts.forEach((c, i) => { /* each piece keeps its place and shows another part of the file */
      const src = (i === 3 ? 4 : edges[i] + 311) % (N - (edges[i + 1] - edges[i])); expect[i].src = src; S().updateClip(c.id, { sourceStart: src / FPS }); });
    if (sc.dress) for (let i = 0; i < parts.length; i++) {
      S().selectClip(parts[i].id);
      if (i % 3) { if (!NC_LOOKS.apply(LOOK[i % 3])) throw new Error('no look ' + LOOK[i % 3]); expect[i].look = i % 3; }
      S().selectClip(parts[i].id); NC_MOVES.run(i % 2 ? 'zoomin' : 'zoomout');
      S().addTextClip(tt.id, edges[i] / FPS, 'MMMMM'); const t = S().clips[S().clips.length - 1]; expect[i].title = i % 3;
      S().updateClip(t.id, { start: T(edges[i]), duration: T(edges[i + 1]) - T(edges[i]), transitionIn: undefined, transitionOut: undefined });
      S().updateClipText(t.id, { fontSize: 90, background: true, backgroundColor: COL[i % 3], color: COL[i % 3], backgroundOpacity: 1, animation: 'none', shadow: false, stroke: 0, glow: false, gradient: false });
      S().updateClipTransform(t.id, { positionX: 0, positionY: 0.625 });
    }
    return { expect, clips: S().clips.map((c) => ({ kind: c.kind, start: c.start, dur: c.duration, ss: c.sourceStart, text: c.text && c.text.content })) };
  }, { sc, N, FPS, COL, LOOK });
  if (process.env.DUMP) console.log(JSON.stringify(plan.clips));
  if (sc.preview) return preview(name, e, plan);
  const t0 = Date.now(), got = await e.exportIt({ aspect: 'project', quality: +process.env.Q || 1080, fps: FPS, bitrate: 12, codec: 'VP9', format: 'WebM' }, 1500000);
  const file = path.join(dir, name + '.webm'); await got.file.saveAs(file); const errs = e.errs.slice(); await e.close();
  const seen = look(file), bad = [], L = {};
  for (const [i, x] of plan.expect.entries()) { const m = seen[(x.from + x.to) >> 1]; if (m && !L[x.look]) L[x.look] = m.bar; }
  const ks = Object.keys(L); for (const a of ks) for (const b of ks) if (a < b && far(L[a], L[b]) < 25) throw new Error('two looks cannot be told apart: ' + JSON.stringify(L));
  for (let f = 0; f < Math.max(N, seen.length); f++) {
    const x = plan.expect.find((q) => f >= q.from && f < q.to), s = seen[f], why = [];
    if (!s) why.push('no such frame'); else if (!x) why.push('past the end'); else {
      const want = x.src + f - x.from; if (s.n !== want) why.push(`shows ${s.n}, not ${want}`);
      const t = RGB.findIndex((c) => far(c, s.title) < 60); if (t !== x.title) why.push(`title ${t}, not ${x.title}`);
      const k = Object.keys(L).sort((a, b) => far(L[a], s.bar) - far(L[b], s.bar))[0]; if (+k !== x.look) why.push(`look ${k}, not ${x.look}`);
    }
    if (why.length) bad.push(`   frame ${f} (${x ? '+' + (f - x.from) + ' of ' + (x.to - x.from) : ''}): ${why.join('; ')}`);
  }
  const l = got.last;
  console.log(bad.length ? 'FAIL' : 'ok  ', name, `${seen.length} frames, ${bad.length} wrong, ${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify({ path: l.path, why: l.why, decoded: l.decoded, seeked: l.seeked, held: l.held, forced: l.forcedFrames, video: l.video, size: l.size, looks: L }));
  if (bad.length) console.log(bad.slice(0, +process.env.SHOW || 60).join('\n'));
  if (errs.length) console.log('   page errors:', errs.slice(0, 5));
  return bad.length;
}
(async () => {
  const src = path.join(dir, 'src.webm'); if (!fs.existsSync(src)) source(src);
  const own = look(src), off = own.filter((s, i) => s.n !== i).length; if (own.length !== N || off) throw new Error(`the test clip itself is wrong: ${own.length} frames, ${off} misread`);
  let bad = 0; for (const s of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENARIOS)) bad += await run(s, src);
  if (!process.env.KEEP) fs.rmSync(dir, { recursive: true, force: true });
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
