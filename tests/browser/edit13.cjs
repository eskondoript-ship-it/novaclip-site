/* THE THIRTEEN (27 December 2026): bugs reported from using the editor, each one made to happen here first.
   node tests/browser/edit13.cjs            all of them
   node tests/browser/edit13.cjs looks      the ones whose name has "looks" in it */
const { open } = require('./edit-rig.cjs'), { GLB } = require('./glb-sample.cjs');
const only = process.argv[2] || '';
/* the big canvas the editor draws on, made small and measured: [mean r,g,b], spread */
const PREVIEW = () => { const cv = [...document.querySelectorAll('canvas')].filter((c) => c.width >= 300 && c.offsetParent).sort((a, b) => b.width * b.height - a.width * a.height)[0];
  const k = document.createElement('canvas'); k.width = 32; k.height = 18; const g = k.getContext('2d'); g.drawImage(cv, 0, 0, 32, 18); const d = g.getImageData(0, 0, 32, 18).data; let s = [0, 0, 0], q = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; } const m = s.map((x) => x / n);
  for (let i = 0; i < d.length; i += 4) q += (d[i] - m[0]) ** 2 + (d[i + 1] - m[1]) ** 2 + (d[i + 2] - m[2]) ** 2; return { m: m.map(Math.round), sd: Math.round(Math.sqrt(q / n / 3)) }; };
const CASES = [];
const add = (name, run) => CASES.push({ name, run });

add('1 looks: a look keeps the picture, on screen and in the file', async (e) => {
  const { p } = e; await p.evaluate(() => addPic('a', 0, 1)); await p.waitForTimeout(400);
  const plain = await p.evaluate(PREVIEW); if (plain.sd < 50) return 'control: the plain picture should have its colours, spread ' + plain.sd;
  const ids = await p.evaluate(() => NC_LOOKS.looks.filter((l) => l.color).map((l) => l.id)), flat = [], big = [];
  for (const id of ids) {
    const col = await p.evaluate((id) => { NC_LOOKS.reset(); NC_LOOKS.apply(id); return S().clips[0].color; }, id); await p.waitForTimeout(120);
    for (const k of ['brightness', 'contrast', 'saturation', 'exposure', 'gamma', 'lift', 'gain']) if (Math.abs(col[k] || 0) > 1) big.push(id + '.' + k + '=' + col[k]);
    const v = await p.evaluate(PREVIEW); if (v.sd < plain.sd * 0.45) flat.push(id + ' spread ' + v.sd);
  }
  if (big.length || flat.length) return ids.length + ' looks; past the end of a slider: ' + big.slice(0, 6).join(', ') + ' | flat on screen: ' + flat.slice(0, 6).join(', ') + (flat.length > 6 ? ' and ' + (flat.length - 6) + ' more' : '');
  await p.evaluate(() => { NC_LOOKS.reset(); NC_LOOKS.apply('matte-fade'); }); const x = await e.exportIt(), f = x.frames[10] || {};
  if (!(f.sd > plain.sd * 0.45)) return 'the exported frame is flat: ' + JSON.stringify(f);
  /* a project saved while it was wrong */
  const healed = await p.evaluate(() => { NC_LOOKS.reset(); const c = S().clips[0]; S().updateClipColor(c.id, { contrast: -14, lift: 14, saturation: -12, whites: -8 }); NC_LOOKS.heal(); return S().clips[0].color; });
  if (healed.contrast !== -0.14 || healed.lift !== 0.14 || healed.whites !== -8) return 'an old project is not put right: ' + JSON.stringify(healed);
});

add('1 looks: Sharpen sharpens, it does not turn the picture dark', async (e) => {
  const { p } = e, out = [];
  for (const [v, K] of [[0, 1], [0.15, 1], [0.3, 1], [1, 1], [0.3, 0.3]]) out.push(await p.evaluate(([v, K]) => new Promise((r) => { const k = document.createElement('canvas'); k.width = 640; k.height = 360; const g = k.getContext('2d', { willReadFrequently: true }), im = new Image(); im.src = card();
    im.onload = () => { window.__ncK = K; /* here: the editor sets it for each of its own drawings */ g.drawImage(im, 0, 0); if (v) NC_FX.PAINT.sharpen(g, 640, 360, v); const d = g.getImageData(0, 0, 640, 360).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
      const at = (x, y) => [...g.getImageData(x, y, 1, 1).data]; r({ mean: s / (d.length / 4) / 3, flat: at(50, 50), edge: at(239, 50), a: at(600, 300)[3] }); }; }), [v, K]));
  const z = out[0]; if (z.flat.join() !== '192,57,43,255') return 'control: the test picture is not what was expected ' + z.flat;
  for (const o of out.slice(1)) { if (Math.abs(o.mean - z.mean) > 4) return 'the picture changed brightness: ' + Math.round(z.mean) + ' to ' + Math.round(o.mean);
    if (o.flat.join() !== z.flat.join()) return 'a flat area changed: ' + o.flat; if (o.edge.join() === z.edge.join()) return 'the edge was not sharpened'; if (o.a !== 255) return 'the picture went see-through'; }
});

