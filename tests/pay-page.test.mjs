/* The pricing page and its neighbours: the real functions, cut out of the pages. */
import test from 'node:test'; import assert from 'node:assert/strict'; import { cut, store } from './helpers/money-rig.mjs';

test('R5-29 a damaged saved currency falls back to one with prices', () => {
  const guess = (saved, language = 'id-ID') => new Function('localStorage', 'navigator', 'CUR', cut('pricing.html', 'guessCurrency') + ';return guessCurrency();')(store(saved === null ? {} : { nc_currency: saved }), { language }, { eur: 1, usd: 1, idr: 1 });
  for (const bad of ['xyz', '[object Object]', 'constructor', 'EUR ', 'undefined']) assert.equal(guess(bad), 'idr', bad);
  assert.equal(guess('usd'), 'usd', 'a good one is kept'); assert.equal(guess(null, 'pt-PT'), 'eur');
});
