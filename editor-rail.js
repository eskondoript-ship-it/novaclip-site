/* NOVACLIP — THE TOOLS GO WHERE PEOPLE LOOK FOR THEM
 * ===========================================================================
 * Five tools used to float as pills across the bottom of the editor, on top
 * of the preview. Where each one belongs, as asked:
 *
 *     FX library  ->  the rail's existing TRANSITIONS item. Not a sixth
 *                     entry beside it: the bundle's Transitions panel lists
 *                     26 and the FX library lists 82 including those 26,
 *                     so two rail items would be the same tool twice with
 *                     one of them worse. Clicking Transitions opens the
 *                     bigger one.
 *     Looks       ->  its own rail item
 *     Captions    ->  its own rail item
 *     Reframe     ->  removed entirely, on request. Its pill stays hidden so
 *                     it cannot come back floating over the preview.
 *     Beats       ->  the strip above the timeline, as an icon. It is the
 *                     only one of the five that acts ON the timeline rather
 *                     than on a clip's appearance, and it belongs next to it.
 *
 * And the timeline's "+ Video / + Audio / + Text" row goes: it duplicated
 * Media, Audio and Text, which are rail items with whole panels.
 *
 * ---------------------------------------------------------------------------
 * TWO THINGS THE FIRST VERSION GOT WRONG, BOTH VISIBLE ON SCREEN
 * ---------------------------------------------------------------------------
 * ONE. build() opened with `if (nav.querySelector('.ncrail-i')) return;` —
 * meaning: if ANY of my items exist, assume they all do. The five pills are
 * created by five different files on five different timers, so the first
 * build caught the three that had appeared and then returned early for ever.
 * Looks and the FX library never got a rail item and never got hidden, so
 * they carried on floating over the media panel while the others moved. Now
 * each tool is checked and placed on its own, and a tool that arrives late
 * is picked up on the next pass.
 *
 * TWO. IT MADE THE EDITOR LAG. Even debounced to one run per frame, build()
 * did full-document querySelectorAll scans every single frame for as long as
 * anything on the page was changing — which, in an editor with a playing
 * preview, is always. The work now stops completely once everything is
 * placed: `done` is only cleared when React actually removes the rail, so a
 * settled editor pays one cheap containment check per frame instead of six
 * document-wide scans.
 * ===========================================================================
 */