/* the hand-made model: a red box inside a glass box, and a card of leaves with a hole for its left half */
const MODEL = async (p) => { await p.waitForFunction(() => window.NC_3D, null, { timeout: 20000 });
  await p.evaluate(async (GLB) => { const OPT = {}; const m = await NC_3D.read(eval(GLB)); window.M = NC_3D._addMesh('glasshouse', m); NC_3D.change({ spin: 0, turn: 0, tilt: 0, tumble: 0 });
    window.look = () => { NC_3D._render(M, 0); const at = (x, y) => [...M.ctx.getImageData(x, y, 1, 1).data]; return { glass: at(150, 320), inside: at(240, 320), hole: at(370, 320), leaf: at(460, 320), far: at(20, 20) }; }; }, GLB); };
add('9 glass is seen through, and the holes in a leaf stay holes', async (e) => {
  const { p } = e; await MODEL(p);
  const a = await p.evaluate(() => look());
  if (a.far[3] !== 0 || a.leaf[3] !== 255 || a.leaf[1] < a.leaf[0]) return 'control: the model is not where the test looks ' + JSON.stringify(a);
  if (!(a.inside[0] > 150 && a.inside[0] > a.inside[2] * 2)) return 'the red box inside the glass cannot be seen: ' + a.inside;
  if (!(a.glass[3] > 40 && a.glass[3] < 200)) return 'the glass is not see-through: ' + a.glass;
  if (a.hole[3] !== 0) return 'the hole in the leaf card is filled in: ' + a.hole;
  const b = await p.evaluate(() => { NC_3D.change({ tex: 'none' }); return look(); });
  if (b.hole[3] !== 0) return 'with pictures off the hole is filled in: ' + b.hole;
  if (!(b.leaf[1] > 80 && b.leaf[1] > b.leaf[0] * 2)) return 'with pictures off the leaf is not leaf-coloured: ' + b.leaf;
  if (!(b.inside[0] > 150) || !(b.glass[3] < 200)) return 'with pictures off the glass is solid again: ' + JSON.stringify(b);
});

