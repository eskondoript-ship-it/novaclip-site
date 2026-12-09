/* ============================================================================
   NOVACLIP — THE TIMELINE'S OWN RULES, PUT RIGHT            editor-core.js
   ============================================================================
   Found in a bug hunt by doing what a person does — dragging a clip's edge,
   moving a slider and pressing Undo, cutting a clip that fades — and looking
   at what the project held afterwards. Each of these was measured before it
   was changed; the scripts are in scratchpad/hunt4.

   1. UNDO DID NOT KNOW ABOUT SLIDERS, AND KNEW TOO MUCH ABOUT DRAGS.
      The editor keeps Undo steps by hand: an action calls pushHistory() and
      then changes something. Every slider and field in the right-hand
      column — position, scale, colour, effects, speed, the words of a title,
      the green screen, volume — changed the clip and never called it. So
      Ctrl+Z after "make it brighter" skipped the brightness and undid
      whatever came before it: usually adding the clip. And dragging a clip
      along the timeline called it on every movement of the mouse: one drag
      was ten to twenty steps, and since only fifty are kept, three drags
      erased everything before them.
        - a change made from the controls now gets one step, when it starts
          (one slider drag is one step; typing is one step until you pause);
        - a drag on the timeline is one step, however far it goes.

   2. TRIMMING THE LEFT EDGE DID NOT TRIM. It moved the clip's start and
      shortened it, and left the footage where it was — so the START of the
      video stayed and the END was cut off instead. Dragging the left edge
      now removes what it passes over, as the right edge always has.

   3. A CLIP COULD BE STRETCHED PAST THE END OF ITS VIDEO. A 20-second file
      dragged out to 33 seconds: thirteen seconds of nothing. A clip of video
      or sound now stops where its file does (pictures, titles and freeze
      frames have no end and are left alone).

   4. CUTTING A CLIP THAT FADES gave both halves both fades: the picture and
      the sound dipped out and back in at the cut. The first half keeps the
      way in, the second the way out, and a title does not play its entrance
      a second time.

   5. DUPLICATE put the copy on top of whatever came next on that track. The
      clips after it now move along to make room.

   6. A LOCKED TRACK COULD STILL BE EDITED from the keyboard: Delete removed
      its selected clip. Deleting, moving, trimming, cutting and duplicating
      a clip on a locked track are refused, with a line saying why.

   7. DELETE AND SPACE WITH A DROPDOWN FOCUSED went to the editor instead of
      the dropdown: Delete removed the selected clip. (Lower down.)

   8. ONE BAD FRAME FROZE THE PREVIEW FOR GOOD. The preview draws a frame and
      then asks for the next one — in that order, on one line. So anything
      that threw while drawing (a colour a browser will not parse, a clip
      with a part of its data missing, an effect on a bad day) meant the next
      frame was never asked for: the picture stopped and stayed stopped until
      the page was reloaded. And a clip that threw took every clip drawn
      after it with it, and left the canvas turned, faded or masked the way
      it was at the moment it failed.
        - editor.html now asks for the next frame whatever happened to this
          one;
        - each clip is drawn inside __ncSafeClip (below): if it throws, the
          canvas is put back exactly as it was before that clip and the
          rest of the frame is drawn as if the clip were not there;
        - a clip whose data is missing a part (no transform, no text, no
          speed...) is given the ordinary one before the screen sees it —
          three of those did not just blank the preview, they took the whole
          editor off the page.

   9. UNDO AFTER REMOVING A VIDEO FROM THE LIBRARY BROUGHT BACK HALF OF IT.
      Remove on a library tile deletes the file's entry and every clip cut
      from it, in one press and without asking. Undo put the clips back —
      Undo only knows about tracks, clips, markers and settings — and not the
      file, so the timeline filled with clips that drew nothing and could not
      be repaired. A removed entry is now remembered, and when an Undo (or a
      Redo) leaves a clip pointing at one, it is put back in the library.

  10. TWO VIDEOS ADDED FROM THE LIBRARY LANDED ON TOP OF EACH OTHER. The +
      on a library tile puts the clip at the playhead on the first video
      track — so the second video somebody adds sits exactly on the first:
      one picture hidden under the other, both soundtracks playing. A video
      file that would land on another video file on the same track is put
      after the last one instead. Pictures, stickers, titles and sounds are
      left where they are asked for, because laying those over a video is
      the point of them.

  11. SPEED CHANGED WHAT WAS IN THE CLIP INSTEAD OF HOW LONG IT WAS. A
      10-second clip slowed to half speed stayed 10 seconds and showed only
      its first five; made 2x, it was cut to fit the file and stayed cut when
      the speed went back — so sliding the Speed control too far and back
      again threw away part of the clip. A clip now keeps the same stretch of
      its file at any speed: twice as fast is half as long, half as fast is
      twice as long, and back again restores it. Keyframes keep their place
      in the picture, and the clips after it on the same lane move along with
      its end (only that lane, the rule editor-tidy.js uses for a cut).

  12. THE SAME MARKER TWICE. Pressing the marker key twice without moving
      left two markers on one spot, one hidden under the other, and two
      Undos to clear what looked like one. A second marker on the same frame
      is not added. A clip is also no longer moved to a track that does not
      exist (it vanished from the timeline but stayed in the project).

   HOW IT ATTACHES. The store's actions are replaced with versions that do the
   above and then call the original — the same way editor-moves.js corrects
   the cut for sped-up clips, and this waits for that to be in place so the
   two stack instead of racing. Nothing in the bundle is edited for this file.

   NEW FILE: it is in sw.js SHELL and has a script tag in editor.html.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_CORE) return;

  function store() { return window.__ncStore || null; }
  function state() { var s = store(); return s ? s.getState() : null; }
  function clipOf(id) { var st = state(), cs = (st && st.clips) || []; for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i]; return null; }
  function assetOf(id) { var st = state(), as = (st && st.assets) || []; for (var i = 0; i < as.length; i++) if (as[i].id === id) return as[i]; return null; }
  function trackOf(id) { var st = state(), ts = (st && st.tracks) || []; for (var i = 0; i < ts.length; i++) if (ts[i].id === id) return ts[i]; return null; }
  function rateOf(c) { var r = c && c.speed && +c.speed.rate; return r > 0 && isFinite(r) ? r : 1; }

  /* ---- a line of text for the person, when something is refused ----------- */
  var toast = null, toastT = 0;
  function say(text) {
    try {
      if (!toast) {
        toast = document.createElement('div');
        toast.className = 'nccore-say';
        toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
        toast.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:10050;max-width:min(92vw,460px);' +
          'padding:9px 14px;border-radius:10px;background:#12141c;color:#fff;font:600 13px/1.35 system-ui,sans-serif;' +
          'border:1px solid rgba(255,255,255,.16);box-shadow:0 8px 28px rgba(0,0,0,.45);pointer-events:none;text-align:center';
        document.body.appendChild(toast);
      }
      toast.textContent = text; toast.style.display = 'block';
      clearTimeout(toastT); toastT = setTimeout(function () { if (toast) toast.style.display = 'none'; }, 2600);
    } catch (e) {}
  }
  function locked(trackId) { var t = trackOf(trackId); return !!(t && t.locked); }
  function refuseIfLocked(clip, alsoTrack) {
    if (!clip) return false;
    if (locked(clip.trackId) || (alsoTrack && locked(alsoTrack))) { say('That track is locked. Unlock it to change its clips.'); return true; }
    return false;
  }

  /* ---- what the person is doing right now --------------------------------- */
  var gesture = 0, down = false, inEvent = false, inT = 0;
  function mark() { inEvent = true; clearTimeout(inT); inT = setTimeout(function () { inEvent = false; }, 0); }
  window.addEventListener('pointerdown', function () { gesture++; down = true; }, true);
  window.addEventListener('pointerup', function () { down = false; }, true);
  window.addEventListener('pointercancel', function () { down = false; }, true);
  ['input', 'change', 'click', 'keydown'].forEach(function (t) { window.addEventListener(t, mark, true); });

  /* 7. DELETE, WITH A DROPDOWN IN YOUR HAND, DELETED THE CLIP. The editor's
     keys step aside for a text box but not for a <select>: choose a blend
     mode, press Backspace or Delete, and the selected clip was gone. Space
     did not open the list either — it played the video. With a dropdown
     focused those keys are now the dropdown's. */
  window.addEventListener('keydown', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'SELECT') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.stopPropagation(); e.preventDefault(); }
    else if (e.key === ' ' || e.code === 'Space') e.stopPropagation();
  }, true);

  var origPush = null, lastPushAt = -1e9, pushCtx = '', lastCtx = '', lastCtxGesture = -1;
  var recent = {}, stats = { steps: 0, merged: 0, edits: 0, last: [] };
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  function push() {
    if (pushCtx) {
      /* from inside a timeline drag: the first movement makes the step */
      if (down && pushCtx === lastCtx && gesture === lastCtxGesture) { stats.merged++; return; }
      lastCtx = pushCtx; lastCtxGesture = gesture;
    }
    lastPushAt = now(); stats.steps++;
    return origPush.apply(this, arguments);
  }

  function same(a, b) { if (a === b) return true; try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } }
  /* A change made from the controls. `cur` is what the patch is laid over. */
  function step(name, id, patch, cur) {
    if (!inEvent || !origPush) return;
    var keys = patch && typeof patch === 'object' ? Object.keys(patch) : [String(patch)];
    if (cur && patch && typeof patch === 'object') {
      var real = false;
      for (var i = 0; i < keys.length; i++) if (!same(cur[keys[i]], patch[keys[i]])) { real = true; break; }
      if (!real) return;                                   /* nothing would change: not a step */
    }
    var t = now(), key = name + ':' + id + ':' + keys.sort().join(',');
    stats.last.push(key); if (stats.last.length > 12) stats.last.shift();
    /* Remembered per control, not as "the last thing changed": the bundle
       names an untitled project after its first file from inside somebody
       else's event, and that landing between two movements of one slider
       must not cut the slider's step in two. */
    var was = recent[key], cont = !!was && (t - was.at < 1000 || (down && gesture === was.gesture));
    recent[key] = { at: t, gesture: gesture };
    if (cont) return;                                      /* the same slider, still moving */
    if (t - lastPushAt < 250) return;                      /* whoever started this already made the step */
    stats.edits++;
    try { state().pushHistory(); } catch (e) {}
  }

  /* ---- 8. a frame survives a clip that throws -------------------------------
     A canvas keeps a stack of saved states, and a draw that throws half way
     leaves its own on it: the next clip is drawn rotated, see-through or
     clipped to the last one's shape. The stack cannot be asked how deep it
     is, so save and restore are counted on each context the first time it is
     seen, and a failed clip is unwound to where it started. */
  var gone = {};                           /* library entries removed this session, by id */
  var drawStats = { failed: 0, last: '', clips: {} };
  function counted(ctx) {
    if (ctx.__ncCounted) return ctx;
    try {
      var proto = Object.getPrototypeOf(ctx), save = proto.save, restore = proto.restore;
      ctx.__ncDepth = 0;
      ctx.save = function () { this.__ncDepth++; return save.call(this); };
      ctx.restore = function () { if (this.__ncDepth > 0) this.__ncDepth--; return restore.call(this); };
      ctx.__ncCounted = true;
    } catch (e) {}
    return ctx;
  }
  function unwind(ctx, to) {
    var guard = 0;
    while (ctx.__ncCounted && ctx.__ncDepth > to && guard++ < 64) ctx.restore();
  }
  window.__ncCountCtx = counted;
  window.__ncUnwind = unwind;
  window.__ncSafeClip = function (ctx, clip, draw) {
    counted(ctx);
    var at = ctx.__ncDepth | 0;
    try { draw(); return true; }
    catch (e) {
      unwind(ctx, at);
      drawStats.failed++;
      drawStats.last = String((e && e.message) || e).slice(0, 200);
      var id = (clip && clip.id) || '?';
      if (!drawStats.clips[id]) {                            /* said once per clip, not sixty times a second */
        drawStats.clips[id] = drawStats.last;
        try { console.warn('[NovaClip] a clip could not be drawn and was left out of the frame:', clip && clip.name, '—', drawStats.last); } catch (x) {}
      }
      return false;
    }
  };

  /* ---- 8. a clip with a part missing gets the ordinary one ------------------
     The same shapes the editor gives a new clip. Only what is MISSING or of
     the wrong kind is filled in; a value that is there is never changed. */
  var PARTS = {
    transform: { positionX: 0, positionY: 0, scale: 1, stretchX: 1, rotation: 0, opacity: 1, anchorX: .5, anchorY: .5, flipH: false, flipV: false,
                 crop: { top: 0, right: 0, bottom: 0, left: 0 }, cornerRadius: 0, skewX: 0, skewY: 0, perspective: 0, blendMode: 'normal' },
    color: { exposure: 0, gamma: 0, lift: 0, gain: 0, temperature: 0, tint: 0, vibrance: 0, saturation: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0, brightness: 0, contrast: 0, hue: 0 },
    effects: {},
    speed: { rate: 1, reverse: false, freezeFrame: false, freezeAt: 0 },
    text: { content: 'Your Text Here', fontFamily: 'Inter', fontSize: 96, fontWeight: 700, color: '#ffffff', align: 'center', letterSpacing: 0, lineHeight: 1.2,
            stroke: 0, strokeColor: '#000000', shadow: false, shadowColor: '#000000', shadowBlur: 8, glow: false, glowColor: '#3b82f6',
            gradient: false, gradientFrom: '#60a5fa', gradientTo: '#a855f7', animation: 'fade', background: false, backgroundColor: '#000000',
            backgroundOpacity: 0.5, uppercase: false },
    chromaKey: { enabled: false, keyColor: '#00ff00', tolerance: 0.4, softness: 0.1, edgeFeather: 0.5, spillSuppression: 0 },
    keyframes: {}
  };
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  /* Asked of the canvas itself, so anything it can read (a name, rgb(), hsl(),
     a hex of any length) is left alone, and only what it cannot is replaced. */
  var colourSeen = {}, colourCtx = null;
  function okColour(v) {
    if (typeof v !== 'string' || !v) return false;
    if (v in colourSeen) return colourSeen[v];
    var good = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v);
    if (!good) {
      try {
        colourCtx = colourCtx || document.createElement('canvas').getContext('2d');
        colourCtx.fillStyle = '#010203'; colourCtx.fillStyle = v;
        var a = colourCtx.fillStyle;
        colourCtx.fillStyle = '#040506'; colourCtx.fillStyle = v;
        good = a === colourCtx.fillStyle;                    /* unreadable: the canvas keeps whatever it had */
      } catch (e) { good = false; }
    }
    colourSeen[v] = good;
    return good;
  }
  function mend(c) {
    if (!isObj(c)) return c;
    var out = null, k;
    function set(key, val) { if (!out) out = Object.assign({}, c); out[key] = val; }
    for (k in PARTS) if (!isObj(c[k])) set(k, JSON.parse(JSON.stringify(PARTS[k])));
    var tr = (out || c).transform;
    if (!isObj(tr.crop)) set('transform', Object.assign({}, tr, { crop: { top: 0, right: 0, bottom: 0, left: 0 } }));
    var tx = (out || c).text, fix = null;
    if (typeof tx.content !== 'string') (fix = fix || {}).content = tx.content == null ? '' : String(tx.content);
    /* a colour the canvas cannot read throws in the middle of drawing a title */
    ['color', 'strokeColor', 'shadowColor', 'glowColor', 'gradientFrom', 'gradientTo', 'backgroundColor'].forEach(function (f) {
      if (!okColour(tx[f])) (fix = fix || {})[f] = PARTS.text[f];
    });
    if (fix) set('text', Object.assign({}, tx, fix));
    var kf = (out || c).keyframes, bad = false, nk = {};
    for (k in kf) { if (Array.isArray(kf[k])) nk[k] = kf[k]; else bad = true; }
    if (bad) set('keyframes', nk);
    if (!(c.duration > 0) || !isFinite(c.duration)) set('duration', 1);
    if (!(c.start >= 0) || !isFinite(c.start)) set('start', 0);
    return out || c;
  }
  var mending = false, mended = 0;
  function mendAll(st) {
    if (mending || !st || !Array.isArray(st.clips)) return;
    var changed = false, next = st.clips.map(function (c) { var m = mend(c); if (m !== c) changed = true; return m; });
    if (!changed) return;
    mending = true; mended++;
    try { store().setState({ clips: next }); } finally { mending = false; }
  }

  /* ---- the replacements ---------------------------------------------------- */
  function install() {
    var st = state();
    if (!st || typeof st.pushHistory !== 'function') return false;
    var next = {};
    function wrap(name, make) {
      var orig = st[name];
      if (typeof orig !== 'function' || orig.__ncCore) return;
      var fn = make(orig); fn.__ncCore = true;
      if (orig.__ncFixed) fn.__ncFixed = true;            /* editor-moves.js looks for this on splitClip */
      next[name] = fn;
    }

    if (!st.pushHistory.__ncCore) { origPush = st.pushHistory; push.__ncCore = true; next.pushHistory = push; }

    wrap('moveClip', function (orig) { return function (id, start, trackId) {
      var c = clipOf(id);
      if (refuseIfLocked(c, trackId)) return;
      /* 12. only to a track that exists, and only to a time that is a time */
      if (c) {
        if (trackId != null && !trackOf(trackId)) trackId = c.trackId;
        start = +start; if (!isFinite(start)) start = c.start;
      }
      pushCtx = 'move:' + id;
      try { return orig.call(this, id, start, trackId); } finally { pushCtx = ''; }
    }; });

    /* 12. one marker to a frame */
    wrap('addMarker', function (orig) { return function (time) {
      var t = +time, rest = Array.prototype.slice.call(arguments, 1);
      if (!isFinite(t)) return;
      t = Math.max(0, t);
      try {
        var ms = state().markers || [];
        for (var i = 0; i < ms.length; i++) if (Math.abs((+ms[i].time || 0) - t) < 1 / 60) { say('There is already a marker here'); return; }
      } catch (e) {}
      return orig.apply(this, [t].concat(rest));
    }; });

    wrap('resizeClip', function (orig) { return function (id, start, dur) {
      var c = clipOf(id);
      if (!c) return orig.apply(this, arguments);
      if (refuseIfLocked(c)) return;
      start = Math.max(0, +start || 0); dur = Math.max(.1, +dur || 0);
      var a = c.assetId ? assetOf(c.assetId) : null, rate = rateOf(c), src = +c.sourceStart || 0;
      var media = (c.kind === 'video' || c.kind === 'audio') && a && (a.kind === 'video' || a.kind === 'audio');
      var frozen = !!(c.speed && c.speed.freezeFrame);
      var ends = media && !frozen && a.duration > 0 && isFinite(a.duration);
      var oldEnd = c.start + c.duration, newSrc = src;
      var left = Math.abs((start + dur) - oldEnd) < 1e-6 && Math.abs(start - c.start) > 1e-9;
      if (left && media && !frozen) {
        newSrc = src + (start - c.start) * rate;
        if (newSrc < 0) {                                  /* pulled out further than the file goes back */
          start = Math.max(0, c.start - src / rate); newSrc = Math.max(0, src - (c.start - start) * rate); dur = oldEnd - start;
        }
      }
      if (ends) {
        var most = (a.duration - newSrc) / rate;
        if (most > .1 && dur > most) dur = most;
      }
      pushCtx = 'resize:' + id;
      try { orig.call(this, id, start, dur); } finally { pushCtx = ''; }
      if (Math.abs(newSrc - src) > 1e-9) {
        var s2 = state();
        store().setState({ clips: s2.clips.map(function (x) { return x.id === id ? Object.assign({}, x, { sourceStart: +newSrc.toFixed(5) }) : x; }) });
      }
    }; });

    wrap('splitClip', function (orig) { return function (id, at) {
      var before = clipOf(id);
      if (refuseIfLocked(before)) return;
      var r = orig.apply(this, arguments);
      try {
        var s2 = state();
        if (!before || !(at > before.start + 1e-9 && at < before.start + before.duration - 1e-9)) return r;
        var second = null;
        for (var i = 0; i < s2.clips.length; i++) { var x = s2.clips[i]; if (x.id === s2.selectedClipId && x.id !== id && x.trackId === before.trackId && Math.abs(x.start - at) < 1e-6) second = x; }
        if (!second) return r;
        var fades = before.transitionIn || before.transitionOut || before.fadeIn > 0 || before.fadeOut > 0;
        var entrance = before.kind === 'text' && before.text && before.text.animation && before.text.animation !== 'none';
        if (!fades && !entrance) return r;
        store().setState({ clips: s2.clips.map(function (x) {
          if (x.id === id) { var a = Object.assign({}, x); delete a.transitionOut; a.fadeOut = 0; return a; }
          if (x.id === second.id) {
            var b = Object.assign({}, x); delete b.transitionIn; b.fadeIn = 0;
            if (entrance) b.text = Object.assign({}, x.text, { animation: 'none' });
            return b;
          }
          return x;
        }) });
      } catch (e) {}
      return r;
    }; });

    wrap('duplicateClip', function (orig) { return function (id) {
      var c = clipOf(id);
      if (refuseIfLocked(c)) return;
      var r = orig.apply(this, arguments);
      try {
        var s2 = state(), copy = null, i;
        for (i = 0; i < s2.clips.length; i++) if (s2.clips[i].id === s2.selectedClipId) copy = s2.clips[i];
        if (!c || !copy || copy.id === id) return r;
        var end = copy.start + copy.duration, hit = false;
        for (i = 0; i < s2.clips.length; i++) {
          var x = s2.clips[i];
          if (x.id !== copy.id && x.trackId === copy.trackId && x.start < end - 1e-6 && x.start + x.duration > copy.start + 1e-6 && x.start >= copy.start - 1e-6) hit = true;
        }
        if (hit) store().setState({ clips: s2.clips.map(function (x) {
          return (x.id !== copy.id && x.trackId === copy.trackId && x.start >= copy.start - 1e-6) ? Object.assign({}, x, { start: +(x.start + copy.duration).toFixed(5) }) : x;
        }) });
      } catch (e) {}
      return r;
    }; });

    /* 9. what was removed from the library, in case Undo wants it back */
    wrap('removeAsset', function (orig) { return function (id) {
      try { var a = assetOf(id); if (a) gone[id] = a; } catch (e) {}
      return orig.apply(this, arguments);
    }; });
    ['undo', 'redo'].forEach(function (name) {
      wrap(name, function (orig) { return function () {
        var r = orig.apply(this, arguments);
        try {
          var s2 = state(), have = {}, back = [], i;
          for (i = 0; i < s2.assets.length; i++) have[s2.assets[i].id] = 1;
          for (i = 0; i < s2.clips.length; i++) {
            var aid = s2.clips[i].assetId;
            if (aid && !have[aid] && gone[aid]) { have[aid] = 1; back.push(gone[aid]); }
          }
          if (back.length) store().setState({ assets: s2.assets.concat(back) });
        } catch (e) {}
        return r;
      }; });
    });

    /* 10. a video does not land on a video */
    wrap('addClipFromAsset', function (orig) { return function (assetId, trackId, start) {
      var before = {}, i;
      try { (state().clips || []).forEach(function (c) { before[c.id] = 1; }); } catch (e) {}
      var r = orig.apply(this, arguments);
      try {
        var s2 = state(), made = null, asset = assetOf(assetId);
        if (!asset || asset.kind !== 'video') return r;
        for (i = 0; i < s2.clips.length; i++) if (!before[s2.clips[i].id] && s2.clips[i].assetId === assetId) made = s2.clips[i];
        if (!made) return r;
        var end = 0, hit = false, a0 = made.start, a1 = made.start + made.duration;
        for (i = 0; i < s2.clips.length; i++) {
          var x = s2.clips[i], xa = x.assetId ? assetOf(x.assetId) : null;
          if (x.id === made.id || x.trackId !== made.trackId || !xa || xa.kind !== 'video') continue;
          end = Math.max(end, x.start + x.duration);
          if (x.start < a1 - 1e-6 && x.start + x.duration > a0 + 1e-6) hit = true;
        }
        if (hit) store().setState({ clips: s2.clips.map(function (x) { return x.id === made.id ? Object.assign({}, x, { start: +end.toFixed(5) }) : x; }) });
      } catch (e) {}
      return r;
    }; });

    ['deleteClip', 'rippleDelete'].forEach(function (name) {
      wrap(name, function (orig) { return function (id) {
        if (refuseIfLocked(clipOf(id))) return;
        return orig.apply(this, arguments);
      }; });
    });

    /* the controls: (id, patch) laid over one part of the clip */
    var PART = { updateClip: null, updateClipTransform: 'transform', updateClipColor: 'color', updateClipEffects: 'effects',
                 updateClipSpeed: 'speed', updateClipText: 'text', updateClipChroma: 'chromaKey' };
    Object.keys(PART).forEach(function (name) {
      wrap(name, function (orig) { return function (id, patch) {
        try { var c = clipOf(id); if (c) step(name, id, patch, PART[name] ? (c[PART[name]] || {}) : c); } catch (e) {}
        return orig.apply(this, arguments);
      }; });
    });
    /* 11. SPEED CHANGES THE LENGTH, NOT THE CONTENT (see 11 at the top).
       The same stretch of the file before and after: twice as fast is half
       as long, half as fast is twice as long. Keyframes keep their place in
       the picture, and whatever follows on the same lane moves along so the
       clip neither runs into its neighbour nor leaves a hole behind it. */
    var speedInner = next.updateClipSpeed;
    if (speedInner) {
      var speed = function (id, patch) {
        var before = clipOf(id), r0 = rateOf(before);
        if (patch && 'rate' in patch) {
          var want = +patch.rate;
          if (!(want > 0) || !isFinite(want)) { patch = Object.assign({}, patch); delete patch.rate; }
          else if (want < .1 || want > 10) patch = Object.assign({}, patch, { rate: Math.min(10, Math.max(.1, want)) });
        }
        var r = speedInner.call(this, id, patch);
        try {
          var c = clipOf(id), a = c && c.assetId ? assetOf(c.assetId) : null;
          var media = c && a && (c.kind === 'video' || c.kind === 'audio') && (a.kind === 'video' || a.kind === 'audio');
          var frozen = !!(c && c.speed && c.speed.freezeFrame) || !!(before && before.speed && before.speed.freezeFrame);
          if (media && !frozen) {
            var r1 = rateOf(c), dur = c.duration, k = 1;
            if (Math.abs(r1 - r0) > 1e-9) { k = r0 / r1; dur = Math.max(.1, c.duration * k); }
            if (a.duration > 0 && isFinite(a.duration)) {
              var most = (a.duration - (+c.sourceStart || 0)) / r1;
              if (most > .1 && dur > most + 1e-6) dur = most;
            }
            var by = dur - c.duration;
            if (Math.abs(by) > 1e-6) {
              var s2 = state(), end = c.start + c.duration, kk = dur / c.duration;
              store().setState({ clips: s2.clips.map(function (x) {
                if (x.id === id) {
                  var y = Object.assign({}, x, { duration: +dur.toFixed(5) });
                  if (x.keyframes && typeof x.keyframes === 'object' && !Array.isArray(x.keyframes)) {
                    var kf = {}, any = false;
                    Object.keys(x.keyframes).forEach(function (p) {
                      var list = x.keyframes[p];
                      kf[p] = Array.isArray(list) ? list.map(function (f) {
                        if (!f || typeof f.time !== 'number') return f;
                        any = true; return Object.assign({}, f, { time: +Math.min(dur, Math.max(0, f.time * kk)).toFixed(4) });
                      }) : list;
                    });
                    if (any) y.keyframes = kf;
                  } else if (Array.isArray(x.keyframes) && x.keyframes.length) {
                    y.keyframes = x.keyframes.map(function (f) {
                      return f && typeof f.time === 'number' ? Object.assign({}, f, { time: +Math.min(dur, Math.max(0, f.time * kk)).toFixed(4) }) : f;
                    });
                  }
                  return y;
                }
                if (x.trackId === c.trackId && x.start >= end - 1e-4) return Object.assign({}, x, { start: +Math.max(0, x.start + by).toFixed(5) });
                return x;
              }) });
            }
          }
        } catch (e) {}
        return r;
      };
      speed.__ncCore = true; next.updateClipSpeed = speed;
    }

    wrap('setClipTransition', function (orig) { return function (id, side, val) {
      try { var c = clipOf(id), k = side === 'in' ? 'transitionIn' : 'transitionOut', p = {}; p[k] = val; if (c) step('transition', id, p, c); } catch (e) {}
      return orig.apply(this, arguments);
    }; });
    wrap('updateSettings', function (orig) { return function (patch) {
      /* not the name: the bundle sets that by itself, and un-naming a
         project is not something Undo should spend a press on */
      try { var ks = patch && typeof patch === 'object' ? Object.keys(patch) : []; if (!(ks.length === 1 && ks[0] === 'name')) step('settings', 'project', patch, state().settings || {}); } catch (e) {}
      return orig.apply(this, arguments);
    }; });
    ['updateKeyframe', 'removeKeyframe', 'removeMarker'].forEach(function (name) {
      wrap(name, function (orig) { return function (a, b, c) {
        try { step(name, String(a) + ':' + String(b) + ':' + (typeof c === 'string' ? c : ''), name, null); } catch (e) {}
        return orig.apply(this, arguments);
      }; });
    });

    if (Object.keys(next).length) store().setState(next);
    return true;
  }

  function start() {
    var tries = 0, iv = setInterval(function () {
      var s = store(), st = s && s.getState && s.getState();
      /* after editor-moves.js has put its cut in place, or three seconds */
      if (st && st.splitClip && (st.splitClip.__ncFixed || tries > 30)) {
        clearInterval(iv);
        install();
        var seenClips = null;
        try { mendAll(st); } catch (e) {}
        s.subscribe(function (n) {
          if (n.pushHistory && !n.pushHistory.__ncCore || n.splitClip && !n.splitClip.__ncCore) install();
          /* before the screen sees them: a subscriber runs as the store
             changes, the screen is redrawn after */
          if (n.clips !== seenClips) { seenClips = n.clips; try { mendAll(n); } catch (e) {} }
        });
      } else if (++tries > 300) clearInterval(iv);
    }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.NC_CORE = { say: say, stats: stats, locked: locked, draw: drawStats, mend: mend, mended: function () { return mended; }, installed: function () { var st = state(); return !!(st && st.pushHistory && st.pushHistory.__ncCore); } };
})();
