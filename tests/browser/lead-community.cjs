/* Community and the Academy on a 360px phone, against the real server code. R4SOC-02, 03, 04, 07, 11, 13, 14. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(); let ipn = 0;
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.7.7.' + (++ipn) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const user = async (name) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: 15 }); return u; };
  const ana = await user('Ana'), budi = await user('Budi'), bare = (c) => c.replace(/^NOVA|-/g, ''), put = (k, v) => r.senv.DB.put(k, JSON.stringify(v));
  await call('/post', { ...budi, text: 'hello everyone here' });
  const g = await call('/groups/create', { ...ana, groupName: 'team edit' }); await call('/groups/join', { ...budi, group: g.id });
  await call('/post', { ...budi, text: 'only for the group', room: 'g-' + g.id });
  const ha = (await call('/friends', ana)).handle; await call('/friends/add', { ...budi, friend: ha });
  await put('teach:' + bare(budi.code), { ok: true, by: 'pin', age: 15, at: 1 }); await put('certof:' + budi.key, { serial: 'X', tier: 'basic', iso: '2026-01-01', name: 'Budi' });
  const L = { blurb: 'Make cuts land', desc: 'Mark beats.', cat: 'editing', level: 'starter', price: 0, coins: 0, content: 'Step 1: mark the beats.\nStep 2: cut at each mark and listen again, then move every clip to the nearest one.' };
  await call('/academy/publish', { ...budi, ...L, title: 'The window lesson' }); await new Promise((k) => setTimeout(k, 4200)); const id = (await call('/academy/publish', { ...budi, ...L, title: 'The second lesson' })).id;
  say(!!id, 'setting up'); const errs = [];
  const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 160))); p.on('dialog', (d) => d.accept('I do not know them'));
  await seed(p, { nc_lang: 'en', nc_key: ana.key, nc_code: ana.code, nc_name: 'Ana', nc_avatar: 'data:image/png;base64,AAAA' });
  await p.goto('https://novaclip.org/community.html'); await p.waitForSelector('.post');
  /* a slow answer for the group, and back to Everyone before it lands */
  await p.evaluate(() => { const f = window.fetch; window.fetch = function (u, o) { const slow = /\/feed$/.test(String(u && u.url || u)) && /"g-/.test((o && o.body) || ''); return slow ? new Promise((k) => setTimeout(k, 700)).then(() => f(u, o)) : f(u, o); }; });
  await p.waitForFunction(() => document.getElementById('room').options.length > 1);
  await p.selectOption('#room', 'g-' + g.id); await p.selectOption('#room', 'main'); await p.waitForTimeout(1300);
  const shown = await p.innerText('#posts'); say(/hello everyone/.test(shown) && !/only for the group/.test(shown), "a group's posts do not land under Everyone", shown);
  await p.selectOption('#room', 'g-' + g.id); await p.waitForTimeout(1100); say(/only for the group/.test(await p.innerText('#posts')), 'control: the group shows its own');
  await p.fill('#say', 'from ana'); await p.click('#postBtn'); await p.waitForFunction(() => /from ana/.test(document.getElementById('posts').innerText));
  say(await p.locator('#posts img').count() === 0, 'an uploaded picture is a star, not a broken picture');
  await p.click(".tab[data-p='groups']"); say(await p.getAttribute('#grJoin', 'autocapitalize') === 'none', 'the group code box does not capitalise');
  await p.click(".tab[data-p='friends']"); say(await p.locator('[data-rq]').count() === 1, 'a friend request has a Report');
  say(await p.evaluate(() => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll('.fr button')].every((b) => b.getBoundingClientRect().right <= 360)), 'and it fits 360 pixels');
  await p.click('[data-rq]'); await p.waitForFunction(() => /No requests/.test(document.getElementById('reqs').innerText)); say(true, 'reported, and gone from the list');
  await p.route('**/friends', (x) => x.abort()); await p.route('**/groups', (x) => x.abort()); await p.reload(); await p.waitForTimeout(1500);
  say(/Could not load/.test(await p.textContent('#reqs')) && /Could not load/.test(await p.textContent('#groups')), 'no connection is said, not left blank');
  /* the Academy */
  const a = await c.newPage(); a.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await a.goto('https://novaclip.org/academy.html'); await a.waitForSelector("#shelf button[data-id='" + id + "']"); await a.waitForTimeout(600);
  say(/NovaCoins/.test(await a.textContent('#acCoins')), 'the coins tile has a number', await a.textContent('#acCoins'));
  await a.click("#shelf button[data-id='" + id + "']"); await a.waitForSelector('#r-keep'); say(/Free to read/.test(await a.textContent('#r-out')), 'free to read is not yours to keep');
  say(/beats\.\nStep 2/.test(await a.innerText('#r-body')), 'the lesson has its lines');
  await a.click('#r-keep'); await a.waitForFunction(() => /Yours to keep/.test(document.getElementById('r-out').textContent)); say(await a.locator('.starbtn').count() === 5, 'kept: it is theirs, and can be rated');
  say((await call('/academy/mine', ana)).bought.length === 1, 'and it is in the lessons they have');
  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
