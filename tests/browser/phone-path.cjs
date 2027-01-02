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

/* path: add a picture, add words, press Export, get the file. Every press is a real tap on something that is
   on the screen at that moment, and the page is never scrolled to find it. */
const onScreen = async (p, sel, name) => {
  const l = typeof sel === 'string' ? p.locator(sel).first() : sel; await l.waitFor({ state: 'visible', timeout: 15000 });
  const b = await l.boundingBox(), v = p.viewportSize();
  const inside = b && b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1;
  const hit = inside && await l.evaluate((e) => { const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!h && (e.contains(h) || h.contains(e)); });
  ok('path: ' + name + ' is on the screen and not covered', !!(inside && hit), b ? JSON.stringify([Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]) + (hit ? '' : ' covered') : 'missing');
  return l;
};
parts.path = async (r) => {
  for (const [w, h] of [[360, 640], [412, 760]]) {
    const p = await editor(r, { ctx: { viewport: { width: w, height: h }, acceptDownloads: true } }), tag = ' (' + w + 'x' + h + ')';
    await p.evaluate(() => { window.__maxY = 0; addEventListener('scroll', () => { window.__maxY = Math.max(window.__maxY, scrollY); }, true); });
    const add = await onScreen(p, '#ncp-add button', 'the add button' + tag);
    await p.waitForFunction(() => /Tambah/.test(document.querySelector('#ncp-add button').innerText), null, { timeout: 5000 }).catch(() => {});
    const label = (await add.innerText()).trim();
    ok('path: the add button is in Indonesian' + tag, /Tambah/.test(label), label);
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), add.tap()]);
    await fc.setFiles(require('path').join(__dirname, '..', '..', 'icons/icon-512.png'));
    await p.waitForFunction(() => window.__ncStore.getState().clips.length === 1, null, { timeout: 15000 }).catch(() => {});
    ok('path: the picture is on the timeline by itself' + tag, await p.evaluate(() => window.__ncStore.getState().clips.length === 1));
    const x = p.locator('.ncmod .ncmod-x'); if (await x.count()) { await onScreen(p, x, 'the cross of the upload check' + tag); await x.tap(); await p.waitForTimeout(300); }
    await (await onScreen(p, '#ncp-bar button[data-k=text]', 'Text in the bar' + tag)).tap(); await p.waitForTimeout(500);
    const box = await onScreen(p, '#root > div > div.flex-1 > div:first-child textarea', 'the box for the words' + tag);
    await box.tap(); await box.fill('Halo dari ponsel');
    const addText = p.locator('#root > div > div.flex-1 > div:first-child button').filter({ hasText: /^(Tambah Teks|Add Text)$/ });
    await (await onScreen(p, addText, 'Add text' + tag)).tap(); await p.waitForTimeout(500);
    ok('path: the words are on the timeline' + tag, await p.evaluate(() => window.__ncStore.getState().clips.some((c) => c.kind === 'text')));
    await (await onScreen(p, '#ncp-head button', 'the cross of the sheet' + tag)).tap(); await p.waitForTimeout(300);
    await (await onScreen(p, '#root > div > header > .ml-auto > button:last-child', 'Export' + tag)).tap(); await p.waitForTimeout(900);
    await p.locator('#ncx-quality').selectOption({ index: 0 }); await p.locator('#ncx-fps').selectOption({ index: 0 }).catch(() => {});
    const go = await onScreen(p, p.locator('#root .fixed.inset-0.z-50 > .glass-strong > div:last-child button').last(), 'Start export' + tag);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 50000 }).catch(() => null), go.tap()]);
    ok('path: a video file came out' + tag, !!dl && /\.(mp4|webm)$/.test(dl.suggestedFilename()), dl ? dl.suggestedFilename() : 'no file in 50 s');
    const done = p.locator('.ncx-done'); await done.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {}); await p.waitForFunction(() => /Simpan/.test((document.querySelector('.ncx-done') || {}).innerText || ''), null, { timeout: 5000 }).catch(() => {});
    ok('path: the window says the video is ready, with Save and Share' + tag, (await done.count()) > 0 && /Simpan/.test(await done.innerText()) && /Bagikan/.test(await done.innerText()), (await done.count()) ? (await done.innerText()).replace(/\s+/g, ' ') : 'no card');
    ok('path: the page was never scrolled' + tag, (await p.evaluate(() => window.__maxY)) === 0, 'furthest scroll ' + await p.evaluate(() => window.__maxY));
    ok('path: no script error' + tag, p.errs.length === 0, JSON.stringify(p.errs.slice(0, 2)));
    await p.context().close();
  }
};

