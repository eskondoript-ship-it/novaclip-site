/* NOVACLIP — EDITING AN EFFECT OR A TRANSITION, NOT JUST PICKING ONE
 * ===========================================================================
 * Asked for, with a picture of gl-transitions.com: parameter sliders, a
 * duration and delay, and a draggable easing curve. Until now the FX library
 * applied a transition at a fixed 0.6s with a fixed linear progress, and an
 * effect at one of three canned strengths. You could choose a look; you could
 * not shape it.
 *
 * WHERE THE SETTINGS LIVE, AND THE HONEST LIMIT OF IT
 * ---------------------------------------------------------------------------
 * A painter is called as fn(g, w, h, v) or fn(g, w, h, p, dir). It is handed
 * pixels and a number and NOTHING ELSE — no clip, no id, no context. So a
 * painter cannot look up "what did the user set for me, on this clip".
 *
 * THAT PARAGRAPH USED TO END HERE, AND IT WAS WRONG.
 *
 * What stood here said settings are per effect and not per clip — set Oil
 * paint to a radius of 3 and every clip using Oil paint gets radius 3 — and
 * called it a limit that "needs the bundle's own clip schema to carry the
 * parameters, which is not something a sidecar can add". It was reported as
 * the bug it is: "when i change an effect on a clip if there are other clips
 * with it they change too".
 *
 * The premise was right and the conclusion was not. A painter really is
 * handed pixels and a number. But it RUNS INSIDE window.__ncGrade(ctx, clip,
 * parts), which is handed the clip — so remembering whose frame is being
 * drawn at the top of that hook gives every painter beneath it a clip
 * without changing one painter signature or touching the clip schema.
 *
 * settings[id] is now the effect's defaults, which is what a fresh drop of it
 * starts from and what the editor edits when no clip is selected.
 * What one clip asked for is on the clip itself, in `ncFx`. See PER CLIP, NOT
 * PER EFFECT further down.
 *
 * Duration is the exception and is genuinely per clip, because the bundle
 * already stores it: setClipTransition(id, dir, {type, duration}).
 *
 * HOW IT TAKES EFFECT
 * ---------------------------------------------------------------------------
 * By wrapping the pack's own painters. NC_FX.PAINT[id] and .TPAINT[id] are
 * plain functions in a plain object, so each one is replaced with a wrapper
 * that reads the current settings,
 * exposes the parameters, and then calls the original. Nothing in the
 * renderer changes and nothing in the bundle is patched.
 *
 * It wraps ONLY ids this pack owns, for their parameters. The timing of a
 * transition is asked for once a frame by editor-fx.js, for all of them: see
 * shape() below.
 *
 * THE EASING CURVE IS A REAL CUBIC BEZIER
 * ---------------------------------------------------------------------------
 * Two draggable control points, same shape as the one in the picture and the
 * same maths CSS uses for cubic-bezier(). Solved by bisection rather than
 * Newton: it runs once per frame on a value already between 0 and 1, so
 * twenty iterations of bisection is nothing, and it cannot diverge the way
 * Newton can on the near-vertical curves people actually drag these into.
 */
