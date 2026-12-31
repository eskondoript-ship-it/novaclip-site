/* The Teach side of the Academy on a 360px phone, against the real server code. LEARN-06, 07, 08. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more || '').slice(0, 300)); };
(async () => {
  const r = await rig(); let ipn = 0;
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.' + (++ipn) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const user = async (name) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: 15 }); return u; };
  const budi = await user('Budi'), ana = await user('Ana'), bare = (c) => c.replace(/^NOVA|-/g, ''), put = (k, v) => r.senv.DB.put(k, JSON.stringify(v));
  await put('teach:' + bare(budi.code), { ok: true, by: 'pin', age: 15, at: 1 }); await put('certof:' + budi.key, { serial: 'X', tier: 'basic', iso: '2026-01-01', name: 'Budi' });
  const text = 'Step 1: mark the beats.\nStep 2: cut at each mark and listen again, then move every clip to the nearest one.';
  const id = (await call('/academy/publish', { ...budi, title: 'The window lesson', blurb: 'Make cuts land', desc: 'Mark beats.', cat: 'sound', level: 'advanced', price: 0, coins: 5, content: text })).id;
  const row = async () => JSON.parse(await r.senv.DB.get('lst:' + id));
  const st = await row(); st.sum = 9; st.n = 2; await put('lst:' + id, st);
  const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = []; p.setDefaultTimeout(5000);
  let answer = false; const asked = []; p.on('dialog', (d) => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); }); p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await seed(p, { nc_lang: process.env.L || 'en', nc_key: budi.key, nc_code: budi.code, nc_name: 'Budi' });
  await p.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  const teach = async () => { await p.goto('https://novaclip.org/academy.html'); await p.click('#tab-teach'); await p.waitForSelector('#mine .mine'); await p.evaluate(() => document.getElementById('minecard').scrollIntoView()); await p.waitForTimeout(process.env.SHOT ? 1500 : 200); };
  const tryit = async (what, f) => { try { await f(); } catch (e) { say(false, what, e.message); } };
  await teach();
  if (process.env.SHOT) await p.locator('#minecard').screenshot({ path: process.env.SHOT + '-mine.png' });

  await tryit('LEARN-06 take down', async () => {
    await p.click('#mine [data-off]'); await p.waitForTimeout(500);
    say(asked.length === 1 && (process.env.L !== 'id' || /Turunkan/.test(asked[0])) && !(await row()).hidden, 'LEARN-06 it asks first, and No leaves the lesson up', asked.join());
    answer = true; if (await p.locator('#mine [data-off]').count()) await p.click('#mine [data-off]'); await p.waitForTimeout(500); say((await row()).hidden === true, 'control: Yes takes it down');
  });
  await tryit('LEARN-06 the teacher can still open a lesson that is down', async () => { await p.click('#mine [data-see]'); await p.waitForFunction(() => /nearest one/.test(document.getElementById('r-body').textContent)); say(true, 'LEARN-06 the teacher can still open a lesson that is down'); });
  await tryit('LEARN-06 put it back', async () => { await p.waitForTimeout(3000); await p.click('#mine [data-back]'); await p.waitForSelector('#mine [data-off]'); const x = await row(); say(!x.hidden && x.content === text && x.sum === 9 && x.n === 2 && x.coins === 5 && x.level === 'advanced' && x.cat === 'sound', 'LEARN-06 Put it back: same lesson, same stars', JSON.stringify(x)); });
  await tryit('LEARN-06 change', async () => {
    await p.fill('#t-title', 'A new one I am writing'); await p.waitForTimeout(4100);
    await p.click('#mine [data-edit]'); await p.waitForFunction(() => /nearest one/.test(document.getElementById('t-body').value));
    say(await p.inputValue('#t-cat') === 'sound' && await p.inputValue('#t-coins') === '5' && await p.inputValue('#t-title') === 'The window lesson', 'LEARN-06 Change fills the form');
    if (process.env.SHOT) await p.locator('#makecard').screenshot({ path: process.env.SHOT + '-change.png' });
    await p.fill('#t-title', 'The window lesson, corrected'); await p.click('#publish'); await p.waitForFunction(() => /corrected/.test(document.getElementById('mine').textContent));
    const x = await row(), n = JSON.parse(await r.senv.DB.get('mine:' + bare(budi.code))).length;
    say(x.title === 'The window lesson, corrected' && x.sum === 9 && x.n === 2 && n === 1, 'LEARN-06 the same lesson was changed, its stars are there, and no second one was made', JSON.stringify([x, n]));
    say(await p.inputValue('#t-title') === 'A new one I am writing', 'LEARN-06 what was being written before is back in the form', await p.inputValue('#t-title'));
    await p.fill('#t-title', ''); });
  await tryit('LEARN-06 moderator', async () => { const x = await row(); await put('lst:' + id, { ...x, hidden: true, pulled: true }); await teach();
    say(await p.locator('#mine [data-back]').count() === 0 && await p.locator('#mine [data-edit]').count() === 0 && await p.locator('#mine [data-see]').count() === 1, 'LEARN-06 one a moderator took down can be read, not changed or put back');
    say(!!(await call('/academy/publish', { ...budi, id, title: 'The window lesson', content: text })).error, 'and the server says no as well'); await put('lst:' + id, x); });

  say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'fits 360 pixels'); say(!errs.length, 'no errors on the page', errs.join());
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
