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
});
