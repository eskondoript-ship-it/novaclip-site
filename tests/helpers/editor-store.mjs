/* The editor's real store, cut out of editor.html, with the real add-on scripts laid over it, and no
   browser: enough to press the store's actions and look at the clips. The page around it is a stand-in
   that answers every question with "nothing there". */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
export const bundle = () => { const h = read('editor.html'), a = h.indexOf('const $a=e=>{let t;'), b = h.indexOf('function Op(){', a); return h.slice(a, b); };
const nothing = () => { const kept = {}; const p = new Proxy(function () {}, {
  get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? undefined : k in kept ? kept[k] : k === 'length' || k === 'offsetWidth' ? 0 : k === 'then' || k === 'parentElement' || k === 'parentNode' || k === 'firstChild' ? undefined : k === 'textContent' || k === 'value' || k === 'className' ? '' : nothing(),
  set: (t, k, v) => { kept[k] = v; return true; }, apply: () => undefined, construct: () => nothing() }); return p; };
export function editor(files = ['editor-moves.js', 'editor-core.js', 'editor-tidy.js'], more = {}) {
  let now = 0, id = 0; const jobs = new Map(), els = () => { const e = nothing(); return e; };
  const later = (fn, ms, every) => { jobs.set(++id, { fn, at: now + (ms || 0), every: every ? Math.max(1, ms || 0) : 0 }); return id; };
  const heard = {}, mem = {}, localStorage = { getItem: (k) => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: (i) => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length; } };
  const document = Object.assign(nothing(), {}); const quietNull = () => null, list = () => [];
  document.readyState = 'complete'; document.getElementById = quietNull; document.querySelector = quietNull; document.querySelectorAll = list; document.createElement = els; document.addEventListener = () => {}; document.visibilityState = 'visible';
  const w = { console, structuredClone, document, localStorage, sessionStorage: localStorage, navigator: { language: 'en', userAgent: '' }, location: { search: '', hash: '', href: '' }, performance: { now: () => now },
    setTimeout: (f, ms) => later(f, ms), setInterval: (f, ms) => later(f, ms, true), clearTimeout: (i) => jobs.delete(i), clearInterval: (i) => jobs.delete(i), requestAnimationFrame: (f) => later(() => f(now), 16), cancelAnimationFrame: (i) => jobs.delete(i),
    addEventListener: (t, f) => { (heard[t] = heard[t] || []).push(f); }, removeEventListener: () => {}, dispatchEvent: () => true, matchMedia: () => ({ matches: false, addEventListener() {} }), MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} },
    Image: function () { return els(); }, Event: class { constructor(t) { this.type = t; } }, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } }, getComputedStyle: () => ({}), URL, Blob, HTMLElement: function () {}, HTMLMediaElement: function () {}, CanvasRenderingContext2D: function () {}, ...more };
  w.window = w; w.self = w; w.globalThis = w; const ctx = vm.createContext(w);
  vm.runInContext('(function(R,Tr){' + bundle() + ';window.__ncStore=S;window.__bundle={kt:kt,Ba:Ba,Ip:Ip};})({},{})', ctx, { filename: 'editor.html' });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  const run = (ms) => { const end = now + ms; for (;;) { let k = null; for (const [i, j] of jobs) if (j.at <= end && (k === null || j.at < jobs.get(k).at)) k = i; if (k === null) break; const j = jobs.get(k); now = Math.max(now, j.at); if (j.every) j.at = now + j.every; else jobs.delete(k); j.fn(); } now = end; };
  run(8000);
  const S = () => w.__ncStore.getState();
  const track = (kind) => S().tracks.find((t) => t.kind === kind).id;
  const asset = (id, duration = 20, kind = 'video') => { S().addAssets([{ id, name: id, kind, url: 'https://x/' + id, duration, width: 640, height: 360, thumbnail: '', createdAt: 1 }]); return id; };
  /* the clips on a lane that lie on top of each other, by more than a rounding (twenty millionths of a second) */
  const over = (by = 2e-5) => { const l = S().clips, o = []; for (const a of l) for (const b of l) if (a.id !== b.id && a.trackId === b.trackId && (a.start < b.start || (a.start === b.start && a.id < b.id)) && b.start < a.start + a.duration - by) o.push([a.start, a.duration, b.start]); return o; };
  /* something done by hand: an event, and what it does */
  const press = (type, act) => { (heard[type] || []).forEach((f) => { try { f({ type, target: {}, preventDefault() {}, stopPropagation() {} }); } catch (e) {} }); act(); run(1500); };
  return { w, S, press, run, track, asset, over, clip: (i) => S().clips.find((c) => c.id === i), set: (x) => w.__ncStore.setState(x), file: (f) => vm.runInContext(read(f), ctx, { filename: f }) };
}
