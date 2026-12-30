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
