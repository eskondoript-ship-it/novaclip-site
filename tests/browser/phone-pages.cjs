/* The small phone bugs, one check each, on a 360 x 640 touch screen in Indonesian.
   PH-14 the typing game's bar is on the bottom edge (typing.html, and inside game.html)
   PH-16 Trend Spotter has one bar and one menu button; its own links are one row
   PH-28 "Wait…" in the reaction game can be read in the light theme
   PH-29 the text boxes on coder.html and community.html: words and hints at 4.5 to 1, both themes
   PH-31 the name on Profile has the row to itself; the look button is under it
   PH-37 Nova Flap names no keys on a phone; PH-19 the size button is two pieces of text
   Run: node tests/browser/phone-pages.cjs   (under a minute) */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more === undefined ? '' : more).slice(0, 500)); };
const SITE = 'https://novaclip.org/', SRV = 'https://novaclip-server.eskondori-pt.workers.dev';
const lum = (c) => { const a = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
const nums = (s) => s.match(/[\d.]+/g).map(Number);
/* contrast of a CSS colour on a background given as [r,g,b]; the colour's own alpha is mixed in */
const ratio = (fg, bg) => { const m = nums(fg), al = m.length > 3 ? m[3] : 1, c = m.slice(0, 3).map((v, k) => v * al + bg[k] * (1 - al)), x = lum(c), y = lum(bg); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/* What is really behind the words of a text box: its own background can be see-through over a
   picture, so the box is photographed with its words hidden and the pixels are read. The worst
   of the darkest, the lightest and the average pixel counts. */
async function box(p, sel) {
  const h = await p.$(sel); await h.scrollIntoViewIfNeeded();
  const st = await p.addStyleTag({ content: sel + '{color:transparent!important;caret-color:transparent!important}' + sel + '::placeholder{color:transparent!important}' });
  const shot = (await h.screenshot()).toString('base64'); await st.evaluate((e) => e.remove());
  const col = await h.evaluate((e) => ({ text: getComputedStyle(e).color, hint: getComputedStyle(e, '::placeholder').color }));
  const bg = await p.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(Math.floor(im.width * .25), Math.floor(im.height * .3), Math.max(1, Math.floor(im.width * .5)), Math.max(1, Math.floor(im.height * .4))).data;
    const s = [0, 0, 0], mn = [255, 255, 255], mx = [0, 0, 0]; let n = 0;
    for (let i = 0; i < d.length; i += 4) { for (let k = 0; k < 3; k++) { s[k] += d[i + k]; mn[k] = Math.min(mn[k], d[i + k]); mx[k] = Math.max(mx[k], d[i + k]); } n++; }
    return [s.map((v) => v / n), mn, mx]; }, shot);
  const worst = (f) => Math.round(Math.min(...bg.map((b) => ratio(f, b))) * 100) / 100;
  return { text: worst(col.text), hint: worst(col.hint) };
}
(async () => {
  const r = await rig(), errs = [];
  const ctx = await r.newCtx({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); p.on('pageerror', (e) => { if (!/serviceWorker/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  await seed(p, { nc_lang: 'id', nc_trial_off: '1', nc_theme: 'dark' });
  const open = async (url, sel) => { await p.goto(SITE + url); await p.waitForSelector(sel, { state: 'attached', timeout: 15000 }); await p.waitForTimeout(900); };
  const theme = (t) => p.evaluate((x) => localStorage.setItem('nc_theme', x), t);

  /* PH-14 ------------------------------------------------------------------ */
  await open('typing.html', '.mobile-nav');
  const bar = () => p.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), n = q('.mobile-nav'), h = q('#nchq-btn'), f = q('#root .footer');
    return { vh: innerHeight, top: Math.round(n.top), bottom: Math.round(n.bottom), helpBottom: Math.round(h.bottom), footBottom: Math.round(f.bottom - parseFloat(getComputedStyle(document.querySelector('#root .footer')).paddingBottom)),
      small: [...document.querySelectorAll('.mobile-nav-item')].filter((e) => { const b = e.getBoundingClientRect(); return b.width < 44 || b.height < 44; }).length }; });
  let m = await bar();
  say(m.bottom === m.vh, 'PH-14 typing: the game bar ends on the bottom edge', m);
  say(m.helpBottom <= m.top, 'PH-14 typing: Help is above the bar, not on its last tab', m);
  say(m.small === 0, 'PH-14 typing: every tab of the bar is 44px or more', m);
  await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(200); m = await bar();
  say(m.footBottom <= m.top, 'PH-14 typing: at the end of the page the footer is above the bar', m);
  await open('game.html#typing', 'iframe.on');
  const fr = await (await p.$('iframe.on')).contentFrame(); await fr.waitForSelector('.mobile-nav', { timeout: 15000 }); await p.waitForTimeout(600);
  const inner = await fr.evaluate(() => { const n = document.querySelector('.mobile-nav').getBoundingClientRect(); return { vh: innerHeight, top: Math.round(n.top), bottom: Math.round(n.bottom) }; });
  const outer = await p.evaluate(() => { const f = document.querySelector('iframe.on').getBoundingClientRect(), h = document.querySelector('#nchq-btn').getBoundingClientRect(); return { vh: innerHeight, frameTop: Math.round(f.top), frameBottom: Math.round(f.bottom), helpBottom: Math.round(h.bottom) }; });
  say(inner.bottom === inner.vh && outer.frameBottom === outer.vh, 'PH-14 games hub: the typing game and its bar reach the bottom edge', { inner, outer });
  say(outer.helpBottom <= outer.frameTop + inner.top, 'PH-14 games hub: Help is above the bar', { inner, outer });

  /* PH-16 ------------------------------------------------------------------ */
  await open('trends.html', '.nc-sidebar .nc-backhome');
  const tr = await p.evaluate(() => { const vis = (e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight; };
    const bars = [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return (c.position === 'fixed' || c.position === 'sticky') && vis(e) && b.top < 150 && b.width >= innerWidth - 2 && b.height < 200; }).map((e) => e.id || e.className);
    const menus = [...document.querySelectorAll('button')].filter((e) => vis(e) && /menu/i.test((e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('data-en-aria-label') || ''))).length;
    const row = document.querySelector('.nc-sidebar:not(.nc-drawer)'), links = [...row.querySelectorAll('.nc-nav-item')];
    return { bars, menus, logos: [...document.querySelectorAll('.nc-brand')].filter(vis).length, rowShown: vis(row), rowPos: getComputedStyle(row).position, links: links.length,
      low: links.filter((a) => a.getBoundingClientRect().height < 44).length, scrolls: row.scrollWidth > row.clientWidth, pageWide: document.documentElement.scrollWidth, back: !!row.querySelector('a.nc-backhome[href="index.html"]') }; });
  say(tr.bars.length === 1 && tr.bars[0] === 'ncbar', 'PH-16 trends: one bar at the top, the site bar', tr.bars);
  say(tr.menus === 1 && tr.logos === 0, 'PH-16 trends: one menu button and no second logo', tr);
  say(tr.rowShown && tr.links >= 12 && tr.back && tr.low === 0 && tr.scrolls && tr.pageWide === 360, 'PH-16 trends: its own links are one row of 44px links that scrolls sideways; the page itself does not', tr);
  await p.evaluate(() => [...document.querySelectorAll('.nc-sidebar:not(.nc-drawer) .nc-nav-item')].find((a) => a.getAttribute('href') === '#/trends').click());
  await p.waitForFunction(() => { const a = document.querySelector('.nc-sidebar:not(.nc-drawer) .nc-nav-item-active'), b = a && a.getBoundingClientRect(); return !!b && a.getAttribute('href') === '#/trends' && b.left >= 0 && b.right <= innerWidth; }, null, { timeout: 3000 }).catch(() => {});
  const went = await p.evaluate(() => { const a = document.querySelector('.nc-sidebar:not(.nc-drawer) .nc-nav-item-active'), b = a && a.getBoundingClientRect(); return { hash: location.hash, on: a && a.getAttribute('href'), inView: !!b && b.left >= 0 && b.right <= innerWidth }; });
  say(went.hash === '#/trends' && went.on === '#/trends' && went.inView, 'PH-16 trends: a link in the row opens its section and stays in view', went);

  /* PH-28 ------------------------------------------------------------------ */
  await theme('light'); await open('reaction.html', '#pad');
  await p.evaluate(() => document.getElementById('pad').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })));
  await p.waitForSelector('#pad.wait', { timeout: 3000 });
  await p.waitForTimeout(350);   /* the pad fades to its red; waiting is 1.2s at least */
  const wait = await p.evaluate(() => ({ bg: getComputedStyle(document.getElementById('pad')).backgroundColor, title: getComputedStyle(document.getElementById('padTitle')).color, note: getComputedStyle(document.getElementById('padNote')).color, op: +getComputedStyle(document.getElementById('padNote')).opacity }));
  const wbg = nums(wait.bg).slice(0, 3), noteCol = nums(wait.note).slice(0, 3).map((v, k) => v * wait.op + wbg[k] * (1 - wait.op));
  say(ratio(wait.title, wbg) >= 4.5 && ratio('rgb(' + noteCol.join(',') + ')', wbg) >= 4.5, 'PH-28 reaction, light theme: "Wait…" and the line under it are 4.5 to 1 or more', wait);

  /* PH-29 ------------------------------------------------------------------ */
  const acc = await (await r.srv.fetch(new Request(SRV + '/account', { method: 'POST', headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.7' }, body: '{}' }), r.senv, {})).json();
  await r.srv.fetch(new Request(SRV + '/account/age', { method: 'POST', headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.7' }, body: JSON.stringify({ ...acc, age: 15 }) }), r.senv, {});
  await p.evaluate((u) => { localStorage.setItem('nc_key', u.key); localStorage.setItem('nc_code', u.code); localStorage.setItem('nc_name', 'budi_santoso_99'); localStorage.setItem('nc_username', 'budi_santoso_99'); }, acc);
  for (const th of ['light', 'dark']) {
    await theme(th);
    await open('coder.html', '#ask'); let c = await box(p, '#ask');
    say(c.text >= 4.5 && c.hint >= 4.5, 'PH-29 coder, ' + th + ' theme: words and hint in the big box are 4.5 to 1 or more', c);
    await open('community.html', '#say'); await p.waitForFunction(() => document.getElementById('say').getBoundingClientRect().width > 0, null, { timeout: 8000 }).catch(() => {});
    c = await box(p, '#say');
    say(c.text >= 4.5 && c.hint >= 4.5, 'PH-29 community, ' + th + ' theme: words and hint in the writing box are 4.5 to 1 or more', c);
  }

  /* PH-31 ------------------------------------------------------------------ */
  await open('profile.html', '#who'); await p.waitForFunction(() => document.getElementById('who').textContent.length > 1, null, { timeout: 8000 }).catch(() => {});
  const pr = await p.evaluate(() => { const w = document.getElementById('who'), c = document.getElementById('whoCode'), b = document.getElementById('avBtn').getBoundingClientRect(), box2 = document.querySelector('#inBox .who').getBoundingClientRect();
    return { name: w.textContent, cut: w.scrollWidth > w.clientWidth, nameW: Math.round(w.getBoundingClientRect().width), codeH: Math.round(c.getBoundingClientRect().height), lineH: parseFloat(getComputedStyle(c).lineHeight) || 20, btnTop: Math.round(b.top), whoBottom: Math.round(box2.bottom), btnH: Math.round(b.height), btnW: Math.round(b.width) }; });
  say(pr.name === '@budi_santoso_99' && !pr.cut, 'PH-31 profile: the whole name shows', pr);
  say(pr.codeH <= pr.lineH * 2 + 2, 'PH-31 profile: the recovery code line is two lines at most, not a word a line', pr);
  say(pr.btnTop >= pr.whoBottom && pr.btnH >= 44 && pr.btnW >= 200, 'PH-31 profile: the look button is on its own row, 44px tall', pr);

  /* PH-37, PH-19 ----------------------------------------------------------- */
  await open('flap.html', '#hud .key');
  const keys = await p.evaluate(() => [...document.querySelectorAll('#hud .key kbd, #hud .key span span')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.textContent));
  say(keys.length === 1 && !/space|spasi|↑/i.test(keys[0]), 'PH-37 Nova Flap: a touch screen is told to tap, and no keys are named', keys);
  await open('tools.html?t=sz-youtube-thumbnail', '#sheet.show #go');
  const go = await p.evaluate(() => { const b = document.getElementById('go'); return { first: b.firstChild.nodeType === 3 ? b.firstChild.nodeValue : '', size: (b.querySelector('span') || {}).textContent, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }; });
  say(go.size === '1280 × 720' && go.first.trim() && !/\d/.test(go.first) && go.h >= 40, 'PH-19 tools: the size button is words and a size, so the words can be in any language', go);

  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', String(e.stack).slice(0, 900)); process.exit(1); });
