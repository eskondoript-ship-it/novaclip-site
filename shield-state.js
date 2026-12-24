/* IS THE FAMILY SHIELD HERE, AND WHAT IS IT DOING? One answer for the two pages
   that tell a parent: shield.html and the Family Dashboard.

   Both used to go by an ID remembered from the day it was installed. Taken out
   of the browser since, or never in this one, it was still "installed and
   paired", and a rule saved on this page was "active shielding" whether or not
   anything had ever received it. Now the shield is asked, each time.

   ncShieldState() gives { here, id, asked, hasPin, fromParent, enabled, version }.
   `asked` is false for a shield too old to answer. */
(function () {
  function present(ms) {
    return new Promise(function (yes) {
      var done = false, end = function (id) { if (!done) { done = true; removeEventListener('message', hear); yes(id || ''); } };
      function hear(e) {
        if (e.source === window && e.origin === location.origin && e.data && e.data.source === 'novaclip-family-shield') end(String(e.data.id || ''));
      }
      addEventListener('message', hear);
      window.postMessage({ source: 'novaclip-shield-probe' }, location.origin);
      setTimeout(function () { end(document.documentElement.getAttribute('data-nc-shield')); }, ms);
    });
  }
  window.ncShieldState = async function () {
    var id = (await present(900)).toLowerCase();
    if (!/^[a-p]{32}$/.test(id)) return { here: false };
    var r = await new Promise(function (yes) {
      try { chrome.runtime.sendMessage(id, { type: 'ncfs-status' }, function (x) { void chrome.runtime.lastError; yes(x); }); } catch (e) { yes(null); }
      setTimeout(yes, 1500);
    });
    if (!r || !r.ok) return { here: true, id: id, asked: false };
    return { here: true, id: id, asked: true, hasPin: !!r.hasPin, fromParent: !!r.fromParent, enabled: r.enabled !== false, version: String(r.version || '') };
  };
})();
