/* THE POLICIES' SHORT VERSION IN THE READER'S LANGUAGE.   node tests/browser/policy.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => { const r = await rig();
  await Promise.all([['ar', 1], ['pt', 1], ['ja', 1], ['vi', 1], ['en', 0], ['id', 0]].map(async ([l, on]) => { const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); await seed(p, { nc_lang: l });
    for (const [u, n] of [['privacy.html', 7], ['terms.html', 8]]) { await p.goto('https://novaclip.org/' + u); await p.waitForTimeout(1000); const o = await p.evaluate(() => ({ n: document.querySelectorAll('#ncshort li').length, cards: document.querySelectorAll('#ncshort').length, w: document.documentElement.scrollWidth })); const sh = on && !(l === 'pt' && u === 'privacy.html') ? 1 : 0; /* Portuguese has the whole privacy page, so no short one */ say(o.n === (sh ? n : 0) && o.cards === sh && o.w <= 360 && !errs.length, l + ' ' + u, [o, errs.slice(0, 2)]); }
    if (process.env.SHOT && l === 'ar') await p.screenshot({ path: process.env.SHOT }); }));
  process.exit(fails ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
