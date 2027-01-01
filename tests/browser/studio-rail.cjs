/* THE STUDIO MENU (trends.html, drawn by trends-nav.js), on a laptop and on a 360px phone, in English and
   in Indonesian. Eleven rows in one order. No "Text to speech" row, and an old link to it lands on the
   editor. "Video Planner" holds Ideas, Scripts and Thumbnails as three tabs; "Studio" holds Overview and
   What you posted as two. Every old address still opens the right tab and lights the one row.
   Controls: a screen with no tabs shows none, the counter that watches for a spinning page is shown to
   count, and the button in Ideas that sends a title to Scripts still arrives there.
   node tests/browser/studio-rail.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
const SHOTS = process.env.SHOTS || '/tmp';
const WORDS = {
  en: { rows: ['Home', 'Trend Spotter', 'Video Planner', 'Editor', 'AI Editor', 'AI Clipper', 'Photo', 'Audio editor', 'Hype Lab', 'Post everywhere', 'Studio'],
    home: 'Studio home', plan: ['Ideas', 'Scripts', 'Thumbnails'], studio: ['Overview', 'What you posted'] },
  id: { rows: ['Beranda', 'Pemantau tren', 'Perencana Video', 'Editor', 'Editor AI', 'Clipper AI', 'Foto', 'Editor audio', 'Lab Hype', 'Posting ke semua', 'Studio'],
    home: 'Beranda Studio', plan: ['Ide', 'Naskah', 'Thumbnail'], studio: ['Ringkasan', 'Yang sudah kamu unggah'] }
};
const HREFS = ['#/', '#/trends', '#/ideas', '#/editor', '#/ai-editor', '#/clipper', '#/photo', '#/audio', '#/hype', '#/post', '#/studio'];
const IDEA = 'Speedrun the tutorial in 60 seconds';
(async () => {
  const r = await rig();
  for (const width of [1280, 360]) for (const lang of ['en', 'id']) {
    const c = await r.newCtx({ viewport: { width, height: width === 360 ? 740 : 850 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    /* the "What would you like to do today?" card opens once a visit and covers the top of a phone: this visit has seen it */
    await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
    const tag = width + 'px (' + lang + '): ', W = WORDS[lang], want = HREFS.map((h, i) => h + ' ' + W.rows[i]);
    await seed(p, { nc_lang: lang, nc_ideas: JSON.stringify([{ title: IDEA, hook: 'Nobody reads it anyway', shape: '', at: 1 }]) });
    try {
    const t0 = Date.now(); await p.goto('https://novaclip.org/trends.html');
    await p.waitForFunction(() => window.NC_TRENDS_NAV && document.querySelector('.nc-sidebar a.nc-nav-item'), null, { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(1500);
    say(Date.now() - t0 < 30000, tag + 'the page loads in a sane time', (Date.now() - t0) + 'ms');

    const rows = (sel) => p.evaluate((sel) => { const s = document.querySelector(sel); return s ? [...s.querySelectorAll('a.nc-nav-item')].filter((a) => (a.getAttribute('href') || '').startsWith('#/')).map((a) => a.getAttribute('href') + ' ' + a.textContent.trim()) : null; }, sel);
    const lit = (sel) => p.evaluate((sel) => { const s = document.querySelector(sel); return s ? [...s.querySelectorAll('a.nc-nav-item')].filter((a) => a.classList.contains('nc-nav-item-active') || a.getAttribute('aria-current')).map((a) => a.getAttribute('href')) : null; }, sel);
    const tabs = () => p.evaluate(() => { const l = document.querySelector('[role=tablist]'); if (!l || !l.getClientRects().length) return null;
      return [...l.querySelectorAll('[role=tab]')].map((t) => { const b = t.getBoundingClientRect(); return { name: t.textContent.trim(), on: t.getAttribute('aria-selected') === 'true', tab: t.tabIndex, h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) }; }); });
    const view = () => p.evaluate(() => (document.getElementById('nc-x-panel') || { dataset: {} }).dataset.view || '');
    const go = async (h) => { await p.evaluate((h) => { location.hash = h; }, h); await p.waitForTimeout(900); };
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const RAIL = '.nc-sidebar:not(.nc-drawer)';

    /* the rows */
    let got = await rows(RAIL);
    say(JSON.stringify(got) === JSON.stringify(want), tag + 'the menu has the eleven rows, in order', JSON.stringify(got));
    say(!(got || []).some((x) => /voice|text to speech|teks ke suara/i.test(x)), tag + 'there is no Text to speech row', JSON.stringify(got));
    if (width === 360) {
      /* the same menu as a drawer, and the list the site's own phone menu shows */
      await p.evaluate(() => { const b = document.querySelector('.nc-topbar button'); if (b) b.click(); }); await p.waitForTimeout(700);
      got = await rows('.nc-drawer');
      say(JSON.stringify(got) === JSON.stringify(want), tag + 'the drawer has the same eleven rows', JSON.stringify(got));
      await p.screenshot({ path: SHOTS + '/studio-rail-drawer-' + lang + '.png' });
      await p.evaluate(() => { const b = document.querySelector('.nc-drawer-backdrop'); if (b) b.click(); }); await p.waitForTimeout(400);
      const menu = () => p.evaluate(() => [...document.querySelectorAll('#ncsheet .nsgrp a')].map((a) => a.getAttribute('href') + ' ' + a.textContent.trim() + (a.classList.contains('on') ? ' *' : '')));
      await p.click('#ncburger'); await p.waitForTimeout(500); got = await menu();
      const wantMenu = want.map((x, i) => (i ? x : '#/ ' + W.home + ' *'));
      say(JSON.stringify(got) === JSON.stringify(wantMenu), tag + 'the phone menu lists the same rows, home first and lit', JSON.stringify(got));
      await p.screenshot({ path: SHOTS + '/studio-rail-menu-' + lang + '.png' });
      await p.click('#ncsheet .nsx'); await go('#/scripts'); await p.click('#ncburger'); await p.waitForTimeout(500); got = await menu();
      say(got.filter((x) => / \*$/.test(x)).join() === '#/ideas ' + W.rows[2] + ' *', tag + 'on Scripts the phone menu lights Video Planner', JSON.stringify(got));
      await p.click('#ncsheet .nsx'); await go('#/posted'); await p.click('#ncburger'); await p.waitForTimeout(500); got = await menu();
      say(got.filter((x) => / \*$/.test(x)).join() === '#/studio ' + W.rows[10] + ' *', tag + 'on What you posted the phone menu lights Studio', JSON.stringify(got));
      await p.click('#ncsheet .nsx'); await go('#/');
    }

    /* a screen with no tabs shows none (the control for every tab check below) */
    await go('#/clipper');
    say((await tabs()) === null && (await view()) !== '', tag + 'AI Clipper has no tab strip', JSON.stringify(await tabs()));
    say((await lit(RAIL)).join() === '#/clipper', tag + 'AI Clipper lights its own row', String(await lit(RAIL)));

    /* Video Planner: three addresses, three tabs, one row */
    for (const [i, h, v] of [[0, '#/ideas', 'ideas'], [1, '#/scripts', 'scripts'], [2, '#/thumbnails', 'thumb']]) {
      await go(h); const t = await tabs() || [];
      say(t.map((x) => x.name).join('|') === W.plan.join('|'), tag + h + ' shows the three Video Planner tabs', JSON.stringify(t));
      say(t.filter((x) => x.on).map((x) => x.name).join() === W.plan[i] && t.filter((x) => x.tab === 0).length === 1, tag + h + ' has its own tab selected, and only that one', JSON.stringify(t));
      say((await view()).indexOf(v) === 0, tag + h + ' shows its own panel', await view());
      say((await lit(RAIL)).join() === '#/ideas', tag + h + ' lights the one Video Planner row', String(await lit(RAIL)));
      if (width === 360) { say(t.every((x) => x.h >= 44 && x.l >= 0 && x.r <= 360), tag + h + ' tabs fit the phone and are tall enough to tap', JSON.stringify(t));
        say((await over()) <= 0, tag + h + ' does not scroll sideways', String(await over())); }
    }
    await p.screenshot({ path: SHOTS + '/studio-rail-plan-' + width + '-' + lang + '.png' });

    /* the tabs work with a press and with the arrow keys */
    await p.locator('[role=tab]', { hasText: W.plan[0] }).first().click(); await p.waitForTimeout(800);
    say(await p.evaluate(() => location.hash) === '#/ideas' && (await view()) === 'ideas', tag + 'pressing the Ideas tab opens Ideas', await view());
    await p.locator('[role=tab][aria-selected=true]').focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(800);
    let k = await p.evaluate(() => ({ hash: location.hash, focus: (document.activeElement || {}).textContent, sel: (document.querySelector('[role=tab][aria-selected=true]') || {}).textContent }));
    say(k.hash === '#/scripts' && k.focus === W.plan[1] && k.sel === W.plan[1], tag + 'the right arrow moves to Scripts and keeps the focus on the tabs', JSON.stringify(k));
    await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(800); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(800);
    k = await p.evaluate(() => ({ hash: location.hash, focus: (document.activeElement || {}).textContent }));
    say(k.hash === '#/thumbnails' && k.focus === W.plan[2], tag + 'the left arrow goes back, and round to the last tab', JSON.stringify(k));
    const panel = await p.evaluate(() => { const b = document.getElementById('nc-x-panel'), t = document.querySelector('[role=tab][aria-selected=true]'); return { role: b.getAttribute('role'), by: b.getAttribute('aria-labelledby'), tab: t && t.id, ctl: t && t.getAttribute('aria-controls') }; });
    say(panel.role === 'tabpanel' && !!panel.tab && panel.by === panel.tab && panel.ctl === 'nc-x-panel', tag + 'the panel is named by its tab', JSON.stringify(panel));

    /* the hand-off: Ideas sends a title to Scripts */
    await go('#/ideas');
    await p.click('#ncxSaved [data-sw]'); await p.waitForTimeout(1000);
    k = await p.evaluate(() => ({ hash: location.hash, topic: (document.getElementById('ncxTopic') || {}).value, sel: (document.querySelector('[role=tab][aria-selected=true]') || {}).textContent }));
    say(k.hash === '#/scripts' && k.topic === IDEA && k.sel === W.plan[1], tag + 'an idea sent to Scripts arrives there, with the Scripts tab selected', JSON.stringify(k));
    say((await lit(RAIL)).join() === '#/ideas', tag + 'and the Video Planner row is still the one lit', String(await lit(RAIL)));

    /* Studio: two addresses, two tabs, one row */
    for (const [i, h, v] of [[0, '#/studio', 'studio'], [1, '#/posted', 'posted']]) {
      await go(h); const t = await tabs() || [];
      say(t.map((x) => x.name).join('|') === W.studio.join('|'), tag + h + ' shows the two Studio tabs', JSON.stringify(t));
      say(t.filter((x) => x.on).map((x) => x.name).join() === W.studio[i], tag + h + ' has its own tab selected', JSON.stringify(t));
      say((await view()) === v, tag + h + ' shows its own panel', await view());
      say((await lit(RAIL)).join() === '#/studio', tag + h + ' lights the one Studio row', String(await lit(RAIL)));
      if (width === 360) { say(t.every((x) => x.h >= 44 && x.l >= 0 && x.r <= 360), tag + h + ' tabs fit the phone and are tall enough to tap', JSON.stringify(t));
        say((await over()) <= 0, tag + h + ' does not scroll sideways', String(await over())); }
    }
    await p.screenshot({ path: SHOTS + '/studio-rail-studio-' + width + '-' + lang + '.png' });

    /* the page is not spinning: nothing is added or taken away while nobody touches it, and doing the menu's
       work again changes nothing. The counter is shown to count, by adding one row to the menu afterwards. */
    for (const h of ['#/ideas', '#/posted', '#/']) {
      await go(h); await p.waitForTimeout(1200);
      const n = await p.evaluate(() => new Promise((res) => { let all = 0, idle = 0, again = 0; const o = new MutationObserver((m) => { all += m.length; });
        o.observe(document.body, { childList: true, subtree: true, characterData: true });
        setTimeout(() => { idle = all; for (let i = 0; i < 20; i++) { window.NC_TRENDS_NAV.fixRail(); window.NC_TRENDS_NAV.route(); } }, 2000);
        setTimeout(() => { again = all - idle; const s = document.createElement('i'); document.querySelector('.nc-sidebar nav').appendChild(s); setTimeout(() => s.remove(), 50); }, 2300);
        setTimeout(() => { o.disconnect(); res({ idle, again, probe: all - idle - again }); }, 2700); }));
      say(n.idle === 0 && n.again === 0 && n.probe >= 2, tag + h + ' settles: nothing is rewritten while idle, or by doing the menu again', JSON.stringify(n));
    }
    say((await lit(RAIL)).join() === '#/', tag + 'home lights the Home row', String(await lit(RAIL)));
    say((await tabs()) === null, tag + 'home has no tab strip', JSON.stringify(await tabs()));

    /* an old link to the voice tool, and a bookmark straight onto a tab */
    await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/trends.html#/voice');
    await p.waitForFunction(() => document.querySelector('#ncxEditor'), null, { timeout: 60000 }).catch(() => {});
    k = await p.evaluate(() => ({ hash: location.hash, ed: !!document.querySelector('#ncxEditor'), full: document.documentElement.classList.contains('nc-x-full'), tts: typeof window.NC_TTS }));
    say(k.hash === '#/editor' && k.ed && k.full, tag + 'an old #/voice link lands on the editor', JSON.stringify(k));
    say(k.tts === 'undefined', tag + 'the Studio page no longer loads the voice tool', k.tts);
    await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/trends.html#/posted');
    await p.waitForFunction(() => (document.getElementById('nc-x-panel') || { dataset: {} }).dataset.view === 'posted', null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
    const t = await tabs() || [];
    say((await view()) === 'posted' && t.filter((x) => x.on).map((x) => x.name).join() === W.studio[1] && (await lit(RAIL)).join() === '#/studio',
      tag + 'a link straight to #/posted (start.html has one) opens Studio on the right tab', JSON.stringify([await view(), t, await lit(RAIL)]));
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
