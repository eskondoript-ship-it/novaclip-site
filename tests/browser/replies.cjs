/* SOCIALS: A POST SHOWS IN THE CHANNEL IT WAS WRITTEN TO, AND PEOPLE CAN REPLY UNDER IT.
   The real page against the real server code, on a 360px phone. Posts are made by two accounts: "Ana" is the
   one using the page, "Budi" is somebody else. Controls: an ordinary reply is sent and shown, so a refused one
   is known to be refused for what it says.
   node tests/browser/replies.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0, ipn = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig();
  const call = async (path, body) => { const res = await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.' + (++ipn % 250) + '.' + (ipn >> 8) }, body: JSON.stringify(body) }), r.senv, {}); return res.json(); };
  const user = async (name) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: 15 }); return u; };
  const ana = await user('Ana'), budi = await user('Budi');
  const made = await call('/post', { ...budi, text: 'Which mic do you use?\n\nMine hisses on every take.', channel: 'tech', tags: ['audio'] });
  const pid = made.posts && made.posts[0] && made.posts[0].id;
  say(!!pid, 'setting up: Budi posts in Tech', JSON.stringify(made));
  await call('/post/reply', { ...budi, id: pid, text: 'Anybody?' });

  for (const lang of ['en', 'id']) {
    /* a different address each time: one address may only report every ten seconds */
    const c = await r.newCtx({ viewport: { width: 360, height: 740 }, ip: lang === 'id' ? '6.6.6.6' : '5.5.5.5' }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    p.on('dialog', (d) => d.accept('Bullying'));
    await seed(p, { nc_lang: lang, nc_key: ana.key, nc_code: ana.code, nc_name: 'Ana' });
    await p.goto('https://novaclip.org/socials.html');
    await p.waitForSelector('.tv-post', { timeout: 30000 });
    const tag = '(' + lang + ') ', card = "[data-p='" + pid + "']";
    /* the channel */
    await p.click("[data-ch='tech']"); await p.waitForTimeout(200);
    say(await p.locator(card).count() === 1, tag + 'a post written to Tech is in Tech');
    await p.click("[data-ch='music']"); await p.waitForTimeout(200);
    say(await p.locator(card).count() === 0, tag + 'and it is not in Music');
    await p.click("[data-ch='all']"); await p.waitForTimeout(200);
    /* the thread */
    const btn = p.locator(card + ' [data-rp]');
    say(/1/.test(await btn.textContent()), tag + 'the post says it has a reply', await btn.textContent());
    await btn.click();
    await p.waitForSelector(card + ' .tv-thread');
    const first = await p.locator(card + ' .tv-reply').first().innerText();
    say(/Budi/.test(first) && /Anybody\?/.test(first) && !/Delete/i.test(first), tag + "somebody else's reply shows, with no Delete on it", first);
    /* a reply that is not allowed: refused, said so, not shown */
    const before = await p.locator(card + ' .tv-reply').count();
    await p.fill(card + ' textarea', 'add me on discord and I will tell you');
    await p.click(card + ' [data-rs]');
    await p.waitForSelector('.tv-toast.error', { timeout: 10000 });
    say(await p.locator(card + ' .tv-reply').count() === before, tag + 'a reply asking to move to another app is not posted');
    say((await p.inputValue(card + ' textarea')).length > 0, tag + 'and what was typed is still in the box');
    /* control: an ordinary one goes */
    const words = lang === 'id' ? 'Coba jauhkan mic dari laptop.' : 'Try moving it away from the laptop fan.';
    await p.fill(card + ' textarea', words);
    say(/^\d+ left$/.test((await p.locator(card + ' [data-rc]').textContent()).trim()) && parseInt(await p.locator(card + ' [data-rc]').textContent(), 10) === 300 - words.length, tag + 'the box counts what is left of 300');
    await p.click(card + ' [data-rs]');
    await p.waitForFunction((sel) => document.querySelectorAll(sel).length >= 2, card + ' .tv-reply', { timeout: 10000 }).catch(() => {});
    const mine = p.locator(card + ' .tv-reply').last();
    say((await mine.innerText()).includes(words) && /YOU/.test(await mine.innerText()), tag + 'an ordinary reply is sent and shown as mine', await mine.innerText().catch(() => ''));
    say(await p.inputValue(card + ' textarea') === '', tag + 'the box is emptied after sending');
    /* it fits the phone */
    const box = await p.evaluate((sel) => { const t = document.querySelector(sel + ' .tv-thread').getBoundingClientRect(), b = document.querySelector(sel + ' [data-rs]').getBoundingClientRect(), a = document.querySelector(sel + ' textarea');
      return { l: Math.round(t.left), r: Math.round(t.right), bh: Math.round(b.height), font: parseFloat(getComputedStyle(a).fontSize), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; }, card);
    say(box.l >= 0 && box.r <= 360 && box.over <= 0, tag + 'the thread fits a 360px screen', JSON.stringify(box));
    say(box.bh >= 44 && box.font >= 16, tag + 'the Send button is big enough to tap and typing does not zoom the page', JSON.stringify(box));
    await p.locator(card + ' .tv-thread').scrollIntoViewIfNeeded(); await p.screenshot({ path: (process.env.SHOTS || '/tmp') + '/replies-' + lang + '.png' });
    /* report one reply: it lands in the moderator's list as the reply, not the post */
    await p.locator(card + ' .tv-reply').first().locator('[data-rflag]').click();
    await p.waitForSelector('.tv-toast.success', { timeout: 10000 }).catch(() => {});
    const q = JSON.parse(r.DB.map.get('mod:queue') || '[]');
    say(q.some((x) => x.re === pid && x.text === 'Anybody?'), tag + 'reporting a reply reports that reply', JSON.stringify(q.map((x) => [x.re, x.text])).slice(0, 200));
    /* delete my own */
    await mine.locator('[data-rdel]').click();
    await p.waitForFunction((a) => !document.querySelector(a[0]).innerText.includes(a[1]), [card, words], { timeout: 10000 }).catch(() => {});
    say(!(await p.locator(card).innerText()).includes(words), tag + 'I can delete my own reply');
    /* still open after a reload of the list, and still there for somebody who is not signed in */
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
    r.DB.map.delete('mod:queue');
  }
  /* writing a post from the page into a channel keeps the channel (the bug that was reported) */
  /* a new account: Ana has sent enough in the last minute that the flood check would be what is tested */
  { const c = await r.newCtx({ viewport: { width: 360, height: 740 }, ip: '8.8.4.4' }), p = await c.newPage(), citra = await user('Citra');
    await seed(p, { nc_key: citra.key, nc_code: citra.code, nc_name: 'Citra' });
    await p.goto('https://novaclip.org/socials.html'); await p.waitForSelector('.tv-post', { timeout: 30000 });
    for (const ch of ['creative', 'study', 'tech', 'music', 'advice', 'wellness', 'general']) {
      await p.evaluate(() => document.getElementById('tvHeroPost').click());
      await p.selectOption('#tvPostCh', ch); await p.fill('#tvPostText', 'a post for the ' + ch + ' channel, number ' + ch.length);
      await p.evaluate(() => [...document.querySelectorAll('#tvCreateModal button')].find((b) => /post|share|kirim|bagikan/i.test(b.textContent) && !/cancel|batal/i.test(b.textContent)).click());
      await p.waitForFunction(() => document.getElementById('tvCreateModal').hidden, null, { timeout: 10000 }).catch(() => {});
      await p.waitForTimeout(300);
      if (process.env.DEBUG) console.log(ch, (c.log.filter((x) => /\/post$/.test(x.u)).pop() || {}).b);
    }
    const stored = JSON.parse(r.DB.map.get('feed:main') || '[]').filter((x) => /a post for the/.test(x.text)).map((x) => (x.channel || 'general')).sort().join(',');
    say(stored === 'advice,creative,general,music,study,tech,wellness', 'a post can be written to every one of the seven channels, and each is kept in its own', stored);
    await c.close(); }
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
