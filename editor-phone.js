/* ============================================================================
   NOVACLIP EDITOR — THE PHONE LAYOUT
   ============================================================================
   The editor already had phone CSS: the panels stack, the page scrolls, the
   header wraps. That made it fit. It did not make it usable, and measured at
   390x844 the difference is obvious:

       the page is 1755px tall in an 844px window
       the header alone is 234px — four wrapped rows of icon buttons
       the order down the page is  tools (371) · preview (388) ·
       properties (231) · timeline (422)

   So the video is in the middle. Touch the timeline and the preview has
   scrolled off the top; look at the preview and the timeline is off the
   bottom. Editing is watching a change and judging it, and on a phone this
   layout never let anybody do both at once. On top of that sat a duplicate
   NovaClip wordmark, a floating clip-finder pill, and the Ask card opening
   itself three seconds in over the whole thing.

   WHAT THIS DOES

   1. The preview sticks to the top of the screen. Everything else scrolls
      under it, so the picture is always there.
   2. The order becomes preview · timeline · properties · tools. The timeline
      is what a thumb touches most, so it goes directly under the picture;
      the media library is where a project starts and is rarely needed again,
      so it goes last.
   3. The header loses its duplicate wordmark and its Simple/Complex toggle
      and comes down to two rows of 44px from four of 58.
   4. The fourteen-tab rail turns from a 64px-wide column into a strip that
      scrolls sideways, which is both how a phone app does it and 64px of
      width given back to the panel.
   5. The floating clip finder goes. It is a 117px pill sitting on the
      timeline, and everything it does is in the Media tab's own search.

   HOW IT IS DONE, AND WHY THAT WAY

   All of it is CSS. The editor is a React app and moving its nodes between
   parents gets them re-inserted on the next render — so the re-ordering uses
   `display: contents` on the two wrapper divs instead, which drops their
   boxes and lets their children be ordered as one flex column. Nothing in
   the DOM is touched, nothing has to be re-applied after a render, and if
   the app's markup changes shape the worst case is that a rule stops
   matching rather than that the editor breaks.

   Goes with editor.html, which loads it. */
