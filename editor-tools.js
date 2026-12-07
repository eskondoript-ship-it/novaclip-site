/* NOVACLIP — THE EDITOR'S TOOLS, IN AN ORDER, AND ALL ON ONE SCREEN
 * ===========================================================================
 * Asked for: "organize the editor too", and to keep it simple.
 *
 * WHAT WAS WRONG, MEASURED. The tool rail down the left of the editor holds
 * nineteen tools in one unbroken column, in the order they happened to be
 * written: Media, Text, Transitions, Effects, Emojis, Stickers, Photos,
 * Footage, Audio, Memes, SFX, Voice changer, Record yourself, Edits, Looks,
 * Captions, Director, Mini window, 3D. On a 768-pixel-tall laptop the rail
 * is 331 pixels of a 1036-pixel list: six tools showing and thirteen below
 * the fold with nothing to say they are there. "Record yourself" — one of
 * the first things somebody wants — was the thirteenth.
 *
 * TWO THINGS, BOTH SMALL.
 *
 * ONE: THE RAIL IS GROUPED. Four short headings and the tools sorted under
 * them by what they are for:
 *
 *     ADD     what goes on the timeline   Media, Record, Footage, Photos,
 *                                         Audio, SFX, Memes
 *     TEXT    words and stickers          Text, Captions, Emojis, Stickers
 *     STYLE   how it looks                Effects, Transitions, Looks,
 *                                         Edits, 3D
 *     SMART   does it for you             Director, Voice changer
 *
 * TWO: "ALL TOOLS" AT THE TOP. One button that opens every tool on one
 * screen, grouped the same way, each with a line saying what it does, and a
 * box to type in: "music" finds Audio, "subtitles" finds Captions, "blur"
 * finds Effects. Pressing one opens that tool, exactly as its rail button
 * would. Nothing has to be scrolled to be found.
 *
 * HOW, WITHOUT MOVING ANYTHING. The rail's buttons belong to the compiled
 * bundle, and a node React owns must not be moved from under it. So nothing
 * is moved: the rail is a flex column, and CSS `order` changes where each
 * button is DRAWN while the document stays exactly as React left it. The
 * headings and the All tools button are appended at the end, the way
 * editor-rail.js already appends its own, and ordered into place the same
 * way. If the bundle's rail ever stops having the thirteen buttons this
 * expects, nothing is reordered and only the All tools button is added.
 *
 * The sentences under each tool are in English; the tool names are the
 * rail's own, in whatever language it is showing.
 *
 * GOES WITH editor-rail.js, which puts Looks, Captions, Edits, Director, the
 * floating window and 3D in the rail in the first place.
 * ===========================================================================
 */
