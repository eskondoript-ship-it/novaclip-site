/* The Coder: one page at a time, a page that crashes says so, and ordinary words are not refused. LEARN-10, 11, PHONE-24. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more || '').slice(0, 260)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(4000);
  await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  await seed(p, { nc_lang: process.env.L || 'en' }); await p.goto('https://novaclip.org/coder.html'); await p.waitForFunction(() => window.ncAsk && window.ncEscape);
  await p.evaluate(() => { window.asked = []; window.paid = 0; window.addPts = (n) => { window.paid += n; }; window.ncAsk = (q) => { window.asked.push(q); const a = Array.isArray(window.reply[0]) ? window.reply.shift() : window.reply; return new Promise((k) => setTimeout(() => k({ text: a[0], err: '' }), a[1])); }; });
  const page = (b, t = 'x') => 'CAN: a ' + t + ' page.\n```html\n<!DOCTYPE html>\n<html><head><title>' + t + '</title></head>\n<body>' + b + '\n</body></html>\n```\nNOTES: Done.';
  const set = (a) => p.evaluate((a) => { window.reply = a; }, a), v = () => p.innerText('#verdict'), S = () => p.evaluate(() => ({ asked: window.asked.length, paid: window.paid }));
  await set([[page('<p>1</p>', 'first'), 900], [page('<p>2</p>', 'second'), 50]]); await p.fill('#ask', 'first thing'); await p.press('#ask', 'Control+Enter'); await p.waitForTimeout(80); await p.fill('#ask', 'second thing'); await p.press('#ask', 'Control+Enter'); await p.waitForTimeout(3000);
  say((await S()).asked === 1 && /first page/.test(await v()), 'LEARN-10 one page at a time', JSON.stringify(await S()) + await v());
  const build = async (b, ms = 2600) => { await set([page(b), 50]); await p.fill('#ask', 'a goal bar'); await p.click('#go'); await p.waitForTimeout(ms); };
  const n = await S(); await build('<p id=g>ok</p><script>document.getElementById("g").textContent = "fine"</script>'); say(/Built it|Sudah jadi|page\./.test(await v()) && (await S()).paid === n.paid + 10 && !(await p.isVisible('#fix').catch(() => false)), 'control: a page that works is built and paid', await v());
  const m = await S(); await build('<div>goal</div>\n<script>\nvar a = 1;\ndocument.getElementById("nope").textContent = "x";\n</script>'); const t = await v();
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '-coder.png' });
  say(/Cannot set properties of null/.test(t) && /\b6\b/.test(t) && !/Built it/.test(t), 'LEARN-11 a page that crashes says so, with the line', t); say((await S()).paid === m.paid, 'LEARN-11 and pays nothing', JSON.stringify(await S()));
  await set([page('<p id=q>repaired</p>'), 50]); await p.click('#fix').catch((e) => say(false, 'LEARN-11 it can be repaired', e.message)); await p.waitForTimeout(2600); const q = await p.evaluate(() => window.asked[window.asked.length - 1]);
  say(/Cannot set properties/.test(q) && /nope/.test(q) && /repaired/.test(await p.textContent('#code')) && !(await p.isVisible('#fix')), 'LEARN-11 the AI gets the mistake and the file, and the new page is shown', q.slice(-200));
  await build('<script>Promise.reject(new TypeError("late one"))</script>'); say(/late one/.test(await v()), 'LEARN-11 also a mistake in a promise', await v());
  await build('<script>Promise.reject(new DOMException("play() failed", "NotAllowedError"))</script>'); say(!/play\(\)/.test(await v()) && !(await p.isVisible('#fix')), 'control: what only the box refuses is no mistake', await v());
  const no = (s) => p.evaluate(async (s) => { window.reply = ['CANNOT: x', 0]; const k = window.asked.length; document.getElementById('ask').value = s; document.getElementById('go').click(); await new Promise((r) => setTimeout(r, 60)); return window.asked.length === k; }, s);
  for (const s of ['a countdown to the Taylor Swift concert', 'a banner for my Discord server', 'papan aturan untuk server Minecraft-ku', 'tier list HP Android murah', 'kuis tentang Android vs iPhone', 'a mood board to express myself', 'a soundboard with my favourite buttons']) say(!(await no(s)), 'PHONE-24 goes to the AI: ' + s);
  for (const s of ['make me an android app', 'halaman daftar tugas dengan login', 'a database for my users', 'a view bot', 'an express.js backend']) say(await no(s), 'control, still refused: ' + s);
  await build('<script>while (true) {}</script>', 5500); let hung = false; const left = await Promise.race([v(), new Promise((k) => setTimeout(() => { hung = true; k('the whole page hangs'); }, 3000))]); say(!hung && /stuck|macet/.test(left), 'LEARN-11 a page that never stops says so', left);
  await Promise.race([r.b.close(), new Promise((k) => setTimeout(k, 3000))]); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
