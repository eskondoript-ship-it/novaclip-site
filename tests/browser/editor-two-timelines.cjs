/* A PROJECT WITH TWO TIMELINES (SHARE-08, EDIT-06, EDIT-23, EDIT-31): both travel to the other device, and
   neither is lost to a second tab or to work done just after the project opens.
   node tests/browser/editor-two-timelines.cjs [sync|tabs|copy|early|old] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0; const only = process.argv.slice(2), on = (n) => !only.length || only.includes(n);
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const ready = async (p) => { await p.waitForFunction(() => window.__ncStore && document.getElementById('ncpj-new') && window.NC_TIMELINES && window.ncPull && window.NC_CORE && NC_CORE.installed(), null, { timeout: 30000 });
  await p.evaluate(() => { window.S = () => __ncStore.getState(); window.names = () => S().clips.map((c) => c.text ? c.text.content : c.name).sort().join();
    window.addWord = (w) => S().addTextClip(S().tracks.find((x) => x.kind === 'text').id, S().clips.length * 5, w);
    window.keep = () => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden; };
    /* every timeline and its titles, whichever is open */
    window.all = () => { const l = NC_TIMELINES.list().map((t) => t.id), n = [...document.querySelectorAll('.nc-tl-tab')], on = n.findIndex((x) => x.classList.contains('on')), out = []; l.forEach((id) => { NC_TIMELINES.switchTo(id); out.push(names()); }); if (l[on]) NC_TIMELINES.switchTo(l[on]); return out.join(' | '); };
    window.go = (id) => { document.getElementById('ncpj-btn').click(); document.querySelector('.ncpj-row[data-id="' + id + '"]').click(); }; }); };
