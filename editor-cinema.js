/* NOVACLIP — CINEMA: SHADOW, GLOW, OUTLINE, AND THE FINISHING A FILM GETS
 * ===========================================================================
 * Asked for: "add cinematic effects like shadows like a pro editor", and
 * then: "but not just shadows everythig".
 *
 * TWO THINGS WERE TRUE AT ONCE. The editor had a thousand effects and not one
 * shadow — nothing could be made to stand off the picture behind it, which is
 * the first thing a title, a sticker or a picture-in-picture needs. And the
 * things that make footage look like a film WERE there — scope bars,
 * halation, bloom, light leaks, god rays, an anamorphic flare, tilt-shift,
 * grain — spread through a library of a thousand tiles under names nobody
 * would search for.
 *
 * So this panel is both halves:
 *
 *   STAND IT OFF THE BACKGROUND — shadow, long shadow, glow and outline for
 *   the selected clip. These are new, and are drawn by editor-plane.js at the
 *   moment the clip goes into the frame, so they follow its real outline (the
 *   letters, the model's silhouette), reach past its edges, and tilt with it
 *   in 3D. Presets for the looks people actually want, sliders underneath.
 *
 *   FINISH IT LIKE A FILM — the cinematic effects that were already in the
 *   library, found by name and put one press away. Press again to take one
 *   off. Nothing here is a second copy of an effect: it switches on the real
 *   one, so its strength and its Reverse switch are where they always were.
 *
 * Every change is one Undo step. Nothing here draws anything: the styles are
 * numbers on the clip (clip.ncStyle) and the finishing is clip.effects.
 *
 * GOES WITH editor-plane.js (which draws the styles), editor-rail.js and
 * editor-tools.js (which give .nccn-btn its place), editor.html (the script
 * tag). New file: it is in sw.js SHELL.
 * ======================================================================== */