/* closing: every tool in the editor opens with a close button that is on the screen, and it closes */
parts.closing = async (r) => {
  const p = await editor(r);
  /* through the big button, as a person does: a file that arrives any other way is left for the tool that asked for it */
  { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#ncp-add button').tap()]); await fc.setFiles(require('path').join(__dirname, '..', '..', 'icons/icon-512.png')); }
  await p.waitForFunction(() => window.__ncStore.getState().clips.length === 1, null, { timeout: 15000 });
  await p.waitForSelector('.ncmod .ncmod-x', { timeout: 15000 }).catch(() => {});
  ok('closing: the safety check after an upload can be closed (nothing lies on its x)', await p.evaluate(() => { const x = document.querySelector('.ncmod .ncmod-x'); if (!x) return true; const q = x.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!t && (t === x || x.contains(t)); }));
  await p.evaluate(() => { const x = document.querySelector('.ncmod .ncmod-x'); if (x) x.click(); const S = window.__ncStore.getState(); S.selectClip(S.clips[0].id); }); await p.waitForTimeout(300);
  await p.locator('#ncp-bar button[data-k=more]').tap(); await p.waitForTimeout(400);
  const n = await p.locator('#ncp-more > div:first-of-type button').count();
  ok('closing: More lists the tools', n >= 20, n + ' tools');
  const WIN = '.nctr,.nckit-veil,.ncph-veil,.ncfo-veil,.ncvc,#ncvc,.ncss,#ncss,.nctool-p,.nced,.nc3d,.ncmv,.nccn,.ncf-menu,.nclk,.nccap,.ncdir';
  for (let i = 0; i < n; i++) {
    if (!(await p.evaluate(() => document.documentElement.classList.contains('ncp-s-more')))) { await p.locator('#ncp-bar button[data-k=more]').tap(); await p.waitForTimeout(300); }
    const b = p.locator('#ncp-more > div:first-of-type button').nth(i), name = (await b.innerText()).trim().replace(/\s+/g, ' ');
    await b.scrollIntoViewIfNeeded(); await b.tap();
    await p.waitForFunction((WIN) => document.documentElement.classList.contains('ncp-s-tool') || [...document.querySelectorAll(WIN)].some((e) => e.getClientRects().length), WIN, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(500);
    const st = await p.evaluate((WIN) => {
      const vis = (e) => { if (!e || !e.getClientRects().length) return false; const q = e.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return q.top >= 0 && q.bottom <= innerHeight && q.left >= 0 && q.right <= innerWidth && q.width >= 40 && q.height >= 40 && !!h && (e.contains(h) || h.contains(e)); };
      const H = document.documentElement, w = [...document.querySelectorAll(WIN)].filter((e) => e.getClientRects().length);
      const head = document.querySelector('#ncp-head button'); let x = vis(head) ? head : null, how = 'sheet';
      if (!x) { how = 'own'; for (const e of w) for (const c of e.querySelectorAll('button')) if (!x && (/(^|[\s-])x$/.test(c.className) || /^[×✕]$/.test(c.textContent.trim())) && vis(c)) x = c; }
      const pv = document.querySelector('#root canvas').getBoundingClientRect(), top = w.length ? Math.min(...w.map((e) => e.getBoundingClientRect().top)) : 0;
      if (x) x.setAttribute('data-test-x', '1');
      return { open: H.classList.contains('ncp-s-tool') || w.length > 0, how: x ? how : 'none', full: H.classList.contains('ncp-full'), seesVideo: !w.length || top >= pv.bottom - 2 };
    }, WIN);
    ok('closing: ' + name + ' opens with a close button on the screen', st.open && st.how !== 'none', JSON.stringify(st));
    if (st.how !== 'none') { await p.locator('[data-test-x]').tap(); await p.waitForTimeout(450); await p.evaluate(() => document.querySelectorAll('[data-test-x]').forEach((e) => e.removeAttribute('data-test-x'))); }
    const left = await p.evaluate((WIN) => [...document.querySelectorAll(WIN)].filter((e) => e.getClientRects().length).map((e) => e.className).join(',') + (document.documentElement.classList.contains('ncp-open') ? ' sheet' : ''), WIN);
    ok('closing: ' + name + ' closes', left === '', left);
    if (left) await p.evaluate((WIN) => { document.querySelectorAll(WIN).forEach((e) => e.remove()); window.NC_PHONE.shut(); }, WIN);
  }
  /* PH-13: the name of a track can be read, and its switches open from one button */
  await p.evaluate(() => window.NC_PHONE.closeAll()); await p.waitForTimeout(700);
  const tk = await p.evaluate(() => [...document.querySelectorAll('#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center')].map((row) => { const n = row.children[1].getBoundingClientRect(), b = row.querySelector('.ncp-trk-more'), q = b && b.getBoundingClientRect(); return { name: row.children[1].textContent.trim(), nw: Math.round(n.width), more: q ? [Math.round(q.width), Math.round(q.height), Math.round(q.right)] : null }; }));
  ok('closing: every track shows its name', tk.length > 0 && tk.every((t) => t.name && t.nw >= 40), JSON.stringify(tk.map((t) => [t.name, t.nw])));
  ok('closing: every track has one 44px options button, inside its row', tk.every((t) => t.more && t.more[0] >= 44 && t.more[1] >= 44 && t.more[2] <= 176), JSON.stringify(tk.map((t) => t.more)));
  await p.evaluate(() => document.querySelector('.ncp-trk-more').scrollIntoView({ block: 'center' })); await p.waitForTimeout(250);
  await p.locator('.ncp-trk-more').first().tap(); await p.waitForTimeout(350);
  const sw = await p.evaluate(() => [...document.querySelectorAll('[data-ncp-open] > div.flex.items-center button')].map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; }));
  ok('closing: it opens the track switches, each 44px and on screen', sw.length >= 3 && sw.every((q) => q[2] - q[0] >= 44 && q[3] - q[1] >= 44 && q[0] >= 0 && q[2] <= 360 && q[1] >= 0 && q[3] <= 640), JSON.stringify(sw));
  const before = await p.evaluate(() => JSON.stringify(window.__ncStore.getState().tracks[0]));
  await p.locator('[data-ncp-open] > div.flex.items-center button').first().tap(); await p.waitForTimeout(300);
  ok('closing: and a switch still works', before !== await p.evaluate(() => JSON.stringify(window.__ncStore.getState().tracks[0])));
  await p.touchscreen.tap(180, 150); await p.waitForTimeout(300);
  ok('closing: a tap elsewhere closes them', await p.evaluate(() => !document.querySelector('[data-ncp-open]')));
  ok('closing: no script error', p.errs.length === 0, JSON.stringify(p.errs.slice(0, 2)));
  await p.context().close();
};

