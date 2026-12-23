/* ============================================================================
   NOVACLIP SERVICE WORKER
   ============================================================================
   Here so NovaClip can be installed — from the browser, and through PWABuilder
   for the Microsoft Store. It is written to be dull on purpose. This site has
   a video editor holding somebody's unsaved project, two live APIs, and
   seventy sound files that play through <audio>; a clever cache is a good way
   to break all three. Reliability first, offline second.

   WHAT IT WILL NOT TOUCH, AND WHY

   Anything that is not a GET. A POST is a thing happening, not a thing to
   keep.

   Anything on another origin. The AI worker, the leaderboard worker, fonts,
   map tiles, the pose model — all of it goes straight to the network, never
   into a cache. That rules out ever serving a stale answer from an API, and
   it means no session or account response can be written to disk here.

   Anything with a Range header. Audio and video are fetched in pieces; a
   cached 206 handed back later is a file that will not play. The sound effects
   and every video in the editor go through this path.

   Anything under /api/. There is nothing there today. There will be one day,
   and by then nobody will remember to come back and add this line.

   HOW THE REST IS SERVED

   Pages: network first. Online, you always get the page that is on the server
   — a stale page is how somebody ends up looking at last week's editor. The
   cached copy is the fallback for when the network is not there, and
   offline.html is the fallback for a page that has never been visited.

   Scripts and styles: network first as well, for the same reason. They pair
   with the HTML, and serving a fresh page beside a script from three deploys
   ago is worse than being a little slower.

   Images and fonts: the cached copy immediately, with a fresh one fetched in
   the background for next time. They are large, they change rarely, and one
   visit behind on a picture costs nobody anything.

   UPDATES

   No skipWaiting on its own. A new worker taking over a page that is already
   open would swap the files under a running editor. It takes over the next
   time the site is opened with nothing else running, which is the boring,
   safe moment. Bump CACHE below to retire everything cached by the old one.
   ============================================================================ */

/* Bump this to invalidate everything the previous version cached. */
/* Bumped whenever what is cached changes shape. v1 shipped before the sticker
   library, the effect previews, the RTL fixes and the new rail — and because
   nothing ever retired it, returning visitors kept being served the old files
   from it. A new name means activate() deletes the old cache outright. */
/* v3 adds the two skins and the two typefaces they are drawn in. A page that
   comes back from the cache in its own colours but with the fallback font is
   a visibly different page, so the fonts belong in the shell beside them. */
/* v4 adds photos.js, and retires a cache full of the pre-phone stylesheets.
   nova.js and jarvis.js are served network-first so they refresh themselves,
   but a returning visitor who goes offline before that happens would get the
   old rail and the old top bar back — which is the whole of the phone work
   undone. A new name is one line and rules that out. */
/* v5 adds the Studio's NexusStream skin and panels. The stylesheet is the
   reason for the bump rather than the script: a returning visitor offline
   would be served the cached analytics.html, which now asks for a stylesheet
   the old cache has never heard of, and a dashboard with the skin's markup
   and none of its CSS is worse than either version on its own. */
/* v6 adds the clip checker and the profile page's crypto helper. */
/* v7 adds avatar.js, and retires a cache holding the old profile page —
   which now asks for a script the v6 cache has never heard of, and would
   come back offline with a picker that does not exist. */
/* v8 adds trends-nav.js. */
/* v9 adds Hype Lab — hype.html and hype.js. The bump matters more than usual
   here: a returning visitor would otherwise get the new rail from the network,
   follow the new Hype Lab link, and land on a page the v8 cache has no entry
   for. */
/* v10: nova.js lost the site-wide typefaces it was injecting, and
   studio-nexus.js/.css gained the Optimize grid. Both are cached shell files,
   so without the bump a returning visitor keeps the old pair — headings still
   in the serif that was removed, and a Studio whose new tab points at a panel
   its cached script does not know how to fill. */
/* v11: trends-nav.js gained the in-app Scripts, Thumbnails and Studio panels,
   and hype.html gained the sidebar layout it was missing. Both are cached
   shell files. Without the bump a returning visitor keeps a rail whose items
   still navigate out of the app, and a Hype Lab whose content sits 872px below
   the fold. */
/* v12: Hype Lab moved into the Trend Spotter as an embedded frame. hype.html
   gained its embed mode and trends-nav.js gained the panel that holds it, and
   both are cached shell files — a returning visitor on v11 would get a rail
   that still navigates away from the app. */
/* v13: Video Ideas became a panel too, so the whole Trend Spotter rail is now
   in-app. trends-nav.js is a cached shell file and the old copy still shows the
   signpost screen. */
/* v14: leaderboard.js now accepts nc_username as a board name and asks for one
   when there is none. It is a cached shell file, and the bump matters here more
   than most: the old copy is the one that drops a score silently, so a
   returning visitor would keep the exact bug this fixes — and would keep it on
   all four game pages, since they share this one file. */
/* v15 adds photo-fx.js — the photo editor's effects library, levels and curves,
   and its five new tools. New file in the shell, so the cache has to be retired
   for it to be fetched at all. */
/* v16 adds media-probe.js. New file in the shell, and the editor asks for it
   before its own bundle — a returning visitor served the v15 cache would get an
   editor.html that requests a script the cache has never heard of. */
/* v17: the logo was redrawn in the site's own colours, both skins gained a
   light mode, and theme-bridge.js is new. logo.svg, the two theme stylesheets
   and the bridge are all cached shell files — without the bump a returning
   visitor keeps the teal mark and a black page inside a white rail, which is
   the exact pair of things this release fixes. */
/* v18: the Gen Z toggle in the top bar took its colours from three literals and
   was unreadable in light mode — 1.78:1 on the half you are being asked to
   click. It reads the palette now. nova.js is a cached shell file, so without
   the bump a returning visitor keeps the unreadable one on every page. */
/* v19 adds nova-guide.js. New file in the shell, and twenty-two pages now ask
   for it — a returning visitor on v18 would get the pages that reference it and
   no file to answer with, which is a help button that does nothing. */
/* v20: shield.html had the rail markup and none of the rail's CSS, so the rail
   laid out in normal flow and pushed the page 872px down — a blank screen with a
   rail on it. Both that page and parent.html carry the fix in their own markup,
   and both are cached, so without the bump a returning visitor keeps the blank
   page and the parent email that forgets itself. */
/* v21: the comment safety scanner read zero comments and printed a green
   "nothing harmful found" over the top of it. parent.html is a cached shell
   file, so without the bump a returning parent keeps a scanner that reports an
   all-clear it has no evidence for — which is the whole reason to bump. */
/* v22: the scanner's diagnostics said the connection was refused, and the
   reason was the scope — youtube.readonly reads the channel but is refused on
   every comment endpoint. analytics.html now asks for youtube.force-ssl too and
   parent.html names that as the cause. Both are cached shell files. */
/* v23: getting the Family Shield stops asking a parent to do a developer's
   chores — the install page builds a ZIP of just the extension and the shield
   announces its own ID, so nothing is copied by hand. shield.html and
   parent.html are both cached, and shield.html also gains Nova. */
/* v24: the AI Editor page's plan is now carried out on the timeline instead of
   printed as a list to work through by hand. Two new shell files, and both
   editor.html and publish.html reference them — a returning visitor on v23
   would get the pages and no files to answer with. */
/* v25: Nova is a character now. The guide's scan used to fly the assistant
   PILL into the middle of the screen; nova-mascot.js draws her instead, and the
   pill is left where the reader put it. The Publish page is the AI Editor —
   renamed in the rail, the tab title, the guide and all twenty languages.
   New shell file, twenty-three pages reference it, and nova.js carries the
   rename, so a returning visitor on v24 would get the old name and no mascot. */
/* v26: the AI Editor did not edit, because the CLIP never crossed. The plan
   went from one page to the other and the video stayed behind as a local
   variable, so the timeline was empty and the panel said "import your clip
   first" — a feature that appeared to do nothing. The clip now travels in
   IndexedDB, the result plays as soon as it lands, and the finished edit is
   handed over ready to post. publish.html and the two ai-edit files are all
   cached. */
/* v27: two more boards. Reaction gains the fastest single go beside the
   median, and the target game gains accuracy beside points — a number it has
   always counted and never posted. reaction.html, aim.html and leaderboard.js
   are all cached, and leaderboard.js carries the message that explains a board
   the deployed worker has not heard of yet. */
/* v28: the two new boards sit beside their originals instead of under them —
   a game with two boards is asking one question twice, and stacked the second
   one is below the fold. Both boards also carry their own name now; the header
   said "Leaderboard" on both, which side by side is worse than one board.
   leaderboard.js, reaction.html and aim.html are all cached. */
/* v29: the rail and the assistants. Progress left the rail (its two halves now
   live on pricing.html and the new history.html), History and Categories
   joined it, and jarvis.js and nova-guide.js are deleted — an old cache
   holding either would still serve pages that no longer exist, and this bump
   is what retires them. Two assistants were replaced by one: the n8n chat
   widget and the Nova voice pill are both removed, and nova-ask.js asks a
   single typed question three seconds in. categories.js is the one copy of
   the category list, shared by the first-run dialog and categories.html. */
/* v49: three things, all reported from the live site.

   The 656px of nothing at the foot of the home page was not empty space — it
   was the Creator Community section, 600px of heading, post form and comment
   list, sitting after </footer> and outside the #main.content wrapper
   altogether. Being down there it never qualified for the .reveal observer, so
   it stayed at opacity 0 and read as a gap. Moved inside the column, above the
   footer, where it was meant to be.

   The rail said "categories" twice: a Categories row in the You group, and the
   card in the foot that shows which category you are on. The row goes and the
   card stays — the card is the better control because it answers the question
   as well as changing it, and both pointed at the same page.

   And publish.html's Plan button opened with a bare `if (!file) return`.
   Pressing it with no clip in did nothing whatsoever — no message, no
   movement. Every other guard in that handler says what is missing; the first
   one anybody hits was the only silent one. It speaks now.

   index.html, nova.js and publish.html are all cached. */
/* v59: the app's own drawer is back on phones.

   Asked for after v58 routed around it. The burger that opens it lives in
   this page's .nc-topbar, which nova.js hides as a duplicate second header —
   true everywhere else, and not here, where that bar is also the only handle
   on the app's navigation. It shows again below 900px, sticking at 52px under
   the site bar rather than at 0 where it would slide beneath it, and without
   its points pill: two coin counts two pixels apart showing different numbers
   was the real complaint behind the rule, and the site bar keeps that job.

   fixRail worked on the FIRST .nc-sidebar, and on a phone there are two — the
   hidden desktop rail and the drawer, which borrows the class. So the drawer
   would have opened with the bundle's own rows, none of the three added here,
   and two rows still pointing where they used to. It runs over every rail now.

   And a row in the drawer closes it behind you. They are plain anchors to a
   hash, so the app's router never sees them and the state holding the drawer
   open was never told — tap Scripts and the panel opened underneath a menu
   still covering it. The bundle's own backdrop carries the close handler, so
   this presses that rather than reaching into React's state.

   trends.html and trends-nav.js. Both cached. */
/* v60: the Trend Spotter scan is this repo's now, and the Studio speaks the
   site's language.

   The bundled Trend Spotter had a niche box and a Scan button. Measured in a
   browser: typing a niche and pressing it made no request to anything,
   rendered no card, printed no error, and stored nothing. Two complaints came
   straight out of that one dead button — results that were "about another
   niche" (there were no results, so the page kept whatever was on it) and the
   Advanced Certificate's "Run a Trend Spotter scan" counter sitting at 0 after
   a dozen scans. A button that does nothing cannot count.

   So /trends is a panel in trends-nav.js now, beside the other eight, and the
   scan asks with { search: true } — search grounding on, deliberately. Without
   it a model answers about the world as it was when it was trained, which for
   a question with the word "trending" in it is the one answer guaranteed to be
   wrong. The niche is named three times in the prompt (as a quoted string, as
   a rule, and as a refusal condition) because drifting off it was the
   complaint. What it read is printed under the cards: a trend you cannot check
   is a rumour. logSkill('trend_scan') fires on an answer that arrived, not on
   the press — a scan that failed is not a scan.

   And the Studio's AI output is translated, not just its labels. Somebody
   reading the site in Farsi asked for the Studio in Farsi, and the trends are
   the Studio. The JSON keys stay English or the parser stops matching.

   trends-nav.js and nova.js. Both cached. */
/* v61: History records the whole site, pages come back where you left them,
   the Studio hero lede is centred, and the certificates ask for more.

   HISTORY WAS EMPTY BECAUSE ONLY ONE PAGE EVER WROTE TO IT. saveHist() was
   called from ai.html and nowhere else, so somebody who had spent an afternoon
   on the Studio, the Coder and the puppet found a page that said "no chats
   yet". The Coder, the animator and the Studio's three AI panels write to it
   now, the entry carries a time as a third element (parent.html reads x[0] and
   .length, so it does not notice), and the list is one column newest-first
   with the answer under the question instead of three questions per subject
   and nothing else. It also has a Clear button, which a page holding a record
   of what somebody asked should always have had.

   COMING BACK LANDS WHERE YOU LEFT. The browser restores scroll for its own
   Back button and cannot do it for a link, and every "back to the site" link
   here is an ordinary link — so the position is kept per path in
   sessionStorage, which dies with the tab. A #hash outranks it, a first visit
   is not restored, and the first wheel, touch or keypress stands it down.

   THE STUDIO HERO LEDE. Its own rule asks for margin:12px auto 0, and
   body.nova p{margin:0} is (0,1,2) against that rule's (0,1,0), so the auto
   margins never resolved and a 620px block sat hard left in a 976px hero with
   its text centred inside it. Fixed on specificity, in trends.html.

   THE CERTIFICATES ASK FOR MORE, AND CAN. Six skill ids carried all three
   tiers while six others were logged by real pages into a ledger nothing read
   — and three of those six had no Q_KEY, so a requirement built on them would
   have rendered as a blank row with a number after it. The keys exist now, in
   all twenty languages, and the tiers use them.

   nova.js, history.html, trends.html, coder.html, animator.js, trends-nav.js.
   All cached. */
/* v62: Video Ideas and Scripts rebuilt, and Hype Lab gets the whole screen.

   THE SHAPE PICKER NEVER REACHED THE MODEL. It offered six words — POV, To
   camera, List — and dropped the chosen one into the prompt as a bare label
   on its own line. A model reads "POV" the way you read it shouted across a
   room: it knows roughly what you mean and feels free to land somewhere
   adjacent, which is why four of six came back as ordinary talking-head
   videos with "POV:" typed at the front of the title. There are fifteen
   shapes now and each carries a sentence saying what it actually is; that
   sentence goes to the model, the label goes on the screen, and the format is
   named as a definition, as a rule over all of them, and as a condition for
   leaving one out.

   The forms went from three controls to six and five. That was asked for and
   it is also the fix: "six ideas about skateboarding" has a thousand right
   answers and a model handed a thousand right answers picks the blandest.
   Length, energy, what they can actually film with, and how it opens and ends
   each cut that down to something the answer has to commit to.

   SCRIPTS ASKS FOR BEATS. It used to ask for three labelled paragraphs and
   drop them in a textarea — an essay about a video rather than something
   anybody could stand up and film, with no idea what is on screen while the
   words are said and a "30-second script" that ran fifty. Each beat now
   carries a length, the words out loud and what the camera is looking at,
   the panel adds the seconds up, and it says out loud whether the draft fits
   the length that was asked for. The textarea stays, holding the same script
   as plain text, because Copy, Download and the hand-off to the AI Editor all
   read it.

   Both panels are laid out for the screen they are on: an auto-fit option
   grid that is three across on a laptop and one on a phone, and results in
   cards rather than a single column with 600px of empty space beside it.

   And Hype Lab is full:true, like the Editor, the AI Editor and Photo. It is
   a player with a retention curve under it, and it was the last tool still
   living in a 940px column.

   trends-nav.js and nova.js. Both cached. */
/* v63: the app's own Trend Spotter design is back, on a backend that goes
   two passes deep — and the ask card stops covering the phone drawer.

   THE DESIGN WAS NEVER MISSING. The bundle shipped a whole Trend Spotter:
   hero, search bar, niche chips, a live scan meter, an animated radar with
   clickable signals, cards with badges and metric tiles and sparklines, a
   platform breakdown, hooks, opportunities and a detail modal. All of it is
   in trends.html's stylesheet — .nc-trend-card, .nc-radar-point, .nc-metric,
   .nc-bar-fill, .nc-platform-best, .nc-hook-quote, .nc-modal and about forty
   more — and none of it had ever been on screen, because the scan that was
   meant to fill it made no request and returned nothing. v60 replaced it with
   something that worked and looked like a form. This is the original markup
   and the original class names, driven by a scan this repo owns.

   TWO PASSES. One grounded in live search asking only what is rising, with
   momentum, crowding and fit judged per trend; one asking what this creator
   would actually make of them, returning hooks, gaps and platforms. Small
   schemas come back whole, and a failure in the second still leaves the first
   on screen. Crowding is asked for and shown because "rising" alone sends a
   small channel straight at what the big channels already own. Scans are
   cached per niche/window/size for the session, so pressing a chip twice
   costs one call, not two.

   LIGHT MODE, WHICH THE BUNDLE NEVER HAD. Its palette sets --nc-text, which
   nova.js flips, but --nc-panel and the border tokens are flipped by nobody —
   so every .nc-card on this page was a dark panel with dark text on it in
   light mode. Survivable with a hero and three cards on screen; not
   survivable with twenty. The surfaces flip now; the accents do not.

   AND THE ASK CARD STANDS DOWN FOR AN OPEN MENU. It is fixed at z-index
   99950 and fires three seconds in, which is exactly how long it takes to
   press the burger on a phone — so it landed on top of the drawer and covered
   the first four rows. The drawer was there and it worked; it just could not
   be seen. It waits for the menu to close now, steps aside if one opens under
   it, and no longer grabs focus when it opened itself on a phone, because
   that raised the keyboard over the page.

   trends-nav.js, trends.html, nova.js, nova-ask.js. All cached. */
/* v64: you can see what an effect or a transition does before you use it —
   and there is now something different to see.

   THE PANELS SHOWED YOU NOTHING. Thirty-six effects and twenty-six
   transitions, each a name and a 16px line icon. You chose Kaleidoscope over
   Prism by reading two words. Every tile has a live thumbnail now, drawn on
   your own footage when the project has any and on a built-in test card when
   it does not.

   ALL TWENTY-SIX TRANSITIONS WERE THE SAME FADE. The renderer never read
   transitionIn.type — the only places that field appears at all are two
   tooltips on the timeline. Checked rather than assumed: one clip at one
   playhead with fade, slide and cube rendered three byte-identical PNGs.
   editor-fx.js implements the named geometry through the __ncGrade draw hook,
   so Slide slides, Iris opens, Cube turns and Checker fills in diagonally. Ten
   types at the same playhead now give ten different frames.

   FIVE EFFECTS HAD NO RENDERING AT ALL. filmGrain, emboss,
   chromaticAberration, shake and zoomPunch were in the panel, in the effects
   object and in the AI presets, and in no branch of the filter builder. Their
   sliders moved and nothing happened. The three colour ones have a filter now;
   shake and zoomPunch are movement, so they live in the same per-frame hook as
   the transitions.

   AND STUDIO-KIT WAS DELETING TWENTY-ONE EFFECT TILES. Its artSlot() walks up
   from a label looking for an art box to fill, and decorate() empties whatever
   it returns. In the Transitions panel that is the icon box, which is right.
   In the Effects panel there is no art box, so it returned the tile — and
   emptying the tile deleted the slider. Twenty-one of the thirty-six effects
   had no control left in the DOM; the only survivors were the fifteen whose
   names it does not recognise. It now refuses any candidate holding a form
   control or text, and skips tiles editor-fx.js has claimed.

   editor-fx.js (NEW), editor.html, studio-kit.js. All cached. */
/* v65: the eleven duplicate effects are eleven different effects, clips move
   between lanes, and the arrow keys move a clip in time.

   ELEVEN OF THE THIRTY-SIX WERE LITERALLY ANOTHER ONE. Not similar — the same
   filter string: vintage==sepia, pixelate==posterize==ascii,
   scanlines==dots, halftone==crosshatch, mirror==wave. Thirty-six names,
   five looks between those eleven. They could not have been separated inside
   a filter chain, which is why they never were: CSS cannot pixelate, quantise
   to a palette, draw a character grid, rotate a halftone screen, hatch,
   mirror a half or displace a scanline. So ten of them are drawn now — real
   block averaging, a real level quantiser, a real character ramp, a real
   45-degree dot screen, real crossed strokes, real horizontal displacement —
   and sepia stays a filter because sepia is what sepia is. They run inside
   the editor's draw loop on the real frame, so the preview shows them and the
   export contains them, and the panel thumbnails call the same functions.

   MOVING A CLIP BETWEEN LANES. The timeline's drag handler captured the
   clip's trackId once at pointerdown and never read clientY at all, so the
   vertical axis was discarded and the clip sprang back. The store's moveClip
   always took a trackId; nothing was ever passing one. Lanes light up as you
   drag over them, an audio lane refuses anything that is not audio and says
   so, and the correction goes through setState so one drag is still one undo.

   THE ARROW KEYS MOVE TIME, NOT THE PICTURE. They were nudging
   transform.positionX and positionY — moving the video inside the frame,
   which is a once-a-project job — while sliding a clip a frame earlier had no
   key at all. Left/Right is now one frame, Shift one second, Up/Down the next
   lane that will take the clip. Nothing selected and the playhead keeps the
   keys. Clicking a clip also takes the keyboard off the project-name field,
   which the bundle's preventDefault had been leaving focused.

   AND THE REACTION GAME ACCUSES YOU OF BEING A ROBOT. A single go under 100ms
   is faster than signal reaches the back of the eye, so it is a guess that
   landed. NovaClip's own human check appears, and folds the moment you touch
   it.

   editor-fx.js, editor-lanes.js (NEW), editor.html, reaction.html. All cached. */
/* v66: a new project has two video lanes, and a project can hold more than
   one timeline.

   THE SECOND VIDEO LANE. A new project opened with V1, A1, T1 — one video
   lane — so the first thing anybody tried after lane-dragging shipped had
   nowhere to land: the only other lanes are audio, which refuses video, and
   text. A fresh project gets V1, V2, A1, T1 now. Four rows is what fits the
   timeline's default height; a fifth would open the editor with a scrollbar
   in it. Only a pristine project is ever touched — three lanes named exactly
   as the bundle makes them and no clips. There is deliberately no "already
   done this" flag: the first version kept one and it was wrong in the most
   ordinary case, because the editor autosaves every eight seconds, so closing
   the tab sooner than that saved nothing and the flag stopped the lane ever
   coming back.

   MORE THAN ONE TIMELINE. A strip of tabs above the lanes. Each timeline has
   its own lanes, clips and markers; the media library, the settings and the
   project name stay shared — which is the difference between this and a
   second project, and the whole point: upload once, cut it four ways. Undo
   travels with the timeline, in memory, so Undo on Timeline 2 can never
   restore a clip into Timeline 1.

   Two bugs worth remembering, both found by measuring rather than reading.
   The project id does not exist when the editor opens — the projects layer
   writes it on its first save — so timelines made in the first seconds were
   filed under 'default', and the next lookup found nothing and built a fresh
   empty one over the top; the shelf is carried across the one time the name
   changes. And the boot order was backwards: stashing the live store into the
   active timeline as soon as the store existed saved the editor's empty
   startup state over the real work, because the project restore lands seconds
   later. nc_timelines is written every two seconds and on pagehide, so it is
   never staler than the project's own save, and on boot it is applied to the
   store rather than read from it.

   editor-lanes.js, editor-timelines.js (NEW), editor.html. All cached. */
/* v67: when one AI runs out, the next one is asked — and every panel of the
   editor can explain itself.

   THE FAILOVER, IN BOTH HALVES. ai-worker.js used to pass a vendor's 429
   through faithfully and that was the end of every AI feature until the quota
   window rolled over. It now tries the vendors it has keys for in turn —
   Gemini, OpenRouter, OpenAI — and only reports a failure when all of them
   have failed; /health lists the order it can actually use. A 400 and a 401
   still stop where they happen, because a bad request is bad everywhere and a
   broken key hidden behind a working fallback survives for a month. Images
   and grounded searches never switch: only Gemini serves them, and an
   ungrounded guess presented as a searched answer is a worse answer, not a
   fallback. nova.js does the same one level up — the shared worker, then a
   model on your own machine if Ollama is running — and stands a route down for ten
   minutes once it has said it is out, so the next feature on the page does
   not pay for the same refusal. The answer says who wrote it through two
   headers the worker now exposes, and a switch is mentioned once per session
   in whatever language the site is in.

   HELP PER PANEL, NOT PER PAGE. The rail has thirteen buttons, the inspector
   five tabs, and four of the rail buttons open a window of their own — and the
   only help near any of it was the top bar's "?", which answers for the whole
   application. A "How?" button now sits at the bottom of whichever column you
   are in, knows which panel is open, and answers about that one. The steps are
   written into the file and read off the running editor, so they work offline
   and cannot drift into being AI-generated guesses; the ask box is for the
   question that is not on the card, and it sends the panel's own steps and the
   state of the project with it. In a language that is not English the card is
   translated once by the model and kept — one request, not twenty-one, which
   is what the first version cost before the chips stopped asking.

   ai-worker.js, nova.js, editor-help.js (NEW), editor.html. All cached. */
/* v68: the outage that lasts days, rather than the one that lasts minutes.

   The failover in v67 switches vendors when one runs out of requests, and that
   is the wrong medicine for the failure that actually takes the site down for
   three days: a retired model. A model that no longer exists answers 404, not
   429, and 404 was deliberately not switchable — so every AI feature on the
   site died and stayed dead, with the page saying "the AI is broken" and
   nothing anywhere naming the two files holding the dead string.

   A MODEL THAT IS GONE NOW FALLS BACK TO ANOTHER MODEL AT THE SAME VENDOR.
   Not to another vendor: only Gemini can search and only Gemini takes an
   image, so a retired gemini-3.6-flash should become gemini-2.5-flash-lite,
   not become OpenAI. ALLOWED_MODELS was already the list of what this site is
   willing to ask for, and it doubles as the list of what to try next; image
   models are kept out of a text fallback and text models out of an image one.
   Only when the vendor has nothing left does it cross to another vendor, and
   the failure message then names every model/vendor pair it asked. nova.js
   runs the same list on the direct route, where nothing else can help, and
   remembers the name that answered for the rest of the tab.

   AND THE DIAGNOSIS IS ON THE SITE NOW, NOT ONLY IN A WORKER URL.
   /health?probe=1 used to spend one call on one hard-coded model, which
   answers "is the key working" — not the question you have on day three,
   which is WHICH of these names is still served. It probes every allowed
   model and reports each one, plus which are alive and whether the default is
   among them. The Profile self-check calls it when that section is opened, so
   the AI row can say "the key works, the model name is dead, here is the one
   to use" instead of a green tick above a site that does not work.

   ai-worker.js, nova.js. All cached. */
/* v69: the assistant is on every screen now, and it knows which one.

   The "?" in the top bar had two problems. It was not everywhere: the bar is
   not drawn inside a frame (ncBuildBar returns null under ?embed=1), and
   Studio shows the Photo tool, the editor, the AI Editor and Hype Lab as
   frames — so the screens with the most to explain were the only ones with no
   help button at all. And it was not specific: a page is not a place.
   trends.html is ten screens behind a hash and the editor is twenty-two
   panels, so somebody in the Memes panel asking how to put words on a meme
   got a paragraph about dropping a clip on the timeline.

   nova-help.js works the place out — the editor's own panel via
   editor-help.js, else the Studio route from the hash, else the framed tool,
   else the page — prints it at the top of the card so you can see whether it
   understood, and asks the AI about that screen. The steps are not copied: it
   reads nova-guide.js's table, and the model gets those steps plus the
   heading and buttons actually on screen, so an answer names real controls.
   In the editor it stands down, because editor-help.js already knows the rail
   and the inspector tabs.

   Built for somebody stuck rather than somebody reading: the ask box is at the
   top, three real questions sit under it as one-tap buttons, the written steps
   are folded away so the card does not open as a wall of text, and the button
   says "Help" rather than being an unlabelled circle in a corner.

   Loaded from nova.js rather than a script tag — a tag is thirty-four files to
   edit and thirty-four chances to miss one — and nova-guide.js comes with it,
   since six pages had never loaded that either.

   nova-help.js (NEW), nova.js. All cached. */
