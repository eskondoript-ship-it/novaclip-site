/* The typing game, with real keys. R4SOC-25, 26, 27, 28. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 700 } }), p = await c.newPage(), errs = []; p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await p.addInitScript(() => { const real = performance.now.bind(performance); window.skip = 0; performance.now = () => real() + window.skip; });
  await seed(p, { nc_lang: process.env.L || 'en' });
  const shot = (n) => process.env.SHOT ? p.screenshot({ path: process.env.SHOT + '-' + n + '.png' }) : null;
  const text = () => p.evaluate(() => [...document.querySelectorAll('.char')].map((e) => e.textContent === '⏎\n' ? '\n' : e.textContent === '\u00a0' ? ' ' : e.textContent).join(''));
  const start = async (mode) => {
    await p.goto('https://novaclip.org/offline.html'); await p.goto('https://novaclip.org/typing.html#/play?mode=' + mode); await p.waitForTimeout(500);
    await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /start|mulai/i.test(b.innerText) && b.offsetParent).pop().click());
    await p.waitForSelector('.countdown'); await p.waitForSelector('.countdown', { state: 'detached' }); await p.waitForTimeout(80); return text();
  };
  const wrong = () => p.evaluate(() => document.querySelectorAll('.char-incorrect').length), body = () => p.evaluate(() => document.body.innerText);
  const store = (k) => p.evaluate((x) => JSON.parse(localStorage.getItem('typemaster.v1.' + x) || 'null'), k);
  /* what a person presses: Enter at the end of a line, and not the spaces the next one starts with */
  const press = async (t) => { for (const l of t.split(/(\n\s*)/)) { if (/^\n/.test(l)) await p.keyboard.press('Enter'); else await p.keyboard.type(l); } };

  let t = await start('code'); const lines = t.split('\n'); await shot('code');
  await press(lines.slice(0, 3).join('\n')); await p.waitForTimeout(80);
  say(await wrong() === 0, 'Code: Enter goes to the next line', (await wrong()) + ' wrong after ' + JSON.stringify(t.slice(0, 60)));
  say(/⏎/.test(await p.innerText('.typing-box')), 'and there is a mark where it goes');
  await p.keyboard.press('Enter'); await p.keyboard.press('Backspace'); await p.keyboard.press('Enter'); await p.evaluate(() => { window.skip += 20000; });
  await press(lines.slice(3).join('\n').replace(/^\s+/, '')); await p.waitForTimeout(500);
  const g = ((await store('games')) || [])[0] || {}; say(g.mode === 'code' && g.accuracy === 100, 'a whole snippet can be typed without a mistake', JSON.stringify([g.mode, g.accuracy]));

  await start('paragraph'); t = await text(); await press(t.slice(0, t.indexOf('\n') + 12)); await p.waitForTimeout(80); say(await wrong() === 0, 'Paragraph too', String(await wrong()));

  t = await start('zen'); await p.keyboard.type(t.split(' ').slice(0, 14).join(' ') + ' '); await p.waitForTimeout(250); await shot('zen');
  const fin = p.locator('button', { hasText: /^(Finish|Selesai)$/ }); say(await fin.count() === 1, 'Zen has a Finish button');
  if (process.env.L === 'id') say(await fin.innerText() === 'Selesai', 'and it is in Indonesian', await fin.innerText());
  if (await fin.count()) { await fin.click(); await p.waitForTimeout(500); }
  say(((await store('profile')) || { achievements: [] }).achievements.includes('zen-master'), 'and finishing counts');
  t = await start('hardcore'); say(t.split(' ').length === 50, 'Hardcore is fifty words', String(t.split(' ').length));

  /* four right and one wrong in half a second */
  const before = (await store('profile')) || {}; t = await start('sudden-death'); await p.keyboard.type(t.slice(0, 4) + (t[4] === 'x' ? 'y' : 'x')); await p.waitForTimeout(500);
  const pr = await store('profile'), pb = Object.keys((await store('personalBests')) || {}).filter((k) => /sudden/.test(k));
  say(!/PERSONAL BEST|REKOR/i.test(await body()) && !pb.length && pr.bestWpm === before.bestWpm && !pr.achievements.includes('survivor'), 'five keys are not a record', JSON.stringify([pb, pr.bestWpm, before.bestWpm]));
  t = await start('sudden-death'); await p.keyboard.type(t.slice(0, 70)); await p.evaluate(() => { window.skip += 16000; }); await p.keyboard.type(t[70] === 'x' ? 'y' : 'x'); await p.waitForTimeout(500);
  say(Object.keys((await store('personalBests')) || {}).some((k) => /sudden/.test(k)) && (await store('profile')).achievements.includes('survivor'), 'control: sixteen seconds and seventy letters are');
  say(/\b9\d\.\d/.test(await body()) || !/\b100(\.0)?\s*%/.test(await body()), 'and one mistake is not 100% accurate');

  /* a good run with no connection, then a slower one */
  const scores = async () => (await (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev/scores?game=typing', { headers: { origin: 'https://novaclip.org', 'cf-connecting-ip': '9.9.9.9' } }), r.senv, {})).json()).board;
  await p.waitForTimeout(700); const had = ((await scores())[0] || {}).score || 0;
  const run = (wpm) => p.evaluate((w) => dispatchEvent(new CustomEvent('nc-typed', { detail: { wpm: w, elapsedMs: 30000, charsCompleted: w * 3, accuracy: 99 } })), wpm);
  await p.route('**/scores', (x) => x.request().method() === 'POST' ? x.abort() : x.fallback()); await run(had + 40); await p.waitForTimeout(400); await p.unroute('**/scores');
  await p.waitForTimeout(5000); await run(20); await p.waitForTimeout(800);
  say(((await scores())[0] || {}).score === had + 40, 'a record that could not be sent goes up with the next run', JSON.stringify(await scores()) + (had + 40));
  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
