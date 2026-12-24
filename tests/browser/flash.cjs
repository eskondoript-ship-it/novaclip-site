/* HOW FAST DOES EACH EFFECT AND TRANSITION FLASH? (R3F-17)
   Every one is drawn by the editor's own code, thirty frames a second for a second
   and a half, on three kinds of picture, and measured the way WCAG 2.3.1 says:
   a flash is the brightness going up a tenth and back, over at least a quarter of
   the picture. More than three in a second fails.
   node tests/browser/flash.cjs [only,these]     (PART=1/4 for a quarter of them) */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number), only = (process.argv[2] || '').split(',').filter(Boolean);
(async () => {
  const r = await rig(), c = await r.newCtx(), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.NC_FX && NC_FX.PAINT && Object.keys(NC_FX.PAINT).length > 300, null, { timeout: 20000 }).catch(() => {});
  const out = await p.evaluate(async ({ part, parts, only, fine }) => {
    const W = 320, H = 180, BX = fine ? 40 : 16, BY = fine ? 22 : 9, FPS = 30, N = 40;
    const src = [], mk = (f) => { const k = document.createElement('canvas'); k.width = W; k.height = H; f(k.getContext('2d')); src.push(k); };
    mk((g) => { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#222'); l.addColorStop(1, '#ddd'); g.fillStyle = l; g.fillRect(0, 0, W, H); g.fillStyle = '#a63'; g.fillRect(40, 20, 50, 40); });
    mk((g) => { g.fillStyle = '#1a2030'; g.fillRect(0, 0, W, H); g.fillStyle = '#556'; g.fillRect(20, 30, 90, 40); });
    mk((g) => { g.fillStyle = '#888'; g.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? '#b5b5b5' : '#6a6a6a'; g.fillRect((i * 37) % W, (i * 23) % H, 14, 9); } });
    const lin = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 255; lin[i] = x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }
    const grid = (g) => { const d = g.getImageData(0, 0, W, H).data, o = new Float32Array(BX * BY), cnt = new Float32Array(BX * BY); for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4, a = d[i + 3] / 255; const b = ((y * BY / H) | 0) * BX + ((x * BX / W) | 0); cnt[b]++; o[b] += (.2126 * lin[d[i]] + .7152 * lin[d[i + 1]] + .0722 * lin[d[i + 2]]) * a; } for (let b = 0; b < o.length; b++) o[b] /= cnt[b]; return o; };
    /* the rate at which at least a quarter of the picture flashes */
    const rate = (fr) => { const per = []; for (let b = 0; b < BX * BY; b++) { let lo = fr[0][b], hi = lo, up = false; const ev = []; for (let i = 1; i < fr.length; i++) { const v = fr[i][b]; if (!up) { if (v < lo) lo = v; if (v - lo >= .1 && lo < .8) { ev.push(i); up = true; hi = v; } } else { if (v > hi) hi = v; if (hi - v >= .1 && v < .8) { up = false; lo = v; } } }
        let w = 0; for (let i = 0; i < ev.length; i++) { let n = 0; for (let j = i; j < ev.length && ev[j] - ev[i] < FPS; j++) n++; w = Math.max(w, n); } per.push(w); }
      per.sort((a, b) => b - a); return per[Math.floor(BX * BY / 4)]; };
    const k = document.createElement('canvas'); k.width = W; k.height = H; const g = k.getContext('2d', { willReadFrequently: true });
    const run = (paint) => { let worst = 0; for (const s of src) { const fr = []; for (let i = 0; i < N; i++) { const t = 1 + i / FPS; window.__ncFxT = t; window.__ncFrameT = t; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.clearRect(0, 0, W, H); g.drawImage(s, 0, 0); try { paint(g, i, t); } catch (e) { return 'threw ' + e.message; } fr.push(grid(g)); } worst = Math.max(worst, rate(fr)); if (worst > 8) break; } return worst; };
    const res = [], fx = Object.keys(NC_FX.PAINT).sort(), tr = Object.keys(NC_FX.TPAINT).sort(); let n = 0;
    for (const id of fx) { if (only.length ? !only.includes(id) : (n++ % parts) !== part - 1) continue; for (const v of [.5, 1]) { const w = run((g, i, t) => NC_FX.PAINT[id](g, W, H, v, t)); if (typeof w === 'string' || w > 3) res.push(['effect', id, v, w]); } if (n % 40 === 0) await new Promise((r) => setTimeout(r)); }
    /* a transition: once, over 1 second and over a third of one */
    for (const id of tr) { if (only.length ? !only.includes(id) : (n++ % parts) !== part - 1) continue; for (const len of [30, 12]) { const w = run((g, i) => { if (i < 5 || i >= 5 + len) return; NC_FX.TPAINT[id](g, W, H, (i - 5) / (len - 1), 'in', g); }); if (typeof w === 'string' || w > 3) res.push(['transition', id, len + 'f', w]); } }
    return { fx: fx.length, tr: tr.length, res };
  }, { part, parts, only, fine: !!process.env.FINE });
  console.log(JSON.stringify(out)); process.exit(out.res.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
