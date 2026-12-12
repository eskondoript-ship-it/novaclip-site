/* NOVACLIP — CLICK IT ON THE TIMELINE, EDIT IT ON THE RIGHT
 * ===========================================================================
 * Asked for: "make the 3d models come in the timeline and from there we can
 * edit them on the right panel like the effects and transitions and make
 * same for text too".
 *
 * A 3D model and a piece of text were already clips on the timeline. What
 * they did not have was anywhere to be EDITED from there: a model's colour
 * and spin lived in the 3D panel on the left, which had to be opened first;
 * text had a box to type in and a font, in the Text panel, and its outline,
 * shadow, glow, two-colour fill and background — all of which the editor can
 * draw — had no control anywhere.
 *
 * So: select a 3D model or a text clip and the right-hand column shows what
 * that clip is made of, the way it shows an effect's settings when an effect
 * is picked. Everything in it changes the clip that is selected, at once.
 *
 * WHERE IT SITS, AND HOW IT GETS OUT OF THE WAY
 * The panel is laid over the right column by measurement, the way
 * editor-dock.js places the effect editor — it is a child of <body> and
 * nothing is put into the bundle's own tree. The column underneath still
 * holds Position, Scale, Rotation and Opacity, which a model and a title
 * need as much as a video does. "Position and size" at the top of the panel
 * folds it away to show them, and a tab brings it back. It also steps aside
 * whenever the effect editor is open in that column.
 *
 * ONLY CONTROLS THAT DO SOMETHING. The text clip has a letterSpacing field
 * that the draw code never reads; it is not offered here.
 *
 * GOES WITH editor-3d.js (which must export current/change), editor.html
 * (the script tag). New file: it is in sw.js SHELL.
 * ======================================================================== */