(function () {
  'use strict';

  /* 900px, the same breakpoint the editor's own phone block uses, because
     this layers on top of those rules rather than replacing them: loaded
     after, same specificity, so the later rule wins where they overlap. */
  var CSS = [
    /* A narrow window without a touchscreen (nova.js gives a finger 44px):
       the small ones were 24 to 28 pixels high, and still are on a desk. */
    '@media (max-width: 520px) {',
    '  :where(#root) button, #ncpj-btn, .ncframe-b, .ncbeat-tl, .ncar-btn, .nc-tl-add { min-height: 40px; min-width: 34px; }',
    '  #root button.ncframe-b { min-width: 40px; min-height: 40px !important; }',
    '}',
    '@media (max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',

    /* THERE IS NO PINNED PREVIEW HERE, AND THERE WAS FOR AN HOUR.

       The obvious answer to "the picture scrolls away" is position:sticky on
       the preview, and it works — but only once nothing between it and the
       viewport clips, and on this page three things do: #root, body and html
       all carry an overflow other than visible. Freeing them pins the
       preview and then does something far worse. The app's columns have a
       min-content width of about 634px, and with nothing clipping them a
       phone browser stops laying out at 390 and lays out at 634 instead,
       zooming the whole page out to fit. Measured at a 390px device:
       innerWidth 634, the site bar 634 wide, the project button at x=473.
       A pinned preview is not worth a zoomed-out editor.

       What the order below does instead is cheaper and holds: with the
       header down to 100px the preview occupies 208-461 and the timeline
       starts at 461, so on an 844px phone the picture and the first 380px
       of the timeline are both on screen with nothing scrolled at all —
       which is the case that was actually complained about. */

    /* ---- the header: three tight rows, not four loose ones -------------- */
    /* NOTHING HERE IS SELECTED BY POSITION, AND THE FIRST VERSION WAS.
       :nth-child(4) and :nth-child(8) were written off a measurement of the
       header, and the header has a child that is not in its markup —
       editor.html injects the project button into it. So the counts were out
       by one and the rules hid the project switcher and the transport: the
       play button, on a phone, where there is no spacebar. Each rule below
       says what the thing is instead. */
    /* A second NovaClip wordmark directly under the site bar's own, which
       already carries the way back and the menu. */
    '  #root > div > header > a:first-child { display: none; }',
    /* The name field and the project button are the same name twice. The
       button keeps it — it also opens the project list, where renaming is. */
    '  #root > div > header > input { display: none; }',
    /* Simple vs Complex changes one tab out of fourteen; 180px of a 390px
       row for that. It stays on a laptop, where the row is free. */
    '  #root > div > header > div:has(> :is(button[title^="Simple mode"],button[data-en-title^="Simple mode"])) { display: none; }',
    /* 00:00:00:00/00:00:00:00 — 218px to say what the playhead already shows. */
    '  #root > div > header > div[class*="font-mono"] { display: none; }',
    '  #root > div > header {',
    '    padding: 6px 8px; gap: 6px; row-gap: 6px;',
    '  }',
    /* THE PROJECT BUTTON WAS OFF THE SIDE OF THE SCREEN, AND WAS BEFORE ANY
       OF THIS. It is fixed-positioned and moved to the body, and its left
       comes from script rather than from the phone rule in editor.html, so
       an inline style beat that rule: measured at 390px wide, its left edge
       was at x=473 — eighty-three pixels past the right of the screen. The
       name of the project and the way into the project list, both simply
       gone on a phone. !important because the thing being overridden is an
       inline style. */
    '  #ncpj-btn {',
    '    left: auto !important; right: 8px !important; top: 58px !important;',
    '    transform: none !important; max-width: 54vw !important;',
    '  }',

    /* ---- the order down the page --------------------------------------- */
    /* Two wrappers lose their boxes so that the preview, the timeline, the
       properties panel and the tool panel become children of one column and
       can be put in the order a thumb wants them. */
    '  #root > div > div.flex-1 > .flex-col,',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 { display: contents; }',

    /* 1 · the preview, first */
    /* The Editor/Photo switch floats at y63 over the top of the header, so
       it shrinks a little and moves up out of the way. */
    '  #ncpairtabs { top: 56px !important; transform: scale(.86); transform-origin: left top; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child {',
    '    order: 1;',
    '    height: 30vh !important; min-height: 180px !important; max-height: 42vh;',
    '    width: 100% !important; flex: 0 0 auto;',
    '  }',
    /* 2 · the timeline */
    '  #root > div > div.flex-1 > .flex-col > .shrink-0 {',
    '    order: 2; width: 100% !important; height: auto !important; min-height: 260px;',
    '  }',
    /* 3 · the properties panel.
       Named by what it is, not by its index. Written as :nth-child(2) it
       matched nothing — there is a drag handle between it and the preview —
       so it kept the default order of 0 and rendered ABOVE a preview that
       had been given order 1. The first screenful of the editor was
       "No clip selected". */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 {',
    '    order: 3; width: 100% !important; max-width: none !important;',
    '    height: auto !important; min-height: 220px;',
    '  }',
    /* and the handle itself, which resizes nothing once everything is a row */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > [class*="cursor-"] { display: none; }',
    /* 4 · the media library and the tool tabs */
    '  #root > div > div.flex-1 > div:first-child {',
    '    order: 4; height: auto; min-height: 0;',
    '  }',
    /* THE OPEN PANEL HAS A HEIGHT OF ITS OWN. The box above was 38% of the
       screen for the tabs AND the panel under them. There are twenty-three tabs
       now, four rows of them, 207 pixels: on a 640 pixel phone that left 34 for
       the panel, which is its title. */
    '  #root > div > div.flex-1 > div:first-child > .flex-row { height: auto; }',
    '  #root > div > div.flex-1 > div:first-child > .flex-row > :last-child {',
    '    flex: 0 0 auto; width: 100%; height: max(320px, 52vh); height: max(320px, 52dvh); min-height: 0;',
    '  }',

    /* ---- the tool tabs lie down ---------------------------------------- */
    '  #root > div > div.flex-1 > div:first-child > .flex-row { flex-direction: column; }',
    /* IT WRAPS, IT DOES NOT SCROLL SIDEWAYS. The first version was one row
       that scrolled, which is the usual phone answer and was wrong here: the
       sweep caught «Text» sitting at x=380 on a 360px screen, and a tab
       nobody can see is a tab nobody presses. Two rows of seven cost 39px
       and put all fourteen on the screen at once. */
    '  #root > div > div.flex-1 > div:first-child nav {',
    '    width: 100% !important; flex-direction: row; flex-wrap: wrap;',
    '    justify-content: flex-start; align-content: flex-start;',
    '    gap: 2px; padding: 4px 6px; overflow: visible;',
    '    border-right: 0; border-bottom: 1px solid rgba(255,255,255,.08);',
    '  }',
    '  #root > div > div.flex-1 > div:first-child nav > * { flex: 1 1 13%; }',
    '  #root > div > div.flex-1 > div:first-child nav button { min-width: 44px; }',

    /* ---- the timeline's own control row -------------------------------- */
    /* Zoom, Snap and the Video/Audio/Text filters are one unwrapped row.
       Measured at 360: «Text» starts at x=380, twenty pixels past the edge.
       This was true before any of this and simply never showed up, because
       the timeline used to be the fourth thing down the page and the sweep
       only reads what is on screen. Moving it up found it. */
    '  #nc-tl-bar + div, #root .flex.items-center.gap-2.border-b {',
    '    flex-wrap: wrap; row-gap: 4px;',
    '  }',

    /* ---- floating things that sit on the work -------------------------- */
    '  #nccf-launch { display: none !important; }',

    /* Captions, Beats and Reframe are three separately-written buttons that
       each pick their own left offset — 18px, 140px, 240px — which on a
       laptop is a tidy row and on a 390px phone is three blobs ending 46px
       from the edge, on top of whatever is under them. Thirds of the width
       makes them one bar, which is what they always were. */
    '  .nccap-btn, .ncbeat-btn, .ncrf-btn {',
    '    bottom: 8px !important; height: 38px; padding: 0 6px !important;',
    '    width: calc((100vw - 24px) / 3); text-align: center;',
    '    font-size: 12px !important; overflow: hidden; white-space: nowrap;',
    '  }',
    '  .nccap-btn { left: 8px !important; }',
    '  .ncbeat-btn { left: calc(8px + (100vw - 24px) / 3 + 4px) !important; }',
    '  .ncrf-btn { left: calc(8px + 2 * ((100vw - 24px) / 3 + 4px)) !important; }',
    /* and Help steps up a row rather than sitting on top of Reframe */
    '  #nchq-btn { bottom: 54px !important; right: 10px !important; height: 38px; }',
    /* the trial message steps up past both of them. It is already pointer-
       transparent, so this is about reading it, not about reaching it. */
    '  #nctrialbar { bottom: 102px !important; }',

    '}',

    /* ======================================================================
       A TABLET, OR A SMALL WINDOW, IS NOT A PHONE EITHER
       ======================================================================
       30vh for the picture is a phone's number: on a 390px-wide screen a
       taller box would only be empty, because the picture is as wide as the
       screen already. At 900x700 the same 30vh is a 210px box with a 56px
       title row in it, and the picture comes out 215 by 121 in a window
       with 900px of width to give it — smaller than on the phone. From
       600px wide the box grows with the window until the picture would be
       as wide as the screen, and no further. */
    '@media (min-width: 600px) and (max-width: 900px) and (min-height: 521px) {',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child {',
    '    height: clamp(240px, 46vh, 56.25vw) !important; max-height: none;',
    '  }',
    '}',

    /* ======================================================================
       THE PHONE HELD SIDEWAYS
       ======================================================================
       Everything above is a column, which is right for a screen taller than
       it is wide and wrong for one 390px tall. Measured at 844x390, which is
       an ordinary phone turned over: the site bar and two rows of header
       take 148px, the picture gets 180 and is drawn 161px wide in the
       middle of it, and the timeline starts at y=328 — sixty-two pixels of
       it on screen, none of them a track. Turning the phone is what people
       do to get a bigger picture, and it gave them a smaller one and took
       the timeline away.

       So sideways the two things that matter sit side by side and fill the
       height that is left: the picture on the left, the timeline on the
       right. The header becomes one row. Properties and the tools are the
       next screenful down, also side by side.

       The order of the header changes too, because one row of it is wider
       than the screen: the project, the transport, undo and the cutting
       tools and Export come first and are always on screen, and the
       Quick/Complex switch goes to the end of the row,
       a swipe away. */
    '@media (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  :root { --ncland-h: calc(100dvh - var(--nc-bar-h, 52px) - 49px); }',
    '  #root > div > header {',
    '    flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden;',
    '    padding: 4px 8px; gap: 6px; height: 49px; min-height: 49px;',
    '    scrollbar-width: none;',
    '  }',
    '  #root > div > header::-webkit-scrollbar { display: none; }',
    '  #root > div > header > * { flex-shrink: 0; }',
    '  #root > div > header > .ml-auto { margin-left: 0; }',
    '  #root > div > header > div:has(> :is(button[title^="Quick edit"],button[title^="Simple mode"],button[data-en-title^="Simple mode"],button[data-en-title^="Quick edit"])) { order: 20; }',
    '  #ncpj-btn { max-width: 104px !important; overflow: hidden; white-space: nowrap; }',
    '  #ncpj-btn #ncpj-now { overflow: hidden; text-overflow: ellipsis; }',

    '  #root > div > div.flex-1 { flex-direction: row; flex-wrap: wrap; align-content: flex-start; }',
    /* 1 · the picture */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child {',
    '    order: 1; width: 44% !important; flex: 0 0 44%;',
    '    height: var(--ncland-h) !important; min-height: 0 !important; max-height: none;',
    '  }',
    /* 2 · the timeline, scrolling inside its own box */
    '  #root > div > div.flex-1 > .flex-col > .shrink-0 {',
    '    order: 2; width: 56% !important; flex: 0 0 56%;',
    '    height: var(--ncland-h) !important; min-height: 0; overflow: hidden;',
    '  }',
    /* 3 and 4 · properties and tools, the next screenful */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 {',
    '    order: 3; width: 44% !important; flex: 0 0 44%;',
    '    height: calc(100dvh - var(--nc-bar-h, 52px)) !important; min-height: 0; overflow: auto;',
    '  }',
    '  #root > div > div.flex-1 > div:first-child {',
    '    order: 4; width: 56% !important; flex: 0 0 56%;',
    '    height: calc(100dvh - var(--nc-bar-h, 52px)); min-height: 0; overflow: auto;',
    '  }',
    /* The timeline's control row wrapped to three lines in a 470px column,
       which is 110px of a 290px timeline spent on zoom and Snap. One line,
       and it scrolls. */
    '  #nc-tl-bar + div, #root .flex.items-center.gap-2.border-b {',
    '    flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none;',
    '  }',
    '  #nc-tl-bar + div > *, #root .flex.items-center.gap-2.border-b > * { flex-shrink: 0; }',
    '  #nc-tl-bar + div::-webkit-scrollbar, #root .flex.items-center.gap-2.border-b::-webkit-scrollbar { display: none; }',
    /* The coins sit in the bottom corner of the editor so they are off the
       toolbar. Sideways the bottom corner IS the timeline; the bar has the
       room, so they go back up where every other page has them. Help comes
       down to the corner and gets smaller. */
    '  #ncpts { top: 12px !important; bottom: auto !important; }',
    '  #nchq-btn { bottom: 8px !important; right: 8px !important; transform: scale(.82); transform-origin: right bottom; }',
    /* The row that says PREVIEW is 56px of a 290px picture. */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div:first-child > div:first-child:has(button) {',
    '    height: 34px; min-height: 0; padding-top: 0; padding-bottom: 0;',
    '  }',
    '}',
    /* THE EXPORT WINDOW ON A PHONE. Measured at 360 x 640: the window was 744px tall, centred, so it began at
       y = -52 with its title and its close button above the screen, and nothing scrolled. Sideways the two
       buttons at the bottom were below the screen as well. Now the sheet scrolls as a whole, its title row and
       its button row stay in sight, the first screen asks two things (shape and quality) and the rest is behind
       one button, and the progress is the first thing in the window instead of the last. */
    '@media (max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  #root .fixed.inset-0.z-50 { align-items: flex-start; overflow-y: auto; padding: 8px 0; overscroll-behavior: contain; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong { max-width: 96vw; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:first-child { position: sticky; top: -8px; z-index: 3; padding: 10px 14px; background: #171a26; border-radius: 16px 16px 0 0; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:first-child .btn-icon { min-width: 44px; min-height: 44px; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto { max-height: none; overflow: visible; padding: 14px; display: flex; flex-direction: column; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto > .mb-5:has(> .space-y-2) { order: -2; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto > .mb-5 > .space-y-2 .h-1\\.5 { height: 16px; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto > .mb-5 > .space-y-2 .font-mono { font-size: 20px; font-weight: 700; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto > .mb-5 > .space-y-2 button { min-width: 44px; min-height: 44px; }',
    '  html:not(.ncx-adv) #root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto > .grid ~ .grid { display: none; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:last-child { position: sticky; bottom: -8px; z-index: 3; flex-wrap: wrap; gap: 8px; padding: 10px 14px; background: #171a26; border-radius: 0 0 16px 16px; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:last-child > div:first-child { order: 2; width: 100%; display: flex; align-items: center; gap: 8px; font-size: 11px; }',
    '  html:not(.ncx-adv) #root .fixed.inset-0.z-50 > .glass-strong > div:last-child > div:first-child { display: none; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:last-child > div:last-child { order: 1; width: 100%; display: flex; gap: 8px; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:last-child > div:last-child > button { min-height: 48px; }',
    '  #root .fixed.inset-0.z-50 > .glass-strong > div:last-child > div:last-child > button:last-child { flex: 1; justify-content: center; font-size: 16px; }',
    '  html[data-theme="light"] #root .fixed.inset-0.z-50 > .glass-strong > div:first-child, html[data-theme="light"] #root .fixed.inset-0.z-50 > .glass-strong > div:last-child { background: #fff; }',
    '  .ncx-more { order: 0; align-self: stretch; min-height: 44px; margin: 0 0 14px; border-radius: 10px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.05); color: inherit; font-family: inherit; font-weight: 600; font-size: 14px; line-height: 1; }',
    '  html[data-theme="light"] .ncx-more { border-color: rgba(16,24,44,.18); background: rgba(16,24,44,.04); }',
    '  .ncx-done { order: -3; margin: 0 0 14px; padding: 14px; border-radius: 14px; border: 2px solid #34d399; background: rgba(52,211,153,.12); }',
    '  .ncx-done b { display: block; font-size: 18px; margin-bottom: 10px; }',
    '  .ncx-done div { display: flex; gap: 8px; }',
    '  .ncx-done button { flex: 1; min-height: 48px; border-radius: 10px; border: 0; font-family: inherit; font-weight: 700; font-size: 15px; line-height: 1; background: #34d399; color: #06281c; }',
    '  .ncx-done button.s { background: transparent; color: inherit; border: 1px solid currentColor; }',
    '}'
  ].join('\n');

  function inject() {
    if (document.getElementById('ncphone')) return;
    var s = document.createElement('style');
    s.id = 'ncphone';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inject);
  } else {
    inject();
  }

  /* Nothing below runs on a laptop. */
  var phone = false;
  try { phone = window.matchMedia('(max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape)').matches; } catch (e) {}
  if (!phone) return;

  /* There was a scroll-to-the-preview here and it has been taken out. With
     the header down to three tight rows the preview already ends around
     485px of an 844px screen, so there was nothing to scroll to — and a page
     that moves under you a second and a half after it loads is the kind of
     tidying that reads as a fault. Measured: site bar 52 + header 132 +
     preview 253. */
  void phone;

  /* ---- the export window: "Advanced settings", and a clear ending ------------------------------------------
     The window belongs to the editor's own code, which draws it again whenever something changes. So nothing of
     its own is moved or rewritten here: one button and one card are added next to what it draws, and put back
     when a redraw drops them. The words are written in English and the site's phrase layer turns them into the
     reader's language, the same way it does for the window itself. */
  var made = null;                                   /* the last finished file: { blob, name } */
  try {
    var realClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      try {
        var a = this;
        if (a.download && /^blob:/.test(a.href) && /\.(mp4|webm|mov|gif)$/i.test(a.download)) {
          var name = a.download;
          fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) { made = { blob: b, name: name }; tidy(); }).catch(function () {});
        }
      } catch (e) {}
      return realClick.apply(this, arguments);
    };
  } catch (e) {}
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function save() {
    if (!made) return;
    var u = URL.createObjectURL(made.blob), a = el('a'); a.href = u; a.download = made.name;
    realClick.call(a); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  function share() {
    if (!made) return;
    try {
      var f = new File([made.blob], made.name, { type: made.blob.type || 'video/mp4' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function () {}); return; }
    } catch (e) {}
    save();
  }
  var busy = false;
  function tidy() {
    if (busy) return; busy = true;
    setTimeout(function () {
      busy = false;
      var body = document.querySelector('#root .fixed.inset-0.z-50 > .glass-strong > .overflow-y-auto');
      if (!body) { document.documentElement.classList.remove('ncx-adv'); return; }
      var grid = body.querySelector(':scope > .grid');
      if (grid && !body.querySelector(':scope > .ncx-more')) {
        var b = el('button', 'ncx-more', 'Advanced settings'); b.type = 'button';
        b.onclick = function () {
          var on = document.documentElement.classList.toggle('ncx-adv');
          b.textContent = on ? 'Fewer settings' : 'Advanced settings';
        };
        if (document.documentElement.classList.contains('ncx-adv')) b.textContent = 'Fewer settings';
        grid.after(b);
      }
      var running = !!body.querySelector('.space-y-2 .font-mono');
      var done = !!body.querySelector('.space-y-2 .text-emerald-400');
      var card = body.querySelector(':scope > .ncx-done');
      if (running) made = null;
      if (done && !running && made && !card) {
        card = el('div', 'ncx-done'); card.setAttribute('role', 'status');
        card.appendChild(el('b', '', 'Your video is ready'));
        var row = el('div'), s1 = el('button', '', 'Save to this device'), s2 = el('button', 's', 'Share video');
        s1.type = s2.type = 'button'; s1.onclick = save; s2.onclick = share; row.appendChild(s1); row.appendChild(s2); card.appendChild(row);
        body.insertBefore(card, body.firstChild);
        try { body.closest('.fixed').scrollTop = 0; } catch (e) {}
      } else if (card && (running || !made)) card.remove();
    }, 120);
  }
  try { new MutationObserver(tidy).observe(document.getElementById('root') || document.body, { childList: true, subtree: true }); } catch (e) {}
}());