(function () {
  'use strict';
  if (window.NC_TOOLS) return;

  /* The bundle's own thirteen, by position — they carry no name that
     survives a change of language. */
  var BUNDLE = ['media', 'text', 'transitions', 'effects', 'emojis', 'stickers', 'photos',
                'footage', 'audio', 'memes', 'sfx', 'voice', 'record'];
  /* The ones editor-rail.js adds, by the pill each stands in for. */
  var ADDED = { '.nced-btn': 'edits', '.nclk-btn': 'looks', '.nccap-btn': 'captions',
                '.ncdir-btn': 'director', '.ncfloat-btn': 'window', '.nc3d-btn': 'model', '.ncmv-btn': 'moves', '.nccn-btn': 'cinema' };

  var GROUPS = [
    ['add', 'Add', 'What goes on the timeline'],
    ['text', 'Text', 'Words, captions and stickers'],
    ['style', 'Style', 'How it looks'],
    ['smart', 'Smart', 'Does it for you'],
    ['more', 'More', '']
  ];
  /* key: [group, what it does, extra words to find it by] */
  var INFO = {
    media:       ['add',   'Bring in your own videos, pictures and sound.', 'upload import file clip video picture'],
    record:      ['add',   'Record your camera, your screen or your voice.', 'camera webcam screen microphone selfie'],
    footage:     ['add',   'Free stock video clips to drop in.', 'stock b-roll clips'],
    photos:      ['add',   'Free stock photos.', 'stock images pictures'],
    audio:       ['add',   'Music and sound for the timeline.', 'music song soundtrack sound'],
    sfx:         ['add',   'Sound effects: whoosh, pop, ding.', 'sound effects whoosh boom'],
    memes:       ['add',   'Meme clips and sounds.', 'meme funny'],
    text:        ['text',  'Titles and text on the video.', 'title words font subtitle'],
    captions:    ['text',  'Subtitles for the selected clip, from your script.', 'subtitles cc captions words'],
    emojis:      ['text',  'Emojis to put on the video.', 'emoji smiley'],
    stickers:    ['text',  'Stickers and shapes.', 'sticker shape arrow'],
    effects:     ['style', '1,000 effects: colour, blur, glitch, weather, frames.', 'filter blur glitch vhs glow rain snow border duotone'],
    transitions: ['style', '1,000 transitions between clips.', 'fade wipe slide zoom spin cut'],
    looks:       ['style', '71 ready-made looks: a grade, effects and moves in one press.', 'grade colour color filter lut cinematic template preset look edit 3d'],
    edits:       ['style', 'Split-screen comparison layouts.', 'split screen side by side compare'],
    model:       ['style', 'About 200 3D models (public domain) and your own, turning on the video.', '3d model cube glb obj stl three car food character astronaut ghost tree ship furniture'],
    cinema:      ['style', 'Shadow, glow and outline for any clip, and the finishing a film gets: bars, grain, halation, flares.', 'shadow drop glow outline stroke sticker neon cinematic film letterbox bars grain halation flare bloom vignette pro depth'],
    moves:       ['style', 'Zooms, shakes, rewinds, speed ramps and word-by-word text, one press each.', 'zoom reverse rewind shake punch velocity speed ramp slow motion keyframe animation pop slide typewriter word edit'],
    director:    ['smart', 'Describe the edit in words; it plans it and you approve.', 'ai auto edit plan assistant'],
    voice:       ['smart', 'Change how a voice sounds.', 'voice changer pitch robot'],
    window:      ['more',  'A small floating window for your script or stats.', 'mini floating window picture in picture']
  };
  var ORDER = ['media', 'record', 'footage', 'photos', 'audio', 'sfx', 'memes',
               'text', 'captions', 'emojis', 'stickers',
               'effects', 'transitions', 'moves', 'cinema', 'looks', 'edits', 'model',
               'director', 'voice', 'window'];

  var CSS = [
    '.nctool-g{order:0;flex:none;width:100%;text-align:center;padding:9px 0 2px;font:800 8px/1 Inter,system-ui,sans-serif;',
      'letter-spacing:.1em;text-transform:uppercase;color:#8B93AD;pointer-events:none;user-select:none}',
    '.nctool-all{color:#C4B5FD !important}',
    '.nctool-all span.lbl{font:700 9px/1.1 system-ui;text-align:center}',
    '.nctool-all svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}',
    '.nctool-on .ncrail-sep{display:none !important}',
    '.nctool-p{position:fixed;left:84px;top:112px;width:min(620px,calc(100vw - 100px));max-height:calc(100vh - 136px);overflow:auto;z-index:9000;',
      'background:rgba(17,19,30,.97);color:#E6E9F2;border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 18px 50px rgba(0,0,0,.45);padding:14px 14px 10px;font:500 13px/1.4 Inter,system-ui,sans-serif}',
    '.nctool-p .top{display:flex;gap:8px;align-items:center;margin-bottom:6px}',
    '.nctool-p .top b{font:800 15px/1 Inter,system-ui,sans-serif;white-space:nowrap}',
    '.nctool-p .top input{flex:1;min-width:0;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);',
      'color:inherit;padding:0 11px;font:500 13px system-ui;outline:none}',
    '.nctool-p .top input:focus{border-color:#00E5FF}',
    '.nctool-p .top button{all:unset;cursor:pointer;width:28px;height:28px;border-radius:8px;text-align:center;font-size:17px}',
    '.nctool-p .top button:hover{background:rgba(255,255,255,.1)}',
    '.nctool-p h5{margin:12px 2px 6px;font:800 10px/1 system-ui;letter-spacing:.09em;text-transform:uppercase;color:#A8B0C6}',
    '.nctool-p h5 i{font-style:normal;font-weight:500;letter-spacing:0;text-transform:none;margin-inline-start:6px;color:#8B93AD}',
    '.nctool-p .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}',
    '.nctool-p .t{all:unset;cursor:pointer;display:flex;gap:9px;align-items:flex-start;padding:9px 10px;border-radius:11px;',
      'border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.035);box-sizing:border-box}',
    '.nctool-p .t:hover,.nctool-p .t:focus-visible{border-color:#00E5FF;background:rgba(0,229,255,.07)}',
    '.nctool-p .t svg{flex:none;width:20px;height:20px;margin-top:1px;stroke:currentColor;fill:none;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}',
    '.nctool-p .t strong{display:block;font:700 13px/1.2 system-ui}',
    '.nctool-p .t span{display:block;margin-top:2px;font-size:11.5px;line-height:1.35;color:#A8B0C6}',
    '.nctool-p .none{padding:14px 4px;color:#A8B0C6}',
    'html[data-theme="light"] .nctool-g{color:#4A556B}',
    'html[data-theme="light"] .nctool-all{color:#4C2FC0 !important}',
    'html[data-theme="light"] .nctool-p{background:rgba(255,255,255,.985);color:#1B2233;border-color:rgba(15,23,42,.16)}',
    'html[data-theme="light"] .nctool-p .top input{border-color:rgba(15,23,42,.25);background:rgba(15,23,42,.04)}',
    'html[data-theme="light"] .nctool-p h5,html[data-theme="light"] .nctool-p .t span,html[data-theme="light"] .nctool-p .none{color:#4A556B}',
    'html[data-theme="light"] .nctool-p h5 i{color:#5B667C}',
    'html[data-theme="light"] .nctool-p .t{border-color:rgba(15,23,42,.14);background:rgba(15,23,42,.025)}',
    'html[data-theme="light"] .nctool-p .t:hover,html[data-theme="light"] .nctool-p .t:focus-visible{border-color:#0B7285;background:rgba(11,114,133,.07)}',
    '@media (max-width:640px){.nctool-p{left:8px;right:8px;width:auto;top:64px;max-height:calc(100vh - 80px)}}'
  ].join('');

  function css() {
    if (document.getElementById('nctoolcss')) return;
    var s = document.createElement('style'); s.id = 'nctoolcss'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* Every tool in the rail, as { key, el, name }. */
  function tools(nav) {
    var out = [], own = nav.querySelectorAll('button:not(.ncrail-i):not(.nctool-all)');
    var known = own.length === BUNDLE.length;
    for (var i = 0; i < own.length; i++) {
      out.push({ key: known ? BUNDLE[i] : 'x' + i, el: own[i], name: (own[i].textContent || '').trim() });
    }
    var add = nav.querySelectorAll('button.ncrail-i');
    for (var j = 0; j < add.length; j++) {
      var k = ADDED[add[j].getAttribute('data-ncrail')] || ('y' + j);
      out.push({ key: k, el: add[j], name: (add[j].textContent || '').trim() });
    }
    out.known = known;
    return out;
  }

  var sig = '';
  function apply() {
    var nav = document.querySelector('#root nav');
    if (!nav) { sig = ''; return; }
    var list = tools(nav);
    var now = list.length + '|' + list.known + '|' + (nav.querySelector('.nctool-all') ? 1 : 0) + '|' + nav.querySelectorAll('.nctool-g').length;
    if (now === sig) return;
    css();

    var all = nav.querySelector('.nctool-all');
    if (!all) {
      var model = nav.querySelector('button:not(.ncrail-i)');
      all = document.createElement('button');
      all.type = 'button';
      all.className = (model ? model.className.replace(/bg-brand-\S+|text-brand-\S+/g, '').trim()
        : 'group relative flex h-12 w-12 flex-col items-center justify-center gap-0.5 rounded-xl transition-all') + ' nctool-all';
      all.title = 'Every tool on one screen, with a search box';
      all.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg><span class="lbl">All tools</span>';
      all.style.order = '-1';
      all.onclick = function (e) { e.preventDefault(); e.stopPropagation(); toggle(); };
      nav.appendChild(all);
    }

    /* Only a rail laid out as a column gets headings and a new order; a row
       (a narrow screen) keeps the order it has and gains the button. */
    var column = false;
    try { column = /column/.test(getComputedStyle(nav).flexDirection); } catch (e) {}
    var old = nav.querySelectorAll('.nctool-g');
    for (var o = 0; o < old.length; o++) old[o].parentNode.removeChild(old[o]);
    if (list.known && column) {
      nav.classList.add('nctool-on');
      var at = 10, lastGroup = '';
      ORDER.forEach(function (key) {
        var t = list.filter(function (x) { return x.key === key; })[0];
        if (!t) return;
        var grp = INFO[key][0];
        if (grp !== lastGroup && grp !== 'more') {
          var h = document.createElement('div');
          h.className = 'nctool-g';
          h.textContent = GROUPS.filter(function (g) { return g[0] === grp; })[0][1];
          h.style.order = String(at++);
          nav.appendChild(h);
        }
        lastGroup = grp;
        t.el.style.order = String(at++);
      });
      /* anything this file has never heard of goes last, not first */
      list.forEach(function (t) { if (!INFO[t.key]) t.el.style.order = String(at++); });
    } else {
      nav.classList.remove('nctool-on');
      list.forEach(function (t) { t.el.style.order = ''; });
    }
    list = tools(nav);
    sig = list.length + '|' + list.known + '|1|' + nav.querySelectorAll('.nctool-g').length;
  }

  /* ---- the All tools screen ---------------------------------------------- */
  var panel = null;
  function close() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null;
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onOutside, true);
  }
  function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
  function onOutside(e) {
    if (!panel || panel.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.nctool-all')) return;
    close();
  }
  function toggle() { if (panel) close(); else open(); }

  function open() {
    var nav = document.querySelector('#root nav');
    if (!nav) return;
    css();
    var list = tools(nav);
    panel = document.createElement('div');
    panel.className = 'nctool-p';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'All tools');
    var top = document.createElement('div'); top.className = 'top';
    var title = document.createElement('b'); title.textContent = 'All tools';
    var q = document.createElement('input');
    q.type = 'search'; q.placeholder = 'Find a tool — try "music", "subtitles", "blur"'; q.setAttribute('aria-label', 'Find a tool');
    var x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.onclick = close;
    top.appendChild(title); top.appendChild(q); top.appendChild(x);
    panel.appendChild(top);
    var body = document.createElement('div');
    panel.appendChild(body);

    function use(t) {
      close();
      try { t.el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      t.el.click();
    }
    function tile(t) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 't';
      var svg = t.el.querySelector('svg');
      if (svg) { var c = svg.cloneNode(true); c.removeAttribute('class'); b.appendChild(c); }
      var w = document.createElement('div');
      var s = document.createElement('strong'); s.textContent = t.name; w.appendChild(s);
      var info = INFO[t.key];
      if (info) { var d = document.createElement('span'); d.textContent = info[1]; w.appendChild(d); }
      b.appendChild(w);
      b.onclick = function () { use(t); };
      return b;
    }
    var first = null;
    function draw() {
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      body.textContent = ''; first = null;
      var shown = 0;
      GROUPS.forEach(function (G) {
        var mine = [];
        ORDER.forEach(function (key) {
          if (INFO[key][0] !== G[0]) return;
          var t = list.filter(function (z) { return z.key === key; })[0];
          if (t) mine.push(t);
        });
        if (G[0] === 'more') list.forEach(function (t) { if (!INFO[t.key]) mine.push(t); });
        mine = mine.filter(function (t) {
          if (!words.length) return true;
          var hay = (t.name + ' ' + (INFO[t.key] ? INFO[t.key][1] + ' ' + INFO[t.key][2] : '')).toLowerCase();
          return words.every(function (w) { return hay.indexOf(w) >= 0; });
        });
        if (!mine.length) return;
        var h = document.createElement('h5'); h.textContent = G[1];
        if (G[2]) { var i = document.createElement('i'); i.textContent = G[2]; h.appendChild(i); }
        body.appendChild(h);
        var g = document.createElement('div'); g.className = 'g';
        mine.forEach(function (t) { if (!first) first = t; g.appendChild(tile(t)); shown++; });
        body.appendChild(g);
      });
      if (!shown) {
        var n = document.createElement('div'); n.className = 'none';
        n.textContent = 'No tool matches that. Effects and Transitions have their own search for the 1,000 inside each.';
        body.appendChild(n);
      }
    }
    q.oninput = draw;
    q.onkeydown = function (e) { if (e.key === 'Enter' && first) { e.preventDefault(); use(first); } };
    draw();
    document.body.appendChild(panel);
    document.addEventListener('keydown', onKey, true);
    setTimeout(function () { document.addEventListener('pointerdown', onOutside, true); }, 0);
    /* Not on a touch screen: focusing a field there throws the keyboard up
       over the very list somebody opened this to read. */
    try { if (!matchMedia('(pointer: coarse)').matches) q.focus(); } catch (e) {}
  }

  /* ==========================================================================
     ONE PANEL AT A TIME
     ==========================================================================
     Found on a bug hunt, by opening the tools in pairs and measuring: Moves,
     3D, Looks and the effects library each open in the same place, and none
     of them knew about the others. Open Moves and then 3D and there were two
     panels, one exactly on top of the other (100% covered); click Media with
     Moves open and Moves stayed where it was, over the media you had just
     asked for. On a phone the same, with the whole screen.

     Four files make those panels and each attaches its own opener to its own
     button, so there is no one place to put "close the others". There is one
     thing they all do, though: each adds its panel to <body>. So that is what
     is watched — when one of them arrives, the others are closed — and a
     click on one of the editor's own rail tools (Media, Text, Audio...) closes
     the three that float over that column. */
  var SOLO = [
    { sel: '.ncmv', shut: function () { if (window.NC_MOVES) window.NC_MOVES.close(); } },
    { sel: '.nc3d', shut: function () { if (window.NC_3D) window.NC_3D.close(); } },
    { sel: '.nclk', shut: function () { if (window.NC_LOOKS && window.NC_LOOKS.close) window.NC_LOOKS.close(); } },
    { sel: '.nctr', shut: function () { if (window.NC_TRANS_UI) window.NC_TRANS_UI.close(); } },
    { sel: '.nccn', shut: function () { if (window.NC_CINEMA) window.NC_CINEMA.close(); } }
  ];
  function isPanel(node, sel) { return node && node.nodeType === 1 && node.matches && node.matches(sel); }
  function closeAllBut(keep) {
    SOLO.forEach(function (p) {
      if (p.sel === keep) return;
      if (document.querySelector(p.sel)) { try { p.shut(); } catch (e) {} }
    });
    try { if (window.NC_RAIL && window.NC_RAIL.mark) window.NC_RAIL.mark(); } catch (e) {}
  }
  function watchPanels() {
    if (!document.body || watchPanels.on) return;
    watchPanels.on = true;
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var added = list[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          for (var k = 0; k < SOLO.length; k++) if (isPanel(added[j], SOLO[k].sel)) { closeAllBut(SOLO[k].sel); return; }
        }
      }
    }).observe(document.body, { childList: true });
    /* The editor's own tools: Media, Text, Audio and the rest. Transitions
       and Effects open the library themselves, so they are left to it. */
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#root nav button');
      if (!b || b.getAttribute('data-ncrail') || b.classList.contains('nctool-all')) return;
      var word = (b.textContent || '').trim();
      var keep = /^(Transitions|Effects)$/i.test(word) ? '.nctr' : '';
      closeAllBut(keep);
    }, true);
  }

  window.NC_TOOLS = { open: open, close: close, apply: apply, info: INFO, closeAllBut: closeAllBut };
  if (document.body) watchPanels(); else document.addEventListener('DOMContentLoaded', watchPanels);

  /* The rail is filled in by several files on several timers, and rebuilt on
     a language change. A cheap look once a second is enough, and apply()
     does nothing when the rail is as it left it. */
  setInterval(apply, 1000);
  /* ...AND AT ONCE WHEN THE RAIL IS REDRAWN. Reported as "there is a lag when
     i switch between quick edit and complex edit". Measured: the editor
     repaints in about 20ms, and then the rail jumped into its groups 700ms
     LATER — because the look above was the only thing that ever re-ordered
     it, and a look once a second is on average half a second late. The rail
     is now watched: when its buttons change, it is put in order on the very
     next frame, before the eye has seen the raw one. The once-a-second look
     stays as the net under it. */
  (function watchRail() {
    var seen = null, queued = false, mo = null;
    function soon() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; apply(); }); }
    setInterval(function () {
      var nav = document.querySelector('#root nav');
      if (!nav || nav === seen) return;
      seen = nav;
      try { if (mo) mo.disconnect(); mo = new MutationObserver(soon); mo.observe(nav, { childList: true }); } catch (e) {}
      soon();
    }, 400);
    /* The switch itself: a press on either mode button is as good a signal
       as the redraw it causes, and comes first. */
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('button');
      if (b && /^(Quick edit|Simple|Complex)$/i.test((b.textContent || '').trim())) { soon(); setTimeout(soon, 30); setTimeout(soon, 90); }
    }, true);
  })();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
})();
