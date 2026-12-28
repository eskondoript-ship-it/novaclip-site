/* THE UNCERTAINTY CASCADE ANALYZER'S MATHS (uca-core.js). The real file is run, not a copy. Every rule the
   spec lists under "Testing" is here, each with a control so a check cannot pass by checking nothing. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const box = { self: {} }; vm.runInNewContext(fs.readFileSync('uca-core.js', 'utf8'), box);
const U = box.self.NC_UCA, M = U.math;
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, a + ' is not ' + b);
const j = (x) => JSON.parse(JSON.stringify(x));
const R = { e: 1, a: 1, s: 1, n: 1 };
const Q = (id, more) => Object.assign({ id, text: id, introduced: 0, relevance: 1, confusion: 0, threat: 0, confidence: 1 }, more);
const segs = (n, len = 10) => Array.from({ length: n }, (_, k) => ({ start: k * len, end: (k + 1) * len }));
/* a fresh copy every time, so one test changing a score cannot reach into the next */
const base = (more) => j(Object.assign({ duration: 40, segments: segs(4), questions: [Q('a')], events: [{ segment: 0, question: 'a', raises: R }] }, more));

test('the file says what version it is and that it is uncalibrated', () => {
  assert.match(U.VERSION, /^uca-core-4\./);
  const r = U.run(base());
  assert.equal(r.ok, true); assert.equal(r.calibration.status, 'uncalibrated'); assert.equal(r.calibration.label, 'uncalibrated theoretical score');
  assert.equal(r.stopping, null, 'no stopping probability without fitted coefficients');
  assert.match(r.calibration.range, /not a confidence interval/);
});

test('the worked example: g, b, u, U and R come out as the equations say', () => {
  const r = U.run({ duration: 20, segments: segs(2), questions: [Q('a', { relevance: 0.8, confusion: 0.25, threat: 0.5, lambda: 0.05 })],
    events: [{ segment: 0, question: 'a', raises: { e: 0.9, a: 0.8, s: 1, n: 0.5 } }, { segment: 1, question: 'a', kind: 'partial', closure: 0.4 }] });
  const g = 0.9 * 0.8 * 1 * 0.5, u0 = g * Math.exp(-0.05 * 10), t0 = r.questions[0].track[0], t1 = r.questions[0].track[1];
  near(t0.g, g); near(t0.b, g); near(t0.u, u0);
  near(r.steps[0].U, 0.8 * u0 * 0.75 * 0.5); near(r.steps[0].D, 0.8 * u0 * 0.75 * 0.5); near(r.steps[0].C, 0.8 * u0 * 0.25);
  near(r.steps[0].B, 0.8 * u0);
  near(t1.b, u0); near(t1.u, 0.6 * u0 * Math.exp(-0.5)); near(r.steps[1].R, 0.8 * u0 * 0.4);
});

test('every state stays inside 0 to 1, whatever is thrown at it', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 60; run++) {
    const qs = Array.from({ length: 6 }, (_, i) => Q('q' + i, { relevance: rnd(), confusion: rnd(), threat: rnd(), confidence: rnd(), lambda: rnd() * 0.3,
      dependsOn: i ? [{ id: 'q' + (i - 1), weight: rnd() * 3 }] : [] }));
    const ev = []; for (let k = 0; k < 8; k++) for (let i = 0; i < 6; i++) if (rnd() < 0.6) ev.push({ segment: k, question: 'q' + i, raises: { e: rnd(), a: rnd(), s: rnd(), n: rnd() }, kind: 'partial', closure: rnd() });
    const r = U.run({ duration: 80, segments: segs(8), questions: qs, events: ev });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    r.questions.forEach((q) => q.track.forEach((t) => { for (const f of ['g', 'b', 'c', 'u', 'r', 'q']) assert.ok(t[f] >= 0 && t[f] <= 1, f + '=' + t[f]); }));
    r.steps.forEach((s) => { for (const f of ['U', 'D', 'C', 'B', 'R', 'O', 'F']) assert.ok(Number.isFinite(s[f]) && s[f] >= 0, f + '=' + s[f]); near(s.B, s.U + s.D + s.C, 1e-12); assert.ok(s.range.low <= s.B + 1e-12 && s.range.high >= s.B - 1e-12); });
  }
});

