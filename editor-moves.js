/* NOVACLIP — MOVES: THE THINGS AN "EDIT" IS MADE OF, ONE PRESS EACH
 * ===========================================================================
 * Asked for with three videos attached: "i want users to be able to make
 * videos like this". One was a tutorial for a "zoom reverse" (cut a half
 * second, two keyframes, zoom the last one to 147%, graph "ease out",
 * duplicate, graph "ease in", reverse the duplicate — eight steps in another
 * editor). The other two were fast edits: zoom punches on the beat, shakes,
 * speed ramps, clips that rewind, and words that arrive one at a time.
 *
 * WHAT WAS MISSING, MEASURED RATHER THAN ASSUMED
 *   - The editor already had keyframes with easing, Duplicate, a speed rate
 *     and beat markers. So most of those videos were possible, and nobody
 *     could find the eight steps.
 *   - REVERSE DID NOT REVERSE THE PICTURE. The Reverse button set a flag, the
 *     export played the SOUND backwards, and the video ran forwards in the
 *     preview and in the file. Nothing in the bundle or the exporter read the
 *     flag for the picture. A zoom reverse was impossible.
 *   - There was no speed ramp at all: one rate for the whole clip.
 *   - Cutting a sped-up clip put the second half at the wrong place in the
 *     source (the cut point was not multiplied by the rate), and cutting a
 *     clip with keyframes gave both halves the whole animation.
 *
 * WHAT THIS FILE DOES
 *   1. MOVES. A panel of one-press moves for the selected clip. Each one
 *      writes ordinary keyframes, so it shows in the preview, comes out in
 *      the export exactly the same, can be undone with Undo, and can be
 *      adjusted afterwards in the Keyframes tab like something made by hand.
 *      Every move is relative to where the clip already is: a picture that
 *      was made small and moved to a corner shakes in its corner.
 *   2. A REAL REVERSE. A reversed clip gets a reversed COPY of the part it
 *      uses, made in the browser frame by frame (and its sound, backwards).
 *      The clip then points at the copy and plays it forwards — so the
 *      preview and the export need no special case and cannot disagree.
 *      Turning Reverse off puts the original back, at the right place even if
 *      the reversed clip was trimmed in between. Nothing is uploaded.
 *   3. SPEED RAMPS, as six pieces at stepped rates covering the same footage.
 *   4. WORDS ONE AT A TIME, by cutting a text clip into one clip per word.
 *   5. The two cutting bugs above, fixed where the cut is made.
 *
 * WHAT IT DOES NOT DO
 *   - A reversed copy is limited to a minute at a time. Longer than that is
 *     minutes of waiting and hundreds of megabytes held in the tab.
 *   - A speed ramp is steps, not a curve. Six steps read as a ramp; they are
 *     not one.
 *   - The reversed copy lives in this tab. Like every other imported file it
 *     has to be made again after a reload (it is, by itself, once the
 *     original is back).
 *
 * GOES WITH editor-rail.js and editor-tools.js (which give .ncmv-btn its
 * place), editor-export-offline.js (which must not reverse the sound of a
 * clip that already points at a reversed copy) and editor.html (the script
 * tag). New file: it is in sw.js SHELL.
 * ======================================================================== */
