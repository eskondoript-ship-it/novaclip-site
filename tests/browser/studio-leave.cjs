/* LEAVING THE EDITOR IN STUDIO (R5-07). A picture added a moment before the row is changed must be there in the
   other editor, whatever way out is taken. The real page, the real editor in its frame, the real store.
   node tests/browser/studio-leave.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx(), p = await c.newPage(), asked = [];
  p.on('dialog', (d) => { asked.push(d.message()); d.dismiss(); });
  await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  await seed(p, { nc_lang: 'en', nc_trial_off: '1' });
  const inFrame = async (id) => { const el = await p.waitForSelector('#' + id, { timeout: 30000 }), f = await el.contentFrame();
    await f.waitForFunction(() => window.__ncStore && window.__ncTabState && document.getElementById('ncpj-new'), null, { timeout: 40000 }); return f; };
  const clips = async (f, n) => { await f.waitForFunction((n) => __ncStore.getState().clips.length >= n, n, { timeout: 6000 }).catch(() => {});
    return f.evaluate(() => __ncStore.getState().clips.length); };
  /* a blob: picture, which is what a file somebody brings in is: its bytes are the slow half of a save */
  const add = (f, id) => f.evaluate(async (id) => { const k = document.createElement('canvas'); k.width = 1600; k.height = 900; const g = k.getContext('2d');
    for (let i = 0; i < 4000; i++) { g.fillStyle = 'hsl(' + (i * 37 % 360) + ',80%,50%)'; g.fillRect(Math.random() * 1600, Math.random() * 900, 40, 40); }
    const b = await new Promise((ok) => k.toBlob(ok, 'image/png')), S = () => __ncStore.getState();
    S().addAssets([{ id, name: id + '.png', kind: 'image', url: URL.createObjectURL(b), duration: 5, width: 1600, height: 900, thumbnail: '', createdAt: Date.now() }]);
    S().addClipFromAsset(id, S().tracks.filter((x) => x.kind === 'video')[0].id, S().clips.length * 5); }, id);
  const go = (h) => p.evaluate((h) => { location.hash = h; }, h);

  await p.goto('https://novaclip.org/trends.html#/editor');
  let f = await inFrame('ncxEditor');
  await f.waitForTimeout(1500); await add(f, 'one'); await go('#/ai-editor');
  f = await inFrame('ncxAiEditor'); let n = await clips(f, 1); say(n === 1, 'Editor to AI Editor: the clip added just before is there', n);
  await f.waitForTimeout(1500); await add(f, 'two'); await go('#/editor');
  f = await inFrame('ncxEditor'); n = await clips(f, 2); say(n === 2, 'AI Editor to Editor: and back again', n);
  await f.waitForTimeout(1500); await add(f, 'three'); await go('#/scripts');
  await p.waitForFunction(() => document.getElementById('nc-x-panel').dataset.view === 'scripts', null, { timeout: 15000 });
  await go('#/editor'); f = await inFrame('ncxEditor'); n = await clips(f, 3); say(n === 3, 'to Scripts and back: it is there', n);
  await f.waitForTimeout(1500); await add(f, 'four'); await go('#/'); await go('#/photo');
  await p.waitForFunction(() => document.getElementById('nc-x-panel').dataset.view === 'photo', null, { timeout: 15000 });
  await go('#/ai-editor'); f = await inFrame('ncxAiEditor'); n = await clips(f, 4); say(n === 4, 'by way of the home screen: it is there', n);
  await f.waitForTimeout(1500); await add(f, 'five');
  await Promise.all([p.waitForURL('**/editor.html*', { timeout: 20000 }), p.click('.exitbar .out')]);
  await p.waitForFunction(() => window.__ncStore && window.__ncTabState, null, { timeout: 40000 });
  n = await clips(p.mainFrame(), 5); say(n === 5, '"Open on its own page": it is there', n);

  /* a device with no room: it asks, and staying keeps the frame and the work */
  await p.goto('https://novaclip.org/trends.html#/editor'); f = await inFrame('ncxEditor'); await clips(f, 5); await f.waitForTimeout(1500);
  await f.evaluate(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^novaclip_project:/.test(k)) throw new Error('QuotaExceededError'); return set.call(this, k, v); }; });
  await add(f, 'six'); await go('#/scripts'); await p.waitForTimeout(1500);
  const s = await p.evaluate(() => ({ hash: location.hash, view: document.getElementById('nc-x-panel').dataset.view }));
  say(asked.length === 1 && s.hash === '#/editor' && s.view === 'editor' && (await clips(f, 6)) === 6, 'when it cannot be saved it asks first, and "stay" keeps the work', { asked, s });
  /* control: a row that is not the editor still changes at once */
  await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/trends.html#/ideas'); await p.waitForFunction(() => (document.getElementById('nc-x-panel') || { dataset: {} }).dataset.view === 'ideas', null, { timeout: 30000 });
  say(await p.evaluate(() => { location.hash = '#/scripts'; NC_TRENDS_NAV.route(); return document.getElementById('nc-x-panel').dataset.view; }) === 'scripts', 'control: other rows change at once');
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