/* where the one bright thing on the preview is, with the playhead t seconds into the selected clip */
const WHERE = async (p, t) => p.evaluate(async (t) => { const c = S().clips.find((x) => x.id === S().selectedClipId); window.__ncStore.setState({ playhead: c.start + t }); await new Promise((r) => setTimeout(r, 350));
  const cv = [...document.querySelectorAll('canvas')].filter((c) => c.width >= 300 && c.offsetParent).sort((a, b) => b.width * b.height - a.width * a.height)[0], k = document.createElement('canvas'); k.width = 160; k.height = 90; const g = k.getContext('2d'); g.drawImage(cv, 0, 0, 160, 90);
  const d = g.getImageData(0, 0, 160, 90).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) { const i = (y * 160 + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return { w: x1 - x0, cy: (y0 + y1) / 2, seen: x1 >= 0 }; }, t);
add('8 the Scale slider still works on a 3D clip that has "Pop in" on it', async (e) => {
  const { p } = e; await p.waitForFunction(() => window.NC_3D && window.NC_MOVES, null, { timeout: 20000 });
  await p.evaluate(() => { NC_3D.add('cube'); NC_3D.change({ spin: 0 }); }); const a = await WHERE(p, 2); if (!a.seen || a.w < 15) return 'control: the model is not on the preview ' + JSON.stringify(a);
  await p.evaluate(() => S().updateClipTransform(S().selectedClipId, { scale: 1.4 })); const b = await WHERE(p, 2); if (!(b.w > a.w * 1.6)) return 'control: Scale should work before any move: ' + a.w + ' to ' + b.w;
  await p.evaluate(() => { S().updateClipTransform(S().selectedClipId, { scale: 0.7 }); NC_MOVES.run('pop'); }); const c = await WHERE(p, 2);
  await p.evaluate(() => S().updateClipTransform(S().selectedClipId, { scale: 1.4 })); const d = await WHERE(p, 2);
  if (!(d.w > c.w * 1.6)) return 'after Pop in, Scale 0.7 to 1.4 changed the width from ' + c.w + ' to ' + d.w;
  const small = await WHERE(p, 0.01); if (!(small.w < d.w * 0.5)) return 'and the pop itself is gone: it starts at ' + small.w + ' of ' + d.w;
});
add('10 "Drop in" lands at the height the clip is set to', async (e) => {
  const { p } = e; await p.waitForFunction(() => window.NC_3D && window.NC_MOVES, null, { timeout: 20000 });
  await p.evaluate(() => { NC_3D.add('cube'); NC_3D.change({ spin: 0 }); NC_MOVES.run('drop'); }); const a = await WHERE(p, 2);
  await p.evaluate(() => S().updateClipTransform(S().selectedClipId, { positionY: -0.5 })); const b = await WHERE(p, 2);
  if (!(b.cy < a.cy - 15)) return 'height set after Drop in: it still lands at ' + b.cy + ' (was ' + a.cy + ')';
  const top = await WHERE(p, 0.02); if (top.seen && !(top.cy < b.cy - 10)) return 'and it no longer falls from above: starts at ' + top.cy;
  /* set first, then Drop in */
  await p.evaluate(() => { NC_MOVES.run('clear'); S().updateClipTransform(S().selectedClipId, { positionY: 0.4 }); NC_MOVES.run('drop'); }); const c = await WHERE(p, 2);
  if (!(c.cy > a.cy + 10)) return 'height set before Drop in: lands at ' + c.cy + ' (middle is ' + a.cy + ')';
});

add('11 a 3D clip put at the playhead stays there when it is cut', async (e) => {
  const { p } = e; await p.waitForFunction(() => window.NC_3D && window.NC_TIDY !== undefined || window.NC_3D, null, { timeout: 20000 });
  await p.evaluate(() => S().setPlayhead(4)); await p.evaluate(() => { NC_3D.add('cube'); }); await p.waitForTimeout(300);
  const a = await p.evaluate(() => S().clips.map((c) => c.start)); if (a.join() !== '4') return 'control: the model should be added at the playhead (4): ' + a;
  await p.evaluate(() => S().setPlayhead(6)); await p.waitForTimeout(200); await p.evaluate(() => S().splitClip(S().clips[0].id, 6));
  const b = await p.evaluate(() => ({ at: S().clips.map((c) => c.start).sort((x, y) => x - y), ph: S().playhead }));
  if (b.at.length !== 2) return 'control: the cut should make two pieces: ' + b.at;
  if (b.at.join() !== '4,6' || Math.abs(b.ph - 6) > 0.01) return 'after the cut the pieces are at ' + b.at + ' with the playhead at ' + b.ph + ' (wanted 4,6 and 6)';
  /* control: footage that is adrift is still pulled to the front by a cut, as asked for */
  const c = await p.evaluate(() => { S().clips.slice().forEach((x) => S().deleteClip(x.id)); S().addAssets([{ id: 'vid_t', name: 'v', kind: 'video', url: 'blob:none', duration: 10, width: 640, height: 360, createdAt: 1 }]);
    const tk = S().tracks.filter((t) => t.kind === 'video')[0]; S().addClipFromAsset('vid_t', tk.id, 3); const id = S().clips[0].id; S().setPlayhead(5); S().splitClip(id, 5); return S().clips.map((x) => x.start).sort((x, y) => x - y).join(); });
  if (c !== '0,2') return 'control: a cut video that was adrift should close up to the front (0,2): ' + c;
});

/* the preview, small: mean colour and how much of it is plain white */
const SEEN = (p) => p.evaluate(async () => { await new Promise((r) => setTimeout(r, 450)); const cv = [...document.querySelectorAll('canvas')].filter((c) => c.width >= 300 && c.offsetParent).sort((a, b) => b.width * b.height - a.width * a.height)[0], k = document.createElement('canvas'); k.width = 160; k.height = 90; const g = k.getContext('2d'); g.drawImage(cv, 0, 0, 160, 90);
  const d = g.getImageData(0, 0, 160, 90).data; let s = 0, white = 0; for (let i = 0; i < d.length; i += 4) { s += d[i] + d[i + 1] + d[i + 2]; if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) white++; } return { lum: s / (3 * 160 * 90), white: white / (160 * 90) }; });
add('3 Lens fringe keeps the picture, frame after frame', async (e) => {
  const { p } = e; await p.evaluate(() => addPic('a', 0, 3, 'A')); await p.waitForTimeout(600); const plain = await SEEN(p);
  if (plain.white > 0.1 || plain.lum < 60) return 'control: the plain card is wrong ' + JSON.stringify(plain);
  for (const v of [0.35, 1]) { await p.evaluate((v) => { S().updateClipEffects(S().clips[0].id, { chroma: v }); S().setPlayhead(1 + v / 10); }, v); const a = await SEEN(p);
    if (a.white > 0.2 || Math.abs(a.lum - plain.lum) > 25) return 'Lens fringe at ' + v + ' on screen: ' + Math.round(a.white * 100) + '% white, brightness ' + Math.round(a.lum) + ' (plain ' + Math.round(plain.lum) + ')'; }
  const x = await e.exportIt(), f = x.frames; if (f.length < 80) return 'control: the export made ' + f.length + ' frames';
  const off = f.filter((q) => Math.abs((q.m[0] + q.m[1] + q.m[2]) / 3 - plain.lum) > 25 || q.sd < 40).length;
  if (off) return off + ' of ' + f.length + ' exported frames are not the picture (frame 30: ' + f[30].m.map(Math.round) + ' spread ' + Math.round(f[30].sd) + ')';
  /* the same fault in Channel split (the transition): the frames in the middle of it were white */
  await p.evaluate(() => { S().updateClipEffects(S().clips[0].id, { chroma: 0 }); S().setClipTransition(S().clips[0].id, 'in', { type: 'rgbsplit', duration: 1 }); });
  const y = await e.exportIt(), w = y.frames.slice(3, 28).filter((q) => q.m[0] > 235 && q.m[1] > 235 && q.m[2] > 200).length; if (w) return 'Channel split: ' + w + ' white frames';
});
/* two clips side by side with a transition on one edge: how bright each exported frame is around the cut at 2s */
const CUT = async (e, type, where, make) => { const { p } = e;
  await p.evaluate(({ type, where }) => { S().clips.slice().forEach((c) => S().deleteClip(c.id)); const a = addPic('a' + Math.random(), 0, 2, 'A'), b = addPic('b' + Math.random(), 2, 2, 'B');
    if (where === 'out' || where === 'both') S().setClipTransition(a, 'out', { type, duration: 0.6 }); if (where === 'in' || where === 'both') S().setClipTransition(b, 'in', { type, duration: 0.6 }); }, { type, where });
  await p.waitForTimeout(500); const x = await e.exportIt(); return x.frames.slice(40, 82).map((q) => Math.round((q.m[0] + q.m[1] + q.m[2]) / 3)); };