(async () => {
  const r = await rig(), t = (p, f, a) => p.evaluate(f, a), wait = (p, ms) => p.waitForTimeout(ms), errs = [];
  const open = async (c, x) => { const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e))); if (x) await seed(p, { nc_lang: 'en', ...x }); await p.goto('https://novaclip.org/editor.html'); await ready(p); return p; };
  const again = async (p) => { await p.reload(); await ready(p); };
  const make = async (p) => { await t(p, () => { addWord('LONG'); keep(); NC_TIMELINES.create(); addWord('SHORT'); }); await wait(p, 2300); await t(p, () => keep()); };
  if (on('sync')) {
    const c1 = await r.newCtx({ ip: '5.5.5.5' }), a = await open(c1, {}); const who = await t(a, () => ncNeedAccount(true)); await make(a);
    const push = async (p) => { await wait(p, 3100); return t(p, () => ncPush().then(String, (e) => 'no: ' + e.message)); }; await push(a);
    const c2 = await r.newCtx({ ip: '5.5.5.6' }), b = await open(c2, { nc_key: who.key, nc_code: who.code }); await t(b, () => ncPull()); await wait(b, 300); await again(b); await wait(b, 1000);
    say(await t(b, () => all()) === 'LONG | SHORT', 'SHARE-08 both timelines arrive on the other device', await t(b, () => all()));
    await t(b, () => { addWord('from B'); keep(); }); await push(b); await a.goto('https://novaclip.org/offline.html'); await a.goto('https://novaclip.org/history.html'); await a.waitForFunction(() => window.ncPull); await t(a, () => ncPull());
    await a.goto('https://novaclip.org/editor.html'); await ready(a); await wait(a, 2500);
    say(await t(a, () => all()) === 'LONG | SHORT,from B', 'SHARE-08 and what was added there comes back', await t(a, () => all()));
    /* a copy written by a page from before this: its timeline is new, the others are not in it */
    await t(a, () => { const id = __ncProjectId(), s = JSON.parse(localStorage['novaclip_project:' + id]); delete s.timelines; s.at += 5e3; s.clips[0].text.content = 'OLDER PAGE'; const l = JSON.parse(localStorage.novaclip_projects); l[0].at = s.at; ncSentNote({ ['novaclip_project:' + id]: localStorage['novaclip_project:' + id] }); ncMergeProjects({ novaclip_projects: JSON.stringify(l), ['novaclip_project:' + id]: JSON.stringify(s) }); });
    say(await t(a, () => { const s = JSON.parse(localStorage['novaclip_project:' + __ncProjectId()]); return /OLDER PAGE/.test(JSON.stringify(s.clips)) && /LONG/.test(JSON.stringify(s.timelines || '')); }), 'SHARE-08 a copy from an older page does not take the other timelines away');
    await c1.close(); await c2.close();
  }
  if (on('tabs')) for (const two of [true, false]) {
    const c = await r.newCtx(), a = await open(c, {}); if (two) await make(a); else await t(a, () => { addWord('SHORT'); keep(); });
    await again(a); await wait(a, 2500); const b = await open(c); await wait(b, 2500); await t(b, () => { addWord('t1'); addWord('t2'); }); await b.goto('https://novaclip.org/offline.html'); await b.close();
    await wait(a, 3000); await again(a); await wait(a, 2500); say(await t(a, () => names()) === 'SHORT,t1,t2', (two ? 'EDIT-06 two timelines' : 'control: one timeline') + ': an idle tab does not undo the other one', await t(a, () => names()));
    if (two) { await t(a, () => { NC_TIMELINES.switchTo(NC_TIMELINES.list()[0].id); }); await again(a); await wait(a, 300); say(await t(a, () => names()) === 'LONG', 'switching and reloading at once', await t(a, () => names())); } await c.close();
  }
  if (on('copy')) {
    const c = await r.newCtx(), a = await open(c, {}); await make(a); const id = await t(a, () => __ncProjectId()); const b = await open(c); await wait(b, 2500);
    await t(a, () => { addWord('in A'); keep(); }); await t(b, () => { addWord('in B'); keep(); }); const copy = await t(b, () => __ncProjectId()); await wait(b, 2400);
    say(copy !== id && await t(b, () => all()) === 'LONG | SHORT,in B', 'EDIT-23 the copy has both timelines', await t(b, () => all())); await again(b); await wait(b, 1500);
    say(await t(b, () => all()) === 'LONG | SHORT,in B', 'EDIT-23 also when it is opened again', await t(b, () => all())); await t(b, (id) => go(id), id); await wait(b, 1000); say(await t(b, () => all()) === 'LONG | SHORT,in A', 'and the first project has its own two', await t(b, () => all())); await c.close();
  }
  if (on('early')) {
    { const c = await r.newCtx(), p = await open(c, {}); await t(p, () => { addWord('one'); keep(); }); await again(p); await p.waitForFunction(() => S().clips.length > 0); await t(p, () => addWord('quick')); await wait(p, 900); await t(p, () => keep()); await again(p); await wait(p, 700);
      say(await t(p, () => names()) === 'one,quick', 'EDIT-31 a title added at once, and nothing after it, is saved', await t(p, () => names())); await c.close(); }
    const c = await r.newCtx(), p = await open(c, {}); await make(p);
    for (const ms of [50, 700, 1800]) { await again(p); await p.waitForFunction(() => S().clips.length > 0); await wait(p, ms); const had = await t(p, () => names()); await t(p, (ms) => { addWord('e' + ms); }, ms); await wait(p, 2600);
      say(await t(p, () => names()) === [had, 'e' + ms].join().split(',').sort().join(), 'EDIT-31 a title added ' + ms + ' ms after opening stays', await t(p, () => names())); await t(p, () => keep()); }
    await again(p); await wait(p, 800); say(/e1800,e50,e700/.test(await t(p, () => names())), 'EDIT-31 and all of them are saved', await t(p, () => names()));
    await t(p, () => { NC_TIMELINES.create(); addWord('THIRD'); keep(); }); await again(p); await wait(p, 800); say(/^LONG \| .*SHORT.* \| THIRD$/.test(await t(p, () => all())), 'three timelines', await t(p, () => all()));
    await t(p, () => { window.prompt = () => 'Reels'; NC_TIMELINES.rename(NC_TIMELINES.list()[0].id); window.confirm = () => true; NC_TIMELINES.remove(NC_TIMELINES.list()[2].id); keep(); }); await again(p); await wait(p, 500); say(await t(p, () => NC_TIMELINES.list().map((x) => x.name).join()) === 'Reels,Timeline 2', 'a new name and a deleted timeline are kept', await t(p, () => NC_TIMELINES.list().map((x) => x.name))); await c.close();
  }
  if (on('old')) {
    /* projects saved before: the other timelines are in nc_timelines */
    const word = (id, tr, w) => ({ id, kind: 'text', trackId: tr, start: 0, duration: 2, name: 'Text', text: { content: w } }), tk = (id) => [{ id, kind: 'text', name: 'T1', locked: false, hidden: false, muted: false, height: 72 }];
    const snap = (tr, clips, at) => JSON.stringify({ at, tracks: tk(tr), clips, assets: [], markers: [] }), tl = (id, name, tr, clips) => ({ id, name, tracks: tk(tr), clips, markers: [] });
    const seedIt = (s, shelf) => ({ novaclip_projects: JSON.stringify([{ id: 'p1', name: 'Mine', at: 5, clips: 1, thumb: '' }]), novaclip_project_current: 'p1', 'novaclip_project:p1': s, nc_timelines: JSON.stringify({ p1: shelf }) });
    const L = [word('a', 'x1', 'LONG')], K = [word('b', 'x2', 'SHORT')], N = [word('b', 'x2', 'SHORT'), { ...word('c', 'x2', 'NEWER'), start: 5 }];
    for (const [what, s, shelf, want] of [
      ['opens with both', snap('x2', K, 5), { active: 't2', list: [tl('t1', 'Timeline 1', 'x1', L), tl('t2', 'Timeline 2', 'x2', K)] }, 'LONG | SHORT'],
      ['the project is newer than the shelf', snap('x2', N, 9), { active: 't2', list: [tl('t1', 'Timeline 1', 'x1', L), tl('t2', 'Timeline 2', 'x2', K)] }, 'LONG | NEWER,SHORT'],
      ['closed just after switching', snap('x1', L, 5), { active: 't2', list: [tl('t1', 'Timeline 1', 'x1', L), tl('t2', 'Timeline 2', 'x2', K)] }, 'LONG | SHORT'],
      ['one timeline', snap('x1', L, 5), { active: 't1', list: [{ id: 't1', name: 'Timeline 1', tracks: [], clips: [], markers: [] }] }, 'LONG'] ]) {
      const c = await r.newCtx(), p = await open(c, seedIt(s, shelf)); await wait(p, 2600); const got = await t(p, () => all()); say(got === want, 'saved before: ' + what, got); await t(p, () => { addWord('z'); keep(); }); await again(p); await wait(p, 2600); say(/z/.test(await t(p, () => all())), '  and again after an edit', await t(p, () => all())); await c.close(); }
  }
  say(!errs.length, 'no errors on the page', errs.slice(0, 4)); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
