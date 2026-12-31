/* The review of 30 December 2026 in a real browser, at 360 and 1280 wide: the scan that could not be
   stopped, the article behind each trend, the Text to speech link, the home buttons, and the Family
   Dashboard of a sixteen-year-old. The real ai-worker.js answers; only Google and the search engine are
   stood in for.   node tests/browser/review30.cjs       SHOTS=/folder keeps pictures */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const A = 'https://novaclip.org/', SHOTS = process.env.SHOTS; let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HITS = [{ title: 'NFL playoff picture', url: 'https://nfl.example.com/playoffs', description: 'Week 17', page_age: '2026-12-29T09:00:00' },
  { title: 'Leeds beat the leaders', url: 'https://sport.example.com/leeds-win', description: 'A late goal', page_age: '2026-12-28T20:00:00' }];
const trend = (o) => ({ emoji: '⚽', name: 'Leeds late winner', category: 'Matches', badge: 'hot', why: 'A late goal', momentum: 80, crowding: 30, fit: 70, series: [1, 2, 3, 4, 5, 6, 7], platform: 'Shorts', angle: 'React to it', src: ['https://sport.example.com/leeds-win'], ...o });
const g = { slow: 0, asked: [], searched: [] };
(async () => {
  const r = await rig(), inner = globalThis.fetch, errs = [];
  r.aenv.SEARCH_API_KEY = 'k';
  globalThis.fetch = async (u, i) => { const s = String(u && u.url || u);
    if (s.includes('api.search.brave.com')) { g.searched.push(new URL(s).searchParams.get('q')); return new Response(JSON.stringify({ web: { results: HITS } })); }
    if (s.includes('generativelanguage')) { const b = String(i.body); g.asked.push(b); const two = /has just been shown these rising trends/.test(b);
      const slow = g.slow; if (slow) await wait(slow);
      const text = two ? '{"hooks":["Nobody saw this goal coming"],"opps":[],"platforms":[]}' : JSON.stringify({ trends: [trend({ name: 'Made up thing', src: ['https://nowhere.example/x'] }), trend()] });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] })); }
    return inner(u, i); };
  const lane = async (width) => {
    const t = '(' + width + ') ', c = await r.newCtx({ viewport: { width, height: width < 600 ? 740 : 850 }, ip: '9.9.9.' + (width % 200) });
    const page = async (url, x) => { const p = await c.newPage(); p.on('pageerror', (e) => errs.push(url + ' ' + e.message)); await seed(p, { nc_username: 'budi', ...x }); await p.goto(A + url); return p; };
    const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    /* 5: the scan */
    const p = await page('trends.html#/trends'); await p.waitForSelector('#ncxScan', { timeout: 20000 });
    await p.fill('#ncxNiche', 'kicks ' + width); g.slow = 6000; const n0 = g.asked.length;
    await p.click('#ncxScan'); await p.waitForSelector('#ncxScanStage'); await wait(2300);
    check(t + '5 it counts the seconds', /^[23] seconds/.test(await p.textContent('.nc-scan-secs')), await p.textContent('.nc-scan-secs'));
    if (SHOTS) await p.screenshot({ path: SHOTS + '/scan-' + width + '.png' });
    check(t + '5 control: the button is off while it runs', await p.isDisabled('#ncxScan'));
    await p.click('.ncxs-out'); await wait(300);
    check(t + '5 Cancel gives the button back at once, and says what happens to the scan', await p.isEnabled('#ncxScan') && !(await p.$('#ncxScanStage')) && /^(|Stopped.*)$/s.test((await p.textContent('#ncxErr')).trim()), await p.textContent('#ncxErr'));
    await wait(6500);
    check(t + '5 the late answer is not drawn, and the second question is never asked', !(await p.$('.nc-trend-card')) && !g.asked.slice(n0).some((b) => /has just been shown/.test(b)));
    await p.evaluate(() => { window.__ncScanWait = 700; }); g.slow = 2500; await p.fill('#ncxNiche', 'goals ' + width); await p.click('#ncxScan'); await wait(1300);
    check(t + '5 too slow: it stops by itself and says so', /took too long/.test(await p.textContent('#ncxErr')) && await p.isEnabled('#ncxScan'), await p.textContent('#ncxErr'));
    await wait(1500); await p.evaluate(() => { delete window.__ncScanWait; }); g.slow = 0; await p.fill('#ncxNiche', 'Football'); await p.click('#ncxScan');
    await p.waitForSelector('.nc-trend-card', { timeout: 15000 }); await p.waitForFunction(() => !document.getElementById('ncxScanStage'), null, { timeout: 8000 });
    const cards = await p.$$eval('.nc-trend-card', (e) => e.map((x) => x.innerText));
    check(t + '5 the one with an article is first, with its title, site and day', /Leeds beat the leaders/.test(cards[0]) && /sport\.example\.com/.test(cards[0]) && /28/.test(cards[0]), cards[0]);
    check(t + '5 the one without says so', /No article found/.test(cards[1]), cards[1]);
    check(t + '5 no NFL page is listed', !/NFL/.test(await p.innerText('#ncxOut')));
    check(t + '5 football is searched as soccer when the device is not American, and the prompt says which', (/soccer/.test(g.searched.join()) || await p.evaluate(() => navigator.language === 'en-US')) && /association football/.test(g.asked.join()));
    check(t + '5 nothing sticks out sideways', await wide(p) <= 0, await wide(p));
    if (SHOTS) { await (await p.$('.nc-trend-card')).scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + '/trends-' + width + '.png' }); }
    await p.close();
    /* 6: the voice tool */
    const v = await page('start.html'); await v.click("a[href='trends.html#/voice']");
    const f = await (await v.waitForSelector('#ncxEditor', { state: 'attached', timeout: 20000 })).contentFrame();
    const opened = await f.waitForSelector('[role=dialog] textarea', { state: 'visible', timeout: 40000 }).then(() => true, () => false);
    check(t + '6 Text to speech opens the voice box', opened && /Text to speech/i.test(await f.innerText('[role=dialog]:has(textarea)')));
    if (SHOTS) await v.screenshot({ path: SHOTS + '/voice-' + width + '.png' });
    await v.close();
    const e = await page('trends.html#/editor'), ef = await (await e.waitForSelector('#ncxEditor', { state: 'attached', timeout: 20000 })).contentFrame();
    await ef.waitForSelector('input[type=file]', { state: 'attached', timeout: 40000 }); await wait(1200);
    check(t + '6 control: the plain editor opens without it', !(await ef.$('[role=dialog] textarea')));
    await e.close();
    /* 7: home */
    const h = await page('index.html'); await h.click("[data-t=startchannel]"); await h.waitForURL(/start\.html/, { timeout: 8000 }).catch(() => {});
    check(t + '7 the first button goes to Start here', /start\.html/.test(h.url()), h.url()); await h.close();
    /* 8: Portuguese, on a phone of its own: the account on this one is English */
    const c2 = await r.newCtx({ viewport: { width, height: 740 }, ip: '8.8.8.' + (width % 200) }), pt = await c2.newPage();
    await seed(pt, { nc_lang: 'pt' });
    await pt.goto(A + 'privacy.html'); await pt.waitForURL(/privacy-pt/, { timeout: 9000 }).catch(() => {}); await wait(2500);
    check(t + '8 the privacy page opens in Portuguese, and fits', /privacy-pt/.test(pt.url()) && /^Privacidade/.test(await pt.textContent('h1')) && await wide(pt) <= 1, [pt.url(), await wide(pt)]);
    check(t + '8 the analytics choice works there', /Neste momento/.test(await pt.textContent('#consentnow')), await pt.textContent('#consentnow'));
    if (SHOTS) await pt.screenshot({ path: SHOTS + '/privacy-pt-' + width + '.png' });
    await pt.goto(A + 'privacy.html?en=1'); await wait(1500);
    check(t + '8 control: the English one can still be read', /Privacy/.test(await pt.textContent('h1')), await pt.textContent('h1'));
    await pt.goto(A + 'start.html'); await pt.waitForFunction(() => /Fazer um vídeo/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
    const words = await pt.innerText('.wrap'); check(t + '8 Start here is in Portuguese', /Começa aqui/.test(words) && !/\b(the|your|you|with)\b/i.test(words), (words.match(/.*\b(the|your|you|with)\b.*/gi) || []).slice(0, 5));
    check(t + '8 and fits', await wide(pt) <= 0, await wide(pt)); if (SHOTS) await pt.screenshot({ path: SHOTS + '/start-pt-' + width + '.png' }); await pt.close();
    /* 3: the dashboard */
    for (const [age, kid] of [['15', '15'], ['16', '16'], ['17', '14']]) {
      const d = await page('parent.html', { nc_user_age: age, nc_kid_age: kid, nc_history: JSON.stringify({ Math: [['my secret question', 'an answer']] }) });
      await d.evaluate(() => unlock()); await wait(300); const log = await d.innerText('#actlog'), hide = kid === '16';
      check(t + '3 child ' + age + ', parent said ' + kid + ': ' + (hide ? 'counted, not shown' : 'shown'), /secret/.test(log) === !hide && await d.textContent('#s_chats') === '1', log);
      if (hide) { await d.evaluate(() => pdShow('plans')); check(t + '9 the plans card says there are no adverts', /There is no advertising anywhere/.test(await d.innerText('body'))); check(t + '3 fits', await wide(d) <= 0, await wide(d)); if (SHOTS) await d.screenshot({ path: SHOTS + '/dash-' + width + '.png' }); }
      await d.close();
    }
    const s = await page('parent.html', { nc_parent_set: null }); check(t + '2 the setup says what the code proves', /cannot show who you are/.test(await s.innerText('#gate, body'))); if (SHOTS) await s.screenshot({ path: SHOTS + '/setup-' + width + '.png' }); await s.close();
    for (const u of ['privacy.html', 'privacy-id.html', 'report.html']) { const q = await page(u, { nc_lang: u.includes('-id') ? 'id' : 'en' }); await wait(500); check(t + '1 ' + u + ' fits', await wide(q) <= 0, await wide(q)); await q.close(); }
  };
  await lane(360); await lane(1280);
  check('no page errors', !errs.length, errs); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