const noDip = (name, type) => add(name, async (e) => {
  const cut = await CUT(e, 'none', 'cut'); if (Math.min(...cut) < 110) return 'control: a plain cut should never be dark: ' + cut.join(' ');
  for (const where of ['in', 'out']) { const l = await CUT(e, type, where), low = Math.min(...l), black = l.filter((v) => v < 12).length;
    if (black || low < 80) return type + ' on the ' + (where === 'in' ? 'start of the second clip' : 'end of the first') + ': ' + black + ' black frames, darkest ' + low + ' of ' + cut[0] + ' :: ' + l.join(' '); }
  /* control: an end transition AND a start transition is "out, then in", and still goes through black */
  const both = await CUT(e, type, 'both'); if (Math.min(...both) > 12) return 'control: out-then-in should still pass through black: ' + both.join(' ');
});
noDip('4 Push does not go black at the cut', 'push');
noDip('5 Whip pan does not dip to black', 'whip');
add('4+5 between two real videos the exported file shows the other clip, not black', async (e) => {
  const cp = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
  try { cp.execSync('ffmpeg -version', { stdio: 'ignore' }); } catch (x) { console.log('     (no ffmpeg here: skipped)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-vid-')), mk = (n, fade, mix) => cp.execSync(`ffmpeg -nostdin -loglevel error -y -f lavfi -i "color=c=white:s=640x360:r=30:d=4,fade=t=${fade}:st=0:d=4,colorchannelmixer=${mix}" -f lavfi -i "sine=frequency=440:duration=4" -c:v libx264 -pix_fmt yuv420p -g 15 -c:a aac -shortest ${path.join(dir, n)}`);
  mk('a.mp4', 'out', 'gg=0.2:bb=0.2'); mk('b.mp4', 'in', 'rr=0.2:gg=0.2');                       /* a: red, fading out. b: blue, fading in. */
  const { p } = e; await p.setInputFiles('input[type=file][accept^="video"]', [path.join(dir, 'a.mp4'), path.join(dir, 'b.mp4')]);
  await p.waitForFunction(() => S().assets.filter((a) => a.kind === 'video' && a.duration > 0).length === 2, null, { timeout: 30000 });
  const run = async (type, where) => { await p.evaluate(({ type, where }) => { const A = S().assets.find((a) => /^a/.test(a.name)), B = S().assets.find((a) => /^b/.test(a.name)); S().clips.slice().forEach((c) => S().deleteClip(c.id));
      S().addClipFromAsset(A.id, vtrack(), 0); const a = S().clips[S().clips.length - 1].id; S().updateClip(a, { start: 0, duration: 2, sourceStart: 1 });
      S().addClipFromAsset(B.id, vtrack(), 2); const b = S().clips[S().clips.length - 1].id; S().updateClip(b, { start: 2, duration: 2, sourceStart: 1 });
      if (type) S().setClipTransition(where === 'out' ? a : b, where, { type, duration: 0.6 }); }, { type, where });
    await p.waitForTimeout(700); await p.evaluate(() => [...document.querySelectorAll('.ncmod')].forEach((m) => m.remove())); const x = await e.exportIt(); return x.frames; };
  const plain = await run('', ''); if (plain.length < 110 || plain[30].m[0] < 60 || plain[90].m[2] < 60) return 'control: the two videos did not export as red then blue: ' + plain.length + ' frames';
  /* the first clip fades out: what is under it must be the second clip's first frame (blue about 63), not black and not some other frame */
  const out = await run('fade', 'out'), blueAtCut = out[58].m[2], first = plain[60].m[2];
  if (Math.abs(blueAtCut - first) > 14) return 'under a fade out, blue just before the cut is ' + Math.round(blueAtCut) + ', the next clip starts at ' + Math.round(first);
  /* the second clip pushes in: the first is still there on its last frame (red about 63) while it goes */
  const inn = await run('push', 'in'), redAfter = inn[62].m[0], last = plain[59].m[0];
  if (redAfter < last * 0.6) return 'under a push in, red just after the cut is ' + Math.round(redAfter) + ', the last frame of the first clip had ' + Math.round(last);
});

