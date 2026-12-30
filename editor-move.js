/* ============================================================================
   DRAGGING A CLIP ON THE PREVIEW
   ============================================================================
   The editor could always move a clip — by typing into Position X and Position
   Y in the Transform panel, two number boxes in a side rail, in units nobody
   thinks in. Wanting the picture two centimetres left meant guessing at a
   decimal, reading the result, and guessing again. This makes the preview
   itself the control: grab the frame and move it.

   IT IS A SEPARATE FILE ON PURPOSE.

   editor.html is a 397 kB compiled bundle. Adding one line to it means
   re-pasting the whole thing, which is exactly how the Animate and Remove
   buttons went missing once already — the tools were on the server with
   nothing loading them. nova.js loads animator.js and motionlabs.js for the
   same reason, and this rides along with them. Nothing here edits the bundle;
   it drives the editor's own store, so the number boxes, the keyframes and the
   undo stack all stay in step with what the mouse did.

   THE UNITS, WHICH ARE THE WHOLE TRICK

   The compositor does this, where n and r are the canvas's own width and
   height:

       const g = n/2 + v*(n/2)      // v is transform.positionX
       const w = r/2 + k*(r/2)      // k is transform.positionY
       ctx.translate(g, w)

   So position is NOT pixels. It is a fraction of half the frame: 0 is dead
   centre, -1 is the left edge, +1 is the right edge. Two consequences, both
   useful:

     The intrinsic canvas size cancels out. A 9:16 project is 1080x1920
     internally but displayed at whatever fits the panel, and because the
     units are normalised only the DISPLAYED rectangle matters. Moving the
     mouse d pixels across a box w wide is a change of 2d/w, at every project
     resolution and every window size, with nothing to keep in sync.

     translate() happens before rotate(), so position is in screen space. Drag
     right on a clip rotated 30 degrees and it still goes right, rather than
     sliding off at an angle — which is what a hand expects and what rotating
     the delta would have got wrong.

   ONE DRAG IS ONE UNDO

   History in this editor is pushed by hand with pushHistory(), not recorded
   automatically on every change. A drag emits a state change per frame, so
   pushing per change would bury the previous edit under sixty entries of
   moving one picture. It is pushed once, on the way down, capturing where the
   clip was before the drag started.
   ============================================================================ */
/* ============================================================================
   ADDED LATER: A BOX YOU CAN SEE, CORNERS YOU CAN PULL, AND THE RIGHT CLIP
   ============================================================================
   Asked for: "when i change the place of something on the video like put it
   up down the preview changes fix that bug and make it possible to make a
   video or image smaller or bigger".

   THE BUG was not in this file. The bundle's preview had a click handler that
   read the click's x as a TIME — click half way across the picture and the
   playhead jumps to half way through the project. A drag ends in a click, so
   moving a sticker up a little threw the video to a different moment
   (measured: playhead 1.5s -> 9.99s on letting go). That handler is taken out
   of editor.html; the timeline is where time is chosen.

   SMALLER AND BIGGER. The selected clip gets an outline on the preview with a
   handle on each corner. Pull a corner away from the middle and it grows,
   towards the middle and it shrinks. The outline is worked out from the same
   numbers the compositor draws with (see boxOf), and sits in an overlay over
   the canvas, never in it.

   THE RIGHT CLIP. A press used to move whichever clip was selected, wherever
   the press landed. It now takes the top-most clip actually under the
   pointer, and falls back to the old rule only when the press is on nothing.

   AND CLIPS WITH MOVES ON THEM. A clip animated by keyframes ignored a drag
   entirely, because the keyframes say where it is. Dragging or resizing one
   now shifts or scales the whole animation with it.
   ============================================================================ */
