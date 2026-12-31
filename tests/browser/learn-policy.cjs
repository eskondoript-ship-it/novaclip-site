/* The privacy page and the terms follow the language, without a reload. NEW-08.   node tests/browser/learn-policy.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => { const r = await rig();
  const see = (p) => p.evaluate(() => ({ at: location.pathname + location.search, h: (document.querySelector('.wrap h1') || {}).textContent, short: (document.querySelector('#ncshort') || {}).lang || '' }));
  const open = async (locale, from, l) => { const c = await r.newCtx({ viewport: { width: 360, height: 740 }, locale }), p = await c.newPage(); if (l) await seed(p, { nc_lang: l }); await p.goto('https://novaclip.org/' + from); await p.waitForFunction(() => window.setLang || window.applyLang); await p.waitForTimeout(900); return p; };
  const pick = async (p, l) => { await p.evaluate((x) => { localStorage.removeItem('nc_lang_auto'); (window.setLang || applyLang)(x); localStorage.setItem('nc_lang', x); applyLang(x); }, l).catch(() => {}); await p.waitForTimeout(1300); return see(p); };
  let p = await open('pt-BR', 'privacy.html'), s = await see(p); say(s.at === '/privacy-pt.html', 'control: a first visit from a Portuguese browser', s);
  for (const [l, to] of [['fr', '/privacy.html'], ['id', '/privacy-id.html'], ['en', '/privacy.html'], ['pt', '/privacy-pt.html']]) { s = await pick(p, l); say(s.at === to, 'privacy: choosing ' + l + ' shows ' + to, s); }
  p = await open('en-US', 'privacy.html?en=1', 'pt'); s = await see(p); say(s.at === '/privacy.html?en=1' && !s.short, '"read the English" is English all through', s); s = await pick(p, 'id'); say(s.at === '/privacy-id.html', 'and a choice made there counts', s);
  p = await open('en-US', 'terms.html', 'en'); s = await pick(p, 'id'); say(s.at === '/terms-id.html', 'terms: choosing Indonesian', s); s = await pick(p, 'pt'); say(s.at === '/terms.html' && s.short === 'pt', 'terms: Portuguese has the short version', s);
  p = await open('en-US', 'privacy-pt.html'); s = await see(p); say(s.at === '/privacy-pt.html', 'control: a link to the Portuguese page is not taken away from somebody who never chose', s);
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
