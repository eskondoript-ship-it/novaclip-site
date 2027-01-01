/* ============================================================================
   NOVACLIP — CAPTIONS
   ============================================================================
   The biggest single gap between this editor and the one teenagers already
   use. CapCut puts captions on a clip in two taps and that is most of why it
   is on their phone. This editor had no captions at all: you could add a text
   clip, set its start and its duration, and do that forty times by hand.

   WHAT THIS DOES, AND WHAT IT HONESTLY DOES NOT

   It does not transcribe. Speech recognition in a browser means either a
   75MB model downloaded before the first caption appears, or every second of
   audio sent to somebody's server — and the whole promise of this editor is
   that nothing anybody records leaves their device. So this takes the words
   from the person who said them: paste the script, and the timing is worked
   out from the audio.

   That turns out to be most of the value. The tedious part of captioning was
   never typing the words — it was cutting them into lines and dragging forty
   text clips onto the right frames.

   HOW THE TIMING WORKS

   The audio is decoded and reduced to a loudness curve, twenty milliseconds
   per sample. The quiet floor and the loud peak are measured from the clip
   itself rather than assumed, because a phone recording in a bedroom and a
   mic in a treated room have nothing in common. Anything above the floor by a
   tenth of the range counts as speech; gaps shorter than a breath are joined
   up; anything shorter than a syllable is thrown away. The script is then
   dealt across the speech runs in proportion to how long each one lasts, and
   each run is cut into lines of a few words.

   WHEN THE AUDIO CANNOT BE READ

   Some files will not decode — a codec the browser has no business knowing, a
   stream with no audio at all. The captions are then spread evenly across the
   clip and the panel says so in those words. An even spread that somebody
   nudges is worth more than an error message.
   ========================================================================== */
