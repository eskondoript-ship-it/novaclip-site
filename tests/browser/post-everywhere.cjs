/* POST EVERYWHERE (trends.html#/post): studio-post.js draws it, studio-yt.js sends to YouTube.
   Google is a stand-in on this machine: the sign-in file is swapped for one that hands back a pretend pass, and
   the upload address is answered here. Nothing reaches the real YouTube.
   Controls: "Not yet" leaves a place unmarked while "Yes" marks it; eight hashtags are typed so a cap of five is
   seen to cut; the same post is sent with and without YouTube connected; the pretend YouTube counts the videos it
   made, so a second copy would be seen.
   node tests/browser/post-everywhere.cjs [part]   parts: phone-en phone-id laptop youtube trouble onlyme late cancel tabs small rules */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const { execFileSync } = require('child_process'), os = require('os'), path = require('path'), fs = require('fs');
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more == null ? '' : typeof more === 'string' ? more : JSON.stringify(more)); };
const SHOTS = process.env.SHOTS || os.tmpdir(), ONLY = process.argv[2];
const VIDEO = path.join(os.tmpdir(), 'nc-post-' + process.pid + '.mp4'), name = path.basename(VIDEO);
const TITLE = 'My <first> speedrun', TAGS = 'gaming, minecraft, speedrun, tips, funny, fyp, shorts, viral';
const DESC = 'I finished the whole tutorial in under a minute. ' + 'Here is every trick I used, one by one, so you can do it too. '.repeat(60);
const FIREBASE = "export class GoogleAuthProvider{constructor(){this.s=[]}addScope(s){this.s.push(s)}setCustomParameters(){}static credentialFromResult(r){return r.c}}" +
  "export const inMemoryPersistence={},browserPopupRedirectResolver={};export const initializeAuth=()=>({});" +
  "export const signInWithPopup=async(a,p)=>{window.__scopes=p.s;if(window.__refuse)throw{code:window.__refuse};return{c:{accessToken:'pretend-pass'}}};";
