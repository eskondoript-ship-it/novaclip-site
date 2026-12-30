/* A gift that is too big costs nothing, and one whose answer was lost is not lost. R4SOC-29, 30. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(), errs = [], call = async (path, body, ip) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST', headers: { origin: 'https://novaclip.org', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), r.senv, {})).json();
  const person = async (name, ip) => { const u = await call('/account', {}, ip); await call('/account/age', { ...u, age: 15 }, ip); const c = await r.newCtx({ viewport: { width: 360, height: 740 }, ip }), p = await c.newPage(); p.setDefaultTimeout(4000); p.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
    await seed(p, { nc_lang: 'en', nc_key: u.key, nc_code: u.code, nc_name: name, nc_points: '500' }); return p; };
  const gifts = () => [...r.DB.map.keys()].filter((k) => /^gift:/.test(k)).length;
  const a = await person('Ana', '6.6.6.1'); await a.goto('https://novaclip.org/gift.html'); await a.waitForFunction(() => window.getPts && document.querySelector('#picker button'));
  await a.evaluate(() => { if (getPts() < 100) addPts(100); }); await a.fill('#to', 'Budi');
  const add = (k) => a.click("#picker button[data-k='" + k + "']");
  await add('points'); await add('song'); await a.evaluate(() => { const i = [...document.querySelectorAll('#items input')].pop(); i.value = 'https://youtube.com/watch?v=dQw4w9WgXcQ'; i.dispatchEvent(new Event('input')); });
  for (let i = 0; i < 4; i++) { await add('note'); await a.evaluate(() => { const t = [...document.querySelectorAll('#items textarea')].pop(); t.maxLength = 9999; t.value = 'you are a good friend and this is long '.repeat(12); t.dispatchEvent(new Event('input')); }); }
  const had = await a.evaluate(() => getPts()); await a.click('#wrapit'); await a.waitForTimeout(500);
  say(/characters long/.test(await a.textContent('#err')) && gifts() === 0, 'a box that is too big does not use up a gift', gifts() + ' made. ' + await a.textContent('#err'));
  await a.evaluate(() => document.querySelectorAll('#items textarea').forEach((t) => { t.value = 'nice'; t.dispatchEvent(new Event('input')); }));
  await a.waitForTimeout(2200); await a.click('#wrapit'); await a.waitForTimeout(500);
  const url = await a.inputValue('#url'); say(/#g=/.test(url) && !/x{16}/.test(Buffer.from(url.split('#g=')[1], 'base64url').toString()) && await a.evaluate(() => getPts()) === had - 25, 'control: a smaller one is wrapped, with its own number, and paid for', await a.textContent('#err'));
  await a.evaluate(() => { const i = [...document.querySelectorAll('#items input')].pop(); i.value = 'youtube.com/watch?v=dQw4w9WgXcQ'; i.dispatchEvent(new Event('input')); }); await a.waitForTimeout(2200); await a.click('#wrapit'); await a.waitForTimeout(500);
  const url2 = await a.inputValue('#url'); say(url2 !== url && /"https:\/\/youtube/.test(Buffer.from((url2.split('#g=')[1] || ''), 'base64url').toString()), 'a song without https:// is taken', await a.textContent('#err'));
  if (!url) { await r.b.close(); process.exit(1); }
  const b = await person('Budi', '6.6.6.2'); await b.goto(url); await b.waitForFunction(() => window.getPts);
  await b.evaluate(() => { const f = window.fetch; let lost = 0; window.fetch = async (u, o) => { const x = await f(u, o); if (/gift\/take/.test(String(u && u.url || u)) && !lost++) throw new TypeError('Failed to fetch'); return x; }; });
  const n = await b.evaluate(() => getPts()); await b.click('#box'); await b.waitForTimeout(1500); say(await b.evaluate(() => getPts()) === n, 'the answer is lost on the way');
  await b.reload(); await b.waitForFunction(() => window.getPts); await b.click('#box'); await b.waitForTimeout(1500);
  say(await b.evaluate(() => getPts()) === n + 25, 'opened again, the coins are there', await b.evaluate(() => document.querySelector('.gsay').textContent));
  await b.reload(); await b.waitForFunction(() => window.getPts); await b.click('#box'); await b.waitForTimeout(1500); say(await b.evaluate(() => getPts()) === n + 25, 'control: a third time adds nothing');
  say(!errs.length, 'no page errors', errs.join(' | '));
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
