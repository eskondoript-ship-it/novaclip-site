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
    /* ONE SCREEN, ONE THUMB (January 2027).
       Measured at 360 x 640 before this block: the page was 1785px tall. The picture was 183 x 103. The only
       way to add a file was the Upload button at y = 1532, two and a half screens down, and the tools it sat
       under were 21 buttons in four rows. Text was at y = 1248. So the first thing a new person saw was an
       empty black box and no way to fill it.
       Now: the top row is undo, redo, play and export. The picture is pinned under it at the full width of the
       screen, and an empty project shows one large button in it. A bar at the bottom has Media, Text, Audio,
       Effects and More. Each opens its tool in a sheet over the lower part of the screen, under the picture, so
       what is chosen is seen while it is chosen. The settings of a clip open the same way. Nothing was removed:
       what left the top row is in More.
       The picture is pinned with position:fixed and not sticky. Sticky needs html, body and #root to stop
       clipping, and the note further up says what that did to the page width. */
    '@media (max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  html { --ncp-bar: 56px; --ncp-safe: env(safe-area-inset-bottom, 0px); }',
    '  #ncp-bar { position: fixed; left: 0; right: 0; bottom: 0; z-index: 70; display: flex; height: calc(var(--ncp-bar) + var(--ncp-safe)); padding-bottom: var(--ncp-safe); background: #10131d; border-top: 1px solid rgba(255,255,255,.1); }',
    '  #ncp-bar button { flex: 1 1 0; min-width: 44px; min-height: 44px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; border: 0; background: none; color: #c9cfdd; font-family: inherit; font-size: 11px; font-weight: 600; line-height: 1.1; padding: 0 2px; }',
    '  #ncp-bar button svg, #ncp-clip button svg, #ncp-more button svg { width: 22px; height: 22px; flex: 0 0 auto; }',
    '  #ncp-bar button[aria-pressed="true"] { color: #a78bfa; }',
    '  #ncp-clip { position: fixed; left: 0; right: 0; bottom: calc(var(--ncp-bar) + var(--ncp-safe)); z-index: 69; display: none; height: 48px; background: #1a1f2e; border-top: 1px solid rgba(255,255,255,.12); }',
    '  html.ncp-sel:not(.ncp-open):not(.ncp-win) #ncp-clip { display: flex; }',
    '  #ncp-clip button { flex: 1 1 0; min-width: 44px; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 6px; border: 0; background: none; color: #e6e9f2; font-family: inherit; font-size: 12px; font-weight: 600; line-height: 1.1; padding: 0 2px; }',
    '  #ncp-clip button:first-child { color: #c4b5fd; }',
    '  #ncp-head { position: fixed; z-index: 68; display: none; align-items: center; height: 46px; padding: 0 2px 0 14px; background: #171a26; border-top: 1px solid rgba(255,255,255,.14); border-radius: 14px 14px 0 0; color: #f2f4fa; font-size: 15px; font-weight: 700; }',
    '  html.ncp-open #ncp-head { display: flex; }',
    '  #ncp-head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
    '  #ncp-head button { flex: 0 0 auto; width: 46px; height: 46px; border: 0; background: none; color: inherit; display: flex; align-items: center; justify-content: center; }',
    '  #ncp-head button svg { width: 22px; height: 22px; }',
    '  #ncp-more { position: fixed; z-index: 67; display: none; overflow-y: auto; overscroll-behavior: contain; background: #171a26; padding: 4px 8px 14px; }',
    '  html.ncp-s-more #ncp-more { display: block; }',
    '  #ncp-more h3 { margin: 10px 4px 6px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #8c94a8; }',
    '  #ncp-more div { display: grid; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); gap: 6px; }',
    '  #ncp-more button { min-height: 60px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; border: 1px solid rgba(255,255,255,.08); border-radius: 12px; background: rgba(255,255,255,.04); color: #e6e9f2; font-family: inherit; font-size: 12px; font-weight: 600; line-height: 1.15; padding: 6px 3px; text-align: center; overflow-wrap: anywhere; }',
    '  #ncp-more button[disabled] { opacity: .4; }',
    /* the two panels that used to be further down the page are sheets now */
    '  #root > div > div.flex-1 > div:first-child, #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { position: fixed !important; z-index: 66; order: 0; margin: 0; width: auto !important; max-width: none !important; height: auto !important; min-height: 0 !important; background: #12151f; overflow: hidden; }',
    /* closed means gone, not only unseen: a hidden panel still counted as controls without a name (site-r4.cjs) */
    '  html:not(.ncp-s-tool) #root > div > div.flex-1 > div:first-child, html:not(.ncp-s-props) #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { display: none !important; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { overflow-y: auto; overscroll-behavior: contain; }',
    '  #root > div > div.flex-1 > div:first-child > .flex-row { height: 100% !important; }',
    '  #root > div > div.flex-1 > div:first-child nav { display: none !important; }',
    '  #root > div > div.flex-1 > div:first-child > .flex-row > :last-child { width: 100%; height: 100% !important; flex: 1 1 auto; }',
    /* what a finger cannot use, or what has moved into More */
    /* .nctr-btn is the round FX library button: Effects in the bar opens the same window */
    '  #nchq-btn, #ncpairtabs, .nctr-btn { display: none !important; }',
    '  #root > div > header > div:has(> :is(button[title^="Complex mode"],button[data-en-title^="Complex mode"])) { display: none; }',
    '  #root > div > header > div:not(.ml-auto) > button:is([title^="Save"],[data-en-title^="Save"],[title^="Jump"],[data-en-title^="Jump"]) { display: none; }',
    '  #root > div > header > .ml-auto > :not(:last-child) { display: none; }',
    '  #root > div > header { flex-wrap: nowrap; justify-content: flex-end; height: 48px; min-height: 48px; padding: 2px 8px; gap: 4px; row-gap: 0; }',
    '  #root > div > header > .ml-auto { margin-left: 4px; }',
    '  #root > div > header button { min-width: 44px; min-height: 44px; }',
    '  #ncpj-btn { left: 8px !important; right: auto !important; top: calc(var(--nc-bar-h, 52px) + 4px) !important; max-width: calc(100vw - 252px) !important; min-height: 40px; overflow: hidden; white-space: nowrap; z-index: 41; }',
    '  #ncpj-btn #ncpj-now { overflow: hidden; text-overflow: ellipsis; }',
    /* the picture: the label row becomes two buttons on the picture itself */
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div > div:first-child:has(button) { position: absolute; top: 4px; right: 6px; z-index: 6; height: auto; min-height: 0; padding: 0; border: 0; background: none; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div > div:first-child:has(button) > span { display: none; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div > div:first-child:has(button) button { background: rgba(8,10,16,.55); border-radius: 10px; min-width: 40px; min-height: 40px; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div > .p-4 { padding: 6px 10px; }',
    '  #ncAR { top: 6px !important; left: 8px !important; }',
    '  #ncp-add { position: absolute; inset: 0; z-index: 5; display: none; align-items: center; justify-content: center; padding: 12px; }',
    '  html.ncp-empty #ncp-add { display: flex; }',
    '  #ncp-add button { min-height: 56px; max-width: 100%; padding: 12px 20px; border: 0; border-radius: 16px; background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff; font-family: inherit; font-size: 17px; font-weight: 700; line-height: 1.2; display: flex; align-items: center; gap: 10px; box-shadow: 0 8px 24px rgba(109,40,217,.45); }',
    '  #ncp-add button svg { width: 26px; height: 26px; flex: 0 0 auto; }',
    '  html.ncp-empty #ncAR { display: none !important; }',
    '  #nc-tl-bar + div, #root .flex.items-center.gap-2.border-b { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }',
    '  #nc-tl-bar + div > *, #root .flex.items-center.gap-2.border-b > * { flex-shrink: 0; }',
    '  #nc-tl-bar + div::-webkit-scrollbar, #root .flex.items-center.gap-2.border-b::-webkit-scrollbar { display: none; }',
    '  #nctrialbar { bottom: calc(var(--ncp-bar) + var(--ncp-safe) + 8px) !important; }',
    '  .nccap-btn, .ncbeat-btn, .ncrf-btn { bottom: calc(var(--ncp-bar) + var(--ncp-safe) + 8px) !important; }',
    '  html[data-theme="light"] #ncp-bar, html[data-theme="light"] #ncp-head, html[data-theme="light"] #ncp-more, html[data-theme="light"] #ncp-clip { background: #fff; color: #1b2033; border-color: rgba(16,24,44,.14); }',
    '  html[data-theme="light"] #ncp-bar button, html[data-theme="light"] #ncp-clip button, html[data-theme="light"] #ncp-more button { color: #2a3148; }',
    '  html[data-theme="light"] #ncp-bar button[aria-pressed="true"], html[data-theme="light"] #ncp-clip button:first-child { color: #6d28d9; }',
    '  html[data-theme="light"] #ncp-more button { border-color: rgba(16,24,44,.12); background: rgba(16,24,44,.03); }',
    '  html[data-theme="light"] #ncp-more h3 { color: #59617a; }',
    '  html[data-theme="light"] #root > div > div.flex-1 > div:first-child, html[data-theme="light"] #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { background: #f6f7fb; }',
    '}',
    '@media (max-width: 900px) and (min-height: 521px) {',
    '  html { --ncp-pv: clamp(190px, 31dvh, 270px); --ncp-top: calc(var(--nc-bar-h, 52px) + 48px + var(--ncp-pv)); }',
    '  html.ncp-tall:not(.ncp-open):not(.ncp-win) { --ncp-pv: clamp(230px, 42dvh, 380px); }',
    '  body { padding-top: var(--nc-bar-h, 52px) !important; }',
    '  #root > div > header { position: fixed; top: var(--nc-bar-h, 52px); left: 0; right: 0; z-index: 40; background: #0e1119; }',
    '  html[data-theme="light"] #root > div > header { background: #fff; }',
    '  #root > div > div.flex-1 > .flex-col > .flex-1 > :first-child { position: fixed; top: calc(var(--nc-bar-h, 52px) + 48px); left: 0; z-index: 39; height: var(--ncp-pv) !important; min-height: 0 !important; max-height: none; background: #07090e; }',
    '  #root > div > div.flex-1 > .flex-col > .shrink-0 { margin-top: calc(48px + var(--ncp-pv)); padding-bottom: calc(var(--ncp-bar) + var(--ncp-safe) + 56px); }',
    '  #ncp-head { left: 0; right: 0; top: var(--ncp-top); }',
    '  #ncp-more, #root > div > div.flex-1 > div:first-child, #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { left: 0; right: 0; top: calc(var(--ncp-top) + 46px); bottom: calc(var(--ncp-bar) + var(--ncp-safe)); }',
    '}',
    '@media (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  html { --ncp-bar: 48px; }',
    '  :root { --ncland-h: calc(100dvh - var(--nc-bar-h, 52px) - 49px - var(--ncp-bar) - var(--ncp-safe)); }',
    '  #ncp-bar button { flex-direction: row; gap: 6px; }',
    '  #ncp-head { left: 44%; right: 0; top: calc(var(--nc-bar-h, 52px) + 49px); border-radius: 0; }',
    '  #ncp-more, #root > div > div.flex-1 > div:first-child, #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { left: 44%; right: 0; top: calc(var(--nc-bar-h, 52px) + 49px + 46px); bottom: calc(var(--ncp-bar) + var(--ncp-safe)); }',
    '}',
    /* THE TOOL WINDOWS. Ten of the tools open a window of their own (effects, looks, captions and so on).
       Measured at 360 x 640 they were centred cards over the picture: Effects covered y = 70 to 544, so an
       effect was chosen without seeing the video it was for, and two of them (Looks, Mini window) had no
       close button at all. On a phone each is laid out as the same sheet under the picture, under the same
       title row with the same close button. */
    '@media (max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  .nctr, .nctool-p, .nced, .nc3d, .ncmv, .nccn, .ncf-menu, .nclk, .nccap, .ncdir { position: fixed !important; left: 0 !important; right: 0 !important; width: auto !important; max-width: none !important; height: auto !important; max-height: none !important; min-height: 0 !important; transform: none !important; margin: 0 !important; border-radius: 0 !important; box-sizing: border-box; overflow-y: auto !important; overscroll-behavior: contain; }',
    '  html.ncp-win #ncp-head { display: flex; z-index: 2147483002; }',
    /* the safety check after an upload is always on top: its close button was under this title row */
    '  .ncmod { z-index: 2147483100 !important; }',
    '  html.ncp-full #ncp-head { display: none; }',
    '  html.ncp-open, html.ncp-win { --ncp-pv: clamp(150px, 26dvh, 270px); }',
    /* A tool or the clip settings take the bottom bar's place while they are open (they have their own close
       button), and on a short screen the picture gives up a little more: tools2.cjs asks for 300px of panel at
       360x640 and 320x568, and under the bar there were 238 and 174. */
    '  @media (min-height: 521px) and (max-width: 900px) { html.ncp-s-tool, html.ncp-s-props { --ncp-pv: clamp(120px, calc(100dvh - 448px), 26dvh); }',
    '    html.ncp-s-tool #root > div > div.flex-1 > div:first-child, html.ncp-s-props #root > div > div.flex-1 > .flex-col > .flex-1 > .shrink-0 { bottom: 0 !important; padding-bottom: var(--ncp-safe); z-index: 72; } }',
    '  .nctr { display: block !important; }',
    '  .nctr .hd h4, .nctr .hd .sub, .nctr .ft .x { display: none !important; }',
    '  .nctr .grid { overflow: visible !important; max-height: none !important; }',
    '  .nctr .ft { position: sticky; bottom: 0; background: #171a26; padding: 6px 12px; min-height: 0; }',
    '  html[data-theme="light"] .nctr .ft { background: #fff; }',
    '  .nced .nced-x { display: none; }',
    '  .nckit-x, .ncph-x, .ncfo-x { min-width: 44px; min-height: 44px; }',
    '}',
    '@media (max-width: 900px) and (min-height: 521px) {',
    '  .nctr, .nctool-p, .nced, .nc3d, .ncmv, .nccn, .ncf-menu, .nclk, .nccap, .ncdir { top: calc(var(--ncp-top) + 46px) !important; bottom: calc(var(--ncp-bar) + var(--ncp-safe)) !important; }',
    '}',
    '@media (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {',
    '  .nctr, .nctool-p, .nced, .nc3d, .ncmv, .nccn, .ncf-menu, .nclk, .nccap, .ncdir { left: 44% !important; top: calc(var(--nc-bar-h, 52px) + 49px + 46px) !important; bottom: calc(var(--ncp-bar) + var(--ncp-safe)) !important; }',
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

  /* ---- one screen, one thumb: the bar, the sheets, the big button ------------------------------------------
     The rules are in the CSS above; this is the part that needs to know what is going on. It never moves or
     rewrites anything the editor draws. Its own elements sit next to the editor's, and what they do is press
     the editor's own buttons (hidden ones can still be pressed from here) or call the editor's own store. */
  var H = document.documentElement;
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  var ICON = {
    media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
    text: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    fx: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    split: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 8l12 10M8 16L20 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    bin: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    dot: '<circle cx="12" cy="12" r="3"/>'
  };
  function store() { try { return window.__ncStore && window.__ncStore.getState(); } catch (e) { return null; } }
  function q(sel) { try { return document.querySelector(sel); } catch (e) { return null; } }
  function en(b) {                                   /* a button's English name, whatever language is showing */
    if (!b) return '';
    var t = b.getAttribute('data-en-title') || '', s = b.querySelector('[data-en]');
    var own = s ? s.getAttribute('data-en') : (b.getAttribute('data-en') || (b.textContent || '').trim());
    return (own || t || b.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
  }
  function shown(b) { var s = b && b.querySelector('[data-en]'); return ((s ? s.textContent : (b && b.textContent)) || '').replace(/\s+/g, ' ').trim(); }
  function rail() { return [].slice.call(document.querySelectorAll('#root > div > div.flex-1 > div:first-child nav > button')); }
  function railBtn(name) { var r = rail(), i; for (i = 0; i < r.length; i++) if (en(r[i]) === name) return r[i]; return null; }
  function headBtn(start) {
    var b = document.querySelectorAll('#root > div > header button'), i, t;
    for (i = 0; i < b.length; i++) { t = b[i].getAttribute('data-en-title') || b[i].getAttribute('title') || ''; if (t.indexOf(start) === 0) return b[i]; }
    /* Quick edit is the one button whose English name is not kept when the language changes */
    if (start === 'Quick edit') { var c = headBtn('Complex mode'); return c ? c.previousElementSibling : null; }
    return null;
  }
  function press(b) { if (b) { pressing = Date.now(); try { b.click(); } catch (e) {} } }
  function mk(tag, id, html) { var e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; return e; }
  function btn(icon, label, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.innerHTML = svg(ICON[icon] || ICON.dot);
    var s = document.createElement('span'); s.textContent = label; b.appendChild(s); b.onclick = fn; return b;
  }

  /* the editor's floating tool windows; on a phone they are laid out as sheets as well */
  var WIN = '.nctr,.nckit-veil,.ncph-veil,.ncfo-veil,.ncvc,#ncvc,.ncss,#ncss,.nctool-p,.nced,.nc3d,.ncmv,.nccn,.ncf-menu,.nclk,.nccap,.ncdir';
  function wins() { return [].slice.call(document.querySelectorAll(WIN)).filter(function (e) { return e.getClientRects().length > 0; }); }
  var SHEET_WIN = { nctr: 'Effects', 'nctool-p': 'All tools', nced: 'Edits', nc3d: '3D', ncmv: 'Moves', nccn: 'Cinema', 'ncf-menu': 'Mini window', nclk: 'Looks', nccap: 'Captions', ncdir: 'Director' };
  function sheetName(w) { var k; for (k in SHEET_WIN) if (w.classList.contains(k)) return SHEET_WIN[k]; return ''; }
  function closeWins() {
    wins().forEach(function (w) {
      /* each window was written with its own way out: a cross, a Done button, or only Escape */
      var b = [].slice.call(w.querySelectorAll('button')), x = null, i, t;
      for (i = 0; i < b.length && !x; i++) {
        t = (b[i].getAttribute('data-en') || b[i].textContent || '').trim();
        if (/(^|[\s-])x$/.test(b[i].className) || /^[×✕]$/.test(t) || /^close$/i.test(b[i].getAttribute('aria-label') || '') || /^close$/i.test(b[i].getAttribute('data-en-aria-label') || '')) x = b[i];
      }
      for (i = 0; i < b.length && !x; i++) { t = (b[i].getAttribute('data-en') || b[i].textContent || '').trim(); if (t === 'Done') x = b[i]; }
      if (x) press(x);
      else { try { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); } catch (e) {} }
    });
  }

  var bar = mk('div', 'ncp-bar'), clipRow = mk('div', 'ncp-clip'), head = mk('div', 'ncp-head'), more = mk('div', 'ncp-more');
  bar.setAttribute('role', 'toolbar');
  var title = document.createElement('span'), hx = document.createElement('button');
  hx.type = 'button'; hx.innerHTML = svg(ICON.x); hx.setAttribute('aria-label', 'Close'); hx.onclick = function () { if (winOpen) closeWins(); shut(); };
  head.appendChild(title); head.appendChild(hx);
  var winOpen = false;
  var sheet = '';                                    /* '', 'tool', 'props' or 'more' */
  var which = '';                                    /* the bar button the open sheet belongs to */
  function mark() {
    [].forEach.call(bar.children, function (b) { b.setAttribute('aria-pressed', String(!!which && b.getAttribute('data-k') === which)); });
  }
  function show(kind, name, key) {
    sheet = kind; which = key || '';
    H.classList.toggle('ncp-s-tool', kind === 'tool'); H.classList.toggle('ncp-s-props', kind === 'props'); H.classList.toggle('ncp-s-more', kind === 'more');
    H.classList.toggle('ncp-open', !!kind);
    title.textContent = name || ''; title.removeAttribute('data-for'); mark();
    if (kind === 'more') fillMore();
  }
  function shut() { show('', '', ''); }
  function tool(panel, name, key) {                  /* a tool that lives in the editor's own left panel */
    closeWins();
    if (sheet === 'tool' && which === key) { shut(); return; }
    var b = railBtn(name); if (b) press(b); else { var S = store(); if (S && S.setActivePanel) S.setActivePanel(panel); }
    show('tool', name, key);
  }
  var winName = '';
  function win(name) {                               /* a tool that opens its own window */
    var was = wins().filter(function (w) { return sheetName(w) === name || (name === 'Transitions' && w.classList.contains('nctr')); }).length > 0 && winName === name;
    shut(); closeWins();
    if (was) return;                                 /* pressing its button again closes it */
    winName = name;
    setTimeout(function () { press(railBtn(name)); }, 40);
  }
  var IN_PANEL = { 'Media': 'media', 'Text': 'text', 'Emojis': 'emojis', 'Audio': 'audio', 'Memes': 'memes', 'SFX': 'sounds' };
  function fillMore() {
    more.textContent = '';
    var h = document.createElement('h3'); h.textContent = 'Tools'; more.appendChild(h);
    var g = document.createElement('div'); more.appendChild(g);
    rail().forEach(function (r) {
      var name = en(r); if (!name) return;
      var b = document.createElement('button'); b.type = 'button';
      var ic = r.querySelector('svg'); if (ic) b.appendChild(ic.cloneNode(true)); else b.innerHTML = svg(ICON.dot);
      var s = document.createElement('span'); s.textContent = name; b.appendChild(s);
      b.onclick = function () { if (IN_PANEL[name]) { press(r); show('tool', name, ''); } else win(name); };
      g.appendChild(b);
    });
    var h2 = document.createElement('h3'); h2.textContent = 'Project'; more.appendChild(h2);
    var g2 = document.createElement('div'); more.appendChild(g2);
    [['Save', 'Save', 'Save'], ['Project settings', 'Project settings', 'Project settings'], ['Jump to start', 'Jump to start', 'Jump to start'],
     ['Jump to end', 'Jump to end', 'Jump to end'], ['Quick edit', 'Quick edit', 'Quick edit'], ['Complex', 'Complex mode', 'All the tools']].forEach(function (x) {
      var o = headBtn(x[1]); if (!o) return;
      var b = document.createElement('button'); b.type = 'button';
      var ic = o.querySelector('svg'); if (ic) b.appendChild(ic.cloneNode(true)); else b.innerHTML = svg(ICON.dot);
      var s = document.createElement('span'); s.textContent = x[2]; b.appendChild(s);
      b.onclick = function () { press(o); shut(); };
      g2.appendChild(b);
    });
    var ph = q('#ncpairtabs a[href*="photo"], #ncpairtabs [data-go*="photo"], #ncpairtabs button:nth-child(2), #ncpairtabs a:nth-child(2)');
    if (ph) g2.appendChild(btn('media', 'Photo editor', function () { press(ph); }));
    var hp = q('#nchq-btn');
    if (hp) g2.appendChild(btn('dot', 'Help', function () { shut(); press(hp); }));
  }
  [['media', 'Media', function () { tool('media', 'Media', 'media'); }],
   ['text', 'Text', function () { tool('text', 'Text', 'text'); }],
   ['audio', 'Audio', function () { tool('audio', 'Audio', 'audio'); }],
   ['fx', 'Effects', function () { win('Effects'); }],
   ['more', 'More', function () { closeWins(); if (sheet === 'more') shut(); else show('more', 'More', 'more'); }]
  ].forEach(function (x) { var b = btn(x[0], x[1], x[2]); b.setAttribute('data-k', x[0]); bar.appendChild(b); });
  clipRow.appendChild(btn('edit', 'Edit clip', function () { closeWins(); show('props', 'Edit clip', ''); }));
  clipRow.appendChild(btn('split', 'Split', function () { press(headBtn('Split')); }));
  clipRow.appendChild(btn('copy', 'Duplicate', function () { press(headBtn('Duplicate')); }));
  clipRow.appendChild(btn('bin', 'Delete', function () { press(headBtn('Delete')); }));

  /* the big button in an empty picture */
  var add = mk('div', 'ncp-add');
  add.appendChild(btn('plus', 'Add a video or photo', function () {
    var f = q('#root input[type=file][multiple]:not([webkitdirectory])') || q('#root input[type=file]');
    armed = Date.now();
    if (f) { try { f.click(); } catch (e) {} } else tool('media', 'Media', 'media');
  }));
  function place() {
    var box = q('#root > div > div.flex-1 > .flex-col > .flex-1 > :first-child > div');
    if (box && add.parentNode !== box) box.appendChild(add);
    if (!bar.parentNode) { document.body.appendChild(bar); document.body.appendChild(clipRow); document.body.appendChild(head); document.body.appendChild(more); }
  }

  /* what the store says: is the project empty, is a clip chosen, is the video taller than wide, and the first
     file somebody adds goes on the timeline, because on a phone the list it used to wait in is out of sight */
  var hadAssets = -1, armed = 0;
  var lastPanel = null, pressing = 0;
  function sync() {
    var S = store(); if (!S) return;
    /* A panel that something else opened (a key, Ask Nova's guide, another tool's button) is shown too. With
       the rail out of sight it opened where nobody could see it. */
    if (lastPanel !== null && S.activePanel !== lastPanel && Date.now() - pressing > 400 && isPhone() && !(sheet === 'tool')) {
      var nm = '', k; for (k in IN_PANEL) if (IN_PANEL[k] === S.activePanel) nm = k;
      show('tool', nm || (rail().filter(function (b) { return /bg-|text-brand|active/.test(b.className) && b.getAttribute('aria-pressed') === 'true'; }).map(en)[0]) || 'Tools', S.activePanel);
    }
    lastPanel = S.activePanel;
    var clips = S.clips || [], assets = S.assets || [];
    H.classList.toggle('ncp-empty', clips.length === 0);
    H.classList.toggle('ncp-sel', !!S.selectedClipId);
    var st = S.settings || {}; H.classList.toggle('ncp-tall', st.height > st.width);
    if (!S.selectedClipId && sheet === 'props') shut();
    /* Only a file that came in through the big button or the Media sheet. Director, the AI editor and the
       other tools that take a file put it on the timeline themselves, and it arrived twice (editor-plan.cjs). */
    var mine = (Date.now() - armed < 120000) || (sheet === 'tool' && which === 'media');
    if (hadAssets >= 0 && assets.length > hadAssets && clips.length === 0 && isPhone() && mine) {
      armed = 0;
      var a = assets[assets.length - (assets.length - hadAssets)], want = a.kind === 'audio' ? 'audio' : 'video', t = null, i;
      for (i = 0; i < (S.tracks || []).length; i++) if (S.tracks[i].kind === want && !S.tracks[i].locked) { t = S.tracks[i]; break; }
      hadAssets = assets.length;
      if (t && S.addClipFromAsset) { try { S.addClipFromAsset(a.id, t.id, 0); } catch (e) {} }
      if (sheet === 'tool' && which === 'media') shut();
    }
    hadAssets = assets.length;
  }
  function isPhone() { try { return window.matchMedia('(max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape)').matches; } catch (e) { return false; } }
  /* ---- track names (PH-13) -------------------------------------------------------------------------------
     Measured at 360px: the name of a track was 0px wide and its four switches ran from x 32 to 198 in a column
     175 wide, so the last one was cut off. The name has the row now, and the switches (sound, eye, lock, bin)
     open from one button. They are the editor's own buttons, only shown in another place. */
  (function () {
    var st = document.createElement('style');
    st.textContent = '@media (max-width: 900px), (max-width: 1100px) and (max-height: 520px) and (orientation: landscape) {' +
      '#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center > div.min-w-0.flex-1{min-width:44px;overflow:hidden}' +
      '#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center > div.min-w-0.flex-1 *{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}' +
      '#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center > div.flex.items-center{display:none}' +
      '#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center[data-ncp-open] > div.flex.items-center{display:flex;position:fixed;left:8px;top:var(--ncp-trk-y,200px);z-index:70;gap:4px;padding:6px;border-radius:14px;background:#171b28;border:1px solid rgba(255,255,255,.2);box-shadow:0 12px 30px rgba(0,0,0,.6)}' +
      '#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center[data-ncp-open] > div.flex.items-center button{min-width:44px;min-height:44px}' +
      '.ncp-trk-more{flex:0 0 44px;width:44px;height:44px;margin-left:auto;border:0;border-radius:10px;background:rgba(255,255,255,.07);color:#e8ecf6;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}' +
      '.ncp-trk-more svg{width:20px;height:20px}' +
      '}';
    document.head.appendChild(st);
  }());
  function trackRows() { return document.querySelectorAll('#root .w-44.shrink-0.overflow-y-auto > div.flex.items-center'); }
  function trackShut() { [].forEach.call(document.querySelectorAll('[data-ncp-open]'), function (r) { r.removeAttribute('data-ncp-open'); }); }
  function trackMore() {
    [].forEach.call(trackRows(), function (row) {
      if (row.querySelector('.ncp-trk-more') || row.children.length < 3) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'ncp-trk-more';
      b.setAttribute('aria-label', 'Track options'); b.title = 'Track options';
      b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var was = row.hasAttribute('data-ncp-open');
        trackShut();
        if (was) return;
        var y = Math.max(60, Math.min(window.innerHeight - 130, row.getBoundingClientRect().top - 62));
        H.style.setProperty('--ncp-trk-y', y + 'px');
        row.setAttribute('data-ncp-open', '');
      });
      row.appendChild(b);
    });
  }
  document.addEventListener('pointerdown', function (e) {
    var t = e.target;
    if (t && t.closest && (t.closest('.ncp-trk-more') || t.closest('[data-ncp-open] > div.flex.items-center'))) return;
    trackShut();
  }, true);

  function watch() {
    place(); trackMore();
    var ws = wins(), w = ws.length > 0, nm = w ? sheetName(ws[ws.length - 1]) : '';
    if (w && sheet) shut();
    if (w !== winOpen || (w && !sheet && title.getAttribute('data-for') !== nm + winName)) {
      winOpen = w; H.classList.toggle('ncp-win', w); H.classList.toggle('ncp-full', w && !nm);
      if (w) { title.textContent = (nm === 'Effects' && winName === 'Transitions') ? 'Transitions' : nm; title.setAttribute('data-for', nm + winName); }
      else { winName = ''; title.removeAttribute('data-for'); }
      which = w && nm === 'Effects' ? 'fx' : (sheet ? which : ''); mark();
    }
  }
  (function wait() {
    if (!window.__ncStore || !q('#root > div > header')) { setTimeout(wait, 150); return; }
    place(); sync();
    try { window.__ncStore.subscribe(sync); } catch (e) {}
    try { new MutationObserver(watch).observe(document.body, { childList: true }); } catch (e) {}
    setInterval(watch, 500);
  }());
  document.addEventListener('click', function (e) {
    if (!isPhone() || Date.now() - pressing < 400) return;
    var b = e.target && e.target.closest && e.target.closest('#root > div > div.flex-1 > div:first-child nav > button');
    if (!b) return;
    var n = en(b); if (IN_PANEL[n]) show('tool', n, IN_PANEL[n]);
  }, true);
  window.NC_PHONE = { show: show, shut: shut, closeAll: function () { closeWins(); shut(); }, sheet: function () { return sheet; } };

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
