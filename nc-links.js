/* ============================================================================
   nc-links.js — WHERE ELSE NOVACLIP IS
   ============================================================================
   The row of links to NovaClip's own accounts: the two YouTube channels, the
   Roblox game, X and Discord. It is shown in the footer of the home page and
   of Socials.

   THE ADDRESSES ARE IN ONE PLACE, the list just below. To add or change one,
   put the full address between the quotes on its line and nothing else needs
   touching. A line whose address is empty is simply not shown, so nobody is
   ever sent to a page that is not there.

   An address is only shown if it is an https:// address on the site it says
   it is (youtube.com for YouTube, roblox.com for Roblox, and so on). A typing
   mistake, or an address pasted on the wrong line, shows nothing rather than
   sending a child somewhere else.

   Every one of them opens in a new tab and is marked noopener noreferrer, so
   the other site learns nothing about the page it was opened from.
   ============================================================================ */
(function () {
  'use strict';

  var LINKS = [
    { id: 'youtube',      name: 'YouTube', what: 'NovaClip',        whatId: 'NovaClip',
      url: 'https://www.youtube.com/channel/UC_qm_Rr3ABqg9aMnT-n4d8w',
      hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com'] },
    { id: 'youtube-game', name: 'YouTube', what: 'the Roblox game', whatId: 'game Roblox',
      url: 'https://www.youtube.com/channel/UCebGko6YQ-Ud6DKZTOcrKjw',
      hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com'] },
    { id: 'roblox',       name: 'Roblox',  what: 'play NovaClip',   whatId: 'mainkan NovaClip',
      url: 'https://www.roblox.com/games/137330312527051/NovaClip',
      hosts: ['roblox.com', 'www.roblox.com', 'ro.blox.com'] },
    { id: 'x',            name: 'X',       what: '',                whatId: '',
      url: '',
      hosts: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'] },
    { id: 'discord',      name: 'Discord', what: '',                whatId: '',
      url: 'https://discord.gg/jnMJj8jYa',
      hosts: ['discord.gg', 'discord.com', 'www.discord.com'] }
  ];

  /* Plain shapes, drawn here so that nothing is fetched from anybody. */
  var ICON = {
    youtube: "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><rect x='2' y='5' width='20' height='14' rx='4' fill='currentColor'/><path d='M10 9v6l5-3z' fill='#0b0d17'/></svg>",
    roblox: "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><path d='M6.2 2.5l15.3 3.7-3.7 15.3L2.5 17.8z' fill='currentColor'/><path d='M10.4 9.5l4.1 1-1 4.1-4.1-1z' fill='#0b0d17'/></svg>",
    x: "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><path d='M4 4l16 16M20 4L4 20' stroke='currentColor' stroke-width='2.6' stroke-linecap='round' fill='none'/></svg>",
    discord: "<svg viewBox='0 0 24 24' width='18' height='18' aria-hidden='true'><path d='M5 6.5C8 4.9 16 4.9 19 6.5c1.8 3 2.7 6.3 2.5 10.4-1.7 1.3-3.3 2.1-5 2.6l-1.2-2c-2.2.6-4.4.6-6.6 0l-1.2 2c-1.7-.5-3.3-1.3-5-2.6C2.3 12.8 3.2 9.5 5 6.5z' fill='currentColor'/><circle cx='9' cy='12.5' r='1.7' fill='#0b0d17'/><circle cx='15' cy='12.5' r='1.7' fill='#0b0d17'/></svg>"
  };
  ICON['youtube-game'] = ICON.youtube;

  function indonesian() {
    try { return (localStorage.getItem('nc_lang') || '') === 'id'; } catch (e) { return false; }
  }
  /* The address, if it is one this line may hold; otherwise ''. */
  function good(link) {
    var u;
    try { u = new URL(String(link.url || '').trim()); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    if (link.hosts.indexOf(u.hostname.toLowerCase()) < 0) return '';
    /* Discord: an INVITE, not the address of a channel. discord.com/channels/…
       is what the address bar shows when you are already in the server; for
       everybody else it opens a page that says they have no access. */
    if (link.id === 'discord' && u.hostname.toLowerCase() !== 'discord.gg' && !/^\/invite\/[\w-]+\/?$/.test(u.pathname)) return '';
    return u.href;
  }

  var CSS =
    '.nc-find{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 0;padding:0;list-style:none;width:100%}' +
    '.nc-find .nc-find-h{font:800 11px/1 Inter,system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;opacity:.9;margin-right:4px}' +
    '.nc-find a{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:6px 14px;border-radius:999px;' +
      'border:1px solid rgba(127,127,160,.38);background:rgba(127,127,160,.1);color:inherit;text-decoration:none;' +
      'font:700 13px/1.2 Inter,system-ui,sans-serif;max-width:100%}' +
    '.nc-find a:hover,.nc-find a:focus-visible{border-color:#00F0FF;color:#00F0FF;outline:none}' +
    '.nc-find a small{font:600 11px/1.2 Inter,system-ui,sans-serif;opacity:.72}' +
    '.nc-find svg{flex:none}';

  /* Built as elements, with the words put in as text, so there is nothing to
     escape: only the icons above are HTML, and they are fixed. */
  function row() {
    var id = indonesian(), nav = document.createElement('nav'), n = 0;
    nav.className = 'nc-find';
    nav.setAttribute('aria-label', id ? 'NovaClip di tempat lain' : 'NovaClip elsewhere');
    var h = document.createElement('span');
    h.className = 'nc-find-h'; h.textContent = id ? 'Temukan NovaClip' : 'Find NovaClip';
    nav.appendChild(h);
    LINKS.forEach(function (l) {
      var href = good(l);
      if (!href) return;
      var what = id ? l.whatId : l.what, a = document.createElement('a');
      a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.setAttribute('data-nc-link', l.id);
      a.setAttribute('aria-label', l.name + (what ? ' — ' + what : '') + (id ? ' (dibuka di tab baru)' : ' (opens in a new tab)'));
      a.innerHTML = ICON[l.id] || '';
      var t = document.createElement('span');
      t.appendChild(document.createTextNode(l.name));
      if (what) { var sm = document.createElement('small'); sm.textContent = what; t.appendChild(document.createTextNode(' ')); t.appendChild(sm); }
      a.appendChild(t); nav.appendChild(a); n++;
    });
    return n ? nav : null;
  }

  function paint() {
    try {
      if (!document.getElementById('nc-find-css')) {
        var st = document.createElement('style');
        st.id = 'nc-find-css'; st.textContent = CSS;
        document.head.appendChild(st);
      }
      var spots = Array.prototype.slice.call(document.querySelectorAll('[data-nc-links]'));
      /* Socials builds its own footer in teenverse.js; the row goes in it. */
      var tv = document.querySelector('.tv-foot .in');
      if (tv && !tv.querySelector('[data-nc-links]')) {
        var d = document.createElement('div');
        d.setAttribute('data-nc-links', '');
        var fine = tv.querySelector('.fine');
        if (fine) tv.insertBefore(d, fine); else tv.appendChild(d);
        spots.push(d);
      }
      spots.forEach(function (el) {
        while (el.firstChild) el.removeChild(el.firstChild);
        var r = row();
        if (r) el.appendChild(r);
      });
    } catch (e) { /* a row of links is never worth breaking a page for */ }
  }

  /* For the tests, and for trying an address before it is written in above. */
  window.ncLinks = {
    list: function () { return LINKS.map(function (l) { return { id: l.id, url: good(l) }; }); },
    set: function (patch) {
      LINKS.forEach(function (l) { if (patch && Object.prototype.hasOwnProperty.call(patch, l.id)) l.url = String(patch[l.id] || ''); });
      paint();
    }
  };

  function start() {
    paint();
    /* Socials puts its footer in after this has run (it waits for the visitor's
       age and name first), so the row is added when the footer arrives. */
    var app = document.getElementById('tvApp');
    if (app && !document.querySelector('.tv-foot [data-nc-links]') && typeof MutationObserver === 'function') {
      var mo = new MutationObserver(function () {
        if (!document.querySelector('.tv-foot .in')) return;
        if (!document.querySelector('.tv-foot [data-nc-links]')) paint();
      });
      mo.observe(app, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
