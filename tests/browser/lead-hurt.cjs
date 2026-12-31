/* The card for somebody who writes that they are being hurt: in a phone's width, in
   English and Indonesian; the box is emptied; and the moderator's row. SHOTS=dir keeps pictures. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(); let ipn = 0; const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.' + (++ipn) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const user = async (name) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: 15 }); return u; };
  const mod = await user('Mod'); r.senv.MODS = (await call('/account/handle', mod)).handle;
  const page = async (u, lang, url, size) => { const c = await r.newCtx({ viewport: size || { width: 360, height: 640 } }), p = await c.newPage();
    await seed(p, { nc_lang: lang, nc_key: u.key, nc_code: u.code, nc_name: u.name }); await p.goto('https://novaclip.org/' + url); return p; };
  const card = (p) => p.evaluate(() => { const b = document.querySelector('#nccare > div').getBoundingClientRect(), q = document.getElementById('nccare');
    return { h: q.querySelector('h2').textContent, t: q.querySelector('p').textContent, a: [...q.querySelectorAll('a')].map((x) => x.getAttribute('href')), on: document.activeElement.getAttribute('href'),
      shut: q.querySelector('button').getBoundingClientRect().bottom <= b.bottom, fits: b.top >= 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, wide: document.querySelector('#nccare > div').scrollWidth <= document.querySelector('#nccare > div').clientWidth }; });
  const ana = await user('Ana');
  let p = await page(ana, 'en', 'socials.html'); await p.waitForSelector('#tvEmptyPost, #tvHeroPost');
  await p.evaluate(() => (document.getElementById('tvEmptyPost') || document.getElementById('tvHeroPost')).click()); await p.fill('#tvPostText', 'my dad hits me every night');
  await p.evaluate(() => document.getElementById('tvPostGo').click()); await p.waitForSelector('#nccare');
  let k = await card(p); await shot(p, 'hurt-en');
  const gap = await p.evaluate(() => [...document.querySelectorAll('#nccare a')].map((x) => { const r = document.createRange(); r.selectNodeContents(x); const t = r.getBoundingClientRect(), b = x.getBoundingClientRect(); return Math.round(Math.min(t.left - b.left, b.right - t.right)); }));
  say(Math.min(...gap) >= 8, 'the words stay clear of the edge of every button', gap);
  say(k.h === 'You deserve to be safe' && /not your fault/.test(k.t) && k.a[0] === 'tel:129' && k.a[1] === 'tel:116111', 'Socials: the card, with numbers that ring', JSON.stringify(k));
  say(k.fits && k.shut && k.wide && k.on === 'tel:129', 'it fits a small phone and the keyboard starts on it', JSON.stringify(k));
  const round = []; for (let i = 0; i < 4; i++) { await p.keyboard.press('Tab'); round.push(await p.evaluate(() => !!document.activeElement.closest('#nccare'))); }
  say(round.every(Boolean), 'Tab stays inside'); await p.keyboard.press('Escape');
  say(!(await p.$('#nccare')) && await p.inputValue('#tvPostText') === '', 'closed, and the words are not left in the box');
  const budi = await user('Budi'); p = await page(budi, 'id', 'community.html'); await p.waitForFunction(() => !document.getElementById('postBtn').disabled);
  await p.fill('#say', 'ayahku memukulku tiap malam'); await p.evaluate(() => document.getElementById('postBtn').click()); await p.waitForSelector('#nccare');
  k = await card(p); await shot(p, 'hurt-id');
  say(/aman/.test(k.h) && /bukan salahmu/.test(k.t) && k.a[0] === 'tel:129' && k.fits && k.shut && k.wide, 'Community, Indonesian', JSON.stringify(k));
  say(await p.inputValue('#say') === '', 'the box is empty there too');
  await p.evaluate(() => { document.getElementById('nccare').remove(); ncCareShow('en', 'words'); });
  k = await card(p); say(/alone/.test(k.h) && k.a.join() === 'https://findahelpline.com', 'control: the other card is as it was', JSON.stringify(k));
  p = await page(mod, 'id', 'socials.html', { width: 360, height: 900 }); await p.waitForTimeout(800);
  await p.waitForSelector('[data-m=gifts]', { state: 'attached' }); await p.evaluate(() => document.querySelector('[data-m=gifts]').click());
  await p.waitForSelector('.tv-modrow', { timeout: 8000 }); const rows = await p.evaluate(() => [...document.querySelectorAll('.tv-modrow')].map((x) => x.innerText)); await p.evaluate(() => document.querySelector('.tv-modrow').scrollIntoView()); await shot(p, 'hurt-mod');
  say(rows.length === 2 && rows.every((t) => /Seseorang mungkin dalam bahaya/.test(t) && /Sudah saya tangani/i.test(t) && !/Post it|Pause the author/i.test(t)), 'the rows say what they are and offer one button', JSON.stringify(rows));
  await r.b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
