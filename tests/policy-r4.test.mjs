/* What the policies promise, held against the code and against each other. The English,
   Indonesian and Portuguese copies change together. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
const PRIV = ['privacy.html', 'privacy-id.html', 'privacy-pt.html'], TERMS = ['terms.html', 'terms-id.html'], raw = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const code = readdirSync(new URL('../', import.meta.url)).filter((f) => /\.(js|html)$/.test(f) && !/^(privacy|terms|policy|i18n)/.test(f)).map((f) => [f, raw(f)]);

test('R4SITE-01 no saved card is described: there is none', () => {
  for (const f of [...PRIV, ...TERMS]) assert.doesNotMatch(read(f), /last four digits|[Ee]mpat digit terakhir|quatro dígitos|that checkout is a demonstration|hanya demonstrasi|simulated purchase|Pembelian simulasi/, f);
  for (const f of TERMS) assert.match(read(f), /Stripe's own page|halaman milik Stripe sendiri/, f);
});
test('R4SITE-02 no list of sign-in attempts is promised', () => {
  for (const f of PRIV) assert.doesNotMatch(read(f), /sign-in attempts|percobaan masuk|tentativas de início de sessão/, f);
});
