/* NOVACLIP — ANY CLIP, IN 3D SPACE
 * ===========================================================================
 * Asked for with an edit as the example ("u see the 3d models and stuff in
 * the video add features that can be made") and then made general: "i dont
 * want it from the video i want general i want to be able to make 3d videos
 * like that, that was just an example".
 *
 * What makes those videos read as 3D is not the models — it is that the
 * PICTURES are in space: a clip tilted back like a sign, a title swinging on
 * its middle, a photo flipping over to the next one, a card turning as the
 * camera goes round it. The editor could put a 3D model on the video and
 * could not tilt a video.
 *
 * WHAT THIS DOES
 * A clip can have two more numbers, a turn (left-right, about its upright
 * axis) and a tilt (forwards-back): `clip.nc3 = { ry, rx }` for a pose that
 * holds, and ordinary keyframes named rotY / rotX for one that moves — which
 * is what the 3D moves in editor-moves.js write. With either present, the
 * clip is drawn as a flat surface standing in space and seen in perspective:
 * the far edge is smaller than the near one.
 *
 * IT WORKS FOR EVERYTHING BECAUSE IT TOUCHES NOTHING. The clip is not drawn
 * differently. The bundle's own draw for it — picture, crop, colour, every
 * effect, every transition, text — runs exactly as it always does, into a
 * spare canvas the size of the frame instead of into the frame. That canvas
 * is then laid into the frame as the tilted surface. So text tilts, a clip
 * with rain on it tilts with its rain, a 3D model's picture tilts, and
 * nothing about any of them had to learn what 3D is.
 *
 * HOW A FLAT CANVAS IS DRAWN IN PERSPECTIVE WITH A 2D CONTEXT
 * A 2D canvas can stretch a picture but cannot draw it in perspective. It
 * does not need to: turned about its upright axis, every upright line of a
 * picture is still upright, only moved and resized. So the picture is drawn
 * as thin upright strips, each a plain stretched copy. See strips() for why
 * it is not triangles, which is what it was first and what stalled exports.
 *
 * WHAT IT COSTS, AND WHEN
 * Nothing at all for a clip that is not turned: one comparison and out.
 * For one that is: the picture drawn twice instead of once — once into the
 * spare canvas, once as strips (three times when it is turned AND tilted).
 *
 * WHAT IT DOES NOT DO
 * - No depth between clips. Each is its own surface; lanes still decide what
 *   is in front. Two tilted clips do not cut through each other.
 * - A clip's blend mode applies inside its own surface, not to the frame.
 * - The outline on the preview (editor-move.js) stays flat.
 *
 * GOES WITH editor.html — the one-line wrapper round the bundle's clip draw
 * that calls window.__ncPlane — and editor-moves.js, which is where the 3D
 * moves and the Turn/Tilt sliders are. New file: it is in sw.js SHELL.
 * ======================================================================== */
