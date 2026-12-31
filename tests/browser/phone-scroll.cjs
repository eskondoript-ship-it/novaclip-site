/* Scrolling on a phone: nothing behind the words may keep the screen busy. No big thing moves by
   itself, nothing big is blurred live, no bar blurs what passes under it, and the turning logo waits
   for the finger. A computer keeps all of it.   node tests/browser/phone-scroll.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more).slice(0, 700)); };
const PAGES = ['index.html', 'trends.html', 'progress.html', 'categories.html', 'ai.html', 'coder.html', 'socials.html', 'academy.html', 'pricing.html', 'game.html'];
const look = () => { const busy = [], blur = [], name = (e) => e.tagName + '#' + e.id + '.' + String(e.className.baseVal === undefined ? e.className : e.className.baseVal).slice(0, 30);
  for (const a of document.getAnimations()) { const t = a.effect && a.effect.target; if (!t || a.playState !== 'running' || a.effect.getTiming().iterations !== Infinity) continue; const b = t.getBoundingClientRect(); if (b.width * b.height > 1500) busy.push(a.animationName + ' ' + name(t) + (a.effect.pseudoElement || '')); }
  for (const e of document.querySelectorAll('body *')) { const q = getComputedStyle(e), b = e.getBoundingClientRect(); if (b.width < 1 || q.visibility === 'hidden') continue; if ((q.backdropFilter || 'none') !== 'none') blur.push('under ' + name(e)); if (/blur/.test(q.filter) && b.width * b.height > 10000) blur.push(name(e)); }
  return { busy, blur, left: document.getElementById('ncbar') ? document.getElementById('ncbar').getBoundingClientRect().left : 0, wide: document.documentElement.scrollWidth - innerWidth }; };
(async () => { const r = await rig();
  const page = async (f, w, h, touch) => { const c = await r.newCtx({ viewport: { width: w, height: h }, isMobile: !!touch, hasTouch: !!touch }), p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => { if (!/context is sandboxed/.test(e.message)) p.errs.push(e.message); }); await seed(p, { nc_lang: 'en', nc_trial_off: '1' });
    await p.addInitScript(() => { window.__draws = 0; const f = CanvasRenderingContext2D.prototype.clearRect; CanvasRenderingContext2D.prototype.clearRect = function () { window.__draws++; return f.apply(this, arguments); }; });
    await p.goto('https://novaclip.org/' + f); await p.waitForTimeout(2500); return [p, c]; };
  for (let i = 0; i < PAGES.length; i += 2) await Promise.all(PAGES.slice(i, i + 2).map(async (f) => { const [p, c] = await page(f, 360, 740, 1), k = await p.evaluate(look); say(!k.busy.length && !k.blur.length && k.left === 0 && k.wide <= 0 && !p.errs.length, f + ' on a phone: still and without live blur', [k, p.errs]); await c.close(); }));
  { const [p, c] = await page('index.html', 360, 740, 1); await p.evaluate(() => { window.__draws = 0; }); await p.waitForTimeout(1000); const rest = await p.evaluate(() => window.__draws);
    const during = await p.evaluate(async () => { scrollBy(0, 4); await new Promise((z) => setTimeout(z, 80)); window.__draws = 0; for (let i = 0; i < 12; i++) { scrollBy(0, i % 2 ? 4 : -4); await new Promise((z) => setTimeout(z, 60)); } return window.__draws; });
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(700); await p.evaluate(() => { window.__draws = 0; }); await p.waitForTimeout(900); const after = await p.evaluate(() => window.__draws);
    say(rest > 2 && during <= 1 && after > 2, 'the logo turns, waits while the page scrolls, and goes on', [rest, during, after]); await c.close(); }
  { const [p, c] = await page('index.html', 1400, 800), k = await p.evaluate(look); say(k.busy.some((x) => /orb/.test(x)) && k.blur.some((x) => /orb/.test(x)) && k.blur.some((x) => /ncbar/.test(x)), 'control: a computer keeps its moving glows and its glass bar', k); await c.close(); }
  await r.b.close(); console.log(fails ? fails + ' failed' : 'all ok'); process.exit(fails ? 1 : 0); })();
