/* ============================================================================
   TREND SPOTTER — MAKING THE RAIL DO THE WORK, IN PLACE
   ============================================================================
   trends.html is a bundled React app with its own sidebar and its own hash
   router, and four of the six things in that sidebar went nowhere: Scripts,
   Thumbnails, Editor and Publish each opened a placeholder with a badge
   reading STAGED.

   The first version of this file pointed those rail items at the pages that
   already do the job — Scripts at ai.html, Thumbnails at publish.html, Studio
   at analytics.html. That fixed "the feature does not exist" and introduced a
   worse problem: every one of them left this app entirely and landed on a
   full site page with the main sidebar. Clicking Studio inside the Studio
   threw you out of it.

   So the ones that CAN work here now work here. Video Ideas, Scripts,
   Thumbnails and Studio render as panels inside this app's own content area,
   beside its rail, and the hash never leaves #/. Nothing navigates.

   AN EARLIER NOTE IN THIS FILE WAS WRONG ABOUT VIDEO IDEAS

   It said #/ideas was "not a placeholder, it is a real screen inside this
   app", and left it alone on that basis. It is not. The screen reads "Idea
   generation lives inside Trend Spotter" over a single button that sends you
   back to the trends list — a signpost pointing at the room you are standing
   in. It is a panel now like the rest.

   HOW A PANEL SURVIVES REACT

   The shell is  .nc-app > .nc-sidebar + main.nc-main > .nc-page  and React
   owns .nc-page. A panel injected INTO .nc-page would be wiped on the next
   render. So the panel is appended to main.nc-main as a SIBLING of .nc-page,
   and the two are shown and hidden against each other. React re-renders its
   own subtree as much as it likes and never touches this one.

   HYPE LAB IS THE REAL PAGE, IN A FRAME

   It is a full tool — file picker, frame decoding, canvas preview, recorder —
   and rebuilding it here would be a second copy that drifts from the first.
   So it is not rebuilt: the panel holds hype.html?embed=1 in an iframe, which
   is the same thing game.html already does with the four games. One page, one
   copy of the code, and it stops being somewhere you get sent instead of
   somewhere you go.

   nova.js already understands ?embed=1 and skips the rail, the top bar and the
   points badge; hype.html hides its own .sidebar markup on the same flag.

   The Studio panel is a snapshot rather than the whole dashboard, and it says
   so: the charts on analytics.html need a YouTube OAuth grant and the
   Analytics API, which belong to that page. What can honestly be shown from
   what this device already knows is shown, and the rest is one button away.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_TRENDS_NAV) return;

  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* THE WORDS IN THIS FILE COME FROM nova.js's TABLE.
     Every string a panel draws carries a data-t as well, so the language pass
     — which re-runs whenever the DOM grows, which is the only reason a panel
     built on a click ever gets translated — keeps them right afterwards. This
     is what fills them in the first time.

     Guarded because this file can be parsed before nova.js has defined tr, and
     a panel that throws while building is a blank screen where a tool should
     be. When that happens the element is still stamped with its data-t, so the
     pass fills it in a moment later. */
  function tr(k) {
    try { return (typeof window.tr === 'function' && window.tr(k)) || ''; }
    catch (e) { return ''; }
  }

  /* SOMETHING TO TAKE AWAY, not something to read.
     Every panel here ended at text on a page with a Copy button beside it,
     which is a draft you lose the moment you navigate. These three are what
     turn an answer into a thing: a file on the disk, an entry in a list that
     is still there tomorrow, and a hand-off into the tool that uses it. */
  function download(name, text, mime) {
    try {
      var b = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      var u = URL.createObjectURL(b);
      var a = document.createElement('a');
      a.href = u; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      return true;
    } catch (e) { return false; }
  }

  /* THE SHORTLIST, WHICH DID NOT EXIST.
     nc_ideas is in nova.js's list of keys to wipe on a reset, and `idea_save`
     is a certificate task worth 5 towards Advanced and 15 towards Master — but
     nothing on the site had ever written either. A task nobody can complete is
     the exact fault the old biometrics row had. Saving an idea does both now,
     and pays the points, so the row on the certificate list is reachable. */
  var IDEAS_KEY = 'nc_ideas';
  function savedIdeas() {
    try { return JSON.parse(localStorage.getItem(IDEAS_KEY) || '[]') || []; }
    catch (e) { return []; }
  }
  function saveIdea(it) {
    var all = savedIdeas();
    /* Same title twice is the same idea. Saving it again should feel like
       nothing happened, not like it worked. */
    if (all.some(function (x) { return x.title === it.title; })) return false;
    all.unshift({ title: it.title || '', hook: it.hook || '', shape: it.shape || '',
                  at: Date.now() });
    try { localStorage.setItem(IDEAS_KEY, JSON.stringify(all.slice(0, 60))); }
    catch (e) { return false; }
    try { if (typeof window.logSkill === 'function') window.logSkill('idea_save'); } catch (e) {}
    try { if (typeof window.addPts === 'function') window.addPts(3); } catch (e) {}
    return true;
  }
  function dropIdea(title) {
    var all = savedIdeas().filter(function (x) { return x.title !== title; });
    try { localStorage.setItem(IDEAS_KEY, JSON.stringify(all)); } catch (e) {}
  }

  /* WHAT SOMEBODY TYPED STAYS TYPED.
     Opening another row redraws the panel, and everything in its boxes went
     with it: a script, its topic, and an AI answer that had used up a request.
     Each box is now written down on this device as it changes and put back
     when its panel opens, until Clear is pressed. `kept` is the same thing in
     memory, for a browser that has no room or no storage. */
  var DRAFTS = 'nc_studio_drafts', kept = {};
  function drafts() {
    try { var d = JSON.parse(localStorage.getItem(DRAFTS) || '{}'); if (d && typeof d === 'object') return Object.assign({}, d, kept); }
    catch (e) {}
    return Object.assign({}, kept);
  }
  function putDraft(name, vals) {
    var all = drafts();
    if (vals) all[name] = Object.assign({}, all[name], vals); else delete all[name];
    delete kept[name];
    try { localStorage.setItem(DRAFTS, JSON.stringify(all)); }
    catch (e) { if (vals) kept[name] = all[name]; }
  }
  function clearButton(cls, press) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls;
    b.setAttribute('data-t', 'st_clear'); b.textContent = tr('st_clear') || 'Clear';
    b.addEventListener('click', press);
    return b;
  }
  /* `ids` are the boxes of panel `name`; the Clear button goes at the end of
     `row`. Answers whether there was anything to put back. */
  function keepBoxes(box, name, ids, row, cleared, cls) {
    var els = ids.map(function (id) { return $('#' + id, box); }), was = drafts()[name];
    var plain = els.map(function (el) { return el.value; });
    function save() {
      var o = {};
      els.forEach(function (el) { o[el.id] = el.value; });
      putDraft(name, o);
    }
    els.forEach(function (el, i) {
      if (was && typeof was[el.id] === 'string') {
        el.value = was[el.id];
        if (el.tagName === 'SELECT' && el.selectedIndex < 0) el.value = plain[i];
      }
      el.addEventListener('input', save);
      el.addEventListener('change', save);
    });
    row.appendChild(clearButton(cls || 'ghost', function () {
      var long = els.some(function (el) { return el.tagName === 'TEXTAREA' && el.value.trim(); });
      if (long && !window.confirm(tr('st_clear_sure') || 'Clear what is written here? This cannot be undone.')) return;
      els.forEach(function (el, i) { el.value = plain[i]; el.dispatchEvent(new Event('input', { bubbles: true })); });
      if (cleared) cleared();
      /* written down as empty, or the category would fill the box again */
      save();
    }));
    return !!was;
  }
  /* A title sent from one panel to another. It replaces what is in the box it
     was sent to, once; the panel it came from keeps its own words. */
  function handSeed(v, to) {
    try { sessionStorage.setItem('nc_trend_seed', v || ''); sessionStorage.setItem('nc_seed_for', to); } catch (e) {}
  }
  function takeSeed(panel, el, had) {
    try {
      var v = sessionStorage.getItem('nc_trend_seed'), sent = sessionStorage.getItem('nc_seed_for') === panel;
      if (sent) sessionStorage.removeItem('nc_seed_for');
      if (v && (sent || (!had && !el.value))) { el.value = v; el.dispatchEvent(new Event('input')); }
    } catch (e) {}
  }
  /* For the panels drawn by clipper.js and posted.js, which have one box each. */
  window.NC_STUDIO_KEEP = {
    get: function (name) { return (drafts()[name] || {}).text; },
    put: function (name, text) { putDraft(name, { text: text }); },
    clearButton: function (cls, name, then) { return clearButton(cls, function () { putDraft(name, null); then(); }); }
  };

  /* What this creator makes, from categories.js. '' when nothing is set, so a
     prompt is never padded with a sentence that says nothing. */
  function catNote() {
    return (typeof window.ncCategoryNote === 'function') ? window.ncCategoryNote() : '';
  }

  /* Translating the labels around a panel and leaving the panel's actual
     contents in English only moves the problem: somebody reading the site in
     Farsi asked for the Studio in Farsi, and the ideas and trends ARE the
     Studio. English returns '' so the prompt is not padded with an
     instruction that changes nothing. */
  var LANG_NAMES = {
    zh: 'Chinese (Simplified)', hi: 'Hindi', es: 'Spanish', ar: 'Arabic', fr: 'French',
    bn: 'Bengali', pt: 'Portuguese', ru: 'Russian', ur: 'Urdu', id: 'Indonesian',
    de: 'German', ja: 'Japanese', tr: 'Turkish', ko: 'Korean', fa: 'Persian (Farsi)',
    uk: 'Ukrainian', it: 'Italian', pl: 'Polish', vi: 'Vietnamese'
  };
  function langNote() {
    var code;
    try { code = localStorage.getItem('nc_lang') || 'en'; } catch (e) { code = 'en'; }
    var name = LANG_NAMES[code];
    if (!name) return '';
    /* The JSON keys stay English or the parser downstream stops matching. Only
       the values people read are translated. */
    return '\n\nWrite every value a person will read in ' + name +
           '. Keep the JSON keys themselves in English exactly as given.';
  }

  /* ==========================================================================
     THE RAIL
     ========================================================================== */

  /* Routes this file now owns and renders in place. The app's router does not
     know them; it will render whatever it renders into .nc-page, and .nc-page
     is hidden while one of these is showing, so it does not matter. */
  var PANELS = {
    /* THE EDITOR AND THE AI EDITOR LIVE HERE NOW.
       They were the two entries in LEAVE below — routes that redirected out of
       this page to a full-screen tool — which meant the research and the
       making were two different places and the trip between them lost the page
       you were on. First in the list because they are what somebody comes to
       do; the four research panels are what they came to decide. */
    /* full:true — these two get the whole screen. See FULL SCREEN in styles().
       They are the only entries with it, because they are the only two that
       are applications rather than forms. */
    '/editor':     { label: 'Editor', key: 'editor', full: true,
                     icon: 'M4 6h16M4 12h10M4 18h7M17 11l4 4-4 4v-8z',
                     why: 'Cut, trim and finish a video, here' },
    /* The third application, and it belongs with the other two. The thumbnail
       is made from a frame of the video, in the same sitting as the cut — and
       until now that meant leaving Studio for photo.html, losing the trend you
       were working from. Same treatment as the Editor and the AI Editor:
       full:true, because it is a tool with its own rail, dock and canvas and a
       940px column is not where you retouch an image. */
    /* THE AI THAT EDITS THE VIDEO ON THE TIMELINE.
       Asked for: "add a ai editor that edits the vids for you using the tools
       in novaclip". That is the editor itself with ai-director.js's panel
       already open: you say what you want, it reads the timeline, plans the
       edit in the editor's own tools, and nothing changes until you press
       Apply. Same frame and same full screen as the Editor row above; the
       only difference is `ai=1` on the address, which ai-director.js reads.

       NOT THE ROW THAT WAS REMOVED. See DROP below. The words come from the
       old row's key because they are the same two words in twenty languages
       and a second key would be a second translation to keep in step. */
    '/ai-editor':  { label: 'AI Editor', key: 'publish', full: true,
                     icon: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
                     why: 'Say what you want and the AI plans the edit', whyKey: 'st_aied_why' },
    '/photo':      { label: 'Photo', key: 'photo', full: true,
                     icon: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M8.5 9.5a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4z',
                     why: 'Crop, retouch and export a still — the same tool as photo.html' },
    /* The fifth tool, and it sits with the research rather than with the
       applications: it does not cut anything. You paste a long video, Gemini
       watches it at Google's end, and what comes back is which moments are
       worth a short and why. clipper.js renders it; this file only routes to
       it, the same arrangement as the panels above. */
    '/clipper':    { label: 'AI Clipper', key: 'st_clipper_h',
                     icon: 'M6 3v12M18 3v12M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
                     why: 'Paste a long video and find the moments worth cutting' },
    /* The sixth tool. A waveform, a selection and the eight edits — the
       simple audio editor that was asked for. voice-changer.js, mixer.js and
       beats.js all work on a clip already in a project; this one owns a loose
       file and rewrites its samples, which is a different job. */
    '/audio':      { label: 'Audio editor', key: 'st_aud_h',
                     icon: 'M3 12h2l2-7 3 14 3-11 2 4h6',
                     why: 'Open a sound, cut it, fade it, save it' },
    /* One video, every place it goes. studio-post.js draws it; this file only
       routes to it, the same arrangement as the clipper and the audio editor.
       After the making and before the measuring, which is where posting
       sits. */
    '/post':       { label: 'Post everywhere', key: 'st_postall_h',
                     icon: 'M12 15V4M8 8l4-4 4 4M5 14v5h14v-5',
                     why: 'Post one video to YouTube, TikTok and Instagram, now or later',
                     whyKey: 'st_postall_why' },
    /* TEXT TO SPEECH WAS HERE AND IS GONE FROM THIS MENU.
       Asked for directly: "remove the voice to speech tool in the studio
       sidebar keep the one in editor". The voice tool lives in the editor
       now, next to the timeline the voice is for. tts.js is still in the
       repo; this page no longer loads it. An old link to #/voice is sent on
       to the editor — see LEAVE below. */
    /* The seventh tool, and the one that looks backwards. Every other panel
       here helps make the next video; this one reads the ones already out. */
    '/posted':     { label: 'What you posted', key: 'st_post_h',
                     group: 'studio', tab: { key: 'st_tab_posted', label: 'What you posted' },
                     icon: 'M4 5h16v11H4zM9 20h6M12 16v4M9 8l5 3-5 3z',
                     why: 'Your posted videos, the numbers they earned, and what to change' },
    '/trends':     { label: 'Trend Spotter', key: 'st_trends_h',
                     icon: 'M3 17l6-6 4 4 7-7M14 8h7v7',
                     why: 'Find what is actually rising in your niche' },
    /* These three are the tabs of "Video Planner" — see GROUPS below. Each is
       still its own screen at its own address. */
    '/ideas':      { label: 'Video Ideas', key: 'st_ideas_h',
                     group: 'plan', tab: { key: 'st_tab_ideas', label: 'Ideas' },
                     icon: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z',
                     why: 'Turn a trend into titles, hooks and formats' },
    '/scripts':    { label: 'Scripts', key: 'st_scripts_h',
                     group: 'plan', tab: { key: 'st_scripts_h', label: 'Scripts' },
                     icon: 'M4 3h11l5 5v13H4zM15 3v5h5M8 13h8M8 17h5',
                     why: 'Turn a trend into a script, here' },
    '/thumbnails': { label: 'Thumbnails', key: 'st_thumb_h',
                     group: 'plan', tab: { key: 'st_thumb_h', label: 'Thumbnails' },
                     icon: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6',
                     why: 'Make a 1280x720 thumbnail, here' },
    '/studio':     { label: 'Studio', key: 'st_studio_h',
                     group: 'studio', tab: { key: 'st_tab_over', label: 'Overview' },
                     icon: 'M3 3v18h18M7 16v-5M12 16V8M17 16v-3',
                     why: 'How the videos you made from these trends are doing' },
    /* THE FOURTH APPLICATION. Hype Lab loads a finished video, plays it,
       draws a retention curve under it and marks the seconds where people
       leave — a player and a timeline, which is the same shape as the Editor.
       It was the one tool still sitting in the 940px column, and a video
       preview half the width of the window with its own scrollbar is not
       where you watch anything closely. "Make the Hype Lab screen bigger" is
       the whole reason full:true exists three lines up. */
    '/hype':       { label: 'Hype Lab', key: 'st_hype_h', full: true,
                     icon: 'M13 2 4 14h7l-1 8 9-12h-7z',
                     why: 'Find the seconds where your finished edit loses people, and fill them' }
  };

  /* ==========================================================================
     ONE ROW IN THE MENU, SEVERAL SCREENS BEHIND IT
     ==========================================================================
     Asked for: "merge what you have posted and studio together in one studio
     sidebar" and "merge thumbnail, videos ideas, and scripts into a single
     sidebar in studio pick the name yourself".

     The menu had a row for the channel snapshot and another for the list of
     posted videos, and they are two halves of one question: how is the
     channel doing. It had three rows for an idea, its script and its
     thumbnail, and those are three steps of one job done in one sitting:
     planning the next video. So that one is called Video Planner — it says
     what the three have in common in words a fourteen-year-old would use,
     where "Pre-production" or "Create" would not.

     A group is one row in the menu and a strip of tabs above the panel. Each
     screen KEEPS THE ADDRESS IT ALWAYS HAD (#/studio, #/posted, #/ideas,
     #/scripts, #/thumbnails), because start.html, the mini window and the
     panels' own hand-offs ("Write the script" sets the address to #/scripts)
     all link to them. What changes is that the address opens a tab, and every address in
     the group lights the same row.

     `row` is the address the menu row points at, which is the first tab. A
     screen joins a group by naming it in PANELS (`group`) and saying what its
     tab is called (`tab`).
     ========================================================================== */
  var GROUPS = {
    plan:   { row: '/ideas', label: 'Video Planner', key: 'st_plan_h',
              icon: 'M9 3h6v4H9zM9 5H5v16h14V5h-4M8 12h8M8 16h5',
              why: 'Ideas, scripts and thumbnails for your next video', whyKey: 'st_plan_why',
              tabs: ['/ideas', '/scripts', '/thumbnails'] },
    studio: { row: '/studio', label: 'Studio', key: 'st_studio_h',
              icon: PANELS['/studio'].icon, why: PANELS['/studio'].why,
              tabs: ['/studio', '/posted'] }
  };
  function groupOf(route) {
    var p = PANELS[route];
    return (p && p.group && GROUPS[p.group]) || null;
  }
  /* The row that is lit while this address is on screen. */
  function rowOf(route) {
    var g = groupOf(route);
    return g ? g.row : route;
  }

  /* THE MENU, TOP TO BOTTOM. One list, read by the rail, the phone drawer and
     the phone menu, so the three cannot disagree about what is in it or in
     what order. An address that is a tab inside a group is not in it. */
  /* IN THE ORDER A VIDEO IS MADE (asked for: "organize it like the pipeline"):
     find an idea, plan it, make it (the editor and the tools that feed it),
     check it, post it. What is not a step — the Studio overview — goes last. */
  var RAIL = ['/', '/trends', '/ideas', '/editor', '/ai-editor', '/clipper',
              '/photo', '/audio', '/hype', '/post', '/studio'];

  /* The bundle's own rows that stay, and where each points. Listed so the
     loop in fixRail gives every one of them the same treatment — the label
     through the table, a data-t so the language pass keeps it, and for
     '/ideas' a new name: that row is the bundle's, and it is the one kept as
     "Video Planner". Without '/' and '/trends' here a Persian rail read Home
     and Trend Spotter in English under translated rows.

     LEAVE is the escape hatch for an address that has moved. */
  var REWRITE = {
    '/':           '#/',
    '/trends':     '#/trends',
    '/ideas':      '#/ideas',
    '/editor':     '#/editor'
  };
  /* The two rows the bundle owns that are not panels in this file: the app's
     own home and its trends page. They have no entry in PANELS, so their words
     live here. */
  var OWN = {
    '/':       { label: 'Home', key: 'home' }
  };
  /* What the menu row at this address says. A group's row speaks for the
     whole group, not for its first tab. */
  function rowSpec(route) {
    var g = groupOf(route);
    return (g && g.row === route) ? g : (PANELS[route] || OWN[route] || {});
  }

  /* One entry now: the old address of the voice tool. Somebody with a
     bookmark, or the link on start.html, should land where the tool went and
     not on a blank screen. A hash rather than a page, so it stays inside
     Studio and opens the Editor panel here. */
  var LEAVE = { '/voice': '#/editor' };
  /* And with the voice tool open in it, or "Text to speech" lands on a general
     editor and leaves the reader to find the tool. Set by route(), used once
     by editorPanel(). */
  var wantVoice = false;
  /* THE BUNDLE'S OWN "PUBLISH" ROW IS DROPPED, ON PURPOSE.
     It was once relabelled "AI Editor" and opened publish.html in a frame: a
     page that looks at a FINISHED video and suggests improvements. The owner
     asked for it to go — "delete Ai editor not ai clipper". The bundle still
     ships the row, so taking it out of PANELS alone would leave a rail link
     pointing at a route this file no longer renders — a dead row, which is
     worse than the panel being there. DROP removes the bundle's own row, and
     REWRITE no longer touches '/publish' so nothing points at it.

     THE "AI EDITOR" ROW IN THE MENU TODAY IS A DIFFERENT THING, at a
     different address. '/ai-editor' (see PANELS) is the timeline editor with
     the AI panel open, asked for later and separately: "an ai editor that
     edits the vids for you using the tools in novaclip". If you are here to
     remove or restore one of them, check which: '/publish' is the old frame
     around publish.html and stays dropped; '/ai-editor' is the new one.

     publish.html is NOT deleted. It is still a page, it still works, and
     clipper.js, nova-help.js and the service worker all still reference it.
     What is gone is the door to it from Studio's rail. */
  /* AND SO ARE SCRIPTS AND THUMBNAILS, AS ROWS.
     They are tabs of Video Planner now. The bundle still ships a row for
     each, and the addresses #/scripts and #/thumbnails still open — it is
     only the two rows that go. */
  var DROP = ['/publish', '/scripts', '/thumbnails'];

  /* Scoped to one rail, because on a phone there are two. The desktop rail is
     always in the document (hidden below 900px) and the drawer mounts beside
     it when the burger is pressed, borrowing the same class. Looking the row
     up globally found whichever came first — the hidden one — so the drawer
     got none of the work done below. */
  /* .nc-nav-item, not any anchor. Three things in this rail point at "#/" —
     the brand at the top, the Home row, and the card at the foot — and a bare
     href match found the brand, translated that, and left the Home row in
     English under ten translated rows. The nav rows are the only ones this
     file has any business rewriting. */
  function railItem(side, href) {
    return side.querySelector('a.nc-nav-item[href="' + href + '"]');
  }

  /* A row cloned from a sibling so the layout, classes and hover behaviour are
     the app's rather than a guess at them. Only the icon path and the label
     are replaced. */
  /* `after` is optional and names the row this one should follow. Without it a
     new row lands at the end of the rail, which is right for Hype Lab and
     Studio — they are where you go when the making is done. It is wrong for
     Photo: it is the third of the three tools, and dropping it below the
     research panels would have put two thirds of "make the thing" at the top
     of the rail and the last third at the bottom. */
  function addItem(nav, key, spec, href, after) {
    if (!nav) return null;
    var have = nav.querySelector('[data-nc-add="' + key + '"]');
    if (have) return have;
    /* The LAST item, not the first. The first is "Back to NovaClip", whose
       icon is a back arrow — cloning that gave Studio an arrow pointing off
       the page, which is the one thing it does not do. */
    /* The last one that GOES SOMEWHERE IN THIS APP. nc-float.js hangs its
       "Mini window" row on the end of this rail, and that one is a button:
       no href, role=button, a tabindex and a cursor of its own. A copy of it
       would be a link that announces itself as a button. */
    var models = nav.querySelectorAll('a.nc-nav-item[href^="#/"]');
    var model = (after && after.parentNode) ? after : models[models.length - 1];
    if (!model) return null;
    var a = model.cloneNode(true);
    a.setAttribute('data-nc-add', key);
    a.className = 'nc-nav-item ';
    a.href = href;
    a.title = (spec.whyKey && tr(spec.whyKey)) || spec.why || '';
    a.removeAttribute('aria-current');
    a.removeAttribute('style');
    var svg = a.querySelector('svg');
    if (svg) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', spec.icon);
      svg.appendChild(path);
    }
    var label = [].slice.call(a.childNodes).filter(function (n) {
      return n.nodeType === 1 && n.tagName !== 'svg' && !n.querySelector('svg') &&
             (n.textContent || '').trim();
    }).pop();
    /* Through the table where the panel has a key, so a row added here is
       in the same language as the rows around it. */
    var words = (spec.key && tr(spec.key)) || spec.label;
    if (spec.key) a.setAttribute('data-nc-key', spec.key);
    else a.removeAttribute('data-nc-key');
    /* The copy arrives carrying the model's data-t. Left on, the language
       pass would put the model's name back over this row's. */
    if (label) {
      label.textContent = words;
      if (spec.key) label.setAttribute('data-t', spec.key); else label.removeAttribute('data-t');
    } else a.textContent = words;
    var anchor = (after && after.parentNode) ? after : null;
    if (!anchor) {
      var items = nav.querySelectorAll('.nc-nav-item');
      anchor = items[items.length - 1];
    }
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(a, anchor.nextSibling);
    else nav.appendChild(a);
    return a;
  }

  /* EVERY RAIL ON THE PAGE, NOT THE FIRST ONE.
     There are two on a phone: the desktop rail, hidden by the bundle below
     900px, and the drawer that the burger mounts, which carries the same
     class. This used to do its work on whichever came first in the document —
     the hidden one — so the drawer opened with the bundle's own rows and none
     of the three added here, and with the two rewritten rows still pointing
     where they used to. */
  function fixRail() {
    var rails = document.querySelectorAll('.nc-sidebar');
    for (var i = 0; i < rails.length; i++) fixOneRail(rails[i]);
    markActive();
  }

  function fixOneRail(side) {
    /* Point the app's own dead rows at the panels below, and give them the
       names the rest of the site uses. The bundle's row said "Publish", which
       is what that tool was called before it started doing the editing — the
       main sidebar, the Ask card and this file's own panel all say "AI
       Editor", and one row saying something else is a fourth name for a thing
       that already has enough. */
    Object.keys(REWRITE).forEach(function (route) {
      var a = railItem(side, '#' + route);
      if (!a) return;
      /* Same reason as the label below: an attribute written to the value it
         already holds still fires the observer. */
      var want = REWRITE[route];
      if (a.getAttribute('href') !== want) a.href = want;
      var spec = rowSpec(route);
      var why = (spec.whyKey && tr(spec.whyKey)) || spec.why || '';
      if (a.getAttribute('title') !== why) a.title = why;
      /* ONLY IF IT DIFFERS. fixRail() is called from a MutationObserver on
         the whole body — React rebuilds this rail on every route change and
         the observer is what puts these links back. Writing textContent
         unconditionally replaces the text node even when the string is
         identical, which IS a mutation, which called fixRail again: a loop
         that pinned a core and never let the page finish loading. Measured as
         trends.html taking over 110 seconds to reach DOMContentLoaded, from
         4 seconds before. */
      if (spec.label) {
        /* The LAST element child that actually holds words. The active row
           carries an extra empty marker element after its label, and .pop()
           was picking that — which is why Home stayed in English while every
           row around it translated. */
        var lab = [].slice.call(a.childNodes).filter(function (n) {
          return n.nodeType === 1 && n.tagName !== 'svg' && !n.querySelector('svg') &&
                 (n.textContent || '').trim();
        }).pop();
        var want2 = (spec.key && tr(spec.key)) || spec.label;
        if (lab && lab.textContent !== want2) lab.textContent = want2;
        if (lab && spec.key && lab.getAttribute('data-t') !== spec.key) lab.setAttribute('data-t', spec.key);
      }
      /* Which row is lit is markActive()'s job, for every row. This used to
         strip the class here and leave markActive to put it back on the rows
         it knew — and Home was not one of them, so Home was never lit. */
    });

    /* Take out the rows the bundle ships that this menu no longer has. */
    DROP.forEach(function (route) {
      var a = railItem(side, '#' + route);
      if (a) a.remove();
    });

    var nav = side.querySelector('nav') || side;
    /* IN THE ORDER OF `RAIL`, EACH ROW PUT AFTER THE ONE BEFORE IT.
       This used to be a list of addItem() calls, most of them without a place
       to go, so each landed at the end of the rail in whatever order the
       calls were written — and the phone menu, built from PANELS, came out
       in a third order. Walking one list means a row the bundle ships and a
       row added here are placed by the same rule: after its neighbour.

       A row that is already there is left exactly where it is, and nothing
       is written: this runs from a MutationObserver (see the note on the
       110-second load above), so the second pass has to be a no-op. */
    var prev = null;
    RAIL.forEach(function (route) {
      var a = railItem(side, '#' + route) ||
              addItem(nav, route.slice(1), rowSpec(route), '#' + route, prev);
      if (a) prev = a;
    });
  }

  /* ONE ROW LIT, AND IT IS THE ROW YOU ARE UNDER.
     For every row this file knows, Home included. A tab inside a group lights
     the group's row: on #/posted the lit row is Studio.

     aria-current goes with the class. The bundle's own links set it for the
     addresses the bundle knows, which left a row lit for the eye and not for
     a screen reader whenever the address was one of ours.

     Both rails, same reason as fixRail: the drawer is a second copy and the
     row lit in it has to be the row you are actually on.

     Attributes only, and only when they differ. The observer in boot()
     watches for nodes being added and removed, so nothing here calls it. */
  function markActive() {
    var on = rowOf(hash() || '/');
    document.querySelectorAll('.nc-sidebar a.nc-nav-item').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (href.slice(0, 2) !== '#/') return;
      var r = href.slice(1);
      if (!PANELS[r] && !OWN[r]) return;
      var lit = r === on;
      if (a.classList.contains('nc-nav-item-active') !== lit) a.classList.toggle('nc-nav-item-active', lit);
      if (lit) { if (a.getAttribute('aria-current') !== 'page') a.setAttribute('aria-current', 'page'); }
      else if (a.hasAttribute('aria-current')) a.removeAttribute('aria-current');
    });
  }

  /* ==========================================================================
     THE PANEL HOST
     ========================================================================== */
  function hash() { return (location.hash || '').replace(/^#/, ''); }

  var STYLE_ID = 'nc-x-style';
  function styles() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = [
      '.ncx{padding:28px 30px 70px;max-width:940px}',
      /* The bars are spans, and a span has no width to fill. */
      '.nc-bar-fill{display:block}',
      /* Over the site's own top bar, and the badge clear of the ×. */
      '.nc-modal-backdrop{z-index:1200}.nc-modal-head{padding-right:48px}',
      '.ncx:not(.ncx-wide) h1{font-size:1.7rem;font-weight:800;letter-spacing:-.02em;margin:0 0 6px}',

      /* ------------------------------------------------------------------
         .ncx-wide — THE PANEL GETS OUT OF THE WAY

         Trend Spotter is drawn in the app's own classes now, and the app's
         own classes are what this file has spent nine panels overriding.
         `.ncx input` is (0,1,1) against `.nc-search-input`'s (0,1,0), so the
         search bar would have come out wearing this file's form styling —
         same for the headings, the labels and every button. Rather than
         fight that selector by selector, every bare-element rule above is
         scoped to :not(.ncx-wide), and the one panel that wants the app's
         design asks for it by carrying that class.

         The column also goes. 940px is right for a form; it is not right for
         a grid of trend cards, a platform row and a 470px radar, which is
         what the bundle laid this screen out for. */
      '.ncx-wide{max-width:1180px;padding-top:34px}',
      '.ncx-wide .nc-hero{text-align:center;padding:0 0 4px}',
      '.ncx-wide .nc-hero-title{font-size:clamp(2rem,4.4vw,3.1rem);margin:10px 0 8px}',
      '.ncx-wide .nc-hero-sub{font-size:1.05rem;font-weight:700;margin:0 0 6px}',
      '.ncx-wide .nc-section-head{margin-bottom:14px}',
      /* The two selects under the chips. They are this file's controls in the
         middle of the bundle's hero, so they borrow the chip's shape rather
         than inventing a third look for a dropdown. */
      '.ncx-wide .ts-picks{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:16px}',
      '.ncx-wide .ts-pick{display:inline-flex;align-items:center;gap:8px;padding:6px 8px 6px 15px;',
      '  border-radius:999px;background:var(--nc-panel);border:1px solid var(--nc-border);',
      '  font-size:.78rem;font-weight:800;color:var(--nc-muted);text-transform:uppercase;',
      '  letter-spacing:.06em}',
      '.ncx-wide .ts-pick select{background:transparent;border:0;color:var(--nc-text);',
      '  font:inherit;font-size:.82rem;text-transform:none;letter-spacing:0;cursor:pointer;',
      '  padding:4px 6px;border-radius:999px;outline:none}',
      '.ncx-wide .nc-trend-card{cursor:pointer;position:relative}',
      /* THE RADAR SIGNALS ARE BUTTONS, AND BUTTONS COME WITH A LOOK.
         The bundle drew these as divs. They are buttons here so they can be
         tabbed to and pressed with a keyboard, which is worth having on the
         one control that opens the detail view — but every bare-element rule
         in this file is scoped away from .ncx-wide, so nothing was overriding
         the browser's own button chrome and each signal came out as a grey
         rounded box with its name in it. The bundle's .nc-radar-dot and
         .nc-radar-label do all the drawing; the button underneath has to be
         nothing at all. */
      /* BOTH ANCESTORS, FOR EVERY RULE THAT DRESSES THE RADAR ITSELF.
         The scan stage below lifts this radar out of .ncx-wide and into a
         fixed element on body, so for the length of a scan .ncx-wide is not
         an ancestor of it and every rule scoped that way quietly stops
         applying. That is invisible for most of them and loud for this one:
         the signals are <button>s, and the moment this rule stopped reaching
         them each one came back as a grey rounded box with its name in it —
         the exact bug the comment above describes, except on the copy
         filling the whole screen. */
      '.ncx-wide .nc-radar-point,#ncxScanStage .nc-radar-point{background:none;border:0;',
      '  padding:0;margin:0;font:inherit;color:inherit;-webkit-appearance:none;appearance:none}',
      '.ncx-wide .nc-radar-point:focus-visible,#ncxScanStage .nc-radar-point:focus-visible{',
      '  outline:2px solid var(--nc-cyan);outline-offset:4px;border-radius:8px}',
      /* The range rings, under the sweep and under the signals. currentColor
         rather than a fixed cyan, so the one rule works on both themes: the
         radar sits on --nc-text in each, and a fraction of it is the same
         weight as .nc-radar-ring-outer's own border.

         position:absolute is not decoration here. An <svg> is inline by
         default, so in the flow it sits on a text baseline and takes the
         descender gap with it — six pixels of height on a wrap whose whole
         job is to be a square, which is how this was caught. */
      '.ncx-wide .nc-radar-grid,#ncxScanStage .nc-radar-grid{position:absolute;inset:0;',
      '  width:100%;height:100%;z-index:1;pointer-events:none;color:var(--nc-text);opacity:.5}',
      '.ncx-wide .nc-radar-grid circle,.ncx-wide .nc-radar-grid line,',
      '#ncxScanStage .nc-radar-grid circle,#ncxScanStage .nc-radar-grid line{fill:none;',
      '  stroke:currentColor;stroke-opacity:.28;stroke-width:.6;vector-effect:non-scaling-stroke}',

      /* ---- THE SCAN TAKES THE SCREEN ------------------------------------
         Two things were wrong with this radar during a scan, and they are
         both the same mistake: the markup was copied from the bundle and the
         behaviour was not.

         It sat at 470px in a 1180px column, under the form, the chips, the
         two selects and the section heading — which on a 1280x800 screen put
         its top edge at y=789. The scan ran entirely below the fold. You
         pressed Scan and nothing visible happened for the fifteen or twenty
         seconds two AI passes take.

         And the cone never moved. .nc-radar-sweep is a conic-gradient
         carrying will-change:transform, and nothing in this file or that
         stylesheet ever set a transform on it: the bundle rotates its own
         copy from a requestAnimationFrame loop in its component, which did
         not come across with the HTML. A frozen cone is not a scan.

         So for as long as a scan is running the radar leaves the page and
         takes the screen, and the cone turns. The sweep and the beam are
         rotated by CSS rather than a rAF loop because there is nothing here
         to synchronise them to — one animation on the shared wrapper keeps
         the beam welded to the leading edge of the cone for free, and it
         runs off the compositor instead of the main thread, which is the
         thread the AI passes are parsing JSON on. */
      '@keyframes ncxRadarSpin{from{transform:rotate(0)}to{transform:rotate(360deg)}}',
      /* inset:0 and the same 99990 layer as a full-screen tool above, for the
         reason written out up there: #ncbar is at 990 and is offset to the
         right of the rail, so stopping underneath it would leave the rail's
         logo block sitting in the corner of a scan. The whole viewport, or
         none of it. */
      '#ncxScanStage{position:fixed;inset:0;z-index:99980;display:flex;flex-direction:column;',
      '  align-items:center;justify-content:center;gap:16px;padding:20px;',
      /* Mixed from the theme's own background, not a fixed black: this panel
         follows the site theme, and rgba(0,0,0,.6) over the light theme is a
         dark box with dark text on it. The same reasoning as .ncx's own fill
         a few rules up.

         Opaque, and it took two goes to get there. At 86% with a blur behind
         it the hero, the chips and the whole form were still legible through
         the glass; at 96% they were still there as ghosts, because 4% of
         near-black text on the light theme is exactly the pale grey this
         page uses for its own captions. A page showing through a radar reads
         as a z-index bug, not as depth. So the fill is solid, the glow in
         the middle gives the depth the transparency was supposed to, and
         there is no backdrop-filter left to blur a layer nobody can see. */
      '  background:radial-gradient(circle at 50% 46%,',
      '    color-mix(in srgb,var(--nc-purple) 11%,var(--nc-bg)) 0%,var(--nc-bg) 62%);',
      '  animation:ncFadeIn .22s ease both}',
      /* THREE CAPS, AND THE MIDDLE ONE IS THE ONE THAT MATTERS.
         vmin keeps the circle inside the SHORTER side of the window, so it is
         never clipped — the signals sit at up to 40% of the radius, which on
         a phone in portrait leaves them well inside the glass.

         But vmin alone was wrong on a laptop: 84vmin of an 800px-tall window
         is 672px, and with the niche label over it and the hint and the step
         meter under it the column came to more than 800, so the step text —
         the one line saying what the scan is actually doing — was cut off by
         the bottom of the screen. The 100vh term reserves the ~200px that
         chrome needs. The 900px term is for a desktop monitor, where 84vmin
         is most of a metre of radar. */
      '#ncxScanStage #ncxRadar{width:min(84vmin,calc(100vh - 210px),900px);',
      '  max-width:none;margin:0;flex:0 0 auto}',
      '#ncxScanStage .nc-radar-sweep-wrap{animation:ncxRadarSpin 3.4s linear infinite}',
      /* THE BEAM GOES ON THE EDGE OF THE CONE, WHICH IS NOT WHERE IT STARTS.
         .nc-radar-beam points due east and the cone is a conic-gradient
         running from 12 o'clock clockwise, fading out at 46deg — so sitting
         them in the same wrapper and turning the wrapper left the bright
         line trailing 44 degrees behind the sweep it is supposed to be the
         leading edge of. Visible immediately at this size: a cone pointing
         one way and a laser pointing another.

         The bundle does not have this problem because it never shares a
         wrapper — it rotates the two from its rAF loop with the 46 already
         added to the beam's angle. One wrapper and one offset is the same
         arrangement with one animation instead of two. */
      '#ncxScanStage .nc-radar-beam{transform:rotate(-44deg)}',
      '#ncxScanStage .nc-radar-hint{margin:0;font-size:.95rem;font-weight:700;',
      '  color:var(--nc-text);text-align:center}',
      /* margin:0 because .nc-scan-status carries its own spacing for the spot
         it normally sits in, under the form — which inside a centred column
         with its own gap put sixty-odd pixels between the hint and the step
         it belongs to and left the two reading as unrelated. */
      '#ncxScanStage .nc-scan-status{width:min(420px,86vw);margin:0}',
      '#ncxScanStage .ncxs-niche{font-size:.78rem;font-weight:800;letter-spacing:.1em;',
      '  text-transform:uppercase;color:var(--nc-cyan);text-align:center}',
      '#ncxScanStage .ncxs-out{position:absolute;top:18px;right:18px;display:inline-flex;',
      '  align-items:center;gap:7px;padding:8px 14px;border-radius:999px;font:inherit;',
      '  font-size:.8rem;font-weight:800;color:var(--nc-soft);cursor:pointer;',
      '  background:var(--nc-panel);border:1px solid var(--nc-border-strong)}',
      '#ncxScanStage .ncxs-out:hover{color:var(--nc-text)}',
      'html[data-ncxscan] body{overflow:hidden}',
      /* THE RADAR IS DRAWN FOR THE DARK THEME AND ONLY FOR IT.
         Every colour in it is a low-alpha cyan or violet meant to glow on
         #070a13 — .nc-radar-ring-outer is a 1px border at 14% and the sweep
         cone tops out at 22%. On the light theme at 470px in the page that
         is faint but legible as decoration; blown up to most of the screen
         it was a pale grey circle with a pink smudge in it. The page's own
         stylesheet already patches two of these for light mode, so this
         carries the same idea the rest of the way, and only inside the
         stage, where the thing is big enough for it to matter. */
      'html[data-theme="light"] #ncxScanStage .nc-radar-ring-outer{',
      '  border-color:rgba(109,40,217,.28);',
      '  background:radial-gradient(circle at 50% 50%,rgba(56,189,248,.16),',
      '    rgba(167,139,250,.1) 40%,transparent 68%);',
      '  box-shadow:0 0 60px rgba(109,40,217,.1),inset 0 0 70px rgba(167,139,250,.12)}',
      'html[data-theme="light"] #ncxScanStage .nc-radar-sweep{',
      '  background:conic-gradient(from 0deg,transparent 0deg,rgba(14,165,233,.06) 12deg,',
      '    rgba(14,165,233,.3) 30deg,rgba(124,58,237,.38) 42deg,transparent 46deg)}',
      'html[data-theme="light"] #ncxScanStage .nc-radar-beam{',
      '  background:linear-gradient(90deg,rgba(14,165,233,.95),transparent);',
      '  filter:drop-shadow(0 0 6px rgba(14,165,233,.7))}',
      /* A scan is the one moment this page is allowed to be loud, but not to
         somebody who asked it not to be. The radar still arrives full screen
         and still reads as the thing that is happening — it just holds
         still, the way the bundle's own radar does under the same query. */
      '@media (prefers-reduced-motion:reduce){',
      '  #ncxScanStage{animation:none}',
      '  #ncxScanStage .nc-radar-sweep-wrap{animation:none;transform:rotate(38deg)}}',
      '.ncx-wide .nc-modal-head{display:flex;align-items:center;gap:13px;margin-bottom:6px}',
      '.ncx-wide .nc-modal-head .nc-modal-title{font-weight:900;font-size:1.2rem;line-height:1.25}',
      '.ncx-wide .nc-modal-section{margin-top:18px}',
      '.ncx-wide .nc-modal-section-title{font-size:.7rem;font-weight:800;text-transform:uppercase;',
      '  letter-spacing:.09em;color:var(--nc-muted);margin-bottom:7px}',
      '.ncx-wide .nc-modal-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:22px}',
      '.ncx-wide .nc-empty{text-align:center;padding:40px 20px;border:1px dashed var(--nc-border-strong);',
      '  border-radius:var(--nc-radius-lg)}',
      '.ncx-wide .nc-empty-title{font-weight:800;font-size:1.05rem;margin-bottom:6px}',
      '.ncx-wide .nc-empty-text{color:var(--nc-muted);font-size:.9rem}',
      '.ncx-wide .foot{margin-top:10px;font-size:.84rem;opacity:.65;text-align:center}',
      '.ncx-wide .foot a{text-decoration:underline}',
      '@media(max-width:820px){.ncx-wide{padding:20px 16px 60px}',
      '  .ncx-wide .nc-radar-wrap{max-width:330px}}',
      '.ncx .lede{opacity:.72;margin:0 0 22px;line-height:1.6;max-width:70ch}',
      '.ncx .card{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:16px;',
      '  padding:18px;background:color-mix(in srgb,currentColor 4%,transparent);margin-bottom:16px}',
      '.ncx:not(.ncx-wide) label{display:block;font-size:.8rem;opacity:.7;margin:12px 0 5px}',
      /* A fixed dark fill is wrong half the time: this app follows the site
         theme, and rgba(0,0,0,.28) on the light theme is a grey box with dark
         text in it. Tinted from the current text colour instead, so it is a
         subtle wash on either. */
      '.ncx:not(.ncx-wide) input,.ncx:not(.ncx-wide) select,.ncx:not(.ncx-wide) textarea{width:100%;background:color-mix(in srgb,currentColor 8%,transparent);',
      '  color:inherit;border:1px solid color-mix(in srgb,currentColor 26%,transparent);',
      '  border-radius:10px;padding:10px 12px;font:inherit;font-size:.93rem}',
      '.ncx:not(.ncx-wide) input::placeholder,.ncx:not(.ncx-wide) textarea::placeholder{color:inherit;opacity:.45}',
      '.ncx:not(.ncx-wide) textarea{min-height:240px;resize:vertical;line-height:1.6;font-variant-numeric:tabular-nums}',
      '.ncx:not(.ncx-wide) input:focus,.ncx:not(.ncx-wide) select:focus,.ncx:not(.ncx-wide) textarea:focus{outline:none;border-color:#22d3ee}',
      '.ncx .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:14px}',
      '.ncx:not(.ncx-wide) button{border:1px solid color-mix(in srgb,currentColor 24%,transparent);',
      '  background:color-mix(in srgb,currentColor 8%,transparent);color:inherit;',
      '  border-radius:11px;padding:10px 16px;font:inherit;font-size:.9rem;font-weight:600;cursor:pointer}',
      '.ncx:not(.ncx-wide) button:hover:not(:disabled){border-color:#22d3ee}',
      '.ncx:not(.ncx-wide) button:disabled{opacity:.45;cursor:not-allowed}',
      '.ncx:not(.ncx-wide) button.go{background:linear-gradient(110deg,#7c5cff,#22d3ee);border:0;color:#06121a;font-weight:800}',
      '.ncx .say{margin-top:12px;font-size:.9rem;border:1px solid color-mix(in srgb,currentColor 22%,transparent);',
      '  border-radius:11px;padding:10px 13px;line-height:1.55}',
      '.ncx .say.no{border-color:rgba(255,90,90,.55);background:rgba(255,90,90,.08)}',
      '.ncx .say.ok{border-color:rgba(34,211,238,.5);background:rgba(34,211,238,.07)}',
      '.ncx .two{display:grid;grid-template-columns:1fr 1fr;gap:14px}',
      '@media(max-width:820px){.ncx .two{grid-template-columns:1fr}.ncx{padding:20px 16px 60px}}',
      '.ncx canvas{width:100%;border-radius:12px;display:block;background:#000}',
      /* The frame gets the height rather than the iframe getting a fixed one,
         so the tool grows with the window instead of scrolling inside a box
         that is always slightly too short. */
      '.ncx .frame{border:1px solid color-mix(in srgb,currentColor 18%,transparent);',
      '  border-radius:16px;overflow:hidden;height:calc(100vh - 190px);min-height:560px}',
      '.ncx .frame iframe{width:100%;height:100%;border:0;display:block}',
      /* See route(): this is what actually keeps the app's placeholder down. */
      'html.nc-x-open .nc-page{display:none !important}',
      /* The editor is a three-column application, not a form. At the shared
         height its timeline sat below the fold inside its own frame, which is
         a scrollbar inside a scrollbar — the thing this layout exists to
         avoid. It gets the window instead, less only the page header. */
      '.ncx .frame.tall{height:calc(100vh - 120px);min-height:640px}',

      /* ------------------------------------------------------------------
         FULL SCREEN, FOR THE TWO THAT ARE APPLICATIONS

         The Editor is a three-column application with a timeline along the
         bottom. Inside .ncx it was getting a 940px column with 30px of
         padding on a 1440px screen — a media library, a preview and a
         timeline in roughly half the window, with the rest of the window
         showing the page behind it. The panel that is meant to hold the tool
         was the thing making the tool unusable.

         So these two leave the column entirely: fixed, edge to edge, over the
         rail and the page. Everything else in this file stays a document in a
         column, because everything else in this file is a form.

         inset:0 and not top:52px. nova.js's #ncbar is offset to the right of
         the rail (`body:has(.nc-sidebar) #ncbar{left:var(--nc-sidebar)}`), so
         leaving a 52px gap for it would have left the rail's logo block
         floating in the top-left corner over the tool — a piece of a rail
         that no longer goes anywhere. The whole viewport, or none of it. */
      'html.nc-x-full{overflow:hidden}',
      'html.nc-x-full .ncx{position:fixed;inset:0;',
      '  z-index:99990;max-width:none;padding:0;margin:0;display:flex;flex-direction:column;',
      '  background:var(--nc-bg,#0a0d16)}',
      /* The heading and the lede described the panel. Full screen, the tool
         describes itself — it has its own title bar on screen. */
      'html.nc-x-full .ncx h1,html.nc-x-full .ncx .lede,html.nc-x-full .ncx .foot{display:none}',
      'html.nc-x-full .ncx .frame,html.nc-x-full .ncx .frame.tall{flex:1 1 auto;height:auto;',
      '  min-height:0;border:0;border-radius:0}',

      /* THE WAY BACK. A full-screen tool that covers the rail needs its own
         exit, or the only way out is the browser's back button — and somebody
         who arrived here by clicking Editor in the rail has no reason to
         expect that. Escape works too; this is the visible half. */
      '.ncx .exitbar{display:none}',
      'html.nc-x-full .ncx .exitbar{display:flex;align-items:center;gap:10px;flex:0 0 auto;',
      '  padding:0 12px;height:34px;font-size:.82rem;',
      '  border-bottom:1px solid color-mix(in srgb,currentColor 16%,transparent);',
      '  background:color-mix(in srgb,currentColor 5%,transparent)}',
      '.ncx .exitbar button{border:0;background:none;color:inherit;font:inherit;font-weight:700;',
      '  cursor:pointer;padding:5px 9px;border-radius:8px;display:flex;align-items:center;gap:6px}',
      '.ncx .exitbar button:hover{background:color-mix(in srgb,currentColor 12%,transparent)}',
      '.ncx .exitbar .who{opacity:.6;font-weight:600}',
      '.ncx .exitbar .out{margin-left:auto;opacity:.6;font-weight:600;text-decoration:underline}',
      /* On a phone the site bar is the same 52px but the tools need every row
         they can get, so the strip tightens rather than disappearing — losing
         it would leave no way back at the width where back matters most. */
      /* min-height, not height. A fixed 30px with align-items:center clips its
         own contents the moment anything inside is taller than the box — and
         something is, whenever the browser inflates text on a narrow screen:
         the "Studio home" button measured 40px in a 30px strip and the link on
         the right had its top row cut off by the edge of the screen. A minimum
         keeps the strip as tight as it was in the ordinary case and lets it
         grow the few pixels it needs in the other one. */
      '@media(max-width:760px){html.nc-x-full .ncx .exitbar{height:auto;min-height:30px;',
      '  padding:3px 10px;font-size:.76rem}',
      '  html.nc-x-full .ncx .exitbar button{padding:3px 8px}}',

      /* ------------------------------------------------------------------
         THE TABS OVER A GROUP'S PANEL

         A strip the width of the column below it, so it reads as the top of
         the same card stack rather than as a second menu. 44px tall because
         that is the smallest thing a thumb hits first time.

         Each tab starts from the width of its own word and they share what
         is left over. Equal thirds was the first version, and on a 360px
         phone a third is 92px: "Thumbnails" does not fit in it and came out
         as "Thumbnai" over a lone "l". A label only ever breaks at a space,
         and if a language's words are too long for one line the strip wraps
         to a second one instead of running off the screen.

         The selected tab is filled, not only tinted, and aria-selected says
         the same thing to a screen reader — colour is not the only signal. */
      '.ncx-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:24px 30px 0;max-width:880px;padding:5px;',
      '  border-radius:14px;border:1px solid color-mix(in srgb,currentColor 18%,transparent);',
      '  background:color-mix(in srgb,currentColor 4%,transparent)}',
      '.ncx-tabs button{flex:1 1 auto;min-height:44px;padding:8px 10px;border:0;',
      '  border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:.92rem;',
      '  font-weight:700;line-height:1.25;cursor:pointer;opacity:.78}',
      '.ncx-tabs button:hover{opacity:1;background:color-mix(in srgb,currentColor 8%,transparent)}',
      '.ncx-tabs button[aria-selected="true"]{opacity:1;color:#06121a;',
      '  background:linear-gradient(110deg,#7c5cff,#22d3ee)}',
      '.ncx-tabs button:focus-visible{outline:2px solid #22d3ee;outline-offset:2px}',
      /* The panel under a strip starts closer to it: its own 28px of top
         padding was drawn for a panel that begins the page. */
      'html.nc-x-tabs .ncx{padding-top:18px}',
      '@media(max-width:820px){.ncx-tabs{margin:16px 16px 0}html.nc-x-tabs .ncx{padding-top:14px}',
      '  .ncx-tabs button{padding:8px 6px;font-size:.88rem}}',

      '.ncx .foot{margin-top:10px;font-size:.84rem;opacity:.65}',
      '.ncx .foot a{text-decoration:underline}',
      '.ncx .idea{padding:14px 16px}',
      '.ncx .idea .ttl{font-weight:800;font-size:1.02rem;line-height:1.3}',
      '.ncx .idea .hook{opacity:.8;margin-top:5px;font-style:italic;line-height:1.5}',
      '.ncx .idea .shape{opacity:.6;margin-top:5px;font-size:.8rem;text-transform:uppercase;letter-spacing:.06em}',
      '.ncx .idea .row{margin-top:10px}',
      /* Four actions on a 300px card. At the shared button size they wrapped
         with Copy alone on a second line, which reads as a mistake rather
         than a row. Smaller inside a card only — the Give me six button and
         the form row keep the size they had. */
      '.ncx .idea .row button{padding:6px 11px;font-size:.82rem}',

      /* ------------------------------------------------------------------
         THE FORMS AND THE CARDS, REDRAWN

         Both of these panels grew from three controls to six or seven, and a
         two-column grid with seven things in it leaves one control sitting
         alone on the last row looking like a mistake. `.opts` is auto-fit:
         three across on a laptop, two on a tablet, one on a phone, and the
         last row fills rather than stranding anything.

         The results were a single column of full-width cards. Six of them
         meant scrolling past the third to see the fourth, on a screen with
         600px of empty space to the right of each one. `.grid` puts them in
         columns wide enough to read a title in — 300px, so two on a laptop
         column and three when the panel goes full width — and the cards carry
         their number, so the order survives being laid out in a grid.

         Everything is drawn from currentColor and color-mix rather than
         hexes. These panels sit inside a page that has a light mode, a dark
         mode and nine cyber skins on top of both, and a card with a hard
         #11162a background is a black rectangle on the light one. */
      '.ncx .form .opts{display:grid;gap:13px;margin-top:14px;',
      '  grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}',
      '.ncx .form .opt label{margin-top:0}',
      '.ncx .grid{display:grid;gap:13px;',
      '  grid-template-columns:repeat(auto-fill,minmax(300px,1fr));align-items:start}',
      '.ncx .sect{font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.09em;',
      '  opacity:.6;margin:22px 2px 10px}',
      '.ncx .idea{position:relative}',
      /* The number sits in the corner as a watermark rather than in the flow.
         In a grid the reading order is not always obvious, and a number that
         pushes the title sideways costs more room than it earns. */
      '.ncx .idea .num{position:absolute;top:10px;inset-inline-end:13px;',
      '  font-size:1.5rem;font-weight:800;opacity:.13;line-height:1;pointer-events:none}',
      '.ncx .idea .ttl{padding-inline-end:30px}',
      '.ncx .chips{margin-top:7px;display:flex;gap:6px;flex-wrap:wrap}',
      '.ncx .chip{display:inline-block;font-size:.66rem;font-weight:700;text-transform:uppercase;',
      '  letter-spacing:.07em;padding:3px 9px;border-radius:999px;opacity:.7;',
      '  border:1px solid color-mix(in srgb,currentColor 24%,transparent)}',
      '.ncx .chip.lock{opacity:.85;background:color-mix(in srgb,currentColor 9%,transparent)}',
      '.ncx .idea .first{margin-top:7px;font-size:.82rem;opacity:.62;line-height:1.5}',
      '.ncx .idea .first span{text-transform:uppercase;letter-spacing:.06em;font-size:.68rem;',
      '  font-weight:700;opacity:.75}',
      '.ncx .idea.kept{border-inline-start:3px solid color-mix(in srgb,currentColor 35%,transparent)}',
      /* A second weight of button. With five actions on a card, five buttons
         that look equally important is five buttons nobody presses — the one
         that is not a ghost is the one worth pressing. */
      '.ncx .ghost{background:transparent;',
      '  border:1px solid color-mix(in srgb,currentColor 24%,transparent);opacity:.85}',
      '.ncx .ghost:hover{opacity:1;background:color-mix(in srgb,currentColor 7%,transparent)}',
      '.ncx .hintline{font-size:.8rem;opacity:.6;margin:2px 0 8px;line-height:1.5}',

      /* THE BEAT SHEET. One card per beat, the timecode on the right of the
         label, the words out loud set larger than everything around them
         because they are the only part that gets said, and what is on screen
         underneath in the same quiet key as the rest of the furniture. */
      '.ncx .beat{padding:13px 16px}',
      '.ncx .beat .bhead{display:flex;align-items:baseline;justify-content:space-between;gap:12px}',
      '.ncx .beat .bt{font-size:.7rem;font-weight:800;text-transform:uppercase;letter-spacing:.09em;opacity:.62}',
      '.ncx .beat .btime{font-size:.72rem;opacity:.45;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.ncx .beat .bsay{margin-top:7px;font-size:1.02rem;line-height:1.55}',
      '.ncx .beat .bdo{margin-top:7px;font-size:.82rem;opacity:.6;line-height:1.5}',
      '.ncx .beat .bdo span{text-transform:uppercase;letter-spacing:.06em;font-size:.68rem;',
      '  font-weight:700;opacity:.8}',
      '.ncx .meter{margin:0 2px 12px;padding:9px 14px;border-radius:12px;font-size:.86rem;',
      '  border:1px solid color-mix(in srgb,currentColor 16%,transparent);',
      '  background:color-mix(in srgb,currentColor 4%,transparent)}',
      '.ncx .meter b{font-variant-numeric:tabular-nums;margin-inline-end:6px}',
      '.ncx .meter.over{border-color:color-mix(in srgb,#ffb020 55%,transparent)}',
      '.ncx .meter.over b{color:#ffb020}',
      /* The heat badge. It carries no meaning of its own — it repeats what the
         word inside it already says — so it is a tint, not a colour block, and
         it stays legible if the palette behind it is light or dark. */
      '.ncx .heat{display:inline-block;vertical-align:2px;margin-inline-start:6px;',
      '  font-size:.62rem;font-weight:800;text-transform:uppercase;letter-spacing:.07em;',
      '  padding:2px 7px;border-radius:999px;border:1px solid currentColor;opacity:.75}',
      '.ncx .heat:empty{display:none}',
      '.ncx .heat.hot{color:#ff5b5b}',
      '.ncx .heat.rising{color:#ffb020}',
      '.ncx .heat.steady{opacity:.45}',
      '.ncx .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:6px}',
      '.ncx .fact{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:12px;',
      '  padding:11px 13px;background:color-mix(in srgb,currentColor 4%,transparent)}',
      '.ncx .fact b{display:block;font-size:1.25rem;font-weight:800}',
      '.ncx .fact span{opacity:.62;font-size:.74rem}'
    ].join('');
    document.head.appendChild(s);
  }

  function host() {
    var main = $('main.nc-main');
    if (!main) return null;
    var box = main.querySelector('#nc-x-panel');
    if (!box) {
      box = document.createElement('div');
      box.id = 'nc-x-panel';
      box.className = 'ncx';
      box.style.display = 'none';
      main.appendChild(box);
    }
    return box;
  }

  /* ==========================================================================
     THE TAB STRIP
     ==========================================================================
     A SIBLING OF THE PANEL, NOT A PART OF IT. Every panel here draws itself by
     writing the whole of #nc-x-panel, and three of them are other files
     (posted.js, clipper.js, audio-editor.js) that know nothing about tabs. A
     strip inside the box would be wiped by the first one to draw. Outside it,
     none of them has to change, and the keyboard focus stays on the tab while
     the panel underneath is replaced.

     ONE PANEL AT A TIME, AS BEFORE. Choosing a tab only changes the address;
     the router then draws that panel the way it always has. Ideas and Scripts
     are never both in the page, which matters because they were written as
     separate screens and are free to reuse an element id.

     A real tablist: role=tablist / tab / tabpanel, aria-selected, the
     selected tab is the one Tab reaches and the arrow keys move between them
     (Home and End jump to the ends). The arrows follow the reading direction,
     because this page is also read in Arabic, Persian and Urdu.
     ========================================================================== */
  function openTab(r) { if (r && hash() !== r) location.hash = r; }

  function tabStrip(h, main, box) {
    var root = document.documentElement;
    var g = groupOf(h);
    var strip = main.querySelector('#nc-x-tabs');
    if (!g) {
      if (strip && strip.style.display !== 'none') strip.style.display = 'none';
      if (box.getAttribute('role') === 'tabpanel') {
        box.removeAttribute('role');
        box.removeAttribute('aria-labelledby');
      }
      root.classList.remove('nc-x-tabs');
      return;
    }
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'nc-x-tabs';
      strip.className = 'ncx-tabs';
      strip.setAttribute('role', 'tablist');
      strip.addEventListener('click', function (e) {
        var b = e.target && e.target.closest && e.target.closest('[role=tab]');
        if (b) openTab(b.getAttribute('data-route'));
      });
      strip.addEventListener('keydown', function (e) {
        var tabs = [].slice.call(strip.querySelectorAll('[role=tab]'));
        var i = tabs.indexOf(document.activeElement);
        if (i < 0) return;
        var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        try { if (getComputedStyle(strip).direction === 'rtl') step = -step; } catch (x) {}
        var to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
               : step ? (i + step + tabs.length) % tabs.length : -1;
        if (to < 0) return;
        e.preventDefault();
        tabs[to].focus();
        openTab(tabs[to].getAttribute('data-route'));
      });
      main.insertBefore(strip, box);
    }
    /* Rebuilt only when the GROUP changes. Moving between two tabs of one
       group rewrites three attributes and no nodes, which is what keeps the
       focus where the arrow key put it. */
    var name = PANELS[h].group;
    if (strip.getAttribute('data-group') !== name) {
      strip.setAttribute('data-group', name);
      strip.innerHTML = g.tabs.map(function (r) {
        var t = PANELS[r].tab;
        return '<button type="button" role="tab" id="nc-x-tab-' + r.slice(1) + '" data-route="' + r +
               '" aria-controls="nc-x-panel" data-t="' + t.key + '">' + esc(tr(t.key) || t.label) + '</button>';
      }).join('');
    }
    var title = (g.key && tr(g.key)) || g.label;
    if (strip.getAttribute('aria-label') !== title) strip.setAttribute('aria-label', title);
    [].forEach.call(strip.querySelectorAll('[role=tab]'), function (b) {
      var on = b.getAttribute('data-route') === h;
      if (b.getAttribute('aria-selected') !== String(on)) b.setAttribute('aria-selected', String(on));
      if (b.tabIndex !== (on ? 0 : -1)) b.tabIndex = on ? 0 : -1;
    });
    if (strip.style.display === 'none') strip.style.display = '';
    var by = 'nc-x-tab-' + h.slice(1);
    if (box.getAttribute('role') !== 'tabpanel') box.setAttribute('role', 'tabpanel');
    if (box.getAttribute('aria-labelledby') !== by) box.setAttribute('aria-labelledby', by);
    if (!root.classList.contains('nc-x-tabs')) root.classList.add('nc-x-tabs');
  }

  function esc(s) { return window.ncEscape(s); }
  function say(el, kind, html) {
    if (!el) return;
    el.className = 'say' + (kind ? ' ' + kind : '');
    el.innerHTML = html || '';
    el.style.display = html ? '' : 'none';
  }

  /* ==========================================================================
     VIDEO IDEAS
     ==========================================================================
     Six at a time, each with a title, the hook that has to earn the first two
     seconds, and the shape of the video. Six because three is not enough to
     choose from and a dozen is a list nobody reads to the end of.

     Every idea carries a button through to Scripts with the title already in
     it. That is the whole reason this panel is worth having over a chat box:
     the rail is a pipeline — trend, idea, script, thumbnail — and an idea you
     have to retype into the next step is an idea most people drop.
     ========================================================================== */
  /* ==========================================================================
     TREND SPOTTER
     ==========================================================================
     THE DESIGN HERE IS THE APP'S OWN, BACK AGAIN.

     The bundle shipped a whole Trend Spotter: a hero, a search bar with niche
     chips under it, a live scan meter, an animated radar you could click a
     signal on, cards with badges and metric tiles and sparklines, a platform
     breakdown, hooks, opportunities, and a detail modal. All of it is in this
     page's stylesheet — .nc-trend-card, .nc-radar-point, .nc-metric,
     .nc-bar-fill, .nc-platform-best, .nc-hook-quote, .nc-modal and about
     forty more — and none of it had ever been on screen, because the scan
     that was supposed to fill it made no request and returned nothing. The
     design was not missing. It was waiting for data that never came.

     The version that replaced it worked and looked like a form. So: the
     original markup and the original class names, rendered here, driven by a
     scan this repo owns. Nothing new is invented where the bundle already had
     a class for it — every element below is the shape its CSS was written
     for.

     WHAT THE BACKEND DOES NOW, WHICH IS THE PART THAT WAS ASKED TO GO FURTHER

     Two passes, not one.

       Pass one is grounded in live search ({ search: true }) and asks one
       question: what is actually rising in this niche right now. It comes
       back with, per trend, an emoji, a name, a category, which of the four
       badges it earns, momentum, how crowded it already is, how well it fits
       a channel this size, a seven-point shape for the sparkline, the best
       platform for it, and the evidence for why it is moving.

       Pass two takes those names and asks a different question — what would
       this creator actually make — and returns the hooks, the openings and
       the opportunities. Two focused calls beat one call asked to do both:
       the schema stays small enough to come back whole, and a failure in the
       second one still leaves the first on screen rather than an error page.

     COMPETITION IS ASKED FOR AND SHOWN. "Rising" on its own sends a small
     channel straight at whatever the biggest channels are already covering.
     A trend that is climbing AND uncrowded is the one worth the afternoon,
     so the cards carry both bars and the opportunities are picked on the gap
     between them, not on momentum alone.

     IT DOES NOT PAY TWICE FOR THE SAME QUESTION. Scans are cached per niche,
     window and channel size for the session, so pressing a chip you pressed
     ten seconds ago is instant and free. The cache is in memory: trends go
     stale, and a stale answer restored tomorrow from storage would be worse
     than no answer.
     ========================================================================== */

  /* The chips under the search bar, exactly as the bundle had them. */
  var NICHES = ['Minecraft', 'Gaming', 'Football', 'AI', 'Cooking',
                'Beauty', 'Music', 'Fitness', 'Tech', 'Study'];

  /* Which of the four badge styles a trend earns. The bundle has CSS for all
     four and the names come back from the model, so anything it invents falls
     back to 'rising' rather than rendering an unstyled pill. */
  var BADGES = { hot: 1, rising: 1, breakout: 1, opportunity: 1 };

  var scanCache = {};      /* in memory only — see the note above */
  var stopScan = null;     /* the panel's own scanStop, for route() */
  var scanOn = {};         /* scans still on their way, also those nobody waits for any more */
  var lastScan = null;     /* what is on screen, for the modal and the radar */
  var lastNiche = '';      /* and what was asked for, to rebuild the headings */
  /* WHICH LANGUAGE THE WORDS ON SCREEN ARE IN, which is not the same question
     as which language the site is in. A scan is somebody else's sentences —
     the model wrote them, in whatever language it was asked in — so switching
     the site to Portuguese cannot translate them the way it translates a
     label. This records what was asked for, so the language change below
     knows whether there is anything to do. */
  var lastScanLang = '';
  var langHook = null;     /* the nc-lang listener, so a rebuild can replace it */

  function nowLang() {
    try { return localStorage.getItem('nc_lang') || 'en'; } catch (e) { return 'en'; }
  }
  function langNameOf(code) {
    return code === 'en' ? 'English' : LANG_NAMES[code];
  }

  function recentNiches() {
    try { return JSON.parse(localStorage.getItem('nc_trend_recent') || '[]') || []; }
    catch (e) { return []; }
  }
  function rememberNiche(n) {
    var all = recentNiches().filter(function (x) { return x && x.n !== n; });
    all.unshift({ n: n, at: Date.now() });
    try { localStorage.setItem('nc_trend_recent', JSON.stringify(all.slice(0, 6))); } catch (e) {}
  }

  /* 0-100 into the width of a bar, with a floor: a 2% bar reads as a broken
     bar rather than as a low number. */
  function pct(v) { return Math.max(4, Math.min(100, Math.round(+v || 0))); }

  /* The sparkline the bundle styles but never drew. Seven points, normalised
     here rather than trusting whatever range the model picked. */
  function sparkline(series) {
    var pts = (series || []).map(Number).filter(function (n) { return isFinite(n); });
    if (pts.length < 2) return '';
    var lo = Math.min.apply(null, pts), hi = Math.max.apply(null, pts);
    var span = (hi - lo) || 1, W = 100, H = 34;
    var d = pts.map(function (p, i) {
      var x = (i / (pts.length - 1)) * W;
      var y = H - 3 - ((p - lo) / span) * (H - 6);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    var id = 'ncs' + Math.random().toString(36).slice(2, 8);
    return '<svg class="nc-sparkline" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<defs><linearGradient id="' + id + '" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#f472b6"/></linearGradient></defs>' +
      '<path d="' + d + '" fill="none" stroke="url(#' + id + ')" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  /* Where each signal sits on the radar. Angle from the index so they spread
     evenly; distance from momentum, so the things moving fastest sit nearest
     the centre where the eye lands first. */
  function radarPos(i, n, momentum) {
    var ang = (i / Math.max(1, n)) * Math.PI * 2 - Math.PI / 2;
    var r = 46 - (pct(momentum) / 100) * 30;      /* 16%..46% from the middle */
    return { left: (50 + Math.cos(ang) * r).toFixed(2) + '%',
             top:  (50 + Math.sin(ang) * r).toFixed(2) + '%' };
  }

  function trendsPanel(box) {
    if (box.dataset.view === 'trends') return;
    box.dataset.view = 'trends';
    box.className = 'ncx ncx-wide';
    box.innerHTML =
      /* ---- the hero, as it was ---- */
      '<section class="nc-hero">' +
        '<span class="nc-hero-badge" data-t="ts_badge">' + esc(tr('ts_badge')) + '</span>' +
        '<h1 class="nc-hero-title"><span class="nc-gradient-text" data-t="st_trends_h">' +
          esc(tr('st_trends_h')) + '</span></h1>' +
        '<p class="nc-hero-sub" data-t="ts_sub">' + esc(tr('ts_sub')) + '</p>' +
        '<p class="nc-hero-text" data-t="ts_lede">' + esc(tr('ts_lede')) + '</p>' +

        /* ---- the search bar ---- */
        '<div class="nc-search">' +
          '<div class="nc-search-inner">' +
            '<span class="nc-search-icon">' +
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
              'stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/>' +
              '<path d="M20 20l-3.5-3.5"/></svg></span>' +
            '<input class="nc-search-input" id="ncxNiche" type="text" maxlength="80" ' +
              'autocomplete="off" data-tph="st_niche_ph" placeholder="' + esc(tr('st_niche_ph')) + '">' +
            '<button class="nc-btn nc-btn-primary" id="ncxScan" type="button">' +
              '<span data-t="ts_scan">' + esc(tr('ts_scan')) + '</span></button>' +
          '</div>' +
          '<div class="nc-search-hint" data-t="ts_hint">' + esc(tr('ts_hint')) + '</div>' +
          '<div id="ncxErr"></div>' +
        '</div>' +

        /* ---- the niche chips ---- */
        '<div class="nc-chips" id="ncxChips" style="justify-content:center;margin-top:22px">' +
          NICHES.map(function (n) {
            return '<button type="button" class="nc-chip" data-niche="' + esc(n) + '">' + esc(n) + '</button>';
          }).join('') +
        '</div>' +

        /* ---- the two controls the scan actually needs ---- */
        /* NOT .nc-chips. Below 620px the bundle turns that class into a
           horizontal scroller — a swipeable rail, which is the right answer
           for ten niche chips and the wrong one for two controls you have to
           set before pressing Scan. These wrap instead. */
        '<div class="ts-picks">' +
          '<label class="ts-pick"><span data-t="st_when">' + esc(tr('st_when')) + '</span>' +
            '<select id="ncxWhen">' +
              '<option value="week" data-t="st_when_week">' + esc(tr('st_when_week')) + '</option>' +
              '<option value="month" selected data-t="st_when_month">' + esc(tr('st_when_month')) + '</option>' +
              '<option value="season" data-t="st_when_season">' + esc(tr('st_when_season')) + '</option>' +
            '</select></label>' +
          '<label class="ts-pick"><span data-t="st_size">' + esc(tr('st_size')) + '</span>' +
            '<select id="ncxSize">' +
              '<option value="small" selected data-t="st_size_small">' + esc(tr('st_size_small')) + '</option>' +
              '<option value="any" data-t="st_size_any">' + esc(tr('st_size_any')) + '</option>' +
            '</select></label>' +
        '</div>' +

        '<div class="nc-ai-status" id="ncxAi">' +
          '<span class="nc-ai-dot"></span>' +
          '<span data-t="ts_ai">' + esc(tr('ts_ai')) + '</span>' +
          '<span class="nc-muted">·</span>' +
          '<span id="ncxAiWord" data-t="ts_ai_ready">' + esc(tr('ts_ai_ready')) + '</span>' +
        '</div>' +
        '<div id="ncxScanBar"></div>' +
      '</section>' +

      '<div id="ncxRecent"></div>' +

      /* ---- the radar ---- */
      '<section class="nc-anchor" style="margin-top:44px">' +
        '<div class="nc-section-head">' +
          '<h2 class="nc-section-title" data-t="ts_radar">' + esc(tr('ts_radar')) + '</h2>' +
          '<p class="nc-section-sub" data-t="ts_radar_sub">' + esc(tr('ts_radar_sub')) + '</p>' +
        '</div>' +
        '<div class="nc-radar-wrap" id="ncxRadar">' +
          '<div class="nc-radar-ring-outer"></div>' +
          /* The range rings. The bundle draws these from an array of four
             radii into an inline SVG; that SVG did not come across with the
             rest of the markup, so this radar has always been one thin
             circle with a cone in it. At 470px in the page you read that as
             plain; at 870px filling a monitor you read it as unfinished, and
             it is also the only thing on the dial that says what "closer to
             the middle means moving faster" is measuring against. Same four
             radii as the bundle, same dashed innermost. */
          '<svg class="nc-radar-grid" viewBox="0 0 200 200" aria-hidden="true">' +
            '<circle cx="100" cy="100" r="74"/>' +
            '<circle cx="100" cy="100" r="50"/>' +
            '<circle cx="100" cy="100" r="26" stroke-dasharray="3 5"/>' +
            '<line x1="100" y1="2" x2="100" y2="198"/>' +
            '<line x1="2" y1="100" x2="198" y2="100"/>' +
          '</svg>' +
          '<div class="nc-radar-sweep-wrap"><div class="nc-radar-sweep"></div>' +
            '<div class="nc-radar-beam"></div></div>' +
          '<div class="nc-radar-center"></div>' +
        '</div>' +
        '<div class="nc-radar-hint" id="ncxRadarHint" data-t="ts_radar_idle">' + esc(tr('ts_radar_idle')) + '</div>' +
      '</section>' +

      '<div id="ncxOut">' +
        '<div class="nc-empty" style="margin-top:34px">' +
          '<div class="nc-empty-title" data-t="ts_empty_h">' + esc(tr('ts_empty_h')) + '</div>' +
          '<div class="nc-empty-text" data-t="ts_empty_p">' + esc(tr('ts_empty_p')) + '</div>' +
        '</div>' +
      '</div>';

    var niche = $('#ncxNiche', box), out = $('#ncxOut', box), errBox = $('#ncxErr', box);
    var radar = $('#ncxRadar', box), radarHint = $('#ncxRadarHint', box);
    var aiPill = $('#ncxAi', box), aiWord = $('#ncxAiWord', box), barHost = $('#ncxScanBar', box);

    /* Their own category, so the box is not empty on a page whose whole job is
       to answer "what should I make". */
    var hadNiche = keepBoxes(box, 'trends', ['ncxNiche', 'ncxWhen', 'ncxSize'], $('.ts-picks', box), null, 'nc-chip');
    if (!hadNiche && window.NC_CATEGORY && window.NC_CATEGORY.seed) {
      niche.value = window.NC_CATEGORY.seed() || '';
    }
    try {
      var carried = sessionStorage.getItem('nc_trend_niche');
      if (carried) { niche.value = carried; sessionStorage.removeItem('nc_trend_niche'); niche.dispatchEvent(new Event('input')); }
    } catch (e) {}

    function setAi(state, key) {
      aiPill.className = 'nc-ai-status' + (state ? ' nc-ai-status-' + state : '');
      aiWord.setAttribute('data-t', key);
      aiWord.textContent = tr(key);
    }
    function err(msg) {
      errBox.innerHTML = msg
        ? '<div class="nc-search-error"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" ' +
          'stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 8v5M12 17h.01"/>' +
          '<circle cx="12" cy="12" r="9"/></svg>' + esc(msg) + '</div>'
        : '';
    }

    /* The scan meter. Its steps are honest about what is happening — pass one,
       pass two, drawing — rather than a bar that fills on a timer and sits at
       90% waiting, which is the thing that makes a wait feel broken. */
    function meter(step, key) {
      barHost.innerHTML = step < 0 ? '' :
        '<div class="nc-scan-status">' +
          '<div class="nc-scan-message"><span class="nc-spinner"></span>' + esc(tr(key)) + '</div>' +
          '<div class="nc-scan-track"><div class="nc-scan-fill" style="width:' + step + '%"></div></div>' +
          '<div class="nc-scan-secs" style="margin-top:10px;font-size:.8rem;text-align:center;color:var(--nc-soft)"></div>' +
        '</div>';
      tick();
    }

    /* ---- STOPPING A SCAN --------------------------------------------------
       `scan` is the one running, or null. An answer that arrives after it was
       stopped has nothing to land on: the race below is already over. What
       was sent cannot be called back and has been counted, so it is kept when it
       comes (see find). The second request is never made. */
    var scan = null, STOPPED = {};
    function scanStop() { if (scan) scan.end(STOPPED); stageClose(); }
    stopScan = scanStop;
    function tick() {
      var s = barHost.querySelector('.nc-scan-secs');
      if (s && scan) s.textContent = tr('ts_secs').replace('{s}', Math.round((Date.now() - scan.t0) / 1000));
    }

    /* ---- THE SCAN, FULL SCREEN --------------------------------------------
       The radar, the hint under it and the step meter move into one fixed
       stage for the length of a scan, and go back where they came from
       afterwards.

       MOVED, not copied. draw() repopulates this exact radar node by
       reference — `radar` is captured once, above — so a clone would mean the
       signals landing on the copy that is no longer on screen while the one
       filling the window stayed empty.

       Moving nodes is safe here in a way it would not be fifty lines either
       side of this file: the whole .ncx-wide panel is innerHTML written by
       this file, so these are our own three divs. Nothing in the bundle holds
       a ref to them, and the three variables above hold them by reference and
       go on working from wherever they are.

       Each one is marked with a comment node where it used to be, rather than
       its old parent and index being written down. "Put it back at the end of
       its old parent" is wrong for all three — the hint has #ncxOut after it
       and the meter sits between the form and the cards — and remembering a
       nextSibling is wrong too, because the radar's nextSibling IS the hint,
       so restoring in the order they were taken would try to insert the radar
       before a node that is not back in the document yet. A marker cannot get
       that wrong: whatever happens in between, it is still sitting in the
       exact gap the node left. */
    var stage = null, stageBack = [], stageScroll = 0;

    function stageKey(e) { if (e.key === 'Escape') scanStop(); }

    function stageOpen(what) {
      if (stage) return;
      stageScroll = window.scrollY || window.pageYOffset || 0;

      stage = document.createElement('div');
      stage.id = 'ncxScanStage';
      stage.setAttribute('role', 'dialog');
      stage.setAttribute('aria-modal', 'true');
      stage.setAttribute('aria-label', tr('ts_radar'));

      /* A way out of a full-screen thing, always, and it stops the scan. It
         used to hand the screen back and leave the scan running, with the Scan
         button dead until it landed: reported as "closing it left the button
         disabled". */
      var exit = document.createElement('button');
      exit.type = 'button';
      exit.className = 'ncxs-out';
      exit.setAttribute('data-t', 'ui_cancel');
      exit.textContent = tr('ui_cancel');
      exit.addEventListener('click', scanStop);

      var tag = document.createElement('div');
      tag.className = 'ncxs-niche';
      tag.textContent = what;

      stage.appendChild(exit);
      stage.appendChild(tag);

      stageBack = [radar, radarHint, barHost].map(function (n) {
        var mark = document.createComment('ncx-scan-stage');
        n.parentNode.insertBefore(mark, n);
        stage.appendChild(n);
        return { node: n, mark: mark };
      });

      document.body.appendChild(stage);
      document.documentElement.setAttribute('data-ncxscan', '1');
      document.addEventListener('keydown', stageKey);
      exit.focus();
    }

    function stageClose() {
      if (!stage) return;
      stageBack.forEach(function (s) {
        /* Guarded because the marker can legitimately be gone: anything that
           rewrote the innerHTML of a parent while the stage was up took its
           marker with it, and putting the node back is then not possible.
           Dropping it is better than throwing halfway through and leaving
           the rest of the page's furniture inside a stage that is about to
           be removed. */
        if (s.mark.parentNode) s.mark.parentNode.replaceChild(s.node, s.mark);
      });
      stageBack = [];
      document.removeEventListener('keydown', stageKey);
      document.documentElement.removeAttribute('data-ncxscan');
      stage.remove();
      stage = null;
      /* overflow:hidden on html while the stage was up collapsed the page's
         scroll range, which drops the offset. Put it back, or pressing Close
         lands you at the top of the page you were halfway down. */
      window.scrollTo(0, stageScroll);
    }

    function paintRecent() {
      var host2 = $('#ncxRecent', box), all = recentNiches();
      if (!host2) return;
      if (!all.length) { host2.innerHTML = ''; return; }
      host2.innerHTML =
        '<div class="nc-section-head" style="margin-top:34px">' +
          '<h2 class="nc-section-title" style="font-size:1rem" data-t="ts_recent">' +
            esc(tr('ts_recent')) + '</h2></div>' +
        '<div class="nc-recent">' + all.map(function (r) {
          return '<button type="button" class="nc-recent-chip" data-niche="' + esc(r.n) + '">' +
            esc(r.n) + '<span class="nc-recent-time">' + esc(ago(r.at)) + '</span></button>';
        }).join('') + '</div>';
      wireNiches(host2);
    }
    function ago(at) {
      try { return (typeof window.ncAgo === 'function') ? window.ncAgo(at) : ''; }
      catch (e) { return ''; }
    }

    function wireNiches(scope) {
      scope.querySelectorAll('[data-niche]').forEach(function (b) {
        b.addEventListener('click', function () {
          niche.value = b.dataset.niche;
          $('#ncxChips', box).querySelectorAll('.nc-chip').forEach(function (c) {
            c.classList.toggle('nc-chip-active', c.dataset.niche === b.dataset.niche);
          });
          $('#ncxScan', box).click();
        });
      });
    }
    wireNiches($('#ncxChips', box));
    paintRecent();

    niche.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); $('#ncxScan', box).click(); }
    });

    /* ONE SCAN, PAID FOR ONCE. Cancel and the time limit stop the waiting, not
       the scan: it has been counted, and for some it is the only live one this
       week. So the answer is kept, and the same words asked again join it. */
    function find(key, t, when, size) {
      if (scanOn[key]) return scanOn[key];
      var code = nowLang(), p = scanOn[key] = passOne(t, when, size);
      p.then(function (found) {
        delete scanOn[key];
        if (scanCache[key] || !found.length) return;
        scanCache[key] = { trends: found, extra: null, at: Date.now(), lang: code };
        /* Somebody is still waiting for it, and the click below goes on. */
        if (scan && scan.key === key) return;
        rememberNiche(t);
        if (box.dataset.view !== 'trends' || !$('#ncxRecent', box)) return;
        if (!errBox.isConnected) return;
        paintRecent();
        if (!scan) note('Your scan is ready. It is under your recent scans.');
      }, function () { delete scanOn[key]; });
      return p;
    }
    function note(text) { errBox.innerHTML = '<p style="margin:10px 0 0;font-size:.86rem;line-height:1.5;opacity:.85">' + esc(text) + '</p>'; }

    $('#ncxScan', box).addEventListener('click', async function () {
      var t = (niche.value || '').trim();
      if (!t) { err(tr('st_scan_need')); niche.focus(); return; }
      if (typeof window.ncAsk !== 'function') { err(tr('st_no_ai')); return; }
      var when = $('#ncxWhen', box).value, size = $('#ncxSize', box).value;
      /* THE LANGUAGE IS PART OF WHAT WAS ASKED FOR.
         Without it in the key, scanning "football" in English and then
         switching to Portuguese and scanning the same niche again replayed
         the English answer out of this cache and never reached the model —
         so the one action that should obviously have fixed the language
         was the one action guaranteed not to. */
      var key = t.toLowerCase() + '|' + when + '|' + size + '|' + nowLang();
      err('');
      var btn = this;

      /* Without its second half it is not finished: that half is asked for again. */
      var had = scanCache[key];
      if (had && had.extra) { draw(had, t); return; }

      if (scan) return;
      btn.disabled = true;
      var me = scan = { t0: Date.now(), key: key };
      var halt = new Promise(function (go, no) { me.end = no; });
      halt.catch(function () {});
      var late = setTimeout(function () { me.end(new Error(tr('ts_slow'))); }, window.__ncScanWait || 90000);
      var beat = setInterval(tick, 1000);
      setAi('scanning', 'ts_ai_scanning');
      /* Both of these put the attribute back, because both are a plain key
         with nothing to interpolate — so the dictionary pass re-translating
         them on a language change is exactly right, and is cheaper than this
         file noticing. Only the line with a count in it opts out. */
      radarHint.setAttribute('data-t', 'ts_radar_scanning');
      radarHint.textContent = tr('ts_radar_scanning');
      /* Before the meter, so the first step is painted on the stage rather
         than into the page and then moved a frame later. */
      stageOpen(t);
      meter(30, 'ts_step1');
      try {
        var found = had ? had.trends : await Promise.race([find(key, t, when, size), halt]);
        clearTimeout(late);
        if (!found.length) throw new Error(tr('st_scan_none'));
        meter(70, 'ts_step2');
        /* Pass two is allowed to fail. What it adds is worth having and is
           not worth losing pass one over, so its result is optional and the
           draw below simply leaves those sections out. */
        var extra = null;
        try {
          extra = await Promise.race([passTwo(t, found), halt,
            new Promise(function (go) { late = setTimeout(go, window.__ncScanWait || 45000, null); })]);
        } catch (e2) { if (e2 === STOPPED) throw e2; extra = null; }
        meter(100, 'ts_step3');
        /* The language goes on the result, not in a variable beside it, so a
           replay out of scanCache knows what language the words it is handing
           back are in. */
        var res = Object.assign({}, had, { trends: found, extra: extra, at: Date.now(), lang: had ? had.lang : nowLang() });
        scanCache[key] = res;
        rememberNiche(t);
        draw(res, t);
        setAi('done', 'ts_ai_done');
        /* draw() has just put the signals on the radar that is still filling
           the window, and the landing is the one moment on this screen worth
           watching — .nc-radar-point-enter is a half-second pop per signal.
           Handing the page back on the same frame would throw it away. Held
           only if the stage is still up: pressing Close during the scan has
           already given the screen back, and this must not take it again. */
        if (stage) await new Promise(function (r) { setTimeout(r, 1600); });
        /* Counted HERE, on an answer that arrived, rather than on the press.
           A scan that failed is not a scan, and paying for it would be the
           counter lying in the other direction. */
        try { if (typeof window.logSkill === 'function') window.logSkill('trend_scan'); } catch (e) {}
        try { if (typeof window.addPts === 'function') window.addPts(5); } catch (e) {}
        try {
          if (typeof window.saveHist === 'function') {
            window.saveHist('Trend Spotter', t, found.slice(0, 3).map(function (x) {
              return '• ' + (x.name || '');
            }).join('\n'));
          }
        } catch (e) {}
      } catch (e) {
        if (e === STOPPED) { setAi('', 'ts_ai_ready'); note('Stopped. What it finds is kept under your recent scans.'); }
        else if (e && e.calm) { errBox.textContent = e.message; setAi('', 'ts_ai_ready'); }
        else { err((e && e.message) || tr('st_no_reach')); setAi('error', 'ts_ai_error'); }
        radarHint.setAttribute('data-t', 'ts_radar_idle');
        radarHint.textContent = tr('ts_radar_idle');
      }
      clearTimeout(late); clearInterval(beat);
      scan = null;
      meter(-1);
      stageClose();
      btn.disabled = false;
    });

    /* ---- THE RESULTS, WHEN THE LANGUAGE CHANGES UNDERNEATH THEM -----------
       Reported as "you didn't translate the results of the Trend Spotter
       page", with a screenshot of a Portuguese page whose results were in
       English. Scanning in Portuguese was never the problem — the prompt has
       carried langNote() all along and the model answers in the right
       language. The problem is scanning FIRST and switching the language
       AFTER, which is what the screenshot showed, and what reproduces it
       exactly:

         the subtitle, "Impulso", "Encaixa-te", "Abrir"   translated
         "Rising in Football", the HOT / GAP pills         still English
         the trend names and categories                    still English
         the radar line                                    reset to "idle"

       Three different causes wearing one coat. The ones that worked carry a
       data-t and the dictionary pass rewrites them. The heading and the
       pills are built from a template — tr('ts_found') with the niche
       substituted in, tr('ts_b_' + badge) with a key that only exists at
       runtime — so there is no attribute for the pass to act on and they
       keep whatever language they were built in. The radar line was the
       opposite failure and is fixed where it is set, above.

       And the trend names are not ours at all. They are the model's
       sentences, so no dictionary can touch them.

       applyLang() fires nc-lang for exactly this case — its own comment says
       so, "for the handful of strings a page builds itself out of a template
       and a number, which the dictionary pass cannot rebuild". This file
       never listened. Now it rebuilds everything it owns from the scan it
       already has, which is free and instant, and then asks for the model's
       sentences to be translated, which is one small call with no search
       behind it. A re-scan would also have produced the right language, but
       it would have produced DIFFERENT TRENDS: the cards and the signals on
       the radar would all change places because somebody picked a language,
       which is not what "translate this" means. */
    function scanText(res, put) {
      var i = 0, got = [];
      function slot(get, set) {
        var v = get();
        if (typeof v !== 'string' || !v) return;
        if (put) { if (typeof put[i] === 'string' && put[i]) set(put[i]); }
        else got.push(v);
        i++;
      }
      (res.trends || []).forEach(function (it) {
        ['name', 'category', 'why', 'angle'].forEach(function (k) {
          slot(function () { return it[k]; }, function (v) { it[k] = v; });
        });
      });
      var x = res.extra || {};
      /* .name on a platform is "YouTube", and .platform on a trend is too —
         neither is a word anybody translates. .badge is worse than untouchable:
         the code switches on it to pick the pill's colour, and the prompt
         already says it stays English for that reason. */
      (x.platforms || []).forEach(function (p) {
        slot(function () { return p.note; }, function (v) { p.note = v; });
      });
      (x.hooks || []).forEach(function (h, n) {
        slot(function () { return x.hooks[n]; }, function (v) { x.hooks[n] = v; });
      });
      (x.opps || []).forEach(function (o) {
        ['title', 'why'].forEach(function (k) {
          slot(function () { return o[k]; }, function (v) { o[k] = v; });
        });
      });
      return got;
    }

    var langBusy = false;
    async function retranslate() {
      var code = nowLang(), name = langNameOf(code);
      if (!lastScan || langBusy || !name || code === lastScanLang) return;

      /* The furniture first, and without asking anybody. Headings, pills and
         the radar line are this file's own strings; rebuilding them from the
         scan already in hand costs nothing and happens on the same frame the
         language changed. Whatever the model says below, this much is right
         immediately. */
      draw(lastScan, lastNiche);

      /* ALWAYS TRANSLATE FROM WHAT THE MODEL ACTUALLY WROTE, never from the
         last translation. The original strings ride along on the result from
         the first time this runs, which buys two things: going back to the
         language of the scan restores its exact words for free and without a
         call, and going English to Portuguese to French is one translation
         rather than a translation of a translation. Measured before this was
         here: en, then pt, then back to en came back as the Portuguese put
         through the model a second time, not as the sentences it started
         with. */
      var base = lastScan.base, baseLang = lastScan.baseLang || lastScan.lang;
      if (base && baseLang === code) {
        var back = JSON.parse(JSON.stringify(lastScan));
        scanText(back, base);
        back.lang = code;
        draw(back, lastNiche);
        return;
      }

      if (typeof window.ncAsk !== 'function') return;
      var src = base || scanText(lastScan);
      if (!src.length) return;

      langBusy = true;
      setAi('scanning', 'ts_ai_scanning');
      try {
        var raw = await window.ncAsk(
          'Translate each string in this JSON array into ' + name + '. ' +
          'Keep the array the same length and the same order. Leave names of ' +
          'people, places, teams, games, channels and platforms as they are. ' +
          'Translate the words around them. Do not explain and do not add ' +
          'anything.\n\n' +
          'Answer with ONE line of JSON and nothing else:\n' +
          '{"out":[<the strings, translated, in the same order>]}\n\n' +
          JSON.stringify(src),
          { maxTokens: 1800 });
        var body = (raw && typeof raw === 'object') ? (raw.text || '') : String(raw || '');
        var m = body.match(/\{[\s\S]*\}/);
        var out = m && JSON.parse(m[0]).out;
        /* Same length or nothing. scanText writes back by position, so a short
           answer would put a trend's category into the next trend's name and
           quietly scramble every card after the one the model dropped. */
        if (out && out.length === src.length) {
          /* ON A COPY. lastScan is the very object sitting in scanCache under
             a key that now ends in the language it was fetched in, so
             translating it in place would leave the English key holding
             Portuguese words — and scanning that niche again in English would
             replay them. The cache keeps what the model actually said; the
             screen gets the translation. */
          var copy = JSON.parse(JSON.stringify(lastScan));
          if (!copy.base) { copy.base = src; copy.baseLang = baseLang || lastScanLang; }
          scanText(copy, out);
          copy.lang = code;
          draw(copy, lastNiche);
        }
        setAi('done', 'ts_ai_done');
      } catch (e) {
        /* A translation that did not arrive leaves readable results in the
           language they were written in, which is the state this started in
           and is not worth an error box over. */
        setAi('done', 'ts_ai_done');
      }
      langBusy = false;
    }

    /* Replaced rather than added, because this panel is rebuilt on every
       visit to the route and each rebuild closes over a new draw(). Left to
       accumulate, the fifth visit would translate five times. */
    removeEventListener('nc-lang', langHook);
    langHook = retranslate;
    addEventListener('nc-lang', langHook);

    /* ---- PASS ONE: what is rising, grounded in live search ---------------- */
    async function passOne(t, when, size) {
      var raw = await window.ncAsk(
        'You are finding what is genuinely rising RIGHT NOW on YouTube, TikTok and Shorts ' +
        'inside one niche, for a teenage creator.' + catNote() + '\n\n' +
        'The niche, exactly as the creator typed it: "' + t + '"\n' +
        'Window: what has been rising over the last ' +
          (when === 'week' ? 'week' : when === 'season' ? 'three months' : 'month') + '.\n' +
        'Channel size: ' + (size === 'small' ? 'small — under about 10,000 subscribers, so only ' +
          'suggest things a small channel can actually reach' : 'any size') + '.\n\n' +
        'EVERY trend must be about "' + t + '" itself. Not the broader category it belongs to, ' +
        'not a neighbouring hobby, not a general platform trend that happens to be popular. ' +
        'If you cannot find six real ones inside that niche, return fewer — an honest three ' +
        'beats six padded out with things from somewhere else.\n\n' +
        'ONE WORD CAN MEAN TWO THINGS. "Football" is association football (soccer) unless the ' +
        'creator wrote American football or NFL' + (usa() ? ', or the results are plainly about the NFL' : '') + '. Decide which meaning is meant, ' +
        'and ignore every search result about the other one.\n\n' +
        'Use the search results you have. Do not invent view counts or dates. Every name, number ' +
        'and event you mention must be in one of them. In "src" put the full web address of each ' +
        'result the trend comes from, copied exactly. If none of them supports it, leave the trend out.\n\n' +
        'For each one, judge three things on a 0-100 scale and be willing to use the low end:\n' +
        '  momentum   — how fast it is climbing right now\n' +
        '  crowding   — how thoroughly the big channels have already covered it. ' +
        'HIGH crowding is BAD news for a small channel, so say so honestly rather than ' +
        'marking everything low to be encouraging.\n' +
        '  fit        — how well a channel of this size could actually make it\n\n' +
        'Answer with ONE line of JSON and nothing else:\n' +
        '{"trends":[{"emoji":"<one emoji>","name":"<max 7 words>",' +
        '"category":"<1-2 words>","badge":"<hot|rising|breakout|opportunity>",' +
        '"why":"<why it is moving, from what you found, max 20 words>",' +
        '"momentum":<0-100>,"crowding":<0-100>,"fit":<0-100>,' +
        '"series":[<7 numbers, oldest to newest, the shape of its rise>],' +
        '"platform":"<YouTube|TikTok|Shorts|Instagram>",' +
        '"angle":"<one video this creator could make from it, max 16 words>",' +
        '"src":["<web address of the result it comes from>" …up to 2]}]}\n' +
        'The "badge" value stays one of those four English words whatever language the rest ' +
        'is in — the page colours the pill from it.' + langNote(),
        /* searchQuery is what actually goes to the search engine. The prompt
           above is three hundred lines of instructions and is useless as a
           query; this is the question a person would type. It also keys the
           worker's cache, so the whole class scanning "minecraft" after school
           pays for one search between them. */
        { search: true, maxTokens: 2000,
          /* "<niche> news trending", not the video keyword soup this used to
             send. The old query was `ronaldo trending videos this month
             youtube tiktok shorts`, which asks a search engine for VIDEOS
             ABOUT RONALDO — so Brave returned exactly that: TikTok
             compilation pages, "Ronaldo Short Videos", his own channel. A
             scan then described viral skill clips while the actual story of
             the week went unmentioned. Reported with that example, and
             reproduced against the live Worker:

               ronaldo trending videos this month youtube tiktok shorts
                 -> TikTok compilations -> "viral skills and hat-tricks"
               ronaldo news trending
                 -> ESPN, MARCA -> "retired from international football"

             Checked on a format niche too, because the worry with a newsy
             query is losing the trends that are a video style rather than an
             event: "minecraft news trending" returned the Switch 2 version
             announcement from GameRant, not listicles. Both get real news. */
          searchQuery: plainWord(t) + ' news trending',
          /* The second shape. News finds events; this finds the formats —
             the sound, the edit, the challenge that is everywhere and that
             nobody has written an article about yet. On "minecraft" the news
             query returned the Switch 2 announcement and this one returned
             the "Chicken Jockey" challenge: both real, only one of them
             news, and a trend scanner that sees only one is half a product.
             The Worker runs both and merges them on URL.

             SENT ALWAYS, RUN AT THE WORKER'S DISCRETION. Two shapes cost two
             of Brave's 2,000 free queries a month, so this is 1,000 scans
             rather than 2,000. The Worker counts what it spends and asks
             only the news shape once the month is down to its reserve —
             a thinner scan instead of a dead one. Nothing here changes when
             that happens, and nothing should: the page does not know the
             allowance and must not be trusted to ration it. /health on the
             AI worker reports which mode it is in. */
          searchQuery2: plainWord(t) + ' tiktok trend viral',
          /* The window the reader picked, as a date filter rather than words
             in the query. Brave ranks on authority by default and hands back
             the evergreen pages — a player's ESPN hub, a game's wiki — which
             is the worst possible grounding for what is exploding today.
             Three months has no named value, so it goes as a range. */
          freshness: when === 'week' ? 'pw'
                   : when === 'season' ? (function () {
                       var d = new Date(), to = d.toISOString().slice(0, 10);
                       d.setDate(d.getDate() - 90);
                       return d.toISOString().slice(0, 10) + 'to' + to;
                     }())
                   : 'pm' });
      if (raw && raw.err) throw Object.assign(new Error(raw.err), { calm: raw.care });
      var body = (raw && typeof raw === 'object') ? (raw.text || '') : String(raw || '');
      var m = body.match(/\{[\s\S]*\}/);
      if (!m) throw new Error(tr('st_scan_shape'));
      var list = (JSON.parse(m[0]) || {}).trends || [];
      list = list.slice(0, 6);
      /* Carried on the trends themselves because that is what the cache and
         the redraw keep; a scan restored from Recent Scans then still says
         whether it saw the web. */
      list.forEach(function (x) {
        x.sources = raw && raw.sources;
        x.from = matched(x.src, x.sources);
        x.ungrounded = !!(raw && raw.searchFailed);
        x.ungroundedWhy = (raw && raw.searchFailedWhy) || '';
      });
      /* The ones with an article behind them first. */
      return list.filter(function (x) { return x.from.length; }).concat(list.filter(function (x) { return !x.from.length; }));
    }

    /* ---- PASS TWO: what to actually make of them -------------------------- */
    async function passTwo(t, found) {
      var names = found.map(function (x) { return '- ' + (x.name || ''); }).join('\n');
      var raw = await window.ncAsk(
        'A teenage creator in the niche "' + t + '" has just been shown these rising trends:\n' +
        names + '\n\n' + catNote() + '\n' +
        'Turn them into something they can act on today.\n\n' +
        'The opportunities are the ones where something is climbing and the big channels ' +
        'have NOT covered it properly yet — a gap, not just a popular thing.\n' +
        'The hooks are first lines said out loud, not titles.\n\n' +
        'Answer with ONE line of JSON and nothing else:\n' +
        '{"hooks":["<first line, max 14 words>", …up to 4],' +
        '"opps":[{"title":"<max 9 words>","why":"<the gap, max 22 words>",' +
        '"hot":<true|false>} …up to 3],' +
        '"platforms":[{"name":"<YouTube|TikTok|Shorts|Instagram>","icon":"<one emoji>",' +
        '"note":"<why this niche does well there, max 14 words>","best":<true|false>} …up to 3]}' +
        langNote(),
        { maxTokens: 1200 });
      if (raw && raw.err) return null;
      var body = (raw && typeof raw === 'object') ? (raw.text || '') : String(raw || '');
      var m = body.match(/\{[\s\S]*\}/);
      return m ? JSON.parse(m[0]) : null;
    }

    /* ---- DRAW ------------------------------------------------------------- */
    function draw(res, t) {
      lastScan = res;
      lastNiche = t;
      lastScanLang = res.lang || nowLang();
      var list = res.trends, extra = res.extra || {};

      /* the radar, repopulated */
      radar.querySelectorAll('.nc-radar-point').forEach(function (p) { p.remove(); });
      list.forEach(function (it, i) {
        var p = radarPos(i, list.length, it.momentum);
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'nc-radar-point nc-radar-point-enter';
        el.style.left = p.left; el.style.top = p.top;
        el.style.animationDelay = (i * 90) + 'ms';
        el.innerHTML =
          '<span class="nc-radar-tooltip">' + esc(it.name || '') + '</span>' +
          '<span class="nc-radar-dot"></span>' +
          '<span class="nc-radar-label">' + esc((it.name || '').split(' ').slice(0, 3).join(' ')) + '</span>';
        el.addEventListener('click', function () { openModal(it); });
        radar.appendChild(el);
      });
      /* THE data-t HAS TO GO, and leaving it on is how the count disappeared.
         This element is built carrying data-t="ts_radar_idle", and the
         dictionary pass re-runs on every language change and whenever the DOM
         grows — so it wrote "idle · waiting for a niche" straight back over
         "2 signals in football" the moment anything else on the page moved.
         Reported as the radar saying it was idle while a full set of results
         sat underneath it.

         Removing it rather than setting it to ts_radar_found, because that
         value is a template: the pass does not know {n} or {q} and would
         print the placeholders. The language change below rebuilds this line
         instead, which is the only thing that can fill them in. */
      radarHint.removeAttribute('data-t');
      radarHint.textContent = tr('ts_radar_found').replace('{n}', list.length).replace('{q}', t);

      var html =
        '<div class="nc-section-head" style="margin-top:44px">' +
          '<h2 class="nc-section-title">' + esc(tr('ts_found').replace('{q}', t)) + '</h2>' +
          '<p class="nc-section-sub" data-t="ts_found_sub">' + esc(tr('ts_found_sub')) + '</p>' +
        '</div>' +
        '<div class="nc-trend-grid">' + list.map(function (it, i) {
          var badge = BADGES[String(it.badge || '').toLowerCase()] ? String(it.badge).toLowerCase() : 'rising';
          return '<div class="nc-card nc-card-hover nc-trend-card nc-card-clickable" data-i="' + i + '">' +
            '<div class="nc-trend-top">' +
              '<span class="nc-trend-emoji">' + esc(it.emoji || '📈') + '</span>' +
              '<div class="nc-trend-badges">' +
                '<span class="nc-badge nc-badge-' + badge + '">' + esc(tr('ts_b_' + badge) || badge) + '</span>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="nc-trend-name">' + esc(it.name || '') + '</div>' +
              '<div class="nc-trend-category">' + esc(it.category || '') + '</div>' +
            '</div>' +
            sparkline(it.series) +
            '<div class="nc-trend-metrics">' +
              '<div class="nc-metric"><div class="nc-metric-value">' + pct(it.momentum) + '</div>' +
                '<div class="nc-metric-label" data-t="ts_m_mom">' + esc(tr('ts_m_mom')) + '</div></div>' +
              '<div class="nc-metric"><div class="nc-metric-value">' + pct(it.fit) + '</div>' +
                '<div class="nc-metric-label" data-t="ts_m_fit">' + esc(tr('ts_m_fit')) + '</div></div>' +
            '</div>' +
            '<div class="nc-bar-row">' +
              '<span class="nc-bar-meta" data-t="ts_m_crowd">' + esc(tr('ts_m_crowd')) + '</span>' +
              '<span class="nc-bar-track"><span class="nc-bar-fill nc-bar-fill-pink" ' +
                'style="width:' + pct(it.crowding) + '%"></span></span>' +
              '<span class="nc-bar-value">' + pct(it.crowding) + '</span>' +
            '</div>' +
            fromHTML(it) +
            '<div class="nc-trend-foot">' +
              '<span class="nc-tag">' + esc(it.platform || '') + '</span>' +
              '<button type="button" class="nc-btn nc-btn-soft nc-btn-sm" data-open="' + i + '" ' +
                'data-t="ts_open">' + esc(tr('ts_open')) + '</button>' +
            '</div>' +
          '</div>';
        }).join('') + '</div>';

      if (extra.platforms && extra.platforms.length) {
        html += '<div class="nc-section-head" style="margin-top:40px">' +
            '<h2 class="nc-section-title" data-t="ts_where">' + esc(tr('ts_where')) + '</h2></div>' +
          '<div class="nc-platform-grid">' + extra.platforms.slice(0, 3).map(function (p) {
            return '<div class="nc-card nc-platform-card' + (p.best ? ' nc-platform-best' : '') + '">' +
              '<div class="nc-platform-name"><span class="nc-platform-icon">' + esc(p.icon || '▶') + '</span>' +
                esc(p.name || '') +
                (p.best ? ' <span class="nc-badge nc-badge-opportunity">' + esc(tr('ts_best')) + '</span>' : '') +
              '</div>' +
              '<div class="nc-muted" style="font-size:.84rem;line-height:1.5">' + esc(p.note || '') + '</div>' +
            '</div>';
          }).join('') + '</div>';
      }

      if (extra.hooks && extra.hooks.length) {
        html += '<div class="nc-section-head" style="margin-top:40px">' +
            '<h2 class="nc-section-title" data-t="ts_hooks">' + esc(tr('ts_hooks')) + '</h2>' +
            '<p class="nc-section-sub" data-t="ts_hooks_sub">' + esc(tr('ts_hooks_sub')) + '</p></div>' +
          '<div class="nc-hooks-grid">' + extra.hooks.slice(0, 4).map(function (h) {
            return '<div class="nc-card nc-hook-card"><span class="nc-hook-quote">&ldquo;</span>' +
              '<span>' + esc(h) + '</span></div>';
          }).join('') + '</div>';
      }

      if (extra.opps && extra.opps.length) {
        html += '<div class="nc-section-head" style="margin-top:40px">' +
            '<h2 class="nc-section-title" data-t="ts_opps">' + esc(tr('ts_opps')) + '</h2>' +
            '<p class="nc-section-sub" data-t="ts_opps_sub">' + esc(tr('ts_opps_sub')) + '</p></div>' +
          '<div class="nc-grid-2">' + extra.opps.slice(0, 3).map(function (o) {
            return '<div class="nc-card nc-opp-card' + (o.hot ? ' nc-opp-card-hot' : '') + '">' +
              '<div class="nc-opp-title">' + esc(o.title || '') + '</div>' +
              '<div class="nc-muted" style="font-size:.86rem;line-height:1.55">' + esc(o.why || '') + '</div>' +
            '</div>';
          }).join('') + '</div>';
      }

      /* Every card names its own article now. The list under them is for a scan
         kept from before that, and for one where no card could name any. */
      if (!list.some(function (x) { return x.from && x.from.length; })) html += sourcesHTML(list[0] && list[0].sources);
      /* Prepended, so it is the first thing read rather than the last. */
      out.innerHTML = groundNote(list[0] && list[0].ungrounded,
                                 list[0] && list[0].ungroundedWhy) + html;

      out.querySelectorAll('[data-open]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          openModal(list[+b.dataset.open]);
        });
      });
      out.querySelectorAll('.nc-trend-card').forEach(function (c) {
        c.addEventListener('click', function (e) { if (!e.target.closest('a')) openModal(list[+c.dataset.i]); });
      });
    }

    /* ---- THE DETAIL MODAL, which the bundle also styled and never opened --- */
    function openModal(it) {
      if (!it) return;
      var back = document.createElement('div');
      back.className = 'nc-modal-backdrop';
      var badge = BADGES[String(it.badge || '').toLowerCase()] ? String(it.badge).toLowerCase() : 'rising';
      back.innerHTML =
        '<div class="nc-modal" role="dialog" aria-modal="true" aria-labelledby="ncxModalName">' +
          '<button type="button" class="nc-btn nc-btn-icon nc-modal-close" aria-label="' +
            esc(tr('ts_close')) + '">&times;</button>' +
          '<div class="nc-modal-head">' +
            '<span class="nc-trend-emoji">' + esc(it.emoji || '📈') + '</span>' +
            '<div><div class="nc-modal-title" id="ncxModalName">' + esc(it.name || '') + '</div>' +
              '<div class="nc-trend-category">' + esc(it.category || '') + '</div></div>' +
            '<span class="nc-badge nc-badge-' + badge + '">' + esc(tr('ts_b_' + badge) || badge) + '</span>' +
          '</div>' +
          '<div class="nc-modal-section">' +
            '<div class="nc-modal-section-title" data-t="ts_why">' + esc(tr('ts_why')) + '</div>' +
            '<p class="nc-soft">' + esc(it.why || '') + '</p>' + fromHTML(it) +
          '</div>' +
          '<div class="nc-modal-section">' +
            '<div class="nc-modal-section-title" data-t="ts_numbers">' + esc(tr('ts_numbers')) + '</div>' +
            ['momentum', 'crowding', 'fit'].map(function (k, n) {
              return '<div class="nc-bar-row" style="margin-top:8px">' +
                '<span class="nc-bar-meta">' + esc(tr(['ts_m_mom', 'ts_m_crowd', 'ts_m_fit'][n])) + '</span>' +
                '<span class="nc-bar-track"><span class="nc-bar-fill ' +
                  ['', 'nc-bar-fill-pink', 'nc-bar-fill-cyan'][n] + '" style="width:' + pct(it[k]) + '%"></span></span>' +
                '<span class="nc-bar-value">' + pct(it[k]) + '</span></div>';
            }).join('') +
          '</div>' +
          '<div class="nc-modal-section">' +
            '<div class="nc-modal-section-title" data-t="ts_make">' + esc(tr('ts_make')) + '</div>' +
            '<p class="nc-soft">' + esc(it.angle || '') + '</p>' +
          '</div>' +
          '<div class="nc-modal-actions">' +
            '<button type="button" class="nc-btn nc-btn-primary" data-go="ideas" data-t="st_to_ideas">' +
              esc(tr('st_to_ideas')) + '</button>' +
            '<button type="button" class="nc-btn nc-btn-soft" data-go="scripts" data-t="st_to_script">' +
              esc(tr('st_to_script')) + '</button>' +
            '<button type="button" class="nc-btn nc-btn-ghost" data-go="copy" data-t="st_copy">' +
              esc(tr('st_copy')) + '</button>' +
          '</div>' +
        '</div>';
      var from = document.activeElement;
      document.body.appendChild(back);

      /* The phone's Back button closes the window, so the window is a step in
         the history: same address, and the state the app keeps there with it. */
      try { history.pushState(Object.assign({}, history.state, { ncxModal: 1 }), ''); } catch (e) {}
      function gone() {
        if (back.parentNode) back.remove();
        document.removeEventListener('keydown', esc2);
        window.removeEventListener('popstate', gone);
        try { if (from && from.isConnected) from.focus({ preventScroll: true }); } catch (e) {}
      }
      function shut() { gone(); if (history.state && history.state.ncxModal) history.back(); }
      function esc2(e) {
        if (e.key === 'Escape') return shut();
        if (e.key !== 'Tab') return;
        var all = back.querySelectorAll('button,a[href]'), end = e.shiftKey ? all[0] : all[all.length - 1];
        if (document.activeElement !== end && back.contains(document.activeElement)) return;
        e.preventDefault();
        all[e.shiftKey ? all.length - 1 : 0].focus();
      }
      document.addEventListener('keydown', esc2);
      window.addEventListener('popstate', gone);
      back.querySelector('.nc-modal-close').focus({ preventScroll: true });
      back.addEventListener('click', function (e) { if (e.target === back) shut(); });
      back.querySelector('.nc-modal-close').addEventListener('click', shut);
      back.querySelectorAll('[data-go]').forEach(function (b) {
        b.addEventListener('click', function () {
          var to = b.dataset.go;
          if (to === 'copy') {
            var text = (it.name || '') + '\n' + (it.why || '') + '\n' + (it.angle || '');
            (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
              b.textContent = tr('st_copied');
              b.removeAttribute('data-t');
            }, function () { b.removeAttribute('data-t'); b.textContent = 'Not copied'; });
            return;
          }
          handSeed(it.name, to === 'ideas' ? 'ideas' : 'scripts');
          gone();
          var h = host(); if (h) h.dataset.view = '';
          /* In the place of the window's own step, so Back from there is here. */
          if (history.state && history.state.ncxModal) location.replace(to === 'ideas' ? '#/ideas' : '#/scripts');
          else location.hash = to === 'ideas' ? '/ideas' : '/scripts';
        });
      });
    }
  }

  /* What it read, under what it said. Printed only when the worker returned
     sources — with search off, or on a model that does not ground, there is
     nothing honest to show and an empty "Sources" heading would imply there
     was. */
  /* THE SCAN RAN, THE SEARCH DID NOT.
     Google meters live-web grounding on a separate, much smaller free
     allowance than the model, so the search runs out while the AI is still
     answering everything else on the site. That used to end the scan with
     "NovaClip's shared AI is out of free requests" — wrong about what had
     run out, and wrong that there was nothing to show. Now the scan comes
     back ungrounded and says which it was, because an ungrounded answer
     presented as a searched one is the worst of the three outcomes. */
  /* AT THE TOP, AND NOT WHISPERED. This was a faded footnote under the last
     card, which is the one place somebody reading trend results will never
     look — they read the trends and leave. Measured in the wild: a scan came
     back ungrounded, the note was there the whole time, and it still read as
     a working live search.

     For this page that is the worst possible failure. Everywhere else on the
     site an ungrounded answer is a slightly weaker answer; here liveness IS
     the product, and "what was trending when the model was trained" dressed
     up as "what is trending now" is not a degraded result, it is a wrong one.
     So it moves above the cards and is given a border and a colour.

     Still a notice rather than an error, because the scan did return
     something and it may well be useful — it is just old. */
  /* WHY, NOT JUST THAT.

     This printed one sentence for every reason a scan came back ungrounded,
     and the commonest reason by far is the monthly cap: ai-worker.js allows
     three grounded scans a month on the free tier, because that is what
     pricing.html sells. Past the third, every scan silently falls back and
     the panel said "no live search this time" with no hint that a quota
     existed — reported as "idk why but everytime no live search", which is
     exactly the question the old note left open.

     The worker names the cause in X-NC-Budget-Kind and nova.js now carries it
     here. A quota is not a fault and should not read like one, so that case
     gets its own sentence and says when it comes back. */
  function groundNote(ungrounded, why) {
    if (!ungrounded) return '';
    var quota = (why === 'grounded' || why === 'quota');
    var body = quota
      ? esc(tr('st_nolive_quota'))
      : esc(tr('st_nolive'));
    return '<p data-t="' + (quota ? 'st_nolive_quota' : 'st_nolive') + '" ' +
           'style="margin:0 0 18px;padding:11px 14px;' +
           'border:1px solid rgba(255,180,67,.45);border-left-width:3px;' +
           'border-radius:10px;background:rgba(255,180,67,.09);' +
           'font-size:.9rem;line-height:1.55">' + body + '</p>';
  }

  /* A bare "football" sent to a search engine comes back as the NFL. Said the
     long way for everybody whose device is not set to American English. */
  function usa() { return /^en-US$/i.test(navigator.language || '') && nowLang() === 'en'; }
  function plainWord(t) { return /^football$/i.test(t) && !usa() ? 'football soccer' : t; }

  /* THE ARTICLES ONE TREND CAME FROM. The model is asked for the address of the
     result it used, and only an address that is really in the results counts:
     one it made up matches nothing and is not shown. */
  /* What names the page stays: watch?v=… is the video, story?id=… the story.
     Only what a link picks up on its way (utm_source and the like) goes. */
  function bareUrl(u) {
    var s = String(u || '').trim().replace(/^https?:\/\//i, ''), v;
    if ((v = s.match(/^(?:(?:www|m)\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]+)/i))) return 'youtube:' + v[1];
    var cut = s.replace(/#.*$/, '').split('?');
    var q = (cut[1] || '').split('&').filter(function (x) { return x && !/^(utm\w*|fbclid|gclid|igshid|mc_\w+|ref|feature|si)(=|$)/i.test(x); }).sort().join('&');
    return cut[0].toLowerCase().replace(/^www\./, '').replace(/\/+$/, '') + (q ? '?' + q : '');
  }
  function forwards(u) { return /^https?:\/\/vertexaisearch\.cloud\.google\.com\//.test(u || ''); }
  function matched(src, sources) {
    var want = (Array.isArray(src) ? src : [src]).map(bareUrl).filter(Boolean);
    /* Google's own search hands over addresses that only forward, with the name
       of the site as the title. Those can be matched by that name alone. */
    var sites = want.map(function (w) { return w.split(/[\/?]/)[0]; });
    return (sources || []).filter(function (s) {
      if (!s || !/^https?:/.test(s.uri || '')) return false;
      return forwards(s.uri) ? sites.indexOf(String(s.title || '').trim().toLowerCase().replace(/^www\./, '')) >= 0 : want.indexOf(bareUrl(s.uri)) >= 0;
    }).slice(0, 2);
  }
  /* The search engine's own date: a day is written the reader's way, words
     such as "3 days ago" as they came. */
  function sourceDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return d || '';
    try { return new Date(d + 'T12:00:00').toLocaleDateString(nowLang(), { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d; }
  }
  function sourceLink(s) {
    var site = s.uri.replace(/^https?:\/\/(www\.)?/, '').split('/')[0], day = sourceDate(s.date);
    return '<a href="' + esc(s.uri) + '" target="_blank" rel="noopener" style="overflow-wrap:anywhere">' + esc(s.title || site) + '</a>' +
           '<span style="opacity:.75">' + (forwards(s.uri) ? '' : ' &middot; ' + esc(site)) + (day ? ' &middot; ' + esc(day) : '') + '</span>';
  }
  function fromHTML(it) {
    if (!it.from || it.ungrounded) return '';
    var css = '<div class="nc-trend-from" style="font-size:.78rem;line-height:1.5;margin-top:8px">';
    if (!it.from.length) return css + '<span data-t="ts_nosrc" style="opacity:.8">' + esc(tr('ts_nosrc')) + '</span></div>';
    return css + '<span data-t="st_sources">' + esc(tr('st_sources')) + '</span> ' + it.from.map(sourceLink).join('<br>') + '</div>';
  }

  function sourcesHTML(list) {
    var out = (list || []).filter(function (s) { return s && /^https?:/.test(s.uri || ''); }).slice(0, 6);
    if (!out.length) return '';
    return '<div class="foot" style="margin-top:26px"><span data-t="st_sources">' + tr('st_sources') + '</span><br>' +
           out.map(sourceLink).join('<br>') + '</div>';
  }


  /* ==========================================================================
     SHAPES — ONE TABLE, BOTH PANELS
     ==========================================================================
     "The ideas should correspond to the shape of the video like POV etc" was
     the complaint, and the old form is why it could not. It offered six words
     — POV, To camera, List, Tutorial, Reaction — and dropped the chosen one
     into the prompt as a bare label on a line of its own. A model reads "POV"
     the way you would read it shouted across a room: it knows roughly what you
     mean and it is free to decide you meant something adjacent. So four of the
     six ideas came back as ordinary talking-head videos with "POV:" typed at
     the front of the title.

     Each shape carries a sentence saying what it actually is. That sentence
     goes to the model; the label goes on the screen. A model given "the camera
     IS the viewer, the creator acts as if the viewer is a character in the
     scene" cannot quietly reinterpret it into a piece to camera.

     The definitions are in English on purpose. They are instructions to the
     model, not text anybody reads — the label beside each one is the part
     that gets translated, and langNote() then asks for the ideas themselves
     back in the reader's language. */
  var SHAPES = [
    { id: 'any', key: 'sh_any', def: '' },
    { id: 'pov', key: 'sh_pov',
      def: 'a POV video: the camera IS the viewer. The creator speaks and acts as if the ' +
           'viewer is a character standing in the scene, and the title usually starts "POV:".' },
    { id: 'talking', key: 'sh_talking',
      def: 'straight to camera: one person, one take, talking to the lens. No scene, no acting.' },
    { id: 'list', key: 'sh_list',
      def: 'a numbered or ranked list, counted through on screen one item at a time.' },
    { id: 'tutorial', key: 'sh_tutorial',
      def: 'a how-to: the steps for one specific thing, in order, so somebody could follow along.' },
    { id: 'react', key: 'sh_react',
      def: 'a reaction: something plays on screen and the creator responds to it as it goes.' },
    { id: 'day', key: 'sh_day',
      def: 'a day in the life: short clips from a real day, in order, held together by a voiceover.' },
    { id: 'story', key: 'sh_story',
      def: 'story time: one true thing that happened, told start to finish, with the turn kept back.' },
    { id: 'ba', key: 'sh_ba',
      def: 'before and after: the state at the start, the work in the middle, the state at the end.' },
    { id: 'challenge', key: 'sh_challenge',
      def: 'a challenge: a rule is set out loud at the start, kept to, and passed or failed on camera.' },
    { id: 'tier', key: 'sh_tier',
      def: 'a tier list: things placed into ranked tiers, with the reason for each placement said out loud.' },
    { id: 'myth', key: 'sh_myth',
      def: 'myth versus fact: a belief people hold is stated plainly, then checked against what is true.' },
    { id: 'first', key: 'sh_first',
      def: 'a first try or unboxing: opening or attempting something for the first time, live on camera.' },
    { id: 'skit', key: 'sh_skit',
      def: 'a skit: a short scripted scene with characters and lines, played rather than explained.' },
    { id: 'broll', key: 'sh_broll',
      def: 'voiceover over b-roll: no face on screen, footage of the subject with narration over it.' }
  ];
  function shapeOptions(sel) {
    return SHAPES.map(function (s) {
      return '<option value="' + s.id + '"' + (s.id === sel ? ' selected' : '') +
             ' data-t="' + s.key + '">' + esc(tr(s.key)) + '</option>';
    }).join('');
  }
  function shapeBy(id) {
    for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i].id === id) return SHAPES[i];
    return SHAPES[0];
  }
  /* The three lines that hold a model to one format: what it is, that every
     one must be it, and what to do with an idea that cannot be. Empty for
     "any", because an instruction to vary the format freely is what "any"
     already means and a paragraph saying so is a paragraph of noise. */
  function shapeRules(id, n) {
    var s = shapeBy(id);
    if (!s.def) return '';
    var name = trEn(s.key);
    return '\nFORMAT — this is the part that matters most here.\n' +
      'Every single one must be ' + s.def + '\n' +
      'All ' + n + ' of them are that one format. The variety comes from the subject, ' +
      'not from drifting into other formats.\n' +
      'If one cannot honestly be made that way, leave it out and return fewer. Fewer real ' +
      'ones beats a full list with "' + name + '" bolted onto the front of every title.\n';
  }
  /* The English label, for the prompt. The screen gets tr(); the model gets
     this, because an instruction half in Persian and half in English is a
     worse instruction than one in either. */
  function trEn(key) {
    try {
      var t = window.T && window.T[key];
      return (t && t.en) || tr(key) || key;
    } catch (e) { return tr(key) || key; }
  }

  /* ==========================================================================
     VIDEO IDEAS
     ==========================================================================
     Six at a time, each with a title, the hook that has to earn the first two
     seconds, the shape of the video, and the first thing on screen. Six
     because three is not enough to choose from and a dozen is a list nobody
     reads to the end of — but twelve is offered, because somebody scanning
     for one usable title wants the wider net and should be allowed it.

     The form grew from three controls to seven. That was asked for, and it
     was also the fix: "give me six ideas about skateboarding" is a question
     with a thousand right answers, and a model handed a thousand right
     answers picks the blandest. Length, energy, and what they can actually
     film with each cut the space down to something where the answer has to
     commit.
     ========================================================================== */
  function ideasPanel(box) {
    if (box.dataset.view === 'ideas') return;
    box.dataset.view = 'ideas';
    box.innerHTML =
      '<h1 data-t="st_ideas_h">' + tr('st_ideas_h') + '</h1>' +
      '<p class="lede" data-t="st_ideas_p">' + tr('st_ideas_p') + '</p>' +
      '<div class="card form">' +
        '<label for="ncxSeed" data-t="st_ideas_seed">' + tr('st_ideas_seed') + '</label>' +
        '<input id="ncxSeed" type="text" maxlength="120" data-tph="st_ideas_ph" placeholder="' + esc(tr('st_ideas_ph')) + '">' +
        '<div class="opts">' +
          '<div class="opt"><label for="ncxShape" data-t="st_shape">' + tr('st_shape') + '</label>' +
            '<select id="ncxShape">' + shapeOptions('any') + '</select></div>' +
          '<div class="opt"><label for="ncxAud" data-t="st_aud">' + tr('st_aud') + '</label><select id="ncxAud">' +
            '<option value="old" data-t="st_aud_old">' + tr('st_aud_old') + '</option>' +
            '<option value="new" data-t="st_aud_new">' + tr('st_aud_new') + '</option>' +
            '<option value="both" data-t="st_i_aud_both">' + tr('st_i_aud_both') + '</option>' +
          '</select></div>' +
          '<div class="opt"><label for="ncxILen" data-t="st_i_len">' + tr('st_i_len') + '</label><select id="ncxILen">' +
            '<option value="15" data-t="st_i_len15">' + tr('st_i_len15') + '</option>' +
            '<option value="30" selected data-t="st_i_len30">' + tr('st_i_len30') + '</option>' +
            '<option value="60" data-t="st_i_len60">' + tr('st_i_len60') + '</option>' +
            '<option value="180" data-t="st_i_len180">' + tr('st_i_len180') + '</option>' +
          '</select></div>' +
          '<div class="opt"><label for="ncxEnergy" data-t="st_i_energy">' + tr('st_i_energy') + '</label><select id="ncxEnergy">' +
            '<option value="any" data-t="st_i_en_any">' + tr('st_i_en_any') + '</option>' +
            '<option value="funny" data-t="st_i_en_funny">' + tr('st_i_en_funny') + '</option>' +
            '<option value="calm" data-t="st_i_en_calm">' + tr('st_i_en_calm') + '</option>' +
            '<option value="drama" data-t="st_i_en_drama">' + tr('st_i_en_drama') + '</option>' +
            '<option value="useful" data-t="st_i_en_useful">' + tr('st_i_en_useful') + '</option>' +
          '</select></div>' +
          '<div class="opt"><label for="ncxGear" data-t="st_i_gear">' + tr('st_i_gear') + '</label><select id="ncxGear">' +
            '<option value="phone" selected data-t="st_i_gear_phone">' + tr('st_i_gear_phone') + '</option>' +
            '<option value="edit" data-t="st_i_gear_edit">' + tr('st_i_gear_edit') + '</option>' +
            '<option value="setup" data-t="st_i_gear_setup">' + tr('st_i_gear_setup') + '</option>' +
          '</select></div>' +
          '<div class="opt"><label for="ncxCount" data-t="st_i_count">' + tr('st_i_count') + '</label><select id="ncxCount">' +
            '<option value="6" selected data-t="st_i_count6">' + tr('st_i_count6') + '</option>' +
            '<option value="12" data-t="st_i_count12">' + tr('st_i_count12') + '</option>' +
          '</select></div>' +
        '</div>' +
        '<div class="row"><button class="go" id="ncxIdeaGo" data-t="st_ideas_go">' + tr('st_ideas_go') + '</button></div>' +
        '<div class="say" id="ncxIdeaSay" style="display:none"></div>' +
      '</div>' +
      '<div id="ncxSaved"></div>' +
      '<div id="ncxIdeaList"></div>';

    var seed = $('#ncxSeed', box), sayEl = $('#ncxIdeaSay', box), list = $('#ncxIdeaList', box);

    /* THE SHORTLIST, ON SCREEN. Saving into a store nobody can see is the same
       as not saving — this is what makes "Save it" a thing that happened
       rather than a button that went grey. Drawn before the new ones so what
       you kept is the first thing on the page. */
    function paintSaved() {
      var wrap = $('#ncxSaved', box);
      if (!wrap) return;
      var all = savedIdeas();
      if (!all.length) { wrap.innerHTML = ''; return; }
      wrap.innerHTML =
        '<h2 class="sect">' + esc(tr('st_i_shortlist').replace('{n}', all.length)) + '</h2>' +
        '<div class="grid">' + all.map(function (it) {
          return '<div class="card idea kept">' +
            '<div class="ttl">' + esc(it.title) + '</div>' +
            (it.shape ? '<div class="chips"><span class="chip">' + esc(it.shape) + '</span></div>' : '') +
            (it.hook ? '<div class="hook">&ldquo;' + esc(it.hook) + '&rdquo;</div>' : '') +
            '<div class="row">' +
              '<button data-sw="' + esc(it.title) + '" data-t="st_to_script">' + tr('st_to_script') + '</button>' +
              '<button class="ghost" data-sx="' + esc(it.title) + '" data-t="st_i_remove">' + tr('st_i_remove') + '</button>' +
            '</div></div>';
        }).join('') + '</div>' +
        '<div class="row" style="margin:10px 2px 20px">' +
          '<button class="ghost" id="ncxSavedDl" data-t="st_i_dl_list">' + tr('st_i_dl_list') + '</button>' +
        '</div>';

      wrap.querySelectorAll('[data-sw]').forEach(function (b) {
        b.addEventListener('click', function () {
          handSeed(b.dataset.sw, 'scripts');
          var bx = host();
          if (bx) bx.dataset.view = '';
          location.hash = '/scripts';
        });
      });
      wrap.querySelectorAll('[data-sx]').forEach(function (b) {
        b.addEventListener('click', function () { dropIdea(b.dataset.sx); paintSaved(); });
      });
      var d = $('#ncxSavedDl', box);
      if (d) d.addEventListener('click', function () {
        var body = 'NovaClip shortlist — ' + new Date().toLocaleString() + '\n\n' +
          savedIdeas().map(function (it, n) {
            return (n + 1) + '. ' + it.title + (it.hook ? '\n   Hook: ' + it.hook : '') + '\n';
          }).join('\n');
        var ok = download('novaclip-shortlist.txt', body);
        say(sayEl, ok ? 'ok' : 'no', ok ? tr('st_i_dl_ok') : tr('st_i_dl_no'));
      });
    }
    paintSaved();

    var hadIdeas = keepBoxes(box, 'ideas', ['ncxSeed', 'ncxShape', 'ncxAud', 'ncxILen', 'ncxEnergy', 'ncxGear', 'ncxCount'], $('#ncxIdeaGo', box).parentNode);
    takeSeed('ideas', seed, hadIdeas);
    /* Failing that, what they told the site they make. An empty box on the
       page whose whole job is telling somebody what to film is the page
       asking THEM the question they came here to have answered — and the
       answer was already on the device. A seed from a previous search still
       wins, because that is a more recent statement of intent than a category
       chosen once. */
    if (!hadIdeas && !seed.value && window.NC_CATEGORY && window.NC_CATEGORY.seed) {
      seed.value = window.NC_CATEGORY.seed();
    }

    $('#ncxIdeaGo', box).addEventListener('click', async function () {
      var t = seed.value.trim();
      if (!t) return say(sayEl, 'no', tr('st_i_need'));
      if (typeof window.ncAsk !== 'function') return say(sayEl, 'no', tr('st_no_ai'));
      var btn = this;
      btn.disabled = true;
      say(sayEl, '', tr('st_i_thinking'));
      /* The ideas already here stay until there are new ones: they were paid for,
         and an answer that fails must not take them. */
      list.style.opacity = '.45';

      var shapeId = $('#ncxShape', box).value;
      var shape = shapeBy(shapeId);
      var n = parseInt($('#ncxCount', box).value, 10) || 6;
      var secs = $('#ncxILen', box).value;
      var aud = $('#ncxAud', box).value;
      var energy = $('#ncxEnergy', box).value;
      var gear = $('#ncxGear', box).value;

      var lenText = secs === '15' ? 'under 15 seconds' : secs === '30' ? 'about 15 to 30 seconds'
                  : secs === '60' ? 'about 30 to 60 seconds' : 'one to three minutes';
      var audText = aud === 'old' ? 'people who already follow them and know the running jokes'
                  : aud === 'new' ? 'people who have never seen them before and need no context'
                  : 'both at once — it has to land cold and still reward somebody who has been there a while';
      var enText = energy === 'funny' ? 'funny' : energy === 'calm' ? 'calm and quiet'
                 : energy === 'drama' ? 'tense — something at stake'
                 : energy === 'useful' ? 'plainly useful, no performance' : 'whatever fits the idea';
      var gearText = gear === 'phone' ? 'a phone and nothing else — no lights, no second person, no editing tricks'
                   : gear === 'edit' ? 'a phone and basic editing — cuts, text on screen, sound'
                   : 'a real setup: a camera, lights, and time to edit properly';

      try {
        var raw = await window.ncAsk(
          'Give ' + n + ' short-video ideas for a teenage creator.' + catNote() + '\n\n' +
          'The subject, exactly as they typed it: "' + t + '"\n' +
          'Length: ' + lenText + '.\n' +
          'For: ' + audText + '.\n' +
          'Energy: ' + enText + '.\n' +
          'They can film with: ' + gearText + '.\n' +
          shapeRules(shapeId, n) + '\n' +
          'Every idea must be about "' + t + '" itself — not the wider category it sits in, ' +
          'not a neighbouring hobby. No two may be the same idea in different words.\n\n' +
          'Answer with ONE line of JSON and nothing else:\n' +
          '{"ideas":[{"title":"<max 9 words, no hashtags, no ALL CAPS>",' +
          '"hook":"<the first line, said out loud, max 12 words>",' +
          '"shape":"<how it is filmed, 3 to 5 words' +
            (shape.def ? ' — and it must be ' + trEn(shape.key).toLowerCase() : '') + '>",' +
          '"first":"<the very first thing on screen, max 10 words>"}]}\n\n' +
          'Plain language a 15-year-old would actually use. No hashtags, no emoji, no ALL CAPS, ' +
          'and nothing that promises something the video cannot show.' + langNote(),
          { maxTokens: n > 6 ? 1800 : 1100 });
        /* ncAsk RESOLVES TO AN OBJECT, NOT A STRING.
           It answers { text, image, sources, err, cut, finish } — every other
           caller on the site reads r.err then r.text, and these two panels
           were the only ones treating the whole object as the answer. Ideas
           ran String({...}) through a JSON match that could never hit, so it
           always said "the AI answered in a shape this panel could not read";
           Scripts printed [object Object] into the box. Both had been broken
           since they were written, which is what "they're just text" was. */
        if (raw && raw.err) throw Object.assign(new Error(raw.err), { calm: raw.care });
        var body = (raw && typeof raw === 'object') ? (raw.text || '') : String(raw || '');
        var m = body.match(/\{[\s\S]*\}/);
        if (!m) throw new Error(tr('st_scan_shape'));
        var ideas = (JSON.parse(m[0]) || {}).ideas || [];
        if (!ideas.length) throw new Error(tr('st_i_none'));
        ideas = ideas.slice(0, n);

        list.innerHTML =
          '<h2 class="sect">' + esc(tr('st_i_fresh').replace('{n}', ideas.length)) +
            (shape.def ? ' <span class="chip lock">' + esc(tr(shape.key)) + '</span>' : '') + '</h2>' +
          '<div class="grid">' + ideas.map(function (it, i) {
            return '<div class="card idea">' +
              '<div class="num">' + (i + 1) + '</div>' +
              '<div class="ttl">' + esc(it.title || '') + '</div>' +
              (it.shape ? '<div class="chips"><span class="chip">' + esc(it.shape) + '</span></div>' : '') +
              (it.hook ? '<div class="hook">&ldquo;' + esc(it.hook) + '&rdquo;</div>' : '') +
              (it.first ? '<div class="first"><span data-t="st_i_first">' + tr('st_i_first') +
                          '</span> ' + esc(it.first) + '</div>' : '') +
              '<div class="row">' +
                '<button data-s="' + i + '" data-t="st_i_save">' + tr('st_i_save') + '</button>' +
                '<button class="ghost" data-w="' + i + '" data-t="st_to_script">' + tr('st_to_script') + '</button>' +
                /* data-th, NOT data-t. applyLangText() walks every [data-t] on
                   the page and looks the value up as a translation key — this
                   button carried data-t="0", so the language pass was asking
                   for a key called "0" on every render. It returned '' and did
                   nothing, which is the kind of bug that never shows up until
                   somebody adds a key that happens to be a number. */
                '<button class="ghost" data-th="' + i + '" data-t="st_i_thumb">' + tr('st_i_thumb') + '</button>' +
                '<button class="ghost" data-c="' + i + '" data-t="st_copy">' + tr('st_copy') + '</button>' +
              '</div></div>';
          }).join('') + '</div>' +
          /* One file with all of them in it, so the answer survives closing
             the tab whether or not any single idea was worth saving. */
          '<div class="row" style="margin-top:14px">' +
            '<button class="ghost" id="ncxIdeaDl" data-t="st_i_dl">' + tr('st_i_dl') + '</button>' +
            '<button class="ghost" id="ncxIdeaAgain" data-t="st_i_again">' + tr('st_i_again') + '</button>' +
          '</div>';

        list.querySelectorAll('[data-w]').forEach(function (b2) {
          b2.addEventListener('click', function () {
            var it = ideas[+b2.dataset.w] || {};
            /* Hand the title to Scripts and go there. Session storage rather
               than a variable because the Scripts panel reads its seed on
               build, and this survives a reload of the app. The shape travels
               with it, so a POV idea does not become a talking-head script. */
            handSeed(it.title, 'scripts');
            try { sessionStorage.setItem('nc_shape_seed', shapeId); } catch (e) {}
            var box2 = host();
            if (box2) box2.dataset.view = '';   /* force Scripts to rebuild with the new seed */
            location.hash = '/scripts';
          });
        });
        list.querySelectorAll('[data-c]').forEach(function (b3) {
          b3.addEventListener('click', function () {
            var it = ideas[+b3.dataset.c] || {};
            var text = (it.title || '') + '\n' + (it.hook || '') + '\n' + (it.shape || '') +
                       (it.first ? '\n' + it.first : '');
            (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { say(sayEl, 'ok', tr('st_copied')); }, function () { say(sayEl, 'no', 'Not copied'); });
          });
        });

        /* SAVE. The shortlist is on this device and shows at the top of this
           panel next time, and it is what the certificate task counts. */
        list.querySelectorAll('[data-s]').forEach(function (b4) {
          b4.addEventListener('click', function () {
            var it = ideas[+b4.dataset.s] || {};
            if (saveIdea(it)) {
              b4.textContent = tr('st_i_saved_btn');
              b4.removeAttribute('data-t');
              b4.disabled = true;
              say(sayEl, 'ok', tr('st_i_saved'));
              paintSaved();
            } else {
              say(sayEl, 'ok', tr('st_i_dupe'));
            }
          });
        });

        /* Straight to the thumbnail maker with the title already in it. */
        list.querySelectorAll('[data-th]').forEach(function (b5) {
          b5.addEventListener('click', function () {
            var it = ideas[+b5.dataset.th] || {};
            try { sessionStorage.setItem('nc_thumb_text', it.title || ''); } catch (e) {}
            var box3 = host();
            if (box3) box3.dataset.view = '';
            location.hash = '/thumbnails';
          });
        });

        var again = $('#ncxIdeaAgain', box);
        if (again) again.addEventListener('click', function () { $('#ncxIdeaGo', box).click(); });

        var dl = $('#ncxIdeaDl', box);
        if (dl) dl.addEventListener('click', function () {
          var body2 = ideas.length + ' video ideas — ' + t + '\n' +
            new Date().toLocaleString() + '\n\n' +
            ideas.map(function (it, k) {
              return (k + 1) + '. ' + (it.title || '') + '\n' +
                     '   Hook:  ' + (it.hook || '') + '\n' +
                     '   Shape: ' + (it.shape || '') + '\n' +
                     (it.first ? '   Opens: ' + it.first + '\n' : '');
            }).join('\n');
          var ok = download('novaclip-ideas.txt', body2);
          say(sayEl, ok ? 'ok' : 'no', ok ? tr('st_i_dl_ok') : tr('st_i_dl_no'));
        });
        say(sayEl, 'ok', tr('st_i_done').replace('{n}', ideas.length));
        try {
          if (typeof window.saveHist === 'function') {
            window.saveHist('Video Ideas', t, ideas.slice(0, 3).map(function (x) {
              return '• ' + (x.title || '');
            }).join('\n'));
          }
        } catch (e) {}
      } catch (err) {
        say(sayEl, err && err.calm ? '' : 'no', esc((err && err.message) || String(err)));
      }
      list.style.opacity = '';
      btn.disabled = false;
    });
  }

  /* ==========================================================================
     SCRIPTS
     ==========================================================================
     This used to ask for three labelled paragraphs and drop them in a
     textarea. The result read like an essay about a video rather than
     something anybody could stand up and film: no idea what is on screen
     while the words are being said, no idea how long any part runs, and a
     "30-second script" that took fifty seconds to read out.

     It asks for beats now — a label, a length in seconds, the words out loud,
     and what the camera is looking at while they are said — and the panel adds
     up the seconds and says whether the draft actually fits the length that
     was asked for. That last part is the whole difference between a script and
     a piece of writing about a video.

     The textarea stays, holding the same thing as plain text. Copy, Download
     and the hand-off to the AI Editor all read it, the reader can edit it, and
     a beat sheet nobody can paste anywhere is a beat sheet nobody uses.
     ========================================================================== */
  function scriptsPanel(box) {
    if (box.dataset.view === 'scripts') return;
    box.dataset.view = 'scripts';
    box.innerHTML =
      '<h1 data-t="st_scripts_h">' + tr('st_scripts_h') + '</h1>' +
      '<p class="lede" data-t="st_scripts_p">' + tr('st_scripts_p') + '</p>' +
      '<div class="card form">' +
        '<label for="ncxTopic" data-t="st_topic">' + tr('st_topic') + '</label>' +
        '<input id="ncxTopic" type="text" maxlength="120" data-tph="st_topic_ph" placeholder="' + esc(tr('st_topic_ph')) + '">' +
        '<div class="opts">' +
          '<div class="opt"><label for="ncxSShape" data-t="st_shape">' + tr('st_shape') + '</label>' +
            '<select id="ncxSShape">' + shapeOptions('any') + '</select></div>' +
          '<div class="opt"><label for="ncxLen" data-t="st_len">' + tr('st_len') + '</label><select id="ncxLen">' +
            '<option value="15" data-t="st_len15">' + tr('st_len15') + '</option>' +
            '<option value="30" selected data-t="st_len30">' + tr('st_len30') + '</option>' +
            '<option value="45" data-t="st_s_len45">' + tr('st_s_len45') + '</option>' +
            '<option value="60" data-t="st_len60">' + tr('st_len60') + '</option>' +
            '<option value="90" data-t="st_s_len90">' + tr('st_s_len90') + '</option></select></div>' +
          '<div class="opt"><label for="ncxTone" data-t="st_tone">' + tr('st_tone') + '</label><select id="ncxTone">' +
            '<option value="plain" data-t="st_tone_plain">' + tr('st_tone_plain') + '</option>' +
            '<option value="funny" data-t="st_tone_funny">' + tr('st_tone_funny') + '</option>' +
            '<option value="story" data-t="st_tone_story">' + tr('st_tone_story') + '</option>' +
            '<option value="expl" data-t="st_tone_expl">' + tr('st_tone_expl') + '</option>' +
            '<option value="hyped" data-t="st_s_tone_hyped">' + tr('st_s_tone_hyped') + '</option>' +
            '<option value="calm" data-t="st_s_tone_calm">' + tr('st_s_tone_calm') + '</option></select></div>' +
          '<div class="opt"><label for="ncxHook" data-t="st_s_hook">' + tr('st_s_hook') + '</label><select id="ncxHook">' +
            '<option value="any" data-t="st_s_hook_any">' + tr('st_s_hook_any') + '</option>' +
            '<option value="q" data-t="st_s_hook_q">' + tr('st_s_hook_q') + '</option>' +
            '<option value="claim" data-t="st_s_hook_claim">' + tr('st_s_hook_claim') + '</option>' +
            '<option value="cold" data-t="st_s_hook_cold">' + tr('st_s_hook_cold') + '</option>' +
            '<option value="num" data-t="st_s_hook_num">' + tr('st_s_hook_num') + '</option>' +
            '<option value="warn" data-t="st_s_hook_warn">' + tr('st_s_hook_warn') + '</option></select></div>' +
          '<div class="opt"><label for="ncxEnd" data-t="st_s_end">' + tr('st_s_end') + '</label><select id="ncxEnd">' +
            '<option value="stop" data-t="st_s_end_stop">' + tr('st_s_end_stop') + '</option>' +
            '<option value="follow" data-t="st_s_end_follow">' + tr('st_s_end_follow') + '</option>' +
            '<option value="comment" data-t="st_s_end_comment">' + tr('st_s_end_comment') + '</option>' +
            '<option value="part2" data-t="st_s_end_part2">' + tr('st_s_end_part2') + '</option></select></div>' +
        '</div>' +
        '<div class="row"><button class="go" id="ncxWrite" data-t="st_write">' + tr('st_write') + '</button>' +
          '<button class="ghost" id="ncxCopy" disabled data-t="st_copy">' + tr('st_copy') + '</button>' +
          /* A file and a hand-off, so the draft outlives the tab. Both start
             disabled: offering "Download" before there is anything to download
             is a button that lies about being ready. */
          '<button class="ghost" id="ncxDl" disabled data-t="st_dl">' + tr('st_dl') + '</button>' +
          '<button class="ghost" id="ncxToAi" disabled data-t="st_toai">' + tr('st_toai') + '</button></div>' +
        '<div class="say" id="ncxSay" style="display:none"></div>' +
      '</div>' +
      '<div id="ncxBeats"></div>' +
      '<div class="card">' +
        '<label for="ncxOut" data-t="st_script">' + tr('st_script') + '</label>' +
        '<div class="hintline" data-t="st_s_edit">' + tr('st_s_edit') + '</div>' +
        '<textarea id="ncxOut" data-tph="st_script_ph" placeholder="' + esc(tr('st_script_ph')) + '"></textarea>' +
      '</div>';

    var topic = $('#ncxTopic', box), out = $('#ncxOut', box), sayEl = $('#ncxSay', box);
    var write = $('#ncxWrite', box), copy = $('#ncxCopy', box);
    var dlBtn = $('#ncxDl', box), aiBtn = $('#ncxToAi', box), beats = $('#ncxBeats', box);

    if (dlBtn) dlBtn.addEventListener('click', function () {
      var text = (out.value || '').trim();
      if (!text) return;
      var name = (topic.value || 'script').trim().toLowerCase()
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'script';
      var ok = download('novaclip-' + name + '.txt',
        (topic.value || '') + '\n' + new Date().toLocaleString() + '\n\n' + text);
      say(sayEl, ok ? 'ok' : 'no', ok ? tr('st_i_dl_ok') : tr('st_i_dl_no'));
    });

    /* THE SCRIPT IS WHAT THE AI EDITOR ASKS FOR ANYWAY.
       publish.html's first question is "what is the video about", and somebody
       who has just written a script has already answered it — retyping it is
       the site forgetting what it just told you. The hook line is the strongest
       one-sentence summary in the script, so that is what travels. */
    if (aiBtn) aiBtn.addEventListener('click', function () {
      var text = (out.value || '').trim();
      if (!text) return;
      var about = (topic.value || '').trim();
      var hook = (text.match(/HOOK[:\s-]*([^\n]+)/i) || [])[1];
      try {
        sessionStorage.setItem('nc_publish_about',
          (about ? about + ' — ' : '') + (hook || text.slice(0, 160)).trim());
        sessionStorage.setItem('nc_publish_script', text);
      } catch (e) {}
      location.href = 'publish.html';
    });

    /* If the reader came from a trend or an idea, use it — and the format
       comes with it, so an idea picked as a POV does not quietly become a
       talking-head script two clicks later. */
    var hadScript = keepBoxes(box, 'scripts', ['ncxTopic', 'ncxSShape', 'ncxLen', 'ncxTone', 'ncxHook', 'ncxEnd', 'ncxOut'], write.parentNode,
      function () { beats.innerHTML = ''; sayEl.style.display = 'none'; enable(); });
    takeSeed('scripts', topic, hadScript);
    try {
      var s2 = sessionStorage.getItem('nc_shape_seed');
      if (s2) { $('#ncxSShape', box).value = s2; sessionStorage.removeItem('nc_shape_seed'); }
    } catch (e) {}

    function enable() {
      var has = !!out.value.trim();
      copy.disabled = !has;
      if (dlBtn) dlBtn.disabled = !has;
      if (aiBtn) aiBtn.disabled = !has;
    }
    out.addEventListener('input', enable);
    enable();

    copy.addEventListener('click', function () {
      if (!out.value.trim()) return;
      (navigator.clipboard ? navigator.clipboard.writeText(out.value) : Promise.reject())
        .then(function () { say(sayEl, 'ok', tr('st_copied')); }, function () { out.select(); });
    });

    /* mm:ss from a running total, so a beat sheet reads like a timeline
       rather than a list of durations somebody has to add up themselves. */
    function clock(s) {
      s = Math.max(0, Math.round(s));
      return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
    }

    write.addEventListener('click', async function () {
      var t = topic.value.trim();
      if (!t) return say(sayEl, 'no', tr('st_s_need'));
      if (typeof window.ncAsk !== 'function') return say(sayEl, 'no', tr('st_no_ai'));
      write.disabled = true;
      say(sayEl, '', tr('st_s_writing'));
      beats.style.opacity = '.45';

      var secs = parseInt($('#ncxLen', box).value, 10) || 30;
      var tone = $('#ncxTone', box).value;
      var shapeId = $('#ncxSShape', box).value;
      var hookKind = $('#ncxHook', box).value;
      var endKind = $('#ncxEnd', box).value;

      var toneText = tone === 'funny' ? 'funny, but the joke never gets in the way of the point'
                   : tone === 'story' ? 'told as a story, with the turn kept back until it lands'
                   : tone === 'expl' ? 'explaining, patient, assuming nothing'
                   : tone === 'hyped' ? 'high energy, fast, but never shouting at the viewer'
                   : tone === 'calm' ? 'calm and unhurried, close to the microphone'
                   : 'plain and direct';
      var hookText = hookKind === 'q' ? 'The first line is a question the viewer wants answered.'
                   : hookKind === 'claim' ? 'The first line is a bold claim the rest of the video has to back up.'
                   : hookKind === 'cold' ? 'Open cold, mid-action, with no introduction at all.'
                   : hookKind === 'num' ? 'The first line leads with a specific number.'
                   : hookKind === 'warn' ? 'The first line warns them off a mistake most people make.'
                   : 'Open however earns the first two seconds best.';
      var endText = endKind === 'follow' ? 'End by giving them a reason to follow — a reason, not a request.'
                  : endKind === 'comment' ? 'End on a question worth answering in the comments.'
                  : endKind === 'part2' ? 'End on the opening of a part two, so it is worth coming back.'
                  : 'End on the last real line. No sign-off, no "like and subscribe".';

      try {
        var raw = await window.ncAsk(
          'Write a script for a ' + secs + '-second short video for a teenage creator.' + catNote() + '\n\n' +
          'Subject: "' + t + '"\n' +
          'Tone: ' + toneText + '.\n' +
          hookText + '\n' + endText + '\n' +
          shapeRules(shapeId, 1) + '\n' +
          'Break it into beats. Every beat carries how many seconds it runs, the words said ' +
          'out loud, and what is on screen while they are said. The seconds must add up to ' +
          'about ' + secs + ' — and the words in each beat must be sayable in the seconds you ' +
          'gave it at a normal speaking pace, which is roughly two and a half words per second. ' +
          'A beat with twenty words and three seconds is a beat nobody can film.\n\n' +
          'Answer with ONE line of JSON and nothing else:\n' +
          '{"beats":[{"t":"<label, 2 or 3 words>","secs":<whole number>,' +
          '"say":"<the words out loud>","do":"<what is on screen, max 12 words>"}]}\n\n' +
          'Words a 15-year-old would actually say out loud. No stage directions inside "say", ' +
          'no hashtags, no emoji, and do not promise anything the video cannot show.' + langNote(),
          { maxTokens: 1500 });
        /* Same object, same rule — see the note in the ideas panel above. */
        if (raw && raw.err) throw Object.assign(new Error(raw.err), { calm: raw.care });
        var bodyTxt = (raw && typeof raw === 'object') ? (raw.text || '') : String(raw || '');
        var m = bodyTxt.match(/\{[\s\S]*\}/);
        if (!m) throw new Error(tr('st_scan_shape'));
        var list = (JSON.parse(m[0]) || {}).beats || [];
        if (!list.length) throw new Error(tr('st_s_none'));

        var run = 0, rows = [];
        list.forEach(function (bt) {
          var d = Math.max(1, Math.round(+bt.secs || 0));
          rows.push({ t: bt.t || '', secs: d, say: bt.say || '', do: bt.do || '', at: run });
          run += d;
        });

        /* HOW CLOSE THE DRAFT IS TO THE LENGTH THAT WAS ASKED FOR, said out
           loud. A model asked for thirty seconds routinely writes forty-five,
           and the old panel handed that over without a word — so the first
           time anybody found out was reading it to camera. Within a fifth is
           near enough to film; past that it says so. */
        var off = run - secs;
        var near = Math.abs(off) <= Math.max(3, secs * 0.2);
        beats.innerHTML =
          '<h2 class="sect">' + esc(tr('st_s_beats')) + '</h2>' +
          '<div class="meter ' + (near ? 'ok' : 'over') + '">' +
            '<b>' + clock(run) + '</b> ' +
            esc((near ? tr('st_s_fits') : (off > 0 ? tr('st_s_long') : tr('st_s_short')))
                  .replace('{n}', secs).replace('{d}', Math.abs(off))) +
          '</div>' +
          rows.map(function (r) {
            return '<div class="card beat">' +
              '<div class="bhead"><span class="bt">' + esc(r.t) + '</span>' +
                '<span class="btime">' + clock(r.at) + '–' + clock(r.at + r.secs) + '</span></div>' +
              '<div class="bsay">' + esc(r.say) + '</div>' +
              (r.do ? '<div class="bdo"><span data-t="st_s_onscreen">' + tr('st_s_onscreen') +
                      '</span> ' + esc(r.do) + '</div>' : '') +
            '</div>';
          }).join('');

        /* The same script as plain text, for the textarea — and so Copy,
           Download and the hand-off to the AI Editor keep reading one thing.
           HOOK stays spelled that way on the first beat because publish.html
           looks for it by name. */
        out.value = rows.map(function (r, i) {
          return (i === 0 ? 'HOOK — ' : '') + (r.t || '').toUpperCase() +
                 '  (' + clock(r.at) + '–' + clock(r.at + r.secs) + ')\n' +
                 r.say + (r.do ? '\n[on screen: ' + r.do + ']' : '');
        }).join('\n\n');
        enable();
        /* Written down even if another row was opened while the AI was busy: the
           request is spent, so the answer waits in the box. */
        putDraft('scripts', { ncxOut: out.value });
        var now = box.dataset.view === 'scripts' ? $('#ncxOut', box) : null;
        if (now && now !== out) { now.value = out.value; now.dispatchEvent(new Event('input')); }
        say(sayEl, 'ok', tr('st_s_ok'));
        try { if (typeof window.saveHist === 'function') window.saveHist('Scripts', t, out.value); } catch (e) {}
      } catch (err) {
        say(sayEl, err && err.calm ? '' : 'no', esc((err && err.message) || String(err)));
      }
      beats.style.opacity = '';
      write.disabled = false;
    });
  }

  /* ==========================================================================
     THUMBNAILS
     ==========================================================================
     1280x720 because that is the size YouTube asks for, drawn on a canvas
     here. The words, the colours and the export are local and always work,
     with or without a network. The background is the one part that can come
     from the image model — described in a sentence instead of hunting for a
     photo — and when it cannot, everything else still draws. */
  var lastPhoto = null;     /* the picture on the thumbnail, for as long as this page is open */
  function thumbPanel(box) {
    if (box.dataset.view === 'thumbnails') return;
    box.dataset.view = 'thumbnails';
    box.innerHTML =
      '<h1 data-t="st_thumb_h">' + tr('st_thumb_h') + '</h1>' +
      '<p class="lede" data-t="st_thumb_p">' + tr('st_thumb_p') + '</p>' +
      '<div class="card">' +
        '<div class="two">' +
          '<div>' +
            '<label for="ncxTitle" data-t="st_big">' + tr('st_big') + '</label>' +
            '<input id="ncxTitle" type="text" maxlength="40" value="POV: it worked" data-tph="st_big_ph" placeholder="' + tr('st_big_ph') + '">' +
            '<label for="ncxSub" data-t="st_small">' + tr('st_small') + '</label>' +
            '<input id="ncxSub" type="text" maxlength="46" data-tph="st_small_ph" placeholder="' + tr('st_small_ph') + '">' +
            '<label for="ncxLook" data-t="st_look">' + tr('st_look') + '</label>' +
            '<select id="ncxLook">' +
              '<option value="0" data-t="st_look0">' + tr('st_look0') + '</option>' +
              '<option value="1" data-t="st_look1">' + tr('st_look1') + '</option>' +
              '<option value="2" data-t="st_look2">' + tr('st_look2') + '</option>' +
              '<option value="3" data-t="st_look3">' + tr('st_look3') + '</option>' +
            '</select>' +
            '<label for="ncxShot" data-t="st_pic">' + tr('st_pic') + '</label>' +
            '<input id="ncxShot" type="file" accept="image/*">' +
            '<label for="ncxPrompt" data-t="st_ai_pic">' + tr('st_ai_pic') + '</label>' +
            '<input id="ncxPrompt" type="text" maxlength="160" data-tph="st_ai_pic_ph" placeholder="' + tr('st_ai_pic_ph') + '">' +
            '<div class="row">' +
              '<button id="ncxPaint" data-t="st_ai_go">' + tr('st_ai_go') + '</button>' +
              '<button class="go" id="ncxSave" data-t="st_savepng">' + tr('st_savepng') + '</button>' +
            '</div>' +
            '<div class="say" id="ncxSay2" style="display:none"></div>' +
          '</div>' +
          '<div><label data-t="st_preview">' + tr('st_preview') + '</label><canvas id="ncxCanvas" width="1280" height="720"></canvas></div>' +
        '</div>' +
      '</div>';

    var c = $('#ncxCanvas', box), ctx = c.getContext('2d');
    var title = $('#ncxTitle', box), sub = $('#ncxSub', box), look = $('#ncxLook', box);
    var shot = $('#ncxShot', box), sayEl = $('#ncxSay2', box);
    var photo = lastPhoto;
    keepBoxes(box, 'thumbnails', ['ncxTitle', 'ncxSub', 'ncxLook', 'ncxPrompt'], $('#ncxSave', box).parentNode,
      function () { photo = lastPhoto = null; shot.value = ''; draw(); });

    /* HANDED OVER FROM AN IDEA. "Make a thumbnail" on the Ideas panel leaves
       the title here and comes to this route, so the words are already in the
       box rather than being retyped from the card two screens back. Taken once
       and cleared, so opening Thumbnails on its own later starts clean. */
    try {
      var seeded = sessionStorage.getItem('nc_thumb_text');
      if (seeded) {
        sessionStorage.removeItem('nc_thumb_text');
        title.value = seeded.slice(0, 40);
        title.dispatchEvent(new Event('input'));
      }
    } catch (e) {}

    var LOOKS = [
      { bg: '#05070E', ink: '#00E5FF', sub: '#9fb3c8' },
      { bg: '#12030B', ink: '#FF3D9A', sub: '#e6b9cd' },
      { bg: '#0E0E0E', ink: '#B6FF4A', sub: '#b8c9a8' },
      { bg: '#0B0620', ink: '#C4B5FD', sub: '#a99fd6' }
    ];

    function draw() {
      var L = LOOKS[+look.value] || LOOKS[0];
      ctx.fillStyle = L.bg;
      ctx.fillRect(0, 0, 1280, 720);

      if (photo) {
        /* Cover, then darken, so the words stay readable over any picture. */
        var r = Math.max(1280 / photo.width, 720 / photo.height);
        var w = photo.width * r, h = photo.height * r;
        ctx.drawImage(photo, (1280 - w) / 2, (720 - h) / 2, w, h);
        var g = ctx.createLinearGradient(0, 0, 0, 720);
        g.addColorStop(0, 'rgba(0,0,0,.35)');
        g.addColorStop(1, 'rgba(0,0,0,.78)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1280, 720);
      } else {
        var g2 = ctx.createRadialGradient(1050, 150, 0, 1050, 150, 900);
        g2.addColorStop(0, L.ink + '33');
        g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2;
        ctx.fillRect(0, 0, 1280, 720);
      }

      var words = title.value.trim() || ' ';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      /* Shrink to fit rather than overflow: a thumbnail with the last word
         missing is worse than one set a little smaller. */
      var size = 132;
      var lines;
      do {
        ctx.font = '800 ' + size + 'px "Plus Jakarta Sans", Segoe UI, system-ui, sans-serif';
        lines = wrap(ctx, words, 1080);
        size -= 6;
      } while ((lines.length * size * 1.12 > 430 || lines.length > 3) && size > 44);

      var y = 700 - (sub.value.trim() ? 84 : 40) - lines.length * size * 1.12;
      lines.forEach(function (ln, i) {
        var ly = y + i * size * 1.12;
        ctx.lineWidth = Math.max(6, size * 0.13);
        ctx.strokeStyle = 'rgba(0,0,0,.75)';
        ctx.lineJoin = 'round';
        ctx.strokeText(ln, 90, ly);
        ctx.fillStyle = i === 0 ? L.ink : '#ffffff';
        ctx.fillText(ln, 90, ly);
      });

      if (sub.value.trim()) {
        ctx.font = '600 46px "Plus Jakarta Sans", Segoe UI, system-ui, sans-serif';
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(sub.value.trim(), 90, 640);
        ctx.fillStyle = L.sub;
        ctx.fillText(sub.value.trim(), 90, 640);
      }
    }

    function wrap(c2, text, max) {
      var w = String(text).split(/\s+/), out = [], line = '';
      for (var i = 0; i < w.length; i++) {
        var t = line ? line + ' ' + w[i] : w[i];
        if (c2.measureText(t).width > max && line) { out.push(line); line = w[i]; }
        else line = t;
      }
      if (line) out.push(line);
      return out;
    }

    [title, sub, look].forEach(function (el) {
      el.addEventListener('input', draw);
      el.addEventListener('change', draw);
    });

    shot.addEventListener('change', function () {
      var f = shot.files && shot.files[0];
      if (!f) { photo = lastPhoto = null; return draw(); }
      var img = new Image();
      img.onload = function () { photo = lastPhoto = img; draw(); };
      img.onerror = function () { say(sayEl, 'no', 'That image could not be read.'); };
      img.src = URL.createObjectURL(f);
    });

    /* ----------------------------------------------------------------------
       THE BACKGROUND, PAINTED
       ----------------------------------------------------------------------
       The image model draws the picture only. The title is NOT asked for in
       the prompt and is drawn afterwards by the canvas above, because image
       models spell badly at thumbnail sizes and a misspelt word baked into a
       picture cannot be fixed — whereas text on the canvas stays editable,
       stays in the reader's language, and is stroked for contrast so it holds
       up small. So the model is told to leave room for it rather than to
       write it.

       The result goes into the same `photo` slot as an upload, so the looks,
       the darkening gradient, the text layer and the PNG export need no idea
       where the picture came from. */
    var paint = $('#ncxPaint', box), wish = $('#ncxPrompt', box);

    paint.addEventListener('click', async function () {
      var want = (wish.value || '').trim();
      if (!want) { say(sayEl, 'no', tr('st_ai_need')); wish.focus(); return; }
      if (typeof window.ncAsk !== 'function') { say(sayEl, 'no', tr('st_no_ai')); return; }
      paint.disabled = true;
      say(sayEl, '', tr('st_ai_busy'));
      try {
        var r = await window.ncAsk(
          'Generate a YouTube thumbnail BACKGROUND image, 16:9, bold and high contrast, ' +
          'still readable when it is the size of a postage stamp. One clear subject, ' +
          'simple background, nothing cluttered.\n' +
          'Leave the left half and the bottom third uncluttered — large text will be placed ' +
          'there afterwards. Do NOT draw any words, letters or numbers in the image.\n' +
          'It is for a channel run by a teenager: nothing frightening, nothing adult, ' +
          'no real person\'s face.\n' +
          'The picture: ' + want,
          { model: 'gemini-2.5-flash-image' });
        if (r && r.err) { say(sayEl, r.care ? '' : 'no', esc(r.err)); return; }
        if (!r || !r.image) { say(sayEl, 'no', tr('st_ai_none')); return; }
        var img = new Image();
        img.onload = function () {
          photo = lastPhoto = img;
          /* An uploaded file and a painted one are the same slot, so clear the
             file input — otherwise the box still names a picture that is no
             longer the one on the canvas. */
          try { shot.value = ''; } catch (e) {}
          draw();
          say(sayEl, 'ok', tr('st_ai_ok'));
        };
        img.onerror = function () { say(sayEl, 'no', tr('st_ai_none')); };
        img.src = r.image;
        try { if (typeof window.logSkill === 'function') window.logSkill('thumbnail'); } catch (e) {}
        try { if (typeof window.addPts === 'function') window.addPts(10); } catch (e) {}
      } catch (e) {
        say(sayEl, 'no', esc((e && e.message) || String(e)));
      } finally {
        paint.disabled = false;
      }
    });

    wish.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); paint.click(); }
    });

    $('#ncxSave', box).addEventListener('click', function () {
      try {
        c.toBlob(function (blob) {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = 'novaclip-thumbnail.png';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 20000);
          say(sayEl, 'ok', 'Saved at 1280&times;720.');
        }, 'image/png');
      } catch (e) {
        say(sayEl, 'no', 'The browser would not export the canvas.');
      }
    });

    draw();
  }

  /* ==========================================================================
     STUDIO — a snapshot, honestly labelled
     ========================================================================== */
  /* clipper.js draws this one. It is a separate file because it is the only
     panel here that is also the answer to a legal question, and the reasoning
     belongs next to the code rather than buried in the middle of this one.
     If the file did not load, say so rather than showing an empty card. */
  function clipperPanel(box) {
    if (window.NC_CLIPPER && typeof window.NC_CLIPPER.mount === 'function') {
      window.NC_CLIPPER.mount(box);
      return;
    }
    if (box.dataset.view === 'clipper-missing') return;
    box.dataset.view = 'clipper-missing';
    box.innerHTML =
      '<h1>AI clipper</h1>' +
      '<p class="lede">clipper.js did not load, so there is nothing to show. ' +
      'Reload the page; if it keeps happening the file is missing from the server.</p>';
  }

  /* audio-editor.js draws this one, same arrangement as the clipper: the
     panel is a separate file because it is a tool in its own right, and this
     file only routes to it. */
  function audioPanel(box) {
    if (window.NC_AUDIO_ED && typeof window.NC_AUDIO_ED.mount === 'function') {
      window.NC_AUDIO_ED.mount(box);
      return;
    }
    if (box.dataset.view === 'audio-missing') return;
    box.dataset.view = 'audio-missing';
    box.innerHTML =
      '<h1>' + (tr('st_aud_h') || 'Audio editor') + '</h1>' +
      '<p class="lede">audio-editor.js did not load, so there is nothing to show. ' +
      'Reload the page; if it keeps happening the file is missing from the server.</p>';
  }

  /* voicePanel() WAS HERE. It drew tts.js at #/voice, and the row, the route
     and the script tag in trends.html went together. The tool itself is in
     the editor. */

  /* posted.js draws this one. Same arrangement as the clipper and the audio
     editor: the panel is its own file and this one only routes to it. */
  function postedPanel(box) {
    if (window.NC_POSTED && typeof window.NC_POSTED.mount === 'function') {
      window.NC_POSTED.mount(box);
      return;
    }
    if (box.dataset.view === 'posted-missing') return;
    box.dataset.view = 'posted-missing';
    box.innerHTML =
      '<h1>' + (tr('st_post_h') || 'What you have posted') + '</h1>' +
      '<p class="lede">posted.js did not load, so there is nothing to show. Reload the page; ' +
      'if it keeps happening the file is missing from the server.</p>';
  }

  function studioPanel(box) {
    if (box.dataset.view === 'studio') return;
    box.dataset.view = 'studio';

    var channel = '';
    try {
      var yt = JSON.parse(localStorage.getItem('nc_yt') || '{}') || {};
      channel = yt.channel || '';
    } catch (e) {}
    box.innerHTML =
      '<h1 data-t="st_studio_h">' + tr('st_studio_h') + '</h1>' +
      '<p class="lede" data-t="st_studio_p">' + tr('st_studio_p') + '</p>' +
      '<div class="card">' +
        '<div class="facts">' +
          '<div class="fact"><b>' + esc(channel || '—') + '</b><span data-t="st_fact_ch">' + tr('st_fact_ch') + '</span></div>' +
        '</div>' +
        (channel ? '' : '<div class="say" style="margin-top:16px"><span data-t="st_studio_none">' + tr('st_studio_none') + '</span></div>') +
        '<div class="row">' +
          '<a href="analytics.html"><button class="go" data-t="st_openfull">' + tr('st_openfull') + '</button></a>' +
          '<a href="#/hype"><button data-t="st_hype_h">' + tr('st_hype_h') + '</button></a>' +
        '</div>' +
      '</div>';
  }

  /* ==========================================================================
     HYPE LAB — the real page, embedded
     ==========================================================================
     Deliberately an iframe rather than a rebuild. hype.html is ~550 lines of
     markup wired to hype.js; a second copy inside this file would be two
     things to keep in step forever, and the first time they disagreed nobody
     would know which one was right.

     The frame is only built once. Rebuilding it on every visit to the route
     would throw away a clip somebody had already dropped in and analysed,
     which is a minute of their time and the whole point of the tool.
     ========================================================================== */
  function hypePanel(box) {
    if (box.dataset.view === 'hype') return;
    box.dataset.view = 'hype';
    box.innerHTML =
      exitBar(tr('st_hype_h') || 'Hype Lab', 'hype.html') +
      '<h1 data-t="st_hype_h">' + tr('st_hype_h') + '</h1>' +
      '<p class="lede" data-t="st_hype_p">' + tr('st_hype_p') + '</p>' +
      '<div class="frame tall"><iframe id="ncxHype" title="Hype Lab" ' +
        'src="hype.html?embed=1" loading="lazy" ' +
        'allow="camera; microphone; clipboard-write"></iframe></div>' +
      '<p class="foot"><a href="hype.html" data-t="st_hype_own">' + tr('st_hype_own') + '</a></p>';
    wireExit(box);
  }

  /* Both tools, in a frame, exactly the way Hype Lab already sits here. The
     ?embed=1 is what makes it work: nova.js reads it and stands the rail, the
     top bar and the coin badge down, so what arrives inside the frame is the
     tool and none of the chrome this page is already wearing. */
  /* The 34px strip along the top of a full-screen tool. Built here rather than
     in CSS because it carries the tool's name and its own-page link, and it is
     the only way back to the rail once the rail is covered. */
  function exitBar(name, page) {
    return '<div class="exitbar">' +
      '<button type="button" class="ncxBack">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
        'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M15 18l-6-6 6-6"/></svg>' +
        '<span data-t="st_home">' + tr('st_home') + '</span></button>' +
      '<span class="who">' + name + '</span>' +
      '<a class="out" href="' + page + '" data-t="st_ownpage">' + tr('st_ownpage') + '</a>' +
    '</div>';
  }

  /* Leaving a full-screen tool, always to the same place: this page's own home,
     with the rail back.

     Not history.back(). The first version did that, on the reasoning that the
     browser's back button and this one should agree — and it was wrong in the
     obvious case. Go Editor, then AI Editor, then press it: back is #/editor,
     which is full screen too, so the button that says "leave full screen"
     left you in full screen. A fixed destination cannot do that.

     Not '#/studio' either, despite the label: in this rail Studio is the
     analytics panel. '#/' is the page the site rail means when it says
     Studio. */
  /* A tool that is hidden and kept goes on playing, with its Stop button hidden
     too. So whatever plays in it is paused, frames within the frame included. */
  function hush(root) {
    [].forEach.call(root.querySelectorAll('iframe'), function (f) {
      try {
        var w = f.contentWindow, st = w.__ncStore && w.__ncStore.getState();
        if (st && st.isPlaying) { if (st.setPlaying) st.setPlaying(false); else w.__ncStore.setState({ isPlaying: false }); }
        [].forEach.call(w.document.querySelectorAll('video,audio'), function (m) { if (!m.paused) m.pause(); });
        hush(w.document);
      } catch (e) {}
    });
  }
  function leaveFull() {
    if (!document.documentElement.classList.contains('nc-x-full')) return;
    location.hash = '#/';
  }

  function wireExit(box) {
    var b = box.querySelector('.ncxBack');
    if (b) b.onclick = leaveFull;
    var out = box.querySelector('.exitbar .out');
    if (out && editorFrame(box)) out.onclick = function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      saveEditor(box, function (ok) { if (ok) location.href = out.href; });
    };
  }

  /* THE EDITOR IS ASKED TO SAVE BEFORE ITS FRAME IS TAKEN AWAY.
     Drawing another panel removes the frame, and the editor's own save on the
     way out writes the timeline but not the files on it, which need a moment
     longer. So a clip added just before the row was changed was gone. Now the
     frame stays until it has answered. If it cannot save, the person is asked,
     because leaving then really does lose the newest edits. */
  var leaving = false;
  function editorFrame(box) { return box.querySelector('#ncxEditor, #ncxAiEditor'); }
  function saveEditor(box, then) {
    var f = editorFrame(box), ask = null;
    try { ask = f.contentWindow.__ncSaveNow; } catch (e) {}
    if (!ask) { then(true); return; }
    if (leaving) return;
    leaving = true;
    var over = false, note = null;
    var late = setTimeout(function () {
      note = document.createElement('div');
      note.setAttribute('role', 'status');
      note.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99995;' +
        'max-width:86vw;padding:12px 18px;border-radius:12px;background:#151b2c;color:#fff;font-weight:700';
      note.textContent = tr('st_ed_saving') || 'Saving your project…';
      document.body.appendChild(note);
    }, 400);
    var stop = setTimeout(function () { end(false); }, 30000);
    function end(kept) {
      if (over) return;
      over = true; leaving = false;
      clearTimeout(late); clearTimeout(stop);
      if (note) note.remove();
      then(kept !== false || window.confirm(tr('st_ed_unsaved') ||
        'Your newest edits could not be saved. Leave the editor and lose them?'));
    }
    try { ask().then(end, function () { end(false); }); } catch (e) { end(false); }
  }

  function editorPanel(box) {
    var voice = wantVoice; wantVoice = false;
    if (box.dataset.view === 'editor') {
      if (voice) { try { box.querySelector('#ncxEditor').contentWindow.NC_VOICE.open(); } catch (e) {} }
      return;
    }
    box.dataset.view = 'editor';
    box.innerHTML =
      exitBar(tr('editor') || 'Editor', 'editor.html') +
      '<h1 data-t="editor">' + tr('editor') + '</h1>' +
      '<p class="lede" data-t="st_editor_p">' + tr('st_editor_p') + '</p>' +
      '<div class="frame tall"><iframe id="ncxEditor" title="Editor" ' +
        'src="editor.html?embed=1' + (voice ? '&amp;voice=1' : '') + '" loading="lazy" ' +
        'allow="camera; microphone; clipboard-write"></iframe></div>' +
      '<p class="foot"><a href="editor.html" data-t="st_editor_own">' + tr('st_editor_own') + '</a></p>';
    wireExit(box);
  }

  /* aiEditPanel() WAS HERE AND IS GONE WITH THE ROW.
     It rendered publish.html in a frame for the '/publish' route. The route and
     the rail row were removed above, so the function had no caller — and a
     panel renderer nothing can reach is the kind of dead code that gets
     maintained for a year by mistake. publish.html itself is untouched and
     still opens on its own. */

  /* THE AI EDITOR: the editor, with ai-director.js's panel open.
     Its own frame and its own view name, not the Editor panel's frame with a
     flag flipped: the two rows are two doors, and somebody who opens the
     Editor after this one should get the plain editor, not a panel they did
     not ask for sitting over the preview. The project is the same either way,
     because the editor keeps it on this device, not in the frame.

     The link in the corner goes to editor.html?ai=1, so "open on its own
     page" keeps the panel open there as well. */
  function aiEditorPanel(box) {
    if (box.dataset.view === 'ai-editor') return;
    box.dataset.view = 'ai-editor';
    box.innerHTML =
      exitBar(tr('publish') || 'AI Editor', 'editor.html?ai=1') +
      '<h1 data-t="publish">' + (tr('publish') || 'AI Editor') + '</h1>' +
      '<p class="lede" data-t="st_aied_p">' + tr('st_aied_p') + '</p>' +
      '<div class="frame tall"><iframe id="ncxAiEditor" title="AI Editor" ' +
        'src="editor.html?embed=1&amp;ai=1" loading="lazy" ' +
        'allow="camera; microphone; clipboard-write"></iframe></div>' +
      '<p class="foot"><a href="editor.html?ai=1" data-t="st_editor_own">' + tr('st_editor_own') + '</a></p>';
    wireExit(box);
  }

  /* studio-post.js draws this one. If the file did not load, say so rather
     than showing an empty card. */
  function postAllPanel(box) {
    if (window.NC_POST && typeof window.NC_POST.mount === 'function') {
      window.NC_POST.mount(box);
      return;
    }
    if (box.dataset.view === 'post-missing') return;
    box.dataset.view = 'post-missing';
    box.innerHTML =
      '<h1 data-t="st_postall_h">' + (tr('st_postall_h') || 'Post everywhere') + '</h1>' +
      '<p class="lede" data-t="st_postall_missing">' + (tr('st_postall_missing') ||
      'This tool did not load. Reload the page.') + '</p>';
  }

  function photoPanel(box) {
    if (box.dataset.view === 'photo') return;
    box.dataset.view = 'photo';
    box.innerHTML =
      exitBar(tr('photo') || 'Photo', 'photo.html') +
      '<h1 data-t="photo">' + tr('photo') + '</h1>' +
      '<p class="lede" data-t="st_photo_p">' + tr('st_photo_p') + '</p>' +
      '<div class="frame tall"><iframe id="ncxPhoto" title="Photo editor" ' +
        'src="photo.html?embed=1" loading="lazy" ' +
        'allow="camera; clipboard-write"></iframe></div>' +
      '<p class="foot"><a href="photo.html" data-t="st_photo_own">' + tr('st_photo_own') + '</a></p>';
    wireExit(box);
  }

  /* ==========================================================================
     THE ROUTER
     ========================================================================== */
  var routed = null;   // the panel drawn last: the same one again keeps its place on the page
  function route() {
    var h = hash();
    /* Back during a scan: its full screen lay over the page that came next. */
    if (h !== '/trends' && stopScan) stopScan();

    /* Somebody with an old bookmark for a route that has moved. replace(),
       so the back button does not bounce them straight back here. */
    if (LEAVE[h]) { if (h === '/voice') wantVoice = true; location.replace(LEAVE[h]); return; }

    var main = $('main.nc-main');
    if (!main) return;
    var page = main.querySelector('.nc-page');
    var box = host();
    if (!box) return;

    var mine = PANELS[h];
    if (mine) {
      styles();
      var held = box.dataset.view === 'editor' || box.dataset.view === 'ai-editor';
      if (held && h !== '/' + box.dataset.view && !box.__ncSaved && editorFrame(box)) {
        saveEditor(box, function (ok) {
          if (!ok) { location.hash = '#/' + box.dataset.view; return; }
          box.__ncSaved = true;
          try { route(); } finally { box.__ncSaved = false; }
        });
        return;
      }
      /* A CLASS ON <html>, NOT AN INLINE STYLE ON .nc-page.
         React re-renders .nc-page after pushState, which threw away an inline
         display:none — so on the first click the app's own "STAGED" placeholder
         sat on screen underneath the real panel. A class on the root survives
         any number of re-renders below it, and the stylesheet does the hiding. */
      document.documentElement.classList.add('nc-x-open');
      /* The Editor and the AI Editor take the whole viewport; the four
         research panels stay a document in a column. Toggled rather than only
         added, so leaving one of them gives the rail and the page back. */
      document.documentElement.classList.toggle('nc-x-full', !!mine.full);
      if (page) page.style.display = 'none';
      box.style.display = '';
      tabStrip(h, main, box);
      /* BACK TO THE PLAIN COLUMN BEFORE ANY OTHER PANEL DRAWS.
         Trend Spotter adds .ncx-wide to get the app's own styling and the
         full width; nothing else wants either. Cleared here rather than in
         each of the other eight, because a panel that forgets would come out
         1180px wide with its form controls unstyled, and "the one you have
         to remember" is how that happens. */
      if (h !== '/trends') box.className = 'ncx';
      if (h === '/trends') trendsPanel(box);
      else if (h === '/ideas') ideasPanel(box);
      else if (h === '/scripts') scriptsPanel(box);
      else if (h === '/thumbnails') thumbPanel(box);
      else if (h === '/hype') hypePanel(box);
      else if (h === '/editor') editorPanel(box);
      else if (h === '/ai-editor') aiEditorPanel(box);
      else if (h === '/post') postAllPanel(box);
      else if (h === '/photo') photoPanel(box);
      else if (h === '/clipper') clipperPanel(box);
      else if (h === '/audio') audioPanel(box);
      else if (h === '/posted') postedPanel(box);
      else studioPanel(box);
      /* A panel opened from halfway down the trends list should start at the
         top of itself, not wherever the last screen was scrolled to. */
      try { if (routed !== h) { main.scrollTop = 0; window.scrollTo(0, 0); } } catch (e) {}
    } else {
      /* Hidden, NOT reset. Clearing dataset.view here made every panel rebuild
         itself on the way back: a script you had typed, a thumbnail you had
         set up, and — worst — the Hype Lab frame with a clip already dropped
         in and analysed. Leaving the view marked means returning to the same
         panel keeps its state, while switching to a different one still
         rebuilds, because the marker no longer matches. */
      document.documentElement.classList.remove('nc-x-open');
      document.documentElement.classList.remove('nc-x-full');
      box.style.display = 'none';
      hush(box);
      /* Hidden, not removed, so nothing waits. But the next press may leave
         the page altogether, so the save starts now. */
      try { if (!leaving && editorFrame(box)) editorFrame(box).contentWindow.__ncSaveNow(); } catch (e) {}
      tabStrip(h, main, box);
      if (page) page.style.display = '';
    }
    routed = h;
    markActive();
  }

  function boot() {
    fixRail();
    route();
    /* React rebuilds the rail on every route change and would put the dead
       hrefs back. Cheap to re-apply; the guards inside addItem and the panel
       renderers keep it from duplicating anything. The panel itself is outside
       React's subtree, so this never fights it. */
    try {
      new MutationObserver(function () {
        fixRail();
        /* AND route(), FOR THE ONE CASE boot() CANNOT HANDLE: arriving with a
           panel already in the URL. A link to trends.html#/photo, a bookmark,
           a reload while a tool is open — route() runs once in boot(), and at
           that moment React has not mounted main.nc-main yet, so route()
           returns at its first guard. Nothing changes the hash afterwards, so
           no hashchange, no popstate, no nc-route: the panel never opened and
           the app's own page sat there instead. Clicking the rail always
           worked, which is why it went unnoticed — that path does fire.

           Guarded on nc-x-open so this costs one call: the moment route()
           mounts the panel the class is set and this stops asking. It is the
           same guard that keeps the panel's own innerHTML — a mutation inside
           body — from calling route() in a circle. */
        if (PANELS[hash()] && !document.documentElement.classList.contains('nc-x-open')) route();
      }).observe(document.body, { childList: true, subtree: true });
    } catch (e) {}
    /* HASHCHANGE IS NOT ENOUGH, AND THAT IS WHY NONE OF THIS EVER APPEARED.
       The app's rail routes with history.pushState. pushState does NOT fire a
       hashchange event — the URL says #/scripts, and nothing is told. So this
       router never ran on a click, .nc-page kept its own placeholder up, and
       every panel in this file was unreachable except by typing the URL.

       It looked like it worked while it was being built because the hand-offs
       in here assign location.hash directly, and THAT does fire hashchange.
       The one path nobody exercised was the one every reader uses.

       Three listeners, because there are three ways the route can change:
         hashchange   a direct assignment, including this file's own hand-offs
         popstate     back and forward
         nc-route     pushState and replaceState, wrapped just below
       route() is cheap and idempotent — each panel returns immediately when
       its view is already mounted — so hearing the same change twice costs
       nothing and missing it costs everything. */
    window.addEventListener('hashchange', route);
    window.addEventListener('popstate', route);
    window.addEventListener('nc-route', route);

    /* SHUT THE DRAWER BEHIND YOU.
       On a phone the rail is a drawer, and the rows in it that this file owns
       are plain anchors to a hash. The app's router never sees them, so the
       state that holds the drawer open is never told to close — tap Scripts
       and the panel opens underneath a menu still covering it, which reads as
       the tap having done nothing.

       The backdrop is the bundle's own way out: it carries a click handler
       that closes the drawer. Pressing it is how this asks, rather than
       reaching into React's state, which is not ours to hold. */
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('.nc-drawer a[href^="#/"]');
      if (!a) return;
      setTimeout(function () {
        var back = document.querySelector('.nc-drawer-backdrop');
        if (back) back.click();
      }, 30);
    });

    /* Escape leaves a full-screen tool — but only while the focus is on this
       page. A keypress inside the iframe belongs to the iframe and never
       reaches here, and the Editor uses Escape itself, so this cannot be the
       only way out. It is the shortcut; the button in the strip is the way. */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') leaveFull();
    });

    /* Wrapping rather than replacing: the original is still called with the
       same arguments and its return value handed back, so React's router
       behaves exactly as it did and only gains a notification. */
    ['pushState', 'replaceState'].forEach(function (fn) {
      var orig = history[fn];
      if (typeof orig !== 'function' || orig.__ncWrapped) return;
      var wrapped = function () {
        var r = orig.apply(this, arguments);
        try { window.dispatchEvent(new Event('nc-route')); } catch (e) {}
        return r;
      };
      wrapped.__ncWrapped = true;
      history[fn] = wrapped;
    });
  }

  /* THE SAME ROUTES, FOR A PHONE.
     Below 900px the bundle hides .nc-sidebar, and the burger that opens its
     drawer version lives in the .nc-topbar that nova.js hides as a duplicate
     second header. Between the two, everything in this file was unreachable on
     a phone except the six the home screen happens to put on cards — Photo,
     Hype Lab and the analytics panel had no route at all, and from inside any
     panel there was no way back to Studio home.

     nova.js's phone menu renders this list under the site's own rows. Home is
     first because "get me out of this panel" is the commonest thing wanted
     from a menu opened inside one. */
  /* Built from RAIL, so it is the rail's rows in the rail's order. It used to
     be built from PANELS, which is in the order the panels were written and
     listed every tab of a group as a row of its own.

     `also` is the other addresses that should light the row: the tabs of a
     group, and for home the empty address a first visit arrives with. */
  window.NC_PHONE_ROUTES = RAIL.map(function (r) {
    if (r === '/') {
      return { href: '#/', label: tr('st_home') || 'Studio home',
               path: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5', also: ['', '#'] };
    }
    var spec = rowSpec(r), g = groupOf(r);
    return { href: '#' + r, label: (spec.key && tr(spec.key)) || spec.label, path: spec.icon,
             also: g ? g.tabs.map(function (t) { return '#' + t; }) : null };
  });

  window.NC_TRENDS_NAV = { fixRail: fixRail, route: route, panels: PANELS, groups: GROUPS, rail: RAIL };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
