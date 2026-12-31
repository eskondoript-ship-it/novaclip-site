/* What the social-*.cjs scripts share: the local site and server, accounts, and a page signed in as one of them. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0, ipn = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more === undefined ? '' : more).slice(0, 500)); };
exports.run = (fn) => (async () => {
  const r = await rig(), errs = [];
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST',
    headers: { origin: 'https://novaclip.org', 'content-type': 'application/json', 'cf-connecting-ip': '7.' + (++ipn >> 8) + '.7.' + (ipn & 255) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const user = async (name, age) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: age || 15 }); return u; };
  /* dialogs: what every confirm and prompt on the page is answered with, and what was asked */
  const page = async (u, lang, url, o = {}) => {
    const c = o.ctx || await r.newCtx({ viewport: o.size || { width: 360, height: 740 }, ip: '5.5.' + (++ipn & 255) + '.5' }), p = await c.newPage();
    p.asked = []; p.answer = 'It is not kind'; p.on('dialog', (d) => { p.asked.push(d.message()); return p.answer === false ? d.dismiss() : d.accept(d.type() === 'prompt' ? p.answer : undefined); });
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    if (!o.ctx) await seed(p, { nc_lang: lang, ...(u ? { nc_key: u.key, nc_code: u.code, nc_name: u.name } : {}), ...(o.ls || {}) });
    p.press = (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
    p.txt = (sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : ''; }, sel);
    p.till = (fn2, a, ms) => p.waitForFunction(fn2, a, { timeout: ms || 6000 }).then(() => true, () => false);
    p.shot = async (n, sel) => { if (process.env.SHOTS && sel) await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
    p.ctx = c; await p.goto('https://novaclip.org/' + url); return p; };
  const later = (ms) => new Promise((k) => setTimeout(k, ms));
  await fn({ r, call, user, page, say, later, errs });
  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.stack.slice(0, 700)); process.exit(1); });