add('12 a request that fails once is asked again, and a broken answer is said in words', async (e) => {
  const { p, c } = e;
  await c.addInitScript(() => { const nat = window.fetch; window.__hits = {};
    window.fetch = function (input) { const u = String((input && input.url) || input), m = /__t=(\w+)/.exec(u); if (!m) return nat.apply(this, arguments);
      const k = m[1], n = window.__hits[k] = (window.__hits[k] || 0) + 1, dead = () => Promise.reject(new TypeError('Failed to fetch'));
      if (k === 'flaky') return n === 1 ? dead() : Promise.resolve(new Response('{"ok":1}'));
      if (k === 'cut') return Promise.resolve(new Response(new ReadableStream({ start(q) { q.enqueue(new TextEncoder().encode('{"a":')); setTimeout(() => q.error(new TypeError('Failed to fetch')), 30); } })));
      if (k === 'notjson') return Promise.resolve(new Response('<html>'));
      return dead(); }; });
  await p.reload(); await p.waitForFunction(() => window.fetch && window.fetch.__ncTimed, null, { timeout: 30000 });
  const r = await p.evaluate(async () => { const W = 'https://novaclip-ai.eskondori-pt.workers.dev/x?__t=', out = {}, why = (x) => ({ m: String(x && x.message), un: !!(x && x.unreachable), name: x && x.name });
    out.flaky = await fetch(W + 'flaky').then((r) => r.json()).then((j) => 'ok' + j.ok, (x) => 'FAILED ' + x.message); out.flakyHits = __hits.flaky;
    out.post = await fetch(W + 'post', { method: 'POST', body: '{}' }).then(() => ({ m: 'resolved' }), why); out.postHits = __hits.post;
    out.dead = await fetch(W + 'dead').then(() => ({ m: 'resolved' }), why); out.deadHits = __hits.dead;
    out.cut = await fetch(W + 'cut').then((r) => r.json()).then(() => ({ m: 'resolved' }), why);
    out.notjson = await fetch(W + 'notjson').then((r) => r.json()).then(() => ({ m: 'resolved' }), why);
    out.other = await fetch('https://example.invalid/x?__t=other').then(() => ({ m: 'resolved' }), why); out.otherHits = __hits.other;
    const pe = window.ncPlainError || ((x) => x.message); out.words = pe(new TypeError('Failed to fetch')); out.kept = pe(new Error('That file is bigger than 60 MB.')); return out; });
  const raw = /failed to fetch|aborted|networkerror/i;
  if (r.other.m !== 'Failed to fetch' || r.otherHits !== 1) return 'control: a request to somebody else should be left exactly as it was: ' + JSON.stringify(r.other) + ' x' + r.otherHits;
  if (r.notjson.name !== 'SyntaxError') return 'control: an answer that arrived but is not JSON should still say so: ' + JSON.stringify(r.notjson);
  if (r.kept !== 'That file is bigger than 60 MB.') return 'control: an error with its own words keeps them: ' + r.kept;
  if (r.flaky !== 'ok1' || r.flakyHits !== 2) return 'a GET that failed once: ' + r.flaky + ' after ' + r.flakyHits + ' tries';
  if (r.postHits !== 1) return 'a POST must not be sent twice: sent ' + r.postHits + ' times';
  if (raw.test(r.post.m) || !r.post.un) return 'a failed POST says: ' + r.post.m;
  if (r.deadHits !== 2 || raw.test(r.dead.m) || !r.dead.un) return 'a GET that keeps failing: ' + r.deadHits + ' tries, says: ' + r.dead.m;
  if (raw.test(r.cut.m) || !r.cut.un) return 'an answer cut off halfway says: ' + r.cut.m;
  if (raw.test(r.words) || r.words.length < 20) return 'ncPlainError gives: ' + r.words;
});

