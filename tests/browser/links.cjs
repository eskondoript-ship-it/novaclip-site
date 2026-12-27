/* WHERE ELSE NOVACLIP IS: the row of links in the footer of the home page and of Socials (nc-links.js).
   An address that is not filled in is not shown; one on the wrong site is not shown; the ones shown open
   in a new tab and tell the other site nothing; and the row fits a 360px phone.
   node tests/browser/links.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig();
  for (const [page, lang] of [['index.html', 'en'], ['socials.html', 'en'], ['socials.html', 'id']]) {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await seed(p, { nc_lang: lang }); await p.goto('https://novaclip.org/' + page);
    await p.waitForFunction(() => window.ncLinks && document.querySelector('[data-nc-links] .nc-find'), null, { timeout: 20000 }).catch(() => {});
    const tag = page + ' (' + lang + '): ';
    const seen = () => p.evaluate(() => [...document.querySelectorAll('[data-nc-links] a')].map((a) => ({ id: a.dataset.ncLink, href: a.href, target: a.target, rel: a.rel, name: a.getAttribute('aria-label'),
      left: Math.round(a.getBoundingClientRect().left), right: Math.round(a.getBoundingClientRect().right), h: Math.round(a.getBoundingClientRect().height) })));
    let got = await seen();
    const rb = got.find((a) => a.id === 'roblox');
    say(!!rb && rb.href === 'https://www.roblox.com/games/137330312527051/NovaClip', tag + 'the Roblox game is linked', JSON.stringify(got));
    say(got.every((a) => a.target === '_blank' && /noopener/.test(a.rel) && /noreferrer/.test(a.rel)), tag + 'every link opens in a new tab and tells the other site nothing', JSON.stringify(got));
    const yt = got.filter((a) => /^youtube/.test(a.id)).map((a) => a.id + '=' + a.href).sort().join(' ');
    say(yt === 'youtube-game=https://www.youtube.com/channel/UCebGko6YQ-Ud6DKZTOcrKjw youtube=https://www.youtube.com/channel/UC_qm_Rr3ABqg9aMnT-n4d8w', tag + 'both YouTube channels are linked, each on its own line', yt);
    say(got.some((a) => a.id === 'discord' && a.href === 'https://discord.gg/jnMJj8jYa'), tag + 'the Discord invite is linked', JSON.stringify(got.map((a) => a.href)));
    /* a Discord channel address only opens for people already in the server, so it is not shown; an invite is (the control, below) */
    await p.evaluate(() => ncLinks.set({ discord: 'https://discord.com/channels/1586762207713173526/1586762209856323630' }));
    say(!(await seen()).some((a) => a.id === 'discord'), tag + 'a Discord channel address, which is not an invite, is not shown');
    await p.evaluate(() => ncLinks.set({ discord: 'https://discord.com/invite/example' }));
    say((await seen()).some((a) => a.id === 'discord'), tag + 'a Discord invite is shown');
    /* an address on the wrong site, a non-https one and a script are all left out; a right one is shown (the control) */
    await p.evaluate(() => ncLinks.set({ youtube: 'https://www.youtube.com/@example', 'youtube-game': 'https://evil.example/@novaclip', x: 'javascript:alert(1)', discord: 'http://discord.gg/abc' }));
    got = await seen(); const ids = got.map((a) => a.id).sort().join(',');
    say(ids === 'roblox,youtube', tag + 'only addresses on the right site, over https, are shown', ids);
    await p.evaluate(() => ncLinks.set({ 'youtube-game': 'https://www.youtube.com/@example2', x: 'https://x.com/example', discord: 'https://discord.gg/example' }));
    got = await seen();
    say(got.length === 5, tag + 'all five show once they have an address', String(got.length));
    say(got.every((a) => a.left >= 0 && a.right <= 360 && a.h >= 40), tag + 'they fit a 360px screen and are big enough to tap', JSON.stringify(got.map((a) => [a.id, a.left, a.right, a.h])));
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    say(over <= 0, tag + 'the page does not scroll sideways', String(over));
    const head = await p.evaluate(() => (document.querySelector('.nc-find-h') || {}).textContent);
    say(head === (lang === 'id' ? 'Temukan NovaClip' : 'Find NovaClip'), tag + 'the heading is in the right language', head);
    say(got.every((a) => a.name && (lang === 'id' ? /tab baru/ : /new tab/).test(a.name)), tag + 'each link says where it goes and that it opens a new tab', JSON.stringify(got.map((a) => a.name)));
    await p.evaluate(() => document.querySelector('[data-nc-links]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
    await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/links-' + page.replace('.html', '') + '-' + lang + '.png' });
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
