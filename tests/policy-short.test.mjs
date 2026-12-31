/* The short version of the policies says as many things in every language as in English. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const points = (f) => { const s = read(f), i = s.indexOf('The short version'); return s.slice(i, s.indexOf('</ul>', i)).split('<li>').length - 1; };
test('eighteen languages, every point', () => {
  const window = {}, document = { documentElement: { lang: 'en' }, querySelector: () => null, getElementById: () => null };
  new Function('window', 'document', 'MutationObserver', 'location', read('policy-short.js'))(window, document, class { observe() {} }, { pathname: '/' });
  const S = window.NC_POLICY_SHORT, p = points('privacy.html'), t = points('terms.html');
  assert.equal(Object.keys(S).sort().join(), 'ar,bn,de,es,fa,fr,hi,it,ja,ko,pl,pt,ru,tr,uk,ur,vi,zh');
  for (const [l, d] of Object.entries(S)) { assert.ok(d.h && d.n, l); assert.equal(d.p.length, p, l + ' privacy'); assert.equal(d.t.length, t, l + ' terms'); assert.ok([...d.p, ...d.t].every((x) => x.length > 10), l); }
});
test('NEW-07: every version says that an edit is saved with the account, and none that there is no copy of it', () => {
  const nova = read('nova.js'); assert.match(nova, /const NC_PROJECT_KEY = /, 'control: projects are what an account carries');
  for (const [f, w, old] of [['privacy.html', /the edit itself \(cuts, texts, effects\)/g, /copy of your videos and projects/], ['privacy-id.html', /hasil editnya \(potongan, teks, efek\)/g, /salinan video dan proyekmu/], ['privacy-pt.html', /a edição em si \(cortes, textos, efeitos\)/g, /dos teus vídeos e projetos/]]) { const s = read(f); assert.equal((s.match(w) || []).length, 2, f); assert.doesNotMatch(s, old, f); }
  const window = {}, document = { documentElement: { lang: '' }, querySelector: () => null, getElementById: () => null };
  new Function('window', 'document', 'MutationObserver', 'location', read('policy-short.js'))(window, document, class { observe() {} }, { pathname: '/' });
  for (const [l, d] of Object.entries(window.NC_POLICY_SHORT)) assert.match(d.p[5], /[（(].+[)）]/, l);
});
