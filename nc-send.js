/* NOVACLIP — SEND TO: ONE TOOL HANDS ITS WORK TO THE NEXT
 * ===========================================================================
 * Asked for: "make the whole site like an ecosystem, you can send everything
 * to everywhere... sending from the editor to Hype Lab".
 *
 * Until now the only road between two tools was the Downloads folder: export
 * in the editor, find the file, open Hype Lab, choose the file again. This is
 * that road without the file manager.
 *
 * HOW
 * A tray in IndexedDB on this device, one slot per destination. The sender
 * puts a file in the slot and opens the destination; the destination finds
 * it, feeds it to ITS OWN file input — so it is treated exactly like a file
 * somebody chose — and empties the slot. Nothing is uploaded, nothing leaves
 * the device, and a slot older than an hour is thrown away.
 *
 * Its own database for the reason nc-handoff.js gives: a second store in
 * somebody else's database is a version bump they do not know about.
 *
 * ADDING A TOOL
 * One row in DEST: where it lives, and how to find its file input. Then call
 * NC_SEND.offer(file) wherever that tool finishes something.
 */
(function () {
  'use strict';
  if (window.NC_SEND) return;
  var DB = 'novaclip-send', STORE = 'tray', MAX_AGE = 3600 * 1000;

  var DEST = {
    editor: { label: 'Editor', id: 'Editor', url: 'editor.html', takes: /^(video|audio|image)\//,
              here: function () { return /(^|\/)editor(\.html)?$/i.test(location.pathname); },
              input: function () { return window.__ncStore ? document.querySelector('input[type=file]') : null; } },
    hype:   { label: 'Hype Lab', id: 'Lab Hype', url: 'hype.html', takes: /^video\//,
              here: function () { return /(^|\/)hype(\.html)?$/i.test(location.pathname); },
              input: function () { return document.getElementById('file'); } },
    post:   { label: 'Post everywhere', id: 'Posting ke semua', url: 'trends.html#/post', takes: /^video\//,
              here: function () { return /(^|\/)trends(\.html)?$/i.test(location.pathname); },
              input: function () { return document.getElementById('peFile'); } }
  };

  function idWords() { try { return (document.documentElement.lang || '').slice(0, 2) === 'id'; } catch (e) { return false; } }
  function name(d) { return idWords() ? DEST[d].id : DEST[d].label; }

  function open() {
    return new Promise(function (ok, no) {
      var r;
      try { r = indexedDB.open(DB, 1); } catch (e) { no(e); return; }
      r.onupgradeneeded = function () { r.result.createObjectStore(STORE); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = function () { no(r.error); };
    });
  }
  function tx(mode, fn) {
    return open().then(function (db) {
      return new Promise(function (ok, no) {
        var t = db.transaction(STORE, mode), out = fn(t.objectStore(STORE));
        t.oncomplete = function () { db.close(); ok(out && out.result); };
        t.onerror = t.onabort = function () { db.close(); no(t.error); };
      });
    });
  }

  function top() { try { return window.top.location.href ? window.top : window; } catch (e) { return window; } }

  /* Put it in the slot and go there. */
  function to(dest, file, from) {
    var d = DEST[dest];
    if (!d || !file) return Promise.resolve(false);
    var rec = { blob: file, name: file.name || 'novaclip-video.mp4', type: file.type || 'video/mp4', at: Date.now(), from: from || '' };
    return tx('readwrite', function (s) { return s.put(rec, dest); }).then(function () {
      var w = top();
      var base = w.location.href.replace(/[^\/]*([?#].*)?$/, '');
      w.location.href = base + d.url;
      /* Same page, different panel (Studio): the address changes and nothing
         reloads, so look now as well. */
      setTimeout(function () { try { (w.NC_SEND || window.NC_SEND).arrive(); } catch (e) {} }, 400);
      return true;
    }).catch(function () { return false; });
  }

  /* Anything waiting for the tool on this page? */
  var busy = false;
  function arrive() {
    if (busy) return;
    var mine = Object.keys(DEST).filter(function (k) { return DEST[k].here(); });
    if (!mine.length) return;
    busy = true;
    var left = mine.length;
    function done() { if (--left <= 0) busy = false; }
    mine.forEach(function (k) {
      tx('readonly', function (s) { return s.get(k); }).then(function (rec) {
        if (!rec) { done(); return; }
        if (Date.now() - rec.at > MAX_AGE) { tx('readwrite', function (s) { return s.delete(k); }); done(); return; }
        var tries = 0;
        (function wait() {
          var input = DEST[k].input();
          if (input) {
            try {
              var dt = new DataTransfer();
              dt.items.add(new File([rec.blob], rec.name, { type: rec.type }));
              input.files = dt.files;
              input.dispatchEvent(new Event('change', { bubbles: true }));
              tx('readwrite', function (s) { return s.delete(k); });
              say((idWords() ? 'Diterima: ' : 'Received: ') + rec.name);
            } catch (e) {}
            done(); return;
          }
          if (++tries > 120) { done(); return; }     /* 30 seconds */
          setTimeout(wait, 250);
        })();
      }).catch(done);
    });
  }

  /* --------------------------------------------------------------- the card */
  function css() {
    if (document.getElementById('ncsend-css')) return;
    var s = document.createElement('style');
    s.id = 'ncsend-css';
    s.textContent =
      '.ncsend{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:99960;' +
        'width:min(420px,calc(100vw - 20px));box-sizing:border-box;padding:13px 14px;border-radius:14px;' +
        'background:#12141c;color:#EAF2FF;border:1px solid rgba(255,255,255,.16);' +
        'box-shadow:0 14px 40px rgba(0,0,0,.55);font:500 13.5px/1.4 system-ui,sans-serif}' +
      '.ncsend b{display:block;font-size:14px;margin-bottom:2px}' +
      '.ncsend small{display:block;color:#9aa3b8;margin-bottom:10px;font-size:12px}' +
      '.ncsend .r{display:flex;flex-wrap:wrap;gap:8px}' +
      '.ncsend button{font:inherit;font-weight:700;cursor:pointer;border-radius:10px;padding:9px 13px;min-height:40px;' +
        'border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.07);color:#EAF2FF}' +
      '.ncsend button.go{background:#7C5CFF;border-color:#7C5CFF;color:#fff}' +
      '.ncsend button.x{margin-left:auto;background:none;border-color:transparent;color:#9aa3b8}' +
      '.ncsend.tiny{padding:10px 14px;width:auto;max-width:calc(100vw - 20px)}' +
      /* Clear of the Help bubble, which sits in the bottom corner on a phone. */
      '@media (max-width:760px){.ncsend{bottom:86px}}';
    (document.head || document.documentElement).appendChild(s);
  }
  function clear() { var o = document.querySelector('.ncsend'); if (o) o.remove(); }
  function say(msg) {
    css(); clear();
    var c = document.createElement('div');
    c.className = 'ncsend tiny'; c.setAttribute('role', 'status'); c.textContent = msg;
    document.body.appendChild(c);
    setTimeout(function () { if (c.parentNode) c.remove(); }, 3500);
  }

  /* "You made this. Where next?" Shown by a tool when it finishes a file. */
  function offer(file, from) {
    if (!file || !window.indexedDB) return;
    css(); clear();
    var ind = idWords();
    var c = document.createElement('div');
    c.className = 'ncsend'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-label', ind ? 'Kirim ke' : 'Send to');
    var h = document.createElement('b'); h.textContent = ind ? 'Videomu sudah tersimpan. Kirim ke mana?' : 'Your video is saved. Send it on?';
    var p = document.createElement('small'); p.textContent = ind ? 'Tetap di perangkat ini. Tidak ada yang diunggah.' : 'It stays on this device. Nothing is uploaded.';
    var r = document.createElement('div'); r.className = 'r';
    Object.keys(DEST).forEach(function (k, i) {
      if (k === from || !DEST[k].takes.test(file.type || 'video/mp4')) return;
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = name(k); if (!r.children.length) b.className = 'go';
      b.onclick = function () { b.disabled = true; to(k, file, from); };
      r.appendChild(b);
    });
    if (!r.children.length) return;
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'x'; x.textContent = ind ? 'Tutup' : 'Close';
    x.onclick = clear;
    r.appendChild(x);
    c.appendChild(h); c.appendChild(p); c.appendChild(r);
    document.body.appendChild(c);
  }

  /* The editor's export calls this with what it just saved (editor.html). */
  window.__ncExported = function (blob, filename) {
    try {
      if (!blob || !/^video\//.test(blob.type || '')) return;
      offer(new File([blob], filename || 'novaclip-video.mp4', { type: blob.type }), 'editor');
    } catch (e) {}
  };

  window.NC_SEND = { to: to, offer: offer, arrive: arrive, dest: DEST };

  function start() { arrive(); window.addEventListener('hashchange', arrive); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
