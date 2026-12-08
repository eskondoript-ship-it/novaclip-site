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
      pushCtx = 'move:' + id;
      try { return orig.apply(this, arguments); } finally { pushCtx = ''; }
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
    /* Faster uses the file up sooner: a clip made 2x must not be left longer
       than half of what remains of its video (see 3 at the top). */
    var speedInner = next.updateClipSpeed;
    if (speedInner) {
      var speed = function (id, patch) {
        var r = speedInner.apply(this, arguments);
        try {
          var c = clipOf(id), a = c && c.assetId ? assetOf(c.assetId) : null;
          if (c && a && (c.kind === 'video' || c.kind === 'audio') && (a.kind === 'video' || a.kind === 'audio') &&
              a.duration > 0 && isFinite(a.duration) && !(c.speed && c.speed.freezeFrame)) {
            var most = (a.duration - (+c.sourceStart || 0)) / rateOf(c);
            if (most > .1 && c.duration > most + 1e-6) {
              var s2 = state();
              store().setState({ clips: s2.clips.map(function (x) { return x.id === id ? Object.assign({}, x, { duration: +most.toFixed(5) }) : x; }) });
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
        s.subscribe(function (n) { if (n.pushHistory && !n.pushHistory.__ncCore || n.splitClip && !n.splitClip.__ncCore) install(); });
      } else if (++tries > 300) clearInterval(iv);
    }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.NC_CORE = { say: say, stats: stats, locked: locked, installed: function () { var st = state(); return !!(st && st.pushHistory && st.pushHistory.__ncCore); } };
})();
