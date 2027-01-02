/* NOTHING IS WORKED OUT FROM YOUTUBE'S NUMBERS. Its rules for the API forbid it, so this
   looks for the things that used to do it coming back. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs'; import { langFiles } from './helpers/lang.mjs';
const dir = new URL('../', import.meta.url), pages = readdirSync(dir).filter((f) => /\.(js|html)$/.test(f) && f !== "app.html" && !/^i18n|worker\.js$/.test(f)).concat(langFiles);   /* nova.js's other languages, now in lang/ */
test('no page has them, and none is sold', () => {
  for (const f of pages) { const s = readFileSync(new URL(f, dir), 'utf8'); for (const re of [/fair[ _-]?fight/i, /NC_CREATOR|creator-level\.js/, /ncPayEstimate/, /avg(erage)? views (per|\/) video/i, /every upload rated/i, /NC_RANK\.posted/, /likes\s*\/\s*v\.views/, /views\s*\/\s*days/]) assert.ok(!re.test(s), f + ' ' + re); }
  assert.ok(!existsSync(new URL('creator-level.js', dir)));
});
