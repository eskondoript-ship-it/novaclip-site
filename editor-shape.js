/* ============================================================================
   NOVACLIP — THE CONTROLS THAT DID NOTHING                  editor-shape.js
   ============================================================================
   The right-hand column has always offered, for any clip:

       Anchor X / Anchor Y        Crop T / B / L / R       Corner Radius
       Skew X / Skew Y            Perspective              Blend Mode (12)
       Chroma Key: Enable Green Screen, Key colour, Tolerance, Softness,
                   Edge Feather, Spill Suppression

   and the code that draws a clip read none of them. Found by setting every
   property a clip has, one at a time, and comparing the preview before and
   after (scratchpad/hunt4/dead.mjs): all of the above left every pixel where
   it was. This file is what they do now. The draw code in editor.html calls
   in here at five places and carries on unchanged if this file is missing.

     ANCHOR      the point the clip turns and grows about. 0.5 / 0.5 is the
                 middle, as before. Moving it does not move a clip that is
                 not turned or scaled; it changes what turning and scaling
                 do from then on.
     SKEW        a slant, in degrees, after the rotation.
     CROP        cuts in from each edge by a fraction of the picture. The
                 picture is not rescaled: what is left stays where it was.
     CORNER      rounds the corners of what is left. 100 is as round as it
     RADIUS      goes — a square picture becomes a circle — so it reads as a
                 percentage, and the label in editor.html now says so.
     BLEND       how the clip is mixed with what is under it.
     PERSPECTIVE leans the clip back like a page on a table. It is drawn by
                 editor-plane.js, which already tilts clips in 3D; that file
                 reads the slider.
     GREEN       every pixel near the key colour becomes see-through. "Near"
     SCREEN      is measured on colour alone, not brightness, so a screen lit
                 unevenly still goes. Softness is how gradual the edge of
                 "near" is, Edge Feather eats a soft border inwards, Spill
                 Suppression takes the green cast off what is left.

   A picture or a video has all of them. A title has anchor, skew, blend and
   perspective; cropping letters is not a thing anybody asked for.

   GOES WITH editor.html (the five calls, and the "%" on Corner Radius) and
   editor-plane.js (blend for a tilted or styled clip, and Perspective).
   NEW FILE: it is in sw.js SHELL.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__ncShape) return;

  function num(v, d) { v = +v; return isFinite(v) ? v : (d || 0); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---- anchor --------------------------------------------------------------
     Returns how far, in canvas pixels, the anchor is from the clip's middle,
     or null when it IS the middle. `el` is the clip's picture or video; a
     title has none and is measured the way it is drawn. */
  var mctx = null, textSize = { key: '', w: 0, h: 0 };
  function natural(clip, el, cw, ch) {
    if (clip.kind === 'text') {
      var x = clip.text || {}, K = window.__ncK || 1;
      var tr0 = clip.transform || {}, kfx = clip.keyframes && clip.keyframes.positionX;
      var key = [x.content, x.fontWeight, x.fontSize, x.fontFamily, x.lineHeight, x.uppercase,
                 tr0.scale, tr0.stretchX, Math.round(cw / K), kfx ? kfx.length : 0].join('|');
      if (textSize.key !== key) {
        mctx = mctx || document.createElement('canvas').getContext('2d');
        mctx.font = (x.fontWeight || 700) + ' ' + (x.fontSize || 96) + 'px ' + (x.fontFamily || 'Inter') + ', sans-serif';
        var lines = String(x.content || '').split(/\\n|\n/), mw = 0;
        /* the same line breaks the picture uses (editor-core.js, rule 25) */
        if (window.__ncWrapText) lines = window.__ncWrapText(mctx, clip, lines, cw / K);
        for (var i = 0; i < lines.length; i++) mw = Math.max(mw, mctx.measureText(x.uppercase ? lines[i].toUpperCase() : lines[i]).width);
        textSize = { key: key, w: mw, h: (x.fontSize || 96) * (x.lineHeight || 1.2) * lines.length };
      }
      return [textSize.w * K, textSize.h * K];
    }
    if (!el) return null;
    var d = el.videoWidth || el.naturalWidth || 0, h = el.videoHeight || el.naturalHeight || 0;
    if (el instanceof HTMLVideoElement && !d) { d = 1920; h = 1080; }
    if (!d || !h) return null;
    var f = Math.min(cw / d, ch / h);
    return [d * f, h * f];
  }
  function anchor(clip, el, cw, ch) {
    var t = clip.transform || {};
    var ax = t.anchorX == null ? .5 : num(t.anchorX, .5), ay = t.anchorY == null ? .5 : num(t.anchorY, .5);
    if (Math.abs(ax - .5) < 1e-4 && Math.abs(ay - .5) < 1e-4) return null;
    var n = natural(clip, el, cw, ch);
    if (!n) return null;
    return [(ax - .5) * n[0], (ay - .5) * n[1]];
  }

  function skew(ctx, clip) {
    var t = clip.transform || {}, sx = num(t.skewX), sy = num(t.skewY);
    if (!sx && !sy) return;
    ctx.transform(1, Math.tan(clamp(sy, -80, 80) * Math.PI / 180), Math.tan(clamp(sx, -80, 80) * Math.PI / 180), 1, 0, 0);
  }

  /* ---- blend ---------------------------------------------------------------
     A clip that editor-plane.js is drawing into a spare canvas is mixed when
     that canvas is laid into the frame, not here: mixing it with an empty
     canvas would be mixing it with nothing. */
  var BLEND = { 'normal': 'source-over', 'multiply': 1, 'screen': 1, 'overlay': 1, 'darken': 1, 'lighten': 1, 'color-dodge': 1,
                'color-burn': 1, 'hard-light': 1, 'soft-light': 1, 'difference': 1, 'exclusion': 1 };
  function blendOf(clip) {
    var b = clip && clip.transform && clip.transform.blendMode;
    if (!b || b === 'normal' || !BLEND[b]) return 'source-over';
    return b;
  }
  function blend(ctx, clip) {
    if (ctx.__ncLayer) return;
    var b = blendOf(clip);
    if (b !== 'source-over') ctx.globalCompositeOperation = b;
  }

  /* The clip's middle on the canvas, for editor-plane.js to turn it about. */
  function centre(ctx) {
    if (!ctx.__ncLayer) return;
    try { var m = ctx.getTransform(); ctx.__ncCentre = [m.e, m.f]; } catch (e) {}
  }

  /* ---- crop and corners ---------------------------------------------------- */
  function clip(ctx, c, P, I) {
    var t = c.transform || {}, cr = t.crop || {}, rad = clamp(num(t.cornerRadius), 0, 100);
    var l = clamp(num(cr.left), 0, 1), r = clamp(num(cr.right), 0, 1), top = clamp(num(cr.top), 0, 1), bot = clamp(num(cr.bottom), 0, 1);
    if (!l && !r && !top && !bot && !rad) return;
    var w = Math.max(0, P * (1 - l - r)), h = Math.max(0, I * (1 - top - bot)), x = -P / 2 + P * l, y = -I / 2 + I * top;
    ctx.beginPath();
    var rr = rad / 100 * Math.min(w, h) / 2;
    if (rr > .01 && ctx.roundRect) ctx.roundRect(x, y, w, h, rr); else ctx.rect(x, y, w, h);
    ctx.clip();
  }

  /* ---- green screen --------------------------------------------------------
     One small canvas per clip, at the size the clip is being drawn (never
     more than its own pixels), keyed once per picture: a paused video and a
     still picture are not keyed again on every redraw. */
  var keyed = {}, keyTick = 0, KEY_MAX = 8, stats = { keyed: 0, reused: 0, ms: 0, error: '' };
  function rgb(hex) {
    var h = String(hex || '#00ff00').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16); if (!isFinite(n)) n = 0x00ff00;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var alphaBuf = null, tmpBuf = null;
  function key(d, w, h, ck) {
    var k = rgb(ck.keyColor), n = w * h, i, p;
    var kcb = -0.169 * k[0] - 0.331 * k[1] + 0.5 * k[2], kcr = 0.5 * k[0] - 0.419 * k[1] - 0.081 * k[2];
    var tol = clamp(num(ck.tolerance, .4), 0, 1) * 0.85 * 255, soft = (0.02 + clamp(num(ck.softness, .1), 0, 1) * 0.3) * 255;
    var spill = clamp(num(ck.spillSuppression), 0, 1), feather = clamp(num(ck.edgeFeather), 0, 1);
    var dom = k[1] >= k[0] && k[1] >= k[2] ? 1 : (k[2] >= k[0] ? 2 : 0), o1 = (dom + 1) % 3, o2 = (dom + 2) % 3;
    if (!alphaBuf || alphaBuf.length !== n) { alphaBuf = new Uint8Array(n); tmpBuf = new Uint8Array(n); }
    var A = alphaBuf, tol2 = tol * tol, hi = tol + soft, hi2 = hi * hi;
    for (i = 0, p = 0; i < n; i++, p += 4) {
      var r = d[p], g = d[p + 1], b = d[p + 2];
      var cb = -0.169 * r - 0.331 * g + 0.5 * b - kcb, cr = 0.5 * r - 0.419 * g - 0.081 * b - kcr, dd = cb * cb + cr * cr;
      A[i] = dd <= tol2 ? 0 : dd >= hi2 ? 255 : ((Math.sqrt(dd) - tol) / soft * 255) | 0;
      if (spill > 0 && A[i]) {
        /* the key's own channel may not stand above the other two */
        var cap = Math.max(d[p + o1], d[p + o2]), over = d[p + dom] - cap;
        if (over > 0) d[p + dom] = cap + over * (1 - spill);
      }
    }
    if (feather > 0) {
      /* a blur of the mask, kept only where it is LOWER: the edge softens
         inwards and what was keyed out stays out */
      var rad = Math.max(1, Math.round(feather * 3 * w / 960)), T = tmpBuf, x, y, s, win = rad * 2 + 1;
      for (y = 0; y < h; y++) {
        var row = y * w; s = 0;
        for (x = -rad; x <= rad; x++) s += A[row + clamp(x, 0, w - 1)];
        for (x = 0; x < w; x++) { T[row + x] = (s / win) | 0; s += A[row + Math.min(w - 1, x + rad + 1)] - A[row + Math.max(0, x - rad)]; }
      }
      for (x = 0; x < w; x++) {
        s = 0;
        for (y = -rad; y <= rad; y++) s += T[clamp(y, 0, h - 1) * w + x];
        for (y = 0; y < h; y++) { var v = (s / win) | 0, at = y * w + x; if (v < A[at]) A[at] = v; s += T[Math.min(h - 1, y + rad + 1) * w + x] - T[Math.max(0, y - rad) * w + x]; }
      }
    }
    for (i = 0, p = 3; i < n; i++, p += 4) if (A[i] < 255) d[p] = (d[p] * A[i] / 255) | 0;
  }
  function source(el, c, P, I, ctx) {
    var ck = c && c.chromaKey;
    if (!ck || !ck.enabled || !el) return el;
    try {
      var nw = el.videoWidth || el.naturalWidth || el.width || 0, nh = el.videoHeight || el.naturalHeight || el.height || 0;
      if (!nw || !nh) return el;
      var m = ctx.getTransform(), sx = Math.hypot(m.a, m.b) || 1, sy = Math.hypot(m.c, m.d) || 1;
      var w = Math.max(2, Math.min(nw, 1920, Math.round(Math.abs(P) * sx))), h = Math.max(2, Math.round(w * nh / nw));
      var dec = el.__ncDec, pic = dec && dec.shown && !dec.dead ? 'g' + dec.gen : (el instanceof HTMLVideoElement ? 't' + el.currentTime : 'still');
      var stamp = [pic, el.src || '', w, h, ck.keyColor, ck.tolerance, ck.softness, ck.edgeFeather, ck.spillSuppression].join('|');
      var k = keyed[c.id];
      if (!k) {
        k = keyed[c.id] = { canvas: document.createElement('canvas'), stamp: '', used: keyTick + 1 };
        var ids = Object.keys(keyed);
        if (ids.length > KEY_MAX) {
          ids.sort(function (a, b) { return keyed[a].used - keyed[b].used; });
          for (var i = 0; i < ids.length - KEY_MAX; i++) if (ids[i] !== c.id) { try { keyed[ids[i]].canvas.width = 0; } catch (e) {} delete keyed[ids[i]]; }
        }
      }
      k.used = ++keyTick;
      if (k.stamp === stamp) { stats.reused++; return k.canvas; }
      var t0 = performance.now(), cv = k.canvas;
      if (cv.width !== w) cv.width = w;
      if (cv.height !== h) cv.height = h;
      var g = cv.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, w, h);
      g.drawImage(el, 0, 0, w, h);                         /* through the patched drawImage, so an export's decoded frame is the one keyed */
      var img = g.getImageData(0, 0, w, h);
      key(img.data, w, h, ck);
      g.putImageData(img, 0, 0);
      /* A video that is still finding its place hands over the picture it
         had before. That is keyed (something has to be drawn) but not kept:
         kept, it would stay on screen after the right picture arrived,
         because the time it is stamped with is already the new one. */
      var settling = el instanceof HTMLVideoElement && !(dec && dec.shown && !dec.dead) && (el.seeking || el.readyState < 2);
      k.stamp = settling ? '' : stamp; stats.keyed++; stats.ms = performance.now() - t0; stats.error = '';
      return cv;
    } catch (e) { stats.error = String(e && e.message || e); return el; }
  }

  window.__ncShape = { anchor: anchor, skew: skew, blend: blend, blendOf: blendOf, centre: centre, clip: clip, source: source,
                       natural: natural, stats: stats, _key: key };
})();
