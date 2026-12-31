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

  13. UNDO LEFT A CLIP SELECTED THAT WAS NO LONGER THERE. Add a title, press
      Undo: the title is gone but still "selected", so Delete then deleted
      nothing — and that nothing was recorded as an edit, which threw away
      everything Redo could have brought back. After Undo or Redo a selection
      that no longer exists is cleared, deleting nothing is not a step, and
      taking a marker off can be undone like putting one on.

  14. TRIMMING THE FRONT OF A CLIP LEFT ITS ANIMATION BEHIND. A zoom timed to
      the moment something happens, three seconds in; trim one second off the
      front and the moment is now two seconds in — the zoom was still at
      three. Keyframes now move with the footage when the left edge is
      trimmed. (Titles and pictures have no footage, so theirs stay put: an
      entrance still happens at the start.) Taking a keyframe off also cost
      two Undos, the first of which did nothing; it is one now.

  15. A FILE THAT COULD NOT BE PLAYED WAS ADDED ANYWAY. An empty or cut-off
      video became a library tile with no picture and went on the timeline as
      five seconds of black; a voice recording went on as five seconds
      however long it was. A file that cannot be opened is now taken back out
      with a line saying so, and a recording is given its real length.

  17. WITH SNAP ON, TWO CLIPS COULD NOT BE JOINED BY HAND. A dragged clip
      landed on the nearest half second only, so up against a clip ending at
      3.37s it left an eighth of a second of black or sat on top of it. Snap
      now sticks to the other clips' edges, the playhead, the markers and the
      start first, and the trim handles stick to them too. (The patch is in
      editor.html; the rule is here.)

  18. PASTE PUT THE COPY ON TOP OF THE ORIGINAL, AND COULD BREAK THE EDITOR.
      With the playhead inside the clip that was copied, the copy landed on
      the same lane at the same place: two pictures, two soundtracks. A copy
      now goes to a lane of its kind that is free there, or straight after
      whatever is in the way. And a clip pasted from another tab — a track
      and a file this project does not have — was added anyway, invisible,
      or took the editor off the page; it is now refused with a line saying
      why, and a clip with a missing number can no longer break the panel.

  19. DRAGGING A FILE ONTO THE TIMELINE ADDED IT TWICE, AND ON ANY LANE. The
      drop was handled by the lane and then again by the timeline behind it,
      so one file became two clips, the second on the first video lane —
      until rule 10, exactly on top of the first where nobody could see it,
      with its sound playing twice. (That patch is in editor.html.) And a
      file went on whatever lane it was dropped on: a picture on the sound
      lane is drawn underneath every video, where it is usually hidden, and
      a sound on a video lane has none of a sound lane's controls.
      A sound now goes on a sound lane and a picture or video on a drawn
      one, with a line saying where it went; nothing is added to a locked
      lane.

  20. CAPTIONS, SILENCE CUTS AND SCENE CUTS LANDED IN THE WRONG PLACE ON ANY
      CLIP THAT HAD BEEN TRIMMED, CUT OR SPED UP. The three tools measure the
      file and placed their results as if the clip started at the file's
      first frame at normal speed. They now use the part of the file the clip
      actually shows; caption cards are as long as the phrase instead of all
      four seconds (they overlapped); and one press is one Undo. "Auto Speed
      Ramp" also went round rule 11 and is sent through it.

  21. TWO TITLES ADDED AT THE SAME MOMENT SAT ON TOP OF EACH OTHER in the
      lane, so only one could be seen or clicked there. The second goes on a
      free text lane, made for it if there is none.

  22. ON A TOUCH SCREEN, SCROLLING THE TIMELINE MOVED CLIPS, and dragging one
      stopped a few pixels in: the clip started to move and then the browser
      took the gesture for a scroll. Touch a clip to select it, drag a
      selected clip; anything else scrolls.

  23. A FILE DROPPED ON THE PREVIEW REPLACED THE EDITOR WITH THE FILE. Only
      the library and the timeline took a drop; anywhere else the browser
      opened the dropped video in the tab. A file dropped anywhere is now
      imported, and a file dropped on the timeline (which swallowed it and
      did nothing) is too.

  24. A SIDEWAYS SWIPE ON THE TIMELINE COULD LEAVE THE EDITOR. At the start
      of the timeline, or anywhere that does not scroll, the browser reads a
      sideways two-finger scroll as "Back". The page no longer passes that
      gesture on.

  16. SMALL THINGS FOUND BY PRESSING EVERYTHING AT RANDOM. A cut a hair from
      the edge of a clip left a sliver too short to ever be drawn; importing
      media recorded an Undo step that undid nothing.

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
  function say(text, ms) {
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
      clearTimeout(toastT); toastT = setTimeout(function () { if (toast) toast.style.display = 'none'; }, ms > 0 ? ms : 2600);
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

  /* 16b. AND SPACE ON A BUTTON PLAYED THE VIDEO. Somebody going round the editor
     with Tab could not press anything with Space. A button reached by Tab gets
     its Space; one that was only clicked last with the mouse does not, so Space
     still plays after pressing anything. */
  var byTab = false;
  window.addEventListener('pointerdown', function () { byTab = false; }, true);
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') { byTab = true; return; }
    if (!byTab || (e.key !== ' ' && e.code !== 'Space')) return;
    var t = e.target;
    if (t && t.closest && t.closest('button, a[href], summary, [role=button], [role=tab], [role=slider], [role=switch], [role=menuitem]')) e.stopPropagation();
  }, true);

  var origPush = null, lastPushAt = -1e9, pushCtx = '', lastCtx = '', lastCtxGesture = -1;
  var recent = {}, stats = { steps: 0, merged: 0, edits: 0, last: [] };
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  /* An action whose step would undo nothing. Counted, not switched: a tool that
     works inside another one's single step must not end it for the outer one. */
  var quiet = 0;
  function push() {
    if (quiet) return;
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

  /* ---- 17. Snap sticks to what is on the timeline ----------------------------
     With Snap on, a dragged clip landed on the nearest half second and
     nowhere else. A cut is almost never on a half second, so a clip dragged
     up against one that ends at 3.37s stopped at 3.5 (an eighth of a second
     of black between them) or at 3.0 (one on top of the other). There was no
     way to join two clips by hand without turning Snap off and being exact
     to the pixel.

     Now the edges of the other clips, the playhead, the markers and the very
     start pull first, for either end of the clip being dragged, from ten
     pixels away. Only when none of those is near does the half-second grid
     apply, as before. The trim handles get the same pull (and no grid: a
     trim was always free), so an edge can be dragged to the playhead or up
     to the next clip and stop there.
       mode 'move': t is where the clip would start
       mode 'l'   : t is where its left edge would be
       mode 'r'   : t is where its right edge would be */
  /* ---- 25. a long line of text stays inside the picture ---------------------
     Text was drawn one line per line typed, however long. At the size a new
     title starts at, about 35 letters fill the frame, so an ordinary sentence
     ran off both sides and the ends could not be read or reached. It now
     wraps at the edge of the frame: between words, and inside a word only
     when one word is wider than the frame on its own.

     One function, because three things have to agree on where the lines
     break: the picture (preview and export share the bundle's draw), the
     selection frame drawn round a title (editor-move.js) and the anchor
     maths (editor-shape.js).

     The clip's own Scale is allowed for, so a title made twice as big wraps
     at half as many letters. Keyframed scale is not: the breaks would move
     while it played. And a title whose Position X is keyframed is left
     alone, because a ticker is supposed to run off the edge. */
  var wrapCache = new Map();
  /* A text as the signs a reader sees: an emoji, a flag or a family is one. */
  var signer = null;
  try { signer = new Intl.Segmenter(undefined, { granularity: 'grapheme' }); } catch (e) {}
  function signs(s) { return signer ? Array.from(signer.segment(s), function (x) { return x.segment; }) : Array.from(s); }
  /* THE "TYPING" ANIMATION: what is on each line `at` seconds in. It was spread
     over the whole clip, so the last letter was due when the clip was already
     gone, and it counted half signs. Now a letter comes every 0.06 s, or faster
     when the clip is short, so that the last 40% of the clip can be read. One
     line after the other. */
  window.__ncTyped = function (lines, at, dur) {
    var all = lines.map(signs), n = all.reduce(function (m, l) { return m + l.length; }, 0);
    var left = Math.max(1, Math.floor(at / Math.max(1e-6, Math.min(dur * .6, n * .06)) * n + 1e-6));
    return all.map(function (l) { var k = Math.min(l.length, Math.max(0, left)); left -= l.length; return l.slice(0, k).join(''); });
  };
  window.__ncWrapText = function (ctx, clip, lines, frameW) {
    try {
      var x = (clip && clip.text) || {}, tr = (clip && clip.transform) || {};
      var kf = clip && clip.keyframes && clip.keyframes.positionX;
      if (kf && kf.length > 1) return lines;
      if (!(frameW > 0)) return lines;
      var sc = Math.max(.05, Math.abs(tr.scale == null ? 1 : tr.scale) * Math.abs(tr.stretchX == null ? 1 : tr.stretchX));
      /* Centred text has the whole frame. Text set to the left or the right
         starts AT its anchor, which sits in the middle of the frame until it
         is moved, so it only has the half on its own side. */
      var room = (x.align === 'left' || x.align === 'right') ? .46 : .92;
      var max = frameW * room / sc;
      var key = ctx.font + '|' + max.toFixed(1) + '|' + (x.uppercase ? 1 : 0) + '|' + lines.join('\n');
      var hit = wrapCache.get(key);
      if (hit) return hit;
      var wide = function (s) { return ctx.measureText(x.uppercase ? s.toUpperCase() : s).width; };
      var out = [];
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (wide(line) <= max) { out.push(line); continue; }
        var words = line.split(' '), cur = '';
        for (var w = 0; w < words.length; w++) {
          var word = words[w], both = cur ? cur + ' ' + word : word;
          if (wide(both) <= max) { cur = both; continue; }
          if (cur) out.push(cur);
          /* one word wider than the frame: break it where it stops fitting */
          for (var ch = wide(word) > max ? signs(word) : []; ch.length > 1 && wide(word) > max; word = ch.join('')) {
            var lo = 1, hi = ch.length - 1;
            while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (wide(ch.slice(0, mid).join('')) <= max) lo = mid; else hi = mid - 1; }
            out.push(ch.splice(0, lo).join(''));
          }
          cur = word;
        }
        if (cur) out.push(cur);
      }
      if (wrapCache.size > 80) wrapCache.delete(wrapCache.keys().next().value);
      wrapCache.set(key, out);
      return out;
    } catch (e) { return lines; }
  };

  /* ---- 26. a GIF moves ------------------------------------------------------
     An animated GIF was drawn as its first frame, in the preview and in the
     export: the picture is handed to the canvas as an <img>, and a canvas
     takes a still from an <img>. The library has had a kind called "gif" all
     along, and a meme that does not move is not the meme.

     The frames are decoded once, with the browser's own image decoder, and
     kept as bitmaps; the draw is then handed the frame that belongs to the
     moment being drawn, so the preview and the export pick the same one. It
     loops, like a GIF does. Where the browser has no image decoder, or the
     file is not animated, nothing changes: it is drawn as the still it was.

     Kept inside a memory budget: a big GIF is decoded smaller rather than not
     at all (it is being drawn into a video frame, not printed), and a very
     long one stops at 600 frames. */
  var gifs = new Map();                    /* blob url -> { state, frames, total } */
  var GIF_PIXELS = 40e6, GIF_FRAMES = 600;
  function isGif(a) { return !!a && (a.kind === 'gif' || /\.gif$/i.test(a.name || '')); }
  function gifLoad(url) {
    var g = gifs.get(url);
    if (g) return g;
    g = { state: 'loading', frames: [], total: 0 };
    gifs.set(url, g);
    if (typeof ImageDecoder === 'undefined') { g.state = 'still'; return g; }
    (async function () {
      try {
        var blob = await (await fetch(url)).blob();
        var type = blob.type || 'image/gif';
        if (!(await ImageDecoder.isTypeSupported(type))) { g.state = 'still'; return; }
        var dec = new ImageDecoder({ data: await blob.arrayBuffer(), type: type });
        await dec.tracks.ready;
        var track = dec.tracks.selectedTrack, n = track ? track.frameCount : 0;
        if (!track || !track.animated || n < 2) { g.state = 'still'; try { dec.close(); } catch (e) {} return; }
        n = Math.min(n, GIF_FRAMES);
        var at = 0, scale = 0, frames = [];
        for (var i = 0; i < n; i++) {
          var f = (await dec.decode({ frameIndex: i })).image;
          var w = f.displayWidth, h = f.displayHeight;
          if (!scale) scale = Math.min(1, Math.sqrt(GIF_PIXELS / (w * h * n)));
          /* Onto a canvas of its own. A bitmap made straight from the decoded
             frame was refused by drawImage here ("not of type..."), and a
             canvas is the one thing every draw and the chroma key accept. */
          var bmp = document.createElement('canvas');
          bmp.width = Math.max(2, Math.round(w * scale)); bmp.height = Math.max(2, Math.round(h * scale));
          bmp.getContext('2d').drawImage(f, 0, 0, bmp.width, bmp.height);
          /* a frame time of nothing, or next to nothing, means "the usual":
             every browser plays those at a tenth of a second */
          var dur = (f.duration || 0) / 1e6;
          if (!(dur > .011)) dur = .1;
          try { f.close(); } catch (e) {}
          /* So the chroma key (editor-shape.js) can tell one frame from the
             next: it keys its cache on the source's address. NOT by giving
             the frame a __ncDec, which is the export's own mark for "this is a
             video with a decoder": its drawImage then went looking for the
             decoder's picture, found none, and drew nothing at all. */
          try { bmp.src = url + '#f' + i; } catch (e) {}
          frames.push({ img: bmp, at: at, dur: dur });
          at += dur;
        }
        try { dec.close(); } catch (e) {}
        if (gifs.get(url) !== g) { frames.forEach(function (x) { try { x.img.width = 0; } catch (e) {} }); return; }
        g.frames = frames; g.total = at; g.state = 'ready';
      } catch (e) { g.state = 'still'; }
    })();
    return g;
  }
  function gifDrop(url) {
    var g = gifs.get(url);
    if (!g) return;
    gifs.delete(url);
    g.frames.forEach(function (x) { try { x.img.width = 0; } catch (e) {} });
  }
  /* What to draw for this picture at `u` seconds into its clip. */
  window.__ncGifFrame = function (el, clip, u) {
    try {
      if (!clip || !(el instanceof HTMLImageElement)) return el;
      var a = assetOf(clip.assetId);
      if (!isGif(a)) return el;
      var g = gifLoad(el.src || a.url);
      if (g.state !== 'ready' || !(g.total > 0)) return el;
      var t = (((+u || 0) * rateOf(clip) + (+clip.sourceStart || 0)) % g.total + g.total) % g.total;
      var lo = 0, hi = g.frames.length - 1;
      while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (g.frames[mid].at <= t) lo = mid; else hi = mid - 1; }
      return g.frames[lo].img;
    } catch (e) { return el; }
  };
  /* For the export: start decoding every GIF on the timeline, and say whether
     any is still on its way, so the first frames are not taken as stills. */
  window.__ncGifBusy = function () {
    try {
      var st = state(), busy = false;
      (st.clips || []).forEach(function (c) {
        var a = c.assetId && assetOf(c.assetId);
        if (isGif(a) && a.url && gifLoad(a.url).state === 'loading') busy = true;
      });
      return busy;
    } catch (e) { return false; }
  };

  window.__ncSnap = function (clip, t, pps, mode) {
    try {
      var st = state(), near = 10 / Math.max(1, +pps || 80), dur = +clip.duration || 0;
      var edges = [0], i;
      if (isFinite(st.playhead)) edges.push(st.playhead);
      for (i = 0; i < st.clips.length; i++) {
        var o = st.clips[i];
        if (o.id === clip.id) continue;
        edges.push(o.start, o.start + o.duration);
      }
      for (i = 0; i < (st.markers || []).length; i++) if (isFinite(st.markers[i].time)) edges.push(st.markers[i].time);
      var best = null, bestD = near;
      for (i = 0; i < edges.length; i++) {
        var e = edges[i], d = Math.abs(t - e);
        if (d < bestD) { bestD = d; best = e; }
        if (mode === 'move' && e - dur >= 0) { d = Math.abs(t + dur - e); if (d < bestD) { bestD = d; best = e - dur; } }
      }
      if (best !== null) return Math.max(0, best);
    } catch (e) {}
    return mode === 'move' ? Math.round(t * 2) / 2 : t;
  };

  /* ---- 20. the file's time is not the clip's time ---------------------------
     Time the Captions, Cut the Silence and Find the Scenes listen to (or
     look at) the whole FILE, and then put what they found on the timeline at
     "clip start + time in the file". That is only right for a clip that
     starts at the beginning of its file and plays at normal speed. Trim two
     seconds off the front and every caption was two seconds late; use the
     second half of a cut and the cuts landed in the wrong half or outside
     the clip altogether; at 2x everything was twice too far along.
       __ncSrcToTl(clip, t, margin)  file time -> timeline time, or null when
                                     that moment is not in the clip (or is
                                     within `margin` seconds of its edges)
       __ncSpans(clip, list, margin) [{start,end}] in file time -> [{at, end,
                                     len, whole}] on the timeline, cut to the
                                     clip, in order, none running into the
                                     next
       __ncOneStep(fn)               everything fn does is one Undo, not one
                                     per cut (a dozen scene cuts was two
                                     dozen presses) */
  function srcWindow(clip) {
    var r = rateOf(clip), from = +clip.sourceStart || 0;
    return { rate: r, from: from, to: from + clip.duration * r };
  }
  window.__ncSrcToTl = function (clip, t, margin) {
    try {
      var w = srcWindow(clip), m = (+margin || 0) * w.rate;
      if (!(t > w.from + m) || !(t < w.to - m)) return null;
      return +(clip.start + (t - w.from) / w.rate).toFixed(4);
    } catch (e) { return null; }
  };
  window.__ncSpans = function (clip, list, margin) {
    var out = [];
    try {
      var w = srcWindow(clip), m = (+margin || 0) * w.rate;
      (list || []).slice().sort(function (a, b) { return a.start - b.start; }).forEach(function (s) {
        var a = Math.max(s.start, w.from), b = Math.min(s.end, w.to);
        if (!(b - a > .05 * w.rate)) return;
        out.push({ at: +(clip.start + (a - w.from) / w.rate).toFixed(4), end: +(clip.start + (b - w.from) / w.rate).toFixed(4),
                   whole: s.start > w.from + m && s.end < w.to - m });
      });
      for (var i = 0; i < out.length; i++) {
        var stop = i + 1 < out.length ? Math.min(out[i].end, out[i + 1].at) : out[i].end;
        out[i].len = Math.max(.2, +(stop - out[i].at).toFixed(4));
      }
    } catch (e) {}
    return out;
  };
  window.__ncOneStep = function (fn) {
    var st0 = state(), n0 = st0.past.length, future0 = st0.future;
    try { st0.pushHistory(); } catch (e) {}
    quiet++; window.__ncNoTidy = true;      /* editor-tidy.js: do not slide the lane between the cuts */
    try { return fn(); }
    finally {
      quiet--; window.__ncNoTidy = false;
      /* a tool that found nothing to do has not earned an Undo step (nor
         the right to throw away what Redo was holding) */
      try {
        var st1 = state();
        if (st1.clips === st0.clips && st1.tracks === st0.tracks && st1.markers === st0.markers && st1.settings === st0.settings && st1.past.length === n0 + 1)
          store().setState({ past: st1.past.slice(0, -1), future: future0 });
      } catch (e) {}
    }
  };

  /* ---- 22. a finger on the timeline ------------------------------------------
     On a phone or a tablet, a finger put on a clip started moving the clip
     AND, a moment later, the browser decided the gesture was a scroll and
     took it away. So scrolling the timeline nudged whatever clip the swipe
     began on (and snapped it somewhere), and a real drag stopped a few
     pixels in. Trimming an edge did the same.

     The rule phone editors use: touch a clip to select it; drag a clip that
     is selected. A clip that is not selected lets the timeline scroll under
     the finger. The half of that which is the editor's own drag handler is
     patched in editor.html; this is the half that tells the browser a
     selected clip (the one wearing the ring) is not for scrolling. */
  try {
    var touchCss = document.createElement('style');
    touchCss.id = 'nc-core-touch';
    /* 24. AND A SIDEWAYS SWIPE MUST NOT LEAVE THE EDITOR. Two fingers
       sideways on a trackpad (or a finger from the screen edge) is "Back" to
       a browser whenever the thing under it has nothing left to scroll —
       which is the timeline at its start, and everywhere that is not the
       timeline. Scrolling back to the beginning of the timeline and going a
       little too far left the editor altogether. overscroll-behavior tells
       the browser the page does not hand that gesture on. */
    touchCss.textContent = '.cursor-grab.ring-2{touch-action:none}' +
      /* ON html AND NOT ON body. The page itself scrolls through html; body is a
         box inside it with nothing of its own to scroll, and told not to hand
         anything on it swallowed every finger: on a phone the editor is two
         screens tall and could not be moved at all. The panels keep sideways to
         themselves and hand up and down on when they reach their end. */
      'html{overscroll-behavior:none}' +
      '.overflow-auto,.overflow-y-auto,.overflow-x-auto{overscroll-behavior-x:contain}' +
      /* THE RULER BLURRED WHATEVER WAS BEHIND IT, AND WHAT IS BEHIND IT IS
         THE TIMELINE SCROLLING. It is a sticky strip across the whole width
         with backdrop-blur on it, so every frame of a scroll the browser had
         to take the tracks passing underneath, blur them, and draw the ruler
         over the result — for a strip that is 80% opaque and 32px tall,
         where the blur cannot be seen. Measured with it off: frames slower
         than 25ms during a sideways scroll went from 30 to 10. It is the
         same colour it was, made solid, and nothing is blurred. */
      '#root .sticky.top-0.backdrop-blur{-webkit-backdrop-filter:none !important;backdrop-filter:none !important}' +
      'html:not([data-theme="light"]) #root .sticky.top-0.backdrop-blur{background-color:rgb(11,13,19)}';
    (document.head || document.documentElement).appendChild(touchCss);
  } catch (e) {}

  /* ---- 23. a file dropped anywhere is a file for the editor -------------------
     Only the Media Library and the timeline listened for a drop. A video
     dragged from a folder onto the PREVIEW — the biggest thing on the page,
     and where most people aim — was not theirs, so the browser did what it
     does with a dropped file: it opened it, in this tab, in place of the
     editor. Everything since the last save was gone and the Back button
     brought back an editor with nothing playing.

     A file dropped anywhere on the page is now imported (through the same
     picker the Upload button uses, so it is measured and checked the same
     way), and nothing dropped on the page can replace it. A library tile
     dropped on the preview goes on the timeline at the playhead. */
  function overField(t) { return !!(t && t.closest && t.closest('input,textarea,[contenteditable="true"]')); }
  function hasType(dt, type) {
    try { var ts = dt && dt.types; if (!ts) return false; for (var i = 0; i < ts.length; i++) if (ts[i] === type) return true; } catch (e) {}
    return false;
  }
  function inLibraryZone(t) {
    try {
      var z = t && t.closest && t.closest('.overflow-y-auto');
      if (!z) return false;
      /* by what is in it, not by its heading: the heading is translated
         ("Biblioteca de medios"), and matching the English left every file
         dropped on the library imported twice in every other language */
      var panel = z.parentElement;
      return !!(panel && panel.querySelector('input[type="file"][multiple][accept*="video"]'));
    } catch (e) { return false; }
  }
  function importDropped(files) {
    if (!files || !files.length) return;
    var st = state();
    function give(tries) {
      var inp = document.querySelector('input[type="file"][multiple][accept*="video"]');
      if (!inp) {
        if (tries > 20) { say('Open the Media panel and drop the file there.'); return; }
        try { if (tries === 0 && st.setActivePanel) st.setActivePanel('media'); } catch (e) {}
        return setTimeout(function () { give(tries + 1); }, 60);
      }
      try {
        var dt = new DataTransfer();
        for (var i = 0; i < files.length; i++) dt.items.add(files[i]);
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        say(files.length === 1 ? 'Adding "' + String(files[0].name).slice(0, 40) + '" to your library…' : 'Adding ' + files.length + ' files to your library…');
      } catch (e) { say('That could not be added. Use the Upload button in the Media panel.'); }
    }
    give(0);
  }
  window.addEventListener('dragover', function (e) {
    /* text dragged into a text box is the box's business; a FILE never is */
    if (e.defaultPrevented || (overField(e.target) && !hasType(e.dataTransfer, 'Files'))) return;
    e.preventDefault();
    try { e.dataTransfer.dropEffect = hasType(e.dataTransfer, 'Files') || hasType(e.dataTransfer, 'application/x-asset') ? 'copy' : 'none'; } catch (err) {}
  });
  window.addEventListener('drop', function (e) {
    if (overField(e.target) && !hasType(e.dataTransfer, 'Files')) return;
    var dt = e.dataTransfer, files = [];
    try { if (dt && dt.files) for (var i = 0; i < dt.files.length; i++) files.push(dt.files[i]); } catch (err) {}
    if (files.length) {
      var theirs = e.defaultPrevented && inLibraryZone(e.target);     /* the library imports its own drops */
      e.preventDefault();
      if (!theirs) importDropped(files);
      return;
    }
    if (e.defaultPrevented) return;                                   /* a lane took it */
    e.preventDefault();
    try {
      var id = dt && dt.getData && dt.getData('application/x-asset'), a = id ? assetOf(id) : null;
      if (a && e.target && e.target.closest && e.target.closest('canvas')) {
        var st = state(), want = a.kind === 'audio' ? 'audio' : 'video', tk = null;
        for (var k = 0; k < st.tracks.length; k++) if (st.tracks[k].kind === want && !st.tracks[k].locked) { tk = st.tracks[k]; break; }
        st.addClipFromAsset(id, tk ? tk.id : '', st.playhead);
      }
    } catch (err) {}
  });

  /* 24, the half that does the work. The style rule above is the polite way
     to say it and some browsers do not listen (measured: with it in place,
     scrolling sideways over the preview and then over the timeline still
     went Back). A sideways scroll that nothing under the pointer can still
     use is taken here, so there is nothing left over for the browser to
     turn into a page change. Up-and-down scrolling, pinch zoom and a
     sideways scroll that the timeline CAN use are not touched. */
  /* AND IT MADE THE TIMELINE SCROLL BADLY, WHICH IS WORSE THAN WHAT IT FIXED.
     A wheel listener that may call preventDefault has to be registered as
     not passive, and a not-passive wheel listener on the window tells the
     browser one thing about every scroll on the page: wait. It may not move
     anything until this function has run and said whether it objects. So
     the timeline — the one thing here that is scrolled all day — could not
     be scrolled on the browser's own fast path; every tick queued behind
     whatever the page was doing, and the page is drawing a video. Reported
     as "when I scroll on the timeline it's a bit laggy".

     The listener is only needed where a sideways scroll has nowhere to go.
     Over something that scrolls sideways there is nothing to take: the
     scroller uses it, and at its ends overscroll-behavior (which a real
     scroller does honour) keeps it from becoming Back. So the listener is
     taken OFF while the pointer is over a sideways scroller and put back
     when it leaves — off, the page has no blocking wheel listener at all
     and the browser scrolls without asking. */
  function sideScroller(n) {
    for (; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 1) {
        var ox = getComputedStyle(n).overflowX;
        if (ox === 'auto' || ox === 'scroll') return n;
      }
    }
    return null;
  }
  function guardWheel(e) {
    try {
      if (e.ctrlKey || e.defaultPrevented) return;
      var sc = sideScroller(e.target);
      if (sc) { overScroller(sc); return; }          /* it should not have been on: stand down */
      var dx = e.deltaX;
      if (!dx || Math.abs(dx) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
    } catch (err) {}
  }
  var guardOn = false;
  function guard(on) {
    if (on === guardOn) return;
    guardOn = on;
    if (on) window.addEventListener('wheel', guardWheel, { passive: false });
    else window.removeEventListener('wheel', guardWheel, { passive: false });
  }
  function overScroller(sc) {
    try { if (sc.style.overscrollBehaviorX !== 'contain') sc.style.overscrollBehaviorX = 'contain'; } catch (e) {}
    guard(false);
  }
  guard(true);
  /* Which it is, is asked when the pointer crosses into a different element
     — not on every move — and the answer for an element is remembered for a
     couple of seconds, because the timeline is a thousand small elements and
     walking up from each one is the kind of work this was written to stop. */
  var seenAt = new WeakMap();
  document.addEventListener('pointerover', function (e) {
    try {
      var t = e.target, now = Date.now(), hit = seenAt.get(t);
      if (!hit || now - hit.at > 2000) { hit = { at: now, sc: sideScroller(t) }; seenAt.set(t, hit); }
      if (hit.sc) overScroller(hit.sc); else guard(true);
    } catch (err) {}
  }, { passive: true });

  /* ---- 15. is this file something the editor can play? ----------------------
     The import measures a file and, when that fails, adds it anyway with no
     length: an empty or cut-off video became a tile with no picture that
     went on the timeline as five seconds of black. And a voice recording is
     added with no length at all, so it too went on as five seconds however
     long was said. Each new video, sound or picture is opened once more
     here, quietly: one that cannot be opened is taken back out with a line
     saying so, and one that opens but had no length is given its real one.
     A file that is only slow to open is left alone. */
  function dropAsset(a, why) {
    try {
      var st = state();
      if (!st.assets.some(function (x) { return x.id === a.id; })) return;
      store().setState({
        assets: st.assets.filter(function (x) { return x.id !== a.id; }),
        clips: st.clips.filter(function (x) { return x.assetId !== a.id; }),
        selectedClipId: st.clips.some(function (x) { return x.id === st.selectedClipId && x.assetId === a.id; }) ? null : st.selectedClipId
      });
      say('"' + String(a.name || 'That file').slice(0, 60) + '" ' + why);
    } catch (e) {}
  }
  function setLength(a, d) {
    try {
      var st = state();
      store().setState({
        assets: st.assets.map(function (x) { return x.id === a.id && !(x.duration > 0) ? Object.assign({}, x, { duration: +d.toFixed(3) }) : x; }),
        /* a clip already made from it while it had no length got five seconds */
        clips: st.clips.map(function (x) { return x.assetId === a.id && (x.sourceStart || 0) + x.duration * rateOf(x) > d + .01 ? Object.assign({}, x, { duration: Math.max(.1, +((d - (x.sourceStart || 0)) / rateOf(x)).toFixed(3)) }) : x; })
      });
    } catch (e) {}
  }
  function verify(a) {
    if (!a || !a.url || typeof a.url !== 'string') return;
    /* only files from this device: a picture from the web that is slow or
       offline is not a broken file */
    if (!/^(blob:|data:)/.test(a.url)) return;
    if (a.kind === 'image' || a.kind === 'gif') {
      var im = new Image();
      im.onerror = function () {
        dropAsset(a, /\.(heic|heif)$/i.test(a.name || '')
          ? 'is an iPhone HEIC photo, which this browser cannot open. Save it as JPG or PNG first.'
          : 'could not be opened as a picture.');
      };
      im.src = a.url;
      return;
    }
    if (a.kind !== 'video' && a.kind !== 'audio') return;
    if (a.duration > 0 && isFinite(a.duration)) return;          /* it was measured: it plays */
    var el = document.createElement(a.kind === 'video' ? 'video' : 'audio'), done = false, timer = 0;
    function end() { done = true; clearTimeout(timer); try { el.removeAttribute('src'); el.load(); } catch (e) {} }
    el.preload = 'metadata'; el.muted = true;
    el.onerror = function () {
      if (done) return; end();
      /* the commonest real case: an iPhone .mov in HEVC, on a browser
         without that decoder. "Try a MOV" would be no help to them. */
      dropAsset(a, /\.(mov|hevc|m4v)$/i.test(a.name || '')
        ? 'cannot be played by this browser. If it came from an iPhone, export or convert it to MP4 (H.264) and add that.'
        : 'could not be read. Try an MP4, WebM or MP3 file.');
    };
    el.onloadedmetadata = function () {
      if (done) return;
      var d = el.duration;
      if (d > 0 && isFinite(d)) { end(); setLength(a, d); return; }
      /* a recording has no length written at the front: go to the end to learn it */
      el.ontimeupdate = el.ondurationchange = function () {
        if (done) return;
        var d2 = el.duration;
        if (d2 > 0 && isFinite(d2)) { end(); setLength(a, d2); }
      };
      try { el.currentTime = 1e7; } catch (e) {}
    };
    timer = setTimeout(function () { if (!done) end(); }, 20000);
    el.src = a.url;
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
    /* 18. the clip panel prints these with toFixed: one that is missing took
       the whole editor off the page the moment the clip was selected */
    if (typeof c.sourceStart !== 'number' || !isFinite(c.sourceStart) || c.sourceStart < 0) set('sourceStart', 0);
    if (typeof c.name !== 'string') set('name', c.name == null ? 'Clip' : String(c.name));
    if (c.volume != null && (typeof c.volume !== 'number' || !isFinite(c.volume) || c.volume < 0)) set('volume', 1);
    ['fadeIn', 'fadeOut'].forEach(function (f) { if (c[f] != null && (typeof c[f] !== 'number' || !isFinite(c[f]) || c[f] < 0)) set(f, 0); });
    return out || c;
  }

  /* ---- 18. where a pasted clip can go ----------------------------------------
     Paste put the copy at the playhead on the lane it came from — which, with
     the playhead inside the clip that was copied, is on top of it: one
     picture hidden under the other and both soundtracks playing. A copy now
     goes on the first lane of its kind that is free at the playhead (its own
     lane first), and if none is, on its own lane straight after whatever is
     in the way. */
  function lanesFor(trackId) {
    var st = state(), own = trackOf(trackId), out = [];
    if (!own) return out;
    out.push(own);
    for (var i = 0; i < st.tracks.length; i++) { var t = st.tracks[i]; if (t.id !== own.id && t.kind === own.kind && !t.locked) out.push(t); }
    return out;
  }
  function freeAt(trackId, from, dur, notId) {
    var st = state();
    for (var i = 0; i < st.clips.length; i++) {
      var x = st.clips[i];
      if (x.trackId !== trackId || x.id === notId) continue;
      if (x.start < from + dur - 1e-3 && from < x.start + x.duration - 1e-3) return false;
    }
    return true;
  }
  function place(trackId, start, dur, notId) {
    start = Math.max(0, +start || 0); dur = Math.max(.1, +dur || .1);
    var lanes = lanesFor(trackId), i;
    for (i = 0; i < lanes.length; i++) if (freeAt(lanes[i].id, start, dur, notId)) return { trackId: lanes[i].id, start: start };
    if (!lanes.length) return { trackId: trackId, start: start };
    var st = state(), on = st.clips.filter(function (x) { return x.trackId === trackId && x.id !== notId; })
                                     .sort(function (a, b) { return a.start - b.start; }), at = start;
    for (i = 0; i < on.length; i++) if (on[i].start < at + dur - 1e-3 && at < on[i].start + on[i].duration - 1e-3) at = on[i].start + on[i].duration;
    return { trackId: trackId, start: +at.toFixed(5) };
  }
  var mending = false, mended = 0;
  function mendAll(st) {
    if (mending || !st || !Array.isArray(st.clips)) return;
    var changed = false, next = st.clips.map(function (c) { var m = mend(c); if (m !== c) changed = true; return m; });
    if (!changed) return;
    mending = true; mended++;
    try { store().setState({ clips: next }); } finally { mending = false; }
  }

  /* A MOVE AT THE END STAYS AT THE END. Fade out, Slide out and the rest are a
     long hold and then a last stretch that arrives exactly where the clip
     stops. When the end is dragged, that last stretch goes with it: a clip made
     shorter still fades, and one made longer is not black for the rest of its
     length. Its own length is written on its first point (tail), so a clip
     pulled very short and back out ends up as it was. A move in the middle, at
     the start or over the whole clip is not touched. */
  function closing(id, was) {
    var c = clipOf(id), out = null;
    if (!c || !isObj(c.keyframes) || Math.abs(c.duration - was) < 1e-9) return;
    Object.keys(c.keyframes).forEach(function (p) {
      var list = c.keyframes[p];
      if (!Array.isArray(list) || list.length < 3 || !list.every(function (f) { return f && isFinite(f.time) && typeof f.value === 'number'; })) return;
      var r = list.slice().sort(function (a, b) { return a.time - b.time; }), last = r[r.length - 1], from = null, shape = function (f) { return f.v0 != null ? f.v0 : f.value; };
      if (Math.abs(last.time - was) > .02) return;
      r.forEach(function (f) { if (f !== last && f.tail > 0 && Math.abs(last.time - f.tail - f.time) < 2e-3) from = f; });
      if (!from) {
        var a = r[r.length - 2], b = r[r.length - 3];
        if (Math.abs(shape(a) - shape(b)) > 1e-6 || Math.abs(shape(last) - shape(a)) < 1e-9) return;
        from = a;
      }
      var tail = from.tail > 0 && Math.abs(last.time - from.tail - from.time) < 2e-3 ? from.tail : +(last.time - from.time).toFixed(4);
      out = out || Object.assign({}, c.keyframes);
      out[p] = list.map(function (f) {
        return f === last ? Object.assign({}, f, { time: +c.duration.toFixed(4) }) : f === from ? Object.assign({}, f, { time: +(c.duration - tail).toFixed(4), tail: tail }) : f;
      });
    });
    if (out) store().setState({ clips: state().clips.map(function (x) { return x.id === id ? Object.assign({}, x, { keyframes: out }) : x; }) });
  }

  var AFTER = .002;        /* seconds: a clip that starts this little before another one's end comes after it */
  /* The buttons under the keyframe graph. The first four say how every move of
     this control arrives; Bounce and Elastic write the little moves at the end
     of the last one, and pressing another takes those off again. */
  var EASES = { 'Linear': 'linear', 'Ease In': 'easeIn', 'Ease Out': 'easeOut', 'Ease In Out': 'easeInOut' };
  var TAILS = { 'Bounce': [[.45, 1, 'easeIn'], [.62, .8, 'easeOut'], [.78, 1, 'easeIn'], [.89, .94, 'easeOut']], 'Elastic': [[.4, 1.2, 'easeOut'], [.6, .9, 'easeInOut'], [.8, 1.05, 'easeInOut']] };
  function ease(id, prop, name) {
    var c = clipOf(id), list = c && c.keyframes && c.keyframes[prop];
    if (!c || !(EASES[name] || TAILS[name])) return false;
    if (refuseIfLocked(c)) return false;
    var r = (list || []).filter(function (f) { return f && !f.tailOf; }).sort(function (a, b) { return a.time - b.time; });
    if (r.length < 2) { say('Add two keyframes first: this is how it moves from one to the next.', 4200); return false; }
    if (EASES[name]) r = r.map(function (f) { return Object.assign({}, f, { easing: EASES[name] }); });
    else {
      var a = r[r.length - 2], b = r[r.length - 1], n = Date.now().toString(36);
      TAILS[name].forEach(function (s, i) {
        r.splice(r.length - 1, 0, { id: 'kf_' + n + i, time: +(a.time + (b.time - a.time) * s[0]).toFixed(4), value: +(a.value + (b.value - a.value) * s[1]).toFixed(5), easing: s[2], tailOf: name });
      });
      r[r.length - 1] = Object.assign({}, b, { easing: name === 'Bounce' ? 'easeIn' : 'easeInOut' });
    }
    try { state().pushHistory(); } catch (e) {}
    var keys = Object.assign({}, c.keyframes); keys[prop] = r;
    store().setState({ clips: state().clips.map(function (x) { return x.id === id ? Object.assign({}, x, { keyframes: keys }) : x; }) });
    return true;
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

    /* 13. taking a marker off can be undone, like putting one on */
    wrap('removeMarker', function (orig) { return function (id) {
      try {
        var ms = state().markers || [], has = false;
        for (var i = 0; i < ms.length; i++) if (ms[i].id === id) has = true;
        if (!has) return;
        state().pushHistory();
      } catch (e) {}
      return orig.apply(this, arguments);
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

    /* 27. THE ACTIONS THAT TOOK ANYTHING. Each of these wrote what it was
       handed straight into the project: a playhead of NaN, a zoom of NaN, a
       keyframe at 99 seconds on a four-second clip or with no number in it,
       a frame 0 pixels wide at 0 frames a second, a track of a kind that
       does not exist (named "undefined1"). None of that comes from a button
       — it comes from a number box mid-edit, an AI edit, a pasted project —
       and once it is in the project it is saved, and the next thing to
       divide by it draws nothing. Refused here, where everything passes. */
    wrap('setPlayhead', function (orig) { return function (t) {
      t = +t;
      if (!isFinite(t)) return;
      return orig.call(this, Math.max(0, t));
    }; });
    wrap('setZoom', function (orig) { return function (z) {
      z = +z;
      if (!isFinite(z)) return;
      return orig.call(this, z);
    }; });
    wrap('addKeyframe', function (orig) { return function (id, prop, kf) {
      var c = clipOf(id);
      if (!c || typeof prop !== 'string' || !prop || !isObj(kf)) return;
      var t = +kf.time, v = +kf.value;
      if (!isFinite(t) || !isFinite(v)) return;
      t = Math.min(Math.max(0, t), +c.duration || 0);
      return orig.call(this, id, prop, Object.assign({}, kf, { time: t, value: v }));
    }; });
    wrap('addTrack', function (orig) { return function (kind) {
      if (['video', 'audio', 'text', 'effect'].indexOf(kind) === -1) return;
      return orig.apply(this, arguments);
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
      /* Reverse is on and its copy is still being made (editor-moves.js): the front of
         the clip is the END of the stretch, so the two edges change places. */
      var back = !!(media && !frozen && c.speed && c.speed.reverse && !c.ncRev);
      if (back) {
        if (left) { if (ends && dur > (a.duration - src) / rate) { dur = (a.duration - src) / rate; start = oldEnd - dur; } }
        else { newSrc = src + (c.duration - dur) * rate; if (newSrc < 0) { dur += newSrc / rate; newSrc = 0; } }
      } else if (left && media && !frozen) {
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
      var moved = Math.abs(newSrc - src) > 1e-9 || (back && left);
      if (moved) {
        var s2 = state(), by = start - c.start;
        store().setState({ clips: s2.clips.map(function (x) {
          if (x.id !== id) return x;
          var y = Object.assign({}, x, { sourceStart: +newSrc.toFixed(5) });
          /* 14. the animation belongs to the footage: what is cut off the
             front takes that much of the animation's time with it. Nothing
             is thrown away — a keyframe before the new start still shapes
             the first moments, and dragging the edge back out restores it. */
          if (Math.abs(by) > 1e-9 && x.keyframes && typeof x.keyframes === 'object' && !Array.isArray(x.keyframes)) {
            var kf = {}, any = false;
            Object.keys(x.keyframes).forEach(function (p) {
              var list = x.keyframes[p];
              kf[p] = Array.isArray(list) ? list.map(function (f) {
                if (!f || typeof f.time !== 'number' || !isFinite(f.time)) return f;
                any = true; return Object.assign({}, f, { time: +(f.time - by).toFixed(4) });
              }) : list;
            });
            if (any) y.keyframes = kf;
          }
          return y;
        }) });
      }
      if (!moved || (back && !left)) closing(id, c.duration);
    }; });

    wrap('splitClip', function (orig) { return function (id, at) {
      var before = clipOf(id);
      if (refuseIfLocked(before)) return;
      /* 16. a cut a hair from the edge left a piece shorter than a frame or
         two: on the timeline, in the project, and never once on screen */
      if (before && at > before.start && at < before.start + before.duration &&
          (at - before.start < .05 || before.start + before.duration - at < .05)) {
        say('That is too close to the edge of the clip to cut.'); return;
      }
      var was = {}; state().clips.forEach(function (x) { was[x.id] = 1; });
      var r = orig.apply(this, arguments);
      try {
        var s2 = state();
        if (!before || !(at > before.start + 1e-9 && at < before.start + before.duration - 1e-9)) return r;
        var second = null;
        for (var i = 0; i < s2.clips.length; i++) { var x = s2.clips[i]; if (x.id === s2.selectedClipId && !was[x.id] && x.trackId === before.trackId) second = x; }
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
        /* "after the clip" allows for the rounding older projects were saved
           with: a neighbour that starts a hair early is still a neighbour */
        var end = copy.start + copy.duration, hit = false, first = Infinity;
        for (i = 0; i < s2.clips.length; i++) {
          var x = s2.clips[i];
          if (x.id === copy.id || x.trackId !== copy.trackId || x.start < copy.start - AFTER) continue;
          first = Math.min(first, x.start);
          if (x.start < end - 1e-6 && x.start + x.duration > copy.start + AFTER) hit = true;
        }
        var push = Math.max(copy.duration, end - first);
        if (hit) store().setState({ clips: s2.clips.map(function (x) {
          return (x.id !== copy.id && x.trackId === copy.trackId && x.start >= copy.start - AFTER) ? Object.assign({}, x, { start: +(x.start + push).toFixed(5) }) : x;
        }) });
      } catch (e) {}
      return r;
    }; });

    /* 9. what was removed from the library, in case Undo wants it back */
    wrap('removeAsset', function (orig) { return function (id) {
      try { var a = assetOf(id); if (a) gone[id] = a; } catch (e) {}
      try { var ag = assetOf(id); if (ag && ag.url) gifDrop(ag.url); } catch (e) {}
      return orig.apply(this, arguments);
    }; });
    ['undo', 'redo'].forEach(function (name) {
      wrap(name, function (orig) { return function () {
        /* THE FILE HAS TO BE BACK BEFORE THE CLIPS ARE. Undoing "remove this
           file from the library" brings back the clips that used it, and the
           file itself was put back just after, below. In between, for one
           tick, the timeline held clips whose file was missing, and the
           reverse tool is watching for exactly that: it took them for clips
           that had lost their reversed copy and put the original footage
           back. So removing a reversed clip's file and pressing Undo returned
           the clips the right way round, not reversed. The step that is about
           to come back is looked at first and its files go in ahead of it. */
        try {
          var s0 = state(), had = {}, pre = [], seen = [];
          for (var q = 0; q < s0.assets.length; q++) had[s0.assets[q].id] = 1;
          var p0 = s0.past || [], f0 = s0.future || [];
          /* Undo takes the newest past step; Redo takes the first future one. */
          [name === 'undo' ? p0[p0.length - 1] : f0[0]].forEach(function (snap) {
            if (!snap || !snap.clips || seen.indexOf(snap) >= 0) return;
            seen.push(snap);
            for (var z = 0; z < snap.clips.length; z++) {
              var id0 = snap.clips[z].assetId;
              if (id0 && !had[id0] && gone[id0]) { had[id0] = 1; pre.push(gone[id0]); }
            }
          });
          if (pre.length) store().setState({ assets: s0.assets.concat(pre) });
        } catch (e) {}
        var called = (state().settings || {}).name, r = orig.apply(this, arguments);
        /* The name is not an edit to the film: the box at the top still said the
           new one while the export was saved under the old. */
        try { if (called != null && state().settings.name !== called) store().setState({ settings: Object.assign({}, state().settings, { name: called }) }); } catch (e) {}
        try {
          var s2 = state(), have = {}, back = [], i;
          for (i = 0; i < s2.assets.length; i++) have[s2.assets[i].id] = 1;
          for (i = 0; i < s2.clips.length; i++) {
            var aid = s2.clips[i].assetId;
            if (aid && !have[aid] && gone[aid]) { have[aid] = 1; back.push(gone[aid]); }
          }
          if (back.length) store().setState({ assets: s2.assets.concat(back) });
        } catch (e) {}
        /* 13. the step that was undone may have been the one that made the
           selected clip: nothing is selected then, rather than a clip that
           is not there */
        try {
          var s3 = state(), fix = null;
          if (s3.selectedClipId && !clipOf(s3.selectedClipId)) (fix = fix || {}).selectedClipId = null;
          if (s3.selectedTrackId && !trackOf(s3.selectedTrackId)) (fix = fix || {}).selectedTrackId = null;
          if (fix) store().setState(fix);
        } catch (e) {}
        return r;
      }; });
    });

    /* 15. a file that cannot be played does not stay in the library */
    wrap('addAssets', function (orig) { return function (list) {
      /* The library is not part of what Undo keeps, so the step the bundle
         records here undid nothing: one wasted press after every import. */
      var r; quiet++;
      try { r = orig.apply(this, arguments); } finally { quiet--; }
      try { (Array.isArray(list) ? list : []).forEach(verify); } catch (e) {}
      return r;
    }; });

    /* 18. Ctrl+V: only something that is a clip, on a track and with a file
       this project has, and not on top of what is already there */
    wrap('addClip', function (orig) { return function (clip) {
      if (!isObj(clip) || ['video', 'audio', 'text', 'effect'].indexOf(clip.kind) === -1) { say('That is not a clip that can be pasted here.'); return; }
      var st = state(), a = clip.assetId ? assetOf(clip.assetId) : null;
      if ((clip.kind === 'audio' || (clip.kind === 'video' && clip.assetId)) && !a) { say('That clip\'s file is not in this project. Add the file first, then paste.'); return; }
      var n = Object.assign({}, clip);
      if (!trackOf(n.trackId)) {
        var want = n.kind === 'audio' ? 'audio' : (n.kind === 'text' ? 'text' : 'video'), t = null;
        for (var i = 0; i < st.tracks.length; i++) if (st.tracks[i].kind === want && !st.tracks[i].locked) { t = st.tracks[i]; break; }
        if (!t) { say('There is no ' + want + ' track to paste onto.'); return; }
        n.trackId = t.id;
      }
      if (locked(n.trackId)) { say('That track is locked. Unlock it to change its clips.'); return; }
      n = mend(n);
      if (n === clip) n = Object.assign({}, clip);
      var spot = place(n.trackId, n.start, n.duration, n.id);
      n.trackId = spot.trackId; n.start = spot.start;
      return orig.call(this, n);
    }; });

    /* 21. a second title does not land on the first. "Add Text" (and an
       emoji, and a preset) put the title at the playhead on the first text
       lane — so pressing it twice left two titles in one place on the lane,
       one hidden under the other, where only the top one could be clicked.
       A title pressed into a busy spot goes on a text lane that is free
       there, and if there is none a new one is made for it — one Undo for
       the pair. Only for a title somebody presses for: a tool that lays out
       many (captions) has done its own arithmetic. */
    wrap('addTextClip', function (orig) { return function (trackId, start, content) {
      var tk = trackOf(trackId), i;
      /* 27. A TITLE WITH NO LANE. With every text lane deleted, Add Text
         made a clip that belonged to a track that was not there: in the
         project, counted, saved, and nowhere on the timeline to click. It
         goes on a text lane that exists, and if there is none one is made. */
      if (!tk || tk.kind !== 'text') {
        var all = state().tracks, alt = null;
        for (i = 0; i < all.length; i++) if (all[i].kind === 'text') { alt = all[i]; break; }
        if (!alt) {
          try { state().addTrack('text'); } catch (e) {}
          all = state().tracks;
          for (i = 0; i < all.length; i++) if (all[i].kind === 'text') { alt = all[i]; break; }
        }
        if (!alt) return;
        tk = alt; trackId = alt.id; arguments[0] = alt.id;
      }
      if (!inEvent || !tk) return orig.apply(this, arguments);
      var at = Math.max(0, +start || 0), ts = state().tracks, to = null;
      if (!tk.locked && freeAt(tk.id, at, 4)) return orig.apply(this, arguments);
      for (i = 0; i < ts.length; i++) if (ts[i].kind === 'text' && !ts[i].locked && freeAt(ts[i].id, at, 4)) { to = ts[i]; break; }
      if (to) return orig.call(this, to.id, start, content);
      var self = this, r;
      try { state().pushHistory(); } catch (e) {}
      quiet++;
      try {
        state().addTrack('text');
        ts = state().tracks;
        for (i = ts.length - 1; i >= 0; i--) if (ts[i].kind === 'text' && !ts[i].locked && freeAt(ts[i].id, at, 4)) { to = ts[i]; break; }
        r = orig.call(self, to ? to.id : trackId, start, content);
      } finally { quiet--; }
      if (to) say('That spot already had a title, so this one is on its own lane (' + to.name + ').');
      return r;
    }; });

    /* 10. a video does not land on a video */
    wrap('addClipFromAsset', function (orig) { return function (assetId, trackId, start) {
      var before = {}, i;
      /* 19. a sound goes on a sound lane, a picture or a video on one that is
         drawn, and nothing is added to a lane that is locked */
      try {
        var a0 = assetOf(assetId), tk = trackOf(trackId);
        if (a0) {
          var sound = a0.kind === 'audio';
          var wrong = !tk || (sound ? tk.kind !== 'audio' : tk.kind === 'audio');
          if (wrong || tk.locked) {
            var ts = state().tracks, to = null;
            for (i = 0; i < ts.length; i++) if (!ts[i].locked && (sound ? ts[i].kind === 'audio' : ts[i].kind === 'video')) { to = ts[i]; break; }
            if (!to) {
              var kindWanted = sound ? 'audio' : 'video', anyOfKind = false;
              for (i = 0; i < ts.length; i++) if (ts[i].kind === kindWanted) anyOfKind = true;
              if (anyOfKind) {
                say(!wrong ? 'That track is locked. Unlock it to add to it.'
                           : (sound ? 'Every sound track is locked. Unlock one to add a sound.'
                                    : 'Every video track is locked. Unlock one to add to it.'));
                return;
              }
              /* the lane was removed: make one rather than do nothing */
              state().addTrack(kindWanted);
              ts = state().tracks;
              for (i = 0; i < ts.length; i++) if (!ts[i].locked && ts[i].kind === kindWanted) { to = ts[i]; break; }
              if (!to) return;
              tk = null;
            }
            if (wrong && tk) say(sound ? 'Sounds go on a sound lane, so it is on ' + to.name + '.' : 'That lane is for sound, so it is on ' + to.name + '.');
            else if (!wrong) say(tk.name + ' is locked, so it is on ' + to.name + '.');
            trackId = to.id;
          }
        }
      } catch (e) {}
      try { (state().clips || []).forEach(function (c) { before[c.id] = 1; }); } catch (e) {}
      var r = orig.call(this, assetId, trackId, start);
      try {
        var s2 = state(), made = null, asset = assetOf(assetId);
        if (!asset || asset.kind === 'audio') return r;
        for (i = 0; i < s2.clips.length; i++) if (!before[s2.clips[i].id] && s2.clips[i].assetId === assetId) made = s2.clips[i];
        if (!made) return r;
        var spot = null;
        /* a meme is laid over what is playing: the first lane that is free there */
        if (/^meme_/.test(assetId)) { spot = place(made.trackId, made.start, made.duration, made.id); if (spot.trackId === made.trackId && spot.start === made.start) spot = null; }
        /* THE FIRST FREE PLACE, WHATEVER IT IS. Three pictures added one after
           another all went on the same five seconds, where only the last one
           could be seen; and a video did not count a picture as in the way. */
        else {
          var at = made.start, on = s2.clips.filter(function (x) { return x.id !== made.id && x.trackId === made.trackId; }).sort(function (x, y) { return x.start - y.start; });
          for (i = 0; i < on.length; i++) if (on[i].start < at + made.duration - AFTER && at < on[i].start + on[i].duration - AFTER) at = on[i].start + on[i].duration;
          if (at !== made.start) spot = { trackId: made.trackId, start: +at.toFixed(5) };
        }
        if (spot) store().setState({ clips: s2.clips.map(function (x) { return x.id === made.id ? Object.assign({}, x, spot) : x; }) });
        else {
          /* ...and not a hair after one either. The playhead "at the end"
             of the last clip is usually a frame or two past it, and a clip
             added there left that sliver of black before it. */
          var prevEnd = -1;
          for (i = 0; i < s2.clips.length; i++) {
            var y = s2.clips[i];
            if (y.id === made.id || y.trackId !== made.trackId) continue;
            var ye = y.start + y.duration;
            if (ye <= made.start + 1e-6 && ye > prevEnd) prevEnd = ye;
          }
          if (prevEnd >= 0 && made.start - prevEnd > 1e-6 && made.start - prevEnd <= .2)
            store().setState({ clips: s2.clips.map(function (x) { return x.id === made.id ? Object.assign({}, x, { start: +prevEnd.toFixed(5) }) : x; }) });
        }
      } catch (e) {}
      return r;
    }; });

    ['deleteClip', 'rippleDelete'].forEach(function (name) {
      wrap(name, function (orig) { return function (id) {
        var c = clipOf(id);
        if (!c) return;                    /* 13. nothing to delete is not an undo step */
        if (refuseIfLocked(c)) return;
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
    /* A MOVE FOLLOWS THE CLIP. "Drop in" and "Pop in" write the clip's height
       and size as points along its length, and those points won over the
       sliders from then on: Scale did nothing after Pop in, and Drop in landed
       where the clip used to be whatever height was set afterwards. Now a
       change to one of these carries its move with it: position and rotation
       shift it, size and opacity scale it. */
    var trInner = next.updateClipTransform;
    if (trInner) {
      var KF_ADD = { positionX: 1, positionY: 1, rotation: 1 }, KF_MUL = { scale: 1, opacity: 1 };
      var tr = function (id, patch) {
        var before = clipOf(id), kf = before && before.keyframes, was = (before && before.transform) || {}, moved = null;
        if (kf && typeof kf === 'object' && !Array.isArray(kf) && patch && typeof patch === 'object') {
          Object.keys(patch).forEach(function (p) {
            var rows = kf[p];
            if (!Array.isArray(rows) || !rows.length || !(KF_ADD[p] || KF_MUL[p])) return;
            var old = was[p] == null ? (KF_MUL[p] ? 1 : 0) : +was[p], now = +patch[p];
            if (!isFinite(now) || !isFinite(old) || now === old) return;
            /* DOWN TO NOTHING AND BACK. At 0 every point is 0 and the shape would
               be gone, so each one keeps what it was worth at 1 (v0) until the
               slider comes up again. It is saved with the project. */
            if (Math.abs(old) < 1e-6 && Math.abs(now) < 1e-6 && KF_MUL[p]) return;
            var none = KF_MUL[p] && Math.abs(old) < 1e-6, kept = none && rows.some(function (f) { return f && f.v0 != null; });
            if (none && !kept && rows.some(function (f) { return f && f.value; })) return;
            moved = moved || {};
            moved[p] = rows.map(function (f) {
              if (!f || typeof f.value !== 'number') return f;
              var n = Object.assign({}, f);
              if (KF_ADD[p]) n.value = +(f.value + (now - old)).toFixed(5);
              else if (Math.abs(now) < 1e-6) { n.value = 0; n.v0 = f.value / old; }
              else if (!none) n.value = +(f.value * now / old).toPrecision(9);
              else { n.value = kept ? (f.v0 != null && !f.value ? +(f.v0 * now).toPrecision(9) : f.value) : now; delete n.v0; }
              return n;
            });
          });
        }
        var r = trInner.apply(this, arguments);
        if (moved) {
          try {
            store().setState({ clips: state().clips.map(function (x) {
              return x.id === id ? Object.assign({}, x, { keyframes: Object.assign({}, x.keyframes, moved) }) : x;
            }) });
          } catch (e) {}
        }
        return r;
      };
      tr.__ncCore = true; next.updateClipTransform = tr;
    }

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
        /* FREEZE HOLDS THE FRAME ON SCREEN. The button only ever said "freeze",
           with no frame, so the clip jumped to the first frame of the whole
           file however far in the playhead was. */
        if (patch && patch.freezeFrame && patch.freezeAt == null && before && !(before.speed && before.speed.freezeFrame)) {
          var ph = +state().playhead || 0, inside = ph >= before.start && ph < before.start + before.duration;
          patch = Object.assign({}, patch, { freezeAt: +((+before.sourceStart || 0) + (inside ? (ph - before.start) * r0 : 0)).toFixed(3) });
        }
        var r = speedInner.call(this, id, patch);
        try {
          var c = clipOf(id), a = c && c.assetId ? assetOf(c.assetId) : null;
          var media = c && a && (c.kind === 'video' || c.kind === 'audio') && (a.kind === 'video' || a.kind === 'audio');
          /* held on one frame it can be any length; let go again, only as long as its film */
          var frozen = !!(c && c.speed && c.speed.freezeFrame);
          if (media && !frozen) {
            var r1 = rateOf(c), dur = c.duration, k = 1;
            if (Math.abs(r1 - r0) > 1e-9) { k = r0 / r1; dur = Math.max(.1, c.duration * k); }
            if (a.duration > 0 && isFinite(a.duration)) {
              var most = (a.duration - (+c.sourceStart || 0)) / r1;
              if (most > .1 && dur > most + 1e-6) dur = most;
            }
            var by = dur - c.duration;
            if (Math.abs(by) > 1e-6) {
              var s2 = state(), end = c.start + c.duration, kk = dur / c.duration, early = 0;
              s2.clips.forEach(function (x) { if (x.id !== id && x.trackId === c.trackId && x.start >= end - AFTER) early = Math.max(early, end - x.start); });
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
                if (x.trackId === c.trackId && x.start >= end - AFTER) return Object.assign({}, x, { start: +Math.max(0, x.start + by + early).toFixed(5) });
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
      /* 27. a frame has a size and a rate, and both are numbers */
      if (isObj(patch) && ('width' in patch || 'height' in patch || 'fps' in patch)) {
        patch = Object.assign({}, patch);
        ['width', 'height'].forEach(function (k) {
          if (!(k in patch)) return;
          var n = Math.round(+patch[k]);
          if (!isFinite(n) || n < 1) delete patch[k]; else patch[k] = Math.min(7680, Math.max(16, n));
        });
        if ('fps' in patch) { var f = +patch.fps; if (!isFinite(f) || f <= 0) delete patch.fps; else patch.fps = Math.min(120, Math.max(1, f)); }
        if (!Object.keys(patch).length) return;
        arguments[0] = patch;
      }
      try { var ks = patch && typeof patch === 'object' ? Object.keys(patch) : []; if (!(ks.length === 1 && ks[0] === 'name')) step('settings', 'project', patch, state().settings || {}); } catch (e) {}
      return orig.apply(this, arguments);
    }; });
    /* Only the one that makes no step of its own. removeKeyframe already
       pushes history in the bundle — wrapped here as well, taking a keyframe
       off cost two Undos, the first of which did nothing — and removeMarker
       has its own rule above (13). */
    ['updateKeyframe'].forEach(function (name) {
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

  window.NC_CORE = { ease: ease, place: place, say: say, stats: stats, locked: locked, draw: drawStats, mend: mend, mended: function () { return mended; }, installed: function () { var st = state(); return !!(st && st.pushHistory && st.pushHistory.__ncCore); } };
})();
