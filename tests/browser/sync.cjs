/* ONE ACCOUNT ON TWO DEVICES, and the key change that was cut short. The real pages over the real
   accounts worker. SITE=/another/copy runs it there.   node tests/browser/sync.cjs [sync|key] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok || more === undefined ? '' : JSON.stringify(more)); };
const step = async (what, fn) => { try { await fn(); } catch (e) { say(false, what, String(e).slice(0, 220)); } };
const A = 'https://novaclip.org/', want = process.argv[2] || 'all', SHOTS = process.env.SHOTS;
(async () => {
  const r = await rig(), bad = [];
  const device = async (x, ip) => { const c = await r.newCtx({ viewport: { width: 360, height: 740 }, ip }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => bad.push(String(e))); await seed(p, x); p.ctx = c; return p; };
  const go = async (p, u) => { await p.goto(A + u); await p.waitForFunction(() => window.ncPull && window.addPts && document.getElementById('ncpts')); };
  const push = async (p) => { await p.waitForTimeout(3100); return p.evaluate(() => ncPush().then(String, (e) => 'no: ' + e.message)); };
  const nums = (p) => p.evaluate(() => ({ life: getPtsLifetime(), bal: getPts(), spent: getPtsSpent(), sk: getSkills() }));
  if (want !== 'key') {
    const a = await device({ nc_points: '112', nc_points_lifetime: '112', nc_skills: '{"focus":10}', nc_lang: 'en' }, '5.5.5.5'); await go(a, 'history.html');
    const who = await a.evaluate(() => ncNeedAccount(true)); await push(a);
    const b = await device({ nc_key: who.key, nc_code: who.code, nc_lang: 'en' }, '5.5.5.6'); await go(b, 'history.html'); await b.evaluate(() => ncPull());
    say((await nums(b)).life === 112, 'the second device has the account', await nums(b));
    await step('R4NOVA-04', async () => {
      await a.evaluate(() => { addPts(50, 'edit'); for (let i = 0; i < 5; i++) logSkill('focus'); }); await b.evaluate(() => { addPts(30, 'edit'); for (let i = 0; i < 5; i++) logSkill('focus'); });
      await push(a); await push(b); await a.evaluate(() => ncPull()); let x = await nums(a), y = await nums(b);
      say(x.life === 192 && y.life === 192, 'R4NOVA-04 what each earned is added up', [x, y]); say(x.sk.focus === 20 && y.sk.focus === 20, 'R4NOVA-04 and so are the skills', [x.sk, y.sk]);
      await a.evaluate(() => spendPts(60)); await b.evaluate(() => spendPts(60)); await push(a); await push(b); await a.evaluate(() => ncPull()); x = await nums(a); y = await nums(b);
      say(x.spent === 120 && y.bal === 72 && x.bal === 72, 'R4NOVA-04 and what each spent', [x, y]);
      for (let i = 0; i < 3; i++) { await push(a); await push(b); await a.evaluate(() => ncPull()); await b.evaluate(() => ncPull()); } x = await nums(a); say(x.life === 192 && x.sk.focus === 20, 'and it does not grow by itself', x);
    });
    await step('R4NOVA-05', async () => {
      await a.evaluate(() => { const l = {}; let d = new Date(); for (let i = 0; i < 10; i++) { l[ncStDay(d)] = { ms: 1e6, breaks: 0 }; d.setDate(d.getDate() - 1); } localStorage.setItem('nc_st_log', JSON.stringify(l)); });
      await push(a); await b.evaluate(() => ncPull()); const s = await b.evaluate(() => ncStreakState()); say(s.n === 10 && s.best === 10, 'R4NOVA-05 the streak is the same on both', s);
      const sent = JSON.stringify(JSON.parse(r.DB.map.get('save:' + who.key)).data); say(!/nc_st_log|"ms"/.test(sent), 'and the minutes stay in the browser');
    });
    await step('R4NOVA-02/03', async () => {
      await push(b); await push(a); await a.evaluate(() => { document.getElementById('langpick') ? 0 : 0; ncLangChosen(); applyLang('fr'); }); await push(a); await go(b, 'progress.html'); await b.evaluate(() => { sessionStorage.removeItem('nc_pulled_at'); return ncPull(); });
      say((await b.evaluate(() => localStorage.nc_lang)) === 'fr', 'R4NOVA-03 a language chosen on one reaches the other', await b.evaluate(() => localStorage.nc_lang)); await push(b); await a.evaluate(() => ncPull()); say((await a.evaluate(() => localStorage.nc_lang)) === 'fr', 'R4NOVA-03 and is not undone');
      await push(b); await push(a); const w = r.DB.w.length, was = await a.evaluate(() => localStorage.nc_key_at); await go(a, 'progress.html'); say((await a.evaluate(() => localStorage.nc_key_at)) === was, 'R4NOVA-02 opening a page is not a change'); await push(a); say(r.DB.w.length === w, 'R4NOVA-02 and costs no write', r.DB.w.slice(w));
    });
    await step('R4NOVA-01/11, R4ACC-14', async () => {
      const pj = (t) => { const at = Date.now(); localStorage.setItem('novaclip_project:p1', JSON.stringify({ at, v: t })); localStorage.setItem('novaclip_projects', JSON.stringify([{ id: 'p1', name: 'Mine', at }])); };
      await a.evaluate(pj, 'first'); await push(a); await b.evaluate(() => ncPull());
      await a.evaluate(pj, 'from A'); const sent = await a.evaluate(() => new Promise((go) => { let got = null; navigator.sendBeacon = (u, body) => { got = { u, type: body.type, body }; return true; }; localStorage.removeItem('nc_beacon_at'); ncSyncSoon(); dispatchEvent(new Event('pagehide')); if (!got) return go(null); got.body.text().then((t) => go({ u: got.u, type: got.type, text: t })); }));
      say(!!sent && /^text\/plain/.test(sent.type), 'R4NOVA-01 the save made on leaving needs no permission first', sent && sent.type); say(await a.evaluate(() => !!ncPending()), 'R4ACC-14 and is not written down as done');
      if (sent) { for (const k of [...r.DB.map.keys()]) if (k.startsWith('rl:')) r.DB.map.delete(k); await a.waitForTimeout(6000); const x = await r.srv.fetch(new Request(sent.u, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'CF-Connecting-IP': '7.7.7.7' }, body: sent.text }), { ...r.senv, DB: { ...r.DB, put: async () => {} } }, {}); say(x.status === 200, 'R4NOVA-01 and the server reads it', [x.status, await x.text()]); }
      /* it was lost, and the other device saves its own */
      await b.waitForTimeout(20); await b.evaluate(pj, 'from B'); await push(b); await a.evaluate(() => ncPull()); const all = await a.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('novaclip_project:')).map((k) => JSON.parse(localStorage[k]).v).sort()); say(all.join() === 'from A,from B', 'R4NOVA-11 both edits are kept', all);
    });
    await step('R4NOVA-10', async () => {
      const p = await device({ nc_earn_log: '{}', nc_lang: 'id' }, '5.5.5.7'); await go(p, 'game.html'); const x = await p.evaluate(() => { const d = ncStDay(); localStorage.setItem('nc_earn_log', JSON.stringify({ [d]: { game: 6 } })); localStorage.setItem('nc_st_log', JSON.stringify({ [d]: { ms: 1e6, breaks: 0 } })); const was = getPts(); ncStreakCheck(); ncStreakCheck(); const paid = getPts() - was; addPts(50, 'game'); return { paid, day: JSON.parse(localStorage.nc_streak).paid === d, toast: document.getElementById('nctoast').textContent }; });
      say(x.paid === 25 && x.day, 'R4NOVA-10 the streak pays its 25 on any page, once', x); say(!/games/.test(x.toast), 'R4NOVA-19 the ceiling is said in one language', x.toast);
      /* a browser that is full, from the first write, the second, and so on */
      await p.addInitScript(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { const old = localStorage.getItem(k); /* as a full browser does: what is no longer than it was still fits */ if (window.__left !== undefined && String(v).length > (old === null ? -1 : old.length) && --window.__left < 0) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
      await go(p, 'game.html'); const f = await p.evaluate(() => { const out = []; for (let n = 0; n < 6; n++) { window.__left = undefined; localStorage.nc_earn_log = '{}'; const pts = getPts(), log = localStorage.nc_earn_log; let threw = ''; window.__left = n; try { logSkill('focus'); addPts(20, 'edit'); } catch (e) { threw = String(e.name || e); } window.__left = undefined; const paid = getPts() - pts, noted = localStorage.nc_earn_log !== log; if (threw || (paid > 0) !== noted || getPtsLifetime() - getPtsSpent() !== getPts()) out.push([n, threw, paid, noted, getPtsLifetime(), getPtsSpent(), getPts()]); } return out; }); say(!f.length, 'R4NOVA-15 a full browser does not break the page, and the books agree', f);
      await p.ctx.close();
    });
    await step('R4NOVA-07', async () => {
      await go(b, 'progress.html'); const got = await b.evaluate(async () => { ncOpenProfile(); }).then(() => 1, () => 0); void got; const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      await b.setInputFiles('#ncpfile', { name: 'me.png', mimeType: 'image/png', buffer: png }); await b.waitForTimeout(400); await b.fill('#ncpname', 'Tester'); await b.evaluate(() => document.getElementById('ncpsave').click()); say(/^data:image\/jpeg/.test(await b.evaluate(() => localStorage.nc_avatar)), 'R4NOVA-07 a photo of your own is kept', (await b.evaluate(() => String(localStorage.nc_avatar))).slice(0, 30));
    });
    await step('R4NOVA-14, 17, 21', async () => {
      const p = await a.ctx.newPage(); await p.goto(A + 'editor'); await p.waitForTimeout(1500); await p.evaluate(() => { window.__ncStore = { getState: () => ({ clips: [1] }) }; }); say(await p.evaluate(() => !!(window.ncRisky && ncRisky())), 'R4NOVA-14 /editor with work in it is not reloaded'); await p.evaluate(() => { window.__ncStore = { getState: () => ({ clips: [] }) }; }); say(!(await p.evaluate(() => !!(window.ncRisky && ncRisky()))), 'and an empty one may be'); await p.close();
      const q = await a.ctx.newPage(); await go(q, 'progress.html'); await a.evaluate(() => addPts(7, 'edit')); await q.waitForTimeout(300); say((await q.evaluate(() => document.getElementById('ncpts').textContent)).includes(String((await nums(a)).bal)), 'R4NOVA-21 the badge follows the other tab');
      await q.evaluate(() => { localStorage.setItem('nc_st_used', String(80 * 60000)); localStorage.setItem('nc_st_seen', String(Date.now() - 3 * 36e5)); }); await q.waitForTimeout(300); await q.evaluate(() => ncTouched && ncTouched()); await q.mouse.move(50, 50); await q.waitForTimeout(2300); say(Number(await q.evaluate(() => localStorage.nc_st_used)) < 60000, 'R4NOVA-17 a long rest starts the ninety minutes again', await q.evaluate(() => localStorage.nc_st_used)); await q.close();
    });
  }
  if (want !== 'sync') {
    const bare = (c) => c.replace(/^NOVA|-/g, ''), post = (path, body) => r.srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': '8.8.' + (Math.random() * 250 | 0) + '.' + (Math.random() * 250 | 0) }, body: JSON.stringify(body) }), r.senv, {}).then((x) => x.json());
    await step('R4ACC-01', async () => {
      for (const stop of [1, 2, 3]) {
        const p = await device({}, '6.6.6.' + stop); await go(p, 'progress.html'); const u = await p.evaluate(() => ncNeedAccount(true)); await p.evaluate(() => ncPull());
        const put = r.DB.put; let n = 0; r.DB.put = async (k, v, o) => { if (++n > stop) throw new Error('KV put() limit exceeded for the day.'); return put(k, v, o); }; await p.evaluate(() => ncRotateKey(ncKey())); const inside = r.DB.map.get('code:' + bare(u.code));
        await p.evaluate(() => ncApi('/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: ncKey(), code: ncCode() }) }).catch(() => {}));
        await p.evaluate(() => ncApi('/friends', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: ncKey(), code: 'NOVA-ZZZZ-ZZZZ' }) }).catch(() => {})); await p.waitForTimeout(500);
        const mid = await p.evaluate(() => ncKey()); say(mid === inside || stop > 1, 'R4ACC-01 stopped after ' + stop + ': the browser holds the key of the account'); r.DB.put = put;
        await p.waitForTimeout(100); await p.evaluate(() => ncRotateKey(ncKey())); await p.waitForTimeout(300); const end = await p.evaluate(() => [ncKey(), localStorage.nc_key_next || '']); say(end[0] === r.DB.map.get('code:' + bare(u.code)), 'R4ACC-01 stopped after ' + stop + ': and it all works the next day', end[1].length); await p.ctx.close();
      }
    });
    await step('R4ACC-02', async () => {
      const p = await device({}, '6.6.7.1'); await go(p, 'profile.html'); const u = await p.evaluate(() => ncNeedAccount(true)), pw = 'a'.repeat(64); for (const n of ['ana.one', 'ana.two', 'not.hers']) { await post('/account/register', { username: n, authKey: pw, key: u.key, code: u.code }); }
      for (const n of ['ana.one', 'ana.two', 'not.hers']) if (!r.DB.map.has('user:' + n)) r.DB.map.set('user:' + n, JSON.stringify({ key: u.key, code: bare(u.code), salt: 's', hash: 'h', at: 1 }));
      await p.evaluate(() => { localStorage.setItem('nc_username', 'ana.one'); localStorage.setItem('nc_login', 'ana.one'); }); await p.evaluate(() => ncRotateKey(ncKey())); await p.waitForTimeout(300); await p.evaluate(() => { const e = document.getElementById('ncreccard'); if (e) e.remove(); }); await go(p, 'profile.html');
      await p.click('#namesBtn'); await p.waitForSelector('#namesBox p'); const t = await p.innerText('#namesBox'); say(/@ana\.two[\s\S]*On hold/.test(t) && /@ana\.one[\s\S]*signed in with this one/.test(t), 'R4ACC-02 Profile shows which usernames are on hold', t); if (SHOTS) { await p.locator('#namesBox').scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + '/names-en.png' }); }
      await p.locator('#namesBox div', { hasText: '@ana.two' }).getByText('It is mine').click(); await p.waitForTimeout(400); say(JSON.parse(r.DB.map.get('uok:' + bare(u.code))).includes('ana.two'), 'R4ACC-02 "It is mine" gives it back'); await p.waitForTimeout(1600);
      p.on('dialog', (d) => d.accept()); await p.locator('#namesBox div', { hasText: '@not.hers' }).getByText('Not mine').click(); await p.waitForTimeout(400); say(!r.DB.map.has('user:not.hers'), 'R4ACC-02 and "not mine" removes it');
      await p.evaluate(() => { localStorage.setItem('nc_lang', 'id'); localStorage.removeItem('nc_lang_auto'); }); await go(p, 'profile.html'); await p.waitForTimeout(5000); await p.click('#namesBtn'); await p.waitForSelector('#namesBox p'); await p.waitForTimeout(500); const i = await p.innerText('#inBox'); say(/Nama pengguna akun ini/.test(i) && /Kamu sedang masuk/.test(i) && !/You are signed|opens your/.test(i), 'in Indonesian too', i); if (SHOTS) { await p.locator('#namesBox').scrollIntoViewIfNeeded(); await p.screenshot({ path: SHOTS + '/names-id.png' }); }
      /* deleted on another device */
      const key = await p.evaluate(() => ncKey()); await post('/account/delete', { code: u.code, key }); await p.evaluate(() => ncPull().catch(() => {})); await p.waitForTimeout(500); await go(p, 'profile.html'); await p.waitForTimeout(700); say(!(await p.evaluate(() => ncKey())) && /sudah dihapus/.test(await p.innerText('#againBox')), 'R4ACC-08 the other device is told that the account was deleted', await p.innerText('#againBox'));
    });
  }
  say(!bad.length, 'no script errors', bad.slice(0, 3)); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