/* v70: telling two 429s apart, and a self-check that actually asks.

   ai-worker.js allows 20 requests a minute per IP and says "too many requests
   from this connection" when it refuses. ncSayWhy matched that on /rate limit/
   and rewrote it as "the shared AI is out of free requests" — a different
   problem with a different fix, and a day spent looking at Google for
   something that never left Cloudflare. Everyone behind one router shares that
   allowance, so it is the failure that looks exactly like a dead AI while
   every key involved is fine. The two now read differently.

   And the Profile self-check has a second AI row that asks the AI a real
   question the way a page does. /health says the Worker is deployed;
   /health?probe=1 says the key and the model are good; both can be green while
   the site is dead, because they are GETs and the AI is a POST that goes
   through the rate limiter and the allowed-model list first. The new row
   reports the HTTP status and the reason verbatim, which ncAsk now carries out
   instead of dropping.

   nova.js. All cached. */
/* v75: one help button in the editor, not three.

   The editor had the Help pill, the bar's "?" and two "How?" pills of
   editor-help.js's own — three buttons for one job, one of them twice, all
   answering about the same panel. The two How? pills are gone.

   editor-help.js is not gone, and none of what it knows is deleted: TOPICS is
   still the twenty-two panel walkthroughs, now() still works out which panel,
   window or inspector tab is open, and state() still reports the timeline.
   nova-help.js reads all three — that is where "Emojis, in the video editor"
   comes from, and the walkthrough Nova lands for it, and now the clip count
   and selection that let an answer say "the clip you have selected". Its card
   is still built and still opens from __ncHelp.open(); it has no button of its
   own any more, so the measuring that kept two pills glued to two moving
   columns went with them.

   nova-help.js no longer stands down in the editor, which it did only because
   those pills existed. It also means the frame announces itself properly
   there, so Studio's Editor panel shows one pill instead of the host's and the
   frame's together.

   editor-help.js, nova-help.js. All cached. */
/* v76: the two cheap fixes to the AI bill.

   Grounding was the most expensive line in the product: about $35 per thousand
   grounded requests, which made one Trend Spotter scan cost roughly what
   eighteen ordinary AI answers cost — and 80% of that was the search, not the
   model.

   THE WORKER DOES THE SEARCH ITSELF when SEARCH_API_KEY is set. Brave or
   Serper, six results, pasted into the prompt as context, and the model asked
   WITHOUT the grounding tool — a few dollars per thousand instead of
   thirty-five. The page cannot tell: the sources come back in
   groundingMetadata exactly where nova.js already reads them. With no secret
   set, or if the search fails or returns nothing, it falls through to Gemini's
   own grounding and behaves as it always did. A request we grounded ourselves
   is only text by the time it leaves, so it can also fail over to another
   vendor — a second, quieter win.

   AND THE SAME PUBLIC QUESTION IS PAID FOR ONCE. Grounded answers are cached
   in KV for six hours under a hash of the request AS IT ARRIVED — not of the
   payload after the results are pasted in, which would change between two
   askers a minute apart and never hit. A hit skips the search and the model.
   Ordinary prompts are never cached: they are cheap, often personal, and have
   no business in a shared store.

   nova.js passes searchQuery through; trends-nav.js sends the question a
   person would actually type rather than the three hundred lines of
   instructions around it.

   ai-worker.js (deploy it — a push does not), nova.js, trends-nav.js. */
/* v133: the editor's AI tools answer back, and the long one can be stopped.
   Reported as "the AI tools lag or do nothing". Driven in a browser against a
   generated clip, that is three faults and only one is slowness. Every answer
   the panel gives — results and refusals alike — went into a span measured at
   133x28 and 10px, so "Select a clip on the timeline first", far and away the
   most common outcome, was a whisper in the corner of a row, and a result
   fifty characters long was cut off mid-sentence. "Time the Captions" ended
   by adding caption cards, which selects one, so the very next tool answered
   "That clip has no media file behind it" about a video in plain view. And
   "Find the Scenes" seeked the WHOLE asset every 0.25s — measured at 764ms
   for 6s of video and 3287ms for 30s, about 110ms a second — with no progress
   and no way to stop, so a five-minute source was half a minute of a
   thumbnail-sized spinner. It also scanned from the start of the file
   whatever the clip was trimmed to: on a clip showing 10s-18s of a source it
   split at 3.25s and 7.25s, two cuts that are not in the clip at all.

   editor-ai.js is NEW and editor.html loads it — they go together. Also in
   sw.js's SHELL, so it is there offline, which is where the tools refuse most
   and the refusal is the only explanation. */
/* v132: a scan keeps its own language when the site changes language.
   Reported as the Trend Spotter results not being translated, with a
   Portuguese page whose results were English. Scanning IN Portuguese was
   never broken — the prompt has always carried langNote(). Scanning first and
   switching the language after was, and it reproduces exactly: the subtitle
   and the metric labels translated because they carry a data-t, while "Rising
   in {niche}" and the HOT / GAP pills are built from a template and kept the
   language they were built in; the radar line was worse, still carrying
   data-t="ts_radar_idle" from before the scan, so the dictionary pass wrote
   "idle" back over "2 signals in football" while the results sat underneath.
   And the trend names are the model's own sentences, which no dictionary can
   reach. trends-nav.js now listens to nc-lang — the event applyLang() fires
   for exactly this case — rebuilds everything it owns from the scan in hand,
   and asks for the model's sentences once, keeping the originals so going
   back is free and exact. The scan cache is keyed by language too: without
   that, re-scanning after a switch replayed the old language and never
   reached the model.

   trends-nav.js. Cached, so without the bump the fix never arrives. */
/* v131: the trend scan takes the screen.
   Pressing Scan ran the radar at 470px under the form, the chips and the two
   selects — on a 1280x800 screen its top edge was at y=789, so the whole scan
   happened below the fold while the AI passes took their fifteen seconds. And
   the sweep never moved: the markup was copied from the bundle but the
   rotation lives in the bundle's own rAF loop, so what was there was a frozen
   cone. For the length of a scan the radar, the hint and the step meter now
   move into one fixed stage, the cone turns, and the signals land on a radar
   filling the window before it gives the page back. The range rings and the
   crosshairs are new too — the bundle draws those from an inline SVG that did
   not come across either, and one thin circle at 870px reads as unfinished.

   trends-nav.js, and only trends-nav.js. The radar on trends.html itself is
   this file's, not the bundle's: the bundle renders its own copy at 0x0 on
   that page. Cached, so without the bump a scan keeps happening off-screen. */
/* v130: the transport under the player, and two bugs wearing each other's
   clothes.

   THE TRANSPORT. Play, jump-to-start, jump-to-end and the timecode were up in
   the top bar beside the project name and the export button — where a
   document app puts its chrome, not where a video app puts its transport.
   They sit under the picture now, centred, which is the last thing that still
   read as "not CapCut". Moved with position:fixed rather than by relocating
   the nodes: the header is React's and its children are reconciled on every
   render. Taking them out of flow also gave the header its room back, which
   is what stopped Export being pushed off the right edge at 1280.

   THE PANEL WENT THROUGH THE TOP OF THE SCREEN, AND THAT IS WHY THE EDITOR
   STUTTERED. The browsers carry their own max-height, chosen before the
   timeline took 340px off the bottom of the window. Measured at 1040px tall:
   the transitions panel's top came out at -16. A panel that does not fit does
   not scroll, so its grid never overflowed, so all forty-four previews
   counted as on-screen and were redrawn every pass — the culling written to
   stop exactly that was culling nothing. 53fps with the panel open and 50ms
   worst frames. With a ceiling on the panel it is 60fps and 17ms.

   Two guesses before that were wrong and are worth recording: throttling the
   preview loop to 30fps bought two frames a second, and reusing the scratch
   canvas instead of allocating one per draw bought none. Profiling said the
   painters cost 4.1ms for all forty-four, which was never the problem. The
   problem was that nothing was being skipped.

   AND THE LANGUAGE PICKER WAS THE CONTROL THE LAYOUT ATE. .themewrap scrolls
   sideways when its contents do not fit, with the scrollbar hidden, so on a
   narrower window it silently cut whatever sat at the right-hand end — which
   is the language picker. Measured in Portuguese: fits to 1500, 13px short at
   1440, 150px short at 1280. The three words Tema / Estilo / Idioma label
   controls that already say what they are, so they give way first, and the
   cyber-theme picker — decoration rather than a setting — goes next. Every
   width from 1280 up now fits with nothing cut. */
/* v129: the CapCut arrangement, nine more transitions, eight real effects.

   THE LAYOUT. Measured at 1600px, the timeline was 1244 wide: it lived inside
   the centre column, so it stopped where the media panel started and the
   bottom-left of the window was a media browser nobody looks at while
   cutting. Every editor built for this job runs the timeline the full width
   along the bottom, because its usable length is how many seconds you can see
   at once. It is 1600 now — about four more seconds in view at the default
   zoom.

   And the tabs lie down. Fourteen tools were a vertical strip of icons down
   the far left edge, each a 14px glyph with a 9px word under it. CapCut and
   everything like it puts them as a row across the TOP of the panel they
   open. That was the thing that actually made this not look like CapCut, and
   it was the answer when asked which part was missing.

   Done with a grid over the bundle's own elements — no markup moves — and the
   centre column dissolved with display:contents so the timeline can span
   every column. It is a toggle in the header and the answer is kept per
   device, because a layout that cannot be turned off is one somebody is stuck
   in.

   Six floating pills from six different files all anchor to the bottom-left
   of the window, which used to be below the timeline and is now on top of the
   tracks. They get one shelf along the bottom of the preview.

   NINE MORE TRANSITIONS, all painters: swirl, pixelise, soft bars, bloom out,
   camera shake, stretch, soft circle, roll up and a negative hit. Eighteen
   painters now, forty-four transitions in the browser, and no two of them
   render alike across a cycle.

   EIGHT EFFECTS THAT A FILTER STRING CANNOT DO: duotone through a real
   luminance map, tilt-shift that blurs only the top and bottom, chromatic
   aberration that scales with distance from centre, fisheye, thresholded
   bloom, god rays, soft focus and a real kaleidoscope.

   A SCRATCH CANVAS REMEMBERS WHAT THE LAST PAINTER DID TO IT. Three of the
   eight drew nothing at all, and the duplicate check reported them as
   identical to each other — which is what "all three drew nothing" looks like
   from outside. scratch() hands back the same canvas and a 2D context keeps
   its state, so a painter finishing with globalCompositeOperation at
   destination-in hands that to whoever asks next. It never showed up before
   because the older painters all change canvas size, and resizing resets the
   context. fresh() is scratch() with the state put back.

   editor-fx.js, editor-trans.js, editor-layout.js (NEW), editor.html and
   studio-kit.js go together. */
/* v128: transitions that rewrite the frame instead of sliding it.

   WHY THEY LOOKED LIKE A SLIDE DECK. Every transition in editor-fx.js
   returned the same kind of thing: a transform of the whole clip. Move the
   rectangle, scale it, fade it, clip it to a shape. That is exactly the
   vocabulary a presentation tool has, and a cut between two shots came out as
   two rectangles sliding past each other with a hard edge down the middle.

   What a real editor does during the handover is rewrite pixels: the seam is
   soft and irregular, the frame smears in the direction it is leaving, the
   channels come apart and back together, light blooms across the cut. None of
   that is expressible as translate/scale/rotate, so none of it was there.

   The machinery already existed and was wired only to effects. The draw loop's
   last act for a clip is one drawImage; installPainter borrows it, renders the
   frame to a scratch canvas and lets painters rewrite it. A transition is the
   same shape of problem, so it now gets the same stage — nine of them: a
   feathered luma sweep, a directional whip smear, a zoom-blur punch, real
   per-channel RGB separation, slice displacement, a film burn drawn as a
   screen composite, a liquid row warp, a soft clock wipe and a grain
   dissolve. Measured: each changes the frame, each progresses with the
   transition, and no two of the thirty-five render alike across a cycle.

   AND A PLACE TO CHOOSE THEM, WHICH IS HALF THE WORK. The editor's own
   Transitions panel is drawn by the React bundle from a list inside the
   bundle, so a transition added to editor-fx.js is one the renderer will
   happily run and nothing can select. Nine invisible transitions are nine
   transitions that do not exist. editor-trans.js is a browser for all
   thirty-five, each tile running the real thing over two frames, applied
   through the store so undo takes it back.

   studio-kit.js had to learn about the panel, and this was the sharpest case
   yet: the tiles are named "Slice glitch", "Liquid warp", "Film burn" — every
   one contains an effect name, so its matcher claimed them and artSlot()
   emptied the element it decorated. Every label in the panel vanished and a
   category chip grew a thumbnail of itself.

   editor-fx.js, editor-trans.js (NEW), editor.html and studio-kit.js go
   together. */
/* v127: a panel that could not be closed, and an AI check that could not run.

   THE CLOSE BUTTON WAS 332 PIXELS OUTSIDE THE PANEL. moderate.js puts its
   result over the editor with an x in the header, and the header title is the
   clip's filename. A filename off a download site is one unbreakable
   45-character token, and a flex item defaults to min-width:auto — it refuses
   to shrink below its own content. So the title laid out at its natural width
   and shoved the button along with it.

   Measured, with the filename from the report: the panel is 400px, the title
   took 677px, and the x ended 332px past the panel's right edge where
   .ncmod{overflow:hidden} painted it out of existence. The button was always
   in the markup and always had its handler; there was nothing on screen to
   click. min-width:0 and an ellipsis fix it, the full name moves to the
   tooltip, and Escape closes it too — the reflex when something is in the way.

   AND "COULD NOT ASK THE AI — THAT PROMPT IS TOO LONG" WAS NOT THIS CODE.
   Reproduced against the deployed worker with a payload shaped exactly like
   the one moderate.js sends, then run against ai-worker.js in this repo: the
   repo accepts it and the deployed worker refuses it. The worker was simply
   older than the file. Deploying it turned the refusal into a real Gemini
   response, which is the whole fix — no code here changed for it.

   That is the second time a worker has been behind its file in this repo, so
   wrangler.ai.toml is new and joins the other two: one config per worker,
   named for it, --keep-vars for the same reason as the server one. */
/* v126: the Portuguese sounds like somebody from here wrote it.

   The translation was correct European Portuguese and slightly stiff: right
   words, no warmth, the register of an instruction manual on pages that are
   meant to be fun. Twenty-three lines rewritten in the way teenagers in
   Portugal actually talk — "Ainda não há nada por aqui!", "bora, sê o
   primeiro", "o que está mesmo a bombar no teu nicho", "Partilha uma cena
   nova".

   WHERE IT WAS NOT APPLIED, WHICH MATTERS MORE THAN WHERE IT WAS. Nothing on
   safety, privacy, moderation, payment or the parental controls was touched,
   and that is checked rather than intended: the suspension rules, the
   personal-details rule, the crisis line, the card-scanner notice and the
   Stripe line are asserted to contain none of it. A sentence telling a
   thirteen-year-old what gets their account suspended, or a parent where
   their card details go, is not a place to be chummy — and the brief this
   came from says so itself.

   Two phrases in the list were not in the table. They were skipped rather
   than invented: one is a dictionary key in nova.js that already reads well,
   the other is a pattern rule. Adding rows that nothing looks up would have
   counted as done and changed nothing on screen.

   Feature names are untouched. Renaming Feed, Studio or Editor is a
   consistency change across nova.js, the rail and twenty pages, not a
   translation, and half-done it would leave one feature with two names. */
/* v125: a cart that can hold more than one thing, and a banner that stopped
   being true.

   "DEMO MODE. NO STRIPE LINKS ARE CONFIGURED YET, SO CHECKOUT IS A
   SIMULATION." The cart said that whenever the Payment Links table was empty
   — and that table stays empty on purpose now, because the pay worker is the
   other way of taking money and the better one. So the cart told every buyer
   that their real payment was a simulation. The line is kept for the case it
   actually describes, no worker AND no links, and shows in no other.

   "COULD NOT WORK OUT WHICH PLAN THIS IS." The checkout took one plan id, so
   any cart with two things in it was refused — and refused with a sentence
   that blamed the cart. It knew perfectly well what was in it; it had nowhere
   to send more than one. The worker takes a list now: three certificates are
   one checkout, with a line each and quantities, priced from the worker's own
   table so a cart that says 0.01 on the way in is still charged the real
   price.

   ONE THING IT STILL CANNOT DO, AND SAYS SO. A Stripe Checkout Session is one
   mode: subscription or one-off, never both. A plan and a certificate
   together are genuinely two checkouts and no amount of code here makes them
   one. That is now said in the cart, before the buyer commits to anything,
   instead of at the end as if they had filled the cart wrong. Two
   subscriptions on different intervals are the same problem and get the same
   treatment.

   The per-item price check moved with it. It read the first item's price and
   then priced the whole cart, so a currency one plan carries and another does
   not would have sent Stripe a line with no amount.

   pay-worker.js has to be DEPLOYED for any of this — a push does not deploy
   it. pricing.html and i18n-ui.js go with it. */
/* v124: the Family Dashboard's front door, and who is standing at it.

   The gate was one flat card with six fields stacked in it, left-aligned in a
   1000px column, so the first thing a parent saw was a wide grey slab and a
   wall of inputs — on a site whose other pages are centred, spaced and lit. It
   read as a form to get past rather than as the front door of the thing they
   came for. Reported, fairly, as ugly.

   Centred and narrowed to the width of the thing being read. A shield badge
   at the top, the same one the dashboard header carries, so the page asking
   for the PIN and the page behind it are visibly the same place. And the three
   stages the flow already had — confirm the email, your details, set a PIN —
   drawn instead of implied: they were always there, they were simply never
   shown, so each one arrived as a surprise. Labels above the fields, because a
   placeholder leaves as soon as somebody types and takes the only description
   of the field with it.

   AND IT NOW ASKS WHO THE PARENT IS. The dashboard knew a PIN, an email and a
   child's age, and nothing about the person holding it — so every sentence on
   it said "the parent" and the alert emails were addressed to nobody. A name
   and a relationship are two fields, and the header greets them instead:
   "Guardian - Maria Silva - this device".

   Both stay on the device with the PIN. There is no account behind this
   dashboard, and a parent's name is not a thing to start sending to a server
   in order to print a greeting. privacy.html says exactly that, in this same
   commit, and distinguishes it from the name a parent gives when they switch
   on teaching, which does go to the server because money is paid to it.

   One thing checked rather than assumed: the security question had its colours
   typed inline, and it looked like a light-mode bug. It was not — nova.js
   styles every select from --nc-sel-bg with !important, and measured it comes
   out white on a light page either way. The inline pair was dead code that
   merely looked like a bug. Removed so one control is described in one place.

   parent.html, privacy.html and i18n-ui.js go together: the first collects it,
   the second says so, and the third is the only reason the new labels are not
   English in twenty languages. */
/* v123: three bugs on the payment screen, two of them in front of a buyer.

   NO WAY OUT OF THE DIALOG. Four modals on pricing.html — the PIN gate, the
   card scanner, the cart and the checkout — each had <button class="coclose">
   with nothing inside it. The CSS positioned the button and gave it a font
   size; an empty button is 0x0, so there was nothing to click. Reported as
   "cant exit this page", from the payment screen, which is the worst place on
   the site to be stuck. The x is content now rather than CSS, the box is a
   44px touch target, and Escape closes it — which is the first thing anybody
   tries.

   "COULD NOT WORK OUT WHICH PLAN THIS IS." The cart stored the heading text
   and checkout found the plan by matching that text against the headings on
   the page. The same string, until the page is re-rendered in another
   language or in Gen Z mode — then the stored copy matches nothing and a
   correctly filled cart cannot be paid for. Reproduced by adding in English
   and returning in Portuguese. The cart carries data-plan now, which does not
   move; the name match is kept only for carts saved before this.

   AND EVERY CHECKOUT WOULD HAVE FAILED ANYWAY. The request sent
   `currency: CUR`, and CUR is the TABLE of currencies, not the selected one.
   The worker stringified it to "[object object]" and looked for a price under
   that key. Found by watching what the page actually sent rather than by
   reading the line, which is the only way this one shows up.

   And the pay worker's address is in the page at last. It was read from
   localStorage alone, so every visitor would have had to run a setItem in
   their own console first — which is what "payments are not switched on yet"
   was really reporting, while the worker sat deployed and healthy.

   pricing.html and pay-return.html go together: one starts the session, the
   other confirms it, and one with an address and one without means a buyer
   pays and comes back to a page that cannot check it. */
/* v122: a purchase that survives the tab being closed.

   Entitlement was written in exactly one place — the return page, by the
   browser coming back from Stripe. So a purchase lived on the device that
   made it. Pay on a phone and the laptop never knew. Pay and close the tab
   before the return page loaded and nothing knew at all, including the
   account, and the only record was in Stripe. With a live key that is a
   parent charged real money for nothing.

   The pay worker's webhook writes it against the account now, and
   /account/state delivers it to any device that signs in. The webhook fires
   whether or not anybody is looking at a page, which is the whole point of it.

   A TICKET, NOT THE ACCOUNT CODE. The obvious wiring sends the NovaClip code
   to the pay worker and on into Stripe's session metadata. That code is the
   password reset, the second device and the recovery route in one string, so
   putting it in a third party's logs and exports hands out account access in
   order to sell a subscription. What travels instead is a random ticket, good
   for a day, that means nothing except "a checkout was started for this
   account" — issued by the server worker against code and key, resolved by it
   on the way back, and useless to anybody who intercepts it.

   And the pay worker still has no KV binding, deliberately. It asks over one
   signed endpoint that can do exactly one thing: add a plan to the account a
   ticket names. The worker holding a payment key does not also get read and
   write over every account.

   GRANT_SECRET is the one secret that goes on BOTH workers and must match:
   the pay worker signs with it, the server worker checks with it. Two
   different values is the failure that looks like success — checkout works,
   Stripe gets its 200, and every grant is silently refused.

   nova.js, pricing.html, pay-worker.js, leaderboard-worker.js and
   push-secrets.sh go together. Deploy BOTH workers: the browser half without
   the server half asks for a ticket that nothing issues, and carries on
   without one. */
/* v121: Looks — a grade in one press, and a word is not a request for a
   preview of that word.

   Thirty-six effects and fifteen colour controls is a lot of dials and no
   starting points. Twenty-four presets name the feeling and set the sliders,
   and every tile is drawn through NC_FX with the effects it applies, so the
   thumbnail is the thing that will happen rather than a picture of it.

   TWO BUGS FOUND BY DRIVING IT RATHER THAN BY READING IT.

   Undo ate the clip. updateClipEffects and its three siblings change a clip
   without recording anything — right for a slider being dragged, wrong for a
   look, which is one decision moving up to four groups of fields at once.
   Without an entry of its own the next Ctrl+Z stepped past the look to the
   entry before it, which was the clip being created, and the clip vanished.
   editor-looks.js pushes history once before the four calls.

   And three category chips grew to twice the width of the others. The chips
   are named Retro, Glow and Glitch; studio-kit.js decorates any leaf element
   whose text is an effect name with a 48px moving thumbnail, and a chip is a
   button, which is in its scan. It already skips the panel editor-fx.js owns,
   for the same reason — two previews of one effect in one tile — so the Looks
   panel is skipped there now too.

   editor.html, editor-looks.js (NEW) and studio-kit.js go together: the first
   loads the file, and without the third the chips come back decorated. */
/* v120: the pages the Portuguese pass never reached, and the theme bug under
   a cyber theme.

   PROFILE.HTML WAS NEVER READ. The three earlier Portuguese passes walked the
   site signed out, so every page behind an account was invisible to them and
   "Change password", "Sign out on this device" and the recovery-code note sat
   in English under a Portuguese top bar — on the one page somebody opens when
   something has already gone wrong. The sweep seeds an account now.

   AND THE WORD LIST WAS THE WRONG INSTRUMENT. Those passes decided a string
   was English by looking for an English word in it, which only ever found text
   that happened to contain one. Rendering each page twice — once in English,
   once in Portuguese — and collecting every text node, placeholder, title and
   aria-label byte-identical in both measures it instead: a translated string
   differs, one with no entry does not. That found 804 more phrases, among them
   the twelve title and aria-label strings on the top bar of all thirty-five
   pages, English in all nineteen languages, with no way around them for anyone
   using a screen reader.

   DROPDOWNS WERE SKIPPED ON PURPOSE AND IT COST TWENTY-ONE LABELS. The phrase
   walker excluded OPTION, so the security questions, the report reasons and
   the two analytics sort orders were English everywhere while their
   translations sat in the table. The exclusion was guarding the language and
   theme pickers, whose options are names; neither set is a key in either
   table, checked rather than assumed, so both are passed over anyway.

   A PHRASE WITH A COUNT IN IT CANNOT BE KEYED ON. "0 of 11", "Showing 60 of
   10,003", "Picked for Gaming", the trial pill and its tooltip: thirteen
   pattern rules now cover them, and a captured group is looked up in the table
   before it goes in, so the category comes through translated too.

   HALF BLACK, HALF LIGHT. The snippet in every page's <head> paints a cyber
   theme's background before the first frame, with an inline style, because at
   that moment there is no sheet to put it in. Nothing ever cleared it. Switch
   light to dark with any of the twelve skins on and the palette, the cards,
   the bar and the text turned over while the page's own background stayed
   where it was — an inline style beats every sheet. Every page, both
   directions, every skin, and never without one, which is why it took a skin
   to reproduce. ncPaintSkin repaints that inline style now, and clears it when
   the skin is removed.

   nova.js and i18n-ui.js go together — the pattern rules live in the second
   and are read by the first. */
/* v119: Portuguese, and two bugs under it that were never about Portuguese.

   THE TRANSLATION PASS COULD BE STARVED, AND WAS. nova.js re-runs the pass
   when the DOM grows, debounced 120ms so a React mount is one sweep. A plain
   debounce has no ceiling: a page whose DOM changes more often than every
   120ms — a game writing a score, a counter, anything animated — pushed the
   pass ahead of itself forever and it never ran once. Measured by adding a
   node whose exact text is in the dictionary: translated on aim.html, where
   the game is all canvas; left in English on flap.html and index.html, where
   something always moves. Both had the observer and the phrase. It now gives
   up waiting after 600ms of continuous movement, which fixed it in all
   twenty languages at once.

   A PARAGRAPH WRITTEN ACROSS THREE LINES OF HTML COULD NEVER MATCH. The
   phrase layer keys on the text node, and a node carries the newlines and
   the indentation of the source. raw.trim() left those inside the key, so a
   line of copy wrapped in the markup looked up nothing — in every language.
   Forty lines across fourteen pages failed this way. The key is the words
   now, whitespace collapsed, with the node's own leading and trailing space
   put back around the translation.

   AND THE CAP WAS 120 CHARACTERS. The phrase layer carries whole lines of
   page copy now; the longest is 314. Twenty-nine phrases sat in the file and
   were skipped before they were ever looked up. 400 covers them.

   PORTUGUESE ITSELF. Walking all 34 pages with the site set to pt and reading
   every text node the walker reads: 159 lines of English at the start, 0 at
   the end, outside the legal prose on terms.html and privacy.html that
   i18n-ui.js deliberately leaves to a translator. 214 phrases added, European
   Portuguese throughout — ficheiro not arquivo, ecrã not tela, guardar not
   salvar, transferir not baixar. Each row carries its nineteen slots with one
   filled; nova.js reads an empty slot as "nothing to say", so the other
   eighteen languages are exactly where they were and the rows are ready for
   them. Three Brazilian forms in nova.js's own tables went too (Mídia,
   Salvar, Baixar), with two strings nobody had translated at all.

   offline.html translates itself now, in a dozen lines at the bottom of the
   page: it loads no scripts on purpose, so it was the one page that could not
   be reached by any of the above — English at the one moment the site has
   already failed somebody once.

   nova.js, i18n-ui.js, offline.html. */
