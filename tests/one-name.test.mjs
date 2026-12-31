/* Two repairs each added a function `news` to teenverse.js; the second replaced the first
   without a word and Socials stopped loading. One name, one function, in each script. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const bodies = (f) => { const s = readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n'); return f.endsWith('.js') ? [s] : [...s.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]); };
/* A block starts at a line without indentation; inside it, the same name at the same depth. */
export function twice(s) {
  const out = []; let seen = new Map();
  for (const l of s.split('\n')) {
    if (/^[^\s*/]/.test(l)) seen = new Map([...seen].filter(([k]) => k.startsWith('0:')));
    const m = /^( *)(?:async )?function\*? ([\w$]+)/.exec(l); if (!m || m[1].length > 2) continue;
    const k = m[1].length + ':' + m[2]; if (seen.has(k)) out.push(m[2]); seen.set(k, 1);
  }
  return out;
}
test('no script has two functions of one name side by side', () => {
  assert.deepEqual(twice('(function () {\n  function news() {\n  }\n  function news() {\n  }\n})();'), ['news'], 'control');
  assert.deepEqual(twice('(function () {\n  function a() {\n  }\n})();\n(function () {\n  function a() {\n  }\n})();'), [], 'control: two blocks');
  for (const f of readdirSync(root).filter((x) => /\.(js|html)$/.test(x) && x !== 'editor.html')) bodies(f).forEach((s) => assert.deepEqual(twice(s), [], f));
});
