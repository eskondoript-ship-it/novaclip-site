/* AI EDIT — carries out the plan instead of describing it.
 *
 * WHAT CHANGED AND WHY
 *
 * The Publish page asked the AI for an edit and printed a list: "0:03 Overlay a
 * bold title reading GREATEST PUSKAS GOAL EVER?". Good advice, and then the
 * person had to go and do all eight of them by hand. The AI planned; the human
 * edited. This file is the other half — it takes the same plan and performs it
 * on the timeline.
 *
 * HOW IT REACHES THE EDITOR
 *
 * editor.html is a bundled React app, so there is no source to add a feature
 * to. It does expose its state store as window.__ncStore, and that store's
 * actions are the entire editing API the app's own buttons use: addTextClip,
 * updateClipTransform, updateClipSpeed, setClipTransition, updateClipColor,
 * updateClipEffects, splitClip, updateClip. Driving those is not a side door —
 * it is the same door the toolbar goes through, which is why undo, autosave and
 * the preview all behave normally afterwards.
 *
 * WHAT IT WILL NOT PRETEND TO DO
 *
 * Of the sixteen tools the planner is allowed to name, nine can be carried out
 * from a description alone. The other seven cannot, and they are not failures —
 * they are steps that need a person:
 *
 *   - background music, sound effects and stickers need somebody to CHOOSE one.
 *     An AI picking the track is an AI picking your taste.
 *   - the Remove and Animate tools need you to point at the thing.
 *   - cutting and reordering need judgement about what is worth keeping, which
 *     is the one part of editing worth doing yourself.
 *
 * Those steps are handed back saying so, with the right tab already open. The
 * alternative — quietly doing nothing and reporting eight of eight applied —
 * is the kind of lie that makes a tool untrustworthy for everything else.
 */
