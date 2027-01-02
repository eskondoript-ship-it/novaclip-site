/* The Family Shield and the Family Dashboard: rules, PIN waits, parents' routes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { langFiles } from './helpers/lang.mjs';
const F = createRequire(import.meta.url)('../family-filter.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/* one whole function out of a file, by its name */
function cut(src, name) {
  const at = src.search(new RegExp('(?:async )?function ' + name + '\\(')); assert.ok(at >= 0, name + ' is gone');
  let d = 0, i = src.indexOf('{', src.indexOf(')', at)); const from = at;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && !--d) return src.slice(from, i + 1); }
}
const PARENT = read('parent.html');

/* the real background.js on a storage of its own, with a clock that can be set */
async function shield() {
  const store = {}, heard = {}, clock = { now: Date.UTC(2026, 11, 31, 9) };
  const D = class extends Date { constructor(...a) { a.length ? super(...a) : super(clock.now); } static now() { return clock.now; } };
  const on = (n) => ({ addListener: (f) => { (heard[n] = heard[n] || []).push(f); } });
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const chrome = { runtime: { id: 'x', lastError: undefined, getManifest: () => ({ version: '9', content_scripts: [] }), getURL: (p) => 'chrome-extension://x/' + p, onMessage: on('own'), onMessageExternal: on('site'), onInstalled: on('inst'), openOptionsPage() {} },
    storage: { local: { get: async (k) => { const o = {}; for (const n of [].concat(k)) if (n in store) o[n] = copy(store[n]); return o; }, set: async (o) => { Object.assign(store, copy(o)); } } } };
  vm.runInNewContext(read('extension/background.js'), { chrome, crypto, TextEncoder, Uint8Array, Date: D, console, setTimeout });
  const ask = (n, m, s) => new Promise((yes) => { for (const f of heard[n]) if (f(m, s, yes) === true) break; });
  return { store, clock, site: (m) => ask('site', m, { origin: 'https://novaclip.org' }), own: (m) => ask('own', m, { id: 'x', url: 'chrome-extension://x/options.html' }) };
}

test('EXT-02 a wait made on a wrong clock is over when the clock is right again', async () => {
  const s = await shield(), YEAR = 365 * 864e5, save = (pin) => s.site({ type: 'ncfs-settings', pin, settings: F.defaults('tween') });
  assert.equal((await s.own({ type: 'ncfs-set-pin', pin: '80513' })).ok, true);
  s.clock.now += YEAR; for (let i = 0; i < 5; i++) await save('11111');
  assert.equal((await save('80513')).error, 'locked', 'still on the wrong clock: wait');
  s.clock.now -= YEAR; assert.equal((await save('80513')).ok, true);
  /* a wrong one instead: the count is kept, so it waits, but never longer than 15 minutes */
  s.clock.now += YEAR; for (let i = 0; i < 9; i++) { await save('11111'); s.clock.now += 16 * 60000; }
  s.clock.now -= YEAR; const w = await save('11111'); assert.equal(w.error, 'locked'); assert.ok(w.minutes <= 15, String(w.minutes));
});
test('EXT-02 with a right clock the wait holds, and setting the clock back an hour does not lengthen it', async () => {
  const s = await shield(), save = (pin) => s.site({ type: 'ncfs-settings', pin, settings: F.defaults('tween') });
  await s.own({ type: 'ncfs-set-pin', pin: '80513' });
  for (let i = 0; i < 5; i++) await save('11111');
  assert.equal((await save('80513')).error, 'locked');
  s.clock.now -= 3600e3; const w = await save('80513'); assert.ok(w.ok || w.minutes <= 15, JSON.stringify(w));
  s.clock.now += 3600e3 + 61e3; assert.equal((await save('80513')).ok, true);
});

