/* The small tools: answers that were wrong (PIC-02, PIC-04, PHONE-23, LANG-01). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, indonesian } from './helpers/toolspage.mjs';
const { use, w, all, T } = page({ esc: true });
const num = w.ncText.num;
test('PHONE-23 a number is read the way it was typed', () => {
  for (const dots of [true, false]) {
    for (const v of ['50.000', '50,000', '50000', ' 50 000 ']) assert.equal(+num(v, dots), 50000, v);
    for (const [v, n] of [['2,5', 2.5], ['2.5', 2.5], ['0.125', 0.125], ['0,125', 0.125], ['1.234.567', 1234567], ['1.234,5', 1234.5], ['1,234.5', 1234.5], ['-3', -3], ['\u22123', -3], ['-1.5', -1.5], ['1e6', 1e6], ['.5', 0.5], ['5.', 5], ['1.2345', 1.2345]]) assert.equal(+num(v, dots), n, v);
    for (const v of ['', 'abc', '-', '1.2.3', '1,2,3', '5kg']) assert.equal(num(v, dots), '', v);
  }
  assert.equal(+num('1.125', true), 1125); assert.equal(+num('1.125', false), 1.125);
  assert.equal(+num('1,125', false), 1125); assert.equal(+num('1,125', true), 1.125);
});
test('PIC-04 a ratio with decimals', () => {
  assert.match(use('ratio-simp', { a: '0.1', b: '0.3' }), /Simplified {3}1 : 3\n/);
  assert.match(use('ratio-simp', { a: '1.5', b: '2.5' }), /Simplified {3}3 : 5\n/);
  assert.match(use('ratio-simp', { a: '4', b: '6', s: '3' }), /Scaled {7}3 : 4\.5$/);
  assert.match(use('ratio', { w: '2.35', h: '1' }), /\(47:20\)/);
  assert.match(use('image-resize-calc', { w: '2.35', h: '1' }) + w.document.getElementById('nt').textContent, /47:20/);
  assert.match(use('ratio', { w: '1920', h: '1080' }), /\(16:9\)/);
});
test('PIC-04 query strings', () => {
  assert.match(use('query', { t: 'example.com:8080/x?a=1' }), /Protocol {2}https\nHost {6}example\.com:8080\nPath {6}\/x/);
  assert.match(use('query', { t: 'https://a.com/?utm_source_platform=youtube&v=1' }), /utm_source_platform {2}youtube\nv {17}1/);
});
test('PIC-04 lines sorted by number', () => {
  const s = (t) => use('sort-lines', { t, m: 'num' });
  assert.equal(s('1,5\n1,2'), '1,2\n1,5'); assert.equal(s('1.500\n2.000\n900'), '900\n1.500\n2.000'); assert.equal(s('10 a\n9 b\n-1 c'), '-1 c\n9 b\n10 a');
});
test('PIC-04 the palette keeps the colour that was typed', () => {
  for (const c of ['#7DFF00', '#123456', '#ABC', '#010203']) assert.match(use('palette', { c }), new RegExp('^Base +' + (c.length === 4 ? '#AABBCC' : c) + '\n'));
  assert.match(use('palette', { c: '#FF0000' }), /Complement +#00FFFF/);
});
test('PIC-04 markdown: code is left alone, numbers stay numbers', () => {
  const m = (t) => use('markdown', { t });
  assert.equal(m('```\na*b*c\n\n- x\n```'), '<pre><code>a*b*c\n\n- x</code></pre>');
  assert.equal(m('Use `a*b*c` **now**'), '<p>Use <code>a*b*c</code> <strong>now</strong></p>');
  assert.equal(m('1. one\n2. two'), '<ol><li>one</li>\n<li>two</li></ol>'); assert.equal(m('- one\n- two'), '<ul><li>one</li>\n<li>two</li></ul>');
});
test('PIC-04 small percentages, Roman numbers', () => {
  assert.match(use('percentage', { a: '0.001', b: '1' }), /= {2}0\.00001$/); assert.match(use('percentage', { a: '25', b: '80' }), /= {2}20$/);
  for (const v of ['IC', 'IIII', 'VV', 'IIX', 'MMMMM']) assert.doesNotMatch(use('roman', { t: v }), /^\d+$/, v); assert.equal(use('roman', { t: 'XCIX' }), '99');
});
test('PIC-02 a link typed on a phone', () => {
  for (const u of ['Https://novaclip.org/a', 'HTTPS://novaclip.org/a', 'novaclip.org/a']) assert.equal(use('utm', { u, s: 'yt' }), 'https://novaclip.org/a?utm_source=yt', u);
  assert.equal(use('utm', { u: 'httpbin.org', s: 'yt' }), 'https://httpbin.org/?utm_source=yt');
  assert.equal(w.document.getElementById('u').getAttribute('autocapitalize'), 'off');
});
test('LANG-01 every choice on a list has its English word written down', () => {
  const bad = []; for (const t of T.ALL()) { if (t.go || t.gen || t.ai) continue; T.open(t.id, true); const h = w.document.getElementById('sBody').innerHTML; if (/<option>/.test(h)) bad.push(t.id); }
  assert.deepEqual(bad, []);
});
