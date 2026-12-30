/* The Family Shield on stand-in pages laid out like the four sites:
   R4FAM-04 to 16, 24, 25, 28, 29, 37.
   node tests/browser/family-shield.cjs [feed|state]   (SITE=/other/checkout) */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), os = require('os');
const R = process.env.SITE || path.resolve(__dirname, '../..'), WHICH = process.argv[2] || 'all';
let bad = 0; const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const B = 'style="display:block;min-height:40px"';
const ytCard = (id, title, chan, handle) => `<ytd-rich-item-renderer id="${id}" ${B}><yt-lockup-view-model ${B}><a href="/watch?v=${id}" title="${title}"><h3>${title}</h3></a><ytd-channel-name><a href="/@${handle}">${chan}</a></ytd-channel-name><span class="views">1 view</span></yt-lockup-view-model></ytd-rich-item-renderer>`;
const ttItem = (id, user, cap, label) => `<div data-e2e="recommend-list-item-container" id="${id}" ${B}><h4><a href="/@${user}">${user}</a></h4><div data-e2e="video-desc">${cap}</div>${label ? `<button aria-label="${label}">x</button>` : ''}</div>`;
const watch = (title, chan, handle, feedFirst) => `<title>${title} - YouTube</title><div id="home" hidden>${feedFirst || ''}</div><ytd-watch-flexy ${B}><video id="v" loop></video><div id="owner" ${B}><ytd-video-owner-renderer ${B}><ytd-channel-name><a href="/@${handle}">${chan}</a></ytd-channel-name></ytd-video-owner-renderer></div></ytd-watch-flexy>`;
const PAGES = {
  'www.youtube.com/': () => '<title>YouTube</title><div id="feed">' + ytCard('n1', 'A calm day', 'Nasty Channel', 'nastychannel') + ytCard('g1', 'Minecraft castle', 'Builder Bob', 'builderbob') + '</div>',
  'www.youtube.com/watch': (u) => u.searchParams.get('v') === 'desc' ? '<title>A walk - YouTube</title><meta name="description" content="free robux generator"><div>x</div>' : watch({ calm: 'A calm day', thin: 'thinspo tips', ok: 'Minecraft castle' }[u.searchParams.get('v')], ...(u.searchParams.get('v') === 'calm' ? ['Nasty Channel', 'nastychannel'] : ['Somebody', 'somebody']), ytCard('h', 'hi', ...(u.searchParams.get('first') === 'nasty' ? ['Nasty Channel', 'nastychannel'] : ['Good Friend', 'goodfriend']))),
  'www.youtube.com/late': () => '<title>A calm day - YouTube</title>',
  'www.youtube.com/shorts/s1': () => `<title>A calm day - YouTube</title><ytd-reel-video-renderer is-active ${B}><yt-reel-channel-bar-view-model ${B}><a href="/@nastychannel/shorts">@nastychannel</a></yt-reel-channel-bar-view-model></ytd-reel-video-renderer>`,
  'www.youtube.com/@nastychannel': () => '<title>Nasty Channel - YouTube</title><div>videos</div>',
  'www.youtube.com/hashtag/thinspo': () => '<title>YouTube</title><div>x</div>',
  'www.tiktok.com/': () => '<title>slot gacor hari ini | TikTok</title>' + ttItem('t1', 'spam', 'slot gacor hari ini', 'Like video') + ttItem('t2', 'bob', 'castle build') + ttItem('t3', 'other', 'slot gacor <a href="/@goodfriend">@goodfriend</a>') + ttItem('t4', 'bob', 'thanks to <a href="/@nastychannel">@nastychannel</a>') + '<div data-e2e="recommend-list-item-container" id="t5" ' + B + '><h4>spam</h4><div>slot gacor hari ini</div></div>',
  'www.tiktok.com/tag/thinspo': () => '<title>TikTok</title><div>x</div>',
  'www.tiktok.com/@spam/video/1': () => '<title>TikTok</title><div data-e2e="browse-video-desc" ' + B + '>slot gacor hari ini</div>',
  'www.instagram.com/': () => `<title>Instagram</title><article id="i1" ${B}><header><a href="/spam/">spam</a></header><img alt="Photo by Budi on December 1"><span>slot gacor hari ini</span></article><article id="i2" ${B}><header><a href="/bob/">bob</a></header><img alt="Photo by Bob"><span>castle</span><a href="/nastychannel/">nastychannel</a> liked this</article>`,
  'www.instagram.com/explore/tags/slotgacor/': () => '<title>Instagram</title><div>x</div>',
  'www.twitch.tv/directory/category/cs2-gambling': () => '<title>Twitch</title><div>x</div>'
};
async function boot(exts) {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/ncfs'), { executablePath: '/opt/pw-browsers/chromium', headless: false,
    args: ['--headless=new', '--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--disable-extensions-except=' + exts.join(','), '--load-extension=' + exts.join(',')] });
  await ctx.route((u) => u.protocol !== 'chrome-extension:', (r) => {
    const u = new URL(r.request().url()), f = PAGES[u.hostname + u.pathname];
    if (f) return r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>' + f(u) + '</body></html>' });
    if (u.hostname !== 'novaclip.org') return r.abort();
    const p = R + (u.pathname === '/' ? '/index.html' : u.pathname);
    return fs.existsSync(p) && fs.statSync(p).isFile() ? r.fulfill({ path: p, contentType: { html: 'text/html', js: 'text/javascript', css: 'text/css' }[p.split('.').pop()] }) : r.fulfill({ status: 404, body: '' });
  });
  while (ctx.serviceWorkers().length < exts.length) await wait(100);
  await wait(900);
  return ctx;
}
const F = require(R + '/family-filter.js');
const rules = (o) => Object.assign(F.defaults('tween'), o);
const covered = (y) => y.evaluate(() => { const c = document.querySelector('.ncfs-cover, #ncfs-cover'); return c ? c.textContent : ''; });
const gone = (y, id) => y.evaluate((id) => getComputedStyle(document.getElementById(id)).display === 'none', id);
const tone = (y, sel) => y.evaluate(async (sel) => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillRect(0, 0, 9, 9); const v = document.querySelector(sel); v.srcObject = c.captureStream(10); setInterval(() => x.fillRect(Math.random() * 9, 0, 3, 3), 50); await v.play().catch(() => {}); }, sel);