add('6 a long export is not held in memory: the file is written in pieces and the sound is mixed in pieces', async (e) => {
  const cp = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
  try { cp.execSync('ffmpeg -version', { stdio: 'ignore' }); } catch (x) { console.log('     (no ffmpeg here: skipped)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-long-')), ff = (args) => cp.execSync('ffmpeg -nostdin -loglevel error -y ' + args, { cwd: dir, maxBuffer: 1 << 28 });
  ff(`-f lavfi -i "sine=frequency=330:duration=62" -c:a pcm_s16le tone.wav`);
  ff(`-f lavfi -i "nullsrc=s=640x360:r=30:d=5,geq=lum='random(1)*255':cb=128:cr=128" -c:v libx264 -preset ultrafast -crf 18 -pix_fmt yuv420p -g 30 noise.mp4`);   /* nothing compresses worse than noise: a big file from a short test */
  const { p } = e; await p.setInputFiles('input[type=file][accept^="video"]', [path.join(dir, 'tone.wav'), path.join(dir, 'noise.mp4')]);
  await p.waitForFunction(() => S().assets.filter((a) => a.duration > 0).length === 2, null, { timeout: 60000 });
  await p.evaluate(() => { S().clips.slice().forEach((c) => S().deleteClip(c.id)); const A = S().assets.find((a) => a.kind === 'audio'), V = S().assets.find((a) => a.kind === 'video');
    S().addClipFromAsset(A.id, S().tracks.find((t) => t.kind === 'audio').id, 0); for (let i = 0; i < 12; i++) S().addClipFromAsset(V.id, vtrack(), i * 5);
    S().clips.filter((c) => c.assetId === V.id).forEach((c) => S().updateClip(c.id, { volume: 0 }));
    /* measured from outside the exporter: the longest stretch of sound mixed in one go, and the biggest single block handed over as the file */
    window.__mem = { sound: 0, block: 0 }; const OAC = window.OfflineAudioContext, B = window.Blob;
    window.OfflineAudioContext = function (ch, len, rate) { if (typeof ch === 'object') { len = ch.length; rate = ch.sampleRate; } __mem.sound = Math.max(__mem.sound, len / rate); return new OAC(...arguments); }; window.OfflineAudioContext.prototype = OAC.prototype;
    window.Blob = function (parts, opt) { (parts || []).forEach((x) => { if (x && typeof x.byteLength === 'number') __mem.block = Math.max(__mem.block, x.byteLength); }); return new B(parts || [], opt); }; window.Blob.prototype = B.prototype; });
  await p.waitForTimeout(800); await p.evaluate(() => [...document.querySelectorAll('.ncmod')].forEach((m) => m.remove()));
  const x = await e.exportIt({ bitrate: 8 }, 500000), file = await x.file.path(), size = fs.statSync(file).size, mem = await p.evaluate(() => window.__mem);
  /* controls: it is a real, whole video with its sound, and a big one */
  if (size < 30 * 1048576) return 'control: the export should be a big file, it is ' + (size / 1048576).toFixed(1) + ' MB';
  const probe = String(cp.execSync(`ffprobe -v error -show_entries stream=codec_type,nb_frames,duration -of compact "${file}"`));
  const vf = +(/codec_type=video\|duration=[\d.]+\|nb_frames=(\d+)/.exec(probe) || [])[1], ad = +(/codec_type=audio\|duration=([\d.]+)/.exec(probe) || [])[1];
  if (vf !== x.frames.length || !(vf >= 1700)) return 'control: the file holds ' + vf + ' frames, ' + x.frames.length + ' were made :: ' + probe;
  if (!(Math.abs(ad - vf / 30) < 1)) return 'control: ' + (vf / 30) + 's of picture and ' + ad + 's of sound';
  let bad = ''; try { bad = String(cp.execSync(`ffmpeg -nostdin -v error -i "${file}" -f null - 2>&1`, { maxBuffer: 1 << 26 })).trim(); } catch (er) { bad = 'ffmpeg could not read it'; }
  if (bad) return 'control: the file does not decode cleanly: ' + bad.slice(0, 200);
  /* the tone is one steady note from start to end: a join between two pieces of the mix that dropped or doubled anything would show as a dip or a jump */
  const pcm = cp.execSync(`ffmpeg -nostdin -v error -i "${file}" -vn -ac 1 -ar 8000 -f s16le -`, { maxBuffer: 1 << 26 }), rms = [];
  for (let i = 8000; i + 400 <= pcm.length / 2 - 8000; i += 400) { let q = 0; for (let j = 0; j < 400; j++) { const v = pcm.readInt16LE((i + j) * 2); q += v * v; } rms.push(Math.sqrt(q / 400)); }
  const lo = Math.min(...rms), hi = Math.max(...rms); if (!(lo > 1000 && lo / hi > 0.9)) return 'the sound is not steady across the joins: loudness runs from ' + Math.round(lo) + ' to ' + Math.round(hi);
  /* and the two things that were wrong */
  if (mem.sound > 40) return 'the sound was mixed ' + Math.round(mem.sound) + ' seconds in one go (the timeline is ' + Math.round(vf / 30) + 's)';
  if (mem.block > 8 * 1048576) return 'the file was handed over as one block of ' + (mem.block / 1048576).toFixed(1) + ' MB (the file is ' + (size / 1048576).toFixed(1) + ' MB)';
});

