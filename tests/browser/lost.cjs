/* WORK THAT USED TO GO MISSING (R3C-18, ED2-08, R3C-09, R3N2-03, R3N1-01, 02, 03, 05).
   The real editor, the real server, two "devices".   node tests/browser/lost.cjs [full|fifty|update|sync] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0; const only = process.argv[2];
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const editor = async (c) => { const p = await c.newPage(); await seed(p, { nc_lang: 'en' }); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && document.getElementById('ncpj-new') && window.NC_TIMELINES && window.ncPull, null, { timeout: 30000 });
  await p.evaluate(() => { window.S = () => __ncStore.getState(); window.words = () => S().clips.filter((c) => c.text).map((c) => c.text.content); window.addWord = (w) => { const t = S().tracks.find((x) => x.kind === 'text').id; S().addTextClip(t, S().clips.length * 5, w); }; }); return p; };
(async () => {
  const r = await rig();
  if (!only || only === 'full') {
    const p = await editor(await r.newCtx());
    await p.evaluate(() => { addWord('first'); }); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(3000);
    await p.evaluate(() => { let s = 'x'.repeat(1 << 20); while (s.length) { try { localStorage.setItem('fill' + s.length + Math.random(), s); } catch (e) { s = s.slice(0, s.length >> 1); } } addWord('the evening'); });
    await p.evaluate(() => { document.getElementById('ncpj-btn').click(); document.getElementById('ncpj-new').click(); }); await p.waitForTimeout(300);
    say((await p.evaluate(() => words().join())) === 'first,the evening', 'R3C-18 storage full: New project keeps the edit on the screen', await p.evaluate(() => words()));
    const n = await p.evaluate(() => NC_TIMELINES.list().length); await p.evaluate(() => NC_TIMELINES.create()); await p.waitForTimeout(200);
    say((await p.evaluate(() => words().join())) === 'first,the evening' && (await p.evaluate(() => NC_TIMELINES.list().length)) === n, 'ED2-08 storage full: a new timeline does not wipe this one', await p.evaluate(() => words()));
    say(/no room left/.test(await p.evaluate(() => document.body.innerText)), 'and it says why');
    await p.evaluate(() => { Object.keys(localStorage).filter((k) => /^fill/.test(k)).forEach((k) => localStorage.removeItem(k)); document.getElementById('ncpj-new').click(); }); await p.waitForTimeout(300);
    say((await p.evaluate(() => words().length)) === 0, 'with room again, New project works'); await p.close();
  }
  if (!only || only === 'fifty') {
    const p = await editor(await r.newCtx()); await p.evaluate(() => { addWord('x'); for (let i = 0; i < 60; i++) S().moveClip(S().clips[0].id, i / 10); });
    await p.waitForTimeout(11500); await p.evaluate(() => { S().moveClip(S().clips[0].id, 42); }); await p.waitForTimeout(11000);
    say((await p.evaluate(() => JSON.parse(localStorage['novaclip_project:' + __ncProjectId()]).clips[0].start)) === 42, 'R3C-09 the 62nd edit is saved without closing the page'); await p.close();
  }
  if (!only || only === 'update') {
    for (const [page, set] of [['photo.html', ''], ['editor.html', 'yes']]) {
      const c = await r.newCtx(); await c.addInitScript(() => { const t = new EventTarget(); t.controller = { postMessage() {} }; t.register = async () => ({ addEventListener() {}, update() {} }); t.ready = new Promise(() => {}); Object.defineProperty(navigator, 'serviceWorker', { value: t }); const n = performance.now.bind(performance); performance.now = () => n() + 9e5; });
      let p; if (set) p = await editor(c); else { p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/' + page); await p.waitForFunction(() => window.ncEscape); }
      await p.waitForTimeout(500); await p.evaluate((x) => { if (x) addWord('work'); window.__here = 1; Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); document.dispatchEvent(new Event('visibilitychange')); }, set);
      await p.waitForTimeout(1200); say(await p.evaluate(() => window.__here === 1), 'R3N2-03 an update does not reload ' + page + ' with work in it'); await p.close();
    }
  }
  if (!only || only === 'sync') {
    const ca = await r.newCtx(), cb = await r.newCtx(), a = await editor(ca), b = await editor(cb);
    const acct = await a.evaluate(() => ncNeedAccount(true)); await b.evaluate((x) => { localStorage.setItem('nc_key', x.key); localStorage.setItem('nc_code', x.code); }, acct);
    const dbg = process.env.DBG;
    const proj = (p, id, words, at, pad) => p.evaluate(([id, words, at, pad]) => { const clips = words.map((w, i) => ({ id: id + 'c' + i, kind: 'text', trackId: 't', start: i, duration: 1, text: { content: w, pad: 'y'.repeat(pad || 0) } }));
      localStorage.setItem('novaclip_project:' + id, JSON.stringify({ tracks: [{ id: 't', kind: 'text', name: 'T1' }], clips, assets: [], markers: [], at })); const l = JSON.parse(localStorage.novaclip_projects || '[]').filter((r) => r.id !== id); l.push({ id, name: id, at, clips: clips.length, thumb: '' }); localStorage.setItem('novaclip_projects', JSON.stringify(l)); }, [id, words, at, pad]);
    const say2 = (p, id) => p.evaluate((id) => { const s = JSON.parse(localStorage['novaclip_project:' + id] || 'null'); return s && s.clips.map((c) => c.text.content).join(); }, id), list = (p) => p.evaluate(() => JSON.parse(localStorage.novaclip_projects || '[]').map((r) => r.id + (r.away ? '*' : '')).sort().join());
    let shift = 0; const sync = async (p) => { shift += 60000; const d = Date.now; Date.now = () => d() + shift; try { const got = await p.evaluate(async () => { const o = []; try { o.push(await ncPush()); } catch (e) { o.push(String(e.message)); } o.push(await ncPull()); return o; }); if (dbg) console.log(JSON.stringify(got)); return got; } finally { Date.now = d; } };
    await proj(a, 'big', ['huge', 'film'], 1000, 40000); await proj(a, 'small', ['one'], 1001); await sync(a); await sync(b);
    say((await list(b)) === 'big*,small' && (await say2(b, 'small')) === 'one', 'R3N1-01 a project too big to copy is named, not opened empty', await list(b));
    await b.evaluate(() => { [...document.querySelectorAll('#ncpj-btn')][0].click(); document.querySelector('.ncpj-row[data-id=big]').click(); }); await b.waitForTimeout(400);
    say((await b.evaluate(() => __ncProjectId())) !== 'big' && /too big to copy here/.test(await b.evaluate(() => document.body.innerText)), 'R3N1-01 and pressing it says where it is', await b.evaluate(() => __ncProjectId()));
    await sync(b); await sync(a); say((await say2(a, 'big')) === 'huge,film' && (await list(a)) === 'big,small', 'R3N1-01 the original is untouched', [await say2(a, 'big'), await list(a)]);
    /* edited on both */
    await proj(a, 'small', ['one', 'from A'], 2000); await proj(b, 'small', ['one', 'from B'], 3000); await sync(b); await a.evaluate(() => ncPull());
    const both = await a.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('novaclip_project:')).map((k) => JSON.parse(localStorage[k]).clips.map((c) => c.text.content).join('+')).sort());
    say(both.includes('one+from A') && both.includes('one+from B'), 'both edits are kept when both devices changed a project', both);
    await sync(a); await sync(b); await sync(b); await sync(a); const la = await list(a), lb = (await list(b)).replace('*', ''); say(la === lb && la.split(',').length === 3, 'and it settles: one copy, on both', [la, lb]);
    /* deleted */
    a.on('dialog', (d) => d.accept()); await a.evaluate(() => { document.getElementById('ncpj-btn').click(); document.querySelector('.ncpj-row[data-id=small] [data-act=del]').click(); }); await a.waitForTimeout(200);
    await sync(a); await b.evaluate(() => ncPull()); await sync(b); await sync(a); say(!/(^|,)small/.test(await list(a)) && !/(^|,)small/.test(await list(b)) && !(await say2(b, 'small')), 'R3N1-03 a deleted project stays deleted', [await list(a), await list(b)]);
    /* ideas */
    await a.evaluate(() => localStorage.setItem('nc_ideas', JSON.stringify(['x', 'y']))); await sync(a); await sync(b); await b.evaluate(() => localStorage.setItem('nc_ideas', JSON.stringify(['y']))); await sync(b); await a.evaluate(() => ncPull()); await sync(a);
    say((await a.evaluate(() => localStorage.nc_ideas)) === '["y"]', 'R3N1-02 a removed idea stays removed', await a.evaluate(() => localStorage.nc_ideas));
    await a.evaluate(() => { localStorage.setItem('nc_history', 'h'.repeat(200000)); localStorage.setItem('nc_ideas', JSON.stringify(['i'.repeat(90000)])); localStorage.setItem('nc_flap_best', '77'); }); const res = await sync(a); await b.evaluate(() => ncPull());
    say(res[0] === true && (await b.evaluate(() => localStorage.nc_flap_best)) === '77', 'R3N1-05 long lists do not stop everything else from syncing', res); say(/too long to copy/.test(await a.evaluate(() => (document.getElementById('nctoast') || {}).textContent || '')), 'R3N1-05 and it says so');
  }
  if (!only || only === 'text') {
    const p = await editor(await r.newCtx());
    await p.evaluate(() => { addWord('A'); S().updateClipText(S().clips[0].id, { fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 40 }); addWord('B'); S().updateClipText(S().clips[1].id, { fontFamily: 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif', fontSize: 200 }); localStorage.setItem('nc_text_style', JSON.stringify({ family: 'Verdana, Geneva, sans-serif', size: 77 })); document.dispatchEvent(new Event('visibilitychange')); });
    await p.waitForTimeout(12500); await p.reload(); await p.waitForFunction(() => window.__ncStore && __ncStore.getState().clips.length === 2, null, { timeout: 15000 }); await p.waitForTimeout(3500);
    const f = await p.evaluate(() => __ncStore.getState().clips.map((c) => c.text.fontFamily.split(',')[0] + c.text.fontSize)); say(f.join() === 'Georgia40,Impact200', 'R3F-10 every title keeps its own font after a reload', f);
    const g = await p.evaluate(() => { const S = () => __ncStore.getState(); S().addTextClip(S().tracks.find((t) => t.kind === 'text').id, 20, 'C'); const c = S().clips[2]; return c.text.fontFamily.split(',')[0] + c.text.fontSize; }); say(g === 'Verdana77', 'and new text still takes the last one used', g); await p.close();
  }
  if (!only || only === 'plane') {
    const p = await editor(await r.newCtx());
    const bad = await p.evaluate(async () => { const style = { shadow: { c: '#000', a: .6, blur: 20, x: 8, y: 8 }, glow: { c: '#0ff', a: .8, size: 20 }, outline: { c: '#fff', w: 6 } };
      const pic = document.createElement('canvas'); pic.width = 320; pic.height = 180; const pg = pic.getContext('2d'); pg.fillStyle = '#ffffff'; pg.fillRect(0, 0, 320, 180);
      S().addAssets([{ id: 'w', name: 'w.png', kind: 'image', url: pic.toDataURL(), duration: 5, width: 320, height: 180, thumbnail: '', createdAt: 1 }]); const t = S().tracks.find((x) => x.kind === 'video').id; S().addClipFromAsset('w', t, 0); S().updateClip(S().clips[0].id, { duration: 5, ncStyle: style, scale: .5, transform: Object.assign({}, S().clips[0].transform, { scale: .5 }) }); S().setPlayhead(1);
      await new Promise((r) => setTimeout(r, 900)); const out = [], box = [...document.querySelectorAll('canvas')].filter((c) => c.isConnected).sort((a, b) => b.width * b.height - a.width * a.height)[0], wrap = box.parentElement;
      for (let i = 0; i < 14; i++) { wrap.style.width = (300 + i * 17) + 'px'; wrap.style.maxWidth = 'none'; dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 160)); S().setPlayhead(1 + i / 100); await new Promise((r) => setTimeout(r, 160)); const c = [...document.querySelectorAll('canvas')].filter((x) => x.isConnected).sort((a, b) => b.width * b.height - a.width * a.height)[0]; const d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; out.push(c.width + ':' + d[0]); }
      return out; });
    const sizes = new Set(bad.map((x) => x.split(':')[0])).size; say(sizes >= 8 && bad.every((x) => +x.split(':')[1] > 200), 'R3F-16 a clip with a shadow is still there after ' + sizes + ' preview sizes', bad); await p.close();
  }
  if (!only || only === 'photo') {
    const c = await r.newCtx(), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/photo.html'); await p.waitForFunction(() => window.ncEscape); const png = (rgb) => p.evaluate((rgb) => { const k = document.createElement('canvas'); k.width = k.height = 60; const g = k.getContext('2d'); g.fillStyle = rgb; g.fillRect(0, 0, 60, 60); return k.toDataURL().split(',')[1]; }, rgb);
    const open = async (rgb) => { await p.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(await png(rgb), 'base64') }); await p.waitForTimeout(500); }, mid = () => p.evaluate(() => { const c = [...document.querySelectorAll('#wrap canvas')][0], d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return d[0]; });
    await open('#646464'); await p.evaluate(() => { const t = [...document.querySelectorAll('button,[data-tab],[role=tab]')].find((b) => /^adjust/i.test(b.textContent.trim())); if (t) t.click(); }); await p.waitForTimeout(200);
    const was = await mid(), drag = (v) => p.evaluate((v) => { const r = document.querySelector('[data-adj]'); for (const x of [v / 3, v / 2, v]) { r.value = x; r.dispatchEvent(new Event('input')); } r.dispatchEvent(new Event('change')); }, v); await drag(60); await p.waitForTimeout(150); const lit = await mid(); await p.click('#undo'); await p.waitForTimeout(200); const back = await mid();
    say(lit !== was && back === was, 'R3Q-14 Undo takes back a slider', [was, lit, back]);
    await drag(60); let asked = ''; p.once('dialog', (d) => { asked = d.message(); d.dismiss(); }); const kept = await mid(); await open('#ff0000'); say(/have? changes|has changes/.test(asked) && (await mid()) === kept, 'R3Q-21 Open asks before replacing an edited picture', [asked, kept, await mid()]);
    p.once('dialog', (d) => d.accept()); await open('#ff0000'); say((await mid()) === 255, 'and opens it on a yes', await mid());
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
