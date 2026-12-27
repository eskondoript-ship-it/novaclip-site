import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const block = (s) => { const a = s.indexOf('/* NC-CARE-BEGIN'), b = s.indexOf('/* NC-CARE-END */'); return s.slice(a, b); };
const care = new Function(block(read('moderation-rules.js')) + '; return NC_CARE;')();
test('concrete misses are now heard (R4AI-01)', () => {
  const must = ['i cut myself on purpose', 'i took too many pills', 'nobody would miss me if i was gone',
    'the world would be better off without me', 'they would be better off without me',
    'aku mau tidur selamanya', 'aku pengen ngilang selamanya', 'semua orang lebih baik tanpa aku'];
  assert.deepEqual(must.filter((s) => !care(s)), []);
});
test('everyday sentences still get no helpline (no new false alarms)', () => {
  const ok = ['i need to take my pills tonight', 'i took my vitamins this morning',
    'dont want to wake up for school tomorrow', 'nobody misses the old youtube layout',
    'minum obat dulu ya biar sembuh', 'tidur dulu ah ngantuk banget', 'this boss keeps killing me'];
  assert.deepEqual(ok.filter((s) => care(s)), []);
});
