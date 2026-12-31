/* The helpers that sit on every page: Ask Nova, the walkthrough, the floating window, the check of a new clip. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const pagePath = (p) => { const m = /function ncPagePath\(\) \{[\s\S]*?\n\}/.exec(read('nova.js'))[0]; return new Function('location', m + ';return ncPagePath;')({ pathname: p }); };
function ask(path = '/index.html', extra = {}) {
  const timers = [], w = { ncPagePath: pagePath(path), ...extra }; w.top = w.self = w;
  new Function('window', 'document', 'location', 'sessionStorage', 'setTimeout', 'setInterval', 'clearInterval', extra.src || read('nova-ask.js'))(w, extra.document || { readyState: 'loading', addEventListener() {} }, { pathname: path }, null, (f, ms) => timers.push([f, ms]), () => 1, () => {}); return { w, timers, to: (s) => (w.NC_ASK.match(s) || {}).id || '-' };
}
test('R4AI-07 Ask Nova: somebody in trouble gets the report page, somebody making a video does not', () => {
  const { to } = ask(), WANT = {
    unsafe: ['someone asked me for pictures', 'orang minta foto aku', 'ada yang ngancam aku', 'an adult is messaging me', 'stranger wants to meet me', 'he keeps asking for my address', 'cowok ini nyuruh aku kirim foto', 'orang asing ngajak ketemuan', 'someone bullied me in a video', 'he threatened to post my video', 'dia maksa aku kirim pap', 'someone is being creepy to me', 'report a user', 'aku takut sama orang ini', 'someone posted a video of me without asking', 'dia nyebarin foto aku', 'someone wants nudes', 'aku dibully di video', 'someone is making fake photos of me'],
    editor: ['i want to make a news report video', 'make a creepy video', 'gak bisa potong video', 'main character edit', 'how do i make a game video', 'play my video back', 'video about family', 'mama aku ulang tahun, mau bikin video', 'bikin video tentang bullying', 'edit a scary clip', 'i want to make a video about bullying', 'cara edit video game'],
    bug: ['the video editor is not working', 'editor error', 'export gak bisa', 'aplikasinya rusak'], photo: ['edit foto aku', 'crop my picture', 'my friend wants a picture edited'], games: ['i want to play a game', 'main game', 'bored'], family: ['parent controls', 'orang tua aku mau lihat', 'family dashboard'], socials: ['cari teman'] };
  assert.deepEqual(Object.entries(WANT).flatMap(([id, all]) => all.filter((s) => to(s) !== id).map((s) => s + ' -> ' + to(s) + ', not ' + id)), []);
});
test('R4AI-10 Ask Nova keeps quiet on the same pages without .html', () => {
  for (const [p, quiet] of [['/report', 1], ['/parent', 1], ['/privacy/', 1], ['/editor', 1], ['/report.html', 1], ['/', 0], ['/tools', 0]]) { const a = ask(p); a.w.NC_ASK.boot(); assert.equal(a.timers.length, quiet ? 0 : 1, p); }
});
test('R4AI-10 Ask Nova can be asked again when the AI was not there or failed', async () => {
  for (const ncAsk of [undefined, () => Promise.reject(new Error('gone')), () => { throw new Error('at once'); }]) {
    const els = {}, mk = () => ({ classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, querySelectorAll: () => [], value: '', focus() {}, textContent: '' });
    const document = { readyState: 'loading', addEventListener() {}, getElementById: (i) => els[i] = els[i] || mk(), createElement: mk, head: mk(), body: mk(), querySelector: () => null };
    const a = ask('/index.html', { document, ncAsk, ncEscape: (s) => s, matchMedia: () => ({}) }); a.w.NC_ASK.open(); els.ncaIn.value = 'zzz qqq'; let asked = 0; if (ncAsk) { const f = ncAsk; a.w.ncAsk = () => { asked++; return f(); }; }
    els.ncaGo.onclick(); await new Promise((r) => setImmediate(r)); assert.ok(!els.ncaGo.disabled); assert.match(els.ncaSaid.className, /no/); els.ncaGo.onclick(); await new Promise((r) => setImmediate(r)); if (ncAsk) assert.equal(asked, 2);
  }
});
test('R4AI-10 the guide and the help know their page without .html', () => {
  for (const [f, name] of [['nova-guide.js', 'pageKey'], ['nova-help.js', 'pageFile']]) { const s = read(f), a = s.indexOf('function ' + name + '()'), body = s.slice(a, s.indexOf('\n  }', a) + 4); for (const [p, want] of [['/study', 'study.html'], ['/study.html', 'study.html'], ['/', 'index.html'], ['/Typing.html', 'typing.html']]) { const location = { pathname: p }; assert.equal(new Function('window', 'location', body + ';return ' + name + '();')({ ncPagePath: pagePath(p) }, location), want, f + ' ' + p); } }
});
test('R4AI-10 the walkthrough stays open when a phone hides its address bar', () => {
  const s = read('nova-guide.js'), m = /addEventListener\('resize', (function \(\) \{.*\})\);/.exec(s)[1], at = s.lastIndexOf('var wide', s.indexOf("addEventListener('resize'")), before = at > 0 ? s.slice(at, s.indexOf(';', at) + 1) : '';
  let closed = 0; const w = { innerWidth: 360, innerHeight: 640 }, run = new Function('w', 'close', 'var open=true;with(w){' + before + 'return ' + m + '}')(w, () => closed++); w.innerHeight = 700; run(); assert.equal(closed, 0); w.innerWidth = 640; run(); assert.equal(closed, 1);
});
test('R4AI-10 a drag soon after a tap does not halve the floating window', () => {
  const s = read('nc-float.js'), a = s.indexOf('    var lastTap = 0'), b = s.indexOf("addEventListener('resize', onResize)", a), on = {}; let half = 0, now = 1000;
  new Function('hd', 'halve', 'Date', s.slice(a, b))({ addEventListener: (k, f) => { (on[k] = on[k] || []).push(f); } }, () => half++, { now: () => now }); const ev = (k, x) => (on[k] || []).forEach((f) => f({ clientX: x, clientY: 5, button: 0 })), tap = (from, to) => { ev('pointerdown', from); now += 60; ev('pointerup', to); now += 100; };
  tap(10, 10); tap(10, 90); assert.equal(half, 0, 'tap, drag'); tap(90, 90); assert.equal(half, 0, 'drag, tap'); tap(90, 91); assert.equal(half, 1, 'two taps');
});
function clipCheck(lum, dur = 20, blind = false) {
  const panels = [], now = { v: null }; let change, drop;
  class Video { constructor() { this.l = {}; this.t = 0; this.duration = dur; this.videoWidth = 64; now.v = this; } set src(s) { this.url = s; if (s) setImmediate(() => this.onloadedmetadata && this.onloadedmetadata()); } get src() { return this.url; } addEventListener(k, f) { this.l[k] = f; } removeEventListener() {} set currentTime(t) { this.t = t; setImmediate(() => this.l.seeked && this.l.seeked()); } get currentTime() { return this.t; }
    play() { this.on = true; const go = () => { if (!this.on) return; this.t += 1 / 30; const f = this.cb; this.cb = null; if (f) f(0, { mediaTime: this.t }); setImmediate(go); }; setImmediate(go); } pause() { this.on = false; } requestVideoFrameCallback(f) { this.cb = f; } }
  const ctx = { drawImage() { this.y = lum(now.v.url, now.v.t); }, getImageData() { const d = new Uint8ClampedArray(96 * 54 * 4); for (let i = 0; i < d.length; i++) d[i] = i % 4 === 3 ? 255 : this.y * 255; return { data: d }; } };
  const document = { readyState: 'loading', addEventListener: (k, f) => { if (k === 'change') change = f; if (k === 'drop') drop = f; if (k === 'DOMContentLoaded') f(); }, removeEventListener() {}, getElementById: () => null, head: { appendChild() {} }, body: { appendChild: (e) => panels.push(e) }, createElement: (t) => t === 'video' ? Object.assign(new Video(), blind ? { requestVideoFrameCallback: undefined } : {}) : t === 'canvas' ? { getContext: () => ctx } : { style: {}, setAttribute() {}, appendChild() {}, querySelector: () => ({}), querySelectorAll: () => [] } };
  let n = 0; const w = { ncEscape: (s) => String(s) }; vm.runInNewContext(read('moderate.js'), { window: w, document, localStorage: { getItem: () => null }, URL: { createObjectURL: (f) => 'blob:' + f.name + (n++, ''), revokeObjectURL() {} }, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, isFinite, Math, Object, Promise, Error, String, console });
  return { w, panels, drop: (files) => drop({ dataTransfer: { files } }), pick: (files) => change({ target: { tagName: 'INPUT', type: 'file', files } }) };
}
const flashes = (t) => (Math.floor(t * 12) % 2 ? 1 : 0);
test('R4AI-10 every video of a selection is checked, not only the first', async () => {
  const c = clipCheck((url, t) => url === 'blob:b.mp4' ? flashes(t) : 0.5); c.pick([{ type: 'video/mp4', name: 'a.mp4' }, { type: 'image/png', name: 'x.png' }, { type: 'video/mp4', name: 'b.mp4' }]);
  for (let i = 0; i < 1500 && !/second/.test((c.panels.at(-1) || {}).innerHTML || ''); i++) await new Promise((r) => setTimeout(r, 10)); assert.match(c.panels.at(-1).innerHTML, /b\.mp4/); assert.match(c.panels.at(-1).innerHTML, /flash/i);
});
test('R4AI-10 flashing is looked for in more than one place of the video', async () => {
  /* one hard cut at 5 s, and a strobe from 14 to 17 s that the coarse look sees as a smaller change */
  const c = clipCheck((u, t) => t < 5 ? 0 : t > 14 && t < 17 ? (Math.floor(t * 12) % 2 ? 0.9 : 0.4) : 1), r = await c.w.NC_MOD.scan('blob:z'); assert.ok(r.findings.some((f) => /flash/i.test(f.title + f.body)), JSON.stringify(r.findings.map((f) => f.title)));
  const calm = await clipCheck((u, t) => t < 5 ? 0 : 1).w.NC_MOD.scan('blob:z'); assert.ok(!calm.findings.some((f) => /flash/i.test(f.title)), 'a plain cut is no flashing');
});
test('EXT-21 a short strobe in a long video is found, and what was not measured is not called calm', async () => {
  const strobe = (t) => t > 50 && t < 52 ? (Math.floor(t * 16) % 2 ? 1 : 0.4) : 0.4, titles = (r) => r.findings.map((f) => f.title).join('|');
  assert.match(titles(await clipCheck((u, t) => strobe(t), 120).w.NC_MOD.scan('blob:z')), /flashes fast enough/);
  assert.equal(titles(await clipCheck(() => 0.4, 120).w.NC_MOD.scan('blob:z')), '', 'a calm one (control)');
  assert.match(titles(await clipCheck((u, t) => strobe(t), 120, true).w.NC_MOD.scan('blob:z')), /could not be checked/);
});
test('EXT-21 a dropped video is checked, once, and one that comes during a check is not lost', async () => {
  const c = clipCheck((url, t) => url === 'blob:b.mp4' ? flashes(t) : 0.5, 5), f = (name) => ({ type: 'video/mp4', name, size: 1, lastModified: 1 });
  c.drop([f('b.mp4')]); c.pick([f('b.mp4')]); await new Promise((r) => setTimeout(r, 20)); c.pick([f('a.mp4')]);
  const last = () => (c.panels.at(-1) || {}).innerHTML || ''; for (let i = 0; i < 900 && !/flash/i.test(last()); i++) await new Promise((r) => setTimeout(r, 10));
  assert.match(last(), /b\.mp4/); assert.equal(last().match(/flashes fast enough/g).length, 1); assert.ok(c.panels.some((x) => /2 videos/.test(x.innerHTML)), 'both were looked at');
  const n = c.panels.length; await new Promise((r) => setTimeout(r, 300)); assert.equal(c.panels.length, n);
});
