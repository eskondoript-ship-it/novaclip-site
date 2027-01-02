/* ============================================================================
   A BROWSER THAT REFUSES STORAGE
   ============================================================================
   With cookies blocked (and in some in-app browsers and managed school
   laptops) merely touching localStorage THROWS. This file reads it in about a
   hundred and fifty places and most of them are not in a try, so the first
   unguarded one stopped whatever was running: measured, the start-up line
   "check suspension, show the age gate, forget the lock" died on its first
   call and the age gate never appeared at all.

   So where storage is refused, the page gets one that lives in memory. Nothing
   survives leaving the page, which is all such a browser allows anyway, but
   every reader below works and nothing has to know. __ncNoStorage is there so
   the editor can say that a project will not be kept.
   ============================================================================ */
(function () {
  function Mem() {}
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  Object.defineProperties(Mem.prototype, {
    getItem:    { value: function (k) { k = String(k); return own(this, k) ? this[k] : null; } },
    setItem:    { value: function (k, v) { this[String(k)] = String(v); } },
    removeItem: { value: function (k) { delete this[String(k)]; } },
    clear:      { value: function () { for (var k in this) if (own(this, k)) delete this[k]; } },
    key:        { value: function (i) { var ks = Object.keys(this); return i < ks.length ? ks[i] : null; } },
    length:     { get: function () { return Object.keys(this).length; } }
  });
  ['localStorage', 'sessionStorage'].forEach(function (name) {
    try { var s = window[name]; if (s) { s.getItem('nc_probe'); return; } } catch (e) {}
    try {
      Object.defineProperty(window, name, { configurable: true, enumerable: true, value: new Mem() });
      window.__ncNoStorage = true;
    } catch (e) {}
  });
  /* Every page has a stand-in of its own, further up, which came first and did not say so. */
  try { if (!(window.localStorage instanceof Storage)) window.__ncNoStorage = true; } catch (e) {}
  if (!window.__ncNoStorage || window !== window.top) return;
  var say = function () {
    if (!document.body || document.getElementById('ncnostore')) return;
    var id = typeof lang === 'function' && lang() === 'id', el = document.createElement('p');
    el.id = 'ncnostore'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:relative;z-index:2147483647;margin:0;padding:10px 16px;background:#FFE9A8;color:#2A1D00;font:600 14px/1.5 system-ui,sans-serif;text-align:center';
    el.textContent = id ? 'Browsermu memblokir penyimpanan untuk situs ini, jadi NovaClip lupa kamu di setiap halaman. Izinkan cookie untuk novaclip.org.'
      : 'Your browser blocks storage for this site, so NovaClip forgets you on every page. Allow cookies for novaclip.org.';
    document.body.insertBefore(el, document.body.firstChild);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', say); else setTimeout(say, 0);
})();

/* ============================================================================
   A PAGE INSIDE A MINI WINDOW STANDS ITS FURNITURE DOWN — nc-float.js
   ============================================================================
   Reported as "the banner lagging", with the top of a floated Trend Spotter
   circled. Measured inside the window, that top strip was three separate
   things, all of them a second copy of something the page behind the window
   was already showing:

     HEADER.nc-topbar    sticky, the hamburger and the wordmark — the circled
                         bar itself. A sticky header is re-placed on every
                         scroll frame, and in a 420px iframe it is re-placed
                         on top of everything below.
     ASIDE.nc-sidebar    the Studio rail, fixed, 248px wide. In a 420px
                         window that is sixty per cent of it.
     #ncOwnerBadge       OWNER MODE, fixed, z-index 2147483647.
     #ncprobadge         PRO, fixed.
     #nchq-btn           the Help button — which is why that screenshot has
                         two of them, one inside the window and one outside.

   AND THE PART THAT WAS ACTUALLY LAGGING. Every one of these pages carries a
   full-viewport animated backdrop: .nc-atmosphere with three blurred orbs of
   335 to 405px on Studio, #orbs on the AI pages and the Coder, #orbs plus
   #stars plus two grid floors on the home page. All of them position:fixed,
   all of them animating, all of them full-bleed. Opening a mini window ran a
   second one of those on top of the host's, compositing two full-screen
   blurred layers in the space of one. That is the lag, and it is why this
   list includes the pretty things and not just the chrome.

   WHY HERE AND NOT IN nc-float.js. These elements live in the floated
   DOCUMENT, and nc-float.js lives in the one around it. It could reach across
   — same origin — but it would be racing the child's own scripts to do it.
   nova.js is already running inside that document, so it can simply say so.
   nc-float.js never loads there: its own loop guard sees float=1 and leaves.

   float=1 ONLY EVER APPEARS ON A PAGE INSIDE A MINI WINDOW. nc-float.js puts
   it there and nothing else does, so this cannot catch an ordinary visit, and
   ?embed=1 — which studio-ai.html and the Studio panels rely on — keeps
   exactly the meaning it had.

   WHAT IS NOT IN THE LIST, and deliberately: photo.html's DIV.shell is also
   fixed and full-screen, and it is the editor itself rather than anything
   behind it. The list names things; it does not sweep up everything fixed.
   ============================================================================ */
(function () {
  try { if (!/[?&]float=1/.test(location.search)) return; } catch (e) { return; }
  var hide = [
    /* chrome the host window already shows */
    '#ncOwnerBadge', '#ncprobadge', '#nchq-btn',
    /* The trial notice, which appears on every page and so appeared again in
       every window — a second copy of "your 2 free weeks start now" laid over
       the tool, while the host's own TRIAL badge was still on screen above
       it. Suppressed here only: the page behind the window keeps saying it. */
    '#nctrialbar',
    /* the Studio's own navigation: the mini window holds one tool, and the
       picker that opened it is how you reach another */
    '.nc-topbar', '.nc-sidebar',
    /* the animated backdrops — the lag */
    '.nc-atmosphere', '#orbs', '#stars', '.grid-floor', '.gridfloor'
  ];
  /* SPECIFICITY, AND IT TOOK A MEASUREMENT TO FIND OUT.
     `.nc-topbar{display:none !important}` changed nothing, and nor did the
     same rule added by hand at the end of <head> — only an inline style moved
     it. Dumping every rule in the document found why: trends.html carries

         @media (max-width: 900px) {
           html body.nova .nc-topbar { display: flex !important; ... }
         }

     at (0,1,3), put there on purpose — its own comment says it "wins on
     specificity rather than on being later in the cascade", because nova.js
     appends its stylesheet at runtime and would otherwise win by order. So a
     plain class at (0,1,0) loses whatever its importance, and so would
     `html body .nc-topbar` at (0,1,2).

     Doubling the class is the cheap, legal way up: `.nc-topbar.nc-topbar`
     selects exactly the same elements and counts twice, so prefixed with
     `html body` it lands at (0,3,2) and wins on the class column. Ids are
     already past anything here and are left alone. */
  function strong(sel) {
    return sel.charAt(0) === '#' ? 'html body ' + sel : 'html body ' + sel + sel;
  }

  var st = document.createElement('style');
  st.id = 'ncFloatChild';
  st.textContent =
    hide.map(strong).join(',') + '{display:none !important}' +
    /* The rail is fixed, so nothing reflows when it goes — but the column
       beside it keeps the gap it was left, and a 420px window cannot spare
       248px of empty. Same specificity trick, same reason. */
    'html body.nova .nc-main.nc-main{margin-left:0 !important;padding-left:0 !important}' +
    'html body .nc-shell.nc-shell,html body .nc-layout.nc-layout{padding-left:0 !important}';
  (document.head || document.documentElement).appendChild(st);
})();

/* ============================================================================
   A PHONE SCROLLS, IT DOES NOT ADMIRE THE WALLPAPER
   Reported from a phone: "the scrolling is very very laggy everywhere". Measured
   with a processor six times slower: the home page and Studio drew 8 pictures a
   second. All of it went into decoration behind the words: glows blurred again
   for every picture because they move, a grid and a field of stars that never
   stop, buttons that breathe, and bars that blur whatever passes under them.

   So on a phone the same colours are there and hold still. A glow is a round
   fade (a mask, drawn once) instead of a live blur. Bars are solid. Nothing here
   reaches a computer. tests/browser/phone-scroll.cjs keeps it so.
   ============================================================================ */
(function () {
  var st = document.createElement('style');
  st.id = 'ncPhoneCalm';
  var glow = 'html body #orbs .orb,html body .nc-orb.nc-orb,html body .tv-hero .g1,html body .tv-hero .g2,html body #nclogo3d .halo';
  st.textContent = '@media (max-width:760px),(hover:none) and (pointer:coarse){' +
    glow + '{filter:none !important;animation:none !important;-webkit-mask-image:radial-gradient(closest-side,#000,transparent);mask-image:radial-gradient(closest-side,#000,transparent)}' +
    'html body.nova .nc-atmosphere.nc-atmosphere::before,html body .nc-atmosphere.nc-atmosphere::before{filter:none !important;animation:none !important}' +
    'html body .nc-atmosphere.nc-atmosphere::after,html body .nc-hero-title.nc-hero-title,html body::before,' +
    'html body .grid-floor::before,html body .gridfloor,html body #stars .star,html body .scanline,html body .hero::after,' +
    'html body h1 .n,html body h1 .m,html body .final .g,html body .stats > div,html body .sec-label .bar,html body .xp-fill::after,' +
    'html body .btn-primary,html body .btn-primary::before,html body .btn-primary::after{animation:none !important}' +
    /* the robot moves when it is working, not all day */
    'html body .ncm:not(.scanning) *{animation:none !important}' +
    'html body #stars .star{opacity:.5}html body .particle{display:none !important}' +
    'html body .hero::after{filter:none !important}html body .btn-primary::before{display:none !important}' +
    'html body #ncbar,html body .nc-topbar.nc-topbar,html body .nc-card.nc-card,html body .card,html body .xpcard,html body .tv-nav,html body #cartbtn{-webkit-backdrop-filter:none !important;backdrop-filter:none !important}' +
    /* its own layer, and still what the things inside it are placed against */
    'html body #ncbar{transform:translateZ(0);background:linear-gradient(var(--nc-bar-bg,rgba(10,13,24,.72)),var(--nc-bar-bg,rgba(10,13,24,.72))),#0A0D18}' +
    'html[data-theme="light"] body #ncbar{background:linear-gradient(var(--nc-bar-bg,#fff),var(--nc-bar-bg,#fff)),#fff}' +
    'html body .nc-topbar.nc-topbar{background:var(--nc-bg)}' +
  '}';
  (document.head || document.documentElement).appendChild(st);
})();

const THEMES = { 'Dark':['#0E1117','#1E2130','#FAFAFA'], 'Light':['#FFFFFF','#F0F2F6','#111111'], 'Blue':['#0A1A3F','#14295E','#D6E4FF'], 'Red':['#2B0A0A','#4A1414','#FFD6D6'], 'Green':['#0A2B14','#14472A','#D6FFE0'], 'Rainbow':['#1A0A2B','#2B1450','#FFFFFF'], 'Rainy Window':['#0B1016','#161E28','#D8E4F0'] };
const LANGS = { en:'English', zh:'中文', hi:'हिन्दी', es:'Español', ar:'العربية', fr:'Français', bn:'বাংলা', pt:'Português', ru:'Русский', ur:'اردو', id:'Bahasa Indonesia', de:'Deutsch', ja:'日本語', tr:'Türkçe', ko:'한국어', fa:'فارسی', uk:'Українська', it:'Italiano', pl:'Polski', vi:'Tiếng Việt' };
const RTL = ["ar", "fa", "ur"];

/* THE DEVICE'S LANGUAGE, WHEN NOBODY HAS CHOSEN ONE
   ---------------------------------------------------------------------------
   Asked for: read the device's language and use it; English if it is not one
   of ours.

   Every page started in English and waited for somebody to find the picker.
   The browser already knows what its owner reads — navigator.languages is the
   list they set, in order of preference — so the first language on that list
   that this site has is used. A reader whose first choice is not here but
   whose second is gets the second, not English: somebody who lists Catalan
   then Spanish would rather read Spanish.

   A CHOICE BEATS A GUESS, ALWAYS. nc_lang_auto marks a language this code
   picked. A language somebody chose in the picker has no mark and is never
   touched again — not by this, and not when the device's language changes.
   A guessed one is re-read on every visit, so changing the phone's language
   changes the site with it.

   The guess stays on this device. It is not synced to an account (see
   ncCollect): an account should carry what its owner decided, and a guess
   made on a laptop is not a decision about their phone.

   Nothing is sent anywhere. privacy.html says so. */
(function ncAutoLang() {
  try {
    var chosen = localStorage.getItem('nc_lang');
    var auto = localStorage.getItem('nc_lang_auto') === '1';
    if (chosen && !auto) return;
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'en'];
    var OLD = { 'in': 'id', 'iw': 'he', 'ji': 'yi' };      /* codes some Android builds still report */
    var pick = 'en';
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || '').toLowerCase().split(/[-_]/)[0];
      code = OLD[code] || code;
      if (LANGS[code]) { pick = code; break; }
    }
    if (pick !== chosen) localStorage.setItem('nc_lang', pick);
    localStorage.setItem('nc_lang_auto', '1');
  } catch (e) { /* no storage: lang() answers English, as it always has */ }
})();
/* Somebody picked a language themselves: it is theirs from now on. */
function ncLangChosen() { try { localStorage.removeItem('nc_lang_auto'); } catch (e) {} }
const T = {
  home: { en:"Home" },
  studio: { en:"Studio" },
  trends: { en:"Trend Spotter" },
  ai: { en:"NovaClip AI" },
  editor: { en:"Editor" },
  sniper: { en:"Games" },
  family: { en:"Family" },
  pricing: { en:"Pricing" },
  start_new: { en:"New here?" },
  start_cta: { en:"Start here" },
  nav_start: { en:"Start here" },
  nav_channel: { en:"Channel" },
  nav_create: { en:"Create" },
  nav_learn: { en:"Learn" },
  nav_you: { en:"You" },
  /* THE FLOATING WINDOW — nc-float.js. The rail row, then the picker's own
     words. The rail row is the only one of these that is on screen without
     being asked for, which is why it is worded as a thing rather than as an
     instruction. */
  /* SHORT ON PURPOSE. The rail gives a label one line and clips the rest,
     and "Floating window" came out as "Floating wi…" at 1280px — a row that
     does not finish its own name. "Mini window" fits, and so does every
     translation here; the long version is still said in full in f_win, where
     there is room for it. */
  nav_window: { en:"Mini window" },
  f_win: { en:"Open in a floating window" },
  f_win_d: { en:"It sits over this page. Drag it by the bar, double-tap the bar for half the screen, − parks it at the edge." },
  f_find: { en:"Which tool?" },
  f_half: { en:"Half screen" },
  f_shrink: { en:"Shrink to a bubble" },
  f_full: { en:"Open the full page" },
  f_close: { en:"Close" },
  /* Not decoration. These rows load the Studio bundle a second time, and a
     word in the picker is cheaper than somebody finding out by waiting. */
  f_heavy: { en:"heavier" },
  f_nohit: { en:"Nothing by that name." },
  /* community.html had no key of its own: it was only ever reached from
     links that carried their own words. The picker names it, so it needs
     one. */
  nav_community: { en:"Community" },
  life: { en:"NovaLife" },
  /* The page was called Publish and never published anything — it plans the
     edit, now carries it out, writes the words and holds a reminder. "AI
     Editor" is what it does. Every language is renamed with it; leaving the
     table alone would rename the page in English only. */
  publish: { en:"AI Editor" },
  socials: { en:"Socials" },
  /* MISSING, AND IT SHOWED. NC_NAV looks its labels up by these keys, and
     'games' was never here — so nine rail entries translated and one sat in
     English on every page in every language. */
  /* The Academy: lesson packs other creators wrote. The word is kept close to
     "academy" in most of these because it is the one every language already
     uses for a place you go to learn a craft. */
  academy: { en:"Academy" },
  /* The three walls a parent's rules can put up. Said in the child's language,
     because being stopped in a language you do not read is just a broken page. */
  ui_lock_t: { en:"A parent locked this" },
  ui_lock_b: { en:"This part of NovaClip is switched off for your account. Ask whoever set up the Family Dashboard if you think it should be on." },
  ui_quiet_t: { en:"Not right now" },
  ui_quiet_b: { en:"These are the quiet hours set on your account. NovaClip opens again afterwards — nothing you made has gone anywhere." },
  ui_capped_t: { en:"That is today's time" },
  ui_capped_b: { en:"Your account has a daily limit and you have reached it. It starts again tomorrow." },
  /* Said when a daily ceiling has been reached. Names which one, because "no"
     with no reason reads as a bug. */
  ui_earn_capped: { en:"That is today's NovaCoins from {what}" },
  games: { en:"Games" },
  /* The second line of the profile card when no channel is connected. It was
     the string 'Creator', written straight into the markup. */
  ui_creator: { en:"Creator" },
  /* THE ASK CARD. Six strings, hard-coded in nova-ask.js, on the first thing
     a returning reader sees three seconds into any page. */
  ask_h: { en:"What would you like to do today?" },
  ask_sub: { en:"Type it and I will take you there." },
  ask_ph: { en:"I want to edit a video…" },
  ask_go: { en:"Go" },
  ask_not_now: { en:"Not now" },
  ask_close: { en:"Close" },
  /* THE TEN CATEGORY NAMES, under ccat_ rather than cat_ — the Trend Spotter
     already owns a cat_ block further down this table (cat_football,
     cat_cricket, cat_pop…) and six of its ids are words these ten also use.
     In one object literal the later key wins, so sharing the prefix would have
     handed the rail card the Trend Spotter's wording silently. categories.js
     owns the list; the words live here,
     with every other word on the site, and labelOf() asks for them by id. A
     category somebody typed in themselves is their own text and is handed back
     exactly as typed — translating what a person wrote is not translation. */
  ccat_classic: { en:"Classic" },
  ccat_gaming: { en:"Gaming" },
  ccat_music: { en:"Music" },
  ccat_sport: { en:"Sport" },
  ccat_irl: { en:"Vlogs and everyday" },
  ccat_learning: { en:"Learning and school" },
  ccat_art: { en:"Art and making" },
  ccat_food: { en:"Food" },
  ccat_comedy: { en:"Comedy and sketches" },
  ccat_tech: { en:"Tech" },
  /* THE ASK CARD CHIPS, BY DESTINATION RATHER THAN BY CATEGORY.
     categories.js writes a specific chip for each category — "Edit a gameplay
     clip", "Cut a music video", "Find the flat seconds" — thirty strings, and
     every one of them was English on a Persian page. Thirty into twenty
     languages is six hundred strings for three buttons, so these seven say
     where the chip GOES instead, one per destination, and the specific English
     wording is kept for English. A chip reading "Edit a video" in your own
     language beats one reading "Edit a gameplay clip" in somebody elses. */
  chip_editor: { en:"Edit a video" },
  chip_trends: { en:"Find an idea" },
  chip_ai: { en:"Ask the AI" },
  chip_hype: { en:"Find the slow bit" },
  chip_photo: { en:"Edit a photo" },
  chip_aiedit: { en:"Get it ready to post" },
  chip_games: { en:"Play something" },
  /* The first option of the cyber theme picker, which sat in the top bar in
     English on every page in every language. The twelve theme names below it
     are left as they are: they are names, like NovaCoins. */
  /* NOVACOINS. Kept in English the last two times on the grounds that it is
     the product naming its own thing, like the wordmark. Asked for anyway,
     and the ask is reasonable: it is the label under a number somebody is
     trying to read, not a logo. "Nova" stays — that half IS the name — and
     the coin half is translated or transliterated into the script being
     read, which is what every game currency does. */
  /* THE WELCOME DIALOG, IN TWENTY LANGUAGES.
     It was the last thing on the site still written in English, and it was
     the worst place for that: the first screen of a first visit, before
     anybody has seen a word of the site they came for. Every other dialog
     went through this table years ago; this one was built in a hurry and
     never came back.

     Keys are wel_*. The ones carrying <b> are looked up with innerHTML by
     applyLangText, which is why the markup is inside the string rather than
     around it. wel_cat_hi has a {n} for the reader’s own name and is
     filled in at the moment it is shown. */
  wel_aria: { en:"Welcome to NovaClip" },
  wel_of1: { en:"Step 1 of 3" },
  wel_of2: { en:"Step 2 of 3" },
  wel_of3: { en:"Step 3 of 3" },
  wel_of_par: { en:"For parents" },
  wel_role_h: { en:"Who is using NovaClip?" },
  wel_role_p: { en:"It is built for teenage creators, and parents have their own side of it. This only decides what you are shown first — nothing is hidden either way." },
  wel_role_ct: { en:"I am the creator" },
  wel_role_cs: { en:"The editors, trends, tools and games" },
  wel_role_pt: { en:"I am a parent" },
  wel_role_ps: { en:"Screen time, blocking, comment alerts" },
  wel_par_h: { en:"Here is where to start" },
  wel_par_p: { en:"Everything for you is on one page — <b>Family</b> in the rail. Four things, and they go in this order:" },
  wel_par_1: { en:"<b>Set a PIN.</b> It confirms it is you rather than your child, and it is what keeps the dashboard shut afterwards. You will be asked for it every visit." },
  wel_par_2: { en:"<b>Set the screen time.</b> A daily limit and quiet hours, different for each day of the week if you want." },
  wel_par_3: { en:"<b>Turn on content blocking.</b> Pick what is filtered, then install the Family Shield extension so the same rules apply outside NovaClip too." },
  wel_par_4: { en:"<b>Add your alert email.</b> The scanner reads the newest comments on your child’s uploads and flags harassment to you, with a link to report it." },
  wel_par_go: { en:"Open the Family Dashboard" },
  wel_par_skip: { en:"Look around the site first" },
  wel_name_h: { en:"First — what should we call you?" },
  wel_name_p: { en:"It goes on your profile, your certificates and the top of the rail. It stays on this device unless you make an account." },
  wel_name_ph: { en:"Your name or a handle" },
  wel_cont: { en:"Continue" },
  wel_skip1: { en:"Skip this" },
  wel_cat_h: { en:"And what do you make?" },
  wel_cat_hi: { en:"Nice to meet you, {n}. What do you make?" },
  wel_cat_p: { en:"So the trends, the ideas and the tutors are about your thing and not somebody else’s. You can change it any time from <b>Categories</b>." },
  wel_cat_lbl: { en:"Not on the list? Write it — anything at all" },
  wel_cat_ph: { en:"Warhammer painting, speedcubing, baking…" },
  wel_save: { en:"Save" },
  wel_skip2: { en:"Skip for now" },
  /* THE LINE UNDER EACH CATEGORY NAME, in the welcome’s third screen. The
     names went through the table already as ccat_*; the hints under them did
     not, so the last screen of the welcome was ten Persian headings over ten
     English subtitles. Short by design — they are examples, not sentences. */
  chint_classic: { en:"The plain NovaClip look, no theme" },
  chint_gaming: { en:"Clips, reviews, let’s plays" },
  chint_music: { en:"Covers, production, performance" },
  chint_sport: { en:"Highlights, training, football" },
  chint_irl: { en:"Days, trips, life" },
  chint_learning: { en:"Revision, explainers, study" },
  chint_art: { en:"Drawing, crafts, builds" },
  chint_food: { en:"Cooking, baking, eating" },
  chint_comedy: { en:"Bits, skits, edits" },
  chint_tech: { en:"Phones, PCs, coding" },
  /* ELEVEN KEYS THAT WERE BEING ASKED FOR AND WERE NOT HERE.
     Found by listing every data-t and data-tph on the site and checking it
     against this table. A missing key is silent by design — applyLangText
     leaves the English in place rather than blanking the element — so these
     had simply never translated, on four pages, in nineteen languages, with
     nothing anywhere to say so. The check is worth repeating whenever a
     page grows a new data-t. */
  hist_count: { en:"{n} saved" },
  hist_clear: { en:"Clear history" },
  hist_clear_sure: { en:"Delete everything you have asked? This cannot be undone." },
  ago_now: { en:"just now" },
  ago_min: { en:"{n} min ago" },
  ago_hour: { en:"{n}h ago" },
  ago_day: { en:"{n}d ago" },
  hist_sub: { en:"Everything you have asked a NovaClip AI — the tutors, the Studio, the Coder — newest first, with the answer that came back. It is kept on this device and nowhere else, so clearing your browser data clears it." },
  hist_hint: { en:"Where you asked it, when, and what came back." },
  hist_empty: { en:"Nothing yet. Ask the AI something and it turns up here." },
  ai_swap: { en:"The usual AI ran out of requests, so a different one answered this." },
  par_shield: { en:"Content blocking" },
  par_shield_s: { en:"Blocks unsuitable videos, streams and posts on YouTube, TikTok, Instagram and Twitch. Choose the rules here; the browser shield enforces them." },
  par_shield_plat: { en:"Where it applies" },
  par_shield_cats: { en:"What gets blocked" },
  par_shield_lists: { en:"Your own lists" },
  par_shield_try: { en:"Try it before you trust it" },
  f_shield: { en:"Content blocking on YouTube, TikTok, Instagram and Twitch — nine categories, your own allow and block lists, and a log of what it stopped" },
  pen: { en:"Pen" },
  marker: { en:"Marker" },
  pencil: { en:"Pencil" },
  eraser: { en:"Eraser" },
  /* STUDIO. Every panel in trends-nav.js drew its own English and none of it
     went through here, so the one page carrying the Editor, the AI Editor,
     Photo, the ideas generator, the script writer, the thumbnail maker and
     the analytics read as an English island inside a translated site.

     The AI PROMPTS in that file stay English and are deliberately not here:
     they are instructions to a model, not words anybody reads, and the model
     is told separately which language to answer in. */
  st_ideas_h: { en:"Video Ideas" },
  st_ideas_p: { en:"Six ideas from one subject, each with the hook it needs. Take any of them straight through to Scripts with one press." },
  st_ideas_seed: { en:"What is it about" },
  st_ideas_ph: { en:"a trend, your channel, or anything" },
  sh_any: { en:"Any shape" },
  sh_pov: { en:"POV" },
  sh_talking: { en:"Straight to camera" },
  sh_list: { en:"List or ranking" },
  sh_tutorial: { en:"How-to" },
  sh_react: { en:"Reaction" },
  sh_day: { en:"Day in the life" },
  sh_story: { en:"Story time" },
  sh_ba: { en:"Before and after" },
  sh_challenge: { en:"Challenge" },
  sh_tier: { en:"Tier list" },
  sh_myth: { en:"Myth vs fact" },
  sh_first: { en:"First try or unboxing" },
  sh_skit: { en:"Skit" },
  sh_broll: { en:"Voiceover over footage" },
  st_shape: { en:"Shape" },
  st_shape_any: { en:"Any" },
  st_shape_cam: { en:"Talking to camera" },
  st_shape_list: { en:"List" },
  st_shape_tut: { en:"Tutorial" },
  st_shape_react: { en:"Reaction" },
  st_aud: { en:"Who it is for" },
  st_aud_old: { en:"People who already follow me" },
  st_aud_new: { en:"People who have never seen me" },
  st_i_aud_both: { en:"Both at once" },
  st_i_len: { en:"How long" },
  st_i_len15: { en:"Under 15 seconds" },
  st_i_len30: { en:"15 to 30 seconds" },
  st_i_len60: { en:"30 to 60 seconds" },
  st_i_len180: { en:"One to three minutes" },
  st_i_energy: { en:"Energy" },
  st_i_en_any: { en:"Whatever fits" },
  st_i_en_funny: { en:"Funny" },
  st_i_en_calm: { en:"Calm and quiet" },
  st_i_en_drama: { en:"Something at stake" },
  st_i_en_useful: { en:"Plainly useful" },
  st_i_gear: { en:"What you can film with" },
  st_i_gear_phone: { en:"Just a phone" },
  st_i_gear_edit: { en:"Phone plus editing" },
  st_i_gear_setup: { en:"A proper setup" },
  st_i_count: { en:"How many" },
  st_i_count6: { en:"Six" },
  st_i_count12: { en:"Twelve" },
  st_i_shortlist: { en:"Your shortlist ({n})" },
  st_i_fresh: { en:"{n} new" },
  st_i_remove: { en:"Remove" },
  st_i_dl_list: { en:"Download the shortlist" },
  st_i_dl: { en:"Download them all" },
  st_i_again: { en:"Try again" },
  st_i_dl_ok: { en:"Saved to your downloads." },
  st_i_dl_no: { en:"This browser would not allow the download." },
  st_i_need: { en:"Say what it is about first." },
  st_i_thinking: { en:"Working out what would actually land…" },
  st_i_none: { en:"Nothing came back. Try saying the subject differently." },
  st_i_first: { en:"Opens on" },
  st_i_save: { en:"Save it" },
  st_i_saved_btn: { en:"Saved" },
  st_i_saved: { en:"On your shortlist. It counts towards a certificate." },
  st_i_dupe: { en:"That one is already on your shortlist." },
  st_i_thumb: { en:"Thumbnail" },
  st_i_done: { en:"{n} of them. None is an instruction — pick one and change it." },
  st_ideas_go: { en:"Give me six" },
  st_scripts_h: { en:"Scripts" },
  st_scripts_p: { en:"Turn a trend into something you can actually read out. It writes a hook, the middle and an ending — short, because a short video is what this is for." },
  st_topic: { en:"What is the video about" },
  st_topic_ph: { en:"the trend, or your own idea" },
  st_len: { en:"How long" },
  st_len15: { en:"15 seconds" },
  st_len30: { en:"30 seconds" },
  st_len60: { en:"60 seconds" },
  st_tone: { en:"How it sounds" },
  st_tone_plain: { en:"Straight to the point" },
  st_tone_funny: { en:"Funny" },
  st_tone_story: { en:"Storytime" },
  st_tone_expl: { en:"Explainer" },
  st_write: { en:"Write it" },
  st_copy: { en:"Copy" },
  st_dl: { en:"Download .txt" },
  st_toai: { en:"Send to the AI Editor" },
  st_s_len45: { en:"45 seconds" },
  st_s_len90: { en:"90 seconds" },
  st_s_tone_hyped: { en:"High energy" },
  st_s_tone_calm: { en:"Calm and close" },
  st_s_hook: { en:"How it opens" },
  st_s_hook_any: { en:"Whatever works best" },
  st_s_hook_q: { en:"A question they want answered" },
  st_s_hook_claim: { en:"A bold claim" },
  st_s_hook_cold: { en:"Straight into the action" },
  st_s_hook_num: { en:"Lead with a number" },
  st_s_hook_warn: { en:"Warn them off a mistake" },
  st_s_end: { en:"How it ends" },
  st_s_end_stop: { en:"Just stop" },
  st_s_end_follow: { en:"A reason to follow" },
  st_s_end_comment: { en:"A question worth answering" },
  st_s_end_part2: { en:"Open a part two" },
  st_s_edit: { en:"Edit it here — Copy, Download and the AI Editor all read this box." },
  st_s_need: { en:"Say what the video is about first." },
  st_s_writing: { en:"Writing it beat by beat…" },
  st_s_none: { en:"Nothing came back. Try saying it in fewer words." },
  st_s_beats: { en:"The beat sheet" },
  st_s_onscreen: { en:"On screen" },
  st_s_fits: { en:"— that fits the {n} seconds you asked for." },
  st_s_long: { en:"— {d} seconds over the {n} you asked for. Cut a beat, or keep it and film longer." },
  st_s_short: { en:"— {d} seconds under the {n} you asked for. Room for one more beat if you want it." },
  st_s_ok: { en:"First draft. Change anything — it is yours." },
  st_script: { en:"The script" },
  st_script_ph: { en:"It appears here. Edit it — it is a first draft, not a script." },
  st_thumb_h: { en:"Thumbnails" },
  st_thumb_p: { en:"1280×720, the size YouTube asks for. Drawn on this device — nothing is uploaded and nothing is generated by a model." },
  st_big: { en:"Big words" },
  st_big_ph: { en:"six words or fewer" },
  st_small: { en:"Small words (optional)" },
  st_small_ph: { en:"the bit underneath" },
  st_look: { en:"Look" },
  st_look0: { en:"Cyan on black" },
  st_look1: { en:"Hot pink" },
  st_look2: { en:"Lime on charcoal" },
  st_look3: { en:"Violet gradient" },
  /* The Studio thumbnail maker paints its own background with the image model
     instead of only accepting an upload. */
  st_ai_pic: { en:"Or describe a background and let the AI paint it" },
  st_ai_pic_ph: { en:"a skateboard mid-trick at sunset" },
  st_ai_go: { en:"Generate background" },
  st_ai_busy: { en:"Painting it — this takes 10 to 20 seconds." },
  st_ai_ok: { en:"Painted. Shrink it on screen: if it does not read small, it does not work." },
  st_ai_none: { en:"No image came back. The image model may be busy — the rest of the AI is unaffected." },
  st_ai_need: { en:"Describe the picture first." },
  st_pic: { en:"Your own picture (optional)" },
  st_savepng: { en:"Save the PNG" },
  st_preview: { en:"Preview" },
  st_clipper_p: { en:"Paste a long video and NovaClip watches it, then tells you which moments would work on their own — where each one starts and ends, how strong it is, and what to put in the caption. You get a list of times, not finished clips: you make the cuts yourself. It watches the first six hours unless you choose more, up to twelve, and needs the video to be at least two minutes long. Public YouTube videos only." },
  st_clip_paste: { en:"Paste a YouTube link…" },
  st_clip_find: { en:"Find the clips" },
  st_clip_watching: { en:"Watching…" },
  st_clip_len: { en:"Clip length" },
  st_clip_sort: { en:"Sort by" },
  st_clip_score: { en:"Score" },
  st_clip_time: { en:"Time" },
  st_clip_mine: { en:"This is my own video" },
  st_clip_best: { en:"Best first" },
  st_clip_watch: { en:"Watch this bit" },
  st_clip_close: { en:"Close the player" },
  st_clip_copycap: { en:"Copy the caption" },
  st_clip_copied: { en:"Copied" },
  st_clip_nocopy: { en:"Could not copy" },
  st_clip_inout: { en:"Copy the in/out" },
  st_clip_busy: { en:"Google is watching the whole video. On a long one this takes a minute — it is reading it, not searching for it." },
  st_clip_nothing: { en:"Nothing in that video came back as worth clipping." },
  st_clip_note_mine: { en:"You have told NovaClip this is <b>your own video</b>. The timestamps below are a cut list — take them to the Editor and cut away. If it is not yours, untick that box: what comes back is then a plan for your own version, not something to re-upload." },
  st_clip_note_theirs: { en:"The video stays on YouTube. NovaClip never downloads it, never re-cuts it and never posts it — re-uploading somebody else's video is theirs to allow, not ours, and there is no clip length that makes it legal. What you get is the <b>brief</b>: which moments work, why, and what to say, so you can make your own." },
  st_clip_short: { en:"That video is <b>{d}</b> long, and the clipper needs at least <b>two minutes</b> to work with. Under that there is no long video to find the good part of — the whole thing is already the clip. Paste something longer." },
  st_clip_found: { en:"{n} moments worth cutting" },
  st_clip_found1: { en:"{n} moment worth cutting" },
  st_clip_dur: { en:"{d} long" },
  st_aud_h: { en:"Audio editor" },
  st_aud_p: { en:"Open a sound, drag across the part you mean, and cut it. Fades, normalise, reverse and silence, then save it back out as a WAV. It all happens on this device." },
  st_aud_open: { en:"Open a sound" },
  st_aud_save: { en:"Save as WAV" },
  st_aud_play: { en:"Play" },
  st_aud_playsel: { en:"Play selection" },
  st_aud_stop: { en:"Stop" },
  st_aud_all: { en:"Select all" },
  st_aud_none: { en:"Clear" },
  st_aud_cut: { en:"Cut" },
  st_aud_copy: { en:"Copy" },
  st_aud_paste: { en:"Paste" },
  st_aud_del: { en:"Delete" },
  st_aud_trim: { en:"Trim to it" },
  st_aud_fin: { en:"Fade in" },
  st_aud_fout: { en:"Fade out" },
  st_aud_norm: { en:"Normalise" },
  st_aud_quiet: { en:"Silence" },
  st_aud_rev: { en:"Reverse" },
  st_aud_undo: { en:"Undo" },
  st_aud_redo: { en:"Redo" },
  st_aud_sel: { en:"Selected" },
  st_aud_stereo: { en:"stereo" },
  st_aud_mono: { en:"mono" },
  st_aud_untitled: { en:"Untitled" },
  st_aud_copied: { en:"Copied" },
  st_aud_silent: { en:"That stretch is already silent" },
  st_aud_opening: { en:"Opening…" },
  st_aud_noread: { en:"That file could not be read." },
  st_aud_nodecode: { en:"That is not a sound this browser can open. MP3, WAV, M4A and OGG all work; some .wma and .aiff files do not." },
  st_aud_nosupport: { en:"This browser has no Web Audio, so sound cannot be opened here." },
  st_aud_hint: { en:"Everything happens on this device. Nothing is uploaded, nothing is sent to an AI, and it works with the wifi off." },
  st_aud_selnote: { en:"With nothing selected, Fade, Normalise, Silence and Reverse apply to the whole sound. Cut, Copy, Delete and Trim need a selection." },
  st_aud_pan: { en:"Move along the sound" },
  st_aud_wavelabel: { en:"The sound, drawn. Drag across it to select." },
  st_aud_zoomin: { en:"Zoom in" },
  st_aud_zoomout: { en:"Zoom out" },
  st_post_h: { en:"What you have posted" },
  st_post_p: { en:"Your videos, each with the numbers it earned, a mark out of ten you give it yourself, and what the AI thinks would make the next one better. The mark is yours — a model reading a title and a view count is guessing, and you know which one you rushed." },
  st_post_load: { en:"Load my videos" },
  st_post_looking: { en:"Looking up the channel…" },
  st_post_looking2: { en:"Looking…" },
  st_post_holder: { en:"Your channel name…" },
  st_post_yourmark: { en:"Your mark" },
  st_post_better: { en:"What could be better" },
  st_post_thinking: { en:"Thinking…" },
  st_post_reading: { en:"Reading the numbers…" },
  st_post_likes: { en:"likes" },
  st_post_views: { en:"views" },
  st_post_days: { en:"days ago" },
  st_post_subs: { en:"subscribers" },
  st_post_byviews: { en:"Most views" },
  st_post_bymark: { en:"Your mark" },
  st_post_bynew: { en:"Newest" },
  st_post_connect: { en:"No channel is connected on this device yet. Type the name above, or connect your channel once in the Studio and it fills in by itself." },
  st_post_cant: { en:"<b>What this cannot see.</b> Watch time, retention, impressions and click-through need YouTube’s Analytics API and a sign-in this site does not ask for. Shorts are also missing: the lookup drops anything under 45 seconds. So this is the public half of the picture — enough to compare your own videos against each other, not enough to explain why one of them worked." },
  st_post_none: { en:"Nothing came back for that channel that is longer than 45 seconds." },
  st_post_nochan: { en:"That channel could not be found. Try its exact name." },
  st_post_noworker: { en:"The AI worker address is missing, so channels cannot be looked up." },
  st_post_noreach: { en:"Could not reach the worker: " },
  st_post_noai: { en:"The AI is not loaded on this page." },
  st_post_noanswer: { en:"The AI did not answer. Try again." },
  st_clipper_h: { en:"AI Clipper" },
  st_studio_h: { en:"Studio" },
  st_studio_p: { en:"What this device already knows about your channel. The charts — watch time, retention, where viewers come from — need a YouTube sign-in and live on the full Studio page." },
  st_fact_ch: { en:"Connected channel" },
  st_studio_none: { en:"No channel connected on this device yet. Open the full Studio and sign in with Google once; after that this panel fills in." },
  st_openfull: { en:"Open the full Studio" },
  st_hype_h: { en:"Hype Lab" },
  st_hype_p: { en:"Drop in a video you have already cut. It finds the seconds where attention falls off and puts something there — a punch on the beat, a light wash, words, a music bed. Nothing is uploaded to measure it." },
  st_home: { en:"Studio home" },
  st_ownpage: { en:"Open on its own page" },
  st_editor_p: { en:"The full timeline — cut, trim, text, colour, sound and export. Nothing is uploaded: the footage stays in this browser." },
  st_editor_own: { en:"Short of room? Open the Editor on its own page." },
  st_ai_p: { en:"Drop in a clip and it plans the edit, applies it, and writes the title, description and tags — ready to post to YouTube, TikTok or Shorts." },
  st_ai_own: { en:"Short of room? Open the AI Editor on its own page." },
  st_photo_p: { en:"Crop, retouch, add text and export a still — thumbnails, covers, anything that is a picture rather than a cut. Nothing is uploaded: the image stays in this browser." },
  st_hype_own: { en:"Short of room? Open Hype Lab on its own page." },
  st_photo_own: { en:"Short of room? Open the Photo editor on its own page." },
  /* THE STUDIO MENU, REGROUPED. English and Indonesian; every other language
     reads the English until somebody who speaks it writes the line. The tabs
     inside one menu row: Studio holds Overview and What you posted, and
     Video Planner holds Ideas, Scripts and Thumbnails. */
  st_plan_h: { en:"Video Planner" },
  st_plan_why: { en:"Ideas, scripts and thumbnails for your next video" },
  st_tab_ideas: { en:"Ideas" },
  /* Two rows added to that menu. AI Editor takes its name from the key
     "publish" above, which already says it in every language. */
  st_postall_h: { en:"Post everywhere" },
  st_postall_why: { en:"Post one video to YouTube, TikTok and Instagram, now or later" },
  st_clear: { en:"Clear" },
  st_clear_sure: { en:"Clear what is written here? This cannot be undone." },
  st_ed_saving: { en:"Saving your project…" },
  st_ed_unsaved: { en:"Your newest edits could not be saved. Leave the editor and lose them?" },
  st_postall_missing: { en:"This tool did not load. Reload the page." },
  st_aied_why: { en:"Say what you want and the AI plans the edit" },
  st_aied_p: { en:"Say what you want changed. The AI reads your timeline and plans the edit with NovaClip's own tools. Nothing changes until you press Apply." },
  st_tab_over: { en:"Overview" },
  st_tab_posted: { en:"What you posted" },
  st_trends_h: { en:"Trend Spotter" },
  st_back: { en:"Back to NovaClip" },
  st_heat_hot: { en:"hot" },
  st_heat_rising: { en:"rising" },
  st_heat_steady: { en:"steady" },
  ts_found: { en:"Rising in {q}" },
  ts_found_sub: { en:"Momentum is how fast it is climbing. Crowded is how thoroughly the big channels got there first — low is the one you want. The scores are the AI's estimate from the articles it read, not measured numbers." },
  ts_slow: { en:"The scan took too long, so it was stopped. Try again, or type something more exact." },
  ts_secs: { en:"{s} seconds. This can take over a minute." },
  ts_nosrc: { en:"No article found for this one. Treat it as a guess." },
  ts_m_mom: { en:"Momentum" },
  ts_m_crowd: { en:"Crowded" },
  ts_m_fit: { en:"Fits you" },
  ts_b_hot: { en:"HOT" },
  ts_b_rising: { en:"RISING" },
  ts_b_breakout: { en:"BREAKOUT" },
  ts_b_opportunity: { en:"GAP" },
  ts_open: { en:"Open" },
  ts_close: { en:"Close" },
  ts_why: { en:"Why it is moving" },
  ts_numbers: { en:"The numbers" },
  ts_make: { en:"What you could make" },
  ts_where: { en:"Where to put it" },
  ts_best: { en:"BEST" },
  ts_hooks: { en:"Opening lines" },
  ts_hooks_sub: { en:"Said out loud in the first two seconds, not written on the thumbnail." },
  ts_opps: { en:"The gaps" },
  ts_opps_sub: { en:"Climbing, and the big channels have not covered it properly yet. This is where a small channel actually wins." },
  ts_recent: { en:"You looked at" },
  ts_badge: { en:"✦ AI-POWERED TREND DISCOVERY" },
  ts_sub: { en:"Find what's trending before everyone else." },
  ts_lede: { en:"Enter your niche and NovaClip AI finds rising trends, the gaps nobody has covered yet, and video ideas worth making." },
  ts_scan: { en:"Scan for Trends" },
  ts_hint: { en:"Press Enter or pick one below" },
  ts_ai: { en:"✦ NovaClip AI trend analysis" },
  ts_ai_ready: { en:"Ready" },
  ts_ai_scanning: { en:"Scanning" },
  ts_ai_done: { en:"Done" },
  ts_ai_error: { en:"Could not reach it" },
  ts_step1: { en:"Reading what is actually out there…" },
  ts_step2: { en:"Working out what you could make from it…" },
  ts_step3: { en:"Putting it on the radar…" },
  ts_radar: { en:"Trend Radar" },
  ts_radar_sub: { en:"Closer to the middle means moving faster. Click a signal to open it." },
  ts_radar_idle: { en:"idle · waiting for a niche" },
  ts_radar_scanning: { en:"sweeping…" },
  ts_radar_found: { en:"{n} signals in {q}" },
  ts_empty_h: { en:"Your trend radar is waiting." },
  ts_empty_p: { en:"Type a niche above to find out what is starting to rise." },
  st_trends_p: { en:"What is genuinely rising in your niche right now, read off live search results rather than remembered. Every card says why it is moving and one video you could make from it." },
  st_niche: { en:"Your niche, in your own words" },
  st_niche_ph: { en:"mechanical keyboards, not just \"tech\"" },
  st_when: { en:"How recent" },
  st_when_week: { en:"This week" },
  st_when_month: { en:"This month" },
  st_when_season: { en:"Last three months" },
  st_size: { en:"Your channel" },
  st_size_small: { en:"Small — only what I can reach" },
  st_size_any: { en:"Any size" },
  st_scan: { en:"Scan my niche" },
  st_scanning: { en:"Reading what is out there…" },
  st_scan_need: { en:"Type your niche first — the narrower the better." },
  st_no_ai: { en:"The AI helper did not load on this page." },
  st_no_reach: { en:"Could not reach the AI. Check your connection." },
  st_scan_shape: { en:"The AI answered in a shape this panel could not read." },
  st_scan_none: { en:"Nothing came back for that niche. Try wording it differently." },
  st_scan_ok: { en:"{n} found, and this one counts towards a certificate." },
  st_to_ideas: { en:"Turn into ideas" },
  st_to_script: { en:"Write a script" },
  st_copied: { en:"Copied." },
  st_sources: { en:"Read from:" },
  /* Shown under a scan that asked for live search and did not get one, so an
     ungrounded answer is never presented as a searched one. */
  tr_onnow: { en:"your free trial is running" },
  f_screen: { en:"Screen time day by day — and the breaks it has already made them take" },
  f_chats: { en:"The questions they have asked the AI tutors. From age 16, only how many" },
  f_pin: { en:"A 5-digit PIN checked on our server, so it is your dashboard and not theirs" },
  f_onecard: { en:"One payment instead of two" },
  f_cancel: { en:"Cancel any time — both halves stop together" },
  f_nothing: { en:"Nothing your child makes is ever uploaded — editing happens on their own device" },
  tr_start: { en:"Your 4 free weeks of NovaClip start now. Everything is unlocked." },
  tr_end: { en:"Your free weeks have ended. Everything you made is still yours." },
  tr_days: { en:"days left" },
  tr_see: { en:"See plans" },
  st_nolive_quota: { en:"That is this week's live scan used. The scan below still ran \u2014 from what the AI already knows, not from the web today. A fresh live scan comes back on Monday." },
  st_nolive: { en:"No live search this time \u2014 this scan comes from what the AI already knows, not from the web today." },
  ui_novacoins: { en:"NovaCoins" },
  ui_skin_none: { en:"Cyber theme — none" },
  /* THE TWELVE CYBER THEME NAMES.
     Left in English when the rest of the picker was translated, on the
     reasoning that they are names like NovaCoins. They are not: NovaCoins is
     the product calling its own thing something, and these are descriptions —
     a void, a blood moon, a solar flare — which is why somebody reading the
     list wants them in their own language.

     The genre words stay recognisable rather than being forced into a native
     equivalent that does not exist: cyberpunk, synthwave, vaporwave, matrix,
     holo, xenon and titanium are loanwords nearly everywhere, transliterated
     where the script changes. What gets translated is the half that means
     something — Bloodmoon, Midnight, Ghost, Sunset, Void.

     The English in NC_SKINS stays as the fallback, for the moment before this
     table is reachable and for a language with no entry. */
  skin_void: { en:"Void Cyber" },
  skin_cyberpunk: { en:"Neo Cyberpunk" },
  skin_synthwave: { en:"80s Synthwave" },
  skin_matrix: { en:"Matrix Terminal" },
  skin_crimson: { en:"Bloodmoon Protocol" },
  skin_glitch: { en:"Chromatic Holo" },
  skin_midnight: { en:"Midnight Electric" },
  skin_sunset: { en:"Neon Sunset" },
  skin_solar: { en:"Solar Flare" },
  skin_vaporwave: { en:"Vaporwave Dream" },
  skin_biopunk: { en:"Bio-Xenon" },
  skin_stealth: { en:"Ghost Titanium" },
  eyebrow: { en:"For teen creators · 13–18" },
  startchannel: { en:"Start your channel →" },
  seerewards: { en:"See the rewards" },
  meta_ai: { en:"AI tutors on call" },
  meta_editor: { en:"browser editor" },
  meta_rewards: { en:"quests & rewards" },
  scrolldown: { en:"▼ SCROLL" },
  background: { en:"Background" },
  language: { en:"Language" },
  welcome: { en:"Welcome to NovaClip!" },
  card_ai: { en:"NovaClip AI" },
  card_ai_d: { en:"Three tutors — YouTube, Space and Business — answer in your language, tuned for teen creators." },
  card_ana: { en:"Analytics" },
  card_ana_d: { en:"Your channel's own numbers, straight from YouTube." },
  card_quest: { en:"Rewards and Achievements" },
  card_quest_d: { en:"Ask the AI, edit a clip, top a games board — it all feeds one XP bar. Hit the milestones, bank real rewards." },
  footer: { en:"Classic app with quizzes and streaks" },
  loading: { en:"Loading NovaClip…" },
  skip: { en:"Skip to content" },
  sec_learn: { en:"01 — Learn & build" },
  builtby: { en:"© 2026 NovaClip · Built by Amir K." },
  signin: { en:"Sign in with Google" },
  signout: { en:"Sign out" },
  t_stats: { en:"My analytics" },
  t_trend: { en:"Trending topics" },
  studio_h: { en:"NovaClip Studio" },
  hero_line1: { en:"Run your <b class=\"n\">channel</b>" },
  hero_line2: { en:"like a <b class=\"m\">game.</b>" },
  sec1_tag: { en:"LEARN & BUILD" },
  /* ------------------------------------------------------------------
     WHAT THE SITE IS — the explainer section on index.html.
     ------------------------------------------------------------------
     The landing page sold the feeling and never said the thing. Somebody
     arriving cold read "Run your channel like a game", then Smart Coaching,
     and Every action earns — and could leave without learning
     that there is a video editor in it, or a trend scanner, or a clipper
     that watches a five-hour stream. This section says it, in the page's
     own voice and with its own furniture, before the three that were
     already there.

     THE EIGHT ROWS NAME THEMSELVES THROUGH KEYS THAT ALREADY EXIST —
     st_trends_h, st_scripts_h, editor, st_clipper_h, photo, st_hype_h,
     st_studio_h, ai. Those are the rails' own words for the same tools, in
     all twenty languages, so the landing page cannot end up calling
     something by a name the rest of the site does not use. Only the lines
     under them are new.
     ------------------------------------------------------------------ */
  sec_what: { en:"What it is" },
  what_h: { en:"One tab,<span class='thin'>the whole channel.</span>" },
  /* "one caption that fits every platform", not "posts for you". publish.html
     and crosspost.js both say plainly that a site with no server cannot
     upload anything while its tab is shut, and the landing page is the worst
     possible place to start claiming otherwise. */
  what_lead: { en:"Everything a channel needs, in a browser tab, with nothing to install. Find what is rising, turn it into a script, cut the video, pull the best moments out of a long stream, write one caption that fits every platform — then read the numbers and make the next one better." },
  w_trends: { en:"What is actually rising in your niche, today." },
  w_scripts: { en:"A trend becomes titles, hooks and a script." },
  w_editor: { en:"Cut, grade, caption and export — in the tab." },
  w_clipper: { en:"Paste a long YouTube video, up to twelve hours. Get the times worth cutting." },
  w_photo: { en:"Retouch a frame into a 1280x720 thumbnail." },
  w_hype: { en:"The seconds where a finished edit loses people." },
  w_studio: { en:"Your views, your watch time, and what to change next." },
  w_ai: { en:"Three tutors, in your language, built for teen creators." },
  /* ------------------------------------------------------------------
     CARRYING A PICTURE INTO THE EDITOR — nc-handoff.js.
     The chip in the Photo tool's bar, what it says when it has done its
     job, and the word on the veil the editor throws up when something is
     being dragged over it.
     ------------------------------------------------------------------ */
  hx_toeditor: { en:"To editor" },
  hx_toeditor_d: { en:"Drag this onto the editor, or press it to send the picture there" },
  hx_drop: { en:"Drop it here" },
  hx_sent: { en:"Sent to the editor." },
  /* Not "sent". Nothing received it yet, and saying otherwise is the kind of
     small lie that costs trust the first time somebody goes looking. */
  hx_waiting: { en:"Ready — it will be there when you open the editor." },
  hx_failed: { en:"That could not be sent." },
  /* ------------------------------------------------------------------
     WHERE TO START — the second explainer on index.html.
     ------------------------------------------------------------------
     "What it is" above says what the site has. This says what to DO with
     it, which is the other question somebody arrives with and the one the
     page answered least: a list of tools is not an instruction, and the
     commonest reason a creator account goes quiet is not knowing what the
     next move is.

     Five steps, each one handing over to the next, and each named with the
     rail's own key for that tool so the instruction and the thing it points
     at cannot end up with different names. Only the five lines are new.
     ------------------------------------------------------------------ */
  sec_start: { en:"Where to start" },
  start_h: { en:"Five steps,<span class='thin'>one video out.</span>" },
  start_lead: { en:"You do not need an idea to start. Start with what is already climbing in your niche, and every step hands you the next one." },
  s_trends: { en:"Type your niche. See what is climbing today." },
  s_scripts: { en:"Turn one of them into a title, a hook and the words." },
  s_editor: { en:"Cut it, add the music, add the captions." },
  s_photo: { en:"Pull a frame out of it and make the thumbnail." },
  s_studio: { en:"Post it, then come back and read what happened." },
  sec1_h1: { en:"Smart<span class='thin'>Coaching</span>" },
  /* NOT READ ANY MORE. sec1_h1 above now carries both lines as markup,
     the way play_h and nums_h always did. Left in place rather than
     deleted: it costs one line and nothing has to be checked. */
  sec1_h2: { en:"Coaching" },
  sec2_tag: { en:"FIGHT FAIR" },
  /* NOT READ ANY MORE. sec2_h1 above now carries both lines as markup,
     the way play_h and nums_h always did. Left in place rather than
     deleted: it costs one line and nothing has to be checked. */
  sec2_h2: { en:"Fights" },
  coach1: { en:"Channel Coach" },
  coach2: { en:"Space Tutor" },
  coach3: { en:"Money Tutor" },
  coach1d: { en:"Titles, hooks, growth that actually works" },
  coach2d: { en:"Turn curiosity into content people watch" },
  coach3d: { en:"Side hustles and smart moves, explained simply" },
  e_media: { en:"Media" },
  e_effects: { en:"Effects" },
  e_audio: { en:"Audio" },
  e_memes: { en:"Memes" },
  e_text: { en:"Text" },
  e_voice: { en:"Voice" },
  e_import: { en:"⊕ Import media" },
  e_effects_h: { en:"Effects & filters" },
  e_memes_h: { en:"Meme search" },
  e_text_h: { en:"Text overlay" },
  e_voice_h: { en:"AI voiceover" },
  e_clip_h: { en:"Selected clip" },
  e_filter: { en:"Filter" },
  e_trans: { en:"Transition in" },
  e_export: { en:"Export" },
  analytics: { en:"Analytics" },
  analytics_h: { en:"Analytics" },
  analytics_sub: { en:"Your channel's own numbers, straight from YouTube." },
  analytics_hint: { en:"Connect your channel to load your analytics." },
  studio_sub: { en:"Connect your channel and scout the competition." },
  t_trend_d: { en:"See what is blowing up on YouTube right now." },
  t_analytics: { en:"Full analytics" },
  t_analytics_d: { en:"Your channel's own numbers, straight from YouTube." },
  fight: { en:"Fight!" },
  ai_h: { en:"NovaClip AI" },
  /* ===== PROGRESS PAGE ===== */
  profile: { en:"Profile" },
  progress: { en:"Progress" },
  prog_h: { en:"Your progress" },
  prog_sub: { en:"Everything you have earned in one place — NovaCoins, rewards, achievements, the skills that count towards a certificate, and your AI chat history." },
  prog_rewards_d: { en:"The points half of each certificate. The reps are listed beside the prices." },
  prog_ach_d: { en:"Milestones you have passed." },
  prog_skills: { en:"Certificate skills" },
  prog_skills_d: { en:"Hands-on work counts towards a NovaClip Creator Certificate. NovaCoins alone are not enough — these are the reps." },
  prog_hist_d: { en:"Your recent questions to the AI tutors." },

  /* ===== HOME PAGE: ticker, play & earn, stats, closing block, vibe switch ===== */
  ticker: { en:"<b>AI TUTORS</b> · <i>VIDEO EDITOR</i> · <b>TREND RADAR</b> · <i>GAMES</i> · <u>ANALYTICS</u> · <b>REWARDS</b> · " },
  sec_play: { en:"02 — Play & earn" },
  play_h: { en:"Every action<span class='thin'>earns.</span>" },
  xp_progress: { en:"YOUR PROGRESS" },
  rw1_t: { en:"Basic Certificate" },
  rw1_d: { en:"The points half. The rest is work you have done." },
  rw2_t: { en:"Advanced Certificate" },
  rw2_d: { en:"Takes more finished work than Basic." },
  rw3_t: { en:"Master Certificate" },
  rw3_d: { en:"Earned, never bought." },
  sec_nums: { en:"By the numbers" },
  nums_h: { en:"Built<span class='thin'>Different</span>" },
  st_languages: { en:"Languages" },
  st_games: { en:"Games" },
  st_downloads: { en:"Downloads" },
  st_tools: { en:"Tools" },
  st_free: { en:"Free" },
  final_h: { en:"Your channel's <span class='g'>next level</span><br>starts in a tab." },
  final_p: { en:"Free to start. No downloads. Just you, the tools, and the grind." },
  final_btn: { en:"Open the Studio →" },
  credits_btn: { en:"Credits" },
  credits_note: { en:"The 3D models, animations and sounds in NovaClip — and who made them." },
  /* ---- Strike Arena ----
     The whole lobby was untranslated: every other page switched to Persian and
     this one stayed in English, because game.html had not a single data-t on
     it. These are the strings you actually read before deploying. */
  g_sub: { en:"10 fighters. 5 minutes. Capture kills across a bright city battlefield. Earn NovaCoins and top the board for the MVP bonus." },
  ai_hi: { en:"Hey! Ask me anything about growing your channel." },
  ai_sub: { en:"Ask about titles, thumbnails, ideas — anything." },
  ai_start: { en:"New chat" },
  ai_ph: { en:"Ask NovaClip anything…" },
  g_5v5: { en:"5v5 · Eliminate the enemy team" },
  g_carrying: { en:"Carrying: {w}. Click another to swap it in." },
  g_and: { en:" and " },
  g_pick2: { en:"Pick two weapons." },
  g_easy: { en:"EASY" },
  g_easy_d: { en:"Chill bots · 2 pts/kill · MVP +10" },
  g_med: { en:"MEDIUM" },
  g_med_d: { en:"Tough bots · 5 pts/kill · MVP +20" },
  g_hard: { en:"HARD" },
  g_hard_d: { en:"Deadly bots · 10 pts/kill · MVP +50" },
  g_rank: { en:"RANKED" },
  g_rank_d: { en:"Elite bots · 15 pts/kill · MVP +80" },
  g_map: { en:"CHOOSE YOUR MAP" },
  g_two: { en:"YOUR TWO WEAPONS" },
  g_two_d: { en:"(swap with 1 / 2 or the scroll wheel in game)" },
  g_mods: { en:"MODIFICATIONS" },
  g_mods_d: { en:"Fit attachments. Every one of them trades something away." },
  g_done: { en:"Done" },
  g_who: { en:"WHO ARE YOU PLAYING WITH" },
  g_rand: { en:"Random players" },
  g_rand_d: { en:"Get matched with anyone online, on this map" },
  g_fr: { en:"Friends only" },
  g_fr_d: { en:"Share a code — nobody else can join" },
  g_bots: { en:"Bots only" },
  g_bots_d: { en:"Offline practice, no other people" },
  g_newcode: { en:"New code" },
  g_deploy: { en:"Deploy" },
  g_controls: { en:"Controls" },
  g_reset: { en:"Reset to defaults" },
  photo: { en:"Photo" },
  theme: { en:"Theme" },
  theme_light: { en:"Light" },
  theme_dark: { en:"Dark" },
  theme_system: { en:"System" },
  vibe: { en:"Vibe" },
  vibe_normal: { en:"Normal" },
  vibe_genz: { en:"Gen\u00a0Z" },

  quests: { en:"Rewards" },
  achievements: { en:"Achievements" },
  /* The label on the bar's Ask button. tr() returns an empty string for a key
     it has never heard of, so a button labelled from a missing key is a blank
     button — which is why this is here rather than left in English. */
  ui_pick_cat: { en:"Pick a category" },
  asknova: { en:"Ask Nova" },
  categories: { en:"Categories" },
  history: { en:"History" },
  ask: { en:"Ask" },
  thumb: { en:"Thumbnail" },
  coach: { en:"Coach" },
  director: { en:"Video director" },
  clips: { en:"Clip finder" },
  titles: { en:"Title tester" },
  seo: { en:"SEO" },
  video: { en:"Video maker" },
  trend_h: { en:"Trend Spotter" },
  trend_p: { en:"Type your niche and drop the radar — NovaClip AI predicts what's about to blow up." },
  niche_ph: { en:"Your niche (e.g. Minecraft, cooking, football)" },
  scan: { en:"Scan for trends" },
  scanning: { en:"Scanning the airwaves..." },
  how1: { en:"Type your niche" },
  how2: { en:"The radar sweeps the trends" },
  how3: { en:"Get 6 rising video ideas" },
  recent: { en:"Recent scans" },
  /* ---------------------------------------------------------------------
     THE ACADEMY, IN TWENTY LANGUAGES
     Every other page on this site turns over when the language changes and
     this one did not: its twenty-two keys existed in the markup and in no
     table, and tr() answers '' for a key it does not know, which the apply
     loop reads as "nothing to write" and leaves the English in place. So a
     reader in Portuguese got the whole Academy in English — the one page
     where somebody is deciding whether to spend money.
     --------------------------------------------------------------------- */
  ac_title: { en:"The Academy" },
  ac_sub: { en:"Lesson packs made by NovaClip creators, for NovaClip creators. Everything here was written by somebody who earned the certificate first — and everything here is a thing you read and keep, not a call you book. There are no live sessions and no messages, by design." },
  ac_learn: { en:"Learn" },
  ac_teach: { en:"Teach" },
  ac_coins: { en:"NovaCoins" },
  ac_filter: { en:"What do you want to get better at" },
  ac_all: { en:"Everything" },
  ac_prof: { en:"Your teaching profile" },
  ac_p_name: { en:"The name you teach under" },
  ac_p_tag: { en:"One line under your name" },
  ac_p_bio: { en:"About you. What you make, how you learnt it, what you are good at." },
  ac_p_save: { en:"Save profile" },
  ac_t_title: { en:"What does this teach? Say it the way somebody would search for it" },
  ac_t_blurb: { en:"One line about what they get" },
  ac_t_desc: { en:"What is inside it. Everybody can read this part — it is what sells it." },
  ac_t_cat: { en:"Category" },
  ac_t_level: { en:"Who is it for" },
  ac_t_price: { en:"Price" },
  ac_t_coins: { en:"Or NovaCoins" },
  ac_t_body: { en:"The lesson itself. Steps, in order, in your own words." },
  ac_publish: { en:"Put it up" },
  ac_yours: { en:"Your lessons" },
};

/* ===== TRENDS PAGE — rebuilt from scratch as a translated static page =====
   Kept as its own table and merged in, so the giant translation block below
   doesn't drown the rest of the dictionary. All values are UI labels the
   page tags with data-t. */
const TR_T = {
  tr_sub: { en:"See what's rising across YouTube right now." },
  tr_demo: { en:"Demo data — nothing leaves your browser." },
  tr_updated: { en:"Updated just now" },
  tr_search: { en:"Search trends…" },
  tr_all: { en:"All categories" },
  tr_views: { en:"Views" },
  tr_growth: { en:"Growth" },
  tr_cat: { en:"Category" },
  tr_7d: { en:"7-day change" },
  tr_rising: { en:"Rising" },
  tr_falling: { en:"Falling" },
  tr_chart: { en:"Weekly views — top 8" },
  tr_detail: { en:"Trend deep-dive" },
  tr_week: { en:"In the last week" },
  tr_week_views: { en:"Weekly views" },
  tr_growth_week: { en:"Growth vs last week" },
  tr_act7: { en:"7-day activity" },
  tr_no: { en:"No trends match your search" },
  tr_top: { en:"Top trend views" },
  tr_active: { en:"Active topics" },
  tr_gainer: { en:"Fastest gainer" },
  tr_opp: { en:"Opportunity" },
  tr_opp_s: { en:"An opportunity score weighs growth speed against competition. Higher is a better bet right now." },
  tr_create: { en:"Create Video →" },
  tr_vs: { en:"vs last week" },
  cat_cricket: { en:"Cricket" },
  cat_snooker: { en:"Snooker" },
  cat_gaming: { en:"Gaming" },
  cat_football: { en:"Football" },
  cat_sports: { en:"Sports" },
  cat_tech: { en:"Tech" },
  cat_music: { en:"Music" },
  cat_dance: { en:"Dance" },
  cat_travel: { en:"Travel" },
  cat_food: { en:"Food" },
  cat_pop: { en:"Pop Culture" },
  cat_science: { en:"Science" },
  cat_edu: { en:"Education" },
  cat_design: { en:"Design" },
  cat_comedy: { en:"Comedy" },
  cat_history: { en:"History" },
  cat_art: { en:"Art" },
  cat_fashion: { en:"Fashion" },
  cat_beauty: { en:"Beauty" },
  cat_nature: { en:"Nature" },
  cat_pets: { en:"Pets" },
  cat_animals: { en:"Animals" },
  cat_finance: { en:"Finance" },
  cat_business: { en:"Business" },
  cat_career: { en:"Career" },
  cat_drink: { en:"Food & Drink" }
};
Object.assign(T, TR_T);

/* ===== PRICING PAGE — visible chrome translated, checkout JS left alone ===== */
const PR_T = {
  plans: { en:"Plans &" },
  price_sub: { en:"Everything a teenager needs to make videos is free, and stays free. Parents pay for the part that looks after them — and no video ever leaves the device it was made on. Everything is unlocked for your first four weeks, with no card. A plan you buy here is charged straight away." },
  currency: { en:"Currency" },
  monthly: { en:"Monthly" },
  yearly: { en:"Yearly" },
  twomonths: { en:"2 months free" },
  onetime: { en:"One-time" },
  certs: { en:"certificates" },
  permonth: { en:"/month" },
  peronce: { en:"one-time" },
  fam_dash: { en:"Family Dashboard" },
  /* WAS kids_up, "Kids' Tools Upgrade". This site is for 13 to 18 year olds —
     the sentence directly above the plans says "everything a teenager needs" —
     and it was selling them a plan with "Kids'" in the name in all twenty
     languages. The key is renamed with the value so nothing is left pointing
     at a name that is gone. The cart matches on data-plan, not on this, so
     renaming it cannot strand a cart. */
  creator_tools: { en:"Creator Tools" },
  fam_bundle: { en:"Family Bundle" },
  cert_basic: { en:"Basic Certificate" },
  cert_adv: { en:"Advanced Certificate" },
  cert_master: { en:"Master Certificate" },
  bestvalue: { en:"BEST VALUE" },
  toptier: { en:"TOP TIER" },
  cta_family: { en:"Get the Family plan" },
  cta_upgrade: { en:"Upgrade tools" },
  cta_bundle: { en:"Get the bundle" },
  cta_basic: { en:"Get Basic" },
  cta_adv: { en:"Get Advanced" },
  cta_master: { en:"Get Master" },
  f1: { en:"Parental controls & PIN access" },
  f2: { en:"Activity overview of your kid's usage" },
  f3: { en:"Harassment comment scanner" },
  f4: { en:"Opens the comment on YouTube, so you can report it there" },
  f5: { en:"No adverts anywhere — not for your child, and not for you" },
  f6: { en:"Priority AI answers" },
  f7: { en:"Longer editor exports" },
  f8: { en:"Extra effects & transitions" },
  f9: { en:"No watermark on your exports" },
  /* The fifth thing ncProHas('tools') gates: analytics.html shows one rating
     free and all of them to Tools (renderRatings), and no plan said so. */
  ui_av_shop: { en:"Avatar shop" },
  ui_av_tospend: { en:"{n} to spend" },
  ui_av_buy: { en:"Get {e} for {n}" },
  ui_av_got: { en:"{e} is yours." },
  ui_av_short: { en:"{n} more NovaCoins and it is yours." },
  ui_av_free: { en:"Free to everyone" },
  ui_av_earned: { en:"Earned" },
  ui_av_yes: { en:"Buy it" },
  ui_av_yours: { en:"Your avatar" },
  ui_av_tap: { en:"Tap to change or buy one" },
  /* the video background, chosen in categories.html */
  ui_bv_h: { en:"Your own video behind the site" },
  ui_bv_p: { en:"Pick a finished edit and it plays, blurred and quiet, behind every page. It stays on this device — nothing is uploaded." },
  ui_bv_pick: { en:"Choose a video" },
  ui_bv_off: { en:"Remove" },
  ui_bv_none: { en:"No video chosen yet." },
  ui_bv_on: { en:"Playing behind the site — {n}." },
  ui_bv_big: { en:"That one is {n}. The limit is 60 MB, so every page keeps opening fast." },
  ui_bv_fail: { en:"This browser would not store the video." },
  /* the daily streak — fifteen minutes makes a day count */
  ui_st_h: { en:"Daily streak" },
  ui_st_d: { en:"Fifteen minutes on NovaClip makes the day count. Miss a day and the count starts again at one." },
  ui_st_now: { en:"{n}-day streak" },
  ui_st_zero: { en:"No streak running. Fifteen minutes today starts one." },
  ui_st_today: { en:"{m} of 15 minutes today" },
  ui_st_done: { en:"Today counts. Come back tomorrow to keep it going." },
  ui_st_best: { en:"Best so far: {n} days" },
  ui_st_got: { en:"{n} days in a row." },
  f10: { en:"Family Dashboard included" },
  f11: { en:"Creator Tools included" },
  f12: { en:"Priority support" },
  f13: { en:"Entry NovaClip Creator Certificate" },
  f14b: { en:"Earned, not bought" },
  f14: { en:"— issues at 150 NovaCoins once you have exported 3 videos, run 3 trend scans and used the AI tutors" },
  f14a: { en:"— issues at 600 NovaCoins once you have exported 10 videos, saved 5 ideas and reviewed your analytics" },
  f14m: { en:"— issues at 1500 NovaCoins once you have exported 25 videos, run 20 scans and finished 3 rounds in the games" },
  f15: { en:"Shareable on socials & CVs" },
  f16: { en:"Verified badge on your profile" },
  f17: { en:"Everything in Basic" },
  f18: { en:"Portfolio review by a mentor" },
  f19: { en:"Gold verified badge" },
  f20: { en:"Everything in Advanced" },
  f21: { en:"Featured creator showcase" },
  f22: { en:"Priority support & 1:1 session" },
  f23: { en:"Platinum verified badge" }
};
Object.assign(T, PR_T);

/* ===== PARENT DASHBOARD — visible chrome translated ===== */
const PAR_T = {
  par_sub: { en:"Parental controls for NovaClip. See what your kid is working on, and scan their YouTube comments for harassment when you want to. There are no adverts, for them or for you." },
  par_access: { en:"Parent access" },
  par_access_s: { en:"First time: confirm your email and set a 5-digit PIN. You need the PIN every visit; if you forget it, a code is emailed to you." },
  par_only: { en:"Parents only." },
  par_setup_note: { en:"The code shows that you can open this email address. It cannot show who you are, so use an address your child cannot open." },
  par_step1: { en:"Confirm your email" },
  par_chat16: { en:"From age 16, this page shows how many AI questions they asked, not the questions themselves." },
  par_sendcode: { en:"Send confirmation code" },
  par_age: { en:"Your child's age" },
  par_activity: { en:"Activity overview" },
  par_activity_s: { en:"Live from this device's NovaClip usage." },
  par_pts: { en:"NovaCoins earned" },
  par_chats: { en:"AI chats" },
  par_scans: { en:"trend scans" },
  par_unlocks: { en:"rewards unlocked" },
  par_recent_ai: { en:"Recent AI activity" },
  par_scanner: { en:"Comment safety scanner" },
  par_scanner_s: { en:"Scans the newest comments on your kid's uploads for harassment or bullying. Uses the YouTube connection made in Analytics." },
  par_scan_btn: { en:"Scan latest comments" },
  par_ads: { en:"NovaClip plans" },
  par_ads_s: { en:"Our own plans. Nobody pays to be shown here." },
  par_ads_p: { en:"There is no advertising anywhere on NovaClip. This card lists our own plans, and it is only on this page, not in your child's tools, games or editor." },
  par_billing: { en:"Plans & billing" },
  par_billing_s: { en:"Manage your NovaClip subscription. Everything here sits behind your parent PIN." },
  par_savedcard: { en:"Saved card" },
  par_removecard: { en:"Remove card" },
  par_savecardbtn: { en:"Save payment method" },
  par_unlock: { en:"Unlock" },
  par_forgot: { en:"Forgot PIN?" },
  par_reset: { en:"Reset PIN" }
};
Object.assign(T, PAR_T);

/* ===== SHARED POPUP UI =====
   Age gate, suspension screen, screen-time lock, profile dialog, quest/achievement
   panels and the toast strings all used to be hardcoded English. They render from
   JS (no data-t possible), so they translate through tr() like everything else.
   Tokens: {n} number, {unit} singular/plural unit, {t} time, {link} anchor HTML,
   {p} points, {goal} reward name. */
const UI_T = {
  ui_cancel: { en:"Cancel" },
  ui_save: { en:"Save" },
  ui_continue: { en:"Continue" },
  ui_got_it: { en:"Got it" },
  ui_age_yes: { en:"Yes, I am {n}" },
  ui_age_no: { en:"No, change it" },
  ui_age_q: { en:"How old are you?" },
  ui_age_aria: { en:"Your age" },
  ui_age_report: { en:"I put the wrong number in — report it" },
  ui_age_u_t: { en:"Thanks for being honest." },
  ui_age_u_b: { en:"NovaClip is for people aged 13 and over, so it is not open to you yet. If the number was a mistake, use the link below and a person will read it." },
  ui_fam_dash: { en:"Open the Family Dashboard" },
  ui_age_o_t: { en:"You are over 18." },
  ui_age_o_b: { en:"NovaClip is built for creators aged 13 to 18, so this will not be your account — but it can be your child's. The Family Dashboard is the grown-up side: controls, activity and the comment scanner." },
  /* The adult screens (ncAdultApply, and the 19+ outcome of the age gate).
     English and Indonesian so far; every other language falls back to the
     English line until it is translated. */
  ui_adult_t: { en:"Welcome — the tools are yours" },
  ui_adult_b: { en:"NovaClip is built for creators aged 13 to 18. You can use everything for making videos — the editor, Studio, Trend Spotter and the AI tools. Community, Socials and the Academy are kept for teen creators, so they are switched off for you. If you are a parent, the Family Dashboard is your side of NovaClip." },
  ui_adult_go: { en:"Continue" },
  ui_adult_wall_t: { en:"This part is for teen creators" },
  ui_adult_wall_b: { en:"Community, Socials and the Academy are where 13 to 18 year olds post, make friends and teach each other, so they are not open to adults. Everything else is yours: the editor, Studio, Trend Spotter and the AI tools." },
  ui_age_s_t: { en:"You are 16 or over." },
  ui_age_s_b: { en:"From here your parent sees how many questions you ask the AI, not the questions themselves. If your parent has entered a younger age for you, theirs counts. Parental controls can still only be removed by your parent, from the Family Dashboard." },
  ui_susp_t: { en:"Account suspended" },
  ui_susp_b: { en:"Your access to NovaClip is paused for {n} {unit}." },
  ui_day: { en:"day" },
  ui_days: { en:"days" },
  ui_reason: { en:"Reason: " },
  ui_susp_help: { en:"If you believe this is a mistake, ask a parent or guardian to contact support." },
  ui_break_t: { en:"Time for a break" },
  ui_break_b: { en:"You have been here an hour and a half. Stand up, look out of a window, drink something. NovaClip will be here." },
  ui_left: { en:"{t} left" },
  ui_set_name: { en:"Set your name" },
  ui_su_chip: { en:"First visit" },
  ui_su_h: { en:"Make your profile" },
  ui_su_h2: { en:"Sign in" },
  ui_su_p: { en:"So your points, streaks and certificates follow you to your phone. No email, no real name — just a username you pick." },
  ui_su_user: { en:"Username" },
  ui_su_pass: { en:"Password" },
  ui_su_go: { en:"Create it" },
  ui_su_in: { en:"Sign in" },
  ui_su_have: { en:"I already have one" },
  ui_su_new: { en:"I need to make one" },
  ui_su_later: { en:"Not right now" },
  ui_su_must: { en:"An account keeps your projects — on this device and any other." },
  ui_su_skip: { en:"Have a look round first" },
  ui_su_both: { en:"Both boxes, please." },
  ui_su_wait: { en:"One moment…" },
  ui_su_local: { en:"Scrambling your password on this device before anything is sent…" },
  ui_su_off: { en:"Cannot reach the NovaClip server just now, so this will have to wait. Letting you in anyway — you can make a profile later from the You menu." },
  ui_profile: { en:"Your profile" },
  ui_name: { en:"Name" },
  ui_name_ph: { en:"What should we call you?" },
  ui_picture: { en:"Picture" },
  ui_or_own: { en:"or use your own" },
  ui_local_only: { en:"Both stay in this browser. There is no server here, so nothing is uploaded and nobody else can see them." },
  ui_name_short: { en:"A name needs at least two characters." },
  ui_name_taken: { en:"Pick something else — that one will not fly here." },
  ui_unlocked: { en:"UNLOCKED: " },
  ui_done: { en:" — DONE" },
  ui_go: { en:"NovaCoins to go" },
  ui_reach: { en:"Reach {n} NovaCoins (you have {p})" },
  ui_reach_pts: { en:"Reach {n} NovaCoins" },
  ui_no_chats: { en:"No chats yet - start talking!" },
  ui_chats: { en:"{n} chats" },
  ui_every_reward: { en:"Every reward unlocked." },
  ui_coins_to: { en:"{n} NovaCoins to {goal}" },
  q1: { en:"Points for the Basic Certificate" },
  q2: { en:"Points for the Advanced Certificate" },
  q3: { en:"Points for the Master Certificate" },
  a1: { en:"Reached 30 NovaCoins" },
  a2: { en:"Reached 100 NovaCoins" },
  a3: { en:"Reached 250 NovaCoins" },
  a4: { en:"Reached 500 NovaCoins" },
  sk_yt: { en:"Connect your YouTube channel" },
  sk_edit: { en:"Export a video from the Editor" },
  sk_reaction: { en:"Finish a set of five in Reaction" },
  sk_aim: { en:"Finish a round of Target" },
  sk_focus: { en:"Finish a 25-minute focus block" },
  sk_community: { en:"Join in on the community page" },
  sk_editing: { en:"Publish or animate something you made" },
  sk_trend: { en:"Run a Trend Spotter scan" },
  sk_idea: { en:"Save a video idea to your shortlist" },
  sk_analytics: { en:"Review your channel analytics" },
  sk_ai: { en:"Ask a NovaClip AI tutor" },
  sk_arena: { en:"Top the Strike Arena scoreboard" },
  cert_basic: { en:"Basic Certificate" },
  cert_adv: { en:"Advanced Certificate" },
  cert_master: { en:"Master Certificate" }
};
Object.assign(T, UI_T);

/* ENGLISH IS HERE. EVERY OTHER LANGUAGE IS IN lang/<code>.js.
   All twenty used to sit in the tables above, 914 KB of a 1,664 KB file, and
   every visitor downloaded the nineteen they were not reading. Now each
   language is one file of its own (about 45 KB, 17 KB on the wire) and only
   the one in use is asked for. A file hands its words to ncLangIn(), which
   puts them where they always were — T[key][code] — so tr() and window.T are
   what they were.

   IN TIME FOR THE FIRST DRAW. tr() answers at once and the page is built with
   it at DOMContentLoaded, so the words have to be here by then. On a page that
   is still being read, the <script> for the language is written straight after
   this one: the browser runs it before any script below and before
   DOMContentLoaded, exactly as if the page had named it itself. Written, and
   not added with createElement, because an added script does not hold the page
   and the menu would be built in English first. It is a file from this site
   (browsers only refuse written scripts from other sites, on slow
   connections), and it is only done while this file is being read as an
   ordinary script: loaded any other way, the language is added the slow way
   and the page is redrawn when it lands.

   WHEN THE FILE DOES NOT COME (offline, a 404), nothing is thrown and nothing
   waits: tr() falls back to English as it does for any missing line. */
const ncLangs = { en: 2 };            /* code -> 1 asked for, 2 here, 3 did not come, 4 written into the page */
const ncLangWait = {}, ncLangMissed = {};
const ncLangBase = (function () { try { return new URL('lang/', document.currentScript.src).href; } catch (e) { return '/lang/'; } })();
function ncLangIn(code, words) {
  for (const k in words) (T[k] || (T[k] = {}))[code] = words[k];
  ncLangDone(code, 2);
}
function ncLangDone(code, how) {
  ncLangs[code] = how;
  if (how === 3) ncLangMissed[code] = Date.now();
  const q = ncLangWait[code] || []; ncLangWait[code] = [];
  q.forEach(function (f) { try { f(); } catch (e) {} });
}
/* true: the words are on their way and then() is called when they land or
   fail. false: nothing to wait for — go on now. A language that failed is
   asked for again when somebody picks it (again), never in a loop. */
function ncLangFetch(code, then, again) {
  if (code === 'en' || !/^[a-z]{2}$/.test(code) || !LANGS[code] || ncLangs[code] === 2) return false;
  /* Written into the page, the page has moved on past it, and it never spoke. */
  if (ncLangs[code] === 4) ncLangDone(code, 3);
  if (ncLangs[code] === 3 && (!again || Date.now() - ncLangMissed[code] < 5000)) return false;
  (ncLangWait[code] = ncLangWait[code] || []).push(then);
  if (ncLangs[code] !== 1) {
    ncLangs[code] = 1;
    const s = document.createElement('script');
    s.src = ncLangBase + code + '.js';
    s.onload = s.onerror = function () { if (ncLangs[code] !== 2) ncLangDone(code, 3); };
    document.head.appendChild(s);
  }
  return true;
}
(function ncLangFirst() {
  let code = 'en';
  try { code = localStorage.getItem('nc_lang') || 'en'; } catch (e) {}
  if (code === 'en' || !/^[a-z]{2}$/.test(code) || !LANGS[code]) return;
  const me = document.currentScript;
  if (me && me.src && !me.async && !me.defer && me.type !== 'module' && document.readyState === 'loading') {
    ncLangs[code] = 4;
    document.write('<script src="' + ncLangBase + code + '.js"><\/script>');
  } else ncLangFetch(code, function () {});
})();

function lang() { return localStorage.getItem('nc_lang') || 'en'; }
/* Text going into innerHTML. Five characters, because the four usual ones let
   an attribute break out through a single quote — and several places here build
   markup with single-quoted attributes. Anywhere the text is the whole node,
   textContent is better than this; this is for the places that are assembling a
   string of HTML around it. */
function ncEscape(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
window.ncEscape = ncEscape;
/* THE TABLE ITSELF, NOT JUST tr().
   trends-nav.js builds prompts around the same labels it puts on screen, and a
   prompt needs the English one whatever the page is reading in: an instruction
   half in Persian and half in English is a worse instruction than one in
   either. tr() cannot give it that, so the table goes out too. Read-only by
   convention — nothing outside this file writes to it. */
window.T = T;

function tr(key) { return (T[key] && T[key][lang()]) || (T[key] && T[key].en) || ''; }
function langInstruction() { return ' Reply ONLY in this language: ' + (LANGS[lang()] || 'English') + '. '; }
/* For toLocaleString(): numbers in the language of the site, not of the phone
   (a coin price of "2,000" beside "Rp 49.000" reads as two). Ordinary digits. */
function ncLocale() {
  const own = String(navigator.language || '');
  return (own.slice(0, 2) === lang() && !/-u-/.test(own) ? own : lang()) + '-u-nu-latn';
}
window.NC_LOCALE = ncLocale();
function applyLangText() {
  /* A language that arrived some other way than the picker (an account's own
     choice, on sign-in) and whose words were never asked for. */
  if (ncLangs[lang()] === undefined) ncLangFetch(lang(), function () { applyLang(lang(), true); });
  window.NC_LOCALE = ncLocale();
  document.documentElement.lang = lang();
  /* ALWAYS ltr, AND A CLASS FOR THE REST.
     dir=rtl on <html> mirrors the entire document — the rail to the other
     side, every flex row reversed, the timeline in the editor running
     backwards. That was asked to stop, twice, and the editor had already had
     to cancel it locally to stay usable.

     The class carries the part that was always the point: `unicode-bidi:
     plaintext` on the text elements, so each block resolves its own direction
     from its own first letter. Persian still reads right to left and still
     right-aligns itself; the furniture around it stays where English leaves
     it. */
  document.documentElement.dir = 'ltr';
  document.documentElement.classList.toggle('nc-rtl', RTL.includes(lang()));
  /* WRITE ONLY WHAT CHANGED.
     ncWatchLang() re-runs this pass whenever the DOM grows, and this pass
     writes innerHTML for any string carrying markup — the headline is one.
     That write is itself a DOM change, so it woke the observer, which ran the
     pass, which wrote again: a loop turning over about eight times a second on
     every page, forever. It was visible too — rebuilding the headline restarts
     the CSS entrance animation on the two coloured words, so they never
     finished fading in and the landing page read "Run your / like a".

     Comparing innerHTML against the source string does not work: the browser
     normalises it on the way back out (class='n' returns as class="n"), so it
     never matches and the loop survives. Stamping what was last applied does. */
  document.querySelectorAll('[data-t]').forEach(el => {
    const v = tr(el.dataset.t);
    if (!v || el.__ncT === v) return;
    if (/[<>]/.test(v)) el.innerHTML = v; else el.textContent = v;
    el.__ncT = v;
    /* This has just put the English back over whatever the Gen Z pass wrote, so
       its stamp is now a lie and would make it skip the repair. Clearing it is
       what tells the pass below that this element needs doing again. Without
       this the Studio rail read "Video Ideas" while the tile beside it read
       "video ideas": the slang was applied at boot and silently overwritten the
       first time anything else on the page changed. */
    el.__ncZ = null;
  });
  document.querySelectorAll('[data-tph]').forEach(el => {
    const v = tr(el.dataset.tph);
    if (v && el.placeholder !== v) el.placeholder = v;
  });
  [['data-t-title', 'title'], ['data-t-aria', 'aria-label']].forEach(([from, to]) => document.querySelectorAll('[' + from + ']').forEach(el => {
    const v = tr(el.getAttribute(from));
    if (v && el.getAttribute(to) !== v) el.setAttribute(to, v);
  }));
  ncPhrase();
  /* Safe to drive from the observer now that both passes stamp what they
     wrote: a second run over an already-translated page writes nothing, so it
     produces no mutation and nothing wakes again. Without this, a React page
     that mounts its UI after boot kept its English labels in Gen Z mode. */
  try { if (typeof window.ncApplyGenZ === 'function') window.ncApplyGenZ(); } catch (e) {}
}
function applyLang(code, landed) {
  const had = localStorage.getItem('nc_lang');
  /* Nothing chosen yet: the default is written down, but it is not a choice. */
  if (had === null) { const was = ncStamping; ncStamping = false; try { localStorage.setItem('nc_lang', code); } finally { ncStamping = was; } }
  else if (had !== code) localStorage.setItem('nc_lang', code);
  /* The choice is written down at once; the page is redrawn when that
     language's words are here (lang/<code>.js), or have failed to come. */
  if (!landed && ncLangFetch(code, function () { if (lang() === code) applyLang(code, true); }, true)) return;
  applyLangText();
  if (window.__ncPhraseOn) window.__ncPhraseOn();
  /* For the handful of strings a page builds itself out of a template and a
     number — "Playing behind the site — 24.6 MB" on categories.html, the
     streak count — which the dictionary pass cannot rebuild because the
     number is not in the dictionary. */
  try { dispatchEvent(new Event('nc-lang')); } catch (e) {}
}

/* Pages that boot their own UI (React SPAs like editor.html and trends.html)
   mount after nova.js's first pass, so data-t elements that appear later would
   stay in English. A cheap observer re-runs the translation pass whenever the
   DOM grows — debounced so React's mount burst is one sweep, not hundreds. */
let __ncTransTimer = null;
let __ncTransFirst = 0;
function ncWatchLang() {
  if (window.__ncLangWatch) return;
  window.__ncLangWatch = true;
  const mo = new MutationObserver(() => {
    /* A PLAIN DEBOUNCE STARVES ON A PAGE THAT NEVER STOPS MOVING.
       Every mutation cleared the timer and set a new one 120ms out, so a page
       whose DOM changes more often than that — a game writing a score, a
       counter ticking, anything animated — pushed the translation pass ahead
       of itself forever and it never ran once. Measured: adding a node whose
       exact text is in the dictionary got it translated on aim.html, where
       the game is all canvas, and left in English on flap.html and
       index.html, where something in the page moves constantly. Both had the
       observer installed and the phrase in the table; the pass simply never
       arrived, in every language at once.
       So the debounce keeps its 120ms for the quiet case, and gives up
       waiting after 600ms of continuous movement. */
    const now = Date.now();
    if (!__ncTransFirst) __ncTransFirst = now;
    const run = () => { __ncTransFirst = 0; applyLangText(); };
    clearTimeout(__ncTransTimer);
    if (now - __ncTransFirst >= 600) run();
    else __ncTransTimer = setTimeout(run, 120);
  });
  mo.observe(document.body, { childList: true, subtree: true });
}


/* ============================================================================
   THEME — light, dark, or whatever the device says
   ============================================================================
   The site was dark-only, and dark was spelled out as literal hex in twenty
   pages. Two things make one switch reach all of them:

     1. Every page's own palette variables are re-declared here under
        html[data-theme="light"]. `:root` is specificity (0,1,0) and
        `html[data-theme="light"]` is (0,1,1), so these win without !important
        and without editing the pages that already use variables.

     2. The pages that hard-code colour had those literals rewritten to
        var(--nc-*, #original). The fallback is the old value, so a page still
        renders correctly on its own if this file never loads.

   The choice is stored as nc_theme = system | light | dark. "system" follows
   prefers-color-scheme and keeps following it, so a phone that flips at sunset
   flips the site with it.

   Applying the attribute is done in a tiny inline snippet in each page's
   <head>, because nova.js is loaded at the end of <body> — by the time it runs
   the first paint has already happened, and the switch would be a visible
   flash of the wrong theme on every navigation.
   --------------------------------------------------------------------------- */

/* ============================================================================
   SKINS — light, dark and the cyber themes, in one picker
   ============================================================================
   Asked for the cyber themes from the prototype, with light and dark living
   inside the same control rather than in a separate one beside it. So there is
   now a single list: Light, Match my device, Dark, and twelve cyber skins.

   HOW A SKIN IS DIFFERENT FROM LIGHT/DARK

   Light and dark are the two the whole stylesheet is built around, and they
   stay exactly as they were — nothing is injected for them. A cyber skin sits
   on top of the dark base and repaints the palette variables, so every page
   follows without a single page knowing skins exist.

   Each theme in the prototype gave four colours: a primary, a secondary, an
   accent and a background. The site needs more than four — panel backgrounds,
   hairlines, muted text — so the rest are derived from those, which is also
   why a new skin is six values rather than a stylesheet.

   The choice still lives in nc_theme, so somebody who picked dark last week
   still has dark: the old values and the new ids share one key and one code
   path.
   ============================================================================ */
const NC_SKINS = [
  { id:'void',      name:'Void Cyber',         primary:'#00F0FF', secondary:'#FF2E97', accent:'#B6FF3C', bg:'#05060A' },
  { id:'cyberpunk', name:'Neo Cyberpunk',      primary:'#00F0FF', secondary:'#FF007F', accent:'#FFE600', bg:'#0D0221' },
  { id:'synthwave', name:'80s Synthwave',      primary:'#00E5FF', secondary:'#FF007F', accent:'#FF9E00', bg:'#09031C' },
  { id:'matrix',    name:'Matrix Terminal',    primary:'#00FF66', secondary:'#00DD44', accent:'#55FF99', bg:'#020B05' },
  { id:'crimson',   name:'Bloodmoon Protocol', primary:'#FF1744', secondary:'#FF5252', accent:'#FF9100', bg:'#0D0205' },
  { id:'glitch',    name:'Chromatic Holo',     primary:'#00FFD5', secondary:'#C026D3', accent:'#39FF14', bg:'#06090E' },
  { id:'midnight',  name:'Midnight Electric',  primary:'#38BDF8', secondary:'#818CF8', accent:'#34D399', bg:'#020813' },
  { id:'sunset',    name:'Neon Sunset',        primary:'#FF7700', secondary:'#FF0055', accent:'#FFCC00', bg:'#0F051D' },
  { id:'solar',     name:'Solar Flare',        primary:'#FF9E00', secondary:'#FF3C00', accent:'#FFE600', bg:'#140500' },
  { id:'vaporwave', name:'Vaporwave Dream',    primary:'#05D9E8', secondary:'#FF2A6D', accent:'#D100D1', bg:'#10061E' },
  { id:'biopunk',   name:'Bio-Xenon',          primary:'#00FF88', secondary:'#D4FF00', accent:'#00F0FF', bg:'#041209' },
  { id:'stealth',   name:'Ghost Titanium',     primary:'#38BDF8', secondary:'#94A3B8', accent:'#22D3EE', bg:'#08090B' }
];

/* THREE KEYS, BECAUSE THE SKIN AND THE THEME ARE TWO QUESTIONS.
   They used to be one: nc_theme held EITHER light/dark/system OR a skin id, so
   picking Neo Cyberpunk overwrote "light" and every cyber theme was a dark
   theme by construction. Somebody who reads on a white page had twelve themes
   they could look at and none they could use.

   nc_skin holds which cyber theme, nc_theme holds light/dark/system, and
   neither touches the other. The two background caches are what the snippet in
   each page's <head> paints before the first frame — one per side, because
   which one is correct depends on a media query the snippet only evaluates at
   load, and a skin in light mode flashing its dark background is the flicker
   these caches exist to stop. */
const NC_SKIN_KEY   = 'nc_skin_bg';      // the dark background, for the pre-paint snippet
const NC_SKIN_KEY_L = 'nc_skin_bg_l';    // and the light one
const NC_SKIN_ID    = 'nc_skin';         // which cyber theme, if any

function ncSkin(id) { return NC_SKINS.find(s => s.id === id) || null; }

/* Which cyber theme is on, and the one-way move off the old single key.
   Anybody whose nc_theme still holds a skin id gets that skin kept and their
   theme set to dark, which is exactly what they were looking at yesterday —
   the migration changes nothing on screen, it only stops the two answers
   sharing one box. */
function ncSkinPref() {
  try {
    const id = localStorage.getItem(NC_SKIN_ID);
    if (ncSkin(id)) return id;
    const old = localStorage.getItem(NC_THEME_KEY);
    if (ncSkin(old)) {
      localStorage.setItem(NC_SKIN_ID, old);
      localStorage.setItem(NC_THEME_KEY, 'dark');
      return old;
    }
  } catch (e) {}
  return '';
}

/* ---- colour arithmetic, so a skin is still six values ------------------- */
function ncRGB(hex) {
  let h = String(hex).replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function ncHex(rgb) {
  return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function ncMix(a, b, t) {
  const A = ncRGB(a), B = ncRGB(b);
  return ncHex([0, 1, 2].map(i => A[i] + (B[i] - A[i]) * t));
}
/* WCAG relative luminance, and the ratio built on it. Used rather than eyeballed
   because the whole problem with a neon on white is that it looks fine to the
   person who chose it. */
function ncLum(hex) {
  const c = ncRGB(hex).map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ncContrast(a, b) {
  const x = ncLum(a), y = ncLum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/* Walk a neon down towards ink until it clears 4.5:1 on the background it will
   be read against. #00F0FF on white is 1.3:1 — which, as the light palette
   below already says, is not a colour, it is a rumour. The hue survives; the
   brightness is what gives way. The loop is bounded, and by the last step the
   colour is nearly black, which passes on any light background. */
function ncOnLight(hex, bg) {
  let c = hex;
  for (let i = 0; i < 24 && ncContrast(c, bg) < 4.5; i++) c = ncMix(c, '#05070E', 0.08);
  return c;
}

/* Lift a hex colour towards white by a fraction. Panels, hairlines and hover
   states all come from the background this way, so a skin does not have to
   list nine colours to look finished. */
function ncLift(hex, amount) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

/* Paint a skin by rewriting the palette variables. Removing the sheet is what
   returns the site to plain light or dark.

   TWO PAINTS PER SKIN, NOT ONE.
   A cyber theme is a set of hues, not a set of pixels: Neo Cyberpunk is cyan,
   hot pink and yellow whether the page behind them is near-black or near-white.
   So a skin now paints either way, and which one it paints is the theme's
   answer rather than the skin's.

   The dark side is what it always was — the skin's own background, panels
   lifted off it, the three colours used neat, because a neon on near-black is
   what a neon is for.

   The light side cannot use any of that. #00F0FF on white is 1.3:1, and all
   twelve skins are built from colours like it. So the background becomes white
   carrying a light wash of the skin's primary — enough that Bloodmoon and
   Matrix are visibly different pages — and the three colours are walked down
   towards ink until each one clears 4.5:1 against it. The hue is the part that
   carries the identity, and the hue is the part that survives. */
function ncPaintSkin(id, theme) {
  const skin = ncSkin(id);
  let tag = document.getElementById('nc-skin-css');
  if (!skin) {
    if (tag) tag.remove();
    try { localStorage.removeItem(NC_SKIN_KEY); localStorage.removeItem(NC_SKIN_KEY_L); } catch (e) {}
    document.documentElement.removeAttribute('data-skin');
    /* And the inline background the head snippet painted, or choosing "no
       theme" leaves the skin's backdrop behind on a page that no longer has a
       skin. See the note below for why an inline style is involved at all. */
    document.documentElement.style.background = '';
    return null;
  }
  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'nc-skin-css';
  }
  /* APPENDED EVERY TIME, NOT ONLY WHEN IT IS NEW — appendChild on a node that
     is already in the document MOVES it, and moving it to the end is the whole
     point. The skin sheet and the base palette use the same selectors at the
     same specificity, so the later one in <head> wins. On a fresh visit the
     skin was painted from a click, landed after nc-theme-css, and worked; on a
     reload with a skin already stored it was painted during parse, landed
     BEFORE nc-theme-css, and lost every variable it set. A cyber theme that
     only survives until you reload the page is not a theme. */
  document.head.appendChild(tag);

  const light = theme === 'light';
  /* Computed on both sides every time, because both caches have to be written:
     a reader on "Match my device" can cross between them overnight without
     this code running in between. */
  const bgL = ncMix('#F5F7FB', skin.primary, 0.07);
  const bg  = light ? bgL : skin.bg;

  tag.textContent =
    ':root, html[data-theme="dark"], html[data-theme="light"]{' +
      '--nc-bg:' + bg + ';' +
      (light
        ? '--nc-bg2:' + ncMix('#FFFFFF', skin.primary, 0.03) + ';' +
          '--nc-bg3:' + ncMix('#EAEEF6', skin.primary, 0.10) + ';' +
          '--nc-bar-bg:' + ncMix('#FFFFFF', skin.primary, 0.05) + ';' +
          '--nc-text:#0B0E16;--nc-dim:#59637A;--nc-dim2:#5D6880;' +
          '--nc-line:rgba(16,24,44,.12);--nc-line2:rgba(16,24,44,.20);'
        : '--nc-bg2:' + ncLift(skin.bg, 0.10) + ';' +
          '--nc-bg3:' + ncLift(skin.bg, 0.05) + ';' +
          '--nc-bar-bg:' + ncLift(skin.bg, 0.04) + ';' +
          '--nc-text:#F2F7FF;--nc-dim:#8D9AB5;--nc-dim2:#9AA6BE;' +
          '--nc-line:rgba(255,255,255,.10);--nc-line2:rgba(255,255,255,.18);') +
      (function () {
        const p = light ? ncOnLight(skin.primary, bgL) : skin.primary;
        const s = light ? ncOnLight(skin.secondary, bgL) : skin.secondary;
        const a = light ? ncOnLight(skin.accent, bgL) : skin.accent;
        return '--nc-cyan:' + p + ';--nc-cyan2:' + p + ';' +
               '--nc-blue:' + p + ';' +
               '--nc-pink:' + s + ';--nc-mag:' + s + ';' +
               '--nc-violet:' + s + ';--nc-violet2:' + s + ';' +
               '--nc-lime:' + a + ';--nc-amber:' + a + ';';
      })() +
    '}';
  try { localStorage.setItem(NC_SKIN_KEY_L, bgL); } catch (e) {}
  document.documentElement.setAttribute('data-skin', skin.id);
  /* HALF BLACK, HALF LIGHT — AND WHY IT ONLY HAPPENED WITH A CYBER THEME ON.

     The snippet in every page's <head> paints the skin's background before the
     first frame, and it does it with r.style.background — an inline style,
     because at that moment there is no stylesheet to put it in. It reads the
     cache for whichever side the page is loading on.

     An inline style beats every sheet, including the --nc-bg rule below. So
     when a reader loaded a page in light mode with a skin on and then pressed
     Dark, the palette, the cards, the bar and the text all turned over and the
     page's own background did not: it was still the light backdrop painted at
     load, with nothing able to override it. Reported as "most of the pages get
     half black half light", which is exactly what it looks like — and it
     happened on every page, in both directions, with any of the twelve skins,
     and never without one, which is why it took a skin to reproduce.

     Repainting the inline style here puts it back in step. It stays inline
     rather than being cleared so the head snippet and this function keep
     writing the same property, and the first paint after a navigation is still
     the skin's own background. */
  document.documentElement.style.background = bg;
  /* Stored so the snippet in each page's <head> can paint the background
     before the first frame. Without it a cyber skin flashes the default dark
     on every navigation. */
  try { localStorage.setItem(NC_SKIN_KEY, skin.bg); } catch (e) {}
  return skin;
}

const NC_THEME_KEY = 'nc_theme';

/* This key holds light, dark or system and nothing else now. A skin id read
   here is somebody arriving from the old single-key world; ncSkinPref() moves
   it across on its own first call, and until it does, dark is what they were
   already looking at. */
function ncThemePref() {
  try {
    const v = localStorage.getItem(NC_THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
    if (ncSkin(v)) { ncSkinPref(); return 'dark'; }
  } catch (e) {}
  return 'system';
}

function ncThemeResolved(pref) {
  const p = pref || ncThemePref();
  if (p === 'light' || p === 'dark') return p;
  if (window.NC_DARK_PAGE) return 'dark';      // the editor: dark unless light was chosen
  try { return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; }
}

function ncApplyTheme(pref) {
  const p = pref || ncThemePref();
  const t = ncThemeResolved(p);
  const r = document.documentElement;
  r.setAttribute('data-theme', t);
  r.setAttribute('data-theme-pref', p);
  /* Tells the browser which way to paint form controls, scrollbars and the
     canvas behind the page, which CSS variables cannot reach. */
  r.style.colorScheme = t;
  /* The skin is asked for separately and painted for whichever side we
     resolved to. Empty removes any sheet, which is what plain light or plain
     dark looks like. */
  ncPaintSkin(ncSkinPref(), t);
  ncCategoryVibe();          // and the wash the chosen category lights it with
  return t;
}

/* Choosing a cyber theme, or choosing none. It never touches nc_theme: pick
   Bloodmoon in light mode and you stay in light mode, wearing Bloodmoon. */
function ncSetSkin(id) {
  try {
    if (ncSkin(id)) localStorage.setItem(NC_SKIN_ID, id);
    else localStorage.removeItem(NC_SKIN_ID);
  } catch (e) {}
  const r = document.documentElement;
  r.classList.add('nc-theming');
  const t = ncApplyTheme();
  setTimeout(() => r.classList.remove('nc-theming'), 320);
  try { if (typeof applyTheme === 'function') applyTheme('Dark'); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('nc:theme', { detail: { pref: ncThemePref(), theme: t, skin: id || '' } })); } catch (e) {}
}
window.ncSetSkin = ncSetSkin;
window.ncSkinPref = ncSkinPref;

/* ============================================================================
   THE VIBE — THE SITE WEARS THE CATEGORY
   ============================================================================
   Choosing a category used to be an act of faith: it changed the shortcuts on
   the Ask card, the Trend Spotter's first search and eight AI prompts, and not
   one of those is visible at the moment you choose. So the site now LOOKS
   different, immediately, and keeps looking different on every page. Gaming is
   violet and cyan, Food is amber and red, Sport is green — and a written-in
   category gets its own colours derived from what was typed, so the answer
   nobody's list could hold is not the one the site ignores.

   A WASH, NOT A REPAINT

   Two large, soft radial gradients pinned behind everything, and nothing else.
   It is deliberately not a palette change:

     - The palette is the reader's to set. Light, dark and the twelve cyber
       skins are an explicit choice made in the top bar, and a category is not
       a licence to overrule it. This layer sits behind both and works with
       either.
     - Contrast is a promise. Repainting --nc-cyan and --nc-pink per category
       would put every button, link and focus ring at the mercy of nine colour
       pairs, and one of them would eventually be unreadable somewhere. A wash
       at 14% behind the content cannot do that to anything.

   IT STANDS DOWN FOR A CYBER SKIN. Those twelve already commit the background
   to one strong colour; a food wash over Matrix Terminal is two designs
   arguing. Somebody who picked a skin has said what they want the site to look
   like, and that answer wins.

   Painted from ncApplyTheme so it survives a theme change, and re-painted on
   the nc-category event so choosing on categories.html is something you watch
   happen rather than something you have to navigate away to see.
   ============================================================================ */
function ncCategoryVibe() {
  const C = window.NC_CATEGORY;
  let tag = document.getElementById('nc-vibe-css');
  const skinOn = !!document.documentElement.getAttribute('data-skin');
  const v = (C && C.vibeOf) ? C.vibeOf() : null;

  if (!v || skinOn) {
    if (tag) tag.remove();
    document.documentElement.style.removeProperty('--nc-cat-a');
    document.documentElement.style.removeProperty('--nc-cat-b');
    return null;
  }

  /* Published as variables as well as used below, so a page that wants to
     pick the vibe up in its own artwork can, without reading localStorage or
     knowing the table. */
  document.documentElement.style.setProperty('--nc-cat-a', v[0]);
  document.documentElement.style.setProperty('--nc-cat-b', v[1]);

  if (!tag) {
    tag = document.createElement('style');
    tag.id = 'nc-vibe-css';
  }
  /* LAST IN <head>, EVERY TIME. appendChild on a node that is already in the
     document MOVES it, which is what is wanted here: the base palette sheet is
     injected after ncApplyTheme runs, and at equal specificity the later sheet
     wins — so a vibe written first was overruled on the light theme and the
     page came back plain white. Measured: Food on light gave #F5F7FB, the
     untinted value. */
  document.head.appendChild(tag);
  /* TWO PARTS, AND THE FIRST IS THE ONE THAT ACTUALLY SHOWS.

     A fixed wash behind the page was the whole of this at first, and it was
     nearly invisible: index.html paints its own body background, its own hero
     aura and a canvas over the top, so a layer at z-index:-1 was underneath
     three opaque things. Measured on the Food category, where the page still
     came up violet.

     So the background family is tinted instead — the same mechanism the twelve
     cyber skins use, and the reason every page follows without knowing this
     exists. index.html's own --void is `var(--nc-bg, ...)`, so it comes along;
     so does every panel, card and bar on the site.

     ONLY the backgrounds. Not --nc-cyan, --nc-pink or --nc-text, which are
     what buttons, links and body copy are drawn in — nine colour pairs let
     loose on those would eventually put unreadable text somewhere, and a
     category is not worth that. color-mix at 14% moves the hue and leaves the
     lightness where the palette put it, so dark stays dark and light stays
     light and every contrast ratio on the site is the one it was checked at.

     The wash stays as the second part, for the glow. */
  tag.textContent =
    /* The doubled attribute — [data-theme="dark"][data-theme] — is not a typo.
       It matches exactly what the single one matches and scores one selector
       higher, which makes this rule beat the base palette REGARDLESS of which
       sheet the browser sees last. Ordering was the first attempt and it lost:
       nova.js appends six more stylesheets after ncApplyTheme runs, so the
       light theme came back untinted at #F5F7FB. Specificity is the thing that
       does not depend on when a file happens to load. */
    'html[data-theme="dark"][data-theme]{' +
      '--nc-bg:color-mix(in srgb,var(--nc-cat-a) 13%,#05070E);' +
      '--nc-bg2:color-mix(in srgb,var(--nc-cat-a) 11%,#0C1220);' +
      '--nc-bg3:color-mix(in srgb,var(--nc-cat-b) 10%,#080A11);' +
      '--nc-bar-bg:color-mix(in srgb,var(--nc-cat-a) 10%,rgba(10,13,24,.72));' +
      /* The rail is drawn from its own three, or it would stay the one part of
         the screen the category did not reach. */
      '--nc-rail1:color-mix(in srgb,var(--nc-cat-a) 14%,#0E1220);' +
      '--nc-rail2:color-mix(in srgb,var(--nc-cat-a) 12%,#0A0D18);' +
      '--nc-rail3:color-mix(in srgb,var(--nc-cat-b) 11%,#080B14);' +
    '}' +
    /* Lighter touch on white. The same 13% that reads as a tinted room on the
       dark base reads as a stain on a white page, so it is halved. */
    'html[data-theme="light"][data-theme]{' +
      '--nc-bg:color-mix(in srgb,var(--nc-cat-a) 7%,#F5F7FB);' +
      '--nc-bg2:color-mix(in srgb,var(--nc-cat-a) 4%,#FFFFFF);' +
      '--nc-bg3:color-mix(in srgb,var(--nc-cat-b) 7%,#EAEEF6);' +
      '--nc-bar-bg:color-mix(in srgb,var(--nc-cat-a) 5%,rgba(255,255,255,.78));' +
      '--nc-rail1:color-mix(in srgb,var(--nc-cat-a) 6%,#FFFFFF);' +
      '--nc-rail2:color-mix(in srgb,var(--nc-cat-a) 8%,#F7F9FD);' +
      '--nc-rail3:color-mix(in srgb,var(--nc-cat-b) 8%,#EFF3FA);' +
    '}' +
    /* A fixed pseudo-element on <html> rather than a background on <body>:
       body is scrolled, and a gradient that scrolls with a long page ends
       somewhere down it. z-index:-1 puts it behind every page's own content
       without any page needing a stacking context of its own. */
    /* ==================================================================
       WHY THESE ARE NOT AT z-index:-1 ANY MORE
       ==================================================================
       They were, and on the one page that matters most they were invisible.
       A layer at -1 sits behind its own element's background — and every page
       here paints an opaque body: index.html has `body{background:var(--void)}`
       and --void is var(--nc-bg). So the wash, the photograph and the drawn
       scene were all underneath it. It happened to show on pricing.html, which
       is what was tested, and not on the home page, which is what was looked
       at. Reported as "it's still the same", and it was.

       The fix is a stack rather than a hole: --nc-bg moves onto <html>, the
       body goes transparent, the layers sit at z-index 0, and the body's own
       content is lifted to 1 above them. Nothing on any page has to know.
       ================================================================== */
    'html[data-theme][data-theme]{background-color:var(--nc-bg)}' +
    'html[data-theme][data-theme] body{background-color:transparent}' +
    /* position:relative is what makes the z-index take. Body is static by
       default and a z-index on a static box is ignored. */
    'html[data-theme][data-theme] body{position:relative;z-index:1}' +
    /* ==================================================================
       THE PAGES' OWN DECORATION FOLLOWS THE CATEGORY TOO
       ==================================================================
       Seven pages float three big blurred orbs behind their content —
       violet, magenta and cyan, fixed. On the home page they are 460px
       across at 42% opacity, which makes them the loudest thing on the
       screen by some distance. Tinting the page background underneath them
       and leaving them purple meant Food turned the site warm everywhere
       except the part anybody was actually looking at.

       One rule here rather than an edit in each of the seven: they all use
       the same .orb.a/.b/.c names, this beats their own selectors on
       specificity without !important, and it is only ever injected when a
       category is set — so with none, or with a cyber skin, every page keeps
       exactly the colours it shipped with.
       ================================================================== */
    'html[data-theme][data-theme] .orb.a{background:var(--nc-cat-a)}' +
    'html[data-theme][data-theme] .orb.b{background:var(--nc-cat-b)}' +
    'html[data-theme][data-theme] .orb.c{background:var(--nc-cat-a)}' +
    /* index.html's hero aura and its cursor glow are both a fixed cyan. */
    'html[data-theme][data-theme] .hero::after{background:radial-gradient(circle at 50% 50%,' +
      'color-mix(in srgb,var(--nc-cat-b) 55%,transparent),transparent 42%)}' +
    'html[data-theme][data-theme] #mouseglow{background:radial-gradient(circle,' +
      'color-mix(in srgb,var(--nc-cat-a) 30%,transparent),transparent 65%)}' +
    'html::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;' +
      'background:' +
        'radial-gradient(58% 46% at 12% 0%,var(--nc-cat-a) 0%,transparent 68%),' +
        'radial-gradient(52% 44% at 92% 100%,var(--nc-cat-b) 0%,transparent 66%);' +
      'opacity:.16;transition:opacity .5s ease}' +
    'html[data-theme="light"][data-theme]::before{opacity:.10}' +
    '@media (prefers-reduced-motion:reduce){html::before{transition:none}}' +

    /* THE PHOTOGRAPH, WHEN THERE IS ONE.
       html::after is a second fixed layer above the wash and still behind
       every page's content. It is empty until ncCategoryPhoto() finds a file
       for this category and sets --nc-cat-img — see there for why it is a
       probe rather than a plain url(). */
    'html::after{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;' +
      'background-image:var(--nc-cat-img,none);background-size:cover;' +
      'background-position:center;opacity:var(--nc-cat-img-o,0);' +
      /* Blurred and desaturated on purpose. A photograph at full strength
         behind a page of text is a page you cannot read — this has to be a
         room the site is standing in, not a picture the site is written on
         top of. The scrim below does the rest.

         The amount is a variable because the two things that land here are not
         alike: a photograph carries detail that has to be taken away, and a
         drawn scene is already nothing but large shapes, so blurring it as
         hard only makes it muddy. */
      'filter:blur(var(--nc-cat-blur,6px)) saturate(.85);transform:scale(1.06);' +
      'transition:opacity .6s ease}' +
    /* The scrim. Without it the headline sits on whatever the photo happens to
       be at that pixel, which is different on every screen size — the one
       thing a background image must never be allowed to decide. */
    /* The scrim moved off body::before and onto a rule that sits with the
       other two layers. On body it was inside the lifted stacking context, so
       it would have been drawn OVER the page's text rather than under it — a
       grey veil across every word. */
    'html[data-theme="dark"][data-theme] body::before{content:"";position:fixed;inset:0;' +
      'z-index:-1;pointer-events:none;background:linear-gradient(180deg,' +
      'color-mix(in srgb,var(--nc-bg) 78%,transparent) 0%,' +
      'color-mix(in srgb,var(--nc-bg) 90%,transparent) 100%);' +
      'opacity:var(--nc-cat-img-o,0);transition:opacity .6s ease}' +
    'html[data-theme="light"][data-theme] body::before{content:"";position:fixed;inset:0;' +
      'z-index:-1;pointer-events:none;background:linear-gradient(180deg,' +
      'color-mix(in srgb,var(--nc-bg) 84%,transparent) 0%,' +
      'color-mix(in srgb,var(--nc-bg) 93%,transparent) 100%);' +
      'opacity:var(--nc-cat-img-o,0);transition:opacity .6s ease}';

  ncCategoryPhoto();
  return v;
}
window.ncCategoryVibe = ncCategoryVibe;
addEventListener('nc-category', function () { ncCategoryVibe(); });

/* ============================================================================
   AND A PHOTOGRAPH BEHIND IT, IF ONE HAS BEEN ADDED
   ============================================================================
   Asked for directly: choose cooking, get a kitchen behind the site. The
   colours above do that with no files at all, and this puts a real photograph
   behind them when there is one to use.

   THE FILES ARE NOT IN THIS REPO, AND THAT IS THE POINT OF THE PROBE

   A photograph is a licensing decision and a 200KB decision, and neither is
   one this file should make on somebody's behalf. So nothing is bundled.
   Instead each category looks for its own file at a fixed path:

       backgrounds/gaming.jpg      backgrounds/food.jpg
       backgrounds/music.jpg       backgrounds/comedy.jpg
       backgrounds/sport.jpg       backgrounds/tech.jpg
       backgrounds/irl.jpg         backgrounds/learning.jpg
       backgrounds/art.jpg

   Drop a file in and that category gains a background on the next load. Drop
   none in and every category still has its colours, and nothing 404s in a way
   a reader can see. Adding one is adding a file, not editing any code.

   IT IS AN Image() AND NOT A url() IN THE STYLESHEET, and the difference is
   how OFTEN the miss costs anything. Either way the first look for a file that
   is not there is a 404 — that is unavoidable and it is expected until a file
   is added. A url() in the stylesheet repeats it on every page load, forever.
   The probe asks once, writes the answer to sessionStorage, and every page
   after that in the same visit reads the answer instead of asking again. It
   also means the custom property is only ever set for a file that actually
   decoded, so a corrupt or half-uploaded image leaves the colours alone rather
   than showing a broken layer.

   A WRITTEN-IN CATEGORY IS NEVER PROBED. "Warhammer painting" would be
   backgrounds/warhammer%20painting.jpg, which is a guess at a filename rather
   than a lookup — and a guessed URL built from something a person typed is not
   a request worth making. Those keep their generated colours.
   ============================================================================ */
var NC_PHOTO_KEY = 'nc_cat_photo';        // sessionStorage: id -> '1' or '0'

function ncCategoryPhoto() {
  var C = window.NC_CATEGORY;
  var root = document.documentElement;
  var clear = function () {
    root.style.removeProperty('--nc-cat-img');
    root.style.removeProperty('--nc-cat-img-o');
    root.style.removeProperty('--nc-cat-blur');
  };
  if (root.getAttribute('data-bgvideo')) return;        /* their own video is behind the page */
  if (!C || !C.presetOf || root.getAttribute('data-skin')) { clear(); return; }

  var p = C.presetOf();
  if (!p) { scene(); return; }   /* written in: no file to look for, still a scene */

  /* FOUR EXTENSIONS, TRIED IN ORDER, AND THIS IS NOT A NICETY.
     The first version of this looked for .jpg and only .jpg. Somebody saving a
     photograph off their phone or out of a chat gets a .png or a .webp far
     more often than a .jpg — they would have dropped the file into the folder,
     seen nothing happen, and had nothing at all to tell them why. A silent
     no-op with a correct-looking file sitting right there is the worst failure
     this feature could have.

     jpg first because it is the right format for a photograph and the one the
     README asks for; the other three are for the file somebody actually has. */
  var EXT = ['jpg', 'jpeg', 'png', 'webp'];
  var url = '';
  var known = null;
  try { known = sessionStorage.getItem(NC_PHOTO_KEY + ':' + p.id); } catch (e) {}

  /* THE REMEMBERED "NO" EXPIRES. THE REMEMBERED "YES" DOES NOT.
     This is the bug that made adding the photographs look like it had done
     nothing. A found filename is cached for the visit, which is right — the
     file is not going to move. A miss was cached the same way, which is
     wrong: somebody who opened the site before the files existed had '0'
     written into sessionStorage, and sessionStorage survives a reload,
     including a hard one. Only closing the tab cleared it. So the photos went
     up, the page was reloaded, and it kept saying there were none.

     A miss now carries the time it was recorded and is retried after two
     minutes. Long enough that a page load does not re-ask four times; short
     enough that "I just added the file" and "the site can see it" are the
     same minute. */
  if (known && known.indexOf('miss:') === 0) {
    var when = parseInt(known.slice(5), 10) || 0;
    if (Date.now() - when < 120000) { scene(); return; }
    known = null;                                     /* stale — look again */
  }
  if (known === '0') { known = null; }                /* written by the old code */
  if (known) { url = known; apply(); return; }

  tryExt(0);

  function tryExt(i) {
    if (i >= EXT.length) {
      try { sessionStorage.setItem(NC_PHOTO_KEY + ':' + p.id, 'miss:' + Date.now()); } catch (e) {}
      scene();                              /* drawn, since there is no photo */
      return;
    }
    var candidate = 'backgrounds/' + p.id + '.' + EXT[i];
    var probe = new Image();
    probe.onload = function () {
      url = candidate;
      try { sessionStorage.setItem(NC_PHOTO_KEY + ':' + p.id, candidate); } catch (e) {}
      apply();
    };
    probe.onerror = function () { tryExt(i + 1); };
    probe.src = candidate;
  }

  /* THE FLOOR: A SCENE DRAWN HERE, WHEN THERE IS NO PHOTOGRAPH.
     Every category has a background now, not only the ones somebody has found
     a picture for — which was the whole complaint about the colour-only
     version. category-scene.js composes it; this only places it. Less blur
     than a photograph gets, because it is already large shapes and nothing
     else, and a touch stronger, because a drawn scene at a photograph's
     opacity reads as a smudge rather than a place. */
  function scene() {
    var S = window.NC_SCENE;
    var cols = (C.vibeOf ? C.vibeOf() : null);
    if (!S || !cols) { clear(); return; }
    var id = p ? p.id : 'own';
    root.style.setProperty('--nc-cat-img', 'url("' + S.svg(id, cols[0], cols[1]) + '")');
    root.style.setProperty('--nc-cat-blur', '2px');
    var lightS = root.getAttribute('data-theme') === 'light';
    /* .44 on light, not .34. Measured from a screenshot: at .34 the Food scene
       was a faint smudge in one corner of a white page — present in the
       stylesheet and absent to a reader, which is the version of this feature
       that is not worth having. Dark carries it at .5 because the shapes are
       lighter than the ground they sit on; on white they are darker than it,
       and darker-on-white needs more of itself to register. */
    root.style.setProperty('--nc-cat-img-o', lightS ? '.44' : '.5');
    try { window.dispatchEvent(new CustomEvent('nc-cat-photo', { detail: 'scene:' + id })); } catch (e) {}
  }

  function apply() {
    root.style.setProperty('--nc-cat-img', 'url("' + url + '")');
    root.style.setProperty('--nc-cat-blur', '6px');
    /* Dark carries a photograph better than white does: the same image at the
       same strength on a light page fights the text rather than sitting under
       it. */
    var light = root.getAttribute('data-theme') === 'light';
    root.style.setProperty('--nc-cat-img-o', light ? '.28' : '.42');
    /* So a page can say out loud that it found one — categories.html does. */
    try { window.dispatchEvent(new CustomEvent('nc-cat-photo', { detail: url })); } catch (e) {}
  }
}
window.ncCategoryPhoto = ncCategoryPhoto;

/* ============================================================================
   YOUR OWN EDITED VIDEO, AS THE BACKGROUND OF THE SITE
   ============================================================================
   Asked for, and chosen in categories.html because that is already the page
   that decides what is behind everything — a category sets a drawn scene or a
   photograph, and this is the same decision with the user's own footage in it.

   WHY INDEXEDDB AND NOT localStorage

   localStorage is about 5MB and holds strings; a finished edit is tens of
   megabytes of binary. IndexedDB stores the Blob itself, has room, and keeps
   it on the device — which matters more here than storage mechanics, because
   the whole product promise is that a video never leaves the machine it was
   made on. Nothing about this uploads anything. There is no server to upload
   it to.

   The cap is 60MB. Not a technical limit — a kindness: past that the first
   paint of every page waits on a read that takes longer than the page does,
   and a background is not worth that.

   WHERE IT SITS

   The same place the category photograph sits — fixed, behind everything,
   blurred and dimmed by the same variables — except that html::after is a
   pseudo-element and cannot hold a <video>, so this is a real element placed
   against <html> to get the same stacking. Muted, looping and playsinline,
   because a background that asks permission to play is not a background; and
   paused outright when the reader has asked for reduced motion.
   ========================================================================== */
(function () {
  var DB = 'novaclip', STORE = 'bg';
  /* under its owner: somebody's video of themselves was behind every page of the next person */
  function key() { var t = window.ncMyTag ? window.ncMyTag() : ''; return 'video' + (t ? ':' + t : ''); }
  var MAX = 60 * 1024 * 1024;

  function open() {
    return new Promise(function (ok, no) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE);
      };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, no) {
        var t = db.transaction(STORE, mode), req = fn(t.objectStore(STORE));
        req.onsuccess = function () { ok(req.result); };
        req.onerror = function () { no(req.error); };
      });
    });
  }

  window.ncBgVideo = {
    max: MAX,
    put: function (file) {
      if (!file) return Promise.reject(new Error('no file'));
      if (file.size > MAX) return Promise.reject(new Error('too big'));
      return tx('readwrite', function (st) { return st.put(file, key()); });
    },
    get: function () { return tx('readonly', function (st) { return st.get(key()); }); },
    clear: function () { return tx('readwrite', function (st) { return st.delete(key()); }); }
  };

  var url = null;
  window.ncPaintBgVideo = function () {
    var root = document.documentElement;
    return (window.ncOwned ? window.ncOwned() : Promise.resolve()).then(window.ncBgVideo.get).then(function (blob) {
      var el = document.getElementById('ncbgvid');
      if (!blob) {
        if (el) el.remove();
        if (url) { URL.revokeObjectURL(url); url = null; }
        root.removeAttribute('data-bgvideo');
        return false;
      }
      if (!el) {
        el = document.createElement('video');
        el.id = 'ncbgvid';
        el.muted = true; el.loop = true; el.autoplay = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('aria-hidden', 'true');
        /* BLURRED SMALL AND THEN BLOWN UP, which is not a trick for its own
           sake. blur(6px) across a full-screen video is the browser filtering
           every pixel of every frame, forever, behind every page — on a laptop
           that is the whole site feeling slow, which is what it did.

           A transform is applied AFTER the filter, so a quarter-size element
           blurred by 2px and scaled by four looks like an 8px blur over the
           whole screen and costs a sixteenth of the pixels. object-fit keeps
           the framing right in the small box before it is scaled. */
        el.style.cssText =
          'position:fixed;top:0;left:0;width:25%;height:25%;object-fit:cover;z-index:0;' +
          'transform:scale(4);transform-origin:0 0;' +
          'pointer-events:none;opacity:var(--nc-cat-img-o,.42);' +
          'filter:blur(2px) saturate(.75)';
        root.appendChild(el);
      }
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(blob);
      el.src = url;
      /* The drawn scene and the photograph both go, or the two fight each
         other through the same opacity variable. */
      root.style.setProperty('--nc-cat-img', 'none');
      root.style.setProperty('--nc-cat-img-o', root.getAttribute('data-theme') === 'light' ? '.26' : '.40');
      root.setAttribute('data-bgvideo', '1');
      var still = false;
      try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
      if (still) { try { el.pause(); } catch (e) {} }
      else { var play = el.play(); if (play && play.catch) play.catch(function () {}); }
      /* A video decoding behind a tab nobody is looking at is a battery being
         spent on nothing — the same rule the hero's 3D mark follows. Browsers
         throttle a hidden tab's rendering but go on decoding the stream. */
      if (!el.__ncVis) {
        el.__ncVis = 1;
        document.addEventListener('visibilitychange', function () {
          var v = document.getElementById('ncbgvid');
          if (!v) return;
          if (document.hidden) { try { v.pause(); } catch (e) {} }
          else if (!still) { var pl = v.play(); if (pl && pl.catch) pl.catch(function () {}); }
        });
      }
      return true;
    }).catch(function () { return false; });
  };

  function boot() { try { window.ncPaintBgVideo(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* Which file, if any, is behind the site right now. categories.html asks so it
   can tell somebody their drop worked — the alternative is dropping a file in a
   folder and having to take on trust that it landed. */
window.ncCategoryPhotoUrl = function () {
  var v = document.documentElement.style.getPropertyValue('--nc-cat-img') || '';
  var m = v.match(/url\("([^"]+)"\)/);
  return m ? m[1] : '';
};

function ncSetTheme(pref) {
  try { localStorage.setItem(NC_THEME_KEY, pref); } catch (e) {}
  /* A cross-fade over the whole page, rather than every element easing on its
     own schedule and arriving at slightly different times. */
  const r = document.documentElement;
  r.classList.add('nc-theming');
  ncApplyTheme(pref);
  setTimeout(() => r.classList.remove('nc-theming'), 320);
  document.querySelectorAll('.nc-themebtn').forEach(b => {
    const on = b.dataset.theme === pref;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  /* The skin survives a theme change now, so this re-states what is selected
     rather than clearing it — pressing Light with Bloodmoon on keeps Bloodmoon
     in the list, because it kept Bloodmoon on the page. */
  const sel = document.getElementById('nc-skinpick');
  if (sel) sel.value = ncSkinPref();
  /* --bg and --box are mirrored from the palette, so they have to be taken
     again once the palette has moved. */
  try { if (typeof applyTheme === 'function') applyTheme('Dark'); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent('nc:theme', { detail: { pref, theme: ncThemeResolved(pref) } })); } catch (e) {}
}
window.ncSetTheme = ncSetTheme;
window.ncTheme = () => ncThemeResolved();
window.ncThemePref = ncThemePref;

/* APPLY IT ON LOAD, ON EVERY PAGE.
   ncApplyTheme was only ever called from ncSetTheme — from a click. Every page
   that looked themed was being themed by the inline snippet in its own <head>,
   and editor.html does not have that snippet, so on the editor data-theme was
   never set at all: the light button did nothing, forever, and no CSS keyed to
   the attribute could possibly have worked.

   Called here rather than on DOMContentLoaded because documentElement exists
   the moment this script parses, and the attribute wants to be on before
   anything paints. */
ncApplyTheme();

/* ============================================================================
   THE SITE'S TYPEFACES — REMOVED, DELIBERATELY
   ============================================================================
   A script face for the wordmark (Great Vibes) and a serif for every heading
   (EB Garamond) were injected from here onto every page. Both are gone at the
   owner's request, and the site is back to the sans each page already sets for
   itself.

   What went with them, and why it is worth knowing rather than rediscovering:

     - the <link> to fonts.googleapis.com, and its two preconnects. That was
       the site's only Google Fonts request, so privacy.html changed in the
       same commit as this to stop saying the typefaces load from there.
     - the @font-face pair pointing at /fonts/great-vibes-*.woff2 and
       /fonts/eb-garamond-*.woff2. Those two files were never added, so they
       were 404ing on every page load; that noise goes too.
     - --nc-brand and --nc-display, and the h1/h2/h3 and wordmark rules that
       used them.

   Nothing replaces it: headings inherit from each page's own stylesheet again,
   which is where they were before and is why no page needed editing to undo
   this. */

/* Following the device means following it for as long as the page is open. */
try {
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (ncThemePref() === 'system') ncApplyTheme('system');
  });
} catch (e) {}

const ncThemeStyle = document.createElement('style');
ncThemeStyle.id = 'nc-theme-css';
ncThemeStyle.textContent =
/* ---- the canonical palette, dark ---- */
":root{" +
  "--nc-bg:#05070E; --nc-bg2:#0C1220; --nc-bg3:#080A11; --nc-text:#EAF2FF;" +
  "--nc-dim:#7E8AA6; --nc-dim2:#8A97B4; --nc-line:rgba(255,255,255,.10);" +
  "--nc-line2:rgba(255,255,255,.16); --nc-cyan:#00F0FF; --nc-cyan2:#00E5FF;" +
  "--nc-pink:#FF2E97; --nc-mag:#F72585; --nc-violet:#7C5CFF; --nc-violet2:#7209B7;" +
  "--nc-blue:#4CC9F0; --nc-lime:#B6FF3C; --nc-amber:#FFB443;" +
  "--nc-card:rgba(255,255,255,.04); --nc-card2:rgba(255,255,255,.06);" +
  "--nc-shadow:rgba(0,0,0,.55);" +
  "--nc-rail1:#0E1220; --nc-rail2:#0A0D18; --nc-rail3:#080B14;" +
  "--nc-railline:rgba(255,255,255,.07); --nc-railglow:rgba(124,92,255,.10);" +
  "--nc-navhead:#5D6A88; --nc-navhover:#A8B8D8; --nc-navlink:#98A6C4; --nc-navon:#FFFFFF;" +
  /* Trend Spotter's rail vocabulary, now shared. Kept as variables so light
     mode can restate them rather than inheriting a dark wash on white. */
  "--nc-navhoverbg:rgba(255,255,255,.04);" +
  "--nc-navonbg:linear-gradient(90deg,rgba(167,139,250,.16),rgba(56,189,248,.08));" +
  "--nc-navonline:rgba(167,139,250,.28); --nc-navicohover:#38BDF8; --nc-navicoon:#A78BFA;" +
  "--nc-coinbg:linear-gradient(135deg,rgba(167,139,250,.12),rgba(244,114,182,.08));" +
  "--nc-cardbg:rgba(255,255,255,.03);" +
  "--nc-sel-bg:#0A0C14; --nc-sel-text:#EAF2FF; --nc-sel-line:rgba(0,240,255,.35);" +
"}" +

/* ---- light. The neons are the part that cannot survive the swap: #00F0FF on
   white is about 1.3:1, which is not a colour, it is a rumour. Each accent is
   replaced by a darker sibling of the same hue so the site keeps its identity
   and the text keeps its contrast. ---- */
"html[data-theme=\"light\"]{" +
  "--nc-bg:#F5F7FB; --nc-bg2:#FFFFFF; --nc-bg3:#EAEEF6; --nc-text:#0B0E16;" +
  "--nc-dim:#59637A; --nc-dim2:#5D6880; --nc-line:rgba(16,24,44,.12);" +
  "--nc-line2:rgba(16,24,44,.20); --nc-cyan:#00778C; --nc-cyan2:#0A6E86;" +
  "--nc-pink:#C4166F; --nc-mag:#BE1259; --nc-violet:#5B3FD6; --nc-violet2:#5B0F9C;" +
  "--nc-blue:#1E7FA8; --nc-lime:#4F7A00; --nc-amber:#9A5B00;" +
  "--nc-card:rgba(16,24,44,.035); --nc-card2:rgba(16,24,44,.06);" +
  "--nc-shadow:rgba(16,24,44,.14);" +
  "--nc-rail1:#FFFFFF; --nc-rail2:#F7F9FD; --nc-rail3:#EFF3FA;" +
  "--nc-railline:rgba(16,24,44,.13); --nc-railglow:rgba(91,63,214,.10);" +
  "--nc-navhead:#6B7690; --nc-navhover:#1B2437; --nc-navlink:#2B3448; --nc-navon:#0B0E16;" +
  /* Same shapes, stronger tints: at .16 on white the active row was invisible. */
  "--nc-navhoverbg:rgba(16,24,44,.05);" +
  "--nc-navonbg:linear-gradient(90deg,rgba(124,92,255,.16),rgba(56,189,248,.10));" +
  "--nc-navonline:rgba(124,92,255,.34); --nc-navicohover:#0A85C4; --nc-navicoon:#6D4AE0;" +
  "--nc-coinbg:linear-gradient(135deg,rgba(124,92,255,.13),rgba(247,37,133,.08));" +
  "--nc-cardbg:rgba(16,24,44,.035);" +
  "--nc-sel-bg:#FFFFFF; --nc-sel-text:#0B0E16; --nc-sel-line:rgba(16,24,44,.22);" +

  /* The families the pages declare for themselves, re-pointed at the palette
     above. Nine pages share the first set; index and tools have their own
     names for the same ideas. */
  "--ink:var(--nc-bg); --panel:var(--nc-bg2); --void:var(--nc-bg); --void2:var(--nc-bg3);" +
  "--txt:var(--nc-text); --white:var(--nc-text); --dim:var(--nc-dim);" +
  "--line:var(--nc-line); --cyan:var(--nc-cyan); --pink:var(--nc-pink);" +
  "--magenta:var(--nc-pink); --mag:var(--nc-mag); --violet:var(--nc-violet);" +
  "--lime:var(--nc-lime); --amber:var(--nc-amber);" +
  "--grad:linear-gradient(110deg,var(--nc-violet),var(--nc-cyan) 48%,var(--nc-pink));" +
"}" +

/* Body and the rail are painted per page, so they are set here rather than
   left to whichever literal happened to be in that page's stylesheet. */
"html[data-theme=\"light\"] body{background:var(--nc-bg);color:var(--nc-text);}" +
"html[data-theme=\"light\"] .sidebar{background:rgba(255,255,255,.86);" +
  "border-right:1px solid var(--nc-line);}" +
"html[data-theme=\"light\"] .sidebar a{color:var(--nc-text);}" +
"html[data-theme=\"light\"] .sidebar{border-right:1px solid var(--nc-line) !important;box-shadow:1px 0 0 rgba(16,24,44,.05) !important;}" +
"html[data-theme=\"light\"] .sidebar::before{opacity:.25;}" +
"html[data-theme=\"light\"] .sidebar a:hover{text-shadow:none !important;background:rgba(0,119,140,.09) !important;}" +
"html[data-theme=\"light\"] .sidebar a::after{opacity:.5;}" +
"html[data-theme=\"light\"] .card,html[data-theme=\"light\"] .panel,html[data-theme=\"light\"] .plan,html[data-theme=\"light\"] .tile,html[data-theme=\"light\"] .tool,html[data-theme=\"light\"] .box{" +
  "background:var(--nc-bg2);border:1px solid var(--nc-line);}" +

/* A white page with the dark theme's drop shadows looks like a photocopy of a
   page. Softer, tighter, and tinted with the ink colour instead of black. */
"html[data-theme=\"light\"] [class*=\"card\"],html[data-theme=\"light\"] [class*=\"panel\"]{" +
  "box-shadow:0 1px 2px rgba(16,24,44,.04),0 8px 24px -12px var(--nc-shadow);}" +

/* Images and video keep their own colour; the decorative blurred orbs on the
   AI pages are pure neon on black and turn into bruises on white. */
"html[data-theme=\"light\"] .orb{opacity:.13;}" +

/* The cross-fade. Painted properties only — never `all`, which would sweep up
   transforms and layout and make every theme flip a lurch. */
"html.nc-theming,html.nc-theming *{transition:background-color .28s ease,color .28s ease," +
  "border-color .28s ease,box-shadow .28s ease,fill .28s ease,stroke .28s ease !important;}" +
"@media (prefers-reduced-motion:reduce){html.nc-theming,html.nc-theming *{transition:none !important;}}" +

/* ---- the three-way switch ---- */
".nc-themerow{display:flex;gap:0;background:var(--nc-card);border:1px solid var(--nc-line2);" +
  "border-radius:10px;overflow:hidden;margin-top:6px;}" +
/* 44px, because a sweep of all 27 pages found these at 30 and 34 — the one
   control that appears on every single page, and the one that was too small
   to hit. The bar is 52px tall, so 44 fits inside it with room to spare. */
".nc-themebtn{flex:1;min-height:44px;padding:7px 4px;border:0;background:none;cursor:pointer;color:var(--nc-dim);" +
  "font:inherit;font-size:.72rem;font-weight:700;display:grid;place-items:center;gap:2px;" +
  "transition:background .18s,color .18s;}" +
/* The language picker is declared in each page's own sidebar markup and
   styled by that page, so 27 stylesheets each decided its height and all
   of them landed on 28px. One rule here reaches every one of them. */
".themewrap select,#ncbar select,select#langpick{min-height:44px;}" +
".nc-themebtn:hover{color:var(--nc-text);background:var(--nc-card2);}" +
".nc-themebtn:focus-visible{outline:2px solid var(--nc-cyan);outline-offset:-2px;}" +
".nc-themebtn.on{background:linear-gradient(135deg,var(--nc-violet),var(--nc-cyan));color:#04121a;}" +
"html[data-theme=\"light\"] .nc-themebtn.on{color:#fff;}" +
".nc-themebtn svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:2;" +
  "stroke-linecap:round;stroke-linejoin:round;}";
document.head.appendChild(ncThemeStyle);
/* And the skin goes back on top of it. ncApplyTheme() ran further up, before
   this sheet existed, so anything it painted is now underneath the base
   palette. One more pass puts the cyber theme back at the end of the head,
   where it outranks what it is meant to override. No-op when no skin is on. */
ncApplyTheme();

/* The switch itself: sun, monitor, moon. Built wherever a page keeps its
   language box, which is the sidebar on most pages and the collapsed corner
   control on the ones without a rail. */
const NC_THEME_ICONS = {
  light: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/>' +
    '<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  system: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="13" rx="2"/>' +
    '<path d="M8 21h8M12 17v4"/></svg>',
  dark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 13a8.5 8.5 0 01-10-10 8.5 8.5 0 1010 10z"/></svg>'
};

/* ============================================================================
   THE STICKY HEADER
   ============================================================================
   Language, Theme and Vibe used to live at the bottom of the sidebar. That is
   the one place on the page you cannot see once you scroll — and on the pages
   with no rail at all (editor, games, pricing, the family dashboard) they fell
   back to a collapsed corner button, so the same three controls were in two
   different places depending on which page you were on.

   This puts them in one fixed strip across the top that survives scrolling and
   is identical everywhere.

   It is built as a HOST rather than as three more controls: the inner div
   carries class "themewrap", which is exactly what ncBuildThemeSwitch() and
   ncBuildGenZToggle() already look for, and the bar is inserted as the first
   element of the body so querySelector finds it before the sidebar's. Neither
   builder needed changing. The language <select> is hard-coded into each
   page's sidebar markup, so that one is moved rather than rebuilt — moved, not
   copied, because two elements with id="langpick" is one element as far as
   getElementById is concerned, and the wrong one would win.
   ============================================================================ */
const NC_BAR_H = 52;

/* ============================================================================
   THE RAIL'S OWN SWITCH
   ============================================================================
   Read and applied at the top of this file rather than inside ncBuildBar,
   because ncBuildBar runs on DOMContentLoaded and this has to be on the
   element BEFORE the first paint or a reader who has put the rail away sees it
   flash in and slide out again on every single navigation. nova.js is a
   parser-blocking script at the end of <body>, so a class set here lands
   before the page is drawn.

   The state is one flag on this device. It is not an account setting and does
   not sync: "I want more room on this screen" is about the screen, and a
   reader on a laptop and a reader on a big monitor want different answers.
   ============================================================================ */
var NC_RAIL_KEY = 'nc_rail_off';

function ncRailHidden() {
  try { return localStorage.getItem(NC_RAIL_KEY) === '1'; } catch (e) { return false; }
}
function ncApplyRail(off) {
  document.documentElement.classList.toggle('nc-rail-off', !!off);
  var b = document.getElementById('ncrail');
  if (b) {
    b.setAttribute('aria-pressed', off ? 'true' : 'false');
    b.setAttribute('aria-label', off ? 'Show the sidebar' : 'Hide the sidebar');
    b.title = off ? 'Show the sidebar' : 'Hide the sidebar';
  }
}
function ncToggleRail() {
  var off = !ncRailHidden();
  try { localStorage.setItem(NC_RAIL_KEY, off ? '1' : '0'); } catch (e) {}
  ncApplyRail(off);
}
window.ncToggleRail = ncToggleRail;
/* Immediately, at parse time — see above. */
if (ncRailHidden()) document.documentElement.classList.add('nc-rail-off');

function ncBuildBar() {
  if (NC_EMBED) return null;                       // pages embedded in a tab host
  let bar = document.getElementById('ncbar');
  if (bar) return bar.querySelector('.themewrap');

  const css = document.createElement('style');
  css.id = 'ncbar-css';
  css.textContent =
    /* The bar's height, published so a page can position against it.

       It was a JS constant only, so anything that wanted to sit below the bar
       had to know the number by heart. The family dashboard's sticky header
       did not: it stuck at top:0, which is UNDER a fixed bar, so its title row
       was permanently hidden behind the bar and only the tab strip showed —
       with page content ghosting through the sliver that peeked out. Anything
       sticky on any page needs this, so it goes where CSS can reach it. */
    ':root{--nc-bar-h:' + NC_BAR_H + 'px}' +
    '#ncbar{position:fixed;top:0;left:0;right:0;height:' + NC_BAR_H + 'px;z-index:990;' +
      /* The right padding reserves the coins badge's strip. #ncpts is fixed to
         the top-right corner and sits ABOVE the bar, while .themewrap scrolls
         sideways once the controls stop fitting — so on a phone whichever
         control happened to be scrolled to the end ended up underneath the
         badge and could not be pressed. Measured at 320px the theme dropdown
         ran 33px under it, at 480px the language picker 58px. Reserving the
         badge's own width (63px plus its offset) means the scroll stops short
         of it instead. Costs nothing on a desktop, where the controls never
         reach that far anyway.

         The width is a variable now rather than a flat 88px, because the badge
         grew: it carries the streak as well as the coins, so "🪙 1240 🔥 7" is
         wider than the number the reserve was measured from. ncPaintBadge()
         measures the live element and writes --nc-badge-res; 88px stays as the
         fallback for the first paint, before there is anything to measure. */
      'display:flex;align-items:center;gap:14px;box-sizing:border-box;' +
      'padding:0 var(--nc-corner-res,var(--nc-badge-res,88px)) 0 14px;' +
      'background:var(--nc-bar-bg,rgba(10,13,24,.72));' +
      'border-bottom:1px solid var(--nc-line2,rgba(255,255,255,.08));' +
      'backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px) saturate(1.4)}' +
    /* THE BAR IS NOT PART OF THE PAGE'S FORM.
       report.html styles its own submit control with a bare `button { width:
       100%; margin-top:22px }`, and a bare element selector reaches anything
       this file puts on that page. "Ask Nova" came out 738px wide on an 844px
       screen and shoved the "?" clean off the right-hand edge — at every
       width, on the one page whose whole purpose is reporting a problem.

       flex:0 0 auto did not save it: with flex-basis auto the basis IS the
       width, so width:100% still won.

       Margins are reset for the whole bar, since nothing in it sets one
       vertically and a page's `margin-top:22px` would drop a control through
       the bar's floor. Width is NOT: #ncrail and #ncguidebtn each declare
       36px, and a blanket `#ncbar button{width:auto}` outranks a plain
       `#ncrail{...}` and shrank both to the width of their own glyph. Only
       #ncaskbtn has no width of its own, so only #ncaskbtn is given one —
       just below, in its own rule, where it cannot reach anything else. */
    '#ncbar button,#ncbar>a{max-width:none;margin-top:0;margin-bottom:0}' +
    'html[data-theme="light"] #ncbar{--nc-bar-bg:rgba(255,255,255,.78)}' +
    /* Sits beside the rail, not under it — but only where there IS a rail.
       The editor, trends and the family page have no .sidebar, and offsetting
       the bar by a rail that is not there leaves a dead strip down the left,
       which is the same mistake the body margin made before it was scoped. */
    '@media (min-width:761px){body:has(.sidebar) #ncbar{left:var(--nc-rail)}}' +
    /* trends.html brings its own rail (.nc-sidebar, 248px, hidden at 900px)
       rather than the shared .sidebar, so the rule above never matched it and
       the bar started at x=0 — straight over that page's own navigation. Its
       width already lives in a variable the page defines, and its own
       breakpoint is 900px, so both are borrowed rather than guessed at. */
    '@media (min-width:901px){body:has(.nc-sidebar) #ncbar{left:var(--nc-sidebar,248px)}}' +
    /* flex:1 matters. As a bare flex item this scroller sized itself to 168px
       on editor.html while holding 607px of controls, so everything past the
       theme switch was clipped out of a page that had no sidebar to fall back
       on. Told to fill the bar, it stops guessing. */
    '#ncbar .themewrap{display:flex;align-items:center;gap:16px;min-width:0;flex:1 1 auto;' +
      'padding:0 !important;margin:0;flex-wrap:nowrap;overflow-x:auto;' +
      'scrollbar-width:none}' +
    '#ncbar .themewrap::-webkit-scrollbar{display:none}' +
    /* The controls were built for a narrow column: stacked, each with a block
       label above it and a bottom margin. Laid on their side here. */
    '#ncbar .themewrap > *{margin:0 !important;flex:none;display:flex;' +
      'align-items:center;gap:8px}' +
    '#ncbar .themewrap label{margin:0 !important;font-size:.72rem;opacity:.55;' +
      'white-space:nowrap;letter-spacing:.02em}' +
    /* WHAT GIVES WAY FIRST WHEN THE BAR RUNS OUT OF ROOM.

       .themewrap scrolls sideways when its contents do not fit, with the
       scrollbar hidden — which on a wide screen is invisible and on a
       narrower one silently cuts whatever is at the right-hand end. Measured
       in Portuguese: it fits down to 1500px, is 13px short at 1440, and 150px
       short at 1280, and the thing sitting at that end is the language
       picker. So the control for choosing a language was the one control the
       layout ate, and it was reported exactly that way — "the language button
       is not full".

       The three words Tema / Estilo / Idioma cost about 150px with their
       gaps, and every one of them labels a control that already says what it
       is: a sun and a moon, a Normal/Gen Z pair, and a list of languages
       written in their own alphabets. So they are what gives way. Below
       1500px the labels go and the controls stay whole, which is the right
       way round. */
    /* !important, because two of the three labels are written with an inline
       display:block and an inline style beats a stylesheet rule that does not
       insist. So "Vibe" and "Theme" never went, at any width, and the 90px
       they hold is the difference between the language picker fitting at
       1024 and being cut through its arrow. The sheet rule further down is
       also !important and comes later, so the labels still show in the
       sheet, where they are wanted. */
    '@media (max-width:1500px){#ncbar .themewrap label{display:none !important}' +
      '#ncbar .themewrap{gap:10px}}' +
    /* And below that, the cyber-theme picker — the one control here that is
       decoration rather than a setting — goes too, rather than letting the
       scroll eat something that is not. */
    '@media (max-width:1400px){#ncbar #nc-skinpick{display:none}}' +
    '#ncbar #nc-themerow .nc-themerow{margin-top:0;width:104px}' +
    '#ncbar #nc-themerow .nc-themebtn{padding:5px 4px;min-height:44px}' +
    '#ncbar #genzToggle{width:148px}' +
    '#ncbar #genzToggle > div{padding:5px 4px}' +
    /* width:auto beats the pages that style their sidebar select as
       width:100% — in a flex row that resolved to 615px on publish.html and
       pushed everything else out of the bar. */
    '#ncbar select{width:auto !important;max-width:170px;' +
      'padding:5px 26px 5px 9px;border-radius:9px;font-size:.78rem;' +
      'background:var(--nc-card,rgba(255,255,255,.05));color:var(--nc-text,inherit);' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.15))}' +
    /* Reserve the strip's height. These are the same containers the rail
       offset uses, so a page that offsets a wrapper keeps offsetting the
       wrapper and one that offsets the body keeps offsetting the body —
       adding a second rule with a different idea of the layout is what put
       the hero 432px from the edge the last time. */
    '@media (min-width:761px){' +
      'body:has(#ncbar) .content,body:has(#ncbar) .shell,body:has(#ncbar) .main' +
        '{padding-top:' + NC_BAR_H + 'px}' +
      /* A BORDER, NOT PADDING, ON THIS BRANCH.
         These are the pages with no wrapper — Profile, Privacy, Terms, Report —
         and every one of them sets its own top padding for the gap it wants
         under its masthead. Writing padding-top here REPLACED that: Profile
         asks for 34px and got exactly 52, the bar's height and not a pixel
         more, so its title sat welded to the underside of the bar.

         A transparent top border reserves the same 52px and leaves the page's
         padding where it was, so the gap each page asked for is the gap it
         gets. The border is invisible: the bar is opaque and sits over it, and
         the body background paints under it by default. */
      'body:has(#ncbar):not(:has(.content)):not(:has(.shell)):not(:has(.main))' +
        '{border-top:' + NC_BAR_H + 'px solid transparent}' +
    '}' +
    /* On a phone the rail is a bottom strip and the bar is the full width.

       THE SETTINGS GO BEHIND ONE BUTTON.

       They used to be laid out flat, squeezed: the three theme buttons at
       84px, the skin picker at 116, the language picker, the Gen Z switch,
       and whatever was left over for the brand. On a 390px phone "whatever
       was left over" is 76px, so the site's own name rendered as "No" —
       clipped mid-word, in the most valuable strip on the screen, on every
       page. The three theme buttons came out 27px wide, which is not a tap
       target.

       None of those controls is something you touch twice a year. Appearance
       and language belong in a menu; they were only ever laid out flat
       because on a 1440px desktop there is room to be lazy about it. So on a
       phone the whole themewrap drops into a sheet under one 40px button and
       the bar gets its width back.

       1023 AND NOT 760, WHICH IS THE OTHER BREAKPOINT ON THIS BLOCK.

       760 is where the rail becomes a bottom strip; it is not where these
       controls stop fitting. Laid flat they need about 850px: the theme
       label and its three buttons, the skin picker at 170, the Gen Z switch
       at 261, the language label and its picker at 157. On a 768px tablet
       the bar also starts at the rail, so there are 592px for 850px of
       controls — the language picker ended up at x=814 on a 768 screen,
       entirely off the side, and took the page's horizontal scroll with it.

       So the sheet covers everything below 1024 and the strip rules keep
       their own 760 block further down. The two were one block until the
       tablet sweep caught this. */
    /* The right padding was a flat 96px here, which is the coins badge and
       nothing else. The trial/plan pill sits to the left of the coins, so
       between 761 and 1023 it was drawn over Ask Nova and the help button —
       measured at 900: the pill at x 709-817, Ask Nova at 650-760. The
       desktop rule already reserves both; this one now reads the same
       measurement. */
    '@media (max-width:1023px){#ncbar{padding:0 var(--nc-corner-res,96px) 0 10px;gap:8px}' +
      /* Out of the bar's flow and into a panel hanging off it. Positioned
         from the right edge rather than the button, so it cannot be pushed
         off-screen by a page that adds something of its own to the bar. */
      /* padding carries !important because the flat-bar rule above sets
         `padding:0 !important` — it has to, because the pages this wrap is
         adopted from bring their own. In the sheet that left every control
         hard against the border and the labels touching the rounded corner;
         only another !important reaches it.
         overflow-x too: the bar version scrolls sideways, which in a
         column-shaped menu would clip the shadow and add a scrollbar to a
         list that already fits. */
      '#ncbar .themewrap{position:absolute;top:100%;right:8px;left:auto;' +
        'display:none;flex-direction:column;align-items:stretch;gap:14px;' +
        'width:min(19rem,calc(100vw - 16px));padding:14px !important;margin-top:6px;' +
        'overflow-x:hidden;' +
        'border-radius:14px;border:1px solid var(--nc-line2,rgba(255,255,255,.15));' +
        /* Two layers, and the bottom one is the point. --nc-bar-bg is the top
           bar's colour and every skin defines it translucent, because a bar
           is meant to have the page sliding under it. A menu is not: with
           just that, the page showed straight through the sheet and the word
           LANGUAGE was printed over BioSentinel's vault tiles. --nc-bg is the
           page's own background, so it is opaque in every skin and in both
           light and dark; the bar tint goes on top of it as an image so the
           sheet still looks like it belongs to the bar it hangs off. */
        'background-color:var(--nc-bg,#0a0d16);' +
        'background-image:linear-gradient(var(--nc-bar-bg,rgba(10,13,24,.98)),' +
          'var(--nc-bar-bg,rgba(10,13,24,.98)));' +
        '-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);' +
        'box-shadow:0 18px 50px rgba(0,0,0,.6);max-height:70vh;overflow-y:auto}' +
      '#ncbar.ncset-open .themewrap{display:flex}' +
      /* In a sheet there is room for the words again, so the labels come
         back — the flat bar was the only reason they had to go. */
      '#ncbar .themewrap label{display:block !important;font-size:.72rem;' +
        'font-weight:800;letter-spacing:.08em;text-transform:uppercase;' +
        'opacity:.6;margin:0 0 6px}' +
      /* Full width inside the sheet: these were the 27x44 targets.

         Named ids first, then a catch-all. The language picker arrives from
         whichever page shipped it, wrapped in whatever that page felt like
         wrapping it in — usually a label or a bare div sized to its content,
         which left the select 131px wide in a 304px sheet however many
         !importants the select itself carried. `width:100%` on a select is
         100% of that wrapper, so the wrapper is the thing to widen, and only
         a catch-all reaches all of them. */
      '#ncbar #nc-themerow,#ncbar #genzwrap,#ncbar #ncLangPick{width:100%}' +
      '#ncbar .themewrap > *{width:100%;max-width:100%;box-sizing:border-box}' +
      /* #nc-themerow is itself a flex ROW holding a label, the three theme
         buttons and the skin picker side by side — which is why width:100%
         on the select did nothing: it was a flex item sharing 302px with two
         siblings and came out 131 wide. In the sheet these are two separate
         settings and each gets its own line. */
      '#ncbar #nc-themerow,#ncbar #genzwrap{display:flex;flex-direction:column;' +
        'align-items:stretch;gap:8px}' +
      '#ncbar #nc-themerow .nc-themerow{width:100%;display:flex}' +
      '#ncbar #nc-themerow .nc-themerow button{flex:1 1 0;min-height:44px}' +
      '#ncbar #genzToggle{width:100%}' +
      '#ncbar #genzToggle > div{flex:1 1 0;text-align:center;min-height:44px;' +
        'display:flex;align-items:center;justify-content:center}' +
      /* width:auto is what the desktop rule needs; in the sheet the select
         should fill the row, so both the width and the cap are overridden. */
      '#ncbar select{width:100% !important;max-width:none;font-size:.9rem;' +
        'min-height:44px;padding:10px 30px 10px 12px}' +
      /* The button itself. 40px square, and it sits in the bar where the
         controls used to start. */
      '#ncgear{display:flex;align-items:center;justify-content:center;' +
        'width:40px;height:40px;flex:0 0 auto;padding:0;border-radius:11px;' +
        'cursor:pointer;color:var(--nc-text,inherit);' +
        'background:var(--nc-card,rgba(255,255,255,.05));' +
        'border:1px solid var(--nc-line2,rgba(255,255,255,.15))}' +
      '#ncbar.ncset-open #ncgear{background:var(--nc-cyan,#00F0FF);color:#04121a;' +
        'border-color:transparent}' +
      '#ncgear svg{width:20px;height:20px;display:block}' +
      /* The brand can breathe now: it is the reason for all of the above. */
      '#ncbar #ncbrand{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;' +
        'min-width:0;flex:0 1 auto}}' +
    /* Reserving the bar's height is the strip's breakpoint, not the sheet's.
       Above 760 there are rules further up that offset .content/.shell/.main
       instead, and doing both puts the page 104px down. */
    '@media (max-width:760px){body{padding-top:' + NC_BAR_H + 'px}}' +
    /* Wide enough to lay the controls out flat, so the button that would open
       them has nothing to open. */
    '@media (min-width:1024px){#ncgear{display:none}}' +
    /* The sidebar copy would be a second set of the same three controls. */
    '.sidebar .themewrap{display:none !important}' +

    /* THE TWO BUTTONS THE BAR GAINED.
       Both are square-ish chrome in the same shape as the gear, so the bar
       reads as one row of controls rather than three different ideas. */
    '#ncrail{display:flex;align-items:center;justify-content:center;' +
      'width:36px;height:36px;flex:0 0 auto;padding:0;border-radius:10px;' +
      'cursor:pointer;color:var(--nc-text,inherit);' +
      'background:var(--nc-card,rgba(255,255,255,.05));' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.15))}' +
    '#ncrail svg{width:18px;height:18px;display:block}' +
    '#ncrail:hover{border-color:var(--nc-cyan,#00E5FF)}' +
    /* Pressed means the rail is away. The filled state says which way round
       it is without needing the tooltip, because the icon itself is the same
       shape either way. */
    '#ncrail[aria-pressed="true"]{background:var(--nc-cyan,#00F0FF);color:#04121a;' +
      'border-color:transparent}' +
    /* Below 761px the rail IS the navigation, so the switch that removes it
       is not offered. */
    '@media (max-width:760px){#ncrail{display:none}}' +

    /* Ask Nova sits at the far right of the flat bar, under the corner the
       card opens in. margin-left:auto rather than a spacer element, so it
       still lands right when the controls collapse into the phone sheet and
       the row is only this and the two icons. */
    /* width:auto is load-bearing — see the bar rule above. Without it a page
       with a bare `button { width:100% }` makes this control as wide as the
       screen and pushes the "?" off the edge. */
    '#ncaskbtn{margin-left:auto;display:flex;align-items:center;gap:7px;width:auto;' +
      'flex:0 0 auto;height:36px;padding:0 13px;border-radius:99px;cursor:pointer;' +
      'font:inherit;font-size:.78rem;font-weight:700;letter-spacing:.01em;' +
      'color:var(--nc-text,inherit);' +
      'background:var(--nc-card,rgba(255,255,255,.05));' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.15))}' +
    '#ncaskbtn svg{width:16px;height:16px;display:block;flex:0 0 auto;' +
      'color:var(--nc-cyan,#00E5FF)}' +
    '#ncaskbtn:hover{border-color:var(--nc-cyan,#00E5FF)}' +
    /* The words go before the bar does. Under about 560px the row is the two
       icons and this, and "Ask Nova" is the first thing that can be spared —
       the speech bubble is not ambiguous, and the tooltip and aria-label both
       still say it in full. */
    '@media (max-width:560px){#ncaskbtn{padding:0;width:36px;justify-content:center}' +
      '#ncaskbtn span{display:none}}' +
    /* The "?" beside it, in the same shape as the rail switch so the bar's
       three icons read as one set. margin-left:0 because Ask Nova has already
       taken the free space with its auto. */
    '#ncguidebtn{margin-left:0;display:flex;align-items:center;justify-content:center;' +
      'width:36px;height:36px;flex:0 0 auto;padding:0;border-radius:10px;cursor:pointer;' +
      'font:inherit;font-size:1rem;font-weight:800;line-height:1;' +
      'color:var(--nc-text,inherit);' +
      'background:var(--nc-card,rgba(255,255,255,.05));' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.15))}' +
    '#ncguidebtn:hover{border-color:var(--nc-cyan,#00E5FF)}' +
    /* The seventy lines that stood here placed the Jarvis pill in the bar's
       reserved gap, across four width bands, and docked its sheet under the
       bar. Every selector in them read `.jr-pill` or `.jr-sheet`, and both
       elements were built by jarvis.js — which is deleted. Rules that can
       never match are still parsed and still shipped on every page, and the
       comments around them described a collision with a file no longer here,
       which is worse than the bytes: the next person to read this would go
       looking for it. The bar keeps the gap; nothing sits in it now. */
    /* The coins badge and the Pro badge are already at the far right of the
       strip's height, so they read as part of the bar rather than fighting it —
       they only need centring against it. */
    '#ncpts{top:' + Math.round((NC_BAR_H - 32) / 2) + 'px}' +
    /* PRINTING.
       Everything nova.js pins to the viewport is screen furniture: the top
       bar, the settings cog, the coins badge, the corner button, the toast,
       the Nova pill and the cookie banner. On paper they are stamped wherever
       they happened to be sitting — measured, a printed copy of the terms had
       a cog over the first heading and a coin count in the top corner of
       every page.

       It lives here rather than in the two pages that get printed because
       nova.js is what puts these on the page, so nova.js is what should take
       them off it. Every page gets a printable version for free, and a new
       piece of furniture added later only has to be hidden once. */
    '@media print{#ncbar,#ncgear,html:root body #ncpts,#ncst,#nctoast,#nccookie,#nchq-btn,' +
      '.nca,.sidebar,.nc-sidebar{display:none !important}' +
      'body{padding-top:0 !important}}';
  document.head.appendChild(css);

  bar = document.createElement('div');
  bar.id = 'ncbar';
  const inner = document.createElement('div');
  inner.className = 'themewrap';              // what the two builders look for
  bar.appendChild(inner);

  /* PUT THE RAIL AWAY, BRING IT BACK.
     First in the bar, because the bar's left edge IS the rail's right edge on
     a desktop — the button sits exactly where the thing it controls stops.
     Hidden below 761px by the stylesheet above: down there the rail is the
     bottom strip and it is the only navigation there is. */
  const railBtn = document.createElement('button');
  railBtn.id = 'ncrail';
  railBtn.type = 'button';
  railBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="4" width="18" height="16" rx="2"></rect>' +
    '<path d="M9 4v16"></path>' +
    '</svg>';
  railBtn.addEventListener('click', function (e) { e.stopPropagation(); ncToggleRail(); });
  bar.insertBefore(railBtn, inner);

  /* THE ONE BUTTON THE PHONE SHEET HANGS OFF.
     Built on every screen and hidden by CSS above 760px, rather than built
     conditionally — the bar is made once at parse time and a phone that is
     rotated, or a desktop window dragged narrow, would otherwise be left
     with a sheet and nothing to open it. It is in the DOM before .themewrap
     is filled, so it keeps its place at the left of the bar whatever the two
     builders and the adoption pass below put in there. */
  const gear = document.createElement('button');
  gear.id = 'ncgear';
  gear.type = 'button';
  gear.setAttribute('aria-label', 'Appearance and language');
  gear.setAttribute('aria-expanded', 'false');
  gear.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="3"></circle>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
    '</svg>';
  gear.addEventListener('click', function (e) {
    e.stopPropagation();
    const open = bar.classList.toggle('ncset-open');
    gear.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  bar.insertBefore(gear, inner);

  /* Anywhere else closes it. `mousedown` and not `click`, so a tap that
     starts outside the sheet closes it before whatever it landed on runs —
     otherwise the first tap on a page behind the sheet is spent shutting it.
     Taps inside the sheet are exempt: choosing a language is one tap, and
     the select's own dropdown counts as inside. */
  document.addEventListener('mousedown', function (e) {
    if (!bar.classList.contains('ncset-open')) return;
    if (inner.contains(e.target) || gear.contains(e.target)) return;
    bar.classList.remove('ncset-open');
    gear.setAttribute('aria-expanded', 'false');
  }, true);
  /* Escape closes it too — it is a menu, and that is what menus do. */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !bar.classList.contains('ncset-open')) return;
    bar.classList.remove('ncset-open');
    gear.setAttribute('aria-expanded', 'false');
    gear.focus();
  });

  /* ASK NOVA, ON PURPOSE.
     The card still arrives on its own three seconds into a visit, but that is
     one moment and a reader who was reading something else at the time had no
     way back to it. This is that way back, and it is at the RIGHT end of the
     bar because that is where the card opens — a button on one side of the
     screen opening a panel on the other is a small puzzle nobody should have
     to solve.

     It resolves NC_ASK at click time rather than holding a reference: this
     file is a plain script and nova-ask.js is deferred, so nova-ask.js has not
     run yet when this button is built. If for any reason it never arrives, the
     button says so instead of doing nothing. */
  const askBtn = document.createElement('button');
  askBtn.id = 'ncaskbtn';
  askBtn.type = 'button';
  askBtn.title = 'Ask Nova what to do';
  askBtn.setAttribute('aria-label', 'Ask Nova what to do');
  askBtn.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"></path>' +
    '</svg><span data-t="asknova">Ask Nova</span>';
  askBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (window.NC_ASK && window.NC_ASK.open) window.NC_ASK.open();
    else toast('The assistant has not loaded on this page.');
  });
  bar.appendChild(askBtn);

  /* HOW DO I USE THIS PAGE?
     nova-guide.js has a written walkthrough for twenty-four pages — local,
     instant, and working with the network off, which is the whole reason the
     steps are written down rather than asked of a model. It used to hang off
     the Jarvis pill; that file is deleted, so the button lives here now,
     beside the assistant it hands off to.

     Built even when nova-guide.js is missing, and says so if pressed. A "?"
     that silently does nothing is worse than no "?" at all. */
  const guideBtn = document.createElement('button');
  guideBtn.id = 'ncguidebtn';
  guideBtn.type = 'button';
  guideBtn.textContent = '?';
  guideBtn.title = 'How do I use this page?';
  guideBtn.setAttribute('aria-label', 'How do I use this page?');
  guideBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    /* The button asks "how do I use THIS PAGE?", so nova-guide.js answers it —
       it has the written detail for twenty-four pages, and it only ever opens
       because somebody pressed this. The first-visit site tour that used to
       sit behind it as a last resort has been removed. */
    /* The screen helper first. It resolves which screen this actually is —
       which Studio route, which framed tool — and hands the matching
       walkthrough to the same card, so the bar's "?" and the Help button no
       longer answer differently about the same screen. Plain ncGuide is the
       fallback for a page where nova-help.js has not loaded. */
    if (window.NC_HELP && window.NC_HELP.guide) { window.NC_HELP.guide(); return; }
    if (window.ncGuide && window.ncGuide.show) { window.ncGuide.show(); return; }
    /* The site tour used to be the last fallback here. It is gone, so a page
       nova-guide.js has never heard of says so rather than opening a tour
       about something else. */
    toast('The page guide has not loaded on this page.');
  });
  bar.appendChild(guideBtn);

  document.body.insertBefore(bar, document.body.firstChild);

  /* Bring the page's own language picker across, label and all. */
  const old = document.querySelector('.sidebar .themewrap');
  if (old) while (old.firstChild) inner.appendChild(old.firstChild);

  /* ADOPT ANYTHING ALREADY BUILT.
     The Gen Z toggle boots from its own DOMContentLoaded listener, and on a
     page where nova.js is parsed after the document is ready that listener
     never waits — it runs at parse time, before this bar exists, and mounts
     into the corner box instead. The editor was doing exactly that. Rather
     than depend on an ordering that is not ours to guarantee, take back
     whatever landed elsewhere. */
  ['#genzwrap', '#nc-themerow'].forEach(function (sel) {
    const el = document.querySelector(sel);
    if (el && !bar.contains(el)) inner.appendChild(el);
  });
  const stray = document.getElementById('ncLangPick');
  if (stray && !bar.contains(stray)) inner.appendChild(stray.parentElement || stray);

  ncBuildBurger(bar);
  ncPhoneUI(bar);
  ncEscapeHatch(bar);

  return inner;
}

/* ============================================================================
   THE PHONE LAYER
   ============================================================================
   Everything below 760px, in one place, because the alternative is the same
   fix pasted into thirty-four pages and forgotten on the thirty-fifth.

   WHAT WAS ACTUALLY WRONG, MEASURED ON A 390px SCREEN

   Five controls in the top bar — settings, ask, help, menu, coins — on a strip
   narrow enough that the coin pill and the menu button had 17px between them.

   Two bars, not one, on the pages that bring their own header. Studio stacked
   nova.js's 52px bar on top of its own 60px one and then showed the points
   total twice, with the two copies disagreeing: 100 in its header, 0 in the
   badge. Socials did the same with its toolbar.

   Decoration landing on words. index.html floats three YouTube cards over the
   hero; on a phone one sits on the eyebrow text and another hangs 18px off the
   right-hand edge. They are positioned for a 1440px canvas and nothing told
   them the canvas had moved.

   Pages five to eleven screens long, because the line height, the section
   padding and the card spacing are all tuned for a desktop column.

   WHAT THIS DOES ABOUT IT

   Three things in the bar, not five: the wordmark, the coins, the menu. The
   settings, ask and help buttons move into the menu sheet, where there is room
   to label them — an icon nobody can name is not a control, and "?" next to
   "gear" next to "speech bubble" was three unlabelled icons in a row.

   One coin total. The badge is repositioned rather than duplicated, because
   addPts() and the sync both find it by id and a second copy would go stale.

   No decorative overlay on a phone, and no second header.
   ============================================================================ */
function ncPhoneUI(bar) {
  if (NC_EMBED) return;
  if (document.getElementById('ncphone-css')) return;

  /* The wordmark. The left third of the bar was empty on a phone once the
     gear moved out, and an empty third at the top of every page is where the
     name of the site belongs.

     CALLED ncbarbrand, NOT ncbrand, AND THAT MATTERS.
     ncBrand() further down this file already owns #ncbrand — the logo and
     wordmark at the top of the sidebar. Using the same id here meant the guard
     found the sidebar's copy, decided the job was done, and never built this
     one; the bar came up with no wordmark on every page that has a sidebar,
     and worked on Studio only because Studio has no .sidebar for ncBrand() to
     fill. A distinct id is the whole fix. */
  if (!document.getElementById('ncbarbrand')) {
    const b = document.createElement('a');
    b.id = 'ncbarbrand';
    b.href = 'index.html';
    b.textContent = 'NovaClip';
    bar.insertBefore(b, bar.firstChild);
  }

  const css = document.createElement('style');
  css.id = 'ncphone-css';
  css.textContent =
    '#ncbarbrand{display:none;text-decoration:none;font:800 1.02rem/1 system-ui,sans-serif;' +
      'letter-spacing:-.02em;color:var(--nc-text,#EAF2FF);flex:0 0 auto;padding:6px 2px}' +

    '@media (max-width:760px){' +

      /* ---- 1. THE BAR: THREE THINGS ---------------------------------- */
      '#ncbarbrand{display:block}' +
      '#ncbar{padding:0 12px !important;gap:10px}' +
      /* Moved into the sheet, where they get words next to them. */
      '#ncbar #ncgear,#ncbar #ncaskbtn,#ncbar #ncguidebtn{display:none !important}' +
      /* The wordmark takes the slack so coins and menu sit hard right. */
      '#ncbarbrand{margin-right:auto}' +

      /* ---- 2. ONE COIN TOTAL, ALWAYS IN THE SAME PLACE --------------- */
      /* html body raises this over the per-page rules that were moving the
         badge around — Studio had it pinned to the bottom-right corner, on top
         of the page, while its own header showed a different number. */
      /* Kept fixed, not made static: the badge is a child of <body>, so
         position:static drops it into the page flow rather than into the bar
         and it disappears off the top of the document. Pinned into the bar's
         row instead — left of the menu button, clear of the wordmark. */
      'html body #ncpts{position:fixed !important;top:' + Math.round((NC_BAR_H - 34) / 2) + 'px !important;' +
        'right:62px !important;left:auto !important;bottom:auto !important;' +
        'margin:0 !important;padding:7px 12px !important;height:34px !important;' +
        'display:flex !important;align-items:center;box-sizing:border-box;' +
        'font-size:.86rem !important;box-shadow:none !important;' +
        'border-radius:99px !important;white-space:nowrap;z-index:991}' +

      /* ---- 3. NO SECOND HEADER -------------------------------------- */
      /* Every one of these is a page's own top bar carrying a logo, a menu
         button and a points total that the site bar two pixels above it is
         already showing. Their real controls are reachable from the menu. */
      'html body .nc-topbar{display:none !important}' +

      /* ---- 4. DECORATION STAYS OFF THE WORDS ------------------------- */
      /* Positioned for a wide canvas, and there is no sane phone position for
         a thing whose whole job is to float in the margin — on 390px there is
         no margin. The orbs and the starfield stay: they sit behind the text
         at z-index 0 or below and cannot collide with it. */
      'html body .ytfloat{display:none !important}' +

      /* ---- 5. READABLE, AND SHORTER --------------------------------- */
      /* The body copy was set at desktop line-height on a column a third as
         wide, which is what made a page of four paragraphs three screens long.
         Floors rather than fixed sizes, so a page that already chose something
         sensible keeps it. */
      /* A 15px floor. Measured, not guessed: the tools shelf was setting body
         copy at 0.8rem, which is 12.8px — the smallest text on the site, on the
         smallest screen, describing what each of ten thousand tools does.
         max(15px,1em) lifts anything that shrank below the floor and leaves
         anything already at or above it alone. */
      /* !important, deliberately. A bare `p` selector loses to any page rule
         with a class in it, and the tools shelf has exactly that — which is
         why the first attempt at this floor changed the colour and left the
         size at 12.8px. A minimum readable size on a phone is not something
         an individual page gets to undercut. */
      'p,li{font-size:max(15px,1em) !important;line-height:1.5}' +

      /* Secondary text was #7E8AA6 everywhere. That holds up over the dark part
         of a page and collapses over the light middle of the hero gradients,
         which is exactly where the home page puts its explanatory copy. Lifted
         on the dark theme, darkened on the light one — the same token, moved
         away from the middle in whichever direction the background is. */
      ':root:not([data-theme="light"]){--nc-dim:#A7B2CC}' +
      ':root[data-theme="light"]{--nc-dim:#4A5568}' +

      'section,header{padding-top:min(6vh,44px);padding-bottom:min(6vh,44px)}' +

      /* ---- 6. NOTHING RUNS OFF THE RIGHT ----------------------------- */
      /* Chip rows are the usual culprit: a row of filters laid out for a wide
         screen puts its last chip past the edge, where it cannot be reached
         because the page itself does not scroll sideways. */
      'html body .chips,html body .filters,html body .tabs,html body .pills{' +
        'flex-wrap:wrap}' +

    '}';
  document.head.appendChild(css);

  /* The three controls the bar gave up, rebuilt in the sheet. They click the
     originals rather than reimplementing them, so there is still exactly one
     copy of what each button does. */
  window.NC_PHONE_EXTRAS = [
    ['ncgear', 'Settings', 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' +
      'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33' +
      ' 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33' +
      'l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09' +
      'A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6' +
      'h.09A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09A1.65 1.65 0 0 0 15 4.6a1.65 1.65 0 0 0 1.82-.33l.06-.06' +
      'a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09' +
      'a1.65 1.65 0 0 0-1.51 1z'],
    ['ncaskbtn', 'Ask Nova', 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7' +
      'a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z'],
    ['ncguidebtn', 'How this works', 'M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01']
  ];
}

/* ============================================================================
   THE PHONE MENU
   ============================================================================
   On a phone the rail stops being a rail. It used to become a 64px strip
   docked along the bottom, holding all fourteen links behind a sideways
   scroll — which meant the navigation was a thing you had to swipe through to
   read, on the device where swiping past something is how you lose it. It also
   ate 74px of every page forever to show four icons at a time.

   So below 760px there is no strip. There is a button, and behind the button
   there are six things:

     Studio · Socials · Games · Family · Pricing · Profile

   Six, not fourteen. A phone menu that needs scrolling has the same problem
   the strip had. These are the six somebody actually opens; everything else on
   the site is reachable from inside them, and the full rail is still there the
   moment the screen is wide enough to hold it.

   The list is hrefs rather than a second copy of the labels: the entries are
   looked up in NC_NAV, so the wording, the icon and the twenty translations
   stay in one place. Rename Studio there and it renames here. */
const NC_PHONE_NAV = [
  'trends.html', 'socials.html', 'game.html',
  'parent.html', 'pricing.html', 'profile.html'
];

function ncPhoneItems() {
  const flat = [];
  NC_NAV.forEach(g => (g.items || []).forEach(i => flat.push(i)));
  /* Mapped in the order written above, not the order of the rail — this is a
     shortlist with its own priorities, and Profile belongs at the end of it
     rather than buried in the middle where NC_NAV keeps it. */
  return (ncIsParent() ? ['parent.html'].concat(NC_PHONE_NAV.filter((h) => h !== 'parent.html')) : NC_PHONE_NAV)
    .map(href => flat.find(i => i[0] === href))
    .filter(Boolean);
}

function ncBuildBurger(bar) {
  if (NC_EMBED) return;
  if (document.getElementById('ncburger')) return;

  const css = document.createElement('style');
  css.id = 'ncburger-css';
  css.textContent =
    /* The button is the only part that lives in the bar. */
    '#ncburger{display:none;align-items:center;justify-content:center;flex:0 0 auto;' +
      'width:40px;height:40px;padding:0;border-radius:11px;cursor:pointer;' +
      'background:none;color:var(--nc-text,#EAF2FF);' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.16))}' +
    '#ncburger span{display:block;width:19px;height:2px;border-radius:2px;background:currentColor;' +
      'box-shadow:0 -6px 0 currentColor,0 6px 0 currentColor}' +

    '@media (max-width:760px){' +
      '#ncburger{display:flex}' +
      /* NO STRIP. The geometry rules further up this file set the rail to
         display:flex !important on a phone, so this needs both the !important
         and the extra specificity of `html body` to actually win — same
         importance and same specificity would come down to source order, and
         source order between two injected stylesheets is not something worth
         depending on. */
      'html body .sidebar{display:none !important}' +
      /* And the 74px that was reserved for it goes back to the page. */
      'html body:has(.sidebar){padding-bottom:0 !important}' +
    '}' +

    /* ---- the sheet ---------------------------------------------------- */
    '#ncsheet{position:fixed;inset:0;z-index:99994;display:flex;flex-direction:column;' +
      'background:var(--nc-bg,#0A0D18);color:var(--nc-text,#EAF2FF);' +
      'padding:0 20px env(safe-area-inset-bottom,18px);overflow-y:auto}' +
    '#ncsheet[hidden]{display:none}' +
    '#ncsheet .nsh{display:flex;align-items:center;justify-content:space-between;' +
      'height:' + NC_BAR_H + 'px;flex:0 0 auto}' +
    '#ncsheet .nsh b{font:800 1rem/1 system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase;' +
      'color:var(--nc-cyan,#00E5FF)}' +
    '#ncsheet .nsx{width:40px;height:40px;border-radius:11px;cursor:pointer;font-size:22px;line-height:1;' +
      'background:none;color:inherit;border:1px solid var(--nc-line2,rgba(255,255,255,.16))}' +
    '#ncsheet nav{display:flex;flex-direction:column;justify-content:center;flex:1 1 auto;' +
      'gap:2px;padding:8px 0 24px}' +
    '#ncsheet a{display:flex;align-items:center;gap:16px;text-decoration:none;color:inherit;' +
      'padding:15px 6px;border-radius:14px;' +
      'font:700 1.6rem/1.15 system-ui,sans-serif;letter-spacing:-.02em}' +
    '#ncsheet a .nci{width:23px;height:23px;flex:0 0 auto;opacity:.75}' +
    /* The page's own routes, set apart by a hairline rather than a heading —
       they are the same kind of thing as the rows above and do not need a
       label to say so. */
    '#ncsheet .nsgrp{display:flex;flex-direction:column;margin-top:10px;padding-top:10px;' +
      'border-top:1px solid var(--nc-line,rgba(255,255,255,.12))}' +
    '#ncsheet a.on{color:var(--nc-cyan,#00E5FF)}' +
    '#ncsheet a.on .nci{opacity:1}' +
    '#ncsheet a:active{background:var(--nc-card,rgba(255,255,255,.06))}' +
    /* A short phone with the browser chrome up has about 500px of room. Six
       rows at 1.6rem plus the header just fits; below that the type steps
       down rather than the last row falling off the bottom. */
    /* The secondary row. Quieter than the six destinations above it:
       these are settings, not places you are going. */
    '#ncsheet .nsx2{display:flex;flex-wrap:wrap;gap:8px;flex:0 0 auto;padding:14px 0 22px;' +
      'border-top:1px solid var(--nc-line,rgba(255,255,255,.14))}' +
    '#ncsheet .nsx2 button{display:flex;align-items:center;gap:9px;cursor:pointer;' +
      'padding:11px 15px;border-radius:12px;font:600 .98rem/1 system-ui,sans-serif;' +
      'background:var(--nc-card,rgba(255,255,255,.06));color:inherit;' +
      'border:1px solid var(--nc-line,rgba(255,255,255,.14))}' +
    '#ncsheet .nsx2 svg{width:17px;height:17px;flex:0 0 auto;opacity:.75}' +
    '@media (max-height:620px){#ncsheet a{font-size:1.3rem;padding:12px 6px}' +
      '#ncsheet .nsx2 button{padding:9px 12px;font-size:.9rem}}' +
    '@media (prefers-reduced-motion:no-preference){' +
      '#ncsheet nav a{animation:ncsIn .26s ease backwards}' +
      '@keyframes ncsIn{from{opacity:0;transform:translateY(9px)}to{opacity:1;transform:none}}}';
  document.head.appendChild(css);

  const btn = document.createElement('button');
  btn.id = 'ncburger';
  btn.type = 'button';
  btn.title = 'Menu';
  btn.setAttribute('aria-label', 'Menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<span></span>';
  bar.appendChild(btn);

  let sheet = null;

  function close() {
    if (!sheet) return;
    sheet.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    try { document.documentElement.style.overflow = ''; } catch (e) {}
    btn.focus();
  }

  function open() {
    const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (!sheet) {
      sheet = document.createElement('div');
      sheet.id = 'ncsheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', 'Menu');
      document.body.appendChild(sheet);
    }
    sheet.innerHTML =
      '<div class="nsh"><b>NovaClip</b>' +
        '<button type="button" class="nsx" aria-label="Close menu">&times;</button></div>' +
      '<nav>' +
        ncPhoneItems().map(([href, label, key, icon], i) => {
          const on = href.toLowerCase() === here;
          return '<a href="' + href + '"' + (on ? ' class="on" aria-current="page"' : '') +
                 ' style="animation-delay:' + (i * 32) + 'ms">' + ncIcon(icon) +
                 '<span class="nct"' + (key ? ' data-t="' + key + '"' : '') + '>' + label + '</span></a>';
        }).join('') +
        /* WHAT THE PAGE ITSELF NAVIGATES TO, WHEN THAT LIVES SOMEWHERE THIS
           MENU CANNOT SEE.
           The rule further up that hides a page's own second header says
           "their real controls are reachable from the menu". On Studio that
           was not true. Its rail is the app's own .nc-sidebar, hidden below
           900px by the bundle, and the burger that opens the drawer version of
           it sits in the .nc-topbar this site hides — so on a phone, Photo,
           Hype Lab and the analytics panel could not be reached at all, and
           from inside any panel there was no way back to Studio home short of
           the browser's back button.

           A page sets NC_PHONE_ROUTES and its own routes appear here, under
           the site's own, in a group of their own. Empty everywhere else, so
           this is one `if` on every other page. */
        (function () {
          var extra = window.NC_PHONE_ROUTES;
          if (!extra || !extra.length) return '';
          return '<div class="nsgrp">' +
            extra.map(function (r, i) {
              /* A row can stand for several addresses: Studio's "Video
                 Planner" is #/ideas, #/scripts and #/thumbnails. The page
                 lists the others in `also`. */
              var on = r.href === location.hash || !!(r.also && r.also.indexOf(location.hash) >= 0);
              return '<a href="' + r.href + '"' + (on ? ' class="on" aria-current="page"' : '') +
                ' style="animation-delay:' + ((ncPhoneItems().length + i) * 32) + 'ms">' +
                '<svg class="nci" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
                'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                '<path d="' + r.path + '"/></svg>' +
                '<span class="nct">' + r.label + '</span></a>';
            }).join('') + '</div>';
        })() +
      '</nav>' +
      /* THE THREE THE BAR GAVE UP.
         Settings, Ask Nova and the page guide were three unlabelled icons in a
         row at the top of a 390px screen. Down here they have their names next
         to them, which is the only reason a phone user knows what any of them
         is. Rendered only where the original button exists, so a page without
         a guide does not advertise one. */
      '<div class="nsx2">' +
        (window.NC_PHONE_EXTRAS || []).filter(function (x) { return document.getElementById(x[0]); })
          .map(function (x) {
            return '<button type="button" data-proxy="' + x[0] + '">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
              'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + x[2] + '"/></svg>' +
              x[1] + '</button>';
          }).join('') +
      '</div>';
    sheet.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    /* The sheet covers the page; letting the page keep scrolling underneath it
       is how you close a menu and find yourself somewhere else. */
    try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
    sheet.querySelector('.nsx').onclick = close;
    /* A HASH LINK DOES NOT NAVIGATE, SO NOTHING WOULD CLOSE THIS.
       The site's own rows go to another page and the menu dies with it. The
       page's own routes change only the hash, so without this the sheet stays
       up, full screen, over the panel it just opened — which looks exactly
       like the link doing nothing. */
    [].forEach.call(sheet.querySelectorAll('.nsgrp a'), function (a) {
      a.onclick = function () { close(); };
    });
    /* Close first, then press the real control — several of them open a panel
       of their own, and opening one underneath a full-screen menu is the same
       as it not working. */
    [].forEach.call(sheet.querySelectorAll('[data-proxy]'), function (b) {
      b.onclick = function () {
        const target = document.getElementById(b.getAttribute('data-proxy'));
        close();
        if (target) setTimeout(function () { target.click(); }, 60);
      };
    });
    const first = sheet.querySelector('nav a');
    if (first) first.focus();
    if (typeof applyLangText === 'function') { try { applyLangText(); } catch (e) {} }
  }

  btn.onclick = function (e) {
    e.stopPropagation();
    (sheet && !sheet.hidden) ? close() : open();
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheet && !sheet.hidden) close();
  });
  /* Back to a wide screen with the sheet still up would leave a full-screen
     panel over a page that has its rail back. */
  addEventListener('resize', function () {
    if (innerWidth > 760 && sheet && !sheet.hidden) close();
  }, { passive: true });
}

/* ============================================================================
   THE SITE TOUR — REMOVED
   ============================================================================
   Four screens explaining what NovaClip is, shown once on a first visit, used
   to load from here. Taken out on request: the first thing a newcomer met was
   a dialog over the top of the site, and the site explains itself faster than
   the tour did.

   What is deliberately still here: the age gate and the cookie choice, which
   are not orientation and are not optional on a site for 13-18s; and
   nova-guide.js behind the "?", which has the written detail for twenty-four
   pages and only ever appears when somebody asks for it.
   ========================================================================= */

/* ============================================================================
   A WAY OFF EVERY PAGE
   ============================================================================
   aim.html, flap.html and reaction.html had no link on them. Not a small rail,
   not a hidden one — zero anchors to another page, at every width. The only
   way out of the target game was the browser's back button, and on an
   installed PWA there is no browser back button. They went unnoticed because
   none of the three was in the width sweep's page list, so the check that
   exists precisely to catch this had never once looked at them.

   Fixing three pages by hand would leave the fourth to be found the same way,
   so the rule lives here instead: if a page has no visible link to another
   page of this site, it gets one. Pages with a rail, a back link or a footer
   already pass and are not touched — the test is the same one the sweep runs.

   Deliberately not on a timer and not repeated. A page that fills itself in
   later (the games do) never REMOVES its links, and re-running this on a
   MutationObserver is how fixRail() once fed itself into a 110-second load. */
function ncEscapeHatch(bar) {
  if (NC_EMBED) return;
  if (document.querySelector('.sidebar, .nc-sidebar')) return;   /* has a rail */

  const wayOut = [...document.querySelectorAll('a[href]')].some(a => {
    const href = a.getAttribute('href') || '';
    if (!/\.html(\?|#|$)/.test(href) || /^https?:/.test(href)) return false;
    const r = a.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cs = getComputedStyle(a);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  });
  if (wayOut) return;

  const out = document.createElement('a');
  out.id = 'ncwayout';
  out.href = 'index.html';
  out.innerHTML =
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M15 18l-6-6 6-6"/></svg><span>NovaClip</span>';
  out.title = 'Back to NovaClip';
  const css = document.createElement('style');
  css.textContent =
    '#ncwayout{display:flex;align-items:center;gap:5px;text-decoration:none;color:inherit;' +
      'font:700 .84rem/1 system-ui,sans-serif;padding:8px 11px;border-radius:10px;' +
      'border:1px solid var(--nc-line,rgba(255,255,255,.16));flex:0 0 auto;min-height:36px}' +
    '#ncwayout:hover{border-color:var(--nc-cyan,#00E5FF)}' +
    /* On the narrowest phone the bar is already carrying a settings button and
       a coin badge; the word goes and the chevron stays, because a control
       that has fallen off the side is the bug this is fixing. */
    '@media (max-width:400px){#ncwayout span{display:none}#ncwayout{padding:8px}}';
  document.head.appendChild(css);
  bar.insertBefore(out, bar.firstChild);
}

function ncBuildThemeSwitch() {
  if (NC_EMBED) return;
  if (document.getElementById('nc-themerow')) return;
  const host = document.querySelector('.themewrap');
  if (!host) return;

  const wrap = document.createElement('div');
  wrap.id = 'nc-themerow';
  wrap.style.marginBottom = '14px';
  const label = document.createElement('label');
  label.setAttribute('data-t', 'theme');
  label.style.cssText = 'display:block;font-size:0.78rem;opacity:0.6;margin-bottom:6px;';
  label.textContent = tr('theme');
  const row = document.createElement('div');
  row.className = 'nc-themerow';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', tr('theme')); row.setAttribute('data-t-aria', 'theme');

  const pref = ncThemePref();
  ['light', 'system', 'dark'].forEach(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'nc-themebtn' + (k === pref ? ' on' : '');
    b.dataset.theme = k;
    b.setAttribute('aria-pressed', String(k === pref));
    b.setAttribute('title', tr('theme_' + k)); b.setAttribute('data-t-title', 'theme_' + k);
    b.setAttribute('aria-label', tr('theme_' + k)); b.setAttribute('data-t-aria', 'theme_' + k);
    b.innerHTML = NC_THEME_ICONS[k];
    b.addEventListener('click', () => ncSetTheme(k));
    row.appendChild(b);
  });

  /* THE CYBER THEMES, AS ONE DROPDOWN
     They were twelve swatches in a row. That made the theme block 638px wide,
     pushed the top bar into horizontal scrolling, and put twelve small targets
     where one would do. A <select> is the same control the language picker
     uses, so the bar now has two dropdowns that behave identically instead of
     one dropdown and a wall of chips.

     The three icon buttons stay: light, auto and dark are the ones people
     actually switch between, and they are one press rather than two. They and
     this list are now two independent controls — the buttons say which side of
     the site you are on, the list says which colours it wears, and neither
     cancels the other. It used to: choosing a cyber theme wrote over "light",
     so all twelve were dark themes whether or not you read on a white page. */
  const skinSel = document.createElement('select');
  skinSel.id = 'nc-skinpick';
  skinSel.setAttribute('aria-label', tr('ui_skin_none')); skinSel.setAttribute('data-t-aria', 'ui_skin_none');
  const skinOn = ncSkinPref();
  /* data-t on every option, not only the first, so switching language relabels
     the whole list in place. The names come from the table as skin_<id>; the
     English in NC_SKINS is the fallback for a language with no entry, so a
     missing translation shows the name rather than an empty row. */
  skinSel.innerHTML = '<option value="" data-t="ui_skin_none">' + tr('ui_skin_none') + '</option>' +
    NC_SKINS.map(sk => '<option value="' + sk.id + '" data-t="skin_' + sk.id + '"' +
      (sk.id === skinOn ? ' selected' : '') + '>' + (tr('skin_' + sk.id) || sk.name) +
      '</option>').join('');
  skinSel.addEventListener('change', () => {
    /* Off leaves the theme alone as well: none means plain light or plain
       dark, whichever you were already on. */
    ncSetSkin(skinSel.value);
  });

  if (!document.getElementById('nc-skinrow-css')) {
    const css = document.createElement('style');
    css.id = 'nc-skinrow-css';
    css.textContent =
      '#nc-skinpick{margin-top:8px;width:100%;min-height:44px;border-radius:10px;padding:6px 10px;' +
        'background:var(--nc-bg3,rgba(255,255,255,.06));color:var(--nc-text,#EAF2FF);' +
        'border:1px solid var(--nc-line,rgba(255,255,255,.14));font:inherit;font-size:.86rem;cursor:pointer}' +
      '#ncbar #nc-skinpick{margin-top:0;width:auto;max-width:170px}' +
      '#ncbar #nc-themerow{display:flex;align-items:center;gap:10px;margin-bottom:0}' +
      '#ncbar #nc-themerow > label{margin-bottom:0}' +
      /* In the bar these two are squeezed into a strip beside everything
         else. In the phone sheet they are a settings list and each one has
         a line to itself, so the widths that keep the bar in order are the
         wrong ones. Both carry an id, which outranks the `#ncbar select`
         rule doing the same job over in the bar's own stylesheet — this is
         where the override has to be to reach them. */
      '@media (max-width:1023px){' +
        '#ncbar #nc-skinpick{width:100%;max-width:100%}' +
        '#ncbar #nc-themerow{flex-direction:column;align-items:stretch;gap:8px}}';
    document.head.appendChild(css);
  }

  wrap.append(label, row, skinSel);
  host.insertBefore(wrap, host.firstChild);
}


/* ============================================================================
   MOTION
   ============================================================================
   One sheet for the whole site, so the timings cannot drift between pages.

   Three rules it follows:

     Transform and opacity only. Those are the two properties a browser can
     animate on the compositor without touching layout or paint, so they hold
     60fps on a phone. Animating height, top or margin does not.

     Nothing animates for longer than it takes to read. Entrances are 420ms,
     hovers 160ms. Anything slower stops feeling like polish and starts
     feeling like waiting.

     prefers-reduced-motion turns all of it off. That setting is often set by
     people who get motion sickness or migraines from parallax and drifting
     panels, so it is honoured completely rather than merely shortened — and
     because the reveal below starts elements at opacity 0, the reduced-motion
     branch has to put them back to 1 or the page would be blank.
   --------------------------------------------------------------------------- */
const ncMotionStyle = document.createElement('style');
ncMotionStyle.id = 'nc-motion-css';
ncMotionStyle.textContent =

/* ---- entrances ---- */
"@keyframes nc-rise{from{opacity:0;transform:translate3d(0,14px,0)}to{opacity:1;transform:none}}" +
"@keyframes nc-fade{from{opacity:0}to{opacity:1}}" +
"@keyframes nc-pop{0%{opacity:0;transform:scale(.94)}60%{opacity:1;transform:scale(1.01)}100%{transform:scale(1)}}" +
"@keyframes nc-sweep{from{background-position:200% 0}to{background-position:-200% 0}}" +
"@keyframes nc-pulse{0%,100%{opacity:.55}50%{opacity:1}}" +

/* The page itself, on arrival. Short and only opacity, so it cannot fight
   whatever the page does with its own layout. */
"body{animation:nc-fade .3s ease both}" +

/* ---- scroll reveal ----
   Elements are marked by script (never by CSS alone), so a page whose script
   fails never ends up with permanently invisible content. */
/* nc-rv, not nc-reveal: that name is the trends page's own, and most of its
   sections were hidden by this rule for good. */
".nc-rv{opacity:0;transform:translate3d(0,16px,0)}" +
/* the end state is written out, not left to the animation: the home page switches every animation off on phones,
   and twelve blocks stayed at opacity 0 there for good */
".nc-rv.nc-in{opacity:1;transform:none;animation:nc-rise .42s cubic-bezier(.22,.7,.3,1) both}" +

/* ---- hover ----
   Cards lift a little and the shadow deepens with them, which is what makes it
   read as height rather than as the card simply moving. */
"[class*=\"card\"],.tile,.plan,.tool,.clip,.scene{transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}" +
"@media (hover:hover){" +
  "[class*=\"card\"]:hover,.tile:hover,.plan:hover,.tool:hover{transform:translateY(-3px);" +
    "box-shadow:0 14px 34px -18px var(--nc-shadow,rgba(0,0,0,.55))}" +
"}" +

/* Buttons and links. The press is a real 1px dip: without it a click on a
   touchscreen has no feedback until the next page paints. */
"button,.btn,.go,.alt,a.button{transition:transform .14s ease,background-color .16s ease," +
  "border-color .16s ease,color .16s ease,box-shadow .16s ease}" +
"button:active,.btn:active,.go:active,.alt:active{transform:translateY(1px)}" +
"@media (hover:hover){button:not(:disabled):hover,.go:not(:disabled):hover{transform:translateY(-1px)}}" +

/* Rail links slide a hair toward the content they open. */
".sidebar a,.sidebar .navlink{transition:background-color .16s ease,color .16s ease,transform .16s ease}" +
"@media (hover:hover){.sidebar a:hover,.sidebar .navlink:hover{transform:translateX(2px)}}" +

/* ---- focus ----
   One visible ring everywhere, because several pages had none and a keyboard
   user could not tell where they were. */
":focus-visible{outline:2px solid var(--nc-cyan,#00F0FF);outline-offset:2px;border-radius:8px}" +

/* ---- loading ----
   A shimmer for anything the site marks as pending, instead of a dead panel. */
".nc-skel{background:linear-gradient(90deg,var(--nc-card,rgba(255,255,255,.04)) 25%," +
  "var(--nc-card2,rgba(255,255,255,.09)) 37%,var(--nc-card,rgba(255,255,255,.04)) 63%);" +
  "background-size:400% 100%;animation:nc-sweep 1.4s linear infinite;border-radius:10px;color:transparent}" +
".nc-busy{animation:nc-pulse 1.2s ease-in-out infinite}" +

/* Numbers that tick should not also reflow the line they sit on. */
"[data-nc-count]{font-variant-numeric:tabular-nums}" +

"@media (prefers-reduced-motion:reduce){" +
  "*,*::before,*::after{animation-duration:.001ms !important;animation-iteration-count:1 !important;" +
    "transition-duration:.001ms !important;scroll-behavior:auto !important}" +
  /* the reveal starts hidden, so it has to be put back */
  ".nc-rv,.nc-rv.nc-in{opacity:1 !important;transform:none !important}" +
  "body{animation:none}" +
"}";
document.head.appendChild(ncMotionStyle);

/* ---------------------------------------------------------------------------
   Reveal on scroll.

   Marks the repeating blocks a page is built from — cards, plans, rows — and
   lets them arrive as they come into view, staggered a little so a grid does
   not snap in as one slab. Anything already on screen at load is revealed
   immediately, otherwise the top of the page would sit invisible waiting for a
   scroll that never comes.
   --------------------------------------------------------------------------- */
function ncReveal() {
  if (NC_EMBED) return;
  let reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  if (reduced || !('IntersectionObserver' in window)) return;

  const SEL = '.card, .tile, .plan, .tool, .clip, .scene, .fitem, .row > .box, ' +
              'section > h2, .two > div, .cards > *, .grid > *, .launch button';
  const seen = new WeakSet();

  const io = new IntersectionObserver(entries => {
    /* Stagger by position within this batch, not by index in the document, so
       a long page does not end up with a two-second delay near the bottom. */
    let n = 0;
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target;
      el.style.animationDelay = Math.min(n++ * 45, 270) + 'ms';
      el.classList.add('nc-in');
      io.unobserve(el);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });

  function mark(root) {
    let els;
    try { els = (root || document).querySelectorAll(SEL); } catch (e) { return; }
    els.forEach(el => {
      if (seen.has(el) || el.closest('.sidebar, #ncCorner')) return;
      seen.add(el);
      /* Already in view: show it now rather than animating something the
         reader is looking at. */
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) return;
      el.classList.add('nc-rv');
      io.observe(el);
    });
  }

  mark(document);
  /* Pages that build their content from script — the AI panels, the community
     feed — get marked as it appears. */
  try {
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) mark(n); }));
    }).observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
}

/* ---------------------------------------------------------------------------
   Count-up for any number the page tags with data-nc-count. Runs once, when
   the number scrolls into view, and finishes in under a second.
   --------------------------------------------------------------------------- */
function ncCountUp() {
  if (NC_EMBED || !('IntersectionObserver' in window)) return;
  let reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target;
      io.unobserve(el);
      const to = parseFloat(el.dataset.ncCount || el.textContent.replace(/[^\d.-]/g, ''));
      if (!isFinite(to)) return;
      if (reduced) { el.textContent = String(to); return; }
      const t0 = performance.now(), dur = 900;
      (function step(now) {
        const p = Math.min((now - t0) / dur, 1);
        /* ease-out: fast at the start, so the final value is readable early */
        const v = to * (1 - Math.pow(1 - p, 3));
        el.textContent = to % 1 ? v.toFixed(1) : String(Math.round(v));
        if (p < 1) requestAnimationFrame(step);
      })(performance.now());
    });
  }, { threshold: 0.6 });

  document.querySelectorAll('[data-nc-count]').forEach(el => io.observe(el));
}

/* One corner control, not two.
   The language picker and the vibe switch each appended their own fixed box to
   the bottom-left of any page without a sidebar. They landed on the same
   corner, so they covered each other — and on pricing they sat on top of the
   first plan card, hiding its "Start free trial" button and its last bullet.
   Both now live in one box that stays collapsed behind a small button, so the
   page underneath is never obscured. Returns the body the controls go into. */
/* THE FLOATING CORNER BOX IS GONE.
   It was a globe pinned to the bottom-left of every page, opening a panel with
   the theme, the vibe and the language in it. That panel was built when those
   three had nowhere else to live — before the top bar was on every page. Since
   the bar arrived it has been a SECOND copy of controls already at the top of
   the screen, and in the editor it sat over the tool rail, in the one corner
   that page cannot spare.

   The three things that used to fall back to it now do not mount when there is
   no .themewrap, which happens only inside an embedded frame — and there the
   host page is already wearing all three. */

/* The floating corner picker for pages that were never given one — editor,
   trends, parent and pricing have no #langpick, so without this there was no
   way to switch language on them at all. */
function ncEnsureLangPick() {
  if (NC_EMBED) return;
  /* The picker shows a language's name and nothing that says what the box
     is for, so a screen reader read out "English, combo box". Named here for
     the one a page carries in its own markup and the one made below. */
  const have = document.getElementById('langpick') || document.getElementById('ncLangPick');
  if (have) { if (!have.getAttribute('aria-label')) have.setAttribute('aria-label', 'Language'); return; }
  const pick = document.createElement('select');
  pick.id = 'ncLangPick';
  pick.setAttribute('aria-label', 'Language');
  for (const c in LANGS) { const o = document.createElement('option'); o.value = c; o.textContent = LANGS[c]; pick.appendChild(o); }
  pick.value = lang();
  pick.onchange = () => { ncLangChosen(); applyLang(pick.value); };
  /* The header first — it is on every page now, so the corner box is only the
     fallback for the pages the bar deliberately skips (embedded tab hosts). */
  const bar = document.querySelector('#ncbar .themewrap');
  if (bar) {
    const w = document.createElement('div');
    const l = document.createElement('label');
    l.setAttribute('data-t', 'language');
    l.textContent = tr('language') || 'Language';
    w.appendChild(l); w.appendChild(pick);
    bar.appendChild(w);
    return;
  }
  /* No bar on this page means it is embedded in another one, and the host is
     already wearing the language picker. Nothing to do, rather than a second
     copy floating in a corner. */
}

/* ===== PHRASE LAYER — for UI that was never given data-t keys =====
   The editor (and other React pages) render plain English text nodes, so the
   dictionary sweep above can't touch them. This walks text nodes and swaps
   any visible label that matches a phrase below. It's cheap and idempotent,
   and the MutationObserver re-runs it when React re-renders. */
const P = {
  Media: { en:"Media", zh:"媒体", hi:"मीडिया", es:"Medios", ar:"وسائط", fr:"Médias", bn:"মিডিয়া", pt:"Multimédia", ru:"Медиа", ur:"میڈیا", id:"Media", de:"Medien", ja:"メディア", tr:"Medya", ko:"미디어", fa:"رسانه", uk:"Медіа", it:"Media", pl:"Media", vi:"Phương tiện" },
  Text: { en:"Text", zh:"文字", hi:"टेक्स्ट", es:"Texto", ar:"نص", fr:"Texte", bn:"টেক্সট", pt:"Texto", ru:"Текст", ur:"ٹیکسٹ", id:"Teks", de:"Text", ja:"テキスト", tr:"Metin", ko:"텍스트", fa:"متن", uk:"Текст", it:"Testo", pl:"Tekst", vi:"Chữ" },
  Transitions: { en:"Transitions", zh:"转场", hi:"ट्रांज़िशन", es:"Transiciones", ar:"انتقالات", fr:"Transitions", bn:"ট্রানজিশন", pt:"Transições", ru:"Переходы", ur:"ٹرانزیشنز", id:"Transisi", de:"Übergänge", ja:"トランジション", tr:"Geçişler", ko:"전환", fa:"انتقال‌ها", uk:"Переходи", it:"Transizioni", pl:"Przejścia", vi:"Chuyển cảnh" },
  Effects: { en:"Effects", zh:"特效", hi:"इफ़ेक्ट", es:"Efectos", ar:"مؤثرات", fr:"Effets", bn:"ইফেক্ট", pt:"Efeitos", ru:"Эффекты", ur:"افیکٹس", id:"Efek", de:"Effekte", ja:"エフェクト", tr:"Efektler", ko:"효과", fa:"افکت‌ها", uk:"Ефекти", it:"Effetti", pl:"Efekty", vi:"Hiệu ứng" },
  Stickers: { en:"Stickers", zh:"贴纸", hi:"स्टिकर", es:"Pegatinas", ar:"ملصقات", fr:"Autocollants", bn:"স্টিকার", pt:"Adesivos", ru:"Стикеры", ur:"اسٹیکرز", id:"Stiker", de:"Sticker", ja:"ステッカー", tr:"Çıkartmalar", ko:"스티커", fa:"برچسب‌ها", uk:"Стикери", it:"Adesivi", pl:"Naklejki", vi:"Nhãn dán" },
  Audio: { en:"Audio", zh:"音频", hi:"ऑडियो", es:"Audio", ar:"صوت", fr:"Audio", bn:"অডিও", pt:"Áudio", ru:"Аудио", ur:"آڈیو", id:"Audio", de:"Audio", ja:"オーディオ", tr:"Ses", ko:"오디오", fa:"صدا", uk:"Аудіо", it:"Audio", pl:"Audio", vi:"Âm thanh" },
  Memes: { en:"Memes", zh:"表情包", hi:"मीम्स", es:"Memes", ar:"ميمات", fr:"Mèmes", bn:"মিম", pt:"Memes", ru:"Мемы", ur:"میمز", id:"Meme", de:"Memes", ja:"ミーム", tr:"Memler", ko:"밈", fa:"میم‌ها", uk:"Меми", it:"Meme", pl:"Memy", vi:"Meme" },
  SFX: { en:"SFX", zh:"音效", hi:"साउंड इफ़ेक्ट", es:"Efectos de sonido", ar:"مؤثرات صوتية", fr:"Effets sonores", bn:"সাউন্ড ইফেক্ট", pt:"Efeitos sonoros", ru:"Звуковые эффекты", ur:"ساؤنڈ افیکٹس", id:"Efek suara", de:"Soundeffekte", ja:"効果音", tr:"Ses efektleri", ko:"음향 효과", fa:"افکت‌های صوتی", uk:"Звукові ефекти", it:"Effetti sonori", pl:"Efekty dźwiękowe", vi:"Hiệu ứng âm thanh" },
  AI: { en:"AI", zh:"智能", hi:"एआई", es:"IA", ar:"ذكاء اصطناعي", fr:"IA", bn:"এআই", pt:"IA", ru:"ИИ", ur:"اے آئی", id:"AI", de:"KI", ja:"AI", tr:"YZ", ko:"AI", fa:"هوش مصنوعی", uk:"ШІ", it:"IA", pl:"AI", vi:"AI" },
  "Animation Studio": { en:"Animation Studio", zh:"动画工作室", hi:"एनीमेशन स्टूडियो", es:"Estudio de Animación", ar:"استوديو الأنيميشن", fr:"Studio d'animation", bn:"অ্যানিমেশন স্টুডিও", pt:"Estúdio de Animação", ru:"Студия анимации", ur:"اینیمیشن اسٹوڈیو", id:"Studio Animasi", de:"Animationsstudio", ja:"アニメーションスタジオ", tr:"Animasyon Stüdyosu", ko:"애니메이션 스튜디오", fa:"استودیو انیمیشن", uk:"Студія анімації", it:"Studio di Animazione", pl:"Studio animacji", vi:"Xưởng hoạt hình" },
  Animator: { en:"Animator", zh:"动画师", hi:"एनिमेटर", es:"Animador", ar:"محرك", fr:"Animateur", bn:"অ্যানিমেটর", pt:"Animador", ru:"Аниматор", ur:"اینیمیٹر", id:"Animator", de:"Animator", ja:"アニメーター", tr:"Animasyoncu", ko:"애니메이터", fa:"انیماتور", uk:"Аніматор", it:"Animatore", pl:"Animator", vi:"Hoạ sĩ hoạt hình" },
  Trends: { en:"Trends", zh:"趋势", hi:"ट्रेंड्स", es:"Tendencias", ar:"اتجاهات", fr:"Tendances", bn:"ট্রেন্ড", pt:"Tendências", ru:"Тренды", ur:"ٹرینڈز", id:"Tren", de:"Trends", ja:"トレンド", tr:"Trendler", ko:"트렌드", fa:"ترندها", uk:"Тренди", it:"Tendenze", pl:"Trendy", vi:"Xu hướng" },
  Export: { en:"Export", zh:"导出", hi:"एक्सपोर्ट", es:"Exportar", ar:"تصدير", fr:"Exporter", bn:"এক্সপোর্ট", pt:"Exportar", ru:"Экспорт", ur:"ایکسپورٹ", id:"Ekspor", de:"Exportieren", ja:"書き出し", tr:"Dışa aktar", ko:"내보내기", fa:"خروجی", uk:"Експорт", it:"Esporta", pl:"Eksport", vi:"Xuất" },
  Preview: { en:"Preview", zh:"预览", hi:"प्रीव्यू", es:"Vista previa", ar:"معاينة", fr:"Aperçu", bn:"প্রিভিউ", pt:"Pré-visualização", ru:"Предпросмотр", ur:"پیش منظر", id:"Pratinjau", de:"Vorschau", ja:"プレビュー", tr:"Önizleme", ko:"미리보기", fa:"پیش‌نمایش", uk:"Попередній перегляд", it:"Anteprima", pl:"Podgląd", vi:"Xem trước" },
  Save: { en:"Save", zh:"保存", hi:"सेव", es:"Guardar", ar:"حفظ", fr:"Enregistrer", bn:"সেভ", pt:"Guardar", ru:"Сохранить", ur:"سیو", id:"Simpan", de:"Speichern", ja:"保存", tr:"Kaydet", ko:"저장", fa:"ذخیره", uk:"Зберегти", it:"Salva", pl:"Zapisz", vi:"Lưu" },
  Publish: { en:"Publish", zh:"发布", hi:"पब्लिश", es:"Publicar", ar:"نشر", fr:"Publier", bn:"পাবলিশ", pt:"Publicar", ru:"Опубликовать", ur:"پبلش", id:"Terbitkan", de:"Veröffentlichen", ja:"公開", tr:"Yayınla", ko:"게시", fa:"انتشار", uk:"Опублікувати", it:"Pubblica", pl:"Opublikuj", vi:"Xuất bản" },
  Undo: { en:"Undo", zh:"撤销", hi:"अनडू", es:"Deshacer", ar:"تراجع", fr:"Annuler", bn:"আনডু", pt:"Desfazer", ru:"Отменить", ur:"انڈو", id:"Urungkan", de:"Rückgängig", ja:"元に戻す", tr:"Geri al", ko:"실행 취소", fa:"بازگردانی", uk:"Скасувати", it:"Annulla", pl:"Cofnij", vi:"Hoàn tác" },
  Redo: { en:"Redo", zh:"重做", hi:"रीडू", es:"Rehacer", ar:"إعادة", fr:"Rétablir", bn:"রিডু", pt:"Refazer", ru:"Повторить", ur:"ریڈو", id:"Ulangi", de:"Wiederholen", ja:"やり直す", tr:"Yinele", ko:"다시 실행", fa:"انجام دوباره", uk:"Повторити", it:"Ripeti", pl:"Ponów", vi:"Làm lại" },
  Duplicate: { en:"Duplicate", zh:"复制", hi:"डुप्लीकेट", es:"Duplicar", ar:"تكرار", fr:"Dupliquer", bn:"ডুপ্লিকেট", pt:"Duplicar", ru:"Дублировать", ur:"ڈپلیکیٹ", id:"Gandakan", de:"Duplizieren", ja:"複製", tr:"Çoğalt", ko:"복제", fa:"تکراری‌سازی", uk:"Дублювати", it:"Duplica", pl:"Duplikuj", vi:"Nhân bản" },
  Delete: { en:"Delete", zh:"删除", hi:"डिलीट", es:"Eliminar", ar:"حذف", fr:"Supprimer", bn:"ডিলিট", pt:"Excluir", ru:"Удалить", ur:"ڈیلیٹ", id:"Hapus", de:"Löschen", ja:"削除", tr:"Sil", ko:"삭제", fa:"حذف", uk:"Видалити", it:"Elimina", pl:"Usuń", vi:"Xoá" },
  Download: { en:"Download", zh:"下载", hi:"डाउनलोड", es:"Descargar", ar:"تنزيل", fr:"Télécharger", bn:"ডাউনলোড", pt:"Transferir", ru:"Скачать", ur:"ڈاؤن لوڈ", id:"Unduh", de:"Herunterladen", ja:"ダウンロード", tr:"İndir", ko:"다운로드", fa:"دانلود", uk:"Завантажити", it:"Scarica", pl:"Pobierz", vi:"Tải xuống" },
  Add: { en:"Add", zh:"添加", hi:"जोड़ें", es:"Añadir", ar:"إضافة", fr:"Ajouter", bn:"যোগ", pt:"Adicionar", ru:"Добавить", ur:"شامل کریں", id:"Tambah", de:"Hinzufügen", ja:"追加", tr:"Ekle", ko:"추가", fa:"افزودن", uk:"Додати", it:"Aggiungi", pl:"Dodaj", vi:"Thêm" },
  Settings: { en:"Settings", zh:"设置", hi:"सेटिंग्स", es:"Ajustes", ar:"الإعدادات", fr:"Paramètres", bn:"সেটিংস", pt:"Definições", ru:"Настройки", ur:"سیٹنگز", id:"Pengaturan", de:"Einstellungen", ja:"設定", tr:"Ayarlar", ko:"설정", fa:"تنظیمات", uk:"Налаштування", it:"Impostazioni", pl:"Ustawienia", vi:"Cài đặt" },
  "Project Name": { en:"Project Name", zh:"项目名称", hi:"प्रोजेक्ट नाम", es:"Nombre del proyecto", ar:"اسم المشروع", fr:"Nom du projet", bn:"প্রজেক্টের নাম", pt:"Nome do projeto", ru:"Название проекта", ur:"پروجیکٹ کا نام", id:"Nama proyek", de:"Projektname", ja:"プロジェクト名", tr:"Proje adı", ko:"프로젝트 이름", fa:"نام پروژه", uk:"Назва проєкту", it:"Nome del progetto", pl:"Nazwa projektu", vi:"Tên dự án" },
  Name: { en:"Name", zh:"名称", hi:"नाम", es:"Nombre", ar:"الاسم", fr:"Nom", bn:"নাম", pt:"Nome", ru:"Имя", ur:"نام", id:"Nama", de:"Name", ja:"名前", tr:"Ad", ko:"이름", fa:"نام", uk:"Ім'я", it:"Nome", pl:"Nazwa", vi:"Tên" },
  "New project": { en:"New project", zh:"新项目", hi:"नया प्रोजेक्ट", es:"Nuevo proyecto", ar:"مشروع جديد", fr:"Nouveau projet", bn:"নতুন প্রজেক্ট", pt:"Novo projeto", ru:"Новый проект", ur:"نیا پروجیکٹ", id:"Proyek baru", de:"Neues Projekt", ja:"新規プロジェクト", tr:"Yeni proje", ko:"새 프로젝트", fa:"پروژه جدید", uk:"Новий проєкт", it:"Nuovo progetto", pl:"Nowy projekt", vi:"Dự án mới" },
  Duration: { en:"Duration", zh:"时长", hi:"अवधि", es:"Duración", ar:"المدة", fr:"Durée", bn:"সময়কাল", pt:"Duração", ru:"Длительность", ur:"مدت", id:"Durasi", de:"Dauer", ja:"長さ", tr:"Süre", ko:"길이", fa:"مدت", uk:"Тривалість", it:"Durata", pl:"Czas trwania", vi:"Thời lượng" }
};
/* The table above is the short one that lives here. The long one is
   i18n-ui.js, loaded below, and the two are looked up as if they were one. It
   is a separate file for size: the UI labels across 34 pages come to several
   hundred phrases in twenty languages, and putting that in here would double
   this file for something nothing else in it needs to read. */
function ncLookup(key) {
  if (P[key]) return P[key];
  const X = window.NC_PHRASES;
  return (X && X[key]) || null;
}

/* A PHRASE WITH A COUNT IN IT CANNOT BE KEYED ON.

   "0 of 11", "Showing 60 of 10,003", "Picked for Gaming", "Right now: Jogos" —
   the page builds these by gluing a number or a category name onto a label, so
   the string on screen is one of thousands and no dictionary can hold them
   all. They were the last English left on four pages after the exact table had
   grown to 679 phrases.

   i18n-ui.js carries a short list of regular expressions for them instead.
   Each captured group is run back through the exact table before it is put
   into the translation, which is what turns "Picked for Gaming" into
   "Escolhido para Jogos" rather than leaving the category in English. The
   exact lookup is always tried first, so a sentence that merely starts like a
   pattern keeps its own full translation. */
function ncPatternPhrase(key, cur) {
  const PA = window.NC_PHRASE_PATTERNS;
  if (!PA) return null;
  for (let i = 0; i < PA.length; i++) {
    const m = key.match(PA[i].re);
    if (!m) continue;
    const t = PA[i][cur];
    if (!t) continue;                    /* a later rule may have this language */
    return t.replace(/\$(\d)/g, (s, d) => {
      const g = m[+d];
      if (g == null) return s;
      const inner = ncLookup(g);
      return (inner && inner[cur]) || g;
    });
  }
  return null;
}

/* ---- GOING BACK TO ENGLISH, OR ON TO A THIRD LANGUAGE ------------------------
   The pass below swaps English words for translated ones, and once swapped the
   English was gone: it is looked up BY the English. So switching the editor to
   Portuguese and back to English left it in Portuguese ("Avançado",
   "Exportar", "Multimédia"), and switching on to Spanish left it in Portuguese
   too, because nothing on the page was an English key any more. Pages that are
   reloaded on a language change never showed it; the editor is not reloaded,
   because that would throw the project away.

   So every swap is remembered against the text node itself (and against the
   element, for tooltips and placeholders), and when the language changes the
   page is put back into English first. A node the page has since rewritten is
   left alone: it no longer says what was put there. */
const ncSwapped = window.__ncSwapped || new WeakMap();      /* i18n-id-early.js may have begun */ //     /* text node -> { en, as } */
const ncSwappedAttr = new WeakMap();  /* element   -> { title: { en, as }, ... } */
/* The name on the browser's tab: "Plans & Pricing" stayed English in every
   language. Each piece between the dashes is looked up; '' puts the English back. */
let ncTitleWas = null;
function ncTitle(cur) {
  if (ncTitleWas && document.title === ncTitleWas.as) { if (cur) return; document.title = ncTitleWas.en; }
  ncTitleWas = null;
  if (!cur) return;
  const en = document.title, as = en.split(' — ').map(function (x) { return (ncLookup(x) || {})[cur] || ncPatternPhrase(x, cur) || x; }).join(' — ');
  if (as !== en) { document.title = as; ncTitleWas = { en: en, as: as }; }
}

let ncPhraseLang = null;              /* the language the swapped words are in */
function ncUnphrase() {
  try {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const was = ncSwapped.get(n);
      if (!was) continue;
      const raw = n.nodeValue || '';
      if (raw.trim().replace(/\s+/g, ' ') === was.as) {
        n.nodeValue = (raw.match(/^\s*/) || [''])[0] + was.en + (raw.match(/\s*$/) || [''])[0];
      }
      ncSwapped.delete(n);
    }
    document.querySelectorAll('[data-en]').forEach(el => { el.removeAttribute('data-en'); el.removeAttribute('data-en-as'); });
    ['placeholder', 'title', 'aria-label'].forEach(a => {
      document.querySelectorAll('[data-en-' + a + ']').forEach(el => {
        const all = ncSwappedAttr.get(el), was = all && all[a];
        if (was && el.getAttribute(a) === was.as) el.setAttribute(a, was.en);
        if (all) delete all[a];
        el.removeAttribute('data-en-' + a);
      });
    });
  } catch (e) {}
}
/* One message, in the language of the site: whole, by a rule when there is a name or
   a number in it, or paragraph by paragraph. What it does not know stays as it is. */
window.ncSay = function (msg) {
  const raw = String(msg), cur = lang();
  if (cur === 'en') return raw;
  const one = t => { const k = t.trim().replace(/\s+/g, ' '), row = ncLookup(t) || ncLookup(k); return (row && row[cur]) || ncPatternPhrase(k, cur); };
  return one(raw) || raw.split('\n\n').map(t => one(t) || t).join('\n\n');
};
/* The browser's own boxes are not on the page, so nothing below ever reached
   them: "are you sure" was asked in English whatever the language. */
['confirm', 'alert', 'prompt'].forEach(function (k) {
  const real = window[k];
  if (typeof real !== 'function') return;
  window[k] = function (msg) {
    const args = [].slice.call(arguments);
    try { if (args.length) args[0] = window.ncSay(msg); } catch (e) {}
    return real.apply(window, args);
  };
});
function ncPhrase() {
  const cur = lang();
  if (ncPhraseLang && ncPhraseLang !== cur) { ncUnphrase(); ncTitle(''); }
  ncPhraseLang = cur;
  if (cur === 'en') return;
  /* INDONESIAN HAS A SECOND FILE. i18n-id.js holds about 1,400 lines that
     i18n-ui.js has in no language at all, filled for Indonesian because that
     is where 95% of visitors are. Fetched only for Indonesian, and only once
     NC_PHRASES exists, because it adds to that table rather than building
     its own; it calls ncRephrase() when it lands, so this pass and that one
     together leave the page fully turned over. */
  if (cur === 'id' && window.NC_PHRASES && !window.NC_ID_LOADED) ncSideload('i18n-id.js', 'nc-i18n-id', function () {});
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentNode;
    /* OPTION used to be excluded here with the other two, and that is why
       every dropdown on the site was English in all nineteen languages: the
       security questions on parent.html, the report reasons on report.html,
       "Newest first" and "Best first" on both analytics pages, "A full
       YouTube video" on ai.html. Twenty-one labels sitting in the dictionary,
       in every language, never looked up.

       It is safe to walk into them because the lookup is exact and whole-node.
       The language picker's own options are the names of languages and the
       theme picker's are the names of themes, and neither set is a key in
       either table — checked, not assumed — so both are passed over untouched,
       which is what the exclusion was protecting. An option without a value has
       its words for one, so those are written down below before they change. */
    if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE') continue;
    /* A NAME IS NOT A WORD. The logo is "Nova" and a coloured "Clip", and
       "Clip" on its own is in the dictionary — so in Portuguese the site
       called itself NovaClipe, in Chinese Nova片段 and in Arabic Novaمقطع.
       Anything inside an element marked translate="no" is left as written,
       which is what that attribute means to every other translator too. */
    if (p.closest && p.closest('[translate="no"]')) continue;
    const raw = n.nodeValue || '';
    /* THE KEY IS THE WORDS, NOT THE WHITESPACE BETWEEN THEM.

       A paragraph written across three lines of HTML arrives here as one
       text node with the newlines and the indentation still in it, so
       raw.trim() produced "…for one friend — a note,\n       a doodle…"
       and matched nothing: the phrase was in the dictionary, in all twenty
       languages, and was never found. Measured on the Portuguese pass, forty
       lines across fourteen pages failed this way, and they failed in every
       other language too — which is why pages could look half-translated
       with nothing missing from the file.

       Collapsing runs of whitespace to single spaces is what the dictionary
       is keyed on, and the leading and trailing whitespace is put back
       around the translation so the page's own spacing is untouched. */
    const key = raw.trim().replace(/\s+/g, ' ');
    /* 44 was too short for anything but a button, and 120 was too short for
       a sentence. The phrase layer now carries whole lines of page copy —
       the longest is 314 characters — and at 120 the twenty-nine longest of
       them were skipped before they were ever looked up, which is why a page
       could look half-translated with every line sitting in the dictionary.
       400 then left out the honest paragraph on the scheduling page. 900 covers
       every phrase in the file with room left. */
    if (!key || key.length > 900) continue;
    const ph = ncLookup(key);
    const val = (ph && ph[cur]) || ncPatternPhrase(key, cur);
    if (val) {
      const lead = (raw.match(/^\s*/) || [''])[0];
      const tail = (raw.match(/\s*$/) || [''])[0];
      if (p.nodeName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value);
      n.nodeValue = lead + val + tail;
      ncSwapped.set(n, { en: key, as: val });
      /* REMEMBER WHAT IT SAID IN ENGLISH. Several editor add-ons find the
         thing they attach to by its label ("Snap", "Effects", "Transform",
         "Export"), and the layouts find the transport bar by a tooltip
         ("Play/Pause"). Rewriting the words left them looking for a label
         that was no longer on the page: in Portuguese the Play button stayed
         in the top bar instead of moving under the preview, and the old
         Effects tab that the new library replaces was never hidden. The
         element keeps its English in data-en (data-en-title and so on for
         attributes) and the add-ons read that first. */
      try {
        if (p.nodeType === 1 && p.childNodes.length <= 3) {
          let texts = 0;
          for (let c = p.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && (c.nodeValue || '').trim()) texts++;
          if (texts === 1) { p.setAttribute('data-en', key); p.setAttribute('data-en-as', val); }
        }
      } catch (e) {}
    } else if (p.nodeType === 1 && p.hasAttribute && p.hasAttribute('data-en') && p.getAttribute('data-en-as') !== key) {
      /* the page has since put different words here: the note is stale */
      try { p.removeAttribute('data-en'); p.removeAttribute('data-en-as'); } catch (e) {}
    }
  }
  ncTitle(cur);
  /* A LABEL IS NOT ALWAYS A TEXT NODE.
     "Search media…", "Type a channel name…" and the rest live in a placeholder
     attribute, and a tooltip lives in title. Neither is reachable by a tree
     walker over text, so both stayed English on every page however many
     phrases the table grew to hold. */
  const attrs = ['placeholder', 'title', 'aria-label'];
  for (const a of attrs) {
    document.querySelectorAll('[' + a + ']').forEach(el => {
      const key = (el.getAttribute(a) || '').trim();
      /* 400, like text. The effect and transition tiles carry a description
         and the click instructions in one tooltip, and at 120 every one of
         them was skipped before it was looked up. */
      if (!key || key.length > 400) return;
      const ph = ncLookup(key);
      /* The pattern rules belong here too. The trial pill's tooltip is
         "NovaClip free trial — 14 days left" and the editor's first track is
         titled "Timeline 1 — double-click to rename": both count down or up,
         so both are reachable only by pattern, and leaving the attribute path
         on exact matches alone left them English while the visible text beside
         them had already turned over. */
      const val = (ph && ph[cur]) || ncPatternPhrase(key, cur);
      if (val) {
        el.setAttribute('data-en-' + a, key); el.setAttribute(a, val);
        const all = ncSwappedAttr.get(el) || {};
        all[a] = { en: key, as: val };
        ncSwappedAttr.set(el, all);
      }
    });
  }
}

/* i18n-ui.js calls this when it lands, because nova.js has usually already run
   its first pass by then. Running the pass twice costs one tree walk and
   changes nothing the second time — a phrase that has been translated no
   longer matches its English key. */
/* What an element said before it was translated: its own note, or the note of
   the one translated piece of text inside it (a label in a <span> inside a
   button). Anything that was never translated just reads as itself. */
window.ncEn = function (el) {
  try {
    if (!el || !el.getAttribute) return '';
    const own = el.getAttribute('data-en');
    if (own) return own;
    const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
    const inner = el.querySelectorAll ? el.querySelectorAll('[data-en]') : [];
    if (inner.length === 1 && (inner[0].getAttribute('data-en-as') || '') === text) return inner[0].getAttribute('data-en');
    return text;
  } catch (e) { return ''; }
};
window.ncRephrase = function () {
  try { ncPhrase(); } catch (e) {}
  /* Gen Z mode reads the same table's `genz` column, so it needs waking when
     the table lands too — otherwise the slang covers the keyed half of the
     page and stops, which is the half-finished look this mode keeps acquiring. */
  try { if (typeof window.ncApplyGenZ === 'function') window.ncApplyGenZ(); } catch (e) {}
};

/* Loaded rather than imported so that a page which never reaches this line —
   an error earlier in nova.js, say — is not also left without its furniture.
   Deliberately not async-blocking: the page renders in English for a moment
   and then settles, which is what it already did for the dictionary. */
function ncSideload(file, id, done) {
  if (document.getElementById(id)) return;
  /* Resolved against nova.js's own URL rather than the page's. A bare
     'i18n-ui.js' is relative to the DOCUMENT, so every page under novatools/
     would have asked for /novatools/i18n-ui.js and got a 404 — the one set of
     pages that would have failed silently and in English. */
  let base = '/' + file;
  const me = [...document.querySelectorAll('script[src]')]
    .find(t => /(^|\/)nova\.js(\?|$)/.test(t.getAttribute('src') || ''));
  if (me) { try { base = new URL(file, me.src).href; } catch (e) {} }
  const s = document.createElement('script');
  s.id = id;
  s.src = base;
  s.onload = () => { try { done(); } catch (e) {} };
  document.head.appendChild(s);
}

(function loadPhrases() {
  if (!window.NC_PHRASES) ncSideload('i18n-ui.js', 'nc-i18n-ui', () => ncPhrase());
  /* The avatar solids. Only the profile card and the picker need them, but
     both can be on screen within a second of boot, and the file is 11KB of
     arithmetic with nothing to fetch. When it lands the rail repaints, because
     until then a bought avatar has been showing as a plain star. */
  if (!window.NC_AV3D) ncSideload('avatar3d.js', 'nc-av3d', function () {
    try { dispatchEvent(new Event('nc-avatar-3d')); } catch (e) {}
  });
})();

/* The gates are the certificates' own point requirements, so this bar fills
   against something CERT_REQS actually checks. The four that were here
   before — a day, a week, a fortnight and a month of free NovaClip Pro —
   were never granted by anything: checkUnlocks() recorded the name and
   raised a toast, and no code anywhere turned that into entitlement. */
const QUESTS = [[150,'Points for the Basic Certificate'],[600,'Points for the Advanced Certificate'],[1500,'Points for the Master Certificate']];
const ACHIEVEMENTS = [[30,'Reached 30 NovaCoins'],[100,'Reached 100 NovaCoins'],[250,'Reached 250 NovaCoins'],[500,'Reached 500 NovaCoins']];
/* The English labels above double as stable ids in nc_unlocked. Translate only
   for display, never for storage. */
const Q_KEY = {
  'Points for the Basic Certificate':'q1',
  'Points for the Advanced Certificate':'q2',
  'Points for the Master Certificate':'q3',
  'Reached 30 NovaCoins':'a1', 'Reached 100 NovaCoins':'a2',
  'Reached 250 NovaCoins':'a3', 'Reached 500 NovaCoins':'a4',
  'Connect your YouTube channel':'sk_yt', 'Export a video from the Editor':'sk_edit',
  'Run a Trend Spotter scan':'sk_trend', 'Save a video idea to your shortlist':'sk_idea',
  'Review your channel analytics':'sk_analytics', 'Ask a NovaClip AI tutor':'sk_ai',
  'Top the Strike Arena scoreboard':'sk_arena',
  'Finish a set of five in Reaction':'sk_reaction',
  'Finish a round of Target':'sk_aim',

  /* THESE THREE HAD NO KEY, AND qName RETURNS '' FOR A KEY IT DOES NOT HAVE.
     They are in SKILLS, they are logged from three real pages, and they were
     the obvious things to ask a certificate for — but a requirement built on
     them would have rendered as a blank row with a number after it, in every
     language including English. Which is most of why the certificates only
     ever asked for six things. */
  'Finish a 25-minute focus block':'sk_focus',
  'Join in on the community page':'sk_community',
  'Publish or animate something you made':'sk_editing'
};
const qName = n => tr(Q_KEY[n] || n);

/* ===== SKILL LEDGER =====
   Certificates are credentials, so they have to be earned. Every skill below
   is logged from the place where the learner actually does the work, and the
   count is what the certificate requirements are checked against. */
const SKILLS = {
  yt_connect: { icon:'', label:'Connect your YouTube channel' },
  edit_export:{ icon:'', label:'Export a video from the Editor' },
  trend_scan: { icon:'', label:'Run a Trend Spotter scan' },
  idea_save:  { icon:'', label:'Save a video idea to your shortlist' },
  analytics:  { icon:'', label:'Review your channel analytics' },
  ai_ask:     { icon:'', label:'Ask a NovaClip AI tutor' },

  /* THE NEW QUESTS.
     logSkill() ignores any id that is not in this table — quietly, by design,
     so a typo cannot invent a skill. That also means a game calling
     logSkill('reaction') does nothing at all until the id is listed here,
     which is exactly what happened while these two were being written. */
  focus:      { icon:'', label:'Finish a 25-minute focus block' },

  /* THREE THAT WERE BEING LOGGED INTO NOTHING.
     logSkill() drops any id it does not recognise, so these three calls —
     one on biometrics.html, one on gift.html, one shared by publish.html and
     animator.js — have been running and doing nothing for as long as they
     have existed. Found by listing every logSkill() call on the site and
     comparing it against this table, which is a check worth repeating any
     time a new one is added. */
  /* 'biometric' IS GONE FROM THIS TABLE, AND HAS TO BE.
     It asked you to lock the device with a passkey, and the device lock is
     deleted — there is no page left that could log it. A row nobody can ever
     complete is worse than one row fewer: it sits in the list at 0 forever,
     and the only instruction it gives points at a control that is not there.

     Anybody who finished it keeps the NovaCoins it paid — those were added to
     the balance at the time and are not recomputed from this table. What they
     lose is the line in the list, which is the honest outcome. */
  community:  { icon:'', label:'Join in on the community page' },
  editing:    { icon:'', label:'Publish or animate something you made' },
  reaction:   { icon:'', label:'Finish a set of five in Reaction' },
  aim:        { icon:'', label:'Finish a round of Target' }
  /* arena_mvp — "Top the Strike Arena scoreboard" — is gone with the Arena
     itself. Nothing could log it any more, so the Progress page showed a row
     stuck at 0/3 and the Master Certificate could not be finished by anyone. A
     requirement with nothing behind it is worse than no requirement. */
};

/* Each tier needs points AND hands-on reps. Points on their own can be
   collected by playing, so the skill counts are what stop a certificate being
   awarded for time spent rather than work done. */
const CERT_REQS = {
  /* ASKED FOR MORE, AND THERE WAS MORE TO ASK FOR. Six ids carried the whole
     scheme while five others — focus, community, editing, reaction, aim —
     were being logged by real pages into a ledger nothing read.
     Every line below is something a page on this site can actually record;
     that is the only rule here, and it is the one that matters, because a
     requirement nothing can complete is a certificate nobody can finish.

     The shape of the three tiers is meant to say something:
       Basic     — you have been round the place once. One of each, nothing
                   deep, and it should take an afternoon.
       Advanced  — you have made things and you have come back. Saving ideas
                   and reviewing your own numbers are the two habits that
                   separate somebody using the site from somebody practising.
       Master    — you have done it enough times that it is not luck, and you
                   have been in the parts that are not the tools: the
                   community page and the games. */
  'Basic Certificate': {
    pts: 150,
    skills: { yt_connect:1, edit_export:3, trend_scan:3, ai_ask:5,
              idea_save:2, focus:1 }
  },
  'Advanced Certificate': {
    pts: 600,
    skills: { yt_connect:1, edit_export:10, trend_scan:10, idea_save:5, analytics:5, ai_ask:15,
              focus:3, editing:3, community:1, reaction:1 }
  },
  'Master Certificate': {
    pts: 1500,
    skills: { yt_connect:1, edit_export:25, trend_scan:20, idea_save:15, analytics:15, ai_ask:30,
              focus:8, editing:10, community:3, reaction:3, aim:3 }
  }
};

/* ALL OF THESE OR NONE, and one plain sentence when the browser is full. A
   storage that is full threw here, and whatever came after stopped with it. */
let ncFullTold = false;
function ncPutAll(o) {
  const was = {};
  try {
    for (const k in o) { was[k] = localStorage.getItem(k); localStorage.setItem(k, o[k]); }
    return true;
  } catch (e) {
    for (const k in was) { try { if (was[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, was[k]); } catch (x) {} }
    if (!ncFullTold) { ncFullTold = true; try { toast("This browser's storage is full, so this could not be saved. Delete an old project to make room."); } catch (x) {} }
    return false;
  }
}
function getSkills() { try { return JSON.parse(localStorage.getItem('nc_skills') || '{}') || {}; } catch (e) { return {}; } }
function skillCount(id) { const n = getSkills()[id]; return typeof n === 'number' && n > 0 ? n : 0; }
function logSkill(id, n) {
  if (!SKILLS[id]) return;
  const s = getSkills();
  s[id] = (s[id] || 0) + (n > 0 ? Math.round(n) : 1);
  if (!ncPutAll({ nc_skills: JSON.stringify(s) })) return;
  ncSyncSoon();
  refreshPanels();
  if (typeof window.onSkillLogged === 'function') window.onSkillLogged(id, s[id]);
}

/* Returns what is still missing for a tier — empty `missing` means it is earned. */
function certProgress(tier) {
  const req = CERT_REQS[tier];
  if (!req) return null;
  /* Lifetime, not the balance: a certificate is a record of work done, and
     buying an avatar must not take one away. */
  const have = getPtsLifetime(), missing = [];
  let done = 0, total = 0;

  total++; if (have >= req.pts) done++;
  else missing.push({ label: tr('ui_reach_pts').replace('{n}', req.pts), have: have, need: req.pts, icon:'' });

  for (const id in req.skills) {
    const need = req.skills[id], got = skillCount(id), meta = SKILLS[id] || { icon:'•', label:id };
    total++;
    if (got >= need) done++;
    else missing.push({ label: qName(meta.label), have: got, need: need, icon: meta.icon });
  }
  return { tier: tier, missing: missing, done: done, total: total, pct: Math.round(done / total * 100) };
}
function certEarned(tier) { const p = certProgress(tier); return !!p && p.missing.length === 0; }

const style = document.createElement('style');
style.textContent =
/* dropdown fix: dark options everywhere (fixes white-on-white lists) */
"select { background:var(--nc-sel-bg,#0A0C14) !important; color:var(--nc-sel-text,#EAF2FF) !important; border:1px solid var(--nc-sel-line,rgba(0,240,255,0.35)) !important; }" +
"select option { background:var(--nc-sel-bg,#0A0C14); color:var(--nc-sel-text,#EAF2FF); }" +
/* futuristic sidebar upgrade — applies on every page over local styles */
/* The rail, matched to Trend Spotter: a soft hairline edge and a blur
   instead of the cyan border and cyan bloom it had. The gradient still
   comes from --nc-rail1/2 so light mode keeps working — those already
   flip, and hard-coding that page's dark hexes would have put a near-black
   column down the side of every light-mode page. */
".sidebar { background: linear-gradient(180deg, var(--nc-rail1,rgba(8,9,16,0.96)), var(--nc-rail2,rgba(10,8,20,0.96))) !important; border-right:1px solid var(--nc-railline,rgba(255,255,255,.07)) !important; box-shadow:none; backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); }" +
/* The glowing rail down the sidebar's edge used to breathe forever. That
   animation lives on a pseudo-element of a FIXED, backdrop-filtered panel,
   which means the browser re-blurred roughly 195,000 pixels behind it on
   every frame, on every page, for as long as the tab was open — measured
   at a steady 29-31fps with nobody touching anything. A blank page in the
   same browser does 57, and a blank page WITH a backdrop-filter panel does
   60: the blur is free until something animates on top of it.
   It keeps the gradient and loses the pulse. */
".sidebar::before { content:''; position:absolute; top:0; right:-1px; bottom:0; width:2px; background:linear-gradient(180deg, transparent, #00F0FF, #FF2E97, transparent); opacity:0.6; }" +
".sidebar a { position:relative; letter-spacing:0.3px; transition: all 0.25s !important; }" +
".sidebar a::after { content:''; position:absolute; left:14px; right:14px; bottom:6px; height:1px; background:linear-gradient(90deg,#00F0FF,transparent); transform:scaleX(0); transform-origin:left; transition:transform 0.3s; }" +
".sidebar a:hover { background: rgba(0,240,255,0.08) !important; text-shadow:0 0 12px rgba(0,240,255,0.6); padding-left:26px !important; }" +
".sidebar a:hover::after { transform:scaleX(1); }" +
".sidebar a.aidot { background: linear-gradient(135deg,#FF2E97,#7209B7,#00F0FF) !important; background-size:220% 220% !important; animation: ncGrad 4s ease infinite; box-shadow:0 0 24px rgba(255,46,151,0.35); }" +
"@keyframes ncGrad { 0%,100% { background-position:0% 50%; } 50% { background-position:100% 50%; } }" +
"#nctoast { position:fixed; top:20px; right:20px; background:linear-gradient(90deg,#FF2E97,#7209B7); color:white; padding:14px 22px; border-radius:14px; font-weight:700; box-shadow:0 4px 20px rgba(0,0,0,0.5); z-index:9999; display:none; }" +
"#ncpts { position:fixed; top:16px; right:16px; background:rgba(10,12,20,0.9); color:#EAF2FF; border:1px solid rgba(0,240,255,0.4); border-radius:20px; padding:6px 14px; font-weight:700; z-index:997; box-shadow:0 0 18px rgba(0,240,255,0.15); }" +
".radar { width:220px; height:220px; border-radius:50%; margin:30px auto; position:relative; background:radial-gradient(circle,rgba(76,201,240,0.12) 0%,rgba(14,17,23,0.6) 70%); border:2px solid rgba(76,201,240,0.5); box-shadow:0 0 30px rgba(76,201,240,0.3) inset; overflow:hidden; }" +
".radar::before,.radar::after { content:''; position:absolute; inset:0; border-radius:50%; border:1px solid rgba(76,201,240,0.25); margin:40px; }" +
".radar::after { margin:80px; }" +
".radar .sweep { position:absolute; inset:0; border-radius:50%; background:conic-gradient(from 0deg,rgba(76,201,240,0.55) 0deg,rgba(76,201,240,0) 60deg,transparent 360deg); animation:ncsweep 1.6s linear infinite; }" +
"@keyframes ncsweep { to { transform:rotate(360deg); } }" +

/* ---- iOS-style age wheel ----
   A wheel instead of a text box on purpose. A text box invites a second try:
   type a number, read the rejection, type a number that gets in. A wheel is one
   gesture, it commits, and it never tells you which numbers are the right ones. */
"#ncWheel { position:relative; height:220px; overflow-y:scroll; scroll-snap-type:y mandatory; " +
  "-webkit-overflow-scrolling:touch; scrollbar-width:none; margin:6px 0 18px; " +
  "-webkit-mask-image:linear-gradient(180deg,transparent,#000 26%,#000 74%,transparent); " +
  "mask-image:linear-gradient(180deg,transparent,#000 26%,#000 74%,transparent); }" +
"#ncWheel::-webkit-scrollbar { display:none; }" +
"#ncWheel .ncw { height:44px; line-height:44px; scroll-snap-align:center; text-align:center; cursor:pointer; " +
  "font-size:1.5rem; font-weight:600; color:#5b6478; transition:color .18s, transform .18s; }" +
"#ncWheel .ncw.on { color:#EAF2FF; transform:scale(1.22); }" +
"#ncWheel .ncw.near { color:#8c96ad; }" +
/* A phone on its side is about 360px tall, and the question was 489: the wheel took the swipe, so nothing showed
   that "Continue" was underneath. On a low screen the wheel shows three ages instead of five and the card is
   tighter. The question, the ages and what the answer does are the same. */
"@media (max-height:480px) { #ncWheel { height:132px; margin:2px 0 10px; } #ncWheel > div:not(.ncw) { height:44px !important; } #ncWheelBand { top:44px !important; } " +
"#ncAgeGate { padding:6px !important; } #ncAgeGate > div { padding:10px 22px !important; } #ncAgeQ { margin-bottom:4px !important; font-size:1.2rem !important; } #ncAgeGate p { margin-top:6px !important; } } " +
"#ncWheelBand { position:absolute; left:0; right:0; top:88px; height:44px; pointer-events:none; " +
  "border-top:1px solid rgba(255,255,255,0.16); border-bottom:1px solid rgba(255,255,255,0.16); " +
  "background:rgba(255,255,255,0.04); border-radius:8px; }";
document.head.appendChild(style);

/* ============================================================================
   FITTING THE DEVICE
   ============================================================================
   One sheet, injected by the script every NovaClip page already loads, so the
   rules cannot drift between index, app, tools, analytics, editor and game.

   Three problems, three groups of rules:

   1. A fingertip is about 9mm across and a mouse pointer is one pixel. Targets
      built for the pointer are unhittable with the finger. These rules apply
      only where the primary input is coarse AND there is no hover, so a laptop
      with a touchscreen keeps the tighter desktop spacing it was designed for.

   2. iOS zooms the entire page in when a text field smaller than 16px takes
      focus, and leaves the visitor zoomed with no obvious way back. Setting
      16px on inputs is not a taste decision, it is the fix for that.

   3. Below about 380px the sidebar, the tab strips and the stat grids run out
      of room. They get narrower gutters rather than a horizontal scrollbar.
   ============================================================================ */
const ncFit = document.createElement('style');
ncFit.textContent =
"@media (pointer: coarse) and (hover: none) {" +
  "button, .btn, .tab, .chip, .pill, .navlink, .side a, .sidebar a, nav a," +
  "  [role=button], .card > a, .tool, .toolbtn {" +
  "    min-height:44px; }" +
  "input, textarea, select { min-height:44px; font-size:16px; }" +
  /* Pages set smaller letters on their own boxes with rules that outrank the line above (13.5px in Ask Nova,
     12px in the Socials search, 14px in the editor), and a box under 16px is what makes an iPhone zoom the
     whole page when it is tapped. So on a phone this one is said so that it cannot be outranked. */
  "@media (max-width:900px) { html body input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]), html body select, html body textarea { font-size:16px !important; } }" +
  "input[type=range] { height:44px; }" +
  /* A 4px-tall track is impossible to grab; the thumb is what the finger
     actually aims at, so it gets the size rather than the track. */
  "input[type=range]::-webkit-slider-thumb { width:26px; height:26px; }" +
  "input[type=range]::-moz-range-thumb { width:26px; height:26px; }" +
  "input[type=checkbox], input[type=radio] { min-width:24px; min-height:24px; }" +
  /* A footer is a row of standalone destinations rather than a sentence, so
     each one gets a target box. Links inside a paragraph are deliberately left
     alone: WCAG exempts them, and padding them would break the line height of
     the text they sit in. */
  "footer a, .foot a, .footer a { display:inline-block; padding:11px 4px; }" +
"}" +

/* Nothing under 12px on a handset. These labels were sized for a monitor at
   arm's length, not a phone at reading distance. */
"@media (max-width: 520px) {" +
  ".tag, .chip, .badge, .meta, small { font-size:12px !important; }" +
  "table { font-size:13px; }" +
  /* A table wider than the screen scrolls inside its own box instead of
     forcing the whole page sideways. */
  "table { display:block; overflow-x:auto; -webkit-overflow-scrolling:touch; }" +
"}" +

"@media (max-width: 380px) {" +
  "body { --pad:14px; }" +
  ".wrap, .container, .page, main { padding-left:14px !important; padding-right:14px !important; }" +
  "h1 { font-size:clamp(1.6rem, 8vw, 2.2rem); }" +
"}" +

/* Landscape on a phone leaves about 350px of height. Anything with a fixed
   vertical rhythm has to give some of it back or the content is unreachable. */
"@media (max-height: 430px) and (orientation: landscape) {" +
  ".hero, header.hero { padding-top:70px; padding-bottom:20px; }" +
  ".sheet, .modal, .sbox { max-height:92vh; }" +
"}" +

/* Nothing on these pages is meant to scroll sideways. This is the safety net
   that turns an overflow into a clipped edge rather than a broken page — the
   overflows themselves are fixed at the source, this is for the next one. */
"html { overflow-x:hidden; }" +

/* ---------------------------------------------------------------------------
   ONE RAIL WIDTH FOR EVERY SCREEN

   Twelve pages each hard-code a 200px sidebar and a matching 200px body
   margin. 200px is 22% of a 900px laptop and 8% of a 2560px monitor: cramped
   on one, a stripe of wasted chrome on the other. It is a share of the window
   here instead, clamped so it never gets too thin to read a label or so wide
   it starts competing with the page.

   clamp() does this in CSS, so there is no resize listener and no reflow on
   drag — the browser recomputes it as the window changes, including when a
   phone is rotated.

   This block is appended after every page's own <style>, and the selectors
   are no more specific than theirs, so it wins on source order alone. That is
   also why it is scoped above 760px: below that each page turns the rail into
   a bottom strip with its own rules, and overriding those would put the nav
   back down the left of a phone.
   --------------------------------------------------------------------------- */
/* 248 at the top end is Trend Spotter's --nc-sidebar, so the rail is now
   literally the same width as the page it is being matched to. The old
   232 truncated "Trend Spotter" and the profile name once the foot cards
   put an avatar in front of the text. */
/* Split in two so the rail can be put away without losing its own width.
   --nc-rail-w is how WIDE the rail is; --nc-rail is how much room the page
   leaves FOR it. They are the same number until somebody hides it, and then
   the second goes to zero while the first stays — a rail collapsed to 0px
   wide has nothing to slide off the edge, so it would blink out instead of
   leaving. Everything that offsets for the rail reads --nc-rail and needs no
   further change; only .sidebar itself reads --nc-rail-w. */
":root { --nc-rail-w: clamp(176px, 14vw, 248px); --nc-rail: var(--nc-rail-w); }" +
"@media (min-width: 761px) {" +
  /* Only pages that actually HAVE a rail get pushed over by it. editor.html,
     game.html, trends.html, parent.html and pricing.html have no .sidebar —
     they were getting a 232px left margin for a rail that was not there, which
     shoved the editor's inspector panel off the right edge of the screen. */
  "body:has(.sidebar) { margin-left: var(--nc-rail); }" +
  /* Not every page offsets the body. index.html offsets a .content wrapper
     instead, so the body rule above stacked on top of its own 200px and the
     hero started 432px in — the dead strip beside the sidebar. Where a
     wrapper does the offsetting, it keeps doing it and the body stands down. */
  "body:has(.content), body:has(.shell), body:has(.main) { margin-left: 0; }" +
  ".content, .shell, .main { margin-left: var(--nc-rail); }" +
  /* and its own 40px inner padding becomes the same ~60px every other
     page uses, rather than 40 on top of a 210 that is now doubled */
  ".main { padding-left: clamp(20px, 3.4vw, 64px); }" +
  ".sidebar { width: var(--nc-rail-w); }" +
  /* The brand and the first nav rows sat 20px of page padding plus a further
     margin below the rail's own top edge, which put the logo a thumb's width
     from the top on every page. The rail is the site's top edge now — the
     padding above it was wasted space, so it is pulled up to sit near it. */
  ".sidebar { padding-top: 8px; }" +
  /* the profile sits at the foot of the rail now, not above the logo */

  /* The reading column was centred in whatever space the rail left over, which
     on a 1920 screen was 760px of text floating in 1688px of room — a 400px
     dead strip against the sidebar on ai, community, publish, progress and
     trends. Widening it to 1120px is what fixed that, and it stays.

     PINNING IT LEFT WAS THE WRONG HALF OF THAT FIX

     It also carried `margin-left: clamp(24px,3.6vw,64px); margin-right:auto`,
     which put the whole of the slack on one side — and the dead strip came
     back on the other. Reported on four pages at once: pricing kept 470px of
     empty red beside the plans, and privacy, terms and report were worse
     still, because those three have no rail at all. They are 720px documents
     that centre themselves, and this rule reached them anyway and shoved them
     against the left edge of a 1900px window. Measured: 84px from the edge,
     1076px of nothing after them.

     Auto on both sides is what the column wanted in the first place. At 760px
     wide that centred badly; at 1120px it is a margin rather than a strip, and
     on a page with a rail the flex/`margin-left` offset has already been taken
     off before this centres in what is left. */
  ".wrap { padding-left: clamp(0px, 1.2vw, 22px); padding-right: clamp(0px, 1.2vw, 22px);" +
  " margin-left: auto; margin-right: auto;" +
  " width: min(1120px, 100% - clamp(24px, 3.6vw, 64px)); }" +
  /* The labels scale with the rail, or a 232px rail is a 164px rail with more
     empty space in it. */
  ".sidebar a, .sidebar .navlink { font-size: clamp(13px, .62vw + 8.6px, 15px); }" +
  ".sidebar .themewrap { padding: 14px clamp(14px, 1.1vw, 20px) 22px; }" +

  /* THE LAYOUT DOES NOT MIRROR ANY MORE, AND THAT IS THE WHOLE OF THIS BLOCK
     NOW BEING EMPTY.
     ---------------------------------------------------------------------
     There used to be a dozen rules here that flipped the site for Persian,
     Arabic and Urdu: rail to the right, body and wrapper margins to the other
     side, the top bar, the coin badge and the Ask card all swapped, and
     Trend Spotter's own rail with them. That is the textbook thing to do and
     it was not wanted — asked for twice, in those words.

     It was also never wholly true even before it was asked about. editor.html
     had to opt out of it with `#root { direction: ltr }`, because mirroring a
     workspace runs the timeline backwards and swaps every tool out from under
     the hand that reached for it. A rule that the biggest page on the site has
     to cancel is a rule worth doubting.

     What replaces it is further down this file and is one line: the text
     elements get `unicode-bidi: plaintext`, so every paragraph, heading and
     cell resolves its OWN direction from its own first letter and aligns
     itself accordingly. Persian reads right to left inside a page whose
     furniture stays where it was in English. The words flip; the room does
     not. */

  /* ---------------------------------------------------------------------
     PUTTING THE RAIL AWAY
     ---------------------------------------------------------------------
     Asked for, and it costs one variable. Everything on this site that makes
     room for the rail — the body margin, .content/.shell/.main, and the top
     bar's left edge — reads --nc-rail, so setting it to zero reclaims all of
     that in one line and nothing else has to know.

     The rail then slides out rather than vanishing, which is the difference
     between "I put that away" and "where did my navigation go".

     DESKTOP ONLY, deliberately. Below 761px every page turns the rail into
     the strip along the bottom, and that strip is the whole of the
     navigation on a phone — a button that removes it would leave a reader
     with no way to anywhere. The button hides itself down there too. */
  "html.nc-rail-off { --nc-rail: 0px; }" +
  ".sidebar { transition: transform .26s cubic-bezier(.2,.9,.3,1.1); }" +
  "html.nc-rail-off .sidebar { transform: translateX(-101%); pointer-events: none; }" +
  /* Trend Spotter's own rail is a different element with its own width
     variable, and it does not clip its contents — collapsed to 0px wide its
     buttons would still be drawn, stacked over the page. It is taken out
     rather than slid out. */
  "html.nc-rail-off { --nc-sidebar: 0px; }" +
  "html.nc-rail-off .nc-sidebar { display: none; }" +
  "@media (prefers-reduced-motion: reduce) { .sidebar { transition: none; } }" +

"}" +

/* ---------------------------------------------------------------------------
   RTL, PART TWO: THE CHROME THAT IS FIXED TO THE VIEWPORT
   ---------------------------------------------------------------------------
   The block above mirrors the rail and the content. What it never touched is
   everything pinned to the viewport with position:fixed — the top bar, the
   coins badge, the Nova pill, the corner controls. Those kept hugging the
   left/right edges they were written for, so in Farsi the bar started where
   the content starts and ran UNDER the rail on the right, leaving a dead strip
   on the left and the controls squashed into the corner underneath the pill.
   Reported on five pages; it was one cause.

   `left`/`right` are used rather than logical properties on purpose: these
   elements are positioned against the viewport, not against a text flow, so
   inset-inline-start would follow the direction of whatever contains them and
   two of them are direct children of <body>.
   --------------------------------------------------------------------------- */
/* The pill parks in the gap beside the badge — mirrored, same 176px offset.
   The three width bands are about how much room the controls need, which does
   not change with direction, so they are restated rather than rethought.

   Both bands stop at 761px. Below that the pill is a round button docked in
   a bottom corner, and these rules set the `left` and the `transform` that
   dock is made of — so in Farsi on a phone the orb went back to the middle
   of the page heading. The dock is mirrored just below instead, which is one
   line rather than three. */
/* The pill these mirrored is gone with jarvis.js, so the rules are too. The
   card that took its place mirrors in one line, below. */

/* ---------------------------------------------------------------------------
   ENGLISH SENTENCES INSIDE AN RTL PAGE
   ---------------------------------------------------------------------------
   Not every string is translated into all twenty languages, so a Farsi page
   carries English sentences. Inside dir=rtl the bidi algorithm treats the full
   stop at the end of an English sentence as neutral and moves it to the left
   edge: ".Race the clock" instead of "Race the clock." Every untranslated
   line on the site read like that.

   unicode-bidi:plaintext resolves each element's direction from its own first
   strong character instead of inheriting it. Farsi stays right-to-left,
   English goes left-to-right with its punctuation where it belongs, and no
   string has to be tagged by hand. Listed by element rather than applied to
   everything, so it only touches things that hold sentences.
   --------------------------------------------------------------------------- */
/* The element list matters more than it looks. The first version of this rule
   named p, li, headings, table cells and a few classes — and left out span,
   div, b, strong and button, which is where most of this site's prose actually
   lives. Forty-six lines across fourteen pages were still coming out with
   their full stop on the wrong side; "Wrapped. Send them this link." and
   "None of it is uploaded." among them.

   text-align is deliberately NOT set here any more. The first version added
   `text-align: start`, which reads as harmless and is not: at (0,1,1) it
   outranks a page's own `.something { text-align: center }` at (0,1,0), so it
   would have quietly left-aligned every centred caption in Farsi. It is also
   unnecessary — `start` is already the initial value, and under plaintext it
   resolves against each block's own detected direction on its own. */
"html.nc-rtl p, html.nc-rtl li, html.nc-rtl h1, html.nc-rtl h2," +
"html.nc-rtl h3, html.nc-rtl h4, html.nc-rtl h5, html.nc-rtl h6," +
"html.nc-rtl td, html.nc-rtl th, html.nc-rtl dd, html.nc-rtl dt," +
"html.nc-rtl figcaption, html.nc-rtl blockquote, html.nc-rtl label," +
"html.nc-rtl small, html.nc-rtl summary, html.nc-rtl option," +
"html.nc-rtl span, html.nc-rtl div, html.nc-rtl b, html.nc-rtl strong," +
"html.nc-rtl em, html.nc-rtl i, html.nc-rtl a, html.nc-rtl button," +
"html.nc-rtl code, html.nc-rtl output, html.nc-rtl legend, html.nc-rtl caption" +
"{ unicode-bidi: plaintext; }" +

/* Text that is comfortable on a 1280 laptop is small on a 2560 monitor, and
   the whole site is px-sized so nothing scales on its own. A gentle ramp:
   16px at 1280, 17px at about 1800, capped at 17.5. Deliberately narrow —
   a big jump here reflows every page at once. */
/* ---------------------------------------------------------------------------
   ONE MOBILE NAV, BECAUSE FOUR PAGES HAD NONE

   Each page wrote its own phone rules and they disagreed. Measured at 390px:
   ai, coder, gift, publish and typing turned the rail into a 64px strip along
   the bottom — the intended shape. credits, index, progress and trends set
   display:none, so a phone got no navigation whatsoever. analytics, app, pro
   and tools left it vertical at ~390px tall, half the screen.

   The rail is one component built by ncNav(), so its phone shape belongs here
   rather than seventeen times over. Pages that already had it right are
   unaffected; the rest now match them.
   --------------------------------------------------------------------------- */
/* ---------------------------------------------------------------------------
   DEVICE CLASSES

   Twenty-five pages had invented their own breakpoints: 520, 560, 600, 620,
   700, 760, 820, 860, 900, 1024, 1280. Nothing lined up, so a layout that was
   fixed at 760 broke again at 820 on the next page, and "does it work on a
   phone" had no answer because there was no agreed idea of what a phone is.

   These six are the answer, named rather than numbered, and stamped on <html>
   as data-device so a rule can say which device it means:

     phone-s   < 380     iPhone SE at 375, older Androids at 360, 320 at worst
     phone     380-760   every current phone; a Pro Max is 430
     tablet    761-1023  tablet upright, or a phone turned sideways
     laptop-s  1024-1279 small laptop, tablet sideways
     laptop    1280-1679 the common laptop
     desktop   1680+     a monitor

   The 760 is not a round number and is not meant to be: it is where the rail
   already stops being a rail and becomes the strip along the bottom. Naming a
   boundary somewhere else would have given the site two answers to "is this a
   phone" — a class that said tablet and a layout that said phone — which is
   the exact failure this block exists to end. The names follow the layout.

   data-pointer says coarse or fine, which is the question that actually
   matters for hit targets — a touchscreen laptop is a fine screen with fat
   fingers, and width cannot tell you that.

   The width breakpoints stay in CSS as media queries too, because JavaScript
   that has not run yet cannot lay out a page. The attribute is the addition,
   not the mechanism.
   --------------------------------------------------------------------------- */
"html[data-pointer=\"coarse\"] a," +
"html[data-pointer=\"coarse\"] button," +
"html[data-pointer=\"coarse\"] [role=\"button\"]," +
"html[data-pointer=\"coarse\"] select {" +
  /* A finger is about 9mm across. Anything shorter than this is a target you
     miss, and the audit found dozens on every page. min-height, not height,
     so nothing that is already comfortable is stretched. */
  "min-height: 40px;" +
"}" +
/* Except where a taller row would break the line it sits in. */
"html[data-pointer=\"coarse\"] p a," +
"html[data-pointer=\"coarse\"] li a," +
"html[data-pointer=\"coarse\"] a[style*=\"inline\"] { min-height: 0; }" +

/* A finger is round, and only the height was ever checked. The audit found
   the other axis full of 27x44 and 30x40 controls — tall enough to pass the
   rule above and still too narrow to hit: the three theme buttons on every
   page, and the 1-5 rating rows on analytics.html and app.html.

   Buttons and selects only. `a` is deliberately not in this list: a link is
   usually a run of text inside a sentence, and a minimum width would either
   do nothing or stretch a two-letter link into a gap in the paragraph. Links
   that are really buttons carry role="button" and are covered. */
"html[data-pointer=\"coarse\"] button," +
"html[data-pointer=\"coarse\"] [role=\"button\"]," +
"html[data-pointer=\"coarse\"] select { min-width: 40px; }" +
/* An icon button inside a tight toolbar is sized by its row, and the editor
   has rows of them. Anything that has opted into being small stays small
   rather than breaking the row it is in. */
"html[data-pointer=\"coarse\"] button[class*=\"icon\"]," +
"html[data-pointer=\"coarse\"] button[class*=\"chip\"] { min-width: 0; }" +

/* THE STRIP HAS TO WIN, AND ON FOUR PAGES IT WAS LOSING.

   Every geometry line below is !important, which is not how the rest of this
   file is written and needs the reason on the record.

   Four pages pin the rail themselves: study.html and community.html in their
   own <style> block, socials.html and biometrics.html through
   `body.tv .sidebar` and `body.bio .sidebar` in the two skin stylesheets.
   All four say `position:fixed; left:0; top:0; bottom:0; width:200px`, which
   is correct for the tall desktop rail they were written for.

   A media query adds no specificity. `.sidebar` here scores (0,1,0);
   `body.tv .sidebar` scores (0,2,1) and beats it at every width — so on a
   390px phone those four pages kept the full-height 200px rail, pinned over
   the top-left corner of their own content, covering half the top bar. The
   TeenVerse feed was unreadable behind it.

   Raising the selector cannot fix this: whatever is written here, the next
   page added by hand can out-specify it, and this site is edited by hand
   between sessions. !important on the geometry says the thing that is
   actually true — below 760px there is no room for a vertical rail, and no
   page gets to decide otherwise. Colour, shadow and border are left alone,
   so a skin still looks like itself. */
"@media (max-width: 760px) {" +
  ".sidebar {" +
    "display: flex !important; flex-direction: row !important; align-items: center;" +
    "position: fixed !important;" +
    "top: auto !important; bottom: 0 !important; left: 0 !important; right: 0 !important;" +
    "z-index: 99990;" +
    /* border-box or the 4px padding is added to the 100% and the strip is
       wider than the screen — community.html measured 394 on a 390 phone. */
    /* 100% resolves against the containing block, and an ancestor with a
       filter or transform makes that something other than the viewport —
       community.html resolved it to 394 on a 390px phone and put a
       horizontal scrollbar on the page. 100vw is the viewport by
       definition, so it is the ceiling. */
    /* width is !important for a reason that is easy to miss: on a fixed box
       given left, right AND width, the width wins and the right is dropped.
       So `right:0 !important` above did nothing on the four themed pages —
       their `width: var(--nc-rail, 200px)` was still in force and the strip
       came out 176px wide in a 390px window, a sixth of the navigation with
       the rest of it off the end. */
    "width: 100% !important; max-width: 100vw; height: 64px !important;" +
    "padding: 0 4px; box-sizing: border-box;" +
    "overflow-x: auto; overflow-y: hidden;" +
  "}" +
  ".sidebar .themewrap { display: none !important; }" +
  /* Reserve the strip's height, or the last thing on every page sits under it.
     Only where there is a strip: the editor has no rail, and reserving 74px
     for one on a page that fills the screen exactly is 74px of dead grey
     under a timeline. */
  "body:has(.sidebar) { padding-bottom: 74px !important; }" +
  "body { margin-left: 0 !important; }" +
"}" +

/* A font ramp used to sit here, growing the root size on wider screens. It
   was the wrong instinct: a bigger screen should show MORE, not the same
   amount larger. The home page h1 is sized in rem, so the ramp inflated a
   headline by 9% at 1920 that already wrapped to three lines and pushed the
   buttons off a short laptop. The root size is left alone. */
"";
document.head.appendChild(ncFit);
/* ----------------------------------------------------------------------------
   ...and the attribute that names the class, so a rule can say "phone-s"
   instead of "max-width: 379px" and mean the same thing everywhere.

   Runs at parse time, before first paint, so nothing flashes at the wrong
   size — the same reason the theme is applied here rather than on DOMContentLoaded.
   ---------------------------------------------------------------------------- */
const NC_DEVICES = [
  [380,  'phone-s'],   [761,  'phone'],  [1024, 'tablet'],
  [1280, 'laptop-s'],  [1680, 'laptop'], [Infinity, 'desktop']
];
function ncDevice(w) {
  const width = w || innerWidth || document.documentElement.clientWidth || 1280;
  for (let i = 0; i < NC_DEVICES.length; i++)
    if (width < NC_DEVICES[i][0]) return NC_DEVICES[i][1];
  return 'desktop';
}
function ncStampDevice() {
  const d = document.documentElement;
  const dev = ncDevice();
  if (d.dataset.device !== dev) d.dataset.device = dev;
  /* Asked of the browser, not guessed from the width. A touchscreen laptop is
     a wide screen that still needs finger-sized buttons, and a phone plugged
     into a mouse is the reverse. */
  let coarse = false;
  try { coarse = matchMedia('(pointer: coarse)').matches; } catch (e) {}
  const ptr = coarse ? 'coarse' : 'fine';
  if (d.dataset.pointer !== ptr) d.dataset.pointer = ptr;
}
ncStampDevice();
/* Rotation and window drags both land here. Cheap enough to run raw: it
   compares before it writes, so a drag across one class costs one DOM write,
   not one per frame. */
addEventListener('resize', ncStampDevice);
addEventListener('orientationchange', ncStampDevice);
window.ncDevice = ncDevice;

/* The remains of an old background switcher. Two things it used to do are
   now actively harmful and have been removed:

     It set --txt as an INLINE style on <html>. Inline styles beat every
     stylesheet, so nine pages that read var(--txt) were pinned to #FAFAFA
     and the light palette could not move them.

     It wrote localStorage nc_theme on every page load. That key now belongs
     to the light/dark engine, so each navigation overwrote the reader's
     choice with the string "Dark" and the site drifted back to the default.

   --bg and --box are left because typing.html still reads them, and they are
   taken from the palette so they follow the theme like everything else. */
function applyTheme(name) {
  const cs = getComputedStyle(document.documentElement);
  const pick = (v, fb) => (cs.getPropertyValue(v).trim() || fb);
  document.documentElement.style.setProperty('--bg', pick('--nc-bg', '#0E1117'));
  document.documentElement.style.setProperty('--box', pick('--nc-bg2', '#1E2130'));
  document.body.dataset.theme = name;
}
function toast(msg) { const t = document.getElementById('nctoast'); if (!t) return; t.textContent = msg; t.style.display = 'block'; clearTimeout(t.hideTimer); t.hideTimer = setTimeout(() => { t.style.display = 'none'; }, 3000); }
window.toast = toast;   /* editor.html calls this for a missing tool script */
/* ============================================================================
   WHERE NOVACOINS COME FROM, AND HOW SLOWLY
   ============================================================================
   Coins can be bought now, which changes what they are. A score you can also
   buy is a price list, and anything handing them out quickly is handing out
   money. So earning them is deliberately hard, and hardest where it should be:
   playing a game is not work, and the games were the fastest way to a balance.

   THE ORDER OF THINGS, DECIDED ON PURPOSE:

     Editing      the whole point of the site. An export is worth more than
                  everything else here put together, because it is the only
                  one of these that produces a finished video.
     Making       publishing, ideas, trend work — real but small.
     Games        a tenth of what they paid, and a ceiling of six a day —
                  two or three rounds and that is the lot. They are there to
                  be fun, not to be a coin machine, and anybody grinding them
                  for coins is doing the one thing on this site that produces
                  nothing.

   EVERY SOURCE HAS A DAILY CEILING and there is one over all of them. A
   ceiling is the only thing that works: a multiplier alone just means playing
   for longer, and somebody with an afternoon will always out-grind a number.

   Applied inside addPts, which is the single place coins are ever created —
   including from the two game bundles nothing here can edit. A chokepoint is
   worth more than a rule everybody has to remember. */
const NC_EARN = {
  edit:  { mult: 1,    cap: 600, label: 'editing' },
  make:  { mult: 0.6,  cap: 80,  label: 'making' },
  game:  { mult: 0.1,  cap: 6,   label: 'games' },
  gift:  { mult: 1,    cap: 200, label: 'gifts' },
  streak: { mult: 1,   cap: 25,  label: 'the streak' },
  other: { mult: 0.5,  cap: 40,  label: 'the rest' }
};
/* The ceiling over everything has to clear the editing ceiling, or editing
   could never reach its own: a day cap below the biggest source cap silently
   makes that source smaller than it says it is. */
const NC_EARN_DAY_CAP = 700;

/* The same five words in the languages that have the sentence around them. */
const NC_EARN_SAID = {
  id: ['mengedit', 'berkarya', 'game', 'hadiah', 'streak', 'aktivitas lain'], pt: ['edição', 'criação', 'jogos', 'presentes', 'sequência', 'outras coisas'],
  es: ['la edición', 'crear', 'los juegos', 'los regalos', 'la racha', 'lo demás'], fr: ['du montage', 'de la création', 'des jeux', 'des cadeaux', 'de la série', 'du reste'],
  de: ['Schnitt', 'Erstellen', 'Spielen', 'Geschenken', 'der Serie', 'allem anderen'], it: ['montaggio', 'creazione', 'giochi', 'regali', 'serie', 'tutto il resto'],
  ru: ['монтажа', 'создания', 'игр', 'подарков', 'серии', 'остального'],
  uk: ['монтажу', 'створення', 'ігор', 'подарунків', 'серії', 'решти'], pl: ['montażu', 'tworzenia', 'gier', 'prezentów', 'serii', 'reszty'],
  tr: ['kurgu', 'üretim', 'oyunlar', 'hediyeler', 'seri', 'diğerleri'], ar: ['المونتاج', 'الإنشاء', 'الألعاب', 'الهدايا', 'السلسلة', 'الباقي'],
  fa: ['تدوین', 'ساختن', 'بازی‌ها', 'هدیه‌ها', 'زنجیره', 'بقیه'], hi: ['एडिटिंग', 'बनाने', 'गेम', 'उपहार', 'स्ट्रीक', 'बाकी'], bn: ['এডিটিং', 'তৈরি', 'গেম', 'উপহার', 'স্ট্রিক', 'বাকি'],
  zh: ['剪辑', '创作', '游戏', '礼物', '连续打卡', '其他'], ja: ['編集', '制作', 'ゲーム', 'ギフト', '連続記録', 'その他'], ko: ['편집', '제작', '게임', '선물', '연속 기록', '기타'],
  vi: ['chỉnh sửa', 'sáng tạo', 'trò chơi', 'quà tặng', 'chuỗi ngày', 'phần còn lại'],
  ur: ['ایڈیٹنگ', 'بنانے', 'گیمز', 'تحائف', 'اسٹریک', 'باقی']
};
function ncEarnName(rule) {
  const i = ['edit', 'make', 'game', 'gift', 'streak', 'other'].findIndex((k) => NC_EARN[k] === rule);
  return (NC_EARN_SAID[lang()] || [])[i] || rule.label;
}

const NC_EARN_PAGES = [
  [/(^|\/)(editor|photo|hype)\.html$/i, 'edit'],
  [/(^|\/)(publish|trends|analytics|studio-ai|ai|coder|study)\.html$/i, 'make'],
  [/(^|\/)(game|aim|flap|reaction|typing)\.html$/i, 'game']
];

function ncEarnSource() {
  for (const [re, id] of NC_EARN_PAGES) if (re.test(ncPagePath())) return id;
  return 'other';
}

function ncEarnLog() {
  try { return JSON.parse(localStorage.getItem('nc_earn_log') || '{}') || {}; }
  catch (e) { return {}; }
}

/* How much of `n` this source is still allowed to pay out today. */
function ncEarnAllow(source, n) {
  const rule = NC_EARN[source] || NC_EARN.other;
  const day = ncStDay();
  const log = ncEarnLog();
  const today = log[day] || {};
  const used = today[source] || 0;
  const all = Object.keys(today).reduce((t, k) => t + (today[k] || 0), 0);

  let give = Math.floor(n * rule.mult);
  /* A reward that rounds to nothing still pays one coin, so the smallest win
     is not silently worth zero — but only while there is room under the cap. */
  if (give < 1 && n > 0) give = 1;
  give = Math.min(give, Math.max(0, rule.cap - used), Math.max(0, NC_EARN_DAY_CAP - all));
  if (give <= 0) return { give: 0, rule, used, all };

  today[source] = used + give;
  log[day] = today;
  const days = Object.keys(log).sort();
  while (days.length > 14) delete log[days.shift()];
  /* Written down together with the coins, by addPts. */
  return { give, rule, used: used + give, all: all + give, log: JSON.stringify(log) };
}

/* THE COIN: AN EXPLODING STAR.
   It was a circle with a dollar-ish squiggle in it, which is what every coin
   in every app looks like and said nothing about this place. A NovaCoin is a
   burst — twelve points, long and short alternating, with a bright core — and
   it is drawn filled rather than stroked so it reads at the 16px it spends
   most of its life at. One definition, used by the rail, the shop and the
   Academy, so the three can never drift apart. */
const NC_COIN_CHAR = '\u2726';       /* the four-pointed star, for text and toasts */
/* A GRADIENT NEEDS A NAME OF ITS OWN, AND THIS ONE WAS CALLED ncCoinG EVERY
   TIME. Two coins on a page \u2014 the rail and the shop, or the shelf and the
   price \u2014 meant two elements carrying the same id, which is invalid markup
   and, worse, means url(#ncCoinG) on the second coin points at the FIRST
   coin's gradient. Today they are identical so nothing looks wrong; the day
   one of them is re-rendered or removed, the other one's fill goes with it.
   Counted per call instead. Found by loading every page and listing the
   duplicate ids: pricing.html had it. */
let ncCoinN = 0;
function ncCoinMark(size) {
  const gid = 'ncCoinG' + (++ncCoinN);
  const pts = [];
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12 - Math.PI / 2;
    const r = i % 2 ? 4.6 : 11;
    pts.push((12 + Math.cos(a) * r).toFixed(2) + ',' + (12 + Math.sin(a) * r).toFixed(2));
  }
  return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" ' +
    'aria-hidden="true" focusable="false">' +
    '<defs><radialGradient id="' + gid + '" cx="38%" cy="32%">' +
      '<stop offset="0%" stop-color="#FFF7C2"/><stop offset="45%" stop-color="#FFC83D"/>' +
      '<stop offset="100%" stop-color="#FF7A1A"/></radialGradient></defs>' +
    '<polygon points="' + pts.join(' ') + '" fill="url(#' + gid + ')"/>' +
    '<circle cx="12" cy="12" r="4.1" fill="#FFF3B0" opacity=".92"/>' +
    '<circle cx="10.6" cy="10.6" r="1.25" fill="#fff" opacity=".95"/>' +
    '</svg>';
}
window.ncCoinMark = ncCoinMark;

function getPts() { return parseInt(localStorage.getItem('nc_points') || '0'); }

/* WHAT WAS EVER EARNED, as opposed to what is left to spend.
   Until the avatar shop existed these were the same number and nothing had to
   tell them apart. They are not the same now: spending from the single counter
   would push somebody further from the Master Certificate every time they
   bought a picture.

   Seeded from whichever is larger the first time it is read, so everybody who
   played before this existed keeps the certificate progress they earned —
   their balance has never been spent, so it IS their lifetime total. */
function getPtsLifetime() {
  const life = parseInt(localStorage.getItem('nc_points_lifetime') || '0');
  const bal = getPts();
  if (life < bal) { try { localStorage.setItem('nc_points_lifetime', bal); } catch (e) {} return bal; }
  return life;
}
/* WHAT WAS EVER SPENT, so two devices can agree. Merging the balance itself by
   taking the larger one meant anything bought on the phone was paid back by
   the laptop. Earned and spent both only go up, so the larger of each is
   right, and the balance is the difference. */
function getPtsSpent() {
  const v = localStorage.getItem('nc_points_spent');
  return v !== null ? (parseInt(v, 10) || 0) : Math.max(0, getPtsLifetime() - getPts());
}
/* The only thing that takes NovaCoins away, and it refuses rather than going
   negative. Lifetime is deliberately untouched. */
function spendPts(n) {
  n = Math.round(n);
  if (!(n > 0)) return false;
  const bal = getPts();
  if (bal < n) return false;
  if (!ncPutAll({ nc_points_spent: String(getPtsSpent() + n), nc_points: String(bal - n) })) return false;
  if (typeof ncSyncSoon === 'function') ncSyncSoon();
  ncPaintBadge();
  try { refreshPanels(); } catch (e) {}
  try { dispatchEvent(new Event('nc-points')); } catch (e) {}
  return true;
}
window.getPtsLifetime = getPtsLifetime;
window.spendPts = spendPts;
function checkUnlocks(pts) {
  /* Milestones are passed once and stay passed, so they read lifetime too —
     otherwise spending could re-lock one and announce it again later. */
  pts = getPtsLifetime(); const u = JSON.parse(localStorage.getItem('nc_unlocked') || '[]'); for (const [need,name] of QUESTS.concat(ACHIEVEMENTS)) { if (pts >= need && !u.includes(name)) { u.push(name); setTimeout(() => toast(tr('ui_unlocked') + qName(name)), 1200); } } try { localStorage.setItem('nc_unlocked', JSON.stringify(u)); } catch (e) { /* full: said again another day */ } }
function addPts(n, source) {
  /* THE ONE PLACE COINS ARE MADE, so it is the one place the rules live. The
     game pages call this from bundles nothing here can edit; routing the
     policy through the chokepoint catches them anyway. */
  let log = null;
  if (n > 0) {
    const out = ncEarnAllow(source || ncEarnSource(), n);
    log = out.log;
    if (out.give <= 0) {
      toast(tr('ui_earn_capped').replace('{what}', ncEarnName(out.rule)));
      return 0;
    }
    n = out.give;
  }
  if (n < 0) return spendPts(-n) ? n : 0;
  const spent = getPtsSpent();
  const p = getPts() + n;
  /* Earning raises both; spending (spendPts) lowers only the balance. */
  if (!ncPutAll(Object.assign({ nc_points: String(p), nc_points_spent: String(spent), nc_points_lifetime: String(p + spent) }, log ? { nc_earn_log: log } : {}))) return 0;
  ncSyncSoon(); ncPaintBadge(); toast((n >= 0 ? '+' : '') + n + ' ' + NC_COIN_CHAR); checkUnlocks(p); refreshPanels();
  return n;
}
window.addPts = addPts;
window.ncEarnSource = ncEarnSource;
/* ============================================================================
   THE DAILY STREAK: A DAY COUNTS AT FIFTEEN MINUTES
   ============================================================================
   Asked for in exactly those terms — a streak for every day NovaClip is used
   for at least fifteen minutes.

   IT DOES NOT HAVE A CLOCK OF ITS OWN, AND THAT IS THE DESIGN

   The screen-time limiter further down this file has measured active time for
   as long as it has existed: one tick a second, counting only while the tab is
   visible and something has been touched recently, banked per local day in
   nc_st_log. That is the same measurement a streak needs, so the streak reads
   that book rather than opening a second one. Two clocks would have meant two
   definitions of "using NovaClip" and a visible day where one said fourteen
   minutes and the other sixteen.

   It also means the streak is right on the day it ships: somebody who spent
   half an hour here yesterday and half an hour today already has a two-day
   streak, because both days are already in the log.

   WHAT "USED" MEANS

   Active time, not wall-clock. A tab left open on a second monitor overnight
   earns nothing. See ncActive() — visible, touched within the minute, or
   playing a video, that last clause added because watching back a four-minute
   edit is using the editor and used to count as four minutes of idling.

   Fifteen minutes does NOT have to be in one sitting; it is the day's total,
   so three visits of five minutes earn the day as surely as one visit of
   fifteen.

   THE DAY IS A LOCAL DAY, from ncStDay() — the same key the screen-time log
   and the Family Dashboard use. A streak is about a person’s own day:
   somebody in Tehran using the site at 3:30am would otherwise have it counted
   as tomorrow.

   A MISSED DAY IS WORKED OUT ON READING, NOT ON A SCHEDULE

   Nothing runs overnight to break a streak. The current streak is counted
   backwards from today through the log every time it is read, so it needs
   nothing to have been open at midnight. nc_streak carries only the two things
   the log cannot answer: the longest run ever held, and which day the daily
   bonus was last paid for.
   ========================================================================== */
var NC_STRK_KEY  = 'nc_streak';
var NC_STRK_NEED = 15 * 60 * 1000;    /* fifteen minutes of active time, in ms */

function ncStrkRaw() {
  var r = null;
  try { r = JSON.parse(localStorage.getItem(NC_STRK_KEY) || 'null'); } catch (e) {}
  if (!r || typeof r !== 'object') r = {};
  r.best = parseInt(r.best, 10) || 0;
  r.paid = typeof r.paid === 'string' ? r.paid : '';   /* day the bonus was paid for */
  return r;
}

/* Active milliseconds banked against one local day. */
function ncStrkMs(key) {
  var log = ncStRead();
  var e = log[key];
  return (e && e.ms) ? e.ms : 0;
}
function ncStrkDone(key) { return ncStrkMs(key) >= NC_STRK_NEED || ncDaysElsewhere().indexOf(key) >= 0; }
/* Days finished on another device of the same account. */
function ncDaysElsewhere() { try { var d = JSON.parse(localStorage.getItem('nc_days') || '[]'); return Array.isArray(d) ? d : []; } catch (e) { return []; } }

/* One day earlier, as a log key. */
function ncStrkPrev(key) {
  var p = String(key).split('-');
  var d = new Date(+p[0], +p[1] - 1, +p[2]);
  d.setDate(d.getDate() - 1);
  return ncStDay(d);
}

/* The longest run of qualifying days anywhere in the retained log. Walked
   forwards through the sorted keys, with a run broken by any gap in the dates
   as well as by a day under the bar — two entries either side of a week's
   absence are consecutive in the key list and are not consecutive days. */
function ncStrkBest() {
  var log = ncStRead();
  ncDaysElsewhere().forEach(function (k) { log[k] = log[k] || {}; });
  var keys = Object.keys(log).sort();
  var run = 0, best = 0, prev = '';
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (!ncStrkDone(k)) { run = 0; prev = k; continue; }
    run = (prev && ncStrkPrev(k) === prev) ? run + 1 : 1;
    if (run > best) best = run;
    prev = k;
  }
  return best;
}

/* What the streak is worth right now.
   Counted backwards from the most recent day that qualifies — today if today
   is already earned, otherwise yesterday, which is a streak still standing
   with today not yet done. Anything older and the chain is broken. */
function ncStreakState() {
  var today = ncStDay();
  var r = ncStrkRaw();
  var secsToday = Math.round(ncStrkMs(today) / 1000);
  var head = ncStrkDone(today) ? today : (ncStrkDone(ncStrkPrev(today)) ? ncStrkPrev(today) : '');
  var n = 0;
  var k = head;
  /* The log keeps NC_ST_KEEP days, so the walk ends there at the latest. */
  var from = '';
  while (k && ncStrkDone(k) && n < NC_ST_KEEP + 1) { n++; from = k; k = ncStrkPrev(k); }
  /* Past that, the first day of the run is written down: the number stood still
     at 120. It counts on only while every day that is kept belongs to the run. */
  if (n >= NC_ST_KEEP && r.from && r.from < from) {
    var a = r.from.split('-'), b = head.split('-');
    n = Math.round((Date.UTC(+b[0], b[1] - 1, +b[2]) - Date.UTC(+a[0], a[1] - 1, +a[2])) / 864e5) + 1;
    from = r.from;
  }
  /* The longest run ever held. Taken from the log as well as from the stored
     figure, and not only from the stored one, because a run that ended while
     the stored figure was never written — the site not open on the day it
     broke, or a streak held before this feature existed — is still a run the
     log can see. The higher of the two is written back, so a run older than
     the log's retention is not forgotten once it scrolls off. */
  var best = Math.max(r.best, n, ncStrkBest());
  if (best !== r.best || from !== (r.from || '')) { r.best = best; r.from = from; try { localStorage.setItem(NC_STRK_KEY, JSON.stringify(r)); } catch (e) {} }
  return {
    n: n,                                   /* 0 once the chain is broken */
    best: best,
    secs: secsToday,
    need: NC_STRK_NEED / 1000,
    left: Math.max(0, Math.round((NC_STRK_NEED - ncStrkMs(today)) / 1000)),
    done: ncStrkDone(today),                /* today already counted */
    alive: !!head
  };
}
window.ncStreakState = ncStreakState;

/* Called from the screen-time tick, which is the only thing that moves the
   number this watches. It fires the once-a-day reward on the tick that crosses
   fifteen minutes, and the stored day makes that once — not once per page. */
var ncStrkTry = '';                         /* asked once a page, not once a second */
function ncStreakCheck() {
  var today = ncStDay();
  if (!ncStrkDone(today)) return;
  var r = ncStrkRaw();
  if (r.paid === today) return;
  /* The day’s reward, and the reason a streak is worth keeping: a sixth of
     the cheapest avatar, every day it is held. It has a line of its own among the
     daily ceilings: as "whatever page this is" it paid 12, or nothing. And the day
     is only marked paid when something was. addPts announces the coins with a toast
     of its own, so the streak line waits for that one to clear rather than
     replacing it. */
  if (ncStrkTry === today) return;
  ncStrkTry = today;
  if (!addPts(25, 'streak')) return;
  r = ncStrkRaw(); r.paid = today;
  var st = ncStreakState();                 /* also updates `best` */
  r.best = Math.max(r.best, st.n);
  try { localStorage.setItem(NC_STRK_KEY, JSON.stringify(r)); } catch (e) {}
  setTimeout(function () {
    try { toast('\u{1F525} ' + tr('ui_st_got').replace('{n}', st.n)); } catch (e) {}
  }, 3200);
  ncPaintBadge();
  try { dispatchEvent(new Event('nc-streak')); } catch (e) {}
}
window.ncStreakCheck = ncStreakCheck;
/* Coins from another tab show here too, without a reload. */
window.addEventListener('storage', function (e) { if (e.key === 'nc_points' || e.key === null) { ncPaintBadge(); try { refreshPanels(); } catch (x) {} } });

/* THE COINS BADGE, WHICH NOW CARRIES TWO NUMBERS.
   Centralised here because three places used to write the badge’s text by
   hand, and a streak written in by a fourth would be wiped by the next coin
   that landed. */
function ncPaintBadge() {
  var b = document.getElementById('ncpts');
  if (!b) return;
  var txt = '\u{1FA99} ' + getPts();
  var st = { n: 0 };
  try { st = ncStreakState(); } catch (e) {}
  if (st.n > 0) txt += '  \u{1F525} ' + st.n;
  b.textContent = txt;
  try { b.title = st.n > 0 ? tr('ui_st_now').replace('{n}', st.n) : tr('ui_st_zero'); } catch (e) {}
  /* The bar reserves a strip on its right for this badge, and that reserve was
     a flat 88px measured from the coins alone. The badge is wider now that it
     carries a streak, and an under-measured reserve is exactly the fault the
     reserve was added to fix — controls scrolling underneath the badge where
     they cannot be pressed. Measured off the live element instead of guessed,
     and published for the bar’s own rule to use. */
  try {
    var w = Math.ceil(b.getBoundingClientRect().width);
    /* WHERE THE BADGE IS, NOT HOW WIDE IT IS.
       "Width + 26" is the distance from the right edge to the badge's left
       side only while the badge sits 14px from that edge — which it does on a
       desktop and does not on a phone, where the menu button has the corner
       and the badge sits to the left of it. There the trial pill was pinned
       83px in, straight on top of the coins: measured on a 390px screen, the
       pill covered x 200-307 and the badge was at 275-327.
       Asking the badge where its left edge actually is gives the same number
       as before on a desktop (w + 14 + 12) and the right one everywhere
       else. */
    var res = w + 26;
    try {
      var br = b.getBoundingClientRect();
      if (br.width > 0 && br.left > 0) res = Math.max(res, Math.ceil(window.innerWidth - br.left) + 12);
    } catch (e2) {}
    /* AND WHETHER IT IS UP THERE AT ALL. The editor parks the coins in the
       bottom corner, out of the way of its toolbar, and the bar went on
       holding 83px of its top-right corner for a badge that was 700px further
       down the screen — with the plan pill pinned to the left of that empty
       hole. Space the bar's own controls then had to scroll for. A badge
       below the bar reserves the page margin and no more. */
    var parked = false;
    try {
      var bt = b.getBoundingClientRect();
      if (bt.width > 0 && bt.top > NC_BAR_H) { parked = true; res = 14; }
    } catch (e3) {}
    if (w) document.documentElement.style.setProperty('--nc-badge-res', res + 'px');
    /* AND THE SECOND BADGE, WHICH NOTHING WAS MEASURING. The trial/plan pill
       is a separate fixed element pinned at a hard-coded right:96px, and
       96px stopped being far enough the moment anything else wanted that
       corner. On the pricing page it landed exactly on top of the cart
       button — z-index 995 over 90 — so the one control on the site that
       takes money could not be pressed, and neither could Ask Nova or the
       help button beside it. One reserve covering both pills is what the
       other corner controls can now sit clear of. */
    var pro = document.getElementById('ncprobadge');
    var pw = pro ? Math.ceil(pro.getBoundingClientRect().width) + 12 : 0;
    document.documentElement.style.setProperty('--nc-corner-res', ((parked ? res : Math.max((w || 88) + 26, res)) + pw) + 'px');
  } catch (e) {}
}
window.ncPaintBadge = ncPaintBadge;
/* The badge moves when the header reflows — a rotated phone, a window dragged
   narrower, the menu button appearing — and nothing was measuring it again. */
(function () {
  var t = 0;
  function again() { clearTimeout(t); t = setTimeout(function () { try { ncPaintBadge(); } catch (e) {} }, 150); }
  try { window.addEventListener('resize', again); window.addEventListener('orientationchange', again); } catch (e) {}
  try { window.addEventListener('load', function () { setTimeout(again, 400); setTimeout(again, 1600); }); } catch (e) {}
})();


/* WHAT COUNTS AS HISTORY.
   This wrote 200 characters of the answer and no time at all, and only
   ai.html ever called it — so the History page was empty for somebody who had
   spent an afternoon on Ask Nova, the Studio and the Coder, which is what
   "the history aint working" was. Every surface where a person types a
   question of their own calls it now, and the bucket name is where they were
   standing when they asked.

   The entry is [question, answer, when]. Third element, appended: parent.html
   reads x[0] and .length in two places and neither notices a longer row, so
   the Family Dashboard keeps working without being touched.

   400 characters of answer rather than 200 because the old cut landed
   mid-sentence on almost everything, and the page shows the answer now
   instead of only listing the question. */
function saveHist(subject, q, a) {
  try {
    const h = JSON.parse(localStorage.getItem('nc_history') || '{}');
    const key = String(subject || 'NovaClip');
    const text = String(q == null ? '' : q).trim();
    if (!text) return;
    if (!h[key]) h[key] = [];
    h[key].push([text.slice(0, 300), String(a == null ? '' : a).slice(0, 400), Date.now()]);
    if (h[key].length > 30) h[key] = h[key].slice(-30);
    localStorage.setItem('nc_history', JSON.stringify(h));
    /* HOW MANY, apart from what. The list above keeps thirty a subject, and the
       dashboard gave its length as the number asked. Days and numbers only. */
    const n = JSON.parse(localStorage.getItem('nc_ai_days') || '{}'), today = ncStDay();
    n[today] = (n[today] || 0) + 1;
    const days = Object.keys(n).sort(); while (days.length > 40) delete n[days.shift()];
    localStorage.setItem('nc_ai_days', JSON.stringify(n));
  } catch (e) { /* a full quota is not worth losing the answer over */ }
  refreshPanels();
}
window.saveHist = saveHist;
/* ============================================================
   ACCOUNT + SAVE SYNC
   Points, skills, certificates, saved ideas and AI history live in localStorage,
   which means they live in ONE browser. This carries them to a small server so
   they survive a new phone, a cleared cache or a school laptop.

   The browser holds a 32-character key. A username and password, or a recovery
   code made on the Profile page, get it back on another device. What friends
   are given is neither: it is a separate NC- code that only asks to be friends.

   Set NC_SERVER to your Worker's address (see leaderboard-worker.js) and this
   turns itself on. Left empty, everything below is inert and the site works
   exactly as it does now, with every save staying in this browser.
   ============================================================ */
const NC_SERVER = 'https://novaclip-server.eskondori-pt.workers.dev';

/* The address, with a local override in front of it.

   NC_SERVER above is the real setting and the one to fill in for everybody.
   But nova.js is 220 kB, and re-pasting the whole file to change one URL is
   enough friction that the URL does not get changed — so a value in
   localStorage under `nc_server` wins when it is set. That makes "I deployed
   the Worker, does it work?" a thing you can answer in ten seconds from the
   browser console:

       localStorage.setItem('nc_server', 'https://your-worker.workers.dev')

   It only affects the browser it is typed into. When you are happy, put it in
   NC_SERVER so everyone else gets it too. */
/* THE PAGE'S OWN NAME, HOWEVER IT WAS TYPED. GitHub serves community.html at
   /community too, and every rule here was written for the name with .html on
   it: without it the adult, lock and age rules did not see the page. */
function ncPagePath() {
  const p = location.pathname.replace(/\/+$/, '');
  if (!p) return '/index.html';
  return /\.[a-z0-9]+$/i.test(p) ? p.toLowerCase() : p.toLowerCase() + '.html';
}
window.ncPagePath = ncPagePath;

/* The privacy page and the terms are a whole page for each language they are in.
   The top of each sends a reader to theirs while it loads; this does the same when
   the language is changed with the page open. */
(function () {
  const m = /^\/(privacy|terms)(-id|-pt)?\.html$/.exec(ncPagePath());
  if (!m) return;
  let was = lang();
  addEventListener('nc-lang', () => {
    const l = lang();
    if (l === was) return;
    was = l;
    const to = l === 'id' || (l === 'pt' && m[1] === 'privacy') ? '-' + l : '';
    if (to !== (m[2] || '') || /[?&]en=1/.test(location.search)) location.replace('/' + m[1] + to + '.html' + location.hash);
  });
})();

function ncServer() {
  try {
    /* On a developer's own machine only. On the real site this let a child
       point the page at a server with no rules on it. */
    const o = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('nc_server');
    if (o && /^https?:\/\//.test(o)) return o.replace(/\/$/, '');
  } catch (e) {}
  return (NC_SERVER || '').replace(/\/$/, '');
}
window.ncServer = ncServer;

/* What travels. Deliberately NOT nc_yt: that holds a YouTube OAuth token, and a
   token on someone else's server is a token you no longer control. The channel
   name is copied into nc_name instead, which is all the rest of the site needs. */
/* nc_username, nc_avatar_* — the profile itself, so the same account looks
   the same on a phone as it does on a laptop. Two short strings and a name;
   no image ever goes in here. */
const NC_SYNC_KEYS = ['nc_username', 'nc_avatar_color', 'nc_avatar_emblem',
                      'nc_points', 'nc_points_lifetime', 'nc_points_spent', 'nc_avatars',
                      'nc_skills', 'nc_certs',
  /* Not here on purpose: nc_history, which is every question somebody asked the
     AI. The page says it is kept on this device and nowhere else, in twenty
     languages, and it was being sent; clearing it was undone by the next sync.

     Nor nc_pro, nc_trial, nc_cert_enrolled. What somebody has
     paid for, and how much of the free trial is left, come FROM the account and
     are never sent to it. See ncProFromAccount. */
  /* New game bests, so they follow the code like the flap score does. */
  'nc_reaction_best', 'nc_aim_best',
                      'nc_proj_gone', 'nc_ideas', 'nc_ideas_gone', 'nc_avatar', 'nc_unlocked', 'nc_lb', 'nc_name',
                      'nc_flap_best', 'nc_lang',
                      'nc_life_state', 'nc_life_time', 'nc_life_name', 'nc_life_ledger',
                      'nc_life_savings', 'nc_life_goal', 'nc_life_earn', 'nc_life_owned'];

function ncKey() { return localStorage.getItem('nc_key') || ''; }
function ncCode() { return localStorage.getItem('nc_code') || ''; }
/* ncServer() is the address — the localStorage override in front of the
   constant. Everything that talks to the Worker has to go through it. These
   three used the bare constant instead, so the override documented above was
   inert: with NC_SERVER empty, '' + '/account' is a *relative* URL, and every
   account, leaderboard and community call quietly went to the site's own host,
   which answers a 404 HTML page and fails as "HTTP 404" rather than as "no
   server configured". */
function ncSyncOn() { return !!ncServer(); }

/* NOTHING WAITS FOR EVER, AND WHAT WENT WRONG IS SAID IN WORDS.
   On a phone that has a signal but no data, a request neither arrives nor fails:
   the button said "One moment…" until the page was closed. And when it did fail,
   what came back was the browser's own "Failed to fetch", in English, or "you are
   offline" to somebody who was not. Every call to our own three workers goes
   through here; anything else is left as it was. */
(function () {
  const real = window.fetch;
  if (!real || real.__ncTimed) return;
  const ours = (u) => /^https:\/\/novaclip-(server|ai|pay)\./.test(u) || (ncServer() && u.indexOf(ncServer()) === 0);
  const words = (kind) => {
    const id = lang() === 'id';
    return kind === 'slow' ? (id ? 'Tidak ada jawaban. Koneksinya terlalu lambat atau terputus. Coba lagi sebentar lagi.' : 'No answer came back. The connection is too slow or has dropped. Try again in a moment.')
      : kind === 'off' ? (id ? 'Kamu sedang offline. Sambungkan ke internet, lalu coba lagi.' : 'You are offline. Connect to the internet and try again.')
      : (id ? 'Server NovaClip tidak bisa dihubungi. Periksa koneksimu, lalu coba lagi.' : 'NovaClip\u2019s server could not be reached. Check your connection and try again.');
  };
  const timed = function (input, init) {
    const url = String((input && input.url) || input || '');
    if (!ours(url) || typeof AbortController !== 'function') return real.apply(this, arguments);
    const mine = !(init && init.signal), ctl = mine ? new AbortController() : null;
    /* An AI answer can take a minute and more; everything else is a few lines of text. */
    const wait = window.__ncFetchWait || (/^https:\/\/novaclip-ai\./.test(url) ? 150000 : 30000);
    let late = false;
    const t = mine ? setTimeout(() => { late = true; ctl.abort(); }, wait) : 0;
    const plain = (e) => {
      const err = new Error(words(late ? 'slow' : navigator.onLine === false ? 'off' : 'gone'));
      /* `error` too: some pages read that, and with none there they said "the
         server refused it" about a server that had never been asked. */
      err.unreachable = true; err.error = err.message; err.cause = e;
      return err;
    };
    const send = () => real.call(this, input, mine ? Object.assign({}, init, { signal: ctl.signal }) : init);
    /* ONE MORE TRY FOR A QUESTION THAT CHANGES NOTHING. Reported as "random
       Failed to fetch errors": on mobile data a request now and then dies
       before it leaves the phone, and the very next one goes through. A GET
       is safe to ask twice, so it is asked twice before anybody is told.
       Anything that writes, spends or sends is not repeated: it may have
       arrived. */
    const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    const again = (e) => {
      if (late || navigator.onLine === false || (method !== 'GET' && method !== 'HEAD')) throw e;
      if (e && e.name === 'AbortError') throw e;
      return new Promise((go) => setTimeout(go, 600)).then(send);
    };
    return send().catch(again).then((r) => {
      /* THE ANSWER CAN STOP HALFWAY TOO, and that was the other half of the
         report: the clock runs on after the first byte, and a connection that
         drops in the middle of a long AI answer fails where the page reads
         it, as the browser's own "Failed to fetch" or "signal is aborted".
         Said in the same words as a request that never arrived. An answer
         that arrived whole and is not what was expected is left alone. */
      try {
        ['json', 'text', 'arrayBuffer', 'blob'].forEach((m) => {
          const read = r[m];
          if (typeof read !== 'function') return;
          r[m] = function () {
            return read.apply(r, arguments).then((v) => { clearTimeout(t); return v; }, (e) => {
              clearTimeout(t);
              if (e && e.name === 'SyntaxError') throw e;                 /* it arrived; it is just not JSON */
              if (!mine && e && e.name === 'AbortError') throw e;        /* the caller stopped it */
              throw plain(e);
            });
          };
        });
      } catch (e) {}
      return r;
    }, (e) => {
      clearTimeout(t);
      if (!mine && e && e.name === 'AbortError') throw e;                /* the caller stopped it */
      throw plain(e);
    });
  };
  timed.__ncTimed = true;
  window.fetch = timed;
  /* THE SAME FOR EVERYTHING ELSE THAT SHOWS AN ERROR. A tool that reads a clip
     from this device, or a file from the site, printed whatever the browser
     said. `ncPlainError(e, what)` gives the tool's own sentence when the
     browser's is one of its network ones. */
  window.ncPlainError = function (e, what) {
    const m = String((e && e.message) || e || '');
    if (e && e.unreachable) return m;
    if (!m || /^(TypeError: )?(Failed to fetch|Load failed|NetworkError|network error|The network connection was lost)|signal is aborted|The user aborted|The operation was aborted/i.test(m)) {
      const id = lang() === 'id';
      return what || (navigator.onLine === false
        ? (id ? 'Kamu sedang offline. Sambungkan ke internet, lalu coba lagi.' : 'You are offline. Connect to the internet and try again.')
        : (id ? 'Itu tidak bisa dimuat. Periksa koneksimu, lalu coba lagi.' : 'That could not be loaded. Check your connection and try again.'));
    }
    return m;
  };
})();

async function ncApi(path, opts) {
  const base = ncServer();
  if (!base) throw new Error('No community server configured. Set NC_SERVER in nova.js, ' +
    "or run localStorage.setItem('nc_server','https://your-worker.workers.dev') to try one.");
  const r = await fetch(base + path, opts);
  const body = await r.json().catch((e) => { if (e && e.name === 'AbortError') throw new Error(lang() === 'id' ? 'Koneksi terputus sebelum jawabannya lengkap. Coba lagi.' : 'The connection dropped before the whole answer came. Try again.'); return {}; });
  if (!r.ok) {
    /* THE SECOND SENTENCE WAS BEING THROWN AWAY. The worker answers a refusal
       with `error` — a short line — and often a `detail` that says what to do
       about it, and this wrapper kept only the first. "Your free lesson is
       already spent" without "you took it from RuiEdits" is the half that
       helps nobody. Carried on the Error so any caller can use it, and
       ignored by every caller that does not. */
    /* Only an answer about the key. A wrong PIN, a parent's lock and a pause are
       "no" as well, and say nothing about it. */
    const over = body.error === 'account_deleted', out = body.error === 'signed_out' || over;
    if (out || (r.status === 403 && body.error === 'that code and key do not match' && ncPendingKey())) ncKeyRefused(ncKeyIn(opts), out, over);
    const err = new Error(out ? body.detail : (body.error || ('HTTP ' + r.status)));
    err.status = r.status;
    err.detail = body.detail || '';
    err.body = body;
    throw err;
  }
  return body;
}

/* MAY THIS BROWSER TELL OUR SERVER ANYTHING YET?
   Only once the age question has been answered with 13 or more. An account
   used to be made on the first page view, before the question was on screen,
   so a nine-year-old had one by the time they were turned away. */
/* The owner's session, when there is one that has not run out. Shape and date
   only: whether it is REAL is the workers' question, and they ask it. */
function ncOwnerSession() {
  try {
    const m = /^o1\.(\d{13})\.[0-9a-f]{24}\.[0-9a-f]{64}$/.exec(localStorage.getItem('nc_owner_ses') || '');
    return m && +m[1] > Date.now() ? m[0] : '';
  } catch (e) { return ''; }
}
window.ncOwnerSession = ncOwnerSession;
/* ending a Google pass at Google. A plain form post: their address answers no
   page, so there is nothing to read back. */
function ncYtRevoke(t) {
  if (!t) return Promise.resolve();
  return fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', mode: 'no-cors', keepalive: true,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(t) }).catch(function () {});
}
window.ncYtRevoke = ncYtRevoke;
/* WHAT CAME FROM YOUTUBE IS NOT KEPT FOR EVER. Thirty days is YouTube's own
   rule for anybody using its service. And a pass left in long-lived storage by
   an older copy of the page is taken out. */
(function () {
  try {
    const y = JSON.parse(localStorage.getItem('nc_yt') || 'null');
    if (y && y.t) { if (!sessionStorage.getItem('nc_yt_t') && y.exp > Date.now()) sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: y.t, exp: y.exp })); delete y.t; delete y.exp; localStorage.setItem('nc_yt', JSON.stringify(y)); }
    const old = Date.now() - 30 * 864e5, ats = JSON.parse(localStorage.getItem('nc_yt_at') || '{}') || {};
    let moved = false;
    /* what was worked out from a channel's numbers, which this site does not do any more */
    ['nc_hist', 'nc_ytsnap', 'nc_compcount'].forEach(function (k) { localStorage.removeItem(k); });
    ['nc_channels', 'nc_yt'].forEach(function (k) {
      const v = localStorage.getItem(k);
      if (v === null) { if (ats[k]) { delete ats[k]; moved = true; } return; }
      const sig = v.length + ':' + v.slice(-40);
      if (!ats[k] || ats[k].s !== sig) { ats[k] = { s: sig, at: Date.now() }; moved = true; }
      else if (ats[k].at < old) { localStorage.removeItem(k); delete ats[k]; moved = true; }
    });
    if (moved) localStorage.setItem('nc_yt_at', JSON.stringify(ats));
  } catch (e) {}
})();
function ncMayTalk() {
  try { return (parseInt(localStorage.getItem('nc_user_age') || '0', 10) || 0) >= 13; } catch (e) { return false; }
}
window.ncMayTalk = ncMayTalk;

/* An account, made the first time something needs one and not before: points
   earned, an edit saved, a question for the AI, a plan bought. Reading the
   site makes none. `asked` is for a grown-up pressing a button on the Family
   Dashboard, where there is no age question. */
let ncMaking = null;
/* One tab at a time, for what must not happen twice. */
let ncTail = Promise.resolve();
function ncOneAtATime(name, fn) {
  if (navigator.locks && navigator.locks.request) return navigator.locks.request(name, fn);
  const go = ncTail.then(fn, fn); ncTail = go.catch(function () {}); return go;
}
/* Which account this key opens, from the server. It may answer "not yet, go on
   from here". */
async function ncCodeOf(key) {
  let r = {}, n = 0;
  do {
    r = await ncApi('/account/code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: key, cursor: r.cursor }) });
  } while (!r.code && r.cursor && ++n < 200);
  if (!r.code) throw new Error('The account could not be found just now. Try again in a minute.');
  return r.code;
}
window.ncCodeOf = ncCodeOf;
/* THIS BROWSER WAS SIGNED OUT BY THE SERVER, and is waiting for the person to
   sign in again. A new, empty account is not made for them meanwhile: they
   would take it for their own, with everything gone. */
function ncWasSignedOut() { try { return !!localStorage.getItem('nc_signed_out'); } catch (e) { return false; } }
function ncStartFresh() { try { localStorage.removeItem('nc_signed_out'); localStorage.removeItem('nc_username'); } catch (e) {} return ncNeedAccount(true, 'fresh'); }
window.ncWasSignedOut = ncWasSignedOut; window.ncStartFresh = ncStartFresh;
function ncNeedAccount(asked, whose) {
  if (ncForeign()) return Promise.reject(new Error(lang() === 'id' ? 'Akun di browser ini sudah berganti. Muat ulang halaman ini.' : 'The account in this browser has changed. Reload this page.'));
  if (!ncSyncOn()) return Promise.reject(new Error('No community server configured.'));
  if (ncKey() && ncCode()) return Promise.resolve({ key: ncKey(), code: ncCode() });
  if (!asked && !ncMayTalk()) return Promise.reject(new Error('Answer the age question first.'));
  if (!ncMaking) {
    ncMaking = ncOneAtATime('nc-account', async function () {
      /* Another tab may have done it while this one waited. */
      if (ncKey() && ncCode()) return { key: ncKey(), code: ncCode() };
      const key = ncKey();
      let out;
      if (key) {
        /* A KEY IS AN ACCOUNT. Only its code is missing, and it is asked for;
           nothing is ever made in its place, whatever the answer. */
        out = { key: key, code: await ncCodeOf(key) };
        if (ncKey() !== key) return { key: ncKey(), code: ncCode() };
      } else {
        if (ncWasSignedOut()) throw new Error('Sign in again on the Profile page first.');
        out = await ncApi('/account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        localStorage.setItem('nc_key', out.key);
      }
      localStorage.setItem('nc_code', out.code);
      ncSwitchTo(out.code, whose);
      /* The free trial starts with the account, and the server is who says so. */
      setTimeout(function () { try { window.ncGuardSync(); } catch (e) {} }, 0);
      return out;
    }).finally(function () { ncMaking = null; });
  }
  return ncMaking;
}
window.ncNeedAccount = ncNeedAccount;
function ncCreateAccount() { return ncNeedAccount(true); }

/* THE PARENT'S PIN. The server checks it and counts the wrong ones; nothing
   about it is kept in this browser. What comes back is a pass good for half an
   hour, which the page that asked holds in a variable and nowhere else, so it
   goes when the page does. Used by the Family Dashboard and the checkout. */
async function ncOldPinHash(pin) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('novaclip-salt-v1:' + pin));
  return [...new Uint8Array(b)].map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
}
function ncForgetOldPin() {
  try {
    ['nc_parent_pin_h', 'nc_parent_pin', 'nc_secq', 'nc_seca_h', 'nc_pin_lock', 'nc_buy_lock'].forEach(function (k) { localStorage.removeItem(k); });
    localStorage.setItem('nc_parent_set', '1');
  } catch (e) {}
}
async function ncParentApi(path, extra) {
  const a = await ncNeedAccount(true);
  return ncApi(path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ code: a.code, key: a.key }, extra || {})) });
}
async function ncParentPin(pin) {
  try {
    const r = await ncParentApi('/parent/pin/check', { pin: pin });
    ncForgetOldPin();
    return r.pass;
  } catch (e) {
    /* A PIN from before it was kept on the server. Being right about it here
       proves nothing to the server, so the emailed code comes first. */
    const old = localStorage.getItem('nc_parent_pin_h');
    if (!(e.body && e.body.nopin) || !old || old !== await ncOldPinHash(pin)) throw e;
    const m = new Error('That is your old PIN. PINs are kept on the server now, so confirm your email once to move it.');
    m.body = { oldpin: true };
    throw m;
  }
}
/* What to tell somebody whose PIN was not taken. */
function ncPinSays(e) {
  const b = (e && e.body) || {};
  if (lang() === 'id') {
    if (b.locked) return 'Terlalu banyak percobaan yang salah. Coba lagi dalam ' + (b.wait > 90 ? Math.ceil(b.wait / 60) + ' jam' : (b.wait || 15) + ' menit') + '. Orang tua tidak perlu menunggu: "Lupa PIN?" di Dasbor Keluarga mengirim kode lewat email yang langsung membukanya.';
    if (typeof b.left === 'number') return 'PIN salah. Sisa ' + b.left + ' percobaan.';
    if (b.oldpin) return 'Itu PIN lamamu. PIN sekarang disimpan di server kami, jadi konfirmasi emailmu sekali untuk memindahkannya.';
    if (b.nopin) return 'Belum ada PIN orang tua di akun ini.';
    if (!(e && e.status)) return 'PIN diperiksa secara online, dan servernya tidak bisa dihubungi. Periksa koneksi lalu coba lagi.';
  }
  if (b.locked) return 'Too many wrong tries. Try again in ' + (b.wait > 90 ? Math.ceil(b.wait / 60) + ' hours' : (b.wait || 15) + ' minutes') + '. A parent does not have to wait: "Forgot PIN?" on the Family Dashboard emails a code that opens it now.';
  if (typeof b.left === 'number') return 'Wrong PIN. ' + b.left + (b.left === 1 ? ' try' : ' tries') + ' left.';
  if (b.oldpin) return e.message;
  if (b.nopin) return 'No parent PIN is set on this account yet.';
  return (e && e.status) ? String(e.detail || e.message) : 'The PIN is checked online, and the server could not be reached. Check the connection and try again.';
}
/* Coins cost money, so a parent types the PIN first. */
async function ncBuyCoins(pack) {
  /* Through the same till as a plan: a ticket for this account, then the pay
     worker's checkout, and the coins arrive with the payment's own message. */
  const open = async (pass) => {
    await ncParentApi('/coins/checkout', { pack: pack, pass: pass });
    const t = await ncParentApi('/entitlement/ticket', { pass: pass });
    const r = await fetch('https://novaclip-pay.eskondori-pt.workers.dev/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ plan: pack }], currency: 'eur', ticket: t.ticket }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || !out.url) throw new Error(out.message || 'The payment service refused the request. Nothing was charged.');
    location.href = out.url;
  };
  try { return await open(); }
  catch (e) { if (!(e.body && e.body.needpin)) throw e; if (e.body.nopin) throw new Error('A parent has to set up the Family Dashboard first. Every purchase needs their PIN.'); }
  const pin = prompt('A parent needs to approve this. Family Dashboard PIN:');
  if (!pin) return;
  let pass;
  try { pass = await ncParentPin(pin.trim()); } catch (e) { throw new Error(ncPinSays(e)); }
  return open(pass);
}
window.ncBuyCoins = ncBuyCoins;
window.ncParentPin = ncParentPin; window.ncParentApi = ncParentApi; window.ncPinSays = ncPinSays; window.ncForgetOldPin = ncForgetOldPin;
window.ncParentSet = function () {
  try { return localStorage.getItem('nc_parent_set') === '1' || !!localStorage.getItem('nc_parent_pin_h'); } catch (e) { return false; }
};

/* WHOSE WORK IS IN THIS BROWSER.
   One design for a computer that more than one person uses.

   What a person leaves here is EVERYTHING this site stores, apart from a short
   list that belongs to the device (NC_DEVICE). Turned round on purpose: a list of
   personal things forgot the queue, the drafts and the schedule, and a key added
   next year is safe by itself.

   Signing out puts all of it aside under its owner (nc_was:<tag>:<key>) and
   signing in brings it back. Put aside and not deleted, because the footage of a
   project exists nowhere but here. What lives in IndexedDB (photos, queued posts,
   built pages, the background video) carries its owner's tag instead of moving.

   nc_data_of  the tag of the account whose things are out; none = nobody's name
   nc_person   changes when the PERSON does. Getting an account does not change
               it, signing out does. Every open tab remembers the one it started
               with, and stops being able to write into anybody else's things.
   nc_guest    accounts this browser made by itself, with their keys, so work done
               without signing in can always be opened again */
function ncOwnTag(code) { return ncSig(String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()); }
const NC_DEVICE = /^nc_(key|code|login|signed_out|key_next|data_of|person|guest|named|asked|moves|share_v|dead|was:.*|user_age|age_at|age_here|theme|skin|skin_bg|skin_bg_l|consent|currency|billcycle|pay_mode|editor_layout|editor_mode|text_style|webgl_verdict|fx_wide|fx_flip|fx_settings|fx_bars_until|fx_bars_taken|rail_off|float_geom|float_last|looks_fav|keys_seen|help_.*|export_safe|local_.*|ai_provider|mod_ai|server|dev|clock_off|owner|owner_tok|owner_ses|shield_id|kid_gate|st_lock|beacon_at|big_told|full_told|use_ms|used_ms|signup_.*|probe|scroll_at)$/;
/* Sent along with the person AND left where it is: how the page looks to whoever is here. */
const NC_STAYS = /^nc_(lang|lang_auto|genz|category|role)$/;
/* A sign-in to somewhere else is ended, not kept; and what is only looked up again. */
const NC_ENDS = /^nc_(yt|yt_at|google|ai_tok|push_sig|pro|parent_.*|day)$/;
function ncTheirs(k) { return NC_PROJECT_KEY.test(k) || (/^nc_/.test(k) && !NC_DEVICE.test(k)); }

/* THE STORE ITSELF, for the few functions below. Everybody else's reads and writes go
   past ncForeign first: see ncWatchProjectSaves. */
let ncRawOn = 0;
function ncRaw(fn) { ncRawOn++; try { return fn(); } finally { ncRawOn--; } }
const ncGet = (k) => ncRaw(() => localStorage.getItem(k)), ncDel = (k) => ncRaw(() => localStorage.removeItem(k));
const ncPut = (k, v) => ncRaw(() => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } });
const ncKeys = () => ncRaw(() => { const o = []; for (let i = 0; i < localStorage.length; i++) o.push(localStorage.key(i)); return o; });
const ncRead = (k, d) => { try { return JSON.parse(ncGet(k) || 'null') || d; } catch (e) { return d; } };

/* A FULL BROWSER. What is put aside can be written in half the room: two letters in the
   place of one. Used only when it does not fit the ordinary way. */
const NC_PACK = '\u4100nc';
function ncPack(v) {
  let s = '', out = NC_PACK;
  for (let i = 0; i < v.length; i++) { const c = v.charCodeAt(i); s += c < 127 ? v[i] : '\x7f' + c.toString(16).padStart(4, '0'); }
  if (s.length % 2) out += '1'; else out += '0';
  for (let i = 0; i < s.length; i += 2) out += String.fromCharCode(0x100 + s.charCodeAt(i) * 128 + (i + 1 < s.length ? s.charCodeAt(i + 1) : 0));
  return out;
}
function ncUnpack(v) {
  if (typeof v !== 'string' || v.indexOf(NC_PACK) !== 0) return v;
  const odd = v[NC_PACK.length] === '1', part = [];
  for (let i = NC_PACK.length + 1; i < v.length; i++) { const c = v.charCodeAt(i) - 0x100; part.push(String.fromCharCode(c >> 7, c & 127)); }
  let s = part.join(''); if (odd) s = s.slice(0, -1);
  return s.replace(/\x7f([0-9a-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
}
/* Makes room out of what is put aside, whoever's it is. Nothing is lost by it. */
function ncMakeRoom() {
  ncKeys().filter((k) => k.indexOf('nc_was:') === 0).map((k) => [k, ncGet(k)]).filter((x) => x[1] && x[1].length > 60 && x[1].indexOf(NC_PACK) !== 0)
    .sort((a, b) => b[1].length - a[1].length).forEach((x) => { const p = ncPack(x[1]); if (p.length < x[1].length) ncPut(x[0], p); });
}
window.ncMakeRoom = ncMakeRoom;

/* No room even for a sign-in. */
window.ncNoRoom = function () {
  const some = 'x'.repeat(1500); let ok = ncPut('nc_probe', some); if (!ok) { ncMakeRoom(); ok = ncPut('nc_probe', some); } ncDel('nc_probe');
  return ok ? '' : lang() === 'id' ? 'Penyimpanan browser ini penuh, jadi kamu belum bisa masuk di sini. Hapus proyek lama di editor, lalu coba lagi.'
    : 'This browser\u2019s storage is full, so you cannot sign in here yet. Delete an old project in the editor, then try again.';
};
/* What is put aside for `tag`, from what is out now. */
function ncPutAside(tag) {
  const late = [];
  ncKeys().filter(ncTheirs).forEach((k) => {
    const v = ncGet(k), to = 'nc_was:' + tag + ':' + k;
    if (v === null) return;
    if (!NC_STAYS.test(k)) ncDel(k);
    if (NC_ENDS.test(k)) return;
    const had = ncUnpack(ncGet(to)), put = had === null ? v : ncJoinVal(k, v, had, false);
    if (!ncPut(to, put)) late.push([to, put]);
  });
  if (!late.length) return;
  /* never back in the open, where the next person would get it */
  ncMakeRoom();
  late.sort((a, b) => a[1].length - b[1].length).forEach((x) => { const p = ncPack(x[1]); if (!ncPut(x[0], p.length < x[1].length ? p : x[1])) console.warn('no room to put aside', x[0]); });
}
/* Two copies of one thing. `theirs` says which one is right where only one can be. */
function ncJoinVal(k, mine, old, theirs) {
  const no = (v) => v === null || v === undefined || /^\s*(|\[\]|\{\}|null|0|"")\s*$/.test(String(v));
  if (no(mine)) return old; if (no(old) || mine === old) return mine;
  const win = theirs ? old : mine, lose = theirs ? mine : old;
  if (/^nc_(flap_best|aim_best|st_used|st_seen|typing_best|typing_fair|focus_done|news_seen)$/.test(k) && +mine >= 0 && +old >= 0) return String(Math.max(+mine, +old));
  if (k === 'nc_reaction_best') return String(Math.min(+mine || 1e9, +old || 1e9));
  let a, b; try { a = JSON.parse(win); b = JSON.parse(lose); } catch (e) { return win; }
  const both = (x, y) => x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y);
  if (!both(a, b)) return win;
  if (k.indexOf('novaclip_project:') === 0) return (+b.at || 0) > (+a.at || 0) ? lose : win;
  if (k === 'novaclip_projects') {
    const by = {}; b.concat(a).forEach((r) => { if (r && r.id && !(by[r.id] && !by[r.id].away && r.away) && (!by[r.id] || by[r.id].away || (+r.at || 0) >= (+by[r.id].at || 0))) by[r.id] = r; });
    return JSON.stringify(Object.values(by).sort((x, y) => (+y.at || 0) - (+x.at || 0)));
  }
  if (k === 'nc_history') {
    for (const s in b) { const has = new Set((a[s] || []).map((x) => JSON.stringify(x))); a[s] = (a[s] || []).concat((b[s] || []).filter((x) => !has.has(JSON.stringify(x)))).sort((x, y) => (x[2] || 0) - (y[2] || 0)); }
    return JSON.stringify(a);
  }
  if (k === 'nc_st_log') { for (const d in b) a[d] = a[d] ? { ms: (a[d].ms || 0) + (b[d].ms || 0), breaks: (a[d].breaks || 0) + (b[d].breaks || 0) } : b[d]; return JSON.stringify(a); }
  if (k === 'nc_streak') return JSON.stringify(Object.assign({}, a, { best: Math.max(+a.best || 0, +b.best || 0), paid: String(a.paid || '') > String(b.paid || '') ? a.paid : b.paid || '' }));
  if (Array.isArray(a)) return ncMergeSet(k, win, lose) || win;
  /* maps of separate things; a draft or a setting is one thing and is not mixed */
  if (/^nc_(xpost|video_marks|proj_gone|proj_sent|timelines|key_at|unlocked|earn_log|media_credits|life_owned|tv_up|studio_drafts)$/.test(k)) return JSON.stringify(Object.assign({}, b, a));
  return win;
}
/* What is being typed, one box to a key: { v, of, at }. `of` is whose it is, and moves along. */
const NC_TYPED = /^nc_draft_/;
function ncTypedOf(v, from, to) { try { const d = JSON.parse(v); if (d && (d.of || '') === from) { d.of = to; return JSON.stringify(d); } } catch (e) {} return v; }
const NC_AGE = /^nc_(user_age|age_at)$/;
const NC_PTS = ['nc_points', 'nc_points_lifetime', 'nc_points_spent', 'nc_skills', 'nc_pts_by'];
function ncPtsLines(get, d) {
  let by = {}, sk = {}; try { by = JSON.parse(get('nc_pts_by') || '{}') || {}; } catch (e) {} try { sk = JSON.parse(get('nc_skills') || '{}') || {}; } catch (e) {}
  const p = ncInt(get('nc_points')), life = Math.max(ncInt(get('nc_points_lifetime')), p), s = get('nc_points_spent');
  ncByLift(by, Object.keys(by).length ? d : '0', { e: life, s: s === null || s === undefined ? life - p : ncInt(s), k: sk });
  return by;
}
/* Brings `tag`'s things out again. What is here already is kept, joined to it. `apart`:
   the points here were earned by the same person in another account, so they are added. */
function ncBringBack(tag, theirs, apart) {
  const pre = 'nc_was:' + tag + ':', keys = ncKeys().filter((k) => k.indexOf(pre) === 0 && !NC_AGE.test(k.slice(pre.length))), was = {};
  let left = 0; const newer = [];
  keys.forEach((k) => { was[k.slice(pre.length)] = ncUnpack(ncGet(k)); });
  const mine = NC_PTS.some((k) => k !== 'nc_skills' ? ncInt(ncGet(k)) || (k === 'nc_pts_by' && ncGet(k)) : Object.keys(ncRead(k, {})).length);
  if (apart && mine) {
    const t = ncBySum(ncPtsLines(ncGet, 'x')), by = {};
    ncByLift(by, 'g' + Math.random().toString(36).slice(2, 9), t);
    ncPut('nc_pts_by', ncByText(by)); ncPut('nc_pts_apart', '1');
  }
  if (NC_PTS.some((k) => was[k] !== undefined)) {
    const dev = ncDev(), by = mine ? ncPtsLines(ncGet, dev) : {}, theirBy = ncPtsLines((k) => was[k] === undefined ? null : was[k], dev);
    for (const d in theirBy) { const a = by[d] || { e: 0, s: 0, k: {} }, b = theirBy[d], k = Object.assign({}, a.k); for (const id in b.k || {}) k[id] = Math.max(ncInt(k[id]), ncInt(b.k[id])); by[d] = { e: Math.max(ncInt(a.e), ncInt(b.e)), s: Math.max(ncInt(a.s), ncInt(b.s)), k: k }; }
    const t = ncBySum(by), s = Math.min(t.e, t.s), put = { nc_pts_by: ncByText(by), nc_points_lifetime: t.e, nc_points_spent: s, nc_points: t.e - s, nc_skills: JSON.stringify(t.k) };
    if (NC_PTS.every((k) => ncPut(k, String(put[k])))) NC_PTS.forEach((k) => { if (was[k] !== undefined) { ncDel(pre + k); delete was[k]; } }); else NC_PTS.forEach((k) => delete was[k]);
  } else if (apart && mine) { const t = ncBySum(ncRead('nc_pts_by', {})); ncPut('nc_points_lifetime', String(t.e)); ncPut('nc_points_spent', String(Math.min(t.e, t.s))); ncPut('nc_points', String(Math.max(0, t.e - t.s))); }
  /* the small things first, so one big project does not keep the rest out */
  Object.keys(was).sort((a, b) => was[a].length - was[b].length).forEach((k) => {
    const packed = ncGet(pre + k); let out = NC_STAYS.test(k) && theirs ? was[k] : ncJoinVal(k, ncGet(k), was[k], theirs);
    if (NC_TYPED.test(k)) out = ncTypedOf(out, tag, ncGet('nc_data_of') || '');
    ncDel(pre + k);
    /* put together out of two: neither copy on another device is as new */
    if (out !== was[k] && NC_SYNC_KEYS.indexOf(k) >= 0) newer.push(k);
    if (ncPut(k, out)) return;
    ncMakeRoom();
    if (!ncPut(k, out)) { ncPut(pre + k, packed); left++; }                 /* no room: it waits, and is tried again on the next page */
  });
  if (newer.length) { const at = ncRead('nc_key_at', {}); newer.forEach((k) => { at[k] = Math.max(Date.now(), (+at[k] || 0) + 1); }); ncPut('nc_key_at', JSON.stringify(at)); }
  if (left) ncFullSay(left);
  return keys.length;
}
function ncFullSay(n) {
  const day = new Date().toISOString().slice(0, 10);
  if (ncGet('nc_full_told') === day) return; ncPut('nc_full_told', day);
  setTimeout(function () { try { toast(lang() === 'id' ? 'Penyimpanan browser ini penuh. ' + n + ' hal milikmu belum bisa ditampilkan di perangkat ini. Tidak ada yang hilang: hapus proyek lama, lalu muat ulang.'
    : 'This browser\u2019s storage is full. ' + n + (n === 1 ? ' thing' : ' things') + ' of yours could not be copied to this device. Nothing is lost: delete an old project, then reload.'); } catch (e) {} }, 1200);
}

/* WHOSE TAB IS THIS. */
let ncMe = null, ncToldOther = false;
function ncNewPerson() { const p = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); ncPut('nc_person', p); return p; }
function ncTabStart() {
  let p = ncGet('nc_person'); if (!p) p = ncNewPerson();
  ncMe = { person: p, of: ncGet('nc_data_of') || '' };
  /* A tab that slept while somebody else signed in: what was in it is not theirs. */
  try { const s = sessionStorage.getItem('nc_ses_of'); if (s && s !== p) ncEndPasses(); sessionStorage.setItem('nc_ses_of', p); } catch (e) {}
}
/* True when the browser is somebody else's now than when this page opened. */
function ncForeign() {
  if (!ncMe || ncRawOn) return false;
  const p = ncGet('nc_person'), of = ncGet('nc_data_of') || '';
  if (!p) { ncPut('nc_person', ncMe.person); return false; }                  /* the site's data was wiped; the work goes on */
  if (p === ncMe.person) { ncMe.of = of; return false; }
  return !(of && of === ncMe.of);
}
window.ncForeign = ncForeign;
/* The name on whatever this page keeps in IndexedDB. */
window.ncMyTag = function () { return ncForeign() ? ncMe.of || 'guest' : ncGet('nc_data_of') || ''; };
/* Where a write from this tab goes. '' = nowhere: that account was deleted. */
function ncWhere(k) {
  if (!ncForeign() || !ncTheirs(k)) return k;
  if (ncRead('nc_dead', []).indexOf(ncMe.person) >= 0) return '';
  return 'nc_was:' + (ncMe.of || 'guest') + ':' + k;
}
/* THE PASSES OF THIS TAB. A sign-in to YouTube, and words on their way from one page to the next. */
const NC_SES = ['nc_yt_up', 'nc_yt_t', 'nc_yt_ask', 'nc_yt_way', 'nc_publish_about', 'nc_publish_script', 'nc_trend_seed', 'nc_trend_niche', 'nc_seed_for', 'nc_shape_seed', 'nc_thumb_text', 'nc_gate_ok', 'nc_after_signin', 'nc_paid_here', 'nc_pulled_at', 'ncphoto_tab', 'nc_tv_draft'];
function ncEndPasses() {
  try {
    ['nc_yt_up', 'nc_yt_t'].forEach((k) => { let v = null; try { v = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) {} if (v && v.t) ncYtRevoke(v.t); });
    if (window.ncDraftDone) window.ncDraftDone();                             /* and the boxes stop writing */
    Object.keys(sessionStorage).forEach((k) => { if (NC_SES.indexOf(k) >= 0 || NC_TYPED.test(k)) sessionStorage.removeItem(k); });
  } catch (e) {}
}
window.ncEndPasses = ncEndPasses;
/* Another tab signed out, or somebody in. This page saves what it has (it goes to its own
   owner) and closes. */
function ncOther() {
  if (ncToldOther || !ncForeign()) return;
  ncToldOther = true;
  ncEndPasses(); try { sessionStorage.removeItem('nc_ses_of'); } catch (e) {}
  try { window.dispatchEvent(new Event('nc-other-person')); } catch (e) {}
  if (window !== window.top || !document.body) return;                       /* the page around it says so */
  const id = lang() === 'id', el = document.createElement('div');
  el.id = 'ncother'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ncothert');
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483190;display:flex;overflow:auto;padding:20px;background:rgba(4,8,16,.9);color:#EAF2FF;font:15px/1.55 system-ui,sans-serif';
  el.innerHTML = '<div style="margin:auto;max-width:400px;background:#11151f;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:22px">' +
    '<h2 id="ncothert" style="margin:0 0 8px;font-size:1.2rem;color:#EAF2FF">' + (id ? 'Akun di browser ini sudah berganti' : 'The account in this browser has changed') + '</h2>' +
    '<p style="margin:0 0 14px;color:#C5D0E6">' + (id ? 'Ada yang keluar atau masuk di tab lain. Yang kamu buat di halaman ini disimpan bersama akunmu dan kembali saat kamu masuk lagi.'
      : 'Somebody signed out or signed in in another tab. What you made on this page is kept with your account and comes back when you sign in again.') + '</p>' +
    '<button type="button" id="ncotherok" style="width:100%;min-height:44px;border:0;border-radius:12px;background:#00F0FF;color:#04121a;font:700 15px system-ui;cursor:pointer">' + (id ? 'Muat ulang halaman ini' : 'Reload this page') + '</button></div>';
  document.body.appendChild(el);
  const ok = document.getElementById('ncotherok'); ok.onclick = function () { location.reload(); }; ok.focus();
}
window.addEventListener('storage', function (e) { if (e.key === 'nc_person' || e.key === 'nc_data_of' || e.key === null) ncOther(); });
window.addEventListener('pageshow', function (e) { if (e.persisted) ncOther(); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) ncOther(); });

/* WHAT LIVES IN INDEXEDDB CHANGES ITS NAME TAG. Written down first and done after, so a
   page that closes half way is finished by the next one. */
function ncOwnMove(from, to) {
  if (from === to) return;
  const m = ncRead('nc_moves', []); m.push([from, to]); ncPut('nc_moves', JSON.stringify(m.slice(-20))); ncOwnRun();
  if (to === null) return;
  ncKeys().filter((k) => NC_TYPED.test(k)).forEach((k) => ncPut(k, ncTypedOf(ncGet(k), from, to)));
  try { Object.keys(sessionStorage).filter((k) => NC_TYPED.test(k)).forEach((k) => sessionStorage.setItem(k, ncTypedOf(sessionStorage.getItem(k), from, to))); } catch (e) {}
}
function ncBase(name, store, mode, fn) {
  return new Promise(function (ok) {
    let r; try { r = indexedDB.open(name); } catch (e) { return ok(null); }
    r.onupgradeneeded = function () { r.transaction.abort(); };                /* it was never there: do not make it */
    r.onerror = r.onblocked = function () { ok(null); };
    r.onsuccess = function () {
      const db = r.result;
      if (!db.objectStoreNames.contains(store)) { db.close(); return ok(null); }
      try { const t = db.transaction(store, mode), out = fn(t.objectStore(store)); t.oncomplete = function () { db.close(); ok(out || true); }; t.onerror = t.onabort = function () { db.close(); ok(null); }; } catch (e) { db.close(); ok(null); }
    };
  });
}
/* Every row of one store: fn(row, key, cursor, store). */
const ncEach = (s, fn) => { s.openCursor().onsuccess = function (e) { const c = e.target.result; if (!c) return; fn(c.value, c.key, c, s); c.continue(); }; };
/* to === null: gone for good */
function ncOwnOne(from, to) {
  const rows = (v, k, c) => { if (v && (v.of || '') === from) { if (to === null) c.delete(); else { v.of = to; c.update(v); } } };
  return Promise.all([
    ncBase('ncphoto', 'docs', 'readwrite', (s) => ncEach(s, (v, k, c) => { const pre = 'doc:' + from; if (k !== pre && String(k).indexOf(pre + '|') !== 0) return; if (to !== null) s.put(v, 'doc:' + to + String(k).slice(pre.length)); c.delete(); })),
    ncBase('nc_post', 'posts', 'readwrite', (s) => ncEach(s, rows)),
    ncBase('nc_coder', 'pages', 'readwrite', (s) => ncEach(s, rows)),
    ncBase('novaclip', 'bg', 'readwrite', (s) => { const at = (t) => 'video' + (t ? ':' + t : ''); s.get(at(from)).onsuccess = function (e) { const v = e.target.result; if (!v) return; if (to !== null) s.put(v, at(to)); s.delete(at(from)); }; })
  ]);
}
let ncOwning = Promise.resolve();
function ncOwnRun() {
  ncOwning = ncOneAtATime('nc-moves', async function () {
    for (let n = 0; n < 40; n++) {
      const m = ncRead('nc_moves', [])[0]; if (!m) return;
      await ncOwnOne(m[0], m[1]);
      ncPut('nc_moves', JSON.stringify(ncRead('nc_moves', []).slice(1)));
    }
  }).catch(function () {});
  return ncOwning;
}
/* For the pages that keep things there: answers when every row has its right name on it. */
window.ncOwned = function () { return ncOwning; };
/* On their way between two pages: not anybody's any more. */
function ncDropHandoffs() { ['clip', 'tray'].forEach((s) => ncBase('novaclip-handoff', s, 'readwrite', (x) => { x.clear(); })); }

/* THE AGE IS THE ACCOUNT'S, or this browser's while nobody is signed in. Under 13 stays
   on the browser whoever signs in or out. */
function ncAgeAside(was) {
  const a = ncGet('nc_user_age'), at = ncGet('nc_age_at'), kid = a !== null && ncInt(a) < 13;
  if (kid || a === null) return;
  if (was) { ncPut('nc_was:' + was + ':nc_user_age', a); if (at) ncPut('nc_was:' + was + ':nc_age_at', at); }
  else { ncPut('nc_age_here', JSON.stringify([a, at || ''])); }
}
function ncAgeBack(next) {
  const now = ncGet('nc_user_age'); if (now !== null && ncInt(now) < 13) return;
  const own = next ? 'nc_was:' + next + ':' : '', a = own ? ncGet(own + 'nc_user_age') : null;
  const set = (v, at) => { ncPut('nc_user_age', String(v)); if (at) ncPut('nc_age_at', String(at)); else ncDel('nc_age_at'); };
  if (a !== null) { set(a, ncGet(own + 'nc_age_at')); ncDel(own + 'nc_user_age'); ncDel(own + 'nc_age_at'); }
  else { const h = ncRead('nc_age_here', null); if (h && ncInt(h[0])) set(h[0], h[1]); }
}

/* DOES THE ACCOUNT THAT IS HERE HAVE A WAY BACK IN: a username, or a recovery code that was
   shown or used here. One without is an account this browser made by itself, and the person
   who worked in it may be anybody. */
function ncHasName(tag) {
  if (!tag) return false;
  if (ncRead('nc_named', []).indexOf(tag) >= 0) return true;
  return tag === (ncGet('nc_data_of') || '') && !!(ncGet('nc_login') || ncGet('nc_username'));
}
function ncNamed(tag) { if (!tag) return; const l = ncRead('nc_named', []); if (l.indexOf(tag) < 0) { l.push(tag); ncPut('nc_named', JSON.stringify(l.slice(-40))); } }

/* `whose`: what the person said about work here that is in no named account.
   'join' it is theirs, 'aside' it is not. Without an answer nothing is given away,
   except to an account made here and now, by whoever is here ('new'). */
function ncSwitchTo(code, whose) {
  try {
    const next = code ? ncOwnTag(code) : '', was = ncGet('nc_data_of') || '';
    if (next && next === was) return;
    ncStamping = false;
    const key = ncGet('nc_key'), oldCode = ncGet('nc_code'), loose = !ncHasName(was), guests = ncRead('nc_guest', []);
    if (was && !loose) ncNamed(was);
    const same = next && loose && (whose === 'join' || (!was && whose !== 'aside'));
    if (same) {
      /* the same person: nothing moves, only the name on it */
      if (!was) ncAgeAside('');
      if (was && key && ncOwnTag(oldCode) === was) { guests.push({ of: was, key: key, code: oldCode, joined: 1 }); ncPut('nc_guest', JSON.stringify(guests.slice(-12))); }
      if (was) { ncDel('nc_merged_of'); ncDel('nc_push_sig'); ncDel('nc_ai_tok'); ncDel('nc_pro'); }
      ncPut('nc_data_of', next); if (ncMe) ncMe.of = next;
      ncOwnMove(was, next);
      ncBringBack(next, true, whose === 'join');
      ncAgeBack(next);
    } else if (whose === 'fresh' && was) {
      /* Locked out of the old account: the projects come along, everything else waits for it. */
      const take = ncKeys().filter((k) => NC_PROJECT_KEY.test(k) || k === 'nc_timelines').map((k) => [k, ncGet(k)]);
      ncAgeAside(was); ncPutAside(was);
      take.forEach((x) => { if (!ncPut(x[0], x[1])) { ncMakeRoom(); ncPut(x[0], x[1]); } });
      ncPut('nc_data_of', next); if (ncMe) ncMe.of = next;
      ncBringBack(next, true);
    } else {
      const aside = was || 'guest', any = was || ncKeys().some(ncTheirs);
      if (any) { ncAgeAside(was); ncPutAside(aside); }
      if (!was) ncOwnMove('', 'guest');
      if (loose && any && (next || was)) { const held = was && ncOwnTag(oldCode) === was; guests.push(was ? { of: was, key: held && key || '', code: held && oldCode || '' } : { of: 'guest' }); ncPut('nc_guest', JSON.stringify(guests.slice(-12))); }
      ncEndPasses(); ncDropHandoffs();
      const p = ncNewPerson(); if (ncMe) ncMe.person = p; try { sessionStorage.setItem('nc_ses_of', p); } catch (e) {}
      if (next) { ncPut('nc_data_of', next); if (ncMe) ncMe.of = next; ncBringBack(next, true); ncAgeBack(next); }
      else { ncDel('nc_data_of'); if (ncMe) ncMe.of = ''; ncAgeBack(''); }
    }
    try { sessionStorage.removeItem('nc_pulled_at'); } catch (e) {}
    try { window.ncPaintBgVideo(); } catch (e) {}
  } catch (e) { console.warn('changing accounts:', e); } finally { ncStamping = true; }
}
window.ncSwitchTo = ncSwitchTo;
/* After "Sign out": whoever worked here without signing in has their things back. */
function ncGuestBack(left) {
  try {
    const all = ncRead('nc_guest', []), i = all.map((g) => !g.joined && (!left || g.of !== left)).lastIndexOf(true), g = all[i];
    if (!g || ncGet('nc_data_of') || ncGet('nc_key')) return false;
    all.splice(i, 1); ncPut('nc_guest', JSON.stringify(all));
    ncStamping = false;
    if (g.key) { ncPut('nc_key', g.key); ncPut('nc_code', g.code || ''); ncPut('nc_data_of', g.of); if (ncMe) ncMe.of = g.of; }
    else ncOwnMove(g.of, '');
    ncBringBack(g.of, true); ncAgeBack(g.of);
    return true;
  } catch (e) { return false; } finally { ncStamping = true; }
}
window.ncGuestBack = ncGuestBack;

/* WHAT IS HERE THAT IS IN NO NAMED ACCOUNT. */
async function ncWork(tag) {
  const get = (k) => tag === null ? ncGet(k) : ncUnpack(ncGet('nc_was:' + tag + ':' + k));
  const n = (k) => { try { const v = JSON.parse(get(k) || 'null'); return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.values(v).reduce((s, x) => s + (Array.isArray(x) ? x.length : 1), 0) : 0; } catch (e) { return 0; } };
  const said = (x) => typeof x === 'string' ? !!x.trim() : !!x && typeof x === 'object' && Object.values(x).some(said);
  const pre = tag === null ? '' : 'nc_was:' + tag + ':';
  const typed = ncKeys().filter((k) => k.indexOf(pre) === 0 && NC_TYPED.test(k.slice(pre.length))).filter((k) => { try { return said(JSON.parse(ncUnpack(ncGet(k))).v); } catch (e) { return false; } }).length;
  let half = 0; try { half = Object.values(JSON.parse(get('nc_studio_drafts') || '{}') || {}).filter(said).length; } catch (e) {}
  const w = { projects: n('novaclip_projects'), points: ncInt(get('nc_points')), ideas: n('nc_ideas'), chats: n('nc_history'), notes: n('nc_study_goals') + half + typed + n('nc_queue'), photos: 0, posts: 0 };
  const own = tag === null ? ncGet('nc_data_of') || '' : tag;
  await ncOwning;
  await Promise.all([ncBase('ncphoto', 'docs', 'readonly', (s) => ncEach(s, (v, k) => { if ((k === 'doc:' + own || String(k).indexOf('doc:' + own + '|') === 0) && v && v.layers) w.photos++; })),
    ncBase('nc_post', 'posts', 'readonly', (s) => ncEach(s, (v) => { if ((v.of || '') === own) w.posts++; }))]);
  const id = lang() === 'id', one = { projects: ['project', 'projects', 'proyek'], points: ['point', 'points', 'poin'], ideas: ['idea', 'ideas', 'ide'], chats: ['question to the AI', 'questions to the AI', 'pertanyaan ke AI'], notes: ['note', 'notes', 'catatan'], photos: ['photo', 'photos', 'foto'], posts: ['queued post', 'queued posts', 'postingan antre'] };
  w.text = Object.keys(one).filter((k) => w[k]).map((k) => w[k] + ' ' + (id ? one[k][2] : one[k][w[k] === 1 ? 0 : 1])).join(', ');
  return w;
}
function ncAskYes(o) {
  return new Promise(function (done) {
    if (!document.body) return done(false);
    const el = document.createElement('div');
    el.id = 'ncwhose'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ncwhoset');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483100;display:flex;overflow:auto;padding:20px;background:rgba(4,8,16,.82);color:#EAF2FF;font:15px/1.55 system-ui,sans-serif';
    el.innerHTML = '<div style="margin:auto;width:100%;max-width:420px;background:#11151f;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:22px">' +
      '<h2 id="ncwhoset" style="margin:0 0 8px;font-size:1.2rem;color:#EAF2FF"></h2><p style="margin:0 0 16px;color:#C5D0E6"></p>' +
      '<button type="button" data-a="1" style="width:100%;min-height:44px;border:0;border-radius:12px;background:#00F0FF;color:#04121a;font:700 15px system-ui;cursor:pointer"></button>' +
      '<button type="button" data-a="0" style="width:100%;min-height:44px;margin-top:10px;border:1px solid rgba(255,255,255,.3);border-radius:12px;background:transparent;color:#EAF2FF;font:600 15px system-ui;cursor:pointer"></button></div>';
    const b = el.querySelectorAll('button'); el.querySelector('h2').textContent = o.t; el.querySelector('p').textContent = o.p; b[0].textContent = o.yes; b[1].textContent = o.no;
    b.forEach((x) => { x.onclick = function () { el.remove(); done(x.dataset.a === '1'); }; });
    el.addEventListener('keydown', function (e) { if (e.key !== 'Tab') return; e.preventDefault(); (document.activeElement === b[0] ? b[1] : b[0]).focus(); });
    document.body.appendChild(el); b[0].focus();
  });
}
/* ASKED ONCE, WHEN SOMEBODY SIGNS IN: the page cannot know whether whoever worked here
   without an account is the one signing in. '' when there is nothing to ask. */
window.ncWhoseWork = async function (code) {
  const was = ncGet('nc_data_of') || '';
  if ((code && ncOwnTag(code) === was) || ncHasName(was)) return '';
  const w = await ncWork(null);
  if (!w.text) return was ? 'aside' : '';
  const id = lang() === 'id';
  return (await ncAskYes(id
    ? { t: 'Ada pekerjaan di perangkat ini yang belum masuk akun mana pun', p: w.text + '. Apakah ini milikmu? Kalau ya, semuanya digabungkan ke akunmu. Kalau bukan, semuanya disimpan terpisah untuk pemiliknya.', yes: 'Ya, ini milikku', no: 'Bukan punyaku' }
    : { t: 'There is work on this device that is not in an account', p: w.text + '. Is it yours? If it is, it joins your account. If not, it is put aside for whoever made it.', yes: 'Yes, it is mine', no: 'No, not mine' })) ? 'join' : 'aside';
};
/* WHERE IT ALREADY WENT WRONG. Until this was written, work done before signing in was put
   aside under an account nobody can open. Offered once. */
async function ncOldWork() {
  if (!ncGet('nc_login') || !ncGet('nc_data_of') || ncForeign() || document.getElementById('ncwhose') || (window.ncWalled && ncWalled())) return;
  const own = ncGet('nc_data_of'), asked = ncRead('nc_asked', []), guests = ncRead('nc_guest', []).map((g) => g.of), sets = {};
  ncKeys().forEach((k) => { const m = /^nc_was:([^:]+):(.+)$/.exec(k); if (m) (sets[m[1]] = sets[m[1]] || {})[m[2]] = 1; });
  for (const tag in sets) {
    if (tag === own || tag === 'guest' || asked.indexOf(tag) >= 0 || guests.indexOf(tag) >= 0 || ncHasName(tag) || sets[tag].nc_username) continue;
    const w = await ncWork(tag); if (!w.text) continue;
    const id = lang() === 'id', yes = await ncAskYes(id
      ? { t: 'Ada pekerjaan di perangkat ini dari sebelum kamu masuk', p: w.text + '. Mau dikembalikan? Kalau ini bukan milikmu, semuanya tetap disimpan terpisah.', yes: 'Ya, kembalikan', no: 'Bukan punyaku' }
      : { t: 'There is work on this device from before you signed in', p: w.text + '. Bring it back? If it is not yours, it stays put aside.', yes: 'Yes, bring it back', no: 'No, not mine' });
    asked.push(tag); ncPut('nc_asked', JSON.stringify(asked.slice(-40)));
    if (yes) { ncStamping = false; try { ncOwnMove(tag, own); ncBringBackApart(tag); } finally { ncStamping = true; } location.reload(); return; }
    const g = ncRead('nc_guest', []); g.unshift({ of: tag }); ncPut('nc_guest', JSON.stringify(g.slice(-12)));
  }
}
/* The set put aside under `tag` was earned apart from what is here: its points are added. */
function ncBringBackApart(tag) {
  const pre = 'nc_was:' + tag + ':', get = (k) => ncUnpack(ncGet(pre + k)), t = ncBySum(ncPtsLines(get, 'x')), by = {};
  if (t.e || t.s || Object.keys(t.k).length) ncByLift(by, 'g' + Math.random().toString(36).slice(2, 9), t);
  NC_PTS.forEach((k) => ncDel(pre + k));
  if (Object.keys(by).length) { const sum = ncBySum(by); ncPut(pre + 'nc_pts_by', ncByText(by)); ncPut(pre + 'nc_points_lifetime', String(sum.e)); ncPut(pre + 'nc_points_spent', String(sum.s)); ncPut(pre + 'nc_points', String(Math.max(0, sum.e - sum.s))); ncPut(pre + 'nc_skills', JSON.stringify(sum.k)); }
  ['nc_merged_of', 'nc_key_at', 'nc_rules', 'nc_person', 'nc_push_sig'].forEach((k) => ncDel(pre + k));
  ncBringBack(tag, false);
}
/* At the start of every page: this tab's owner, and whatever still waits for them. */
function ncShareBoot() {
  try {
    ncTabStart();
    const own = ncGet('nc_data_of') || '';
    if (!ncGet('nc_share_v')) {                                                   /* once, for what was kept before there were owners */
      if (ncPut('nc_share_v', '1') && own) { const others = ncKeys().some((k) => k.indexOf('nc_was:') === 0 && k.indexOf('nc_was:' + own + ':') !== 0); ncOwnMove('', others ? 'guest' : own); if (others) ncOwnMove('guest', own); }
    } else if (ncRead('nc_moves', []).length) ncOwnRun();
    if (own && ncKeys().some((k) => k.indexOf('nc_was:' + own + ':') === 0)) { ncStamping = false; try { ncBringBack(own, false); } finally { ncStamping = true; } }
  } catch (e) { console.warn('start of a shared browser:', e); }
}
/* Everything of the account that is here, for good. `keep`: the projects stay, on this device only. */
window.ncForgetAccount = function (keep) {
  const own = ncGet('nc_data_of') || '', person = ncGet('nc_person');
  ncStamping = false;
  try {
    const dead = ncRead('nc_dead', []); if (person) { dead.push(person); ncPut('nc_dead', JSON.stringify(dead.slice(-10))); }
    const mine = keep ? ncRead('novaclip_projects', []).map((p) => p && p.id).filter(Boolean) : [];
    ncEndPasses(); ncDropHandoffs();
    ncKeys().forEach((k) => {
      if (k.indexOf('nc_was:' + own + ':') === 0 && own) return ncDel(k);
      if (!ncTheirs(k) || NC_STAYS.test(k) || (keep && (NC_PROJECT_KEY.test(k) || k === 'nc_timelines'))) return;
      ncDel(k);
    });
    if (mine.length) ncPut('nc_no_sync', JSON.stringify(mine));
    ['nc_key', 'nc_code', 'nc_login', 'nc_signed_out', 'nc_key_next', 'nc_data_of'].forEach(ncDel);
    const p = ncNewPerson(); if (ncMe) { ncMe.person = p; ncMe.of = ''; }
    return ncOneAtATime('nc-moves', function () { return ncOwnOne(own, null); }).catch(function () {});
  } finally { ncStamping = true; }
};
/* The files of every project there is, whoever's: null when one cannot be read. */
window.ncAllProjects = function () {
  const out = [];
  try { ncKeys().forEach((k) => { if (/(^|:)novaclip_project(:[^:]+)?$/.test(k)) { const v = JSON.parse(ncUnpack(ncGet(k)) || 'null'); if (v) out.push(v); } }); return out; } catch (e) { return null; }
};

/* THE PARENT'S RULES DO NOT LEAVE WITH THE SIGN OUT BUTTON. They belong to the
   account, so signing out took the locks, the daily limit and the quiet hours
   off this device, and one press was enough. Where there are any, a parent
   agrees first. Resolves to false when nobody did. (Clearing the browser does
   the same, and no page can prevent that.) */
function ncRulesHold() {
  let r = null;
  try { r = JSON.parse(localStorage.getItem('nc_rules') || 'null'); } catch (e) {}
  if (!r) r = window.ncRulesNow ? ncRulesNow() : null;
  return !!(r && (r.dailyMinutes > 0 || (r.quietFrom !== null && r.quietFrom !== undefined) || Object.keys(r.locks || {}).some(function (k) { return r.locks[k]; })));
}
window.ncMayLeave = async function (next) {
  if (!ncRulesHold() || !ncKey()) return true;
  /* the same account again takes nothing off */
  if (next && ncOwnTag(next) === ncOwnTag(ncCode() || '')) return true;
  const pin = prompt('A parent set rules on this account, and leaving it takes them off this device, so a parent has to agree. Family Dashboard PIN:');
  if (!pin) return false;
  try { await ncParentPin(pin.trim()); } catch (e) {
    if (e.body && e.body.nopin) return true;          /* no PIN on the account: nobody to ask */
    throw new Error(ncPinSays(e));
  }
  return true;
};

/* Signing in with a recovery code, NOVA- and sixteen characters. */
async function ncSignIn(recovery) {
  const out = await ncApi('/account/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recovery: String(recovery || '') }) });
  if (out.code && !(await ncMayLeave(out.code))) throw new Error('A parent has to agree first, so nothing was changed.');
  const whose = out.code ? await ncWhoseWork(out.code) : '';
  if (out.code) { ncSwitchTo(out.code, whose); ncNamed(ncOwnTag(out.code)); }
  localStorage.setItem('nc_key', out.key);
  if (out.code) localStorage.setItem('nc_code', out.code);
  try { ['nc_push_sig', 'nc_ai_tok', 'nc_signed_out', 'nc_key_next', 'nc_login'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
  return out;
}

/* A new recovery code. The server keeps only its hash, so it can be shown
   once and never looked up again; asking for another ends this one. */
/* Whether the server kept the code before. One from before this did not, and to it a second
   call is a wish for yet another code. */
let ncCodeHeld = false;
function ncNewRecovery() {
  return ncNeedAccount().then(function (a) {
    return ncApi('/account/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: a.code, key: a.key, hold: true }) });
  }).then(function (r) { ncNamed(ncGet('nc_data_of')); ncCodeHeld = r.held === true; return r.recovery; });
}
window.ncNewRecovery = ncNewRecovery;

/* THE KEY HAS TO BE CHANGED — /account/state says so when this account's old
   code was shown to other people. The new key is chosen here and written down
   BEFORE it is sent, so a reply lost on a bad connection does not lock
   anybody out: the next page finds the old key refused and tries this one. */
/* The username that was signed in with HERE. nc_username is a name to show, and it
   travels between devices, so it may be one from before there was a password. */
function ncLoginName() { try { return localStorage.getItem('nc_login') || localStorage.getItem('nc_username') || ''; } catch (e) { return ''; } }
/* The change under way: which key it replaces, and with what. */
function ncPendingKey() {
  try {
    const v = localStorage.getItem('nc_key_next') || '';
    if (/^[a-z0-9]{32}$/.test(v)) return { old: ncKey(), next: v };      /* written by an older copy of this page */
    const p = v ? JSON.parse(v) : null;
    return p && p.old && p.next ? p : null;
  } catch (e) { return null; }
}
/* `told` is the key the server said to change. In a second tab, waiting its
   turn, that one is gone already and there is nothing left to do. */
function ncRotateKey(told) {
  return ncOneAtATime('nc-key', async function () {
    const key = ncKey(), code = ncCode();
    if (!key || !code || (told && told !== key)) return;
    let p = ncPendingKey();
    /* The same new key as last time, if this was tried before: that request may
       have arrived, or may still be on its way. */
    const half = !!p && p.next === key;              /* in use here already, and never finished */
    if (!p || (p.old !== key && !half)) {
      const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
      p = { old: key, next: '' };
      crypto.getRandomValues(new Uint8Array(32)).forEach(function (b) { p.next += abc[b % 36]; });
      localStorage.setItem('nc_key_next', JSON.stringify(p));
    }
    const out = await ncApi('/account/rotate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code, key: half ? p.old : key, next: p.next, username: ncLoginName() }) });
    if (ncKey() === key) localStorage.setItem('nc_key', out.key);
    localStorage.removeItem('nc_key_next');
    localStorage.removeItem('nc_ai_tok');
    ncRecoveryCard(out.recovery, out.names);
  }).catch(function () {});
}
/* THE RECOVERY CODE, in one card for every place that makes one. `made`: an ordinary new
   code, and not the new lock. It stays until "I wrote it down"; answers then. */
function ncRecoveryCard(code, names, made) {
  return new Promise(function (closed) {
  if (!code || !document.body || document.getElementById('ncreccard')) return closed(false);
  ncNamed(ncGet('nc_data_of')); ncPut('nc_has_code', '1');
  const el = document.createElement('div');
  el.id = 'ncreccard';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ncrect');
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;overflow:auto;padding:20px;background:rgba(4,8,16,.72)';
  const side = 'flex:1 1 130px;min-height:44px;border:1px solid rgba(255,255,255,.3);border-radius:12px;background:transparent;color:#EAF2FF;font:600 14px system-ui;cursor:pointer';
  el.innerHTML = '<div style="margin:auto;box-sizing:border-box;width:100%;max-width:420px;background:#11151f;color:#EAF2FF;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:22px;font:15px/1.55 system-ui,sans-serif">' +
    '<h2 id="ncrect" style="margin:0 0 8px;font-size:1.15rem;color:#EAF2FF">' + (made ? 'This is your recovery code' : 'We gave your account a new lock') + '</h2>' +
    '<p style="margin:0 0 12px">' + (made ? 'It is the only way back in if you forget your password. It is shown once, here. Write it down and do not share it: whoever has it can open your account.'
      : 'Your old NovaClip code could be seen by other people, so it does not open your account any more. Nothing you made is lost. ' +
    'This is your new recovery code. Write it down and do not share it: it is how you get back in on another device.') + '</p>' +
    '<code id="ncreccode" translate="no" style="display:block;font-size:1.05rem;letter-spacing:.04em;padding:12px;border-radius:10px;background:#05070E;color:#EAF2FF;text-align:center;user-select:all"></code>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px"><button type="button" id="ncreccopy" style="' + side + '">Copy</button><button type="button" id="ncrecpic" style="' + side + '">Save as a picture</button></div>' +
    '<button type="button" id="ncrecok" style="margin-top:14px;width:100%;min-height:44px;border:0;border-radius:12px;background:#00F0FF;color:#04121a;font:700 15px system-ui;cursor:pointer">I wrote it down</button></div>';
  document.body.appendChild(el);
  document.getElementById('ncreccode').textContent = code;
  /* A name on this account that is not the one signed in here. It may be this
     person's own, from another device; it may be somebody else's way back in. */
  (names || []).forEach(function (n) {
    const row = document.createElement('div');
    row.style.cssText = 'margin-top:12px;padding:12px;border-radius:12px;background:#1a2030';
    const q = document.createElement('p'); q.style.cssText = 'margin:0 0 8px';
    q.textContent = 'The username “' + n + '” also opens this account. Did you make it?';
    row.appendChild(q);
    [['keep', 'It is mine'], ['remove', 'No, remove it']].forEach(function (b) {
      const x = document.createElement('button'); x.type = 'button'; x.textContent = b[1];
      x.style.cssText = 'min-height:44px;margin-right:8px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.3);background:transparent;color:inherit;font:inherit;cursor:pointer';
      x.onclick = function () {
        ncApi('/account/names', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: ncCode(), key: ncKey(), username: n, act: b[0] }) })
          .then(function () { row.textContent = b[0] === 'keep' ? 'Kept.' : 'Removed.'; }, function (e) { q.textContent = 'That did not work: ' + e.message; });
      };
      row.appendChild(x);
    });
    document.getElementById('ncrecok').before(row);
  });
  const ok = document.getElementById('ncrecok');
  ok.onclick = function () { el.remove(); const line = document.getElementById('ncnocode'); if (line) line.remove(); closed(true); };
  ok.focus();
  document.getElementById('ncreccopy').onclick = function () {
    const b = this, sel = function () { const g = getSelection(), a = document.createRange(); a.selectNodeContents(document.getElementById('ncreccode')); g.removeAllRanges(); g.addRange(a); };
    Promise.resolve().then(function () { return navigator.clipboard.writeText(code); }).then(function () { b.textContent = 'Copied'; }, function () { sel(); });
  };
  document.getElementById('ncrecpic').onclick = function () {
    const k = document.createElement('canvas'), g = k.getContext('2d'); k.width = 900; k.height = 420;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 900, 420); g.fillStyle = '#111'; g.textAlign = 'center';
    g.font = '700 40px system-ui,sans-serif'; g.fillText('NovaClip', 450, 100);
    g.font = '28px system-ui,sans-serif'; g.fillText('@' + ncLoginName(), 450, 160);
    g.font = '700 42px monospace'; g.fillText(code, 450, 260);
    g.font = '24px system-ui,sans-serif'; g.fillText(lang() === 'id' ? 'Kode pemulihan. Jangan dibagikan.' : 'Recovery code. Do not share it.', 450, 340);
    const a = document.createElement('a'); a.href = k.toDataURL('image/png'); a.download = 'novaclip-recovery-code.png'; document.body.appendChild(a); a.click(); a.remove();
  };
  });
}
/* Makes one and shows it. The code before it goes on working until this one is on the
   screen. Answers whether the card was shown. */
window.ncMakeCode = async function () {
  const code = await ncNewRecovery(), card = ncRecoveryCard(code, null, true);
  const seen = (n) => ncApi('/account/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: ncCode(), key: ncKey(), seen: true }) })
    .catch(function () { if (n < 3) setTimeout(function () { seen(n + 1); }, 6000); });
  if (ncCodeHeld && document.getElementById('ncreccard')) seen(0);
  return card;
};
/* A quiet line on Home and Profile for an account that never made one: without it a
   forgotten password closes the account for good. */
function ncNoCodeLine() {
  if (!/(^|\/)(index\.html|profile\.html)?$/.test(location.pathname) || document.getElementById('ncnocode') || !ncLoginName() || !ncKey()) return;
  const at = document.querySelector('#inBox') || document.querySelector('.hero');
  if (!at) return;
  const el = document.createElement('p'); el.id = 'ncnocode';
  el.style.cssText = (at.id === 'inBox' ? 'margin:0 0 14px' : 'margin:12px 16px 0') + ';padding:4px 14px;border:1px solid rgba(128,128,128,.5);border-radius:12px;font-size:.9rem;line-height:1.5';
  const t = document.createElement('span'), b = document.createElement('button');
  t.textContent = 'You do not have a recovery code yet.'; b.type = 'button'; b.textContent = 'Make one now';
  b.style.cssText = 'background:none;border:0;min-height:44px;padding:0 6px;font:inherit;font-weight:700;color:inherit;text-decoration:underline;cursor:pointer';
  b.onclick = function () { b.disabled = true; ncMakeCode().catch(function (e) { t.textContent = e.message; }).then(function () { b.disabled = false; }); };
  el.appendChild(t); el.appendChild(b);
  if (at.id === 'inBox') at.insertBefore(el, at.firstChild); else at.parentNode.insertBefore(el, at);
}
/* The key a request was made with. */
function ncKeyIn(opts) {
  try {
    const h = opts && opts.headers && (opts.headers['X-NC-Key'] || opts.headers['x-nc-key']);
    return h || JSON.parse(opts.body).key || '';
  } catch (e) { return ''; }
}
/* THE SERVER REFUSED A KEY. That says something about the key in that request and
   nothing about the one in this browser now, which another tab may have
   changed since. And a new key that was written down but never confirmed is
   tried before it is believed: the request may never have left. */
let ncAsking = false;
async function ncKeyRefused(used, gone, over) {
  if (!used || used !== ncKey() || ncAsking) return;
  ncAsking = true;
  try {
    const p = ncPendingKey();
    if (p && p.old === used) {
      /* DOES THE NEW KEY OPEN THE ACCOUNT, not "is there a save under it": the server
         copies the save first and moves the account afterwards, and a change cut
         short between the two left this browser with a key that opened nothing. */
      let st = 0;
      try {
        st = (await fetch(ncServer() + '/account/state', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: ncCode(), key: p.next }) })).status;
      } catch (e) { return; }
      if (st === 200) {
        if (ncKey() === used) localStorage.setItem('nc_key', p.next);
        /* Asked again with both keys, so what was cut short is finished and the
           recovery code nobody saw is made again. Until that has been answered both
           keys stay written down. */
        try {
          const out = await ncApi('/account/rotate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code: ncCode(), key: used, next: p.next, username: ncLoginName() }) });
          localStorage.removeItem('nc_key_next'); localStorage.removeItem('nc_ai_tok');
          ncRecoveryCard(out.recovery, out.names);
        } catch (e) {}
        return;
      }
      if (!gone) return;
      if (st !== 401 && st !== 403 && st !== 410) return;            /* no answer is not an answer */
      localStorage.removeItem('nc_key_next');
    }
    if (!gone || used !== ncKey()) return;
    localStorage.setItem('nc_signed_out', over ? 'deleted' : String(Date.now()));
    ['nc_key', 'nc_code', 'nc_ai_tok', 'nc_push_sig'].forEach(function (k) { localStorage.removeItem(k); });
    toast(over ? 'This account was deleted on another device. What is in this browser is still here.'
               : 'This account was secured on another device. Sign in again on the Profile page.');
    window.dispatchEvent(new Event('nc-signed-out'));
  } catch (e) {} finally { ncAsking = false; }
}

/* ============================================================================
   THE EDIT FOLLOWS THE ACCOUNT. THE FOOTAGE DOES NOT.
   --------------------------------------------------------------------------
   Everything above syncs by a fixed list of keys. A project cannot be on that
   list, because its key carries the project's id — novaclip_project:a1b2c3 —
   so it is matched by shape instead.

   WHAT A PROJECT IS. Four to six kilobytes of JSON: the tracks, the clips and
   where they were cut, the effects, the text, the markers, the settings. It is
   the list of decisions, not the video. The video is never in it.

   EXCEPT FOR ONE THING, AND IT MATTERS. Each asset carries a `thumbnail`, and
   the project index carries a `thumb`, both base64 JPEGs — and those are
   frames of somebody's actual footage. The whole product rests on the footage
   staying on the device, so a frame of it must not travel either. They are
   stripped before anything is pushed. They are also most of the bytes, so the
   payload drops to about a third.

   WHAT THIS DOES AND DOES NOT SAVE. Clearing browser data takes the footage
   with it, and no backup here can bring that back, because it was never sent.
   What comes back is the edit: every cut, every effect, in order, waiting for
   the clips to be pointed at again. That is the part that took the evening. */
const NC_PROJECT_KEY = /^novaclip_project(s|_current)?(:|$)/;
function ncIsSyncable(k) {
  return NC_SYNC_KEYS.indexOf(k) >= 0 || NC_PROJECT_KEY.test(k);
}

/* A frame of their video is their video. */
function ncStripFrames(raw) {
  try {
    const scrub = function (x) {
      if (Array.isArray(x)) return x.map(scrub);
      if (x && typeof x === 'object') {
        const r = {};
        for (const k in x) {
          if ((k === 'thumbnail' || k === 'thumb' || k === 'poster')
              && typeof x[k] === 'string' && x[k].slice(0, 5) === 'data:') continue;
          r[k] = scrub(x[k]);
        }
        return r;
      }
      return x;
    };
    return JSON.stringify(scrub(JSON.parse(raw)));
  } catch (e) { return raw; }
}

/* PROJECTS, BETWEEN TWO DEVICES. Three things used to go wrong, and each lost work:

   A project too big to send went over as a line in the list and nothing else. On
   the second device it opened empty, and the first thing done there was newer, so
   it replaced the real one on the first. Such a line says `away` now and the
   editor will not open it.

   The newer copy always won, even over changes the other device had never seen.
   nc_proj_sent remembers the last version both sides had. Changed here since, and
   changed there too: both are kept, and theirs gets a line of its own.

   A deleted project came back from any device that still had it. nc_proj_gone
   says what was deleted, and when; only something saved after that survives it. */
function ncJson(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
const NC_SNAP = 'novaclip_project:';
/* WHAT IS IN A PROJECT, as a short fingerprint: the film without the time it was saved and
   without where somebody was looking. "Changed here since the last sync?" is asked of this
   and not of the clock: a phone set ten minutes ahead made every edit on the laptop look
   older than the copy that came in, and it was thrown away. (A number is what older copies
   of this page wrote: the time.) */
function ncProjSig(raw) {
  try { const o = JSON.parse(ncStripFrames(raw)); delete o.at; delete o.view; return 's' + ncSig(JSON.stringify(o)); } catch (e) { return ''; }
}
/* Projects of the account that did not fit in this browser. They are sent back as they came:
   a save replaces the whole of the last one, and leaving them out took them off the account. */
let ncHeld = {};
function ncSentNote(data) {
  const sent = ncJson('nc_proj_sent', {});
  for (const k in data) if (k.indexOf(NC_SNAP) === 0 && !ncHeld[k]) sent[k.slice(NC_SNAP.length)] = ncProjSig(data[k]);
  try { localStorage.setItem('nc_proj_sent', JSON.stringify(sent)); } catch (e) {}
}
/* For the editor, when a project is deleted. */
window.ncProjectGone = function (id, at) {
  /* its last save may carry the time of a device whose clock is ahead */
  const gone = ncJson('nc_proj_gone', {}); gone[id] = Math.max(Date.now(), +at || 0);
  const keep = Object.keys(gone).sort((a, b) => gone[b] - gone[a]).slice(0, 120), out = {};
  keep.forEach((k) => { out[k] = gone[k]; });
  try { localStorage.setItem('nc_proj_gone', JSON.stringify(out)); } catch (e) {}
  ncSyncSoon();
};
function ncMergeProjects(remote) {
  let n = 0;
  const parse = (v) => { try { return JSON.parse(v); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const gone = ncJson('nc_proj_gone', {}), sent = ncJson('nc_proj_sent', {}), theirGone = parse(remote.nc_proj_gone || '{}') || {};
  for (const id in theirGone) gone[id] = Math.max(+gone[id] || 0, +theirGone[id] || 0);
  const rows = {}, theirs = {};
  ncJson('novaclip_projects', []).forEach((r) => { if (r && r.id) rows[r.id] = r; });
  (parse(remote.novaclip_projects || '[]') || []).forEach((r) => { if (r && r.id) theirs[r.id] = r; });
  const before = JSON.stringify(rows), snapOf = (id) => localStorage.getItem(NC_SNAP + id);
  const dead = (id, at) => (+gone[id] || 0) >= (+at || 0) && !!gone[id];

  for (const id in gone) {
    const mine = parse(snapOf(id) || 'null');
    if ((rows[id] || mine) && dead(id, mine ? mine.at : rows[id].at)) { delete rows[id]; if (mine) localStorage.removeItem(NC_SNAP + id); n++; }
    const tl = ncJson('nc_timelines', {});                    /* its other timelines go with it */
    if (tl[id] && !snapOf(id)) { delete tl[id]; put('nc_timelines', JSON.stringify(tl)); }
  }
  ncHeld = {}; let full = 0;
  const hold = (id, raw) => { ncHeld[NC_SNAP + id] = raw; full++; };
  for (const id in theirs) {
    let raw = remote[NC_SNAP + id];
    const row = theirs[id], snap = raw ? parse(raw) : null, mine = parse(snapOf(id) || 'null');
    if (dead(id, snap ? snap.at : row.at)) continue;
    const face = (r) => Object.assign({}, r, rows[id] && rows[id].thumb ? { thumb: rows[id].thumb } : {});
    if (!snap) {                                    /* only its name came */
      if (!mine && !rows[id]) rows[id] = Object.assign({}, row, { away: true });
      continue;
    }
    if (!mine) {
      if (put(NC_SNAP + id, raw)) { rows[id] = face(row); delete rows[id].away; delete rows[id].full; sent[id] = ncProjSig(raw); n++; }
      else { rows[id] = Object.assign({}, row, { away: true, full: true }); hold(id, raw); }
      continue;
    }
    /* Saved by a page from before the timelines were in the project: it holds the open one only. */
    if (mine.timelines && !snap.timelines) { snap.timelines = mine.timelines; raw = JSON.stringify(snap); }
    const a = +mine.at || 0, b = +snap.at || 0, last = sent[id], ms = ncProjSig(snapOf(id)), ts = ncProjSig(raw);
    if (ms === ts) { sent[id] = ms; continue; }
    const byTime = typeof last !== 'string', mineNew = byTime ? a > (+last || 0) : ms !== last, theirNew = byTime ? b > a : ts !== last;
    if (!theirNew || (!mineNew && b < a)) continue;                                       /* ours is the newer one: it goes up */
    if (!mineNew) { if (put(NC_SNAP + id, raw)) { rows[id] = face(row); sent[id] = ts; n++; } continue; }
    /* both changed */
    const copy = 'p' + b.toString(36) + ncSig(id).slice(0, 6);
    if (!snapOf(copy) && !gone[copy] && !put(NC_SNAP + copy, raw)) continue;           /* no room: touch neither */
    rows[copy] = Object.assign({}, row, { id: copy, name: String(row.name || 'Untitled Project').slice(0, 44) + ' (other device)', at: b });
    mine.at = Math.max(a, b) + 1; put(NC_SNAP + id, JSON.stringify(mine)); sent[id] = ts; sent[copy] = ts;
    rows[id] = Object.assign({}, rows[id] || row, { at: mine.at }); n++;
  }
  if (JSON.stringify(rows) !== before) { put('novaclip_projects', JSON.stringify(Object.values(rows).sort((x, y) => (+y.at || 0) - (+x.at || 0)))); n++; }
  const cur = remote.novaclip_project_current;
  if (cur && localStorage.getItem('novaclip_project_current') === null && snapOf(cur)) put('novaclip_project_current', cur);
  put('nc_proj_sent', JSON.stringify(sent));
  if (full) ncFullSay(full);
  if (Object.keys(theirGone).length) put('nc_proj_gone', JSON.stringify(gone));
  return n;
}

/* WHO EARNED WHAT, so that two devices add up. Taking the larger of two totals
   lost whatever the other one had earned meanwhile, and gave back what it had
   spent. nc_pts_by = { device: { e: earned, s: spent, k: { skill: times } } }:
   each device only ever raises its own line, so the larger of each line is right
   and the total is their sum. '0' is everything from before this was kept.
   Nothing else has to know: whatever the totals went up by since the last look
   was done here. */
function ncDev() {
  let d = localStorage.getItem('nc_dev') || '';
  if (!/^[a-z0-9]{6,12}$/.test(d)) { d = Math.random().toString(36).slice(2, 10).padEnd(6, 'x'); localStorage.setItem('nc_dev', d); }
  return d;
}
const ncInt = (v) => Math.max(0, parseInt(v, 10) || 0);
function ncBySum(by) {
  const t = { e: 0, s: 0, k: {} };
  for (const d in by) { t.e += ncInt(by[d].e); t.s += ncInt(by[d].s); for (const id in by[d].k || {}) t.k[id] = (t.k[id] || 0) + ncInt(by[d].k[id]); }
  return t;
}
/* Raises the line `d` until the totals are at least these. */
function ncByLift(by, d, want) {
  const t = ncBySum(by), row = by[d] || { e: 0, s: 0, k: {} }; row.k = row.k || {};
  row.e = ncInt(row.e) + Math.max(0, ncInt(want.e) - t.e); row.s = ncInt(row.s) + Math.max(0, ncInt(want.s) - t.s);
  for (const id in want.k || {}) { const more = ncInt(want.k[id]) - (t.k[id] || 0); if (more > 0) row.k[id] = ncInt(row.k[id]) + more; }
  if (row.e || row.s || Object.keys(row.k).length) by[d] = row;
}
/* The same thing always written the same way, or it looks like a change. */
function ncByText(by) {
  const out = {};
  Object.keys(by).sort().forEach((d) => { const k = {}; Object.keys(by[d].k || {}).sort().forEach((id) => { if (ncInt(by[d].k[id])) k[id] = ncInt(by[d].k[id]); }); out[d] = { e: ncInt(by[d].e), s: ncInt(by[d].s), k: k }; });
  return JSON.stringify(out);
}
function ncPtsBy() {
  let by = ncJson('nc_pts_by', null); const old = !!by && typeof by === 'object' && !Array.isArray(by);
  if (!old) by = {};
  ncByLift(by, old ? ncDev() : '0', { e: getPtsLifetime(), s: getPtsSpent(), k: getSkills() });
  const v = ncByText(by); if (v !== localStorage.getItem('nc_pts_by')) localStorage.setItem('nc_pts_by', v);
  return by;
}
function ncMergePts(remote, first) {
  let their = null, sk = {}, changed = 0;
  try { their = JSON.parse(remote.nc_pts_by || 'null'); } catch (e) {}
  try { sk = JSON.parse(remote.nc_skills || '{}') || {}; } catch (e) {}
  if (remote.nc_points === undefined && remote.nc_points_lifetime === undefined && !their && !Object.keys(sk).length) return 0;
  let by = ncPtsBy();
  /* Meeting this account for the first time: one line, so the larger total wins. */
  if (first && localStorage.getItem('nc_pts_apart') !== '1') { const t = ncBySum(by); by = {}; ncByLift(by, '0', t); }
  if (their && typeof their === 'object') Object.keys(their).slice(0, 60).forEach((d) => {
    if (!/^[a-z0-9]{1,12}$/.test(d) || !their[d]) return;
    const a = by[d] || { e: 0, s: 0, k: {} }, b = their[d], k = Object.assign({}, a.k);
    for (const id in b.k || {}) k[id] = Math.max(ncInt(k[id]), ncInt(b.k[id]));
    by[d] = { e: Math.max(ncInt(a.e), ncInt(b.e)), s: Math.max(ncInt(a.s), ncInt(b.s)), k: k };
  });
  /* A copy from before this was kept only has its totals. */
  const life = Math.max(ncInt(remote.nc_points_lifetime), ncInt(remote.nc_points));
  ncByLift(by, '0', { e: life, s: remote.nc_points_spent !== undefined ? ncInt(remote.nc_points_spent) : life - ncInt(remote.nc_points), k: sk });
  const t = ncBySum(by), s = Math.min(t.e, t.s), skills = Object.assign(getSkills(), t.k);
  const put = { nc_points_lifetime: t.e, nc_points_spent: s, nc_points: t.e - s };
  for (const k in put) if (localStorage.getItem(k) !== String(put[k]) && (put[k] || localStorage.getItem(k) !== null)) { localStorage.setItem(k, String(put[k])); changed++; }
  if (Object.keys(t.k).length && JSON.stringify(skills) !== localStorage.getItem('nc_skills')) { localStorage.setItem('nc_skills', JSON.stringify(skills)); changed++; }
  localStorage.setItem('nc_pts_by', ncByText(by));
  return changed;
}
/* THE STREAK BELONGS TO THE PERSON. Only which days were finished goes along, and
   the longest run; how many minutes stays in this browser. */
function ncDaysText() {
  const r = ncStrkRaw(), d = Object.keys(ncStRead()).filter(ncStrkDone).concat(ncDaysElsewhere());
  const v = { best: Math.max(r.best, ncStrkBest()), paid: r.paid, d: Array.from(new Set(d)).sort().slice(-NC_ST_KEEP) };
  return v.best || v.d.length ? JSON.stringify(v) : '';
}
function ncMergeDays(text) {
  let v = null; try { v = JSON.parse(text || 'null'); } catch (e) {}
  if (!v || !Array.isArray(v.d)) return 0;
  const before = ncDaysText(), good = (x) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
  localStorage.setItem('nc_days', JSON.stringify(Array.from(new Set(ncDaysElsewhere().concat(v.d.filter(good)))).sort().slice(-NC_ST_KEEP)));
  const r = ncStrkRaw(); r.best = Math.max(r.best, Math.min(9999, ncInt(v.best))); if (good(v.paid) && v.paid > r.paid) r.paid = v.paid;
  localStorage.setItem(NC_STRK_KEY, JSON.stringify(r));
  return ncDaysText() === before ? 0 : 1;
}

/* WHEN EACH OF THESE LAST CHANGED, HERE. Two copies used to be settled by
   keeping the longer string, so shortening a note, clearing a list or changing
   a name back was undone by the other device. The newer one wins now, and a
   thing deleted here stays deleted. */
function ncStamps() { try { return JSON.parse(localStorage.getItem('nc_key_at') || '{}') || {}; } catch (e) { return {}; } }
let ncStamping = true;
function ncStamp(k) {
  if (!ncStamping || NC_SYNC_KEYS.indexOf(k) < 0) return;
  const at = ncStamps(); at[k] = Math.max(Date.now(), (+at[k] || 0) + 1);      /* later than a copy from a device whose clock is ahead */
  ncStamping = false;
  try { localStorage.setItem('nc_key_at', JSON.stringify(at)); } catch (e) {} finally { ncStamping = true; }
}

/* Once a day at most, and only about something that is really being left out. */
function ncTooBig(keys) {
  if (!keys.length) return;
  try {
    const day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('nc_big_told') === day) return;
    localStorage.setItem('nc_big_told', day);
    toast(keys.indexOf('nc_ideas') >= 0 ? 'Your saved ideas are too long to copy to your other devices. They stay on this one; everything else still syncs.'
      : 'Some of your progress is too big to copy to your other devices. It stays on this one; everything else still syncs.');
  } catch (e) {}
}

function ncCollect() {
  const data = {};
  const at = localStorage.getItem('nc_key_at'); if (at) data.nc_key_at = at;
  NC_SYNC_KEYS.forEach(k => {
    /* A language this device guessed is not a setting to send — see ncAutoLang. */
    if (k === 'nc_lang' && localStorage.getItem('nc_lang_auto') === '1') return;
    const v = localStorage.getItem(k); if (v !== null && (k !== 'nc_avatar' || ncAvatarTravels(v))) data[k] = v;
  });
  /* Projects somebody kept here when they deleted their account: not sent anywhere until they
     make a new one themselves. */
  const stay = ncJson('nc_no_sync', []);
  try { data.nc_pts_by = ncByText(ncPtsBy()); const d = ncDaysText(); if (d) data.nc_days = d; } catch (e) {}
  /* The projects, by shape rather than by name, with the frames taken out.

     AND ONLY AS MANY AS FIT. The server takes 64 KB for the whole save and
     answers 413 to anything bigger — all of it, not just the part that was
     too much. A clip is two or three thousand characters of settings, so one
     project of about twenty clips was enough: from then on every push was
     refused and NOTHING synced any more, points, streak and plan included,
     and nothing said so. What the account is for goes in first (it is
     small); projects are added newest first while there is room, and the
     ones that do not fit stay on this device, which is where their video is
     anyway. */
  try {
    const BUDGET = 58000;                       /* under the server's 64 KB, with room for the wrapper */
    const size = function () { return JSON.stringify(data).length; };
    /* AND NEITHER MAY ANYTHING ELSE. A very long list of ideas alone could pass
       the limit, and then nothing went up at all and nobody was told. What is too
       big stays on this device; the rest still goes. */
    const big = [];
    while (size() > BUDGET) {
      const k = Object.keys(data).filter((x) => x !== 'nc_key_at').sort((a, b) => data[b].length - data[a].length)[0];
      if (!k) break;
      delete data[k]; big.push(k);
    }
    ncTooBig(big);
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && NC_PROJECT_KEY.test(k) && data[k] === undefined && !(stay.length && stay.indexOf(k.replace(/^novaclip_project:/, '')) >= 0)) keys.push(k);
    }
    /* newest first: the list knows when each was last touched */
    const when = {};
    try {
      (JSON.parse(localStorage.getItem('novaclip_projects') || '[]') || []).forEach(function (p) {
        if (p && p.id) when[String(p.id)] = +p.at || 0;
      });
    } catch (e) {}
    const rank = function (k) {
      if (k === 'novaclip_project_current') return Infinity;       /* which one is open */
      if (k === 'novaclip_projects') return 1e18;                  /* the list itself */
      const id = k.replace(/^novaclip_project:?/, '');
      return when[id] || 0;
    };
    for (const k in ncHeld) if (keys.indexOf(k) < 0) keys.push(k);
    keys.sort(function (a, b) { return rank(b) - rank(a); });
    let used = size();
    keys.forEach(function (k) {
      const v = ncHeld[k] || localStorage.getItem(k);
      if (v === null) return;
      const lean = ncHeld[k] || ncStripFrames(v);
      const cost = JSON.stringify(k).length + JSON.stringify(lean).length + 2;
      if (used + cost > BUDGET) return;
      data[k] = lean; used += cost;
    });
    /* A line whose project did not fit says so, or the other device opens an
       empty one. */
    if (data.novaclip_projects) {
      data.novaclip_projects = JSON.stringify(JSON.parse(data.novaclip_projects).filter((r) => stay.indexOf(r.id) < 0).map((r) => {
        const x = Object.assign({}, r); delete x.away; delete x.full;
        if (!data[NC_SNAP + r.id]) x.away = true;
        return x;
      }));
      const open = data.novaclip_project_current;
      if (open && !data[NC_SNAP + open]) delete data.novaclip_project_current;
    }
  } catch (e) {}
  return data;
}

/* Merging, not overwriting. Two devices both hold a points total; taking the
   server's blindly would wipe a session played offline, so points and counters
   take the HIGHER value and lists take the longer one. Last-write-wins would
   quietly delete work. */
function ncMerge(remote) {
  if (!remote || typeof remote !== 'object') return 0;
  ncStamping = false;
  try { return ncMergeNow(remote); } finally { ncStamping = true; }
}
/* Counters: the larger of each. Lists of things won: everything on either. */
function ncMergeSet(k, mine, theirs) {
  try {
    const a = JSON.parse(mine), b = JSON.parse(theirs);
    if (k === 'nc_skills') {
      const out = Object.assign({}, a);
      for (const id in b) out[id] = Math.max(+out[id] || 0, +b[id] || 0);
      return JSON.stringify(out);
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      const has = new Set(a.map((x) => JSON.stringify(x)));
      return JSON.stringify(a.concat(b.filter((x) => !has.has(JSON.stringify(x)))));
    }
  } catch (e) {}
  return null;
}
/* SAVED IDEAS, ONE BY ONE. The newest list won, so an idea saved on the phone and another on
   the laptop before they met left one of the two. Now both lists are put together, and what
   was deleted is remembered by title, so the other device does not bring it back. */
const ncIdeaOf = (x) => String(x && (x.title || x.t) || JSON.stringify(x));
function ncIdeasGone(was, now) {
  try {
    const a = JSON.parse(was || '[]') || [], b = new Set((JSON.parse(now || '[]') || []).map(ncIdeaOf)), gone = ncJson('nc_ideas_gone', {}), had = JSON.stringify(gone);
    if (b.size < 60) a.forEach((x) => { if (!b.has(ncIdeaOf(x))) gone[ncIdeaOf(x).slice(0, 200)] = Math.max(Date.now(), +x.at || 0); });
    b.forEach((t) => { delete gone[t.slice(0, 200)]; });
    const out = {}; Object.keys(gone).sort((x, y) => gone[y] - gone[x]).slice(0, 60).forEach((t) => { out[t] = gone[t]; });
    if (JSON.stringify(out) !== had) localStorage.setItem('nc_ideas_gone', JSON.stringify(out));
  } catch (e) {}
}
function ncMergeIdeas(remote) {
  if (remote.nc_ideas === undefined && remote.nc_ideas_gone === undefined) return 0;
  try {
    const a = ncJson('nc_ideas', []), b = JSON.parse(remote.nc_ideas || '[]') || [], g = ncJson('nc_ideas_gone', {}), tg = JSON.parse(remote.nc_ideas_gone || '{}') || {}, by = {};
    if (!Array.isArray(a) || !Array.isArray(b)) return 0;
    for (const t in tg) g[t] = Math.max(+g[t] || 0, +tg[t] || 0);
    b.concat(a).forEach((x) => { const t = ncIdeaOf(x); if (!(g[t.slice(0, 200)] >= (+x.at || 0))) by[t] = x; });
    const out = Object.values(by).sort((x, y) => (+y.at || 0) - (+x.at || 0)).slice(0, 60);
    if (Object.keys(g).length) localStorage.setItem('nc_ideas_gone', JSON.stringify(g));
    if (JSON.stringify(out) === JSON.stringify(a)) return 0;
    localStorage.setItem('nc_ideas', JSON.stringify(out)); return 1;
  } catch (e) { return 0; }
}
/* The face somebody wears goes along; a picture of their own stays on this device. */
function ncAvatarTravels(v) { return NC_AVATARS.indexOf(v) >= 0 || NC_AVATAR_SHOP.some((x) => x.m === v); }
function ncMergeNow(remote) {
  let changed = 0;
  let theirAt = {};
  try { theirAt = JSON.parse(remote.nc_key_at || '{}') || {}; } catch (e) {}
  const myAt = ncStamps(), at = Object.assign({}, myAt);
  /* THE FIRST MEETING OF THIS BROWSER AND THIS ACCOUNT. What a page writes here
     by default (an empty list, a name typed a minute ago) is newer than
     anything in the account, and must not replace it. So this once the account
     wins, and lists are put together. */
  const tag = ncOwnTag(ncCode()), first = localStorage.getItem('nc_merged_of') !== tag;
  const empty = (v) => v === null || v === undefined || /^\s*(|\[\]|\{\}|null|0|"")\s*$/.test(String(v));
  /* 1 means "keep the bigger number when two devices disagree". Reaction is
     the exception on this whole site: a lower time is the better one, so it is
     merged with -1 rather than being silently overwritten by a slower go from
     another device. */
  const numeric = { nc_flap_best: 1, nc_aim_best: 1, nc_reaction_best: -1 };
  changed += ncMergePts(remote, first) + ncMergeDays(remote.nc_days);
  changed += ncMergeProjects(remote) + ncMergeIdeas(remote);
  for (const k in remote) {
    if (!ncIsSyncable(k) || /^nc_points|^nc_skills$|^nc_proj_/.test(k) || NC_PROJECT_KEY.test(k)) continue;
    const mine = localStorage.getItem(k), theirs = remote[k];
    if (mine === theirs) continue;
    if (numeric[k]) {
      const a = parseInt(mine, 10) || 0, b = parseInt(theirs, 10) || 0;
      /* Direction matters. Everything here is "keep the bigger number" except
         a reaction time, where the better score is the smaller one — merging
         that the usual way would quietly replace a good time with a worse one
         from another device. Zero means "no score yet" on both sides, so it
         never wins a comparison it should lose. */
      const better = numeric[k] < 0
        ? (b > 0 && (a === 0 || b < a))
        : (b > a);
      if (better) { localStorage.setItem(k, String(b)); changed++; }
    } else if (k === 'nc_lang' && localStorage.getItem('nc_lang_auto') === '1') {
      /* The account carries a language its owner chose; this device only
         guessed. The choice wins, and stops being a guess here too. */
      if (LANGS[theirs]) { localStorage.setItem(k, theirs); ncLangChosen(); changed++; }
    } else if (k === 'nc_ideas' || k === 'nc_ideas_gone') {
      continue;                                                       /* ncMergeIdeas */
    } else if (k === 'nc_avatar' && !ncAvatarTravels(theirs)) {
      continue;
    } else if (mine !== null && /^nc_(skills|unlocked|avatars|certs)$/.test(k)) {
      const both = ncMergeSet(k, mine, theirs);
      if (both !== null && both !== mine) { localStorage.setItem(k, both); changed++; }
    } else {
      const a = +myAt[k] || 0, b = +theirAt[k] || 0;
      /* Neither copy says when: from before this was written down. */
      if (first && mine !== null && !empty(mine) && !empty(theirs)) {
        const both = ncMergeSet(k, theirs, mine);
        if (both !== null) { if (both !== mine) { localStorage.setItem(k, both); changed++; } continue; }
      }
      const take = first ? !empty(theirs) : a || b ? b > a : (mine === null || String(theirs).length > String(mine).length);
      if (take) { localStorage.setItem(k, theirs); if (b) at[k] = b; changed++; }
    }
  }
  if (first && ncCode()) localStorage.setItem('nc_merged_of', tag);
  if (localStorage.getItem('nc_pts_apart')) localStorage.removeItem('nc_pts_apart');
  if (JSON.stringify(at) !== JSON.stringify(myAt)) localStorage.setItem('nc_key_at', JSON.stringify(at));
  return changed;
}

async function ncPull() {
  if (!ncSyncOn() || !ncKey() || ncForeign()) return 0;
  /* In a header: an address ends up in histories and logs. */
  const out = await ncApi('/save', { headers: { 'X-NC-Key': ncKey() }, cache: 'no-store' });
  const n = ncMerge(out.data);
  /* The account has lost a project this device still has (another one wrote over
     it): send it again, even though nothing changed here. */
  try {
    const mine = ncCollect(), at = (v) => { try { return +JSON.parse(v).at || 0; } catch (e) { return -1; } };
    if (Object.keys(mine).some((k) => k.indexOf(NC_SNAP) === 0 && at(mine[k]) > at((out.data || {})[k])) ||
        /* and the same for coins, skills and finished days */
        ['nc_pts_by', 'nc_days'].some((k) => mine[k] && mine[k] !== (out.data || {})[k])) localStorage.removeItem('nc_push_sig');
  } catch (e) {}
  if (n) { refreshPanels(); ncPaintBadge(); }
  return n;
}

/* ONLY WHAT CHANGED, AND NOT EVERY TIME.
   The server may write 1,000 things a day for everybody together. Every page
   view used to make at least two of those: a push on arrival and another on
   leaving, changed or not. Now what was last sent is remembered as a short
   fingerprint, the same thing is not sent twice, and changes are gathered for
   half a minute first. Leaving the page still sends what is waiting. */
function ncSig(str) {
  let a = 5381, b = 52711;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + str.length.toString(36);
}
/* The body to send, or null when the server already has it. */
function ncPending() {
  const data = ncCollect(), sig = ncSig(ncKey() + JSON.stringify(data));
  let had = '';
  try { had = localStorage.getItem('nc_push_sig') || ''; } catch (e) {}
  return sig === had ? null : { data: data, sig: sig };
}
/* ASKED ONCE, KEPT FOR THE DAY. For answers that cost something to look up and do
   not change by the hour. make() returns a promise; good(answer) says whether it
   is worth keeping, so a failure is asked again. Two askers at the same moment
   share the one question. */
const ncDayAsked = {};
function ncOnceADay(name, make, good) {
  const day = new Date().toISOString().slice(0, 10);
  let all = {};
  try { all = JSON.parse(localStorage.getItem('nc_day') || '{}') || {}; } catch (e) {}
  if (all.day === day && all.v && Object.prototype.hasOwnProperty.call(all.v, name)) return Promise.resolve(all.v[name]);
  if (ncDayAsked[name]) return ncDayAsked[name];
  const p = Promise.resolve().then(make).then(function (v) {
    delete ncDayAsked[name];
    if (good && !good(v)) return v;
    try {
      let now = {};
      try { now = JSON.parse(localStorage.getItem('nc_day') || '{}') || {}; } catch (e) {}
      if (now.day !== day || !now.v) now = { day: day, v: {} };
      const names = Object.keys(now.v);
      if (names.length >= 20) delete now.v[names[0]];
      now.v[name] = v;
      localStorage.setItem('nc_day', JSON.stringify(now));
    } catch (e) {}
    return v;
  }, function (e) { delete ncDayAsked[name]; throw e; });
  ncDayAsked[name] = p;
  return p;
}
window.ncOnceADay = ncOnceADay;
/* "Kept until the next day" also when nothing is looked up the next day. */
(function () {
  try {
    const v = localStorage.getItem('nc_day');
    if (v !== null && (JSON.parse(v) || {}).day !== new Date().toISOString().slice(0, 10)) localStorage.removeItem('nc_day');
  } catch (e) { try { localStorage.removeItem('nc_day'); } catch (e2) {} }
})();

/* A project is waiting for room and this page has not fetched it: a save now would lose it. */
function ncUnheld() { return ncJson('novaclip_projects', []).some((r) => r && r.full && !ncHeld[NC_SNAP + r.id] && ncGet(NC_SNAP + r.id) === null); }
async function ncPush() {
  if (!ncSyncOn() || !ncKey() || ncForeign()) return false;
  if (!ncPending()) return false;
  /* LOOK BEFORE WRITING. A save replaces the whole of the last one, so a device
     that had been open for an hour put back an hour-old account and took off
     whatever another one had added since. Reading is free; writing is not. */
  try { await ncPull(); } catch (e) {}
  if (ncUnheld()) return false;
  const p = ncPending();
  if (!p) return false;
  await ncApi('/save', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: ncKey(), data: p.data }) });
  ncSentNote(p.data);
  localStorage.setItem('nc_push_sig', p.sig);
  localStorage.setItem('nc_synced_at', String(Date.now()));
  return true;
}
let ncPushTimer = null;
function ncSyncSoon() {
  if (!ncSyncOn() || !ncMayTalk() || ncForeign()) return;
  if (ncPushTimer) return;                             /* one is already on its way */
  /* Half a minute after the first change, then at most every five minutes, and
     once more when the page is left. It was every half minute for as long as
     somebody edited: eight people doing that for an hour were the whole site's
     1,000 saves for the day. */
  const since = Date.now() - (Number(localStorage.getItem('nc_synced_at')) || 0);
  const wait = Math.max(30000, Math.min(300000, 300000 - since));
  ncPushTimer = setTimeout(() => {
    ncPushTimer = null;
    ncNeedAccount().then(ncPush).catch(e => console.warn('sync push failed', e));
  }, wait);
}

/* SAVING AN EDIT HAS TO ARM THE PUSH, AND NOTHING WAS DOING IT.
   Points, skills and plans all call ncSyncSoon when they change. The editor
   cannot: it is a bundle of its own and writes novaclip_project:… straight to
   localStorage, with no way to reach into this file. So the backup only went
   up when the page was closed — and a tab that crashes, or a phone that kills
   it, never gets there. Watching the write is the one hook that does not mean
   editing the bundle. */
(function ncWatchProjectSaves() {
  try {
    const set = Storage.prototype.setItem;
    /* In a tab that was opened by somebody else, what belongs to a person goes to THAT
       person's things and not to whoever is signed in now. */
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      if (ncMe && !ncRawOn && this === window.localStorage) { const to = ncWhere(String(k)); if (to !== k) return to ? ncUnpack(get.call(this, to)) : null; }
      return get.apply(this, arguments);
    };
    Storage.prototype.setItem = function (k, v) {
      if (ncMe && !ncRawOn && this === window.localStorage) { const to = ncWhere(String(k)); if (to !== String(k)) { if (to) set.call(this, to, v); return; } }
      /* Writing down what is there already is not a change. Every page does that with
         the language, and it made this the newest device of all. */
      const mine = this === window.localStorage && typeof k === 'string', same = mine && NC_SYNC_KEYS.indexOf(k) >= 0 && this.getItem(k) === String(v);
      const ideas = mine && k === 'nc_ideas' && ncStamping && !ncRawOn && !same ? get.call(this, k) : null;
      const out = set.apply(this, arguments);
      try {
        if (mine) {
          if (ideas !== null) ncIdeasGone(ideas, String(v));
          if (NC_PROJECT_KEY.test(k)) ncSyncSoon(); else if (!same) ncStamp(k);
        }
      } catch (e) {}
      return out;
    };
    const del = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (k) {
      if (ncMe && !ncRawOn && this === window.localStorage) { const to = ncWhere(String(k)); if (to !== String(k)) { if (to) del.call(this, to); return; } }
      const had = this === window.localStorage && typeof k === 'string' && NC_SYNC_KEYS.indexOf(k) >= 0 && this.getItem(k) !== null;
      const out = del.apply(this, arguments);
      try { if (had) ncStamp(k); } catch (e) {}
      return out;
    };
  } catch (e) {}
})();
ncShareBoot();
async function ncSyncBoot() {
  if (!ncSyncOn()) return;
  if (ncCode() && !localStorage.getItem('nc_data_of')) ncSwitchTo(ncCode());
  setTimeout(function () { ncOldWork().catch(function () {}); }, 2500);
  window.addEventListener('pagehide', () => {
    if (!ncPushTimer || !ncKey() || !navigator.sendBeacon || ncForeign()) return;
    /* Once a minute is enough for somebody going from page to page. */
    if (Date.now() - (Number(localStorage.getItem('nc_beacon_at')) || 0) < 60000) return;
    if (ncUnheld()) return;
    const p = ncPending();
    if (!p) return;
    /* SENT IS NOT SAVED. Nobody hears the answer to this one, so nothing is written
       down as done: the next page looks again, and the server does not write the
       same thing twice. As plain text, because a browser asks permission before it
       sends JSON to another address, and a page that is closing never gets it. */
    if (navigator.sendBeacon(ncServer() + '/save',
      new Blob([JSON.stringify({ key: ncKey(), data: p.data })], { type: 'text/plain' }))) {
      try { localStorage.setItem('nc_beacon_at', String(Date.now())); } catch (e) {}
    }
  });
  /* No account, nothing to fetch — and none is made for looking. Fetched once
     every few minutes, not on every page of the same visit. */
  if (!ncKey() || !ncMayTalk()) return;
  try {
    let at = 0;
    try { at = parseInt(sessionStorage.getItem('nc_pulled_at') || '0', 10) || 0; } catch (e) {}
    if (Date.now() - at < 180000) return;
    await ncPull();
    try { sessionStorage.setItem('nc_pulled_at', String(Date.now())); } catch (e) {}
    /* Something on this device the server has not got: older than this visit. */
    if (ncPending()) ncSyncSoon();
  } catch (e) { console.warn('sync unavailable — staying local', e); }
}
window.ncCreateAccount = ncCreateAccount; window.ncSignIn = ncSignIn;
window.ncPull = ncPull; window.ncPush = ncPush; window.ncSyncOn = ncSyncOn;
window.ncKey = ncKey; window.ncCode = ncCode;
/* account.js talks to the same worker through the same address override, so
   it needs the same wrapper rather than a second copy of the base-URL logic
   that could drift from this one. */
window.ncApi = ncApi;

function refreshPanels() {
  const pts = getPtsLifetime();
  const ql = document.getElementById('questlist'); if (ql) ql.innerHTML = QUESTS.map(([need,name]) => pts >= need ? qName(name) + tr('ui_done') : qName(name) + ' — ' + (need - pts) + ' ' + tr('ui_go')).join('<br>');
  const al = document.getElementById('achlist'); if (al) al.innerHTML = ACHIEVEMENTS.map(([need,name]) => pts >= need ? qName(name) : tr('ui_reach').replace('{n}', need).replace('{p}', pts)).join('<br>');
  /* The questions go through ncEscape first. They are typed by the reader, but
     "their own browser" is not the whole story: parent.html shows this same
     nc_history to a parent, so an answer written to look like markup would run
     on a page somebody else is reading. */
  const hl = document.getElementById('histlist'); if (hl) ncRenderHist(hl);
}

/* THE HISTORY LIST.
   It used to group by subject, print the last three QUESTIONS of each and
   nothing else, and say "(1 chats)". Grouping is the wrong axis: somebody
   comes to this page asking "what did I ask?", which is a question about time,
   not about subject. So it is one list, newest first, each row carrying where
   it was asked, how long ago, the question, and the answer that came back —
   the answer being the part worth coming back for.

   Everything goes through ncEscape. It is the reader's own text, but
   parent.html renders this same store for somebody else, and an answer written
   to look like markup would run on their page. */
function ncRenderHist(el, most) {
  most = most || 60;
  ncHistCSS();
  let h = {};
  try { h = JSON.parse(localStorage.getItem('nc_history') || '{}') || {}; } catch (e) {}
  const rows = [];
  for (const s in h) {
    if (!Array.isArray(h[s])) continue;
    h[s].forEach((x) => { if (x && x[0]) rows.push({ where: s, q: x[0], a: x[1] || '', at: x[2] || 0 }); });
  }
  if (!rows.length) { el.innerHTML = '<p class="nc-hist-none">' + tr('ui_no_chats') + '</p>'; return; }
  /* Undated rows sort last rather than first. They are the ones written before
     this carried a time, so they really are the oldest. */
  rows.sort((a, b) => (b.at || 0) - (a.at || 0));
  el.innerHTML =
    '<p class="nc-hist-count">' + tr('hist_count').replace('{n}', rows.length) +
    ' <button type="button" class="nc-hist-clear">' + tr('hist_clear') + '</button></p>' +
    rows.slice(0, most).map((r) =>
      '<div class="nc-hist-row">' +
        '<div class="nc-hist-meta">' + ncEscape(r.where) +
          (r.at ? ' <span>' + ncEscape(ncAgo(r.at)) + '</span>' : '') + '</div>' +
        '<div class="nc-hist-q" translate="no">' + ncEscape(r.q) + '</div>' +
        (r.a ? '<div class="nc-hist-a" translate="no">' + ncEscape(r.a) + '</div>' : '') +
      '</div>').join('') +
    (rows.length > most ? '<p><button type="button" class="nc-hist-clear nc-hist-more">Show more</button></p>' : '');
  const more = el.querySelector('.nc-hist-more');
  if (more) more.addEventListener('click', function () { ncRenderHist(el, most + 60); });
  const clear = el.querySelector('.nc-hist-clear');
  if (clear) clear.addEventListener('click', function () {
    if (!confirm(tr('hist_clear_sure'))) return;
    try { localStorage.removeItem('nc_history'); } catch (e) {}
    ncRenderHist(el);
  });
}
window.ncRenderHist = ncRenderHist;

/* The rows are built here, so they are styled here — splitting the two across
   nova.js and history.html is how you get a page that renders but looks like
   nothing. Injected on first render rather than at load, because every page
   loads nova.js and only one of them has a history list.

   Colours come from currentColor and the theme variables, not from hexes: this
   list has to read in light mode, in dark mode and under all nine cyber
   skins. */
function ncHistCSS() {
  if (document.getElementById('nc-hist-css')) return;
  const s = document.createElement('style');
  s.id = 'nc-hist-css';
  s.textContent = [
    '.nc-hist-count{display:flex;align-items:center;justify-content:space-between;gap:12px;',
    '  flex-wrap:wrap;margin:0 0 14px;font-size:.85rem;opacity:.7}',
    '.nc-hist-clear{font:inherit;cursor:pointer;padding:5px 12px;border-radius:999px;',
    '  background:transparent;color:inherit;opacity:.85;',
    '  border:1px solid color-mix(in srgb,currentColor 28%,transparent)}',
    '.nc-hist-clear:hover{opacity:1;background:color-mix(in srgb,currentColor 8%,transparent)}',
    '.nc-hist-row{padding:13px 0;border-top:1px solid color-mix(in srgb,currentColor 12%,transparent)}',
    '.nc-hist-row:first-of-type{border-top:0}',
    '.nc-hist-meta{font-size:.7rem;text-transform:uppercase;letter-spacing:.07em;opacity:.55;',
    '  margin-bottom:5px}',
    '.nc-hist-meta span{text-transform:none;letter-spacing:0;opacity:.8}',
    '.nc-hist-meta span::before{content:"· "}',
    '.nc-hist-q{font-weight:700;line-height:1.45}',
    /* The answer is the reason to come back, but it is a stored fragment, so it
       is set quieter than the question and given room to wrap rather than
       being cut again at render time. */
    '.nc-hist-a{margin-top:5px;opacity:.72;line-height:1.6;font-size:.92rem;',
    '  white-space:pre-wrap;overflow-wrap:anywhere}',
    '.nc-hist-none{opacity:.7;line-height:1.7;margin:0}'
  ].join('');
  document.head.appendChild(s);
}

/* "3 days ago" without pulling in a date library, and without pretending to
   more precision than a stored millisecond deserves. */
function ncAgo(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 90) return tr('ago_now');
  const m = Math.round(s / 60);
  if (m < 60) return tr('ago_min').replace('{n}', m);
  const hr = Math.round(m / 60);
  if (hr < 24) return tr('ago_hour').replace('{n}', hr);
  const d = Math.round(hr / 24);
  if (d < 30) return tr('ago_day').replace('{n}', d);
  return new Date(ts).toLocaleDateString(window.NC_LOCALE);
}
window.ncAgo = ncAgo;
/* ===== PASTED-TWICE REPAIR =====
   When a file is pasted into itself rather than over itself, the browser does
   not complain: it drops the second <!DOCTYPE> and <head>, and quietly appends
   the second body to the first. You get two of every heading, two of every
   button, and — the part nobody guesses from looking at it — a page where
   half the buttons do nothing. Every script in the file runs twice, and both
   runs call getElementById, which always returns the FIRST match. So the
   handlers all pile onto the top copy while the copy you scrolled down to and
   clicked has none. "Sign in does nothing" is this bug.

   So: keep the first of everything, delete the rest, and say out loud that the
   file needs re-uploading — because this only papers over it in the browser,
   the file on the server is still wrong. */
function dedupeChrome() {
  const bars = document.querySelectorAll('.sidebar');
  const doubled = bars.length > 1;
  for (let i = 1; i < bars.length; i++) bars[i].remove();
  const badges = document.querySelectorAll('#ncpts');
  for (let i = 1; i < badges.length; i++) badges[i].remove();
  if (!doubled) return;

  // whole page bodies, not just the sidebar
  ['.main', '.orb', '#boot'].forEach(sel => {
    const els = document.querySelectorAll(sel);
    for (let i = 1; i < els.length; i++) els[i].remove();
  });
  /* Anything left over with an id that already appeared is a duplicate by
     definition — ids are unique or they are not ids. Removing the later ones
     leaves exactly the copy the scripts are wired to. */
  const seen = {};
  let extra = 0;
  document.querySelectorAll('[id]').forEach(el => {
    if (!el.isConnected) return;
    if (seen[el.id]) { el.remove(); extra++; } else seen[el.id] = true;
  });

  console.warn('This page\'s markup appears ' + (bars.length) + ' times. Removed the extra copies ' +
    '(' + extra + ' duplicate ids). The file on the server still has it twice — re-upload it, ' +
    'replacing the whole file instead of pasting on the end.');

  const bar = document.createElement('div');
  bar.id = 'ncdupwarn';
  bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:9px 14px;' +
    'background:#7a1030;color:#ffe3ec;font:600 13px/1.5 system-ui,sans-serif;text-align:center';
  bar.innerHTML = 'This page was uploaded twice in one file, so everything on it appeared twice. ' +
    'It has been patched in your browser — re-upload the page and <b>replace</b> the whole file to fix it properly. ' +
    '<span id="ncdupx" style="cursor:pointer;text-decoration:underline;margin-left:8px">dismiss</span>';
  document.body.appendChild(bar);
  const x = document.getElementById('ncdupx');
  if (x) x.onclick = () => bar.remove();
}

/* ---- the mark ----
   One logo file, put on every page from here rather than pasted into nine
   sidebars — the site had no logo at all and no favicon, so every tab showed a
   blank page icon and nothing on screen said whose site this was. */
function ncBrand() {
  if (!document.querySelector('link[rel="icon"]')) {
    const ic = document.createElement('link');
    ic.rel = 'icon'; ic.type = 'image/svg+xml'; ic.href = 'logo.svg';
    document.head.appendChild(ic);
  }
  const bar = document.querySelector('.sidebar');
  if (!bar || document.getElementById('ncbrand')) return;
  const a = document.createElement('a');
  a.id = 'ncbrand';
  a.href = 'index.html';
  /* Not a nav link: it sits above them and must not pick up the hover slide
     and the cyan underline the links have, or it reads as another page. */
  /* The padding and the logo ride the rail's fit scale — see ncRailFit(). The
     brand is 50px of a 600px-tall rail, which is a whole navigation link, and
     a rail that shrinks everything except its own name looks like a mistake
     rather than a decision. */
  a.style.cssText = 'display:flex;align-items:center;gap:9px;text-decoration:none;' +
    'padding:calc(4px * var(--ncz,1)) 20px calc(16px * var(--ncz,1));';
  a.innerHTML =
    '<img src="logo.svg" alt="" width="30" height="30" style="flex:0 0 auto;' +
      'width:calc(30px * var(--nct,1));height:calc(30px * var(--nct,1));' +
      'filter:drop-shadow(0 0 10px rgba(0,240,255,0.35))">' +
    '<span style="font-size:calc(1.18rem * var(--nct,1));font-weight:800;letter-spacing:-0.5px;color:var(--nc-text,#EAF2FF);' +
    'font-family:Segoe UI,-apple-system,sans-serif" translate="no">Nova<span style="color:var(--nc-cyan,#00F0FF)">Clip</span></span>';
  bar.insertBefore(a, bar.firstChild);
}


/* THE MINI AI IS GONE.
   The n8n chat widget used to float on every page, bottom right. It is
   removed along with the Nova pill: two assistants on one page, neither of
   which was asked for, both of which had to be dismissed. What replaces both
   is nova-ask.js — one prompt, once, three seconds in, that takes you where
   you asked to go. See that file for what it does instead.

   nc_history is still written by ai.html, so the Family Dashboard's count of
   AI chats is unaffected by this removal. */


/* ============================================================================
   SCREEN TIME
   ============================================================================
   Ninety minutes of use, then the site locks for fifteen and the budget
   resets. Both numbers are constants below because they are the sort of thing
   that gets argued about.

   It counts ACTIVE time, not wall-clock time. A tab left open on a second
   monitor all afternoon would otherwise burn the whole budget without anyone
   looking at it, and a limit that punishes you for forgetting to close a tab
   is one people learn to resent rather than respect. So the clock only runs
   while the tab is visible AND something has been touched in the last minute.

   Honest note for whoever maintains this: a browser-side limit is a nudge, not
   a lock. Clearing site data resets it, and anyone determined will work that
   out. Enforcing it properly needs an account and a server, which this site
   deliberately does not have. It is here to help someone who wants the help.
   ============================================================================ */
const NC_ST_BUDGET = 90 * 60 * 1000;   // 1 h 30 m of use
const NC_ST_BREAK  = 15 * 60 * 1000;   // then locked for 15 minutes
const NC_ST_IDLE   = 60 * 1000;        // no interaction for this long = not using it
/* 120 days, not 30. The parent dashboard reads a week and a month out of this
   log, which is what 30 was sized for; the daily streak counts backwards
   through the same log, and a 30-day ceiling on the history is a 30-day
   ceiling on the longest streak anybody can be shown to be holding. Four
   months of {ms,breaks} pairs is about 5KB. */
const NC_ST_KEEP   = 120;              // days of history to keep

/* ----------------------------------------------------------------------------
   THE DAY BOOK

   The clock above only ever knew about the stretch in front of it: minutes
   since the last break, wiped the moment a break began. That is all it needs to
   enforce a limit, and it is nothing at all for a parent, who is not asking
   "how long right now" but "how much this week, and is it going up".

   So each tick also banks its milliseconds against today's date, and a break
   increments today's count when it starts. Thirty days, then the oldest day
   falls off — long enough to see a trend, short enough that this stays a small
   string in localStorage.

   Local dates on purpose: a parent reading "Tuesday" means the Tuesday the
   household had, not a UTC day that ends at 1am in Lisbon.
   ---------------------------------------------------------------------------- */
/* Is anything actually playing? Used by the clock above to tell watching apart
   from idling.

   Muted media does not count, and nor does the site's own background video by
   id. Both for the same reason: a silent loop that plays itself is not somebody
   watching. pricing.html autoplays a muted clip behind its scanner, and the
   video background loops forever on every page — either of those would hold
   the clock open on an empty room, which is the one thing this measurement
   must never do. Sound playing is a person listening. */
function ncMediaPlaying() {
  try {
    const m = document.querySelectorAll('video,audio');
    for (let i = 0; i < m.length; i++) {
      if (m[i].id === 'ncbgvid') continue;
      if (!m[i].paused && !m[i].ended && m[i].currentTime > 0 && !m[i].muted) return true;
    }
    /* and in the panels: the editor and the photo tool are pages in a frame */
    const f = document.querySelectorAll('iframe');
    for (let i = 0; i < f.length; i++) {
      let inner = null; try { inner = f[i].contentWindow && f[i].contentWindow.ncMediaPlaying; } catch (e) {}
      if (inner && f[i].offsetWidth && inner()) return true;
    }
  } catch (e) {}
  return false;
}

function ncStDay(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
    '-' + String(d.getDate()).padStart(2, '0');
}

function ncStRead() {
  try { return JSON.parse(localStorage.getItem('nc_st_log') || '{}') || {}; }
  catch (e) { return {}; }
}

function ncStLog(ms, breaks) {
  const log = ncStRead();
  const k = ncStDay();
  const day = log[k] || { ms: 0, breaks: 0 };
  day.ms += ms || 0;
  day.breaks += breaks || 0;
  log[k] = day;

  const keys = Object.keys(log).sort();
  while (keys.length > NC_ST_KEEP) delete log[keys.shift()];

  try { localStorage.setItem('nc_st_log', JSON.stringify(log)); } catch (e) {}
}

/* The last n days, oldest first, with the gaps filled in — a day nobody opened
   the site has no entry, and a chart with Wednesday missing is a lie about
   Wednesday rather than a gap in it. */
function ncScreenLog(days) {
  const log = ncStRead();
  const out = [];
  for (let i = (days || 7) - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const k = ncStDay(d);
    const e = log[k] || { ms: 0, breaks: 0 };
    out.push({ day: k, date: d, ms: e.ms || 0, breaks: e.breaks || 0 });
  }
  return out;
}
window.ncScreenLog = ncScreenLog;
/* Today's minutes as the daily limit counts them: see ncScreenTimeReset. */
function ncStToday() {
  const day = ncStDay(), all = (ncStRead()[day] || { ms: 0 }).ms || 0;
  let spared = null;
  try { spared = JSON.parse(localStorage.getItem('nc_st_spared') || 'null'); } catch (e) {}
  return Math.max(0, all - (spared && spared.day === day && spared.ms > 0 ? spared.ms : 0));
}

function ncScreenTime() {
  const get = (k, d) => { let v = 0; try { v = +localStorage.getItem(k); } catch (e) {} return isFinite(v) && v ? v : d; };
  const set = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };

  let lastTouch = Date.now();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev =>
    addEventListener(ev, () => { lastTouch = Date.now(); }, { passive: true }));
  window.ncTouched = () => { lastTouch = Date.now(); };        /* from a page inside this one */

  const badge = document.createElement('div');
  badge.id = 'ncst';
  badge.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:9990;padding:7px 13px;' +
    'border-radius:999px;font:600 12px/1 system-ui,sans-serif;letter-spacing:.02em;' +
    'border:1px solid rgba(255,255,255,0.14);background:rgba(8,11,20,0.82);color:#8A97B4;' +
    'backdrop-filter:blur(10px);pointer-events:none;display:none';
  document.body.appendChild(badge);

  let veil = null;
  /* A LINK TO A SCREEN NOBODY CAN SUMMON ON PURPOSE.
     The break screen only appears after ninety minutes of real use, which
     makes it the hardest thing on the site to look at — and it is one of the
     first things a parent, a reviewer or anybody being shown the product asks
     to see. ?lock=preview puts it up on any page.

     A preview and not a lock: it never writes nc_st_lock, so nobody's budget
     is spent and nobody is shut out of the site by following a link. It says
     it is a preview on its face and it closes on a click or on Escape, both
     of which the real one deliberately does not do. */
  const PREVIEW = /[?&](?:lock|screenlock)=(?:1|preview|on)\b/i.test(location.search);
  let preview = false, previewUntil = 0;

  function lockScreen(until, isPreview) {
    if (veil) return;
    veil = document.createElement('div');
    veil.id = 'ncstlock';
    veil.setAttribute('role', 'dialog'); veil.setAttribute('aria-modal', 'true');
    try { if (window.ncFloatClose) window.ncFloatClose(); } catch (e) {}
    veil.style.cssText = 'position:fixed;inset:0;z-index:2147483150;display:grid;place-items:center;' +
      'background:rgba(4,6,12,0.97);backdrop-filter:blur(14px);color:#EAF2FF;text-align:center;' +
      'padding:26px;font-family:system-ui,sans-serif';
    veil.innerHTML =
      '<div style="max-width:340px">' +
      '<div style="font-size:44px;margin-bottom:14px">⏸</div>' +
      '<h2 style="font-size:1.5rem;font-weight:650;letter-spacing:-.02em">' + tr('ui_break_t') + '</h2>' +
      '<p style="color:#8A97B4;margin-top:12px;font-size:15px;line-height:1.6">' +
      tr('ui_break_b') + '</p>' +
      '<div id="ncstcd" style="margin-top:22px;font:700 34px/1 ui-monospace,monospace;' +
      'background:linear-gradient(110deg,#7C5CFF,#00E5FF);-webkit-background-clip:text;' +
      'background-clip:text;color:transparent">15:00</div>' +
      (isPreview
        ? '<p style="margin-top:26px;color:#5D6A88;font-size:12.5px;line-height:1.7">' +
          'Preview. The real one appears after <b>1 h 30 m</b> of use and cannot be closed ' +
          'until the fifteen minutes are up.<br><button id="ncstclose" style="margin-top:12px;' +
          'padding:9px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.2);' +
          'background:transparent;color:#EAF2FF;font:600 13px system-ui,sans-serif;cursor:pointer">' +
          'Close the preview</button></p>'
        : '') +
      '</div>';
    document.body.appendChild(veil);
    document.body.style.overflow = 'hidden';
    if (isPreview) {
      const shut = () => { preview = false; unlockScreen(); };
      const btn = veil.querySelector('#ncstclose');
      if (btn) btn.onclick = shut;
      veil.addEventListener('click', (e) => { if (e.target === veil) shut(); });
      addEventListener('keydown', function esc(e) {
        if (e.key === 'Escape') { shut(); removeEventListener('keydown', esc); }
      });
    }
  }
  function unlockScreen() {
    if (!veil) return;
    veil.remove(); veil = null;
    document.body.style.overflow = '';
  }

  const mmss = ms => {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  /* THE PARENT'S PAGES ARE NOT THE CHILD'S TIME. The break screen covered the
     PIN box, with the button that ends it behind it, and a parent's own minutes
     were counted as the child's. The help pages are never closed either. */
  const FREE = /(^|\/)(parent|shield|report|privacy|terms|privacy-id|privacy-pt|terms-id|pricing|verify|offline|404)\.html$/i.test(ncPagePath());

  let last = Date.now();
  /* THE SAME SECOND IS COUNTED ONCE. Two windows side by side each added their own, and an
     hour's limit was over in half an hour. nc_st_last is up to when any window has counted. */
  function fresh(now) {
    const by = get('nc_st_last', 0), from = by > last && by <= now ? by : last;
    last = now; set('nc_st_last', now);
    return Math.max(0, Math.min(now - from, 10000));             // a sleeping laptop must not bill hours
  }
  function tick() {
    const now = Date.now();

    /* The preview runs its own countdown and bills nothing. It is checked
       first because the line below this block would otherwise take the veil
       straight back down again — tick() removes any lock the clock did not
       ask for, which is correct for the real one and wrong for this. */
    if (preview) {
      const cd = document.getElementById('ncstcd');
      if (cd) cd.textContent = mmss(previewUntil - now);
      if (now >= previewUntil) { preview = false; unlockScreen(); }
      last = now;
      return;
    }
    if (FREE) { unlockScreen(); badge.style.display = 'none'; last = now; return; }

    /* OWNER MODE HAS NO 1 h 30 m BREAK. Asked for in so many words. The
       minutes are still banked (the streak and the parent charts read them),
       but no lock is ever set, any lock already running is lifted, and the
       last-ten-minutes badge never shows.  */
    let owner = false;
    try { owner = !!ncOwnerSession(); } catch (e) {}
    if (owner) {
      if (get('nc_st_lock', 0)) { set('nc_st_lock', 0); }
      unlockScreen();
      badge.style.display = 'none';
      const on = !document.hidden && ((now - lastTouch) < NC_ST_IDLE || ncMediaPlaying());
      if (!on) last = now;
      if (on) { ncStLog(fresh(now), 0); try { ncStreakCheck(); } catch (e) {} }
      set('nc_st_used', 0);
      return;
    }

    let lockUntil = get('nc_st_lock', 0);
    /* A break is fifteen minutes. One that ends later than that was written while this
       device's clock was wrong, and stood there for days. */
    if (lockUntil - now > NC_ST_BREAK) { lockUntil = now + NC_ST_BREAK; set('nc_st_lock', lockUntil); }

    if (now < lockUntil) {
      lockScreen(lockUntil);
      const cd = document.getElementById('ncstcd');
      if (cd) cd.textContent = mmss(lockUntil - now);
      badge.style.display = 'none';
      last = now;
      return;
    }
    unlockScreen();

    /* Only bill time that was actually spent using the site.

       WATCHING COUNTS AS USING. The clause after the idle check is new, and it
       is here because the daily streak reads this same measurement: somebody
       watching back a four-minute edit, or a tutorial, touches nothing for
       four minutes and used to be billed as idle for all of it. That is wrong
       for the streak and it was always wrong for the limiter too — a teenager
       watching video on the site is using the site. */
    const active = !document.hidden &&
      ((now - lastTouch) < NC_ST_IDLE || ncMediaPlaying());
    if (!active) { last = now; badge.style.display = 'none'; return; }
    const delta = fresh(now);

    /* A REST ALREADY TAKEN COUNTS. Eighty minutes in the morning and ten in the
       evening used to be a forced break. As long away as the break is, and it starts
       again from nothing. */
    if (now - get('nc_st_seen', now) >= NC_ST_BREAK) set('nc_st_used', 0);
    set('nc_st_seen', now);
    const used = get('nc_st_used', 0) + delta;
    set('nc_st_used', used);
    ncStLog(delta, 0);              // banked per day, so a parent can see a week
    /* The one thing that moves the streak. Checked here rather than on its own
       interval, so there is exactly one clock on the site. */
    try { ncStreakCheck(); } catch (e) {}

    const left = NC_ST_BUDGET - used;
    if (left <= 0) {
      set('nc_st_lock', now + NC_ST_BREAK);
      set('nc_st_used', 0);
      ncStLog(0, 1);                // a break starts here
      return;
    }
    /* The badge only appears in the last ten minutes. A countdown visible the
       whole time is a nag; one that appears near the end is information. */
    if (left < 10 * 60 * 1000) {
      badge.style.display = 'block';
      badge.textContent = tr('ui_left').replace('{t}', mmss(left));
      badge.style.color = left < 60000 ? '#FFB443' : '#8A97B4';
    } else {
      badge.style.display = 'none';
    }
  }

  if (PREVIEW) {
    preview = true;
    previewUntil = Date.now() + NC_ST_BREAK;
    lockScreen(previewUntil, true);
  }
  tick();
  setInterval(tick, 1000);
  window.ncScreenTimeReset = function () {   // for the parent page
    preview = false;
    set('nc_st_used', 0); set('nc_st_lock', 0); unlockScreen();
    /* The daily limit reads the day's log, and the log stays as it was: it is
       what a parent looks at. What was used until now is set aside instead. */
    const day = ncStDay();
    set('nc_st_spared', JSON.stringify({ day: day, ms: (ncStRead()[day] || { ms: 0 }).ms || 0 }));
  };
  /* Same screen, from the console or from a button on the Family Dashboard,
     for anybody who would rather not edit the address. */
  window.ncScreenTimePreview = function () {
    preview = true;
    previewUntil = Date.now() + NC_ST_BREAK;
    lockScreen(previewUntil, true);
  };
}


/* ============================================================================
   PROFILE — a name and a face
   ============================================================================
   Both live in this browser and nowhere else. There is no server here, so a
   profile picture cannot be seen by anyone but you — which is also why an
   uploaded image is safe to allow: it never leaves the device.

   The name goes through ncModerate() before it is accepted. On a site for
   13-18s a display name is the one piece of free text that follows you around,
   and it is worth checking once at the point of entry.
   ============================================================================ */
/* THE FIRST ONE IS THE DEFAULT: an account that has never chosen a face gets
   NC_AVATARS[0]. That was the unicorn; it is the game controller now, and
   the unicorn has taken the controller's old place in the list, so all
   eighteen are still there to pick. Somebody who chose the unicorn keeps
   it — their choice is stored, and only "never chose" reads this. */
const NC_AVATARS = ['\u{1F3AE}','\u{1F98A}','\u{1F431}','\u{1F438}','\u{1F419}','\u{1F41D}',
  '\u{1F680}','\u{1F30D}','\u{26A1}','\u{1F525}','\u{1F308}','\u{1F984}',
  '\u{1F3A7}','\u{1F3AC}','\u{1F4F8}','\u{1F3A8}','\u{2B50}','\u{1F36A}'];

/* ============================================================================
   THE AVATAR SHOP
   ============================================================================
   The eighteen above stay free and always will — an account with no name and
   no photo still has to have a face, and charging for that would be charging
   for the floor.

   These are the ones you buy, and they are not emoji: avatar3d.js builds each
   one as actual geometry — little round characters, big head, stubby body, two
   feet — and draws it with the same software renderer the home-page mark uses.

   Each gets exactly ONE distinguishing feature, because at 40 pixels two is
   mud. That feature is the rarity ladder: a one-star is bare-headed, a
   five-star wears a crown, carries a trophy or has the nova over its head. You
   can tell which somebody has from across a room without reading a number. The prices are set against what the site
   actually pays out — the Basic Certificate needs 150 NovaCoins, so a one-star
   avatar at 150 is "about an afternoon" and the five-star at 5000 is a long
   way past the Master Certificate. Nothing here is on the critical path of
   anything: every one of them is a picture.
   ========================================================================== */
const NC_AVATAR_SHOP = [
  { m:'rookie',  s:1, c:150 },  { m:'blocky',  s:1, c:150 },
  { m:'capper',  s:1, c:150 },  { m:'horned',  s:1, c:150 },
  { m:'eared',   s:2, c:400 },  { m:'antenna', s:2, c:400 },
  { m:'hooper',  s:2, c:400 },  { m:'sparky',  s:2, c:400 },
  { m:'astro',   s:3, c:900 },  { m:'winger',  s:3, c:900 },
  { m:'jewel',   s:3, c:900 },  { m:'devil',   s:3, c:900 },
  { m:'caped',   s:4, c:2000 }, { m:'starlet', s:4, c:2000 },
  { m:'haloed',  s:4, c:2000 },
  { m:'king',    s:5, c:5000 }, { m:'champ',   s:5, c:5000 },
  { m:'nova',    s:5, c:5000 }
];

function ncAvatarsOwned() {
  try { return JSON.parse(localStorage.getItem('nc_avatars') || '[]') || []; } catch (e) { return []; }
}
function ncAvatarShopRow(id) {
  for (var i = 0; i < NC_AVATAR_SHOP.length; i++) if (NC_AVATAR_SHOP[i].m === id) return NC_AVATAR_SHOP[i];
  return null;
}
/* Free ones are owned by definition; bought ones are owned once recorded. */
function ncOwnsAvatar(v) {
  return NC_AVATARS.indexOf(v) >= 0 || ncAvatarsOwned().indexOf(v) >= 0;
}
/* Returns true only if it actually bought something, so the caller cannot
   hand out an avatar on the strength of a failed purchase. */
function ncBuyAvatar(id) {
  const row = ncAvatarShopRow(id);
  if (!row || ncOwnsAvatar(id)) return false;
  if (!spendPts(row.c)) return false;
  const owned = ncAvatarsOwned();
  owned.push(id);
  try { localStorage.setItem('nc_avatars', JSON.stringify(owned)); } catch (err) {}
  if (typeof ncSyncSoon === 'function') ncSyncSoon();
  return true;
}
window.ncOwnsAvatar = ncOwnsAvatar;
window.ncBuyAvatar = ncBuyAvatar;

function ncName()   { return localStorage.getItem('nc_name') || ''; }
/* The raw stored value: an emoji, a model id, or a data: URL from an upload. */
function ncAvatarRaw() { return localStorage.getItem('nc_avatar') || NC_AVATARS[0]; }

/* WHAT EVERY OTHER PAGE ASKS FOR, and why it is not the raw value.
   A model is stored as an id — "saturn" is nine bytes and recolours itself when
   the category changes, where a baked PNG is forty kilobytes that does not. But
   the places that show an avatar (this rail, a comment on community.html, a
   gift box) already branch on whether the value starts with "data:", because
   an uploaded photo has always been a data URL. Handing them a baked sprite
   means all of them keep working with no change at all.

   If avatar3d.js has not landed yet, a model id would otherwise render as the
   literal word "saturn", so it falls back to a star until it has. */
function ncAvatar() {
  const v = ncAvatarRaw();
  if (ncAvatarShopRow(v)) {
    try { return window.NC_AV3D ? NC_AV3D.sprite(v, 72) : '\u2B50'; } catch (e) { return '\u2B50'; }
  }
  return v;
}
window.ncAvatarRaw = ncAvatarRaw;

function ncProfile() {
  /* PUBLISHED BEFORE THE EARLY RETURN, and that matters. The dialog is defined
     inside this function, and this function gives up immediately on a page with
     no .sidebar — which is trends.html, the Studio, where most of the time is
     spent. Exposing it after the return meant the one page that most needed
     another way in was the one page that did not get one. */
  window.ncOpenProfile = openProfile;
  const sb = document.querySelector('.sidebar');
  if (!sb || document.getElementById('ncprof')) return;

  /* ---------------------------------------------------------------------
     THE FOOT OF THE RAIL
     ---------------------------------------------------------------------
     Two cards pinned to the bottom, copied from the Trend Spotter page: what
     you have earned, and who you are. The profile used to sit at the very
     top, above the logo, which is the one spot on the page nobody looks for
     it — and it pushed the navigation down by its own height on every screen.

     margin-top:auto on the wrapper is what pins it. The rail's .themewrap had
     that too; two elements both claiming the free space would have split it
     and left a gap between them, so that one gives it up below.
     --------------------------------------------------------------------- */
  const foot = document.createElement('div');
  foot.id = 'ncfoot';

  const coins = document.createElement('a');
  coins.id = 'nccoins';
  coins.href = 'progress.html';   // the page that explains where they came from

  const box = document.createElement('button');
  box.id = 'ncprof';
  box.type = 'button';

  function paintCoins() {
    coins.innerHTML =
      '<span class="ncfi">' + ncCoinMark(22) + '</span>' +
      /* Translated now. It was left in English on the grounds that it is the
         product's own name for them — but it is the label under a number
         somebody is reading, not a logo, and it was the last English word in
         the rail. data-t so a language switch repaints it without a reload. */
      '<span class="ncfb"><b>' + getPts().toLocaleString(window.NC_LOCALE) +
      '</b><i data-t="ui_novacoins">' + tr('ui_novacoins') + '</i></span>';
  }

  function paint() {
    const pic = ncAvatar();
    const face = pic.startsWith('data:')
      ? '<img src="' + pic + '" alt="" class="ncav">'
      : '<span class="ncav ncave">' + pic + '</span>';
    /* The second line is the connected channel when there is one — that is
       the thing worth knowing at a glance, and it is what certificates get
       issued in the name of. Otherwise it names the product, as on Trend
       Spotter, rather than sitting empty. */
    let channel = '';
    try {
      const y = JSON.parse(localStorage.getItem('nc_yt') || 'null');
      if (y && y.channel) channel = String(y.channel);
    } catch (e) {}
    box.innerHTML = face + '<span class="ncfb"><b' + (ncName() ? '' : ' data-t="ui_set_name"') + '>' +
      (ncName() ? ncName().replace(/[<>&"']/g, '') : tr('ui_set_name')) + '</b><i' + (channel ? '' : ' data-t="ui_creator"') + '>' +
      (channel ? channel.replace(/[<>&"']/g, '') : tr('ui_creator')) + '</i></span>';
  }

  /* WHAT THEY SAID THEY MAKE, WHERE THEY CAN SEE IT.
     The category steers the Ask card's shortcuts, Trend Spotter's first
     search and every AI prompt on the site, so a reader getting answers bent
     towards Gaming deserves to be able to see WHY, in one glance, and change
     it in one click. Hidden state that quietly changes the answers is the
     thing to avoid here — it is the difference between a site that knows you
     and a site that is behaving strangely.

     It also gives somebody who skipped the first-run question a standing
     offer rather than a dialog they have to be shown twice. */
  const cat = document.createElement('a');
  cat.id = 'nccat';
  cat.href = 'categories.html';

  function paintCat() {
    const C = window.NC_CATEGORY;
    const has = C && C.get();
    cat.innerHTML =
      '<span class="ncfi">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/>' +
        '<rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>' +
        '</svg></span>' +
      /* data-t on both lines, so switching language repaints the card without
         a reload. The key is only put on the name when the category is one of
         ours — a written-in one has no key, and stamping a made-up one would
         leave the pass looking up a string that does not exist. */
      '<span class="ncfb"><b' +
        (has && C.presetOf && C.presetOf() ? ' data-t="ccat_' + C.get() + '"' : '') + '>' +
        (has ? String(C.labelOf()).replace(/[<>&"']/g, '') : tr('ui_pick_cat')) +
      '</b><i data-t="categories">' + tr('categories') + '</i></span>';
  }

  paintCoins();
  paint();
  paintCat();
  foot.append(cat, coins, box);
  sb.appendChild(foot);
  box.onclick = openProfile;
  /* These three cards are the biggest block in the rail and their contents
     change while the page is open — a coin balance, a category, a name that
     might wrap to two lines. Any of those changes how much room the nav has,
     so the fit pass watches them rather than being called from each of the
     five places that repaint them. */
  ncRailWatch();
  ncRailFit();
  /* categories.js fires this when the answer changes, including from the
     first-run dialog — so the rail is right without a reload. */
  addEventListener('nc-category', paintCat);
  addEventListener('storage', paintCat);
  /* And the welcome's first step fires this. The rail is built before the
     dialog opens, so without it the card still said "Set your name" to
     somebody who had just typed theirs in. */
  addEventListener('nc-name', paint);
  addEventListener('storage', paint);
  /* Points change while the page is open — a game finishing, a quest paying
     out. The badge in the top bar already listens for this. */
  addEventListener('storage', paintCoins);
  addEventListener('nc-points', paintCoins);
  /* Until avatar3d.js lands, a bought avatar renders as a plain star — this
     is what turns it into the solid once it can be drawn. */
  addEventListener('nc-avatar-3d', paint);
  /* The solids are lit with the category's two colours, so changing category
     has to rebake them. */
  addEventListener('nc-category', function () {
    try { if (window.NC_AV3D) NC_AV3D.forget(); } catch (e) {}
    paint();
  });

  function openProfile() {
    if (document.getElementById('ncprofui')) return;
    const o = document.createElement('div');
    o.id = 'ncprofui';
    o.style.cssText = 'position:fixed;inset:0;z-index:99996;display:grid;place-items:center;' +
      'background:rgba(4,6,12,0.9);backdrop-filter:blur(10px);padding:22px;font-family:system-ui,sans-serif';
    o.innerHTML =
      /* THE DIALOG HAD TO BE ABLE TO SCROLL, AND COULD NOT.
         It is 1062px tall with the avatar shop in it, pinned to the middle of a
         fixed overlay with overflow:visible — so on any window shorter than
         about 1100px the bottom simply was not reachable. Measured at 720px,
         which is a 1080p screen at 150%: the last two shop tiers AND the Save
         button were below the fold with no way to get to them. That is why the
         avatars could not be bought.

         A flex column with a scrolling middle fixes it properly rather than by
         making the overlay scroll: the heading stays put, the body scrolls, and
         Save and Cancel stay on screen where they can always be pressed. */
      '<div style="width:100%;max-width:400px;background:#0C1220;border:1px solid rgba(255,255,255,0.12);' +
      'border-radius:20px;padding:26px;color:#EAF2FF;display:flex;flex-direction:column;' +
      'max-height:calc(100vh - 44px);box-sizing:border-box">' +
      '<h2 style="font-size:1.25rem;font-weight:650;margin-bottom:16px;flex:0 0 auto">' + tr('ui_profile') + '</h2>' +
      /* everything between the heading and the buttons scrolls */
      '<div id="ncpbody" style="flex:1 1 auto;overflow-y:auto;min-height:0;margin:0 -4px;padding:0 4px">' +
      '<label style="display:block;font-size:12.5px;color:#8A97B4;margin-bottom:6px">' + tr('ui_name') + '</label>' +
      '<input id="ncpname" maxlength="20" placeholder="' + tr('ui_name_ph') + '" ' +
      'style="width:100%;padding:11px 13px;border-radius:11px;border:1px solid rgba(255,255,255,0.14);' +
      'background:rgba(255,255,255,0.04);color:#EAF2FF;font:inherit;font-size:15px">' +
      '<p id="ncperr" style="color:#FF6B9D;font-size:13px;margin-top:7px;display:none"></p>' +
      '<label style="display:block;font-size:12.5px;color:#8A97B4;margin:18px 0 8px">' + tr('ui_picture') + '</label>' +
      '<div id="ncpavs" style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px"></div>' +
      /* The shop. Below the free set and visibly separate from it, because the
         difference between "yours already" and "costs 900" is the only thing
         somebody needs to understand here. */
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin:20px 0 2px">' +
      '<label style="font-size:12.5px;color:#8A97B4">' + tr('ui_av_shop') + '</label>' +
      '<span id="ncavbal" style="font-size:12px;color:#FFD36E"></span></div>' +
      '<div id="ncavprev" style="display:none;margin:6px 0 2px"></div>' +
      '<div id="ncavshop"></div>' +
      '<div id="ncavbuy" style="display:none;margin-top:10px;padding:11px 12px;border-radius:12px;' +
      'background:rgba(255,211,110,0.08);border:1px solid rgba(255,211,110,0.28)"></div>' +
      '<label style="display:block;margin-top:12px;font-size:12.5px;color:#8A97B4">' +
      tr('ui_or_own') + ' <input type="file" id="ncpfile" accept="image/*" style="display:block;margin-top:6px;font-size:12px"></label>' +
      '<p style="color:#8A97B4;font-size:12px;margin-top:10px;line-height:1.5">' +
      tr('ui_local_only') + '</p>' +
      /* The honest answer to "is any of this still a demo?", asked rather
         than assumed. Collapsed, because most readers never need it. */
      '<details style="margin-top:20px;border-top:1px solid rgba(255,255,255,0.1);padding-top:14px">' +
      '<summary style="cursor:pointer;font-size:12.5px;color:#8A97B4;list-style:none">' +
      'Is anything still a demo? <span style="color:#00E5FF">Check now</span></summary>' +
      '<div id="ncdiag" style="font-size:12px;line-height:1.5;margin-top:11px;color:#8A97B4">Checking…</div>' +
      '</details>' +
      '</div>' +
      '<div style="display:flex;gap:9px;margin-top:18px;flex:0 0 auto">' +
      '<button id="ncpsave" style="flex:1;padding:12px;border:0;border-radius:12px;cursor:pointer;' +
      'background:linear-gradient(110deg,#7C5CFF,#00E5FF);color:#05070E;font:inherit;font-weight:650">' + tr('ui_save') + '</button>' +
      '<button id="ncpcancel" style="padding:12px 18px;border:1px solid rgba(255,255,255,0.14);' +
      'border-radius:12px;cursor:pointer;background:none;color:#EAF2FF;font:inherit">' + tr('ui_cancel') + '</button>' +
      '</div></div>';
    document.body.appendChild(o);

    let pick = ncAvatarRaw();
    const grid = document.getElementById('ncpavs');
    const shop = document.getElementById('ncavshop');
    const buyBar = document.getElementById('ncavbuy');
    const balEl = document.getElementById('ncavbal');

    /* A cell holds either an emoji (the free set) or a 3D model. The model is
       drawn as a baked still rather than a live canvas: eighteen spinning
       canvases is eighteen times the work for a picker most people look at for
       four seconds, and the one that is selected spins on its own below. */
    function cell(a, selected, dim, lock) {
      const row = ncAvatarShopRow(a);
      const inner = row
        ? (window.NC_AV3D
            ? '<img src="' + NC_AV3D.sprite(a, 40) + '" alt="" ' +
              'style="width:100%;height:100%;object-fit:contain;display:block;pointer-events:none">'
            : '⭐')
        : a;
      return '<button data-a="' + a + '" style="aspect-ratio:1;border-radius:11px;cursor:pointer;' +
        'font-size:19px;position:relative;line-height:1;padding:3px;overflow:hidden;' +
        'border:2px solid ' + (selected ? '#00E5FF' : 'rgba(255,255,255,0.1)') + ';' +
        'background:rgba(255,255,255,0.04)' + (dim ? ';opacity:' + dim : '') + '">' + inner +
        (lock ? '<span style="position:absolute;right:1px;bottom:0;font-size:9px">\u{1F512}</span>' : '') +
        '</button>';
    }

    /* The preview. One live canvas, showing whatever is selected, so the thing
       being bought can be seen as the solid it is rather than as a 40px still.
       Stopped and restarted on every redraw so there is never more than one
       animation loop running. */
    let stopSpin = null;
    function drawPreview() {
      const host = document.getElementById('ncavprev');
      if (!host) return;
      if (stopSpin) { stopSpin(); stopSpin = null; }
      const row = ncAvatarShopRow(pick);
      if (!row || !window.NC_AV3D) { host.style.display = 'none'; host.innerHTML = ''; return; }
      host.style.display = 'block';
      host.innerHTML = '<canvas width="96" height="96" style="width:96px;height:96px;display:block;margin:0 auto"></canvas>' +
        '<div style="text-align:center;font-size:11px;color:#FFD36E;letter-spacing:2px;margin-top:2px">' +
        '★'.repeat(row.s) + '</div>';
      stopSpin = NC_AV3D.spin(host.querySelector('canvas'), pick);
    }

    function drawAvs() {
      grid.innerHTML = NC_AVATARS.map(a => cell(a, a === pick, 0, false)).join('');
      grid.querySelectorAll('button').forEach(b =>
        b.onclick = () => { pick = b.dataset.a; buyBar.style.display = 'none'; drawAvs(); drawShop(); drawPreview(); });
    }

    function drawShop() {
      if (!shop) return;
      const owned = ncAvatarsOwned(), bal = getPts();
      if (balEl) balEl.textContent = tr('ui_av_tospend').replace('{n}', bal.toLocaleString(window.NC_LOCALE) + ' \u{1FA99}');
      const tiers = [1, 2, 3, 4, 5];
      shop.innerHTML = tiers.map(s => {
        const items = NC_AVATAR_SHOP.filter(x => x.s === s);
        if (!items.length) return '';
        return '<div style="margin-top:9px">' +
          '<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:5px">' +
            '<span style="color:#FFD36E;letter-spacing:2px">' + '★'.repeat(s) + '</span>' +
            '<span style="color:#8A97B4">' + items[0].c.toLocaleString(window.NC_LOCALE) + ' \u{1FA99}</span></div>' +
          '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:7px">' +
          items.map(x => {
            const own = owned.indexOf(x.m) >= 0;
            /* Three states and they have to look like three: yours, affordable,
               and out of reach. One dim state for the last two would make the
               shop a wall of grey with no way to tell what is close. */
            return cell(x.m, x.m === pick, own ? 0 : (bal >= x.c ? '.75' : '.32'), !own);
          }).join('') + '</div></div>';
      }).join('');

      shop.querySelectorAll('button').forEach(b => b.onclick = () => {
        const e = b.dataset.a;
        if (ncOwnsAvatar(e)) { pick = e; buyBar.style.display = 'none'; drawAvs(); drawShop(); drawPreview(); return; }
        const row = ncAvatarShopRow(e);
        if (!row) return;
        const short = row.c - getPts();
        if (short > 0) {
          /* Say how far off it is rather than just refusing. A locked thing
             with no number on it is the same as a broken button. */
          buyBar.style.display = 'block';
          /* Its stars, not its id — "nova" is the name of a mesh and means
             nothing to the person reading it. */
          buyBar.innerHTML = '<div style="font-size:12.5px;color:#EAF2FF">' +
            '<span style="color:#FFD36E;letter-spacing:2px">' + '\u2605'.repeat(row.s) + '</span> · ' +
            ncEscape(tr('ui_av_short').replace('{n}', short.toLocaleString(window.NC_LOCALE))) + '</div>';
          return;
        }
        /* ONE CLICK BUYS IT. There was a confirm step under the grid, which
           meant tapping an avatar, scrolling down to a button that had just
           appeared below the fold, and tapping again. Asked to go, and it
           should: the sum is NovaCoins, the thing bought is a picture, and the
           grid shows before you press which ones you can afford. The toast and
           the balance both change, so a mis-tap is visible immediately. */
        if (!ncBuyAvatar(e)) return;
        pick = e;
        buyBar.style.display = 'none';
        toast(tr('ui_av_got').replace('{e}', ''));
        drawAvs(); drawShop(); drawPreview();
        try { dispatchEvent(new Event('nc-avatar-changed')); } catch (err) {}
      });
    }

    drawAvs();
    drawShop();
    drawPreview();
    document.getElementById('ncpname').value = ncName();

    /* Two network calls, so it waits until the section is actually opened. */
    const diagBox = document.getElementById('ncdiag');
    const diagWrap = diagBox && diagBox.parentElement;
    if (diagWrap) diagWrap.addEventListener('toggle', function once() {
      if (!diagWrap.open) return;
      diagWrap.removeEventListener('toggle', once);
      ncDiag().then(rows => {
        diagBox.innerHTML = rows.map(r =>
          '<div style="margin-bottom:9px">' +
          '<b style="color:' + (r.live ? '#5BE49B' : '#FFB45B') + '">' +
          (r.live ? '● LIVE' : '● DEMO') + '</b> ' +
          '<span style="color:#EAF2FF">' + ncEscape(r.name) + '</span><br>' +
          ncEscape(r.detail) + '</div>').join('');
      }).catch(e => { diagBox.textContent = 'The check itself failed: ' + (e && e.message || e); });
    });

    document.getElementById('ncpfile').onchange = e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      /* Downscaled to 128px before storing: local storage is small, and a
         modern phone photo would fill it on its own. */
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const x = c.getContext('2d');
        const s = Math.max(128 / img.width, 128 / img.height);
        x.drawImage(img, (128 - img.width * s) / 2, (128 - img.height * s) / 2,
                    img.width * s, img.height * s);
        pick = c.toDataURL('image/jpeg', 0.8);
        drawAvs();
      };
      img.src = URL.createObjectURL(f);
    };

    /* Cancel has to stop the preview too, or the loop keeps running against
       a canvas that is no longer in the document. */
    document.getElementById('ncpcancel').onclick = () => { if (stopSpin) stopSpin(); o.remove(); };
    document.getElementById('ncpsave').onclick = () => {
      const v = document.getElementById('ncpname').value.trim();
      const err = document.getElementById('ncperr');
      if (v.length < 2) { err.textContent = tr('ui_name_short'); err.style.display = 'block'; return; }
      const mod = window.ncModerate ? ncModerate(v) : { ok: true };
      if (!mod.ok) { err.textContent = tr('ui_name_taken'); err.style.display = 'block'; return; }
      try {
        localStorage.setItem('nc_name', v);
        /* Belt and braces. `pick` is only ever set to something owned, but this
           is the one line that decides what the account wears, and a locked
           avatar getting saved because of some future bug up there should fail
           closed to the free set rather than hand out a 5000-coin one. */
        localStorage.setItem('nc_avatar', ncOwnsAvatar(pick) || /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(pick) ? pick : NC_AVATARS[0]);
      } catch (e) {}
      if (stopSpin) stopSpin();
      paint(); o.remove();
      try { dispatchEvent(new Event('nc-avatar-changed')); } catch (e) {}
      if (window.ncSyncSoon) ncSyncSoon();
    };
  }
}

/* ============================================================================
   THE SIDEBAR
   ============================================================================
   Eleven links in a flat list did not fit on a laptop. The last three fell off
   the bottom of the screen, which is the same as not having them.

   So they are grouped by what you are trying to do, and the groups are the
   thing that scrolls rather than the links:

     Channel   Studio, Analytics        your numbers
     Create    Editor, Trend Spotter    making the video
     AI        NovaClip AI, Coder       asking something to do it for you
     Games     Games, Typing race       the fun end
     Socials   Gifts                    other people
     You       Progress, Family, Pricing

   On a short screen every group except the one you are in starts closed, which
   turns eleven rows into five and always fits. On a tall screen they all start
   open, because hiding things people can already see is just extra clicks.
   Either way the sidebar scrolls, so nothing can fall off the bottom again.

   Built here rather than in each page's markup. The nav had already drifted —
   some pages listed six links, some nine — and the only cure for that is one
   copy that every page gets.
   ============================================================================ */
/* Icons as inline SVG paths on a 24-grid. Not emoji: emoji render differently
   on every platform, they carry their own colour, and they cannot pick up the
   active state. These inherit currentColor, so one rule lights the whole row. */
const NC_ICONS = {
  start: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
  home:      'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  /* TWO THAT WERE FALLING BACK TO THE HOUSE.
     ncIcon() returns NC_ICONS.home for any name it does not have, and 'signin'
     was never a key here — so the Profile link in the rail has been drawing a
     house this whole time. Nobody noticed at 19px in a fourteen-item rail. The
     phone menu is six rows of 26px type, where a house next to the word
     Profile is the first thing you see. Socials was pointed at the gift box,
     which is a real icon and the wrong one. */
  profile:   'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  socials:   'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  studio:    'M3 5h13v14H3zM19 8l3-2v12l-3-2z',
  analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  editor:    'M3 6h18M3 12h18M3 18h11M17 15l4 3-4 3z',
  trends:    'M3 17l6-6 4 4 8-8M15 7h6v6',
  ai:        'M12 3l2.2 5.6L20 11l-5.8 2.4L12 19l-2.2-5.6L4 11l5.8-2.4z',
  coder:     'M8 7l-5 5 5 5M16 7l5 5-5 5',
  games:     'M7 12h4m-2-2v4M15 11h.01M18 13h.01M4 8h16a1 1 0 011 1v6a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z',
  typing:    'M4 7h16v10H4zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
  gift:      'M4 11h16v9H4zM2 7h20v4H2zM12 7v13M12 7S9 3 7 4s0 3 5 3zM12 7s3-4 5-3-0 3-5 3z',
  progress:  'M12 3a9 9 0 109 9h-9z',
  family:    'M8 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M17 11a3 3 0 100-6M16 20a6 6 0 016-6',
  pricing:   'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  publish:   'M12 19V5M5 12l7-7 7 7M4 21h16',
  community: 'M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75',
  trends:    'M3 17l6-6 4 4 7-7M14 8h7v7',
  life: 'M12 21s-6.6-4.7-9.1-8.8C1 8.9 3.1 4.5 7.2 4.5c2.4 0 3.9 1.1 4.8 2.6.9-1.5 2.4-2.6 4.8-2.6 4.1 0 6.2 4.4 4.3 7.7C18.6 16.3 12 21 12 21z'
};

const NC_NAV = [
  /* START HERE sits beside Home because it answers the question Home does
     not: what IS all this, and where is the thing I came for. The making
     tools are all behind the one word Studio, and nobody new can know that
     the video editor is in there. start.html is the map. */
  { items: [['index.html', 'Home', 'home', 'home'],
            ['start.html', 'Start here', 'nav_start', 'start']] },
  /* PAIRS, NOT FOUR SEPARATE LINKS
     Studio and Analytics were two entries looking at the same channel, and
     Editor and Photo were two entries editing the same footage. Each pair is
     one link now, and the two halves are reached by a tab strip at the top of
     whichever one you are on — see ncPairTabs(). Fewer things in the rail, and
     nothing lost: every page is still one press away.

     The Trend Spotter is back as its own entry. It had disappeared from the
     rail entirely and was only reachable through a button inside the editor,
     which is a strange place to hide the research tool. */
  /* One way in, not two. Studio used to sit here beside Trend Spotter, and
     the two of them were halves of the same thing: you scan a trend, you make
     the video, and Studio is where you find out whether it worked. Studio now
     lives at the end of the Trend Spotter's own rail, in the flow it belongs
     to, so this group is the single door to all of it. */
  /* CALLED STUDIO IN THE RAIL, AND NOWHERE ELSE.
     The page is still Trend Spotter — its own heading, its own rail, its own
     name inside itself, all unchanged. What changed is that the page now
     carries the Editor and the AI Editor as well as the research tools, and
     "Trend Spotter" stopped describing the door once the room behind it held
     everything you make. Studio does.

     tr('studio') already exists in twenty languages and already means exactly
     this, so this is a different key, not a rewritten one — nothing that says
     "Trend Spotter" today stops saying it. */
  { name: 'Channel', key: 'nav_channel', icon: 'analytics', items: [
      ['trends.html', 'Studio', 'studio', 'trends']] },
  /* THE EDITOR AND THE AI EDITOR ARE NOT HERE ANY MORE.
     They live inside Studio, full screen, and having them in this rail as
     well meant two doors to one room — press one and you get the tool with
     the research three clicks away, press the other and you get both. Studio
     above is the single door now, and both tools open to the whole screen
     once you are through it.

     Photo has gone the same way, and for the same reason. It stayed behind
     when the other two left only because nothing else linked to it; it is the
     third tool inside Studio now, in the rail beside them, so this row was
     the second door again. photo.html is still a page and still opens on its
     own — the panel's own strip has the link. */
  { name: 'Create', key: 'nav_create', icon: 'editor', items: [
      ['studio-ai.html', 'AI', 'ai', 'ai']] },
  { name: 'Learn', key: 'nav_learn', icon: 'life', items: [
      /* The Academy sits in Learn rather than in Create, because that is what
         somebody arrives for: they want to get better at a thing, and another
         creator has written down how. Teaching is the other half of the same
         page and the people who do it come in through Profile anyway. */
      ['academy.html', 'Academy', 'academy', 'ai'],
      ['game.html', 'Games', 'games', 'games']] },
  { items: [['socials.html', 'Socials', 'socials', 'socials']] },
  { name: 'You', key: 'nav_you', icon: 'progress', items: [
      /* First in the group, because it is the one somebody arrives looking
         for. */
      ['profile.html', 'Profile', 'profile', 'profile'],
      /* History replaces Progress here. Progress was a page of four panels and
         only one of them answered a question anybody arrives with — "what have
         I actually been asking?". The certificate reps moved to Pricing, beside
         the certificates they are the price of; the history got its own page.
         Biometrics is gone entirely. */
      ['history.html', 'History', 'history', 'progress'],
      /* NO 'Categories' ROW HERE.
         The rail was saying the same word twice: this link, and the category
         card down in the foot showing which one you are on. Two entries to one
         page, three rows apart, one of them already displaying the answer.

         The card stays and this goes, because the card is the better control —
         it tells you the current category as well as changing it, which is the
         question somebody actually has. #nccat, further up this file, and it
         points at the same categories.html this row did, so nothing is lost. */
      ['parent.html', 'Family', 'family', 'family'],
      ['pricing.html', 'Pricing', 'pricing', 'pricing']] }
];

function ncIcon(name) {
  const d = NC_ICONS[name] || NC_ICONS.home;
  return '<svg class="nci" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
}

/* "THIS ONLY DECIDES WHAT YOU ARE SHOWN FIRST", says the first question of the welcome, and
   nothing did. For a parent the Family Dashboard is the first row and the first card. */
function ncIsParent() { try { return localStorage.getItem('nc_role') === 'parent'; } catch (e) { return false; } }
function ncParentRow() {
  if (!ncIsParent() || NC_NAV[0].parent) return;
  for (const g of NC_NAV) {
    const i = (g.items || []).findIndex((x) => x[0] === 'parent.html');
    if (i >= 0) { const row = g.items.splice(i, 1)[0]; NC_NAV.unshift({ parent: true, items: [row] }); return; }
  }
}
function ncParentCard() {
  const at = document.querySelector('.hero');
  if (!at || !/(^|\/)(index\.html)?$/.test(location.pathname) || !ncIsParent() || document.getElementById('ncparcard')) return;
  const a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span');
  a.id = 'ncparcard'; a.href = 'parent.html';
  a.style.cssText = 'display:block;margin:16px;padding:16px 18px;border:1px solid var(--nc-line2,rgba(128,128,128,.5));border-radius:16px;background:var(--nc-card,rgba(127,140,255,.12));color:inherit;text-decoration:none;line-height:1.5';
  b.style.cssText = 'display:block;font-size:1.1rem'; s.style.cssText = 'display:block;font-size:.92rem';
  b.setAttribute('data-t', 'ui_fam_dash'); b.textContent = tr('ui_fam_dash'); s.setAttribute('data-t', 'wel_role_ps'); s.textContent = tr('wel_role_ps');
  a.appendChild(b); a.appendChild(s); at.parentNode.insertBefore(a, at);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ncParentCard); else setTimeout(ncParentCard, 0);

function ncNav() {
  const bar = document.querySelector('.sidebar');
  if (!bar || document.getElementById('ncnav')) return;

  if (!document.getElementById('ncnavcss')) {
    const st = document.createElement('style');
    st.id = 'ncnavcss';
    st.textContent = [
      /* the bar: a soft vertical wash and a hairline edge rather than a flat
         panel, so it reads as a surface the content sits in front of */
      /* overflow-x is NOT set here, and that is the whole point of the note.
         It used to say hidden — correct for a vertical rail, catastrophic for
         the phone strip. This stylesheet is appended after the layout one, so
         at equal specificity it won on source order and quietly replaced the
         strip's own overflow-x:auto. Measured on a 390px phone: the strip is
         1308px of nav in a 389px window, fifteen links of which five are
         reachable, and no swipe will move it. Every page on the site, on
         every phone. The axis is set per-shape below instead. */
      '.sidebar{overflow-y:auto;scrollbar-width:thin;',
      'scrollbar-color:rgba(255,255,255,.14) transparent;',
      'background:linear-gradient(175deg,var(--nc-rail1,#0E1220) 0%,var(--nc-rail2,#0A0D18) 55%,var(--nc-rail3,#080B14) 100%) !important;',
      'border-right:1px solid var(--nc-railline,rgba(255,255,255,.07)) !important;',
      'box-shadow:1px 0 0 var(--nc-railglow,rgba(124,92,255,.10)), 18px 0 44px -30px var(--nc-shadow,rgba(0,0,0,.9))}',
      '.sidebar::-webkit-scrollbar-thumb{background:var(--nc-line2,rgba(255,255,255,.14))}',
      '.sidebar::-webkit-scrollbar{width:5px}',
      '.sidebar::-webkit-scrollbar-thumb{background:rgba(255,255,255,.14);border-radius:3px}',
      '.sidebar::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.26)}',
      /* Tall rail: nothing may stick out sideways. Bottom strip: sideways is
         the only direction there is, and the momentum flick is how you reach
         the far end of it. */
      '@media (min-width:761px){.sidebar{overflow-x:hidden}}',
      '@media (max-width:760px){.sidebar{overflow-x:auto;overflow-y:hidden;' +
        '-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;' +
        /* The profile button is stuck to the right edge and painted over the
           links, so the last 64px of the scrollport is not really visible.
           scrollIntoView does not know that on its own — it scrolled the
           active link to x=297 with the foot starting at x=337, which is
           "in view" by its arithmetic and half hidden on the screen. This is
           the number that tells it where the edge actually is. */
        'scroll-padding:0 64px 0 8px;' +
        /* A visible scrollbar inside a 64px strip eats a fifth of it. */
        'scrollbar-width:none}' +
        '.sidebar::-webkit-scrollbar{display:none}' +
        /* Rows in a row, not a column stacked inside a 64px-tall box.

           `.sidebar #ncnav` and not `#ncnav`, and this is the line that made
           the whole bottom bar useless. The tall rail's own rule further down
           this same stylesheet says `flex:1 1 auto` so the nav takes the
           leftover height and scrolls inside itself. Same specificity, later
           in the file, so it won here too — and `1 1 auto` in a ROW means the
           nav shrinks to whatever is left of the width.

           Measured on a 390px phone: #ncnav held 936px of links inside a
           321px box that clipped them, while the strip around it reported
           scrollWidth 390 and so had nothing to scroll. Four of the fifteen
           destinations were reachable and no swipe would reveal the other
           eleven. That is the site's entire navigation on a phone.

           `0 0 auto` lets the nav be its natural 936px, which makes the strip
           genuinely overflow, which is what turns on the scroll the strip has
           always asked for with overflow-x:auto. */
        /* The trailing padding is the sticky profile button's width. Without
           it the last link in the list can never be scrolled out from under
           the button — you reach the end of the scroll and Pricing is still
           behind the avatar. Links passing under it mid-scroll is what a
           pinned element does and is fine; the end of the list not being
           reachable at all is not. */
        '.sidebar #ncnav{flex-direction:row;align-items:center;gap:2px;' +
        'padding:0 60px 0 4px;flex:0 0 auto}' +
        '#ncnav .ncg{flex-direction:row;align-items:center;flex:0 0 auto}' +
        '#ncnav .ncgi{flex-direction:row;align-items:center;flex:0 0 auto}' +
        /* The group headings are collapse toggles for a vertical rail. In a
           strip they are captions in the middle of a line of buttons. */
        '#ncnav .ncgh{display:none}' +
        '#ncnav .ncg.shut .ncgi{display:flex}' +
        /* width:100% on a button in a row flexbox means "as wide as the row",
           and the row is 1300px — so the name broke onto three lines inside a
           64px strip and pushed the avatar off centre. In a strip it is the
           avatar plus one line that does not wrap. */
        /* The strip is navigation. What was in front of the navigation was a
           profile button reading "Set your name" and a NovaClip wordmark —
           250 of a 390px screen, so the only link you could see without
           swiping was Home, on a bar whose entire job is the other fourteen.
           The wordmark goes (you know which site you are on; it is at the top
           of every page anyway) and the profile becomes its avatar, which is
           what a bottom bar does everywhere else. */
        /* !important because the brand carries an inline display:flex, and an
           inline style beats a stylesheet no matter how specific. */
        '.sidebar #ncbrand{display:none !important}' +
        /* The two cards live in #ncfoot now, so the strip shrinks that instead
           of the profile directly: the coins card is already in the top bar's
           badge on a phone, and the profile keeps only its avatar. */
        /* The tag names are in these selectors on purpose. The two cards are
           styled further down this same stylesheet at the same specificity,
           and a later rule wins a tie — so without `a#` and `button#` the
           coins card stayed visible in the strip and ate a third of it. */
        /* Sticky to the right of the scrollport, not simply last in the row.
           Once the nav is allowed its full 936px the foot sits at x=936 —
           off the end of a strip you now have to swipe to reach, and your own
           profile is not something to go looking for. Stuck to the right edge
           it is always there, and the links scroll underneath it.

           It needs its own background for that: without one the link passing
           behind it is drawn through the avatar. The strip's own colour is
           the right one, and it is on --nc-rail1 like the rest of the bar.

           This is also what the hit test was complaining about. `Publish` was
           reported as stolen by the avatar on ten pages: with the nav clipped
           to 321px the foot was laid on top of the last link that fit, so the
           tap landed on the profile. Pinned and painted, that stops being an
           accident and becomes the arrangement. */
        '.sidebar #ncfoot{order:9;flex-direction:row;margin:0;padding:0 2px 0 6px;' +
          'gap:4px;align-items:center;position:sticky;right:0;flex:0 0 auto;' +
          'align-self:stretch;justify-content:center;z-index:2;' +
          'background:var(--nc-rail1,rgba(10,13,24,.96));' +
          'box-shadow:-10px 0 12px -8px var(--nc-shadow,rgba(0,0,0,.6))}' +
        '.sidebar #ncfoot a#nccoins,.sidebar #ncfoot a#nccat{display:none}' +
        '.sidebar #ncfoot button#ncprof{width:auto;flex:0 0 auto;' +
        'margin:0 0 0 4px;padding:5px;border-radius:12px;white-space:nowrap}' +
        '.sidebar #ncfoot #ncprof .ncfb{display:none}' +
        '.sidebar #ncfoot #ncprof .ncav{width:32px;height:32px;border-radius:10px}}',
      /* The nav takes the leftover height and scrolls inside itself, which is
         what pins the foot. Without this the column simply grew past the
         window and the coins card fell off the bottom of an 768px screen —
         sixteen links, four headers, the brand and two cards is about 800px
         of rail. min-height:0 is the part that is easy to miss: a flex item
         will not shrink below its content without it, so overflow-y would
         never have engaged. */
      /* ------------------------------------------------------------------
         THE WHOLE RAIL FITS, OR IT SHRINKS UNTIL IT DOES
         ------------------------------------------------------------------
         --ncz scales everything that decides HEIGHT — row heights, paddings,
         gaps, card sizes — and --nct scales the things that decide how
         READABLE it is, at half the rate, so text and icons do not shrink as
         fast as the boxes around them. Both default to 1 and are set by
         ncRailFit() below, which measures rather than guesses.

         Why this exists: #ncnav scrolls inside itself, so when the list is
         taller than the column the last links are simply not there. On a
         1280x800 laptop — the commonest size there is — the nav wanted 518px
         and had 476, and Pricing was the link nobody could see. A nav with a
         hidden half is the one thing a nav must never be.
         ------------------------------------------------------------------ */
      '#ncnav{display:flex;flex-direction:column;gap:calc(2px * var(--ncz,1));',
      'padding:calc(2px * var(--ncz,1)) 10px calc(6px * var(--ncz,1));',
      'flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:thin}',
      /* Only when even the smallest size does not fit: say so at the edge.
         A column that scrolls with no sign that it scrolls is the same hidden
         half with a thinner scrollbar. */
      '.sidebar.nc-rail-cut #ncnav{-webkit-mask-image:linear-gradient(180deg,#000 calc(100% - 26px),transparent);',
      'mask-image:linear-gradient(180deg,#000 calc(100% - 26px),transparent)}',
      /* MEASURING WITH THE ANIMATIONS SWITCHED OFF, which is the difference
         between this working and this being a coin toss.

         index.html styles its rail links `transition:.25s` — that is
         `transition: all`, so changing a row's height ANIMATES it, and
         getComputedStyle during an animation returns the half-way value. The
         fit pass would set a size, ask how tall things were, and be told what
         they used to be. On that page it settled on 1 or on the 0.68 floor
         more or less at random, while academy.html — which transitions only
         its background — was exact every time. Four pages behaved and two did
         not, from one word in one unrelated stylesheet.

         So the rail is frozen for the handful of microseconds the measuring
         takes. It also removes the visible stepping, since the intermediate
         sizes are never painted. */
      '.sidebar.nc-rail-fit,.sidebar.nc-rail-fit *{transition:none !important;animation:none !important}',
      /* WHEN SHRINKING IS NOT ENOUGH, WHAT GOES IS THE DECORATION.
         On a 600px-tall window ten links, four group captions, the brand and
         three cards do not fit at any size that is still clickable. The
         captions go first — CHANNEL, CREATE, LEARN, YOU are labels, not
         destinations, and losing them costs nothing anybody came to the rail
         for. Every LINK stays, which is the whole point of the exercise.
         The cards go to one line before any link is given up. */
      '.sidebar.nc-rail-tight #ncnav .ncgh{min-height:0;padding:3px 10px 0;font-size:9px;opacity:.7}',
      '.sidebar.nc-rail-tight #ncfoot .ncfb i{display:none}',
      '.sidebar.nc-rail-tight #ncfoot #nccat,.sidebar.nc-rail-tight #ncfoot #nccoins,',
      '.sidebar.nc-rail-tight #ncfoot #ncprof{padding:7px 12px;border-radius:14px;gap:9px}',
      '.sidebar.nc-rail-tighter #ncnav .ncgh{display:none}',
      '.sidebar.nc-rail-tighter #ncnav .ncg{gap:0}',

      /* Group header, styled as Trend Spotter's .nc-nav-label: a quiet
         uppercase caption rather than a ruled divider. The gradient line that
         used to run to the right edge is gone with it — that page has none,
         and it was the loudest thing in a column of otherwise soft rows.
         The chevron stays, smaller and fainter: these groups collapse, and a
         header that collapses with nothing to say so is a trap. */
      '#ncnav .ncgh{display:flex;align-items:center;gap:7px;width:100%;min-height:calc(30px * var(--ncz,1));',
      'padding:calc(clamp(7px,1.15vh,14px) * var(--ncz,1)) 10px calc(clamp(3px,.55vh,7px) * var(--ncz,1));',
      'background:none;border:0;cursor:pointer;text-align:left;',
      'font:800 calc(10.5px * var(--nct,1))/1 Segoe UI,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;',
      'color:var(--nc-navhead,#5D6A88);transition:color .18s}',
      '#ncnav .ncgh:hover{color:var(--nc-navhover,#A8B8D8)}',
      '#ncnav .ncgh .ncgl{flex:1}',
      '#ncnav .ncgh .ncar{width:12px;height:12px;flex:0 0 auto;transition:transform .22s cubic-bezier(.4,1.4,.5,1);opacity:.45}',
      '#ncnav .ncg.shut .ncar{transform:rotate(-90deg)}',
      /* The layout lives here, not in an inline style. An inline display:flex
         beats any stylesheet rule, so collapsing would silently do nothing. */
      '#ncnav .ncgi{display:flex;flex-direction:column;gap:calc(2px * var(--ncz,1))}',
      '#ncnav .ncg.shut .ncgi{display:none}',

      /* the row. position:relative for the active rail; the gradient sits in a
         ::before at opacity 0 so hovering fades it rather than snapping. */
      /* 38px, which is the balance point. At the original 31 these were the
         hardest thing on the site to hit; at 44 the rail grew from 484px to
         734px and read as mostly empty space, which was the next thing
         reported. 38 is still well above the 24px minimum the guidelines
         ask for, and sixteen rows fit without the column feeling padded. */
      '.sidebar #ncnav a.ncl{position:relative;display:flex;align-items:center;',
      'gap:calc(11px * var(--nct,1));margin:0;min-height:calc(38px * var(--ncz,1));',
      /* Sixteen links at a fixed 50px each, plus six group headers and the
         brand and profile blocks, is 1112px of nav. That fits a 1280x800
         laptop only because the groups collapse below 820px tall — between
         about 860 and 1120 nothing collapses and nothing fits either, so the
         rail scrolls and the last two links sit under the fold. A nav you
         have to scroll to reach is a nav with a hidden half. The row height
         is a share of the window now: tighter on a short screen, roomier on
         a tall one. */
      /* Trend Spotter's .nc-nav-item, now the whole site's. Its states are a
         background and a border rather than the old lit gradient with a bar
         welded to the left edge — softer, and it does not shift the row when
         it turns on. The border is transparent when idle so nothing moves by
         a pixel between states. */
      'padding:calc(clamp(5px,.8vh,10px) * var(--ncz,1)) 12px;border-radius:11px;',
      'font:700 calc(14px * var(--nct,1))/1.2 Segoe UI,system-ui,sans-serif;',
      'color:var(--nc-navlink,#98A6C4);text-decoration:none;border:1px solid transparent;',
      'background:none;transition:background .15s,color .15s,border-color .15s,transform .12s}',
      '.sidebar #ncnav a.ncl:hover{color:var(--nc-navon,#EAF2FF);background:var(--nc-navhoverbg,rgba(255,255,255,.04))}',
      '.sidebar #ncnav a.ncl:active{transform:scale(.985)}',
      '.sidebar #ncnav a.ncl:focus-visible{outline:2px solid #00E5FF;outline-offset:2px}',

      /* active: a violet-to-cyan wash with a violet edge, exactly as on the
         Trend Spotter page. No left rail, no ::before, no glow. */
      '.sidebar #ncnav a.ncl.on{color:var(--nc-navon,#fff);',
      'background:var(--nc-navonbg,linear-gradient(90deg,rgba(167,139,250,.16),rgba(56,189,248,.08)));',
      'border-color:var(--nc-navonline,rgba(167,139,250,.28))}',

      /* 19px icons that answer the state: muted at rest, blue on hover,
         violet when the row is the page you are on. */
      '.sidebar #ncnav a.ncl .nci{width:calc(19px * var(--nct,1));height:calc(19px * var(--nct,1));',
      'flex:0 0 auto;color:var(--nc-navhead,#5D6A88);',
      'opacity:1;transition:color .15s,transform .18s}',
      '.sidebar #ncnav a.ncl:hover .nci{color:var(--nc-navicohover,#38BDF8)}',
      '.sidebar #ncnav a.ncl.on .nci{color:var(--nc-navicoon,#A78BFA)}',
      '.sidebar #ncnav a.ncl .nct{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',

      /* ------------------------------------------------------------------
         THE FOOT: coins card, then profile card
         ------------------------------------------------------------------
         Trend Spotter's .nc-points-card and .nc-profile-card. Same 18px
         radius, same 12px/14px padding, same two-line block of a bold value
         over a small uppercase caption — so the two pages stop looking like
         two products.
         ------------------------------------------------------------------ */
      '.sidebar #ncfoot{margin-top:auto;display:flex;flex-direction:column;gap:calc(10px * var(--ncz,1));',
      'padding:calc(12px * var(--ncz,1)) 2px calc(4px * var(--ncz,1))}',
      '.sidebar #ncfoot #nccat,.sidebar #ncfoot #nccoins,.sidebar #ncfoot #ncprof{display:flex;align-items:center;gap:12px;',
      'width:100%;margin:0;padding:calc(12px * var(--ncz,1)) 14px;border-radius:18px;text-align:left;cursor:pointer;',
      'border:1px solid var(--nc-railline,rgba(255,255,255,.08));color:inherit;font:inherit;',
      'text-decoration:none;transition:background .15s,border-color .15s,transform .12s}',
      '.sidebar #ncfoot #nccoins{background:var(--nc-coinbg,linear-gradient(135deg,rgba(167,139,250,.12),rgba(244,114,182,.08)))}',
      '.sidebar #ncfoot #ncprof,.sidebar #ncfoot #nccat{background:var(--nc-cardbg,rgba(255,255,255,.03))}',
      '.sidebar #ncfoot #nccat:hover,.sidebar #ncfoot #nccoins:hover,.sidebar #ncfoot #ncprof:hover{border-color:var(--nc-navonline,rgba(167,139,250,.28))}',
      '.sidebar #ncfoot #nccoins:active,.sidebar #ncfoot #ncprof:active{transform:scale(.985)}',
      '.sidebar #ncfoot #nccoins:focus-visible,.sidebar #ncfoot #ncprof:focus-visible{outline:2px solid #00E5FF;outline-offset:2px}',
      /* the gradient tile the coin icon sits in */
      '.sidebar #ncfoot .ncfi{width:calc(38px * var(--nct,1));height:calc(38px * var(--nct,1));',
      'border-radius:12px;flex:0 0 auto;display:grid;',
      'place-items:center;color:#fff;background:linear-gradient(135deg,#F72585,#7C5CFF,#00E5FF);',
      'box-shadow:0 4px 16px rgba(124,92,255,.35)}',
      '.sidebar #ncfoot .ncfi svg{width:calc(19px * var(--nct,1));height:calc(19px * var(--nct,1))}',
      /* the avatar, square-cornered like Trend Spotter's rather than a circle */
      '.sidebar #ncfoot .ncav{width:calc(40px * var(--nct,1));height:calc(40px * var(--nct,1));',
      'border-radius:12px;flex:0 0 auto;object-fit:cover}',
      '.sidebar #ncfoot .ncave{display:grid;place-items:center;font-size:19px;',
      'background:linear-gradient(135deg,var(--nc-rail1,#0E1220),var(--nc-rail3,#080B14));',
      'border:1px solid var(--nc-railline,rgba(255,255,255,.12))}',
      /* value over caption */
      '.sidebar #ncfoot .ncfb{display:flex;flex-direction:column;min-width:0;line-height:1.2}',
      '.sidebar #ncfoot .ncfb b{font-weight:900;font-size:calc(.95rem * var(--nct,1));letter-spacing:-.01em;',
      'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--nc-navon,#EAF2FF)}',
      '.sidebar #ncfoot #nccoins .ncfb b{font-size:calc(1.05rem * var(--nct,1));font-family:ui-monospace,Consolas,monospace}',
      '.sidebar #ncfoot .ncfb i{font-style:normal;font-size:.66rem;font-weight:800;letter-spacing:.1em;',
      'text-transform:uppercase;color:var(--nc-navhead,#5D6A88);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',

      /* The foot claims the free space now, so this must not also claim it —
         two auto margins in a flex column split the gap and would have left
         a hole between the cards and the controls. */
      '.sidebar .themewrap{border-top:1px solid rgba(255,255,255,.06);margin-top:0;position:sticky;bottom:0;z-index:2;background:var(--nc-rail3,#080B14)}',

      /* phones: a horizontal strip, icons above labels so it stays readable */
      '@media (max-width:760px){',
      /* The strip is horizontal, so height is not what runs out — width is,
         and that is solved by scrolling sideways. The fit pass is switched
         off here and the two scales go back to 1. */
      '.sidebar{--ncz:1;--nct:1;background:var(--nc-rail1,rgba(10,13,24,.96)) !important;box-shadow:0 -8px 30px var(--nc-shadow,rgba(0,0,0,.6))}',
      '.sidebar.nc-rail-cut #ncnav{-webkit-mask-image:none;mask-image:none}',
      '#ncnav{flex-direction:row;padding:0;gap:0}',
      '#ncnav .ncgh{display:none}#ncnav .ncg{display:flex}#ncnav .ncg.shut .ncgi{display:flex}',
      '#ncnav .ncgi{flex-direction:row}',
      '.sidebar #ncnav a.ncl{flex-direction:column;gap:3px;white-space:nowrap;padding:7px 13px;',
      'border-radius:12px;font-size:10.5px;letter-spacing:.01em}',
      '.sidebar #ncnav a.ncl:hover{transform:none}',
      '.sidebar #ncnav a.ncl .nci{width:19px;height:19px}',
      '.sidebar #ncnav a.ncl.on::after{left:50%;top:auto;bottom:-1px;transform:translateX(-50%);',
      'width:20px;height:3px;border-radius:3px 3px 0 0}}'
    ].join('');
    document.head.appendChild(st);
  }

  /* --------------------------------------------------------------------
     HOW TALL IS THE PHONE STRIP, AND IS IT AT THE TOP?
     --------------------------------------------------------------------
     On a phone the rail becomes a horizontal strip. Most pages let it sit
     at the bottom of the screen; analytics.html pins its own .sidebar to
     `position:static`, so on that page the strip flows directly under the
     top bar instead — and the Nova pill, parked at a fixed 60px, landed
     right on top of it. In English as well as in Farsi; the RTL sweep is
     just what finally surfaced it.

     Rather than special-casing that page, measure. If the strip is up at
     the top, publish its height and the pill's own rule adds it on.
     -------------------------------------------------------------------- */
  function ncStripHeight() {
    var el = document.querySelector('.sidebar');
    var root = document.documentElement;
    if (!el || innerWidth > 760) { root.style.setProperty('--nc-strip-h', '0px'); return; }
    var b = el.getBoundingClientRect();
    /* "at the top" means it starts in the upper third and is short — a
       bottom-docked strip and a full-height rail both fail that. */
    var docked = b.top < innerHeight / 3 && b.height < innerHeight / 2;
    root.style.setProperty('--nc-strip-h', docked ? Math.round(b.height) + 'px' : '0px');
  }
  addEventListener('resize', ncStripHeight, { passive: true });
  setTimeout(ncStripHeight, 0);

  /* --------------------------------------------------------------------
     LAND ON THE PAGE YOU ARE ACTUALLY ON.
     --------------------------------------------------------------------
     Fifteen destinations in a strip that shows four means eleven of them
     are behind a swipe. That is survivable for going somewhere else; it is
     not survivable for knowing where you are, because the strip always
     starts at the left and the highlighted link is usually not there. On
     biometrics.html — the eleventh link — the bar looked exactly as it does
     on the home page.

     So scroll the active one into view once, at the start. `nearest` and
     not `center`: for the first few links the answer is "do not move", and
     centring Home would scroll Studio and Trend Spotter off the left for
     no reason. Instant rather than smooth — this is the state the page
     opens in, not an animation somebody asked for.
     -------------------------------------------------------------------- */
  function ncStripFocus() {
    if (innerWidth > 760) return;
    var el = document.querySelector('.sidebar #ncnav a.ncl.on');
    if (!el || !el.scrollIntoView) return;
    try {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    } catch (e) {
      /* behavior:'instant' is newer than the rest of this; if it is not
         understood the call throws rather than falling back. */
      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e2) {}
    }
  }
  setTimeout(ncStripFocus, 0);

  /* Any link the page shipped with is replaced. Keeping them would mean two
     navigations disagreeing about where things are. */
  [...bar.querySelectorAll('a')].forEach(a => {
    if (a.id === 'ncbrand') return;
    /* The foot's cards are ours, and the coins one is an <a> — it was being
       swept up here and deleted the moment the nav was built, which is why it
       rendered and then vanished. Anything inside #ncfoot stays. */
    if (a.closest('#ncfoot')) return;
    a.remove();
  });

  const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const nav = document.createElement('nav');
  nav.id = 'ncnav';

  /* EVERY GROUP IS OPEN, AND STAYS OPEN.

     There was a `roomy` flag here meant to shut every group but the one you
     are in on a short screen. It was initialised to true and never set to
     false by anything, so it had shut nothing, ever — the measuring step its
     own comment described was never written. The rail scrolled instead, and
     the links past the fold were invisible with no sign they existed.

     Collapsing was the wrong answer anyway: a shut group hides links, which
     is the problem rather than the fix. ncRailFit() below shrinks the rail
     until the whole of it is on screen, which is what "I want to see all of
     it" actually asks for. The groups still collapse when somebody clicks a
     header — that is theirs to choose, and the fit runs again after it. */

  ncParentRow();
  NC_NAV.forEach(group => {
    const g = document.createElement('div');
    /* Every group is built open. Which one you are in is shown by the active
       row inside it, not by which ones are shut. */
    g.className = 'ncg';

    if (group.name) {
      const h = document.createElement('button');
      h.className = 'ncgh';
      h.type = 'button';
      h.innerHTML = '<span' + (group.key ? ' data-t="' + group.key + '"' : '') + '>' + group.name + '</span><span class="ncgl"></span>' +
        '<svg class="ncar" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
      h.setAttribute('aria-expanded', String(!g.classList.contains('shut')));
      h.onclick = () => {
        g.classList.toggle('shut');
        h.setAttribute('aria-expanded', String(!g.classList.contains('shut')));
        /* Closing a group frees height; opening one takes it. Either way the
           rail can now be sized differently, so measure again. */
        ncRailFit();
      };
      g.appendChild(h);
    }

    const box = document.createElement('div');
    box.className = 'ncgi';
    group.items.forEach(([href, label, key, icon]) => {
      const a = document.createElement('a');
      const on = href.toLowerCase() === here;
      a.className = 'ncl' + (on ? ' on' : '');
      a.href = href;
      if (on) a.setAttribute('aria-current', 'page');
      /* data-t goes on the label span, never on the <a>. applyLang() assigns
         textContent, which on the anchor would delete the icon inside it. */
      a.innerHTML = ncIcon(icon) + '<span class="nct"' +
        (key ? ' data-t="' + key + '"' : '') + '>' + label + '</span>';
      box.appendChild(a);
    });
    g.appendChild(box);
    nav.appendChild(g);
  });

  /* above the language box, below the logo and the profile button */
  const tail = bar.querySelector('.themewrap');
  tail ? bar.insertBefore(nav, tail) : bar.appendChild(nav);

  ncRailFit();
  /* Web fonts land after this runs and change every row's height with them,
     so the first measurement is taken on fallback metrics. Measuring again
     when the fonts are ready costs nothing and is the difference between
     "nearly fits" and "fits". */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ncRailFit).catch(() => {});
  requestAnimationFrame(ncRailFit);
}

/* ============================================================================
   MAKING THE WHOLE RAIL VISIBLE — THE FIT PASS
   ============================================================================
   The rail is a fixed column with its own scrollbar, which means it can be
   taller than the screen and simply hide its own end. Measured on a 1280x800
   laptop before this existed: the nav column was 476px tall holding 518px of
   links, so Pricing — the last one — was not on screen at all, with nothing to
   say that it was there. Shorter windows hid Profile, History and Family too.

   The fix is to shrink rather than to scroll. --ncz scales the heights and
   --nct the type, at half the rate, so the rail reads as the same rail a
   little tighter rather than as a different, smaller design. The floor is
   0.68: past that the rows stop being comfortably clickable, and at that point
   scrolling with a visible fade at the edge is the honest answer.

   IT IS MEASURED, NOT CALCULATED. Row heights depend on fonts, language,
   zoom, the Gen Z pass rewriting labels, and how many links the account can
   see — there is no formula. Each pass asks the browser what it got and
   adjusts; three or four passes converge, and the loop stops the moment it
   fits. The foot cards shrink too, which gives the nav back more room than
   the nav's own shrinking does, so the two have to be measured together.
   ============================================================================ */
const NC_RAIL_MIN = 0.68;
let ncRailZ = 1;

function ncRailFit() {
  const bar = document.querySelector('.sidebar');
  const nav = document.getElementById('ncnav');
  if (!bar || !nav) return;

  /* The phone strip scrolls sideways and has no vertical fit to do. Reset,
     because the window can be resized across the boundary. */
  if (innerWidth <= 760 || getComputedStyle(nav).flexDirection === 'row') {
    ncRailZ = 1;
    bar.style.removeProperty('--ncz');
    bar.style.removeProperty('--nct');
    bar.classList.remove('nc-rail-cut');
    return;
  }

  /* HOW MUCH DOES NOT FIT, MEASURED FROM THE BOXES THEMSELVES.

     scrollHeight was the obvious thing to ask and it is wrong here: on a flex
     column Chrome leaves the bottom padding out of it, so a nav with six
     pixels of padding reports that it fits while its last link is six pixels
     under the fold. That is precisely the bug being fixed, reintroduced by
     the instrument used to measure it — and it showed up as "Pricing is
     hidden" on pages the loop had already declared finished.

     So the question is asked of the geometry: where does the lowest child
     end, and where does the column's content box end. */
  const over = () => {
    nav.scrollTop = 0;
    const nb = nav.getBoundingClientRect();
    const cs = getComputedStyle(nav);
    const padB = parseFloat(cs.paddingBottom) || 0;
    const borderB = parseFloat(cs.borderBottomWidth) || 0;
    let bottom = nb.top;
    for (const c of nav.children) {
      const r = c.getBoundingClientRect();
      if (r.height && r.bottom > bottom) bottom = r.bottom;
    }
    return (bottom + padB + borderB) - nb.bottom;
  };

  const apply = (z) => {
    ncRailZ = z;
    bar.style.setProperty('--ncz', String(Math.round(z * 1000) / 1000));
    /* Type and icons shrink at half the rate of the boxes. At the 0.68 floor
       that is 14px text at 11.9 rather than at 9.5, which is the difference
       between tight and unreadable. */
    bar.style.setProperty('--nct', String(Math.round((1 - (1 - z) * 0.5) * 1000) / 1000));
  };

  /* Frozen while it is measured — see the stylesheet note above. */
  bar.classList.add('nc-rail-fit');
  bar.classList.remove('nc-rail-tight', 'nc-rail-tighter');

  const shrink = () => {
    /* Always from the top, so this is the same answer whether it is the first
       call or the fortieth — a fit that depends on what the last one left
       behind drifts a little smaller every time the window is nudged. */
    apply(1);
    for (let pass = 0; pass < 8; pass++) {
      const spill = over();
      if (spill <= 0.5) break;
      const have = nav.getBoundingClientRect().height;
      const need = have + spill;
      /* A hair under the ratio, because each pass shrinks the foot as well and
         the column grows back a little underneath — aiming exactly at the
         ratio converges from above and takes twice as many passes to land. */
      const next = Math.max(NC_RAIL_MIN, ncRailZ * (have / need) - 0.004);
      if (next >= ncRailZ - 0.0005) { apply(next); break; }
      apply(next);
    }
    /* Give the size back: if the first guess went further than it had to — or
       the window grew — step up again while it still fits. */
    for (let pass = 0; pass < 10 && ncRailZ < 1; pass++) {
      const was = ncRailZ;
      apply(Math.min(1, ncRailZ + 0.02));
      if (over() > 0.5) { apply(was); break; }
    }
    return over() <= 0.5;
  };

  /* Three stages, each one only reached because the one before it was not
     enough: shrink everything, then thin the captions and the cards, then
     drop the captions altogether. A link is never given up. */
  if (!shrink()) { bar.classList.add('nc-rail-tight'); if (!shrink()) {
    bar.classList.add('nc-rail-tighter'); shrink();
  } }

  bar.classList.toggle('nc-rail-cut', over() > 0.5);
  /* Thawed on the next frame. By then the size it ends on has already been
     through a style resolution with transitions off, so nothing animates
     from where it used to be. */
  requestAnimationFrame(() => bar.classList.remove('nc-rail-fit'));
}
window.ncRailFit = ncRailFit;

/* The window changing shape is the whole reason this is measured and not
   written down. Debounced, because a drag fires it by the hundred. */
let ncRailFitT = null;
addEventListener('resize', () => {
  clearTimeout(ncRailFitT);
  ncRailFitT = setTimeout(ncRailFit, 120);
}, { passive: true });

/* The foot cards carry a coin balance, a category and a name, all of which
   change while the page is open and any of which can change the rail's
   height — a two-line name where there was one. Watching the foot is cheaper
   and more reliable than remembering to call the fit from every place that
   writes to it. */
window.ncRailWatch = ncRailWatch;
function ncRailWatch() {
  const foot = document.getElementById('ncfoot');
  if (!foot || !window.MutationObserver || foot.__ncFitWatched) return;
  foot.__ncFitWatched = true;
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(ncRailFit, 60); })
    .observe(foot, { childList: true, subtree: true, characterData: true });
}


/* ============================================================================
   THE SITE'S AI KEY, AND ONE WAY TO ASK
   ============================================================================
   Every AI feature on the site used to reach the model its own way. That is
   how you end up with four copies of the same fetch and only three of them
   handling a 429. There is one function now: ncAsk().

   There is one route to a model, and no key ever reaches a browser:

     THE SITE WORKER   the key lives on the Cloudflare Worker, not in the page,
                       which is the only correct place for it — anything shipped
                       to a browser is public, and a Gemini key in a static file
                       is a key someone else is spending.

   Behind that one address the worker keeps three vendors in turn, so a quota
   wall at one of them is a switch rather than an outage. A model running on the
   visitor's own machine (Ollama) is the only other route, and it is opt-in.

   There used to be a third: a personal Google key pasted into the profile and
   sent straight from the page. It is gone. It asked a fourteen-year-old to hold
   a billable credential in localStorage, on a site whose whole safety story is
   that nothing of theirs is anywhere it should not be.
   ============================================================================ */
const NC_AI_WORKER = 'https://novaclip-ai.eskondori-pt.workers.dev';

/* The active AI provider. ?ncai=openrouter on the URL or the nc_ai_provider
   localStorage value override the default for the whole site — every feature
   that calls ncAsk honors it, so one selection swaps every AI feature at once.
   Unknown ids fall back to gemini, the always-on default. */
function ncActiveProvider() {
  try {
    const q = new URLSearchParams(location.search).get('ncai');
    if (q && /^(gemini|openrouter|openai|local)$/.test(q)) return q;
    const ls = localStorage.getItem('nc_ai_provider');
    if (ls && /^(gemini|openrouter|openai|local)$/.test(ls)) return ls;
  } catch (e) { /* storage may be off in a privacy mode — fall through */ }
  return 'gemini';
}

/* ---------------------------------------------------------------------------
   THE MODEL NAMES, AND WHAT HAPPENS WHEN ONE OF THEM IS RETIRED
   ---------------------------------------------------------------------------
   A model name is a thing that stops existing without warning, and when it
   does, every AI feature on the site answers 404 — not 429 — so none of the
   quota failover helps. That is the outage that lasts days instead of minutes,
   because from the page it looks exactly like "the AI is broken" and nothing
   says which of two files has the dead string in it.

   So the names are a list rather than one string, best first. The first one is
   what gets asked; if the vendor says it does not serve that any more, the
   next is tried, and the one that worked is remembered for the rest of the
   session so it costs one wasted call per browser tab rather than one per
   feature. ai-worker.js does the same with its own copy of this list, and its
   /health?probe=1 reports which of these names are alive right now.
   --------------------------------------------------------------------------- */
const NC_MODELS = {
  /* gemini-2.5-flash-lite was the middle entry and is gone. Probed through
     /health?probe=1 on 2026-11-28: Google answers 404, "no longer available
     to new users". It cost one wasted call per tab, as the comment above
     promises — but it cost it at the worst moment, because the model above it
     is answering 503 under load, so the retry that was meant to rescue a slow
     answer went to a dead name first. ai-worker.js dropped it in the same
     commit; these two lists have to agree. */
  gemini: ['gemini-3.6-flash', 'gemini-3.1-flash-lite'],
  openrouter: ['openai/gpt-4o-mini', 'deepseek/deepseek-chat'],
  openai: ['gpt-4o-mini', 'gpt-4o']
};

/* The name that worked last, per provider, for this tab only. A page load is
   cheap to re-learn on and a stale note is what this replaces. */
function ncModelPick(provider) {
  try {
    const p = sessionStorage.getItem('nc_model_ok_' + provider);
    if (p && (NC_MODELS[provider] || []).indexOf(p) >= 0) return p;
  } catch (e) {}
  return '';
}
function ncModelWorks(provider, model) {
  try { sessionStorage.setItem('nc_model_ok_' + provider, model); } catch (e) {}
}
/* "That model does not exist here" rather than "that request was wrong". */
function ncModelGone(status, reason) {
  if (status === 404) return true;
  return status === 400 && /not found|does not exist|no longer available|is not supported|unsupported model|deprecated/i.test(String(reason || ''));
}

function ncDefaultModel(provider) {
  if (provider === 'local') return ncLocalModel();
  return ncModelPick(provider) || (NC_MODELS[provider] || [])[0] || 'gemini-3.6-flash';
}

/* ---------------------------------------------------------------------------
   THE MODEL ON YOUR OWN MACHINE
   ---------------------------------------------------------------------------
   Ollama serves an HTTP API on localhost:11434. With it running, every AI
   feature on this site can be answered by a model on the visitor's own
   computer: no key, no quota, no request leaving the machine, and it works
   with the wifi off.

   TWO THINGS ABOUT BROWSERS THAT WILL OTHERWISE WASTE AN HOUR.

   Mixed content: a page on https normally may not fetch http. localhost is
   the exception — the spec calls it "potentially trustworthy", so Chrome and
   Edge allow https://novaclip.org to reach http://localhost:11434. Other
   browsers have been stricter at times; if it is refused there, the site has
   to be opened over http for this provider to work.

   CORS: Ollama answers only origins it has been told about, and by default
   that does not include this site. It is set on the OLLAMA_ORIGINS
   environment variable before Ollama starts. Without it the request is
   blocked by the browser and the failure looks identical to Ollama not
   running, which is why ncLocalCheck below reports them apart.
   --------------------------------------------------------------------------- */
const NC_LOCAL_DEFAULT = 'http://localhost:11434';

function ncLocalUrl() {
  try { return (localStorage.getItem('nc_local_url') || NC_LOCAL_DEFAULT).replace(/\/+$/, ''); }
  catch (e) { return NC_LOCAL_DEFAULT; }
}
function ncSetLocalUrl(u) {
  try { u ? localStorage.setItem('nc_local_url', u) : localStorage.removeItem('nc_local_url'); } catch (e) {}
}
/* A 3B model rather than the 7B: it is about 2GB, which fits alongside a
   browser on a 16GB machine without closing anything, and a tool that runs
   beats a better one that swaps. */
function ncLocalModel() {
  try { return localStorage.getItem('nc_local_model') || 'qwen2.5:3b'; } catch (e) { return 'qwen2.5:3b'; }
}
function ncSetLocalModel(m) {
  try { m ? localStorage.setItem('nc_local_model', m) : localStorage.removeItem('nc_local_model'); } catch (e) {}
}

/* Is it there, and what has it got? Returns { ok, models, err } and never
   throws. The three failures it separates are the three that actually happen:
   nothing listening, listening but refusing this origin, and running with the
   wrong model pulled. */
/* Was Ollama there the last time anyone looked? Remembered across page loads,
   because it is the answer to "is there anywhere else to send this" and asking
   the question properly costs a request that usually fails. Only ever written
   by ncLocalCheck — a flag nothing verifies is a lie waiting to happen. */
function ncLocalReady() {
  try { return localStorage.getItem('nc_local_ok') === '1'; } catch (e) { return false; }
}
function ncLocalSeen(ok) {
  try { ok ? localStorage.setItem('nc_local_ok', '1') : localStorage.removeItem('nc_local_ok'); } catch (e) {}
}

async function ncLocalCheck() {
  const url = ncLocalUrl();
  try {
    const res = await fetch(url + '/api/tags', { method: 'GET' });
    if (!res.ok) { ncLocalSeen(false); return { ok: false, models: [], err: 'Ollama answered ' + res.status + '.' }; }
    const j = await res.json();
    const models = (j.models || []).map(m => m.name);
    ncLocalSeen(models.length > 0);
    return {
      ok: true, models: models, err: models.length ? '' :
        'Ollama is running but has no models. Run: ollama pull ' + ncLocalModel()
    };
  } catch (e) {
    ncLocalSeen(false);
    /* fetch rejects the same way for "nothing is listening" and "CORS said
       no", so both possibilities are named rather than guessed between. */
    return { ok: false, models: [], err:
      'No answer from ' + url + '. Either Ollama is not running, or it has not been ' +
      'told to accept this site — set OLLAMA_ORIGINS=' + location.origin + ' and restart it.' };
  }
}

/* Models that answered 400 when told how much to think. Learned at runtime
   rather than listed, and per session — a page load is cheap to re-learn on,
   and a stale list is what this replaces. */
const NC_NO_THINKING = new Set();

/* One visitor's leftovers from when the profile had a key box. Cleared on
   sight rather than left to sit in localStorage on every device that ever
   used the old build, because the box that could delete it is gone. */
try { localStorage.removeItem('nc_ai_key'); } catch (e) {}

/* Returns { text, image, err }. It never throws and it never returns a made-up
   answer: if the model could not be reached, err says so and text is empty, so
   callers can tell "it said nothing" apart from "it could not be asked".

   opts: { provider, model, temperature, maxTokens, search, searchQuery }. provider defaults to
   the active selection (ncActiveProvider); model defaults per provider. Every
   vendor is reached through the worker, which holds the keys. search:true
   grounds the answer in a live Google Search (Gemini-only; the tools: block is
   what asks Google to look it up) and returns the hits in sources. */
/* Vendor error text is written for whoever wrote the request, not for whoever
   is sitting in front of the page. "Request contains an invalid argument" is a
   true sentence that helps a thirteen-year-old with none of it, and it is the
   one they see most, so the handful that actually recur get put into words
   about what to do next. Anything unrecognised is passed through untouched —
   a wrong-but-specific message still beats a vague friendly one. */
function ncSayWhy(reason, status) {
  const r = String(reason || '');
  if (!r) return '';
  if (/invalid argument/i.test(r))
    return 'The AI refused the request as malformed. This is a NovaClip bug rather than ' +
           'anything you did — try once more, and if it keeps happening the model this site ' +
           'asks for has probably changed under it.';
  /* THE SITE'S OWN LIMIT IS NOT GOOGLE'S.
     ai-worker.js allows 20 requests a minute per IP address and says so in its
     own words — "too many requests from this connection". That sentence was
     being swallowed by the quota rule below and shown as "the shared AI is out
     of free requests", which is a different problem with a different fix.
     Everyone behind one router — a school, a family, a phone hotspot — shares
     that allowance, so this is the failure that looks exactly like a dead AI
     while every key involved is working perfectly. */
  if (/from this connection|too many requests/i.test(r))
    return 'NovaClip is limiting how fast this internet connection can ask — 20 questions a minute, ' +
           'shared by everyone on the same wifi. Wait a minute and try again.';
  if (/quota|rate limit|resource has been exhausted/i.test(r))
    return 'NovaClip\'s shared AI is out of free requests for now. The quota refills, so ' +
           'come back in a few minutes.';
  if (/api key not valid|invalid api key|api_key_invalid/i.test(r))
    return 'The key this site uses was rejected by Google. Whoever deployed the worker ' +
           'needs to replace it — nothing on your side can fix this one.';
  if (/safety|blocked|harm/i.test(r))
    return 'The AI would not answer that one. Rephrasing usually works.';
  /* Ollama says: model "qwen2.5:3b" not found, try pulling it first — which is
     exactly right and exactly actionable, so it is passed through with the
     command rather than replaced by something vaguer. */
  if (/try pulling it|not found, try pulling/i.test(r))
    return 'That model is not on this machine yet. In a terminal: ollama pull ' + ncLocalModel();
  if (/not found|does not exist/i.test(r))
    return 'The AI model this page asks for is no longer available. It needs updating in ' +
           'nova.js and on the worker.';
  if (status === 503 || /overloaded|unavailable/i.test(r))
    return 'The AI is overloaded right now. Wait a moment and try again.';
  return r;
}
/* A visitor cannot open a server or replace a key. What only the owner can act on
   goes to the console; the page says what the visitor can do. */
function ncPlainWhy(why, status) {
  const owners = /\bworkers?\b|secret|nova\.js|key this site|binding|malformed|payload|adapter/i.test(why);
  if (!owners && (status < 500 || /overloaded/.test(why))) return why;
  try { console.warn('[NovaClip AI] ' + status + ': ' + why); } catch (e) {}
  return 'The AI is having trouble. Try again in a few minutes.';
}

/* ============================================================================
   WHEN ONE AI RUNS OUT, ASK THE NEXT ONE
   ============================================================================
   A free tier shared by a whole school runs out at about four in the afternoon.
   Until now that was the end of the feature: the page said "out of free
   requests for now, come back in a few minutes", which is true, unhelpful, and
   the last thing a fourteen-year-old with a deadline wants to read.

   There is almost always somewhere else to ask. This file now keeps a list of
   routes per request rather than one, tries them in order, and only reports a
   failure when every one of them has failed. ai-worker.js does the same thing
   one level down — if the shared key is exhausted at Gemini it re-asks at
   OpenRouter or OpenAI before answering — so between the two there are up to
   five chances at an answer where there used to be one.

   WHAT COUNTS AS "RUN OUT". Only a limit or an outage moves the request:
   429, and the 5xx family, and a fetch that never arrived. A 400 is a request
   this site got wrong and every provider will reject it the same way; a 401 or
   403 is a key that needs fixing and hiding that behind a working fallback is
   how a broken key survives for a month. Those stop where they happen, and say
   so.

   WHAT NEVER MOVES. A grounded search is Gemini-only — answering it from a
   model with no web access is not a fallback, it is a different and worse
   answer to a question about what is popular this week, so a searching request
   never drops to the model on your machine. The same goes for anything that
   asked for an image.

   THE COOLDOWN. A route that has just said "no quota" will say it again for
   the next several minutes, and paying a failed request for that on every
   feature the page uses is slow in exactly the moment the site is already
   struggling. So an exhausted route is stood down for ten minutes. It lives in
   sessionStorage, not localStorage: a quota that resets should not need the
   browser closed to be noticed, and a new tab is a fair moment to try again.
   ============================================================================ */
const NC_COOL_MS = 10 * 60 * 1000;
const NC_COOL = (function () {
  try { return JSON.parse(sessionStorage.getItem('nc_ai_cool') || '{}') || {}; }
  catch (e) { return {}; }
})();

function ncCoolSave() {
  try { sessionStorage.setItem('nc_ai_cool', JSON.stringify(NC_COOL)); } catch (e) {}
}
function ncCooling(key) {
  const until = NC_COOL[key] || 0;
  if (!until) return false;
  if (Date.now() >= until) { delete NC_COOL[key]; ncCoolSave(); return false; }
  return true;
}
function ncCool(key, on) {
  if (on === false) delete NC_COOL[key]; else NC_COOL[key] = Date.now() + NC_COOL_MS;
  ncCoolSave();
}

/* A switch is worth knowing about and not worth interrupting for: one small
   line along the bottom, once per session, gone in seven seconds. Somebody
   whose script suddenly reads a little differently deserves to know why, and
   nobody needs to be told twice. */
let NC_SWAP_SAID = false;
function ncSwapNote() {
  if (NC_SWAP_SAID) return;
  NC_SWAP_SAID = true;
  try { if (sessionStorage.getItem('nc_ai_swap_said')) return; sessionStorage.setItem('nc_ai_swap_said', '1'); } catch (e) {}
  if (typeof document === 'undefined' || !document.body) return;
  const el = document.createElement('div');
  el.textContent = (typeof tr === 'function' && tr('ai_swap')) ||
    'The usual AI ran out of requests, so a different one answered this.';
  /* plaintext, not an rtl direction: the site keeps dir=ltr everywhere and
     lets the paragraph find its own side. */
  el.style.cssText =
    'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99999;' +
    'max-width:min(520px,92vw);padding:10px 15px;border-radius:999px;' +
    'background:rgba(15,19,34,.94);color:#e8edf8;border:1px solid rgba(255,255,255,.14);' +
    'font:500 13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;' +
    'box-shadow:0 10px 30px rgba(0,0,0,.4);unicode-bidi:plaintext;transition:opacity .5s';
  document.body.appendChild(el);
  setTimeout(function () { el.style.opacity = '0'; }, 6200);
  setTimeout(function () { el.remove(); }, 6900);
}

/* Is this failure worth asking someone else about? */
function ncWorthSwitching(status, reason) {
  if (status === 0) return true;                       /* never arrived */
  if (status === 429) return true;
  if (status >= 500) return true;
  return /quota|rate limit|resource has been exhausted|overloaded|try again later/i.test(String(reason || ''));
}

/* The routes this request may take, best first, cooled-down ones removed.
   Each is { key, kind, provider, model, label }: kind is how to send it,
   provider is who ends up answering, label is what to call it in a sentence
   aimed at the reader. */
function ncRoutes(provider, model, opts) {
  const shared = function (p) {
    return { key: 'worker:' + p, kind: 'worker', provider: p,
             model: p === provider ? model : ncDefaultModel(p),
             label: 'NovaClip\'s shared AI' };
  };
  const here = { key: 'local', kind: 'local', provider: 'local', model: ncLocalModel(),
                 label: 'the model on this machine' };
  const want = [];

  /* ONLY GOOGLE CAN WATCH A VIDEO. Any other model is handed the question and
     not the video, and answers anyway: clips, times and quotes made up from
     nothing. So a video question goes to Google or fails and says so. */
  if (opts.video) return [shared('gemini')];

  if (provider === 'local') {
    /* A model on your own machine has no quota to run out of, so the only
       reason to leave it is that it is not running. */
    want.push(here, shared('gemini'));
  } else {
    want.push(shared(provider));
    if (provider !== 'gemini') want.push(shared('gemini'));
    /* Offline last, and only if Ollama has actually answered here before —
       and never for a request that needs the live web or draws a picture,
       neither of which a small text model can do at all. */
    /* Watching a video is Google-only too. A small text model on your laptop
       cannot open a YouTube link at all, and falling over to one would turn
       "Google could not reach that video" into an answer invented from the
       URL — which reads like it worked. */
    const needsGoogle = !!opts.search || !!opts.video ||
                        /image|imagen|vision/i.test(String(model || ''));
    if (!needsGoogle && ncLocalReady()) want.push(here);
  }

  const open = want.filter(function (r) { return !ncCooling(r.key); });
  /* Everything is cooling: try the first one anyway rather than refuse
     without asking. A cooldown is a guess about the next ten minutes, not a
     fact, and the caller would rather wait for a real answer than get a
     cached excuse. */
  return open.length ? open : [want[0]];
}

/* THE HEADERS EVERY AI REQUEST CARRIES, from this file and from the four that
   call the worker themselves (ai-director, hype, moderate, tts).

   X-NC-Token is a day pass the accounts worker signs: a scrambled account
   number and the plan, nothing else. The first question of a visit waits for
   it, two seconds at most; without one the worker counts the request against
   the internet connection, which a whole school may be sharing. */
let ncTokAsked = 0, ncTokWait = null;
function ncAiToken() {
  let have = null;
  try { have = JSON.parse(localStorage.getItem('nc_ai_tok') || 'null'); } catch (e) {}
  const now = Date.now();
  const good = !!(have && have.code === ncCode() && ncCode() && typeof have.t === 'string' && have.exp - now > 60000);
  /* Renewed with two hours to spare, and asked for at most once in five
     minutes whatever the answer was. */
  if ((!good || have.exp - now < 2 * 3600000) && !ncTokWait && now - ncTokAsked > 5 * 60000 && ncServer() && ncMayTalk()) {
    ncTokAsked = now;
    ncTokWait = ncNeedAccount().then(function (a) {
      return ncApi('/ai/token', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ code: a.code, key: a.key }) });
    }).then(function (r) {
      if (!r || !r.token || !r.exp) return '';
      localStorage.setItem('nc_ai_tok', JSON.stringify({ t: r.token, exp: r.exp, code: ncCode(), tier: r.tier || '' }));
      return r.token;
    }).catch(function () { ncTokAsked = now - 5 * 60000 + 15000; return ''; }).finally(function () { ncTokWait = null; });   /* a failure may be asked again in 15 s */
  }
  if (good) return Promise.resolve(have.t);
  if (!ncTokWait) return Promise.resolve('');
  /* As long as a slow phone needs. The AI answers nobody without one, so going on
     after two seconds only turned a slow connection into a refusal. */
  return Promise.race([ncTokWait, new Promise(function (ok) { setTimeout(function () { ok(''); }, 12000); })]);
}
async function ncAiHeaders() {
  /* EVERY AI BUTTON PASSES HERE, so this is where a parent's "no AI" is kept.
     It used to cover two pages, while the editor, the trends page, the
     assistant and the others went on asking. */
  if (window.ncOff && window.ncOff('ai')) throw new Error(tr('ui_lock_b'));
  const h = { 'Content-Type': 'application/json' };
  try {
    const tok = await ncAiToken();
    if (tok) h['X-NC-Token'] = tok;
    const own = ncOwnerSession();
    if (own) h['X-NC-Owner'] = own;
  } catch (e) {}
  return h;
}
window.ncAiHeaders = ncAiHeaders;

/* Somebody told the AI they want to hurt themselves, and the worker answered
   with people to call instead of asking a model (X-NovaClip-Care). Shown on
   its own, because the page behind it was expecting a list of titles. */
function ncCareCard(res, raw) {
  try {
    const said = res && res.headers ? res.headers.get('X-NovaClip-Care') : '';
    if (!said || !document.body) return false;
    return ncCareShow(said, JSON.parse(raw).candidates[0].content.parts[0].text);
  } catch (e) { return false; }
}
/* `about` is 'hurt' when the message was about somebody hurting the writer: the
   numbers are then the ones for that, and the ones that can be rung are buttons. */
const NC_HURT = {
  id: ['Kamu berhak merasa aman', [['Telepon SAPA 129', 'tel:129'], ['WhatsApp SAPA', 'https://wa.me/628111129129']], 'Nomor di negara lain', 'Tutup'],
  pt: ['Mereces estar em segurança', [['Ligar 116 111', 'tel:116111']], 'Linhas noutros países', 'Fechar'],
  es: ['Mereces estar a salvo', [], 'Líneas de ayuda por país', 'Cerrar'],
  en: ['You deserve to be safe', [['Indonesia: call 129', 'tel:129'], ['Portugal: call 116 111', 'tel:116111']], 'Child helplines in every country', 'Close']
};
function ncCareShow(said, text, about) {
  try {
    const old = document.getElementById('nccare'); if (old) old.remove();
    const el = document.createElement('div');
    el.id = 'nccare';
    el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'nccaret');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(4,8,16,.72)';
    const w = { id: ['Kamu tidak sendirian', 'Cari bantuan gratis', 'Tutup'], pt: ['Não estás sozinho nisto', 'Encontrar ajuda grátis', 'Fechar'],
                es: ['No tienes que pasar por esto a solas', 'Buscar ayuda gratis', 'Cerrar'] }[said]
              || ['You do not have to go through this alone', 'Find a free helpline', 'Close'];
    const hurt = about === 'hurt' ? NC_HURT[said] || NC_HURT.en : null;
    if (hurt) { w[0] = hurt[0]; w[1] = hurt[2]; w[2] = hurt[3]; }
    el.innerHTML = '<div style="max-width:440px;max-height:calc(100dvh - 40px);overflow:auto;box-sizing:border-box;background:#11151f;color:#EAF2FF;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:24px;font:16px/1.6 system-ui,sans-serif">' +
      '<h2 id="nccaret" style="margin:0 0 10px;font-size:1.2rem"></h2><p style="margin:0 0 16px"></p>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap"><a target="_blank" rel="noopener" href="https://findahelpline.com" style="flex:1 1 170px;min-height:44px;box-sizing:border-box;padding:6px 12px;text-align:center;line-height:1.3;display:grid;place-items:center;border-radius:12px;background:#00F0FF;color:#04121a;font-weight:700;text-decoration:none"></a>' +
      '<button type="button" style="flex:1 1 90px;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:transparent;color:inherit;font:inherit;cursor:pointer"></button></div></div>';
    el.querySelector('h2').textContent = w[0]; el.querySelector('p').textContent = text;
    el.querySelector('a').textContent = w[1]; el.querySelector('button').textContent = w[2];
    /* The page behind is out of reach while this is open, for the keyboard too:
       Tab goes round the two buttons, Escape closes, and whoever was typing is
       back where they were. */
    const link = el.querySelector('a'), shut = el.querySelector('button'), before = document.activeElement;
    if (hurt) {
      link.href = 'https://childhelplineinternational.org/helplines/';
      hurt[1].forEach(function (n) {
        const a = link.cloneNode(false); a.textContent = n[0]; a.href = n[1];
        if (/^tel:/.test(n[1])) { a.removeAttribute('target'); a.removeAttribute('rel'); }
        link.parentNode.insertBefore(a, link);
      });
      /* All of it on a small phone, Close included. */
      el.style.padding = '10px'; el.firstChild.style.padding = '16px'; el.firstChild.style.font = '14px/1.45 system-ui,sans-serif'; el.firstChild.style.maxHeight = 'calc(100dvh - 20px)'; el.querySelector('p').style.marginBottom = '12px';
      if (hurt[1].length) { link.style.background = 'transparent'; link.style.color = 'inherit'; link.style.border = '1px solid rgba(255,255,255,.25)'; }
    }
    const stops = [].slice.call(el.querySelectorAll('a,button'));
    const done = function () { el.remove(); try { if (before && before.isConnected) before.focus(); } catch (e) {} };
    shut.onclick = done;
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(); }
      else if (e.key === 'Tab') { e.preventDefault(); stops[(stops.indexOf(document.activeElement) + (e.shiftKey ? stops.length - 1 : 1)) % stops.length].focus(); }
    });
    document.body.appendChild(el);
    stops[0].focus();
    return true;
  } catch (e) { return false; }
}
window.ncCareCard = ncCareCard; window.ncCareShow = ncCareShow;
/* What the page behind the card says: nothing went wrong, and nothing has to be
   asked again. The address stays on the page after the card is closed. */
const NC_CALM = { en: 'Take a moment. This can wait. Free help, any time: findahelpline.com',
  id: 'Istirahat sebentar. Ini bisa menunggu. Bantuan gratis, kapan saja: findahelpline.com',
  pt: 'Faz uma pausa. Isto pode esperar. Ajuda grátis, a qualquer hora: findahelpline.com',
  es: 'Tómate un momento. Esto puede esperar. Ayuda gratis, a cualquier hora: findahelpline.com' };

async function ncAsk(prompt, opts) {
  opts = opts || {};
  if (window.ncOff && window.ncOff('ai')) return { text: '', image: '', err: tr('ui_lock_b') };
  const provider = opts.video ? 'gemini' : opts.provider || ncActiveProvider();
  const model = opts.model || ncDefaultModel(provider);
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: opts.temperature == null ? 0.7 : opts.temperature }
  };
  if (opts.maxTokens) body.generationConfig.maxOutputTokens = opts.maxTokens;
  if (opts.search) body.tools = [{ google_search: {} }];

  /* A PUBLIC YouTube URL that Gemini watches for itself.
     The file is never downloaded, never reaches this browser and never reaches
     the worker — Google fetches it at their end, which is the only way any of
     this is allowed to work. Unlisted and private videos are refused by them,
     not by us, and the sentence that comes back says so.

     videoFrom/videoTo trim what gets watched. They are what stops a two-hour
     video being billed like a two-hour video, so pass them whenever the answer
     only needs part of it. */
  if (opts.video) {
    const vp = { file_data: { file_uri: opts.video } };
    if (opts.videoFrom != null || opts.videoTo != null) {
      vp.video_metadata = {};
      if (opts.videoFrom != null) vp.video_metadata.start_offset = Math.round(opts.videoFrom) + 's';
      if (opts.videoTo != null) vp.video_metadata.end_offset = Math.round(opts.videoTo) + 's';
    }
    body.contents[0].parts.push(vp);
  }

  /* THINKING TOKENS COUNT AGAINST maxOutputTokens.
     A thinking Gemini reasons before it answers, and that reasoning is billed
     to the same budget as the reply — but it is not returned, so from the page
     it looks like the model simply stopped mid-sentence. Publish asked for 1200
     tokens of edit plan, the model spent most of them thinking, and what came
     back was half a JSON object. The page called that "unreadable", which sent
     us looking at the key and the worker for an hour.

     Every JSON-shaped feature here wants the answer, not the reasoning, so
     thinking is off by default and opt-in per call with { think: true }.

     Which models accept the field is NOT hard-coded. It was, against
     gemini-2.5-flash, and then the default model became gemini-3.6-flash and
     the rule silently stopped matching — a list of model names is a thing that
     goes stale without failing loudly. Sending the field to a model that does
     not take it is a 400, so instead it is sent, and a rejection that names it
     is caught below and retried once without it. The answer is remembered for
     the rest of the session, so it costs one wasted call per model per page. */
  const wantThinking = provider === 'gemini' && !NC_NO_THINKING.has(model);
  if (wantThinking) {
    body.generationConfig.thinkingConfig = { thinkingBudget: opts.think ? -1 : 0 };
  }

  const routes = ncRoutes(provider, model, opts);
  const tried = [];
  let data = null, err = '', raw = '';
  let via = null, answered = '', switchedFrom = '', code = 0, grounding = '', calm = '';

  {
    /* WHO THE MONTHLY AI ALLOWANCE IS COUNTED AGAINST is settled by
       ncAiHeaders(), below ncAsk: the account, vouched for by the accounts
       worker. This page used to send an id it made up and a header saying
       which plan it was on, and the worker believed both. */

    /* One request down one route, in a form all three of them take. */
    async function send(route) {
      /* Ollama speaks its own request and reply shape. Rather than teach every
         caller of ncAsk a second one, the reply is translated here into the
         shape the rest of this function already reads — so a page that asks
         for an edit plan cannot tell which machine answered. */
      if (route.kind === 'local') {
        const res = await fetch(ncLocalUrl() + '/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: route.model,
            stream: false,
            messages: [{ role: 'user', content: prompt }],
            options: {
              temperature: body.generationConfig.temperature,
              /* Ollama's own name for the cap, and unlike Gemini it does not
                 spend any of it thinking. */
              num_predict: opts.maxTokens || -1
            }
          })
        });
        const txt = await res.text().catch(function () { return ''; });
        if (!res.ok) return { res: res, raw: txt };
        let j = null;
        try { j = JSON.parse(txt); } catch (e) { return { res: res, raw: txt }; }
        const said = (j.message && j.message.content) || j.response || '';
        return {
          res: res,
          raw: JSON.stringify({
            candidates: [{
              content: { parts: [{ text: said }] },
              finishReason: j.done_reason === 'length' ? 'MAX_TOKENS' : 'STOP'
            }]
          })
        };
      }
      const aiFetch = async function () {
        const asked = { provider: route.provider, model: route.model,
          payload: body, search: opts.search === true,
          searchQuery: opts.searchQuery || '' };
        /* The second search and the time it looks back over. Trend Spotter has
           always passed both, and neither was ever sent. */
        if (opts.searchQuery2) asked.searchQuery2 = opts.searchQuery2;
        if (opts.freshness) asked.freshness = opts.freshness;
        /* Two things a caller can tell the worker about its own request.
           shared: the prompt is fixed text with nothing anybody typed in it,
           so one answer can serve everybody who asks the same (a help card
           being translated). light: true sends it to the small model, false
           keeps it off it; left out, the worker decides by how short an
           answer was asked for. */
        if (opts.shared === true) asked.shared = true;
        if (opts.light === true || opts.light === false) asked.light = opts.light;
        return fetch(NC_AI_WORKER, { method: 'POST', headers: await ncAiHeaders(), body: JSON.stringify(asked) });
      };
      let res = await aiFetch();
      /* "Which account is asking?" The token has run out or was never taken:
         a new one, once, instead of telling somebody to reload the page. */
      if (res.status === 401 && res.headers.get('X-NC-Need-Token') && !opts.__token) {
        opts.__token = true;
        try { localStorage.removeItem('nc_ai_tok'); } catch (e) {}
        ncTokAsked = 0;
        if (await ncAiToken()) res = await aiFetch();
      }
      const said = await res.text().catch(function () { return ''; });
      if (ncCareCard(res, said)) calm = NC_CALM[res.headers.get('X-NovaClip-Care')] || NC_CALM.en;
      return { res: res, raw: said };
    }


    /* ONE ROUTE, TRIED AS FAR AS IT IS WORTH TRYING.
       The two retries below — dropping thinkingConfig, and asking again with a
       bigger budget — are about one provider's habits, so they belong inside a
       single route rather than around the list of them. Returns
       { ok, raw, status, reason, err }; it never throws, because a route that
       cannot be reached is a result the loop needs, not an exception. */
    async function ask(route) {
      let out = null;
      try {
        out = await send(route);

    /* "This model does not know what thinkingConfig is." Drop it, remember
       that, and ask again — otherwise a model rename turns every AI feature on
       the site off at once.

       This used to fire only when the refusal mentioned "thinking" or
       "thought", which assumed Google names the field it rejected. It very
       often does not: the reply is the bare

         Request contains an invalid argument.

       with nothing pointing at a cause. So the retry never ran, publish.html
       showed that sentence to a fourteen-year-old, and the self-healing this
       whole block exists for did nothing.

       So a 400 that names nothing is enough to try once more without the field. The cost is
       one extra call, only on a request that already failed, only while
       thinkingConfig was in it — and the answer is remembered for the session,
       so a model that rejects it costs one wasted call per page rather than
       one per feature. If the second attempt fails too, its error is the one
       reported, so a genuine problem is not hidden behind the retry. */
        /* ONLY WHEN IT CAN BE THAT: the refusal names it, or names nothing. Taking
           every 400 for this one asked a refused question twice and left thinking
           on for the rest of the page. */
        if (out.res.status === 400 && wantThinking && body.generationConfig.thinkingConfig && /think|thought|invalid argument/i.test(out.raw || '')) {
          NC_NO_THINKING.add(route.model);
          delete body.generationConfig.thinkingConfig;
          out = await send(route);
        }

    /* ------------------------------------------------------------------
       RAN OUT OF ROOM? ASK AGAIN WITH MORE ROOM.
       ------------------------------------------------------------------
       Every caller here asks for one JSON object, and half a JSON object is
       worth nothing — so a MAX_TOKENS finish is not a result, it is a failed
       call that happens to have a body.

       What the pages did instead was tell the reader to type less. Publish
       said "a shorter description usually gets a complete one" to somebody
       whose description was "Neymar playing football": three words, and the
       advice was both useless and wrong about whose fault it was. The length
       of the question is almost never what filled the budget.

       What fills it is thinking. The block above exists because some models
       refuse thinkingConfig, and when one does, the retry goes out with
       thinking ON — and a reasoning model can spend a thousand tokens before
       it writes its first brace. Neither the caller nor the reader can see
       any of that; from the page it looks like the model stopped mid-word.

       So: one more attempt, with three times the budget, only when the answer
       came back truncated. Bounded — it never loops, and it only ever costs a
       second call on a request that already failed. */
        let widen = 0;
        try {
          const first = JSON.parse(out.raw || '{}');
          const why = first.candidates && first.candidates[0] && first.candidates[0].finishReason;
          const asked = body.generationConfig.maxOutputTokens;
          if (why === 'MAX_TOKENS' && asked && !opts.__widened) widen = Math.min(asked * 3, opts.think ? 8192 : 4096);   /* the worker's own limits */
          if (widen <= asked) widen = 0;
        } catch (e) { /* not JSON, or no candidates — the paths below report it */ }
        if (widen) {
          body.generationConfig.maxOutputTokens = widen;
          opts.__widened = true;
          out = await send(route);
        }
      } catch (e) {
        /* For a model on this machine the connection is not the suspect, and
           "check your connection" sends someone to their router over a service
           that is simply not started. Status 0 means the request never landed,
           which the loop treats as a reason to try somewhere else. */
        return { status: 0, reason: '', err: route.kind === 'local'
          ? 'No answer from ' + ncLocalUrl() + '. Start Ollama, or check it is allowed ' +
            'to answer this site (OLLAMA_ORIGINS=' + location.origin + ').'
          : 'Could not reach the AI. Check your connection.' };
      }

      const r = out.res;
      if (r.ok) {
        /* Remember the name that answered, so the rest of this tab skips a
           model that has been retired instead of re-discovering it. */
        if (route.kind === 'worker') ncModelWorks(route.provider, route.model);
        /* Which vendor actually wrote this. The worker names itself in a
           header, and names the one it started at when it had to switch —
           without it, a Gemini outage answered by OpenAI is invisible here and
           the page cannot say why the voice changed. */
        let by = '', from = '', ground = '';
        try {
          by = r.headers.get('X-NovaClip-Provider') || '';
          from = r.headers.get('X-NovaClip-Switched') || '';
          /* Whether this answer actually saw the live web. The worker drops the
             grounding rather than the answer when Google's separate search
             quota runs out, and says so here. */
          ground = r.headers.get('X-NovaClip-Grounding') || '';
          /* Did the worker recognise this device as the owner's? Shown on
             the owner marker, because "unlimited" that silently is not —
             the worker has no OWNER_PASS yet, or the passphrase was typed
             before this existed — is the kind of thing that wastes an
             evening. */
          try {
            if (ncOwnerSession()) {
              window.NC_OWNER_LIVE = r.headers.get('X-NC-Owner-Mode') === '1';
              window.dispatchEvent(new CustomEvent('nc-owner-live', { detail: window.NC_OWNER_LIVE }));
            }
          } catch (e) {}
          /* What is left of the month's AI allowance. Parked on window and in
             storage so a counter can show it going down, rather than the
             first mention of a budget being the moment it runs out. Absent on
             a paid plan and when the worker has no KV to count in, and the
             reader has to cope with that: no number means no budget, not
             zero. */
          const left = r.headers.get('X-NC-Budget-Left');
          if (left !== null && left !== '') {
            window.NC_BUDGET = {
              left: parseInt(left, 10),
              max: parseInt(r.headers.get('X-NC-Budget-Max') || '0', 10),
              groundedLeft: parseInt(r.headers.get('X-NC-Budget-Grounded-Left') || '0', 10),
              at: Date.now()
            };
            try { localStorage.setItem('nc_budget', JSON.stringify(window.NC_BUDGET)); } catch (e) {}
            try { window.dispatchEvent(new CustomEvent('nc-budget', { detail: window.NC_BUDGET })); } catch (e) {}
          }
        } catch (e) {}
        return { ok: true, raw: out.raw, status: r.status, by: by || route.provider,
                 from: from, ground: ground };
      }

      /* Both Google and ai-worker.js explain a failure in the body; the status
         alone is the least useful part of it. "The AI service answered 500." is
         what this page used to say when the worker was sitting there telling us
         its key was missing. */
      let reason = '';
      try {
        const j = JSON.parse(out.raw || '{}');
        reason = j.error && (typeof j.error === 'string' ? j.error : j.error.message) || '';
      } catch (e) {}

      /* THE NAME IS DEAD, NOT THE REQUEST.
         The worker walks its own copy of NC_MODELS before it answers, so by
         the time a "no such model" reaches here every name has already been
         tried and retrying from this side would just spend the same calls
         twice. What is left to do is say which file has the dead string in it,
         because that is the one thing the status code never tells anybody. */
      const gone = ncModelGone(r.status, reason);

      let why = '';
      if (gone) {
        why = 'The AI model names this site uses are not being served any more (asked for ' +
              route.model + '). They need updating in nova.js and on the worker.';
      }
      if (!why) why = ncSayWhy(reason, r.status) || ('The AI service answered ' + r.status + '.');
      /* A 5xx with nothing to say is the one case where the status really is all
         we know, so name the likely cause rather than leaving a bare number. */
      if (!reason && r.status >= 500 && route.kind === 'worker') {
        why = 'The AI service answered ' + r.status + '. That usually means the ' +
              'NovaClip worker is misconfigured — open ' + NC_AI_WORKER + '/health to see.';
      }
      if (route.kind === 'worker') why = ncPlainWhy(why, r.status);
      /* WHICH ALLOWANCE RAN OUT, NOT JUST THAT ONE DID.
         ai-worker.js sets X-NC-Budget-Kind to 'grounded' when the monthly
         live-scan cap is what refused, and to 'credits' when it is the whole
         AI allowance. Those need different sentences and until now both were
         thrown away here, so Trend Spotter printed the same vague "no live
         search this time" for a quota the worker had named precisely. */
      let budgetKind = '';
      try { budgetKind = r.headers.get('X-NC-Budget-Kind') || ''; } catch (e) {}
      return { status: r.status, reason: reason, err: why, budgetKind: budgetKind };
    }

    /* ------------------------------------------------------------------
       DOWN THE LIST UNTIL SOMEONE ANSWERS
       ------------------------------------------------------------------
       Each failure either stops here or moves on, and nothing else happens in
       between: no waiting, no repeats of the same route. Worst case is one
       request per route, which is three. */
    let last = null;
    for (let i = 0; i < routes.length; i++) {
      const route = routes[i];
      tried.push(route);
      const got = await ask(route);
      if (got.ok) {
        via = route; raw = got.raw; answered = got.by; switchedFrom = got.from;
        grounding = got.ground || '';
        ncCool(route.key, false);   /* it works again — stop skipping it */
        break;
      }
      last = got;
      if (!ncWorthSwitching(got.status, got.reason)) break;
      ncCool(route.key);
    }

    if (!via) {
      /* ------------------------------------------------------------------
         THE SEARCH RAN OUT, NOT THE AI
         ------------------------------------------------------------------
         Google meters live-web grounding separately from the model itself, on a
         much smaller free allowance, and a grounded request cannot fail over to
         another vendor — only Gemini can search. So Trend Spotter, the one
         caller that asks for search:true, reported "NovaClip's shared AI is out
         of free requests" on days when every other AI feature on the site
         answered perfectly. The message was wrong about what had run out and
         wrong about what to do.

         One more attempt without the search. An ungrounded scan is worse than a
         grounded one — the result carries searchFailed so the page can say so —
         and it is far better than telling somebody the AI is dead while it is
         answering everywhere else. Bounded: __nosearch stops it recursing. */
      if (opts.search && !opts.__nosearch &&
          ncWorthSwitching((last && last.status) || 0, last && last.reason)) {
        const plain = await ncAsk(prompt, Object.assign({}, opts,
                                  { search: false, __nosearch: true }));
        if (plain && plain.care) return plain;
        if (plain && !plain.err) {
          plain.searchFailed = true;
          /* Why, so the panel can say "that is your three live scans for this
             month" instead of leaving somebody to guess. */
          plain.searchFailedWhy = (last && last.budgetKind) ||
                                  ((last && last.status === 429) ? 'quota' : 'other');
          return plain;
        }
      }

      /* The HTTP status leaves here as well as the sentence. A reader needs the
         sentence; whoever is working out why the site has been failing since
         Tuesday needs the number, and it was thrown away at this line. */
      code = (last && last.status) || 0;
      err = (last && last.err) || 'Could not reach the AI. Check your connection.';
      /* "Out of free requests" reads like nobody tried the alternatives, so
         when there were alternatives, say that they were tried too. */
      if (tried.length > 1) {
        /* Vendor text does not reliably end in a full stop, and two sentences
           run together read as one broken one. */
        if (!/[.!?]$/.test(err)) err += '.';
        err += ' Every AI NovaClip could reach was asked (' + tried.length + ' of them) and ' +
               'none of them could answer. Give it a few minutes — this is almost always ' +
               'busy rather than broken.';
      }
    } else {
      try { data = JSON.parse(raw); }
      catch (e) { err = 'The AI service sent something that was not an answer.'; }
    }
  }
  /* `care`: the help card is up. Not an answer, so there is no text to draw, to keep
     in the history or to pay coins for; `err` is the one calm line above, for a page
     that only knows how to show an error. */
  if (calm) return { text: '', image: '', err: calm, care: true, sources: [], cut: false, finish: '', via: '', switched: '', status: 200 };
  if (err) return { text: '', image: '', err: err, via: '', switched: '', status: code,
                    tried: tried.map(function (t) { return t.key; }) };

  let text = '', image = '';
  const cand = data && data.candidates && data.candidates[0];
  const parts = cand && cand.content && cand.content.parts;
  (parts || []).forEach(p => {
    if (p.text) text += p.text;
    if (p.inlineData) image = 'data:image/png;base64,' + p.inlineData.data;
  });

  /* Why it stopped, not just that it stopped. A truncated answer and a refused
     one both arrive as "no usable text", and telling a user to try again is
     only good advice for one of them. */
  const finish = (cand && cand.finishReason) || '';
  const blocked = (data && data.promptFeedback && data.promptFeedback.blockReason) || '';
  const cut = finish === 'MAX_TOKENS';

  if (!text && !image) {
    if (blocked || finish === 'SAFETY') {
      err = 'The AI declined to answer that one. Rephrase it and try again.';
    } else if (cut) {
      /* The retry above already tripled the budget, so reaching here means it
         filled a very large one without writing a word. Almost always the
         model reasoning past its own limit; almost never the question. */
      err = 'The AI used up its whole budget without writing an answer — twice. '
          + 'That is the model, not your question. Try once more.';
    } else {
      err = 'The AI returned nothing that time. Try again.';
    }
  }

  /* Live-search hits, when search:true was asked for. Gemini puts them in
     groundingMetadata — top-level in some versions, on the candidate in others.
     Only real pages are listed: Gemini also names the search tool itself, and a
     source list that starts with "Google Search" is noise. */
  const gm = data && (data.groundingMetadata ||
    (data.candidates && data.candidates[0] && data.candidates[0].groundingMetadata));
  const chunks = gm && gm.groundingChunks || [];
  const sources = [];
  chunks.forEach(c => {
    if (c.web && c.web.uri && c.web.title) sources.push({ uri: c.web.uri, title: c.web.title, date: c.web.date || '' });
  });

  /* Who answered in the end, and whether that was the first choice. A feature
     that wants to say "the usual AI was busy, this came from somewhere else"
     has what it needs; one that does not care can go on ignoring it, which is
     every existing caller. */
  const hopped = !!(via && routes[0] && via.key !== routes[0].key);
  const switched = hopped
    ? ('The first AI could not answer, so this one came from ' + via.label +
       (answered && answered !== via.provider ? ' (' + answered + ')' : '') + '.')
    : (switchedFrom
        /* No hop here, but the worker made one of its own — the vendor it
           usually asks was out, so it asked a different one. */
        ? ('The usual AI was out of requests, so this was answered by ' + (answered || 'another model') + '.')
        : '');
  try { window.ncLastVia = { route: via ? via.key : '', provider: answered, switched: switched, tried: tried.length }; } catch (e) {}
  if (switched) ncSwapNote();

  return { text: text, image: image, sources: sources, err: err, cut: cut, finish: finish,
           via: via ? via.key : '', provider: answered, switched: switched,
           /* Asked for live search and did not get it. The caller decides what
              to say; what it must not do is present this as a searched answer. */
           /* 'quota' joins these: the worker no longer refuses a scan once the
              week's live one is gone, it answers from what the model already
              knows and says so here. That is still an answer that did not see
              the web, so it must still be flagged — what changes is the
              sentence the panel prints, because a plan is not a fault. */
           searchFailed: !!(opts.search &&
             (grounding === 'dropped' || grounding === 'none' || grounding === 'quota')),
           searchFailedWhy: (opts.search &&
             (grounding === 'dropped' || grounding === 'none' || grounding === 'quota'))
             ? grounding : '' };
}

/* ============================================================================
   READING JSON OUT OF AN ANSWER
   ============================================================================
   Four pages ask the model for JSON and then have to find it in a reply that
   may be fenced, prefaced with "Sure!", or cut off mid-object. The obvious
   /\{[\s\S]*\}/ is wrong in the last case: it runs from the first brace to the
   LAST one in the string, and in a truncated answer that last brace closes an
   inner object, so the match is unbalanced and never parses.

   This walks the text instead, ignoring braces inside strings, and returns the
   first balanced value. Returns null when there is no complete one — which is
   a real answer to "did it send me JSON", unlike a throw.

   The subtlety is which opening brace to trust. Scanning for "the first brace
   that balances" is not enough: in a truncated plan the outer object never
   closes but the step objects inside it do, so that rule hands back one step
   and the page shows a confident, wrong, one-line plan. Silently wrong is worse
   than the error this replaced.

   So a brace only counts as a start if what follows it could begin real JSON —
   a quoted key, or an empty object. That skips prose ("use { curly braces }")
   while committing to the genuine outer object, and when that one does not
   close we stop rather than descend into its wreckage, because everything after
   it is a fragment of it.
   ============================================================================ */
function ncJSON(text) {
  if (!text) return null;
  const fence = String(text).match(/```(?:json)?\s*([\s\S]*?)```/i);
  const s = fence ? fence[1] : String(text);

  for (let i = 0; i < s.length; i++) {
    const open = s[i];
    if (open !== '{' && open !== '[') continue;
    const rest = s.slice(i + 1).replace(/^\s+/, '');
    const plausible = open === '{'
      ? /^["}]/.test(rest)
      : /^[["\d\-{\]]|^(true|false|null)/.test(rest);
    if (!plausible) continue;

    const close = open === '{' ? '}' : ']';
    let depth = 0, inStr = false, esc = false, balanced = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (esc) { esc = false; continue; }
      if (inStr) {
        if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') { inStr = true; continue; }
      if (c === open) depth++;
      else if (c === close && --depth === 0) {
        balanced = true;
        try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { break; }
      }
    }
    /* Balanced but unparseable is a bad candidate — keep looking. Never
       balanced means the answer stops inside this value, and nothing further
       along is a sibling of it. */
    if (!balanced) return null;
  }
  return null;
}
window.ncJSON = ncJSON; window.ncSayWhy = ncSayWhy;

window.ncAsk = ncAsk;
/* The local-model controls, so a page (or the console) can point the site at
   a model on this machine and check whether it is actually there. */
window.ncLocalCheck = ncLocalCheck; window.ncLocalUrl = ncLocalUrl;
window.ncSetLocalUrl = ncSetLocalUrl; window.ncLocalReady = ncLocalReady;
/* The failover, exposed so a page (or a probe) can see which routes a request
   would take and clear a cooldown by hand. */
window.ncRoutes = ncRoutes; window.ncCool = ncCool; window.ncCooling = ncCooling;
window.ncLocalModel = ncLocalModel; window.ncSetLocalModel = ncSetLocalModel;
/* One call to move every AI feature on the site onto your own machine, and
   the same call with no argument to put it back. */
window.ncUseLocal = function (on) {
  try {
    if (on === false) localStorage.removeItem('nc_ai_provider');
    else localStorage.setItem('nc_ai_provider', 'local');
  } catch (e) {}
  return ncActiveProvider();
};
window.ncActiveProvider = ncActiveProvider; window.ncDefaultModel = ncDefaultModel;
/* The worker's address, exported for the same consumers that use ncAsk:
   hype.js, moderate.js and nova-globe.js all reach it through this. jarvis.js
   used it too, for the /tts endpoint its voice spoke through; that file and
   that voice are gone, the other three are not. */
window.NC_AI_WORKER_URL = NC_AI_WORKER;

/* ============================================================================
   THE SELF-CHECK — "how do I know this is not still a demo?"
   ============================================================================
   Several things on this site have two modes, and from the outside they look
   identical. Checkout either charges a card or plays a convincing animation.
   The community pages either reach a Worker or fall back to this browser
   alone. The AI either reaches a Worker holding a key or refuses. Signing in
   with Google is a fourth, separate thing that does not switch any of the
   other three on — which is the confusion this exists to end.

   So each row here is answered by actually asking, not by assuming. Both
   Workers already say which of the two they are at /health, because deploying
   one at the other's address is the mistake that made every AI feature answer
   500 — and a self-check that trusted the address would have reported that
   catastrophe as fine.

   Nothing here prints a secret. A key is "set" or "not set"; that is the whole
   vocabulary, and it is deliberate.
   ============================================================================ */
function ncYouTube() {
  try {
    /* the pass is in the tab, the channel's name in the browser */
    const s = JSON.parse(localStorage.getItem('nc_yt') || 'null'), pass = JSON.parse(sessionStorage.getItem('nc_yt_t') || 'null');
    if (s && pass && pass.exp > Date.now()) return { on: true, channel: s.channel || '' };
    if (s) return { on: false, expired: !!pass, channel: s.channel || '' };
  } catch (e) {}
  return { on: false };
}

async function ncProbe(base, want) {
  if (!base) return { live: false, why: 'No address configured.' };
  try {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 8000) : 0;
    const r = await fetch(base.replace(/\/$/, '') + '/health', ctl ? { signal: ctl.signal } : undefined);
    clearTimeout(timer);
    const body = await r.json().catch(() => ({}));
    /* The wrong Worker at the right address answers 200 and looks healthy.
       This is the check that catches it. */
    if (body.worker && body.worker !== want)
      return { live: false, why: 'This address is running the ' + body.worker +
        ' Worker, not the ' + want + ' one. The two are swapped.' };
    if (!body.worker)
      return { live: false, why: 'Answered, but not as a NovaClip Worker — check the address.' };
    if (!body.ok)
      return { live: false, why: want === 'ai'
        ? 'Deployed, but no GEMINI_API_KEY secret is set on it.'
        : 'Deployed, but its DB KV namespace is not bound.' };
    return { live: true, why: 'Answering as the ' + want + ' Worker, configured.' };
  } catch (e) {
    return { live: false, why: 'No answer from ' + base + ' — not deployed, or the address is wrong.' };
  }
}

/* One real call at the vendor, through the worker's own probe endpoint, and
   the worker's own reading of what came back. Never throws: a diagnostic that
   can break the diagnostics page is worse than no diagnostic. */
async function ncAIProbe() {
  try {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 12000) : 0;
    const r = await fetch(NC_AI_WORKER + '/health?probe=1', ctl ? { signal: ctl.signal } : undefined);
    clearTimeout(timer);
    const j = await r.json().catch(() => null);
    if (!j || typeof j.ok !== 'boolean') return { checked: false };
    return {
      checked: true,
      ok: j.ok,
      /* j.likely is written by the worker for exactly this sentence — it names
         the fix rather than the symptom. */
      why: j.likely || j.google_says || 'The AI service would not answer a test call.',
      note: (j.serving && j.default_is_served === false) ? j.likely : ''
    };
  } catch (e) { return { checked: false }; }
}

/* THE ONLY CHECK THAT CANNOT LIE: ask it something.

   /health says the Worker is deployed. /health?probe=1 says the key works and
   the model is being served. Both can be green while the site is still dead,
   because neither takes the path the site takes — they are GETs, and the AI is
   a POST that goes through the rate limiter, the body-size caps and the
   allowed-model list first.

   So this does what a page does: one real ncAsk, the shortest possible, and it
   reports the HTTP status and the reason verbatim. That is the difference
   between "the AI is broken" and "429, too many requests from this
   connection", which are three days apart in how long they take to fix. */
async function ncAITest() {
  const t0 = Date.now();
  try {
    const r = await ncAsk('Reply with the single word: ok', { maxTokens: 12, temperature: 0 });
    const ms = Date.now() - t0;
    if (r && !r.err && (r.text || '').trim()) return { ok: true, ms: ms, via: r.via || '' };
    return { ok: false, ms: ms, status: (r && r.status) || 0,
             err: (r && r.err) || 'No answer, and no reason given.',
             tried: (r && r.tried) || [] };
  } catch (e) {
    return { ok: false, ms: Date.now() - t0, status: 0,
             err: 'The test itself failed: ' + (e && e.message || e) };
  }
}

async function ncDiag() {
  const yt = ncYouTube();
  const rows = [{
    name: 'Google sign-in',
    live: yt.on,
    detail: yt.on
      ? 'Signed in' + (yt.channel ? ' as ' + yt.channel : '') + '. Real YouTube data.'
      : (yt.expired
        ? 'The hour-long session ran out. Sign in again in Studio.'
        : 'Not signed in. Studio and Analytics show nothing until you do.'),
    fix: 'app.html'
  }];

  /* Payments cannot be checked from here: the Stripe links live in
     pricing.html. It records what it found last time it was open, and this
     says so rather than guessing. */
  let pay = null;
  try { pay = localStorage.getItem('nc_pay_mode'); } catch (e) {}
  rows.push({
    name: 'Payments',
    live: pay === 'stripe',
    detail: pay === 'stripe' ? 'Stripe Payment Links are configured — checkout charges for real.'
      : pay === 'demo' ? 'DEMO. No Stripe Payment Links are filled in, so checkout is a simulation and no card is charged.'
      : 'Not checked yet — open the Pricing page once and come back.',
    fix: 'pricing.html'
  });

  const [ai, srv] = await Promise.all([
    ncProbe(NC_AI_WORKER, 'ai'),
    ncProbe(ncServer(), 'leaderboard')
  ]);
  /* "The key is set" and "the AI answers" are different questions, and only the
     second one matters when the site has been failing for days. A worker that
     reports itself healthy is asked to spend one tiny call on the real vendor,
     which is what catches the case /health cannot see: the key is fine and the
     model names this site asks for have been retired. */
  if (ai.live) {
    const deep = await ncAIProbe();
    if (deep && deep.checked && !deep.ok) { ai.live = false; ai.why = deep.why; }
    else if (deep && deep.checked && deep.note) { ai.why += ' ' + deep.note; }
  }
  rows.push({ name: 'AI', live: ai.live, detail: ai.why });

  /* The row above is the plumbing. This one is the tap. */
  const t = await ncAITest();
  rows.push({
    name: 'AI, asked for real',
    live: t.ok,
    detail: t.ok
      ? 'Answered in ' + t.ms + 'ms' + (t.via ? ' through ' + t.via : '') + '. This is the check that matters.'
      : (t.status ? 'HTTP ' + t.status + '. ' : '') + t.err +
        (t.tried && t.tried.length > 1 ? ' Routes tried: ' + t.tried.join(', ') + '.' : '')
  });
  rows.push({ name: 'Accounts and scores', live: srv.live, detail: srv.why });
  return rows;
}
window.ncDiag = ncDiag; window.ncYouTube = ncYouTube; window.ncAIProbe = ncAIProbe;
window.ncAITest = ncAITest;

/* ============================================================================
   THE EDITOR'S EXTRA TOOLS
   ============================================================================
   animator.js adds the paper animation and the object remover to the editor.
   It was supposed to be loaded by a script tag in editor.html — but editor.html
   is a 339 kB compiled bundle, so that one line means re-pasting the whole
   file, and the line went missing. The tools were on the server with nothing
   loading them.

   nova.js is already loaded by the editor, so it can load them instead. No
   change to the bundle, and the tools cannot go missing again from a paste
   that was too big to be worth doing.
   ============================================================================ */
function ncEditorTools() {
  /* This used to also fire on any page with a #root, as a catch for the editor
     being served from a directory URL. #root is React's usual mount point, so
     the moment a second React page existed — the typing game — the editor's
     Animate and Remove buttons appeared on top of it. The opt-in below is the
     same escape hatch without the false positive: put data-nc-editor-tools on
     the body of any page that genuinely wants them. */
  const wanted = /editor\.html/i.test(ncPagePath()) ||
                 document.body.hasAttribute('data-nc-editor-tools');
  if (!wanted) return;
  if (document.getElementById('ncanimjs')) return;
  /* animator.js, motionlabs.js and motion-transfer.js are no longer loaded.
     They backed the Animator, Animation Studio and Copy a move tabs, which
     have been taken off the editor's rail — and a script whose only way in
     was a tab that no longer exists is 200 kB fetched on every editor load to
     define a global nothing calls. The files stay in the repo; putting the
     tabs back is putting these three lines back. */
  [/* Dragging a clip around the preview instead of typing two decimals into
      the Transform panel. The bundle is 397 kB, so a script tag inside it is
      a re-paste of the whole file — hence a separate load. */
   ['ncmovejs', 'editor-move.js', 'Drag on the preview'],
   /* Changing a voice, and recording one to change. All arithmetic, no
      server — see the file header for why this is not the "Voice Cloning"
      the bundle still lists as unavailable. */
   ['ncvcjs', 'voice-changer.js', 'Voice changer'],
   /* Camera, screen-as-ring-light, straight onto the timeline. */
   ['ncssjs', 'selfie-studio.js', 'Record yourself']].forEach(function (f) {
    const s = document.createElement('script');
    s.id = f[0];
    s.src = f[1];
    s.onerror = () => console.warn(f[1] + ' is not on the server yet — the ' +
      f[2] + ' button will not appear until it is uploaded.');
    document.body.appendChild(s);
  });
}

/* ============================================================================
   THE ASSISTANT, ON EVERY SCREEN
   ============================================================================
   nova-help.js draws a Help button that works out which screen you are on —
   which Studio route, which framed tool, which editor panel — and asks the AI
   about that screen rather than about the page.

   It is loaded from here rather than from a script tag, because a tag is
   thirty-four files to edit and thirty-four chances to miss one, and "every
   screen" is the whole requirement. nova.js is already on every page.

   nova-guide.js comes with it where it is not already there. It holds the
   written walkthroughs the card folds away under the ask box, and six pages
   had never loaded it — which would have left those six able to talk to the
   model and nothing else. The two are only useful together.

   Inside a frame as well as outside, which is the point: Studio's Photo,
   editor, AI Editor and Hype Lab panels are ?embed=1 iframes with no top bar,
   so until now the screens with the most to explain were the only ones with
   no help button at all.
   ============================================================================ */
function ncHelpEverywhere() {
  [['ncguidejs', 'nova-guide.js'], ['nchelpjs', 'nova-help.js']].forEach(function (f) {
    if (document.getElementById(f[0])) return;
    /* A page with its own tag for it keeps that one. */
    if (document.querySelector('script[src$="' + f[1] + '"]')) return;
    const s = document.createElement('script');
    s.id = f[0];
    s.src = f[1];
    s.defer = true;
    document.head.appendChild(s);
  });
}

/* ============================================================================
   A LINK INSIDE A PANEL MUST NOT LOAD A PAGE INTO THE PANEL
   ============================================================================
   Studio shows the editor, the Photo tool, the AI Editor and Hype Lab as
   frames, and the Games, Socials and AI pages do the same with their tabs. The
   pages in those frames are ordinary pages with ordinary links — the editor's
   header has <a href="index.html">Back to the site</a> — and inside a frame
   that link does what a link does: it loads the whole home page, rail and
   hero and all, INSIDE the panel. Above it sits Studio's exit bar, still
   saying "Editor / Open on its own page", because as far as Studio knows
   nothing happened. The result is the site wearing itself as a hat, and no
   way back out except the browser's own Back button.

   Nothing on this site is meant to be read inside one of its own panels, so a
   link that leaves the framed tool takes the whole window with it. Only
   same-origin page links: anchors within the page, mailto:, tel:, external
   links and anything the tool opens in a new tab are left exactly as they are.
   ============================================================================ */
function ncEmbedLinks() {
  document.addEventListener('click', function (e) {
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    /* A link that already says where it wants to go is left alone. */
    if (a.target && a.target !== '_self') return;
    if (a.hasAttribute('download')) return;
    const href = a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#') return;
    if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(href)) return;
    let u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.origin !== location.origin) return;
    /* Same page, different hash: that is the tool routing itself, not leaving. */
    if (u.pathname === location.pathname && u.search === location.search) return;
    e.preventDefault();
    try { window.top.location.href = u.href; }
    catch (err) { location.href = u.href; }   /* a cross-origin top is not ours to move */
  }, true);
}

/* Pages that are hosted inside another page — Games, AI, Socials each put two
   existing pages behind tabs — must not draw a second sidebar inside the first
   one, or a second points badge over it. The host adds ?embed=1; everything
   else about the page behaves normally.

   AND IT HAS TO REALLY BE INSIDE ONE. The mark was believed on its own, so
   typing ?embed=1 after any address gave a page with no age question, no break
   timer and nothing counted. */
const NC_EMBED = /[?&]embed=1/.test(location.search) && (function () {
  try { return window.top !== window.self && window.parent.location.origin === location.origin; } catch (e) { return false; }
})();
window.NC_EMBED = NC_EMBED;

window.addEventListener('DOMContentLoaded', () => {
  if (NC_EMBED) {
    ncEmbedLinks();
    const st = document.createElement('style');
    st.textContent = '.sidebar,#ncpts,#nctoast{display:none!important}' +
                     'body{margin-left:0!important;padding-bottom:0!important}' +
                     '.content{margin-left:0!important}' +
                     /* .shell, not only .content. photo.html's shell is
                        position:fixed at `left:var(--nc-rail)` and, under
                        761px, `top:52px;bottom:74px` — room reserved for the
                        rail, the top bar and the phone strip. None of those
                        three is drawn inside a frame, so embedded it left a
                        rail-wide empty column down the left and, in a narrow
                        frame, 126px of nothing above and below the tool.
                        Hiding .sidebar was never enough on its own; the space
                        it was offset by has to go too. Inert on game.html and
                        studio-ai.html, whose shells are in ordinary flow. */
                     '.shell{left:0!important;top:0!important;bottom:0!important;' +
                       'margin-left:0!important}';
    document.head.appendChild(st);
  }
  dedupeChrome();
  ncBrand();
  ncProfile();
  if (!NC_EMBED) ncNav();
  ncEditorTools();
  /* Not inside an iframe. Games, Socials and AI are hosts that put existing
     pages behind tabs, so nova.js runs once in the host and again in each
     frame — which meant a screen-time clock counting every minute twice. The
     rail already stands down under ?embed=1; this one did not.

     ncChatWhenIdle() used to sit here too and opened the n8n chat widget after
     a stretch of no clicks. Both it and the widget are gone; nova-ask.js asks
     once, three seconds in, and does its own ?embed=1 check. */
  if (!NC_EMBED) ncScreenTime();
  /* Inside a panel: the page around it keeps the clock, and is told that
     somebody is busy in here. Typing in a panel used to count as nobody there. */
  else ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev =>
    addEventListener(ev, () => { try { (window.top.ncTouched || window.parent.ncTouched)(); } catch (e) {} }, { passive: true }));
  /* The channel cache used to be warmed here so the chat widget's first
     message already had the numbers in hand. ncYTToken() and
     ncChannelSnapshot() both belonged to that widget and went with it, and
     nothing else on the site called either — analytics.html reads the channel
     through its own sign-in. Warming a cache for a reader that no longer
     exists is one API call per page load for nobody. */
  const badge = document.createElement('div'); badge.id = 'ncpts'; badge.textContent = '🪙 ' + getPts(); document.body.appendChild(badge);
  /* Coins and, if one is running, the streak beside them. After the append,
     because the width is measured off the live element. */
  ncPaintBadge();
  const t = document.createElement('div'); t.id = 'nctoast'; document.body.appendChild(t);
  const lpick = document.getElementById('langpick');
  if (lpick) { for (const c in LANGS) { const o = document.createElement('option'); o.value = c; o.textContent = LANGS[c]; lpick.appendChild(o); } lpick.value = lang(); lpick.onchange = () => { ncLangChosen(); applyLang(lpick.value); }; }
  /* Before the two builders below, and before ncEnsureLangPick's fallback:
     each of them mounts into the first .themewrap it finds, and the bar has to
     exist by then or they mount into the sidebar and the bar comes up empty. */
  ncBuildBar();
  ncHelpEverywhere();
  /* The class is already on <html> from parse time; this is only the button
     catching up with it, now that there is a button. */
  ncApplyRail(ncRailHidden());
  ncEnsureLangPick();
  ncBuildThemeSwitch();
  ncReveal();
  ncCountUp();
  ncWatchLang();
  applyTheme('Dark');   // fixed dark theme — background switcher removed
  applyLang(lang());
  refreshPanels();

  applyLang(lang());

  ncSyncBoot();
});

/* ============================================================
   NOVACLIP SAFETY & MODERATION
   Client-side detection + suspension. In production these
   decisions must be enforced server-side (Firebase Auth +
   Firestore rules) — a browser-only ban can be cleared by
   wiping local storage.
   ============================================================ */
(function () {
  /* THE RULES ARE IN moderation-rules.js, the same block the server runs. This
     tells the writer before they press the button; the server decides. The
     file is fetched when a page is idle, and until it is here nothing is
     stopped on this side. */
  window.ncModerate = function (text) {
    if (!window.NC_SCREEN) { ncRulesLoad(); return { ok: true, severity: 'clean', hits: [] }; }
    const r = window.NC_SCREEN(text);
    return { ok: r.ok, severity: r.ok ? 'clean' : r.serious ? 'abuse' : r.kind, kind: r.kind, hits: r.ok ? [] : [r.kind] };
  };
  function ncRulesLoad() {
    if (window.NC_SCREEN || document.getElementById('ncrulesjs') || !document.head) return;
    const x = document.createElement('script');
    x.id = 'ncrulesjs'; x.src = 'moderation-rules.js'; x.async = true;
    document.head.appendChild(x);
  }
  window.ncRulesLoad = ncRulesLoad;
  window.addEventListener('load', function () { setTimeout(ncRulesLoad, 1500); });

  /* POSTING IS PAUSED, SAYS THE SERVER. This used to be a wall over the whole
     site, the report page and the parent pages with it, kept in this browser
     by three different counts: two days here, seven there, "no strikes" on a
     third page. Now the server counts, the pause is from posting and from
     nothing else, and this card says why, until when, and how to ask a person
     to look at it. */
  window.ncPaused = function (st) {
    if (!st || !document.body || document.getElementById('ncpaused')) return;
    const o = document.createElement('div');
    o.id = 'ncpaused';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'ncpausedt');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:20px;background:rgba(4,8,16,.72)';
    o.innerHTML = '<div style="width:100%;max-width:440px;background:#11151f;color:#EAF2FF;border:1px solid rgba(255,255,255,.18);border-radius:18px;padding:24px;font:15px/1.6 system-ui,sans-serif">' +
      '<h2 id="ncpausedt" style="margin:0 0 8px;font-size:1.2rem;color:#EAF2FF">Posting is paused</h2>' +
      '<p style="margin:0 0 6px"><span>Until</span> <b id="ncpuntil"></b></p><p id="ncpwhy" style="margin:0 0 14px;color:#B8C3DA"></p>' +
      '<p style="margin:0 0 12px">Everything else on NovaClip still works.</p>' +
      '<div id="ncpask"><label for="ncptext" style="display:block;font-weight:700;margin-bottom:6px">Think this is wrong? A person will read it.</label>' +
      '<textarea id="ncptext" rows="3" maxlength="400" style="width:100%;box-sizing:border-box;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:#05070E;color:inherit;font:inherit;padding:10px"></textarea></div>' +
      '<p id="ncpsay" role="status" style="margin:10px 0 0;min-height:1.2em"></p>' +
      '<div style="display:flex;gap:10px;margin-top:12px"><button type="button" id="ncpsend" style="flex:1;min-height:44px;border:0;border-radius:12px;background:#00F0FF;color:#04121a;font:700 15px system-ui;cursor:pointer">Ask a person</button>' +
      '<button type="button" id="ncpx" style="flex:1;min-height:44px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:transparent;color:inherit;font:inherit;cursor:pointer">Close</button></div></div>';
    document.body.appendChild(o);
    const $ = (id) => document.getElementById(id);
    try { $('ncpuntil').textContent = new Date(st.until).toLocaleString(window.NC_LOCALE); } catch (e) {}
    $('ncpwhy').textContent = st.why || '';
    const asked = () => { $('ncpask').remove(); $('ncpsend').remove(); $('ncpsay').textContent = st.answer === 'no' ? 'A moderator read it. The pause stays until then.' : 'Sent. A moderator will read it.'; };
    if (st.appealed) asked();
    else $('ncpsend').onclick = function () {
      const text = $('ncptext').value.trim();
      if (text.length < 5) { $('ncpsay').textContent = 'Say in a few words what happened.'; return; }
      ncParentApi('/appeal', { text: text, name: (window.ncName && ncName()) || '' }).then(asked, function (e) { $('ncpsay').textContent = e.message; });
    };
    $('ncpx').onclick = function () { o.remove(); };
    $('ncpx').focus();
  };
  /* WHAT A MODERATOR DECIDED, for whoever it is about, and a thank you for whoever
     reported something. /me sends the last ten; the ones that were put away on this
     device stay away. `where` is an empty element of the page. */
  window.ncNews = function (where, list) {
    if (!where || !Array.isArray(list)) return;
    let seen = 0; try { seen = +localStorage.getItem('nc_news_seen') || 0; } catch (e) {}
    const id = document.documentElement.lang === 'id', L = (a, b) => id ? b : a;
    const says = { hidden: L('A moderator took your post down', 'Moderator menurunkan postinganmu'), shown: L('A moderator put your post back', 'Moderator mengembalikan postinganmu'),
      posted: L('A moderator read your message, and it is posted now', 'Moderator sudah membaca pesanmu, dan sekarang sudah diposting'), not_posted: L('A moderator read your message, and it will not be posted', 'Moderator sudah membaca pesanmu, dan pesan itu tidak akan diposting'),
      lesson_down: L('A moderator took your lesson down', 'Moderator menurunkan pelajaranmu'), lesson_up: L('A moderator put your lesson back', 'Moderator mengembalikan pelajaranmu'),
      lesson_back: L('A lesson you have was taken down, and your coins are back', 'Pelajaran yang kamu punya diturunkan, dan koinmu sudah kembali'),
      appeal_no: L('A moderator read what you sent. The pause stays until it ends.', 'Moderator sudah membaca pesanmu. Jeda tetap berlaku sampai habis.'), lifted: L('A moderator lifted your pause. You can post again.', 'Moderator mencabut jedamu. Kamu bisa posting lagi.'),
      thanks: L('Thank you for your report. A moderator looked at it.', 'Terima kasih atas laporanmu. Moderator sudah memeriksanya.') };
    const now = list.filter((n) => n && says[n.kind] && n.at > seen).slice(0, 5);
    where.textContent = '';
    if (!now.length) return;
    const box = document.createElement('div');
    box.setAttribute('role', 'status'); box.setAttribute('translate', 'no');
    box.style.cssText = 'margin:0 0 16px;padding:14px 16px;border-radius:15px;border:1px solid rgba(124,92,255,.45);background:rgba(124,92,255,.08);color:inherit;font-size:14px;line-height:1.55';
    now.forEach((n) => { const p = document.createElement('p'); p.style.cssText = 'margin:0 0 8px;overflow-wrap:anywhere'; p.textContent = says[n.kind] + (n.text ? ': \u201C' + n.text + '\u201D' : '') + (n.coins ? ' (' + n.coins + ')' : ''); box.appendChild(p); });
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = L('OK, got it', 'Oke, mengerti'); b.style.cssText = 'min-height:40px;padding:0 18px;border-radius:20px;border:1px solid currentColor;background:transparent;color:inherit;font:inherit;cursor:pointer';
    b.onclick = function () { try { localStorage.setItem('nc_news_seen', String(now[0].at)); } catch (e) {} where.textContent = ''; };
    box.appendChild(b); where.appendChild(box);
  };
  /* What the server said about a message it did not post. True when a card of
     its own was shown and there is nothing more for the page to say. */
  window.ncNotPosted = function (e) {
    const b = (e && e.body) || e || {};
    if (b.error === 'suspended') { ncPaused(b); return true; }
    if (b.error === 'care') { ncCareShow(b.lang, b.text, b.about); return true; }
    /* The server knows a rule of the parent's that this page has not heard yet. */
    if (b.error === 'parent_off') { try { ncGuardSync(true); } catch (x) {} }
    return false;
  };
  try { ['nc_suspended_until', 'nc_suspend_reason', 'nc_strikes', 'nc_mod_log'].forEach((k) => localStorage.removeItem(k)); } catch (e) {}

  // ---- age gate (13-18) ----

  /* The two ends of who this site is for, in one place. 13 is not an
     arbitrary choice: it is the number every page of this site already says,
     and it is the line COPPA draws — under it, a service aimed at children
     needs verifiable parental consent, which this site has no way to obtain
     and does not pretend to. */
  const NC_MIN_AGE = 13;
  /* There is no upper limit any more. There used to be one — anybody who
     answered 19 or over was shown "this will not be your account" and pointed
     at the Family Dashboard, which turned a nineteen-year-old creator, a
     teacher and an older sibling all into somebody else's parent. Thirteen is
     a legal line and worth holding; eighteen never was one, it was an
     assumption about who the site is for, and it was enforced as if it were a
     rule.

     ncControlsRelaxed keeps its 16 floor and loses its 18 ceiling, which is
     the same bug in miniature: an adult was having their chats logged for a
     parent who does not exist. */

  /* Pages the blocked screen SENDS people to. Gating these would trap a child
     in a loop between the block and the page it tells them to open, which is
     worse than not blocking at all — they would simply clear their storage. */
  /* privacy.html joins this list because a privacy policy that cannot be
     read without first answering how old you are is not much of a privacy
     policy. A parent checking what their child's site collects, and a
     store reviewer checking the same thing, both arrive here before they
     have any reason to tell us anything about themselves. */
  /* terms.html joins it for the same reason privacy.html did, and one more:
     the terms are what says you have to be 13. A page that will not show you
     the rule until you have already answered the question the rule is about
     has the order backwards. */
  /* pricing and verify too. Prices are read by whoever pays, and buying asks for
     the parent's PIN whatever the age; verify is for a school or an employer
     holding somebody's certificate. */
  const NC_AGE_EXEMPT = /(^|\/)(parent|shield|report|privacy|terms|privacy-id|privacy-pt|terms-id|pricing|verify|offline|404)\.html$/i;

  /* ABOVE EVERYTHING, AND THE FLOATING WINDOW TOO. The mini window sat above
     the age question, the break and the parent's wall, with a working page in
     it. Walls are the highest thing there is, and putting one up closes it. */
  const NC_WALL_Z = 2147483200;
  function ncHold(el) {
    el.setAttribute('data-ncwall', '');
    /* Two can be up at once. The last one holds; both holding is each pulling
       the cursor back from the other for ever. */
    const top = () => { const w = document.querySelectorAll('[data-ncwall]'); return w[w.length - 1] === el; };
    try { if (window.ncFloatClose) window.ncFloatClose(); } catch (e) {}
    /* Tab stays inside, and what is underneath is not read out. */
    const can = () => [].filter.call(el.querySelectorAll('a[href],button,input,select,[tabindex="0"]'), (x) => !x.disabled && x.offsetParent !== null);
    el.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      const f = can();
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    document.addEventListener('focusin', function keep(e) {
      if (!el.isConnected) { document.removeEventListener('focusin', keep); return; }
      if (top() && !el.contains(e.target)) { const f = can(); if (f[0]) f[0].focus(); }
    });
    const f = can(); if (f[0]) f[0].focus({ preventScroll: true });
  }
  window.ncWalled = function () {
    return !!(document.getElementById('ncAgeGate') || document.getElementById('ncRuleWall') || document.getElementById('ncstlock'));
  };

  /* The answer is given once; the whole years since then are added. */
  window.ncAge = function () {
    const a = parseInt(localStorage.getItem('nc_user_age') || '0', 10) || 0, at = Number(localStorage.getItem('nc_age_at')) || 0;
    return a >= 13 && at ? a + Math.max(0, Math.floor((Date.now() - at) / 31557600000)) : a;
  };
  /* FROM SIXTEEN, THE QUESTIONS ARE THEIRS. The age screen tells a sixteen-year-old
     so, and for a long time nothing did it: this function was here, no page
     called it, and the Family Dashboard went on printing the questions.
     A parent's own answer wins over the wheel, or typing 16 would be the way
     round it. That answer is given once, at setup, so whole years since then
     are added to it. */
  window.ncControlsRelaxed = function () {
    let kid = 0, at = 0;
    try { kid = parseInt(localStorage.getItem('nc_kid_age') || '0', 10) || 0; at = Number(localStorage.getItem('nc_kid_at')) || (JSON.parse(localStorage.getItem('nc_parent_profile') || 'null') || {}).at || 0; } catch (e) {}
    /* A parent is connected and their answer is not here (yet): then it is not known. */
    if (!kid) return ncAge() >= 16 && !(window.ncParentSet && window.ncParentSet());
    return kid + (at ? Math.max(0, Math.floor((Date.now() - at) / 31557600000)) : 0) >= 16;
  };
  window.ncAgeAllowed = function () { const a = ncAge(); return a >= NC_MIN_AGE; };

  /* WHO IS HOLDING THE LAPTOP.
     Asked once, in the welcome, and it is a different question from the age.
     Age is the legal one — is this person old enough to be here. This one is
     about what to show first, and the two answers want opposite things: a
     creator wants the editor and the trends, a parent wants the dashboard,
     the screen-time limits and the comment alerts, and neither is served by
     being handed the other one's front page.

     It changes what is SHOWN, never what is allowed. A parent who wants to
     look at the editor still can, and every row of the rail is where it was —
     nothing is hidden behind this answer, because a preference that locks
     doors is not a preference. */
  const NC_ROLE_KEY = 'nc_role';
  window.ncRole = function () {
    try {
      const v = localStorage.getItem(NC_ROLE_KEY);
      return (v === 'parent' || v === 'creator') ? v : '';
    } catch (e) { return ''; }
  };
  window.ncSetRole = function (v) {
    try {
      if (v === 'parent' || v === 'creator') localStorage.setItem(NC_ROLE_KEY, v);
      else localStorage.removeItem(NC_ROLE_KEY);
    } catch (e) {}
  };

  /* The screen an under-age visitor gets, every time, on every page.

     IT IS SEPARATE FROM THE QUESTION ON PURPOSE. The gate used to ask once,
     store the answer, and then short-circuit on `if (ncAge()) return` — which
     meant a child who answered honestly was blocked exactly once. One reload
     and the stored 8 counted as "already answered", and they walked in. The
     honest answer was the thing that let them past.

     Nothing here is dismissable and nothing writes a flag that would let the
     next load skip it. The only way out is a different answer, which means
     going back through the question. */
  /* These three layers scroll: with a phone on its side the card is higher than the screen,
     and centred without scrolling its top and its links could not be reached. */
  function ncAgeBlocked() {
    if (document.getElementById('ncAgeGate')) return;
    const o = document.createElement('div');
    o.id = 'ncAgeGate';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:' + NC_WALL_Z + ';background:rgba(5,6,10,0.98);color:#EAF2FF;' +
      'display:flex;overflow-y:auto;padding:24px;' +
      'font-family:Segoe UI,system-ui,sans-serif;backdrop-filter:blur(8px);';
    o.innerHTML = '<div style="margin:auto;width:100%;max-width:420px;text-align:center;background:rgba(255,255,255,0.04);' +
      'border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:30px 26px">' +
      '<h2 style="margin-bottom:10px;font-size:1.4rem">' + tr('ui_age_u_t') + '</h2>' +
      '<p style="color:#7E8AA6;font-size:0.94rem;line-height:1.7">' + tr('ui_age_u_b') + '</p>' +
      '<a href="parent.html" style="display:inline-block;margin-top:18px;padding:13px 28px;border-radius:30px;' +
      'font-weight:800;text-decoration:none;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a">' +
      tr('ui_fam_dash') + '</a>' +
      '<p style="margin-top:20px"><a href="report.html?about=age" style="' +
      'color:#7E8AA6;font-size:0.82rem;text-decoration:underline">' +
      tr('ui_age_report') + '</a></p>' +
      '</div>';
    document.body.appendChild(o);
    ncHold(o);
    /* The way out is a REPORT, not a retry.

       This used to be a button that cleared the stored answer and asked
       again — which is a "wrong number?" escape hatch printed on the screen
       that blocks you, and there is only one thing anybody would do with it.
       It undid the gate for whoever pressed it.

       Now it goes to a person. Nobody self-serves their way back in, and a
       genuine mistake still gets fixed — by someone reading it. */
    /* The page underneath keeps running scripts; this stops it being read or
       used while the block is up. */
    document.documentElement.style.overflow = 'hidden';
  }
  window.ncAgeBlocked = ncAgeBlocked;

  /* ---- the age gate ----
     The old one asked the question and then answered it for you: "NovaClip is
     built for creators aged 13-18" sat directly above the box, and a number
     outside that range was refused with a message repeating the range, leaving
     the box editable. So it did not collect an age — it ran a guessing game
     with the answer printed on the card, and everybody who wanted in typed 15.

     Three changes, all pointing the same way:
       NOTHING IS EXPLAINED FIRST. Just the question. There is no band to aim
       for on screen, so the number you land on is the one you meant.
       ONE ANSWER, KEPT. Whatever comes back is written down and acted on. An
       out-of-range age is an outcome with its own screen, not a "try again"
       that hands you another go at the same box.
       A WHEEL, NOT A TEXT BOX. You spin it once and it commits. Typing invites
       a correction; a wheel does not, and it cannot be edited after you see
       what your answer led to. */
  window.ncAgeGate = function () {
    const had = ncAge();
    /* Under age: blocked, every page, every load. This is the line that used
       to read `if (ncAge()) return`, which treated ANY stored answer as
       permission — so answering 8 honestly bought a single block and then
       free entry on the next reload. */
    if (had && had < NC_MIN_AGE) return ncAgeBlocked();
    if (had) return;
    /* Inside an embedded page the host has already asked; asking again would
       stack two overlays. The block above still applies, so ?embed=1 cannot
       be used to walk past it. */
    if (window.NC_EMBED) return;
    /* Already on screen: asked twice in one load is two wheels on top of
       each other. */
    if (document.getElementById('ncAgeGate')) return;

    const o = document.createElement('div');
    o.id = 'ncAgeGate';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'ncAgeQ');
    o.style.cssText = 'position:fixed;inset:0;z-index:' + NC_WALL_Z + ';background:rgba(5,6,10,0.96);color:#EAF2FF;display:flex;overflow-y:auto;padding:24px;font-family:Segoe UI,sans-serif;backdrop-filter:blur(8px);';
    o.innerHTML = '<div style="margin:auto;width:100%;max-width:360px;text-align:center;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:30px 26px">' +
      '<h2 id="ncAgeQ" style="margin-bottom:14px;font-size:1.5rem;color:#EAF2FF">' + tr('ui_age_q') + '</h2>' +
      '<div id="ncWheelWrap" style="position:relative">' +
        '<div id="ncWheelBand"></div>' +
        '<div id="ncWheel" tabindex="0" role="listbox" aria-label="' + tr('ui_age_aria') + '"></div>' +
      '</div>' +
      '<button id="ncAgeGo" disabled style="width:100%;padding:14px;border:none;border-radius:30px;font-weight:800;cursor:pointer;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a;font-size:1rem;opacity:0.35;transition:opacity .2s">' + tr('ui_continue') + '</button>' +
      '<p style="margin:16px 0 0;font-size:.82rem"><a href="privacy.html" style="color:#9FB0CC">Privacy</a> &nbsp; <a href="pricing.html" style="color:#9FB0CC">Prices</a> &nbsp; <a href="parent.html" style="color:#9FB0CC">For parents</a></p>' +
      '</div>';
    document.body.appendChild(o);
    ncHold(o);

    const wheel = document.getElementById('ncWheel');
    const go = document.getElementById('ncAgeGo');
    /* It opens on a dash, which is nobody's age. It used to open on 5, so a
       thumb that brushed the wheel and then the button was five years old for
       good. */
    const LOW = 4, HIGH = 99, H = 44;
    let rows = '<div style="height:88px"></div>';
    for (let a = LOW; a <= HIGH; a++) rows += '<div class="ncw" id="ncw' + a + '" data-a="' + a + '" role="option">' + (a === LOW ? '\u2013' : a) + '</div>';
    wheel.innerHTML = rows + '<div style="height:88px"></div>';

    let picked = 0, touched = false, typed = '', typedAt = 0;
    function paint() {
      const i = Math.round(wheel.scrollTop / H);
      picked = LOW + i;
      [].forEach.call(wheel.querySelectorAll('.ncw'), (el, n) => {
        const d = Math.abs(n - i);
        el.className = 'ncw' + (d === 0 ? ' on' : d === 1 ? ' near' : '');
        if (d === 0) el.setAttribute('aria-selected', 'true'); else el.removeAttribute('aria-selected');
      });
      wheel.setAttribute('aria-activedescendant', 'ncw' + picked);
      const ok = touched && picked > LOW;
      go.disabled = !ok; go.style.opacity = ok ? '1' : '0.35';
    }
    /* Continue stays dead until the wheel is actually moved. Without this the
       age it happens to open on becomes the answer for anyone who just clicks
       through — which is the same problem in a new shape. */
    function arm() { touched = true; }

    /* ONE AGE PER NOTCH.

       A mouse wheel notch scrolls about 100px and a row is 44, so one notch
       crossed more than two ages and the snap landed on whichever it was
       nearest. Half the range was simply unreachable: you went 12, 14, 16 and
       could never stop on 13 — the exact age this gate cares most about.

       So the wheel event is taken over. Small deltas (a trackpad sends a
       stream of 3-10px) accumulate until they add up to an intent; a mouse
       notch clears the threshold on its own. Either way the result is one age,
       and never two. */
    /* Instant, not smooth, and that is the whole reason this works.

       With behavior:'smooth' the animation is still running when the next
       notch arrives, so Math.round(scrollTop / H) reads a position halfway
       between two rows and computes the row it is already heading to. Every
       other notch then did nothing: the step sizes came out 0,1,0,1,0,1.

       A 44px hop needs no animation — CSS scroll-snap already smooths the
       feel on touch — and setting scrollTop directly means the next read is
       always the truth. */
    function step(d) {
      const max = HIGH - LOW;
      const i = Math.max(0, Math.min(max, Math.round(wheel.scrollTop / H) + d));
      wheel.scrollTop = i * H;
      paint();
    }

    let acc = 0;
    wheel.addEventListener('wheel', (e) => {
      e.preventDefault();
      arm();
      acc += e.deltaY;
      if (Math.abs(acc) < 40) return;
      step(acc > 0 ? 1 : -1);
      acc = 0;
    }, { passive: false });

    /* And you can just tap the number you want. Scrolling ten rows to reach
       your own age is a chore on a phone, and the numbers were sitting there
       looking like buttons the whole time. */
    wheel.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('.ncw');
      if (!el) return;
      arm();
      wheel.scrollTop = (parseInt(el.dataset.a, 10) - LOW) * H;
      paint();
    });

    let raf = 0;
    wheel.addEventListener('scroll', () => {
      arm();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(paint);
    });
    wheel.addEventListener('keydown', (e) => {
      /* Typing the number works too. */
      if (/^\d$/.test(e.key)) {
        const now = Date.now();
        typed = now - typedAt < 1200 ? (typed + e.key).slice(-2) : e.key; typedAt = now;
        const n = parseInt(typed, 10);
        arm();
        wheel.scrollTop = Math.max(0, Math.min(HIGH, n) - LOW) * H;
        paint();
        return;
      }
      if (e.key === 'Enter' && !go.disabled) { e.preventDefault(); go.click(); return; }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      arm();
      step(e.key === 'ArrowDown' ? 1 : -1);
    });
    wheel.scrollTop = 0;      // opens on the dash, hinting nothing
    paint();
    wheel.focus({ preventScroll: true });

    /* One screen, one outcome. It replaces the card rather than sitting under
       it, so there is no box left to change your mind in. */
    function outcome(title, body, cta) {
      o.innerHTML = '<div style="margin:auto;width:100%;max-width:420px;text-align:center;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:30px 26px">' +
        '<h2 style="margin-bottom:10px;font-size:1.4rem">' + title + '</h2>' +
        '<p style="color:#7E8AA6;font-size:0.94rem;line-height:1.7">' + body + '</p>' +
        (cta || '') + '</div>';
    }

    go.onclick = () => {
      if (!touched) return;
      /* Recomputed here rather than trusted from the last paint: a smooth
         scroll may still be in flight when Continue is pressed. */
      const a = +o.dataset.sure || LOW + Math.round(wheel.scrollTop / H);
      if (a <= LOW) return;
      /* ASKED BACK ONCE, THE SAME WAY FOR EVERY AGE. The answer is kept for
         good, so a slip has to be able to be seen before it is. It says the
         number and nothing about what follows from it, so it hints no more
         than the wheel does. */
      const card = o.firstElementChild;
      if (!o.dataset.sure) {
        o.dataset.sure = String(a);
        [].forEach.call(card.children, function (el) { el.style.display = 'none'; });
        const q = document.createElement('div');
        q.innerHTML = '<h2 style="margin-bottom:18px;font-size:2rem;color:#EAF2FF">' + a + '?</h2>' +
          '<button id="ncAgeYes" style="width:100%;padding:14px;border:none;border-radius:30px;font-weight:800;cursor:pointer;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a;font-size:1rem">' + tr('ui_age_yes').replace('{n}', a) + '</button>' +
          '<button id="ncAgeNo" style="width:100%;margin-top:10px;padding:13px;border:1px solid rgba(255,255,255,.25);border-radius:30px;font-weight:700;cursor:pointer;background:transparent;color:#EAF2FF;font-size:.95rem">' + tr('ui_age_no') + '</button>';
        card.appendChild(q);
        document.getElementById('ncAgeYes').onclick = function () { go.onclick(); };
        document.getElementById('ncAgeNo').onclick = function () {
          delete o.dataset.sure; q.remove();
          [].forEach.call(card.children, function (el) { el.style.display = ''; });
          wheel.scrollTop = (a - LOW) * H; paint(); wheel.focus({ preventScroll: true });
        };
        document.getElementById('ncAgeYes').focus();
        return;
      }
      localStorage.setItem('nc_user_age', String(a)); localStorage.setItem('nc_age_at', String(Date.now()));

      if (a < NC_MIN_AGE) {
        /* The same screen the next page load will show, rather than a
           one-off that a refresh clears. */
        o.remove();
        ncAgeBlocked();
        return;
      }
      if (a >= NC_ADULT_AGE) {
        localStorage.setItem('nc_controls_relaxed', '1');
        outcome(tr('ui_adult_t'), tr('ui_adult_b'),
          '<button id="ncAgeDone" style="margin-top:18px;padding:13px 30px;border:none;border-radius:30px;font-weight:800;cursor:pointer;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a;font-size:0.98rem">' + tr('ui_adult_go') + '</button>' +
          '<p style="margin-top:14px"><a href="parent.html" style="color:#7E8AA6;font-size:0.85rem;text-decoration:underline">' + tr('ui_fam_dash') + '</a></p>');
        const done = document.getElementById('ncAgeDone');
        if (done) done.onclick = () => { o.remove(); ncAdultApply(); };
        return;
      }
      if (a >= 16) {
        localStorage.setItem('nc_controls_relaxed', '1');
        /* Was an alert(), which is a browser dialog on a page that has its own
           voice — and it fired before the user had seen the site at all. */
        outcome(tr('ui_age_s_t'),
          tr('ui_age_s_b'),
          '<button id="ncAgeDone" style="margin-top:18px;padding:13px 30px;border:none;border-radius:30px;font-weight:800;cursor:pointer;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a;font-size:0.98rem">' + tr('ui_got_it') + '</button>');
        const done = document.getElementById('ncAgeDone');
        if (done) done.onclick = () => o.remove();
        ncTold();
        return;
      }
      o.remove();
      ncTold();
    };
    /* The account learns the age now rather than on the next page. */
    function ncTold() { try { ncGuardSync(); } catch (e) {} }
  };

  /* THE GATE RUNS ON EVERY PAGE, WHICH IT DID NOT.

     ncAgeGate() was called from one script tag, in index.html, and nowhere
     else. Every other page — the editor, the games, the AI tools, all
     twenty-three of them — never ran it at all. Anyone who typed
     novaclip.org/editor.html, or followed a link straight to it, or had it
     bookmarked, skipped the question entirely. Blocking under-13s on the
     front door means nothing while every other door is open.

     nova.js is on every page, so the gate belongs here rather than in a tag
     each page has to remember to carry.

     What this is NOT: a wall. It is a browser, and a child who clears
     localStorage answers the question again. Nothing done in a page can stop
     that, and pretending otherwise would be the dishonest part. It stops the
     accidental arrival and the casual one, which is what an age gate is for;
     the Family Dashboard and the Family Shield are what a parent uses when
     more than that is needed. */
  /* ==========================================================================
     THE RULES THE ACCOUNT CARRIES
     ==========================================================================
     The age gate below is careful and it is still only a browser: the comment
     under it says so, and said so honestly, because until now nothing could
     follow a child into a private window.

     An account can. The answer to the age wheel is now written to the account
     as well as to this device; under 13 bars the ACCOUNT, and the worker
     refuses every write for it wherever it signs in. The same journey carries
     the parent's rules — a daily limit, quiet hours and locks on parts of the
     site — so a limit set on the kitchen laptop is a limit on the phone.

     WHAT THIS STILL IS NOT. A signed-out browser is a signed-out browser. The
     local gate is what meets somebody there, exactly as before. What has
     changed is that signing in no longer washes the answer away, and that a
     parent's settings are not stuck on one machine.
     ========================================================================= */
  const NC_LOCK_PAGES = {
    ai: /(^|\/)(ai|studio-ai)\.html$/i,
    academy: /(^|\/)academy\.html$/i,
    games: /(^|\/)(game|aim|flap|reaction|typing|coder|study)\.html$/i,
    community: /(^|\/)(socials|community)\.html$/i,
    editor: /(^|\/)(editor|photo|hype)\.html$/i
  };

  function ncRules() {
    try { return JSON.parse(localStorage.getItem('nc_rules') || 'null'); }
    catch (e) { return null; }
  }

  /* One card, filling the screen, saying who set this and how to ask them.
     Deliberately not a redirect: a child sent back to the home page learns
     nothing except that the site is broken. */
  function ncRuleWall(title, body, why) {
    const up = document.getElementById('ncRuleWall');
    if (up) { if (up.dataset.why === (why || '')) return; up.remove(); }
    const o = document.createElement('div');
    o.id = 'ncRuleWall';
    o.dataset.why = why || '';
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true');
    o.style.cssText = 'position:fixed;inset:0;z-index:' + NC_WALL_Z + ';background:rgba(5,6,10,0.97);color:#EAF2FF;' +
      'display:flex;overflow-y:auto;padding:24px;' +
      'font-family:Segoe UI,system-ui,sans-serif;backdrop-filter:blur(8px)';
    o.innerHTML = '<div style="margin:auto;width:100%;max-width:420px;text-align:center;background:rgba(255,255,255,0.04);' +
      'border:1px solid rgba(255,255,255,0.1);border-radius:20px;padding:30px 26px">' +
      '<h2 style="margin-bottom:10px;font-size:1.35rem">' + title + '</h2>' +
      '<p style="color:#7E8AA6;font-size:0.94rem;line-height:1.7">' + body + '</p>' +
      '<a href="index.html" style="display:inline-block;margin-top:18px;padding:12px 26px;border-radius:30px;' +
      'font-weight:800;text-decoration:none;background:linear-gradient(90deg,#00F0FF,#4CC9F0);color:#04121a">' +
      tr('ui_got_it') + '</a>' +
      '<p style="margin-top:18px;font-size:.82rem"><a href="report.html" style="color:#9FB0CC">Report something</a> &nbsp; ' +
      '<a href="parent.html" style="color:#9FB0CC">For parents</a></p></div>';
    document.body.appendChild(o);
    ncHold(o);
    try { document.body.style.overflow = 'hidden'; } catch (e) {}
  }

  /* ADULTS USE THE TOOLS, NOT THE TEEN SPACES.
     NovaClip is built for 13-18. Somebody who says they are 19 or over is let
     in — the editor, Studio, Trend Spotter and the AI tools are as much use
     to them as to anybody — but not into the places where they would meet
     teenagers: Community, Socials (posts, friends, groups) and the Academy,
     where teenagers sell lessons to teenagers. Links to those are hidden and
     the pages themselves answer with a card. The server refuses the same
     things for an adult account (TEEN_ONLY in leaderboard-worker.js), so
     editing this page does not open them. */
  const NC_ADULT_AGE = 19;
  const NC_TEEN_ONLY = /(^|\/)(academy|socials|community)\.html$/i;
  function ncAdult() { const a = ncAge(); return !!a && a >= NC_ADULT_AGE; }
  window.ncAdult = ncAdult;
  function ncAdultApply() {
    if (!ncAdult()) {
      /* the account that is here now is a teenager's */
      document.documentElement.classList.remove('nc-adult');
      const up = document.getElementById('ncRuleWall');
      if (up && up.dataset.why === 'adult') { up.remove(); try { document.body.style.overflow = ''; } catch (e) {} }
      return;
    }
    document.documentElement.classList.add('nc-adult');
    if (!document.getElementById('ncadultcss')) {
      const st = document.createElement('style'); st.id = 'ncadultcss';
      st.textContent = 'html.nc-adult a[href$="academy.html"],html.nc-adult a[href$="socials.html"],' +
        'html.nc-adult a[href$="community.html"],html.nc-adult a[href*="academy.html?"],' +
        'html.nc-adult a[href*="socials.html?"],html.nc-adult a[href*="community.html?"]{display:none !important}';
      (document.head || document.documentElement).appendChild(st);
    }
    if (NC_TEEN_ONLY.test(ncPagePath())) {
      ncRuleWall(tr('ui_adult_wall_t'), tr('ui_adult_wall_b'), 'adult');
    }
  }

  /* THE COPY IN MEMORY WINS OVER A MISSING ONE. Deleting the stored rules used
     to end them until the next page asked the server again. */
  let ncRulesMem = null;
  function ncRulesNow() { return ncRules() || ncRulesMem; }
  window.ncRulesNow = ncRulesNow;

  /* The things a parent can switch off that are not a page: the AI is asked
     from the editor, the trends page, the assistant and a dozen buttons. */
  window.ncOff = function (what) {
    const r = ncRulesNow();
    return !!(r && r.locks && r.locks[what]);
  };

  /* The hour where the parent set the rules, on the server's clock. The device's
     own clock and time zone can be changed by whoever holds it. */
  function ncRuleHour(tz) {
    let off = 0;
    try { off = Number(localStorage.getItem('nc_clock_off')) || 0; } catch (e) {}
    const at = new Date(Date.now() + off);
    try { if (tz) return Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: tz }).format(at)); } catch (e) {}
    return at.getHours();
  }
  window.ncRuleHour = ncRuleHour;

  /* Why this page is closed right now, or ''. */
  function ncWhyClosed() {
    const r = ncRulesNow();
    if (!r || NC_AGE_EXEMPT.test(ncPagePath())) return '';   /* never lock the way to a parent */
    for (const k in NC_LOCK_PAGES) if (r.locks && r.locks[k] && NC_LOCK_PAGES[k].test(ncPagePath())) return 'lock';
    /* Quiet hours, which may run through midnight — 22 to 7 is the normal
       case and is the one a naive from<now<to gets wrong every night. */
    if (r.quietFrom !== null && r.quietTo !== null && r.quietFrom !== undefined) {
      const h = ncRuleHour(r.tz);
      if (r.quietFrom <= r.quietTo ? (h >= r.quietFrom && h < r.quietTo) : (h >= r.quietFrom || h < r.quietTo)) return 'quiet';
    }
    if (r.dailyMinutes > 0 && ncStToday() >= r.dailyMinutes * 60000) return 'capped';
    return '';
  }
  /* ON THE CLOCK, NOT ONLY WHEN A PAGE OPENS. A page left open went straight
     through ten o'clock and past the daily limit. */
  function ncRulesApply() {
    ncAdultApply();
    const r = ncRules(); if (r) ncRulesMem = r;
    const why = ncWhyClosed(), up = document.getElementById('ncRuleWall');
    if (why) return ncRuleWall(tr('ui_' + why + '_t'), tr('ui_' + why + '_b'), why);
    if (up && /^(lock|quiet|capped)$/.test(up.dataset.why)) {
      up.remove();
      try { document.body.style.overflow = ''; } catch (e) {}
    }
  }
  setInterval(function () { if (!document.hidden) ncRulesApply(); }, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { ncRulesApply(); ncRulesAsk(30000); } });
  /* A LOCK SET WHILE THE PAGE IS OPEN. The rules were asked for when a page opened and
     never again, so a Community left open stayed open. Asked again on coming back to the
     page, and every five minutes on the pages a parent can switch off. */
  let ncAsked = Date.now();
  function ncRulesAsk(ms) { if (!document.hidden && Date.now() - ncAsked > ms) ncGuardSync(true); }
  setInterval(function () { for (const k in NC_LOCK_PAGES) if (NC_LOCK_PAGES[k].test(ncPagePath())) return ncRulesAsk(300000); }, 60000);

  /* Asks the account what it is: barred, and what the parent has set. Runs on
     every page, quietly, and never blocks the paint — a network that is down
     must not be a site that will not open. */
  /* `rules` is for asking again while the page is open: only what is allowed, not the plan. */
  function ncGuardSync(rules) {
    const key = localStorage.getItem('nc_key'), code = localStorage.getItem('nc_code');
    if (key && !code && ncMayTalk()) { ncNeedAccount().catch(function () {}); return; }
    if (!key || !code || !window.ncApi) return;
    if (!ncMayTalk() && !NC_AGE_EXEMPT.test(ncPagePath())) return;
    ncAsked = Date.now();
    const post = (path, extra) => ncApi(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ key, code }, extra))
    });

    /* THE AGE BELONGS TO THE ACCOUNT. This browser's answer is sent when the account has
       none, and an answer under 13 always; otherwise the account's own is taken, further
       down. It used to be sent to whatever account was signed in, so a parent signing in on
       their phone made their child an adult. */
    const age = ncAge();
    /* Per account: a second one in the same browser never told the server, and
       was then kept out of everything that needs an age. */
    const told = age + ':' + ncOwnTag(code);
    const tell = () => {
      if (!age || localStorage.getItem('nc_age_sent') === told) return;
      post('/account/age', { age })
        .then(() => localStorage.setItem('nc_age_sent', told))
        .catch(() => {});
    };
    if (age && age < NC_MIN_AGE) tell();

    /* The clock of the one who uses the site, for the parent's quiet hours. Not
       from the pages a parent is on. */
    let tz; try { if (!NC_AGE_EXEMPT.test(ncPagePath())) tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {}
    post('/account/state', { tz, trial: (window.ncOldTrial && ncOldTrial()) || undefined, rec: ncGet('nc_login') && ncGet('nc_has_code') !== '1' ? 1 : undefined }).then((st) => {
      if (st.hasCode === true) ncPut('nc_has_code', '1'); else if (st.hasCode === false) ncNoCodeLine();
      if (st.rotate) ncRotateKey(key);
      if (st.now) { try { localStorage.setItem('nc_clock_off', String(Math.abs(st.now - Date.now()) > 60000 ? st.now - Date.now() : 0)); } catch (e) {} }
      if (st.blocked) {
        /* The account is barred, so this browser is too — including a browser
           that has just been cleared, which is the whole reason this exists. */
        localStorage.setItem('nc_user_age', String(Math.min(ncAge() || 12, 12)));
        if (!NC_AGE_EXEMPT.test(ncPagePath()) && window.ncAgeBlocked) ncAgeBlocked();
        return;
      }
      /* An account that has said 19 or over stays an adult account in every
         browser it signs in on — answering 15 in a fresh browser does not
         open the teen spaces. */
      if (ncForeign()) return;
      if (!st.age) tell();
      else if (!(age && age < NC_MIN_AGE) && ncAge() !== st.age && localStorage.getItem('nc_user_age') !== String(st.age)) {
        try { localStorage.setItem('nc_user_age', String(st.age)); localStorage.setItem('nc_age_at', String(Date.now())); } catch (e) {}
        ncAdultApply();
      } else if (age >= NC_MIN_AGE && !localStorage.getItem('nc_age_at')) { try { localStorage.setItem('nc_age_at', String(Date.now())); } catch (e) {} }
      /* What the parent said, on every device of the child. */
      if (st.kidAge && st.kidAge !== parseInt(localStorage.getItem('nc_kid_age') || '0', 10)) { try { localStorage.setItem('nc_kid_age', String(st.kidAge)); localStorage.setItem('nc_kid_at', String(Date.now())); } catch (e) {} }
      if (st.rules) {
        try { localStorage.setItem('nc_rules', JSON.stringify(st.rules)); } catch (e) {}
      } else {
        localStorage.removeItem('nc_rules'); ncRulesMem = null;
      }
      if (st.rules && st.rules.locks && st.rules.locks.ai) localStorage.removeItem('nc_ai_tok');
      ncRulesApply();
      if (rules === true) return;
      /* The k-ID permissions only apply once a parent is connected, and this
         is one of the two ways one can be: tell kid-gate.js to look again. */
      try { window.dispatchEvent(new CustomEvent('nc-kid-parent')); } catch (e) {}

      /* WHAT THEY PAID FOR, ON WHATEVER DEVICE THEY ARE ON NOW.

         nc_pro used to be written in exactly one place: the return page, by
         the browser that came back from Stripe. So a purchase lived on the
         device that made it. Pay on a phone and the laptop never knew; pay and
         close the tab before the return page loaded and nothing knew at all,
         including the account.

         The pay worker's webhook writes the plan against the account, and this
         is where it arrives. IT REPLACES WHAT IS HERE, in both directions: a
         plan this browser claims and the account does not have is taken out,
         and so is a trial that has run its four weeks. `trial` is missing only
         from a server that has not been updated, and then nothing is touched. */
      try { if (st.hasPin) localStorage.setItem('nc_parent_set', '1'); } catch (e) {}
      if (st.trial) ncProFromAccount(st.pro, st.trial);
    }).catch(() => {});
  }
  /* The account's plans, as the record the rest of the site reads. The flags
     are worked out from the plan ids: this used to copy the ids and leave the
     flags alone, so a plan bought on a phone was listed on the laptop and
     unlocked nothing there. */
  function ncProFromAccount(pro, trial) {
    try {
      pro = pro || {};
      const plans = Array.isArray(pro.plans) ? pro.plans : [];
      const has = (x) => plans.indexOf(x) >= 0;
      const bundle = has('bundle'), family = bundle || has('family'), tools = bundle || has('tools');
      const have = JSON.parse(localStorage.getItem('nc_pro') || 'null');
      if (family || tools) {
        const ends = plans.filter((x) => /^(bundle|family|tools)$/.test(x)).map((x) => (pro.until || {})[x] || 0);
        const rec = { tier: bundle ? 'bundle' : tools ? 'tools' : 'family', family: family, tools: tools, plans: plans,
                      from: 'account', seen: Date.now(), since: (have && have.from === 'account' && have.since) || new Date().toISOString() };
        /* WHAT IS ON, AND UNTIL WHEN, for each half apart: 0 is without an end. A plan
           bought during the free weeks does not end them: until then both are on. */
        const till = (x) => { const e = ['bundle', x].filter(has).map((k) => (pro.until || {})[k] || 0); return !e.length ? -1 : e.some((v) => !v) ? 0 : Math.max.apply(null, e); };
        rec.ends = { family: till('family'), tools: till('tools') };
        if (trial && trial.until > Date.now()) { rec.trialUntil = trial.until; rec.family = rec.tools = true; }
        /* An end date only when every plan has one. */
        if (ends.length && ends.every(Boolean)) rec.expires = new Date(Math.max.apply(null, ends)).toISOString();
        if (Array.isArray(pro.renews)) rec.renews = pro.renews;
        /* The AI's pass says which plan it was made for and is kept for a day, so a new
           plan was answered as if it were still the old one until tomorrow. */
        if (!have || have.trial || have.tier !== rec.tier) localStorage.removeItem('nc_ai_tok');
        localStorage.setItem('nc_pro', JSON.stringify(rec));
      } else if (trial && trial.until > Date.now()) {
        const until = new Date(trial.until).toISOString();
        localStorage.setItem('nc_pro', JSON.stringify({ tier: 'bundle', family: true, tools: true, trial: true, until: until,
          plans: ['Free trial'], from: 'account', seen: Date.now(), since: new Date(trial.start).toISOString() }));
      } else {
        localStorage.removeItem('nc_pro');
        localStorage.removeItem('nc_subscription');
      }
      if (trial && window.ncTrialSeen) ncTrialSeen(trial);
      /* A course paid for is a course enrolled in. */
      const names = { basic: 'Basic Certificate', advanced: 'Advanced Certificate', master: 'Master Certificate' };
      const got = JSON.parse(localStorage.getItem('nc_cert_enrolled') || '[]') || [];
      /* One that was given back is not. One from before the account kept a list of
         them stays: the page says how to have it moved. */
      const were = JSON.parse(localStorage.getItem('nc_courses') || '[]') || [];
      const now = got.filter((x) => { const k = Object.keys(names).find((y) => names[y] === x); return !(k && were.indexOf(k) >= 0 && !has(k)); });
      const more = Object.keys(names).filter((k) => has(k) && now.indexOf(names[k]) < 0).map((k) => names[k]);
      if (more.length || now.length !== got.length) localStorage.setItem('nc_cert_enrolled', JSON.stringify(now.concat(more)));
      /* Which courses the ACCOUNT holds, so the pricing page does not offer them again. */
      localStorage.setItem('nc_courses', JSON.stringify(Object.keys(names).filter(has)));
      try { window.dispatchEvent(new CustomEvent('nc-pro-changed')); } catch (e) {}
    } catch (e) {}
  }
  window.ncProFromAccount = ncProFromAccount;
  window.ncRulesApply = ncRulesApply;
  window.ncGuardSync = ncGuardSync;

  /* ==========================================================================
     k-ID's AGE CHECK, SWITCHED ON BY HAND
     --------------------------------------------------------------------------
     kid-gate.js is k-ID's age and parent-consent widget. It runs AFTER the
     question above, not instead of it: NovaClip still asks the age and still
     refuses under-13s itself, then hands that age to k-ID, which works out
     from the country whether a parent has to agree first.

     OFF FOR EVERYBODY UNLESS ASKED FOR. The key in kid-gate.js is a test key
     talking to k-ID's test service, so it is not a real check yet and must not
     be what visitors meet. Opening any page with ?kid=1 switches it on in that
     browser, and ?kid=0 switches it off again. When the live key goes in, this
     switch is the one line that changes.

     Half a megabyte, so it is fetched only when switched on, and never on the
     pages a parent or a regulator has to be able to read without a gate. */
  function ncKidOn() {
    try {
      /* THE OWNER'S SWITCH, NOT THE VISITOR'S. It is a test of k-ID against
         k-ID's test server, and ?kid=0 on any address wiped the answer it had
         given while ?kid=1 put a test key in front of a real child. */
      if (!ncOwnerSession()) return false;
      const q = new URLSearchParams(location.search).get('kid');
      if (q === '1') localStorage.setItem('nc_kid_gate', '1');
      if (q === '0') ['nc_kid_gate', 'nc_kid_session', 'nc_kid_challenge', 'nc_kid_perms', 'nc_kid_settings_challenge', 'nc_kid_parent', 'nc_kid_server']
        .forEach(function (k) { localStorage.removeItem(k); });
      return localStorage.getItem('nc_kid_gate') === '1';
    } catch (e) { return false; }
  }
  /* k-ID's own list of what this person may do, where they can switch things
     off and ask a grown-up for more. It goes in the settings menu the theme
     and language already live in, and only while the check is switched on. */
  function ncKidMenu() {
    let tries = 0;
    (function place() {
      if (document.getElementById('nckidmenu')) return;
      /* A CHILD OF THE BAR ITSELF, just before Ask Nova. It was first put
         inside .themewrap, which is the strip of theme and language controls:
         that strip scrolls sideways when it runs out of room, so the button
         was the thing that fell off the end of it and read "Perr". The bar's
         own children are never clipped, and the bar is what a phone keeps. */
      const bar = document.getElementById('ncbar');
      if (!bar) { if (++tries < 40) setTimeout(place, 50); return; }
      const b = document.createElement('button');
      b.id = 'nckidmenu';
      b.type = 'button';
      b.title = 'What you are allowed to do here, and asking a parent for more';
      b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6l7-3z"/>' +
        '<path d="M9 12l2 2 4-4"/></svg><span>Permissions</span>';
      b.style.cssText = 'flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;height:40px;min-height:40px;padding:0 14px;' +
        'margin:0;border-radius:999px;cursor:pointer;font:inherit;font-size:.86rem;font-weight:800;white-space:nowrap;' +
        'color:#04121a;background:linear-gradient(90deg,#00F0FF,#7c5cff);border:0;box-shadow:0 2px 10px rgba(0,240,255,.28)';
      const label = b.lastChild;
      b.onclick = function () {
        if (window.ncKidSettings && window.ncKidSettings()) return;
        label.textContent = 'Finish the age check first';
        setTimeout(function () { label.textContent = 'Permissions'; }, 2200);
      };
      const ask = document.getElementById('ncaskbtn');
      const burger = document.getElementById('ncburger');
      /* Where Ask Nova is on show, beside it. On a phone Ask Nova is put
         away, so it sits just before the menu button instead. */
      const anchor = (ask && ask.offsetParent !== null) ? ask : (burger || ask);
      if (anchor && anchor.parentElement === bar) bar.insertBefore(b, anchor); else bar.appendChild(b);
    })();
  }

  /* THE CLAIM TOKEN GOES TO THE SERVER, AND NOWHERE ELSE.
     kid-gate.js calls this the moment k-ID hands the page its one-time
     token. The server (leaderboard-worker.js, POST /kid/claim) swaps it with
     k-ID using the secret key, which is the only place that key exists, and
     ties the result to the signed-in account — that is what lets the server
     refuse an AI token when a parent has not allowed the AI, instead of the
     page merely dimming a button.

     The token is not stored and not logged. If the server has no key yet it
     answers 503 and nothing changes: the widget's own answer stands, as it
     did before this was written. */
  window.ncKidClaim = function (token) {
    try {
      if (!token || !ncServer()) return;
      const body = { claimToken: String(token) };
      const code = localStorage.getItem('nc_code') || '', key = localStorage.getItem('nc_key') || '';
      if (code && key) { body.code = code; body.key = key; }
      ncApi('/kid/claim', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then(function (out) {
          if (!out || !out.ok) return;
          try { localStorage.setItem('nc_kid_server', JSON.stringify({ at: Date.now(), linked: !!out.linked })); } catch (e) {}
          /* An AI token minted before the check may say yes where the
             server would now say no; ask again rather than trust it. */
          try { localStorage.removeItem('nc_ai_tok'); } catch (e) {}
        })
        .catch(function () { /* not switched on, or offline: the browser's answer stands */ });
    } catch (e) {}
  };

  function ncKidBoot() {
    if (!ncKidOn() || window.NC_EMBED || document.getElementById('nckidjs')) return;
    let tries = 0;
    (function wait() {
      const age = ncAge();
      /* Nothing to check until the age question has been answered, and
         nothing to do for somebody the site has already turned away. */
      if (!age) { if (++tries < 600) setTimeout(wait, 500); return; }
      if (age < NC_MIN_AGE) return;
      const s = document.createElement('script');
      s.id = 'nckidjs';
      s.src = 'kid-gate.js';
      s.onload = function () {
        try { if (window.ncKidGate) window.ncKidGate({ age: age }); } catch (e) { console.warn('k-ID age check failed to start:', e); }
        ncKidMenu();
      };
      s.onerror = function () { console.warn('kid-gate.js is not on the server yet, so the k-ID age check did not run.'); };
      document.body.appendChild(s);
    })();
  }

  /* A ONE-TIME PASS, FROM A PERSON WHO READ THE REPORT.
     The screen that turns somebody away has no retry, on purpose: its only
     way out is a report that a person reads. This is what that person sends
     back when they agree — a link with ?age_pass=<code> on it. The server
     decides whether the code is real (it works once and dies in a week); if
     it is, the wrong answer is cleared here and the question is asked again.

     The block goes up first and comes down only on a yes. Had it waited for
     the answer, adding ?age_pass=anything to an address would have bought a
     second of the site with no gate on it, every time. */
  function ncAgePassParam() {
    try {
      const p = new URLSearchParams(location.search).get('age_pass') || '';
      return /^[A-Za-z0-9]{12,40}$/.test(p) ? p : '';
    } catch (e) { return ''; }
  }
  function ncAgePassUse(pass) {
    /* Off the address bar at once: it is spent the moment it is tried, and a
       bookmark or a shared screenshot of it should be of nothing. */
    try {
      const u = new URL(location.href); u.searchParams.delete('age_pass');
      history.replaceState(null, '', u.pathname + (u.search || '') + (u.hash || ''));
    } catch (e) {}
    if (!ncServer() || !window.ncApi) return Promise.resolve(false);
    const body = { pass: pass };
    try {
      const code = localStorage.getItem('nc_code') || '', key = localStorage.getItem('nc_key') || '';
      if (code && key) { body.code = code; body.key = key; }
    } catch (e) {}
    return ncApi('/age/pass/use', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (out) {
        if (!out || !out.ok) return false;
        try { ['nc_user_age', 'nc_age_sent', 'nc_controls_relaxed'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
        const gate = document.getElementById('ncAgeGate');
        if (gate) gate.remove();
        try { document.documentElement.style.overflow = ''; } catch (e) {}
        try { toast('Your report was read. Choose your age again.'); } catch (e) {}
        return true;
      })
      .catch(function (e) {
        try {
          toast(e && e.status === 404 ? 'That link has already been used, or has run out. Send another report if you still need one.'
                                      : 'That link could not be checked just now. Try it again in a minute.');
        } catch (x) {}
        return false;
      });
  }

  function ncAgeBoot() {
    const pass = ncAgePassParam();
    if (pass) {
      if (!NC_AGE_EXEMPT.test(ncPagePath()) && window.ncAgeGate) ncAgeGate();
      /* The account is asked what it is only after the pass has been tried:
         asked at the same moment, an answer of "barred" written before the
         server lifted it would put the block straight back. */
      ncAgePassUse(pass).then(ncAgeBootNow, ncAgeBootNow);
      return;
    }
    ncAgeBootNow();
  }
  function ncAgeBootNow() {
    /* The rules the account carries are applied from the cache first, so a
       locked page is locked before the network answers, and then refreshed. */
    ncRulesApply();
    ncGuardSync();
    if (NC_AGE_EXEMPT.test(ncPagePath())) return;
    if (window.ncAgeGate) ncAgeGate();
    ncKidBoot();
    /* THE FIRST FIVE MINUTES ARE LEFT ALONE. See ncSignupSchedule. */
    ncSignupSchedule();
  }

  /* ==========================================================================
     NOBODY IS ASKED FOR ANYTHING IN THEIR FIRST FIVE MINUTES
     --------------------------------------------------------------------------
     This used to fire the signup sheet and the category question on the first
     page load, one after the other, on top of the age gate and the cookie
     bar. Four things in somebody's face before they had seen what the site
     does — and the ask that matters, "make an account", landed when they had
     the least reason to say yes.

     So the two that are ours to move are moved. They now wait until somebody
     has actually spent FIVE MINUTES here, counted across pages and only while
     the tab is visible, which is the first moment the question has an answer
     worth having.

     WHAT DOES NOT MOVE, and why:

       the age gate     a 13+ site has to know before anything else, and the
                        parent/consent machinery hangs off it
       the cookie bar   consent has to be asked before the thing it consents
                        to, which is the whole point of it

     Both of those are obligations rather than marketing, so neither is mine
     to delay for a nicer first impression.

     AND IF THEY LEAVE BEFORE THE FIVE MINUTES ARE UP. The clock is kept, not
     reset: a visit that ends early sets nc_signup_due, and the NEXT visit
     opens with the sheet and no way past it. That is what was asked for, and
     it is worth being clear-eyed about the trade — see the note on
     mandatory mode in ncSignupSheet.
     ========================================================================== */
  const NC_SIGNUP_AFTER_MS = 5 * 60 * 1000;
  const NC_USE_KEY  = 'nc_use_ms';
  const NC_DUE_KEY  = 'nc_signup_due';
  const NC_TICK_MS  = 10000;

  function ncUsedMs() {
    try { return parseInt(localStorage.getItem(NC_USE_KEY) || '0', 10) || 0; }
    catch (e) { return 0; }
  }

  function ncSignupWanted() {
    if (window.NC_EMBED) return false;
    if (NC_SIGNUP_SKIP.test(ncPagePath())) return false;
    if (ncAge() < NC_MIN_AGE) return false;         // the age gate owns this moment
    try {
      if (localStorage.getItem('nc_username')) return false;
    } catch (e) { return false; }
    return ncSyncOn();
  }

  function ncSignupSchedule() {
    if (!ncSignupWanted()) { ncCategoryGate(); return; }

    /* Owed from a visit that ended early: ask now, and mean it. */
    let due = false;
    /* GOING TO THE NEXT PAGE IS NOT LEAVING. A page is hidden for good when a
       link on it is pressed too, so on a first visit the second page opened with
       a sheet that could not be put off, seconds in. When the visit was last
       seen is written down, and only half an hour of nothing ends it. */
    try { const left = localStorage.getItem(NC_DUE_KEY); due = left === '1' || (Number(left) > 0 && Date.now() - Number(left) > 30 * 60000); } catch (e) {}
    if (due) {
      /* Refused a moment ago: leave them alone for the rest of this tab,
         and ask again next time. See the note in ncSignupSheet. */
      var hushed = false;
      try { hushed = sessionStorage.getItem('nc_signup_hushed') === '1'; } catch (e) {}
      if (!hushed) { ncSignupGate(true); return; }
    }

    let used = ncUsedMs();
    if (used >= NC_SIGNUP_AFTER_MS) { ncSignupGate(false); return; }

    /* Counted in ticks while the tab is actually in front of somebody. A
       page left open in a background tab overnight is not five minutes of
       using NovaClip, and treating it as such is how this becomes the thing
       it was moved away from. */
    const timer = setInterval(function () {
      if (document.hidden) return;
      used += NC_TICK_MS;
      try { localStorage.setItem(NC_USE_KEY, String(used)); } catch (e) {}
      if (used >= NC_SIGNUP_AFTER_MS) {
        clearInterval(timer);
        try { localStorage.removeItem(NC_DUE_KEY); } catch (e) {}
        if (ncSignupWanted()) ncSignupGate(false);
      }
    }, NC_TICK_MS);

    /* Leaving early is what arms the next visit. pagehide rather than
       beforeunload: beforeunload is not fired on mobile when the browser is
       swiped away, which is exactly how a short first visit ends on a phone. */
    window.addEventListener('pagehide', function () {
      if (!ncSignupWanted()) return;
      if (ncUsedMs() >= NC_SIGNUP_AFTER_MS) return;
      try { localStorage.setItem(NC_DUE_KEY, String(Date.now())); } catch (e) {}
    });

    /* The category question rides along at the same moment rather than
       being a second interruption of its own. */
    setTimeout(function () {
      if (!document.getElementById('ncSignup')) ncCategoryGate();
    }, Math.max(0, NC_SIGNUP_AFTER_MS - used) + 1200);
  }

  /* ==========================================================================
     THE WELCOME — YOUR NAME, THEN WHAT YOU MAKE
     ==========================================================================
     Two questions, once, on the first visit, on a night sky. Both answers are
     read all over the site afterwards: the name is what the rail, the profile
     card and the certificates use, and the category is what the Trend Spotter,
     the idea generator and every AI tutor were guessing at until now.

     WHY THE NAME COMES FIRST

     Asked for in that order, and it is the right order anyway. "What do you
     make?" from a site that does not know who you are is a form. The same
     question after it has your name is a conversation, and the second question
     is the one whose answer is actually hard to give — so the easy one goes
     first and the reader is already answering by the time it arrives.

     IT IS LAST IN THE QUEUE OF GATES ON PURPOSE. The age gate is a legal
     question and the sign-up gate is an account question; both must be
     answered before a preference is worth collecting, and three dialogs
     stacked on one screen is nobody's first visit. Each of the two above
     returns early if it is showing something, so this only ever appears on a
     clear screen.

     SKIPPING IS AN ANSWER, ON BOTH STEPS. Somebody who closes it is not asked
     again — the skip is recorded separately from the choice, so "has not
     chosen" and "has not been asked" stay different things. The name can be
     set later from the profile card at the foot of the rail, and the category
     from Categories, which is a row in that same rail.

     WHY THE SKY IS DRAWN RATHER THAN FETCHED

     It is a first visit, which is the one page load with nothing in the cache;
     a background image would be the largest thing on the screen and the last
     thing to arrive, so the welcome would appear on a flat colour and then
     change under the reader. Two elements and a long box-shadow cost about a
     kilobyte of generated CSS, paint with the first frame, and scale to any
     screen without a second file. The positions come from a seeded generator
     so the sky is the same sky on every visit rather than reshuffling.
     ========================================================================== */

  /* A small deterministic generator. Math.random() would redraw the sky on
     every page load, which on a site somebody navigates around is a background
     that will not sit still. */
  function ncStars(count, seed, spread, minPx, maxPx, colours) {
    var out = [], i, x, y, sz, c;
    for (i = 0; i < count; i++) {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      x = (seed / 4294967296) * spread;
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      y = (seed / 4294967296) * spread;
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      sz = minPx + (seed / 4294967296) * (maxPx - minPx);
      c = colours[i % colours.length];
      out.push(x.toFixed(0) + 'px ' + y.toFixed(0) + 'px 0 ' + (sz / 2).toFixed(2) + 'px ' + c);
    }
    return out.join(',');
  }

  function ncCategoryGate() {
    if (window.NC_EMBED) return;
    if (NC_SIGNUP_SKIP.test(ncPagePath())) return;
    var C = window.NC_CATEGORY;
    if (!C || C.asked()) return;
    /* Do not pile onto whatever the two gates above have already put up. */
    if (document.getElementById('ncAgeGate') || document.getElementById('ncSignup')) return;
    if (ncAge() < NC_MIN_AGE) return;

    var o = document.createElement('div');
    o.id = 'ncCatGate';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-modal', 'true');
    o.setAttribute('aria-label', tr('wel_aria'));
    o.innerHTML =
      '<div class="nccg-sky" aria-hidden="true"><i class="s1"></i><i class="s2"></i><i class="s3"></i></div>' +
      '<div class="nccg-box">' +
        '<div class="nccg-sky in" aria-hidden="true"><i class="s1"></i><i class="s2"></i><i class="s3"></i></div>' +
        '<div class="nccg-in">' +
          '<div class="nccg-face" id="ncCatFace" aria-hidden="true"></div>' +

          /* STEP ONE — WHO IS THIS, which decides what the next screen is.
             It goes first because the two answers want different sites, and
             asking a parent to pick a video category before finding out they
             are a parent is two wasted questions and a wrong first page. */
          '<div class="nccg-step" id="ncCatStep0">' +
            '<span class="nccg-of" data-t="wel_of1">' + tr('wel_of1') + '</span>' +
            '<h2 data-t="wel_role_h">' + tr('wel_role_h') + '</h2>' +
            '<p data-t="wel_role_p">' + tr('wel_role_p') + '</p>' +
            '<div class="nccg-grid" id="ncRoleGrid">' +
              '<button type="button" id="ncRoleCreator">' +
                '<b data-t="wel_role_ct">' + tr('wel_role_ct') + '</b>' +
                '<span data-t="wel_role_cs">' + tr('wel_role_cs') + '</span></button>' +
              '<button type="button" id="ncRoleParent">' +
                '<b data-t="wel_role_pt">' + tr('wel_role_pt') + '</b>' +
                '<span data-t="wel_role_ps">' + tr('wel_role_ps') + '</span></button>' +
            '</div>' +
          '</div>' +

          /* THE PARENT BRANCH. Not the name and the category — those are a
             creator's questions, and a parent answering "what do you make?"
             is the site asking the wrong person. Four things to do, in the
             order they have to be done in, and a button to the page that
             does them. */
          '<div class="nccg-step" id="ncCatStepP" hidden>' +
            '<span class="nccg-of" data-t="wel_of_par">' + tr('wel_of_par') + '</span>' +
            '<h2 data-t="wel_par_h">' + tr('wel_par_h') + '</h2>' +
            '<p data-t="wel_par_p">' + tr('wel_par_p') + '</p>' +
            '<ol class="nccg-steps">' +
              '<li data-t="wel_par_1">' + tr('wel_par_1') + '</li>' +
              '<li data-t="wel_par_2">' + tr('wel_par_2') + '</li>' +
              '<li data-t="wel_par_3">' + tr('wel_par_3') + '</li>' +
              '<li data-t="wel_par_4">' + tr('wel_par_4') + '</li>' +
            '</ol>' +
            '<div class="nccg-row">' +
              '<button class="nccg-save" id="ncParentGo" data-t="wel_par_go">' + tr('wel_par_go') + '</button>' +
            '</div>' +
            '<button class="nccg-skip" id="ncParentSkip" data-t="wel_par_skip">' + tr('wel_par_skip') + '</button> ' +
            '<button class="nccg-skip" id="ncParentBack" style="margin-left:16px">' + (lang() === 'id' ? 'Kembali' : 'Back') + '</button>' +
          '</div>' +

          /* STEP TWO */
          '<div class="nccg-step" id="ncCatStep1" hidden>' +
            '<span class="nccg-of" data-t="wel_of2">' + tr('wel_of2') + '</span>' +
            '<h2 data-t="wel_name_h">' + tr('wel_name_h') + '</h2>' +
            '<p data-t="wel_name_p">' + tr('wel_name_p') + '</p>' +
            '<div class="nccg-row">' +
              '<input type="text" id="ncCatName" maxlength="20" autocomplete="nickname" ' +
                     'spellcheck="false" data-tph="wel_name_ph" placeholder="' + tr('wel_name_ph') + '">' +
              '<button class="nccg-save" id="ncCatNameGo" data-t="wel_cont">' + tr('wel_cont') + '</button>' +
            '</div>' +
            '<button class="nccg-skip" id="ncCatNameSkip" data-t="wel_skip1">' + tr('wel_skip1') + '</button>' +
          '</div>' +

          /* STEP THREE */
          '<div class="nccg-step" id="ncCatStep2" hidden>' +
            '<span class="nccg-of" data-t="wel_of3">' + tr('wel_of3') + '</span>' +
            '<h2 id="ncCatH2" data-t="wel_cat_h">' + tr('wel_cat_h') + '</h2>' +
            '<p data-t="wel_cat_p">' + tr('wel_cat_p') + '</p>' +
            '<div class="nccg-grid" id="ncCatGrid"></div>' +
            '<label class="nccg-lbl" for="ncCatOwn" data-t="wel_cat_lbl">' + tr('wel_cat_lbl') + '</label>' +
            '<div class="nccg-row">' +
              '<input type="text" id="ncCatOwn" maxlength="40" spellcheck="false" ' +
                     'data-tph="wel_cat_ph" placeholder="' + tr('wel_cat_ph') + '">' +
              '<button class="nccg-save" id="ncCatSave" data-t="wel_save">' + tr('wel_save') + '</button>' +
            '</div>' +
            '<button class="nccg-skip" id="ncCatSkip" data-t="wel_skip2">' + tr('wel_skip2') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(o);

    /* Three layers: a lot of faint dust, fewer mid stars, and a handful of
       bright blue-white ones. That is what the night sky in the reference
       actually is, and one uniform layer reads as noise instead. */
    /* Counts measured against the reference rather than picked: at 160 dust
       the sky read as a dark panel with a few specks on it, which is a
       gradient, not a night sky. The spread is 2600 so a 2560-wide monitor is
       covered corner to corner — stars generated outside the viewport cost
       nothing to skip and are what stops the pattern ending in a visible
       edge on a wide screen. */
    var DUST = ncStars(620, 20260909, 2600, 0.9, 1.5, ['rgba(198,216,255,.5)', 'rgba(168,190,240,.36)', 'rgba(214,228,255,.6)']);
    var MID  = ncStars(150, 777331,   2600, 1.6, 2.3, ['rgba(226,238,255,.82)', 'rgba(150,196,255,.76)']);
    var BRIG = ncStars(30,  4242424,  2600, 2.5, 3.4, ['#DCEBFF', '#7FB4FF']);

    var st = document.createElement('style');
    st.id = 'ncCatGateCss';
    st.textContent =
      /* 99993, not 99988. The rail is 99990, so at 99988 the phone's bottom
         navigation strip was drawn straight through the welcome — a modal
         with the site's own navigation sitting on top of it. Above the rail
         and below the age gate (99998) and the suspension screens (99999),
         which both outrank a preference and must stay that way. */
      '#ncCatGate{position:fixed;inset:0;z-index:99993;display:flex;align-items:center;' +
        'justify-content:center;padding:18px;overflow:auto;' +
        /* The sky itself, not a wash over the page. A first visit has nothing
           behind it worth showing through. */
        'background:radial-gradient(120% 90% at 50% 0%,#0B1740 0%,#050B24 45%,#01030E 100%)}' +
      /* Both skies — the full screen and the one inside the card — are the same
         three elements. One box-shadow list, drawn twice. */
      '#ncCatGate .nccg-sky{position:absolute;inset:0;overflow:hidden;pointer-events:none}' +
      '#ncCatGate .nccg-sky i{position:absolute;top:0;left:0;width:1px;height:1px;border-radius:50%;' +
        'display:block}' +
      '#ncCatGate .nccg-sky i.s1{box-shadow:' + DUST + '}' +
      '#ncCatGate .nccg-sky i.s2{box-shadow:' + MID + '}' +
      '#ncCatGate .nccg-sky i.s3{box-shadow:' + BRIG + '}' +
      /* The card's own sky is offset so it is a different patch of the same
         sky rather than the identical one showing through twice. */
      '#ncCatGate .nccg-sky.in i{transform:translate(-380px,-260px)}' +
      /* Slow, and only where motion is welcome. A twinkling background behind
         a form somebody is typing into is a distraction, so it is a drift of a
         few pixels over a minute rather than a flicker. */
      '@media (prefers-reduced-motion:no-preference){' +
        '#ncCatGate .nccg-sky i.s1{animation:ncdrift 90s linear infinite}' +
        '#ncCatGate .nccg-sky i.s3{animation:ncdrift 140s linear infinite reverse}}' +
      '@keyframes ncdrift{from{translate:0 0}to{translate:34px 22px}}' +

      '#ncCatGate .nccg-box{position:relative;width:min(620px,100%);max-height:92vh;overflow:auto;' +
        'border-radius:26px;isolation:isolate;' +
        'background:radial-gradient(120% 100% at 30% 0%,#12224F 0%,#0A1234 40%,#050A1E 100%);' +
        'border:1px solid rgba(140,178,255,.34);' +
        'box-shadow:0 40px 120px rgba(0,0,0,.7),0 0 0 1px rgba(10,18,44,.9) inset,' +
        '0 0 60px -20px rgba(90,150,255,.45);' +
        'color:#EAF2FF;font:14px/1.6 "Segoe UI",system-ui,sans-serif}' +
      '#ncCatGate .nccg-in{position:relative;z-index:1;padding:26px 26px 24px}' +

      /* The circle in the corner: Nova, in a ring, on the sky. */
      '#ncCatGate .nccg-face{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;' +
        'margin-bottom:16px;background:radial-gradient(circle at 34% 30%,#1B2E67,#070E28);' +
        'border:1px solid rgba(150,190,255,.45);' +
        'box-shadow:0 0 26px -6px rgba(96,158,255,.6),0 0 0 6px rgba(90,150,255,.07)}' +
      '#ncCatGate .nccg-face svg{display:block}' +

      '#ncCatGate .nccg-of{display:block;font-size:.68rem;letter-spacing:.16em;text-transform:uppercase;' +
        'font-weight:800;color:#7FB4FF;margin-bottom:8px}' +
      '#ncCatGate h2{margin:0 0 7px;font-size:1.38rem;line-height:1.25;letter-spacing:-.01em;color:#F2F7FF}' +
      '#ncCatGate p{margin:0 0 18px;color:#9FB0D4;font-size:.9rem}' +
      '#ncCatGate p b{color:#DCE8FF}' +

      '#ncCatGate .nccg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(170px,100%),1fr));' +
        'gap:8px;margin-bottom:18px}' +
      '#ncCatGate .nccg-grid button{text-align:left;padding:11px 13px;border-radius:14px;cursor:pointer;' +
        'font:inherit;border:1px solid rgba(140,178,255,.22);background:rgba(120,160,255,.07);' +
        'color:#EAF2FF;transition:.14s}' +
      '#ncCatGate .nccg-grid button:hover{border-color:#7FB4FF;background:rgba(127,180,255,.16);' +
        'transform:translateY(-1px)}' +
      '#ncCatGate .nccg-grid b{display:block;font-size:.92rem;font-weight:650}' +
      '#ncCatGate .nccg-grid span{font-size:.76rem;color:#9FB0D4}' +

      '#ncCatGate .nccg-lbl{display:block;font-size:.83rem;color:#9FB0D4;margin-bottom:7px}' +
      /* The parent screen's four steps. Numbered, because they are in an order
         — the PIN has to exist before there is a dashboard to put limits in —
         and a list of four bullets would say they were interchangeable. */
      '#ncCatGate .nccg-steps{margin:0 0 18px;padding:0 0 0 22px;color:#9FB0D4;font-size:.9rem}' +
      '#ncCatGate .nccg-steps li{margin:0 0 9px;line-height:1.55}' +
      '#ncCatGate .nccg-steps li::marker{color:#7FB4FF;font-weight:800}' +
      '#ncCatGate .nccg-steps b{color:#DCE8FF}' +
      /* The two role buttons are the only place this grid holds exactly two
         things, and at the category grid's 170px minimum they sat in a narrow
         pair with a lot of empty card beside them. */
      '#ncCatGate #ncRoleGrid{grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))}' +
      '#ncCatGate #ncRoleGrid button{padding:15px 16px}' +
      '#ncCatGate .nccg-row{display:flex;gap:8px;flex-wrap:wrap}' +
      '#ncCatGate .nccg-row input{flex:1 1 200px;min-width:0;padding:12px 14px;border-radius:13px;font:inherit;' +
        'font-size:.95rem;background:rgba(6,12,32,.75);color:#EAF2FF;' +
        'border:1px solid rgba(140,178,255,.28)}' +
      '#ncCatGate .nccg-row input::placeholder{color:#6F82AC}' +
      '#ncCatGate .nccg-row input:focus{outline:none;border-color:#7FB4FF;' +
        'box-shadow:0 0 0 3px rgba(127,180,255,.16)}' +
      '#ncCatGate .nccg-save{padding:12px 22px;border-radius:13px;border:0;cursor:pointer;font:inherit;' +
        'font-weight:700;color:#04121a;' +
        'background:linear-gradient(110deg,#7FB4FF,#8FE3FF 55%,#C9B3FF)}' +
      '#ncCatGate .nccg-save:hover{filter:brightness(1.07)}' +
      '#ncCatGate .nccg-skip{margin-top:14px;background:none;border:0;cursor:pointer;font:inherit;' +
        'font-size:.83rem;color:#8296BE;text-decoration:underline;padding:6px 0}' +
      '#ncCatGate .nccg-skip:hover{color:#DCE8FF}' +
      '@media (max-width:520px){#ncCatGate .nccg-in{padding:20px 18px 18px}' +
        '#ncCatGate h2{font-size:1.18rem}}';
    document.head.appendChild(st);

    /* Nova, if she loaded. The ring is drawn either way — an empty circle on
       the sky still reads as deliberate, where a collapsed one does not. */
    try {
      if (window.NC_MASCOT) document.getElementById('ncCatFace').appendChild(window.NC_MASCOT.el(40));
    } catch (e) {}

    function done() {
      try { C.markAsked(); } catch (e) {}
      o.remove();
      var css = document.getElementById('ncCatGateCss');
      if (css) css.remove();
    }

    /* ---- step one: who is this -------------------------------------------- */
    var step0 = document.getElementById('ncCatStep0');
    var stepP = document.getElementById('ncCatStepP');
    var step1 = document.getElementById('ncCatStep1');
    var step2 = document.getElementById('ncCatStep2');
    var nameIn = document.getElementById('ncCatName');

    document.getElementById('ncRoleCreator').onclick = function () {
      window.ncSetRole('creator');
      step0.hidden = true;
      step1.hidden = false;
      try { nameIn.focus({ preventScroll: true }); } catch (e) {}
    };
    document.getElementById('ncRoleParent').onclick = function () {
      window.ncSetRole('parent');
      step0.hidden = true;
      stepP.hidden = false;
    };
    /* Both parent buttons close the welcome for good — the category question
       is answered by not applying, and asking a parent next visit what kind of
       videos they make would be the same wrong question a week later. */
    document.getElementById('ncParentGo').onclick = function () {
      done();
      location.href = 'parent.html';
    };
    document.getElementById('ncParentSkip').onclick = function () { done(); ncParentCard(); };
    document.getElementById('ncParentBack').onclick = function () {
      window.ncSetRole('');
      stepP.hidden = true; step0.hidden = false;
      try { document.getElementById('ncRoleParent').focus({ preventScroll: true }); } catch (e) {}
    };

    /* Already have one — from an account, or a previous visit that set it
       before this dialog existed. Asking again for something we know is the
       fastest way to look like nothing was saved. */
    try { if (ncName()) nameIn.value = ncName(); } catch (e) {}

    function toStep2() {
      step1.hidden = true;
      step2.hidden = false;
      var n = '';
      try { n = ncName(); } catch (e) {}
      /* Their name in the second question, which is the whole reason for
         asking it first. */
      if (n) {
        var h2 = document.getElementById('ncCatH2');
        h2.textContent = tr('wel_cat_hi').replace('{n}', n);
        h2.removeAttribute('data-t');
      }
      /* The heading and not the box under the ten choices: there a phone puts its keyboard
         over the choices. */
      try { var hh = document.getElementById('ncCatH2'); hh.tabIndex = -1; hh.style.outline = 'none'; hh.focus({ preventScroll: true }); } catch (e) {}
    }

    function saveName() {
      /* Same rules the profile sheet uses: control characters out, angle
         brackets out — this string is written into the rail as markup. */
      var v = String(nameIn.value || '').replace(/[\x00-\x1f<>&]/g, '').trim().slice(0, 20);
      /* The same check as the profile sheet: it was only made there. */
      if (v && window.ncModerate && !ncModerate(v).ok) { nameIn.value = ''; nameIn.placeholder = tr('ui_name_taken'); nameIn.setAttribute('aria-invalid', 'true'); nameIn.focus(); return; }
      if (v) {
        try {
          localStorage.setItem('nc_name', v);
          /* The rail's profile card is already on screen and reads this. */
          window.dispatchEvent(new CustomEvent('nc-name', { detail: v }));
        } catch (e) {}
      }
      toStep2();
    }

    document.getElementById('ncCatNameGo').onclick = saveName;
    document.getElementById('ncCatNameSkip').onclick = toStep2;
    nameIn.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') saveName();
    });

    /* ---- step two: the category ------------------------------------------ */
    var grid = document.getElementById('ncCatGrid');
    C.PRESETS.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      /* data-t on both halves and the translation used to fill them, so this
         grid is not ten English subtitles under ten translated headings — and
         so a language switch while the dialog is open repaints it. The names
         come from the same ccat_ keys the rail card reads; the hints have
         their own. categories.js keeps the English as the fallback. */
      b.innerHTML = '<b></b><span></span>';
      var bn = b.querySelector('b'), sp = b.querySelector('span');
      bn.setAttribute('data-t', 'ccat_' + p.id);
      sp.setAttribute('data-t', 'chint_' + p.id);
      bn.textContent = tr('ccat_' + p.id) || p.label;
      sp.textContent = tr('chint_' + p.id) || p.hint;
      b.onclick = function () { C.set(p.id); done(); };
      grid.appendChild(b);
    });
    document.getElementById('ncCatSave').onclick = function () {
      var v = document.getElementById('ncCatOwn').value.trim();
      if (!v) return;
      C.set(v); done();
    };
    document.getElementById('ncCatOwn').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') document.getElementById('ncCatSave').click();
    });
    document.getElementById('ncCatSkip').onclick = done;

    /* The first screen is two buttons now, not a text box, so the focus goes
       to the first of them. Focusing the name field here would have been
       reaching into a screen that is still hidden — no error, and no focus
       either, which is worse than none because it looks deliberate. */
    try { document.getElementById('ncRoleCreator').focus({ preventScroll: true }); } catch (e) {}
  }

  /* ==========================================================================
     THE SIGN-UP GATE
     ==========================================================================
     First visit, once the age question is answered: make an account. Anybody
     who already has one — a key in this browser from any previous visit — never
     sees it.

     THREE WAYS OUT, AND ALL OF THEM ARE DELIBERATE

     A gate on a static site is a promise that the server is up. This one is
     not allowed to become a locked door:

       ALREADY HAVE ONE   sign in with a username or a recovery code, in the
                          same sheet, without going anywhere.
       SKIP               it says "have a look round first" and means it.
                          Everything on this site works without an account;
                          what an account buys is your progress following you
                          to another device. Making that mandatory to read a
                          page would be a lie about what it is for.
       THE SERVER IS DOWN If there is no worker configured, or it cannot be
                          reached, the sheet says so and lets you past. The
                          alternative is a site nobody can open because a
                          Cloudflare Worker is having a bad afternoon.

     It is not shown on the pages the age gate also skips — a parent reading
     the privacy policy, or a store reviewer checking what is collected,
     should not be asked to register first. Nor on profile.html, which is the
     same thing with more room.
     ========================================================================== */
  var NC_SIGNUP_SKIP = /(^|\/)(pay-return|parent|shield|report|privacy|terms|privacy-id|privacy-pt|terms-id|profile|offline)\.html$/i;

  function ncSignupGate(must) {
    if (window.NC_EMBED) return;
    if (NC_SIGNUP_SKIP.test(ncPagePath())) return;
    if (ncAge() < NC_MIN_AGE) return;                 // the age gate owns this moment
    /* A USERNAME, NOT A KEY.
       The obvious test — "do they have nc_key" — is the wrong one, and
       measurably so: ncPush() calls ncCreateAccount() the first time anything
       syncs, so a random key lands in localStorage within a second or two of
       the first page load. Gating on that meant the sheet raced the sync and
       usually lost, and when it did win it was asking somebody to make an
       account they had silently been given.

       An anonymous key is not an account anybody knows they have. A username
       is. That is also what was asked for: the people who should see this are
       the ones without a profile. Registering attaches the name to whatever
       key is already here, so nothing they have done is lost. */
    try {
      if (localStorage.getItem('nc_username')) return;
      /* "Have a look round first" is honoured for the ordinary five-minute
         ask and deliberately NOT for the owed one: somebody who left early
         is being asked precisely because they did. */
      if (!must && localStorage.getItem('nc_signup_skipped')) return;
    } catch (e) { return; }
    if (!ncSyncOn()) return;                          // no worker configured: nothing to join

    /* account.js is not on most pages. Fetched once, here, rather than added
       to twenty-nine script tags for a sheet most visits never see. */
    ncNeed('account.js', function () { ncSignupSheet(must); });
  }

  function ncNeed(src, then) {
    if (document.querySelector('script[data-nc-need="' + src + '"]')) return then();
    var t = document.createElement('script');
    t.src = src;
    t.setAttribute('data-nc-need', src);
    t.onload = then;
    t.onerror = function () { /* no sheet rather than a broken one */ };
    document.head.appendChild(t);
  }

  function ncSignupSheet(must) {
    if (!window.NC_ACCOUNT || document.getElementById('ncSignup')) return;

    var o = document.createElement('div');
    o.id = 'ncSignup';
    o.style.cssText = 'position:fixed;inset:0;z-index:99997;background:rgba(5,6,10,.96);' +
      'color:#EAF2FF;display:flex;align-items:center;justify-content:center;padding:20px;' +
      'font-family:Segoe UI,-apple-system,sans-serif;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);' +
      'overflow-y:auto';
    /* The same editorial look as profile.html — serif heading, mono labels,
       warm neutrals — so the sheet somebody meets on their first visit and the
       page they manage the account on afterwards are recognisably one thing.
       Inline because nova.js is on every page and this sheet is on almost none
       of them: a stylesheet for it would be a request on every visit for
       markup most visits never build. */
    var SER = "'Newsreader','Playfair Display',Georgia,serif";
    var MON = "'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace";
    var fld = 'width:100%;min-height:46px;padding:11px 13px;margin-top:7px;border-radius:11px;' +
      'font:inherit;font-size:.95rem;color:#EAF2FF;background:rgba(255,255,255,.055);' +
      'border:1px solid rgba(255,255,255,.16);box-sizing:border-box';
    var lbl = 'display:block;margin-top:15px;font-family:' + MON + ';font-size:.6rem;' +
      'letter-spacing:.16em;text-transform:uppercase;color:#a8a29e';
    var go = 'width:100%;min-height:48px;margin-top:18px;padding:13px;border:0;border-radius:12px;' +
      'cursor:pointer;font-weight:600;font-size:.95rem;background:#ededed;color:#0c0d10';
    var alt = 'margin-top:10px;background:none;border:0;color:#a8a29e;font:inherit;font-size:.85rem;' +
      'text-decoration:underline;cursor:pointer;padding:8px;min-height:40px';

    o.innerHTML =
      '<div style="width:100%;max-width:390px;background:rgba(255,255,255,.035);' +
        'border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:26px 24px">' +
        '<div style="display:flex;align-items:center;gap:10px;margin-bottom:16px">' +
          '<span style="width:30px;height:30px;border-radius:9px;display:grid;place-items:center;' +
            'background:#ededed;color:#0c0d10;font-family:' + SER + ';font-weight:700">&#10022;</span>' +
          '<span style="font-family:' + SER + ';font-size:1.05rem">NovaClip</span>' +
          '<span style="margin-left:auto;font-family:' + MON + ';font-size:.58rem;letter-spacing:.16em;' +
            'text-transform:uppercase;color:#a8a29e;padding:3px 8px;border-radius:5px;' +
            'background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.1)">' +
            tr('ui_su_chip') + '</span>' +
        '</div>' +
        '<h2 style="font-family:' + SER + ';font-size:1.5rem;font-weight:500;' +
          'letter-spacing:-.02em;margin-bottom:6px">' + tr('ui_su_h') + '</h2>' +
        '<p style="color:#a8a29e;font-size:.85rem;line-height:1.6">' + tr('ui_su_p') + '</p>' +
        '<label style="' + lbl + '" for="ncSuUser">' + tr('ui_su_user') + '</label>' +
        '<input id="ncSuUser" style="' + fld + '" autocomplete="username" maxlength="20" ' +
          'spellcheck="false" autocapitalize="none">' +
        '<label style="' + lbl + '" for="ncSuPass">' + tr('ui_su_pass') + '</label>' +
        '<input id="ncSuPass" type="password" style="' + fld + '" autocomplete="new-password">' +
        '<button id="ncSuGo" style="' + go + '">' + tr('ui_su_go') + '</button>' +
        '<div id="ncSuSay" style="margin-top:12px;font-size:.84rem;line-height:1.55;color:#c2683f"></div>' +
        '<div style="text-align:center">' +
          '<button id="ncSuHave" style="' + alt + '">' + tr('ui_su_have') + '</button><br>' +
          '<button id="ncSuSkip" style="' + alt + '">' + tr('ui_su_skip') + '</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(o);

    var user = o.querySelector('#ncSuUser'), pass = o.querySelector('#ncSuPass');
    var btn = o.querySelector('#ncSuGo'), say = o.querySelector('#ncSuSay');
    var mode = 'new';

    function done() {
      /* Signing up or signing in pays off the debt from the short visit, so
         the wall does not come back on the next page. Keyed on the username
         actually being there rather than on which button was pressed. */
      try {
        if (localStorage.getItem('nc_username')) {
          localStorage.removeItem('nc_signup_due');
          localStorage.setItem('nc_use_ms', String(5 * 60 * 1000));
        }
      } catch (e) {}
      o.remove();
    }
    function tell(msg, good) { say.style.color = good ? '#34d399' : '#fb7185'; say.textContent = msg; }

    /* THE OWED ASK, after a visit that ended early — and it can be refused.
       This was a hard wall for one revision: the skip button was removed
       from the DOM so the sheet could not be got past. That was asked for
       and then asked back, which is the right call — a wall in front of
       somebody who has seen the site for four minutes mostly teaches them
       to close the tab, and a sign-up taken at knifepoint is not worth more
       than one taken later.

       So it still asks, and asks harder than the five-minute version: the
       sheet opens the moment they return rather than waiting, and the way
       out is worded as a postponement rather than a dismissal. But it IS a
       way out, and it works.

       The difference that remains between the two is what the refusal
       costs. A skip from the polite ask is remembered for good. A skip from
       this one is remembered only for the session, so the next visit asks
       again — which is the part of "they have to do it" worth keeping. */
    o.querySelector('#ncSuSkip').onclick = function () {
      try {
        if (must) {
          /* sessionStorage, not local: this lapses when the tab closes, so
             coming back tomorrow asks again. */
          sessionStorage.setItem('nc_signup_hushed', '1');
        } else {
          /* Remembered, so it is asked once rather than on every page of a
             look round — which would be the same wall in a friendlier hat. */
          localStorage.setItem('nc_signup_skipped', '1');
        }
      } catch (e) {}
      done();
    };
    if (must) {
      var sk = o.querySelector('#ncSuSkip');
      if (sk) sk.textContent = tr('ui_su_later') || 'Not right now';
      var note = document.createElement('div');
      note.style.cssText = 'margin-top:14px;font-size:.8rem;line-height:1.5;color:#a8a29e;text-align:center';
      note.textContent = tr('ui_su_must') ||
        'An account keeps your projects — on this device and any other.';
      o.querySelector('#ncSuSay').after(note);
    }

    o.querySelector('#ncSuHave').onclick = function () {
      mode = mode === 'new' ? 'in' : 'new';
      pass.setAttribute('autocomplete', mode === 'new' ? 'new-password' : 'current-password');
      btn.textContent = tr(mode === 'new' ? 'ui_su_go' : 'ui_su_in');
      o.querySelector('#ncSuHave').textContent = tr(mode === 'new' ? 'ui_su_have' : 'ui_su_new');
      o.querySelector('h2').textContent = tr(mode === 'new' ? 'ui_su_h' : 'ui_su_h2');
      tell('');
    };

    btn.onclick = async function () {
      var u = user.value.trim(), p = pass.value;
      var bad = mode === 'new'
        ? (NC_ACCOUNT.checkUsername(u) || NC_ACCOUNT.checkPassword(p, u))
        : (!u || !p ? tr('ui_su_both') : null);
      if (bad) return tell(bad);
      btn.disabled = true;
      var was = btn.textContent;
      btn.textContent = tr('ui_su_wait');
      tell(tr('ui_su_local'), true);
      try {
        await (mode === 'new' ? NC_ACCOUNT.register(u, p) : NC_ACCOUNT.login(u, p));
        if (typeof ncPull === 'function') { try { await ncPull(); } catch (e) {} }
        done();
        /* The same card as on the Profile page. "No email" means this is the only other way in. */
        if (mode === 'new') await ncMakeCode().catch(function () {});
      } catch (e) {
        var m = (e && e.message) || String(e);
        /* A worker that cannot be reached must not hold the door shut. */
        if ((e && e.unreachable) || /failed to fetch|networkerror|load failed|no community server/i.test(m)) {
          tell(tr('ui_su_off'));
          setTimeout(done, 2200);
          return;
        }
        tell(m);
      } finally {
        btn.disabled = false;
        btn.textContent = was;
      }
    };

    user.focus();
  }
  window.ncSignupGate = ncSignupGate;

  /* THE IDENTITY GATE IS GONE, AND THIS CLEARS UP AFTER IT.

     What used to be here injected guard.js into every page, which drew a
     full-screen "prove it is you" wall over the site whenever a passkey had
     been enrolled in this browser. It is deleted — guard.js, passkey.js and
     locker.js with it, and the enrolment controls on the Profile page.

     Why it goes rather than getting another fix: it locked people out of
     their own site. The device refuses a prompt for a dozen ordinary reasons
     — the dialog was dismissed, it timed out, the finger was wet, the browser
     was in a state WebAuthn does not like — and every one of them produced the
     same wall with nothing behind it. There was a "remove the lock" button,
     but it was on the Profile page, which is behind the wall. A lock whose
     only key is inside the locked room is not a lock, it is a trap, and this
     one caught the person who owns the site.

     Nothing is lost that was protecting anything: it was JavaScript in a page,
     and it said so itself. Signing in is unaffected — that is the account, on
     the server, and it never went through this.

     What is left to do is throw away what it stored. These keys are inert the
     moment nothing reads them, but "inert" is not "gone", and a handle to a
     credential is exactly the kind of leftover that should not sit in a
     browser for years after the feature that made it.

     Every page load, not once behind a flag. A flag would have meant storing a
     key of my own to remember that I had deleted somebody else's, and leaving
     anything that reappeared afterwards — a second tab mid-write, a restored
     profile, a synced browser — sitting there forever because the flag said
     the job was done. removeItem on a key that is not there costs nothing and
     writes nothing. */
  function ncForgetLock() {
    try {
      ['nc_passkeys', 'nc_locker',
       /* Older still: the face descriptor, the voiceprint and the click
          pattern, from before those were removed. Some browsers have been
          carrying them since. */
       'nc_bio_profiles', 'nc_bio_session', 'nc_click_rhythm']
        .forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
      try { sessionStorage.removeItem('nc_gate_ok'); } catch (e) {}
    } catch (e) {}
  }

  /* Each on its own. They used to be three calls on one line, so whichever
     threw first silently cancelled the ones after it — and the age gate was
     the second. */
  function ncBootChecks() {
    [ncAgeBoot, ncForgetLock].forEach(function (f) {
      try { f(); } catch (e) { try { console.warn('NovaClip start-up check failed:', e); } catch (e2) {} }
    });
  }
  document.addEventListener('DOMContentLoaded', ncBootChecks);
  if (document.readyState !== 'loading') ncBootChecks();
})();

/* ============================================================================
   THE AVATAR, ON THE FRONT PAGE
   ============================================================================
   Asked for: show the one somebody bought next to the headline. It does a
   second job that matters more — the shop lived at the bottom of a dialog
   opened by a small card at the foot of the rail, which is most of why it
   could not be bought. This is a 96px character beside the headline that says
   what it is and opens the shop when tapped.

   Built here rather than in index.html so it cannot drift from the picker it
   opens, and so the one place that knows how to draw a bought avatar is the
   only place that draws it.
   ========================================================================== */
function ncHeroAvatar() {
  const h1 = document.querySelector('.hero h1');
  if (!h1 || document.getElementById('ncheroav')) return;

  const box = document.createElement('button');
  box.id = 'ncheroav';
  box.type = 'button';
  box.style.cssText =
    'display:flex;align-items:center;gap:12px;margin:18px 0 0;padding:9px 14px 9px 9px;' +
    'border-radius:16px;cursor:pointer;background:var(--nc-card,rgba(255,255,255,0.05));' +
    'border:1px solid var(--nc-line2,rgba(255,255,255,0.14));color:inherit;font:inherit;' +
    'text-align:left;animation:fadeSlide 1s 1s both;' +
    /* The hero is a stretch flex column, so a plain block button grew to the
       full width of the page and read as a banner rather than as a card. */
    'align-self:flex-start;width:fit-content;max-width:min(100%,330px)';
  document.body.appendChild(box);        /* so fonts/vars resolve before measuring */
  h1.insertAdjacentElement('afterend', box);

  function paintHero() {
    const raw = (typeof ncAvatarRaw === 'function') ? ncAvatarRaw() : '';
    const row = (typeof ncAvatarShopRow === 'function') ? ncAvatarShopRow(raw) : null;
    box.innerHTML = '';
    const face = document.createElement('div');
    face.style.cssText = 'width:62px;height:62px;flex:0 0 auto;display:grid;place-items:center';
    if (row && window.NC_AV3D) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 62;
      cv.style.cssText = 'width:62px;height:62px;display:block';
      face.appendChild(cv);
      /* it turns, because a still 3D character looks like a sticker */
      if (box.__stop) box.__stop();
      box.__stop = NC_AV3D.spin(cv, raw, 0.012);
    } else if (raw && raw.indexOf('data:') === 0) {
      face.innerHTML = '<img src="' + raw + '" alt="" style="width:54px;height:54px;border-radius:50%;object-fit:cover">';
    } else {
      face.style.fontSize = '36px';
      face.textContent = raw || '\u2B50';
    }
    const words = document.createElement('div');
    words.innerHTML =
      '<div style="font-weight:700;font-size:0.92rem">' + ncEscape(tr('ui_av_yours')) +
      (row ? ' <span style="color:#FFD36E;letter-spacing:1px">' + '\u2605'.repeat(row.s) + '</span>' : '') +
      '</div><div style="font-size:0.76rem;opacity:.7">' + ncEscape(tr('ui_av_tap')) + '</div>';
    box.append(face, words);
  }

  /* ----------------------------------------------------------------------
     THE COLLECTION, IN THE ARTWORK
     ----------------------------------------------------------------------
     Asked for directly: show the ones that have been bought out in the hero,
     among the floating marks on the right, rather than only as the single
     62px one in the card. It is the right place for them — a collection is
     worth something because other people see it, and the art layer is the only
     part of that page with room.

     They go in .ytfloat, which is the hero's own floating layer: inset 0,
     pointer-events none, behind the text. Positions are picked off the same
     grid the YouTube marks use so the two sets read as one composition.

     Nothing goes left of 64%: the headline reaches about 855px at this width
     and the first version put a character on top of the word "channel". And
     nothing is drawn at all until something has been bought. */
  function paintCollection() {
    const layer = document.querySelector('.hero .ytfloat');
    if (!layer) return;
    layer.querySelectorAll('.ncavfloat').forEach(n => {
      if (n.__stop) n.__stop();
      n.remove();
    });
    const owned = (typeof ncAvatarsOwned === 'function') ? ncAvatarsOwned() : [];
    if (!owned.length || !window.NC_AV3D) return;
    /* top%, left%, size — all clear of the headline and spread around the
       burst rather than sitting on its bright centre */
    const SPOTS = [
      [14, 66, 78], [34, 87, 66], [60, 90, 60], [76, 68, 70],
      [48, 64, 54], [88, 84, 52], [24, 78, 50], [66, 76, 46]
    ];
    owned.slice(0, SPOTS.length).forEach((id, i) => {
      const [t, l, px] = SPOTS[i];
      const d = document.createElement('div');
      d.className = 'ncavfloat';
      d.style.cssText = 'position:absolute;top:' + t + '%;left:' + l + '%;width:' + px + 'px;' +
        'height:' + px + 'px;pointer-events:none;' +
        'animation:ytdrift' + (i % 2 ? '2' : '') + ' ' + (8 + i) + 's ease-in-out infinite;' +
        'animation-delay:-' + (i * 1.7) + 's;' +
        'filter:drop-shadow(0 6px 18px rgba(0,0,0,.35))';
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      cv.style.cssText = 'width:100%;height:100%;display:block';
      d.appendChild(cv);
      layer.appendChild(d);
      /* Slow, and each at its own rate, so eight of them do not pulse in step
         like one object. */
      d.__stop = NC_AV3D.spin(cv, id, 0.004 + i * 0.0014);
    });
  }

  /* ----------------------------------------------------------------------
     THE STREAK, ON THE FRONT PAGE
     ----------------------------------------------------------------------
     Asked for: the streak shows here too, not only on Your progress. It sits
     beside the avatar card rather than inside it, because the card is about
     the character and this is about turning up — one card saying both would
     be a card about nothing.

     A link, not a button: it goes to the page that explains what fifteen
     minutes means, which is the first question the number raises.

     It is drawn even with no streak running, because "fifteen minutes today
     starts one" is the only thing that would ever start one. What it must
     never do is nag, so there is one line of it and it says what is true. */
  function paintStreak() {
    if (typeof ncStreakState !== 'function') return;
    const st = ncStreakState();
    let a = document.getElementById('ncherostk');
    if (!a) {
      a = document.createElement('a');
      a.id = 'ncherostk';
      a.href = 'progress.html';
      a.style.cssText =
        'display:inline-flex;align-items:center;gap:9px;margin:12px 0 0;padding:8px 14px;' +
        'border-radius:999px;text-decoration:none;color:inherit;font:inherit;' +
        'background:var(--nc-card,rgba(255,255,255,0.05));' +
        'border:1px solid var(--nc-line2,rgba(255,255,255,0.14));' +
        'animation:fadeSlide 1s 1.15s both;align-self:flex-start;width:fit-content;' +
        'max-width:min(100%,330px)';
      box.insertAdjacentElement('afterend', a);
    }
    const mins = Math.min(15, Math.floor(st.secs / 60));
    a.innerHTML =
      '<span style="font-size:1.15rem;filter:' + (st.n ? 'none' : 'grayscale(1) opacity(.5)') +
        '">\u{1F525}</span>' +
      '<span style="font-weight:800;font-size:1.02rem;letter-spacing:-.01em">' +
        (st.n || '') + '</span>' +
      '<span style="font-size:0.78rem;opacity:.78">' + ncEscape(st.n
        ? (st.done ? tr('ui_st_done') : tr('ui_st_today').replace('{m}', mins))
        : tr('ui_st_zero')) + '</span>';
    /* The sentence is long in several languages and this is a pill on a hero,
       so it is one line with an ellipsis and the whole of it in the tooltip
       rather than a pill that grows into three lines of small print. */
    a.title = st.n ? tr('ui_st_now').replace('{n}', st.n) + ' · ' +
      tr('ui_st_today').replace('{m}', mins) : tr('ui_st_zero');
    /* With no streak the sentence is what to do, so it is shown whole, on two lines. */
    a.lastChild.style.cssText += st.n ? ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis' : ';line-height:1.35';
  }

  box.onclick = () => { if (typeof window.ncOpenProfile === 'function') window.ncOpenProfile(); };
  const repaint = () => { paintHero(); paintCollection(); paintStreak(); };
  /* The minute count moves while the page is open — the hero is exactly where
     somebody sits for the first fifteen minutes. */
  addEventListener('nc-streak', paintStreak);
  addEventListener('nc-lang', paintStreak);
  setInterval(paintStreak, 60000);
  addEventListener('nc-avatar-3d', repaint);
  addEventListener('nc-avatar-changed', repaint);
  repaint();
}

/* ============================================================
   THE GEN Z VOCABULARY THE AI SPEAKS
   ============================================================
   This used to be one line in ai.html — eighteen words — and a second,
   differently worded line in analytics.html. Two copies of the same idea drift,
   and they had: the tutor spoke slang and the channel coach spoke a vaguer
   imitation of it. One list now, read by both.

   WHY HALF OF IT CARRIES A DEFINITION

   A model knows "no cap" and "lowkey" perfectly well. It does not reliably know
   "fanum tax", "aura farming", "clock it", "6-7" or "IJBOL" — these are recent
   enough that a confident wrong guess is the likely outcome, and slang used
   wrongly reads worse to a teenager than no slang at all. So the terms that are
   common go in a bare list, which is cheap, and the ones that are new or easy
   to misread carry a six-word gloss. The split is the whole point; glossing
   "fr" would just be paying for tokens.

   WHAT THE RULES AT THE END ARE DOING

   A good third of this vocabulary is insult vocabulary — cooked, chopped, mid,
   washed, fell off, fraud, bozo, skill issue, glazing. The words are in because
   they were asked for and because a coach that cannot say "that thumbnail is
   mid" is not speaking the language. What the rules fix is the DIRECTION: they
   are for talking about the work, never at the person using the site. The two
   appearance terms — mewing, looksmaxxing — are defined so the AI understands
   them when a teenager uses them, and are the one case it is told not to give
   advice on, because this site also sells a filter that blocks eating-disorder
   content to that child's parent.

   COST, HONESTLY: this is about 900 tokens on every AI request made in Gen Z
   mode, against roughly 45 before. The AI bill is the cost that grows with
   every free user, so it is worth knowing that is where it went.
   ------------------------------------------------------------ */
const NC_SLANG_COMMON =
  'rizz, aura, cooked, lock in, locked in, yap, yapping, mid, cringe, based, valid, ' +
  'peak, iconic, goated, clutch, carry, ate, ate that, slay, clean, elite, heat, ' +
  'massive W, W, L, bet, cap, no cap, fr, frfr, ngl, tbh, rn, ong, deadass, lowkey, ' +
  'highkey, real, facts, bro, fam, vibe, vibing, POV, FYP, GRWM, sheesh, its giving, ' +
  "hits different, that's wild, ain't no way, nah bro, I'm dead, I'm crying, " +
  "you can't make this up, touch grass, main character, side quest, lore, " +
  'soft launch, hard launch, photo dump, pack it up';

/* term = what it means, in as few words as will do. */
const NC_SLANG_GLOSS = [
  'aura farming = doing something that looks effortlessly cool, usually on purpose',
  'aura points = an imaginary score for how cool an action was; you gain or lose them',
  'chopped = badly done, or unattractive — harsh, so see the rules below',
  'tuff = impressive, stylish (not "tough")',
  'twin = a close friend, or someone exactly like you',
  'glazing = praising someone far too much',
  'yapper = someone who talks too much',
  'crashout = losing your temper or falling apart in public',
  'clock it = notice, and name, what is really going on',
  'delulu = deluded; unrealistically optimistic',
  'brainrot = low-quality content that eats your attention',
  'sigma = someone who does their own thing, usually said half-jokingly',
  'skibidi = a nonsense word from a meme series; means almost anything, always silly',
  "fanum tax = taking a bit of a friend's food",
  'NPC = someone acting on autopilot, like a background character in a game',
  'main character energy = behaving like the lead in your own story',
  'deep lore = backstory only the people who were there would know',
  'canon event = something you had to go through; it made you who you are',
  'final boss = the hardest version of a problem or a person',
  'chronically online = so online it has bent your sense of what is normal',
  'caught in 4K = caught on clear video, no arguing with it',
  'rent free = something you cannot stop thinking about',
  'ratio = getting more replies or likes than the post you replied to',
  'ratioed = beaten that way',
  'washed = past your prime',
  'fell off = got worse than you used to be',
  'fraud = badly overrated',
  'bozo = a fool',
  'skill issue = the problem is you, not the game',
  'sold = choked and lost from a winning position',
  'selling = choking right now',
  'diff = the gap in skill between two people ("skill diff")',
  'serving = looking or performing excellently',
  'built different = unusually capable',
  /* Straight apostrophes deliberately: these are the exact forms people type,
     and a curly one here means the phrase in the prompt is not quite the phrase
     anybody writes. */
  "him = the standout one (\"he's him\"); \"she's him\" is the same compliment, said of a girl",
  'dub = a win',
  'say less = understood, stop explaining',
  'iykyk = if you know, you know',
  'wdym = what do you mean',
  'bffr = be for real',
  'be so fr = be serious',
  'blud = mate — friendly, or mocking, British',
  'chat = the audience, addressed as if you were live streaming',
  'unc = "uncle"; someone acting older than they are',
  "that's crazy = flat, unimpressed acknowledgement",
  "that's crazy work = that was a bad move",
  'never beating the allegations = doing the exact thing you are accused of',
  "it's wraps = it is over",
  'bro is cooked = he is in serious trouble',
  "we're cooked = we are in serious trouble",
  'coded = fitting a style ("that edit is gaming-coded")',
  'moots = mutuals; people you follow who follow you back',
  'IJBOL = I just burst out laughing',
  '6-7 = a nonsense catchphrase from a song, said for no reason at all',
  'mewing = pressing your tongue to the roof of your mouth, said to change your jawline',
  'looksmaxxing = trying to maximise how attractive you look'
];

window.ncSlang = function () {
  return 'Talk in heavy Gen Z slang and use emojis. Draw on this vocabulary, using ' +
    'what fits — do not try to cram all of it in: ' + NC_SLANG_COMMON + '. ' +
    'These are newer or easy to get wrong, so use them only as defined here: ' +
    NC_SLANG_GLOSS.join('; ') + '. ' +
    'Rules that beat the slang every time. The advice underneath still has to be ' +
    'sharp, specific and correct — slang is the voice, never the substance. ' +
    'The blunt words (cooked, chopped, mid, washed, fell off, fraud, bozo, skill ' +
    'issue, glazing, NPC) are for talking about videos, thumbnails and ideas, and ' +
    'never about the person you are talking to — tell them a thumbnail is mid, ' +
    'never that they are. Never comment on anyone’s face, body or looks. You may ' +
    'explain what mewing and looksmaxxing mean if asked, but never give advice on ' +
    'either, and never suggest somebody needs to change how they look. ';
};

/* ============================================================
   GEN-Z / NORMAL TEXT TOGGLE
   ============================================================ */
(function () {
  const GENZ = {
    hero_line1:'run ur channel', hero_line2:'like a game fr',
    startchannel:'lock in', seerewards:'peep the Ws',
    /* Lower case throughout, because the rail sets half of these beside
       "games", "socials", "fam" and "ur profile" — "Home" and "Studio" among
       them read as a different voice in the same list. Brand names keep their
       capitals; nothing else does. */
    home:'home', studio:'studio', analytics:'stats', trends:'studio',
    editor:'editor', sniper:'games', ai:'NovaClip AI',
    studio_h:'NovaClip Studio', studio_sub:'link ur channel n scope the competition',
    analytics_h:'Stats', analytics_sub:'ur own numbers, straight from youtube — no cap',
    analytics_hint:'link ur channel to pull the stats.',
    t_analytics:'full stats', t_analytics_d:'ur own numbers, straight from youtube.',
    e_media:'Media', e_effects:'FX', e_audio:'Sound', e_memes:'Memes', e_text:'Text', e_voice:'Voice',
    e_effects_h:'fx n filters', e_memes_h:'meme search', e_text_h:'text on screen',
    e_voice_h:'AI voiceover', e_clip_h:'selected clip', e_filter:'filter', e_trans:'transition',
    e_import:'⊕ drop ur media', e_export:'export',
    language:'language',

    /* The other 68 keys. Gen Z mode covered a third of the site, so switching it
       on gave you a slang homepage and a plain everything-else — which reads as
       half-finished rather than as a mode. Every data-t key the site actually
       uses now has a line here, so the switch changes the whole thing. */
    eyebrow:'for teen creators · 13-18', scrolldown:'▼ keep scrolling',
    sec1_h1:'smart', sec1_h2:'coaching', sec2_h2:'fights',
    sec_play:'play', sec_nums:'the numbers', play_h:'grind for real Ws',
    nums_h:'built different', trend_h:'whats hot rn', trend_p:'catch the wave before it goes mid',
    final_h:"ur channel's <span class='g'>next level</span><br>starts in a tab.",
    final_p:'no downloads. no card. say less.', final_btn:'lock in',
    footer:'made for creators who are still in school',
    card_ai_d:'three tutors on call, in ur language, built for teen creators. ask, learn, level up. no yapping.',
    card_quest_d:'every W feeds one bar. the milestones are the three certificates.',
    coach1:'channel coach', coach1d:'titles, hooks n growth that actually hit',
    coach2:'space tutor',   coach2d:'turn curiosity into stuff people watch',
    coach3:'money tutor',   coach3d:'side hustles n smart moves. no yapping.',
    meta_ai:'AI tutors on call', meta_editor:'browser editor', meta_rewards:'quests & rewards',
    st_languages:'languages', st_games:'games', st_tools:'tools', st_downloads:'downloads',
    how1:'connect ur channel', how2:'do the work', how3:'get the badge',
    ticker:"<b>AI TUTORS</b> · <i>VIDEO EDITOR</i> · <b>TREND RADAR</b> · <i>GAMES</i> · <u>STATS</u> · <b>REWARDS</b> · ",
    signin:'sign in w google', ask:'ask', scan:'scan it', scanning:'locked in...',
    video:'video', thumb:'thumbnail', 
    fight:'run it!',
    ai_h:'NovaClip AI',
    quests:'quests', achievements:'achievements', history:'ur chats', recent:'recent',
    xp_progress:'progress', prog_h:'ur progress', prog_sub:'everything u earned, in one place',
    prog_skills:'skills', prog_skills_d:'what u have actually practised',
    prog_rewards_d:'the points half of each certificate. the reps are next to the prices.', prog_ach_d:'badges u earned', prog_hist_d:'ur AI chats',
    rw1_t:'basic certificate', rw1_d:'the points half. the rest is work u actually did.',
    rw2_t:'advanced certificate', rw2_d:'needs way more finished work than basic.',
    rw3_t:'master certificate', rw3_d:'earned, never bought. no glazing.',
    credits_btn:'credits', credits_note:'every model and sound, and who made it',
    e_learn:'learn', e_learn_h:'learn',
    /* ---- the bar and the rail. Short, because they are controls. ---- */
    theme:'skin', ui_skin_none:'cyber skin — none',
    vibe:'vibe', vibe_normal:'normal', vibe_genz:'gen z', asknova:'ask nova',
    nav_channel:'ur channel', nav_create:'make stuff', nav_learn:'learn',
    games:'games', socials:'socials', nav_you:'u', profile:'ur profile',
    family:'fam', pricing:'plans', categories:'categories', ccat_classic:'classic',
    ui_novacoins:'novacoins', photo:'photo',
    /* the floating window */
    nav_window:'mini window', f_win:'pop it out in a mini window',
    f_win_d:'it chills on top of this page. drag the bar, double tap the bar for half screen, − tucks it to the side.',
    f_find:'which one?', f_half:'half screen', f_shrink:'tuck it away',
    f_full:'open it properly', f_heavy:'kinda heavy', f_nohit:'nothing called that.',
    nav_community:'the community',

    /* ---- the rest of the home page ---- */
    skip:'skip to the good bit', sec_learn:'01 — learn n build',
    builtby:'© 2026 NovaClip · built by Amir K.',

    /* ---- the Studio rail ---- */
    st_back:'back to NovaClip', st_trends_h:'trend radar', st_ideas_h:'video ideas',
    st_scripts_h:'scripts', st_thumb_h:'thumbnails', publish:'AI editor',
    st_hype_h:'hype lab', st_studio_h:'studio',

    /* ---- the AI tools ---- */
    coach:'coach', director:'video director', clips:'clip finder',
    titles:'title tester', seo:'SEO',

    /* ---- history ---- */
    hist_sub:'everything u have asked a NovaClip AI — the tutors, the studio, the coder — newest first, w the answer that came back. kept on this device n nowhere else, so clearing ur browser data clears it.',
    hist_hint:'where u asked it, when, n what came back.',

    /* ---- pricing. Every claim here is the English one reworded and not one
           of them is changed: what is included, what it costs and what a
           certificate takes are the same facts in a different voice. ---- */
    plans:'plans &', certs:'certificates', currency:'currency',
    monthly:'monthly', yearly:'yearly', twomonths:'2 months free', onetime:'one-time',
    price_sub:'everything a teen needs to make videos is free, n stays free. ur parent pays for the part that looks after u — n no video ever leaves the device it was made on. first four weeks everything is unlocked, no card. a plan u buy here charges right away.',
    f1:'parent controls + PIN', f2:'see what ur kid is actually up to',
    f3:'harassment comment scanner', f4:'opens the comment on YouTube so u can report it',
    f5:'no ads anywhere — not for ur kid, not for u',
    f_shield:'blocks content on YouTube, TikTok, Insta n Twitch — nine categories, ur own allow n block lists, n a log of what it stopped',
    f_screen:'screen time day by day — n the breaks it already made them take',
    f_chats:'what they asked the AI tutors. from 16 its only how many',
    f_pin:'a 5-digit PIN checked on our server, so its ur dashboard not theirs',
    f_onecard:'one payment instead of two', f_cancel:'cancel any time — both halves stop together',
    f_nothing:'nothing ur kid makes is ever uploaded — editing happens on their own device',
    cta_family:'get the family plan',
    creator_tools:'creator tools', f6:'priority AI answers, no waiting',
    f7:'longer editor exports', f8:'extra fx n transitions', f9:'no watermark on ur exports',
    cta_upgrade:'upgrade the tools', bestvalue:'BEST VALUE',
    fam_bundle:'family bundle', f10:'family dashboard included',
    f11:'creator tools included', f12:'priority support', cta_bundle:'get the bundle',
    cert_basic:'basic certificate', f13:'entry NovaClip creator certificate',
    f14b:'earned, not bought — no glazing',
    f14:'— issues at 150 novacoins once u have exported 3 videos, run 3 trend scans n used the AI tutors',
    f15:'shareable on socials n CVs', f16:'verified badge on ur profile', cta_basic:'get basic',
    cert_adv:'advanced certificate', f17:'everything in basic',
    f14a:'— issues at 600 novacoins once u have exported 10 videos, saved 5 ideas n reviewed ur analytics',
    f18:'portfolio review by a mentor', f19:'gold verified badge', cta_adv:'get advanced',
    toptier:'TOP TIER', cert_master:'master certificate', f20:'everything in advanced',
    f14m:'— issues at 1500 novacoins once u have exported 25 videos, run 20 scans n finished 3 rounds in the games',
    f21:'featured creator showcase', f22:'priority support + 1:1 session',
    f23:'platinum verified badge', cta_master:'get master',

    /* the avatar shop */
    ui_av_shop:'avatar shop', ui_av_tospend:'{n} to spend',
    ui_av_buy:'cop {e} for {n}', ui_av_got:'{e} is urs now.',
    ui_av_short:'{n} more novacoins n its urs.',
    ui_av_free:'free for everyone', ui_av_earned:'earned', ui_av_yes:'cop it',

    /* the video background */
    ui_bv_h:'ur own vid behind the site',
    ui_bv_p:'pick a finished edit n it plays blurred n quiet behind every page. stays on this device \u2014 nothing gets uploaded, no cap.',
    ui_bv_pick:'pick a vid', ui_bv_off:'nah, take it off',
    ui_bv_none:'no vid picked yet.', ui_bv_on:'vibing behind the site \u2014 {n}.',
    ui_bv_big:'that ones {n}. cap is 60 MB so every page still loads clean.',
    ui_bv_fail:'this browser aint storing the vid.',

    /* the daily streak */
    ui_st_h:'daily streak',
    ui_st_d:'15 min on novaclip n the day counts. miss a day n ur back to one, no cap.',
    ui_st_now:'{n} day streak', ui_st_zero:'no streak rn. 15 min today starts one.',
    ui_st_today:'{m} of 15 min today', ui_st_done:'today counts. pull up tmrw to keep it.',
    ui_st_best:'personal best: {n} days', ui_st_got:'{n} days straight. lock in.',

    /* ---- NOT SLANGED, ON PURPOSE: the 37 par_* keys ----
       The parent dashboard is where somebody sets a 5-digit PIN, picks which
       of nine content categories to block, and reads what the harassment
       scanner found. It is the one screen on this site where misreading a
       label has a consequence worse than confusion, and it is explicitly the
       parent's screen — the part families pay for. The Gen Z switch is a
       teenager's choice about a teenager's product; it stops at that door.
       Also left alone: the thirteen skin names, which are product names
       ("Void Cyber", "Bloodmoon Protocol"), and "Family Dashboard". */
  };

  /* ==========================================================================
     NOVACLIP PRO
     One place that answers "has this family paid, and for what". Everything
     that is supposed to be a Pro feature asks here rather than each page
     inventing its own check — so a feature cannot end up gated on one page and
     free on another, which is exactly how a paid plan stops being trusted.

       ncPro()          the whole record, or null
       ncProHas('tools')  longer AI answers, every video rated, no watermark
       ncProHas('family') parental controls, PIN, activity overview
     ========================================================================== */
  /* ==========================================================================
     OWNER MODE — everything on, on one device, for testing
     --------------------------------------------------------------------------
     WHAT IT IS. A switch that makes ncPro() answer "yes, everything" on this
     browser and nowhere else, so the paid screens can be opened and tested
     without buying anything and without the trial running out mid-test.

     WHO DECIDES. The AI worker, which holds the passphrase as its OWNER_PASS
     secret. What is typed is sent there once and what comes back is a signed
     session that lasts thirty days; that is all this browser keeps. Nothing
     about the passphrase is in this file. There used to be a hash of it here,
     and ?nc_owner=1 on any address switched everything on for anybody.

     WHAT IT IS NOT. The gates it opens are in the browser, and the browser
     belongs to whoever is holding it. What costs money is checked again by the
     workers, against the session, on every request.

     HOW TO USE IT. Add #nc-owner to any page on the site and answer the
     prompt. ncOwnerOff() in the console turns it off again, and so does
     clearing site data. While it is on, every page carries a small marker in
     the corner — a test mode you cannot see is a test mode you forget you
     left on, and then "it works on my machine" becomes a bug report.
     ========================================================================== */
  /* A paid record, not a trial one: no `until`, so nothing expires it. */
  const OWNER_PLAN = { tools: true, family: true, bundle: true, owner: true };

  function ownerOn() { return !!ncOwnerSession(); }
  window.ncOwnerOff = function () {
    try { ['nc_owner', 'nc_owner_tok', 'nc_owner_ses'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
    const b = document.getElementById('ncOwnerBadge'); if (b) b.remove();
    return 'owner mode off — reload the page';
  };

  function ownerBadge() {
    if (!ownerOn() || document.getElementById('ncOwnerBadge') || !document.body) return;
    const b = document.createElement('div');
    b.id = 'ncOwnerBadge';
    b.textContent = 'OWNER MODE';
    b.title = 'Everything is unlocked on this device only. ncOwnerOff() to stop.';
    /* Asked once a visit. A passphrase that has been changed ends every
       session made with the old one, and this is where the browser hears it. */
    let asked = false;
    try { asked = sessionStorage.getItem('nc_owner_asked') === '1'; sessionStorage.setItem('nc_owner_asked', '1'); } catch (e) {}
    if (!asked) {
      fetch(NC_AI_WORKER + '/owner/check', { headers: { 'X-NC-Owner': ncOwnerSession() } })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.owner === false && j.set === true) { ncOwnerOff(); location.reload(); } })
        .catch(function () {});
      ncApi('/admin/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ owner: ncOwnerSession() }) })
        .then(function (r) { const n = r.messages.length + r.reports; if (n) { b.textContent = 'OWNER MODE \u00b7 ' + n + ' TO READ (#nc-inbox)'; } }).catch(function () {});
    }
    b.style.cssText = 'position:fixed;left:6px;top:6px;z-index:2147483647;pointer-events:none;' +
      'font:800 9px/1 Inter,system-ui,sans-serif;letter-spacing:.08em;padding:3px 6px;' +
      'border-radius:5px;background:rgba(255,77,106,.9);color:#fff;opacity:.75';
    document.body.appendChild(b);
  }

  async function ownerUnlock() {
    if (location.hash !== '#nc-owner') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const said = prompt('Owner mode — passphrase:');
    if (!said) return;
    let ses = '';
    try {
      const r = await fetch(NC_AI_WORKER + '/owner/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pass: said }) });
      const j = await r.json().catch(() => null) || {};
      if (j.wait) { alert('Too many wrong tries. Wait ten minutes and try once more.'); return; }
      if (j.owner === true && j.session) ses = j.session;
      else if (j.set === false) { alert('The AI worker has no OWNER_PASS secret yet, so it cannot recognise you.'); return; }
      else if (j.set === true) { alert('No. That is not the passphrase set as OWNER_PASS on the AI worker. Check for a space at the end, or a capital letter the keyboard added.'); return; }
      else { alert('The AI worker is an older version and does not know this kind of sign-in. Deploy the newest ai-worker.js first.'); return; }
    } catch (e) { alert('The AI worker could not be reached. Try again in a minute.'); return; }
    try {
      localStorage.setItem('nc_owner_ses', ses);
      ['nc_owner', 'nc_owner_tok', 'nc_trial'].forEach(function (k) { localStorage.removeItem(k); });
      const rec = JSON.parse(localStorage.getItem('nc_pro') || 'null');
      if (rec && rec.trial) localStorage.removeItem('nc_pro');   /* never a paid one */
    } catch (e) {}
    ownerBadge();
    alert('Owner mode on. Everything is unlocked on this device. ncOwnerOff() to stop.');
    location.reload();
  }

  /* MAKING AN UNLOCK LINK. Add #nc-agepass to any page, in owner mode: the
     server makes a one-time pass and the link is shown in a box to copy into
     the reply to the report. See ncAgePassUse, and THE OWNER, AND LETTING
     SOMEBODY BACK IN in leaderboard-worker.js. */
  async function ownerAgePass() {
    if (location.hash !== '#nc-agepass') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const tok = ncOwnerSession();
    if (!tok) {
      alert('Owner mode first. Open this page with #nc-owner on the end, type the passphrase, then come back to #nc-agepass.');
      return;
    }
    if (!confirm('Make a one-time unlock link? Whoever opens it is asked their age again, once. It stops working after it is used, or after 7 days.')) return;
    try {
      const out = await ncApi('/age/pass/mint', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                                  body: JSON.stringify({ owner: tok }) });
      if (!out || !out.ok || !out.pass) { alert('The server did not make a link.'); return; }
      const link = 'https://novaclip.org/?age_pass=' + out.pass;
      window.__ncLastAgePass = link;
      prompt('Copy this link into your reply. It works once and lasts ' + (out.days || 7) + ' days:', link);
    } catch (e) {
      /* The server now says why it failed (leaderboard-worker.js wraps every
         exception), so a 503 is no longer assumed to mean a missing secret:
         a Cloudflare daily limit answers 503 too, with its own words. */
      const why = e && (e.detail || (e.body && e.body.error)) ? ' (' + (e.detail || e.body.error) + ')' : '';
      alert(e && e.status === 503 && /limit/i.test(String(e.message) + why) ? 'The server hit a Cloudflare limit, usually the free plan\'s 1,000 saves a day. It resets at midnight UTC; try again after that.' + why
          : e && e.status === 503 ? 'The server has no OWNER_PASS secret yet. Add one on novaclip-server (the same phrase as on the AI worker), then try again.'
          : e && e.status === 403 ? 'The server did not recognise this device as the owner. Check OWNER_PASS on novaclip-server is the same phrase as on the AI worker.'
          : e && e.status === 404 ? 'The server does not know how to make these yet. Paste the newest leaderboard-worker.js into novaclip-server and deploy.'
          : e && e.status === 429 ? 'Too many wrong tries. Wait ten minutes.'
          : e && e.status >= 500 ? 'The server failed while making the link' + (why || '.') 
          : 'The server could not be reached. Try again in a minute.');
    }
  }

  /* NEW KEYS FOR THE ACCOUNTS WHOSE CODE WAS SHOWN. Add #nc-exposed to any page,
     in owner mode. Counts first, and changes nothing until it is told to. After
     that each of those accounts gets a new key the next time it opens the site:
     see /admin/exposed and /account/rotate in leaderboard-worker.js. */
  async function ownerExposed() {
    if (location.hash !== '#nc-exposed') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const owner = ncOwnerSession();
    if (!owner) { alert('Owner mode first. Open this page with #nc-owner on the end, type the passphrase, then come back to #nc-exposed.'); return; }
    /* A big site is read in pieces, and each answer says where to go on from. */
    const ask = async (apply) => {
      let out, cursor;
      do {
        out = await ncApi('/admin/exposed', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ owner: owner, apply: apply, cursor: cursor }) });
        cursor = out.cursor;
      } while (cursor);
      return out;
    };
    try {
      const n = (await ask(false)).accounts;
      if (!n) { alert('No account codes were found in the feeds or on friends lists. Nothing to do.'); return; }
      if (!confirm(n + (n === 1 ? ' account' : ' accounts') + ' had their code shown to other people.\n\nGive them new keys? Each one changes the next time that person opens NovaClip, and they are shown a new recovery code.')) return;
      await ask(true);
      alert('Done. The new keys go out as those people come back.');
    } catch (e) {
      alert(e && e.status === 404 ? 'The server does not know this yet. Deploy the newest leaderboard-worker.js first.'
        : e && e.status === 403 ? 'The server did not recognise you. OWNER_PASS on novaclip-server has to be the same phrase as on novaclip-ai.'
        : 'That did not work: ' + ((e && e.message) || 'try again in a minute') + '.');
    }
  }

  /* A USERNAME ON HOLD. Add #nc-name to any page, in owner mode, for somebody who
     writes that their username stopped working after the keys were changed. The
     date it was made is what there is to go on: ask them when they made it. */
  async function ownerName() {
    if (location.hash !== '#nc-name') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const owner = ncOwnerSession();
    if (!owner) { alert('Owner mode first. Open this page with #nc-owner on the end, type the passphrase, then come back to #nc-name.'); return; }
    const name = (prompt('Which username?') || '').trim();
    if (!name) return;
    const ask = (act) => ncApi('/admin/name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ owner: owner, username: name, act: act }) });
    try {
      const r = await ask('');
      const made = new Date(r.at).toLocaleString(window.NC_LOCALE);
      if (!r.held) { alert(r.username + ' is not on hold. Made or last changed: ' + made + '.'); return; }
      const what = (prompt(r.username + ' is on hold.\nMade or last changed: ' + made + '\n' + (r.others ? 'Another username on this account was confirmed.' : 'No other username on this account was confirmed.') +
        '\n\nType KEEP to let this name open the account, or REMOVE to delete the name (the account stays). Anything else changes nothing.') || '').trim().toLowerCase();
      if (what !== 'keep' && what !== 'remove') return;
      await ask(what);
      alert(what === 'keep' ? 'Done. They can sign in with it now.' : 'Done. The name is gone and opens nothing.');
    } catch (e) { alert('That did not work: ' + ((e && e.message) || 'try again in a minute') + '.'); }
  }

  /* PUTTING A PLAN BACK BY HAND. Add #nc-plan to any page, in owner mode, for
     somebody who paid and does not have it. They read you the NovaClip ID on
     their Profile page; it opens nothing. See /admin/plan. */
  async function ownerPlan() {
    if (location.hash !== '#nc-plan') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const owner = ncOwnerSession();
    if (!owner) { alert('Owner mode first. Open this page with #nc-owner on the end, type the passphrase, then come back to #nc-plan.'); return; }
    const handle = prompt('Their NovaClip ID (Profile page, looks like NC-XXXX-XXXX):');
    if (!handle) return;
    const plan = (prompt('Which plan? Type family, tools or bundle, or a certificate course: basic, advanced or master:', 'bundle') || '').trim().toLowerCase();
    const months = /^(basic|advanced|master)$/.test(plan) ? '1' : plan && prompt('For how many months? (1 to 24)', '1');
    if (!plan || !months) return;
    try {
      const r = await ncApi('/admin/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner: owner, handle: handle, plan: plan, months: months }) });
      alert('Done. ' + r.plan + ' is on that account ' + (r.until ? 'until ' + new Date(r.until).toLocaleDateString(window.NC_LOCALE) : 'for good') + '. It appears the next time they open a page.');
    } catch (e) { alert('That did not work: ' + ((e && e.message) || 'try again in a minute') + '.'); }
  }

  /* WHAT PEOPLE WROTE ON THE REPORT PAGE. Add #nc-inbox to any page in owner
     mode; the badge says how many are waiting. */
  async function ownerInbox() {
    if (location.hash !== '#nc-inbox') return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    const owner = ncOwnerSession();
    if (!owner) { alert('Owner mode first. Open this page with #nc-owner on the end, type the passphrase, then come back to #nc-inbox.'); return; }
    const ask = (x) => ncApi('/admin/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ owner: owner }, x)) });
    let got;
    try { got = await ask({}); } catch (e) { alert('The messages could not be read: ' + e.message); return; }
    const o = document.createElement('div');
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Messages');
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483100;overflow:auto;background:rgba(4,8,16,.92);color:#EAF2FF;font:15px/1.55 system-ui,sans-serif;padding:24px 16px';
    const w = document.createElement('div'); w.style.cssText = 'max-width:680px;margin:0 auto'; o.appendChild(w);
    const btn = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = fn;
      b.style.cssText = 'margin:8px 8px 0 0;min-height:40px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.3);background:transparent;color:inherit;font:inherit;cursor:pointer'; return b; };
    const say = (tag, t, css) => { const e = document.createElement(tag); e.textContent = t; if (css) e.style.cssText = css; return e; };
    (function paint() {
      w.textContent = '';
      w.appendChild(btn('Close', () => o.remove()));
      w.appendChild(say('h2', got.messages.length ? got.messages.length + ' to read' : 'Nothing to read', 'margin:16px 0 6px'));
      w.appendChild(say('p', got.reports ? got.reports + ' reports and appeals are waiting in Socials, under the moderator tools.' : 'No reports are waiting in Socials.', 'margin:0 0 12px;color:#B8C3DA'));
      got.messages.forEach((m) => {
        const c = document.createElement('div'); c.style.cssText = 'border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:14px;margin:0 0 12px;background:#11151f';
        c.appendChild(say('b', ({ age: 'Wrong age', bug: 'Something is broken', unsafe: 'Something felt unsafe', account: 'Account' }[m.about] || 'Other') + ' \u00b7 ' + new Date(m.at).toLocaleString(window.NC_LOCALE) + (m.page ? ' \u00b7 ' + m.page : '')));
        c.appendChild(say('p', m.text, 'white-space:pre-wrap;margin:8px 0;overflow-wrap:anywhere'));
        if (m.reply) { c.appendChild(say('p', 'Answer to: ' + m.reply, 'margin:0;color:#B8C3DA')); c.appendChild(btn('Answer by email', () => { location.href = 'mailto:' + encodeURIComponent(m.reply) + '?subject=' + encodeURIComponent('Your NovaClip report'); })); }
        if (m.about === 'age') c.appendChild(btn('Make an unlock link', () => { location.hash = 'nc-agepass'; }));
        c.appendChild(btn('Done, delete it', async () => { try { got = await ask({ done: m.id }); paint(); } catch (e) { alert(e.message); } }));
        w.appendChild(c);
      });
    })();
    document.body.appendChild(o);
  }

  function ownerHash() { ownerUnlock(); ownerAgePass(); ownerExposed(); ownerName(); ownerPlan(); ownerInbox(); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { ownerBadge(); ownerHash(); });
  } else { ownerBadge(); ownerHash(); }
  /* Typed onto the end of a page that is already open, the address changes
     and nothing loads — so both of these looked dead unless the page was
     reloaded afterwards. */
  try { window.addEventListener('hashchange', ownerHash); } catch (e) {}

  window.ncPro = function () {
    /* Owner mode answers before storage, so nothing that rewrites nc_pro —
       the trial expiring, a sign-out, a sync — can switch it off underneath
       a test that is halfway through. */
    if (ownerOn()) return OWNER_PLAN;
    let p;
    try { p = JSON.parse(localStorage.getItem('nc_pro') || 'null'); } catch (e) { return null; }
    if (!p) return null;
    /* ONLY WHAT THE ACCOUNT SAID. The record is a copy of the server's answer
       and is replaced on every page; one that did not come from there, or is
       older than two weeks, is not a plan. Somebody can still type a copy into
       their own browser and have it last until the next page, which is as far
       as a page on their own computer can ever be trusted. Nothing that costs
       money listens to it: the AI goes by the account. */
    if (p.from !== 'account') { if (!ncOldTrial()) return null; }
    else if (!ncKey() || !(Date.now() - (p.seen || 0) < 14 * 864e5)) return null;
    if (p.trial && p.until && Date.now() > Date.parse(p.until)) return null;
    /* A plan paid in advance with GoPay, OVO, DANA and the rest is one
       payment for one month or one year, so it carries an end date as well.
       A card plan never has `expires` and is never touched by this. */
    if (p.ends) {
      const now = Date.now(), on = (k) => p.ends[k] === 0 || p.ends[k] > now || p.trialUntil > now;
      if (!on('family') && !on('tools')) return null;
      return Object.assign({}, p, { family: on('family'), tools: on('tools') });
    }
    if (p.expires && Date.now() > Date.parse(p.expires)) return null;
    return p;
  };
  window.ncProHas = function (what) {
    const p = ncPro();
    return !!(p && p[what]);
  };

  /* ==========================================================================
     THE FREE TRIAL
     --------------------------------------------------------------------------
     FOUR WEEKS OF EVERYTHING, ONCE. It starts with the account and the server
     counts it (trialOf in leaderboard-worker.js), so it follows the person to
     their other devices and clearing a browser does not start it again.

     WHAT IT GRANTS. The same record a payer gets, plus trial:true and an end
     date, so every gate on the site that asks ncProHas() already understands
     it. It takes the watermark off exports too, because a trial that still
     brands the work is not a trial of the paid product.

     WHEN IT ENDS IT REALLY ENDS. The work people made is in their own browser
     and stays theirs; it is the paid features that stop.

     THE OLD KIND. Before 24 December 2026 the page counted it, two weeks at a
     time, up to four times. A round that was running then is allowed to
     finish (ncOldTrial), and there is no next one.
     ========================================================================== */
  const TRIAL_RULE_FROM = Date.UTC(2026, 11, 24);

  window.ncIsOwner = function () { return !!ncOwnerSession(); };
  window.ncTrial = function () {
    try { return JSON.parse(localStorage.getItem('nc_trial') || 'null'); } catch (e) { return null; }
  };
  /* A round from before the rule changed, while it is still running. */
  function ncOldTrial() {
    const t = ncTrial();
    if (!t || t.ended || t.from === 'account' || !(Date.parse(t.started) < TRIAL_RULE_FROM)) return null;
    const until = Date.parse(t.until);
    return until > Date.now() && until <= TRIAL_RULE_FROM + 14 * 864e5 ? { started: t.started, until: t.until } : null;
  }
  window.ncOldTrial = ncOldTrial;
  window.ncTrialDaysLeft = function () {
    const p = ncPro();
    if (!p || !p.trial || !p.until) return null;
    return Math.max(0, Math.ceil((Date.parse(p.until) - Date.now()) / 864e5));
  };

  /* What the server said, written down with what still needs saying about it:
     once when it starts, once when it ends. */
  function ncTrialSeen(trial) {
    const had = ncTrial() || {};
    const over = !(trial.until > Date.now());
    const rec = { started: new Date(trial.start).toISOString(), until: new Date(trial.until).toISOString(), from: 'account' };
    if (over) rec.ended = true;
    if (had.announce) rec.announce = had.announce;
    if (over && !had.ended && had.started) rec.announce = 'end';
    else if (!over && !had.started) rec.announce = 'start';
    try { localStorage.setItem('nc_trial', JSON.stringify(rec)); } catch (e) {}
    ncTrialSay();
  }

  window.ncTrialSeen = ncTrialSeen;

  /* The bar that says what just happened. Deliberately a bar and not a modal:
     nobody should have to dismiss something to use the editor, and a trial
     that interrupts the work it is meant to sell is a bad trial. */
  function ncTrialBanner(kind) {
    if (!kind || document.getElementById('nctrialbar')) return;
    const left = ncTrialDaysLeft();
    const msg = kind === 'start' ? tr('tr_start') : tr('tr_end');
    const bar = document.createElement('div');
    bar.id = 'nctrialbar';
    bar.setAttribute('role', 'status');
    /* IT DOES NOT TAKE CLICKS. A bar pinned to the bottom of the screen lands
       on whatever happens to be at the bottom of the page, and on a 360px
       phone that was the editor's "Drop media here" zone — measured, with the
       bar 175px tall and the drop zone underneath it, unclickable for twelve
       seconds. A status message must never be in the way of the thing it is
       reporting on, so the bar itself is transparent to the pointer and only
       its own controls take it back. */
    const narrow = innerWidth < 420;
    bar.style.cssText =
      'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:996;' +
      'max-width:min(680px,calc(100vw - 28px));box-sizing:border-box;pointer-events:none;' +
      'display:flex;gap:' + (narrow ? '8px' : '12px') + ';align-items:center;' +
      'padding:' + (narrow ? '9px 11px' : '12px 14px') + ';border-radius:14px;' +
      'font:600 ' + (narrow ? '0.78rem' : '0.86rem') + '/1.3 system-ui,-apple-system,sans-serif;' +
      'color:#0F172A;' +
      'background:#fff;border:1px solid ' + (kind === 'end' ? '#FECACA' : '#C7D2FE') + ';' +
      'box-shadow:0 10px 30px rgba(15,23,42,0.16);';
    const dot = document.createElement('span');
    dot.style.cssText = 'flex:0 0 auto;width:10px;height:10px;border-radius:50%;background:' +
      (kind === 'end' ? '#B91C1C' : '#4F46E5') + ';';
    const txt = document.createElement('span');
    /* Clamped, because this is a notice and not a document. At 360px the
       sentence wrapped to five lines and the bar became a 175px slab across
       the bottom fifth of a phone — measured on the editor, where it landed
       on the drop zone. Three lines is the whole message at any width the
       site supports, and the clamp is the guard rather than the plan. */
    txt.style.cssText = 'flex:1 1 auto;min-width:0;display:-webkit-box;-webkit-box-orient:vertical;' +
      '-webkit-line-clamp:3;overflow:hidden;';
    txt.textContent = msg + (kind !== 'end' && left != null
      ? ' · ' + left + ' ' + tr('tr_days') : '');
    bar.appendChild(dot);
    bar.appendChild(txt);
    if (kind === 'end') {
      const a = document.createElement('a');
      a.href = 'pricing.html';
      a.textContent = tr('tr_see');
      a.style.cssText = 'flex:0 0 auto;text-decoration:none;color:#fff;background:#4F46E5;' +
        'padding:7px 12px;border-radius:9px;font-weight:700;pointer-events:auto;';
      bar.appendChild(a);
    }
    const x = document.createElement('button');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close');
    x.textContent = '×';
    x.style.cssText = 'flex:0 0 auto;border:0;background:transparent;cursor:pointer;' +
      'font-size:20px;line-height:1;color:#64748B;padding:2px 6px;pointer-events:auto;';
    x.onclick = function () { bar.remove(); };
    bar.appendChild(x);
    document.body.appendChild(bar);

    /* AND IT GETS OUT OF THE WAY THE MOMENT SOMEBODY DOES ANYTHING. Reading
       the message is what the first seconds are for; after that the person is
       working, and a notice that outstays its welcome is the thing people
       remember about a product. Any scroll, tap or key takes it down.

       The 'end' one used to stay until it was dismissed, which on a page where
       it happened to sit over a heading meant forever. It is still the one
       with something to say, so it gets much longer than the others — but not
       the rest of the session. */
    const gone = function () { if (bar.isConnected) bar.remove(); off(); };
    const off = function () {
      ['scroll', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
        removeEventListener(ev, gone, true);
      });
    };
    setTimeout(function () {
      ['scroll', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) {
        addEventListener(ev, gone, { capture: true, passive: true });
      });
    }, 1200);          /* a moment to read it before the first move kills it */
    setTimeout(gone, kind === 'end' ? 45000 : 12000);
  }

  /* SAID WHEN IT CAN BE SEEN. The bar used to be drawn under the age question,
     on a page about to reload itself, so the one person who most needed
     telling never was. It waits for whatever is covering the page to go, and
     is only forgotten once it has been readable for a moment. */
  function ncTrialSay(tries) {
    const t = ncTrial();
    if (!t || !t.announce || !document.body || ncIsOwner()) return;
    if (!ncMayTalk() || ncCovered()) {
      if ((tries || 0) < 120) setTimeout(function () { ncTrialSay((tries || 0) + 1); }, 2000);
      return;
    }
    if (document.getElementById('nctrialbar')) return;
    ncTrialBanner(t.announce);
    setTimeout(function () {
      if (ncCovered()) return;
      try {
        const cur = ncTrial();
        if (!cur || !cur.announce) return;
        delete cur.announce;
        localStorage.setItem('nc_trial', JSON.stringify(cur));
      } catch (e) {}
    }, 2500);
  }
  /* Is something standing over the whole page? */
  function ncCovered() {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const c = getComputedStyle(n), r = n.getBoundingClientRect();
      if (c.position === 'fixed' && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) return true;
    }
    return false;
  }
  window.ncTrialBoot = function () { ncTrialSay(); };

  /* The badge. A plan you cannot see is a plan people forget they are paying
     for, so Pro says so on every page — and on the pages where it changes what
     you get, the feature says which plan unlocked it. */
  window.ncBuildProBadge = function () {
    const p = ncPro();
    if (!p || document.getElementById('ncprobadge')) return;
    const b = document.createElement('a');
    b.id = 'ncprobadge';
    b.href = 'pro.html';
    /* A trial says so, and says how long is left. A badge that reads PRO on a
       trial is the reason people are surprised when it stops. */
    const left = ncTrialDaysLeft();
    b.textContent = p.trial && left != null ? 'TRIAL · ' + left + 'd' : 'PRO';
    b.title = p.trial
      ? 'NovaClip free trial — ' + (left == null ? '' : left + ' days left')
      /* Named the plans somebody actually bought. "NovaClip Pro" has not been
         a product since the plans became the Family Dashboard, the Teen Tools
         and the Bundle, and it was being printed right next to their names. */
      : 'Your plan: ' + (p.plans || []).join(', ');
    b.style.cssText = 'position:fixed;top:14px;right:var(--nc-badge-res,96px);z-index:995;' +
      /* one line, and tighter on a phone: it wrapped to two lines there and hung below the bar */
      'white-space:nowrap;' + (window.innerWidth <= 480 ? 'top:6px;display:inline-flex;align-items:center;box-sizing:border-box;height:40px;min-height:0;letter-spacing:.5px;padding:0 10px;font-size:.6875rem;max-width:calc(100vw - 200px);overflow:hidden;' : '') +
      'padding:5px 12px;border-radius:20px;' +
      'font:800 0.7rem/1 system-ui,sans-serif;letter-spacing:2px;text-decoration:none;color:#04121a;' +
      'background:linear-gradient(90deg,#B6FF3C,#00F0FF);box-shadow:0 4px 16px rgba(0,240,255,0.3);';
    document.body.appendChild(b);
  };

  window.ncGenZ = function () { return localStorage.getItem('nc_genz') === '1'; };

  window.ncApplyGenZ = function () {
    if (!ncGenZ()) return;                       // normal mode: leave translations alone
    const lang = localStorage.getItem('nc_lang') || 'en';
    if (lang !== 'en') return;                   // slang only makes sense in English
    document.querySelectorAll('[data-t]').forEach(el => {
      const k = el.getAttribute('data-t');
      const v = GENZ[k];
      if (!v) return;
      /* WRITE ONLY WHAT CHANGED: assigning textContent replaces the element's
         children, which is a childList mutation, which wakes the observer,
         which calls this again. Unguarded that is a loop turning over several
         times a second forever — and a visible one, because rebuilding the
         headline restarts the entrance animation on its two coloured words.

         For plain text, ask the element what it SAYS rather than trusting a
         stamp. A stamp only records that this pass wrote something once; it
         cannot know that trends.html then re-rendered its own rail over the
         top, which is exactly what was happening — the stamp said "video
         ideas", the rail said "Video Ideas", and the stamp blocked the repair.
         Comparing the live text is both exact and self-healing, and writing the
         same value is skipped, so it still cannot loop.

         Markup keeps the stamp, because the browser normalises innerHTML on the
         way back out (class='n' returns as class="n") so it never compares
         equal, and that is a loop rather than a repair. */
      const markup = /<[a-z][\s\S]*>/i.test(v);
      if (markup ? el.__ncZ === v : el.textContent === v) return;
      /* Some strings carry markup — the headline has a coloured span, the ticker
         has bold and italics. textContent would print "<span class='g'>" on the
         page as text, so anything with a tag in it goes in as HTML. Same rule
         the translator already uses, for the same reason. */
      if (/<[a-z][\s\S]*>/i.test(v)) el.innerHTML = v; else el.textContent = v;
      el.__ncZ = v;
    });

    /* THE HALF OF THE SITE THAT HAS NO KEY.
       The table above can only reach an element carrying data-t, and 195 keys
       is not the whole interface — the editor's panels, the analytics tiles and
       the games are plain markup with no key on them at all. That is why Gen Z
       mode could look complete on the home page and stop at the Studio door.

       i18n-ui.js already indexes those labels by their exact English wording,
       for the translator. Giving an entry a `genz` value lets the same row
       serve both: the translator reads the language columns, this reads that
       one. Only the entries where the slang is genuinely different carry it —
       "Score" and "Upload" are the same word in both voices, and a row that
       just lower-cases a word is not worth the bytes. */
    const X = window.NC_PHRASES;
    if (!X) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const par = n.parentNode;
      if (!par || par.nodeName === 'SCRIPT' || par.nodeName === 'STYLE' || par.nodeName === 'OPTION') continue;
      const raw = n.nodeValue || '';
      const key = raw.trim();
      if (!key || key.length > 120) continue;
      const row = X[key];
      if (row && row.genz) n.nodeValue = raw.replace(key, row.genz);
    }
  };

  window.ncSetGenZ = function (on) {
    localStorage.setItem('nc_genz', on ? '1' : '0');
    location.reload();
  };

  // toggle switch, injected into every sidebar
  window.ncBuildGenZToggle = function () {
    if (document.getElementById('genzwrap')) return;
    /* THE BAR MAY NOT BE BUILT YET, AND THAT IS A RACE, NOT AN ABSENCE.
       This runs from its own DOMContentLoaded handler and ncBuildBar() runs
       from another one — on the editor this one won, found no .themewrap, and
       used to answer by creating the floating corner button. That is WHY there
       was a globe in the corner of the editor and not on most other pages.

       Removing the fallback without removing the race just moved the fault:
       the Vibe toggle stopped appearing at all. So it waits for the bar
       instead, briefly and with an end to it — a page genuinely without a bar
       is an embedded frame, and the host already has the control. */
    let wrap = document.querySelector('.themewrap');
    if (!wrap) {
      if (window.NC_EMBED) return;
      var tries = 0;
      (function later() {
        if (document.querySelector('.themewrap')) return window.ncBuildGenZToggle();
        if (++tries < 40) setTimeout(later, 50);       // two seconds, then give up
      })();
      return;
    }
    const on = ncGenZ();
    const d = document.createElement('div');
    d.id = 'genzwrap';
    d.style.cssText = 'margin-bottom:14px;';
    d.innerHTML =
      '<label data-t="vibe" style="display:block;font-size:0.78rem;opacity:0.6;margin-bottom:6px;">' + tr('vibe') + '</label>' +
      /* The track and the unselected half read from the palette rather than
         from three literals. They were rgba(255,255,255,...) on a white-ish
         bar and #7E8AA6 text at 1.78:1 in light mode — the half you are being
         asked to click was the half you could not read. The fallbacks are the
         values that were here, so dark mode is unchanged to the pixel; light
         mode gets --nc-dim #59637A, which is 5.9:1. */
      '<div id="genzToggle" style="display:flex;background:var(--nc-card,rgba(255,255,255,0.05));border:1px solid var(--nc-line2,rgba(255,255,255,0.15));border-radius:10px;overflow:hidden;cursor:pointer;font-size:0.8rem;font-weight:700;">' +
      '<div data-v="0" data-t="vibe_normal" style="flex:1;text-align:center;padding:8px 4px;transition:.2s;' + (!on ? 'background:linear-gradient(90deg,var(--nc-cyan,#00F0FF),var(--nc-blue,#4CC9F0));color:#04121a;' : 'color:var(--nc-dim,#7E8AA6);') + '">' + tr('vibe_normal') + '</div>' +
      '<div data-v="1" data-t="vibe_genz" style="flex:1;text-align:center;padding:8px 4px;transition:.2s;' + (on ? 'background:linear-gradient(90deg,var(--nc-mag,#F72585),var(--nc-violet2,#7209B7));color:#fff;' : 'color:var(--nc-dim,#7E8AA6);') + '">' + tr('vibe_genz') + '</div>' +
      '</div>';
    wrap.insertBefore(d, wrap.firstChild);
    d.querySelectorAll('[data-v]').forEach(b => {
      b.onclick = () => ncSetGenZ(b.dataset.v === '1');
    });
  };

  /* The trial runs before the badge, so the badge can show the days left on
     the very first page view rather than on the second. */
  /* A FEW PASSES, NOT ONE.
     One pass at 60ms assumes every label on the page exists by then, and on
     trends.html it does not: that page renders its own Studio rail from its own
     list, after nova.js has been and gone, so the rail came back in English
     while the tile beside it stayed in slang. The MutationObserver catches most
     of that, but not a page that writes its labels in a way it does not see.

     Re-running is free — the pass compares what each element says before
     writing, so a settled page produces no writes and therefore no mutations.
     Four passes over three seconds, then it stops: a fixed, bounded cost, and
     the same shape as the retry ncBuildGenZToggle already uses for the bar. */
  function ncGenZSettle() {
    [60, 400, 1200, 3000].forEach(ms => setTimeout(() => {
      try { ncApplyGenZ(); } catch (e) {}
    }, ms));
  }
  function boot() { ncTrialBoot(); ncBuildGenZToggle(); ncBuildProBadge(); ncGenZSettle();
    try { ncHeroAvatar(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

/* ============================================================================
   INSTALLING NOVACLIP — the service worker registration
   ============================================================================
   Here rather than in a <script> tag because all 24 pages already load
   nova.js, so this is the one place that covers the whole site. Adding the
   snippet to every page by hand would be 24 chances to get one wrong.

   Registered after `load` deliberately: registration competes for the network
   with whatever the page is still fetching, and on the editor that is a large
   bundle. Nothing here changes what the page does — a worker that fails to
   register leaves the site exactly as it was.

   The guards matter. file:// has no service worker support and throws;
   http:// on anything except localhost is refused by the browser, so a
   preview server over plain HTTP would log an error on every page for no
   reason. novaclip.org is HTTPS, which is where this actually runs.
   ============================================================================ */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var secure = location.protocol === 'https:' ||
               location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!secure) return;

  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).then(function (reg) {
      watchForUpdate(reg);
      /* A worker can already be waiting from a previous visit — updatefound
         will not fire for that one, so it has to be checked directly. */
      if (reg.waiting) takeOver(reg.waiting);
      reg.addEventListener('updatefound', function () { watchForUpdate(reg); });
      /* Ask the server whether there is a newer worker. Without this a tab
         that stays open for days never finds out. */
      setInterval(function () { reg.update().catch(function () {}); }, 60 * 60 * 1000);
      askVersion();
    }).catch(function (e) {
      /* Not fatal and not worth a dialog: the site works without it. */
      if (window.console && console.warn) console.warn('NovaClip: service worker not registered —', e && e.message);
    });
  });

  /* --------------------------------------------------------------------------
     TAKING A NEW VERSION, WHICH THE SITE PREVIOUSLY NEVER DID
     --------------------------------------------------------------------------
     sw.js does not call skipWaiting, for a good reason it states itself: a new
     worker swapping assets under a page that is mid-edit can break it. But
     registration was fire-and-forget, so nothing ever asked the waiting worker
     to take over — and a browser only retires the old one when EVERY tab of
     the site is closed. In practice that is never. Weeks of deploys sat in
     'waiting' while people were served the old files, which is exactly what a
     site looking unchanged after a push feels like.

     So: pages with nothing to lose swap and reload themselves. The editor and
     the photo tool can have work open, so they ask instead — the same handover,
     at a moment the reader picks.
     -------------------------------------------------------------------------- */
  /* --------------------------------------------------------------------------
     THE DOUBLE LOAD ON ARRIVAL — reported as "a double refresh lag when I
     enter", and it was this line.
     --------------------------------------------------------------------------
     sw.js calls clients.claim() when it activates. On a FIRST visit there is
     no worker controlling the page, so that claim changes the controller from
     nothing to the new worker — and this handler could not tell that apart
     from a new version replacing an old one, so it reloaded. Every first
     visit to the site paid for a second full page load, immediately, for no
     benefit whatsoever: the files it reloaded were the files it already had.

     It is worst on a phone, which is the other half of the report. iOS evicts
     a service worker registration after about a week of not visiting, so for
     anyone who drops in now and then EVERY visit is a first visit, and every
     visit double-loads — on the connection least able to afford it.

     Reading it before the claim is the whole trick. By the time
     controllerchange fires, navigator.serviceWorker.controller is already the
     new worker, so asking then always says yes. This is captured while the
     page is being evaluated, when it still holds whatever controlled this
     navigation: empty on a first visit, the old worker on a repeat one.

     A genuine update still reloads. That is the case this was built for and
     it is unchanged — it is only "there was nothing here before" that stops.
     -------------------------------------------------------------------------- */
  var hadController = !!navigator.serviceWorker.controller;
  var reloading = false, asked = false;      /* asked: the person pressed Reload */
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    /* THE FIRST CLAIM IS NOT A SWAP — and it is remembered, which the first
       version of this fix got wrong. A flag merely read as false forever
       would also have swallowed a REAL update arriving later on that same
       first-visit page: somebody who arrives, leaves the tab open, and is
       still there when a deploy lands would have gone on being served the old
       worker's files with nothing to tell them. Caught by asking the test
       what happens when a new worker takes over a page that was uncontrolled
       when it loaded — it answered "nothing", which is not the deal.
       So: skip this one, and from here on the page has a controller like any
       other, and the next change really is a new version. */
    if (!hadController) { hadController = true; return; }
    askVersion();
    if (asked && !reloading) { reloading = true; location.reload(); return; }
    /* A PAGE OPENED A MOMENT AGO ALREADY HAS THE NEW FILES. The worker asks the
       network first for every page and script, so reloading it fetched the same
       thing twice, and anybody typing at that moment lost what they had. Only a
       tab that has been open a while is behind, and it waits until nobody is
       looking at it. */
    if (reloading || performance.now() < 5 * 60000) return;
    var swap = function () {
      if (reloading || document.visibilityState !== 'hidden' || risky()) return;
      reloading = true;
      location.reload();
    };
    document.addEventListener('visibilitychange', swap);
    swap();
  });

  /* What this first page used, for the worker that was not there to see it. */
  function keepThis() {
    navigator.serviceWorker.ready.then(function (reg) {
      if (!reg.active) return;
      var seen = {}, paths = [location.pathname];
      /* The language in use goes first: the worker takes eighty paths and no more. */
      try { if (ncLangs[lang()] === 2 && lang() !== 'en') { var lp = new URL(ncLangBase + lang() + '.js').pathname; seen[lp] = 1; paths.push(lp); } } catch (x) {}
      performance.getEntriesByType('resource').forEach(function (e) {
        try {
          var u = new URL(e.name);
          if (u.origin === location.origin && !u.search && !seen[u.pathname]) { seen[u.pathname] = 1; paths.push(u.pathname); }
        } catch (x) {}
      });
      reg.active.postMessage({ type: 'KEEP', paths: paths });
    }).catch(function () {});
  }
  if (!hadController) window.addEventListener('load', function () { setTimeout(keepThis, 4000); });

  /* WHICH PAGES HAVE SOMETHING TO LOSE — ASKED, NOT ASSUMED.

     This used to answer "the editor and the photo tool, always", which is the
     safe reading of a page that can hold work and the wrong one most of the
     time: the editor is opened empty far more often than it is left with a cut
     in it. An empty editor has nothing to lose, so it sat behind a pill
     waiting for permission to update, and anybody who did not notice the pill
     kept being served last week's files — which looks exactly like a change
     that was pushed and never arrived. It is the reason the per-panel help
     went on answering about "the editor" days after it stopped doing that.

     So the editor is asked. Clips on the timeline means work; an empty project
     means swap now. If the store cannot be read at all, the cautious answer
     stands. */
  function risky() {
    /* A page of this site in a frame on this one has its own answer. */
    var fr = document.querySelectorAll('iframe');
    for (var f = 0; f < fr.length; f++) { try { if (fr[f].contentWindow.ncRisky && fr[f].contentWindow.ncRisky()) return true; } catch (e) {} }
    var here = ncPagePath().split('/').pop();        /* "/editor" is editor.html too */
    if (window.NC_UNSAVED) return true;              // any page may declare itself busy
    /* A game in its frame, or a sentence somebody has begun. */
    if (/^(game|typing|aim|flap|reaction)\.html$/.test(here)) return true;
    var boxes = document.querySelectorAll('textarea,input[type=text],input:not([type]),[contenteditable=true]');
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.isContentEditable ? b.textContent.trim() : b.value && b.value !== b.defaultValue) return true;
    }
    if (here === 'editor.html') {
      try {
        var st = window.__ncStore && window.__ncStore.getState();
        if (st && Array.isArray(st.clips)) return st.clips.length > 0;
      } catch (e) {}
      return true;
    }
    /* The photo tool has no equivalent question to ask yet, so it still asks
       the reader. An open image is exactly the thing not to swap under. */
    return here === 'photo.html';
  }

  window.ncRisky = risky;

  function takeOver(worker) {
    if (!worker) return;
    if (!navigator.serviceWorker.controller) return; // first ever visit: nothing to replace
    if (performance.now() < 5 * 60000 || !risky()) { worker.postMessage({ type: 'SKIP_WAITING' }); return; }
    offerReload(worker);
  }

  function watchForUpdate(reg) {
    var w = reg.installing || reg.waiting;
    if (!w) return;
    if (w.state === 'installed') return takeOver(w);
    w.addEventListener('statechange', function () {
      if (w.state === 'installed') takeOver(w);
    });
  }

  /* A quiet pill, not a modal. It never steals focus and never reloads on its
     own, because the pages that show it are the ones holding work. */
  /* WHICH BUILD IS ON SCREEN.
     Three separate "it is still not fixed" reports turned out to be
     screenshots of a build from before the fix, and neither side could tell
     from looking. The cache name in sw.js is the only honest answer to that
     question — it is the thing that decides which files are being served —
     so the page asks the worker for it and prints it small and out of the
     way, where a screenshot catches it without anybody having to open a
     console.

     It says the CACHE, not a number in a file: a version baked into the page
     would describe the page you fetched, and the whole problem is the page
     you got from the cache instead. */
  function showBuild(cache) {
    window.NC_BUILD = cache || '';
    if (!cache) return;
    /* THE EDITOR ONLY. window.NC_BUILD is set everywhere, because it costs
       nothing and answers the question from a console on any page — but the
       visible marker belongs where the confusion happens. A version number
       in the corner of the home page is clutter on a page nobody is
       debugging. */
    var here = (location.pathname.split('/').pop() || '').toLowerCase();
    if (here !== 'editor.html') return;
    try {
      var id = 'ncbuild';
      var el = document.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.style.cssText = 'position:fixed;left:6px;bottom:4px;z-index:2147483000;' +
          'font:500 9px/1 ui-monospace,SFMono-Regular,Menlo,monospace;' +
          'color:rgba(140,150,173,.55);pointer-events:none;user-select:none;' +
          'letter-spacing:.04em';
        document.body.appendChild(el);
      }
      el.textContent = String(cache).replace(/^novaclip-/, '');
    } catch (e) {}
  }

  function askVersion() {
    try {
      var c = navigator.serviceWorker.controller;
      if (!c) return;                       /* first visit: nothing serving yet */
      navigator.serviceWorker.addEventListener('message', function (e) {
        if (e.data && e.data.type === 'VERSION') showBuild(e.data.cache);
      });
      c.postMessage({ type: 'VERSION' });
    } catch (e) {}
  }

  function offerReload(worker) {
    if (document.getElementById('ncupdate')) return;
    var box = document.createElement('div');
    box.id = 'ncupdate';
    /* TOP WHEN EMBEDDED, bottom otherwise. The Studio runs this editor inside
       an iframe, and position:fixed in an iframe is fixed to the IFRAME's
       viewport — so a pill at the bottom lands below the panel the iframe
       sits in and is never seen. That is why update offers went unanswered
       in the Studio and a stale build kept being reported as unfixed. The
       top of the iframe is always on screen, because that is where the panel
       starts. */
    var embedded = false;
    try { embedded = window.top !== window; } catch (e) { embedded = true; }
    box.style.cssText = 'position:fixed;left:50%;' + (embedded ? 'top:12px;' : 'bottom:18px;') +
      'transform:translateX(-50%);z-index:99999;' +
      'display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px;border-radius:999px;' +
      'background:#12172a;color:#EAF2FF;border:1px solid rgba(167,139,250,.45);' +
      'box-shadow:0 16px 40px rgba(0,0,0,.5);font:600 13px/1.3 "Segoe UI",system-ui,sans-serif;' +
      'max-width:calc(100vw - 24px)';
    var msg = document.createElement('span');
    /* Why somebody would press it, and the reassurance that stops them not
       pressing it. The editor saves every eight seconds, so "reload" costs
       nothing — and a pill that does not say so gets dismissed forever. */
    /* True in the Editor only. Elsewhere this shows because something was typed. */
    msg.textContent = ncPagePath().split('/').pop() === 'editor.html' ? 'A new version of NovaClip is ready. Your project is saved.'
      : 'A new version is ready. Copy or save what you are working on first, then reload.';
    var go = document.createElement('button');
    go.type = 'button';
    go.textContent = 'Reload';
    go.style.cssText = 'min-height:36px;padding:0 14px;border-radius:999px;cursor:pointer;border:0;' +
      'background:linear-gradient(90deg,#7C5CFF,#00E5FF);color:#04121a;font-weight:800;font-size:13px;line-height:1;font-family:inherit';
    go.onclick = function () { asked = true; worker.postMessage({ type: 'SKIP_WAITING' }); };
    var no = document.createElement('button');
    no.type = 'button';
    no.setAttribute('aria-label', 'Not now');
    no.textContent = '\u00d7';
    no.style.cssText = 'min-height:36px;min-width:36px;border-radius:999px;cursor:pointer;' +
      'border:1px solid rgba(255,255,255,.18);background:transparent;color:inherit;font-size:16px';
    no.onclick = function () { box.remove(); };
    box.append(msg, go, no);
    document.body.appendChild(box);
  }
})();


/* ============================================================================
   DRAFTS — what is typed survives a tab that a phone with little memory drops
   ============================================================================
   A box says data-keep="name". What is in it is kept as nc_draft_<name> for
   this tab, two hours at most, and put back when the page opens with the box
   empty. data-keep-days="7" keeps it on the device too, for long texts, and
   only for somebody who is signed in: it carries the mark of that account, is
   shown to nobody else, and is put aside with the rest of their things when
   they sign out. Never on a password, a PIN, a code or the parent's page. */
(function () {
  const NAME = 'nc_draft_';
  const boxes = function () { return document.querySelectorAll('[data-keep]'); };
  const whose = function () { try { return localStorage.getItem('nc_data_of') || ''; } catch (e) { return ''; } };
  function keep(b) {
    const k = NAME + b.dataset.keep, v = b.value, days = +b.dataset.keepDays || 0;
    try {
      if (!v.trim()) { sessionStorage.removeItem(k); localStorage.removeItem(k); return; }
      const it = JSON.stringify({ v: v, of: whose(), at: Date.now() });
      sessionStorage.setItem(k, it);
      if (days && whose()) localStorage.setItem(k, it);
    } catch (e) { /* a full or closed storage: the text is still in the box */ }
  }
  function kept(store, k, ms) {
    try {
      const d = JSON.parse(store.getItem(k) || 'null');
      if (!d) return '';
      if (d.of === whose() && Date.now() - d.at < ms) return String(d.v || '');
      store.removeItem(k);
    } catch (e) {}
    return '';
  }
  function putBack() {
    boxes().forEach(function (b) {
      if (b.value) return;
      const k = NAME + b.dataset.keep, days = +b.dataset.keepDays || 0;
      const v = kept(sessionStorage, k, 72e5) || (days && whose() ? kept(localStorage, k, days * 864e5) : '');
      if (!v) return;
      b.value = v;
      b.dispatchEvent(new Event('input', { bubbles: true }));     /* counters, and what hangs on them */
    });
  }
  const wait = {};
  document.addEventListener('input', function (e) {
    const b = e.target;
    if (!b || !b.dataset || !b.dataset.keep) return;
    clearTimeout(wait[b.dataset.keep]);
    wait[b.dataset.keep] = setTimeout(function () { keep(b); }, 400);
  });
  /* The last chance before the tab is dropped, and the way out for text that
     the page itself put in a box or took away. */
  let off = false;
  const all = function () { if (!off) boxes().forEach(keep); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) all(); });
  addEventListener('pagehide', all);
  /* After sending: ncDraftDone('post'). Without a name, at sign-out: every one. */
  window.ncDraftDone = function (name) {
    try {
      if (name) { clearTimeout(wait[name]); sessionStorage.removeItem(NAME + name); localStorage.removeItem(NAME + name); return; }
      off = true;
      /* and what was typed in the last moment does not go down as the next person's */
      Object.keys(wait).forEach(function (n) { clearTimeout(wait[n]); });
      Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf(NAME) === 0) sessionStorage.removeItem(k); });
    } catch (e) {}
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', putBack); else putBack();
})();

/* ============================================================================
   PAIRED PAGES — one rail entry, two tabs
   ============================================================================
   Studio and Analytics look at the same channel; Editor and Photo work on the
   same footage. Four rail entries for two jobs made the rail longer without
   making anything easier to find, so each pair is one entry now and this puts
   the other half back within one press.

   Rendered here rather than in each page for the usual reason: four pages, one
   strip, and editor.html is a compiled bundle that should not be reopened to
   add a link.

   ============================================================================ */
const NC_PAIRS = [
  /* Studio and Analytics used to be two pages with a tab strip between them.
     They are one page now, so the strip is gone with them — a tab bar with one
     tab is furniture. Editor and Photo are still two pages and still need it. */
  { tabs: [['editor.html', 'Editor', 'editor'],
           ['photo.html', 'Photo', 'photo']] }
];

function ncPairTabs() {
  /* NOT INSIDE A FRAME. Embedded in Studio, this floated the Editor/Photo
     switch over the editor's own Simple/Complex toggle — two controls in the
     same 40px of the tool's title bar — and its Photo tab pointed at the full
     photo.html, rail and all, inside a frame the size of a panel. The host
     page has a rail; a second one drawn on top of the tool is not navigation.
     Photo is its own entry in the site rail now, so nothing is lost. */
  if (NC_EMBED) return;
  const here = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const pair = NC_PAIRS.find(p => p.tabs.some(t => t[0].split('#')[0] === here));
  if (!pair || document.getElementById('ncpairtabs')) return;

  const wrap = document.createElement('div');
  wrap.id = 'ncpairtabs';
  wrap.setAttribute('role', 'tablist');

  wrap.innerHTML = pair.tabs.map(([href, label, key]) => {
    /* A tab that is a section of a page counts as current only when that anchor is open. */
    const anchor = href.includes('#') ? href.split('#')[1] : '';
    const on = href.split('#')[0] === here &&
               (!anchor || location.hash === '#' + anchor);
    /* data-t="editor" / "photo", not "pair_editor" / "pair_photo". The pair_
       prefix invented two keys that were never added to the table, so this
       strip has been in English in every language since it was written — the
       table has had `editor` and `photo` in twenty languages the whole time,
       which is what the rail beside it uses. */
    return '<a href="' + href + '" data-t="' + key + '"' +
           ' class="ncpt' + (on ? ' on' : '') + '"' + (on ? ' aria-current="page"' : '') + '>' +
           label + '</a>';
  }).join('');

  const css = document.createElement('style');
  css.textContent =
    '#ncpairtabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 18px;padding:5px;' +
      'background:var(--nc-bg2,rgba(255,255,255,.04));border:1px solid var(--nc-line,rgba(255,255,255,.1));' +
      'border-radius:14px;width:max-content;max-width:100%}' +
    '#ncpairtabs .ncpt{padding:9px 16px;border-radius:10px;text-decoration:none;font:700 .86rem/1 system-ui;' +
      'color:var(--nc-dim,#8c96ad);white-space:nowrap;min-height:38px;display:flex;align-items:center}' +
    '#ncpairtabs .ncpt:hover{color:var(--nc-text,#EAF2FF)}' +
    '#ncpairtabs .ncpt.on{background:var(--nc-cyan,#00F0FF);color:#04121a}' +
    'html[data-theme="light"] #ncpairtabs .ncpt.on{color:#fff}' +
    /* editor.html has no content column to sit inside, so there it floats. */
    '#ncpairtabs.float{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:99991;' +
      'background:var(--nc-bg,#0a0d16);box-shadow:0 6px 22px rgba(0,0,0,.45)}' +
    /* On a desktop the bar has a wide empty middle for the floating pair to
       sit in. On a phone the bar is a settings button and a coins badge with
       32px between them, so `top:10px` put the Editor/Photo switch straight
       on top of both — and on editor.html the project button lands there too,
       three fixed things in the same 52px strip. Below the bar instead, on a
       row of their own, with the body making room for it so the row is not
       covering the first thing on the page in turn. */
    /* ...ON A PHONE HELD UPRIGHT. Sideways the same phone is 667 or 740 wide
       and 375 tall, still under 760, and a 56px row for two tabs is a
       seventh of the screen: the editor's picture started at y=204 of 375.
       There is room for the switch in the bar itself at that width, beside
       the wordmark, so short-and-wide docks it there like a desktop does and
       the row is kept for portrait. `body:has(> …)` and not `body:has(…)`:
       docked, the switch is still inside body, and the loose form went on
       reserving the row after the thing it was for had left it. */
    '@media (max-width:760px) and (min-height:521px), (max-width:560px){' +
      '#ncpairtabs.float{top:calc(' + NC_BAR_H + 'px + 6px);left:8px;transform:none;' +
        'max-width:calc(100vw - 16px)}' +
      'body:has(> #ncpairtabs.float){padding-top:' + (NC_BAR_H + 56) + 'px}}' +
    '@media (min-width:561px) and (max-width:760px) and (max-height:520px){' +
      '#ncbar > #ncpairtabs.float{position:static;transform:none !important;margin:0 auto 0 0;flex:none;' +
        'flex-wrap:nowrap;padding:3px;gap:4px;box-shadow:none;border-radius:12px;max-width:none}' +
      '#ncbar > #ncpairtabs.float .ncpt{padding:6px 11px;min-height:30px;font-size:.8rem;border-radius:9px}' +
      '#ncbar:has(> #ncpairtabs.float) #ncbarbrand{margin-right:0}}' +
    /* IN THE BAR, AS ONE OF ITS CONTROLS, RATHER THAN FLOATING OVER THEM.
       "The bar has a wide empty middle" stopped being true: the language
       picker sits in that middle, and a fixed switch pinned at left:50% was
       drawn straight on top of it — measured covering 25px of the picker at
       1280 and 153px at 1024, at every desktop width but one. Between 761
       and 900 the editor moved it down instead, onto its own toolbar, over
       Play. A thing in the bar's flow cannot land on its neighbours, so
       above phone width that is where it lives; the row below the bar is
       still the phone arrangement. */
    '@media (min-width:761px){' +
      '#ncbar > #ncpairtabs.float{position:static;transform:none !important;margin:0;flex:none;' +
        'flex-wrap:nowrap;padding:3px;gap:4px;box-shadow:none;border-radius:12px;max-width:none}' +
      '#ncbar > #ncpairtabs.float .ncpt{padding:6px 11px;min-height:30px;font-size:.8rem;border-radius:9px}}';
  document.head.appendChild(css);

  const host = document.querySelector('.main') || document.querySelector('.shell');
  if (host) host.insertBefore(wrap, host.firstChild);
  else {
    wrap.classList.add('float');
    document.body.appendChild(wrap);
    /* Which parent it has is the whole difference between the two
       arrangements, so it is decided by the same 760 the stylesheet uses and
       decided again when the window crosses it. In the bar it goes straight
       after the menu and settings buttons, ahead of the theme strip, which is
       the part of the bar that gives way when things stop fitting. */
    var dock = function () {
      var bar = document.getElementById('ncbar');
      var wide = !window.matchMedia || !matchMedia('(max-width:760px) and (min-height:521px), (max-width:560px)').matches;
      if (bar && wide) {
        if (wrap.parentElement !== bar) {
          var after = bar.querySelector('#ncgear') || bar.querySelector('#ncrail') || bar.querySelector('#ncbarbrand');
          bar.insertBefore(wrap, after ? after.nextSibling : bar.firstChild);
        }
      } else if (wrap.parentElement !== document.body) document.body.appendChild(wrap);
    };
    dock();
    try {
      var mq = matchMedia('(max-width:760px) and (min-height:521px), (max-width:560px)');
      if (mq.addEventListener) mq.addEventListener('change', dock); else if (mq.addListener) mq.addListener(dock);
    } catch (e) {}
    /* The bar is built by a different handler and may not exist yet. */
    if (!document.getElementById('ncbar')) { setTimeout(dock, 60); setTimeout(dock, 400); setTimeout(dock, 1500); }
  }
}

/* ============================================================================
   GETTING OUT OF THE WAY OF A DIALOG
   ============================================================================
   The floating chrome this file adds — the Editor/Photo tabs at z-index 99991
   and the Nova pill at 99995 — sits above everything a page can reasonably
   give a modal. The editor's Project settings dialog is z-index 50, so both
   were drawn on top of it: the tabs across its title and the pill over its
   top-right corner.

   Raising the dialog is not possible from here, and lowering the pill would
   put it under things it is meant to float over the rest of the time. So they
   stand down while a dialog is open, and come back when it closes.

   "A dialog is open" is deliberately narrow: a fixed element that covers most
   of the viewport, or one that says aria-modal. A dropdown or a toast covers
   neither test and does not make the chrome vanish.
   ============================================================================ */
function ncModalWatch() {
  if (!document.body) return;

  function anyModal() {
    var nodes = document.querySelectorAll('[aria-modal="true"], [role="dialog"], .fixed');
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
      if (n.getAttribute('aria-modal') === 'true') return true;
      if (cs.position !== 'fixed') continue;
      var b = n.getBoundingClientRect();
      /* most of the screen, both ways — a top bar is wide but not tall, a
         side panel is tall but not wide, and neither should count. */
      if (b.width >= innerWidth * 0.8 && b.height >= innerHeight * 0.8) return true;
    }
    return false;
  }

  var on = false;
  function check() {
    var now = anyModal();
    if (now === on) return;
    on = now;
    document.body.classList.toggle('nc-modal-open', on);
  }

  if (!document.getElementById('ncmodalcss')) {
    var st = document.createElement('style');
    st.id = 'ncmodalcss';
    st.textContent =
      'body.nc-modal-open #ncpairtabs.float,' +
      'body.nc-modal-open .nca{opacity:0;pointer-events:none;transition:opacity .15s}';
    document.head.appendChild(st);
  }

  check();

  /* Throttled, NOT debounced. The first version cleared the pending timer on
     every mutation — and the editor mutates continuously while a timeline is
     on screen, so the check was pushed back a few milliseconds at a time and
     never ran once. A debounce only settles if the noise stops, and here it
     never stops. This runs at most once every 120ms and always runs. */
  var pending = 0;
  new MutationObserver(function () {
    if (pending) return;
    pending = setTimeout(function () { pending = 0; check(); }, 120);
  }).observe(document.body, { childList: true, subtree: true, attributes: true,
                              attributeFilter: ['class', 'style', 'aria-modal', 'hidden'] });
  addEventListener('resize', check, { passive: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ncPairTabs);
else ncPairTabs();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ncModalWatch);
else ncModalWatch();


/* ============================================================================
   THE COOKIE QUESTION, ASKED ONCE
   ============================================================================
   NOTHING FROM GOOGLE IS LOADED UNTIL SOMEBODY SAYS YES, and nobody is asked
   before the age question has an answer. Every page used to load Google's
   script in its head with measuring set to "denied" — which still tells Google
   the address of whoever opened the page, on the privacy page too, while this
   banner was promising that nothing happened until yes.

   HOW IT IS WRITTEN

   Two buttons of equal weight. The dark pattern in this corner of the web is a
   bright "Accept all" beside a grey "Manage preferences" that takes four more
   presses to say no — on a site whose users are 13 to 18, that is not a thing
   to copy. "No thanks" is the same size, the same shape, and one press.

   It says what it is for in one sentence, in the words a fifteen-year-old
   would use, and links to the page that explains the rest.

   Not shown on report.html or privacy.html: somebody arriving to report a
   problem or to read what is collected should not have to clear a banner
   first, and the answer is remembered from wherever it is given.
   ============================================================================ */
const NC_CONSENT_KEY = 'nc_consent';

function ncConsent() {
  try { return localStorage.getItem(NC_CONSENT_KEY); } catch (e) { return null; }
}

function ncSetConsent(answer) {
  try { localStorage.setItem(NC_CONSENT_KEY, answer); } catch (e) {}
  if (answer === 'yes') ncAnalytics();
  else { try { window['ga-disable-' + NC_GA] = true; } catch (e) {} }
  const el = document.getElementById('nccookie');
  if (el) el.remove();
}
window.ncSetConsent = ncSetConsent;

/* The one place Analytics is loaded from. Pages call window.gtag('event', …)
   only if it exists, so before a yes those calls do nothing. Never the query
   string: a payment's session id was going to Google inside it. Never on a
   local copy or a test. */
const NC_GA = 'G-QN1QE08F2K';
function ncAnalytics() {
  if (window.gtag || NC_EMBED || ncConsent() !== 'yes' || !ncMayTalk()) return;
  if (!/(^|\.)novaclip\.org$/.test(location.hostname)) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
  gtag('js', new Date());
  let from = '';
  try { const u = new URL(document.referrer); from = u.origin + (u.origin === location.origin ? u.pathname : '/'); } catch (e) {}
  gtag('config', NC_GA, { allow_google_signals: false, allow_ad_personalization_signals: false,
    page_location: location.origin + location.pathname, page_referrer: from });
  const s = document.createElement('script');
  s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + NC_GA;
  document.head.appendChild(s);
}
window.ncAnalytics = ncAnalytics;
ncAnalytics();
window.ncConsent = ncConsent;

let ncCookieTimer = null;
function ncCookieWait() {
  if (ncCookieTimer) return;
  ncCookieTimer = setInterval(function () {
    if (!ncMayTalk() || document.getElementById('ncAgeGate')) return;
    clearInterval(ncCookieTimer); ncCookieTimer = null;
    ncCookieBanner();
  }, 700);
}
/* THE QUESTION, IN EVERY LANGUAGE OF THE SITE: question, link, yes, no. A yes to
   a question somebody could not read is not a yes. Written here and not looked
   up, so that it is never the English one for want of a file that has not
   arrived. A new language needs its own line here. */
const NC_ASK = {
  en: ["Can we count which pages get visited? It is one tool, Google Analytics, and it never sees your name, your account code or anything you type. Nothing is counted until you say yes.", "What it records", "Yes, that is fine", "No thanks"],
  id: ["Boleh kami menghitung halaman mana yang dikunjungi? Alatnya satu, Google Analytics, dan alat itu tidak pernah melihat namamu, kode akunmu, atau apa pun yang kamu ketik. Tidak ada yang dihitung sampai kamu menjawab ya.", "Apa yang dicatat", "Ya, boleh", "Tidak, terima kasih"],
  pt: ["Podemos contar que páginas são visitadas? É uma só ferramenta, o Google Analytics, e nunca vê o teu nome, o código da tua conta nem nada do que escreves. Nada é contado até dizeres que sim.", "O que regista", "Sim, tudo bem", "Não, obrigado"],
  zh: ["我们可以统计哪些页面被访问吗？只有一个工具，即 Google Analytics，它看不到你的姓名、账号代码或你输入的任何内容。在你同意之前，不会统计任何东西。", "它记录什么", "可以，没问题", "不用了"],
  hi: ["क्या हम गिन सकते हैं कि कौन से पेज देखे जाते हैं? साधन एक ही है, Google Analytics, और उसे आपका नाम, आपका अकाउंट कोड या आपका लिखा कुछ भी नहीं दिखता। जब तक आप हाँ नहीं कहते, कुछ नहीं गिना जाता।", "यह क्या दर्ज करता है", "हाँ, ठीक है", "नहीं, धन्यवाद"],
  es: ["¿Podemos contar qué páginas se visitan? Es una sola herramienta, Google Analytics, y nunca ve tu nombre, el código de tu cuenta ni nada de lo que escribes. No se cuenta nada hasta que digas que sí.", "Qué registra", "Sí, de acuerdo", "No, gracias"],
  ar: ["هل يمكننا إحصاء الصفحات التي تتم زيارتها؟ إنها أداة واحدة هي Google Analytics، وهي لا ترى اسمك ولا رمز حسابك ولا أي شيء تكتبه. لا يُحصى أي شيء حتى توافق.", "ما الذي تسجله", "نعم، لا بأس", "لا، شكرًا"],
  fr: ["Pouvons-nous compter les pages visitées ? C'est un seul outil, Google Analytics, et il ne voit jamais ton nom, le code de ton compte ni ce que tu écris. Rien n'est compté tant que tu n'as pas dit oui.", "Ce qu'il enregistre", "Oui, d'accord", "Non merci"],
  bn: ["কোন পেজগুলো দেখা হয় তা কি আমরা গুনতে পারি? টুল একটাই, Google Analytics, আর সেটা কখনো তোমার নাম, তোমার অ্যাকাউন্ট কোড বা তুমি যা লেখো তা দেখে না। তুমি হ্যাঁ না বলা পর্যন্ত কিছুই গোনা হয় না।", "এটি কী নথিভুক্ত করে", "হ্যাঁ, ঠিক আছে", "না, ধন্যবাদ"],
  ru: ["Можно нам считать, какие страницы посещают? Это один инструмент, Google Analytics, и он никогда не видит твоё имя, код аккаунта и то, что ты печатаешь. Ничего не считается, пока ты не ответишь «да».", "Что он записывает", "Да, хорошо", "Нет, спасибо"],
  ur: ["کیا ہم گن سکتے ہیں کہ کون سے صفحات دیکھے جاتے ہیں؟ ٹول ایک ہی ہے، Google Analytics، اور وہ کبھی آپ کا نام، آپ کا اکاؤنٹ کوڈ یا آپ کی لکھی کوئی چیز نہیں دیکھتا۔ جب تک آپ ہاں نہ کہیں، کچھ نہیں گنا جاتا۔", "یہ کیا ریکارڈ کرتا ہے", "ہاں، ٹھیک ہے", "نہیں، شکریہ"],
  de: ["Dürfen wir zählen, welche Seiten besucht werden? Es ist ein einziges Werkzeug, Google Analytics, und es sieht nie deinen Namen, deinen Kontocode oder etwas, das du tippst. Gezählt wird nichts, bis du Ja sagst.", "Was es aufzeichnet", "Ja, ist in Ordnung", "Nein, danke"],
  ja: ["どのページが見られたかを数えてもいいですか？使うのは Google Analytics だけで、あなたの名前、アカウントコード、入力した内容を見ることはありません。「はい」と答えるまで何も数えません。", "記録する内容", "はい、かまいません", "いいえ、結構です"],
  tr: ["Hangi sayfaların ziyaret edildiğini sayabilir miyiz? Tek bir araç var, Google Analytics, ve adını, hesap kodunu ya da yazdığın hiçbir şeyi görmez. Sen evet demeden hiçbir şey sayılmaz.", "Neyi kaydediyor", "Evet, olur", "Hayır, teşekkürler"],
  ko: ["어떤 페이지가 방문되는지 세어도 될까요? 도구는 Google Analytics 하나이고, 이름이나 계정 코드, 입력한 내용은 전혀 보지 않습니다. 동의하기 전에는 아무것도 세지 않습니다.", "무엇을 기록하나요", "네, 괜찮아요", "괜찮습니다"],
  fa: ["می‌توانیم بشماریم کدام صفحه‌ها دیده می‌شوند؟ فقط یک ابزار است، Google Analytics، و هرگز نام تو، کد حسابت یا چیزی را که می‌نویسی نمی‌بیند. تا وقتی بله نگویی چیزی شمرده نمی‌شود.", "چه چیزی را ثبت می‌کند", "بله، اشکالی ندارد", "نه، ممنون"],
  uk: ["Можна нам рахувати, які сторінки відвідують? Це один інструмент, Google Analytics, і він ніколи не бачить твоє ім'я, код акаунта чи те, що ти вводиш. Нічого не рахується, доки ти не скажеш «так».", "Що він записує", "Так, гаразд", "Ні, дякую"],
  it: ["Possiamo contare quali pagine vengono visitate? È un solo strumento, Google Analytics, e non vede mai il tuo nome, il codice del tuo account o quello che scrivi. Non si conta nulla finché non dici di sì.", "Che cosa registra", "Sì, va bene", "No, grazie"],
  pl: ["Czy możemy liczyć, które strony są odwiedzane? To jedno narzędzie, Google Analytics, i nigdy nie widzi twojego imienia, kodu konta ani tego, co piszesz. Nic nie jest liczone, dopóki się nie zgodzisz.", "Co zapisuje", "Tak, w porządku", "Nie, dziękuję"],
  vi: ["Chúng tôi có thể đếm những trang nào được truy cập không? Chỉ có một công cụ, Google Analytics, và nó không bao giờ thấy tên, mã tài khoản hay bất cứ điều gì bạn gõ. Không có gì được đếm cho đến khi bạn đồng ý.", "Nó ghi lại những gì", "Được, không sao", "Không, cảm ơn"]
};
function ncCookieBanner() {
  if (NC_EMBED) return;                       // inside a tab host, the host asks
  if (ncConsent()) return;                    // already answered, on any page
  /* One question at a time, and this one second. */
  if (!ncMayTalk()) { ncCookieWait(); return; }
  if (document.getElementById('nccookie')) return;
  const here = (location.pathname.split('/').pop() || '').toLowerCase();
  /* terms.html too: it is one of the two pages people print, and a cookie
     banner across the bottom of a document somebody is trying to read — or
     save as a PDF — is the wrong thing in the wrong place. */
  /* The Indonesian copies of the two documents count as the documents. */
  if (/^(report|privacy|terms|privacy-id|privacy-pt|terms-id|offline)\.html$/.test(here)) return;

  const css = document.createElement('style');
  css.textContent =
    '#nccookie{position:fixed;left:12px;right:12px;bottom:12px;z-index:99992;max-width:560px;' +
      'margin:0 auto;padding:16px 18px;border-radius:18px;' +
      'background:var(--nc-bg2,#11151f);color:var(--nc-text,#EAF2FF);' +
      'border:1px solid var(--nc-line2,rgba(255,255,255,.18));' +
      'box-shadow:0 14px 40px rgba(0,0,0,.5);font:15px/1.55 system-ui,"Segoe UI",sans-serif}' +
    '#nccookie p{margin:0 0 12px}' +
    '#nccookie a{color:var(--nc-cyan,#00F0FF)}' +
    '#nccookie .ncbtns{display:flex;gap:10px;flex-wrap:wrap}' +
    /* Equal weight on purpose — see the note above. */
    '#nccookie button{flex:1 1 130px;min-height:44px;padding:11px 18px;border-radius:12px;' +
      'font:700 15px system-ui;cursor:pointer;border:1px solid var(--nc-line2,rgba(255,255,255,.2))}' +
    '#nccookie .yes{background:var(--nc-cyan,#00F0FF);color:#04121a;border-color:transparent}' +
    '#nccookie .no{background:transparent;color:var(--nc-text,#EAF2FF)}';
  document.head.appendChild(css);

  const box = document.createElement('div');
  box.id = 'nccookie';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Cookies');
  /* ASKED IN THE LANGUAGE OF THE PAGE: see NC_ASK. */
  const l = NC_ASK[lang()] ? lang() : 'en', ask = NC_ASK[l];
  box.innerHTML =
    '<p>' + ask[0] + ' <a href="/privacy' + (l === 'id' || l === 'pt' ? '-' + l : '') + '.html">' + ask[1] + '</a></p>' +
    '<div class="ncbtns">' +
      '<button type="button" class="yes" id="nccookieyes">' + ask[2] + '</button>' +
      '<button type="button" class="no" id="nccookieno">' + ask[3] + '</button>' +
    '</div>';
  document.body.appendChild(box);
  document.getElementById('nccookieyes').addEventListener('click', () => ncSetConsent('yes'));
  document.getElementById('nccookieno').addEventListener('click', () => ncSetConsent('no'));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ncCookieBanner);
else ncCookieBanner();

/* ============================================================
   COMING BACK TO WHERE YOU WERE

   Reported like this: read a long page, press the link back to the site, and
   land at the very top of the home page rather than at the row of cards the
   link was in — "make it go to where they clicked the button not at the start
   of the page, and make it for all the pages possible".

   The browser does this for its own Back button and cannot do it for anything
   else, because a link is a brand-new navigation to a page it has no scroll
   position for. Every "back to the site" link on this site is an ordinary
   link. So the position is kept here.

   WHAT IS KEPT AND FOR HOW LONG. One entry per path in sessionStorage, which
   is per tab and dies with the tab — a position from yesterday's reading is
   not something anybody asked to come back to, and a shared computer should
   not hand the next person a map of where the last one had got to. It is only
   a number of pixels, but it is a number of pixels about somebody's reading.

   WHEN IT IS *NOT* RESTORED, which is most of the rules:
     - a URL with a #hash, because that is an explicit instruction about where
       to land and it outranks a remembered one;
     - a page opened with nothing saved for it, i.e. the first visit in this
       tab — a fresh arrival belongs at the top;
     - a saved position of 0, which is the top anyway;
     - a position past the bottom of the page as it is now, since the page may
       be shorter than it was;
     - the moment the reader scrolls, touches or presses a key themselves. A
       restore that fights the person doing the scrolling is worse than no
       restore, and this fires late enough to matter.

   WHY IT FIRES MORE THAN ONCE. The height of these pages is not settled at
   DOMContentLoaded: nova.js adds a bar and a rail, fonts swap, the category
   scene paints. Scrolling to 900px before the content is 900px tall does
   nothing at all. So it tries on ready, again on load, and a few times over
   the second after that, stopping early the moment it lands or the reader
   takes over.
   ============================================================ */
(function ncScrollMemory() {
  var KEY = 'nc_scroll_at';
  var path = location.pathname || '/';

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function write(map) {
    try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {}
  }
  function y() {
    return window.pageYOffset || document.documentElement.scrollTop || 0;
  }

  /* Saved on the way out rather than on every scroll: pagehide is the one
     event that fires for a link click, a Back press, a tab close and a phone
     switching apps alike, and writing storage on scroll would be a write per
     frame. */
  function remember() {
    var map = read();
    var at = y();
    if (at > 20) map[path] = at; else delete map[path];
    /* A cap, so a long session in one tab does not grow this without limit.
       Oldest out first — the keys go in in visit order. */
    var keys = Object.keys(map);
    while (keys.length > 40) delete map[keys.shift()];
    write(map);
  }
  window.addEventListener('pagehide', remember);
  /* Safari used not to fire pagehide on a same-tab link; visibilitychange
     covers that and costs nothing where pagehide already worked. */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') remember();
  });

  if (location.hash) return;
  var want = read()[path];
  if (!want || want < 40) return;

  var stop = false;
  function theyTookOver() { stop = true; }
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (e) {
    window.addEventListener(e, theyTookOver, { passive: true, once: true });
  });

  function tryIt() {
    if (stop) return true;
    var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (max < want - 4) return false;          /* page is not tall enough yet */
    window.scrollTo(0, want);
    return Math.abs(y() - want) < 4;
  }

  var tries = 0;
  function attempt() {
    if (tryIt() || ++tries > 12) return;
    setTimeout(attempt, 90);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attempt);
  else attempt();
  window.addEventListener('load', function () { tries = 0; attempt(); });
})();

/* ============================================================================
   THE FLOATING WINDOW, ON EVERY PAGE — nc-float.js
   ============================================================================
   Asked for as "every tab including ai and studio tabs", and this file is the
   only thing already on every one of them. Thirty-four <script> tags for one
   sidecar is thirty-four places to forget it the next time a page is added;
   one fetch from here cannot be forgotten.

   It is the arrangement account.js already uses further up — "not on most
   pages, fetched once here rather than added to twenty-nine script tags for
   a sheet most visits never see" — with one difference: this one is wanted on
   every visit, because the launcher it installs is a rail row rather than
   something a particular flow asks for.

   AFTER load, NOT with it. nc-float.js only has to exist by the time somebody
   reaches for the rail, and loading it alongside the page would put a request
   in front of the first paint on all thirty-four. It also waits for the rail
   itself, which nova.js has not finished building at DOMContentLoaded.

   float=1 is nc-float.js's own loop guard — a page already inside a floating
   window gets no launcher, so there is nothing for it to do there and no
   reason to fetch it. Its own first line checks the same thing; this check is
   here so the request is never made at all.
   ============================================================================ */
/* ============================================================================
   CARRYING A PICTURE BETWEEN THE TWO EDITORS — nc-handoff.js
   ============================================================================
   Only two pages can do anything with it — the Photo tool, which sends, and
   the video editor, which receives — so unlike the mini window this is not
   fetched everywhere. The test is the pathname, which also catches the two
   inside Studio: its Photo and Editor panels are iframes of these same two
   URLs with ?embed=1 on them, and a query string does not change a path.

   NO float=1 GUARD HERE, and that is the point. The Photo tool inside a mini
   window is precisely where this is worth having: the window sits over the
   editor, and the picture is dragged from one to the other.
   ============================================================================ */
(function () {
  if (!/\/(photo|editor)\.html$/.test(ncPagePath())) return;
  function go() {
    if (window.NC_HANDOFF || document.querySelector('script[data-nc-handoff]')) return;
    var s = document.createElement('script');
    s.src = 'nc-handoff.js';
    s.defer = true;
    s.setAttribute('data-nc-handoff', '1');
    s.onerror = function () {};
    (document.head || document.documentElement).appendChild(s);
  }
  if (document.readyState === 'complete') setTimeout(go, 0);
  else window.addEventListener('load', function () { setTimeout(go, 0); });
})();

(function () {
  if (/[?&]float=1/.test(location.search)) return;
  function go() {
    if (window.NC_FLOAT || document.querySelector('script[data-nc-float]')) return;
    var s = document.createElement('script');
    s.src = 'nc-float.js';
    s.defer = true;
    s.setAttribute('data-nc-float', '1');
    /* No launcher rather than a broken page: every other sidecar here is
       loaded the same way, and none of them is load-bearing. */
    s.onerror = function () {};
    (document.head || document.documentElement).appendChild(s);
  }
  if (document.readyState === 'complete') setTimeout(go, 0);
  else window.addEventListener('load', function () { setTimeout(go, 0); });
})();

/* ============================================================================
   TIME USED — so the home page can stop introducing itself
   ============================================================================
   Asked for: "after they use novaclip for at least 30 min make the new here
   start here sign disappear". (The line under the headline that said what the
   site is was deleted outright in the same change, for everyone.)

   One number, nc_used_ms: time with a NovaClip tab actually on screen, on
   this device, on any page. Counted in 15 second steps while the tab is
   visible; a tab in the background counts nothing, and a laptop that slept
   for an hour counts one step, not an hour. It stops counting at thirty
   minutes — past that the number has no use and is not kept growing.

   It is not sent anywhere and not synced: a new device is a new start. The
   home page reads it before first paint (index.html, top of <head>) and hides
   .hero-new with one CSS rule. Nothing changes mid-visit: the
   sign does not vanish from under somebody reading it, it is simply not there
   the next time the page loads. privacy.html lists the number.
   ========================================================================== */
(function () {
  var KEY = 'nc_used_ms', DONE = 30 * 60 * 1000, TICK = 15000;
  function read() { try { return Math.max(0, +localStorage.getItem(KEY) || 0); } catch (e) { return DONE; } }
  if (read() >= DONE) { document.documentElement.setAttribute('data-nc-regular', '1'); return; }
  var last = Date.now();
  var iv = setInterval(function () {
    var now = Date.now(), gap = now - last; last = now;
    if (document.visibilityState !== 'visible') return;
    if (gap > TICK * 2 || gap < 0) gap = TICK;
    var total = read() + gap;
    try { localStorage.setItem(KEY, String(Math.min(DONE, total))); } catch (e) { clearInterval(iv); return; }
    if (total >= DONE) clearInterval(iv);
  }, TICK);
  window.ncUsedMs = read;
})();
