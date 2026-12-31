/* What a parent is told: shield.html, the Family Dashboard, the comment
   scanner, Sign out and the report form. The shield, YouTube and Google are
   stand-ins. R4FAM-19 to 27, 30 to 33, 35, 37 to 39, R4NOVA-06.
   node tests/browser/family-parent.cjs [shield|dash|scan|id]   (SITE=/other/checkout; SHOTS=dir) */
const { createHash } = require('crypto'), { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const A = 'https://novaclip.org/', WHICH = process.argv[2] || 'all'; let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const bare = (c) => c.replace(/^NOVA|-/g, ''), ID1 = 'a'.repeat(32), ID2 = 'b'.repeat(32);
const RULES = { enabled: true, profile: 'tween', strictness: 'normal', categories: ['adult', 'scams'], allow: ['Good'], block: ['Nasty', 'Worse'], platforms: { youtube: true, tiktok: true, instagram: true, twitch: false }, safeSearch: true };
/* The shield as a page meets it: it says its ID, and answers. */
const SHIELD = (s) => { window.__v = s.v; window.__s = s; window.__got = []; const say = () => s.ids.forEach((id) => window.postMessage({ source: 'novaclip-family-shield', id }, location.origin));
  addEventListener('message', (e) => { if (e.data && e.data.source === 'novaclip-shield-probe') say(); });
  const rt = { lastError: undefined, sendMessage: (id, m, back) => { window.__got.push(m); setTimeout(() => { if (m.type === 'ncfs-status') return back(window.__s.answer === null ? undefined : { ok: true, version: window.__v, hasPin: true, fromParent: true, enabled: true, platforms: null, settings: null, touched: false, ...window.__s.answer });
    if (m.pin !== '80513') return back({ ok: false, error: 'wrong_pin', left: 4 }); window.__s.answer = { ...window.__s.answer, settings: m.settings, platforms: m.settings.platforms, enabled: m.settings.enabled }; back({ ok: true, version: window.__v, touched: !!window.__s.wasTouched }); }, 5); } };
  Object.defineProperty(window, 'chrome', { value: { runtime: rt }, configurable: true }); };
(async () => {
  const r = await rig(), M = r.DB.map, errs = [];
  const base = { nc_consent: 'no', nc_tour_done: '1', nc_category_asked: '1', nc_category: 'gaming', nc_user_age: '15' };
  const ctx = async (s, lang, view) => { const c = await r.newCtx({ ip: '1.1.1.' + (1 + Math.floor(Math.random() * 250)), viewport: view || { width: 1280, height: 850 } }); if (s) await c.addInitScript(SHIELD, { v: require('../../extension/manifest.json').version, ...s }); const p = await c.newPage(); p.on('pageerror', (e) => errs.push(e.message)); await seed(p, { ...base, nc_lang: lang || 'en' }); return [c, p]; };
  const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };

  if (WHICH === 'all' || WHICH === 'shield') {
    const strip = async (s) => { const [c, p] = await ctx({ ids: [ID1], answer: {}, ...s }); await p.goto(A + 'shield.html'); await p.waitForFunction(() => !/Looking for/.test(document.getElementById('statusText').textContent), null, { timeout: 6000 }).catch(() => {}); await p.waitForTimeout(200); const o = await p.evaluate(() => [document.getElementById('shieldStatus').classList.contains('on'), document.getElementById('statusText').textContent]); await c.close(); return o; };
    const good = { settings: RULES };
    let x = await strip({ answer: good }); check('a shield that is set up and current is green', x[0], x);
    for (const [n, s, re] of [['R4FAM-23 1.2.0', { answer: { ...good, version: '1.2.0' } }, /old version/], ['R4FAM-23 1.1.0, which does not answer', { answer: null }, /old version/], ['R4FAM-24 two shields', { ids: [ID1, ID2], answer: good }, /two shields/],
      ['R4FAM-27 filtering switched off', { answer: { ...good, enabled: false } }, /switched off/], ['R4FAM-27 no site ticked', { answer: { ...good, platforms: { youtube: false, tiktok: false, instagram: false, twitch: false } } }, /nothing is ticked/],
      ['R4FAM-27 nothing to look for', { answer: { settings: { ...RULES, categories: [], block: [] } } }, /nothing is ticked/], ['R4FAM-25 rules changed around the PIN', { answer: { ...good, touched: true } }, /without the PIN/]]) { x = await strip(s); check(n + ': not green, and it says why', !x[0] && re.test(x[1]), x); }
    const [c, p] = await ctx(null); await p.goto(A + 'shield.html'); await p.waitForTimeout(500); const t = await p.evaluate(() => document.querySelector('.wrap').innerText);
    check('R4FAM-08 the page says to reload it if the strip does not change', /reload this page/.test(t));
    check('R4FAM-24 it says how to update, and that the folder has to stay', /round arrow/.test(t) && /same folder/.test(t) && /If the folder is moved or deleted/.test(t));
    check('R4FAM-25 only a managed child account fully prevents removal', /Only a managed child account fully prevents removal/.test(t));
    check('R4FAM-30 it names the ways round it', ['Incognito', 'guest window', 'second profile', 'Another browser', 'Phones', 'inside other websites'].every((w) => t.includes(w)));
    await c.close();
    const [c2, p2] = await ctx(null); await p2.goto(A + 'report.html'); await p2.click('#send'); check('R4FAM-38 an empty report says so', /write what happened/.test(await p2.textContent('#said')));
    await p2.fill('#detail', 'a'.repeat(1522)); await p2.click('#send'); await p2.waitForTimeout(400); check('R4FAM-38 a report that is too long is not cut in silence', /22 characters too long/.test(await p2.textContent('#said')) && !M.has('inbox'), await p2.textContent('#said'));
    await p2.fill('#detail', 'a'.repeat(1500)); await p2.click('#send'); await p2.waitForTimeout(500); check('R4FAM-38 one of exactly 1,500 goes, whole', (JSON.parse(M.get('inbox') || '[{"text":""}]')[0].text.length) === 1500);
    await c2.close();
  }

  if (WHICH === 'all' || WHICH === 'dash') {
    /* two shields: every answer asked the next question, for as long as the page was open (shield.html asks every two seconds on purpose, for five minutes) */
    for (const f of ['shield.html', 'parent.html']) { const [c, p] = await ctx({ ids: [ID1, ID2], answer: { settings: RULES } }); await p.goto(A + f); await p.waitForTimeout(2500); const n = () => p.evaluate(() => window.__got.length), a = await n(); await p.waitForTimeout(2500); check('R4FAM-24 ' + f + ' does not keep asking two shields', a > 0 && (await n()) - a <= (f === 'shield.html' ? 4 : 0), [a, await n()]);
      /* a third thing: one that arrives while the page is open is noticed (R4FAM-08) */
      await c.close(); const [c2, p2] = await ctx({ ids: [], answer: { settings: RULES } }); await p2.goto(A + f); await p2.waitForTimeout(1800); await p2.evaluate((id) => { window.__s.ids = [id]; window.postMessage({ source: 'novaclip-family-shield', id }, location.origin); }, ID1); await p2.waitForTimeout(1500);
      check('R4FAM-08 ' + f + ' left open notices the shield arriving', /installed and paired|Active shielding/.test(await p2.evaluate(() => (document.getElementById('statusText') || document.getElementById('pdShieldPill')).textContent))); await c2.close(); }
    const [c, p] = await ctx({ ids: [ID1], answer: { settings: RULES } }); let pin = '24680'; p.on('dialog', (d) => (d.type() === 'prompt' ? d.accept(pin) : d.accept()));
    /* R4FAM-19: no account on this device until the dashboard makes one */
    await p.goto(A + 'parent.html'); await p.waitForTimeout(500); const none = await p.evaluate(() => localStorage.getItem('nc_key'));
    const u = await p.evaluate(() => ncNeedAccount(true)); M.set('rpin:' + bare(u.code), createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); M.set('pmailok:' + bare(u.code), JSON.stringify({ email: 'mum@example.com', at: 1 })); M.set('minor:' + bare(u.code), JSON.stringify({ age: 15 }));
    await p.evaluate(async () => { PASS = await ncParentPin('24680'); unlock(); }); await p.waitForTimeout(1600);
    check('R4FAM-19 the rules can be saved right after setting up', !none && !(await p.isDisabled('#rulesSave')), [none, await p.textContent('#rulesOut')]);
    /* 26: the form is the shield's */
    const lists = () => p.evaluate(() => [document.getElementById('fAllow').value, document.getElementById('fBlock').value, [...document.querySelectorAll('[data-cat]:checked')].length, document.querySelector('[data-plat=twitch]').checked]);
    check('R4FAM-26 the form shows the shield\'s rules, not this page\'s copy', JSON.stringify(await lists()) === JSON.stringify(['Good', 'Nasty\nWorse', 2, false]), await lists());
    const save = async (first) => { await p.evaluate(() => document.getElementById('fSave').onclick()); await p.waitForTimeout(700); if (first) { await p.fill('#fShieldPin', '80513'); await p.evaluate(() => document.getElementById('fShieldGo').click()); await p.waitForTimeout(700); } await p.waitForTimeout(900); return p.textContent('#shieldState'); };
    await p.evaluate(() => pdShow('webfilter')); const s1 = await save(true); const sent = await p.evaluate(() => window.__got.filter((m) => m.type === 'ncfs-settings').pop().settings);
    check('R4FAM-26 so saving keeps the block list', JSON.stringify(sent.block) === '["Nasty","Worse"]' && /Blocking is live/.test(s1), [sent.block, s1]);
    await p.evaluate(() => { document.getElementById('fBlock').value += '\nMine'; window.__s.answer.settings = { ...window.__s.answer.settings, block: ['Other'] }; return pdShieldState(); }); await p.waitForTimeout(300);
    check('R4FAM-26 a form somebody is changing is not overwritten, and the difference is said', /other rules than the ones on this page/.test(await p.textContent('#shieldState')) && /Mine/.test((await lists())[1]), await p.textContent('#shieldState'));
    await p.evaluate(() => (document.getElementById('fUseShield') || document.body).click()); check('R4FAM-26 with a button to take the shield\'s', (await lists())[1] === 'Other');
    await p.evaluate(() => document.querySelectorAll('[data-plat]').forEach((e) => { e.checked = false; })); const s2 = await save(), pill = await p.textContent('#pdShieldPill');
    check('R4FAM-27 with no site ticked it does not say that blocking is live', !/live/.test(s2) && /nothing is being blocked/.test(s2) && !/Active/.test(pill), [s2, pill]);
    await p.evaluate(() => { document.querySelectorAll('[data-plat]').forEach((e) => { e.checked = true; }); window.__s.wasTouched = true; }); check('R4FAM-25 a save says when the rules had been changed around the PIN', /changed without the PIN/.test(await save()));
    await p.evaluate(() => { window.__s.wasTouched = false; window.__s.answer.version = '1.2.0'; return pdShieldState(); }); check('R4FAM-23 an old shield is said, with the way to update', /old version/.test(await p.textContent('#shieldState')) && await p.evaluate(() => !!document.querySelector('#shieldState a[href="shield.html#update"]')), await p.textContent('#shieldState'));
    const wf = await p.evaluate(() => document.getElementById('pd-webfilter').innerText); check('R4FAM-30 the dashboard says where it does not work, and what a PIN cannot do', /does not work on phones/.test(wf) && /Only a managed child account fully prevents removal/.test(wf) && /incognito/.test(wf));
    /* 20, 21 */
    await p.evaluate(() => { const l = {}; [70, 80, 100, 75].forEach((m, i) => { const d = new Date(Date.now() - i * 864e5); l[ncStDay(d)] = { ms: m * 60000, breaks: 0 }; }); localStorage.setItem('nc_st_log', JSON.stringify(l)); pdShow('screentime'); });
    await p.fill('#ruleMins', '60'); await p.click('#rulesSave'); await p.waitForTimeout(900);
    const st = () => p.evaluate(() => [document.getElementById('stRule').textContent, document.getElementById('stHint').textContent, document.querySelectorAll('.stcol.over').length]); let v = await st();
    check('R4FAM-21 the card goes by the parent\'s own limit', /Your daily limit: 1h\./.test(v[0]) && /over your daily limit: 4\./.test(v[1]) && v[2] === 4, v);
    await p.evaluate(() => localStorage.setItem('nc_rules', JSON.stringify({ dailyMinutes: 60, quietFrom: null, quietTo: null, locks: {} })));
    const kid = await c.newPage(); const wall = async () => { await kid.goto(A + 'tools.html'); await kid.waitForTimeout(900); return kid.evaluate(() => !!document.getElementById('ncRuleWall')); };
    const w1 = await wall(); await p.click('#stReset'); const w2 = await wall(); check('R4FAM-20 after "Reset today\'s clock" the child gets in again', w1 && !w2, [w1, w2]);
    check('R4FAM-35 the card says that the minutes are counted in each browser', /counted separately in each browser/.test(await p.textContent('#rulescard')) && !/anywhere else they/.test(await p.textContent('#rulescard')));
    /* 22 */
    await p.evaluate(() => { localStorage.setItem('nc_st_lock', String(Date.now() + 9e5)); localStorage.setItem('nc_st_used', '0'); }); await p.goto(A + 'parent.html'); await p.mouse.click(5, 5); await p.waitForTimeout(2300);
    const lk = [await p.evaluate(() => !!document.getElementById('ncstlock')), await p.evaluate(() => +localStorage.getItem('nc_st_used'))]; await kid.goto(A + 'tools.html'); await kid.waitForTimeout(900);
    check('R4FAM-22 the child\'s break screen is not over the parent\'s page, nor is that time counted', !lk[0] && !lk[1] && await kid.evaluate(() => !!document.getElementById('ncstlock')), lk);
    /* 39 */
    await p.evaluate(async () => { localStorage.setItem('nc_currency', 'idr'); PASS = await ncParentPin('24680'); unlock(); }); await p.waitForTimeout(500); if (!(await p.$('#mailNew'))) { check('R4FAM-39 there is a way to change the address', false); } else { await p.fill('#mailNew', 'dad@example.com'); await p.click('#mailSend'); await p.waitForTimeout(700);
    const code = (JSON.stringify(r.mails[r.mails.length - 1] || '').match(/code is (\d{6})/) || [])[1]; await p.fill('#mailCode', code || '1'); await p.click('#mailGo'); await p.waitForTimeout(600);
    check('R4FAM-39 the parent can change the address, with a code sent to the new one', JSON.parse(M.get('pmailok:' + bare(u.code))).email === 'dad@example.com', await p.textContent('#mailSay')); }
    const plans = await p.evaluate(() => { pdShow('plans'); return document.getElementById('planpick').textContent; }); check('R4FAM-39 the plans are in the currency the parent chose', /Rp 119\.000/.test(plans) && /Rp 429\.000/.test(plans) && !/€/.test(plans), plans);
    /* NOVA-06 */
    await p.evaluate(() => { localStorage.setItem('nc_st_lock', '0'); localStorage.setItem('nc_login', 'budi'); localStorage.setItem('nc_username', 'budi'); }); pin = '11111'; await p.goto(A + 'profile.html'); await p.waitForTimeout(900); const out = () => p.evaluate(() => document.getElementById('outBtn').click()).then(() => p.waitForTimeout(900));
    await out(); const k1 = await p.evaluate(() => [!!localStorage.getItem('nc_key'), !!localStorage.getItem('nc_rules'), document.getElementById('inSay').textContent]); pin = '24680'; await out(); const k2 = await p.evaluate(() => !!localStorage.getItem('nc_key'));
    check('R4NOVA-06 signing out of an account with rules needs the PIN', k1[0] && k1[1] && /Wrong PIN/.test(k1[2]) && !k2, [k1, k2]);
    await c.close();
  }

  if (WHICH === 'all' || WHICH === 'scan') {
    const [c, p] = await ctx(null); const back = []; let mode = 'ok';
    const T = ['chat me on WhatsApp 0812-3456-7890', "I don't hate you", 'i hate you lol this is so good', 'matematika dasar bodoh amat', "this isn't boring at all", 'the worst day of my life, this cheered me up', 'убей себя', '死ねばいいのに', 'i hate you', 'kill yourself', 'so boring', 'you are ugly <b>x</b>', 'какое хорошее видео', 'とても面白い動画'];
    await c.route('https://*.googleapis.com/**', (q) => { const u = q.request().url(), send = (s, b) => q.fulfill({ status: s, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, contentType: 'application/json', body: JSON.stringify(b) });
      if (/revoke/.test(u)) { back.push(1); return send(200, {}); } if (q.request().method() === 'OPTIONS') return send(200, {}); if (/\/channels/.test(u)) return send(200, { items: [{ id: 'UC', contentDetails: { relatedPlaylists: { uploads: 'UU' } } }] });
      if (/commentThreads/.test(u)) return mode === 'no' ? send(403, { error: { code: 403, errors: [{ reason: 'commentsDisabled' }] } }) : send(200, { items: /moderation/.test(u) ? [] : T.map((t, i) => ({ snippet: { videoId: 'v', topLevelComment: { id: 'c' + i, snippet: { textDisplay: t, authorDisplayName: 'A' + i, videoId: 'v' } } } })) }); return send(200, { items: [] }); });
    const scan = async () => { await p.goto(A + 'parent.html'); await p.evaluate(() => sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'wide', wide: true, exp: Date.now() + 3e6 }))); await p.evaluate(() => document.getElementById('scanBtn').onclick()); await p.waitForTimeout(300); return p.evaluate(() => [document.getElementById('scanout').textContent, [...document.querySelectorAll('#scanout .who')].map((e) => e.textContent), decodeURIComponent([...document.querySelectorAll('#scanout a[href^=mailto]')].map((a) => a.href).join(' ')), !!sessionStorage.getItem('nc_yt_t')]); };
    let s = await scan();
    check('R4FAM-31 the parent sees and mails what was written', /WhatsApp 0812-3456-7890/.test(s[0]) && /WhatsApp 0812-3456-7890/.test(s[2]), s[0].slice(0, 200));
    check('R4FAM-33 compliments and other meanings are not flagged', !['A1:', 'A2:', 'A3:', 'A4:', 'A5:'].some((x) => s[1].includes(x)), s[1]);
    check('R4FAM-33 real ones still are', ['A0:', 'A6:', 'A7:', 'A8:', 'A9:', 'A10:', 'A11:'].every((x) => s[1].includes(x)), s[1]);
    check('R4FAM-33 it says how many it could not read', /cannot read: 2\./.test(s[0]), s[0].slice(-300));
    mode = 'no'; back.length = 0; s = await scan(); await p.waitForTimeout(300);
    check('R4FAM-32 the permission goes back to Google after a scan that read nothing too', back.length === 1 && !s[3], [back.length, s[3]]);
    check('R4FAM-32 no raw HTML and no old advice', !/<a |href=/.test(s[0]) && !/sign out|for good/i.test(s[0]), s[0]);
    await c.close();
  }

  if (WHICH === 'all' || WHICH === 'id') {
    /* R4FAM-37: what is still English when the language is Indonesian. */
    const KEEP = /^(NovaClip|YouTube|TikTok|Instagram|Twitch|Google|chrome|edge|brave|novaclip-|Family Shield|Studio|Android|iPhone|Roblox|WhatsApp|English|Bahasa|\W|@)/;
    const EN = /\b(the|your|you|and|is|are|with|this|that|not|for|of|to|they|from|without|under)\b/i;
    const left = (p, sel) => p.evaluate(([sel, en]) => { const out = [], w = document.createTreeWalker(document.querySelector(sel) || document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement, t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t && !/^(SCRIPT|STYLE|OPTION|TEXTAREA|CODE)$/.test(e.tagName) && !e.closest('#ncnav, footer, .langmenu') && (t.match(new RegExp(en, 'gi')) || []).length > 1) out.push(t.slice(0, 160)); } return [...new Set(out)]; }, [sel, EN.source]);
    for (const [n, s] of [['none', null], ['good', { ids: [ID1], answer: { settings: RULES } }], ['old', { ids: [ID1], answer: { settings: RULES, version: '1.2.0' } }], ['two', { ids: [ID1, ID2], answer: { settings: RULES } }], ['touched', { ids: [ID1], answer: { settings: RULES, touched: true } }], ['off', { ids: [ID1], answer: { settings: RULES, enabled: false } }]]) {
      const [c, p] = await ctx(s, 'id', { width: 360, height: 780 }); await p.goto(A + 'shield.html'); await p.waitForTimeout(1500); const l = await left(p, '.wrap'); check('R4FAM-37 shield.html, ' + n, !l.length, l);
      const over = await p.evaluate(() => document.documentElement.scrollWidth); check('shield.html fits 360 px, ' + n, over <= 360, over); if (n === 'none' || n === 'touched') await shot(p, 'shield-id-' + n);
      await p.goto(A + 'parent.html'); await p.waitForTimeout(1100); const g = await left(p, 'body'); if (n === 'none') check('R4FAM-37 the dashboard\'s door', !g.length, g);
      await p.evaluate(() => { try { unlock(); } catch (e) {} }); await p.waitForTimeout(1800); const d = await left(p, 'body'); check('R4FAM-37 the dashboard, ' + n, !d.length, d);
      if (n === 'none' || n === 'touched') { for (const v of ['webfilter', 'screentime']) { await p.evaluate((v) => pdShow(v), v); await p.waitForTimeout(250); const o2 = await p.evaluate(() => document.documentElement.scrollWidth); check('parent.html ' + v + ' fits 360 px', o2 <= 360, o2); await shot(p, 'parent-id-' + v + '-' + n); } }
      await c.close();
    }
    const [c, p] = await ctx(null, 'en', { width: 360, height: 780 }); await p.goto(A + 'shield.html'); await p.waitForTimeout(800); await shot(p, 'shield-en'); await p.goto(A + 'parent.html'); await p.waitForTimeout(700); await p.evaluate(() => { unlock(); pdShow('webfilter'); }); await p.waitForTimeout(500); await shot(p, 'parent-en'); await c.close();
  }
  check('no page errors', !errs.length, errs); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
