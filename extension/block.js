/* NovaClip Family Shield — the content script that does the blocking
   ============================================================================
   Runs on youtube.com, tiktok.com, instagram.com and twitch.tv. Two jobs:

     1. Hide items in a feed, sidebar or search result before they are read.
     2. Stop a blocked page from playing, and say why.

   The rules come from family-filter.js — the same file the Family Dashboard
   runs, so what a parent previews is exactly what happens here.

   ============================================================================
   WHY IT LOOKS LIKE THIS

   All four sites are single-page apps that rebuild the DOM constantly, so
   there is no "page loaded" moment to hook. A MutationObserver, throttled,
   is the only thing that keeps up with an infinite feed.

   Items are hidden with a class rather than removed. Removing nodes from a
   React tree makes these sites throw and sometimes blank the page, and a
   blank YouTube teaches a child that the shield is broken rather than that
   the video was blocked.
   ---------------------------------------------------------------------------- */
(function () {
  'use strict';

  var F = globalThis.NCFilter, W = globalThis.NCWords;
  if (!F || !W) return;                       // engine missing: do nothing rather than half-block

  var settings = null;
  var host = location.hostname.replace(/^www\./, '');
  var platform =
    /youtube\.com$/.test(host) ? 'youtube' :
    /tiktok\.com$/.test(host) ? 'tiktok' :
    /instagram\.com$/.test(host) ? 'instagram' :
    /twitch\.tv$/.test(host) ? 'twitch' : null;
  if (!platform) return;
  /* Put into an open tab by background.js and by the manifest too: once. */
  if (globalThis.ncfsRunning) return;
  globalThis.ncfsRunning = true;

  /* THIS SHIELD'S OWN MARK. An updated shield, or one installed twice, can run
     next to another on the same page, and the one that found nothing used to
     take the other's marks off. Each now only touches its own; block.css hides
     every mark that starts with ncfs-hidden-. */
  var HID = 'ncfs-hidden-' + (function () { try { return chrome.runtime.id; } catch (e) { return ''; } })();

  /* After an update the old copy keeps running in open tabs, cut off from the
     extension. It goes on blocking until the new copy says it is here, and only
     then: while it is still connected, nobody can tell it to stop. */
  function cutOff() { try { return !chrome.runtime.id; } catch (e) { return true; } }
  var watcher = null, stopped = false;
  /* The class is what other copies look for; the attribute is what stays when the
     site writes a card's classes anew. A list, so that each shield has its own. */
  var OFF = 'data-ncfs-off', MARKED = '.' + HID + ', [' + OFF + '~="' + HID + '"]';
  function mark(el, yes) {
    el.classList.toggle(HID, yes);
    var was = el.getAttribute(OFF) || '', now = was.split(' ').filter(function (x) { return x && x !== HID; });
    if (yes) now.push(HID);
    now = now.join(' ');
    if (now === was) return;
    if (now) el.setAttribute(OFF, now); else el.removeAttribute(OFF);
  }
  function unmarkAll() { document.querySelectorAll(MARKED).forEach(function (el) { mark(el, false); }); }

  document.addEventListener('ncfs-here', function () {
    if (stopped || !cutOff()) return;
    stopped = true;
    if (watcher) watcher.disconnect();
    unmarkAll();
    uncover();
  });
  document.dispatchEvent(new Event('ncfs-here'));

  /* ==========================================================================
     Settings
     ========================================================================== */
  chrome.storage.local.get(['nc_family_settings'], function (v) {
    settings = v && v.nc_family_settings;
    if (!settings) settings = F.defaults('tween');
    start();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes.nc_family_settings) return;
    settings = changes.nc_family_settings.newValue || F.defaults('tween');
    /* A parent changing a setting should show up without asking the child to
       reload anything. Un-hide everything, then re-run the new rules. */
    judged = new WeakMap();
    sweep();
    look();
  });

  function on() {
    return settings && settings.enabled !== false &&
      !(settings.platforms && settings.platforms[platform] === false);
  }

  /* The parent's log. Kept in the extension, capped, and it records the
     category rather than the content — a log of exactly what a child tried to
     watch is itself a privacy problem. One video is one line, however often its
     card is drawn again or the rules are saved: `which` stays on this page and
     is not sent. Never in the way of the blocking: a tab left open during an
     update has nobody to report to. */
  var told = new Set();
  function report(what, which) {
    var k = what.where + '|' + (what.category || what.rule) + '|' + which;
    if (told.has(k)) return;
    if (told.size > 3000) told.clear();
    told.add(k);
    try {
      chrome.runtime.sendMessage({ type: 'ncfs-blocked', item: {
        platform: platform,
        category: what.category || what.rule,
        label: what.label || '',
        where: what.where || 'feed',
        at: Date.now()
      } });
    } catch (e) {}
  }

  /* ==========================================================================
     Feed items — the selectors, per site

     These are the containers each site uses for one card. They change when the
     sites redesign; when one goes stale the shield quietly stops hiding that
     surface, which is why the page-level check below is the backstop.
     ========================================================================== */
  var ITEMS = {
    youtube: 'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ' +
             'ytd-grid-video-renderer, ytd-reel-item-renderer, ytm-shorts-lockup-view-model, ' +
             'ytd-playlist-renderer, ytd-channel-renderer, yt-lockup-view-model, ' +
             'ytm-shorts-lockup-view-model-v2, ytm-video-with-context-renderer, ytm-rich-item-renderer, ' +
             'ytm-compact-video-renderer, ytm-channel-renderer',
    tiktok: '[data-e2e="recommend-list-item-container"], [data-e2e="search_top-item"], ' +
            '[data-e2e="user-post-item"], div[class*="DivItemContainer"]',
    instagram: 'article, div[role="button"][tabindex="0"] > div > div > a[href*="/reel/"], ' +
               'div[style*="flex-direction"] > a[href*="/p/"]',
    twitch: 'article[data-a-target], div[data-target="directory-container"] article, ' +
            'div[data-a-target="video-tower-card"], .tw-tower > div'
  };

  /* What is written on a card: its labels AND its words. A label used to stop
     the words being read at all, so "Like video" on a button hid the caption
     from the check. The pieces are joined with a space: a caption stuck to the
     user's name is one long word that matches nothing.
     innerText would force layout on every card in an infinite feed. */
  function words(el, most) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out = '', n;
    while (out.length < most && (n = walk.nextNode())) {
      var p = n.parentNode && n.parentNode.nodeName;
      if (p === 'SCRIPT' || p === 'STYLE' || p === 'NOSCRIPT') continue;
      if (/\S/.test(n.data)) out += n.data.trim() + ' ';
    }
    return out.slice(0, most);
  }
  function textOf(el) {
    var bits = [], labelled = el.querySelectorAll('[aria-label], [title], img[alt]');
    for (var i = 0; i < labelled.length && i < 60; i++) {
      var n = labelled[i];
      bits.push(n.getAttribute('aria-label') || n.getAttribute('title') || n.getAttribute('alt') || '');
    }
    return words(el, 2000) + bits.join(' ').slice(0, 2000);
  }
  /* The title by itself where the site marks it, because a warning word clears
     a title and not a whole card. */
  var TITLES = {
    youtube: '#video-title, .yt-lockup-metadata-view-model__title, .yt-lockup-metadata-view-model-wiz__title, h3',
    tiktok: '[data-e2e="video-desc"], [data-e2e="browse-video-desc"], [data-e2e="search-card-video-caption"]',
    instagram: 'h1',
    twitch: '[data-a-target="preview-card-titles"], h3, h4'
  };

  /* WHOSE CARD IT IS. A parent's lists are compared with the one who made it
     and nobody else: every /@name on a card used to count, so naming an allowed
     friend in a caption let anything through. The @account and the shown name
     both go along, because parents type either. */
  var AUTHOR = {
    youtube: 'ytd-channel-name, #channel-name, #channel-info, .yt-content-metadata-view-model__metadata-row, .yt-content-metadata-view-model-wiz__metadata-row, ytm-badge-and-byline-renderer',
    tiktok: '[data-e2e="video-author-avatar"], [data-e2e="video-author-uniqueid"], [data-e2e="search-card-user-link"], [data-e2e="search-card-user-unique-id"]',
    instagram: 'header',
    twitch: '[data-a-target="preview-card-channel-link"]'
  };
  var CAPTION = '[data-e2e*="desc"], [data-e2e*="caption"], #description-text, #description, #video-title, ytd-text-inline-expander';
  function account(href) {
    var h = String(href || '').replace(/^https?:\/\/[^/]+/, ''), m;
    if (platform === 'youtube') m = h.match(/^\/(?:@|channel\/|c\/|user\/)([^/?#]+)/);
    else if (platform === 'tiktok') m = h.match(/^\/@([\w.-]+)/);
    else if (platform === 'instagram') { m = h.match(/^\/([\w.]+)\/(?:$|\?|p\/|reel\/|reels\/|tagged)/); if (m && /^(explore|reels?|direct|accounts|p|stories|tv)$/.test(m[1])) m = null; }
    else { m = h.match(/^\/(\w{3,30})(?:[/?#]|$)/); if (m && /^(directory|videos|settings|search|downloads|jobs|turbo|subscriptions|inventory|wallet|drops|prime|store)$/.test(m[1])) m = null; }
    if (!m) return '';
    try { return '@' + decodeURIComponent(m[1]); } catch (e) { return '@' + m[1]; }
  }
  function named(links) {
    var out = [];
    for (var i = 0; i < links.length; i++) {
      var a = account(links[i].getAttribute('href'));
      if (!a) continue;
      if (!out.length) out.push(a);
      if (a === out[0]) { var t = words(links[i], 120).trim(); if (t) out.push(t); }
    }
    return out;
  }
  function authorOf(el) {
    var links = [], i, box = el.querySelectorAll(AUTHOR[platform]);
    for (i = 0; i < box.length && i < 6; i++) {
      if (box[i].closest(CAPTION)) continue;
      if (box[i].matches('a[href]')) links.push(box[i]);
      links.push.apply(links, box[i].querySelectorAll('a[href]'));
      var up = box[i].closest('a[href]'); if (up && el.contains(up)) links.push(up);
    }
    var who = named(links);
    if (!who.length) {
      var all = [].slice.call(el.querySelectorAll('a[href]'), 0, 40);
      if (el.matches('a[href]')) all.unshift(el);
      who = named(all.filter(function (a) { return account(a.getAttribute('href')) && !a.closest(CAPTION); }));
    }
    /* A card with the name and no link to it: "Name • 12K views". */
    if (!who.length && platform === 'youtube' && box[0]) words(box[0], 200).split(/[\u2022\u00b7]/).forEach(function (t) { if (t.trim()) who.push(t.trim()); });
    return who;
  }
  function addressOf(el) {
    var a = el.matches('a[href]') ? el : el.querySelector('a[href*="watch"], a[href*="/shorts/"], a[href*="/video/"], a[href*="/reel/"], a[href*="/p/"], a[href]');
    return a ? a.getAttribute('href').replace(/&(?:t|pp|list|index|si)=[^&]*/g, '') : '';
  }

  /* What each card said when it was judged. These sites keep a card and put a
     new video in it, so "already judged" has to mean "judged with this in it". */
  var judged = new WeakMap();
  function sweep() {
    if (stopped) return;
    if (!on()) {
      unmarkAll();
      settle();
      return;
    }
    var sel = ITEMS[platform];
    if (!sel) return;
    var nodes = document.querySelectorAll(sel);
    for (var i = 0; i < nodes.length; i++) {
      /* One card that cannot be read costs one card, not the page. */
      try { judge(nodes[i], sel); } catch (e) {}
    }
    settle();
  }
  function judge(el, sel) {
      /* A card inside a card is the same video: the outer one answers. */
      if (el.parentElement && el.parentElement.closest(sel)) return;
      var text = textOf(el), who = authorOf(el), sig = text + '\n' + who.join('\n');
      var was = judged.get(el);
      if (was && was.sig === sig) {
        /* These sites also rewrite a card's classes, which takes ours off. */
        if (was.blocked) { mark(el, true); hushIn(el); }
        return;
      }
      var t = el.querySelector(TITLES[platform]), title = t ? words(t, 600) || t.getAttribute('title') || '' : '';
      var verdict = F.check({ platform: platform, title: title.trim() || text, channel: who, description: title.trim() ? text : '', category: filedUnder(el) }, settings);
      judged.set(el, { sig: sig, blocked: verdict.blocked });
      el.setAttribute('data-ncfs', verdict.blocked ? 'blocked' : 'ok');
      mark(el, verdict.blocked);
      if (verdict.blocked) {
        hushIn(el);
        report({ category: verdict.category, label: verdict.label, rule: verdict.rule, where: 'feed' }, addressOf(el) || text);
      }
  }
  /* What Twitch files it under. The address says it in English in every language. */
  function filed(a) {
    var m = a && String(a.getAttribute('href') || '').match(/\/directory\/(?:category|game)\/([^/?#]+)/);
    if (!m) return a ? a.textContent : '';
    try { return decodeURIComponent(m[1]).replace(/-/g, ' '); } catch (e) { return a.textContent; }
  }
  function filedUnder(el) {
    if (platform !== 'twitch') return '';
    return filed(el.querySelector('[data-a-target="preview-card-game-link"]'));
  }

  /* ==========================================================================
     The page itself — the backstop

     If a child opens a blocked video directly, the feed sweep never sees it.
     This reads the page title and the channel name and covers the whole
     viewport if they match.

     Only from the part of the page that shows the opened video. These sites
     keep the feed in the document behind it, and the first name or caption
     found anywhere was usually another card's: one blocked caption at the top
     covered all of TikTok, and an always-allowed channel at the top of the feed
     let every video through.
     ========================================================================== */
  function showing(sel) {
    var all = document.querySelectorAll(sel), seen = [];
    for (var i = 0; i < all.length; i++) {
      var r = all[i].getBoundingClientRect();
      if (r.width && r.height) seen.push({ el: all[i], on: r.bottom > 0 && r.top < innerHeight });
    }
    var here = seen.filter(function (x) { return x.on; });
    return (here.length ? here : seen).map(function (x) { return x.el; });
  }
  /* The description tag belongs to the page that was loaded; after a move
     inside the site it still describes the old one. */
  var firstUrl = location.href, moved = false;
  function meta(sel) {
    if (moved || location.href !== firstUrl) { moved = true; return ''; }
    var m = document.querySelector(sel);
    return m ? String(m.content || '').slice(0, 600) : '';
  }
  function pageInfo() {
    var t = (document.title || '').replace(/^\(\d+\+?\)\s*/, ''), path = location.pathname, me = account(path), d, a;
    if (platform === 'youtube') {
      if (me) {
        showing('#channel-handle, #page-header span').forEach(function (e) { var x = e.textContent.trim(); if (/^@\S+$/.test(x)) me = [].concat(me, x); });
        return { title: t, channel: [].concat(me, t.replace(/ - YouTube$/, '')), description: meta('meta[name="description"]') };
      }
      if (/^\/shorts\//.test(path)) {
        var act = document.querySelector('ytd-reel-video-renderer[is-active]') ? 'ytd-reel-video-renderer[is-active] ' : '';
        a = showing(['ytd-reel-player-overlay-renderer', 'yt-reel-channel-bar-view-model', 'reel-player-header-renderer', '#channel-info', 'ytm-reel-player-overlay-renderer'].map(function (x) { return act + x + ' a[href]'; }).join(', '));
        return { title: t, channel: named(a), description: meta('meta[name="description"]') };
      }
      if (/^\/(?:watch|live\/)/.test(path)) {
        a = showing('ytd-video-owner-renderer a[href], #owner a[href], #upload-info a[href], ytm-slim-owner-renderer a[href]');
        d = showing('ytd-watch-metadata #description, #description-inline-expander, ytm-expandable-video-description-body-renderer')[0];
        return { title: t, channel: named(a), description: (d ? words(d, 600) : '') + ' ' + meta('meta[name="description"]') };
      }
      return { title: t };
    }
    if (platform === 'twitch') {
      d = showing('[data-a-target="stream-title"], h2[title]')[0];
      var cat = showing('[data-a-target="stream-game-link"]')[0];
      if (!me && /^\/videos\//.test(path)) me = named(showing('.channel-info-content a[href]'));
      if (!me && !d) return { title: t };
      return { title: (d ? d.textContent : '') + ' ' + t, channel: [].concat(me || []),
        category: filed(cat) };
    }
    if (platform === 'tiktok') {
      /* In a feed the card is hidden, not the site: its caption is no page. */
      if (/^\/@[^/]+\/(?:video|photo)\//.test(path)) {
        d = showing('[data-e2e="browse-video-desc"]')[0] || showing('[data-e2e="video-desc"]')[0];
        return { title: (d ? words(d, 1000) : '') + ' ' + t, channel: [me].concat(showing('[data-e2e="browse-username"], [data-e2e="browser-nickname"]').slice(0, 2).map(function (e) { return words(e, 80).split('\u00b7')[0].trim(); })) };
      }
      return me ? { title: t, channel: [me] } : { title: /^\/(?:tag|search|music|discover)\b/.test(path) ? t : '' };
    }
    if (/^\/(?:[\w.]+\/)?(?:p|reels?|tv)\/[^/]+/.test(path)) {
      var who = me ? [me] : named(showing('[role="dialog"] header a[href], article header a[href], main header a[href]'));
      if (!who.length) { var own = account(meta('meta[property="og:url"]')); if (own) who = [own]; }
      d = showing('[role="dialog"] h1, article h1, main h1')[0];
      return { title: (d ? words(d, 1000) : meta('meta[property="og:title"]')) + ' ' + t, channel: who };
    }
    return me ? { title: meta('meta[property="og:title"]') + ' ' + t, channel: [me] } : { title: t };
  }

  var covered = false, card = null, coveredFor = '', last = {};
  /* ONE ANSWER FOR THE WHOLE PAGE. The page and the search were asked apart,
     and the later "this page is fine" took the cover off a search that was
     not. */
  function look() {
    if (stopped) return;
    if (!on()) { uncover(); return; }
    var info = pageInfo();
    info.platform = platform;
    /* Asked several times a second while a page is being built, and the answer
       is nearly always the same one. */
    var key = JSON.stringify(info) + location.href, v = last.key === key && last.by === settings ? last.v : null;
    if (!v) {
      v = F.check(info, settings);
      if (!v.blocked) { var s = searchVerdict(); if (s) v = s; }
      last = { key: key, by: settings, v: v };
    }
    if (v.blocked) cover(v); else uncover();
  }

  /* NOTHING PLAYS BEHIND IT. Pausing once was not enough: these players start
     again by themselves a moment later. Every start is caught while the cover
     is up, and what we silenced gets its sound back afterwards. The same for a
     card that is hidden: out of sight, it went on playing with its sound. */
  var hushed = [];
  function silent(m) { return covered || !!(m.closest && m.closest(MARKED)); }
  function hush(m) {
    try {
      m.pause();
      if (!m.muted) { m.muted = true; if (hushed.indexOf(m) < 0) hushed.push(m); }
    } catch (e) {}
  }
  function hushIn(el) { el.querySelectorAll('video, audio').forEach(function (m) { if (!m.paused || !m.muted) hush(m); }); }
  function hushAll() { document.querySelectorAll('video, audio').forEach(hush); }
  function settle() {
    hushed = hushed.filter(function (m) {
      if (silent(m)) return true;
      try { m.muted = false; } catch (e) {}
      return false;
    });
  }
  ['play', 'playing', 'timeupdate', 'volumechange'].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      var m = e.target;
      if (!stopped && m && m.pause && (!m.paused || !m.muted) && silent(m)) hush(m);
    }, true);
  });

  function cover(v) {
    var why = v.label || 'a blocked category';
    /* Said again when the reason changes, and put back when somebody takes it
       out of the page. */
    if (covered && card && card.isConnected && coveredFor === why) return;
    report({ category: v.category, label: v.label, rule: v.rule, where: 'page' }, location.href);
    covered = true;
    coveredFor = why;
    hushAll();
    /* In full screen only that element is drawn, so the cover was behind a
       frozen picture. */
    if (document.fullscreenElement) { try { document.exitFullscreen().catch(function () {}); } catch (e) {} }

    var l = W.lang(settings), say = function (t, x) { return x === undefined ? W.say(l, t) : W.say(l, t, x); };
    var parts = say('This page matched {1} in your family settings.').split('{1}');
    if (!card) { card = document.createElement('div'); card.className = 'ncfs-cover'; }
    card.innerHTML =
      '<div class="ncfs-card">' +
        '<div class="ncfs-mark">NovaClip</div>' +
        '<h1>' + esc(say('Blocked')) + '</h1>' +
        '<p>' + esc(parts[0]) + '<b>' + esc(say(why)) + '</b>' + esc(parts[1] || '') + '</p>' +
        helpFor(v.category, say) +
        '<p class="ncfs-small">' + esc(say('A parent can change this in the NovaClip Family Dashboard.')) + '</p>' +
        '<button class="ncfs-back">' + esc(say('Go back')) + '</button>' +
      '</div>';
    card.querySelector('.ncfs-back').addEventListener('click', function () { history.length > 1 ? history.back() : (location.href = 'about:blank'); });
    if (!card.isConnected) document.documentElement.appendChild(card);
  }

  /* A closed door is the wrong answer to somebody who is hurting, so on these two
     covers there is always somebody to call. The numbers are the ones the site
     gives (socials.html, Safe harbour). */
  function helpFor(category, say) {
    var on = category === 'self_harm' ? say('You are not alone') : category === 'adult' ? say('Is somebody threatening you, or asking for pictures?') : '';
    if (!on) return '';
    return '<div class="ncfs-help"><h2>' + esc(on) + '</h2>' +
      '<p>' + esc(category === 'adult' ? say('It is not your fault. Do not send anything more, keep the messages, and tell an adult you trust today.')
        : say('If you or a friend is hurting, tell an adult you trust today. These are free, and people answer:')) + '</p>' +
      '<p><b>Indonesia:</b> ' + esc(say('119, then extension 8 (Healing119). In danger now: 112.')) + '<br><b>Portugal:</b> ' + esc(say('1411, day or night. In danger now: 112.')) + '</p>' +
      '<a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer">' + esc(say('Find a free helpline in any country')) + '</a></div>';
  }

  function uncover() {
    covered = false;
    coveredFor = '';
    if (card) card.remove();
    settle();
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* ==========================================================================
     Search terms

     A child who searches "thinspo" should not see the results page at all,
     and this is the one surface where blocking is unambiguous. A hashtag page
     is a search by another name.
     ========================================================================== */
  function searchVerdict() {
    /* Missing means yes: rules saved by an older version have no word on it. */
    if (settings.safeSearch === false) return null;
    var q = new URLSearchParams(location.search);
    var term = q.get('search_query') || q.get('q') || q.get('term') || '';
    var tag = location.pathname.match(/^\/(?:tag|hashtag|explore\/tags|directory\/(?:category|game))\/([^/]+)/);
    if (!term && tag) { try { term = decodeURIComponent(tag[1]); } catch (e) { term = tag[1]; } term = term.replace(/-/g, ' '); }
    if (!term) return null;
    var v = F.check({ platform: platform, title: term, category: /^\/directory\//.test(location.pathname) ? term : '' }, settings);
    return v.blocked ? v : null;
  }

  /* ==========================================================================
     Keeping up with a single-page app
     ========================================================================== */
  /* The page is looked at with every sweep, not only when its address or title
     changes: on a slow connection the channel's name arrives seconds later. */
  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(function () { queued = false; sweep(); look(); }, 150);
  }

  var lastUrl = location.href, lastTitle = document.title;
  function start() {
    sweep();
    look();

    watcher = new MutationObserver(function () {
      if (location.href !== lastUrl || document.title !== lastTitle) {
        lastUrl = location.href;
        lastTitle = document.title;
        look();
      }
      schedule();
    });
    watcher.observe(document, { childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ['href', 'title', 'aria-label', 'alt', 'hidden', 'is-active'] });

    /* Titles arrive late on all four, and a page can move without changing
       anything we watch. A few cheap re-checks catch that without polling
       forever. */
    [800, 2000, 4000].forEach(function (ms) { setTimeout(look, ms); });
  }
})();
