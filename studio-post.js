/* ============================================================================
   NOVACLIP — POST EVERYWHERE
   ============================================================================
   Asked for: "add a tool where you can post your videos to diffrent platforms
   at once example: yt insta and tiktok".

   WHAT "AT ONCE" CAN HONESTLY MEAN ON THIS SITE

   crosspost.js says it in full and it has not changed: NovaClip is a website
   with no server behind it. Nothing of ours is running while the tab is shut,
   and nothing of ours holds anybody's YouTube, TikTok or Instagram account.
   Posting FOR somebody, unattended, needs both of those — and it needs each of
   those companies to review and approve the app first.

   So this does the work once and the press once per app:

     1. choose the finished video, once
     2. write the title, the description and the hashtags, once
     3. tick where it is going
     4. one caption per place, each written inside that place's own limit
     5. walk the ticked places one after another. On a phone each press hands
        the video and that place's caption to the phone's own share sheet. On
        a laptop each press copies the caption, saves the video once and opens
        that place's upload page.

   IT NEVER SAYS A VIDEO WAS POSTED UNLESS THE PERSON SAID SO

   A share sheet resolving does not mean a video went up: the app may have been
   closed, the upload may have failed, a parent may have said no. The one
   mistake that costs somebody something real is a tick against a video that
   is not there. So after every press this asks "Is it up?", and only "Yes, it
   is posted" is written down. "Not yet" writes nothing.

   NOTHING LEAVES THE DEVICE THROUGH THIS FILE

   There is no fetch, no XMLHttpRequest, no beacon and no image request in
   here, and tests/browser/post-everywhere.cjs counts the requests to prove
   it. The video goes from the file picker to the share sheet or back to the
   Downloads folder. The words go to the clipboard. Neither goes to NovaClip.
   It works signed out, because there is nothing to sign in to.

   THE WORDS COME FROM crosspost.js

   NC_XPOST.captionFor() already knows each place's limit and how many
   hashtags it takes, and those numbers are dated and explained there. One set
   of rules, used by step 7 of publish.html and by this panel. This file only
   adds the last guard: whatever comes back is cut to the limit before it is
   shown, and the box will not take a letter more.

   THE RECORD IS THE SAME ONE publish.html KEEPS

   localStorage "nc_xpost", by title: { "<title>": { yt: <when>, ig: <when> } }.
   Tick TikTok here and step 7 of the AI Editor page shows it ticked too.

   THE WORDS SURVIVE A RELOAD, THE VIDEO CANNOT

   On a cheap phone, leaving for TikTok to finish the post is often enough for
   the browser to throw this tab away. Coming back to an empty form would mean
   typing it all again for the second app, which is the exact chore this tool
   exists to remove. So what was typed is kept on this device ("nc_post_draft")
   and put back. A file cannot be kept that way, so the video is asked for
   again, in words that say why.

   GOES WITH: trends-nav.js (the menu row and the #/post address), trends.html
   (loads crosspost.js and this), sw.js (precache list).
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_POST) return;

  var KEY = 'nc_xpost';            /* shared with crosspost.js, see above */
  var DRAFT = 'nc_post_draft';
  /* Ticked to begin with: the three that were asked for. A function, so each
     caller gets its own object to change. */
  function first() { return { yt: 1, tt: 1, ig: 1 }; }

  var WORDS = {
    en: {
      h: 'Post everywhere',
      lede: 'Choose your video once. Write the words once. Then send it to each app, one after another.',
      s1: '1. Choose your video',
      pick: 'Choose a video', change: 'Choose another video',
      nofile: 'No video chosen yet.',
      again: 'Choose your video again. A web page cannot keep a file after it reloads.',
      notvideo: 'That file is not a video. Choose a video file.',
      s2: '2. Write it once',
      title: 'Title', title_ph: 'What is the video called?',
      desc: 'Description', desc_ph: 'Say what happens. The first line is what people see first.',
      tags: 'Hashtags', tags_ph: 'gaming, minecraft, tips',
      tags_hint: 'Put a comma or a space between them. Each app keeps only as many as it allows.',
      s3: '3. Where is it going?',
      write: 'Write the captions',
      mark: 'Posted',
      s4: '4. Check each caption',
      s4_p: 'Each one fits its app. Change any of them if you want.',
      cap_for: 'Caption for {name}',
      note_yt: 'The first line is your title. YouTube has its own box for it.',
      s5: '5. Post it',
      why_h: 'Why one press for each app?',
      why: 'NovaClip is a website. It has no server that holds your accounts, so it cannot post for you. ' +
           'Each company would have to approve that first. So NovaClip gets everything ready, and you press once for each app.',
      start: 'Start posting', rest: 'Post the rest',
      need_file: 'Choose your video first (step 1).',
      need_title: 'Write a title first (step 2).',
      need_pick: 'Tick at least one place (step 3).',
      written: 'Captions written. Check them, then press Start posting.',
      step_n: '{i} of {n}',
      send_phone: 'Send to {name}',
      send_lap: 'Copy the caption and open {name}',
      p_phone: 'Your phone\u2019s share menu opens. Choose {name} there. The caption is copied too, in case the app leaves it out: press and hold to paste it.',
      p_lap: 'This copies the caption, saves the video to your Downloads folder and opens {name} in a new tab. Add the video there and paste the caption.',
      p_lap2: 'This copies the caption and opens {name} in a new tab. Your video is already in your Downloads folder.',
      ask: 'Is it up?', yes: 'Yes, it is posted', no: 'Not yet',
      sent_phone: 'Handed to your phone. Finish the post in the app, then come back here.',
      sent_lap: 'Caption copied. Finish the post in the new tab, then come back here.',
      closed: 'You closed the share menu. Press the button to try again.',
      refused: 'Your phone would not share the file, so the caption was copied and the upload page was opened instead.',
      nocopy: 'The caption could not be copied. Select it in step 4 and copy it yourself.',
      sum: 'Posted to {a} of {b}',
      all_done: 'All done. It is up everywhere you ticked.',
      some_left: 'Not posted yet: {names}.',
      clear: 'Clear the ticks',
      cleared: 'Cleared. Nothing is marked as posted for this title.',
      priv: 'Your video and your words stay on this device. NovaClip does not receive them.',
      missing: 'A file this tool needs (crosspost.js) did not load. Reload the page.'
    },
    id: {
      h: 'Posting ke semua',
      lede: 'Pilih videomu sekali. Tulis kata-katanya sekali. Lalu kirim ke tiap aplikasi, satu per satu.',
      s1: '1. Pilih videomu',
      pick: 'Pilih video', change: 'Pilih video lain',
      nofile: 'Belum ada video yang dipilih.',
      again: 'Pilih videomu lagi. Halaman web tidak bisa menyimpan file setelah dimuat ulang.',
      notvideo: 'File itu bukan video. Pilih file video.',
      s2: '2. Tulis sekali',
      title: 'Judul', title_ph: 'Apa judul videonya?',
      desc: 'Deskripsi', desc_ph: 'Ceritakan isinya. Baris pertama adalah yang dilihat orang lebih dulu.',
      tags: 'Hashtag', tags_ph: 'gaming, minecraft, tips',
      tags_hint: 'Pisahkan dengan koma atau spasi. Tiap aplikasi hanya memakai sebanyak yang diizinkannya.',
      s3: '3. Mau dikirim ke mana?',
      write: 'Tulis teksnya',
      mark: 'Sudah diposting',
      s4: '4. Periksa tiap teks',
      s4_p: 'Semuanya sudah pas untuk aplikasinya. Ubah yang mana saja kalau mau.',
      cap_for: 'Teks untuk {name}',
      note_yt: 'Baris pertama adalah judulmu. YouTube punya kotak sendiri untuk judul.',
      s5: '5. Posting',
      why_h: 'Kenapa satu tekan untuk tiap aplikasi?',
      why: 'NovaClip adalah situs web. NovaClip tidak punya server yang menyimpan akunmu, jadi tidak bisa memposting untukmu. ' +
           'Tiap perusahaan harus mengizinkannya dulu. Jadi NovaClip menyiapkan semuanya, dan kamu menekan sekali untuk tiap aplikasi.',
      start: 'Mulai posting', rest: 'Posting sisanya',
      need_file: 'Pilih videomu dulu (langkah 1).',
      need_title: 'Tulis judul dulu (langkah 2).',
      need_pick: 'Centang minimal satu tempat (langkah 3).',
      written: 'Teks sudah ditulis. Periksa dulu, lalu tekan Mulai posting.',
      step_n: '{i} dari {n}',
      send_phone: 'Kirim ke {name}',
      send_lap: 'Salin teks dan buka {name}',
      p_phone: 'Menu bagikan di HP-mu akan terbuka. Pilih {name} di sana. Teksnya juga disalin, kalau-kalau aplikasinya tidak mengisinya: tekan lama untuk menempel.',
      p_lap: 'Ini menyalin teks, menyimpan video ke folder Unduhan, dan membuka {name} di tab baru. Tambahkan videonya di sana dan tempel teksnya.',
      p_lap2: 'Ini menyalin teks dan membuka {name} di tab baru. Videomu sudah ada di folder Unduhan.',
      ask: 'Sudah tayang?', yes: 'Ya, sudah diposting', no: 'Belum',
      sent_phone: 'Sudah diserahkan ke HP-mu. Selesaikan postingnya di aplikasi, lalu kembali ke sini.',
      sent_lap: 'Teks disalin. Selesaikan postingnya di tab baru, lalu kembali ke sini.',
      closed: 'Kamu menutup menu bagikan. Tekan tombolnya untuk mencoba lagi.',
      refused: 'HP-mu tidak mau membagikan filenya, jadi teks disalin dan halaman unggah dibuka.',
      nocopy: 'Teks tidak bisa disalin. Pilih teksnya di langkah 4 dan salin sendiri.',
      sum: 'Sudah diposting ke {a} dari {b}',
      all_done: 'Selesai. Videomu sudah tayang di semua tempat yang kamu centang.',
      some_left: 'Belum diposting: {names}.',
      clear: 'Hapus tanda',
      cleared: 'Dihapus. Tidak ada yang ditandai sudah diposting untuk judul ini.',
      priv: 'Video dan tulisanmu tetap di perangkat ini. NovaClip tidak menerimanya.',
      missing: 'File yang dibutuhkan alat ini (crosspost.js) tidak termuat. Muat ulang halaman.'
    }
  };
  function lang() {
    try { return localStorage.getItem('nc_lang') === 'id' ? 'id' : 'en'; } catch (e) { return 'en'; }
  }
  function t(key, vars) {
    var s = (WORDS[lang()] || WORDS.en)[key] || WORDS.en[key] || '';
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }

  /* ------------------------------------------------------------- what is kept */
  var BOX = null, ROOT = null, drawnIn = '';
  /* walk: null, or { list: ['yt','tt'], i: 0, sent: false, end: false }.
     saved: the video has been put in Downloads once already (laptop only). */
  var S = { file: null, hadFile: false, title: '', desc: '', tags: '', picks: {}, caps: {},
            written: false, walk: null, saved: false };

  function X() { return window.NC_XPOST || null; }
  function sites() { return (X() && X().sites) || []; }
  function site(id) { return sites().filter(function (s) { return s.id === id; })[0] || null; }
  function picked() { return sites().filter(function (s) { return S.picks[s.id]; }); }

  function loadDraft() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch (e) {}
    if (!d || typeof d !== 'object') { S.picks = first(); return; }
    S.title = String(d.title || '').slice(0, 100);
    S.desc = String(d.desc || '').slice(0, 5000);
    S.tags = String(d.tags || '').slice(0, 400);
    S.picks = (d.picks && typeof d.picks === 'object') ? d.picks : first();
    S.caps = (d.caps && typeof d.caps === 'object') ? d.caps : {};
    S.written = !!d.written;
    S.hadFile = !!d.hadFile;
  }
  function saveDraft() {
    try {
      localStorage.setItem(DRAFT, JSON.stringify({
        title: S.title, desc: S.desc, tags: S.tags, picks: S.picks, caps: S.caps,
        written: S.written, hadFile: !!(S.file || S.hadFile)
      }));
    } catch (e) {}
  }

  /* The record. Keyed by the title, the same way crosspost.js does it and for
     the same reason: it is the only steady handle a page with no server has
     on "this video". Change the title and the ticks are gone, which is the
     safe way to be wrong — it asks again instead of claiming. */
  function slot() { return S.title.trim().slice(0, 80); }
  function record() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function isDone(id) {
    var k = slot(), d = k && record()[k];
    return !!(d && d[id]);
  }
  function setDone(id) {
    var k = slot();
    if (!k) return;
    var all = record();
    if (!all[k]) all[k] = {};
    all[k][id] = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
  }
  function clearDone() {
    var all = record();
    delete all[slot()];
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
  }

  /* ------------------------------------------------------------- the captions */
  function source() {
    var seen = {}, tags = [];
    S.tags.split(/[\s,#]+/).forEach(function (w) {
      var k = w.toLowerCase();
      if (w && !seen[k] && w.length < 40 && tags.length < 30) { seen[k] = 1; tags.push(w); }
    });
    var title = S.title.trim(), desc = S.desc.trim();
    return { title: title, desc: desc, tags: tags, hook: X().hookOf(title, desc) };
  }
  /* YouTube is the one place with a separate title, so its text starts with it
     — the same shape crosspost.js writes on publish.html. */
  function build(st, src) {
    return st.id === 'yt' ? (src.title + '\n\n' + X().captionFor(st, src)).trim() : X().captionFor(st, src);
  }
  /* INSIDE THE LIMIT, EVERY TIME. captionFor() fits every place but YouTube,
     whose description it passes through as written — and a description can be
     longer than YouTube takes. So the description is shortened at a word until
     the whole thing fits, which keeps the hashtags on the end where they
     belong. The slice at the bottom is the guard that cannot be argued with. */
  function captionOf(st) {
    var src = source(), text = build(st, src), tries = 0;
    while (text.length > st.cap && src.desc && tries++ < 4) {
      var keep = Math.max(0, src.desc.length - (text.length - st.cap) - 2);
      var cut = src.desc.slice(0, keep), sp = cut.lastIndexOf(' ');
      if (sp > keep * 0.6) cut = cut.slice(0, sp);
      src.desc = cut.replace(/[\s,;:.-]+$/, '') + '\u2026';
      text = build(st, src);
    }
    return text.slice(0, st.cap);
  }

  /* ------------------------------------------------------------- handing over */
  function canShare() {
    if (!S.file || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    try { return !!navigator.canShare({ files: [S.file] }); } catch (e) { return false; }
  }
  function copy(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    } catch (e) {}
    return new Promise(function (ok, no) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var did = document.execCommand('copy');
        document.body.removeChild(ta);
        if (did) ok(); else no(new Error('copy'));
      } catch (e) { no(e); }
    });
  }
  function saveVideo() {
    if (!S.file || S.saved) return;
    try {
      var a = document.createElement('a'), u = URL.createObjectURL(S.file);
      a.href = u; a.download = S.file.name || 'video.mp4';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 20000);
      S.saved = true;
    } catch (e) {}
  }

  /* ------------------------------------------------------------------- drawing */
  function $(sel) { return ROOT ? ROOT.querySelector(sel) : null; }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  /* Two places a message can go, each right under the button that caused it:
     a message at the bottom of the page about a button near the top is a
     message nobody sees on a phone. */
  function tell(kind, text, where) {
    var s = $(where || '#peSay');
    if (!s) return;
    s.className = 'say' + (kind ? ' ' + kind : '');
    s.textContent = text || '';
    s.style.display = text ? '' : 'none';
  }

  var CSS = [
    /* #ncPost in front of every rule: the panel host styles bare inputs and
       buttons, and an id is the one thing sure to outrank that without a
       fight over each property. */
    '#ncPost .pe-h2{font-size:1.05rem;font-weight:800;margin:0 0 10px}',
    /* 16px, not the host's 14.9: under 16 an iPhone zooms the page in on every
       tap into a box and leaves it zoomed. */
    '#ncPost input[type=text],#ncPost textarea{font-size:16px}',
    '#ncPost textarea{min-height:110px}',
    '#ncPost .pe-hint{font-size:.84rem;opacity:.7;margin:6px 0 0;line-height:1.5}',
    '#ncPost button,#ncPost .pe-btn{min-height:44px}',
    /* The file input itself is off screen; the label is the button. It stays
       in the tab order, so the ring is drawn on the label when it has focus. */
    '#ncPost #peFile{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}',
    '#ncPost .pe-btn{display:inline-flex;align-items:center;justify-content:center;margin:0;opacity:1;',
    '  border:1px solid color-mix(in srgb,currentColor 24%,transparent);',
    '  background:color-mix(in srgb,currentColor 8%,transparent);border-radius:11px;',
    '  padding:10px 16px;font-size:.9rem;font-weight:700;cursor:pointer}',
    '#ncPost #peFile:focus-visible + .pe-btn{outline:2px solid #22d3ee;outline-offset:2px}',
    '#ncPost #peFileName{margin:10px 0 0;font-size:.9rem;overflow-wrap:anywhere}',
    '#ncPost .pe-places{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}',
    '#ncPost .pe-place{display:flex;align-items:center;gap:10px;min-height:44px;margin:0;opacity:1;',
    '  padding:6px 12px;border-radius:11px;cursor:pointer;font-size:.95rem;font-weight:700;',
    '  border:1px solid color-mix(in srgb,currentColor 20%,transparent)}',
    '#ncPost .pe-place input{width:22px;height:22px;flex:0 0 auto;margin:0;padding:0;accent-color:#7c5cff}',
    '#ncPost .pe-mark{display:none;margin-inline-start:auto;font-size:.78rem;font-weight:800;color:#16a34a}',
    '#ncPost .pe-place.is-done{border-color:color-mix(in srgb,#22c55e 60%,transparent)}',
    '#ncPost .pe-place.is-done .pe-mark{display:inline}',
    '#ncPost .pe-cap{margin-top:14px}',
    '#ncPost .pe-cap-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}',
    '#ncPost .pe-cap-head b{font-size:.98rem}',
    '#ncPost .pe-count{margin-inline-start:auto;font-size:.8rem;opacity:.7;font-variant-numeric:tabular-nums}',
    '#ncPost .pe-cap textarea{margin-top:6px;min-height:120px}',
    '#ncPost .pe-why{font-size:.9rem;line-height:1.55;margin:0 0 14px;opacity:.85}',
    '#ncPost .pe-why b{display:block;margin-bottom:2px}',
    '#ncPost #peSum{margin:14px 0 0;font-weight:800}',
    '#ncPost #peStep{margin-top:14px;padding:14px;border-radius:14px;',
    '  border:2px solid color-mix(in srgb,#7c5cff 60%,transparent)}',
    '#ncPost .pe-step-n{font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;opacity:.65}',
    '#ncPost .pe-step-h{font-size:1.15rem;font-weight:800;margin:2px 0 6px}',
    '#ncPost .pe-step-p{font-size:.9rem;line-height:1.55;margin:0 0 12px;opacity:.85}',
    '#ncPost .pe-send{width:100%}',
    '#ncPost .pe-ask{margin-top:14px;padding-top:12px;',
    '  border-top:1px solid color-mix(in srgb,currentColor 16%,transparent)}',
    '#ncPost .pe-ask b{display:block;font-size:1rem;margin-bottom:8px}',
    '#ncPost .pe-ask .row{margin-top:0}',
    '#ncPost .pe-ask button{flex:1 1 140px}',
    '#ncPost .pe-priv{font-size:.82rem;opacity:.65;margin:16px 2px 0;line-height:1.5}',
    '#ncPost .pe-small{font-size:.82rem;padding:8px 12px}'
  ].join('');
  function css() {
    if (document.getElementById('pe-css')) return;
    var s = document.createElement('style');
    s.id = 'pe-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* The frame is written once, from this file's own words only. Everything
     somebody typed, every file name and every caption goes in afterwards
     through .value and .textContent, so none of it is ever read as markup. */
  function frame() {
    return '' +
      '<h1></h1><p class="lede"></p>' +
      '<div class="card"><h2 class="pe-h2" data-w="s1"></h2>' +
        '<input type="file" id="peFile" accept="video/*">' +
        '<label class="pe-btn" for="peFile" id="pePick"></label>' +
        '<p id="peFileName" aria-live="polite"></p>' +
      '</div>' +
      '<div class="card"><h2 class="pe-h2" data-w="s2"></h2>' +
        '<label for="peTitle" data-w="title"></label>' +
        '<input type="text" id="peTitle" maxlength="100" autocomplete="off">' +
        '<label for="peDesc" data-w="desc"></label>' +
        '<textarea id="peDesc" maxlength="5000"></textarea>' +
        '<label for="peTags" data-w="tags"></label>' +
        '<input type="text" id="peTags" maxlength="400" autocomplete="off" autocapitalize="none" spellcheck="false">' +
        '<p class="pe-hint" data-w="tags_hint"></p>' +
      '</div>' +
      '<div class="card"><h2 class="pe-h2" data-w="s3" id="peS3"></h2>' +
        '<div class="pe-places" role="group" aria-labelledby="peS3"></div>' +
        '<div class="row"><button type="button" class="go" id="peWrite" data-w="write"></button></div>' +
        '<div class="say" id="peSayW" role="status" style="display:none"></div>' +
      '</div>' +
      '<div class="card" id="peCapsCard" style="display:none"><h2 class="pe-h2" data-w="s4"></h2>' +
        '<p class="pe-hint" data-w="s4_p" style="margin-top:0"></p>' +
        '<div id="peCaps"></div>' +
      '</div>' +
      '<div class="card"><h2 class="pe-h2" data-w="s5"></h2>' +
        '<p class="pe-why"><b data-w="why_h"></b><span data-w="why"></span></p>' +
        '<div class="row" style="margin-top:0"><button type="button" class="go" id="peStart"></button>' +
          '<button type="button" class="ghost pe-small" id="peClear" data-w="clear"></button></div>' +
        '<div class="say" id="peSay" role="status" style="display:none"></div>' +
        '<p id="peSum" aria-live="polite"></p>' +
        '<div id="peStep" tabindex="-1" style="display:none"></div>' +
      '</div>' +
      '<p class="pe-priv" data-w="priv"></p>';
  }

  function draw() {
    css();
    drawnIn = lang();
    BOX.textContent = '';
    ROOT = el('div');
    ROOT.id = 'ncPost';
    ROOT.innerHTML = frame();
    BOX.appendChild(ROOT);

    ROOT.querySelector('h1').textContent = t('h');
    ROOT.querySelector('.lede').textContent = t('lede');
    [].forEach.call(ROOT.querySelectorAll('[data-w]'), function (n) { n.textContent = t(n.getAttribute('data-w')); });
    $('#peTitle').placeholder = t('title_ph');
    $('#peDesc').placeholder = t('desc_ph');
    $('#peTags').placeholder = t('tags_ph');

    if (!X()) { tell('no', t('missing')); }

    $('#peTitle').value = S.title; $('#peDesc').value = S.desc; $('#peTags').value = S.tags;
    $('#peTitle').addEventListener('input', function () { S.title = this.value; saveDraft(); marks(); });
    $('#peDesc').addEventListener('input', function () { S.desc = this.value; saveDraft(); });
    $('#peTags').addEventListener('input', function () { S.tags = this.value; saveDraft(); });

    $('#peFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      if (!f) return;
      /* Some phones hand over a video with no type at all, so an empty type
         is let through and only a file that SAYS it is something else is
         turned away. */
      if (f.type && f.type.indexOf('video/') !== 0) { S.file = null; fileLine(t('notvideo')); return; }
      S.file = f; S.saved = false; S.hadFile = true;
      saveDraft(); fileLine(); tell('', '');
      if (S.walk) step();
    });
    fileLine();

    var places = $('.pe-places');
    sites().forEach(function (st) {
      var lab = el('label', 'pe-place');
      lab.setAttribute('data-site', st.id);
      var box = el('input', 'pe-pick');
      box.type = 'checkbox'; box.setAttribute('data-site', st.id);
      box.checked = !!S.picks[st.id];
      box.addEventListener('change', function () {
        if (box.checked) S.picks[st.id] = 1; else delete S.picks[st.id];
        /* A place ticked after the captions were written gets one too, so
           the list in step 4 is always the ticked places and nothing else. */
        if (box.checked && S.written && X() && !S.caps[st.id]) S.caps[st.id] = captionOf(st);
        S.walk = null;
        saveDraft(); caps(); marks(); step();
      });
      lab.appendChild(box);
      lab.appendChild(el('span', '', st.name));
      lab.appendChild(el('span', 'pe-mark', '\u2713 ' + t('mark')));
      places.appendChild(lab);
    });

    $('#peWrite').addEventListener('click', function () {
      if (!X()) return tell('no', t('missing'), '#peSayW');
      if (!S.title.trim()) return tell('no', t('need_title'), '#peSayW');
      if (!picked().length) return tell('no', t('need_pick'), '#peSayW');
      S.caps = {};
      picked().forEach(function (st) { S.caps[st.id] = captionOf(st); });
      S.written = true; S.walk = null;
      saveDraft(); caps(); step();
      tell('ok', t('written'), '#peSayW');
    });

    $('#peStart').addEventListener('click', start);
    $('#peClear').addEventListener('click', function () {
      clearDone(); S.walk = null; marks(); step(); tell('ok', t('cleared'));
    });

    caps(); marks(); step();
  }

  function fileLine(problem) {
    var line = $('#peFileName'), pick = $('#pePick');
    if (!line) return;
    if (problem) line.textContent = problem;
    else if (S.file) line.textContent = S.file.name + ' \u00b7 ' + size(S.file.size);
    else line.textContent = S.hadFile ? t('again') : t('nofile');
    pick.textContent = S.file ? t('change') : t('pick');
  }
  function size(n) {
    return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function caps() {
    var card = $('#peCapsCard'), wrap = $('#peCaps');
    if (!wrap) return;
    wrap.textContent = '';
    var list = S.written ? picked() : [];
    card.style.display = list.length ? '' : 'none';
    list.forEach(function (st) {
      var b = el('div', 'pe-cap');
      b.setAttribute('data-site', st.id);
      var head = el('div', 'pe-cap-head');
      head.appendChild(el('b', '', st.name));
      var count = el('span', 'pe-count');
      head.appendChild(count);
      b.appendChild(head);
      var ta = el('textarea');
      ta.maxLength = st.cap;
      ta.setAttribute('aria-label', t('cap_for', { name: st.name }));
      ta.value = S.caps[st.id] || '';
      function show() { count.textContent = ta.value.length + ' / ' + st.cap; }
      ta.addEventListener('input', function () { S.caps[st.id] = ta.value; saveDraft(); show(); });
      b.appendChild(ta);
      if (st.id === 'yt') b.appendChild(el('p', 'pe-hint', t('note_yt')));
      show();
      wrap.appendChild(b);
    });
  }

  /* The ticks and the "posted to 2 of 3" line. Read from the record every
     time, never from memory, so what is on screen is what is written down. */
  function marks() {
    if (!ROOT) return;
    var list = picked(), done = 0;
    [].forEach.call(ROOT.querySelectorAll('.pe-place'), function (lab) {
      var on = isDone(lab.getAttribute('data-site'));
      lab.classList.toggle('is-done', on);
    });
    list.forEach(function (st) { if (isDone(st.id)) done++; });
    var sum = $('#peSum');
    sum.textContent = (slot() && list.length) ? t('sum', { a: done, b: list.length }) : '';
    $('#peClear').style.display = done ? '' : 'none';
    var left = list.filter(function (st) { return !isDone(st.id); }).length;
    $('#peStart').textContent = (done && left) ? t('rest') : t('start');
  }

  /* ---------------------------------------------------------------- the walk */
  function start() {
    if (!X()) return tell('no', t('missing'));
    if (!S.file) { tell('no', t('need_file')); return; }
    if (!S.title.trim()) return tell('no', t('need_title'));
    if (!picked().length) return tell('no', t('need_pick'));
    /* Pressed without writing the captions first: write them, rather than
       send somebody back a step for a thing this can do itself. */
    picked().forEach(function (st) { if (!S.caps[st.id]) S.caps[st.id] = captionOf(st); });
    S.written = true; saveDraft(); caps();
    /* Only the places not yet marked. A second run is "post the rest". */
    var list = picked().filter(function (st) { return !isDone(st.id); }).map(function (st) { return st.id; });
    S.walk = { list: list, i: 0, sent: false, end: !list.length };
    tell('', '');
    step();
    var box = $('#peStep');
    try { box.focus({ preventScroll: true }); box.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
  }

  function step(note, kind) {
    var box = $('#peStep');
    if (!box) return;
    box.textContent = '';
    var w = S.walk;
    if (!w) { box.style.display = 'none'; box.removeAttribute('data-site'); return; }
    box.style.display = '';
    if (w.end || w.i >= w.list.length) {
      box.setAttribute('data-site', '');
      var left = picked().filter(function (st) { return !isDone(st.id); }).map(function (st) { return st.name; });
      box.appendChild(el('p', 'pe-step-p', left.length ? t('some_left', { names: left.join(', ') }) : t('all_done')));
      return;
    }
    var st = site(w.list[w.i]), phone = canShare();
    box.setAttribute('data-site', st.id);
    box.appendChild(el('div', 'pe-step-n', t('step_n', { i: w.i + 1, n: w.list.length })));
    box.appendChild(el('h3', 'pe-step-h', st.name));
    box.appendChild(el('p', 'pe-step-p', t(phone ? 'p_phone' : (S.saved ? 'p_lap2' : 'p_lap'), { name: st.name })));
    var send = el('button', 'go pe-send', t(phone ? 'send_phone' : 'send_lap', { name: st.name }));
    send.type = 'button';
    send.addEventListener('click', function () { hand(st, phone); });
    box.appendChild(send);
    var said = el('div', 'say' + (kind ? ' ' + kind : ''), note || '');
    said.setAttribute('role', 'status');
    said.style.display = note ? '' : 'none';
    box.appendChild(said);
    if (w.sent) {
      /* THE QUESTION. Nothing above this line has written anything down. */
      var ask = el('div', 'pe-ask');
      ask.appendChild(el('b', '', t('ask')));
      var row = el('div', 'row');
      var yes = el('button', 'go pe-yes', t('yes')), no = el('button', 'pe-no', t('no'));
      yes.type = 'button'; no.type = 'button';
      yes.addEventListener('click', function () { setDone(st.id); next(); });
      no.addEventListener('click', function () { next(); });
      row.appendChild(yes); row.appendChild(no);
      ask.appendChild(row);
      box.appendChild(ask);
    }
  }
  function next() {
    var w = S.walk;
    if (!w) return;
    w.i++; w.sent = false;
    if (w.i >= w.list.length) w.end = true;
    marks(); step();
  }

  /* ONE PRESS, AND EVERYTHING IN IT HAPPENS INSIDE THE PRESS.
     The share sheet, a new tab and the clipboard are all things a browser
     only allows while it can see somebody's finger on a button. Waiting for
     one before starting the next (copy, THEN share) is enough for Safari to
     decide the moment has passed and refuse the share. So nothing here waits:
     the copy is started, and the share or the new tab is asked for on the
     very next line. */
  function hand(st, phone) {
    var text = S.caps[st.id] || '';
    var copied = copy(text).then(function () { return true; }, function () { return false; });
    if (phone) {
      var sharing;
      try { sharing = navigator.share({ files: [S.file], text: text, title: S.title.trim() }); }
      catch (e) { sharing = Promise.reject(e); }
      Promise.resolve(sharing).then(function () {
        if (!S.walk) return;
        S.walk.sent = true;
        step(t('sent_phone'), 'ok');
      }, function (e) {
        if (!S.walk) return;
        /* Closing the sheet is not a failure and not a post. Ask nothing. */
        if (e && e.name === 'AbortError') { step(t('closed')); return; }
        /* The phone said it could share and then would not. The caption is
           already on the clipboard; the upload page is the way through. A
           new tab from here may be blocked, so the words say what to do. */
        try { window.open(st.url, '_blank', 'noopener,noreferrer'); } catch (x) {}
        S.walk.sent = true;
        step(t('refused'), 'no');
      });
      return;
    }
    saveVideo();
    try { window.open(st.url, '_blank', 'noopener,noreferrer'); } catch (e) {}
    S.walk.sent = true;
    step(t('sent_lap'), 'ok');
    copied.then(function (ok) {
      if (!ok && S.walk && S.walk.sent) step(t('nocopy'), 'no');
    });
  }

  /* ----------------------------------------------------------------- mounting */
  var loaded = false;
  function mount(box) {
    if (!loaded) { loaded = true; loadDraft(); }
    /* Already here, in the language the page is in: leave it alone, typed
       words and all. trends-nav.js calls this on every route event. */
    if (box.dataset.view === 'post' && ROOT && ROOT.parentNode === box && drawnIn === lang()) { BOX = box; return; }
    box.dataset.view = 'post';
    BOX = box;
    draw();
  }
  /* The language was changed while the panel is open: draw it again in the
     new one. Nothing is lost — every word typed lives in S, not in the page. */
  try {
    addEventListener('nc-lang', function () {
      if (BOX && ROOT && ROOT.parentNode === BOX && drawnIn !== lang()) draw();
    });
  } catch (e) {}

  window.NC_POST = { mount: mount, _caption: captionOf, _state: S };
})();