(function () {
  'use strict';
  if (window.NC_RAIL) return;

  /* Rail items, in the order they read down the column. */
  var TOOLS = [
    { sel: '.nclk-btn',  label: 'Looks',    key: 'ui_rail_looks',
      icon: 'M12 3a9 9 0 1 0 9 9 4 4 0 0 1-4-4h-1a4 4 0 0 1-4-4V3z' },
    { sel: '.nccap-btn', label: 'Captions', key: 'ui_rail_cc',
      icon: 'M3 5h18v14H3zM7 10h4M7 14h7M15 10h2' },
    /* The split-screen comparison builder. Its pill is created off screen by
       editor-edits.js precisely so this rail is where it shows up. */
    { sel: '.nced-btn', label: 'Edits', key: 'ui_rail_edits',
      icon: 'M4 4h16v7H4zM4 13h16v7H4zM9 7.5h6M9 16.5h6' },
    /* The floating window, and the editor is where it earns its place: this
       screen is the whole screen, so the script you are cutting to and your
       own numbers are both a navigation away, and a timeline position is not
       something you want to rebuild from memory. nc-float.js leaves its pill
       off screen for exactly this, the same as Edits above. */
    { sel: '.ncfloat-btn', label: 'Floating window', key: 'nav_window',
      icon: 'M3 5h18v14H3zM13 10h7v7h-7zM7 8h3' },
    /* The Director — describe the edit, it writes the plan. It belongs here
       for the reason this whole file exists: ai-director.js creates its pill
       anchored to the bottom-left, the editor-layout comment above the shelf
       says where that ends up ("On the timeline they covered the tracks"),
       and that is exactly where it landed when it shipped without an entry —
       sitting on the V2 lane. A rail entry is the home, not a seventh pill
       chased around the window. */
    { sel: '.ncdir-btn', label: 'Director', key: 'ui_rail_director',
      icon: 'M4 5h16v14H4zM4 9h16M9 5v4M15 5v4' },
    /* 3D shapes and models on the video. editor-3d.js makes the pill, off
       screen, for this rail to give it a home. */
    { sel: '.nc3d-btn', label: '3D', key: 'ui_rail_3d',
      icon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5' },
    /* Moves: zooms, shakes, rewinds, speed ramps, words one at a time.
       editor-moves.js makes the pill off screen, the same way. */
    { sel: '.ncmv-btn', label: 'Moves', key: 'ui_rail_moves',
      icon: 'M4 12h9M10 8l4 4-4 4M17 5v14M20.5 8v8' },
    /* Cinema: shadow, glow, outline and cinematic finishing. editor-cinema.js
       makes the pill off screen, the same way. */
    { sel: '.nccn-btn', label: 'Cinema', key: 'ui_rail_cinema',
      icon: 'M4 6h16v12H4zM4 9h16M4 15h16M8 6v3M12 6v3M16 6v3M8 15v3M12 15v3M16 15v3' }
  ];
  /* Not rail items: one rides the Transitions entry, one rides the timeline. */
  var FX_SEL = '.nctr-btn';
  var BEAT_SEL = '.ncbeat-btn';
  /* REFRAME IS GONE, asked for directly: "delete reframe".
     It is listed here and not in TOOLS because deleting a rail item is only
     half of it — the rail item was never the control, it was a stand-in for
     reframe.js's own .ncrf-btn pill, and dropping it from TOOLS alone would
     have taken the tidy rail entry away and let the original pill come back
     floating over the preview, which is the state the rail exists to fix.
     So it keeps being hidden, it just no longer gets an entry. reframe.js
     itself is left on disk and untouched: nothing now opens it, and that is
     a one-line change away from being undone if it is wanted back. */
  var GONE = ['.ncrf-btn'];
  /* Every pill this file takes over, so none is left floating. */
  var ALL = TOOLS.map(function (t) { return t.sel; })
                 .concat([FX_SEL, BEAT_SEL]).concat(GONE);

  var CSS = [
    '.ncrail-i{color:#8B93AD;cursor:pointer;border:0;background:none}',
    'html[data-theme="light"] .ncrail-i{color:#566078}',
    '.ncrail-i:hover{background:rgba(255,255,255,.06);color:#E6E9F2}',
    '.ncrail-i.on{background:rgba(124,92,255,.16);color:#C4B5FD}',
    '.ncrail-i span.lbl{font:600 9px/1.1 system-ui;text-align:center}',
    '.ncrail-i svg{width:20px;height:20px;stroke:currentColor;fill:none;',
      'stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.ncrail-sep{width:26px;height:1px;background:rgba(255,255,255,.12);',
      'margin:5px 0 3px;flex:0 0 auto}',
    /* Beats, on the timeline strip. Sized to the row it joins rather than to
       the rail, so it reads as one of the timeline's own controls. */
    '.ncbeat-tl{display:inline-flex;align-items:center;gap:6px;cursor:pointer;',
      'padding:4px 9px;border-radius:8px;font:600 11px/1 system-ui;',
      'color:#A9F0C8;background:rgba(52,211,153,.14);',
      'border:1px solid rgba(52,211,153,.4)}',
    '.ncbeat-tl:hover{background:rgba(52,211,153,.26);color:#D6FFEA}',
    '.ncbeat-tl svg{width:14px;height:14px;stroke:currentColor;fill:none;',
      'stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'
  ].join('');

  function css() {
    if (document.getElementById('ncrail-css')) return;
    var s = document.createElement('style');
    s.id = 'ncrail-css'; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function phrase(key, fallback) {
    try {
      if (typeof window.tr === 'function') {
        var t = window.tr(key);
        if (t && t !== key) return t;
      }
    } catch (e) {}
    return fallback;
  }

  function svgOf(pill, d) {
    try {
      var got = pill && pill.querySelector('svg');
      if (got) { var c = got.cloneNode(true); c.removeAttribute('class'); return c; }
    } catch (e) {}
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d); s.appendChild(p);
    return s;
  }

  /* INLINE, with !important. editor-layout.js positions these with
     b.style.setProperty('left', x, 'important'), and inline !important beats
     stylesheet !important — a rule in CSS loses silently, which this repo has
     already been caught by once. display:none, because a programmatic
     .click() still works through it and that is all this file needs. */
  function hidePills() {
    for (var i = 0; i < ALL.length; i++) {
      var el = document.querySelector(ALL[i]);
      if (!el || el.getAttribute('data-ncrail-hidden')) continue;
      el.setAttribute('data-ncrail-hidden', '1');
      el.style.setProperty('display', 'none', 'important');
    }
  }

  function hideAdders() {
    var b = document.querySelectorAll('button.btn-ghost');
    for (var i = 0; i < b.length; i++) {
      var el = b[i];
      if (el.getAttribute('data-ncrail-gone')) continue;
      if (!/^\+?\s*(Video|Audio|Text)$/i.test((window.ncEn ? window.ncEn(el) : (el.textContent || '')).trim())) continue;
      el.setAttribute('data-ncrail-gone', '1');
      el.style.setProperty('display', 'none', 'important');
    }
  }

  /* ---- the FX library rides the rail items that already name it ----------
     BOTH of them. The rail has a Transitions entry and an Effects entry, and
     the FX library has a tab for each — so each rail item opens the library
     on its own tab. The alternative was new rail entries beside them, which
     would have meant two things called Transitions and two called Effects,
     one of each being the smaller, worse one. The editor has already proved
     that confusing: a person hunting for an added effect clicked the rail's
     Effects three separate times, counted 36, and concluded the 43 new ones
     were never added.

     The bundle's own handler is stopped in the capture phase. Its panels
     list 26 transitions and 36 effects; the library lists 82 and 51
     including those. Letting both run opens the smaller one behind the
     bigger one. */
  var BIND = [
    { word: 'Transitions', key: 'transitions', tab: 'Transitions',
      title: 'Every transition, running' },
    { word: 'Effects',     key: 'effects',     tab: 'Effects',
      title: 'Every effect, running' }
  ];

  function openLibrary(tab) {
    if (!document.querySelector('.nctr')) {
      var pill = document.querySelector(FX_SEL);
      if (pill) pill.click();
    }
    setTimeout(function () {
      var panel = document.querySelector('.nctr');
      if (!panel) return;
      var tabs = panel.querySelectorAll('.cats .cat');
      for (var i = 0; i < tabs.length; i++) {
        if ((window.ncEn ? window.ncEn(tabs[i]) : tabs[i].textContent) !== tab) continue;
        if (tabs[i].className.indexOf('on') < 0) tabs[i].click();
        break;
      }
    }, 80);
    mark();
  }

  function bindTransitions(nav) {
    var btns = nav.querySelectorAll('button'), bound = 0;
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      if (b.classList.contains('ncrail-i')) continue;
      if (b.getAttribute('data-ncfx-bound')) { bound++; continue; }
      var txt = (b.textContent || '').trim();
      /* What it said in English, for when the rail has been translated. */
      var was = window.ncEn ? window.ncEn(b).trim() : txt;
      for (var j = 0; j < BIND.length; j++) {
        var spec = BIND[j];
        if (txt !== spec.word && was !== spec.word && txt !== phrase(spec.key, spec.word)) continue;
        b.setAttribute('data-ncfx-bound', spec.tab);
        b.title = spec.title;
        (function (tab) {
          b.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            openLibrary(tab);
          }, true);
        }(spec.tab));
        bound++;
        break;
      }
    }
    return bound >= BIND.length;
  }

  /* ---- Beats goes on the timeline strip ---------------------------------- */
  function placeBeats() {
    if (document.querySelector('.ncbeat-tl')) return true;
    var pill = document.querySelector(BEAT_SEL);
    if (!pill) return false;
    /* The strip that held + Video / + Audio / + Text. Found by one of those
       buttons rather than by its Tailwind classes, which a rebuild renumbers. */
    var host = null;
    var gone = document.querySelector('button[data-ncrail-gone]');
    if (gone) host = gone.parentElement;
    if (!host) {
      var snap = [].slice.call(document.querySelectorAll('button'))
        .filter(function (b) { return (window.ncEn ? window.ncEn(b) : (b.textContent || '')).trim() === 'Snap'; })[0];
      if (snap) host = snap.parentElement;
    }
    if (!host) return false;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'ncbeat-tl';
    b.title = pill.title || 'Find the beat and cut to it';
    b.appendChild(svgOf(pill, 'M3 12h3l2-7 3 14 3-10 2 3h5'));
    var s = document.createElement('span');
    s.textContent = phrase('ui_rail_beats', 'Beats');
    b.appendChild(s);
    b.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      var live = document.querySelector(BEAT_SEL);
      if (live) live.click();
    };
    host.appendChild(b);
    return true;
  }

  /* ---- the rail ---------------------------------------------------------- */
  function railItem(nav, cls, tool) {
    var pill = document.querySelector(tool.sel);
    if (!pill) return false;                   /* its file has not loaded yet */
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls + ' ncrail-i';
    b.setAttribute('data-ncrail', tool.sel);
    b.title = pill.title || tool.label;
    b.appendChild(svgOf(pill, tool.icon));
    var lbl = document.createElement('span');
    lbl.className = 'lbl';
    lbl.textContent = phrase(tool.key, tool.label);
    b.appendChild(lbl);
    b.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      var live = document.querySelector(tool.sel);
      if (live) live.click();
      mark();
    };
    nav.appendChild(b);
    return true;
  }

  var done = false;

  function build() {
    /* The cheap check first, and it is the one that runs on almost every
       frame once the editor has settled: one query, and out. */
    var nav = document.querySelector('#root nav');
    if (!nav) { done = false; return false; }
    if (done && nav.querySelector('.ncrail-i')) return true;

    css();
    var model = nav.querySelector('button:not(.ncrail-i)');
    var cls = model ? model.className.replace(/bg-brand-\S+|text-brand-\S+/g, '').trim()
                    : 'group relative flex h-12 w-12 flex-col items-center justify-center gap-0.5 rounded-xl transition-all';

    if (!nav.querySelector('.ncrail-sep')) {
      var sep = document.createElement('div');
      sep.className = 'ncrail-sep';
      nav.appendChild(sep);
    }

    /* EACH TOOL ON ITS OWN. The five pills are made by five files on five
       timers; assuming that one existing means all exist is what left Looks
       and the FX library floating last time. */
    var placed = 0, want = TOOLS.length;
    for (var i = 0; i < TOOLS.length; i++) {
      var t = TOOLS[i];
      if (nav.querySelector('[data-ncrail="' + t.sel + '"]')) { placed++; continue; }
      if (railItem(nav, cls, t)) placed++;
    }

    var fxOk = bindTransitions(nav);
    var beatOk = placeBeats();
    hideAdders();
    hidePills();

    /* Only call it finished when every piece is actually in place, so a file
       that loads late still gets picked up. */
    done = (placed === want) && fxOk && beatOk;
    window.NC_RAIL.placed = placed;
    window.NC_RAIL.done = done;
    return done;
  }

  function mark() {
    setTimeout(function () {
      var open = {
        '.nclk-btn':  !!document.querySelector('.nclk'),
        '.nccap-btn': !!document.querySelector('.nccap'),
        '.ncrf-btn':  !!document.querySelector('.ncrf')
      };
      var items = document.querySelectorAll('.ncrail-i');
      for (var i = 0; i < items.length; i++) {
        var s = items[i].getAttribute('data-ncrail');
        if (open[s]) items[i].classList.add('on'); else items[i].classList.remove('on');
      }
    }, 80);
  }

  window.NC_RAIL = { build: build, mark: mark, placed: 0, done: false };

  /* One run per frame at most, and a run is nearly free once `done`. */
  var queued = 0;
  function schedule() {
    if (queued) return;
    queued = requestAnimationFrame(function () { queued = 0; build(); });
  }

  try {
    var mo = new MutationObserver(schedule);
    var start = function () {
      mo.observe(document.body, { childList: true, subtree: true });
      schedule();
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
  } catch (e) {}

  /* A floor, for the pills that appear after the last mutation. Stops as soon
     as everything is placed rather than running for a fixed count. */
  var tries = 0;
  var t = setInterval(function () {
    if (build() || ++tries > 120) clearInterval(t);
  }, 250);

  window.addEventListener('nc-lang', function () {
    var old = document.querySelectorAll('.ncrail-i,.ncrail-sep,.ncbeat-tl');
    for (var i = 0; i < old.length; i++) old[i].remove();
    done = false;
    schedule();
  });
})();