(async () => {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=90x160:rate=10:duration=2', '-pix_fmt', 'yuv420p', VIDEO]);
  const size = fs.statSync(VIDEO).size, r = await rig();
  const open = async (o, lang, phone, rules) => {
    const c = await r.newCtx({ acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...o }), errs = [], downloads = [];
    /* the pretend YouTube */
    const yt = { made: [], opens: [], puts: [], plan: [], got: 0 };
    await c.route('**/vendor/firebase/firebase-auth.js', (q) => q.fulfill({ contentType: 'text/javascript', body: FIREBASE }));
    await c.route('**/vendor/firebase/firebase-app.js', (q) => q.fulfill({ contentType: 'text/javascript', body: 'export const initializeApp=()=>({});' }));
    await c.route('https://oauth2.googleapis.com/**', (q) => { yt.revoked = true; return q.fulfill({ status: 200, body: '' }); });
    await c.route('https://www.googleapis.com/**', async (q) => {
      const rq = q.request(), u = rq.url(), h = await rq.allHeaders();
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type, content-range, x-upload-content-length, x-upload-content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-expose-headers': 'Location, Range' };
      const send = (status, body, more) => q.fulfill({ status, headers: { ...cors, ...more }, contentType: 'application/json', body: JSON.stringify(body || {}) });
      if (rq.method() === 'OPTIONS') return send(200);
      if (h.authorization !== 'Bearer pretend-pass') return send(401, { error: { message: 'no pass' } });
      if (u.includes('/channels')) return send(200, { items: [{ id: 'UCme', snippet: { title: 'My Channel' } }] });
      const step = yt.plan.shift();
      if (rq.method() === 'POST') {
        if (step && step.status) return send(step.status, step.body);
        yt.opens.push(JSON.parse(rq.postData())); yt.got = 0;
        return send(200, {}, { Location: 'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=u' + yt.opens.length });
      }
      if (yt.dead) return q.abort();
      const range = h['content-range'] || '', n = (rq.postDataBuffer() || Buffer.alloc(0)).length; yt.puts.push(range + '|' + n);
      const done = () => { const st = { ...yt.opens[yt.opens.length - 1].status }; if (yt.force) Object.assign(st, yt.force); if (!yt.made.length || yt.finished !== yt.opens.length) { yt.made.push(st); yt.finished = yt.opens.length; } return { id: 'vid-0000' + yt.made.length, status: st }; };
      if (range.startsWith('bytes */')) return yt.finished === yt.opens.length ? send(200, done()) : yt.got ? send(308, null, { Range: 'bytes=0-' + (yt.got - 1) }) : send(308);
      if (step === 'half') { yt.got = 1000; return q.abort(); }
      if (step === 'lostanswer' || step === 'lost for good') { done(); if (step !== 'lostanswer') yt.dead = true; return q.abort(); }
      if (step && step.status) return send(step.status, step.body);
      if (step && step.slow) await new Promise((k) => setTimeout(k, step.slow));
      if (step === 'slow') await new Promise((k) => setTimeout(k, 1500));
      return send(201, done());
    });
    const p = await c.newPage();
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('download', async (d) => downloads.push([d.suggestedFilename(), await d.path()]));
    await c.addInitScript((phone) => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {}
      window.__shares = []; window.__opens = []; window.__sent = [];
      /* the browser tool cannot see a file inside a request, so what is handed over is measured here */
      const send = XMLHttpRequest.prototype.send; XMLHttpRequest.prototype.send = function (b) { if (b instanceof Blob) window.__sent.push(b.size); return send.call(this, b); }; window.open = (u, t) => { const w = window.__block ? null : { opener: window }; window.__opens.push([String(u), t, w]); return w; };
      const def = (k, v) => Object.defineProperty(navigator, k, { configurable: true, value: v });
      if (phone) { def('canShare', (d) => !!(d && d.files && d.files.length)); def('share', (d) => { window.__shares.push({ files: (d.files || []).map((f) => f.name + ':' + f.size), text: d.text }); return Promise.resolve(); }); }
      else { def('canShare', undefined); def('share', undefined); } }, phone);
    await seed(p, { nc_lang: lang, ...(rules ? { nc_rules: rules } : {}) }); await p.goto('https://novaclip.org/trends.html#/post');
    await p.waitForSelector('#peTitle', { timeout: 60000 }); await p.waitForTimeout(700);
    await p.evaluate(() => { window.NC_YT._wait = 20; });
    return { c, p, errs, downloads, yt };
  };
  const pick = (p, id, on) => p.evaluate(([id, on]) => { const i = document.querySelector('.pe-pick[data-site=' + id + ']'); if (i.checked !== on) i.click(); }, [id, on]);
  const fillIn = async (p) => { await p.setInputFiles('#peFile', VIDEO); await p.fill('#peTitle', TITLE); await p.fill('#peDesc', DESC); await p.fill('#peTags', TAGS); };
  const mode = (p, v) => p.click('input[name=peMode][value=' + v + ']');
  const states = (p) => p.evaluate(() => [...document.querySelectorAll('.pe-post')].map((c) => [...c.querySelectorAll('li')].map((l) => l.dataset.site + ':' + l.dataset.s).join(' ')));
  const until = (p, id, s) => p.waitForSelector('.pe-post li[data-site=' + id + '][data-s=' + s + ']', { timeout: 15000 }).then(() => true, () => false);
  const at = (p, ms) => p.evaluate((ms) => { const d = new Date(Date.now() + ms), z = (n) => (n < 10 ? '0' : '') + n; const i = document.querySelector('#peAt'); i.value = d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()); i.dispatchEvent(new Event('change')); return new Date(i.value).getTime(); }, ms);
  const text = (p, s) => p.evaluate((s) => (document.querySelector(s) || {}).textContent || '', s);
  const fits = async (p, tag) => { const f = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    small: [...document.querySelectorAll('#ncPost input[type=text],#ncPost textarea,#ncPost select,#ncPost input[type=datetime-local],#ncPost input[type=time]')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).length,
    low: [...document.querySelectorAll('#ncPost button,#ncPost .pe-btn,#ncPost .pe-face')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent),
    wide: [...document.querySelectorAll('#ncPost *')].filter((e) => e.getClientRects().length && !e.closest('.pe-tabs') && (e.getBoundingClientRect().right > innerWidth + 0.5 || e.getBoundingClientRect().left < -0.5)).map((e) => e.className || e.tagName) }));
    say(f.over <= 0 && !f.wide.length && !f.small && !f.low.length, tag + 'fits the screen, 16px boxes, 44px buttons', f); };
  const part = async (n, f) => { if (ONLY && ONLY !== n) return; let o; try { o = await f(); } catch (e) { say(false, n + ' got to the end', String(e && e.message || e).slice(0, 400)); } if (o) { say(!o.errs.length, n + ': no page errors', o.errs.join(' | ')); await o.c.close(); } };

  for (const lang of ['en', 'id']) await part('phone-' + lang, async () => {
    const o = await open({ viewport: { width: 360, height: 740 } }, lang, true), { c, p } = o, tag = 'phone ' + lang + ': ';
    const quiet = c.log.length;
    say(await p.evaluate(() => [...document.querySelectorAll('.pe-pick')].map((i) => i.dataset.site + (i.checked ? '*' : '')).join()) === 'yt*,tt*,ig*,fb,x', tag + 'YouTube, TikTok and Instagram start picked');
    say(/TikTok/.test(await text(p, '#peChans details')) && /YouTube/.test(await text(p, '#peChans details')), tag + 'it says why only YouTube posts by itself');
    await fits(p, tag + 'the composer '); await p.screenshot({ path: SHOTS + '/post-' + lang + '-1.png', fullPage: true });
    await mode(p, 'now'); await p.click('#peGo'); say(await p.locator('.pe-post').count() === 0 && (await text(p, '#peSayW')).length > 5, tag + 'with no video it asks for one');
    await fillIn(p); await pick(p, 'fb', true); await pick(p, 'x', true);
    const sites = await p.evaluate(() => window.NC_XPOST.sites.map((s) => ({ id: s.id, cap: s.cap, tags: s.tags }))), caps = {};
    for (const s of sites) { await p.click('[data-cap=' + s.id + ']'); caps[s.id] = await p.inputValue('#peCap'); }
    say(sites.every((s) => caps[s.id].length > 20 && caps[s.id].length <= s.cap), tag + 'every caption is inside its limit', sites.map((s) => caps[s.id].length + '/' + s.cap));
    say(sites.every((s) => (caps[s.id].match(/#\w+/g) || []).length === Math.min(8, s.tags)), tag + 'eight hashtags typed: five for TikTok and Instagram, two for X');
    await p.click('[data-cap=tt]'); await p.fill('#peCap', 'My own TikTok words #speedrun');
    await p.fill('#peTags', TAGS + ', extra'); say(await p.inputValue('#peCap') === 'My own TikTok words #speedrun', tag + 'a caption changed by hand is not written over');
    await p.click('[data-cap=ig]'); say((await p.inputValue('#peCap')).startsWith('I finished the whole tutorial'), tag + 'and the others still follow the description');
    await pick(p, 'fb', false); await pick(p, 'x', false);
    await p.reload(); await p.waitForSelector('#peTitle'); await p.waitForTimeout(500);
    say(await p.inputValue('#peTitle') === TITLE, tag + 'a half-written post survives a reload'); await p.setInputFiles('#peFile', VIDEO);
    await mode(p, 'now'); await p.click('#peGo'); await p.waitForSelector('.pe-post');
    say((await states(p)).join() === 'yt:wait tt:wait ig:wait' && await p.evaluate(() => window.__shares.length) === 0, tag + 'YouTube not connected: all three wait for a press', await states(p));
    say(await p.locator('.pe-post h3').textContent() === TITLE, tag + 'a title with < in it is shown as typed');
    await p.click('.pe-send'); await p.waitForSelector('.pe-yes'); say((await states(p)).join().includes('yt:wait'), tag + 'handed over is not yet called posted');
    await fits(p, tag + 'the queue '); await p.screenshot({ path: SHOTS + '/post-' + lang + '-2.png', fullPage: true });
    await p.click('.pe-yes'); await p.waitForTimeout(200); await p.click('.pe-send'); await p.waitForSelector('.pe-no'); await p.click('.pe-no'); await p.waitForTimeout(200);
    say((await states(p)).join() === 'yt:done tt:wait ig:wait', tag + '"Yes" marks YouTube, "Not yet" leaves TikTok', await states(p));
    await p.reload(); await p.waitForSelector('.pe-post'); await p.waitForTimeout(300);
    say((await states(p)).join() === 'yt:done tt:wait ig:wait', tag + 'the queue and its video are still there after a reload', await states(p));
    await p.click('.pe-send'); await p.waitForSelector('.pe-yes'); const sh = await p.evaluate(() => window.__shares);
    say(sh.length === 1 && sh[0].files.join() === name + ':' + size && sh[0].text === 'My own TikTok words #speedrun', tag + 'the kept video goes to TikTok with TikTok\'s own caption', sh);
    say(await p.evaluate(() => navigator.clipboard.readText()) === 'My own TikTok words #speedrun', tag + 'and it is copied too');
    await p.click('.pe-yes'); await p.waitForTimeout(200); await p.click('.pe-send'); await p.waitForSelector('.pe-yes'); await p.click('.pe-yes'); await p.waitForTimeout(300);
    say(await p.locator('.pe-post').count() === 0, tag + 'done everywhere: it leaves the queue'); await p.click('[data-v=done]');
    say((await states(p)).join() === 'yt:done tt:done ig:done' && await p.evaluate(() => window.NC_POST._posts()[0].file === null), tag + 'it is under Posted, and the video is let go of', await states(p));
    say(Object.keys(await p.evaluate(() => JSON.parse(localStorage.getItem('nc_xpost'))[Object.keys(JSON.parse(localStorage.getItem('nc_xpost')))[0]])).sort().join() === 'ig,tt,yt', tag + 'publish.html sees the same record');
    for (const v of ['cal', 'times']) { await p.click('[data-v=' + v + ']'); await fits(p, tag + v + ' '); await p.screenshot({ path: SHOTS + '/post-' + lang + '-' + v + '.png', fullPage: true }); }
    say(c.log.slice(quiet).every((x) => !/PUT|POST/.test(x.m)) , tag + 'nothing was sent anywhere by the page', c.log.slice(quiet).map((x) => x.m + x.u));
    return o;
  });

  await part('laptop', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { p, downloads } = o, tag = 'laptop: ';
    await fillIn(p); await mode(p, 'now'); await p.click('#peGo'); await p.click('.pe-send'); await p.waitForSelector('.pe-no');
    const op = await p.evaluate(() => window.__opens);
    say(op.length === 1 && /youtube\.com\/upload/.test(op[0][0]) && !op[0][2].opener, tag + 'the press opens the upload page', op);
    say((await p.evaluate(() => navigator.clipboard.readText())).startsWith(TITLE + '\n\nI finished'), tag + 'copies title and description');
    await p.click('.pe-no'); await p.click('.pe-send'); await p.waitForTimeout(700); say(downloads.map((d) => d[0]).join() === name, tag + 'the video is saved once, not once for each app', downloads);
    await p.screenshot({ path: SHOTS + '/post-laptop.png', fullPage: true }); return o;
  });

  await part('youtube', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { p, yt, downloads } = o, tag = 'youtube: ';
    await p.evaluate(() => { window.__refuse = 'auth/popup-closed-by-user'; }); await p.click('#peConnect'); await p.waitForTimeout(300);
    say(/closed/.test(await text(p, '#peSayC')), tag + 'a closed Google window is explained'); await p.evaluate(() => { window.__refuse = ''; });
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on');
    say(/My Channel/.test(await text(p, '.pe-chan.is-on')), tag + 'the channel is named');
    say((await p.evaluate(() => window.__scopes)).map((s) => s.split('/').pop()).join() === 'youtube.upload,youtube.readonly', tag + 'it asks to upload and to see the channel, nothing more');
    say(await p.evaluate(() => !Object.keys(localStorage).some((k) => localStorage.getItem(k).includes('pretend-pass'))), tag + 'the pass is not in long-lived storage');
    await fillIn(p); await p.click('#peGo'); say(/children/.test(await text(p, '#peSayW')) && !yt.opens.length, tag + 'the made-for-children question has to be answered');
    await p.click('input[name=peKids][value=n]'); await p.click('#peAi'); await mode(p, 'pick'); const when = await at(p, 3 * 3600e3);
    yt.plan = [null, 'slow']; await p.screenshot({ path: SHOTS + '/post-yt-composer.png', fullPage: true }); await p.click('#peGo'); say(await until(p, 'yt', 'up'), tag + 'it shows that it is sending'); await p.screenshot({ path: SHOTS + '/post-yt-sending.png' });
    say(await until(p, 'yt', 'sched'), tag + 'then set on YouTube', await states(p));
    const b = yt.opens[0]; say(b.status.privacyStatus === 'private' && new Date(b.status.publishAt).getTime() === when && b.status.selfDeclaredMadeForKids === false && b.status.containsSyntheticMedia === true, tag + 'sent private with the exact time, the children answer and the AI answer', b.status);
    say(b.snippet.title === 'My first speedrun' && !/[<>]/.test(b.snippet.description) && b.snippet.description.startsWith('I finished') && b.snippet.tags.length === 8, tag + 'the words are ones YouTube takes', b.snippet.title);
    const sent = await p.evaluate(() => window.__sent); say(sent.join() === String(size), tag + 'the whole video went up, once', sent);
    say((await states(p)).join() === 'yt:sched tt:wait ig:wait', tag + 'TikTok and Instagram wait for the same time', await states(p));
    say(await p.locator('.pe-post button', { hasText: 'Change' }).count() === 0, tag + 'it cannot be changed here once YouTube has it');
    await p.click('text=Remind me'); await p.waitForTimeout(500); const ics = fs.readFileSync(downloads[0][1], 'utf8');
    say(downloads[0][0].endsWith('.ics') && ics.includes('DTSTART:' + new Date(when).toISOString().replace(/[-:]|\.\d+/g, '')) && ics.includes('BEGIN:VALARM') && ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), tag + 'the reminder is a calendar file with the right time and an alarm');
    /* now, and the channel makes it private */
    yt.force = { privacyStatus: 'private' }; await p.click('#peNew'); await fillIn(p); await pick(p, 'tt', false); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'now'); await p.click('#peGo');
    await p.waitForFunction(() => window.NC_POST._posts().some((x) => x.st.yt.s === 'priv'), null, { timeout: 9000 }).catch(() => {}); await p.click('[data-v=done]');
    say((await states(p)).join() === 'yt:priv', tag + 'if YouTube made it private, it says so instead of "posted"', await states(p));
    say(yt.opens[1].status.privacyStatus === 'public' && !yt.opens[1].status.publishAt, tag + 'post now asks for public, with no time');
    await p.click('[data-v=cal]'); await p.screenshot({ path: SHOTS + '/post-yt-cal.png', fullPage: true }); say(await p.evaluate(() => [...document.querySelectorAll('.pe-cal i')].reduce((n, i) => n + +i.textContent, 0)) >= 1, tag + 'the calendar counts the posts');
    await p.click('#peConnect'); await p.waitForTimeout(400); say(yt.revoked && await p.locator('.pe-chan.is-on').count() === 0, tag + 'disconnect ends the permission at Google'); return o;
  });

  await part('trouble', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { p, yt } = o, tag = 'trouble: ';
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on');
    const one = async (plan) => { yt.plan = plan; yt.opens = []; yt.puts = []; yt.made = []; yt.finished = 0; yt.got = 0; if (!await p.locator('#peTitle').count()) await p.click('#peNew'); await fillIn(p); await pick(p, 'tt', false); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'pick'); await at(p, 5 * 3600e3); await p.click('#peGo'); };
    const wipe = async () => { await p.click('.pe-post .ghost'); await p.click('text=Yes, remove'); await p.waitForTimeout(200); };
    await one([null, 'half']); say(await until(p, 'yt', 'sched') && yt.made.length === 1 && yt.puts.map((x) => x.split('|')[0]).join() === ',bytes */' + size + ',bytes 1000-' + (size - 1) + '/' + size && (await p.evaluate(() => window.__sent)).join() === size + ',' + (size - 1000), tag + 'the line drops half way: it asks how much arrived and sends only the rest', yt.puts); await wipe();
    await one([null, 'lostanswer']); say(await until(p, 'yt', 'sched') && yt.made.length === 1 && yt.opens.length === 1, tag + 'all of it arrived but the answer was lost: not sent twice', [yt.made.length, yt.opens.length]); await wipe();
    await one([{ status: 403, body: { error: { message: 'x', errors: [{ reason: 'quotaExceeded' }] } } }]); say(await until(p, 'yt', 'fail') && /for today/.test(await text(p, '.pe-post .say')) && !yt.made.length, tag + 'the daily limit is explained', await text(p, '.pe-post .say'));
    await p.click('button:text-is("Try again")'); say(await until(p, 'yt', 'sched') && yt.made.length === 1, tag + 'and Try again sends it'); await wipe();
    /* closed in the middle: the next page carries on with the same upload */
    await one([null, 'slow']); await until(p, 'yt', 'up'); await p.waitForTimeout(500); p.on('dialog', (d) => d.accept()); await p.reload(); say(await until(p, 'yt', 'fail') && /closed before/.test(await text(p, '.pe-post .say')), tag + 'closed while sending: it does not say sent', await states(p));
    await p.waitForTimeout(1500); await p.click('button:text-is("Try again")'); say(await until(p, 'yt', 'sched') && yt.made.length === 1 && yt.opens.length === 1, tag + 'and carrying on makes one video, not two', [yt.made.length, yt.opens.length]); await wipe();
    /* the pass runs out */
    await p.click('#peNew').catch(() => {}); await fillIn(p); await pick(p, 'tt', false); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await p.evaluate(() => { const k = JSON.parse(sessionStorage.nc_yt_up); k.t = 'old'; sessionStorage.nc_yt_up = JSON.stringify(k); }); await p.click('#peGo');
    say(await until(p, 'yt', 'fail') && /ran out/.test(await text(p, '.pe-post .say')), tag + 'a pass Google no longer takes asks to connect again', await text(p, '.pe-post .say')); return o;
  });

  await part('onlyme', async () => {
    const o = await open({ viewport: { width: 360, height: 740 } }, 'id', false), { p, yt } = o, tag = 'only me: ';
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on');
    await fillIn(p); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'now'); await p.selectOption('#peVis', 'private');
    for (const [m, i] of [['pick', 0], ['queue', 1]]) {
      if (i) { await p.click('#peNew'); await fillIn(p); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'now'); await p.selectOption('#peVis', 'unlisted'); }
      await mode(p, m); if (m === 'pick') await at(p, 4 * 3600e3);
      say(await p.evaluate(() => (document.querySelector('#peVis') || {}).value) === (i ? 'unlisted' : 'private'), tag + m + ': the choice is still on the screen');
      say(/Hanya/.test(await text(p, '#peVisP')), tag + m + ': and it says what that means', await text(p, '#peVisP'));
      if (!i) { await fits(p, tag); await p.screenshot({ path: SHOTS + '/post-onlyme.png', fullPage: true }); }
      await p.click('#peGo'); await p.waitForFunction((n) => window.NC_POST._posts().filter((x) => /live|sched|priv|noat/.test((x.st.yt || {}).s)).length > n, i, { timeout: 9000 }).catch(() => {});
      const st = (yt.opens[i] || {}).status || {}; say(st.privacyStatus === (i ? 'unlisted' : 'private') && !('publishAt' in st), tag + m + ': no publish time is sent, so it never turns public', st);
      say((await states(p)).some((x) => x === 'yt:live tt:wait'), tag + m + ': YouTube is done and TikTok still waits', await states(p));
    }
    /* control: "Everyone" is still scheduled */
    await p.click('#peNew'); await fillIn(p); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'pick'); const when = await at(p, 6 * 3600e3); await p.click('#peGo'); await until(p, 'yt', 'sched');
    say(new Date(yt.opens[2].status.publishAt).getTime() === when, tag + 'control: "Everyone" with a time still gets the time', yt.opens[2]); return o;
  });

  await part('late', async () => {
    const o = await open({ viewport: { width: 360, height: 740 } }, 'en', true), { p, yt } = o, tag = 'connected later: ';
    const add = async (t) => { if (!await p.locator('#peTitle').count()) await p.click('#peNew'); await fillIn(p); await p.fill('#peTitle', t); await pick(p, 'ig', false); await mode(p, 'pick'); await at(p, 5 * 3600e3); };
    const card = (t) => p.locator('.pe-post', { hasText: t });
    const st = (t) => p.evaluate((t) => (window.NC_POST._posts().filter((x) => x.title === t)[0] || { st: { yt: {} } }).st.yt.s, t);
    await add('Never asked'); await p.click('#peGo'); await p.waitForSelector('.pe-post');
    /* this one has its answers: it was written while connected, and the pass had run out by the time it was queued */
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on'); await add('Answered'); await p.click('input[name=peKids][value=n]');
    await p.evaluate(() => { const k = JSON.parse(sessionStorage.nc_yt_up); k.exp = 0; sessionStorage.nc_yt_up = JSON.stringify(k); }); await p.click('#peGo'); await p.waitForTimeout(500);
    say(await st('Answered') === 'wait' && !yt.opens.length, tag + 'nothing is sent while it is not connected', await st('Answered'));
    await p.reload(); await p.waitForSelector('.pe-post'); await p.evaluate(() => { window.NC_YT._wait = 20; });
    await p.click('#peConnect'); await p.waitForFunction(() => window.NC_POST._posts().some((x) => x.st.yt.s === 'sched'), null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(400);
    say(await st('Answered') === 'sched' && yt.made.length === 1, tag + 'the waiting post that has its answers goes by itself', [await st('Answered'), yt.made.length]);
    say(await st('Never asked') === 'wait' && /children/.test(await card('Never asked').textContent()), tag + 'the other one asks its question on the card', await card('Never asked').textContent());
    await fits(p, tag); await p.screenshot({ path: SHOTS + '/post-late.png', fullPage: true });
    await card('Never asked').locator('.pe-asky button').first().click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(1200);
    say(await st('Never asked') === 'sched' && yt.made.length === 2 && yt.opens[1].status.selfDeclaredMadeForKids === false && !!yt.opens[1].status.publishAt, tag + 'one press on the answer sends it, with its time', [await st('Never asked'), yt.opens[1]]);
    /* control: one that is to be posted by hand is left alone */
    yt.plan = [{ status: 403, body: { error: { message: 'x', errors: [{ reason: 'quotaExceeded' }] } } }]; await add('By hand'); await p.click('input[name=peKids][value=n]'); await p.click('#peGo'); await until(p, 'yt', 'fail'); await card('By hand').locator('button', { hasText: 'by hand' }).click(); await p.waitForTimeout(300);
    await p.click('#peConnect'); await p.waitForTimeout(300); await p.click('#peConnect'); await p.waitForTimeout(1500); say(await st('By hand') === 'wait' && yt.made.length === 2, tag + 'control: "Post it by hand" is not sent behind their back', [await st('By hand'), yt.made.length]); return o;
  });

  await part('small', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { p, yt, downloads } = o, tag = 'small: ';
    const add = async (t, f) => { if (!await p.locator('#peTitle').count()) await p.click('#peNew'); await fillIn(p); if (t) await p.fill('#peTitle', t); await pick(p, 'ig', false); await pick(p, 'tt', false); if (await p.locator('input[name=peKids]').count()) await p.click('input[name=peKids][value=n]'); await mode(p, 'pick'); await at(p, 5 * 3600e3); if (f) await f(); await p.click('#peGo'); };
    const st = () => p.evaluate(() => { const l = window.NC_POST._posts(), s = l[l.length - 1].st.yt; return s.s + (s.why ? ' ' + s.why : ''); });
    const wipe = async () => { await p.click('.pe-post .ghost'); await p.click('text=Yes, remove'); await p.waitForTimeout(200); };
    /* a blocked tab */
    await add('', () => mode(p, 'now')); await p.waitForSelector('.pe-send'); await p.evaluate(() => { window.__block = 1; }); await p.click('.pe-send'); await p.waitForTimeout(500);
    say(/blocked/.test(await text(p, '.pe-step .say')), tag + 'a blocked tab is called blocked', await text(p, '.pe-step .say'));
    await p.evaluate(() => { window.__block = 0; }); await p.click('.pe-send'); await p.waitForTimeout(500); say(/new tab/.test(await text(p, '.pe-step .say')) && !/blocked/.test(await text(p, '.pe-step .say')), tag + 'control: an open one is not', await text(p, '.pe-step .say')); await wipe();
    /* the reminder file */
    await add('\u{1F600}'.repeat(40) + ' judul, dengan; koma', () => pick(p, 'tt', true)); await p.waitForSelector('.pe-post'); await p.click('text=Remind me'); await p.waitForTimeout(500);
    const d = downloads.filter((x) => x[0].endsWith('.ics'))[0], ics = d ? fs.readFileSync(d[1], 'utf8') : '';
    say(ics && ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), tag + 'no line of the calendar file is over 75 bytes', ics.split('\r\n').map((l) => Buffer.byteLength(l)).join());
    say(ics.replace(/\r\n /g, '').includes('\u{1F600}'.repeat(40) + ' judul\\, dengan\\; koma\r\n'), tag + 'and unfolded it has the whole title'); await wipe();
    /* an account with no channel, and a pass that ran out */
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on');
    yt.plan = [{ status: 401, body: { error: { message: 'Unauthorized', errors: [{ reason: 'youtubeSignupRequired' }] } } }]; await add(); await until(p, 'yt', 'fail'); say(/no YouTube channel/.test(await text(p, '.pe-post .say')), tag + 'a 401 for an account with no channel says so', await text(p, '.pe-post .say')); await wipe();
    /* a title YouTube would get empty */
    if (!await p.locator('.pe-chan.is-on').count()) { await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on'); }
    await add('<<<>>>'); await p.waitForTimeout(500); say(!yt.opens.length && /</.test(await text(p, '#peSayW')), tag + 'a title of only < and > is stopped before it is sent', [yt.opens.length, await text(p, '#peSayW')]);
    /* long words in letters of three bytes: the hashtags have to arrive */
    await add('', async () => { await p.fill('#peDesc', '\u3042'.repeat(4000)); }); await until(p, 'yt', 'sched'); const de = ((yt.opens[0] || {}).snippet || {}).description || '';
    say(/#viral$/.test(de) && Buffer.byteLength(de) <= 5000 && Buffer.byteLength(de) > 4500, tag + 'a long description is shortened, the hashtags stay', de.slice(-60)); await wipe();
    await add('', async () => { await p.click('[data-cap=yt]'); await p.fill('#peCap', '\u3042'.repeat(1700) + ' #mine'); }); await p.waitForTimeout(700); say(yt.opens.length === 1 && /too long/.test(await text(p, '#peSayW')), tag + 'words of their own that are too long for YouTube are not cut in silence', await text(p, '#peSayW'));
    await p.click('#peAuto'); await p.click('#peCancel');
    /* the answer is lost, then the post is changed, or posted by hand */
    for (const how of ['Change', 'Post it by hand']) {
      yt.opens = []; yt.made = []; yt.finished = 0; yt.plan = [null, 'lost for good'];      /* and every question about it goes unanswered, until it gives up */
      await add('Once only'); await until(p, 'yt', 'fail'); yt.dead = false; yt.plan = [];
      say(await st() === 'fail net' && yt.made.length === 1, tag + how + ': it is at YouTube, but the answer never came', [await st(), yt.made.length]);
      await p.click('button:text-is("' + how + '")'); if (how === 'Change') { await p.fill('#peTitle', 'Once only, new title'); await p.click('#peGo'); }
      await p.waitForFunction(() => /sched|live/.test(window.NC_POST._posts()[0].st.yt.s), null, { timeout: 6000 }).catch(() => {});
      say(yt.made.length === 1 && /sched/.test(await st()), tag + how + ': it is found at YouTube, not sent again', [yt.made.length, await st()]);
      say(/before/.test(await text(p, '.pe-post')) === (how === 'Change'), tag + how + ': and it says whose words it has', await text(p, '.pe-post')); await wipe();
    }
    return o;
  });

  await part('cancel', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { p } = o, tag = 'cancel: ';
    const posts = () => p.evaluate(() => window.NC_POST._posts().map((x) => ({ title: x.title, caps: Object.values(x.caps).map((c) => c.length).join() })));
    await fillIn(p); await pick(p, 'yt', false); await mode(p, 'pick'); await at(p, 5 * 3600e3); await p.click('#peGo'); await p.waitForSelector('.pe-post'); const was = JSON.stringify(await posts());
    /* save and cancel in the same breath, with the picture of the video still being made */
    const both = () => p.evaluate(() => { document.querySelector('#peGo').click(); document.querySelector('#peCancel').click(); });
    await p.click('button:text-is("Change")'); await p.setInputFiles('#peFile', VIDEO); await p.fill('#peTitle', 'Another title'); await both(); await p.waitForTimeout(2500);
    say(JSON.stringify(await posts()) === was, tag + 'Save and then Cancel at once: the post is as it was, captions and all', [was, await posts()]);
    say(await p.locator('#peTitle').count() === 0 && !/Added/.test(await text(p, '#peSay')), tag + 'and the page does not say "Added"', await text(p, '#peSay'));
    await p.reload(); await p.waitForSelector('.pe-post'); say(JSON.stringify(await posts()) === was, tag + 'also after a reload', await posts());
    await p.click('#peNew'); await fillIn(p); await pick(p, 'yt', false); await both(); await p.waitForTimeout(2500); say((await posts()).length === 1, tag + 'a new post that is cancelled is not added', await posts());
    await p.click('#peNew'); say(await p.inputValue('#peTitle') === TITLE && !(await p.locator('#peGo').isDisabled()), tag + 'and what was typed is still there to use'); await p.click('#peCancel');
    /* control: Save alone still saves, new words and all */
    await p.click('button:text-is("Change")'); await p.setInputFiles('#peFile', VIDEO); await p.fill('#peTitle', 'Another title'); await p.click('#peGo'); await p.waitForFunction(() => window.NC_POST._posts()[0].title === 'Another title', null, { timeout: 9000 }).catch(() => {});
    const now = await posts(); say(now.length === 1 && now[0].title === 'Another title' && now[0].caps.split(',').every((n) => +n > 100), tag + 'control: Save alone saves', now); return o;
  });

  await part('tabs', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false), { c, p, yt } = o, tag = 'two tabs: ';
    await p.click('#peConnect'); await p.waitForSelector('.pe-chan.is-on'); await fillIn(p); await pick(p, 'ig', false); await p.click('input[name=peKids][value=n]'); await mode(p, 'now');
    yt.plan = [null, { slow: 9000 }]; await p.click('#peGo'); await until(p, 'yt', 'up'); await p.waitForTimeout(400);
    const q = await c.newPage(); await q.goto('https://novaclip.org/trends.html#/post'); await q.waitForSelector('.pe-post', { timeout: 30000 }); await q.waitForTimeout(300);
    say((await states(q)).join() === 'yt:up tt:wait', tag + 'the second tab sees that it is being sent', await states(q));
    await q.click('.pe-send'); await q.waitForSelector('.pe-yes'); await q.click('.pe-yes'); await q.waitForTimeout(500);
    say((await states(p)).join() === 'yt:up tt:done', tag + 'the first tab hears that TikTok is done', await states(p));
    await p.waitForFunction(() => window.NC_POST._posts()[0].st.yt.s === 'live', null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(500);
    const both = (x) => x.evaluate(() => { const s = window.NC_POST._posts()[0].st; return s.yt.s + ' ' + s.tt.s; });
    say(await both(p) === 'live done' && await both(q) === 'live done', tag + 'both tabs end with YouTube live and TikTok done', [await both(p), await both(q)]);
    await p.close(); await q.reload(); await q.waitForSelector('#ncPost'); await q.waitForTimeout(700);
    say(await both(q) === 'live done' && yt.made.length === 1, tag + 'and so does a reload', await both(q));
    say(await q.evaluate(() => window.NC_POST._posts()[0].file === null), tag + 'the video is let go of'); return o;
  });

  await part('rules', async () => {
    const o = await open({ viewport: { width: 1280, height: 850 } }, 'en', false, JSON.stringify({ locks: { community: true } })), { p } = o, tag = 'rules: ';
    const was = await p.evaluate(() => localStorage.getItem('nc_rules')); if (was) { await p.click('#peConnect'); say(/family settings/.test(await text(p, '#peSayC')) && await p.locator('.pe-chan.is-on').count() === 0, tag + 'a parent who switched Socials off: YouTube cannot be connected', await text(p, '#peSayC')); } else say(false, tag + 'the family rule was still there to test');
    /* the next free time */
    const n = await p.evaluate(() => { const P = window.NC_POST; localStorage.setItem('nc_post_slots', JSON.stringify({ days: [1, 3], times: ['17:00', '09:30'] })); const out = []; for (let i = 0; i < 5; i++) { const w = P._next(''); out.push(w); P._posts().push({ id: 't' + i, when: w, sites: [], st: {}, title: '' }); } P._posts().length = 0;
      localStorage.setItem('nc_post_slots', JSON.stringify({ days: [], times: ['17:00'] })); return { out, none: P._next('') }; });
    const ds = n.out.map((x) => new Date(x)); say(ds.every((d) => [1, 3].includes(d.getDay()) && ['17:00', '09:30'].includes(d.toTimeString().slice(0, 5))) && n.out.every((x, i) => x > Date.now() && (!i || x > n.out[i - 1])), tag + 'the queue fills the weekly times in order, never the same one twice', n.out.map((x) => new Date(x).toString().slice(0, 21)));
    say(n.none === 0, tag + 'no days picked means no time, not a made-up one'); return o;
  });
  await r.b.close(); try { fs.unlinkSync(VIDEO); } catch (e) {}
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
