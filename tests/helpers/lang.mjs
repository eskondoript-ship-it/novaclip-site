/* Since PH-20 nova.js holds English only; every other language is in lang/<code>.js, which
   hands its words to ncLangIn(code, { key: "..." }). These read them for the tests that used
   to read all twenty out of nova.js, so that they still check every language. */
import { readFileSync, readdirSync } from 'node:fs'; import vm from 'node:vm';
const dir = new URL('../../lang/', import.meta.url);
export const langFiles = readdirSync(dir).filter((f) => /^[a-z]{2}\.js$/.test(f)).sort().map((f) => 'lang/' + f);
export const langRaw = (code) => readFileSync(new URL(code + '.js', dir), 'utf8');
/* the text of all of them, for "this wording is nowhere" */
export const langText = langFiles.map((f) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8')).join('\n');
export const words = (code) => { let out = null; vm.runInNewContext(langRaw(code), { ncLangIn: (c, w) => { if (c !== code) throw new Error(code + '.js says it is ' + c); out = w; } }); return out; };
/* nova.js's table with every language put back where tr() finds it: table[key][code].
   `some` for a table that is only a few of the keys. */
export const whole = (table, some) => { for (const f of langFiles) { const c = f.slice(5, 7), w = words(c); for (const k in w) if (table[k]) table[k][c] = w[k]; else if (!some) throw new Error(f + ' has ' + k + ', which nova.js does not'); } return table; };
