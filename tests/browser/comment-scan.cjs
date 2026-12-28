/* THE COMMENT SCANNER, from "not allowed yet" to a finished scan, in one tab. Google and YouTube are stand-ins here.
   Control: the first pass really lacks the permission, and YouTube refuses it, before the second one is let in.
   node tests/browser/comment-scan.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const FIREBASE = "export class GoogleAuthProvider{constructor(){this.s=[]}addScope(s){this.s.push(s)}setCustomParameters(){}static credentialFromResult(r){return r.c}}" +
  "export const getAuth=()=>({signOut:async()=>{}});export const signInWithRedirect=async()=>{};export const getRedirectResult=async()=>null;export const onAuthStateChanged=()=>{};export const signOut=async()=>{};" +
  "export const signInWithPopup=async(a,p)=>({user:{},c:{accessToken:p.s.some(x=>/force-ssl/.test(x))?'wide':'narrow'}});";
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), errs = [], back = [];
  await c.route('**/vendor/firebase/firebase-auth.js', (q) => q.fulfill({ contentType: 'text/javascript', body: FIREBASE }));
  await c.route('**/vendor/firebase/firebase-app.js', (q) => q.fulfill({ contentType: 'text/javascript', body: 'export const initializeApp=()=>({});' }));
  await c.route('https://*.googleapis.com/**', async (q) => {
    const rq = q.request(), u = rq.url(), h = await rq.allHeaders();
    const send = (status, b) => q.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, contentType: 'application/json', body: JSON.stringify(b) });
    if (rq.method() === 'OPTIONS') return send(200, {});
    if (/revoke/.test(u)) { back.push(u + ' ' + (rq.postData() || '')); return send(200, {}); }
    if (/\/channels/.test(u)) return send(200, { items: [{ id: 'UCme', snippet: { title: 'My Channel' }, statistics: {}, contentDetails: { relatedPlaylists: { uploads: 'UUme' } } }] });
    if (/commentThreads/.test(u)) return h.authorization !== 'Bearer wide' ? send(403, { error: { code: 403, errors: [{ reason: 'insufficientPermissions' }] } })
      : send(200, { items: /moderationStatus/.test(u) ? [] : [{ snippet: { videoId: 'v1', topLevelComment: { id: 'c1', snippet: { textDisplay: 'nice goal', authorDisplayName: 'Sam', videoId: 'v1' } } } }] });
    if (/playlistItems/.test(u)) return send(200, { items: [{ contentDetails: { videoId: 'v1' } }] });
    return send(200, { items: [], rows: [] });
  });
  const p = await c.newPage(); p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  await seed(p, { nc_lang: 'en' });
  await p.evaluate(() => sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'narrow', exp: Date.now() + 3e6 })));
  const scan = async () => { await p.waitForFunction(() => { const b = document.getElementById('scanBtn'); return b && b.onclick; }); await p.evaluate(() => { document.getElementById('scanBtn').onclick(); }); await p.waitForFunction(() => !/^$|Scanning/.test(document.getElementById('scanout').textContent)); return p.evaluate(() => ({ t: document.getElementById('scanout').textContent, link: (document.querySelector('#scanout a') || {}).textContent, n: document.querySelectorAll('#scanout a').length })); };
  await p.goto('https://novaclip.org/parent.html'); const one = await scan();
  say(!/<a |href=|insufficientPerm/.test(one.t), 'not allowed yet: plain words, no raw code', one.t);
  say(/Allow reading comments/.test(one.link || '') && one.n === 1, 'and one button to allow it', one);
  if (process.env.SHOTS) { await p.evaluate(() => { let e = document.getElementById('scanout'); for (; e && e !== document.body; e = e.parentElement) { e.style.display = 'block'; e.hidden = false; } document.getElementById('scanout').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(1500); await p.screenshot({ path: process.env.SHOTS + '/scan.png' }); }
  await p.goto('https://novaclip.org/analytics.html?allow=comments'); await p.waitForTimeout(2500);
  const seen = await p.locator('#ytallow').isVisible(), at = seen ? await p.evaluate(() => { const b = document.getElementById('ytallow').getBoundingClientRect(); return b.top > 60 && b.bottom < innerHeight; }) : false; say(at, 'and it is on the screen without scrolling'); say(seen, 'the button is there for somebody who is already connected');
  if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/allow.png' });
  if (seen) await p.click('#ytallow'); else await p.evaluate(() => document.getElementById('ytallow').click());
  const home = await p.waitForURL(/parent\.html/, { timeout: 8000 }).then(() => true, () => false);
  say(home, 'once allowed, it goes back to the Family Dashboard by itself', p.url());
  if (!home) await p.goto('https://novaclip.org/parent.html');
  const two = await scan(); say(/Scanned 1 comment\b/.test(two.t), 'and the scan reads the comment', two.t);
  await p.waitForTimeout(500); say(back.some((x) => /wide/.test(x)) && await p.evaluate(() => !sessionStorage.getItem('nc_yt_t')), 'then the permission is given back to Google', back);
  say(!errs.length, 'no page errors', errs);
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e); process.exit(1); });
