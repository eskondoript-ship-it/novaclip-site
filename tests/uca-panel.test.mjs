/* THE HYPE LAB PANEL'S OWN WORK (hype-uca.js): the words typed in become timed lines, the AI's table becomes
   the calculator's input, and open questions are counted. The real files are run, not a copy. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const sent = []; let answers = [];
const win = { NC_AI_WORKER_URL: 'https://ai.example' };
const box = { window: win, self: win, addEventListener() {}, localStorage: { getItem: () => 'en' }, document: {},
  fetch: async (u, i) => { const b = JSON.parse(i.body); sent.push(b); const a = answers.shift() || {}; return { ok: !a.status, status: a.status || 200, json: async () => a.body || { candidates: [{ content: { parts: [{ text: '{"questions":[]}' }] } }] } }; } };
vm.createContext(box);
for (const f of ['uca-core.js', 'hype-uca.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), box);
const P = win.NC_UCA_PANEL, U = win.NC_UCA, j = (x) => JSON.parse(JSON.stringify(x));
const lines = (raw, d = 60) => j(P.parseLines(raw, d)).segments.map((s) => s.start + ' ' + s.text);

/* ---- R5-15 ---- */
test('no line is dropped: lines that share a time are joined', () => {
  assert.deepEqual(lines('This phone cost me one dollar\n0:00 I bought it yesterday\n0:10 it works'), ['0 This phone cost me one dollar I bought it yesterday', '10 it works']);
  assert.deepEqual(lines('0:00 a\n0:05 first\n0:05 second\n0:09 c'), ['0 a', '5 first second', '9 c']);
  assert.deepEqual(lines('0:03 a\nno time one\nno time two\n0:03 b'), ['0 a no time one no time two b']);
});
test('one mistyped time does not push the others to the end', () => {
  assert.deepEqual(lines('0:00 a\n0:50 b\n0:10 c\n0:15 d'), ['0 a', '5 b', '10 c', '15 d']);
  assert.deepEqual(lines('0:10 a\n0:20 b\n0:05 c\n0:30 d'), ['0 a', '20 b', '25 c', '30 d']);
});
test('every word typed is in what is sent', () => {
  const raw = Array.from({ length: 70 }, (_, k) => 'w' + k + ' ' + 'x'.repeat(40) + ' e' + k).join('\n');
  const p = P.buildPrompt('t', P.parseLines(raw, 60), 60);
  for (let k = 0; k < 70; k++) assert.ok(p.includes('w' + k + ' ') && p.includes(' e' + k), 'line ' + k);
  const long = 'start ' + 'word '.repeat(200) + 'end-of-it'; assert.ok(P.buildPrompt('t', P.parseLines(long, 60), 60).includes('end-of-it'));
});
test('CONTROL: times that are right stay as typed', () => {
  assert.deepEqual(lines('0:00 a\n0:12 b\n1:05 c', 90), ['0 a', '12 b', '65 c']);
  assert.deepEqual(lines('5 seconds later it broke\n3 strikes and out\n12s then the reveal', 30), ['0 5 seconds later it broke', '6 3 strikes and out', '12 then the reveal']);
});

