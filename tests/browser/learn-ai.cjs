/* The six tools of ai.html with made-up answers. LEARN-01 to 05. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more || '').slice(0, 260)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => /serviceWorker/.test(String(e)) || errs.push(String(e).slice(0, 120))); await seed(p, { nc_lang: 'en' });
  await p.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  const open = async (u = 'ai.html') => { await p.goto('https://novaclip.org/' + u); await p.waitForFunction(() => window.ncAsk && window.ncEscape && window.ncJSON); await p.evaluate(() => { window.asked = []; window.copied = [];
    window.ncAsk = async (q) => { window.asked.push(q); const a = Array.isArray(window.reply) ? window.reply.shift() : window.reply; return typeof a === 'string' ? { text: a, err: '' } : a; };
    navigator.clipboard.writeText = (t) => { if (window.noclip) return Promise.reject(new Error('no')); window.copied.push(t); return Promise.resolve(); }; }); };
  const reply = (x) => p.evaluate((x) => { window.reply = x; }, typeof x === 'string' || x.err !== undefined || Array.isArray(x) ? x : JSON.stringify(x));
  const tool = (t) => p.evaluate((t) => document.querySelector('#tabs [data-tool="' + t + '"]').click(), t);
  const use = async (t, box, words, btn, x) => { await tool(t); await p.fill(box, words); await reply(x); await p.click(btn); await p.waitForTimeout(150); };
  const step = async (what, f) => { try { await f(); } catch (e) { say(false, what, e.message); } };
  await open();
  const scores = (best) => ({ best, why: 'It says what happens.', scores: [['Alpha', 40], ['Bravo', 70], ['Charlie', 90], ['Delta', 20]].map(([title, score]) => ({ title, score, good: 'g', bad: 'b' })) });
  for (const [best, name] of [[1, 'Alpha'], [3, 'Charlie'], [4, 'Delta'], [9, 'Charlie'], ['x', 'Charlie']]) await step('LEARN-01', async () => {
    await use('titles', '#titles', 'Alpha\n\nBravo\n\nCharlie\nDelta', '#titleBtn', scores(best)); const t = await p.innerText('#titleSay'); say(t.includes(name) && !/number/.test(t), 'LEARN-01 best ' + best + ' is ' + name, t); });
  /* another shape */
  await step('LEARN-03 tags', async () => { await use('seo', '#seoAbout', 'a house', '#seoBtn', { description: 'Mine.', tags: 'minecraft, house', searches: 'a, b' }); say(await p.locator('#seoOut .tag').count() === 2, 'LEARN-03 tags in one line of text are still tags', await p.innerText('#seoOut')); });
  await step('LEARN-03 scenes', async () => { await use('director', '#idea', 'a house', '#dirBtn', { viralTitle: 'T', scenes: { 1: { visual: 'one' }, 2: { visual: 'two' } } }); say(await p.locator('#dirOut .scene').count() === 2, 'LEARN-03 and scenes in an object are scenes', await p.innerText('#dirOut')); });
  for (const [t, box, btn, s, x] of [['director', '#idea', '#dirBtn', '#dirSay', { scenes: 7 }], ['titles', '#titles', '#titleBtn', '#titleSay', { best: 1, scores: true }], ['seo', '#seoAbout', '#seoBtn', '#seoSay', { tags: 5 }], ['clips', '#trans', '#clipBtn', '#clipSay', { viralClips: 'none', summary: 4 }], ['titles', '#titles', '#titleBtn', '#titleSay', { best: 1, scores: [null, 3] }]])
    await step('LEARN-03 ' + t, async () => { await use(t, box, 'one\ntwo'.padEnd(200, '.'), btn, x); say(/unreadable|Nothing worth/.test(await p.innerText(s)), 'LEARN-03 ' + t + ': an answer that cannot be drawn says so', await p.innerText(s)); });
  await step('LEARN-03 control', async () => { await use('seo', '#seoAbout', 'a house', '#seoBtn', { description: 'My description.', tags: ['minecraft', 'house'], searches: ['x'] }); say(await p.locator('#seoOut .tag').count() === 2, 'control: a list is shown'); });
  await step('LEARN-05', async () => {
    await p.click('#seoCopy'); await p.click('#seoTags'); const got = await p.evaluate(() => window.copied); say(got[0] === 'My description.' && got[1] === 'minecraft, house', 'LEARN-05 the description and the tags are copied apart', JSON.stringify(got));
    await p.waitForTimeout(1700); await p.evaluate(() => { window.noclip = true; }); await p.click('#seoCopy'); await p.waitForTimeout(100); say(!/^Copied$/.test(await p.innerText('#seoCopy')), 'LEARN-05 a copy the browser refused is not called copied', await p.innerText('#seoCopy')); });
  await step('LEARN-04', async () => {
    await use('coach', '#askbox', 'how do I cut', '#askbtn', { text: 'Step 1. Open it. Step 2. Cut the part that', err: '', cut: true });
    say(/cut off/i.test(await p.innerText('#pCoach')), 'LEARN-04 half an answer says it is half'); if (process.env.SHOT) await p.locator('#pCoach').screenshot({ path: process.env.SHOT + '-cut.png' });
    await reply(' is slow. Next: export it.'); await p.click('#coachGo'); await p.waitForTimeout(150);
    say(await p.innerText('#coachOut') === 'Step 1. Open it. Step 2. Cut the part that is slow. Next: export it.' && !/cut off/i.test(await p.innerText('#pCoach')), 'LEARN-04 and Go on writes the rest after it', await p.innerText('#coachOut'));
    await use('coach', '#askbox', 'how do I cut', '#askbtn', 'A whole answer.'); say(!/cut off/i.test(await p.innerText('#pCoach')), 'control: a whole answer says nothing about it');
    await p.evaluate(() => window.NC_HELP.open()); await reply({ text: 'Press Cut and then', err: '', cut: true }); await p.fill('#nchq-ask input', 'how'); await p.click('#nchq-ask .row button'); await p.waitForTimeout(150);
    say(/cut off/i.test(await p.innerText('#nchq-card')), 'LEARN-04 the help card says it too', await p.innerText('#nchq-out')); await reply(' Save.'); await p.click('#nchq-go'); await p.waitForTimeout(150); say(await p.innerText('#nchq-out') === 'Press Cut and then Save.', 'and can go on', await p.innerText('#nchq-out')); await p.evaluate(() => window.NC_HELP.close()); });
  /* the language of the site */
  const ans = { director: { viralTitle: 'Rumah', scenes: [{ visual: 'satu' }] }, clips: { summary: 's', viralClips: [{ title: 'Klip', keyQuote: 'k' }] }, titles: scores(1), seo: { description: 'Halo', tags: ['a'] } };
  for (const [l, name] of [['id', 'Bahasa Indonesia'], ['pt', 'Portugu'], ['ar', 'العربية']]) await step('LEARN-02 ' + l, async () => {
    await p.evaluate((l) => localStorage.setItem('nc_lang', l), l); await open();
    for (const [t, box, btn, o] of [['coach', '#askbox', '#askbtn', ''], ['director', '#idea', '#dirBtn', '#dirOut'], ['clips', '#trans', '#clipBtn', '#clipOut'], ['titles', '#titles', '#titleBtn', '#titleOut'], ['seo', '#seoAbout', '#seoBtn', '#seoOut']]) {
      await use(t, box, 'one\ntwo'.padEnd(200, '.'), btn, ans[t] || 'ok'); const q = await p.evaluate(() => window.asked[window.asked.length - 1]);
      say(q.includes(name) && (!o || (/JSON/.test(q) && (await p.innerText(o)).length > 3)), (t === 'coach' ? 'control: ' : 'LEARN-02 ') + t + ' asks for ' + l, q.slice(-160)); }
    await open('coder.html'); await reply('CAN: ok\n```html\n<p>x</p>\n```\nNOTES: n'); await p.fill('#ask', 'a goal bar'); await p.click('#go'); await p.waitForTimeout(200);
    say((await p.evaluate(() => window.asked[0])).includes(name), 'LEARN-02 the Coder asks for ' + l); });
  say(!errs.length, 'no errors on the page', errs.join(' ; ')); await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
