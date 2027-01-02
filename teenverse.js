/* ============================================================================
   TEENVERSE — the uploaded design's frontend, on NovaClip's own machinery
   ============================================================================
   The upload is a React app with a mock data file: invented users, invented
   clubs, an invented conversation. For a prototype that is exactly right — it
   is showing you a shape.

   This is that shape with real things behind it:

     tab            what it actually does
     -------------  -------------------------------------------------------
     Feed           posts from the leaderboard worker's /feed and /post,
                    which is the same store community.html already used
     Clubs          /groups, /groups/create, /groups/join — real groups with
                    real membership
     Showcase       your own posts marked as showcase, plus what others have
                    shared. No stock photography.
     Study Lounge   the wall-clock pomodoro, the goal list and the synthesised
                    sound from study.html, in this design's clothes
     Advice & Vibes posts in the advice channel, with the safety modal one tap
                    away on every screen
     Gifts          NovaCoins, what they unlock — and the MODERATOR TOOLS

   WHERE IT DEPARTS FROM THE UPLOAD

   The Gifts tab is not in the upload at all. It is NovaClip's, it was in
   socials.html before this, and taking it away to be faithful to a design
   would have removed something that works. It is built in the same language.

   The mock data is gone. Where there is nothing yet, the page says so. A feed
   of invented teenagers saying invented things to each other is the one thing
   a community page must not ship with, because the first real user posts into
   a crowd that is not there.

   THE SIGNATURE THE FIRST ATTEMPT MISSED

   Skew. Every active pill, every primary button, every badge is skewed a few
   degrees with its label counter-skewed so the text stays upright. It is in
   theme-teenverse.css as .tv-skew4/5/6/10 and it is most of why the design
   reads the way it does.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.getElementById('tvApp');
  if (!root) return;

  var $ = function (id) { return document.getElementById(id); };
  /* THE PICTURE NEXT TO A NAME, WHEN NOBODY CHOSE ONE. It was a unicorn,
     written in two places. It is a game controller now, named once. Posts
     saved while the unicorn was the default carry it in their own record,
     and nobody picked it — there has never been a chooser — so those show
     the new default too rather than leaving old posts looking different
     from new ones by the same person. */
  var DEFAULT_AVATAR = '🎮', OLD_DEFAULT_AVATAR = '🦄';
  function avatarOf(p) {
    var a = p && p.avatar;
    return !a ? '👤' : a === OLD_DEFAULT_AVATAR ? DEFAULT_AVATAR : a;
  }

  /* ---- icons ------------------------------------------------------------ */
  var S = function (d) {
    return "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' " +
           "stroke-linecap='round' stroke-linejoin='round'>" + d + '</svg>';
  };
  var I = {
    spark:  S("<path d='M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3z'/>"),
    compass:S("<circle cx='12' cy='12' r='10'/><path d='M16.2 7.8l-2.9 6.5-6.5 2.9 2.9-6.5 6.5-2.9z'/>"),
    users:  S("<path d='M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2'/><circle cx='9' cy='7' r='4'/><path d='M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75'/>"),
    palette:S("<circle cx='13.5' cy='6.5' r='.5'/><circle cx='17.5' cy='10.5' r='.5'/><circle cx='8.5' cy='7.5' r='.5'/><circle cx='6.5' cy='12.5' r='.5'/><path d='M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1-.3-.3-.4-.6-.4-1 0-.8.7-1.5 1.5-1.5H16c3.3 0 6-2.7 6-6 0-4.9-4.5-9-10-9z'/>"),
    head:   S("<path d='M3 18v-6a9 9 0 0118 0v6'/><path d='M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z'/>"),
    heart:  S("<path d='M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0016.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 002 8.5c0 2.3 1.5 4 3 5.5l7 7 7-7z'/>"),
    gift:   S("<path d='M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z'/><path d='M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z'/>"),
    shield: S("<path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'/><path d='M9 12l2 2 4-4'/>"),
    plus:   S("<path d='M12 5v14M5 12h14'/>"),
    bell:   S("<path d='M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9'/><path d='M13.7 21a2 2 0 01-3.4 0'/>"),
    search: S("<circle cx='11' cy='11' r='8'/><path d='M21 21l-4.3-4.3'/>"),
    x:      S("<path d='M18 6L6 18M6 6l12 12'/>"),
    award:  S("<circle cx='12' cy='8' r='6'/><path d='M15.5 13.5L17 22l-5-3-5 3 1.5-8.5'/>"),
    flame:  S("<path d='M12 2s4 4 4 8a4 4 0 01-8 0c0-1.5.5-2.5 1-3 0 2 1 3 2 3s1-2 1-4c0-2-1-3-1-4z'/><path d='M5 14a7 7 0 1014 0c0-3-2-5-4-7 1 4-1 6-3 6s-2-2-2-4c-3 2-5 4-5 5z'/>"),
    clock:  S("<circle cx='12' cy='12' r='10'/><path d='M12 6v6l4 2'/>"),
    msg:    S("<path d='M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z'/>"),
    flag:   S("<path d='M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z'/><path d='M4 22v-7'/>"),
    check:  S("<circle cx='12' cy='12' r='10'/><path d='M8 12l3 3 5-6'/>"),
    warn:   S("<path d='M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z'/><path d='M12 9v4M12 17h.01'/>"),
    eyeoff: S("<path d='M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19'/><path d='M1 1l22 22M14.12 14.12a3 3 0 11-4.24-4.24'/>"),
    eye:    S("<path d='M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z'/><circle cx='12' cy='12' r='3'/>"),
    gavel:  S("<path d='M14 13l-7.8 7.8a2 2 0 01-2.8-2.8L11.2 10'/><path d='M9 8l7 7M13 4l7 7M11 6l2-2 7 7-2 2z'/>"),
    play:   S("<path d='M5 3l14 9-14 9V3z'/>"),
    pause:  S("<path d='M6 4h4v16H6zM14 4h4v16h-4z'/>"),
    reset:  S("<path d='M3 2v6h6'/><path d='M3.5 13a9 9 0 102.6-6.4L3 9'/>")
  };

  /* ---- tabs -------------------------------------------------------------- */
  var TABS = [
    { id: 'feed',     label: 'Feed',           icon: I.compass },
    { id: 'clubs',    label: 'Clubs',          icon: I.users },
    { id: 'showcase', label: 'Showcase',       icon: I.palette },
    { id: 'study',    label: 'Study Lounge',   icon: I.head },
    { id: 'advice',   label: 'Advice & Vibes', icon: I.heart },
    { id: 'gifts',    label: 'Gifts',          icon: I.gift }
  ];

  var CHANNELS = [
    { id: 'all',      label: 'All Channels',     emoji: '✨' },
    { id: 'creative', label: 'Arts & Creative',  emoji: '🎨' },
    { id: 'study',    label: 'Study & Academics',emoji: '📚' },
    { id: 'tech',     label: 'Tech & Game Dev',  emoji: '💻' },
    { id: 'music',    label: 'Music & Audio',    emoji: '🎵' },
    { id: 'advice',   label: 'Peer Advice',      emoji: '💬' },
    { id: 'wellness', label: 'Wellness & Eco',   emoji: '🌿' },
    { id: 'general',  label: 'Hangout Lounge',   emoji: '☕' }
  ];

  var EMOJI = ['🔥', '💜', '💡', '🚀', '👏', '💯'];

  var S_ = {
    tab: 'feed', channel: 'all', sort: 'hot', q: '',
    posts: [], clubs: [], hidden: [], mod: null, notifs: []
  };

  /* ---- helpers ----------------------------------------------------------- */
  function esc(t) { return window.ncEscape(t); }
  /* What a person wrote is not one of our labels: "Rain" stays Rain in every language. */
  function own(t) { return "<span translate='no'>" + esc(t) + '</span>'; }
  function ls(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function server() { try { return typeof ncServer === 'function' ? ncServer() : ''; } catch (e) { return ''; } }
  function myKey() { try { return localStorage.getItem('nc_key') || ''; } catch (e) { return ''; } }
  function myCode() { try { return localStorage.getItem('nc_code') || ''; } catch (e) { return ''; } }
  function myName() { try { return localStorage.getItem('nc_name') || ''; } catch (e) { return ''; } }
  function myPts() { try { return parseInt(localStorage.getItem('nc_points') || '0', 10); } catch (e) { return 0; } }
  function ago(ms) {
    if (!ms) return '';
    var d = Date.now() - ms;
    if (d < 60000) return 'just now';
    if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
    if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
    return Math.floor(d / 86400000) + 'd ago';
  }
  function api(path, body) {
    var s = server();
    /* Every call that says who is asking says both halves of it. */
    if (body && !body.code) body = Object.assign({ code: myCode() }, body);
    if (!s) return Promise.reject(new Error('no server'));
    var opts = body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' };
    return fetch(s.replace(/\/$/, '') + path, opts).then(function (r) { return r.json(); });
  }

  /* ---- toasts ------------------------------------------------------------ */
  function toast(msg, kind, link) {
    var wrap = $('tvToasts');
    if (!wrap) return;
    kind = kind || 'info';
    var el = document.createElement('div');
    el.className = 'tv-toast ' + kind;
    el.innerHTML = (kind === 'success' ? I.check : kind === 'error' ? I.warn : I.spark) +
                   '<span>' + esc(msg) + '</span>' + (link || '');
    wrap.appendChild(el);
    setTimeout(function () { el.remove(); }, link ? 12000 : 4200);
  }
  /* Somebody new gets an account at the first thing that needs one, as on the Community
     page. They wrote a whole post here and were told "sign in first". `go` runs with the
     account there; `no` when there is none, with what was typed still in its box. */
  function account(go, no) {
    if (!window.ncNeedAccount) return go();
    var had = myCode();
    Promise.resolve().then(ncNeedAccount).then(function () {
      ACC = myCode();
      /* The server lets nobody write whose age it does not know. nova.js tells it, but a
         moment later than the post of somebody whose account is one second old. */
      var age = ls('nc_user_age', 0);
      return had || !age ? true : api('/account/age', { key: myKey(), code: myCode(), age: age }).then(function () { return true; }, function () { return true; });
    }).then(null, function (e) {
      if (no) no();
      toast(String((e && e.message) || '') || L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error',
        " <a href='profile.html' style='color:inherit;text-decoration:underline;white-space:nowrap'>" + L('Open Profile', 'Buka Profil') + '</a>');
      return false;
    }).then(function (ok) { if (ok) go(); });
  }

  /* ======================================================================
     NAVBAR
     ====================================================================== */
  function navbar() {
    var name = myName() || 'You';
    return (
      "<header class='tv-nav'><div class='tv-nav-in'>" +
        "<div class='tv-nav-row'>" +
          "<button class='tv-brand' id='tvBrand' type='button' aria-label='Community: back to the feed'>" +
            "<span class='sq'>" + I.spark + '</span>' +
            '<span><span class="nm"><span translate="no">Teen<em>Verse</em></span>' +
              "<span class='tag tv-skew10'><span>Community</span></span></span>" +
              "<span class='sub'>CONNECT • CREATE • GROW</span></span>" +
          '</button>' +

          "<div class='tv-search'>" + I.search +
            "<input id='tvQ' type='text' placeholder='Search topics, #tags, clubs, projects…'>" +
            "<button class='x' id='tvQX' type='button' hidden aria-label='Clear'>" + I.x + '</button>' +
          '</div>' +

          "<nav class='tv-links' id='tvLinks' role='tablist'></nav>" +

          "<div class='tv-nav-acts'>" +
            "<button class='tv-btn tv-btn-mag tv-btn-sm tv-skew6' id='tvCreate' type='button'>" +
              '<span>' + I.plus + '</span><span>Create</span></button>' +
            "<div style='position:relative'>" +
              "<button class='tv-iconbtn' id='tvBell' type='button' aria-label='Notifications'>" +
                I.bell + "<span class='pip' id='tvPip' hidden></span></button>" +
              "<div class='tv-drop' id='tvNotifs' hidden></div>" +
            '</div>' +
            "<button class='tv-iconbtn' id='tvSafe' type='button' aria-label='Safety and help' " +
              "style='color:var(--tv-cyan)'>" + I.shield + '</button>' +
            "<button class='tv-pill' id='tvProfile' type='button'>" +
              "<span class='av'>" + DEFAULT_AVATAR + "</span>" +
              "<span class='who'><b>" + esc(name) + '</b>' +
              '<span>' + I.award + '<span>' + myPts() + ' XP</span></span></span></button>' +
            "<button class='tv-iconbtn tv-burger' id='tvBurger' type='button' aria-label='Menu'>" +
              I.compass + '</button>' +
          '</div>' +
        '</div>' +

        "<div class='tv-msearch'><div class='tv-search' style='max-width:none;display:block'>" +
          I.search + "<input id='tvQ2' type='text' placeholder='Search topics, clubs, tags…'>" +
        '</div></div>' +

        "<div class='tv-mobile' id='tvMobile' hidden></div>" +
      '</div></header>'
    );
  }

  function paintLinks() {
    var nav = $('tvLinks'), mob = $('tvMobile');
    if (!nav) return;
    nav.innerHTML = TABS.map(function (t) {
      /* title, because between 1024 and 1500 the rail leaves no room for the
         labels and these become icons only. */
      return "<button class='tv-link' role='tab' id='tvlink-" + t.id + "' type='button' " +
             "title='" + t.label + "' aria-label='" + t.label + "' " +
             "aria-selected='" + (S_.tab === t.id) + "'>" + t.icon + '<span>' + t.label + '</span></button>';
    }).join('');
    mob.innerHTML = TABS.map(function (t) {
      return "<button type='button' data-m='" + t.id + "' aria-selected='" + (S_.tab === t.id) + "'>" +
             t.icon + '<span>' + t.label + '</span></button>';
    }).join('') +
      "<button type='button' data-safe='1' style='color:var(--tv-cyan)'>" + I.shield +
      '<span>Safe Harbor &amp; Resources</span></button>';

    TABS.forEach(function (t) {
      var b = $('tvlink-' + t.id);
      if (b) b.onclick = function () { go(t.id); };
    });
    [].forEach.call(mob.querySelectorAll('[data-m]'), function (b) {
      b.onclick = function () { go(b.getAttribute('data-m')); mob.hidden = true; };
    });
    var sf = mob.querySelector('[data-safe]');
    if (sf) sf.onclick = function () { mob.hidden = true; openSafety(); };
  }

  /* THE BELL RINGS FOR REPLIES UNDER YOUR OWN POSTS. They are in the feed that is already
     loaded, so it costs nothing to know; what was looked at last is kept with the account. */
  function news() {
    var out = [];
    S_.posts.forEach(function (p) {
      if (p.mine) (p.replies || []).forEach(function (r) { if (!r.mine) out.push({ id: p.id, name: r.name, text: r.text, at: r.at || 0, on: p.title || p.text || '' }); });
    });
    return out.sort(function (a, b) { return b.at - a.at; }).slice(0, 20);
  }
  function paintBell() {
    var last = ls('nc_tv_seen', 0), pip = $('tvPip');
    if (pip) pip.hidden = !news().some(function (n) { return n.at > last; });
  }
  function openBell(d) {
    var list = news(), last = ls('nc_tv_seen', 0);
    d.innerHTML = "<div class='hd'><b>" + I.bell + 'Notifications</b></div>' +
      "<div class='list'>" + (list.length ? list.map(function (n) {
        return "<button type='button' class='row" + (n.at > last ? ' unread' : '') + "' data-news='" + esc(n.id) + "'><span class='w'>" +
          '<b><span translate="no">' + esc(n.name || L('Someone', 'Seseorang')) + '</span> <span>' + L('replied to your post', 'membalas postinganmu') + '</span></b>' +
          '<p translate="no">' + esc(String(n.text || '').slice(0, 120)) + '</p><time>' + ago(n.at) + '</time></span></button>';
      }).join('') : "<div class='none'>" + L('Nothing yet. This fills in when somebody replies to one of your posts.', 'Belum ada. Ini terisi saat ada yang membalas salah satu postinganmu.') + '</div>') + '</div>';
    [].forEach.call(d.querySelectorAll('[data-news]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-news');
        d.hidden = true;
        S_.open = S_.open || {}; S_.open[id] = true;
        S_.channel = 'all'; clearSearch(); go('feed');
        var el = document.querySelector("[data-p='" + id + "']");
        if (el) el.scrollIntoView({ block: 'start' });
        refocus("[data-rp='" + id + "']");
      };
    });
    if (list.length) set('nc_tv_seen', Math.max(last, list[0].at));
    $('tvPip').hidden = true;
  }
  function clearSearch() { S_.q = ''; showQ(); }
  function showQ() {
    ['tvQ', 'tvQ2'].forEach(function (id) { if ($(id)) $(id).value = S_.q; });
    if ($('tvQX')) $('tvQX').hidden = !S_.q;
  }

  /* ======================================================================
     FEED
     ====================================================================== */
  function channelBar() {
    return "<div class='tv-channels tv-noscroll'><div class='row'>" +
      CHANNELS.map(function (c) {
        var n = c.id === 'all' ? S_.posts.length
              : S_.posts.filter(function (p) { return (p.channel || 'general') === c.id; }).length;
        return "<button class='tv-ch' type='button' data-ch='" + c.id + "' " +
               "aria-selected='" + (S_.channel === c.id) + "'>" +
               '<span>' + c.emoji + '</span><span>' + c.label + "</span><span class='n'>" + n + '</span></button>';
      }).join('') + '</div></div>';
  }

  /* What is in the search box, on every tab with posts. "#hujan" is the tag and nothing else. */
  function fits(p) {
    var q = S_.q.toLowerCase(), tag = q.charAt(0) === '#';
    if (tag) q = q.slice(1);
    if (!q) return true;
    if (tag) return (p.tags || []).some(function (t) { return String(t).toLowerCase().indexOf(q) === 0; });
    return ((p.title || '') + ' ' + (p.text || '') + ' ' + (p.tags || []).join(' ') +
            ' ' + (p.name || '')).toLowerCase().indexOf(q) >= 0;
  }
  function visible() {
    var out = S_.posts.filter(function (p) { return S_.hidden.indexOf(String(p.id)) < 0; });
    if (S_.sort === 'saved') { var kept = ls('nc_tv_up', {}); out = out.filter(function (p) { return kept[p.id]; }); }
    if (S_.channel !== 'all') out = out.filter(function (p) { return (p.channel || 'general') === S_.channel; });
    out = out.filter(fits);
    /* "Hot" is what was talked about last, which is the same for everybody who looks. */
    function heat(p) { return S_.sort === 'hot' ? (p.replies || []).reduce(function (t, r) { return Math.max(t, r.at || 0); }, p.at || 0) : p.at || 0; }
    out.sort(function (a, b) { return heat(b) - heat(a); });
    return out;
  }

  /* REPLIES. A thread sits folded under its post and opens in place, so a
     page of forty posts is still forty posts until somebody asks to read
     one. What is typed is kept in S_.drafts, because every tap redraws the
     whole list and a half-written reply would otherwise vanish with it. */
  var REPLY_MAX = 300, REPLIES_MAX = 20;
  /* The reply words in the reader's language. Said here, next to where they
     are used, because part of them is made of a number ("Replies (3)",
     "212 left") and a list of fixed sentences cannot hold those. */
  function L(en, id) {
    try { return localStorage.getItem('nc_lang') === 'id' ? id : en; } catch (e) { return en; }
  }
  /* What to tell somebody when the server said no. `why` is usually the
     sentence; for the day's limit it is a one-word code and the sentence is
     in `detail`, and showing a child the word "day" on its own explains
     nothing. */
  function whyOf(r) {
    return (r && ((/\s/.test(r.why || '') && r.why) || r.detail || r.message || r.why || r.error)) || L('That did not go through.', 'Itu tidak terkirim.');
  }
  /* After the list is redrawn the button or box somebody was on is a new
     element, and the keyboard would otherwise be dropped at the top of the
     page. */
  function refocus(sel) {
    var el = sel && document.querySelector(sel);
    if (el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  }
  function left(n) { return L((REPLY_MAX - n) + ' left', 'sisa ' + (REPLY_MAX - n)); }
  function thread(p) {
    var list = p.replies || [], full = list.length >= REPLIES_MAX;
    var draft = (S_.drafts && S_.drafts[p.id]) || '';
    return (
      "<div class='tv-thread' data-th='" + esc(p.id) + "'>" +
        (list.length ? list.map(function (r) {
          return "<div class='tv-reply'><div class='rh'><b translate='no'>" + esc(r.name || L('Someone', 'Seseorang')) + '</b>' +
            (r.mine ? "<span class='tv-chip'>" + L('YOU', 'KAMU') + '</span>' : r.op ? "<span class='tv-chip'>" + L('WROTE THE POST', 'PENULIS POSTINGAN') + '</span>' : '') +
            "<span class='when'>" + ago(r.at) + '</span></div>' +
            "<p translate='no'>" + esc(r.text || '') + '</p>' +
            "<div class='ra'>" +
              (r.mine ? "<button type='button' data-rdel='" + esc(r.id) + "' data-in='" + esc(p.id) + "'>" + L('Delete', 'Hapus') + '</button>' : '') +
              "<button type='button' data-rflag='" + esc(r.id) + "' data-in='" + esc(p.id) + "'>" + L('Report', 'Laporkan') + '</button>' +
            '</div></div>';
        }).join('') : "<p class='none'>" + L('No replies yet. Say something kind or useful.', 'Belum ada balasan. Tulis sesuatu yang baik atau berguna.') + '</p>') +
        (full
          ? "<p class='none'>" + L('This post has ' + REPLIES_MAX + ' replies, which is as many as one post can hold. Start a new post to carry on.',
                                   'Postingan ini sudah punya ' + REPLIES_MAX + ' balasan, dan itu batasnya. Buat postingan baru untuk melanjutkan.') + '</p>'
          : "<div class='tv-replybox'>" +
              "<label class='tv-sr' for='tvR" + esc(p.id) + "'>" + L('Write a reply', 'Tulis balasan') + '</label>' +
              "<textarea translate='no' id='tvR" + esc(p.id) + "' rows='2' maxlength='" + REPLY_MAX + "' data-rt='" + esc(p.id) +
                "' placeholder='" + L('Write a reply', 'Tulis balasan') + "'>" + esc(draft) + '</textarea>' +
              "<div class='row'><span class='left' data-rc='" + esc(p.id) + "'>" + left(draft.length) + '</span>' +
              "<button class='tv-btn tv-btn-mag' type='button' data-rs='" + esc(p.id) + "'>" + L('Send reply', 'Kirim balasan') + '</button></div>' +
            '</div>') +
      '</div>'
    );
  }

  function postCard(p) {
    var mine = p.mine || (!server() && myName() && p.name === myName());
    var open = !!(S_.open && S_.open[p.id]), nReplies = (p.replies || []).length;
    var ups = ls('nc_tv_up', {});
    var up = !!ups[p.id];
    return (
      "<article class='tv-post" + (p.pinned ? ' pin' : '') + "' data-p='" + esc(p.id) + "'>" +
        (p.pinned ? "<div class='pinbar'><span>📌 PINNED</span>" +
                    "<span class='tv-chip mag'>FEATURED</span></div>" : '') +
        "<div class='body'>" +
          "<div class='top'><div class='who'>" +
            "<span class='av'>" + avatarOf(p) + '</span>' +
            "<div><div class='nm'><b translate='no'>" + esc(p.name || L('Someone', 'Seseorang')) + '</b>' +
              (mine ? "<span class='tv-chip'>YOU</span>" : '') + '</div>' +
              "<div class='meta'><span>" + ago(p.at) + '</span>' +
              (p.club ? "<span>•</span><span style='color:var(--tv-magenta);font-weight:700' translate='no'>" +
                        esc(p.club) + '</span>' : '') + '</div>' +
            '</div></div>' +
            "<span class='tv-chip grey'>" + esc(p.channel || 'general') + '</span>' +
          '</div>' +
          (p.title ? "<h3 translate='no'>" + esc(p.title) + '</h3>' : '') +
          "<p class='txt' translate='no'>" + esc(p.text || '') + '</p>' +
          ((p.tags || []).length
            ? "<div class='tags'>" + p.tags.map(function (t) {
                return "<button type='button' translate='no' data-tag='" + esc(t) + "'>#" + esc(t) + '</button>';
              }).join('') + '</div>'
            : '') +
          "<div class='bar'><div class='l'>" +
            /* THE HEART KEEPS A POST FOR YOU, and says so. It showed a number that was made up
               in this browser: nobody else ever saw it, the writer neither. Counting hearts for
               real would be a write to the store for each tap, and there are 1,000 a day for the
               whole site. An emoji goes into the reply box, where the writer does see it. */
            "<button class='tv-act" + (up ? ' on' : '') + "' type='button' data-up='" + esc(p.id) + "' aria-pressed='" + up + "'>" +
              I.heart + "<span class='c'>" + (up ? L('Saved', 'Tersimpan') : L('Save', 'Simpan')) + '</span></button>' +
            EMOJI.map(function (e) {
              return "<button class='tv-emoji' type='button' data-re='" + esc(p.id) + "' data-e='" + e + "' " +
                     "aria-label='" + L('Reply with ', 'Balas dengan ') + e + "'>" + e + '</button>';
            }).join('') +
          '</div>' +
          "<div class='r'>" +
          "<button class='tv-act" + (open ? ' on' : '') + "' type='button' data-rp='" + esc(p.id) + "' aria-expanded='" + open + "'>" +
            I.msg + '<span>' + (nReplies ? L('Replies (', 'Balasan (') + nReplies + ')' : L('Reply', 'Balas')) + '</span></button>' +
          /* What somebody put up they can take down, here too: it is the same post as on Community. */
          (p.mine ? "<button class='tv-act' type='button' data-pdel='" + esc(p.id) + "'>" + I.x + '<span>' + L('Delete', 'Hapus') + '</span></button>'
            : "<button class='tv-act' type='button' data-flag='" + esc(p.id) + "' title='Report'>" +
            I.flag + '<span>Report</span></button>') +
          '</div>' +
          '</div>' +
          (open ? thread(p) : '') +
        '</div>' +
      '</article>'
    );
  }

  /* An answer that did not come is not an empty community. */
  function failBar() {
    return !S_.fail ? '' : "<div class='tv-empty' role='status'><p>" + esc(S_.fail === true ? L('Could not load the posts.', 'Postingan tidak bisa dimuat.') : S_.fail) + '</p>' +
      "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-again='1'><span>" + L('Try again', 'Coba lagi') + '</span></button></div>';
  }
  function noneFound() {
    return "<div class='tv-empty'><h3>" + L('Nothing found', 'Tidak ada yang cocok') + "</h3><p>" + L('Nothing found for', 'Tidak ada hasil untuk') + " <b translate='no'>" + esc(S_.q) + '</b>.</p>' +
      "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-clear='1'><span>" + L('Clear the search', 'Hapus pencarian') + '</span></button></div>';
  }
  function viewFeed() {
    var name = myName() || 'creator';
    var list = visible();
    return (
      "<div class='tv-hero'><div class='g1'></div><div class='g2'></div><div class='in'>" +
        "<div class='kick'><span>" + I.spark + '</span><span>WELCOME, ' + esc(name.toUpperCase()) +
          ' • 100% TEEN SPACE</span></div>' +
        '<h1>Where youth passion meets <em>real art &amp; tech.</em></h1>' +
        '<p>Show your edits, code, art and music, join a focus room, swap advice that is actually ' +
        'useful, and find people working on the same thing you are.</p>' +
        "<div class='acts'>" +
          "<button class='tv-btn tv-btn-mag tv-skew6' id='tvHeroPost' type='button'>" +
            '<span>' + I.plus + '</span><span>Share something new</span></button>' +
          "<button class='tv-btn tv-btn-ghost tv-skew6' id='tvHeroStudy' type='button'>" +
            '<span style="color:var(--tv-cyan)">' + I.head + '</span><span>Join study lounge</span></button>' +
        '</div>' +
      '</div></div>' +

      channelBar() +

      "<div class='tv-grid'>" +
        "<div class='tv-feed'>" +
          "<div class='tv-sort' style='align-self:flex-start'>" +
            "<button type='button' data-sort='hot' aria-selected='" + (S_.sort === 'hot') + "'>" +
              I.flame + '<span>Hot</span></button>' +
            "<button type='button' data-sort='new' aria-selected='" + (S_.sort === 'new') + "'>" +
              I.clock + '<span>Newest</span></button>' +
            "<button type='button' data-sort='saved' aria-selected='" + (S_.sort === 'saved') + "'>" +
              I.heart + '<span>' + L('Saved', 'Tersimpan') + '</span></button>' +
          '</div>' +
          failBar() +
          (list.length
            ? list.map(postCard).join('')
            : S_.fail ? '' : server() && !S_.got ? "<div class='tv-empty'><p>" + L('Loading the posts…', 'Memuat postingan…') + '</p></div>'
            : S_.q ? noneFound()
            : S_.sort === 'saved' ? "<div class='tv-empty'><h3>" + L('Nothing saved yet', 'Belum ada yang disimpan') + '</h3><p>' +
                L('Press the heart under a post to keep it here. Only you see what you saved.', 'Tekan hati di bawah postingan untuk menyimpannya di sini. Hanya kamu yang melihat apa yang kamu simpan.') + '</p></div>'
            : "<div class='tv-empty'><h3>Nothing here yet</h3>" +
              '<p>' + (server()
                ? 'No posts in this channel. Be the first — that is genuinely how every one of ' +
                  'these starts.'
                : 'There is no community server set on this browser, so there is nobody to talk to ' +
                  'yet. Everything else on this page works without one.') + '</p>' +
              "<button class='tv-btn tv-btn-green tv-skew6' id='tvEmptyPost' type='button'>" +
              '<span>' + I.plus + '</span><span>Write the first one</span></button></div>') +
        '</div>' +

        "<div class='tv-side'>" +
          widgetClubs() + widgetStudy() + widgetVibe() + widgetTags() +
        '</div>' +
      '</div>'
    );
  }

  function people(c) { var n = c.members || 1; return L(n + (n === 1 ? ' member' : ' members'), n + ' anggota'); }
  function widgetClubs() {
    return "<div class='tv-widget'><div class='hd'>" + I.users + '<h3>Active clubs</h3></div>' +
      "<div class='in'>" + (S_.clubs.length
        ? S_.clubs.slice(0, 4).map(function (c) {
            return "<button type='button' data-club='" + esc(c.id || c.name) + "' " +
              "style='display:flex;gap:10px;align-items:center;width:100%;background:none;border:0;" +
              "cursor:pointer;padding:8px 0;text-align:left;color:inherit'>" +
              "<span style='font-size:22px;padding:4px;background:#000;border-radius:8px;" +
              "border:1px solid var(--tv-n800)'>" + (c.icon || '🎯') + '</span>' +
              "<span><b style='display:block;font-size:13px;color:var(--tv-ink)' translate='no'>" + esc(c.name) + '</b>' +
              "<span class='tv-mono'>" + people(c) + '</span></span></button>';
          }).join('')
        : "<p class='none'>No clubs yet. Start one from the Clubs tab.</p>") + '</div></div>';
  }
  function widgetStudy() {
    return "<div class='tv-widget'><div class='hd'>" + I.head + '<h3>Study lounge</h3></div>' +
      "<div class='in'><p style='font-size:13px;color:var(--tv-n300);line-height:1.6;margin:0 0 12px'>" +
      'Twenty-five minutes on, five off. The clock runs off the wall, so it stays right even when ' +
      'the tab is in the background.</p>' +
      "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-goto='study'>" +
      '<span>Open the lounge</span></button></div></div>';
  }
  function widgetVibe() {
    /* Rotates by the day rather than at random, so two people on the same day
       see the same one and it is something they can mention to each other. */
    var VIBES = [
      'Somebody out there is stuck on exactly the thing you worked out last week.',
      'A rough first version that exists beats a perfect one that does not.',
      'You are allowed to make things that are only for you.',
      'Comparing your behind-the-scenes to somebody else’s highlight reel is a rigged game.',
      'Asking for help early is a skill, not an admission.',
      'The people who got good at this were bad at it for longer than you think.',
      'Rest is part of the work, not a break from it.'
    ];
    var day = Math.floor(Date.now() / 86400000) % VIBES.length;
    return "<div class='tv-widget'><div class='hd'>" + I.spark + '<h3>Vibe of the day</h3></div>' +
      "<div class='in'><p style='font-size:14px;color:var(--tv-ink);line-height:1.6;margin:0;font-weight:600'>" +
      esc(VIBES[day]) + '</p></div></div>';
  }
  function widgetTags() {
    var counts = {};
    S_.posts.forEach(function (p) {
      (p.tags || []).forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
    });
    var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 8);
    return "<div class='tv-widget'><div class='hd'>" + I.flame + '<h3>Trending tags</h3></div>' +
      "<div class='in'>" + (top.length
        ? "<div style='display:flex;flex-wrap:wrap;gap:6px'>" + top.map(function (t) {
            return "<button class='tv-chip grey' type='button' translate='no' data-tag='" + esc(t) + "' " +
                   "style='cursor:pointer'>#" + esc(t) + ' ' + counts[t] + '</button>';
          }).join('') + '</div>'
        : "<p class='none'>Tags show up here once posts start using them.</p>") + '</div></div>';
  }

  /* ======================================================================
     CLUBS / SHOWCASE / ADVICE
     ====================================================================== */
  function viewClubs() {
    return (
      "<div style='display:flex;align-items:flex-end;justify-content:space-between;gap:16px;" +
      "flex-wrap:wrap;margin-bottom:20px'>" +
        '<div><h1 style="font-family:var(--tv-head);font-weight:900;text-transform:uppercase;' +
        'font-size:clamp(1.5rem,3.6vw,2.25rem);color:var(--tv-ink);letter-spacing:-.02em">Clubs</h1>' +
        "<p style='font-size:13px;color:var(--tv-n400);margin:4px 0 0'>Small groups with their own " +
        'feed. Join one, or start the one that should exist.</p></div>' +
        "<div style='display:flex;gap:10px;flex-wrap:wrap'><button class='tv-btn tv-btn-ghost tv-skew6' id='tvJoinClub' type='button'>" +
        '<span>' + L('I have a code', 'Aku punya kode') + '</span></button>' +
        "<button class='tv-btn tv-btn-green tv-skew6' id='tvNewClub' type='button'>" +
        '<span>' + I.plus + '</span><span>' + L('Start a club', 'Buat klub') + '</span></button></div>' +
      '</div>' +
      (S_.clubs.length
        ? "<div style='display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))'>" +
          S_.clubs.map(function (c) {
            return "<div class='tv-card' style='padding:18px'>" +
              "<div style='display:flex;align-items:center;gap:12px;margin-bottom:10px'>" +
              "<span style='font-size:30px'>" + (c.icon || '🎯') + '</span>' +
              "<div><h3 style='font-family:var(--tv-head);font-weight:900;text-transform:uppercase;" +
              "font-size:15px;color:var(--tv-ink)' translate='no'>" + esc(c.name) + '</h3>' +
              "<span class='tv-mono'>" + people(c) + '</span></div></div>' +
              /* The code is the only way in, and this page never showed it. */
              "<p style='font-size:13px;color:var(--tv-n300);line-height:1.6;margin:0 0 14px'>" +
              L('Code to join:', 'Kode untuk bergabung:') + " <b translate='no' style='font-family:var(--tv-mono)'>" + esc(c.code || c.id || '') + '</b> ' +
              "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-copy='" + esc(c.code || c.id || '') + "'><span>" + L('Copy', 'Salin') + '</span></button></p>' +
              "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-join='" +
              esc(c.id || c.name) + "'><span>Open</span></button></div>";
          }).join('') + '</div>'
        : "<div class='tv-empty'><h3>No clubs yet</h3><p>" +
          (server() ? 'Nobody has started one. It takes about ten seconds.'
                    : 'Clubs live on the community server, and there is not one set on this browser yet.') +
          '</p></div>')
    );
  }

  function viewShowcase() {
    var shows = S_.posts.filter(function (p) { return (p.channel === 'creative' || p.showcase) && fits(p); });
    return (
      "<div style='margin-bottom:20px'>" +
      '<h1 style="font-family:var(--tv-head);font-weight:900;text-transform:uppercase;' +
      'font-size:clamp(1.5rem,3.6vw,2.25rem);color:var(--tv-ink);letter-spacing:-.02em">Showcase</h1>' +
      "<p style='font-size:13px;color:var(--tv-n400);margin:4px 0 0'>Finished things, and things " +
      'that are not finished but are worth looking at anyway.</p></div>' +
      (shows.length
        ? "<div style='display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(280px,1fr))'>" +
          shows.map(postCard).join('') + '</div>'
        : S_.q ? noneFound() : S_.fail || (server() && !S_.got) ? failBar()
        : "<div class='tv-empty'><h3>Nothing on the wall</h3>" +
          '<p>Post something to the Arts &amp; Creative channel and it lands here. Screenshots, ' +
          'clips, a track, half a game — all of it counts.</p>' +
          "<button class='tv-btn tv-btn-green tv-skew6' id='tvShowPost' type='button'>" +
          '<span>' + I.plus + '</span><span>Share something</span></button></div>')
    );
  }

  function viewAdvice() {
    var advice = S_.posts.filter(function (p) { return p.channel === 'advice' && fits(p); });
    return (
      "<div class='tv-hero' style='border-left-color:var(--tv-cyan)'><div class='g2'></div>" +
      "<div class='in'>" +
        "<div class='kick' style='color:var(--tv-cyan);border-color:rgba(0,242,255,.4);" +
        "box-shadow:0 0 8px rgba(0,242,255,.2)'><span>" + I.heart + '</span><span>PEER ADVICE</span></div>' +
        '<h1>Ask the thing you have been <em style="color:var(--tv-cyan)">sitting on.</em></h1>' +
        '<p>Answers from people the same age as you, going through the same year. Nobody here is ' +
        'a professional, and for anything serious the button below goes to people who are.</p>' +
        "<div class='acts'>" +
          "<button class='tv-btn tv-btn-mag tv-skew6' id='tvAskBtn' type='button'>" +
            '<span>' + I.msg + '</span><span>Ask something</span></button>' +
          "<button class='tv-btn tv-btn-ghost tv-skew6' id='tvSafeBtn2' type='button'>" +
            '<span style="color:var(--tv-cyan)">' + I.shield + '</span><span>If it is serious</span></button>' +
        '</div>' +
      '</div></div>' +
      (advice.length
        ? "<div class='tv-feed'>" + advice.map(postCard).join('') + '</div>'
        : S_.q ? noneFound() : S_.fail || (server() && !S_.got) ? failBar()
        : "<div class='tv-empty'><h3>No questions yet</h3><p>Somebody has to go first, and the " +
          'first one is always the hardest. It does not have to be a big thing.</p></div>')
    );
  }

  /* ======================================================================
     STUDY LOUNGE — the real pomodoro, in this design's clothes
     ====================================================================== */
  var pom = { mode: 'focus', endsAt: 0, running: false, tick: 0 };
  var POM = { focus: 25 * 60, short: 5 * 60, long: 15 * 60 };

  /* The button says what the clock is doing, also after a look at another tab. */
  function pomGo() {
    return pom.running ? '<span>' + I.pause + '</span><span>Pause</span>'
      : '<span>' + I.play + '</span><span>' + (pom.left ? L('Resume', 'Lanjutkan') : 'Start') + '</span>';
  }
  function paintGo() { var b = $('tvPomGo'); if (b) b.innerHTML = pomGo(); }
  function viewStudy() {
    return (
      "<div style='margin-bottom:20px'>" +
      '<h1 style="font-family:var(--tv-head);font-weight:900;text-transform:uppercase;' +
      'font-size:clamp(1.5rem,3.6vw,2.25rem);color:var(--tv-ink);letter-spacing:-.02em">Study lounge</h1>' +
      "<p style='font-size:13px;color:var(--tv-n400);margin:4px 0 0'>Twenty-five on, five off. " +
      'Everything here stays on this device.</p></div>' +
      "<div style='display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));" +
      "align-items:start'>" +
        "<div class='tv-card' style='padding:22px;text-align:center'>" +
          "<div style='display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:18px'>" +
            "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-pom='focus'><span>Focus · 25</span></button>" +
            "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-pom='short'><span>Break · 5</span></button>" +
            "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-pom='long'><span>Long · 15</span></button>" +
          '</div>' +
          "<div id='tvClock' style='font-family:var(--tv-mono);font-size:clamp(2.6rem,9vw,3.6rem);" +
          "font-weight:900;color:var(--tv-green);letter-spacing:-.02em;line-height:1'></div>" +
          "<div id='tvPhase' class='tv-mono' style='margin:6px 0 18px;letter-spacing:.16em'>FOCUS</div>" +
          "<div style='display:flex;gap:8px;justify-content:center'>" +
            "<button class='tv-btn tv-btn-green tv-skew6' id='tvPomGo' type='button'>" +
              pomGo() + '</button>' +
            "<button class='tv-btn tv-btn-ghost' id='tvPomReset' type='button'>" +
              '<span>' + I.reset + '</span><span>Reset</span></button>' +
          '</div>' +
        '</div>' +
        "<div class='tv-card' style='padding:22px'>" +
          "<h3 class='tv-lab' style='color:var(--tv-ink);margin-bottom:12px'>This session</h3>" +
          "<div style='display:flex;gap:8px;margin-bottom:12px'>" +
            "<input id='tvGoal' placeholder='What are you getting through?' " +
            "style='flex:1;min-width:0;padding:10px 12px;border-radius:8px;background:var(--tv-bg2);" +
            "border:1px solid var(--tv-n800);color:var(--tv-ink);font-family:var(--tv-sans);font-size:13px'>" +
            "<button class='tv-btn tv-btn-green tv-btn-sm' id='tvGoalAdd' type='button'><span>+</span></button>" +
          '</div>' +
          "<div id='tvGoals'></div>" +
        '</div>' +
      '</div>'
    );
  }

  function paintPom() {
    var c = $('tvClock'), ph = $('tvPhase');
    if (!c) return;
    var left = pom.running ? Math.max(0, Math.round((pom.endsAt - Date.now()) / 1000)) : pom.left || POM[pom.mode];
    var m = Math.floor(left / 60), s = left % 60;
    c.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    ph.textContent = pom.mode === 'focus' ? 'FOCUS' : pom.mode === 'short' ? 'SHORT BREAK' : 'LONG BREAK';
    if (pom.running && left <= 0) {
      pom.running = false;
      clearInterval(pom.tick);
      toast(pom.mode === 'focus' ? 'Time. Take the five.' : 'Break over.', 'success');
      /* a finished break is not a finished piece of work */
      try { if (pom.mode === 'focus' && typeof logSkill === 'function') logSkill('focus'); } catch (e) {}
      paintGo();
    }
  }
  function paintGoals() {
    var box = $('tvGoals');
    if (!box) return;
    var goals = ls('nc_study_goals', []);
    if (!goals.length) {
      box.innerHTML = "<p class='tv-mono'>Nothing on the list yet.</p>";
      return;
    }
    box.innerHTML = goals.map(function (g, i) {
      return "<div style='display:flex;align-items:center;gap:10px;padding:9px 0;" +
        "border-bottom:1px solid var(--tv-n900)'>" +
        "<button type='button' data-tick='" + i + "' style='width:20px;height:20px;flex:0 0 auto;" +
        'border-radius:6px;cursor:pointer;border:1px solid var(--tv-n700);' +
        "background:" + (g.done ? 'var(--tv-green)' : 'transparent') + ";color:#000;font-weight:900;" +
        "font-size:12px;line-height:1'>" + (g.done ? '✓' : '') + '</button>' +
        "<span style='flex:1;min-width:0;font-size:13px;color:" +
        (g.done ? 'var(--tv-n500);text-decoration:line-through' : 'var(--tv-ink)') + "' translate='no'>" + esc(g.t) + '</span>' +
        "<button type='button' data-del='" + i + "' style='background:none;border:0;cursor:pointer;" +
        "color:var(--tv-n500);font-size:16px'>×</button></div>";
    }).join('');
  }

  /* ======================================================================
     GIFTS + MODERATOR TOOLS
     ====================================================================== */
  function viewGifts() {
    var pts = myPts();
    var unlocked = ls('nc_unlocked', []);
    return (
      "<div style='margin-bottom:20px'>" +
      '<h1 style="font-family:var(--tv-head);font-weight:900;text-transform:uppercase;' +
      'font-size:clamp(1.5rem,3.6vw,2.25rem);color:var(--tv-ink);letter-spacing:-.02em">Gifts</h1>' +
      "<p style='font-size:13px;color:var(--tv-n400);margin:4px 0 0'>What your NovaCoins have " +
      'unlocked, and the moderator queue if you are one.</p></div>' +

      "<div class='tv-card' style='padding:22px;margin-bottom:16px;display:flex;align-items:center;" +
      "gap:18px;flex-wrap:wrap'>" +
        "<span style='font-size:42px'>🪙</span>" +
        "<div style='flex:1;min-width:180px'>" +
          "<div style='font-family:var(--tv-mono);font-size:11px;color:var(--tv-n500);" +
          "text-transform:uppercase;letter-spacing:.1em'>NovaCoins</div>" +
          "<div style='font-family:var(--tv-mono);font-size:30px;font-weight:900;color:var(--tv-green)'>" +
          pts + '</div></div>' +
        "<div class='tv-chip'>" + unlocked.length + ' unlocked</div>' +
      '</div>' +

      (unlocked.length
        ? "<div style='display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));" +
          "margin-bottom:28px'>" + unlocked.map(function (u) {
            return "<div class='tv-card' style='padding:14px;display:flex;align-items:center;gap:10px'>" +
              "<span style='font-size:22px'>🎁</span>" +
              "<b style='font-size:13px;color:var(--tv-ink)'>" + esc(u) + '</b></div>';
          }).join('') + '</div>'
        : "<div class='tv-empty' style='margin-bottom:28px'><h3>Nothing unlocked yet</h3>" +
          '<p>NovaCoins come from finishing things — exports, trend scans, games, study ' +
          'sessions. They are not buyable, on purpose.</p></div>') +

      "<div class='tv-mod' id='tvModZone'></div>"
    );
  }

  function paintMod() {
    var zone = $('tvModZone');
    if (!zone) return;
    if (!server()) {
      zone.innerHTML = "<div class='tv-widget'><div class='hd'>" + I.gavel +
        '<h3>Moderator tools</h3></div>' +
        "<div class='in'><p class='none'>Moderation runs on the community server and there is not " +
        'one set on this browser.</p></div></div>';
      return;
    }
    zone.innerHTML = "<div class='tv-widget'><div class='hd'>" + I.gavel +
      "<h3>Moderator tools</h3></div><div class='in'><p class='none'>Checking…</p></div></div>";

    api('/mod/queue', { key: myKey(), code: myCode(), owner: ownerSes() }).then(function (out) {
      if (out.error === 'not_a_moderator') {
        zone.innerHTML = "<div class='tv-widget'><div class='hd'>" + I.gavel +
          '<h3>Moderator tools</h3></div>' +
          "<div class='in'><p class='none'>You are not a moderator on this server. If somebody " +
          'reports a post, a moderator sees it here — and every action they take is written ' +
          'to a log that other moderators can read.</p></div></div>';
        return;
      }
      if (out.error === 'no_moderators') {
        zone.innerHTML = "<div class='tv-widget'><div class='hd'>" + I.gavel +
          '<h3>Moderator tools</h3></div>' +
          "<div class='in'><p class='none'>" + esc(out.message) + '</p></div></div>';
        return;
      }
      S_.mod = out;
      renderMod(zone, out);
    }).catch(function () {
      zone.innerHTML = "<div class='tv-widget'><div class='hd'>" + I.gavel +
        "<h3>Moderator tools</h3></div><div class='in'><p class='none'>Could not reach the " +
        'server.</p></div></div>';
    });
  }

  /* Where it was written. A reply only means something under what it answers, and what
     goes on in a group is seen by nobody else. `re` and `room` were always sent; the
     words of the post (`reText`) come from a newer server. */
  function whereOf(r) {
    var out = [];
    if (r.re) out.push(r.reText ? L('Reply to:', 'Balasan untuk:') + ' \u201C' + own(r.reText) + '\u201D' : L('This is a reply under a post.', 'Ini balasan di bawah sebuah postingan.'));
    if (/^g-/.test(r.room || '')) out.push(L('Written in a group.', 'Ditulis di dalam grup.'));
    return out.map(function (x) { return "<p style='white-space:pre-wrap'>" + x + '</p>'; }).join('');
  }
  var KINDS = { appeal: 'APPEAL', held: 'HELD by the AI check', stopped: 'STOPPED', danger: 'READ THIS FIRST', lesson: 'LESSON', request: 'FRIEND REQUEST' };
  function renderMod(zone, out) {
    var open = (out.queue || []).filter(function (r) { return r.state === 'open'; });
    zone.innerHTML =
      "<div class='tv-widget' style='margin-bottom:16px'><div class='hd'>" + I.gavel +
        "<h3>Report queue</h3><span class='tv-count' style='margin-left:auto'>" + open.length +
        ' open</span></div>' +
        "<div class='in'>" +
          (out.queue && out.queue.length
            ? out.queue.map(function (r) {
                var hidden = r.kind === 'lesson' ? r.state === 'hidden' : (out.hidden || []).indexOf(r.postId) >= 0;
                return "<div class='tv-modrow" + (r.count > 2 ? ' hot' : '') +
                  (r.state !== 'open' ? ' done' : '') + "'>" +
                  "<div class='l'><b>" + esc(KINDS[r.kind] ? KINDS[r.kind] + ' \u00b7 ' : '') + (r.kind === 'danger' ? L('Somebody may be in danger', 'Seseorang mungkin dalam bahaya') : esc(r.reason)) +
                    (r.count > 1 ? " <span class='tv-count'>×" + r.count + '</span>' : '') + '</b>' +
                    (r.note ? "<p translate='no'>" + esc(r.note) + '</p>' : '') +
                    whereOf(r) +
                    (r.text ? "<p style='white-space:pre-wrap'>\u201C" + own(r.text) + '\u201D' + (r.name ? ' \u2014 ' + own(r.name) : '') + '</p>' : '') +
                    (r.seen ? "<p class='none' style='white-space:pre-wrap'>" + L('Stopped because of how it reads after what they wrote before:', 'Ditahan karena terbaca begini setelah pesan mereka sebelumnya:') + ' \u201C' + esc(r.seen) + '\u201D</p>' : '') +
                    (r.kind === 'danger' && r.state === 'open' ? "<p class='none'>" + L('It was not posted. They saw the numbers to call and were told a moderator reads this. If it is serious, call the child helpline or the police and say what is written here.', 'Ini tidak diposting. Penulisnya melihat nomor bantuan dan diberi tahu bahwa moderator membaca ini. Kalau serius, telepon SAPA 129 atau polisi dan sampaikan apa yang tertulis di sini.') + '</p>' : '') +
                    (r.paused ? "<p class='none'>" + L('This was the third time, so posting is paused for them.', 'Ini yang ketiga kali, jadi mereka tidak bisa posting untuk sementara.') + '</p>' : '') +
                    "<span class='id'>" + esc(r.postId) + ' · ' + ago(r.at) +
                    (r.state !== 'open' ? ' · ' + esc(r.state) : '') + '</span></div>' +
                  "<div class='acts'>" +
                    (r.kind === 'appeal' || r.state === 'actioned' ? "<button class='tv-btn tv-btn-green tv-btn-sm' type='button' data-act='lift' data-id='" + esc(r.postId) + "'><span>Lift the pause</span></button>" : '') +
                    (r.kind === 'held' && r.state === 'open' ? "<button class='tv-btn tv-btn-green tv-btn-sm' type='button' data-act='post' data-id='" + esc(r.postId) + "'><span>Post it</span></button>" : '') +
                    (r.kind && r.kind !== 'lesson' ? '' : "<button class='tv-btn tv-btn-amber tv-btn-sm' type='button' data-act='" +
                      (hidden ? 'unhide' : 'hide') + "' data-id='" + esc(r.postId) + "'>" +
                      (hidden ? I.eye : I.eyeoff) + '<span>' + (r.kind === 'lesson' ? (hidden ? 'Put it back' : 'Take it down') : hidden ? 'Unhide' : 'Hide') + '</span></button>') +
                    "<button class='tv-btn tv-btn-ghost tv-btn-sm' type='button' data-act='dismiss' " +
                      "data-id='" + esc(r.postId) + "'><span>" + (r.kind === 'danger' ? L('I have dealt with it', 'Sudah saya tangani') : 'Dismiss') + "</span></button>" +
                    (r.kind === 'danger' ? '' : "<button class='tv-btn tv-btn-danger tv-btn-sm' type='button' data-act='suspend' " +
                      "data-id='" + esc(r.postId) + "'><span>Pause the author</span></button>") +
                    (/^g-/.test(r.room || '') && r.kind !== 'danger' ? "<button class='tv-btn tv-btn-danger tv-btn-sm' type='button' data-shut='" + esc(String(r.room).slice(2)) + "'><span>" + L('Close the group', 'Tutup grupnya') + '</span></button>' : '') +
                  '</div></div>';
              }).join('')
            : "<p class='none'>Nothing reported. That is the good outcome.</p>") +
        '</div></div>' +

      "<div class='tv-widget' style='margin-bottom:16px'><div class='hd'>" + I.warn +
        '<h3>Pause an account</h3></div>' +
        "<div class='in'>" +
          "<p style='font-size:12px;color:var(--tv-n400);line-height:1.6;margin:0 0 12px'>" +
          'Two days, server-side, so clearing the browser does not undo it. Use the button on ' +
          'a report, or their friend code here, and say why — the reason goes in the log with your name on it.</p>' +
          "<div class='tv-field'><input id='tvSusCode' placeholder='NC-XXXX-XXXX'></div>" +
          "<div class='tv-field'><input id='tvSusWhy' placeholder='Why'></div>" +
          "<button class='tv-btn tv-btn-danger tv-btn-sm' id='tvSusGo' type='button'>" +
          '<span>Pause posting for two days</span></button> ' +
          "<button class='tv-btn tv-btn-green tv-btn-sm' id='tvSusLift' type='button'><span>Lift the pause</span></button>" +
        '</div></div>' +

      "<div class='tv-widget'><div class='hd'>" + I.clock + '<h3>Moderator log</h3></div>' +
        "<div class='in'>" +
          "<p style='font-size:12px;color:var(--tv-n400);line-height:1.6;margin:0 0 10px'>" +
          'Append-only. Hiding something and quietly unhiding it leaves both lines.</p>' +
          ((out.log || []).length
            ? out.log.map(function (l) {
                return "<div class='tv-logrow'><b>" + esc(l.act) + '</b>' +
                  '<span>' + esc(l.postId || l.reason || '') + '</span>' +
                  "<span style='color:var(--tv-n500)'>by " + esc(l.by) + '</span>' +
                  '<time>' + ago(l.at) + '</time></div>';
              }).join('')
            : "<p class='none'>Nothing done yet.</p>") +
        '</div></div>';

    [].forEach.call(zone.querySelectorAll('[data-act]'), function (b) {
      b.onclick = function () {
        var act = b.getAttribute('data-act'), why = '';
        if (act === 'suspend') {
          why = prompt('Pause posting for whoever wrote this, for two days. Why? They will see the reason.');
          if (why === null) return;
        }
        /* the message stays where everybody reads it, unless it is taken down too */
        var row = (out.queue || []).filter(function (r) { return r.postId === b.getAttribute('data-id'); })[0] || {};
        var hide = act === 'suspend' && !row.kind && (out.hidden || []).indexOf(row.postId) < 0 &&
          confirm(L('Hide the message as well? If you press Cancel, everybody can still read it.', 'Sembunyikan pesannya juga? Kalau kamu menekan Batal, semua orang masih bisa membacanya.'));
        api('/mod/act', { key: myKey(), code: myCode(), owner: ownerSes(), act: act, postId: b.getAttribute('data-id'), reason: why, hide: hide || undefined })
          .then(function (r) {
            if (r.error) return toast(r.error, 'error');
            toast('Done.', 'success');
            loadHidden();
            paintMod();
          });
      };
    });
    [].forEach.call(zone.querySelectorAll('[data-shut]'), function (b) {
      b.onclick = function () {
        var why = prompt(L('Close this group? It is deleted for everybody in it, with everything written there, and that cannot be undone. Why? The reason goes in the log.',
                           'Tutup grup ini? Grupnya dihapus untuk semua anggotanya, beserta semua yang ditulis di sana, dan tidak bisa dikembalikan. Kenapa? Alasannya masuk ke catatan.'));
        if (why === null) return;
        api('/groups/delete', { key: myKey(), code: myCode(), owner: ownerSes(), group: b.getAttribute('data-shut'), reason: why }).then(function (r) {
          if (r.error) return toast(whyOf(r), 'error');
          toast(L('The group is closed.', 'Grupnya sudah ditutup.'), 'success');
          paintMod();
        }).catch(function () { toast(L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error'); });
      };
    });
    var sus = $('tvSusGo');
    if (sus) sus.onclick = function () {
      var code = ($('tvSusCode').value || '').trim();
      var why = ($('tvSusWhy').value || '').trim();
      if (!code) return toast('Which account?', 'error');
      if (!confirm('Pause posting for ' + code + ' for two days?\n\nReason: ' + (why || '(none given)'))) return;
      api('/mod/act', { key: myKey(), code: myCode(), owner: ownerSes(), act: 'suspend', friend: code, reason: why }).then(function (r) {
        if (r.error) return toast(r.error, 'error');
        toast('Paused.', 'success');
        paintMod();
      });
    };
    var lift = $('tvSusLift');
    if (lift) lift.onclick = function () {
      var code = ($('tvSusCode').value || '').trim();
      if (!code) return toast('Which account?', 'error');
      api('/mod/act', { key: myKey(), code: myCode(), owner: ownerSes(), act: 'lift', friend: code }).then(function (r) {
        if (r.error) return toast(r.error, 'error');
        toast(L('The pause is lifted.', 'Jedanya sudah dicabut.'), 'success');
        paintMod();
      });
    };
  }

  /* ======================================================================
     MODALS
     ====================================================================== */
  function openCreate(channel) {
    var m = $('tvCreateModal');
    m.hidden = false;
    var sel = $('tvPostCh');
    sel.innerHTML = CHANNELS.filter(function (c) { return c.id !== 'all'; })
      .map(function (c) { return "<option value='" + c.id + "'>" + c.emoji + ' ' + c.label + '</option>'; }).join('');
    /* Written in Study, it belongs in Study: the first of the list used to be taken. */
    sel.value = channel || (S_.tab === 'advice' ? 'advice' : S_.tab === 'showcase' ? 'creative' : S_.tab === 'feed' && S_.channel !== 'all' ? S_.channel : 'general');
    /* What was typed stays in the boxes until it is posted: closing this by
       accident used to throw it away. submitPost() empties them. */
    /* At once: a moment later it could take the cursor from the box somebody already writes in. */
    $('tvPostTitle').focus();
  }
  function openSafety() { $('tvSafetyModal').hidden = false; }
  function openProfile() {
    var m = $('tvProfileModal');
    m.hidden = false;
    $('tvPName').value = myName();
  }

  /* One tap, one post: the button waits for the answer, or a second tap while the
     first is on its way sends it again. */
  var POST_BOXES = ['tvPostTitle', 'tvPostText', 'tvPostTags'];
  function emptyPost() { POST_BOXES.forEach(function (id) { $(id).value = ''; }); keepPost(); }
  /* A phone drops a tab it needs the room of, and the form came back empty. Kept for
     this tab only, and only for the account that was typing. */
  function keepPost() {
    try {
      var v = POST_BOXES.map(function (id) { return $(id).value; });
      if (v.join('')) sessionStorage.setItem('nc_tv_draft', JSON.stringify({ of: myCode(), v: v })); else sessionStorage.removeItem('nc_tv_draft');
    } catch (e) {}
  }
  function backPost() {
    try {
      var d = JSON.parse(sessionStorage.getItem('nc_tv_draft') || 'null');
      if (d && d.of === myCode()) POST_BOXES.forEach(function (id, i) { if (!$(id).value) $(id).value = d.v[i] || ''; });
    } catch (e) {}
  }
  /* "Posted." and a page without the post on it: go to where it is. */
  function showPost(ch) {
    if (S_.sort === 'saved') S_.sort = 'new';
    if (!fits({})) clearSearch();
    if (S_.tab === 'feed' ? S_.channel === 'all' || S_.channel === ch : (S_.tab === 'advice' && ch === 'advice') || (S_.tab === 'showcase' && ch === 'creative')) return;
    S_.channel = ch;
    if (S_.tab !== 'feed') go('feed');
  }
  /* THE ANSWER CAN GET LOST AFTER THE WORDS ARRIVED, in a train or a lift. "Could not reach
     the server" and a second press put it up twice. So the feed is looked at: one of mine with
     these words that was not there before is this one. S_.unsure holds what could not be
     looked up yet, and the next press looks before it sends. */
  function same(t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  function mineIn(posts, re) {
    var list = re ? ((posts.filter(function (p) { return String(p.id) === re; })[0] || {}).replies || []) : posts;
    return list.filter(function (x) { return x.mine; });
  }
  function landed(u) {
    return api('/feed', { key: myKey(), code: myCode(), room: 'main' }).then(function (f) {
      if (!f || !Array.isArray(f.posts)) throw new Error('no feed');
      return mineIn(f.posts, u.re).some(function (x) { return same(x.text) === same(u.text) && u.before.indexOf(x.id) < 0; });
    });
  }
  /* `ask` sends it, `done` is for when it is known to be there, `end` always. */
  function sendOnce(re, text, ask, done, end) {
    var u = S_.unsure && S_.unsure.re === re && same(S_.unsure.text) === same(text) ? S_.unsure : null, again = !!u;
    u = u || { re: re, text: text, before: mineIn(S_.posts, re).map(function (x) { return x.id; }) };
    (again ? landed(u) : Promise.resolve(false)).then(function (there) {
      S_.unsure = null;
      return there ? done() : ask();
    }).catch(function () {
      S_.unsure = u;
      return landed(u).then(function (there) { if (there) { S_.unsure = null; done(); } else throw 0; }).catch(function () {
        toast(L('Not sure if it was sent: the connection was lost. Your words are still here. Press again in a moment: if it did arrive, it is not sent twice.',
                'Belum pasti terkirim: koneksinya terputus. Tulisanmu masih ada. Tekan lagi sebentar lagi: kalau ternyata sudah sampai, tidak akan terkirim dua kali.'), 'error');
      });
    }).then(end);
  }
  function submitPost() {
    var btn = $('tvPostGo');
    if (btn.disabled) return;
    var title = ($('tvPostTitle').value || '').trim();
    var text = ($('tvPostText').value || '').trim();
    var ch = $('tvPostCh').value;
    var tags = ($('tvPostTags').value || '').split(/[,\s]+/)
      .map(function (t) { return t.replace(/^#/, '').trim(); })
      .filter(Boolean).slice(0, 5);
    if (!text) return toast(L('Write something first.', 'Tulis sesuatu dulu.'), 'error');
    /* Said inside the window, above the button that was pressed, with the way to fix it. As a corner message on
       a phone it was half under the Help button, and pressing Post looked as if it did nothing. What was typed
       is kept (keepPost) and is back in the boxes after the name is set. */
    var need = $('tvPostNeed');
    if (!myName()) {
      keepPost();
      if (!need) {
        need = document.createElement('div'); need.id = 'tvPostNeed'; need.className = 'tv-need'; need.setAttribute('role', 'alert');
        var sp = document.createElement('span'); sp.textContent = L('Set a name on your profile first.', 'Isi nama di profilmu dulu.');
        var go = document.createElement('a'); go.href = 'profile.html'; go.textContent = L('Set my name', 'Isi nama');
        need.appendChild(sp); need.appendChild(go);
        var row = btn.parentNode; row.parentNode.insertBefore(need, row);
      }
      try { need.scrollIntoView({ block: 'nearest' }); btn.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      return;
    }
    if (need) need.remove();

    var post = { id: 'p' + Date.now().toString(36), name: myName(), title: title, text: text,
                 channel: ch, tags: tags, at: Date.now(), up: 0, avatar: DEFAULT_AVATAR };

    if (server()) {
      btn.disabled = true;
      var words = (title ? title + '\n\n' : '') + text;
      var posted = function () {
        toast('Posted.', 'success');
        emptyPost();
        if (typeof logSkill === 'function') logSkill('community');
        $('tvCreateModal').hidden = true;
        showPost(ch);
        load();
      };
      account(function () {
      sendOnce('', words, function () { return api('/post', { key: myKey(), code: myCode(), name: myName(),
                     text: words, channel: ch, tags: tags })
        .then(function (r) {
          /* Not left in the box: the next person to open this phone may be the one it is about. */
          if (r.about === 'hurt') emptyPost();
          if (window.ncNotPosted && ncNotPosted(r)) return;
          if (r.error) return toast(whyOf(r), 'error');
          posted();
        }); }, posted, function () { btn.disabled = false; });
      }, function () { btn.disabled = false; });
      return;
    }
    /* No server: keep it on the device rather than losing what somebody typed. */
    var local = ls('nc_tv_posts', []);
    local.unshift(post);
    set('nc_tv_posts', local.slice(0, 100));
    S_.posts = local;
    emptyPost();
    $('tvCreateModal').hidden = true;
    toast('Kept on this device — there is no community server set.', 'info');
    render();
  }

  /* ======================================================================
     DATA
     ====================================================================== */
  function ownerSes() { return (window.ncOwnerSession && window.ncOwnerSession()) || ''; }
  /* Hidden posts are taken out by the server now, before they are sent. */
  function loadHidden() { return Promise.resolve(); }

  function load() {
    if (!server()) { S_.posts = ls('nc_tv_posts', []); render(); return Promise.resolve(); }
    return Promise.all([
      (myKey() ? api('/feed', { key: myKey(), code: myCode(), room: 'main' }) : api('/feed')).catch(function () { return null; }),
      api('/groups', { key: myKey(), code: myCode() }).catch(function () { return null; }),
      loadHidden()
    ]).then(function (r) {
      var feed = r[0], groups = r[1];
      if (feed && feed.error === 'parent_off' && window.ncNotPosted) ncNotPosted(feed);
      if (feed && feed.error === 'parent_off') S_.posts = [];
      S_.fail = !(feed && Array.isArray(feed.posts)) && ((feed && feed.error && whyOf(feed)) || true);
      if (feed && Array.isArray(feed.posts)) {
        S_.got = true;
        S_.posts = feed.posts.map(function (p) {
          /* A title is at most 80 letters here. Anything longer is a first paragraph from
             the Community page, and it was shown as a heading in capitals. */
          var t = String(p.text || '').split('\n\n'), head = t.length > 1 && t[0].length <= 80 && t[0].indexOf('\n') < 0;
          return { id: p.id, name: p.name, title: head ? t[0] : '',
                   text: head ? t.slice(1).join('\n\n') : (p.text || ''),
                   channel: p.channel || 'general', tags: p.tags || [],
                   mine: !!p.mine, replies: p.replies || [],
                   at: p.at, up: p.up || 0, avatar: '👤' };
        });
      }
      if (groups && Array.isArray(groups.groups)) S_.clubs = groups.groups;
      render();
    });
  }

  /* ======================================================================
     RENDER + ROUTING
     ====================================================================== */
  var VIEWS = { feed: viewFeed, clubs: viewClubs, showcase: viewShowcase,
                study: viewStudy, advice: viewAdvice, gifts: viewGifts };

  function go(id) {
    if (!VIEWS[id]) return;
    S_.tab = id;
    try { location.hash = id; } catch (e) {}
    render();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  }

  function render() {
    $('tvMain').innerHTML = VIEWS[S_.tab]();
    paintLinks();
    paintBell();
    wire();
    if (S_.tab === 'study') { paintPom(); paintGoals(); }
    if (S_.tab === 'gifts') paintMod();
  }

  function wire() {
    var m = $('tvMain');
    /* A club has its own feed, on the Community page. These are the ones they are in. */
    [].forEach.call(m.querySelectorAll('[data-join],[data-club]'), function (b) {
      b.onclick = function () { location.href = 'community.html#g-' + encodeURIComponent(b.getAttribute('data-join') || b.getAttribute('data-club')); };
    });

    [].forEach.call(m.querySelectorAll('[data-ch]'), function (b) {
      b.onclick = function () { S_.channel = b.getAttribute('data-ch'); render(); };
    });
    [].forEach.call(m.querySelectorAll('[data-sort]'), function (b) {
      b.onclick = function () { S_.sort = b.getAttribute('data-sort'); render(); };
    });
    [].forEach.call(m.querySelectorAll('[data-tag]'), function (b) {
      b.onclick = function () { S_.q = '#' + b.getAttribute('data-tag'); showQ(); render(); };
    });
    [].forEach.call(m.querySelectorAll('[data-again]'), function (b) {
      b.onclick = function () { b.disabled = true; load(); };
    });
    [].forEach.call(m.querySelectorAll('[data-clear]'), function (b) {
      b.onclick = function () { clearSearch(); render(); };
    });
    [].forEach.call(m.querySelectorAll('[data-goto]'), function (b) {
      b.onclick = function () { go(b.getAttribute('data-goto')); };
    });
    [].forEach.call(m.querySelectorAll('[data-up]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-up');
        var ups = ls('nc_tv_up', {});
        if (ups[id]) delete ups[id]; else ups[id] = true;
        set('nc_tv_up', ups);
        render();
        refocus("[data-up='" + id + "']");
      };
    });
    [].forEach.call(m.querySelectorAll('[data-re]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-re'), e = b.getAttribute('data-e');
        S_.open = S_.open || {}; S_.open[id] = true;
        S_.drafts = S_.drafts || {};
        S_.drafts[id] = ((S_.drafts[id] || '') + e).slice(0, REPLY_MAX);
        render();
        refocus('#tvR' + id);
      };
    });
    [].forEach.call(m.querySelectorAll('[data-flag]'), function (b) {
      b.onclick = function () { report(b.getAttribute('data-flag')); };
    });
    [].forEach.call(m.querySelectorAll('[data-pdel]'), function (b) {
      b.onclick = function () { deletePost(b.getAttribute('data-pdel')); };
    });
    /* replies */
    [].forEach.call(m.querySelectorAll('[data-rp]'), function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-rp');
        S_.open = S_.open || {};
        S_.open[id] = !S_.open[id];
        render();
        /* Back on the button that was pressed. Not into the box: opening a
           thread is usually to read it, and the box is at the far end. */
        refocus("[data-rp='" + id + "']");
      };
    });
    [].forEach.call(m.querySelectorAll('[data-rt]'), function (t) {
      t.oninput = function () {
        var id = t.getAttribute('data-rt');
        S_.drafts = S_.drafts || {};
        S_.drafts[id] = t.value;
        var c = m.querySelector("[data-rc='" + id + "']");
        if (c) c.textContent = left(t.value.length);
      };
    });
    [].forEach.call(m.querySelectorAll('[data-rs]'), function (b) {
      b.onclick = function () { sendReply(b.getAttribute('data-rs'), b); };
    });
    [].forEach.call(m.querySelectorAll('[data-rdel]'), function (b) {
      b.onclick = function () { deleteReply(b.getAttribute('data-in'), b.getAttribute('data-rdel')); };
    });
    [].forEach.call(m.querySelectorAll('[data-rflag]'), function (b) {
      b.onclick = function () { report(b.getAttribute('data-in'), b.getAttribute('data-rflag')); };
    });

    var hp = $('tvHeroPost'); if (hp) hp.onclick = function () { openCreate(); };
    var hs = $('tvHeroStudy'); if (hs) hs.onclick = function () { go('study'); };
    var ep = $('tvEmptyPost'); if (ep) ep.onclick = function () { openCreate(); };
    var sp = $('tvShowPost'); if (sp) sp.onclick = function () { openCreate('creative'); };
    var ab = $('tvAskBtn'); if (ab) ab.onclick = function () { openCreate('advice'); };
    var s2 = $('tvSafeBtn2'); if (s2) s2.onclick = openSafety;
    var nc = $('tvNewClub'); if (nc) nc.onclick = newClub;
    var jc = $('tvJoinClub'); if (jc) jc.onclick = joinClub;
    [].forEach.call(m.querySelectorAll('[data-copy]'), function (b) {
      b.onclick = function () {
        var c = b.getAttribute('data-copy'), no = function () { toast(L('Could not copy it. The code is ', 'Tidak bisa disalin. Kodenya ') + c, 'error'); };
        try { navigator.clipboard.writeText(c).then(function () { toast(L('Copied.', 'Tersalin.'), 'success'); }, no); } catch (e) { no(); }
      };
    });

    /* study */
    [].forEach.call(m.querySelectorAll('[data-pom]'), function (b) {
      b.onclick = function () {
        pom.mode = b.getAttribute('data-pom');
        pom.running = false; pom.left = 0;
        clearInterval(pom.tick);
        paintPom(); paintGo();
      };
    });
    var pg = $('tvPomGo');
    if (pg) pg.onclick = function () {
      if (pom.running) {
        pom.running = false;
        pom.left = Math.max(1, Math.round((pom.endsAt - Date.now()) / 1000));
        clearInterval(pom.tick);
      } else {
        /* Wall clock, not a counter: a background tab has its timers throttled
           and a counted-down pomodoro comes back minutes wrong. */
        pom.endsAt = Date.now() + (pom.left || POM[pom.mode]) * 1000;
        pom.running = true; pom.left = 0;
        pom.tick = setInterval(paintPom, 250);
      }
      paintPom(); paintGo();
    };
    var pr = $('tvPomReset');
    if (pr) pr.onclick = function () {
      pom.running = false; pom.left = 0; clearInterval(pom.tick); paintPom(); paintGo();
    };
    var ga = $('tvGoalAdd');
    if (ga) ga.onclick = addGoal;
    var gi = $('tvGoal');
    if (gi) gi.addEventListener('keydown', function (e) { if (e.key === 'Enter') addGoal(); });
    [].forEach.call(m.querySelectorAll('[data-tick]'), function (b) {
      b.onclick = function () {
        var g = ls('nc_study_goals', []);
        var i = +b.getAttribute('data-tick');
        if (g[i]) { g[i].done = !g[i].done; set('nc_study_goals', g); paintGoals(); }
      };
    });
    [].forEach.call(m.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () {
        var g = ls('nc_study_goals', []);
        g.splice(+b.getAttribute('data-del'), 1);
        set('nc_study_goals', g);
        paintGoals();
      };
    });
  }

  function addGoal() {
    var i = $('tvGoal');
    var v = (i.value || '').trim();
    if (!v) return;
    var g = ls('nc_study_goals', []);
    g.push({ t: v.slice(0, 120), done: false });
    set('nc_study_goals', g);
    i.value = '';
    paintGoals();
  }

  function newClub() {
    var name = prompt('What is the club called?');
    if (!name) return;
    if (!server()) return toast('Clubs need the community server.', 'error');
    account(function () {
    api('/groups/create', { key: myKey(), code: myCode(), name: myName() || undefined, groupName: name })
      .then(function (r) {
        if (window.ncNotPosted && ncNotPosted(r)) return;
        if (r.error) return toast(whyOf(r), 'error');
        toast(L('Club started. The code to join is ', 'Klub dibuat. Kode untuk bergabung: ') + r.id, 'success');
        load();
      }).catch(function () { toast(L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error'); });
    });
  }
  function joinClub() {
    var code = prompt(L('Type the code of the club. Somebody who is in it can give it to you.', 'Ketik kode klubnya. Orang yang sudah ada di klub bisa memberimu kodenya.'));
    if (!code || !code.trim()) return;
    if (!server()) return toast('Clubs need the community server.', 'error');
    account(function () {
    api('/groups/join', { key: myKey(), code: myCode(), name: myName() || undefined, group: code.trim() })
      .then(function (r) {
        if (window.ncNotPosted && ncNotPosted(r)) return;
        if (r.error) return toast(whyOf(r), 'error');
        toast(L('Joined.', 'Kamu sudah bergabung.'), 'success');
        load();
      }).catch(function () { toast(L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error'); });
    });
  }

  /* What the server sent back for one post replaces the replies the page
     was holding for it, so the thread shown is the thread stored. */
  function takeReplies(r) {
    if (!r || !r.post) return;
    var p = S_.posts.filter(function (x) { return String(x.id) === String(r.post.id); })[0];
    if (p) p.replies = r.post.replies || [];
  }
  function sendReply(id, btn) {
    var text = ((S_.drafts && S_.drafts[id]) || '').trim();
    if (!text) return toast(L('Write a reply first.', 'Tulis balasan dulu.'), 'error');
    if (!myName()) return toast(L('Set a name on your profile first.', 'Isi nama di profilmu dulu.'), 'error');
    if (!server()) return toast(L('Replies need the community server.', 'Balasan butuh server komunitas.'), 'error');
    if (btn) btn.disabled = true;
    var sent = function () {
      /* Only what was sent: something may have been typed while it was on its way. */
      if ((S_.drafts[id] || '').trim() === text) S_.drafts[id] = '';
      toast(L('Reply sent.', 'Balasan terkirim.'), 'success');
    };
    account(function () {
    sendOnce(id, text, function () { return api('/post/reply', { key: myKey(), code: myCode(), name: myName(), room: 'main', id: id, text: text })
      .then(function (r) {
        if (btn) btn.disabled = false;
        if (r.about === 'hurt') { S_.drafts[id] = ''; render(); }
        if (window.ncNotPosted && ncNotPosted(r)) return;
        /* The post went while the reply was being written: show what is there now. */
        if (r.error && /not there/.test(r.error)) {
          /* Their words are not lost with it: they can be a post of their own. */
          var t = $('tvPostText'), keep = S_.drafts[id] || text;
          S_.drafts[id] = '';
          openCreate();
          t.value = t.value.trim() ? t.value + '\n\n' + keep : keep;
          keepPost();
          toast(L('That post is not there any more. Your reply is here: post it by itself, or copy it.', 'Postingan itu sudah tidak ada. Balasanmu ada di sini: posting sendiri, atau salin.'), 'error');
          return load();
        }
        if (r.error) return toast(whyOf(r), 'error');
        sent();
        takeReplies(r);
        render();
        refocus('#tvR' + id);
      }); }, function () { sent(); load(); }, function () { if (btn) btn.disabled = false; });
    }, function () { if (btn) btn.disabled = false; });
  }
  function deleteReply(id, rid) {
    if (!confirm(L('Delete your reply?', 'Hapus balasanmu?'))) return;
    api('/post/reply/delete', { key: myKey(), code: myCode(), room: 'main', id: id, reply: rid })
      .then(function (r) {
        if (r.error) { toast(whyOf(r), 'error'); return load(); }
        takeReplies(r);
        render();
        refocus("[data-rp='" + id + "']");
      }).catch(function () { toast(L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error'); });
  }

  function deletePost(id) {
    var p = S_.posts.filter(function (x) { return String(x.id) === id; })[0], n = p ? (p.replies || []).length : 0;
    if (!confirm(L('Delete your post?', 'Hapus postinganmu?') + (n ? '\n\n' + L('The replies under it go too (', 'Balasan di bawahnya ikut terhapus (') + n + ').' : ''))) return;
    api('/post/delete', { key: myKey(), code: myCode(), room: 'main', id: id }).then(function (r) {
      if (r.error) return toast(whyOf(r), 'error');
      S_.posts = S_.posts.filter(function (x) { return String(x.id) !== id; });
      toast(L('Deleted.', 'Terhapus.'), 'success');
      render(); load();
    }).catch(function () { toast(L('Could not reach the server.', 'Server tidak bisa dihubungi.'), 'error'); });
  }

  function report(id, reply) {
    var why = prompt('What is wrong with it?\n\nBullying / Unsafe / Spam / Something else');
    if (why === null) return;
    if (!server()) return toast('Reports need the community server.', 'error');
    api('/report', Object.assign({ postId: id, room: 'main', key: myKey(), code: myCode(), reason: why || 'Not specified' }, reply ? { reply: reply } : {})).then(function (r) {
      if (r.error) return toast(r.error, 'error');
      toast('Reported. A moderator will look.', 'success');
    }).catch(function () { toast('Could not send the report.', 'error'); });
  }

  /* ======================================================================
     BOOT
     ====================================================================== */
  /* What a moderator decided about something of yours. */
  function fromModerators() {
    if (server() && myKey() && window.ncNews) api('/me', { key: myKey(), code: myCode() }).then(function (r) { ncNews($('tvNews'), r.news); }).catch(function () {});
  }
  function boot() {
    root.innerHTML =
      navbar() +
      "<main class='tv-main' id='tvMain'></main>" +
      "<footer class='tv-foot'><div class='in'>" +
        "<div class='brand'><span class='sq'>" + I.spark + '</span>' +
        '<div><b translate="no">Teen<em>Verse</em></b>' +
        '<p>A youth-first community for making things, studying and asking.</p></div></div>' +
        "<div class='links' id='tvFootLinks'></div>" +
        "<div class='fine'>For creators aged 13–18 • nothing here is sent to advertisers</div>" +
      '</div></footer>';

    $('tvFootLinks').innerHTML = TABS.map(function (t) {
      return "<button type='button' data-f='" + t.id + "'>" + t.label + '</button>';
    }).join('') + "<button type='button' class='safe' data-fsafe='1'>" + I.shield +
      '<span>Safety &amp; help</span></button>';
    [].forEach.call($('tvFootLinks').querySelectorAll('[data-f]'), function (b) {
      b.onclick = function () { go(b.getAttribute('data-f')); };
    });
    $('tvFootLinks').querySelector('[data-fsafe]').onclick = openSafety;

    $('tvBrand').onclick = function () { go('feed'); };
    $('tvCreate').onclick = function () { openCreate(); };
    $('tvSafe').onclick = openSafety;
    $('tvProfile').onclick = openProfile;
    $('tvBurger').onclick = function () { var mm = $('tvMobile'); mm.hidden = !mm.hidden; };
    $('tvBell').onclick = function () {
      var d = $('tvNotifs');
      d.hidden = !d.hidden;
      if (!d.hidden) openBell(d);
    };
    /* Once for the page: these were added again each time the page drew itself. */
    if (!boot.on) document.addEventListener('click', function (e) {
      var d = $('tvNotifs');
      if (d && !d.hidden && !d.contains(e.target) && e.target.closest('#tvBell') === null) d.hidden = true;
    });

    function onQ(el) {
      if (!el) return;
      el.addEventListener('input', function () {
        S_.q = el.value.trim();
        var x = $('tvQX');
        if (x) x.hidden = !S_.q;
        var other = el.id === 'tvQ' ? $('tvQ2') : $('tvQ');
        if (other) other.value = el.value;
        render();
      });
    }
    onQ($('tvQ')); onQ($('tvQ2')); showQ();
    $('tvQX').onclick = function () { clearSearch(); render(); };

    /* modals */
    [].forEach.call(document.querySelectorAll('.tv-modal'), function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) m.hidden = true; });
      var x = m.querySelector('.x');
      if (x) x.onclick = function () { m.hidden = true; };
    });
    if (!boot.on) document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      [].forEach.call(document.querySelectorAll('.tv-modal'), function (m) { m.hidden = true; });
      var d = $('tvNotifs'); if (d) d.hidden = true;
    });
    if (!boot.on) { backPost(); POST_BOXES.forEach(function (id) { $(id).addEventListener('input', keepPost); }); }
    $('tvPostGo').onclick = submitPost;
    $('tvPSave').onclick = function () {
      var v = Array.from(($('tvPName').value || '').trim()).slice(0, 24).join('');
      if (!v) return toast('Names cannot be blank.', 'error');
      if (window.ncModerate && !ncModerate(v).ok) return toast(L('That name cannot be used. Pick another.', 'Nama itu tidak bisa dipakai. Pilih yang lain.'), 'error');
      try { localStorage.setItem('nc_name', v); } catch (e) {}
      $('tvProfileModal').hidden = true;
      toast('Saved.', 'success');
      boot();
      load();
    };

    var h = (location.hash || '').replace('#', '');
    if (VIEWS[h] && !boot.on) S_.tab = h;
    if (!boot.on) addEventListener('hashchange', function () {
      var id = (location.hash || '').replace('#', '');
      if (VIEWS[id] && id !== S_.tab) { S_.tab = id; render(); }
    });
    boot.on = true;

    render();
  }

  /* Somebody else signed in in another tab: what is on this page is the first one's. */
  var ACC = myCode();
  addEventListener('storage', function (e) { if ((e.key === 'nc_code' || e.key === null) && ACC && myCode() !== ACC) location.reload(); });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { boot(); load(); fromModerators(); });
  } else { boot(); load(); fromModerators(); }
})();
