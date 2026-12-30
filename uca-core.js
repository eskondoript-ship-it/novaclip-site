/* ============================================================================
   NOVACLIP — EXPERIMENTAL UNCERTAINTY CASCADE ANALYZER (UCA v4.0): THE MATHS
   ============================================================================
   This file is arithmetic and nothing else. It takes a checked list of the
   questions a video raises and where it answers them, and works out how much
   is still hanging at each moment. No AI is asked anything in here, nothing
   is drawn, nothing is sent anywhere. The same input always gives the same
   output, so it can be tested (tests/uca-core.test.mjs) and so nobody has to
   take a language model's word for a number.

   WHAT THIS IS, AND WHAT IT IS NOT

   An experimental theoretical model. It is a careful way of counting open
   questions, not a law of nature. The equations are worked out correctly —
   that is what the tests prove. Whether they describe real viewers has NOT
   been tested by anybody, because NovaClip holds no viewing data to test it
   against. So:

     - nothing here is audience retention, and nothing here is dopamine
     - the stopping model (section 5) is in the file and tested, but it only
       runs when somebody passes fitted coefficients, and the page never
       shows it. With no data there are no honest coefficients to pass
     - every default number below is a stated assumption, not a finding

   It is built to help somebody keep the promise their title makes and stop
   confusing people. It does not reward fear or confusion: those are counted
   in their own two channels (D and C) and reported as problems.

   THE EQUATIONS  (k = segment, i = question, all scores in [0,1])

     g = e·a·s·n                          how strongly segment k raises i
     b = u' + (1 − u')·g                  activation before any answer
     u = (1 − c)·b·exp(−λ·age)            what is still open afterwards
     r = clip(w + ζ·Σj A(i,j)·w(j)·u(j))  relevance, lifted by the open questions it is tied to
     U = Σ r·u·(1−q)·(1−τ)                constructive curiosity
     D = Σ r·u·(1−q)·τ                    threat-related uncertainty
     C = Σ r·u·q                          confusion
     B = U + D + C                        total open burden
     R = Σ r·b·c                          answering done in this segment
     O = softplus(γ·(B − B*)) / γ         overload past the threshold B*
     F = exp(−μ·Δt)·F' + Δt·(φ1 + φ2·O + φ3·J)      fatigue
     z = α + f(t/T) + βC·C + βD·D + βO·O + βF·F + βJ·J − βU·U − βR·R + βH·H + bg
     h = 1 − exp(−Δt·exp(z))              stopping hazard (only with fitted β)
     S = Π (1 − h)                        survival
     E[W] ≈ Σ Δt·(S' + S)/2               expected watch time under the model

   WHERE THIS DEPARTS FROM THE WRITTEN SPEC, AND WHY

     1. Two reports about the same question in one segment are joined by
        taking the larger g and the larger c, never added. Adding is how a
        duplicate gets counted twice.
     2. `age` is the whole segment, except in the segment where a question
        first appears: there it is the time from its introduction to the end
        of the segment (the spec asks for exactly this).
     3. If a question's dependency weights add to more than 1 they are scaled
        down to add to 1.
     4. A missing optional score is not an error. A neutral 0.5 is used and
        the place is listed in `assumed`, so the page can say "3 values were
        missing" instead of pretending to precision it does not have.
     4b. Time between two segments that nothing covers still counts as time:
        open questions fade across it and fatigue recovers across it, and
        the gap is listed as a warning.
     4c. "Answered" is judged by how much was closed in total, not by any
        closure above zero: a promise that is 1% answered is still reported.
     5. The spread around a result is a SENSITIVITY RANGE: the model re-run
        with forgetting halved and doubled and with the extraction scores
        pulled down by their own stated confidence. It is not a confidence
        interval and is never called one. Random sampling was left out so
        that the same input always gives the same answer.
   ========================================================================== */
