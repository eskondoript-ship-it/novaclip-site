/* Time in Games and in the AI pages counts (R3N2-01), and so does the daily limit
   there. The page's clock runs nine times as fast.   node tests/browser/clock.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const A = 'https://novaclip.org/'; let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const r = await rig();
  await Promise.all([['game.html', 'typing.html'], ['game.html#reaction', 'reaction.html'], ['studio-ai.html', 'ai.html'], ['tools.html', null]].map(async ([url, inner]) => {
    const c = await r.newCtx(), p = await c.newPage(); await seed(p, { nc_st_log: '{}', nc_rules: JSON.stringify({ dailyMinutes: 3, locks: {}, quietFrom: null, quietTo: null }) });
    await c.addInitScript(() => { const real = Date.now.bind(Date), t0 = real(), top0 = () => { try { return window.top.__t0 || (window.top.__t0 = t0); } catch (e) { return t0; } }; Date.now = () => { const t = top0(); return t + (real() - t) * 9; }; });
    await p.goto(A + url); await wait(2500);
    const f = inner ? p.frames().find((x) => x.url().includes(inner)) : p.mainFrame(); if (!f) return check(url + ' has its frame', false, p.frames().map((x) => x.url()));
    const ms = () => p.evaluate(() => (ncStRead()[ncStDay()] || { ms: 0 }).ms);
    await wait(9000); const idle0 = await ms(); await wait(4000); const idle = (await ms()) - idle0;
    const at = await ms();
    for (let i = 0; i < 10; i++) { await f.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))).catch(() => {}); await wait(1000); }
    const used = (await ms()) - at;
    check('R3N2-01 ' + (inner || url) + ': nobody there is not counted', idle < 15000, idle);
    check('R3N2-01 ' + (inner || url) + ': ninety seconds of playing are counted', used > 70000 && used < 115000, used);
    for (let i = 0; i < 14; i++) { await f.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))).catch(() => {}); await wait(1000); }
    check('R3N2-01 ' + (inner || url) + ': the three-minute limit closes it', /* the page looks at the clock every 20 seconds, so the wall is given one such look to arrive (this used to ask at the 40th second exactly, and lost the race about as often as it won) */ await p.waitForFunction(() => { const w = document.getElementById('ncRuleWall'); return !!w && w.dataset.why === 'capped'; }, null, { timeout: 24000 }).then(() => true, () => false), await ms());
  }));
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
