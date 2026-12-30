/* NOVACLIP — EXPORTING WITHOUT A STOPWATCH
 * ===========================================================================
 * Reported with the file attached: "the export come out very laggy this is a
 * export". It was. Measured on that file with ffprobe: 147 frames across
 * 19.62 seconds — 7.5 frames per second where 30 were asked for — with gaps
 * between frames from 23ms to 580ms.
 *
 * WHY, AND WHY NO SETTING COULD FIX IT
 * ---------------------------------------------------------------------------
 * The export recorded the canvas in REAL TIME. MediaRecorder takes a
 * MediaStream from canvas.captureStream(30) and stamps every frame with the
 * wall clock, so the recording is a video of the renderer working. A frame
 * the renderer does not finish in its 33ms is not a late frame, it is an
 * absent one, and the file ends up with however many frames the machine
 * managed. Bitrate, codec and profile all change how those frames look;
 * none of them changes how many there are.
 *
 * And it is not a slow-machine problem, which is worth saying because that
 * was my first guess and it was wrong. Measured on a fast machine with no
 * effects at all and nothing else running, the same export managed 18.6fps
 * of the 30 it asked for.
 *
 * WHAT THIS DOES INSTEAD
 * ---------------------------------------------------------------------------
 * It takes the stopwatch away. Each frame is drawn at its own pace, handed to
 * a WebCodecs VideoEncoder with the timestamp it is SUPPOSED to have —
 * frame n is at n/fps seconds, exactly — and muxed into an MP4. The file is a
 * true 30fps whether the machine took ten seconds or ten minutes to draw it.
 * On a fast machine it finishes sooner than real time, because nothing is
 * waiting for a clock any more.
 *
 * HOW IT TAKES OVER WITHOUT REWRITING THE EDITOR
 * ---------------------------------------------------------------------------
 * The bundle asks export-fix.js for its recorder, through __ncPickRecorder.
 * So this file wraps that and hands back something that looks like a
 * MediaRecorder — start, stop, pause, resume, state, ondataavailable, onstop
 * — and is actually an encoder writing a file. The bundle's own export loop
 * carries on exactly as it was: it seeks the sources, draws the frame, and
 * never knows the difference.
 *
 * The clock the bundle reads is performance.now(), and that is the one thing
 * this has to lie about. It is patched to a VIRTUAL clock that does not move
 * with the world: it advances by exactly one frame-time each time a frame is
 * actually captured. So the loop's `F = (now - start)/1000` is always the
 * timeline position of the frame being drawn, never a measure of how long the
 * drawing took.
 *
 * A FRAME IS NOT TAKEN UNTIL ITS SOURCES ARE READY, which is the same
 * problem export-fix.js solved for the real-time path by freezing the clock.
 * Here there is no clock to freeze: if a source is still seeking, the frame
 * is simply not captured and the virtual clock does not advance, so the loop
 * redraws the same position next time round. That is why this file asks
 * export-fix.js for its stall test rather than writing a second one, and
 * why it tells that file to leave the clock alone while this is running —
 * two patched clocks would be a clock nobody owns.
 *
 * THE AUDIO IS RENDERED SEPARATELY, AND IT HAS TO BE
 * ---------------------------------------------------------------------------
 * The audio in the bundle's stream is real-time audio: it plays while the
 * export runs. Video that no longer runs in real time cannot share a track
 * with it — a render that takes twice as long would come out with audio
 * twice as long as the picture.
 *
 * So the audio is rebuilt from the project rather than recorded from it.
 * Every clip with sound is decoded and scheduled into an OfflineAudioContext
 * at its own start, with its trim, speed, volume and fades, skipping muted
 * and hidden tracks, and skipping any clip the person muted on its own
 * (Shift+M in the editor) — and that mix is encoded to AAC and muxed beside
 * the video. An OfflineAudioContext renders as fast as it can and is sample
 * exact, so the result does not drift against a picture that took any amount
 * of time to draw.
 *
 * IF ANY OF THAT IS MISSING, NOTHING HAPPENS. No WebCodecs, no muxer, no
 * H.264 encoder, a format that is not MP4 — any of those and this hands the
 * export straight back to export-fix.js and the old path runs. The worst
 * case is the export people have today, not a broken one.
 */