(function (root) {
  'use strict';

  var VERSION = 'uca-core-4.0.0';
  var INPUT_VERSION = 'uca-input-1';

  /* Every one of these is an assumption. They are here, named, in one place,
     so they can be changed and so nobody mistakes them for measurements. */
  var DEFAULTS = {
    lambda: 0.02,      /* forgetting rate per second: an open question halves in about 35 s */
    zeta: 0.5,         /* how much a question borrows from the open questions listed in its dependsOn */
    gammaO: 4,         /* softness of the overload threshold */
    bStar: 2,          /* overload starts around two full-strength open questions */
    mu: 0.05,          /* fatigue recovery per second */
    phi1: 0.01, phi2: 0.05, phi3: 0.05,
    missing: 0.5       /* stands in for a score that was not given */
  };

  var LIMITS = { segments: 60, questions: 40, events: 400, text: 300, deps: 8 };
  var ID = /^[A-Za-z0-9_-]{1,40}$/;
  var KINDS = { full: 1, partial: 1, none: 1, contradiction: 1 };

  function clip(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function isNum(x) { return typeof x === 'number' && isFinite(x); }
  function unit(x) { return isNum(x) && x >= 0 && x <= 1; }

  /* log(1 + e^x) without overflowing for a large x or losing a small one. */
  function softplus(x) {
    if (x > 30) return x;
    if (x < -30) return Math.exp(x);
    return Math.log1p(Math.exp(x));
  }
  function overload(B, p) { return softplus(p.gammaO * (B - p.bStar)) / p.gammaO; }

  /* h = 1 − exp(−Δt·e^z), kept inside [0,1] for any z. */
  function hazard(dt, z) {
    if (!(dt > 0) || z !== z) return 0;
    var rate = Math.exp(Math.min(z, 700));
    return clip(-Math.expm1(-dt * rate), 0, 1);
  }

  /* ---- 1. CHECKING WHAT CAME IN --------------------------------------------
     Whatever wrote the input — a person or a language model — is not trusted.
     Text is kept only as text, cut to a length, and is never read for
     instructions. Anything out of range is refused with a sentence saying
     where, rather than quietly clamped into looking valid. */
  function text(v) { return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, LIMITS.text) : ''; }

  function validate(input) {
    var errors = [], warnings = [], assumed = [];
    function bad(m) { if (errors.length < 40) errors.push(m); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: ['The input is not an object.'], warnings: [], assumed: [] };
    var T = input.duration;
    if (!isNum(T) || T <= 0) bad('duration must be a number of seconds above 0.');
    var segsIn = Array.isArray(input.segments) ? input.segments : null;
    var qsIn = Array.isArray(input.questions) ? input.questions : null;
    var evIn = Array.isArray(input.events) ? input.events : [];
    if (!segsIn || !segsIn.length) bad('segments must be a list with at least one segment.');
    if (!qsIn) bad('questions must be a list.');
    if (errors.length) return { ok: false, errors: errors, warnings: warnings, assumed: assumed };
    if (segsIn.length > LIMITS.segments) bad('Too many segments (limit ' + LIMITS.segments + ').');
    if (qsIn.length > LIMITS.questions) bad('Too many questions (limit ' + LIMITS.questions + ').');
    if (evIn.length > LIMITS.events) bad('Too many events (limit ' + LIMITS.events + ').');
    if (errors.length) return { ok: false, errors: errors, warnings: warnings, assumed: assumed };

    function score(v, where, field) {
      if (v === undefined || v === null) { assumed.push({ where: where, field: field, used: DEFAULTS.missing }); return DEFAULTS.missing; }
      if (!unit(v)) { bad(where + ': ' + field + ' must be a number from 0 to 1.'); return 0; }
      return v;
    }

    var segments = [], prevEnd = 0, eps = 1e-6;
    segsIn.forEach(function (s, k) {
      var w = 'segment ' + k;
      if (!s || !isNum(s.start) || !isNum(s.end)) return bad(w + ': start and end must be numbers.');
      if (s.start < -eps || s.end > T + eps) bad(w + ': lies outside 0 to ' + T + ' seconds.');
      if (s.end < s.start) bad(w + ': ends before it starts.');
      if (s.start < prevEnd - eps) bad(w + ': starts before the one before it ended.');
      if (k > 0 && s.start > prevEnd + 0.5) warnings.push('Nothing covers ' + prevEnd.toFixed(1) + ' s to ' + s.start.toFixed(1) + ' s. Open questions still fade across it.');
      prevEnd = s.end;
      var J = 0;
      if (s.redundancy !== undefined && s.redundancy !== null) { if (unit(s.redundancy)) J = s.redundancy; else bad(w + ': redundancy must be a number from 0 to 1.'); }
      segments.push({ start: Math.max(0, s.start), end: Math.min(T, s.end), redundancy: J, evidence: text(s.evidence) });
    });

    var byId = Object.create(null), questions = [];
    qsIn.forEach(function (q, n) {
      var w = 'question ' + n;
      if (!q || typeof q.id !== 'string' || !ID.test(q.id)) return bad(w + ': id must be 1 to 40 letters, digits, - or _.');
      w = 'question ' + q.id;
      if (byId[q.id]) return bad(w + ': the id is used twice.');
      var intro = q.introduced;
      if (!isNum(intro) || intro < -eps || intro > T + eps) { bad(w + ': introduced must be a time inside the video.'); intro = 0; }
      var lam = null;
      if (q.lambda !== undefined && q.lambda !== null) { if (isNum(q.lambda) && q.lambda >= 0) lam = q.lambda; else bad(w + ': lambda must be 0 or more.'); }
      var deps = [];
      if (q.dependsOn !== undefined && q.dependsOn !== null) {
        if (!Array.isArray(q.dependsOn) || q.dependsOn.length > LIMITS.deps) bad(w + ': dependsOn must be a list of at most ' + LIMITS.deps + '.');
        else q.dependsOn.forEach(function (d) {
          if (!d || typeof d.id !== 'string' || !ID.test(d.id)) return bad(w + ': a dependency has no valid id.');
          var wt = d.weight === undefined ? 1 : d.weight;
          if (!isNum(wt) || wt < 0 || wt > 1e6) return bad(w + ': a dependency weight must be from 0 to 1000000.');
          deps.push({ id: d.id, weight: wt, confidence: d.confidence === undefined ? null : (unit(d.confidence) ? d.confidence : null) });
        });
      }
      var node = {
        id: q.id, text: text(q.text), kind: q.kind === 'promise' ? 'promise' : 'question',
        introduced: clip(intro, 0, T),
        relevance: score(q.relevance, w, 'relevance'),
        confusion: score(q.confusion, w, 'confusion'),
        threat: score(q.threat, w, 'threat'),
        confidence: score(q.confidence, w, 'confidence'),
        lambda: lam, sameAs: null, dependsOn: deps, evidence: text(q.evidence)
      };
      if (q.sameAs !== undefined && q.sameAs !== null) {
        if (typeof q.sameAs !== 'string' || !ID.test(q.sameAs)) bad(w + ': sameAs is not a valid id.'); else node.sameAs = q.sameAs;
      }
      byId[q.id] = node; questions.push(node);
    });
    if (errors.length) return { ok: false, errors: errors, warnings: warnings, assumed: assumed };

    /* A duplicate points at the question it repeats. Follow the chain to the
       one real question; a chain that comes back on itself is refused. */
    function canon(id) {
      var seen = Object.create(null), at = id;
      while (byId[at] && byId[at].sameAs) {
        if (seen[at]) return null;
        seen[at] = 1; at = byId[at].sameAs;
      }
      return byId[at] ? at : undefined;
    }
    var canonOf = Object.create(null);
    questions.forEach(function (q) {
      var c = canon(q.id);
      if (c === null) bad('question ' + q.id + ': sameAs goes round in a circle.');
      else if (c === undefined) bad('question ' + q.id + ': sameAs names a question that is not in the list.');
      else canonOf[q.id] = c;
    });
    questions.forEach(function (q) {
      q.dependsOn.forEach(function (d) {
        if (!byId[d.id]) bad('question ' + q.id + ': depends on "' + d.id + '", which is not in the list.');
      });
    });

    var events = [];
    evIn.forEach(function (e, n) {
      var w = 'event ' + n;
      if (!e || typeof e !== 'object') return bad(w + ': not an object.');
      if (!isNum(e.segment) || e.segment !== Math.floor(e.segment) || e.segment < 0 || e.segment >= segments.length) return bad(w + ': segment must be the number of a segment in the list.');
      if (typeof e.question !== 'string' || !byId[e.question]) return bad(w + ': names a question that is not in the list.');
      var out = { segment: e.segment, question: e.question, kind: 'none', g: null, c: 0, evidence: text(e.evidence), parts: null };
      if (e.raises !== undefined && e.raises !== null) {
        var r = e.raises;
        if (typeof r !== 'object') return bad(w + ': raises must be an object.');
        var p = { e: score(r.e, w, 'raises.e'), a: score(r.a, w, 'raises.a'), s: score(r.s, w, 'raises.s'), n: score(r.n, w, 'raises.n') };
        out.parts = p; out.g = p.e * p.a * p.s * p.n;
      }
      if (e.kind !== undefined && e.kind !== null) {
        if (!KINDS[e.kind]) return bad(w + ': kind must be full, partial, none or contradiction.');
        out.kind = e.kind;
      }
      if (e.closure !== undefined && e.closure !== null) {
        if (!unit(e.closure)) return bad(w + ': closure must be a number from 0 to 1.');
        out.c = e.closure;
      } else if (out.kind === 'partial') { out.c = DEFAULTS.missing; assumed.push({ where: w, field: 'closure', used: DEFAULTS.missing }); }
      /* The kind and the number have to agree; where they do not, the kind
         wins, because it is the plainer statement. */
      var stated = e.kind !== undefined && e.kind !== null;
      if (!stated && out.c > 0) out.kind = out.c >= 1 ? 'full' : 'partial';   /* a number with no kind: the number says which */
      if (out.kind === 'full') out.c = 1;
      if (out.kind === 'none' || out.kind === 'contradiction') out.c = 0;
      if (out.kind === 'partial' && out.c >= 1) out.kind = 'full';
      if (e.confusion !== undefined && e.confusion !== null) { if (unit(e.confusion)) out.confusion = e.confusion; else bad(w + ': confusion must be a number from 0 to 1.'); }
      events.push(out);
    });
    if (errors.length) return { ok: false, errors: errors, warnings: warnings, assumed: assumed };

    if (segments[0].start > 0.5) warnings.push('The first segment starts at ' + segments[0].start.toFixed(1) + ' s, so the opening is not covered.');
    if (T - segments[segments.length - 1].end > 0.5) warnings.push('The last segment ends before the video does.');
    if (!questions.length) warnings.push('No questions were found, so there is nothing to follow.');
    return {
      ok: true, errors: [], warnings: warnings, assumed: assumed,
      clean: { version: INPUT_VERSION, duration: T, title: text(input.title), model: text(input.model),
               segments: segments, questions: questions, events: events, canonOf: canonOf }
    };
  }

  /* ---- 2 to 4. THE STATE, SEGMENT BY SEGMENT ------------------------------ */
  function params(over) {
    var p = {}, k;
    for (k in DEFAULTS) p[k] = DEFAULTS[k];
    if (over) for (k in over) if (Object.prototype.hasOwnProperty.call(DEFAULTS, k) && isNum(over[k]) && over[k] >= 0) p[k] = over[k];
    p.zeta = clip(p.zeta, 0, 1);
    if (!(p.gammaO > 0)) p.gammaO = DEFAULTS.gammaO;
    return p;
  }

  /* `shade` pulls the extraction scores down by their own stated confidence;
     it is only used for the sensitivity range. */
  function cascade(clean, p, shade) {
    var segs = clean.segments, T = clean.duration;
    var real = clean.questions.filter(function (q) { return clean.canonOf[q.id] === q.id; });
    var ix = Object.create(null), confOf = Object.create(null);
    clean.questions.forEach(function (q) { confOf[q.id] = q.confidence; });
    real.forEach(function (q, n) { ix[q.id] = n; });

    /* Dependencies, between real questions only, each row adding to at most 1. */
    var A = real.map(function (q) {
      var row = [], sum = 0;
      q.dependsOn.forEach(function (d) {
        var j = ix[clean.canonOf[d.id]];
        if (j === undefined || j === ix[q.id] || !(d.weight > 0)) return;
        var had = row.filter(function (x) { return x.j === j; })[0];
        if (had) had.w = Math.max(had.w, d.weight); else row.push({ j: j, w: d.weight });
      });
      row.forEach(function (x) { sum += x.w; });
      if (sum > 1) row.forEach(function (x) { x.w /= sum; });
      return row;
    });

    /* Reports for the same real question in the same segment are joined, not
       added: the larger g, the larger c. */
    var cell = Object.create(null);
    clean.events.forEach(function (e) {
      var q = clean.canonOf[e.question], key = e.segment + '|' + q;
      var conf = shade ? confOf[e.question] : 1;
      var g = e.g === null ? 0 : e.g * conf, c = e.c * conf;
      var had = cell[key] || (cell[key] = { g: 0, c: 0, kind: 'none', confusion: null, evidence: [], count: 0 });
      had.count++;
      if (g > had.g) had.g = g;
      if (c > had.c) { had.c = c; }
      if (e.kind === 'contradiction') had.kind = 'contradiction';
      else if (had.kind !== 'contradiction' && had.c >= 1) had.kind = 'full';
      else if (had.kind !== 'contradiction' && had.c > 0) had.kind = 'partial';
      if (e.confusion != null) had.confusion = Math.max(had.confusion || 0, e.confusion);
      if (e.evidence) had.evidence.push(e.evidence);
    });

    var u = real.map(function () { return 0; });
    var seen = real.map(function () { return false; });
    var conf = real.map(function (q) { return q.confusion; });
    var F = 0, steps = [], track = real.map(function () { return []; });
    var prevEnd = segs.length ? segs[0].start : 0;

    segs.forEach(function (s, k) {
      var dt = Math.max(0, s.end - s.start);
      var span = Math.max(dt, s.end - prevEnd);      /* the segment plus any uncovered time before it */
      prevEnd = s.end;
      var b = [], c = [], r = [], rows = [];
      real.forEach(function (q, i) {
        var ev = cell[k + '|' + q.id] || null;
        var g = ev ? ev.g : 0, cc = ev ? ev.c : 0;
        var first = !seen[i] && g > 0;
        var age = span;
        if (first) age = clip(s.end - Math.max(s.start, q.introduced), 0, dt);
        var lam = q.lambda === null ? p.lambda : q.lambda;
        b[i] = u[i] + (1 - u[i]) * g;
        c[i] = cc;
        var next = cc >= 1 ? 0 : clip((1 - cc) * b[i] * Math.exp(-lam * age), 0, 1);
        if (g > 0) seen[i] = true;
        if (ev && ev.confusion != null) conf[i] = ev.confusion;
        if (ev && ev.kind === 'contradiction') conf[i] = Math.max(conf[i], 0.5);
        rows[i] = { g: g, b: b[i], c: cc, before: u[i], kind: ev ? ev.kind : null, evidence: ev ? ev.evidence : [], reports: ev ? ev.count : 0 };
        u[i] = next;
      });
      var U = 0, D = 0, C = 0, R = 0;
      real.forEach(function (q, i) {
        var lift = 0;
        A[i].forEach(function (x) { lift += x.w * real[x.j].relevance * u[x.j]; });
        r[i] = clip(q.relevance + p.zeta * lift, 0, 1);
        var open = r[i] * u[i];
        U += open * (1 - conf[i]) * (1 - q.threat);
        D += open * (1 - conf[i]) * q.threat;
        C += open * conf[i];
        R += r[i] * b[i] * c[i];
        rows[i].u = u[i]; rows[i].r = r[i]; rows[i].q = conf[i];
        track[i].push(rows[i]);
      });
      var B = U + D + C, O = overload(B, p), J = s.redundancy;
      F = Math.exp(-p.mu * span) * F + dt * (p.phi1 + p.phi2 * O + p.phi3 * J);
      steps.push({ k: k, start: s.start, end: s.end, dt: dt, U: U, D: D, C: C, B: B, R: R, O: O, J: J, F: F });
    });

    return {
      steps: steps,
      questions: real.map(function (q, i) {
        return { id: q.id, text: q.text, kind: q.kind, introduced: q.introduced, relevance: q.relevance, threat: q.threat,
                 confidence: q.confidence, evidence: q.evidence, final: u[i], confusion: conf[i], raised: seen[i], track: track[i],
                 dependsOn: A[i].map(function (x) { return { id: real[x.j].id, weight: x.w }; }),
                 duplicates: clean.questions.filter(function (d) { return d.id !== q.id && clean.canonOf[d.id] === q.id; }).map(function (d) { return d.id; }) };
      })
    };
  }

  /* ---- 5. STOPPING. Only with coefficients somebody fitted to real data. --- */
  function survival(steps, T, beta) {
    var S = 1, EW = 0, out = [];
    var f = typeof beta.baseline === 'function' ? beta.baseline : function () { return 0; };
    function b(n) { return isNum(beta[n]) ? beta[n] : 0; }
    steps.forEach(function (s) {
      var z = b('alpha') + (f(T > 0 ? s.end / T : 0) || 0) + b('C') * s.C + b('D') * s.D + b('O') * s.O + b('F') * s.F + b('J') * s.J -
              b('U') * s.U - b('R') * s.R + b('H') * (isNum(beta.habit) ? beta.habit : 0) + b('genre');
      if (z !== z) throw new Error('The stopping coefficients overflow: z is not a number.');
      var h = hazard(s.dt, z), next = S * (1 - h);
      EW += s.dt * (S + next) / 2;
      out.push({ k: s.k, z: z, h: h, S: next });
      S = next;
    });
    return { steps: out, expectedWatch: EW };
  }

  /* ---- 6. THE LIKELIHOOD, for whoever one day has consented viewing data. ---
     rows: [{ atRisk: true|false, stopped: true|false, h: number }]. A session
     that timed out or left for an unknown reason must come in as atRisk with
     stopped false up to its last known interval, and not at all after it. */
  function logLikelihood(rows) {
    var ll = 0, eps = 1e-12;
    (rows || []).forEach(function (r) {
      if (!r || !r.atRisk || !isNum(r.h)) return;
      var h = clip(r.h, eps, 1 - eps);
      ll += r.stopped ? Math.log(h) : Math.log(1 - h);
    });
    return ll;
  }

  /* ---- WHAT TO TELL THE CREATOR --------------------------------------------
     Codes and numbers, not sentences: the page owns the words, in the
     reader's language. Every finding names the question and the time, so the
     reason for it can be shown. None of them says "add a cliffhanger". */
  var OPEN = 0.25, FADED = 0.15, WAS = 0.3, ANSWERED = 0.5;
  /* the share of the question closed over the whole video: 1 − Π(1 − c) */
  function closedShare(q) { var left = 1; q.track.forEach(function (t) { left *= 1 - t.c; }); return 1 - left; }
  function findings(res, p) {
    var out = [];
    res.questions.forEach(function (q) {
      if (!q.raised) { out.push({ code: 'never_raised', at: q.introduced, question: q.id }); return; }
      var share = closedShare(q), answered = share >= ANSWERED;
      var firstOpen = -1, peak = 0;
      q.track.forEach(function (t, k) {
        var s = res.steps[k];
        if (t.kind === 'contradiction') out.push({ code: 'contradiction', at: s.start, question: q.id });
        if (t.c >= 0.5 && peak >= WAS && t.b < FADED) out.push({ code: 'faded_before_answer', at: s.start, question: q.id, value: t.b });
        if (t.q >= 0.5 && t.u >= 0.2 && firstOpen < 0) { firstOpen = k; out.push({ code: 'confusing', at: s.start, question: q.id, value: t.q }); }
        if (t.b > peak) peak = t.b;
      });
      if (q.final >= OPEN || (!answered && peak >= OPEN)) {
        out.push({ code: q.kind === 'promise' ? 'promise_not_kept' : (share > 0 ? 'left_half_answered' : 'never_answered'),
                   at: q.introduced, question: q.id, value: q.final, answered: share });
      }
      if (q.threat >= 0.5 && peak >= OPEN) out.push({ code: 'leans_on_worry', at: q.introduced, question: q.id, value: q.threat });
    });
    var run = null;
    res.steps.forEach(function (s, k) {
      var over = s.B > p.bStar;
      if (over && !run) run = { code: 'too_much_at_once', at: s.start, to: s.end, value: s.B };
      else if (over) { run.to = s.end; run.value = Math.max(run.value, s.B); }
      if ((!over || k === res.steps.length - 1) && run) { out.push(run); run = null; }
      if (s.J >= 0.5) out.push({ code: 'repeats', at: s.start, to: s.end, value: s.J });
    });
    out.sort(function (a, b) { return a.at - b.at; });
    return out;
  }

  function run(input, options) {
    options = options || {};
    var v = validate(input);
    if (!v.ok) return { ok: false, version: VERSION, errors: v.errors, warnings: v.warnings };
    var p = params(options.params);
    var main = cascade(v.clean, p, false);

    /* Sensitivity: forgetting halved, forgetting doubled, and the extraction
       believed only as far as it says it can be. */
    var alts = [
      cascade(v.clean, params(Object.assign({}, p, { lambda: p.lambda / 2 })), false),
      cascade(v.clean, params(Object.assign({}, p, { lambda: p.lambda * 2 })), false),
      cascade(v.clean, p, true)
    ];
    main.steps.forEach(function (s, k) {
      var lo = s.B, hi = s.B;
      alts.forEach(function (a) { lo = Math.min(lo, a.steps[k].B); hi = Math.max(hi, a.steps[k].B); });
      s.range = { low: lo, high: hi };
    });
    main.questions.forEach(function (q, i) {
      var lo = q.final, hi = q.final;
      alts.forEach(function (a) { lo = Math.min(lo, a.questions[i].final); hi = Math.max(hi, a.questions[i].final); });
      q.range = { low: lo, high: hi };
      /* Open means never answered, or opened again since. The score alone does
         not say it: it fades with time, so an old promise that nobody kept
         ends the video near zero. */
      q.open = q.raised && (q.final >= OPEN || closedShare(q) < ANSWERED);
    });

    var out = {
      ok: true, version: VERSION, inputVersion: INPUT_VERSION, extractedBy: v.clean.model,
      duration: v.clean.duration, title: v.clean.title,
      params: p, steps: main.steps, questions: main.questions,
      findings: findings(main, p), warnings: v.warnings, assumed: v.assumed,
      calibration: { status: 'uncalibrated', label: 'uncalibrated theoretical score',
                     range: 'sensitivity range (forgetting halved and doubled, extraction scores scaled by their stated confidence); not a confidence interval' },
      stopping: null
    };
    /* Stopping probabilities exist only if the caller says the coefficients
       were fitted to real data. Nothing in NovaClip does. */
    if (options.fitted && options.fitted.calibrated === true) {
      out.stopping = survival(main.steps, v.clean.duration, options.fitted);
      out.calibration = { status: 'calibrated', label: text(options.fitted.source) || 'fitted', range: out.calibration.range };
    }
    return out;
  }

  var API = { VERSION: VERSION, INPUT_VERSION: INPUT_VERSION, DEFAULTS: DEFAULTS, LIMITS: LIMITS,
              validate: validate, run: run,
              /* the pieces, so each can be tested by itself */
              math: { softplus: softplus, overload: overload, hazard: hazard, survival: survival, logLikelihood: logLikelihood, clip: clip } };
  if (typeof module === 'object' && module && module.exports) module.exports = API;
  else root.NC_UCA = API;
})(typeof self !== 'undefined' ? self : this);
