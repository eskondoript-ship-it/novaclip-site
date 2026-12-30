/* Projects and timelines: what is opened, saved, missing or removed must be the right project's.
   node tests/browser/editor-projects.cjs [load|lost|lines|slow|full]   (each under a minute) */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0; const only = process.argv.slice(2), on = (n) => !only.length || only.includes(n);
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
/* a media store that can be slow or fail, standing in for a cheap phone */
const store = () => { window.__idb = { slow: +(sessionStorage.slow || 0), bad: JSON.parse(sessionStorage.bad || '[]'), shut: sessionStorage.shut === '1' }; const g = IDBObjectStore.prototype.get, o = IDBFactory.prototype.open;
  IDBObjectStore.prototype.get = function (k) { const q = g.call(this, k), f = {}, bad = __idb.bad.includes(k); q.onsuccess = () => setTimeout(() => { if (bad) f.onerror && f.onerror({}); else { f.result = q.result; f.onsuccess && f.onsuccess({}); } }, __idb.slow); return f; };
  IDBFactory.prototype.open = function (n) { if (!__idb.shut || n !== 'ncEditorMedia') return o.apply(this, arguments); const f = { error: new Error('shut') }; setTimeout(() => f.onerror && f.onerror({}), 5); return f; }; };
const ready = async (p) => { await p.waitForFunction(() => window.__ncStore && document.getElementById('ncpj-new') && window.NC_TIMELINES && window.NC_CORE && NC_CORE.installed(), null, { timeout: 30000 });
  await p.evaluate(() => { window.S = () => __ncStore.getState(); window.names = () => S().clips.map((c) => c.text && c.kind === 'text' ? c.text.content : c.name).sort().join();
    window.addWord = (w, at) => S().addTextClip(S().tracks.find((x) => x.kind === 'text').id, at === undefined ? S().clips.length * 5 : at, w);
    window.pic = (id, at, col) => { const k = document.createElement('canvas'); k.width = k.height = 40; const g = k.getContext('2d'); g.fillStyle = col || '#c33'; g.fillRect(0, 0, 40, 40); S().addAssets([{ id, name: id + '.png', kind: 'image', url: k.toDataURL(), duration: 5, width: 40, height: 40, thumbnail: '', createdAt: 1 }]); if (at !== undefined) S().addClipFromAsset(id, S().tracks.find((x) => x.kind === 'video').id, at); };
    window.keep = () => document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { get: () => true });
    window.saved = (id) => { const s = JSON.parse(localStorage['novaclip_project:' + (id || __ncProjectId())] || 'null'); return s && s.clips.map((c) => c.kind === 'text' ? c.text.content : c.name).sort().join(); };
    window.go = (id) => { document.getElementById('ncpj-btn').click(); document.querySelector('.ncpj-row[data-id="' + id + '"]').click(); }; window.fresh = () => { document.getElementById('ncpj-btn').click(); document.getElementById('ncpj-new').click(); };
    window.files = () => new Promise((res) => { const r = indexedDB.open('ncEditorMedia', 1); r.onsuccess = () => { const q = r.result.transaction('files').objectStore('files').getAllKeys(); q.onsuccess = () => res(q.result.sort().join()); }; });
    window.lose = (ids) => new Promise((res) => { const r = indexedDB.open('ncEditorMedia', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); ids.forEach((i) => t.objectStore('files').delete(i)); t.oncomplete = res; }; });
    window.told = () => (document.querySelector('.nccore-say') || {}).textContent || ''; }); };
