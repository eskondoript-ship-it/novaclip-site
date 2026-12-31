/* Blocking on the Community page: from a request, from a post, and undone. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  for (const lang of ['en', 'id']) {
    const a = await user('Ana'), b = await user('Budi Santoso Wijaya'), c = await user('Citra'), ha = (await call('/account/handle', a)).handle, L = (e, i) => lang === 'id' ? i : e;
    await call('/friends/add', { ...b, friend: ha });
    await call('/post', { ...b, text: 'hello from Budi, this is a longer message to see how it wraps' }); await call('/post', { ...c, text: 'hello from Citra' });
    const p = await page(a, lang, 'community.html');
    await p.till(() => document.querySelector('#reqs [data-bl]') && document.querySelectorAll('.post').length > 1);
    await p.till(() => document.body.classList.contains('can-block')); await later(400);
    await p.shot('block-feed-' + lang);
    await p.press('.tab[data-p="friends"]'); await later(300);
    say((await p.txt('#reqs')).includes(L('Block', 'Blokir')), lang + ': Block on a request', await p.txt('#reqs'));
    await p.evaluate(() => document.querySelector('#reqs').scrollIntoView()); await p.shot('block-req-' + lang);
    p.answer = false; await p.press('#reqs [data-bl]'); await later(300); say(/Budi/.test(await p.txt('#reqs')), lang + ': control: "no" to the question blocks nobody');
    p.answer = 'x'; await p.press('#reqs [data-bl]');
    say(await p.till(() => /Budi/.test(document.querySelector('#blocked').innerText)), lang + ': on the blocked list', await p.txt('#blocked'));
    say(new RegExp(L('^Block Budi', '^Blokir Budi')).test(p.asked.pop()), lang + ': asked in this language'); say(!/Budi/.test(await p.txt('#reqs')), lang + ': the request is gone');
    say(await p.till(() => !/Budi/.test(document.querySelector('#posts').textContent) && /Citra/.test(document.querySelector('#posts').textContent)), lang + ': and the posts, not those of others');
    await later(300); say(new RegExp(L('Unblock', 'Buka blokir')).test(await p.txt('#blocked')), lang + ': words', await p.txt('#blocked'));
    await p.evaluate(() => document.querySelector('#blocked').scrollIntoView({ block: 'center' })); await p.shot('block-list-' + lang);
    say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), lang + ': it fits 360');
    await p.press('#blocked [data-un]'); say(await p.till(() => /Budi/.test(document.querySelector('#posts').textContent)), lang + ': undone, the posts are back');
    await p.press('.tab[data-p="feed"]'); await p.evaluate(() => [...document.querySelectorAll('.post')].find((x) => /Citra/.test(x.textContent)).querySelector('[data-block]').click());
    say(await p.till(() => !/Citra/.test(document.querySelector('#posts').textContent)), lang + ': blocked from a post');
    await call('/friends/block', { ...a, friend: '' }); await p.ctx.close();
    for (const x of [b, c]) await call('/account/delete', { ...x, sure: true, confirm: true });
  }
  /* a server from before: no button that does nothing */
  const d = await user('Dewi'), e = await user('Eka'); await call('/friends/add', { ...e, friend: (await call('/account/handle', d)).handle });
  const p = await page(d, 'en', 'offline.html'); await p.route('**/friends/block*', (x) => x.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '{"error":"not found"}' }));
  await p.goto('https://novaclip.org/community.html'); await p.till(() => document.querySelector('#reqs .fr')); await p.press('.tab[data-p="friends"]'); await later(400);
  say(!/Block/.test(await p.txt('#pFriends')) && /Ignore/.test(await p.txt('#reqs')), 'an older server: no Block button, the rest is there', await p.txt('#pFriends'));
});
