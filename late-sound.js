/* ============================================================================
   SOUND THAT STARTS LATER THAN THE PICTURE
   ============================================================================
   A phone often starts filming a moment before its microphone is ready, and
   cutting a clip on the phone can leave the same gap. The file says so: the
   sound track has a start time of its own. A <video> plays it correctly.

   decodeAudioData does not. It hands back the sound with the gap thrown away,
   so everything made from it was early by that much: the exported video had the
   voice ahead of the lips, captions came up before the words, and beat cuts
   landed before the beat. Measured on a file whose sound starts at 0.80 s: the
   player is first heard at 0.81, decodeAudioData puts it at 0.02.

     ncSoundOffset(buffer)      seconds of missing silence at the front, or 0
     ncDecodeSound(ctx, buffer) decodeAudioData with that silence put back

   MP4/MOV and WebM/Matroska are read. Anything not understood answers 0, which
   is exactly what happened before.
   ========================================================================== */
(function () {
  'use strict';
  if (window.ncDecodeSound) return;

  /* ---- MP4 -------------------------------------------------------------- */
  function boxes(dv, s, e) {
    var out = [], p = s;
    while (p + 8 <= e) {
      var size = dv.getUint32(p), head = 8;
      var type = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
      if (size === 1) { if (p + 16 > e) break; size = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12); head = 16; }
      else if (size === 0) size = e - p;
      if (size < head) break;
      out.push({ type: type, s: p + head, e: Math.min(e, p + size) });
      p += size;
    }
    return out;
  }
  function find(dv, box, type) {
    if (!box) return null;
    var k = boxes(dv, box.s, box.e);
    for (var i = 0; i < k.length; i++) if (k[i].type === type) return k[i];
    return null;
  }
  function mp4(dv) {
    var top = boxes(dv, 0, dv.byteLength), moov = null, moof = [], i, j, k;
    for (i = 0; i < top.length; i++) { if (top[i].type === 'moov') moov = top[i]; else if (top[i].type === 'moof') moof.push(top[i]); }
    var mvhd = find(dv, moov, 'mvhd');
    if (!mvhd) return NaN;
    var movie = dv.getUint32(mvhd.s + (dv.getUint8(mvhd.s) === 1 ? 20 : 12)) || 1;
    var first = {}, tr = boxes(dv, moov.s, moov.e);
    for (i = 0; i < moof.length; i++) {
      var tf = boxes(dv, moof[i].s, moof[i].e);
      for (j = 0; j < tf.length; j++) {
        if (tf[j].type !== 'traf') continue;
        var h = find(dv, tf[j], 'tfhd'), d = find(dv, tf[j], 'tfdt');
        if (!h) continue;
        var id = dv.getUint32(h.s + 4);
        if (id in first) continue;
        first[id] = !d ? 0 : dv.getUint8(d.s) === 1 ? dv.getUint32(d.s + 4) * 4294967296 + dv.getUint32(d.s + 8) : dv.getUint32(d.s + 4);
      }
    }
    var sound = -1;
    for (i = 0; i < tr.length; i++) {
      if (tr[i].type !== 'trak') continue;
      var mdia = find(dv, tr[i], 'mdia'), hd = find(dv, mdia, 'hdlr'), md = find(dv, mdia, 'mdhd'), tk = find(dv, tr[i], 'tkhd');
      if (!hd || !md || !tk) continue;
      var kind = String.fromCharCode(dv.getUint8(hd.s + 8), dv.getUint8(hd.s + 9), dv.getUint8(hd.s + 10), dv.getUint8(hd.s + 11));
      if (kind !== 'soun') continue;
      var ts = dv.getUint32(md.s + (dv.getUint8(md.s) === 1 ? 20 : 12)) || 1;
      var late = (first[dv.getUint32(tk.s + (dv.getUint8(tk.s) === 1 ? 20 : 12))] || 0) / ts;
      var el = find(dv, find(dv, tr[i], 'edts'), 'elst');
      if (el) {
        var v = dv.getUint8(el.s), n = Math.min(dv.getUint32(el.s + 4), 64), p = el.s + 8;
        for (k = 0; k < n && p + 12 <= el.e; k++, p += v === 1 ? 20 : 12) {
          /* a media time of -1 is an empty stretch: nothing plays for this long */
          if ((v === 1 ? dv.getInt32(p + 8) : dv.getInt32(p + 4)) !== -1) break;
          late += (v === 1 ? dv.getUint32(p) * 4294967296 + dv.getUint32(p + 4) : dv.getUint32(p)) / movie;
        }
      }
      if (sound < 0) sound = late;
    }
    return sound < 0 ? -1 : sound;
  }

  /* ---- WebM and Matroska ------------------------------------------------ */
  function el(dv, p) {
    if (p + 2 > dv.byteLength) return null;
    var b = dv.getUint8(p), il = 1, i;
    while (il <= 4 && !(b & (0x80 >> (il - 1)))) il++;
    if (il > 4 || p + il >= dv.byteLength) return null;
    var id = 0; for (i = 0; i < il; i++) id = id * 256 + dv.getUint8(p + i);
    var s0 = dv.getUint8(p + il), sl = 1;
    while (sl <= 8 && !(s0 & (0x80 >> (sl - 1)))) sl++;
    if (sl > 8 || p + il + sl > dv.byteLength) return null;
    var size = s0 & (0xFF >> sl), open = size === (0xFF >> sl);
    for (i = 1; i < sl; i++) { var x = dv.getUint8(p + il + i); if (x !== 0xFF) open = false; size = size * 256 + x; }
    return { id: id, size: open ? -1 : size, s: p + il + sl };
  }
  function uint(dv, s, n) { var v = 0; for (var i = 0; i < n; i++) v = v * 256 + dv.getUint8(s + i); return v; }
  function webm(dv) {
    var p = 0, scale = 1e6, kinds = {}, base = 0, firstOf = {}, guard = 0, blocks = 0, h, q, k;
    while ((h = el(dv, p)) && ++guard < 200000) {
      if (h.id === 0x18538067 || h.id === 0x1F43B675 || h.id === 0xA0 || h.id === 0x1549A966 || h.id === 0x1654AE6B) { p = h.s; continue; }
      if (h.size < 0) break;
      if (h.id === 0x2AD7B1) scale = uint(dv, h.s, h.size) || scale;
      else if (h.id === 0xAE) {
        var num = -1, type = 0;
        for (q = h.s; q < h.s + h.size && (k = el(dv, q)) && k.size >= 0; q = k.s + k.size) { if (k.id === 0xD7) num = uint(dv, k.s, k.size); else if (k.id === 0x83) type = uint(dv, k.s, k.size); }
        if (type === 1 || type === 2) kinds[num] = type;
      } else if (h.id === 0xE7) base = uint(dv, h.s, h.size);
      else if (h.id === 0xA3 || h.id === 0xA1) {
        var t0 = dv.getUint8(h.s), tl = 1;
        while (tl <= 4 && !(t0 & (0x80 >> (tl - 1)))) tl++;
        var tn = t0 & (0xFF >> tl); for (q = 1; q < tl; q++) tn = tn * 256 + dv.getUint8(h.s + q);
        if (kinds[tn] && !(kinds[tn] in firstOf)) firstOf[kinds[tn]] = (base + dv.getInt16(h.s + tl)) * scale / 1e9;
        if (2 in firstOf || !hasKind(kinds, 2) || ++blocks > 20000) break;
      }
      p = h.s + h.size;
    }
    return hasKind(kinds, 2) ? firstOf[2] || 0 : hasKind(kinds, 1) ? -1 : NaN;
  }
  function hasKind(kinds, t) { for (var n in kinds) if (kinds[n] === t) return true; return false; }

  /* when the sound track starts, -1 for a video that has none, NaN if this cannot tell */
  function start(buf) {
    try {
      if (!buf || buf.byteLength < 16) return NaN;
      var dv = new DataView(buf), s = dv.getUint32(0) === 0x1A45DFA3 ? webm(dv)
        : /^(ftyp|moov|styp|free|mdat|wide|skip)$/.test(String.fromCharCode(dv.getUint8(4), dv.getUint8(5), dv.getUint8(6), dv.getUint8(7))) ? mp4(dv) : NaN;
      return s;
    } catch (e) { return NaN; }
  }
  /* Does this file carry sound? true, false, or null when it cannot be told. */
  window.ncHasSound = function (buf) { var s = start(buf); return s !== s ? null : s >= 0; };

  window.ncSoundOffset = function (buf) {
    var s = start(buf);
    /* Under a fiftieth of a second nobody hears it, and over ten minutes it is
       not a late microphone but a number this has misread. */
    return s > .02 && s < 600 ? s : 0;
  };

  window.ncDecodeSound = function (ctx, buf) {
    /* read first: decodeAudioData empties the buffer it is given */
    var late = window.ncSoundOffset(buf);
    return new Promise(function (ok, no) {
      /* Both forms: Safari still answers the callbacks, and the promise it may
         also return must not be left to complain about a clip with no sound. */
      try { var p = ctx.decodeAudioData(buf, ok, no); if (p && p.then) p.then(ok, no); } catch (e) { no(e); }
    }).then(function (a) {
      if (!late || !a || !a.length) return a;
      var gap = Math.round(late * a.sampleRate), out;
      try { out = ctx.createBuffer(a.numberOfChannels, a.length + gap, a.sampleRate); } catch (e) { return a; }
      for (var c = 0; c < a.numberOfChannels; c++) out.getChannelData(c).set(a.getChannelData(c), gap);
      return out;
    });
  };
})();
