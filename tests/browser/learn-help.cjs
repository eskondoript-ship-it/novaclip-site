/* The Help card and the "?" walkthrough on small screens. LEARN-14, 15, 17, PHONE-14, 15. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more || '').slice(0, 260)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 640 } }), p = await c.newPage(); p.setDefaultTimeout(4000);
  await seed(p, { nc_lang: process.env.L || 'en', nc_help_hello: '1' }); await p.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  const open = async (u) => { await p.goto('https://novaclip.org/' + u); await p.waitForFunction(() => window.ncAsk && window.NC_HELP && window.ncGuide && document.getElementById('nchq-btn')); await p.evaluate(() => { window.asked = [];
    window.ncAsk = (q) => { window.asked.push(q); const a = (window.replies || []).shift() || ['x', 0]; return new Promise((k) => setTimeout(() => k(a[0].err ? a[0] : { text: a[0], err: '' }), a[1])); }; }); };
  const step = async (what, f) => { try { await f(); } catch (e) { say(false, what, e.message); } };
  await open('photo.html');
  await step('LEARN-14', async () => { await p.evaluate(() => { window.replies = [['about cropping', 700], ['about saving', 100]]; window.NC_HELP.open(); });
    await p.click('#nchq-chips button:nth-child(1)'); await p.waitForTimeout(60); await p.evaluate(() => document.querySelector('#nchq-chips button:nth-child(3)').click()); await p.waitForTimeout(900);
    const q = await p.inputValue('#nchq-ask input'), a = await p.innerText('#nchq-out'), n = await p.evaluate(() => window.asked.length);
    say((/crop|potong/i.test(q) && a === 'about cropping' || /save|simpan/i.test(q) && a === 'about saving'), 'LEARN-14 the answer under a question is its own', q + ' -> ' + a + ' ' + n); say(n === 1, 'LEARN-14 and one question was spent', n);
    await p.evaluate(() => { window.replies = [['about saving', 50]]; }); await p.click('#nchq-chips button:nth-child(3)'); await p.waitForTimeout(200); say(await p.innerText('#nchq-out') === 'about saving', 'control: the next question can be asked'); });
  const long = Array.from({ length: 90 }, (_, i) => 'word' + i + 'xy').join(' ');
  for (const [w, h] of [[360, 640], [360, 560], [360, 360], [640, 280]]) await step('PHONE-14 ' + w + 'x' + h, async () => {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => { window.NC_HELP.close(); window.replies = [[t, 10]]; window.NC_HELP.open(); }, long);
    await p.fill('#nchq-ask input', 'how'); await p.click('#nchq-ask .row button'); await p.waitForTimeout(250);
    const got = await p.evaluate(() => { const card = document.getElementById('nchq-card'), out = document.getElementById('nchq-out'), sum = document.querySelector('#nchq-body summary'); const cr = card.getBoundingClientRect();
      const reach = (e) => { e.scrollIntoView({ block: 'end' }); const x = e.getBoundingClientRect(), b = card.getBoundingClientRect(); return x.bottom <= b.bottom + 1 && x.bottom <= innerHeight; };
      const first = out.getBoundingClientRect().top; return { shown: first < cr.bottom - 15 && first > cr.top, out: reach(out), sum: !sum || reach(sum), head: card.querySelector('.x').getBoundingClientRect().top >= 0 }; });
    say(got.shown && got.out && got.sum && got.head, 'PHONE-14 ' + w + 'x' + h + ': the whole answer and the steps can be reached', JSON.stringify(got));
    if (process.env.SHOT && w === 360 && h === 560) await p.screenshot({ path: process.env.SHOT + '-help.png' }); });
  await p.evaluate(() => window.NC_HELP.close()); await open('tools.html');
  for (const [w, h] of [[640, 280], [180, 320], [360, 640]]) await step('PHONE-15 ' + w + 'x' + h, async () => { await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => window.NC_HELP.guide()); await p.waitForTimeout(2400);
    if (process.env.SHOT && w === 640) await p.screenshot({ path: process.env.SHOT + '-guide.png' });
    const x = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].filter((e) => /^(Got it|Mengerti|Oke|Paham)/i.test(e.textContent.trim()) && e.offsetParent !== null).pop() || document.querySelector('#ncgcard button:last-child'); if (!b) return null; b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect(); return [Math.round(q.top), Math.round(q.bottom), innerHeight]; });
    say(x && x[0] >= 0 && x[1] <= x[2], 'PHONE-15 ' + w + 'x' + h + ': Got it can be pressed', JSON.stringify(x)); await p.evaluate(() => window.ncGuide.close()); await p.waitForTimeout(500); });
  await p.setViewportSize({ width: 360, height: 640 });
  for (const u of ['academy.html', 'history.html', 'verify.html', 'report.html', 'gift.html']) await step('LEARN-17 ' + u, async () => { await open(u); await p.evaluate(() => window.NC_HELP.guide()); await p.waitForTimeout(1300);
    say(await p.evaluate(() => window.asked.length) === 0 && await p.evaluate((u) => !!(window.ncGuide.pages[u] || {}).steps, u), 'LEARN-17 ' + u + ' has steps of its own and asks no AI', await p.evaluate(() => window.asked.length)); });
  await step('LEARN-15', async () => { await open('trends.html'); const bad = await p.evaluate(async () => { const out = [], seen = {}; for (const h of Object.keys(window.NC_TRENDS_NAV.panels)) { history.replaceState(null, '', '#' + h); const w = window.NC_HELP.where(); if (w.label === 'Studio home' && h !== '/' || seen[w.label]) out.push(h + ' = ' + w.label); seen[w.label] = 1; } history.replaceState(null, '', '#/'); if (window.NC_HELP.where().label !== 'Studio home') out.push('home'); return out; });
    say(!bad.length, 'LEARN-15 every Studio screen is known by its own name', bad.join(', ')); });
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
