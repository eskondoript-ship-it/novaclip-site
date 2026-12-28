/* POST EVERYWHERE (trends.html#/post, drawn by studio-post.js): one video and one set of words, sent to each
   app in turn. On a phone each press hands the video and that app's caption to the share sheet; on a laptop
   it copies the caption, downloads the video once and opens that app's upload page. A video is only ever
   called posted after the person says so. The panel makes no network request at all.
   Controls: "Yes" marks a place and it is still marked after a reload (so "Not yet" is known to leave it
   unmarked for what was pressed); eight hashtags are typed so a cap of five is seen to cut; and a request
   made on purpose at the end shows that the list of requests would have caught one.
   node tests/browser/post-everywhere.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const { execFileSync } = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
const SHOTS = process.env.SHOTS || '/tmp';
const VIDEO = path.join(os.tmpdir(), 'nc-post-' + process.pid + '.mp4');
const TITLE = 'My first speedrun', TAGS = 'gaming, minecraft, speedrun, tips, funny, fyp, shorts, viral';
const DESC = 'I finished the whole tutorial in under a minute. ' + 'Here is every trick I used, one by one, so you can do it too. '.repeat(60);
const WORDS = { en: { yes: 'Yes, it is posted', no: 'Not yet', up: 'Is it up?', sum: /2 of 3/, why: /no server/i, none: /video/i },
  id: { yes: 'Ya, sudah diposting', no: 'Belum', up: 'Sudah tayang?', sum: /2 dari 3/, why: /server/i, none: /video/i } };
(async () => {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x90:rate=10:duration=1', '-pix_fmt', 'yuv420p', VIDEO]);
  const size = fs.statSync(VIDEO).size, name = path.basename(VIDEO);
  const r = await rig();
  const open = async (o, lang, phone) => {
    const c = await r.newCtx({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...o }), p = await c.newPage(), errs = [], downloads = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('download', (d) => downloads.push(d.suggestedFilename()));
    await c.addInitScript((phone) => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {}
      window.__shares = []; window.__opens = []; window.open = (u, t, f) => { window.__opens.push([String(u), t, f]); return null; };
      const def = (k, v) => Object.defineProperty(navigator, k, { configurable: true, value: v });
      /* a phone that can share files, or a laptop that cannot */
      if (phone) { def('canShare', (d) => !!(d && d.files && d.files.length)); def('share', (d) => { window.__shares.push({ files: (d.files || []).map((f) => f.name + ':' + f.size), text: d.text }); return Promise.resolve(); }); }
      else { def('canShare', undefined); def('share', undefined); } }, phone);
    await seed(p, { nc_lang: lang }); await p.goto('https://novaclip.org/trends.html#/post');
    await p.waitForSelector('#ncPost', { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1200);
    return { c, p, errs, downloads };
  };
  const caps = (p) => p.evaluate(() => [...document.querySelectorAll('#ncPost .pe-cap')].map((b) => ({ id: b.dataset.site, text: b.querySelector('textarea').value, count: b.querySelector('.pe-count').textContent.trim() })));
  const done = (p) => p.evaluate(() => [...document.querySelectorAll('#ncPost .pe-place.is-done')].map((b) => b.dataset.site).join());
  const kept = (p) => p.evaluate(() => { try { return JSON.parse(localStorage.getItem('nc_xpost') || '{}'); } catch (e) { return {}; } });
  const fillIn = async (p) => { await p.setInputFiles('#peFile', VIDEO); await p.fill('#peTitle', TITLE); await p.fill('#peDesc', DESC); await p.fill('#peTags', TAGS); };

  /* ---- a phone that can share files ---- */
  for (const lang of ['en', 'id']) {
    const { c, p, errs } = await open({ viewport: { width: 360, height: 740 } }, lang, true), tag = 'phone (' + lang + '): ', W = WORDS[lang];
    try {
      say(await p.locator('#ncPost').count() === 1, tag + 'the panel opens at #/post');
      const quiet = c.log.length;
      const picks = () => p.evaluate(() => [...document.querySelectorAll('#ncPost input.pe-pick')].map((i) => i.dataset.site + (i.checked ? '*' : '')).join());
      say(await picks() === 'yt*,tt*,ig*,fb,x', tag + 'YouTube Shorts, TikTok and Instagram Reels start ticked; Facebook and X are there to tick', await picks());
      const why = await p.evaluate(() => (document.querySelector('#ncPost .pe-why') || {}).textContent || '');
      say(W.why.test(why) && why.length < 420, tag + 'it says, shortly, why there is one press for each app', why);
      /* nothing to post yet */
      await p.click('#peStart'); await p.waitForTimeout(300);
      say(await p.evaluate(() => window.__shares.length) === 0 && W.none.test(await p.evaluate(() => document.querySelector('#peSay').textContent)), tag + 'Start posting with nothing chosen asks for the video and sends nothing', await p.evaluate(() => document.querySelector('#peSay').textContent));
      await fillIn(p); await p.click('input.pe-pick[data-site=fb]'); await p.click('input.pe-pick[data-site=x]');
      say((await p.evaluate(() => document.querySelector('#peFileName').textContent)).includes(name), tag + 'the chosen video is named', await p.evaluate(() => document.querySelector('#peFileName').textContent));
      await p.click('#peWrite'); await p.waitForTimeout(400);
      const sites = await p.evaluate(() => window.NC_XPOST.sites.map((s) => ({ id: s.id, cap: s.cap, tags: s.tags })));
      let got = await caps(p);
      say(got.map((x) => x.id).join() === 'yt,tt,ig,fb,x', tag + 'one caption for each ticked place, in order', got.map((x) => x.id).join());
      say(got.length === 5 && got.every((x) => { const s = sites.find((y) => y.id === x.id); return x.text.length > 20 && x.text.length <= s.cap; }), tag + 'every caption is inside that place\'s limit (the description is 3,600 letters)', JSON.stringify(got.map((x) => [x.id, x.text.length])));
      say(got.every((x) => { const s = sites.find((y) => y.id === x.id), n = (x.text.match(/#\w+/g) || []).length; return n === Math.min(8, s.tags); }), tag + 'the hashtag caps hold: eight typed, five on TikTok and Instagram, two on X', JSON.stringify(got.map((x) => [x.id, (x.text.match(/#\w+/g) || []).length])));
      say(got.every((x) => { const s = sites.find((y) => y.id === x.id); return x.count.indexOf(x.text.length + ' / ' + s.cap) >= 0; }), tag + 'each caption shows its count against the limit', JSON.stringify(got.map((x) => x.count)));
      say(got.find((x) => x.id === 'yt').text.indexOf(TITLE) === 0 && got.find((x) => x.id === 'tt').text.indexOf('I finished the whole tutorial') === 0, tag + 'YouTube leads with the title, TikTok with the first line', got.find((x) => x.id === 'yt').text.slice(0, 60));
      /* a caption can be edited, and the count follows */
      await p.fill('.pe-cap[data-site=tt] textarea', 'My own TikTok words #speedrun'); await p.waitForTimeout(150);
      got = await caps(p); say(got.find((x) => x.id === 'tt').count.indexOf('29 / 2200') >= 0, tag + 'the count follows what is typed', got.find((x) => x.id === 'tt').count);
      const fit = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        small: [...document.querySelectorAll('#ncPost input[type=text],#ncPost textarea')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
        low: [...document.querySelectorAll('#ncPost button,#ncPost label.pe-btn,#ncPost label.pe-place')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim().slice(0, 20) + ' ' + Math.round(e.getBoundingClientRect().height)),
        wide: [...document.querySelectorAll('#ncPost *')].filter((e) => e.getClientRects().length && (e.getBoundingClientRect().right > 360.5 || e.getBoundingClientRect().left < -0.5)).length }));
      say(fit.over <= 0 && fit.wide === 0, tag + 'it fits a 360px screen with nothing off the side', JSON.stringify(fit));
      say(fit.small === 0 && !fit.low.length, tag + 'text boxes are 16px so the phone does not zoom, and every button is at least 44px tall', JSON.stringify(fit));
      await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: SHOTS + '/post-everywhere-top-' + lang + '.png' });
      await p.evaluate(() => document.querySelector('#peWrite').scrollIntoView({ block: 'start' })); await p.screenshot({ path: SHOTS + '/post-everywhere-captions-' + lang + '.png' });
      /* three places: YouTube (yes), TikTok (not yet), Instagram (yes) */
      await p.click('input.pe-pick[data-site=fb]'); await p.click('input.pe-pick[data-site=x]');
      const want = (await caps(p)).filter((x) => /^(yt|tt|ig)$/.test(x.id));
      await p.click('#peStart'); await p.waitForTimeout(300);
      say(await p.evaluate(() => window.__shares.length) === 0, tag + 'Start posting does not send anything by itself: each app has its own press');
      const step = () => p.evaluate(() => { const s = document.querySelector('#peStep'); return s ? { site: s.dataset.site, ask: !!(s.querySelector('.pe-yes') && s.querySelector('.pe-yes').getClientRects().length), text: s.textContent } : null; });
      await p.click('#peStep .pe-send'); await p.waitForTimeout(400);
      let st = await step();
      say(await p.evaluate(() => window.__shares.length) === 1 && st.site === 'yt' && st.ask && st.text.indexOf(W.up) >= 0, tag + 'the first press shares to YouTube Shorts and then asks "' + W.up + '"', JSON.stringify(st));
      say(await done(p) === '' && !Object.keys(await kept(p)).length, tag + 'nothing is marked as posted before the person answers', await done(p) + ' ' + JSON.stringify(await kept(p)));
      await p.screenshot({ path: SHOTS + '/post-everywhere-ask-' + lang + '.png' });
      await p.locator('#peStep .pe-yes', { hasText: W.yes }).click(); await p.waitForTimeout(300);
      say(await done(p) === 'yt', tag + '"' + W.yes + '" marks YouTube Shorts (the control)', await done(p));
      await p.click('#peStep .pe-send'); await p.waitForTimeout(400); st = await step();
      say(st.site === 'tt' && st.ask, tag + 'the second press is TikTok', JSON.stringify(st));
      await p.locator('#peStep .pe-no', { hasText: W.no }).click(); await p.waitForTimeout(300);
      say(await done(p) === 'yt', tag + '"' + W.no + '" leaves TikTok unmarked', await done(p));
      await p.click('#peStep .pe-send'); await p.waitForTimeout(400); await p.click('#peStep .pe-yes'); await p.waitForTimeout(300);
      const shares = await p.evaluate(() => window.__shares);
      say(shares.length === 3 && shares.map((s) => s.text).join('\u0001') === want.map((x) => x.text).join('\u0001'), tag + 'share was called once for each place, in order, each with that place\'s caption', JSON.stringify(shares.map((s) => s.text.slice(0, 30))));
      say(shares.every((s) => s.files.join() === name + ':' + size), tag + 'and each time with the video file', JSON.stringify(shares.map((s) => s.files)));
      say(shares[1] && shares[1].text === 'My own TikTok words #speedrun', tag + 'the caption sent is the edited one', shares[1] && shares[1].text);
      say(await p.evaluate(() => navigator.clipboard.readText()) === want[2].text, tag + 'the caption is copied as well, because some apps drop shared text');
      say(await done(p) === 'yt,ig' && W.sum.test(await p.evaluate(() => document.querySelector('#peSum').textContent)), tag + 'the record says posted to 2 of 3, and which', await done(p) + ' | ' + await p.evaluate(() => document.querySelector('#peSum').textContent));
      const rec = await kept(p);
      say(Object.keys(rec).join() === TITLE && Object.keys(rec[TITLE]).sort().join() === 'ig,yt', tag + 'it is kept on this device under the title', JSON.stringify(rec));
      await p.evaluate(() => document.querySelector('#peSum').scrollIntoView({ block: 'center' })); await p.screenshot({ path: SHOTS + '/post-everywhere-done-' + lang + '.png' });
      /* still there after a reload, with the words that were typed */
      await p.reload(); await p.waitForSelector('#ncPost', { timeout: 60000 }); await p.waitForTimeout(1200);
      say(await p.inputValue('#peTitle') === TITLE && await done(p) === 'yt,ig', tag + 'after a reload the words and the two ticks are still there, and TikTok is still unmarked', await p.inputValue('#peTitle') + ' | ' + await done(p));
      say(await p.inputValue('.pe-cap[data-site=tt] textarea') === 'My own TikTok words #speedrun', tag + 'and so is the caption that was edited', await p.inputValue('.pe-cap[data-site=tt] textarea').catch(() => 'none'));
      /* nothing left the page: no request to anywhere but the site's own files */
      say(c.log.length === quiet, tag + 'the panel made no network request', JSON.stringify(c.log.slice(quiet).map((x) => x.u)));
      /* to an address the page is allowed to call, or the browser stops it before the list could see it; the rig answers it here, on this machine */
      await p.evaluate(() => fetch(window.NC_AI_WORKER_URL + '/ping').catch(() => 0)); await p.waitForTimeout(500);
      say(c.log.length === quiet + 1, tag + '(a request made on purpose is seen by that list)', String(c.log.length - quiet));
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }

  /* ---- a laptop: no share sheet ---- */
  {
    const { c, p, errs, downloads } = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), tag = 'laptop: ';
    try {
      const quiet = c.log.length; await fillIn(p); await p.click('#peWrite'); await p.waitForTimeout(400);
      const want = (await caps(p)), urls = await p.evaluate(() => window.NC_XPOST.sites.map((s) => s.url));
      say(want.map((x) => x.id).join() === 'yt,tt,ig', tag + 'three captions for the three ticked places', want.map((x) => x.id).join());
      await p.click('#peStart'); await p.waitForTimeout(300); await p.click('#peStep .pe-send'); await p.waitForTimeout(900);
      let opens = await p.evaluate(() => window.__opens);
      say(await p.evaluate(() => navigator.clipboard.readText()) === want[0].text, tag + 'the press copies the YouTube caption', (await p.evaluate(() => navigator.clipboard.readText())).slice(0, 60));
      say(opens.length === 1 && opens[0][0] === urls[0] && opens[0][1] === '_blank' && /noopener/.test(opens[0][2] || ''), tag + 'and opens YouTube\'s upload page in a new tab that cannot reach back', JSON.stringify(opens));
      say(downloads.join() === name, tag + 'and downloads the video', downloads.join());
      say(await done(p) === '', tag + 'nothing is marked until the person says so', await done(p));
      await p.click('#peStep .pe-no'); await p.waitForTimeout(300); await p.click('#peStep .pe-send'); await p.waitForTimeout(900);
      opens = await p.evaluate(() => window.__opens);
      say(opens.length === 2 && opens[1][0] === urls[1] && await p.evaluate(() => navigator.clipboard.readText()) === want[1].text, tag + 'the second press copies the TikTok caption and opens TikTok\'s upload page', JSON.stringify(opens));
      say(downloads.length === 1, tag + 'the video is downloaded once, not once for each app', downloads.join());
      await p.click('#peStep .pe-yes'); await p.waitForTimeout(300);
      say(await done(p) === 'tt', tag + 'only the place answered "Yes" is marked', await done(p));
      say(c.log.length === quiet, tag + 'the panel made no network request', JSON.stringify(c.log.slice(quiet).map((x) => x.u)));
      await p.screenshot({ path: SHOTS + '/post-everywhere-laptop.png' });
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }
  await r.b.close(); try { fs.unlinkSync(VIDEO); } catch (e) {}
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
