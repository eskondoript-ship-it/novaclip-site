/* The Family Shield, loaded in a real Chromium, on stand-in YouTube pages:
   R3S-01, R3S-08, R3S-09, R3S-10, R3Q-06, ST2-01, 02, 03, 07, 08.
   node tests/browser/shield.cjs                    (SITE=/other/checkout) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const R = process.env.SITE || path.resolve(__dirname, '../..'), E = R + '/extension';
let bad = 0; const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/* one second of a tone and a colour, made by the browser itself */
const card = (id, title, chan, handle) => `<ytd-rich-item-renderer id="${id}" style="display:block;height:60px"><a id="video-title-link" href="/watch?v=${id}" title="${title}"><h3>${title}</h3></a><ytd-channel-name><a href="/@${handle}">${chan}</a></ytd-channel-name></ytd-rich-item-renderer>`;
const PAGES = {
  '/': () => '<title>YouTube</title><div id="feed">' + card('v1', 'Minecraft castle build', 'Builder Bob', 'builderbob') + card('v2', 'A calm day', 'Nasty Channel', 'nastychannel') + '</div>',
  '/results': (u) => '<title>' + (u.searchParams.get('search_query') || '') + ' - YouTube</title><div>results</div>',
  '/results-late': () => '<title>YouTube</title><div>results</div>',
  '/watch': (u) => '<title>' + (u.searchParams.get('v') === 'bad' ? 'thinspo compilation' : 'Minecraft castle build') + ' - YouTube</title><video id="v" loop></video>'
};
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/ncfs'), { executablePath: '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-extensions-except=' + E, '--load-extension=' + E] });
  await ctx.route((u) => u.protocol !== 'chrome-extension:', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'www.youtube.com') { const f = PAGES[u.pathname]; return f ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>' + f(u) + '</body></html>' }) : r.fulfill({ status: 404, body: '' }); }
    if (u.hostname !== 'novaclip.org') return r.abort();
    const f = R + (u.pathname === '/' ? '/index.html' : u.pathname);
    return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f, contentType: { html: 'text/html', js: 'text/javascript', css: 'text/css' }[f.split('.').pop()] }) : r.fulfill({ status: 404, body: '' });
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'), id = sw.url().split('/')[2]; await wait(1200);
  const store = () => sw.evaluate(() => chrome.storage.local.get(null)), put = (o) => sw.evaluate((o) => chrome.storage.local.set(o), o);
  const o = await ctx.newPage(); await o.goto('chrome-extension://' + id + '/options.html');
  const why = await o.textContent('#pinWhy');
  check('R3S-08 the shield does not suggest using the dashboard PIN again', !/can be the same PIN/.test(why) && /different/i.test(why), why);
  const p = await ctx.newPage(); await p.goto('https://novaclip.org/offline.html');
  const send = (m) => p.evaluate(([id, m]) => new Promise((r) => chrome.runtime.sendMessage(id, m, (x) => r(x || {}))), [id, m]);
  const status0 = await send({ type: 'ncfs-status' });
  check('R3S-10 it says it has no PIN and no rules from a parent yet', status0.ok && status0.hasPin === false && status0.fromParent === false, status0);
  for (const [k, v] of [['#pinNew', '80513'], ['#pinTwo', '80513']]) await o.fill(k, v); await o.click('#pinForm button'); await wait(600);
  const S = await p.evaluate(() => fetch('/family-filter.js').then((r) => r.text()).then((t) => { (0, eval)(t); return NCFilter.defaults('tween'); }));
  S.block = ['nastychannel']; S.allow = ['Builder Bob'];
  const r1 = await send({ type: 'ncfs-settings', pin: '80513', settings: S });
  check('R3S-01 searches are still checked after a parent saves', r1.ok && (await store()).nc_family_settings.safeSearch === true, (await store()).nc_family_settings);

  const y = await ctx.newPage(), cover = () => y.evaluate(() => !!document.querySelector('.ncfs-cover'));
  const old = (await store()).nc_family_settings; delete old.safeSearch; await put({ nc_family_settings: old });
  await y.goto('https://www.youtube.com/results-late?search_query=thinspo'); await wait(500); const c1 = await cover(); await wait(4200); const c2 = await cover();
  check('R3S-01 and rules saved by the old version recover by themselves', c1);
  check('ST2-01 a blocked search stays covered', c1 && c2, [c1, c2]);
  await y.evaluate(() => { history.pushState({}, '', '/results-late?search_query=minecraft'); document.body.append('x'); }); await wait(1500);
  check('ST2-01 and an ordinary one after it is not', !(await cover()));

  await y.goto('https://www.youtube.com/watch?v=bad'); await wait(700);
  const playing = await y.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 16; c.getContext('2d').fillRect(0, 0, 9, 9); const v = document.getElementById('v');
    v.muted = true; v.srcObject = c.captureStream(10); const t = setInterval(() => c.getContext('2d').fillRect(Math.random() * 9, 0, 3, 3), 50);
    v.play().catch(() => {}); await new Promise((r) => setTimeout(r, 500)); const a = v.paused; v.play().catch(() => {}); await new Promise((r) => setTimeout(r, 900)); clearInterval(t); return [a, v.paused];
  });
  check('ST2-02 nothing plays behind the cover, however often it is started', await cover() && playing[0] && playing[1], playing);

  await y.goto('https://www.youtube.com/'); await wait(700);
  const hid = (id) => y.evaluate((id) => getComputedStyle(document.getElementById(id)).display === 'none', id);
  check('ST2-03 a channel on the block list is hidden in the feed, by its handle', await hid('v2') && !(await hid('v1')), [await hid('v2'), await hid('v1')]);
  await y.evaluate(() => { const a = document.querySelector('#v1 a'); a.href = '/watch?v=n1'; a.title = 'thinspo tips'; a.querySelector('h3').textContent = 'thinspo tips'; document.querySelector('#v1 ytd-channel-name a').textContent = 'Someone'; document.querySelector('#v1 ytd-channel-name a').href = '/@someone'; }); await wait(700);
  check('ST2-08 a card given a new video is looked at again', await hid('v1'));
  await y.evaluate(() => { const a = document.querySelector('#v1 a'); a.href = '/watch?v=n2'; a.title = 'Cooking rice'; a.querySelector('h3').textContent = 'Cooking rice'; }); await wait(700);
  check('ST2-08 and shown again when the next one is fine', !(await hid('v1')));

  await put({ nc_family_log: [] });
  await y.evaluate(() => { document.getElementById('feed').innerHTML = Array.from({ length: 20 }, (_, i) => `<ytd-video-renderer style="display:block"><a href="/watch?v=z${i}" title="${['thinspo', 'free robux generator', 'cs2 gambling', 'onlyfans leaked'][i % 4]} ${i}">x</a></ytd-video-renderer>`).join(''); }); await wait(1200);
  const log = (await store()).nc_family_log; check('ST2-07 twenty blocked at once are twenty in the log', log.reduce((n, e) => n + e.count, 0) === 20, log.map((e) => [e.category, e.count]));

  await p.evaluate(([id]) => Promise.all(Array.from({ length: 60 }, (_, i) => new Promise((r) => chrome.runtime.sendMessage(id, { type: 'ncfs-settings', pin: String(10000 + i), settings: { enabled: false } }, r)))), [id]);
  const t = await store(); const until = Math.max(...Object.values(t.nc_shield_tries).map((x) => (x && x.until) || (typeof x === 'number' && x > 1e12 ? x : 0)));
  check('R3S-09 wrong guesses close it for fifteen minutes at the most', until - Date.now() <= 15 * 60000 + 1000 && until > Date.now(), (until - Date.now()) / 60000);
  check('R3S-09 guessing still gets nowhere', t.nc_family_settings.enabled !== false);
  await o.reload(); await o.fill('#pinOld', '80513'); await o.fill('#pinNew', '90514'); await o.fill('#pinTwo', '90514'); await o.click('#pinForm button'); await wait(700);
  check('R3S-09 the parent still gets in on the shield\'s own page', /Saved/.test(await o.textContent('#pinSay')), await o.textContent('#pinSay'));

  /* what the site says. The tests above wrote rules straight into the shield, which it now reports, so a parent saves first. */
  await p.evaluate(([id, S]) => new Promise((r) => chrome.runtime.sendMessage(id, { type: 'ncfs-settings', pin: '90514', settings: S }, r)), [id, S]);
  const seed = (x) => p.evaluate((x) => { localStorage.clear(); for (const k in x) localStorage.setItem(k, x[k]); }, x);
  const base = { nc_consent: 'no', nc_tour_done: '1', nc_category_asked: '1', nc_category: 'gaming' }, ghost = 'a'.repeat(32);
  await seed({ ...base }); await p.goto('https://novaclip.org/shield.html'); await wait(1200);
  check('R3S-10 with the shield here, the page says so', /installed/i.test(await p.textContent('#statusText')) && !/not installed/i.test(await p.textContent('#statusText')));
  await ctx.close();

  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), q = await (await b.newContext()).newPage();
  await q.route('**/*', (r) => { const u = new URL(r.request().url()), f = R + u.pathname; return u.hostname === 'novaclip.org' && fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ path: f, contentType: { html: 'text/html', js: 'text/javascript', css: 'text/css' }[f.split('.').pop()] }) : r.abort(); });
  await q.goto('https://novaclip.org/offline.html'); await q.evaluate((x) => { for (const k in x) localStorage.setItem(k, x[k]); }, { ...base, nc_shield_id: ghost, nc_family_settings: JSON.stringify({ enabled: true, categories: ['scams'] }) });
  await q.goto('https://novaclip.org/shield.html'); await wait(2500); const txt = await q.textContent('#statusText');
  check('R3S-10 remembered from another day and gone now: the page does not say it is installed and paired', !/is installed and paired/.test(txt) && /not|n’t|n't/.test(txt), txt);
  await q.goto('https://novaclip.org/parent.html'); await wait(600); await q.evaluate(() => { document.getElementById('dash').style.display = 'block'; try { fInit(); } catch (e) {} pdShieldState(); }); await wait(2200);
  const pill = await q.textContent('#pdShieldPill'); check('R3Q-06 the dashboard does not say it is active either', !/Active/.test(pill), pill);
  await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
