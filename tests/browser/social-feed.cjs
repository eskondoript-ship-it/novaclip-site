/* Socials: the feed, one page, many checks. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  const ana = await user('Ana'), ana2 = await user('Ana'), budi = await user('Budi');
  const post = async (u, text, o) => (await call('/post', { ...u, text, ...o })).posts.find((x) => x.mine && x.text === text).id;
  /* SRV-27 */
  { const own = await post(ana, 'my own words from today'), other = await post(ana2, 'the other Ana writes this'), gone = await post(ana, 'this one goes on my phone');
    const p = await page(ana, 'en', 'socials.html'); await p.waitForSelector('[data-p]');
    const has = (id, sel) => p.evaluate(([i, s]) => !!document.querySelector("[data-p='" + i + "'] " + s), [id, sel]);
    say(/YOU/.test(await p.txt("[data-p='" + own + "'] .nm")) && !/YOU/.test(await p.txt("[data-p='" + other + "'] .nm")), 'YOU is on my post, not on one of somebody with my name');
    say(await has(own, '[data-pdel]') && !(await has(own, '[data-flag]')), 'my own post has Delete and no Report');
    say(!(await has(other, '[data-pdel]')) && await has(other, '[data-flag]'), "control: somebody else's has Report and no Delete");
    if (await has(own, '[data-pdel]')) {
      p.answer = false; await p.press("[data-pdel='" + own + "']"); await later(300); say(await has(own, 'p') && p.asked.length === 1, 'it asks first, and No keeps it');
      p.answer = 'x'; await p.press("[data-pdel='" + own + "']"); say(await p.till((i) => !document.querySelector("[data-p='" + i + "']"), own), 'Yes takes it off the page');
      say(!JSON.parse(r.DB.map.get('feed:main')).some((x) => x.id === own), 'and off the server');
      await call('/post/delete', { ...ana, id: gone }); await p.press("[data-pdel='" + gone + "']"); say(await p.till((i) => !document.querySelector("[data-p='" + i + "']"), gone), 'one deleted on another device goes too');
    }
    await p.ctx.close(); }
  /* SRV-25 GROUP-10 GROUP-11: a page kept open, in Indonesian */
  { const mine = await post(ana, 'gimana cara bikin transisi zoom'); await call('/post/reply', { ...ana, id: mine, text: 'aku pakai hp ya' });
    const p = await page(ana, 'id', 'socials.html'); await p.waitForSelector('[data-p]'); const pip = () => p.evaluate(() => !document.getElementById('tvPip').hidden);
    say(!(await pip()), 'the bell: my own reply is not news'); await p.press('#tvBell'); await later(300); say(/Belum ada/.test(await p.txt('#tvNotifs')), 'nothing yet, in Indonesian', await p.txt('#tvNotifs')); await p.press('#tvBell');
    await call('/post/reply', { ...budi, name: 'Rain', id: mine, text: 'pakai keyframe di awal' }); await p.reload(); await p.waitForSelector('[data-p]'); await later(300);
    say(await pip(), 'somebody replied: the dot is there'); await p.press('#tvBell'); await later(300); say(/Rain/.test(await p.txt('#tvNotifs')) && /keyframe/.test(await p.txt('#tvNotifs')) && !/aku pakai hp/.test(await p.txt('#tvNotifs')), 'and the line says who and what', await p.txt('#tvNotifs')); await p.shot('bell'); say(await p.evaluate(() => { const b = document.getElementById('tvNotifs').getBoundingClientRect(); return b.left >= 0 && b.right <= 360; }), 'the list under the bell is on the screen');
    if (await p.evaluate(() => !!document.querySelector('#tvNotifs [data-news]'))) { await p.press('#tvNotifs [data-news]'); say(await p.till((i) => !!document.querySelector("[data-p='" + i + "'] .tv-thread"), mine) && await p.evaluate(() => document.getElementById('tvNotifs').hidden), 'pressing it opens the thread'); }
    await p.reload(); await p.waitForSelector('[data-p]'); await later(300); say(!(await pip()), 'looked at: no dot after a reload');
    /* GROUP-10 */
    const typed = () => p.evaluate(() => ['tvPostTitle', 'tvPostText', 'tvPostTags'].map((i) => document.getElementById(i).value).join('|'));
    const type = () => p.evaluate(() => { for (const [i, v] of [['tvPostTitle', 'Judul'], ['tvPostText', 'cerita panjang'], ['tvPostTags', 'hujan']]) { const e = document.getElementById(i); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } });
    await p.press('#tvCreate'); await type(); await p.evaluate(() => { const m = document.getElementById('tvCreateModal'); m.dispatchEvent(new MouseEvent('click', { bubbles: true })); }); say(await p.evaluate(() => document.getElementById('tvCreateModal').hidden), 'a tap beside the form closes it');
    await p.press('#tvCreate'); say(await typed() === 'Judul|cerita panjang|hujan', 'and the words are still there', await typed()); await p.keyboard.press('Escape');
    await p.reload(); await p.waitForSelector('[data-p]'); await p.press('#tvCreate'); say(await typed() === 'Judul|cerita panjang|hujan', 'also after the page was loaded again', await typed());
    await p.press('#tvPostGo'); await p.till(() => document.getElementById('tvCreateModal').hidden); await p.reload(); await p.waitForSelector('[data-p]'); await p.press('#tvCreate'); say(await typed() === '||', 'control: posted, and the form is empty', await typed()); await p.keyboard.press('Escape');
    /* GROUP-11 */
    await p.press("#tvlink-clubs"); p.answer = 'Klub Rain'; await p.press('#tvNewClub'); await p.till(() => /Klub Rain/i.test(document.getElementById('tvMain').innerText)); const g = JSON.parse(r.DB.map.get('mygrp:' + ana.code.replace(/^NOVA|-/g, '')))[0];
    say((await p.txt('#tvMain')).toLowerCase().includes(g), 'a club started here shows its code', await p.txt('#tvMain')); say((await p.evaluate(() => document.getElementById('tvToasts').textContent)).includes(g), 'and the message says it', await p.txt('#tvToasts')); await p.shot('clubs');
    const other = await call('/groups/create', { ...budi, groupName: 'Klub Lain' }); p.answer = other.id;
    if (await p.evaluate(() => !!document.getElementById('tvJoinClub'))) { await p.press('#tvJoinClub'); say(await p.till(() => /Klub Lain/i.test(document.getElementById('tvMain').innerText)), 'and a code from somebody else can be typed here'); } else say(false, 'there is a place to type a code');
    await p.ctx.close(); }
});
