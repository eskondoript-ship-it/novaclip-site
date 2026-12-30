/* WHAT IS TYPED IN STUDIO STAYS (R5-22). Every box: typed, another row opened, back again, and after a reload.
   Clear empties it. A title sent from Ideas still arrives in Scripts, and an AI script that comes back while
   another row is open is waiting in the box.   node tests/browser/studio-drafts.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const SHOTS = process.env.SHOTS || '/tmp';
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('dialog', (d) => d.accept());
  await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  await seed(p, { nc_lang: 'en', nc_ideas: JSON.stringify([{ title: 'Sent from Ideas', hook: '', shape: '', at: 1 }]) });
  const VIEW = { trends: 'trends', ideas: 'ideas', scripts: 'scripts', thumbnails: 'thumbnails', clipper: 'clipper', posted: 'posted' };
  const go = async (h) => { await p.evaluate((h) => { location.hash = '#/' + h; }, h); await p.waitForFunction((v) => (document.getElementById('nc-x-panel') || { dataset: {} }).dataset.view === v, VIEW[h], { timeout: 20000 }); };
  const val = (sel) => p.evaluate((s) => document.querySelector('#nc-x-panel ' + s).value, sel);
  const BOXES = [['trends', '#ncxNiche', 'budget cooking'], ['ideas', '#ncxSeed', 'my cat plays piano'], ['scripts', '#ncxTopic', 'a rainy day'],
    ['scripts', '#ncxOut', 'HOOK: it rained for nine days'], ['thumbnails', '#ncxTitle', 'NINE DAYS'], ['thumbnails', '#ncxPrompt', 'a wet street'],
    ['clipper', '.ncclip-find input', 'https://youtu.be/abcdefghijk'], ['posted', '.ncpost-row input', 'My Channel']];
  await p.goto('https://novaclip.org/trends.html#/ideas'); await p.waitForFunction(() => window.NC_STUDIO_KEEP || document.querySelector('#ncxSeed'), null, { timeout: 30000 });
  for (const [h, sel, text] of BOXES) { await go(h); await p.fill('#nc-x-panel ' + sel, text); }
  await go('scripts'); await p.selectOption('#ncxLen', '60');
  for (const [h, sel, text] of BOXES) { await go(h === 'ideas' ? 'thumbnails' : 'ideas'); await go(h); say((await val(sel)) === text, h + ' ' + sel + ' is still there after another row', await val(sel)); }
  await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/trends.html#/scripts'); await p.waitForSelector('#ncxOut', { timeout: 30000 });
  for (const [h, sel, text] of BOXES) { await go(h); say((await val(sel)) === text, h + ' ' + sel + ' is still there after a reload', await val(sel)); }
  await go('scripts'); say((await val('#ncxLen')) === '60' && !(await p.evaluate(() => document.querySelector('#ncxCopy').disabled)), 'the length picked is kept too, and Copy works');

  /* the hand-off from Ideas wins over the old topic, once; Ideas keeps its own words */
  await go('ideas'); await p.click('[data-sw]'); await p.waitForSelector('#ncxTopic');
  say((await val('#ncxTopic')) === 'Sent from Ideas', 'a title sent from Ideas arrives in Scripts', await val('#ncxTopic'));
  await go('ideas'); say((await val('#ncxSeed')) === 'my cat plays piano', 'and Ideas keeps its own topic', await val('#ncxSeed'));
  await go('scripts'); await p.fill('#ncxTopic', 'changed by hand'); await go('ideas'); await go('scripts');
  say((await val('#ncxTopic')) === 'changed by hand', 'and it does not come back over what is typed later', await val('#ncxTopic'));

  /* an AI script, with another row open when the answer comes */
  await p.evaluate(() => { window.ncAsk = () => new Promise((ok) => setTimeout(() => ok({ text: '{"beats":[{"t":"Hook","secs":3,"say":"late but here","do":"rain"}]}' }), 700)); document.querySelector('#ncxWrite').click(); });
  await go('thumbnails'); await p.waitForTimeout(1200); await go('scripts');
  say(/late but here/.test(await val('#ncxOut')), 'an AI script that comes back while another row is open is in the box', await val('#ncxOut'));
  await p.evaluate(() => { document.querySelector('#ncxWrite').click(); }); await go('ideas'); await go('scripts'); await p.fill('#ncxOut', ''); await p.waitForTimeout(1200);
  say(/late but here/.test(await val('#ncxOut')), 'also when the panel was opened again before it came', await val('#ncxOut'));

  /* Clear, in every panel */
  for (const [h, sel] of [['trends', '#ncxNiche'], ['ideas', '#ncxSeed'], ['scripts', '#ncxOut'], ['thumbnails', '#ncxPrompt'], ['clipper', '.ncclip-find input'], ['posted', '.ncpost-row input']]) {
    await go(h); if (process.env.SHOTS) await p.screenshot({ path: SHOTS + '/drafts-' + h + '.png' });
    const b = p.locator('#nc-x-panel [data-t=st_clear]'); if (!(await b.count())) { say(false, h + ' has a Clear button'); continue; }
    await b.click(); const one = await val(sel); await go(h === 'ideas' ? 'thumbnails' : 'ideas'); await go(h);
    say(one === '' && (await val(sel)) === '', h + ': Clear empties it and it stays empty', [one, await val(sel)]);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); say(over <= 0, h + ' does not scroll sideways on a phone', over);
  }
  say(!errs.length, 'no page errors', errs);
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
