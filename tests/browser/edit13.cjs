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
  for (const v of [0, 0.15, 0.3, 1]) out.push(await p.evaluate((v) => new Promise((r) => { window.__ncK = 1; const k = document.createElement('canvas'); k.width = 640; k.height = 360; const g = k.getContext('2d', { willReadFrequently: true }), im = new Image(); im.src = card();
    im.onload = () => { g.drawImage(im, 0, 0); if (v) NC_FX.PAINT.sharpen(g, 640, 360, v); const d = g.getImageData(0, 0, 640, 360).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
      const at = (x, y) => [...g.getImageData(x, y, 1, 1).data]; r({ mean: s / (d.length / 4) / 3, flat: at(50, 50), edge: at(239, 50), a: at(600, 300)[3] }); }; }), v));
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

(async () => { let bad = 0;
  for (const c of CASES.filter((c) => c.name.includes(only))) { const e = await open(c.opt || {}); let why = '';
    try { why = await c.run(e); } catch (x) { why = 'threw: ' + String(x && x.message || x).slice(0, 400); }
    if (!why && !c.errorsOk && e.errs.length) why = 'page errors: ' + e.errs.slice(0, 3).join(' | ');
    console.log(why ? 'FAIL' : 'ok  ', c.name, why || ''); if (why) bad++; await e.close(); }
  process.exit(bad ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
