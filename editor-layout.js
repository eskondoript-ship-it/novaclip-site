/* NOVACLIP — THE EDITOR'S ONE LAYOUT
 * ===========================================================================
 * Asked for, with a picture: "make the editor layout like this and remove the
 * changing layout feature", then "make it exactly like that".
 *
 * There used to be three arrangements and a button that went round them. There
 * is one now, drawn from the picture (1672 x 941):
 *
 *   top bar        logo, project, saved, undo/redo | Quick edit / Complex |
 *                  Ask Nova, settings, Export
 *   tool strip     All tools, Text, Captions, Emojis, Stickers, Director,
 *                  Voice changer, Mini window
 *   left rail      what goes ON the timeline, with its panel beside it
 *   preview        title, frame size, sound, full screen; transport underneath
 *   clip settings  Transform, Color, Audio
 *   right rail     what changes how it LOOKS
 *   timeline       one row of buttons, the ruler, the tracks
 *
 * HOW, WITHOUT OWNING THE APP
 * ---------------------------------------------------------------------------
 * The app underneath is a compiled React bundle. None of its nodes are moved:
 * React keeps references to them and moving one breaks the next redraw. So
 *
 *   - places are given by CSS grid;
 *   - a button that has to appear somewhere else is a NEW button here that
 *     presses the original, which stays in the page and is not shown. Name,
 *     tooltip and lit state are copied from the original, so a change of
 *     language or of mode carries over by itself;
 *   - values (scale, position, zoom, volume) are read from and written to the
 *     app's own store, with an undo step.
 *
 * Every node made here is APPENDED to its container and put in place with
 * `order`, so nothing of React's ever has a stranger in front of it.
 *
 * 1280 pixels and up. Below that the editor keeps the arrangement it has for
 * tablets and phones (editor.html and editor-phone.js), and every original
 * button is where it was.
 *
 * SHIPS WITH editor.html (the ruler, the clip pictures and the volume are
 * drawn from there), nova.js (dark unless light was chosen) and
 * editor-phone.js.
 */