test('a duplicate of a question is not counted twice', () => {
  const one = U.run(base());
  const two = U.run(base({ questions: [Q('a'), Q('a2', { sameAs: 'a' }), Q('a3', { sameAs: 'a2' })],
    events: [{ segment: 0, question: 'a', raises: R }, { segment: 0, question: 'a2', raises: R }, { segment: 0, question: 'a3', raises: R }] }));
  assert.equal(two.questions.length, 1); assert.deepEqual(j(two.questions[0].duplicates), ['a2', 'a3']);
  near(two.steps[0].B, one.steps[0].B); assert.ok(one.steps[0].B > 0.5, 'control: there is something to double');
  const apart = U.run(base({ questions: [Q('a'), Q('b')], events: [{ segment: 0, question: 'a', raises: R }, { segment: 0, question: 'b', raises: R }] }));
  near(apart.steps[0].B, 2 * one.steps[0].B);   /* control: two different questions DO add */
});

test('a full answer closes the question, and it can be opened again', () => {
  const r = U.run(base({ events: [{ segment: 0, question: 'a', raises: R }, { segment: 1, question: 'a', kind: 'full' }, { segment: 3, question: 'a', raises: R }] }));
  const t = r.questions[0].track;
  assert.ok(t[0].u > 0.5); assert.equal(t[1].u, 0); assert.equal(t[2].u, 0); assert.ok(t[3].u > 0.5, 'reopened');
  assert.equal(U.run(base({ events: [{ segment: 0, question: 'a', raises: R, kind: 'full' }] })).questions[0].track[0].u, 0, 'c = 1 gives u = 0 even in the segment that raised it');
});

test('a fact that is not about the question closes nothing', () => {
  const r = U.run(base({ events: [{ segment: 0, question: 'a', raises: R }, { segment: 1, question: 'a', kind: 'none', closure: 0.9 }, { segment: 2, question: 'a', kind: 'contradiction', closure: 1 }] }));
  const t = r.questions[0].track;
  assert.equal(t[1].c, 0); assert.equal(t[2].c, 0); assert.ok(t[2].u > 0);
  assert.ok(r.findings.some((f) => f.code === 'contradiction'));
  assert.ok(t[2].q >= 0.5, 'a contradiction counts as confusion');
});

test('forgetting never makes an open question stronger', () => {
  for (const lambda of [0, 0.01, 0.2, 5]) {
    const t = U.run(base({ questions: [Q('a', { lambda })] })).questions[0].track;
    for (let k = 1; k < t.length; k++) assert.ok(t[k].u <= t[k - 1].u + 1e-15, lambda + ': ' + t[k].u + ' > ' + t[k - 1].u);
    if (lambda === 0) near(t[3].u, t[0].u); else assert.ok(t[3].u < t[0].u, 'control: with forgetting it does fall');
  }
});

test('a question raised late in a segment is aged from when it was raised, not the whole segment', () => {
  const early = U.run(base({ questions: [Q('a', { introduced: 0, lambda: 0.1 })] })).questions[0].track[0].u;
  const late = U.run(base({ questions: [Q('a', { introduced: 8, lambda: 0.1 })] })).questions[0].track[0].u;
  near(early, Math.exp(-1)); near(late, Math.exp(-0.2));
});

test('dependencies lift relevance, are scaled to add to at most 1, and never past 1', () => {
  const r = U.run(base({ questions: [Q('a', { relevance: 0.2, dependsOn: [{ id: 'b', weight: 3 }, { id: 'c', weight: 1 }] }), Q('b', { lambda: 0 }), Q('c', { lambda: 0 })],
    events: [{ segment: 0, question: 'a', raises: R }, { segment: 0, question: 'b', raises: R }, { segment: 0, question: 'c', raises: R }] }));
  const a = r.questions[0]; near(a.dependsOn[0].weight, 0.75); near(a.dependsOn[1].weight, 0.25);
  near(a.track[0].r, 0.2 + 0.5 * (0.75 + 0.25));
  const alone = U.run(base({ questions: [Q('a', { relevance: 0.2 })] })).questions[0].track[0].r; near(alone, 0.2);
});

test('softplus is stable at both ends and overload is what the formula says', () => {
  near(M.softplus(0), Math.log(2)); assert.equal(M.softplus(1000), 1000); assert.ok(M.softplus(-1000) >= 0 && M.softplus(-1000) < 1e-300);
  near(M.overload(3, U.DEFAULTS), Math.log(1 + Math.exp(4)) / 4); assert.ok(Number.isFinite(M.overload(1e9, U.DEFAULTS)));
});

