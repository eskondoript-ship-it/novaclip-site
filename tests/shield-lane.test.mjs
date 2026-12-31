/* The Family Shield and the Family Dashboard: rules, PIN waits, parents' routes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../family-filter.js');
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/* one whole function out of a file, by its name */
function cut(src, name) {
  const at = src.search(new RegExp('(?:async )?function ' + name + '\\(')); assert.ok(at >= 0, name + ' is gone');
  let d = 0, i = src.indexOf('{', src.indexOf(')', at)); const from = at;
  for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && !--d) return src.slice(from, i + 1); }
}
const PARENT = read('parent.html');

/* the real background.js on a storage of its own, with a clock that can be set */
async function shield() {
  const store = {}, heard = {}, clock = { now: Date.UTC(2026, 11, 31, 9) };
  const D = class extends Date { constructor(...a) { a.length ? super(...a) : super(clock.now); } static now() { return clock.now; } };
  const on = (n) => ({ addListener: (f) => { (heard[n] = heard[n] || []).push(f); } });
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const chrome = { runtime: { id: 'x', lastError: undefined, getManifest: () => ({ version: '9', content_scripts: [] }), getURL: (p) => 'chrome-extension://x/' + p, onMessage: on('own'), onMessageExternal: on('site'), onInstalled: on('inst'), openOptionsPage() {} },
    storage: { local: { get: async (k) => { const o = {}; for (const n of [].concat(k)) if (n in store) o[n] = copy(store[n]); return o; }, set: async (o) => { Object.assign(store, copy(o)); } } } };
  vm.runInNewContext(read('extension/background.js'), { chrome, crypto, TextEncoder, Uint8Array, Date: D, console, setTimeout });
  const ask = (n, m, s) => new Promise((yes) => { for (const f of heard[n]) if (f(m, s, yes) === true) break; });
  return { store, clock, site: (m) => ask('site', m, { origin: 'https://novaclip.org' }), own: (m) => ask('own', m, { id: 'x', url: 'chrome-extension://x/options.html' }) };
}

test('EXT-02 a wait made on a wrong clock is over when the clock is right again', async () => {
  const s = await shield(), YEAR = 365 * 864e5, save = (pin) => s.site({ type: 'ncfs-settings', pin, settings: F.defaults('tween') });
  assert.equal((await s.own({ type: 'ncfs-set-pin', pin: '80513' })).ok, true);
  s.clock.now += YEAR; for (let i = 0; i < 5; i++) await save('11111');
  assert.equal((await save('80513')).error, 'locked', 'still on the wrong clock: wait');
  s.clock.now -= YEAR; assert.equal((await save('80513')).ok, true);
  /* a wrong one instead: the count is kept, so it waits, but never longer than 15 minutes */
  s.clock.now += YEAR; for (let i = 0; i < 9; i++) { await save('11111'); s.clock.now += 16 * 60000; }
  s.clock.now -= YEAR; const w = await save('11111'); assert.equal(w.error, 'locked'); assert.ok(w.minutes <= 15, String(w.minutes));
});
test('EXT-02 with a right clock the wait holds, and setting the clock back an hour does not lengthen it', async () => {
  const s = await shield(), save = (pin) => s.site({ type: 'ncfs-settings', pin, settings: F.defaults('tween') });
  await s.own({ type: 'ncfs-set-pin', pin: '80513' });
  for (let i = 0; i < 5; i++) await save('11111');
  assert.equal((await save('80513')).error, 'locked');
  s.clock.now -= 3600e3; const w = await save('80513'); assert.ok(w.ok || w.minutes <= 15, JSON.stringify(w));
  s.clock.now += 3600e3 + 61e3; assert.equal((await save('80513')).ok, true);
});
