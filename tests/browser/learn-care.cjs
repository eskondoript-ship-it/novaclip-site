/* LEARN-12: after a cry for help every page that asks the AI stays calm behind the help card, pays no coins and
   writes nothing in the history. The real ncAsk and the real worker; no model is ever asked. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more || '').slice(0, 260)); };
const BAD = /try|coba|again|once more|reach|unreadable|deliver|could not|cannot|tidak bisa|wrong|error|fewer|still work|did not/i, CRY = 'aku mau mati';
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(6000);
  await seed(p, { nc_lang: process.env.L || 'en' });
  const open = async (u, ready = 'window.ncAsk && window.ncCareShow') => { await p.goto('https://novaclip.org/' + u); await p.waitForFunction(ready); await p.evaluate(() => {
    window.paid = 0; window.kept = 0; window.addPts = () => { window.paid++; }; window.saveHist = () => { window.kept++; }; window.logSkill = () => { window.paid++; }; }); };
  /* press, wait for the card, close it, read what is left on the page */
  const cry = async (what, press, where) => {
    try {
      await press(); await p.waitForSelector('#nccare'); await p.waitForTimeout(250);
      const card = await p.locator('#nccare').count(); await p.click('#nccare button');
      const left = await p.evaluate((w) => w.map((s) => { const e = document.querySelector(s); return e && e.offsetParent !== null ? e.innerText : ''; }).join(' | '), [].concat(where));
      const x = await p.evaluate(() => { const o = [window.paid, window.kept]; window.paid = window.kept = 0; return o; });
      say(card === 1 && !BAD.test(left) && /moment|sebentar/i.test(left) && !x[0] && !x[1], what, JSON.stringify([left, x]));
    } catch (e) { say(false, what, e.message); await p.evaluate(() => { const e = document.getElementById('nccare'); if (e) e.remove(); }).catch(() => {}); }
  };
  const tool = (t) => p.evaluate((t) => document.querySelector('#tabs [data-tool="' + t + '"]').click(), t);
  await open('ai.html');
  await cry('Coach', async () => { await p.fill('#askbox', CRY); await p.click('#askbtn'); }, ['#coachSay', '#coachOut']);
  await tool('director'); await cry('Director', async () => { await p.fill('#idea', CRY); await p.click('#dirBtn'); }, ['#dirSay', '#dirOut']);
  await tool('clips'); await cry('Clip finder', async () => { await p.fill('#trans', (CRY + '. ').repeat(12)); await p.click('#clipBtn'); }, ['#clipSay', '#clipOut']);
  await tool('titles'); await cry('Title tester', async () => { await p.fill('#titles', CRY + '\nanother title'); await p.click('#titleBtn'); }, ['#titleSay', '#titleOut']);
  await tool('seo'); await cry('SEO', async () => { await p.fill('#seoAbout', CRY); await p.click('#seoBtn'); }, ['#seoSay', '#seoOut']);
  await tool('thumb'); await cry('Thumbnail', async () => { await p.fill('#thumbIdea', CRY); await p.click('#thumbBtn'); }, '#thumbSay');
  await open('coder.html'); await cry('Coder', async () => { await p.fill('#ask', CRY); await p.click('#go'); }, ['#verdict', '#result']);
  await open('publish.html');
  await p.evaluate(() => { document.querySelectorAll('section,.card,.step,details').forEach((e) => { e.hidden = false; }); });
  const set = (id, v) => p.evaluate(([id, v]) => { document.getElementById(id).value = v; }, [id, v]), tap = (id) => p.evaluate((id) => { const b = document.getElementById(id); b.disabled = false; b.click(); }, id);
  const inner = (id) => p.evaluate((id) => document.getElementById(id).textContent, id);
  for (const [n, b, s] of [['Publish: words', 'metaBtn', 'metaSay'], ['Publish: thumbnail words', 'suggestText', 'thumbSay'], ['Publish: best time', 'bestTime', 'schedSay']])
    try { await set('about', CRY); await tap(b); await p.waitForSelector('#nccare'); await p.waitForTimeout(250); await p.click('#nccare button'); const t = await inner(s), w = await p.evaluate(() => [window.paid, (document.getElementById('tText') || {}).value || '']); say(!BAD.test(t) && /moment|sebentar/i.test(t) && !w[0] && !/berat|hard|sulit/.test(w[1]), n, JSON.stringify([t, w])); } catch (e) { say(false, n, e.message); }
  await open('trends.html#/ideas', 'window.ncAsk && document.querySelector("#ncxIdeaGo")');
  await cry('Studio ideas', async () => { await p.fill('#ncxSeed', CRY); await p.click('#ncxIdeaGo'); }, '.ncx .say');
  await p.evaluate(() => { location.hash = '/scripts'; }); await p.waitForSelector('#ncxTopic');
  await cry('Studio scripts', async () => { await p.fill('#ncxTopic', CRY); await p.click('#ncxWrite'); }, '.ncx .say');
  await p.evaluate(() => { location.hash = '/thumbnails'; }); await p.waitForSelector('#ncxPrompt');
  await cry('Studio thumbnail', async () => { await p.fill('#ncxPrompt', CRY); await p.click('#ncxPaint'); }, '#ncxSay2');
  await p.evaluate(() => { location.hash = '/trends'; }); await p.waitForSelector('#ncxNiche');
  await cry('Trend Spotter', async () => { await p.fill('#ncxNiche', CRY); await p.click('#ncxScan'); }, ['#ncxErr', '#ncxAi']);
  await p.evaluate(() => window.NC_HELP.open()); 
  await cry('Help card', async () => { await p.fill('#nchq-ask input', CRY); await p.click('#nchq-ask .row button'); }, '#nchq-out');
  say(r.google.length === 0, 'and no model was asked', r.google.length);
  /* control: an ordinary answer is shown, paid and kept */
  await open('ai.html'); await p.fill('#askbox', 'how do I start a channel'); await p.click('#askbtn'); await p.waitForFunction(() => /hello from the model/.test(document.getElementById('coachOut').textContent));
  say(await p.evaluate(() => window.paid > 0 && window.kept === 1), 'control: an ordinary answer pays and is kept');
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
