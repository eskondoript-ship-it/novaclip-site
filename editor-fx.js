/* NOVACLIP — SEEING THE EFFECTS AND TRANSITIONS BEFORE YOU USE THEM
 * =================================================================
 * Asked for: "make it possible to see the preview of the effects and
 * transitions on the editor". Two panels, 36 effects and 26 transitions, and
 * neither of them showed you anything — a name, a little line icon, and a
 * slider or an In/Out pair. You picked "Kaleidoscope" over "Prism" by reading
 * two words.
 *
 * So every tile gets a live thumbnail. But measuring what those tiles would
 * actually be previewing turned up two things that had to be fixed first,
 * because a preview of something that does nothing is a worse lie than no
 * preview at all.
 *
 * ------------------------------------------------------------------------
 * ONE: ALL TWENTY-SIX TRANSITIONS WERE THE SAME FADE
 * ------------------------------------------------------------------------
 * The renderer holds the whole of it:
 *
 *     let m = 1;
 *     if (t.transitionIn  && u < t.transitionIn.duration)  m = u / t.transitionIn.duration;
 *     if (t.transitionOut && u > t.duration - t.transitionOut.duration) m = ...;
 *     e.globalAlpha *= m;
 *
 * `type` is never read. Not once, anywhere in the draw path — the only places
 * it appears at all are two tooltips on the timeline ribbon. Slide did not
 * slide, Zoom did not zoom, 3D Cube did not rotate. Checked rather than
 * assumed: the same clip at the same playhead with `fade`, `slide` and `cube`
 * rendered three byte-identical PNGs.
 *
 * ------------------------------------------------------------------------
 * TWO: FIVE OF THE THIRTY-SIX EFFECTS HAD NO RENDERING AT ALL
 * ------------------------------------------------------------------------
 * Everything an effect does in this editor happens in one function that turns
 * the effects object into a CSS filter string for the canvas. Five keys are
 * absent from it: filmGrain, emboss, chromaticAberration, shake and zoomPunch.
 * Their sliders moved, their percentages counted up, and nothing happened.
 *
 * ------------------------------------------------------------------------
 * HOW THIS IS PUT TOGETHER
 * ------------------------------------------------------------------------
 * ONE DEFINITION, TWO CONSUMERS. The tables below are the only description of
 * what a transition or an effect does. The renderer reads them through the
 * draw hook; the thumbnails read them by drawing onto their own canvas with
 * the same function. A preview cannot drift from the thing it is previewing,
 * because there is nothing for it to drift from — they are not two
 * implementations that have to be kept in step, they are one.
 *
 * THE PREVIEWS ARE CANVASES, NOT CSS. The first attempt drove the thumbnails
 * with clip-path and CSS transforms, which is cheaper and was wrong: half
 * these transitions clip to shapes CSS cannot express in one path — shutter's
 * bands and checker's squares are disjoint regions, and clip-path polygons
 * cannot have holes. A canvas takes the identical ctx calls the real renderer
 * takes, so the tile is running the transition rather than imitating it.
 *
 * WHAT THEY PREVIEW ON. Your own footage when there is any — the first image
 * or video in the project, so the effect is shown on the thing you are
 * actually cutting. A built-in test card when there is not, chosen to have
 * flat colour, a hard edge, fine detail and a face-ish shape in it, because an
 * effect demonstrated on a plain gradient shows you almost nothing: blur,
 * sharpen, posterize and edge-detect all need detail to read against.
 *
 * MOTION ON HOVER, A POSE AT REST. Twenty-six thumbnails all animating at once
 * is a panel nobody can look at. At rest each transition holds a pose halfway
 * through itself, which is the frame that distinguishes it from the others;
 * hovering it, or tapping it on a phone, plays the whole thing on a loop. The
 * effects are the same idea: the thumbnail shows your current slider value, and
 * hovering shows the effect at full strength so you can tell what it is before
 * committing to it.
 *
 * IT CHAINS, IT DOES NOT REPLACE. grade.js already owns window.__ncGrade for
 * colour grading. This keeps a reference to whatever was there and calls it
 * first, so the two compose instead of one quietly deleting the other. Load
 * order in editor.html puts this after grade.js for that reason.
 */
