/* ============================================================================
   NOVACLIP — THE DIRECTOR
   ============================================================================
   "Make me an AI that edits for you." This is that, and it is deliberately
   not a button that runs off and changes your video.

   WHAT WAS ALREADY HERE, AND WHAT WAS NOT

   ai-edit.js can already carry out an edit: hand it
   [{tool, at, args}, ...] and it drives the editor's own store actions, the
   same ones the toolbar goes through, so undo and autosave behave normally
   afterwards. What it could not do was decide. Its plans came from
   publish.html, which analyses a finished video and suggests improvements —
   useful, and nothing to do with "cut the boring bit out of the middle".

   So the missing half was the asking. This file lets somebody say what they
   want in their own words, reads the timeline they actually have, asks the
   model for a plan in the exact vocabulary ai-edit.js understands, and shows
   that plan BEFORE anything moves.

   THE AI PROPOSES, THE PERSON DECIDES

   That line is on the ethics slide and it is not decoration, so this does not
   apply anything on its own. The plan is printed as a list of plain sentences
   with timecodes, and it stays a list until somebody presses Apply. After
   that, Undo puts the timeline back exactly — ai-edit.js snapshots the clips
   before it touches them, which is a real restore rather than a second edit
   that hopefully cancels the first.

   WHY THE PROMPT CARRIES THE TOOL LIST

   The model does not get to invent a tool. The names are read at runtime from
   NC_AI_EDIT.tools, so this file cannot drift out of step with what the
   editor can actually do: add a tool there and the prompt gains it on the
   next reload. A step naming anything else is dropped before it reaches
   apply(), with the reason shown, rather than being passed down to fail
   quietly as a no-op.

   WHAT IT WILL NOT DO

   Seven of ai-edit.js's sixteen tools need a person — choosing music, picking
   a sticker, pointing at the thing to remove, deciding what is worth cutting.
   Those come back as "this one is yours" with the tab that gets you there.
   An AI that silently skipped them would look like it had done the whole job.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_DIRECTOR) return;

  var MAX_STEPS = 10;          /* a plan, not a rewrite of the whole video */
  var MAX_ASK = 400;           /* characters of request */

  function store() { return window.__ncStore; }
  function ed() { return window.NC_AI_EDIT; }

  function esc(s) { return window.ncEscape(s); }
  function fmt(t) {
    t = Math.max(0, +t || 0);
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + (Math.round(s * 10) / 10);
  }

  /* ------------------------------------------------- the timeline, in words
     The model is told what is actually there. Without this it guesses times,
     and a plan whose steps land on empty timeline is a plan that does
     nothing — every tool but "text and titles" starts by finding the clip at
     a moment and gives up when there is none. */
  function timeline() {
    var s = store(), st = s && s.getState();
    if (!st || !st.clips || !st.clips.length) return null;
    var rows = st.clips.slice()
      .sort(function (a, b) { return a.start - b.start; })
      .map(function (c) {
        var bits = [c.kind, 'from ' + fmt(c.start) + ' to ' + fmt(c.start + c.duration)];
        if (c.kind === 'text' && c.text && c.text.content) {
          bits.push('reading "' + String(c.text.content).slice(0, 40) + '"');
        }
        var rate = c.speed && c.speed.rate;
        if (rate && rate !== 1) bits.push(rate + 'x speed');
        if (typeof c.volume === 'number' && c.volume === 0) bits.push('muted');
        return '- ' + bits.join(', ');
      });
    var end = st.clips.reduce(function (m, c) { return Math.max(m, c.start + c.duration); }, 0);
    return { text: rows.join('\n'), end: end, count: st.clips.length };
  }

  function prompt(ask, tl) {
    var tools = (ed() && ed().tools) || [];
    var hands = (ed() && ed().needsYou) || [];
    return [
      'You are editing a video on a timeline. Return a PLAN only — you are not',
      'writing prose and you are not explaining yourself.',
      '',
      'THE TIMELINE AS IT IS NOW (' + tl.count + ' clips, ending at ' + fmt(tl.end) + '):',
      tl.text,
      '',
      'WHAT THE PERSON ASKED FOR:',
      ask,
      '',
      'TOOLS YOU MAY USE. Use these names exactly, and no others:',
      tools.map(function (t) { return '- ' + t; }).join('\n'),
      '',
      'ARGUMENTS each tool takes, in "args":',
      '- text and titles: {"text":"the words","seconds":4}',
      '- zoom and reposition a clip: {"scale":1.35,"x":0,"y":0}   x and y are -1..1',
      '- speed up or slow down: {"rate":2}   0.1 to 4',
      '- crossfade, wipe, slide and zoom transitions: {"type":"fade","at":"in","seconds":0.5}',
      '  type is one of fade, dissolve, wipe, slide, zoom. at is "in" or "out".',
      '- colour: brightness, contrast, saturation, warmth:',
      '  {"brightness":0,"contrast":10,"saturation":15,"warmth":0}   each -100..100',
      '- filters including night vision and hologram: {"effect":"glitch","amount":60}',
      '- volume per clip and fade in / out: {"on":"video","volume":1,"fadeIn":0.4,"fadeOut":0.4}',
      '  on is "video" for the sound of a video clip, or "music" for a clip marked audio above.',
      '- split at the playhead: {}',
      '',
      'THESE NEED A PERSON and you must not plan them:',
      hands.map(function (t) { return '- ' + t; }).join('\n'),
      '',
      'RULES',
      '- Every step needs an "at" time in seconds that lands ON a clip that',
      '  exists above. A step on empty timeline does nothing.',
      '- At most ' + MAX_STEPS + ' steps. Fewer is better. Do not pad.',
      '- "do" is one short sentence a fourteen-year-old would understand,',
      '  saying what changes and why.',
      '- If the request cannot be done with these tools, return an empty steps',
      '  array and say why in "note". Do not substitute something else.',
      '',
      'Answer with JSON and nothing else:',
      '{"steps":[{"tool":"speed up or slow down","at":3.5,"do":"Speed the walk up so it does not drag.","args":{"rate":2}}],"note":""}'
    ].join('\n');
  }

  /* The model is asked for JSON and mostly sends JSON. Mostly is not a plan,
     so the fence and any chatter around it are stripped before parsing. */
  function parse(text) {
    var t = String(text || '').trim();
    t = t.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
  }

  function askModel(ask, tl) {
    var url = window.NC_AI_WORKER_URL;
    if (!url) return Promise.reject(new Error('nova.js did not load, so this page does not know where to ask.'));
    return Promise.resolve(window.ncAiHeaders ? window.ncAiHeaders() : { 'Content-Type': 'application/json' }).then(function (headers) { return fetch(url, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        provider: 'gemini',
        payload: {
          contents: [{ parts: [{ text: prompt(ask, tl) }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 900 }
        }
      })
    }); }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) {
        if (window.ncCareCard && window.ncCareCard(res, JSON.stringify(j))) throw new Error('Take a moment. The edit can wait.');
        if (!res.ok) throw new Error(j.error || j.reason || ('The AI answered ' + res.status + '.'));
        var parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
        var text = parts.map(function (p) { return p.text || ''; }).join('');
        var plan = parse(text);
        if (!plan || !Array.isArray(plan.steps)) {
          throw new Error('The AI did not answer with a plan this editor could read.');
        }
        return plan;
      });
    });
  }

  /* A step naming a tool the editor does not have is dropped HERE, with the
     name shown, rather than handed to apply() to come back as a silent
     nothing. The model is told the list; this is what happens when it
     ignores it. */
  function vet(steps) {
    var known = {}, hands = {};
    ((ed() && ed().tools) || []).forEach(function (t) { known[t] = 1; });
    ((ed() && ed().needsYou) || []).forEach(function (t) { hands[t] = 1; });
    var good = [], bad = [];
    steps.slice(0, MAX_STEPS).forEach(function (s) {
      var name = String(s && s.tool || '').toLowerCase().trim();
      if (known[name] || hands[name]) good.push(s);
      else bad.push(s && s.tool);
    });
    return { good: good, bad: bad };
  }

  /* --------------------------------------------------------------- the panel */
  function css() {
    if (document.getElementById('ncdir-css')) return;
    var s = document.createElement('style');
    s.id = 'ncdir-css';
    s.textContent = [
      '.ncdir-btn{position:fixed;left:140px;bottom:106px;z-index:99970;border:0;cursor:pointer;',
        'border-radius:999px;padding:9px 15px;font:700 12.5px/1 "Segoe UI",system-ui,sans-serif;',
        'color:#0b0616;background:linear-gradient(110deg,#C9A7FF,#7CE0FF 70%);',
        'display:flex;align-items:center;gap:7px;box-shadow:0 8px 24px rgba(0,0,0,.4)}',
      '.ncdir-btn:hover{filter:brightness(1.08)}',
      '.ncdir{position:fixed;left:140px;bottom:150px;width:370px;max-width:calc(100vw - 36px);',
        'max-height:min(70vh,620px);overflow:auto;z-index:99980;border-radius:16px;padding:15px 16px;',
        'background:#120E1E;color:#EFEAFF;border:1px solid rgba(201,167,255,.45);',
        'box-shadow:0 18px 60px rgba(0,0,0,.6);font:13px/1.5 "Segoe UI",system-ui,sans-serif}',
      '.ncdir h4{margin:0 0 3px;font-size:15px;display:flex;align-items:center;gap:8px}',
      '.ncdir p.sub{margin:0 0 10px;color:#A79CC4;font-size:12px;line-height:1.5}',
      '.ncdir textarea{width:100%;box-sizing:border-box;min-height:62px;resize:vertical;',
        'border-radius:10px;padding:9px 10px;font:inherit;font-size:12.5px;',
        'background:rgba(255,255,255,.05);color:#EFEAFF;border:1px solid rgba(255,255,255,.16)}',
      '.ncdir .row{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}',
      '.ncdir button.go{flex:1;min-width:130px;padding:10px 12px;border-radius:10px;border:0;',
        'cursor:pointer;font:inherit;font-size:12.5px;font-weight:700;color:#0b0616;',
        'background:linear-gradient(110deg,#C9A7FF,#7CE0FF 70%)}',
      '.ncdir button.alt{flex:1;min-width:92px;padding:10px 12px;border-radius:10px;cursor:pointer;',
        'font:inherit;font-size:12.5px;background:rgba(255,255,255,.07);color:#EFEAFF;',
        'border:1px solid rgba(255,255,255,.16)}',
      '.ncdir button[disabled]{opacity:.45;cursor:default}',
      '.ncdir .x{margin-left:auto;background:none;border:0;color:#A79CC4;cursor:pointer;',
        'font-size:18px;padding:0 2px}',
      '.ncdir .note{margin-top:10px;font-size:11.5px;line-height:1.5;color:#A79CC4}',
      '.ncdir .note.ok{color:#9BE8A0}.ncdir .note.warn{color:#FFC46B}',
      '.ncdir ol{margin:12px 0 0;padding-left:18px}',
      '.ncdir li{margin:0 0 9px;font-size:12.5px;line-height:1.5}',
      '.ncdir li .t{color:#7CE0FF;font-family:"Courier New",monospace;font-size:11.5px}',
      '.ncdir li.yours{color:#FFC46B}',
      '.ncdir li.failed{color:#FF9A9A}'
    ].join('');
    document.head.appendChild(s);
  }

  var panel = null, plan = null, snapshot = null;

  function close() { if (panel) { panel.remove(); panel = null; } }

  function open() {
    css();
    if (panel) { close(); return; }
    panel = document.createElement('div');
    panel.className = 'ncdir';
    panel.innerHTML =
      '<h4>Director <button class="x" aria-label="Close">&times;</button></h4>' +
      '<p class="sub">Say what you want changed. It reads your timeline, writes a plan, ' +
      'and shows it to you. Nothing moves until you press Apply.</p>' +
      '<textarea class="ask" maxlength="' + MAX_ASK + '" ' +
        'placeholder="Tighten the slow bit near the start, put a title on the opening, ' +
        'and warm up the colour"></textarea>' +
      '<div class="row"><button class="go plan">Plan the edit</button></div>' +
      '<div class="steps"></div>' +
      '<div class="row apply" style="display:none">' +
        '<button class="go do">Apply it</button>' +
        '<button class="alt undo" disabled>Undo</button></div>' +
      '<div class="note"></div>';
    document.body.appendChild(panel);

    var note = panel.querySelector('.note');
    var steps = panel.querySelector('.steps');
    var rowApply = panel.querySelector('.apply');
    var bPlan = panel.querySelector('.plan');
    var bDo = panel.querySelector('.do');
    var bUndo = panel.querySelector('.undo');

    function say(t, kind) {
      note.className = 'note' + (kind ? ' ' + kind : '');
      note.textContent = t;
    }

    panel.querySelector('.x').onclick = close;

    bPlan.onclick = function () {
      if (!ed()) return say('ai-edit.js did not load, so there is nothing to carry a plan out.', 'warn');
      var tl = timeline();
      if (!tl) return say('Put something on the timeline first — a plan needs clips to act on.', 'warn');
      var ask = panel.querySelector('.ask').value.trim();
      if (!ask) return say('Say what you want changed first.', 'warn');

      bPlan.disabled = true;
      steps.innerHTML = '';
      rowApply.style.display = 'none';
      say('Reading the timeline and writing a plan…');

      askModel(ask, tl).then(function (p) {
        var v = vet(p.steps || []);
        plan = v.good;
        if (!plan.length) {
          say(p.note || 'The AI did not find anything it could do with the tools this editor has.', 'warn');
          return;
        }
        steps.innerHTML = '<ol>' + plan.map(function (s) {
          return '<li><span class="t">' + esc(fmt(s.at)) + '</span> ' +
                 esc(s['do'] || s.tool) + '</li>';
        }).join('') + '</ol>';
        rowApply.style.display = 'flex';
        bDo.disabled = false;
        var extra = v.bad.length
          ? ' ' + v.bad.length + ' step' + (v.bad.length > 1 ? 's were' : ' was') +
            ' dropped for naming a tool this editor does not have.'
          : '';
        say(plan.length + ' step' + (plan.length > 1 ? 's' : '') +
            ' planned. Nothing has changed yet.' + extra +
            (p.note ? ' — ' + p.note : ''), 'ok');
      }).catch(function (e) {
        say((window.ncPlainError ? window.ncPlainError(e) : (e && e.message)) || 'The AI could not be reached.', 'warn');
      }).then(function () { bPlan.disabled = false; });
    };

    bDo.onclick = function () {
      if (!plan || !plan.length) return;
      var r = ed().apply(plan);
      if (r.err === 'empty') return say('The timeline is empty now — nothing to apply to.', 'warn');
      if (r.err) return say(r.err, 'warn');
      snapshot = r.before;
      var done = 0, yours = 0, failed = 0;
      steps.innerHTML = '<ol>' + r.results.map(function (x) {
        var cls = x.done ? '' : (x.yours ? 'yours' : 'failed');
        if (x.done) done++; else if (x.yours) yours++; else failed++;
        return '<li class="' + cls + '"><span class="t">' + esc(fmt(secsOf(x.step))) + '</span> ' +
               esc(x.msg || x.step['do'] || x.step.tool) + '</li>';
      }).join('') + '</ol>';
      bDo.disabled = true;
      bUndo.disabled = false;
      say(done + ' applied' +
          (yours ? ', ' + yours + ' left for you' : '') +
          (failed ? ', ' + failed + ' could not be done' : '') +
          '. Undo puts the timeline back exactly as it was.',
          failed ? 'warn' : 'ok');
    };

    bUndo.onclick = function () {
      if (!snapshot) return;
      var okRestore = ed().restore(snapshot);
      say(okRestore ? 'Put back. The timeline is as it was before the plan ran.'
                    : 'The timeline could not be put back.', okRestore ? 'ok' : 'warn');
      bUndo.disabled = true;
      bDo.disabled = false;
    };

    panel.querySelector('.ask').focus();
  }

  /* ai-edit.js parses "at" itself; this is only for printing a step back. */
  function secsOf(step) {
    return (ed() && ed()._secs) ? ed()._secs(step && step.at) : (+(step && step.at) || 0);
  }

  function button() {
    if (document.querySelector('.ncdir-btn')) return;
    css();
    var b = document.createElement('button');
    b.className = 'ncdir-btn';
    b.type = 'button';
    b.innerHTML = '<svg class="ncpill-i" viewBox="0 0 24 24" width="14" height="14" ' +
      'fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<path d="M4 5h16v14H4z"/><path d="M4 9h16M9 5v4M15 5v4"/></svg><span>Director</span>';
    b.title = 'Describe the edit — it plans it, you approve it';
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

  window.NC_DIRECTOR = {
    open: open, close: close,
    _timeline: timeline, _prompt: prompt, _parse: parse, _vet: vet
  };
})();
