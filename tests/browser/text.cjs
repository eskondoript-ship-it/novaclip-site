/* CAN SOMEBODY ELSE'S WORDS BECOME PART OF THE PAGE? (R3J-01 to R3J-06)
   Every place on the list is given a word that would run if it were taken as HTML, in the real page.
   Then every page is opened, because one shared escape function that arrives late would break them all.
   node tests/browser/text.cjs            (PAGES=0 to leave out the last part) */
const fs = require('fs'), { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const BAD = '<img src=x onerror="window.__ran=(window.__ran||0)+1"><b id="planted">x</b>'; let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(), c = await r.newCtx();
  const page = async (u, x) => { const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 160))); await seed(p, x); await p.goto('https://novaclip.org/' + u); await p.waitForFunction(() => window.ncEscape, null, { timeout: 20000 }); return p; };
  const clean = async (p, what) => { await p.waitForTimeout(300); const g = await p.evaluate(() => ({ ran: window.__ran || 0, planted: document.querySelectorAll('#planted').length })); say(!g.ran && !g.planted, what, JSON.stringify(g)); };

  let p = await page('academy.html');
  await p.waitForFunction(() => window.ncGuide, null, { timeout: 15000 }).catch(() => {});
  const opened = await p.evaluate(async (BAD) => { const g = { title: BAD, what: BAD, steps: [BAD, 'Press <b>Export</b>'], tip: BAD }; if (!window.ncGuide) return 'no guide'; ncGuide.show(g); await new Promise((k) => setTimeout(k, 2600)); return [...document.querySelectorAll('li b')].some((b) => b.textContent === 'Export'); }, BAD);
  say(opened === true, 'R3J-01 the guide opens and keeps its own bold words', String(opened)); await clean(p, 'R3J-01 an AI answer in the guide stays text'); await p.close();

  p = await page('community.html');
  await p.evaluate((BAD) => ncPaused({ until: Date.now() + 9e5, why: BAD }), BAD); await clean(p, 'R3J-02 the reason for a suspension stays text'); await p.close();

  p = await page('pricing.html');
  const drew = await p.evaluate((BAD) => { renderCert('Basic Certificate', { name: BAD, code: BAD, iso: new Date().toISOString() }); return document.querySelectorAll('.cname').length; }, BAD);
  say(drew > 0, 'R3J-03 a certificate is drawn', 'none'); await clean(p, 'R3J-03 a name on a certificate stays text'); await p.close();

  for (const [v, want] of [['javascript:window.__ran=1//https://youtube.com/', 0], ['https://evil.example/', 0], ['https://www.youtube.com/watch?v=abc', 1]]) {
    p = await page('gift.html'); const pack = await p.evaluate((v) => btoa(unescape(encodeURIComponent(JSON.stringify({ t: 'Ana', f: 'Bo', it: [{ k: 'song', v }] })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), v);
    await p.goto('https://novaclip.org/gift.html#g=' + pack); await p.reload(); await p.waitForTimeout(600);
    await p.evaluate(() => { document.getElementById('box').click(); }); await p.waitForTimeout(1500);
    const g = await p.evaluate(() => ({ gifts: document.querySelectorAll('.gift').length, links: [...document.querySelectorAll('.gift a')].map((a) => a.href) })); say(g.gifts > 0 && g.links.length === want, 'R3J-04 a gift song: ' + v.slice(0, 30), JSON.stringify(g)); await p.close();
  }

  p = await page('hype.html'); const file = { name: BAD.replace(/\//g, '') + '.mp4', mimeType: 'video/mp4', buffer: fs.readFileSync(process.env.CLIP || __dirname + '/clip.mp4') };
  await p.setInputFiles('input[type=file]', file).catch(() => {}); await p.waitForTimeout(6000); const said = await p.evaluate(() => (document.querySelector('#say1') || {}).textContent || ''); say(/Read |Could not/.test(said), 'R3J-05 Hype Lab reads the file', said); await clean(p, 'R3J-05 a file name in Hype Lab stays text'); await p.close();

  p = await page('index.html'); await p.waitForFunction(() => document.getElementById('nchq-btn'), null, { timeout: 15000 }).catch(() => {});
  const ear = await p.evaluate(async () => { const b = document.getElementById('nchq-btn'); if (!b) return 'no button'; const go = (origin) => dispatchEvent(new MessageEvent('message', { origin, data: { nc: 'help-in-frame' } })); go('https://evil.example'); const a = b.style.display; go(location.origin); return a + '|' + b.style.display; });
  say(ear === '|none', 'R3J-06 only this site can move the Help button', ear); await p.close();

  if (process.env.PAGES !== '0') {
    const all = fs.readdirSync(__dirname + '/../..').filter((f) => /\.html$/.test(f)), slow = [];
    await Promise.all([0, 1, 2, 3].map(async (k) => { for (let i = k; i < all.length; i += 4) { const q = await c.newPage(), errs = []; q.on('pageerror', (e) => errs.push(String(e).slice(0, 160))); await q.goto('https://novaclip.org/' + all[i], { waitUntil: 'load' }).catch(() => {}); await q.waitForTimeout(900); if (errs.filter((e) => !/sandboxed/.test(e)).length) slow.push(all[i] + ': ' + errs[0]); await q.close(); } }));
    say(!slow.length, 'every page still opens without an error', slow.join('\n     '));
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