(function () {
  'use strict';
  if (window.NC_MOVES) return;

  function store() { return window.__ncStore || null; }
  function state() { var s = store(); return s ? s.getState() : null; }
  function uid(p) { return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function clone(o) { return typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)); }
  function rateOf(c) { var r = c && c.speed && +c.speed.rate; return r > 0 ? r : 1; }
  function assetOf(st, c) { var a = st.assets || []; for (var i = 0; i < a.length; i++) if (a[i].id === c.assetId) return a[i]; return null; }
  function isSound(st, c) { var a = c && c.kind === 'audio' ? assetOf(st, c) : null; return !!(a && a.url); }
  function isRealVideo(st, c) { var a = c && c.kind === 'video' ? assetOf(st, c) : null; return !!(a && a.kind === 'video'); }

  /* ==========================================================================
     KEYFRAMES — the same arithmetic the bundle draws with, so a cut can work
     out what value a clip had at the moment it was cut.
     ========================================================================== */
  var EASE = {
    linear: function (e) { return e; },
    easeIn: function (e) { return e * e * e; },
    easeOut: function (e) { return 1 - Math.pow(1 - e, 3); },
    easeInOut: function (e) { return e < .5 ? 4 * e * e * e : 1 - Math.pow(-2 * e + 2, 3) / 2; }
  };
  function bez(x1, y1, x2, y2, x) {
    var s = 3 * x1, o = 3 * (x2 - x1) - s, a = 1 - s - o, u = 3 * y1, c = 3 * (y2 - y1) - u, v = 1 - u - c, j = x;
    for (var g = 0; g < 8; g++) { var w = ((a * j + o) * j + s) * j, f = (3 * a * j + 2 * o) * j + s; if (Math.abs(f) < 1e-6) break; j -= (w - x) / f; }
    return ((v * j + c) * j + u) * j;
  }
  function valueAt(list, t, dflt) {
    if (!list || !list.length) return dflt;
    var r = list.slice().sort(function (a, b) { return a.time - b.time; });
    if (t <= r[0].time) return r[0].value;
    if (t >= r[r.length - 1].time) return r[r.length - 1].value;
    for (var i = 0; i < r.length - 1; i++) {
      var s = r[i], o = r[i + 1];
      if (t >= s.time && t <= o.time) {
        var u = (t - s.time) / ((o.time - s.time) || 1e-6);
        var c = o.easing === 'bezier' && o.bezier ? bez(o.bezier.cp1x, o.bezier.cp1y, o.bezier.cp2x, o.bezier.cp2y, u)
                                                  : (EASE[o.easing] || EASE.linear)(Math.max(0, Math.min(1, u)));
        return s.value + (o.value - s.value) * c;
      }
    }
    return dflt;
  }
  function kf(t, v, e) { return { id: uid('kf'), time: +(+t).toFixed(4), value: v, easing: e || 'linear' }; }
  /* rows: [[time, value, easing-of-the-arrival]], clamped into the clip. */
  function rowsToKeys(D, rows) {
    var out = [], last = -1;
    rows.forEach(function (r) {
      var t = Math.max(0, Math.min(D, r[0]));
      if (out.length && t <= last + 1e-4) { out[out.length - 1].value = r[1]; return; }
      out.push(kf(t, r[1], r[2])); last = t;
    });
    return out;
  }
  /* A slider at 0 makes every value 0; what each was worth at 1 is kept in v0
     (editor-core.js), and a cut or a mirror has to carry it along. */
  function shapeOf(list) { return list.some(function (k) { return k.v0 != null; }) ? list.map(function (k) { return k.v0 == null ? k : Object.assign({}, k, { value: k.v0 }); }) : null; }
  function withShape(k, list, t) { var s = shapeOf(list); if (s) k.v0 = valueAt(s, t, 0); return k; }
  /* A STRETCH OF A CURVE IS A CURVE. The key at a cut was always "linear", so a
     smooth zoom went stiff before the cut and began slowly again after it.
     Every easing here is a cubic (ease in and out is two of them, back to back),
     so any part of one can be written exactly as the bundle's own "bezier". */
  var CUBIC = { linear: [1 / 3, 1 / 3, 2 / 3, 2 / 3], easeIn: [1 / 3, 0, 2 / 3, 0], easeOut: [1 / 3, 1, 2 / 3, 1] };
  function mix(a, b, u) { return a + (b - a) * u; }
  function blend(p, u, v, w) {                       /* the point three parameters share (de Casteljau, opened up) */
    var a = mix(p[0], p[1], u), b = mix(p[1], p[2], u), c = mix(p[2], p[3], u);
    return mix(mix(a, b, v), mix(b, c, v), w);
  }
  /* The keys that carry s..o from u0 to u1 (0..1 of that stretch): [u, easing, bezier] */
  function curvePart(o, u0, u1) {
    var cp = o.easing === 'bezier' && o.bezier ? [o.bezier.cp1x, o.bezier.cp1y, o.bezier.cp2x, o.bezier.cp2y] : CUBIC[o.easing];
    if (o.easing === 'easeInOut') {
      var out = [];
      if (u0 < .5) out = out.concat(curvePart({ easing: 'easeIn' }, u0 * 2, Math.min(1, u1 * 2)).map(function (r) { return [r[0] / 2, r[1], r[2]]; }));
      if (u1 > .5) out = out.concat(curvePart({ easing: 'easeOut' }, Math.max(0, u0 * 2 - 1), u1 * 2 - 1).map(function (r) { return [.5 + r[0] / 2, r[1], r[2]]; }));
      return out;
    }
    if (!cp || o.easing === 'linear') return [[u1, 'linear']];
    if (u0 < 1e-6 && u1 > 1 - 1e-6) return [[u1, o.easing, o.bezier]];
    var X = [0, cp[0], cp[2], 1], Y = [0, cp[1], cp[3], 1];
    function at(x) { var lo = 0, hi = 1; for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (blend(X, m, m, m) < x) lo = m; else hi = m; } return (lo + hi) / 2; }
    return (function part(a, b, deep) {
      var x0 = blend(X, a, a, a), x3 = blend(X, b, b, b), y0 = blend(Y, a, a, a), y3 = blend(Y, b, b, b);
      /* there and back to the same height: it has no "from here to there", so in two pieces */
      if (Math.abs(y3 - y0) < .02 && x3 - x0 > .02 && deep < 4) { var m = (a + b) / 2; return part(a, m, deep + 1).concat(part(m, b, deep + 1)); }
      if (Math.abs(y3 - y0) < 1e-7 || x3 - x0 < 1e-7) return [[x3, 'linear']];
      return [[x3, 'bezier', { cp1x: (blend(X, a, a, b) - x0) / (x3 - x0), cp1y: (blend(Y, a, a, b) - y0) / (y3 - y0),
                               cp2x: (blend(X, a, b, b) - x0) / (x3 - x0), cp2y: (blend(Y, a, b, b) - y0) / (y3 - y0) }]];
    })(at(u0), at(u1), 0);
  }
  /* The part of an animation between two moments of a clip, as its own
     animation starting at zero. */
  function sliceKeys(keys, from, to) {
    var out = {};
    Object.keys(keys || {}).forEach(function (prop) {
      var list = keys[prop];
      if (!list || !list.length) return;
      var rows = [withShape(kf(0, valueAt(list, from, list[0].value), 'linear'), list, from)];
      list.slice().sort(function (a, b) { return a.time - b.time; }).forEach(function (o, i, r) {
        var s = r[i - 1], c;
        if (o.time <= from + 1e-4 || (s && s.time >= to - 1e-4) || (!s && o.time >= to - 1e-4)) return;
        if (o.time < to - 1e-4 && (!s || s.time > from - 1e-4)) { c = clone(o); c.id = uid('kf'); c.time = +(o.time - from).toFixed(4); rows.push(c); return; }
        var L = o.time - s.time, end = Math.min(o.time, to);
        curvePart(o, Math.max(0, (from - s.time) / L), Math.min(1, (end - s.time) / L)).forEach(function (p, n, all) {
          var t = n === all.length - 1 ? end : s.time + p[0] * L, k = withShape(kf(t - from, valueAt(list, t, list[0].value), p[1]), list, t);
          if (p[2]) k.bezier = clone(p[2]);
          rows.push(k);
        });
      });
      if (rows[rows.length - 1].time < to - from - 1e-4) rows.push(withShape(kf(to - from, valueAt(list, to, list[0].value), 'linear'), list, to));
      out[prop] = rows;
    });
    return out;
  }
  /* The same animation played backwards. An easing belongs to the keyframe it
     ARRIVES at, so mirrored it moves to the other end of its stretch, and
     "ease out" becomes "ease in". */
  var FLIP = { easeIn: 'easeOut', easeOut: 'easeIn' };
  function mirrorKeys(keys, D) {
    var out = {};
    Object.keys(keys || {}).forEach(function (prop) {
      var r = (keys[prop] || []).slice().sort(function (a, b) { return a.time - b.time; });
      if (!r.length) return;
      var m = [];
      for (var j = 0; j < r.length; j++) {
        var src = r[r.length - 1 - j], arrive = j > 0 ? r[r.length - j] : null;
        var e = arrive ? (arrive.easing === 'bezier' ? 'easeInOut' : (FLIP[arrive.easing] || arrive.easing)) : 'linear';
        var z = arrive && arrive.easing === 'bezier' && arrive.bezier;
        m.push(kf(D - src.time, src.value, z ? 'bezier' : e)); if (z) m[j].bezier = { cp1x: 1 - z.cp2x, cp1y: 1 - z.cp2y, cp2x: 1 - z.cp1x, cp2y: 1 - z.cp1y };
        if (src.v0 != null) m[j].v0 = src.v0;
      }
      out[prop] = m;
    });
    return out;
  }

  /* A piece of a clip, from..to in seconds of the clip's own time. */
  function piece(c, from, to) {
    var p = clone(c);
    p.id = uid('clip'); p.selected = false;
    p.start = +(c.start + from).toFixed(4); p.duration = +(to - from).toFixed(4);
    p.sourceStart = (c.sourceStart || 0) + from * rateOf(c);
    p.keyframes = sliceKeys(c.keyframes || {}, from, to);
    if (from > 1e-3) { delete p.transitionIn; if (p.fadeIn) p.fadeIn = 0; }        /* soft at the clip's own two ends only */
    if (to < c.duration - 1e-3) { delete p.transitionOut; if (p.fadeOut) p.fadeOut = 0; }
    return p;
  }
  function ripple(clips, trackId, at, by, skip) {
    return clips.map(function (c) {
      if (c.trackId !== trackId || skip[c.id] || c.start < at - 1e-3) return c;
      var n = clone(c); n.start = +(c.start + by).toFixed(4); return n;
    });
  }
  /* One Undo step for the whole move, however many clips it touched. */
  function commit(next) {
    var st = state(); if (!st) return;
    try { st.pushHistory(); } catch (e) {}
    store().setState(next);
  }

  /* ==========================================================================
     CUTTING A CLIP — two things the bundle's own cut gets wrong.
       - the second half of a sped-up clip started `cut` seconds into the
         source instead of `cut × rate`, so a 2x clip jumped backwards;
       - both halves kept the whole animation, timed from their own start, so
         a zoom ran once in each.
     Measured before fixing; see scratchpad/moves/split.mjs.
     ========================================================================== */
  function fixSplit() {
    var st = state();
    if (!st || typeof st.splitClip !== 'function' || st.splitClip.__ncFixed) return;
    var orig = st.splitClip;
    var fixed = function (id, at) {
      var before = (state().clips || []).filter(function (c) { return c.id === id; })[0];
      /* The second half is the new clip that is selected now, not the one that
         starts at the cut: closing the track up (editor-tidy.js) may have moved it. */
      var was = {}; (state().clips || []).forEach(function (c) { was[c.id] = 1; });
      orig(id, at);
      if (!before) return;
      var r = rateOf(before), hasKeys = Object.keys(before.keyframes || {}).some(function (k) { return (before.keyframes[k] || []).length; });
      /* Reverse is on and its copy is still being made: the first piece plays the
         END of the stretch. Cut as if it ran forwards, each piece was turned round
         on its own and the film jumped in the middle. */
      var back = !!(before.speed && before.speed.reverse && !before.ncRev && (isRealVideo(state(), before) || isSound(state(), before)));
      if (r === 1 && !hasKeys && !back) return;
      var s2 = state(), cut = at - before.start;
      if (!(cut > 0 && cut < before.duration)) return;
      var second = s2.clips.filter(function (c) { return c.id !== id && c.assetId === before.assetId && c.trackId === before.trackId && !was[c.id] && c.id === s2.selectedClipId; })[0];
      if (!second) return;
      store().setState({ clips: s2.clips.map(function (c) {
        if (c.id === id) { var a = clone(c); if (back) a.sourceStart = (before.sourceStart || 0) + (before.duration - cut) * r; a.keyframes = sliceKeys(before.keyframes, 0, cut); return a; }
        if (c.id === second.id) { var b = clone(c); b.sourceStart = (before.sourceStart || 0) + (back ? 0 : cut * r); b.keyframes = sliceKeys(before.keyframes, cut, before.duration); return b; }
        return c;
      }) });
    };
    fixed.__ncFixed = true;
    store().setState({ splitClip: fixed });
  }

  /* ==========================================================================
     THE MOVES
     Each returns { prop: rows } for the selected clip. s is the strength
     (0.6 soft, 1 normal, 1.6 strong). Positions are in the bundle's units:
     1 is half the frame, so 2.3 is "off the edge".
     ========================================================================== */
  function rnd(seedText) {
    var h = 2166136261; for (var i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h += 0x6D2B79F5; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function base(c) {
    var t = c.transform || {};
    return { x: t.positionX || 0, y: t.positionY || 0, z: t.scale == null || +t.scale === 0 ? 1 : t.scale, r: t.rotation || 0, o: t.opacity == null || +t.opacity === 0 ? 1 : t.opacity };
  }
  function beatsIn(st, c) {
    var out = [];
    (st.markers || []).forEach(function (m) { var t = m.time - c.start; if (t > 0.02 && t < c.duration - 0.02) out.push(t); });
    out.sort(function (a, b) { return a - b; });
    return out;
  }
  function slideIn(dx, dy) {
    return function (c, s, D) {
      var b = base(c), q = Math.min(.38, D * .5), o = {};
      if (dx) o.positionX = [[0, b.x + dx * 2.3], [q, b.x, 'easeOut']];
      if (dy) o.positionY = [[0, b.y + dy * 2.3], [q, b.y, 'easeOut']];
      return o;
    };
  }
  var MOVES = [
    /* ---- camera ---- */
    ['zoomin', 'Slow zoom in', 'Camera', 'Creeps closer for the whole clip.', function (c, s, D) {
      var b = base(c); return { scale: [[0, b.z], [D, b.z * (1 + .18 * s), 'easeInOut']] }; }],
    ['zoomout', 'Slow zoom out', 'Camera', 'Starts close and pulls back.', function (c, s, D) {
      var b = base(c); return { scale: [[0, b.z * (1 + .18 * s)], [D, b.z, 'easeInOut']] }; }],
    ['punch', 'Punch in', 'Camera', 'Jumps closer at the start and stays there.', function (c, s, D) {
      var b = base(c); return { scale: [[0, b.z], [Math.min(.22, D * .5), b.z * (1 + .32 * s), 'easeOut']] }; }],
    ['snap', 'Snap back', 'Camera', 'Starts close and snaps out to normal.', function (c, s, D) {
      var b = base(c); return { scale: [[0, b.z * (1 + .42 * s)], [Math.min(.3, D * .5), b.z, 'easeOut']] }; }],
    ['hit', 'Zoom hit', 'Camera', 'In and straight back out. One for the beat.', function (c, s, D) {
      var b = base(c), k = Math.min(1, D / .5); return { scale: [[0, b.z], [.14 * k, b.z * (1 + .3 * s), 'easeOut'], [.46 * k, b.z, 'easeInOut']] }; }],
    ['pulse', 'Pulse', 'Camera', 'A bump on every beat marker — or twice a second if there are none.', function (c, s, D, st) {
      var b = base(c), beats = beatsIn(st, c), rows = [[0, b.z]];
      if (beats.length < 2) { beats = []; for (var t = .5; t < D - .05; t += .5) beats.push(t); }
      beats.slice(0, 240).forEach(function (t, i) {
        var gap = (i + 1 < beats.length ? beats[i + 1] : D) - t, up = Math.min(.07, gap * .25), down = Math.min(.3, gap * .8);
        rows.push([t, b.z, 'linear'], [t + up, b.z * (1 + .1 * s), 'easeOut'], [t + down, b.z, 'easeIn']);
      });
      return { scale: rows }; }],
    ['shake', 'Shake', 'Camera', 'Handheld shake for the whole clip.', function (c, s, D) {
      var b = base(c), R = rnd(c.id + 'shake'), n = Math.min(360, Math.max(2, Math.ceil(D * 12)));
      var X = [], Y = [], Ro = [];
      for (var i = 0; i <= n; i++) {
        var t = D * i / n, edge = (i === 0 || i === n) ? 0 : 1;
        X.push([t, b.x + (R() - .5) * .036 * s * edge, 'easeInOut']); Y.push([t, b.y + (R() - .5) * .048 * s * edge, 'easeInOut']);
        Ro.push([t, b.r + (R() - .5) * 1.4 * s * edge, 'easeInOut']);
      }
      var o = { positionX: X, positionY: Y, rotation: Ro };
      /* A shaken picture shows its edges; pushed in a little it does not.
         Only when the clip has no zoom of its own to keep. */
      if (!(c.keyframes && c.keyframes.scale && c.keyframes.scale.length)) o.scale = [[0, b.z * (1 + .05 * s)]];
      return o; }],
    ['impact', 'Impact', 'Camera', 'A hard shake that dies away in half a second.', function (c, s, D) {
      var b = base(c), R = rnd(c.id + 'impact'), len = Math.min(.5, D), n = 10, X = [], Y = [], Ro = [];
      for (var i = 0; i <= n; i++) {
        var t = len * i / n, a = i === n ? 0 : Math.pow(1 - i / n, 1.4);
        X.push([t, b.x + (R() - .5) * .11 * s * a, 'linear']); Y.push([t, b.y + (R() - .5) * .14 * s * a, 'linear']);
        Ro.push([t, b.r + (R() - .5) * 3 * s * a, 'linear']);
      }
      return { positionX: X, positionY: Y, rotation: Ro }; }],
    ['swing', 'Swing', 'Camera', 'Tilts gently one way, then the other.', function (c, s, D) {
      var b = base(c), rows = [], i = 0;
      for (var t = 0; t < D + .6; t += .6, i++) rows.push([Math.min(t, D), b.r + (i % 2 ? 1 : -1) * 2.6 * s, 'easeInOut']);
      return { rotation: rows }; }],
    ['float', 'Float', 'Camera', 'Drifts up and down, as if hanging in the air.', function (c, s, D) {
      var b = base(c), rows = [], i = 0;
      for (var t = 0; t < D + 1; t += 1, i++) rows.push([Math.min(t, D), b.y + (i % 2 ? 1 : -1) * .025 * s, 'easeInOut']);
      return { positionY: rows }; }],
    ['pan', 'Pan across', 'Camera', 'Slides sideways across a picture, pushed in so no edge shows.', function (c, s, D) {
      var b = base(c), z = 1 + .2 * s;
      return { scale: [[0, b.z * z]], positionX: [[0, b.x - .09 * s], [D, b.x + .09 * s, 'easeInOut']] }; }],

    /* ---- arriving and leaving ---- */
    ['in_left', 'Slide in: left', 'In and out', 'Arrives from the left edge.', slideIn(-1, 0)],
    ['in_right', 'Slide in: right', 'In and out', 'Arrives from the right edge.', slideIn(1, 0)],
    ['in_top', 'Slide in: top', 'In and out', 'Comes down from the top.', slideIn(0, -1)],
    ['in_bottom', 'Slide in: bottom', 'In and out', 'Comes up from the bottom.', slideIn(0, 1)],
    ['pop', 'Pop in', 'In and out', 'Appears small, overshoots, settles. Good on words and stickers.', function (c, s, D) {
      var b = base(c), k = Math.min(1, D / .34);
      return { scale: [[0, b.z * .2], [.17 * k, b.z * (1 + .1 * s), 'easeOut'], [.3 * k, b.z, 'easeInOut']] }; }],
    ['spin', 'Spin in', 'In and out', 'Spins up from small.', function (c, s, D) {
      var b = base(c), q = Math.min(.42, D * .5);
      return { rotation: [[0, b.r - 180 * s], [q, b.r, 'easeOut']], scale: [[0, b.z * .3], [q, b.z, 'easeOut']] }; }],
    ['drop', 'Drop in', 'In and out', 'Falls from the top and bounces once.', function (c, s, D) {
      var b = base(c), k = Math.min(1, D / .55);
      return { positionY: [[0, b.y - 2.3], [.3 * k, b.y, 'easeIn'], [.4 * k, b.y - .1 * s, 'easeOut'], [.5 * k, b.y, 'easeIn']] }; }],
    ['fadein', 'Fade in', 'In and out', 'Comes up from nothing.', function (c, s, D) {
      var b = base(c); return { opacity: [[0, 0], [Math.min(.45, D * .5), b.o, 'linear']] }; }],
    ['fadeout', 'Fade out', 'In and out', 'Goes to nothing at the end.', function (c, s, D) {
      var b = base(c), q = Math.min(.45, D * .5); return { opacity: [[0, b.o], [D - q, b.o, 'linear'], [D, 0, 'linear']] }; }],
    ['out_right', 'Slide out', 'In and out', 'Leaves to the right at the end.', function (c, s, D) {
      var b = base(c), q = Math.min(.38, D * .5); return { positionX: [[0, b.x], [D - q, b.x, 'linear'], [D, b.x + 2.3, 'easeIn']] }; }],
    ['shrink', 'Shrink away', 'In and out', 'Gets small and disappears at the end.', function (c, s, D) {
      var b = base(c), q = Math.min(.35, D * .5);
      return { scale: [[0, b.z], [D - q, b.z, 'linear'], [D, b.z * .1, 'easeIn']], opacity: [[0, b.o], [D - q, b.o, 'linear'], [D, 0, 'easeIn']] }; }]
  ];
  /* ---- 3D: the clip as a surface in space (editor-plane.js draws it) ------
     rotY turns it left and right about its upright axis, rotX tilts it
     forwards and back. Degrees, and relative to the pose the clip already
     has from the Turn and Tilt sliders. */
  function pose3(c) { var p = c.nc3 || {}; return { ry: +p.ry || 0, rx: +p.rx || 0 }; }
  MOVES.push(
    ['tilt_l', 'Turn left', '3D', 'Stands turned to the left, like a screen seen from the side.', function (c, s) {
      var p = pose3(c); return { rotY: [[0, p.ry + 32 * s]] }; }],
    ['tilt_r', 'Turn right', '3D', 'Stands turned to the right.', function (c, s) {
      var p = pose3(c); return { rotY: [[0, p.ry - 32 * s]] }; }],
    ['lean', 'Lean back', '3D', 'Tipped back like a page on a table.', function (c, s) {
      var p = pose3(c); return { rotX: [[0, p.rx + 34 * s]] }; }],
    ['flip_in', '3D flip in', '3D', 'Swings round into view from edge-on.', function (c, s, D) {
      var p = pose3(c), q = Math.min(.5, D * .5); return { rotY: [[0, p.ry + 90], [q, p.ry, 'easeOut']] }; }],
    ['flip_out', '3D flip out', '3D', 'Swings away to edge-on at the end.', function (c, s, D) {
      var p = pose3(c), q = Math.min(.5, D * .5); return { rotY: [[0, p.ry], [D - q, p.ry, 'linear'], [D, p.ry - 90, 'easeIn']] }; }],
    ['stand_up', 'Stand up', '3D', 'Rises from lying flat, like a sign being lifted.', function (c, s, D) {
      var p = pose3(c), q = Math.min(.55, D * .5); return { rotX: [[0, p.rx + 84], [q, p.rx, 'easeOut']] }; }],
    ['fall_back', 'Fall back', '3D', 'Tips over backwards at the end.', function (c, s, D) {
      var p = pose3(c), q = Math.min(.5, D * .5); return { rotX: [[0, p.rx], [D - q, p.rx, 'linear'], [D, p.rx + 84, 'easeIn']] }; }],
    ['spin3', '3D spin', '3D', 'Turns all the way round like a coin on a table.', function (c, s, D) {
      var p = pose3(c), turns = s > 1.2 ? 2 : 1; return { rotY: [[0, p.ry], [D, p.ry + 360 * turns, 'linear']] }; }],
    ['swing3', '3D swing', '3D', 'Turns a little one way, then the other, like a hanging sign.', function (c, s, D) {
      var p = pose3(c), rows = [], i = 0;
      for (var t = 0; t < D + .8; t += .8, i++) rows.push([Math.min(t, D), p.ry + (i % 2 ? 1 : -1) * 22 * s, 'easeInOut']);
      return { rotY: rows }; }],
    ['float3', '3D float', '3D', 'Drifts gently in space. Turns a still photo into a moving shot.', function (c, s, D) {
      var p = pose3(c), a = [], b = [], i = 0, t;
      for (t = 0; t < D + 1.3; t += 1.3, i++) a.push([Math.min(t, D), p.ry + (i % 2 ? 1 : -1) * 9 * s, 'easeInOut']);
      for (t = 0, i = 0; t < D + .9; t += .9, i++) b.push([Math.min(t, D), p.rx + (i % 2 ? -1 : 1) * 6 * s, 'easeInOut']);
      return { rotY: a, rotX: b }; }],
    ['orbit', 'Orbit', '3D', 'The camera goes round it, from one side to the other.', function (c, s, D) {
      var p = pose3(c), b = base(c);
      return { rotY: [[0, p.ry + 34 * s], [D, p.ry - 34 * s, 'easeInOut']], scale: [[0, b.z * .92], [D / 2, b.z, 'easeOut'], [D, b.z * .92, 'easeIn']] }; }],
    ['tumble', 'Tumble', '3D', 'Turns over and over on two axes at once.', function (c, s, D) {
      var p = pose3(c); return { rotY: [[0, p.ry], [D, p.ry + 360, 'linear']], rotX: [[0, p.rx], [D, p.rx + 360 * (s > 1.2 ? 2 : 1), 'linear']] }; }]
  );

  var BY_ID = {};
  MOVES.forEach(function (m) { BY_ID[m[0]] = m; });

  /* The moves that are not keyframes: [id, name, group, description]. */
  var SPECIAL = [
    ['zoomrev', 'Zoom reverse', 'Time', 'Half a second from the playhead zooms in, then rewinds while it zooms back out.'],
    ['boomerang', 'Play, then rewind', 'Time', 'The clip, and straight after it the same clip backwards.'],
    ['reverse', 'Reverse', 'Time', 'Plays the clip backwards. Press again to put it back.'],
    ['ramp_up', 'Speed ramp: slow to fast', 'Time', 'Starts in slow motion and accelerates.'],
    ['ramp_down', 'Speed ramp: fast to slow', 'Time', 'Rushes in and lands in slow motion.'],
    ['velocity', 'Velocity', 'Time', 'Fast, slow in the middle, fast again.'],
    ['words_one', 'One word at a time', 'Text', 'Each word on its own, one after another, with a small pop.'],
    ['words_build', 'Words build up', 'Text', 'The sentence appears word by word.'],
    ['typewriter', 'Typewriter', 'Text', 'The text appears letter by letter.']
  ];

  var strength = 1;
  var STRENGTHS = [['Soft', .6], ['Normal', 1], ['Strong', 1.6]];

  function selected() {
    var st = state(); if (!st) return null;
    var c = (st.clips || []).filter(function (x) { return x.id === st.selectedClipId; })[0];
    return c || null;
  }

  function applyKeys(id, opts) {
    var st = state(), c = selected(), m = BY_ID[id];
    if (!c) return fail('Select a clip on the timeline first.');
    if (c.kind === 'audio') return fail('That one is for something you can see. Select a video, picture or text clip.');
    var s = (opts && opts.strength) || strength, D = c.duration;
    var made = m[4](c, s, D, st), keys = clone(c.keyframes || {}), replaced = [];
    Object.keys(made).forEach(function (prop) {
      if (keys[prop] && keys[prop].length) replaced.push(prop);
      keys[prop] = rowsToKeys(D, made[prop]);
      /* put on while that slider is at 0: still nothing to see, until it comes up */
      if ((prop === 'opacity' || prop === 'scale') && c.transform && +c.transform[prop] === 0) keys[prop].forEach(function (k) { k.v0 = k.value; k.value = 0; });
    });
    commit({ clips: st.clips.map(function (x) { if (x.id !== c.id) return x; var n = clone(x); n.keyframes = keys; return n; }) });
    return ok(m[1] + ' is on the clip.' + (replaced.length ? ' It replaced the move that was using the same control.' : '') +
              ' Press play to see it; Undo takes it off.');
  }

  function clearMoves() {
    var st = state(), c = selected();
    if (!c) return fail('Select a clip on the timeline first.');
    commit({ clips: st.clips.map(function (x) { if (x.id !== c.id) return x; var n = clone(x); n.keyframes = {}; delete n.nc3; return n; }) });
    return ok('Moves taken off this clip.');
  }

  /* ---- Zoom reverse -------------------------------------------------------- */
  function zoomReverse(opts) {
    var st = state(), c = selected();
    if (!c || !isRealVideo(st, c)) return fail('Select a video clip, and put the playhead where the move should start.');
    var s = (opts && opts.strength) || strength, L = (opts && opts.length) || .5;
    var at = Math.max(0, (st.playhead || 0) - c.start);
    if (at >= c.duration - .2) at = 0;                      /* playhead not on the clip: use its start */
    L = Math.min(L, c.duration - at);
    if (L < .2) return fail('There is less than a fifth of a second left there. Move the playhead earlier.');
    var z = 1 + .47 * s;                                    /* 147% at Normal, as in the tutorial */
    var bz = valueAt((c.keyframes || {}).scale, at, base(c).z);
    var F = piece(c, at, at + L);
    F.keyframes.scale = rowsToKeys(L, [[0, bz], [L, bz * z, 'easeOut']]);
    var R = clone(F);
    R.id = uid('clip'); R.start = +(F.start + L).toFixed(4);
    R.keyframes = mirrorKeys(F.keyframes, L);
    R.speed = Object.assign({}, R.speed, { reverse: true });
    delete R.transitionIn; delete R.transitionOut;
    if (R.fadeIn) R.fadeIn = 0;                             /* and no dip where it turns round */
    if (F.fadeOut) F.fadeOut = 0;
    var out = [], skip = {};
    if (at > .03) out.push(piece(c, 0, at)); else { F.start = c.start; R.start = +(c.start + L).toFixed(4); if (c.transitionIn) F.transitionIn = c.transitionIn; }
    out.push(F, R);
    var endOfR = R.start + L;
    if (c.duration - (at + L) > .03) { var B = piece(c, at + L, c.duration); B.start = +endOfR.toFixed(4); out.push(B); }
    out.forEach(function (p) { skip[p.id] = 1; });
    var rest = ripple(st.clips.filter(function (x) { return x.id !== c.id; }), c.trackId, c.start + c.duration, L, skip);
    commit({ clips: rest.concat(out), selectedClipId: R.id });
    return ok('Zoom reverse added. The second half is being reversed now — it plays forwards until that finishes.');
  }

  /* ---- Play, then rewind --------------------------------------------------- */
  function boomerang() {
    var st = state(), c = selected();
    if (!c || !isRealVideo(st, c)) return fail('Select a video clip first.');
    if (c.duration * rateOf(c) > REV_MAX) return fail('That clip is too long to rewind in one go. Cut it to a minute or less first.');
    var R = clone(c);
    R.id = uid('clip'); R.selected = false; R.start = +(c.start + c.duration).toFixed(4);
    R.keyframes = mirrorKeys(c.keyframes || {}, c.duration);
    R.speed = Object.assign({}, R.speed, { reverse: !(c.speed && c.speed.reverse) });
    delete R.transitionIn; if (R.fadeIn) R.fadeIn = 0;
    var skip = {}; skip[R.id] = 1; skip[c.id] = 1;
    var rest = ripple(st.clips, c.trackId, c.start + c.duration, c.duration, skip).map(function (x) {
      if (x.id !== c.id) return x; var n = clone(x); delete n.transitionOut; if (n.fadeOut) n.fadeOut = 0; return n; });
    commit({ clips: rest.concat([R]), selectedClipId: R.id });
    return ok('The rewind is after the clip. It is being reversed now.');
  }

  function toggleReverse() {
    var st = state(), c = selected();
    if (!c || !isRealVideo(st, c)) return fail('Select a video clip first.');
    var on = !(c.speed && c.speed.reverse);
    if (on && c.duration * rateOf(c) > REV_MAX) return fail('That clip is too long to reverse in one go. Cut it to a minute or less first.');
    commit({ clips: st.clips.map(function (x) { if (x.id !== c.id) return x; var n = clone(x); n.speed = Object.assign({}, n.speed, { reverse: on }); return n; }) });
    return ok(on ? 'Reversing…' : 'Playing forwards again.');
  }

  /* ---- Speed ramps --------------------------------------------------------- */
  var RAMPS = {
    ramp_up:   [.5, .65, .85, 1.2, 1.7, 2.4],
    ramp_down: [2.4, 1.7, 1.2, .85, .65, .5],
    velocity:  [2.4, 1.4, .6, .5, 1.4, 2.4]
  };
  function ramp(id) {
    var st = state(), c = selected();
    if (!c || !(c.kind === 'video' || c.kind === 'audio') || !assetOf(st, c)) return fail('Select a video clip first.');
    if (c.kind === 'video' && !isRealVideo(st, c)) return fail('A picture has no speed. Select a video clip.');
    if (c.duration < .6) return fail('That clip is too short to ramp. It needs at least half a second.');
    var mult = RAMPS[id], n = mult.length, r0 = rateOf(c), part = c.duration / n, t = c.start, out = [], skip = {};
    for (var i = 0; i < n; i++) {
      var p = piece(c, part * i, part * (i + 1));
      var r = Math.max(.1, Math.min(5, +(r0 * mult[i]).toFixed(3)));
      p.speed = Object.assign({}, p.speed, { rate: r });
      p.keyframes = {};
      p.start = +t.toFixed(4);
      p.duration = +(part * r0 / r).toFixed(4);
      if (p.fadeIn > p.duration) p.fadeIn = p.duration; if (p.fadeOut > p.duration) p.fadeOut = p.duration;
      t += p.duration;
      skip[p.id] = 1; out.push(p);
    }
    var by = t - (c.start + c.duration);
    var rest = ripple(st.clips.filter(function (x) { return x.id !== c.id; }), c.trackId, c.start + c.duration, by, skip);
    commit({ clips: rest.concat(out), selectedClipId: out[0].id });
    return ok('Ramp added as six pieces. The clip is now ' + (t - c.start).toFixed(1) + ' seconds long.' +
              (Object.keys(c.keyframes || {}).length ? ' Its moves were taken off: add them again to the pieces.' : ''));
  }

  /* ---- Words --------------------------------------------------------------- */
  function words(id) {
    var st = state(), c = selected();
    if (!c || c.kind !== 'text') return fail('Select a text clip first.');
    var text = String((c.text && c.text.content) || '');
    var shown = [];
    if (id === 'typewriter') {
      var chars = Array.from(text), acc = '';
      chars.forEach(function (ch) { acc += ch; if (/\S/.test(ch)) shown.push(acc); });
    } else {
      var re = /\S+/g, m;
      while ((m = re.exec(text))) shown.push(id === 'words_one' ? m[0] : text.slice(0, m.index + m[0].length));
    }
    if (shown.length < 2) return fail('That text is one ' + (id === 'typewriter' ? 'letter' : 'word') + '. Type a few more first.');
    if (shown.length > 120) return fail('That is ' + shown.length + ' pieces — too many for one clip. Split the text into shorter clips first.');
    var each = c.duration / shown.length;
    if (each < 1 / 30) return fail('The clip is too short for ' + shown.length + ' pieces. Make it longer first.');
    var b = base(c), out = shown.map(function (content, i) {
      var p = clone(c);
      p.id = uid('clip'); p.selected = false;
      p.start = +(c.start + each * i).toFixed(4); p.duration = +each.toFixed(4);
      p.text = Object.assign({}, p.text, { content: content });
      p.keyframes = {};
      if (id === 'words_one' && each >= .16) p.keyframes.scale = rowsToKeys(each, [[0, b.z * .78], [Math.min(.1, each * .4), b.z, 'easeOut']]);
      if (i > 0) delete p.transitionIn;
      if (i < shown.length - 1) delete p.transitionOut;
      return p;
    });
    /* The last piece of a build-up keeps the whole text on screen to the end. */
    commit({ clips: st.clips.filter(function (x) { return x.id !== c.id; }).concat(out), selectedClipId: out[0].id });
    return ok(shown.length + ' pieces, ' + each.toFixed(2) + ' seconds each. Drag their edges to match the voice.');
  }

  /* Turn and Tilt: a 3D pose that holds. If the clip already has a 3D move on
     that axis, the whole move is carried round with it. */
  var poseStarted = 0;
  function setPose(axis, deg) {
    var st = state(), c = selected();
    if (!c || c.kind === 'audio') return fail('Select a video, picture or text clip first.');
    var now = Date.now();
    if (now - poseStarted > 900) { try { st.pushHistory(); } catch (e) {} }     /* one Undo step per pull of the slider */
    poseStarted = now;
    var was = pose3(c)[axis], prop = axis === 'ry' ? 'rotY' : 'rotX';
    store().setState({ clips: state().clips.map(function (x) {
      if (x.id !== c.id) return x;
      var n = clone(x); n.nc3 = Object.assign({}, n.nc3); n.nc3[axis] = deg;
      if (n.keyframes && n.keyframes[prop] && n.keyframes[prop].length) n.keyframes[prop].forEach(function (k) { k.value = +(k.value + deg - was).toFixed(3); });
      return n;
    }) });
    return true;
  }

  function run(id, opts) {
    try {
      if (BY_ID[id]) return applyKeys(id, opts);
      if (id === 'zoomrev') return zoomReverse(opts);
      if (id === 'boomerang') return boomerang();
      if (id === 'reverse') return toggleReverse();
      if (RAMPS[id]) return ramp(id);
      if (id === 'words_one' || id === 'words_build' || id === 'typewriter') return words(id);
      if (id === 'clear') return clearMoves();
    } catch (e) { return fail('That did not work: ' + ((e && e.message) || e)); }
    return fail('No such move.');
  }

  /* ==========================================================================
     A REAL REVERSE
     --------------------------------------------------------------------------
     A clip with speed.reverse set and no `ncRev` note has not been reversed
     yet. The watcher below makes a reversed copy of the stretch of source it
     uses, adds it as an asset, and points the clip at it:

        assetId      -> the reversed copy
        sourceStart  -> 0
        ncRev        -> { assetId, from, to } of the ORIGINAL

     and from then on the clip is an ordinary forwards clip of a file that
     happens to run backwards. speed.reverse stays set so the Reverse button
     stays lit; when somebody turns it off, the original is put back — at
     ncRev.to minus however far into the copy the clip now ends, so trimming
     a reversed clip and then un-reversing it keeps the same pictures.
     ========================================================================== */
  var REV_MAX = 60;                       /* seconds of source, per clip */
  var SONG_MAX = 600;                     /* the same for a sound clip */
  var revCache = {};                      /* key -> reversed asset id */
  var revGone = {};                       /* original|from -> how often its copy went, and when */
  var revBusy = {};                       /* clip id -> true */
  var revJobs = {};                       /* key -> promise of asset id */
  var revWait = {};                       /* key -> clips waiting for it */
  var lastEncoder = '';                   /* which encoder made the last reversed copy */

  function canReverse() {
    return typeof VideoEncoder === 'function' && typeof VideoFrame === 'function' &&
           !!(window.Mp4Muxer && window.Mp4Muxer.Muxer && window.Mp4Muxer.ArrayBufferTarget);
  }
  function wait(target, name, ms) {
    return new Promise(function (res) {
      var done = false, t = setTimeout(fin, ms);
      function fin() { if (done) return; done = true; clearTimeout(t); try { target.removeEventListener(name, fin); } catch (e) {} res(); }
      target.addEventListener(name, fin);
    });
  }
  function seekTo(v, t) {
    return new Promise(function (res) {
      var done = false, timer = setTimeout(fin, 5000);
      function fin() { if (done) return; done = true; clearTimeout(timer); v.removeEventListener('seeked', onSeeked); res(); }
      function onSeeked() {
        /* "seeked" says the position is reached; the picture for it follows
           within a frame. Ask for that frame, and do not wait for ever in a
           tab that is not being painted. */
        if (typeof v.requestVideoFrameCallback === 'function') { v.requestVideoFrameCallback(fin); setTimeout(fin, 120); }
        else setTimeout(fin, 30);
      }
      v.addEventListener('seeked', onSeeked);
      try { v.currentTime = t; } catch (e) { fin(); }
    });
  }
  /* THREE ENCODERS, IN ORDER, BECAUSE THE FIRST ONE IS NOT ALWAYS THERE.
     The reversed copy is a small video file made in the browser. The first
     choice is the machine's own H.264 encoder — and the exports from the
     laptop this was built for show that encoder cannot be relied on there
     (the frame-by-frame export fell back twice on it). So a reverse that only
     knew that one encoder would fail on exactly that machine, and a "zoom
     reverse" would quietly play forwards. If the first gives an error, hangs
     on its last frames or writes fewer frames than it was given, the same
     clip is made again with the browser's software H.264, and then with VP9,
     which every Chromium carries in software. */
  var ENCODERS = [
    { name: 'H.264', mux: 'avc', codecs: ['avc1.640033', 'avc1.640028', 'avc1.4D4028', 'avc1.42E028', 'avc1.42001F'], soft: false },
    { name: 'H.264 (software)', mux: 'avc', codecs: ['avc1.42E028', 'avc1.42001F', 'avc1.4D4028', 'avc1.640028'], soft: true },
    { name: 'VP9', mux: 'vp9', codecs: ['vp09.00.40.08', 'vp09.00.31.08', 'vp09.00.10.08'], soft: true }
  ];
  function encConfig(E, codec, w, h, bitrate, fps) {
    var c = { codec: codec, width: w, height: h, bitrate: bitrate, framerate: fps };
    if (E.mux === 'avc') c.avc = { format: 'avc' };
    if (E.soft) c.hardwareAcceleration = 'prefer-software';
    return c;
  }
  function pickCodec(E, w, h, bitrate, fps) {
    var i = 0;
    function next() {
      if (i >= E.codecs.length) return Promise.resolve('');
      var codec = E.codecs[i++];
      return VideoEncoder.isConfigSupported(encConfig(E, codec, w, h, bitrate, fps))
        .then(function (r) { return r && r.supported ? codec : next(); }, next);
    }
    return next();
  }
  function within(promise, ms, what) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { rej(new Error(what)); }, ms);
      promise.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); });
    });
  }
  /* [from, to] of a decoded sound, backwards: { planes, n, sr, loud }. It is
     always as long as it was asked for. Where the sound ends before the picture
     does, the missing part is silence at the FRONT of the reversed clip; left
     out, the sound came early by that much. */
  function backwards(ab, from, to, channels) {
    var sr = ab.sampleRate, n = Math.max(1, Math.round((to - from) * sr)), last = Math.round(to * sr) - 1, planes = [], loud = 0;
    for (var c = 0; c < channels; c++) {
      var src = ab.getChannelData(Math.min(c, ab.numberOfChannels - 1)), out = new Float32Array(n);
      for (var i = 0; i < n; i++) { var v = src[last - i] || 0; out[i] = v; if (v > loud) loud = v; else if (-v > loud) loud = -v; }
      planes.push(out);
    }
    return { planes: planes, n: n, sr: sr, loud: loud };
  }
  function decode(blob) {
    var Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    return blob.arrayBuffer().then(function (buf) { return window.ncDecodeSound(new Ctx(2, 48000, 48000), buf); });
  }
  /* A SOUND CLIP, BACKWARDS, AS A FILE OF ITS OWN. Reverse on a song was heard
     in the exported file and not in the editor, which went on playing it
     forwards: no browser plays a file backwards. A plain WAV, so it needs no
     encoder. */
  function reversedSong(asset, from, to) {
    return fetch(asset.url).then(function (r) { return r.blob(); }).then(decode).then(function (ab) {
      var ch = Math.min(2, ab.numberOfChannels), s = backwards(ab, from, to, ch), dv = new DataView(new ArrayBuffer(44 + s.n * ch * 2));
      [[0, 0x52494646], [8, 0x57415645], [12, 0x666d7420], [36, 0x64617461]].forEach(function (w) { dv.setUint32(w[0], w[1]); });   /* RIFF WAVE fmt data */
      dv.setUint32(4, 36 + s.n * ch * 2, true); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
      dv.setUint32(24, s.sr, true); dv.setUint32(28, s.sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); dv.setUint32(40, s.n * ch * 2, true);
      for (var i = 0, o = 44; i < s.n; i++) for (var c = 0; c < ch; c++, o += 2) dv.setInt16(o, Math.max(-1, Math.min(1, s.planes[c][i])) * 32767, true);
      return { file: new File([dv.buffer], String(asset.name || 'sound').replace(/\.[^.]+$/, '') + ' (reversed).wav', { type: 'audio/wav' }), duration: s.n / s.sr, sound: true, encoder: 'WAV' };
    });
  }

  /* The same stretch of sound, backwards, ready to encode. Null when there is
     no sound, or it cannot be read — a silent reversed clip is better than no
     reversed clip. */
  function reversedSound(blob, from, to) {
    if (!blob || blob.size > 400 * 1048576 || typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return Promise.resolve(null);
    return decode(blob).then(function (ab) {
      if (!ab || !ab.numberOfChannels) return null;
      var got = backwards(ab, from, to, 2), sr = got.sr, n = got.n, planes = got.planes;
      if (n < sr * .05 || got.loud < 1e-4) return null;
      var tries = [{ codec: 'mp4a.40.2', mux: 'aac' }, { codec: 'opus', mux: 'opus' }], k = 0;
      function next() {
        if (k >= tries.length) return null;
        var t = tries[k++], cfg = { codec: t.codec, sampleRate: sr, numberOfChannels: 2, bitrate: 128000 };
        return AudioEncoder.isConfigSupported(cfg).then(function (r) { return r && r.supported ? { cfg: cfg, mux: t.mux, planes: planes, n: n, sr: sr } : next(); }, next);
      }
      return next();
    }).catch(function () { return null; });
  }

  /* Returns a Promise of a File: [from, to] of the asset, backwards. */
  function makeReversed(asset, from, to, fps, onProgress) {
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    if (!/^(blob:|data:)/.test(asset.url)) v.crossOrigin = 'anonymous';
    v.src = asset.url;
    var soundBlob = null;
    return wait(v, 'loadeddata', 15000).then(function () {
      if (!v.videoWidth) throw new Error('the video could not be opened');
      return fetch(asset.url).then(function (r) { return r.blob(); }).then(function (b) { soundBlob = b; }, function () {});
    }).then(function () {
      return reversedSound(soundBlob, from, to);
    }).then(function (snd) {
      var k = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight));
      var w = Math.max(2, Math.round(v.videoWidth * k / 2) * 2), h = Math.max(2, Math.round(v.videoHeight * k / 2) * 2);
      var bitrate = Math.round(Math.max(4e6, w * h * fps * .14));
      var canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      var g = canvas.getContext('2d', { alpha: false });
      var N = Math.max(1, Math.round((to - from) * fps));
      var limit = isFinite(v.duration) && v.duration > 0 ? v.duration - .001 : to;
      var tried = [];

      function attempt(k) {
        if (k >= ENCODERS.length) return Promise.reject(new Error('no video encoder in this browser could make it (' + tried.join('; ') + ')'));
        var E = ENCODERS[k];
        return pickCodec(E, w, h, bitrate, fps).then(function (codec) {
          if (!codec) { tried.push(E.name + ': not available'); return attempt(k + 1); }
          return encodeWith(E, codec).then(null, function (e) {
            tried.push(E.name + ': ' + ((e && e.message) || e));
            return attempt(k + 1);
          });
        });
      }
      function encodeWith(E, codec) {
        var M = window.Mp4Muxer, target = new M.ArrayBufferTarget(), failed = '', written = 0, i = 0;
        var cfg = { target: target, video: { codec: E.mux, width: w, height: h, frameRate: fps }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' };
        if (snd) cfg.audio = { codec: snd.mux, sampleRate: snd.sr, numberOfChannels: 2 };
        var muxer = new M.Muxer(cfg);
        var enc = new VideoEncoder({
          output: function (chunk, meta) { try { muxer.addVideoChunk(chunk, meta); written++; } catch (e) { failed = failed || String((e && e.message) || e); } },
          error: function (e) { failed = failed || String((e && e.message) || e); }
        });
        var ec = encConfig(E, codec, w, h, bitrate, fps); ec.latencyMode = 'quality';
        enc.configure(ec);

        function sound() {
          if (!snd) return Promise.resolve();
          return new Promise(function (res) {
            var ae;
            try {
              ae = new AudioEncoder({ output: function (chunk, meta) { try { muxer.addAudioChunk(chunk, meta); } catch (e) {} }, error: function () {} });
              ae.configure(snd.cfg);
              var step = 4800;
              for (var o = 0; o < snd.n; o += step) {
                var len = Math.min(step, snd.n - o), data = new Float32Array(len * 2);
                data.set(snd.planes[0].subarray(o, o + len), 0); data.set(snd.planes[1].subarray(o, o + len), len);
                var ad = new AudioData({ format: 'f32-planar', sampleRate: snd.sr, numberOfFrames: len, numberOfChannels: 2,
                                         timestamp: Math.round(o / snd.sr * 1e6), data: data });
                ae.encode(ad); ad.close();
              }
              within(ae.flush(), 15000, 'sound').then(function () { try { ae.close(); } catch (e) {} res(); }, function () { res(); });
            } catch (e) { res(); }
          });
        }
        function frame() {
          if (failed) throw new Error(failed);
          if (i >= N) return Promise.resolve();
          var t = Math.max(0, Math.min(limit, to - (i + .5) / fps));
          return seekTo(v, t).then(function () {
            g.drawImage(v, 0, 0, w, h);
            var vf = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
            enc.encode(vf, { keyFrame: i % 30 === 0 }); vf.close();
            i++;
            if (onProgress) onProgress(i / N);
            if (enc.encodeQueueSize > 6) return new Promise(function (r) { setTimeout(r, 20); }).then(frame);
            return frame();
          });
        }
        function shut() { try { if (enc.state !== 'closed') enc.close(); } catch (e) {} }
        return sound().then(frame).then(function () { return within(enc.flush(), Math.max(6000, Math.min(20000, N * 60)), 'the encoder did not finish'); }).then(function () {
          shut();
          if (failed) throw new Error(failed);
          if (written < Math.max(1, N - Math.max(1, Math.round(N * .02)))) throw new Error('it wrote ' + written + ' of ' + N + ' frames');
          muxer.finalize();
          var name = String(asset.name || 'clip').replace(/\.[^.]+$/, '') + ' (reversed).mp4';
          return { file: new File([target.buffer], name, { type: 'video/mp4' }), width: w, height: h, duration: N / fps, sound: !!snd, encoder: E.name };
        }, function (e) { shut(); throw e; });
      }
      return attempt(0).then(function (r) {
        try { v.removeAttribute('src'); v.load(); } catch (e) {}
        return r;
      });
    });
  }

  function revKey(assetId, from, to, fps) { return assetId + '|' + from.toFixed(3) + '|' + to.toFixed(3) + '|' + fps; }

  function reverseClip(c) {
    var st = state(), a = assetOf(st, c);
    if (!a) return;
    var from = Math.max(0, c.sourceStart || 0), to = from + c.duration * rateOf(c);
    if (a.duration > 0) to = Math.min(to, a.duration);
    function undoFlag(why) {
      var s2 = state();
      store().setState({ clips: s2.clips.map(function (x) { if (x.id !== c.id || x.ncRev) return x; var n = clone(x); n.speed = Object.assign({}, n.speed, { reverse: false }); return n; }) });
      toast(why, 6000);
    }
    var song = isSound(st, c), max = song ? SONG_MAX : REV_MAX;
    if (!song && !canReverse()) return undoFlag('This browser cannot reverse a video. Try Chrome or Edge.');
    if (to - from > max + .01) return undoFlag(song ? 'That sound is too long to reverse in one go. Cut it to ten minutes or less first.' : 'That clip is too long to reverse in one go. Cut it to a minute or less first.');
    if (to - from < .03) return undoFlag('There is nothing there to reverse.');
    var fps = Math.max(24, Math.min(60, Math.round((st.settings && st.settings.fps) || 30)));
    var key = revKey(a.id, from, to, fps);
    /* Its copy can have been removed from Media since: then it is made again. This
       used to hand out the file that was gone, watch() below put the original
       back, and that asked for the same reverse, for ever: the page froze. */
    if (revCache[key] && !(st.assets || []).some(function (x) { return x.id === revCache[key]; })) delete revCache[key];
    revBusy[c.id] = true; revWait[key] = (revWait[key] || 0) + 1;
    var fresh = !revCache[key];
    var job = revCache[key] ? Promise.resolve(revCache[key]) : (revJobs[key] || (revJobs[key] = (song ? reversedSong(a, from, to) : makeReversed(a, from, to, fps, function (p) {
      toast('Reversing… ' + Math.round(p * 100) + '%', 0);
    })).then(function (r) {
      var id = uid('asset_rev');
      var s2 = state();
      store().setState({ assets: (s2.assets || []).concat([{ id: id, name: r.file.name, kind: song ? 'audio' : 'video', url: URL.createObjectURL(r.file), duration: r.duration,
                                                             width: r.width, height: r.height, thumbnail: a.thumbnail || '', createdAt: Date.now(), ncReversedOf: a.id }]) });
      revCache[key] = id;
      lastEncoder = r.encoder;
      toast(r.sound ? 'Reversed.' : 'Reversed. That piece has no sound.', 2500);
      return id;
    })));
    job.then(function (revId) {
      delete revBusy[c.id]; delete revJobs[key]; revWait[key]--;
      var s2 = state(), sel = s2.selectedClipId, took = false;
      var next = s2.clips.map(function (x) {
        if (x.id !== c.id || x.ncRev || !(x.speed && x.speed.reverse) || x.assetId !== a.id) return x;
        var xf = Math.max(0, x.sourceStart || 0);
        if (Math.abs(xf - from) > .002 || Math.abs(xf + x.duration * rateOf(x) - to) > .002 && !(a.duration > 0 && to >= a.duration - .002)) return x;
        took = true;
        var n = clone(x); n.assetId = revId; n.sourceStart = 0; n.ncRev = { assetId: a.id, from: from, to: to };
        /* A NEW ID, ON PURPOSE. The preview keeps one <video> per clip id and
           gives it its file once, when it first meets the clip. Changing
           assetId in place left the preview playing the ORIGINAL file under a
           clip that now pointed at the reversed one — the export was right
           and the preview was not (measured: element src = the original's,
           picture = frame 0). A new id is a new element with the right file. */
        n.id = uid('clip');
        if (sel === x.id) sel = n.id;
        return n;
      });
      var now = { clips: next, selectedClipId: sel };
      /* cut or trimmed while it was being made, so nothing plays this copy: not left in Media */
      if (!took && fresh && !revWait[key] && !next.some(function (x) { return x.assetId === revId; })) {
        now.assets = s2.assets.filter(function (x) { if (x.id === revId) { try { URL.revokeObjectURL(x.url); } catch (e) {} } return x.id !== revId; });
        delete revCache[key];
      }
      store().setState(now);
      setTimeout(watch, 0);                       /* the clip may have been changed meanwhile: look again */
    }, function (e) {
      delete revBusy[c.id]; delete revJobs[key]; revWait[key]--;
      undoFlag('That clip could not be reversed: ' + (window.ncPlainError ? window.ncPlainError(e, 'its file is no longer open in the editor. Add the file again, then reverse it.') : ((e && e.message) || e)));
    });
  }

  function watch() {
    var st = state(); if (!st || !st.clips) return;
    var put = null;
    st.clips.forEach(function (c) {
      if (c.ncRev && !(c.speed && c.speed.reverse)) {
        /* Reverse turned off: back to the original, at the matching place. */
        put = put || {};
        var end = (c.sourceStart || 0) + c.duration * rateOf(c);
        put[c.id] = { assetId: c.ncRev.assetId, sourceStart: Math.max(0, c.ncRev.to - end) };
      } else if (c.ncRev && !assetOf(st, c)) {
        /* The copy is gone (a reload). If the original is here, make it again. */
        var orig = (st.assets || []).filter(function (a) { return a.id === c.ncRev.assetId; })[0];
        if (orig && !revBusy[c.id]) {
          /* gone a second time within a few seconds: something takes it away, so stop */
          var k = orig.id + '|' + c.ncRev.from, was = revGone[k], n = was && Date.now() - was.at < 8000 ? was.n + 1 : 1;
          revGone[k] = { n: n, at: Date.now() };
          put = put || {}; put[c.id] = { assetId: orig.id, sourceStart: c.ncRev.from, stop: n > 2 };
          if (n > 2) toast('That clip could not be reversed: its reversed copy keeps disappearing from Media.', 6000);
        }
      } else if (!c.ncRev && c.speed && c.speed.reverse && !revBusy[c.id] && (isRealVideo(st, c) || isSound(st, c))) {
        reverseClip(c);
      }
    });
    if (put) {
      var sel = st.selectedClipId;
      var next = st.clips.map(function (c) {
        var p = put[c.id]; if (!p) return c;
        var n = clone(c); n.assetId = p.assetId; n.sourceStart = p.sourceStart; delete n.ncRev;
        if (p.stop) n.speed = Object.assign({}, n.speed, { reverse: false });
        n.id = uid('clip');                       /* a different file: a new id, as above */
        if (sel === c.id) sel = n.id;
        return n;
      });
      store().setState({ clips: next, selectedClipId: sel });
    }
  }

  /* ==========================================================================
     THE PANEL
     ========================================================================== */
  var panel = null, pill = null, toastEl = null, toastTimer = 0, lastMsg = { ok: true, text: '' };
  var CSS = [
    '.ncmv-btn{position:fixed;left:-9999px;top:-9999px}',
    '.ncmv{position:fixed;left:84px;top:112px;width:324px;max-height:calc(100vh - 140px);overflow:auto;z-index:10000;',
      'background:rgba(17,19,30,.96);color:#E6E9F2;border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 18px 50px rgba(0,0,0,.45);padding:14px;font:500 13px/1.4 Inter,system-ui,sans-serif}',
    '.ncmv h4{margin:0 0 2px;font:800 15px/1.2 Inter,system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center}',
    '.ncmv h4 button{all:unset;cursor:pointer;width:26px;height:26px;border-radius:8px;text-align:center;font-size:16px;color:inherit}',
    '.ncmv h4 button:hover{background:rgba(255,255,255,.1)}',
    '.ncmv p{margin:0 0 10px;color:#A8B0C6;font-size:12px}',
    '.ncmv .who{margin:0 0 10px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.06);font-size:12px;color:#C9D0E2}',
    '.ncmv .row{display:flex;align-items:center;gap:8px;margin:0 0 4px}',
    '.ncmv .row label{color:#A8B0C6;font-size:12px;flex:none}',
    '.ncmv .row.pose{margin:0 2px 6px}.ncmv .row.pose label{width:34px}',
    '.ncmv .seg{display:flex;gap:4px;flex:1}',
    '.ncmv .seg button{all:unset;cursor:pointer;flex:1;text-align:center;padding:6px 0;border-radius:8px;font:700 11px/1 system-ui;',
      'border:1px solid rgba(255,255,255,.14);color:#C9D0E2}',
    '.ncmv .seg button.on{background:#5B3FD6;border-color:#7C5CFF;color:#fff}',
    '.ncmv .grp{margin:12px 2px 6px;font:800 10px/1 system-ui;letter-spacing:.09em;text-transform:uppercase;color:#A8B0C6}',
    '.ncmv .list{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.ncmv .list button{all:unset;cursor:pointer;box-sizing:border-box;border-radius:10px;border:1px solid rgba(255,255,255,.12);padding:7px 8px;',
      'background:rgba(255,255,255,.04);min-height:58px;display:block}',
    '.ncmv .list button b{display:block;font:700 12px/1.2 system-ui;color:#fff;margin-bottom:2px}',
    '.ncmv .list button span{display:block;font:500 10.5px/1.3 system-ui;color:#A8B0C6}',
    '.ncmv .list button:hover,.ncmv .list button:focus-visible{border-color:#00E5FF}',
    '.ncmv .list.wide{grid-template-columns:1fr}',
    '.ncmv .list.wide button{min-height:0}',
    '.ncmv .off{all:unset;cursor:pointer;display:block;box-sizing:border-box;width:100%;text-align:center;margin-top:12px;padding:8px;border-radius:10px;',
      'border:1px solid rgba(255,255,255,.2);font:700 12px/1 system-ui;color:#E6E9F2}',
    '.ncmv .off:hover{border-color:#FF8A8A;color:#fff}',
    '.ncmv .msg{min-height:16px;margin-top:8px;font-size:12px;color:#7DE3F4}',
    '.ncmv .msg.bad{color:#FFB4A8}',
    '.ncmv-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:10050;padding:9px 14px;border-radius:10px;',
      'background:rgba(17,19,30,.96);color:#fff;border:1px solid rgba(255,255,255,.16);font:700 13px/1.3 system-ui;box-shadow:0 10px 30px rgba(0,0,0,.4);max-width:86vw}',
    'html[data-theme="light"] .ncmv{background:rgba(255,255,255,.98);color:#1B2233;border-color:rgba(15,23,42,.16)}',
    'html[data-theme="light"] .ncmv p,html[data-theme="light"] .ncmv .row label,html[data-theme="light"] .ncmv .grp{color:#4A556B}',
    'html[data-theme="light"] .ncmv .who{background:rgba(15,23,42,.06);color:#2B3447}',
    'html[data-theme="light"] .ncmv .seg button{color:#2B3447;border-color:rgba(15,23,42,.2)}',
    'html[data-theme="light"] .ncmv .seg button.on{color:#fff}',
    'html[data-theme="light"] .ncmv .list button{border-color:rgba(15,23,42,.18);background:rgba(15,23,42,.03)}',
    'html[data-theme="light"] .ncmv .list button b{color:#1B2233}',
    'html[data-theme="light"] .ncmv .list button span{color:#4A556B}',
    'html[data-theme="light"] .ncmv .off{color:#1B2233;border-color:rgba(15,23,42,.3)}',
    'html[data-theme="light"] .ncmv .msg{color:#0B7285}',
    'html[data-theme="light"] .ncmv .msg.bad{color:#B42318}',
    '@media (max-width:640px){.ncmv{left:8px;right:8px;width:auto;top:auto;bottom:8px;max-height:62vh}}'
  ].join('');

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function css() { if (!document.getElementById('ncmvcss')) { var st = el('style'); st.id = 'ncmvcss'; st.textContent = CSS; document.head.appendChild(st); } }
  function show() { var m = panel && panel.querySelector('.msg'); if (m) { m.textContent = lastMsg.text; m.classList.toggle('bad', !lastMsg.ok); } }
  function ok(text) { lastMsg = { ok: true, text: text }; show(); return true; }
  function fail(text) { lastMsg = { ok: false, text: text }; show(); return false; }
  function toast(text, ms) {
    if (!document.body) return;
    css();
    if (!toastEl) { toastEl = el('div', 'ncmv-toast'); toastEl.setAttribute('role', 'status'); }
    toastEl.textContent = text;
    if (!toastEl.parentNode) document.body.appendChild(toastEl);
    clearTimeout(toastTimer);
    /* A progress message with no time limit still clears itself if the work
       behind it stops reporting. */
    toastTimer = setTimeout(function () { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl); }, ms || 20000);
  }

  function paint() {
    if (!panel) return;
    var c = selected(), who = panel.querySelector('.who');
    var kind = !c ? '' : c.kind === 'text' ? 'text' : c.kind === 'audio' ? 'sound' : 'video or picture';
    who.textContent = c ? 'Selected: ' + (c.name || 'a clip') + ' (' + kind + '). A move goes on this clip.'
                        : 'Nothing is selected. Click a clip on the timeline, then press a move.';
    Array.prototype.forEach.call(panel.querySelectorAll('.seg button'), function (b) { b.classList.toggle('on', b.__v === strength); });
    Array.prototype.forEach.call(panel.querySelectorAll('input[data-pose]'), function (inp) {
      if (document.activeElement === inp) return;
      var v = c ? Math.round(pose3(c)[inp.getAttribute('data-pose')]) : 0;
      inp.value = v; var o = inp.parentNode.querySelector('output'); if (o) o.textContent = v + '°';
    });
  }

  function open() {
    if (panel) { close(); return; }
    css();
    panel = el('div', 'ncmv'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Moves');
    var h = el('h4', '', 'Moves'); var x = el('button', '', '×'); x.type = 'button'; x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.onclick = close; h.appendChild(x);
    panel.appendChild(h);
    panel.appendChild(el('p', '', 'What edits are made of: zooms, shakes, rewinds, speed ramps and words that arrive one at a time. One press each, and Undo takes it off.'));
    panel.appendChild(el('div', 'who'));
    var row = el('div', 'row'); row.appendChild(el('label', '', 'How strong'));
    var seg = el('div', 'seg');
    STRENGTHS.forEach(function (S) { var b = el('button', '', S[0]); b.type = 'button'; b.__v = S[1]; b.onclick = function () { strength = S[1]; paint(); }; seg.appendChild(b); });
    row.appendChild(seg); panel.appendChild(row);

    var all = SPECIAL.filter(function (m) { return m[2] === 'Time'; })
      .concat(MOVES).concat(SPECIAL.filter(function (m) { return m[2] === 'Text'; }));
    ['Time', 'Camera', '3D', 'In and out', 'Text'].forEach(function (G) {
      panel.appendChild(el('div', 'grp', G === 'Time' ? 'Time and rewind' : G === 'Text' ? 'Words (select a text clip)' : G === '3D' ? '3D — any clip, in space' : G));
      if (G === '3D') {
        [['ry', 'Turn'], ['rx', 'Tilt']].forEach(function (A) {
          var r = el('div', 'row pose'); r.appendChild(el('label', '', A[1]));
          var inp = el('input'); inp.type = 'range'; inp.min = -80; inp.max = 80; inp.step = 1; inp.value = 0;
          inp.setAttribute('aria-label', A[1] + ' in 3D'); inp.setAttribute('data-pose', A[0]); inp.style.flex = '1'; inp.style.minWidth = '0';
          var out = el('output', '', '0°'); out.style.cssText = 'width:38px;text-align:right;font:700 11px/1 system-ui;color:inherit';
          inp.oninput = function () { if (setPose(A[0], +inp.value)) out.textContent = inp.value + '°'; };
          r.appendChild(inp); r.appendChild(out); panel.appendChild(r);
        });
      }
      var list = el('div', 'list');
      all.forEach(function (m) {
        if (m[2] !== G) return;
        var b = el('button'); b.type = 'button'; b.setAttribute('data-move', m[0]);
        b.appendChild(el('b', '', m[1])); b.appendChild(el('span', '', m[3]));
        b.onclick = function () { run(m[0]); paint(); };
        list.appendChild(b);
      });
      panel.appendChild(list);
    });
    var off = el('button', 'off', 'Take the moves off this clip'); off.type = 'button'; off.onclick = function () { run('clear'); };
    panel.appendChild(off);
    panel.appendChild(el('div', 'msg'));
    document.body.appendChild(panel);
    lastMsg = { ok: true, text: '' };
    paint();
    document.addEventListener('keydown', onKey);
  }
  function close() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function boot() {
    if (!document.body) return setTimeout(boot, 50);
    css();
    /* Off screen: editor-rail.js gives it its place, as it does for 3D. */
    pill = el('button', 'ncmv-btn', 'Moves'); pill.type = 'button'; pill.title = 'Zooms, shakes, rewinds, speed ramps and word-by-word text';
    pill.onclick = open;
    document.body.appendChild(pill);
    var tries = 0, iv = setInterval(function () {
      var s = store();
      if (s && s.subscribe && s.getState) {
        clearInterval(iv);
        fixSplit();
        var lastClips = null, lastAssets = null, lastSel = null;
        s.subscribe(function (st) {
          if (st.clips !== lastClips || st.assets !== lastAssets) { lastClips = st.clips; lastAssets = st.assets; watch(); }
          if (st.selectedClipId !== lastSel) { lastSel = st.selectedClipId; paint(); }
          if (st.splitClip && !st.splitClip.__ncFixed) fixSplit();
        });
        watch();
      } else if (++tries > 200) clearInterval(iv);
    }, 100);
  }

  window.NC_MOVES = {
    open: open, close: close, run: run,
    list: SPECIAL.concat(MOVES).map(function (m) { return [m[0], m[1], m[2]]; }),
    strength: function (v) { if (v) strength = v; return strength; },
    last: function () { return lastMsg; },
    busy: function () { return Object.keys(revBusy).length; },
    pose: setPose,
    encoder: function () { return lastEncoder; },
    /* for the tests */
    _slice: sliceKeys, _mirror: mirrorKeys, _valueAt: valueAt, _reverse: makeReversed, _backwards: backwards
  };
  boot();
})();