add('6 the sound mixed in pieces is the same sound as the whole mix: fades, speed and a reversed clip, across the joins', async (e) => {
  const cp = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
  try { cp.execSync('ffmpeg -version', { stdio: 'ignore' }); } catch (x) { console.log('     (no ffmpeg here: skipped)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-mix-'));   /* a rising note, so that sound put a moment early or late is a different sound */
  cp.execSync(`ffmpeg -nostdin -loglevel error -y -f lavfi -i "aevalsrc='0.5*sin(2*PI*(200+9*t)*t)':s=48000:d=70" -c:a pcm_s16le chirp.wav`, { cwd: dir });
  const { p } = e; await p.setInputFiles('input[type=file][accept^="video"]', [path.join(dir, 'chirp.wav')]);
  await p.waitForFunction(() => S().assets.filter((a) => a.kind === 'audio' && a.duration > 0).length === 1, null, { timeout: 30000 });
  const r = await p.evaluate(async () => { S().clips.slice().forEach((c) => S().deleteClip(c.id)); const A = S().assets.find((a) => a.kind === 'audio'), at = S().tracks.find((t) => t.kind === 'audio').id;
    const put = (start, patch) => { S().addClipFromAsset(A.id, at, start); const c = S().clips[S().clips.length - 1]; S().updateClip(c.id, patch); };
    put(0, { duration: 26, sourceStart: 1.5, fadeIn: 2, fadeOut: 1.5, volume: 0.8 });
    put(26.5, { duration: 11, sourceStart: 4, speed: { rate: 2, reverse: false }, fadeIn: 5 });  /* half way up its fade-in where the second piece is begun (28s), and still fading at the join (30s) */
    put(38, { duration: 24.5, sourceStart: 10, fadeOut: 7, volume: 0.6 });                        /* part way down its fade-out where the third piece is begun (58s) */
    put(63, { duration: 5, sourceStart: 20, speed: { rate: 1, reverse: true } });
    const X = NC_EXPORT_OFFLINE._sound; if (!X) return { none: true };
    const secs = 68, whole = await X.whole(secs), rows = await X.rows(), L = whole.getChannelData(0), n = L.length, got = new Float32Array(n); let longest = 0;
    for (let t0 = 0; t0 < secs; t0 += X.PIECE) { const t1 = Math.min(secs, t0 + X.PIECE), pc = await X.piece(rows, t0, t1); if (!pc) continue; longest = Math.max(longest, pc.buf.duration);
      const d = pc.buf.getChannelData(0), o = Math.round(t0 * 48000); for (let i = 0; i + pc.skip < d.length && o + i < n; i++) got[o + i] = d[pc.skip + i]; }
    let worst = 0, where = 0, shifted = 0, loud = 0; for (let i = 0; i < n; i++) { const d = Math.abs(got[i] - L[i]); if (d > worst) { worst = d; where = i / 48000; } if (i > 480) shifted = Math.max(shifted, Math.abs(got[i - 480] - L[i])); loud = Math.max(loud, Math.abs(L[i])); }
    return { worst, where, shifted, loud, longest, fades: S().clips.map((c) => (c.fadeIn || 0) + '/' + (c.fadeOut || 0)).join(','), speeds: S().clips.map((c) => (c.speed && c.speed.rate) + (c.speed && c.speed.reverse ? 'r' : '')).join(',') }; });
  if (r.none) return 'there is no way to mix the sound in pieces';
  if (r.speeds !== '1,2,1,1r') return 'control: the clips are not as set: ' + r.speeds;
  if (r.fades !== '2/1.5,5/0,0/7,0/0') return 'control: the fades are not as set: ' + r.fades;
  if (!(r.loud > 0.3)) return 'control: the whole mix is silent';
  if (!(r.shifted > 0.2)) return 'control: the same sound a hundredth of a second late should read as different, it differs by ' + r.shifted;
  if (r.longest > 40) return 'a piece was ' + r.longest + 's long';
  if (process.env.NC_SHOW) console.log('     worst difference ' + r.worst + ' at ' + r.where.toFixed(2) + 's');
  if (r.worst > 0.002) return 'the pieces differ from the whole mix by ' + r.worst.toFixed(4) + ' at ' + r.where.toFixed(2) + 's';
});