(function () {
  'use strict';
  if (window.NC_FX) return;

  var W = 320, H = 180;             /* the test card, and the preview aspect */

  /* ==========================================================================
     THE EFFECTS TABLE
     ==========================================================================
     The first thirty-one are transcribed from the renderer's own filter
     builder, value for value. They are not "close to" what the editor does,
     they are what it does — the constants are copied across so a thumbnail
     showing blur at 40% is showing blur(8px), which is exactly what the canvas
     will get.

     The last three are new. filmGrain, emboss and chromaticAberration were in
     the panel, in the effects object and in the AI presets, and were in no
     branch of the filter builder, so all three were sliders wired to nothing.
     They are written in the same idiom as the rest and in the same honest
     spirit: a CSS filter chain cannot do a real emboss convolution or a true
     three-channel split, so these are the nearest thing the medium has rather
     than a promise the renderer cannot keep.
     ========================================================================== */
  var FX = {
    /* The bundle multiplies these two by __ncK (see Wd in editor.html), and
       these strings have to come out character for character the same as
       its own or the lookup that removes them finds nothing. */
    blur:        function (v) { return 'blur(' + (v * 20 * (window.__ncK || 1)) + 'px)'; },
    sharpen:     function (v) { return 'contrast(' + (1 + v) + ')'; },
    vintage:     function (v) { return 'sepia(' + v + ')'; },
    pixelate:    function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    glow:        function (v) { return 'brightness(' + (1 + v * .5) + ')'; },
    bloom:       function (v) { return 'brightness(' + (1 + v * .3) + ') saturate(' + (1 + v * .4) + ')'; },
    vignette:    function (v) { return 'contrast(' + (1 - v * .2) + ')'; },
    noise:       function (v) { return 'contrast(' + (1 + v * .1) + ')'; },
    rgbSplit:    function (v) { return 'saturate(' + (1 + v * .3) + ')'; },
    glitch:      function (v) { return 'hue-rotate(' + (v * 90) + 'deg)'; },
    glitchRGB:   function (v) { return 'saturate(' + (1 + v * .5) + ') hue-rotate(' + (v * 45) + 'deg)'; },
    scanlines:   function (v) { return 'contrast(' + (1 + v * .15) + ')'; },
    dreamy:      function (v) { return 'brightness(' + (1 + v * .2) + ') blur(' + (v * 3 * (window.__ncK || 1)) + 'px)'; },
    prism:       function (v) { return 'hue-rotate(' + (v * 180) + 'deg) saturate(' + (1 + v * .3) + ')'; },
    neon:        function (v) { return 'saturate(' + (1 + v * .6) + ') brightness(' + (1 + v * .2) + ')'; },
    toon:        function (v) { return 'contrast(' + (1 + v * .4) + ') saturate(' + (1 + v * .3) + ')'; },
    invert:      function (v) { return 'invert(' + v + ')'; },
    grayscale:   function (v) { return 'grayscale(' + v + ')'; },
    sepia:       function (v) { return 'sepia(' + v + ')'; },
    nightVision: function (v) { return 'brightness(' + (1 + v * .4) + ') saturate(' + (1 + v * .5) + ') hue-rotate(' + (v * 80) + 'deg)'; },
    thermal:     function (v) { return 'hue-rotate(' + (v * 180) + 'deg) saturate(' + (1 + v * .5) + ')'; },
    hologram:    function (v) { return 'hue-rotate(' + (v * 120) + 'deg) brightness(' + (1 + v * .2) + ')'; },
    posterize:   function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    edgeDetect:  function (v) { return 'contrast(' + (1 + v * .5) + ')'; },
    halftone:    function (v) { return 'contrast(' + (1 + v * .2) + ')'; },
    mirror:      function (v) { return 'saturate(' + (1 + v * .1) + ')'; },
    kaleidoscope:function (v) { return 'hue-rotate(' + (v * 60) + 'deg)'; },
    crosshatch:  function (v) { return 'contrast(' + (1 + v * .2) + ')'; },
    dots:        function (v) { return 'contrast(' + (1 + v * .15) + ')'; },
    ascii:       function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    wave:        function (v) { return 'saturate(' + (1 + v * .1) + ')'; },

    /* THE THREE THAT WERE WIRED TO NOTHING. */
    filmGrain:   function (v) { return 'contrast(' + (1 + v * .18) + ') saturate(' + (1 - v * .25) + ') sepia(' + (v * .12) + ')'; },
    emboss:      function (v) { return 'grayscale(' + (v * .85) + ') contrast(' + (1 + v * .7) + ') brightness(' + (1 + v * .1) + ')'; },
    chromaticAberration: function (v) { return 'saturate(' + (1 + v * .8) + ') hue-rotate(' + (v * 12) + 'deg) contrast(' + (1 + v * .1) + ')'; }
  };

  /* shake and zoomPunch are movement, not colour, so they cannot live in a
     filter string at all — which is presumably why they were left out of one.
     They belong in the per-frame hook with the transitions, and they are the
     only two effects that need the playhead to mean anything. */
  var MOTION = {
    shake: function (v, t) {
      return { tx: Math.sin(t * 47) * v * .035 + Math.sin(t * 31) * v * .02,
               ty: Math.cos(t * 43) * v * .03 };
    },
    zoomPunch: function (v, t) {
      /* One punch per beat-ish, decaying inside each cycle, so it reads as a
         hit rather than a wobble. */
      var f = t % .6 / .6;
      var k = Math.pow(1 - f, 3);
      return { sx: 1 + v * .25 * k, sy: 1 + v * .25 * k };
    }
  };

  /* Names as the panel prints them, to the keys the store uses. The panel is
     built from a list this file cannot reach, so the tiles are matched by the
     one thing on screen — their label. */
  var FX_NAMES = {
    'Blur': 'blur', 'Glow': 'glow', 'Vignette': 'vignette', 'Noise': 'noise',
    'RGB Split': 'rgbSplit', 'Sharpen': 'sharpen', 'Pixelate': 'pixelate',
    'Vintage': 'vintage', 'Film Grain': 'filmGrain', 'Emboss': 'emboss',
    'Chromatic Aberration': 'chromaticAberration', 'Glitch': 'glitch',
    'Mirror': 'mirror', 'Kaleidoscope': 'kaleidoscope', 'Posterize': 'posterize',
    'Edge Detect': 'edgeDetect', 'Halftone': 'halftone', 'ASCII': 'ascii',
    'Night Vision': 'nightVision', 'Thermal': 'thermal', 'Hologram': 'hologram',
    'Dreamy': 'dreamy', 'Prism': 'prism', 'Wave': 'wave', 'Shake': 'shake',
    'Zoom Punch': 'zoomPunch', 'Glitch RGB': 'glitchRGB', 'Scanlines': 'scanlines',
    'Bloom': 'bloom', 'Toon': 'toon', 'Crosshatch': 'crosshatch', 'Dots': 'dots',
    'Neon': 'neon', 'Invert': 'invert', 'Grayscale': 'grayscale', 'Sepia': 'sepia'
  };

  /* A painter key has no filter of its own — its whole look is drawn. Asking
     for one would put the bundle's old duplicate back on top of the thing
     that replaced it. */
  function filterFor(key, v) {
    if (!(v > 0)) return '';
    if (PAINT[key]) return '';
    var f = FX[key];
    return f ? f(v) : '';
  }

  /* ==========================================================================
     THE TRANSITIONS
     ==========================================================================
     step(p, dir) describes the frame, where p is 0 at the start of the move
     and 1 when the clip has fully arrived. Nothing here touches a canvas or a
     stylesheet — it returns numbers, and the two adapters below turn those
     into the ctx calls the renderer needs and the ctx calls a 110-pixel
     thumbnail needs, which are the same calls.

       a        opacity, 0-1
       tx, ty   translation, in fractions of the frame
       sx, sy   scale
       rot      degrees
       skx      horizontal skew, in radians
       blur     pixels
       bright, sat   filter multipliers
       hue      degrees
       clip     {kind, p} — a shape the frame is revealed through

     `dir` is 'in' or 'out'. An out transition is not an in transition played
     backwards: something that slid in from the left should leave to the right,
     or the cut looks like it changed its mind. Anything directional flips.
     ========================================================================== */
  function ease(p) { return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function back(p) { var c = 1.70158 + 1; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }

  var TRANS = {
    fade:      function (p) { return { a: p }; },
    dissolve:  function (p) { return { a: p, blur: (1 - p) * 4 }; },
    slide:     function (p, d) { return { a: 1, tx: (1 - ease(p)) * (d === 'out' ? 1.2 : -1.2) }; },
    push:      function (p, d) { return { a: 1, tx: (1 - ease(p)) * (d === 'out' ? -1.2 : 1.2) }; },
    zoom:      function (p) { var e = ease(p); return { a: p, sx: .2 + e * .8, sy: .2 + e * .8 }; },
    blur:      function (p) { return { a: Math.min(1, p * 2), blur: (1 - p) * 22 }; },
    spin:      function (p, d) { var e = ease(p);
                 return { a: p, rot: (1 - e) * (d === 'out' ? -200 : 200), sx: .2 + e * .8, sy: .2 + e * .8 }; },
    glitch:    function (p) { var s = Math.sin(p * 61) * (1 - p);
                 return { a: p > .08 ? 1 : p * 12, tx: s * .16, hue: (1 - p) * 140, sat: 1 + (1 - p) * 1.4 }; },
    flash:     function (p) { return { a: Math.min(1, p * 2.2), bright: 1 + Math.pow(1 - p, 2) * 5 }; },
    wipe:      function (p, d) { return { a: 1, clip: { kind: 'wipe', p: p, dir: d } }; },
    pageCurl:  function (p, d) { var e = ease(p);
                 return { a: p, skx: (1 - e) * (d === 'out' ? -.7 : .7), tx: (1 - e) * (d === 'out' ? .5 : -.5), sx: .55 + e * .45 }; },
    cube:      function (p, d) { var e = ease(p);
                 /* A face of a cube turning towards you: it is narrow and
                    off to one side, and widens as it comes square on. */
                 return { a: 1, sx: .08 + e * .92, tx: (1 - e) * (d === 'out' ? .55 : -.55), skx: (1 - e) * (d === 'out' ? -.28 : .28) }; },
    iris:      function (p) { return { a: 1, clip: { kind: 'iris', p: p } }; },
    ripple:    function (p) { var w = Math.sin(p * Math.PI * 4) * (1 - p) * .16;
                 return { a: Math.min(1, p * 1.6), sx: 1 + w, sy: 1 - w }; },
    shutter:   function (p) { return { a: 1, clip: { kind: 'shutter', p: p } }; },
    morph:     function (p) { var e = ease(p);
                 return { a: p, sx: .45 + e * .55, sy: 1.5 - e * .5, blur: (1 - p) * 10 }; },
    swing:     function (p, d) { var k = (1 - p);
                 return { a: Math.min(1, p * 1.8), rot: Math.sin(k * Math.PI * 2.2) * 32 * k * (d === 'out' ? -1 : 1),
                          ty: k * -.25 }; },
    elastic:   function (p) { var s = back(Math.min(1, p)); return { a: Math.min(1, p * 2.5), sx: s, sy: s }; },
    fold:      function (p) { return { a: 1, sy: Math.max(.02, ease(p)) }; },
    shatter:   function (p) { var k = 1 - p;
                 return { a: p, tx: Math.sin(p * 83) * k * .09, ty: Math.cos(p * 67) * k * .07,
                          rot: Math.sin(p * 53) * k * 14, sx: 1 + k * .12, sy: 1 + k * .12 }; },
    lightleak: function (p) { var k = 1 - p;
                 return { a: Math.min(1, p * 1.5), bright: 1 + k * 1.8, sat: 1 + k * .9, hue: k * 22 }; },
    vhs:       function (p) { var k = 1 - p;
                 return { a: Math.min(1, p * 1.6), tx: Math.sin(p * 97) * k * .05,
                          sat: 1 + k * 1.6, hue: k * -14, blur: k * 2, clip: { kind: 'shutter', p: Math.min(1, p * 1.3) } }; },
    barn:      function (p) { return { a: 1, clip: { kind: 'barn', p: p } }; },
    checker:   function (p) { return { a: 1, clip: { kind: 'checker', p: p } }; },
    heart:     function (p) { return { a: 1, clip: { kind: 'heart', p: p } }; },
    diamond:   function (p) { return { a: 1, clip: { kind: 'diamond', p: p } }; }
  };

  var TRANS_NAMES = {
    'Fade': 'fade', 'Slide': 'slide', 'Push': 'push', 'Zoom': 'zoom', 'Blur': 'blur',
    'Spin': 'spin', 'Glitch': 'glitch', 'Flash': 'flash', 'Dissolve': 'dissolve',
    'Wipe': 'wipe', 'Page Curl': 'pageCurl', '3D Cube': 'cube', 'Iris': 'iris',
    'Ripple': 'ripple', 'Shutter': 'shutter', 'Morph': 'morph', 'Swing': 'swing',
    'Elastic': 'elastic', 'Fold': 'fold', 'Shatter': 'shatter', 'Light Leak': 'lightleak',
    'VHS': 'vhs', 'Barn Doors': 'barn', 'Checker': 'checker', 'Heart': 'heart',
    'Diamond': 'diamond'
  };

  function stepFor(id, p, dir) {
    var f = TRANS[id] || TRANS.fade;
    var s = f(Math.max(0, Math.min(1, p)), dir || 'in') || {};
    return { a: s.a == null ? 1 : s.a, tx: s.tx || 0, ty: s.ty || 0,
             sx: s.sx == null ? 1 : s.sx, sy: s.sy == null ? 1 : s.sy,
             rot: s.rot || 0, skx: s.skx || 0, blur: s.blur || 0,
             bright: s.bright || 1, sat: s.sat || 1, hue: s.hue || 0, clip: s.clip || null };
  }

  /* ==========================================================================
     THE ONE ADAPTER
     ==========================================================================
     Both the real renderer and every thumbnail go through this. w and h are
     the size of the frame being drawn, and the context is expected to be
     already translated to its centre, which is where the editor's draw loop
     hands it over.
     ========================================================================== */
  function shapePath(ctx, clip, w, h) {
    var p = Math.max(0, Math.min(1, clip.p));
    ctx.beginPath();
    if (clip.kind === 'wipe') {
      var ww = w * p;
      ctx.rect(clip.dir === 'out' ? w / 2 - ww : -w / 2, -h / 2, ww, h);
    } else if (clip.kind === 'iris') {
      ctx.arc(0, 0, Math.sqrt(w * w + h * h) / 2 * p, 0, Math.PI * 2);
    } else if (clip.kind === 'barn') {
      ctx.rect(-w / 2 * p, -h / 2, w * p, h);
    } else if (clip.kind === 'shutter') {
      var bands = 7, bh = h / bands;
      for (var i = 0; i < bands; i++) ctx.rect(-w / 2, -h / 2 + i * bh, w, bh * p);
    } else if (clip.kind === 'checker') {
      var cols = 6, rows = 4, cw = w / cols, ch = h / rows;
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        /* Squares do not all arrive at once — the diagonal fills in, which is
           what makes it read as a checker rather than as a grid fading up. */
        var delay = (x + y) / (cols + rows - 2) * .6;
        var q = Math.max(0, Math.min(1, (p - delay) / .4));
        if (q <= 0) continue;
        ctx.rect(-w / 2 + x * cw + cw * (1 - q) / 2, -h / 2 + y * ch + ch * (1 - q) / 2, cw * q, ch * q);
      }
    } else if (clip.kind === 'diamond') {
      var d = Math.max(w, h) * p;
      ctx.moveTo(0, -d); ctx.lineTo(d, 0); ctx.lineTo(0, d); ctx.lineTo(-d, 0); ctx.closePath();
    } else if (clip.kind === 'heart') {
      var s = Math.max(w, h) * p * .75;
      /* Drawn from the standard parametric heart, sampled rather than
         bezier'd so it scales cleanly at thumbnail size. */
      for (var t = 0; t <= 64; t++) {
        var a = t / 64 * Math.PI * 2;
        var hx = 16 * Math.pow(Math.sin(a), 3);
        var hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
        if (t === 0) ctx.moveTo(hx / 16 * s, hy / 16 * s); else ctx.lineTo(hx / 16 * s, hy / 16 * s);
      }
      ctx.closePath();
    } else {
      ctx.rect(-w / 2, -h / 2, w, h);
    }
  }

  /* Applies a step to a context that is already centred on the frame. Returns
     the filter fragments it wants, because the renderer collects those into
     one string rather than setting ctx.filter itself. */
  function KK() { var k = window.__ncK; return typeof k === 'number' && k > 0 ? k : 1; }
  function applyStep(ctx, step, w, h) {
    var parts = [];
    if (step.clip) {
      shapePath(ctx, step.clip, w, h);
      /* Reversed: everything EXCEPT the shape, so an iris closes in from the
         edges instead of opening from the middle. */
      if (step.clip.inv) { ctx.rect(-w / 2, -h / 2, w, h); ctx.clip('evenodd'); }
      else ctx.clip();
    }
    ctx.translate(step.tx * w, step.ty * h);
    if (step.rot) ctx.rotate(step.rot * Math.PI / 180);
    if (step.skx) ctx.transform(1, 0, step.skx, 1, 0, 0);
    ctx.scale(step.sx, step.sy);
    /* Blur is in the project's pixels, like text: see __ncK in editor.html. */
    if (step.blur > .01) parts.push('blur(' + (step.blur * KK()).toFixed(2) + 'px)');
    if (Math.abs(step.bright - 1) > .01) parts.push('brightness(' + step.bright.toFixed(3) + ')');
    if (Math.abs(step.sat - 1) > .01) parts.push('saturate(' + step.sat.toFixed(3) + ')');
    if (Math.abs(step.hue) > .5) parts.push('hue-rotate(' + step.hue.toFixed(1) + 'deg)');
    return parts;
  }

  /* ==========================================================================
     THE PAINTERS — REAL PIXEL WORK, NOT A FILTER STRING
     ==========================================================================
     Eleven of the thirty-six effects were the same as another one. Not similar
     — identical, because the renderer's filter builder gave them the same
     string:

       vintage    == sepia                    sepia(v)
       pixelate   == posterize == ascii       contrast(1 + v*0.3)
       scanlines  == dots                     contrast(1 + v*0.15)
       halftone   == crosshatch               contrast(1 + v*0.2)
       mirror     == wave                     saturate(1 + v*0.1)

     Thirty-six names, thirty-one of which did something, and only five
     distinct looks between those eleven. Turning up the "ASCII" slider made
     the picture very slightly more contrasty.

     They could not have been fixed inside a filter string, and that is the
     whole reason they were not: CSS filters cannot pixelate, cannot quantise
     to a palette, cannot draw a character grid, cannot rotate a halftone
     screen, cannot hatch, cannot mirror a half, cannot displace a scanline.
     Nudging the contrast constants apart so the tiles looked different would
     have been the worst of both — eleven effects that still do nothing, now
     lying about it in eleven different ways.

     So these ten are drawn. Each one takes the frame that is about to go on
     screen and rewrites its pixels: a real block average for pixelate, a real
     level quantiser for posterize, a real character ramp for ascii, a real
     45-degree dot screen for halftone, real crossed strokes for crosshatch,
     a real horizontal displacement for wave. sepia is the eleventh and it
     stays a filter, because sepia(v) is genuinely what sepia is — it was
     vintage that had been sitting on top of it, and vintage is a film look
     now: tone, lifted blacks, vignette and grain.

     WHERE THEY RUN. In the editor's own draw loop, on the real frame, which
     means the preview shows them and the export contains them. The panel
     thumbnails call the same functions on their own canvas, so the tile and
     the video cannot disagree.

     WHAT THEY COST. Every one works at the size the frame is being drawn at,
     on a reused scratch canvas, and none of them runs at all unless its
     slider is above zero. The screens (ascii, dots, halftone, crosshatch)
     sample a downscaled copy rather than reading full-resolution pixels per
     cell, which is the difference between a few thousand reads and a few
     hundred thousand.
     ========================================================================== */

  /* Two reusable scratch canvases. Allocating a canvas per frame per clip is
     how you turn an effect into a stutter. */
  var _sc = [null, null];
  function scratch(n, w, h) {
    var c = _sc[n];
    if (!c) { c = _sc[n] = document.createElement('canvas'); }
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    /* WHAT THE LAST PAINTER LEFT ON IT IS NOT THIS ONE'S. Lens fringe ended
       each frame with 'destination-in' still set on its three canvases, so
       from the second frame on each of them came out as a sheet of pure red,
       green or blue and the three added up to white: the clip turned white
       and stayed white. Channel split had the same fault, and Whip pan left
       its fade on the mask every other transition draws with. Size alone
       resets a canvas only when the size changes; this does it every time. */
    var g = c.getContext('2d');
    if (g) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none'; }
    return c;
  }
  /* A SCRATCH CANVAS REMEMBERS WHAT THE LAST PAINTER DID TO IT.
     scratch() hands back the same canvas every time, and a 2D context keeps
     its state — so a painter that finishes with globalCompositeOperation set
     to 'destination-in', or globalAlpha at .16, hands that to whoever asks
     next. Measured: three of the eight painters added here produced a
     completely unchanged frame, and the duplicate check reported them as
     identical to each other, which is exactly what "all three drew nothing"
     looks like from outside.

     Resizing a canvas resets its context, which is why this never showed up
     before — the older painters all change size. These do not, so they get
     the same canvas back with the previous settings still on it.

     fresh() is scratch() with the state put back. Everything added below uses
     it, and nothing has to remember to clean up after itself. */
  function fresh(n, w, h) {
    var c = scratch(n, w, h), g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.filter = 'none';
    g.clearRect(0, 0, w, h);
    return c;
  }

  /* A copy of what is currently on g, to read from while g is being redrawn. */
  function snapshot(g, w, h) {
    var t = scratch(1, w, h), tg = t.getContext('2d');
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.clearRect(0, 0, w, h);
    tg.drawImage(g.canvas, 0, 0);
    return t;
  }
  /* A downscaled copy, one pixel per cell, for the screen effects. */
  function grid(g, cols, rows) {
    var t = scratch(1, cols, rows), tg = t.getContext('2d');
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.clearRect(0, 0, cols, rows);
    tg.imageSmoothingEnabled = true;
    tg.drawImage(g.canvas, 0, 0, cols, rows);
    return tg.getImageData(0, 0, cols, rows).data;
  }
  function lum(d, i) { return (d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255; }

  var _grain = null;
  function grainTile() {
    if (_grain) return _grain;
    var c = document.createElement('canvas');
    c.width = c.height = 96;
    var g = c.getContext('2d'), d = g.createImageData(96, 96), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      var n = 120 + Math.random() * 135;
      p[i] = p[i + 1] = p[i + 2] = n; p[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    _grain = c;
    return c;
  }

  var PAINT = {
    /* A real block average. Downscale with smoothing on so each block is the
       mean of what it covers, then back up with smoothing off so the blocks
       stay hard-edged — which is what makes it read as pixelation rather than
       as a blur. */
    pixelate: function (g, w, h, v) {
      var s = Math.max(.012, 1 - v * .97);
      var sw = Math.max(2, Math.round(w * s)), sh = Math.max(2, Math.round(h * s));
      /* SCRATCH 1, NOT 0. In the editor's draw path the frame being painted
         IS scratch 0, and asking for it at a new size resizes it, which
         clears it — the effect came out solid black. The one painter that
         needed a second canvas was the one that took the first one away from
         itself. */
      var t = scratch(1, sw, sh), tg = t.getContext('2d');
      tg.setTransform(1, 0, 0, 1, 0, 0);
      tg.clearRect(0, 0, sw, sh);
      tg.imageSmoothingEnabled = true;
      tg.drawImage(g.canvas, 0, 0, sw, sh);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.imageSmoothingEnabled = false;
      g.drawImage(t, 0, 0, sw, sh, 0, 0, w, h);
      g.imageSmoothingEnabled = true;
      g.restore();
    },

    /* Colour quantisation: twelve levels per channel down to two. A lookup
       table rather than the arithmetic per pixel, because this runs over
       every pixel of every frame. */
    posterize: function (g, w, h, v) {
      var n = Math.max(2, Math.round(12 - v * 10));
      var step = 255 / (n - 1);
      var lutA = new Uint8ClampedArray(256);
      for (var i = 0; i < 256; i++) lutA[i] = Math.round(Math.round(i / step) * step);
      var d = g.getImageData(0, 0, w, h), p = d.data;
      for (var j = 0; j < p.length; j += 4) {
        p[j] = lutA[p[j]]; p[j + 1] = lutA[p[j + 1]]; p[j + 2] = lutA[p[j + 2]];
      }
      g.putImageData(d, 0, 0);
    },

    /* A character ramp, darkest glyph for the darkest cell. Each glyph keeps
       its cell's own colour rather than going green-on-black, which stays
       readable as a picture instead of as a novelty. */
    ascii: function (g, w, h, v) {
      var cell = Math.max(4, Math.round(4 + v * 9));
      var cols = Math.max(1, Math.ceil(w / cell)), rows = Math.max(1, Math.ceil(h / cell));
      var d = grid(g, cols, rows);
      var RAMP = ' .:-=+*#%@';
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h);
      g.font = '700 ' + cell + 'px ui-monospace,Menlo,Consolas,monospace';
      g.textBaseline = 'top';
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var i = (y * cols + x) * 4;
        var k = Math.round(lum(d, i) * (RAMP.length - 1));
        if (k <= 0) continue;
        g.fillStyle = 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')';
        g.fillText(RAMP.charAt(k), x * cell, y * cell);
      }
      g.restore();
    },

    /* A CRT, not a contrast bump: dark lines every three pixels, and the
       brightness roll a tube has from top to bottom. */
    scanlines: function (g, w, h, v) {
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = 'rgba(0,0,0,' + (.72 * v).toFixed(3) + ')';
      for (var y = 0; y < h; y += 3) g.fillRect(0, y, w, 1.4);
      var gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(255,255,255,' + (.06 * v).toFixed(3) + ')');
      gr.addColorStop(.5, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(0,0,0,' + (.14 * v).toFixed(3) + ')');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.restore();
    },

    /* A dot-matrix panel: colour dots on black, radius by brightness. */
    dots: function (g, w, h, v) {
      var cell = Math.max(4, Math.round(4 + v * 10));
      var cols = Math.max(1, Math.ceil(w / cell)), rows = Math.max(1, Math.ceil(h / cell));
      var d = grid(g, cols, rows);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#04060b'; g.fillRect(0, 0, w, h);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var i = (y * cols + x) * 4;
        var rad = lum(d, i) * cell * .46;
        if (rad < .35) continue;
        g.fillStyle = 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')';
        g.beginPath(); g.arc(x * cell + cell / 2, y * cell + cell / 2, rad, 0, 6.2832); g.fill();
      }
      g.restore();
    },

    /* Newsprint: one monochrome screen, black ink on paper, and the grid
       turned 45 degrees the way a real halftone screen is — which is the
       thing that stops it looking like the dot-matrix above. */
    halftone: function (g, w, h, v) {
      var cell = Math.max(3, Math.round(3 + v * 8));
      var cols = Math.max(1, Math.ceil(w / 2)), rows = Math.max(1, Math.ceil(h / 2));
      var d = grid(g, cols, rows);
      var diag = Math.ceil(Math.sqrt(w * w + h * h));
      var a = Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#10131a';
      g.translate(w / 2, h / 2); g.rotate(a); g.translate(-diag / 2, -diag / 2);
      for (var y = 0; y < diag; y += cell) for (var x = 0; x < diag; x += cell) {
        var cx = x - diag / 2, cy = y - diag / 2;
        var ix = cx * ca - cy * sa + w / 2, iy = cx * sa + cy * ca + h / 2;
        if (ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
        var gx = Math.min(cols - 1, Math.max(0, Math.round(ix / w * cols)));
        var gy = Math.min(rows - 1, Math.max(0, Math.round(iy / h * rows)));
        var rad = (1 - lum(d, (gy * cols + gx) * 4)) * cell * .62;
        if (rad < .3) continue;
        g.beginPath(); g.arc(x, y, rad, 0, 6.2832); g.fill();
      }
      g.restore();
    },

    /* Pen hatching on paper. One stroke direction for a light cell, four
       crossed for a black one — the drawing technique the effect is named
       after, rather than a texture laid over the top. */
    crosshatch: function (g, w, h, v) {
      var cell = Math.max(5, Math.round(5 + v * 7));
      var cols = Math.max(1, Math.ceil(w / cell)), rows = Math.max(1, Math.ceil(h / cell));
      var d = grid(g, cols, rows);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#f6f3ea'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(20,22,30,.8)';
      g.lineWidth = Math.max(.6, cell * .09);
      g.lineCap = 'round';
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var dark = 1 - lum(d, (y * cols + x) * 4);
        var n = Math.min(4, Math.floor(dark * 4.6));
        if (n <= 0) continue;
        var px = x * cell, py = y * cell;
        g.beginPath();
        if (n > 0) { g.moveTo(px, py); g.lineTo(px + cell, py + cell); }
        if (n > 1) { g.moveTo(px, py + cell); g.lineTo(px + cell, py); }
        if (n > 2) { g.moveTo(px, py + cell / 2); g.lineTo(px + cell, py + cell / 2); }
        if (n > 3) { g.moveTo(px + cell / 2, py); g.lineTo(px + cell / 2, py + cell); }
        g.stroke();
      }
      g.restore();
    },

    /* The left half, flipped onto the right. At half strength you get the
       ghost of it, which is the useful setting. */
    mirror: function (g, w, h, v) {
      var t = snapshot(g, w, h);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = Math.max(0, Math.min(1, v));
      g.translate(w, 0); g.scale(-1, 1);
      g.drawImage(t, 0, 0, w / 2, h, 0, 0, w / 2, h);
      g.restore();
    },

    /* Horizontal displacement, two scanlines at a time, travelling with the
       playhead so it moves rather than sitting there bent. */
    wave: function (g, w, h, v, t) {
      var src = snapshot(g, w, h);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      var amp = v * w * .055, k = Math.PI * 6;
      for (var y = 0; y < h; y += 2) {
        var dx = Math.sin(y / h * k + t * 2.2) * amp;
        g.drawImage(src, 0, y, w, 2, dx, y, w, 2);
      }
      g.restore();
    },

    /* A film look rather than a sepia slider: the tone, blacks lifted off
       zero the way dye film never quite reaches black, a vignette, and grain.
       This is the one that used to be a duplicate of sepia, and it is the
       reason sepia is allowed to stay a plain filter. */
    vintage: function (g, w, h, v) {
      var d = g.getImageData(0, 0, w, h), p = d.data;
      for (var i = 0; i < p.length; i += 4) {
        var r = p[i], gg = p[i + 1], b = p[i + 2];
        var tr = r * .393 + gg * .769 + b * .189;
        var tg2 = r * .349 + gg * .686 + b * .168;
        var tb = r * .272 + gg * .534 + b * .131;
        tr = tr * (1 - .18 * v) + 34 * v;
        tg2 = tg2 * (1 - .20 * v) + 28 * v;
        tb = tb * (1 - .24 * v) + 40 * v;
        p[i] = r + (tr - r) * v;
        p[i + 1] = gg + (tg2 - gg) * v;
        p[i + 2] = b + (tb - b) * v;
      }
      g.putImageData(d, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      var rad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .25,
                                       w / 2, h / 2, Math.max(w, h) * .72);
      rad.addColorStop(0, 'rgba(0,0,0,0)');
      rad.addColorStop(1, 'rgba(22,13,4,' + (.55 * v).toFixed(3) + ')');
      g.fillStyle = rad; g.fillRect(0, 0, w, h);
      g.globalAlpha = .16 * v;
      g.globalCompositeOperation = 'overlay';
      var tile = grainTile();
      for (var gy = 0; gy < h; gy += 96) for (var gx = 0; gx < w; gx += 96) g.drawImage(tile, gx, gy);
      g.restore();
    }
  };

  /* Geometry first, then tone, then the screens that replace the picture
     entirely, then the overlay. Running a halftone before a mirror would
     mirror the dots rather than the image. */
  /* The eight added at the end are new. They are drawn rather than filtered
     for the same reason the ten before them are: a CSS filter cannot bleed a
     highlight, cannot separate channels by distance from centre, cannot blur
     only the top and bottom of a frame, and cannot throw a ray. Order matters
     — bloom and rays read as light and belong on top of the grade, so they go
     last; tiltshift is lens behaviour and goes before them. */
  var PAINT_ORDER = ['mirror', 'wave', 'pixelate', 'vintage', 'posterize',
                     'ascii', 'dots', 'halftone', 'crosshatch', 'scanlines',
                     'duotone', 'tiltshift', 'chroma', 'fisheye', 'bloom',
                     'rays', 'dreamy', 'kaleid'];

  /* The exact string the bundle's own filter builder pushes for each of these,
     so it can be taken back out. Leaving it in would apply a contrast bump on
     top of a painter that has already replaced every pixel — and for vintage
     it would sepia-tone the film look a second time. */
  var BUNDLE_FILTER = {
    pixelate:   function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    posterize:  function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    ascii:      function (v) { return 'contrast(' + (1 + v * .3) + ')'; },
    scanlines:  function (v) { return 'contrast(' + (1 + v * .15) + ')'; },
    dots:       function (v) { return 'contrast(' + (1 + v * .15) + ')'; },
    halftone:   function (v) { return 'contrast(' + (1 + v * .2) + ')'; },
    crosshatch: function (v) { return 'contrast(' + (1 + v * .2) + ')'; },
    mirror:     function (v) { return 'saturate(' + (1 + v * .1) + ')'; },
    wave:       function (v) { return 'saturate(' + (1 + v * .1) + ')'; },
    vintage:    function (v) { return 'sepia(' + v + ')'; }
  };

  /* ==========================================================================
     EIGHT MORE, ALL DRAWN
     ==========================================================================
     The ten above were written because eleven of the editor's effects were
     duplicate CSS filter strings doing almost nothing. These eight are the
     other half of that problem: looks people actually ask for, that a filter
     string has no way to express at all.
     ========================================================================== */

  /* Two-tone. Shadows take one colour, highlights the other, through a real
     luminance map — not a hue rotate, which keeps the original relationships
     and so never looks like duotone. */
  PAINT.duotone = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.filter = 'grayscale(1) contrast(1.15)';
    sg.drawImage(g.canvas, 0, 0);
    sg.filter = 'none';
    var tint = fresh(4, w, h), tg = tint.getContext('2d');
    tg.drawImage(src, 0, 0);
    tg.globalCompositeOperation = 'multiply';
    tg.fillStyle = '#2a1b5e'; tg.fillRect(0, 0, w, h);        /* shadow end */
    tg.globalCompositeOperation = 'screen';
    tg.fillStyle = '#1b3a2a'; tg.fillRect(0, 0, w, h);
    tg.globalCompositeOperation = 'lighter';
    tg.globalAlpha = .55;
    tg.drawImage(src, 0, 0);                                   /* highlight end */
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, v);
    g.drawImage(tint, 0, 0);
    g.restore();
  };

  /* Tilt-shift. The top and bottom go soft and the middle stays sharp, which
     is a depth-of-field cue and the reason this reads as miniature. A uniform
     blur is the thing it is not. */
  PAINT.tiltshift = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.filter = 'blur(' + (v * 9 * KK()).toFixed(2) + 'px)';
    sg.drawImage(g.canvas, 0, 0);
    sg.filter = 'none';
    var m = fresh(4, w, h), mg = m.getContext('2d');
    mg.drawImage(src, 0, 0);
    mg.globalCompositeOperation = 'destination-in';
    var gr = mg.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#000'); gr.addColorStop(.30, 'rgba(0,0,0,0)');
    gr.addColorStop(.70, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000');
    mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(m, 0, 0);
    g.restore();
  };

  /* Chromatic aberration. The channels are offset by distance from the
     centre, so the middle stays clean and the corners fringe — which is what
     a lens does, and what a flat RGB shift does not. */
  PAINT.chroma = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.drawImage(g.canvas, 0, 0);
    /* .012 put the whole visible range in the bottom third of the slider —
       measured, 0.7 and 1.0 came out pixel-identical. A slider whose top does
       nothing is the bug this file already has a long note about. */
    var s = 1 + v * .035;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    var chans = [['rgb(255,0,0)', s], ['rgb(0,255,0)', 1], ['rgb(0,0,255)', 2 - s]];
    g.clearRect(0, 0, w, h);
    for (var i = 0; i < 3; i++) {
      var t = scratch(4 + i, w, h), tg = t.getContext('2d');
      tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, w, h);
      tg.drawImage(src, 0, 0);
      tg.globalCompositeOperation = 'multiply';
      tg.fillStyle = chans[i][0]; tg.fillRect(0, 0, w, h);
      tg.globalCompositeOperation = 'destination-in';
      tg.drawImage(src, 0, 0);
      var k = chans[i][1];
      g.drawImage(t, (w - w * k) / 2, (h - h * k) / 2, w * k, h * k);
    }
    g.restore();
  };

  /* Barrel distortion, drawn as nested rings scaled by radius. A per-pixel
     remap is the textbook way and is far too slow for a draw loop; sixteen
     rings is indistinguishable at playback size. */
  PAINT.fisheye = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.drawImage(g.canvas, 0, 0);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    var cx = w / 2, cy = h / 2, max = Math.sqrt(cx * cx + cy * cy), rings = 16;
    for (var i = rings; i >= 1; i--) {
      var f = i / rings;
      var k = 1 + v * .45 * (1 - f * f);
      g.save();
      g.beginPath(); g.arc(cx, cy, max * f, 0, 7); g.clip();
      g.drawImage(src, cx - cx * k, cy - cy * k, w * k, h * k);
      g.restore();
    }
    g.restore();
  };

  /* Bloom. The bright parts bleed into what is next to them. Thresholded
     first, or it is just a blur laid over the picture. */
  PAINT.bloom = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    /* brightness + contrast is a cheap threshold: it crushes the midtones to
       black and leaves the highlights, which is the part meant to glow */
    sg.filter = 'brightness(1.6) contrast(2.4) blur(' + ((6 + v * 20) * KK()).toFixed(1) + 'px)';
    sg.drawImage(g.canvas, 0, 0);
    sg.filter = 'none';
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = Math.min(1, v * .85);
    g.drawImage(src, 0, 0);
    g.restore();
  };

  /* God rays. The thresholded highlights are smeared outward from a point in
     steps, which is the standard radial-blur build and the only way to get
     shafts rather than a glow. */
  PAINT.rays = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.filter = 'brightness(1.5) contrast(3)';
    sg.drawImage(g.canvas, 0, 0);
    sg.filter = 'none';
    var acc = fresh(4, w, h), ag = acc.getContext('2d');
    ag.globalAlpha = .16;
    for (var i = 1; i <= 8; i++) {
      var k = 1 + (i / 8) * v * .5;
      ag.drawImage(src, (w - w * k) / 2, (h - h * k) * .18, w * k, h * k);
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = Math.min(1, v);
    g.drawImage(acc, 0, 0);
    g.restore();
  };

  /* Soft focus. A blurred copy screened back over the sharp one — the
     portrait look, and distinct from bloom because it keeps the midtones. */
  PAINT.dreamy = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.filter = 'blur(' + (v * 14 * KK()).toFixed(2) + 'px) saturate(1.1)';
    sg.drawImage(g.canvas, 0, 0);
    sg.filter = 'none';
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighten';
    g.globalAlpha = Math.min(1, v * .7);
    g.drawImage(src, 0, 0);
    g.restore();
  };

  /* Kaleidoscope. Wedges of the frame mirrored around the centre. The
     editor's "mirror" flips one half; this is the thing people mean when they
     ask for a kaleidoscope. */
  PAINT.kaleid = function (g, w, h, v) {
    if (v <= 0) return;
    var src = fresh(3, w, h), sg = src.getContext('2d');
    sg.drawImage(g.canvas, 0, 0);
    var seg = Math.max(3, Math.round(3 + v * 5));
    var out = fresh(4, w, h), og = out.getContext('2d');
    var cx = w / 2, cy = h / 2, R = Math.sqrt(cx * cx + cy * cy);
    for (var i = 0; i < seg; i++) {
      og.save();
      og.translate(cx, cy);
      og.rotate((i / seg) * Math.PI * 2);
      if (i % 2) og.scale(1, -1);
      og.beginPath();
      og.moveTo(0, 0);
      og.arc(0, 0, R, -Math.PI / seg, Math.PI / seg);
      og.closePath();
      og.clip();
      og.translate(-cx, -cy);
      og.drawImage(src, 0, 0);
      og.restore();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, v);
    g.drawImage(out, 0, 0);
    g.restore();
  };

  /* EVERY REGISTERED PAINTER, NOT JUST THE EIGHTEEN THIS FILE WROTE.
     PAINT_ORDER is a literal list of this file's own painters, and it was
     the only thing consulted here. So an effect registered into NC_FX.PAINT
     by another file — all 43 in editor-fx-pack.js, and the ISF set after
     them — was never once called on the video. It appeared in the FX
     library, its tile preview animated (the panel calls painters directly,
     not through here), applying it put a chip on the clip, and the picture
     did not change. 61 painters existed and 18 could run.

     PAINT_ORDER stays, because for those eighteen the order is load-bearing
     and the comment above it explains why: a halftone before a mirror
     mirrors the dots. What it is now is the *ordering* for the ones that
     need one, not the guest list. Anything else active runs after them, in
     registration order, which for a pack stacked on top of the base effects
     is the right place for it anyway. */
  /* ASK THE CLIP WHAT IT HAS ON, NOT EVERY PAINTER WHETHER IT IS ON.
     This walked the whole of PAINT for every clip on every frame, asking each
     painter in turn whether this clip used it. With sixty painters nobody
     noticed. With a thousand it was the second most expensive thing the
     preview did: measured while scrolling the timeline on a slowed CPU, 792ms
     of a 7 second scroll spent here, finding the two effects a clip had by
     ruling out the other 998.
     A clip carries a few dozen keys. Those are walked instead, and the ones
     that are switched on are put in registration order — the order the old
     loop produced — by a table built once and rebuilt only when a painter
     turns up that is not in it. */
  var NAMED = null, REG = null, REG_N = 0;
  function regIndex(k) {
    if (!REG || REG[k] === undefined) {
      REG = Object.create(null); REG_N = 0;
      for (var kk in PAINT) if (Object.prototype.hasOwnProperty.call(PAINT, kk)) REG[kk] = REG_N++;
    }
    return REG[k];
  }
  function activePainters(fx) {
    var out = [];
    if (!NAMED) { NAMED = Object.create(null); for (var n = 0; n < PAINT_ORDER.length; n++) NAMED[PAINT_ORDER[n]] = true; }
    if (!fx) return out;
    for (var i = 0; i < PAINT_ORDER.length; i++) {
      var k = PAINT_ORDER[i];
      if (fx[k] > 0) out.push(k);
    }
    var rest = null;
    for (var k2 in fx) {
      if (!(fx[k2] > 0) || NAMED[k2]) continue;
      if (!Object.prototype.hasOwnProperty.call(PAINT, k2)) continue;
      (rest || (rest = [])).push(k2);
    }
    if (rest) {
      if (rest.length > 1) rest.sort(function (a, b) { return regIndex(a) - regIndex(b); });
      for (var r = 0; r < rest.length; r++) out.push(rest[r]);
    }
    return out;
  }

  /* ==========================================================================
     THE REVERSE OF ANY EFFECT OR TRANSITION
     ==========================================================================
     Asked for: "make it possible to have the reverse of every effect and
     transition". One switch per effect and per transition, per clip, kept on
     the clip itself (clip.ncFlip = { 'e:rain': true, 't:slide': true }) so it
     survives a cut, a duplicate, a save and Undo. With no clip selected the
     switch sets the default for that effect instead (nc_fx_flip).

     AN EFFECT IN REVERSE is the same effect with its clock running backwards
     through the clip: rain falls upwards, a slow push-in becomes a pull-out,
     a countdown counts up. An effect with nothing moving in it looks the same
     both ways, because it is.

     THE CLOCK, AND A BUG FOUND ON THE WAY. Painters get their time three
     different ways: as an argument (this file, the thousand), from nowSec()
     (the pack) and from performance.now() (the GPU ones). The last two were
     the WALL clock — so in a frame-by-frame export, which runs faster or
     slower than real time, a pack shake or a GPU effect moved at the wrong
     speed and did not match the preview. All three now read window.__ncFxT
     while a real frame is being painted: the frame's own time, or its mirror
     image when the effect is reversed. Tiles in the library are not a frame
     and keep the wall clock, so they still move while the video is paused.

     A TRANSITION IN REVERSE has two meanings and each transition gets the one
     that fits it:
       - one that REVEALS the picture through a shape (a circle opening, a
         wipe, blinds) reveals it through the opposite shape: where the
         forwards one would have shown the clip last, the reversed one shows
         it first. The circle closes in from the edges instead of opening.
         Worked out as "everything, minus what the forwards transition would
         still be showing at the mirrored moment", so it needs nothing from
         the transition itself and is right for all of them.
       - one that MOVES or bends the whole picture (slide, zoom, spin, whip)
         runs the other way: it arrives from where it would have left.
     Which kind a transition is, is measured once — paint it half way on a
     grey card and see whether any of the card has gone.
     ========================================================================== */
  var FLIP_KEY = 'nc_fx_flip', flipDefaults = null;
  function flipDefs() {
    if (flipDefaults) return flipDefaults;
    try { flipDefaults = JSON.parse(localStorage.getItem(FLIP_KEY) || '{}') || {}; } catch (e) { flipDefaults = {}; }
    return flipDefaults;
  }
  function flipped(kind, id, clip) {
    var k = kind + ':' + id, f = clip && clip.ncFlip;
    if (f && typeof f[k] === 'boolean') return f[k];
    return flipDefs()[k] === true;
  }
  /* Turn it on or off for the selected clip, or as the default when there is
     no clip selected. Returns 'clip' or 'default'. */
  function setFlip(kind, id, on) {
    var k = kind + ':' + id, store = window.__ncStore, st = store && store.getState();
    var clip = st && (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    if (clip) {
      try { st.pushHistory(); } catch (e) {}
      store.setState({ clips: st.clips.map(function (c) {
        if (c.id !== clip.id) return c;
        var n = Object.assign({}, c); n.ncFlip = Object.assign({}, c.ncFlip); n.ncFlip[k] = !!on; return n;
      }) });
      return 'clip';
    }
    var d = flipDefs(); if (on) d[k] = true; else delete d[k];
    try { localStorage.setItem(FLIP_KEY, JSON.stringify(d)); } catch (e) {}
    return 'default';
  }
  var maskKind = Object.create(null);
  function isMask(id) {
    if (id in maskKind) return maskKind[id];
    var r = false;
    try {
      var c = document.createElement('canvas'); c.width = 64; c.height = 36;
      var g = c.getContext('2d'); g.fillStyle = '#888'; g.fillRect(0, 0, 64, 36);
      TPAINT[id](g, 64, 36, .5, 'in');
      var d = g.getImageData(0, 0, 64, 36).data, a = 0;
      for (var i = 3; i < d.length; i += 4) a += d[i];
      r = a / (64 * 36 * 255) < .97;
    } catch (e) {}
    return (maskKind[id] = r);
  }
  /* WHICH WAY ROUND EACH TRANSITION RUNS — MEASURED, BECAUSE THEY DISAGREED.
     The renderer hands every transition p = how much of the clip is here: 0
     gone, 1 fully on screen, at either end of the clip. The transitions were
     written in three batches against three readings of that. Measured in the
     running editor with a white clip, the share of it on screen through a
     one second transition:

        at the START of a clip   venetian, iris star (the pack)   0.97 -> 0.10
        at the END of a clip     circle (this file)               0.00 -> 0.96

     The first hides the clip while it is arriving and then snaps it on; the
     second makes it vanish and re-appear as it leaves. 37 painters were the
     wrong way round at the start of a clip and a different set at the end.

     Rather than edit each one, each is asked once, per direction: paint a
     card at "mostly gone" and at "mostly here" and see which is further from
     the untouched card. If "mostly here" is the more disturbed picture the
     painter is reading p backwards for that direction, and it is handed
     1 - p from then on. The same question is asked of the movement half
     (stepFor). Painters that were already right are measured and left alone. */
  var _probeCard = null, invPaint = Object.create(null), invStep = Object.create(null);
  function probeCard() {
    if (_probeCard) return _probeCard;
    var c = document.createElement('canvas'); c.width = 64; c.height = 36;
    var g = c.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 64, 36); gr.addColorStop(0, '#1b2a6b'); gr.addColorStop(1, '#f0c040');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 36);
    g.fillStyle = '#fff'; g.fillRect(12, 6, 12, 22); g.fillStyle = '#e02040'; g.beginPath(); g.arc(44, 20, 9, 0, 7); g.fill();
    return (_probeCard = c);
  }
  function probeDist(id, p, dir) {
    var card = probeCard(), c = document.createElement('canvas'); c.width = 64; c.height = 36;
    var g = c.getContext('2d'); g.drawImage(card, 0, 0);
    TPAINT[id](g, 64, 36, p, dir);
    var a = g.getImageData(0, 0, 64, 36).data, b = card.getContext('2d').getImageData(0, 0, 64, 36).data, d = 0;
    for (var i = 0; i < a.length; i += 4) {
      var al = a[i + 3] / 255;                       /* premultiplied: a hidden pixel is as far from the card as it can be */
      d += Math.abs(a[i] * al - b[i]) + Math.abs(a[i + 1] * al - b[i + 1]) + Math.abs(a[i + 2] * al - b[i + 2]);
    }
    return d / (a.length / 4);
  }
  function paintInverted(id, dir) {
    var k = id + '|' + dir;
    if (k in invPaint) return invPaint[k];
    var r = false;
    try { var gone = probeDist(id, .12, dir), here = probeDist(id, .88, dir); r = here > gone * 1.25 + 1.5; } catch (e) {}
    return (invPaint[k] = r);
  }
  function stepSize(s) {
    return Math.abs(s.tx) + Math.abs(s.ty) + Math.abs(s.sx - 1) + Math.abs(s.sy - 1) + Math.abs(s.rot) / 90 +
           Math.abs(s.skx) + s.blur / 12 + Math.abs(1 - s.a) + Math.abs(s.bright - 1) + Math.abs(s.sat - 1) + Math.abs(s.hue) / 180 +
           (s.clip ? Math.abs(1 - Math.max(0, Math.min(1, s.clip.p))) : 0);
  }
  function stepInverted(id, dir) {
    var k = id + '|' + dir;
    if (k in invStep) return invStep[k];
    var r = false;
    try { var gone = stepSize(stepFor(id, .12, dir)), here = stepSize(stepFor(id, .88, dir)); r = here > gone * 1.25 + .004; } catch (e) {}
    return (invStep[k] = r);
  }
  /* The transition's painter and its movement, with p the right way round. */
  function tpaint(g, W, H, id, p, dir) {
    var e = ragged(id, dir), k = p > .88 && e[1] ? (p - .88) / .12 : 0, whole = null;
    if (k > 0) { whole = _endCv || (_endCv = document.createElement('canvas')); whole.width = W; whole.height = H; whole.getContext('2d').drawImage(g.canvas, 0, 0, W, H); }
    TPAINT[id](g, W, H, paintInverted(id, dir) ? 1 - p : p, dir);
    var left = p < .12 && e[0] ? Math.max(0, p) / .12 : 1 - Math.min(1, k);
    if (left >= 1) return;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none'; g.fillStyle = '#000';
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = left; g.fillRect(0, 0, W, H);
    if (whole) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, k); g.drawImage(whole, 0, 0, W, H); }
    g.restore();
  }
  /* THE TWO ENDS MEET THE PLAIN PICTURE. Some transitions stop short of it: at
     99.9% a piece was still missing or still bent, and it jumped into place on
     the next frame; two or three began with much of the picture already there.
     Each is asked once, and only the ones that do it are eased into the last
     (or out of the first) eighth. -> [starts early, stops short] */
  var _endCv = null, ends = Object.create(null);
  function ragged(id, dir) {
    var k = id + '|' + dir; if (ends[k]) return ends[k];
    var out = ends[k] = [false, false];
    try {
      var inv = paintInverted(id, dir), c = document.createElement('canvas'); c.width = 64; c.height = 36;
      var g = c.getContext('2d'); g.drawImage(probeCard(), 0, 0); TPAINT[id](g, 64, 36, inv ? 1 : 0, dir);
      var d = g.getImageData(0, 0, 64, 36).data, a = 0; for (var i = 3; i < d.length; i += 4) a += d[i];
      var s = tstep(id, 0, dir), still = s.a > .5 && !s.clip && Math.abs(s.tx) < .5 && Math.abs(s.ty) < .5 && Math.abs(s.sx) > .3 && Math.abs(s.sy) > .3;
      out[0] = still && a / (64 * 36 * 255) > .08;
      out[1] = probeDist(id, inv ? .001 : .999, dir) > 1.5;
    } catch (e) {}
    return out;
  }
  function tstep(id, p, dir) { return stepFor(id, stepInverted(id, dir) ? 1 - p : p, dir); }

  var _flipCv = null;
  function paintTransition(og, W, H, id, p, dir, rev) {
    if (!rev) return tpaint(og, W, H, id, p, dir);
    if (!isMask(id)) return tpaint(og, W, H, id, p, dir === 'out' ? 'in' : 'out');
    var m = _flipCv || (_flipCv = document.createElement('canvas'));
    if (m.width !== W) m.width = W;
    if (m.height !== H) m.height = H;
    var mg = m.getContext('2d');
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalAlpha = 1; mg.filter = 'none'; mg.globalCompositeOperation = 'source-over';
    mg.clearRect(0, 0, W, H);
    mg.drawImage(og.canvas, 0, 0, W, H);
    tpaint(mg, W, H, id, 1 - p, dir);
    og.save();
    og.setTransform(1, 0, 0, 1, 0, 0); og.globalAlpha = 1; og.filter = 'none';
    og.globalCompositeOperation = 'destination-out';
    og.drawImage(m, 0, 0, W, H);
    og.restore();
  }
  /* The effect clock for one painter: see THE CLOCK above. */
  function mirrored(clip, t) { return 2 * (clip.start || 0) + (clip.duration || 0) - (t || 0); }

  function runPaint(g, w, h, fx, t, clip, words) {
    var list = activePainters(fx);
    for (var i = 0; i < list.length; i++) {
      var tt = t || 0;
      if (clip) { if (flipped('e', list[i], clip)) tt = mirrored(clip, tt); window.__ncFxT = tt; }
      try {
        var kept = words && ownColour(list[i]) ? copyOf(g, w, h) : null;
        PAINT[list[i]](g, w, h, fx[list[i]], tt);
        if (kept) cutTo(g, kept, w, h);
      } catch (e) {}
    }
    if (clip) window.__ncFxT = undefined;
    return list.length;
  }

  /* ==========================================================================
     PUTTING THEM IN THE EDITOR'S OWN DRAW
     ==========================================================================
     These have to be in the video, not just in the panel — so they run inside
     the renderer, on the frame it is about to composite, which means the
     preview shows them and the export writes them out.

     The draw loop's last act for a clip is one drawImage with the filter
     already set. So the painter borrows that one call: the frame goes to a
     scratch canvas with the same filter applied, the painters rewrite it, and
     the result is drawn back through the same transform the editor had set up
     — so the clip's position, scale, rotation and any transition still apply
     exactly as they did.

     The override is installed on the context, fires once and removes itself.
     It is also cleared at the top of every hook call, because a clip that
     never reaches drawImage — a text clip, a frame that throws — would
     otherwise leave it armed for whatever is drawn next. */
  /* ==========================================================================
     TRANSITION PAINTERS — WHY THE OLD ONES LOOKED LIKE A SLIDE DECK
     ==========================================================================
     Every transition in this file returned the same kind of thing: a transform
     for the whole clip. Move the rectangle, scale the rectangle, fade the
     rectangle, maybe clip it to a shape. That is precisely the vocabulary a
     presentation tool has, and it is why the result looked like one — a cut
     between two shots was two rectangles sliding past each other with a hard
     edge down the middle.

     What an editor people actually like does instead is rewrite the pixels
     during the handover: the edge between the two shots is soft and
     irregular, the frame smears in the direction it is leaving, the channels
     come apart and back together, light blooms across the seam. None of that
     is expressible as translate/scale/rotate, so none of it existed here.

     The machinery was already in the file and was only wired to effects. The
     draw loop's last act for a clip is one drawImage; installPainter borrows
     it, renders the frame to a scratch canvas and lets painters rewrite it.
     A transition is the same shape of problem, so it gets the same stage.

     Each painter is (g, w, h, p, dir) where p runs 0 -> 1 across the
     transition and dir is 'in' for the clip arriving or 'out' for the one
     leaving. They work on the clip's OWN frame; the other clip is drawn by
     its own pass, so a soft edge here reveals whatever is behind it, which is
     what makes these read as one shot becoming another rather than two
     rectangles taking turns.
     ========================================================================== */

  /* Fade an alpha mask over the frame. Everything below is some version of
     this: build a gradient whose alpha goes 1 -> 0 across a moving band, then
     keep only the part of the frame the mask covers. The band has width, and
     that width is the whole difference between a wipe and a dissolve. */
  function maskWith(g, w, h, make) {
    var m = scratch(2, w, h), mg = m.getContext('2d');
    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.clearRect(0, 0, w, h);
    make(mg);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(m, 0, 0);
    g.restore();
  }

  /* How much of this clip should still be on screen. An outgoing clip is
     leaving, so its mask runs the other way. */
  function cover(p, dir) { return dir === 'out' ? 1 - p : p; }

  /* Smear the frame along a vector by drawing it over itself. Cheap, and much
     closer to motion blur than a CSS blur, because it is directional — a whip
     pan smears sideways, not into a fog. */
  function smear(g, w, h, dx, dy, steps) {
    if (Math.abs(dx) < .4 && Math.abs(dy) < .4) return;
    var n = Math.max(2, Math.min(18, steps || 12));
    var src = scratch(3, w, h), sg = src.getContext('2d');
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.clearRect(0, 0, w, h);
    sg.drawImage(g.canvas, 0, 0);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1 / n;
    for (var i = 1; i <= n; i++) {
      g.drawImage(src, dx * (i / n), dy * (i / n));
      g.drawImage(src, -dx * (i / n), -dy * (i / n));
    }
    g.restore();
  }

  var TPAINT = {
    /* THE ONE THAT MATTERS MOST. A soft directional sweep: the seam is a band
       of gradient rather than a line, so the two shots interleave across it.
       This is the transition most cuts in a real edit actually use. */
    luma: function (g, w, h, p, dir) {
      var c = cover(p, dir), band = 0.34;
      var x0 = -band + c * (1 + band * 2);
      maskWith(g, w, h, function (mg) {
        var gr = mg.createLinearGradient((x0 - band) * w, 0, (x0 + band) * w, 0);
        if (dir === 'out') { gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); }
        else { gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
        mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
      });
    },

    /* A whip pan. The frame smears hard in the direction of travel and the
       smear falls off as it settles — the blur IS the transition, the slide
       underneath it is almost incidental. */
    whip: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      smear(g, w, h, (dir === 'out' ? 1 : -1) * k * w * 0.42, 0, 14);
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.7));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Punch in. Scaled copies stacked outward give the streaks a zoom blur
       has, which a uniform blur cannot — the centre stays sharp and the edges
       tear outward. */
    zoomblur: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k > .02) {
        var src = scratch(3, w, h), sg = src.getContext('2d');
        sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
        sg.drawImage(g.canvas, 0, 0);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .13;
        for (var i = 1; i <= 7; i++) {
          var s = 1 + k * .5 * (i / 7);
          g.drawImage(src, (w - w * s) / 2, (h - h * s) / 2, w * s, h * s);
        }
        g.restore();
      }
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.6));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* The channels come apart and back together. Done with real per-channel
       compositing, not a hue rotate pretending to be one. */
    rgbsplit: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      var off = k * w * 0.06;
      if (off > .5) {
        var src = scratch(3, w, h), sg = src.getContext('2d');
        sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
        sg.drawImage(g.canvas, 0, 0);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, w, h);
        g.globalCompositeOperation = 'lighter';
        var chans = [['rgb(255,0,0)', -off], ['rgb(0,255,0)', 0], ['rgb(0,0,255)', off]];
        for (var i = 0; i < 3; i++) {
          var t2 = scratch(4 + i, w, h), tg = t2.getContext('2d');
          tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, w, h);
          tg.drawImage(src, 0, 0);
          tg.globalCompositeOperation = 'multiply';
          tg.fillStyle = chans[i][0]; tg.fillRect(0, 0, w, h);
          tg.globalCompositeOperation = 'destination-in';
          tg.drawImage(src, 0, 0);
          g.drawImage(t2, chans[i][1], 0);
        }
        g.restore();
      }
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.8));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Horizontal slices thrown sideways. The randomness is seeded off the row
       so it is the same every playback — a transition that looks different on
       each export is not a transition, it is a fault. */
    slices: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k < .02) return;
      var src = scratch(3, w, h), sg = src.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
      sg.drawImage(g.canvas, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      var rows = 14, rh = h / rows;
      for (var i = 0; i < rows; i++) {
        var seed = Math.sin(i * 12.9898) * 43758.5453;
        var jitter = (seed - Math.floor(seed)) * 2 - 1;
        g.drawImage(src, 0, i * rh, w, rh + 1, jitter * k * w * .25, i * rh, w, rh + 1);
      }
      g.restore();
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.9));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Film burn. A warm bloom crosses the frame and takes it with it. Drawn as
       a real screen composite so it lifts the highlights rather than just
       turning the brightness up. */
    burn: function (g, w, h, p, dir) {
      var c = cover(p, dir);
      var x = (dir === 'out' ? p : 1 - p);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = 'screen';
      var gr = g.createRadialGradient(x * w, h * .45, 0, x * w, h * .45, w * .75);
      var a = Math.sin(Math.min(1, x * 1.15) * Math.PI);
      gr.addColorStop(0, 'rgba(255,214,150,' + (a * .95).toFixed(3) + ')');
      gr.addColorStop(.45, 'rgba(255,138,76,' + (a * .5).toFixed(3) + ')');
      gr.addColorStop(1, 'rgba(255,90,40,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.restore();
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, c * 1.5));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Liquid warp. Rows are displaced along a travelling sine, so the frame
       ripples apart instead of shrinking. */
    warp: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k < .02) return;
      var src = scratch(3, w, h), sg = src.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
      sg.drawImage(g.canvas, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      var step = Math.max(2, Math.round(h / 90));
      for (var y = 0; y < h; y += step) {
        var dx = Math.sin((y / h) * Math.PI * 6 + k * 9) * k * w * .14;
        g.drawImage(src, 0, y, w, step + 1, dx, y, w, step + 1);
      }
      g.restore();
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.6));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* A clock wipe with a soft edge. The shape is a sweep, the softness is a
       second pass — a hard-edged one is the slide-deck version of this. */
    radial: function (g, w, h, p, dir) {
      var c = cover(p, dir);
      maskWith(g, w, h, function (mg) {
        mg.fillStyle = '#000';
        mg.beginPath();
        mg.moveTo(w / 2, h / 2);
        mg.arc(w / 2, h / 2, Math.sqrt(w * w + h * h), -Math.PI / 2,
               -Math.PI / 2 + Math.max(0.0001, c) * Math.PI * 2);
        mg.closePath(); mg.fill();
        /* feather: the same wedge again, slightly ahead, at low alpha */
        mg.globalAlpha = .5;
        mg.beginPath();
        mg.moveTo(w / 2, h / 2);
        mg.arc(w / 2, h / 2, Math.sqrt(w * w + h * h), -Math.PI / 2 + Math.max(0.0001, c) * Math.PI * 2,
               -Math.PI / 2 + Math.min(1, c + .06) * Math.PI * 2);
        mg.closePath(); mg.fill();
      });
    },

    /* Swirl. Concentric rings rotated by how far out they are, so the frame
       winds up rather than simply spinning — a spin moves the rectangle, this
       bends it. Drawn as rings because a per-pixel polar warp in JS at 1080p
       is not something to put in a draw loop. */
    swirl: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k < .02) return;
      var src = scratch(3, w, h), sg = src.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
      sg.drawImage(g.canvas, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      var cx = w / 2, cy = h / 2, max = Math.sqrt(cx * cx + cy * cy), rings = 16;
      for (var i = rings; i >= 1; i--) {
        var r = max * (i / rings);
        g.save();
        g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
        g.translate(cx, cy);
        g.rotate(k * 2.1 * (1 - i / rings));
        g.translate(-cx, -cy);
        g.drawImage(src, 0, 0);
        g.restore();
      }
      g.restore();
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.6));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Pixelise out. The blocks grow as it goes, which is the one dissolve that
       reads as digital rather than as film. */
    pixelize: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k > .02) {
        var s = Math.max(.02, 1 - k * .96);
        var sw = Math.max(2, Math.round(w * s)), sh = Math.max(2, Math.round(h * s));
        var t = scratch(3, sw, sh), tg = t.getContext('2d');
        tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, sw, sh);
        tg.imageSmoothingEnabled = true;
        tg.drawImage(g.canvas, 0, 0, sw, sh);
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
        g.imageSmoothingEnabled = false;
        g.drawImage(t, 0, 0, sw, sh, 0, 0, w, h);
        g.imageSmoothingEnabled = true;
        g.restore();
      }
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.5));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Vertical bars that close in sequence, each with a feathered edge. The
       shutter this replaces had hard edges and all the bars moved together. */
    bars: function (g, w, h, p, dir) {
      var c = cover(p, dir), n = 9;
      maskWith(g, w, h, function (mg) {
        for (var i = 0; i < n; i++) {
          /* each bar starts a little after the one before it */
          var local = Math.max(0, Math.min(1, (c - (i / n) * .35) / (1 - .35)));
          var bw = w / n, x = i * bw;
          var gr = mg.createLinearGradient(x, 0, x + bw, 0);
          gr.addColorStop(0, 'rgba(0,0,0,' + local.toFixed(3) + ')');
          gr.addColorStop(1, 'rgba(0,0,0,' + Math.max(0, local - .35).toFixed(3) + ')');
          mg.fillStyle = gr; mg.fillRect(x, 0, bw + 1, h);
        }
      });
    },

    /* Bloom out. The highlights bleed before the frame goes, which is what a
       light-struck cut actually does — a brightness ramp only makes it paler. */
    glow: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k > .02) {
        var src = scratch(3, w, h), sg = src.getContext('2d');
        sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
        sg.filter = 'blur(' + (k * 22 * KK()).toFixed(1) + 'px) brightness(1.5)';
        sg.drawImage(g.canvas, 0, 0);
        sg.filter = 'none';
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'screen';
        g.globalAlpha = Math.min(1, k * 1.3);
        g.drawImage(src, 0, 0);
        g.restore();
      }
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.45));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Handheld shake with the smear that comes with it. The offsets are a
       seeded sine of p, so the same cut shakes the same way every time. */
    shake: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k < .02) return;
      var dx = Math.sin(p * 47) * k * w * .06, dy = Math.cos(p * 39) * k * h * .05;
      var src = scratch(3, w, h), sg = src.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
      sg.drawImage(g.canvas, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      g.drawImage(src, dx, dy);
      g.restore();
      smear(g, w, h, dx * .6, dy * .6, 6);
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.7));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Stretched out of frame. Columns are scaled away from the centre, which
       smears the edges while the middle holds — a scale moves everything
       together and loses that. */
    stretch: function (g, w, h, p, dir) {
      var k = dir === 'out' ? p : 1 - p;
      if (k < .02) return;
      var src = scratch(3, w, h), sg = src.getContext('2d');
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, w, h);
      sg.drawImage(g.canvas, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
      var cols = Math.max(8, Math.round(w / 24));
      for (var i = 0; i < cols; i++) {
        var cw = w / cols, x = i * cw;
        var off = (x + cw / 2 - w / 2) / (w / 2);
        g.drawImage(src, x, 0, cw + 1, h, x + off * k * w * .35, 0, cw + 1, h);
      }
      g.restore();
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.6));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* A circle that opens with a soft rim. The iris already here has a hard
       edge, which is the whole difference between a shape wipe and this. */
    circle: function (g, w, h, p, dir) {
      var c = cover(p, dir);
      var max = Math.sqrt(w * w + h * h) / 2;
      maskWith(g, w, h, function (mg) {
        var r = Math.max(0.001, c) * max * 1.08;
        var gr = mg.createRadialGradient(w / 2, h / 2, Math.max(0, r - max * .22), w / 2, h / 2, r);
        gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
      });
    },

    /* The soft sweep, downwards. Vertical cuts read differently from
       horizontal ones and an editor should have both. */
    rollup: function (g, w, h, p, dir) {
      var c = cover(p, dir), band = 0.3;
      var y0 = -band + c * (1 + band * 2);
      maskWith(g, w, h, function (mg) {
        var gr = mg.createLinearGradient(0, (y0 - band) * h, 0, (y0 + band) * h);
        if (dir === 'out') { gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); }
        else { gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); }
        mg.fillStyle = gr; mg.fillRect(0, 0, w, h);
      });
    },

    /* A one-frame negative at the midpoint. Harsh on purpose, and the only
       one here that is a punctuation mark rather than a blend. */
    invert: function (g, w, h, p, dir) {
      var k = 1 - Math.abs(cover(p, dir) * 2 - 1);      /* peaks halfway */
      if (k > .04) {
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'difference';
        g.globalAlpha = Math.min(1, k * 1.4);
        g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
        g.restore();
      }
      maskWith(g, w, h, function (mg) {
        mg.globalAlpha = Math.max(0, Math.min(1, cover(p, dir) * 1.9));
        mg.fillStyle = '#000'; mg.fillRect(0, 0, w, h);
      });
    },

    /* Grain dissolve. A noise threshold rather than a flat fade, which is how
       film actually goes away and reads far less like an opacity slider. */
    grain: function (g, w, h, p, dir) {
      var c = cover(p, dir);
      maskWith(g, w, h, function (mg) {
        var cell = Math.max(3, Math.round(Math.min(w, h) / 42));
        mg.fillStyle = '#000';
        for (var y = 0; y < h; y += cell) {
          for (var x = 0; x < w; x += cell) {
            var s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
            if ((s - Math.floor(s)) < c) mg.fillRect(x, y, cell, cell);
          }
        }
        /* a soft pass over the top so the squares are not squares */
        mg.globalAlpha = Math.max(0, c - .25);
        mg.fillRect(0, 0, w, h);
      });
    }
  };

  /* The ids above are transitions in their own right, and the renderer asks
     TRANS for a transform for every one of them. These contribute little or no
     movement on purpose: the painter is doing the work, and a slide underneath
     it would put the slide deck back. */
  TRANS.luma     = function () { return { a: 1 }; };
  TRANS.whip     = function (p, d) { var k = d === 'out' ? p : 1 - p;
                     return { a: 1, tx: k * (d === 'out' ? .22 : -.22) }; };
  TRANS.zoomblur = function (p, d) { var k = d === 'out' ? p : 1 - p;
                     return { a: 1, sx: 1 + k * .14, sy: 1 + k * .14 }; };
  TRANS.rgbsplit = function () { return { a: 1 }; };
  TRANS.slices   = function () { return { a: 1 }; };
  TRANS.burn     = function () { return { a: 1 }; };
  TRANS.warp     = function () { return { a: 1 }; };
  TRANS.radial   = function () { return { a: 1 }; };
  TRANS.grain    = function () { return { a: 1 }; };
  TRANS.swirl    = function () { return { a: 1 }; };
  TRANS.pixelize = function () { return { a: 1 }; };
  TRANS.bars     = function () { return { a: 1 }; };
  TRANS.glow     = function () { return { a: 1 }; };
  TRANS.shake    = function () { return { a: 1 }; };
  TRANS.stretch  = function (p, d) { var k = d === 'out' ? p : 1 - p;
                     return { a: 1, sx: 1 + k * .08 }; };
  TRANS.circle   = function () { return { a: 1 }; };
  TRANS.rollup   = function () { return { a: 1 }; };
  TRANS.invert   = function () { return { a: 1 }; };

  function installPainter(ctx, clip, t, act) {
    var fx = clip && clip.effects;
    /* A TRANSITION IS A REASON TO PAINT TOO. This returned early unless an
       effect painter was switched on, so the one call the frame passes
       through was never borrowed during a transition — which is why every
       transition in this file was a transform and nothing else. */
    var tp = act && act.id && TPAINT[act.id] ? act : null;
    if (!activePainters(fx).length && !tp) return;
    var orig = ctx.drawImage, words = clip.kind === 'text';
    ctx.__ncPaint = true;
    ctx.drawImage = function (img, a, b, c, d) {
      delete ctx.drawImage;
      delete ctx.__ncPaint;
      /* Only the four-argument destination form is ours; anything else goes
         straight through rather than being guessed at. */
      if (arguments.length !== 5) return orig.apply(ctx, arguments);
      var W2 = Math.max(1, Math.round(Math.abs(c))), H2 = Math.max(1, Math.round(Math.abs(d)));
      /* NEVER WITHOUT THE EFFECT. Over 4.2 million pixels this used to give up and
         draw the plain picture, and a 3840x2160 or 3440x1440 export is over it:
         the effect was in the preview and not in the file. Up to 4K it is painted
         at full size; past that at 4K, and enlarged. */
      var big = Math.sqrt(8847360 / (W2 * H2));
      if (big < 1) { W2 = Math.max(1, Math.round(W2 * big)); H2 = Math.max(1, Math.round(H2 * big)); }
      /* Whose frame this is, for the settings made for one clip (editor-fx-edit.js).
         The painting happens here, after the hook that was handed the clip is over. */
      var wasClip = window.__ncPaintClip;
      window.__ncPaintClip = fx && fx.ncBar ? Object.assign({}, clip, { ncFx: Object.assign({}, clip.ncFx, fx.ncBar) }) : clip;
      try {
        var off = scratch(0, W2, H2), og = off.getContext('2d');
        og.setTransform(1, 0, 0, 1, 0, 0);
        og.clearRect(0, 0, W2, H2);
        og.filter = ctx.filter || 'none';
        og.drawImage(img, 0, 0, W2, H2);
        og.filter = 'none';
        runPaint(og, W2, H2, fx, t, clip, words);
        /* After the effects, never before: a transition hands over the frame
           as it will actually look, grade and all. Wrapped on its own so a
           transition that throws cannot take the effects down with it. */
        if (tp) {
          try {
            var kept = words && ownColour(tp.id, true) ? copyOf(og, W2, H2) : null;
            paintTransition(og, W2, H2, tp.id, tp.p, tp.dir, tp.rev);
            if (kept) cutTo(og, kept, W2, H2);
          } catch (e) {}
        }
        var keep = ctx.filter;
        ctx.filter = 'none';
        orig.call(ctx, off, a, b, c, d);
        ctx.filter = keep;
      } catch (e) {
        try { orig.apply(ctx, arguments); } catch (e2) {}
      } finally { window.__ncPaintClip = wasClip; }
    };
  }

  /* ==========================================================================
     THE DRAW HOOK
     ==========================================================================
     grade.js is already here. Its function is kept and called first, so the
     colour grade still lands and this composes on top of it instead of
     replacing it — which is what assigning window.__ncGrade without looking
     would have done.

     WHY IT DIVIDES THE ALPHA. By the time this runs the renderer has already
     done `globalAlpha *= m`, where m is the linear fade ramp. For the
     transitions that should not fade — slide, push, wipe, iris, barn, fold,
     checker — that ramp is simply wrong, and m is exactly the p computed
     below, so dividing it back out is exact rather than approximate. Clips
     that carry no transition never reach that line.
     ========================================================================== */
  var prevGrade = typeof window.__ncGrade === 'function' ? window.__ncGrade : null;
  var NEW_FX = ['filmGrain', 'emboss', 'chromaticAberration'];

  /* HOW LONG EACH END MAY TAKE: [in, out] in seconds. A transition is part of
     its clip, so two of them never take longer than the clip lasts; if they
     would, both are shortened by the same share. A 1 second slide on a 0.4
     second clip never arrived, and with one at each end a short clip was never
     whole. */
  window.__ncTrSecs = function (clip) {
    var dur = Math.max(0, clip.duration || 0), i = clip.transitionIn, o = clip.transitionOut;
    i = i && i.duration > 0 ? i.duration : 0; o = o && o.duration > 0 ? o.duration : 0;
    var k = i + o > dur ? dur / (i + o) : 1;
    return [i * k, o * k];
  };
  /* p is how much of the clip is here, after its Timing curve and Delay; raw is
     the same before them, which is the plain fade the editor put on the clip. */
  function activeTransition(clip, playhead) {
    var u = playhead - (clip.start || 0), dur = clip.duration || 0;
    var ti = clip.transitionIn, to = clip.transitionOut;
    if (!(ti && ti.duration > 0) && !(to && to.duration > 0)) return null;
    var L = window.__ncTrSecs(clip), t = null, dir = '', raw = 1;
    if (L[0] > 0 && u >= 0 && u < L[0]) { t = ti; dir = 'in'; raw = u / L[0]; }
    else if (L[1] > 0 && u > dur - L[1] && u <= dur) { t = to; dir = 'out'; raw = (dur - u) / L[1]; }
    if (!t) return null;
    var p = raw;
    try { if (window.NC_FX_EDIT && window.NC_FX_EDIT.shape) p = window.NC_FX_EDIT.shape(t.type, clip, raw, dir); } catch (e) {}
    return { id: t.type, p: p, raw: raw, dir: dir, rev: flipped('t', t.type, clip) };
  }
  /* The fade editor.html puts on a clip before it calls anything here. */
  window.__ncFade = function (clip, t) { var a = activeTransition(clip, t); return a ? a.raw : 1; };

  /* ==========================================================================
     THE CLIP ON THE OTHER SIDE OF THE CUT
     ==========================================================================
     Reported: "The Push transition goes black for a moment" and "Whip pan dips
     to black". Measured on two pictures side by side: Push on the start of the
     second gave six frames of plain black at the cut and then slid in over
     black; Whip pan started from black.

     A transition belongs to one clip and runs inside that clip's own time, so
     by the time the second clip starts arriving the first one is over and
     there is nothing behind it. "Pushes the old frame out of the way" had no
     old frame to push.

     So while a clip is arriving, the clip that ended where it starts is kept
     on screen underneath, standing on its last frame; while a clip is
     leaving, the clip that starts where it ends is underneath on its first.
     For Push the one underneath is moved out as the other moves in.

     WHEN IT IS NOT DONE.
       - The neighbour has a transition of its own on that edge. An end
         transition on one and a start transition on the next was set up as
         "out, then in", and that is what plays.
       - Titles and sounds. Two titles one after the other are not one shot
         becoming another.
       - A video that has not been wound to its first frame yet. Showing
         whatever frame it happens to be sitting on is worse than black.
     ========================================================================== */
  var PUSHES = { push: 1 };
  var paired = {};             /* clip id -> the draw it was last paired with a neighbour in */
  function neighbour(clips, clip, before) {
    var edge = before ? (clip.start || 0) : (clip.start || 0) + (clip.duration || 0);
    for (var i = 0; i < clips.length; i++) {
      var c = clips[i];
      if (c.id === clip.id || c.trackId !== clip.trackId) continue;
      if (Math.abs((before ? (c.start || 0) + (c.duration || 0) : (c.start || 0)) - edge) < .02) return c;
    }
    return null;
  }
  /* Which frame of its file a clip is held on: its last when the next clip is
     arriving over it, its first when the one before is leaving over it. */
  function heldFrame(n, last) {
    var rate = (n.speed && n.speed.rate) || 1;
    return (n.sourceStart || 0) + (last ? Math.max(0, (n.duration || 0) * rate - 1 / 30) : 0);
  }
  /* WOUND TO THAT FRAME BEFORE IT IS NEEDED. A video that is not on screen is
     wherever it was last left, so without this the clip underneath was right
     while playing, missing while scrubbing and missing in the exported file.
     Called for every video that is not playing, in the preview and in an
     export; it does nothing unless that clip is about to be held. */
  window.__ncCue = function (el, clip, t) {
    try {
      if (!el || typeof HTMLVideoElement !== 'function' || !(el instanceof HTMLVideoElement) || el.seeking) return;
      if (clip.speed && clip.speed.freezeFrame) return;
      var st = window.__ncStore && window.__ncStore.getState(); if (!st) return;
      var early = (clip.start || 0) - t, late = t - ((clip.start || 0) + (clip.duration || 0)), last;
      if (early > 0 && early < 1.2) last = false; else if (late >= 0 && late < 1.2) last = true; else return;
      var mine = last ? clip.transitionOut : clip.transitionIn;
      if (mine && mine.duration > 0) return;
      var other = neighbour(st.clips, clip, !last), theirs = other && (last ? other.transitionIn : other.transitionOut);
      if (!theirs || !(theirs.duration > 0)) return;
      var want = heldFrame(clip, last);
      if (Math.abs(el.currentTime - want) > (last ? .2 : .05)) el.currentTime = want;
    } catch (e) {}
  };

  window.__ncHeld = function (clips, track, t, mediaOf, active) {
    if (!active || !active.length || !track || track.kind !== 'video') return null;
    var out = null;
    for (var i = 0; i < active.length; i++) {
      var p = active[i], act = activeTransition(p, t);
      if (!act || !act.id) continue;
      var arriving = act.dir === 'in', n = neighbour(clips, p, arriving);
      if (!n || n.kind === 'text' || n.kind === 'audio') continue;
      var own = arriving ? n.transitionOut : n.transitionIn;
      if (own && own.duration > 0) continue;
      var ht = arriving ? (n.start || 0) + (n.duration || 0) - 1 / 120 : (n.start || 0);
      if (activeTransition(n, ht)) continue;              /* a clip shorter than its own transition */
      try {
        var el = mediaOf ? mediaOf(n) : null;
        if (el && typeof HTMLVideoElement === 'function' && el instanceof HTMLVideoElement) {
          var want = heldFrame(n, arriving);
          if (n.speed && n.speed.freezeFrame) want = el.currentTime;
          if (el.readyState < 2 || el.seeking || Math.abs(el.currentTime - want) > .3) continue;
        }
      } catch (e) { continue; }
      if (PUSHES[act.id]) paired[p.id] = window.__ncDrawN | 0;
      (out = out || []).push({ clip: n, t: ht, act: PUSHES[act.id]
        ? { id: act.id, p: 1 - act.p, dir: arriving ? 'out' : 'in', rev: act.rev, held: true, pair: true } : null });
    }
    return out;
  };

  window.__ncGrade = function (ctx, clip, parts) {
    window.__ncClipNow = clip;          /* editor-3d.js: whose settings the model is drawn with */
    /* A painter armed on the last clip that never got drawn would fire on
       this one. Disarm before anything else. */
    if (ctx && ctx.__ncPaint) { try { delete ctx.drawImage; delete ctx.__ncPaint; } catch (e) {} }
    if (prevGrade) { try { prevGrade(ctx, clip, parts); } catch (e) {} }
    try {
      var store = window.__ncStore;
      if (!store || !clip) return;
      var st = store.getState();
      /* THE FRAME'S OWN TIME, NOT THE PLAYHEAD. The bundle's draw sets
         __ncFrameT to the time it is drawing. In the preview that is the
         playhead; in an export it is the export's clock, and the playhead
         stands still wherever it was left. Reading the playhead here meant
         an export worked out every transition and every moving effect for
         that one moment: with the playhead at the start, a clip with a
         transition on its start was drawn at "0% arrived" — invisible — for
         its whole length. The playhead stays as the fallback for a bundle
         old enough not to set the time. */
      var t = typeof window.__ncFrameT === 'number' && isFinite(window.__ncFrameT)
        ? window.__ncFrameT : (st.playhead || 0);

      /* Take the bundle's duplicate filter back out for anything a painter
         now owns, then arm the painter. */
      var pfx = clip.effects || {};
      for (var pk in BUNDLE_FILTER) {
        if (!(pfx[pk] > 0)) continue;
        var dead = BUNDLE_FILTER[pk](pfx[pk]);
        var at = parts.indexOf(dead);
        if (at > -1) parts.splice(at, 1);
      }
      /* Worked out here rather than inside, because the hook below needs the
         same answer and asking twice is how the two drift apart. */
      var actNow = activeTransition(clip, t);
      /* the clip being held under its neighbour's transition (see above) */
      var heldNow = window.__ncHeldAct;
      if (heldNow && heldNow.clip && heldNow.clip.id === clip.id) actNow = heldNow.act || null;
      else if (actNow && PUSHES[actNow.id] && paired[clip.id] === (window.__ncDrawN | 0)) actNow.pair = true;
      installPainter(ctx, clip, t, actNow);

      /* The two effects that are movement rather than colour. Time-based, so
         they only actually move while the playhead does. */
      var fx = clip.effects || {};
      var mtx = 0, mty = 0, msx = 1, msy = 1;
      for (var k in MOTION) {
        if (!(fx[k] > 0)) continue;
        var m = MOTION[k](fx[k], flipped('e', k, clip) ? mirrored(clip, t) : t);
        mtx += m.tx || 0; mty += m.ty || 0;
        msx *= m.sx == null ? 1 : m.sx; msy *= m.sy == null ? 1 : m.sy;
      }

      /* The three effects that had no filter branch at all. */
      for (var j = 0; j < NEW_FX.length; j++) {
        var key = NEW_FX[j];
        if (fx[key] > 0) parts.push(FX[key](fx[key]));
      }

      var act = actNow;
      /* THE CANVAS, NOT THE PROJECT SETTINGS.
         The draw loop hands the image to drawImage in the preview canvas's own
         units — P is the canvas width, not 1920 — so a translation expressed
         as a fraction of the frame has to be scaled by the same thing. Using
         settings.width made every move about two and a half times too far:
         slide and cube both left the canvas entirely and rendered as identical
         blank frames, which is exactly the bug this was meant to fix. */
      var w = (ctx.canvas && ctx.canvas.width) || (st.settings && st.settings.width) || 1920;
      var h = (ctx.canvas && ctx.canvas.height) || (st.settings && st.settings.height) || 1080;

      if (mtx || mty || msx !== 1 || msy !== 1) {
        ctx.translate(mtx * w, mty * h);
        ctx.scale(msx, msy);
      }
      if (!act || !act.id) return;
      transit(ctx, act, parts, w, h);
    } catch (e) { /* a broken transition must never take the preview down */ }
  };

  /* The movement half of a transition, put on whatever is about to be drawn. */
  function transit(ctx, act, parts, w, h) {
      /* Reversed, the movement runs the other way: see THE REVERSE above. */
      var step = tstep(act.id, act.p, act.rev ? (act.dir === 'out' ? 'in' : 'out') : act.dir);
      /* Two frames pushing each other touch. On its own a Push travels a
         little more than the frame so it is fully gone at the end; as a pair
         that extra showed as a black stripe between the two. */
      if (act.pair && step.tx) step.tx = step.tx / 1.2;
      if (act.rev && step.clip && step.clip.kind !== 'wipe') {
        step.clip = { kind: step.clip.kind, dir: step.clip.dir, p: 1 - Math.max(0, Math.min(1, step.clip.p)), inv: true };
      }
      var pp = Math.max(act.raw == null ? act.p : act.raw, 0.0005);
      /* a held clip has had no fade put on it, so there is none to take off */
      var base = act.held ? ctx.globalAlpha : ctx.globalAlpha / pp;
      ctx.globalAlpha = Math.max(0, Math.min(1, base * step.a));
      var extra = applyStep(ctx, step, w, h);
      for (var i = 0; i < extra.length; i++) parts.push(extra[i]);
  }

  /* ==========================================================================
     TRANSITIONS AND EFFECTS ON WORDS
     ==========================================================================
     Text is drawn with fillText, straight onto the frame, and never passed any
     of the hooks above: whichever of the hundreds of transitions was chosen,
     the words simply faded, and an effect was stored on the clip and did
     nothing at all. Words with a transition or an effect are now drawn onto a
     sheet of their own, the size of the frame, and that sheet goes the way of a
     picture: `look` is the editor's own step that sets the filter and calls
     __ncGrade.

     A picture fills its box and words do not. One that paints colour of its own
     (a glow, a burning edge, grain) would paint it over the video all round the
     letters, so for those the result is cut back to the letters. Which ones
     they are is found by painting on an empty sheet and seeing if it stays empty.
     ========================================================================== */
  var sheets = {}, colours = {};
  function sheet(name, w, h) {
    var c = sheets[name] || (sheets[name] = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    var g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over';
    g.shadowColor = 'transparent'; g.shadowBlur = 0;
    g.clearRect(0, 0, w, h);
    return g;
  }
  function copyOf(g, w, h) { var k = sheet('kept', w, h); k.drawImage(g.canvas, 0, 0); return k.canvas; }
  function cutTo(g, kept, w, h) {
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none';
    g.globalCompositeOperation = 'destination-in'; g.drawImage(kept, 0, 0, w, h); g.restore();
  }
  function ownColour(id, isTr) {
    var key = (isTr ? 't:' : 'e:') + id;
    if (key in colours) return colours[key];
    var out = false;
    function stains(paint) {
      if (out) return;
      var g = sheet('try', 96, 54);
      g.save(); paint(g); g.restore();
      var d = g.getImageData(0, 0, 96, 54).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] > 6) { out = true; break; }
    }
    try {
      [.2, .5, .8].forEach(function (p) {
        if (isTr) ['in', 'out'].forEach(function (dir) { stains(function (g) { paintTransition(g, 96, 54, id, p, dir, false); }); });
        else stains(function (g) { PAINT[id](g, 96, 54, p, p); });
      });
    } catch (e) { out = true; }
    return (colours[key] = out);
  }
  function hasEffect(clip) { var fx = clip.effects; if (fx) for (var k in fx) if (fx[k] > 0) return true; return false; }
  window.__ncText = function (ctx, clip, W, H, u, draw, look) {
    var lg = null, m = null, w, h;
    try {
      if (look && ctx.canvas && (hasEffect(clip) || activeTransition(clip, (clip.start || 0) + u))) {
        w = ctx.canvas.width; h = ctx.canvas.height;
        m = ctx.getTransform();
        lg = sheet('words', w, h);
        lg.save();
        lg.setTransform(m);
        draw(lg, clip, W, H, u);
        lg.restore();
      }
    } catch (e) { lg = null; }
    if (!lg) return draw(ctx, clip, W, H, u);
    ctx.save();
    try {
      ctx.setTransform(1, 0, 0, 1, m.e, m.f);       /* about the middle of the words */
      look(ctx, clip);
      ctx.drawImage(lg.canvas, -m.e, -m.f, w, h);
    } catch (e) {} finally { ctx.restore(); }
  };

  /* ==========================================================================
     WHAT THE THUMBNAILS SHOW
     ==========================================================================
     Your own footage if the project has any, because an effect is only worth
     previewing on the thing it is going to be applied to. The test card is the
     fallback, and it is built rather than shipped as a file: it has to carry
     flat colour, a hard edge, fine repeating detail and a skin-ish tone,
     because blur, sharpen, posterize, halftone and edge-detect all show up as
     nothing at all on a smooth gradient.
     ========================================================================== */
  var source = null, sourceIsAsset = false;

  function testCard() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var g = c.getContext('2d');
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2a2f5e'); sky.addColorStop(1, '#6d4a8f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    /* flat blocks — posterize, invert and grayscale live here */
    var cols = ['#ff5bab', '#ffd23f', '#22d3ee', '#34d399'];
    for (var i = 0; i < 4; i++) { g.fillStyle = cols[i]; g.fillRect(10 + i * 34, 12, 28, 28); }
    /* fine stripes — blur, sharpen, halftone and dots need something to bite on */
    for (var x = 0; x < W; x += 6) { g.fillStyle = x % 12 ? '#ffffff22' : '#00000033'; g.fillRect(x, 52, 3, 34); }
    /* a hard high-contrast edge — edge detect and emboss */
    g.fillStyle = '#0b0e16'; g.fillRect(0, 96, W, H - 96);
    g.fillStyle = '#f5f7fb'; g.beginPath(); g.moveTo(0, 96); g.lineTo(W, 130); g.lineTo(W, 96); g.closePath(); g.fill();
    /* a warm oval, so skin tones and hue shifts read */
    g.fillStyle = '#e8b48c'; g.beginPath(); g.ellipse(W * .74, H * .68, 30, 36, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0b0e16'; g.beginPath(); g.ellipse(W * .70, H * .63, 3.4, 4.4, 0, 0, Math.PI * 2);
    g.ellipse(W * .79, H * .63, 3.4, 4.4, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#0b0e16'; g.lineWidth = 2.2; g.beginPath(); g.arc(W * .745, H * .70, 11, .2, Math.PI - .2); g.stroke();
    g.fillStyle = '#ffffffcc'; g.font = 'bold 15px system-ui,sans-serif';
    g.fillText('NovaClip', 12, H - 16);
    return c;
  }

  function pickSource() {
    var fallback = testCard();
    source = fallback; sourceIsAsset = false;
    try {
      var st = window.__ncStore && window.__ncStore.getState();
      if (!st) return;
      var asset = (st.assets || []).filter(function (a) {
        return a && a.url && (a.kind === 'image' || a.kind === 'video');
      })[0];
      if (!asset) return;
      if (asset.kind === 'image') {
        var im = new Image();
        im.crossOrigin = 'anonymous';
        im.onload = function () { source = im; sourceIsAsset = true; paintAll(); };
        im.src = asset.url;
      } else {
        var v = document.createElement('video');
        v.crossOrigin = 'anonymous'; v.muted = true; v.preload = 'metadata';
        v.onloadeddata = function () {
          try {
            var c = document.createElement('canvas');
            c.width = W; c.height = H;
            c.getContext('2d').drawImage(v, 0, 0, W, H);
            source = c; sourceIsAsset = true; paintAll();
          } catch (e) {}
        };
        /* One second in, not frame zero: a lot of clips open on black. */
        v.onloadedmetadata = function () { try { v.currentTime = Math.min(1, (v.duration || 2) / 3); } catch (e) {} };
        v.src = asset.url;
      }
    } catch (e) {}
  }

  function drawSource(ctx, w, h) {
    if (!source) return;
    try { ctx.drawImage(source, -w / 2, -h / 2, w, h); } catch (e) {}
  }

  /* ==========================================================================
     ONE TICKER FOR EVERY THUMBNAIL ON SCREEN
     ==========================================================================
     Thirty-six effect tiles and twenty-six transition tiles, each with its own
     requestAnimationFrame, is sixty-two loops running in a panel where at most
     eight are visible. One ticker walks a set instead, tiles add themselves
     only while they are both on screen and actually animating, and when the
     set empties the loop stops rather than spinning on an empty list.
     ========================================================================== */
  var live = new Set(), raf = 0;
  function tick() {
    raf = 0;
    live.forEach(function (fn) { try { fn(); } catch (e) {} });
    if (live.size) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && live.size) raf = requestAnimationFrame(tick); }

  var reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  var seen = new WeakSet();
  var onScreen = null;
  try {
    onScreen = new IntersectionObserver(function (rows) {
      rows.forEach(function (r) {
        var t = r.target.__ncFx;
        if (!t) return;
        t.visible = r.isIntersecting;
        if (!r.isIntersecting) { live.delete(t.step); }
        else { t.paint(); }
      });
    }, { rootMargin: '120px' });
  } catch (e) {}

  function paintAll() {
    document.querySelectorAll('canvas.nc-fx-prev').forEach(function (c) {
      if (c.__ncFx) { try { c.__ncFx.paint(); } catch (e) {} }
    });
  }

  function makeCanvas(cls) {
    var c = document.createElement('canvas');
    c.className = 'nc-fx-prev ' + (cls || '');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(160 * dpr); c.height = Math.round(90 * dpr);
    c.style.width = '100%'; c.style.height = 'auto'; c.style.display = 'block';
    c.style.borderRadius = '8px'; c.style.background = '#0b0e16';
    return c;
  }


  /* Claiming a tile, and clearing whatever got there first.

     studio-kit.js decorates named cards all over the editor with a little
     animated sample, and it reaches these two panels too. It runs first — it
     is earlier in the defer chain — so on the opening pass it can land a
     thumbnail in a tile a moment before this file gets to it. The class is
     what tells it to leave the tile alone from then on; removing any .nckit-fx
     already inside is what settles the race that happened before the class
     existed. */
  function claim(tile) {
    tile.classList.add('nc-fx-tile');
    try {
      tile.querySelectorAll('.nckit-fx').forEach(function (n) { n.remove(); });
      tile.querySelectorAll('[data-nckit]').forEach(function (n) { n.removeAttribute('data-nckit'); });
    } catch (e) {}
  }

  /* ---- an effect thumbnail ------------------------------------------------ */
  function attachEffect(tile, key, name) {
    if (seen.has(tile)) return;
    seen.add(tile);
    claim(tile);
    var c = makeCanvas('nc-fx-effect');
    var slider = tile.querySelector('input[type=range]');
    var head = tile.firstElementChild;
    if (head && head.nextSibling) tile.insertBefore(c, head.nextSibling); else tile.appendChild(c);
    c.style.marginBottom = '6px';

    var g = c.getContext('2d');
    var hovering = false, demoT = 0;

    /* AT ZERO IT SHOWS THE EFFECT ANYWAY, AND SAYS SO.
       The first version drew the tile at the slider's real value, which is
       exact and was useless: every one of the thirty-six sits at 0% until you
       touch it, so the panel opened as thirty-six identical thumbnails and
       answered none of the question it was built to answer. An untouched tile
       demonstrates itself at 80% instead, with the word "preview" in the
       corner so it cannot be mistaken for a setting — the slider underneath
       still reads 0%, and the moment you move it the tile switches to your
       real value and the label goes. */
    var DEMO = .8;
    function demoing() { return !(Number(slider && slider.value) > 0); }
    function value() {
      if (hovering) return .9;
      var v = slider ? Number(slider.value) : 0;
      return (isFinite(v) && v > 0) ? v : DEMO;
    }

    function paint() {
      var w = c.width, h = c.height;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      var v = value();
      var extra = '';
      if (MOTION[key] && v > 0) {
        var m = MOTION[key](v, demoT);
        g.translate((m.tx || 0) * w, (m.ty || 0) * h);
        g.scale(m.sx == null ? 1 : m.sx, m.sy == null ? 1 : m.sy);
      }
      var f = filterFor(key, v);
      g.filter = (f + extra).trim() || 'none';
      drawSource(g, w, h);
      g.restore();
      g.filter = 'none';
      /* The drawn effects, run on the tile exactly as they run on the frame.
         One object with one key in it, so only this tile's own effect fires. */
      if (PAINT[key] && v > 0) {
        var one = {}; one[key] = v;
        g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
        runPaint(g, w, h, one, demoT);
        g.restore();
      }
      if (demoing() && !hovering) {
        var fs = Math.round(h * .13);
        g.font = '600 ' + fs + 'px system-ui,sans-serif';
        g.textBaseline = 'bottom';
        var pad = Math.round(h * .06), tw = g.measureText('preview').width;
        g.fillStyle = 'rgba(8,10,18,.62)';
        g.fillRect(pad - 3, h - pad - fs - 2, tw + 8, fs + 5);
        g.fillStyle = 'rgba(255,255,255,.82)';
        g.fillText('preview', pad + 1, h - pad);
      }
    }

    function step() { demoT += 1 / 60; paint(); }

    c.__ncFx = { paint: paint, step: step, visible: true };
    /* Only the two moving effects need a loop, and only while they are set. */
    function retune() {
      /* wave travels with the playhead, so its tile has to tick like the two
         motion effects do; the other painters are still pictures. */
      var wants = !reduced && (MOTION[key] || key === 'wave') && value() > 0;
      if (wants) { live.add(step); wake(); } else { live.delete(step); paint(); }
    }
    if (slider) slider.addEventListener('input', retune);
    tile.addEventListener('pointerenter', function () { hovering = true; retune(); });
    tile.addEventListener('pointerleave', function () { hovering = false; retune(); });
    /* No hover on a phone, so a tap on the thumbnail does the same thing. */
    c.addEventListener('click', function () {
      hovering = !hovering; retune();
      if (hovering) setTimeout(function () { hovering = false; retune(); }, 1400);
    });
    if (onScreen) onScreen.observe(c);
    retune();
    c.title = name;
  }

  /* ---- a transition thumbnail --------------------------------------------- */
  function attachTransition(tile, id, name) {
    if (seen.has(tile)) return;
    seen.add(tile);
    claim(tile);
    /* The icon box is 64px of gradient with a line icon in the middle. That is
       the space the preview wants, and the icon is what the preview replaces. */
    var box = tile.firstElementChild;
    var c = makeCanvas('nc-fx-trans');
    if (box && /h-16/.test(box.className || '')) {
      box.innerHTML = '';
      box.style.padding = '0';
      box.style.height = 'auto';
      box.appendChild(c);
    } else {
      tile.insertBefore(c, tile.firstChild);
    }

    var g = c.getContext('2d');
    var playing = false, p = .5, t0 = 0;

    function paint() {
      var w = c.width, h = c.height;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.save();
      g.translate(w / 2, h / 2);
      var s = stepFor(id, p, 'in');
      g.globalAlpha = s.a;
      var parts = applyStep(g, s, w, h);
      g.filter = parts.length ? parts.join(' ') : 'none';
      drawSource(g, w, h);
      g.restore();
      g.filter = 'none';
      g.globalAlpha = 1;
    }

    function step() {
      var now = performance.now();
      /* 1.1s of movement then a beat holding the finished frame, so you can
         see where it lands instead of it snapping straight back to the start. */
      var cycle = (now - t0) % 1600;
      p = cycle < 1100 ? cycle / 1100 : 1;
      paint();
    }

    c.__ncFx = { paint: paint, step: step, visible: true };

    function play() {
      if (reduced) return;
      playing = true; t0 = performance.now();
      live.add(step); wake();
    }
    function stop() {
      playing = false; live.delete(step); p = .5; paint();
    }
    tile.addEventListener('pointerenter', play);
    tile.addEventListener('pointerleave', stop);
    c.addEventListener('click', function (e) {
      e.stopPropagation();
      if (playing) { stop(); return; }
      play();
      setTimeout(function () { if (playing) stop(); }, 3400);
    });
    if (onScreen) onScreen.observe(c);
    paint();
    c.style.cursor = 'pointer';
    c.title = name;
  }

  /* ==========================================================================
     FINDING THE TILES
     ==========================================================================
     The panels are React, rebuilt whenever the selection changes, and this
     file cannot reach the component. So it watches for them and matches tiles
     by the only stable thing on screen — the label each one prints. An
     unrecognised label is left exactly as it was rather than guessed at.
     ========================================================================== */
  function panelTitled(word) {
    var h = [...document.querySelectorAll('h2')].filter(function (x) {
      return (window.ncEn ? window.ncEn(x) : (x.textContent || '')).trim() === word;
    })[0];
    return h ? h.closest('div.flex.h-full.flex-col') || h.parentElement.parentElement : null;
  }

  function scan() {
    hookStore();
    if (!source) return;

    var ep = panelTitled('Effects');
    if (ep) {
      ep.querySelectorAll('input[type=range]').forEach(function (r) {
        var tile = r.closest('div.rounded-xl');
        if (!tile || seen.has(tile)) return;
        var label = tile.querySelector('span.text-\\[11px\\]') ||
                    [...tile.querySelectorAll('span')].filter(function (s) { return (s.textContent || '').trim(); }).pop();
        var name = label ? (label.textContent || '').trim() : '';
        var key = FX_NAMES[name];
        /* Brightness, Contrast, Saturation and Hue are the Color Adjust group
           below, which is a different list with a different range and no store
           binding. Not ours; left alone. */
        if (!key) return;
        attachEffect(tile, key, name);
      });
    }

    var tp = panelTitled('Transitions');
    if (tp) {
      tp.querySelectorAll('div.group').forEach(function (tile) {
        if (seen.has(tile)) return;
        var label = tile.querySelector('span.text-\\[11px\\]') ||
                    [...tile.querySelectorAll('span')].filter(function (s) { return (s.textContent || '').trim(); })[0];
        var name = label ? (label.textContent || '').trim() : '';
        var id = TRANS_NAMES[name];
        if (!id) return;
        attachTransition(tile, id, name);
      });
    }
  }

  var booted = false;
  function boot() {
    scan();
    if (booted) return;
    booted = true;
    pickSource();
    try {
      new MutationObserver(function () { scan(); }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
  }

  /* THE STORE DOES NOT EXIST YET WHEN THIS FILE RUNS.
     React mounts after it, and window.__ncStore is set inside that mount — so
     subscribing at boot threw, the catch swallowed it, and the subscription
     was never made. The thumbnails stayed on the test card even once the
     project had footage in it, which is the one case they exist for. Tried
     from scan() instead, which runs on every mutation, and latched once it
     takes. */
  var subscribed = false;
  function hookStore() {
    if (subscribed || !window.__ncStore || !window.__ncStore.subscribe) return;
    try {
      var had = -1;
      window.__ncStore.subscribe(function () {
        var n = (window.__ncStore.getState().assets || []).length;
        if (n !== had) { had = n; if (!sourceIsAsset && n) pickSource(); }
      });
      subscribed = true;
      if (!sourceIsAsset && (window.__ncStore.getState().assets || []).length) pickSource();
    } catch (e) {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  /* The editor mounts React after this file runs, so one late sweep catches
     the first render even if the observer above missed it. */
  setTimeout(boot, 1500);

  window.NC_FX = { FX: FX, TRANS: TRANS, MOTION: MOTION, PAINT: PAINT, TPAINT: TPAINT, stepFor: stepFor, tstep: tstep,
                   filterFor: filterFor, applyStep: applyStep, runPaint: runPaint, scan: scan,
                   flipped: flipped, setFlip: setFlip, paintTransition: paintTransition, isMask: isMask,
                   _inverted: function (id, dir) { return [paintInverted(id, dir), stepInverted(id, dir)]; } };
})();