(function () {
  'use strict';

  if (window.__ncMoveReady) return;         // a second load must not double-bind
  window.__ncMoveReady = true;

  var SNAP = 0.02;        // within this of an edge or the middle, sit on it
  var NUDGE = 0.01;       // one arrow press
  var NUDGE_BIG = 0.12;   // with shift held
  var LIMIT = 3;          // far enough to push a clip well out of shot, near
                          // enough that it can always be dragged back

  /* Drawn last is on top, and the order is the compositor's own so that what
     you grab is what you can see. text:3 sits above everything, audio:0 has no
     picture at all and is excluded rather than ranked. */
  var DRAW_ORDER = { text: 3, effect: 2, video: 1, audio: 0 };

  var store = null;
  var drag = null;        // { id, startX, startY, fromX, fromY, axis }
  var guide = null;

  function S() {
    if (!store) store = window.__ncStore || null;
    return store;
  }

  /* The preview is the biggest canvas actually on screen. Matching on the
     bundle's Tailwind class list would work today and break the day the
     bundle is rebuilt; size is a property of what the thing IS. */
  function previewCanvas() {
    var best = null, bestArea = 0;
    var all = document.querySelectorAll('canvas');
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      var area = r.width * r.height;
      if (r.width < 80 || r.height < 80) continue;
      if (area > bestArea) { bestArea = area; best = all[i]; }
    }
    return best;
  }

  /* Which clip a drag should move: the selected one if it is actually on
     screen right now, otherwise whatever is on top at the playhead — which is
     then also selected, so the Transform panel follows the hand rather than
     showing a different clip's numbers. */
  function target(st) {
    var t = st.playhead;
    var live = (st.clips || []).filter(function (c) {
      return c && !c.hidden && c.kind !== 'audio' &&
             t >= c.start && t < c.start + c.duration;
    });
    if (!live.length) return null;
    var sel = live.filter(function (c) { return c.id === st.selectedClipId; })[0];
    if (sel) return sel;
    live.sort(function (a, b) {
      return (DRAW_ORDER[a.kind] || 0) - (DRAW_ORDER[b.kind] || 0);
    });
    return live[live.length - 1];
  }

  function clamp(v) { return Math.max(-LIMIT, Math.min(LIMIT, v)); }

  /* ---- where a clip is on the screen -------------------------------------
     The compositor's own arithmetic, in the canvas's own pixels, then scaled
     to the size the canvas is shown at:
        centre  = (W/2 + positionX * W/2,  H/2 + positionY * H/2)
        size    = the picture fitted inside the frame, times scale
                  (text: its measured lines, times the frame's own scale)
     Keyframed values are read at the playhead, so the outline follows a clip
     that is moving. */
  var _mc = null;
  function at(clip, st, prop, dflt) {
    var k = clip.keyframes && clip.keyframes[prop];
    if (!k || !k.length) return dflt;
    var va = window.NC_MOVES && window.NC_MOVES._valueAt;
    return va ? va(k, st.playhead - clip.start, dflt) : k[0].value;
  }
  function boxOf(st, clip, cv) {
    var r = cv.getBoundingClientRect(), cw = cv.width || 1, ch = cv.height || 1, k = r.width / cw;
    var t = clip.transform || {};
    var bw, bh, shift = 0;
    if (clip.kind === 'text') {
      var x = clip.text || {}, set = st.settings || {};
      var K = Math.min(cw / (set.width || 1920), ch / (set.height || 1080)) || 1;
      _mc = _mc || document.createElement('canvas').getContext('2d');
      _mc.font = (x.fontWeight || 700) + ' ' + (x.fontSize || 96) + 'px ' + (x.fontFamily || 'Inter') + ', sans-serif';
      var lines = String(x.content || '').split(/\\n|\n/), mw = 0;
      /* the same line breaks the picture uses (editor-core.js, rule 25) */
      if (window.__ncWrapText) lines = window.__ncWrapText(_mc, clip, lines, set.width || 1920);
      for (var i = 0; i < lines.length; i++) mw = Math.max(mw, _mc.measureText(x.uppercase ? lines[i].toUpperCase() : lines[i]).width);
      bw = (mw + (x.fontSize || 96) * .4) * K;
      bh = (x.fontSize || 96) * (x.lineHeight || 1.2) * lines.length * K;
      /* TEXT SET TO THE LEFT OR RIGHT STARTS AT ITS ANCHOR, it is not centred
         on it. The frame was always drawn centred, so for a left-aligned
         title it sat half a title's width to the left of the words: the
         frame covered empty picture, and clicking the right-hand half of the
         title missed it. */
      shift = x.align === 'left' ? mw * K / 2 : x.align === 'right' ? -mw * K / 2 : 0;
    } else {
      var a = null, as = st.assets || [];
      for (var j = 0; j < as.length; j++) if (as[j].id === clip.assetId) { a = as[j]; break; }
      var aw = (a && a.width) || cw, ah = (a && a.height) || ch, f = Math.min(cw / aw, ch / ah);
      bw = aw * f; bh = ah * f;
    }
    var sc = at(clip, st, 'scale', t.scale == null ? 1 : t.scale), rot = at(clip, st, 'rotation', t.rotation || 0);
    var stx = t.stretchX == null ? 1 : t.stretchX;
    /* The anchor (editor-shape.js): the clip turns and grows about that
       point, so its middle is no longer simply its position. */
    var ax = t.anchorX == null ? .5 : +t.anchorX, ay = t.anchorY == null ? .5 : +t.anchorY, sx = 0, sy = 0;
    if (Math.abs(ax - .5) > 1e-4 || Math.abs(ay - .5) > 1e-4) {
      var ox = (ax - .5) * bw, oy = (ay - .5) * bh, a2 = rot * Math.PI / 180;
      var qx = -ox * sc * stx * (t.flipH ? -1 : 1), qy = -oy * sc * (t.flipV ? -1 : 1);
      sx = ox + qx * Math.cos(a2) - qy * Math.sin(a2); sy = oy + qx * Math.sin(a2) + qy * Math.cos(a2);
    }
    if (shift) {
      var a3 = rot * Math.PI / 180, sh = shift * sc * stx * (t.flipH ? -1 : 1);
      sx += sh * Math.cos(a3); sy += sh * Math.sin(a3);
    }
    return {
      cx: r.left + (cw / 2 + at(clip, st, 'positionX', t.positionX || 0) * cw / 2 + sx) * k,
      cy: r.top + (ch / 2 + at(clip, st, 'positionY', t.positionY || 0) * ch / 2 + sy) * k,
      w: Math.abs(bw * sc * stx) * k, h: Math.abs(bh * sc) * k,
      rot: rot
    };
  }
  function inside(b, x, y) {
    var a = -b.rot * Math.PI / 180, dx = x - b.cx, dy = y - b.cy;
    var lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
  }
  function liveClips(st) {
    var t = st.playhead, tracks = st.tracks || [], idx = {}, hid = {};
    tracks.forEach(function (tr, i) { idx[tr.id] = i; if (tr.hidden) hid[tr.id] = 1; });
    return (st.clips || []).filter(function (c) {
      return c && !c.hidden && !hid[c.trackId] && c.kind !== 'audio' && t >= c.start && t < c.start + c.duration;
    }).sort(function (a, b) {
      return ((DRAW_ORDER[a.kind] || 0) - (DRAW_ORDER[b.kind] || 0)) || ((idx[a.trackId] || 0) - (idx[b.trackId] || 0));
    });
  }
  /* The top-most clip under the pointer. */
  function hit(st, cv, x, y) {
    var live = liveClips(st);
    for (var i = live.length - 1; i >= 0; i--) { try { if (inside(boxOf(st, live[i], cv), x, y)) return live[i]; } catch (e) {} }
    return null;
  }

  /* ---- the outline and its four handles ----------------------------------- */
  var stage = null, frame = null, syncQueued = false;
  function buildStage() {
    if (stage) return;
    var css = document.createElement('style');
    css.textContent =
      '#ncmove-stage{position:fixed;z-index:45;pointer-events:none;overflow:hidden;display:none}' +
      '#ncmove-frame{position:absolute;box-sizing:border-box;border:1.5px solid #00E5FF;box-shadow:0 0 0 1px rgba(0,0,0,.45);pointer-events:none}' +
      '#ncmove-frame .ncmove-h{position:absolute;width:14px;height:14px;margin:-7px;border-radius:50%;background:#fff;border:2px solid #00B8D4;' +
        'box-shadow:0 1px 4px rgba(0,0,0,.5);pointer-events:auto;touch-action:none}' +
      '#ncmove-frame .ncmove-h::after{content:"";position:absolute;inset:-9px}' +      /* a fingertip, not a pixel */
      '#ncmove-frame .ncmove-h[data-c=nw]{left:0;top:0;cursor:nwse-resize}#ncmove-frame .ncmove-h[data-c=se]{left:100%;top:100%;cursor:nwse-resize}' +
      '#ncmove-frame .ncmove-h[data-c=ne]{left:100%;top:0;cursor:nesw-resize}#ncmove-frame .ncmove-h[data-c=sw]{left:0;top:100%;cursor:nesw-resize}' +
      '#ncmove-size{position:absolute;left:50%;top:100%;transform:translate(-50%,8px);padding:2px 7px;border-radius:6px;background:rgba(8,10,18,.85);' +
        'color:#fff;font:700 11px/1.4 system-ui,sans-serif;white-space:nowrap;display:none}';
    document.head.appendChild(css);
    stage = document.createElement('div'); stage.id = 'ncmove-stage';
    frame = document.createElement('div'); frame.id = 'ncmove-frame';
    frame.innerHTML = '<i class="ncmove-h" data-c="nw" title="Drag to resize"></i><i class="ncmove-h" data-c="ne" title="Drag to resize"></i>' +
                      '<i class="ncmove-h" data-c="sw" title="Drag to resize"></i><i class="ncmove-h" data-c="se" title="Drag to resize"></i><span id="ncmove-size"></span>';
    stage.appendChild(frame); document.body.appendChild(stage);
  }
  function sync() {
    syncQueued = false;
    var s = S(), cv = previewCanvas();
    if (!s || !cv || !document.body) return;
    buildStage();
    var st = s.getState();
    var clip = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    var live = clip && clip.kind !== 'audio' && st.playhead >= clip.start && st.playhead < clip.start + clip.duration;
    if (!live || (st.isPlaying && !drag) || window.__ncOfflineExport) { stage.style.display = 'none'; return; }
    /* The stage is the preview's own area, so an outline bigger than the
       frame is cut off there instead of drawing across the panels. */
    var host = cv.parentElement || cv, hr = host.getBoundingClientRect();
    stage.style.display = 'block';
    stage.style.left = hr.left + 'px'; stage.style.top = hr.top + 'px';
    stage.style.width = hr.width + 'px'; stage.style.height = hr.height + 'px';
    var b = boxOf(st, clip, cv);
    frame.style.width = Math.max(8, b.w) + 'px'; frame.style.height = Math.max(8, b.h) + 'px';
    frame.style.left = (b.cx - hr.left - Math.max(8, b.w) / 2) + 'px'; frame.style.top = (b.cy - hr.top - Math.max(8, b.h) / 2) + 'px';
    frame.style.transform = b.rot ? 'rotate(' + b.rot + 'deg)' : '';
  }
  function queueSync() {
    touchRule();
    if (syncQueued) return;
    syncQueued = true;
    (window.requestAnimationFrame || setTimeout)(sync);
  }
  function setKeys(id, keys) {
    var s = S(), st = s.getState();
    s.setState({ clips: st.clips.map(function (c) { if (c.id !== id) return c; var n = Object.assign({}, c); n.keyframes = keys; return n; }) });
  }
  function copyKeys(k) { var o = {}; Object.keys(k || {}).forEach(function (p) { o[p] = (k[p] || []).map(function (f) { return Object.assign({}, f); }); }); return o; }

  /* Centre and the four edges, because those are the placements anyone
     actually wants to be exact — a title on the middle line, a logo flush to
     a corner. Alt turns it off for the times when close is the point. */
  function snap(v, off) {
    if (off) return v;
    var stops = [-1, -0.5, 0, 0.5, 1];
    for (var i = 0; i < stops.length; i++)
      if (Math.abs(v - stops[i]) < SNAP) return stops[i];
    return v;
  }

  /* A hairline where the clip has snapped, over the canvas rather than on it:
     the canvas belongs to React and is repainted every frame, so anything
     drawn into it here would be wiped or would fight the compositor. */
  function showGuide(cv, x, y) {
    if (!guide) {
      guide = document.createElement('div');
      guide.id = 'ncmove-guide';
      guide.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;inset:0;';
      guide.innerHTML = '<i data-v></i><i data-h></i>';
      var st = document.createElement('style');
      st.textContent = '#ncmove-guide i{position:absolute;background:#00E5FF;' +
        'box-shadow:0 0 8px rgba(0,229,255,.7);display:none}' +
        '#ncmove-guide i[data-v]{width:1px}#ncmove-guide i[data-h]{height:1px}';
      document.head.appendChild(st);
      document.body.appendChild(guide);
    }
    var r = cv.getBoundingClientRect();
    var v = guide.querySelector('[data-v]'), h = guide.querySelector('[data-h]');
    if (x == null) v.style.display = 'none';
    else {
      v.style.display = 'block';
      v.style.left = (r.left + r.width / 2 + x * (r.width / 2)) + 'px';
      v.style.top = r.top + 'px'; v.style.height = r.height + 'px';
    }
    if (y == null) h.style.display = 'none';
    else {
      h.style.display = 'block';
      h.style.top = (r.top + r.height / 2 + y * (r.height / 2)) + 'px';
      h.style.left = r.left + 'px'; h.style.width = r.width + 'px';
    }
  }
  function hideGuide() { if (guide) showGuide(previewCanvas() || document.body, null, null); }

  /* A FINGER ON THE PREVIEW MOVES THE CLIP THAT IS SELECTED, and otherwise the
     page. The preview is a third of a phone's screen, and it held on to every
     swipe whether or not there was anything in it to move. */
  function touchRule(cv) {
    cv = cv || previewCanvas(); if (!cv) return;
    var s = S(), st = s && s.getState(), on = !!st && (st.clips || []).some(function (c) { return c.id === st.selectedClipId && c.kind !== 'audio'; });
    var want = on ? 'none' : 'pan-y'; if (cv.style.touchAction !== want) cv.style.touchAction = want;
  }

  var tap = null;
  function onDown(e) {
    tap = null;
    var s = S(); if (!s || e.button > 0) return;
    var cv = previewCanvas();
    if (!cv) return;
    var st = s.getState();

    /* A corner handle: resize, measured from the clip's own middle. */
    var hd = e.target && e.target.closest && e.target.closest('.ncmove-h');
    if (hd) {
      var rc = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
      if (!rc) return;
      var rb = boxOf(st, rc, cv);
      drag = { id: rc.id, resize: true, cx: rb.cx, cy: rb.cy,
               d0: Math.max(6, Math.hypot(e.clientX - rb.cx, e.clientY - rb.cy)),
               fromS: (rc.transform && rc.transform.scale != null) ? rc.transform.scale : 1,
               keys: copyKeys(rc.keyframes), moved: false };
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      try { hd.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (e.target !== cv) return;

    var clip = hit(st, cv, e.clientX, e.clientY) || target(st);
    if (!clip) return;

    /* History is pushed once, when the clip first actually moves (see
       onMove) — so the whole gesture is a single step back rather than sixty,
       and a plain click, which only selects, is not a step at all. Found on
       a bug hunt: every click on the preview added an Undo that undid
       nothing. */
    /* A finger that lands on a clip nobody has chosen is usually on its way to
       scroll the page: it chooses the clip if it lifts again where it was, and
       moves nothing. Once the clip is chosen, a finger drags it. */
    if (e.pointerType === 'touch' && clip.id !== st.selectedClipId) { tap = { id: clip.id, x: e.clientX, y: e.clientY }; return; }
    if (clip.id !== st.selectedClipId && typeof st.selectClip === 'function') st.selectClip(clip.id);

    drag = {
      id: clip.id,
      startX: e.clientX, startY: e.clientY,
      fromX: (clip.transform && clip.transform.positionX) || 0,
      fromY: (clip.transform && clip.transform.positionY) || 0,
      keys: copyKeys(clip.keyframes),
      axis: null, moved: false
    };
    cv.style.cursor = 'grabbing';
    /* Stops the drag from selecting the panel's labels, and on a touchscreen
       stops the page scrolling under the finger. */
    if (e.cancelable) e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
  }

  function onMove(e) {
    var cv = previewCanvas();
    if (!drag) {
      /* Nothing held: just say the frame is grabbable when there is something
         in it to grab. */
      if (cv) {
        var s0 = S();
        cv.style.cursor = (s0 && target(s0.getState())) ? 'grab' : '';
        touchRule(cv);
      }
      return;
    }
    var s = S(); if (!s || !cv) return;
    var r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;

    if (!drag.pushed) { drag.past = s.getState().past; drag.was = (s.getState().clips || []).filter(function (c) { return c.id === drag.id; })[0]; }
    if (!drag.pushed && (drag.resize || Math.abs(e.clientX - (drag.startX || 0)) + Math.abs(e.clientY - (drag.startY || 0)) > 2)) {
      drag.pushed = true;
      try { var hs = s.getState(); if (typeof hs.pushHistory === 'function') hs.pushHistory(); } catch (err) {}
    }
    if (drag.resize) {
      var f = Math.max(.02, Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) / drag.d0);
      var ns = Math.max(.02, Math.min(20, drag.fromS * f));
      f = ns / (drag.fromS || 1);
      drag.moved = true;
      s.getState().updateClipTransform(drag.id, { scale: +ns.toFixed(4) });
      if (drag.fromS && drag.keys.scale && drag.keys.scale.length) {
        var rk = copyKeys(drag.keys);
        rk.scale.forEach(function (q) { q.value = +(q.value * f).toFixed(4); });
        setKeys(drag.id, rk);
      }
      var lab = document.getElementById('ncmove-size');
      if (lab) { lab.style.display = 'block'; lab.textContent = Math.round(ns * 100) + '%'; }
      queueSync();
      if (e.cancelable) e.preventDefault();
      return;
    }

    var dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true;
    if (!drag.moved) return;                 /* a press that has not gone anywhere moves nothing */

    /* Shift locks to whichever way the hand committed first, decided once so
       the lock does not flip about mid-drag. */
    if (e.shiftKey) {
      if (!drag.axis) drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      if (drag.axis === 'x') dy = 0; else dx = 0;
    } else drag.axis = null;

    var nx = clamp(drag.fromX + 2 * dx / r.width);
    var ny = clamp(drag.fromY + 2 * dy / r.height);
    var sx = snap(nx, e.altKey), sy = snap(ny, e.altKey);

    s.getState().updateClipTransform(drag.id, { positionX: sx, positionY: sy });
    /* A clip with a move on it is wherever its keyframes say: carry them. */
    if ((drag.keys.positionX && drag.keys.positionX.length) || (drag.keys.positionY && drag.keys.positionY.length)) {
      var mk = copyKeys(drag.keys), ox = sx - drag.fromX, oy = sy - drag.fromY;
      (mk.positionX || []).forEach(function (q) { q.value = +(q.value + ox).toFixed(4); });
      (mk.positionY || []).forEach(function (q) { q.value = +(q.value + oy).toFixed(4); });
      setKeys(drag.id, mk);
    }
    queueSync();
    showGuide(cv, sx !== nx ? sx : null, sy !== ny ? sy : null);
    if (e.cancelable) e.preventDefault();
  }

  /* The browser took the finger for itself (a scroll, a second finger, a call
     coming in): that was not a drag, so the clip goes back and there is nothing
     to undo. */
  function onCancel() {
    tap = null;
    if (drag && drag.pushed && drag.was) {
      var s = S(), was = drag.was, past = drag.past;
      try { s.setState({ clips: s.getState().clips.map(function (c) { return c.id === was.id ? was : c; }), past: past }); } catch (e) {}
    }
    onUp();
  }
  function onUp(e) {
    if (tap && e && e.type === 'pointerup') {
      var t0 = tap; tap = null;
      if (Math.abs(e.clientX - t0.x) + Math.abs(e.clientY - t0.y) < 12) { try { S().getState().selectClip(t0.id); } catch (err) {} }
    }
    if (!drag) return;
    drag = null;
    hideGuide();
    var lab = document.getElementById('ncmove-size'); if (lab) lab.style.display = 'none';
    var cv = previewCanvas();
    if (cv) cv.style.cursor = 'grab';
    queueSync();
  }

  /* Arrows for the last few pixels, which is the one thing a mouse is bad at.
     Ignored while typing, or a title's caption would move instead of edit. */
  function onKey(e) {
    if (!/^Arrow/.test(e.key)) return;
    var el = document.activeElement;
    if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
    var s = S(); if (!s) return;
    var st = s.getState();
    var clip = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    if (!clip || clip.kind === 'audio') return;

    var step = e.shiftKey ? NUDGE_BIG : NUDGE;
    var t = clip.transform || {};
    var x = t.positionX || 0, y = t.positionY || 0;
    if (e.key === 'ArrowLeft') x -= step;
    else if (e.key === 'ArrowRight') x += step;
    else if (e.key === 'ArrowUp') y -= step;
    else y += step;

    if (typeof st.pushHistory === 'function') st.pushHistory();
    st.updateClipTransform(clip.id, { positionX: clamp(x), positionY: clamp(y) });
    e.preventDefault();
  }

  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onMove, true);
  addEventListener('pointerup', onUp, true);
  addEventListener('pointercancel', onCancel, true);
  /* Released over another window, or over devtools: without this the clip
     stays stuck to the cursor. */
  addEventListener('blur', onUp);
  addEventListener('keydown', onKey);

  /* Keep the outline where the clip is: on every change to the project, and
     when the window or the layout moves the canvas. */
  (function follow() {
    var s = S();
    if (!s || !s.subscribe) { setTimeout(follow, 300); return; }
    s.subscribe(queueSync);
    addEventListener('resize', queueSync);
    addEventListener('scroll', queueSync, true);
    setInterval(queueSync, 600);
    queueSync();
  })();

  window.NCMove = {
    box: function () { var s = S(), cv = previewCanvas(); if (!s || !cv) return null; var st = s.getState();
      var c = (st.clips || []).filter(function (x) { return x.id === st.selectedClipId; })[0]; return c ? boxOf(st, c, cv) : null; },
    canvas: previewCanvas,
    target: function () { var s = S(); return s ? target(s.getState()) : null; },
    dragging: function () { return !!drag; }
  };
})();
