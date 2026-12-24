/* THE CART, THE CHECKOUT BUTTONS AND THE RETURN PAGE, pressed for real. (R3P-01 to R3P-04, R3X-03)
   Stripe is a stand-in; both workers are the real ones.   node tests/browser/pay.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage();
  await seed(p, { nc_currency: 'eur', nc_billcycle: 'month', nc_lang: 'en' }); await p.goto('https://novaclip.org/pricing.html'); await p.waitForFunction(() => window.ncEscape && document.querySelector('.plan[data-plan=tools] button'));
  const press = (plan) => p.evaluate((x) => { const b = document.querySelector('.plan[data-plan=' + x + '] button, .plan[data-plan=' + x + '] .btn'); b.click(); }, plan);
  const total = () => p.evaluate(() => document.getElementById('carttotal').textContent), rows = () => p.evaluate(() => JSON.parse(localStorage.nc_cart).map((i) => [i.id, i.cycle, i.qty]));
  await press('tools'); await press('tools'); say(JSON.stringify(await rows()) === '[["tools","month",1]]' && /11/.test(await total()) && !/22/.test(await total()), 'R3P-03 pressing a plan twice is one plan', [await rows(), await total()]);
  await p.selectOption('#curpick', 'idr'); say((await total()) === 'Rp 189.000', 'R3P-04 the cart follows the currency', await total());
  await p.evaluate(() => document.querySelector('.bt[data-cycle=year]').click()); say((await total()) === 'Rp 1.890.000' && (await rows())[0][1] === 'year', 'R3P-04 and the billing cycle', [await total(), await rows()]);
  await p.selectOption('#curpick', 'eur'); say(/110/.test(await total()), 'R3P-04 and back', await total());
  await p.reload(); await p.waitForFunction(() => window.ncEscape); await p.evaluate(() => openCart()); say(/110/.test(await total()), 'R3P-04 and after a reload', await total());
  const wide = await p.evaluate(() => document.documentElement.scrollWidth); say(wide <= 360, 'the cart fits a 360 px phone', wide);
  const txt = await p.evaluate(() => document.body.innerText); say(!/Premium AI|Pro AI/.test(txt), 'R3P-01 the add-on is not offered');
  /* the checkout itself */
  const who = await p.evaluate(() => ncNeedAccount(true)); r.DB.map.set('rpin:' + who.code.replace(/^NOVA|-/g, ''), require('crypto').createHash('sha256').update('novaclip-salt-v1:24680').digest('hex'));
  await c.route('https://checkout.stripe.com/**', (x) => x.fulfill({ contentType: 'text/html', body: '<h1>stripe</h1>' }));
  await p.evaluate(async () => { pinPassed = await ncParentPin('24680'); pinApproved = true; closeCart(); openCheckout('Creator Tools', '\u20ac110', 'Yearly', 'tools'); });
  await p.screenshot({ path: '/tmp/pay360.png' });
  await p.evaluate(() => { document.getElementById('coEmail').value = ''; const f = document.getElementById('coPay').onclick; f(); f(); f(); }); await p.waitForURL(/checkout\.stripe\.com/, { timeout: 15000 }).catch(() => {});
  say(/stripe/.test(p.url()), 'the checkout opens', p.url()); say(r.stripe.length === 1, 'R3P-03 three quick presses open one checkout', r.stripe.length);
  if (r.stripe[0]) say(r.stripe[0].get('line_items[0][price_data][unit_amount]') === '11000' && r.stripe[0].get('line_items[0][price_data][recurring][interval]') === 'year' && !r.stripe[0].get('line_items[1][quantity]'), 'and Stripe is asked for what the cart said');
  /* paid */
  const meta = Object.fromEntries([...r.stripe[0]].filter(([k]) => /^metadata/.test(k)).map(([k, v]) => [k.slice(9, -1), v])), paid = { id: 'cs_test_1', mode: 'subscription', status: 'complete', payment_status: 'paid', subscription: 'sub_1', customer: 'cus_1', amount_total: 11000, currency: 'eur', metadata: meta };
  r.setSession(paid); await r.hook('checkout.session.completed', paid);
  const h1 = () => p.evaluate(() => document.querySelector('#box h1').textContent);
  await p.goto('https://novaclip.org/pay-return.html?session_id=cs_test_1'); await p.waitForFunction(() => /confirmed/.test(document.querySelector('#box h1').textContent), null, { timeout: 20000 }).catch(() => {}); say(/confirmed/.test(await h1()), 'the return page says so', await h1());
  await p.reload(); await p.waitForTimeout(2500); say(/confirmed/.test(await h1()), 'R3P-02 and still says so after a reload', await h1());
  const q = await c.newPage(); await q.goto('https://novaclip.org/pay-return.html'); await q.waitForTimeout(600); const t2 = await q.evaluate(() => document.querySelector('#box').textContent); say(!/Nothing was paid/.test(t2), 'R3P-02 opened with nothing to check, it does not say nobody paid', t2.slice(0, 80));
  /* and again */
  await p.goto('https://novaclip.org/pricing.html'); await p.waitForFunction(() => window.ncEscape); await press('tools');
  await p.evaluate(async () => { pinPassed = await ncParentPin('24680'); pinApproved = true; closeCart(); openCheckout('Creator Tools', 'x', 'Yearly', 'tools'); document.getElementById('coPay').onclick(); }); await p.waitForTimeout(1500);
  const err = await p.evaluate(() => document.getElementById('coErr').textContent); say(/already has that plan/.test(err) && r.stripe.length === 1, 'R3P-03 a plan they have is not sold again', [err, r.stripe.length]);
  await p.waitForTimeout(500); const shop = await p.evaluate(() => (document.getElementById('coingrid') || {}).innerText || ''); say(/Not on sale yet/.test(shop) && !/Buy/.test(shop), 'R3X-03 coins that cannot be bought have no Buy button', shop.slice(0, 80));
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
