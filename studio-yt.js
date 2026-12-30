/* ============================================================================
   NOVACLIP — SENDING A VIDEO TO SOMEBODY'S OWN YOUTUBE CHANNEL
   ============================================================================
   Asked for: "i want the post everywhere like buffer".

   YouTube is the one place where that can be true with no server of ours. It
   takes a video straight from a web page, with a time on it, and YouTube's own
   computers make it public at that time. So once the upload is finished the
   phone can be off.

   Checked on Google's own pages, December 2026:
     - since 2 November 2026 a video sent by an app Google has not audited is
       no longer locked to private (YouTube Data API revision history)
     - status.publishAt works only on a video that is private and was never
       published, so a scheduled video is always sent as private
     - 100 uploads a day for the whole of NovaClip, not for each person
     - until Google has verified the app, 100 people in total can connect

   THE PERMISSION
   Two things and no more: upload a video, and see which channel this is. It is
   kept for this tab only, for under an hour, under a name of its own, and it
   goes from Google to this browser and back. No NovaClip server sees it.

   A VIDEO IS NEVER SENT TWICE
   The upload has an address of its own at YouTube, kept with the post. "Try
   again" asks that address first how much arrived. If all of it did, YouTube
   answers with the finished video and nothing is sent again.

   GOES WITH studio-post.js, which draws everything. This file draws nothing.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_YT) return;

  var KEEP = 'nc_yt_up';
  var UP = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
  var CHANNEL = 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true';
  /* The same project analytics.html signs in with. These are its public
     addresses, not a secret. */
  var CONFIG = {
    apiKey: 'AIzaSyCKJVKqArOofTZT4fiz18cs_-thLB1O2J4',
    authDomain: 'novaclip-eaf8c.firebaseapp.com',
    projectId: 'novaclip-eaf8c',
    appId: '1:299962701489:web:766f4ea8632830c625b490'
  };

  function kept() {
    try { return JSON.parse(sessionStorage.getItem(KEEP) || 'null'); } catch (e) { return null; }
  }
  function ready() { var k = kept(); return !!(k && k.t && k.exp > Date.now() + 60000); }
  /* The name stays for the rest of the tab, so the button can say "connect
     again" with the channel's name instead of starting from nothing. */
  function channel() { var k = kept(); return k ? { id: k.id, title: k.title } : null; }
  function expire() {
    var k = kept();
    if (k) { k.t = ''; k.exp = 0; try { sessionStorage.setItem(KEEP, JSON.stringify(k)); } catch (e) {} }
  }
  function drop() {
    var k = kept();
    try { sessionStorage.removeItem(KEEP); } catch (e) {}
    return k && k.t && window.ncYtRevoke ? window.ncYtRevoke(k.t) : Promise.resolve();
  }
  function bad(code, more) { var e = new Error(code); e.code = code; e.more = more || ''; return e; }

  /* ----------------------------------------------------------- the connection */
  var libs = null, auth = null, A = null;
  /* Fetched before the button is pressed. A browser only lets a press open a
     window while it still remembers the press, and a slow phone can spend that
     whole time loading the sign-in code. */
  function warm() {
    if (!libs) {
      libs = Promise.all([import('/vendor/firebase/firebase-app.js'), import('/vendor/firebase/firebase-auth.js')])
        .then(function (m) {
          A = m[1];
          /* An app of its own name, kept in memory only: connecting a channel
             here must not change who is signed in on the profile page. */
          auth = A.initializeAuth(m[0].initializeApp(CONFIG, 'nc-post'), {
            persistence: A.inMemoryPersistence, popupRedirectResolver: A.browserPopupRedirectResolver
          });
        });
      libs.catch(function () { libs = null; });
    }
    return libs;
  }
  function popup() {
    var p = new A.GoogleAuthProvider();
    p.addScope('https://www.googleapis.com/auth/youtube.upload');
    p.addScope('https://www.googleapis.com/auth/youtube.readonly');
    p.setCustomParameters({ prompt: 'select_account' });
    return A.signInWithPopup(auth, p);
  }
  function connect() {
    var opened;
    try { opened = auth ? popup() : warm().then(popup); } catch (e) { opened = Promise.reject(e); }
    return opened.then(function (res) {
      var c = A.GoogleAuthProvider.credentialFromResult(res);
      if (!c || !c.accessToken) throw bad('perm');
      return fetch(CHANNEL, { headers: { Authorization: 'Bearer ' + c.accessToken } })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw bad(why(r.status, d), said(d));
          var it = d.items && d.items[0];
          if (!it) throw bad('nochannel');
          var k = { t: c.accessToken, exp: Date.now() + 50 * 60000, id: it.id, title: (it.snippet && it.snippet.title) || 'YouTube' };
          try { sessionStorage.setItem(KEEP, JSON.stringify(k)); } catch (e) { throw bad('other'); }
          return { id: k.id, title: k.title };
        }); }, function () { throw bad('net'); });
    }, function (e) {
      var c = (e && e.code) || '';
      if (/popup-blocked/.test(c)) throw bad('popup');
      if (/popup-closed|cancelled-popup|user-cancelled/.test(c)) throw bad('closed');
      if (/network/.test(c)) throw bad('net');
      throw bad('signin', c);
    });
  }

  /* -------------------------------------------------------- what went wrong */
  function reason(d) {
    var e = d && d.error, l = e && e.errors && e.errors[0];
    return String((l && l.reason) || (e && e.status) || '');
  }
  function said(d) { return String((d && d.error && d.error.message) || '').replace(/<[^>]*>/g, '').slice(0, 200); }
  function why(status, d) {
    var r = reason(d);
    if (/youtubeSignupRequired/i.test(r)) return 'nochannel';     /* this one is a 401 as well */
    if (status === 401) return 'auth';
    if (/uploadLimitExceeded/i.test(r)) return 'limit';
    if (/quota|rateLimit|RESOURCE_EXHAUSTED/i.test(r) || status === 429) return 'quota';
    if (/insufficient|PERMISSION_DENIED|forbidden/i.test(r)) return 'perm';
    if (/invalidPublishAt/i.test(r)) return 'when';
    return 'other';
  }

  /* --------------------------------------------------------------- the words */
  function plain(s) { return String(s || '').replace(/[<>]/g, ''); }
  /* YouTube counts a description in bytes, and one emoji is four of them. */
  var MOST = 5000;
  function weight(s) { return new TextEncoder().encode(plain(s)).length; }
  function bytes(s, n) {
    var enc = new TextEncoder();
    if (enc.encode(s).length <= n) return s;
    var a = Array.from(s);
    while (a.length && enc.encode(a.join('')).length > n) a.length = Math.min(a.length - 1, Math.floor(a.length * 0.98));
    return a.join('');
  }
  function resource(job) {
    var tags = [], n = 0;
    (job.tags || []).forEach(function (t) {
      t = plain(t).replace(/,/g, '').trim();
      if (t && n + t.length + 3 < 480) { tags.push(t); n += t.length + 3; }
    });
    var st = { privacyStatus: job.when ? 'private' : (job.vis || 'public'), selfDeclaredMadeForKids: !!job.kids };
    if (job.when) st.publishAt = new Date(job.when).toISOString();
    if (job.ai) st.containsSyntheticMedia = true;
    return { snippet: { title: plain(job.title).trim().slice(0, 100), description: bytes(plain(job.desc), MOST), tags: tags, categoryId: '22' }, status: st };
  }

  /* -------------------------------------------------------------- the upload */
  function ask(method, url, heads, body, onProgress) {
    return new Promise(function (ok, no) {
      var x = new XMLHttpRequest(), k = kept();
      x.open(method, url);
      x.setRequestHeader('Authorization', 'Bearer ' + ((k && k.t) || ''));
      Object.keys(heads || {}).forEach(function (h) { x.setRequestHeader(h, heads[h]); });
      if (onProgress) x.upload.onprogress = function (e) { onProgress(e.loaded); };
      x.onload = function () {
        var d = {};
        try { d = JSON.parse(x.responseText || '{}'); } catch (e) {}
        ok({ s: x.status, d: d, h: function (n) { try { return x.getResponseHeader(n); } catch (e) { return null; } } });
      };
      x.onerror = x.onabort = x.ontimeout = function () { no(bad('net')); };
      x.send(body == null ? null : body);
    });
  }
  function rest(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function refused(r) { var c = why(r.s, r.d); if (c === 'auth') expire(); return bad(c, said(r.d)); }
  function open(job) {
    return ask('POST', UP, {
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(job.file.size),
      'X-Upload-Content-Type': job.file.type || 'video/mp4'
    }, JSON.stringify(resource(job))).then(function (r) {
      if (r.s !== 200) throw refused(r);
      var to = r.h('Location');
      if (!to || to.indexOf('https://') !== 0 || !/(^|\.)googleapis\.com$/.test(new URL(to).hostname)) throw bad('other', 'no upload address');
      return to;
    });
  }

  function video(r) {
    var st = (r.d && r.d.status) || {};
    return r.d && r.d.id ? { id: String(r.d.id), privacy: st.privacyStatus || '', publishAt: st.publishAt || '' } : null;
  }
  /* Did an upload whose answer never came arrive after all? The video, or null. */
  function sent(s) {
    if (!ready() || !s || !s.to || s.ch !== channel().id) return Promise.resolve(null);
    return ask('PUT', s.to, { 'Content-Range': 'bytes */' + s.size }).then(function (r) { return r.s === 200 || r.s === 201 ? video(r) : null; }, function () { return null; });
  }

  /* job: { file, title, desc, tags[], when (ms, or 0 for now), vis, kids, ai,
            session: {to, ch, size, old} or null. `old` means the words were
            changed after that upload began: it is asked whether it finished,
            and if it did not, a new one is begun with the new words. }
     on:  { progress(0..1), session(obj) }
     gives back { id, privacy, publishAt } */
  function upload(job, on) {
    if (!ready()) return Promise.reject(bad('auth'));
    var size = job.file.size, me = channel().id, s = job.session, tries = 0;
    var at = s && s.to && s.ch === me && s.size === size ? s.to : '';

    function fresh() {
      return open(job).then(function (to) {
        at = to;
        return Promise.resolve(on.session({ to: to, ch: me, size: size })).then(function () { return send(0); });
      });
    }
    /* How much arrived? 308 means part of it, with the last byte in Range. */
    function check() {
      return ask('PUT', at, { 'Content-Range': 'bytes */' + size }).then(function (r) {
        if (r.s === 200 || r.s === 201) return finish(r);
        if (r.s === 308 && s && s.old && at === s.to) return fresh();
        if (r.s === 308) { var m = /(\d+)\s*$/.exec(r.h('Range') || ''); return send(m ? +m[1] + 1 : 0); }
        if (r.s === 404 || r.s === 410) return fresh();
        return again(r);
      }, function () { return again(null); });
    }
    function send(from) {
      var h = { 'Content-Type': job.file.type || 'video/mp4' };
      if (from) h['Content-Range'] = 'bytes ' + from + '-' + (size - 1) + '/' + size;
      return ask('PUT', at, h, from ? job.file.slice(from) : job.file, function (n) { on.progress(Math.min(1, (from + n) / size)); })
        .then(function (r) {
          if (r.s === 200 || r.s === 201) return finish(r);
          if (r.s === 308) return again(null);
          return again(r);
        }, function () { return again(null); });
    }
    /* A dropped connection, or YouTube having a bad minute, is tried again:
       after 1, 2, 4, 8 and 16 seconds. Being refused is not. */
    function again(r) {
      if (r && r.s < 500) throw refused(r);
      if (++tries > 5) throw bad('net');
      return rest(window.NC_YT._wait * Math.pow(2, tries - 1)).then(check);
    }
    function finish(r) {
      var v = video(r);
      if (!v) throw bad('other', 'no video id');
      v.old = !!(s && s.old && at === s.to);
      return v;
    }
    return at ? check() : fresh();
  }

  window.NC_YT = { ready: ready, channel: channel, warm: warm, connect: connect, drop: drop, upload: upload, sent: sent, weight: weight, plain: plain, most: MOST, _resource: resource, _wait: 1000 };
})();
