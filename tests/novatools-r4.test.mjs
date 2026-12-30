/* novatools/, the second site: its own page, run for real in Node. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { page } from './helpers/toolspage.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), nt = (x = {}) => page({ file: 'novatools/index.html', ...x }), P = nt();
const text = (f) => read('novatools/' + f).replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ');
const HTML = [...readdirSync(new URL('../novatools/', import.meta.url)).filter((f) => f.endsWith('.html')), ...readdirSync(new URL('../novatools/blog/', import.meta.url)).map((f) => 'blog/' + f)];

test('R4TOOL-16 the blog filter hides the other posts, and an unknown one hides none', () => {
  assert.match(read('novatools/nt.css'), /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  const run = (hash) => { const mk = (c) => ({ dataset: { c }, hidden: false, classList: { toggle() {} }, addEventListener() {} }), posts = ['video', 'image', 'writing'].map(mk), chips = ['all', 'video', 'image', 'writing'].map(mk), none = {}; const s = read('novatools/blog.html'), code = /<script>\s*(\/\* Filtering[\s\S]*?)<\/script>/.exec(s)[1];
    vm.runInNewContext(code, { location: { hash }, history: { replaceState() {} }, document: { querySelectorAll: (q) => q.includes('.tag') ? chips : posts, getElementById: () => none } }); return posts.filter((x) => !x.hidden).length; };
  assert.equal(run('#video'), 1); assert.equal(run(''), 3); assert.equal(run('#post'), 3);
});
test('R4TOOL-17 the search finds tools by the normal words', () => {
  for (const [q, want] of [['cm to inches', 'cm to inch'], ['kg to lbs', 'kg to lb'], ['feet to meters', 'foot to m'], ['grams to ounces', 'g to oz'], ['kg to lb', 'kg to lb'], ['MB to GB', 'MB to GB'], ['megabytes to gigabytes', 'MB to GB'], ['square feet to square meters', 'sq foot to sq metre']]) assert.equal(P.T.typed(q)[0], want, q);
  assert.ok(P.T.typed('ounces').length); assert.ok(P.T.typed('color').some((n) => /colour/i.test(n))); assert.ok(P.T.typed('resize image').some((n) => /resize/i.test(n))); assert.equal(P.T.typed('qqzzx').length, 0); assert.match(P.$('sugg').innerHTML, /^$/); P.T.typed('cm to inches'); assert.match(P.$('sugg').innerHTML, /cm to inch</); P.T.typed('');
});
test('R4TOOL-18 an address with ?q= searches', () => {
  const p = nt({ search: '?q=json' }); assert.equal(p.$('q').value, 'json'); assert.match(p.$('grid').innerHTML, /JSON formatter/); assert.doesNotMatch(p.$('grid').innerHTML, /Word counter/); assert.match(P.$('grid').innerHTML, /Word counter/);
});
test('R4TOOL-19 leaving a tool puts the title and the address of the page back', () => {
  const p = nt(), canon = () => p.document.head.kids.filter((k) => k.rel === 'canonical').pop().href; p.T.open('uuid'); assert.match(p.document.title, /UUID/); assert.match(canon(), /\?t=uuid$/);
  p.w.location.search = ''; p.w.history.state = null; p.on.popstate.forEach((f) => f({})); assert.doesNotMatch(p.document.title, /UUID/);
  const n = p.pushed.length; for (let i = 0; i < 3; i++) p.on.keydown.forEach((f) => f({ key: 'Escape', preventDefault() {} })); assert.equal(p.pushed.length, n, 'Esc with nothing open does nothing');
  p.T.open('uuid'); p.$('sClose').onclick({}); assert.doesNotMatch(p.document.title, /UUID/); assert.equal(p.w.backs, 1); assert.equal(p.pushed.length, n + 1);
});
test('R4TOOL-20 a drag past the edge does not close the tool', () => {
  const p = nt(); p.T.open('word-counter', true); const s = p.$('sheet'), down = (t) => { const f = s.onpointerdown || (s.on.pointerdown || [])[0]; if (f) f({ target: t }); };
  p.$('t').value = 'text'; down(p.$('t')); s.onclick({ target: s }); assert.ok(s.classList.contains('show')); down(s); s.onclick({ target: s }); assert.ok(!s.classList.contains('show')); p.T.open('word-counter', true); assert.equal(p.$('t').value, 'text', 'what was typed is still there');
});
