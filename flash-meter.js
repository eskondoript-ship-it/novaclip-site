/* HOW FAST DOES THIS VIDEO FLASH? (WCAG 2.3.1)
   ============================================================================
   Fast flashing can set off a seizure in somebody with photosensitive epilepsy.
   The line is three flashes in any one second, a flash being the picture getting
   a tenth brighter and darker again over at least a quarter of it. Strong red
   coming and going counts as well, even when the brightness hardly moves.

   The help said every export was checked. Only files brought IN were. Now the
   export's own frames pass through here as they are taken, so it is measured on
   what is really in the file: effects on effects, fast cuts, and the footage.

   A frame is shrunk to 160 by 90 and averaged in 16 by 9 patches, so film grain
   and rain do not count as flashing and a strobe does. About a fifth of a
   millisecond each. Nothing leaves the machine.
   ============================================================================ */
(function () {
  'use strict';
  if (window.NC_FLASH) return;
  var UP = 0.10, DARK = 0.80, LIMIT = 3, RED = 20 / 320, PURE = 0.80;
  var LIN = new Float32Array(256);
  for (var q = 0; q < 256; q++) { var x = q / 255; LIN[q] = x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }

  /* One second of counting, patch by patch. `ok(from, to, b)` says whether a
     change that is big enough also counts: not between two bright pictures, and
     for red only when one of the two is a saturated red. */
  function counter(size, big, ok) {
    var lo = null, hi = new Float32Array(size), loS, hiS = new Uint8Array(size), up = new Uint8Array(size), ev = [], res = { worst: 0, at: 0 };
    for (var i = 0; i < size; i++) ev.push([]);
    res.add = function (val, sat, t) {
      if (!lo) { lo = val.slice(); loS = sat.slice(); return; }
      var count = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], b;
      for (b = 0; b < size; b++) {
        var v = val[b], s = sat[b], e = ev[b];
        if (!up[b]) { if (v < lo[b]) { lo[b] = v; loS[b] = s; } if (v - lo[b] >= big && ok(lo[b], loS[b], s)) { up[b] = 1; hi[b] = v; hiS[b] = s; e.push(t); } }
        else { if (v > hi[b]) { hi[b] = v; hiS[b] = s; } if (hi[b] - v >= big && ok(v, s, hiS[b])) { up[b] = 0; lo[b] = v; loS[b] = s; } }
        while (e.length && t - e[0] >= 0.999) e.shift();
        count[Math.min(15, e.length)]++;
      }
      for (var many = 0, k = 15; k > 0; k--) { many += count[k]; if (many >= size / 4) { if (k > res.worst) { res.worst = k; res.at = t; } break; } }
    };
    return res;
  }

  /* `fine` measures in 64 by 36 patches instead of 16 by 9. Stricter: thin lines
     and static count too. For testing the effects themselves; an export is
     measured on the usual ones. */
  function meter(fine) {
    var BX = fine ? 64 : 16, BY = fine ? 36 : 9, N = BX * BY, W = fine ? 320 : 160, H = fine ? 180 : 90;
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d', { willReadFrequently: true });
    /* Shrunk on the graphics chip first, so that only the small picture has to
       be fetched back from it and not a whole 1080p frame. */
    var mid = document.createElement('canvas'); mid.width = 512; mid.height = 288; var mg = mid.getContext('2d', { alpha: false });
    var last = -1, off = false, none = new Uint8Array(N);
    var light = counter(N, UP, function (low) { return low < DARK; });
    var red = counter(N, RED, function (low, s1, s2) { return s1 || s2; });
    return {
      /* `t` in seconds of the video. Thirty looks a second are enough. */
      add: function (canvas, t) {
        if (off || (last >= 0 && t - last < 0.030 && t >= last)) return;
        last = t;
        try {
          mg.drawImage(canvas, 0, 0, 512, 288); g.drawImage(mid, 0, 0, W, H);
          var d = g.getImageData(0, 0, W, H).data, sum = new Float32Array(N), R = new Float32Array(N), GB = new Float32Array(N), n = W * H / N, i, b, k, lr, lg, lb;
          for (var y = 0; y < H; y++) for (var x = 0, row = ((y / (H / BY)) | 0) * BX; x < W; x++) {
            i = (y * W + x) * 4;
            k = row + ((x / (W / BX)) | 0); lr = LIN[d[i]]; lg = LIN[d[i + 1]]; lb = LIN[d[i + 2]];
            sum[k] += 0.2126 * lr + 0.7152 * lg + 0.0722 * lb; R[k] += lr; GB[k] += lg + lb;
          }
          var sat = new Uint8Array(N), only = new Float32Array(N);
          for (b = 0; b < N; b++) {
            sum[b] /= n; R[b] /= n; GB[b] /= n;
            sat[b] = R[b] > 0 && R[b] / (R[b] + GB[b]) >= PURE ? 1 : 0; only[b] = Math.max(0, R[b] - GB[b]);
          }
          light.add(sum, none, t); red.add(only, sat, t);
        } catch (e) { off = true; }          /* a canvas that cannot be read: no answer, not a wrong one */
      },
      result: function () { var w = red.worst > light.worst ? red : light;
        return { perSecond: off ? null : w.worst, red: off ? null : red.worst, at: Math.max(0, w.at - 1), over: !off && w.worst > LIMIT }; }
    };
  }
  window.NC_FLASH = { meter: meter, LIMIT: LIMIT };
})();