(function () {
  'use strict';
  if (window.NC_PLANE) return;

  var CAMERA = 1.35;             /* camera distance, in frame-lengths: smaller is a wider lens */
  var depth = 0;
  var stats = { frames: 0, last: null };

  function valueAt(list, t, dflt) {
    var va = window.NC_MOVES && window.NC_MOVES._valueAt;
    if (va) return va(list, t, dflt);
    return list && list.length ? list[0].value : dflt;
  }
  function pose(clip, u) {
    var k = clip.keyframes || {}, s = clip.nc3 || {};
    var ry = k.rotY && k.rotY.length ? valueAt(k.rotY, u, s.ry || 0) : (s.ry || 0);
    var rx = k.rotX && k.rotX.length ? valueAt(k.rotX, u, s.rx || 0) : (s.rx || 0);
    return { ry: +ry || 0, rx: (+rx || 0) - lean(clip) };          /* minus: the top edge goes away from you */
  }
  /* PERSPECTIVE, the slider in the Transform panel (0 to 1), had no code
     behind it. It leans the clip back, like a page lying on a table seen
     from the near edge: all the way is LEAN_MAX degrees. */
  var LEAN_MAX = 55;
  function lean(clip) {
    var v = clip && clip.transform && +clip.transform.perspective;
    return v > 0 && isFinite(v) ? Math.min(1, v) * LEAN_MAX : 0;
  }
  function has3(clip) {
    var k = clip && clip.keyframes, s = clip && clip.nc3;
    return !!((s && (s.rx || s.ry)) || (k && ((k.rotX && k.rotX.length) || (k.rotY && k.rotY.length))) || lean(clip));
  }

  /* ONE CANVAS PER CLIP, PER FRAME, PER SIZE — NEVER SHARED.
     There used to be one spare canvas, used by every clip in turn, and
     resized whenever the preview (one size) and an export (another) took
     turns with it. Both were costly in a way that only showed in an export
     with two such clips on screen: a tilted video beside a title with a long
     shadow made 18 frames in a minute, where either alone took 20 seconds.
     A canvas that has been drawn FROM and is then drawn ON again has to be
     copied first, because the earlier drawing still needs the old picture;
     and a canvas whose size changes is thrown away and made again. So each
     clip in a frame gets its own (the first clip drawn takes slot 0, the
     next slot 1), at each size it is asked for, and they are kept from one
     frame to the next. The least recently used are let go past POOL_MAX. */
  var pool = {}, poolTick = 0, POOL_MAX = 24, curSlot = 0, slotDraw = -1, slotNext = 0;
  function nextSlot() {
    var n = window.__ncDrawN | 0;
    if (n !== slotDraw) { slotDraw = n; slotNext = 0; }
    return slotNext++;
  }
  function canvasFor(name, w, h) {
    var key = name + '.' + curSlot + '@' + w + 'x' + h, c = pool[key];
    if (!c) {
      c = pool[key] = document.createElement('canvas'); c.width = w; c.height = h;
      /* NEVER ONE THIS FRAME IS USING. The new one had no time on it yet, so it
         was always the least recently used: past the limit, every canvas made was
         emptied in the line after it was made, and the clip it was for was drawn
         on nothing. Changing the preview's size a few times was enough. */
      c.__ncUsed = ++poolTick; c.__ncFrame = window.__ncDrawN | 0;
      var keys = Object.keys(pool);
      if (keys.length > POOL_MAX) {
        keys = keys.filter(function (k) { return pool[k].__ncFrame !== c.__ncFrame; });
        keys.sort(function (x, y) { return (pool[x].__ncUsed || 0) - (pool[y].__ncUsed || 0); });
        for (var i = 0, over = Object.keys(pool).length - POOL_MAX; i < over && i < keys.length; i++) { try { pool[keys[i]].width = pool[keys[i]].height = 0; } catch (e) {} delete pool[keys[i]]; }
      }
    }
    c.__ncUsed = ++poolTick; c.__ncFrame = window.__ncDrawN | 0;
    return c;
  }
  function layer(w, h) {
    var c = canvasFor('layer' + depth, w, h);
    var g = c.getContext('2d');
    /* A clip that threw while it was being drawn here left its saved states
       behind (editor-core.js, 8). Counted, so they can be let go. */
    try { if (window.__ncCountCtx) { window.__ncCountCtx(g); window.__ncUnwind(g, 0); } } catch (e) {}
    /* A context remembers the last thing drawn through it. Put it back to
       new before every clip, including a painter an effect left armed. */
    try { if (Object.prototype.hasOwnProperty.call(g, 'drawImage')) delete g.drawImage; } catch (e) {}
    try { delete g.__ncPaint; } catch (e) {}
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    g.clearRect(0, 0, w, h);
    /* editor-shape.js: a clip drawn here is blended when it is laid into the
       frame, and says where its middle ended up */
    g.__ncLayer = true; g.__ncCentre = null;
    return c;
  }

  /* Lay `src` (a frame-sized canvas) into ctx as a surface turned ry and
     tilted rx degrees about the point (cx, cy).

     STRIPS, NOT TRIANGLES. The first version of this cut the surface into
     512 triangles and drew each through its own clip. It looked right and it
     STOPPED EXPORTS: every one of those clips is a mask the browser has to
     build, the editor redraws the frame on every animation frame whether or
     not the export has taken the last one, and the queue of drawing grew
     faster than it could be worked off — measured, the video encoder was
     handed 8 frames and produced none, and the export gave up after 40
     seconds at frame 13.

     A turn about the upright axis has a property that makes all of that
     unnecessary: every upright line of the picture is still an upright line
     afterwards, just somewhere else and a different height. So the picture
     is drawn as upright strips, each one a plain stretched copy — no clip
     and no triangle. A tilt is the same
     thing with level strips. Both at once is a turn, then a tilt of the
     result, through a second spare canvas. */
  function strips(ctx, src, w, h, cx, cy, deg, upright) {
    var a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    var d = Math.max(w, h) * CAMERA;
    var len = upright ? w : h, c0 = upright ? cx : cy, other = upright ? h : w, o0 = upright ? cy : cx;
    function at(v) {                                  /* where a line at v lands, and how big it is there */
      var X = v - c0, Z = upright ? -X * sa : X * sa, den = d + Z;
      if (den < d * .12) den = d * .12;
      var f = d / den;
      return [c0 + X * ca * f, f];
    }
    /* HOW MANY STRIPS. Each strip has level ends, so a sloping edge is a
       staircase, one step per strip. Enough strips that a step is about a
       pixel and a half — and never more than 160, because the cost is in the
       NUMBER of copies, and steeply. Measured on a 1080x1080 export of 90
       frames: 135 strips a frame added 0.6s to the whole export, 270 added
       1.3s, 540 added 4s, and 1080 did not finish in 45s. */
    var travel = Math.abs(at(len)[1] - at(0)[1]) * other / 2;
    var count = Math.max(24, Math.min(160, Math.ceil(travel / 1.5)));
    var step = len / count;
    var prev = at(0);
    for (var n = 0; n < count; n++) {
      var v = n * step, v1 = n === count - 1 ? len : (n + 1) * step, next = at(v1);
      var lo = Math.min(prev[0], next[0]), hi = Math.max(prev[0], next[0]);
      var f = (prev[1] + next[1]) / 2;
      var p0 = Math.floor(lo), size = Math.max(1, Math.ceil(hi) - p0);
      prev = next;
      if (p0 > len || p0 + size < 0) continue;          /* off the frame */
      var o = o0 - o0 * f, osize = other * f;
      if (upright) DRAW.call(ctx, src, v, 0, v1 - v, h, p0, o, size, osize);
      else DRAW.call(ctx, src, 0, v, w, v1 - v, o, p0, osize, size);
    }
  }
  /* PIXELS, NOT A RECIPE. A canvas that has been drawn into but not yet
     looked at is, inside the browser, still a list of drawing commands. Use
     it as the source of a thousand strips and the browser replays that whole
     list — the video frame, its effects, everything — once per strip.
     Measured: with a video in the spare canvas the page stopped answering
     altogether (the profiler could not even be stopped), and an export sat at
     frame 13 until it was given up on. Reading one pixel back makes the
     browser finish the drawing first, and the strips then copy from pixels. */
  function settle(g) { try { g.getImageData(0, 0, 1, 1); } catch (e) {} }

  var _mid = null;
  function warp(ctx, src, w, h, cx, cy, ry, rx) {
    var turn = Math.abs(ry) > .05, tilt = Math.abs(rx) > .05;
    ctx.save();
    /* Plain smoothing, on purpose. 'high' makes the browser build a set of
       shrunken copies of the whole source picture to sample from, and it was
       doing that for every strip: the page stopped answering. A strip is
       stretched by a factor near one, where plain smoothing is all it needs. */
    ctx.imageSmoothingEnabled = true;
    try { ctx.imageSmoothingQuality = 'low'; } catch (e) {}
    if (turn && tilt) {
      var m = _mid || (_mid = document.createElement('canvas'));
      if (m.width !== w) m.width = w;
      if (m.height !== h) m.height = h;
      var mg = m.getContext('2d');
      mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalAlpha = 1; mg.globalCompositeOperation = 'source-over'; mg.filter = 'none';
      mg.clearRect(0, 0, w, h);
      mg.imageSmoothingEnabled = true; try { mg.imageSmoothingQuality = 'low'; } catch (e) {}
      strips(mg, src, w, h, cx, cy, ry, true);
      settle(mg);
      strips(ctx, m, w, h, cx, cy, rx, false);
    } else if (turn) strips(ctx, src, w, h, cx, cy, ry, true);
    else if (tilt) strips(ctx, src, w, h, cx, cy, rx, false);
    else DRAW.call(ctx, src, 0, 0);
    ctx.restore();
  }
  /* The browser's own drawImage: an effect may have borrowed ctx.drawImage. */
  var DRAW = CanvasRenderingContext2D.prototype.drawImage;

  /* Called by the wrapper in editor.html before a clip is drawn. Returns
     null for a clip that is not turned. */
  /* ==========================================================================
     SHADOW, GLOW, OUTLINE — LAYER STYLES
     ==========================================================================
     Asked for: "add cinematic effects like shadows like a pro editor". The
     effects library had none, and could not have: an effect there paints
     INSIDE the clip's own picture, and a shadow is by definition outside it.
     This file already draws a clip into a spare canvas of its own before it
     goes into the frame, which is exactly the moment a shadow can be cast —
     so the styles live here, and a clip with one takes the same path as a
     clip that is tilted.

        clip.ncStyle = {
          shadow:  { c, a, blur, x, y }      a soft copy of its shape, offset
          long:    { c, a, len, deg }        the same shape dragged out solid
          glow:    { c, a, size }            light spilling from its edges
          outline: { c, w }                  a line round its shape
        }

     All sizes are in pixels of a 1920-wide project and scaled to the canvas
     being drawn, so the preview and the export agree. They follow the clip's
     real outline — the letters of a title, the silhouette of a 3D model — not
     its box, and when the clip is tilted in 3D they are cast by the tilted
     shape.
     ========================================================================== */
  function styleOf(clip) {
    var s = clip && clip.ncStyle;
    if (!s) return null;
    return (s.shadow || s.long || s.glow || s.outline) ? s : null;
  }
  function rgba(hex, a) {
    var h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, a == null ? 1 : a)) + ')';
  }
  /* `read` marks a canvas whose pixels are read back every frame, which the
     browser then keeps in ordinary memory instead of on the graphics card. */
  function spare(which, w, h, read) {
    var c = canvasFor(which, w, h);
    var g = c.getContext('2d', read ? { willReadFrequently: true } : undefined);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0;
    g.clearRect(0, 0, w, h);
    return c;
  }
  /* THE OUTLINE AND THE LONG SHADOW ARE WORKED OUT ON THE PIXELS.
     Three versions of this were measured and thrown away.
       1. The outline as sixteen full-size copies of the clip, the long shadow
          as forty-five. An export of an outlined video did not finish.
       2. The same on a canvas a quarter of the size. Still did not finish:
          with the outline's copies switched off one by one the export took
          19s with none, 15s with four and never ended with sixteen. It is
          the NUMBER of drawing steps an export cannot afford, not their size.
       3. The browser's own drop-shadow filter, eight in a row, so the whole
          outline was one step. One step that took a full second a frame.
     So the clip's shape is read off a canvas at most 960 wide, once, and the
     two styles made of copies are done as sums instead:
       outline      how far is each pixel from the shape? (two sweeps of the
                    picture) — anything nearer than the line's width is line
       long shadow  the shape, joined with itself moved one step along, then
                    that joined with itself two steps along, then four...
                    sixty-three copies' worth in six sweeps
     The soft shadow and the glow are one blurred copy each, which the canvas
     does well. Everything is laid into the frame once and the clip is drawn
     over it at full sharpness. */
  var UNDER_W = 960, FAR = 100000;
  function rgbOf(hex) {
    var h = String(hex || '#000000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var _buf = {};
  function buf(name, Type, n) { var b = _buf[name]; if (!b || b.length !== n) b = _buf[name] = new Type(n); return b; }
  var LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  /* Paint a one-colour picture whose see-through-ness is `al` (0..255 per pixel). */
  function paintMask(g, uw, uh, al, rgb, fade) {
    var key = 'img' + uw + 'x' + uh, img = _buf[key] || (_buf[key] = g.createImageData(uw, uh));
    var px = new Uint32Array(img.data.buffer), n = uw * uh, i;
    var base = LITTLE ? (rgb[2] << 16) | (rgb[1] << 8) | rgb[0] : (rgb[0] << 24) | (rgb[1] << 16) | (rgb[2] << 8);
    if (LITTLE) { if (fade >= 1) for (i = 0; i < n; i++) px[i] = (al[i] << 24) | base; else for (i = 0; i < n; i++) px[i] = (((al[i] * fade) | 0) << 24) | base; }
    else for (i = 0; i < n; i++) px[i] = base | ((al[i] * fade) | 0);
    g.putImageData(img, 0, 0);
  }
  /* The shape, smeared `len` pixels along an angle. */
  function smear(A, uw, uh, len, ang) {
    var n = uw * uh, m = buf('smear', Uint8Array, n); m.set(A);
    if (len < .75) return m;
    var steps = Math.max(1, Math.min(9, Math.ceil(Math.log(len / 1.25 + 1) / Math.LN2))), d = len / (Math.pow(2, steps) - 1);
    var cx = Math.cos(ang), cy = Math.sin(ang), s, x, y, v;
    for (s = 0; s < steps; s++) {
      var dx = Math.round(cx * d * Math.pow(2, s)), dy = Math.round(cy * d * Math.pow(2, s));
      if (!dx && !dy) continue;
      var x0 = Math.max(0, dx), x1 = Math.min(uw, uw + dx), off = dy * uw + dx;
      /* in place: walk away from where the copy comes from, so what is read
         has not been written yet */
      if (off > 0) {
        for (y = uh - 1; y >= Math.max(0, dy); y--) for (x = x1 - 1; x >= x0; x--) { v = m[y * uw + x - off]; if (v > m[y * uw + x]) m[y * uw + x] = v; }
      } else {
        for (y = 0; y < Math.min(uh, uh + dy); y++) for (x = x0; x < x1; x++) { v = m[y * uw + x - off]; if (v > m[y * uw + x]) m[y * uw + x] = v; }
      }
    }
    return m;
  }
  /* A line `ow` pixels wide round the shape: distance from the shape, counted
     3 for a step sideways and 4 for a step diagonally (which is within a few
     per cent of the true distance), swept down the picture and back up. */
  function ring(A, uw, uh, ow) {
    var n = uw * uh, D = buf('dist', Uint16Array, n), out = buf('ring', Uint8Array, n), i, x, y, v, t, BIG = 60000;
    for (i = 0; i < n; i++) D[i] = A[i] ? ((255 - A[i]) * 3 / 255) | 0 : BIG;      /* a half-covered edge pixel is half a step away */
    for (y = 0; y < uh; y++) for (x = 0, i = y * uw; x < uw; x++, i++) {
      v = D[i]; if (!v) continue;
      if (x > 0 && (t = D[i - 1] + 3) < v) v = t;
      if (y > 0) {
        if ((t = D[i - uw] + 3) < v) v = t;
        if (x > 0 && (t = D[i - uw - 1] + 4) < v) v = t;
        if (x < uw - 1 && (t = D[i - uw + 1] + 4) < v) v = t;
      }
      D[i] = v;
    }
    var lim = ow * 3;
    for (y = uh - 1; y >= 0; y--) for (x = uw - 1, i = y * uw + x; x >= 0; x--, i--) {
      v = D[i];
      if (v) {
        if (x < uw - 1 && (t = D[i + 1] + 3) < v) v = t;
        if (y < uh - 1) {
          if ((t = D[i + uw] + 3) < v) v = t;
          if (x < uw - 1 && (t = D[i + uw + 1] + 4) < v) v = t;
          if (x > 0 && (t = D[i + uw - 1] + 4) < v) v = t;
        }
        D[i] = v;
      }
      t = (lim - v) * 85 + 128;                                                   /* 255 / 3 = 85: one step of distance is one pixel of fade */
      out[i] = t <= 0 ? 0 : t >= 255 ? 255 : t;
    }
    return out;
  }
  function styled(ctx, src, w, h, st, K, blend) {
    var R = Math.min(1, UNDER_W / w), uw = Math.max(2, Math.round(w * R)), uh = Math.max(2, Math.round(h * R)), k = K * R, i;
    var small = spare('small', uw, uh, true), sg = small.getContext('2d');
    sg.imageSmoothingEnabled = true;
    DRAW.call(sg, src, 0, 0, w, h, 0, 0, uw, uh);
    var under = spare('under', uw, uh), ug = under.getContext('2d');
    /* `peak` is how solid the clip is at its most solid. A clip at 30%
       opacity, or half way through fading in, has an outline at 30% or
       half: measured before this, the line stayed at full strength while
       the thing it went round faded away inside it. */
    var A = null, peak = 0;
    if (st.long || st.outline) {
      try {
        var d = sg.getImageData(0, 0, uw, uh).data, n = uw * uh;
        A = buf('alpha', Uint8Array, n);
        for (i = 0; i < n; i++) { A[i] = d[i * 4 + 3]; if (A[i] > peak) peak = A[i]; }
      } catch (e) { A = null; }
    }
    if (st.long && A) {
      var L = st.long;
      /* made solid and faded as a whole — see-through copies on top of each
         other would be darker where they overlap */
      paintMask(ug, uw, uh, smear(A, uw, uh, Math.max(0, +L.len || 0) * k, (L.deg == null ? 45 : +L.deg) * Math.PI / 180), rgbOf(L.c), Math.max(0, Math.min(1, L.a == null ? .38 : +L.a)));
    }
    /* A shadow WITHOUT the thing casting it: the picture is drawn far off
       the canvas and its shadow offset back by the same distance. */
    if (st.shadow) {
      var S = st.shadow;
      ug.shadowColor = rgba(S.c, S.a == null ? .55 : S.a);
      ug.shadowBlur = Math.max(0, +S.blur || 0) * k;
      ug.shadowOffsetX = (+S.x || 0) * k + FAR; ug.shadowOffsetY = (+S.y || 0) * k;
      DRAW.call(ug, small, -FAR, 0);
    }
    if (st.glow) {
      var G = st.glow;
      ug.shadowColor = rgba(G.c || '#ffffff', G.a == null ? .9 : G.a);
      ug.shadowBlur = Math.max(1, +G.size || 24) * k;
      ug.shadowOffsetX = FAR; ug.shadowOffsetY = 0;
      DRAW.call(ug, small, -FAR, 0); DRAW.call(ug, small, -FAR, 0);    /* twice: once is a haze, twice is a glow */
    }
    ug.shadowColor = 'transparent'; ug.shadowBlur = 0; ug.shadowOffsetX = 0; ug.shadowOffsetY = 0;
    if (st.outline && A) {
      var O = st.outline, line = spare('line', uw, uh, true);
      paintMask(line.getContext('2d'), uw, uh, ring(A, uw, uh, Math.max(.5, +O.w || 4) * k), rgbOf(O.c || '#ffffff'), peak / 255);
      DRAW.call(ug, line, 0, 0);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.imageSmoothingEnabled = true;
    DRAW.call(ctx, under, 0, 0, uw, uh, 0, 0, w, h);
    if (blend) ctx.globalCompositeOperation = blend;
    DRAW.call(ctx, src, 0, 0);                                          /* the clip itself, on top, untouched */
    ctx.restore();
  }

  /* Called by the wrapper in editor.html before a clip is drawn. Returns
     null for a clip that is neither turned nor styled. */
  window.__ncPlane = function (ctx, clip, w, h, time) {
    var turned = has3(clip), st = styleOf(clip);
    if ((!turned && !st) || depth > 2) return null;
    var u = time - (clip.start || 0), p = turned ? pose(clip, u) : { rx: 0, ry: 0 };
    var is3 = Math.abs(p.rx) >= .05 || Math.abs(p.ry) >= .05;
    if (!is3 && !st) return null;
    var cv = ctx.canvas, W = (cv && cv.width) || w, H = (cv && cv.height) || h;
    var mine = curSlot = nextSlot();
    var lay = layer(W, H), lg = lay.getContext('2d');
    depth++;
    return {
      ctx: lg,
      done: function () {
        depth--;
        curSlot = mine;
        try {
          var t = clip.transform || {}, k = clip.keyframes || {};
          var posX = k.positionX && k.positionX.length ? valueAt(k.positionX, u, t.positionX || 0) : (t.positionX || 0);
          var posY = k.positionY && k.positionY.length ? valueAt(k.positionY, u, t.positionY || 0) : (t.positionY || 0);
          lg.setTransform(1, 0, 0, 1, 0, 0);
          try { if (Object.prototype.hasOwnProperty.call(lg, 'drawImage')) delete lg.drawImage; } catch (e) {}
          lg.globalAlpha = 1; lg.filter = 'none';
          if (is3) {
            /* A surface turned away from the light is a little darker. Painted
               onto the clip's own pixels only. */
            var facing = Math.abs(Math.cos(p.ry * Math.PI / 180) * Math.cos(p.rx * Math.PI / 180));
            var shade = (1 - facing) * .38;
            if (shade > .01) { lg.globalCompositeOperation = 'source-atop'; lg.fillStyle = 'rgba(0,0,0,' + shade.toFixed(3) + ')'; lg.fillRect(0, 0, W, H); }
          }
          lg.globalCompositeOperation = 'source-over';
          settle(lg);
          var keepA = ctx.globalAlpha, keepF = ctx.filter, keepC = ctx.globalCompositeOperation;
          ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
          var src = lay;
          /* Where the clip's middle is: the draw code says (it knows about
             the anchor and any movement an effect added); worked out from
             the position only if it did not. */
          var mid = lg.__ncCentre || [W / 2 + posX * W / 2, H / 2 + posY * H / 2];
          var blend = 'source-over';
          try { if (window.__ncShape) blend = window.__ncShape.blendOf(clip); } catch (e) {}
          var mixed = blend !== 'source-over';
          if (is3 && (st || mixed)) {
            /* Tilted AND styled: stand it up first, then cast the shadow of
               what is standing. Tilted and blended: the same, because the
               strips a tilt is made of overlap by a hair, and a blend mode
               would show every overlap as a line. */
            var flat = spare('flat', W, H), fg = flat.getContext('2d');
            warp(fg, lay, W, H, mid[0], mid[1], p.ry, p.rx);
            settle(fg);
            src = flat;
          }
          if (st) {
            var set = null; try { set = window.__ncStore.getState().settings; } catch (e) {}
            styled(ctx, src, W, H, st, W / ((set && set.width) || 1920), mixed ? blend : '');
          } else if (mixed) {
            ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = blend;
            DRAW.call(ctx, src, 0, 0);
            ctx.restore();
          } else warp(ctx, lay, W, H, mid[0], mid[1], p.ry, p.rx);
          ctx.globalAlpha = keepA; ctx.filter = keepF; ctx.globalCompositeOperation = keepC;
          stats.frames++; stats.last = { ry: p.ry, rx: p.rx, styled: !!st };
        } catch (e) { stats.error = String((e && e.message) || e); }
      }
    };
  };

  window.NC_PLANE = { has: has3, pose: pose, stats: stats, _warp: warp, _styled: styled, styleOf: styleOf,
                      /* has(clip) is 'is it in 3D'; this is 'does it take the spare-canvas path at all' */
                      uses: function (c) { return has3(c) || !!styleOf(c); } };
})();
