/* NOVACLIP — THE EDITOR SHOULD NOT BURN A CORE DOING NOTHING
 * ===========================================================================
 * Reported as the editor lagging once several clips are on the timeline, on a
 * Core Ultra 5 laptop in Chrome — a machine that has no business struggling
 * with four 4MB clips. Measured in Chromium with the CPU throttled 6x to
 * stand in for a laptop with less headroom than a server, four clips loaded:
 *
 *     devicePixelRatio 2 (native)   preview canvas 1590x894   idle 12 fps
 *     devicePixelRatio 1 (capped)   preview canvas  795x447   idle 22 fps
 *
 * Twelve frames a second while SITTING STILL. Nothing is playing, nothing is
 * being dragged, and the editor is still working flat out.
 *
 * WHY
 *
 * The preview's render loop is unconditional:
 *
 *     const y = () => { Wd(h, d.width, d.height, ...); requestAnimationFrame(y) };
 *
 * It redraws the whole composite every animation frame forever, whether or
 * not anything changed. And the canvas is sized at `w * devicePixelRatio`, so
 * on the high-DPI screen these laptops ship with it is drawing four times the
 * pixels it shows.
 *
 * Both of those live inside the compiled bundle, so neither line can be
 * edited. This gets at them from outside instead.
 *
 * ONE: CAP THE PIXEL RATIO
 *
 * The preview is a few hundred CSS pixels wide. Rendering it at 2x gains
 * very little on a video preview — the source is being scaled down to fit
 * anyway — and costs four times the fill. Capping the ratio the bundle reads
 * is enough; its own ResizeObserver does the rest.
 *
 * TWO: STOP REDRAWING WHEN NOTHING IS HAPPENING
 *
 * requestAnimationFrame is wrapped so that, when the editor is genuinely
 * idle, callbacks run at IDLE_FPS instead of sixty. Idle means: not playing,
 * and no pointer, key, wheel or focus event for QUIET_MS. Any of those
 * restores full speed on the very next frame, so dragging and scrubbing are
 * never throttled — the only thing slowed down is a still picture being
 * painted over and over.
 *
 * This is deliberately conservative. It would be easy to skip the redraw
 * entirely when the playhead and clips have not changed, and that would be
 * better — but from out here there is no safe way to know what the bundle
 * considers dirty, and a preview that fails to update after an edit is far
 * worse than one that costs too much.
 */