/* v118: two bugs found by auditing the site rather than by using it.

   THE ACADEMY WAS THE ONE PAGE IN ENGLISH ONLY. Every data-t key on the site
   was listed and checked against the translation table: 195 keys across 25
   pages, and the 22 with no entry anywhere were all of them academy.html's.
   tr() answers '' for a key it does not know and the apply loop treats an
   empty answer as "nothing to write", so the markup stayed — which means a
   reader in Portuguese, Arabic or Japanese got the whole Academy in English
   while the rail and every other page around it turned over. The Academy is
   also the one page where somebody is deciding whether to spend money. 22
   keys x 20 languages added, and the page checked at 360px in German and
   Russian (the long ones) and Arabic, because a translation that overflows
   its box is a different bug rather than a fix.

   AND EVERY NOVACOIN ON A PAGE SHARED ONE GRADIENT ID. ncCoinMark() wrote
   id="ncCoinG" into every coin it drew, so two coins on a page — the rail and
   the shop, the shelf and the price — meant two elements with the same id and
   a second coin filled from the first one's gradient. Nothing looks wrong
   today because the two gradients are identical; the day one of them is
   re-rendered or removed, the other one's fill goes with it. Counted per call
   now. Found by loading all 36 pages and listing duplicate ids, which is also
   how it was confirmed gone.

   Everything else the audit looked at came back clean: every local src and
   href resolves, the precache list matches the disk, nothing throws on load
   or on pressing some 500 controls across the site, and the deployed bytes
   still match the repo.

   nova.js. */
/* v117: the editor on a phone, and three things that were wrong on one.

   THE ORDER DOWN THE PAGE WAS THE WHOLE PROBLEM. The editor already had a
   phone block — the panels stacked, the page scrolled, the header wrapped —
   and measured at 390x844 it produced a 1755px page in the order tools (371)
   · preview (388) · properties (231) · timeline (422). The video in the
   middle. Touch the timeline and the picture has scrolled off the top; look
   at the picture and the timeline is off the bottom, and editing is watching
   a change and judging it. Now it is preview · timeline · properties ·
   tools, done with `display: contents` on two wrappers rather than by moving
   any node, because the app is React and moved nodes come back. With the
   header down from 234px to 100px the preview sits at 208-461 and the
   timeline starts at 461, so both are on screen with nothing scrolled.

   THE HEADER LOST WHAT IT DID NOT NEED on a phone: a second NovaClip
   wordmark directly under the site bar's own, the project name printed twice
   (the field and the project button), the Simple/Complex toggle that changes
   one tab out of fourteen, and a timecode that says what the playhead shows.
   The fourteen-tab rail lies down into two rows of seven instead of a 64px
   column, and the floating clip finder goes — its whole job is in the Media
   tab's search.

   THE PROJECT BUTTON WAS OFF THE SIDE OF THE SCREEN, and had been. It is
   fixed, positioned from script, and at 390px its left edge measured x=473:
   the project name and the way into the project list, both simply gone on a
   phone. The timeline's Video/Audio/Text filter row was overflowing too —
   «Text» at x=380 on a 360px screen — which never showed up before because
   the timeline was the fourth thing down the page and nobody could see it.

   AND THE ASK CARD NO LONGER OPENS ITSELF OVER THE EDITOR. It is 340px wide
   and lands three seconds in on top of the preview and the tools. The button
   in the header still opens it, which is the version somebody asked for.

   Captions, Beats and Reframe each picked their own left offset — 18, 140,
   240 — which on a phone is three blobs across the bottom of the work; they
   are thirds of the width now, and Help and the trial message step up above
   them.

   nova-ask.js, editor.html, editor-phone.js (NEW — the two go together). */
/* v116: the editor's keyboard, and the card that had been eating it.

   THE ASK CARD WAS KILLING EVERY SHORTCUT IN THE EDITOR. nova-ask.js opens
   itself three seconds into a page and focused its text box. On the editor
   that is not a nuisance, it is the end of the keyboard: from the next
   keystroke on, S no longer split, Space no longer played, Delete no longer
   deleted, and every letter went quietly into a prompt box in the corner. It
   was found by building the keyboard layer below and watching twelve keys do
   nothing — the focus moved to INPUT#ncaIn after exactly one keypress, every
   time. The card no longer takes focus when it opened itself, on any screen;
   pressing Ask Nova still does, because then the text box is the thing that
   was asked for. The file already had this instinct for phones and the reason
   was never about phones.

   AND THE EDITOR HAS A KEYBOARD NOW. Not one new capability: thirty-seven
   effects, fifteen colour controls, speed, reverse, keyframes and transitions
   were all already there. What was missing was the speed of driving them, and
   for short-form that is the same thing as power — a sixty-second edit is
   forty cuts. , and . step a frame, J K L shuttle, I and O trim to the
   playhead, [ and ] nudge, C and V copy and drop, D duplicates, X removes and
   closes the gap, Shift 1-5 set the speed, R reverses, P punches, F fits the
   project on screen, and ? lists all of it, because a shortcut nobody knows
   about is worth nothing.

   Trimming is split-then-delete, so the app does its own arithmetic on the
   source window rather than this file keeping a second copy of that rule.
   Nothing takes a key the app already uses — the ones it claims were measured
   by asking the running app, not read off the bundle — and Ctrl, Cmd and Alt
   are passed straight through.

   nova-ask.js, editor.html, editor-keys.js (NEW — the two go together). */
/* v115: two bugs found by driving the deployed site, not the repo.

   THE FAMILY DASHBOARD SAID NOTHING ON A FIRST VISIT. It asks the worker what
   the parent-email state is as soon as the page loads — but nova.js creates
   the account in the background, and on a device that had never been here
   that round trip had not finished yet. The read rejected with "no account on
   this device", the catch swallowed it, and a parent arrived at a dashboard
   with no message at all. The first visit is the only visit this screen is
   for. It waits for the account now, and makes one itself if nova.js has not
   — which is what academy.js already does, for the same reason: nobody signs
   in to this site, so a page that needs an account has to be willing to
   produce one.

   THE TRIAL BAR WAS SITTING ON THE EDITOR'S DROP ZONE. A status bar pinned to
   the bottom of the screen lands on whatever happens to be at the bottom of
   the page. Measured on a 360px phone: 175px tall, over "Drop media here",
   swallowing every click for twelve seconds; on tools.html, over the heading;
   and the end-of-trial one never went away at all. It is a notice, so it now
   behaves like one — transparent to the pointer except for its own close
   button and link, clamped to three lines (175px became 69px), gone on the
   first scroll, tap or key, and the end-of-trial one capped at 45 seconds
   rather than for ever.

   The width sweep reports all clean at all seven sizes for the first time:
   the two #nctrialbar findings that have been in every run for weeks are the
   ones that just went.

   nova.js, parent.html. The worker is unchanged — and it is deployed now,
   so /academy/free, /academy/profile and /parent/email/* answer for real. Set
   MAIL_KEY and MAIL_FROM and the parent email works. */
/* v114: the parent's confirmation is a real email, and the break screen has
   a link.

   THE CODE THAT GUARDED THE PARENTAL CONTROLS WAS PRINTED ON THE SCREEN.
   parent.html invented a six-digit number in the page, kept it in a variable
   and showed it with "(Demo)" in front of it. The person that step exists to
   keep out is the person holding the device, so the PIN, the daily limit, the
   under-13 block, the locks and consent to earn money teaching all rested on
   a number the child could read off their own screen.

   The worker makes the code now, keeps a hash of it for twenty minutes and
   sends it to the address through an email provider. The browser is never
   told what it is, and there is no fallback that shows it: with no provider
   configured the dashboard says so and stops, because that fallback IS the
   bug. Five wrong guesses kill the code; one send a minute per account and
   per address, six a day, so an endpoint that emails anybody cannot be used
   to email everybody. The body is fixed — no field in it is written by the
   caller. A confirmation now belongs to the account rather than to one
   browser, so setting up on the phone after the laptop does not ask twice.

   Needs two Worker secrets: MAIL_KEY (an email provider API key) and
   MAIL_FROM (a verified sender). MAIL_PROVIDER is "resend" unless set to
   "postmark". /health reports which.

   AND THE BREAK SCREEN HAS A DOOR. It appears after 1 h 30 m of real use,
   which makes it the hardest thing on the site to look at and one of the
   first things anybody asks to see. novaclip.org/index.html?lock=preview puts
   it up on any page, counting down, saying on its face that it is a preview;
   it closes on a click or Escape and never writes to the real lock. The
   Family Dashboard has a "See the break screen" button beside the screen-time
   rule.

   leaderboard-worker.js (deploy it again — this adds /parent/email/start,
   /parent/email/check and /parent/email/state), parent.html, nova.js,
   privacy.html. */
/* v113: the whole rail is on the screen now.

   THE NAV WAS HIDING ITS OWN END. The rail's link column scrolls inside
   itself, so when the list is taller than the column the last links are
   simply not there — no fold, no hint, nothing. Measured on a 1280x800
   laptop, the commonest size there is: the column was 476px tall holding
   518px of links, and Pricing was a link nobody could see. At 1366x640 it was
   Profile, History, Family and Pricing.

   There was a flag in ncNav() meant to handle this by collapsing groups on a
   short screen. It was initialised to true and never set to false by
   anything, so it had collapsed nothing, ever; the measuring step its own
   comment described was never written. Collapsing was the wrong answer in any
   case — a shut group hides links, which is the problem rather than the fix.

   So the rail shrinks until all of it fits. --ncz scales the heights and
   --nct the type at half that rate, both set by ncRailFit(), which measures
   and re-measures rather than guessing: row heights depend on fonts,
   language, zoom and how many links the account can see, and there is no
   formula for that. Three stages, and a link is never given up — shrink
   everything to a 0.68 floor; then thin the group captions and put the foot
   cards on one line; then drop the captions, which are labels rather than
   destinations. A 1024x600 window now shows all ten links, the brand and all
   three cards.

   MEASURED WITH THE ANIMATIONS OFF, which is the difference between this
   working and this being a coin toss. index.html styles its rail links
   `transition:.25s` — that is `transition: all` — so changing a row's height
   animates it, and getComputedStyle during an animation returns the half-way
   value. The fit pass was setting a size, asking how tall things were, and
   being told what they used to be. Four pages behaved and two did not, from
   one word in one unrelated stylesheet.

   nova.js. Nothing else changed, and the worker is untouched. */
/* v112: a checkout for lessons, a teacher who is somebody, and a free first
   one.

   BUYING A LESSON NOW GOES WHERE EVERYTHING ELSE BOUGHT HERE GOES. The button
   in the Academy puts the lesson in nc_cart and opens pricing.html#lesson, so
   a lesson passes the Family Dashboard PIN like any other purchase and the
   price, the coins coming off it and the total are all shown before anybody is
   asked for anything. A lesson priced in coins still completes in place: the
   coins are already on the account and a card page with nothing to charge is a
   dead end with a Pay button on it. Lessons check out one at a time and never
   share a cart with a plan — a plan is sold by NovaClip, a lesson by another
   teenager, and the money goes to different people.

   THE SHELF WAS PUBLISHING CHILDREN'S REAL NAMES. The name on a lesson came
   off the certificate, and a certificate carries a real name because that is
   what makes it a credential. A teaching name now replaces it everywhere a
   stranger can see; the certificate number stays on the lesson so anybody can
   still check it on the verify page; the real name is only ever sent back to
   the account it belongs to. A name belongs to one account, as on the
   leaderboard and for a worse reason — here it is sold on.

   AND NOTHING IN A PROFILE OR A LESSON MAY CARRY A CONTACT DETAIL. No email,
   link, domain, handle, phone number or messaging app, refused with the kind
   named, because there is no messaging in the Academy on purpose and a bio
   that says "add me on discord" is the private channel this whole marketplace
   was built not to have. "tiktok" and "youtube" are deliberately allowed —
   they are what the lessons are about — and the phone-number check is off for
   the body of a lesson, where a list of timecodes is twelve digits in a row.

   THE FIRST LESSON IS FREE: every teacher's earliest listing, claimable for
   nothing, one per learner for ever, locked to the one creator they spend it
   on. Pinned to the creator's first lesson rather than any lesson, or the only
   rational move is to spend it on the dearest thing on the shelf. A claim is
   an order and not a sale — it opens the lesson and can be rated, and it buys
   the teacher no level and no price.

   Also: a lesson now has a description, which everybody can read. The preview
   used to be the first 220 characters of the lesson itself, which sold nothing
   and gave away the opening of the thing being sold. And ncApi now carries the
   worker's `detail` on the Error it throws — "your free lesson is already
   spent" without "you took it from RuiEdits" is the half that helps nobody.

   academy.html, academy.js (they go together), pricing.html, nova.js,
   leaderboard-worker.js (deploy it again — this adds /academy/profile,
   /academy/profile/save and /academy/free). */
/* v111: stars, teacher levels, and a price that has to be earned.

   A marketplace where anybody may ask twenty euros on their first day is a
   marketplace nobody trusts twice. So the price a teacher may set comes from
   the only evidence there is: people who bought a lesson saying whether it was
   any good. New teacher €3, rated €6 at three sales and 3.5 stars, trusted €12
   at fifteen and 4.0, master €20 at fifty and 4.5. A price above the level is
   clamped rather than refused, and the answer says what the cap was.

   ONLY BUYERS RATE, AND ONLY ONCE, checked in the worker because a page is
   something anybody can edit. Not your own lesson either.

   AND STARS ALONE DO NOT MAKE A LEVEL — forty sales at two stars is still a
   new teacher, which is the case the tests were written around.

   Stars are drawn as SVG rather than typed: the text star is an emoji on some
   phones and a glyph on others, at two different sizes, and a rating that
   changes size between devices looks like a fault.

   academy.html, academy.js,
   leaderboard-worker.js (deploy it again — this adds /academy/rate). */
/* v110: "Sign in first" was the wrong thing to say, on a site nobody signs in
   to.

   ncSyncBoot() makes an account in the background on the first visit and
   quietly gives up when the worker cannot be reached — "staying local", in
   its own words. So somebody can be signed in by every visible sign, with
   their name and their coins in the rail, and still have no account key,
   through no act of theirs. The Academy then told them to go and sign in on
   the Profile page, which is a door that was never there: that page does not
   create accounts either.

   It makes the account itself now. One call, no form. And when that fails,
   the reason given is the real one — a worker that is down, a worker that has
   never heard of /academy (which means leaderboard-worker.js has not been
   deployed, a thing pushing to GitHub does not do), or a rate limiter asking
   for five seconds, which is not a connection failure and should not be
   reported as one.

   academy.js. */
/* v109: the earn rates retuned. Editing goes from 300 a day to 600 — twenty
   exports rather than ten — and games from a fifth of the old rate to a tenth,
   with a ceiling of six coins a day instead of fifteen. Two or three rounds
   and that is the lot.

   The ceiling over everything went to 700 with it: a day cap below the biggest
   source cap silently makes that source smaller than it claims to be, and
   350 would have capped editing at half of its own number.

   nova.js. */
/* v108: coins got hard to earn, got a new face, and stopped paying for a whole
   lesson. And the one button on this site that takes money could not be
   pressed.

   THE CHECKOUT BUTTON. #cartbtn floated at top:16px right:120px, which is the
   corner nova.js already uses for the coins pill, the trial pill, Ask Nova and
   the help button. The trial badge is pinned at a hard-coded right:96px with
   z-index 995 against the cart's 90, so it sat exactly on top of it: visible,
   and unpressable. Moving the cart left only put it on the help button —
   four things wanted one corner. It now sits under the 52px bar, which is
   where the phone layout always put it, and nova.js publishes one reserve
   covering both pills instead of measuring only the coins.

   EARNING IS NOW DELIBERATELY HARD, because coins can be bought and a score
   you can also buy is a price list. Every coin is created in addPts, so the
   policy lives at that chokepoint and catches the two game bundles nothing
   here can edit: editing pays full rate to 300 a day, making 60% to 80, games
   a fifth to 15, and 350 a day over everything.

   AND EXPORTING PAID NOTHING. Worse: nothing on the site called
   logSkill('edit_export'), which every certificate requires — three for
   Basic, twenty-five for Master — so the requirement at the centre of the
   credential could not be met by doing the thing it names. earn.js watches
   the download anchor the editor clicks, which is a finished file rather than
   a pressed button.

   COINS COVER 40% OF A PRICED LESSON, computed on the server at 100 coins to
   the euro and shown before anybody commits. Coins-only lessons are untouched.

   nova.js, pricing.html, academy.js, earn.js (NEW), editor.html,
   leaderboard-worker.js (deploy it — a push does not). */
/* v107: the under-13 bar and the parent's rules now live on the account.

   BOTH OF THESE EXISTED AND BOTH LIVED IN ONE BROWSER. The age gate was a
   careful piece of work — a neutral wheel that hints nothing, no retry button,
   a report form rather than a way back in — and all of it was localStorage,
   which a twelve-year-old defeats with a private window. The comment under it
   said so honestly, because until there was an account nothing could follow
   anybody. The parent's PIN and limits were the same: real on the laptop they
   were set on, absent on the phone.

   So the answer to the age wheel is written to the account, and under 13 bars
   the ACCOUNT. The check sits inside gate(), which every write already passes
   through, so there is no endpoint to remember to protect: consent, posting,
   the wallet, all of it refuses. Answering again older does not lift it —
   that would be the retry button the gate deliberately does not have, moved
   somewhere nobody can see it.

   The parent's rules travel the same way: a daily limit, quiet hours that may
   cross midnight, and locks on the AI, the Academy, games, socials and the
   editor. Changing them needs the hash of the PIN the parent already set, and
   the account remembers the first hash it was given, so a child cannot
   replace it with one of their own. A child who KNOWS the PIN can undo their
   own limits — that was true before any of this and the page says so rather
   than pretending.

   Verified across three separate browser profiles: a rule set on one locks a
   page on a second, and a third with freshly cleared storage claiming to be
   15 is barred anyway.

   nova.js, parent.html, privacy.html,
   leaderboard-worker.js (deploy it — a push does not). */
/* v106: NovaCoins you can buy, a 20% fee, and proving sixteen.

   THE WALLET MOVED TO THE SERVER, AND IT HAD TO. Coins were earned and kept in
   nc_points, which is fine while they are a score. The moment they can be
   bought with a card they are money, and money in localStorage is a number
   anybody can edit from the console. Bought coins and everything spent in the
   Academy now live in the Worker. Earned coins stay where they are: forging a
   score is cheating at a game, forging a balance is theft from whoever gets
   paid out of it.

   COINS ARE ONLY EVER CREATED BY A SIGNED MESSAGE from the payment processor,
   checked against a COIN_SECRET, and a retried webhook credits once rather
   than twice.

   THE FEE is taken where the sale happens and recorded on the order, so the
   seller's page shows arithmetic they can check: 100 coins in, 80 to them, 20
   to NovaClip.

   THE FACE SCAN IS SOMEBODY ELSE'S JOB. A photograph of a child's face is
   biometric data under GDPR Article 9, and a picture of a fifteen-year-old
   proving they are not fifteen is the worst thing in the building to be
   holding. Doing the estimate in the browser is worse — it is a number the
   browser reports, and a browser can report anything. So the scan happens at a
   certified age assurance service; what is stored here is a boolean, a date
   and their reference. No image, no estimate, no face. With no provider
   configured nobody passes and nobody may charge, which is the correct
   failure.

   A parent's word still opens teaching for coins. Only money needs the check.

   academy.html, academy.js, parent.html, privacy.html,
   leaderboard-worker.js (deploy it — a push does not). */
/* v105: the Academy — teenagers selling lesson packs to other teenagers.

   WHY THE RULES ARE IN THE WORKER AND NOT THE PAGE. Who may teach, who may
   charge, and where money goes are decided in leaderboard-worker.js, because a
   page can be edited by whoever is looking at it. Setting mayCharge to true in
   the console changes nothing: the next publish still comes back priced at
   zero with a sentence saying why, since the server read the age off the
   parent's own consent record.

   WORK, NOT TIME. A lesson is a pack somebody buys and keeps. No calls, no
   scheduling, no messages, no way for a buyer to reach the child who wrote it
   — so there is no session for anybody to be harmed in. That is the design,
   not a stage of it.

   UNDER 16 THERE IS NO MONEY. Portugal sets the working age at 16 and the
   customer being a child does not change the seller's position, so below it a
   price is turned into NovaCoins rather than refused — refusing just teaches
   somebody to lie about their age. Above it a price is allowed and is paid to
   the PARENT, because nobody under 18 can hold a payout account or sign for
   one.

   NOTHING MOVES MONEY YET AND THE CODE SAYS SO. A priced lesson answers 503
   naming what is missing. Coin-priced lessons work today, because coins are
   ours and need no processor and nobody's age.

   parent.html (the switch), academy.html (NEW), academy.js (NEW),
   leaderboard-worker.js (deploy it — a push does not), every page's rail. */
/* v104: captions, beats and reframe — the three things the editor could not do
   that the one teenagers already use can.

   CAPTIONS. Paste the script; the timing is measured off the clip's own audio
   in the tab. It does not transcribe and says so: speech recognition in a
   browser is either a 75MB download or somebody's server, and nothing anybody
   records here leaves the device. Lines are built inside a sentence and never
   across one, because dealing raw words across the speech runs produced
   "stop. Here is the" — arithmetically right and obviously machine-made.

   BEATS. A beat is a jump in loudness, not loudness, so the curve is
   differentiated and peaks are judged against the half second around them.
   Marks the ruler or cuts the video on every beat — defaulting to every second
   beat, because cutting on every onset put 43 cuts into 12 seconds, which is
   not an edit.

   REFRAME. Wide footage into a tall post, cropped to the subject rather than
   to the middle, by sampling nine frames and scoring columns on detail and
   movement. On a test clip whose subject sits a quarter of the way across, a
   centre crop loses it completely and this keeps it.

   All three are new shell files and editor.html loads all three, so a cache
   holding the old page would serve a page asking for files it does not have.

   editor.html, captions.js (NEW), beats.js (NEW), reframe.js (NEW). */
/* v103: the meme captions. Three complaints about the same dialog — it lagged,
   the words landed on faces, and nothing could be moved afterwards — and all
   three are answered by two new shell files, meme-boxes.js and meme-fix.js,
   plus the two lines in editor.html that load them.

   THE LAG WAS THE BLUR, NOT THE TYPING. 169ms a letter, measured. Taking the
   captions off React entirely changed nothing: the cost is a full-screen
   backdrop-filter over a column of a hundred remote thumbnails 7417px tall,
   re-read on every frame a caret blinks in. meme-fix.js turns the backdrop
   filters off for as long as the caption editor is open and puts them back
   when it closes: 169ms to 33ms.

   WHERE THE WORDS GO. meme-boxes.js downscales the template to 64 cells,
   builds summed-area tables of brightness, brightness squared and edge
   energy, and picks the flattest large box no caption is already using —
   Drake's white panels, the buttons in Two Buttons, the speech bubbles in
   Batman. Where there is genuinely nowhere flat (Gru's Plan) it falls back to
   the classic top and bottom bands, all of them or none, because a band is
   the full width of the picture and cannot share one with a box.

   AND THEY MOVE. The captions are now textareas sitting on the picture in the
   font and at the size they will be drawn, draggable and resizable, and the
   colour flips to black over a pale panel as one is dragged onto it.

   Both files are cached because editor.html asks for both and a cache holding
   the page without them is a meme dialog with no captions at all.

   editor.html, meme-boxes.js (NEW), meme-fix.js (NEW). */
/* v102: verify.html was nested inside its own sidebar, and the video
   background was blurring the whole screen every frame.

   THE PAGE. verify.html was built from history.html's shell by a script, and
   the script took the sidebar up to the wrong </div> — the one closing the
   language picker rather than the rail itself. The rail was therefore never
   closed, so the orbs and the entire page were children of a fixed 200px
   column: the heading came out one word per line. One closing tag.

   The width sweep passed it at all seven widths, which is the more useful half
   of this. Nothing bled, nothing was off screen, nothing was covered and there
   was a way off the page — and a person looking at it for one second saw it
   immediately. The sweep now measures the first real paragraph of prose and
   reports a text column under 220px on a screen wider than 760. Written, then
   tested against the broken page, where it did NOT fire: a collapsed column is
   zero pixels wide and the reporting line treated 0 as "nothing found". The
   sentinel is -1 now and zero has its own wording.

   THE LAG. The background video was a full-screen element with filter:
   blur(6px) on it, which is the browser blurring every pixel of every frame,
   behind every page, for as long as the tab is open. A transform is applied
   after the filter, so it is drawn at a quarter size with a 2px blur and
   scaled up by four: the same picture, a sixteenth of the pixels. It also
   pauses now when the tab is hidden — browsers throttle a hidden tab's
   rendering but go on decoding the stream.

   And the number field on verify.html gets a light-theme rule. A dark field is
   right on a dark page and a grey slab on a white one, and that page is the
   one most likely to be opened by somebody who has never been here before.

   verify.html, nova.js. */
/* v101: certificates that can be checked, and a page for checking them.

   Asked for in one line — put the learner's name on the certificate, and make
   it impossible to replicate. The first half is a field. The second half is
   not possible as asked, and saying so is part of the answer: a certificate is
   a document, and any document can be copied or retyped. What CAN be done is
   make a forgery fail the moment anybody checks it.

   THE NUMBER IS A SIGNATURE. leaderboard-worker.js now signs certificates with
   HMAC-SHA256 over the holder's name, the tier and the date, keyed with a new
   Worker secret called CERT_SECRET. It refuses to sign at all when that secret
   is missing rather than falling back to something computable, and it refuses
   to sign for an account whose own saved progress does not meet the tier's
   requirements. Change the name on a certificate and its number stops matching
   it; invent a number and it belongs to nobody.

   verify.html (NEW FILE) is where anyone — a parent, a school, an employer —
   types that number in and gets back the name, the tier and the date it was
   issued against. No account, no login: the person holding a certificate has
   no reason to have one of ours. The answer carries those three things and
   nothing else.

   pricing.html now asks the worker to sign each certificate as it is earned,
   stores the signed number alongside the local record, and labels the two
   differently on the card — one can be checked by a stranger and the other
   cannot. certCode(), the old client-side hash, stays as a local reference and
   is finally described as what it is: anybody who can read the page can
   compute it for any name, which makes it a reference and not a credential.

   privacy.html gains both directions of this — the name that goes on a
   certificate and is kept so the number can be checked, and the fact that
   anyone holding a number can ask who it was issued to.

   YOU MUST ADD THE SECRET: Worker -> Settings -> Variables and Secrets -> Add
   -> Secret, called CERT_SECRET, any long random string. /health says
   certificates: ready once it is there, and until then issuing answers 503.

   leaderboard-worker.js (deploy it — a push does not), verify.html (new),
   pricing.html, privacy.html. */
/* v100: the face back as it was, the body as it now is.

   Asked for in one line: the face like before, keep the body. So the whites of
   the eyes, the brows and the smile are gone again and the eyes are two dark
   ovals with a glint each, at the spacing they always had. Everything v99 did
   below the neck stays — the light, the shorts, the boots and gloves, the
   collar, the outline.

   What is kept from the rewrite is how the two eyes are BUILT, because that
   part was fixing faults rather than changing the look: each is a flat disc
   lying on the skin, so it cannot hang off the side of the head as it turns,
   and it is flagged as facial detail, so it clears the head's own triangles
   from the front and is dropped once the head turns past the profile. That
   flag is the fix for the eyes ghosting through the back of the skull.

   avatar3d.js. */