(function () {
  'use strict';
  if (window.NC_FX_EDIT) return;

  var STORE_KEY = 'nc_fx_settings';

  /* ---- what each thing can be adjusted by --------------------------------
     Declared, not invented. An effect only appears with a parameter here if
     there is a real second dimension to it — a radius, a count, an angle.
     Giving all 43 a fake knob so the panel looks richer would be padding of
     the worst sort, because every one of those sliders would be a promise
     that moving it does something.

     `v` (strength) is implicit on every effect and is not listed. */
  var PARAMS = {
    /* effects */
    oil:          [{ k: 'radius',  label: 'Brush size',   min: 1, max: 5,  step: 1,    def: 2 }],
    bokeh:        [{ k: 'size',    label: 'Disc size',    min: .5, max: 2, step: .05,  def: 1 }],
    stainedglass: [{ k: 'cells',   label: 'Cell size',    min: .5, max: 2, step: .05,  def: 1 }],
    glassblocks:  [{ k: 'grid',    label: 'Blocks',       min: 3, max: 14, step: 1,    def: 7 }],
    tunnel:       [{ k: 'depth',   label: 'Repeats',      min: 2, max: 9,  step: 1,    def: 5 }],
    echo:         [{ k: 'ghosts',  label: 'Ghosts',       min: 1, max: 7,  step: 1,    def: 4 }],
    dither:       [{ k: 'levels',  label: 'Levels',       min: 2, max: 10, step: 1,    def: 4 }],
    crt:          [{ k: 'gap',     label: 'Scanline gap', min: .5, max: 3, step: .1,   def: 1 }],
    motionblur:   [{ k: 'angle',   label: 'Angle',        min: 0, max: 180, step: 5,   def: 0 }],
    twirl:        [{ k: 'turns',   label: 'Turns',        min: .5, max: 4, step: .1,   def: 2.2 }],
    pincushion:   [{ k: 'amount',  label: 'Amount',       min: .1, max: 1, step: .05,  def: .45 }],
    /* transitions */
    venetian:     [{ k: 'slats',   label: 'Slats',        min: 4, max: 24, step: 1,    def: 12 }],
    blinds:       [{ k: 'slats',   label: 'Blinds',       min: 4, max: 20, step: 1,    def: 10 }],
    spiral:       [{ k: 'turns',   label: 'Turns',        min: 1, max: 5,  step: .1,   def: 2.2 }],
    mosaicshuffle:[{ k: 'tiles',   label: 'Tiles',        min: 5, max: 20, step: 1,    def: 12 }],
    melt:         [{ k: 'columns', label: 'Columns',      min: 8, max: 48, step: 2,    def: 26 }],
    inkbleed:     [{ k: 'blots',   label: 'Blots',        min: 4, max: 24, step: 1,    def: 14 }],
    tilesflip:    [{ k: 'tiles',   label: 'Tiles',        min: 3, max: 12, step: 1,    def: 7 }],
    blockslide:   [{ k: 'rows',    label: 'Rows',         min: 3, max: 18, step: 1,    def: 9 }],
    ripplegrid:   [{ k: 'cells',   label: 'Cells',        min: 4, max: 16, step: 1,    def: 10 }],
    glasswipe:    [{ k: 'band',    label: 'Band width',   min: .06, max: .4, step: .01, def: .16 }],
    lensflare:    [{ k: 'ghosts',  label: 'Ghosts',       min: 0, max: 6,  step: 1,    def: 3 }],
    wobble:       [{ k: 'waves',   label: 'Waves',        min: 4, max: 24, step: 1,    def: 12 }],
    vortex:       [{ k: 'spin',    label: 'Spin',         min: 1, max: 6,  step: .2,   def: 3.4 }]
  };

  /* The presets in the easing dropdown. The four CSS names plus the two that
     an edit actually wants: a hard snap at the end, and an overshoot. */
  var CURVES = {
    'Linear':      [0, 0, 1, 1],
    'Ease':        [.25, .1, .25, 1],
    'Ease in':     [.42, 0, 1, 1],
    'Ease out':    [0, 0, .58, 1],
    'Ease in out': [.42, 0, .58, 1],
    'Snap':        [.9, .05, 1, .55],
    'Overshoot':   [.34, 1.4, .64, 1]
  };

  var DEF = { duration: 0.6, delay: 0, curve: [0, 0, 1, 1], params: {} };

  var settings = {};
  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) settings = JSON.parse(raw) || {};
  } catch (e) { settings = {}; }

  function cfg(id) {
    if (!settings[id]) {
      settings[id] = { duration: DEF.duration, delay: DEF.delay,
                       curve: DEF.curve.slice(), params: {} };
      var ps = PARAMS[id] || [];
      for (var i = 0; i < ps.length; i++) settings[id].params[ps[i].k] = ps[i].def;
    }
    return settings[id];
  }
  function save() {
    prune();
    try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {}
  }

  /* =========================================================================
     PER CLIP, NOT PER EFFECT
     =========================================================================
     The header of this file used to promise the opposite, and said so plainly
     as a limit: "settings are PER EFFECT, not per clip. Set Oil paint to a
     radius of 3 and every clip using Oil paint gets radius 3." That was true
     and it was reported as the bug it is — "when i change an effect on a clip
     if there are other clips with it they change too".

     The reason given was that a painter is handed fn(g, w, h, v) and nothing
     else: no clip, no id, no context, so it cannot look up what this clip
     wanted. That part is still true. What the note missed is that the painter
     does not have to: it runs INSIDE window.__ncGrade(ctx, clip, parts), which
     is handed the clip. Wrapping that hook and remembering whose frame is
     being drawn gives every painter underneath it a clip for free, without
     changing a single painter signature.

     So settings[id] stays as the effect's own defaults — what a fresh drop of
     that effect starts from — and the clip holds what it asked for. Reads
     prefer the clip's copy and fall back to the default; the editor writes to
     the clip's copy whenever a clip is selected.

     This makes the old behaviour reachable rather than lost: with no clip
     selected the editor still edits the effect's defaults, which is what you
     want when setting up a look before applying it anywhere. */

  /* WHERE A CLIP'S OWN COPY LIVES: ON THE CLIP (`ncFx`), in the project.
     It used to be in this browser's storage under effect@clip, and to be looked
     up by an id remembered while __ncGrade ran. Painting happens after that hook
     has returned (editor-fx.js borrows the drawImage that follows), so by then
     the id was forgotten and every clip was painted with the defaults: moving a
     slider on a clip changed nothing. The painter now says whose frame it is
     (__ncPaintClip). And because the copy is part of the clip it is redrawn at
     once, comes along when the clip is split, copied or opened on another
     device, and goes back with Undo. */
  function keyFor(id, clipId) { return clipId ? id + '@' + clipId : id; }

  function clipById(clipId) {
    try {
      var list = window.__ncStore.getState().clips;
      for (var i = 0; i < list.length; i++) if (list[i].id === clipId) return list[i];
    } catch (e) {}
    return null;
  }
  function selectedClipId() {
    try {
      var st = window.__ncStore.getState();
      return st && st.selectedClipId ? st.selectedClipId : null;
    } catch (e) { return null; }
  }

  /* Reading. The clip's own copy if it has one, otherwise the effect's. */
  function own(clip, id) {
    if (!clip) return null;
    var c = clip.ncFx && clip.ncFx[id];
    if (c && c.params && c.curve) return c;
    return settings[keyFor(id, clip.id)] || null;            /* kept from before */
  }
  function cfgFor(id, clipId) { return own(clipId ? clipById(clipId) : null, id) || cfg(id); }
  function cfgNow(id) { return own(window.__ncPaintClip, id) || cfg(id); }

  /* A copy to work on, starting from what the clip looks like now: its own
     strength or length wins over a remembered one. */
  function cfgForEdit(id, clipId) {
    if (clipId === undefined) clipId = selectedClipId();
    if (!clipId) return cfg(id);
    var base = cfgFor(id, clipId), clip = clipById(clipId);
    var copy = { duration: base.duration, delay: base.delay, curve: base.curve.slice(), params: Object.assign({}, base.params) };
    if (typeof base.strength === 'number') copy.strength = base.strength;
    if (clip && clip.effects && clip.effects[id] > 0) copy.strength = clip.effects[id];
    ends(clip, id).forEach(function (e) { if (clip[e[1]].duration > 0) copy.duration = clip[e[1]].duration; });
    return copy;
  }
  /* The ends of a clip this transition is on. */
  function ends(clip, id) {
    return [['in', 'transitionIn'], ['out', 'transitionOut']].filter(function (e) { return clip && clip[e[1]] && clip[e[1]].type === id; });
  }

  /* Writing. `what` is the slider that moved: strength and length are the
     clip's own fields, changed if the effect is on it, and everything else
     goes into its copy. With no clip it is the effect's default, as before. */
  function commit(id, clipId, c, what) {
    var clip = clipId && clipById(clipId);
    if (!clip) { save(); return; }
    var st = window.__ncStore.getState(), done = false;
    try {
      if (what === 'strength' && clip.effects && clip.effects[id] > 0) {
        var one = {}; one[id] = c.strength; st.updateClipEffects(clipId, one); done = true;
      } else if (what === 'duration') {
        ends(clip, id).forEach(function (e) { st.setClipTransition(clipId, e[0], Object.assign({}, clip[e[1]], { duration: c.duration })); done = true; });
      }
      if (done) return;
      var mine = {}; mine[id] = { duration: c.duration, delay: c.delay, curve: c.curve.slice(), params: Object.assign({}, c.params) };
      if (typeof c.strength === 'number') mine[id].strength = c.strength;
      st.updateClip(clipId, { ncFx: Object.assign({}, clip.ncFx || {}, mine) });
    } catch (e) {}
  }

  /* A clip's settings from before outlive the clip otherwise. Only runs when the
     store is readable, so a save during startup never throws anything away. */
  function prune() {
    var st;
    try { st = window.__ncStore && window.__ncStore.getState(); } catch (e) { return; }
    if (!st || !st.clips || !st.clips.length) return;
    var alive = {};
    for (var i = 0; i < st.clips.length; i++) alive[st.clips[i].id] = true;
    for (var k in settings) {
      if (!Object.prototype.hasOwnProperty.call(settings, k)) continue;
      var at = k.indexOf('@');
      if (at < 0) continue;
      if (!alive[k.slice(at + 1)]) delete settings[k];
    }
  }

  /* ---- the curve ---------------------------------------------------------
     cubic-bezier(x1,y1,x2,y2) with P0 at (0,0) and P3 at (1,1), exactly as
     CSS defines it. x is time, y is progress. Given a time, find the t whose
     x matches, then read that t's y. */
  function bez(a, b, t) {
    var mt = 1 - t;
    return 3 * mt * mt * t * a + 3 * mt * t * t * b + t * t * t;
  }
  function solve(c, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var lo = 0, hi = 1, t = x;
    /* Bisection, twenty rounds: accurate to about one part in a million,
       which is far finer than a frame, and it cannot run away on a curve
       dragged near-vertical the way Newton's method can. */
    for (var i = 0; i < 20; i++) {
      t = (lo + hi) / 2;
      if (bez(c[0], c[2], t) < x) lo = t; else hi = t;
    }
    return bez(c[1], c[3], t);
  }

  /* ---- wrapping the pack's painters -------------------------------------- */
  var wrapped = false;
  function wrap() {
    var pack = window.NC_FX_PACK, fx = window.NC_FX;
    if (wrapped || !pack || !fx) return false;

    var ours = {};
    Object.keys(pack.PAINT).forEach(function (k) { ours['fx:' + k] = true; });
    Object.keys(pack.TPAINT).forEach(function (k) { ours['tr:' + k] = true; });

    Object.keys(pack.PAINT).forEach(function (id) {
      var real = fx.PAINT[id];
      if (typeof real !== 'function') return;
      fx.PAINT[id] = function (g, w, h, v) {
        window.NC_FX_EDIT.current = cfgNow(id).params;
        return real(g, w, h, v);
      };
    });

    Object.keys(pack.TPAINT).forEach(function (id) {
      var real = fx.TPAINT[id];
      if (typeof real !== 'function') return;
      fx.TPAINT[id] = function (g, w, h, p, dir) {
        window.NC_FX_EDIT.current = cfgNow(id).params;
        return real(g, w, h, p, dir);
      };
    });

    wrapped = true;
    return true;
  }

  /* ---- the timing of a transition, for all of them ------------------------
     p is how much of the clip is here, 0 to 1: it grows while a clip arrives and
     falls while one leaves. editor-fx.js asks this once for each frame, so the
     curve and the delay hold for the picture and for its movement, and for every
     transition and not only for this pack's (the sliders were shown for all, and
     did nothing to the others).

     The delay eats the front of the run: a 0.2 delay means nothing happens for
     the first fifth and the whole transition is squeezed into the rest, which is
     what a delay means on a timeline. The front of a leaving transition is where
     p is still 1. */
  function shape(id, clip, p, dir) {
    var c = own(clip, id) || settings[id];
    if (!c || !c.curve) return p;
    var d = Math.min(.95, c.delay || 0), q = p, v = c.curve;
    if (d > 0) q = dir === 'out' ? 1 - Math.max(0, (1 - p - d) / (1 - d)) : Math.max(0, (p - d) / (1 - d));
    if (v[0] === v[1] && v[2] === v[3]) return q;
    q = solve(v, Math.min(1, Math.max(0, q)));
    /* Only this pack's painters were written for an overshoot. */
    var pack = window.NC_FX_PACK;
    return pack && pack.TPAINT[id] ? q : Math.min(1, Math.max(0, q));
  }

  /* ---- reading a parameter from inside a painter --------------------------
     The painters in editor-fx-pack.js call this. Anything that has not
     declared a parameter, or is running before the editor has loaded, gets
     the fallback and behaves exactly as it did before. */
  function param(id, key, fallback) {
    try {
      var c = cfgNow(id);
      var p = c && c.params;
      if (p && typeof p[key] === 'number') return p[key];
    } catch (e) {}
    return fallback;
  }

  window.NC_FX_EDIT = {
    PARAMS: PARAMS, CURVES: CURVES,
    cfg: cfg, cfgFor: cfgFor, cfgNow: cfgNow, cfgForEdit: cfgForEdit, keyFor: keyFor,
    save: save, param: param, solve: solve, wrap: wrap, shape: shape,
    current: {}
  };

  /* =========================================================================
     THE EDITOR
     ========================================================================= */
  var CSS = [
    '.ncfe-gear{position:absolute;top:5px;right:5px;width:21px;height:21px;padding:0;',
      'border:1px solid rgba(255,255,255,.18);border-radius:6px;cursor:pointer;z-index:3;',
      'background:rgba(10,8,20,.72);color:#C4B5FD;font:600 11px/1 system-ui;display:grid;',
      'place-items:center;opacity:0;transition:opacity .12s}',
    '.nctr .tile{position:relative}',
    '.nctr .tile:hover .ncfe-gear,.ncfe-gear:focus{opacity:1}',
    '.ncfe{position:absolute;inset:0;z-index:40;display:flex;flex-direction:column;',
      'background:#0B0A14;border-radius:inherit;overflow:hidden}',
    '.ncfe-hd{display:flex;align-items:center;gap:8px;padding:12px 14px;',
      'border-bottom:1px solid rgba(255,255,255,.08);flex:0 0 auto}',
    '.ncfe-hd b{font-size:13px;color:#fff}',
    '.ncfe-hd span{font-size:10px;color:#8B93AD}',
    '.ncfe-x{margin-left:auto;background:none;border:0;color:#8B93AD;cursor:pointer;',
      'font-size:17px;line-height:1;padding:3px 6px}',
    '.ncfe-bd{flex:1 1 auto;overflow-y:auto;padding:12px 14px;display:grid;gap:14px}',
    '.ncfe-prev{display:block;width:100%;max-width:300px;margin:0 auto;border-radius:9px;',
      'background:#000;aspect-ratio:16/9}',
    '.ncfe-sec{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:10px 11px}',
    '.ncfe-sec>h5{margin:0 0 9px;font:600 9px/1 system-ui;letter-spacing:.11em;',
      'text-transform:uppercase;color:#7E8AA6}',
    '.ncfe-row{display:grid;grid-template-columns:78px 1fr 40px;align-items:center;',
      'gap:8px;margin:0 0 7px}',
    '.ncfe-row:last-child{margin-bottom:0}',
    '.ncfe-row label{font-size:11px;color:#C9D1E4}',
    '.ncfe-row output{font:600 10px/1 ui-monospace,monospace;color:#A78BFA;text-align:right}',
    '.ncfe-row input[type=range]{width:100%;accent-color:#7C5CFF}',
    '.ncfe-curve{display:block;width:100%;max-width:230px;margin:2px auto 8px;',
      'border-radius:8px;background:rgba(255,255,255,.03);cursor:crosshair;touch-action:none}',
    '.ncfe-pre{display:flex;flex-wrap:wrap;gap:5px;justify-content:center}',
    '.ncfe-pre button{font:600 9px/1 system-ui;padding:4px 7px;border-radius:6px;cursor:pointer;',
      'color:#A9B2C9;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}',
    '.ncfe-pre button.on{color:#fff;background:rgba(124,92,255,.3);border-color:#7C5CFF}',
    '.ncfe-ft{flex:0 0 auto;display:flex;gap:8px;padding:11px 14px;',
      'border-top:1px solid rgba(255,255,255,.08)}',
    '.ncfe-ft button{flex:1;padding:8px;border-radius:9px;cursor:pointer;',
      'font:700 11px/1 system-ui;border:1px solid rgba(255,255,255,.12);',
      'background:rgba(255,255,255,.05);color:#C9D1E4}',
    '.ncfe-ft button.go{background:#7C5CFF;border-color:#7C5CFF;color:#fff}'
  ].join('');

  function css() {
    if (document.getElementById('ncfe-css')) return;
    var s = document.createElement('style');
    s.id = 'ncfe-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function round(v, step) {
    var d = (String(step).split('.')[1] || '').length;
    return Number(v).toFixed(d);
  }

  /* ---- the curve editor -------------------------------------------------- */
  function drawCurve(cv, c, drag) {
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, P = 16;
    var X = function (x) { return P + x * (W - P * 2); };
    /* y inverted, and the box allows a bit of overshoot above 1 and below 0
       so an Overshoot curve is not drawn clipped flat against the lid. */
    var Y = function (y) { return H - P - ((y + .4) / 1.8) * (H - P * 2); };
    g.clearRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
    for (var i = 0; i <= 4; i++) {
      var gx = X(i / 4), gy = Y(i / 4);
      g.beginPath(); g.moveTo(gx, P * .4); g.lineTo(gx, H - P * .4); g.stroke();
      g.beginPath(); g.moveTo(P * .4, gy); g.lineTo(W - P * .4, gy); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,.16)';
    g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(1), Y(1)); g.stroke();
    /* handles */
    g.strokeStyle = 'rgba(167,139,250,.5)';
    g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(c[0]), Y(c[1])); g.stroke();
    g.beginPath(); g.moveTo(X(1), Y(1)); g.lineTo(X(c[2]), Y(c[3])); g.stroke();
    /* the curve itself */
    g.strokeStyle = '#A78BFA'; g.lineWidth = 2;
    g.beginPath();
    for (var k = 0; k <= 60; k++) {
      var t = k / 60, x = bez(c[0], c[2], t), y = bez(c[1], c[3], t);
      if (k === 0) g.moveTo(X(x), Y(y)); else g.lineTo(X(x), Y(y));
    }
    g.stroke();
    [[c[0], c[1], 0], [c[2], c[3], 1]].forEach(function (p, idx) {
      g.fillStyle = drag === idx ? '#fff' : '#7C5CFF';
      g.beginPath(); g.arc(X(p[0]), Y(p[1]), 5.5, 0, 6.2832); g.fill();
    });
    g.lineWidth = 1;
  }

  function wireCurve(cv, c, onchange) {
    var drag = -1;
    var P = 16;
    function pt(e) {
      var r = cv.getBoundingClientRect();
      var x = ((e.clientX - r.left) / r.width * cv.width - P) / (cv.width - P * 2);
      var y = (cv.height - P - (e.clientY - r.top) / r.height * cv.height)
              / (cv.height - P * 2) * 1.8 - .4;
      return [x, y];
    }
    cv.addEventListener('pointerdown', function (e) {
      var p = pt(e);
      var d0 = Math.hypot(p[0] - c[0], p[1] - c[1]);
      var d1 = Math.hypot(p[0] - c[2], p[1] - c[3]);
      drag = d0 < d1 ? 0 : 1;
      cv.setPointerCapture(e.pointerId);
      move(e);
    });
    function move(e) {
      if (drag < 0) return;
      var p = pt(e);
      /* x is time and must stay inside the run; y is progress and may
         overshoot, which is the whole point of an overshoot curve. */
      var x = Math.max(0, Math.min(1, p[0])), y = Math.max(-.4, Math.min(1.4, p[1]));
      if (drag === 0) { c[0] = x; c[1] = y; } else { c[2] = x; c[3] = y; }
      drawCurve(cv, c, drag);
      onchange();
    }
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', function () { drag = -1; drawCurve(cv, c, -1); });
    cv.addEventListener('pointercancel', function () { drag = -1; drawCurve(cv, c, -1); });
  }

  /* ---- the panel --------------------------------------------------------- */
  var open = null;

  function close() {
    if (open && open.parentNode) open.parentNode.removeChild(open);
    open = null;
  }

  /* `on`: a timed bar on the timeline (editor-fx-bars.js), when it is that one
     being edited and not the clip. */
  function editor(id, kind, on) {
    css(); close();
    var host = document.querySelector('.nctr');
    if (!host) return;
    var ui = window.NC_TRANS_UI;
    var meta = (kind === 'tr' ? ui.list[id] : ui.effects[id]) || [id, '', 0, ''];
    var label = meta[0], blurb = kind === 'tr' ? meta[3] : meta[1];
    /* The clip that was selected when this opened, for as long as it is open.
       Every handler below changes this copy and commits it to that clip. */
    var mine = on && on.get(), clipId = on ? null : selectedClipId(), c = cfgForEdit(id, clipId);
    var step = true;                     /* one step of Undo for each slider that is taken hold of */
    if (on) {
      if (!mine) return;
      var from = mine.cfg || c;
      c = { duration: from.duration, delay: from.delay, curve: from.curve.slice(), params: Object.assign({}, from.params), strength: mine.v };
    }
    function put(what) {
      if (!on) return commit(id, clipId, c, what);
      on.set(c.strength, what === 'strength' ? null : { duration: c.duration, delay: c.delay, curve: c.curve.slice(), params: Object.assign({}, c.params) }, step);
      step = false;
    }

    var box = document.createElement('div');
    box.className = 'ncfe';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Edit ' + label);

    var ps = PARAMS[id] || [];
    var paramRows = ps.map(function (p) {
      var v = (typeof c.params[p.k] === 'number') ? c.params[p.k] : p.def;
      return '<div class="ncfe-row"><label for="ncfe-' + p.k + '">' + p.label + '</label>' +
        '<input id="ncfe-' + p.k + '" type="range" data-p="' + p.k + '" min="' + p.min +
        '" max="' + p.max + '" step="' + p.step + '" value="' + v + '">' +
        '<output>' + round(v, p.step) + '</output></div>';
    }).join('');

    box.innerHTML =
      '<div class="ncfe-hd"><div><b>' + label + '</b><br><span>' + (blurb || '') + '</span></div>' +
        '<button class="ncfe-x" title="Back to the library">&times;</button></div>' +
      '<div class="ncfe-bd">' +
        '<canvas class="ncfe-prev" width="300" height="169"></canvas>' +
        (ps.length ? '<div class="ncfe-sec"><h5>Parameters</h5>' + paramRows + '</div>' : '') +
        (kind === 'tr'
          ? '<div class="ncfe-sec"><h5>Timing</h5>' +
            '<canvas class="ncfe-curve" width="230" height="150"></canvas>' +
            '<div class="ncfe-pre">' +
              Object.keys(CURVES).map(function (n) {
                return '<button data-c="' + n + '">' + n + '</button>';
              }).join('') + '</div>' +
            '<div class="ncfe-row" style="margin-top:10px"><label>Duration</label>' +
              '<input type="range" data-t="duration" min="0.15" max="3" step="0.05" value="' +
              c.duration + '"><output>' + c.duration.toFixed(2) + 's</output></div>' +
            '<div class="ncfe-row"><label>Delay</label>' +
              '<input type="range" data-t="delay" min="0" max="0.6" step="0.02" value="' +
              c.delay + '"><output>' + c.delay.toFixed(2) + '</output></div>' +
            '</div>'
          : '<div class="ncfe-sec"><h5>Strength</h5>' +
            '<div class="ncfe-row"><label>Amount</label>' +
              '<input type="range" data-t="strength" min="0.05" max="1" step="0.05" value="' +
              (c.strength || 0.7) + '"><output>' +
              Math.round((c.strength || 0.7) * 100) + '%</output></div></div>') +
        /* THE REVERSE OF IT. Asked for: "make it possible to have the reverse
           of every effect and transition". The switch is here for all of
           them; what it does is in editor-fx.js under THE REVERSE. */
        '<div class="ncfe-sec"><h5>Direction</h5>' +
          '<label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px">' +
            '<input type="checkbox" data-rev style="width:16px;height:16px;accent-color:#7C5CFF"> Play it in reverse</label>' +
          '<div class="ncfe-revnote" style="margin-top:5px;font-size:11px;opacity:.75"></div></div>' +
      '</div>' +
      '<div class="ncfe-ft"><button class="back">Back</button>' +
        '<button class="go">' + (on ? 'Done' : 'Apply to selected clip') + '</button></div>';

    host.appendChild(box);
    open = box;

    /* live preview */
    var prev = box.querySelector('.ncfe-prev');
    var pg = prev.getContext('2d');
    var A = document.createElement('canvas'), B = document.createElement('canvas');
    A.width = B.width = 300; A.height = B.height = 169;
    (function cards() {
      [[A, '#1b2a6b', '#c23f7a', 'A'], [B, '#0d5c4a', '#f0c040', 'B']].forEach(function (s) {
        var g = s[0].getContext('2d');
        var gr = g.createLinearGradient(0, 0, 300, 169);
        gr.addColorStop(0, s[1]); gr.addColorStop(1, s[2]);
        g.fillStyle = gr; g.fillRect(0, 0, 300, 169);
        g.fillStyle = 'rgba(255,255,255,.92)';
        g.font = '700 54px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(s[3], 150, 84);
        g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 3;
        for (var i = 1; i < 5; i++) {
          g.beginPath(); g.moveTo(i * 60, 0); g.lineTo(i * 60 - 22, 169); g.stroke();
        }
      });
    }());

    /* reverse switch */
    var revBox = box.querySelector('input[data-rev]'), revNote = box.querySelector('.ncfe-revnote');
    var revKind = kind === 'tr' ? 't' : 'e';
    function selClipNow() {
      try { var st = window.__ncStore.getState(); return st.clips.filter(function (x) { return x.id === st.selectedClipId; })[0] || null; } catch (e) { return null; }
    }
    function revOn() { return !!(revBox && revBox.checked); }
    function revText() {
      if (!revNote) return;
      revNote.textContent = selClipNow() ? 'For the clip you have selected.' : 'No clip selected: this sets it for every clip that has not chosen its own.';
    }
    if (revBox) {
      try { revBox.checked = !!(window.NC_FX && window.NC_FX.flipped && window.NC_FX.flipped(revKind, id, selClipNow())); } catch (e) {}
      revText();
      revBox.onchange = function () { try { window.NC_FX.setFlip(revKind, id, revBox.checked); } catch (e) {} revText(); };
    }

    var raf = 0, t0 = performance.now();
    function frame(now) {
      if (open !== box) { raf = 0; return; }
      var fx = window.NC_FX, was = window.__ncPaintClip, asIs = { ncFx: {} };
      /* What is being set here, not what is saved: the painters ask whose
         settings to use, and without an answer they took the defaults, so no
         slider but Amount changed this picture. */
      asIs.ncFx[id] = c; window.__ncPaintClip = asIs;
      pg.setTransform(1, 0, 0, 1, 0, 0);
      pg.clearRect(0, 0, 300, 169);
      if (kind === 'tr') {
        var cyc = 2400, el = (now - t0) % cyc, p = Math.min(1, Math.max(0, (el - 250) / 1700));
        pg.drawImage(B, 0, 0);
        var tmp = document.createElement('canvas'); tmp.width = 300; tmp.height = 169;
        var tg = tmp.getContext('2d');
        tg.drawImage(A, 0, 0);
        try { if (fx && fx.TPAINT[id]) { if (fx.paintTransition) fx.paintTransition(tg, 300, 169, id, shape(id, asIs, 1 - p, 'out'), 'out', revOn()); else fx.TPAINT[id](tg, 300, 169, p, 'out'); } } catch (e) {}
        pg.drawImage(tmp, 0, 0);
      } else {
        pg.drawImage(A, 0, 0);
        var sv = (c.strength || 0.7);
        /* With a clock, so a moving effect moves here — and backwards when
           reversed. Cleared straight after: this is a tile, not a frame. */
        var et = (revOn() ? -1 : 1) * (now - t0) / 1000 + (revOn() ? 1000 : 0);
        window.__ncFxT = et;
        try { if (fx && fx.PAINT[id]) fx.PAINT[id](pg, 300, 169, sv, et); } catch (e) {}
        window.__ncFxT = undefined;
      }
      window.__ncPaintClip = was;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    /* curve */
    var cv = box.querySelector('.ncfe-curve');
    if (cv) {
      drawCurve(cv, c.curve, -1);
      wireCurve(cv, c.curve, function () {
        put('curve');
        box.querySelectorAll('.ncfe-pre button').forEach(function (b) { b.className = ''; });
      });
      box.querySelectorAll('.ncfe-pre button').forEach(function (b) {
        var name = b.getAttribute('data-c');
        if (CURVES[name].join() === c.curve.join()) b.className = 'on';
        b.onclick = function () {
          /* Written into the same array: the handles hold on to it, and a new one
             left them dragging a curve nobody drew. It also used to be given to
             every clip, by way of the defaults. */
          for (var n = 0; n < 4; n++) c.curve[n] = CURVES[name][n];
          drawCurve(cv, c.curve, -1);
          box.querySelectorAll('.ncfe-pre button').forEach(function (x) { x.className = ''; });
          b.className = 'on';
          put('curve');
        };
      });
    }

    box.querySelectorAll('input[type=range]').forEach(function (r) {
      r.oninput = function () {
        var out = r.parentNode.querySelector('output');
        var v = parseFloat(r.value);
        var pk = r.getAttribute('data-p'), tk = r.getAttribute('data-t');
        if (pk) {
          c.params[pk] = v;
          var spec = ps.filter(function (x) { return x.k === pk; })[0];
          out.textContent = round(v, spec ? spec.step : 0.01);
        } else if (tk === 'duration') { c.duration = v; out.textContent = v.toFixed(2) + 's'; }
        else if (tk === 'delay')      { c.delay = v;    out.textContent = v.toFixed(2); }
        else if (tk === 'strength')   { c.strength = v; out.textContent = Math.round(v * 100) + '%'; }
        put(tk || 'param');
      };
      r.onchange = function () { step = true; };
    });

    function shut() { if (raf) cancelAnimationFrame(raf); close(); }
    box.querySelector('.ncfe-x').onclick = shut;
    box.querySelector('.back').onclick = shut;
    box.querySelector('.go').onclick = function () {
      if (on) return shut();
      var ok = window.NC_FX_EDIT.applyNow(id, kind, c);
      if (ok) shut();
    };
  }

  /* Applying uses the panel's own store wiring where it can, so history and
     undo behave exactly as they do from a tile click. */
  function applyNow(id, kind, shaped) {
    var st;
    try { st = window.__ncStore && window.__ncStore.getState(); } catch (e) {}
    if (!st) return false;
    var clip = null;
    try {
      clip = st.clips.filter(function (c) { return c.id === st.selectedClipId; })[0] || null;
    } catch (e) {}
    if (!clip) { alert('Pick a clip on the timeline first.'); return false; }
    try { if (typeof st.pushHistory === 'function') st.pushHistory(); } catch (e) {}
    var c = shaped || cfgForEdit(id);
    if (shaped) commit(id, clip.id, c, 'param');
    try {
      if (kind === 'tr') {
        if (!ends(clip, id).length) st.setClipTransition(clip.id, 'out', { type: id, duration: c.duration });
      } else {
        var one = {}; one[id] = (c.strength || 0.7);
        st.updateClipEffects(clip.id, one);
      }
      return true;
    } catch (e) { alert('That clip would not take it.'); return false; }
  }

  /* ---- a gear on every tile ---------------------------------------------- */
  function gears() {
    var panel = document.querySelector('.nctr');
    if (!panel) return;
    css();
    var ui = window.NC_TRANS_UI, pack = window.NC_FX_PACK;
    if (!ui || !pack) return;
    panel.querySelectorAll('.tile').forEach(function (tile) {
      if (tile.querySelector('.ncfe-gear')) return;
      /* data-fx / data-trans, which editor-trans.js puts on every tile. The
         first version matched the heading text against the catalogue and
         found nothing, because the NEW badge is appended INSIDE the <b> —
         so the heading reads "StarburstNEW" and no catalogue label equals
         it. The attribute was there the whole time. */
      var id = tile.getAttribute('data-fx') || tile.getAttribute('data-trans');
      if (!id) return;
      /* Every transition has its timing, and an effect is offered an editor when
         it is one of the pack's or came with sliders of its own (the GPU ones).
         editor-fx.js's own effects have nothing but a strength. */
      var isFx = !!tile.getAttribute('data-fx');
      if (isFx && !pack.PAINT[id] && !(PARAMS[id] || []).length) return;
      var cat = isFx ? ui.effects : ui.list, name = (cat && cat[id] && cat[id][0]) || id;
      var gear = document.createElement('button');
      gear.type = 'button';
      gear.className = 'ncfe-gear';
      gear.textContent = '⚙';
      gear.title = 'Edit ' + name;
      gear.setAttribute('aria-label', gear.title);
      gear.onclick = function (e) {
        e.stopPropagation(); e.preventDefault();
        editor(id, isFx ? 'fx' : 'tr');
      };
      tile.appendChild(gear);
    });
  }

  /* =========================================================================
     DRAG IT ON, AND SEE IT AS A BUTTON — THE CAPCUT SHAPE
     =========================================================================
     Asked for: drag an effect onto the clip, and have it show as a button
     rather than a percentage buried in a properties panel.

     WHAT THE BUNDLE WOULD AND WOULD NOT GIVE ME, measured before building
     rather than assumed. A timeline clip carries NO handle back to its id:
     no data attribute holds it, no element has the clip's name as its own
     text, and the production React build exposes no fiber to read props
     from. Dropping onto one specific clip is therefore not something a
     sidecar can do honestly — it would have to guess which clip was under
     the cursor from pixel arithmetic over a scale and scroll offset the
     bundle also does not expose, and guess wrong at the edges.

     What IS reliable is the store: selectedClipId, selectClip and
     updateClipEffects all exist and work. So the drop applies to the
     SELECTED clip, and the bar says so in as many words rather than leaving
     somebody to discover it by dropping on the wrong one. Clicking a clip to
     select it is one motion the editor already supports; the drag is the
     second. It is the CapCut gesture with one honest caveat printed on it.

     The bar is this file's own element, docked above the timeline, because
     every attempt to anchor to the bundle's layout found nothing stable to
     anchor to. */
  var BARCSS = [
    '.ncfx-bar{position:fixed;left:50%;transform:translateX(-50%);z-index:30;',
      'display:flex;align-items:center;gap:7px;max-width:min(880px,94vw);',
      'padding:6px 9px;border-radius:12px;background:rgba(11,10,20,.93);',
      'border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(8px);',
      'font:600 10px/1 system-ui;overflow-x:auto;scrollbar-width:none}',
    '.ncfx-bar::-webkit-scrollbar{display:none}',
    '.ncfx-bar.drop{border-color:#7C5CFF;background:rgba(124,92,255,.2)}',
    '.ncfx-bar>i{font-style:normal;color:#7E8AA6;white-space:nowrap;flex:0 0 auto}',
    '.ncfx-chip{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto;',
      'padding:5px 6px 5px 9px;border-radius:999px;cursor:pointer;white-space:nowrap;',
      'color:#E6E9F2;background:rgba(124,92,255,.22);border:1px solid rgba(124,92,255,.5)}',
    '.ncfx-chip:hover{background:rgba(124,92,255,.36)}',
    '.ncfx-chip b{font-weight:700}',
    '.ncfx-chip u{text-decoration:none;color:#A78BFA;font-size:9px;opacity:.85}',
    '.ncfx-chip span{display:grid;place-items:center;width:15px;height:15px;border-radius:50%;',
      'background:rgba(0,0,0,.4);color:#C9D1E4;font-size:11px;line-height:1}',
    '.ncfx-chip span:hover{background:#ff4d6a;color:#fff}',
    '.nctr .tile[draggable]{cursor:grab}',
    '.nctr .tile.dragging{opacity:.5}'
  ].join('');

  function barcss() {
    if (document.getElementById('ncfx-barcss')) return;
    var s = document.createElement('style');
    s.id = 'ncfx-barcss'; s.textContent = BARCSS;
    document.head.appendChild(s);
  }

  var bar = null;

  function selClip() {
    try {
      var st = window.__ncStore.getState();
      return st.clips.filter(function (c) { return c.id === st.selectedClipId; })[0] || null;
    } catch (e) { return null; }
  }

  /* The effects actually on the selected clip: every non-zero key of its
     effects object, named from whichever catalogue knows it. The bundle's own
     36 are included — somebody wanting to see what is on a clip does not care
     which file implements it. */
  function activeOn(clip) {
    if (!clip || !clip.effects) return [];
    var ui = window.NC_TRANS_UI, out = [];
    for (var k in clip.effects) {
      if (!Object.prototype.hasOwnProperty.call(clip.effects, k)) continue;
      var v = clip.effects[k];
      if (!(typeof v === 'number' && v > 0.001)) continue;
      var label = k;
      try { if (ui && ui.effects[k]) label = ui.effects[k][0]; } catch (e) {}
      if (label === k) label = k.replace(/([A-Z])/g, ' $1').replace(/^./, function (c) { return c.toUpperCase(); });
      out.push({ id: k, label: label, v: v, mine: !!((window.NC_FX_PACK && window.NC_FX_PACK.PAINT[k]) || (PARAMS[k] || []).length) });
    }
    return out;
  }

  function setEffect(id, v) {
    var clip = selClip();
    if (!clip) return false;
    try {
      var st = window.__ncStore.getState();
      if (typeof st.pushHistory === 'function') st.pushHistory();
      var one = {}; one[id] = v;
      st.updateClipEffects(clip.id, one);
      return true;
    } catch (e) { return false; }
  }

  function place() {
    if (!bar) return;
    /* Above the pill row if it is there, otherwise above the bottom edge.
       Measured rather than hard-coded, the same way editor-layout.js places
       the pills, because the timeline's height changes with the layout. */
    var y = 118;
    try {
      var pill = document.querySelector('.nctr-btn');
      if (pill) {
        var r = pill.getBoundingClientRect();
        if (r.height) y = Math.max(54, window.innerHeight - r.top + 8);
      }
    } catch (e) {}
    bar.style.bottom = y + 'px';
  }

  function paintBar() {
    var clip = selClip();
    var list = activeOn(clip);
    if (!bar) {
      barcss();
      bar = document.createElement('div');
      bar.className = 'ncfx-bar';
      document.body.appendChild(bar);
      ['dragenter', 'dragover'].forEach(function (ev) {
        bar.addEventListener(ev, function (e) {
          e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
          bar.classList.add('drop');
        });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        bar.addEventListener(ev, function () { bar.classList.remove('drop'); });
      });
      bar.addEventListener('drop', onDrop);
    }
    place();
    /* A finger cannot drag a tile out of a window that covers the timeline, so on a touch screen the bar
       only shows when it has something in it. Measured at 360px: "Drag an effect here" floated at
       y = 503 over the track buttons whenever a clip was chosen. */
    var touch = (function () { try { return window.matchMedia('(hover: none), (pointer: coarse)').matches; } catch (e) { return false; } }());
    if (!clip || (touch && !list.length)) { bar.style.display = 'none'; return; }
    bar.style.display = '';
    bar.textContent = '';
    var hint = document.createElement('i');
    hint.textContent = list.length ? 'On this clip:' : 'Drag an effect here →';
    bar.appendChild(hint);

    list.forEach(function (fx) {
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ncfx-chip';
      chip.title = fx.mine ? 'Click to edit · × to remove' : 'Click to adjust · × to remove';
      var b = document.createElement('b'); b.textContent = fx.label;
      /* NO PERCENTAGE. A chip is the thing itself, the way CapCut shows it —
         "Starburst", not "Starburst 70%". The strength still exists and is
         still editable; it belongs in the editor behind the chip, not
         printed on the face of a button whose job is to say what is on the
         clip. A number there turns a label into a readout. */
      var u = document.createElement('u'); u.textContent = '';
      u.style.display = 'none';
      var x = document.createElement('span'); x.textContent = '×'; x.title = 'Remove';
      chip.appendChild(b); chip.appendChild(u); chip.appendChild(x);
      x.onclick = function (e) {
        e.stopPropagation();
        if (setEffect(fx.id, 0)) paintBar();
      };
      chip.onclick = function () {
        /* Only ours has an editor. The bundle's own effects have no
           parameters here, so clicking one opens the library at it rather
           than an editor that would be empty. */
        if (fx.mine && window.NC_FX_EDIT.editor) {
          if (!document.querySelector('.nctr')) window.NC_TRANS_UI.open();
          setTimeout(function () { window.NC_FX_EDIT.editor(fx.id, 'fx'); }, 90);
        } else if (window.NC_FX_PACK) {
          window.NC_FX_PACK.openEffects();
        }
      };
      bar.appendChild(chip);
    });
  }

  function onDrop(e) {
    e.preventDefault();
    var id = '', kind = 'fx';
    try {
      id = e.dataTransfer.getData('text/nc-fx') || '';
      kind = e.dataTransfer.getData('text/nc-kind') || 'fx';
    } catch (err) {}
    if (!id) return;
    var clip = selClip();
    if (!clip) return;
    if (kind === 'tr') {
      try {
        var st = window.__ncStore.getState();
        if (typeof st.pushHistory === 'function') st.pushHistory();
        st.setClipTransition(clip.id, 'out', { type: id, duration: cfg(id).duration });
      } catch (err) {}
    } else {
      setEffect(id, cfg(id).strength || 0.7);
    }
    paintBar();
  }

  /* Make the library's tiles draggable. Same identification as the gears:
     by the heading text against the catalogue, because a tile carries no id. */
  function draggables() {
    var panel = document.querySelector('.nctr');
    if (!panel) return;
    var ui = window.NC_TRANS_UI;
    if (!ui) return;
    panel.querySelectorAll('.tile').forEach(function (tile) {
      if (tile.getAttribute('draggable') === 'true') return;
      var id = tile.getAttribute('data-fx') || tile.getAttribute('data-trans');
      if (!id) return;
      tile.setAttribute('draggable', 'true');
      tile.addEventListener('dragstart', function (e) {
        try {
          e.dataTransfer.setData('text/nc-fx', id);
          e.dataTransfer.setData('text/nc-kind',
            tile.getAttribute('data-fx') ? 'fx' : 'tr');
          e.dataTransfer.effectAllowed = 'copy';
        } catch (err) {}
        tile.classList.add('dragging');
        paintBar();
      });
      tile.addEventListener('dragend', function () { tile.classList.remove('dragging'); });
    });
  }

  window.NC_FX_EDIT.editor = editor;
  window.NC_FX_EDIT.applyNow = applyNow;
  window.NC_FX_EDIT.gears = gears;
  window.NC_FX_EDIT.bar = paintBar;

  try {
    var mo = new MutationObserver(function () { gears(); draggables(); });
    var start = function () { mo.observe(document.body, { childList: true, subtree: true }); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  } catch (e) {}

  /* The bar follows the selection. Subscribing to the store is exact and
     costs nothing; the interval is only a floor in case the store is replaced
     during a project load. */
  function watch() {
    try {
      var st = window.__ncStore;
      if (!st) return false;
      var last = '';
      st.subscribe(function () {
        var s = st.getState();
        var sig = String(s.selectedClipId) + '|' +
          JSON.stringify((s.clips.filter(function (c) { return c.id === s.selectedClipId; })[0] || {}).effects || {});
        if (sig === last) return;
        last = sig;
        paintBar();
      });
      paintBar();
      window.addEventListener('resize', place);
      return true;
    } catch (e) { return false; }
  }
  if (!watch()) {
    var wt = 0;
    var wi = setInterval(function () { if (watch() || ++wt > 80) clearInterval(wi); }, 150);
  }

  if (!wrap()) {
    var tries = 0;
    var t = setInterval(function () { if (wrap() || ++tries > 80) clearInterval(t); }, 100);
  }
})();
