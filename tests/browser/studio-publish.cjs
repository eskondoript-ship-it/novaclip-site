/* PUBLISH AND THE STUDY LOUNGE: what is kept is really kept, a video the browser cannot play still gets its words,
   ticks belong to one title, a refused copy is not called a copy, and one empty saved goal does not stop the page.
   node tests/browser/studio-publish.cjs [publish|study] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), fs = require('fs'), os = require('os'), path = require('path'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); }, only = process.argv[2];
(async () => {
  const r = await rig(), T = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-')), MOV = T + '/IMG_1.MOV', RAW = T + '/clip', TXT = T + '/a.txt';
  for (const f of [MOV, RAW, TXT]) fs.writeFileSync(f, Buffer.alloc(3000, 7));
  if (only !== 'study') {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); await p.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
    await seed(p, { nc_lang: 'en' }); await p.goto('https://novaclip.org/publish.html'); await p.waitForSelector('#s7', { state: 'attached' }); await p.waitForTimeout(500);
    const t = (s) => p.locator(s).innerText(), off = (s) => p.evaluate((x) => document.querySelector(x).classList.contains('off'), s);
    await p.setInputFiles('#file', TXT); say(await off('#s2') && /not a video/.test(await t('#drop')), 'control: a text file is still refused');
    await p.setInputFiles('#file', MOV); await p.waitForTimeout(1200);
    say(!(await off('#s2')) && /cannot play this video/.test(await t('#vmeta')), 'a phone video this browser cannot play: it says so and opens the next step', await t('#vmeta'));
    await p.setInputFiles('#file', { name: 'from-phone.mov', mimeType: '', buffer: Buffer.alloc(3000, 7) }); say(!/not a video/.test(await t('#drop')) || await p.evaluate(() => window.__ncClip.name === 'from-phone.mov'), 'a video with no type is known by its name');
    if (!(await off('#s2'))) await p.locator('#pick button').first().click(); say(!(await off('#s4')), 'and the words can be written'); await p.evaluate(() => document.querySelectorAll('.step').forEach((s) => { s.classList.remove('off'); s.inert = false; }));
    await p.fill('#title', 'Video A'); await p.fill('#desc', 'kata '.repeat(995)); for (const g of ['مرحبا', '日本語', 'हिन्दी', 'viral']) { await p.fill('#tagin', g); await p.press('#tagin', 'Enter'); }
    await p.click('#xpBuild'); const caps = await p.evaluate(() => [...document.querySelectorAll('.xp-row')].map((x) => ({ id: x.dataset.site, n: x.querySelector('.xp-text').value.length, cap: NC_XPOST.sites.find((s) => s.id === x.dataset.site).cap, tags: (x.querySelector('.xp-text').value.match(/#\S+/g) || []).join(' '), name: x.querySelector('.xp-text').getAttribute('aria-label'), tick: x.querySelector('.xp-done').getAttribute('aria-label') })));
    say(caps.every((x) => x.n <= x.cap), 'every caption is inside its limit, the title counted', caps.map((x) => [x.id, x.n, x.cap]));
    say(caps[1].tags === '#مرحبا #日本語 #हिन्दी #viral', 'Arabic, Japanese and Hindi hashtags are kept', caps[1].tags);
    say(caps.every((x) => x.name && x.tick) && new Set(caps.map((x) => x.name)).size === 5, 'every caption box and tick has a name for a screen reader', caps.map((x) => [x.name, x.tick]));
    const tick = () => p.locator('.xp-row[data-site=tt] .xp-done').isChecked();
    await p.check('.xp-row[data-site=tt] .xp-done'); await p.fill('#title', 'Video B'); say(!(await tick()), 'ticked for Video A is not ticked for Video B'); await p.fill('#title', 'Video A'); say(await tick(), 'control: back to Video A, the tick is there');
    /* the queue */
    const when = (h) => p.evaluate((h) => { const d = new Date(Date.now() + h * 36e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }, h);
    await p.fill('#when', await when(5)); await p.click('#schedBtn'); say(/Held for you/.test(await t('#schedSay')) && await p.evaluate(() => JSON.parse(localStorage.nc_queue).length) === 1, 'control: with room, it is held');
    await p.evaluate(() => { const s = Storage.prototype.setItem; window.__s = s; Storage.prototype.setItem = function (k, v) { if (k === 'nc_queue') throw new DOMException('full', 'QuotaExceededError'); return s.call(this, k, v); }; });
    await p.click('#schedBtn'); say(!/Held for you/.test(await t('#schedSay')) && await p.locator('.qrow').count() === 1, 'storage full: it does not say "Held for you"', await t('#schedSay')); await p.evaluate(() => { Storage.prototype.setItem = window.__s; });
    await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); }); await p.locator('.qrow [data-c]').first().click(); await p.waitForTimeout(200);
    say(await p.locator('.qrow [data-c]').first().innerText() !== '✓' && /[Nn]ot copied/.test(await t('#schedSay')), 'a refused copy gets no tick', [await p.locator('.qrow [data-c]').first().innerText(), await t('#schedSay')]);
    await p.evaluate(() => { localStorage.nc_queue = JSON.stringify([null].concat(Array.from({ length: 40 }, (_, i) => ({ at: Date.now() + 1e8 + i, title: 'v' + i, desc: '', tags: [] })))); }); await p.reload(); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelectorAll('.step').forEach((s) => { s.classList.remove('off'); s.inert = false; })); await p.fill('#title', 'one more'); await p.fill('#when', await when(5)); await p.click('#schedBtn');
    say(await p.locator('.qrow').count() === 40 && /full/.test(await t('#schedSay')), 'the 41st is refused, not lost later', [await p.locator('.qrow').count(), await t('#schedSay')]);
    say(!errs.length, 'publish: no page errors', errs); await c.close();
  }
  if (only !== 'publish') {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); await p.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
    await seed(p, { nc_lang: 'en', nc_study_goals: JSON.stringify([null, { text: 'read chapter 4', done: false }, 7]) }); await p.goto('https://novaclip.org/study.html'); await p.waitForTimeout(800);
    const n = () => p.evaluate(() => +(localStorage.getItem('nc_focus_done') || 0)), t = (s) => p.locator(s).innerText();
    say(await p.locator('#goals .txt').count() === 1 && await p.locator('.snd').count() === 3, 'an empty entry among the goals does not stop the page', [await p.locator('#goals .txt').count(), await p.locator('.snd').count()]);
    await p.click('#goals .box'); say(await p.locator('#goals .tick').count() === 1, 'and the goal that is there can be ticked');
    /* a whole block goes by: the clock is moved, nothing else is */
    await p.click('#startBtn'); await p.evaluate(() => { const now = Date.now; Date.now = () => now() + 26 * 6e4; }); await p.waitForTimeout(700); say(await n() === 1, 'control: a whole block counts once', await n());
    say(/25:00/.test(await t('#clock')) && await t('#startBtn') === 'Start', 'then the dial is a whole block again', [await t('#clock'), await t('#startBtn')]);
    for (let i = 0; i < 3; i++) { await p.click('#startBtn'); await p.waitForTimeout(350); } say(await n() === 1, 'pressing the button again does not count another one', await n());
    say(!/today/.test(await t('#doneLine')), 'a count of all time is not called today', await t('#doneLine')); say(!errs.length, 'study: no page errors', errs); await c.close();
  }
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
