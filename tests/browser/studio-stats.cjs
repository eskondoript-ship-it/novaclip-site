/* STUDIO NUMBERS (analytics.html), with YouTube answered on this machine; nothing reaches the real one.
   The stand-in refuses a monthly report unless both dates are the first of a month, as YouTube does.
   Controls: a channel WITH views still gets its charts; the 28-day report keeps ending yesterday.
   node tests/browser/studio-stats.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const lum = (rgb) => { const v = rgb.match(/[\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
(async () => {
  const r = await rig();
  const open = async (o, views, money, asked) => {
    const c = await r.newCtx(o), asks = [], errs = [];
    await c.route('https://*.googleapis.com/**', (q) => {
      const u = new URL(q.request().url()), g = (k) => u.searchParams.get(k) || '';
      const send = (status, b) => q.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, contentType: 'application/json', body: JSON.stringify(b) });
      if (q.request().method() === 'OPTIONS') return send(200, {});
      if (u.hostname !== 'youtubeanalytics.googleapis.com') return send(200, /channels/.test(u.pathname) ? { items: [{ id: 'UCme', snippet: { title: 'My Channel' }, statistics: { viewCount: '4', subscriberCount: '0', videoCount: '1' }, contentDetails: { relatedPlaylists: { uploads: 'UUme' } } }] } : { items: [] });
      const m = g('metrics'), d = g('dimensions'); asks.push({ m, d, s: g('startDate'), e: g('endDate') });
      if (d === 'month') return /-01$/.test(g('startDate')) && /-01$/.test(g('endDate')) ? send(200, { rows: [[g('startDate').slice(0, 7), 3, 2, 1], [g('endDate').slice(0, 7), 4, 2, 0]] }) : send(400, { error: { code: 400, message: 'Date range does not align to chosen date dimension.' } });
      if (/estimatedRevenue/.test(m)) return money === 403 ? send(403, { error: { code: 403, message: 'Forbidden' } }) : send(200, { rows: [money] });
      if (!d) return send(200, { rows: views ? [[views, 60, 30, 50, 1, 0]] : [[0, 0, 0, 0, 0, 0]] });
      return send(200, { rows: [] });
    });
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await seed(p, { nc_lang: 'en', nc_skin: 'vaporwave', nc_theme: 'dark' });
    await p.evaluate((a) => sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'pretend', exp: Date.now() + 3e6, money: a })), !!asked);
    await p.goto('https://novaclip.org/analytics.html'); await p.waitForSelector('#dash', { state: 'visible' }); await p.waitForTimeout(1800);
    const see = await p.evaluate(() => { const m = document.getElementById('moneyBox'), n = document.getElementById('perfNote'); return { money: m.innerText, shown: m.offsetHeight > 20, link: !!m.querySelector('a') && m.querySelector('a').offsetHeight > 0, year: document.getElementById('yearNote').innerText, yearEmpty: document.getElementById('yearwrap').classList.contains('is-empty'), note: n.innerText, col: getComputedStyle(n).color, kpis: document.getElementById('perfKpis').innerText, wide: document.documentElement.scrollWidth - innerWidth }; });
    if (process.env.SHOTS) { await p.locator('#perfbox').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOTS + '/stats-' + (o.isMobile ? 'phone' : 'laptop') + '-' + views + (asked ? 'a' : '') + '.png' }); }
    await c.close(); return { see, asks, errs };
  };
  const phone = { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }, lap = { viewport: { width: 1280, height: 850 } };
  const [a, b, d] = await Promise.all([open(lap, 0, 403), open(phone, 500, [0, 0, 0]), open(phone, 0, 403, true)]);
  const mon = a.asks.find((x) => x.d === 'month');
  say(mon && /-01$/.test(mon.s) && /-01$/.test(mon.e), 'monthly report: both dates are the first of a month', mon);
  say(!/Could not load/.test(a.see.year), 'the year loads', a.see.year);
  say(a.see.shown && a.see.link && /allow earnings/.test(a.see.money), 'no views in 28 days: the earnings box and its button are still there', a.see);
  say((lum(a.see.col) + 0.05) / (lum('rgb(16,6,30)') + 0.05) > 4.5, 'warnings can be read in the Vaporwave colours', a.see.col);
  say(/Views/i.test(b.see.kpis) && /No revenue/.test(b.see.money), 'control: a channel with views gets its numbers and its earnings line', b.see);
  const plain = b.asks.find((x) => !x.d); say(plain && plain.e === new Date(Date.now() - 864e5).toISOString().slice(0, 10), 'control: the 28-day report still ends yesterday', plain);
  say(d.see.shown && /did not (give|return)/i.test(d.see.money), 'already allowed, still refused: it says so instead of asking for the same thing again', d.see.money);
  say([a, b, d].every((x) => x.see.wide <= 0), 'nothing runs off the side', [a, b, d].map((x) => x.see.wide));
  say([a, b, d].every((x) => !x.errs.length), 'no page errors', [a.errs, b.errs, d.errs]);
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