add('13 two tabs do not export at the same moment: the second waits its turn, says so, and then makes its file', async (e) => {
  const cp = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
  try { cp.execSync('ffmpeg -version', { stdio: 'ignore' }); } catch (x) { console.log('     (no ffmpeg here: skipped)'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-tabs-'));
  cp.execSync(`ffmpeg -nostdin -loglevel error -y -f lavfi -i "testsrc2=s=640x360:r=30:d=5" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -g 30 v.mp4`, { cwd: dir });
  const { p, c } = e, q = await c.newPage(), errs2 = []; q.on('pageerror', (x) => errs2.push(String(x).slice(0, 200))); q.on('crash', () => errs2.push('the second tab crashed'));
  await q.addInitScript(() => { try { localStorage.removeItem('novaclip_project_current'); } catch (x) {} });
  await q.goto('https://novaclip.org/editor.html'); await q.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE, null, { timeout: 40000 });
  const fill = async (pg, n) => { await pg.bringToFront(); await pg.setInputFiles('input[type=file][accept^="video"]', [path.join(dir, 'v.mp4')]); await pg.waitForFunction(() => __ncStore.getState().assets.filter((a) => a.kind === 'video' && a.duration > 0).length >= 1, null, { timeout: 30000 });
    await pg.evaluate((n) => { const st = () => __ncStore.getState(); st().clips.slice().forEach((c) => st().deleteClip(c.id)); const V = st().assets.find((a) => a.kind === 'video'), tr = st().tracks.find((t) => t.kind === 'video').id; for (let i = 0; i < n; i++) st().addClipFromAsset(V.id, tr, i * 5); }, n); await pg.waitForTimeout(500); };
  const go = async (pg) => { await pg.bringToFront(); await pg.evaluate(() => { [...document.querySelectorAll('.ncmod')].forEach((m) => m.remove()); __ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 480, fps: 30, bitrate: 2, codec: 'H.264', format: 'MP4' } }); });
    await pg.waitForTimeout(700); const dl = pg.waitForEvent('download', { timeout: 200000 }); dl.catch(() => {}); await pg.getByRole('button', { name: 'Start Export' }).click({ timeout: 10000 }); return { dl }; };
  const made = (pg) => pg.evaluate(() => { const L = NC_EXPORT_OFFLINE.last; return (L && L.frames) || 0; });
  await fill(p, 12); await fill(q, 1);
  const d1 = await go(p); await p.waitForFunction(() => NC_EXPORT_OFFLINE.last && NC_EXPORT_OFFLINE.last.frames > 5, null, { timeout: 60000 });   /* the first is under way */
  const d2 = await go(q); await q.waitForTimeout(2500);
  const mid = { first: await made(p), second: await made(q), said: await q.evaluate(() => { const b = document.querySelector('.nc-export-turn'); return b ? b.textContent : ''; }) };
  const f1 = await d1.dl, after1 = await made(q), f2 = await d2.dl, s1 = fs.statSync(await f1.path()).size, s2 = fs.statSync(await f2.path()).size, end = { first: await made(p), second: await made(q), said: await q.evaluate(() => !!document.querySelector('.nc-export-turn')) };
  await q.close();
  /* controls: both tabs finish with a whole file */
  if (errs2.length) return 'control: the second tab: ' + errs2[0];
  if (end.first !== 1800 || end.second !== 150) return 'control: the files should hold 1800 and 150 frames, they hold ' + end.first + ' and ' + end.second;
  if (s1 < 50000 || s2 < 20000) return 'control: a file is nearly empty: ' + s1 + ' and ' + s2 + ' bytes';
  if (!(mid.first > 5 && mid.first < 1800)) return 'control: the first export should be under way when the second is asked for, it had made ' + mid.first + ' frames';
  if (mid.second > 0) return 'the second tab was exporting while the first still was: ' + mid.second + ' frames made with the first at ' + mid.first + ' of 1800';
  if (!/another novaclip tab/i.test(mid.said)) return 'the second tab is waiting and does not say why: "' + mid.said + '"';
  if (after1 > 60) return 'the second export had made ' + after1 + ' frames by the time the first finished';
  if (end.said) return 'the notice is still on the screen after the export';
});

add('13 "Start now" begins the export without waiting for the other tab', async (e) => {
  const { p, c } = e, q = await c.newPage();
  await q.addInitScript(() => { try { localStorage.removeItem('novaclip_project_current'); } catch (x) {} });
  await q.goto('https://novaclip.org/editor.html'); await q.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE && window.__ncStamp, null, { timeout: 40000 }).catch(() => {});
  if (!(await q.evaluate(() => typeof window.__ncExportTurn === 'function'))) { await q.close(); return 'exports do not take turns'; }
  /* the other tab holds the turn, as it does while it exports, and never lets go */
  await p.evaluate(() => { navigator.locks.request('nc-export', () => new Promise(() => {})); }); await p.waitForTimeout(300);
  await q.bringToFront(); await q.evaluate(() => { const st = () => __ncStore.getState(), tr = st().tracks.find((t) => t.kind === 'text') || st().tracks[0]; st().addTextClip ? st().addTextClip() : null; });
  const n = await q.evaluate(() => __ncStore.getState().clips.length); if (!n) { await q.evaluate(() => { const st = __ncStore.getState(); (st.addText || st.addTitle || (() => {}))(); }); }
  if (!(await q.evaluate(() => __ncStore.getState().clips.length))) { await q.close(); return 'control: could not put anything on the second tab\'s timeline'; }
  await q.evaluate(() => { __ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 480, fps: 30, bitrate: 2, codec: 'H.264', format: 'MP4' } }); }); await q.waitForTimeout(700);
  const dl = q.waitForEvent('download', { timeout: 90000 }); dl.catch(() => {}); await q.getByRole('button', { name: 'Start Export' }).click({ timeout: 10000 });
  const btn = q.locator('.nc-export-turn button'); await btn.waitFor({ timeout: 8000 }); await q.waitForTimeout(1200);
  const waiting = await q.evaluate(() => (NC_EXPORT_OFFLINE.last && NC_EXPORT_OFFLINE.last.frames) || 0); if (waiting) { await q.close(); return 'control: it should be waiting, it has made ' + waiting + ' frames'; }
  await btn.click(); let ok = true; await dl.catch(() => { ok = false; }); const gone = await q.evaluate(() => !document.querySelector('.nc-export-turn')); await q.close();
  if (!ok) return 'after "Start now" no file was made'; if (!gone) return 'the notice stayed on the screen';
});

(async () => { let bad = 0;
  for (const c of CASES.filter((c) => c.name.includes(only))) { const e = await open(c.opt || {}); let why = '';
    try { why = await c.run(e); } catch (x) { why = 'threw: ' + String(x && x.message || x).slice(0, 400); }
    if (!why && !c.errorsOk && e.errs.length) why = 'page errors: ' + e.errs.slice(0, 3).join(' | ');
    console.log(why ? 'FAIL' : 'ok  ', c.name, why || ''); if (why) bad++; await e.close(); }
  process.exit(bad ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
