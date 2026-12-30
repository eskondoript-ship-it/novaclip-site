/* Socials: two quick taps on Post are one post, and what was typed survives closing the box. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(); let ipn = 0;
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.' + (++ipn) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const u = { ...(await call('/account', {})), name: 'Ana' }; await call('/account/age', { ...u, age: 15 });
  const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage();
  await seed(p, { nc_lang: 'en', nc_key: u.key, nc_code: u.code, nc_name: 'Ana' });
  await p.goto('https://novaclip.org/socials.html'); await p.waitForSelector('#tvEmptyPost, #tvHeroPost');
  /* the box puts the cursor in the title a moment after it opens */
  const open = async () => { await p.evaluate(() => (document.getElementById('tvEmptyPost') || document.getElementById('tvHeroPost')).click()); await p.waitForFunction(() => document.activeElement.id === 'tvPostTitle'); };
  await open(); await p.fill('#tvPostText', 'a long story I typed'); await p.evaluate(() => { document.getElementById('tvCreateModal').hidden = true; }); await open();
  say(await p.inputValue('#tvPostText') === 'a long story I typed', 'what was typed is still there after closing the box');
  c.log.length = 0;
  await p.evaluate(() => { const b = document.getElementById('tvPostGo'); b.click(); b.click(); });
  await p.waitForFunction(() => document.getElementById('tvCreateModal').hidden); await p.waitForTimeout(400);
  say(c.log.filter((x) => /\/post$/.test(x.u) && x.m === 'POST').length === 1, 'two taps send one post', JSON.stringify(c.log.map((x) => x.u)));
  await open(); say(await p.inputValue('#tvPostText') === '', 'and the box is empty after it was posted');
  say(!(await p.isDisabled('#tvPostGo')), 'control: the button works again');
  await r.b.close(); process.exit(fails ? 1 : 0);
})();
