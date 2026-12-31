/* ONE COMPUTER, SEVERAL PEOPLE. The real pages over the real accounts worker: out and in again, two
   people in turn, work first and the account later, each with a project, a photo, a queued post, points
   and ideas. Nobody loses anything and nobody sees anything of anybody else.
   SITE=/another/copy runs it there.   node tests/browser/account-share.cjs [part] */
const { rig } = require('./rig.cjs'); let fails = 0; const want = process.argv[2] || 'all', SHOTS = process.env.SHOTS;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok || more === undefined ? '' : JSON.stringify(more).slice(0, 500)); };
const A = 'https://novaclip.org/', PW = 'correct horse 9';
(async () => {
  const r = await rig(), bad = []; let ip = 0;
  const realNow = Date.now; let shift = 0;                                    /* the worker's clock runs ahead, past its cooldowns */
  const fetch0 = r.srv.fetch.bind(r.srv); r.srv.fetch = async (...a) => { shift += 16000; Date.now = () => realNow() + shift; try { return await fetch0(...a); } finally { Date.now = realNow; } };
  const computer = async (o = {}) => {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 }, ip: '9.9.0.' + (++ip) }), p = await c.newPage(); p.setDefaultTimeout(9000);
    c.on('page', (q) => q.on('pageerror', (e) => bad.push(String(e)))); p.on('pageerror', (e) => bad.push(String(e)));
    await c.addInitScript((k) => { try { sessionStorage.setItem(k, '1'); } catch (e) {} }, 'nc_ask_seen');
    await p.goto(A + 'offline.html'); await p.evaluate((x) => { for (const k in x) localStorage.setItem(k, x[k]); }, { nc_user_age: '15', nc_consent: 'no', nc_lang: o.lang || 'en', nc_signup_skipped: '1', nc_category: 'gaming', nc_category_asked: '1', nc_tour_done: '1', nc_ask_seen: '1' });
    await go(p, 'profile.html'); p.c = c; return p;
  };
  const go = async (p, u) => { await p.goto(A + u); await p.waitForFunction(() => window.ncPull && window.addPts && window.ncNeedAccount); };
  const db = (p, name, store, key, row) => p.evaluate(([name, store, key, row]) => new Promise((ok, no) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore(store, key ? { keyPath: key } : undefined); q.onerror = () => no(q.error);
    q.onsuccess = () => { const t = q.result.transaction(store, 'readwrite'), s = t.objectStore(store); if (row) { if (key) s.put(row); else s.put(row[1], row[0]); } const all = s.getAll(), ks = s.getAllKeys(); t.oncomplete = () => { q.result.close(); ok(ks.result.map((k, i) => [k, all.result[i]])); }; }; }), [name, store, key, row]);
  /* a day's work, as the pages store it */
  const work = async (p, who, pts) => {
    await p.evaluate(([who, pts]) => {
      const id = 'p' + who, at = Date.now(); localStorage.setItem('novaclip_project:' + id, JSON.stringify({ at, clips: Array.from({ length: 45 }, (_, i) => ({ id: 'c' + i, assetId: who + '1', note: who.repeat(40) })), assets: [{ id: who + '1', __ncid: who + '1', name: who + '.png' }], tracks: [] }));
      const l = JSON.parse(localStorage.getItem('novaclip_projects') || '[]'); l.unshift({ id, name: who + ' project', at, clips: 45 }); localStorage.setItem('novaclip_projects', JSON.stringify(l)); localStorage.setItem('novaclip_project_current', id);
      const s = JSON.parse(localStorage.getItem('nc_ideas') || '[]'); s.unshift({ t: who + ' idea', at }); localStorage.setItem('nc_ideas', JSON.stringify(s));
      saveHist('AI', who + ' question', 'answer'); localStorage.setItem('nc_queue', JSON.stringify([{ at: at + 1e6, title: who + ' schedule' }])); localStorage.setItem('nc_post_draft', JSON.stringify({ title: who + ' draft' })); localStorage.setItem('nc_name', who);
      localStorage.setItem('nc_points', String(getPts() + pts)); localStorage.setItem('nc_points_lifetime', String(getPtsLifetime() + pts));
      localStorage.setItem('nc_streak', JSON.stringify({ best: 1, paid: ncStDay() })); localStorage.setItem('nc_st_log', JSON.stringify({ [ncStDay()]: { ms: pts * 60000, breaks: 0 } }));
    }, [who, pts]);
    const of = await p.evaluate(() => localStorage.getItem('nc_data_of') || '');
    await db(p, 'ncphoto', 'docs', '', ['doc:' + of + '|t' + who, { at: 1, layers: [{}], who }]);
    await db(p, 'nc_post', 'posts', 'id', { id: 'q' + who, of, st: {}, sites: [], title: who + ' secret vlog' });
  };
  const see = async (p) => { await p.waitForTimeout(250); await p.evaluate(() => window.ncOwned && ncOwned());
    const s = await p.evaluate(() => { const j = (k) => JSON.parse(localStorage.getItem(k) || '[]'); return { of: localStorage.nc_data_of || '', projects: j('novaclip_projects').map((x) => x.name + (localStorage.getItem('novaclip_project:' + x.id) ? '' : ' (gone)') + (x.away ? ' (away)' : '')).sort(), ideas: j('nc_ideas').map((x) => x.t).sort(), chats: Object.values(JSON.parse(localStorage.nc_history || '{}')).flat().map((x) => x[0]).sort(), pts: getPts(), queue: j('nc_queue').map((x) => x.title), draft: (JSON.parse(localStorage.nc_post_draft || 'null') || {}).title || '', name: localStorage.nc_name || '', theme: localStorage.nc_theme || '', min: Math.round(((JSON.parse(localStorage.nc_st_log || '{}')[ncStDay()] || {}).ms || 0) / 60000) }; });
    s.photos = (await db(p, 'ncphoto', 'docs', '')).filter((x) => x[0] === 'doc:' + s.of || x[0].startsWith('doc:' + s.of + '|')).map((x) => x[1].who).sort(); s.posts = (await db(p, 'nc_post', 'posts', 'id')).filter((x) => (x[1].of || '') === s.of).map((x) => x[1].title).sort(); delete s.of; return s; };
  const reg = (p, u) => p.evaluate(([u, pw]) => NC_ACCOUNT.register(u, pw).then(() => ncPull()).then(() => localStorage.nc_code), [u, PW]);
  /* signs in as the form does, and answers the question if it comes */
  const login = async (p, u, yes) => { const done = p.evaluate(([u, pw]) => NC_ACCOUNT.login(u, pw).then(() => ncPull()).then(() => 'in', (e) => 'no: ' + e.message), [u, PW]); let asked = '';
    for (let i = 0; i < 60; i++) { const s = await Promise.race([done, p.waitForTimeout(100).then(() => 0)]); if (s) return { s, asked }; if (!asked && await p.locator('#ncwhose').count()) { asked = await p.innerText('#ncwhose'); if (SHOTS) await p.screenshot({ path: SHOTS + '/whose-' + (++ip) + '.png' }); await p.click('#ncwhose [data-a="' + (yes ? 1 : 0) + '"]'); } } return { s: 'no answer', asked }; };
  const out = (p) => p.evaluate(() => NC_ACCOUNT.signOut());
  const all = (who, pts) => ({ projects: [who + ' project'], ideas: [who + ' idea'], chats: [who + ' question'], pts, queue: [who + ' schedule'], draft: who + ' draft', name: who, photos: [who], posts: [who + ' secret vlog'] });
  const is = (s, w) => Object.keys(w).every((k) => JSON.stringify(s[k]) === JSON.stringify(w[k])), none = { projects: [], ideas: [], chats: [], pts: 0, queue: [], draft: '', name: '', photos: [], posts: [] };
  const part = async (name, fn) => { if (want !== 'all' && want !== name) return; const c = []; try { await fn(async (o) => { const p = await computer(o); c.push(p); return p; }); } catch (e) { say(false, name, String(e.stack || e).slice(0, 400)); } for (const p of c) await p.c.close(); };

  await part('back', async (pc) => {
    const p = await pc(); await reg(p, 'anna.b'); await work(p, 'anna', 30); await p.evaluate(() => { localStorage.setItem('nc_theme', 'light'); });
    await out(p); let s = await see(p); say(is(s, none), 'SHARE-02/04/12 signed out: nothing of hers is out', s); say(s.theme === 'light', 'control: the theme stays');
    let l = await login(p, 'anna.b'); s = await see(p); say(l.s === 'in' && !l.asked, 'signing in again asks nothing', l); say(is(s, all('anna', 30)), 'SHARE-02 and everything is back', s);
    say(!(await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('nc_was:')))), 'SHARE-02 with nothing left aside');
    await p.evaluate(() => saveHist('AI', 'second question', 'a')); await out(p); await login(p, 'anna.b'); s = await see(p); say(s.chats.length === 2, 'SHARE-02 also after the second time', s.chats);
  });
  await part('turns', async (pc) => {
    const p = await pc(); await reg(p, 'anna.t'); await work(p, 'anna', 30); await out(p);
    await reg(p, 'budi.t'); let s = await see(p); say(is(s, none), 'two people: the second starts empty', s); say(s.min < 2, 'SHARE-11 and has used none of the time', s.min);
    await work(p, 'budi', 7); await go(p, 'profile.html'); await out(p); let l = await login(p, 'anna.t'); s = await see(p); say(is(s, all('anna', 30)) && s.min === 30 && !l.asked, 'SHARE-11 the first has her own again, minutes too', s);
    l = await login(p, 'budi.t'); s = await see(p); say(is(s, all('budi', 7)) && !l.asked, 'control: straight from one to the other', s);
    await go(p, 'profile.html'); s = await see(p); say(is(s, all('budi', 7)), 'and it stays so on the next page', s);
  });
  await part('anon', async (pc) => {
    for (const silent of [false, true]) for (const yes of [true, false]) {
      const n = (silent ? 's' : 'c') + (yes ? 'y' : 'n'), q = await pc(); await reg(q, 'anna.' + n); await q.evaluate(() => { localStorage.setItem('nc_ideas', JSON.stringify([{ t: 'phone idea', at: 1 }])); localStorage.setItem('nc_points', '30'); localStorage.setItem('nc_points_lifetime', '30'); return ncPush(); });
      const p = await pc({ lang: silent && yes ? 'id' : 'en' }); await work(p, 'loose', 40); let key = ''; if (silent) { key = await p.evaluate(() => ncNeedAccount().then((a) => ncPull().then(() => a.key))); await p.waitForTimeout(150); }
      const l = await login(p, 'anna.' + n, yes), s = await see(p); say(/1 (project|proyek)/.test(l.asked) && /40 (points|poin)/.test(l.asked), 'SHARE-14/18 ' + n + ' it asks whose it is', l);
      if (yes) { say(s.projects.join() === 'loose project' && s.ideas.length === 2 && s.pts === 70 && s.chats.length === 1 && s.photos.length === 1 && s.posts.length === 1, 'SHARE-14 ' + n + ' "mine": all of it joins, points added up', s); await p.evaluate(() => ncPush().catch(() => 0)); await p.evaluate(() => ncPull()); say((await see(p)).pts === 70, 'and it does not grow', s.pts); if (silent) say(await p.evaluate((k) => localStorage.nc_guest.includes(k), key), 'the key of the nameless account is kept'); }
      else { say(s.projects.length === 0 && s.ideas.join() === 'phone idea' && s.pts === 30 && !s.photos.length && !s.posts.length, 'SHARE-18 ' + n + ' "not mine": her account has only her own', s);
        await p.evaluate(() => ncPush().catch(() => 0)); await out(p); const g = await see(p); say(is(g, all('loose', 40)), 'SHARE-18 ' + n + ' and after signing out the other one has it all back', g); if (silent) say(await p.evaluate((k) => localStorage.nc_key === k, key), 'with its account'); }
    }
  });
  await part('fresh', async (pc) => {
    const p = await pc(); await reg(p, 'anna.f'); await work(p, 'anna', 30); await p.evaluate(() => { localStorage.setItem('nc_signed_out', '1'); ['nc_key', 'nc_code'].forEach((k) => localStorage.removeItem(k)); return ncStartFresh(); });
    const s = await see(p); say(s.projects.join() === 'anna project' && s.pts === 0 && s.name === '' && !s.ideas.length, 'SHARE-15 a new, empty account keeps the projects and nothing else', s);
    await p.evaluate(() => NC_ACCOUNT.register('anna.f2', 'correct horse 9')); await out(p); await login(p, 'anna.f'); const b = await see(p); say(is(b, all('anna', 30)), 'control: the old account has everything when it opens again', b);
  });
  await part('delete', async (pc) => {
    for (const how of ['same', 'other', 'out', 'keep']) {
      const p = await pc(), k = 'del.' + how; await reg(p, 'anna.' + k); await work(p, 'anna', 400); await p.evaluate(() => ncPush().catch(() => 0));
      if (how === 'out') await out(p); else await p.evaluate((keep) => NC_ACCOUNT.remove('', keep), how === 'keep' || how === 'same');
      const gone = await see(p); if (how === 'other') say(is(gone, none), 'SHARE-05 deleted, with the projects: nothing is left here', gone); if (how === 'keep') say(is(gone, { ...none, projects: ['anna project'] }), 'SHARE-05 deleted: only the projects stay', gone);
      if (how === 'same') { await go(p, 'profile.html'); await p.evaluate(async () => { localStorage.setItem('nc_points', '5'); localStorage.setItem('nc_points_lifetime', '5'); await ncNeedAccount(); await ncPush(); }); const d = JSON.stringify([...r.DB.map].filter(([x]) => x === 'save:x')) + JSON.stringify(JSON.parse(r.DB.map.get('save:' + await p.evaluate(() => localStorage.nc_key))).data); say(/"5"/.test(d) && !/anna/.test(d), 'SHARE-05 a silent account made afterwards sends nothing of the old one', d); }
      else { await reg2(p, 'budi.' + k, false); const s = await see(p); say(is(s, none), 'SHARE-05 (' + how + ') the next person starts empty', s); }
    }
  });
  async function reg2(p, u, yes) { const done = p.evaluate(([u, pw]) => NC_ACCOUNT.register(u, pw).then(() => 'in', (e) => 'no: ' + e.message), [u, PW]); for (let i = 0; i < 60; i++) { if (await Promise.race([done, p.waitForTimeout(100).then(() => 0)])) return; if (await p.locator('#ncwhose').count()) await p.click('#ncwhose [data-a="' + (yes ? 1 : 0) + '"]'); } }
  const ses = (p) => p.evaluate(() => Object.keys(sessionStorage).filter((k) => /^nc_(yt_|publish|trend|shape|thumb|gate)/.test(k)).sort().join());
  const passes = (p) => p.evaluate(() => { for (const k of ['nc_yt_up', 'nc_yt_t']) sessionStorage.setItem(k, JSON.stringify({ t: 'pass-' + k, exp: Date.now() + 3e6, id: 'UC1', title: "Anna's channel" })); sessionStorage.setItem('nc_publish_about', 'my secret'); });
  await part('passes', async (pc) => {
    const p = await pc(), ended = []; await p.c.route('https://oauth2.googleapis.com/**', (q) => { ended.push(decodeURIComponent(q.request().postData() || '')); return q.fulfill({ status: 200, body: '' }); });
    await reg(p, 'anna.p'); await passes(p); await login(p, 'anna.p'); say(await ses(p) === 'nc_publish_about,nc_yt_t,nc_yt_up', 'control SHARE-03: the same person signing in again keeps the connection', await ses(p));
    await out(p); await p.waitForTimeout(200); say(await ses(p) === '' && /pass-nc_yt_up/.test(ended.join()) && /pass-nc_yt_t/.test(ended.join()), 'SHARE-03 signing out ends both YouTube passes, at Google too', [await ses(p), ended]);
    await login(p, 'anna.p'); await passes(p); const q = await p.c.newPage(); await go(q, 'profile.html'); await passes(q); await out(q); await reg(q, 'budi.p'); await p.waitForTimeout(400); say(await ses(p) === '' && await ses(q) === '', 'SHARE-03 another account made in another tab: ended in both', [await ses(p), await ses(q)]);
    await passes(q); await q.evaluate(() => NC_ACCOUNT.remove('')); say(await ses(q) === '', 'SHARE-03 deleting the account ends them too', await ses(q));
  });
  const ED = async (c) => { const p = await c.newPage(); p.on('dialog', (d) => d.accept()); await p.goto(A + 'editor.html'); await p.waitForFunction(() => window.__ncStore && document.getElementById('ncpj-btn') && window.__ncSaveNow && !__ncLoading() && window.ncPull, null, { timeout: 30000 }); return p; };
  const pic = (p, id) => p.evaluate((id) => { const k = document.createElement('canvas'); k.width = k.height = 40; k.getContext('2d').fillRect(0, 0, 40, 40); const S = () => __ncStore.getState(); S().addAssets([{ id, name: id + '.png', kind: 'image', url: k.toDataURL(), duration: 5, width: 40, height: 40, thumbnail: '', createdAt: 1 }]); S().addClipFromAsset(id, S().tracks.find((x) => x.kind === 'video').id, 0); }, id);
  const files = async (p) => (await db(p, 'ncEditorMedia', 'files', '')).map((x) => x[0]).sort().join(), names = (p) => p.evaluate(() => __ncStore.getState().clips.map((c) => c.name).join());
  await part('sweep', async (pc) => {
    const p = await pc(); await reg(p, 'anna.s'); let e = await ED(p.c); await pic(e, 'holiday'); await e.evaluate(() => __ncSaveNow()); await e.close(); await out(p);
    await reg(p, 'budi.s'); e = await ED(p.c); await pic(e, 'budi1'); await e.evaluate(() => __ncSaveNow()); await db(e, 'ncEditorMedia', 'files', '', ['nobody', 'x']); await e.evaluate(() => __ncSaveNow());
    say(await files(e) === 'budi1,holiday', 'SHARE-01 the next person\'s save keeps her file (and a file of nobody goes)', await files(e));
    await e.close(); await out(p); await login(p, 'anna.s'); e = await ED(p.c); await e.waitForTimeout(800); say(await names(e) === 'holiday.png', 'SHARE-01 her clip is on the timeline again', await names(e)); await e.close();
  });
  await part('tabs', async (pc) => {
    const p = await pc(); let e = await ED(p.c); await pic(e, 'first'); await e.evaluate(() => __ncSaveNow()); await reg(p, 'anna.w'); await e.waitForTimeout(300); say(await e.locator('#ncother').count() === 0, 'control SHARE-13: the first account made while the editor is open is no change of person');
    await e.evaluate(() => { document.title = 'x'; __ncStore.getState().addTextClip(__ncStore.getState().tracks.find((x) => x.kind === 'text').id, 6, 'letter to my friend'); }); await p.waitForTimeout(100); await out(p); await e.waitForTimeout(700);
    say(await e.locator('#ncother').count() === 1, 'SHARE-13 the editor says the account has changed'); if (SHOTS) await e.screenshot({ path: SHOTS + '/other.png' }); await e.goto(A + 'offline.html'); await e.close();
    let s = await see(p); say(!s.projects.length, 'SHARE-13 its closing save is not left in the open', s.projects); await reg(p, 'budi.w'); await p.evaluate(() => ncPush().catch(() => 0)); s = await see(p); say(!s.projects.length && !JSON.stringify([...r.DB.map].filter(([k]) => /save:/.test(k)).slice(-1)).includes('letter'), 'SHARE-13 nor in the next account', s.projects);
    await out(p); await login(p, 'anna.w'); const t = await p.evaluate(() => Object.keys(localStorage).filter((k) => /^novaclip_project:/.test(k)).map((k) => localStorage[k]).join()); say(/letter to my friend/.test(t), 'SHARE-13 she has her last words back', t.length);
  });
  await part('photo', async (pc) => {
    const p = await pc(), ph = async () => { const q = await p.c.newPage(); q.on('dialog', (d) => d.accept()); await q.goto(A + 'photo.html'); await q.waitForFunction(() => window.NC_PHOTO && window.ncPull); await q.waitForTimeout(900); return q; }, open = (q) => q.evaluate(() => !!(NC_PHOTO.ready && NC_PHOTO.ready()));
    let q = await ph(); await q.evaluate(async () => { const k = document.createElement('canvas'); k.width = 60; k.height = 40; k.getContext('2d').fillRect(0, 0, 9, 9); const b = await new Promise((y) => k.toBlob(y)), t = new DataTransfer(); t.items.add(new File([b], 'a.png', { type: 'image/png' })); const i = document.getElementById('file'); i.files = t.files; i.dispatchEvent(new Event('change')); }); await q.waitForFunction(() => NC_PHOTO.ready()); await q.waitForTimeout(1500); await q.close();
    q = await ph(); say(await open(q), 'control: the photo is back after a reload'); await q.close(); await reg(p, 'anna.o'); q = await ph(); say(await open(q), 'SHARE-09 and after making an account'); await q.close(); await out(p); q = await ph(); say(!await open(q), 'SHARE-09 signed out: not for whoever comes next'); await q.close(); await login(p, 'anna.o'); q = await ph(); say(await open(q), 'SHARE-09 signed in: hers again'); await q.close(); await p.evaluate(() => NC_ACCOUNT.remove('')); say((await db(p, 'ncphoto', 'docs', '')).length === 0, 'SHARE-09 deleted with the account');
    /* the site's background, and what an older copy of the site left */
    await reg(p, 'cici.o'); await p.evaluate(() => ncBgVideo.put(new Blob(['x']))); await out(p); say(!await p.evaluate(() => ncBgVideo.get()), 'SHARE-12 the background video goes with its owner'); await login(p, 'cici.o'); await p.evaluate(() => ncOwned()); say(!!await p.evaluate(() => ncBgVideo.get()), 'SHARE-12 and comes back');
  });
  await part('old', async (pc) => {
    /* what older copies of the site did: hers put aside and never brought back, and work of a nameless account nobody can open */
    const p = await pc(); await reg(p, 'anna.l'); const of = await p.evaluate(() => localStorage.nc_data_of);
    await p.evaluate((of) => { const put = (t, w, pts) => { localStorage.setItem('nc_was:' + t + ':novaclip_projects', JSON.stringify([{ id: w, name: w, at: 5, clips: 1 }])); localStorage.setItem('nc_was:' + t + ':novaclip_project:' + w, '{"at":5,"clips":[{"id":"c"}],"assets":[]}'); localStorage.setItem('nc_was:' + t + ':nc_points', String(pts)); localStorage.setItem('nc_was:' + t + ':nc_points_lifetime', String(pts)); }; put(of, 'lost', 70); put('zz9', 'before', 40); put('nn1', 'budis', 9); localStorage.setItem('nc_was:nn1:nc_username', 'budi'); }, of);
    await go(p, 'profile.html'); await p.waitForSelector('#ncwhose'); let s = await see(p); say(s.projects.join() === 'lost' && s.pts === 70, 'SHARE-02 what was lost before is back at the next visit', s); const t = await p.innerText('#ncwhose'); say(/1 project, 40 points/.test(t), 'SHARE-14 the older work is offered', t);
    await p.click('#ncwhose [data-a="1"]'); await p.waitForTimeout(1500); await p.waitForFunction(() => window.ncPull && window.addPts); s = await see(p); say(s.projects.join() === 'before,lost' && s.pts === 110, 'and joins, points added up', s); await p.waitForTimeout(3000); say(await p.locator('#ncwhose').count() === 0, 'asked once; work of a named account is not offered');
  });
  await part('full', async (pc) => {
    const fill = (p, left) => p.evaluate((left) => { localStorage.removeItem('zz'); let n = 1 << 23, v = ''; while (n >= 1) { try { localStorage.setItem('zz', v + 'x'.repeat(n)); v += 'x'.repeat(n); } catch (e) {} n >>= 1; } localStorage.setItem('zz', v.slice(0, Math.max(0, v.length - left))); }, left);
    const a = await pc(); await reg(a, 'anna.v'); await work(a, 'anna', 30); await a.evaluate(() => ncPush());
    const z = await pc(); await fill(z, 0); const no = await login(z, 'anna.v'); say(/storage is full/.test(no.s), 'SHARE-17 no room at all: the form says why', no);
    const b = await pc(); await fill(b, 2600); const l = await login(b, 'anna.v'); let s = await see(b); say(l.s === 'in', 'SHARE-17 signing in with a nearly full browser', [l, s]); await b.waitForTimeout(1300); say(await b.evaluate(() => /penuh|full/i.test(document.body.innerText)), 'SHARE-17 and it says the project did not fit', s);
    await b.evaluate(async () => { localStorage.setItem('nc_ideas', '[]'); addPts(1); await ncPush(); }); await b.evaluate(() => localStorage.removeItem('zz')); const c = await pc(); await login(c, 'anna.v'); s = await see(c); say(s.projects.join() === 'anna project', 'SHARE-17 the account still has it', s.projects);
    await a.evaluate(() => { for (let i = 0; i < 60; i++) saveHist('S' + i, 'question ' + i + ' ' + 'abc '.repeat(40), 'answer'); }); await fill(a, 0); await out(a); s = await see(a); say(is(s, none), 'SHARE-17 signing out with a full browser leaves nothing in the open', s); await login(a, 'anna.v'); s = await see(a); say(s.projects.join() === 'anna project' && s.chats.length === 61, 'SHARE-17 and nothing was lost', [s.projects, s.chats.length]);
  });
  /* TWO DEVICES OF ONE PERSON. One of them has its clock ahead. */
  const pair = async (pc, u, ahead) => { const a = await pc(), b = await pc(); await reg(a, u); await login(b, u); if (ahead) await a.evaluate((ms) => { const n = Date.now; Date.now = () => n() + ms; }, ahead); return [a, b]; };
  const sync = async (p) => { await p.evaluate(() => ncPush().then(() => ncPull())); }, pj = (p, t) => p.evaluate((t) => { const old = JSON.parse(localStorage['novaclip_project:p1'] || 'null'), at = Math.max(Date.now(), old ? old.at + 1 : 0); localStorage.setItem('novaclip_project:p1', JSON.stringify({ at, clips: [{ id: t }], assets: [] })); localStorage.setItem('novaclip_projects', JSON.stringify([{ id: 'p1', name: 'Mine', at, clips: 1 }])); }, t);
  const film = (p) => p.evaluate(() => JSON.parse(localStorage.novaclip_projects || '[]').map((x) => (JSON.parse(localStorage['novaclip_project:' + x.id] || 'null') || { clips: [{ id: 'gone' }] }).clips[0].id).sort().join());
  await part('clock', async (pc) => {
    for (const min of [0, 10, 1440]) {
      const [a, b] = await pair(pc, 'anna.k' + min, min * 60000); await pj(a, 'phone'); await a.evaluate(() => { localStorage.setItem('nc_name', 'Phone name'); }); await sync(a); await b.evaluate(() => ncPull()); say(await film(b) === 'phone', min + ' min ahead: it arrives', await film(b));
      await pj(b, 'laptop'); await b.evaluate(() => { localStorage.setItem('nc_name', 'Laptop name'); }); await sync(b); await a.evaluate(() => ncPull()); const n = await a.evaluate(() => localStorage.nc_name), m = await b.evaluate(() => localStorage.nc_name);
      say(await film(b) === 'laptop' && await film(a) === 'laptop' && n === 'Laptop name' && m === n, 'SHARE-06 ' + min + ' min ahead: the other device\'s work stays, on both', [await film(a), await film(b), n, m]);
      await pj(a, 'A3'); await pj(b, 'B3'); await sync(b); await sync(a); await b.evaluate(() => ncPull()); say(await film(a) === 'A3,B3' && await film(b) === 'A3,B3', 'SHARE-06 ' + min + ' min: both changed, both kept', [await film(a), await film(b)]);
    }
  });
  await part('ideas', async (pc) => {
    const save = (p, t) => p.evaluate((t) => { const l = JSON.parse(localStorage.nc_ideas || '[]'); l.unshift({ title: t, at: Date.now() }); localStorage.setItem('nc_ideas', JSON.stringify(l)); }, t), list = (p) => p.evaluate(() => JSON.parse(localStorage.nc_ideas || '[]').map((x) => x.title).sort().join());
    for (const first of [0, 1]) { const d = await pair(pc, 'anna.i' + first), [a, b] = d; await save(a, 'old'); await sync(a); await b.evaluate(() => ncPull()); await save(a, 'bus'); await save(b, 'home'); await sync(d[first]); await sync(d[1 - first]); await d[first].evaluate(() => ncPull());
      say(await list(a) === 'bus,home,old' && await list(b) === 'bus,home,old', 'SHARE-07 both ideas are kept, order ' + first, [await list(a), await list(b)]);
      await a.evaluate(() => localStorage.setItem('nc_ideas', JSON.stringify(JSON.parse(localStorage.nc_ideas).filter((x) => x.title !== 'old')))); await save(b, 'new'); await sync(a); await sync(b); await sync(a); say(await list(a) === 'bus,home,new' && await list(b) === 'bus,home,new', 'SHARE-07 a deleted one stays deleted', [await list(a), await list(b)]); }
    const [a, b] = await pair(pc, 'anna.av'), face = (p) => p.evaluate(() => ncAvatarRaw()), shop = await a.evaluate(() => NC_AVATAR_SHOP[0].m); await a.evaluate((v) => { localStorage.setItem('nc_avatars', JSON.stringify([v])); localStorage.setItem('nc_avatar', v); }, shop); await sync(a); await b.evaluate(() => ncPull()); say(await face(b) === shop, 'REST-03 the face somebody wears goes along', await face(b));
    await b.evaluate(() => localStorage.setItem('nc_avatar', '\u{1F98A}')); await sync(b); await sync(a); say(await face(a) === '\u{1F98A}', 'REST-03 the newest choice wins', await face(a)); await a.evaluate(() => localStorage.setItem('nc_avatar', 'data:image/jpeg;base64,AAAA')); await sync(a); await sync(b); say(!JSON.stringify([...r.DB.map]).includes('base64,AAAA') && /^data:/.test(await face(a)), 'control REST-03: a picture of their own is never sent');
  });
  /* WHAT IS BEING TYPED: a lesson among Studio's drafts, a box with a key of its own, news that was read. */
  await part('typed', async (pc) => {
    const p = await pc(), lesson = (t) => JSON.stringify({ academy: { now: { title: t }, id: '', name: '' } });
    const put = (v, news) => p.evaluate(([l, v, news]) => { const it = JSON.stringify({ v, of: localStorage.nc_data_of || '', at: Date.now() }); localStorage.setItem('nc_studio_drafts', l); localStorage.setItem('nc_news_seen', news); localStorage.setItem('nc_draft_later', it); sessionStorage.setItem('nc_draft_later', it); }, [lesson(v), v, news]);
    const got = () => p.evaluate(() => { const j = (x) => JSON.parse(x || 'null'), a = j(localStorage.nc_draft_later), d = j(localStorage.nc_studio_drafts); return [d && d.academy ? d.academy.now.title : '', a ? a.v : '', a ? a.of === (localStorage.nc_data_of || '') : null, localStorage.nc_news_seen || '', sessionStorage.nc_draft_later ? 1 : 0].join('|'); });
    await reg(p, 'anna.y'); await put('anna', '900'); say(await got() === 'anna|anna|true|900|1', 'control: it is hers', await got());
    await out(p); say(await got() === '||||0', 'SHARE-02 signed out: no lesson, no text, no news of hers', await got());
    await reg(p, 'budi.y'); say(await got() === '||||0', 'SHARE-02 and none for the next one', await got()); await put('budi', '5'); await out(p);
    await login(p, 'anna.y'); say(await got() === 'anna|anna|true|900|0', 'SHARE-02 hers come back', await got()); await out(p);
    /* without an account, only a lesson half written: asked about, and kept */
    await p.evaluate((l) => { localStorage.setItem('nc_studio_drafts', l); }, lesson('nobody')); await go(p, 'profile.html');
    const l = await login(p, 'budi.y', false); say(/1 note/.test(l.asked), 'SHARE-01 a lesson alone is work too', l); say((await got()).startsWith('budi|budi|true'), 'and "not mine" leaves his alone', await got());
    const q = await pc(); await q.evaluate(() => localStorage.setItem('nc_studio_drafts', JSON.stringify({ script: { a: 'mine' } }))); await login(q, 'anna.y', true); say(/mine/.test(await q.evaluate(() => localStorage.nc_studio_drafts || '')), 'control: "mine" takes it along');
    say(await p.evaluate(() => { const o = ncJoinVal('nc_studio_drafts', '{"script":{"a":"x"}}', '{"academy":{"now":{"title":"t"}}}', true); return Object.keys(JSON.parse(o)).sort().join(); }) === 'academy,script', 'SHARE-14 two sets of drafts are put together, not one over the other');
    await p.evaluate(() => { localStorage.setItem('nc_draft_x', JSON.stringify({ v: 'z', of: 'old', at: 1 })); ncOwnMove('old', localStorage.nc_data_of); }); say(await p.evaluate(() => JSON.parse(localStorage.nc_draft_x).of === localStorage.nc_data_of), 'and a text goes along when the work moves to another account');
  });
  /* THE AGE IS THE ACCOUNT'S. */
  const minor = (c) => { const v = JSON.parse(r.DB.map.get('minor:' + c.replace(/^NOVA|-/g, '')) || '{}'); return v.age; }, setAge = (p, n) => p.evaluate((n) => { localStorage.setItem('nc_user_age', String(n)); localStorage.removeItem('nc_age_at'); }, n);
  const soc = async (p) => { await go(p, 'socials.html'); await p.waitForTimeout(700); return p.evaluate(() => [ncAge(), !!document.getElementById('ncRuleWall')]); };
  await part('age', async (pc) => {
    const p = await pc(); await setAge(p, 14); const code = await reg(p, 'kid.a'); let s = await soc(p); say(minor(code) === 14 && s[0] === 14 && !s[1], 'control: the child is 14 and Socials is open', [minor(code), s]);
    const own = await pc(); await setAge(own, 41); const pcode = await reg(own, 'mum.a'); await soc(own); say(minor(pcode) === 41, 'control: the parent is 41', minor(pcode));
    await go(own, 'profile.html'); await login(own, 'kid.a'); s = await soc(own); say(minor(code) === 14 && s[0] === 14 && !s[1], 'SRV-15 the parent signs in to it on their own phone: it stays 14', [minor(code), s]); await go(own, 'profile.html'); await out(own); await own.waitForTimeout(200); say(await own.evaluate(() => ncAge()) === 41, 'SRV-15 and that phone has its own answer back', await own.evaluate(() => ncAge()));
    await go(p, 'profile.html'); await out(p); await login(p, 'mum.a'); await soc(p); await go(p, 'profile.html'); await out(p); say(await p.evaluate(() => ncAge()) === 14, 'SHARE-16 the parent was here for a moment: the browser is 14 again', await p.evaluate(() => ncAge())); await login(p, 'kid.a'); s = await soc(p); say(minor(code) === 14 && minor(pcode) === 41 && s[0] === 14 && !s[1], 'SHARE-16 and so is the child\'s account, with Socials open', [minor(code), minor(pcode), s]);
    const y = await pc(); await setAge(y, 11); await go(y, 'index.html'); say(await y.evaluate(() => !!document.getElementById('ncAgeGate')), 'control: 11 is closed'); await go(y, 'profile.html'); await login(y, 'mum.a'); await y.waitForTimeout(500); say(await y.evaluate(() => ncAge()) < 13, 'control: and stays closed whoever signs in');
  });
  await part('kidage', async (pc) => {
    const lap = await pc(), ph = await pc({ lang: 'id' }); await setAge(lap, 17); const code = await reg(lap, 'kid.k'); await soc(lap); r.DB.map.set('rpin:' + code.replace(/^NOVA|-/g, ''), require('crypto').createHash('sha256').update('novaclip-salt-v1:24680').digest('hex'));
    await lap.evaluate(() => { localStorage.setItem('nc_kid_age', '14'); saveHist('AI', 'private question', 'a'); }); await login(ph, 'kid.k'); await ph.evaluate(() => saveHist('AI', 'pertanyaan rahasia', 'a'));
    const dash = async (p) => { await go(p, 'parent.html'); await p.waitForTimeout(500); await p.fill('#pin', '24680'); await p.click('#pinbtn'); await p.waitForFunction(() => document.getElementById('dash').style.display === 'block'); await p.waitForTimeout(900); return p.evaluate(() => document.getElementById('actlog').textContent); };
    await dash(lap); const st = await lap.evaluate(() => ncApi('/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: localStorage.nc_key, code: localStorage.nc_code }) })); say(st.kidAge === 14 && st.age === 17, 'NEW-05 an age typed before goes up once the PIN is given', [st.kidAge, st.age]);
    say(/pertanyaan rahasia/.test(await dash(ph)), 'NEW-05 the other device shows the questions of a child of 14'); await ph.evaluate(() => { document.querySelectorAll('.pdtab,[role=tab]').forEach((b) => { if (document.getElementById('kidAgeRow').offsetParent === null) b.click(); }); }); say(await ph.locator('#kidAgeRow').isVisible(), 'SRV-15 the parent can correct it'); if (SHOTS) { await ph.evaluate(() => { document.getElementById('kidAgeRow').scrollIntoView({ block: 'center' }); }); await ph.waitForTimeout(300); await ph.screenshot({ path: SHOTS + '/kidage-id.png' }); }
    await ph.fill('#kidAgeNow', '15'); await ph.click('#kidAgeSave'); await ph.waitForTimeout(700); say(minor(code) === 15, 'SRV-15 and it is saved to the account', [minor(code), await ph.innerText('#kidAgeOut')]);
  });
  /* THE RECOVERY CODE: shown once, in one card, wherever an account is made; and answers that get lost. */
  const CODE = /NOVA(-[A-Z2-9]{4}){4}/, lose = async (p, path) => { let n = 0; await p.c.route('**' + path, async (q) => { if (n++ || q.request().method() !== 'POST') return q.fallback(); await r.srv.fetch(new Request(q.request().url(), { method: 'POST', headers: { origin: A.slice(0, -1), 'content-type': 'application/json', 'cf-connecting-ip': '9.8.7.' + (++ip) }, body: q.request().postData() }), r.senv, {}); return q.abort(); }); };
  const opens = (p, c) => p.evaluate((c) => ncApi('/account/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recovery: c }) }).then(() => true, () => false), c);
  const form = async (p, u, pw) => { await p.fill('#nUser', u); await p.fill('#nPass', pw || PW); await p.click('#newGo'); };
  await part('code', async (pc) => {
    const p = await pc({ lang: 'id' }); await form(p, 'sari.c'); await p.waitForSelector('#ncreccard'); await p.waitForTimeout(500); const t = await p.innerText('#ncreccard'); say(CODE.test(t) && /Sudah kucatat/.test(t) && /Salin/.test(t) && /Simpan sebagai gambar/.test(t) && !/Write|only way/.test(t), 'PHONE-34 the code has its own card, in Indonesian', t); if (SHOTS) await p.screenshot({ path: SHOTS + '/code-id.png' });
    say(!await p.locator('#newGo').isVisible() && await p.inputValue('#nPass') === '', 'PHONE-34 the form is gone and the password with it'); await p.waitForTimeout(2500); say(await p.locator('#ncreccard').count() === 1, 'PHONE-34 it stays'); const dl = p.waitForEvent('download'); await p.click('#ncrecpic'); say(/\.png$/.test((await dl).suggestedFilename()), 'and can be kept as a picture'); await p.click('#ncrecok'); say(await opens(p, CODE.exec(t)[0]), 'the code opens the account'); await go(p, 'profile.html'); await p.waitForTimeout(700); say(await p.locator('#ncnocode').count() === 0, 'control PHONE-35: no line for who has a code');
    /* the card of the first visit */
    const q = await pc({ lang: 'id' }); await q.evaluate(() => { ['nc_signup_skipped', 'nc_username'].forEach((k) => localStorage.removeItem(k)); localStorage.setItem('nc_signup_due', '1'); localStorage.setItem('nc_tour_done', '1'); localStorage.setItem('nc_category_asked', '1'); }); await q.goto(A + 'index.html'); await q.waitForSelector('#ncSignup', { timeout: 9000 }); const c = await q.innerText('#ncSignup'); say(!/Not right now|An account keeps/.test(c), 'PHONE-35 the card is in Indonesian', c);
    await q.fill('#ncSuUser', 'sari.d'); await q.fill('#ncSuPass', PW); await q.click('#ncSuGo'); await q.waitForSelector('#ncreccard'); say(CODE.test(await q.innerText('#ncreccard')) && await q.locator('#ncSignup').count() === 0, 'PHONE-35 it gives a code too'); await q.click('#ncrecok');
    /* made one before this: no code */
    const o = await pc({ lang: 'id' }); await reg(o, 'sari.e'); for (const u of ['index.html', 'profile.html']) { await go(o, u); await o.waitForSelector('#ncnocode'); await o.waitForTimeout(400); say(/belum punya kode/.test(await o.innerText('#ncnocode')) && await o.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'PHONE-35 the line on ' + u); if (SHOTS) await o.screenshot({ path: SHOTS + '/line-' + u + '.png' }); } await o.click('#ncnocode button'); await o.waitForSelector('#ncreccard'); await o.click('#ncrecok'); say(await o.locator('#ncnocode').count() === 0, 'PHONE-35 and it goes when the code is made');
  });
  await part('lost', async (pc) => {
    const p = await pc(); p.on('dialog', (d) => d.accept()); await lose(p, '/account/register'); await form(p, 'lost.a'); await p.waitForSelector('#ncreccard', { timeout: 15000 }); const c1 = CODE.exec(await p.innerText('#ncreccard'))[0]; await p.click('#ncrecok'); say(await p.locator('#inBox').isVisible(), 'PHONE-09 the answer to "Create it" is lost: signed in all the same');
    await p.waitForTimeout(400); await lose(p, '/account/recovery'); await p.click('#recGo'); await p.waitForFunction(() => /know/.test(document.getElementById('inSay').textContent)); say(await opens(p, c1), 'PHONE-09 a new code is lost: the old one still works', await p.innerText('#inSay')); await p.click('#recGo'); await p.waitForSelector('#ncreccard'); await p.waitForTimeout(500); const c2 = CODE.exec(await p.innerText('#ncreccard'))[0]; say(await opens(p, c2) && !await opens(p, c1), 'PHONE-09 and it ends once the new one is on the screen'); await p.click('#ncrecok');
    await lose(p, '/account/password'); await p.click('#pwBtn'); await p.fill('#pwOld', PW); await p.fill('#pwNew', 'another horse 10'); await p.click('#pwGo'); await p.waitForFunction(() => /Changed/.test(document.getElementById('inSay').textContent), null, { timeout: 15000 }).then(() => say(true, 'PHONE-09 a password that was changed says so'), async () => say(false, 'PHONE-09 a password that was changed says so', await p.innerText('#inSay')));
    /* control: nothing arrived at all */
    const z = await pc(); await z.c.route(/account\/(register|login)/, (q) => q.abort()); await form(z, 'lost.z'); await z.waitForFunction(() => /know/.test(document.getElementById('newSay').textContent), null, { timeout: 25000 }); say(!/did not work/i.test(await z.innerText('#newSay')), 'PHONE-09 nobody knows: it says so', await z.innerText('#newSay'));
  });
  /* SMALL THINGS: blocked storage, one clock for all windows, a phone on its side, a parent's first page. */
  const bare = async (o, init) => { const c = await r.newCtx({ ip: '9.7.0.' + (++ip), ...o }), p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => bad.push(String(e))); if (init) await c.addInitScript(init); p.c = c; return p; };
  await part('small', async () => {
    for (const l of ['en-US', 'id-ID']) { const p = await bare({ viewport: { width: 360, height: 740 }, locale: l }, () => { for (const n of ['localStorage', 'sessionStorage']) Object.defineProperty(window, n, { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } }); });
      for (const u of ['index.html', 'profile.html']) { await p.goto(A + u); await p.waitForTimeout(900); const t = await p.evaluate(() => (document.getElementById('ncnostore') || {}).textContent || ''); say(l === 'id-ID' ? /Izinkan cookie/.test(t) : /Allow cookies/.test(t), 'SHARE-10 storage blocked, ' + l + ' ' + u + ' says so', t); if (u === 'profile.html') say(/cookie/i.test(await p.evaluate(() => document.getElementById('newSay').textContent)), 'SHARE-10 also before "Create it"'); if (SHOTS) await p.screenshot({ path: SHOTS + '/nostore-' + l + u + '.png' }); } await p.c.close(); }
    const ok = await bare({}); await ok.goto(A + 'profile.html'); await ok.waitForTimeout(500); say(await ok.locator('#ncnostore').count() === 0, 'control SHARE-10: storage that works, no line'); await ok.c.close();
    for (const [w, h] of [[640, 280], [360, 560]]) { const p = await bare({ viewport: { width: w, height: h }, locale: 'id-ID' }); await p.goto(A + 'start.html'); await p.waitForSelector('#ncAgeGate'); await p.waitForTimeout(400);
      const x = await p.evaluate(() => { const o = document.getElementById('ncAgeGate'), v = (q) => { const e = o.querySelector(q); e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }; return [v('h2'), v('#ncAgeGo'), v('a[href="parent.html"]'), v('h2')]; }); say(x.every(Boolean), 'PHONE-01 age question at ' + w + 'x' + h + ': everything can be reached', x); if (SHOTS) await p.screenshot({ path: SHOTS + '/age-' + w + '.png' });
      const wh = await p.evaluate(() => { const e = document.getElementById('ncWheel'), a = e.scrollTop; e.scrollTop = a + 200; return [a, e.scrollTop]; }); say(wh[1] > wh[0], 'control: the wheel scrolls by itself', wh);
      await p.evaluate(() => localStorage.setItem('nc_user_age', '9')); await p.goto(A + 'start.html'); await p.waitForSelector('#ncAgeGate h2'); say(await p.evaluate(() => { const a = document.querySelector('#ncAgeGate a[href*="report"]'); a.scrollIntoView({ block: 'nearest' }); const b = a.getBoundingClientRect(), h = document.querySelector('#ncAgeGate h2'); h.scrollIntoView({ block: 'nearest' }); return b.bottom <= innerHeight && b.top >= 0 && h.getBoundingClientRect().top >= 0; }), 'PHONE-01 and the "under 13" card'); await p.c.close(); }
  });
  await part('time', async (pc) => {
    for (const n of [1, 3]) { const p = await pc(), all = [p]; for (let i = 1; i < n; i++) { const q = await p.c.newPage(); await go(q, 'history.html'); all.push(q); } await go(p, 'history.html'); for (const q of all) await q.evaluate(() => dispatchEvent(new Event('pointerdown')));
      const used = () => p.evaluate(() => [Number(localStorage.nc_st_used || 0), (JSON.parse(localStorage.nc_st_log || '{}')[ncStDay()] || { ms: 0 }).ms]), a = await used(), t = Date.now(); await p.waitForTimeout(8000); const b = await used(), real = Date.now() - t; say(Math.abs(b[0] - a[0] - real) < 2000 && Math.abs(b[1] - a[1] - real) < 2000, 'EXT-17 ' + n + ' window(s) in view, ' + Math.round(real / 1000) + ' s count once', [b[0] - a[0], b[1] - a[1], real]); }
    const p = await pc(); await p.evaluate(() => localStorage.setItem('nc_st_lock', String(Date.now() + 3 * 864e5))); await go(p, 'history.html'); await p.waitForTimeout(1500); let t = await p.innerText('#ncstcd'); say(/^1[45]:/.test(t), 'EXT-19 a break written by a wrong clock is 15 minutes at most', t);
    await p.evaluate(() => localStorage.setItem('nc_st_lock', String(Date.now() + 5 * 6e4))); await p.waitForTimeout(1200); t = await p.innerText('#ncstcd'); say(/^(5:00|4:)/.test(t), 'control: an ordinary break goes on', t);
  });
  await part('role', async (pc) => {
    const p = await pc({ lang: 'id' }); await go(p, 'index.html'); await p.waitForTimeout(400); say(await p.locator('#ncparcard').count() === 0, 'control PHONE-33: a creator sees the page as it was'); await p.evaluate(() => localStorage.setItem('nc_role', 'parent')); await go(p, 'index.html'); await p.waitForSelector('#ncparcard'); await p.waitForTimeout(400); say(/Dasbor Keluarga/.test(await p.innerText('#ncparcard')), 'PHONE-33 a parent meets the Family Dashboard first', await p.innerText('#ncparcard')); if (SHOTS) await p.screenshot({ path: SHOTS + '/role.png' });
    say(await p.evaluate(() => ncPhoneItems()[0][0]) === 'parent.html' && await p.evaluate(() => NC_NAV[0].items[0][0]) === 'parent.html', 'PHONE-33 and in both menus');
    const w = await bare({ viewport: { width: 360, height: 640 } }); await w.goto(A + 'offline.html'); await w.evaluate(() => { localStorage.setItem('nc_user_age', '15'); localStorage.setItem('nc_consent', 'no'); localStorage.setItem('nc_tour_done', '1'); localStorage.setItem('nc_username', 'mia12'); }); await w.goto(A + 'ai.html'); await w.waitForSelector('#ncRoleParent', { timeout: 20000 }); await w.click('#ncRoleParent'); await w.click('#ncParentBack'); say(await w.isVisible('#ncRoleCreator') && await w.evaluate(() => ncRole()) === '', 'PHONE-33 pressed by accident: there is a way back'); await w.click('#ncRoleCreator'); await w.click('#ncCatNameSkip'); say(await w.evaluate(() => document.activeElement.id) === 'ncCatH2', 'PHONE-33 the last question does not open the keyboard over the choices', await w.evaluate(() => document.activeElement.id)); await w.c.close();
  });
  say(!bad.length, 'no script errors', [...new Set(bad)].slice(0, 4));
  await r.b.close(); console.log(fails ? fails + ' failed' : 'all good'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack || e); process.exit(1); });
