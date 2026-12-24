/* HOW FAST DOES THIS VIDEO FLASH? (WCAG 2.3.1)
   ============================================================================
   Fast flashing can set off a seizure in somebody with photosensitive epilepsy.
   The line is three flashes in any one second, a flash being the picture getting
   a tenth brighter and darker again over at least a quarter of it.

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
  var W = 160, H = 90, BX = 16, BY = 9, N = BX * BY, UP = 0.10, DARK = 0.80, LIMIT = 3;
  var LIN = new Float32Array(256);
  for (var q = 0; q < 256; q++) { var x = q / 255; LIN[q] = x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }

  function meter() {
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var g = cv.getContext('2d', { willReadFrequently: true });
    /* Shrunk on the graphics chip first, so that only the small picture has to
       be fetched back from it and not a whole 1080p frame. */
    var mid = document.createElement('canvas'); mid.width = 512; mid.height = 288; var mg = mid.getContext('2d', { alpha: false });
    var lo = null, hi = new Float32Array(N), up = new Uint8Array(N), ev = [], last = -1, worst = 0, at = 0, off = false;
    for (var i = 0; i < N; i++) ev.push([]);
    return {
      /* `t` in seconds of the video. Thirty looks a second are enough. */
      add: function (canvas, t) {
        if (off || (last >= 0 && t - last < 0.030 && t >= last)) return;
        last = t;
        try {
          mg.drawImage(canvas, 0, 0, 512, 288); g.drawImage(mid, 0, 0, W, H);
          var d = g.getImageData(0, 0, W, H).data, sum = new Float32Array(N), n = W * H / N, i, b;
          for (var y = 0; y < H; y++) for (var x = 0, row = ((y / (H / BY)) | 0) * BX; x < W; x++) {
            i = (y * W + x) * 4;
            sum[row + ((x / (W / BX)) | 0)] += 0.2126 * LIN[d[i]] + 0.7152 * LIN[d[i + 1]] + 0.0722 * LIN[d[i + 2]];
          }
          for (b = 0; b < N; b++) sum[b] /= n;
          if (!lo) { lo = sum; return; }
          var count = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
          for (b = 0; b < N; b++) {
            var v = sum[b], e = ev[b];
            if (!up[b]) { if (v < lo[b]) lo[b] = v; if (v - lo[b] >= UP && lo[b] < DARK) { up[b] = 1; hi[b] = v; e.push(t); } }
            else { if (v > hi[b]) hi[b] = v; if (hi[b] - v >= UP && v < DARK) { up[b] = 0; lo[b] = v; } }
            while (e.length && t - e[0] >= 0.999) e.shift();
            count[Math.min(15, e.length)]++;
          }
          for (var many = 0, k = 15; k > 0; k--) { many += count[k]; if (many >= N / 4) { if (k > worst) { worst = k; at = t; } break; } }
        } catch (e) { off = true; }          /* a canvas that cannot be read: no answer, not a wrong one */
      },
      result: function () { return { perSecond: off ? null : worst, at: Math.max(0, at - 1), over: !off && worst > LIMIT }; }
    };
  }
  window.NC_FLASH = { meter: meter, LIMIT: LIMIT };
})();
