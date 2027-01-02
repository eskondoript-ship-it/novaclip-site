/* ============================================================================
   NOVACLIP EDITOR — THE KEYBOARD
   ============================================================================
   The editor was never short of features. It has thirty-seven effects, fifteen
   colour controls, transforms with crop and blend modes, speed, reverse,
   freeze frame, keyframes and transitions. What it was short of was SPEED, and
   for short-form video that is the same thing as power: a sixty-second edit is
   forty cuts, and forty cuts made by travelling to a panel with a mouse is a
   different job from forty cuts made with two fingers on the keyboard.

   That is the whole of what this file adds. No new capability — every key
   below drives something the editor could already do. What changes is how long
   it takes.

   WHAT IT DELIBERATELY DOES NOT TOUCH. The app already owns Space, S, Delete,
   M, the arrow keys, + and −, and every Ctrl/Cmd chord. Those were measured by
   asking the running app which keys it calls preventDefault on, rather than
   read off the bundle, and nothing here takes one of them back. Any key held
   with Ctrl, Cmd or Alt is passed straight through: the browser's shortcuts
   are not ours to borrow.

   TRIMMING IS DONE WITH THE APP'S OWN SPLIT. A trim that moves a clip's head
   has to move the source window with it, or the picture jumps — and the rules
   for that live inside the bundle. So "trim to the playhead" is split-then-
   delete, which gets the app to do its own arithmetic. It is also exactly what
   the result should be, and it survives whatever the bundle changes next.

   AND IT IS DISCOVERABLE. A shortcut nobody knows about is worth nothing, so ?
   opens the list and the editor says once, quietly, that it is there. A
   thirteen-year-old has never used a keyboard-driven editor; this is the part
   that teaches them.
   ========================================================================= */
