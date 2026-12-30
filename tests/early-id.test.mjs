import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { build } from '../scratchpad/build-id-early.mjs';
test('R3H-06 the early Indonesian file is up to date (node scratchpad/build-id-early.mjs)', () => { assert.ok(fs.readFileSync('i18n-id-early.js', 'utf8') === build()); });
test('every page that is mostly text asks for it first', () => {
  for (const f of fs.readdirSync('.').filter((x) => x.endsWith('.html'))) { const s = fs.readFileSync(f, 'utf8'), has = s.includes('i18n-id-early.js');
    assert.equal(has, !/^(editor|photo|trends|typing|app|404|offline|privacy-id|privacy-pt|terms-id)\.html$/.test(f), f); if (has) assert.ok(s.indexOf('i18n-id-early.js') < s.indexOf('nova.js'), f); }
});