async function feed() {
  const ctx = await boot([R + '/extension']), sw = ctx.serviceWorkers()[0], put = (o) => sw.evaluate((o) => chrome.storage.local.set(o), o), get = () => sw.evaluate(() => chrome.storage.local.get(null));
  const y = await ctx.newPage(), go = async (u, ms) => { await y.goto('https://www.' + u); await wait(ms || 550); };
  for (const name of ['@nastychannel', 'nastychannel', 'Nasty Channel', 'https://www.youtube.com/@nastychannel']) {
    await put({ nc_family_settings: rules({ block: [name] }) });
    await go('youtube.com/'); const got = [await gone(y, 'n1'), !(await gone(y, 'g1')), !(await covered(y))];
    for (const u of ['watch?v=calm', 'shorts/s1', '@nastychannel']) { await go('youtube.com/' + u); got.push(!!(await covered(y))); }
    check('R4FAM-04 "' + name + '" is blocked in the feed, the video, the Short and the channel page', got.every(Boolean), got);
  }
  await put({ nc_family_settings: rules({ block: ['nastychannel', 'Nasty Channel'], allow: ['goodfriend', 'Good Friend'] }) });
  await go('youtube.com/watch?v=thin'); check('R4FAM-05 an allowed channel first in the hidden feed does not open a stranger\'s video', !!(await covered(y)));
  await go('youtube.com/watch?v=ok&first=nasty'); check('R4FAM-05 and a blocked one there does not close it', !(await covered(y)));
  await go('tiktok.com/'); const t = []; for (const i of ['t1', 't2', 't3', 't4', 't5']) t.push(await gone(y, i));
  check('R4FAM-06 one blocked caption does not cover all of TikTok', !(await covered(y)));
  check('R4FAM-07 a caption stuck to the name is read', t[4], t);
  check('R4FAM-10 a label does not stop the caption being read', t[0] && !t[1], t);
  check('R4FAM-12 naming an allowed or a blocked friend changes nothing', t[2] && !t[3], t);
  await go('tiktok.com/@spam/video/1'); check('R4FAM-06 the video opened by itself is still covered', !!(await covered(y)));
  await go('instagram.com/'); check('R4FAM-10, 12 the same on Instagram', await gone(y, 'i1') && !(await gone(y, 'i2')), [await gone(y, 'i1'), await gone(y, 'i2')]);
  for (const u of ['youtube.com/hashtag/thinspo', 'tiktok.com/tag/thinspo', 'instagram.com/explore/tags/slotgacor/', 'twitch.tv/directory/category/cs2-gambling']) { await go(u); check('R4FAM-11 ' + u + ' is checked like a search', !!(await covered(y))); }

  await go('tiktok.com/', 300); await y.evaluate(() => { document.getElementById('t2').insertAdjacentHTML('beforeend', '<video id="v" loop></video>'); }); await tone(y, '#v');
  await y.evaluate(() => { document.querySelector('#t2 [data-e2e="video-desc"]').textContent = 'slot gacor hari ini'; }); await wait(500);
  await y.evaluate(() => { document.getElementById('v').play().catch(() => {}); }); await wait(300);
  const m1 = await y.evaluate(() => { const v = document.getElementById('v'); return [v.paused, v.muted]; });
  await y.evaluate(() => { document.querySelector('#t2 [data-e2e="video-desc"]').textContent = 'castle'; }); await wait(500);
  check('R4FAM-09 a hidden item is silent, and gets its sound back', m1[0] && m1[1] && !(await y.evaluate(() => document.getElementById('v').muted)), m1);

  await go('youtube.com/late'); const before = await covered(y); await y.evaluate(() => history.replaceState({}, '', '/watch?v=calm')); await wait(2500);
  await y.evaluate((h) => { document.body.insertAdjacentHTML('beforeend', h); }, watch('x', 'Nasty Channel', 'nastychannel').replace(/<title>.*?<\/title>/, '')); await wait(500);
  check('R4FAM-13 a channel name that arrives after 2.5 seconds still counts', !before && !!(await covered(y)));
  await go('youtube.com/watch?v=desc'); const d1 = !!(await covered(y)); await y.evaluate(() => { history.pushState({}, '', '/watch?v=ok'); document.title = 'Minecraft castle - YouTube'; }); await wait(700);
  check('R4FAM-14 an old description does not block the next video', d1 && !(await covered(y)), d1);
  await y.evaluate((b) => { document.body.insertAdjacentHTML('beforeend', '<div id="description-inline-expander" ' + b + '>free robux generator here</div>'); }, B); await wait(500);
  check('R4FAM-14 and the description on the screen is read', !!(await covered(y)));

  await go('youtube.com/watch?v=ok'); await y.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id="full" style="width:90px;height:40px">f</button>'); document.getElementById('full').onclick = () => document.getElementById('v').requestFullscreen(); });
  await y.click('#full'); await wait(500); const f1 = await y.evaluate(() => !!document.fullscreenElement);
  await y.evaluate(() => { document.title = 'thinspo compilation - YouTube'; }); await wait(900);
  check('R4FAM-15 the cover leaves full screen, so that it can be read', f1 && !(await y.evaluate(() => !!document.fullscreenElement)) && !!(await covered(y)), f1);
  await y.evaluate(() => { document.title = 'cs2 gambling stream - YouTube'; }); await wait(500); const c = await covered(y);
  check('R4FAM-16 the reason follows the page', /Gambling/.test(c) && !/Self-harm/.test(c), c);
  await y.evaluate(() => document.querySelector('.ncfs-cover, #ncfs-cover').remove()); await wait(500);
  check('R4FAM-16 a cover taken out of the page comes back', !!(await covered(y)));
  await put({ nc_family_settings: rules({ lang: 'id' }) }); await go('youtube.com/watch?v=thin'); const id = await covered(y);
  check('R4FAM-37 the cover speaks the parent\'s Indonesian', /Diblokir/.test(id) && /Kembali/.test(id) && /gangguan makan/.test(id) && !/Blocked|Go back/.test(id), id);

  await put({ nc_family_settings: rules(), nc_family_log: [] }); await go('youtube.com/'); await y.evaluate((h) => { document.getElementById('feed').innerHTML = h; }, ytCard('z1', 'thinspo', 'X', 'x')); await wait(500);
  for (let i = 0; i < 3; i++) { await y.evaluate((i) => { document.querySelector('.views').textContent = i + '0 views'; }, i); await wait(300); }
  await put({ nc_family_settings: rules({ block: ['zz'] }) }); await wait(600);
  const n = (await get()).nc_family_log.reduce((n, e) => n + e.count, 0); check('R4FAM-29 one video is one line in the log', n === 1, n);
  await ctx.close();
}

