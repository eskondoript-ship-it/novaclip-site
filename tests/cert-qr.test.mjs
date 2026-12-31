/* The QR code on a certificate is read back here, module by module. node --test tests/cert-qr.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync('pricing.html', 'utf8'), a = s.indexOf('function certQr('), qr = new Function('L', 'return (' + s.slice(a, s.indexOf('\nfunction certKeyFor', a)) + ')')((en) => en);
const read = (svg) => {
  const N = 33, m = Array.from({ length: N }, () => Array(N).fill(0)); for (const x of svg.matchAll(/M(\d+) (\d+)h1v1/g)) m[x[2] - 4][x[1] - 4] = 1;
  const fixed = (r, c) => (r < 9 && c < 9) || (r < 9 && c > 24) || (r > 24 && c < 9) || r === 6 || c === 6 || (Math.abs(r - 26) < 3 && Math.abs(c - 26) < 3), bits = [];
  for (let c = 32, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < N; i++) for (const x of [c, c - 1]) { const r = up ? 32 - i : i; if (!fixed(r, x)) bits.push(m[r][x] ^ ((r + x) % 2 ? 0 : 1)); } }
  const by = []; for (let i = 0; i + 8 <= bits.length; i += 8) by.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const d = [0, 1].flatMap((k) => Array.from({ length: 32 }, (_, i) => by[i * 2 + k])), b = d.map((x) => x.toString(2).padStart(8, '0')).join(''), n = parseInt(b.slice(4, 12), 2);
  return Buffer.from(Array.from({ length: n }, (_, i) => parseInt(b.slice(12 + i * 8, 20 + i * 8), 2))).toString();
};
test('REST-06 the code on a certificate opens the check page with its number', () => {
  for (const t of ['https://novaclip.org/verify.html?c=NC-BA-AB2C-DEFG-HJKM', 'https://novaclip.org/verify.html?c=NC-MA-9XYZ-2345-6789']) assert.equal(read(qr(t)), t);
  assert.equal(qr('x'.repeat(63)), '', 'too long for it: none, rather than a wrong one');
});
