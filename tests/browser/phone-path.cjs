/* The phone path: what somebody on a small Android phone, with the site in Indonesian, has to be able to do.
   node tests/browser/phone-path.cjs [part ...]     parts: home path windows quiet messages closing language
   Each part opens its own browser and runs in under a minute. Nothing here reaches the live servers. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const PHONE = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SITE = 'https://novaclip.org/';
let bad = 0;
const ok = (name, pass, detail) => { if (!pass) bad++; console.log((pass ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); };
const open = async (r, page, o = {}) => {
  const c = await r.newCtx({ ...PHONE, ...(o.ctx || {}) }), p = await c.newPage(); p.errs = [];
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 160)));
  await seed(p, { nc_lang: 'id', nc_trial_off: '1', ...(o.seed || {}) }); await p.goto(SITE + page); return p;
};
const parts = {};

/* home: after scrolling the whole page, no block that has been on screen is still invisible */
parts.home = async (r) => {
  for (const page of ['index.html', 'tools.html', 'pricing.html', 'learn.html']) {
    const p = await open(r, page); await p.waitForTimeout(1500);
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 400) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(90); }
    await p.waitForTimeout(700);
    const hid = await p.evaluate(() => [...document.querySelectorAll('.nc-rv.nc-in')].filter((e) => +getComputedStyle(e).opacity < 1).map((e) => (e.className + ' ' + (e.innerText || '').slice(0, 30)).replace(/\s+/g, ' ')));
    const seen = await p.evaluate(() => document.querySelectorAll('.nc-rv').length);
    ok('home: ' + page + ' has no block left invisible', hid.length === 0, hid.length + ' of ' + seen + ' hidden ' + JSON.stringify(hid.slice(0, 3)));
    await p.context().close();
  }
};

const editor = async (r, o = {}) => {
  const p = await open(r, 'editor.html', o); await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p;
};
const SIZES = [[360, 640], [320, 568], [640, 360]];

/* windows: every button of a window is inside the screen, or the window scrolls to it */
parts.windows = async (r) => {
  for (const [w, h] of SIZES) {
    const p = await editor(r, { ctx: { viewport: { width: w, height: h } } });
    await p.evaluate(() => window.__ncStore.setState({ exportOpen: true })); await p.waitForTimeout(900);
    const d = await p.evaluate(async () => {
      const o = document.querySelector('#root .fixed.inset-0.z-50'); if (!o) return null; const out = [];
      for (const e of o.querySelectorAll('button,select,input')) {
        if (!e.getClientRects().length) continue; e.scrollIntoView({ block: 'center' }); await new Promise((z) => setTimeout(z, 30));
        const q = e.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, hit = document.elementFromPoint(cx, cy);
        if (q.top < 0 || q.bottom > innerHeight || q.left < 0 || q.right > innerWidth || !(hit && (e.contains(hit) || hit.contains(e)))) out.push((e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24) + ' ' + Math.round(q.top) + '-' + Math.round(q.bottom));
      }
      o.scrollTop = 0; await new Promise((z) => setTimeout(z, 60));
      const x = o.querySelector('.btn-icon').getBoundingClientRect(), go = [...o.querySelectorAll('button')].pop().getBoundingClientRect();
      return { out, x: [Math.round(x.top), Math.round(x.bottom)], go: [Math.round(go.top), Math.round(go.bottom)] };
    });
    ok('windows: export at ' + w + 'x' + h + ', every control can be reached', d && d.out.length === 0, d ? JSON.stringify(d.out.slice(0, 4)) : 'no window');
    ok('windows: export at ' + w + 'x' + h + ', close and start are on screen when it opens', d && d.x[0] >= 0 && d.go[1] <= h, d ? JSON.stringify([d.x, d.go]) : '');
    await p.context().close();
  }
};

