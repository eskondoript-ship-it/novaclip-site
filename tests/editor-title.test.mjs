/* TITLES (EDIT-20, EDIT-03): Typing shows every letter and then stands still, and no emoji is ever cut in two. The
   bundle's own drawing function, on a stand-in canvas that writes down what it is told to draw. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { editor } from './helpers/editor-store.mjs';
const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8'), a = html.indexOf('function yh(e,t,n,r,i){'), src = html.slice(a, html.indexOf('function vh(){', a));
const e = editor(), yh = new Function('window', 'return ' + src)(e.w);
const draw = (content, duration, at, more = {}) => { const out = [], ctx = new Proxy({}, { get: (t, k) => k in t ? t[k] : k === 'measureText' ? (s) => ({ width: [...s].length * 40 }) : k === 'fillText' ? (s) => out.push(s) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}, set: (t, k, v) => (t[k] = v, true) });
  yh(ctx, { duration, transform: { scale: 1 }, keyframes: {}, text: { content, animation: 'typing', fontSize: 72, lineHeight: 1.2, align: 'center', ...more } }, 1920, 1080, at); return out; };
const frames = (content, duration, fps, more) => Array.from({ length: Math.round(duration * fps) }, (_, i) => draw(content, duration, i / fps, more));
const whole = (s) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(s);

test('Typing reaches the last letter and stands still', () => {
  const long = 'abcde fghi '.repeat(10).slice(0, 100).trim();
  for (const fps of [24, 60]) for (const [s, d] of [['S', 1], ['SELAMAT', 1.5], ['Halo \u{1F1EE}\u{1F1E9}\u{1F44D}', 2], ['Keluarga \u{1F468}\u200D\u{1F469}\u200D\u{1F467}', 2], [long, 1]]) {
    const f = frames(s, d, fps), full = draw(s, d, 0, { animation: 'none' });
    assert.deepEqual(f.at(-1), full, s + ' at ' + fps); assert.deepEqual(f[Math.ceil(f.length * .6) + 1] || f.at(-1), full, 'done after 60% of the clip');
    assert.ok(f.flat().every(whole), 'no half sign'); assert.ok(f[0].join('').length > 0, 'something is there from the first frame');
  }
  assert.ok(draw('SELAMAT', 1.5, 0)[0].length < 7, 'and it does type');
  assert.equal(draw('SELAMAT', 30, .43)[0], 'SELAMAT', 'a long clip is not typed over half a minute');
});
test('flags and families come whole, one line after the other', () => {
  const seen = new Set(frames('\u{1F1EE}\u{1F1E9}\u{1F468}\u200D\u{1F469}\u200D\u{1F467}', 2, 30).flat()); assert.deepEqual([...seen], ['\u{1F1EE}\u{1F1E9}', '\u{1F1EE}\u{1F1E9}\u{1F468}\u200D\u{1F469}\u200D\u{1F467}']);
  const two = frames('AB\nCD', 2, 60).map((f) => f.join('|')); assert.deepEqual([...new Set(two)], ['A', 'AB', 'AB|C', 'AB|CD']);
});
test('control: other animations draw the whole title at once', () => { for (const animation of ['none', 'bounce', 'zoom']) assert.deepEqual(draw('AB\nCD', 2, .5, { animation }), ['AB', 'CD']); });
test('a row of emoji breaks between two of them (EDIT-03)', () => {
  const ctx = (w) => ({ font: 'x' + w, measureText: (s) => ({ width: s.length * w }) });
  for (const w of [31, 37, 53]) for (const s of ['\u{1F602}'.repeat(40), '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'.repeat(12), '\u{1F1EE}\u{1F1E9}'.repeat(30)]) {
    const l = e.w.__ncWrapText(ctx(w), { text: {}, transform: { scale: 1 } }, [s], 1000); assert.ok(l.length > 1); assert.equal(l.join(''), s);
    assert.ok(l.every(whole)); assert.ok(l.every((x) => !/^\u200D|\u200D$/.test(x)), 'a family stays together'); if (s[1] === '\uDDEE') assert.ok(l.every((x) => x.length % 4 === 0), 'and so does a flag'); }
  const k = e.w.__ncWrapText(ctx(37), { text: {}, transform: { scale: 1 } }, ['wk'.repeat(40)], 1000); assert.ok(k.length > 1 && k.join('') === 'wk'.repeat(40), 'control: plain letters');
});
