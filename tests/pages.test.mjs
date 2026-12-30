/* Every page carries the same policy, the same referrer rule and the same guard
   against being put inside somebody else's page. Findings BE-51, BE-40, BE-41. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8');
const pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
test('one policy on every page, before any script', () => {
  const all = new Set();
  for (const f of pages) {
    const s = read(f), m = s.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    assert.ok(m, f); all.add(m[1]);
    assert.ok(s.indexOf(m[0]) < s.search(/<script/i), f + ': a script comes before the policy');
    assert.ok(s.includes('if(self!==top)') && s.includes('name="referrer"'), f);
  }
  assert.equal(all.size, 1);
});
test('no page loads a script from somewhere the policy does not name', () => {
  for (const f of pages) for (const m of read(f).matchAll(/<script[^>]+src=['"](https?:\/\/[^/'"]+)/g)) assert.equal(m[1], 'https://cdn.jsdelivr.net', f + ' ' + m[1]);
});
test('Google is asked for less, and its pass is not kept', () => {
  const s = read('analytics.html');
  const f = s.slice(s.indexOf('function ytProvider()'), s.indexOf('return provider;'));
  assert.deepEqual([...f.matchAll(/^  provider\.addScope\('([^']+)/gm)].map((m) => m[1].split('/').pop()), ['youtube.readonly', 'yt-analytics.readonly']);
  for (const p of ['analytics.html', 'parent.html', 'studio-channels.js']) assert.ok(!/localStorage\.setItem\('nc_yt', JSON\.stringify\(\{\s*t:/.test(read(p)), p);
});
test('R5-29 the notes about how the site is made are not on the site', () => {
  const list = readFileSync(new URL('_config.yml', dir), 'utf8').split('\n').map((l) => l.trim());
  for (const f of readdirSync(dir).filter((f) => /\.(md|toml|sh|mjs|jsx)$/.test(f) || /worker\.js$/.test(f))) assert.ok(list.includes('- ' + f), f + ' is served to everybody');
  assert.ok(!list.includes('- index.html'));
});
