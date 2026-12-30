/* STUDIO'S NUMBERS (analytics.html): connecting, changing channel and the period buttons, with Google and YouTube
   played by this file. Nothing reaches the real ones.
   node tests/browser/studio-connect.cjs [signin|switch|numbers|other|words] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); }, only = process.argv[2];
/* __fb: { user, after (ms before the session answers; negative = never), pop: 'ok'|'closed'|'blocked', next: token, uid, back: redirect result } */
const FIREBASE = "const F=()=>window.__fb;const A={get currentUser(){return F().user||null},signOut:async()=>{window.__out=1;const f=JSON.parse(sessionStorage.__fb);f.user=null;f.after=-1;sessionStorage.__fb=JSON.stringify(f)}};" +
  "export class GoogleAuthProvider{constructor(){this.s=[]}addScope(s){this.s.push(s)}setCustomParameters(x){this.p=x}static credentialFromResult(r){return r.c}}export const getAuth=()=>A;" +
  "const res=()=>{F().user={uid:F().uid||'u1',displayName:'Sam'};return{user:F().user,c:{accessToken:F().next||'tA'}}};" +
  "export const signInWithRedirect=async()=>{window.__redirect=1};export const getRedirectResult=async()=>F().back?res():null;" +
  "export const onAuthStateChanged=(a,f)=>{const ms=F().after;if(ms>=0)setTimeout(()=>f(F().user||null),ms)};" +
  "export const signInWithPopup=async(a,p)=>{(window.__asks=window.__asks||[]).push({s:p.s.map(x=>x.split('/').pop()),p:p.p||null});if(F().pop==='closed'||F().pop==='blocked'){const e=new Error('x');e.code='auth/popup-'+(F().pop==='closed'?'closed-by-user':'blocked');throw e}return res()};";
