/* ============================================================================
   NOVACLIP AI CLIPPER  —  paste a long video, get the moments worth cutting
   ============================================================================
   WHERE IT LIVES

   A panel in Studio's own rail, beside Editor, AI Editor and Photo — not a
   floating button in the editor. trends-nav.js owns that rail and routes
   #/clipper here; this file only renders into the box it is handed, the same
   way the Trend Spotter and Scripts panels do. It draws nothing on its own and
   adds no launcher anywhere.

   WHAT THIS IS, AND WHERE THE LINE IS

   The ask was the thing the side-hustle videos sell: paste a YouTube link, get
   viral shorts out the other end, post them. Three of those four steps are
   real and are built here. The fourth is not, and clipfinder.js next door
   already wrote down why in more detail:

     · YouTube's terms forbid taking the file. No API offers it.
     · The video is somebody's copyrighted work. The EU has no fair use, and
       there is no clip length that makes a re-upload lawful.
     · A site that SERVED that video to be re-cut would be the infringer — not
       the fourteen-year-old who clicked the button.

   So nothing is downloaded, nothing is re-encoded, and nothing is posted. What
   this does is WATCH — Gemini takes a public YouTube URL directly, Google
   fetches it at their end, and the file never touches NovaClip or the browser.
   What comes back is the part the paid tools actually charge for: which
   moments are the good ones, where exactly they start and end, how strong each
   one is, and what to say in the caption.

   On somebody else's video that is a brief: the timestamps play in YouTube's
   own embed and the plan is yours to film. On YOUR OWN video — the one you
   uploaded, the one you hold the rights to — the same timestamps are a cut
   list, and that is the honest version of the whole business.

   TWO TO FIVE HOURS, WHICH IS WHAT A STREAM IS

   Gemini stops watching somewhere past two hours, and the first version asked
   for 0..7200 and stopped there — paste a five-hour stream and the back half,
   which is where the run usually ends, was never looked at. A long video is
   now watched in two-hour WINDOWS, one call each, and the answers are
   stitched together with each pass's times moved into the whole video's
   clock. Three calls cover six hours.

   Each pass is billed for the seconds it watches, so this costs what watching
   the stream costs; there is no trick that makes five hours cost two. That is
   why the hours are a control on the panel rather than a silent default, and
   why the page says which pass it is on instead of sitting on one sentence
   for several minutes.

   TWITCH LINKS ARE RECOGNISED, NOT WATCHED

   Gemini is handed a URL that Google fetches at their end, and the only ones
   it accepts that way are public YouTube links. A Twitch VOD is refused by
   Google, not by this page, and the only way round that would be downloading
   the VOD — the exact line the section above refuses to cross. So a Twitch
   link gets the route that works instead of "that does not look like a
   YouTube link": export the VOD to YouTube from Twitch's own Video Producer
   if it is your stream, or paste the streamer's YouTube mirror if it is not.
   A clips.twitch.tv link is told it is already a clip.

   WHY THE TOKEN CAP IS 4000 AND NOT 1500

   nova.js retries anything that stops at MAX_TOKENS with three times the
   budget, so an answer that overruns bills four times over and says nothing
   about it. This answer is a long JSON array by design, so it is given room
   once instead of being clipped and bought twice.

   GOES WITH: nova.js (ncAsk learned opts.video), trends-nav.js (the rail row
   and the route), trends.html (loads this), sw.js (cache bump). ai-worker.js
   is UNCHANGED — it already passes contents through untouched, so there is
   nothing to redeploy.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_CLIPPER) return;

  var WINDOW     = 7200;       /* seconds one pass may watch */
  /* six hours, before anyone asks for more. Up here because the line below uses
     it: declared further down it was still nothing when it was read, so a five
     hour stream was watched for two and called finished. */
  var MAX_PASSES = 3;

  var S = { url: '', id: '', busy: false, err: '', data: null,
            sort: 'score', want: '30-60', mine: false,
            /* multi-pass: which pass is running, how many there are, and what
               has already come back so a long watch shows its work */
            pass: 0, passes: 0, total: 0, cap: MAX_PASSES, kind: 'yt',
            /* HOW LONG IT ACTUALLY TAKES, shown rather than predicted.
               Asked directly: "how much time it takes to read the whole
               video". The honest answer is that it depends on Google — the
               video is watched at their end and nothing here can measure it
               in advance. So the page counts, and after one run somebody
               knows their own number instead of my estimate. */
            t0: 0, took: 0 };
  var tick = 0;
  var BOX = null;

  /* nova.js owns the dictionary; this panel only asks it. The fallback is the
     exact English the key replaced, so a page where nova.js has not finished
     loading still reads properly rather than showing a key name. */
  function t(key, fallback) {
    try {
      if (typeof window.tr === 'function') {
        var v = window.tr(key);
        if (v) return v;
      }
    } catch (e) {}
    return fallback;
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return window.ncEscape(s); }
  /* Hours only once there are hours. A clip reads 0:42, a two-hour stream
     reads 2:00:00 — the first version printed that as 120:00, which is a
     number nobody has ever written down about a video. */
  function clock(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h) return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    return m + ':' + String(s).padStart(2, '0');
  }
  function tags(c) {
    /* a list, or all of them in one string: "#skate #fail" */
    var h = c.hashtags; if (!Array.isArray(h)) h = String(h == null ? '' : h).split(/[\s,]+/);
    return h.map(function (t) { return String(t == null ? '' : t).replace(/^#+/, '').trim(); }).filter(Boolean)
      .map(function (t) { return '#' + t; }).join(' ');
  }

  /* Every shape a teenager will actually paste: the long one, the share one,
     the one with a playlist glued on, the one copied out of the app with a
     timestamp already in it. */
  /* WHAT A TWITCH LINK CAN AND CANNOT DO HERE.

     Asked for directly: "you need to paste links accept youtube and twitch".
     Recognising the link is easy and worth doing — pasting a Twitch VOD and
     being told "that does not look like a YouTube link" is the wrong answer
     to the right idea. Watching it is a different matter.

     Gemini watches a video by being handed a URL that Google fetches at their
     end, and the only URLs it accepts that way are public YouTube ones. A
     Twitch VOD is refused — not by this page, by Google. Nothing in this file
     can change that, and pretending otherwise would mean downloading the VOD,
     which is the exact line the top of this file refuses to cross.

     So a Twitch link gets the truthful route instead of a dead end. Both of
     these are things streamers do already and neither needs anything
     downloaded:

       · Twitch's own Video Producer exports a VOD straight to YouTube. That
         is a button on the streamer's own dashboard, and the export is public
         by default, which is exactly what this needs.
       · Most streamers already mirror their VODs to a YouTube channel. The
         link to that mirror works here today.

     For somebody clipping their OWN stream the first route is a two-minute
     job. For somebody clipping a streamer they watch, the second is usually
     already done. */
  function twitchId(raw) {
    var u = String(raw || '').trim();
    var m = u.match(/twitch\.tv\/videos\/(\d+)/i);
    if (m) return { kind: 'vod', id: m[1] };
    m = u.match(/twitch\.tv\/[^\/]+\/clip\/([\w-]+)/i) || u.match(/clips\.twitch\.tv\/([\w-]+)/i);
    if (m) return { kind: 'clip', id: m[1] };
    if (/twitch\.tv\//i.test(u)) return { kind: 'other', id: '' };
    return null;
  }

  /* The sentence for a link this page cannot watch. One place, so the Twitch
     case never falls back to "that does not look like a YouTube link". */
  function linkHelp(raw) {
    var tw = twitchId(raw);
    if (tw) {
      if (tw.kind === 'clip') {
        return 'That is a Twitch clip, which is already a clip \u2014 there is nothing in it ' +
               'to find. Paste the full VOD, or the YouTube upload of it.';
      }
      if (tw.kind === 'other') {
        return 'That is a Twitch channel rather than a video. Open the VOD you want and ' +
               'paste that link \u2014 then read the note below about Twitch.';
      }
      return 'Twitch VODs cannot be watched directly: Google fetches the video itself and only ' +
             'accepts public YouTube links, so nothing here can open twitch.tv. Two ways round ' +
             'it, both normal: export the VOD to YouTube from Twitch\u2019s own Video Producer ' +
             'if it is your stream, or paste the streamer\u2019s YouTube upload of it if it is not.';
    }
    return 'That does not look like a YouTube link. Paste the whole thing from the address bar.';
  }

  function videoId(raw) {
    var u = String(raw || '').trim();
    if (!u) return '';
    if (/^[\w-]{11}$/.test(u)) return u;
    var m = u.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
    return m ? m[1] : '';
  }

  /* -------------------------------------------------------------------------
     STYLE
     Only the clip cards. The heading, the lede and .card come from the Studio
     panel stylesheet in trends-nav.js, so this panel looks like the eight next
     to it rather than like a guest.
     ----------------------------------------------------------------------- */
  function styles() {
    if (document.getElementById('ncclip-style')) return;
    var st = document.createElement('style');
    st.id = 'ncclip-style';
    st.textContent =
      '.ncclip-find{display:flex;gap:8px;flex-wrap:wrap}' +
      '.ncclip-find input{flex:1 1 220px;min-width:0;padding:11px 13px;border-radius:11px;' +
        'background:var(--nc-sunk,#070910);border:1px solid var(--nc-line,rgba(120,140,255,.3));' +
        'color:inherit;font:inherit;font-size:15px}' +
      '.ncclip-go{padding:11px 18px;border:0;border-radius:11px;cursor:pointer;font-weight:700;' +
        'background:linear-gradient(90deg,#6C5CE7,#00D2FF);color:#04121a;font:inherit;' +
        'font-weight:700}' +
      '.ncclip-clear{padding:11px 14px;border-radius:11px;cursor:pointer;font:inherit;font-size:13px;' +
        'background:transparent;color:inherit;border:1px solid var(--nc-line,rgba(120,140,255,.34))}' +
      '.ncclip-go[disabled]{opacity:.55;cursor:default}' +
      '.ncclip-opts{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin-top:12px;' +
        'font-size:12.5px;opacity:.78}' +
      '.ncclip-opts select{padding:7px 9px;border-radius:9px;' +
        'background:var(--nc-sunk,#070910);border:1px solid var(--nc-line,rgba(120,140,255,.3));' +
        'color:inherit;font:inherit;font-size:12.5px}' +
      '.ncclip-opts label{display:flex;gap:6px;align-items:center}' +
      '.ncclip-note{margin:12px 0 0;padding:11px 13px;border-radius:11px;font-size:12.5px;' +
        'line-height:1.55;background:rgba(180,83,9,.12);' +
        'border:1px solid rgba(251,191,36,.3);color:#B45309}' +
      'html[data-theme="dark"] .ncclip-note{color:#FDE68A}' +
      '.ncclip-msg{margin:14px 0 0;font-size:13px;opacity:.7}' +
      '.ncclip-chap{margin:22px 0 10px;font-size:12px;letter-spacing:.07em;' +
        'text-transform:uppercase;color:#7FB2FF;font-weight:700}' +
      '.ncclip-card{display:flex;gap:14px;padding:14px;margin-top:10px;border-radius:14px;' +
        'background:var(--nc-panel,#0F1322);border:1px solid var(--nc-line,rgba(255,255,255,.1))}' +
      '.ncclip-rank{flex:0 0 auto;width:44px;text-align:center}' +
      '.ncclip-rank .n{font-size:12px;opacity:.6;font-weight:700}' +
      '.ncclip-score{font-weight:700;font-size:20px;line-height:1.1;font-family:inherit;margin-top:4px}' +
      '.ncclip-score small{display:block;font-size:10px;font-weight:600;opacity:.6}' +
      '.ncclip-hi{color:#10B981}.ncclip-mid{color:#D97706}.ncclip-lo{opacity:.6}' +
      'html[data-theme="dark"] .ncclip-hi{color:#34D399}' +
      'html[data-theme="dark"] .ncclip-mid{color:#FBBF24}' +
      '.ncclip-main{flex:1 1 auto;min-width:0}' +
      '.ncclip-t{font-size:14.5px;font-weight:700;line-height:1.35}' +
      '.ncclip-when{font-size:12px;opacity:.65;margin-top:3px;font-variant-numeric:tabular-nums}' +
      '.ncclip-why{font-size:12.5px;opacity:.82;margin-top:8px;line-height:1.55}' +
      '.ncclip-hook{font-size:12.5px;margin-top:8px;padding:9px 11px;border-radius:10px;' +
        'background:var(--nc-sunk,#070910);border-left:2px solid #6C5CE7;line-height:1.5}' +
      '.ncclip-cap{font-size:12px;opacity:.82;margin-top:8px;word-break:break-word}' +
      '.ncclip-tags{color:#7FB2FF}' +
      '.ncclip-acts{display:flex;gap:7px;flex-wrap:wrap;margin-top:11px}' +
      '.ncclip-acts button{padding:7px 12px;border-radius:9px;' +
        'border:1px solid var(--nc-line,rgba(120,140,255,.34));' +
        'background:var(--nc-sunk,#141A2E);color:inherit;cursor:pointer;' +
        'font:inherit;font-weight:650;font-size:12px}' +
      '.ncclip-acts button.pri{border:0;background:linear-gradient(90deg,#6C5CE7,#00D2FF);' +
        'color:#04121a}' +
      '.ncclip-acts button[disabled]{opacity:.55;cursor:default}' +
      '.ncclip-play{margin-top:10px;width:100%;aspect-ratio:16/9;border:0;border-radius:11px;' +
        'background:#000}' +
      '@media(max-width:560px){.ncclip-card{flex-direction:column;gap:10px}' +
        '.ncclip-rank{display:flex;align-items:baseline;gap:8px;width:auto;text-align:left}' +
        '.ncclip-score{margin-top:0}.ncclip-score small{display:inline;margin-left:4px}}';
    document.head.appendChild(st);
  }

  /* The line that is shown every time and cannot be dismissed. It changes with
     whose video it is, because the answer genuinely changes. */
  function noteHTML() {
    if (S.mine) {
      return t('st_clip_note_mine',
        'You have told NovaClip this is <b>your own video</b>. The timestamps below are a ' +
        'cut list — take them to the Editor and cut away. If it is not yours, untick that ' +
        'box: what comes back is then a plan for your own version, not something to re-upload.');
    }
    return t('st_clip_note_theirs',
      'The video stays on YouTube. NovaClip never downloads it, never re-cuts it and ' +
      'never posts it — re-uploading somebody else’s video is theirs to allow, not ' +
      'ours, and there is no clip length that makes it legal. What you get is the ' +
      '<b>brief</b>: which moments work, why, and what to say, so you can make your own.');
  }

  /* -------------------------------------------------------------------------
     THE ASK
     ----------------------------------------------------------------------- */
  /* THE TWO LIMITS, AND WHY EACH ONE IS WHERE IT IS.

     TWO HOURS AT THE TOP is enforced for real, by videoTo below — Gemini
     simply stops watching at 7200 seconds, so a four-hour stream is billed as
     two hours and answers about the first half rather than running up a bill
     nobody agreed to. It is a cap on the watching, not a refusal: paste a long
     stream and you get the first two hours, and the page says so.

     TWO MINUTES AT THE BOTTOM is a refusal, and it is a judgement about the
     answer rather than the cost. Under two minutes there is no long video to
     find the good part OF — the whole thing is already the clip, and what
     comes back is three overlapping windows onto the same ninety seconds, each
     with a confident score. That is worse than nothing because it looks like
     an answer.

     The length is read off the video by the model, not looked up: the only
     place a duration could otherwise come from is YouTube's Data API, which
     would mean a new endpoint on ai-worker.js and a redeploy — and the whole
     point of this feature is that it needed neither. */
  /* ONE PASS IS TWO HOURS. A STREAM IS NOT.

     Gemini stops watching somewhere past two hours, so the first version
     asked for 0..7200 and left it there: paste a five-hour stream and you got
     the first two hours with a note apologising for the rest. For the videos
     this feature is actually for — a 2 to 5 hour stream — that threw away
     more than half the material, and the back half of a stream is where the
     run usually ends.

     So a long video is watched in WINDOWs, one call each, and the answers are
     stitched together. Three calls cover six hours. Each call is billed for
     the seconds it watches, so this costs what watching the whole stream
     costs — there is no trick that makes five hours cost two. What there is
     instead is a passes control, so somebody can say "just the first two
     hours" and pay for that deliberately rather than by surprise. */
  var HARD_PASSES = 6;         /* twelve; past this it is not a stream */
  var MIN_SECONDS = 120;       /* under this there is nothing to find */
  var MAX_SECONDS = WINDOW;    /* kept: what ONE pass covers */

  function prompt(from) {
    var band = S.want === '15-30' ? '15 to 30 seconds'
             : S.want === '60-90' ? '60 to 90 seconds' : '30 to 60 seconds';
    /* WINDOWED PASSES REPORT RELATIVE TIMES, AND THE PAGE ADDS THE OFFSET.

       Asking for absolute times on a windowed pass is the obvious thing and
       it is a trap: the model is shown a clip of the video starting at the
       offset, so "absolute" means guessing at a number it was never told.
       Relative is the thing it can actually see, and the addition is
       arithmetic this page can do without being wrong. */
    var win = from > 0
      ? 'You are being shown ONE SEGMENT of a longer video. It begins at ' + clock(from) +
        ' into the full video. Every start and end you report must be seconds from the ' +
        'START OF THIS SEGMENT, not from the start of the full video — this page adds the ' +
        'offset itself.\n\n'
      : '';
    return win +
      'FIRST, the length. Report how long this video is in seconds as "seconds". If it is ' +
      'under ' + MIN_SECONDS + ' seconds, answer {"seconds":<the length>,"chapters":[]} and ' +
      'nothing else — do not find clips in it. A video that short is already the clip, and ' +
      'cutting it up produces three overlapping windows onto the same moment.\n\n' +
      (from > 0 ? '' :
        'If this is a long stream, "seconds" is the length of the WHOLE video even though you ' +
        'may only have been shown part of it. That number decides how much of it gets ' +
        'watched, so do not report the length of the part you were given.\n\n') +
      'You are finding the moments in this video that would work as standalone short ' +
      'videos for a teenage creator. Watch it properly — do not guess from the title.\n\n' +
      'Each clip must be ' + band + ' long and must make sense on its own to somebody who has ' +
      'never seen the rest. A clip that needs the previous ten minutes explained is a bad clip ' +
      'however funny it is.\n\n' +
      'Score each one out of 100 on whether a stranger would stop scrolling for it. Be hard: ' +
      'most moments in most videos are not worth clipping, and a list where everything scores ' +
      '80 is useless. Use the full range.\n\n' +
      'Group them into chapters that describe what that stretch of the video is about.\n\n' +
      'Answer with ONE line of JSON and nothing else:\n' +
      '{"video":"<what the video is, max 12 words>","seconds":<how long the video is>,' +
      '"chapters":[{"name":"<max 8 words>","clips":[' +
      '{"start":<seconds>,"end":<seconds>,"title":"<max 7 words, how a clipper would title it>",' +
      '"score":<0-100>,"why":"<why it stops the scroll, max 30 words>",' +
      '"hook":"<the words actually said in the first seconds, quoted from the video>",' +
      '"caption":"<a caption for the post, max 25 words>",' +
      '"hashtags":["<no # sign>","…up to 5"]}]}]}\n' +
      'start and end are seconds from the beginning of the video, as numbers.\n' +
      'Order the clips inside each chapter by where they happen, not by score.' +
      /* the hook is a quote, so it stays in the language it was said in */
      (typeof window.langInstruction === 'function' ? '\n' + window.langInstruction().trim() + ' Keep the JSON names in English, and quote every hook exactly as it was said.' : '');
  }

  /* One pass. Resolves with the parsed object, or rejects with a sentence. */
  function watch(id, from, to) {
    return window.ncAsk(prompt(from), {
      video: 'https://www.youtube.com/watch?v=' + id,
      videoFrom: from,
      videoTo: to,
      maxTokens: 4000,
      temperature: 0.4
    }).then(function (r) {
      if (!r || r.err) {
        var why = (r && r.err) || 'The AI did not answer.';
        /* About the VIDEO. "The model is temporarily unavailable" is not, and it
           used to blame a video there was nothing wrong with. */
        if (/\b(?:private|unlisted)\b|\bnot\b[^.]*\bpublic\b|\bvideo\b[^.]*\bunavailable\b|caller does not have permission/i.test(why)) {
          why = 'Google could not open that video. It has to be a PUBLIC YouTube video — ' +
                'unlisted and private ones are refused, and so are videos that are age-gated ' +
                'or blocked in some countries.';
        }
        throw new Error(why);
      }
      var m = String(r.text || '').match(/\{[\s\S]*\}/);
      if (!m) throw new Error('The AI answered, but not in the shape this page can read. Try again.');
      var o;
      try { o = JSON.parse(m[0]); }
      catch (e) { try { o = JSON.parse(m[0].replace(/,(\s*[}\]])/g, '$1')); } catch (e2) {} }   /* a comma too many is not a missing half */
      if (!o) { throw new Error('The AI\u2019s answer was cut off halfway. Try again, or watch fewer hours at once.'); }
      return o;
    });
  }

  /* Seconds, however the model wrote them: 754, "754", "12:34" or "1:02:03". */
  function secsOf(v) {
    if (typeof v === 'number') return isFinite(v) ? v : NaN;
    var s = String(v == null ? '' : v).trim().replace(/s$/i, '');
    if (/^\d+(?::\d{1,2}){1,2}(?:\.\d+)?$/.test(s)) return s.split(':').reduce(function (n, x) { return n * 60 + (+x); }, 0);
    return s === '' ? NaN : +s;
  }

  /* Fold one pass into what is already there, moving its times into the whole
     video's clock. Chapters are kept separate rather than merged by name: two
     passes an hour apart can both be called "the run", and collapsing them
     would put clips from 0:20 and 3:40 under one heading.

     THE TIMES ARE CHECKED, because the model is guessing at them. A clip has to
     be inside the stretch that was watched and inside the video; one that runs
     over the end is cut there. A pass that answered in the whole video's clock,
     which it is told not to do, is recognised and not moved twice. And the same
     moment found again, in the next pass or under another chapter, is kept
     once, with the better score. */
  var LONGEST = { '15-30': 30, '30-60': 60, '60-90': 90 };
  function absorb(into, part, from, to) {
    var len = Math.max(0, (to || from + WINDOW) - from), most = LONGEST[S.want] || 60;
    var chapters = (part && Array.isArray(part.chapters)) ? part.chapters : [], all = [];
    chapters.forEach(function (ch, n) {
      ((ch && Array.isArray(ch.clips)) ? ch.clips : []).forEach(function (c) {
        if (!c || typeof c !== 'object') return;
        var a = secsOf(c.start), b = secsOf(c.end);
        if (isFinite(a) && isFinite(b) && a >= 0 && b > a) all.push({ n: n, a: a, b: b, c: c });
      });
    });
    var whole = from > 0 && all.length > 0 && all.every(function (x) { return x.a >= from - 1; }) &&
                all.some(function (x) { return x.a > len; });
    var kept = {};
    all.forEach(function (x) {
      var a = x.a + (whole ? 0 : from), b = x.b + (whole ? 0 : from);
      if (a >= from + len) return;
      b = Math.min(b, from + len);
      if (b - a > most * 2) b = a + most;            /* asked for a short clip, given a chapter */
      if (b - a < 3) return;
      var score = Math.max(0, Math.min(100, Math.round(+x.c.score) || 0));
      var clip = Object.assign({}, x.c, { start: a, end: b, score: score }), beaten = false;
      function again(list) {
        return list.filter(function (o) {
          var over = Math.min(o.end, b) - Math.max(o.start, a);
          if (over <= Math.min(o.end - o.start, b - a) / 2) return true;
          if (o.score >= score) { beaten = true; return true; }
          return false;
        });
      }
      into.chapters.forEach(function (ch) { ch.clips = again(ch.clips); });
      Object.keys(kept).forEach(function (k) { kept[k] = again(kept[k]); });
      if (!beaten) (kept[x.n] = kept[x.n] || []).push(clip);
    });
    Object.keys(kept).forEach(function (k) {
      if (kept[k].length) into.chapters.push({ name: chapters[k].name || '', clips: kept[k], from: from });
    });
    into.chapters = into.chapters.filter(function (ch) { return ch.clips.length; });
    if (!into.video && part && part.video) into.video = String(part.video);
  }

  function run() {
    if (S.busy) return;                  /* Enter in the link box started a second paid read */
    var id = videoId(S.url);
    if (!id) {
      S.err = linkHelp(S.url);
      render(); return;
    }
    if (typeof window.ncAsk !== 'function') {
      S.err = 'The AI is not loaded on this page, so nothing can be watched.';
      render(); return;
    }
    S.id = id; S.err = ''; S.data = null; S.busy = true;
    S.pass = 1; S.passes = 1; S.total = 0;
    S.t0 = Date.now(); S.took = 0;
    clearInterval(tick);
    /* A second is the right grain: the number is minutes long and a counter
       that flickers reads as noise. */
    tick = setInterval(function () {
      /* only the clock: drawing the form again took away what was being typed */
      var c = S.busy && BOX && BOX.querySelector('.ncclip-secs');
      if (c) c.textContent = clock((Date.now() - S.t0) / 1000);
    }, 1000);
    render();

    var merged = { video: '', seconds: 0, chapters: [] };

    /* The first pass does double duty: it reports how long the whole video is,
       which is what decides whether there are any more passes to run. */
    watch(id, 0, WINDOW).then(function (first) {
      merged.seconds = Math.max(0, secsOf(first.seconds) || 0);
      S.total = merged.seconds;
      absorb(merged, first, 0, merged.seconds ? Math.min(WINDOW, merged.seconds) : WINDOW);

      var want = Math.ceil(merged.seconds / WINDOW) || 1;
      var passes = Math.max(1, Math.min(want, S.cap, HARD_PASSES));
      S.passes = passes;

      /* Sequential, not parallel. Three two-hour video calls fired at once is
         a good way to meet a rate limit, and the page has nothing useful to
         do with the time it would save. */
      var chain = Promise.resolve();
      for (var i = 1; i < passes; i++) {
        (function (n) {
          chain = chain.then(function () {
            S.pass = n + 1;
            render();
            var from = n * WINDOW;
            var to = Math.min(from + WINDOW, merged.seconds || (from + WINDOW));
            return watch(id, from, to).then(function (part) { absorb(merged, part, from, to); });
          });
        })(i);
      }
      return chain.then(function () { return merged; });
    }).then(function (all) {
      S.busy = false; S.took = Date.now() - S.t0; clearInterval(tick);
      /* How much of the video the answer actually covers, so the page can say
         so instead of letting a list that stops at 4:00:00 look like silence. */
      all.covered = Math.min(all.seconds || 0, S.passes * WINDOW);
      S.data = all;
      render();
    }).catch(function (e) {
      S.busy = false; S.took = Date.now() - S.t0; clearInterval(tick);
      /* A later pass failing still leaves real clips from the earlier ones.
         Throwing them away to show an error would be the wrong trade. */
      if (merged.chapters.length) {
        merged.covered = S.pass > 1 ? (S.pass - 1) * WINDOW : WINDOW;
        S.data = merged;
        S.err = 'Watching stopped after ' + clock(merged.covered) + ': ' +
                (e && e.message ? e.message : 'the AI did not answer') +
                ' The clips below are from the part that did get watched.';
      } else {
        S.err = (e && e.message) || 'The AI did not answer.';
      }
      render();
    });
  }

  /* -------------------------------------------------------------------------
     RENDER
     ----------------------------------------------------------------------- */
  function allClips() {
    var out = [];
    ((S.data && S.data.chapters) || []).forEach(function (ch) {
      (ch.clips || []).forEach(function (c) { out.push({ ch: ch.name || '', c: c }); });
    });
    return out;
  }

  function scoreClass(n) {
    return n >= 75 ? 'ncclip-hi' : n >= 55 ? 'ncclip-mid' : 'ncclip-lo';
  }

  function flash(btn, text, was) {
    btn.textContent = text;
    setTimeout(function () { btn.textContent = was; }, 1700);
  }

  function copyText(btn, text, was) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { flash(btn, t('st_clip_copied', 'Copied'), was); },
        function () { flash(btn, t('st_clip_nocopy', 'Could not copy'), was); });
    } else flash(btn, t('st_clip_nocopy', 'Could not copy'), was);
  }

  function card(c, rank) {
    var wrap = el('div', 'ncclip-card');
    var secs = Math.max(0, Math.round((c.end || 0) - (c.start || 0)));
    var sc = Math.max(0, Math.min(100, Math.round(c.score || 0)));

    var left = el('div', 'ncclip-rank');
    left.innerHTML = '<div class="n">#' + rank + '</div>' +
      '<div class="ncclip-score ' + scoreClass(sc) + '">' + sc + '<small>/ 100</small></div>';

    var main = el('div', 'ncclip-main');
    main.appendChild(el('div', 'ncclip-t', esc(c.title || 'Untitled moment')));
    main.appendChild(el('div', 'ncclip-when',
      clock(c.start) + ' – ' + clock(c.end) + ' · ' + secs + 's'));
    if (c.why) main.appendChild(el('div', 'ncclip-why', esc(c.why)));
    if (c.hook) main.appendChild(el('div', 'ncclip-hook', '“' + esc(c.hook) + '”'));
    if (c.caption) {
      var tg = tags(c);
      main.appendChild(el('div', 'ncclip-cap',
        esc(c.caption) + (tg ? ' <span class="ncclip-tags">' + esc(tg) + '</span>' : '')));
    }

    var acts = el('div', 'ncclip-acts');

    var play = el('button', 'pri', '▶ ' + esc(t('st_clip_watch', 'Watch this bit')));
    play.type = 'button';
    play.onclick = function () {
      var old = main.querySelector('iframe');
      if (old) { old.remove();
        play.textContent = '▶ ' + t('st_clip_watch', 'Watch this bit'); return; }
      var f = document.createElement('iframe');
      f.className = 'ncclip-play';
      f.allow = 'accelerometer; clipboard-write; encrypted-media; picture-in-picture';
      f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.allowFullscreen = true;
      f.src = 'https://www.youtube-nocookie.com/embed/' + S.id +
              '?start=' + Math.round(c.start || 0) + '&end=' + Math.round(c.end || 0) +
              '&autoplay=1&rel=0';
      main.appendChild(f);
      play.textContent = '✕ ' + t('st_clip_close', 'Close the player');
    };
    acts.appendChild(play);

    var cap = el('button', '', esc(t('st_clip_copycap', 'Copy the caption')));
    cap.type = 'button';
    cap.onclick = function () {
      var tg = tags(c);
      copyText(cap, (tg ? (c.caption || '') + '\n\n' + tg : (c.caption || '')),
               t('st_clip_copycap', 'Copy the caption'));
    };
    acts.appendChild(cap);

    /* Only on your own footage is a timestamp a cut. On somebody else's it is
       a brief, so the button is not offered at all rather than being offered
       and then refusing. */
    if (S.mine) {
      var cut = el('button', '', '✂ ' + esc(t('st_clip_inout', 'Copy the in/out')));
      cut.type = 'button';
      cut.onclick = function () {
        copyText(cut, clock(c.start) + ' - ' + clock(c.end) + '  ' + (c.title || ''),
                 '✂ ' + t('st_clip_inout', 'Copy the in/out'));
      };
      acts.appendChild(cut);
    }

    main.appendChild(acts);
    wrap.appendChild(left);
    wrap.appendChild(main);
    return wrap;
  }

  /* One answer that cannot be drawn is one card missing, not all of them. */
  function put(host, c, rank) { try { host.appendChild(card(c, rank)); } catch (e) {} }

  function render() {
    if (!BOX) return;
    var host = BOX.querySelector('.ncclip-body');
    if (!host) return;
    var typing = document.activeElement, at = typing && typing.type === 'url' && host.contains(typing) ? typing.selectionStart || 0 : -1;
    host.innerHTML = '';

    var find = el('div', 'ncclip-find');
    var input = el('input');
    input.type = 'url';
    input.placeholder = t('st_clip_paste', 'Paste a YouTube link…');
    /* kept as it is typed (NC_STUDIO_KEEP, trends-nav.js): another row, a
       reload or a redraw of this one does not empty it */
    var keep = window.NC_STUDIO_KEEP;
    if (!S.url && keep) S.url = keep.get('clipper') || '';
    input.value = S.url;
    input.oninput = function () { S.url = input.value; if (keep) keep.put('clipper', S.url); };
    input.setAttribute('aria-label', 'YouTube video link');
    var go = el('button', 'ncclip-go', S.busy ? t('st_clip_watching', 'Watching…')
                                              : t('st_clip_find', 'Find the clips'));
    go.type = 'button';
    go.disabled = S.busy;
    find.appendChild(input); find.appendChild(go);
    if (keep) find.appendChild(keep.clearButton('ncclip-clear', 'clipper', function () { S.url = input.value = ''; input.focus(); }));
    host.appendChild(find);

    var opts = el('div', 'ncclip-opts');

    var lenWrap = el('label', '', esc(t('st_clip_len', 'Clip length')) + ' ');
    var len = el('select');
    [['15-30', '15–30s'], ['30-60', '30–60s'], ['60-90', '60–90s']].forEach(function (o) {
      var op = el('option', '', o[1]);
      op.value = o[0];
      if (o[0] === S.want) op.selected = true;
      len.appendChild(op);
    });
    len.onchange = function () { S.want = len.value; };
    lenWrap.appendChild(len);
    opts.appendChild(lenWrap);

    /* HOW MUCH OF IT TO WATCH, said in hours because that is how somebody
       thinks about a stream, and shown before the run rather than after it.
       Each pass is a separate billed call over two hours of video, so this is
       the one control on the page that changes what the answer costs — which
       is why it is a choice and not a silent default. */
    var hrsWrap = el('label', '', esc(t('st_clip_hours', 'Watch')) + ' ');
    var hrs = el('select');
    [[1, 'first 2 hours'], [2, 'first 4 hours'], [3, 'first 6 hours'],
     [4, 'first 8 hours'], [6, 'up to 12 hours']].forEach(function (o) {
      var op = el('option', '', o[1]);
      op.value = String(o[0]);
      if (o[0] === S.cap) op.selected = true;
      hrs.appendChild(op);
    });
    hrs.onchange = function () { S.cap = Math.max(1, Math.min(HARD_PASSES, parseInt(hrs.value, 10) || 1)); };
    hrsWrap.appendChild(hrs);
    opts.appendChild(hrsWrap);

    if (S.data) {
      var sortWrap = el('label', '', esc(t('st_clip_sort', 'Sort by')) + ' ');
      var sort = el('select');
      [['score', t('st_clip_score', 'Score')], ['time', t('st_clip_time', 'Time')]].forEach(function (o) {
        var op = el('option', '', o[1]);
        op.value = o[0];
        if (o[0] === S.sort) op.selected = true;
        sort.appendChild(op);
      });
      sort.onchange = function () { S.sort = sort.value; render(); };
      sortWrap.appendChild(sort);
      opts.appendChild(sortWrap);
    }

    var mineWrap = el('label');
    var mine = el('input');
    mine.type = 'checkbox';
    mine.checked = S.mine;
    mine.onchange = function () { S.mine = mine.checked; render(); };
    mineWrap.appendChild(mine);
    mineWrap.appendChild(document.createTextNode(' ' + t('st_clip_mine', 'This is my own video')));
    opts.appendChild(mineWrap);
    host.appendChild(opts);

    host.appendChild(el('div', 'ncclip-note', noteHTML()));

    var start = function () {
      S.url = input.value.trim();
      if (!S.url) { input.focus(); return; }
      run();
    };
    go.onclick = start;
    input.onkeydown = function (e) { if (e.key === 'Enter') start(); };

    if (at >= 0) { input.focus(); try { input.setSelectionRange(at, at); } catch (e) {} }

    if (S.busy) {
      var msg = t('st_clip_busy',
        'Google is watching the whole video. On a long one this takes a minute — ' +
        'it is reading it, not searching for it.');
      /* On a stream this runs for several minutes across several calls, and a
         single unchanging sentence for that long reads as a hang. Say which
         pass is running and what part of the video it is on. */
      if (S.passes > 1) {
        var from = (S.pass - 1) * WINDOW;
        msg = 'Watching ' + clock(from) + '–' + clock(Math.min(from + WINDOW, S.total || from + WINDOW)) +
              ' — pass ' + S.pass + ' of ' + S.passes + '. Each one is a separate read of the video, ' +
              'so a long stream takes a few minutes.';
      }
      var secs = Math.round((Date.now() - S.t0) / 1000);
      host.appendChild(el('p', 'ncclip-msg',
        esc(msg) + ' <b class="ncclip-secs">' + clock(secs) + '</b> so far.'));
      return;
    }
    /* A pass that failed is said, and the clips the others found are still
       shown: this used to stop at the sentence promising them. */
    if (S.err) host.appendChild(el('p', 'ncclip-msg', esc(S.err)));
    if (!S.data) return;

    var flat = allClips();
    var secs = Math.round(S.data.seconds || 0);

    /* Too short, and say which it was rather than "no clips found" — the
       difference between "your video is 90 seconds" and "the AI found
       nothing" is the difference between knowing what to do next and not. */
    if (!flat.length && secs > 0 && secs < MIN_SECONDS) {
      host.appendChild(el('div', 'ncclip-note',
        t('st_clip_short',
          'That video is <b>{d}</b> long, and the clipper needs at least <b>two minutes</b> to ' +
          'work with. Under that there is no long video to find the good part of — the whole ' +
          'thing is already the clip. Paste something longer.')
          .replace('{d}', clock(secs))));
      return;
    }
    if (!flat.length) {
      host.appendChild(el('p', 'ncclip-msg',
        esc(t('st_clip_nothing', 'Nothing in that video came back as worth clipping.'))));
      return;
    }

    if (S.data.video) {
      host.appendChild(el('p', 'ncclip-msg',
        '<b>' + esc(S.data.video) + '</b>' +
        (secs ? ' · ' + t('st_clip_dur', '{d} long').replace('{d}', clock(secs)) : '') +
        ' — ' + t(flat.length === 1 ? 'st_clip_found1' : 'st_clip_found',
                  flat.length === 1 ? '{n} moment worth cutting' : '{n} moments worth cutting')
                  .replace('{n}', flat.length) + '.'));
    }

    /* Only when the answer really does stop short of the end. A five-hour
       stream watched in three passes needs no apology; a five-hour stream
       capped at one pass does, because a list that stops at 2:00:00 otherwise
       looks like the back half had nothing in it. */
    var covered = S.data.covered || 0;
    if (secs > 0 && covered > 0 && covered < secs - 30) {
      host.appendChild(el('div', 'ncclip-note',
        'That video is <b>' + clock(secs) + '</b> long and the <b>first ' + clock(covered) +
        '</b> were watched. Everything below comes from that part. ' +
        (S.cap * WINDOW >= secs ? 'Run it again to reach the rest.' : 'Raise the hours above and run it again to reach the rest.')));
    } else if (secs > WINDOW) {
      host.appendChild(el('div', 'ncclip-note',
        'All <b>' + clock(secs) + '</b> watched, in ' + S.passes + ' passes' +
        (S.took ? ', in <b>' + clock(Math.round(S.took / 1000)) + '</b>' : '') + '.'));
    }

    if (S.sort === 'score') {
      host.appendChild(el('div', 'ncclip-chap', esc(t('st_clip_best', 'Best first'))));
      flat.slice().sort(function (a, b) { return (b.c.score || 0) - (a.c.score || 0); })
        .forEach(function (x, i) { put(host, x.c, i + 1); });
      return;
    }

    var n = 0;
    (S.data.chapters || []).forEach(function (ch) {
      if (!ch.clips || !ch.clips.length) return;
      host.appendChild(el('div', 'ncclip-chap', esc(ch.name || 'Chapter')));
      ch.clips.slice().sort(function (a, b) { return (a.start || 0) - (b.start || 0); })
        .forEach(function (c) { put(host, c, ++n); });
    });
  }

  /* -------------------------------------------------------------------------
     MOUNT — trends-nav.js hands us the panel box and we fill it. Guarded the
     same way the other panels are, so coming back to the route keeps whatever
     was already found rather than rebuilding an empty form.
     ----------------------------------------------------------------------- */
  function mount(box) {
    if (box.dataset.view === 'clipper') { BOX = box; return; }
    box.dataset.view = 'clipper';
    styles();
    BOX = box;
    box.innerHTML =
      '<h1 data-t="st_clipper_h">' + esc(t('st_clipper_h', 'AI Clipper')) + '</h1>' +
      '<p class="lede" data-t="st_clipper_p">' + t('st_clipper_p',
        'Paste a long video and NovaClip watches it, then tells you which moments would ' +
        'work on their own — where each one starts and ends, how strong it is, and what to ' +
        'put in the caption. It reads up to two hours, and needs the video to be at least ' +
        'two minutes long. Public YouTube videos only.') + '</p>' +
      '<div class="card"><div class="ncclip-body"></div></div>';
    render();
  }

  window.NC_CLIPPER = { mount: mount, render: render, state: S };
})();
