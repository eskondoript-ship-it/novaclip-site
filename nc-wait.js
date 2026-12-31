/* ============================================================================
   nc-wait.js — a press before the page can answer it is not lost
   ============================================================================
   On a weak signal the words of a page are there long before its scripts: about
   twenty seconds in which every button looked ready and did nothing. This small
   file comes first. Until the page is ready it says so, and does the last button
   that was pressed when it is. Links work as they always did.
   ========================================================================== */
(function () {
  'use strict';
  if (window.ncWait || document.readyState !== 'loading') return;
  window.ncWait = true;
  var id = false, bar = null, last = null;
  try { id = (localStorage.getItem('nc_lang') || document.documentElement.lang) === 'id'; } catch (e) {}
  function say(t, again) {
    if (!document.body) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'ncwait';
      bar.setAttribute('role', 'status'); bar.setAttribute('translate', 'no');
      bar.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:2147483000;max-width:calc(100vw - 24px);' +
        'box-sizing:border-box;padding:10px 16px;border-radius:14px;background:#101725;color:#EAF2FF;border:1px solid rgba(255,255,255,.25);' +
        'font:600 14px/1.4 system-ui,sans-serif;text-align:center';
      document.body.appendChild(bar);
    }
    bar.textContent = t;
    if (again) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = id ? 'Muat ulang' : 'Reload';
      b.style.cssText = 'margin-left:10px;min-height:36px;padding:0 14px;border:0;border-radius:18px;background:#7DE3FF;color:#04121a;font:inherit';
      b.onclick = function () { location.reload(); };
      bar.appendChild(b);
    }
  }
  function press(e) {
    var t = e.target && e.target.closest && e.target.closest('button,input,select,label,[role=button],.drop');
    if (!t || (bar && bar.contains(t))) return;
    if (/^(INPUT|SELECT)$/.test(t.tagName) && !/^(button|submit|file|checkbox|radio)$/.test(t.type)) return;      /* typing is fine */
    e.preventDefault(); e.stopImmediatePropagation();
    /* A file window opens only under a finger, so that one has to be pressed again. */
    var file = t.type === 'file' || t.matches('label[for=file],.drop');
    last = file ? null : t;
    say(file ? (id ? 'Masih memuat… Tekan lagi sebentar lagi.' : 'Still loading… Press it again in a moment.')
      : (id ? 'Masih memuat… Tombolmu dijalankan begitu siap.' : 'Still loading… Your press goes through when it is ready.'));
  }
  addEventListener('click', press, true);
  var soon = setTimeout(function () { say(id ? 'Memuat…' : 'Loading…'); }, 2500);
  var late = setTimeout(function () { say(id ? 'Koneksinya lambat.' : 'The connection is slow.', true); }, 45000);
  document.addEventListener('DOMContentLoaded', function () {
    clearTimeout(soon); clearTimeout(late);
    removeEventListener('click', press, true);
    if (bar) bar.remove();
    /* Not under a window that opened meanwhile: the age question comes first. */
    if (last) setTimeout(function () {
      if (!last.isConnected || last.disabled) return;
      last.scrollIntoView({ block: 'nearest' });
      var r = last.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top && (last.contains(top) || top.contains(last))) last.click();
    }, 400);
  });
})();
