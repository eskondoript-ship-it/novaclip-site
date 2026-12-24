/* Changing keys in a real browser: R3S-02, R3S-05, R3S-06, R3A-03.
   node tests/browser/accounts.cjs   (SITE=/other/checkout to try another copy) */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), assert = require('assert');
const A = 'https://novaclip.org/', bare = (c) => c.replace(/^NOVA|-/g, '');
let bad = 0; const check = (name, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + name + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
(async () => {
  const r = await rig(), M = r.DB.map, errs = [];
  const page = async (c, url = 'offline.html', x) => { const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); if (x) await seed(p, x); await p.goto(A + url); return p; };
  const ls = (p, k) => p.evaluate((k) => localStorage.getItem(k), k);
  const make = (p) => p.evaluate(async () => { const a = await ncNeedAccount(); localStorage.setItem('nc_points', '77'); await ncPush(); await ncApi('/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) }); return a; });
  const accounts = () => [...M.keys()].filter((k) => k.startsWith('code:')).length;
  const expose = (...c) => { M.set('exposed', JSON.stringify({ codes: c.map(bare), at: 1 })); };
  let ip = 1; const fresh = () => r.newCtx({ ip: '7.7.7.' + ip++ });
  const opens = (key) => key && JSON.parse(M.get('save:' + key) || '{}').data?.nc_points === '77';
  /* the server remembers its lists for ten minutes: a new one each time */
  const restart = async () => { r.srv.fetch = (await import('data:text/javascript;base64,' + Buffer.from(require('fs').readFileSync((process.env.SITE || require('path').resolve(__dirname, '../..')) + '/leaderboard-worker.js', 'utf8') + '\n//' + Math.random()).toString('base64'))).default.fetch; };

  { /* an old username on a new device */
    const c = await fresh(), p = await page(c, 'profile.html', {}), a = await make(p);
    await p.evaluate(() => NC_ACCOUNT.register('ana.old', 'a long password'));
    const row = JSON.parse(M.get('user:ana.old')); delete row.code; M.set('user:ana.old', JSON.stringify(row)); for (const k of [...M.keys()]) if (k.startsWith('k2c:')) M.delete(k);
    const n = accounts(), d = await fresh(), q = await page(d, 'profile.html', { nc_username: null });
    await q.evaluate(() => NC_ACCOUNT.login('ana.old', 'a long password')); await q.evaluate(() => ncNeedAccount()).catch(() => {});
    check('R3S-02 an old username on a new device opens the same account', await ls(q, 'nc_key') === a.key && await ls(q, 'nc_code') === a.code && accounts() === n, [accounts() - n]);
  }
  { /* a key and no code, and the server is not answering */
    const c = await fresh(), p = await page(c, 'tools.html', {}), a = await make(p); await p.evaluate(() => localStorage.removeItem('nc_code'));
    const n = accounts(); await p.waitForTimeout(1700); await c.route(/novaclip-server.*account\/code/, (q) => q.abort());
    await p.evaluate(() => ncNeedAccount()).catch(() => {});
    check('R3S-02 with the server unreachable, no account is made and the key stays', await ls(p, 'nc_key') === a.key && accounts() === n);
  }
  { /* two tabs */
    const c = await fresh(), p = await page(c, 'tools.html', {}), a = await make(p), n = accounts(); expose(a.code); await restart();
    const [x, y] = await Promise.all([page(c, 'tools.html'), page(c, 'pricing.html')]); await p.waitForTimeout(3500);
    const k = await ls(x, 'nc_key');
    check('R3S-06 two tabs at once: one new key, still signed in', k && k !== a.key && opens(k) && M.get('code:' + bare(a.code)) === k && await ls(y, 'nc_code') === a.code && accounts() === n, [k === a.key, opens(k), await ls(y, 'nc_code')]);
    /* a refusal of the old key arriving late */
    await y.evaluate((old) => ncApi('/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: localStorage.getItem('nc_code'), key: old }) }).catch(() => {}), a.key);
    await y.waitForTimeout(300);
    check('R3S-06 a late refusal of the old key leaves the new one alone', await ls(y, 'nc_key') === k);
  }
  { /* a second device, after the first one changed the key */
    const c = await fresh(), p = await page(c, 'profile.html', {}), a = await make(p); await p.evaluate(() => NC_ACCOUNT.register('two.dev', 'a long password'));
    const d = await fresh(), q = await page(d, 'profile.html', { nc_username: null }); await q.evaluate(() => NC_ACCOUNT.login('two.dev', 'a long password'));
    expose(a.code); await restart(); const p2 = await page(c, 'tools.html'); await p2.waitForTimeout(2000);
    const n = accounts(), k = await ls(p2, 'nc_key');
    if (process.env.DBG) console.log([...M].filter(([k])=>/uok|user:two|rot:/.test(k)), await ls(p2,'nc_username'));
    const q2 = await page(d, 'profile.html'); await q2.waitForTimeout(1500);
    await q2.evaluate(() => ncNeedAccount()).catch(() => {}); await q2.evaluate(() => { localStorage.setItem('nc_points', '99'); ncSyncSoon(); }); await q2.waitForTimeout(200);
    const s = await q2.evaluate(() => [localStorage.getItem('nc_key'), !document.getElementById('outBox').classList.contains('hide'), !document.getElementById('inFormBox').classList.contains('hide'), document.getElementById('iUser').value]);
    check('R3S-05 the second device is asked to sign in, not given an empty account', k !== a.key && s[0] === null && accounts() === n && s[1] && s[2] && s[3] === 'two.dev', s);
    await q2.evaluate(() => NC_ACCOUNT.login('two.dev', 'a long password'));
    check('R3S-05 and signs back in to the same one', await ls(q2, 'nc_key') === k && await ls(q2, 'nc_code') === a.code, [await ls(q2, 'nc_key')]);
  }
  { /* leaving before the request goes out; then the key is changed elsewhere */
    const c = await fresh(), p = await page(c, 'tools.html', {}), a = await make(p); expose(a.code); await restart();
    let cut = true; await c.route(/account\/rotate/, (q) => cut ? q.abort() : q.fallback());
    const p2 = await page(c, 'tools.html'); await p2.waitForTimeout(1500); await p2.close();
    check('R3A-03 cut off before it left: the old key still works', await ls(p, 'nc_key') === a.key && opens(a.key));
    const other = 'e'.repeat(32); await r.srv.fetch(new Request('https://s/account/rotate', { method: 'POST', headers: { 'CF-Connecting-IP': '3.3.3.3' }, body: JSON.stringify({ code: a.code, key: a.key, next: other, username: '' }) }), r.senv, {});
    const p3 = await page(c, 'tools.html'); await p3.waitForTimeout(1500);
    const k = await ls(p3, 'nc_key'); check('R3A-03 a key that never existed is not kept', k === null || M.has('save:' + k), k);
  }
  { /* leaving after the request went out: it was done, nobody heard */
    const c = await fresh(), p = await page(c, 'tools.html', {}), a = await make(p), n = accounts(); expose(a.code); await restart();
    let first = true; await c.route(/account\/rotate/, async (q) => { if (!first) return q.fallback(); first = false; const b = JSON.parse(q.request().postData()); await r.srv.fetch(new Request('https://s/account/rotate', { method: 'POST', headers: { 'CF-Connecting-IP': '3.3.3.4' }, body: JSON.stringify(b) }), r.senv, {}); q.abort(); });
    const p2 = await page(c, 'tools.html'); await p2.waitForTimeout(1500); const p3 = await page(c, 'tools.html'); await p3.waitForTimeout(2000);
    const k = await ls(p3, 'nc_key'); check('R3A-03 done but never answered: the next page has the new key', opens(k) && M.get('code:' + bare(a.code)) === k && accounts() === n, [k, a.key]);
  }
  check('no page errors', !errs.length, errs); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
