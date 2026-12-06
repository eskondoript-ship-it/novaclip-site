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
  var layers = [];               /* spare canvases, by nesting depth (always 0 today) */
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
    return { ry: +ry || 0, rx: +rx || 0 };
  }
  function has3(clip) {
    var k = clip && clip.keyframes, s = clip && clip.nc3;
    return !!((s && (s.rx || s.ry)) || (k && ((k.rotX && k.rotX.length) || (k.rotY && k.rotY.length))));
  }

  function layer(w, h) {
    var c = layers[depth];
    if (!c) c = layers[depth] = document.createElement('canvas');
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    var g = c.getContext('2d');
    /* A context remembers the last thing drawn through it. Put it back to
       new before every clip, including a painter an effect left armed. */
    try { if (Object.prototype.hasOwnProperty.call(g, 'drawImage')) delete g.drawImage; } catch (e) {}
    try { delete g.__ncPaint; } catch (e) {}
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.shadowBlur = 0; g.shadowColor = 'transparent';
    g.clearRect(0, 0, w, h);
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
  window.__ncPlane = function (ctx, clip, w, h, time) {
    if (!has3(clip) || depth > 2) return null;
    var u = time - (clip.start || 0), p = pose(clip, u);
    if (Math.abs(p.rx) < .05 && Math.abs(p.ry) < .05) return null;
    var cv = ctx.canvas, W = (cv && cv.width) || w, H = (cv && cv.height) || h;
    var lay = layer(W, H), lg = lay.getContext('2d');
    depth++;
    return {
      ctx: lg,
      done: function () {
        depth--;
        try {
          var t = clip.transform || {}, k = clip.keyframes || {};
          var posX = k.positionX && k.positionX.length ? valueAt(k.positionX, u, t.positionX || 0) : (t.positionX || 0);
          var posY = k.positionY && k.positionY.length ? valueAt(k.positionY, u, t.positionY || 0) : (t.positionY || 0);
          /* A surface turned away from the light is a little darker. Painted
             onto the clip's own pixels only. */
          var facing = Math.abs(Math.cos(p.ry * Math.PI / 180) * Math.cos(p.rx * Math.PI / 180));
          var shade = (1 - facing) * .38;
          lg.setTransform(1, 0, 0, 1, 0, 0);
          try { if (Object.prototype.hasOwnProperty.call(lg, 'drawImage')) delete lg.drawImage; } catch (e) {}
          lg.globalAlpha = 1; lg.filter = 'none';
          if (shade > .01) { lg.globalCompositeOperation = 'source-atop'; lg.fillStyle = 'rgba(0,0,0,' + shade.toFixed(3) + ')'; lg.fillRect(0, 0, W, H); }
          lg.globalCompositeOperation = 'source-over';
          settle(lg);
          var keepA = ctx.globalAlpha, keepF = ctx.filter, keepC = ctx.globalCompositeOperation;
          ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.globalCompositeOperation = 'source-over';
          warp(ctx, lay, W, H, W / 2 + posX * W / 2, H / 2 + posY * H / 2, p.ry, p.rx);
          ctx.globalAlpha = keepA; ctx.filter = keepF; ctx.globalCompositeOperation = keepC;
          stats.frames++; stats.last = { ry: p.ry, rx: p.rx };
        } catch (e) { stats.error = String((e && e.message) || e); }
      }
    };
  };

  window.NC_PLANE = { has: has3, pose: pose, stats: stats, _warp: warp };
})();
