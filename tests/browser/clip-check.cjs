/* The clip check in the editor (moderate.js) on real files, chosen and dropped. strobe.webm flashes eight
   times a second for five seconds, clip.mp4 is a calm second. LONG=file adds a long clip with a strobe in it.
   node tests/browser/clip-check.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), fs = require('fs'), path = require('path');
const F = (n) => path.join(__dirname, n), SHOTS = process.env.SHOTS; let bad = 0; const say = (ok, n, x) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok ? '' : ' ' + String(x).slice(0, 500))); };
(async () => {
  const r = await rig(), errs = [];
  const open = async (lang, o = {}) => { const c = await r.newCtx(o), p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e.message))); if (o.old) await p.addInitScript(() => { delete HTMLVideoElement.prototype.requestVideoFrameCallback; });
    await seed(p, { nc_trial_off: '1', nc_lang: lang, ...(o.seed || {}) }); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && window.NC_MOD, null, { timeout: 40000 }); await p.waitForTimeout(800); return p; };
  const input = 'input[type=file][accept*=video]';
  const done = async (p, ms = 60000) => { await p.waitForFunction(() => { const b = document.querySelector('.ncmod-b'); return b && !/Checking…|Memeriksa…|A verificar…/.test(b.textContent); }, null, { timeout: ms }).catch(() => {}); await p.waitForTimeout(300); return p.evaluate(() => (document.querySelector('.ncmod') || {}).innerText || 'no panel'); };
  const drop = (p, name) => p.evaluate(async ({ b, name }) => { const u = Uint8Array.from(atob(b), (x) => x.charCodeAt(0)), d = new DataTransfer(); d.items.add(new File([u], name, { type: 'video/webm' })); document.querySelector('canvas,main,body').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: d })); }, { b: fs.readFileSync(F('strobe.webm')).toString('base64'), name });
  const shut = (p) => p.evaluate(() => { const x = document.querySelector('.ncmod-x'); if (x) x.click(); });
  const click = (p, sel) => p.evaluate((sel) => document.querySelector(sel).click(), sel);

  let p = await open('en'); const n = await p.locator(input).count(); say(n > 0, 'the editor has a file input', n);
  await p.locator(input).first().setInputFiles(F('strobe.webm')); let t = await done(p); say(/flashes fast enough/.test(t), 'EXT-21 a strobe is seen (control)', t);
  await shut(p); await p.waitForTimeout(5200); await p.locator(input).first().setInputFiles([F('clip.mp4'), F('strobe.webm')]); t = await done(p); say(/flashes fast enough/.test(t) && /strobe\.webm/.test(t), 'EXT-21 two chosen, the calm one first', t);
  await shut(p); await drop(p, 'dropped.webm'); await p.waitForSelector('.ncmod', { timeout: 5000 }).catch(() => {}); t = await done(p, 20000); say(/dropped\.webm/.test(t) && /flashes fast enough/.test(t), 'EXT-21 a dropped strobe', t); say((t.match(/flashes fast enough/g) || []).length === 1, 'EXT-21 and it is said once', t);
  await shut(p); await p.waitForTimeout(5200); await p.locator(input).first().setInputFiles(F('clip.mp4')); t = await done(p); say(/No heavy flashing/.test(t), 'EXT-21 a calm clip is called calm (control)', t);
  if (process.env.LONG) { await shut(p); await p.locator(input).first().setInputFiles(process.env.LONG); const a = Date.now(); t = await done(p, 110000); say(/flashes fast enough/.test(t), 'EXT-21 a strobe at 0:50 of two minutes', t); console.log('       took ' + Math.round((Date.now() - a) / 1000) + ' s'); }
  await p.context().close();

  p = await open('en', { old: true }); await p.locator(input).first().setInputFiles(F('strobe.webm')); t = await done(p); say(/could not be checked/i.test(t) && !/No heavy flashing/.test(t), 'EXT-21 a browser that cannot measure it says so', t); await p.context().close();

  /* EXT-20: ask about one clip, add another before the answer */
  const isAsk = (q) => q.request().method() === 'POST' && /inlineData/.test(q.request().postData() || '');
  const answer = (q, o) => q.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(o) }] } }] }) }).catch(() => {});
  p = await open('en', { seed: { nc_mod_ai: 'yes' } }); let asked = 0, sent = '';
  await p.route((u) => u.hostname.startsWith('novaclip-ai'), async (q) => { if (!isAsk(q)) return q.fallback(); const no = ++asked; sent = q.request().postData(); if (no === 1) await new Promise((k) => setTimeout(k, 7000)); await answer(q, { rating: 'nudity', confidence: 'high', why: 'answer ' + no }); });
  await p.locator(input).first().setInputFiles(F('clip.mp4')); await done(p); await click(p, '#ncmodRun'); for (let i = 0; i < 80 && !asked; i++) await p.waitForTimeout(100);
  await p.locator(input).first().setInputFiles(F('strobe.webm')); await done(p); await p.waitForTimeout(8000); t = await done(p);
  say(asked === 1 && /strobe\.webm/.test(t) && !/nudity|answer 1/.test(t), 'EXT-20 an answer about one clip is not written on the next', asked + t);
  await click(p, '#ncmodRun'); await p.waitForFunction(() => /answer 2|Could not ask/.test(document.querySelector('.ncmod').textContent), null, { timeout: 15000 }).catch(() => {}); t = await done(p); say(/answer 2/.test(t), 'EXT-20 and the button there asks about that clip', t); say(sent && !/Write \\"why\\"/.test(sent), 'EXT-22 in English no language is asked for (control)', sent.slice(0, 100)); await p.context().close();

  /* EXT-22 */
  for (const [lang, warn, ask, on, name] of [['id', 'Kedipannya cukup cepat', 'Mau AI melihatnya', 'Nyalakan', 'Indonesia'], ['pt', 'Isto pisca depressa', 'Queres que a IA', 'Ligar', 'Portugu']]) {
    p = await open(lang, { viewport: { width: 360, height: 740 } }); let q2 = '';
    await p.route((u) => u.hostname.startsWith('novaclip-ai'), async (q) => { if (!isAsk(q)) return q.fallback(); q2 = q.request().postData(); await answer(q, { rating: 'ok', confidence: 'high', why: 'ZZZ' }); });
    await p.locator(input).first().setInputFiles(F('strobe.webm')); t = await done(p); say(t.includes(warn) && t.includes(ask), 'EXT-22 the warning and the question are in ' + lang, t);
    const left = await p.evaluate(() => { const m = document.querySelector('.ncmod'), o = []; if (!m) return ['no panel']; const w = document.createTreeWalker(m, 4); while (w.nextNode()) { const s = w.currentNode.nodeValue; if (/\b(the|this|frames|what|with|nothing)\b/i.test(s)) o.push(s); } return o; }); say(!left.length, 'EXT-22 no English is left, ' + lang, JSON.stringify(left));
    say(await p.evaluate(() => { const b = document.querySelector('.ncmod').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; }), 'the panel fits 360 px, ' + lang, ''); if (SHOTS) await p.screenshot({ path: SHOTS + '/clip-' + lang + '.png' });
    await p.evaluate((on) => { const b = [...document.querySelectorAll('.ncmod button')].find((b) => b.textContent === on || b.className === 'yes'); b.click(); }, on); await p.waitForFunction(() => /ZZZ/.test(document.querySelector('.ncmod').textContent), null, { timeout: 15000 }).catch(() => {}); say(q2.includes('Write') && q2.includes(name), 'EXT-22 the AI is asked to answer in that language, ' + lang, q2.slice(0, 200)); await p.context().close();
  }
  say(!errs.length, 'no page errors', errs.join(' | ')); await r.b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(2); });
