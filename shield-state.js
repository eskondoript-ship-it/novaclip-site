/* IS THE FAMILY SHIELD HERE, AND WHAT IS IT DOING? One answer for the two pages
   that tell a parent: shield.html and the Family Dashboard.

   Both used to go by an ID remembered from the day it was installed. Taken out
   of the browser since, or never in this one, it was still "installed and
   paired", and a rule saved on this page was "active shielding" whether or not
   anything had ever received it. Now the shield is asked, each time.

   ncShieldState() gives { here, id, ids, asked, old, hasPin, fromParent, enabled,
   live, touched, settings, version }.
     asked     false for a shield too old to answer
     old       older than the one this site hands out
     ids       every shield in this browser: a second download is a second one
     live      something is really being filtered: it is on, for at least one
               site, with at least one thing to look for
     touched   the rules in it were changed by something other than the dashboard
     settings  the rules in force, so that nobody saves an old copy over them */
(function () {
  /* The version in extension/manifest.json. A shield installed from a folder
     never updates by itself, so the page has to say when there is a newer one. */
  var NOW = '1.4.0';
  function older(v) {
    var a = String(v || '0').split('.'), b = NOW.split('.');
    for (var i = 0; i < 3; i++) { var d = (parseInt(a[i], 10) || 0) - (parseInt(b[i], 10) || 0); if (d) return d < 0; }
    return false;
  }
  function present(ms) {
    return new Promise(function (yes) {
      var ids = [], soon = 0;
      function add(id) { id = String(id || '').toLowerCase(); if (/^[a-p]{32}$/.test(id) && ids.indexOf(id) < 0) ids.push(id); }
      function end() { removeEventListener('message', hear); add(document.documentElement.getAttribute('data-nc-shield')); yes(ids); }
      function hear(e) {
        if (e.source !== window || e.origin !== location.origin || !e.data || e.data.source !== 'novaclip-family-shield') return;
        add(e.data.id);
        /* a moment more, for a second one */
        if (!soon) { soon = 1; clearTimeout(last); last = setTimeout(end, 250); }
      }
      addEventListener('message', hear);
      window.postMessage({ source: 'novaclip-shield-probe' }, location.origin);
      var last = setTimeout(end, ms);
    });
  }
  function ask(id) {
    return new Promise(function (yes) {
      try { chrome.runtime.sendMessage(id, { type: 'ncfs-status' }, function (x) { void chrome.runtime.lastError; yes(x); }); } catch (e) { yes(null); }
      setTimeout(yes, 1500);
    }).then(function (r) {
      if (!r || !r.ok) return { here: true, id: id, asked: false, old: true };
      var s = r.settings || null, sites = r.platforms || (s && s.platforms);
      return { here: true, id: id, asked: true, old: older(r.version), hasPin: !!r.hasPin, fromParent: !!r.fromParent, enabled: r.enabled !== false,
        live: r.enabled !== false && (!sites || ['youtube', 'tiktok', 'instagram', 'twitch'].some(function (p) { return sites[p] !== false; })) &&
          (!s || !!((s.categories || []).length || (s.block || []).length)),
        touched: r.touched === true, settings: s, version: String(r.version || '') };
    });
  }
  window.ncShieldState = async function () {
    var ids = await present(900);
    if (!ids.length) return { here: false, ids: [] };
    var all = await Promise.all(ids.map(ask));
    /* The one a parent set up comes first. */
    var worth = function (s) { return (s.old ? 0 : 4) + (s.hasPin ? 2 : 0) + (s.fromParent ? 1 : 0); };
    all.sort(function (a, b) { return worth(b) - worth(a); });
    all[0].ids = ids;
    return all[0];
  };
})();