/* v99: the characters, properly made.

   "Too basic, all of them, and the back looks bad." Both halves were fair, and
   the second one was a bug rather than a shortcoming.

   THE BACK. The eyes ghosted faintly through the back of the skull. A painter's
   sort works on a triangle's AVERAGE depth, and a sphere made of big triangles
   has faces whose average beats a small eye that is genuinely behind them. The
   face is now flagged: biased towards the camera so the head cannot cover its
   own eyes, and dropped outright once the head turns past the profile. The
   astronaut's visor had the same fault and now carries the same flag.

   LIGHT. Shading was depth — the further away, the darker — so the top of a
   head and the front of a belly came out the same and every character read as
   a flat gradient with a face printed on it. Each face now carries its own
   normal, computed once when the model is built, and takes a key light, a
   shadow side and a rim. The light is rotated into the model's frame once a
   frame rather than the normals into the camera's, which is the same
   arithmetic done 1,800 times less often.

   A FACE. Two ink beads and two white dots became a white of the eye, a pupil,
   a glint, a brow that carries the expression, and a smile — each one a flat
   decal lying ON the skin. Three goes at that: blobs on a flat plane in front
   of the head hung off the side as soon as it turned, blobs projected onto the
   surface still crossed the silhouette, and a mouth made of five small balls
   came out as a jagged black smear. A decal has no depth to stick out with.

   CLOTHES. Dark boots, dark gloves, dark shorts and a light collar, the last
   two painted onto the body's own rings rather than built as bands around it.
   A thin ring at the same radius as a fat sphere loses the painter's sort: as
   a disc the collar stuck out like a dinner plate, as a cylinder it buried
   itself in the shoulders and showed as a row of white teeth.

   AND AN OUTLINE, the inside-out hull trick — back faces blown up 2% and
   filled in ink — which is what gives them a vinyl-toy edge. Body only: scaled
   about the middle of the picture, it drew a smear beside every eye.

   Four features were rebuilt because they were the worst of the "basic": the
   cape (a flattened cone, i.e. a bollard) and the wings (one triangle each)
   are cloth now, two-sided; the trophy held out at arm's length with nothing
   holding it is a medal on the chest; the hoop floating beside an ear is a
   pair of headphones.

   COST, measured rather than assumed. The hero went from 1.5ms a frame to
   3.3ms, which is a fifth of a frame at 60fps. The eight small figures in the
   hero's artwork went the other way, 10.0ms to 8.6ms, because anything under
   110px now builds from a coarser mesh — the cost is per triangle, not per
   pixel, so eight thumbnails cost eight times one big one.

   avatar3d.js. */
/* v98: the character you wear turns in the hero, and the streak is on the
   front page.

   THE HERO MARK IS YOUR AVATAR WHEN YOU HAVE ONE. The spinning logo stays for
   everybody who has not bought a character — and for the first few frames of
   every load, since avatar3d.js is side-loaded and cannot be there yet. When
   one is worn, nova-logo3d.js hands its frame to avatar3d.js instead of
   drawing the star: one loop, one drag, one pause-when-hidden, two geometries.

   Two things that had to be measured rather than chosen:

     - the eighteen are not one size. A fixed multiplier put the astronaut's
       head through the top of the box and cut its boots off. avatar3d.js now
       measures each model once and fills the box with a margin, centred on the
       model's own middle rather than on the origin.
     - and then at 0.8 of that, because the mark is a sparse star a headline
       can run past and a character is solid. At a full fit the astronaut's
       shoulder was level with the end of the word "channel".

   The palette for the live draw is cached across frames. palette() reads a
   custom property through getComputedStyle and a probe element, which forces a
   style recalculation — sixty of those a second behind the hero, for two
   colours that change when the category does and never otherwise.

   THE STREAK IS ON THE HOME PAGE TOO, as a pill under the avatar card, linking
   to the page that explains what fifteen minutes means. It is drawn with no
   streak running as well, saying what would start one — one line, and never
   more than one line, because a hero is not the place for small print.

   avatar3d.js, nova-logo3d.js, nova.js. */
/* v97: your own video behind the site, and a daily streak at fifteen minutes.

   THE BACKGROUND VIDEO. Chosen in categories.html, because that is already the
   page that decides what is behind everything — a category sets a drawn scene
   or looks for a photograph, and this is the same decision with the person's
   own footage in it. The file is held in IndexedDB on the device and nothing
   uploads it: there is no server here to upload it to. 60MB cap, and a file
   over it is refused with its own size named rather than a bare "too big".
   nova.js carries the store and the element; categories.html carries the card.

   THE DAILY STREAK. Fifteen minutes of active use makes the day count, and a
   missed day starts the count again at one. It has no clock of its own: the
   screen-time limiter in nova.js has measured active time per local day since
   it shipped, and the streak reads that same day book — two clocks would have
   meant two answers to "did today count". The day's reward is 25 NovaCoins,
   paid once, and the streak rides beside the coins in the top-right badge.

   Two things changed in the files the streak borrows from, and both are
   reasons this bump matters:

     - nc_st_log keeps 120 days instead of 30. A 30-day history was a 30-day
       ceiling on the longest streak anybody could be shown to hold.
     - the screen-time clock now counts a page with audio playing as being
       used. Somebody watching back a four-minute edit touches nothing for four
       minutes and was billed as idle for all of it — wrong for the streak, and
       always wrong for the limiter.

   Also: the coins badge is painted in one place now rather than written by
   hand in three, and the strip the top bar reserves for it is measured off the
   live element instead of being a flat 88px — with a streak in it the badge is
   wider than that, and an under-measured reserve is what let the controls
   scroll underneath it in the first place.

   nova.js, categories.html, progress.html. */
/* v96: characters instead of solids, and the shop is reachable at last.

   STILL COULD NOT BUY. v95 made the dialog scroll, which was a real fault, but
   not the whole one. The dialog is opened from #ncprof, the profile card at the
   foot of the rail — and trends.html, the Studio, renders its own rail and has
   no #ncprof at all. On the page where most of the time is spent there was no
   way to open the shop by any means. openProfile() is now published as
   window.ncOpenProfile BEFORE ncProfile()'s early return, which is the line
   that matters: it returns immediately on a page with no .sidebar, so exposing
   it afterwards left the one page that needed another way in without one.

   AND A WAY IN THAT CAN BE SEEN. A 62px character beside the home-page
   headline showing the one being worn, its stars, and "tap to change or buy
   one". Asked for as "display it next to run ur channel like a game fr"; it
   doubles as the entrance the shop never had.

   CHARACTERS. The eighteen are now little round people rather than geometric
   solids — big head, stubby body, two feet, two arms, and eyes. One
   distinguishing feature each, because at 40 pixels two is mud, and that
   feature is the rarity ladder: bare-headed at one star, a crown or a trophy
   or the nova at five.

   TWO RENDERER BUGS FOUND BY LOOKING AT IT:

   1. +z is AWAY from the camera, not towards it — project() divides by
      (d + z2), so a larger z draws smaller. Every face-side part was being
      built on the back of the head. rookie's eyes were inside its own skull
      and leaked a few pixels at the silhouette; blocky's sat behind an opaque
      cube and showed nothing at all. Measured: 26 dark pixels in a 120px bake,
      then 0, now 116 and 122.

   2. Canvas antialiases every path separately, so two triangles sharing an edge
      each cover about half that edge and the background shows through between
      them. On a sphere that is a wireframe over the whole head. Every triangle
      is now stroked in its own fill colour.

   avatar3d.js, nova.js. */
/* v95: the avatars could not actually be bought.

   Reported as "I can't buy the avatars", and it was not the shop logic — that
   worked in every test. It was the dialog the shop is in.

   The profile dialog is 1062px tall with the shop in it, pinned to the middle
   of a fixed overlay with overflow:visible. Nothing scrolled. Measured at a
   720px-tall window — a 1080p screen at 150%, which is what the report came
   from — the card ran from y=22 to y=1084 and the Save button sat at y=1007.
   The last shop tiers and the button that commits the choice were both below
   the fold with no way to reach them. The shop was visible enough to be
   annoying and not reachable enough to use.

   That is mine: the dialog was already tall, and adding the shop to it is what
   pushed it past the point where it still fitted on a normal screen.

   Fixed as a flex column with a scrolling middle rather than by making the
   overlay scroll, so the heading stays put, the body scrolls, and Save and
   Cancel stay on screen where they can always be pressed. Verified by buying
   one, with clicks only, at 720px and at 640px: cell reachable, buy button on
   screen, 512 - 150 = 362, avatar worn after Save.

   nova.js. */
/* v94: the avatar shop, and the end of the game skins that never were.

   "Exclusive game skins — Pro weapon finishes in Strike Arena" was advertised
   on pro.html and as f9 on the pricing page, in all twenty languages. Strike
   Arena is deleted, and there is no ncPro check in any of the five game files,
   so the skins did not exist either: a paid feature with nothing behind it, on
   the two pages whose job is to say what paying gets you. Replaced with the
   watermark, which watermark.js really does gate on ncProHas('tools') and
   which was advertised nowhere.

   THE SHOP. Eighteen avatars bought with NovaCoins, in five star tiers at 150,
   400, 900, 2000 and 5000. They are actual solids, not emoji: avatar3d.js (NEW
   FILE) builds each one as geometry and draws it with the same software
   renderer nova-logo3d.js uses — vertices, one rotation, a perspective divide,
   a painter's sort, flat shading. No library, nothing fetched, 13KB of
   arithmetic. A .glb would be a binary, and binaries cannot ship through the
   artifact this site is delivered by.

   The ladder is the geometry: a one-star is a four-face tetrahedron and a
   five-star is the sixteen-ray nova, so you can tell what somebody has from
   across a room at 30 pixels without reading a number.

   A model is stored as an id ("saturn" is nine bytes and recolours itself with
   the category), and ncAvatar() hands back a baked sprite — so the rail, a
   comment on community.html and a gift box all keep working untouched, because
   every one of them already branched on whether the value starts with "data:".

   The eighteen that were free stay free. They cost nothing to render and they
   already work everywhere an avatar appears; an account with no name and no
   photo still has to have a face, and charging for the floor is not a shop.

   TWO COUNTERS, AND THERE HAD TO BE. NovaCoins only ever went up, so one number
   could be both "earned" and "left to spend" without anybody noticing. The
   moment an avatar costs coins those stop being the same number: deducting
   from a single counter would mean buying a 900-coin avatar pushes you 900
   further from the Master Certificate — paying for a cosmetic would un-earn a
   credential. nc_points is now the spendable balance; nc_points_lifetime is
   what was ever earned, and the certificates, the milestones and the Progress
   bar all read that. Nobody loses anything: no one has ever spent, so every
   existing balance IS that player's lifetime, and getPtsLifetime() seeds itself
   from whichever is larger the first time it is read.

   spendPts() refuses rather than going negative, ncBuyAvatar() returns false
   unless it actually bought something, and saving the profile falls back to the
   free set if the chosen avatar is not owned.

   avatar3d.js (new), nova.js, pro.html, pricing.html. */
/* v93: Gen Z mode across the teenage half of the site, and two stale claims.

   The slang table had 58 lines against 195 data-t keys the site actually
   renders, so switching the mode on gave a slang home page and a plain
   everything-else. It now covers 148. The 47 left out are deliberate: the
   thirteen skin names are product names, and the 34 par_* keys are the parent
   dashboard, which is where somebody sets a 5-digit PIN and picks which of nine
   content categories to block. That is the one screen where misreading a label
   costs more than a laugh, and it is explicitly the parent's screen. The Gen Z
   switch is a teenager's choice about a teenager's product; it stops at that
   door.

   TWO STALE CLAIMS, NEITHER COSMETIC

   f14m, the Master Certificate's requirement line on the pricing page in all
   twenty languages, said it issues once you have "topped the Arena board 3
   times". The Arena was deleted; arena_mvp is gone from SKILLS and CERT_REQS.
   A page selling a certificate was naming a requirement nothing can record.
   What CERT_REQS asks for instead is three rounds finished in the games, so
   that is what it now says, in all twenty.

   The Gen Z reward strip was the same fault in the other table: rw1/rw2/rw3
   still read "first upload / trend hunter / sharpshooter", and rw3 described
   "top the arena board". Their English was corrected in v91 when the rewards
   became the three certificates and this table was missed, so turning Gen Z
   mode on brought the dead rewards back.

   HOW IT REACHES TEXT WITH NO KEY

   ncApplyGenZ() could only touch an element carrying data-t, and most of the
   editor and the Studio tiles carry none. i18n-ui.js already indexes those
   labels by their exact English wording for the translator, so 35 of its rows
   gained a `genz` value and the slang rides in the same row.

   Two bugs fixed in that pass. It had no write guard, so driving it from the
   MutationObserver would have looped; it now compares what each element says
   before writing. And the dictionary pass runs after it and put the English
   back, which is why the Studio rail read "Video Ideas" beside a tile reading
   "video ideas" — that pass now clears the slang stamp it invalidates.

   KNOWN LIMIT: the Studio rail inside trends.html keeps its English labels.
   That page is a built React bundle and re-renders over anything written from
   outside; the pass runs and is reverted. Fixing it means changing that
   bundle's source, which is not in this repo.

   nova.js, i18n-ui.js. */
/* v92: the AI's Gen Z vocabulary, 117 terms with 56 of them defined.

   It was eighteen words on one line in ai.html, and a second, differently
   worded line in analytics.html — so the tutors and the channel coach spoke
   noticeably different slang. One list now, in nova.js as window.ncSlang(),
   read by both. Each page keeps its old line as a fallback, so a page that
   loads before nova.js gives a thinner voice rather than silently answering in
   plain English with the switch set to Gen Z.

   Half the list carries a six-word definition and half does not, and the split
   is the point. A model knows "no cap" and "lowkey". It does not reliably know
   "fanum tax", "aura farming", "clock it", "6-7" or "IJBOL" — new enough that a
   confident wrong guess is the likely outcome, and slang used wrongly reads
   worse to a teenager than no slang at all. Defining "fr" would just be paying
   for tokens.

   The rules at the end are about direction, not vocabulary. A third of this
   list is insult vocabulary and all of it is in, because a coach that cannot
   say "that thumbnail is mid" is not speaking the language. What the rules fix
   is who it points at: the work, never the person. The two appearance terms,
   mewing and looksmaxxing, are defined so the AI understands a teenager who
   uses them, and are the one case it is told not to advise on — this site sells
   that child's parent a filter that blocks eating-disorder content.

   COST: about 1,030 tokens on every AI request made in Gen Z mode, against
   roughly 45 before. The AI bill is the cost that grows with every free user,
   so that is worth knowing. Plain English mode is unchanged and unaffected.

   nova.js, ai.html, analytics.html. No worker change — the prompt is built in
   the browser and passed through. */
/* v91: the half of the site that was never translated, and the Farsi home page.

   Measured rather than guessed: every page loaded twice, once in English and
   once in the language under test, comparing the visible text node by node. In
   all nineteen non-English languages about half of every page came back
   byte-identical to English, and the counts agreed to within three points of
   each other. That is the signature of strings missing from the site, not from
   a language — there is nothing to look up, so every language falls back
   together.

   Three things in this version:

   1. The dictionary had sixteen keys with English and nothing else, fifteen of
      them the sign-up dialog. The first screen a new speaker of any of the
      other nineteen languages ever saw was entirely in English. All 14,500
      cells are now filled.

   2. i18n-ui.js (NEW FILE — it must be deployed with nova.js or the editor,
      the Studio and the games stay English): the phrase layer made big enough
      to matter, 104 UI labels in all twenty languages, kept out of nova.js
      because it will keep growing. nova.js loads it and looks the two tables
      up as one.

   3. ncPhrase() had two faults that capped what the layer could ever do: a
      44-character limit that skipped most real labels, and a `seen` set that
      translated only the FIRST occurrence of any string on a page. It also
      never touched placeholder or title attributes, so every search box on the
      site stayed English whatever the table held.

   Separately: index.html's headline box is 18ch, and the burst artwork sits at
   its right-hand end. English wraps early and never reaches it; Persian filled
   the box and printed across the artwork. The four right-to-left languages now
   set the headline smaller, which shrinks the ch-based box with it.

   Also: the Progress page's rewards promised a day, a week, a fortnight and a
   month of free NovaClip Pro at 100/450/700/1250 NovaCoins. NovaClip Pro is
   not a product any more, and checkUnlocks() never granted anything — it
   recorded the name and raised a toast. They are now the three certificates'
   real point gates, 150/600/1500, which CERT_REQS actually checks.

   i18n-ui.js (new), nova.js, index.html, progress.html. */
/* v90: the sidebar work is reversed, all of it.

   v88 made the Studio rail fit a short window and v89 put that rail on every
   page. Both are undone at the request of the person whose site this is:
   nova.js and trends.html are byte for byte what they were at v87.

   Specifically gone: the rail's pinned foot cards and the scrolling link list
   on trends.html, the smaller hero, and the whole site-wide rail in nova.js —
   the markup, the skin, the --nc-rail-w publishing and the observer that put
   the rail back when a page rebuilt its own sidebar. The bar's rail toggle
   goes back to having nothing to hide, which is where it was before.

   Nothing else in v88 or v89 is affected because neither touched anything
   else. The changelog entries for both are left above rather than deleted:
   what was tried and then taken out is worth knowing about by whoever reads
   this next.

   nova.js and trends.html, both back to v87. Cached, so the bump delivers
   the reversal. */
/* v89: the Studio rail is on every page, and the old sizes are back.

   TWO THINGS WERE ASKED FOR. "Bring back the old UI but in this form" — v88
   shrank the rail as well as pinning its foot cards, and the pinning is what
   actually made it fit, so every size is back to what it was and the structure
   stays. And "I want that on every page, not just Trend Spotter".

   THE RAIL NOW UPGRADES THE SIDEBAR THAT IS ALREADY THERE. Twenty-two pages
   already had a .sidebar — a plain list of links, 200px wide, with each page's
   own offset built around it. Putting a second rail in front of that was the
   first attempt and it was wrong: two navigations, content underneath, and a
   measurement sweep full of red. So nova.js restyles and refills the existing
   one, and only a page with no sidebar at all gets a new element.

   It is built in one assignment rather than a dozen appends, because several
   pages rebuild their own sidebar from their own script afterwards and a
   half-finished tree is how the rail ended up with an empty nav and no cards.
   A small observer puts it back if a page wipes it later.

   WIDTH AND BREAKPOINT GO THROUGH THE SITE'S OWN MACHINERY. nova.js already
   offsets the bar with body:has(.sidebar) #ncbar{left:var(--nc-rail)}, so the
   rail publishes --nc-rail-w rather than inventing a second system that
   competes with that one on equal specificity. It is published as a class and
   not as an inline style, because an inline style beats a media query and the
   rail has to be able to disappear below 900px — the same breakpoint and the
   same reasoning trends.html uses, since at tablet width a 248px column is a
   third of the screen and the burger is already the navigation.

   And the bar's rail toggle finally does something on every page. It has been
   there for a long time with nothing listening to it.

   nova.js, trends.html. Both cached, so the bump delivers them. */
/* v88: the Studio rail fits the screen it is actually on.

   Reported as "the site looks like this, make it look like that", with the two
   screenshots being the same page at 100% and at 80% browser zoom. The second
   one was not a nicer design, it was the only way to see the bottom of the
   rail — which is a layout fault, not a preference.

   MEASURED BEFORE IT WAS TOUCHED. At 1920x1080 nothing overflows at all, which
   is why the first look found nothing. The sidebar is 248 CSS pixels wide but
   370 pixels in the screenshot, so that display is scaled about 150% and the
   real window is nearer 1288x620. At that size the rail's content is 816px
   tall: the points card and the creator card sit below the fold, exactly as
   the screenshot shows. The top bar was never overflowing — the browser's own
   zoom popup was covering it.

   So the rail is tighter (ten link rows, the brand, the labels and the two
   cards all brought in), the hero is smaller so more of the page shows, and
   that took 816px down to 620.

   AND THEN THE REAL FIX, because 620 in a 620 window fits one laptop and
   nothing shorter. The rail is now structured rather than tuned: the brand
   stays at the top, the two cards are pinned to the bottom, and only the list
   of links between them scrolls when there is not room. The cards cannot be
   pushed off screen at any height now — checked at 760, 650, 620, 580, 520
   and 460.

   The rules are scoped to .nc-sidebar on purpose: the same nav markup is
   reused inside the mobile drawer, and an unscoped flex rule would have made
   that drawer scroll oddly on phones.

   trends.html only. Cached, so the bump is what delivers it. */
/* v87: chips for gaming edits and for music edits.

   Twelve more, measured the same way as the last batch — run through the real
   Commons query and the real licence and size gates, with the surviving count
   written beside each one in footage.js. Gaming, Arcade, Esports, Glitch, Neon;
   Guitar, Drums, Piano, Singing, Orchestra, Synth, Buskers. Between 32 and 41
   clips each. Forty-three chips in all now, in a row that scrolls.

   Two obvious candidates were measured and deliberately NOT shipped: "dj
   turntable" returns 2 usable clips and "stage lights" returns 6. A chip that
   lands on six tiles is worse than no chip, which is the whole reason these
   are measured rather than guessed.

   Commons is thinner on gameplay than on weather for an obvious reason —
   footage of a commercial game is not free, and the gate dropped two of them
   under "video game". That is the gate working, not a shortage.

   footage.js only. Cached, so the bump is what delivers it. */
/* v86: a great deal more footage, and the reason there was not more before.

   The picker's chip row goes from twelve buttons to thirty-one. Every new term
   was measured before it was added, not guessed: each was run through the same
   Commons query and the same licence and size gates the grid uses, and the
   count of clips that actually survived is written beside it in footage.js.
   Nothing thin, and nothing that only repeated a chip already there, was
   shipped. Slow motion, rain, smoke, snow, sky, sunset, fire, forest,
   mountains, night roads, trains, fireworks, flight, music, dance, aerial,
   flowers, machines, timelapse.

   gsrlimit 30 -> 50, which is the API's ceiling for an anonymous caller and
   costs the same single request. About half as many clips again per chip for
   no extra traffic.

   AND THE REAL FIND. Across 729 videos Commons returned for those terms, the
   licence gate rejected exactly one. The SIZE cap rejected 154. So the cap was
   what made the picker look thin — and it was judging the wrong number: that
   is the size of the ORIGINAL, while the insert path downloads one of Commons'
   smaller transcodes whenever one exists, roughly a tenth of it. A 121MB
   original whose 480p transcode is 12MB was being thrown out for being heavy
   when the thing actually fetched is not. The cap is 260MB now: 87% of what
   Commons returns instead of 79%. Not higher, because the original is still
   the fallback when no transcode exists, and the median clip above that line
   is 297MB of three-minute footage.

   footage.js only. Cached, so the bump is what delivers it. */
/* v85: type a channel name, see what works on it.

   clipfinder.js is a new shell file and editor.html loads it. Give it a
   YouTube channel and it returns that channel's most-watched videos, ranked,
   with lengths and view counts; pick a stretch of one and the AI writes a plan
   for a video of your own on the same idea — the hook, the beats, what to
   film, a title and a thumbnail.

   WHAT IT DELIBERATELY DOES NOT DO, because the ask was for a clip you could
   edit: the video does not arrive on the timeline, and could not. YouTube's
   terms forbid taking the file, there is no API that offers it, the work is
   somebody's copyright, and a site that served it to be re-cut would be the
   infringer rather than the teenager who clicked. footage.js reached that
   conclusion in writing about film clips and nothing about YouTube changes it.
   So playback is YouTube's own embed, which is the one way they permit it, and
   what leaves the panel is the idea. The footage you actually cut with is one
   button away in the licensed picker.

   ai-worker.js gains /yt and needs a YOUTUBE_API_KEY secret — DEPLOY IT, a
   push does not. The endpoint is shaped around quota rather than around
   tidiness: a search costs 100 units of the daily 10,000 and everything else
   costs 1, so search runs once to turn a name into a channel id, that id is
   cached in KV for a month, and the videos come from the uploads playlist plus
   one batched stats call. A cold lookup is 103 units; a warm one is 2.

   clipfinder.js (new), editor.html, ai-worker.js (deploy it). */
/* v84: the trial is real now, and the pricing page stopped promising adverts.

   TWO FREE WEEKS, FOUR TIMES OVER. A new visitor is given a fortnight of
   everything, and when it runs out they are given another, up to four times —
   eight weeks in all, handed over a fortnight at a time. Somebody still here
   after two weeks gets told they have two more, which is a better moment than
   a payment wall, and nobody is cut off the first week they get busy. After
   the fourth it genuinely stops: the record is removed and ncPro() goes back
   to null.

   ncPro() now expires a trial record. It cannot expire a paid one, because a
   paid record has no end date in it at all — that asymmetry is deliberate and
   is the thing to preserve if this code is ever touched again.

   THIS MACHINE IS EXCLUDED. Open any page once with ?nc_owner=1 and the device
   never gets a trial, and loses one it already had. ?nc_owner=0 undoes it. A
   flag in the browser, not a fingerprint — nothing is sent anywhere.

   THE ANNOUNCEMENT SURVIVES A RELOAD. The first page a new visitor sees
   reloads itself once for the age gate, which destroyed the message exactly
   for the person who most needed it. What is owed is written to storage and
   paid on the next load instead.

   PRICING SAID SOMETHING THAT WAS NOT TRUE. The subtitle promised that "every
   ad or offer lives on the parent dashboard" and a feature line read "All ads
   shown to parents only" — while privacy.html states that there is no
   advertising on NovaClip at all. The policy is the one that binds, so both
   now say there are no adverts anywhere, which is also the stronger thing to
   be selling. The subtitle leads on what is free and on nothing being
   uploaded, and says the trial needs no card.

   nova.js, pricing.html. Both cached, so the bump is what delivers them. */
/* v83: free exports carry the name now. watermark.js is a new shell file and
   it works by wrapping captureStream rather than by editing the editor's
   bundle — the bundle is minified build output and the next build would drop
   the change, whereas a wrapper is also guaranteed to draw last, which is the
   only way to be sure nothing paints over the mark.

   It is deliberately not a corner stamp. One mask inpainted on every frame is
   what the one-click removers do, so the mark hops between five anchors every
   four seconds, one of those anchors sits inside the picture where a crop
   cannot reach it, and the size, tilt and opacity move a little at each hop so
   template matching does not lock on. Under all of it there is a very faint
   large diagonal and a repeating low-amplitude pattern that is invisible at
   normal viewing but still correlates after a re-encode.

   Paying customers get nothing — not the visible mark and not the invisible
   layer either, because a site that sells "nothing is uploaded, no adverts"
   cannot quietly stamp a hidden signal into work somebody paid for.

   watermark.js (new), editor.html (loads it). The bump is what delivers both:
   editor.html is cached, so without it a returning visitor gets the old page
   that never asks for the new file. */
/* v82: three bugs, reported together.

   NOVA FLAP DID NOT RESET THE NUMBER ON SCREEN. The score itself did reset —
   reset() has always set S.score = 0 — but the counter is only written when a
   pipe is passed, so a new run opened still showing the last run's total and
   kept it until the first pipe. It looked exactly like a game that never
   resets. reset() now writes the zero as well as storing it.

   TREND SPOTTER SAID THE AI WAS OUT WHILE THE AI WAS ANSWERING EVERYWHERE ELSE.
   Google meters live-web grounding separately from the model, on a much smaller
   free allowance, and a grounded request cannot fail over because only Gemini
   can search — so ai-worker.js pinned it to Gemini, took the 429, and reported
   "NovaClip's shared AI is out of free requests". Wrong about what had run out
   and wrong that there was nothing to show: Ask Nova and every editor helper
   were fine on the same key, because they do not ask for search. The worker now
   gives up the grounding rather than the answer — one more attempt without the
   search tool before it fails — and says which it did in X-NovaClip-Grounding.
   nova.js does the same from its side, so this is fixed for anyone whose worker
   has not been redeployed yet, and the scan carries searchFailed so the panel
   prints "no live search this time" instead of passing an ungrounded answer off
   as a searched one.

   THE STUDIO'S THUMBNAIL MAKER ONLY TOOK UPLOADS. It now paints its own
   background from a sentence, with gemini-2.5-flash-image — the same model
   ai.html already uses. The model draws the picture only: the title is still
   drawn by the canvas afterwards, because image models spell badly at thumbnail
   size and a misspelt word baked into a picture cannot be fixed, while text on
   the canvas stays editable, stays in the reader's language and gets its
   contrast stroke. A painted background lands in the same slot as an uploaded
   one, so the looks, the darkening and the PNG export needed no changes.

   flap.html, nova.js, trends-nav.js, ai-worker.js (DEPLOY IT — a push does not).
   All four are cached, so the bump matters. */
