/* ============================================================================
   NOVACLIP EDITOR — TEXT TO SPEECH: type words, pick a voice, get it on the
   timeline
   ============================================================================
   WHAT WAS THERE, AND WHY IT "DID NOT WORK"

   The editor's AI panel had a tool called Read It Aloud. It took a text clip
   that was already selected and read it through the browser's own voice.
   Nothing came out of it that could be kept: no file, no clip, and on many
   Android phones no sound either, because the browser has no voices there.
   With no text clip selected (almost everybody) it only said "Select a text
   clip with something written in it." It was reported as "it doesn't work",
   and that is fair.

   A real text to speech already existed, but only in Studio (tts.js), and it
   stopped at a file to download. Somebody making a video wants the voice ON
   THE VIDEO. So this is the same request to the same server, opened from the
   editor, and it ends with a clip at the playhead.

   TWO WAYS IN
     - the Audio panel: a "Text to speech" button under Record Voiceover.
       This is the one people find. The AI panel is only in Complex mode.
     - the AI panel: the tool is now called Text to Speech and opens this.
       If a text clip is selected, its words are already in the box.

   WHAT LEAVES THE DEVICE
   The words that were typed and the name of the voice. They go to NovaClip's
   own server (ai-worker.js, /tts), which asks the speech model and does not
   keep them. The box says so above the button. Nothing is sent by opening it.

   WHERE THE VOICE GOES
   At the playhead, on the first sound track that is not locked and has
   nothing in the way for as long as the voice lasts. If there is none, a new
   sound track is made. It is never put on top of another clip.

   The clip is given its real length. The server answers with a WAV, and a
   WAV says how many bytes one second is (byte 28 of its header), so the
   length is known before anything has to be played. Without it the editor
   gives a sound five seconds and corrects it a moment later.

   Depends on nova.js (the server's address, ncAiHeaders) and on the editor's
   store (window.__ncStore). GOES WITH editor.html, which loads it and whose
   AI tool calls NC_VOICE.open().
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_VOICE) return;

  var MAX = 2000;                 /* ai-worker.js refuses more than this */
  var WAIT_MS = 90000;            /* the server gives up before this; a button must never stay stuck */

  /* The server's own list, in its order. It takes no other name, so one that
     is not here would be a choice that always fails. */
  var VOICES = [
    ['Orus',   'Calm, low',       'Tenang, rendah'],
    ['Charon', 'Warm, steady',    'Hangat, mantap'],
    ['Zephyr', 'Light, quick',    'Ringan, cepat'],
    ['Puck',   'Bright, playful', 'Ceria, jenaka'],
    ['Kore',   'Clear, even',     'Jelas, rata'],
    ['Fenrir', 'Deep, firm',      'Dalam, tegas'],
    ['Aoede',  'Soft, lyrical',   'Lembut, merdu'],
    ['Leda',   'Young, direct',   'Muda, lugas']
  ];

  /* Its own small table, as nc-links.js keeps one: this file has to make
     sense on its own, and nova.js's table is 20 languages wide. */
  var WORDS = {
    en: {
      title: 'Text to speech',
      lede: 'Type what it should say. Pick a voice. Then put it on your timeline.',
      what: 'What should it say?',
      hint: 'Type a line here…',
      voice: 'Voice',
      go: 'Make the voice',
      busy: 'Making it…',
      note: 'Only the words you type leave this device. NovaClip’s own server asks the speech model to read them and does not keep them.',
      done: 'Done. Listen to it, then add it to your timeline.',
      add: 'Add to timeline',
      save: 'Save the file',
      added: 'Added at {t}, on track {k}. Close this box to see it.',
      close: 'Close',
      name: 'Voice',
      long: 'That is too long. The most is {n} characters.',
      cut: 'The text was too long, so only the first {n} characters are here.',
      offline: 'No connection. Check your internet, then try again.',
      limit: 'You have reached the AI limit for now. Try again later.',
      slow: 'It took too long. Try again.',
      account: 'The AI could not tell which account is asking. Reload the page, then try again.',
      failed: 'The voice could not be made. Try again in a minute.',
      nostore: 'The editor is still loading. Try again in a moment.',
      notadded: 'It could not be put on the timeline. Save the file, then add it from the Audio panel.'
    },
    id: {
      title: 'Teks ke suara',
      lede: 'Ketik apa yang harus diucapkan. Pilih suara. Lalu taruh di timeline-mu.',
      what: 'Mau bilang apa?',
      hint: 'Ketik satu kalimat di sini…',
      voice: 'Suara',
      go: 'Buat suaranya',
      busy: 'Sedang dibuat…',
      note: 'Hanya kata-kata yang kamu ketik yang keluar dari perangkat ini. Server NovaClip sendiri meminta model suara membacakannya dan tidak menyimpannya.',
      done: 'Selesai. Dengarkan dulu, lalu taruh di timeline-mu.',
      add: 'Taruh di timeline',
      save: 'Simpan filenya',
      added: 'Ditambahkan di {t}, di trek {k}. Tutup kotak ini untuk melihatnya.',
      close: 'Tutup',
      name: 'Suara',
      long: 'Itu terlalu panjang. Paling banyak {n} karakter.',
      cut: 'Teksnya terlalu panjang, jadi hanya {n} karakter pertama yang ada di sini.',
      offline: 'Tidak ada koneksi. Periksa internetmu, lalu coba lagi.',
      limit: 'Kamu sudah mencapai batas AI untuk saat ini. Coba lagi nanti.',
      slow: 'Terlalu lama. Coba lagi.',
      account: 'AI tidak tahu akun mana yang meminta. Muat ulang halaman, lalu coba lagi.',
      failed: 'Suaranya tidak bisa dibuat. Coba lagi sebentar lagi.',
      nostore: 'Editor masih dimuat. Coba lagi sebentar lagi.',
      notadded: 'Suaranya tidak bisa ditaruh di timeline. Simpan filenya, lalu tambahkan dari panel Audio.'
    }
  };
  function langNow() { try { return localStorage.getItem('nc_lang') === 'id' ? 'id' : 'en'; } catch (e) { return 'en'; } }
  function t(key, fill) {
    var s = (WORDS[langNow()] || WORDS.en)[key] || WORDS.en[key] || '';
    /* split and join, not replace: a track can be named anything, and "$&" means something to replace */
    for (var k in (fill || {})) s = s.split('{' + k + '}').join(String(fill[k]));
    return s;
  }

  function store() { return window.__ncStore || null; }
  function state() { var s = store(); return s ? s.getState() : null; }

  /* ---- small builders: nodes and text, never a string of HTML -------------- */
  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(paths) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '16'); s.setAttribute('height', '16');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    paths.forEach(function (d) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }
  /* a speech bubble with sound coming out of it */
  var ICON = ['M4 5h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M19 8a4 4 0 0 1 0 4', 'M21.5 6a7.5 7.5 0 0 1 0 8'];

  function styles() {
    if (document.getElementById('ncvo-css')) return;
    var s = document.createElement('style');
    s.id = 'ncvo-css';
    s.textContent = [
      /* the same dark box as the Voice changer, so the two look like one family */
      '#ncvo{position:fixed;inset:0;z-index:100000;background:rgba(3,8,14,.86);backdrop-filter:blur(6px);',
      'display:none;align-items:center;justify-content:center;padding:12px;box-sizing:border-box}',
      '#ncvo.on{display:flex}',
      '#ncvo *{box-sizing:border-box}',
      '#ncvo .ncvo-box{position:relative;width:100%;max-width:520px;max-height:92vh;max-height:calc(100dvh - 24px);overflow-y:auto;overflow-x:hidden;',
      'background:#0b1622;border:1px solid #17324a;border-radius:16px;padding:18px;color:#dbeafe;',
      'font:15px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:left}',
      '#ncvo h2{margin:0 0 4px;padding-right:52px;font-size:20px;line-height:1.25;color:#fff;font-weight:700}',
      '#ncvo .ncvo-lede{margin:0 0 12px;padding-right:52px;color:#93b4cc;font-size:14px}',
      '#ncvo .ncvo-x{position:absolute;top:10px;right:10px;width:44px;height:44px;padding:0;display:grid;place-items:center;',
      'font-size:26px;line-height:1;border-radius:11px;cursor:pointer;background:rgba(255,255,255,.06);border:1px solid #17324a;color:#dbeafe}',
      '#ncvo .ncvo-x:hover{background:rgba(255,255,255,.13);color:#fff}',
      '#ncvo label{display:block;margin:10px 0 5px;color:#9fc0d8;font-size:13px;font-weight:600}',
      /* 16px in the two fields: an iPhone zooms the whole page into anything smaller */
      '#ncvo .ncvo-text{display:block;width:100%;min-height:104px;resize:vertical;padding:11px 12px;border-radius:11px;',
      'font:16px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0d1f2e;color:#eaf4ff;border:1px solid #1d3f5c}',
      '#ncvo .ncvo-count{margin-top:4px;font-size:12px;color:#8fb0c8;font-variant-numeric:tabular-nums;text-align:right}',
      '#ncvo .ncvo-count.over{color:#ff9aa8;font-weight:700}',
      '#ncvo .ncvo-voice{display:block;width:100%;min-height:46px;padding:9px 12px;border-radius:11px;',
      'font:16px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0d1f2e;color:#eaf4ff;border:1px solid #1d3f5c}',
      '#ncvo .ncvo-note{margin:10px 0 0;font-size:12.5px;line-height:1.45;color:#8fb0c8;border-left:2px solid #1d4a6e;padding-left:10px}',
      '#ncvo button,#ncvo .ncvo-dl{font:600 15px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;border-radius:11px;cursor:pointer}',
      '#ncvo .ncvo-go{display:block;width:100%;min-height:48px;margin-top:12px;padding:10px 16px;border:0;color:#fff;',
      'background:linear-gradient(90deg,#5b8cff,#a06bff)}',
      '#ncvo button:disabled{opacity:.45;cursor:default}',
      '#ncvo .ncvo-say{display:none;margin-top:10px;padding:10px 12px;border-radius:10px;font-size:14px;overflow-wrap:anywhere}',
      '#ncvo .ncvo-say.on{display:block}',
      '#ncvo .ncvo-say small{display:block;margin-top:3px;font-size:12px;opacity:.85}',
      '#ncvo .ncvo-say.ok{background:#0d2f24;border:1px solid #1c6b4f;color:#b6f2d8}',
      '#ncvo .ncvo-say.no{background:#3a1420;border:1px solid #7d2540;color:#ffc7d4}',
      '#ncvo .ncvo-say.info{background:#0e2438;border:1px solid #1d4a6e;color:#bcdcf5}',
      '#ncvo .ncvo-out{display:none;margin-top:10px}',
      '#ncvo .ncvo-out.on{display:block}',
      '#ncvo .ncvo-audio{display:block;width:100%;height:44px}',
      '#ncvo .ncvo-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}',
      '#ncvo .ncvo-add,#ncvo .ncvo-dl{flex:1 1 150px;min-height:46px;padding:10px 14px;display:inline-flex;align-items:center;justify-content:center;text-align:center;text-decoration:none}',
      '#ncvo .ncvo-add{border:0;background:#00E5FF;color:#04212b}',
      '#ncvo .ncvo-dl{border:1px solid #1d3f5c;background:#122a3e;color:#dbeafe}',
      '#ncvo :focus-visible{outline:2px solid #00E5FF;outline-offset:2px}',
      /* a phone: everything has to show at once on a 360 by 740 screen, the two buttons at the bottom included */
      '@media (max-width:520px){#ncvo{padding:8px;align-items:flex-start}#ncvo .ncvo-box{padding:14px;max-height:calc(100dvh - 16px)}'
      + '#ncvo .ncvo-text{min-height:88px}#ncvo .ncvo-add,#ncvo .ncvo-dl{padding:10px 8px}}',
      /* the button in the Audio panel: the bundle's own look, tall enough for a thumb */
      '.ncvo-open{min-height:44px}',
      /* Light mode. nova.js puts data-theme on <html>; a box that stays dark
         when the rest of the editor turns white was complained about once. */
      'html[data-theme="light"] #ncvo{background:rgba(238,243,249,.88)}',
      'html[data-theme="light"] #ncvo .ncvo-box{background:#fff;border-color:#dbe4ee;color:#16233a}',
      'html[data-theme="light"] #ncvo h2{color:#0b1220}',
      'html[data-theme="light"] #ncvo .ncvo-lede,html[data-theme="light"] #ncvo label,html[data-theme="light"] #ncvo .ncvo-note,html[data-theme="light"] #ncvo .ncvo-count{color:#54697f}',
      'html[data-theme="light"] #ncvo .ncvo-text,html[data-theme="light"] #ncvo .ncvo-voice{background:#fff;color:#17263b;border-color:#cfdbe8}',
      'html[data-theme="light"] #ncvo .ncvo-x,html[data-theme="light"] #ncvo .ncvo-dl{background:#eef3f9;border-color:#cfdbe8;color:#17263b}',
      'html[data-theme="light"] #ncvo .ncvo-add{background:#0aa5c2;color:#fff}',
      'html[data-theme="light"] #ncvo .ncvo-count.over{color:#b3203f}',
      'html[data-theme="light"] #ncvo .ncvo-say.ok{background:#e6f7ef;border-color:#7fcaa8;color:#0d5138}',
      'html[data-theme="light"] #ncvo .ncvo-say.no{background:#fdeaf0;border-color:#e39ab0;color:#7d1533}',
      'html[data-theme="light"] #ncvo .ncvo-say.info{background:#e8f1fb;border-color:#9dc2e4;color:#12385d}'
    ].join('');
    document.head.appendChild(s);
  }

  /* ---- the box --------------------------------------------------------------
     Built once per language and then only shown and hidden, so what was typed
     and a voice that was made but not yet added are still there if it is
     closed by mistake. */
  var back = null, ui = null, builtIn = '';
  var isOpen = false, lastFocus = null;
  var busy = false;
  var take = null;                /* { blob, url, text, voice, duration, added } — the voice just made */
  var fromClip = false;           /* the words in the box came from a text clip and nobody has touched them */

  function build() {
    styles();
    if (back) back.remove();
    back = mk('div'); back.id = 'ncvo';
    var box = mk('div', 'ncvo-box');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ncvo-h');

    var x = mk('button', 'ncvo-x', '×'); x.type = 'button'; x.setAttribute('aria-label', t('close')); x.title = t('close');
    var h = mk('h2', '', t('title')); h.id = 'ncvo-h';
    var lede = mk('p', 'ncvo-lede', t('lede'));

    var l1 = mk('label', '', t('what')); l1.htmlFor = 'ncvo-text';
    var ta = mk('textarea', 'ncvo-text'); ta.id = 'ncvo-text'; ta.maxLength = MAX; ta.rows = 4; ta.placeholder = t('hint');
    ta.setAttribute('aria-describedby', 'ncvo-count');
    var count = mk('div', 'ncvo-count', '0 / ' + MAX); count.id = 'ncvo-count';

    var l2 = mk('label', '', t('voice')); l2.htmlFor = 'ncvo-voice';
    var sel = mk('select', 'ncvo-voice'); sel.id = 'ncvo-voice';
    VOICES.forEach(function (v) {
      var o = mk('option', '', v[0] + ' — ' + (langNow() === 'id' ? v[2] : v[1])); o.value = v[0];
      sel.appendChild(o);
    });

    var note = mk('p', 'ncvo-note', t('note'));
    var go = mk('button', 'ncvo-go', t('go')); go.type = 'button'; go.disabled = true;
    var say = mk('div', 'ncvo-say'); say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite');

    var out = mk('div', 'ncvo-out');
    var audio = mk('audio', 'ncvo-audio'); audio.controls = true; audio.preload = 'metadata';
    var acts = mk('div', 'ncvo-acts');
    var add = mk('button', 'ncvo-add', t('add')); add.type = 'button';
    var dl = mk('a', 'ncvo-dl', t('save')); dl.setAttribute('download', 'novaclip-voice.wav');
    acts.appendChild(add); acts.appendChild(dl);
    out.appendChild(audio); out.appendChild(acts);

    [x, h, lede, l1, ta, count, l2, sel, note, go, say, out].forEach(function (n) { box.appendChild(n); });
    back.appendChild(box);
    document.body.appendChild(back);
    ui = { box: box, x: x, ta: ta, count: count, sel: sel, go: go, say: say, out: out, audio: audio, add: add, dl: dl };
    builtIn = langNow();

    x.addEventListener('click', close);
    /* a press on the dark part around the box closes it; nothing is lost by that */
    back.addEventListener('mousedown', function (e) { if (e.target === back) close(); });
    ta.addEventListener('input', function () { fromClip = false; tell('', ''); counted(); });
    go.addEventListener('click', make);
    add.addEventListener('click', addToTimeline);
  }

  function tell(kind, text, small) {
    if (!ui) return;
    ui.say.textContent = '';
    ui.say.className = 'ncvo-say' + (text ? ' on ' + kind : '');
    if (!text) return;
    ui.say.appendChild(document.createTextNode(text));
    /* the server's own words, as it wrote them, under ours */
    if (small) ui.say.appendChild(mk('small', '', small));
  }

  function counted() {
    if (!ui) return;
    var n = ui.ta.value.length, over = n > MAX;
    ui.count.textContent = n + ' / ' + MAX;
    ui.count.className = 'ncvo-count' + (over ? ' over' : '');
    ui.go.disabled = busy || over || !ui.ta.value.trim();
    if (over) tell('no', t('long', { n: MAX }));
  }

  function showTake() {
    if (!ui) return;
    var on = !!take;
    ui.out.className = 'ncvo-out' + (on ? ' on' : '');
    if (!on) { try { ui.audio.pause(); ui.audio.removeAttribute('src'); ui.audio.load(); } catch (e) {} ui.dl.removeAttribute('href'); return; }
    ui.audio.src = take.url;
    ui.dl.href = take.url;
    ui.add.disabled = !!take.added;
  }
  function dropTake() {
    if (take) { try { URL.revokeObjectURL(take.url); } catch (e) {} }
    take = null; showTake();
  }

  function open(prefill) {
    var words = typeof prefill === 'string' ? prefill.trim() : '';
    var kept = ui ? ui.ta.value : '', keptVoice = ui ? ui.sel.value : '';
    if (!back || !back.isConnected || builtIn !== langNow()) {
      build();
      ui.ta.value = kept; if (keptVoice) ui.sel.value = keptVoice;
      showTake();
    }
    if (!isOpen) lastFocus = document.activeElement;
    var note = '';
    if (words && words !== ui.ta.value.trim()) {
      /* other words than the ones the last voice was made from: that voice is not theirs */
      if (words.length > MAX) { words = words.slice(0, MAX); note = t('cut', { n: MAX }); }
      ui.ta.value = words; fromClip = true; dropTake();
    } else if (!words && fromClip && !take) {
      /* the box still holds a text clip's words from last time, untouched, and
         this time no text clip is selected: they are not what is wanted now */
      ui.ta.value = ''; fromClip = false;
    }
    tell('', ''); counted();
    if (note) tell('info', note);
    back.className = 'on'; isOpen = true;
    try { ui.ta.focus(); ui.ta.setSelectionRange(ui.ta.value.length, ui.ta.value.length); } catch (e) {}
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    if (back) back.className = '';
    try { if (ui) ui.audio.pause(); } catch (e) {}
    var f = lastFocus; lastFocus = null;
    try { if (f && f.isConnected && typeof f.focus === 'function') f.focus(); } catch (e) {}
  }

  /* ---- the keyboard, while the box is open ----------------------------------
     The editor listens for keys on the window: Space plays, Delete removes the
     selected clip, C V X D R and a dozen more each do something. With this box
     open and a button in it focused, those keys would still reach the editor:
     press Delete after "Add to timeline" and the voice just added is gone.
     So while it is open every key belongs to the box, and the editor is not
     told. Typing is not touched: stopping an event here does not stop the
     letter going into the text box.

     This file is loaded before editor-keys.js for that reason: listeners on
     the same thing run in the order they were added, and this one has to be
     first to be able to stop the others. */
  function tabbable() {
    var list = ui.box.querySelectorAll('button,select,textarea,a[href],audio[controls]'), out = [];
    for (var i = 0; i < list.length; i++) if (!list[i].disabled && list[i].offsetParent !== null) out.push(list[i]);
    return out;
  }
  window.addEventListener('keydown', function (e) {
    if (!isOpen || !ui || !back || !back.isConnected) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); make(); return; }
    if (e.key === 'Tab') {
      /* Tab goes round inside the box, not out to the editor behind it */
      var f = tabbable(); if (!f.length) return;
      var at = f.indexOf(document.activeElement);
      if (e.shiftKey && at <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (at < 0 || at === f.length - 1)) { e.preventDefault(); f[0].focus(); }
    }
  }, true);

  /* THE EDITOR'S KEYS STOP AT AN OPEN BOX. With the Projects list or the Voice
     changer over the editor, Delete took away the clip behind it and S cut it. A
     box that says aria-modal and is what you see in the middle of the window has
     the keys to itself; typing, Escape, Tab and Enter reach it as always. */
  window.addEventListener('keydown', function (e) {
    if (/^(Escape|Tab|Enter)$/.test(e.key)) return;
    var t = e.target;
    if (t && t.closest && t.closest('input,textarea,select,[contenteditable]')) return;
    var mid = document.elementFromPoint(innerWidth / 2, innerHeight / 2), box = mid && mid.closest && mid.closest('[aria-modal="true"]');
    if (!box || (/^Arrow/.test(e.key) && box.id !== 'ncpj' && box.id !== 'ncvc')) return;
    e.stopImmediatePropagation();
  }, true);

  /* ---- how long a sound is ---------------------------------------------------
     A WAV says it in its header. Anything else is asked of the browser, and
     if that fails the answer is 0, which the editor takes to mean "find out". */
  function wavSeconds(buf) {
    try {
      var d = new DataView(buf);
      if (d.byteLength < 44 || d.getUint32(0, false) !== 0x52494646 || d.getUint32(8, false) !== 0x57415645) return 0;   /* "RIFF" … "WAVE" */
      var rate = d.getUint32(28, true);
      return rate > 0 ? (d.byteLength - 44) / rate : 0;
    } catch (e) { return 0; }
  }
  function playSeconds(url) {
    return new Promise(function (ok) {
      var a = document.createElement('audio'), done = false;
      function end(v) { if (done) return; done = true; try { a.removeAttribute('src'); a.load(); } catch (e) {} ok(v > 0 && isFinite(v) ? v : 0); }
      a.preload = 'metadata'; a.onloadedmetadata = function () { end(a.duration); }; a.onerror = function () { end(0); };
      setTimeout(function () { end(0); }, 6000);
      a.src = url;
    });
  }

  /* ---- asking for the voice --------------------------------------------------
     One request at a time. The server answers with the sound itself when it
     worked and with a line of JSON when it did not, so the kind of answer is
     what is looked at, not only the number. */
  function refusal(status, why) {
    var e = new Error(status === 429 ? t('limit') : status === 413 ? t('long', { n: MAX }) : status === 401 ? t('account') : t('failed'));
    e.small = why || ''; e.ours = true;
    return e;
  }
  function make() {
    if (busy || !ui) return;
    var text = ui.ta.value.trim(), voice = ui.sel.value || 'Orus';
    if (!text) return;
    if (text.length > MAX) { tell('no', t('long', { n: MAX })); return; }

    busy = true;
    dropTake();
    ui.go.textContent = t('busy'); ui.go.setAttribute('aria-busy', 'true');
    counted();
    tell('info', t('busy'));

    var stop = null, timer = 0;
    try { stop = new AbortController(); timer = setTimeout(function () { stop.abort(); }, WAIT_MS); } catch (e) {}

    Promise.resolve().then(function () {
      if (navigator.onLine === false) { var off = new Error(t('offline')); off.ours = true; throw off; }
      /* ncAiHeaders refuses here, in the reader's language, when a parent has switched the AI off */
      return window.ncAiHeaders ? window.ncAiHeaders() : { 'Content-Type': 'application/json' };
    }).then(function (headers) {
      var base = window.NC_AI_WORKER_URL;
      if (!base) throw refusal(0, '');
      return fetch(base + '/tts', { method: 'POST', headers: headers, body: JSON.stringify({ text: text, voice: voice }), signal: stop ? stop.signal : undefined })
        .catch(function (e) {
          var err = new Error(e && e.name === 'AbortError' ? t('slow') : t('offline')); err.ours = true; throw err;
        });
    }).then(function (res) {
      var type = res.headers.get('Content-Type') || '';
      if (!res.ok || type.indexOf('audio') < 0) {
        return res.text().then(function (body) {
          var why = '';
          if (window.ncCareCard && window.ncCareCard(res, body)) { var calm = new Error(res.headers.get('X-NovaClip-Care') === 'id' ? 'Istirahat sebentar. Suaranya bisa menunggu.' : 'Take a moment. The voice can wait.'); calm.ours = true; throw calm; }
          try { why = String((JSON.parse(body) || {}).error || ''); } catch (e) {}
          throw refusal(res.status, why.slice(0, 300));
        });
      }
      return res.blob();
    }).then(function (blob) {
      if (!blob || blob.size < 100) throw refusal(0, '');
      /* Response reads a blob on browsers too old to have blob.arrayBuffer */
      return (blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer()).then(function (buf) {
        var url = URL.createObjectURL(blob), secs = wavSeconds(buf);
        return (secs > 0 ? Promise.resolve(secs) : playSeconds(url)).then(function (d) {
          take = { blob: blob, url: url, text: text, voice: voice, duration: d, added: false };
        });
      });
    }).then(function () {
      showTake();
      tell('ok', t('done'));
    }).catch(function (e) {
      /* ours: a sentence from the table above. Anything else is ncAiHeaders
         speaking (a parent's switch), already in the reader's language. */
      tell('no', e && e.message ? String(e.message) : t('failed'), e && e.small);
    }).then(function () {
      clearTimeout(timer);
      busy = false;
      ui.go.textContent = t('go'); ui.go.removeAttribute('aria-busy');
      /* counted() would put "too long" over what was just said; only the button needs it */
      ui.go.disabled = ui.ta.value.length > MAX || !ui.ta.value.trim();
    });
  }

  /* ---- onto the timeline ----------------------------------------------------- */
  function clock(sec) {
    var s = Math.max(0, Math.floor(sec)), m = Math.floor(s / 60), r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }
  function freeAt(clips, trackId, at, len) {
    for (var i = 0; i < clips.length; i++) {
      var c = clips[i];
      if (c.trackId === trackId && c.start < at + len - 0.001 && at < c.start + c.duration - 0.001) return false;
    }
    return true;
  }
  function addToTimeline() {
    var st = state();
    if (!take || take.added) return;
    if (!st || !st.addAssets || !st.addClipFromAsset) { tell('no', t('nostore')); return; }
    var at = Math.max(0, +st.playhead || 0), len = take.duration > 0 ? take.duration : 5;
    var id = 'asset_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36);
    var words = take.text.replace(/\s+/g, ' ');
    var where = null;
    function place() {
      var s = state(), tracks = s.tracks || [], i;
      for (i = 0; i < tracks.length; i++) {
        if (tracks[i].kind === 'audio' && !tracks[i].locked && freeAt(s.clips || [], tracks[i].id, at, len)) { where = tracks[i]; break; }
      }
      if (!where) {
        /* every sound track is locked or has something there: a new one, never on top */
        s.addTrack('audio');
        var now = state().tracks || [];
        for (i = now.length - 1; i >= 0; i--) if (now[i].kind === 'audio' && !now[i].locked && !tracks.some(function (x) { return x.id === now[i].id; })) { where = now[i]; break; }
      }
      if (where) state().addClipFromAsset(id, where.id, at);
    }
    try {
      /* Into the library first, and outside the one step below. The library is
         not something Undo keeps, and editor-core.js's addAssets ends the
         "one step" early if it is called inside it: the new track and the clip
         then took two presses of Undo, and the first left an empty track.
         Its own address for the editor to keep: the one the player uses is
         thrown away when the next voice is made. */
      st.addAssets([{ id: id, name: t('name') + ': ' + (words.length > 32 ? words.slice(0, 31) + '…' : words), kind: 'audio', url: URL.createObjectURL(take.blob),
                      duration: take.duration > 0 ? +take.duration.toFixed(3) : 0, width: 0, height: 0, thumbnail: '', createdAt: Date.now() }]);
      /* one Undo for the track and the clip together (editor-core.js) */
      if (window.__ncOneStep) window.__ncOneStep(place); else place();
    } catch (e) { where = null; }
    var landed = where && (state().clips || []).some(function (c) { return c.assetId === id; });
    if (!landed) { tell('no', t('notadded')); return; }
    take.added = true;
    ui.add.disabled = true;
    tell('ok', t('added', { t: clock(at), k: where.name || '' }));
  }

  /* ---- the button in the Audio panel -----------------------------------------
     The panel is React's, and it is taken down and put up again every time
     another panel is opened. So the button is put back whenever it is missing,
     checked once per frame at most, and never twice: the place it goes is
     asked first whether it already has one.

     The place is found by what is in it, not by what it says: an "audio files"
     picker with a button either side (Import Audio, Record Voiceover). The
     words on those buttons change with the language. */
  function audioPanel() {
    var ins = document.querySelectorAll('input[type="file"][accept^="audio/"]');
    for (var i = 0; i < ins.length; i++) {
      var p = ins[i].parentElement, a = ins[i].previousElementSibling, b = ins[i].nextElementSibling;
      if (p && a && b && a.tagName === 'BUTTON' && b.tagName === 'BUTTON' && !p.closest('#ncvo') && !p.closest('#ncvc')) return { host: p, record: b };
    }
    return null;
  }
  function placeButton() {
    var at = audioPanel();
    if (!at) return;
    var have = at.host.querySelector('.ncvo-open');
    if (have) {
      /* the language was changed while the panel was open */
      if (have.getAttribute('data-lang') !== langNow()) { have.lastChild.textContent = ' ' + t('title'); have.setAttribute('data-lang', langNow()); }
      return;
    }
    var b = mk('button', 'ncvo-open flex w-full items-center justify-center gap-2 rounded-lg bg-ink-700/60 px-3 py-2.5 text-sm font-medium text-ink-200 transition-colors hover:bg-ink-600');
    b.type = 'button'; b.setAttribute('data-lang', langNow());
    b.appendChild(svg(ICON)); b.appendChild(document.createTextNode(' ' + t('title')));
    b.addEventListener('click', function () { open(''); });
    /* last in the row of buttons, which puts it straight under Record Voiceover */
    at.host.appendChild(b);
  }
  var queued = 0;
  function schedule() {
    if (queued) return;
    queued = requestAnimationFrame(function () { queued = 0; try { placeButton(); } catch (e) {} });
  }
  function watch() {
    styles();
    try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    schedule();
  }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);

  window.NC_VOICE = { open: open, close: close };

  /* SENT HERE FOR THE VOICE TOOL (Start here, "Text to speech"): open it once
     the editor is on screen and nothing that has to be answered first, such as
     the age question, is in front of it. Two minutes, then it gives up. */
  if (/[?&]voice=1(&|$)/.test(location.search)) {
    var tries = 0, wait = setInterval(function () {
      if (++tries > 480) { clearInterval(wait); return; }
      if (!document.querySelector('input[type="file"]')) return;   /* the editor has not drawn itself yet */
      if (window.ncWalled && window.ncWalled()) return;
      clearInterval(wait); open();
    }, 250);
  }
}());
