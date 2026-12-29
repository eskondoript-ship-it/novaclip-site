/* IS EVERY EXPORTED FRAME THE RIGHT ONE, CUTS INCLUDED?
   A video whose every frame carries its own number is cut up, exported for real and read back.
     exact   the normal way, frames read straight out of the file
     slow    the same with every drawing made slow, as on a cheap phone: the exact way must not be given up on
     seek    no direct decoder at all, so the player is stepped by hand
     speed   one clip at 2x and one at half speed, read out of the file
     speedseek  the same, stepped by hand
   Also: the first frame after a cut must not still carry the title of the clip before it.
   A control first proves the reader itself gets the numbers right.
     node tests/browser/cut-frames.cjs [exact|slow|seek|speed|speedseek]     needs ffmpeg; leaves its files in the temp folder */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const W = 360, H = 640, FPS = 30, N = 72, CUTS = [5, 20, 35, 50], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-cut-'));
const ff = (args, input) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 }); if (r.status) throw new Error('ffmpeg: ' + r.stderr); return r.stdout; };
function make(out) {
  const raw = Buffer.alloc(W * H * N, 90);
  for (let n = 0; n < N; n++) for (let y = 200; y < 440; y++) for (let x = 0; x < W; x++) raw[n * W * H + y * W + x] = (n >> Math.floor(x / 36)) & 1 ? 235 : 20;
  ff(['-f', 'rawvideo', '-pix_fmt', 'gray', '-s', W + 'x' + H, '-r', String(FPS), '-i', '-', '-c:v', 'libvpx', '-b:v', '3M', '-pix_fmt', 'yuv420p', out], raw);
}
/* the number on each frame, and whether the title strip (top) is lit */
function read(f) {
  const a = ff(['-i', f, '-vf', 'scale=' + W + ':' + H, '-pix_fmt', 'gray', '-f', 'rawvideo', '-']), out = [];
  for (let n = 0; n < a.length / (W * H); n++) {
    let v = 0, lit = 0;
    for (let b = 0; b < 10; b++) { let s = 0; for (let x = 10; x < 26; x++) s += a[n * W * H + 320 * W + b * 36 + x]; if (s / 16 > 127) v |= 1 << b; }
    for (let y = 10; y < 180; y++) for (let x = 0; x < W; x += 2) if (a[n * W * H + y * W + x] > 190) lit++;
    out.push({ n: v, title: lit > 40 });
  }
  return out;
}
async function run(r, mode, src) {
  const c = await r.newCtx({ acceptDownloads: true }), p = await c.newPage(); await seed(p, { nc_trial_off: '1' });
  await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE, null, { timeout: 30000 });
  await (await p.$$('input[type=file]'))[0].setInputFiles(src);
  await p.waitForFunction(() => window.__ncStore.getState().assets.length, null, { timeout: 20000 }); await p.waitForTimeout(600);
  await p.waitForSelector('.ncmod .ncmod-x', { timeout: 4000 }).catch(() => {}); await p.evaluate(() => { const b = document.querySelector('.ncmod .ncmod-x'); if (b) b.click(); }); await p.waitForTimeout(400);
  await p.evaluate(({ cuts, mode }) => {
    const S = () => window.__ncStore.getState(), vid = () => S().clips.filter((c) => c.kind === 'video').sort((a, b) => a.start - b.start);
    S().updateSettings({ width: 360, height: 640 });
    if (!vid().length) S().addClipFromAsset(S().assets[0].id, S().tracks.find((t) => t.kind === 'video').id, 0);
    for (const c of cuts) { const k = vid().find((x) => x.start < c / 30 - .01 && x.start + x.duration > c / 30 + .01); S().selectClip(k.id); S().setPlayhead(c / 30); S().splitClip(k.id, c / 30); }
    if (/^speed/.test(mode)) {
      const L = vid(), set = (c, from, len, rate) => S().updateClip(c.id, { start: from / 30, duration: len / 30, sourceStart: from / 30, speed: Object.assign({}, c.speed, { rate }) });
      set(L[1], cuts[0], cuts[1] - cuts[0], 2); set(L[3], cuts[2], cuts[3] - cuts[2], .5);
    }
    const tt = S().tracks.find((t) => t.kind === 'text').id; S().addTextClip(tt, 0, 'TITLE'); const t = S().clips[S().clips.length - 1];
    S().updateClip(t.id, { start: 0, duration: cuts[2] / 30 }); S().updateClipText(t.id, { animation: 'none', color: '#ffffff', fontSize: 90 }); S().updateClipTransform(t.id, { positionY: -.68 });
    S().setPlayhead(0);
    if (/seek$/.test(mode)) window.VideoDecoder = undefined;
    if (mode === 'slow') { const k = window.__ncSkipDraw; window.__ncSkipDraw = function (x, at) { const skip = k.call(this, x, at); if (!skip && window.__ncOfflineExport && x && x.canvas && !x.canvas.isConnected) { const until = Date.now() + 700; while (Date.now() < until); } return skip; }; }
    window.__ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 360, fps: 30, bitrate: 6, codec: 'VP9', format: 'WebM' } });
  }, { cuts: CUTS, mode });
  await p.waitForTimeout(600);
  const dl = p.waitForEvent('download', { timeout: 150000 }); await p.getByRole('button', { name: 'Start Export' }).click();
  const out = path.join(dir, mode + '.webm'); await (await dl).saveAs(out);
  const how = await p.evaluate(() => { const l = window.NC_EXPORT_OFFLINE.last || {}; return { decoded: l.decoded, seeked: l.seeked, held: l.held }; }); await c.close();
  const got = read(out), wrong = [], late = [];
  const due = (i) => !/^speed/.test(mode) ? i : i >= CUTS[0] && i < CUTS[1] ? CUTS[0] + (i - CUTS[0]) * 2 : i >= CUTS[2] && i < CUTS[3] ? CUTS[2] + Math.floor((i - CUTS[2]) / 2) : i;
  got.forEach((g, i) => { if (i < N && g.n !== due(i)) wrong.push([i, g.n]); if (i < N && g.title !== (i < CUTS[2])) late.push(i); });
  const ok = got.length >= N && !wrong.length && !late.length && (/seek$/.test(mode) || !how.seeked);
  console.log(ok ? 'ok  ' : 'FAIL', mode, JSON.stringify({ frames: got.length, ...how, wrong, title_wrong_on: late })); return ok;
}
(async () => {
  const src = path.join(dir, 'numbers.webm'); make(src);
  const bad = read(src).filter((g, i) => g.n !== i).length; console.log(bad ? 'FAIL' : 'ok  ', 'control: the source reads back as 0..' + (N - 1)); if (bad) process.exit(1);
  const r = await rig(), modes = process.argv[2] ? [process.argv[2]] : ['exact', 'slow', 'seek', 'speed', 'speedseek']; let all = true;
  for (const m of modes) { try { all = (await run(r, m, src)) && all; } catch (e) { all = false; console.log('FAIL', m, String(e).split('\n')[0]); } }
  process.exit(all ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
