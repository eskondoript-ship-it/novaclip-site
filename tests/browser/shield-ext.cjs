/* The Family Shield itself, installed in a real browser, on imitated pages: what a site does to its cards,
   Twitch's own gambling categories, whose post it is, one broken link, and the cover on a phone's width.
   node tests/browser/shield-ext.cjs */
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const R = process.env.SITE || path.resolve(__dirname, '../..'), F = require(R + '/family-filter.js'), SHOTS = process.env.SHOTS, wait = (ms) => new Promise((k) => setTimeout(k, ms));
let bad = 0; const say = (ok, n, x) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok ? '' : ' ' + JSON.stringify(x))); };
const B = 'style="display:block;width:300px;height:60px"', tt = (id, t) => `<div id="${id}" class="a" data-e2e="recommend-list-item-container" ${B}><a data-e2e="video-author-uniqueid" href="/@bob">bob</a><div data-e2e="video-desc">${t}</div></div>`;
const tw = (id, t, slug, cat) => `<article id="${id}" data-a-target="card" ${B}><h3>${t}</h3><a data-a-target="preview-card-channel-link" href="/kim">kim</a><a data-a-target="preview-card-game-link" href="/directory/category/${slug}">${cat}</a></article>`;
const yt = (id, t, a) => `<ytd-video-renderer id="${id}" ${B}><a id="video-title" href="/watch?v=${id}">${t}</a><ytd-channel-name><a href="${a}">x</a></ytd-channel-name></ytd-video-renderer>`;
const PAGES = { 'www.tiktok.com/': '<title>TikTok</title>' + tt('t1', 'slot gacor hari ini') + tt('t2', 'castle build'),
  'www.twitch.tv/': '<title>Twitch</title>' + tw('w1', 'evening stream', 'slots', 'Slot') + tw('w2', '4 slots left in my server', 'minecraft', 'Minecraft'),
  'www.twitch.tv/directory/category/virtual-casino': '<title>Kasino - Twitch</title><p>x</p>', 'www.twitch.tv/directory/category/minecraft': '<title>Minecraft - Twitch</title><p>x</p>',
  'www.twitch.tv/kim': `<title>kim - Twitch</title><h2 data-a-target="stream-title" ${B}>evening stream</h2><a data-a-target="stream-game-link" ${B} href="/directory/category/virtual-casino">Kasino Virtual</a>`,
  'www.twitch.tv/videos/1': `<title>old stream - Twitch</title><div class="channel-info-content"><a ${B} href="/nastyguy">nastyguy</a></div>`, 'www.twitch.tv/videos/2': `<title>old stream - Twitch</title><div class="channel-info-content"><a ${B} href="/kim">kim</a></div><a href="/nastyguy">nastyguy</a>`,
  'www.instagram.com/p/1/': `<title>Instagram</title><main><header ${B}><a ${B} href="/nastyguy/">nastyguy</a></header></main>`, 'www.instagram.com/reel/2/': '<title>Instagram</title><meta property="og:url" content="https://www.instagram.com/nastyguy/reel/2/"><main>x</main>',
  'www.instagram.com/p/3/': `<title>Instagram</title><main><header ${B}><a ${B} href="/kim/">kim</a></header><p>with <a href="/nastyguy/">nastyguy</a></p></main>`,
  'www.youtube.com/': '<title>YouTube</title>' + yt('y1', 'nice walk', '/@50%off') + yt('y2', 'slot gacor hari ini', '/@bob'), 'www.youtube.com/results': '<title>YouTube</title><p>x</p>' };
(async () => {
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(os.tmpdir() + '/ncfs'), { executablePath: '/opt/pw-browsers/chromium', headless: false, args: ['--headless=new', '--no-sandbox', '--disable-extensions-except=' + R + '/extension', '--load-extension=' + R + '/extension'] });
  await ctx.route((u) => u.protocol !== 'chrome-extension:', (r) => { const u = new URL(r.request().url()), f = PAGES[u.hostname + u.pathname]; return f ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width"><body>' + f }) : r.abort(); });
  while (!ctx.serviceWorkers().length) await wait(100); await wait(900); const sw = ctx.serviceWorkers()[0], put = (o) => sw.evaluate((o) => chrome.storage.local.set({ nc_family_settings: o }), Object.assign(F.defaults('teen'), { block: ['nastyguy'] }, o));
  await put({}); const y = await ctx.newPage(), go = async (u) => { await y.goto('https://www.' + u); await wait(700); }, gone = (id) => y.evaluate((id) => getComputedStyle(document.getElementById(id)).display === 'none', id), covered = () => y.evaluate(() => !!document.querySelector('.ncfs-cover'));
  await go('tiktok.com/'); say(await gone('t1') && !(await gone('t2')), 'a gambling card is hidden and a calm one is not (control)');
  say(await y.evaluate(async () => { const e = document.getElementById('t1'); let seen = 0; for (let i = 0; i < 10; i++) { e.className = 'a active' + i; await new Promise((k) => requestAnimationFrame(k)); if (getComputedStyle(e).display !== 'none') seen++; } return seen; }) === 0, 'EXT-03 it stays hidden when the site writes its class anew');
  await y.evaluate(() => { document.querySelector('#t1 [data-e2e="video-desc"]').textContent = 'castle build two'; }); await wait(500); say(!(await gone('t1')), 'EXT-03 a calm video put into the same card is shown');
  await go('twitch.tv/'); say(await gone('w1') && !(await gone('w2')), 'EXT-04 a card filed under Slots is hidden, "4 slots left" is not', [await gone('w1'), await gone('w2')]);
  await go('twitch.tv/directory/category/virtual-casino'); say(await covered(), 'EXT-04 the category page is covered'); await go('twitch.tv/kim'); say(await covered(), 'EXT-04 a stream in it too, with its name in another language'); await go('twitch.tv/directory/category/minecraft'); say(!(await covered()), 'EXT-04 Minecraft is not (control)');
  for (const u of ['twitch.tv/videos/1', 'instagram.com/p/1/', 'instagram.com/reel/2/']) { await go(u); say(await covered(), 'EXT-05 a blocked name holds on ' + u); }
  for (const u of ['twitch.tv/videos/2', 'instagram.com/p/3/']) { await go(u); say(!(await covered()), 'EXT-05 a name that is only mentioned does not count on ' + u); }
  await go('youtube.com/'); say(!(await gone('y1')) && await gone('y2'), 'EXT-06 a broken link costs nothing on the rest of the page');
  for (const lang of ['en', 'id']) { await put({ lang }); await y.setViewportSize({ width: 360, height: 640 }); await go('youtube.com/results?search_query=thinspo'); const m = await y.evaluate(() => { const c = document.querySelector('.ncfs-cover'), b = c && c.querySelector('.ncfs-card').getBoundingClientRect(); return b && { t: Math.round(b.top), l: b.left, r: b.right, w: innerWidth, sh: c.scrollHeight, h: Math.round(b.height), txt: c.innerText }; });
    say(m && m.t >= 0 && m.l >= 0 && m.r <= m.w && m.sh >= m.t + m.h && /119/.test(m.txt), 'the cover fits 360 px, its top can be reached, ' + lang, m); if (SHOTS) await y.screenshot({ path: SHOTS + '/cover-' + lang + '.png' }); }
  await ctx.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(2); });
