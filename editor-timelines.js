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
 * The projects layer (editor.html) keeps the list and saves it with the
 * project: window.__ncLines() reads it, __ncLines(next) replaces it. The open
 * timeline has only its id and name there, because its lanes and clips are the
 * ones on the screen. This file used to keep them all under a key of its own,
 * nc_timelines, which stayed on one device and was put over the project when
 * it opened, also when the project was the newer one. That key is only read
 * now, for projects saved before.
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

  var BAR = 'nc-tl-bar';

  function store() { return window.__ncStore; }
  /* the project this tab has open: storage names the last one opened in any tab */
  function proj() { return (window.__ncProjectId && window.__ncProjectId()) || 'default'; }
  function uid() { return 'tl' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function book() { return window.__ncLines(); }
  /* A new list, never a change in place: see __ncLines. */
  function put(list, active) { window.__ncLines({ active: active, list: list.map(function (t) { return t.id === active ? { id: t.id, name: t.name } : t; }) }); }
  function entry(b, id) { for (var i = 0; i < b.list.length; i++) if (b.list[i].id === id) return b.list[i]; return null; }
  /* The list with the open timeline's contents filled in. */
  function whole(b) {
    return b.list.map(function (t) { if (t.id !== b.active) return t; var now = capture(); now.id = t.id; now.name = t.name; return now; });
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

  /* The project is still being read: the screen is empty and is not its timeline. */
  function reading() { try { return typeof window.__ncLoading === 'function' && window.__ncLoading(); } catch (e) { return false; } }
  /* Without the clips whose file this browser no longer has: the project keeps
     those until the file is added again (editor.html). */
  function living(t) {
    var clips = t.clips || [];
    return typeof window.__ncLiveClips === 'function' ? window.__ncLiveClips(clips, t.tracks || []) : clips;
  }

  /* Puts timeline `t` on the screen. */
  function show(t) {
    var back = hist[t.id] || { past: [], future: [] };
    store().setState({
      tracks: t.tracks && t.tracks.length ? t.tracks : freshTracks(),
      clips: living(t),
      markers: t.markers || [],
      selectedClipId: null,
      selectedTrackId: null,
      playhead: 0,
      isPlaying: false,
      past: back.past,
      future: back.future
    });
    window.__ncKeep();
    paint();
  }

  function switchTo(id) {
    if (reading()) return;
    var b = book(), target = entry(b, id);
    if (!target || id === b.active) return;
    if (!window.__ncKeep()) { stay(); return false; }

    var st = store().getState();
    b = book();
    /* the outgoing one, contents and undo stack both */
    hist[b.active] = { past: st.past || [], future: st.future || [] };
    put(whole(b), id);
    show(target);
  }

  function create() {
    if (reading()) return;
    if (!window.__ncKeep()) { stay(); return; }
    var b = book(), st = store().getState();
    var made = { id: uid(), name: 'Timeline ' + (b.list.reduce(function (n, x) { var m = /^Timeline (\d+)$/.exec(x.name || ''); return m ? Math.max(n, +m[1]) : n; }, Math.min(1, b.list.length)) + 1), tracks: freshTracks(), clips: [], markers: [] };
    hist[b.active] = { past: st.past || [], future: st.future || [] };
    put(whole(b).concat(made), made.id);
    show(made);
  }

  function rename(id) {
    var t = entry(book(), id);
    if (!t) return;
    var name = window.prompt('Name this timeline', t.name);
    if (name == null) return;
    name = String(name).trim().slice(0, 40);
    if (!name) return;
    var b = book();
    put(b.list.map(function (x) { return x.id === id ? Object.assign({}, x, { name: name }) : x; }), b.active);
    window.__ncKeep();
    paint();
  }

  function remove(id) {
    if (reading()) return;
    var b = book(), t = entry(b, id), on = b.active === id;
    if (!t || b.list.length < 2) return;      /* never the last one */
    var many = ((on ? store().getState().clips : t.clips) || []).length;
    var msg = 'Delete "' + t.name + '"?' +
      (many ? ' It has ' + many + ' clip' + (many > 1 ? 's' : '') + ' on it.' : '') +
      ' Your uploaded media is not touched.';
    if (!window.confirm(msg)) return;

    var at = b.list.indexOf(t), rest = b.list.filter(function (x) { return x !== t; });
    delete hist[id];
    if (on) {
      var next = rest[Math.max(0, at - 1)];
      put(rest, next.id);
      show(next);
    } else {
      put(rest, b.active);
      window.__ncKeep();
      paint();
    }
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
  var lastProj = proj();

  var tries = 0;
  (function wait() {
    setTimeout(function () {
      if (!store()) { if (++tries < 60) wait(); return; }
      paint();                           /* the strip can show immediately */
      listen();
    }, 150);
  })();

  /* A project has just been opened, or a new one started. */
  function opened() { if (!store()) return; lastProj = proj(); paint(); }

  /* A FILE BELONGS TO EVERY TIMELINE. Removing one from the library took its
     clips off the timeline on the screen and left the ones on the others, black
     and silent, with the file deleted. Now it says what uses it, asks, and takes
     them all; Undo brings the file back, and the clips on the others with it. */
  var taken = {};           /* asset id -> [{ tl, clips }], memory only */
  function wrapRemove() {
    var st = store().getState(), orig = st.removeAsset;
    if (typeof orig !== 'function' || orig.__ncTl) return;
    var fn = function (id) {
      var b = book(), s = store().getState(), here = (s.clips || []).filter(function (c) { return c.assetId === id; }).length, more = 0, on = [], out = [];
      var left = b.list.map(function (t) {
        if (t.id === b.active) return t;
        var mine = (t.clips || []).filter(function (c) { return c.assetId === id; });
        if (!mine.length) return t;
        more += mine.length; on.push(t.name); out.push({ tl: t.id, clips: mine });
        return Object.assign({}, t, { clips: t.clips.filter(function (c) { return c.assetId !== id; }) });
      });
      if (here || more) {
        var a = (s.assets || []).filter(function (x) { return x.id === id; })[0], n = here + more, name = '"' + String((a && a.name) || '').slice(0, 60) + '"', where = on.join(', '), indo = false;
        try { indo = localStorage.getItem('nc_lang') === 'id'; } catch (e) {}
        if (!window.confirm(indo
          ? name + ' dipakai oleh ' + n + ' klip' + (where ? ', juga di ' + where : '') + '. Hapus file ini beserta klipnya?'
          : name + ' is used by ' + n + ' clip' + (n > 1 ? 's' : '') + (where ? ', also on ' + where : '') + '. Remove the file and ' + (n > 1 ? 'those clips?' : 'that clip?'))) return;
      }
      if (out.length) { taken[id] = out; put(left, b.active); }
      return orig.apply(this, arguments);
    };
    fn.__ncTl = true; if (orig.__ncCore) fn.__ncCore = true;
    store().setState({ removeAsset: fn });
  }
  function giveBack(id) {
    var out = taken[id]; if (!out) return;
    delete taken[id];
    var b = book(), live = null, list = b.list;
    out.forEach(function (o) {
      if (o.tl === b.active) { live = o.clips; return; }
      list = list.map(function (t) { return t.id === o.tl ? Object.assign({}, t, { clips: (t.clips || []).concat(o.clips) }) : t; });
    });
    put(list, b.active);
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

  /* A different project on this tab (a second tab's copy, one just deleted). */
  setInterval(function () { if (store() && proj() !== lastProj) opened(); }, 2000);

  window.NC_TIMELINES = { opened: opened, switchTo: switchTo, create: create, rename: rename,
                          remove: remove, list: function () { return whole(book()); } };
})();