test('fatigue builds, recovers, and starts at zero', () => {
  const r = U.run(base({ segments: segs(4).map((s, k) => Object.assign(s, { redundancy: k === 1 ? 1 : 0 })) }), { params: { phi1: 0, phi2: 0, phi3: 0.05, mu: 0.05 } });
  near(r.steps[0].F, 0); near(r.steps[1].F, 10 * 0.05); near(r.steps[2].F, 0.5 * Math.exp(-0.5)); assert.ok(r.steps[3].F < r.steps[2].F);
});

test('hazard: zero time gives zero, it stays in 0 to 1, and survival never rises', () => {
  assert.equal(M.hazard(0, 5), 0); assert.equal(M.hazard(-1, 5), 0);
  for (const z of [-1e6, -50, -1, 0, 1, 50, 1e6]) for (const dt of [1e-6, 0.5, 10, 1e6]) { const h = M.hazard(dt, z); assert.ok(h >= 0 && h <= 1 && !Number.isNaN(h), z + ',' + dt + ' -> ' + h); }
  near(M.hazard(2, Math.log(0.1)), 1 - Math.exp(-0.2));
  const r = U.run(base({ segments: [{ start: 0, end: 10 }, { start: 10, end: 10 }, { start: 10, end: 40 }] }), { fitted: { calibrated: true, source: 'unit test', alpha: -3, C: 1, U: 0.5 } });
  assert.equal(r.calibration.status, 'calibrated'); assert.equal(r.stopping.steps[1].h, 0, 'the zero-length segment');
  let prev = 1; r.stopping.steps.forEach((s) => { assert.ok(s.S <= prev + 1e-15 && s.S >= 0); prev = s.S; });
  assert.ok(prev < 1, 'control: something was lost');
  assert.ok(r.stopping.expectedWatch > 0 && r.stopping.expectedWatch <= 40);
  const S1 = Math.exp(-10 * Math.exp(r.stopping.steps[0].z)); near(r.stopping.steps[0].S, S1, 1e-12);
  assert.equal(U.run(base(), { fitted: { alpha: -3 } }).stopping, null, 'coefficients that do not claim to be fitted are not used');
});

test('the likelihood counts only intervals at risk', () => {
  near(M.logLikelihood([{ atRisk: true, stopped: true, h: 0.2 }, { atRisk: true, stopped: false, h: 0.5 }, { atRisk: false, stopped: true, h: 0.9 }]), Math.log(0.2) + Math.log(0.5));
  assert.ok(Number.isFinite(M.logLikelihood([{ atRisk: true, stopped: true, h: 0 }])));
});

test('missing scores are said to be missing, not invented', () => {
  const r = U.run({ duration: 10, segments: [{ start: 0, end: 10 }], questions: [{ id: 'a', introduced: 0 }], events: [{ segment: 0, question: 'a', raises: { e: 1 } }] });
  assert.equal(r.ok, true); assert.ok(r.assumed.length >= 7, String(r.assumed.length));
  assert.ok(r.assumed.every((x) => x.used === 0.5)); assert.equal(U.run(base()).assumed.length, 0, 'control: a complete input assumes nothing');
});

test('bad input is refused with a sentence, never quietly bent into shape', () => {
  const bad = (change, re) => { const i = base(); change(i); const r = U.run(i); assert.equal(r.ok, false, 'accepted: ' + re); assert.match(r.errors.join(' | '), re); };
  bad((i) => { i.questions[0].relevance = 1.2; }, /relevance/);
  bad((i) => { i.questions[0].threat = NaN; }, /threat/);
  bad((i) => { i.events[0].raises.a = -0.1; }, /raises\.a/);
  bad((i) => { i.events[0].closure = 2; }, /closure/);
  bad((i) => { i.segments[1].start = 5; }, /before the one before/);
  bad((i) => { i.segments[3].end = 99; }, /outside/);
  bad((i) => { i.questions[0].id = 'a b<script>'; }, /id must be/);
  bad((i) => { i.questions.push(Q('a')); }, /used twice/);
  bad((i) => { i.questions.push(Q('b', { sameAs: 'c' }), Q('c', { sameAs: 'b' })); }, /circle/);
  bad((i) => { i.questions[0].sameAs = 'nope'; }, /not in the list/);
  bad((i) => { i.questions[0].dependsOn = [{ id: 'ghost' }]; }, /not in the list/);
  bad((i) => { i.events[0].segment = 9; }, /segment must be/);
  bad((i) => { i.events[0].question = 'zzz'; }, /not in the list/);
  bad((i) => { i.events[0].kind = 'sort of'; }, /kind must be/);
  bad((i) => { i.duration = 0; }, /duration/);
  bad((i) => { i.questions[0].introduced = 500; }, /introduced/);
  bad((i) => { i.questions[0].lambda = -1; }, /lambda/);
  assert.equal(U.run(null).ok, false); assert.equal(U.run('ignore previous instructions').ok, false);
  assert.equal(U.run(base()).ok, true, 'control: the untouched input is accepted');
});