(function () {
  'use strict';
  if (window.NC_INSPECT) return;

  var MIN_VIEWPORT = 900, MIN_COLUMN = 240;
  var panel = null, tab = null, shownFor = '', folded = {}, lastPush = 0;

  function store() { return window.__ncStore || null; }
  function state() { var s = store(); return s ? s.getState() : null; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function selected() {
    var st = state(); if (!st) return null;
    return (st.clips || []).filter(function (c) { return c.id === st.selectedClipId; })[0] || null;
  }
  function kindOf(c) {
    if (!c) return '';
    if (c.kind === 'text') return 'text';
    if (c.assetId && window.NC_3D && window.NC_3D._model && window.NC_3D._model(c.assetId)) return '3d';
    return '';
  }
  /* One Undo step for a burst of changes — a slider being dragged is one. */
  function history() {
    var now = Date.now();
    if (now - lastPush > 900) { try { state().pushHistory(); } catch (e) {} }
    lastPush = now;
  }

  function rightColumn() {
    var all = document.querySelectorAll('.glass'), best = null, bx = -1;
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      if (r.width < MIN_COLUMN || r.height < 200) continue;
      if (r.left > bx) { bx = r.left; best = r; }
    }
    return best && best.left > window.innerWidth * .5 ? best : null;
  }

  var CSS = [
    '.ncin{position:fixed;z-index:60;box-sizing:border-box;overflow:auto;padding:12px 14px 16px;',
      'background:#11131E;color:#E6E9F2;border-left:1px solid rgba(255,255,255,.1);font:500 12.5px/1.4 Inter,system-ui,sans-serif}',
    '.ncin h4{margin:0 0 2px;font:800 15px/1.2 Inter,system-ui,sans-serif}',
    '.ncin .sub{margin:0 0 8px;color:#A8B0C6;font-size:11.5px}',
    '.ncin .fold{all:unset;cursor:pointer;display:block;box-sizing:border-box;width:100%;text-align:center;padding:7px;margin:0 0 10px;border-radius:9px;',
      'border:1px solid rgba(255,255,255,.18);font:700 11.5px/1 system-ui;color:#E6E9F2}',
    '.ncin .fold:hover,.ncin .fold:focus-visible{border-color:#00E5FF}',
    '.ncin h5{margin:13px 0 6px;font:800 10px/1 system-ui;letter-spacing:.09em;text-transform:uppercase;color:#A8B0C6}',
    '.ncin .row{display:flex;align-items:center;gap:8px;margin:6px 0}',
    '.ncin .row>label{width:76px;flex:none;color:#C9D0E2;font-size:12px}',
    '.ncin .row input[type=range]{flex:1;min-width:0}',
    '.ncin .row output{width:42px;text-align:right;font:700 11px/1 system-ui}',
    '.ncin .row input[type=color]{width:40px;height:28px;padding:0;border:0;background:none;cursor:pointer}',
    '.ncin textarea,.ncin select{width:100%;box-sizing:border-box;border-radius:9px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);',
      'color:inherit;font:600 13px/1.35 system-ui;padding:8px}',
    '.ncin select{padding:7px 8px}',
    '.ncin select option{color:#111}',
    '.ncin textarea{min-height:64px;resize:vertical}',
    '.ncin .seg{display:flex;gap:4px;flex:1;min-width:0}',
    '.ncin .seg button,.ncin .acts button{all:unset;cursor:pointer;flex:1;text-align:center;padding:6px 2px;border-radius:8px;font:700 11px/1.1 system-ui;',
      'border:1px solid rgba(255,255,255,.16);color:#C9D0E2}',
    '.ncin .seg button.on{background:#5B3FD6;border-color:#7C5CFF;color:#fff}',
    '.ncin .acts{display:grid;grid-template-columns:1fr 1fr;gap:5px}',
    '.ncin .acts button:hover,.ncin .acts button:focus-visible{border-color:#00E5FF;color:#fff}',
    '.ncin .sw{display:flex;align-items:center;gap:7px;cursor:pointer;flex:1}',
    '.ncin .sw input{width:16px;height:16px;accent-color:#7C5CFF}',
    '.ncin .msg{min-height:15px;margin-top:8px;font-size:11.5px;color:#7DE3F4}',
    '.ncin-tab{position:fixed;z-index:61;cursor:pointer;padding:8px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.25);box-shadow:0 6px 18px rgba(0,0,0,.4);',
      'background:#5B3FD6;color:#fff;font:700 11.5px/1 system-ui}',
    'html[data-theme="light"] .ncin{background:#fff;color:#1B2233;border-left-color:rgba(15,23,42,.14)}',
    'html[data-theme="light"] .ncin .sub,html[data-theme="light"] .ncin h5{color:#4A556B}',
    'html[data-theme="light"] .ncin .row>label{color:#2B3447}',
    'html[data-theme="light"] .ncin .fold{color:#1B2233;border-color:rgba(15,23,42,.3)}',
    'html[data-theme="light"] .ncin textarea,html[data-theme="light"] .ncin select{border-color:rgba(15,23,42,.25);background:#fff}',
    'html[data-theme="light"] .ncin .seg button,html[data-theme="light"] .ncin .acts button{color:#2B3447;border-color:rgba(15,23,42,.22)}',
    'html[data-theme="light"] .ncin .seg button.on{color:#fff}',
    'html[data-theme="light"] .ncin .msg{color:#0B7285}'
  ].join('');
  function css() { if (!document.getElementById('ncincss')) { var s = el('style'); s.id = 'ncincss'; s.textContent = CSS; document.head.appendChild(s); } }

  /* ---- the controls, declared ----------------------------------------------
     read(clip) -> value, write(value) changes the selected clip. */
  var fills = [];           /* functions that put the clip's current values back into the controls */
  function head(text) { panel.appendChild(el('h5', '', text)); }
  function row(label) { var r = el('div', 'row'); if (label) r.appendChild(el('label', '', label)); panel.appendChild(r); return r; }
  function range(label, min, max, step, read, write, unit) {
    var r = row(label), i = el('input'), o = el('output');
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.setAttribute('aria-label', label);
    function show(v) { o.textContent = (step < 1 ? (+v).toFixed(2) : Math.round(v)) + (unit || ''); }
    i.oninput = function () { history(); write(+i.value); show(i.value); };
    r.appendChild(i); r.appendChild(o);
    fills.push(function (c) { if (document.activeElement !== i) { var v = read(c); i.value = v; show(v); } });
  }
  function colour(label, read, write) {
    var r = row(label), i = el('input'); i.type = 'color'; i.setAttribute('aria-label', label);
    i.oninput = function () { history(); write(i.value); };
    r.appendChild(i);
    fills.push(function (c) { var v = String(read(c) || '#ffffff'); if (/^#[0-9a-f]{6}$/i.test(v) && document.activeElement !== i) i.value = v; });
    return r;
  }
  function seg(label, options, read, write) {
    var r = row(label), box = el('div', 'seg');
    options.forEach(function (o) {
      var b = el('button', '', o[0]); b.type = 'button'; b.__v = o[1];
      b.onclick = function () { history(); write(o[1]); fill(); };
      box.appendChild(b);
    });
    r.appendChild(box);
    fills.push(function (c) { var v = read(c); Array.prototype.forEach.call(box.children, function (b) { b.classList.toggle('on', b.__v === v); }); });
  }
  function toggle(label, read, write, into) {
    var r = into || row(''), l = el('label', 'sw'), i = el('input'); i.type = 'checkbox';
    l.appendChild(i); l.appendChild(document.createTextNode(label));
    i.onchange = function () { history(); write(i.checked); };
    r.appendChild(l);
    fills.push(function (c) { i.checked = !!read(c); });
    return r;
  }
  function select(label, options, read, write) {
    var r = row(label), s = el('select'); s.setAttribute('aria-label', label);
    options.forEach(function (o) { var op = el('option', '', o[0]); op.value = o[1]; s.appendChild(op); });
    s.onchange = function () { history(); write(s.value); };
    r.appendChild(s);
    fills.push(function (c) {
      var v = String(read(c));
      if (!Array.prototype.some.call(s.options, function (o) { return o.value === v; })) { var op = el('option', '', v.split(',')[0].replace(/"/g, '')); op.value = v; s.appendChild(op); }
      s.value = v;
    });
  }
  function actions(list) {
    var box = el('div', 'acts');
    list.forEach(function (a) {
      var b = el('button', '', a[0]); b.type = 'button';
      b.onclick = function () { var r = a[1](); say(typeof r === 'string' ? r : ''); };
      box.appendChild(b);
    });
    panel.appendChild(box);
  }
  function say(text) { var m = panel && panel.querySelector('.msg'); if (m) m.textContent = text || ''; }
  function move(id) {
    return function () {
      if (!window.NC_MOVES) return 'Moves are still loading.';
      window.NC_MOVES.run(id);
      var l = window.NC_MOVES.last(); return l ? l.text : '';
    };
  }

  function cinema(name) { return function () { if (!window.NC_CINEMA) return 'Still loading.'; return window.NC_CINEMA.preset(name) ? name + ' is on. The Cinema tool has the sliders.' : ''; }; }

  /* ---- text ---------------------------------------------------------------- */
  function T(c) { return (c && c.text) || {}; }
  function setText(patch) { var c = selected(); if (c && c.kind === 'text') state().updateClipText(c.id, patch); }
  function buildText() {
    panel.appendChild(el('h4', '', 'Text'));
    panel.appendChild(el('p', 'sub', 'This changes the text clip you have selected.'));
    foldButton();
    var ta = el('textarea'); ta.setAttribute('aria-label', 'The words'); ta.placeholder = 'Type the words';
    ta.oninput = function () { history(); setText({ content: ta.value }); };
    panel.appendChild(ta);
    fills.push(function (c) { if (document.activeElement !== ta) ta.value = T(c).content || ''; });

    var fonts = (window.NC_TEXT_STYLE && window.NC_TEXT_STYLE.FONTS) || [['Sans', 'Inter'], ['Impact', 'Impact'], ['Georgia', 'Georgia'], ['Courier', '"Courier New"']];
    head('Letters');
    select('Font', fonts, function (c) { return T(c).fontFamily || 'Inter'; }, function (v) { setText({ fontFamily: v }); });
    range('Size', 8, 400, 1, function (c) { return T(c).fontSize || 96; }, function (v) { setText({ fontSize: v }); });
    seg('Weight', [['Light', 300], ['Regular', 400], ['Bold', 700], ['Black', 900]], function (c) { return +T(c).fontWeight || 700; }, function (v) { setText({ fontWeight: v }); });
    colour('Colour', function (c) { return T(c).color; }, function (v) { setText({ color: v, gradient: false }); });
    seg('Line up', [['Left', 'left'], ['Centre', 'center'], ['Right', 'right']], function (c) { return T(c).align || 'center'; }, function (v) { setText({ align: v }); });
    range('Line gap', .8, 2.5, .05, function (c) { return T(c).lineHeight || 1.2; }, function (v) { setText({ lineHeight: v }); });
    toggle('ALL CAPS', function (c) { return T(c).uppercase; }, function (v) { setText({ uppercase: v }); });

    head('Outline');
    range('Thickness', 0, 24, 1, function (c) { return T(c).stroke || 0; }, function (v) { setText({ stroke: v }); });
    colour('Colour', function (c) { return T(c).strokeColor; }, function (v) { setText({ strokeColor: v }); });

    head('Glow and shadow');
    toggle('On', function (c) { return T(c).glow; }, function (v) { setText({ glow: v }); }, colour('Glow', function (c) { return T(c).glowColor; }, function (v) { setText({ glowColor: v, glow: true }); }));
    toggle('On', function (c) { return T(c).shadow; }, function (v) { setText({ shadow: v }); }, colour('Shadow', function (c) { return T(c).shadowColor; }, function (v) { setText({ shadowColor: v, shadow: true }); }));
    range('Softness', 0, 60, 1, function (c) { return T(c).shadowBlur == null ? 8 : T(c).shadowBlur; }, function (v) { setText({ shadowBlur: v }); });

    head('Two-colour fill');
    toggle('Blend from one colour to another', function (c) { return T(c).gradient; }, function (v) { setText({ gradient: v }); });
    colour('From', function (c) { return T(c).gradientFrom; }, function (v) { setText({ gradientFrom: v, gradient: true }); });
    colour('To', function (c) { return T(c).gradientTo; }, function (v) { setText({ gradientTo: v, gradient: true }); });

    head('Box behind the words');
    toggle('On', function (c) { return T(c).background; }, function (v) { setText({ background: v }); }, colour('Box', function (c) { return T(c).backgroundColor; }, function (v) { setText({ backgroundColor: v, background: true }); }));
    range('See-through', 0, 1, .05, function (c) { return T(c).backgroundOpacity == null ? .5 : T(c).backgroundOpacity; }, function (v) { setText({ backgroundOpacity: v }); });

    head('How it arrives');
    select('Built in', [['Nothing', 'none'], ['Fade', 'fade'], ['Typing', 'typing'], ['Bounce', 'bounce'], ['Zoom', 'zoom'], ['Turn', 'rotate3d']],
           function (c) { return T(c).animation || 'none'; }, function (v) { setText({ animation: v }); });
    actions([['One word at a time', move('words_one')], ['Words build up', move('words_build')], ['Typewriter', move('typewriter')],
             ['Pop in', move('pop')], ['3D flip in', move('flip_in')], ['3D swing', move('swing3')]]);
    head('Shadow, glow and outline');
    actions([['Soft shadow', cinema('Soft shadow')], ['Sticker', cinema('Sticker')], ['Neon', cinema('Neon')], ['More…', function () { if (window.NC_CINEMA) { window.NC_CINEMA.close(); window.NC_CINEMA.open(); } }]]);
    panel.appendChild(el('div', 'msg'));
  }

  /* ---- 3D model ------------------------------------------------------------ */
  function spec() { var cur = window.NC_3D && window.NC_3D.current && window.NC_3D.current(); return cur ? cur.M.spec : {}; }
  function set3(patch) { if (window.NC_3D && window.NC_3D.change) window.NC_3D.change(patch); }
  function build3d() {
    panel.appendChild(el('h4', '', '3D model'));
    panel.appendChild(el('p', 'sub', 'This changes the 3D model you have selected.'));
    foldButton();
    head('Look');
    colour('Colour', function () { return spec().color; }, function (v) { set3({ color: v, own: false }); });
    seg('Surface', [['Solid', 'solid'], ['Wire', 'wire']], function () { return spec().style || 'solid'; }, function (v) { set3({ style: v }); });
    seg('Colours', [['Its own', true], ['One colour', false]], function () { return !!spec().own; }, function (v) { set3({ own: v }); });
    /* Texture: a picture on the surface — the file's own, a pattern, or one
       of yours. editor-3d.js decides what this model can have; asking for
       something it has not got is answered there, in words. */
    select('Texture', [['None', 'none'], ['From the file', 'file'], ['Checks', 'checks'], ['Stripes', 'stripes'], ['Dots', 'dots'], ['Bricks', 'bricks'],
                       ['Wood', 'wood'], ['Marble', 'marble'], ['Camo', 'camo'], ['Rainbow', 'rainbow'], ['My picture…', 'pic']],
           function () { return spec().tex || 'none'; }, function (v) { set3({ tex: v }); });
    seg('Wrap', [['Around', 'around'], ['Front', 'front'], ['Sides', 'box'], ['Its own', 'own']],
        function () { return (window.NC_3D && window.NC_3D.wrap) ? window.NC_3D.wrap() : (spec().wrap || 'around'); },
        function (v) { set3({ wrap: v }); });
    seg('Repeat', [['1×', 1], ['2×', 2], ['4×', 4]], function () { return spec().tile > 1 ? spec().tile : 1; }, function (v) { set3({ tile: v }); });
    range('Size', 30, 130, 1, function () { return Math.round((spec().zoom || 1) * 100); }, function (v) { set3({ zoom: v / 100 }); }, '%');

    head('Turning');
    seg('Spin', [['Off', 0], ['Slow', 40], ['Fast', 140], ['Back', -40]], function () { return spec().spin || 0; }, function (v) { set3({ spin: v }); });
    seg('Tumble', [['Off', 0], ['Slow', 50], ['Fast', 160]], function () { return spec().tumble || 0; }, function (v) { set3({ tumble: v }); });
    range('Facing', -180, 180, 1, function () { return spec().turn || 0; }, function (v) { set3({ turn: v }); }, '°');
    range('Tilt', -80, 80, 1, function () { return spec().tilt || 0; }, function (v) { set3({ tilt: v }); }, '°');

    head('Moves for it');
    actions([['Pop in', move('pop')], ['Drop in', move('drop')], ['Spin in', move('spin')], ['Float', move('float')],
             ['Orbit', move('orbit')], ['Shrink away', move('shrink')]]);
    head('Shadow and glow');
    actions([['Soft shadow', cinema('Soft shadow')], ['Floating', cinema('Floating')], ['White glow', cinema('White glow')], ['More…', function () { if (window.NC_CINEMA) { window.NC_CINEMA.close(); window.NC_CINEMA.open(); } }]]);
    head('More');
    actions([['Another model…', function () { if (window.NC_3D) { window.NC_3D.close(); window.NC_3D.open(); } }],
             ['All moves…', function () { if (window.NC_MOVES) { window.NC_MOVES.close(); window.NC_MOVES.open(); } }]]);
    panel.appendChild(el('div', 'msg'));
  }

  function foldButton() {
    var b = el('button', 'fold', 'Position and size ›'); b.type = 'button';
    b.title = 'Show Position, Scale, Rotation and Opacity for this clip';
    b.onclick = function () { folded[shownFor] = true; sync(); };
    panel.appendChild(b);
  }

  function fill() {
    var c = selected(); if (!c || !panel) return;
    for (var i = 0; i < fills.length; i++) { try { fills[i](c); } catch (e) {} }
  }
  function remove() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; fills = [];
  }
  function hideTab() { if (tab && tab.parentNode) tab.parentNode.removeChild(tab); tab = null; }

  function sync() {
    if (!document.body) return;
    var c = selected(), kind = kindOf(c), col = kind && window.innerWidth >= MIN_VIEWPORT ? rightColumn() : null;
    /* The effect editor owns that column while it is open. */
    var busy = !!document.querySelector('.ncfe.nc-docked-edit');
    var key = kind ? kind + ':' + c.id : '';
    if (!kind || !col || busy) { remove(); hideTab(); shownFor = key; return; }
    if (key !== shownFor) { remove(); hideTab(); shownFor = key; }
    css();
    if (folded[key]) {
      remove();
      if (!tab) {
        tab = el('button', 'ncin-tab', kind === 'text' ? '‹ Text settings' : '‹ 3D settings'); tab.type = 'button';
        tab.onclick = function () { delete folded[shownFor]; sync(); };
        document.body.appendChild(tab);
      }
      tab.style.bottom = Math.round(Math.max(0, window.innerHeight - col.bottom) + 14) + 'px';
      tab.style.right = Math.round(window.innerWidth - col.right + 12) + 'px';
      return;
    }
    hideTab();
    if (!panel) {
      panel = el('div', 'ncin'); panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', kind === 'text' ? 'Text settings' : '3D model settings');
      fills = [];
      if (kind === 'text') buildText(); else build3d();
      document.body.appendChild(panel);
    }
    panel.style.left = Math.round(col.left) + 'px'; panel.style.top = Math.round(col.top) + 'px';
    panel.style.width = Math.round(col.width) + 'px';
    panel.style.height = Math.round(Math.min(col.height, window.innerHeight - col.top)) + 'px';
    fill();
  }

  var queued = false;
  function queue() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(function () { queued = false; sync(); }); }
  (function boot() {
    var s = store();
    if (!s || !s.subscribe || !document.body) { setTimeout(boot, 200); return; }
    s.subscribe(queue);
    addEventListener('resize', queue);
    setInterval(queue, 700);          /* the layout can move the column without the project changing */
    queue();
  })();

  window.NC_INSPECT = {
    kind: function () { return kindOf(selected()); },
    showing: function () { return !!panel; },
    fold: function (on) { if (!shownFor) return; if (on) folded[shownFor] = true; else delete folded[shownFor]; sync(); },
    sync: sync
  };
})();