(function () {
  'use strict';
  if (window.NC_AI_EDIT) return;

  var KEY = 'nc_ai_edit_plan';

  /* ---- THE CLIP ITSELF ---------------------------------------------------
     The reason "the AI editor doesn't edit". The plan crossed from the AI
     Editor page to the Editor and the VIDEO DID NOT: `file` was a local
     variable on the other page, so the timeline was empty when the plan
     arrived and the panel quite correctly said "import your clip first" —
     which reads as a feature that does nothing.

     A File cannot go in localStorage, so it goes in IndexedDB, which stores
     Blobs directly. One database, one store, one record, cleared as soon as it
     has been used: this is a hand-off between two pages, not a library. */
  var DB = 'novaclip-handoff', STORE = 'clip';

  function idb() {
    return new Promise(function (ok, no) {
      if (!window.indexedDB) return no(new Error('no IndexedDB'));
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
      };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
  }
  function putClip(file) {
    return idb().then(function (db) {
      return new Promise(function (ok, no) {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(file, 'video');
        tx.oncomplete = function () { db.close(); ok(true); };
        tx.onerror = function () { db.close(); no(tx.error); };
      });
    });
  }
  function getClip() {
    return idb().then(function (db) {
      return new Promise(function (ok) {
        var tx = db.transaction(STORE, 'readonly');
        var req = tx.objectStore(STORE).get('video');
        req.onsuccess = function () { db.close(); ok(req.result || null); };
        req.onerror = function () { db.close(); ok(null); };
      });
    }).catch(function () { return null; });
  }
  function dropClip() {
    return idb().then(function (db) {
      var tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete('video');
      tx.oncomplete = function () { db.close(); };
    }).catch(function () {});
  }

  /* Put the clip on the timeline exactly as an import would: an asset, then a
     clip made from it, through the store's own two actions. */
  function importClip(file, known) {
    return new Promise(function (done) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      v.preload = 'metadata';
      var settled = false;
      function go(dur, w, h) {
        if (settled) return; settled = true;
        dur = dur > 0 && isFinite(dur) ? dur : known > 0 ? +known : 0;
        if (!dur) { dur = 15; try { window.NC_CORE.say('The length of this video could not be read, so it was put on as 15 seconds. If it is longer, add it again from Media.', 9000); } catch (e) {} }
        var s = store();
        if (!s) return done(false);
        var st = s.getState();
        var track = st.tracks.filter(function (t) { return t.kind === 'video'; })[0];
        if (!track) return done(false);
        var id = 'asset_handoff_' + Date.now();
        st.addAssets([{ id: id, name: file.name || 'clip.mp4', kind: 'video', url: url,
                        duration: dur, width: w, height: h, thumbnail: '', createdAt: Date.now() }]);
        s.getState().addClipFromAsset(id, track.id, 0);
        done(true);
      }
      v.onloadedmetadata = function () {
        /* A recording made in a browser has no length in its header and reports
           Infinity until its end has been seen. Going past the end shows it
           (the AI Editor page does the same); it was written down as 15 seconds
           and the rest could not be reached. */
        function end() { go(v.duration, v.videoWidth || 1920, v.videoHeight || 1080); }
        if (isFinite(v.duration) && v.duration > 0) return end();
        v.ondurationchange = function () { if (isFinite(v.duration) && v.duration > 0) end(); };
        try { v.currentTime = 1e101; } catch (e) { end(); }
        setTimeout(end, 8000);
      };
      v.onerror = function () { if (!settled) { settled = true; done(false); } };
      setTimeout(function () { if (!v.videoWidth) go(0, 1920, 1080); }, 20000);
      v.src = url;
    });
  }

  /* ---- the plan, handed from one page to the other ---------------------- */
  /* meta is the title, description and tags the AI Editor page wrote — carried
     so the finished edit can be handed over ready to post rather than sending
     somebody back to another tab to copy three fields. */
  function stash(plan, about, file, meta, length) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        steps: plan, about: about || '', meta: meta || null,
        clip: file ? { name: file.name, size: file.size, duration: length > 0 ? length : 0 } : null, at: Date.now()
      }));
    } catch (e) { return false; }
    if (file) { try { putClip(file); } catch (e) {} }
    return true;
  }
  /* The words can be written after the plan, which is the order of the page: the
     waiting plan gets them, with everything else about it left as it was. */
  function words(meta) {
    var p = pending();
    if (!p) return false;
    p.meta = meta;
    try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch (e) { return false; }
  }
  function pending() {
    try {
      var p = JSON.parse(localStorage.getItem(KEY) || 'null');
      /* An hour. A plan older than that belongs to a video the person has
         almost certainly moved on from, and silently applying it to whatever
         is on the timeline now would be worse than forgetting it. */
      if (p && p.steps && p.steps.length && Date.now() - p.at < 3600e3) return p;
    } catch (e) {}
    return null;
  }
  function clearPending() { try { localStorage.removeItem(KEY); } catch (e) {} }

  /* ---- helpers ---------------------------------------------------------- */
  function store() { return window.__ncStore || null; }
  function secs(at) {
    if (typeof at === 'number') return Math.max(0, at);
    /* "0:04", "0:04 - 0:05", "at 1:02:03.5": the first time in it counts. A range
       and hours used to be read as the very start of the video. */
    var m = String(at || '').match(/(\d+):(\d+)(?::(\d+))?(\.\d+)?/);
    if (m) return (m[3] ? m[1] * 3600 + m[2] * 60 + +m[3] : m[1] * 60 + +m[2]) + +(m[4] || 0);
    var n = parseFloat(at);
    return isNaN(n) ? 0 : Math.max(0, n);
  }
  function clamp(v, lo, hi, dflt) {
    var n = parseFloat(v);
    if (isNaN(n)) return dflt;
    return Math.min(hi, Math.max(lo, n));
  }
  function endOf(st) { return st.clips.reduce(function (n, c) { return Math.max(n, (c.start || 0) + (c.duration || 0)); }, 0); }
  function lockedTrack(st, c) { return !!c && st.tracks.some(function (t) { return t.id === c.trackId && t.locked; }); }
  function trackOf(st, kind) {
    var t = st.tracks.filter(function (x) { return x.kind === kind && !x.locked; });
    return t.length ? t[0] : null;
  }
  /* The clip a timestamp lands on. Steps are written against the video, so the
     one playing at that moment is the one the step is about. */
  function clipAt(st, t) {
    var vids = st.clips.filter(function (c) { return c.kind === 'video' || c.kind === 'image'; });
    var hit = vids.filter(function (c) { return t >= c.start && t < c.start + c.duration; })[0];
    return hit || nearest(vids, t);
  }
  /* A time just past the end is about the clip it is just past, not about the
     first one in the video. */
  function nearest(list, t) {
    var far = function (c) { return t < c.start ? c.start - t : t - (c.start + c.duration); };
    return list.sort(function (a, b) { return far(a) - far(b) || a.start - b.start; })[0] || null;
  }
  /* WHOSE SOUND. "Turn the music down" used to turn the video down, because only
     pictures were ever looked at. The plan may say it outright ("on"); an older
     one says it in the sentence, where the first thing named is the thing being
     changed: "lower the music under the voice" is about the music, and "lower
     the clip so the music is heard" is about the clip. */
  var SOUND = /\b(?:music|songs?|soundtrack|background (?:sound|audio|track)|bgm|beat|voice ?-?over|narration|sound effects?|sfx|audio (?:track|clip)|m[uú]sica|musik|lagu)\b/i;
  var PICTURE = /\b(?:video|clips?|footage|shot|scene|original (?:sound|audio)|camera|v[ií]deo|klip)\b/i;
  function soundAt(st, s, t, a) {
    var on = String(a.on || a.target || '').toLowerCase(), said = String(s['do'] || '');
    var m = said.search(SOUND), v = said.search(PICTURE);
    var music = on ? SOUND.test(on) || on === 'audio' : m >= 0 && (v < 0 || m < v);
    if (!music) return { clip: clipAt(st, t), name: 'clip' };
    var list = st.clips.filter(function (c) { return c.kind === 'audio'; });
    var hit = list.filter(function (c) { return t >= c.start && t < c.start + c.duration; });
    /* two at once: the long one is the music, the short one a sound effect */
    var small = /effect|sfx/i.test(on || said);
    hit.sort(function (x, y) { return small ? x.duration - y.duration : y.duration - x.duration; });
    return { clip: hit[0] || nearest(list, t), name: 'music' };
  }
  var EFFECTS = ['blur', 'glow', 'vignette', 'noise', 'rgbSplit', 'sharpen', 'pixelate', 'vintage',
    'filmGrain', 'emboss', 'chromaticAberration', 'glitch', 'mirror', 'kaleidoscope', 'posterize',
    'edgeDetect', 'halftone', 'ascii', 'nightVision', 'thermal', 'hologram', 'dreamy', 'prism',
    'wave', 'shake', 'zoomPunch', 'glitchRGB', 'scanlines', 'bloom', 'toon', 'crosshatch', 'dots',
    'neon', 'invert', 'grayscale', 'sepia'];
  function effectKey(name) {
    var want = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
    for (var i = 0; i < EFFECTS.length; i++) {
      if (EFFECTS[i].toLowerCase() === want) return EFFECTS[i];
    }
    return null;
  }
  var TRANSITIONS = ['fade', 'dissolve', 'wipe', 'slide', 'zoom'];

  /* WHAT SAT OVER A CLIP GOES WITH IT. The clip's own lane is moved along by the
     editor; a title, a sound or a timed effect over it stayed where it was, and
     ended up over the next shot or over nothing. The ones that begin after the
     clip begins move by the same share as the picture under them; one that was
     already running, such as the music, stays. */
  function follow(c, was) {
    var s = store(), st = s.getState(), n = st.clips.filter(function (x) { return x.id === c.id; })[0];
    if (!n || !(c.duration > 0) || Math.abs(n.duration - c.duration) < 1e-6) return;
    var a = c.start, k = n.duration / c.duration, by = n.duration - c.duration;
    var at = function (t) { return t <= a ? t : t < a + c.duration ? a + (t - a) * k : t + by; };
    var old = {}; was.forEach(function (x) { old[x.id] = x; });
    s.setState({
      clips: st.clips.map(function (x) {
        if (x.trackId === c.trackId || !old[x.id] || old[x.id].start !== x.start || lockedTrack(st, x)) return x;
        var to = +at(x.start).toFixed(5); return to === x.start ? x : Object.assign({}, x, { start: to });
      }),
      tracks: st.tracks.map(function (t) {
        return !t.ncFxBars || !t.ncFxBars.length ? t : Object.assign({}, t, { ncFxBars: t.ncFxBars.map(function (b) {
          var from = +at(b.start).toFixed(3); return Object.assign({}, b, { start: from, dur: Math.max(.1, +(at(b.start + b.dur) - from).toFixed(3)) });
        }) });
      })
    });
  }

  /* ---- what each tool does --------------------------------------------- */
  /* Every entry either performs the step and says what it did, or refuses and
     says which tab to open. Nothing returns a vague success. */
  var DO = {
    'text and titles': function (st, s, t, a) {
      var tr = trackOf(st, 'text') || trackOf(st, 'video');
      if (!tr) return no('This project has no track to put text on, or it is locked.');
      var end = endOf(st);
      if (t >= end - .05) return no('The video is over at ' + fmt(end) + ', so there is nowhere to put a title at ' + fmt(t) + '.');
      var words = (a.text || guessQuote(s.do) || '').trim();
      if (!words) return no('The step did not say what the text should read.', 'text');
      st.addTextClip(tr.id, t, words);
      var made = store().getState().clips.slice(-1)[0];
      /* not past the end: that would be a title over black, and a longer video */
      if (made) store().getState().updateClip(made.id, { duration: Math.min(a.seconds ? clamp(a.seconds, 0.5, 30, 4) : made.duration, Math.max(.5, end - t)) });
      return ok('Added the title "' + words + '" at ' + fmt(t) + '.');
    },
    'zoom and reposition a clip': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      st.updateClipTransform(c.id, {
        scale: clamp(a.scale, 0.2, 4, 1.35),
        /* the editor's own unit: 1 is half a frame. It was multiplied by 400,
           which put the picture two hundred screens away. */
        positionX: clamp(a.x, -1, 1, 0),
        positionY: clamp(a.y, -1, 1, 0)
      });
      return ok('Zoomed the clip at ' + fmt(t) + ' to ' + clamp(a.scale, 0.2, 4, 1.35) + '×.');
    },
    'speed up or slow down': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      var rate = clamp(a.rate, 0.1, 4, guessRate(s.do)), was = store().getState().clips;
      st.updateClipSpeed(c.id, { rate: rate });
      follow(c, was);
      return ok('Set the clip at ' + fmt(t) + ' to ' + rate + '× speed.');
    },
    'crossfade, wipe, slide and zoom transitions': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      var type = TRANSITIONS.indexOf(String(a.type || '').toLowerCase()) >= 0
        ? String(a.type).toLowerCase() : guessTransition(s.do);
      var where = a.at === 'out' ? 'out' : 'in';
      st.setClipTransition(c.id, where, { type: type, duration: clamp(a.seconds, 0.1, 3, 0.5) });
      return ok('Put a ' + type + ' transition on the ' + where + ' of the clip at ' + fmt(t) + '.');
    },
    'colour: brightness, contrast, saturation, warmth': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      var set = {}, any = false;
      ['brightness', 'contrast', 'saturation', 'temperature'].forEach(function (k) {
        var v = a[k === 'temperature' ? (a.temperature !== undefined ? 'temperature' : 'warmth') : k];
        if (v !== undefined && !isNaN(parseFloat(v))) { set[k] = clamp(v, -100, 100, 0) / (k === 'temperature' ? 1 : 100); any = true; }
      });
      /* The plan speaks in -100 to 100. The editor's sliders run from -1 to 1,
         except warmth: sent as they were, a touch of contrast was a white screen. */
      if (!any) { set.saturation = .15; set.contrast = .1; }
      st.updateClipColor(c.id, set);
      return ok('Graded the clip at ' + fmt(t) + ' (' + Object.keys(set).join(', ') + ').');
    },
    'filters including night vision and hologram': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      var key = effectKey(a.effect) || effectKey(a.filter) || guessEffect(s.do);
      if (!key) return no('The step did not name a filter this editor has.', 'effects');
      var set = {};
      set[key] = clamp(a.amount, 0, 100, 60) / 100;
      st.updateClipEffects(c.id, set);
      return ok('Applied the ' + key + ' filter to the clip at ' + fmt(t) + '.');
    },
    'volume per clip and fade in / out': function (st, s, t, a) {
      var who = soundAt(st, s, t, a), c = who.clip;
      if (!c && who.name === 'music') return no('There is no music on the timeline to change.', 'audio');
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      var set = {};
      if (a.volume !== undefined) set.volume = clamp(a.volume, 0, 2, 1);
      if (a.fadeIn !== undefined) set.fadeIn = clamp(a.fadeIn, 0, 5, 0);
      if (a.fadeOut !== undefined) set.fadeOut = clamp(a.fadeOut, 0, 5, 0);
      if (!Object.keys(set).length) { set.fadeIn = 0.4; set.fadeOut = 0.4; }
      st.updateClip(c.id, set);
      return ok('Set volume and fades on the ' + who.name + ' at ' + fmt(t) + '.');
    },
    'split at the playhead': function (st, s, t, a) {
      var c = clipAt(st, t);
      if (!c) return no('There is no clip on the timeline at ' + fmt(t) + '.');
      if (t <= c.start + 0.05 || t >= c.start + c.duration - 0.05)
        return no('A split at ' + fmt(t) + ' would land on the edge of the clip, not inside it.');
      st.splitClip(c.id, t);
      return ok('Split the clip at ' + fmt(t) + '.');
    }
  };
  DO['captions typed on a text track'] = DO['text and titles'];

  /* The seven that genuinely need a person, each with the reason and the tab
     that gets them there. */
  /* Keys are lowercase because that is how a tool name arrives — the planner's
     list is written for a reader ("the Audio tab", "the Remove tool") and the
     lookup lowercases it. Capitalised keys here silently missed every one of
     these and fell through to the generic "this needs you", losing the reason
     and the tab, which is most of the value. */
  var HANDS = {
    'background music from the audio tab': ['Music is a choice, not a calculation — pick the track you want.', 'audio'],
    'sound effects from the sfx tab': ['Pick the sound effect you want from the SFX tab.', 'sfx'],
    'stickers and memes': ['Pick the sticker you want — this is the part that is yours.', 'stickers'],
    'remove an object from a frame (the remove tool)': ['The Remove tool needs you to point at the thing to remove.', 'remove'],
    'animate a drawing (the animate tool)': ['The Animate tool needs your drawing.', 'animate'],
    'cut / trim a clip': ['What is worth cutting is a judgement about your video, and it is the part worth doing yourself.', null],
    'reorder clips on the timeline': ['Which order tells the story better is your call.', null]
  };

  function ok(msg) { return { done: true, msg: msg }; }
  function no(msg, tab) { return { done: false, msg: msg, tab: tab || null }; }
  function fmt(t) { return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }

  /* ---- reading intent out of the sentence when args are missing ---------- */
  /* The planner is asked for machine-readable args, but an older plan — or a
     model having an off day — may only leave the sentence. Rather than refuse a
     step that plainly says "slow down to 0.5x", read it. */
  function guessQuote(text) {
    var m = String(text || '').match(/['"‘’“”]([^'"‘’“”]{2,60})['"‘’“”]/);
    return m ? m[1] : '';
  }
  function guessRate(text) {
    var m = String(text || '').match(/([\d.]+)\s*x\b/i);
    if (m) return clamp(m[1], 0.1, 4, 1);
    return /slow|slower|slo-?mo/i.test(text) ? 0.5 : 1.5;
  }
  function guessTransition(text) {
    var t = String(text || '').toLowerCase();
    for (var i = 0; i < TRANSITIONS.length; i++) if (t.indexOf(TRANSITIONS[i]) >= 0) return TRANSITIONS[i];
    if (t.indexOf('crossfade') >= 0) return 'dissolve';
    return 'fade';
  }
  function guessEffect(text) {
    var t = String(text || '').toLowerCase().replace(/[^a-z ]/g, '');
    for (var i = 0; i < EFFECTS.length; i++) {
      var human = EFFECTS[i].replace(/([A-Z])/g, ' $1').toLowerCase();
      if (t.indexOf(human) >= 0 || t.indexOf(EFFECTS[i].toLowerCase()) >= 0) return EFFECTS[i];
    }
    return null;
  }

  /* ---- applying --------------------------------------------------------- */
  function apply(steps) {
    var s = store();
    if (!s) return { err: 'The editor is not loaded on this page.' };
    var st = s.getState();
    if (!st.clips.length) return { err: 'empty' };

    var before = JSON.parse(JSON.stringify(st.clips)), tracks = st.tracks, end = endOf(st);
    var results = [];
    /* ONE UNDO FOR THE WHOLE PLAN. Every step used to be its own entry (a
       cut, a title and its three settings were five), so the editor's Undo
       took a plan back a sliver at a time. The panel's own "put it back"
       still works; this makes Ctrl+Z agree with it. */
    var all = function () {
    /* EVERY TIME IN THE PLAN IS A TIME IN THE VIDEO AS IT WAS. Changing a clip's
       speed changes its length and moves whatever follows, so a speed step in
       the middle put every later step in the wrong place. They go last, from
       the end backwards; the report still reads in the plan's own order. */
    var isSpeed = function (x) { return String((x && x.tool) || '').toLowerCase().trim() === 'speed up or slow down'; };
    steps.filter(function (x) { return x && !isSpeed(x); })
      .concat(steps.filter(isSpeed).sort(function (x, y) { return secs(y.at) - secs(x.at); })).forEach(function (step) {
      var t = secs(step.at);
      var tool = String(step.tool || '').toLowerCase().trim();
      var args = (step.args && typeof step.args === 'object') ? step.args : {};
      var fn = DO[tool];
      if (fn) {
        var r;
        /* One bad step must not abandon the other seven. */
        try {
          var now = store().getState(), title = fn === DO['text and titles'];
          var on = title ? null : tool === 'volume per clip and fade in / out' ? soundAt(now, step, t, args).clip : clipAt(now, t);
          if (!title && t > end + 1) r = no('The video is over at ' + fmt(end) + ', so nothing was changed at ' + fmt(t) + '.');
          else if (lockedTrack(now, on)) r = no('The clip at ' + fmt(t) + ' is on a locked track. Unlock the track and run the plan again.');
          else {
            r = fn(now, step, t, args);
            if (r.done && store().getState().clips === now.clips) r = no('The editor did not take that change at ' + fmt(t) + '.');
          }
        }
        catch (e) { r = no('That step could not be carried out (' + e.message + ').'); }
        results.push({ step: step, done: r.done, msg: r.msg, tab: r.tab });
        return;
      }
      var hand = HANDS[tool];
      results.push({
        step: step, done: false, yours: true,
        msg: hand ? hand[0] : 'This one needs you — the editor cannot choose it for you.',
        tab: hand ? hand[1] : null
      });
    });
    };
    if (window.__ncOneStep) window.__ncOneStep(all); else all();
    results.sort(function (x, y) { return steps.indexOf(x.step) - steps.indexOf(y.step); });
    ran = { before: before, clips: store().getState().clips, bars: tracks };
    return { results: results, before: before };
  }

  var ran = null;                 /* the last plan: the timeline before it and after it */
  function restore(before) {
    var s = store();
    if (!s || !before) return false;
    var T = window.ncT || String, mine = ran && ran.before === before ? ran : null, st = s.getState();
    /* Work done since the plan ran goes too, so ask; and it is a step of Undo
       like any other, so it can be had back. It could not. */
    if (mine && st.clips !== mine.clips && typeof confirm === 'function' &&
        !confirm(T('You have changed the timeline since the plan ran. This puts it back to before the plan, so those changes go too. Undo brings them back.'))) return false;
    try { st.pushHistory(); } catch (e) {}
    if (mine) {
      var bars = {}; mine.bars.forEach(function (t) { bars[t.id] = t.ncFxBars; });
      if (s.getState().tracks.some(function (t) { return t.id in bars && t.ncFxBars !== bars[t.id]; }))
        s.setState({ tracks: s.getState().tracks.map(function (t) { return t.id in bars ? Object.assign({}, t, { ncFxBars: bars[t.id] }) : t; }) });
    }
    /* The selection has to come back with the clips. addTextClip selects what
       it creates, so after putting the timeline back the editor was still
       pointing at a clip that no longer existed — and its inspector panel reads
       `clip.transform` straight off that, which threw and blanked the panel.
       Restoring is meant to be the safe button; it cannot be the one that
       breaks the app. */
    var ids = {};
    before.forEach(function (c) { ids[c.id] = 1; });
    var sel = s.getState().selectedClipId;
    s.setState({ clips: before, selectedClipId: (sel && ids[sel]) ? sel : null });
    return true;
  }

  window.NC_AI_EDIT = {
    stash: stash, words: words, pending: pending, clear: clearPending,
    apply: apply, restore: restore,
    getClip: getClip, dropClip: dropClip, importClip: importClip,
    tools: Object.keys(DO), needsYou: Object.keys(HANDS),
    _secs: secs, _effectKey: effectKey       /* for the tests */
  };
})();
