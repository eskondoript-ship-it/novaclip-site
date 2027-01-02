/* The nine points of the review of 30 December 2026. Each one has a control: a
   case that must still come out the old way, so a check that stopped looking
   at anything cannot pass. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { whole } from './helpers/lang.mjs';
import vm from 'node:vm';
const dir = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, 'not found: ' + a); return s.slice(i, s.indexOf(b, i) + b.length); };
const nova = read('nova.js'), table = (n) => vm.runInNewContext('(' + cut(nova, '\nconst ' + n + ' = {', '\n};').replace('\nconst ' + n + ' = ', '').replace(/;$/, '') + ')');
const T = whole(Object.assign({}, ...['T', 'TR_T', 'PR_T', 'PAR_T', 'UI_T'].map(table)));   /* English from nova.js, the other nineteen from lang/ */
const flat = (s) => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('1 no page asks for a password, recovery code or PIN by email', () => {
  const asks = /email us (with )?your code|berisi kodemu|envia-nos o teu c[oó]digo/i;
  assert.ok(asks.test('email us your code and ask'), 'control');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) assert.ok(!asks.test(flat(read(f))), f);
  for (const f of ['privacy.html', 'privacy-id.html']) {
    const s = read(f), i = s.indexOf(f === 'privacy.html' ? '<h2>Your choices' : '<h2>Pilihanmu'), part = s.slice(i, s.indexOf('</ul>', i));
    assert.match(part, /profile\.html/, f); assert.match(part, /recovery code|kode pemulihan/, f);
  }
  assert.match(read('report.html'), /Never write a password, a recovery code or a PIN here/);
});

test('2 the email code claims an open mailbox and nothing about who opened it', () => {
  assert.equal(Object.keys(T.par_setup_note).length, 20);
  assert.ok(!/really you|not your child/i.test(T.par_setup_note.en + read('parent.html')));
  assert.ok(read('parent.html').includes(T.par_setup_note.en));
});

test('3 from sixteen the dashboard counts the questions and does not show them', () => {
  const rule = cut(nova, '  window.ncControlsRelaxed = function () {', '\n  };');
  const relaxed = (store) => { const w = {}; new Function('window', 'localStorage', 'ncAge', rule)(w, { getItem: (k) => store[k] ?? null }, () => parseInt(store.nc_user_age || '0')); return w.ncControlsRelaxed(); };
  const year = 31557600000, set = (y) => JSON.stringify({ at: Date.now() - y * year - 1000 });
  assert.equal(relaxed({ nc_user_age: '15' }), false, 'control: under sixteen is still shown');
  assert.equal(relaxed({ nc_user_age: '16' }), true);
  assert.equal(relaxed({ nc_user_age: '18', nc_kid_age: '14', nc_parent_profile: set(0) }), false, 'the parent said fourteen');
  assert.equal(relaxed({ nc_user_age: '15', nc_kid_age: '14', nc_parent_profile: set(2) }), true, 'and two years went by');
  assert.equal(relaxed({ nc_user_age: '15', nc_kid_age: '17' }), true);
  /* the lines of parent.html that print them, run */
  const draw = cut(read('parent.html'), 'function aiAsked(hist) {', '\n}') + '\n' + cut(read('parent.html'), "  const hist = JSON.parse(localStorage.getItem('nc_history')", "'No AI chats yet on this device.';");
  const show = (quiet) => {
    const el = {}, d = { getElementById: (id) => el[id] ||= {} }, h = { Math: [['my secret question', 'x']] };
    new Function('localStorage', 'document', 'window', 'tr', draw)({ getItem: (k) => k === 'nc_history' ? JSON.stringify(h) : null }, d, { ncEscape: String, ncControlsRelaxed: () => quiet }, (k) => T[k].en);
    return el;
  };
  assert.match(show(false).actlog.innerHTML, /my secret question/, 'control');
  assert.ok(!show(true).actlog.innerHTML.includes('secret')); assert.equal(show(true).s_chats.textContent, 1);
  /* and the server never holds them, so there is nothing to ask it for */
  assert.match(cut(read('leaderboard-worker.js'), 'const NOT_FROM_THE_PAGE', '];'), /'nc_history'/);
  for (const l of Object.keys(T.f_chats)) assert.match(T.f_chats[l], /16|১৬|۱۶/, l);
  assert.ok(read('pricing.html').includes(T.f_chats.en));
});

test('4 the Clipper says the hours it really watches, and that it does not cut', () => {
  const c = read('clipper.js'), n = (k) => +c.match(new RegExp(k + '\\s*=\\s*(\\d+)'))[1];
  assert.equal(n('MAX_PASSES') * n('WINDOW') / 3600, 6); assert.equal(n('HARD_PASSES') * n('WINDOW') / 3600, 12);
  assert.match(T.st_clipper_p.en, /first six hours/); assert.match(T.st_clipper_p.en, /up to twelve/); assert.match(T.st_clipper_p.en, /you make the cuts yourself/);
  assert.ok(!/two hours/.test(T.st_clipper_p.en + T.w_clipper.en)); assert.ok(!('st_clip_long' in T));
  assert.ok(!/into short clips ready/.test(read('start.html')));
});

