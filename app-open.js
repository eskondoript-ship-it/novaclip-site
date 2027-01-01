/* NOVACLIP — THE INSTALLED APP: FILES IN, AND THE EDITOR KEPT FOR OFFLINE
 * ===========================================================================
 * Asked for: "make the app version work more powerfully".
 *
 * Three ways a file can arrive that are not the Upload button, and all three
 * end in the same place — the editor's own file input, so the file goes
 * through exactly what an upload goes through, the upload check included:
 *
 *   1. "Open with NovaClip" on a computer (manifest file_handlers). The
 *      browser hands the files to window.launchQueue.
 *   2. "Share" on a phone (manifest share_target). sw.js puts the files in a
 *      cache on this device and sends the app to editor.html?shared=1.
 *   3. Nothing else. There is no upload anywhere in this file.
 *
 * And one thing for the home page: when NovaClip is running as an installed
 * app, the editor's files are fetched once in the background, so the editor
 * opens with no connection. Not on a data-saver connection, and not in an
 * ordinary browser tab, where nobody asked for that much to be downloaded.
 */
(function () {
  'use strict';
  if (window.NC_APP_OPEN) return;
  var isEditor = /(^|\/)editor(\.html)?$/i.test(location.pathname);

  function installed() {
    try {
      return matchMedia('(display-mode: standalone)').matches ||
             matchMedia('(display-mode: window-controls-overlay)').matches ||
             navigator.standalone === true;
    } catch (e) { return false; }
  }

  /* The editor's first file input is its Upload. Setting its files and firing
     change is the same event a person picking files causes. */
  function give(files) {
    files = [].slice.call(files || []).filter(function (f) { return f && f.size; });
    if (!files.length) return Promise.resolve(0);
    return new Promise(function (done) {
      var tries = 0;
      (function wait() {
        var input = document.querySelector('input[type=file]');
        if (window.__ncStore && input) {
          try {
            var dt = new DataTransfer();
            files.forEach(function (f) { dt.items.add(f); });
            input.files = dt.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
            done(files.length);
          } catch (e) { done(0); }
          return;
        }
        if (++tries > 240) { done(0); return; }
        setTimeout(wait, 250);
      })();
    });
  }

  function fromShare() {
    if (!/[?&]shared=1/.test(location.search) || !window.caches) return;
    caches.open('novaclip-share').then(function (cache) {
      return cache.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) {
          return cache.match(k).then(function (res) {
            var name = 'shared';
            try { name = decodeURIComponent(res.headers.get('X-Name') || 'shared'); } catch (e) {}
            var type = res.headers.get('Content-Type') || '';
            return res.blob().then(function (b) { return new File([b], name, { type: type }); });
          });
        })).then(function (files) {
          return give(files).then(function () {
            keys.forEach(function (k) { cache.delete(k); });
          });
        });
      });
    }).catch(function () {});
    /* So a reload does not look for files that are gone. */
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }

  function fromOpenWith() {
    if (!('launchQueue' in window) || !window.launchQueue.setConsumer) return;
    window.launchQueue.setConsumer(function (params) {
      if (!params || !params.files || !params.files.length) return;
      Promise.all([].map.call(params.files, function (h) {
        return h.getFile().catch(function () { return null; });
      })).then(give);
    });
  }

  /* Once a day at most, and only for the installed app. */
  function keepEditor() {
    if (!installed() || !navigator.serviceWorker || !navigator.onLine) return;
    var c = navigator.connection;
    if (c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ''))) return;
    var day = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem('nc_editor_kept') === day) return; } catch (e) {}
    fetch('/editor.html').then(function (r) { return r.ok ? r.text() : ''; }).then(function (html) {
      if (!html) return;
      var paths = ['/editor.html'], seen = {}, m;
      var re = /<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"'#?]+\.(?:js|css))["']/gi;
      while ((m = re.exec(html))) {
        var p = m[1];
        if (/^(https?:)?\/\//.test(p)) continue;
        if (p[0] !== '/') p = '/' + p;
        if (!seen[p]) { seen[p] = 1; paths.push(p); }
      }
      return navigator.serviceWorker.ready.then(function (reg) {
        if (!reg.active) return;
        for (var i = 0; i < paths.length; i += 70) {
          reg.active.postMessage({ type: 'KEEP', paths: paths.slice(i, i + 70) });
        }
        try { localStorage.setItem('nc_editor_kept', day); } catch (e) {}
      });
    }).catch(function () {});
  }

  if (isEditor) { fromOpenWith(); fromShare(); }
  else {
    var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 4000); };
    if (document.readyState === 'complete') idle(keepEditor);
    else window.addEventListener('load', function () { idle(keepEditor); });
  }

  window.NC_APP_OPEN = { give: give, installed: installed, keepEditor: keepEditor };
})();
