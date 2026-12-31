/* The moderators' list says what a report is about: a reply and what it answered, and a group. */
require('./social-help.cjs').run(async ({ r, call, user, page, say }) => {
  const mod = await user('Mod'); r.senv.MODS = (await call('/account/handle', mod)).handle;
  for (const lang of ['en', 'id']) {
    const p = await page(mod, lang, 'offline.html');
    /* the rows as the server sends them, new and old */
    const row = (n, o) => ({ postId: 'abcdefghi' + n, room: 'main', reason: 'Unkind', text: 'text ' + n, name: 'Budi', count: 1, at: Date.now(), state: 'open', ...o });
    await p.route('**/mod/queue', (x) => x.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, log: [], hidden: [], queue: [
      row('a', { re: 'bcdefghijk', reText: 'my <b>first</b> video' }), row('b', { re: 'bcdefghijk', room: 'g-abcdefgh' }), row('c', { room: 'g-abcdefgh' }), row('d', {}), row('e', { room: undefined })] }) }));
    await p.goto('https://novaclip.org/socials.html#gifts'); await p.waitForSelector('.tv-modrow');
    const t = await p.evaluate(() => [...document.querySelectorAll('.tv-modrow')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    const re = lang === 'id' ? /balasan untuk/i : /reply to/i, bare = lang === 'id' ? /ini balasan/i : /this is a reply/i, grp = lang === 'id' ? /di dalam grup/i : /in a group/i;
    say(re.test(t[0]) && /my <b>first<\/b> video/.test(t[0]) && !grp.test(t[0]), lang + ': a reply, with the words it answered', t[0]);
    say(bare.test(t[1]) && grp.test(t[1]), lang + ': a reply in a group, when the server does not say what it answered', t[1]);
    say(grp.test(t[2]) && !re.test(t[2]) && !bare.test(t[2]), lang + ': a post in a group', t[2]);
    say(![t[3], t[4]].some((x) => re.test(x) || bare.test(x) || grp.test(x)), lang + ': control: a post on the wall is as it was', t[3] + t[4]);
    say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), lang + ': it fits 360');
    say(await p.evaluate(() => [...document.querySelectorAll('.tv-modrow')].every((x) => { const b = x.getBoundingClientRect(), l = x.querySelector('.l').getBoundingClientRect(); return l.width > 200 && [...x.querySelectorAll('button')].every((y) => y.getBoundingClientRect().right <= b.right); })), lang + ': on a phone the words have room and the buttons are inside the row');
    await p.evaluate(() => document.querySelector('.tv-modrow').scrollIntoView()); await p.shot('mod-' + lang);
    /* and a moderator can close the group itself */
    const calls = []; await p.route('**/groups/delete', (x) => { calls.push(JSON.parse(x.request().postData())); x.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }); });
    const n = await p.evaluate(() => document.querySelectorAll('[data-shut]').length); say(n === 2, lang + ': rows from a group have a button to close it', n);
    if (n) { p.answer = false; await p.press('[data-shut]'); say(!calls.length && p.asked.length === 1, lang + ': it asks first'); p.answer = 'Grooming'; await p.press('[data-shut]'); await p.till(() => /./.test(document.getElementById('tvToasts').innerText));
      say(calls.length === 1 && calls[0].group === 'abcdefgh' && calls[0].reason === 'Grooming', lang + ': the group and the reason are sent', JSON.stringify(calls)); }
    await p.ctx.close();
  }
});