/* quiet: ten seconds after a page opens, nothing has opened by itself over the content */
const MAIN = ['index.html', 'editor.html', 'trends.html', 'socials.html', 'profile.html', 'photo.html', 'tools.html', 'learn.html', 'game.html', 'pricing.html'];
parts.quiet = async (r) => {
  const c = await r.newCtx(PHONE), pages = [];
  for (const page of MAIN) { const p = await c.newPage(); await seed(p, { nc_lang: 'id', nc_trial_off: '1', nc_ask_seen: null }); await p.evaluate(() => { try { sessionStorage.removeItem('nc_ask_seen'); localStorage.removeItem('nc_ask_seen'); } catch (e) {} }); await p.goto(SITE + page); pages.push([page, p]); }
  await pages[0][1].waitForTimeout(10500);
  for (const [page, p] of pages) {
    await p.bringToFront();
    const over = await p.evaluate(() => {
      const out = [];
      for (const e of document.querySelectorAll('body *')) {
        const s = getComputedStyle(e); if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .05 || s.pointerEvents === 'none') continue;
        const b = e.getBoundingClientRect(); if (b.width * b.height < innerWidth * innerHeight * .12) continue;
        if (b.height <= 64 && (b.top <= 0 || b.bottom >= innerHeight)) continue;                       /* a bar at the top or the bottom */
        const id = (e.id || '') + ' ' + String(e.className).slice(0, 50);
        if (/age|consent|cookie|nc-aurora|ncbg|bg|boot|^ ?shell/i.test(id) || (s.backgroundColor === 'rgba(0, 0, 0, 0)' && !e.innerText.trim())) continue;
        if (e.closest('#root') && !/z-50/.test(id)) continue;                                           /* the editor's own panels are the page */
        out.push(id.trim() + ' ' + Math.round(b.top) + '-' + Math.round(b.bottom) + ' "' + (e.innerText || '').trim().slice(0, 30).replace(/\s+/g, ' ') + '"');
      }
      return out;
    });
    ok('quiet: ' + page + ' has nothing opened over it after ten seconds', over.length === 0, JSON.stringify(over.slice(0, 3)));
  }
  await c.close();
  /* the card can still be opened from the menu, and on Profile it has to be usable */
  const p = await open(r, 'profile.html'); await p.waitForFunction(() => window.NC_ASK, null, { timeout: 20000 }); await p.evaluate(() => window.NC_ASK.open()); await p.waitForTimeout(600);
  const g = await p.evaluate(() => { const c = document.querySelector('.nca'); if (!c) return null; const i = c.querySelector('input,textarea'), b = c.querySelector('button.go'), cb = c.getBoundingClientRect(); return { input: Math.round(i.getBoundingClientRect().width), btnRight: Math.round(b.getBoundingClientRect().right), cardRight: Math.round(cb.right) }; });
  ok('quiet: Ask Nova opened from the menu on Profile has a usable text box', g && g.input >= 150 && g.btnRight <= g.cardRight, JSON.stringify(g));
  await p.context().close();
};

/* language: the export window in Indonesian has no English sentence */
const EN = /\b(the|and|with|your|this|that|from|for|size|rate|export|start|close|cancel|project|queue|leave|open|same|small|landscape|portrait|square|advanced|settings|save|share|ready|around)\b/i;
const ALLOW = /^(codec|format|bitrate \(mbps\)|mp4|webm|h\.26\d.*|vp9|av1|px|mb|fps|\d.*|@codec|@format)$/i;
parts.language = async (r) => {
  const p = await editor(r);
  await p.evaluate(() => { const S = window.__ncStore.getState(); const t = S.tracks.find((t) => t.kind === 'text'); S.addTextClip(t.id, 0, 'Halo'); });
  await p.evaluate(() => { document.documentElement.classList.add('ncx-adv'); window.__ncStore.setState({ exportOpen: true }); }); await p.waitForTimeout(1200);
  const tx = await p.evaluate(() => { const m = document.querySelector('#root .fixed.inset-0.z-50'); const out = []; const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const t = n.textContent.trim(); if (t.length > 1 && !n.parentElement.closest('[data-en-as]')) out.push(t); } m.querySelectorAll('[title],[aria-label]').forEach((e) => out.push(e.getAttribute('title') || e.getAttribute('aria-label'))); return out; });
  const en = tx.filter((t) => !ALLOW.test(t) && EN.test(t) && !/^Proyek|Halo/.test(t));
  ok('language: the export window in Indonesian has no English', tx.length > 12 && en.length === 0, tx.length + ' texts; English: ' + JSON.stringify(en.slice(0, 6)));
  await p.context().close();
};

(async () => {
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(parts);
  for (const n of want) { if (!parts[n]) { console.log('no such part', n); bad++; continue; } const r = await rig(); const t0 = Date.now(); try { await parts[n](r); } catch (e) { ok(n + ' ran', false, String(e.stack || e).slice(0, 400)); } await r.b.close(); console.log('     (' + n + ' took ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); }
  console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})();
