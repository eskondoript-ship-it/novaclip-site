/* The photo editor with a made-up picture in it, and hands to use it with. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
exports.photo = async (r, ctx = {}, keys = {}) => {
  const c = ctx.newPage ? ctx : await r.newCtx({ viewport: { width: 1280, height: 850 }, ...ctx }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e && e.message || e))); p.on('dialog', (d) => d.accept());
  await seed(p, keys); const go = async () => { await p.goto('https://novaclip.org/photo.html'); await p.waitForFunction(() => window.NC_PHOTO && NC_PHOTO.__fx && window.ncEscape); }; await go();
  const idle = () => p.waitForFunction(() => !(NC_PHOTO.busy && NC_PHOTO.busy()), null, { timeout: 120000 });
  /* code draws on g (w x h) */
  const load = async (w, h, code, type = 'image/png', name = 'a.png') => { await p.evaluate(async ([w, h, code, type, name]) => { const k = document.createElement('canvas'); k.width = w; k.height = h; new Function('g', 'w', 'h', code)(k.getContext('2d'), w, h); const b = await new Promise((y) => k.toBlob(y, type, .92)); const t = new DataTransfer(); t.items.add(new File([b], name, { type })); const i = document.getElementById('file'); i.files = t.files; i.dispatchEvent(new Event('change')); }, [w, h, code, type, name]);
    await p.waitForFunction(([w, h]) => NC_PHOTO.ready() && NC_PHOTO.doc().w === w && NC_PHOTO.doc().h === h, [w, h], { timeout: 30000 }); await p.waitForTimeout(120); };
  const px = (x, y) => p.evaluate(([x, y]) => [...NC_PHOTO.composite().getContext('2d').getImageData(x, y, 1, 1).data], [x, y]);
  const box = () => p.evaluate(() => { const b = document.getElementById('wrap').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height, z: b.width / NC_PHOTO.doc().w }; });
  const at = async (x, y) => { const b = await box(); return [b.l + x * b.z, b.t + y * b.z]; };
  const drag = async (pts, hold = 0) => { await p.mouse.move(...await at(...pts[0])); await p.mouse.down(); if (hold) await p.waitForTimeout(hold); for (const q of pts.slice(1)) await p.mouse.move(...await at(...q), { steps: 3 }); await p.mouse.up(); await p.waitForTimeout(60); };
  const tap = async (x, y) => { await p.mouse.move(...await at(x, y)); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  const tool = (t) => p.evaluate((t) => NC_PHOTO.setTool(t), t);
  const set = (q, v) => p.evaluate(([q, v]) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [q, v]);
  const press = async (q) => { await p.evaluate((q) => document.querySelector(q).click(), q); await idle(); await p.waitForTimeout(30); };
  return { p, c, errs, go, load, px, box, at, drag, tap, tool, set, press, idle, filter: (n) => press('[data-filter="' + n + '"]'), undo: () => press('#undo'), sel: (s) => p.evaluate((s) => NC_PHOTO.setSel(s), s), doc: () => p.evaluate(() => { const d = NC_PHOTO.doc(); return [d.w, d.h, d.layers.length]; }) };
};
exports.run = async (parts) => { let fails = 0; const only = (process.argv[2] || '').split(',').filter(Boolean), r = await rig();
  const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
  for (const [name, f] of Object.entries(parts)) if (!only.length || only.includes(name)) await f(r, say).catch((e) => say(false, name, String(e).slice(0, 300)));
  process.exit(fails ? 1 : 0); };
