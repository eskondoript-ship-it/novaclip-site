/* Nova Flap, the Games hub and Target on a phone, against the real scores server. R4SOC-20, 21, 22, 23, 24, 28, 33. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 640 }, deviceScaleFactor: process.env.SHOT ? 3 : 1, hasTouch: true, isMobile: true });
  const p = await c.newPage(), errs = []; p.setDefaultTimeout(4000); p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  const shot = (n) => process.env.SHOT ? p.screenshot({ path: process.env.SHOT + '-' + n + '.png' }) : null;
  const card = () => p.evaluate(() => document.getElementById('ov').style.display === 'flex');
  const die = async (how) => { await how(); await p.waitForFunction(() => document.getElementById('ov').style.display === 'none', null, { timeout: 2000 }).catch(() => {}); await p.waitForFunction(() => document.getElementById('ov').style.display === 'flex', null, { timeout: 6000 }).catch(() => {}); };
  await seed(p, { nc_lang: process.env.L || 'en', nc_username: null });
  await p.goto('https://novaclip.org/flap.html'); await p.waitForSelector('#nchq-btn'); await p.waitForTimeout(400);
  const box = await p.evaluate(() => { const b = document.getElementById('g').getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; });
  say(Math.abs(box[1] - box[2]) < 1.5, 'the ground is on the screen', String(box)); await shot('flap');
  await p.touchscreen.tap(180, 300); await p.waitForTimeout(150);
  say(!(await p.isVisible('#nchq-btn')), 'Help is out of the way while a run is on');
  await p.waitForFunction(() => document.getElementById('ov').style.display === 'flex'); await p.waitForTimeout(80); await p.touchscreen.tap(180, 60);
  await p.waitForTimeout(150); say(await card(), 'the tap after the crash leaves the score up'); await p.waitForTimeout(500);
  say(await p.isVisible('#nchq-btn'), 'and Help is back');
  if (!(await card())) await die(() => p.touchscreen.tap(180, 300));
  const at = await p.evaluate(() => { const i = document.querySelector('.ncbd input'), b = i && i.getBoundingClientRect(); return { y: document.body.scrollTop + document.documentElement.scrollTop, inCard: !!(i && i.closest('#ov .card')), top: b && b.top, canvas: document.getElementById('g').getBoundingClientRect().top }; });
  say(at.y === 0 && at.canvas >= 0, 'without a name the page does not jump', JSON.stringify(at)); say(at.inCard, 'and the name box is in the card'); await shot('flap-over');
  const inp = p.locator('.ncbd input'); await inp.scrollIntoViewIfNeeded().catch(() => {}); await inp.tap().catch(() => {}); await p.keyboard.type('Bo B').catch(() => {});
  say(await card() && await inp.inputValue().catch(() => '') === 'Bo B', 'a name with a space can be typed there', await inp.inputValue().catch(() => 'none'));
  await p.locator('.ncbd form button').tap().catch(() => {}); await p.waitForTimeout(600);
  const board = async (g) => (await p.evaluate(async (x) => (await fetch('https://novaclip-server.eskondori-pt.workers.dev/scores?game=' + x)).json(), g)).board;
  say((await board('flap')).length === 1, 'and the score lands on the board'); await p.waitForTimeout(100); await shot('flap-board');
  await p.waitForTimeout(500); await p.touchscreen.tap(8, 200); await p.waitForTimeout(200); say(!(await card()), 'control: a tap beside the card starts again');

  /* two quick deaths, and a score made with no connection */
  const posts = () => c.log.filter((x) => x.m === 'POST' && /\/scores$/.test(x.u)).length, n0 = posts();
  const note = await p.evaluate(async () => { await NC_BOARD.submit('flap', 0); await NC_BOARD.submit('flap', 0); return document.querySelector('.ncbd .note').innerText; });
  say(!/slow down/i.test(note) && posts() === n0, 'two goes worth nothing are not sent, and nobody is told off', note + ' ' + (posts() - n0));
  await p.route('**/scores', (x) => x.request().method() === 'POST' ? x.abort() : x.fallback());
  await p.evaluate(() => NC_BOARD.submit('flap', 7)); await p.unroute('**/scores');
  await p.evaluate(() => new Promise((k) => setTimeout(k, 5200))); await p.reload(); await p.waitForTimeout(1500);
  say(((await board('flap'))[0] || {}).score === 7, 'a score that could not be sent goes up when the page opens again', JSON.stringify(await board('flap')));

  /* Target */
  await p.goto('https://novaclip.org/aim.html'); await p.waitForSelector('#nchq-btn'); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.evaluate(() => document.getElementById('start').click()); await p.waitForTimeout(200);
  let under = 0; const hits0 = 24;
  for (let i = 0; i < hits0; i++) {
    const t = await p.evaluate(() => { const b = document.getElementById('target').getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2, e = document.elementFromPoint(x, y); return { x, y, ok: !!e && e.id === 'target' }; });
    if (!t.ok) under++; await p.touchscreen.tap(t.x, t.y).catch(() => {}); if (i === 5) await shot('aim');
  }
  const hit = Number(await p.textContent('#hHits')); say(under === 0 && hit === hits0, 'every target in Target can be tapped', under + ' covered, ' + hit + ' hit');
  const w0 = await p.evaluate(() => document.getElementById('target').style.left); await p.waitForTimeout(3300);
  say(await p.evaluate(() => document.getElementById('target').style.left) !== w0 && Number(await p.textContent('#hMiss')) === 0, 'one that is not hit moves after three seconds, and is no miss');

  /* the hub */
  const h = await c.newPage(); await h.setViewportSize({ width: 1000, height: 700 }); await h.goto('https://novaclip.org/game.html'); await h.waitForTimeout(700);
  await h.click("#tabs button[data-k='flap']"); await h.waitForFunction(() => { const f = document.querySelector("iframe[data-k='flap']"); return f.contentDocument && f.contentDocument.readyState === 'complete' && f.contentWindow.NC_BOARD; }); await h.waitForTimeout(300);
  const flying = () => h.evaluate(() => document.querySelector("iframe[data-k='flap']").contentDocument.getElementById('score').style.display === 'block');
  await h.keyboard.press('Space'); await h.waitForTimeout(120); say(await flying(), 'Space flaps as soon as Nova Flap is chosen');
  await h.focus("#tabs button[data-k='flap']"); await h.keyboard.press('ArrowLeft'); await h.keyboard.press('ArrowRight');
  say(await h.evaluate(() => document.activeElement.dataset.k === 'flap' && document.activeElement.tagName === 'BUTTON'), 'control: the arrow keys still walk the tabs');
  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