/* v81: three legal gaps, one of which the code was actually creating.

   THE SERVER WAS STORING IP ADDRESSES WHILE THIS SITE'S PRIVACY POLICY SAID IT
   HELD "nothing that identifies you". leaderboard-worker.js recorded the owner of
   a claimed leaderboard name as 'anon:' + the caller's address, in KV, with no
   expiry, and keyed every rate limit on the address too. These are mostly
   children's addresses. The address is now hashed on arrival with the same PEPPER
   secret saltFor() uses and only the hash is stored, an anonymous hold on a name
   expires after 90 days, and records written under the old scheme are recognised
   once and rewritten — so the rightful holder keeps their name and the stored
   addresses drain out as people come back, rather than a fix for a privacy
   problem reintroducing the name-theft bug the same function was written to stop.

   NOBODY COULD TELL WHO RUNS THE SITE OR COMPLAIN ABOUT IT. privacy.html now
   names the controller, says where they are, points at the CNPD by name for
   anybody who wants to complain to someone other than us, and sets out the
   lawful basis, the retention periods and the transfers out of the EU — all of
   which were simply absent. The legal name and postal address are left as a
   marked comment in the page rather than invented.

   AND CONSENT COULD BE GIVEN BUT NEVER TAKEN BACK. The cookie banner never
   returned once answered, so there was no route back at all. The analytics
   section now carries the current answer and two buttons to change it, which is
   what Art 7(3) actually asks for.

   THERE WAS NO WAY FOR A RIGHTSHOLDER TO COMPLAIN. One sentence told users not to
   infringe and nothing said what happens when somebody does. terms.html has a new
   section 9: what the libraries check, what they deliberately leave out, how to
   send a copyright complaint and what we do with it, how to contest a removal,
   and that doing it repeatedly ends the account. Sections 9-15 became 10-16.

   leaderboard-worker.js (DEPLOY IT — a push does not), privacy.html, terms.html.
   Both policy pages are cached, so the bump matters. */
/* v80: a level that measures the channel, and a parent card that never worked.

   Asked for as "levels for creators based on how big is their channel". There
   is already a level system and this is deliberately not it: nc_points measures
   what somebody has done on NovaClip and can be topped by a person with no
   channel at all. creator-level.js measures the channel — twelve rungs, dense
   at the bottom (0, 10, 50, 100) because that is where almost everybody using
   this site actually is, and a ladder whose second rung is a thousand tells all
   of them the same thing. Both are on progress.html, side by side, each saying
   on its own card which of the two it is.

   THE BUG IT FOUND. parent.html has read a cache called nc_ytsnap since the day
   it was written. Nothing has ever written it — the writer belonged to the chat
   widget that was removed, and went with it. So "What this could pay" has shown
   its no-channel-connected paragraph to every parent who ever opened it,
   including the ones whose child has a channel connected. analytics.html had
   the numbers in hand the whole time and stored none of them. It now writes the
   snapshot in the shape ncPayEstimate() already expects, so the level and the
   parent's estimate read the same four numbers and the second one starts
   working for the first time. Signing out of YouTube forgets it.

   Hidden subscriber counts climb the ladder on views instead and the card says
   so — reading a hidden count as zero would tell a creator with fifty thousand
   subscribers they are on level one, which is the worst thing this could do.

   creator-level.js is NEW. analytics.html, progress.html, privacy.html.
   Cached, so the bump matters. */
/* v79: footage you are allowed to use, and credits that exist.

   THE ASK WAS "movie scenes, small part". That cannot be shipped: there is no
   length of a commercial film that is safe to host, the EU has no fair use, and
   a site that HOSTS the clip is the infringer rather than the teenager who used
   it. So this is the version that does the same job — footage.js, a new rail
   tab, real cinematic footage from Wikimedia Commons under licences the
   rightsholder actually granted, which the editor trims to whatever the video
   needs. You get the scene by cutting, not by taking.

   AND THE PHOTO PICKER WAS MAKING A CLAIM IT DID NOT CHECK. Its header said
   "everything it returns is freely licensed" and nothing in the file looked.
   Wikipedia articles use non-free images under fair-use rationales — film
   posters, album covers, logos — and those are the lead images of exactly the
   articles somebody searches. So it could hand a thirteen-year-old a
   copyrighted poster as a video asset, silently.

   media-credit.js is new and owns the part both pickers were missing: it reads
   the real licence off each file and FAILS CLOSED, refusing no-derivatives and
   non-commercial licences by name (editing is a derivative; a monetised channel
   breaks NC retroactively). It also owns the credits ledger, which is the other
   half of the bug — photos.js did collect credits, into a localStorage key
   nothing read, nothing displayed and no export carried. A credit nobody can
   see is not attribution. Now both pickers write author and licence into one
   ledger, a Credits button in each sheet opens it, and it produces the block of
   text that goes under a video. The old private key is migrated in rather than
   dropped.

   media-credit.js and footage.js are NEW — they will not exist on the server
   yet, and editor.html has to go with them or the rail's new tab reports itself
   missing. photos.js, editor.html, privacy.html. Cached, so the bump matters. */
/* v78: two promises the site should not have been making.

   THE KEY BOX IS GONE. The profile had a password field that took a Google AI
   key, kept it in localStorage and sent it from the page straight to Google.
   It was offered as a way past the shared quota, and it was the wrong offer to
   put in front of a thirteen-year-old: a billable credential, readable by
   anyone holding the phone, on a site whose whole safety story is that nothing
   of theirs is anywhere it should not be. Every AI request now goes through
   ai-worker.js, which holds the keys and already walks three vendors before it
   gives up. The route list is worker → the other vendors → a model on your own
   machine, and every "add your own key in your profile" sentence — in the
   page, in the worker and in the privacy policy — is replaced by what is
   actually true: the quota refills, wait a few minutes. Any key a visitor
   pasted into the old build is deleted from their browser on the next load,
   because the box that could have deleted it no longer exists.

   AND IT DOES NOT CLAIM TO WORK OFFLINE. The help cards, the tool copy and
   NovaTools' own front page all said so. The service worker still precaches —
   that is what makes a second visit instant and what carries the update pill —
   but you need a connection to reach novaclip.org in the first place, so
   "works offline" was a promise the site could not keep. What is true and
   still said: nothing is uploaded, nothing is fetched once a tool is open, and
   the work happens on your own device.

   nova.js, nova-help.js, nova-guide.js, editor-help.js, editor.html,
   voice-changer.js, tools.html, tools-extra.js, flap.html, privacy.html,
   ai.html, ai-worker.js (deploy it — a push does not), and the NovaTools
   pages. Cached, so the bump matters. */
/* v77: a paying customer got nothing.

   ncPro() parses nc_pro and ncProHas('tools') asks the result for a named
   field. pricing.html writes that record properly, as an object. pay-return.html
   — the page a real Stripe customer lands on — wrote the string '1', which
   parses to the number 1, and (1)['tools'] is undefined. So every Pro feature
   stayed locked for the one person who had actually paid for them, while the
   demo path worked perfectly and hid it.

   pay-return.html now writes the same shape pricing.html does, derived from
   the plan name. An unrecognised plan grants everything: they demonstrably
   paid, and a payer locked out is a worse failure than a payer given too much.

   pay-return.html. Cached, so the bump matters. */
/* v74: a link inside a panel loaded a whole page into the panel.

   Studio shows the editor, the Photo tool, the AI Editor and Hype Lab as
   ?embed=1 frames, and the pages in them are ordinary pages with ordinary
   links. The editor's header carries <a href="index.html">Back to the site</a>,
   and inside a frame that did exactly what a link does: it loaded the home
   page — rail, hero, "Run your channel like a game" and all — INSIDE the
   Studio panel, with Studio's exit bar still above it saying "Editor / Open on
   its own page", because as far as Studio knew nothing had happened. The site
   wearing itself as a hat, with no way out but the browser's Back button.

   A link that leaves a framed tool now takes the whole window with it. Only
   same-origin page links: in-page anchors, mailto:, tel:, downloads, targeted
   links and anything external are untouched, and a hash route inside the tool
   still stays in the tool.

   nova.js. All cached. */
/* v71: the help reads the screen now, instead of describing the page.

   Knowing which panel somebody is on is not the same as knowing what is on it.
   The card could say "this is Video Ideas" and then answer out of a table
   written months ago, which is no use to somebody looking at four boxes they
   have already filled in.

   So it reads: visible text in document order, controls with their current
   values, headings marked ##, buttons marked [button]. The site's own chrome
   is skipped — the first version read in document order and spent its whole
   budget on Theme, Vibe, Language, Home, Channel, Studio, Create, Learn,
   Games, which is identical on all thirty-four pages — and a content container
   is preferred where the page has one. There is a new first action on the
   card, "Explain what is on this screen", and every ordinary question carries
   the same reading, so an answer can name the slider that is already at 0.40.

   IT REFUSES TO READ A KEY OR A PASSWORD. Reading the screen means sending the
   screen, and the profile page has a box holding the visitor's own Gemini key.
   Password, hidden and file inputs, and any field whose name looks like a key
   or a token, are named to the model and never valued. Verified against a page
   carrying a real-looking key, an api_token and a password field: all three
   came out as "not read", and NC_HELP.read() is exported so that claim can be
   checked rather than believed.

   editor-help.js borrows the same reader rather than keeping a second copy,
   and gets the same explain button.

   nova-help.js, editor-help.js, sw.js. All cached. */
/* v72: Nova's walkthrough card, for the screen rather than the filename.

   The card people recognise as help here is nova-guide.js's — Nova flies out,
   says "reading this page…", and lands three numbered steps with Got it and
   Ask Nova something else. It existed for twenty-four filenames, and a
   filename is not a screen: Video Ideas, Scripts and Thumbnails are panels
   inside trends.html and had no steps of their own, framed tools had no way to
   reach it at all, and neither has any page added since that table was
   written.

   show() takes a walkthrough now. nova-help.js works out which screen somebody
   is actually on and hands the matching one in; called with nothing it behaves
   exactly as before. Where nothing is written for a screen, one is written FOR
   it, from what is on it — which is what Nova has always claimed to be doing
   while she flies. Steps name the boxes that are really there, with the values
   already in them. Kept for the session, per screen and per language.

   The bar's "?" and the Help button now answer the same way about the same
   screen, and the card's second button hands off to the screen helper's ask
   box instead of the site-wide one.

   One race worth naming: the model is quicker than the animation, so a
   generated walkthrough could be drawn and then immediately overwritten by the
   scheduled render of the page's own. render() stores it as well as drawing
   it, which covers both orders.

   nova-guide.js, nova-help.js, nova.js. All cached. */
/* v73: why the editor went on showing last week's help.

   The per-panel help was correct on all nine sidebar panels from the commit
   that added it — verified panel by panel — and the editor went on answering
   about "the editor" for days anyway, because the files being run were not the
   files that had been pushed.

   nova.js asks a waiting service worker to take over as soon as it is
   installed, except on pages that might be holding work, which ask the reader
   first through a pill. risky() answered "editor.html, always" — the safe
   reading, and the wrong one most of the time, because the editor is opened
   empty far more often than it is left with a cut in it. An empty editor sat
   behind a pill waiting for permission it did not need, and anybody who did
   not notice the pill kept being served the old bundle.

   It asks the store now: clips on the timeline means work and the pill stays;
   an empty project swaps immediately. If the store cannot be read, the
   cautious answer stands. The pill also says the project is saved, which is
   true — the editor writes every eight seconds — and is the sentence that
   decides whether anybody ever presses Reload.

   nova.js. All cached. */
/* v58: three bugs found by going looking for them.

   STUDIO HAD THREE PANELS A PHONE COULD NOT REACH. Below 900px the bundle
   hides .nc-sidebar, and the burger that opens its drawer version sits in the
   .nc-topbar that nova.js hides as a duplicate second header — the rule whose
   comment says "their real controls are reachable from the menu", which on
   this one page was not true. What was left was the six routes the home screen
   happens to put on cards: Photo, Hype Lab and the analytics panel had no way
   in at all, and from inside any panel there was no way back to Studio home
   short of the browser's back button. A page can now hand its own routes to
   the phone menu (NC_PHONE_ROUTES) and Studio hands over all nine plus home.

   ELEVEN KEYS WERE BEING ASKED FOR AND WERE NOT IN THE TABLE — the history
   page's subtitle, six lines of the parent dashboard's content blocking, a
   pricing feature line and the four drawing tools. A missing key is silent:
   the translation pass leaves the English where it is, so these had never
   translated in nineteen languages and nothing anywhere said so. Found by
   listing every data-t on the site and checking it against the table.

   AND THE EDITOR/PHOTO TAB STRIP invented two keys, pair_editor and
   pair_photo, that were never added — while `editor` and `photo` have been in
   the table in twenty languages the whole time. It reads them now.

   nova.js and trends-nav.js. Both cached. */
/* v57: the layout no longer mirrors for Farsi, and the welcome is translated.

   THE RAIL STAYS ON THE LEFT. dir=rtl on <html> mirrors the whole document —
   rail to the other side, every flex row reversed, the timeline in the editor
   running backwards — and that was not wanted. editor.html had already had to
   cancel it locally with `#root{direction:ltr}` to stay usable, which is a
   rule worth doubting when the biggest page on the site has to undo it.

   So dir is now ltr in every language and a .nc-rtl class carries what Persian,
   Arabic and Urdu actually need: `unicode-bidi: plaintext` on the text
   elements, which was already there and doing the real work. Each paragraph,
   heading and cell resolves its own direction from its own first letter and
   aligns itself. The words read right to left; the furniture does not move.
   Measured at 1440px, Farsi and English now report identical boxes on index
   and profile. Fourteen mirror rules deleted.

   And the welcome dialog is in twenty languages. It was the last thing on the
   site written in English and the worst place for it — the first screen of a
   first visit. Forty-one keys: the role question, the parent instructions, the
   name and category steps, the ten category names and the ten lines under
   them. The greeting with a name in it is a template with a {n}, filled in
   when it is shown and its data-t dropped so the language pass cannot
   overwrite the filled sentence with the template.

   nova.js, index.html and the head snippet in all 31 pages. All cached. */
/* v56: the welcome asks who is holding the laptop, and a parent gets a
   parent's instructions.

   The site had one first visit, and it was a creator's: pick a name, pick what
   kind of videos you make, then four screens about Studio and the editors. A
   parent arriving to find out what this thing does to their child was asked to
   choose a video category and then told where the timeline is.

   So the welcome asks first — creator or parent, one screen, two buttons. A
   creator gets the two questions it always asked, now steps 2 and 3. A parent
   gets the four things to set up instead, in the order they have to happen —
   PIN, screen time, content blocking and the shield, alert email — and a
   button onto the Family Dashboard. The name and category questions are not
   asked at all: they are a creator's questions, and asking a parent what kind
   of videos they make is the site talking to the wrong person.

   The tour behind it forks the same way. Four parent screens instead of the
   four creator ones, and its last button opens Family rather than saying
   "Start" and leaving them wherever they happened to be.

   It changes what is SHOWN and never what is allowed: every row of the rail
   is where it was, and a parent who wants the editor still has it.

   nova.js and nova-instructions.js. Both cached. */
/* v55: the Farsi layout was reserving the rail twice, and NovaCoins is
   translated.

   "The whole site goes to the left in Farsi" was not a matter of taste, it was
   an arithmetic error. Left-to-right has a line that stands the body offset
   down when a wrapper is doing the offsetting — `body:has(.content){margin-
   left:0}` — and the right-to-left block never got its mirror. So index.html
   reserved the rail width on the body AND on .content: measured at 1440px,
   content stopped at 1037 with the rail starting at 1238, two hundred pixels
   of nothing down the side and the page pushed off it. Now 0 to 1238, the
   exact mirror of English.

   .wrap was pinned to the right edge in RTL as well — margin-left:auto with a
   fixed right margin — so Profile, Privacy and Terms sat against the side of
   the screen instead of centred. It is a centred column in both directions;
   mirroring a layout does not mean mirroring what was symmetrical already.

   Profile sat welded to the bar because the rule reserving the bar's height
   wrote padding-top on the body and REPLACED the 34px the page asks for. It
   is a transparent top border now, which reserves the same height and leaves
   each page's own padding alone. And its "Back to the site" link has its own
   row above the masthead rather than being the fourth item on that row,
   shoved to the far end by an auto margin.

   NovaCoins is translated — Nova stays, the coin half goes into the script
   being read. It was the last English word in the rail.

   nova.js and profile.html. Both cached. */
/* v54: the twelve cyber theme names are translated too.

   They were left in English last time on the reasoning that they are names
   like NovaCoins. They are not — NovaCoins is the product naming its own
   thing, and these are descriptions: a void, a blood moon, a solar flare.
   Somebody reading a list of twelve wants to know which is which.

   The genre words stay recognisable rather than being forced into an
   equivalent that does not exist — cyberpunk, synthwave, vaporwave, matrix,
   holo, xenon, titanium are loanwords nearly everywhere, transliterated where
   the script changes. What gets translated is the half that means something.
   Every option carries data-t, so switching language relabels the whole list
   in place, and the English in NC_SKINS is the fallback.

   nova.js, and it is cached. */
/* v53: cyber themes work in light mode, and the RTL languages are finished.

   The twelve cyber themes were dark themes by construction: nc_theme held
   EITHER light/dark/system OR a skin id, so choosing Neo Cyberpunk overwrote
   "light". Two keys now — nc_skin for which theme, nc_theme for which side —
   and a skin paints both ways. On the light side the background is white
   carrying a wash of the skin's primary, and the three neons are walked down
   towards ink until each clears 4.5:1 on it; #00F0FF on white is 1.3:1, so
   using them neat was never an option. Anybody whose nc_theme holds a skin id
   is migrated on the first read and sees no change.

   Two bugs found while building it: the skin sheet was appended before
   nc-theme-css during parse, so on any RELOAD with a skin stored the base
   palette won and the skin vanished (it worked from a click, which is why it
   looked fine); and the pre-paint snippet in every page cached one background
   for a theme that now has two sides.

   Right-to-left: Persian, Arabic and Urdu readers got the page laid out
   left-to-right and watched it flip when nova.js reached the end of <body>.
   Direction is set in the same head snippet as the theme now, so the shape of
   the page is right before the first frame. And the English left in it is
   gone: the Games rail row (no translation key existed), the profile card's
   "Creator", all six strings of the Ask card, its three shortcut chips, the
   ten category names and the cyber theme picker's own label. Measured: four
   English strings left on a Persian home page, now one, and that one is the
   "Clip" of NovaClip.

   The Creator Community block on the home page was a <div> where its
   neighbours are <section>s, so it never got the 7vw side gutter they all
   have and sat hard against the rail.

   nova.js, nova-ask.js, categories.js, index.html and the head snippet in all
   31 pages. All cached. */
/* v52: the device lock is gone, and Photo has left the site rail.

   The lock was a wall: enrol a passkey and every page asked the device to
   confirm it was you before anything opened. It locked the owner out of his
   own site. A WebAuthn prompt refuses for a dozen ordinary reasons — dismissed,
   timed out, a wet finger, a browser in a state it does not like — and each one
   drew the same wall with nothing behind it. The button that removed the lock
   was on the Profile page, which was behind the wall. A lock whose only key is
   inside the locked room is a trap.

   guard.js, passkey.js and locker.js are deleted, along with the enrolment
   controls on Profile and the precache entries that made sure the wall was the
   one thing guaranteed to work offline. nova.js now clears what any of it left
   in the browser — the passkey handle, the encrypted locker, and the face,
   voice and click-rhythm records from before those were removed — on every
   page load. Signing in is untouched; that is the account, on the server.

   Photo is out of the site rail for the same reason the Editor and the AI
   Editor left it: it lives in Studio now, so the row was a second door to one
   room. photo.html still opens on its own.

   nova.js, profile.html, privacy.html, terms.html. All cached. */
/* v51: the Photo editor is the third tool in Studio.

   The Editor and the AI Editor already opened full screen inside trends.html;
   Photo was still a trip out to its own page, which is the wrong shape for the
   one tool you reach for in the middle of an edit — the thumbnail is a frame of
   the video. Same treatment: a panel, a rail row next to the other two, and the
   whole viewport once it is open.

   Two things came out of building it, both older than this change:

   Embedded, the frame's own shell went on reserving room for furniture that is
   not drawn inside a frame — the rail on the left, and under 761px the top bar
   and the phone strip as well. A rail-wide empty column, and 126px of nothing
   above and below in a narrow frame. nova.js's embed stylesheet hid .sidebar
   but never zeroed what the shell was offset by.

   And a link straight to a panel — trends.html#/editor, a bookmark, a reload
   with a tool open — never opened it. The router runs once at boot, before
   React has mounted the element it needs, and nothing changes the hash
   afterwards, so no event ever ran it again. Clicking the rail always worked,
   which is why it was never noticed.

   nova.js, trends-nav.js. Both cached. */
/* v50: the parent dashboard's "Report to YouTube" link landed you on the
   video, not on a report form, and that is the most it could ever have done.
   YouTube publishes no URL that opens the report box for a comment — &lc=
   highlights the comment and stops there — so the promise was the bug, not
   the link. It now says "Open on YouTube", and a line under it gives the two
   taps that finish the job: ⋮ beside the comment, then Report. The paragraph
   below the scanner said the same untrue thing and says this instead.

   parent.html is cached. */
/* v48: deleting media blanked the editor. Reproduced, and it is two lines.

   The right-hand properties panel resolves the selected clip twice — once as
   the id, once as the object:

     n = selectedClipId
     r = clips.find(c => c.id === selectedClipId)

   and then gated its five tabs on `n` while passing `r` to them. Removing an
   asset drops the clip that used it but left selectedClipId pointing at the
   clip that no longer existed, so `n` stayed truthy, `r` became undefined, and
   the Transform tab's `const i = e.transform` threw. No error boundary, so
   React unmounted the entire application: root.children went to 0 and the page
   was the background image and nothing else, which is exactly what was
   reported. All five tabs had the same exposure.

   Gated on `r` now — the object it actually hands down. And removeAsset and
   removeTrack clear selectedClipId when the clip it points at is one of the
   ones they just removed, which is the state bug underneath the crash.

   Seven delete paths tested from a fresh page each: remove from the library by
   button and by action, deleteClip, the Delete key, rippleDelete, removeTrack
   holding the clip, and undo afterwards. All seven survive with no stale
   selection. The five tabs still render 23, 18, 36, 8 and 12 controls with a
   clip selected, and editing still writes through. */
/* v47: the home page background on a phone. v46 lifted the secondary text
   colour and that helped, but the cause was underneath it: this page painted
   two complete sets of blurred orbs at once — .orb (three, opacity .42) and
   .orb3d (three more, opacity .3). Their offsets are percentages of the
   viewport, so at 1440px they sit apart and read as atmosphere, and at 390px
   all six converge on one column and add up.

   Measured against the background actually behind each paragraph, body copy on
   this page sat between 2.40:1 and 3.64:1 — every one of the five failing the
   4.5:1 that body text needs. Now 4.54:1 to 8.31:1.

   Four changes, phones only: the second orb set goes, the first drops to
   opacity .18, #mouseglow goes (a screen-blend lightener chasing a pointer
   that touch devices do not have), and #stars — a full-viewport layer already
   sitting right after #orbs — gets a dark fill, which makes it a scrim over
   the orbs with the stars still drawn on top. No new element, and nothing for
   an animated orb to drift out from under. #nova-trail goes with them: a
   cursor-trail canvas at z-index 997, above every word, repainting for an
   effect touch cannot trigger.

   index.html is a cached page, which is the reason for the bump. */
/* v46: the phone UI, rebuilt. Measured on a 390px screen before touching
   anything, and what it found was five controls in a 52px bar, two stacked
   headers on the pages that bring their own, the points total shown twice with
   the copies disagreeing, three decorative cards floating over the hero text,
   and body copy set at 12.8px on the tools shelf.

   The bar is three things now — wordmark, coins, menu. Settings, Ask Nova and
   the page guide moved into the menu sheet, where they have their names beside
   them instead of being three unlabelled icons in a row. The coin badge is
   repositioned rather than duplicated, because addPts() finds it by id and a
   second copy would go stale. Second headers and the floating decoration are
   hidden below 760px, body text has a 15px floor, and the secondary text token
   moved away from the middle grey that vanished over the lighter half of the
   hero gradients.

   All of it lives in nova.js, which every page loads — the alternative was the
   same fix pasted into thirty-four pages and forgotten on the thirty-fifth. So
   a returning visitor served the old nova.js from cache gets the old phone UI
   back wholesale, which is the reason for this bump. trends.html changed too:
   a "NovaClipP" typo in its hero badge. */
/* v45: terms.html, for the same reason privacy.html changed in v44. Section 3
   still offered face sign-in, voice sign-in and the click rhythm as ways to
   unlock the device, and section 5's consent rule was written around face and
   voice features that no longer exist. Both now describe the passkey and the
   camera, microphone and voice changer that are actually there.

   Section 2 also gained the part it was missing: it said thirteen and cited
   COPPA, which is the US line. In the EU each country sets its own age for
   agreeing to a service like this, from 13 to 16 — so a fourteen-year-old in
   Germany was being told they could agree on their own when their own law says
   a parent has to. Governing law here is England and Wales, and the site is
   read across the EU, so that sentence had to be there. */
/* v44: privacy.html rewritten to match v43's deletions. It still described
   face, voice and click-rhythm sign-in, and the voice commands that went with
   them — a policy claiming to collect biometrics the site no longer has is a
   promise broken in the safest possible direction, but it is still wrong, and
   it is the first document any partner or regulator reads. There is a
   "Biometrics: removed" section now saying what went, why, and what happens to
   data already enrolled on somebody's browser; the camera and microphone
   section covers only the editor, the selfie studio and the voice changer; and
   the analytics section states plainly that ad personalisation is denied.

   Cached page, and the one page where a stale copy is a legal problem rather
   than a cosmetic one. */
/* v43: three changes, and two of them delete things.

   Biometrics are gone from the site. biometrics.html, biometric.js,
   biosentinel.js, rhythm.js and theme-biometric.css are deleted — a face
   descriptor or a voiceprint used to recognise somebody is Article 9 "special
   category" data under GDPR whatever machine it sits on, and this site's users
   are children. The passkey stays and is not the same thing: the private key
   is made inside the device's secure hardware and nothing biometric reaches
   this site. guard.js and profile.html both changed with it, and the shell
   drops five files.

   Ads are contextual only, structurally. novatools/nt.js and nt-config.js set
   requestNonPersonalizedAds, TFCD, TFUA and restricted data processing before
   the loader and again on every unit, and auto ads are refused rather than
   configured. All 31 pages also tell GA4 allow_google_signals:false and
   allow_ad_personalization_signals:false.

   And on a phone the rail is a menu. The 64px bottom strip that held fourteen
   links behind a sideways scroll is gone; below 760px there is a button in the
   bar and six items behind it — Studio, Socials, Games, Family, Pricing,
   Profile. That is a nova.js change, which every page loads, so a returning
   visitor served the old copy from cache gets the strip back on a page whose
   body no longer reserves room for it. */
/* v42: the five per-page walkthroughs are one site tour. Four screens about
   what NovaClip is, shown once on a first visit rather than a new modal every
   time somebody arrives somewhere new, and set in type you can actually read —
   32px headline, 19px copy, up from 20 and 13. Two shell files carry it:
   nova-instructions.js is rewritten, and nova.js loads it now, so the five
   pages that used to carry their own <script> tag no longer do. Without the
   bump a returning visitor gets the old pages from the cache asking for a file
   whose contents changed underneath them, and the tour either never appears or
   appears five times. */
/* v41: the Editor and the AI Editor left the main site rail and open full
   screen inside Studio instead — fixed, edge to edge, over the rail, with a
   34px strip carrying the way back. Photo took their place in the rail, since
   the Editor entry was its only route into the site. nova.js and trends-nav.js
   are both cached shell files and both changed, so without the bump a
   returning visitor gets one of them from the network and the other from the
   cache: a rail with no Editor in it and a Studio that still opens the tool
   into a 940px column, or the reverse.

   Three more in nova.js, all found by the width sweep once it was pointed at
   the eight pages it had never been given: aim.html, flap.html, reaction.html
   and offline.html had no link off them at all, so a page with no way out now
   gets one in the top bar (offline.html carries its own, since it does not
   load nova.js); a bare `button { width:100% }` on report.html was reaching
   into that bar and shoving the "?" off the edge; and the Editor/Photo tabs no
   longer float over the tool when it is embedded. */
