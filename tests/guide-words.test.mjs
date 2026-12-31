/* The "?" walkthroughs describe the page they are about (LEARN-16). */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('nova-guide.js');
const GUIDE = new Function(src.slice(src.indexOf('  var GUIDE = {'), src.indexOf('  var GENERIC')) + ';return GUIDE;')();
const words = (g) => [g.what, ...g.steps, g.tip || ''].join(' ');
const page = (f) => { let t = read(f); for (const m of t.matchAll(/<script[^>]+src=['"]([^'"?]+)/g)) if (existsSync(new URL('../' + m[1], import.meta.url)) && !/^(nova-guide|nova-help|nova-ask|i18n)/.test(m[1])) t += read(m[1]);
  if (f === 'editor.html') for (const x of readdirSync(new URL('..', import.meta.url))) if (/^editor-.*\.js$/.test(x)) t += read(x); return t.replace(/&rsquo;/g, '’'); };
test('every word in bold or in “quotes” is on the page', () => {
  const bad = []; let n = 0;
  for (const [f, g] of Object.entries(GUIDE)) { assert.ok(existsSync(new URL('../' + f, import.meta.url)), f); const t = page(f);
    for (const m of words(g).matchAll(/<b>(.*?)<\/b>|“(.*?)”/g)) { n++; if (!t.includes(m[1] || m[2])) bad.push(f + ': ' + (m[1] || m[2])); } }
  assert.ok(n > 15); assert.deepEqual(bad, []);
});
test('nothing that is gone, and no promise that is not kept', () => {
  assert.doesNotMatch(words(GUIDE['coder.html']), /tutor|Pick a language|output panel|nothing you write is sent/i); assert.match(words(GUIDE['coder.html']), /sent to the AI/);
  assert.doesNotMatch(words(GUIDE['ai.html']), /cached|instant/i); assert.doesNotMatch(words(GUIDE['analytics.html']), /sample|out of 10|score/i);
  assert.doesNotMatch(words(GUIDE['trends.html']), /Scripts<\/b> →/); assert.doesNotMatch(words(GUIDE['progress.html']), /Arena/);
  const list = read('pricing.html').match(/<option value=['"][a-z]{3}['"]/g).length;
  assert.match(words(GUIDE['pricing.html']), new RegExp('(in|shown in) ' + ['', '', '', '', '', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][list] + ' currencies'));
});
