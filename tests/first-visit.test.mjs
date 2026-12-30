/* The name asked for on a first visit, and the picture behind a page that has a video of its own.
   SRC=/another/copy reads nova.js there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(process.env.SRC ? process.env.SRC + '/nova.js' : new URL('../nova.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (from, to) => { const i = s.indexOf(from), j = s.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return s.slice(i, j); };
const name = (typed) => {
  const kept = {}, el = { value: typed, setAttribute() {}, focus() {} }; let on = false;
  const window = { ncModerate: (v) => ({ ok: !/rude/.test(v) }), dispatchEvent() {} };
  new Function('window', 'ncModerate', 'nameIn', 'tr', 'toStep2', 'localStorage', 'CustomEvent', cut('    function saveName() {', '\n    }\n') + '\n}\nsaveName();')(
    window, window.ncModerate, el, (x) => x, () => { on = true; }, { setItem: (k, v) => { kept[k] = v; } }, class {});
  return [kept.nc_name, on];
};
test('R4NOVA-18 the first name goes through the same filter as the others', () => {
  assert.deepEqual(name('rude name'), [undefined, false]);
  assert.deepEqual(name('Rina'), ['Rina', true]);
  assert.deepEqual(name(''), [undefined, true]);
});
const photo = (video) => {
  const set = [], root = { style: { setProperty: (k) => set.push(k), removeProperty() {} }, getAttribute: (k) => (k === 'data-bgvideo' && video ? '1' : null), setAttribute() {}, removeAttribute() {} };
  const p = { id: 'gaming', photo: 'x.jpg', img: 'x.jpg', bg: 'x.jpg' }, C = new Proxy({}, { get: () => () => p }), any = new Proxy(function () {}, { get: () => any, apply: () => any });
  let looked = false; const w = { get NC_CATEGORY() { return new Proxy(C, { get: (t, k) => { if (k === 'presetOf') return () => { looked = true; return null; }; return t[k]; } }); } };
  try { new Function('window', 'document', 'localStorage', cut('function ncCategoryPhoto() {', '\n}\n') + '\n}\nncCategoryPhoto();')(w, { documentElement: root }, { getItem: () => null }); } catch (e) {}
  return looked;
};
test('R4NOVA-20 a video of their own is not covered by the picture of the category', () => {
  assert.equal(photo(true), false);
  assert.equal(photo(false), true);
});
