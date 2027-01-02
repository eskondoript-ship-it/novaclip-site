/* Makes i18n-id-early.js: every Indonesian line the site has, in one small file, with
   just enough code to put it on a page that has not finished loading.
     node scratchpad/build-id-early.mjs          (run it after changing any Indonesian text;
   tests/early-id.test.mjs fails when it is out of date) */
import fs from 'node:fs'; import vm from 'node:vm';
const nova = fs.readFileSync(new URL('../nova.js', import.meta.url), 'utf8');
const table = (name) => { const a = nova.indexOf('\nconst ' + name + ' = {'), b = nova.indexOf('\n};', a); return vm.runInNewContext('(' + nova.slice(nova.indexOf('{', a), b + 2) + ')'); };
export function build() {
  /* nova.js has the keys and the English; the Indonesian for them is in lang/id.js */
  const T = { ...table('T'), ...table('UI_T') }, P = table('P'); vm.runInNewContext(fs.readFileSync(new URL('../lang/id.js', import.meta.url), 'utf8'), { ncLangIn: (c, w) => { for (const k in T) if (w[k]) T[k].id = w[k]; } });
  const w = { }; const ctx = { window: w, console, RegExp, Object, Array, String }; vm.createContext(ctx);
  for (const f of ['i18n-ui.js', 'i18n-id.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx);
  const words = {}, keys = {};
  for (const k of Object.keys(w.NC_PHRASES).sort()) if (w.NC_PHRASES[k].id && w.NC_PHRASES[k].id !== k) words[k] = w.NC_PHRASES[k].id;
  for (const k of Object.keys(P).sort()) if (P[k].id && P[k].id !== k) words[k] = P[k].id;
  /* only the keys some page has in its own HTML */
  const html = fs.readdirSync(new URL('..', import.meta.url)).filter((f) => f.endsWith('.html')).map((f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  for (const m of html.matchAll(/data-t=["']([\w-]+)["']/g)) if (T[m[1]] && T[m[1]].id) keys[m[1]] = T[m[1]].id;
  const sorted = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])));
  return `/* MADE BY scratchpad/build-id-early.mjs. Do not edit: change i18n-id.js, i18n-ui.js or nova.js
   and run that again.

   INDONESIAN BEFORE EVERYTHING ELSE. The words used to be the last thing to arrive: first
   nova.js (600 KB), then one language file, then the other, one after another. On a slow
   phone connection somebody in Indonesia read English for twenty seconds. This file is asked
   for by a line at the top of each page, only in Indonesian, at the same time as the rest,
   and does the text that is already on the page. nova.js carries on from there, and knows
   what was changed (__ncSwapped) so that switching back to English still works. */
(function () {
  var W = ${sorted(words)};
  var K = ${sorted(keys)};
  var done = window.__ncSwapped = window.__ncSwapped || new WeakMap(), attrs = ['placeholder', 'title', 'aria-label'];
  function pass() {
    if (window.ncRephrase || !document.body) return;            /* nova.js is here: its turn */
    document.querySelectorAll('[data-t]').forEach(function (e) { var v = K[e.getAttribute('data-t')]; if (v && !e.children.length && e.textContent !== v) e.textContent = v; });
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) {
      var p = n.parentNode; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.nodeName) || done.has(n) || (p.closest && p.closest('[translate="no"]'))) continue;
      var raw = n.nodeValue || '', key = raw.trim().replace(/\\s+/g, ' '), v = Object.prototype.hasOwnProperty.call(W, key) && W[key];
      if (!v) continue;
      n.nodeValue = raw.match(/^\\s*/)[0] + v + raw.match(/\\s*$/)[0]; done.set(n, { en: key, as: v });
      var texts = 0; for (var c = p.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.nodeValue.trim()) texts++;
      if (texts === 1 && p.childNodes.length <= 3) { p.setAttribute('data-en', key); p.setAttribute('data-en-as', v); }
    }
  }
  try {
    document.documentElement.lang = 'id'; pass();
    if (document.readyState === 'loading') {
      var due = 0, o = new MutationObserver(function () { if (!due) due = setTimeout(function () { due = 0; pass(); }, 60); });
      o.observe(document.documentElement, { childList: true, subtree: true });
      document.addEventListener('DOMContentLoaded', function () { o.disconnect(); pass(); });
    }
  } catch (e) {}
})();
`;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) { const s = build(); fs.writeFileSync(new URL('../i18n-id-early.js', import.meta.url), s); console.log(s.length + ' bytes'); }
