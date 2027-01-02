/* PH-20: nova.js holds English, every other language is lang/<code>.js, and a visitor downloads one.
     node tests/browser/lang-files.cjs            (QUICK=1 for one size and two languages)
   Every page, in four languages and two sizes, says what the language file says; a first visit from
   Indonesia; the picker; a file that does not come; a slow file (the menu is never English first);
   nova.js loaded late; and the installed app with no network. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), fs = require('fs'), path = require('path'), vm = require('vm'), http = require('http');
const R = process.env.SITE || path.resolve(__dirname, '../..'), S = 'https://novaclip.org/'; let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const words = (c) => { let o = {}; if (c !== 'en') vm.runInNewContext(fs.readFileSync(R + '/lang/' + c + '.js', 'utf8'), { ncLangIn: (x, w) => { o = w; } }); return o; };
const PAGES = ['index.html', 'editor.html', 'tools.html', 'pricing.html', 'profile.html', 'trends.html', 'typing.html', 'app.html', 'offline.html', '404.html'];
const NO_NOVA = ['offline.html', '404.html'], QUICK = !!process.env.QUICK;
const state = (p) => p.evaluate(() => ({ home: tr('home'), pricing: tr('pricing'), lang: document.documentElement.lang, dir: document.documentElement.dir, rtl: document.documentElement.classList.contains('nc-rtl'),
  bidi: getComputedStyle(document.querySelector('#ncbar [data-t], .sidebar [data-t], h1') || document.body).unicodeBidi, stored: localStorage.getItem('nc_lang'), auto: localStorage.getItem('nc_lang_auto'),
  /* the menu: every label that has a line in this language's file shows that line (as the browser writes it back) */
  menuN: document.querySelectorAll('#ncbar [data-t], .sidebar [data-t]').length,
  menuBad: [...document.querySelectorAll('#ncbar [data-t], .sidebar [data-t]')].filter((e) => { const k = e.getAttribute('data-t'), l = localStorage.getItem('nc_lang') || 'en', d = document.createElement('span'); if (!window.T[k] || !window.T[k][l]) return false; d.innerHTML = window.T[k][l]; return d.innerHTML !== e.innerHTML; }).map((e) => e.getAttribute('data-t')) }));
const menuIn = (s) => s.menuN > 5 && !s.menuBad.length;

