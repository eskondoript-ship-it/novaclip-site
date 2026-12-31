/* What a moderator decided, on the Community page and on Socials; pausing somebody and lifting it again. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  const mod = await user('Mod'); r.senv.MODS = (await call('/account/handle', mod)).handle;
  for (const lang of ['en', 'id']) {
    const a = await user('Ana'), b = await user('Budi'), L = (e, i) => lang === 'id' ? i : e;
    const id = (await call('/post', { ...a, text: 'a post that is reported ' + lang })).posts[0].id; await call('/report', { ...b, postId: id, reason: 'mean' });
    /* the moderator pauses the writer and says yes to hiding it */
    const m = await page(mod, lang, 'socials.html#gifts'); await m.till((x) => document.querySelector(`[data-act="suspend"][data-id="${x}"]`), id);
    m.asked.length = 0; await m.press(`[data-act="suspend"][data-id="${id}"]`);
    say(await m.till((x) => document.querySelector(`[data-act="lift"][data-id="${x}"]`), id), lang + ': "Lift the pause" on a row that was dealt with');
    say(m.asked.length === 2 && new RegExp(L('^Hide the message as well', '^Sembunyikan pesannya juga')).test(m.asked[1]), lang + ': asked about the message', m.asked.join(' | '));
    say(!(await call('/feed', b)).posts.some((p) => p.id === id), lang + ': the message is gone too');
    await m.evaluate(() => document.querySelector('#tvSusLift').scrollIntoView({ block: 'center' })); await m.shot('lift-' + lang); say(await m.evaluate(() => document.documentElement.scrollWidth <= 360), lang + ': it fits 360');
    await m.evaluate((h) => { document.querySelector('#tvSusCode').value = h; }, (await call('/account/handle', a)).handle); await m.press('#tvSusLift'); await later(700);
    say(!(await call('/me', a)).suspended, lang + ': lifted with the friend code'); await m.ctx.close();
    for (const [u, name, want] of [[a, 'writer', L('A moderator lifted your pause', 'Moderator mencabut jedamu')], [b, 'reporter', L('Thank you for your report', 'Terima kasih atas laporanmu')]]) for (const [url, box] of [['community.html', '#news'], ['socials.html', '#tvNews']]) {
      const p = await page(u, lang, url); say(await p.till(([s, w]) => document.querySelector(s) && document.querySelector(s).innerText.includes(w), [box, want]), lang + ': the ' + name + ' reads it on ' + url, await p.txt(box));
      await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), box); if (name === 'writer') await p.shot('news-' + url.slice(0, 4) + '-' + lang); say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), lang + ': it fits 360');
      await p.press(box + ' button'); await p.reload(); await later(1500); say(!(await p.txt(box)), lang + ': put away, it stays away', await p.txt(box)); await p.ctx.close();
    }
  }
});