(function () {
  'use strict';
  if (window.__ncCaptions) return;
  window.__ncCaptions = 1;

  var HOP = 0.02;              /* seconds per loudness sample */
  var JOIN_GAP = 0.28;         /* shorter than this and two runs are one */
  var MIN_RUN = 0.22;          /* shorter than this is a cough, not a word */
  var PAD_IN = 0.05, PAD_OUT = 0.10;

  function store() { return window.__ncStore; }

  /* ------------------------------------------------------------- the audio */
  function decode(url) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.reject(new Error('no audio support'));
    return fetch(url).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      var ctx = new AC();
      /* late-sound.js: a caption belongs on the word, not ahead of it */
      return window.ncDecodeSound(ctx, buf).then(function (audio) {
        try { ctx.close(); } catch (e) {}
        return audio;
      });
    });
  }

  /* A loudness curve, mono, one sample every HOP seconds. */
  function envelope(audio) {
    var n = audio.numberOfChannels, len = audio.length, rate = audio.sampleRate;
    var hop = Math.max(1, Math.round(rate * HOP));
    var out = new Float32Array(Math.floor(len / hop));
    var chans = [];
    for (var c = 0; c < n; c++) chans.push(audio.getChannelData(c));
    for (var i = 0; i < out.length; i++) {
      var from = i * hop, to = from + hop, sum = 0;
      for (var j = from; j < to; j++) {
        var v = 0;
        for (var k = 0; k < n; k++) v += chans[k][j];
        v /= n;
        sum += v * v;
      }
      out[i] = Math.sqrt(sum / hop);
    }
    /* A five-sample mean, so one loud consonant does not read as a word and
       one quiet frame does not cut a word in half. */
    var sm = new Float32Array(out.length);
    for (var x = 0; x < out.length; x++) {
      var a = Math.max(0, x - 2), b = Math.min(out.length - 1, x + 2), t = 0;
      for (var y = a; y <= b; y++) t += out[y];
      sm[x] = t / (b - a + 1);
    }
    return sm;
  }

  function percentile(arr, p) {
    var copy = Array.prototype.slice.call(arr).sort(function (a, b) { return a - b; });
    if (!copy.length) return 0;
    return copy[Math.min(copy.length - 1, Math.max(0, Math.round((copy.length - 1) * p)))];
  }

  /* Where somebody is talking. Thresholds are measured off this clip, never
     assumed: a bedroom recording and a studio have different floors and a
     fixed number would be wrong for both. */
  function runs(env, duration) {
    if (!env.length) return [];
    var floor = percentile(env, 0.20), peak = percentile(env, 0.98);
    var gate = Math.max(floor + (peak - floor) * 0.10, 0.004);
    var out = [], on = false, from = 0;
    for (var i = 0; i < env.length; i++) {
      var loud = env[i] > gate;
      if (loud && !on) { on = true; from = i; }
      else if (!loud && on) { on = false; out.push([from * HOP, i * HOP]); }
    }
    if (on) out.push([from * HOP, env.length * HOP]);

    var joined = [];
    out.forEach(function (r) {
      var last = joined[joined.length - 1];
      if (last && r[0] - last[1] < JOIN_GAP) last[1] = r[1];
      else joined.push([r[0], r[1]]);
    });
    return joined
      .filter(function (r) { return r[1] - r[0] >= MIN_RUN; })
      .map(function (r) {
        return [Math.max(0, r[0] - PAD_IN), Math.min(duration, r[1] + PAD_OUT)];
      });
  }

  /* ---------------------------------------- the clip's audio, not the file's
     THE WHOLE FILE WAS BEING READ AS IF IT WERE THE CLIP. decode() hands back
     the entire asset, and this used to time the words against

         runs(envelope(audio), Math.min(clip.duration, audio.duration))

     which is the first clip.duration seconds of the FILE. Trim the first ten
     seconds off a recording and the captions were timed against ten seconds
     of audio that is no longer on the timeline, and then placed with only
     clip.start added, so they were out by the trim on top of that. Beats had
     the same fault and was fixed the same way.

     Here the envelope is cut down to the clip's own window before the speech
     is found, and the result is handed back in TIMELINE seconds relative to
     the clip, so everything downstream — plan(), write() — keeps working in
     the units it already assumed. */
  function rateOfClip(c) {
    var sp = c && c.speed;
    if (typeof sp === 'number' && sp > 0) return sp;
    if (sp && typeof sp.rate === 'number' && sp.rate > 0) return sp.rate;
    return 1;
  }

  function speechInClip(clip, audio) {
    var rate = rateOfClip(clip);
    var from = Math.max(0, clip.sourceStart || 0);
    var span = Math.max(0, (clip.duration || 0) * rate);
    var end = Math.min(audio.duration, from + span);
    span = Math.max(0, end - from);
    if (!span) return [];

    var env = envelope(audio);
    var i0 = Math.max(0, Math.floor(from / HOP));
    var i1 = Math.min(env.length, Math.ceil((from + span) / HOP));
    if (i1 <= i0) return [];

    /* subarray, so the window is a view rather than a second copy of a
       possibly very long recording. */
    return runs(env.subarray(i0, i1), span).map(function (r) {
      /* window seconds -> seconds on the timeline: a clip played at 2x gets
         through two seconds of its source in one second of video. */
      return [r[0] / rate, r[1] / rate];
    });
  }

  /* ------------------------------------------------------------- the words */
  /* Chinese, Japanese, Thai, Lao, Khmer and Burmese put no space between words,
     so a line of "four words" was the whole script. There the browser says where
     a word ends. A piece keeps the space that stood before it, so joining the
     pieces again gives the text as it was written. */
  var NOSPACE = /[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/, cutter = null;
  function split(word) {
    if (!NOSPACE.test(word)) return [word];
    var out = [], bits;
    try { cutter = cutter || new Intl.Segmenter(undefined, { granularity: 'word' }); bits = Array.from(cutter.segment(word), function (x) { return x.segment; }); }
    catch (e) { bits = Array.from(word).reduce(function (a, c, i) { if (i % 2) a[a.length - 1] += c; else a.push(c); return a; }, []); }
    bits.forEach(function (b) { if (out.length && !/[\p{L}\p{N}]/u.test(b)) out[out.length - 1] += b; else out.push(b); });
    return out;
  }
  function words(script) {
    var out = [];
    String(script || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).forEach(function (w) {
      split(w).forEach(function (x, i) { out.push(i || !out.length ? x : ' ' + x); });
    });
    return out;
  }

  /* A SENTENCE IS THE UNIT, NOT A WORD.
     The first version dealt raw words across the speech runs in proportion to
     how long each run lasted, and the arithmetic was right while the result
     was obviously machine-made: it produced the line "stop. Here is the",
     which is the end of one sentence and the start of the next sharing a
     caption. Nobody writes that. Lines are therefore built inside a sentence
     and never across one, and whole sentences are what gets dealt to the runs.

     Splitting keeps the punctuation with the sentence it ends, and treats a
     line break in the pasted script as a full stop, because that is what
     somebody means when they paste a script in verses. */
  function sentences(script) {
    var text = String(script || '').replace(/\r/g, '');
    var parts = [];
    text.split(/\n+/).forEach(function (para) {
      /* A stop ends a sentence only when a space, a closing quote or the end
         comes after it: "Rp10.000", "7.30" and "novaclip.org" have one inside. */
      /* The stops of Chinese, Japanese, Hindi, Bengali, Urdu and Arabic end one
         whatever comes after. */
      var m = para.match(/(?:[^.!?…。！？｡।॥۔؟]|[.!?…](?=[^\s.!?…。！？｡।॥۔؟"'”’)]))+[.!?…。！？｡।॥۔؟]*["'”’)」』）】]*/g) || [];
      m.forEach(function (s) { if (s.trim()) parts.push(s.trim()); });
    });
    return parts.length ? parts : (text.trim() ? [text.trim()] : []);
  }

  /* DEALT BY TIME, NOT BY STRETCH. Every stretch of speech used to take at least
     one whole sentence, and a breath at a comma makes a new stretch: a script of
     three sentences was used up in the first five seconds and the other twelve
     had nothing. Now the script is laid along the speaking time in proportion to
     its length, and a sentence that ends close to a pause ends at that pause. */
  function plan(script, speech, duration, perLine) {
    var sents = sentences(script);
    if (!sents.length) return [];
    var spans = speech.length ? speech : [[0, duration]], gaps = [], total = 0;
    spans.forEach(function (s, i) { if (i) gaps.push(total); total += s[1] - s[0]; });
    if (!(total > 0)) { spans = [[0, duration]]; gaps = []; total = duration; }
    /* speaking time -> time in the clip; at a pause a line starts after it and ends before it */
    function real(p, end) {
      var seen = 0;
      for (var i = 0; i < spans.length; i++) {
        var len = spans[i][1] - spans[i][0];
        if (p < seen + len - 1e-6 || (end && p <= seen + len + 1e-6) || i === spans.length - 1) return spans[i][0] + Math.min(len, Math.max(0, p - seen));
        seen += len;
      }
    }

    /* lines, built one sentence at a time so none of them straddles a stop */
    var sets = sents.map(function (s) {
      var w = words(s), l = [];
      for (var k = 0; k < w.length; k += perLine) l.push(w.slice(k, k + perLine).join('').trim());
      return l;
    });
    var count = 0, chars = 0;
    sets.forEach(function (l) { l.forEach(function (x) { count++; chars += x.length; }); });
    /* a line of one short word still needs to be seen */
    var least = Math.min(chars / count, chars * 0.4 / total);
    function weight(x) { return Math.max(least, x.length); }
    function sum(l) { return l.reduce(function (a, x) { return a + weight(x); }, 0); }
    var all = sets.reduce(function (a, l) { return a + sum(l); }, 0), at = 0;
    var size = sets.map(function (l) { return sum(l) / all * total; });
    var ends = size.map(function (d) { return (at += d); });
    /* each pause takes the sentence end nearest to it, when that is near */
    var pairs = [];
    ends.slice(0, -1).forEach(function (e, i) {
      gaps.forEach(function (g, j) { var off = Math.abs(e - g); if (off < 0.45 * Math.min(size[i], size[i + 1])) pairs.push([off, i, j]); });
    });
    var taken = {}, used = {};
    pairs.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) {
      if (taken[x[1]] !== undefined || used[x[2]]) return;
      taken[x[1]] = gaps[x[2]]; used[x[2]] = 1;
    });
    ends = ends.map(function (e, i) { return taken[i] === undefined ? e : taken[i]; });
    ends[ends.length - 1] = total;

    var out = [];
    sets.forEach(function (lines, i) {
      var p = i ? ends[i - 1] : 0, d = ends[i] - p, w = sum(lines);
      lines.forEach(function (text) {
        var q = p + d * weight(text) / w, a = real(p), b = real(q, true);
        out.push({ text: text, start: a, duration: Math.max(0.05, b - a) });
        p = q;
      });
    });
    /* Never two at once, and all inside the clip. */
    out.forEach(function (r, i) {
      var room = (i < out.length - 1 ? out[i + 1].start : duration) - r.start;
      r.duration = Math.min(Math.max(r.duration, Math.min(0.4, room)), Math.max(0.01, room));
    });
    if (count * 0.4 > total + 0.01) out.tight = true;
    return out;
  }

  /* ------------------------------------------------------------ the styles
     Written against the text clip the bundle already draws — only values it
     understands, and only animations it has code for (fade, zoom, bounce,
     typing, none). An unknown animation is a caption that never appears. */
  var STYLES = {
    clean: { label: 'Clean', fontSize: 56, fontWeight: 800, color: '#ffffff', stroke: 7,
             strokeColor: '#000000', uppercase: false, animation: 'fade', background: false,
             shadow: true, shadowBlur: 10, lineHeight: 1.15 },
    pop:   { label: 'Bold pop', fontSize: 68, fontWeight: 800, color: '#ffffff', stroke: 10,
             strokeColor: '#000000', uppercase: true, animation: 'zoom', background: false,
             shadow: true, shadowBlur: 12, letterSpacing: 1, lineHeight: 1.1 },
    bar:   { label: 'Subtitle bar', fontSize: 42, fontWeight: 600, color: '#ffffff', stroke: 0,
             uppercase: false, animation: 'fade', background: true, backgroundColor: '#000000',
             backgroundOpacity: 0.55, lineHeight: 1.25 },
    neon:  { label: 'Neon', fontSize: 62, fontWeight: 800, color: '#ffffff', stroke: 4,
             strokeColor: '#0b1020', uppercase: true, animation: 'bounce', glow: true,
             glowColor: '#00F0FF', background: false, lineHeight: 1.1 },
    /* The looks Shorts and Reels captions are usually set in. Own designs:
       a colour, a weight, an outline. */
    yellow: { label: 'Big yellow', fontSize: 84, fontWeight: 900, color: '#FFE600', stroke: 12,
             strokeColor: '#000000', uppercase: true, animation: 'pop', background: false,
             shadow: true, shadowBlur: 14, lineHeight: 1.05 },
    stomp: { label: 'Stomp', fontSize: 92, fontWeight: 900, color: '#ffffff', stroke: 14,
             strokeColor: '#000000', uppercase: true, animation: 'stomp', background: false,
             shadow: true, shadowBlur: 16, lineHeight: 1.05 },
    green: { label: 'Green punch', fontSize: 80, fontWeight: 900, color: '#39FF14', stroke: 12,
             strokeColor: '#000000', uppercase: true, animation: 'rubber', background: false,
             lineHeight: 1.05 },
    box:   { label: 'White box', fontSize: 58, fontWeight: 800, color: '#000000', stroke: 0,
             uppercase: false, animation: 'slideUp', background: true, backgroundColor: '#ffffff',
             backgroundOpacity: 1, lineHeight: 1.25 },
    pink:  { label: 'Pink glow', fontSize: 72, fontWeight: 800, color: '#ffffff', stroke: 5,
             strokeColor: '#3b0a2a', uppercase: true, animation: 'popInOut', glow: true,
             glowColor: '#FF2E97', background: false, lineHeight: 1.1 },
    soft:  { label: 'Soft story', fontSize: 52, fontWeight: 600, color: '#ffffff', stroke: 4,
             strokeColor: '#000000', uppercase: false, animation: 'slideInOut', background: false,
             shadow: true, shadowBlur: 10, lineHeight: 1.2 }
  };
  /* The Text panel's list (editor-text-style.js), so a caption can move in
     every way a piece of text can. "style" keeps the look's own. */
  function animOptions() {
    var list = (window.NC_TEXT_STYLE && window.NC_TEXT_STYLE.ANIMS) || [];
    return '<option value="">From the style</option>' + list.map(function (a) {
      return '<option value="' + a[1] + '">' + a[0] + '</option>';
    }).join('');
  }

  /* ------------------------------------------------------------ the writing */
  function textTrack(st) {
    var t = (st.tracks || []).filter(function (x) { return x.kind === 'text'; });
    if (t.length) return t[t.length - 1];
    st.addTrack('text');
    var s2 = store().getState();
    var made = (s2.tracks || []).filter(function (x) { return x.kind === 'text'; });
    return made[made.length - 1];
  }

  /* The captions this made before over the same clip */
  function already(clip) {
    var end = (clip.start || 0) + (clip.duration || 0);
    return store().getState().clips.filter(function (c) {
      return c.kind === 'text' && c.name === 'Caption' && c.start < end - 0.01 && c.start + c.duration > (clip.start || 0) + 0.01;
    });
  }

  function write(rows, styleKey, place, offset, old, anim) {
    var s = store();
    var st = s.getState();
    var track = textTrack(st);
    if (!track) return 0;
    var style = STYLES[styleKey] || STYLES.clean;
    if (anim) { style = Object.assign({}, style, { animation: anim }); }
    /* POSITIONY IS A FRACTION OF THE FRAME, NOT PIXELS.
       The first version computed a third of the project height — 356 for a
       1080p project — and every caption was drawn three hundred frames below
       the picture. Nothing appeared and the data looked perfect, which is the
       worst kind of bug. Measured: 0 puts the middle of the line at 48.8% down
       the frame, 1 puts it at 96.7%, so it is a fraction and 0.52 lands a
       caption at about three quarters of the way down — clear of the picture
       and clear of the bar that TikTok and Reels paint over the bottom. */
    var y = place === 'middle' ? 0 : 0.52;

    var made = 0;
    /* one Undo for the whole set of captions, not one per line */
    (window.__ncOneStep || function (fn) { return fn(); })(function () {
    (old || []).forEach(function (c) { s.getState().deleteClip(c.id); });
    rows.forEach(function (row) {
      var before = s.getState().clips.length;
      s.getState().addTextClip(track.id, +(offset + row.start).toFixed(3), row.text);
      var after = s.getState().clips;
      if (after.length <= before) return;
      var clip = after[after.length - 1];
      s.getState().updateClip(clip.id, { duration: Math.max(0.05, Math.floor(row.duration * 1000) / 1000), name: 'Caption' });
      var patch = {};
      Object.keys(style).forEach(function (k) { if (k !== 'label') patch[k] = style[k]; });
      s.getState().updateClipText(clip.id, patch);
      s.getState().updateClipTransform(clip.id, { positionY: y });
      made++;
    });
    });
    return made;
  }

  /* --------------------------------------------------------------- the panel */
  function css() {
    if (document.getElementById('nccap-css')) return;
    var s = document.createElement('style');
    s.id = 'nccap-css';
    s.textContent = [
      '.nccap-btn{position:fixed;left:18px;bottom:62px;z-index:99970;border:0;cursor:pointer;',
        'border-radius:999px;padding:9px 15px;font:700 12.5px/1 "Segoe UI",system-ui,sans-serif;',
        'color:#04121a;background:linear-gradient(110deg,#7C5CFF,#00F0FF 60%);',
        'box-shadow:0 8px 24px rgba(0,0,0,.4)}',
      '.nccap-btn:hover{filter:brightness(1.08)}',
      '.nccap{position:fixed;left:18px;bottom:104px;width:340px;max-width:calc(100vw - 36px);',
        'max-height:min(72vh,660px);overflow:auto;z-index:99980;border-radius:16px;padding:15px 16px;',
        'background:#0F1220;color:#EAF2FF;border:1px solid rgba(124,92,255,.5);',
        'box-shadow:0 18px 60px rgba(0,0,0,.55);font:13px/1.5 "Segoe UI",system-ui,sans-serif}',
      '.nccap h4{margin:0 0 3px;font-size:15px;display:flex;align-items:center;gap:8px}',
      '.nccap p{margin:0 0 10px;color:#8b93a7;font-size:12px;line-height:1.5}',
      '.nccap textarea{width:100%;box-sizing:border-box;min-height:104px;resize:vertical;border-radius:10px;',
        'border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#EAF2FF;',
        'padding:9px 10px;font:inherit;font-size:12.5px}',
      '.nccap textarea:focus{outline:0;border-color:#7C5CFF}',
      '.nccap label{display:block;margin:10px 0 4px;font-size:11px;color:#8b93a7;text-transform:uppercase;',
        'letter-spacing:.06em}',
      '.nccap select{width:100%;box-sizing:border-box;border-radius:9px;padding:7px 9px;font:inherit;',
        'font-size:12.5px;background:rgba(255,255,255,.05);color:#EAF2FF;border:1px solid rgba(255,255,255,.16)}',
      '.nccap .two{display:flex;flex-wrap:wrap;gap:8px}.nccap .two>div{flex:1 1 40%;min-width:0}',
      '.nccap .row{display:flex;gap:8px;margin-top:13px}',
      '.nccap button.go{flex:1;padding:10px 12px;border-radius:10px;border:0;cursor:pointer;font:inherit;',
        'font-size:13px;font-weight:700;color:#04121a;background:linear-gradient(110deg,#7C5CFF,#00F0FF 55%)}',
      '.nccap button.alt{padding:10px 12px;border-radius:10px;cursor:pointer;font:inherit;font-size:12.5px;',
        'background:rgba(255,255,255,.07);color:#EAF2FF;border:1px solid rgba(255,255,255,.16)}',
      '.nccap .x{margin-left:auto;background:none;border:0;color:#8b93a7;cursor:pointer;font-size:18px;padding:0 2px}',
      '.nccap .note{margin-top:10px;font-size:11.5px;line-height:1.5;color:#8b93a7}',
      '.nccap .note.ok{color:#6EE7A8}.nccap .note.warn{color:#FFB443}'
    ].join('');
    document.head.appendChild(s);
  }

  /* The clip the captions belong to: whatever is selected, else the first
     thing on the timeline with sound in it. */
  function source() {
    var st = store() && store().getState();
    if (!st) return null;
    var byId = {};
    (st.assets || []).forEach(function (a) { byId[a.id] = a; });
    var sel = (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0];
    var pick = sel && sel.assetId ? sel : (st.clips || []).filter(function (c) {
      return c.assetId && (c.kind === 'video' || c.kind === 'audio');
    }).sort(function (a, b) { return a.start - b.start; })[0];
    if (!pick) return null;
    return { clip: pick, asset: byId[pick.assetId] || null };
  }

  var panel = null;

  function close() { if (panel) { panel.remove(); panel = null; } }

  function open() {
    css();
    if (panel) { close(); return; }
    var src = source();
    panel = document.createElement('div');
    panel.className = 'nccap';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Captions');
    panel.innerHTML =
      '<h4>Captions <button class="x" aria-label="Close">&times;</button></h4>' +
      '<p>' + (src
        ? 'Paste what you say. The timing comes from the clip&rsquo;s own audio — nothing is uploaded.'
        : 'Put a video or an audio clip on the timeline first.') + '</p>' +
      '<textarea placeholder="Paste your script here. Full sentences are fine — it gets cut into lines for you."></textarea>' +
      '<div class="two">' +
        '<div><label>Words a line</label><select class="w">' +
          '<option value="1">1</option><option value="2">2</option>' +
          '<option value="3">3</option><option value="4" selected>4</option>' +
          '<option value="5">5</option><option value="6">6</option></select></div>' +
        '<div><label>Style</label><select class="s">' +
          Object.keys(STYLES).map(function (k) {
            return '<option value="' + k + '">' + STYLES[k].label + '</option>';
          }).join('') + '</select></div>' +
        '<div><label>Where</label><select class="p">' +
          '<option value="bottom">Bottom</option><option value="middle">Middle</option>' +
        '</select></div>' +
        '<div><label>Animation</label><select class="a">' + animOptions() + '</select></div>' +
      '</div>' +
      '<div class="row"><button class="go">Make captions</button>' +
      '<button class="alt undo">Undo</button></div>' +
      '<div class="note"></div>';
    document.body.appendChild(panel);

    var ta = panel.querySelector('textarea');
    var note = panel.querySelector('.note');
    panel.querySelector('.x').onclick = close;
    panel.querySelector('.undo').onclick = function () {
      var s = store();
      if (s && s.getState().undo) { s.getState().undo(); say('Put back.', 'ok'); }
    };

    function say(t, kind) {
      note.className = 'note' + (kind ? ' ' + kind : '');
      note.textContent = t;
    }

    var goBtn = panel.querySelector('.go'), busy = false;
    goBtn.onclick = function () {
      if (busy) return;
      var src2 = source();
      if (!src2) return say('Nothing on the timeline to caption yet.', 'warn');
      if (!words(ta.value).length) return say('Paste the words first — this times them, it does not invent them.', 'warn');
      var perLine = parseInt(panel.querySelector('.w').value, 10) || 4;
      var styleKey = panel.querySelector('.s').value;
      var place = panel.querySelector('.p').value;
      var clip = src2.clip, asset = src2.asset;
      var dur = clip.duration || (asset && asset.duration) || 10;

      var old = already(clip);
      if (old.length) {
        var indo = false; try { indo = localStorage.getItem('nc_lang') === 'id'; } catch (e) {}
        if (!window.confirm(indo
          ? 'Klip ini sudah punya takarir. Ganti dengan yang baru?'
          : 'This clip already has captions. Replace them with new ones?')) return;
      }
      /* once is enough: a second press while the sound was being read made
         every caption twice */
      busy = true; goBtn.disabled = true;
      function done() { busy = false; goBtn.disabled = false; }
      say('Reading the audio…');
      var url = asset && asset.url;
      var go = url ? decode(url) : Promise.reject(new Error('no file'));
      go.then(function (audio) {
        var speech = speechInClip(clip, audio);
        var rows = plan(ta.value, speech, dur, perLine);
        var made = write(rows, styleKey, place, clip.start || 0, old, (panel.querySelector('.a') || {}).value || '');
        done();
        if (rows.tight) return tight(made);
        say(made + ' captions, timed to ' + speech.length + ' bits of speech.', 'ok');
      }, function () {
        /* No readable audio. Even spacing beats an error message. */
        var rows = plan(ta.value, [], dur, perLine);
        var made = write(rows, styleKey, place, clip.start || 0, old, (panel.querySelector('.a') || {}).value || '');
        done();
        if (rows.tight) return tight(made);
        say(made + ' captions, spread evenly — the audio in this clip could not be read, '
            + 'so nudge them on the timeline.', 'warn');
      }).catch(function () { done(); say('That did not work.', 'warn'); });
      function tight(made) {
        say(made + ' captions, but the text is long for this clip, so each line is on screen only briefly. Shorten the text or use a longer clip.', 'warn');
      }
    };
    ta.focus();
  }

  function button() {
    if (document.querySelector('.nccap-btn')) return;
    css();
    var b = document.createElement('button');
    b.className = 'nccap-btn';
    b.type = 'button';
    /* The icon is an element and the label is a text node, which is the whole
       reason this can be innerHTML at all: nova.js translates by walking TEXT
       nodes and writing nodeValue, so it finds "CC Captions" in the span and
       leaves the <svg> alone. Setting textContent here instead would be the
       bug — it would wipe the icon the first time the language changed. */
    b.innerHTML = '<svg class="ncpill-i" viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect width="18" height="14" x="3" y="5" rx="2" ry="2"/>' +
      '<path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>' +
      '</svg><span>CC Captions</span>';
    b.title = 'Caption this clip from your script';
    b.onclick = open;
    document.body.appendChild(b);
  }

  function boot() {
    /* The store is created by the bundle, so wait for it the way the other
       sidecars do rather than assuming load order. */
    var tries = 0;
    var t = setInterval(function () {
      if (window.__ncStore || tries++ > 60) { clearInterval(t); button(); }
    }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* Exposed for the tests: the timing is arithmetic and should be checkable
     without a browser full of React. */
  window.NC_CAPTIONS = { open: open, close: close, envelope: envelope, runs: runs, plan: plan, styles: STYLES };
})();