/* v40: nova-instructions.js — a walkthrough for the five pages that need one
   (editor, AI editor, Studio, photo, tools). It opens once per tool and then
   only from the "?" in the top bar, and Next waits two seconds on each step:
   press it inside that window and the walkthrough restarts from step one and
   says why. Escape always closes, so it is a pace, not a cage. Also in v40:
   the Ideas and Scripts panels were printing "[object Object]" because ncAsk
   returns { text, err, ... } and both read it as a string. */
/* v39: the Studio panels were unreachable by clicking, which is the only way
   anybody reaches them. The app's rail routes with history.pushState, and
   pushState does not fire hashchange — so this file's router never ran on a
   click and the app's own "STAGED" placeholder stayed up. It listens for
   popstate and for a wrapped pushState now, and hides that placeholder with a
   class on <html> rather than an inline style React throws away on its next
   render. trends-nav.js is the file, and it is cached. */
/* v38: the Studio panels hand you something now instead of printing text and
   stopping. Ideas save to a shortlist that is drawn at the top of that panel
   and downloads as a file, and each one can go straight to Scripts or to the
   thumbnail maker with its title already in the box. Scripts downloads as a
   named .txt and hands the subject and the hook to the AI Editor, which used
   to ask for them again. Saving an idea also logs idea_save — a certificate
   task worth 5 towards Advanced and 15 towards Master that nothing on the site
   had ever written. trends-nav.js and publish.html both changed, both cached. */
/* v37: the editor exports vertical. Its resolution list was four landscape
   sizes, so a Short could be previewed at 9:16 and then only saved as a 16:9
   file with the phone footage boxed in the middle of it — Vertical 9:16,
   Vertical HD, Square and Portrait 4:5 are in the Export dialog now.
   The floating globe in the bottom-left corner is gone with them: it opened a
   second copy of the theme, vibe and language controls that the top bar has
   carried on every page for a while, and on the editor it sat over the tool
   rail. editor.html and nova.js both changed and both are cached. */
/* v36: NovaTools is personalised, and it gained three tools. A "Picked for
   you" strip at the top takes its four from the category — Art gets the new
   drawing board first, Tech the developer set — and disappears entirely for
   Classic or no category. The drawing board is new and hands what you drew
   straight to Animate a drawing, which until now needed paper, a dark pen and
   a camera before it could do anything. The video editor and the AI Editor are
   in the catalogue at last: the two largest tools on the site were the two not
   listed on the tools page. tools.html and categories.js both changed and both
   are cached. */
/* v35: three things, and the first is a fix. A category with no photograph
   recorded "no photo" in sessionStorage for the whole visit, and sessionStorage
   survives a reload — so adding the nine files changed nothing until the tab
   was closed, which is exactly how it was reported. A miss now carries a
   timestamp and is retried after two minutes.
   A neutral "Classic" category joins the nine: it is the plain NovaClip look,
   with no tint, no scene and nothing said to the AI about a channel.
   And nova-guide.js is back — the written walkthrough for twenty-four pages,
   on a "?" in the top bar rather than on the deleted Jarvis pill. New shell
   file, 29 pages reference it. */
/* v34: the backgrounds were invisible on the home page, which is the page
   they were reported invisible on. The wash, the photo and the drawn scene all
   sat at z-index:-1, which is BEHIND the element's own background — and every
   page paints an opaque body (index.html's --void is var(--nc-bg)). They are a
   stack now: --nc-bg on <html>, the body transparent and lifted above them.
   The three big blurred orbs seven pages float behind their content also
   follow the category, because at 460px and 42% opacity they were the loudest
   thing on the screen and they were still violet on a Food page. nova.js is
   the only file that changed and it is cached, so the bump is what delivers
   any of it. */
/* v33: every category has a real background now, not only a colour. Nine
   scenes are composed in category-scene.js and handed over as data URIs — a
   new shell file, loaded by 33 pages, so a cache without it is 33 pages asking
   for a script that is not there. nova.js falls back to it when backgrounds/
   holds no photograph for that category, and it now probes png, jpeg and webp
   as well as jpg, which is what somebody dropping a file in actually has. */
/* v32: Trend Spotter became Studio in the rail, and the page behind that name
   grew the Editor and the AI Editor as panels of its own. trends-nav.js is the
   file that changed and it is cached, so without the bump a returning visitor
   gets a rail with two rows that redirect away instead of two panels that open
   in place. nova.js also gained the per-category background photo layer —
   nothing ships in backgrounds/, and a category with no file there keeps its
   colours, so this bump costs nothing to anybody who adds none. */
/* v31: the front page's globe is gone and NovaClip's own mark turns there
   instead — nova-logo3d.js is a new shell file, index.html changed to load it,
   and nova-globe.js is deleted, so a cache still holding it would serve a page
   asking for a file that no longer exists. The category also lights the whole
   site now: nova.js tints the background family from it, so every page has to
   come back for the new copy or the choice shows on some pages and not others.
   categories.js carries the colours. */
/* v30: two buttons, a category that does something, and BioSentinel back.
   The bar gained a switch that puts the rail away and an "Ask Nova" button
   that reopens the card, so nova.js is the reason for the bump on its own.
   The category now steers the Ask card's shortcuts, Trend Spotter's first
   search and the AI prompts on ai.html, publish.html and trends-nav.js —
   every one of those is a cached file that would otherwise be served from
   v29 without the wiring. And biometrics.html is back, set up from inside
   profile.html rather than from the rail: the six files it needs are in the
   shell again, and profile.html has to be re-fetched or the frame that loads
   it does not exist. */
/* v159 adds editor-fx-pack.js (NEW): 43 effects and 38 transitions on top of
   the 18 painters in editor-fx.js and the 44 transitions in editor-trans.js,
   taking the pickable totals to 51 effects and 82 transitions. editor.html is
   re-fetched because the script tag that loads the pack lives in it — without
   that the cached editor.html never asks for the new file and the whole pack
   is dead on a returning visitor, which is the exact failure this bump
   exists to prevent. All procedural: no assets, nothing licensed. */
/* v160: editor-perf.js scales its idle redraw to navigator.hardwareConcurrency
   — 6fps on two threads or fewer, 10 on four, the unchanged 20 above that. It
   is a cached shell file, so without this bump a returning visitor on a weak
   machine keeps the 20fps copy and gets none of it. Reported from an AMD 3020e
   (2 threads, 6W): a still picture cost 20-35% CPU there against 50-60% for
   playing, which is the throttle working and still too expensive. */
/* v161: the FX pill said "Transitions" while the panel behind it held both
   transitions AND effects. Reported as an effect being missing — it was not
   missing, it was behind a button promising something else. editor-trans.js
   is a cached shell file, so without this bump a returning visitor keeps the
   mislabelled pill and the 43 new effects stay just as hard to find. */
/* v162: media-probe.js builds its import thumbnail through createImageBitmap,
   which decodes and resizes off the main thread, instead of drawImage(video)
   which does both synchronously inside a 'seeked' handler. Reported from an
   AMD 3020e as a 1879ms main-thread freeze on importing one clip. Cached
   shell file, so the bump is what delivers it. UNPROVEN on slow hardware —
   a fast container shows 0-2ms either way, which is the measurement being
   too easy rather than the fix being unnecessary. */
/* v163: the rail's Effects panel now carries a row pointing at the FX
   library. The editor has two panels called Effects — the bundle's own 36 in
   the rail, which nothing outside the bundle can add to, and this pack's 51
   behind a pill — and somebody looking for a new effect found the first one
   three times running and concluded the effects were never added. */
/* v164: the project-rename handler in editor.html read a cached _title
   400ms after the keystroke and threw when React had replaced the toolbar in
   between. Seen in a real session as "Cannot read properties of null
   (reading 'value')". It now uses the event's own target. */
/* v165 adds editor-fx-edit.js (NEW): parameter sliders, duration, delay and
   a draggable easing curve for the 43 effects and 38 transitions in the pack.
   editor.html is re-fetched for the script tag. */
/* v166: drag an effect out of the FX library onto the clip bar and it lands
   as a removable chip instead of a number in a panel — the CapCut gesture.
   editor-fx-edit.js is a cached shell file. */
/* v167: signing out of NovaClip now signs out of Google too. profile.html
   cleared the local keys and left the Firebase session alive, which then
   signed you straight back in; and both pages' auth listeners had no branch
   for a null user, so nothing ever moved the UI back to signed-out. Both are
   cached pages, so the bump is what delivers the fix. */
/* v168 adds editor-webgl.js (NEW) and vendor/gl-transitions/ (NEW): 200 GPU
   transitions behind a measured capability gate. The shader bundle is not
   precached on purpose — see the note beside editor-webgl.js in SHELL. */
/* v169: the 200 GPU transitions now register under their real categories —
   Slide, Spin, Zoom, Distortion, Flash, Cinematic, Camera, Glitch, Blur,
   Push — instead of all landing under one "GPU" label. The panel already
   filtered by category; only the word was missing. */
/* v170 adds editor-rail.js (NEW): the five floating tool pills move into the
   left rail and the timeline's duplicate + Video / + Audio / + Text row goes.
   editor.html is re-fetched for the script tag. */
/* v171: the FX library now opens from the rail's Transitions item, Looks
   joins the rail, Beats moves to the timeline strip — and the 38 canvas
   transitions added yesterday become visible at all, having been filtered
   out of their own panel for want of a TRANS entry. */
/* v172: Clip finder's floating launcher leaves the editor, the rail's
   Effects item opens the FX library on its Effects tab the way Transitions
   already does, and the chips drop the percentage. */
/* v173 adds vendor/isf/ (NEW): 97 single-pass ISF effects on the GPU path,
   behind the same capability gate. Not precached — like the transitions
   bundle, only a device that passes the gate can use a byte of it. */
/* v174 adds editor-fx-dock.js (NEW): the FX library moves out of a floating
   dialog over the preview and into the editor's left column, where the grid
   gets about three times the height. */
/* v175: the transition-category row no longer shows on the Effects tab, and
   the parameter editor fills the docked left column the way the reference
   lays it out. */
/* v176: the library tiles were collapsing to 2-3px and showing as grey
   lines — a <button> grid item stretched to a row its own text height had
   collapsed. align-self:start fixes it. The docked column is also wider. */
/* v177: the FX library dock is reverted — it broke the tile sizing, put the
   panel over the timeline and lost the preview. The align-self:start fix it
   turned up is real and stays. */
/* v178 is the one that matters most of the recent lot, because it is a fix
   and not a feature. activePainters() in editor-fx.js consulted PAINT_ORDER,
   a literal list of that file's own eighteen painters, so all 43 effects
   registered by editor-fx-pack.js were never called on the video: they were
   in the library, their tile previews animated, applying one put a chip on
   the clip, and the picture did not change. Measured before and after on the
   preview canvas at a fixed playhead — 0% of pixels changed before, and the
   effect is plainly there after.
 */
/* v179 adds editor-fx-bars.js (NEW): the FX lane on the timeline. An effect
   dropped on it runs for the length of its bar instead of for the whole
   clip, which is what an effect being usable at all depends on. */
/* v180: the FX library's tiles were overlapping each other. The implicit
   grid rows sized to about 13px — a <button> takes its content height from
   its text — while each tile painted its full 181px straight over the ones
   below, so the panel was a column of dark stripes and "i still cannot see
   the preview" was reported three times. grid-auto-rows:max-content gives a
   192px stride for a 181px tile. The panel's heading also follows its tab
   now instead of saying "Transitions" over 51 effects, and Reframe is gone
   from the rail on request. */
/* v181 is v180's fixes on top of v179's FX lane. The branch keeps its own
   number because its SHELL carries editor-fx-bars.js and main's does not,
   and two different shells must never share a cache name. */
/* v182 adds editor-dock.js (NEW): the FX library sits in the right-hand
   panel instead of floating over the preview, and the effects grid gets the
   category chips the transitions already had. */
/* v183: the dock was putting the wrong thing in the right-hand panel. The
   browser belongs on the left, CapCut-style; the right-hand panel is where
   an effect's own controls go — the sliders and the timing curve. Both are
   placed now, so the grid and the controls are visible at once. */
/* v184: a trolley on the plan buttons so it is clear they fill a cart rather
   than start a payment; checkout asks you to sign in first; and signing in
   with Google now asks for a username instead of quietly slugging your real
   name into the box. */
/* v185: opening the FX library painted every tile in one synchronous loop —
   82 painters on 186x104 canvases before the browser could draw anything.
   Measured at 8x CPU throttle: the longest blocked task goes from 407ms to
   113ms for transitions and from 863ms to 473ms for effects. */
/* v186: effects and transitions get a row each on the timeline. The TR row
   is drawn from the clips rather than from a list of its own, so dropping a
   transition on it sets clip.transitionIn/Out and dragging its edge sets the
   duration — nothing is duplicated and the row cannot drift out of step. */
/* v187: the FX library grows into whatever room the picture is not using.
   A 16:9 project leaves none and it stays column-width; 1:1 gives it 483px
   and three tiles across; 9:16 gives it 586px and four. It never covers the
   picture — the width is measured to the picture's left edge. */
/* v188 adds editor-tidy.js (NEW): a cut no longer leaves a hole. Delete a
   piece and the track closes up — first clip to zero, every other to the end
   of the one before — and the playhead moves by the same amount so the
   preview keeps showing the frame it was showing. */
/* v189: the export was writing 1080p at about 2.9 Mbps in Constrained
   Baseline. Measured end to end with ffprobe, it now writes 6.9 Mbps in High
   profile — the codec string was hardcoded to Baseline@L3.0, which is not
   even rated for 1080p, and MediaRecorder delivers roughly a third of the
   bitrate it is asked for, so the dialog's default of 8 was never going to
   be enough. */
/* v190: deleting a clip only closes the gap when that clip was touching
   another one — a lone clip can be deleted without dragging the lane about.
   Also: the build version is printed small in the corner, and the update
   offer appears at the TOP when the editor is embedded in the Studio, where
   a pill at the bottom lands below the panel and is never seen. */
/* v191 adds editor-export-offline.js and vendor/mp4-muxer (both NEW): the
   export is rendered frame by frame and stamped with the time each frame is
   supposed to have, instead of being recorded off a wall clock. Measured on
   the same 6s export: 180 frames in exactly 6.000s, every frame 33.33ms
   apart, where the old path produced 113 frames at an uneven 18.7fps. */
/* v192: the offline export now measures what the machine can draw before it
   commits to a frame rate, so a slow render finishes in about the length of
   the clip instead of four times it. It also caps how long a frame may wait
   on its sources — without that, one stale <video> left half-loaded by an
   earlier export made a two-effect export hang for ever. */
/* v193: a channel switcher for people with more than one YouTube channel, the
   NexusStream skin extended across the whole Studio, and step 7 on
   publish.html — one caption rewritten per platform, handed to the phone's
   share sheet. */
/* v194: new monthly prices (7 / 11 / 15 euro) and the end of "Kids' Tools".

   The prices live in FOUR files and all four had to move together:
   pricing.html advertises them, parent.html offers them to the parent,
   pay-worker.js is what Stripe actually charges, and the bundle's "save X a
   month" line is arithmetic on the other two. pay-worker.js says it best in
   its own comment — a page that advertises 6.99 and charges 7.99 is fraud,
   not a bug — so there is a test that recomputes every currency rather than
   trusting that seven columns were retyped correctly.

   The plan is "Creator Tools" now, in twenty languages and in Gen Z mode.
   This site is for 13 to 18 year olds and the line above the plans says
   "everything a teenager needs"; it was selling them a plan called "Kids'".

   Also three stale claims, all of them the same claim. v94 deleted "game
   skins" from pricing.html and pro.html as a paid feature with nothing behind
   it, and missed parent.html and terms.html — the page a parent reads before
   paying, and the page where a description of what is sold is a promise
   rather than a pitch. Both now list what ncProHas('tools') really gates,
   which also added the one benefit nobody had advertised: analytics.html has
   always shown free users one video rating and subscribers all of them. */
/* v195: the Studio stops rendering an empty dashboard at people.

   #dash had no display rule anywhere, so it was block from first paint for
   everybody, and enterDash()'s `style.display = 'block'` — the line whose
   whole job was to reveal it — had always been a no-op. Nobody noticed
   because it only shows up when you are NOT connected: measured on a
   signed-out load, the page was 3,934px tall and about 2,400px of that was
   fourteen chart cards holding roughly 150 characters between them.

   It is 1,076px now, and nothing empty is drawn: the dashboard and the four
   skeleton tiles wait for a channel, the monthly-trend card drops its plot
   area rather than holding a 300px hole open under its own heading, and what
   stands in that space instead is a list of the six panels that fill once a
   channel is on — each naming which API answers it.

   Hiding the canvas was not enough and measuring said so: .yearbody is a
   two-column grid, so the empty chart column still stretched to 202px beside
   the legend. Same hole, canvas removed. The column goes. */
/* v196: the connected dashboard, which nobody developing this had ever been
   able to look at. Stubbing the two Google APIs at the fetch boundary showed
   a 12,675px page, and three separate faults in it:

   1. perfChart() sets maintainAspectRatio:false, which makes Chart.js ignore
      the canvas height attribute and size to the parent instead. .chartcard
      has no height, so canvas and card grew off each other and settled at
      about 1,800px EACH. #perfbox alone was 9,442px. The retention panel in
      the same file already had the sized wrapper that prevents this and was
      the only chart on the page at a sane height; the other five have it now.
      9,442px -> 1,924px.
   2. The Overview tab listed dashgrid, perfbox AND reviewwrap — nearly the
      whole page — so the default view was the entire stack and the other four
      tabs only ever took things away. Overview is the Analytics panels now,
      which is what the telemetry tiles are a summary of. dashgrid goes to
      Competitors, where its own tab already was, and takes the compare toggle
      and the duplicate KPI row with it; reviewwrap goes to Videos.
   3. kpi() takes (number, label) and all six performance calls passed
      (label, number), so the main row rendered the WORD in 1.9rem gradient
      type and the figure in 0.72rem grey underneath. Only visible connected,
      which is why it survived.

   12,675px -> 3,420px, and the charts survive a round trip through the tabs. */
/* v207 adds nc-float.js (NEW): the floating window, and it holds every tab —
   the seven Studio panels, both AI tabs, the Editor, Photo, Hype Lab,
   Publish, Academy, Games, Tools, Community, Home, Socials, Profile,
   History, Family, Pricing. nova.js fetches it on every page after load, so
   it is cached with the shell rather than left to the network: the launcher
   is a row in whichever rail the page has, and a rail with one row missing
   reads as the rail having changed rather than as a file that did not
   arrive. 15KB. */
/* v208 fixes the mini window's minimise button — .ncf{display:flex} was
   beating the browser's own [hidden]{display:none}, so pressing − flipped a
   property and hid nothing — and stops a floated page redrawing the chrome
   the host is already showing: its top bar, rail, badges, Help button, trial
   notice and full-screen animated backdrop. That backdrop running twice is
   what was lagging. nc-float.js and nova.js both change, and they have to
   ship together: the hiding lives in nova.js because it runs inside the
   floated page, and nc-float.js is what puts float=1 in its address. */
/* v209: the mini window now remembers which tool was open and comes back
   with it on the next page; the home page gained a "Where to start" section;
   and the first visit to the site stopped loading itself twice — sw.js claims
   the page, and nova.js could not tell that first claim apart from a new
   version taking over, so it reloaded for nothing. Worst on a phone, where
   iOS evicts the registration after about a week and every occasional visit
   was a first visit. */
/* v210 adds nc-handoff.js (NEW): a finished still in the Photo tool can be
   dragged onto the video editor, or sent there with one press — including
   when the Photo tool is in a mini window over the editor, and including on
   a phone, where there is no drag. photo.html changes with it (NC_PHOTO now
   hands over the flattened composite) and the two have to ship together. */
/* v211: the export stopped waiting for its clips. A file came back a true,
   perfectly even 30fps — 592 packets of exactly one frame — of which only
   127 were different pictures, the distinct ones arriving every eighth frame
   while the text on top ran smoothly. The fps was never lowered; the footage
   was. editor-export-offline.js now waits per clip instead of trusting a
   page-wide stall test that gets switched off. */
/* v212: the export was only ever showing one source frame in eight, because
   the code meant to wind the clips on had never run once — it looked for the
   source <video> elements with document.querySelectorAll, and they are
   detached, so it always found none. Measured on a 4s clip whose every frame
   is numbered: 15 distinct pictures out of 120 before, 92 after. */
/* v213: the freezes. A seek that had not landed yet was cancelled by the
   next frame's seek, every 33ms, so a clip that needed 400ms was never given
   it — readyState stuck at 1, no frame ever presented, the picture held for
   up to 171 frames. In-flight seeks are left alone now. Measured on an edit
   cutting between six points of a two-minute source: 36 distinct frames of
   360 before, 352 after, and a plain single-clip export is 120 of 120. */
/* v214: the freeze that started partway through and never recovered. A
   pending seek was left alone so it could land — and if it never landed,
   nothing ever advanced or re-issued it again, so the clip spent the rest of
   the export moving only on the bundle's drift correction: one picture every
   eight frames, from 14.1s to the end. It is given a long window and then
   reissued. Also drives any clip the bundle steers, not only ones it
   called play() on. */
/* v215 takes back the change v214 shipped. Driving every element the bundle
   had ever touched meant seeking five clips per captured frame, and a
   software decoder given five seeks at once finishes none in time — the
   stretch from 4s to 13s of the next export fell from 25-30 distinct frames
   a second to between 2 and 10, 348 of 592 down to 214. Only clips the
   bundle has played are driven again. The stuck-seek recovery v214 also
   added is kept: that part worked. */
/* v216: the Transitions/Effects page behaves like every other rail page. It
   used to grow out of the column towards the picture — up to 620px, so most
   of it sat over the preview — and inside that it drew 128px tiles. On an
   ordinary 1440 laptop that left exactly one effect visible before it had to
   scroll. It is the column's width now, like Media, Text and the rest, and
   the grid, the card text, the header and the footer all come in to suit it:
   measured 1 effect visible before, 6 after, at the same window size. */
/* v217: the trial countdown stood still. The account sync merges non-numeric
   keys by keeping whichever side is the longer string — right for a list,
   meaningless for a dated record. nc_trial is pushed the moment the trial is
   granted, which is before the start banner has been on screen long enough to
   be forgotten, so the server's copy kept 'announce' and was permanently the
   longer string. Every page load handed it back: the end date reset to day one
   and the "your trial has started" banner returned for ever. nc_trial and
   nc_pro now merge on what their fields mean, and 'announce' is never pushed. */
/* v235: exports froze for seconds at a time. editor-export-offline.js drives
   each source clip by seeking it one step per captured frame, and it decided
   whether its own position was stale by comparing it to the element's
   currentTime. That cannot tell "the bundle moved this element to another
   clip" from "our own seek has not landed yet" — and the second is the
   common one. A stalled seek leaves currentTime where it was asked to go
   while the wanted position keeps advancing a step a frame; at 20fps that is
   0.5s after ten frames, which tripped the guard, threw the wanted position
   away and replaced it with the stalled one. The catch-up the file documents
   was being cancelled by the line above it.
   Measured on the reported export (1080x1080, 65s, two clips of one source,
   effect on the lower one): 202 distinct pictures in 1306 frames — 15.5%,
   about 3 new pictures a second out of 20 — with five freezes over a second
   and one of 113 frames, 5.7 seconds of a single still picture. Hold lengths
   ran 1,2,3...14,17,24,25,65,113, and that raggedness is what rules out slow
   motion, which holds every picture for the same count.
   Driving the real function with a stalled element: at a 700ms stall the
   source reached 24% of the timeline before and 95% after; at 1200ms, 12%
   before and 91% after. editor-export-offline.js. */
/* v236: the real cause of the "1 fps" exports, found by building the reported
   project in a browser and counting how many frames survive. Two timeouts in
   editor-export-offline.js disagree: a frame stops waiting for a clip after
   WAIT_CAP_MS (2500), but advanceSources protects that same pending seek from
   being replaced until STUCK_MS (15000). For those 12.5 seconds the clip is in
   the worst of both states — nothing waits for it and nothing re-issues it —
   so the export captures at full speed onto a picture that cannot change.
   Lowering STUCK_MS is not the fix; the note on it records what that cost. A
   seek nobody is waiting for any more is simply not worth protecting, so
   sourcesReady marks it and advanceSources replaces it on the next frame.
   Measured on the reported shape (two stacked clips of one source, scaled to a
   split screen, effect on both, slowed to 0.25x), counting distinct pictures
   against a source where every frame differs: 5 distinct of ~60 before, 42
   after, longest freeze 66 frames -> 6. editor-export-offline.js. */
/* v237: the half-step seek nudge in editor-export-offline.js ignored the
   clip's speed. The nudge lands a seek inside the frame meant for a capture
   instead of on its edge, and that frame spans step*rate of source time, not
   step. Error by rate: 1x none, 0.5x +0.25 frames, 0.25x +0.38, 2x -0.50 —
   so a clip sped up to 2x aimed exactly at the boundary the nudge exists to
   avoid. A no-op at normal speed, which is why it survived. */
/* v238: the previous fix made exports unusably slow and this undoes that at
   the root. Measured on one 4-second project, same machine, three versions:
   before it 23.3s wall / 27 distinct frames of 100; with it 254.4s / 82; now
   8.1s / 17 of 20. The reason the middle one cost four minutes for four
   seconds is that the warm-up measured the compositor redrawing ONE frozen
   position, with no seek between frames — 18.6 "draws a second" for a project
   that then sustained 0.4 captured frames a second. Off by forty-five times,
   and the file picked its frame rate from it. The warm-up now runs the real
   cycle (sourcesReady + advanceSources), throws away the first 900ms as a
   cold decoder, and the frame-rate ladder goes below 12 so a machine that
   cannot sustain 12fps gets a shorter file instead of an hour-long export.
   editor-export-offline.js. */
/* v241: the export stops using a <video> element as a frame server. Asking a
   paused element for a different frame thirty times a second is a seek each
   time — flush, decode forward from the last keyframe, wait — and every export
   fix before this one was a way of living with that: stop waiting (frozen
   pictures), lower the frame rate (rightly refused: a slow laptop must get a
   later file, not a worse one), or wait properly (four minutes for four
   seconds). editor-export-offline.js now reads the MP4/MOV sample table itself
   and feeds a WebCodecs VideoDecoder in order; the bundle still calls
   drawImage(video) and is handed the decoded frame. Measured, 30fps asked and
   30fps written every time: one clip 4s in 4.9s, the reported shape (two
   clips, split screen, effect on both, slowed) 4s in 8.4s, 20s of it in 37.7s,
   and every frame checked against the source it should show — 120 of 120,
   through B-frames, a trim, a cut, slow motion and a freeze frame. Colours are
   calibrated against the element per source (a 360p clip read green as 216
   instead of 255 until they were), and rotation matches it pixel for pixel.
   WebM, fragmented MP4 and anything else not understood stays on the old seek
   path, as does a source whose decoder dies part-way. */
/* v242: direct decoding in the export now covers the three kinds of file v241
   left on the slow seek path — WebM/Matroska (what "Record yourself" and every
   browser recorder writes), fragmented MP4 (Chrome's own MP4 recorder, screen
   recorders) and mirrored tracks. A 3s VP9 WebM went from 11.9s and 39 of 90
   frames exact to 3.9s and 90 of 90. editor-export-offline.js. */
/* v243: an export can no longer end with "The recorder produced an empty
   file". That message hid whatever had really stopped the fast export, and
   left nobody with a video. A fast export that stops is now run again in a
   safe mode (software encoder and decoder), and if that stops too it is
   recorded live; each step says why, and the final error carries the real
   reasons. An encoder that fails is noticed at once instead of at the end,
   and an export making no frame for 40 seconds is stopped rather than left
   at one percentage for ever. Tested by making the encoder fail once (safe
   mode: 120 of 120 frames exact), always (live recording made the file), and
   the decoder fail four ways. NOT reproduced: the failure on the owner's own
   laptop that prompted this — the same project shape exports here.
   Also in this version: a clip narrower than the project is no longer
   stretched sideways (editor.html), light-theme text that was unreadable in
   the editor rail, tool panels overflowing a phone screen (editor-layout.js),
   and the TRIAL pill sitting on top of the coin badge on phones (nova.js). */
