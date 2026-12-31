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
test('R4TOOL-21 the articles say what the tools do', () => {
  assert.match(P.use('text-cleaner', { t: '{\u00a0"a":\u202f1}\u2060' }), /^\{ "a": 1\}$/);
  P.use('json-formatter', { t: '{"a":1,\n"b":2,}' }); assert.match(P.$('out').textContent, /Line 2, column \d+/); assert.match(P.$('out').textContent, /"b":2,/, 'the text around it');
  const c = text('blog/character-limits.html'); assert.doesNotMatch(c, /tightest field/); const s = read('novatools/blog/social-image-sizes.html'); assert.doesNotMatch(/<tr><td>Landscape 16:9[\s\S]*?<\/tr>/.exec(s)[0].split('LinkedIn')[0], /LinkedIn/); assert.match(s, /1920 &times; 1080[\s\S]{0,80}LinkedIn article cover/);
});
test('R4TOOL-21 the picture tools show the size before the download', async () => {
  for (const file of ['novatools/index.html', 'tools.html']) { const s = read(file), a = s.indexOf("'img-compress': {"), b = s.indexOf("'img-convert': {", a); assert.ok(a > 0 && b > a);
    const els = { out: {}, qv: {}, q2: { value: '0.7' }, f: { value: 'image/jpeg' }, go: {} }, down = [], said = []; let pick;
    const o = vm.runInNewContext('({' + s.slice(a, b).trim().replace(/,$/, '') + '})', { imgPick: () => '', outBox: '', $: (i) => els[i], onImg: (f) => { pick = f; }, setOut: (v) => said.push(v), tell: (v) => said.push(v), kb: (n) => n + ' B', dl: (u, n) => down.push(n), URL: { revokeObjectURL() {} }, drawTo: (i, w, h, t, q, cb) => cb({ size: q * 1000 }, 'blob:x'), setTimeout: (f) => { f(); return 1; }, clearTimeout() {} });
    o['img-compress'].wire(); pick({ naturalWidth: 10, naturalHeight: 10 }, { size: 2000 }); els.q2.value = '0.4'; els.q2.oninput(); assert.match(said.at(-1), /400 B/, file); assert.equal(down.length, 0); els.go.onclick(); assert.equal(down[0], 'compressed.jpg'); }
});
test('R4TOOL-22 the same tools give the same answers as on the main site', () => {
  for (const f of ['tools-text.js', 'tools-search.js']) assert.equal(read('novatools/' + f), read(f), f + ' is one file in two places');
  assert.equal(P.use('base64', { t: 'a'.repeat(300000) }).length, 400000); assert.equal(P.use('base64', { t: 'aGFpIPCfmYI=' }, 'dec'), 'hai 🙂');
  assert.deepEqual(JSON.parse(P.use('csv-json', { t: 'a,b\n"x\ny",00123' })), [{ a: 'x\ny', b: '00123' }]); assert.deepEqual(JSON.parse(P.use('csv-json', { t: 'a;b\n1;2' })), [{ a: 1, b: 2 }]); assert.equal(P.use('csv-json', { t: '[{"a,b":1}]' }, 'back'), '"a,b"\n1');
  P.use('word-counter', { t: 'Hello world. This has no end' }); assert.match(P.$('st').textContent, /2sentences/);
  assert.match(P.use('json-formatter', { t: '{"n":12345678901234567890}' }), /12345678901234567890/);
  for (const r of ['IIII', 'IC', 'MMMM']) assert.doesNotMatch(P.use('roman', { t: r }), /^\d+$/, r); assert.equal(P.use('roman', { t: 'mmxxvi' }), '2026'); assert.equal(P.use('roman', { t: '2026' }), 'MMXXVI');
  assert.equal(P.use('tx-hashtag-extractor', { t: 'a #हिन्दी #日本 #café' }), '#हिन्दी\n#日本\n#café');
});
test('R4TOOL-23 the numbers on the pages are the numbers of the catalogue', () => {
  const all = P.T.ALL(), n = all.length.toLocaleString('en'), units = all.filter((t) => t.kind).length.toLocaleString('en'), social = String(all.filter((t) => t.cat === 'social').length);
  assert.equal(new Set(all.map((t) => t.name)).size, all.length, 'no name twice');
  for (const f of HTML.concat('README.md')) { const s = read('novatools/' + f).replace(/data:[^'"]+/g, ''); for (const m of s.matchAll(/([\d,]+)(?:<\/b>|<\/span>)?(?:&nbsp;|\s)+(?:hand-written |single-purpose |small |browser |free |online )*tools\b/g)) assert.equal(m[1], n, f + ': ' + m[0]); assert.doesNotMatch(s, /All 498|\b498 (of|distinct|hand|cards|entries)|\b109\b/, f); for (const m of s.matchAll(/([\d,]+) unit (?:conversions|pairs)/g)) assert.equal(m[1], units, f); }
  const s = read('novatools/index.html'); assert.ok(s.includes("data-count='" + all.length + "'")); assert.ok(s.includes('<b>' + social + ' of them are for social</b>')); assert.ok(text('about.html').includes(social + ' of them are for social media'));
});
test('R4TOOL-23 what the pages claim is so', () => {
  const s = text('index.html') + read('novatools/index.html').slice(0, 12000); for (const bad of ['None of them is a shared box', 'It is one HTML file', 'nothing further is fetched', 'No cookies', 'no cookies', 'The only thing stored', 'The only thing kept', 'Nothing is tracked between visits', "rel='preconnect'"]) assert.ok(!s.includes(bad) && !read('novatools/index.html').includes(bad), bad);
  const a = text('about.html') + text('blog/build-a-tool-site.html'); for (const bad of ['load and then nothing further', 'is one HTML file', 'a single HTML file', 'There is also no inflated tool count']) assert.ok(!a.includes(bad), bad); assert.doesNotMatch(read('novatools/nt-config.js'), /Every value below is empty/);
});
test('R4TOOL-24 the small things', () => {
  const p = nt(); p.w.location.pathname = '/novatools/'; p.T.open('uuid', true); const link = p.document.head.kids.filter((k) => k.rel === 'canonical').pop(); assert.equal(new URL(link.href).pathname, '/'); assert.match(link.href, /\/\?t=uuid$/);
  assert.equal(p.document.activeElement, p.$('sTitle')); assert.equal(p.all().find((e) => e.id === 'sbox')?.attrs.role, 'dialog');
  for (const f of HTML) assert.match(read('novatools/' + f), /<meta property='og:image' content='https:\/\/mynovatools\.com\/social-card\.png'>[\s\S]*<meta name='twitter:image'/, f); readFileSync(new URL('../novatools/social-card.png', import.meta.url));
  for (const f of HTML.filter((x) => /^blog\//.test(x))) { const g = JSON.parse(/<script type='application\/ld\+json'>([\s\S]*?)<\/script>/.exec(read('novatools/' + f))[1]); assert.ok(JSON.stringify(g).includes('"image":"https://mynovatools.com/social-card.png"'), f); }
  p.T.open('calc-views-needed-for-a-target', true); p.$('i0').value = '100'; p.$('i1').value = '-2'; p.$('i0').oninput(); assert.doesNotMatch(p.$('st').textContent, /-\d/); p.$('i1').value = '2'; p.$('i0').oninput(); assert.match(p.$('st').textContent, /50,000/);
  p.T.open('calc-percentage-change', true); p.$('i0').value = '5'; p.$('i1').value = '10'; p.$('i0').oninput(); assert.match(p.$('st').textContent, /-50%/);
});
test('R4TOOL-23 the cookie page names everything the site keeps', () => {
  const keys = new Set([...(read('novatools/index.html') + read('novatools/nt.js')).matchAll(/'(nt_[a-z]+)'/g)].map((m) => m[1])); assert.ok(keys.size >= 4); for (const f of ['cookies.html', 'privacy.html']) for (const k of keys) assert.ok(read('novatools/' + f).includes('<code>' + k + '</code>'), f + ' ' + k);
  assert.match(text('cookies.html'), /Google Analytics is running/); assert.doesNotMatch(read('novatools/cookies.html'), /two local-storage keys|two entries/);
});
