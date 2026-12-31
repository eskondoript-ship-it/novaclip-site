/* PAYMENTS, SECOND PART: what is held already, the Bundle in the cart, the certificate itself,
   why a checkout did not open, and all of it in Indonesian. SITE=/another/copy runs it there.
   node tests/browser/pay2.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const step = async (what, fn) => { try { await fn(); } catch (e) { say(false, what, String(e).slice(0, 200)); } };
const SHOTS = process.env.SHOTS;
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(6000);
  const bad = []; p.on('pageerror', (e) => bad.push(String(e)));
  const open = async (path = 'pricing.html', id) => { await p.goto('https://novaclip.org/' + path); if (id !== undefined) await p.evaluate((x) => { localStorage.setItem('nc_lang', x); localStorage.removeItem('nc_lang_auto'); }, id); if (id !== undefined) await p.reload(); await p.waitForFunction(() => window.ncEscape && window.ncApi); };
  const press = (plan) => p.evaluate((x) => document.querySelector('.plan[data-plan=' + x + '] .cta').click(), plan);
  const ids = () => p.evaluate(() => JSON.parse(localStorage.nc_cart || '[]').map((i) => i.id)), text = (s) => p.evaluate((x) => { const e = document.querySelector(x); return e ? e.innerText : ''; }, s);
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  await seed(p, { nc_currency: 'eur', nc_billcycle: 'month', nc_lang: 'en' }); await open();
  await step('R4PAY-04', async () => {
    await press('family'); await press('tools'); say((await ids()).join() === 'family,tools', 'two halves may share a cart', await ids());
    await press('bundle'); say((await ids()).join() === 'bundle', 'R4PAY-04 the Bundle takes the place of its halves', await ids());
    await press('tools'); say((await ids()).join() === 'bundle', 'R4PAY-04 and they do not come back beside it', await ids()); say(/already has/.test(await text('#cartnote')), 'and the cart says why', await text('#cartnote')); await shot('cart-en');
    await p.evaluate(() => localStorage.setItem('nc_cart', JSON.stringify(['family', 'tools', 'bundle'].map((id) => ({ id, name: id, sub: true, cycle: 'month', qty: 1 }))))); await open(); say((await ids()).join() === 'bundle', 'R4PAY-04 an old cart with all three is put right', await ids());
  });
  await step('R4PAY-06', async () => { say(await p.isVisible('#manageGo'), 'R4PAY-06 the way to cancel is there for somebody whose plan has stopped'); });
  /* an account with a course and a plan that renews */
  const who = await p.evaluate(() => ncNeedAccount(true)), code = who.code.replace(/^NOVA|-/g, ''); await p.evaluate(() => { localStorage.nc_cart = '[]'; });
  r.DB.map.set('rpin:' + code, require('crypto').createHash('sha256').update('novaclip-salt-v1:24680').digest('hex'));
  const day = 864e5; r.DB.map.set('pro:' + code, JSON.stringify({ plans: ['basic', 'tools'], until: { tools: Date.now() + 20 * day }, src: { tools: 'sub_1', basic: 'pi_1' }, by: { tools: { sub_1: Date.now() + 20 * day }, basic: { pi_1: 0 } }, at: {}, updated: 1 }));
  const skills = { yt_connect: 1, edit_export: 30, trend_scan: 30, ai_ask: 50, idea_save: 20, focus: 9 }, data = { nc_points: '900', nc_points_lifetime: '900', nc_skills: JSON.stringify(skills) };
  r.DB.map.set('save:' + who.key, JSON.stringify({ data, at: 1 }));
  await p.evaluate((d) => { for (const k in d) localStorage.setItem(k, d[k]); }, data);
  const state = () => p.evaluate(async () => { const s = await ncApi('/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: nc_k(), code: ncCode() }) }); ncProFromAccount(s.pro, s.trial); function nc_k() { return ncKey(); } });
  await state(); await open(); await p.evaluate(() => document.querySelector('.bt[data-cycle=once]').click());
  await step('R4PAY-03', async () => {
    const card = await p.evaluate(() => [document.querySelector('.plan[data-plan=basic]').innerText, getComputedStyle(document.querySelector('.plan[data-plan=basic] .cta')).display]);
    say(/You have this course/.test(card[0]) && card[1] === 'none', 'R4PAY-03 the card of a course they have says so and has no button', card[0].slice(-120)); say(!/Buying it issues it/.test(card[0]), 'and does not ask them to buy it');
    await press('basic').catch(() => {}); say(!(await ids()).includes('basic'), 'R4PAY-03 it does not go into the cart', await ids());
    await p.evaluate(() => document.querySelector('.bt[data-cycle=month]').click()); say(/renews by itself/.test(await text('.plan[data-plan=tools]')), 'a plan that renews says so too');
  });
  const buyErr = async (plan, name) => { await p.evaluate(async ([plan, name]) => { CART = [{ id: plan, name, sub: ['family', 'tools', 'bundle'].includes(plan), cycle: 'month', qty: 1 }]; pinPassed = await ncParentPin('24680'); pinApproved = true; closeCart(); openCheckout(name, 'x', 'Monthly', plan); document.getElementById('coPay').onclick(); }, [plan, name]); await p.waitForTimeout(700); return text('#coErr'); };
  await step('R4PAY-03 till', async () => { const t = await buyErr('basic', 'Basic Certificate'); say(/already has the Basic Certificate/.test(t) && !r.stripe.length, 'R4PAY-03 nor through the till', t); });
  await step('R4PAY-04 till', async () => { const t = await buyErr('bundle', 'Family Bundle'); say(/already pay for Creator Tools/.test(t) && !r.stripe.length, 'R4PAY-04 the Bundle beside a plan that renews is refused, with the way out', t); await shot('held-en'); await p.evaluate(() => { closeCheckout(); localStorage.nc_cart = '[]'; }); });
  await step('R4PAY-01', async () => {
    await open(); await p.waitForSelector('[data-certname]'); await p.fill('[data-certname]', 'Ana Putri'); await p.click('[data-make]');      /* the name is asked for (REST-05) */
    await p.waitForFunction(() => (JSON.parse(localStorage.nc_certs || '[]')[0] || {}).serial, null, { timeout: 9000 }); await p.waitForTimeout(300);
    const rec = (await p.evaluate(() => JSON.parse(localStorage.nc_certs)))[0], row = await text('#myTraining'); say(row.includes(rec.serial) && !row.includes(rec.code), 'R4PAY-01 the number shown is the signed one', row);
    await p.click('#myTraining [data-cert]'); say(await p.isVisible('#certMini') && await p.isVisible('text=Print / save PDF') && (await text('#certMini')).includes(rec.serial), 'R4PAY-01 the certificate and its print button can be seen'); await shot('cert-en');
    await p.emulateMedia({ media: 'print' }); say(await p.isVisible('#certMini') && !(await p.isVisible('#myTraining')) && !(await p.isVisible('#coStep2 > .cobtn')), 'and it prints alone'); await shot('cert-print'); await p.emulateMedia({ media: 'screen' });
    await p.keyboard.press('Escape'); await open('verify.html?c=' + rec.serial); await p.waitForFunction(() => /Valid certificate|Not valid/.test(document.getElementById('out').textContent)); const v = await text('#out'); say(/Valid certificate/i.test(v), 'R4PAY-01 and it passes the check', v);
  });
  await step('R4AI-04', async () => {
    await p.evaluate(() => { const c = JSON.parse(localStorage.nc_certs || '[]'); c[0] = { ...(c[0] || { tier: 'BA', name: 'x', iso: '2026-12-30' }), code: '<img src=x onerror="window.__ran=1">', serial: undefined }; localStorage.nc_certs = JSON.stringify(c); });
    await p.goto('https://novaclip.org/pricing.html'); await p.waitForTimeout(900); say(!(await p.evaluate(() => window.__ran || document.querySelector('#myTraining img'))) && await p.isVisible('#myTraining'), 'R4AI-04 markup in a saved certificate stays text');
  });
  /* Indonesian */
  await step('R4PAY-15/16', async () => {
    await open('pricing.html', 'id'); await p.selectOption('#curpick', 'idr'); await p.evaluate(() => document.querySelector('.bt[data-cycle=year]').click()); await p.waitForTimeout(400);
    const page = await p.evaluate(() => document.querySelector('.grid').innerText + document.getElementById('billnote').innerText + document.querySelector('.billtoggle').innerText); say(/setiap tahun/.test(page) && /\/tahun/.test(page) && !/every year|\/year|Save Rp/.test(page), 'R4PAY-16 prices and billing in Indonesian', page.slice(0, 300));
    say(/tidak diperpanjang otomatis/.test(await text('#billnote')), 'R4PAY-16 and it says a wallet does not renew', await text('#billnote'));
    await press('family'); const cart = await text('#cart'); say(/Ditagih per tahun/.test(cart) && /Pembayaran aman/.test(cart) && !/Billed|Secure|redirected/.test(cart), 'R4PAY-16 the cart', cart); await shot('cart-id');
    await p.evaluate(() => closeCart()); const pin = await p.evaluate(() => ncParentPin('11111').catch((e) => ncPinSays(e))); say(/PIN salah/.test(pin), 'R4PAY-16 a wrong PIN', pin);
    r.DB.map.set('pintry:' + code, '');
    for (const [st, body, want] of [[429, { error: 'slow down' }, /Terlalu banyak percobaan/], [401, { error: 'sign in first' }, /Masuk lagi/], [503, { error: 'x' }, /Server sedang bermasalah/]]) {
      await c.route('**/entitlement/ticket', (x) => x.fulfill({ status: st, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: JSON.stringify(body) }));
      const t = await buyErr('family', 'Dasbor keluarga'); say(want.test(t) && !/koneksi/.test(t), 'R4PAY-15 a refusal of ' + st + ' is not called a bad connection', t); await c.unroute('**/entitlement/ticket');
    }
    await shot('checkout-id'); const co = await text('#checkout'); say(!/Checkout\b|You will pay|Parent \/|Card, Apple|Yearly|Monthly/.test(co), 'R4PAY-16 the checkout', co);
    await p.evaluate(() => { closeCheckout(); window.scrollTo(0, 0); }); await p.waitForTimeout(300); await shot('pricing-id'); await p.evaluate(() => { const b = document.querySelector('[data-cert]'); if (b) b.click(); }); await p.waitForTimeout(300); await shot('cert-id');
    await open('verify.html?c=NC-BA-AAAA-BBBB-CCCC'); await p.waitForTimeout(700); const v = await text('#out'); say(/Tidak sah/i.test(v) && !/issued|Not valid/i.test(v), 'R4PAY-16 the check of a number', v);
    r.setSession({ id: 'cs_test_9', mode: 'subscription', status: 'open', payment_status: 'unpaid', metadata: { plans: 'tools' } }); await open('pay-return.html?session_id=cs_test_9'); await p.waitForTimeout(700); const b = await text('#box'); say(/jangan bayar dua kali/.test(b) && !/did not complete|Back to/.test(b), 'R4PAY-16 the return page', b);
  });
  await step('R4PAY-24', async () => {
    await open('pricing.html', 'en'); await open('pricing.html?checkout=cancelled'); say(/Nothing was paid/.test(await text('#cart')), 'R4PAY-24 backing out of the payment says nothing was paid', await text('#cart'));
    r.setSession({ id: 'cs_test_8', mode: 'subscription', status: 'complete', payment_status: 'paid', amount_total: 1100, currency: 'eur', metadata: { plans: 'tools' } }); await open('pay-return.html?session_id=cs_test_8'); await p.waitForTimeout(700); say(/Creator Tools/.test(await text('#box')) && !/\btools\b/.test(await text('.sum')), 'R4PAY-24 the return page names the plan', await text('.sum'));
  });
  await step('R4PAY-23', async () => { await open(); await p.evaluate(() => { localStorage.removeItem('nc_username'); localStorage.nc_google = '{"uid":"g1","email":"a@b.c"}'; }); await press('family'); await p.click('#cartpay'); say(await p.isVisible('#cartsignin'), 'R4PAY-23 Google alone is not a NovaClip account'); });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth); say(wide <= 360, 'nothing is wider than a 360 px phone', wide); say(!bad.length, 'no script errors', bad);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