/* v244: TRANSITIONS AND TIMED EFFECTS NOW PLAY IN EXPORTS. The grade hook
   worked every transition and moving effect out from the store playhead,
   which does not move during an export — so an export drew them all for the
   one moment the playhead had been left at. With the playhead at the start,
   a clip with a transition on its start came out black from end to end (the
   transition was at "0% arrived" for ever); elsewhere transitions simply did
   not happen, rain did not fall, and effect bars on the lane switched on or
   off for the whole video. The bundle's draw now publishes the time of the
   frame it is drawing (editor.html, __ncFrameT) and editor-fx.js and
   editor-fx-bars.js read that. Found by exporting a clip with a transition
   and looking at the frames, which nothing had done before.
   Also v244: the library is now exactly 1000 effects and 1000 transitions
   (editor-fx-mega.js, NEW, in SHELL below). Every one was run through the
   real painters and had to change the picture and differ from every other
   entry; the ones that failed are listed in the file and left out. The
   panel pages its grid 60 tiles at a time (editor-trans.js). */
/* v245: START HERE (start.html, NEW, in SHELL). One page that says what
   everything on the site is, sorted by what you came to do, with a link in
   the rail beside Home and on the home page's hero. The making tools all sit
   behind the one word Studio and nobody new could know the video editor was
   in there. English only for now — its sentences are not in the dictionary.
   The ask card stays off that page (nova-ask.js).
   Also: the three words on the home page that say what NovaClip is ("free
   video editor") were white on pale green in the light theme, because the
   variable they used does not exist (index.html).
   Also: owner mode can now be PROVEN to the AI worker, for live Trend Spotter
   scans with no weekly limit on the owner's device (nova.js, ai-worker.js —
   the worker needs deploying by hand and an OWNER_PASS secret; without them
   nothing changes for anybody). */
/* v246: 3D ON THE VIDEO (editor-3d.js, NEW) and the editor's tools put in
   order (editor-tools.js, NEW); both in SHELL, both loaded by editor.html,
   and editor-rail.js gives 3D its rail entry.
   3D: twelve built-in shapes or your own .glb/.obj/.stl, added as a clip on
   top of the video, turning; colour, wireframe, spin, tilt and size from the
   panel. Drawn with a small triangle renderer on a 2D canvas behind
   drawImage, timed by __ncFrameT so the export matches the preview. No
   textures, no skeletal animation. Tested: OBJ, binary and ASCII STL, a
   two-part GLB with its own colours, an 80,000-triangle model thinned to
   4,240 in 0.2s, an export with a model turning in it, and a reload (the
   editor does not restore media; 3D clips now restore their own).
   Tools: the rail's nineteen tools are grouped under Add / Text / Style /
   Smart with CSS order (nothing React owns is moved), and an All tools
   button opens every tool on one screen with a search box. */
/* v247: THE EXPORT DIALOG ASKS TWO QUESTIONS, AND THE PREVIEW IS THE EXPORT.
   - Aspect ratio and resolution were one list ("1080p", "4K", "Square 1:1",
     "Vertical 9:16" as if a shape were a size). They are two dropdowns now,
     with frame rate a third: sixteen shapes (default: the preview's own),
     480p to 4K, 24 to 120 fps. 1440p and 4K used to fall off the fast path
     because the H.264 level was fixed at 4.0; it is picked from the size.
     Seven combinations exported and probed: every file the size, rate and
     frame count the dialog said (editor.html, editor-export-offline.js).
   - TEXT WAS TWICE THE SIZE IN THE PREVIEW THAT IT WAS IN THE FILE. Text and
     blur amounts are stored in pixels and were drawn as that many pixels on
     whatever canvas was in hand. They are pixels of the project now, scaled
     to the canvas (__ncK): the preview, a 480p file and a 4K file show the
     same picture. A 1080p export is unchanged; the preview is what moved.
     The size control goes to 400 and new text starts at 96 (editor.html,
     editor-fx.js, editor-fx-pack.js, editor-text-style.js).
   - A PARKED PLAYHEAD COULD SHOW THE WRONG FRAME. The correction guessed
     which <video> was the player's and near a filmstrip thumbnail guessed
     the thumbnail; it also only ever fixed one clip. It now knows, per clip,
     and fixes every clip under the playhead at once. Stepping a numbered
     clip: preview and export name the same source frame 45 of 45, through a
     cut and at half speed; a split screen 40 of 40 (editor-keys.js, which
     also gains Previous frame / Next frame buttons by the timeline).
   - Light theme: the dialog's number field was black among white dropdowns
     (editor-layout.js). */
/* v248: five things reported together.
   - "When it reaches 100 percent it starts again from 0": the export's last
     step failing and the retry starting over. The sound is now mixed and
     encoded BEFORE the picture (AAC, and Opus if AAC cannot be done), so a
     sound failure is known at 0%; the encoder's final flush has a time limit
     and, if every frame is already written, its refusal no longer throws the
     file away; a device that needed safe mode starts in it for a fortnight
     instead of rendering every video twice; and the reason stays on screen
     until closed, with a Copy button (editor-export-offline.js, editor.html).
     Also fixed on the way: a sound encoder that stopped part-way used to
     produce a file with part of the song and say nothing.
   - Timeline scrolling was laggy because every wheel notch and mouse move
     told the preview somebody was editing, and it redrew the whole picture on
     every frame of the scroll. The preview now wakes when the PROJECT
     changes, only its own render loop is held back while idle, and the
     per-frame effect lookup no longer walks all 1000 painters per clip.
     On a CPU slowed 6x: 12 fps to 38 fps, 86 redraws to 7 (editor-perf.js,
     editor-fx.js).
   - The site opens in the device's language when nobody has chosen one, and
     in English when it is not one of ours. A choice always wins and a guess
     is not synced. privacy.html says so. The site's name is no longer
     translated in the menu (nova.js).
   - The "New here? Start here" sign is a yellow button beside the home
     headline (index.html). */
/* v249: an export that came out choppy, and more 3D models.
   - The uploaded export had been written by the live recorder (about 7 frames
     a second): on that laptop the frame-by-frame export failed twice and the
     last resort took over. Three causes of that are closed. A frame that is
     late now holds the previous picture for that one frame instead of
     abandoning the whole render; safe mode asks for a software ENCODER by
     name instead of getting the same hardware one again; and a final flush
     that leaves up to 2% of frames unwritten no longer discards the file
     (editor-export-offline.js).
   - Every exported video now carries a short technical note (which export
     path wrote it, why an earlier attempt stopped, frame counts). No name, no
     project, no device identity. privacy.html says so in the same commit
     (editor-export-offline.js, editor.html).
   - 3D: 42 more built-in models, 54 in all, grouped Basic / Things / Signs.
     Every one is built by code in editor-3d.js, so there is no licence and
     nobody to credit. */
/* v250: MOVES (editor-moves.js, NEW, in SHELL, loaded by editor.html).
   Asked for with three videos: a "zoom reverse" tutorial and two fast edits.
   - 31 one-press moves for the selected clip: zoom reverse, play-then-rewind,
     reverse, three speed ramps, 11 camera moves (punch in, zoom hit, pulse on
     the beat markers, shake, impact...), 11 ways in and out, and three text
     moves (one word at a time, words build up, typewriter). They write
     ordinary keyframes or ordinary clips, so preview and export agree and
     Undo takes them off.
   - REVERSE NEVER REVERSED THE PICTURE: the button set a flag and only the
     export's sound ran backwards. A reversed clip now gets a reversed copy of
     the stretch it uses, made in the browser with its sound, and plays that
     forwards. editor-export-offline.js no longer reverses the sound of a clip
     that already points at such a copy.
   - Cutting a sped-up clip put the second half at the wrong place in the
     source, and cutting a clip with keyframes gave both halves the whole
     animation. Both fixed where the cut is made.
   - The Moves and 3D panels sit above the aspect-ratio chip that was printing
     over their text (editor-3d.js).
   - Rail and All tools list it (editor-rail.js, editor-tools.js). */
/* v251: after thirty minutes of use on a device, the home page drops the
   "New here? Start here" sign. nova.js counts visible time into nc_used_ms
   (stops at 30 minutes, not synced, not sent); index.html reads it before
   first paint. privacy.html lists the number in the same commit.
   The "A free video editor in your browser..." line under the headline is
   deleted for everyone, with its styles and its translations (index.html,
   nova.js). */
/* v252: four things asked for one after another, all in the editor.
   - THE REVERSE OF EVERY EFFECT AND TRANSITION. A "Play it in reverse" switch
     in the effect/transition editor, kept on the clip (clip.ncFlip). A
     reversed effect runs its clock backwards through the clip; a reversed
     transition reveals through the opposite shape, or moves the other way
     (editor-fx.js, editor-fx-edit.js).
   - Found on the way and fixed: 37 transitions hid the clip while it was
     ARRIVING and others showed it while it was LEAVING. Every transition is
     now measured once per direction and handed its progress the right way
     round. And the pack's and the GPU effects animated to the wall clock, so
     in a frame-by-frame export they moved at the wrong speed; they now use
     the frame's own time (editor-fx.js, editor-fx-pack.js, editor-webgl.js).
   - MOVING SOMETHING ON THE PREVIEW CHANGED THE VIDEO. The bundle read a
     click on the preview as a time and threw the playhead there, and a drag
     ends in a click. Removed from editor.html.
   - SMALLER AND BIGGER ON THE PREVIEW: the selected clip has an outline with
     a handle on each corner. A press takes the clip under the pointer, and a
     clip with keyframes on it follows a drag (editor-move.js).
   - Classic layout: the effects library uses the whole left column instead
     of stopping level with the timeline it is not over (editor-dock.js). */
/* v253: ANY CLIP IN 3D (editor-plane.js, NEW, in SHELL, loaded by editor.html).
   Asked for as "i want to be able to make 3d videos": a video, picture, text
   or 3D model can be turned and tilted as a surface in space, in perspective.
   The clip is drawn exactly as before into a spare canvas and laid into the
   frame as strips, so effects, transitions and text all tilt with it.
   - editor.html: a one-line wrapper round the bundle's clip draw.
   - editor-moves.js: twelve 3D moves (turn, lean, flip in/out, stand up,
     fall back, spin, swing, float, orbit, tumble) and Turn / Tilt sliders.
   - editor-3d.js: models can Tumble as well as Spin.
   Two ways of drawing it were measured and thrown away because they stalled
   exports; what shipped adds nothing measurable to an export. */
/* v254: five things, all in the editor.
   - "The moves arent really working very well." Measured: in the preview a
     clip with a changed SPEED played at normal speed and was yanked back
     every third of a second (42-57% of frames wrong on a speed ramp). The
     player was never told the clip's speed. Fixed in editor.html, with two
     things found beside it: a clip on a muted track was paused instead of
     silenced, and the next clip is now put on its first frame a second early
     so a cut does not wait for a seek.
   - The reversed copy a Reverse makes now has three encoders to fall back
     through (the machine's H.264, software H.264, VP9), each with a time
     limit, because one laptop's H.264 encoder is known not to finish
     (editor-moves.js).
   - CLICK IT ON THE TIMELINE, EDIT IT ON THE RIGHT (editor-inspect.js, NEW,
     in SHELL): selecting a text clip or a 3D model shows its settings in the
     right-hand column. Text gets outline, glow, shadow, two-colour fill and
     a box behind it, none of which had a control before.
   - 47 more Looks, 71 in all, including an Edits group that also puts moves
     on the clip (editor-looks.js).
   - 61 more 3D models, 117 in all, in four new groups, all built by code:
     no file fetched, no licence, nobody to credit (editor-3d.js). */
/* v255: a bug hunt in the editor, and three things reported during it.
   - ONE PANEL AT A TIME. Moves, 3D, Looks and the effects library opened on
     top of each other (measured: 100% covered) and stayed open over Media
     when another tool was chosen. Opening one now closes the others
     (editor-tools.js, editor-looks.js).
   - "A lag when i switch between quick edit and complex edit": the rail was
     put back in its groups up to a second after the switch, by a check that
     ran once a second. It is now re-ordered on the frame it is redrawn
     (editor-tools.js).
   - A plain click on the preview no longer adds an Undo step that undoes
     nothing (editor-move.js).
   - "The export is very very slow": not reproduced here — the reported files
     export at the speed they play. Every export now records where its time
     went (taking frames, waiting for the video, waiting for the encoder) in
     the note inside the file, and a slow one says so on screen with a Copy
     button. privacy.html says what the note holds, in the same commit
     (editor-export-offline.js). Running the export faster than the screen
     refreshes was tried and NOT shipped: it stalled the decoder. */
/* v256: cinema, a 3D library from the web, and exports that used to stop.
   - CINEMA (editor-cinema.js, NEW, in SHELL; editor-plane.js): a shadow,
     long shadow, glow or outline on any clip — a title, a picture, a video,
     a 3D model — following its real shape, with twelve one-press presets,
     and twelve finishing touches (scope bars, grain, vignette, halation,
     bloom, flare...) that switch on effects the library already had.
   - 3D MODELS FROM THE WEB (editor-3d-models.json, NEW, fetched only when
     the 3D panel is opened, so NOT in SHELL): 168 public-domain (CC0)
     models from Kenney. They replace the hand-built objects in the panel;
     old projects that used a hand-built one still draw it (editor-3d.js).
   - AN EXPORT WITH A STYLED OR TILTED CLIP DID NOT FINISH. Three causes,
     each measured: an outline drawn as sixteen copies and a long shadow as
     forty-five (now sums on the pixels, editor-plane.js); one spare canvas
     shared by every clip in the frame and resized between the preview and
     the export (now one each); and the editor redrawing the same frame —
     and the whole preview beside it — on every tick while the export waited
     (now skipped, editor-export-offline.js with the two lines in
     editor.html that ask it). A tilted, outlined video next to a title with
     a long shadow: no file after a minute, now 19 seconds for 3 of video.
     A plain export is the same speed as before.
   - The inspector for text and 3D models links to Cinema (editor-inspect.js).
   editor.html and editor-export-offline.js go together, and so do
   editor.html and editor-plane.js. */
/* v257: a bug hunt in the editor. Everything here was measured broken first.
   - UNDO (editor-core.js, NEW, in SHELL). The sliders and fields in the
     right-hand column never made an Undo step, so Undo skipped them and
     removed something older; a drag on the timeline made one per mouse
     movement. A change from a control is now one step, a drag is one step.
   - THE TIMELINE (editor-core.js). Trimming the left edge slid the clip and
     cut footage off the END; it now trims the start. A clip could be
     stretched past the end of its video; it stops there. Cutting a clip
     that fades gave both halves both fades. Duplicate landed on the next
     clip. Delete removed a clip on a locked track, and removed the clip
     when a dropdown had focus.
   - CONTROLS THAT DID NOTHING (editor-shape.js, NEW, in SHELL; five calls in
     editor.html; editor-plane.js): Anchor, Skew, Crop, Corner Radius, Blend
     Mode, Perspective and the whole Green Screen section had no code behind
     them. They do what they say now, in the preview and the export.
   - A LINE BREAK IN A TITLE was drawn as one line (editor.html).
   - A VIDEO CLIP'S VOLUME AND FADES were silent until export: only sound
     clips got them in the preview (editor.html, export-awake.js;
     editor-keys.js stops its older workaround so the two do not fight).
   - THE CODEC BOX wrote H.264 whatever it said. VP9 and AV1 are written
     where the browser can make them, H.265 too, and a browser that cannot
     says so and writes H.264. WebM no longer puts H.264 inside a .webm.
     MOV and MKV, which both wrote an .mp4, are gone from the list
     (editor-export-offline.js, export-fix.js, editor.html). privacy.html
     says the note in the file names the video format, in the same commit.
   - The trim keys (I and O) cut without trimming on any clip not already at
     the front of its track, and took two Undos (editor-keys.js).
   - An outline stayed solid while its clip faded (editor-plane.js). The drag
     box follows the anchor and a two-line title (editor-move.js).
   GO TOGETHER: editor.html with editor-shape.js, editor-plane.js,
   editor-core.js, export-awake.js, editor-keys.js and
   editor-export-offline.js. */
/* v258: the same AI answers for less money. Asked for as "is there anything i
   can do to reduce costs" and then "do all of them". Nothing a person is
   allowed to ask changes; what a request costs does.
   - ai-worker.js (DEPLOYED BY HAND): small jobs go to the lite model first
     and fall back to the main one on any failure; no answer may be longer
     than 4,096 tokens (8,192 when thinking is asked for); a paying account
     has a picture limit (60 a month); fixed text marked shared is paid for
     once and kept a week; the free allowance is a variable (BUDGET_CREDITS);
     and with AI_TOKEN_SECRET a signed-in allowance follows the ACCOUNT, not
     an id the browser made up. /health reports all of it under "savings".
   - leaderboard-worker.js (DEPLOYED BY HAND): POST /ai/token signs the pass
     the AI worker checks. Needs the same AI_TOKEN_SECRET.
   - nova.js: asks for that pass in the background when signed in, sends it,
     and drops it alone if an older AI worker refuses the header, so the site
     keeps working whichever of the three is deployed first.
   - editor-help.js: a help card's translation is marked shared.
   - pricing.html says the picture limit; privacy.html says what the pass
     holds and that a help card's translation is kept — same commit.
   The two workers can go up in either order and the site before or after
   them. The account part does nothing until BOTH have the secret. */
/* v259: fifth editor bug hunt ("now fix moreeeeeeee editor bugs plssssss").
   - The preview can no longer freeze for good. One frame that failed to draw
     used to end the preview loop until the page was reloaded; now the frame
     is skipped and the next one is drawn (editor.html), one clip that fails
     is left out while the rest of the frame is drawn, and the canvas is put
     back the way it was found (editor-core.js, editor-plane.js).
   - A clip with a missing part (no transform, text, speed...) is repaired
     before the screen sees it; three of those took the whole editor down.
   - A hidden track's sound is left out of the export, as its picture is
     (editor-export-offline.js).
   - Undo after removing a video from the library brings the file back too.
   - The + on a second video puts it after the first, not on top of it.
   - Speed changes how long the clip is, not what is in it: 2x is half as
     long, 0.5x twice as long, and back again restores it. Clips after it on
     the same lane move with its end; keyframes keep their place.
   - Keyframe time and value boxes can be typed into; every control in the
     export dialog and the clip panel has a name for a screen reader; the
     small x beside the export percentage says it cancels; one marker to a
     frame; the language picker has a label (nova.js).
   GO TOGETHER: editor.html with editor-core.js and editor-plane.js. */
/* v260: sixth editor bug hunt ("find editor bugs do not stop until u cannot
   find more bugs"). Found by pressing everything at random with the state
   checked after every press, and by reading the editor's own code.
   - A LOCKED track no longer freezes in the preview (its picture stopped and
     its sound went silent while everything else played), nor in a WebM
     export (editor.html).
   - Clicking the ruler on a timeline that has been scrolled sideways puts
     the playhead where the click was; the scroll distance was counted twice.
   - Dragging a file from the library onto the timeline adds it once, not
     twice, and on a lane of the right kind.
   - Snap sticks to clip edges, the playhead and markers, so two clips can
     be joined by hand; the trim handles stick too.
   - On a touch screen, scrolling the timeline no longer moves clips: touch
     a clip to select it, drag a selected one (editor.html, editor-core.js,
     editor-lanes.js).
   - Time the Captions, Cut the Silence and Find the Scenes use the clip's
     own time (they were wrong on any trimmed, cut or sped-up clip), and one
     press is one Undo (editor.html, editor-ai.js).
   - Paste goes to a free lane instead of on top of the original; a clip
     pasted from another project is refused instead of breaking the editor.
   - Files that cannot be played are refused with a line saying so; a voice
     recording gets its real length; picking the same file twice works.
   - A project name typed before the first file is kept.
   - Keyframes follow the footage when the front of a clip is trimmed; a
     title or a sound that is cut stays where it is (editor-tidy.js); Undo
     no longer leaves a deleted clip selected; smaller undo fixes.
   GO TOGETHER: editor.html with editor-core.js, editor-tidy.js,
   editor-lanes.js, editor-keys.js and editor-ai.js. */
/* v261: sixth editor bug hunt, second round — found by clicking, dragging
   and typing at random on the real interface ("monkey" runs), desktop and
   phone.
   - A file dropped on the PREVIEW (or anywhere that was not the library or
     the timeline) replaced the editor with the file: the browser opened it
     in the tab. A file dropped anywhere is now imported (editor-core.js).
   - A sideways two-finger scroll with nothing left to scroll made the
     browser go Back and leave the editor. The editor keeps that gesture.
   - The Position X / Y boxes could not be typed a minus sign into
     (editor.html).
   - A file dropped on the timeline, or added with + a frame or two after
     the last clip, joins that clip instead of leaving a sliver of black.
   - Clearer line when an iPhone HEVC video or HEIC photo cannot be opened.
   - A NEW PROJECT started with the last project's tracks as they were:
     locked, muted, hidden (a title added to a hidden lane never showed) and
     with every extra lane. It starts with the ordinary four, all open; the
     frame size is kept on purpose (editor.html).
   GO TOGETHER: editor.html with editor-core.js. */
/* v262: sixth editor bug hunt, third round — the tools around the editor.
   - Voice changer: a changed voice added to the timeline went SILENT, and
     was not saved, as soon as a second voice was made: the clip and the
     panel's player shared one file address and making another voice cancels
     it. The clip gets its own (voice-changer.js).
   - One press, one Undo: cutting on every beat, marking the beats, clearing
     the markers (beats.js), script captions (captions.js), the split-screen
     layout (editor-edits.js) and an AI edit plan (ai-edit.js) each took one
     Undo per cut, marker, caption or setting. Each is one step now, through
     editor-core.js; a tool that changes nothing records nothing.
   - Cutting on every beat no longer slides the lane after the first cut
     (the rest of the cuts then landed in the wrong places).
   - With every track removed, Add Text and the emoji panel did nothing and
     said nothing; they make a text lane (editor.html).
   - Record Voiceover with the microphone blocked now says so (editor.html).
   - ACCOUNT SYNC STOPPED FOR GOOD ONCE A PROJECT HAD ABOUT TWENTY CLIPS.
     Saved projects ride along in the account save, the server takes 64 KB,
     and one larger project made it refuse the whole save (413) from then
     on: points, streak and plan no longer synced and nothing said so.
     Account data goes in first; projects are added newest first while
     there is room (nova.js). No worker change is needed.
   GO TOGETHER: editor-core.js with beats.js, captions.js, editor-edits.js
   and ai-edit.js (each still works alone, with the old step counts). */

/* v263 — seventh editor bug hunt: other languages, blocked storage, offline,
   two tabs. And k-ID's age check, off unless switched on by hand.
   - IN PORTUGUESE THE EDITOR WAS LAID OUT WRONG. The add-ons found things by
     the English words on screen, which the translation had replaced: the play
     controls stayed in the top bar, the effects library would not open from
     the rail, the frame-size control was not placed over the preview, two
     add-track buttons stayed visible, and Reverse ("Inverter") was given the
     Invert effect's thumbnail. The translator now remembers the English it
     replaced (data-en, data-en-title) and window.ncEn() reads it back.
     Checked against English in pt, es, fr and de (nova.js, editor.html,
     editor-layout.js, editor-phone.js, editor-rail.js, editor-dock.js,
     editor-timelines.js, editor-ai.js, editor-help.js, editor-fx.js,
     editor-fx-auto.js, editor-fx-pack.js, editor-quickedit.js,
     ai-edit-panel.js, studio-kit.js, editor-core.js).
   - A BROWSER THAT REFUSES STORAGE SKIPPED THE AGE GATE. Touching
     localStorage throws there, the first unguarded read stopped the start-up
     line, and the age gate was the next call on it. Such a browser now gets
     storage that lives in memory, and the start-up checks no longer share
     one line (nova.js).
   - A SAVE THAT COULD NOT BE KEPT SAID NOTHING. Storage full, the media store
     unavailable, storage blocked: each now tells the person once
     (editor.html, editor-core.js).
   - THE SAME PROJECT OPEN IN TWO TABS. Closing the older tab wrote its copy
     over the newer one. Each tab now keeps its own current project, an
     untouched tab does not re-save, a tab that has fallen behind leaves the
     newer copy alone, and one that has been edited as well carries on as its
     own copy (editor.html).
   - OFFLINE AFTER ONE VISIT. editor.html and three scripts nova.js loads
     (editor-move.js, voice-changer.js, selfie-studio.js) were not in SHELL.
   - k-ID AGE CHECK, TEST KEY, OFF BY DEFAULT. kid-gate.js (NEW) is k-ID's
     widget built into one file; kid-gate.src.jsx (NEW) is its source and is
     not loaded by anything. nova.js fetches kid-gate.js only in a browser
     where a page was opened with ?kid=1. Not in SHELL on purpose: half a
     megabyte nobody needs unless it is switched on. privacy.html says what it
     sends and to whom.
   GO TOGETHER: nova.js with every editor script named above (they call
   window.ncEn, which nova.js now provides), and nova.js with kid-gate.js. */
/* v264 — the k-ID check's first run on the live site showed a black screen
   for a couple of seconds and then the page. Nothing was wrong: k-ID was
   working out the answer, the widget draws nothing while it does, and the
   cover was already up with nothing on it. The cover now stays out of sight
   until the widget has a question on it (kid-gate.js, kid-gate.src.jsx).
   And the Permissions button was a full-width block inside what is, on the
   home page, the top bar itself; it is a small button at the end of it now
   (nova.js). Still off unless switched on with ?kid=1. */
/* v265 — the k-ID Permissions screen, the button that opens it, and the
   list finally meaning something. Still off unless switched on with ?kid=1.
   - THE SCREEN. It was k-ID's widget wearing the home page's clothes: k-ID
     keeps its styles in a CSS layer so a page can override them, and the
     page's loose rules ("section{padding}", "[class*=card]", minimum button
     sizes) did so without being asked. It now has its own scoped styles: a
     heading, rows, "Ask" as a real button, on/off as a switch.
   - THE BUTTON read "Perr": it had been put inside the scrolling strip of
     theme controls and was what fell off the end. It is a child of the bar
     now, beside Ask Nova, and shows on a phone too (nova.js).
   - A PERMISSION THAT IS OFF NOW LOCKS THE FEATURE. A 14-year-old was let in
     with most of the list reading "Ask" and everything still worked. The AI
     tools, buying, Community and Socials are dimmed where they are, pressing
     one opens the Permissions screen, and typing the page's address meets
     the same question. Browser side only; the server step is still to come.
   kid-gate.js and kid-gate.src.jsx go together with nova.js. */
/* v266 — the eighth editor bug hunt: unusual files, switching language,
   two tabs, tablet-width windows.
   - A FILE THE EDITOR CANNOT OPEN NOW SAYS SO. One with no extension was
     dropped without a word, and a broken video got two messages, one of them
     claiming it had been "placed as a 5 second clip" when it had been removed
     (editor.html, media-probe.js).
   - SWITCHING LANGUAGE BACK TO ENGLISH left the labels in the language
     before. The translator now remembers what it swapped and puts it back
     (nova.js).
   - "1,5" IN A NUMBER BOX BECAME 15. Every number box takes a comma as the
     decimal mark, the way half the world types one (editor.html).
   - LONG TEXT RAN OFF BOTH EDGES OF THE VIDEO. It wraps to the frame now, in
     the preview and the export alike, and the selection box follows the
     words for left- and right-aligned text (editor-core.js, editor-move.js,
     editor-shape.js, editor.html).
   - AN ANIMATED GIF WAS A STILL PICTURE, in the preview and in the export.
     It plays in both (editor-core.js, editor-export-offline.js, editor.html).
   - CLOSING THE EXPORT WINDOW LEFT THE EXPORT RUNNING where nobody could see
     it, and a file arrived a minute later. Close asks first and stops it
     (editor.html).
   - A CLIP WHOSE FILE THE BROWSER HAD THROWN AWAY VANISHED on the next save.
     It is kept, named in a message, and comes back when the same file is
     added again (editor.html, editor-core.js).
   - THE PROJECT WAS STORED THREE TIMES, which is what filled the browser's
     storage first. Once now (editor.html, editor-timelines.js).
   - UNDO after removing a reversed clip's file brought back a clip with no
     file behind it (editor-core.js).
   - THE TOP OF THE EDITOR between 761 and 1280 wide: the Editor/Photo switch
     sat on top of the language picker, the trial pill on Ask Nova, the
     project button on Export, and Export itself was off the right edge at
     960-1180. The switch is one of the bar's own controls now, the bar
     leaves room for both pills, and the editor's header carries less so that
     what is left fits (nova.js, editor-layout.js, editor.html).
   - "QUICK EDIT" WAS ENGLISH IN EVERY LANGUAGE (i18n-ui.js,
     editor-quickedit.js).
   editor-core.js goes with editor.html, editor-move.js, editor-shape.js and
   editor-export-offline.js; editor-timelines.js goes with editor.html. */