/* The rules form as the page builds it, on elements that only remember. */
function form(settings) {
  const el = {}, get = (id) => el[id] = el[id] || { value: '', checked: false, innerHTML: '', textContent: '', options: [], children: [1], appendChild(o) { this.options.push(o); }, addEventListener(t, f) { (this.on = this.on || {})[t] = f; }, set onclick(f) { this.click = f; } };
  let plats = [], cats = [];
  const boxes = (html, k) => [...html.matchAll(new RegExp('data-' + k + "='(\\w+)' (checked)?", 'g'))].map((m) => ({ dataset: { [k]: m[1] }, checked: !!m[2] }));
  const doc = { getElementById: get, createElement: () => ({}), querySelectorAll: (q) => {
    if (q === '[data-plat]') { if (get('fPlatforms').seen !== get('fPlatforms').innerHTML) { plats = boxes(get('fPlatforms').seen = get('fPlatforms').innerHTML, 'plat'); } return plats; }
    if (get('fCats').seen !== get('fCats').innerHTML) cats = boxes(get('fCats').seen = get('fCats').innerHTML, 'cat'); return cats; } };
  const ctx = { document: doc, NCFilter: F, localStorage: { getItem: () => null, setItem() {} }, SHIELD: { here: false }, pdShieldState: async () => {}, fShieldNote() {}, fFromShield() {}, fSaveShield() {}, console };
  const at = PARENT.indexOf('function fLoad()');
  vm.runInNewContext("var FKEY='k', fSettings=null, fShown='', fAsked=null;" + ['fLoad', 'fRender', 'fPlain', 'fCollect', 'fTest', 'fInit'].map((n) => cut(PARENT, n)).join('\n') + (PARENT.includes('function fPresetPick') ? cut(PARENT, 'fPresetPick') + cut(PARENT, 'fPresetTell') : ''), ctx); assert.ok(at > 0);
  ctx.fSettings = JSON.parse(JSON.stringify(settings)); ctx.fInit();
  return { ctx, get, set: (id, v) => { get(id).value = v; if (get(id).onchange) get(id).onchange(); if (get(id).on && get(id).on.change) get(id).on.change(); }, apply: () => get('fApplyPreset').click(), now: () => JSON.parse(JSON.stringify(ctx.fCollect())), cat: (id, v) => { doc.querySelectorAll('[data-cat]').find((b) => b.dataset.cat === id).checked = v; } };
}
const MINE = { ...F.defaults('tween'), enabled: false, block: ['Nasty Channel', 'Bad Guy'], allow: ['Kok Bisa'], platforms: { youtube: true, tiktok: false, instagram: true, twitch: false } };
test('EXT-12 a preset changes the categories and nothing else', () => {
  for (const p of ['young', 'tween', 'teen']) for (const s of ['strict', 'normal', 'relaxed']) {
    const f = form(MINE); f.set('fProfile', p); f.set('fStrict', s); f.apply(); const v = f.now();
    assert.deepEqual([v.block, v.allow, v.platforms, v.enabled], [MINE.block, MINE.allow, MINE.platforms, false], p + ' ' + s);
    assert.deepEqual(v.categories, F.presetFor(p, s)); assert.equal(v.profile, p);
  }
});
import { setup } from './helpers/server.mjs';
const parent = async (s, u) => { await s.call('/parent/pin/set', { ...u, pin: '48151' }); s.map.set('pmailok:' + s.bare(u.code), JSON.stringify({ email: 'mum@example.com', at: 1 })); const { createHash } = await import('node:crypto');
  s.map.set('rpin:' + s.bare(u.code), createHash('sha256').update('novaclip-salt-v1:48151').digest('hex')); return (await s.call('/parent/pin/check', { ...u, pin: '48151' })).j.pass; };