(async () => {
  const r = await rig();
  const part = async (n, f) => { if (only && only !== n) return; const list = []; try { await f(async (o) => { const x = await open(o); list.push(x); return x; }); } catch (e) { say(false, n + ' got to the end', String(e.message).slice(0, 300)); } for (const x of list) { say(!x.errs.length, n + ': no page errors', x.errs); await x.c.close(); } };
  const open = async (o = {}) => {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), errs = [], revoked = [], asks = [], y = { days: (d) => d, ...o.y };
    await c.route('**/vendor/firebase/firebase-auth.js', (q) => q.fulfill({ contentType: 'text/javascript', body: FIREBASE }));
    await c.route('**/vendor/firebase/firebase-app.js', (q) => q.fulfill({ contentType: 'text/javascript', body: 'export const initializeApp=()=>({});' }));
    await c.route('https://*.googleapis.com/**', async (q) => {
      const rq = q.request(), u = new URL(rq.url()), g = (k) => u.searchParams.get(k) || '', who = ((await rq.allHeaders()).authorization || '').slice(7);
      const send = (s, b) => q.fulfill({ status: s, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, contentType: 'application/json', body: JSON.stringify(b) }).catch(() => {});
      if (rq.method() === 'OPTIONS') return send(200, {});
      if (/revoke/.test(u.href)) { revoked.push(decodeURIComponent(rq.postData() || '').replace('token=', '')); return send(200, {}); }
      const B = who === 'tB', gone = { error: { code: 401, message: 'Request had invalid authentication credentials. Expected OAuth 2 access token, login cookie or other valid authentication credential.' } };
      if (y.gone && y.gone(u)) return send(401, gone);
      if (/\/channels/.test(u.pathname)) return send(200, y.none ? { items: [] } : { items: [{ id: B ? 'UCb' : 'UCa', snippet: { title: B ? 'Channel B' : 'Channel A' }, statistics: { viewCount: '40', subscriberCount: '0', videoCount: '2', hiddenSubscriberCount: !!y.hidden }, contentDetails: { relatedPlaylists: { uploads: B ? 'UUb' : 'UUa' } } }] });
      if (/playlistItems/.test(u.pathname)) return y.quota ? send(403, { error: { code: 403, message: 'The request cannot be completed because you have exceeded your quota.' } }) : send(200, { items: [1, 2].map((n) => ({ contentDetails: { videoId: (B ? 'b' : 'a') + n } })) });
      if (/\/videos/.test(u.pathname)) return send(200, { items: g('id').split(',').map((id, i) => ({ id, snippet: { title: 'Video ' + id, publishedAt: new Date(Date.now() - (i + 1) * 864e5).toISOString(), thumbnails: {} }, statistics: { viewCount: '7', ...(y.hidden ? {} : { likeCount: '4', commentCount: '0' }) } })) });
      const m = g('metrics'), d = g('dimensions'), days = Math.round((Date.parse(g('endDate')) - Date.parse(g('startDate'))) / 864e5) + 1, v = (g('filters').split('==')[1] || ''); asks.push({ m, d, days, v });
      if (y.slow) { const ms = y.slow({ d, days, v, m }); if (ms) await new Promise((k) => setTimeout(k, ms)); }
      if (d === 'month') return send(200, { rows: [['2026-01', 3, 2, 1]] });
      if (/estimatedRevenue/.test(m)) return send(200, { rows: [[days === 28 ? 12.5 : 0, 0, 0]] });
      if (d === 'elapsedVideoTimeRatio') return v === y.badVideo ? send(500, { error: { code: 500, message: 'backend' } }) : send(200, { rows: [[0.5, /1$/.test(v) ? 0.9 : 0.1 + days / 1e4, 1]] });
      if (d === 'insightTrafficSourceType') return send(200, { rows: [['SUBSCRIBER', 5], ['RELATED_VIDEO', 4], ['YT_CHANNEL', 3], ['END_SCREEN', 1]] });
      if (!d) return send(200, { rows: y.empty === days ? [] : [[days * 1000, 60, 30, 50, 1, 0]] });
      return send(200, { rows: [] });
    });
    const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await seed(p, { nc_lang: o.lang || 'en', ...(o.ls || {}) });
    await p.evaluate(([fb, tok, ss]) => { sessionStorage.setItem('__fb', JSON.stringify(fb)); if (tok) sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: tok, exp: Date.now() + 3e6 })); Object.keys(ss || {}).forEach((k) => sessionStorage.setItem(k, ss[k])); }, [{ after: 60, pop: 'ok', ...(o.fb || {}) }, o.tok || '', o.ss]);
    await p.addInitScript(() => { try { window.__fb = JSON.parse(sessionStorage.getItem('__fb') || '{"after":-1}'); } catch (e) { window.__fb = { after: -1 }; } });
    await p.goto('https://novaclip.org/analytics.html' + (o.q || '')); await p.waitForTimeout(o.wait || 1800);
    return { c, p, errs, revoked, asks, y };
  };
  const SAM = { uid: 'u1', displayName: 'Sam' }, t = (p, s) => p.locator(s).innerText(), seen = (p, s) => p.locator(s).first().isVisible();
  const ready = (p) => p.waitForFunction(() => document.getElementById('perfKpis').textContent && document.getElementById('dash').style.display === 'block', null, { timeout: 15000 });

  await part('signin', async (open) => {
    /* a returning visitor: Google remembers them, the pass is gone */
    for (const after of [60, 900]) { const { p } = await open({ fb: { user: SAM, after }, wait: after + 900 }); say(await seen(p, '#gbtn') && /Connect YouTube/.test(await t(p, '#gbtn')), 'Google session but no pass (' + after + ' ms): there is a button to connect', await t(p, '#connectrow')); if (after === 900) { if (await seen(p, '#gbtn')) { await p.click('#gbtn'); await ready(p); } say(await seen(p, '#dash') && !(await seen(p, '#connectrow')), 'and it connects'); } }
    { const { p } = await open({ tok: 'tA', fb: { user: SAM } }); await ready(p); say(!(await seen(p, '#gbtn')), 'control: with a pass there is no button'); }
    { const { p } = await open({ tok: 'tA', fb: { user: SAM }, y: { gone: (u) => /channels/.test(u.pathname) } }); say(await seen(p, '#gbtn') && !/OAuth 2/.test(await t(p, '#connectrow')), 'a pass that ran out: plain words, and the button stays', await t(p, '#connectrow')); }
    { const { p } = await open({ tok: 'tA', y: { none: true } }); say(/no YouTube channel/.test(await t(p, '#connectrow')) && !/expired/.test(await t(p, '#connectrow')), 'an account with no channel is told so', await t(p, '#connecthint')); }
    /* the parent's comment permission */
    for (const [name, o] of [['Google session kept', { fb: { user: SAM } }], ['connected in this tab', { fb: { user: SAM }, tok: 'tA' }], ['signed out, page reloads once', { fb: { user: null } }]]) { const { p } = await open({ ...o, q: '?allow=comments', wait: 3500 }); say(await seen(p, '#ytallow'), 'comment permission, ' + name + ': the button is there', await t(p, 'body').then((x) => x.slice(0, 0))); }
    { const { p } = await open({ fb: { user: SAM } }); say(!(await p.locator('#ytallow').count()), 'control: nobody asked, no such button'); }
    /* coming back from the full-page way to Google */
    { const { p } = await open({ fb: { user: SAM, pop: 'blocked' }, tok: 'tA' }); await ready(p); await p.evaluate(() => ncReconnect('comments')); await p.waitForTimeout(500); const way = await p.evaluate(() => sessionStorage.getItem('nc_yt_way')); say(await p.evaluate(() => window.__redirect === 1) && /comments/.test(way || ''), 'window blocked: what was asked for is kept for the way back', way); }
    { const { p } = await open({ fb: { user: SAM, back: 1, next: 'tW' }, ss: { nc_yt_way: JSON.stringify({ extra: 'comments', want: null, was: 'u1' }) } }); const k = await p.evaluate(() => sessionStorage.getItem('nc_yt_t')); say(/parent\.html/.test(p.url()) && /"wide":true/.test(k || ''), 'and on the way back the pass is known to be the wide one', [p.url(), k]); }
    { const { p } = await open({ fb: { after: 60, user: SAM, back: 1, next: 'tA' }, ss: { nc_yt_way: JSON.stringify({ extra: '', want: 'UCb', was: 'u1' }) }, ls: { nc_channels: JSON.stringify({ v: 1, list: [{ id: 'UCb', title: 'Channel B' }] }) } }); say(await p.evaluate(() => /Channel A/.test(document.getElementById('authmsg').textContent) && /not Channel B/.test(document.getElementById('authmsg').textContent)), 'and the wrong channel is still pointed out', await p.evaluate(() => document.getElementById('authmsg').textContent)); }
    /* words for the person, not for the programmer */
    { const { p } = await open({ fb: { pop: 'closed' } }); await p.click('#gbtn'); await p.waitForTimeout(300); const m = await t(p, '#authmsg'); say(/closed/.test(m) && !/console|novaclip-eaf8c|OAuth|scope/i.test(m), 'closing the window does not print instructions for the owner', m); }
  });

  await part('switch', async (open) => {
    { const { p, revoked } = await open({ tok: 'tA', fb: { user: SAM, pop: 'closed' } }); await ready(p); await p.evaluate(() => ncSwitchChannel('')); await p.waitForTimeout(700);
      say(await p.evaluate(() => /"tA"/.test(sessionStorage.getItem('nc_yt_t') || '')) && !revoked.length && await seen(p, '#dash'), 'closing the window while changing channel: still connected', [revoked, await p.evaluate(() => sessionStorage.getItem('nc_yt_t'))]); say(/still connected/.test(await t(p, '#authmsg')), 'and it says so', await t(p, '#authmsg'));
      await p.evaluate(() => ncReconnect('money')); await p.waitForTimeout(400); const a = await p.evaluate(() => window.__asks.pop()); say(a.s.includes('yt-analytics-monetary.readonly') && /consent/.test(a.p.prompt) && !revoked.length, 'asking for earnings shows the permission screen, and ends nothing before it', [a, revoked]); }
    for (const [uid, gone] of [['u2', true], ['u1', false]]) { const { p, revoked } = await open({ tok: 'tA', fb: { user: SAM, next: 'tB', uid } }); await ready(p); await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); say(/Video a1/.test(await t(p, '#nxoGrid')), 'control: channel A shows its own videos');
      if (gone) { await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(400); await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); }
      await p.evaluate(() => ncSwitchChannel('')); await p.waitForFunction(() => /Channel B/.test(document.getElementById('stName').textContent)); await p.waitForTimeout(900);
      say(/Video b1/.test(await t(p, '#nxoGrid')) && !/Video a/.test(await t(p, '#nxoGrid')), 'channel B: its videos, not A\'s', await t(p, '#nxoGrid')); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(300); say(/b1/.test(await p.locator('#nxPick').innerHTML()) && !/a1/.test(await p.locator('#nxPick').innerHTML()), 'and in the retention list too', await p.locator('#nxPick').innerHTML());
      say(revoked.includes('tA') === gone && !revoked.includes('tB'), gone ? 'another account: the old pass is ended at Google' : 'the same account: the old pass is not ended, that would end the new one', revoked); }
    { const { p, revoked } = await open({ tok: 'tA', fb: { user: SAM }, ls: { nc_yt: JSON.stringify({ channel: 'Channel A', channelId: 'UCa' }), nc_channels: JSON.stringify({ v: 1, list: [{ id: 'UCa', title: 'Channel A' }] }) } }); await ready(p); await p.click('.ncch-btn'); const has = await p.locator('.ncch-out').count(); say(has === 1 && await seen(p, '.ncch-out'), 'the channel menu can sign out while the dashboard shows');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/chan-menu.png' }); if (has) { await p.click('.ncch-out'); await p.waitForTimeout(1500); } say(revoked.includes('tA') && await p.evaluate(() => !localStorage.getItem('nc_yt') && !localStorage.getItem('nc_channels') && !sessionStorage.getItem('nc_yt_t')), 'and then the permission is ended and the channel forgotten', revoked); }
  });

  await part('numbers', async (open) => {
    { const { p } = await open({ tok: 'tA', y: { slow: ({ d, days }) => (days === 365 && !d ? 1200 : 0) } }); await ready(p); await p.click('.pfp[data-d="365"]'); await p.click('.pfp[data-d="28"]'); await p.waitForTimeout(2200);
      say(/28\.0K/.test(await t(p, '#perfKpis')) && /28 days/i.test(await t(p, '#perfRange')), 'Year and then 28 days, quickly: the 28-day total', [await t(p, '#perfRange'), await t(p, '#perfKpis')]);
      await p.click('.pfp[data-d="365"]'); await p.waitForTimeout(1900); say(/365\.0K/.test(await t(p, '#perfKpis')), 'control: Year alone shows the year', await t(p, '#perfKpis')); }
    { const { p } = await open({ tok: 'tA', y: { empty: 90 } }); await ready(p); await p.waitForTimeout(600); say(/12\.50/.test(await t(p, '#moneyBox')) && /after its share/.test(await t(p, '#moneyBox')), 'control: earnings for 28 days, and what the number is', await t(p, '#moneyBox')); await p.click('.pfp[data-d="90"]'); await p.waitForTimeout(700); say(!/12\.50/.test(await t(p, '#moneyBox')), 'a period with no views does not keep the last period\'s earnings', await t(p, '#moneyBox')); }
    { const curve = (p) => p.evaluate(() => { const c = Chart.getChart('nxRetainChart'); return c ? c.data.datasets[0].data[0] : null; });
      const { p, asks } = await open({ tok: 'tA', y: { badVideo: 'a2', slow: ({ v }) => (v === 'a1' ? 900 : 0) } }); await ready(p); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(100); await p.selectOption('#nxPick', 'a2'); await p.waitForTimeout(1500);
      say(await curve(p) === null && /would not return/.test(await t(p, '#nxRetainNote')), 'a video whose answer failed has no curve, not another video\'s', [await curve(p), await t(p, '#nxRetainNote')]); await p.selectOption('#nxPick', 'a1'); await p.waitForTimeout(1400); say(await curve(p) === 90, 'control: the picked video\'s own curve', await curve(p));
      await p.click('.nx-tab[data-v=overview]'); await p.click('.pfp[data-d="365"]'); await p.waitForTimeout(300); const n = asks.length; await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(1500); say(asks.some((a) => a.v === 'a1' && a.days === 365), 'another period: the curve is asked for again', [n, asks.filter((a) => a.v)]); }
    { const curve = (p) => p.evaluate(() => { const c = Chart.getChart('nxRetainChart'); return c ? c.data.datasets[0].data[0] : null; });
      const { p } = await open({ tok: 'tA', y: { slow: ({ v }) => (v === 'a1' ? 900 : 0) } }); await ready(p); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(100); await p.selectOption('#nxPick', 'a2'); await p.waitForTimeout(1500); say(await curve(p) < 20, 'first video slow, second picked: the second one\'s curve', await curve(p)); }
  });

  await part('other', async (open) => {
    { const { p } = await open({ tok: 'tA', y: { gone: (u) => /youtubeanalytics/.test(u.hostname) }, wait: 2500 }); const m = await t(p, '#perfNote'); say(/run out/.test(m) && !/OAuth/.test(m) && await seen(p, '#perfNote a'), 'the pass ran out under Performance: plain words and a way on', m); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(600); say(/run out/.test(await t(p, '#nxRetainNote')) && await seen(p, '#nxRetainNote a'), 'and under Retention', await t(p, '#nxRetainNote')); say(!/OAuth/.test(await t(p, '#yearNote')), 'and under the year', await t(p, '#yearNote')); }
    { const { p } = await open({ tok: 'tA', y: { quota: true }, wait: 2500 }); await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); say(/quota/.test(await t(p, '#nxoGrid')) && !/No public uploads/.test(await t(p, '#nxoGrid')), 'YouTube refused: it does not say there are no uploads', await t(p, '#nxoGrid')); }
    { const { p } = await open({ tok: 'tA', y: { hidden: true } }); await ready(p); say(await t(p, '#stSubs') !== '0', 'a hidden subscriber count is not 0', await t(p, '#stSubs')); await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); say(!/like|comment/.test(await t(p, '#nxoGrid')) && /7 views/.test(await t(p, '#nxoGrid')), 'hidden likes and switched-off comments are not 0', await t(p, '#nxoGrid')); }
    { const { p } = await open({ tok: 'tA' }); await ready(p); await p.waitForTimeout(700); const l = await p.evaluate(() => Chart.getChart('p_traffic').data.labels); say(l.length === 4 && l.every((x) => !/_|^[A-Z]+$/.test(x)), 'traffic sources have names', l); await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); say(/4 likes/.test(await t(p, '#nxoGrid')) && /0 comments/.test(await t(p, '#nxoGrid')), 'control: a real 0 is still shown', await t(p, '#nxoGrid')); }
  });

  await part('words', async (open) => {
    const EN = /\b(your|you|the|is|are|was|were|this|that|from|with|and|not|watching|views|likes|comments|ago|today|yesterday|last|days|videos|share|period|normal|reconnect)\b/i;
    const left = (p) => p.evaluate((re) => { const R = new RegExp(re, 'i'), out = []; const w = document.createTreeWalker(document.querySelector('.main'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const s = n.nodeValue.trim(); if (s && n.parentElement.offsetParent && !/SCRIPT|STYLE/.test(n.parentNode.nodeName) && R.test(s)) out.push(s); } return out; }, EN.source);
    const { p } = await open({ lang: 'id', tok: 'tA', wait: 3500 }); await ready(p); let all = await left(p); if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/an-id.png', fullPage: true });
    await p.click('.nx-tab[data-v=videos]'); await p.waitForTimeout(250); await p.waitForTimeout(400); all = all.concat(await left(p)); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(700); all = all.concat(await left(p)); say(!all.length, 'Indonesian: connected, nothing left in English', [...new Set(all)]);
    { const x = await open({ lang: 'id', fb: { pop: 'closed' }, wait: 2500 }); let l = await left(x.p); await x.p.click('#gbtn'); await x.p.waitForTimeout(500); l = l.concat(await left(x.p)); say(!l.length, 'Indonesian: not connected, nothing left in English', [...new Set(l)]); say(/untuk melihat channel/.test((await t(x.p, '#connectrow')).replace(/\s+/g, ' ')), 'and the permission sentence reads whole', await t(x.p, '#connectrow')); }
    say(/Subscriber/i.test(await t(p, '#studio')) && !/Pelanggan/i.test(await t(p, '#studio')), 'subscribers are not called customers', await t(p, '#studio'));
  });
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