/* v267 — the things left open after v266, and the timeline scrolling badly.
   - SCROLLING THE TIMELINE WAS LAGGY, for two reasons. A wheel handler added
     to stop a sideways swipe going "Back" was registered so that every
     scroll on the page had to wait for it; it now steps aside while the
     pointer is over anything that scrolls sideways. And the ruler blurred
     the tracks passing under it on every frame; it is solid now
     (editor-core.js).
   - A PHONE HELD SIDEWAYS got a smaller picture than one held upright and
     lost the timeline off the bottom. Sideways, the picture and the timeline
     sit side by side under one row of buttons, and a wide short phone
     (932x430) is treated as a phone rather than a laptop (editor-phone.js,
     editor.html, editor-layout.js, editor-looks.js, editor-trans.js,
     nova.js).
   - THE PICTURE ON A TABLET OR A SMALL WINDOW was 215 by 121 at 900x700. It
     grows with the window now (editor-phone.js).
   - WebM IS RENDERED FRAME BY FRAME LIKE MP4, instead of recorded live at
     the speed the video plays. The exporter writes the WebM file itself
     (editor-export-offline.js).
   - THE k-ID SERVER STEP. The page hands k-ID's one-time token to the
     server, which confirms it with the secret key and can refuse an AI
     token when a parent has not allowed the AI (nova.js; the server half is
     leaderboard-worker.js, deployed by hand; privacy.html says what is
     kept).
   - THE k-ID PERMISSIONS ONLY APPLY ONCE A PARENT IS CONNECTED — linked
     through k-ID, or through the site's own parental control. Before that
     nothing is locked, because there is nobody who could unlock it
     (kid-gate.js, kid-gate.src.jsx, nova.js, leaderboard-worker.js).
   - NONSENSE VALUES ARE REFUSED: a playhead or zoom that is not a number, a
     keyframe outside its clip, a frame 0 pixels wide, a track of a kind that
     does not exist, a title with no text track to sit on (editor-core.js).
   editor-phone.js, editor.html and editor-layout.js go together, and with
   nova.js. */
/* v268 — the k-ID email form says why. When k-ID refuses to email a parent
   its own form says "check the address" for every kind of refusal. The
   real reason is now printed under it, with a Start again button that
   makes a fresh request (kid-gate.js, kid-gate.src.jsx). */
/* v269 — the default picture beside a name is a game controller, not a
   unicorn: in the profile on every page (nova.js) and in Community
   (teenverse.js). Anybody who chose the unicorn keeps it. */
/* v270 — the owner prompt asks the AI worker. Typing the passphrase at
   #nc-owner was judged against a hash written into nova.js, which is only
   right if OWNER_PASS on the worker is that same phrase; set to another, the
   right phrase got "No." The worker holds the passphrase, so the worker is
   asked (ai-worker.js, /owner/check, deployed by hand), and the page says
   which of the possible reasons a refusal was (nova.js). */
/* v271 — textures on 3D models, and 3D models that survive a reload.
   - A .glb that carries its own colour pictures now shows them, and any
     model — imported or one of NovaClip's own — can be given a pattern
     (checks, stripes, dots, bricks, wood, marble, camo, rainbow) or a
     picture of your own, wrapped round it, laid on from the front or
     pressed on from each side. In the 3D panel and in the right-hand panel
     (editor-3d.js, editor-inspect.js).
   - EVERY 3D MODEL WAS GONE AFTER A RELOAD. The project kept the media of
     files somebody brought in and not of things the editor makes itself; a
     model's picture is one of those, so its clip was dropped as "media did
     not come back" (editor.html).
   - A flat face no longer has a diagonal line of slightly different light
     across it (editor-3d.js).
   editor-3d.js goes with editor-inspect.js. */
/* v272 — a way to let somebody back in after a wrong age, and tax.
   - THE AGE BLOCK HAD A REPORT AND NOBODY TO ANSWER IT. The owner can now
     make a one-time link (#nc-agepass, in owner mode) to send in reply.
     Opening it clears the wrong answer in that browser, and the mark on the
     account, and asks the question once more. It works once and lasts seven
     days (nova.js; the server half is leaderboard-worker.js, deployed by
     hand; privacy.html says so).
   - #nc-owner and #nc-agepass work when typed onto a page that is already
     open, not only on a fresh load (nova.js).
   - pay-worker.js can ask Stripe to work out tax, with the prices treated
     as including it. Off until the variable STRIPE_TAX is set to on.
     Deployed by hand; nothing in the site changes. */
/* v273 — rupiah, and two places the price shown was not the price charged.
   - INDONESIAN RUPIAH. Most of the site's visitors are in Indonesia and the
     nearest currency offered was the euro. Rp prices for every plan and
     certificate, chosen automatically for an Indonesian browser
     (pricing.html, parent.html; pay-worker.js, deployed by hand).
   - THE AI ADD-ON WAS SHOWN IN EURO NUMBERS IN EVERY CURRENCY: "+$2.99" on
     the page and $3.49 at Stripe, "+₹2.99" against ₹259. The page now
     carries the same per-currency amounts the worker charges
     (pricing.html).
   - YEARLY WAS NEVER SENT TO THE PAYMENT WORKER, so the Yearly tab showed a
     year's price and Stripe asked for a month's. The page sends the cycle
     and the worker bills ten months once a year (pricing.html,
     pay-worker.js).
   pricing.html and pay-worker.js go together. */
/* v274 — Analytics only measures on novaclip.org. Tests and local copies
   open these same pages — headless, at localhost, hundreds of times — and
   each was being counted as a visitor. Every page that carries the tag
   (34 of them) now sends nothing from any other address. */
/* v275 — adults use the tools, not the teen spaces. Somebody who says they
   are 19 or over is let in, told so on a screen of its own, and kept out of
   Community, Socials and the Academy: links hidden, pages walled, and the
   server refuses posting, friends, groups and the Academy for an adult
   account (nova.js; leaderboard-worker.js deployed by hand; privacy.html). */
/* v276 — the adult screens in Indonesian (nova.js). */
/* v277 — key events for Analytics: sign_up (account.js), export_done
   (editor-export-offline.js), begin_checkout (pricing.html) and purchase
   (pay-return.html, which now carries the Analytics tag); privacy.html says so. */
/* v278 — the rest of the site in Bahasa Indonesia: i18n-id.js (new, about
   1,400 lines that i18n-ui.js had in no language), loaded by nova.js only for
   Indonesian; the effect tooltips and longer titles now translate (nova.js);
   offline.html in Indonesian. */
/* v279 — privacy-id.html and terms-id.html (new): the two documents in
   Bahasa Indonesia, with the English as the text that applies. privacy.html and
   terms.html send Indonesian readers there unless ?en=1; nova.js treats the
   copies like the originals (no cookie banner, no sign-up prompt). */
/* v280 — owner mode has no 1 h 30 m break (nova.js), and a proven owner's
   live Trend Spotter scans are unlimited and always fresh: no daily fuse
   unless OWNER_DAY_MAX is set, no answer cache, no per-minute limit
   (ai-worker.js, deployed by hand). */
/* v281 — the server worker answers every exception as JSON with its
   message instead of crashing into Cloudflare's 1101 page (leaderboard-
   worker.js, deployed by hand), and the unlock-link prompt shows that
   message instead of "could not be reached" (nova.js). */
/* v282 — the server worker spends far fewer of the free plan's 1,000 KV
   writes a day: rate limits live in memory except for logins, passwords,
   sign-ups, parent emails, certificates, age passes and k-ID claims, and an
   unchanged save writes nothing (leaderboard-worker.js, deployed by hand). */
/* v283: Thermal and Pixel sort show in the preview at their default strength.
   Thermal was mixed 70/30 with the original, a muddy tint; it is now full
   false colour from 0.6 up. Pixel sort only sorted pixels above 71%
   luminance, which ordinary footage barely has, so nothing changed; the cut
   is now 18% at 0.7 (editor-fx-pack.js). */
/* v284: GoPay, OVO, DANA, ShopeePay, QRIS and bank transfer through Xendit on
   pricing.html (shown only for rupiah, once the pay worker has a Xendit key);
   pay-return.html confirms them; a plan paid this way lasts one month or one
   year (nova.js honours nc_pro.expires); privacy and terms, both languages,
   say so. Workers: pay-worker.js and leaderboard-worker.js, deployed by hand. */
/* v285: when Google is overloaded or out of quota the AI worker answers with a
   model on Cloudflare, on the free daily Neurons, and thumbnails can be
   painted without Google's picture quota (ai-worker.js, deployed by hand,
   needs a Workers AI binding called AI). Privacy and terms, both languages,
   say so. */
/* v286: the audit's emergency list. Nothing is sent and no account is made
   before the age question is answered; Google's script is only fetched after a
   yes; account codes are no longer shown or accepted for signing in; a plan
   comes from the account and goes when it ends; ?nc_owner=1 is gone. The site
   and the three workers go together: workers first. */
const CACHE = 'novaclip-v288';

/* Kept deliberately short: the shell of the site and the things a first
   offline launch cannot do without. Every extra file here is another chance
   for install to fail, and a worker that fails to install is no worker. */
const SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/nova.js',
  /* Carrying a picture from the Photo tool into the video editor. Cached
     with the two pages it belongs to rather than with nova.js, because
     nova.js only fetches it on those two — but cached it must be, or going
     offline takes the chip out of the Photo bar and the only sign is a
     button that used to be there. */
  '/nc-handoff.js',
  /* The floating window. nova.js fetches it on every page, so it belongs with
     nova.js rather than with the editor: its launcher is a row in whichever
     rail the page has, and a rail that is one row short reads as the rail
     having been changed rather than as a file that failed to load. */
  '/nc-float.js',
  /* The UI phrase table. nova.js loads it on every page and translates
     nothing outside the dictionary until it arrives, so an offline launch
     without it comes up in English however the language is set. */
  '/i18n-ui.js',
  '/i18n-id.js',
  /* The avatar solids. Geometry as text, no assets to fetch, so an avatar
     somebody paid NovaCoins for still draws with the laptop shut. */
  '/avatar3d.js',
  '/logo.svg',
  /* Analytics is the page most likely to be opened on a train, and its charts
     came from a CDN until now — which is to say they did not come at all. */
  '/vendor/chart.umd.js',
  /* Sign-in, served from here rather than gstatic. Precached for the same
     reason the grade and the mixer are: a page that cannot load its auth
     SDK is a page nobody can log into, and a school filter or a plane is a
     normal Tuesday for this app. */
  '/vendor/firebase/firebase-app.js',
  '/vendor/firebase/firebase-auth.js',
  /* The Studio's skin and its panels. Both are small and both belong to the
     page above — the tiles and the tabs are markup this file's own script
     writes, so shipping analytics.html without them offline would leave three
     empty divs where the top of the dashboard should be. */
  '/studio-nexus.css',
  '/studio-nexus.js',
  /* The shared 1-10 scale. analytics.html and publish.html both call into it
     and both throw without it. */
  '/rank.js',
  /* The sticker art and the effect previews: the editor and the photo tool are
     both offline-capable without them, but both are much less useful. */
  '/stickers.js',
  '/studio-kit.js',
  /* The photo editor's effects library and its five extra tools. Cached beside
     the scripts above for the same reason grade.js is: every effect in it is
     arithmetic on a canvas already in memory, so it genuinely works on a train
     — and photo.html without it is a visibly smaller editor rather than a
     broken one, which is the worse failure to debug. */
  '/photo-fx.js',
  /* The photo picker itself is cached even though the photographs it fetches
     are not and cannot be. That is the point: with no connection the button is
     still there and says in words that it needs one and that Stickers does
     not. A missing button would just look like the feature had gone. */
  '/photos.js',
  /* The footage picker, same reasoning, and media-credit.js which BOTH of them
     refuse to run without — it holds the licence gate. Leaving that one out of
     the precache would be the worst possible partial install: two libraries
     that open, look normal, and offer nothing. */
  '/footage.js',
  '/media-credit.js',
  /* The creator level and the channel snapshot both pages read. Cached because
     the level is arithmetic on four numbers already in localStorage — it is one
     of the few panels on the site that is fully correct with no connection at
     all, and leaving it out would blank it for no reason. */
  '/creator-level.js',
  '/studio-channels.js',
  '/crosspost.js',
  /* The grade and its panels. Colour correction is arithmetic on the frame
     already in memory, so unlike the photo picker this one works offline. */
  '/grade.js',
  '/grade-ui.js',
  /* The effect and transition previews, and the transition geometry itself.
     Cached for the same reason the grade is: it is arithmetic on a canvas and
     a built-in test card, no network anywhere in it. Leaving it out would give
     an offline editor every tile blank AND every transition back to a plain
     fade, since the same file is what makes them differ. */
  '/editor-fx.js',
  /* Dragging a clip between lanes. Pure DOM and store work, nothing fetched,
     so it belongs in the cache with the rest of the editor's behaviour. */
  '/editor-lanes.js',
  /* The timeline tabs. Storage and DOM only — nothing fetched — so it works
     offline like the rest of the editor's behaviour. */
  '/editor-timelines.js',
  '/editor-follow.js',
  '/editor-import.js',
  '/editor-perf.js',
  /* The per-panel help. Its steps are written into the file rather than asked
     of the model, which is the whole point of them — a help button that needs
     the network is missing exactly when somebody is stuck on a train. */
  '/editor-help.js',
  /* The mixer is Web Audio and a generated impulse response — no files to
     fetch, so it works on a train like the grade does. */
  '/mixer.js',
  '/mixer-ui.js',
  /* Picks a video encoder that actually emits bytes on this machine. */
  '/export-fix.js',
  /* Keeps the export's frame loop alive when the tab is hidden and Chrome
     stops serving requestAnimationFrame. Cached for the same reason as
     export-fix.js: an export started offline must not be the one that comes
     back with half its picture missing. */
  '/export-awake.js',
  /* The clip finder: type a channel, see what actually works on it, and get a
     plan for your own version. Cached because the panel, the ranking and the
     wording all work without a connection — only the lookup itself needs one,
     and it says so rather than appearing broken. */
  '/clipfinder.js',
  '/clipper.js',
  '/audio-editor.js',
  '/posted.js',
  '/parent-skin.css',
  /* The behaviour behind parent.html's filter. The page and its skin were
     cached and this was not, so a parent opening the page offline got the
     controls without the thing that enforces them — the worst way round for
     a page whose whole subject is a restriction. */
  '/family-filter.js',
  /* Puts the name on a free export. Cached beside export-fix.js because the two
     are the export path between them — that one chooses the recorder, this one
     decides what the recorder is handed — and because an offline export that
     quietly came out unmarked would be the one way to get a clean file for
     nothing. Everything it draws is canvas work, so it needs no network. */
  '/watermark.js',
  /* Works out how long a dropped file actually is. It belongs in the shell for
     the same reason export-fix.js does: the editor loads it before its own
     bundle, and without it every import falls back to the four-line probe that
     turned an undecodable file into a silent five-second clip. */
  '/media-probe.js',
  /* Checks a dropped clip for fast flashing and blank footage. Pure
     arithmetic on frames already in memory, so it works offline. */
  '/moderate.js',
  '/moderation-rules.js',
  /* Nova herself, drawn in SVG rather than fetched as an image. She is the
     face on the scanner and on the question nova-ask.js asks, and at a few
     hundred bytes of markup she costs less cached than the one PNG she
     replaced. */
  '/nova-mascot.js',
  /* The mark that turns on the front page. Cached because index.html is
     cached: the hero without it is a hero with an empty right-hand half, and
     unlike the globe it replaced there is nothing for it to fetch, so offline
     it is exactly as good as online. */
  '/nova-logo3d.js',
  /* The question asked three seconds in, and the category behind it. Both are
     cached because both work with no network at all: nova-ask.js matches what
     was typed against a table in its own file and only falls back to the model
     when nothing matches, and categories.js is a list and a localStorage key.
     Offline, the card still opens and still takes you to the right page. */
  '/nova-ask.js',
  /* The written page walkthroughs. Cached for the reason they are written
     down rather than asked of a model: a help button that needs the network
     is missing at exactly the moment somebody is stuck. */
  '/nova-guide.js',
  /* The assistant that knows which screen you are on. Its written half comes
     out of nova-guide.js above, so the two are only useful cached together. */
  '/nova-help.js',
  /* The five step-by-step walkthroughs, for the same reason and one more: the
     editor and the photo editor both work with the network off, so their
     instructions have to as well. */
  '/categories.js',
  /* The nine drawn backgrounds. Cached because they are the floor under every
     category: a page served offline without this file is a page with the
     colours and no scene, which is a visibly different site from the one that
     was there a minute ago. */
  '/category-scene.js',
  /* The two pages the rail gained. History reads what is already stored on the
     device, so it is fully useful offline; Categories is the page that lets
     somebody change the answer they gave on their first visit, and it needs
     nothing but the file above. */
  '/history.html',
  '/start.html',
  '/categories.html',
  /* The certificate check. Small, and the one page on this site most likely to
     be opened by somebody who has never been here before — from a QR code on a
     printed certificate, often on a phone with one bar. */
  '/verify.html',
  '/ai-edit.js',
  '/ai-edit-panel.js',
  /* The Director, which asks for the plan those two carry out. Cached with
     them because the panel is useful offline even though the planning is not:
     it opens, reads the timeline and says the AI cannot be reached, which is
     a different thing from a button that does nothing. */
  '/ai-director.js',
  /* THESE TWO GO TOGETHER, here and in editor.html. meme-boxes.js finds the
     blank patch of a template and does the drawing; meme-fix.js is the caption
     editor that calls it. One without the other is a dialog that cannot
     caption anything. */
  '/meme-boxes.js',
  '/meme-fix.js',
  /* The three that close the gap against the editor teenagers already use:
     captions timed off the audio, beat detection that can cut the video on the
     beat, and reframing wide footage into a tall post. All three decode media
     in the tab and send nothing anywhere, which is why they can be cached and
     used with no network at all. */
  '/earn.js',
  '/captions.js',
  '/beats.js',
  '/reframe.js',
  /* The keyboard. It adds no capability — every key drives something the
     editor could already do — so it is cached with the rest of the editor
     rather than treated as a feature of its own. Offline is exactly when
     somebody is working fast on a train. */
  '/editor-keys.js',
  '/editor-phone.js',
  '/editor-looks.js',
  '/editor-trans.js',
  /* The big pack: 43 effects and 38 transitions, all procedural, no assets.
     Cached with the editor rather than fetched on demand because without it
     the two panels come up listing the old 44 transitions and 8 effects with
     no sign that anything is missing — the worst kind of offline failure,
     where the feature is quietly smaller rather than visibly absent. Goes
     with editor-fx.js and editor-trans.js, whose registries it adds to. */
  '/editor-fx-pack.js',
  '/editor-fx-mega.js',
  '/editor-3d.js',
  '/editor-moves.js',
  '/editor-core.js',
  /* v263: loaded by nova.js on every editor visit and never listed here, so
     a first visit that went offline before they were fetched had no drag on
     the preview, no voice changer and no camera. */
  '/editor-move.js',
  '/voice-changer.js',
  '/selfie-studio.js',
  /* v263: every script the editor runs was already in this list, and the page
     that runs them was not. It was only kept once it had been opened a second
     time, so opening the editor once and then losing the connection got the
     "You are offline" page with forty editor scripts sitting in the cache. */
  '/editor.html',
  '/editor-shape.js',
  '/editor-plane.js',
  '/editor-inspect.js',
  '/editor-cinema.js',
  '/editor-tools.js',
  /* The parameter and timing editor. Goes with editor-fx-pack.js: it wraps
     that file's painters to apply easing and parameters, and that file reads
     its values back through NC_FX_EDIT.param(). Either one alone is still
     correct — the pack falls back to the constants it had before — but the
     sliders do nothing without both. */
  '/editor-fx-edit.js',
  /* The WebGL gate. Small, and cached with the editor so the decision runs
     offline too. vendor/gl-transitions/transitions.js is deliberately NOT
     here: it is 608KB that only a device passing the gate can use, and
     precaching it would make every school laptop pay for a feature it is
     never going to get. It is fetched on demand, after the check. */
  '/editor-webgl.js',
  /* The FX lane on the timeline. Cached with the editor because without it a
     project that has bars loses the lane and every bar on it stops applying,
     which reads as "my effects were deleted" rather than as a file that
     failed to load. The bars themselves are in localStorage, so they survive
     and come back as soon as this file does. */
  '/editor-fx-bars.js',
  '/editor-fx-auto.js',
  '/editor-timeline-fit.js',
  '/editor-text-style.js',
  '/editor-edits.js',
  /* The dock. Without it the FX library reverts to floating over the middle
     of the preview — not broken, but not what was asked for, and a returning
     visitor getting the new panel with none of its placement would read as
     the layout having come undone. */
  '/editor-dock.js',
  /* Closing a track up after a cut. Cached with the editor because without
     it every cut silently goes back to leaving a hole, which reads as the
     editor having broken rather than as a file that failed to load. */
  '/editor-tidy.js',
  /* The offline exporter and its muxer. Precached together, and that pairing
     matters: without the muxer this file quietly hands every export back to
     the old real-time path, so a visitor who went offline between them would
     get the laggy export back with no sign of why. 32KB for the muxer, which
     is small enough not to argue about — unlike the 608KB of GPU transitions
     below, which are deliberately left out. */
  '/editor-export-offline.js',
  '/vendor/mp4-muxer/mp4-muxer.js',
  /* The rail. Without it the five pills come back to floating over the
     preview and the duplicate + buttons return — a visibly different editor
     for a returning visitor, which is exactly what the cache bump exists to
     prevent. */
  '/editor-rail.js',
  '/editor-layout.js',
  '/editor-quickedit.js',
  /* The AI panel's manners. Without it the panel still runs every tool, and
     answers each one in a 10px box that cuts the sentence off — so offline is
     the worst place to be missing it, because offline is where the tools fail
     most often and the refusal is the only thing that explains why. */
  '/editor-ai.js',
  /* The Academy. The page and its script go together — academy.html is markup
     with no behaviour of its own, so shipping it without academy.js offline
     would give somebody an empty shelf and three dead buttons. */
  '/academy.html',
  '/academy.js',
  /* Sends the Trend Spotter's rail to the real pages. Without it that rail
     offers four features this site already has as though they were unbuilt. */
  '/trends-nav.js',
  /* Text to speech, which trends.html loads beside trends-nav.js. It was
     missed when the feature was added: the page was cached and the script
     behind its Voice panel was not, so offline the panel mounted and then
     did nothing. The reading itself needs the Worker and cannot work without
     a connection — but a panel that explains that is not the same as a
     button that is simply dead. Found by diffing what the pages load against
     what this list holds; family-filter.js below came out of the same pass. */
  '/tts.js',
  /* Hype Lab. The page and its engine go together: hype.html is markup with
     no behaviour of its own, so shipping it without hype.js offline would give
     somebody a drop zone that measures nothing and four dead checkboxes.
     The analysis, the effects and the music are all arithmetic on frames and
     samples already in memory — no model, no assets — so it genuinely works
     on a train. Only the "ask the AI for the words" button needs the network,
     and it says so when it cannot reach it. */
  '/hype.html',
  '/hype.js',
  /* The profile page's crypto and its avatar picker. Registering needs the
     network, but the page should not be a blank screen on a train either. */
  '/account.js',
  '/avatar.js',
  /* The focus timer is the one page here most likely to be opened with the
     wifi off on purpose. */
  '/study.html',
  /* NO DEVICE LOCK HERE ANY MORE.
     guard.js, passkey.js and locker.js are deleted, along with the enrolment
     controls on the Profile page — and biometrics.html, biometric.js,
     biosentinel.js, rhythm.js and theme-biometric.css before them.

     The gate locked the owner out of his own site: a WebAuthn prompt refuses
     for a dozen ordinary reasons, every one of them drew the same wall, and
     the button that removed the lock was on the Profile page, behind the wall.
     Precaching it made that worse, not better — the one file guaranteed to
     still be there offline was the one holding the door shut.

     Signing in is untouched. That is the account, on the server, and it never
     went through any of this. */
  '/profile.html',
  '/leaderboard.js',
  '/tools-data.js',
  '/tools-extra.js',
  '/teenverse.js',
  /* The two skins, and the faces they are set in. Without the woff2 files the
     first offline visit falls back to the system sans and the page looks
     wrong rather than merely plain. 50KB for both, once. */
  '/theme-teenverse.css',
  /* Keeps an embedded app's own theme picker from stealing the attribute the
     site selects its palette with. typing.html loads it before its bundle, so
     a cached page without it is a page where light mode does not work. */
  '/theme-bridge.js',
  '/fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  '/fonts/space-grotesk-latin-wght-normal.woff2',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* allSettled, not addAll: addAll rejects the whole install if a single
       file 404s, and then the site has no service worker at all because of
       one missing icon. */
    await Promise.allSettled(SHELL.map(async (url) => {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (res && res.ok) await cache.put(url, res);
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((n) => (n !== CACHE ? caches.delete(n) : null)));
    await self.clients.claim();
  })());
});

/* For a future "a new version is ready — reload?" prompt. Nothing calls it
   yet; it costs four lines and means the page can hand over deliberately
   rather than the worker deciding on its own. */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  /* Which build is actually serving this page. Asked for implicitly and
     repeatedly: several rounds of "it is still not fixed" turned out to be
     screenshots of a build from before the fix, and there was no way for
     either side to tell. The page puts this where a screenshot will catch
     it. */
  if (event.data && event.data.type === 'VERSION' && event.source) {
    try { event.source.postMessage({ type: 'VERSION', cache: CACHE }); } catch (e) {}
  }
});

const IMAGE_OR_FONT = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i;
const MEDIA = /\.(?:mp3|wav|ogg|m4a|mp4|webm|mov|glb|gltf)$/i;

self.addEventListener('fetch', (event) => {
  const req = event.request;

  /* Chrome throws on this combination if a worker tries to handle it. */
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;                 // audio/video seeking

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  if (url.origin !== self.location.origin) return;      // every API and CDN
  if (url.pathname.startsWith('/api/')) return;
  if (MEDIA.test(url.pathname)) return;                 // never worth caching here

  if (req.mode === 'navigate') { event.respondWith(page(req)); return; }
  if (IMAGE_OR_FONT.test(url.pathname)) { event.respondWith(quietly(req)); return; }

  event.respondWith(fresh(req));
});

/* A page: the server's copy when there is a network, the last one seen when
   there is not, and an honest offline page when neither exists. */
async function page(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok) keep(req, res.clone());
    return res;
  } catch (e) {
    return (await caches.match(req)) ||
           (await caches.match('/offline.html')) ||
           new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

/* A script or a stylesheet: current if at all possible. */
async function fresh(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok) keep(req, res.clone());
    return res;
  } catch (e) {
    const hit = await caches.match(req);
    if (hit) return hit;
    throw e;                    // let the page see the failure it would have seen
  }
}

/* A picture or a font: what we already have, and quietly fetch a fresh one
   for next time. */
async function quietly(req) {
  const hit = await caches.match(req);
  const spare = fetch(req).then((res) => {
    if (res && res.ok) keep(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await spare) ||
         new Response('', { status: 504, statusText: 'Not cached and not reachable' });
}

/* One place that decides what is allowed to be written down. */
function keep(req, res) {
  /* `basic` means same-origin and readable. Anything opaque, redirected or
     partial is left alone. */
  if (!res || res.status !== 200 || res.type !== 'basic') return;
  if ((res.headers.get('cache-control') || '').includes('no-store')) return;
  caches.open(CACHE).then((c) => c.put(req, res)).catch(() => {});
}
