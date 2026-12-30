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
