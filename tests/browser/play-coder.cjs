/* Coder with made-up answers from the AI: the preview, the notes, a page cut short, and coming back. R4SOC-15, 18, 19. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(4000);
  await seed(p, { nc_lang: process.env.L || 'en' }); await p.goto('https://novaclip.org/coder.html'); await p.waitForFunction(() => window.ncAsk && window.ncEscape);
  await p.evaluate(() => { window.asked = []; window.ncAsk = async (q) => { window.asked.push(q); return { text: window.reply, err: '' }; }; });
  const build = async (reply, q = 'a goal bar') => { await p.evaluate((t) => { window.reply = t; }, reply); await p.fill('#ask', q); await p.click('#go'); await p.waitForTimeout(500); };
  const inside = async (js) => { try { const f = await (await p.$('#preview')).contentFrame(); return await f.evaluate(js); } catch (e) { return 'ERR ' + e.message.slice(0, 90); } };
  const page = (b) => '```html\n<!DOCTYPE html><html><head><title>x</title></head><body>' + b + '</body></html>\n```';

  await build('CAN: a goal bar.\n' + page('<p id="g">Goal: loading</p><script>localStorage.goal = 1000; localStorage.setItem("n", 5); document.getElementById("g").textContent = "Goal: " + localStorage.getItem("goal") + " " + localStorage.n + " " + localStorage.length + " " + localStorage.getItem("none")</script>') + '\nNOTES: Open it in OBS.');
  say(await inside('document.getElementById("g").textContent') === 'Goal: 1000 5 2 null', 'a page that remembers something runs in the preview', await inside('document.getElementById("g").textContent'));
  say(await inside('document.compatMode') === 'CSS1Compat', 'and is drawn the way the downloaded one is');
  say(!/boxed/.test(await p.textContent('#code')), 'the code to download is as it was written');
  say(/forgotten|akan hilang/.test(await p.innerText('#result')), 'and it says that saved things reset here');
  say(await p.textContent('#notes') === 'Open it in OBS.', 'the notes are the notes');
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '-coder.png', fullPage: true });

  await build('CAN: a dark page.\n' + page('<style>/* Design notes: dark */ body{color:red}</style><p>hi</p>') + '\n**NOTES:** Change the colour.');
  say(await p.textContent('#notes') === 'Change the colour.', 'the word notes in the code is not the notes', (await p.textContent('#notes')).slice(0, 60));
  await build('\n\n**CANNOT:** a page has no server.\n**INSTEAD:** a list on this device');
  say(/a page has no server/.test(await p.textContent('#verdict')) && !/did not deliver/.test(await p.textContent('#verdict')), 'a refusal after an empty line is a refusal', await p.textContent('#verdict'));

  await build('CAN: a long page.\n```html\n<!DOCTYPE html><html><head></head><body><p id="a">first</p><p id="b">sec', 'a long page');
  say(/too long|terlalu panjang/.test(await p.textContent('#verdict')) && /first/.test(await p.textContent('#code')), 'a page cut short says so and shows what there is', (await p.textContent('#verdict')).slice(0, 80));
  await p.evaluate(() => { window.reply = '```html\n<p id="b">second</p></body></html>\n```\nNOTES: Done.'; });
  await p.click('#more').catch(() => {}); await p.waitForTimeout(500);
  say(await inside('document.getElementById("b").textContent') === 'second' && (await p.textContent('#code')).split('id="b"').length === 2, 'and the rest is written after it', await inside('document.body.innerHTML'));

  await build('CAN: links.\n' + page('<a id="o" href="https://youtube.com/@me">me</a><a id="h" href="#z">down</a><p id="z">z</p>'), 'link page');
  const pop = p.waitForEvent('popup', { timeout: 2500 }).catch(() => null); await inside('document.getElementById("o").click()');
  say(!!(await pop) && await inside('!!document.getElementById("z")') === true, 'a link opens in a tab and leaves the preview alone');
  await inside('document.getElementById("h").click()'); await p.waitForTimeout(200); say(await inside('!!document.getElementById("z")') === true, 'and so does one down the page');
  await inside('document.body.innerHTML=""'); await p.click('#tCode'); await p.click('#tPrev'); await p.waitForTimeout(400);
  say(await inside('!!document.getElementById("z")') === true, 'Preview starts the page again');
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); }); await p.click('#cp'); await p.waitForTimeout(150);
  say(await p.isVisible('#code'), 'Copy that is refused shows the code to copy by hand');

  await p.reload(); await p.waitForTimeout(900);
  const last = p.locator('#lastrow button'); say(await last.count() === 4, 'after a reload the last pages are there', String(await last.count()));
  if (await last.count()) { await last.last().click(); await p.waitForTimeout(400); }
  say(/Goal: 1000/.test(await inside('document.body.innerText')), 'and open again', await inside('document.body.innerText'));
  const as = async (of) => { await p.evaluate((of) => of ? localStorage.setItem('nc_data_of', of) : localStorage.removeItem('nc_data_of'), of); await p.reload(); await p.waitForTimeout(700); return last.count(); };
  const own = await p.evaluate(() => localStorage.getItem('nc_data_of') || ''); say(await as(own || 'ana') === 4, 'the account they were made under has them');
  say(await as('budi') === 0, 'the next person to sign in on this computer does not get them'); say(await as(own || 'ana') === 4, 'and they are back when the first one returns');
  say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), 'fits 360 pixels');
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
