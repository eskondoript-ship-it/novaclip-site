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

   THIS IS ALSO STUDIO'S "AI EDITOR"

   Asked for later: "add a ai editor that edits the vids for you using the
   tools in novaclip". That is this file, and it was two clicks deep in the
   editor's rail under a film-crew word. So Studio has a row called AI Editor
   that opens the editor with `ai=1` on the address (trends-nav.js, #/ai-editor),
   and with that flag this file opens its panel by itself, calls it AI Editor,
   and — because somebody arriving that way has usually not imported anything
   yet — says how to get a video onto the timeline and offers to press the
   editor's own Upload button.

   The rule above does not bend for the flag. The panel opens; the edit still
   waits for Apply, and Undo still puts the timeline back exactly.

   FOUR STARTERS, WHICH SEND NOTHING

   A blank box is the hardest part for somebody who has never described an
   edit. Four one-tap starters write a request into the box. That is all they
   do: nothing is asked of the model until Plan the edit is pressed, so the
   request can be read and changed first. Two of them leave a blank to fill
   in, because the AI reads the timeline, not the video — it cannot know what
   your title should say or what is being said out loud.

   THE WORDS ARE HERE, IN ENGLISH AND INDONESIAN

   This panel used to be English with two of its lines translated elsewhere.
   Most of the people using it read Indonesian, so every line it shows is in
   the small table below. What ai-edit.js reports after Apply is still that
   file's English.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_DIRECTOR) return;

  var MAX_STEPS = 10;          /* a plan, not a rewrite of the whole video */
  var MAX_ASK = 400;           /* characters of request */

  /* Opened from Studio's AI Editor row, or from "open on its own page" there. */
  var AI = /(?:^|&)ai=1(?:&|$)/.test(String(location.search || '').replace(/^\?/, ''));

  var WORDS = {
    en: {
      dir: 'Director', ai: 'AI Editor', close: 'Close',
      sub: 'Say what you want changed. The AI reads your timeline, writes a plan with NovaClip\u2019s own tools, and shows it to you. Nothing changes until you press Apply.',
      ph: 'Tighten the slow bit near the start, put a title on the opening, and warm up the colour',
      starts: 'Quick starts',
      c1: 'Make it punchy', c2: 'Add a title and captions', c3: 'Fix the colour', c4: 'Cut the slow parts',
      f1: 'Make it punchy: speed up the slow parts a little, zoom in on the best moment, and put a quick transition between clips.',
      f2: 'Put a title at the start that says "\u2026". Then add captions that say "\u2026".',
      f3: 'Fix the colour: make it a little brighter, with more contrast, and warmer.',
      f4: 'Find the slow parts. Speed them up, and split the clip where I should cut.',
      plan: 'Plan the edit', apply: 'Apply it', undo: 'Undo',
      upload: 'Upload', pick: 'Choose a video', place: 'Put it on the timeline',
      empty: 'Add a video first. Press {up} in the Media panel, or use this button.',
      in_lib: 'Your video is in the Media panel, but not on the timeline yet.',
      placed: 'Your video is on the timeline. Now say what you want.',
      no_edit: 'A file this needs (ai-edit.js) did not load, so a plan could not be carried out. Reload the page.',
      need_ask: 'Say what you want changed first.',
      reading: 'Reading the timeline and writing a plan\u2026',
      nothing: 'The AI did not find anything it could do with the tools this editor has.',
      planned_1: '1 step planned. Nothing has changed yet.',
      planned: '{n} steps planned. Nothing has changed yet.',
      dropped: ' {n} left out for naming a tool this editor does not have.',
      unreachable: 'The AI could not be reached.',
      bad_plan: 'The AI did not answer with a plan this editor could read.',
      care: 'Take a moment. The edit can wait.',
      now_empty: 'The timeline is empty now, so there is nothing to apply to.',
      applied: '{n} applied', yours: ', {n} left for you', failed: ', {n} could not be done',
      undo_tail: '. Undo puts the timeline back exactly as it was.',
      back: 'Put back. The timeline is as it was before the plan ran.',
      not_back: 'The timeline could not be put back.'
    },
    id: {
      dir: 'Sutradara', ai: 'Editor AI', close: 'Tutup',
      sub: 'Tulis apa yang mau diubah. AI membaca linimasamu, menulis rencana dengan alat NovaClip sendiri, dan menunjukkannya padamu. Tidak ada yang berubah sampai kamu menekan Terapkan.',
      ph: 'Rapikan bagian lambat di awal, pasang judul di pembuka, dan hangatkan warnanya',
      starts: 'Mulai cepat',
      c1: 'Bikin lebih seru', c2: 'Tambah judul dan teks', c3: 'Perbaiki warna', c4: 'Potong bagian lambat',
      f1: 'Bikin lebih seru: percepat sedikit bagian yang lambat, zoom di momen terbaik, dan beri transisi cepat di antara klip.',
      f2: 'Pasang judul di awal yang bertuliskan "\u2026". Lalu tambahkan teks yang bertuliskan "\u2026".',
      f3: 'Perbaiki warnanya: buat sedikit lebih terang, kontras lebih kuat, dan lebih hangat.',
      f4: 'Cari bagian yang lambat. Percepat bagian itu, dan belah klip di tempat yang sebaiknya kupotong.',
      plan: 'Rencanakan editannya', apply: 'Terapkan', undo: 'Urungkan',
      upload: 'Unggah', pick: 'Pilih video', place: 'Taruh di linimasa',
      empty: 'Tambahkan video dulu. Tekan {up} di panel Media, atau pakai tombol ini.',
      in_lib: 'Videomu ada di panel Media, tetapi belum di linimasa.',
      placed: 'Videomu sudah di linimasa. Sekarang tulis yang kamu mau.',
      no_edit: 'File yang dibutuhkan (ai-edit.js) tidak termuat, jadi rencana tidak bisa dijalankan. Muat ulang halaman.',
      need_ask: 'Tulis dulu apa yang mau diubah.',
      reading: 'Membaca linimasa dan menulis rencana\u2026',
      nothing: 'AI tidak menemukan yang bisa dikerjakan dengan alat di editor ini.',
      planned_1: '1 langkah direncanakan. Belum ada yang berubah.',
      planned: '{n} langkah direncanakan. Belum ada yang berubah.',
      dropped: ' {n} dibuang karena menyebut alat yang tidak ada di editor ini.',
      unreachable: 'AI tidak bisa dihubungi.',
      bad_plan: 'AI tidak menjawab dengan rencana yang bisa dibaca editor ini.',
      care: 'Istirahat sebentar. Editannya bisa menunggu.',
      now_empty: 'Linimasa kosong sekarang, jadi tidak ada yang bisa diubah.',
      applied: '{n} diterapkan', yours: ', {n} untukmu', failed: ', {n} tidak bisa dikerjakan',
      undo_tail: '. Urungkan mengembalikan linimasa persis seperti semula.',
      back: 'Dikembalikan. Linimasa seperti sebelum rencana dijalankan.',
      not_back: 'Linimasa tidak bisa dikembalikan.'
    }
  };
  function lang() {
    try { return localStorage.getItem('nc_lang') === 'id' ? 'id' : 'en'; } catch (e) { return 'en'; }
  }
  function t(key, vars) {
    var w = (WORDS[lang()] || WORDS.en)[key] || WORDS.en[key] || '';
    if (vars) Object.keys(vars).forEach(function (k) { w = w.split('{' + k + '}').join(vars[k]); });
    return w;
  }

  function store() { return window.__ncStore; }
  function ed() { return window.NC_AI_EDIT; }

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
      /* The plan is read by the person before they agree to it, so it has to
         be in the language they read. The tool names are not theirs to read
         and must stay exactly as listed, or vet() drops the step. */
      lang() === 'id'
        ? '- Write every "do" sentence and the "note" in Indonesian. Keep the tool names in English exactly as listed.'
        : '',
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
        if (window.ncCareCard && window.ncCareCard(res, JSON.stringify(j))) throw new Error(t('care'));
        if (!res.ok) throw new Error(j.error || j.reason || ('The AI answered ' + res.status + '.'));
        var parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
        var text = parts.map(function (p) { return p.text || ''; }).join('');
        var plan = parse(text);
        if (!plan || !Array.isArray(plan.steps)) {
          throw new Error(t('bad_plan'));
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
      '.ncdir li.failed{color:#FF9A9A}',
      /* The starters. Pills, because they are suggestions and not actions:
         they look like something you pick up, not something you fire. */
      '.ncdir .chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 9px}',
      '.ncdir .chips button{border-radius:999px;padding:6px 11px;cursor:pointer;font:inherit;',
        'font-size:12px;font-weight:600;color:#CFF3FF;background:rgba(124,224,255,.1);',
        'border:1px solid rgba(124,224,255,.38)}',
      '.ncdir .chips button:hover{background:rgba(124,224,255,.2)}',
      '.ncdir .empty{margin:0 0 10px;padding:10px 11px;border-radius:10px;font-size:12.5px;',
        'line-height:1.5;color:#FFE2AE;background:rgba(255,196,107,.1);',
        'border:1px solid rgba(255,196,107,.4)}',
      '.ncdir .empty .pick{display:block;margin-top:8px;padding:9px 12px;border-radius:10px;border:0;',
        'cursor:pointer;font:inherit;font-size:12.5px;font-weight:700;color:#0b0616;background:#FFC46B}',
      '.ncdir button:focus-visible,.ncdir textarea:focus-visible{outline:2px solid #7CE0FF;outline-offset:2px}',
      /* ON A PHONE. 16px in the box, because under that an iPhone zooms the
         whole editor in when the box is tapped and leaves it zoomed. 44px on
         everything pressed, because that is what a thumb hits first time. */
      '@media(max-width:760px){.ncdir textarea{font-size:16px}',
        '.ncdir button.go,.ncdir button.alt,.ncdir .chips button,.ncdir .empty .pick{min-height:44px}',
        '.ncdir .chips button{font-size:13px;padding:6px 13px}',
        '.ncdir .x{min-width:44px;min-height:44px}}'
    ].join('');
    document.head.appendChild(s);
  }

  var panel = null, plan = null, snapshot = null;
  var unwatch = null;          /* stops listening to the editor's store */
  var wantPlace = false;       /* the panel's own button opened the file picker */

  function close() {
    if (unwatch) { try { unwatch(); } catch (e) {} unwatch = null; }
    if (panel) { panel.remove(); panel = null; }
    wantPlace = false;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* THE EDITOR'S OWN UPLOAD, NOT A SECOND ONE.
     The Media panel has one hidden file input and a button that presses it.
     This finds both: the input so the panel's button can press the same one
     (the file then goes through the editor's import exactly as if Upload had
     been pressed), and the button for its NAME — the message says "Press
     Upload", and it has to be the word that is actually on the screen, in
     whatever language the editor is showing it. */
  function uploadInput() {
    return document.querySelector('input[type=file][accept*="video"]');
  }
  function uploadName() {
    var inp = uploadInput();
    var b = inp && inp.parentNode && inp.parentNode.querySelector('button');
    var name = b && (b.textContent || '').trim();
    return (name && name.length < 30) ? name : t('upload');
  }
  /* A video that is in the Media panel but was never put on the timeline. */
  function looseAsset() {
    var st = store() && store().getState();
    var list = (st && st.assets) || [];
    return list.filter(function (a) { return a.kind === 'video'; })[0] ||
           list.filter(function (a) { return a.kind === 'image'; })[0] || null;
  }
  /* Through the store's own two actions, the way ai-edit.js's hand-off from
     the old AI page does it, so it is an ordinary clip afterwards. */
  function place(asset) {
    var st = store() && store().getState();
    var track = st && st.tracks.filter(function (x) { return x.kind === 'video'; })[0];
    if (!asset || !track) return false;
    try { st.addClipFromAsset(asset.id, track.id, 0); return true; } catch (e) { return false; }
  }

  /* `quiet` is the opening this file does by itself for Studio's AI Editor
     row. It does not close a panel that is already open, and it does not put
     the cursor in the box: on a phone that raises the keyboard over half the
     editor before anybody has asked to type. */
  function open(quiet) {
    css();
    if (panel) { if (quiet !== true) close(); return; }
    panel = el('div', 'ncdir');
    var h = el('h4');
    h.appendChild(el('span', 'ttl', t(AI ? 'ai' : 'dir')));
    var x = el('button', 'x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', t('close'));
    h.appendChild(x);
    panel.appendChild(h);
    panel.appendChild(el('p', 'sub', t('sub')));

    var empty = el('div', 'empty');
    empty.setAttribute('role', 'status');
    empty.style.display = 'none';
    var emptySays = el('span');
    var bPick = el('button', 'pick');
    bPick.type = 'button';
    empty.appendChild(emptySays);
    empty.appendChild(bPick);
    panel.appendChild(empty);

    var chips = el('div', 'chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', t('starts'));
    panel.appendChild(chips);

    var box = el('textarea', 'ask');
    box.maxLength = MAX_ASK;
    box.placeholder = t('ph');
    panel.appendChild(box);

    var rowPlan = el('div', 'row');
    var bPlan = el('button', 'go plan', t('plan'));
    bPlan.type = 'button';
    rowPlan.appendChild(bPlan);
    panel.appendChild(rowPlan);
    var steps = el('div', 'steps');
    panel.appendChild(steps);
    var rowApply = el('div', 'row apply');
    rowApply.style.display = 'none';
    var bDo = el('button', 'go do', t('apply'));
    var bUndo = el('button', 'alt undo', t('undo'));
    bDo.type = 'button'; bUndo.type = 'button';
    bUndo.disabled = true;
    rowApply.appendChild(bDo); rowApply.appendChild(bUndo);
    panel.appendChild(rowApply);
    var note = el('div', 'note');
    note.setAttribute('role', 'status');
    panel.appendChild(note);
    document.body.appendChild(panel);

    function say(text, kind) {
      note.className = 'note' + (kind ? ' ' + kind : '');
      note.textContent = text;
    }
    /* The list of steps, built node by node: the sentences in it were written
       by a model, and a model's words are never handed to the page as
       markup. */
    function list(rows) {
      steps.textContent = '';
      if (!rows.length) return;
      var ol = el('ol');
      rows.forEach(function (r) {
        var li = el('li', r.cls || '');
        li.appendChild(el('span', 't', fmt(r.at)));
        li.appendChild(document.createTextNode(' ' + r.text));
        ol.appendChild(li);
      });
      steps.appendChild(ol);
    }

    x.onclick = close;

    /* THE PANEL SCROLLS INSIDE ITSELF, AND THE NEWS IS AT THE BOTTOM.
       In the editor's wide layout this panel gets about 300px, which the
       words, the starters and the box already fill. The plan was being
       written under the fold, with Apply below that: press Plan the edit and
       nothing appeared to happen. So whenever the plan or its result is
       drawn, the panel is moved to its end, where the steps, the buttons and
       the note are. */
    function toEnd() {
      try { panel.scrollTop = panel.scrollHeight; } catch (e) {}
    }

    /* THE STARTERS. They write into the box and stop. Where the request has
       a blank in it, the first blank is selected, so the next thing typed
       replaces it. */
    ['1', '2', '3', '4'].forEach(function (n) {
      var c = el('button', '', t('c' + n));
      c.type = 'button';
      c.onclick = function () {
        box.value = t('f' + n);
        try {
          box.focus();
          var gap = box.value.indexOf('\u2026');
          if (gap >= 0) box.setSelectionRange(gap, gap + 1);
        } catch (e) {}
      };
      chips.appendChild(c);
    });

    /* NOTHING ON THE TIMELINE. Said the moment the panel opens, not only
       after Plan is pressed, and kept true as the editor changes underneath:
       it goes away by itself when a clip lands. */
    function sync() {
      var st = store() && store().getState();
      var bare = !st || !st.clips || !st.clips.length;
      if (bare && wantPlace) {
        /* The file the panel's button asked for has arrived in the Media
           panel. Somebody who pressed "Choose a video" in an AI editor wants
           it on the timeline, so it goes there — at the start, on the first
           video track, as an ordinary clip. */
        var got = looseAsset();
        if (got) {
          wantPlace = false;
          if (place(got)) { say(t('placed'), 'ok'); return; }   /* the store calls sync again */
        }
      }
      if (!bare) { if (empty.style.display !== 'none') empty.style.display = 'none'; return; }
      var loose = looseAsset();
      var words = loose ? t('in_lib') : t('empty', { up: uploadName() });
      var label = loose ? t('place') : t('pick');
      if (emptySays.textContent !== words) emptySays.textContent = words;
      if (bPick.textContent !== label) bPick.textContent = label;
      if (empty.style.display === 'none') empty.style.display = '';
    }
    bPick.onclick = function () {
      var loose = looseAsset();
      if (loose) { if (place(loose)) say(t('placed'), 'ok'); return; }
      var inp = uploadInput();
      if (!inp) return;
      /* only the picker this button opened: one that is cancelled, or opened
         again from the Media panel, has not asked for anything on the timeline */
      if (!inp.__ncDir) { inp.__ncDir = 1; inp.addEventListener('cancel', function () { wantPlace = false; }); inp.addEventListener('click', function () { wantPlace = false; }); }
      inp.click();
      wantPlace = true;
    };
    sync();
    try { if (store() && store().subscribe) unwatch = store().subscribe(sync); } catch (e) {}

    bPlan.onclick = function () {
      if (!ed()) return say(t('no_edit'), 'warn');
      var tl = timeline();
      if (!tl) { sync(); return say(looseAsset() ? t('in_lib') : t('empty', { up: uploadName() }), 'warn'); }
      var ask = box.value.trim();
      if (!ask) return say(t('need_ask'), 'warn');

      bPlan.disabled = true;
      list([]);
      rowApply.style.display = 'none';
      say(t('reading'));

      askModel(ask, tl).then(function (p) {
        var v = vet(p.steps || []);
        plan = v.good;
        if (!plan.length) {
          say(p.note || t('nothing'), 'warn');
          return;
        }
        list(plan.map(function (s) { return { at: s.at, text: String(s['do'] || s.tool) }; }));
        rowApply.style.display = 'flex';
        bDo.disabled = false;
        say(t(plan.length === 1 ? 'planned_1' : 'planned', { n: plan.length }) +
            (v.bad.length ? t('dropped', { n: v.bad.length }) : '') +
            (p.note ? ' \u2014 ' + p.note : ''), 'ok');
        toEnd();
      }).catch(function (e) {
        say((window.ncPlainError ? window.ncPlainError(e) : (e && e.message)) || t('unreachable'), 'warn');
      }).then(function () { bPlan.disabled = false; });
    };

    bDo.onclick = function () {
      if (!plan || !plan.length) return;
      var r = ed().apply(plan);
      if (r.err === 'empty') return say(t('now_empty'), 'warn');
      if (r.err) return say(r.err, 'warn');
      snapshot = r.before;
      var done = 0, yours = 0, failed = 0;
      list(r.results.map(function (x) {
        if (x.done) done++; else if (x.yours) yours++; else failed++;
        return { at: secsOf(x.step), cls: x.done ? '' : (x.yours ? 'yours' : 'failed'),
                 text: String(x.msg || x.step['do'] || x.step.tool) };
      }));
      bDo.disabled = true;
      bUndo.disabled = false;
      say(t('applied', { n: done }) +
          (yours ? t('yours', { n: yours }) : '') +
          (failed ? t('failed', { n: failed }) : '') +
          t('undo_tail'),
          failed ? 'warn' : 'ok');
      toEnd();
    };

    bUndo.onclick = function () {
      if (!snapshot) return;
      var okRestore = ed().restore(snapshot);
      say(okRestore ? t('back') : t('not_back'), okRestore ? 'ok' : 'warn');
      if (!okRestore) return;
      bUndo.disabled = true;
      bDo.disabled = false;
    };

    if (quiet !== true) box.focus();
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
    /* Not `b.onclick = open`: the click event would arrive as the argument,
       and open() reads its argument. */
    b.onclick = function () { open(); };
    document.body.appendChild(b);
  }

  function boot() {
    var tries = 0;
    var wait = setInterval(function () {
      if (window.__ncStore || tries++ > 60) {
        clearInterval(wait);
        button();
        /* Studio's AI Editor row: the panel is the reason the page was
           opened, so it is there without a press. Only once the store is —
           the panel reads the timeline as it opens. */
        if (AI && window.__ncStore) open(true);
      }
    }, 250);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.NC_DIRECTOR = {
    open: function () { open(); }, close: close, ai: AI,
    _timeline: timeline, _prompt: prompt, _parse: parse, _vet: vet
  };
})();
