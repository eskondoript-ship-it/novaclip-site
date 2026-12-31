/* The Family Dashboard, driven: EXT-12, 13, 14, 15, 16, 18, SRV-22, SRV-28, NEW-06, LANG-04.
   node tests/browser/shield-lane.cjs [dash|scan]   (SITE=/other/checkout; SHOTS=dir) */
const { createHash } = require('crypto'), { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const A = 'https://novaclip.org/', WHICH = process.argv[2] || 'all'; let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const bare = (c) => c.replace(/^NOVA|-/g, ''), ID = 'a'.repeat(32), J = JSON.stringify;
const VER = require('../../extension/manifest.json').version;
const RULES = { enabled: true, profile: 'tween', strictness: 'normal', categories: ['adult', 'self_harm', 'hate', 'graphic_violence', 'weapons', 'drugs', 'gambling', 'scams', 'dangerous_stunts'], allow: ['Kok Bisa'], block: ['Nasty Channel', 'Bad Guy'], platforms: { youtube: true, tiktok: false, instagram: true, twitch: false }, safeSearch: true };
/* The shield as the page meets it, and a clock that can be moved. */
const SHIELD = (s) => { window.__s = s; window.__got = []; const say = () => window.postMessage({ source: 'novaclip-family-shield', id: s.id }, location.origin);
  addEventListener('message', (e) => { if (e.data && e.data.source === 'novaclip-shield-probe') say(); });
  const rt = { lastError: undefined, sendMessage: (id, m, back) => { window.__got.push(m); setTimeout(() => { if (m.type === 'ncfs-status') return back({ ok: true, version: s.v, hasPin: true, fromParent: true, enabled: true, platforms: null, touched: false, settings: s.settings });
    if (m.pin !== '80513') return back({ ok: false, error: 'wrong_pin', left: 4 }); s.settings = m.settings; back({ ok: true, version: s.v, touched: false }); }, 5); } };
  Object.defineProperty(window, 'chrome', { value: { runtime: rt }, configurable: true }); };
const CLOCK = () => { const real = Date.now; window.__ahead = 0; Date.now = () => real() + window.__ahead; };
(async () => {
  const r = await rig(), M = r.DB.map, errs = [];
  const base = { nc_consent: 'no', nc_tour_done: '1', nc_category_asked: '1', nc_category: 'gaming', nc_user_age: '15' };
  const ctx = async (o = {}) => { const c = await r.newCtx({ ip: '1.1.1.' + (1 + Math.floor(Math.random() * 250)), viewport: o.view || { width: 1280, height: 850 }, timezoneId: o.tz || 'Asia/Makassar' }); await c.addInitScript(CLOCK); if (o.shield) await c.addInitScript(SHIELD, { id: ID, v: VER, settings: RULES }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await seed(p, { ...base, nc_lang: o.lang || 'en', ...(o.ls || {}) }); return [c, p]; };
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };
  const text = (p, id) => p.evaluate((id) => (document.getElementById(id) || {}).textContent || '', id);
  let pin = '24680', asked = 0; const pins = (p) => p.on('dialog', (d) => { if (d.type() === 'prompt') { asked++; return d.accept(pin); } return d.accept(); });
  const open = async (p) => { await p.evaluate(async () => { PASS = await ncParentPin('24680'); unlock(); }); await p.waitForTimeout(1500); };

  if (WHICH === 'all' || WHICH === 'dash') {
    const [c, p] = await ctx({ shield: true }); pins(p); await p.goto(A + 'parent.html'); await p.waitForTimeout(400);
    const u = await p.evaluate(() => ncNeedAccount(true)), k = bare(u.code);
    M.set('rpin:' + k, createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); M.set('pmailok:' + k, J({ email: 'mum@example.com', at: 1 })); M.set('minor:' + k, J({ age: 15 }));
    await open(p);

    /* EXT-12, 13 */
    const form = () => p.evaluate(() => { const s = fCollect(); return { block: s.block, allow: s.allow, p: s.platforms, on: s.enabled, cats: s.categories.slice().sort(), prof: s.profile }; });
    const pick = (prof, strict) => p.evaluate(([a, b]) => { for (const [i, v] of [['fProfile', a], ['fStrict', b]]) { const e = document.getElementById(i); if (e.value !== v) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } } }, [prof, strict]);
    const kept = (f) => J(f.block) === J(RULES.block) && J(f.allow) === J(RULES.allow) && !f.p.tiktok && !f.p.twitch && f.p.youtube && f.on === false;
    await p.evaluate(() => { pdShow('webfilter'); document.getElementById('fEnabled').checked = false; });
    const got = []; for (const a of ['young', 'tween', 'teen']) for (const b of ['strict', 'normal', 'relaxed']) { await pick(a, b); await p.evaluate(() => document.getElementById('fApplyPreset').click()); const f = await form(); if (!kept(f)) got.push([a, b, f]); }
    check('EXT-12 no preset empties the lists, or switches a site or the filter back on', !got.length, got.slice(0, 1));
    await p.evaluate(() => { document.getElementById('fEnabled').checked = true; }); await pick('tween', 'normal'); await p.evaluate(() => document.getElementById('fApplyPreset').click()); const nine = (await form()).cats;
    check('EXT-12 a preset still sets the categories (control)', nine.length === 9, nine);
    await pick('teen', 'normal'); const teen = (await form()).cats, said = await text(p, 'fPresetSay');
    check('EXT-13 choosing another age changes what is ticked, and says so', !teen.includes('dangerous_stunts') && /14 to 17/.test(said), [teen.length, said]);
    await p.evaluate(() => { document.querySelector('[data-cat=gambling]').click(); }); await pick('young', 'strict'); const own = (await form()).cats;
    check('EXT-13 a parent\'s own ticks are not thrown away, and it says that they stay', own.length === teen.length - 1 && /have not changed/.test(await text(p, 'fPresetSay')), [own.length, await text(p, 'fPresetSay')]);
    await p.evaluate(() => document.getElementById('fApplyPreset').click()); const yes = (await form()).cats; check('EXT-13 Under 10, Strict is more than 10-13, Standard', yes.length > 9, yes);
    const save = async () => { await p.evaluate(() => document.getElementById('fSave').click()); await p.waitForTimeout(500); };
    await save(); await p.fill('#fShieldPin', '80513'); await p.evaluate(() => document.getElementById('fShieldGo').click()); await p.waitForTimeout(900);
    const sent = await p.evaluate(() => window.__s.settings); check('EXT-12 and the shield gets the lists', J(sent.block) === J(RULES.block) && J(sent.allow) === J(RULES.allow) && sent.platforms.twitch === false && sent.categories.length === yes.length, sent);

    /* SRV-22 */
    const load = async (q) => { await q.goto(A + 'parent.html'); await q.waitForTimeout(500); await open(q); await q.evaluate(() => pdShow('screentime')); };
    const p2 = await c.newPage(); pins(p2); p2.on('pageerror', (e) => errs.push(e.message)); await p2.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false }); }); await load(p2);
    await p.evaluate(() => pdShow('screentime')); await p.fill('#ruleMins', '60'); await p.fill('#ruleFrom', '21'); await p.fill('#ruleTo', '6'); await p.check('#lockCommunity'); await p.click('#rulesSave'); await p.waitForTimeout(700);
    const stored = () => JSON.parse(M.get('rules:' + k) || '{}');
    check('SRV-22 one form saves (control)', stored().dailyMinutes === 60 && /Saved to the account/.test(await text(p, 'rulesOut')), [stored(), await text(p, 'rulesOut')]);
    await p2.waitForTimeout(1600); await p2.evaluate(() => { document.getElementById('lockGames').checked = true; }); await p2.click('#rulesSave'); await p2.waitForTimeout(800);
    const t2 = await text(p2, 'rulesOut'); check('SRV-22 an older form does not wipe the newer rules', stored().dailyMinutes === 60 && stored().locks.community === true, stored());
    check('SRV-22 it says so and shows the rules in force', /changed on another device at/.test(t2) && await p2.inputValue('#ruleMins') === '60', t2);
    await p2.waitForTimeout(1600); await p2.evaluate(() => { document.getElementById('lockGames').checked = true; }); await p2.click('#rulesSave'); await p2.waitForTimeout(800); check('SRV-22 then a second save goes through, with both', stored().locks.games === true && stored().dailyMinutes === 60, stored());
    await p2.waitForTimeout(1600); await p2.fill('#ruleMins', '75'); await p2.click('#rulesSave'); await p2.waitForTimeout(800); check('SRV-22 one form saving twice works', stored().dailyMinutes === 75, [stored(), await text(p2, 'rulesOut')]);
    await p.evaluate(() => { window.__ahead += 60000; document.dispatchEvent(new Event('visibilitychange')); }); await p.waitForTimeout(700);
    check('SRV-22 a tab that comes back reads the rules again', await p.inputValue('#ruleMins') === '75', await p.inputValue('#ruleMins')); await p2.close();

    /* EXT-18: the same tick on a page for parents and on one for the child */
    const used = async (page) => { const q = await c.newPage(); await q.addInitScript(() => { Object.defineProperty(document, 'hidden', { get: () => false }); document.hasFocus = () => true; }); await q.goto(A + page); await q.evaluate(() => localStorage.removeItem('nc_st_log')); for (let i = 0; i < 4; i++) { await q.mouse.move(50 + i, 60); await q.waitForTimeout(1300); } const n = await q.evaluate(() => Object.values(JSON.parse(localStorage.getItem('nc_st_log') || '{}')).reduce((n, d) => n + (d.ms || 0), 0)); await q.close(); return n; };
    const u1 = await used('parent.html'), u2 = await used('privacy.html'), u3 = await used('tools.html');
    check('EXT-18 a parent\'s minutes in the dashboard are not the child\'s', u1 === 0 && u2 === 0, [u1, u2]); check('EXT-18 minutes in the tools are (control)', u3 > 0, u3);

    /* EXT-16 */
    const st = () => p.evaluate(() => [getComputedStyle(dash).display !== 'none', getComputedStyle(gate).display !== 'none', PASS, fPin, !!document.getElementById('fShieldPin')]);
    await p.bringToFront(); await p.mouse.click(4, 4); await p.evaluate(() => { window.__ahead += 9 * 60000; }); await p.mouse.click(4, 4); const s0 = await st(); check('EXT-16 nine quiet minutes: still open (control)', s0[0] && !s0[1], s0);
    await p.evaluate(() => { pdShow('webfilter'); window.__ahead += 11 * 60000; window.__n = window.__got.length; document.querySelector('[data-cat=scams]').checked = false; }); await p.evaluate(() => document.getElementById('fSave').click()); await p.waitForTimeout(500);
    const s1 = await st(); check('EXT-16 after eleven, a press on Save finds a closed door and sends nothing', !s1[0] && s1[1] && !s1[2] && !s1[3] && !(await p.evaluate(() => window.__got.slice(window.__n).some((m) => m.type === 'ncfs-settings'))), s1);
    await open(p); await save(); check('EXT-16 and after the PIN the shield\'s own is asked again', (await st())[4], await text(p, 'shieldState'));
    await p.click('#pdLock').catch(() => {}); const s2 = await st(); check('EXT-16 there is a Lock button', !s2[0] && s2[1], s2);
    await p.fill('#pin', '24680').catch(() => {}); await p.click('#pinbtn').catch(() => {}); await p.waitForTimeout(700); check('EXT-16 the PIN opens it again', (await st())[0]);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => window.__hid, configurable: true }); window.__hid = true; document.dispatchEvent(new Event('visibilitychange')); window.__ahead += 6 * 60000; window.__hid = false; document.dispatchEvent(new Event('visibilitychange')); }); check('EXT-16 a tab hidden for six minutes is closed', !(await st())[0]);
    await c.close();

    /* SRV-28: child in Makassar, parent in Riyadh, the same account */
    M.delete('rules:' + k); const login = { nc_key: u.key, nc_code: u.code };
    const [ck, kid] = await ctx({ ls: login, tz: 'Asia/Makassar' }); await kid.goto(A + 'tools.html'); await kid.waitForTimeout(1200);
    const [cp, par] = await ctx({ ls: login, tz: 'Asia/Riyadh' }); pins(par); await load(par);
    const zone = await par.evaluate(() => (document.getElementById('ruleZone') || {}).value), line = await text(par, 'ruleZoneNow');
    check('SRV-28 the form starts on the child\'s clock and shows what time it is there', zone === 'Asia/Makassar' && /\d\d:\d\d/.test(line), [zone, line]);
    await par.fill('#ruleFrom', '21'); await par.fill('#ruleTo', '6'); await par.click('#rulesSave'); await par.waitForTimeout(800); check('SRV-28 and that clock is saved', stored().tz === 'Asia/Makassar', stored());
    if (zone) { await par.waitForTimeout(1600); await par.selectOption('#ruleZone', 'Asia/Jayapura'); await par.click('#rulesSave'); await par.waitForTimeout(800); } check('SRV-28 a parent can choose another', stored().tz === 'Asia/Jayapura', stored());
    await load(par); const l2 = await text(par, 'ruleZoneNow'); check('SRV-28 the rules\' own clock stays, and the child\'s is named when it is another', await par.evaluate(() => (document.getElementById('ruleZone') || {}).value) === 'Asia/Jayapura' && /Makassar/.test(l2), l2);
    await shot(par, 'rules-en'); await cp.close(); await ck.close();

    /* 360 px, Indonesian; NEW-06 */
        const [ci, pi] = await ctx({ ls: { ...login, nc_user_age: '16' }, lang: 'id', view: { width: 360, height: 780 }, shield: true }); pins(pi); await pi.goto(A + 'ai.html'); await pi.waitForTimeout(700); await pi.evaluate(() => { for (let i = 0; i < 80; i++) saveHist('Maths', 'q' + i, 'a'); }); await load(pi); await pi.waitForTimeout(900);
    const EN = /\b(the|your|you|and|with|this|that|not|have|they|clock|hours|time there|lock)\b/i, ids = ['ruleZoneNow', 'pdLock', 'ruleZoneLabel'];
    for (const i of ids) { const t = await text(pi, i); check('in Indonesian: ' + i, !!t.trim() && !EN.test(t), t); }
    await shot(pi, 'rules-id'); let over = await pi.evaluate(() => document.documentElement.scrollWidth); check('the rules fit 360 px', over <= 360, over);
    await pi.evaluate(() => { pdShow('webfilter'); const e = document.getElementById('fProfile'); e.value = 'teen'; e.dispatchEvent(new Event('change', { bubbles: true })); }); await pi.waitForTimeout(500); const ps = await text(pi, 'fPresetSay'); check('in Indonesian: fPresetSay', !!ps && !EN.test(ps), ps);
    await shot(pi, 'filter-id'); over = await pi.evaluate(() => document.documentElement.scrollWidth); check('the filter fits 360 px', over <= 360, over);
    await pi.evaluate(() => pdShow('overview')); await shot(pi, 'overview-id'); const lab = await pi.evaluate(() => document.getElementById('s_chats').parentElement.innerText);
    check('NEW-06 the number of AI questions says what it counts', /80/.test(lab) && /30 hari terakhir/i.test(lab), lab); await ci.close();
  }

  if (WHICH === 'all' || WHICH === 'scan') {
    const [c, p] = await ctx(); let mode = 'ok', hang = [];
    const com = (id, t) => ({ id, snippet: { textDisplay: t, authorDisplayName: id, videoId: 'v' } }), all = Array.from({ length: 40 }, (_, i) => com('r' + i, i === 39 ? 'kill yourself' : 'nice video ' + i));
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' };
    await c.route('https://*.googleapis.com/**', (q) => { const u = new URL(q.request().url()), send = (s, b) => q.fulfill({ status: s, headers: cors, contentType: 'application/json', body: J(b) });
      if (q.request().method() === 'OPTIONS' || /revoke/.test(u.pathname)) return send(200, {}); if (mode === 'hang') { hang.push(q); return; }
      if (/\/channels/.test(u.pathname)) return send(200, { items: [{ id: 'UC', contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] });
      if (/commentThreads/.test(u.pathname)) { if (mode === 'no') return send(403, { error: { code: 403, errors: [{ reason: 'commentsDisabled' }] } }); if (u.searchParams.get('moderationStatus')) return send(200, { items: [] });
        if (mode === 'two') return send(200, { items: ['i hate you', 'kill yourself', 'lovely'].map((t, i) => ({ id: 't' + i, snippet: { videoId: 'v', totalReplyCount: 0, topLevelComment: com('c' + i, t) } })) });
        return send(200, { items: [{ id: 'T1', snippet: { videoId: 'v', totalReplyCount: 40, topLevelComment: com('top', 'hello') }, replies: { comments: all.slice(0, 5) } }] }); }
      if (/\/comments$/.test(u.pathname)) { if (mode === 'noreplies') return send(403, { error: { code: 403, errors: [{ reason: 'quotaExceeded' }] } }); const at = +(u.searchParams.get('pageToken') || 0); return send(200, { items: u.searchParams.get('parentId') === 'T1' ? all.slice(at, at + 20) : [], nextPageToken: at + 20 < 40 ? String(at + 20) : undefined }); }
      return send(200, { items: [] }); });
    const scan = async (ms) => { await p.goto(A + 'parent.html'); await p.evaluate((ms) => { if (ms) window.NC_YT_WAIT = ms; sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'x', exp: Date.now() + 3e6 })); return Promise.race([document.getElementById('scanBtn').onclick(), new Promise((r) => setTimeout(r, 2500))]); }, ms || 0); return text(p, 'scanout'); };
    const last = () => p.evaluate(() => { pdScanBadge(); return JSON.parse(localStorage.getItem('nc_scan_last') || 'null'); });
    let t = await scan(); check('EXT-14 abuse in the last of forty replies is found', /1 of 41 comments flagged/.test(t) && /kill yourself/.test(t), t.slice(0, 200));
    mode = 'noreplies'; t = await scan(); check('EXT-14 replies that could not be read are said', /35 replies were not read/.test(t), t.slice(0, 300));
    mode = 'two'; t = await scan(); const a = await last(); check('EXT-15 two are found (control)', a.n === 2, a);
    mode = 'no'; t = await scan(); const b = await last(); check('EXT-15 a scan that read nothing keeps the last result', b && b.n === 2 && b.checked === 3 && /nothing has been checked/i.test(t), [b, t.slice(0, 150)]);
    check('EXT-15 and says when that was', /last scan that worked/i.test(t), t.slice(0, 400));
    mode = 'hang'; t = await scan(400); check('EXT-15 with no answer it stops, says so and offers another try', /did not answer/.test(t) && !!(await p.$('#scanAgain')) && (await last()).n === 2, t); hang.forEach((q) => q.abort().catch(() => {}));
    mode = 'two'; if (await p.$('#scanAgain')) await p.evaluate(() => document.getElementById('scanAgain').click()); await p.waitForTimeout(500); check('EXT-15 which works', /2 of 3/.test(await text(p, 'scanout')));
    await c.close();
    const [ci, pi] = await ctx({ lang: 'id', view: { width: 360, height: 780 } }); await ci.route('https://*.googleapis.com/**', (q) => q.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: J(/channels/.test(q.request().url()) ? { items: [{ id: 'UC', contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] } : /commentThreads/.test(q.request().url()) && !/moderation/.test(q.request().url()) ? { items: [{ id: 't', snippet: { videoId: 'v', totalReplyCount: 0, topLevelComment: com('c', 'kill yourself') } }] } : { items: [] }) }));
    for (const [l, open, mail] of [['id', 'Buka di YouTube', 'Kirim ke emailku'], ['pt', 'Abrir no YouTube', 'Enviar-me isto por email']]) { await pi.evaluate((l) => localStorage.setItem('nc_lang', l), l); await pi.goto(A + 'parent.html'); await pi.evaluate(() => { unlock(); pdShow('alerts'); sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'x', exp: Date.now() + 3e6 })); return document.getElementById('scanBtn').onclick(); }); await pi.waitForTimeout(1200);
      const b = await pi.evaluate(() => [...document.querySelectorAll('#scanout .actions a')].map((x) => x.textContent)); check('LANG-04 the two links have the names the help text uses, ' + l, b[0] === open && b[1] === mail, b); await shot(pi, 'scan-' + l); }
    await ci.close();
  }
  check('no page errors', !errs.length, errs); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
