/* ============================================================================
   NOVACLIP — BEATS
   ============================================================================
   The other half of why a teenager edits in CapCut: cutting to the music. Doing
   it by hand means playing a track, tapping a key forty times, and dragging
   every cut a frame or two until it stops feeling late. This finds the beats in
   the audio and does three things with them — marks them on the ruler, cuts the
   selected clip on every one, or spaces the clips evenly across them.

   HOW THE BEATS ARE FOUND

   A beat is a sudden increase in loudness, not loudness itself: a sustained
   chord is loud for two seconds and is not two hundred beats. So the loudness
   curve is differentiated, the increases are kept and the decreases thrown away
   (that is "spectral flux" done on energy rather than on bins — cruder than a
   proper onset detector and perfectly adequate for music with a drum in it),
   and a peak counts only if it stands above the local average of the half
   second either side of it. The local average matters: a quiet intro and a loud
   chorus have completely different absolute levels and one fixed threshold
   would find every beat in the chorus and none in the intro.

   WHERE THE BEATS ARE PUT

   The beats are found by decoding the whole asset, so they come out as
   positions in the FILE. The clip on the timeline is usually a window onto
   that file — trimmed at the front, maybe sped up — so a beat has to be mapped
   before it is placed: clip.start + (t - clip.sourceStart) / rate. Adding only
   clip.start, which is what this did until 2026-11-30, put every marker out by
   the length of whatever had been trimmed off the front. See place().

   WHAT IT WILL GET WRONG

   Music with no percussion — a piano ballad, strings, somebody talking over a
   pad — has no sharp increases to find, and this will either find nothing or
   find breaths. The panel says what it found and how confident the spacing is,
   so the answer is visible before forty cuts land on the timeline.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__ncBeats) return;
  window.__ncBeats = 1;

  var HOP = 0.01;              /* 10ms — finer than captions need, beats are sharp */
  var MIN_GAP = 0.16;          /* 375bpm; below this it is one beat heard twice */

  function store() { return window.__ncStore; }

  function decode(url) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error('no audio support'));
    return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var ctx = new AC();
      return window.ncDecodeSound(ctx, buf).then(function (a) { try { ctx.close(); } catch (e) {} return a; });
    });
  }

  function energy(audio) {
    var n = audio.numberOfChannels, rate = audio.sampleRate;
    var hop = Math.max(1, Math.round(rate * HOP));
    var out = new Float32Array(Math.floor(audio.length / hop));
    var chans = [];
    for (var c = 0; c < n; c++) chans.push(audio.getChannelData(c));
    for (var i = 0; i < out.length; i++) {
      var from = i * hop, to = from + hop, sum = 0;
      for (var j = from; j < to; j++) {
        var v = 0;
        for (var k = 0; k < n; k++) v += chans[k][j];
        sum += (v / n) * (v / n);
      }
      out[i] = Math.sqrt(sum / hop);
    }
    return out;
  }

  /* Onsets: where the loudness jumps, measured against the half second around
     it rather than against a number chosen in advance. */
  function onsets(env, sensitivity) {
    var flux = new Float32Array(env.length);
    for (var i = 1; i < env.length; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);

    var win = Math.round(0.5 / HOP);
    var lift = 1.6 - (sensitivity || 0.5) * 0.9;     /* 0 = picky, 1 = greedy */

    /* Every peak that clears the local threshold, kept with its height. */
    var cand = [];
    for (var x = 1; x < flux.length - 1; x++) {
      if (flux[x] <= flux[x - 1] || flux[x] < flux[x + 1]) continue;   /* local peak only */
      var a = Math.max(0, x - win), b = Math.min(flux.length - 1, x + win), sum = 0;
      for (var y = a; y <= b; y++) sum += flux[y];
      var avg = sum / (b - a + 1);
      if (flux[x] < avg * (1 + lift) + 1e-4) continue;
      cand.push({ t: x * HOP, v: flux[x] });
    }

    /* STRONGEST IN THE CLUSTER, NOT FIRST IN IT.
       This used to walk forwards and keep whichever peak it met first, then
       skip MIN_GAP past it. On a click track that is the same answer. On music
       it is not: a hi-hat or a guitar scratch a few hundredths before the kick
       is met first, so the beat is logged early and the next one is measured
       from the wrong place. The spacing wobbles, the tempo reads high, and the
       cuts land just ahead of the music — which is the thing this whole file
       exists to avoid, and it is also what "it feels late/early" means.

       Taking the tallest peak first and excluding MIN_GAP around it is what
       onset pickers do, and it is stable because the order no longer depends
       on where the scan happened to start. */
    cand.sort(function (p, q) { return q.v - p.v; });
    var kept = [], power = {};
    cand.forEach(function (c) {
      for (var i = 0; i < kept.length; i++) {
        if (Math.abs(kept[i] - c.t) < MIN_GAP) return;
      }
      kept.push(c.t); power[c.t.toFixed(3)] = c.v;
    });
    kept.sort(function (p, q) { return p - q; });

    var beats = [];
    for (var z = 0; z < kept.length; z++) beats.push(+kept[z].toFixed(3));
    beats.power = beats.map(function (t) { return power[t.toFixed(3)] || 0; });
    return beats;
  }

  /* How regular the spacing is, which is the honest way to say "is this music
     or is this somebody shuffling in a chair". */
  function tempo(beats) {
    if (beats.length < 4) return null;
    var gaps = [];
    for (var i = 1; i < beats.length; i++) gaps.push(beats[i] - beats[i - 1]);
    var sorted = gaps.slice().sort(function (a, b) { return a - b; });
    var med = sorted[Math.floor(sorted.length / 2)];
    if (!med || med < 0.1 || med > 2) return null;
    var close = gaps.filter(function (g) { return Math.abs(g - med) < med * 0.18; }).length;

    /* ONSETS ARE NOT THE TEMPO. A 120bpm track with a hat between the kicks
       has something happening every 0.25s, and reporting "240 bpm" to somebody
       who knows their song is 120 makes the whole panel look wrong. Tempo is
       folded into the range people actually count in, the same way every DJ
       app does it, and the raw onset rate is kept so the cut spacing can still
       use it. */
    var bpm = 60 / med;
    while (bpm > 180) bpm /= 2;
    while (bpm < 70) bpm *= 2;
    return { bpm: Math.round(bpm), onsetBpm: Math.round(60 / med),
             steady: close / gaps.length, gap: med, beat: 60 / bpm };
  }

  /* EVERY 2ND, 4TH OR 8TH BEAT OF THE SONG, not of the hits that were found. A
     drum fill is one hit more and a rest one hit less, and from there to the end
     of the song "once a bar" was a beat off. So the beat is followed through the
     song: from line to line by the length of a beat, onto the hit that is there
     when there is one, a little slower or faster when the song is. It starts
     where most of the hits, and the loudest, fall on a line. Without a steady
     beat it counts hits, as before. */
  function every(all, t, n) {
    var plain = all.filter(function (_, i) { return i % n === 0; });
    if (n < 2 || !t || !(t.steady >= 0.5)) return plain;
    var NEAR = Math.min(0.07, t.beat * 0.2), last = all[all.length - 1];
    function walk(from) {
      var lines = [], beat = t.beat, at = all[from], hits = 0, loud = 0, i = from, was = null;
      while (at <= last + NEAR) {
        while (i < all.length && all[i] < at - NEAR) i++;
        var best = -1;
        for (var k = i; k < all.length && all[k] <= at + NEAR; k++) if (best < 0 || Math.abs(all[k] - at) < Math.abs(all[best] - at)) best = k;
        if (best >= 0) {
          hits++; loud += (all.power && all.power[best]) || 0;
          if (was !== null) beat += 0.25 * Math.max(-0.1 * t.beat, Math.min(0.1 * t.beat, all[best] - was - beat));
          at = was = all[best];
        } else was = null;
        lines.push(at); at += beat;
      }
      return { lines: lines, hits: hits, loud: loud };
    }
    var win = null;
    for (var s = 0; s < all.length && all[s] < all[0] + 4 * t.beat - NEAR; s++) {
      var w = walk(s);
      /* the same beat, joined later: not a better one */
      if (win && w.lines.some(function (x) { return win.lines.some(function (y) { return Math.abs(x - y) < 1e-6; }); }) && w.hits <= win.hits) continue;
      if (!win || w.hits > win.hits * 1.1 || (w.hits > win.hits * 0.9 && w.loud > win.loud * 1.15)) win = w;
    }
    if (win.hits < win.lines.length * 0.4) return plain;
    return win.lines.filter(function (_, i) { return i % n === 0; }).map(function (x) { return +x.toFixed(3); });
  }

  /* ------------------------------------------------------------------- doing */
  function source() {
    var st = store() && store().getState();
    if (!st) return null;
    var byId = {};
    (st.assets || []).forEach(function (a) { byId[a.id] = a; });
    var sel = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    var audio = (st.clips || []).filter(function (c) {
      return c.assetId && c.kind === 'audio';
    }).sort(function (a, b) { return a.start - b.start; })[0];
    /* The beats come from the music, so an audio clip wins over the selection
       unless the selection is itself audio. */
    var pick = (sel && sel.kind === 'audio' && sel.assetId) ? sel : (audio || (sel && sel.assetId ? sel : null));
    if (!pick) return null;
    return { clip: pick, asset: byId[pick.assetId] || null };
  }

  function cutTarget() {
    var st = store().getState();
    var sel = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    if (sel && sel.kind === 'video') return sel;
    return (st.clips || []).filter(function (c) { return c.kind === 'video' && c.assetId; })
                           .sort(function (a, b) { return a.start - b.start; })[0] || null;
  }

  /* ------------------------------------------------ asset time is not timeline time
     THIS IS WHAT MADE THE BEATS LOOK RANDOM, and it was one line: the beats
     were found by decoding the whole asset, so they are positions in the FILE,
     and they were placed with the clip's start added and nothing else.

         was:  timeline = clip.start + t
         is:   timeline = clip.start + (t - clip.sourceStart) / rate

     Trimming the intro off a song is the normal thing to do, and the moment
     anybody did it every beat moved by the length of what they trimmed — a
     twelve second intro put every marker twelve seconds late, which is not a
     wrong beat, it is a different part of the song. Speed was missing too, so
     a sped-up clip drifted further out the longer it ran.

     Beats outside the clip's own window are dropped rather than placed. They
     are real beats in the file, but they belong to audio that is not on the
     timeline, and a marker in a stretch with no music is indistinguishable
     from a bug. */
  function rateOf(clip) {
    /* speed is a number in some places and {rate} in others, so both. */
    var s = clip && clip.speed;
    if (typeof s === 'number' && s > 0) return s;
    if (s && typeof s.rate === 'number' && s.rate > 0) return s.rate;
    return 1;
  }

  function toTimeline(clip, t) {
    return clip.start + (t - (clip.sourceStart || 0)) / rateOf(clip);
  }

  /* Asset-time beats -> timeline-time beats, keeping only the ones the clip
     actually shows. A frame of slack at each end so a beat sitting exactly on
     the boundary is not lost to floating point. */
  function place(clip, times) {
    var lo = clip.start - 0.001;
    var hi = clip.start + clip.duration + 0.001;
    var out = [];
    times.forEach(function (t) {
      var at = toTimeline(clip, t);
      if (at >= lo && at <= hi) out.push(+at.toFixed(3));
    });
    return out;
  }

  /* ONE UNDO FOR ONE PRESS. Forty beats used to be forty presses of Undo to
     take back — and for the cuts, the lane was closed up after the first one
     (editor-tidy.js pulls an adrift lane to the start), which moved every
     clip while the remaining beat times stayed where they were. Both go
     through editor-core.js's one-step wrapper when it is there. */
  function oneStep(fn) { return window.__ncOneStep ? window.__ncOneStep(fn) : fn(); }

  function mark(times) {
    var s = store();
    var made = 0;
    oneStep(function () {
      times.forEach(function (t) {
        var before = (s.getState().markers || []).length;
        s.getState().addMarker(+t.toFixed(3), 'Beat');
        if ((s.getState().markers || []).length > before) made++;
      });
    });
    return made;
  }

  /* Cutting walks the beats forwards and re-finds the clip each time, because
     a split replaces one clip with two and the second half is the thing the
     next cut belongs in. */
  function cut(times, clip) {
    var s = store();
    var id = clip.id, made = 0;
    oneStep(function () {
      times.forEach(function (at) {
        var st = s.getState();
        var target = st.clips.filter(function (c) {
          return (c.id === id || c.assetId === clip.assetId) && c.trackId === clip.trackId &&
                 at > c.start + 0.08 && at < c.start + c.duration - 0.08;
        })[0];
        if (!target) return;
        var before = st.clips.length;
        s.getState().splitClip(target.id, +at.toFixed(3));
        if (s.getState().clips.length > before) made++;
      });
    });
    return made;
  }

  /* --------------------------------------------------------------- the panel */
  function css() {
    if (document.getElementById('ncbeat-css')) return;
    var s = document.createElement('style');
    s.id = 'ncbeat-css';
    s.textContent = [
      '.ncbeat-btn{position:fixed;left:140px;bottom:62px;z-index:99970;border:0;cursor:pointer;',
        'border-radius:999px;padding:9px 15px;font:700 12.5px/1 "Segoe UI",system-ui,sans-serif;',
        'color:#04121a;background:linear-gradient(110deg,#B6FF3C,#00F0FF 70%);',
        'box-shadow:0 8px 24px rgba(0,0,0,.4)}',
      '.ncbeat-btn:hover{filter:brightness(1.08)}',
      '.ncbeat{position:fixed;left:140px;bottom:104px;width:320px;max-width:calc(100vw - 36px);',
        'z-index:99980;border-radius:16px;padding:15px 16px;background:#0F1220;color:#EAF2FF;',
        'border:1px solid rgba(182,255,60,.45);box-shadow:0 18px 60px rgba(0,0,0,.55);',
        'font:13px/1.5 "Segoe UI",system-ui,sans-serif}',
      '.ncbeat h4{margin:0 0 3px;font-size:15px;display:flex;align-items:center;gap:8px}',
      '.ncbeat p{margin:0 0 10px;color:#8b93a7;font-size:12px;line-height:1.5}',
      '.ncbeat label{display:block;margin:8px 0 4px;font-size:11px;color:#8b93a7;',
        'text-transform:uppercase;letter-spacing:.06em}',
      '.ncbeat input[type=range]{width:100%;accent-color:#B6FF3C}',
      '.ncbeat select{width:100%;box-sizing:border-box;border-radius:9px;padding:7px 9px;font:inherit;',
        'font-size:12.5px;background:rgba(255,255,255,.05);color:#EAF2FF;',
        'border:1px solid rgba(255,255,255,.16)}',
      '.ncbeat .row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}',
      '.ncbeat button.go{flex:1;min-width:120px;padding:10px 12px;border-radius:10px;border:0;cursor:pointer;',
        'font:inherit;font-size:12.5px;font-weight:700;color:#04121a;',
        'background:linear-gradient(110deg,#B6FF3C,#00F0FF 70%)}',
      '.ncbeat button.alt{flex:1;min-width:100px;padding:10px 12px;border-radius:10px;cursor:pointer;',
        'font:inherit;font-size:12.5px;background:rgba(255,255,255,.07);color:#EAF2FF;',
        'border:1px solid rgba(255,255,255,.16)}',
      '.ncbeat .x{margin-left:auto;background:none;border:0;color:#8b93a7;cursor:pointer;font-size:18px;padding:0 2px}',
      '.ncbeat .note{margin-top:10px;font-size:11.5px;line-height:1.5;color:#8b93a7}',
      '.ncbeat .note.ok{color:#B6FF3C}.ncbeat .note.warn{color:#FFB443}'
    ].join('');
    document.head.appendChild(s);
  }

  var panel = null, found = null;

  function close() { if (panel) { panel.remove(); panel = null; } }

  function open() {
    css();
    if (panel) { close(); return; }
    panel = document.createElement('div');
    panel.className = 'ncbeat';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Beats');
    panel.innerHTML =
      '<h4>Beats <button class="x" aria-label="Close">&times;</button></h4>' +
      '<p>Finds the beat in the music on the timeline. Mark them, or cut the video on every one.</p>' +
      '<label>How many beats to find</label>' +
      '<input type="range" class="sens" min="0" max="100" value="50">' +
      '<label>Use every</label>' +
      '<select class="every"><option value="1">beat</option>' +
      '<option value="2" selected>2nd beat</option>' +
      '<option value="4">4th beat — once a bar</option>' +
      '<option value="8">8th beat — once every two bars</option></select>' +
      '<div class="row"><button class="go find">Find the beats</button></div>' +
      '<div class="row"><button class="alt mark" disabled>Mark them</button>' +
      '<button class="alt cut" disabled>Cut on every beat</button></div>' +
      '<div class="row"><button class="alt clear">Clear markers</button>' +
      '<button class="alt undo">Undo</button></div>' +
      '<div class="note"></div>';
    document.body.appendChild(panel);

    var note = panel.querySelector('.note');
    function say(t, kind) { note.className = 'note' + (kind ? ' ' + kind : ''); note.textContent = t; }

    panel.querySelector('.x').onclick = close;
    panel.querySelector('.undo').onclick = function () {
      store().getState().undo();
      say('Put back.', 'ok');
    };
    panel.querySelector('.clear').onclick = function () {
      var st = store().getState();
      var n = (st.markers || []).length;
      oneStep(function () { (st.markers || []).slice().forEach(function (m) { store().getState().removeMarker(m.id); }); });
      say(n + ' markers cleared.', 'ok');
    };

    panel.querySelector('.find').onclick = function () {
      var src = source();
      if (!src || !src.asset || !src.asset.url) return say('Put the music on the timeline first.', 'warn');
      say('Listening…');
      var sens = parseInt(panel.querySelector('.sens').value, 10) / 100;
      decode(src.asset.url).then(function (audio) {
        var all = onsets(energy(audio), sens);
        var t = tempo(all);
        var nth = parseInt(panel.querySelector('.every').value, 10) || 1;
        /* Every onset is a cut every quarter of a second, which is not an edit,
           it is a strobe. Cutting on the bar is what people actually do. */
        var picked = every(all, t, nth);
        /* Mapped onto the timeline HERE, once, so everything downstream is
           already in timeline seconds and nobody has to remember to add an
           offset — which is the mistake this is fixing. */
        var times = place(src.clip, picked);
        found = { picked: picked, id: src.clip.id, asset: src.clip.assetId };
        panel.querySelector('.mark').disabled = !times.length;
        panel.querySelector('.cut').disabled = !times.length;
        if (!all.length) return say('No beats found. If the music has no drums in it, there is '
                                  + 'nothing sharp to find — try the slider further right.', 'warn');
        say(all.length + ' beats found' + (t ? ' · about ' + t.bpm + ' bpm, ' +
            Math.round(t.steady * 100) + '% evenly spaced' : ' · spacing is irregular') +
            ' · using ' + times.length +
            (times.length < picked.length
              ? ' (' + (picked.length - times.length) + ' fall outside this clip)' : '') +
            '.', 'ok');
      }).catch(function () {
        found = null;
        say('That file\'s audio could not be read in this browser.', 'warn');
      });
    };

    /* WHERE THE MUSIC IS NOW. The places were worked out once, when the beats
       were found; moving or trimming the music after that left the markers and
       the cuts at the old ones. */
    function timesNow() {
      if (!found) return null;
      var c = (store().getState().clips || []).filter(function (x) { return x.id === found.id && x.assetId === found.asset; })[0];
      if (!c) { say('That music is no longer on the timeline. Find the beats again.', 'warn'); return null; }
      return place(c, found.picked);
    }
    panel.querySelector('.mark').onclick = function () {
      var times = timesNow(); if (!times) return;
      say(mark(times) + ' markers on the ruler.', 'ok');
    };

    panel.querySelector('.cut').onclick = function () {
      var times = timesNow(); if (!times) return;
      var target = cutTarget();
      if (!target) return say('No video clip to cut.', 'warn');
      if (times.length > 80 &&
          !confirm('That is ' + times.length + ' cuts. Undo puts it back — carry on?')) return;
      say(cut(times, target) + ' cuts made.', 'ok');
    };
  }

  function button() {
    if (document.querySelector('.ncbeat-btn')) return;
    css();
    var b = document.createElement('button');
    b.className = 'ncbeat-btn';
    b.type = 'button';
    /* Bars rather than a quaver: this finds the beat in a waveform, and a
       level meter says that where a music note only says "audio". The label
       loses the ♪ because the icon IS the ♪ now — see i18n-ui.js, where the
       plain "Beats" key was added alongside the old "♪ Beats" one so the
       translation did not quietly stop matching. */
    b.innerHTML = '<svg class="ncpill-i" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3"/>' +
      '</svg><span>Beats</span>';
    b.title = 'Find the beat and cut to it';
    b.onclick = open;
    document.body.appendChild(b);
  }

  function boot() {
    var tries = 0;
    var t = setInterval(function () {
      if (window.__ncStore || tries++ > 60) { clearInterval(t); button(); }
    }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.NC_BEATS = { open: open, close: close, energy: energy, onsets: onsets, tempo: tempo, every: every };
})();
