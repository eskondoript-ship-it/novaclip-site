/* PHONE-25: long texts survive a tab that a phone drops, and are shown to nobody else.
   node tests/browser/site-drafts.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); await seed(p); p.setDefaultTimeout(15000);
  const go = async (f) => { await p.goto('https://novaclip.org/' + f); await p.waitForFunction(() => window.ncDraftDone || window.ncReveal || document.readyState === 'complete'); await p.waitForTimeout(400); };
  const type = (id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]), read = (id) => p.evaluate((id) => document.getElementById(id).value, id);
  const pages = { 'publish.html': ['title', 'desc', 'about'], 'academy.html': ['t-title', 't-desc', 't-body'], 'community.html': ['say'], 'report.html': ['detail'], 'ai.html': ['askbox', 'trans'], 'coder.html': ['ask'] };
  const me = (tag) => p.evaluate((t) => localStorage.setItem('nc_data_of', t), tag);
  await go('report.html'); await me('AAA');
  for (const f in pages) { await go(f); for (const id of pages[f]) await type(id, 'my long text ' + id); if (f === 'publish.html') await p.evaluate(() => { const e = document.getElementById('tagin'); e.value = 'cats'; e.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); }); await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(900);
    const got = []; for (const id of pages[f]) got.push(await read(id)); say(got.every((v, i) => v === 'my long text ' + pages[f][i]), 'kept on ' + f, got); if (f === 'publish.html') say(/cats/.test(await p.textContent('#tagbox')) && /^\d+ \/ 5000/.test(await p.textContent('#cDesc')) && await p.textContent('#cDesc') !== '0 / 5000', 'the tags and the counters too', await p.textContent('#cDesc')); }
  /* emptied by hand, and sent */
  await go('coder.html'); await type('ask', ''); await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(700); say(await read('ask') === '', 'emptied stays empty', await read('ask'));
  await go('report.html'); await p.evaluate(() => { document.getElementById('detail').value = ''; ncDraftDone('report'); }); await p.reload(); await p.waitForTimeout(700); say(await read('detail') === '', 'sent: gone', await read('detail'));
  /* a new tab on the same device: only the long ones, only for this account */
  const q = async (tag, f, id) => { const n = await c.newPage(); await n.goto('https://novaclip.org/' + f); await n.waitForTimeout(900); const v = await n.evaluate((i) => document.getElementById(i).value, id); await n.close(); return v; };
  await p.goto('about:blank'); say(await q('AAA', 'academy.html', 't-body') === 'my long text t-body', 'a lesson is there in a new tab'); say(await q('AAA', 'community.html', 'say') === '', 'a post is not');
  /* somebody else on the same computer, in the same tab */
  await go('community.html'); say(await read('say') === 'my long text say', 'control: still there for the owner', await read('say')); await p.evaluate(() => { document.getElementById('say').value = 'secret'; ncSwitchTo(''); }); await p.waitForTimeout(200);
  for (const [f, id] of [['community.html', 'say'], ['academy.html', 't-body'], ['publish.html', 'desc'], ['ai.html', 'askbox']]) { await go(f); say(await read(id) === '', 'after signing out nothing is shown on ' + f, await read(id)); }
  await me('BBB'); await go('academy.html'); say(await read('t-body') === '', 'the next account sees nothing', await read('t-body'));
  say(await p.evaluate(() => { document.querySelectorAll('input[type=password]').length; return ![...document.querySelectorAll('[data-keep]')].some((e) => e.type === 'password'); }), 'no password is kept');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