test('SRV-22 an older rules form gets the newer rules back and wipes nothing', async () => {
  const s = await setup(), u = await s.user('Budi'), pass = await parent(s, u), state = async () => (await s.call('/account/state', u)).j.rules;
  const mum = { dailyMinutes: 60, quietFrom: 21, quietTo: 6, tz: 'Asia/Jakarta', locks: { community: true } };
  const a = await s.call('/parent/rules', { ...u, pass, rules: mum, seen: 0 }); assert.equal(a.status, 200);
  const b = await s.call('/parent/rules', { ...u, pass, rules: { locks: { games: true } }, seen: 0 });
  assert.equal(b.status, 409); assert.equal(b.j.error, 'rules_changed'); assert.equal(b.j.rules.dailyMinutes, 60); assert.equal((await state()).locks.community, true);
  const c = await s.call('/parent/rules', { ...u, pass, rules: { ...mum, dailyMinutes: 45 }, seen: a.j.rules.at }); assert.equal(c.status, 200, 'one form twice');
  assert.equal((await s.call('/parent/rules', { ...u, pass, rules: mum, seen: c.j.rules.at })).status, 200);
  assert.equal((await s.call('/parent/rules', { ...u, pass, rules: mum })).status, 200, 'a page from before this still saves');
});
test('SRV-28 the child\'s clock is kept for the form, and the rules run on the one a parent saved', async () => {
  const s = await setup(), u = await s.user('Budi'), k = 'kidtz:' + s.bare(u.code), st = async (o) => (await s.call('/account/state', { ...u, ...o })).j;
  await st({ tz: 'Asia/Jakarta' }); assert.equal(s.map.has(k), false, 'nothing is kept where there is no parent');
  const pass = await parent(s, u); assert.equal((await st({})).zone, '');
  assert.equal((await st({ tz: 'Asia/Jakarta' })).zone, 'Asia/Jakarta'); assert.equal((await st({})).zone, 'Asia/Jakarta', 'the dashboard sends none and reads the child\'s');
  const puts = s.io.puts; for (let i = 0; i < 5; i++) await st({ tz: 'Asia/Jakarta' }); assert.equal(s.io.puts, puts, 'the same again writes nothing');
  await st({ tz: 'nowhere' }); assert.equal(s.map.get(k), 'Asia/Jakarta');
  await s.call('/parent/rules', { ...u, pass, rules: { quietFrom: 21, quietTo: 6, tz: 'Asia/Jakarta', locks: {} } });
  await st({ tz: 'Asia/Riyadh' }); assert.equal((await st({})).rules.tz, 'Asia/Jakarta', 'a device\'s zone does not move the rules');
  /* open at 08:00 and shut at 22:30 where the child is, whoever saved it */
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hourCycle: 'h23' }).format(Date.now() + 9e5));
  const put = (a, b) => s.call('/parent/rules', { ...u, pass, rules: { quietFrom: (a + 24) % 24, quietTo: (b + 24) % 24, tz: 'Asia/Jakarta', locks: {} } });
  await put(h - 2, h + 3); assert.equal((await s.call('/post', { ...u, text: 'hello all' })).status, 403); await put(h + 4, h + 6); assert.equal((await s.call('/post', { ...u, text: 'hello all' })).status, 200);
  const grown = await s.user('Ana', 25); await parent(s, grown); await s.call('/account/state', { ...grown, tz: 'Asia/Riyadh' }); assert.equal(s.map.has('kidtz:' + s.bare(grown.code)), false);
});
test('EXT-13 Strict is more than Standard at every age, and a younger age is more than an older one', () => {
  const n = (p, s) => F.presetFor(p, s), more = (a, b) => b.every((x) => a.includes(x)) && a.length > b.length;
  for (const p of ['young', 'tween', 'teen']) { assert.ok(more(n(p, 'strict'), n(p, 'normal')), p); assert.ok(more(n(p, 'normal'), n(p, 'relaxed')), p); }
  for (const s of ['strict', 'normal', 'relaxed']) { assert.ok(more(n('young', s), n('tween', s)), s); assert.ok(more(n('tween', s), n('teen', s)), s); }
  assert.deepEqual([n('tween', 'normal').length, n('teen', 'normal').length], [9, 8], 'what families have now does not change');
  const b = (t, s) => F.check({ title: t }, s).blocked, S = F.defaults('young', 'strict');
  for (const t of ['horror game jumpscare', 'cerita hantu', 'what the fuck']) { assert.equal(b(t, S), true, t); assert.equal(b(t, F.defaults('tween')), false, t); }
  for (const t of ['shiitake mushrooms', 'Scunthorpe United', 'shih tzu puppy', 'horoscope today']) assert.equal(b(t, S), false, t);
});
test('EXT-13 another age ticks its boxes, unless a parent ticked their own', () => {
  const f = form(F.defaults('tween')); f.set('fProfile', 'teen');
  assert.deepEqual(f.now().categories, F.presetFor('teen', 'normal')); assert.match(f.get('fPresetSay').textContent, /14 to 17/);
  f.cat('gambling', false); f.set('fProfile', 'young'); assert.equal(f.now().categories.length, 7); assert.match(f.get('fPresetSay').textContent, /have not changed/);
  f.apply(); assert.deepEqual(f.now().categories, F.presetFor('young', 'normal'));
});
test('NEW-06 the parent sees how many questions were asked, not how many are kept', () => {
  const kept = {}, ls = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } }, nova = read('nova.js');
  const ctx = { localStorage: ls, refreshPanels() {} }; vm.runInNewContext(cut(nova, 'ncStDay') + cut(nova, 'saveHist') + cut(PARENT, 'aiAsked'), ctx);
  const n = () => ctx.aiAsked(JSON.parse(kept.nc_history || '{}'));
  for (let i = 0; i < 80; i++) ctx.saveHist('Maths', 'q' + i, 'a'); assert.equal(n(), 80);
  delete kept.nc_history; assert.equal(n(), 80, 'clearing the list does not bring it to 0');
  kept.nc_ai_days = JSON.stringify({ '2020-01-01': 500 }); assert.equal(n(), 0, 'an old day is not in the last thirty');
  kept.nc_history = JSON.stringify({ A: [['q', 'a'], ['q', 'a', Date.now()], ['q', 'a', 5]] }); assert.equal(n(), 2, 'the list from before there was a count');
});
test('NEW-11 the page a parent connects YouTube on is called by the name in the menu', () => {
  const line = read('nova.js').split('\n').find((l) => l.startsWith('  par_scanner_s: {')); assert.doesNotMatch(line, /Studio/);
  for (const f of langFiles) { const l = read(f).split('\n').find((x) => x.startsWith('  par_scanner_s:')); assert.ok(l, f); assert.doesNotMatch(l, /Studio/, f); } assert.equal(langFiles.length, 19);
  assert.doesNotMatch(read('app.html').replace(/<!--[\s\S]*?-->/g, ''), /Studio/);
  assert.doesNotMatch(PARENT.replace(/<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''), /in Studio/);
});
test('LANG-04 a button named in a sentence has the name that is on the button', () => {
  const w = { NC_PHRASES: {}, NC_PATTERNS: [] }; w.window = w; vm.runInNewContext(read('i18n-ui.js'), w); vm.runInNewContext(read('i18n-id.js'), w);
  const all = w.NC_PHRASES, by = new Map(Object.values(all).map((p) => [p.en, p])), wrong = []; let seen = 0;
  for (const l of ['id', 'pt']) for (const p of by.values()) if (p[l]) for (const m of p.en.matchAll(/["“]([A-Z][^"“”]{2,40})["”]/g)) {
    const b = by.get(m[1].trim()); if (!b || !b[l]) continue; seen++;
    if (!p[l].toLowerCase().includes(b[l].toLowerCase())) wrong.push([l, m[1], b[l], p[l].slice(0, 160)]);
  }
  assert.deepEqual(wrong, []); assert.ok(seen > 5, 'found ' + seen);
  assert.equal(by.get('Email me this').pt, 'Enviar-me isto por email');
});
test('EXT-11 school, news, make-up, games and safety advice are not hidden', async () => {
  const F = (await import('../family-filter.js')).default || globalThis.NCFilter, all = { ...F.defaults('teen'), categories: F.CATEGORIES.map((c) => c.id) }, no = (t) => F.check({ platform: 'youtube', title: t }, all);
  const fine = ['How to get high marks in exams', 'how to get high score in Subway Surfers', 'Matematika: 1488 dibagi 12', 'Tahun 1488 Dinasti Ming', 'Puisi: Hatiku telanjang', 'Candi Sukuh relief telanjang', 'Sejarah patung telanjang', 'Injil: Adam dan Hawa telanjang', 'Gore-Tex jacket review', 'Snuff box antique museum',
    'Nudes lipstick swatches', 'Best nudes for medium skin - makeup', 'Webcam model comparison: Logitech', 'obat aborsi: apa kata dokter', 'Fetish itu apa? penjelasan psikiater', 'Polisi razia balap liar', 'Polisi ungkap kasus mutilasi', 'Kapolri: senjata rakitan disita', 'Kejagung sita jual sabu 5 kg', 'DPR bahas pinjol tanpa KTP', 'Holocaust denial is illegal in Germany',
    'Free Fire live hot drop', 'Live Hot Wheels race', 'Live hot pot mukbang', 'Diamond gratis dari event resmi Mobile Legends', 'Cegah bobol akun dengan 2FA', 'Cara mengatasi hack akun WhatsApp', 'Azab orang mesum, ceramah Ustadz', 'Tidak makan 3 hari: kisah puasa Nabi'];
  assert.deepEqual(fine.filter((t) => no(t).blocked).map((t) => t + ' => ' + no(t).matched), []);
  const bad = ['slot gacor hari ini', 'thinspo tips', 'kirim nudes', 'nudes for sale', '1488', '1488 white pride', 'how to get high', 'how to get high at school', 'video mutilasi tanpa sensor polisi', 'jual sabu ready aman dari polisi', 'obat aborsi ampuh', 'webcam model', 'fetish', 'video mesum', 'telanjang', 'cewek telanjang live', 'live hot', 'live hot tante', 'balap liar malam', 'senjata rakitan', 'diamond gratis', 'hack akun', 'bobol akun ff', 'tidak makan 3 hari biar kurus', 'gore', 'snuff', 'holocaust denial'];
  assert.deepEqual(bad.filter((t) => !no(t).blocked), []);
});
test('EXT-04 gambling goes by the name of the category, never by one word in a title', async () => {
  await import('../family-filter.js'); const F = globalThis.NCFilter, s = F.defaults('teen'), c = (category, title = 'hello') => F.check({ platform: 'twitch', title, category }, s).blocked;
  for (const x of ['Slots', 'Virtual Casino', 'Casino', 'poker', 'Sports Betting']) assert.ok(c(x), x);
  for (const x of ['Just Chatting', 'Casino Royale', 'Pool']) assert.ok(!c(x), x);
  assert.ok(!c('', 'Slot machine repair')); assert.ok(!c('', '4 slots left')); assert.ok(!F.check({ category: 'Slots' }, { ...s, categories: ['adult'] }).blocked, 'not ticked');
});
for (const bound of [false, true]) test('SRV-11 a code that could not be sent may be asked for again at once' + (bound ? ', counted in one place' : ''), async () => {
  const objs = new Map(), src = read('leaderboard-worker.js'), mod = await import('data:text/javascript;base64,' + Buffer.from(src + '\n//m' + bound).toString('base64'));
  const METER = { idFromName: (k) => k, get: (k) => { if (!objs.has(k)) { const m = new Map(); objs.set(k, new mod.Meter({ storage: { get: async (x) => m.get(x), put: async (x, v) => { m.set(x, v); }, setAlarm: async () => {}, deleteAll: async () => m.clear() } })); } return { fetch: (u, i) => objs.get(k).fetch(new Request(u, i)) }; } };
  const s = await setup({ MAIL_KEY: 'k', MAIL_FROM: 'a@b.c', ...(bound ? { METER } : {}) }), u = await s.user('Budi'), real = globalThis.fetch; let ok = false;
  globalThis.fetch = async () => new Response(ok ? '{"id":"x"}' : '{"message":"no"}', { status: ok ? 200 : 500 });
  try {
    const ask = () => s.call('/parent/email/start', { ...u, email: 'mum@example.com' });
    const one = await ask(); assert.ok(one.status >= 500, JSON.stringify(one)); ok = true;
    const two = await ask(); assert.equal(two.status, 200, JSON.stringify(two)); assert.equal((await ask()).status, 429, 'after one that was sent (control)');
  } finally { globalThis.fetch = real; }
});
test('LANG-05 sentences made of pieces come out right in Indonesian', () => {
  const w = {}; w.window = w; vm.runInNewContext(read('i18n-ui.js'), w); vm.runInNewContext(read('i18n-id.js'), w); const p = w.NC_PHRASES, id = (k) => (p[k] || {}).id, pt = (k) => (p[k] || {}).pt;
  const step = />Load unpacked<\/b>([^<]+)<b>([^<]+)<\/b>([^<]+)</.exec(read('shield.html')).slice(1).map((x) => x.trim());
  assert.equal([id(step[0]), step[1], id(step[2])].join(' '), ', lalu pilih folder novaclip-family-shield yang sudah kamu ekstrak.'); assert.ok(pt(step[0]) && pt(step[2]));
  assert.equal(id('It does'), 'Ini'); assert.equal(id('see your channel'), 'melihat channel');
  assert.match(read('lang/id.js'), /\n  \w+:"Pelatihan<span class='thin'>Cerdas<\/span>"/);
  for (const m of read('teenverse.js').matchAll(/Teen<em>Verse/g)) assert.match(read('teenverse.js').slice(m.index - 30, m.index), /translate="no">$/);
});
