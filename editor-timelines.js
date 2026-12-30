/* NOVACLIP — MORE THAN ONE TIMELINE IN A PROJECT
 * ==============================================
 * Asked for: "make it possible to add another timeline." A strip of tabs above
 * the lanes — Timeline 1, Timeline 2, + — where each one holds its own lanes
 * and its own clips, and switching between them is instant.
 *
 * WHY THIS AND NOT A SECOND PROJECT
 *
 * The editor already has projects: a whole separate edit with its own media
 * library, reached from the chip beside the project name. That is the right
 * thing when you are making a different video. It is the wrong thing when you
 * are making the SAME video twice — a thirty-second cut and a sixty-second
 * cut of one afternoon's footage — because a second project cannot see the
 * first one's media, so you would upload everything again.
 *
 * Timelines share the media library and the project settings, and split
 * everything else. Upload once, cut it four ways, keep all four.
 *
 * WHAT A TIMELINE IS, EXACTLY
 *
 *     { id, name, tracks, clips, markers }
 *
 * and nothing else. Assets, settings, the export options and the project name
 * belong to the project and stay put when you switch. The store's own
 * tracks/clips/markers ARE the active timeline — there is no second copy of
 * the live one to drift out of step, because switching writes the outgoing
 * one to storage and loads the incoming one into the same three fields.
 *
 * UNDO IS PER TIMELINE, AND IN MEMORY
 *
 * Switching carries the undo stack out with the timeline and brings the other
 * one's back in. That matters: a shared stack would let Undo on Timeline 2
 * restore a clip into Timeline 1, which is the kind of bug that eats work.
 * The stacks are held in memory rather than written to storage — they are full
 * snapshots of everything, and fifty of them per timeline is not something to
 * put in localStorage, which is a five-megabyte drawer shared with the whole
 * site.
 *
 * IT SITS INSIDE THE PROJECT'S OWN SAVE
 *
 * The editor autosaves tracks/clips/markers every eight seconds, and the
 * projects layer snapshots the same. Both of those see the ACTIVE timeline,
 * which is exactly right: the project's current state is the timeline you are
 * looking at. The others live under nc_timelines, keyed by project, and the
 * active one is re-read from the store on boot so a restore always wins over
 * this file's copy.
 *
 * REACT OWNS THE PANEL THIS BAR LIVES IN
 *
 * The strip is inserted as the first child of the timeline panel, which React
 * renders into and can therefore throw away on any re-render. A small observer
 * puts it back. The alternative — floating it over the panel — would have
 * covered the toolbar underneath it at some window sizes, and a bar you cannot
 * always see is worse than one that occasionally reappears a frame late.
 */