(function () {
  'use strict';

  var store = null;
  function S() {
    if (!store) store = window.__ncStore;
    return store && store.getState ? store.getState() : null;
  }

  var FPS = function () {
    var s = S();
    var f = s && s.settings && s.settings.fps;
    return (typeof f === 'number' && f > 0) ? f : 30;
  };
  var FRAME = function () { return 1 / FPS(); };

  function sel() {
    var s = S();
    if (!s || !s.selectedClipId) return null;
    for (var i = 0; i < s.clips.length; i++) {
      if (s.clips[i].id === s.selectedClipId) return s.clips[i];
    }
    return null;
  }

  /* The project's end, which is what "fit" means. */
  function projectEnd() {
    var s = S();
    if (!s || !s.clips.length) return 10;
    var end = 0;
    s.clips.forEach(function (c) { end = Math.max(end, c.start + c.duration); });
    return Math.max(end, 1);
  }

  function seek(by) {
    var s = S();
    if (!s) return;
    s.setPlayhead(Math.max(0, Math.round((s.playhead + by) * 1000) / 1000));
  }
  /* A FRAME STEP LANDS ON A FRAME. Rounded to the millisecond like the jump
     above, thirty steps of 0.033 came to 0.99 s: by the fiftieth press the
     preview was one frame behind, and a cut made there was a frame early. */
  function step(n) {
    var s = S();
    if (!s) return;
    s.setPlayhead(Math.max(0, Math.round(s.playhead * FPS() + n) / FPS()));
  }

  /* ------------------------------------------------- one frame at a time
     The , and . keys have stepped a frame at a time since this file was
     written, and nobody who does not read shortcut lists has ever found
     them. Asked for in so many words — "the preview before export frame by
     frame" — so the same two steps are now buttons beside the timeline's
     own controls, next to Beats. They stop playback first: stepping a frame
     while the playhead is running away is not stepping. */
  function frameButtons() {
    if (document.querySelector('.ncframe-b')) return true;
    var beat = document.querySelector('.ncbeat-tl');
    if (!beat || !beat.parentElement) return false;
    if (!document.getElementById('ncframecss')) {
      var st = document.createElement('style');
      st.id = 'ncframecss';
      st.textContent =
        '.ncframe-b{display:inline-flex;align-items:center;justify-content:center;height:26px;min-width:30px;padding:0 8px;' +
        'margin-inline-start:6px;border-radius:8px;cursor:pointer;font:700 11px/1 system-ui;color:#C9D0E2;' +
        'background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14)}' +
        '.ncframe-b:hover{border-color:#00E5FF;color:#fff}' +
        'html[data-theme="light"] .ncframe-b{color:#2B3447;background:rgba(15,23,42,.04);border-color:rgba(15,23,42,.2)}' +
        'html[data-theme="light"] .ncframe-b:hover{border-color:#0B7285;color:#0B3B45}' +
        '@media (max-width:640px){.ncframe-b span{display:none}}';
      document.head.appendChild(st);
    }
    var mk = function (label, title, by) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ncframe-b'; b.title = title; b.setAttribute('aria-label', title);
      b.innerHTML = label;
      b.onclick = function (e) {
        e.preventDefault(); e.stopPropagation();
        var s = S(); if (!s) return;
        try { if (s.isPlaying) s.setPlaying(false); } catch (x) {}
        step(by);
      };
      return b;
    };
    var next = mk('<span>Frame&nbsp;</span>\u25B6', 'Next frame (.)', 1);
    var prev = mk('\u25C0<span>&nbsp;Frame</span>', 'Previous frame (,)', -1);
    beat.parentElement.insertBefore(next, beat.nextSibling);
    beat.parentElement.insertBefore(prev, next);
    return true;
  }
  (function () {
    var tries = 0, iv = setInterval(function () {
      /* Kept looking for: a language change rebuilds that strip. */
      try { frameButtons(); } catch (e) {}
      if (++tries > 100000) clearInterval(iv);
    }, 1500);
  })();

  /* ---------------------------------------------------------------- the toast
     Every key says what it did. Without it, a keyboard layer on an app that
     looks the same afterwards is indistinguishable from a key that did
     nothing — which is how people decide a shortcut is broken and go back to
     the mouse. */
  var toastEl = null, toastT = null;
  function say(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = 'nckeytoast';
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText =
        'position:fixed;left:50%;transform:translateX(-50%);top:70px;z-index:99990;' +
        'pointer-events:none;padding:7px 14px;border-radius:999px;' +
        'font:700 13px/1 system-ui,-apple-system,sans-serif;letter-spacing:.01em;' +
        'color:#EAF2FF;background:rgba(12,16,26,.92);border:1px solid rgba(255,255,255,.14);' +
        'box-shadow:0 8px 24px rgba(0,0,0,.4);opacity:0;transition:opacity .12s';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.style.opacity = '1';
    clearTimeout(toastT);
    toastT = setTimeout(function () { if (toastEl) toastEl.style.opacity = '0'; }, 1100);
  }

  function needClip() {
    var c = sel();
    if (!c) { say('Pick a clip first'); return null; }
    return c;
  }

  /* --------------------------------------------------------------- the trims
     Split at the playhead, then drop the side nobody wants. The app's own
     split moves the source window; doing the arithmetic here would be a second
     implementation of a rule that already exists, and a second place for it to
     be wrong. */
  function trimTo(side) {
    var s = S(), c = needClip();
    if (!c || !s) return;
    var t = s.playhead;
    if (t <= c.start + FRAME() || t >= c.start + c.duration - FRAME()) {
      say('Put the playhead inside the clip'); return;
    }
    var pastBefore = (s.past || []).length;
    s.splitClip(c.id, t);
    /* THE TWO HALVES, BY WHO THEY ARE, NOT WHERE THEY ARE. The cut keeps the
       original id on the first half and selects the new second half. This
       used to look for them by position — one starting where the clip
       started, one starting at the playhead — and editor-tidy.js closes the
       track up after a cut, so on any clip that was not already at the front
       neither was where it was looked for: the key cut the clip and trimmed
       nothing. Measured: a clip at 1s, O at 3s, left two clips at 0 and 2. */
    var st1 = S(), head = null, tail = null;
    st1.clips.forEach(function (x) {
      if (x.id === c.id) head = x;
      else if (x.id === st1.selectedClipId && x.trackId === c.trackId) tail = x;
    });
    if (!head || !tail || Math.abs(head.duration - c.duration) < 1e-6) return;   /* the cut did not happen (a locked track says so itself) */
    var drop = side === 'in' ? head : tail;
    var keep = side === 'in' ? tail : head;
    /* deleteClip, not a quiet removal: that is what closes the hole the
       dropped half leaves and takes the playhead with it (editor-tidy.js). */
    S().deleteClip(drop.id);
    /* ONE ACTION, ONE UNDO, AND THE FADE STAYS ON THE END IT WAS ON.
       A cut and a delete are two Undo steps; the one in between is taken
       back out. And a cut (editor-core.js) rightly gives the way in to the
       first half and the way out to the second — but here one half is thrown
       away, so the half that is kept takes back the fade or transition that
       was on the edge it has just become. */
    var edge = side === 'in'
      ? { transitionIn: c.transitionIn, fadeIn: c.fadeIn || 0 }
      : { transitionOut: c.transitionOut, fadeOut: c.fadeOut || 0 };
    if (side === 'in' && c.kind === 'text' && c.text && keep.text) edge.text = Object.assign({}, keep.text, { animation: c.text.animation });
    var st2 = S(), next = {
      clips: st2.clips.map(function (x) { return x.id === keep.id ? Object.assign({}, x, edge) : x; }),
      selectedClipId: keep.id
    };
    if ((st2.past || []).length >= pastBefore + 2) next.past = st2.past.slice(0, -1);
    window.__ncStore.setState(next);
    say(side === 'in' ? 'Trimmed the start to the playhead'
                      : 'Trimmed the end to the playhead');
  }

  /* --------------------------------------------------------------- the moves */
  function nudge(frames) {
    var c = needClip();
    if (!c) return;
    var by = frames * FRAME();
    var to = Math.max(0, Math.round((c.start + by) * 1000) / 1000);
    S().moveClip(c.id, to);
    say((by > 0 ? '→ ' : '← ') + Math.abs(frames) + (Math.abs(frames) === 1 ? ' frame' : ' frames'));
  }

  /* THE CLIP ITSELF, NOT ITS NAME. Only the id was kept, so a clip that had been
     copied and then removed could not be pasted, and V went through "duplicate",
     which makes room for the copy beside the original: everything after it moved
     along, and stayed there when the copy was then carried off to the playhead. */
  var copied = null;
  function hold(c) { copied = JSON.parse(JSON.stringify(c)); }
  function copy() {
    var c = needClip();
    if (!c) return;
    hold(c);
    say('Copied · V drops it at the playhead');
  }
  function paste() {
    var s = S();
    if (!s) return;
    var sel = s.clips.filter(function (x) { return x.id === s.selectedClipId; })[0];
    if (!copied && sel) hold(sel);
    if (!copied) { say('Nothing to paste'); return; }
    var had = s.clips.length, at = s.playhead, lane = copied.trackId;
    /* addClip finds the lane that is free, or the first place after whatever is in
       the way (editor-core.js, 18). One step for Undo. */
    s.addClip(Object.assign(JSON.parse(JSON.stringify(copied)), { id: 'clip_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), start: at, selected: false }));
    if (S().clips.length === had) return;                       /* it has said why */
    var made = S().clips[S().clips.length - 1];
    S().selectClip(made.id);
    say('Pasted ' + (Math.abs(made.start - at) > 1e-3 ? 'after the clip that was in the way' : made.trackId !== lane ? 'at the playhead, on a free lane' : 'at the playhead'));
  }
  function duplicate() {
    var c = needClip();
    if (!c) return;
    S().duplicateClip(c.id);
    say('Duplicated, straight after it');
  }
  /* X is a lift that closes the gap, not a clipboard cut — the store can put a
     clip back only by copying one that still exists, so a cut that removed the
     original would have nothing to paste. Saying "ripple delete" is the honest
     label for what it does. */
  function lift() {
    var c = needClip();
    if (!c) return;
    hold(c);
    S().rippleDelete(c.id);
    say('Removed, gap closed · V puts it back at the playhead');
  }

  /* --------------------------------------------------------------- the looks */
  var RATES = { '1': 0.25, '2': 0.5, '3': 1, '4': 1.5, '5': 2 };
  function speed(rate) {
    var c = needClip();
    if (!c) return;
    S().updateClipSpeed(c.id, { rate: rate });
    say(rate === 1 ? 'Normal speed' : rate + '× speed');
  }
  function reverse() {
    var c = needClip();
    if (!c) return;
    var on = !(c.speed && c.speed.reverse);
    S().updateClipSpeed(c.id, { reverse: on });
    say(on ? 'Reversed' : 'Playing forwards');
  }
  function punch() {
    var c = needClip();
    if (!c) return;
    var on = !(c.effects && c.effects.zoomPunch > 0);
    S().updateClipEffects(c.id, { zoomPunch: on ? 0.55 : 0 });
    say(on ? 'Zoom punch on' : 'Zoom punch off');
  }

  /* --------------------------------------------------------------- the sound
     MUTE ONE CLIP, AND MEAN IT THROUGH THE EXPORT. Bound to Shift+M, because
     the app's own bare M drops a marker — see the binding for why.

     Muting is a volume of zero rather than a flag of its own. The preview is
     inside the bundled app and reads clip.volume; a flag invented out here
     would be a clip that is silent in the exported file and still loud on
     screen, which is the kind of split that reads as a broken export.

     It is reversible on purpose. The level you were at is kept in mutedVol,
     so unmuting puts that back instead of guessing 1 and quietly undoing a
     volume somebody had set. Nothing is muted unless it is asked for. */
  function mute() {
    var c = needClip();
    if (!c) return;
    if (c.kind !== 'video' && c.kind !== 'audio') {
      say('That clip has no sound');
      return;
    }
    var vol = (typeof c.volume === 'number') ? c.volume : 1;
    if (vol > 0) {
      S().updateClip(c.id, { volume: 0, mutedVol: vol });
      say('Muted — silent here and in the export');
    } else {
      var back = (typeof c.mutedVol === 'number' && c.mutedVol > 0) ? c.mutedVol : 1;
      S().updateClip(c.id, { volume: back, mutedVol: null });
      say('Sound back on');
    }
    syncPreview();
  }

  /* ------------------------------------------------------- the preview, too
     THE STORE ALONE DOES NOT SILENCE WHAT YOU HEAR, and the first version of
     this shipped believing it did. Measured in the running editor afterwards:
     the clip's volume went to 0, the exported file was silent, and the editor
     played the clip at full volume. "It doesn't mute" is exactly right.

     The reason is in the bundle's draw loop. It applies a clip's volume only
     when the clip's kind is "audio" and the element is an HTMLAudioElement:

         t.kind === "audio" && a instanceof HTMLAudioElement
           -> a.volume = o ? 0 : Math.max(0, Math.min(1, d))

     A video clip never reaches that line, so its element keeps whatever
     volume it was born with. Per frame the loop writes C.muted = o.current —
     the global preview toggle — so setting .muted from out here is overwritten
     within 40ms. It never writes .volume on a video element, so that is the
     one handle the loop will not take back.

     The elements are detached from the document and kept in a React ref keyed
     by clip id, so they cannot be found by querySelector. They announce
     themselves by calling play(), which is how editor-export-offline.js finds
     the same elements, and this does the same thing rather than inventing a
     second mechanism.

     WHAT IS APPROXIMATE HERE, SAID PLAINLY: the match is by source URL, which
     is the only identity an element exposes from outside. Two clips cut from
     the SAME imported file have two elements with the same src, so muting one
     of them drops the sound on both in the preview. The export is per-clip and
     stays exact either way. A split clip is the common way to hit this. */
  var patchedMedia = false, seenMedia = [], watch = null;

  function keep(el) {
    try { if (seenMedia.indexOf(el) < 0) seenMedia.push(el); } catch (e) {}
  }

  function patchMedia() {
    if (patchedMedia || typeof HTMLMediaElement !== 'function') return;
    patchedMedia = true;
    var P = HTMLMediaElement.prototype, play = P.play;
    P.play = function () { keep(this); return play.apply(this, arguments); };

    /* PLAY() IS NOT ENOUGH, and the first version of the trimmed-frame fix
       quietly did nothing because of it. An element announces itself by
       playing, so a project nobody has pressed play on has no elements on
       record — and scrubbing straight onto a freshly trimmed clip, which is
       exactly when the stale frame shows, happens while paused. Measured: the
       fix changed not one frame until this was added.

       The bundle builds each element and then assigns src, so the setter is
       where they can all be caught. The original setter is kept and called,
       so nothing about loading changes. */
    try {
      var d = Object.getOwnPropertyDescriptor(P, 'src');
      if (d && d.set && d.configurable) {
        Object.defineProperty(P, 'src', {
          configurable: true,
          enumerable: d.enumerable,
          get: function () { return d.get.call(this); },
          set: function (v) { keep(this); return d.set.call(this, v); }
        });
      }
    } catch (e) { /* no src hook: play() still covers anything that plays */ }
  }

  /* ------------------------------------- the frame you see at a trimmed edge
     THE PLAYER ONLY RE-SEEKS WHEN IT IS MORE THAN 0.3s WRONG. Its draw loop is

         if (Math.abs(C.currentTime - T) > .3) C.currentTime = T

     which at 25fps is seven to nine frames of slack. Park the playhead on a
     clip whose start has been trimmed and, if the element happens to be
     already inside that window, no seek is issued at all — so the picture is
     whatever frame the element was still holding, which is a frame out of the
     part that was cut away. Measured with a frame-numbered test clip: a clip
     trimmed to source frames 15..28 showed frame 14 at its own start.

     So when the playhead is PARKED, the element is put exactly where the clip
     says it should be. Only while parked, and never during the offline export:
     forcing a seek per captured frame is the contention that
     editor-export-offline.js measured collapsing 25-30fps down to 2-10, and
     during playback the loop's own correction is what keeps the decoder fed. */
  function rateOf(c) {
    var sp = c && c.speed;
    if (typeof sp === 'number' && sp > 0) return sp;
    if (sp && typeof sp.rate === 'number' && sp.rate > 0) return sp.rate;
    return 1;
  }

  function clipUnderPlayhead(s) {
    var best = null;
    for (var i = 0; i < s.clips.length; i++) {
      var c = s.clips[i];
      if (c.kind !== 'video' || !c.assetId) continue;
      if (s.playhead < c.start - 1e-6) continue;
      if (s.playhead > c.start + c.duration + 1e-6) continue;
      /* The topmost clip wins the picture; later start is the better guess
         when two overlap, and exactness here is not what this is fixing. */
      if (!best || c.start >= best.start) best = c;
    }
    return best;
  }

  var lastPark = ""; /* a key, not a time: see watchPark */

  /* ------------------------------------------- WHICH ELEMENT IS WHICH CLIP'S
     The fix below used to GUESS. A clip's file is loaded by several elements
     — the player's, the filmstrip's thumbnails, the duration probe — and the
     one to correct was taken to be "whichever is sitting nearest the time the
     player is aiming at". Near the start of a clip, and near wherever a
     filmstrip thumbnail happens to have been taken, a thumbnail is nearer
     than the player. So the thumbnail was seeked, the player was left alone,
     and the preview showed a frame that was not the one under the playhead.
     Measured by stepping a frame-numbered clip two frames at a time and
     reading the number off the preview: at 0.07s, 0.13s, 0.20s and 0.27s it
     still said frame 0 where the export — correctly — has frames 2, 4, 6 and
     8; and again from 1.00s to 1.20s, stuck on 28.

     It also only ever looked at ONE clip. A split screen is two video clips
     under the playhead, and the second was never corrected at all.

     So it stops guessing. The bundle calls the grade hook with each clip just
     before it draws that clip, and the very next <video> handed to drawImage
     is that clip's picture. That pairing is written down here and it is what
     gets corrected — every video clip under the playhead, each by its own
     element. Not during an export, which builds its own elements and steps
     them itself. */
  var clipEl = {};          /* clip id -> the element the player draws it from */
  var drawingClip = null;
  (function pairClipsWithElements() {
    try {
      var P = CanvasRenderingContext2D.prototype, drawImage = P.drawImage;
      P.drawImage = function (img) {
        if (drawingClip && img && img.tagName === 'VIDEO') {
          if (!window.__ncOfflineExport) clipEl[drawingClip] = img;
          drawingClip = null;
        }
        return drawImage.apply(this, arguments);
      };
    } catch (e) {}
    var done = false, tries = 0;
    var iv = setInterval(function () {
      var inner = window.__ncGrade;
      if (!done && typeof inner === 'function') {
        done = true;
        window.__ncGrade = function (ctx, clip) {
          drawingClip = clip && clip.id ? clip.id : null;
          return inner.apply(this, arguments);
        };
      }
      if (done || ++tries > 300) clearInterval(iv);
    }, 100);
  })();

  function videoClipsUnderPlayhead(s) {
    var hidden = {}, out = [], i;
    for (i = 0; i < (s.tracks || []).length; i++) if (s.tracks[i].hidden) hidden[s.tracks[i].id] = 1;
    for (i = 0; i < s.clips.length; i++) {
      var c = s.clips[i];
      if (c.kind !== 'video' || !c.assetId || hidden[c.trackId]) continue;
      /* a millisecond in, the same as the draw in editor.html: the clip that is drawn is the one put right */
      if (s.playhead + .001 < c.start || s.playhead + .001 >= c.start + c.duration) continue;
      out.push(c);
    }
    return out;
  }

  /* Put one element where its clip says it should be. */
  function parkElement(el, want) {
    if (!el.__ncRedraw) {
      /* ASK FOR A REDRAW ONCE THE SEEK LANDS. While paused the player draws
         on a state change, not when a frame arrives, so correcting the
         element silently left the canvas showing the frame it already had.
         Re-setting the playhead to the value it already holds is the
         smallest state change there is, and it costs one redraw. */
      el.__ncRedraw = 1;
      el.addEventListener('seeked', function () {
        try {
          var st = S();
          if (st && !st.isPlaying && !window.__ncOfflineExport) st.setPlayhead(st.playhead);
        } catch (e) {}
      });
    }
    el.currentTime = want;
  }

  function fixParkedFrame() {
    if (window.__ncOfflineExport) return;
    var s = S();
    if (!s || s.isPlaying || !s.clips) return;
    var clips = videoClipsUnderPlayhead(s);
    if (!clips.length) return;
    var acted = 0, slack = FRAME() / 2;
    for (var n = 0; n < clips.length; n++) {
      var c = clips[n];
      var as = (s.assets || []).filter(function (a) { return a.id === c.assetId; })[0];
      if (!as || !as.url || as.kind !== 'video') { acted++; continue; }      /* a picture has no frame to be wrong */
      /* HALF A FRAME IN, NOT ON THE EDGE. A trim lands sourceStart on a frame
         boundary far more often than not — 0.60s at 25fps is exactly the join
         between frame 14 and frame 15 — and a seek to a boundary may resolve
         to either side, so the frame before the cut came back about as often
         as the first frame after it. Measured: frame 14 shown at the start of
         a clip trimmed to 15..28, and 15 once this nudge was added. The
         export's wind-on does the same thing for the same reason. */
      var rate = rateOf(c);
      var want = (c.sourceStart || 0) + (s.playhead - c.start) * rate + FRAME() * rate / 2;
      if (c.speed && c.speed.freezeFrame && isFinite(c.speed.freezeAt)) want = c.speed.freezeAt;
      if (!isFinite(want) || want < 0) continue;
      var el = clipEl[c.id];
      try {
        if (el && (el.src !== as.url || el.readyState < 1)) el = null;       /* stale pairing, or not loaded yet */
      } catch (e) { el = null; }
      if (!el) {
        /* Not drawn yet, so not paired yet. The old guess is still better
           than nothing for the moment before the first draw: the element on
           this source sitting nearest where the player is aiming. */
        var aim = want - FRAME() * rate / 2, best = Infinity;
        for (var q = 0; q < seenMedia.length; q++) {
          var m = seenMedia[q];
          try {
            if (m.src !== as.url || m.readyState < 1) continue;
            var d = Math.abs(m.currentTime - aim);
            if (d < best) { best = d; el = m; }
          } catch (e) {}
        }
        if (!el) continue;
      }
      try {
        if (isFinite(el.duration) && el.duration > 0) want = Math.min(want, Math.max(0, el.duration - 0.001));
        if (Math.abs(el.currentTime - want) > slack * rate) parkElement(el, want);
        /* Only a PAIRED element counts as dealt with. A guessed one may be
           the wrong one, so the position is looked at again once the clip
           has been drawn and the pairing exists. */
        if (clipEl[c.id] === el) acted++;
      } catch (e) { /* an element that has gone away is not a failure */ }
    }
    return acted === clips.length;
  }

  /* Only when the playhead has actually moved and nothing is playing, so this
     costs one comparison per tick for the whole time nobody is scrubbing.

     THE POSITION IS BANKED ONLY ONCE SOMETHING WAS ACTUALLY FIXED. Banking it
     regardless is what left the very first frame wrong: the element for a clip
     is built lazily, so on the first look there is nothing with a readyState
     to seek, and marking that playhead as handled meant it was never looked at
     again. Measured — every frame corrected except the one at the clip's own
     start, which is the frame this is about. */
  function watchPark() {
    /* AT ONCE WHEN THE PLAYHEAD MOVES, and the timer below as the backstop.
       On the timer alone a frame step showed the old picture for up to an
       eighth of a second before the right one replaced it, which reads as
       the step not having worked. */
    try {
      var st0 = window.__ncStore, lastHead = null;
      if (st0 && st0.subscribe) st0.subscribe(function (st) {
        if (!st || st.isPlaying || st.playhead === lastHead) return;
        lastHead = st.playhead;
        try { fixParkedFrame(); } catch (e) {}
      });
    } catch (e) {}
    /* For the tests, and for anyone asking which element a clip is drawn from. */
    window.__ncClipEl = function (id) { return clipEl[id] || null; };
    setInterval(function () {
      var s = S();
      if (!s) return;
      if (s.isPlaying) { lastPark = ''; return; }
      /* A TRIM DOES NOT MOVE THE PLAYHEAD, which is why watching the playhead
         alone fixed every position except the one that matters. Dragging a
         clip's edge changes sourceStart and leaves the playhead exactly where
         it was, so the stale frame sits there until something else nudges it.
         The clip's own window goes in the key as well. */
      var under = videoClipsUnderPlayhead(s), key = String(s.playhead);
      for (var u = 0; u < under.length; u++) {
        var c = under[u];
        key += '|' + c.id + ':' + c.sourceStart + ':' + c.start + ':' + c.duration + ':' + rateOf(c) +
               ':' + (c.speed && c.speed.freezeFrame ? c.speed.freezeAt : '');
      }
      if (key === lastPark) return;
      if (fixParkedFrame()) lastPark = key;
    }, 120);
  }

  /* Source URLs of every clip the person has muted. */
  function mutedSrc() {
    var s = S(), out = {}, i, j, c, as;
    if (!s || !s.clips) return out;
    as = s.assets || [];
    for (i = 0; i < s.clips.length; i++) {
      c = s.clips[i];
      if (typeof c.volume !== 'number' || c.volume > 0) continue;
      for (j = 0; j < as.length; j++) if (as[j].id === c.assetId && as[j].url) out[as[j].url] = 1;
    }
    return out;
  }

  /* THE DRAW LOOP DOES THIS NOW, EXACTLY, AND THIS MUST NOT FIGHT IT.
     Everything above was the workaround for a loop that never wrote a video
     element's volume. It does now (editor.html, the same line that does a
     sound clip's): each clip's own element gets its own level and its fades
     on every frame it is drawn. Matching by source URL, as this did, would
     silence every clip cut from the same file four times a second and the
     loop would un-silence the audible ones a frame later — a crackle. So
     this only puts back any element it silenced before the change, once. */
  function syncPreview() {
    if (watch) { clearInterval(watch); watch = null; }
    for (var i = 0; i < seenMedia.length; i++) {
      try { if (seenMedia[i].__ncMuted) { seenMedia[i].__ncMuted = false; } } catch (e) {}
    }
  }

  /* --------------------------------------------------------------- the zooms */
  function fit() {
    var s = S();
    if (!s) return;
    var lane = document.querySelector('.timeline, #timeline, [class*="timeline"]');
    var w = lane ? lane.clientWidth : window.innerWidth - 360;
    var px = Math.max(8, Math.min(400, (w - 40) / projectEnd()));
    s.setZoom(Math.round(px));
    say('Whole project in view');
  }

  /* ------------------------------------------------------------ the cheat sheet */
  var KEYS = [
    ['Move around', [
      [', .', 'One frame back / forward'],
      ['Shift , .', 'One second back / forward'],
      ['J K L', 'Back a second · pause · forward a second'],
      ['Home End', 'Start / end of the project']
    ]],
    ['Cut', [
      ['I', 'Trim the start to the playhead'],
      ['O', 'Trim the end to the playhead'],
      ['S', 'Split here (the editor’s own)'],
      ['X', 'Remove and close the gap']
    ]],
    ['Move the clip', [
      ['[ ]', 'Nudge one frame'],
      ['Shift [ ]', 'Nudge one second'],
      ['C then V', 'Copy, then drop it at the playhead'],
      ['D', 'Duplicate straight after']
    ]],
    ['Make it look fast', [
      ['Shift 1–5', '0.25× · 0.5× · 1× · 1.5× · 2×'],
      ['R', 'Reverse'],
      ['P', 'Zoom punch'],
      ['F', 'Fit the project on screen']
    ]],
    ['Sound', [
      ['Shift M', 'Mute this clip — silent in the export too'],
      ['Shift M again', 'Puts the volume back where it was'],
      ['M', 'Still the editor’s own marker, untouched']
    ]]
  ];

  var sheet = null;
  function cheatSheet() {
    if (sheet) { sheet.remove(); sheet = null; return; }
    sheet = document.createElement('div');
    sheet.id = 'nckeysheet';
    sheet.style.cssText =
      'position:fixed;inset:0;z-index:99991;display:grid;place-items:center;padding:22px;' +
      'background:rgba(6,8,14,.72);backdrop-filter:blur(6px);' +
      'font-family:system-ui,-apple-system,sans-serif';
    var cols = KEYS.map(function (grp) {
      return '<div><div style="font:800 11px/1 system-ui;letter-spacing:.12em;text-transform:uppercase;' +
        'color:#7C8BA8;margin:0 0 9px">' + grp[0] + '</div>' +
        grp[1].map(function (row) {
          return '<div style="display:flex;gap:12px;align-items:baseline;margin:0 0 7px">' +
            '<kbd style="flex:0 0 auto;min-width:74px;font:700 12px/1.5 ui-monospace,Consolas,monospace;' +
            'background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:7px;' +
            'padding:3px 7px;color:#EAF2FF;text-align:center">' + row[0] + '</kbd>' +
            '<span style="font-size:13px;color:#C3CDE0;line-height:1.45">' + row[1] + '</span></div>';
        }).join('') + '</div>';
    }).join('');
    sheet.innerHTML =
      '<div style="max-width:860px;width:100%;background:#0E1220;border:1px solid rgba(255,255,255,.12);' +
      'border-radius:18px;padding:26px 28px;box-shadow:0 30px 80px rgba(0,0,0,.6)">' +
      '<div style="display:flex;align-items:baseline;gap:12px;margin:0 0 20px">' +
      '<b style="font-size:1.15rem;color:#EAF2FF;letter-spacing:-.01em">Edit with the keyboard</b>' +
      '<span style="font-size:12.5px;color:#7C8BA8">Forty cuts go a lot faster this way. ' +
      'Press <kbd style="font-family:ui-monospace,monospace">?</kbd> any time — Esc closes this.</span>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:22px 28px">' +
      cols + '</div></div>';
    sheet.onclick = function (e) { if (e.target === sheet) { sheet.remove(); sheet = null; } };
    document.body.appendChild(sheet);
  }

  /* ----------------------------------------------------------------- the wiring */
  function typing(e) {
    var t = e.target;
    if (!t) return false;
    var tag = (t.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable;
  }

  function onKey(e) {
    if (typing(e)) return;
    /* Ctrl, Cmd and Alt belong to the app and to the browser. */
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var k = e.key;

    if (k === '?' || (k === '/' && e.shiftKey)) { e.preventDefault(); cheatSheet(); return; }
    if (k === 'Escape' && sheet) { e.preventDefault(); sheet.remove(); sheet = null; return; }

    if (e.shiftKey && RATES[k]) { e.preventDefault(); speed(RATES[k]); return; }

    /* SHIFT+M, NOT M. The app already owns a bare M — it drops a marker at the
       playhead — and this file does not stop propagation, by design, so a mute
       bound to M gave you a marker AND a muted clip on one press. Reported from
       the editor, not guessed. Shift+M keeps the mnemonic and leaves the
       marker alone, so plain M falls through untouched. */
    if (e.shiftKey && (k === 'M' || k === 'm')) { e.preventDefault(); mute(); return; }

    var s = S();
    if (!s) return;

    switch (k) {
      case ',': e.preventDefault(); if (e.shiftKey) seek(-1); else step(-1); break;
      case '.': e.preventDefault(); if (e.shiftKey) seek(1); else step(1); break;
      case 'j': case 'J': e.preventDefault(); seek(-1); break;
      case 'l': case 'L': e.preventDefault(); seek(1); break;
      case 'k': case 'K': e.preventDefault(); s.setPlaying(false); say('Paused'); break;
      case 'Home': e.preventDefault(); s.setPlayhead(0); break;
      case 'End': e.preventDefault(); s.setPlayhead(projectEnd()); break;
      case 'i': case 'I': e.preventDefault(); trimTo('in'); break;
      case 'o': case 'O': e.preventDefault(); trimTo('out'); break;
      case '[': e.preventDefault(); nudge(e.shiftKey ? -FPS() : -1); break;
      case ']': e.preventDefault(); nudge(e.shiftKey ? FPS() : 1); break;
      case 'c': case 'C': e.preventDefault(); copy(); break;
      case 'v': case 'V': e.preventDefault(); paste(); break;
      case 'x': case 'X': e.preventDefault(); lift(); break;
      case 'd': case 'D': e.preventDefault(); duplicate(); break;
      case 'r': case 'R': e.preventDefault(); reverse(); break;
      case 'p': case 'P': e.preventDefault(); punch(); break;
      case 'f': case 'F': e.preventDefault(); fit(); break;
      default: return;
    }
  }

  function boot() {
    if (!window.__ncStore) { setTimeout(boot, 400); return; }
    /* CAPTURE, AND IT HAS TO BE. The first version listened on document in the
       bubble phase and almost nothing fired: the app stops keydown from
       bubbling out of its own editor shell, so "." and Home arrived — they are
       handled on document — and every letter died on the way up. Measured, not
       guessed: twelve keys silently did nothing while the two that happened to
       be bound at document level worked perfectly, which is the kind of split
       result that looks like a typo and is not.

       Capturing at the window is safe here because this handler touches only
       the keys it owns and returns for everything else, so the app's own S,
       Space and Delete still reach it untouched. */
    window.addEventListener('keydown', onKey, true);

    /* Patch play() now rather than on the first mute. An element only ever
       announces itself once, so one that had already started playing would
       never be seen — and a project reopened with clips muted in an earlier
       session has to come back silent without anyone pressing anything. */
    patchMedia();
    syncPreview();
    watchPark();

    /* Said once per browser, because the keys are no use to somebody who does
       not know they exist, and said twice is nagging. */
    try {
      if (!localStorage.getItem('nc_keys_seen')) {
        localStorage.setItem('nc_keys_seen', '1');
        /* not where there is no keyboard: measured on a phone it sat over the top row for two seconds */
        if (!(function () { try { return window.matchMedia('(hover: none), (pointer: coarse)').matches; } catch (e) { return false; } }())) setTimeout(function () { say('Press ? for keyboard shortcuts'); }, 2500);
      }
    } catch (e) {}
    window.ncEditorKeys = { sheet: cheatSheet, map: KEYS };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