(function () {
  'use strict';
  if (window.NC_EXPORT_OFFLINE) return;

  var FPS_FALLBACK = 30;
  var WARMUP_MS = 700;          /* how long to watch the renderer before choosing */
  /* The warm-up ends once every source is ready, or after this long whatever
     they are doing — a source that is still not ready by then is the capture
     loop's problem, which has its own, longer, patience. */
  var WARM_MAX_MS = 5000;
  var FPS_STEPS = [30, 25, 24, 20, 15, 12, 10, 8, 6, 5];
  /* "Below this, choppiness is worse than waiting" was the rule, and it holds
     right up until the waiting stops being minutes and starts being an hour.
     Measured on a heavy project (two 1080x1080 clips of one source, scaled to
     a split screen, effect on both): the machine sustained 0.4 captured
     frames a second, the floor held the file at 12fps, and FOUR SECONDS of
     video took 254 — sixty-four times the clip. Nobody chooses that over a
     lower frame rate; they close the tab.
     The steps below 12 exist for exactly that case. They are never reached by
     a machine that can sustain 12, because chooseFps takes the highest step
     the measurement allows and only falls past them when none fits. */
  var FPS_FLOOR = 5;
  /* HOW LONG A SEEK IS ALLOWED TO TAKE.
     600ms was chosen when the only thing being waited for was a 1/30s step
     within a clip that was already decoding, which is quick. It is the wrong
     number for the case that actually freezes: a cut that jumps deep into a
     long source file, where the element has to find a keyframe hundreds of
     megabytes in. Reported as "it freezes in someplaces" — measured on that
     export, twelve stalls totalling 9.3 of 19.7 seconds, the longest 1.47s,
     all of them in the second half where the cuts are.

     A frame that waits is a frame that is RIGHT. A frame that gives up is a
     duplicate of the one before it, which is the freeze. So the cap is the
     length of a slow seek rather than the length of a fast one, and the cost
     of being generous is export time, which the frame-rate measurement
     already trades against deliberately. */
  var SEEK_HOLD_MS = 4000;      /* longest one frame waits on a seek before taking the picture it has */
  var WAIT_CAP_MS = 15000;       /* longest one frame may wait on its sources */
  /* A pending seek is presumed dead only after a long time. This is a
     RECOVERY, not a policy: at 6s with the retry disarmed it fired often
     enough to cost the six-cut export half its distinct frames (208 of 360
     against 352), and at 6s with the retry armed it bought another 2.5s
     wait every six seconds and the export stopped finishing at all. Rare
     and fully armed is the combination that keeps both. */
  var FLUSH_MS = 20000;         /* how long the encoder gets to hand over its last frames */
  var STALL_FAIL_MS = 40000;    /* this long with no frame made, and the attempt is over */
  var STUCK_MS = 15000;         /* after this a pending seek is presumed dead */
  /* THE REAL CLOCK, KEPT AT LOAD. An export replaces performance.now with a
     clock that advances one frame-time per CAPTURED frame — so asking
     performance.now() while waiting for a seek would ask a clock that is
     stopped until the wait ends, and a timeout measured on it never fires.
     Taken here, before anything has had a chance to replace it, and used by
     everything that needs to know how long something has really taken. */
  var REAL_NOW = performance.now.bind(performance);
  /* THE CLOCK WAITS ARE MEASURED ON. Every limit in this file on "how long may
     a frame wait for its video" used the wall clock, and on a slow phone one
     drawing of a frame takes most of a second — during which nothing the
     decoder has finished can even be handed over, because it arrives on this
     same thread. So the drawing time was charged to the decoder: it was
     written off as dead, and the pictures round every cut came out wrong.
     This clock moves with the capture loop and counts at most a tenth of a
     second for one turn of it, however long that turn really took. */
  var waitMs = 1, waitLast = 0;
  function tickWait() {
    var n = REAL_NOW();
    if (waitLast) waitMs += Math.min(100, Math.max(0, n - waitLast));
    waitLast = n;
  }
  function WAIT_NOW() { return waitMs; }
  /* fn after ms on that clock — or, should the loop have stopped, in the end anyway. */
  function later(ms, fn) {
    var a = waitMs, b = REAL_NOW(), id = setInterval(function () {
      if (waitMs - a >= ms || REAL_NOW() - b >= ms * 12) { clearInterval(id); fn(); }
    }, 40);
    return id;
  }
  var drawN = 0;                /* real draws of the export's canvas begun so far */
  var KEY_EVERY_S = 2;          /* a keyframe at least this often */
  var AUDIO_RATE = 48000;
  var AUDIO_BPS = 128000;

  /* ---- which canvas is behind which stream ------------------------------
     __ncPickRecorder is handed a MediaStream; the frames have to come from
     the canvas that made it. The only place that pairing exists is the
     captureStream call itself. */
  var canvasFor = new WeakMap();
  var realCapture = HTMLCanvasElement.prototype.captureStream;
  if (realCapture) {
    HTMLCanvasElement.prototype.captureStream = function () {
      var s = realCapture.apply(this, arguments);
      try { canvasFor.set(s, this); } catch (e) {}
      return s;
    };
  }

  function haveBits() {
    return typeof VideoEncoder === 'function' &&
           typeof VideoFrame === 'function' &&
           typeof EncodedVideoChunk === 'function' &&
           window.Mp4Muxer && window.Mp4Muxer.Muxer && window.Mp4Muxer.ArrayBufferTarget;
  }

  function store() { return window.__ncStore; }
  function state() { try { return store().getState(); } catch (e) { return null; } }

  /* ==========================================================================
     THE AUDIO MIX, BUILT FROM THE PROJECT
     ========================================================================== */

  var decoded = {};            /* asset id -> AudioBuffer, for this export */
  var unread = {};             /* asset id -> name: it has sound, and it could not be read */

  function assetById(id) {
    var st = state();
    if (!st || !st.assets) return null;
    for (var i = 0; i < st.assets.length; i++) if (st.assets[i].id === id) return st.assets[i];
    return null;
  }
  function trackById(id) {
    var st = state();
    if (!st || !st.tracks) return null;
    for (var i = 0; i < st.tracks.length; i++) if (st.tracks[i].id === id) return st.tracks[i];
    return null;
  }

  function decodeAsset(ctx, asset) {
    if (decoded[asset.id]) return Promise.resolve(decoded[asset.id]);
    return fetch(asset.url).then(function (r) { return r.arrayBuffer(); })
      /* late-sound.js: decodeAudioData, with the silence it drops from the front
         of a sound track that starts late put back. */
      /* A FILE WITHOUT SOUND IS SILENT. A FILE WHOSE SOUND COULD NOT BE READ
         IS NOT: that used to end as a silent video with nobody told. The file
         itself says whether it has a sound track (late-sound.js). */
      .then(function (buf) {
        var has = window.ncHasSound ? window.ncHasSound(buf) : null;
        if (has === null) has = asset.kind === 'audio';
        return window.ncDecodeSound(ctx, buf).catch(function () { if (has) unread[asset.id] = asset.name || 'a clip'; return null; });
      }, function () { if (asset.kind === 'audio') unread[asset.id] = asset.name || 'a clip'; return null; })
      .then(function (b) { if (b) decoded[asset.id] = b; return b; });
  }

  /* Everything that makes a noise, with where and how loud. */
  function audible() {
    var st = state(), out = [];
    if (!st || !st.clips) return out;
    for (var i = 0; i < st.clips.length; i++) {
      var c = st.clips[i];
      if (c.kind !== 'video' && c.kind !== 'audio') continue;
      var tr = trackById(c.trackId);
      /* A HIDDEN TRACK IS SILENT TOO. The preview does not play a clip on a
         hidden track at all, and the real-time export leaves it out; this
         only checked muted, so hiding a track took its picture out of the
         file and left its sound in. */
      if (tr && (tr.muted || tr.hidden)) continue;
      /* A CLIP THE PERSON MUTED IS LEFT OUT, not mixed at a gain of zero.
         Both come out silent, but only this one lets a project whose clips
         are all muted finish with no audio track at all — which is what
         "mute it, then export" is asking for. Mixing at zero would hand the
         muxer a silent AAC track instead, and a file that claims to have
         sound and has none is worse than one that says it has none.

         The test is the volume rather than a muted flag of its own, because
         the preview inside the bundle reads clip.volume and has never heard
         of a flag this file invented: a separate flag would come out silent
         on export and still loud on screen. */
      if (typeof c.volume === 'number' && c.volume <= 0) continue;
      /* A FROZEN CLIP IS SILENT. The preview stops it on its frame, sound and
         all; the file held the picture still over the clip's own sound. */
      if (c.speed && c.speed.freezeFrame) continue;
      var a = assetById(c.assetId);
      if (!a || !a.url) continue;
      if (a.kind !== 'video' && a.kind !== 'audio') continue;
      out.push({ clip: c, asset: a });
    }
    return out;
  }

  /* DOES THE PROJECT ACTUALLY HAVE SOUND, as opposed to having clips that
     could have had some? audible() answers the second question: it returns
     every video or audio clip on an unmuted track, and a video with no audio
     track at all counts. That is the right list to MIX, and the wrong one to
     make a decision with.

     It mattered because of what the decision is. A project with sound on a
     browser with no AAC encoder has to go back to the real-time path, since
     a laggy export with audio beats a smooth silent one. With audible() as
     the test, a timeline holding nothing but silent video said "I have
     sound", and so a browser without AAC took the slow path for every export
     — including ones where there was no sound to lose. Measured here: a
     four-second silent clip, and the export fell back with "the project has
     sound and this browser has no AAC encoder".

     This decodes the candidates and asks whether any of them produced
     samples. decodeAsset already answers null for a clip with nothing
     decodable and caches what it finds, so for a project that does have
     sound this is the decode renderAudio was going to do anyway, done
     earlier. If the question cannot be asked at all, the answer is yes —
     the costly path is the safe one when the cheap one might lose audio. */
  var realAudio = null;
  function hasRealAudio() {
    if (realAudio) return realAudio;
    var list = audible();
    if (!list.length) { realAudio = Promise.resolve(false); return realAudio; }
    var ctx;
    try { ctx = new OfflineAudioContext(1, 1, AUDIO_RATE); }
    catch (e) { realAudio = Promise.resolve(true); return realAudio; }
    realAudio = Promise.all(list.map(function (x) { return decodeAsset(ctx, x.asset); }))
      .then(function (bufs) {
        for (var i = 0; i < bufs.length; i++) if (bufs[i] && bufs[i].length) return true;
        for (var k in unread) return true;      /* there is sound: prepareAudio says what went wrong with it */
        return false;
      })
      .catch(function () { return true; });
    return realAudio;
  }

  /* The clip's playback rate, whichever shape the field is in. */
  function rateOfClip(c) {
    var sp = c && c.speed;
    if (typeof sp === 'number' && sp > 0) return sp;
    if (sp && typeof sp.rate === 'number' && sp.rate > 0) return sp.rate;
    return 1;
  }

  /* The whole timeline in one go. Only the tests ask for it: the pieces below
     are checked against it. */
  function renderAudio(totalSeconds) {
    return mixRows().then(function (rows) { return rows.length ? mixPiece(rows, 0, totalSeconds) : null; })
      .then(function (p) { return p && p.buf; });
  }

  /* THE STRETCH OF SOUND A CLIP USES, AS SAMPLES: { data, sr, off, take }.
     `off` and `take` are in seconds of that buffer.

     A REVERSED CLIP: playbackRate cannot go negative in Web Audio, so the
     window the clip uses is copied out backwards. Only the window, not the
     whole file. Where the sound ends before the picture does, the missing part
     is silence at the FRONT of the reversed clip; left out, the sound came
     early by that much. Unless the clip already points at a reversed copy:
     editor-moves.js makes one of the picture AND the sound and leaves `ncRev`
     on the clip, and reversing that again would play it forwards. */
  function soundOf(ctx, buf, c) {
    var off = Math.max(0, c.sourceStart || 0), take = Math.max(0, c.duration || 0) * rateOfClip(c);
    if (!(c.speed && c.speed.reverse && !c.ncRev)) return { buf: buf, off: off, take: take };
    var sr = buf.sampleRate, from = Math.floor(off * sr), all = Math.max(1, Math.floor(take * sr));
    var len = Math.max(0, Math.min(all, buf.length - from)), gap = all - len;
    var rb = ctx.createBuffer(buf.numberOfChannels, all, sr);
    for (var ch = 0; ch < buf.numberOfChannels; ch++) {
      var sd = buf.getChannelData(ch), dd = rb.getChannelData(ch);
      for (var n = 0; n < len; n++) dd[gap + n] = sd[from + len - 1 - n];
    }
    return { buf: rb, off: 0, take: take };
  }

  /* FASTER OR SLOWER, AT THE SAME PITCH.
     The preview plays a sped-up clip through a <video>, which keeps the voice a
     voice. The file used playbackRate, which does not: a clip at 2x came out an
     octave higher than the person had heard it. So the sound is stretched here
     the way the browser does it (WSOLA): short overlapping pieces are taken at
     the new speed, each one shifted a few milliseconds to where it continues
     the one before it best.

     `picks` remembers where each piece was taken, so that a clip mixed half a
     minute at a time (below) comes out exactly as one mixed in one go.
     chans: the source's samples. from: where the clip starts in them.
     -> outLen samples per channel, starting outAt samples into the clip. */
  function stretch(chans, sr, from, speed, picks, outAt, outLen) {
    var HOP = Math.round(sr * .02), TOL = Math.round(sr * .01), len = chans[0].length, two = chans[1] || chans[0];
    var mono = function (i) { return i >= 0 && i < len ? chans[0][i] + two[i] : 0; };
    var last = Math.floor((outAt + outLen - 1) / HOP), k, i;
    function score(a, b, step) {              /* how alike the sound at a and at b are */
      var dot = 0, e = 1e-9;
      for (var n = 0; n < HOP; n += step) { var y = mono(a + n); dot += y * mono(b + n); e += y * y; }
      return dot / Math.sqrt(e);
    }
    if (!picks.length) picks.push(Math.round(from));
    for (k = picks.length; k <= last; k++) {
      var want = Math.round(from + k * HOP * speed), next = picks[k - 1] + HOP, best = want, top = -Infinity, d, v;
      for (d = -TOL; d <= TOL; d += 6) { v = score(want + d, next, 6); if (v > top) { top = v; best = want + d; } }
      var mid = best; top = -Infinity;
      for (d = -5; d <= 5; d++) { v = score(mid + d, next, 3); if (v > top) { top = v; best = mid + d; } }
      picks.push(best);
    }
    return chans.map(function (x) {
      var out = new Float32Array(outLen), at = function (j) { return j >= 0 && j < len ? x[j] : 0; };
      for (i = 0; i < outLen; i++) {
        var p = outAt + i, h = Math.floor(p / HOP), n = p - h * HOP, now = at(picks[h] + n);
        if (!h) { out[i] = now; continue; }
        var w = .5 - .5 * Math.cos(Math.PI * (n + .5) / HOP);
        out[i] = now * w + at(picks[h - 1] + HOP + n) * (1 - w);
      }
      return out;
    });
  }

  function encodeAudio(buffer, muxer) {
    if (!buffer || typeof AudioEncoder !== 'function') return Promise.resolve(false);
    return AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2', sampleRate: buffer.sampleRate,
      numberOfChannels: Math.min(2, buffer.numberOfChannels), bitrate: AUDIO_BPS
    }).then(function (sup) {
      if (!sup || !sup.supported) return false;
      return new Promise(function (resolve) {
        var enc, failed = false;
        try {
          enc = new AudioEncoder({
            output: function (chunk, meta) {
              try { muxer.addAudioChunk(chunk, meta); } catch (e) {}
            },
            error: function () { failed = true; }
          });
          enc.configure({ codec: 'mp4a.40.2', sampleRate: buffer.sampleRate,
                          numberOfChannels: Math.min(2, buffer.numberOfChannels),
                          bitrate: AUDIO_BPS });
        } catch (e) { return resolve(false); }

        var chans = Math.min(2, buffer.numberOfChannels);
        var total = buffer.length;
        var CH = 4096;                       /* frames per AudioData */
        var inter = new Float32Array(CH * chans);
        var left = buffer.getChannelData(0);
        var right = chans > 1 ? buffer.getChannelData(1) : left;
        var at = 0;
        try {
          while (at < total && !failed) {
            var n = Math.min(CH, total - at);
            for (var i = 0; i < n; i++) {
              inter[i * chans] = left[at + i];
              if (chans > 1) inter[i * chans + 1] = right[at + i];
            }
            var data = new AudioData({
              format: 'f32', sampleRate: buffer.sampleRate,
              numberOfFrames: n, numberOfChannels: chans,
              timestamp: Math.round(at / buffer.sampleRate * 1e6),
              data: inter.subarray(0, n * chans)
            });
            enc.encode(data); data.close();
            at += n;
          }
        } catch (e) { failed = true; }
        enc.flush().then(function () { resolve(!failed); },
                         function () { resolve(false); });
      });
    }).catch(function () { return false; });
  }

  /* ---- THE SOUND IS ENCODED BEFORE THE PICTURE, NOT AFTER ---------------
     It used to be the last thing done: render every frame, then mix the
     sound, encode it and close the file. Three things were wrong with that
     order, and all three only show at 100%:

       - if the encoder could not do it, the picture was already rendered and
         the whole export was thrown away and started again;
       - if it half did it, nobody was told. encodeAudio answered "false" and
         the file was closed anyway — a video that says it has sound and has
         none, or has the first twenty seconds of it. Made to happen with an
         encoder that stops after forty buffers: no error, a file, part of a
         song;
       - and whether there would be sound at all was decided on a probe (a
         few milliseconds of silence through the AAC encoder) rather than on
         the sound itself.

     So the whole mix is rendered and encoded up front, into memory — a
     minute of it is about a megabyte — and the recorder is only built once
     that has worked. A failure is known at 0%, where falling back costs
     nothing, and the file is told exactly which kind of sound it carries.

     AAC, AND IF NOT AAC THEN OPUS. AAC is what every player expects in an
     MP4. Opus in an MP4 plays in Chrome, Firefox, VLC and on YouTube and
     TikTok, and not in some older players — but it is exactly what this
     browser's own recorder writes into an MP4 when it has no AAC encoder,
     which is the path such a project was being sent down anyway. Same
     sound, without the dropped frames. */
  function timelineSeconds() {
    var st = state(), end = 0;
    if (!st || !st.clips) return 0;
    for (var i = 0; i < st.clips.length; i++) {
      var c = st.clips[i], e = (c.start || 0) + (c.duration || 0);
      if (e > end) end = e;
    }
    return end;
  }
  /* (The encoding itself is packPieces, below: the same order, a piece at a time.) */

  /* ==========================================================================
     THE SOUND, IN PIECES
     ==========================================================================
     The other half of "long exports crash". The whole timeline's sound was
     mixed into one buffer before anything else happened: 23 MB for every
     minute, so 230 MB for a ten minute video and 700 MB for half an hour,
     held while it was encoded, on top of every source's decoded soundtrack,
     which was then kept until the next export began.

     It is mixed half a minute at a time now, each piece encoded and let go
     before the next is made, and the decoded soundtracks are let go as soon
     as the last piece is done.

     EACH PIECE STARTS A LITTLE EARLY. A piece is mixed from two seconds before
     the part that is kept, and those two seconds are thrown away: an echo or
     a compressor from the Mixer is then already running when the kept part
     begins, the way it would be had the mix never stopped.
     ========================================================================== */
  var MIX_PIECE = 30, MIX_LEAD = 2;      /* seconds */
  function mixRows() {
    var list = audible();
    if (!list.length) return Promise.resolve([]);
    var ctx;
    try { ctx = new OfflineAudioContext(2, 1, AUDIO_RATE); } catch (e) { return Promise.reject(e); }
    return Promise.all(list.map(function (it) {
      return decodeAsset(ctx, it.asset).then(function (buf) { return { it: it, buf: buf }; });
    })).then(function (rows) {
      return rows.filter(function (r) { return r.buf && (r.it.clip.duration || 0) > 0; });
    });
  }
  /* The sound from t0 to t1, as { buf, skip }: `skip` frames at the front are
     the lead-in. null when nothing sounds in it. */
  function mixPiece(rows, t0, t1) { try { return mixPieceOf(rows, t0, t1); } catch (e) { return Promise.reject(e); } }
  function mixPieceOf(rows, t0, t1) {
    var s0 = Math.max(0, t0 - MIX_LEAD), any = false;
    var ctx;
    try { ctx = new OfflineAudioContext(2, Math.max(1, Math.round((t1 - s0) * AUDIO_RATE)), AUDIO_RATE); }
    catch (e) { return Promise.reject(e); }
    for (var i = 0; i < rows.length; i++) {
      var buf = rows[i].buf, c = rows[i].it.clip;
      var at = Math.max(0, c.start || 0), dur = Math.max(0, c.duration || 0), end = at + dur;
      if (!dur || end <= s0 || at >= t1) continue;
      var src = ctx.createBufferSource(), speed = rateOfClip(c);
      var g = ctx.createGain();
      var vol = (typeof c.volume === 'number') ? c.volume : 1;
      if (vol < 0) vol = 0;
      /* The same fades as ever, on a clock that starts at s0. A fade that
         began before this piece is picked up at the level it had reached. */
      var fi = Math.min(c.fadeIn || 0, dur / 2), fo = Math.min(c.fadeOut || 0, dur / 2);
      var level = function (t) {
        if (fi > 0 && t < at + fi) return Math.max(0.0001, vol * (t - at) / fi);
        if (fo > 0 && t > end - fo) return Math.max(0.0001, vol * (end - t) / fo);
        return vol;
      };
      var begin = Math.max(at, s0);
      g.gain.setValueAtTime(fi > 0 && begin <= at ? 0.0001 : level(begin), begin - s0);
      if (fi > 0 && at + fi > begin) g.gain.linearRampToValueAtTime(vol, at + fi - s0);
      if (fo > 0) {
        if (end - fo > begin) g.gain.setValueAtTime(vol, end - fo - s0);
        g.gain.linearRampToValueAtTime(0.0001, end - s0);
      }
      src.connect(g);
      /* what the Mixer was set to, on the way out (mixer.js) */
      if (window.NC_MIX && window.NC_MIX.insert) window.NC_MIX.insert(ctx, c.audio, g, ctx.destination);
      else g.connect(ctx.destination);
      /* how far into the clip this piece begins, and how much of it is wanted */
      var into = begin - at, secs = Math.min(end, t1) - begin;
      var snd = rows[i].sound || (rows[i].sound = soundOf(ctx, buf, c)), sr = snd.buf.sampleRate;
      if (speed === 1) {
        src.buffer = snd.buf;
        src.start(begin - s0, snd.off + into, Math.max(0, snd.take - into));
      } else {
        var chans = []; for (var ch = 0; ch < Math.min(2, snd.buf.numberOfChannels); ch++) chans.push(snd.buf.getChannelData(ch));
        var n0 = Math.round(into * sr), n = Math.max(1, Math.round(secs * sr));
        var got = stretch(chans, sr, snd.off * sr, speed, rows[i].picks || (rows[i].picks = []), n0, n), sb = ctx.createBuffer(got.length, n, sr);
        got.forEach(function (x, q) { sb.getChannelData(q).set(x); });
        src.buffer = sb;
        src.start(begin - s0);
      }
      any = true;
    }
    if (!any) return Promise.resolve(null);
    return ctx.startRendering().then(function (out) { return { buf: out, skip: Math.round((t0 - s0) * AUDIO_RATE) }; });
  }
  /* Mix and encode, a piece at a time. -> the pack, or null if this codec
     cannot do all of it. */
  function packPieces(rows, secs, kind) {
    if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return Promise.resolve(null);
    var chans = 2, cfg = { codec: kind === 'aac' ? 'mp4a.40.2' : 'opus', sampleRate: AUDIO_RATE, numberOfChannels: chans, bitrate: AUDIO_BPS };
    return AudioEncoder.isConfigSupported(cfg).then(function (sup) {
      if (!sup || !sup.supported) return null;
      return new Promise(function (resolve) {
        var enc, failed = '', chunks = [], desc = null, settled = false, guard = 0;
        var done = function (v) { if (settled) return; settled = true; clearTimeout(guard); try { if (enc && enc.state !== 'closed') enc.close(); } catch (e) {} resolve(v); };
        /* A minute with nothing encoded is an encoder that has stopped; a long
           song that is still coming out is not. */
        var alive = function () { clearTimeout(guard); guard = setTimeout(function () { failed = failed || 'the sound encoder did not finish'; done(null); }, 60000); };
        try {
          enc = new AudioEncoder({
            output: function (chunk, meta) {
              try {
                var data = new Uint8Array(chunk.byteLength);
                chunk.copyTo(data);
                if (!desc && meta && meta.decoderConfig) desc = meta.decoderConfig;
                chunks.push({ data: data, type: chunk.type === 'delta' ? 'delta' : 'key', ts: chunk.timestamp, dur: chunk.duration || 0 });
                alive();
              } catch (e) { failed = failed || String((e && e.message) || e); }
            },
            error: function (e) { failed = failed || String((e && e.message) || e); }
          });
          enc.configure(cfg);
        } catch (e) { return done(null); }
        var total = Math.max(1, Math.ceil(secs * AUDIO_RATE)), CH = 4096, sent = 0, t0 = 0;
        alive();
        /* one piece's samples into the encoder, a few buffers at a time */
        function feed(left, right, skip, n) {
          return new Promise(function (res) {
            var at = 0;
            (function go() {
              try {
                var burst = 0;
                while (at < n && !failed && burst < 24 && enc.encodeQueueSize < 24) {
                  var m = Math.min(CH, n - at), inter = new Float32Array(m * chans);
                  if (left) for (var i = 0; i < m; i++) { inter[i * 2] = left[skip + at + i]; inter[i * 2 + 1] = right[skip + at + i]; }
                  var data = new AudioData({ format: 'f32', sampleRate: AUDIO_RATE, numberOfFrames: m, numberOfChannels: chans,
                                             timestamp: Math.round((sent + at) / AUDIO_RATE * 1e6), data: inter });
                  enc.encode(data); data.close();
                  at += m; burst++;
                }
              } catch (e) { failed = failed || String((e && e.message) || e); }
              if (failed || settled) return res();
              if (at < n) return setTimeout(go, 0);
              sent += n; res();
            })();
          });
        }
        (function next() {
          if (settled) return;
          if (failed) return done(null);
          if (sent >= total) {
            return enc.flush().then(function () {
              if (failed || !chunks.length) return done(null);
              /* ALL OF IT, OR NOT THIS CODEC. Part of a song is not a result. */
              var last = chunks[chunks.length - 1], first = chunks[0].ts;
              var covered = (last.ts + last.dur - first) / 1e6;
              if (covered < secs * 0.97 - 0.05) return done(null);
              done({ codec: kind, sampleRate: AUDIO_RATE, channels: chans, chunks: chunks, first: first, description: desc });
            }, function () { done(null); });
          }
          t0 = sent / AUDIO_RATE;
          var n = Math.min(total - sent, Math.round(MIX_PIECE * AUDIO_RATE)), t1 = (sent + n) / AUDIO_RATE;
          mixPiece(rows, t0, t1).then(function (piece) {
            if (!piece) return feed(null, null, 0, n);                 /* nothing sounds here: silence */
            var b = piece.buf, have = Math.max(0, b.length - piece.skip);
            if (b.duration > memStats.soundPiece) memStats.soundPiece = b.duration;
            var L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L;
            if (have >= n) return feed(L, R, piece.skip, n);
            /* a frame short through rounding: what there is, then silence */
            return feed(L, R, piece.skip, have).then(function () { return feed(null, null, 0, n - have); });
          }).then(next, function (e) { failed = failed || String((e && e.message) || e); done(null); });
        })();
      });
    }).catch(function () { return null; });
  }

  /* -> { pack } the sound, ready; { none:true } nothing audible came out of
     the mix; { failed: why } there is sound and no way to write it here. */
  function prepareAudio(opusOnly) {
    /* as much as is exported (editor.html), not the whole timeline */
    var secs = Math.min(timelineSeconds(), window.__ncExportSecs > 0 ? window.__ncExportSecs : Infinity);
    if (!(secs > 0)) return Promise.resolve({ none: true });
    memStats.soundPiece = 0;
    return mixRows().then(function (rows) {
      for (var id in unread) return { failed: 'the sound of ' + unread[id] + ' could not be read', unread: unread[id] };
      if (!rows.length) return { none: true };
      /* A WebM holds Opus and not AAC, so for one of those AAC is not tried. */
      return (opusOnly ? Promise.resolve(null) : packPieces(rows, secs, 'aac')).then(function (p) {
        if (p) return { pack: p };
        return packPieces(rows, secs, 'opus').then(function (q) {
          return q ? { pack: q } : { failed: opusOnly ? 'this browser could not encode the sound as Opus'
                                                      : 'this browser could not encode the sound as AAC or as Opus' };
        });
      });
    }).catch(function (e) { return { failed: 'mixing the sound threw: ' + ((e && e.message) || e) }; })
      /* The decoded soundtracks are not needed once the sound is packed, and
         were kept until the next export began. */
      .then(function (r) { decoded = {}; return r; });
  }

  /* ---- THE SOURCES HAVE TO FOLLOW THE VIRTUAL CLOCK ---------------------
     This is the bug that made a two-effect export hang rather than merely
     take a while, and it is the same shape as the reason the old path
     dropped frames.

     The export's <video> elements PLAY, in real time, because that is how
     the bundle advances them. The virtual clock does not: it moves one
     frame-time per frame actually captured, so on a renderer managing seven
     frames a second it runs at a quarter of real speed. Within a second the
     sources are hundreds of milliseconds ahead of the timeline position
     being drawn, the bundle notices the drift and re-seeks, and a seek stops
     the next frame being captured — which stops the clock advancing, which
     lets the sources run further ahead. Measured: a six-second timeline that
     never finished at all.

     So during an offline export the sources are driven instead of played.
     They are paused, and each time a frame is kept every active one is
     advanced by exactly one frame-time, scaled by its own playbackRate so a
     clip with a speed change still lands where it should. The bundle's own
     drift check then never fires, because there is no drift.

     Active means the bundle has called play() on it and not paused it — an
     element it is not currently showing must not be wound forward, or it
     arrives at its own clip already past the start. */
  var drivenVideos = [];
  var patchedMedia = false;

  /* ==========================================================================
     DECODE THE SOURCE, DO NOT SEEK IT
     ==========================================================================
     Everything above and below this section exists to make one thing bearable:
     asking a <video> element for a different frame thirty times a second. A
     seek on a paused element flushes the decoder and decodes forward from the
     previous keyframe, every time, and then the frame has to be waited for.
     Measured on a 4-second project: 0.4 captured frames a second, 254 seconds
     of export — and the only ways out were to stop waiting (frozen pictures)
     or to lower the frame rate (reported, fairly, as "sloppy", and refused:
     a slow laptop must not get a worse file, only a later one).

     Neither was the problem. The problem is using a player as a frame server.
     A decoder fed the file's samples in order produces frames as fast as the
     machine can decode them, with no seek at all, and says exactly which
     frame it has produced. So for every source this section understands, the
     <video> element is left parked and its pictures come from a VideoDecoder:

       - the MP4/MOV sample table is read straight out of the file (the moov
         box only; sample bytes are sliced from the Blob as they are needed,
         so a large file is never held in memory),
       - each driven element gets a session that decodes forward in step with
         the export and keeps a few frames ahead,
       - the bundle goes on calling drawImage(videoElement) exactly as it
         always has, and that call is handed the decoded frame instead.

     The bundle is not changed and does not know. It still sets currentTime
     when it wants a clip somewhere else — a cut, a freeze frame — and that is
     listened to rather than obeyed: the value is recorded, and the frame for
     it is decoded.

     MP4 and MOV, plain or fragmented, and Matroska/WebM are all read — which
     covers what a phone films, what a browser records, and what gets
     downloaded. Anything else, or a codec this machine cannot decode, is left
     on the seek path below, untouched. That path is correct; it is only
     slow.
     ========================================================================== */
  var DEC_HOLD_MS = 1500;       /* a decoded source this late is skipped for one frame */
  var held = 0;                 /* frames taken with a source's previous picture */
  var DEC_LOOKAHEAD = 4;        /* decoded frames kept ready beyond the one shown */
  var DEC_ATTACH_MS = 5000;     /* longest a frame waits for a session to open */
  var DEC_STALL_MS = 4000;      /* a decoder silent this long is given up on */
  var DEC_PARK_AFTER = 45;      /* frames off screen before a decoder is handed back */
  var lastStep = 1 / 30;        /* the export's frame time, for placing a cut */

  function haveDecoder() {
    return typeof VideoDecoder === 'function' && typeof EncodedVideoChunk === 'function';
  }

  function cc4(dv, o) {
    return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  }
  function u64(dv, o) { return dv.getUint32(o) * 4294967296 + dv.getUint32(o + 4); }
  function hex2(n) { return (n < 16 ? '0' : '') + n.toString(16); }

  /* The children of a box, as { type, s (payload start), e (end) }. */
  function kids(dv, start, end) {
    var out = [], p = start;
    while (p + 8 <= end) {
      var sz = dv.getUint32(p), h = 8;
      if (sz === 1) { if (p + 16 > end) break; sz = u64(dv, p + 8); h = 16; }
      else if (sz === 0) sz = end - p;
      if (sz < h || p + sz > end) break;
      out.push({ type: cc4(dv, p + 4), s: p + h, e: p + sz });
      p += sz;
    }
    return out;
  }
  function kid(dv, box, type) {
    if (!box) return null;
    var k = kids(dv, box.s, box.e);
    for (var i = 0; i < k.length; i++) if (k[i].type === type) return k[i];
    return null;
  }

  /* WHAT KIND OF FILE IS THIS? Asked of the first four bytes, because a file's
     name says nothing a person has not typed. Matroska and WebM open with the
     EBML magic number; everything else is tried as MP4/MOV, and a file that
     is neither comes back null — which sends it to the seek path, not to an
     error. */
  async function readInfo(blob) {
    var head = new DataView(await blob.slice(0, 4).arrayBuffer());
    if (head.byteLength === 4 && head.getUint32(0) === 0x1A45DFA3) return readMatroska(blob);
    return readMp4(blob);
  }

  /* Hop along the top-level boxes reading sixteen bytes at a time, so finding
     a moov at the END of a two-gigabyte file costs a few small reads. A
     fragmented file — what a browser's own recorder writes, and most screen
     recorders — keeps its sample tables in a moof box per fragment instead of
     in the moov, so those are collected on the way past. */
  async function readMp4(blob) {
    var pos = 0, size = blob.size, moov = null, moofs = [];
    while (pos + 8 <= size) {
      var hd = new DataView(await blob.slice(pos, Math.min(size, pos + 16)).arrayBuffer());
      if (hd.byteLength < 8) break;
      var sz = hd.getUint32(0), type = cc4(hd, 4), h = 8;
      if (sz === 1) { if (hd.byteLength < 16) break; sz = u64(hd, 8); h = 16; }
      else if (sz === 0) sz = size - pos;
      if (sz < h) break;
      if (type === 'moov') {
        if (sz > 96 * 1024 * 1024) return null;
        moov = new DataView(await blob.slice(pos + h, pos + sz).arrayBuffer());
      } else if (type === 'moof') {
        if (sz > 8 * 1024 * 1024 || moofs.length > 200000) return null;
        moofs.push({ pos: pos, dv: new DataView(await blob.slice(pos + h, pos + sz).arrayBuffer()) });
      }
      pos += sz;
    }
    return moov ? parseMoov(moov, moofs) : null;
  }

  function hevcCodec(type, b) {
    var space = ['', 'A', 'B', 'C'][b[1] >> 6], tier = (b[1] >> 5) & 1, prof = b[1] & 31, i;
    var compat = ((b[2] << 24) | (b[3] << 16) | (b[4] << 8) | b[5]) >>> 0, rev = 0;
    for (i = 0; i < 32; i++) { rev = (rev << 1) | (compat & 1); compat >>>= 1; }
    var cons = [b[6], b[7], b[8], b[9], b[10], b[11]];
    while (cons.length && cons[cons.length - 1] === 0) cons.pop();
    var s = type + '.' + space + prof + '.' + (rev >>> 0).toString(16) + '.' + (tier ? 'H' : 'L') + b[12];
    for (i = 0; i < cons.length; i++) s += '.' + cons[i].toString(16);
    return s;
  }
  function av1Codec(b) {
    var lvl = b[1] & 31, depth = (b[2] & 0x40) ? ((b[2] & 0x20) ? 12 : 10) : 8;
    return 'av01.' + (b[1] >> 5) + '.' + (lvl < 10 ? '0' : '') + lvl + ((b[2] & 0x80) ? 'H' : 'M') +
           '.' + (depth < 10 ? '0' : '') + depth;
  }
  /* A decoder config from a codec's name and its setup bytes — the same
     bytes whichever container carried them, which is why MP4 and Matroska
     both come through here. */
  function configOf(kind, b) {
    if (kind === 'avc1' || kind === 'avc3') {
      if (!b || b.length < 4) return null;
      return { codec: kind + '.' + hex2(b[1]) + hex2(b[2]) + hex2(b[3]), description: b };
    }
    if (kind === 'hvc1' || kind === 'hev1') {
      if (!b || b.length < 13) return null;
      return { codec: hevcCodec(kind, b), description: b };
    }
    if (kind === 'av01') {
      if (!b || b.length < 4) return { codec: 'av01.0.04M.08' };
      return { codec: av1Codec(b), description: b };
    }
    return null;
  }

  function codecConfig(dv, entry) {
    var type = cc4(dv, entry.s - 4);
    /* A visual sample entry: 8 bytes of entry header, 70 of fixed fields. */
    var inner = kids(dv, entry.s + 78, entry.e), i, b;
    function payload(t) {
      for (i = 0; i < inner.length; i++) if (inner[i].type === t) {
        return new Uint8Array(dv.buffer.slice(dv.byteOffset + inner[i].s, dv.byteOffset + inner[i].e));
      }
      return null;
    }
    if (type === 'avc1' || type === 'avc3') return configOf(type, payload('avcC'));
    if (type === 'hvc1' || type === 'hev1') return configOf(type, payload('hvcC'));
    if (type === 'av01') return configOf(type, payload('av1C'));
    if (type === 'vp09') {
      b = payload('vpcC'); if (!b || b.length < 7) return null;
      var d2 = function (n) { return (n < 10 ? '0' : '') + n; };
      return { codec: 'vp09.' + d2(b[4]) + '.' + d2(b[5]) + '.' + d2(b[6] >> 4) };
    }
    return null;
  }

  /* The samples of one track of a FRAGMENTED file, gathered from its moofs.
     Each fragment says where its samples are relative to itself and falls
     back, field by field, on defaults declared three different places; the
     order they are consulted in here is the order the format defines. */
  function fragSamples(dv, root, trackId, moofs) {
    var mvex = kid(dv, root, 'mvex'), dDur = 0, dSize = 0, dFlags = 0, i;
    var tx = mvex ? kids(dv, mvex.s, mvex.e) : [];
    for (i = 0; i < tx.length; i++) {
      if (tx[i].type === 'trex' && dv.getUint32(tx[i].s + 4) === trackId) {
        dDur = dv.getUint32(tx[i].s + 12); dSize = dv.getUint32(tx[i].s + 16); dFlags = dv.getUint32(tx[i].s + 20);
      }
    }
    var off = [], size = [], cts = [], sync = [], dts = 0;
    for (var mi = 0; mi < moofs.length; mi++) {
      var m = moofs[mi].dv, top = kids(m, 0, m.byteLength);
      for (var ti = 0; ti < top.length; ti++) {
        if (top[ti].type !== 'traf') continue;
        var traf = top[ti], tfhd = kid(m, traf, 'tfhd');
        if (!tfhd || m.getUint32(tfhd.s + 4) !== trackId) continue;
        var fl = m.getUint32(tfhd.s) & 0xffffff, p = tfhd.s + 8;
        var base = moofs[mi].pos, du = dDur, sz = dSize, fg = dFlags;
        if (fl & 0x1) { base = u64(m, p); p += 8; }
        if (fl & 0x2) p += 4;
        if (fl & 0x8) { du = m.getUint32(p); p += 4; }
        if (fl & 0x10) { sz = m.getUint32(p); p += 4; }
        if (fl & 0x20) { fg = m.getUint32(p); p += 4; }
        var tfdt = kid(m, traf, 'tfdt');
        if (tfdt) dts = m.getUint8(tfdt.s) === 1 ? u64(m, tfdt.s + 4) : m.getUint32(tfdt.s + 4);
        var ks = kids(m, traf.s, traf.e), run = base;
        for (var ki = 0; ki < ks.length; ki++) {
          if (ks[ki].type !== 'trun') continue;
          var t = ks[ki], tf = m.getUint32(t.s) & 0xffffff, ver = m.getUint8(t.s);
          var n = m.getUint32(t.s + 4), q = t.s + 8, first = null;
          if (tf & 0x1) { run = base + m.getInt32(q); q += 4; }
          if (tf & 0x4) { first = m.getUint32(q); q += 4; }
          for (i = 0; i < n; i++) {
            var d = du, s = sz, f = (i === 0 && first !== null) ? first : fg, c = 0;
            if (tf & 0x100) { d = m.getUint32(q); q += 4; }
            if (tf & 0x200) { s = m.getUint32(q); q += 4; }
            if (tf & 0x400) { f = m.getUint32(q); q += 4; }
            if (tf & 0x800) { c = ver ? m.getInt32(q) : m.getUint32(q); q += 4; }
            off.push(run); size.push(s); cts.push(dts + c); sync.push((f & 0x10000) ? 0 : 1);
            run += s; dts += d;
          }
        }
      }
    }
    return { off: off, size: size, cts: cts, sync: sync };
  }

  /* The first video track of a moov, flattened into what a decoder needs:
     where each sample is, when it is shown, and whether it can be started
     from. Returns null for anything not understood — that is a decision to
     use the seek path, not an error. */
  function parseMoov(dv, moofs) {
    var root = { s: 0, e: dv.byteLength }, i, j;
    var fragmented = !!kid(dv, root, 'mvex');
    var mvhd = kid(dv, root, 'mvhd'); if (!mvhd) return null;
    var movieTs = dv.getUint8(mvhd.s) === 1 ? dv.getUint32(mvhd.s + 20) : dv.getUint32(mvhd.s + 12);
    var traks = kids(dv, 0, dv.byteLength);
    for (var ti = 0; ti < traks.length; ti++) {
      if (traks[ti].type !== 'trak') continue;
      var trak = traks[ti], mdia = kid(dv, trak, 'mdia');
      var hdlr = kid(dv, mdia, 'hdlr');
      if (!hdlr || cc4(dv, hdlr.s + 8) !== 'vide') continue;
      var mdhd = kid(dv, mdia, 'mdhd'), tkhd = kid(dv, trak, 'tkhd');
      var stbl = kid(dv, kid(dv, mdia, 'minf'), 'stbl');
      if (!mdhd || !tkhd || !stbl) return null;
      var ts = dv.getUint8(mdhd.s) === 1 ? dv.getUint32(mdhd.s + 20) : dv.getUint32(mdhd.s + 12);
      if (!ts) return null;
      var v1 = dv.getUint8(tkhd.s) === 1;
      var trackId = dv.getUint32(tkhd.s + 4 + (v1 ? 16 : 8));

      /* How the picture is turned. A phone films sideways and says so here;
         the <video> element obeys it and a decoder does not, so it is read
         and applied when the frame is copied. This is only the first guess:
         the result is checked against what the element actually shows, and
         corrected if the two disagree (see calibrate). */
      var m = tkhd.s + 4 + (v1 ? 32 : 20) + 16;
      var ma = dv.getInt32(m), mb = dv.getInt32(m + 4), mc = dv.getInt32(m + 12), md = dv.getInt32(m + 16);
      var flip = (ma * md - mb * mc) < 0;
      var rot = Math.round(Math.atan2(mb, flip ? -ma : ma) * 180 / Math.PI);
      rot = ((rot % 360) + 360) % 360;
      if (rot % 90 !== 0) rot = 0;

      var stsd = kid(dv, stbl, 'stsd');
      if (!stsd || dv.getUint32(stsd.s + 4) !== 1) return null;   /* one format only */
      var entry = { s: stsd.s + 16, e: stsd.s + 8 + dv.getUint32(stsd.s + 8) };
      var cfg = codecConfig(dv, entry); if (!cfg) return null;

      var n, size, off, cts, sync;
      if (fragmented) {
        var fs = fragSamples(dv, root, trackId, moofs || []);
        n = fs.off.length;
        if (!n || n > 2000000) return null;
        size = Uint32Array.from(fs.size); off = Float64Array.from(fs.off);
        cts = Float64Array.from(fs.cts); sync = Uint8Array.from(fs.sync);
      } else {
        var stts = kid(dv, stbl, 'stts'), stsc = kid(dv, stbl, 'stsc');
        var stsz = kid(dv, stbl, 'stsz'), stco = kid(dv, stbl, 'stco'), co64 = kid(dv, stbl, 'co64');
        var ctts = kid(dv, stbl, 'ctts'), stss = kid(dv, stbl, 'stss');
        if (!stts || !stsc || !stsz || !(stco || co64)) return null;
        var uniform = dv.getUint32(stsz.s + 4);
        n = dv.getUint32(stsz.s + 8);
        if (!n || n > 2000000) return null;
        size = new Uint32Array(n); off = new Float64Array(n);
        for (i = 0; i < n; i++) size[i] = uniform || dv.getUint32(stsz.s + 12 + i * 4);

        var nChunks = dv.getUint32((stco || co64).s + 4), runs = dv.getUint32(stsc.s + 4);
        var si = 0;
        for (var r = 0; r < runs && si < n; r++) {
          var first = dv.getUint32(stsc.s + 8 + r * 12), per = dv.getUint32(stsc.s + 12 + r * 12);
          var last = r + 1 < runs ? dv.getUint32(stsc.s + 8 + (r + 1) * 12) - 1 : nChunks;
          for (var c = first; c <= last && si < n; c++) {
            var o = stco ? dv.getUint32(stco.s + 8 + (c - 1) * 4) : u64(dv, co64.s + 8 + (c - 1) * 8);
            for (j = 0; j < per && si < n; j++) { off[si] = o; o += size[si]; si++; }
          }
        }
        if (si !== n) return null;

        cts = new Float64Array(n); var d = 0; si = 0;
        var nt = dv.getUint32(stts.s + 4);
        for (i = 0; i < nt && si < n; i++) {
          var cnt = dv.getUint32(stts.s + 8 + i * 8), delta = dv.getUint32(stts.s + 12 + i * 8);
          for (j = 0; j < cnt && si < n; j++) { cts[si++] = d; d += delta; }
        }
        if (si !== n) return null;
        if (ctts) {
          var signed = dv.getUint8(ctts.s) === 1, nc = dv.getUint32(ctts.s + 4); si = 0;
          for (i = 0; i < nc && si < n; i++) {
            var cc = dv.getUint32(ctts.s + 8 + i * 8);
            var co = signed ? dv.getInt32(ctts.s + 12 + i * 8) : dv.getUint32(ctts.s + 12 + i * 8);
            for (j = 0; j < cc && si < n; j++) cts[si++] += co;
          }
        }
        sync = new Uint8Array(n);
        if (stss) {
          var ns = dv.getUint32(stss.s + 4);
          for (i = 0; i < ns; i++) { var sn = dv.getUint32(stss.s + 8 + i * 4); if (sn >= 1 && sn <= n) sync[sn - 1] = 1; }
        } else sync.fill(1);
      }
      if (!sync[0]) return null;

      /* The edit list says where the track's own clock meets the movie's.
         One plain edit, possibly after an empty one, is what every encoder
         writes; anything more inventive is left to the player. */
      var shift = 0, delay = 0, edts = kid(dv, trak, 'edts'), elst = kid(dv, edts, 'elst');
      if (elst) {
        var ev = dv.getUint8(elst.s), ne = dv.getUint32(elst.s + 4), p = elst.s + 8, plain = 0;
        for (i = 0; i < ne; i++) {
          var segDur = ev === 1 ? u64(dv, p) : dv.getUint32(p);
          var mt = ev === 1 ? (dv.getInt32(p + 8) * 4294967296 + dv.getUint32(p + 12)) : dv.getInt32(p + 4);
          p += ev === 1 ? 20 : 12;
          if (mt === -1) { if (plain) return null; delay += movieTs ? segDur / movieTs : 0; }
          else { if (plain) return null; plain = 1; shift = mt; }
        }
      }
      var pres = new Float64Array(n);
      for (i = 0; i < n; i++) pres[i] = (cts[i] - shift) / ts + delay;

      return { n: n, off: off, size: size, pres: pres, sync: sync, rot: rot, flip: flip, cfg: cfg };
    }
    return null;
  }

  /* ---- Matroska and WebM ---------------------------------------------------
     What a browser records, what "Record yourself" here produces, and what
     half of all downloaded video is. An EBML file is elements inside
     elements, each an id and a length; the frames are Blocks inside Clusters,
     and there is no table of them — so the file is walked once, reading only
     each block's few header bytes and stepping over its picture. A recording
     made live has clusters of UNKNOWN length (the recorder did not know how
     long they would be when it began writing them), so the walk does not
     trust lengths for the containers it descends into; it simply carries on
     reading elements, which is what a player does. */
  function Scan(blob) { this.blob = blob; this.size = blob.size; this.dv = null; this.at = 0; }
  Scan.prototype.need = async function (pos, len) {
    if (this.dv && pos >= this.at && pos + len <= this.at + this.dv.byteLength) return true;
    var end = Math.min(this.size, pos + Math.max(len, 16384));
    this.dv = new DataView(await this.blob.slice(pos, end).arrayBuffer());
    this.at = pos;
    return this.dv.byteLength >= Math.min(len, this.size - pos);
  };
  /* An element header at pos: { id, size (-1 if unknown), data (payload start) }. */
  Scan.prototype.head = async function (pos) {
    if (pos + 2 > this.size) return null;
    await this.need(pos, Math.min(12, this.size - pos));
    var dv = this.dv, o = pos - this.at, b = dv.getUint8(o), il = 1;
    while (il <= 4 && !(b & (0x80 >> (il - 1)))) il++;
    if (il > 4 || o + il >= dv.byteLength) return null;
    var id = 0, i;
    for (i = 0; i < il; i++) id = id * 256 + dv.getUint8(o + i);
    var s0 = dv.getUint8(o + il), sl = 1;
    while (sl <= 8 && !(s0 & (0x80 >> (sl - 1)))) sl++;
    if (sl > 8 || o + il + sl > dv.byteLength) return null;
    var size = s0 & (0xFF >> sl), ones = size === (0xFF >> sl);
    for (i = 1; i < sl; i++) { var nb = dv.getUint8(o + il + i); if (nb !== 0xFF) ones = false; size = size * 256 + nb; }
    return { id: id, size: ones ? -1 : size, data: pos + il + sl };
  };
  function ebmlUint(dv, s, n) { var v = 0; for (var i = 0; i < n; i++) v = v * 256 + dv.getUint8(s + i); return v; }
  /* The children of an in-memory EBML element. */
  function ebmlKids(dv, s, e) {
    var out = [], p = s;
    while (p + 2 <= e) {
      var b = dv.getUint8(p), il = 1;
      while (il <= 4 && !(b & (0x80 >> (il - 1)))) il++;
      if (il > 4 || p + il >= e) break;
      var id = 0, i;
      for (i = 0; i < il; i++) id = id * 256 + dv.getUint8(p + i);
      var s0 = dv.getUint8(p + il), sl = 1;
      while (sl <= 8 && !(s0 & (0x80 >> (sl - 1)))) sl++;
      if (sl > 8 || p + il + sl > e) break;
      var size = s0 & (0xFF >> sl);
      for (i = 1; i < sl; i++) size = size * 256 + dv.getUint8(p + il + i);
      var ds = p + il + sl;
      if (ds + size > e) break;
      out.push({ id: id, s: ds, e: ds + size });
      p = ds + size;
    }
    return out;
  }

  async function readMatroska(blob) {
    var sc = new Scan(blob), pos = 0, size = blob.size;
    var scale = 1000000, track = -1, codecId = '', priv = null;
    var clusterTs = 0, inGroup = -1, guard = 0;
    var off = [], sz = [], tm = [], key = [], hid = [];
    while (pos < size) {
      if (++guard > 6000000) return null;
      var h = await sc.head(pos);
      if (!h) break;
      var id = h.id;
      if (id === 0x18538067 || id === 0x1F43B675 || id === 0xA0) {     /* Segment, Cluster, BlockGroup */
        if (id === 0xA0) inGroup = -1;
        pos = h.data; continue;                                         /* descend */
      }
      if (h.size < 0) return null;                  /* cannot step over it */
      if (id === 0x1549A966 || id === 0x1654AE6B) {                     /* Info, Tracks */
        if (h.size > 4 * 1024 * 1024) return null;
        var dv = new DataView(await blob.slice(h.data, h.data + h.size).arrayBuffer());
        var ks = ebmlKids(dv, 0, dv.byteLength), i, j;
        if (id === 0x1549A966) {
          for (i = 0; i < ks.length; i++) if (ks[i].id === 0x2AD7B1) scale = ebmlUint(dv, ks[i].s, ks[i].e - ks[i].s) || scale;
        } else {
          for (i = 0; i < ks.length && track < 0; i++) {
            if (ks[i].id !== 0xAE) continue;
            var te = ebmlKids(dv, ks[i].s, ks[i].e), num = -1, type = 0, cid = '', cp = null;
            for (j = 0; j < te.length; j++) {
              var k = te[j], len = k.e - k.s;
              if (k.id === 0xD7) num = ebmlUint(dv, k.s, len);
              else if (k.id === 0x83) type = ebmlUint(dv, k.s, len);
              else if (k.id === 0x86) { cid = ''; for (var q = k.s; q < k.e; q++) cid += String.fromCharCode(dv.getUint8(q)); }
              else if (k.id === 0x63A2) cp = new Uint8Array(dv.buffer.slice(k.s, k.e));
            }
            if (type === 1 && num >= 0) { track = num; codecId = cid; priv = cp; }
          }
        }
      } else if (id === 0xE7) {                                         /* Cluster timestamp */
        await sc.need(h.data, h.size);
        clusterTs = ebmlUint(sc.dv, h.data - sc.at, h.size);
      } else if (id === 0xA3 || id === 0xA1) {                          /* SimpleBlock, Block */
        if (track < 0) return null;
        await sc.need(h.data, Math.min(12, h.size));
        var o = h.data - sc.at, t0 = sc.dv.getUint8(o), tl = 1;
        while (tl <= 4 && !(t0 & (0x80 >> (tl - 1)))) tl++;
        if (tl > 4) return null;
        var tn = t0 & (0xFF >> tl);
        for (var ti = 1; ti < tl; ti++) tn = tn * 256 + sc.dv.getUint8(o + ti);
        if (tn === track) {
          var rel = sc.dv.getInt16(o + tl), flags = sc.dv.getUint8(o + tl + 2);
          if (flags & 0x06) return null;             /* laced: not for video */
          off.push(h.data + tl + 3); sz.push(h.size - tl - 3); tm.push(clusterTs + rel);
          key.push(id === 0xA3 ? ((flags & 0x80) ? 1 : 0) : 1);
          hid.push((flags & 0x08) ? 1 : 0);
          if (id === 0xA1) inGroup = off.length - 1;
          if (off.length > 2000000) return null;
        }
      } else if (id === 0xFB) {                      /* ReferenceBlock: not a keyframe */
        if (inGroup >= 0) key[inGroup] = 0;
      }
      pos = h.data + h.size;
    }
    var n = off.length;
    if (!n || track < 0 || !key[0]) return null;

    var cfg = null;
    if (codecId === 'V_VP8') cfg = { codec: 'vp8' };
    else if (codecId === 'V_VP9') {
      /* The profile is in the first frame's first byte, and it matters: a
         10-bit file opened as 8-bit decodes to an error. */
      var b0 = new Uint8Array(await blob.slice(off[0], off[0] + 1).arrayBuffer())[0] || 0;
      var prof = ((b0 >> 5) & 1) + 2 * ((b0 >> 4) & 1);
      cfg = { codec: prof >= 2 ? 'vp09.0' + prof + '.10.10' : 'vp09.0' + prof + '.10.08' };
    }
    else if (codecId === 'V_AV1') cfg = configOf('av01', priv);
    else if (codecId === 'V_MPEG4/ISO/AVC') cfg = configOf('avc1', priv);
    else if (codecId === 'V_MPEGH/ISO/HEVC') cfg = configOf('hvc1', priv);
    if (!cfg) return null;

    var pres = new Float64Array(n);
    for (var x = 0; x < n; x++) pres[x] = tm[x] * scale / 1e9;
    return { n: n, off: Float64Array.from(off), size: Uint32Array.from(sz), pres: pres,
             sync: Uint8Array.from(key), hidden: Uint8Array.from(hid), rot: 0, flip: false, cfg: cfg };
  }

  /* One decoder, for one <video> element, for one export. */
  function Dec(v, blob, info) {
    var n = info.n, i;
    this.v = v; this.blob = blob; this.n = n;
    this.off = info.off; this.size = info.size; this.pres = info.pres; this.sync = info.sync;
    this.rot = info.rot || 0; this.flip = !!info.flip; this.cfg = info.cfg;
    /* VP8 keeps "golden" reference frames in the stream that are decoded and
       never shown. They have to be fed to the decoder and must never be
       asked for, so they are left out of the order frames are found in. */
    var hidden = info.hidden || null;
    /* Samples are stored in the order they are decoded, which is not the
       order they are shown once a file has B-frames. Both are needed. */
    var order = [];
    for (i = 0; i < n; i++) if (!hidden || !hidden[i]) order.push(i);
    var pr = this.pres;
    order.sort(function (a, b) { return pr[a] - pr[b] || a - b; });
    this.order = order;
    this.us = new Float64Array(n);            /* a unique stamp per sample */
    this.byUs = new Map();
    for (i = 0; i < n; i++) this.us[i] = -(i + 1);       /* hidden: a stamp nothing looks up */
    for (i = 0; i < order.length; i++) {
      var us = Math.round(pr[order[i]] * 1e6);
      if (i && us <= this.us[order[i - 1]]) us = this.us[order[i - 1]] + 1;
      this.us[order[i]] = us; this.byUs.set(us, order[i]);
    }
    this.buf = new Map();                     /* sample index -> VideoFrame */
    this.cur = -1; this.target = -1; this.cb = null;
    this.fed = 0; this.epoch = 0; this.flushed = false;
    this.busy = false; this.dead = false; this.shown = false; this.pendingSince = 0;
    this.dec = null;
    /* gen counts the pictures put on this canvas; drawnGen is the last one a
       drawImage actually took. See sourcesReady for why both are kept. */
    this.gen = 0; this.drawnGen = -1;
    this.canvas = document.createElement('canvas');
    this.canvas.width = v.videoWidth || 16; this.canvas.height = v.videoHeight || 16;
    this.ctx = this.canvas.getContext('2d');
  }

  /* The sample on screen at time t: the last one shown at or before it. */
  Dec.prototype.at = function (t) {
    var o = this.order, pr = this.pres, lo = 0, hi = o.length - 1, ans = 0;
    t += 1e-4;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (pr[o[mid]] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return o[ans];
  };

  Dec.prototype.dropFrames = function () {
    this.buf.forEach(function (f) { try { f.close(); } catch (e) {} });
    this.buf.clear();
  };

  /* Start (or restart) decoding at sample k, which must be a keyframe. */
  Dec.prototype.open = function (k) {
    var self = this;
    if (this.dec) { try { this.dec.close(); } catch (e) {} }
    this.dropFrames();
    var ep = ++this.epoch;
    this.dec = new VideoDecoder({
      output: function (f) { self.onFrame(f, ep); },
      error: function (e) { if (ep === self.epoch) self.fail(e); }
    });
    this.dec.ondequeue = function () { if (ep === self.epoch) self.pump(); };
    this.dec.configure(this.cfg);
    this.fed = k; this.flushed = false;
  };

  /* Ask for the frame shown at t. cb runs once that frame is the one a
     drawImage of this element will produce — at once, if it already is. */
  Dec.prototype.request = function (t, cb) {
    if (this.dead) return;
    var idx = this.at(t);
    if (idx === this.cur) { this.target = -1; this.cb = null; this.pendingSince = 0; cb(); return; }
    this.target = idx; this.cb = cb;
    if (!this.pendingSince) this.pendingSince = WAIT_NOW();
    if (this.buf.has(idx)) { this.show(idx); this.pump(); return; }
    var k = idx;
    while (k > 0 && !this.sync[k]) k--;
    /* Carry on from where the decoder is whenever that gets there: it only
       starts again to go backwards, or when a keyframe further on than the
       feed point makes starting there cheaper than decoding up to it. */
    var back = this.cur >= 0 && this.pres[idx] < this.pres[this.cur];
    if (!this.dec || back || k > this.fed) this.open(k);
    this.pump();
  };

  Dec.prototype.onFrame = function (f, ep) {
    if (ep !== this.epoch || this.dead) { try { f.close(); } catch (e) {} return; }
    var idx = this.byUs.get(f.timestamp);
    if (idx === undefined) { try { f.close(); } catch (e) {} return; }
    var p = this.pres[idx];
    if (this.target >= 0 ? p < this.pres[this.target]
                         : (this.cur >= 0 && p <= this.pres[this.cur])) {
      try { f.close(); } catch (e) {}                 /* already passed */
      this.pump(); return;
    }
    var old = this.buf.get(idx);
    if (old) { try { old.close(); } catch (e) {} }
    this.buf.set(idx, f);
    if (idx === this.target) this.show(idx);
    this.pump();
  };

  Dec.prototype.show = function (idx) {
    var f = this.buf.get(idx), self = this;
    this.buf.delete(idx);
    try {
      var c = this.ctx, w = this.canvas.width, h = this.canvas.height;
      if (!this.rot && !this.flip) c.drawImage(f, 0, 0, w, h);
      else {
        c.save(); c.translate(w / 2, h / 2); c.rotate(this.rot * Math.PI / 180);
        if (this.flip) c.scale(-1, 1);
        if (this.rot === 90 || this.rot === 270) c.drawImage(f, -h / 2, -w / 2, h, w);
        else c.drawImage(f, -w / 2, -h / 2, w, h);
        c.restore();
      }
    } catch (e) {}
    try { f.close(); } catch (e) {}
    this.cur = idx; this.shown = true; this.target = -1; this.pendingSince = 0; this.strikes = 0;
    this.gen++;
    var p = this.pres[idx];
    this.buf.forEach(function (fr, i) {
      if (self.pres[i] < p) { try { fr.close(); } catch (e) {} self.buf.delete(i); }
    });
    var cb = this.cb; this.cb = null;
    if (cb) cb();
  };

  /* Feed the decoder: as hard as its queue allows while a frame is being
     waited for, and gently — a few frames ahead — once it is not. */
  Dec.prototype.pump = function () {
    if (this.busy || this.dead || !this.dec) return;
    this.busy = true;
    var self = this, ep = this.epoch;
    (async function () {
      try {
        while (!self.dead && ep === self.epoch) {
          if (self.fed >= self.n) {
            /* The last frames only come out when the decoder is told there
               is nothing more to wait for. */
            if (!self.flushed) { self.flushed = true; self.dec.flush().catch(function () {}); }
            break;
          }
          var q = self.dec.decodeQueueSize;
          if (self.target >= 0 ? q >= 6 : (self.buf.size >= DEC_LOOKAHEAD || q >= 2)) break;
          /* Samples that sit side by side in the file are read in one go. */
          var i0 = self.fed, i1 = i0 + 1, bytes = self.size[i0];
          while (i1 < self.n && i1 - i0 < 8 && self.off[i1] === self.off[i1 - 1] + self.size[i1 - 1] &&
                 bytes + self.size[i1] <= 1048576) { bytes += self.size[i1]; i1++; }
          var ab = await self.blob.slice(self.off[i0], self.off[i0] + bytes).arrayBuffer();
          if (self.dead || ep !== self.epoch) break;
          if (ab.byteLength < bytes) throw new Error('short read');
          for (var i = i0, p = 0; i < i1; p += self.size[i], i++) {
            self.dec.decode(new EncodedVideoChunk({
              type: self.sync[i] ? 'key' : 'delta', timestamp: self.us[i],
              data: new Uint8Array(ab, p, self.size[i])
            }));
          }
          self.fed = i1;
        }
      } catch (e) { if (ep === self.epoch) self.fail(e); }
      self.busy = false;
      if (!self.dead && ep !== self.epoch) self.pump();   /* restarted meanwhile */
    })();
  };

  /* Give the decoder back while this clip is off screen. A machine has only
     so many hardware decoders — sometimes a dozen, sometimes four — and an
     edit with thirty cuts has thirty clips; holding one open for each would
     push the later ones onto software decoding, or fail them outright. What
     is on the canvas stays there, and a later request simply opens a decoder
     again at the keyframe it needs. */
  Dec.prototype.park = function () {
    try { if (this.dec) this.dec.close(); } catch (e) {}
    this.dec = null; this.epoch++;
    this.dropFrames();
    this.target = -1; this.cb = null; this.pendingSince = 0;
  };

  Dec.prototype.close = function () {
    this.dead = true; this.cb = null;
    try { if (this.dec) this.dec.close(); } catch (e) {}
    this.dec = null;
    this.dropFrames();
  };

  /* This source goes back to being seeked. The element is put where the
     export has got to, and the seek path picks it up as if it had always
     been there. Nothing is lost but speed. */
  Dec.prototype.fail = function (e) {
    if (this.dead) return;
    var v = this.v, at = v.__ncVT;
    this.close();
    try { console.warn('[NovaClip] export: decoding this source directly failed, seeking it instead.', e); } catch (x) {}
    unshadow(v);
    if (decStats.decoded > 0) decStats.decoded--;
    decStats.seeked++;
    v.__ncDec = null; v.__ncNeedsPlace = false;
    v.__ncWant = at; v.__ncSought = at; v.__ncFrameReady = false;
    v.__ncIssuedAt = 0; v.__ncSeekAt = WAIT_NOW();
    try { if (isFinite(at)) v.currentTime = at; } catch (x) {}
  };

  /* currentTime on a decoded element is a note of where it is meant to be,
     not an instruction to the player. The bundle writes it at a cut or a
     freeze frame; reading it back gives what was written, as it would on a
     real element, so the bundle's own drift check stays satisfied. */
  function shadow(v) {
    v.__ncVT = v.currentTime;
    Object.defineProperty(v, 'currentTime', {
      configurable: true,
      get: function () { return v.__ncVT; },
      set: function (x) {
        x = +x;
        if (!isFinite(x)) return;
        v.__ncVT = x;
        v.__ncNeedsPlace = true;       /* decoded by sourcesReady, this frame */
        v.__ncFrameReady = false;
      }
    });
  }
  function unshadow(v) { try { delete v.currentTime; } catch (e) {} }

  /* Forget everything decoded and start again under a different config. */
  Dec.prototype.reconfigure = function (cfg) {
    this.cfg = cfg;
    try { if (this.dec) this.dec.close(); } catch (e) {}
    this.dec = null; this.epoch++;
    this.dropFrames();
    this.cur = -1; this.target = -1; this.cb = null; this.pendingSince = 0; this.shown = false;
  };

  /* A 24x24 thumbnail's worth of pixels, for comparing two pictures. */
  var probe = null;
  function thumb(img) {
    if (!probe) {
      probe = document.createElement('canvas'); probe.width = 24; probe.height = 24;
      probe.__ctx = probe.getContext('2d', { willReadFrequently: true });
    }
    probe.__ctx.drawImage(img, 0, 0, 24, 24);
    return probe.__ctx.getImageData(0, 0, 24, 24).data;
  }
  function apart(a, b) {
    var s = 0;
    for (var i = 0; i < a.length; i += 4) {
      s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    }
    return s / (a.length / 4 * 3);
  }

  /* THE SAME FRAME IS NOT THE SAME COLOURS UNTIL THIS HAS RUN.
     A decoder and a <video> element do not agree on how to turn a file's YUV
     into RGB when the file does not say — and most files do not say. Measured
     on a 640x360 clip: the element showed pure green as rgb(0,255,2) and the
     decoder, left to itself, as rgb(0,216,2); red picked up 24 of green. Right
     frame, wrong picture, on every frame of every export.
     The browser's rule for the unlabelled case depends on the file, the
     codec and the browser, so it is not guessed at. The element is already
     showing a frame; the decoder is asked for that frame under each
     plausible reading, and the reading whose picture matches the element's is
     the one this export uses. Whatever the browser does, this ends up doing
     the same. One decode for a file the decoder already reads correctly, and
     a couple more for one it does not. */
  var COLOUR_READINGS = [
    { matrix: 'smpte170m', primaries: 'smpte170m', transfer: 'smpte170m', fullRange: false },
    { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: false },
    { matrix: 'smpte170m', primaries: 'smpte170m', transfer: 'smpte170m', fullRange: true },
    { matrix: 'bt709', primaries: 'bt709', transfer: 'bt709', fullRange: true },
    { matrix: 'bt470bg', primaries: 'bt470bg', transfer: 'bt709', fullRange: false }
  ];
  async function calibrate(d, v) {
    try {
      if (v.seeking) {
        await new Promise(function (r) {
          var t = later(600, r);
          v.addEventListener('seeked', function () { clearInterval(t); r(); }, { once: true });
        });
      }
      if (v.readyState < 2 || !v.videoWidth) return;
      /* The element is copied at full size first and the copy is shrunk,
         because shrinking a video and shrinking a canvas are filtered
         differently — compared directly, two identical pictures measured
         twelve levels apart and every correct file tried every reading. */
      var full = document.createElement('canvas');
      full.width = v.videoWidth; full.height = v.videoHeight;
      full.getContext('2d').drawImage(v, 0, 0);
      var info0 = { rot: d.rot, flip: d.flip };
      var at = v.currentTime, ref = new Uint8ClampedArray(thumb(full));
      full.width = full.height = 0;
      var base = d.cfg;
      var shot = function () {
        return new Promise(function (res) {
          var t = later(2500, function () { res(null); });
          d.request(at, function () { clearInterval(t); res(new Uint8ClampedArray(thumb(d.canvas))); });
        });
      };
      var first = await shot();
      if (!first) return;
      /* WHICH WAY UP, MEASURED THE SAME WAY. The track matrix is a good
         first guess at how a file is turned and mirrored, and no more than
         that: whether a browser honours a mirror, and which way it reads a
         quarter turn, is its own business. A wrong turn is not a subtle
         difference, so if the first picture is far from the element's, the
         other seven ways of holding the frame are tried and the closest
         kept — but only if it is clearly closer, since a symmetrical shot
         looks much the same mirrored. */
      var gap0 = apart(ref, first);
      if (gap0 > 14) {
        var keep = { rot: d.rot, flip: d.flip, gap: gap0, px: first };
        for (var oi = 0; oi < 8; oi++) {
          var r2 = (oi % 4) * 90, f2 = oi >= 4;
          if (r2 === keep.rot && f2 === keep.flip && keep.gap === gap0) continue;
          d.rot = r2; d.flip = f2; d.reconfigure(base);
          var px = await shot();
          if (!px) continue;
          var g2 = apart(ref, px);
          if (g2 < keep.gap) keep = { rot: r2, flip: f2, gap: g2, px: px };
        }
        if (keep.gap < gap0 * 0.6) { d.rot = keep.rot; d.flip = keep.flip; first = keep.px; }
        else { d.rot = info0.rot; d.flip = info0.flip; }
        d.reconfigure(base);
        first = await shot();
        if (!first) return;
      }
      var best = apart(ref, first), bestCfg = base;
      if (best <= 2) return;                          /* already agrees */
      for (var i = 0; i < COLOUR_READINGS.length; i++) {
        var cfg = {}; for (var k in base) cfg[k] = base[k];
        cfg.colorSpace = COLOUR_READINGS[i];
        var ok = await VideoDecoder.isConfigSupported(cfg).catch(function () { return null; });
        if (!ok || !ok.supported) continue;
        d.reconfigure(cfg);
        var got = await shot();
        if (!got) continue;
        var gap = apart(ref, got);
        if (gap < best - 0.75) { best = gap; bestCfg = cfg; }
        if (gap <= 2) break;
      }
      if (d.cfg !== bestCfg) d.reconfigure(bestCfg);
      d.colourGap = best;
    } catch (e) {}
  }

  async function openSession(v) {
    if (!haveDecoder()) return null;
    var src = v.currentSrc || v.src;
    if (!src) return null;
    var blob = await (await fetch(src)).blob();
    var info = await readInfo(blob);
    if (!info) return null;
    if (safeMode) {
      var soft = {}; for (var sk in info.cfg) soft[sk] = info.cfg[sk];
      soft.hardwareAcceleration = 'prefer-software';
      var softOk = await VideoDecoder.isConfigSupported(soft).catch(function () { return null; });
      if (softOk && softOk.supported) info.cfg = soft;
    }
    var sup = await VideoDecoder.isConfigSupported(info.cfg);
    if (!sup || !sup.supported) return null;
    var d = new Dec(v, blob, info);
    await calibrate(d, v);
    if (d.dead) return null;
    return d;
  }

  function softCodecFor(w, h, rate, fps) {
    var level = avcFor(w, h).slice(-2);            /* '28', '32' or '33' */
    var tries = ['avc1.6400' + level, 'avc1.4D40' + level, 'avc1.42E0' + level, 'avc1.4200' + level];
    var i = 0;
    return (function next() {
      if (i >= tries.length) return Promise.resolve('');
      var codec = tries[i++];
      return VideoEncoder.isConfigSupported({ codec: codec, width: w, height: h, bitrate: rate, framerate: fps,
                                              hardwareAcceleration: 'prefer-software' })
        .then(function (r) { return r && r.supported ? codec : next(); }, function () { return next(); });
    })();
  }
  function rememberedSafe() {
    try {
      var at = parseInt(localStorage.getItem('nc_export_safe') || '0', 10);
      return at > 0 && Date.now() - at < 14 * 86400000;
    } catch (e) { return false; }
  }
  var decStats = { decoded: 0, seeked: 0 };
  /* SAFE MODE. The second attempt at an export whose first attempt stopped.
     Nothing here can see WHY a real machine's export stopped — the two things
     that differ most from one machine to the next are its hardware video
     encoder and its hardware video decoder, so the second attempt asks for
     the software ones. They are slower and they are the same everywhere. */
  var safeMode = false;

  function attachDecoder(v) {
    v.__ncDecTried = true;
    v.__ncAttaching = true; v.__ncAttachAt = WAIT_NOW();
    openSession(v).then(function (d) {
      v.__ncAttaching = false;
      if (!d) { decStats.seeked++; return; }
      if (!window.__ncOfflineExport) { d.close(); return; }
      shadow(v);
      v.__ncDec = d;
      v.__ncNeedsPlace = true; v.__ncFrameReady = false;
      decStats.decoded++;
    }, function () { v.__ncAttaching = false; decStats.seeked++; });
  }

  /* HOW FAR INSIDE A FRAME TO AIM. A time that falls exactly on the edge between
     two frames can come out as either, so every position is moved a little past
     its edge. It used to be half of the distance to the next capture — and that
     IS an edge as soon as the capture steps over two frames at once: a clip at
     2x, or a 60fps film in a 30fps export, came out as 6, 7, 10, 12, 13, 16
     instead of 5, 7, 9, 11. A quarter of one output frame is inside the frame
     for both; a slowed clip needs less, and never less than the 2ms that keeps
     clear of files whose times are rounded to a thousandth. */
  function inside(step, rate) { return Math.max(0.002, step * 0.25 * Math.min(1, rate)); }
  /* WHERE THE TIMELINE SAYS THIS CLIP IS, for the frame being drawn. editor.html
     writes it down (__ncAt) each time it works it out for a clip on screen.
     An element's own currentTime is not the same thing: it has been nudged half
     a frame on by a seek, or not been moved yet, and starting from it put every
     clip whose decoder opened late one picture ahead. null when the clip is not
     being played, or the page is an older one that does not say. */
  function dueAt(v) {
    return v.__ncPlayed && typeof v.__ncAt === 'number' && isFinite(v.__ncAt) ? v.__ncAt : null;
  }
  /* Is a clip on screen somewhere other than where this file has wound it to?
     True on the first frame of a clip, which nothing has wound yet. */
  function misplaced(v) {
    var at = dueAt(v);
    return at !== null && !(Math.abs(at - v.__ncWant) < lastStep * (v.playbackRate || 1) * 0.25);
  }

  /* Put a decoded element where the bundle has just said it belongs. A clip
     being played is sampled a little way in, like every other frame of it; one
     that is only being held (a freeze frame) is taken exactly where it was
     put. */
  function placeDec(v) {
    var d = v.__ncDec, at = dueAt(v), rate = v.playbackRate || 1;
    if (at === null) at = v.__ncVT; else v.__ncVT = at;
    v.__ncNeedsPlace = false;
    v.__ncWant = at;
    v.__ncFrameReady = false;
    d.request(v.__ncPlayed ? at + inside(lastStep, rate) : at, function () { v.__ncFrameReady = true; });
  }

  function closeDecoders() {
    for (var i = 0; i < known.length; i++) {
      var v = known[i];
      try {
        if (v && v.__ncDec) { v.__ncDec.close(); v.__ncDec = null; unshadow(v); }
      } catch (e) {}
    }
  }

  /* The bundle draws a clip by handing its <video> to drawImage. For a
     decoded clip the element is parked, so the call is given the decoded
     frame in its place — same size, same arguments, same everything else. */
  (function () {
    function patch(proto) {
      if (!proto || !proto.drawImage || proto.drawImage.__ncDec) return;
      var draw = proto.drawImage;
      proto.drawImage = function (img) {
        var d = img && img.__ncDec;
        if (d && d.shown && !d.dead) {
          var a = Array.prototype.slice.call(arguments);
          a[0] = d.canvas;
          d.drawnGen = d.gen; img.__ncNoDraw = false;
          return draw.apply(this, a);
        }
        return draw.apply(this, arguments);
      };
      proto.drawImage.__ncDec = true;
    }
    try { patch(window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype); } catch (e) {}
    try { patch(window.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype); } catch (e) {}
  }());

  /* A REGISTER, BECAUSE THE DOCUMENT DOES NOT KNOW ABOUT THEM.
     This is the whole bug, and it hid for two releases behind code that
     looked like it was working. The bundle's source clips are created with
     createElement and never appended, so document.querySelectorAll('video')
     — which searches the document TREE — returns none of them. Every lookup
     in this file then found nothing, advanceSources() wound nothing on, and
     the sources were never driven at all.

     Measured on a four-second export: five video elements, all detached,
     zero found by the document, and fourteen seeks in the entire run, each
     one advancing by exactly 0.267s. That 0.267 is the bundle's own drift
     correction — with play() swallowed below and nothing else moving the
     clip, the only thing that ever moved it was the bundle noticing it had
     fallen about a quarter-second behind. 0.267s is eight frames at 30fps,
     which is why the export kept one picture in every eight.

     Elements register themselves here, where the bundle already announces
     them by calling play(). Pruned on each collect so a long session does
     not accumulate the dead ones. */
  var known = [];
  function remember(el) {
    for (var i = 0; i < known.length; i++) if (known[i] === el) return;
    known.push(el);
  }

  function markActive() {
    if (patchedMedia) return;
    patchedMedia = true;
    var P = HTMLMediaElement.prototype;
    var play = P.play, pause = P.pause;
    P.play = function () {
      try { this.__ncActive = true; remember(this); } catch (e) {}
      if (window.__ncOfflineExport && !this.isConnected && this.src) {
        /* The bundle calls play() on every clip under the playhead, every
           frame, because this swallows it and the clip therefore never stops
           being paused. That makes play() the bundle saying "this one is on
           screen now" — the one question the export could never ask it. */
        this.__ncPlayed = true;
        if (this.tagName === 'VIDEO' && !this.__ncDecTried) {
          try { attachDecoder(this); } catch (e) {}
        }
        /* Swallow the play: this file moves it by hand from now on. A
           rejected promise here would be an unhandled rejection in the
           bundle, so one that resolves is handed back. */
        return Promise.resolve();
      }
      return play.apply(this, arguments);
    };
    P.pause = function () {
      try { if (!window.__ncOfflineExport) this.__ncActive = false; } catch (e) {}
      return pause.apply(this, arguments);
    };

    /* THE BUNDLE'S OWN SEEKS WERE WATCHED HERE, AND IT MADE THINGS WORSE.
       The idea was sound: play() is not called on every clip, so an element
       the bundle steers with currentTime should be driven too. Shipped, and
       measured on the next export — the stretch from 4s to 13s, which had
       been running at 25 to 30 distinct frames a second, collapsed to
       between 2 and 10, while the part it was meant to help gained almost
       nothing. 348 distinct frames of 592 became 214.

       The reason is contention. Driving every element the bundle has ever
       touched means seeking five of them per captured frame, and a software
       decoder given five seeks at once finishes none of them in time — so
       the one actually on screen falls back to the bundle's drift
       correction, which is the eight-frame cadence this whole sequence of
       fixes has been chasing. Fewer, more accurate seeks beat more of them.

       If this is tried again it needs to drive only the clip under the
       playhead, which the store can answer: clips carry start and duration,
       assets carry a url, and an element's src can be matched to it. Not
       guessed at a second time. */
  }

  /* The export's sources: registered, detached, and holding a src. Doubles
     as the prune — anything that has lost its src is dropped. */
  function sources() {
    var out = [], keep = [];
    for (var i = 0; i < known.length; i++) {
      var v = known[i];
      try {
        if (!v || !v.src) continue;
        keep.push(v);
        /* LATCHED HERE, where it is actually observable. This used to be
           read inside advanceSources, straight after a seek was issued —
           by which time the element has already dropped to readyState 1 and
           the answer is always no. It was measured never once being set, on
           an element that had been sitting at readyState 4 a moment before.
           This runs on every advance and every readiness check, so a healthy
           element is caught while it is healthy. */
        if (v.readyState >= 2) v.__ncEverReady = true;
        if (!v.isConnected && v.__ncActive && v.tagName === 'VIDEO') out.push(v);
      } catch (e) {}
    }
    known = keep;
    return out;
  }

  function collectVideos() { drivenVideos = sources(); }

  /* A seeked picture has arrived; __ncLandedAt says during which draw. */
  function landed(v) { v.__ncFrameReady = true; v.__ncLandedAt = drawN; }

  /* Seek a source to the middle of the frame at `want`, and note that the
     export is waiting for it. */
  function seekTo(v, want, step, now) {
    var rate = v.playbackRate || 1, next = want + inside(step, rate);
    if (Number.isFinite(v.duration) && v.duration > 0) next = Math.min(next, Math.max(0, v.duration - 0.001));
    if (isFinite(next) && next >= 0) {
      try {
        /* ASK FOR THE FRAME, NOT FOR THE SEEK.
           The version before this waited on `!v.seeking && readyState >= 2`
           and it measured as doing nothing at all: forcedFrames came back
           0 — the wait never once fired — while the export still kept only
           15 distinct pictures out of 120, every eighth frame. Those two
           properties answer "has the seek been processed", which a
           <video> says yes to while it is still PRESENTING the previous
           picture. drawImage then copies that previous picture, happily
           and instantly, and nothing anywhere is in an error state.

           requestVideoFrameCallback is the signal that actually means a
           new frame has been presented and is there to be drawn. It is
           registered before currentTime is set, because the seek can
           finish before the next line runs. */
        v.__ncFrameReady = false;
        if (typeof v.requestVideoFrameCallback === 'function') {
          try {
            (function (video, target) {
              video.requestVideoFrameCallback(function (_, metadata) {
                if (video.__ncSought === target && !video.seeking &&
                    Math.abs(metadata.mediaTime - target) <= Math.max(0.1, step * rate)) landed(video);
              });
            })(v, next);
          } catch (e) { v.__ncFrameReady = true; }
        } else {
          /* No rVFC: `seeked` at least fires after the seek rather than
             during it, which is still closer than polling a flag. */
          var onSeeked = (function (video, target) { return function () {
            if (video.__ncSought === target && !video.seeking) landed(video);
          }; })(v, next);
          try { v.addEventListener('seeked', onSeeked, { once: true }); } catch (e) { v.__ncFrameReady = true; }
        }
        if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - next) < 0.002) {
          landed(v);
        } else {
          v.currentTime = next;
        }
        /* What we asked for, kept so the next frame can tell our own
           outstanding seek from the bundle moving this element to a
           different clip. Written after the assignment, so that if the
           seek throws, the old value stays and the element still reads
           as ours. */
        v.__ncSought = next;
        /* ONLY WAIT FOR A CLIP THAT WAS ALREADY WORKING, and only while
           it keeps working. Both halves close the same door the old
           global test left open.

           readyState >= 2 means this element has data right now, so
           after a 33ms step it ought to again, and waiting for it is
           reasonable. An element abandoned half-loaded by an earlier
           export sits at readyState 1 for ever: it is never stamped, so
           it is never waited for, and it cannot cost this export a
           single millisecond however stuck it is.

           __ncMisses is the second half. If a clip that did look healthy
           times out again and again it is not going to start working, and
           600ms a frame for the rest of the run would be worse than the
           hang this file was written to prevent. After MAX_MISSES it is
           written off — that one clip only, for the rest of the export,
           with every other source still properly waited for. */
        /* EVER ready, not ready RIGHT NOW — and this distinction is the
           whole of the freeze that was left.

           The guard exists to ignore elements that never loaded, so that
           a half-dead one from an earlier export cannot hold anything
           up. readyState looked like the way to ask. It is not: a live
           element DROPS below 2 while it seeks, and a long seek is
           precisely when it stays there. So the elements that most
           needed waiting for were the only ones never waited for.

           Measured on an edit that cuts between six points scattered
           through a two-minute source: 360 frames, 36 distinct, one
           freeze of 171 frames — five and a half seconds of one still
           picture — and forcedFrames 0, because nothing ever waited at
           all. A sticky flag asks the question that was meant: has this
           element ever worked? */
        v.__ncIssuedAt = now;   /* always: governs replacement, not waiting */
        /* ...but only a clip that has not already proven slow is allowed
           to hold frames up. A slow one is still seeked and still
           advances; the export simply stops blocking on it. */
        v.__ncSeekAt = now;
      } catch (e) {}
    }
  }

  /* The export creates its sources as it goes, so the list is refreshed
     rather than taken once.

     EACH WIND-ON IS A SEEK, AND A SEEK TAKES TIME. Setting currentTime does
     not move the picture; it starts a seek that finishes later. Whoever
     captures the next frame has to wait for it, and the element is marked
     here so sourcesReady() below knows which ones to wait for and since
     when. Without that mark the only question anyone could ask was the
     global one, and the global one is not answerable — see sourcesReady. */
  function advanceSources(step) {
    try {
      if (step > 0) lastStep = step;
      var now = WAIT_NOW();
      var all = sources();
      for (var i = 0; i < all.length; i++) {
        var v = all[i];
        if (!v.paused) { try { v.pause(); } catch (e) {} }
        var rate = v.playbackRate || 1;
        var due = dueAt(v), live = !!v.__ncPlayed; v.__ncPlayed = false;
        if (v.__ncDec) {
          /* A DECODED SOURCE IS STEPPED, NOT SEEKED.
             Nothing below this block applies to it: there is no seek to
             issue, protect, time out or re-issue. The next frame is asked
             for by time, and it is ready when the decoder has produced it —
             usually already, from the frames kept ahead.
             A clip the bundle did not play since the last frame is not under
             the playhead (or is a freeze frame, placed by the bundle through
             currentTime and handled where that is written), so it is left
             exactly as it is rather than wound on for nothing. */
          if (!live) {
            v.__ncIdle = (v.__ncIdle || 0) + 1;
            if (v.__ncIdle === DEC_PARK_AFTER) v.__ncDec.park();
            continue;
          }
          v.__ncIdle = 0;
          var dw = due !== null ? due : v.__ncWant;
          if (typeof dw !== 'number' || !isFinite(dw)) dw = v.__ncVT;
          dw += step * rate;
          v.__ncWant = dw;
          v.__ncVT = dw;              /* where the bundle expects it next frame */
          var dt = dw + inside(step, rate);
          if (Number.isFinite(v.duration) && v.duration > 0) dt = Math.min(dt, Math.max(0, v.duration - 0.001));
          v.__ncNeedsPlace = false;
          v.__ncFrameReady = false;
          (function (video) {
            video.__ncDec.request(dt, function () { video.__ncFrameReady = true; });
          })(v);
          continue;
        }
        /* OUR OWN ACCUMULATOR, NOT A READ-BACK.
           currentTime reports the START of the frame currently presented —
           it is snapped, not the value that was asked for. Adding a step to
           that lands exactly on a frame boundary every time, and a seek to a
           boundary can legitimately resolve to either side, so about a
           quarter of the steps picked the frame they had just shown.
           Measured: 89 distinct frames out of 120, the doubles spread evenly
           at seven to nine a second rather than clustered.

           Counting in our own variable keeps the error from accumulating at
           all, and the nudge (see inside) lands the seek inside the intended
           frame instead of on its edge.

           Resynced if the element is moved somewhere far away by the bundle
           — a cut, or a different clip taking over the element — because
           then its position is deliberate and ours is stale.

           WHOSE POSITION IS THAT, THOUGH — THE BUNDLE'S OR OUR OWN?
           --------------------------------------------------------
           The test used to be `|want - currentTime| > 0.5`, and it cannot
           tell those two apart. want is where the export has got to;
           currentTime is where the element has got to. They separate for two
           completely different reasons, and only one of them is the bundle:

             the bundle moved it      -> resync is right, our value is stale
             our own seek is pending  -> resync is WRONG, the element is just
                                         slow and our value is the good one

           The second is the common case and it was being treated as the
           first. A pending seek leaves currentTime where it was asked to go
           while want keeps advancing one step a frame; at 20fps a step is
           0.05s, so ten captured frames of waiting is 0.5s and the guard
           fires. want is then thrown away and replaced with the position the
           stalled element is still sitting at — so when the seek finally
           lands, the next seek crawls forward from where it stalled instead
           of jumping to where the export has got to.

           Which is exactly the behaviour the note below promises and the
           opposite of what happened: the catch-up was written, and then
           cancelled by this line ten lines above it.

           Measured on the export that prompted this — a 1080x1080, 65s,
           two clips of one source with an effect on the lower one: 202
           distinct pictures in 1306 frames (15.5%), an effective 3.1 new
           pictures a second out of 20, and five freezes over a second
           including one of 113 frames — 5.7 seconds of one still picture.
           The hold lengths were ragged (1,2,3...14,17,24,25,65,113), which
           is what separates this from slow motion: a slowed clip holds every
           picture for the SAME number of frames.

           So the question asked is now the one that was meant. __ncSought is
           the last position WE asked for. If the element is sitting near it,
           it is ours and still working on it, however far behind want has
           got. If it is somewhere else, somebody else put it there and our
           value really is stale. */
        /* A clip that is not on screen is not wound on: it would only take
           the machine's one seek from the clip that is. */
        if (!live && typeof v.__ncAt === 'number') { v.__ncSeekAt = 0; v.__ncIssuedAt = 0; continue; }
        var want = v.__ncWant;
        var sought = v.__ncSought;
        var movedByBundle = typeof sought === 'number' && isFinite(sought) &&
                            Math.abs(v.currentTime - sought) > 0.5;
        if (typeof want !== 'number' || !isFinite(want) ||
            typeof sought !== 'number' || !isFinite(sought) ||
            movedByBundle) want = v.currentTime;
        if (due !== null) want = due;       /* said outright: nothing to work out */
        want += step * rate;
        v.__ncWant = want;
        /* A SEEK IN FLIGHT IS LEFT ALONE.
           This is what turned a stall into a freeze. Every captured frame
           issued a new seek, and a new seek CANCELS the one before it — so
           an element that needed 400ms to land was never given 400ms, it was
           interrupted every 33ms for ever. Measured: readyState stuck at 1
           while currentTime climbed, requestVideoFrameCallback never firing
           once, and the picture frozen for up to 171 frames.

           __ncWant still advances every frame, so the timeline position is
           not lost while waiting — when the pending seek does land, the next
           one goes straight to where the export has got to rather than
           crawling forward from where it stalled. */
        /* ...BUT A SEEK THAT NEVER LANDS CANNOT OWN THE CLIP FOR EVER.
           Leaving a pending seek alone is what stopped the thrashing, and on
           its own it created a worse failure: if that seek never completes —
           a decode that fails, a position the element will not reach — then
           nothing ever advances or re-issues it again, and the clip spends
           the whole rest of the export being moved only by the bundle's
           drift correction. That is one picture every eight frames, starting
           partway through and never recovering, which is precisely what the
           last five seconds of the reported export looked like: sixteen
           consecutive eight-frame gaps from 14.1s to the end.

           So a seek gets a generous window and then is written off and
           reissued from where the export has got to by now. */
        /* TWO QUESTIONS, AND THEY ARE NOT THE SAME QUESTION.
           ----------------------------------------------------
             "may this seek be replaced yet?"   -> __ncIssuedAt, below
             "must a frame WAIT for it?"        -> __ncSeekAt, set at the end

           They used to be one variable, and that is why giving up on a seek
           could not be expressed: clearing __ncSeekAt to stop frames waiting
           also told this guard the seek was replaceable, and keeping it set
           to protect the seek also made every frame wait another full cap.
           Separating them is what lets a clip be re-seeked promptly WITHOUT
           holding the export up — which is the whole of the fix below. */
        if (v.__ncIssuedAt && !v.__ncFrameReady) {
          /* A clip already known to be slow is not protected for the full
             fifteen seconds: nothing is waiting for it, so the only thing
             that window buys is a frozen picture. It still gets a fair
             chance to land — re-seeking every frame cancels each seek before
             it completes, which is the thrashing this guard exists for. */
          if (now - v.__ncIssuedAt < (v.__ncSlow ? WAIT_CAP_MS : STUCK_MS)) continue;
          /* Abandon it and seek afresh — but remember that this clip has
             already failed to deliver once. Re-arming the full wait on the
             retry is what made the six-cut export stop finishing at all:
             every retry bought another WAIT_CAP_MS, every six seconds, for
             the rest of the run. A clip that has proven unreliable stops
             holding frames up until it proves otherwise, which it does the
             moment it hands over a frame.

             That was written and then not done: the arming line below reset
             __ncSeekAt unconditionally on the very next seek, re-arming the
             full wait every time. __ncSlow is the "has proven unreliable"
             the comment asks for, and sourcesReady clears it the moment the
             clip hands over a frame. */
          v.__ncSeekAt = 0;
          v.__ncSlow = 1;
        }
        seekTo(v, want, step, now);
      }
    } catch (e) {}
  }

  /* ENCODE SOMETHING BEFORE PROMISING TO ENCODE EVERYTHING.
     isConfigSupported is a claim, not a result, and the cost of it being
     wrong here is a finished export with a declared audio track and nothing
     in it — a silent film, discovered after the render. So a few
     milliseconds of silence go through a real AudioEncoder first and the
     answer is whether a chunk came out the other side. It costs about a
     millisecond and it is the difference between a promise and a fact. */
  var aacAnswer = null;
  function aacWorks() {
    if (aacAnswer) return aacAnswer;
    aacAnswer = new Promise(function (resolve) {
      if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return resolve(false);
      var got = 0, enc;
      try {
        enc = new AudioEncoder({
          output: function () { got++; },
          error: function () { resolve(false); }
        });
        enc.configure({ codec: 'mp4a.40.2', sampleRate: AUDIO_RATE,
                        numberOfChannels: 2, bitrate: AUDIO_BPS });
        var n = 1024;
        var d = new AudioData({
          format: 'f32', sampleRate: AUDIO_RATE, numberOfFrames: n,
          numberOfChannels: 2, timestamp: 0, data: new Float32Array(n * 2)
        });
        enc.encode(d); d.close();
        enc.flush().then(function () {
          try { enc.close(); } catch (e) {}
          resolve(got > 0);
        }, function () { resolve(false); });
      } catch (e) { resolve(false); }
    });
    return aacAnswer;
  }

  /* ==========================================================================
     THE RECORDER THAT IS NOT A RECORDER
     ========================================================================== */

  /* WHICH H.264 LEVEL A PICTURE THIS SIZE NEEDS.
     The codec string was fixed at High@4.0, which tops out a little above
     1080p (8,704 macroblocks). Asked for 1440p or 4K — both in the export
     dialog — the encoder check below said "not encodable here" and the whole
     export went to the live recorder, the path that drops frames. The level
     is only a declaration of how big the picture is; asking for the right
     one is all it takes. 5.0 covers 1440p and 5.1 covers 4K. */
  function avcFor(w, h) {
    var mbs = Math.ceil(w / 16) * Math.ceil(h / 16);
    return mbs <= 8704 ? 'avc1.640028' : mbs <= 22080 ? 'avc1.640032' : 'avc1.640033';
  }

  /* ...AND THE LEVEL A FILE THIS FAST NEEDS. The encoder writes the level for
     the size and forgets the frame rate: 1080p at 60 went out as 4.0, which
     promises no more than 30, and a strict player may refuse or stutter. The
     number is a promise and changes nothing about the picture, so it is put
     right in the file's own description, never lowered. */
  function levelFor(w, h, fps) {
    var size = Math.ceil(w / 16) * Math.ceil(h / 16), rate = size * fps;
    var L = [[31, 3600, 108000], [32, 5120, 216000], [40, 8192, 245760], [42, 8704, 522240], [50, 22080, 589824],
             [51, 36864, 983040], [52, 36864, 2073600], [60, 139264, 4177920], [61, 139264, 8355840], [62, 139264, 16711680]];
    for (var i = 0; i < L.length; i++) if (size <= L[i][1] && rate <= L[i][2]) return L[i][0];
    return 62;
  }
  function honestLevel(meta, w, h, fps) {
    var d = meta && meta.decoderConfig && meta.decoderConfig.description;
    if (!d || !/^avc1/.test(meta.decoderConfig.codec || 'avc1')) return meta;
    var b = new Uint8Array(ArrayBuffer.isView(d) ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d.slice(0)), need = levelFor(w, h, fps);
    if (b[0] !== 1 || b[3] >= need) return meta;
    b[3] = need;
    for (var i = 0, p = 6, n = b[5] & 31; i < n && p + 5 < b.length; i++) { var len = b[p] * 256 + b[p + 1]; b[p + 5] = need; p += 2 + len; }
    return Object.assign({}, meta, { decoderConfig: Object.assign({}, meta.decoderConfig, { description: b }) });
  }

  /* THE CODEC BOX, CONNECTED A SECOND TIME.
     export-fix.js wired the dialog's Codec choice into the real-time
     recorder. Then this file took over every MP4 export and wrote H.264
     whatever the box said: measured, H.265, VP9 and AV1 each produced an
     H.264 file. The muxer here writes all four, so the choice is now asked
     of this machine's encoder and used if it has it. If it has not — H.265
     is missing from many browsers — the export is H.264 and says so, rather
     than failing or quietly ignoring the choice. Safe mode (the second
     attempt, after an encoder has already failed) is always H.264: it
     exists to get a file out. */
  var VIDEO_NAME = { avc: 'H.264', hevc: 'H.265', vp9: 'VP9', av1: 'AV1', vp8: 'VP8' };
  function wantVideo() {
    var st = state(), c = String((st && st.exportSettings && st.exportSettings.codec) || '').toLowerCase();
    return /265|hevc/.test(c) ? 'hevc' : /vp9/.test(c) ? 'vp9' : /av1/.test(c) ? 'av1' : 'avc';
  }
  function videoCodecFor(kind, w, h, fps) {
    var px = w * h, big = px > 2228224, huge = px > 3686400, fast = fps > 30;
    if (kind === 'hevc') return 'hvc1.1.6.L' + (huge ? (fast ? 156 : 153) : big ? 150 : (fast ? 123 : 120)) + '.B0';
    if (kind === 'vp9') return 'vp09.00.' + (huge ? (fast ? 52 : 51) : big ? 50 : (fast ? 41 : 40)) + '.08';
    if (kind === 'av1') return 'av01.0.' + (huge ? (fast ? '13' : '12') : big ? '12' : (fast ? '09' : '08')) + 'M.08';
    return avcFor(w, h);
  }
  function encoderConfig(kind, codec, w, h, bps, fps) {
    var c = { codec: codec, width: w, height: h, bitrate: bps, framerate: fps, latencyMode: 'quality' };
    if (kind === 'avc') c.avc = { format: 'avc' };
    if (kind === 'hevc') c.hevc = { format: 'hevc' };
    return c;
  }

  /* ---- A WebM WRITER ------------------------------------------------------
     WebM was the one format still recorded live. The reason given further
     down was true — "the muxer writes MP4 and nothing else" — and it meant
     that choosing WebM got the old path with everything this file exists to
     avoid: an export that takes as long as the video does, and drops frames
     whenever the machine falls behind.

     A WebM file is not complicated when all of it is known before any of it
     is written, which here it is: the frames are in memory until the end
     anyway. So this is the whole container, with the same three calls the
     MP4 writer is used through — addVideoChunk, addAudioChunkRaw, finalize —
     so that everything above it does not have to know which one it has.

     What it writes: the EBML header, then one Segment holding Info, Tracks,
     Cues and the Clusters, in that order. The Cues (the seek index) go in
     FRONT of the picture rather than after it, which is what lets a player
     seek in a file it is still downloading; that needs their size before
     the positions in them are known, so every position is written 8 bytes
     wide. A new Cluster starts at each video keyframe and at least every
     five seconds, because a block's time is a signed 16-bit count of
     milliseconds from its Cluster. VP9 and VP8 video, Opus sound — which is
     what WebM means. */
  var WEBM = (function () {
    function vint(n) {                      /* an EBML size */
      if (n < 127) return [0x80 | n];
      if (n < 16383) return [0x40 | (n >> 8), n & 255];
      if (n < 2097151) return [0x20 | (n >> 16), (n >> 8) & 255, n & 255];
      if (n < 268435455) return [0x10 | (n >> 24), (n >> 16) & 255, (n >> 8) & 255, n & 255];
      var hi = Math.floor(n / 4294967296), lo = n >>> 0;
      return [0x01, (hi >> 16) & 255, (hi >> 8) & 255, hi & 255, lo >>> 24, (lo >> 16) & 255, (lo >> 8) & 255, lo & 255];
    }
    function idBytes(id) {
      var out = [];
      while (id > 0) { out.unshift(id & 255); id = Math.floor(id / 256); }
      return out;
    }
    function uintBytes(n, width) {
      var out = [];
      n = Math.max(0, Math.floor(n));
      do { out.unshift(n % 256); n = Math.floor(n / 256); } while (n > 0);
      while (width && out.length < width) out.unshift(0);
      return out;
    }
    function floatBytes(x) {
      var b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, x);
      return Array.prototype.slice.call(b);
    }
    function strBytes(s) {
      var out = [];
      for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i) & 127);
      return out;
    }
    /* one element: id, size, payload. Payload is an array of byte arrays. */
    function el(id, payload) {
      var body = [], i;
      if (payload instanceof Uint8Array) body = Array.prototype.slice.call(payload);
      else for (i = 0; i < payload.length; i++) {
        var p = payload[i];
        if (typeof p === 'number') body.push(p); else for (var j = 0; j < p.length; j++) body.push(p[j]);
      }
      return idBytes(id).concat(vint(body.length), body);
    }
    function u(id, n, width) { return el(id, uintBytes(n, width)); }

    function opusHead(channels, rate) {
      var b = new Uint8Array(19), dv = new DataView(b.buffer);
      b.set(strBytes('OpusHead'), 0); b[8] = 1; b[9] = channels;
      dv.setUint16(10, 312, true); dv.setUint32(12, rate, true); dv.setInt16(16, 0, true); b[18] = 0;
      return b;
    }

    function Muxer(cfg) {
      this.v = cfg.video; this.a = cfg.audio || null;
      this.frames = [];           /* { t: ms, key, data, track } */
      this.first = null;          /* the first video timestamp, taken off all of them */
      this.audioPrivate = null;
      this.parts = null;
    }
    Muxer.prototype.addVideoChunk = function (chunk) {
      var data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      if (this.first === null) this.first = chunk.timestamp;
      this.frames.push({ t: Math.max(0, Math.round((chunk.timestamp - this.first) / 1000)),
                         key: chunk.type === 'key', data: data, track: 1 });
    };
    /* (data, type, timestamp µs, duration µs, meta) — the MP4 writer's order. */
    Muxer.prototype.addAudioChunkRaw = function (data, type, ts, dur, meta) {
      if (!this.a) return;
      if (meta && meta.decoderConfig && meta.decoderConfig.description && !this.audioPrivate) {
        var d = meta.decoderConfig.description;
        this.audioPrivate = d instanceof Uint8Array ? d : new Uint8Array(d.buffer || d, d.byteOffset || 0, d.byteLength);
      }
      this.frames.push({ t: Math.max(0, Math.round(ts / 1000)), key: true, data: data, track: 2,
                         end: Math.round((ts + (dur || 0)) / 1000) });
    };
    Muxer.prototype.finalize = function () {
      var v = this.v, a = this.a, fr = this.frames, i;
      if (!fr.length) throw new Error('there is nothing to write');
      /* Picture and sound arrive as two separate runs; a player wants them
         in the order they are shown. Stable, and video first on a tie. */
      for (i = 0; i < fr.length; i++) fr[i].n = i;
      fr.sort(function (x, y) { return x.t - y.t || x.track - y.track || x.n - y.n; });

      var lastV = 0, endA = 0, nv = 0;
      for (i = 0; i < fr.length; i++) {
        if (fr[i].track === 1) { lastV = fr[i].t; nv++; }
        else if (fr[i].end > endA) endA = fr[i].end;
      }
      var perFrame = 1000 / (v.frameRate || 30);
      var duration = Math.max(lastV + perFrame, endA);

      /* Clusters first, as lists of frames, so their sizes are known. */
      var clusters = [], cur = null;
      for (i = 0; i < fr.length; i++) {
        var f = fr[i];
        if (!cur || (f.track === 1 && f.key && cur.count > 0) || f.t - cur.t > 5000) {
          cur = { t: f.t, items: [], bytes: 0, count: 0, cue: f.track === 1 && f.key };
          clusters.push(cur);
        }
        var head = [0x80 | f.track, ((f.t - cur.t) >> 8) & 255, (f.t - cur.t) & 255, f.key ? 0x80 : 0x00];
        var blockHead = [0xA3].concat(vint(head.length + f.data.length), head);
        cur.items.push(new Uint8Array(blockHead), f.data);
        cur.bytes += blockHead.length + f.data.length;
        cur.count++;
      }
      for (i = 0; i < clusters.length; i++) {
        var c = clusters[i];
        c.time = u(0xE7, c.t);
        c.head = idBytes(0x1F43B675).concat(vint(c.time.length + c.bytes), c.time);
        c.size = c.head.length + c.bytes;
      }

      var info = el(0x1549A966, [
        u(0x2AD7B1, 1000000),
        el(0x4D80, strBytes('NovaClip')), el(0x5741, strBytes('NovaClip')),
        el(0x4489, floatBytes(duration))
      ]);
      var tracks = [el(0xAE, [
        u(0xD7, 1), u(0x73C5, 1), u(0x83, 1), u(0x9C, 0),
        el(0x86, strBytes(v.codec)),
        u(0x23E383, Math.round(1e9 / (v.frameRate || 30))),
        el(0xE0, [u(0xB0, v.width), u(0xBA, v.height)])
      ])];
      if (a) {
        var priv = this.audioPrivate || opusHead(a.numberOfChannels, a.sampleRate);
        var preSkip = priv.length >= 12 ? (priv[10] | (priv[11] << 8)) : 312;
        tracks.push(el(0xAE, [
          u(0xD7, 2), u(0x73C5, 2), u(0x83, 2), u(0x9C, 0),
          el(0x86, strBytes('A_OPUS')),
          el(0x63A2, priv),
          u(0x56AA, Math.round(preSkip * 1e9 / 48000)), u(0x56BB, 80000000),
          el(0xE1, [el(0xB5, floatBytes(a.sampleRate)), u(0x9F, a.numberOfChannels)])
        ]));
      }
      var trackEl = el(0x1654AE6B, tracks);

      /* The index. Built twice over: once with zeros to learn its size, then
         with the positions that size implies. */
      var cueOf = function (posOf) {
        var pts = [];
        for (var k = 0; k < clusters.length; k++) {
          if (!clusters[k].cue) continue;
          pts.push(el(0xBB, [u(0xB3, clusters[k].t, 8), el(0xB7, [u(0xF7, 1), u(0xF1, posOf(k), 8)])]));
        }
        return pts.length ? el(0x1C53BB6B, pts) : [];
      };
      var cuesLen = cueOf(function () { return 0; }).length;
      var at = info.length + trackEl.length + cuesLen, pos = [];
      for (i = 0; i < clusters.length; i++) { pos.push(at); at += clusters[i].size; }
      var cues = cueOf(function (k) { return pos[k]; });

      var ebml = el(0x1A45DFA3, [
        u(0x4286, 1), u(0x42F7, 1), u(0x42F2, 4), u(0x42F3, 8),
        el(0x4282, strBytes('webm')), u(0x4287, 4), u(0x4285, 2)
      ]);
      var segSize = at;                       /* everything inside the Segment */
      var parts = [new Uint8Array(ebml.concat(idBytes(0x18538067), vint(segSize), info, trackEl, cues))];
      for (i = 0; i < clusters.length; i++) {
        parts.push(new Uint8Array(clusters[i].head));
        for (var j = 0; j < clusters[i].items.length; j++) parts.push(clusters[i].items[j]);
      }
      this.parts = parts;
      this.frames = [];
    };
    return { Muxer: Muxer, ArrayBufferTarget: function () {} };
  })();

  /* ==========================================================================
     A LONG FILE IS NOT HELD IN MEMORY
     ==========================================================================
     Reported: "Long exports crash".

     The MP4 was built with the index first ("fast start"), and to put the
     index first the writer has to keep every encoded frame until the last one
     is in, then lay the whole file out in one block of memory. So an export
     held its own file in memory once while it ran and about twice more for a
     moment at the end. Ten minutes of 1080p is some 600 MB: three times that
     is more than a phone gives a tab, and past about a gigabyte of file the
     single block cannot be allocated on any machine, so the export failed at
     100%.

     A long export is now written front to back. Each few megabytes are handed
     to the browser as a Blob, which it keeps outside the page (on disk once
     there is a lot of it), and the page holds only the piece being filled.
     The index goes at the end of the file instead, as it does in what a phone
     camera records. A short export is written exactly as before.

     The sound is laid in beside the picture as it goes rather than all of it
     after the last frame, so the two are next to each other in the file.
     ========================================================================== */
  /* ==========================================================================
     ONE EXPORT AT A TIME, ACROSS TABS
     ==========================================================================
     Reported: "two editor tabs at once may crash".

     Two tabs editing side by side were tried and did nothing wrong; each
     saves as its own project (see THE SAME PROJECT, OPEN TWICE in
     editor.html). What two tabs can do that one cannot is export at the same
     moment: two encoders, two sets of decoded video and two files being
     built, in a browser that gives a phone one small budget for all of it.

     So an export waits its turn. If another tab of this site is exporting,
     this one says so and begins the moment that one is done. There is a
     button to begin anyway. The browser lets go of the turn by itself when
     a tab is closed or dies, so a turn cannot be left taken.
     ========================================================================== */
  var turnBox = null;
  function turnSay(onNow) {
    turnHide();
    var id = false; try { id = (localStorage.getItem('nc_lang') || '') === 'id'; } catch (e) {}
    var box = document.createElement('div');
    box.className = 'nc-export-turn'; box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:0;right:0;bottom:18px;margin:0 auto;width:min(92vw,460px);box-sizing:border-box;z-index:2147483000;' +
      'background:#11131E;color:#E6E9F2;border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:12px 14px;' +
      'font:500 13px/1.45 Inter,system-ui,sans-serif;box-shadow:0 14px 40px rgba(0,0,0,.5);display:flex;gap:10px;align-items:center';
    var t = document.createElement('span');
    t.textContent = id ? 'Tab NovaClip lain sedang mengekspor. Ekspor ini dimulai begitu yang itu selesai.'
                       : 'Another NovaClip tab is exporting. This export starts as soon as that one finishes.';
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = id ? 'Mulai sekarang' : 'Start now';
    b.style.cssText = 'flex:none;border:0;border-radius:10px;min-height:40px;padding:8px 14px;background:#7C5CFF;color:#fff;font:700 12px/1 Inter,system-ui,sans-serif;cursor:pointer';
    b.onclick = onNow;
    box.appendChild(t); box.appendChild(b);
    (document.body || document.documentElement).appendChild(box);
    turnBox = box;
  }
  function turnHide() { try { if (turnBox && turnBox.parentNode) turnBox.parentNode.removeChild(turnBox); } catch (e) {} turnBox = null; }
  /* -> a promise of a function that gives the turn back. `cancelled` is the
     editor's own "has this export been called off?". */
  window.__ncExportTurn = function (cancelled) {
    var none = function () {};
    try { if (!navigator.locks || !navigator.locks.request) return Promise.resolve(none); } catch (e) { return Promise.resolve(none); }
    return new Promise(function (resolve) {
      var going = false, letGo = null, watch = 0, late = 0;
      var go = function () {
        if (going) return; going = true;
        clearInterval(watch); clearTimeout(late); turnHide();
        resolve(function () { var f = letGo; letGo = null; if (f) f(); else letGo = false; });
      };
      try {
        navigator.locks.request('nc-export', function () {
          return new Promise(function (free) {
            if (letGo === false) return free();       /* begun without the turn and already over */
            letGo = free; go();
          });
        }).catch(go);
      } catch (e) { return go(); }
      late = setTimeout(function () { if (!going) turnSay(go); }, 350);
      watch = setInterval(function () { try { if (cancelled && cancelled()) go(); } catch (e) {} }, 400);
    });
  };

  var STREAM_AT = 48 * 1048576;     /* expected bytes from which the file is written front to back */
  var SEAL_AT = 4 * 1048576;        /* bytes kept in the page before they are handed over */
  function Sink() { this.blobs = []; this.open = []; this.openBytes = 0; this.size = 0; this.patches = []; this.peak = 0; }
  Sink.prototype.seal = function () {
    if (!this.open.length) return;
    this.blobs.push(new Blob(this.open)); this.open = []; this.openBytes = 0;
  };
  Sink.prototype.write = function (data, position) {
    var copy = new Uint8Array(data.byteLength);
    copy.set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    if (position < this.size) { this.patches.push({ at: position, data: copy }); return; }   /* a length filled in afterwards */
    if (position > this.size) { this.open.push(new Uint8Array(position - this.size)); this.openBytes += position - this.size; this.size = position; }
    this.open.push(copy); this.openBytes += copy.length; this.size += copy.length;
    if (this.openBytes > this.peak) this.peak = this.openBytes;
    if (this.openBytes >= SEAL_AT) this.seal();
  };
  Sink.prototype.finish = function (type) {
    this.seal();
    var blob = new Blob(this.blobs, { type: type });
    this.patches.sort(function (a, b) { return a.at - b.at; });
    for (var i = 0; i < this.patches.length; i++) {
      var q = this.patches[i];
      if (q.at + q.data.length > blob.size) continue;
      blob = new Blob([blob.slice(0, q.at), q.data, blob.slice(q.at + q.data.length)], { type: type });
    }
    this.blobs = []; this.patches = [];
    return blob;
  };
  var memStats = { fileHeld: 0, streamed: false, soundPiece: 0 };

  function makeOffline(canvas, mime, bps, fps, audioPack, onFail, softEncoder, video) {
    video = video || { kind: 'avc', codec: '' };
    /* softEncoder: '' for the machine's own choice, or the codec string of a
       software H.264 encoder that this browser said it has. */
    /* Which container: decided by the mime it was asked for. */
    var webm = /webm/i.test(String(mime || ''));
    var M = webm ? WEBM : window.Mp4Muxer;
    /* Front to back when the file will be a big one (see A LONG FILE above). */
    var sink = null;
    try {
      var expect = (bps || 0) / 8 * timelineSeconds();
      var from = typeof window.__ncExportStreamAt === 'number' ? window.__ncExportStreamAt : STREAM_AT;
      if (!webm && M.StreamTarget && expect >= from) sink = new Sink();
    } catch (e) { sink = null; }
    memStats.streamed = !!sink; memStats.fileHeld = 0;
    var target = sink ? new M.StreamTarget({ onData: function (data, position) { sink.write(data, position); }, chunked: true, chunkSize: 1048576 })
                      : new M.ArrayBufferTarget();
    var audioPut = 0;                /* how many packets of sound are in the file so far */
    var muxer, encoder, ok = true;
    /* The first thing that went wrong in the encoder or the muxer, in its own
       words. Both used to set `ok = false` and say nothing, so an export could
       run to the end and only then be thrown away, with no reason kept. */
    var encWhy = '';
    var written = 0;                 /* video chunks the muxer has actually taken */

    var w = canvas.width, h = canvas.height;
    /* H.264 wants even dimensions. An odd canvas is rare but a failed
       configure here would take the whole export down. */
    if (w % 2 || h % 2) return null;

    /* BUILT AFTER THE FRAME RATE IS KNOWN, not before. The muxer is told the
       frame rate when it is constructed and the encoder is configured with
       it, so neither can exist until the warm-up has decided what this
       machine can sustain. */
    function build() {
      try {
        var cfg = webm ? {
          target: target,
          video: { codec: video.kind === 'vp8' ? 'V_VP8' : 'V_VP9', width: w, height: h, frameRate: fps }
        } : {
          target: target,
          video: { codec: softEncoder ? 'avc' : video.kind, width: w, height: h, frameRate: fps },
          fastStart: sink ? false : 'in-memory',   /* the index first, so it plays while downloading; at the end for a long file */
          firstTimestampBehavior: 'offset'
        };
        if (audioPack) cfg.audio = { codec: audioPack.codec, sampleRate: audioPack.sampleRate, numberOfChannels: audioPack.channels };
        muxer = new M.Muxer(cfg);
        encoder = new VideoEncoder({
          output: function (chunk, meta) {
            try { muxer.addVideoChunk(chunk, webm ? meta : honestLevel(meta, w, h, fps)); written++; }
            catch (e) { ok = false; if (!encWhy) encWhy = 'writing the file failed: ' + ((e && e.message) || e); }
            if (sink) soundUpTo((chunk.timestamp || 0) + 500000);
          },
          error: function (e) { ok = false; if (!encWhy) encWhy = 'the video encoder stopped: ' + ((e && e.message) || e); }
        });
        var ecfg = softEncoder || video.kind === 'avc' || !video.codec
          ? encoderConfig('avc', softEncoder || avcFor(w, h), w, h, bps, fps)      /* High, at the level the size needs */
          : encoderConfig(video.kind, video.codec, w, h, bps, fps);
        if (softEncoder) ecfg.hardwareAcceleration = 'prefer-software';
        encoder.configure(ecfg);
        return true;
      } catch (e) { return false; }
    }

    /* Sound up to `us` microseconds goes into the file. */
    function soundUpTo(us) {
      if (!audioPack || !muxer) return;
      while (audioPut < audioPack.chunks.length) {
        var c = audioPack.chunks[audioPut], ts = Math.max(0, c.ts - audioPack.first);
        if (ts >= us) break;
        try {
          muxer.addAudioChunkRaw(c.data, c.type, ts, c.dur,
            audioPut === 0 && audioPack.description ? { decoderConfig: audioPack.description } : undefined);
        } catch (x) { /* one refused packet is a click, not a failed export */ }
        audioPut++;
      }
    }

    var asked = fps;                 /* what was requested, before measuring */
    /* How many frames had to be taken without a clip being ready. Zero on a
       healthy export; a large number is the signature of the bug this file
       has twice now been fixed for, so it is reported rather than kept. */
    var capped = 0;
    var frames = 0, stopped = false, paused = false, started = 0;
    /* WHERE THE TIME WENT. Reported as "the export is very very slow", on a
       laptop this cannot be run on, about files that export here at the speed
       they play. So every export now keeps four totals — the time its turns
       spent taking a frame, waiting for a video to hand over its picture,
       waiting for the encoder to catch up, and paused — and they go into the
       note in the file and, when an export was slow, onto the screen. */
    var tm = { t0: REAL_NOW(), frame: 0, source: 0, encoder: 0, paused: 0 };
    var rafId = 0;
    var lastTick = 0, idleMs = 0;
    var warm = { until: 0, draws: 0, done: false };
    var realNow = performance.now;
    var baseReal = realNow.call(performance);
    var api;

    /* The virtual clock. The bundle computes its timeline position as
       (performance.now() - start) / 1000, so returning a clock that moves one
       frame-time per captured frame makes that expression read "the timeline
       position of the frame being drawn", which is what it was always meant
       to be. */
    /* A HAIR PAST THE FRAME, NOT A HAIR BEFORE IT. Adding a frame count to a
       large start time and taking it off again leaves the timeline at
       1.1666666666 where the cut is at 1.1666666667, and then the clip, look
       and title from before the cut are still "on" for its first frame. */
    function virtualNow() { return baseReal + (frames ? frames * 1000 / fps + 0.05 : 0); }

  /* A STALL CANNOT BE ALLOWED TO LAST FOR EVER, which the real-time path
     already knew: export-fix.js gives up on one after STALL_CAP and carries
     on with whatever is on screen. This had no such cap and so could wait
     for all time — and did. Measured on a two-effect export that never
     finished: the stall test answered "not ready" 951 times out of 979.

     The reason is worth writing down, because it is the whole story of the
     next bug as well. export-fix.js keeps every <video> the page has ever
     created, up to 400 of them, and reports a stall if ANY of them is
     seeking or starved. An element from an earlier export that was abandoned
     half-loaded is not connected, still has a src, and sits at readyState 1
     for ever — so the test is permanently true and nothing ever captures.
     The real-time path rode over it because its cap expired and it simply
     recorded; this one had nothing to expire.

     The first answer to that was to stop trusting the test after three
     forced frames. It un-hung the export and cost it its motion instead —
     see sourcesReady() below, which asks a question that can actually be
     answered rather than giving up on an unanswerable one. */
    /* ----------------------------------------------------------------------
       ASK THE CLIPS THIS EXPORT IS DRIVING, NOT THE WHOLE PAGE.

       Reported as the export coming out at a low frame rate "again". It did
       not: the file was a true, perfectly even 30fps, 592 packets of exactly
       one frame each. What had gone was the MOTION — only 127 of those 592
       frames were different pictures, with the distinct ones arriving every
       eighth frame almost exactly, while the text and effects on top ran
       smoothly at the full rate. A compositor at full speed over footage
       that is nearly frozen is a seek that nobody waited for.

       The cause was the paragraph above this one. The old test asked
       __ncExportStalled(), which answers for EVERY <video> the page has
       ever made — including ones abandoned half-loaded by an earlier export,
       which sit unconnected at readyState 1 for ever and are therefore
       permanently "stalled". So the test was almost always true, the three
       capped waits were spent within the first couple of seconds, and
       `capped` never reset: trustStall went false and from then on NOTHING
       waited for a seek for the rest of the export. Every frame captured
       whatever the element happened to be holding. A seek costs roughly
       200-300ms; at 33.3ms a frame that is six to nine frames, and the
       measured gap was eight.

       Asking per element fixes both halves at once. These are the elements
       this export is driving by hand — they are unconnected, they have a
       src, and advanceSources() has just wound each one on and stamped it.
       A stale element from a previous export is never stamped, so it cannot
       manufacture a stall no matter what state it is stuck in, and the
       global give-up that existed to escape it is not needed.

       The cap stays, because an anti-hang rule is why the old code existed
       and that reason has not gone away. It is per element and per frame
       now: any one clip holds up any one frame by at most WAIT_CAP_MS, and
       then that frame is taken without it. Nothing is switched off for the
       rest of the run, so the very next frame waits properly again.
       ---------------------------------------------------------------------- */
    function sourcesReady() {
      var t = WAIT_NOW();
      var waiting = false;
      /* An animated GIF whose frames are still being decoded would go into
         the file as a still for as long as that took. Held, and capped like
         every other wait here so a GIF that never decodes cannot hang it. */
      try {
        if (window.__ncGifBusy && window.__ncGifBusy()) {
          if (!sourcesReady.gifFrom) sourcesReady.gifFrom = t;
          if (t - sourcesReady.gifFrom < 10000) return false;
        }
      } catch (e) {}
      try {
        var all = sources();
        for (var i = 0; i < all.length; i++) {
          var v = all[i];

          /* The frame itself, reported by the element. readyState and
             seeking are not enough — see advanceSources. */
          /* CONSECUTIVE, and this reset is the other half of the freeze.
             __ncMisses only ever counted up, so one slow seek early in a
             long export wrote that clip off for the whole of the rest of it
             — after which nothing waited for it again and every later cut
             into it froze for as long as it took, with no way back. A clip
             that answers is a clip that is working; forgive it. */
          /* NOTICED WHETHER OR NOT WE ARE WAITING ON IT, which this used
             to sit below a `if (!__ncSeekAt) continue`. A clip that had been
             not armed — an element whose seek has just been abandoned — is
             skipped by the test below, so readiness has to be noticed before
             that skip rather than after it. */
          if (v.__ncDec) {
            /* The bundle has just put this clip somewhere — a cut, a freeze
               frame, the first frame after its decoder opened. Decode that
               frame now, and hold this capture until it is the one drawn:
               the cut is then right on its first frame rather than its
               second. */
            if (v.__ncNeedsPlace || misplaced(v)) placeDec(v);
            if (v.__ncFrameReady) {
              /* DECODED IS NOT YET DRAWN, AND ONLY DRAWN CAN BE CAPTURED.
                 The frame being on the session's canvas says nothing about
                 the export canvas: the bundle has to draw it there first, and
                 it draws once per animation frame, before this runs. A frame
                 that lands after that draw — a decoder opening at a cut does,
                 its promise resolving between the bundle's callback and this
                 one — is "ready" with the old picture still on the canvas.
                 Measured exactly so: at a cut to source frame 150 the file
                 read 0, 150, 152 where the decoder had 150, 151, 152.
                 So the question asked is whether a drawImage has TAKEN this
                 picture. If not, this capture waits one animation frame for
                 the bundle to draw it. A clip that is being played but never
                 drawn at all would wait for ever, so after a few frames of
                 that it is believed, until something draws it again. */
              var dd = v.__ncDec;
              if (dd.drawnGen === dd.gen || v.__ncNoDraw) { v.__ncUndrawn = 0; continue; }
              v.__ncUndrawn = (v.__ncUndrawn || 0) + 1;
              if (v.__ncUndrawn > 3) { v.__ncNoDraw = true; v.__ncUndrawn = 0; continue; }
              waiting = true;
              continue;
            }
            var ds = v.__ncDec;
            if (ds.pendingSince && ds.shown && t - ds.pendingSince > DEC_HOLD_MS) {
              /* ONE FRAME THAT WILL NOT COME IS NOT A REASON TO LOSE THE VIDEO.
                 A frame the decoder cannot produce — the tail of a file whose
                 last samples are damaged or missing, a hardware decoder that
                 swallows the final frames — used to stop everything: the
                 source was demoted to the seek path, the seek at the very end
                 of a file never reported a frame either, and after fifteen
                 seconds the whole export was failed and started again. At
                 the END of the video, which is where a file's last frames
                 are — "when it reaches 100 percent it starts again from 0".
                 The picture this source is already showing is kept for this
                 frame and the export moves on. Three in a row and the
                 decoder really has stopped: then it is the seek path's. */
              ds.target = -1; ds.cb = null; ds.pendingSince = 0;
              ds.strikes = (ds.strikes || 0) + 1;
              held++;
              if (ds.strikes >= 3) { ds.fail(new Error('the decoder stopped answering')); waiting = true; continue; }
              v.__ncFrameReady = true; v.__ncNoDraw = true;
              continue;
            }
            if (ds.pendingSince && t - ds.pendingSince > DEC_STALL_MS) {
              ds.fail(new Error('the decoder stopped answering'));
            }
            waiting = true;
            continue;
          }
          /* A decoder for this source is still being opened. It is worth a
             moment's wait: starting on the seek path and changing over would
             cost more than the wait does. Bounded, and then the seek path
             simply carries on with it. */
          if (v.__ncAttaching && t - v.__ncAttachAt < DEC_ATTACH_MS) { waiting = true; continue; }
          /* THE FIRST FRAME OF A CLIP HAS TO BE FETCHED LIKE ANY OTHER. The
             bundle only asks for it as it draws, so nothing here was waiting:
             the capture took whatever the new clip was sitting on. */
          if (misplaced(v)) {
            v.__ncWant = v.__ncAt; v.__ncSlow = 0;
            seekTo(v, v.__ncAt, lastStep, t);
            waiting = true; continue;
          }
          /* Landed is not drawn: a picture that arrived after this turn's draw
             began is on the element and not on the canvas. One more draw. */
          if (v.__ncFrameReady && !v.seeking && drawN && v.__ncPlayed && v.__ncLandedAt >= drawN) { waiting = true; continue; }
          if (v.__ncFrameReady && !v.seeking && v.readyState >= 2) {
            /* It proved otherwise: it is worth waiting for again. */
            v.__ncSeekAt = 0; v.__ncCounted = 0; v.__ncSlow = 0; v.__ncHolds = 0; continue;
          }
          if (!v.__ncSeekAt) continue;
          // Paused detached video can complete a seek without a compositor callback.
          if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - v.__ncSought) < 0.002) {
            landed(v); waiting = true; continue;
          }              /* not waiting on this one */
          /* GIVING UP ON A FRAME IS NOT GIVING UP ON THE SEEK.
             __ncSeekAt is deliberately left where it is. It is already older
             than the cap, so every later frame passes this test instantly
             instead of waiting again — one clip costs one WAIT_CAP_MS for
             the whole of a stall, not one per frame. Clearing it here is
             what made a slow seek cost 2.5 seconds thirty times over and
             turned a twelve-second export into one hundred and seventy-six.
             And because advanceSources leaves a pending seek alone, the seek
             that is still in flight now gets the time it needs to land. */
          /* The first frame a source misses gets the full wait. If it goes on
             missing them — the run of frames past the end of a file — each
             one after that gets a short wait, or a clip that ends half a
             second after its video does would cost a minute of standing
             still. A seek that lands puts the full wait back. */
          if (t - v.__ncSeekAt >= (v.__ncHolds ? 400 : SEEK_HOLD_MS)) {
            v.__ncHolds = (v.__ncHolds || 0) + 1;
            /* THIS FRAME IS TAKEN WITHOUT IT, AND THE EXPORT CARRIES ON.
               For a while this failed the whole export instead ("Video
               source did not deliver a frame in time"), on the reasoning
               that a late frame is a wrong frame. But the commonest seek
               that never lands is one at the very end of a file — past its
               last video frame — and failing there throws away a video that
               is finished in every way that matters, and starts it again.
               A held picture for one frame is the smaller harm, and it is
               counted so it can be seen afterwards. The seek is released
               so the next frame may ask again from where the export is. */
            capped++; held++;
            v.__ncSeekAt = 0; v.__ncIssuedAt = 0; v.__ncCounted = 0;
            continue;
          }
          waiting = true;
        }
      } catch (e) { return true; }
      return !waiting;
    }

    /* One capture per animation frame, AFTER the bundle has drawn. rAF
       callbacks run in the order they were registered, and this one is
       registered from inside a callback, so it lands after the draw that the
       loop scheduled for the same frame. */
    /* HOW FAST CAN THIS MACHINE ACTUALLY DRAW?
       Asked for after the first version shipped: "a 30 fps export takes
       15min ~that is very bad school gonna reject me". It did, and the
       reason is arithmetic: rendering is as fast as the machine draws, so a
       renderer managing 7 frames a second needs four seconds of work for
       every second of 30fps video.

       Taking four times the clip's length is not a trade worth making for
       somebody with a lesson to hand in. So before any frame is kept, the
       loop is watched for WARMUP_MS to see what it really sustains, and the
       output frame rate is set to something the machine can hit. The file is
       still perfectly evenly spaced — every frame exactly 1/fps apart, which
       is the whole point of this file — it just has fewer of them, and it
       finishes in about the length of the clip instead of four times it.

       Measured here: a clean project draws about 25/s, one effect takes it
       to about 12/s. Those land on 24fps and 20fps respectively rather than
       on 2.5x the wall time.

       The warm-up draws the same timeline position over and over, because
       the virtual clock does not advance until frames are being kept. That
       flatters the renderer slightly — no seeking between positions — so the
       measurement is multiplied by 0.9 before it is believed.

       It never goes ABOVE what was asked for, and never below FPS_FLOOR:
       past a certain point choppiness is worse than waiting, and somebody
       who would rather wait can still export at a smaller size. */
    function chooseFps(drawsPerSecond) {
      /* 1.4, not 1.0: the render is allowed to take forty per cent longer
         than the clip in exchange for keeping the frame rate that was asked
         for. A machine drawing 25/s keeps 30fps and finishes in about 1.2x
         the clip's length, which is a trade worth making; one drawing 8/s
         drops to 12fps rather than spending four times the length on
         smoothness nobody asked to wait for. */
      var usable = drawsPerSecond * 1.4;
      for (var i = 0; i < FPS_STEPS.length; i++) {
        var step = FPS_STEPS[i];
        if (step > fps) continue;                /* never more than asked for */
        if (step <= usable) return step;
      }
      return Math.max(FPS_FLOOR, Math.min(fps, FPS_STEPS[FPS_STEPS.length - 1]));
    }

    function pump() {
      if (stopped) return;
      rafId = requestAnimationFrame(function () {
        rafId = 0;
        if (stopped) return;
        tickWait();

        if (!warm.done) {
          /* MEASURE THE WORK THE EXPORT ACTUALLY DOES, NOT A FRACTION OF IT.
             ---------------------------------------------------------------
             This counted one rAF tick as one "draw" while the timeline stood
             still — so it measured the compositor redrawing ONE position over
             and over, with no seek between frames. The note above called that
             flattering "slightly". Measured against what the same project
             then sustained: 18.6 draws a second here, 0.4 captured frames a
             second in the export. Not slightly — forty-five times.
             Seeking IS the cost, so the warm-up now runs the real cycle:
             a tick only counts when sourcesReady() says a frame could have
             been kept, and the sources are wound on after it, exactly as the
             capture loop below does. The bundle's own drift correction pulls
             them back whenever they get more than 0.25s from the (frozen)
             playhead, so they stay near the start instead of running away. */
          /* THE WARM-UP NO LONGER WINDS THE SOURCES ON, AND MUST NOT.
             It did, for one release, to measure a rate that was then used to
             choose a frame rate. The frame rate is not chosen any more — what
             was asked for is what is written — so the measurement decides
             nothing, and winding the sources on while the playhead stood
             still left every clip up to a quarter of a second from where the
             bundle wanted it: close enough that the bundle's own correction
             (which only acts past 0.25s) never put it back, and the whole
             export then ran that far out.
             What the warm-up is for now is letting every source get ready —
             its decoder opened and its first frame in hand — before frame
             zero is taken. sourcesReady() does that work as it is asked. */
          var warmFor = WAIT_NOW() - warm.from;
          var warmReady = sourcesReady();
          warm.draws++;
          if (warmFor >= WARM_MAX_MS || (warmFor >= WARMUP_MS && warmReady)) {
            warm.done = true;
            var rate = warm.draws * 1000 / Math.max(1, realNow.call(performance) - started);
            var picked = asked; // Rendering speed must never lower output FPS.
            if (picked !== fps) {
              fps = picked;
              if (api.__onFpsChange) { try { api.__onFpsChange(picked, rate); } catch (e) {} }
            }
            api.__measured = { drawsPerSecond: Math.round(rate * 10) / 10, fps: fps };
            /* Kept on the module so an export can be looked at afterwards —
               by a test, or by somebody asking why their file is 24fps. */
            window.NC_EXPORT_OFFLINE.last = {
              drawsPerSecond: api.__measured.drawsPerSecond, fps: fps, asked: asked,
              safe: safeMode, softEncoder: softEncoder || '',
              get held() { return held; }, get short() { return api.__short || 0; }, get frames() { return frames; },
              get audio() { return api.__audio || (audioPack ? { codec: audioPack.codec } : null); },
              /* Filled in as the export runs — read it afterwards. */
              get forcedFrames() { return capped; },
              get timing() { return { total: Math.round(REAL_NOW() - tm.t0), frame: Math.round(tm.frame), source: Math.round(tm.source),
                                      encoder: Math.round(tm.encoder), paused: Math.round(tm.paused) }; },
              size: canvas.width + 'x' + canvas.height,
              get skippedDraws() { return skipped; }, get skippedPreview() { return pvSkipped; }, get video() { return videoMade; },
              /* How many sources were decoded directly and how many had to
                 be seeked — the first thing to look at when an export is
                 slow, because a seeked source is the slow one. */
              get decoded() { return decStats.decoded; },
              get seeked() { return decStats.seeked; },
              /* What the page held at once: of the file, and of the sound while
                 it was being mixed (see A LONG FILE and THE SOUND, IN PIECES). */
              get streamed() { return memStats.streamed; }, get fileHeld() { return memStats.fileHeld; },
              get soundPiece() { return memStats.soundPiece; }
            };
            if (!build()) { failExport(new Error('Could not initialize video encoder')); return; }

            /* PLACE THE SOURCES BEFORE THE FIRST FRAME IS TAKEN.
               Capture happens above the advanceSources call below, so frame
               zero is whatever the bundle last drew — and for a clip whose
               start has been trimmed that is sourceStart exactly. Every seek
               this file issues is deliberately nudged off a frame
               boundary, because a seek landing on one may resolve either side;
               frame zero was the one frame that never got that nudge, so it
               resolved low and the file opened on the frame BEFORE the cut.
               Measured end to end: a clip trimmed to source frames 15..27
               exported 14,16,16,17,...,26 — one bad frame, the first.

               The nudge is delivered by advanceSources itself rather than by
               writing currentTime here. An earlier attempt did write it
               directly and the export stopped finishing at all: raw writes
               skip this file's seek bookkeeping, so sourcesReady() waited for
               a frame that nothing had registered as pending. Seeding __ncWant
               one step back makes the normal path compute exactly one step
               forward, nudge included, and register the seek as it always
               does. The accumulator is left where a first capture expects it,
               so nothing double-advances. */
            try {
              var pre = sources();
              for (var pi = 0; pi < pre.length; pi++) {
                /* One frame back AT THE CLIP'S SPEED, because the advance
                   that follows winds it on by step * rate. Stepping back a
                   plain 1/fps opened a slowed or sped-up clip off its start. */
                pre[pi].__ncWant = pre[pi].currentTime - (pre[pi].playbackRate || 1) / fps;
              }
              advanceSources(1 / fps);
            } catch (e) { /* a source that will not seek is the loop's problem */ }
          }
          pump();
          return;
        }

        /* AN ENCODER THAT HAS STOPPED IS FOUND OUT NOW, NOT AT THE END.
           It reports through its error callback and closes; everything
           after that would be drawn and thrown away. Stopping here lets the
           next attempt start minutes sooner. */
        if (!ok) { failExport(new Error(encWhy || 'the video encoder stopped')); return; }
        /* AND AN EXPORT THAT IS GOING NOWHERE IS STOPPED TOO.
           Every wait in this file has its own limit, and a wait nobody
           thought of has none: it would sit at the same percentage for ever
           with the tab doing nothing. Counted in the time this loop was
           actually running — a gap of more than a second between two turns
           means the tab was not being served (asleep, or frozen by the
           browser), and that time is nobody's fault. */
        var tickAt = REAL_NOW();
        var turnMs = lastTick ? Math.min(1000, tickAt - lastTick) : 0;
        if (lastTick && !paused) idleMs += Math.min(100, tickAt - lastTick);   /* as WAIT_NOW counts */
        lastTick = tickAt;
        if (idleMs > STALL_FAIL_MS) {
          failExport(new Error('no frame could be made for ' + Math.round(STALL_FAIL_MS / 1000) + ' seconds'));
          return;
        }
        var encBusy = encoder.encodeQueueSize >= 8;
        /* While the encoder is full nothing can be taken, so nothing needs
           drawing: __ncSkipDraw (at the end of this file) is told, and stops
           the bundle redrawing the frame until there is room again. The
           first turn after that has a stale canvas — `stale` — so it is not
           taken from; the bundle draws on the next turn and that one is. */
        encFull = encBusy && !paused;
        var take = !paused && !encBusy && sourcesReady();
        /* Ready, but the canvas is a skipped one: ask for a real draw (the
           bundle makes it at the top of the next turn) and take that. */
        if (take && stale) { forceDraw = true; take = false; }
        if (take) tm.frame += turnMs; else if (paused) tm.paused += turnMs; else if (encBusy || stale) tm.encoder += turnMs; else tm.source += turnMs;
        if (take) {
          idleMs = 0;
          try {
            var frame = new VideoFrame(canvas, {
              timestamp: Math.round(frames * 1e6 / fps),
              duration: Math.round(1e6 / fps)
            });
            if (flash) flash.add(canvas, frames / fps);
            encoder.encode(frame, { keyFrame: frames % Math.max(1, Math.round(fps * KEY_EVERY_S)) === 0 });
            frame.close();
            frames++;
            /* Wind the sources on by exactly the amount the clock just
               moved, so the next draw finds them where it expects. */
            advanceSources(1 / fps);
          } catch (e) { failExport(e); return; }
        }
        pump();
      });
    }

    function failExport(error) {
      stopped = true;
      closeDecoders();
      if (rafId) cancelAnimationFrame(rafId);
      try { performance.now = realNow; } catch (e) {}
      window.__ncOfflineExport = false;
      try { if (encoder && encoder.state !== 'closed') encoder.close(); } catch (e) {}
      api.__exportError = String((error && error.message) || error);
      window.NC_EXPORT_OFFLINE.last = { error: api.__exportError, attempt: window.__ncExportAttempt || 0,
                                        frames: frames, safe: safeMode };
      try { (window.NC_EXPORT_OFFLINE.problems = window.NC_EXPORT_OFFLINE.problems || []).push(
        { at: Date.now(), attempt: window.__ncExportAttempt || 0, frames: frames, why: api.__exportError }); } catch (e) {}
      try { console.warn('[NovaClip] export: the fast path stopped after ' + frames + ' frames — ' + api.__exportError); } catch (e) {}
      try { if (api.onerror) api.onerror({ error: error }); } catch (e) {}
      // The bundle also awaits stop; release it even when no file can be made.
      try { if (api.onstop) api.onstop({}); } catch (e) { console.error(e); }
    }

    /* THE LAST STEP MUST NOT THROW AWAY A FINISHED RENDER.
       Reported as "when it reaches 100 percent it starts again from 0". That
       is this function failing, and the retry in editor.html doing what it
       was written to do — but the retry is the wrong answer when every
       frame has already been drawn and encoded.

       flush() is where an encoder that has been quietly struggling finally
       says so, and on some hardware encoders it rejects, or never answers,
       even though every chunk has already been handed over. So it is given
       a time limit and its refusal is weighed rather than obeyed: if the
       muxer has taken a chunk for every frame, the file is complete and it
       is closed and handed over. Only when frames are genuinely missing is
       it a failure — and then the reason says how many. */
    function flushed() {
      return new Promise(function (resolve) {
        var done = false, fin = function (why) { if (done) return; done = true; clearTimeout(t); resolve(why || ''); };
        var t = setTimeout(function () { fin('the video encoder did not finish flushing'); }, FLUSH_MS);
        try {
          if (!encoder || encoder.state !== 'configured') return fin(encWhy || 'the video encoder had already stopped');
          encoder.flush().then(function () { fin(''); },
                               function (e) { fin('the video encoder failed while finishing: ' + ((e && e.message) || e)); });
        } catch (e) { fin('the video encoder failed while finishing: ' + ((e && e.message) || e)); }
      });
    }
    function finish() {
      var seconds = frames / fps;
      return flushed().then(function (why) {
        /* Fewer chunks than frames after a CLEAN flush is the encoder's rate
           control dropping frames, which some hardware does when it is fed
           faster than real time. The file is whole and plays; the player
           holds the frame before each gap. That is not worth starting again
           for — it is noted. A flush that FAILED is different: then frames
           are missing off the end, and how many decides it. */
        var short = frames - written;
        if (why && short > Math.max(2, Math.round(frames * 0.02))) {
          var e = new Error((why || encWhy || 'the video encoder lost frames') +
                            ' (' + written + ' of ' + frames + ' frames written)');
          e.__ncEncoder = true;
          throw e;
        }
        api.__short = short;
        /* Complete, whatever flush had to say about it. */
        if (why || !ok) { try { console.warn('[NovaClip] export: ' + (why || encWhy) + ' — but every frame was already written, so the file is kept.'); } catch (x) {} }
        ok = true;
        if (audioPack) {
          soundUpTo(seconds * 1e6 + 1);                 /* no further: the picture can be shorter than the timeline */
          api.__audio = { codec: audioPack.codec, packets: audioPut };
        }
        muxer.finalize();
        if (sink) memStats.fileHeld = sink.peak;
        /* KEY EVENTS FOR ANALYTICS. Four moments say whether the site works for
           people, not just whether they visit: an account made, an export finished,
           a checkout started, a payment done. gtag only exists on pages that carry the
           Analytics tag, only measures on novaclip.org, and sends nothing until the
           visitor has said yes to counting, so this is a no-op everywhere else. */
        try {
          if (typeof window.gtag === 'function') window.gtag('event', 'export_done', {
            format: webm ? 'webm' : 'mp4', video_seconds: Math.round(seconds), height: h
          });
        } catch (x) {}
        return webm ? new Blob(muxer.parts, { type: 'video/webm' })
                    : sink ? sink.finish('video/mp4')
                    : new Blob([target.buffer], { type: 'video/mp4' });
      });
    }

    api = {
      get state() { return stopped ? 'inactive' : (paused ? 'paused' : 'recording'); },
      mimeType: webm ? 'video/webm;codecs=' + (video.kind === 'vp8' ? 'vp8' : 'vp9') : 'video/mp4;codecs=' + avcFor(w, h),
      videoBitsPerSecond: bps,
      ondataavailable: null,
      onstop: null,
      onerror: null,
      start: function () {
        known = []; held = 0; // Never inherit detached sources from earlier exports.
        encFull = stale = forceDraw = false; skipCanvas = null;
        decStats.decoded = 0; decStats.seeked = 0;
        started = realNow.call(performance);
        baseReal = started;
        warm.until = started + WARMUP_MS;
        waitLast = 0; warm.from = WAIT_NOW(); drawN = 0;
        markActive();
        window.__ncOfflineExport = true;
        /* The virtual clock is installed from the first moment, so the
           timeline does not advance during the warm-up: the loop redraws the
           same position and the measurement costs no footage. */
        try { performance.now = virtualNow; } catch (e) {}
        pump();
      },
      pause: function () { paused = true; },
      resume: function () { paused = false; },
      requestData: function () {},
      stop: function () {
        if (stopped) return;
        stopped = true;
        if (rafId) cancelAnimationFrame(rafId);
        try { performance.now = realNow; } catch (e) {}
        window.__ncOfflineExport = false;
        closeDecoders();
        if (!encoder) {                    /* stopped inside the warm-up */
          try { window.NC_EXPORT_OFFLINE.last = { error: 'stopped during warm-up' }; } catch (e) {}
          failExport(new Error('Export stopped before encoding began'));
          return;
        }
        var finalTimer = setTimeout(function () { finalizing = false; failExport(new Error('Video finalization timed out')); }, 180000);
        var finalizing = true;
        finish().then(function (blob) {
          clearTimeout(finalTimer);
          if (!finalizing) return;
          finalizing = false;
          if (!blob || !blob.size) {
            failExport(new Error(encWhy || 'the encoder produced no video')); return;
          }
          try { encoder.close(); } catch (e) {}
          try { if (api.ondataavailable) api.ondataavailable({ data: blob }); } catch (e) { console.error(e); }
          try { if (api.onstop) api.onstop({}); } catch (e) { console.error(e); }
        }, function (e) {
          try { window.NC_EXPORT_OFFLINE.last = { error: String((e && e.message) || e) }; } catch (x) {}
          clearTimeout(finalTimer);
          if (finalizing) { finalizing = false; failExport(e instanceof Error ? e : new Error(String(e))); }
        });
      },
      addEventListener: function (type, fn) {
        if (type === 'dataavailable') api.ondataavailable = fn;
        else if (type === 'stop') api.onstop = fn;
        else if (type === 'error') api.onerror = fn;
      },
      removeEventListener: function () {},
      /* For the test harness, and for anyone wondering which path ran. */
      __offline: true,
      __frames: function () { return frames; }
    };
    return api;
  }

  /* ==========================================================================
     TAKING OVER FROM export-fix.js
     ========================================================================== */
  var waited = 0;
  (function wrap() {
    var prev = window.__ncPickRecorder;
    if (typeof prev !== 'function') {
      if (++waited > 200) return;            /* export-fix.js never loaded */
      return setTimeout(wrap, 100);
    }
    if (prev.__offlineWrapped) return;

    /* WHY THE FAST PATH DID NOT RUN.
       Every return below hands the export back to the real-time recorder,
       and until now it did so in silence — so "my export is choppy" had no
       way of being told apart from "my export never used this file at all",
       which is exactly the hour I lost chasing the wrong one of those. The
       reason is recorded where the frame rate already is. */
    /* A live recording is measured as it is drawn, against the ordinary clock. */
    function watchLive(stream, got) {
      var rec = got && got.recorder, cv = canvasFor.get(stream), t0 = REAL_NOW();
      if (!flash || !rec || !cv) return;
      (function look() {
        if (REAL_NOW() - t0 > 7.2e6 || (rec.state === 'inactive' && REAL_NOW() - t0 > 30000) || rec.__ncDone) return;
        if (rec.state === 'recording') flash.add(cv, (REAL_NOW() - t0) / 1000);
        requestAnimationFrame(look);
      })();
      try { rec.addEventListener('stop', function () { rec.__ncDone = true; }); } catch (e) {}
    }
    function fellBack(why) {
      try { window.NC_EXPORT_OFFLINE.last = { path: 'real-time', why: why }; } catch (e) {}
    }

    var wrapped = function (stream, format, codec, bps) {
      var fallback = function (why) {
        fellBack(why || 'unknown');
        return Promise.resolve(prev(stream, format, codec, bps)).then(function (got) { try { watchLive(stream, got); } catch (e) {} return got; });
      };
      /* Every attempt starts its own count: the file is the last one's. */
      flash = window.NC_FLASH ? NC_FLASH.meter() : null;
      try {
        /* Per export: a project can gain or lose sound between two of them. */
        realAudio = null; decoded = {}; unread = {};
        /* WHICH ATTEMPT THIS IS. The bundle runs an export up to three
           times: as normal, then in safe mode, then recorded live. The
           third is not this file's to make. */
        var attempt = window.__ncExportAttempt || 0;
        /* A DEVICE THAT NEEDED SAFE MODE STARTS IN IT. Without this, a laptop
           whose hardware encoder fails renders every video twice for ever:
           once to find out again, once properly. editor.html notes it when a
           safe-mode attempt succeeds after a fast one failed; it is tried
           fast again after a fortnight, because a browser update is the
           usual cure. */
        safeMode = attempt === 1 || rememberedSafe();
        if (attempt >= 2) return fallback('the fast path stopped twice on this project, so it is being recorded live');
        if (!haveBits()) {
          return fallback('this browser has no VideoEncoder/VideoFrame, or mp4-muxer did not load');
        }
        /* WebM USED TO STOP HERE: "this path only writes MP4", and back to
           the live recorder it went. It has a writer of its own now (WEBM,
           above). Two cases still go back. Safe mode is a software H.264
           encoder, and H.264 inside a .webm is not a WebM. And AV1 needs a
           codec record this writer does not make. Both are rare, and both
           still get a file — just the slow way, as before. */
        var isWebm = String(format || '').toLowerCase().indexOf('webm') === 0;
        if (isWebm && safeMode) {
          return fallback('safe mode writes H.264, which a WebM cannot hold, so this one is recorded live');
        }
        if (isWebm && wantVideo() === 'av1') {
          return fallback('AV1 in a WebM is recorded live');
        }
        var canvas = canvasFor.get(stream);
        if (!canvas || !canvas.width || !canvas.height) {
          return fallback('the canvas behind the recording stream could not be identified' +
                          ' (captureStream was called before this file patched it)');
        }

        var st = state();
        var fps = (st && st.exportSettings && st.exportSettings.fps) ||
                  (st && st.settings && st.settings.fps) || FPS_FALLBACK;
        var rate = Math.max(1, Number(bps) || 8e6);

        /* CAN THIS MACHINE WRITE THE SOUND? Decided here, before anything
           is built, because the answer changes whether this path may run at
           all. A project with sound exported on a browser with no AAC
           encoder has to go back to the old path: a laggy export with audio
           beats a smooth silent one, every time. A project with no sound in
           it does not care either way and gets a video-only file. */
        return hasRealAudio().then(function (wantsAudio) {
        /* The sound itself, encoded now — see prepareAudio. */
        var audioOk = wantsAudio ? prepareAudio(isWebm) : Promise.resolve({ none: true });

        var cw = canvas.width, chh = canvas.height;
        var vkind = isWebm ? 'vp9' : safeMode ? 'avc' : wantVideo(), vcodec = videoCodecFor(vkind, cw, chh, fps);
        /* VP9, and VP8 where there is no VP9 encoder — the same order the
           live recorder asks in. */
        var vp8 = function () {
          return VideoEncoder.isConfigSupported(encoderConfig('vp8', 'vp8', cw, chh, rate, fps))
            .then(function (r) { return r && r.supported ? { supported: true, kind: 'vp8', codec: 'vp8', instead: '' } : null; },
                  function () { return null; });
        };
        var h264 = function () {
          return VideoEncoder.isConfigSupported({ codec: avcFor(cw, chh), width: cw, height: chh, bitrate: rate, framerate: fps })
            .then(function (r) { return r && r.supported ? { supported: true, kind: 'avc', codec: avcFor(cw, chh), instead: vkind === 'avc' ? '' : vkind } : null; });
        };
        var videoOk = isWebm ? VideoEncoder.isConfigSupported(encoderConfig('vp9', vcodec, cw, chh, rate, fps))
              .then(function (r) { return r && r.supported ? { supported: true, kind: 'vp9', codec: vcodec, instead: '' } : vp8(); },
                    function () { return vp8(); })
          : vkind === 'avc' ? h264()
          : VideoEncoder.isConfigSupported(encoderConfig(vkind, vcodec, cw, chh, rate, fps))
              .then(function (r) { return r && r.supported ? { supported: true, kind: vkind, codec: vcodec, instead: '' } : h264(); },
                    function () { return h264(); });
        return Promise.all([
          videoOk,
          audioOk,
          /* Safe mode only: WHICH software H.264 encoder is there to ask
             for? Asking for High profile in software and getting "no" used
             to end the search — and safe mode then ran on the very hardware
             encoder it exists to avoid. The browser's own software encoder
             is often Baseline only, so the profiles are tried in turn and
             the first one it has is used. */
          !safeMode ? '' : softCodecFor(canvas.width, canvas.height, rate, fps)
        ]).then(function (both) {
          var sup = both[0], sound = both[1] || { none: true };
          if (!sup || !sup.supported) return fallback(isWebm ? 'neither VP9 nor VP8 at this size is encodable here' : 'H.264 at this size is not encodable here');
          if (sound.failed) {
            /* Said, because the live recording may not be able to play it either. */
            window.__ncExportSay((window.ncT || String)('The sound of this project could not be prepared here, so the video is being recorded live instead. Keep this tab open, and check that you can hear the sound in the finished file.') + (sound.unread ? ' (' + sound.unread + ')' : ''));
            return fallback('the project has sound and it could not be encoded here (' + sound.failed +
                            ') — a laggy export with audio beats a smooth silent one');
          }
          var rec = makeOffline(canvas, isWebm ? 'video/webm' : 'video/mp4', rate, fps, sound.pack || null,
                                function () {}, both[2], { kind: sup.kind, codec: sup.codec });
          if (!rec) return fallback('the offline recorder could not be built');
          videoMade = both[2] ? 'avc' : sup.kind;
          if (sup.instead && !safeMode) {
            try { window.__ncExportSay('This browser cannot make ' + VIDEO_NAME[sup.instead] + ' video, so this export is H.264 instead. H.264 plays everywhere.'); } catch (e) {}
          }
          if (isWebm) return { recorder: rec, mime: 'video/webm;codecs=' + sup.kind + (sound.pack ? ',opus' : ''), ext: 'webm', offline: true };
          return { recorder: rec, mime: 'video/mp4;codecs=' + (both[2] || sup.codec), ext: 'mp4', offline: true };
        });
        }).catch(function (e) {
          return fallback('checking the encoder threw: ' + ((e && e.message) || e));
        });
      } catch (e) { return fallback('setting up threw: ' + ((e && e.message) || e)); }
    };
    wrapped.__offlineWrapped = true;
    window.__ncPickRecorder = wrapped;
  }());

  /* SAID WHERE IT STAYS SAID. The retry in editor.html announced itself with
     a toast, which is gone in four seconds — and the person watching an
     export restart is the one person who needs to read why. Reported as "it
     starts again from 0" with no reason attached, because the reason had
     already faded. This stays until it is closed, and can be copied. */
  window.__ncExportSay = function (text) {
    try {
      var b = document.getElementById('ncexpsay');
      if (!b) {
        b = document.createElement('div');
        b.id = 'ncexpsay';
        b.setAttribute('role', 'status');
        b.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483000;' +
          'max-width:min(680px,calc(100vw - 24px));box-sizing:border-box;padding:12px 14px;border-radius:14px;' +
          'background:#1B1F2E;color:#F1F4FA;border:1px solid #FFB020;box-shadow:0 14px 40px rgba(0,0,0,.45);' +
          'font:500 13px/1.45 Inter,system-ui,sans-serif;display:flex;gap:10px;align-items:flex-start';
        var t = document.createElement('div'); t.className = 't'; t.style.cssText = 'flex:1;min-width:0;overflow-wrap:anywhere';
        var copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Copy';
        var x = document.createElement('button'); x.type = 'button'; x.textContent = '\u00D7'; x.setAttribute('aria-label', 'Close');
        [copy, x].forEach(function (k) {
          k.style.cssText = 'flex:none;cursor:pointer;border-radius:8px;border:1px solid rgba(255,255,255,.3);background:transparent;' +
            'color:inherit;font:700 12px/1 system-ui;padding:6px 9px';
        });
        copy.onclick = function () {
          try { navigator.clipboard.writeText(t.textContent); copy.textContent = 'Copied'; } catch (e) {}
        };
        x.onclick = function () { if (b.parentNode) b.parentNode.removeChild(b); };
        b.appendChild(t); b.appendChild(copy); b.appendChild(x);
        document.body.appendChild(b);
      }
      b.querySelector('.t').textContent = text;
    } catch (e) { try { if (window.toast) window.toast(text); } catch (x) {} }
  };

  /* WHAT HAPPENED, WRITTEN INTO THE FILE ITSELF.
     The export that goes wrong goes wrong on somebody's own laptop, where
     nothing here can see it, and what comes back is the video. Several
     uploads of a bad export said "it is still bad" and could say no more.
     So the file now carries a short note: which path made it, and every
     reason a faster path stopped on the way. It is a 'free' box on the end
     of the MP4 — players skip it by definition, and re-uploading to a video
     site drops it.
     It says how the export ran. It does not say who made it: no name, no
     account, no address. The browser and core count go in only on a device
     in owner mode, because that is the one device whose owner is the person
     reading these. privacy.html says the same. */
  var BUILD = 'v267';
  /* How much there was to draw — counts only, nothing of what it is. */
  function projectShape() {
    try {
      var st = window.__ncStore.getState(), c = st.clips || [];
      var has = function (f) { return c.filter(f).length; };
      return { clips: c.length, video: has(function (x) { return x.kind === 'video'; }), text: has(function (x) { return x.kind === 'text'; }),
               fx: has(function (x) { var e = x.effects || {}; for (var k in e) if (e[k] > 0) return true; return false; }),
               moves: has(function (x) { var k = x.keyframes || {}; for (var p in k) if (k[p] && k[p].length) return true; return false; }),
               d3: has(function (x) { return window.NC_PLANE && window.NC_PLANE.has(x); }),
               speed: has(function (x) { return x.speed && x.speed.rate && x.speed.rate !== 1; }) };
    } catch (e) { return undefined; }
  }
  /* A slow export says so, and says which part was slow, in words that can be
     copied. "Slow" is more than two and a half times the length of the video
     and more than half a minute — below that nobody is waiting. */
  function clock(ms) { var s = Math.round(ms / 1000); return s < 90 ? s + ' seconds' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; }
  function tellIfSlow(note) {
    var t = note.ms; if (!t || !note.frames || !note.fps) return;
    var video = note.frames / note.fps * 1000;
    if (t.total < 30000 || t.total < video * 2.5) return;
    var parts = [['taking and drawing the frames', t.frame], ['waiting for the video file to hand over each picture', t.source],
                 ['waiting for the video encoder', t.encoder]].sort(function (a, b) { return b[1] - a[1]; });
    var hint = parts[0][1] === t.source ? (note.seeked ? ' The video had to be stepped through the slow way (' + note.seeked + ' file' + (note.seeked > 1 ? 's' : '') + ').' : '')
             : parts[0][1] === t.encoder ? (note.softEncoder ? ' It was using the software encoder (safe mode).' : '')
             : (note.made && (note.made.d3 || note.made.fx) ? ' This project has ' + (note.made.fx || 0) + ' clip(s) with effects and ' + (note.made.d3 || 0) + ' in 3D.' : '');
    window.__ncExportSay('Your video is finished, but that export was slow: ' + clock(t.total) + ' for ' + clock(video) + ' of video. Most of it (' +
      clock(parts[0][1]) + ') went on ' + parts[0][0] + '.' + hint + ' Press Copy and send this if you want it looked at. [' + JSON.stringify(note) + ']');
  }

  /* THE FLASHING IN THE FINISHED VIDEO, said after the slow-export note so that
     it is the one left on the screen. The file is still theirs. */
  var flash = null;
  function tellFlash() {
    var r = flash && flash.result(); if (!r) return;
    window.NC_EXPORT_OFFLINE.flash = r;
    if (!r.over) return;
    var at = Math.floor(r.at / 60) + ':' + String(Math.floor(r.at % 60)).padStart(2, '0');
    var T = window.ncT || function (x) { return x; };
    window.__ncExportSay(T('Before you post this: it flashes fast, and that can cause a seizure in somebody with photosensitive epilepsy.') + ' ' +
      T('More than 3 flashes in a second is over the safe limit.') + ' ' + T('Where it starts:') + ' ' + at + '. ' +
      T('Take out a flashing effect there, or slow the cuts down, and export again.'));
  }

  window.__ncStamp = function (blob) {
    try { tellFlash(); } catch (e) {}
    try {
      if (!blob || !/mp4/i.test(String(blob.type || ''))) return blob;
      var L = window.NC_EXPORT_OFFLINE.last || {}, since = window.__ncExportRunAt || 0;
      var note = { nc: 'export-note', build: BUILD,
        path: L.path === 'real-time' ? 'live' : (L.safe ? 'safe' : 'fast'),
        liveBecause: L.path === 'real-time' ? L.why : undefined,
        stopped: (window.NC_EXPORT_OFFLINE.problems || []).filter(function (p) { return p.at >= since; })
                   .map(function (p) { return { attempt: p.attempt, frames: p.frames, why: p.why }; }),
        fps: L.fps, asked: L.asked, frames: L.frames, decoded: L.decoded, seeked: L.seeked,
        forced: L.forcedFrames, held: L.held, short: L.short, softEncoder: L.softEncoder, video: L.video,
        audio: L.audio ? (L.audio.codec + (L.audio.packets ? ':' + L.audio.packets : '')) : null,
        rememberedSafe: rememberedSafe(), size: L.size, ms: L.timing || undefined, made: projectShape() };
      try { if (!flash || !flash.result().over) tellIfSlow(note); } catch (e) {}
      var owner = false; try { owner = !!(window.ncIsOwner && window.ncIsOwner()); } catch (e) {}
      if (owner) { note.cores = navigator.hardwareConcurrency; note.ua = String(navigator.userAgent || '').slice(0, 160); }
      var text = new TextEncoder().encode('NOVACLIP-EXPORT-NOTE ' + JSON.stringify(note));
      var box = new Uint8Array(8 + text.length), dv = new DataView(box.buffer);
      dv.setUint32(0, box.length); box.set([0x66, 0x72, 0x65, 0x65], 4); box.set(text, 8);      /* 'free' */
      return new Blob([blob, box], { type: blob.type });
    } catch (e) { return blob; }
  };

  /* THE SAME FRAME IS NOT DRAWN TWICE.
     The bundle redraws the export canvas on every animation frame, whether or
     not the export has moved on. While the export waits — for a video to hand
     over its picture, or for the encoder to catch up — that is the SAME
     frame, at the same moment, drawn again and again. With nothing heavy on
     the timeline that is waste and no more. With something heavy on it, it is
     a trap: the redraw takes the whole frame, the decoder and the encoder
     (whose answers arrive on this same thread) cannot get in, so the wait
     gets longer, so there are more redraws. Measured, with the time counters
     above: a title with a long shadow, 27 frames in 63 seconds, 44 of them
     "waiting for the encoder"; an outlined video, 33 of 44 seconds "waiting
     for the video". Neither was waiting for anything except this.

     editor.html asks here before it draws, and four answers are "skip it":

       the export's canvas, while the encoder is full. Nothing will be taken
       from it until there is room, whatever is on it. (`stale` then makes
       the capture loop wait for one real draw before it takes anything.)

       the export's canvas, at the moment it last drew, with every video
       still showing the very picture it was showing when that draw began.
       Each decoded source numbers its pictures, so "the same pictures" is a
       list of numbers that either matches or does not — and it is this
       canvas's own list, because the preview draws the same sources and a
       picture the preview has taken is not one the export has. A source
       being stepped by seeking cannot say when its picture changed, so with
       one of those on the timeline this answer is never given — it gets the
       one below instead.

       the export's canvas, while a seek the export is waiting for has not
       landed. The frame cannot be taken until it has.

       the preview on the page, during an export, when the project and the
       playhead are what they were at its last draw. An export does not move
       the playhead, so the preview was being drawn in full, identically,
       beside every frame of the export — the same work twice. It is still
       drawn twice a second, so anything that arrives late (a picture that
       finishes loading) is on screen within half a second. */
  var skipCanvas = null, skipTime = NaN, skipSig = '', skipped = 0, encFull = false, stale = false, forceDraw = false;
  var videoMade = 'avc';        /* which codec the last fast export wrote */
  var pvCanvas = null, pvTime = NaN, pvW = 0, pvH = 0, pvClips = null, pvTracks = null, pvSet = null, pvAt = 0, pvSkipped = 0;
  window.__ncSkipDraw = function (ctx, time) {
    try {
      if (!window.__ncOfflineExport) { encFull = stale = forceDraw = false; return false; }
      var c = ctx && ctx.canvas;
      if (!c) return false;
      if (c.isConnected) {
        var st = window.__ncStore && window.__ncStore.getState(), now = REAL_NOW();
        if (st && c === pvCanvas && time === pvTime && c.width === pvW && c.height === pvH &&
            st.clips === pvClips && st.tracks === pvTracks && st.settings === pvSet && now - pvAt < 500) { pvSkipped++; return true; }
        pvCanvas = c; pvTime = time; pvW = c.width; pvH = c.height; pvAt = now;
        pvClips = st && st.clips; pvTracks = st && st.tracks; pvSet = st && st.settings;
        return false;
      }
      if (forceDraw) { drawN++; forceDraw = false; stale = false; skipCanvas = c; skipTime = time; skipSig = '!'; return false; }
      if (encFull && c === skipCanvas) { stale = true; skipped++; return true; }
      var all = sources(), sig = '', bySeek = false, seeking = false, now2 = WAIT_NOW();
      for (var i = 0; i < all.length; i++) {
        var v = all[i], d = v.__ncDec;
        if (!d) {
          if (v.__ncPlayed || v.__ncActive || v.__ncSeekAt) { bySeek = true; if ((v.seeking && v.__ncSeekAt) || (v.__ncAttaching && now2 - v.__ncAttachAt < DEC_ATTACH_MS)) seeking = true; }
          continue;
        }
        if (d.dead) { bySeek = true; continue; }
        sig += (d.shown ? d.gen : 'x') + ',';
      }
      if (bySeek) {
        /* Stepped by seeking: while a seek the export is waiting on is still
           in the air, this frame cannot be taken and the picture cannot be
           the right one. Once it lands, every turn draws, as it always did. */
        if (seeking && c === skipCanvas && time === skipTime) { stale = true; skipped++; return true; }
        drawN++; skipCanvas = c; skipTime = time; skipSig = '!'; stale = false; return false;
      }
      if (stale || c !== skipCanvas || time !== skipTime || sig !== skipSig) { drawN++; skipCanvas = c; skipTime = time; skipSig = sig; stale = false; return false; }
      skipped++;
      return true;
    } catch (e) { stale = false; forceDraw = false; return false; }
  };

  window.NC_EXPORT_OFFLINE = {
    available: haveBits,
    state: function () {
      return { bits: haveBits(), muxer: !!window.Mp4Muxer,
               encoder: typeof VideoEncoder === 'function',
               wrapped: !!(window.__ncPickRecorder && window.__ncPickRecorder.__offlineWrapped),
               active: !!window.__ncOfflineExport };
    },
    /* For the tests: the sound of the whole timeline mixed in one go (how it
       was done, and what the pieces are checked against), and in pieces. */
    _sound: { whole: renderAudio, rows: mixRows, piece: mixPiece, prepare: prepareAudio, PIECE: MIX_PIECE }
  };
})();