async function state() {
  const two = fs.mkdtempSync(os.tmpdir() + '/nctwo') + '/shield'; fs.cpSync(R + '/extension', two, { recursive: true });
  const ctx = await boot([R + '/extension', two]);
  /* the page left open before anything of the shield was in it */
  const [s1, s2] = ctx.serviceWorkers(), y = await ctx.newPage();
  for (const [a, b, n] of [[s1, s2, 'first'], [s2, s1, 'second']]) {
    await a.evaluate((o) => chrome.storage.local.set(o), { nc_family_settings: rules({ block: ['nastychannel'] }) }); await b.evaluate((o) => chrome.storage.local.set(o), { nc_family_settings: rules() });
    await y.goto('https://www.youtube.com/'); await wait(900); const h = await gone(y, 'n1'); await y.goto('https://www.youtube.com/watch?v=calm'); await wait(900);
    check('R4FAM-24 with two shields, what the ' + n + ' one blocks stays blocked', h && !!(await covered(y)), [h, await covered(y)]);
  }
  await ctx.close();

  const c2 = await boot([R + '/extension']); let sw = c2.serviceWorkers()[0]; const id = sw.url().split('/')[2];
  const o = await c2.newPage(), open = async () => { await o.goto('chrome-extension://' + id + '/options.html'); await wait(300); };
  await open(); check('R4FAM-25 the shield\'s own page says what a PIN cannot do', /managed child account/.test(await o.textContent('body')) && !/nobody can switch/.test(await o.textContent('body')));
  const pin = async (a, old) => { if (old) await o.fill('#pinOld', old); await o.fill('#pinNew', a); await o.fill('#pinTwo', a); await o.click('#pinForm button'); await wait(900); return o.textContent('#pinSay'); };
  await pin('80513');
  const p = await c2.newPage(); await p.goto('https://novaclip.org/offline.html');
  const send = (m) => p.evaluate(([id, m]) => new Promise((r) => chrome.runtime.sendMessage(id, m, (x) => r(x || {}))), [id, m]), ask = () => send({ type: 'ncfs-status' });
  const save = (o, pin) => send({ type: 'ncfs-settings', pin: pin || '80513', settings: rules(o) });
  const r1 = await save({ block: ['nasty'] }), a1 = await ask();
  check('R4FAM-26 the shield tells the dashboard its rules', r1.ok && a1.settings && a1.settings.block[0] === 'nasty', a1);
  check('R4FAM-25 rules sent with the PIN are not called changed', a1.touched === false && r1.touched === false, [a1.touched, r1.touched]);
  await o.evaluate(() => chrome.storage.local.get('nc_family_settings').then((v) => { v.nc_family_settings.enabled = false; return chrome.storage.local.set(v); })); await wait(200);
  check('R4FAM-25 rules written around the PIN are noticed', (await ask()).touched === true);
  await open(); check('R4FAM-25 and the shield\'s page says so', await o.isVisible('#touched').catch(() => false));
  const r2 = await save({}); check('R4FAM-25 the next save says it and puts it right', r2.touched === true && (await ask()).touched === false, r2);
  await open(); await pin('90514', '80513'); check('R4FAM-25 changing the PIN the proper way is not that', (await ask()).touched === false);
  await o.evaluate(() => chrome.storage.local.remove(['nc_shield_pin'])); await open(); await pin('11223');
  check('R4FAM-25 a PIN thrown away and chosen again is', (await ask()).touched === true);

  /* the shield reloaded while tabs are open */
  await o.evaluate((s) => chrome.storage.local.set({ nc_family_settings: s }), rules());
  const t = await c2.newPage(); await t.goto('https://www.youtube.com/watch?v=ok'); const s = await c2.newPage(); await s.goto('https://www.youtube.com/'); await wait(500);
  /* What the install does to the pages that are open already, by the function that does it. The install page's mark is
     taken off, as it is in a page from before the shield, and has to come back without a reload. */
  const n = await c2.newPage(); await n.goto('https://novaclip.org/shield.html'); await wait(700);
  await n.evaluate(() => { document.documentElement.removeAttribute('data-nc-shield'); }); await wait(300);
  await sw.evaluate(() => (typeof openTabs === 'function' ? openTabs() : 0)); await n.waitForFunction(() => document.documentElement.hasAttribute('data-nc-shield'), null, { timeout: 4000 }).catch(() => {});
  check('R4FAM-08 the install page left open meets the shield without a reload', await n.evaluate((id) => document.documentElement.getAttribute('data-nc-shield') === id, id)); await n.close();
  const next = c2.waitForEvent('serviceworker', { timeout: 8000 }).catch(() => null); await sw.evaluate(() => { setTimeout(() => chrome.runtime.reload(), 50); }); await next; await wait(1500);
  await t.evaluate(() => { document.title = 'thinspo tips - YouTube'; }); await wait(700);
  check('R4FAM-28 a tab open during an update is still protected', !!(await covered(t)));
  await t.evaluate(() => { document.title = 'Minecraft - YouTube'; }); await wait(700); check('R4FAM-28 and not covered for good', !(await covered(t)));
  await s.evaluate((h) => { document.getElementById('feed').innerHTML = h; }, ytCard('q1', 'thinspo', 'X', 'x') + ytCard('q2', 'free robux generator', 'X', 'x') + ytCard('q3', 'castle', 'X', 'x')); await wait(700);
  const q = [await gone(s, 'q1'), await gone(s, 'q2'), await gone(s, 'q3')]; check('R4FAM-28 nor does its feed stop at the first card', q[0] && q[1] && !q[2], q);
  await c2.close();
}
(async () => { if (WHICH !== 'state') await feed(); if (WHICH !== 'feed') await state(); process.exit(bad ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