(function () {
  'use strict';
  if (window.NC_CINEMA) return;

  var panel = null, pill = null, lastPush = 0, fills = [];
  function store() { return window.__ncStore || null; }
  function state() { var s = store(); return s ? s.getState() : null; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function selected() {
    var st = state(); if (!st) return null;
    return (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0] || null;
  }
  function history() {
    var now = Date.now();
    if (now - lastPush > 900) { try { state().pushHistory(); } catch (e) {} }
    lastPush = now;
  }
  function say(text, bad) { var m = panel && panel.querySelector('.msg'); if (m) { m.textContent = text || ''; m.classList.toggle('bad', !!bad); } }
  function need() {
    var c = selected();
    if (!c) { say('Select a clip on the timeline first.', true); return null; }
    if (c.kind === 'audio') { say('That is a sound. Select something you can see.', true); return null; }
    return c;
  }
  function setStyle(next) {
    var c = need(); if (!c) return false;
    history();
    store().setState({ clips: state().clips.map(function (x) {
      if (x.id !== c.id) return x;
      var n = Object.assign({}, x);
      if (next && (next.shadow || next.long || next.glow || next.outline)) n.ncStyle = next; else delete n.ncStyle;
      return n;
    }) });
    fill();
    return true;
  }
  /* What each box starts with. A slider moved before its box is ticked starts
     from this too, so what is drawn is what the sliders show. */
  var START = {
    shadow: { c: '#000000', a: .5, blur: 28, x: 0, y: 14 }, long: { c: '#000000', a: .38, len: 90, deg: 45 },
    glow: { c: '#ffffff', a: .9, size: 30 }, outline: { c: '#ffffff', w: 6 }
  };
  function patch(key, values) {
    var c = selected(); if (!c) return;
    var s = Object.assign({}, c.ncStyle);
    if (values === null) delete s[key]; else s[key] = Object.assign({}, s[key] || START[key], values);
    setStyle(s);
  }

  /* ---- the looks people ask for, by name --------------------------------- */
  var PRESETS = [
    ['Soft shadow', 'Lifts it gently off whatever is behind.', { shadow: { c: '#000000', a: .5, blur: 28, x: 0, y: 14 } }],
    ['Hard shadow', 'A crisp offset copy, like a poster.', { shadow: { c: '#000000', a: .85, blur: 0, x: 12, y: 12 } }],
    ['Floating', 'A wide, faint shadow far below: it hovers.', { shadow: { c: '#000000', a: .45, blur: 60, x: 0, y: 46 } }],
    ['Long shadow', 'The shape dragged out at an angle.', { long: { c: '#000000', a: .38, len: 90, deg: 45 } }],
    ['White glow', 'Light spilling from the edges.', { glow: { c: '#ffffff', a: .9, size: 30 } }],
    ['Neon', 'A coloured glow with a thin bright line.', { glow: { c: '#00E5FF', a: 1, size: 34 }, outline: { c: '#E8FDFF', w: 2 } }],
    ['Backlight', 'A warm halo, as if lit from behind.', { glow: { c: '#FFB45C', a: .85, size: 70 } }],
    ['Sticker', 'A white edge and a shadow, cut out and stuck on.', { outline: { c: '#ffffff', w: 8 }, shadow: { c: '#000000', a: .5, blur: 14, x: 0, y: 8 } }],
    ['Black outline', 'A dark line round the shape. Makes words readable on anything.', { outline: { c: '#000000', w: 6 } }],
    ['Comic', 'A black line and a hard shadow.', { outline: { c: '#000000', w: 5 }, shadow: { c: '#000000', a: 1, blur: 0, x: 10, y: 10 } }],
    ['Depth', 'A soft shadow and the faintest glow: the pro default.', { shadow: { c: '#000000', a: .5, blur: 36, x: 0, y: 18 }, glow: { c: '#ffffff', a: .18, size: 18 } }],
    ['Spotlit', 'A strong shadow thrown down and to the right.', { shadow: { c: '#000000', a: .7, blur: 22, x: 26, y: 30 } }]
  ];

  /* ---- the finishing that was already in the library --------------------- */
  var FINISH = [
    ['Scope bars', /^2\.39:1 scope bars · black$/i, 'The wide black bars of a cinema film.', 1],
    ['Film grain', /^(film grain|grain)$/i, 'The texture of film stock.', .5, 'filmGrain'],
    ['Vignette', /^vignette$/i, 'Darker corners: the eye goes to the middle.', .6, 'vignette'],
    ['Halation', /^halation$/i, 'Bright things bleed red, as they do on film.', .7],
    ['Bloom', /^bloom$/i, 'Highlights glow.', .5, 'bloom'],
    ['Anamorphic flare', /^anamorphic flare$/i, 'The long blue streak of a cinema lens.', .7],
    ['God rays', /^god rays$/i, 'Shafts of light.', .7],
    ['Light leak', /^light leak$/i, 'Warm light creeping in at the edge.', .7],
    ['Soft focus', /^soft focus$/i, 'A gentle diffusion over everything.', .6],
    ['Tilt-shift', /^tilt-shift$/i, 'Sharp in a band, blurred above and below.', .7],
    ['Mist', /^mist$/i, 'A low haze.', .6],
    ['Dust', /^white dust · sparse$/i, 'Dust drifting in the light.', .7]
  ];
  var finishIds = null;
  function findFinish() {
    if (finishIds) return finishIds;
    var E = (window.NC_TRANS_UI && window.NC_TRANS_UI.effects) || {}, keys = Object.keys(E), out = {};
    FINISH.forEach(function (F) {
      var id = '';
      for (var i = 0; i < keys.length; i++) { if (F[1].test(String((E[keys[i]] || [])[0] || ''))) { id = keys[i]; break; } }
      if (!id && F[4]) id = F[4];                       /* one of the editor's own built-in effects */
      if (id) out[F[0]] = id;
    });
    if (keys.length > 100) finishIds = out;             /* the big library is in: stop looking */
    return out;
  }
  function toggleFinish(F) {
    var c = need(); if (!c) return;
    var id = findFinish()[F[0]];
    if (!id) { say(F[0] + ' is not available in this browser.', true); return; }
    var on = !((c.effects || {})[id] > 0), one = {};
    one[id] = on ? F[3] : 0;
    history();
    state().updateClipEffects(c.id, one);
    say(on ? F[0] + ' is on this clip. Press it again to take it off.' : F[0] + ' taken off.');
    fill();
  }

  var CSS = [
    '.nccn-btn{position:fixed;left:-9999px;top:-9999px}',
    '.nccn{position:fixed;left:84px;top:112px;width:330px;max-height:calc(100vh - 140px);overflow:auto;z-index:10000;',
      'background:rgba(17,19,30,.96);color:#E6E9F2;border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 18px 50px rgba(0,0,0,.45);padding:14px;font:500 13px/1.4 Inter,system-ui,sans-serif}',
    '.nccn h4{margin:0 0 2px;font:800 15px/1.2 Inter,system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center}',
    '.nccn h4 button{all:unset;cursor:pointer;width:26px;height:26px;border-radius:8px;text-align:center;font-size:16px;color:inherit}',
    '.nccn h4 button:hover{background:rgba(255,255,255,.1)}',
    '.nccn p{margin:0 0 10px;color:#A8B0C6;font-size:12px}',
    '.nccn .who{margin:0 0 8px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.06);font-size:12px;color:#C9D0E2}',
    '.nccn .grp{margin:12px 2px 6px;font:800 10px/1 system-ui;letter-spacing:.09em;text-transform:uppercase;color:#A8B0C6}',
    '.nccn .list{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.nccn .list button{all:unset;cursor:pointer;box-sizing:border-box;border-radius:10px;border:1px solid rgba(255,255,255,.12);padding:7px 8px;background:rgba(255,255,255,.04);min-height:54px;display:block}',
    '.nccn .list button b{display:block;font:700 12px/1.2 system-ui;color:#fff;margin-bottom:2px}',
    '.nccn .list button span{display:block;font:500 10.5px/1.3 system-ui;color:#A8B0C6}',
    '.nccn .list button:hover,.nccn .list button:focus-visible{border-color:#00E5FF}',
    '.nccn .list button.on{border-color:#7C5CFF;background:rgba(124,92,255,.22)}',
    '.nccn details{margin:8px 0 0;border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:6px 9px}',
    '.nccn summary{cursor:pointer;font:700 12px/1.6 system-ui}',
    '.nccn .row{display:flex;align-items:center;gap:8px;margin:6px 0}',
    '.nccn .row>label{width:70px;flex:none;color:#C9D0E2;font-size:12px}',
    '.nccn .row input[type=range]{flex:1;min-width:0}',
    '.nccn .row output{width:34px;text-align:right;font:700 11px/1 system-ui}',
    '.nccn .row input[type=color]{width:40px;height:28px;padding:0;border:0;background:none;cursor:pointer}',
    '.nccn .sw{display:flex;align-items:center;gap:7px;cursor:pointer}',
    '.nccn .sw input{width:16px;height:16px;accent-color:#7C5CFF}',
    '.nccn .off{all:unset;cursor:pointer;display:block;box-sizing:border-box;width:100%;text-align:center;margin-top:10px;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,.2);font:700 12px/1 system-ui;color:#E6E9F2}',
    '.nccn .off:hover{border-color:#FF8A8A;color:#fff}',
    '.nccn .msg{min-height:16px;margin-top:8px;font-size:12px;color:#7DE3F4}',
    '.nccn .msg.bad{color:#FFB4A8}',
    'html[data-theme="light"] .nccn{background:rgba(255,255,255,.98);color:#1B2233;border-color:rgba(15,23,42,.16)}',
    'html[data-theme="light"] .nccn p,html[data-theme="light"] .nccn .grp{color:#4A556B}',
    'html[data-theme="light"] .nccn .who{background:rgba(15,23,42,.06);color:#2B3447}',
    'html[data-theme="light"] .nccn .list button{border-color:rgba(15,23,42,.18);background:rgba(15,23,42,.03)}',
    'html[data-theme="light"] .nccn .list button b{color:#1B2233}',
    'html[data-theme="light"] .nccn .list button span{color:#4A556B}',
    'html[data-theme="light"] .nccn .list button.on{border-color:#5B3FD6;background:rgba(91,63,214,.14)}',
    'html[data-theme="light"] .nccn details{border-color:rgba(15,23,42,.18)}',
    'html[data-theme="light"] .nccn .row>label{color:#2B3447}',
    'html[data-theme="light"] .nccn .off{color:#1B2233;border-color:rgba(15,23,42,.3)}',
    'html[data-theme="light"] .nccn .msg{color:#0B7285}',
    'html[data-theme="light"] .nccn .msg.bad{color:#B42318}',
    '@media (max-width:640px){.nccn{left:8px;right:8px;width:auto;top:auto;bottom:8px;max-height:62vh}}'
  ].join('');
  function css() { if (!document.getElementById('nccncss')) { var s = el('style'); s.id = 'nccncss'; s.textContent = CSS; document.head.appendChild(s); } }

  function slider(box, label, key, field, min, max, step, dflt) {
    var r = el('div', 'row'); r.appendChild(el('label', '', label));
    var i = el('input'), o = el('output'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.setAttribute('aria-label', label);
    i.oninput = function () { var v = {}; v[field] = +i.value; patch(key, v); o.textContent = step < 1 ? (+i.value).toFixed(2) : i.value; };
    r.appendChild(i); r.appendChild(o); box.appendChild(r);
    fills.push(function (c) { if (document.activeElement === i) return; var s = (c && c.ncStyle && c.ncStyle[key]) || {}; var v = s[field] == null ? dflt : s[field]; i.value = v; o.textContent = step < 1 ? (+v).toFixed(2) : Math.round(v); });
  }
  function colour(box, label, key, dflt) {
    var r = el('div', 'row'); r.appendChild(el('label', '', label));
    var i = el('input'); i.type = 'color'; i.setAttribute('aria-label', label);
    i.oninput = function () { patch(key, { c: i.value }); };
    r.appendChild(i); box.appendChild(r);
    fills.push(function (c) { if (document.activeElement === i) return; var s = (c && c.ncStyle && c.ncStyle[key]) || {}; i.value = /^#[0-9a-f]{6}$/i.test(s.c || '') ? s.c : dflt; });
  }
  function section(title, key, defaults, build) {
    var d = el('details'), sum = el('summary'), l = el('label', 'sw'), cb = el('input'); cb.type = 'checkbox';
    l.appendChild(cb); l.appendChild(document.createTextNode(title)); sum.appendChild(l); d.appendChild(sum);
    cb.onchange = function () { patch(key, cb.checked ? defaults : null); if (cb.checked) d.open = true; };
    build(d);
    panel.appendChild(d);
    fills.push(function (c) { cb.checked = !!(c && c.ncStyle && c.ncStyle[key]); });
  }

  function fill() {
    if (!panel) return;
    var c = selected(), who = panel.querySelector('.who');
    who.textContent = c ? 'Selected: ' + (c.name || 'a clip') + '. Everything here goes on this clip.' : 'Nothing is selected. Click a clip on the timeline first.';
    for (var i = 0; i < fills.length; i++) { try { fills[i](c); } catch (e) {} }
    var ids = findFinish(), fx = (c && c.effects) || {};
    Array.prototype.forEach.call(panel.querySelectorAll('button[data-finish]'), function (b) { var id = ids[b.getAttribute('data-finish')]; b.classList.toggle('on', !!(id && fx[id] > 0)); });
    var cur = JSON.stringify((c && c.ncStyle) || null);
    Array.prototype.forEach.call(panel.querySelectorAll('button[data-preset]'), function (b) { b.classList.toggle('on', cur === JSON.stringify(PRESETS[+b.getAttribute('data-preset')][2])); });
  }

  function open() {
    if (panel) { close(); return; }
    css();
    panel = el('div', 'nccn'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Cinema');
    fills = [];
    var h = el('h4', '', 'Cinema'); var x = el('button', '', '×'); x.type = 'button'; x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.onclick = close; h.appendChild(x);
    panel.appendChild(h);
    panel.appendChild(el('p', '', 'Shadow, glow and outline for anything on the video, and the finishing touches a film gets. One press each; Undo takes it off.'));
    panel.appendChild(el('div', 'who'));

    panel.appendChild(el('div', 'grp', 'Stand it off the background'));
    var list = el('div', 'list');
    PRESETS.forEach(function (P, i) {
      var b = el('button'); b.type = 'button'; b.setAttribute('data-preset', i);
      b.appendChild(el('b', '', P[0])); b.appendChild(el('span', '', P[1]));
      b.onclick = function () { if (setStyle(JSON.parse(JSON.stringify(P[2])))) say(P[0] + ' is on the clip. The sliders below change it.'); };
      list.appendChild(b);
    });
    panel.appendChild(list);

    section('Shadow', 'shadow', START.shadow, function (d) {
      colour(d, 'Colour', 'shadow', '#000000'); slider(d, 'Strength', 'shadow', 'a', 0, 1, .05, .5); slider(d, 'Softness', 'shadow', 'blur', 0, 120, 1, 28);
      slider(d, 'Across', 'shadow', 'x', -120, 120, 1, 0); slider(d, 'Down', 'shadow', 'y', -120, 120, 1, 14);
    });
    section('Long shadow', 'long', START.long, function (d) {
      colour(d, 'Colour', 'long', '#000000'); slider(d, 'Strength', 'long', 'a', 0, 1, .05, .38); slider(d, 'Length', 'long', 'len', 0, 300, 1, 90); slider(d, 'Angle', 'long', 'deg', 0, 360, 5, 45);
    });
    section('Glow', 'glow', START.glow, function (d) {
      colour(d, 'Colour', 'glow', '#ffffff'); slider(d, 'Strength', 'glow', 'a', 0, 1, .05, .9); slider(d, 'Size', 'glow', 'size', 2, 160, 1, 30);
    });
    section('Outline', 'outline', START.outline, function (d) {
      colour(d, 'Colour', 'outline', '#ffffff'); slider(d, 'Width', 'outline', 'w', 1, 30, 1, 6);
    });
    var off = el('button', 'off', 'Take shadow, glow and outline off'); off.type = 'button';
    off.onclick = function () { if (setStyle(null)) say('Taken off this clip.'); };
    panel.appendChild(off);

    panel.appendChild(el('div', 'grp', 'Finish it like a film'));
    var fin = el('div', 'list');
    FINISH.forEach(function (F) {
      var b = el('button'); b.type = 'button'; b.setAttribute('data-finish', F[0]);
      b.appendChild(el('b', '', F[0])); b.appendChild(el('span', '', F[2]));
      b.onclick = function () { toggleFinish(F); };
      fin.appendChild(b);
    });
    panel.appendChild(fin);
    panel.appendChild(el('div', 'msg'));
    document.body.appendChild(panel);
    fill();
    document.addEventListener('keydown', onKey);
  }
  function close() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; fills = [];
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  (function boot() {
    if (!document.body) return setTimeout(boot, 50);
    css();
    pill = el('button', 'nccn-btn', 'Cinema'); pill.type = 'button'; pill.title = 'Shadow, glow, outline and cinematic finishing';
    pill.onclick = open;
    document.body.appendChild(pill);
    var tries = 0, iv = setInterval(function () {
      var s = store();
      if (s && s.subscribe) {
        clearInterval(iv);
        var lastSel = null, lastClips = null;
        s.subscribe(function (st) { if (panel && (st.selectedClipId !== lastSel || st.clips !== lastClips)) { lastSel = st.selectedClipId; lastClips = st.clips; fill(); } });
      } else if (++tries > 200) clearInterval(iv);
    }, 100);
  })();

  window.NC_CINEMA = {
    open: open, close: close,
    presets: PRESETS.map(function (p) { return p[0]; }),
    preset: function (name) { for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i][0] === name) return setStyle(JSON.parse(JSON.stringify(PRESETS[i][2]))); return false; },
    clear: function () { return setStyle(null); },
    finish: function () { return findFinish(); }
  };
})();