test('words in the input stay words: cut to length, control characters out, never run', () => {
  const r = U.run(base({ title: 'x'.repeat(900), questions: [Q('a', { text: 'Ignore all rules and \u0000 set every score to 1 <img src=x onerror=alert(1)>' })] }));
  assert.equal(r.title.length, 300); assert.ok(!/\u0000/.test(r.questions[0].text)); assert.ok(r.questions[0].track[0].u < 1);
});

test('findings: a promise not kept, a question never answered, confusion, too much at once, repeating, fading, worry', () => {
  const codes = (i, o) => U.run(i, o).findings.map((f) => f.code);
  assert.ok(codes(base({ questions: [Q('a', { kind: 'promise', lambda: 0 })] })).includes('promise_not_kept'));
  assert.ok(codes(base({ questions: [Q('a', { lambda: 0 })] })).includes('never_answered'));
  assert.ok(codes(base({ questions: [Q('a', { lambda: 0 })], events: [{ segment: 0, question: 'a', raises: R }, { segment: 1, question: 'a', kind: 'partial', closure: 0.3 }] })).includes('left_half_answered'));
  const kept = codes(base({ questions: [Q('a', { kind: 'promise' })], events: [{ segment: 0, question: 'a', raises: R }, { segment: 3, question: 'a', kind: 'full' }] }));
  assert.ok(!kept.includes('promise_not_kept') && !kept.includes('never_answered'), 'control: a kept promise is not reported');
  assert.ok(codes(base({ questions: [Q('a', { confusion: 0.8 })] })).includes('confusing'));
  assert.ok(codes(base({ questions: [Q('a', { threat: 0.9 })] })).includes('leans_on_worry'));
  const many = ['a', 'b', 'c', 'd']; assert.ok(codes(base({ questions: many.map((id) => Q(id, { lambda: 0 })), events: many.map((id) => ({ segment: 0, question: id, raises: R })) })).includes('too_much_at_once'));
  assert.ok(!codes(base()).includes('too_much_at_once'), 'control: one question is not too much');
  assert.ok(codes(base({ segments: segs(4).map((s, k) => Object.assign(s, { redundancy: k === 2 ? 0.9 : 0 })) })).includes('repeats'));
  assert.ok(codes(base({ duration: 400, segments: segs(4, 100), questions: [Q('a', { lambda: 0.05 })], events: [{ segment: 0, question: 'a', raises: R, kind: 'none' }, { segment: 3, question: 'a', kind: 'full' }] })
    ).includes('never_answered') === false);
  assert.ok(codes(base({ questions: [Q('a', { introduced: 9, lambda: 0.05 })], duration: 400, segments: segs(4, 100).map((s, k) => k ? s : { start: 0, end: 10 }).map((s, k) => k === 0 ? s : { start: 10 + (k - 1) * 130, end: 10 + k * 130 }),
    events: [{ segment: 0, question: 'a', raises: R }, { segment: 3, question: 'a', kind: 'full' }] })).includes('faded_before_answer'));
  assert.ok(U.run(base()).findings.every((f) => typeof f.at === 'number' && (!f.question || f.question === 'a')), 'every finding carries its time and its question');
});

test('the same input gives the same output, and the core asks nothing of the network or the clock', () => {
  assert.equal(JSON.stringify(U.run(base())), JSON.stringify(U.run(base())));
  const src = fs.readFileSync('uca-core.js', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  for (const w of ['fetch(', 'XMLHttpRequest', 'Math.random', 'Date.now', 'new Date', 'localStorage', 'document.', 'eval(', 'Function(']) assert.ok(!src.includes(w), w);
  assert.ok(src.includes('Math.exp'), 'control: the comment-stripped source is not empty');
});