(function () {
  'use strict';
  if (window.NC_LAYOUT) return;

  var SHELL = '#root > div.flex-col';
  var MAIN  = SHELL + ' > div.flex-1';
  var LEFT  = MAIN + ' > div.shrink-0:first-child';
  var MID   = MAIN + ' > div.flex-col';
  var PROW  = MID + ' > div.flex-1';                       /* preview | clip settings */
  var PREV  = PROW + ' > div.flex-1 > div';
  var INSP  = PROW + ' > div.min-w-0.shrink-0';
  var TIME  = MID + ' > div.min-h-0.shrink-0';
  var H = 'html[data-ncstudio] ';
  var WIDE = '(min-width:1280px)';

  function $(q, r) { return (r || document).querySelector(q); }
  function $$(q, r) { return [].slice.call((r || document).querySelectorAll(q)); }
  function store() { return window.__ncStore; }
  function st() { return store().getState(); }
  function en(el) {
    try { return (window.ncEn ? window.ncEn(el) : el.textContent || '').trim(); } catch (e) { return ''; }
  }

  /* ==========================================================================
     THE ICONS — one weight, one size, on a 24 grid
     ========================================================================== */
  var I = {
    all: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
    text: '<path d="M5 7V4h14v3M12 4v16M9 20h6"/>',
    captions: '<rect x="2.5" y="5" width="19" height="14" rx="2.6"/><path d="M10.4 10.4a2 2 0 1 0 0 3.2M17 10.4a2 2 0 1 0 0 3.2"/>',
    emojis: '<circle cx="12" cy="12" r="9"/><path d="M8 14.2s1.4 2 4 2 4-2 4-2M9 9.6h.01M15 9.6h.01"/>',
    stickers: '<path d="M20.5 12.5A8.5 8.5 0 1 0 12 20.8c.6 0 8.5-7.700 8.500-8.300zM12 20.800c-.9-4.900 3.400-9 8.500-8.300"/>',
    director: '<path d="M3 10.500h18V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3.200 10.300 2.600 7.400 19.700 3.800l.6 2.900zM7.300 6.400l2 2.700M12.500 5.300l2 2.700M10.300 13.600v4l3.600-2z"/>',
    voice: '<rect x="9" y="2.500" width="6" height="11.500" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3.500"/>',
    window: '<rect x="2.500" y="4.500" width="19" height="15" rx="2.600"/><path d="M12.500 8.500h5v5M17.200 8.800l-4 4M6.500 11v4.500H11"/>',
    media: '<path d="M3 6.500A1.500 1.500 0 0 1 4.500 5h4.300l2 2.300h8.700A1.500 1.500 0 0 1 21 8.800v9.200a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18zM10.300 10.700v5l4-2.500z"/>',
    record: '<rect x="2.500" y="6" width="13" height="12" rx="2.400"/><path d="m15.500 10.500 6-3.300v9.600l-6-3.300"/>',
    footage: '<rect x="3" y="4" width="18" height="16" rx="2.200"/><path d="M7.500 4v16M16.500 4v16M3 12h18M3 8h4.500M3 16h4.500M16.500 8H21M16.500 16H21"/>',
    photos: '<rect x="3" y="4" width="18" height="16" rx="2.400"/><circle cx="8.500" cy="9.300" r="1.600"/><path d="m3.500 17.500 5-4.500 3.500 3 4-4.300 4.700 4.600"/>',
    audio: '<path d="M9 17.500V5.500l11-2.300v12"/><circle cx="6.300" cy="17.500" r="2.700"/><circle cx="17.300" cy="15.200" r="2.700"/>',
    sfx: '<path d="M3 10.500v3M6.600 8v8M10.200 4.500v15M13.800 7.500v9M17.400 9.500v5M21 11v2"/>',
    memes: '<circle cx="12" cy="13" r="8.300"/><path d="M8.300 15.500c1 1.400 2.300 2.100 3.700 2.100s2.700-.7 3.700-2.100zM8 11.200l1.400-.9 1.400.9M13.200 11.200l1.400-.9 1.400.9M5.800 6.800 4.500 3.600l4 1.600M18.200 6.800l1.300-3.200-4 1.600"/>',
    effects: '<path d="m4 20 10.500-10.500 1.800 1.800L5.800 21.800zM13 5.500v-3M11.500 4h3M19.500 12.500v-3M18 11h3M18.700 5.300h.01M8.500 7.500h.01M17.500 17h.01"/>',
    transitions: '<path d="M4 6v12l8-6zM20 6v12l-8-6z"/>',
    moves: '<path d="M9 6.500h12M5.500 12H18M3 17.500h11"/>',
    cinema: '<circle cx="7.500" cy="6.500" r="3.200"/><circle cx="14.800" cy="6.500" r="3.200"/><rect x="3" y="11.500" width="13.500" height="8.500" rx="2"/><path d="m16.500 15 4.500-2.500v6.500l-4.500-2.500"/>',
    looks: '<circle cx="8.700" cy="12" r="5.900"/><circle cx="15.300" cy="12" r="5.900"/>',
    edits: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/>',
    model: '<path d="m12 2.800 8 4.500v9.400l-8 4.500-8-4.500V7.300zM4.300 7.500 12 12l7.700-4.500M12 12v9"/>',
    cloud: '<path d="M7 18.500a4.600 4.600 0 0 1-.7-9.100 6 6 0 0 1 11.500 1.100A4 4 0 0 1 17.500 18.500z"/><path d="m9.500 13.300 1.900 1.900 3.500-3.600"/>',
    undo: '<path d="M8 4.500 3.500 9 8 13.500M3.800 9H15a5.300 5.300 0 0 1 0 10.600h-3"/>',
    redo: '<path d="M16 4.500 20.500 9 16 13.500M20.200 9H9a5.300 5.300 0 0 0 0 10.600h3"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    spark: '<path d="M10.500 4.500c.7 4.600 2.400 6.300 7 7-4.600.7-6.300 2.400-7 7-.7-4.600-2.400-6.300-7-7 4.600-.7 6.300-2.400 7-7zM18.500 2.500v5M16 5h5M18.500 17v4.500M16.300 19.200h4.500"/>',
    gear: '<circle cx="12" cy="12" r="3.200"/><path d="m19.300 14.900 1.500 1.200-1.900 3.300-1.900-.7a7.600 7.600 0 0 1-2 1.200l-.3 2h-3.800l-.3-2a7.600 7.600 0 0 1-2-1.200l-1.900.7-1.900-3.300 1.500-1.200a7.700 7.700 0 0 1 0-2.400L4.800 11.300 6.700 8l1.900.7a7.600 7.600 0 0 1 2-1.200l.3-2h3.800l.3 2a7.600 7.600 0 0 1 2 1.200l1.900-.7 1.900 3.300-1.500 1.200a7.700 7.700 0 0 1 0 2.400z" transform="translate(-.8 -1.500)"/>',
    out: '<path d="M4.500 19.500 19 5M8.500 4.500h11v11"/>',
    search: '<circle cx="10.500" cy="10.500" r="6.800"/><path d="m20.500 20.500-5-5"/>',
    upload: '<path d="M12 15.500V4M7.500 8 12 3.700 16.500 8M4 15v3.500A1.500 1.500 0 0 0 5.500 20h13a1.500 1.500 0 0 0 1.500-1.500V15"/>',
    folderadd: '<path d="M3 6.500A1.500 1.500 0 0 1 4.500 5h4.300l2 2.300h8.700A1.500 1.500 0 0 1 21 8.800v9.200a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18zM12 10.500v5.500M9.200 13.200h5.600"/>',
    paste: '<rect x="4.500" y="4.500" width="15" height="17" rx="2"/><path d="M9 3h6v3.500H9zM12 10v7M9.300 12.500 12 9.800l2.700 2.700M9.300 17h5.400"/>',
    folder: '<path d="M3 6.500A1.500 1.500 0 0 1 4.500 5h4.300l2 2.300h8.700A1.500 1.500 0 0 1 21 8.800v9.200a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18z"/>',
    sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>',
    mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8.500 15.500 11 13M13 11l2.500-2.500"/>',
    prev: '<path d="M18.500 5.500v13L8 12zM5.500 5v14" fill="currentColor"/>',
    next: '<path d="M5.500 5.500v13L16 12zM18.500 5v14" fill="currentColor"/>',
    play: '<path d="M8 5v14l11.500-7z" fill="currentColor"/>',
    pause: '<path d="M8 5.500v13M16 5.500v13" stroke-width="4"/>',
    crop: '<path d="M7 2.500V17h14.500M2.500 7H17v14.500"/>',
    frame: '<path d="M7 2.500v19M17 2.500v19M2.500 7h19M2.500 17h19"/>',
    color: '<circle cx="12" cy="8.200" r="5"/><circle cx="7.700" cy="15.300" r="5"/><circle cx="16.300" cy="15.300" r="5"/>',
    reset: '<path d="M4.500 4v5h5M4.800 9a8.300 8.300 0 1 1-1 5"/>',
    key: '<path d="m12 3.500 8.500 8.500-8.500 8.500L3.500 12z"/>',
    flip: '<path d="M12 3v18M9 6.500H6.500v11H9zM15 6.500h2.500v11H15zM3.500 9.500v5M20.500 9.500v5"/>',
    rotate: '<path d="M19.500 4v5h-5M19.200 9a8.300 8.300 0 1 0 1 5"/>',
    speed: '<path d="M5.500 18.500a9 9 0 1 1 13 0M12 13l3.500-5M12 4.800v1.500M4.500 12.500H6M18 12.500h1.500"/>',
    split: '<circle cx="6" cy="18" r="2.800"/><circle cx="18" cy="18" r="2.800"/><path d="M7.700 15.700 17 3.500M16.300 15.700 7 3.500"/>',
    dup: '<rect x="8.500" y="3.500" width="12" height="12" rx="2"/><path d="M15.500 15.500v3a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3M14.500 7v5M12 9.500h5"/>',
    bin: '<path d="M4 6.500h16M9 6V3.500h6V6M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6"/>',
    snap: '<path d="M6 4v8a6 6 0 0 0 12 0V4M4.200 4h3.600M16.200 4h3.600M4.200 8h3.600M16.200 8h3.600"/>',
    minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="4.500" y="10.500" width="15" height="10.500" rx="2"/><path d="M8 10.500V7a4 4 0 0 1 8 0v3.500M12 14.500v2.500"/>',
    unlock: '<rect x="4.500" y="10.500" width="15" height="10.500" rx="2"/><path d="M8 10.500V7a4 4 0 0 1 7.700-1.500M12 14.500v2.500"/>',
    eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.900"/>',
    eyeoff: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM4 20 20 4"/>'
  };
  function svg(k, cls) {
    return '<svg class="' + (cls || 'lk-i') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[k] + '</svg>';
  }
  /* The same drawing as a mask, for a button whose own <svg> belongs to React. */
  function mask(k) {
    return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" ' +
      'stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">' + I[k].replace(/currentColor/g, '#000') + '</svg>') + '")';
  }
  function swap(sel, k, size) {
    return H + sel + ' > svg{display:none}' + H + sel + '::before{content:"";flex:none;display:block;width:' + size + 'px;height:' + size +
      'px;background:currentColor;-webkit-mask:' + mask(k) + ' center/contain no-repeat;mask:' + mask(k) + ' center/contain no-repeat}';
  }

  /* ==========================================================================
     WHICH TOOL GOES WHERE
     ========================================================================== */
  var STRIP = ['all', 'text', 'captions', 'emojis', 'stickers', 'director', 'voice', 'window'];
  var RIGHT = ['effects', 'transitions', 'moves', 'cinema', 'looks', 'edits', 'model'];
  var LEFTS = ['media', 'record', 'footage', 'photos', 'audio', 'sfx', 'memes'];
  /* the window a tool opens, to know when its button is lit */
  var OPENS = { all: '.nctool-p', captions: '.nccap', director: '.ncdir', moves: '.ncmv', cinema: '.nccn', looks: '.nclk', edits: '.nced', model: '.nc3d' };

  /* ==========================================================================
     THE STYLE
     ========================================================================== */
  function css() {
    if ($('#nclay-css')) return;
    var s = document.createElement('style');
    s.id = 'nclay-css';
    var nav = LEFT + ' nav', hd = SHELL + ' > header', G = INSP + ' > .glass', TL = TIME + ' > .flex-col', P = H + LEFT + ' > .glass > div > .flex-col:not(.lk-med)';
    s.textContent = [
      /* ---- every width: the brand is violet ------------------------------ */
      'html[data-ncstudio]{--ncacc:#7C5CFF;--ncacc2:#A78BFA}',
      H + '.bg-brand-500{background-color:var(--ncacc) !important}',
      H + '.bg-brand-400{background-color:var(--ncacc2) !important}',
      H + '.bg-brand-400\\/60{background-color:rgba(167,139,250,.6) !important}',
      H + '.bg-brand-500\\/10{background-color:rgba(124,92,255,.10) !important}',
      H + '.bg-brand-500\\/15{background-color:rgba(124,92,255,.15) !important}',
      H + '.bg-brand-500\\/20{background-color:rgba(124,92,255,.20) !important}',
      H + '.border-brand-500{border-color:var(--ncacc) !important}',
      H + '.border-brand-500\\/50{border-color:rgba(124,92,255,.5) !important}',
      H + '.border-t-brand-400{border-top-color:var(--ncacc2) !important}',
      H + '.from-brand-400{--tw-gradient-from:#A78BFA var(--tw-gradient-from-position) !important;',
        '--tw-gradient-to:rgba(167,139,250,0) var(--tw-gradient-to-position) !important;',
        '--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to) !important}',
      H + '.from-brand-500{--tw-gradient-from:#7C5CFF var(--tw-gradient-from-position) !important;',
        '--tw-gradient-to:rgba(124,92,255,0) var(--tw-gradient-to-position) !important;',
        '--tw-gradient-stops:var(--tw-gradient-from),var(--tw-gradient-to) !important}',
      H + '.to-brand-600{--tw-gradient-to:#6D28D9 var(--tw-gradient-to-position) !important}',
      H + '.ring-brand-400{--tw-ring-color:rgba(167,139,250,.6) !important}',
      H + '.text-brand-400{color:var(--ncacc2) !important}',
      H + '.text-brand-300{color:#C4B5FD !important}',
      H + '.shadow-glow{box-shadow:0 0 20px rgba(124,92,255,.45) !important}',

      /* ---- below 1280: the header must fit, as before -------------------- */
      '@media (max-width:1279px){',
        '.lk,#root .lk{display:none !important}',
        H + hd + '{overflow-x:auto;overflow-y:hidden;gap:2px;padding-left:8px;padding-right:8px}',
        H + hd + ' > *{min-width:0}',
        H + hd + ' button{padding-left:6px;padding-right:6px}',
        H + hd + ' input{max-width:10ch;min-width:0}',
        H + hd + '::-webkit-scrollbar{height:0}}',
      '@media (min-width:901px) and (max-width:1279px){',
        H + hd + ' > a:first-child,' + H + hd + ' > input{display:none}',
        H + hd + ' > button,' + H + hd + ' > div:has(button){flex-shrink:0;min-width:auto}}',
      '@media (min-width:901px) and (max-width:1100px){' + H + hd + ' > div[class*="font-mono"]{display:none}}',

      /* ---- light, every width -------------------------------------------- */
      'html[data-theme="light"][data-ncstudio] .text-brand-300,html[data-theme="light"][data-ncstudio] .text-brand-200{color:#4C2FC0 !important}',
      'html[data-theme="light"][data-ncstudio] .text-brand-400{color:#5B3FD6 !important}',
      'html[data-theme="light"][data-ncstudio] ' + nav + ' button[class*="bg-brand-500"]{color:#4C2FC0 !important}',
      'html[data-theme="light"] .ncbeat-tl{color:#047857 !important;border-color:rgba(4,120,87,.35) !important}',
      'html[data-theme="light"] .nctr .hd .nc-wide{color:#3F4A60 !important;background:rgba(15,23,42,.06) !important;border-color:rgba(15,23,42,.16) !important}',
      'html[data-theme="light"] .nctr .cat:not(.on){color:#3F4A60 !important;background:rgba(15,23,42,.04) !important;border-color:rgba(15,23,42,.16) !important}',
      'html[data-theme="light"] input.input-field,html[data-theme="light"] textarea.input-field{background:#fff !important;color:#111827 !important;border-color:rgba(15,23,42,.28) !important}',
      '@media (max-width:640px){.ncbeat,.ncrf,.ncdir,.nccap{left:8px !important;right:8px !important;width:auto !important;max-width:none !important}}',

      /* ====================================================================
         1280 AND UP: THE PICTURE
         ==================================================================== */
      'html[data-ncstudio]{--k-bg:#020308;--k-card:#070910;--k-line:#1D2230;--k-line2:#252B3B;--k-tx:#F4F6FC;--k-dim:#A6AEC2;--k-box:#0A0D16;',
        '--k-pur:#7A3FD3;--k-pur2:#8E45EE;--k-hot:#B66CFA;--k-soft:#4B2A86;--k-hov:rgba(255,255,255,.07);--k-teal:#5EEAD4;--k-teal0:#0B3B38}',
      'html[data-ncstudio][data-theme="light"]{--k-bg:#E9ECF4;--k-card:#FFFFFF;--k-line:#D3D9E6;--k-line2:#C4CCDC;--k-tx:#131A2B;--k-dim:#4A556B;--k-box:#F4F6FB;',
        '--k-soft:#7A3FD3;--k-hov:rgba(15,23,42,.06);--k-teal:#0F766E;--k-teal0:#CDEFEA}',
      '@media ' + WIDE + '{',
      'html[data-ncstudio]{--lk-strip:clamp(48px,7.2vh,68px);--lk-time:clamp(256px,32.200vh,330px);--lk-rail:61px;--lk-panel:clamp(262px,20.900vw,390px);',
        '--lk-clip:clamp(288px,20.200vw,380px);--lk-right:59px;--lk-top:calc(56px + var(--lk-strip) + 14px)}',
      H + 'body{padding-top:0 !important;border-top:0 !important;background:var(--k-bg)}',
      H + '#root{padding-top:0 !important;margin-top:0 !important;border-top:0 !important}',

      /* the site's own bar becomes the settings menu */
      H + '#ncbar{display:none}',
      H + '#ncpts,' + H + '#nchq-btn{display:none !important}',
      H + '#ncbar.lk-open{display:flex !important;flex-direction:column;align-items:stretch;gap:12px;position:fixed;inset:56px 96px auto auto !important;width:300px;height:auto;',
        'max-height:calc(100vh - 80px);overflow:auto;padding:14px !important;border:1px solid var(--k-line2);border-radius:14px;background:var(--k-card);color:var(--k-tx);',
        'box-shadow:0 24px 60px rgba(0,0,0,.55);z-index:10050;backdrop-filter:none;-webkit-backdrop-filter:none}',
      H + '#ncbar.lk-open > *{margin:0 !important}',
      H + '#ncbar.lk-open #ncrail,' + H + '#ncbar.lk-open #ncgear,' + H + '#ncbar.lk-open #ncaskbtn,' + H + '#ncbar.lk-open #ncguidebtn,' + H + '#ncbar.lk-open #ncbarbrand{display:none !important}',
      H + '#ncbar.lk-open .themewrap{display:flex !important;flex-direction:column;align-items:stretch;gap:12px;overflow:visible;position:static;flex:none;order:3}',
      H + '#ncbar.lk-open .themewrap > *{width:100%;max-width:none !important;flex-direction:column;align-items:stretch;gap:6px}',
      H + '#ncbar.lk-open .themewrap label{display:block !important;opacity:.8;font-size:12px}',
      H + '#ncbar.lk-open #nc-themerow,' + H + '#ncbar.lk-open #genzwrap{display:flex;flex-direction:column;align-items:stretch;gap:6px;width:100%}',
      H + '#ncbar.lk-open #nc-themerow .nc-themerow,' + H + '#ncbar.lk-open #genzToggle{width:100% !important;max-width:none !important}',
      H + '#ncbar.lk-open #genzToggle > div{flex:1;text-align:center;min-height:36px;display:flex;align-items:center;justify-content:center}',
      H + '#ncbar.lk-open select{width:100% !important;max-width:none !important;display:block !important}',
      H + '#ncbar.lk-open > #ncpairtabs.float{order:1;display:flex;margin:0 !important}',
      H + '#ncbar.lk-open > #ncpairtabs.float .ncpt{flex:1;text-align:center}',
      '.lk-setx{order:2;display:grid;grid-template-columns:1fr 1fr;gap:8px}',
      H + '#ncbar .lk-setx button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;min-height:40px;padding:4px 8px;border:1px solid var(--k-line2);border-radius:10px;font:600 13px/1.200 Inter,system-ui,sans-serif;text-align:center}',
      H + '#ncbar .lk-setx button:hover{background:var(--k-hov)}',
      '.lk-setx .lk-coin{grid-column:1/-1;font:600 12.500px/1.300 Inter,system-ui,sans-serif;color:var(--k-dim)}',

      /* the frame */
      H + SHELL + '{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:56px var(--lk-strip) minmax(0,1fr);height:100vh;height:100dvh;max-height:100dvh;overflow:hidden;',
        'background:var(--k-bg) !important;padding:0 6px 8px 7px;color:var(--k-tx);font-family:Inter,Geist,system-ui,sans-serif}',
      H + MAIN + '{grid-row:3;display:grid;grid-template-columns:calc(var(--lk-rail) + 4px + var(--lk-panel)) minmax(0,1fr) var(--lk-clip) var(--lk-right);',
        'grid-template-rows:minmax(0,1fr) var(--lk-time);column-gap:5px;row-gap:8px;padding-top:12px;min-height:0}',
      H + MID + ',' + H + PROW + '{display:contents}',
      H + MAIN + ' > .cursor-col-resize,' + H + PROW + ' > .cursor-col-resize,' + H + MID + ' > .cursor-row-resize{display:none}',
      H + LEFT + '{grid-column:1;grid-row:1;width:auto !important;max-width:none !important;min-height:0}',
      H + PROW + ' > div.flex-1{grid-column:2;grid-row:1;min-width:0;min-height:0}',
      H + INSP + '{grid-column:3;grid-row:1;width:auto !important;max-width:none !important;height:auto !important;min-height:0;overflow:visible}',
      H + TIME + '{grid-column:1 / -1;grid-row:2;height:auto !important;min-height:0}',
      '.lk-right{grid-column:4;grid-row:1}',
      /* cards */
      H + PREV + ',' + H + G + ',' + H + TL + ',' + H + nav + ',' + H + LEFT + ' > .glass > div,.lk-right,.lk-strip{background:var(--k-card) !important;border:1px solid var(--k-line) !important;border-radius:11px;overflow:hidden;box-shadow:none;backdrop-filter:none}',
      H + LEFT + ' > .glass{background:none !important;border:0 !important;gap:4px;box-shadow:none;backdrop-filter:none;overflow:visible;border-radius:0}',

      /* A PANEL SCROLLS AS A WHOLE. Memes, sounds and text kept their title,
         search and groups in place and scrolled only the list below them: on a
         laptop that left the memes a gap one picture high. */
      P + '{overflow-y:auto;scrollbar-width:thin}' + P + ' > *{flex:none !important}' + P + ' > .overflow-y-auto{overflow:visible !important}',
      P + ' > div:first-child{border:0;padding:12px 14px 4px}' + P + ' > div:first-child h2{font-size:20px;font-weight:600;color:var(--k-tx)}' + P + ' > div:first-child p{display:none}',
      P + ' > div:not(.overflow-y-auto):not(:first-child){padding-top:6px;padding-bottom:6px;border:0}',

      /* the two badges sat on Export and on the logo; in Studio the page around this one shows them */
      H + '#ncprobadge{display:none}' + H + '#ncOwnerBadge{top:auto !important;bottom:4px !important;left:44px !important}' + (window.NC_EMBED ? H + '#ncOwnerBadge{display:none}' : ''),

      /* the picture-shape button showed through the project settings */
      H + '#ncAR{z-index:29 !important}',

      /* ---- top bar ------------------------------------------------------- */
      H + hd + '{grid-row:1;height:56px;background:none !important;border:0 !important;backdrop-filter:none;-webkit-backdrop-filter:none;padding:0 12px 0 17px;gap:0;overflow:visible;box-shadow:none;position:relative}',
      H + hd + ' > a:first-child{border:0;background:none !important;padding:0;gap:11px;order:1}',
      H + hd + ' > a:first-child img{width:42px;height:42px}',
      H + hd + ' > a:first-child span:first-child{font-size:27px;line-height:1;font-weight:700;letter-spacing:-.02em;color:var(--k-tx) !important}',
      H + hd + ' > a:first-child span + span,' + H + hd + ' > a:first-child > svg{display:none}',
      H + hd + ' > .w-px{display:none}',
      H + hd + ' > a:first-child + .w-px{display:block;flex:none;order:2;margin:0 14px 0 30px !important;height:30px;background:var(--k-line2)}',
      H + hd + ' > input{display:none}',
      H + '#ncpj-btn{order:3;position:static !important;transform:none !important;background:none;border:0;backdrop-filter:none;color:var(--k-tx);font:500 18px/1 Inter,system-ui,sans-serif;padding:9px 12px;gap:9px;max-width:min(230px,17vw);border-radius:9px;margin:0 !important;white-space:nowrap}',
      H + '#ncpj-btn:hover{background:var(--k-hov)}',
      H + '#ncpj-btn > svg{display:none}',
      H + '#ncpj-btn #ncpj-now{overflow:hidden;text-overflow:ellipsis;line-height:1.300}',
      H + '#ncpj-btn::after{content:"";flex:none;width:18px;height:18px;background:currentColor;-webkit-mask:' + mask('down') + ' center/contain no-repeat;mask:' + mask('down') + ' center/contain no-repeat}',
      H + hd + ' > .lk-hist{order:4;gap:12px;margin-left:clamp(6px,2vw,34px)}',
      H + hd + ' > .lk-hist button{width:38px;height:38px;color:var(--k-tx);display:flex;align-items:center;justify-content:center}',
      H + hd + ' > .lk-hist button:hover{background:var(--k-hov)}',
      H + hd + ' > .lk-hist button:nth-child(3){order:-1;margin-right:14px}',
      swap(hd + ' > .lk-hist button:nth-child(3)', 'cloud', 28), swap(hd + ' > .lk-hist button:nth-child(1)', 'undo', 25), swap(hd + ' > .lk-hist button:nth-child(2)', 'redo', 25),
      H + hd + ' > .lk-mode{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--k-card) !important;border:1px solid var(--k-line2);border-radius:10px;padding:1px;gap:0}',
      H + hd + ' > .lk-mode::before,' + H + hd + ' > .lk-mode::after{content:"";position:absolute;top:4px;height:29px;width:1px;background:var(--k-line2)}',
      H + hd + ' > .lk-mode::before{left:-89px}' + H + hd + ' > .lk-mode::after{right:-89px}',
      H + hd + ' > .lk-mode button{height:34px;min-width:125px;justify-content:center;font-size:17px;font-weight:500;color:var(--k-tx) !important;border-radius:9px;padding:0 14px;background:none;box-shadow:none !important;white-space:nowrap}',
      H + hd + ' > .lk-mode button > svg{display:none}',
      H + hd + ' > .lk-mode button.bg-brand-500{background:var(--k-pur) !important;color:#fff !important;font-weight:650}',
      H + hd + ' > .lk-move{display:none}',
      H + hd + ' > div.ml-auto{order:9;margin-left:0}',
      H + hd + ' > div.ml-auto > *:not(:last-child){display:none}',
      H + hd + ' > div.ml-auto > button:last-child{height:39px;border-radius:9px;background:var(--k-pur2) !important;box-shadow:none !important;font-size:18px;font-weight:600;padding:0 14px;gap:9px;color:#fff !important}',
      swap(hd + ' > div.ml-auto > button:last-child', 'out', 24),
      /* a laptop: the same bar, a size smaller, so nothing meets in the middle */
      '@media (max-width:1560px){' + H + hd + ' > a:first-child img{width:36px;height:36px}' + H + hd + ' > a:first-child span:first-child{font-size:22px}' + H + hd + ' > a:first-child{gap:8px}',
        H + hd + ' > a:first-child + .w-px{margin:0 6px 0 16px !important}' + H + '#ncpj-btn{font-size:16px;max-width:12.500vw;padding:9px 8px}',
        H + hd + ' > .lk-hist{gap:2px;margin-left:4px !important}' + H + hd + ' > .lk-hist button{width:34px}' + H + hd + ' > .lk-hist button:nth-child(3){margin-right:4px}',
        H + hd + ' > .lk-mode button{font-size:15px;min-width:104px;padding:0 10px}' + H + hd + ' > .lk-mode::before,' + H + hd + ' > .lk-mode::after{display:none}',
        H + '.lk-hd{gap:6px;margin-right:10px}' + H + '.lk-hd button{font-size:16px}' + H + hd + ' > div.ml-auto > button:last-child{font-size:16px}',
        H + '.lk-strip button{font-size:15px;gap:9px}.lk-strip button svg{width:23px;height:23px}' + H + '.lk-tb button{font-size:15px;gap:8px}' +
        H + G + ' > .lk-tabs > button span{font-size:13px}}',
      '.lk-hd{order:8;margin-left:auto;display:flex;align-items:center;gap:14px;margin-right:16px}',
      H + '.lk-hd button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:7px;height:39px;border-radius:9px;color:var(--k-tx);font:600 18px/1 Inter,system-ui,sans-serif;white-space:nowrap}',
      H + '.lk-hd .lk-ask{border:1px solid var(--k-line2);padding:0 13px 0 11px}',
      H + '.lk-hd .lk-ask svg{color:var(--k-hot);width:27px;height:27px}',
      H + '.lk-hd .lk-gear{width:40px;justify-content:center}.lk-gear svg{width:27px;height:27px}',
      H + '.lk-hd button:hover{background:var(--k-hov)}',

      /* ---- tool strip ---------------------------------------------------- */
      '.lk-strip{grid-row:2;display:flex;align-items:center;margin:0 -1px 0 -2px}',
      H + '.lk-strip button{all:unset;box-sizing:border-box;cursor:pointer;position:relative;flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:13px;height:calc(100% - 12px);border-radius:9px;color:var(--k-tx);font:500 17px/1.150 Inter,system-ui,sans-serif;padding:0 8px;min-width:0}',
      H + '.lk-strip button > span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.lk-strip button svg{width:26px;height:26px;flex:none}',
      H + '.lk-strip button + button::before{content:"";position:absolute;left:0;top:50%;height:33px;width:1px;margin-top:-16px;background:var(--k-line2)}',
      H + '.lk-strip button:hover{background:var(--k-hov)}',
      H + '.lk-strip button.on{color:#D9BCFF}html[data-theme="light"][data-ncstudio] .lk-strip button.on{color:#5B21B6}',

      /* ---- the two rails ------------------------------------------------- */
      H + nav + '{width:var(--lk-rail) !important;flex:0 0 var(--lk-rail);display:flex;flex-direction:column;flex-wrap:nowrap;align-items:center;justify-content:space-between;gap:2px;padding:clamp(6px,2.400vh,22px) 3px clamp(4px,1.600vh,14px);overflow-y:auto;overflow-x:hidden;scrollbar-width:none}',
      H + nav + ' > *{display:none !important}',
      H + nav + ' > button[data-lk="left"]{display:flex !important}',
      H + nav + ' > button[data-lk="left"],' + H + '.lk-right button{all:unset;box-sizing:border-box;cursor:pointer;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:42px;min-height:44px;padding:5px 0;border-radius:8px;color:var(--k-tx) !important;flex:none}',
      H + nav + ' > button[data-lk="left"] > span:not(.absolute),' + H + '.lk-right button > span{font:600 11px/1.150 Inter,system-ui,sans-serif;letter-spacing:0;text-align:center;white-space:normal;max-width:57px;color:inherit;display:block;hyphens:none;overflow-wrap:normal}',
      H + nav + ' > button > span.absolute{display:none}',
      H + nav + ' > button[data-lk="left"]:hover,' + H + '.lk-right button:hover{background:var(--k-hov)}',
      H + nav + ' > button[data-lk="left"].bg-brand-500\\/15,' + H + nav + ' > button[data-lk="left"][data-lkon]{background:var(--k-soft) !important;color:#fff !important}',
      LEFTS.map(function (k) { return swap(nav + ' > button[data-lkk="' + k + '"]', k, 23); }).join(''),
      '.lk-right{display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:2px;padding:clamp(6px,2.200vh,20px) 0 clamp(4px,1.600vh,14px);overflow-y:auto !important;scrollbar-width:none}',
      '.lk-right button svg{width:23px;height:23px}',
      H + '.lk-right button.on{background:var(--k-soft);color:#fff !important}',
      H + '.lk-right button > span{font-size:10.500px;letter-spacing:-.015em}',
      '@media (max-height:850px){' + H + nav + ' > button[data-lk="left"],' + H + '.lk-right button{min-height:38px;gap:2px;padding:2px 0}' +
        LEFTS.map(function (k) { return H + nav + ' > button[data-lkk="' + k + '"]::before'; }).join(',') + '{width:19px;height:19px}.lk-right button svg{width:19px;height:19px}' +
        H + nav + ' > button[data-lk="left"] > span:not(.absolute),' + H + '.lk-right button > span{font-size:10px}}',

      /* ---- media library ------------------------------------------------- */
      H + '.lk-med > div:first-child{border:0;border-bottom:1px solid var(--k-line);height:46px;padding:0 10px 0 13px;order:1;flex:none}',
      H + '.lk-med > div:first-child h2{font-size:20px;font-weight:600;color:var(--k-tx)}',
      H + '.lk-med > div:first-child .chip{display:none}',
      H + '.lk-med > div:nth-child(2){order:2;border:0;padding:10px 11px 6px 14px;gap:12px;flex:none}',
      H + '.lk-med > div:nth-child(2) button{height:44px;border-radius:7px;color:var(--k-tx) !important}',
      H + '.lk-med > div:nth-child(2) button:first-child{background:var(--k-pur) !important;color:#fff !important;font-size:18px;font-weight:650;flex:0 0 49%;gap:11px}',
      H + '.lk-med > div:nth-child(2) button:first-child:hover{background:var(--k-pur2) !important}',
      H + '.lk-med > div:nth-child(2) button:not(:first-child){flex:1;background:none !important;border:1px solid var(--k-line2)}',
      H + '.lk-med > div:nth-child(2) button:not(:first-child):hover{background:var(--k-hov) !important}',
      swap('.lk-med > div:nth-child(2) button:nth-child(1)', 'upload', 23), swap('.lk-med > div:nth-child(2) button:nth-child(2)', 'folderadd', 25), swap('.lk-med > div:nth-child(2) button:nth-child(3)', 'paste', 25),
      H + '.lk-med > div:has(> .relative > input){order:3;display:none;padding:4px 11px 4px 14px;flex:none}',
      H + '.lk-med.lk-find > div:has(> .relative > input){display:block}',
      H + '.lk-med > .min-h-0{order:5;padding:0 9px 10px 15px;scrollbar-width:thin}',
      '.lk-mr{order:4;display:flex;align-items:center;justify-content:space-between;padding:0 9px 0 12px;height:46px;flex:none}',
      H + '.lk-ib{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;min-width:34px;height:34px;border-radius:8px;color:var(--k-tx)}',
      H + '.lk-ib:hover{background:var(--k-hov)}.lk-ib svg{width:23px;height:23px}.lk-ib svg + svg{width:18px;height:18px}',
      H + '.lk-med .grid{gap:6px 13px}',
      H + '.lk-med[data-view="big"] .grid{grid-template-columns:minmax(0,1fr)}',
      H + '.lk-med[data-view="small"] .grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 8px}',
      H + '.lk-med .grid > div{border:0;background:none !important;border-radius:0;overflow:visible;box-shadow:none !important}',
      H + '.lk-med .grid > div > .relative{aspect-ratio:157/80;border-radius:7px;overflow:hidden;background:var(--k-box) !important}',
      H + '.lk-med .grid > div > .relative .right-1.top-1{display:none}',
      H + '.lk-med .grid > div[data-kind="audio"] > .relative .right-1.top-1{display:block}',
      H + '.lk-med .grid > div > .relative .bottom-1{font:500 14px/1 Inter,system-ui,sans-serif;padding:3px 5px;border-radius:5px;background:rgba(4,5,10,.78);color:#fff !important}',
      H + '.lk-med[data-view="small"] .grid > div > .relative .bottom-1{font-size:11px}',
      H + '.lk-med .grid > div > .truncate{font:500 14px/1.200 Inter,system-ui,sans-serif;color:var(--k-tx);padding:4px 2px 5px 10px}',
      H + '.lk-med[data-show="video"] .grid > div:not([data-kind="video"]),' + H + '.lk-med[data-show="audio"] .grid > div:not([data-kind="audio"]),' +
        H + '.lk-med[data-show="image"] .grid > div:not([data-kind="image"]):not([data-kind="gif"]){display:none}',

      /* ---- preview ------------------------------------------------------- */
      H + PREV + ' > div:first-child{border:0;height:41px;padding:0 15px 0 16px;flex:none}',
      H + PREV + ' > div:first-child > span{font-size:18px;font-weight:600;text-transform:none;letter-spacing:0;color:var(--k-tx)}',
      H + PREV + ' > div:first-child button{width:46px;height:31px;border-radius:7px;color:var(--k-tx);display:flex;align-items:center;justify-content:center}',
      H + PREV + ' > div:first-child button:hover{background:var(--k-hov)}',
      swap(PREV + ' > div:first-child button:nth-child(1)', 'sound', 24), swap(PREV + ' > div:first-child button:nth-child(2)', 'full', 25),
      'html[data-ncstudio][data-lkmute] ' + PREV + ' > div:first-child button:nth-child(1)::before{-webkit-mask-image:' + mask('mute') + ';mask-image:' + mask('mute') + '}',
      H + PREV + ' > div:nth-child(2){padding:0 12px}',
      H + PREV + ' canvas{border-radius:7px;box-shadow:none}',
      H + '#ncAR{position:absolute !important;top:5px !important;left:auto !important;right:122px !important;align-items:flex-end !important}',
      H + '#ncAR #ncARbtn{height:31px;border:1px solid var(--k-line2);background:none;color:var(--k-tx);border-radius:7px;font:500 17px/1 Inter,system-ui,sans-serif;padding:0 9px 0 12px;display:flex;align-items:center;gap:9px}',
      H + '#ncAR #ncARbtn b{font-weight:500;color:inherit}',
      H + '#ncAR #ncARbtn > *:not(b){display:none}',
      H + '#ncAR #ncARbtn::after{content:"";width:18px;height:18px;background:currentColor;-webkit-mask:' + mask('down') + ' center/contain no-repeat;mask:' + mask('down') + ' center/contain no-repeat}',
      '.lk-foot{flex:none;height:62px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:0 33px 0 21px}',
      '.lk-time{font:500 17px/1 Inter,system-ui,sans-serif;font-variant-numeric:tabular-nums;color:var(--k-tx);white-space:nowrap}',
      '.lk-go{display:flex;align-items:center;gap:26px}',
      H + '.lk-go button{all:unset;cursor:pointer;display:flex;align-items:center;justify-content:center;width:46px;height:46px;border-radius:50%;color:var(--k-tx)}',
      '.lk-go button svg{width:24px;height:24px}',
      H + '.lk-go button.lk-play{background:var(--k-hot);color:#0A0612}',
      '.lk-go button.lk-play svg{width:27px;height:27px}',
      H + '.lk-go button:hover{filter:brightness(1.150)}',
      '.lk-vol{justify-self:end;display:flex;align-items:center;gap:10px}',
      H + '.lk-vol input{width:93px}',

      /* sliders, all alike */
      H + 'input.lk-r{-webkit-appearance:none;appearance:none;height:16px;background:none;cursor:pointer;margin:0;min-width:0;--p:50%}',
      H + 'input.lk-r::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--k-hot) var(--p),var(--k-line2) var(--p))}',
      H + 'input.lk-r::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--k-hot) var(--p),var(--k-line2) var(--p))}',
      H + 'input.lk-r::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#fff;margin-top:-5px;border:0;box-shadow:0 1px 4px rgba(0,0,0,.5)}',
      H + 'input.lk-r::-moz-range-thumb{width:16px;height:16px;border-radius:50%;background:#fff;border:0}',
      '.lk :focus-visible,.lk-ib:focus-visible{outline:2px solid var(--k-hot) !important;outline-offset:2px}',

      /* ---- clip settings ------------------------------------------------- */
      '.lk-cst{order:0;flex:none;font:600 20px/1 Inter,system-ui,sans-serif;color:var(--k-tx);padding:12px 12px 12px}',
      H + G + ' > .lk-tabs{order:1;flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:0;margin:0 9px 0 12px;padding:1px;border:1px solid var(--k-line) !important;border-radius:9px;background:var(--k-box)}',
      H + G + ' > .lk-tabs > button{display:none;flex-direction:column;justify-content:center;gap:7px;height:clamp(50px,6.600vh,62px);padding:0;border-radius:8px;color:var(--k-tx) !important;background:none !important}',
      H + G + ' > .lk-tabs > button:nth-child(1),' + H + G + ' > .lk-tabs > button:nth-child(2),' + H + G + ' > .lk-tabs > button:nth-child(4){display:flex}',
      H + G + ' > .lk-tabs > button span{display:inline !important;font:500 14.500px/1 Inter,system-ui,sans-serif}',
      H + G + ' > .lk-tabs > button:hover{background:var(--k-hov) !important}',
      H + G + ' > .lk-tabs > button.bg-brand-500\\/15{background:var(--k-soft) !important;color:#fff !important}',
      swap(G + ' > .lk-tabs > button:nth-child(1)', 'frame', 24), swap(G + ' > .lk-tabs > button:nth-child(2)', 'color', 24), swap(G + ' > .lk-tabs > button:nth-child(4)', 'sfx', 24),
      H + G + ' > div:not(.lk-cst):not(.lk-tabs){order:2}',
      H + G + ' > .overflow-y-auto{scrollbar-width:thin}',
      H + G + ' > .lk-body{display:flex;flex-direction:column;padding:10px 9px 12px 12px;gap:0}',
      H + G + ' > .lk-body > .lk-of{display:contents}',
      H + G + ' > .lk-body > .lk-of > *{order:20;flex:none;margin:8px 0 0 !important;display:none}',
      H + G + ' > .lk-body > .lk-of > [data-lkshow]{display:block}',
      H + G + ' > .lk-body > .lk-of > [data-lkshow="tool"]{order:4}',
      /* the app's Transform section repeats what is above it, bar one: Width */
      H + G + ' > .lk-body > .lk-of > :first-child > .space-y-2 > *:not(:nth-child(3)){display:none}',
      H + '#root .glass input[type="range"]:not(.lk-r)::-webkit-slider-thumb{background:var(--k-hot)}',
      '.lk-q{order:1;display:flex;flex-direction:column;gap:9px;font:500 15px/1 Inter,system-ui,sans-serif;color:var(--k-tx)}',
      '.lk-q .lk-row{display:grid;grid-template-columns:76px minmax(0,1fr) 60px;align-items:center;gap:10px;min-height:30px;padding:0 6px}',
      '.lk-q .lk-row.two{grid-template-columns:76px 1fr 1fr;gap:10px}',
      H + '.lk-q .lk-n{display:flex;align-items:center;gap:8px;height:31px;box-sizing:border-box;border:1px solid var(--k-line2);border-radius:7px;background:var(--k-box);padding:0 9px;min-width:0}',
      H + '.lk-q .lk-n i{font-style:normal}',
      H + '.lk-q .lk-n input{all:unset;width:100%;min-width:0;font:500 15px/1 Inter,system-ui,sans-serif;color:var(--k-tx)}',
      H + '.lk-q .lk-n.c{padding:0 4px}' + H + '.lk-q .lk-n.c input{text-align:center}',
      H + '.lk-q .lk-n:focus-within{border-color:var(--k-hot)}',
      '.lk-q .lk-b2{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 4px 0 6px}',
      H + '.lk-q .lk-b2 button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:9px;height:34px;border:1px solid var(--k-line2);border-radius:7px;font:500 15px/1 Inter,system-ui,sans-serif;white-space:nowrap}',
      H + '.lk-q button:hover{background:var(--k-hov) !important}',
      '.lk-q .lk-b2 svg{width:20px;height:20px}',
      '.lk-q .lk-t4{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--k-line2);padding-top:9px}',
      H + '.lk-q .lk-t4 button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;height:55px;border-radius:8px;font:500 14px/1 Inter,system-ui,sans-serif}',
      H + '.lk-q .lk-t4 button.on{background:var(--k-soft) !important;color:#fff}',
      '.lk-q .lk-t4 svg{width:25px;height:25px}',
      H + '.lk-acc{all:unset;box-sizing:border-box;cursor:pointer;flex:none;display:flex;align-items:center;justify-content:space-between;height:44px;margin-top:9px;padding:0 13px 0 15px;border:1px solid var(--k-line);border-radius:8px;background:var(--k-box);font:500 17px/1 Inter,system-ui,sans-serif;color:var(--k-tx)}',
      H + '.lk-acc:hover{border-color:var(--k-hot)}.lk-acc svg{width:20px;height:20px;transition:transform .15s}.lk-acc[aria-expanded="true"] svg{transform:rotate(180deg)}',
      H + '.lk-an{order:5}' + H + '.lk-anb{order:6}' + H + '.lk-more{order:19}',
      H + '.lk-more{height:28px;margin-top:6px;font-size:14px;color:var(--k-dim)}',
      '.lk-anb{display:grid;grid-template-columns:1fr 1fr;gap:7px;padding-top:8px}.lk-anb[hidden]{display:none}',
      H + '.lk-anb button{all:unset;box-sizing:border-box;cursor:pointer;min-height:36px;padding:5px 8px;display:flex;align-items:center;justify-content:center;text-align:center;border:1px solid var(--k-line2);border-radius:8px;font:500 13.500px/1.200 Inter,system-ui,sans-serif;color:var(--k-tx)}',
      H + '.lk-anb button:hover{border-color:var(--k-hot)}' + H + '.lk-anb button.w{grid-column:1/-1}',
      '@media (max-height:860px){.lk-q{gap:5px}' + H + '.lk-q .lk-t4 button{height:48px;gap:5px}.lk-foot{height:52px}}',

      /* ---- timeline ------------------------------------------------------ */
      H + '#nc-tl-bar,' + H + '#nc-tl-bar + div,' + H + TL + ' > .lk-old{display:none !important}',
      '.lk-tb{order:-1;flex:none;height:55px;display:flex;align-items:center;gap:clamp(4px,1vw,18px);padding:0 24px 0 16px;border-bottom:1px solid var(--k-line)}',
      H + '.lk-tb button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:11px;height:36px;padding:0 clamp(6px,1vw,20px);border-radius:8px;color:var(--k-tx);font:500 17px/1 Inter,system-ui,sans-serif;white-space:nowrap}',
      '.lk-tb button svg{width:24px;height:24px;flex:none}',
      H + '.lk-tb button:hover:not(:disabled){background:var(--k-hov)}',
      H + '.lk-tb button:disabled{opacity:.38;cursor:default}',
      H + '.lk-tb .lk-tln{background:var(--k-soft) !important;color:#fff;font-weight:600;padding:0 14px 0 20px;max-width:230px}',
      H + '.lk-tb .lk-tln span{overflow:hidden;text-overflow:ellipsis;line-height:1.300}.lk-tb .lk-tln svg{width:19px;height:19px}',
      H + '.lk-tb .lk-tla{background:var(--k-line);width:33px;height:32px;padding:0;margin-left:10px}',
      '.lk-tb hr{border:0;width:1px;height:30px;background:var(--k-line2);margin:0;flex:none}',
      '.lk-tb .lk-sp{flex:1}',
      /* the text and 3D settings, which cover this card while such a clip is selected */
      H + 'body .ncin{background:var(--k-card) !important;border:1px solid var(--k-line) !important;border-radius:11px}',
      H + 'body .ncin input[type="range"]::-webkit-slider-thumb{background:var(--k-hot)}' + H + 'body .ncin input[type="range"]{accent-color:var(--k-hot)}',
      /* a full-size screen: the same places as in the drawing this was made from */
      '@media (min-width:1561px){' + H + hd + ' > a:first-child{padding-left:7px}' + H + '.lk-tb .lk-tln{min-width:159px}' + H + '.lk-tb .lk-tla{margin-left:12px}' +
        [255, 193, 218, 175, 187, 178, 228, 227].map(function (w, i) { return H + '.lk-strip button:nth-child(' + (i + 1) + '){flex:' + w + ' 1 0;min-width:max-content}'; }).join('') + '}',
      H + '.lk-tb .lk-snap svg{box-sizing:border-box;padding:3px;border-radius:6px;width:27px;height:27px}',
      H + '.lk-tb .lk-snap.on svg{background:var(--k-soft);color:#E9D5FF}',
      '.lk-zoom{display:flex;align-items:center;gap:8px}',
      H + '.lk-zoom button{padding:0;width:34px}' + H + '.lk-zoom input{width:clamp(90px,11.300vw,190px)}',
      /* heads */
      H + TL + ' .w-44{width:217px;background:none !important;border-right:1px solid var(--k-line);display:flex;flex-direction:column;padding-left:5px}',
      H + TL + ' .w-44 > *{flex:none}',
      H + TL + ' .w-44 > .h-8{order:-9;height:55px;background:var(--k-card) !important;border-color:var(--k-line)}',
      H + TL + ' .w-44 > [data-lkt]{position:relative;gap:0;padding:0 0 0 21px;border-color:var(--k-line)}',
      H + TL + ' .w-44 > [data-lkt] > div:first-child{display:none}',
      H + TL + ' .w-44 > [data-lkt] > div:nth-child(2){flex:0 0 57px}',
      H + TL + ' .w-44 > [data-lkt] > div:nth-child(2) p{font-size:16px;color:var(--k-tx)}',
      H + TL + ' .w-44 > [data-lkt] > div:nth-child(3){gap:12px}',
      H + TL + ' .w-44 [data-lkt] button{width:34px;height:32px;color:var(--k-tx);display:flex;align-items:center;justify-content:center;border-radius:7px}',
      H + TL + ' .w-44 [data-lkt] button:hover{background:var(--k-hov)}',
      H + TL + ' .w-44 [data-lkt] button:nth-child(3){order:-2}' + H + TL + ' .w-44 [data-lkt] button:nth-child(2){order:-1}',
      H + TL + ' .w-44 [data-lkt] button:nth-child(4){position:absolute;left:0;width:22px;height:26px;opacity:0}',
      H + TL + ' .w-44 [data-lkt]:hover button:nth-child(4),' + H + TL + ' .w-44 [data-lkt] button:nth-child(4):focus-visible{opacity:1}',
      swap('[data-lkt] button:nth-child(1)', 'sound', 22), swap('[data-lkt] button:nth-child(2)', 'eye', 24), swap('[data-lkt] button:nth-child(3)', 'unlock', 22), swap('[data-lkt] button:nth-child(4)', 'bin', 15),
      H + '[data-lkt][data-muted] button:nth-child(1){color:#FF7A90 !important}' + H + '[data-lkt][data-muted] button:nth-child(1)::before{-webkit-mask-image:' + mask('mute') + ';mask-image:' + mask('mute') + '}',
      H + '[data-lkt][data-hidden] button:nth-child(2)::before{-webkit-mask-image:' + mask('eyeoff') + ';mask-image:' + mask('eyeoff') + '}',
      H + '[data-lkt][data-locked] button:nth-child(3){color:#FBBF24 !important}' + H + '[data-lkt][data-locked] button:nth-child(3)::before{-webkit-mask-image:' + mask('lock') + ';mask-image:' + mask('lock') + '}',
      /* rows: words on top, then pictures, then sound */
      H + '[data-lkt="text"]{order:-3;height:40px !important}' + H + '[data-lkt="video"]{order:0;height:46px !important}' + H + '[data-lkt="effect"]{order:-1;height:44px !important}' + H + '[data-lkt="audio"]{order:2;height:50px !important}',
      H + '.lk-rows{display:flex;flex-direction:column;min-height:100%}' + H + '.lk-rows > *{flex:none}',
      H + '.lk-rows > .nc-trlane{order:-5}' + H + '.lk-rows > .nc-fxlane:not(.nc-trlane){order:-4}',
      'html[data-ncstudio]:not([data-lktr]) .lk-rows > .nc-trlane,html[data-ncstudio]:not([data-lkfx]) .lk-rows > .nc-fxlane:not(.nc-trlane){display:none}',
      H + '.lk-rows > [data-lkt]{border-color:var(--k-line)}',
      /* ruler */
      H + TL + ' .sticky.h-8{height:55px;background:var(--k-card) !important;border-color:var(--k-line);backdrop-filter:none}',
      H + TL + ' .sticky.h-8::after{content:"";position:absolute;left:0;right:0;bottom:5px;height:12px;pointer-events:none;background:linear-gradient(90deg,var(--k-tx) 1px,transparent 1px) 0 0/var(--nctick,20px) 100%;opacity:.72}',
      H + TL + ' .sticky.h-8 > .flex{justify-content:flex-start;padding-top:9px;transform:translateX(-50%)}',
      H + TL + ' .sticky.h-8 > .flex:first-child{transform:none}',
      H + TL + ' .sticky.h-8 > .flex > div{display:none}',
      H + TL + ' .sticky.h-8 > .flex > span{margin:0;font:500 15px/1 Inter,system-ui,sans-serif;color:var(--k-tx);font-variant-numeric:tabular-nums}',
      /* playhead */
      H + '.lk-rows > .pointer-events-none.z-30{display:block}',
      H + '.lk-rows > .pointer-events-none.z-30 > div:first-child{position:sticky;top:36px;left:auto;width:18px;height:19px;margin:-19px 0 0 -8px;border:0;background:var(--k-hot);clip-path:polygon(12% 0,88% 0,100% 12%,100% 62%,50% 100%,0 62%,0 12%)}',
      H + '.lk-rows > .pointer-events-none.z-30 > div:last-child{width:3px;margin-left:-1px;background:var(--k-hot);box-shadow:none}',
      /* clips */
      H + '.lk-rows [data-kind]{top:5px;height:calc(100% - 10px) !important;border-radius:6px;box-shadow:none}',
      H + '.lk-rows [data-kind="text"]{background:#A657F2;border-color:#A657F2}',
      H + '.lk-rows [data-kind="text"] span{color:#fff;font:600 16px/1.200 Inter,system-ui,sans-serif}',
      H + '.lk-rows [data-kind="video"]{background:#1B2A4A var(--ncpic,none) 0 50%/220px auto repeat-x;border-color:var(--k-card)}',
      H + '.lk-rows [data-kind="video"][style*="--ncpic"] span{display:none}',
      H + '.lk-rows [data-kind="audio"]{background:var(--k-teal0);border-color:var(--k-teal0)}',
      H + '.lk-rows [data-kind="audio"] > .flex-1{padding:0 2px;height:100%}',
      H + '.lk-rows [data-kind="audio"] .nc-bars{background:var(--k-teal) !important;-webkit-mask:var(--lkwave) 0 50%/252px 100% repeat-x;mask:var(--lkwave) 0 50%/252px 100% repeat-x}',
      H + '.lk-rows [data-kind].ring-2{outline:3px solid #C98BFF;outline-offset:-2px;--tw-ring-shadow:0 0 #0000;--tw-ring-offset-shadow:0 0 #0000}',
      H + TL + ' .overflow-auto{scrollbar-width:thin;scrollbar-color:var(--k-line2) transparent}',

      /* tool windows open over the media library, not over the rail */
      H + ['.nctool-p', '.ncmv', '.nc3d', '.nccn', '.nclk', '.nced', '.nccap', '.ncdir', '.ncbeat', '.ncrf'].join(',' + H) + '{left:calc(var(--lk-rail) + 11px) !important;right:auto !important;top:var(--lk-top) !important;bottom:auto !important;max-height:calc(100vh - var(--lk-top) - 12px) !important}',
      H + '.ncfx-bar{bottom:calc(var(--lk-time) + 82px) !important}',
      'html[data-ncstudio]:not([data-lklib]) .ncfx-bar{display:none !important}',
      '}',
      /* menus */
      '.lk-menu{position:fixed;z-index:10060;min-width:190px;max-width:300px;max-height:60vh;overflow:auto;padding:6px;border:1px solid var(--k-line2);border-radius:11px;background:var(--k-card);box-shadow:0 18px 50px rgba(0,0,0,.5)}',
      'html .lk-menu button{all:unset;box-sizing:border-box;cursor:pointer;display:block;width:100%;padding:10px 12px;border-radius:7px;font:500 14px/1.250 Inter,system-ui,sans-serif;color:var(--k-tx)}',
      'html .lk-menu button:hover,html .lk-menu button:focus-visible{background:var(--k-hov)}',
      'html .lk-menu button.on{background:var(--k-soft);color:#fff}',
      '.lk-menu hr{border:0;height:1px;margin:5px 4px;background:var(--k-line2)}'
    ].join('\n');
    document.head.appendChild(s);
    /* one stretch of a wave, repeated */
    var up = '', dn = '', i;
    for (i = 0; i <= 126; i++) {
      var a = i / 126 * Math.PI * 2, v = (0.32 + 0.3 * Math.sin(a * 2 + 1) * Math.sin(a * 3) + 0.24 * Math.abs(Math.sin(a * 11))) * (i % 2 ? 1 : 0.35);
      v = Math.max(1.5, Math.min(46, Math.abs(v) * 62));
      up += (i ? 'L' : 'M') + i * 2 + ' ' + (50 - v).toFixed(1); dn = 'L' + i * 2 + ' ' + (50 + v).toFixed(1) + dn;
    }
    document.documentElement.style.setProperty('--lkwave', 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="252" height="100" viewBox="0 0 252 100" preserveAspectRatio="none"><path d="' + up + dn + 'Z"/></svg>') + '")');
  }

  /* ==========================================================================
     SMALL PARTS
     ========================================================================== */
  function div(cls, html) { var d = document.createElement('div'); d.className = cls; if (html) d.innerHTML = html; return d; }
  function menu(at, items) {
    var old = $('.lk-menu');
    if (old) { var same = old.__at === at; old.remove(); at.setAttribute('aria-expanded', 'false'); if (same) return; }
    var m = div('lk-menu'); m.__at = at; m.setAttribute('role', 'menu');
    items.forEach(function (it) {
      if (!it) { m.appendChild(document.createElement('hr')); return; }
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = it[0]; b.setAttribute('role', 'menuitem');
      if (it[2]) b.className = 'on';
      if (it[3]) b.setAttribute('translate', 'no');
      b.onclick = function () { shut(); it[1](); };
      m.appendChild(b);
    });
    document.body.appendChild(m);
    at.setAttribute('aria-expanded', 'true');
    var r = at.getBoundingClientRect(), b = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, innerWidth - b.width - 8)) + 'px';
    m.style.top = (r.bottom + 6 + b.height > innerHeight ? Math.max(8, r.top - 6 - b.height) : r.bottom + 6) + 'px';
    var f = $('button', m); if (f) f.focus({ preventScroll: true });
  }
  function shut() { var m = $('.lk-menu'); if (m) { m.__at.setAttribute('aria-expanded', 'false'); m.remove(); } }
  addEventListener('pointerdown', function (e) {
    var m = $('.lk-menu'); if (m && !m.contains(e.target) && !m.__at.contains(e.target)) shut();
    var bar = $('#ncbar.lk-open');
    if (bar && !bar.contains(e.target) && !(e.target.closest && e.target.closest('.lk-gear'))) settings(false);
  }, true);
  addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if ($('.lk-menu')) { var at = $('.lk-menu').__at; shut(); at.focus(); e.stopPropagation(); }
    else if ($('#ncbar.lk-open')) { settings(false); e.stopPropagation(); }
  }, true);
  function set(el, name, v) { if (v) { if (el.getAttribute(name) !== v) el.setAttribute(name, v); } else if (el.hasAttribute(name)) el.removeAttribute(name); }
  function put(el, v) { if (el.textContent !== v) el.textContent = v; }
  function fill(r) { r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min) * 100).toFixed(1) + '%'); }

  /* ==========================================================================
     THE TOOLS: which button is which, and its double
     ========================================================================== */
  function originals() {
    var nav = $('#root nav'), map = {};
    if (!nav) return map;
    var own = $$('button:not(.ncrail-i):not(.nctool-all)', nav);
    var keys = ['media', 'text', 'transitions', 'effects', 'emojis', 'stickers', 'photos', 'footage', 'audio', 'memes', 'sfx', 'voice', 'record'];
    if (own.length === 14) keys.splice(11, 0, 'ai');
    if (own.length === keys.length) own.forEach(function (b, i) { map[keys[i]] = b; });
    var add = { '.nced-btn': 'edits', '.nclk-btn': 'looks', '.nccap-btn': 'captions', '.ncdir-btn': 'director', '.ncfloat-btn': 'window', '.nc3d-btn': 'model', '.ncmv-btn': 'moves', '.nccn-btn': 'cinema' };
    $$('button.ncrail-i', nav).forEach(function (b) { var k = add[b.getAttribute('data-ncrail')]; if (k) map[k] = b; });
    var all = $('.nctool-all', nav); if (all) map.all = all;
    return map;
  }
  function seen(q) { var e = q && $(q); return !!(e && getComputedStyle(e).display !== 'none' && e.getClientRects().length); }
  function lit(k, el) {
    if (k === 'effects' || k === 'transitions') {
      var lib = $('.nctr'); if (!lib) return false;
      try { var tab = window.NC_TRANS_UI && NC_TRANS_UI.tab && NC_TRANS_UI.tab(); if (tab) return tab === k; } catch (e) {}
      return lastLib === k;
    }
    if (OPENS[k]) return seen(OPENS[k]);
    return /bg-brand-500/.test(el.className);
  }
  var lastLib = '';
  function double(host, keys, map) {
    keys.forEach(function (k, at) {
      var el = map[k], b = $('[data-k="' + k + '"]', host);
      if (!el) { if (b) b.hidden = true, b.style.setProperty('display', 'none', 'important'); return; }
      set(el, 'data-lk', 'moved'); set(el, 'data-lkk', k);
      if (!b) {
        b = document.createElement('button');
        b.type = 'button'; b.setAttribute('data-k', k);
        b.innerHTML = svg(k) + '<span translate="no"></span>';
        b.onclick = function () {
          var o = originals()[k]; if (!o) return;
          if (k === 'effects' || k === 'transitions') lastLib = k;
          o.click(); soon(); setTimeout(soon, 160);
        };
        /* some arrive later than others: in the picture's order all the same */
        var after = keys.slice(at + 1).map(function (x) { return $('[data-k="' + x + '"]', host); }).filter(Boolean)[0];
        host.insertBefore(b, after || null);
      }
      if (b.hidden) { b.hidden = false; b.style.removeProperty('display'); }
      if (el.style.display === 'none') b.style.setProperty('display', 'none', 'important');
      var words = $$('span', el).filter(function (s) { return s.textContent.trim(); })[0] || el, name = words.textContent.trim();
      put($('span', b), name);
      var tip = el.title || name; if (b.title !== tip) b.title = tip;
      if (b.getAttribute('aria-label') !== name) b.setAttribute('aria-label', name);
      b.classList.toggle('on', lit(k, el));
    });
  }

  /* ==========================================================================
     THE PARTS, each made when its place exists and again if React drops it
     ========================================================================== */
  function header() {
    var h = $(SHELL + ' > header'); if (!h) return;
    [].forEach.call(h.children, function (c) {
      if (c.__lk || c.tagName !== 'DIV') return;
      var b = $$('button', c);
      if (c.classList.contains('ml-auto') || c.classList.contains('lk-hd')) { c.__lk = 1; return; }
      if (/font-mono/.test(c.className)) c.classList.add('lk-move');
      else if (b.length === 2) c.classList.add('lk-mode');
      else if (b.length === 3 && $('.rounded-full', c)) c.classList.add('lk-move');
      else if (b.length === 3) c.classList.add('lk-hist');
      else return;
      c.__lk = 1;
    });
    if (!$('.lk-hd', h)) {
      var d = div('lk lk-hd', '<button type="button" class="lk-ask">' + svg('spark') + '<span>Ask Nova</span></button><button type="button" class="lk-gear" title="Settings" aria-label="Settings" aria-expanded="false">' + svg('gear') + '</button>');
      $('.lk-ask', d).onclick = function (e) { e.stopPropagation(); askNova(); };
      $('.lk-gear', d).onclick = function () { if ($('#ncbar')) settings(!$('#ncbar.lk-open')); else framed(this); };
      h.appendChild(d);
    }
  }
  /* INSIDE STUDIO the editor is a page in a frame: it has no site bar, and
     nova-ask.js stands down there because the page around it does the asking.
     So the buttons that press something in the bar go to that page instead. */
  function askNova() {
    var b = $('#ncaskbtn'), out = null;
    if (b) { b.click(); return; }
    try { out = window.NC_EMBED && window.parent.NC_ASK; } catch (e) {}
    if (out && out.open) out.open();
    else if (window.toast) window.toast('The assistant has not loaded on this page.');
  }
  function setup() { var b = $$(SHELL + ' > header > div.ml-auto > button'); b = b[b.length - 2]; if (b) b.click(); }
  function helpMe() {
    var b = $('#nchq-btn') || $('#ncguidebtn');
    if (b) b.click(); else if (window.NC_HELP) window.NC_HELP.open();
  }
  function framed(at) { menu(at, [['Project settings', setup], ['Help with this page', helpMe]]); }
  /* THE GEAR. The site's own bar (menu, Photo editor, theme, language) has no
     place in the picture and must still be reachable, so the gear opens it as
     a menu, with the project settings, Help and the coins. */
  function settings(on) {
    var bar = $('#ncbar'); if (!bar) return;
    if (on && !$('.lk-setx', bar)) {
      var x = div('lk lk-setx', '<button type="button" class="p">Project settings</button><button type="button" class="h">Help with this page</button><div class="lk-coin" translate="no"></div>');
      $('.p', x).onclick = function () { settings(false); setup(); };
      $('.h', x).onclick = function () { settings(false); helpMe(); };
      bar.appendChild(x);
    }
    var pts = $('#ncpts'), coin = $('.lk-coin', bar);
    if (coin) coin.textContent = pts ? pts.textContent : '';
    bar.classList.toggle('lk-open', !!on);
    var g = $('.lk-gear'); if (g) g.setAttribute('aria-expanded', on ? 'true' : 'false');
  }

  function rails() {
    var shell = $(SHELL), main = $(MAIN), map = originals();
    if (!shell || !main) return;
    var strip = $('.lk-strip', shell), right = $('.lk-right', main);
    if (!strip) { strip = div('lk lk-strip'); strip.setAttribute('role', 'toolbar'); shell.appendChild(strip); }
    if (!right) { right = div('lk lk-right'); main.appendChild(right); }
    double(strip, STRIP, map); double(right, RIGHT, map);
    var nav = $('#root nav');
    if (nav) {
      LEFTS.forEach(function (k) { if (map[k]) { set(map[k], 'data-lk', 'left'); set(map[k], 'data-lkk', k); } });
      /* buttons nobody could name stay on the rail rather than disappear */
      $$('button', nav).forEach(function (b) { if (!b.hasAttribute('data-lkk')) set(b, 'data-lk', map.media ? 'moved' : 'left'); });
    }
    set(document.documentElement, 'data-lklib', $('.nctr') ? '1' : '');
  }

  var VIEW = 'nc_media_view';
  function media() {
    var pick = $(LEFT + ' input[webkitdirectory]'), box = pick && pick.parentElement;
    if (!box) return;
    if (!box.classList.contains('lk-med')) {
      box.classList.add('lk-med');
      try { box.setAttribute('data-view', localStorage.getItem(VIEW) || 'mid'); } catch (e) {}
    }
    var top = box.firstElementChild;
    if (!$('.lk-find-b', top)) {
      var f = document.createElement('button');
      f.type = 'button'; f.className = 'lk lk-ib lk-find-b'; f.title = 'Search media'; f.setAttribute('aria-label', 'Search media'); f.innerHTML = svg('search');
      f.onclick = function () {
        var on = box.classList.toggle('lk-find'), i = $('input[placeholder]', box);
        if (on && i) i.focus();
      };
      top.appendChild(f);
    }
    if (!$('.lk-mr', box)) {
      var r = div('lk lk-mr', '<button type="button" class="lk-ib a" title="Which files to show" aria-label="Which files to show">' + svg('folder') + '</button><button type="button" class="lk-ib b" title="Size of the pictures" aria-label="Size of the pictures">' + svg('all') + svg('down') + '</button>');
      $('.a', r).onclick = function () {
        var now = box.getAttribute('data-show') || '';
        menu(this, [['All files', ''], ['Videos', 'video'], ['Pictures', 'image'], ['Sound', 'audio']].map(function (o) {
          return [o[0], function () { set(box, 'data-show', o[1]); }, now === o[1]];
        }));
      };
      $('.b', r).onclick = function () {
        var now = box.getAttribute('data-view') || 'mid';
        menu(this, [['Large', 'big'], ['Medium', 'mid'], ['Small', 'small']].map(function (o) {
          return [o[0], function () { box.setAttribute('data-view', o[1]); try { localStorage.setItem(VIEW, o[1]); } catch (e) {} }, now === o[1]];
        }));
      };
      box.appendChild(r);
    }
  }

  function mmss(t) { t = Math.max(0, Math.floor(t + 1e-6)); var m = Math.floor(t / 60), s = t % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  var VOL = 'nc_preview_volume';
  try { var v0 = parseFloat(localStorage.getItem(VOL)); if (v0 >= 0 && v0 <= 1) window.__ncVol = v0; } catch (e) {}
  function moveBtn(i) { return $(SHELL + ' > header > .lk-move button:nth-child(' + i + ')'); }
  function foot() {
    var p = $(PREV); if (!p || $('.lk-foot', p)) return;
    var f = div('lk lk-foot',
      '<div class="lk-time" translate="no"></div>' +
      '<div class="lk-go"><button type="button" title="Jump to start" aria-label="Jump to start">' + svg('prev') + '</button>' +
      '<button type="button" class="lk-play" title="Play/Pause (Space)" aria-label="Play/Pause (Space)"></button>' +
      '<button type="button" title="Jump to end" aria-label="Jump to end">' + svg('next') + '</button></div>' +
      '<div class="lk-vol"><button type="button" class="lk-ib" title="Toggle mute" aria-label="Toggle mute"></button><input class="lk-r" type="range" min="0" max="100" step="1" aria-label="Volume of the preview" title="Volume of the preview"></div>');
    $$('.lk-go button', f).forEach(function (b, i) { b.onclick = function () { var o = moveBtn(i + 1); if (o) o.click(); }; });
    $('.lk-vol button', f).onclick = function () { var o = $(PREV + ' > div:first-child button'); if (o) o.click(); soon(); };
    var r = $('.lk-vol input', f);
    r.value = window.__ncVol >= 0 ? Math.round(window.__ncVol * 100) : 100; fill(r);
    r.oninput = function () {
      window.__ncVol = r.value / 100; fill(r);
      if (window.__muted && r.value > 0) $('.lk-vol button', f).click();
      try { localStorage.setItem(VOL, String(window.__ncVol)); } catch (e) {}
      soon();
    };
    p.appendChild(f);
  }

  /* ---- clip settings ------------------------------------------------------ */
  var clean = { positionX: 0, positionY: 0, scale: 1, stretchX: 1, rotation: 0, opacity: 1, flipH: false, flipV: false, cornerRadius: 0 };
  function sel() { var s = st(); return s.clips.filter(function (c) { return c.id === s.selectedClipId; })[0] || null; }
  var pushed = 0;
  function change(part, quiet) {
    var c = sel(); if (!c) return;
    var now = Date.now();
    if (!quiet || now - pushed > 900) { try { st().pushHistory(); } catch (e) {} }
    pushed = now;
    st().updateClipTransform(c.id, part);
  }
  var tool = '', more = false;
  function quick() {
    var g = $(INSP + ' > .glass'); if (!g) return;
    if (!$('.lk-cst', g)) g.appendChild(div('lk lk-cst', 'Clip settings'));
    var tabs = $$(':scope > div', g).filter(function (d) { return d.children.length >= 4 && d.children[0].tagName === 'BUTTON'; })[0];
    if (tabs && !tabs.classList.contains('lk-tabs')) tabs.classList.add('lk-tabs');
    var body = $(':scope > .overflow-y-auto', g), on = !!body && st().rightPanelTab === 'properties' && !!sel();
    if (!body) return;
    body.classList.toggle('lk-body', on);
    var q = $('.lk-q', body);
    if (!on) { $$(':scope > .lk', body).forEach(function (e) { e.style.display = 'none'; }); return; }
    if (!q) { q = panel(body); }
    $$(':scope > .lk', body).forEach(function (e) { e.style.display = ''; });
    /* the app's own sections, unfolded one at a time or all together */
    var of = $$(':scope > div:not(.lk)', body)[0];
    if (of) {
      of.classList.add('lk-of');
      var want = tool === 'crop' ? 2 : tool === 'speed' ? 5 : -1;
      [].forEach.call(of.children, function (s, i) { set(s, 'data-lkshow', i === want ? 'tool' : more ? 'more' : ''); });
    }
    $$('.lk-t4 button', q).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-t') === tool); });
    var t = sel().transform;
    show(q, 's', Math.round(t.scale * 100) + '%', t.scale <= 1 ? t.scale * 50 : 50 + (t.scale - 1) / 4 * 50);
    show(q, 'o', Math.round(t.opacity * 100) + '%', t.opacity * 100);
    show(q, 'x', String(Math.round(t.positionX * 100))); show(q, 'y', String(Math.round(t.positionY * 100)));
    show(q, 'r', (Math.round(t.rotation * 10) / 10) + '°');
  }
  function show(q, k, txt, at) {
    var n = $('[data-n="' + k + '"]', q), r = $('[data-r="' + k + '"]', q);
    if (n && document.activeElement !== n && n.value !== txt) n.value = txt;
    if (r && document.activeElement !== r) { r.value = at; }
    if (r) fill(r);
  }
  function num(v) { v = parseFloat(String(v).replace(',', '.').replace(/[^\d.\-]/g, '')); return isFinite(v) ? v : null; }
  function lim(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var ANIM = [['Slow zoom in', 'zoomin'], ['Slow zoom out', 'zoomout'], ['Pop in', 'pop'], ['Shake', 'shake'], ['Fade in', 'fadein'], ['Fade out', 'fadeout']];
  function panel(body) {
    var q = div('lk lk-q',
      '<div class="lk-row"><span>Scale</span><input class="lk-r" data-r="s" type="range" min="5" max="100" step="0.5" aria-label="Scale"><label class="lk-n c"><input data-n="s" inputmode="decimal" aria-label="Scale"></label></div>' +
      '<div class="lk-row two"><span>Position</span><label class="lk-n"><i translate="no">X</i><input data-n="x" inputmode="decimal" aria-label="Position X"></label><label class="lk-n"><i translate="no">Y</i><input data-n="y" inputmode="decimal" aria-label="Position Y"></label></div>' +
      '<div class="lk-row two"><span>Rotation</span><label class="lk-n"><input data-n="r" inputmode="decimal" aria-label="Rotation"></label></div>' +
      '<div class="lk-row"><span>Opacity</span><input class="lk-r" data-r="o" type="range" min="0" max="100" step="1" aria-label="Opacity"><label class="lk-n c"><input data-n="o" inputmode="decimal" aria-label="Opacity"></label></div>' +
      '<div class="lk-b2"><button type="button" class="z">' + svg('reset') + '<span>Reset</span></button><button type="button" class="k">' + svg('key') + '<span>Keyframe</span></button></div>' +
      '<div class="lk-t4"><button type="button" data-t="crop">' + svg('crop') + '<span>Crop</span></button><button type="button" data-t="flip">' + svg('flip') + '<span>Flip</span></button><button type="button" data-t="rotate">' + svg('rotate') + '<span>Rotate</span></button><button type="button" data-t="speed">' + svg('speed') + '<span>Speed</span></button></div>');
    /* 100% is the middle of the scale bar, as in the picture: half a bar to
       shrink with, half a bar to grow to 500%. */
    $('[data-r="s"]', q).oninput = function () { var v = +this.value; change({ scale: v <= 50 ? Math.round(v * 2) / 100 : Math.round((1 + (v - 50) / 50 * 4) * 100) / 100 }, true); };
    $('[data-r="o"]', q).oninput = function () { change({ opacity: this.value / 100 }, true); };
    var typed = {
      s: function (v) { change({ scale: lim(v / 100, .1, 5) }); }, o: function (v) { change({ opacity: lim(v / 100, 0, 1) }); },
      x: function (v) { change({ positionX: lim(v, -500, 500) / 100 }); }, y: function (v) { change({ positionY: lim(v, -500, 500) / 100 }); },
      r: function (v) { change({ rotation: lim(v, -360, 360) }); }
    };
    $$('[data-n]', q).forEach(function (n) {
      var was = '';
      n.onfocus = function () { was = n.value; n.select(); };
      n.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Enter') n.blur(); if (e.key === 'Escape') { n.value = was; n.blur(); } };
      n.onblur = function () { var v = num(n.value); if (n.value !== was && v !== null) typed[n.getAttribute('data-n')](v); setTimeout(quick, 0); };
    });
    $('.z', q).onclick = function () {
      var t = {}; for (var k in clean) t[k] = clean[k];
      t.crop = { top: 0, right: 0, bottom: 0, left: 0 }; change(t);
    };
    $('.k', q).onclick = function () { st().setRightPanelTab('keyframes'); };
    $$('.lk-t4 button', q).forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-t'), t = sel() && sel().transform; if (!t) return;
        if (k === 'flip') { change({ flipH: !t.flipH }); return; }
        if (k === 'rotate') { var r = t.rotation + 90; change({ rotation: r > 180 ? r - 360 : r }); return; }
        tool = tool === k ? '' : k; quick();
        var s = tool && $('[data-lkshow="tool"]', body); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' });
      };
    });
    function acc(cls, name) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lk lk-acc ' + cls; b.setAttribute('aria-expanded', 'false'); b.innerHTML = '<span>' + name + '</span>' + svg('down');
      return b;
    }
    var an = acc('lk-an', 'Animation'), box = div('lk lk-anb'), mo = acc('lk-more', 'More settings');
    box.hidden = true;
    ANIM.forEach(function (a) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = a[0];
      b.onclick = function () { if (window.NC_MOVES) NC_MOVES.run(a[1]); }; box.appendChild(b);
    });
    var allb = document.createElement('button'); allb.type = 'button'; allb.className = 'w'; allb.textContent = 'All moves';
    allb.onclick = function () { var b = $('.lk-right [data-k="moves"]'); if (b) b.click(); }; box.appendChild(allb);
    an.onclick = function () { box.hidden = !box.hidden; an.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) box.scrollIntoView({ block: 'nearest' }); };
    mo.setAttribute('aria-expanded', String(more));
    mo.onclick = function () { more = !more; mo.setAttribute('aria-expanded', String(more)); quick(); if (more) mo.scrollIntoView({ block: 'start' }); };
    [q, an, box, mo].forEach(function (e) { body.appendChild(e); });
    return q;
  }

  /* ---- timeline ----------------------------------------------------------- */
  function oldBar(t) {
    var r = $('input[aria-label="Timeline zoom"],input[type="range"]:not(.lk-r)', t);
    while (r && r.parentElement !== t) r = r.parentElement;
    return r;
  }
  function cut(i) { return $$(SHELL + ' > header > div.ml-auto > button')[i]; }
  function timeline() {
    var t = $(TIME + ' > .flex-col'); if (!t) return;
    var old = oldBar(t); if (old && !old.classList.contains('lk-old')) old.classList.add('lk-old');
    var bar = $('.lk-tb', t);
    if (!bar) {
      bar = div('lk lk-tb',
        '<button type="button" class="lk-tln" title="Timelines" aria-haspopup="menu" aria-expanded="false"><span translate="no"></span>' + svg('down') + '</button>' +
        '<button type="button" class="lk-tla" title="New timeline" aria-label="New timeline">' + svg('plus') + '</button>' +
        '<span class="lk-sp"></span><hr><span class="lk-sp"></span>' +
        '<button type="button" class="c">' + svg('split') + '<span>Split</span></button><span class="lk-sp"></span>' +
        '<button type="button" class="c">' + svg('dup') + '<span>Duplicate</span></button><span class="lk-sp"></span>' +
        '<button type="button" class="c">' + svg('bin') + '<span>Delete</span></button><span class="lk-sp"></span><hr><span class="lk-sp"></span>' +
        '<button type="button" class="lk-snap" aria-pressed="true">' + svg('snap') + '<span>Snap</span></button><span class="lk-sp"></span>' +
        '<button type="button" class="lk-beat">' + svg('sfx') + '<span>Beats</span></button><span class="lk-sp"></span><hr><span class="lk-sp"></span>' +
        '<div class="lk-zoom"><button type="button" title="Zoom out" aria-label="Zoom out">' + svg('minus') + '</button><input class="lk-r" type="range" min="0" max="100" step="0.5" aria-label="Timeline zoom"><button type="button" title="Zoom in" aria-label="Zoom in">' + svg('plus') + '</button></div>');
      $$('.c', bar).forEach(function (b, i) { b.title = ['Split (S)', 'Duplicate', 'Delete (Del)'][i]; b.onclick = function () { var o = cut(i); if (o) o.click(); }; });
      $('.lk-snap', bar).onclick = function () { var o = snapBtn(t); if (o) o.click(); setTimeout(soon, 30); };
      $('.lk-beat', bar).onclick = function () { var o = $('.ncbeat-tl'); if (o) o.click(); };
      $('.lk-tla', bar).onclick = function () { if (window.NC_TIMELINES) NC_TIMELINES.create(); soon(); };
      $('.lk-tln', bar).onclick = function () {
        var T = window.NC_TIMELINES; if (!T) return;
        var now = active(), list = T.list();
        menu(this, list.map(function (x) { return [x.name, function () { T.switchTo(x.id); soon(); }, x.id === now, true]; }).concat([
          null, ['Rename this timeline', function () { T.rename(now); soon(); }]], list.length > 1 ? [['Delete this timeline', function () { T.remove(now); soon(); }]] : []));
      };
      var z = $$('.lk-zoom button', bar), r = $('.lk-zoom input', bar);
      z[0].onclick = function () { st().zoomOut(); }; z[1].onclick = function () { st().zoomIn(); };
      /* 8 to 400 pixels a second, evenly by feel: each step multiplies */
      r.oninput = function () { st().setZoom(8 * Math.pow(50, r.value / 100)); };
      t.appendChild(bar);
    }
    var tl = window.NC_TIMELINES && NC_TIMELINES.list(), id = active(), name = 'Timeline 1';
    (tl || []).forEach(function (x) { if (x.id === id) name = x.name; });
    put($('.lk-tln span', bar), name);
    $$('.c', bar).forEach(function (b, i) { var o = cut(i); b.disabled = !o || o.disabled; });
    var sn = snapBtn(t), sOn = !!sn && /text-brand-300/.test(sn.className);
    $('.lk-snap', bar).classList.toggle('on', sOn); set($('.lk-snap', bar), 'aria-pressed', String(sOn));
    var zr = $('.lk-zoom input', bar);
    if (document.activeElement !== zr) zr.value = Math.log(st().pixelsPerSecond / 8) / Math.log(50) * 100;
    fill(zr);
    tracks(t);
  }
  function active() { var a = $('#nc-tl-bar .nc-tl-tab.on'); return a ? a.getAttribute('data-tl') : ''; }
  function snapBtn(t) { return $$('.lk-old button', t).filter(function (b) { return en(b) === 'Snap'; })[0]; }
  function tracks(t) {
    var heads = $('.w-44', t), pane = heads && heads.nextElementSibling, list = st().tracks;
    if (!pane) return;
    var rows = pane.children[1]; if (!rows) return;
    rows.classList.add('lk-rows');
    var a = [].slice.call(heads.children, 1), b = [].filter.call(rows.children, function (c) { return /\bborder-b\b/.test(c.className) && !/nc-fxlane/.test(c.className); });
    [a, b].forEach(function (set2) {
      if (set2.length !== list.length) return;
      set2.forEach(function (el, i) {
        var k = list[i];
        set(el, 'data-lkt', k.kind); set(el, 'data-muted', k.muted ? '1' : ''); set(el, 'data-hidden', k.hidden ? '1' : ''); set(el, 'data-locked', k.locked ? '1' : '');
      });
    });
    lanes(rows);
  }
  /* The effects row and the transitions row are there when there is something
     on them, or something to drop on them: the library is open. */
  function lanes(rows) {
    var root = document.documentElement, lib = !!$('.nctr');
    var fx = lib, tr = lib;
    try { fx = fx || NC_FX_BARS.list().length > 0; } catch (e) {}
    tr = tr || st().clips.some(function (c) { return c.transitionIn || c.transitionOut; });
    set(root, 'data-lkfx', fx ? '1' : ''); set(root, 'data-lktr', tr ? '1' : '');
    /* The empty space above the track names is as tall as these rows, and
       editor-fx-bars.js sets it when this list changes. When it is wrong (they
       were shown or hidden a moment ago), a change here makes it measure again. */
    if (!rows) return;
    var tall = 0, top = $('.w-44 > :first-child', rows.parentElement.parentElement);
    $$('.nc-fxlane', rows).forEach(function (r) { tall += r.offsetHeight; });
    if (top && Math.abs((parseFloat(top.style.marginBottom) || 0) - tall) > 1) rows.removeChild(rows.appendChild(document.createComment('')));
  }

  /* ==========================================================================
     KEEPING UP
     ========================================================================== */
  var big = window.matchMedia(WIDE), waiting = 0, lastKey = '';
  function all() {
    waiting = 0;
    if (!big.matches || !store() || !$(SHELL)) return;
    try { header(); rails(); media(); foot(); timeline(); quick(); fast(true); } catch (e) { console.warn('[NovaClip] layout', e); }
  }
  function soon() { if (!waiting) waiting = requestAnimationFrame(all); }
  var lastTime = '', lastPlay = null, mark = null;
  /* What changes while the film plays, and nothing else. */
  function fast(force) {
    if (!big.matches) return;
    var f = $('.lk-foot'); if (!f) return;
    var s = st(), len = 0;
    for (var i = 0; i < s.clips.length; i++) len = Math.max(len, s.clips[i].start + s.clips[i].duration);
    var t = mmss(s.playhead) + ' / ' + mmss(len);
    if (force || t !== lastTime) { lastTime = t; put($('.lk-time', f), t); }
    if (force || s.isPlaying !== lastPlay) {
      var p = $('.lk-play', f);
      if (s.isPlaying !== lastPlay || !p.firstChild) p.innerHTML = svg(s.isPlaying ? 'pause' : 'play');
      lastPlay = s.isPlaying;
    }
    if (force) {
      var quiet = !!window.__muted || window.__ncVol === 0, m = $('.lk-vol button', f);
      set(document.documentElement, 'data-lkmute', window.__muted ? '1' : '');
      if (m.__q !== quiet) { m.__q = quiet; m.innerHTML = svg(quiet ? 'mute' : 'sound'); }
      var c = sel(), id = (c && c.assetId) || '';
      if (id !== mark) {
        mark = id;
        var r = $('#lk-mark') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'lk-mark' }));
        r.textContent = id ? '@media ' + WIDE + '{' + H + '.lk-med .grid > div[data-asset="' + String(id).replace(/["\\]/g, '') + '"] > .relative{outline:3px solid #C98BFF;outline-offset:0}}' : '';
      }
    }
  }

  function apply() {
    css();
    var r = document.documentElement;
    r.setAttribute('data-nclay', 'wide'); r.setAttribute('data-ncstudio', '1');
    try { localStorage.removeItem('nc_editor_layout'); } catch (e) {}   /* the choice there used to be */
  }
  apply();

  function boot() {
    var tries = 0, t = setInterval(function () {
      if (!store() || !$(SHELL)) { if (++tries > 240) clearInterval(t); return; }
      clearInterval(t);
      all();
      var was = st();
      store().subscribe(function () {
        var s = st();
        fast(false);
        if (s.clips !== was.clips || s.tracks !== was.tracks || s.selectedClipId !== was.selectedClipId || s.mode !== was.mode || s.pixelsPerSecond !== was.pixelsPerSecond ||
            s.rightPanelTab !== was.rightPanelTab || s.activePanel !== was.activePanel || s.assets !== was.assets) soon();
        was = s;
      });
      /* React and the other files redraw their parts on their own timetable.
         Changes made by this file settle in one extra look: every write above
         is skipped when there is nothing to change. */
      new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          var n = recs[i].target;
          if (n.closest && n.closest('.lk,.lk-rows,canvas')) { if (!(n.classList && n.classList.contains('lk-rows'))) continue; }
          soon(); return;
        }
      }).observe($('#root'), { childList: true, subtree: true });
      new MutationObserver(soon).observe(document.body, { childList: true });
      addEventListener('nc-lang', function () { setTimeout(soon, 60); });
      addEventListener('click', function () { setTimeout(soon, 80); }, true);
      setInterval(soon, 1500);
    }, 60);
    if (big.addEventListener) big.addEventListener('change', function () { settings(false); shut(); soon(); });

    /* TELL THE APP ITS PREVIEW CHANGED SIZE. The bundle works its canvas out
       from its container and only on `resize`: without this it keeps the size
       it had before the layout was in place. */
    var nudge = function () { try { window.dispatchEvent(new Event('resize')); } catch (e) {} };
    setTimeout(nudge, 350); setTimeout(nudge, 1200); setTimeout(nudge, 2600);
  }
  window.NC_LAYOUT = { apply: apply, refresh: soon };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}());
