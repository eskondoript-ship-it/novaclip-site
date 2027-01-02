/* The site as a whole: search texts, addresses, wording and small page faults (R4SITE). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { langFiles, langText, whole } from './helpers/lang.mjs';
import vm from 'node:vm';
const dir = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8'), pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
test('R4SITE-06 the home page advertises what is there', () => {
  const h = read('index.html'), n = read('nova.js');
  assert.doesNotMatch(h, /channel your size|sized to your channel|win a duel|ganha um duelo|gagne un duel|Duell gewinnen|دوئل/);
  const lines = new Function('return ' + /const linesByLang = (\{[\s\S]*?\n\});/.exec(h)[1])(); assert.deepEqual(Object.keys(lines), ['en', 'pt', 'fr', 'de', 'fa']); for (const l of Object.values(lines)) assert.equal(l.length, 5);
  assert.match(h, /data-count='4'>0<\/div><div class='stat-label' data-t='st_games'/); assert.match(h, /data-count='10' data-suffix='K\+'>0<\/div><div class='stat-label' data-t='st_tools'/);
  for (const g of ['typing', 'flap', 'reaction', 'aim']) assert.ok(pages.includes(g + '.html')); assert.match(read('game.html'), /name='description' content='[^']*four/);
  const w = whole({ rw2_d: new Function('return ' + /^ {2}rw2_d: (\{.*\}),$/m.exec(n)[1])() }, true).rw2_d, row = JSON.stringify(w); assert.equal(Object.keys(w).length, 20);
  assert.doesNotMatch(row + h + n + langText, /Reviewed by a coach|a coach checks it|教练审核|Ditinjau pelatih|Revisto por um coach|von einem Coach|huấn luyện viên xem|наставником перед/);
});
test('R4SITE-07 every page says which address is its own and what it is', () => {
  for (const f of pages.filter((f) => !/^(404|offline|pay-return)\./.test(f))) {
    const s = read(f), c = [...s.matchAll(/<link rel='canonical' href='([^']+)'>/g)]; assert.equal(c.length, 1, f + ' canonical');
    assert.equal(c[0][1], 'https://novaclip.org/' + (f === 'index.html' ? '' : f === 'app.html' ? 'analytics.html' : f)); if (f !== 'app.html') assert.match(s, /<meta\s+name=['"]description['"]\s+content=(['"]).{25,}\1/, f + ' description');
  }
  for (const f of ['404.html', 'offline.html', 'pay-return.html']) assert.match(read(f), /<meta name='robots' content='noindex/, f);
  for (const f of ['index.html', 'gift.html', 'tools.html']) for (const p of ['title', 'description', 'url', 'image']) assert.match(read(f), new RegExp("property='og:" + p + "' content='[^']+'"), f + ' ' + p);
});
test('R4SITE-07 the sitemap has every page a search may show, and the tools', async () => {
  const x = read('sitemap.xml'), robots = read('robots.txt'), at = [...x.matchAll(/<loc>https:\/\/novaclip\.org\/([^<]*)<\/loc><lastmod>([\d-]+)</g)], got = at.map((m) => m[1]); assert.equal(new Set(got).size, got.length);
  assert.ok(!/Disallow: \/app\.html/.test(robots), 'app.html points to analytics.html, which can only be read if it may be read');
  for (const f of pages) { const s = read(f), no = robots.includes('Disallow: /' + f) || /content='noindex/.test(s) || f === 'app.html'; assert.equal(got.includes(f === 'index.html' ? '' : f), !no, f); }
  assert.ok(at.every((m) => m[2] >= '2026-12')); const { toolsPage } = await import('./helpers/toolspage.mjs').then((m) => ({ toolsPage: m.page })); const p = toolsPage(), want = p.w.ncSitemap('https://novaclip.org/').match(/\?t=[^<]+/g); assert.ok(want.length > 60);
  assert.deepEqual(got.filter((g) => g.includes('?t=')).sort(), want.map((t) => 'tools.html' + t).sort());
});
test('R4SITE-10 a first visit to a policy goes to the copy in the browser\'s language', () => {
  const visit = (f, languages, stored = {}, search = '') => {
    let to = ''; const m = new Map(Object.entries(stored)), ls = { getItem: (k) => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, v) }, el = { setAttribute() {}, style: {}, classList: { add() {} } };
    const win = { document: { documentElement: el, createElement: () => ({}), head: { appendChild() {} }, addEventListener() {}, querySelector: () => null }, localStorage: ls, sessionStorage: ls, navigator: { languages, language: languages[0] }, location: { search, hash: '#x', replace: (u) => { to = to || u; } }, matchMedia: () => ({ matches: false }) }; win.self = win.top = win.window = win;
    const s = read(f); vm.createContext(win); for (const x of s.slice(0, s.indexOf('</head>')).matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(x[1], win); return to;
  };
  assert.equal(visit('privacy.html', ['id-ID', 'en']), '/privacy-id.html#x'); assert.equal(visit('terms.html', ['id-ID', 'en']), '/terms-id.html#x'); assert.equal(visit('privacy.html', ['pt-PT']), '/privacy-pt.html#x'); assert.equal(visit('privacy.html', ['in']), '/privacy-id.html#x');
  assert.equal(visit('privacy.html', ['en-GB', 'id']), ''); assert.equal(visit('terms.html', ['pt-PT']), ''); assert.equal(visit('privacy.html', ['id'], { nc_lang: 'en' }), '', 'English was chosen'); assert.equal(visit('privacy.html', ['id'], {}, '?en=1'), ''); assert.equal(visit('privacy.html', ['en'], { nc_lang: 'id' }), '/privacy-id.html#x');
  assert.equal(visit('privacy.html', ['de'], { nc_lang: 'id', nc_lang_auto: '1' }), '', 'a guess is made again'); assert.equal(visit('privacy-id.html', ['id']), '');
});
const words = (f) => { const window = {}; new Function('window', 'document', read('i18n-ui.js'))(window, {}); new Function('window', 'document', read('i18n-id.js'))(window, {}); return window; };
let W; const id = (t) => { W = W || words(); const p = W.NC_PHRASES[t]; if (p && p.id) return p.id; for (const x of W.NC_PHRASE_PATTERNS) if (x.id && x.re.test(t)) return t.replace(x.re, x.id); return ''; };
/* The words on a page, piece by piece, as the phrase layer sees them. */
const pieces = (f) => read(f).replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, '').split(/<[^>]+>/).map((x) => x.replace(/&mdash;/g, '—').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()).filter(Boolean);
test('R4SITE-12 no page says NovaClip has no server', () => {
  for (const f of ['publish.html', 'study.html']) { const p = pieces(f); assert.ok(!p.some((x) => /no server/i.test(x)), f); }
  for (const [f, start] of [['publish.html', 'NovaClip is a website, and nothing on our server can post'], ['study.html', 'The design this came from has a list of study buddies']]) { const t = pieces(f).find((x) => x.startsWith(start)); assert.ok(t, f); assert.ok(id(t), 'Indonesian: ' + t.slice(0, 40)); assert.ok(W.NC_PHRASES[t].pt); }
});
test('R4SITE-13 the question about counting is asked in every language there is', () => {
  const n = read('nova.js'), at = n.indexOf('const NC_ASK = {'); assert.ok(at > 0); const ask = new Function(n.slice(at, n.indexOf('\n};', at) + 3) + '; return NC_ASK;')();
  const langs = [...new Function('return ' + /const LANGS = (\{[\s\S]*?\n?\});/.exec(n)[1])() ? Object.keys(new Function('return ' + /const LANGS = (\{[\s\S]*?\n?\});/.exec(n)[1])()) : []].filter((l) => l !== 'genz'); assert.ok(langs.length >= 20);
  for (const l of langs) { assert.equal((ask[l] || []).length, 4, l); assert.match(ask[l][0], /Google Analytics/, l); if (l !== 'en') assert.doesNotMatch(ask[l].join(' '), /\b(the|which|never|what)\b/i, l); } assert.equal(new Set(langs.map((l) => ask[l][0])).size, langs.length);
  const show = (l) => { const made = []; const document = { getElementById: (i) => i === 'nccookie' ? null : { addEventListener() {} }, createElement: () => { const e = { setAttribute() {}, style: {} }; made.push(e); return e; }, head: { appendChild() {} }, body: { appendChild() {} } }; const f = n.slice(n.indexOf('function ncCookieBanner() {')); new Function('document', 'lang', 'location', 'NC_EMBED', 'ncConsent', 'ncMayTalk', 'ncSetConsent', 'NC_ASK', f.slice(0, f.indexOf('\n}\n') + 3) + 'ncCookieBanner();')(document, () => l, { pathname: '/tools.html' }, false, () => '', () => true, () => {}, ask); return made[1].innerHTML; };
  for (const l of langs) { const h = show(l); for (const x of ask[l]) assert.ok(h.includes(x), l); assert.match(h, /id="nccookieyes"[\s\S]*id="nccookieno"/); } assert.match(show('ar'), /href="\/privacy\.html"/); assert.match(show('id'), /privacy-id/); assert.match(show('pt'), /privacy-pt/); assert.ok(show('genz').includes(ask.en[0]));
});
test('R4SITE-15 the last English on the Indonesian pages', () => {
  assert.equal(id('Showing 60 of 10.112'), 'Menampilkan 60 dari 10.112'); assert.equal(id('Showing 60 of 10,112'), 'Menampilkan 60 dari 10,112'); assert.equal(id('0 of 11'), '0 dari 11');
  for (const t of ['Nobody has posted a score yet. Be the first.', '100 coins per euro, charged in euros', 'Not set yet.', 'YouTube Terms of Service', 'Google Privacy Policy', 'and the', '. You can take the permission back at any time by signing out here, or on', "Google's permissions page", 'Buy']) assert.ok(id(t), t);
  const long = +/if \(!key \|\| key\.length > (\d+)\) continue;/.exec(read('nova.js'))[1]; for (const f of ['analytics.html', 'publish.html', 'study.html', 'community.html', 'gift.html', 'categories.html']) for (const t of pieces(f)) if (id(t)) assert.ok(t.length <= long, f + ' is in the dictionary and too long to be looked up: ' + t.length);
  assert.ok(!/<h1>The </.test(read('community.html') + read('study.html'))); assert.equal(id('Someone left you') + ' ' + id('a NovaGift'), 'Seseorang memberimu sebuah NovaGift');
  const hero = /\n  hero_line1:"((?:[^"\\]|\\.)*)"/.exec(read('lang/id.js'))[1]; assert.doesNotMatch(hero, /Anda/); assert.match(hero, /channelmu/);
});
test('R4SITE-15 the name on the browser tab is in Indonesian, and goes back', () => {
  const n = read('nova.js'), i = n.indexOf('function ncTitle('); assert.ok(i > 0); id('x'); const document = { title: '' }, api = new Function('document', 'ncLookup', 'ncPatternPhrase', n.slice(n.lastIndexOf('\nlet ncTitleWas', i), n.indexOf('\n}\n', i) + 3) + '; return ncTitle;')(document, (k) => W.NC_PHRASES[k], () => '');
  const turn = (t) => { document.title = t; api('id'); return document.title; };
  for (const f of pages.filter((f) => !/^(privacy|terms|404|offline|app|index)/.test(f))) { const t = /<title[^>]*>([^<]*)/.exec(read(f))[1].replace('&amp;', '&'), left = t.split(' — ').filter((x) => !/^(Nova\w*( AI| Coder| Pro)?|AI|Hype Lab)$/.test(x)); if (left.length) assert.ok(left.every((x) => { const w = id(x); return w && turn(t).includes(w); }), f + ': ' + t); }
  assert.equal(turn('NovaClip — Plans & Pricing'), 'NovaClip — Paket & Harga'); api(''); assert.equal(document.title, 'NovaClip — Plans & Pricing');
  turn('Games — NovaClip'); document.title = 'Typing race — NovaClip'; api('id'); assert.equal(document.title, id('Typing race') + ' — NovaClip'); api(''); assert.equal(document.title, 'Typing race — NovaClip');
});
test('R4SITE-16 the button off the edge of the page is no stop for the keyboard', () => {
  const s = read('nc-float.js'), i = s.indexOf('  function pill() {'), kept = []; const document = { querySelector: () => null, body: { appendChild: (b) => kept.push(b) }, createElement: () => { const b = { style: {}, at: {}, setAttribute(k, v) { b.at[k] = v; } }; return b; } };
  let opened = 0; const b = new Function('document', 'label', 'pick', s.slice(i, s.indexOf('\n  }\n', i) + 4) + '; return pill;')(document, () => 'Mini', () => { opened++; })(); assert.equal(b.tabIndex, -1); assert.equal(b.at['aria-hidden'], 'true'); b.onclick(); assert.equal(opened, 1, 'the menu row still opens it');
});
test('R4SITE-18 a sale is counted at its own price, also in a currency without cents', async () => {
  const s = read('pay-return.html'), sale = async (amount, currency) => { const got = [], ls = { getItem: () => null, setItem() {} }, f = s.slice(s.indexOf('  function count(j) {'), s.indexOf('\n})();', s.indexOf('  function money('))); const window = { gtag: (...a) => got.push(a[2]) }; const api = new Function('localStorage', 'window', 'crypto', 'sid', f + '; return { count: count, money: money };')(ls, window, crypto, 'x'); api.count({ amount, currency, plan: 'p' }); for (let i = 0; i < 200 && !got[0]; i++) await new Promise((ok) => setTimeout(ok, 10)); return [got[0].value, api.money(amount, currency)]; };
  const digits = (x) => x.replace(/[^\d]/g, ''); let r = await sale(1800, 'jpy'); assert.equal(r[0], 1800); assert.equal(digits(r[1]), '1800'); r = await sale(499, 'eur'); assert.equal(r[0], 4.99); assert.equal(digits(r[1]), '499'); r = await sale(8490000, 'idr'); assert.equal(r[0], 84900);
});
test('R4SITE-19 no font rule that the browser throws away', () => {
  const bad = []; for (const f of [...readdirSync(dir).filter((f) => /\.(html|js|jsx|css)$/.test(f)), ...langFiles]) for (const m of read(f).matchAll(/[^-\w]font:\s*[^;'"}{]*\S\s+inherit\s*(?=[;'"}!])/g)) bad.push(f + ' ' + m[0].trim());
  assert.deepEqual(bad, [], 'inherit cannot be the family inside the short form'); assert.match(read('game.html'), /font-weight:600;font-size:14px;line-height:1;font-family:inherit/);
});
test('R4SITE-21 on a phone the Socials bar scrolls away with the page', () => {
  const css = read('theme-teenverse.css'), at = css.search(/@media \(max-width: 767px\) \{[^@]*body\.tv \.tv-nav \{ position: relative/); assert.ok(at > css.indexOf('body.tv .tv-nav { top:'), 'after the rule it overrules'); assert.match(css, /\n\.tv-nav \{\s*position: sticky/, 'on a computer it stays');
});
test('R4SITE-23 the help card keeps the keyboard, closes on Escape and gives the focus back', () => {
  const n = read('nova.js'), i = n.indexOf('function ncCareShow('), f = n.slice(i, n.indexOf('\n}\n', i) + 3); let active; const mk = (name) => ({ name, focus() { active = this; }, setAttribute() {}, style: {}, isConnected: true }), before = mk('field'); active = before;
  const a = mk('a'), b = mk('button'), h = mk('h'), p = mk('p'); let on, gone = false; const el = { ...mk('box'), addEventListener: (k, g) => { assert.equal(k, 'keydown'); on = g; }, querySelector: (q) => ({ a, button: b, h2: h, p }[q]), querySelectorAll: () => [a, b], remove() { gone = true; }, contains: (x) => x === a || x === b };
  const document = { getElementById: () => null, createElement: () => el, body: { appendChild() {} }, get activeElement() { return active; } }; assert.equal(new Function('document', f + '; return ncCareShow;')(document)('id', 'halo'), true); assert.equal(active, a);
  const key = (k, shiftKey) => { let stopped = false; on({ key: k, shiftKey, preventDefault: () => { stopped = true; }, stopPropagation() {} }); return stopped; };
  assert.ok(key('Tab')); assert.equal(active, b); assert.ok(key('Tab')); assert.equal(active, a, 'round again, not to the page behind'); key('Tab', true); assert.equal(active, b); assert.ok(!key('x')); key('Escape'); assert.ok(gone); assert.equal(active, before);
});
test('R4SITE-24 every control says what it is', () => {
  const c = read('crosspost.js'), i = c.indexOf('  function row(site) {'), parts = {}; const document = { createElement: () => ({ dataset: {}, set innerHTML(h) { this.h = h; }, querySelector(q) { return parts[q] = parts[q] || { at: {}, setAttribute(k, v) { this.at[k] = v; } }; } }) };
  new Function('document', c.slice(i, c.indexOf('\n  }\n', i) + 4) + '; return row;')(document)({ id: 'ig', name: 'Instagram', note: '' }); assert.match(parts['.xp-text'].at['aria-label'] || '', /Instagram/); assert.match(parts['.xp-done'].at['aria-label'] || '', /Instagram/); assert.ok(id(parts['.xp-text'].at['aria-label'])); assert.ok(id(parts['.xp-done'].at['aria-label']));
  assert.match(read('teenverse.js'), /id='tvBrand' type='button' aria-label='[^']+'/); const e = read('editor.html'); assert.match(e, /type:"range","aria-label":"Timeline zoom",min:8,max:400/); assert.match(e, /onClick:\(\)=>t\(o\.id\),title:o\.label,"aria-label":o\.label,className:`flex items-center gap-1\.5 rounded-lg/); assert.ok(id('Zoom'));
});
test('R4SITE-25 a printed policy has no buttons on it', () => {
  for (const f of ['privacy.html', 'privacy-id.html', 'privacy-pt.html', 'terms.html', 'terms-id.html']) { const s = read(f), p = s.slice(s.indexOf('@media print')).split('display:none')[0]; for (const x of ['#ncbar', '#ncpts', '#nchq-btn', '#nccookie', '#ncgear', '#ncguidebtn', '#ncaskbtn']) assert.ok(p.includes(x), f + ' ' + x); assert.ok(!p.includes('#nc-consent')); }
});
test('R4SITE-26 small faults', () => {
  assert.doesNotMatch(read('tools.html'), /document\.title = [^\n]*NovaTools/); assert.ok(id('Tools') && id('10,000 free online tools'));
  assert.doesNotMatch(read('index.html'), /<a [^>]*><button/); assert.equal((read('index.html').match(/<a [^>]*class='btn-primary'/g) || []).length, 3); for (const f of pages) assert.doesNotMatch(read(f), /user-scalable=no|maximum-scale=1\b/, f);
  const LG = 'zh hi es ar fr bn pt ru ur id de ja tr ko fa uk it pl vi'.split(' ');
  for (const [f, n] of [['404.html', 8], ['offline.html', 5]]) {
    const run = (stored, languages) => { const s = read(f), els = {}, el = (k) => els[k] = els[k] || { textContent: 'EN', getAttribute: () => k, setAttribute() {} }, keys = [...s.matchAll(/data-w='(\w+)'/g)].map((m) => m[1]), document = { documentElement: { lang: 'en' }, querySelectorAll: (q) => q === 'p' ? [el('p0'), el('p1')] : keys.map(el), querySelector: (q) => el(q) }; const code = [...s.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1]; new Function('document', 'localStorage', 'navigator', code)(document, { getItem: (k) => k === 'nc_lang' ? stored : null }, { languages, language: languages[0] }); return { lang: document.documentElement.lang, said: Object.values(els).filter((x) => x.textContent !== 'EN' && x.textContent) }; };
    for (const l of LG) { const r = run(l, ['en']); assert.equal(r.lang, l, f); assert.equal(r.said.length, n, f + ' ' + l); } assert.equal(run(null, ['id-ID']).lang, 'id', f + ': the browser\'s language when none is stored'); assert.equal(run(null, ['in']).lang, 'id'); assert.equal(run('en', ['id']).lang, 'en', 'English was chosen'); assert.equal(run(null, ['ca', 'es']).lang, 'es');
  }
});
test('R4SITE-22 words that were white or pale on a light page take the page\'s own colour', () => {
  assert.doesNotMatch(read('teenverse.js'), /color:#fff/); assert.equal((read('theme-teenverse.css').match(/--tv-ink:/g) || []).length, 2); for (const f of ['privacy.html', 'terms.html', 'privacy-id.html', 'privacy-pt.html', 'terms-id.html']) assert.match(read(f), /html\[data-theme="light"\] a \{ color:#00667A; \}/, f);
});
test('R4SITE-22 the small grey words of the typing game are dark enough on a light page', () => assert.match(read('typing.html'), /html\[data-theme="light"\] #root :is\(\.muted, footer \*\) \{ color: #56617A; \}/));
test('R4SITE-22 the veil under the words of the home page is light in the light theme', () => {
  assert.match(read('index.html'), /html\[data-theme="light"\] #stars\{background:rgba\(245,247,251,\.82\)\}/); assert.match(read('academy.html'), /html\[data-theme="light"\] \.ac-wrap \.grad \{/);
});
