/* WHAT COUNTS AS A FINISHED VIDEO: one that went up or was recorded, not a question to the AI.
   The real handlers, taken out of their pages.  SRC=/another/copy reads it from there. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(process.env.SRC ? process.env.SRC + '/' + f : new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const cut = (s, from, to) => { const i = s.indexOf(from), j = s.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return s.slice(i, j); };

const send = async (upload) => {
  const did = [], window = { logSkill: (k) => did.push(k) }, p = { file: {}, st: { yt: {} }, caps: {}, when: 0 };
  const fn = new Function('window', 'keep', 'list', 'yts', 'locked', 'lock', 'pct', 'Y', 'tagList', 'mark', 'settle', 'chans', 'change', 'fixed', 'say', 't', 'MIN', 'var live = 0;' + cut(read('studio-post.js'), 'function timed(p) {', '  var live = 0;') + 'return sendYt;')(
    window, async () => p, () => {}, () => true, () => false, (q, a) => a(), () => {}, () => ({ upload }), () => [], () => {}, async () => {}, () => {}, async (q, a) => { a(q); return q; }, () => false, () => {}, (k) => k, 6e4);
  await fn(p); return [p.st.yt.s, did.join()];
};
test('R4NOVA-13 a video that went up counts once, one that failed does not', async () => {
  assert.deepEqual(await send(async () => ({ id: 'v', privacy: 'public' })), ['live', 'editing']);
  assert.deepEqual(await send(async () => { throw Object.assign(new Error(), { code: 'net' }); }), ['fail', '']);
});
test('R4NOVA-13 a plan or a movement from the AI is a question, not a video', () => {
  for (const [f, from, to] of [['publish.html', 'const steps = (j.steps', '/* ---- 4.'], ['animator.js', 'mot = sanitise(j);', '/* ---- recording']]) {
    const logs = [...cut(read(f), from, to).matchAll(/logSkill\('(\w+)'\)/g)].map((m) => m[1]);
    assert.deepEqual(logs, ['ai_ask'], f);
  }
});
const record = (ms, size) => {
  const did = [], el = {}, $ = () => el; let t = 0, made;
  class Rec { constructor() { made = this; } start() {} stop() { this.ondataavailable({ data: { size } }); this.onstop(); } static isTypeSupported() { return true; } }
  const body = cut(read('animator.js'), "$('ncPaRec').onclick = () => {", "say('wait', 'Recording") + '};';
  const window = { logSkill: (k) => did.push(k) };
  new Function('$', 'say', 'window', 'MediaRecorder', 'cv', 'document', 'URL', 'Blob', 'Date', 'setTimeout', 'start', 'stop', 'let rec = null; const cut = {};' + body)($, () => {}, window, Rec, { captureStream() {} },
    { createElement: () => ({ click() {} }) }, { createObjectURL: () => '', revokeObjectURL() {} }, class { constructor() { this.size = size; } }, { now: () => t }, () => {}, () => {}, () => {});
  el.onclick(); t = ms; made.stop(); return did.join();
};
test('R4NOVA-13 a recorded animation counts, one stopped at once does not', () => {
  assert.equal(record(6000, 90000), 'editing');
  assert.equal(record(300, 90000), '');
  assert.equal(record(6000, 100), '');
});