/* messages: nothing the site says to somebody is under the Help button. The case that was measured: a new
   account presses Post on Socials and "Set a name first" was half under Help, so posting looked dead. */
parts.messages = async (r) => {
  const c = await r.newCtx({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await seed(p, { nc_lang: 'id', nc_trial_off: '1' });
  await p.evaluate(() => localStorage.removeItem('nc_username'));
  await p.goto('https://novaclip.org/socials.html'); await p.waitForTimeout(2500);
  const help = () => p.evaluate(() => { const b = document.getElementById('nchq-btn'); if (!b || getComputedStyle(b).display === 'none') return null; const q = b.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; });
  const h0 = await help();
  ok('messages: Help is a 44px circle on a phone', !!h0 && Math.round(h0[2] - h0[0]) === 44 && Math.round(h0[3] - h0[1]) === 44, JSON.stringify(h0));
  await p.evaluate(() => { if (!document.getElementById('tvPostText').getClientRects().length) document.getElementById('tvCreate').click(); }); await p.waitForTimeout(500);
  await p.fill('#tvPostText', 'Halo semua');
  await p.evaluate(() => { document.activeElement && document.activeElement.blur(); document.getElementById('tvPostGo').click(); });
  await p.waitForTimeout(1200);
  const m = await p.evaluate(() => { const n = document.getElementById('tvPostNeed'); if (!n) return null; const q = n.getBoundingClientRect(), g = document.getElementById('tvPostGo').getBoundingClientRect(), a = n.querySelector('a').getBoundingClientRect(); return { text: n.innerText, box: [q.left, q.top, q.right, q.bottom], go: [g.top, g.bottom], link: [a.width, a.height, n.querySelector('a').getAttribute('href')], kept: document.getElementById('tvPostText').value }; });
  ok('messages: the reason is said inside the post window', !!m && /nama/i.test(m.text), m ? m.text.replace(/\n/g, ' | ') : 'no message');
  if (m) {
    ok('messages: it is above the Post button, and both are on screen', m.box[3] <= m.go[0] + 1 && m.box[1] >= 52 && m.go[1] <= 640, JSON.stringify([m.box, m.go]));
    ok('messages: it has a 44px button that opens the name setting', m.link[1] >= 44 && /profile\.html/.test(m.link[2]), JSON.stringify(m.link));
    ok('messages: what was typed is still there', m.kept === 'Halo semua', m.kept);
    const h = await help();
    const hit = h && !(h[0] >= m.box[2] || h[2] <= m.box[0] || h[1] >= m.box[3] || h[3] <= m.box[1]);
    ok('messages: Help does not cover it', !hit, JSON.stringify(h));
  }
  /* the corner messages: shown at the top on a phone, where Help is not */
  await p.evaluate(() => { document.getElementById('tvPostText').value = ''; document.getElementById('tvPostGo').click(); });
  await p.waitForTimeout(500);
  const t = await p.evaluate(() => { const e = document.querySelector('#tvToasts .tv-toast'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom, e.innerText]; });
  const h2 = await help();
  ok('messages: a short message is shown whole, away from Help', !!t && t[0] >= 0 && t[2] <= 360 && t[1] >= 52 && (!h2 || t[3] <= h2[1] || t[1] >= h2[3]), JSON.stringify([t, h2]));
  /* Help steps aside while something is being typed */
  await p.focus('#tvPostText'); await p.waitForTimeout(300);
  ok('messages: Help is out of the way while a text box is in use', (await help()) === null);
  ok('messages: no script error', errs.length === 0, JSON.stringify(errs.slice(0, 2)));
  await c.close();
};

(async () => {
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(parts);
  for (const n of want) { if (!parts[n]) { console.log('no such part', n); bad++; continue; } const r = await rig(); const t0 = Date.now(); try { await parts[n](r); } catch (e) { ok(n + ' ran', false, String(e.stack || e).slice(0, 400)); } await r.b.close(); console.log('     (' + n + ' took ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); }
  console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})();