(function () {
  'use strict';
  if (window.NC_TIMELINES) return;

  var KEY = 'nc_timelines';
  var BAR = 'nc-tl-bar';

  function store() { return window.__ncStore; }
  /* THE PROJECT THIS TAB HAS OPEN, which is not always the one storage names.
     novaclip_project_current is shared by every tab, so with the editor open
     twice on two projects this file read the OTHER tab's project out of it:
     two seconds later it filed this tab's timeline under that project, and
     that project's next reload was handed this tab's clips. The projects
     layer keeps each tab's own answer now and this asks it. */
  function proj() {
    try {
      if (typeof window.__ncProjectId === 'function') return window.__ncProjectId() || 'default';
      return localStorage.getItem('novaclip_project_current') || 'default';
    } catch (e) { return 'default'; }
  }
  function uid() { return 'tl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function readAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function writeAll(all) {
    try { localStorage.setItem(KEY, JSON.stringify(all)); return true; }
    catch (e) { return false; }      /* a full drawer must not take the editor down */
  }
  /* NOT KEPT IS NOT LEFT. Switching puts the timeline on the screen away and
     brings another one in. With storage full the putting away failed and the
     bringing in did not, and an evening's cut was gone. */
  function stay() {
    var msg = 'Nothing was changed: this browser has no room left, so this timeline could not be kept. Export your video, or delete an old project, then try again.';
    try { if (window.NC_CORE && window.NC_CORE.say) { window.NC_CORE.say(msg, 9000); return; } } catch (e) {}
    try { if (window.toast) window.toast(msg); } catch (e) {}
  }

  /* The live three fields, copied out. JSON rather than structuredClone
     because a clip can carry things structuredClone refuses, and everything
     in here came from JSON in the first place. */
  function capture() {
    var st = store().getState();
    try {
      return JSON.parse(JSON.stringify({
        tracks: st.tracks || [], clips: st.clips || [], markers: st.markers || []
      }));
    } catch (e) {
      return { tracks: st.tracks || [], clips: st.clips || [], markers: st.markers || [] };
    }
  }

  /* The lanes a brand-new timeline opens with — the same four a new project
     gets, so adding a timeline and starting a project feel like one thing. */
  function freshTracks() {
    var n = Date.now().toString(36);
    return [
      { id: 'track_tlv1_' + n, kind: 'video', name: 'V1', locked: false, hidden: false, muted: false, height: 72 },
      { id: 'track_tlv2_' + n, kind: 'video', name: 'V2', locked: false, hidden: false, muted: false, height: 72 },
      { id: 'track_tla1_' + n, kind: 'audio', name: 'A1', locked: false, hidden: false, muted: false, height: 64 },
      { id: 'track_tlt1_' + n, kind: 'text',  name: 'T1', locked: false, hidden: false, muted: false, height: 72 }
    ];
  }

  var hist = {};          /* id -> { past, future }, memory only. See the header. */

  /* THE PROJECT ID DOES NOT EXIST YET WHEN THE EDITOR OPENS.
     novaclip_project_current is written by the projects layer the first time
     it saves, which is several seconds in — so everything before that belongs
     to the key 'default', and everything after belongs to a real id. Without
     this, a timeline made in the first few seconds was filed under 'default',
     the id appeared, and the next lookup found nothing and helpfully built a
     brand-new empty Timeline 1 over the top. Measured: two timelines in
     storage, a third in memory, and switching between the two that existed
     did nothing at all.

     It is the same edit either way, so the shelf gets carried across the one
     time the name changes. */
  function migrate(all, p) {
    if (p === 'default' || all[p] || !all['default']) return false;
    all[p] = all['default'];
    delete all['default'];
    return true;
  }

  function book() {
    var all = readAll(), p = proj();
    var moved = migrate(all, p);
    if (!all[p] || !all[p].list || !all[p].list.length) {
      /* An entry with nothing in it: see saveActive() for why a lone
         timeline's clips are not kept here as well. */
      var first = { tracks: [], clips: [], markers: [] };
      first.id = uid();
      first.name = 'Timeline 1';
      all[p] = { active: first.id, list: [first] };
      moved = true;
    }
    if (moved) writeAll(all);
    return all[p];
  }

  /* WRITES INTO THE CALLER'S OWN COPY, AND DOES NOT TOUCH STORAGE.
     The first version of this read storage, updated it and wrote it back —
     and every caller had already read its own copy a few lines earlier, so
     the caller's writeAll() put the pre-update version straight back. Adding
     a timeline and switching to it lost the one you came from: two functions
     both doing read-modify-write on the same key, each undoing the other.

     One rule now: whoever holds `all` does the writing, exactly once, and
     this only fills in the fields. */
  function stash(b) {
    if (!store() || !b) return;
    var now = capture();
    for (var i = 0; i < b.list.length; i++) {
      if (b.list[i].id !== b.active) continue;
      b.list[i].tracks = now.tracks;
      b.list[i].clips = now.clips;
      b.list[i].markers = now.markers;
      return;
    }
  }

  /* The project is still being read: the screen is empty and is not its timeline. */
  function reading() { try { return typeof window.__ncLoading === 'function' && window.__ncLoading(); } catch (e) { return false; } }
  /* Without the clips whose file this browser no longer has: the project keeps
     those until the file is added again (editor.html). */
  function living(t) {
    var clips = t.clips || [];
    return typeof window.__ncLiveClips === 'function' ? window.__ncLiveClips(clips, t.tracks || []) : clips;
  }

  /* The standalone form, for the interval and for pagehide. */
  function saveActive() {
    if (!store() || reading()) return;
    var all = readAll(), p = proj();
    migrate(all, p);
    var b = all[p];
    if (!b) return;
    /* A PROJECT WITH ONE TIMELINE WAS BEING STORED TWICE. The project's own
       save holds the timeline you are looking at; this wrote the same clips
       into nc_timelines again, every two seconds, for every project there
       has ever been. Measured on a 360-clip edit: 632 KB in the project, 632
       KB here (and a third copy from the bundle's old autosave), in a drawer
       that holds five megabytes for the whole site. Three big projects and
       saving started to fail.

       With a single timeline there is nothing here the project does not
       already have, so only its name is kept. On the next start the project
       is restored first and settle() adopts what it brought back.

       With two or more, the one being looked at is still written here. It
       has to be: after a switch the project's save can be a few seconds
       behind, and this copy is what says which clips belong to which tab. */
    if (b.list.length === 1) {
      var only = b.list[0];
      if (!(only.clips && only.clips.length) && !(only.tracks && only.tracks.length) &&
          !(only.markers && only.markers.length)) return;          /* already slim */
      only.clips = []; only.tracks = []; only.markers = [];
      writeAll(all);
      return;
    }
    stash(b);
    writeAll(all);
  }

  function switchTo(id) {
    if (reading()) return;
    var all = readAll(), p = proj();
    migrate(all, p);
    var b = all[p];
    if (!b || id === b.active) return;
    var target = null;
    for (var i = 0; i < b.list.length; i++) if (b.list[i].id === id) target = b.list[i];
    if (!target) return;

    var st = store().getState();
    /* the outgoing one, contents and undo stack both */
    var was = b.active;
    hist[was] = { past: st.past || [], future: st.future || [] };
    stash(b);

    b.active = id;
    if (!writeAll(all)) { delete hist[was]; stay(); return false; }

    var back = hist[id] || { past: [], future: [] };
    store().setState({
      tracks: target.tracks || freshTracks(),
      clips: living(target),
      markers: target.markers || [],
      selectedClipId: null,
      selectedTrackId: null,
      playhead: 0,
      isPlaying: false,
      past: back.past,
      future: back.future
    });
    paint();
  }

  function create() {
    if (reading()) return;
    book();                                   /* make sure there is a list */
    var all = readAll(), p = proj();
    migrate(all, p);
    var b = all[p];
    if (!b) return;
    stash(b);                                 /* keep what is on screen now */
    var made = { id: uid(), name: 'Timeline ' + (b.list.length + 1),
                 tracks: freshTracks(), clips: [], markers: [] };
    b.list.push(made);
    if (!writeAll(all)) { stay(); return; }
    switchTo(made.id);
  }

  function rename(id) {
    var all = readAll(), p = proj();
    migrate(all, p);
    var b = all[p];
    if (!b) return;
    var t = null;
    for (var i = 0; i < b.list.length; i++) if (b.list[i].id === id) t = b.list[i];
    if (!t) return;
    var name = window.prompt('Name this timeline', t.name);
    if (name == null) return;
    name = String(name).trim().slice(0, 40);
    if (!name) return;
    t.name = name;
    writeAll(all);
    paint();
  }

  function remove(id) {
    var all = readAll(), p = proj();
    migrate(all, p);
    var b = all[p];
    if (!b || b.list.length < 2) return;      /* never the last one */
    var t = null, at = -1;
    for (var i = 0; i < b.list.length; i++) if (b.list[i].id === id) { t = b.list[i]; at = i; }
    if (!t) return;
    var many = (t.clips || []).length;
    var msg = 'Delete "' + t.name + '"?' +
      (many ? ' It has ' + many + ' clip' + (many > 1 ? 's' : '') + ' on it.' : '') +
      ' Your uploaded media is not touched.';
    if (!window.confirm(msg)) return;

    var wasActive = b.active === id;
    b.list.splice(at, 1);
    delete hist[id];
    if (wasActive) {
      /* Point at a neighbour BEFORE writing, so a reload in between cannot
         land on a timeline that is no longer in the list. */
      b.active = b.list[Math.max(0, at - 1)].id;
      writeAll(all);
      var next = b.list[Math.max(0, at - 1)];
      var back = hist[next.id] || { past: [], future: [] };
      store().setState({
        tracks: next.tracks || freshTracks(), clips: living(next), markers: next.markers || [],
        selectedClipId: null, selectedTrackId: null, playhead: 0, isPlaying: false,
        past: back.past, future: back.future
      });
    } else {
      writeAll(all);
    }
    paint();
  }

  /* ==========================================================================
     THE STRIP
     ========================================================================== */
  function css() {
    if (document.getElementById('nc-tl-css')) return;
    var s = document.createElement('style');
    s.id = 'nc-tl-css';
    s.textContent = [
      '.nc-tl-bar{display:flex;align-items:center;gap:6px;padding:6px 10px;flex:0 0 auto;',
      '  border-bottom:1px solid color-mix(in srgb,currentColor 10%,transparent);',
      '  overflow-x:auto;scrollbar-width:none}',
      '.nc-tl-bar::-webkit-scrollbar{display:none}',
      '.nc-tl-tab{display:inline-flex;align-items:center;gap:7px;flex:0 0 auto;cursor:pointer;',
      '  padding:5px 10px;border-radius:9px;font:600 12px system-ui,sans-serif;color:inherit;',
      '  opacity:.62;background:transparent;',
      '  border:1px solid color-mix(in srgb,currentColor 14%,transparent)}',
      '.nc-tl-tab:hover{opacity:.95;background:color-mix(in srgb,currentColor 8%,transparent)}',
      '.nc-tl-tab.on{opacity:1;background:color-mix(in srgb,currentColor 12%,transparent);',
      '  border-color:#38bdf8aa;box-shadow:0 0 0 1px #38bdf855}',
      '.nc-tl-count{font-size:10px;opacity:.6;font-variant-numeric:tabular-nums}',
      '.nc-tl-x{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;',
      '  border-radius:5px;border:0;background:transparent;color:inherit;opacity:.55;',
      '  font:700 13px/1 system-ui,sans-serif;cursor:pointer;padding:0}',
      '.nc-tl-x:hover{opacity:1;background:color-mix(in srgb,#fb7185 30%,transparent)}',
      '.nc-tl-add{flex:0 0 auto;cursor:pointer;padding:5px 11px;border-radius:9px;',
      '  font:700 12px system-ui,sans-serif;color:inherit;opacity:.72;background:transparent;',
      '  border:1px dashed color-mix(in srgb,currentColor 26%,transparent)}',
      '.nc-tl-add:hover{opacity:1;border-style:solid;background:color-mix(in srgb,currentColor 9%,transparent)}',
      '.nc-tl-hint{margin-left:auto;flex:0 0 auto;font:600 10px system-ui,sans-serif;opacity:.75;',
      '  white-space:nowrap;padding-left:10px}'
    ].join('');
    document.head.appendChild(s);
  }

  /* The panel the lanes live in. Found through the Snap button because that is
     the one control in there with a stable, readable name. */
  function panel() {
    var snap = null;
    var all = document.querySelectorAll('button');
    for (var i = 0; i < all.length; i++) {
      if (/^snap$/i.test((window.ncEn ? window.ncEn(all[i]) : (all[i].textContent || '')).trim())) { snap = all[i]; break; }
    }
    if (!snap) return null;
    var bar = snap.parentElement;
    var root = bar && bar.parentElement;
    if (!root || !/flex-col/.test(root.className || '')) return null;
    return root;
  }

  function paint() {
    var host = panel();
    if (!host || !store()) return;
    css();
    var b = book();

    var el = document.getElementById(BAR);
    if (!el) {
      el = document.createElement('div');
      el.id = BAR;
      el.className = 'nc-tl-bar';
    }
    if (el.parentElement !== host || host.firstChild !== el) {
      host.insertBefore(el, host.firstChild);
    }

    var html = '';
    for (var i = 0; i < b.list.length; i++) {
      var t = b.list[i];
      var on = t.id === b.active;
      var n = on ? (store().getState().clips || []).length : (t.clips || []).length;
      html += '<span class="nc-tl-tab' + (on ? ' on' : '') + '" data-tl="' + t.id + '" role="button" tabindex="0" aria-pressed="' + on + '" ' +
              'title="' + esc(t.name) + (on ? ' — double-click to rename' : '') + '">' +
                esc(t.name) +
                '<span class="nc-tl-count">' + n + '</span>' +
                (on && b.list.length > 1
                  ? '<button type="button" class="nc-tl-x" data-del="' + t.id + '" ' +
                    'aria-label="Delete this timeline">&times;</button>' : '') +
              '</span>';
    }
    html += '<button type="button" class="nc-tl-add" id="nc-tl-add">+ Timeline</button>';
    html += '<span class="nc-tl-hint">same media, separate cut</span>';
    el.innerHTML = html;

    el.querySelectorAll('[data-tl]').forEach(function (tab) {
      tab.addEventListener('click', function (e) {
        if (e.target && e.target.getAttribute && e.target.getAttribute('data-del')) return;
        switchTo(tab.getAttribute('data-tl'));
      });
      /* Enter or Space opens it; on the one that is open, Enter renames it. */
      tab.addEventListener('keydown', function (e) {
        if (e.target !== tab || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault(); e.stopPropagation();
        var id = tab.getAttribute('data-tl');
        if (tab.classList.contains('on')) { if (e.key === 'Enter') rename(id); } else switchTo(id);
        var again = document.querySelector('.nc-tl-tab[data-tl="' + id + '"]'); if (again) again.focus();
      });
      tab.addEventListener('dblclick', function () { rename(tab.getAttribute('data-tl')); });
    });
    el.querySelectorAll('[data-del]').forEach(function (x) {
      x.addEventListener('click', function (e) {
        e.stopPropagation();
        remove(x.getAttribute('data-del'));
      });
    });
    var add = document.getElementById('nc-tl-add');
    if (add) add.addEventListener('click', create);
  }

  function esc(s) { return window.ncEscape(s); }

  /* ==========================================================================
     BOOT
     ========================================================================== */
  /* WHO IS THE TRUTH ON BOOT, AND WHY IT IS THIS FILE

     The first version stashed the live store into the active timeline as soon
     as the store existed. That is several seconds before the project finishes
     restoring from IndexedDB, so what it stashed was the empty state the
     editor starts with — and both timelines came back from a reload with
     nothing on them. It saved over the work with a blank page.

     So the order is the other way round. nc_timelines is written every two
     seconds and again on pagehide; the editor's own autosave runs every
     eight. This copy is therefore never staler than the project's, and on
     boot it is applied to the store rather than read from it.

     With one exception, for the first run on a project that already existed
     before timelines did: if this file has nothing and the restore brought
     something back, the restore is obviously right, and it is adopted as
     Timeline 1 instead of being wiped. */
  var ready = false, lastProj = proj();

  function same(a, b) { try { return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } }
  function settle() {
    var b = book(), act = null, others = {};
    for (var i = 0; i < b.list.length; i++) if (b.list[i].id === b.active) act = b.list[i];
    if (!act) { ready = true; paint(); return; }

    var st = store().getState();
    var mine = (act.clips || []).length, live = (st.clips || []).length;

    /* AN EMPTY TIMELINE IS EMPTY. The clips the project brought back are
       adopted when nothing here says otherwise. With a second, empty timeline
       open they can be the FIRST one's, from a save made just before it was
       added: those belong to that tab, and this one stays as it is. */
    b.list.forEach(function (t) { if (t !== act) (t.clips || []).forEach(function (c) { others[c.id] = 1; }); });
    var theirs = b.list.length > 1 && live > 0 && st.clips.every(function (c) { return others[c.id]; });
    if (mine === 0 && live > 0 && !theirs) {
      saveActive();                      /* adopt what the project restored */
    } else if (mine > 0 || theirs) {
      var tracks = act.tracks && act.tracks.length ? act.tracks : st.tracks, clips = living({ clips: act.clips, tracks: tracks }), marks = act.markers || [];
      if (!same([tracks, clips, marks], [st.tracks, st.clips, st.markers])) store().setState({
        tracks: tracks,
        clips: clips,
        markers: marks,
        selectedClipId: null,
        selectedTrackId: null
      });
    }
    ready = true;
    paint();
  }

  var tries = 0;
  (function wait() {
    setTimeout(function () {
      if (!store()) { if (++tries < 60) wait(); return; }
      paint();                           /* the strip can show immediately */
      listen();
      /* Once the project has been read, however long that takes, so this is
         deciding against a finished state rather than a half-loaded one. The
         projects layer says so itself (opened, below); this is for a project
         that was in before this file was. */
      (function when() { if (ready) return; if (reading()) { setTimeout(when, 200); return; } settle(); })();
    }, 150);
  })();

  /* A project has just been opened, or a new one started. */
  function opened() { if (!store()) return; lastProj = proj(); settle(); }

  /* A FILE BELONGS TO EVERY TIMELINE. Removing one from the library took its
     clips off the timeline on the screen and left the ones on the others, black
     and silent, with the file deleted. Now it says what uses it, asks, and takes
     them all; Undo brings the file back, and the clips on the others with it. */
  var taken = {};           /* asset id -> [{ tl, clips }], memory only */
  function wrapRemove() {
    var st = store().getState(), orig = st.removeAsset;
    if (typeof orig !== 'function' || orig.__ncTl) return;
    var fn = function (id) {
      var all = readAll(), p = proj(); migrate(all, p);
      var b = all[p], s = store().getState(), here = (s.clips || []).filter(function (c) { return c.assetId === id; }).length, more = 0, on = [], out = [];
      if (b) b.list.forEach(function (t) {
        if (t.id === b.active) return;
        var mine = (t.clips || []).filter(function (c) { return c.assetId === id; });
        if (!mine.length) return;
        more += mine.length; on.push(t.name); out.push({ tl: t.id, clips: mine });
        t.clips = t.clips.filter(function (c) { return c.assetId !== id; });
      });
      if (here || more) {
        var a = (s.assets || []).filter(function (x) { return x.id === id; })[0], n = here + more, name = '"' + String((a && a.name) || '').slice(0, 60) + '"', where = on.join(', '), indo = false;
        try { indo = localStorage.getItem('nc_lang') === 'id'; } catch (e) {}
        if (!window.confirm(indo
          ? name + ' dipakai oleh ' + n + ' klip' + (where ? ', juga di ' + where : '') + '. Hapus file ini beserta klipnya?'
          : name + ' is used by ' + n + ' clip' + (n > 1 ? 's' : '') + (where ? ', also on ' + where : '') + '. Remove the file and ' + (n > 1 ? 'those clips?' : 'that clip?'))) return;
      }
      if (out.length) { taken[id] = out; writeAll(all); }
      return orig.apply(this, arguments);
    };
    fn.__ncTl = true; if (orig.__ncCore) fn.__ncCore = true;
    store().setState({ removeAsset: fn });
  }
  function giveBack(id) {
    var out = taken[id]; if (!out) return;
    delete taken[id];
    var all = readAll(), b = all[proj()], live = null;
    if (!b) return;
    out.forEach(function (o) {
      b.list.forEach(function (t) {
        if (t.id !== o.tl) return;
        if (t.id === b.active) live = o.clips; else t.clips = (t.clips || []).concat(o.clips);
      });
    });
    writeAll(all);
    if (live) store().setState({ clips: store().getState().clips.concat(live) });
  }
  function listen() {
    wrapRemove();
    store().subscribe(function (s, p) {
      if (!p) return;
      if (s.assets !== p.assets) for (var id in taken) if (s.assets.some(function (a) { return a.id === id; })) giveBack(id);
      if (s.clips !== p.clips && s.clips.length !== p.clips.length) {
        var n = document.querySelector('.nc-tl-tab.on .nc-tl-count');
        if (n) n.textContent = s.clips.length;
      }
    });
  }

  /* React re-renders the panel and takes the strip with it. */
  try {
    new MutationObserver(function () {
      if (!document.getElementById(BAR) && panel()) paint();
    }).observe(document.body, { childList: true, subtree: true });
  } catch (e) {}

  /* A safety net for the active timeline's contents, and it keeps the clip
     counts on the other tabs honest. Five seconds, which is under the
     editor's own eight-second autosave so the two never disagree for long. */
  setInterval(function () {
    if (!store()) return;
    var now = proj();
    if (now !== lastProj) {
      if (reading()) return;
      /* A different project is open — its timelines, not the last one's. */
      lastProj = now;
      paint();
      return;
    }
    if (ready && !reading()) saveActive();          /* never before settle() has decided */
  }, 2000);
  window.addEventListener('pagehide', function () {
    try { if (ready) saveActive(); } catch (e) {}
  });

  window.NC_TIMELINES = { opened: opened, switchTo: switchTo, create: create, rename: rename,
                          remove: remove, list: function () { return book().list; } };
})();