(function () {
  'use strict';
  if (window.NC_PERF) return;

  var DPR_CAP  = 1.5;    /* still sharper than CSS pixels, a quarter less fill than 2 */
  var QUIET_MS = 400;

  /* ---- THE IDLE RATE SCALES WITH HOW MANY CORES THERE ARE -----------------
     Twenty was tuned against Chromium with its CPU throttled 6x, which is a
     fast machine pretending to be slow. It is not the same shape as a real
     slow machine, and a report from one said so:

         AMD 3020e, 2 cores / 2 threads, 6W, Vega 3, 8GB
           NovaClip playing a clip      50-60% CPU
           NovaClip showing a still     20-35% CPU
           NovaClip resident            ~500MB

     The throttle was working — idle really is about half of playing rather
     than equal to it — but on two threads, twenty repaints a second of a
     picture that is not changing still costs between a third and two thirds
     of a core. That is the headroom the heavier effect painters need, spent
     on redrawing something nobody changed.

     WHY IT IS SAFE TO GO LOWER, from idle() below: this rate applies only
     when the editor is not playing, not exporting, and has seen no pointer,
     key, wheel, focus or input event for QUIET_MS. Dragging an effect's
     strength slider fires input and pointermove, so it runs at full speed —
     the throttle has never applied to anything a person was interacting with.

     WHAT THE IDLE REDRAW IS ACTUALLY FOR is insurance, and the note above
     says so honestly: from outside the bundle there is no safe way to know
     what it considers dirty, so the picture is repainted on a timer in case
     something changed that this file cannot see. Lowering the rate lengthens
     the worst case before such a change appears. At 6fps that worst case is
     167ms, which is below what anybody notices on a still frame, and it is
     bounded — the picture cannot stay stale, it can only be a sixth of a
     second late.

     ONLY EVER DOWNWARDS, AND NEVER ON UNKNOWN HARDWARE. Four threads or
     fewer get a lower rate; everything else keeps the twenty it has always
     had, so no machine that was fine today changes behaviour. A browser that
     does not report hardwareConcurrency is treated as plenty rather than as
     few, because guessing "slow" on unknown hardware would make the preview
     lag on machines that never needed this. */
  var CORES = (function () {
    var n = navigator.hardwareConcurrency;
    return (typeof n === 'number' && n > 0) ? n : 8;   /* unknown: assume plenty */
  }());
  var IDLE_FPS = CORES <= 2 ? 6
               : CORES <= 4 ? 10
               : 20;

  /* ---- 1. the pixel ratio the bundle sizes its canvas from ---------------- */
  var realDpr = window.devicePixelRatio || 1;
  if (realDpr > DPR_CAP) {
    try {
      Object.defineProperty(window, 'devicePixelRatio', {
        configurable: true,
        get: function () { return DPR_CAP; }
      });
    } catch (e) { /* if it cannot be redefined, the throttle below still helps */ }
  }

  /* ---- 2. the idle redraw ------------------------------------------------- */
  var lastInput = 0;
  function poke() { lastInput = Date.now(); }
  /* SCROLLING THE TIMELINE IS NOT EDITING THE PICTURE.
     ---------------------------------------------------------------------
     Reported as "when I scroll down on the timeline it is very laggy", and
     this list was why. 'wheel' and 'pointermove' were both on it, so every
     notch of the wheel — and every pixel the mouse moved while it turned —
     told the preview that somebody was working on the picture, and it went
     back to redrawing the whole composite on every frame. Measured on a CPU
     slowed 6x, a project with a dozen tracks: 86 full redraws of the preview
     in one scroll, the scroll at 12 frames a second, and nearly all of the
     main thread spent painting a picture that had not changed.

     A wheel does not change the picture, and neither does a mouse moving
     with no button held. What changes the picture is the PROJECT changing —
     a clip, a track, the playhead, the settings, a selection — and that can
     be asked for directly now: the store is subscribed to below, and any
     change to it wakes the preview on the very next frame. That is a better
     signal than the event list ever was: it also catches the changes that
     arrive with no input event at all (undo from a menu, an AI edit landing,
     a model finishing loading).

     So: wheel is gone from the list; a pointer move only counts while a
     button is down (a drag); and everything else stays. */
  ['pointerdown', 'pointerup', 'keydown', 'focus', 'input', 'change']
    .forEach(function (ev) {
      window.addEventListener(ev, poke, { passive: true, capture: true });
    });
  window.addEventListener('pointermove', function (e) { if (e.buttons) poke(); },
                          { passive: true, capture: true });
  (function watchProject() {
    var tries = 0, iv = setInterval(function () {
      var s = window.__ncStore;
      if (s && s.subscribe) {
        clearInterval(iv);
        var last = null;
        s.subscribe(function (st) {
          /* pixelsPerSecond is the timeline's zoom, and is the one thing in
             the store that changes while the picture cannot. */
          var key = st.clips, a = st.tracks, b = st.playhead, c = st.settings, d = st.assets, e = st.selectedClipId;
          if (last && last[0] === key && last[1] === a && last[2] === b && last[3] === c && last[4] === d && last[5] === e) return;
          last = [key, a, b, c, d, e];
          poke();
        });
      } else if (++tries > 300) clearInterval(iv);
    }, 100);
  })();
  /* A video that has just landed on a new frame, or a picture that has just
     loaded, changes the preview with no event this window can hear — the
     elements are not in the document. Their own prototypes can. */
  try {
    var mp = HTMLMediaElement.prototype, addL = mp.addEventListener;
    var seenEl = typeof WeakSet === 'function' ? new WeakSet() : null;
    var hookEl = function (el) {
      if (!seenEl || seenEl.has(el)) return; seenEl.add(el);
      ['seeked', 'loadeddata', 'canplay'].forEach(function (ev) { addL.call(el, ev, poke, { passive: true }); });
    };
    var srcD = Object.getOwnPropertyDescriptor(mp, 'src');
    if (srcD && srcD.set) Object.defineProperty(mp, 'src', {
      configurable: true, enumerable: srcD.enumerable,
      get: function () { return srcD.get.call(this); },
      set: function (v) { try { hookEl(this); } catch (e) {} return srcD.set.call(this, v); }
    });
    var imgD = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    if (imgD && imgD.set) Object.defineProperty(HTMLImageElement.prototype, 'src', {
      configurable: true, enumerable: imgD.enumerable,
      get: function () { return imgD.get.call(this); },
      set: function (v) { try { if (seenEl && !seenEl.has(this)) { seenEl.add(this); this.addEventListener('load', poke, { passive: true }); } } catch (e) {} return imgD.set.call(this, v); }
    });
  } catch (e) { /* without these the idle redraw below still catches it, a moment later */ }

  function playing() {
    try {
      var s = window.__ncStore && window.__ncStore.getState();
      return !!(s && s.isPlaying);
    } catch (e) { return true; }     /* unknown: assume busy, never throttle blindly */
  }

  function idle() {
    /* NEVER while exporting. The export loop in the bundle is driven by
       requestAnimationFrame and timed by the wall clock, so slowing its frames
       down does not slow the clock down with them — it drops frames out of the
       recorded file. export-awake.js exists because that loop starving is the
       bug; this file must not be a second cause of it. Also note document.hidden
       is true for the whole of a backgrounded export, which is exactly when the
       test below would otherwise say "idle, throttle it". */
    try { if (window.NC_AWAKE && window.NC_AWAKE.exporting()) return false; }
    catch (e) { return false; }
    if (playing()) return false;
    if (Date.now() - lastInput < QUIET_MS) return false;
    if (document.hidden) return true;
    return true;
  }

  var raf = window.requestAnimationFrame.bind(window);
  var caf = window.cancelAnimationFrame.bind(window);
  var pending = new Map();          /* our id -> {real id or timer} */
  var nextId = 1;
  var lastRun = 0;

  /* AND A PICTURE NOBODY HAS TOUCHED FOR A WHILE NEEDS REDRAWING LESS STILL.
     The idle redraw is insurance against a change this file cannot see. Now
     that the project, the videos and the pictures all report in, there is
     much less it cannot see, and after a moment of real quiet the insurance
     drops to DEEP_FPS. That is what makes a long scroll of the timeline cost
     nothing: the preview is drawn twice a second, not twenty times. Anything
     that changes the picture still wakes it at once. */
  var DEEP_AFTER_MS = 1200, DEEP_FPS = 2;

  /* ONLY THE PREVIEW IS HELD BACK. EVERYTHING ELSE RUNS WHEN IT ASKS TO.
     This wrapper used to slow down every requestAnimationFrame on the page
     whenever the editor was idle, because it had no way of telling the
     preview's render loop from anybody else's frame. That was survivable
     only because nearly any input woke it up again — and it is exactly why
     'wheel' could not simply be taken off the list above: the timeline's
     two columns keep each other in step through a frame callback
     (editor-timeline-fit.js), and with the wheel no longer counting as
     activity that callback would have been held for half a second and the
     track names would have slid out of line with their tracks.

     So the preview's loop is recognised instead of guessed at. Its draw
     begins by filling the whole of a canvas that is on the page; a callback
     seen doing that is the preview's, and from then on it — and only it —
     is the one held back while idle. A callback that has not been seen
     before runs at once, so nothing is ever throttled on suspicion. */
  var previewCbs = typeof WeakSet === 'function' ? new WeakSet() : null;
  var running = null, runningKnown = false;
  try {
    var CP = CanvasRenderingContext2D.prototype, fillRect = CP.fillRect;
    CP.fillRect = function (x, y, w, h) {
      if (running && !runningKnown && x === 0 && y === 0) {
        var c = this.canvas;
        if (c && w === c.width && h === c.height && w >= 200 && c.isConnected) {
          runningKnown = true;
          if (previewCbs) previewCbs.add(running);
        }
      }
      return fillRect.apply(this, arguments);
    };
  } catch (e) { previewCbs = null; }

  function run(cb, ts) {
    var was = running, wasKnown = runningKnown;
    running = cb; runningKnown = !!(previewCbs && previewCbs.has(cb));
    try { return cb(ts); } finally { running = was; runningKnown = wasKnown; }
  }

  window.requestAnimationFrame = function (cb) {
    var id = nextId++;
    var isPreview = !previewCbs || (typeof cb === 'function' && previewCbs.has(cb));
    if (!isPreview) {
      var r0 = raf(function (ts) { pending.delete(id); run(cb, ts); });
      pending.set(id, { raf: r0 });
      return id;
    }
    var gap = 1000 / (Date.now() - lastInput > DEEP_AFTER_MS ? DEEP_FPS : IDLE_FPS);
    var since = Date.now() - lastRun;
    if (idle() && since < gap) {
      /* Hold this frame back rather than running it, and let it through when
         the idle budget comes round. A timer, not a frame, so the browser is
         free to do nothing at all in between. Looked at again every 50ms, so
         something waking the editor is not left waiting out a long gap. */
      var due = Date.now() + Math.max(0, gap - since);
      var tick = function () {
        if (!pending.has(id)) return;
        if (Date.now() < due && idle()) {
          pending.set(id, { timer: setTimeout(tick, Math.min(50, due - Date.now())) });
          return;
        }
        lastRun = Date.now();
        var r = raf(function (ts) { pending.delete(id); run(cb, ts); });
        pending.set(id, { raf: r });
      };
      pending.set(id, { timer: setTimeout(tick, Math.min(50, Math.max(0, gap - since))) });
      return id;
    }
    lastRun = Date.now();
    var r = raf(function (ts) { pending.delete(id); run(cb, ts); });
    pending.set(id, { raf: r });
    return id;
  };

  window.cancelAnimationFrame = function (id) {
    var rec = pending.get(id);
    if (!rec) return caf(id);          /* an id from before this file loaded */
    pending.delete(id);
    if (rec.timer) clearTimeout(rec.timer);
    if (rec.raf != null) caf(rec.raf);
  };

  window.NC_PERF = {
    dprCap: DPR_CAP,
    realDpr: realDpr,
    idleFps: IDLE_FPS,
    cores: CORES,          /* so `NC_PERF.cores` and `.idleFps` can be read off
                              a real machine instead of guessed at */
    isIdle: idle,
    held: function () { return pending.size; }
  };
})();
