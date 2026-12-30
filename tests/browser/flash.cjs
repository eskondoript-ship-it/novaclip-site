/* HOW FAST DOES EACH EFFECT AND TRANSITION FLASH? (R3F-17, R4FX-01, R4FX-15)
   Every one is drawn by the editor's own code, thirty frames a second for a second and a third, on five
   kinds of picture (a bright one and a red one among them), and measured by flash-meter.js, the same meter
   every export goes through: more than three flashes a second over a quarter of the picture fails, strong
   red counted as well. The GPU ones are there too, with each of their sliders at both ends.
   Transitions are measured arriving and leaving.
   node tests/browser/flash.cjs [only,these]     PART=1/8 for an eighth of them, KIND=fx|gpu|tr|gputr for one kind */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number), only = (process.argv[2] || '').split(',').filter(Boolean);
(async () => {
  const r = await rig(), c = await r.newCtx(), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.NC_FX && window.NC_FLASH && window.NC_WEBGL && window.NC_FX_EDIT && window.NC_TRANS_UI && NC_FX.PAINT && Object.keys(NC_FX.PAINT).length > 300, null, { timeout: 30000 });
  const out = await p.evaluate(async ({ part, parts, only, kind, end }) => {
    /* no graphics card here, so the editor leaves the GPU ones out; the test asks for them */
    const add = (src) => new Promise((k, n) => { const e = document.createElement('script'); e.src = src; e.onload = k; e.onerror = n; document.head.appendChild(e); });
    await add('/vendor/isf/effects.js'); NC_WEBGL.registerISF(); await add('/vendor/gl-transitions/transitions.js'); NC_WEBGL.register();
    const W = 320, H = 180, FPS = 30, src = {};
    const mk = (name, f) => { const k = document.createElement('canvas'); k.width = W; k.height = H; f(k.getContext('2d')); src[name] = k; };
    mk('ramp', (g) => { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#222'); l.addColorStop(1, '#ddd'); g.fillStyle = l; g.fillRect(0, 0, W, H); g.fillStyle = '#a63'; g.fillRect(40, 20, 50, 40); });
    mk('dark', (g) => { g.fillStyle = '#1a2030'; g.fillRect(0, 0, W, H); g.fillStyle = '#556'; g.fillRect(20, 30, 90, 40); });
    mk('grey', (g) => { g.fillStyle = '#888'; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#b5b5b5' : '#6a6a6a'; g.fillRect((i * 37) % W, (i * 23) % H, 14, 9); } });
    mk('bright', (g) => { g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, W, H); g.fillStyle = '#9ab'; g.fillRect(60, 40, 90, 60); g.fillStyle = '#fff'; g.fillRect(200, 90, 80, 60); });
    mk('red', (g) => { g.fillStyle = '#d01010'; g.fillRect(0, 0, W, H); g.fillStyle = '#801010'; g.fillRect(40, 30, 90, 60); g.fillStyle = '#ff2010'; g.fillRect(190, 90, 90, 60); });
    const k = document.createElement('canvas'); k.width = W; k.height = H; const g = k.getContext('2d', { willReadFrequently: true });
    const run = (paint, cards, N = 45) => { let worst = 0, on = ''; for (const s of cards || Object.keys(src)) { const m = NC_FLASH.meter(true); for (let i = 0; i < N; i++) { const t = 1 + i / FPS; window.__ncFxT = t; window.__ncFrameT = t; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.clearRect(0, 0, W, H); g.drawImage(src[s], 0, 0); try { paint(g, i, t); } catch (e) { return ['threw ' + e.message, s]; } m.add(k, i / FPS); }
      const q = m.result(); if (q.perSecond === null) return ['not measured', s]; if (q.perSecond > worst) { worst = q.perSecond; on = s + (q.red === q.perSecond ? ' (red)' : ''); } } return [worst, on]; };
    const res = [], bad = (w) => typeof w[0] === 'string' || w[0] > 3, gpu = (id) => /^(isf|gl):/.test(id);
    /* the meter itself first: five flashes a second must be seen, two must not be too many */
    const beat = (hz, a, b) => run((g, i) => { g.fillStyle = Math.floor(i * hz * 2 / FPS) % 2 ? a : b; g.fillRect(0, 0, W, H); }, ['grey'])[0];
    const control = [beat(5, '#fff', '#000'), beat(2, '#fff', '#000'), beat(5, '#e00000', '#900000'), beat(2, '#e00000', '#900000')];
    /* an effect that draws the same picture at every moment cannot flash */
    const still = (id) => { const shot = (t) => { window.__ncFxT = window.__ncFrameT = t; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.clearRect(0, 0, W, H); g.drawImage(src.grey, 0, 0); try { NC_FX.PAINT[id](g, W, H, 1, t); } catch (e) { return String(Math.random()); } return new Uint32Array(g.getImageData(0, 0, W, H).data.buffer).slice(); };
      const a = shot(1); return [1.034, 1.21, 1.5, 1.87, 2.3].every((t) => { const b = shot(t); for (let i = 0; i < a.length; i += 3) if (a[i] !== b[i]) return false; return a.length === b.length; }); };
    /* one setting at each end, the others as they come */
    const settings = (id) => { const o = [['', null]]; for (const p of NC_FX_EDIT.PARAMS[id] || []) for (const v of [p.min, p.max]) if (v !== p.def) o.push([p.k + '=' + v, { [p.k]: v }]); return o; };
    const set = (id, x) => { const c = NC_FX_EDIT.cfg(id), was = Object.assign({}, c.params); Object.assign(c.params, x || {}); return () => { c.params = was; }; };
    let n = 0, ran = 0, stills = 0; const mine = (id, kd) => (only.length ? only.includes(id) : (!kind || kind === kd) && (n++ % parts) === part - 1);
    const late = () => Date.now() > end, rest = [];
    for (const id of Object.keys(NC_FX.PAINT).sort()) { if (!mine(id, gpu(id) ? 'gpu' : 'fx')) continue; if (late()) { rest.push(id); continue; } ran++; if (still(id)) { stills++; continue; }
      for (const [name, x] of settings(id)) for (const v of name ? [1] : [.5, 1]) { const back = set(id, x), w = run((g, i, t) => NC_FX.PAINT[id](g, W, H, v, t)); back(); if (bad(w)) res.push(['effect', id, v, name, ...w]); } await new Promise((r) => setTimeout(r)); }
    /* a transition: once, over 1 second and over two fifths of one */
    for (const id of Object.keys(NC_FX.TPAINT).sort()) { if (!mine(id, gpu(id) ? 'gputr' : 'tr')) continue; if (late()) { rest.push(id); continue; } ran++;
      for (const [name, x] of settings(id)) for (const dir of ['in', 'out']) for (const len of [30, 12]) { const back = set(id, x), w = run((g, i) => { if (i < 5 || i >= 5 + len) { if (dir === 'in' ? i < 5 : i >= 5 + len) g.clearRect(0, 0, W, H); return; } const q = (i - 5) / (len - 1); NC_FX.paintTransition(g, W, H, id, dir === 'in' ? q : 1 - q, dir); }, name ? ['bright', 'red'] : ['ramp', 'bright', 'red'], len + 9); back(); if (bad(w)) res.push(['transition', id, dir + ' ' + len + 'f', name, ...w]); } await new Promise((r) => setTimeout(r)); }
    return { control, stills, ran, rest, res };
  }, { part, parts, only, kind: process.env.KIND || '', end: Date.now() + (Number(process.env.SECS) || 100) * 1000 });
  const ok = out.control.join() === '5,2,5,2' && out.ran > 0 && !out.res.length && !out.rest.length;
  console.log((ok ? 'ok   ' : 'FAIL ') + out.ran + ' measured (' + out.stills + ' do not move), meter control ' + out.control.join() + (out.rest.length ? ', NOT REACHED: ' + out.rest.join() : '')); out.res.forEach((x) => console.log('  ' + JSON.stringify(x))); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