/* ---- R5-14 ---- */
const parsed = P.parseLines('0:00 one\n0:10 two\n0:20 three', 30), R = { e: 1, a: 1, s: 1, n: 1 };
const q = (id, more) => Object.assign({ id, text: id, kind: 'question', introducedSegment: 0, relevance: 0.8, confusion: 0.1, threat: 0, confidence: 0.9 }, more);
const table = () => ({ segments: [], questions: [q('q1', { kind: 'promise' }), q('q2')], events: [{ segment: 0, question: 'q1', raises: R }, { segment: 0, question: 'q2', raises: R }, { segment: 2, question: 'q1', kind: 'full', closure: 1 }] });
const go = (t) => { const i = P.toInput(t, 't', parsed, 30), r = U.run(i); return { i, r, ok: r.ok, left: i.leftOut, qs: r.ok ? r.questions.map((x) => x.id).join() : r.errors.join() }; };
test('CONTROL: a right table passes whole', () => { const g = go(table()); assert.deepEqual([g.ok, g.left, g.qs], [true, 0, 'q1,q2']); });
test('one small slip costs one row, not the whole answer', () => {
  const many = table(); many.questions = Array.from({ length: 13 }, (_, k) => q('q' + (k + 1))); many.events.push({ segment: 1, question: 'q13', raises: R });
  let g = go(many); assert.equal(g.ok, true, g.qs); assert.equal(g.r.questions.length, 12); assert.equal(g.left, 2);
  const words = table(); words.events[2].kind = 'Full'; g = go(words); assert.deepEqual([g.ok, g.left], [true, 0]); assert.equal(g.r.questions[0].final, 0);
  words.events[2] = { segment: 2, question: 'q1', kind: 'answered' }; g = go(words); assert.deepEqual([g.ok, g.left, g.r.ok && g.r.questions[0].final], [true, 0, 0]);
  const text = table(); text.events[2].segment = '2'; text.questions[0].relevance = '0.8'; text.questions[1].introducedSegment = '1'; g = go(text); assert.deepEqual([g.ok, g.left], [true, 0], g.qs); assert.equal(g.r.questions[1].introduced, 10);
  const deps = table(); deps.questions[0].dependsOn = [{ id: 'q9', weight: 1 }, 'q2']; g = go(deps); assert.deepEqual([g.ok, g.left], [true, 0], g.qs); assert.deepEqual(j(g.r.questions[0].dependsOn), [{ id: 'q2', weight: 1 }]);
  const bad = table(); bad.questions[1].relevance = 7; g = go(bad); assert.deepEqual([g.ok, g.left, g.qs], [true, 2, 'q1'], 'a score out of range drops that question and what is about it');
  const ev = table(); ev.events.push({ segment: 99, question: 'q1', kind: 'full' }, null, { segment: 1, question: 'q1', kind: 'full', closure: 4 }); g = go(ev); assert.deepEqual([g.ok, g.left], [true, 3], g.qs);
  const same = table(); same.questions.push(q('q1')); same.questions[1].sameAs = 'nobody'; g = go(same); assert.deepEqual([g.ok, g.left, g.qs], [true, 1, 'q1,q2']);
  const ring = table(); ring.questions[0].sameAs = 'q2'; ring.questions[1].sameAs = 'q1'; g = go(ring); assert.equal(g.ok, true, g.qs);
});
test('CONTROL: a table with nothing right in it is still refused, with the reason', () => {
  const bad = table(); bad.questions.forEach((x) => { x.relevance = 7; }); const g = go(bad); assert.equal(g.ok, false); assert.match(g.qs, /relevance/);
  const none = table(); none.questions = []; none.events = []; assert.equal(go(none).ok, true, 'no questions found is a result, not an error');
});

/* ---- R5-16 ---- */
test('a promise that is never answered is open, however long ago it was made', () => {
  const p90 = P.parseLines('0:00 I will show you the secret\n0:30 b\n1:00 c', 90);
  const t = { questions: [q('q1', { kind: 'promise', introducedSegment: 0, relevance: 1 }), q('q2')], events: [{ segment: 0, question: 'q1', raises: R }, { segment: 0, question: 'q2', raises: R }, { segment: 1, question: 'q2', kind: 'full' }] };
  const r = U.run(P.toInput(t, 't', p90, 90)); assert.ok(r.questions[0].final < 0.25, 'its score has faded: ' + r.questions[0].final);
  assert.ok(r.findings.some((f) => f.code === 'promise_not_kept'));
  assert.deepEqual([r.questions[0].open, r.questions[1].open], [true, false], 'control: the answered one is not open');
  assert.deepEqual(j(P.tally(r)), { raised: 2, closed: 1, open: 1 });
});

/* ---- R5-17 ---- */
test('the model is asked to answer, not to think out loud', async () => {
  sent.length = 0; answers = []; await P.askAI('x');
  assert.deepEqual(sent[0].payload.generationConfig.thinkingConfig, { thinkingBudget: 0 }); assert.equal(sent.length, 1);
  sent.length = 0; answers = [{ status: 400, body: { error: 'Request contains an invalid argument.' } }, {}]; await P.askAI('x');
  assert.equal(sent.length, 2); assert.equal('thinkingConfig' in sent[1].payload.generationConfig, false, 'a model that does not know the setting is asked once more without it');
  sent.length = 0; answers = [{ status: 429, body: { error: 'Enough for today' } }]; await assert.rejects(P.askAI('x'), /Enough/); assert.equal(sent.length, 1, 'control: any other refusal is not asked again');
  answers = [{ body: { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"questions":[{' }] } }] } }]; await assert.rejects(P.askAI('x'), /too long|cut off/i);
});