(async () => {
  const r = await rig(), t = (p, f, a) => p.evaluate(f, a), wait = (p, ms) => p.waitForTimeout(ms);
  const fresh = async (o = {}) => { const c = await r.newCtx(o), p = await c.newPage(); await c.addInitScript(store); await seed(p, { nc_lang: 'en' }); await p.goto('https://novaclip.org/editor.html'); await ready(p); p.on('dialog', (d) => { p.said = d.message(); d[p.no ? 'dismiss' : 'accept'](); }); return p; };
  const again = async (p) => { await p.reload(); await ready(p); };
  const two = async (p) => { const a = await t(p, () => { pic('a1', 0); pic('a2', 5); keep(); return __ncProjectId(); }); await wait(p, 500); const b = await t(p, () => { fresh(); addWord('BBB', 0); pic('b1', 0, '#3c3'); keep(); return __ncProjectId(); }); await wait(p, 500); return [a, b]; };
  if (on('load')) {
    const p = await fresh(), [a, b] = await two(p);
    await t(p, () => { __idb.slow = 1200; }); await t(p, (a) => go(a), a); await wait(p, 300); await t(p, (b) => { __idb.slow = 0; go(b); }, b); await wait(p, 2000);
    say(await t(p, () => names()) === 'BBB,b1.png' && await t(p, () => S().assets.map((x) => x.id).join()) === 'b1', 'R4CORE-02 opening B while A loads shows B', await t(p, () => names()));
    await t(p, () => { addWord('more', 30); keep(); }); say(await t(p, (b) => saved(b), b) === 'BBB,b1.png,more' && await t(p, (a) => saved(a), a) === 'a1.png,a2.png', 'R4CORE-02 and each is saved as itself', await t(p, ([a, b]) => [saved(a), saved(b)], [a, b]));
    await t(p, (a) => { __idb.slow = 1200; go(a); }, a); await wait(p, 400); await t(p, () => keep()); await wait(p, 1500); say(await t(p, () => names()) === 'a1.png,a2.png' && await t(p, (a) => saved(a), a) === 'a1.png,a2.png', 'leaving the tab while a project loads does not save it empty', await t(p, (a) => [names(), saved(a)], a));
    /* the first load, with something made before it lands */
    await t(p, () => { sessionStorage.slow = 2500; }); await again(p); await t(p, () => addWord('early', 0)); await wait(p, 3200);
    say(await t(p, () => names()) === 'early', 'R4CORE-02 work started while the last project loads is not replaced', await t(p, () => names()));
    await t(p, () => keep()); say(await t(p, (a) => saved(a), a) === 'a1.png,a2.png' && await t(p, () => saved()) === 'early', 'and it is saved as a project of its own', await t(p, (a) => [saved(a), saved()], a));
    /* a store that will not open */
    await t(p, (a) => { sessionStorage.slow = 0; localStorage.novaclip_project_current = a; sessionStorage.shut = '1'; }, a); await again(p); await wait(p, 3500);
    say(/could not be opened/.test(await t(p, () => told())), 'R4CORE-04 a project that cannot be read says so', await t(p, () => told())); await t(p, () => { addWord('over it', 0); keep(); });
    say(await t(p, (a) => saved(a), a) === 'a1.png,a2.png' && await t(p, () => __ncProjectId()) !== a, 'R4CORE-04 and nothing is saved over it', await t(p, (a) => saved(a), a));
    /* one file that cannot be read */
    await t(p, (a) => { sessionStorage.shut = '0'; localStorage.novaclip_project_current = a; sessionStorage.bad = '["a2"]'; }, a); await again(p); await wait(p, 3000); await t(p, () => { addWord('x', 40); keep(); }); await wait(p, 700);
    say((await t(p, () => files())).includes('a2'), 'R4CORE-04 a file that could not be read is not deleted', await t(p, () => files()));
    await t(p, () => { sessionStorage.bad = '[]'; }); await again(p); await wait(p, 3000); say(await t(p, () => names()) === 'a1.png,a2.png,x', 'and its clip is back when it can be', await t(p, () => names())); await p.close();
  }
  if (on('lost')) {
    const p = await fresh(), [a, b] = await two(p); await t(p, () => lose(['a1', 'a2'])); await t(p, (a) => go(a), a); await wait(p, 600);
    const m = await t(p, () => told()); say(/Add them again/.test(m), 'missing files are named', m); await t(p, () => { pic('n1'); }); await wait(p, 100); await t(p, () => { __ncStore.setState({ assets: [] }); });
    const put = (n) => t(p, (n) => { const k = document.createElement('canvas'); k.width = k.height = 40; S().addAssets([{ id: 'new' + n, name: n + '.png', kind: 'image', url: k.toDataURL(), duration: 5, width: 40, height: 40, thumbnail: '', createdAt: 1 }]); }, n);
    await put('a1'); await wait(p, 700); await put('a2'); await wait(p, 700); await t(p, () => keep());
    say(await t(p, () => names()) === 'a1.png,a2.png' && await t(p, (a) => saved(a), a) === 'a1.png,a2.png', 'R4CORE-03 adding every missing file again brings the clips back', await t(p, (a) => [names(), saved(a), told()], a));
    /* one whose place is taken waits instead of being thrown away */
    await wait(p, 500); await t(p, (b) => go(b), b); await wait(p, 300); await t(p, () => lose(['a1', 'a2'])); await t(p, (a) => go(a), a); await wait(p, 600);
    await t(p, () => { pic('z', 0, '#33c'); }); await put('a1'); await wait(p, 700); await t(p, () => keep());
    say(await t(p, (a) => { const s = JSON.parse(localStorage['novaclip_project:' + a]); return s.lost && s.lost.clips.length; }, a) === 2, 'R4CORE-03 a clip whose place is taken is still kept', await t(p, (a) => [saved(a), JSON.parse(localStorage['novaclip_project:' + a]).lost], a));
    await p.close();
  }
  if (on('lines')) {
    const p = await fresh(); await wait(p, 2600); const count = () => t(p, () => [...document.querySelectorAll('.nc-tl-tab')].map((x) => (x.querySelector('.nc-tl-count') || {}).textContent).join());
    const a = await t(p, () => { addWord('one'); addWord('uno'); keep(); return __ncProjectId(); }); await wait(p, 400); say(await count() === '2', 'R4CORE-08 the tab counts the clips as they are made', await count());
    await t(p, () => { NC_TIMELINES.create(); }); await wait(p, 200); const b = await t(p, () => { fresh(); addWord('B'); keep(); return __ncProjectId(); }); await wait(p, 2500); await t(p, (a) => go(a), a); await wait(p, 2600);
    say(await t(p, () => names()) === '' && await count() === '2,0', 'R4CORE-05 an empty Timeline 2 is empty when the project is opened again', [await t(p, () => names()), await count()]); await again(p); await wait(p, 2800); say(await t(p, () => names()) === '', 'R4CORE-05 and after a reload', await t(p, () => names()));
    await t(p, () => { NC_TIMELINES.switchTo(NC_TIMELINES.list()[0].id); }); say(await t(p, () => names()) === 'one,uno', 'control: Timeline 1 still has its own', await t(p, () => names()));
    /* deleting every title of a project with no media */
    await t(p, (b) => go(b), b); await wait(p, 2300); await t(p, () => { S().deleteClip(S().clips[0].id); keep(); }); await again(p); await wait(p, 2500); say(await t(p, () => names()) === '', 'R4CORE-05 deleted titles stay deleted', await t(p, () => names()));
    /* a file used on another timeline */
    await t(p, (a) => go(a), a); await wait(p, 2300); await t(p, () => { pic('m', 0); keep(); }); await wait(p, 2300); await t(p, () => { NC_TIMELINES.create(); S().addClipFromAsset('m', S().tracks[0].id, 3); }); p.no = true; p.said = ''; await t(p, () => S().removeAsset('m'));
    say(/Timeline 1/.test(p.said) && await t(p, () => S().assets.length) === 1, 'R4CORE-06 removing a file another timeline uses asks first', [p.said, await t(p, () => S().assets.length)]);
    p.no = false; await t(p, () => S().removeAsset('m')); const dead = () => t(p, () => NC_TIMELINES.list().reduce((n, l) => n + l.clips.filter((c) => c.assetId === 'm').length, 0)); await wait(p, 2200); say(await dead() === 0, 'and then takes its clips off that timeline too', await dead());
    await t(p, () => S().undo()); await wait(p, 2300); say(await dead() === 2, 'and Undo puts them all back', await dead());
    /* the file gone from the browser */
    await t(p, () => keep()); await wait(p, 600); await t(p, () => lose(['m'])); await again(p); await wait(p, 3200); const gone = () => t(p, () => S().clips.filter((c) => c.assetId && !S().assets.some((x) => x.id === c.assetId)).length);
    say(await gone() === 0, 'R4CORE-06 a clip whose file is gone is not left on the timeline', await gone()); await t(p, () => NC_TIMELINES.switchTo(NC_TIMELINES.list()[0].id)); say(await gone() === 0 && /one,uno/.test(await t(p, () => names())), 'nor on the other one', [await gone(), await t(p, () => names())]);
    await t(p, () => { const k = document.createElement('canvas'); k.width = k.height = 40; S().addAssets([{ id: 'mm', name: 'm.png', kind: 'image', url: k.toDataURL(), duration: 5, width: 40, height: 40, thumbnail: '', createdAt: 1 }]); }); await wait(p, 700); const a1 = await t(p, () => names()); await t(p, () => NC_TIMELINES.list().slice(1).forEach((l) => NC_TIMELINES.switchTo(l.id)));
    say(/m\.png/.test(a1) && await t(p, () => names()) === 'm.png', 'and both come back when the file is added again', [a1, await t(p, () => names())]);
    await t(p, (a) => { document.getElementById('ncpj-btn').click(); document.querySelector('.ncpj-row[data-id="' + a + '"] [data-act=del]').click(); }, a); await wait(p, 2300); say(!(await t(p, (a) => a in JSON.parse(localStorage.nc_timelines || '{}'), a)), 'R4CORE-07 deleting a project deletes its timelines'); await p.close();
  }
  if (on('slow')) {
    const c = await r.newCtx(), p = await c.newPage(); await seed(p, { nc_lang: 'en', novaclip_projects: JSON.stringify([{ id: 'f', name: 'My film', at: 5, clips: 1, thumb: '' }]), novaclip_project_current: 'f', 'novaclip_project:f': JSON.stringify({ at: 5, tracks: [{ id: 't', kind: 'text', name: 'T1' }], clips: [{ id: 'c', kind: 'text', trackId: 't', start: 0, duration: 2, name: 'Text', text: { content: 'hello' } }], assets: [], markers: [] }) });
    await p.route('**/nova.js', async (q) => { await new Promise((z) => setTimeout(z, 12000)); await q.fallback(); }); await p.goto('https://novaclip.org/editor.html', { timeout: 60000 }); await p.waitForFunction(() => window.__ncStore && window.NC_TIMELINES, null, { timeout: 30000 }); await wait(p, 3500);
    say(await p.evaluate(() => __ncStore.getState().clips.length === 1 && !!document.getElementById('ncpj-btn')), 'R4CORE-09 a slow nova.js still opens the project'); say(await p.evaluate(() => !!document.querySelector('#ncARbtn').closest('.show')), 'and the picture shape button is there'); await p.close();
  }
  if (on('full')) {
    /* files that arrive while the one before is still being stored */
    const p = await fresh(); await t(p, () => { const put = IDBObjectStore.prototype.put; window.puts = 0; IDBObjectStore.prototype.put = function (...a) { puts++; const k = this, tx = this.transaction; const q = put.apply(this, a); const end = performance.now() + 5000; const hold = () => { if (puts === 1 && performance.now() < end) { const g = k.count(); g.onsuccess = hold; } }; hold(); return q; }; pic('m1', 0); keep(); });
    await wait(p, 5); await t(p, () => { pic('m2', 5); keep(); }); await wait(p, 5); await t(p, () => { pic('m3', 10); keep(); }); await wait(p, 8500);
    say(await t(p, () => files()) === 'm1,m2,m3', 'R4CORE-30 files added while others are being stored are stored too', await t(p, () => files()));
    /* no room, even without the little pictures */
    await t(p, () => { const l = JSON.parse(localStorage.novaclip_projects); l.push({ id: 'other', name: 'Other', at: 1, clips: 1, thumb: 'data:pic' }); localStorage.novaclip_projects = JSON.stringify(l); const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/^novaclip_project:/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); }; addWord('x', 20); keep(); }); await wait(p, 500);
    say(await t(p, () => JSON.parse(localStorage.novaclip_projects).find((x) => x.id === 'other').thumb) === 'data:pic', 'R4CORE-30 a save that cannot succeed leaves the other projects their pictures', await t(p, () => localStorage.novaclip_projects)); await p.close();
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
