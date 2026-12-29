/* Which clip is on at a cut, by the export's own clock. The whole export is checked in a real
   browser by tests/browser/cut-frames.cjs; this is the arithmetic, on the real functions. */
import test from 'node:test'; import assert from 'node:assert'; import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../editor-export-offline.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8');
const line = /function virtualNow\(\) \{[^\n]*\}/.exec(src)[0];
const early = (code, fps, base) => { let n = 0; const at = new Function('baseReal', 'fps', 'frames', code + ' return virtualNow();');
  for (let f = 1; f < 2000; f++) { const t = (at(base, fps, f) - at(base, fps, 0)) / 1000; if (!(t >= f / fps) || t >= (f + 1) / fps) n++; } return n; };
test('no frame is drawn a hair before its own cut', () => {
  const old = 'function virtualNow() { return baseReal + (frames * 1000 / fps); }';
  assert.ok(early(old, 30, 12345.678) > 100, 'control: the old clock really was early');
  for (const fps of [24, 25, 30, 50, 60]) for (const base of [0.1, 12345.678, 9876543.21]) assert.equal(early(line, fps, base), 0, fps + ' fps');
});
test('a slow drawing is not charged to the decoder', () => {
  const part = src.slice(src.indexOf('  var waitMs = 1'), src.indexOf('  /* fn after ms on that clock'));
  let now = 1000; const c = new Function('REAL_NOW', part + ' return { tickWait, WAIT_NOW };')(() => now);
  c.tickWait(); const a = c.WAIT_NOW(); for (let i = 0; i < 5; i++) { now += 900; c.tickWait(); } assert.equal(c.WAIT_NOW() - a, 500);
  const b = c.WAIT_NOW(); for (let i = 0; i < 50; i++) { now += 16; c.tickWait(); } assert.equal(c.WAIT_NOW() - b, 800);
});
test('the page says where each clip is, and the export reads it', () => {
  assert.ok(html.includes('{V.__ncAt=b;if(Math.abs(V.currentTime-b)>.25)')); assert.ok(/function dueAt\(v\)/.test(src));
});