(async () => {
  const r = await rig(), errs = [];
  const open = async (o, x) => { const c = await r.newCtx(o), p = await c.newPage(), reqs = []; p.on('pageerror', (e) => errs.push(p.url() + ' ' + e)); p.on('request', (q) => { const u = new URL(q.url()); if (/^\/lang\//.test(u.pathname)) reqs.push(u.pathname); if (u.pathname === '/nova.js') p.novas++; }); p.reqs = reqs; p.novas = 0; if (x) await seed(p, x); return p; };
  const en = await (async () => { const p = await open({}, { nc_lang: 'en' }); await p.goto(S + 'pricing.html'); await p.waitForSelector('#ncbar'); const e = await p.evaluate(() => { const o = {}; for (const k in window.T) o[k] = window.T[k].en; return o; }); say(p.reqs.length === 0, 'English asks for no language file', p.reqs); say(await p.evaluate(() => Object.keys(window.T).every((k) => Object.keys(window.T[k]).join() === 'en')), 'nova.js itself holds English only'); await p.context().close(); return e; })();
  say(Object.keys(en).length >= 900, 'control: the table is there', Object.keys(en).length);

  /* 1. every page, every size, four languages */
  for (const [w, h] of QUICK ? [[360, 640]] : [[360, 640], [1366, 768]]) for (const l of QUICK ? ['id', 'ar'] : ['en', 'id', 'pt', 'ar']) {
    const W = words(l), p = await open({ viewport: { width: w, height: h } }, { nc_lang: l }), bad = [];
    for (const pg of PAGES) {
      p.reqs.length = 0; p.novas = 0; const before = errs.length; await p.goto(S + pg);
      if (NO_NOVA.includes(pg)) { await p.waitForTimeout(300); const t = await p.evaluate(() => ({ lang: document.documentElement.lang, text: document.body.innerText, nova: typeof tr })); if (t.nova !== 'undefined' || p.reqs.length || (l === 'ar') !== /[\u0600-\u06ff]/.test(t.text)) bad.push([pg, t.lang, p.reqs.slice()]); continue; }
      if (pg === 'editor.html') await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE, null, { timeout: 30000 }); else await p.waitForSelector('#ncbar, .sidebar [data-t]', { state: 'attached' });
      await p.waitForTimeout(700);
      const all = await p.evaluate(() => { const o = {}; for (const k in window.T) o[k] = tr(k); return o; }), wrong = Object.keys(en).filter((k) => all[k] !== (W[k] || en[k])), s = await state(p);
      /* one language file each time nova.js is read (app.html goes on to analytics.html, which is read twice) */
      const want = l === 'en' ? [] : Array(p.novas).fill('/lang/' + l + '.js');
      if (wrong.length || !menuIn(s) || s.lang !== l || s.dir !== 'ltr' || s.rtl !== (l === 'ar') || !p.novas || JSON.stringify(p.reqs) !== JSON.stringify(want) || errs.length > before) bad.push([pg, wrong.slice(0, 3), s.lang, s.rtl, p.reqs.slice(), s.menuBad, errs.slice(before)]);
    }
    say(!bad.length, w + 'x' + h + ' ' + l + ': ten pages say what ' + (l === 'en' ? 'nova.js' : 'lang/' + l + '.js') + ' says (every key of tr, the menu, one language file, no errors)', bad); await p.context().close();
  }

  /* 2. the first visit from Indonesia, nothing stored */
  { const p = await open({ viewport: { width: 360, height: 640 }, locale: 'id-ID' }); await p.goto(S + 'index.html'); await p.waitForSelector('#ncbar'); await p.waitForTimeout(600); const s = await state(p), W = words('id');
    say(s.home === 'Beranda' && s.lang === 'id' && s.stored === 'id' && s.auto === '1' && menuIn(s) && p.reqs.join() === '/lang/id.js', 'a first visit with an Indonesian browser comes up Indonesian, with lang/id.js and nothing else', [s.home, s.lang, s.stored, s.auto, p.reqs]);
    say(/channelmu/.test(await p.evaluate(() => document.querySelector("[data-t='hero_line1']").textContent)), 'and the headline is the Indonesian one'); await p.context().close(); }

  /* 3. the picker: en -> id -> ar -> en, by hand at 1366 and through the same select at 360 */
  for (const [w, h] of [[1366, 768], [360, 640]]) { const p = await open({ viewport: { width: w, height: h } }, { nc_lang: 'en' }); await p.goto(S + 'pricing.html'); await p.waitForSelector('#ncbar'); await p.waitForTimeout(500); const steps = [];
    const pick = async (l) => { const sel = (await p.$('#langpick')) ? '#langpick' : '#ncLangPick'; if (await p.isVisible(sel)) await p.selectOption(sel, l); else await p.evaluate(([q, v]) => { const e = document.querySelector(q); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, l]);
      await p.waitForFunction((v) => document.documentElement.lang === v, l, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(400); return state(p); };
    for (const l of ['id', 'ar', 'en']) { const s = await pick(l), W = words(l), t = await p.evaluate(() => document.querySelector("[data-t='price_sub']").innerHTML); steps.push(s.home === (W.home || en.home) && s.lang === l && s.stored === l && s.auto === null && s.rtl === (l === 'ar') && s.dir === 'ltr' && (l !== 'ar' || s.bidi === 'plaintext') && menuIn(s) && t === (W.price_sub || en.price_sub) ? 'ok' : [l, s.home, s.lang, s.rtl, s.bidi, t]); }
    say(steps.join() === 'ok,ok,ok' && p.reqs.join() === '/lang/id.js,/lang/ar.js', w + 'x' + h + ' en -> id -> ar -> en from the menu: each file asked for once, when it is picked; Arabic reads right to left', [steps, p.reqs]);
    await p.reload(); await p.waitForSelector('#ncbar'); await p.evaluate(() => { const e = document.getElementById('langpick') || document.getElementById('ncLangPick'); e.value = 'ar'; e.dispatchEvent(new Event('change')); e.value = 'id'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(900); const s = await state(p);
    say(s.lang === 'id' && s.home === 'Beranda' && menuIn(s), w + 'x' + h + ' two picks in a hurry end on the second', [s.lang, s.home]); await p.context().close(); }

  /* 4. the file does not come */
  { const p = await open({ viewport: { width: 360, height: 640 } }, { nc_lang: 'id' }); let block = true; await p.route('**/lang/*.js', (rt) => (block ? rt.abort() : rt.fallback())); const before = errs.length;
    for (const pg of ['index.html', 'editor.html', 'trends.html', 'pricing.html']) { await p.goto(S + pg); if (pg === 'editor.html') await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE, null, { timeout: 30000 }); else await p.waitForSelector('#ncbar'); await p.waitForTimeout(600); const s = await state(p);
      say(s.home === 'Home' && s.pricing === en.pricing && s.stored === 'id' && s.menuN > 5 && errs.length === before, pg + ' with lang/id.js blocked: works, in English, the choice is kept, no errors', [s.home, s.stored, errs.slice(before)]); }
    say(await p.evaluate(() => { document.querySelector('.plan, button, a').click(); return typeof tr('home') === 'string' && !!document.getElementById('ncbar'); }), 'and the page still answers');
    block = false; p.reqs.length = 0; await p.waitForTimeout(5200); await p.evaluate(() => { const e = document.getElementById('langpick') || document.getElementById('ncLangPick'); e.value = 'id'; e.dispatchEvent(new Event('change')); }); await p.waitForFunction(() => tr('home') === 'Beranda', null, { timeout: 8000 }).catch(() => {});
    const s = await state(p); say(s.home === 'Beranda' && menuIn(s) && p.reqs.join() === '/lang/id.js', 'picking it again once the network is back asks once more and gets Indonesian', [s.home, p.reqs]); await p.context().close(); }

  /* 5. a slow language file: the menu is not built in English first, and nothing goes back to English */
  for (const l of ['id', 'pt', 'ar']) { const p = await open({ viewport: { width: 360, height: 640 } }, { nc_lang: l }); await p.route('**/lang/*.js', async (rt) => { await new Promise((z) => setTimeout(z, 1200)); rt.fallback(); });
    await p.addInitScript(() => { window.__fr = []; const t0 = performance.now(), tick = () => { try { window.__fr.push({ t: performance.now() - t0, menu: [...document.querySelectorAll('#ncbar [data-t]')].map((e) => [e.getAttribute('data-t'), e.innerHTML]), page: [...document.querySelectorAll('[data-t]')].map((e) => [e.getAttribute('data-t'), e.innerHTML]) }); } catch (e) {} if (performance.now() - t0 < 4000) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await p.goto(S + 'pricing.html', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__fr && window.__fr.length && window.__fr[window.__fr.length - 1].t > 3500, null, { timeout: 20000 });
    const got = await p.evaluate((l) => { const T = window.T, isEn = ([k, h]) => T[k] && T[k][l] && T[k][l] !== T[k].en && h === T[k].en; let menuEn = 0, back = 0, was = Infinity, frames = 0, first = null; const bar = document.getElementById('ncbar') ? 1 : 0;
      for (const f of window.__fr) { frames++; if (f.menu.length && first === null) first = Math.round(f.t); menuEn += f.menu.filter(isEn).length; const n = f.page.filter(isEn).length; if (n > was) back++; was = n; } return { frames, menuEn, back, left: was, first, bar }; }, l);
    say(got.frames > 30 && got.first >= 1200 && got.menuEn === 0 && got.back === 0 && got.left === 0 && got.bar, l + ': with lang/' + l + '.js 1.2 s late the bar nova.js builds waits for it and is never English; no text turns back to English', got); await p.context().close(); }

  /* 6. nova.js not read as the page is read (defer, or added by a script): the language still arrives */
  for (const how of ['defer', 'added']) { const p = await open({ viewport: { width: 360, height: 640 } }, { nc_lang: 'id' }); const before = errs.length;
    await p.route('**/pricing.html', (rt) => { const h = fs.readFileSync(R + '/pricing.html', 'utf8'), tag = "<script src='nova.js'></script>"; if (!h.includes(tag)) throw new Error('control'); rt.fulfill({ contentType: 'text/html', body: h.replace(tag, how === 'defer' ? "<script src='nova.js' defer></script>" : "<script>document.head.appendChild(Object.assign(document.createElement('script'),{src:'nova.js',async:false}))</script>") }); });
    await p.goto(S + 'pricing.html'); await p.waitForFunction(() => typeof tr === 'function' && tr('home') === 'Beranda', null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(600);
    const s = await p.evaluate(() => ({ home: tr('home'), body: !!document.querySelector("[data-t='price_sub']"), sub: document.querySelector("[data-t='price_sub']") && document.querySelector("[data-t='price_sub']").innerHTML }));
    say(s.home === 'Beranda' && s.body && (how === 'added' || s.sub === words('id').price_sub) && p.reqs.join() === '/lang/id.js' && errs.length === before, 'nova.js ' + how + ': the page is not wiped, Indonesian arrives, no errors', [s, p.reqs, errs.slice(before)]); await p.context().close(); }

  /* 7. installed, then no network: a real server on localhost, because a service worker needs one */
  { const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', png: 'image/png', woff2: 'font/woff2' };
    const srv = http.createServer((q, a) => { let f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/') f = '/index.html'; f = path.join(R, path.normalize(f)); if (!f.startsWith(R)) { a.writeHead(403); return a.end(); } if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
      if (!fs.existsSync(f) || !fs.statSync(f).isFile()) { a.writeHead(404); return a.end('nope'); } a.writeHead(200, { 'Content-Type': types[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(a); });
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const L = 'http://localhost:' + srv.address().port + '/';
    const c = await r.b.newContext({ viewport: { width: 360, height: 640 }, locale: 'id-ID', serviceWorkers: 'allow' }); await c.route((u) => u.hostname !== 'localhost', (rt) => rt.abort()); const p = await c.newPage(), e7 = []; p.on('pageerror', (e) => e7.push(String(e)));
    const held = () => p.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const q of await (await caches.open(n)).keys()) out.push(new URL(q.url).pathname); return out; });
    await p.goto(L + 'pricing.html'); await p.evaluate(() => { for (const [k, v] of Object.entries({ nc_user_age: '15', nc_consent: 'no', nc_tour_done: '1', nc_ask_seen: '1', nc_signup_seen: '1' })) localStorage.setItem(k, v); });
    let h = []; for (let i = 0; i < 60 && !h.includes('/lang/id.js'); i++) { await p.waitForTimeout(500); h = await held(); } say(h.includes('/lang/id.js') && h.includes('/pricing.html') && h.includes('/nova.js') && !h.some((x) => /^\/lang\//.test(x) && x !== '/lang/id.js'), 'first visit, Indonesian browser: the worker keeps lang/id.js (the page tells it what it used) and no other language', h.filter((x) => /lang|nova\.js|pricing/.test(x)));
    await c.setOffline(true); await p.reload().catch((e) => e7.push('offline reload: ' + e)); await p.waitForSelector('#ncbar', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800); let s = await state(p).catch((e) => ({ home: String(e) }));
    say(s.home === 'Beranda' && s.lang === 'id' && menuIn(s) && /Paket/.test(await p.title()), 'no network: the page opens from the worker, in Indonesian', [s.home, s.lang, await p.title()]);
    /* a language picked while the worker is in charge is kept as it is fetched */
    await c.setOffline(false); await p.reload(); await p.waitForSelector('#ncbar'); await p.evaluate(() => { const e = document.getElementById('langpick') || document.getElementById('ncLangPick'); e.value = 'ar'; e.dispatchEvent(new Event('change')); }); await p.waitForFunction(() => tr('home') !== 'Beranda', null, { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(1500);
    h = await held(); await c.setOffline(true); await p.reload().catch((e) => e7.push('offline reload: ' + e)); await p.waitForSelector('#ncbar', { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800); s = await state(p).catch((e) => ({ home: String(e) }));
    say(h.includes('/lang/ar.js') && s.home === words('ar').home && s.rtl === true && menuIn(s), 'Arabic picked online, then no network: Arabic, right to left', [h.filter((x) => /lang/.test(x)), s.home, s.rtl]);
    /* offline and a language never fetched: English, and the page works */
    await p.evaluate(() => { const e = document.getElementById('langpick') || document.getElementById('ncLangPick'); e.value = 'pt'; e.dispatchEvent(new Event('change')); }); await p.waitForFunction(() => document.documentElement.lang === 'pt', null, { timeout: 8000 }).catch(() => {}); s = await state(p);
    say(s.lang === 'pt' && s.home === 'Home' && s.stored === 'pt' && !e7.length, 'no network and a language never fetched: English words, the choice kept, no errors', [s.lang, s.home, e7]);
    await c.close(); srv.close(); }

  say(!errs.length, 'no script errors anywhere', errs); await r.b.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
