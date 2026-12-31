/* Typing race: what the page says is what the wallet gets (PIC-09), badges (PIC-10), a reset (PIC-12),
   the same speed twice (PIC-19), the last word (LEARN-20).   node tests/browser/site-typing.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 700 } }), p = await c.newPage(); p.setDefaultTimeout(8000);
  /* a clock that stands still, so that a run has exactly the speed it is given */
  await p.addInitScript(() => { const real = performance.now.bind(performance); window.skip = 0; let held = null; performance.now = () => (held === null ? real() : held) + window.skip; const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(() => f(performance.now())); window.hold = (on) => { held = on ? real() : null; }; });
  await seed(p); const store = (k) => p.evaluate((x) => JSON.parse(localStorage.getItem('typemaster.v1.' + x) || 'null'), k), body = () => p.evaluate(() => document.body.innerText);
  const text = () => p.evaluate(() => [...document.querySelectorAll('.char')].map((e) => e.textContent === '⏎\n' ? '\n' : e.textContent === '\u00a0' ? ' ' : e.textContent).join(''));
  const play = async (secs, mode = 'words') => { await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/typing.html#/play?mode=' + mode); await p.waitForTimeout(500);
    await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /start|mulai/i.test(b.innerText) && b.offsetParent).pop().click()); await p.waitForSelector('.countdown'); await p.waitForSelector('.countdown', { state: 'detached' }); await p.waitForTimeout(80);
    const t = await text(), was = (await store('profile')) || { xp: 0, coins: 0 }; await p.evaluate(() => hold(true)); await p.keyboard.type(t.slice(0, -1)); await p.evaluate((s) => { skip += s; }, typeof secs === 'function' ? secs(t) * 1000 : secs * 1000); await p.keyboard.type(t.slice(-1)); await p.waitForTimeout(300); await p.evaluate(() => hold(false)); await p.evaluate(() => [...document.querySelectorAll('.stat-tile')].pop().scrollIntoView()); await p.waitForTimeout(2500);
    const now = await store('profile'), g = (await store('games'))[0], tile = await p.evaluate(() => [...document.querySelectorAll('.stat-tile')].filter((x) => /earned/i.test(x.innerText)).map((x) => +x.innerText.replace(/[^0-9]/g, ''))); return { t, g, dx: now.xp - was.xp, dc: now.coins - was.coins, tile, now, was }; };
  const sum = (x) => x.g.xp === x.dx && x.g.coins === x.dc && x.tile.includes(x.dx) && x.tile.includes(x.dc);
  const a = await play(30); say(sum(a) && a.now.achievements.length > (a.was.achievements || []).length && a.now.level > 0, 'PIC-09 first run, with achievements', [a.g.xp, a.dx, a.g.coins, a.dc, a.tile, a.now.level]);
  say(a.g.accuracy === 100, 'a run without a mistake', a.g.accuracy); const last = await store('lastResult'); say(last.wordsCompleted === a.t.split(/\s+/).length, 'LEARN-20 every word counts', [last.wordsCompleted, a.t.split(/\s+/).length]);
  const b = await play(40); say(sum(b), 'PIC-09 a plain run', [b.g.xp, b.dx, b.g.coins, b.dc, b.tile]);
  /* with a level: one step before it */
  await p.evaluate(() => { const k = 'typemaster.v1.profile', v = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...v, coins: 3000 })); }); const e = await play(41); say(sum(e), 'PIC-09 a third run, with a challenge', [e.g.xp, e.dx, e.g.coins, e.dc]);
  /* speeds: 84.4, 84.4, 84.6 */
  const at = (w) => (t) => t.length / 5 / w * 60, rec = async (w) => { const x = await play(at(w), 'speed-run'); return [x.g.wpm, (await store('lastResult')).isNewPersonalBest]; }; const s1 = await rec(130.4), s2 = await rec(130.4), s3 = await rec(130.8); say(s1[1] && !s2[1] && s3[1], 'PIC-19 the same speed is not a new record', [s1, s2, s3]);
  /* a badge */
  await p.goto('https://novaclip.org/typing.html#/cosmetics'); await p.waitForTimeout(600); await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /badge/i.test(x.innerText)).click(); }); await p.waitForTimeout(300); await p.evaluate(() => { [...document.querySelectorAll('button')].filter((x) => /^\W*(equip|\d[\d.,]*)/i.test(x.innerText.trim()) || /buy|equip/i.test(x.innerText)).pop().click(); }); await p.waitForTimeout(300); const pr = await store('profile'); say(!!pr.badgeId, 'PIC-10 a badge can be worn', [pr.badgeId, pr.coins]);
  /* the reset */
  await p.goto('https://novaclip.org/typing.html#/settings'); await p.waitForTimeout(500); await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /reset/i.test(x.innerText)).click(); }); await p.waitForTimeout(300); await p.evaluate(() => { [...document.querySelectorAll('button')].find((x) => /yes, reset/i.test(x.innerText)).click(); }); await p.waitForTimeout(300);
  say(!(await store('games')) && !(await store('lastResult')) && !(await p.evaluate(() => Object.keys(localStorage).some((k) => /v1\.result:/.test(k)))), 'PIC-12 nothing is left', await p.evaluate(() => Object.keys(localStorage).filter((k) => /typemaster/.test(k))));
  await p.evaluate(() => { location.hash = '#/play?mode=words'; }); await p.waitForTimeout(500); await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /start/i.test(b.innerText) && b.offsetParent).pop().click()); await p.waitForSelector('.countdown'); await p.waitForSelector('.countdown', { state: 'detached' }); await p.waitForTimeout(80); await p.keyboard.type(await text()); await p.waitForTimeout(500); const n = (await store('games')) || []; say(n.length === 1, 'PIC-12 one game after the reset', n.length);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
