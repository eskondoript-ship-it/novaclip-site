/* WHAT THE BUNDLE LISTENS TO AND DRAWS (EDIT-25, EDIT-29), with the bundle's own functions. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../editor.html', import.meta.url), 'utf8'), a = html.indexOf('function Za(e,t={})'), src = html.slice(a, html.indexOf('async function ih(', a)).replace(/async\s*$/, '');
const R = 8000, S = 18, speech = (t) => (t % 6 < 4.5 ? .3 * Math.sin(t * 900) * (.6 + .4 * Math.sin(t * 20)) : 0);
const find = (chans, amp = 1) => { const window = { AudioContext: class { async decodeAudioData() { return { duration: S, sampleRate: R, numberOfChannels: chans.length, getChannelData: (i) => Float32Array.from({ length: R * S }, (_, n) => amp * chans[i](n / R)) }; } close() {} } }, fetch = async () => ({ arrayBuffer: async () => new ArrayBuffer(1) }); return new Function('window', 'fetch', 'return ' + (/^async/.test(src) ? '' : 'async ') + src)(window, fetch)('x'); };
const gaps = (r) => r.silent.map((s) => [+s.start.toFixed(1), +s.end.toFixed(1)]), none = () => 0;
test('a voice on either side, or one on each, is heard', async () => {
  const both = gaps(await find([speech, speech])); assert.equal(both.length, 3, JSON.stringify(both));
  assert.deepEqual(gaps(await find([speech])), both); assert.deepEqual(gaps(await find([speech, none])), both); assert.deepEqual(gaps(await find([none, speech])), both, 'right side only'); assert.deepEqual(gaps(await find([speech, speech], .01)), both, 'very quiet');
  assert.equal((await find([none, none])).loud.length, 0, 'control: silence');
  assert.deepEqual(gaps(await find([(t) => t < 9 ? speech(t) : 0, (t) => t >= 9 ? speech(t) : 0])), both, 'an interview');
});
test('one bang does not turn soft words into silence', async () => {
  const soft = (t) => speech(t) * (t % 6 > 3 ? .16 : 1); const calm = gaps(await find([soft])); assert.deepEqual(gaps(await find([(t) => t > 1 && t < 1.12 ? Math.sin(t * 3000) : soft(t)])), calm); assert.equal(calm.length, 3);
});
test('"Turn" arrives once and stays readable', () => {
  const m = /rotate3d"\)\{const N=([^;]+);e\.transform\(Math\.cos\(N\*Math\.PI\/180\)/.exec(html); const w = (i) => Math.cos(new Function('i', 'return ' + m[1])(i) * Math.PI / 180);
  for (const t of [0, .6, .9, 1.5, 3, 30]) assert.ok(Math.abs(w(t) - 1) < 1e-9, t + ': ' + w(t)); assert.ok(w(.3) < -.9, 'control: it does turn');
});