test('5 a trend names its own article, with the date the search gave', async () => {
  const s = read('trends-nav.js');
  const w = {}; new Function('w', 'nowLang', 'navigator', cut(s, '  function usa()', "\n  function sourceLink").replace(/\n  function sourceLink$/, '') + ';w.matched=matched;w.plainWord=plainWord;w.sourceDate=sourceDate;')(w, () => 'en', { language: 'pt-PT' });
  const list = [{ uri: 'https://www.example.com/leeds?utm=1', title: 'Leeds', date: '2026-12-28' }, { uri: 'https://nfl.example/x', title: 'NFL' }];
  assert.deepEqual(w.matched(['https://example.com/leeds/'], list).map((x) => x.title), ['Leeds'], 'control');
  assert.deepEqual(w.matched(['https://made-up.example/'], list), []); assert.deepEqual(w.matched(undefined, list), []);
  assert.equal(w.plainWord('Football'), 'football soccer'); assert.equal(w.plainWord('american football'), 'american football');
  assert.match(w.sourceDate('2026-12-28'), /28/); assert.equal(w.sourceDate('3 days ago'), '3 days ago'); assert.equal(w.sourceDate(''), '');
  const ai = read('ai-worker.js'), o = {};
  new Function('o', cut(ai, 'function hitDate', '\n}') + cut(ai, 'function withSources', '\n}') + ';o.d=hitDate;o.w=withSources')(o);
  assert.equal(o.d('2026-12-28T10:00:00'), '2026-12-28'); assert.equal(o.d(undefined), '');
  assert.equal(JSON.parse(o.w('{}', [{ uri: 'u', title: 't', date: '2026-12-28' }])).groundingMetadata.groundingChunks[0].web.date, '2026-12-28');
  assert.match(T.ts_found_sub.en, /estimate/);
});

test('6 and 7 the links go where they say', () => {
  assert.match(read('trends-nav.js'), /h === '\/voice'\) wantVoice = true/); assert.match(read('editor-voice.js'), /\[\?&\]voice=1/);
  const h = read('index.html'), to = [...h.matchAll(/<a href='([^']+)'[^>]*data-t='startchannel'/g)].map((m) => m[1]);
  assert.deepEqual(to, ['start.html', 'start.html']);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.html'))) assert.ok(!/<a href='analytics\.html'[^>]*data-t='studio'/.test(read(f)), f);
  assert.match(h, /<a href='analytics\.html' data-t='analytics'/, 'control');
});

test('8 every sentence of Start here and the report page is there in Portuguese', () => {
  const w = {}; new Function('window', read('i18n-ui.js'))(w);
  const all = { ...table('P'), ...w.NC_PHRASES };
  const same = new Set(['NovaFlap', 'NovaGift', '?', '1', '2', '3', 'findahelpline.com', 'novacliptools@gmail.com']);
  assert.ok(!all['A sentence nobody translated'], 'control');
  let n = 0;
  for (const f of ['start.html', 'report.html']) {
    const s = read(f), b = s.slice(s.indexOf("<div class='wrap'>")).replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, '');
    for (const m of b.matchAll(/>([^<]+)</g)) { const t = m[1].trim().replace(/\s+/g, ' ').replace(/&#39;/g, "'").replace(/&larr;/g, '←'); if (!/[a-z]/i.test(t) || same.has(t)) continue; n++; assert.ok(all[t] && all[t].pt, f + ': ' + t); }
  }
  assert.ok(n > 90, String(n));
});

test('9 one story about adverts, the camera and the PIN', () => {
  for (const k of ['par_sub', 'par_ads', 'par_ads_s', 'par_ads_p']) { assert.equal(Object.keys(T[k]).length, 20, k); assert.ok(read('parent.html').includes(T[k].en), k); }
  assert.ok(!/[Ss]ponsored offers|only place ads exist/.test(read('parent.html') + T.par_ads_p.en + T.par_ads_s.en));
  const p = flat(read('privacy.html'));
  assert.match(p, /no advertising/, 'control'); assert.ok(!/hashed parent PIN|Nothing the camera or microphone sees is uploaded|None of it is uploaded/.test(p));
  assert.match(p, /four still pictures/); assert.match(p, /The PIN itself is not kept here/);
  /* the browser really does not keep it */
  assert.ok(!/setItem\('nc_parent_pin/.test(nova + read('parent.html')));
});

test('8: the whole privacy page exists in Portuguese, and has not drifted from the English', () => {
  const bare = (f) => read(f).replace(/<!--[\s\S]*?-->/g, ''), n = (s, t) => s.split(new RegExp('<' + t + '[ >]')).length - 1;
  const en = bare('privacy.html'), pt = bare('privacy-pt.html');
  assert.ok(n(en, 'td') > 100, 'control: the English table is found');
  for (const t of ['h2', 'li', 'tr', 'td']) assert.equal(n(pt, t), n(en, t), t);
  for (const w of ['2 de janeiro de 2027', 'Nunca envies a ninguém uma palavra-passe, um código de recuperação ou um PIN parental', 'quatro imagens paradas', 'Não prova quem essa pessoa é', 'versão em inglês que|vale a versão em inglês']) assert.match(pt, new RegExp(w), w);
  for (const w of ['Press ', 'Our Cloudflare', 'The same worker', 'your browser', 'We do not']) { assert.ok(!pt.includes(w), 'still English: ' + w); }
  assert.ok(en.includes('The same worker'), 'control');
});
