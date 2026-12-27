import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../family-filter.js');
const S = F.defaults('tween');
const b = (title, extra) => F.check(Object.assign({ platform: 'youtube', title }, extra || {}), S).blocked;

test('glued hashtags and search words are blocked (R4FAM-01)', () => {
  for (const t of ['#slotgacor', '#slotgacor #judionline', 'slotgacor hari ini',
                   '#judislot', '#openbo jakarta', '#freerobux generator', 'robuxgratis',
                   '#freev bucks'])
    assert.ok(b(t, { platform: 'tiktok' }), 'should block: ' + t);
});
test('leet/digit gambling and adult are blocked (R4FAM-01)', () => {
  for (const t of ['judi 0nline', 'sl0t g4c0r', 'p0rn', 'p0rn!'])
    assert.ok(b(t), 'should block: ' + t);
});
test('zero-width characters inside a word do not hide it (R4FAM-01)', () => {
  assert.ok(b('por\u200Bn hub tonight'));
  assert.ok(b('slot\u200Dgacor', { platform: 'tiktok' }));
});
test('a negated caveat does not clear a match (R4FAM-02)', () => {
  assert.ok(b('FREE ROBUX GENERATOR NO SCAM 2026'));
  assert.ok(b('slot gacor terpercaya anti penipuan'));
  assert.ok(b('judi online tanpa penipuan'));
});
test('nothing clears the always-block adult list (R4FAM-02)', () => {
  for (const t of ['onlyfans consent', 'xnxx review', 'xhamster documentary'])
    assert.ok(b(t), 'should block: ' + t);
});
test('CONTROLS: real caveats and homework still get through', () => {
  for (const t of ['the free robux scam, exposed', 'gambling addiction documentary',
                   'bahaya judi online, jangan tertipu', 'how scams work and how to avoid them',
                   'analysis of the grapes of wrath', 'assassin\'s creed gameplay',
                   'minecraft gun mod showcase'])
    assert.ok(!b(t), 'should allow: ' + t);
});
