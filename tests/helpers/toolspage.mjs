/* Runs the real tools.html in Node: its own script, tools-data.js and tools-extra.js,
   on a small stand-in for the page. An id used twice answers with the FIRST one, as a
   browser does, and is remembered in `doubles`. nova.js is not there unless asked for:
   that is how the page is when it arrives by a link. */
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
const root = new URL('../../', import.meta.url), read = (f) => readFileSync(new URL(f, root), 'utf8');
const un = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export function page({ search = '', esc = false, phrases = null, lang = 'en', file = 'tools.html' } = {}) {
  let all = []; const doubles = [], pushed = [], saved = [], on = {}, store = { nc_lang: lang };
  const listen = (bag) => (k, f) => { (bag[k] = bag[k] || []).push(f); };
  class El {
    constructor(id, tag = 'div', attrs = '') {
      this.id = id; this.tagName = tag.toUpperCase(); this.attrs = {}; this.on = {}; this.kids = []; this.style = {}; this.dataset = {}; this.textContent = ''; this.files = [];
      for (const m of attrs.matchAll(/([\w-]+)(?:=(?:'([^']*)'|"([^"]*)"))?/g)) this.attrs[m[1]] = un(m[2] ?? m[3] ?? '');
      for (const k in this.attrs) if (k.startsWith('data-')) this.dataset[k.slice(5)] = this.attrs[k];
      this.value = this.attrs.value || ''; this.checked = 'checked' in this.attrs; const set = new Set((this.attrs.class || '').split(' '));
      this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c), toggle: (c, y) => ((y === undefined ? !set.has(c) : y) ? set.add(c) : set.delete(c)) };
      this.addEventListener = listen(this.on); this.removeEventListener = () => {};
    }
    set innerHTML(h) {
      this.html = h; const drop = (e) => { for (const k of e.kids) { drop(k); all = all.filter((x) => x !== k); } e.kids = []; }; drop(this);
      this.textContent = un(h.replace(/<[^>]*>/g, ''));
      for (const m of h.matchAll(/<([a-z]\w*)((?:'[^']*'|"[^"]*"|[^'">])*)>([^<]*)/g)) {
        const id = /(?:^|\s)id=['"]([\w-]+)['"]/.exec(m[2]); const e = new El(id ? id[1] : '', m[1], m[2]); e.textContent = un(m[3]);
        if (m[1] === 'select') { const o = /<option(?:\s+value=['"]([^'"]*)['"])?[^>]*>([^<]*)/.exec(h.slice(m.index)); if (o) e.value = o[1] ?? un(o[2]); }
        if (m[1] === 'textarea') e.value = un(m[3]);
        if (id && all.some((x) => x.id === id[1])) doubles.push(id[1]); all.push(e); this.kids.push(e);
      }
    }
    get innerHTML() { return this.html || ''; }
    setAttribute(k, v) { this.attrs[k] = v; } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; }
    appendChild(e) { all.push(e); this.kids.push(e); return e; } insertBefore(e) { return this.appendChild(e); } insertAdjacentHTML(_, h) { const e = new El('', 'div'); e.innerHTML = h; this.kids.push(e); } remove() { all = all.filter((x) => x !== this); }
    focus() { document.activeElement = this; } blur() {} click() { if (this.onclick) this.onclick({ target: this }); if (this.tagName === 'A') saved.push(this.download); } contains(e) { return this === e || this.kids.some((k) => k.contains(e)); } closest() { return null; } matches() { return false; } get childNodes() { return []; } getContext() { return new Proxy({}, { get: (t, k) => k in t ? t[k] : () => ({ data: [], addColorStop() {} }) }); } getBoundingClientRect() { return { left: 0, top: 0, width: 1, height: 1 }; }
    querySelector(s) { return pick(s, this.kids)[0] || null; } querySelectorAll(s) { return pick(s, this.kids); }
    get parentNode() { return body; }
  }
  const pick = (s, from) => { const last = s.split(',').map((x) => x.trim().split(/\s+/).pop()); return from.filter((e) => last.some((q) => q[0] === '#' ? e.id === q.slice(1) : q[0] === '.' ? e.classList.contains(q.slice(1)) : q[0] === '[' ? e.hasAttribute(q.slice(1, -1).split('=')[0]) : e.tagName === q.toUpperCase())); };
  const dir = file.replace(/[^/]*$/, ''), body = new El('', 'body'), src = read(file), html = src.slice(src.indexOf('<body>')).replace(/<script[\s\S]*?<\/script>/g, '');
  const document = { body, head: new El('', 'head'), documentElement: new El('', 'html'), activeElement: body, title: '', addEventListener: listen(on), getElementById: (i) => all.find((e) => e.id === i) || null, querySelectorAll: (s) => pick(s, all), querySelector: (s) => pick(s, all)[0] || (/^link|^meta/.test(s) ? metas[s] || null : null), createElement: (t) => new El('', t) };
  const metas = { 'meta[name="description"]': new El('', 'meta') }; body.innerHTML = html;
  const location = { search, pathname: '/' + file, hash: '', origin: 'https://novaclip.org', href: '' };
  const w = { document, location, navigator: { clipboard: { writeText: async (t) => { w.copied = t; } }, language: lang }, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } },
    history: { state: null, pushState: (s, _, u) => { w.history.state = s; pushed.push(u); location.search = u.includes('?') ? u.slice(u.indexOf('?')) : ''; }, replaceState: (s, _, u) => { w.history.state = s; if (u) location.search = u.includes('?') ? u.slice(u.indexOf('?')) : ''; }, back: () => { w.backs = (w.backs || 0) + 1; } },
    addEventListener: listen(on), removeEventListener: () => {}, dispatchEvent: () => {}, matchMedia: () => ({ matches: false }), crypto: globalThis.crypto, URL, URLSearchParams, TextEncoder, TextDecoder, Intl, Blob, btoa, atob, setTimeout: (f, ms) => { const t = setTimeout(f, ms); t.unref(); return t; }, clearTimeout, setInterval: () => 0, clearInterval: () => {}, console, getComputedStyle: (e) => e.style, requestAnimationFrame: () => 0, MutationObserver: class { observe() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} }, innerHeight: 800, innerWidth: 1200, scrollY: 0, scrollTo: () => {}, performance };
  w.window = w; w.self = w; if (esc) w.ncEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); if (phrases) { w.NC_PHRASES = phrases; w.NC_ID_LOADED = true; }
  vm.createContext(w); const errors = [];
  for (const m of src.slice(src.indexOf('<body>')).matchAll(/<script(?: src='([^']+)')?[^>]*>([\s\S]*?)<\/script>/g)) {
    if (m[1] && (!/^tools|^categories\.js/.test(m[1]) || !existsSync(new URL(dir + m[1], root)))) continue;
    try { vm.runInContext(m[1] ? read(dir + m[1]) : m[2] + "\n;try{window.__T=typeof ALL==='undefined'?{open,close,IMPL,matching:typeof matching==='function'?matching:null,ALL:()=>TOOLS,typed:(v)=>{$('q').value=v;$('q').oninput();return [...document.querySelectorAll('.tool')].map(b=>TOOLS.find(t=>t.id===b.dataset.id).name)}}:{open,close,IMPL,implFor,matching,renderAll:()=>{SFX_LIB.forEach(r=>sfxRender(r));return SFX_LIB.length},ALL:()=>ALL,BY_ID:()=>BY_ID,search:(v)=>{q=v;return matching()}}}catch(e){}", w); } catch (e) { errors.push(e); }
  }
  const $ = (i) => document.getElementById(i), T = w.__T;
  /* open a tool, type into it, press what is to be pressed, and read what a person would */
  const use = (id, set = {}, press) => { T.open(id, true); for (const k in set) { const e = $(k); if (!e) throw new Error(id + ' has no #' + k); if (typeof set[k] === 'boolean') e.checked = set[k]; else e.value = set[k]; }
    for (const k in set) { const e = $(k); if (e.oninput) e.oninput({ target: e }); if (e.onchange) e.onchange({ target: e }); } const go = $(press || 'go'); if (go && go.onclick) go.onclick({ target: go });
    const o = $('out') || $('o'); return o ? o.textContent : ''; };
  return { w, T, $, use, errors, doubles, pushed, saved, on, all: () => all, document };
}
/* the Indonesian lines, as nova.js has them once both files are in */
export function indonesian() { const w = {}; w.window = w; vm.createContext(w); for (const f of ['i18n-ui.js', 'i18n-id.js']) vm.runInContext(read(f), w); return w.NC_PHRASES; }
