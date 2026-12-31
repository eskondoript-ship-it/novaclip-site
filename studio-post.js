/* ============================================================================
   NOVACLIP — POST EVERYWHERE
   ============================================================================
   Asked for: "add a tool where you can post your videos to diffrent platforms
   at once", and then: "i want the post everywhere like buffer not like this".

   So it is laid out the way Buffer is: your channels along the top, one box to
   write in, and three ways to send it — now, into the queue, or at a time you
   pick. The queue fills your own weekly posting times. There is a calendar.

   WHAT IS AUTOMATIC AND WHAT IS NOT

   YouTube is automatic. studio-yt.js sends the video to the person's own
   channel with the time on it, and YouTube makes it public at that time. The
   phone can be off.

   TikTok, Instagram, Facebook and X are not, and the page says so. Each of
   those companies has to look at NovaClip and approve it before it may post
   for anybody, and none has. Until then their posts wait in the queue; at the
   time, the queue says it is time, and one press hands the video and that
   app's own caption to the phone's share menu. On a laptop the press copies
   the caption, saves the video and opens the upload page. Nothing of ours runs
   while the tab is shut, so for a reminder the time can be put in the phone's
   own calendar, which does ring.

   IT NEVER SAYS A VIDEO WAS POSTED UNLESS THAT IS KNOWN

   For YouTube, "sent" is said only after YouTube has answered with the video.
   For the others a share menu closing proves nothing, so the page asks "Is it
   up?" and only a yes is written down.

   WHERE THINGS ARE KEPT

   On this device. The posts and their videos are in IndexedDB "nc_post", so
   the queue is still there after a reload. A video is let go of as soon as it
   is up everywhere. NovaClip's own servers get nothing from this file.
   localStorage: "nc_xpost", the record of what is up, by title, shared with
   crosspost.js on publish.html; "nc_post_draft", what is being written;
   "nc_post_slots", the weekly posting times.

   THE WORDS COME FROM crosspost.js, which knows each place's limit and how
   many hashtags it takes. This file cuts to the limit once more before showing.

   GOES WITH: studio-yt.js (YouTube), crosspost.js, trends-nav.js (the menu row
   and the #/post address), trends.html (loads all three).
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_POST) return;

  var KEY = 'nc_xpost', DRAFT = 'nc_post_draft', SLOTS = 'nc_post_slots';
  var MIN = 60000, DAY = 864e5, SOON = 10 * MIN;
  function first() { return { yt: 1, tt: 1, ig: 1 }; }

  var WORDS = {
    en: {
      h: 'Post everywhere', lede: 'Write it once. Post now, or line it up for later.',
      chans: 'Your channels', connect: 'Connect', recon: 'Connect again', discon: 'Disconnect',
      yt_on: 'Posts by itself', yt_off: 'Connect it and it posts by itself', yt_old: 'Google asks again after about an hour',
      other: 'One press when it is time',
      why_h: 'Why does only YouTube post by itself?',
      why: 'YouTube lets a website send a video with a time on it. TikTok, Instagram, Facebook and X must approve NovaClip first, and they have not yet. Until then NovaClip gets everything ready, tells you when it is time, and you press once.',
      neu: 'New post', v_queue: 'Queue', v_cal: 'Calendar', v_done: 'Posted', v_times: 'Posting times',
      c_new: 'New post', c_edit: 'Change this post',
      pick: 'Choose a video', change: 'Choose another video', nofile: 'No video chosen yet.', notvideo: 'That file is not a video. Choose a video file.',
      to: 'Post to', title: 'Title', title_ph: 'What is the video called?',
      desc: 'Description', desc_ph: 'Say what happens. The first line is what people see first.',
      tags: 'Hashtags', tags_ph: 'gaming, minecraft, tips', tags_hint: 'Each app keeps only as many as it allows.',
      caps: 'How it looks in each app', cap_for: 'Caption for {name}', auto: 'Write it for me again', own: 'You changed this one.',
      yt_title: 'YouTube has its own box for the title, so it is not in here.',
      yt_h: 'YouTube needs to know', kids: 'Is this video made for children under 13?', kids_y: 'Yes, for young children', kids_n: 'No',
      ai: 'It shows something realistic that was made or changed with AI', vis: 'Who can see it', pub: 'Everyone', unl: 'Only people with the link', pri: 'Only me',
      vis_pub: 'YouTube makes it public at that time.', vis_now: 'YouTube gets it straight away and it stays on \u201c{vis}\u201d. A time only works with \u201cEveryone\u201d. The other apps still wait for the time.',
      when: 'When?', w_now: 'Now', w_queue: 'Next free time', w_pick: 'Pick a time', w_next: 'It goes in here: {when}.', w_none: 'No posting times are set. Add one under Posting times.',
      w_at: 'Day and time', go_now: 'Post now', go_queue: 'Add to queue', go_pick: 'Schedule', save: 'Save changes', cancel: 'Cancel',
      need_file: 'Choose your video first.', need_title: 'Write a title first.', need_pick: 'Pick at least one place.', need_kids: 'Answer the question for YouTube: is it made for children?',
      need_words: 'YouTube does not take < and >. Give the title some other letters too.', need_short: 'Your words for YouTube are too long. Shorten them until the number is 5000 or less.',
      need_time: 'Pick a time at least 10 minutes from now.', need_slot: 'Add a posting time first, or pick a time yourself.',
      nokeep: 'This device has no room to keep the video. It works now, but do not close this page before it is posted.',
      q_none: 'Nothing is lined up.', q_none_p: 'Press New post to add your first video.', d_none: 'Nothing posted yet.',
      today: 'Today', tomorrow: 'Tomorrow', due: 'It is time', due_n: '{n} of your posts are ready to go out.', due_1: '1 of your posts is ready to go out.', due_see: 'Show me',
      s_wait: 'Waiting', s_due: 'Needs your press', s_ask: 'Needs your answer', s_up: 'Sending {p}%', s_sched: 'Set on YouTube', s_live: 'On YouTube', s_fail: 'Not sent', s_done: 'Posted', s_priv: 'On YouTube, private',
      up_stay: 'Keep this page open until it reaches 100%. After that you can close it.',
      sched_p: 'YouTube has the video and will make it public at this time. You can close NovaClip.',
      old_p: 'YouTube already had this video, with the title and time from before you changed them. Change them in YouTube Studio.',
      noat_p: 'YouTube has the video but did not take the time. It is private now. Set the time in YouTube Studio.',
      priv_p: 'YouTube has the video, and your channel made it private. Change that in YouTube Studio if you want.',
      open_yt: 'Open in YouTube Studio', retry: 'Try again', byhand: 'Post it by hand',
      e_auth: 'Google\u2019s permission ran out. Connect YouTube again, then press Try again.', e_perm: 'Google did not give permission to upload. Connect again and tick every box.',
      e_nochannel: 'That Google account has no YouTube channel. Use the account your channel is on.', e_quota: 'NovaClip has used up its YouTube uploads for today. Try tomorrow, or post it by hand.',
      e_limit: 'YouTube says this channel has uploaded enough for today. Try tomorrow.', e_when: 'YouTube did not accept that time. Change it and try again.',
      e_net: 'The internet dropped. Press Try again and it carries on from where it stopped.', e_stop: 'The page was closed before it finished. Press Try again and it carries on.',
      e_busy: 'This video is already being sent in another tab.', e_other: 'YouTube did not take it.', e_lost: 'The video is not on this device any more. Press Change and choose it again.',
      e_popup: 'Your browser blocked the Google window. Allow pop-ups for this page and press Connect again.', e_closed: 'The Google window closed before it finished. Press Connect to try again.',
      e_signin: 'Google did not let you in. If it said \u201cAccess blocked\u201d, this is not switched on for your account yet.',
      e_lock: 'Socials are switched off in your family settings, so YouTube cannot be connected here.',
      connected: 'Connected to {name}.', dropped: 'YouTube is disconnected. What is already set on YouTube stays there.',
      now_btn: 'Post it now', edit: 'Change', del: 'Remove', del_sure: 'Remove it?', del_yes: 'Yes, remove', del_no: 'Keep it', del_yt: 'It stays on YouTube. Remove it there too if you want.',
      remind: 'Remind me', remind_p: 'A calendar file was saved. Open it and your phone will ring at the time.', remind_t: 'Post on NovaClip: {title}',
      send_phone: 'Send to {name}', send_lap: 'Copy the caption and open {name}',
      p_phone: 'Your phone\u2019s share menu opens. Choose {name} there. The caption is copied too, in case the app leaves it out: press and hold to paste it.',
      p_lap: 'This copies the caption, saves the video to your Downloads folder and opens {name} in a new tab.', p_lap2: 'This copies the caption and opens {name} in a new tab. Your video is already in your Downloads folder.',
      ay_p: 'YouTube is connected now. Answer this and it is sent.', ay_p2: 'YouTube is connected now. Press once and it is sent.', ay_vis: 'Who can see it: {vis}. Press Change to pick something else.', ay_go: 'Send to YouTube',
      ask: 'Is it up?', yes: 'Yes, it is posted', no: 'Not yet',
      sent_phone: 'Handed to your phone. Finish it in the app, then come back here.', sent_lap: 'Caption copied. Finish it in the new tab, then come back here.',
      closed: 'You closed the share menu. Press the button to try again.', refused: 'Your phone would not share the file, so the caption was copied and the upload page was opened instead.',
      nocopy: 'The caption could not be copied. Press Change to see it and copy it yourself.', blocked: 'Your browser blocked the new tab. The caption is copied: open {name} yourself.',
      t_p: 'Add to queue uses the next free time from this list.', t_days: 'Days', t_times: 'Times', t_add: 'Add a time', t_del: 'Remove {time}', t_max: 'Six times a day is the most.',
      m_prev: 'Month before', m_next: 'Next month', posts_n: '{n} posts', m_day: 'Nothing on this day.',
      priv: 'Your queue stays on this device. A video goes only where you send it: to YouTube if you connect it, or to the app you choose. NovaClip\u2019s servers do not get it.',
      missing: 'A file this tool needs did not load. Reload the page.', more: 'more', ready: 'Added for {when}.', saved: 'Saved.'
    },
    id: {
      h: 'Posting ke semua', lede: 'Tulis sekali. Posting sekarang, atau jadwalkan untuk nanti.',
      chans: 'Kanalmu', connect: 'Hubungkan', recon: 'Hubungkan lagi', discon: 'Putuskan',
      yt_on: 'Posting sendiri', yt_off: 'Hubungkan, lalu ia posting sendiri', yt_old: 'Google bertanya lagi setelah sekitar satu jam',
      other: 'Satu tekan saat waktunya',
      why_h: 'Kenapa hanya YouTube yang posting sendiri?',
      why: 'YouTube mengizinkan situs web mengirim video beserta jamnya. TikTok, Instagram, Facebook, dan X harus menyetujui NovaClip dulu, dan itu belum terjadi. Sampai saat itu NovaClip menyiapkan semuanya, memberi tahu saat waktunya, dan kamu menekan sekali.',
      neu: 'Posting baru', v_queue: 'Antrean', v_cal: 'Kalender', v_done: 'Sudah tayang', v_times: 'Jam posting',
      c_new: 'Posting baru', c_edit: 'Ubah posting ini',
      pick: 'Pilih video', change: 'Pilih video lain', nofile: 'Belum ada video yang dipilih.', notvideo: 'File itu bukan video. Pilih file video.',
      to: 'Posting ke', title: 'Judul', title_ph: 'Apa judul videonya?',
      desc: 'Deskripsi', desc_ph: 'Ceritakan isinya. Baris pertama adalah yang dilihat orang lebih dulu.',
      tags: 'Hashtag', tags_ph: 'gaming, minecraft, tips', tags_hint: 'Tiap aplikasi hanya memakai sebanyak yang diizinkannya.',
      caps: 'Tampilannya di tiap aplikasi', cap_for: 'Teks untuk {name}', auto: 'Tuliskan lagi untukku', own: 'Yang ini sudah kamu ubah.',
      yt_title: 'YouTube punya kotak sendiri untuk judul, jadi judulnya tidak ada di sini.',
      yt_h: 'YouTube perlu tahu', kids: 'Apakah video ini dibuat untuk anak di bawah 13 tahun?', kids_y: 'Ya, untuk anak kecil', kids_n: 'Tidak',
      ai: 'Video ini menampilkan hal realistis yang dibuat atau diubah dengan AI', vis: 'Siapa yang bisa melihat', pub: 'Semua orang', unl: 'Hanya yang punya tautan', pri: 'Hanya aku',
      vis_pub: 'YouTube menayangkannya untuk semua orang pada waktu itu.', vis_now: 'YouTube langsung menerimanya dan videonya tetap \u201c{vis}\u201d. Waktu hanya berlaku untuk \u201cSemua orang\u201d. Aplikasi lain tetap menunggu waktunya.',
      when: 'Kapan?', w_now: 'Sekarang', w_queue: 'Jam kosong berikutnya', w_pick: 'Pilih waktu', w_next: 'Masuk di sini: {when}.', w_none: 'Belum ada jam posting. Tambahkan di Jam posting.',
      w_at: 'Hari dan jam', go_now: 'Posting sekarang', go_queue: 'Tambah ke antrean', go_pick: 'Jadwalkan', save: 'Simpan perubahan', cancel: 'Batal',
      need_file: 'Pilih videomu dulu.', need_title: 'Tulis judul dulu.', need_pick: 'Pilih minimal satu tempat.', need_kids: 'Jawab pertanyaan untuk YouTube: apakah dibuat untuk anak-anak?',
      need_words: 'YouTube tidak menerima < dan >. Beri judulnya huruf lain juga.', need_short: 'Teksmu untuk YouTube terlalu panjang. Pendekkan sampai angkanya 5000 atau kurang.',
      need_time: 'Pilih waktu minimal 10 menit dari sekarang.', need_slot: 'Tambahkan jam posting dulu, atau pilih waktunya sendiri.',
      nokeep: 'Perangkat ini tidak punya ruang untuk menyimpan videonya. Sekarang tetap bisa, tetapi jangan tutup halaman ini sebelum diposting.',
      q_none: 'Antrean masih kosong.', q_none_p: 'Tekan Posting baru untuk menambah video pertamamu.', d_none: 'Belum ada yang diposting.',
      today: 'Hari ini', tomorrow: 'Besok', due: 'Sudah waktunya', due_n: '{n} postinganmu siap dikirim.', due_1: '1 postinganmu siap dikirim.', due_see: 'Tampilkan',
      s_wait: 'Menunggu', s_due: 'Perlu kamu tekan', s_ask: 'Perlu jawabanmu', s_up: 'Mengirim {p}%', s_sched: 'Terjadwal di YouTube', s_live: 'Di YouTube', s_fail: 'Belum terkirim', s_done: 'Sudah diposting', s_priv: 'Di YouTube, pribadi',
      up_stay: 'Biarkan halaman ini terbuka sampai 100%. Setelah itu boleh ditutup.',
      sched_p: 'YouTube sudah punya videonya dan akan menayangkannya pada waktu ini. Kamu boleh menutup NovaClip.',
      old_p: 'YouTube sudah punya video ini, dengan judul dan waktu sebelum kamu mengubahnya. Ubah di YouTube Studio.',
      noat_p: 'YouTube sudah punya videonya tetapi tidak menerima waktunya. Sekarang videonya pribadi. Atur waktunya di YouTube Studio.',
      priv_p: 'YouTube sudah punya videonya, dan kanalmu membuatnya pribadi. Ubah di YouTube Studio kalau mau.',
      open_yt: 'Buka di YouTube Studio', retry: 'Coba lagi', byhand: 'Posting sendiri',
      e_auth: 'Izin dari Google sudah habis. Hubungkan YouTube lagi, lalu tekan Coba lagi.', e_perm: 'Google tidak memberi izin mengunggah. Hubungkan lagi dan centang semua kotak.',
      e_nochannel: 'Akun Google itu tidak punya kanal YouTube. Pakai akun tempat kanalmu berada.', e_quota: 'Jatah unggah YouTube NovaClip hari ini sudah habis. Coba besok, atau posting sendiri.',
      e_limit: 'Kata YouTube, kanal ini sudah cukup banyak mengunggah hari ini. Coba besok.', e_when: 'YouTube tidak menerima waktu itu. Ubah lalu coba lagi.',
      e_net: 'Internet terputus. Tekan Coba lagi dan pengiriman berlanjut dari tempat berhentinya.', e_stop: 'Halaman ditutup sebelum selesai. Tekan Coba lagi dan pengiriman berlanjut.',
      e_busy: 'Video ini sedang dikirim di tab lain.', e_other: 'YouTube tidak menerimanya.', e_lost: 'Videonya sudah tidak ada di perangkat ini. Tekan Ubah dan pilih lagi.',
      e_popup: 'Browsermu memblokir jendela Google. Izinkan pop-up untuk halaman ini lalu tekan Hubungkan lagi.', e_closed: 'Jendela Google tertutup sebelum selesai. Tekan Hubungkan untuk mencoba lagi.',
      e_signin: 'Google tidak mengizinkanmu masuk. Kalau tertulis \u201cAkses diblokir\u201d, fitur ini belum aktif untuk akunmu.',
      e_lock: 'Media sosial dimatikan di pengaturan keluargamu, jadi YouTube tidak bisa dihubungkan di sini.',
      connected: 'Terhubung ke {name}.', dropped: 'YouTube diputuskan. Yang sudah terjadwal di YouTube tetap di sana.',
      now_btn: 'Posting sekarang', edit: 'Ubah', del: 'Hapus', del_sure: 'Hapus posting ini?', del_yes: 'Ya, hapus', del_no: 'Biarkan', del_yt: 'Videonya tetap ada di YouTube. Hapus juga di sana kalau mau.',
      remind: 'Ingatkan aku', remind_p: 'File kalender tersimpan. Buka filenya dan HP-mu akan berbunyi pada waktunya.', remind_t: 'Posting di NovaClip: {title}',
      send_phone: 'Kirim ke {name}', send_lap: 'Salin teks dan buka {name}',
      p_phone: 'Menu bagikan di HP-mu akan terbuka. Pilih {name} di sana. Teksnya juga disalin, kalau-kalau aplikasinya tidak mengisinya: tekan lama untuk menempel.',
      p_lap: 'Ini menyalin teks, menyimpan video ke folder Unduhan, dan membuka {name} di tab baru.', p_lap2: 'Ini menyalin teks dan membuka {name} di tab baru. Videomu sudah ada di folder Unduhan.',
      ay_p: 'YouTube sudah terhubung. Jawab ini dan videonya dikirim.', ay_p2: 'YouTube sudah terhubung. Tekan sekali dan videonya dikirim.', ay_vis: 'Yang bisa melihat: {vis}. Tekan Ubah untuk memilih yang lain.', ay_go: 'Kirim ke YouTube',
      ask: 'Sudah tayang?', yes: 'Ya, sudah diposting', no: 'Belum',
      sent_phone: 'Sudah diserahkan ke HP-mu. Selesaikan di aplikasinya, lalu kembali ke sini.', sent_lap: 'Teks disalin. Selesaikan di tab baru, lalu kembali ke sini.',
      closed: 'Kamu menutup menu bagikan. Tekan tombolnya untuk mencoba lagi.', refused: 'HP-mu tidak mau membagikan filenya, jadi teks disalin dan halaman unggah dibuka.',
      nocopy: 'Teks tidak bisa disalin. Tekan Ubah untuk melihatnya dan salin sendiri.', blocked: 'Browsermu memblokir tab baru. Teksnya sudah disalin: buka {name} sendiri.',
      t_p: 'Tambah ke antrean memakai jam kosong berikutnya dari daftar ini.', t_days: 'Hari', t_times: 'Jam', t_add: 'Tambah jam', t_del: 'Hapus {time}', t_max: 'Paling banyak enam jam sehari.',
      m_prev: 'Bulan sebelumnya', m_next: 'Bulan berikutnya', posts_n: '{n} posting', m_day: 'Tidak ada apa-apa di hari ini.',
      priv: 'Antreanmu tetap di perangkat ini. Video hanya pergi ke tempat yang kamu tuju: ke YouTube kalau kamu menghubungkannya, atau ke aplikasi yang kamu pilih. Server NovaClip tidak menerimanya.',
      missing: 'File yang dibutuhkan alat ini tidak termuat. Muat ulang halaman.', more: 'selengkapnya', ready: 'Ditambahkan untuk {when}.', saved: 'Tersimpan.'
    }
  };
  function lang() { try { return localStorage.getItem('nc_lang') === 'id' ? 'id' : 'en'; } catch (e) { return 'en'; } }
  function t(key, vars) {
    var s = (WORDS[lang()] || WORDS.en)[key] || WORDS.en[key] || '';
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }
  function X() { return window.NC_XPOST || null; }
  function Y() { return window.NC_YT || null; }
  function sites() { return (X() && X().sites) || []; }
  function site(id) { return sites().filter(function (s) { return s.id === id; })[0] || { id: id, name: id, cap: 2200, tags: 5, url: '' }; }
  function json(k, or) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : or; } catch (e) { return or; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* A parent who switched Socials off did not mean "except this page". */
  function locked() { var r = json('nc_rules', null); return !!(r && r.locks && r.locks.community); }
  function yts() { return !!(Y() && Y().ready() && !locked()); }

  /* ------------------------------------------------------------------- dates */
  function loc() { return lang() === 'id' ? 'id-ID' : 'en-GB'; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function day0(ms) { var d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  function dayName(ms) {
    var gap = Math.round((day0(ms) - day0(Date.now())) / DAY);
    if (gap === 0) return t('today');
    if (gap === 1) return t('tomorrow');
    return new Date(ms).toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function whenText(ms) { return dayName(ms) + ', ' + hm(ms); }
  function boxTime(ms) { var d = new Date(ms); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + hm(ms); }

  /* ---------------------------------------------------- the weekly posting times */
  function slots() {
    var s = json(SLOTS, null), days, times;
    if (!s || !Array.isArray(s.days) || !Array.isArray(s.times)) return { days: [0, 1, 2, 3, 4, 5, 6], times: ['17:00'] };
    days = s.days.filter(function (d) { return d >= 0 && d <= 6; });
    times = s.times.filter(function (x) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(x); }).slice(0, 6).sort();
    return { days: days, times: times };
  }
  /* The next time on the list that no other post has. Built from the calendar
     day, not by adding 24 hours, so it is still right the day the clocks move. */
  function nextFree(skip) {
    var s = slots(), now = Date.now(), used = {}, d = new Date();
    POSTS.forEach(function (p) { if (p.id !== skip && p.when) used[Math.floor(p.when / MIN)] = 1; });
    if (!s.days.length || !s.times.length) return 0;
    for (var i = 0; i < 400; i++) {
      var on = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      if (s.days.indexOf(on.getDay()) < 0) continue;
      for (var j = 0; j < s.times.length; j++) {
        var h = s.times[j].split(':'), at = new Date(on.getFullYear(), on.getMonth(), on.getDate(), +h[0], +h[1]).getTime();
        if (at >= now + SOON && !used[Math.floor(at / MIN)]) return at;
      }
    }
    return 0;
  }

  /* ----------------------------------------------------------------- the store */
  var POSTS = [], dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (ok, no) {
      var r;
      try { r = indexedDB.open('nc_post', 1); } catch (e) { return no(e); }
      r.onupgradeneeded = function () { r.result.createObjectStore('posts', { keyPath: 'id' }); };
      r.onsuccess = function () { ok(r.result); };
      r.onerror = r.onblocked = function () { no(r.error || new Error('db')); };
    });
    return dbp;
  }
  function run(mode, f) {
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var tx = d.transaction('posts', mode), q = f(tx.objectStore('posts'));
        tx.oncomplete = function () { ok(q && q.result); };
        tx.onerror = tx.onabort = function () { no(tx.error || new Error('db')); };
      });
    });
  }
  function rowOf(p) {
    var row = {};
    Object.keys(p).forEach(function (k) { if (k.charAt(0) !== '_') row[k] = p[k]; });
    row.st = {};
    Object.keys(p.st).forEach(function (id) { row.st[id] = Object.assign({}, p.st[id]); });
    return row;
  }
  function absorb(p, row) {
    Object.keys(p).forEach(function (k) { if (k.charAt(0) !== '_') delete p[k]; });
    Object.assign(p, row);
  }
  /* WHOSE. The store is one for the whole browser, so every post carries the tag of the account
     it was made in (nova.js moves the tag when an account gets a name). Nobody sees, sends or
     removes somebody else's. */
  function me() { return window.ncMyTag ? window.ncMyTag() : ''; }
  function ours(row) { return !!row && (row.of || '') === me(); }
  /* ONE POST, SEVERAL TABS. The store is what is true: another tab may have
     finished the upload, or ticked TikTok, since this one last looked. So a
     change is made to the stored post and not to the copy on the screen, inside
     one transaction, and every other tab is told. `f` changes the row it is
     given. A post that another tab removed stays removed, unless `make`.
     Answers whether it is really in the store. */
  function change(p, f, make) {
    function edit(row) { f(row); trim(row); if (!row.of && me()) row.of = me(); return row; }
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var tx = d.transaction('posts', 'readwrite'), s = tx.objectStore('posts'), q = s.get(p.id), row = null;
        q.onsuccess = function () {
          row = q.result || (make || p._mem ? rowOf(p) : null);
          if (row) try { s.put(edit(row)); } catch (e) { tx.abort(); }
        };
        tx.oncomplete = function () { ok(row); };
        tx.onerror = tx.onabort = function () { no(tx.error || new Error('db')); };
      });
    }).then(function (row) {
      if (row) { absorb(p, row); p._mem = false; } else POSTS = POSTS.filter(function (q) { return q !== p; });
      tell(p.id);
      return true;
    }, function () { edit(p); p._mem = true; return false; });
  }
  function forget(p) {
    POSTS = POSTS.filter(function (q) { return q !== p; });
    return run('readwrite', function (s) { return s.delete(p.id); }).then(function () { tell(p.id); }, function () {});
  }
  var others = null;
  try {
    others = new BroadcastChannel('nc-post');
    others.onmessage = function (e) {
      var id = String(e.data || '');
      run('readonly', function (s) { return s.get(id); }).then(function (row) {
        var p = POSTS.filter(function (q) { return q.id === id; })[0];
        if (row && !ours(row)) return;
        if (!row) POSTS = POSTS.filter(function (q) { return q.id !== id; });
        else if (p) absorb(p, row);
        else if (good(row)) POSTS.push(row);
        list();
      }, function () {});
    };
  } catch (e) {}
  function tell(id) { try { if (others) others.postMessage(id); } catch (e) {} }
  function good(p) { return !!(p && p.id && p.st && Array.isArray(p.sites)); }
  var loadedOnce = null;
  function load() {
    if (!loadedOnce) loadedOnce = Promise.resolve(window.ncOwned && window.ncOwned()).then(function () { return run('readonly', function (s) { return s.getAll(); }); }).then(function (all) {
      POSTS = POSTS.concat((all || []).filter(good).filter(ours));
      POSTS.forEach(function (p) { if (p.st.yt && p.st.yt.s === 'up') stale(p); });
    }, function () {});
    return loadedOnce;
  }
  /* "Sending" found in the store: another tab may still be at it. If nobody
     holds the lock, the page that was sending it is gone. */
  function stale(p) {
    lock(p, function () { return change(p, function (r) { if (r.st.yt && r.st.yt.s === 'up') { r.st.yt.s = 'fail'; r.st.yt.why = 'stop'; } }).then(list); }, function () {});
  }
  function lock(p, f, busy) {
    if (!navigator.locks || !navigator.locks.request) return Promise.resolve(f());
    return navigator.locks.request('nc-post-' + p.id, { ifAvailable: true }, function (l) { return l ? f() : busy(); });
  }

  /* ------------------------------------------------------------ what is up where */
  function mark(p, id) {
    var k = p.title.trim().slice(0, 80);
    if (!k) return;
    var all = json(KEY, {});
    if (!all[k]) all[k] = {};
    all[k][id] = Date.now();
    put(KEY, all);
  }
  var OVER = { done: 1, live: 1, priv: 1, noat: 1 };
  function over(p, id) { var s = p.st[id] || {}; return !!OVER[s.s] || (s.s === 'sched' && p.when <= Date.now()); }
  function finished(p) { return p.sites.every(function (id) { return over(p, id); }); }
  function waiting(p) { return p.sites.filter(function (id) { return (p.st[id] || {}).s === 'wait'; }); }
  function due(p) { return p.when <= Date.now() && waiting(p).length > 0; }
  /* YouTube already has it, or is getting it: its words and time are there now,
     not here, so changing them here would be a lie. */
  function fixed(p) { var s = (p.st.yt || {}).s; return s === 'up' || s === 'sched' || OVER[s]; }
  function trim(p) {
    /* a video nobody needs any more is a hundred megabytes of a cheap phone */
    var needs = p.sites.some(function (id) { var s = (p.st[id] || {}).s; return s === 'wait' || s === 'up' || s === 'fail'; });
    if (!needs) p.file = null;
  }

  /* --------------------------------------------------------------- the captions */
  function tagList(s) {
    var seen = {}, out = [];
    String(s || '').split(/[\s,#]+/).forEach(function (w) {
      var k = w.toLowerCase();
      if (w && !seen[k] && w.length < 40 && out.length < 30) { seen[k] = 1; out.push(w); }
    });
    return out;
  }
  /* How long it is, the way that place counts: YouTube counts bytes, and one
     emoji is four of them. */
  function long(id, text) { return id === 'yt' && Y() && Y().weight ? Y().weight(text) : text.length; }
  /* Inside the limit every time: the description is shortened at a word until
     the whole thing fits, which keeps the hashtags on the end. */
  function captionOf(st) {
    var src = { title: C.title.trim(), desc: C.desc.trim(), tags: tagList(C.tags) }, tries = 0;
    src.hook = X().hookOf(src.title, src.desc);
    var text = X().captionFor(st, src);
    while (long(st.id, text) > st.cap && src.desc && tries++ < 12) {
      var off = long(st.id, text) - st.cap;
      if (st.id === 'yt') off = Math.ceil(off * src.desc.length / Math.max(1, long('yt', src.desc)));
      var room = Math.max(0, src.desc.length - off - 2), cut = src.desc.slice(0, room), sp = cut.lastIndexOf(' ');
      if (sp > room * 0.6) cut = cut.slice(0, sp);
      src.desc = cut.replace(/[\s,;:.-]+$/, '') + '\u2026';
      text = X().captionFor(st, src);
    }
    return text.slice(0, st.cap);
  }
  function capNow(id) { return C.own[id] != null ? C.own[id] : captionOf(site(id)); }

  /* ------------------------------------------------------------------ composing */
  var C = null, OPEN = false, TAB = '';
  function blank() { return { id: '', file: null, thumb: '', title: '', desc: '', tags: '', picks: first(), own: {}, mode: 'queue', at: 0, kids: '', ai: false, vis: 'public' }; }
  function loadDraft() {
    C = blank();
    var d = json(DRAFT, null);
    if (!d) return;
    C.title = String(d.title || '').slice(0, 100); C.desc = String(d.desc || '').slice(0, 5000); C.tags = String(d.tags || '').slice(0, 400);
    if (d.vis === 'unlisted' || d.vis === 'private') C.vis = d.vis;
    if (d.picks && typeof d.picks === 'object') C.picks = d.picks;
    if (d.own && typeof d.own === 'object') C.own = d.own;
  }
  function saveDraft() { if (!C.id) put(DRAFT, { title: C.title, desc: C.desc, tags: C.tags, picks: C.picks, own: C.own, vis: C.vis }); }
  function picked() { return sites().filter(function (s) { return C.picks[s.id]; }); }

  /* One small still, so the queue shows which video is which. */
  function still(file) {
    return new Promise(function (ok) {
      var v = document.createElement('video'), u = URL.createObjectURL(file), over = false;
      function end(r) { if (over) return; over = true; try { URL.revokeObjectURL(u); v.removeAttribute('src'); v.load(); } catch (e) {} ok(r || ''); }
      setTimeout(end, 5000);
      v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = function () { try { v.currentTime = Math.min(0.6, (v.duration || 1) / 3); } catch (e) { end(); } };
      v.onseeked = function () {
        try {
          var c = document.createElement('canvas'), k = 240 / Math.max(v.videoWidth, v.videoHeight, 1);
          c.width = Math.max(1, Math.round(v.videoWidth * k)); c.height = Math.max(1, Math.round(v.videoHeight * k));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          end(c.toDataURL('image/jpeg', 0.7));
        } catch (e) { end(); }
      };
      v.onerror = function () { end(); };
      v.src = u;
    });
  }

  /* ---------------------------------------------------------------- YouTube's part */
  /* A video with a time on it becomes public at that time, whatever else was
     chosen. So "Only me" and "Only people with the link" go up with no time. */
  function timed(p) { return (p.vis || 'public') === 'public' && p.when > Date.now() + MIN; }
  function ytFail(p, why, more) {
    return change(p, function (r) { var s = r.st.yt; if (!s || fixed(r) && s.s !== 'up') return; s.s = 'fail'; s.why = why; s.more = more || ''; });
  }
  function landed(p, r) {
    return change(p, function (row) {
      var s = row.st.yt || (row.st.yt = {});
      s.vid = r.id; s.sess = null; s.why = ''; s.old = !!r.old;
      if (r.old && r.publishAt) row.when = Date.parse(r.publishAt) || row.when;
      if (r.publishAt) s.s = 'sched';
      else if (timed(row) && r.privacy === 'private') s.s = 'noat';
      else if (r.privacy === 'private' && row.vis !== 'private') s.s = 'priv';
      else s.s = 'live';
    }).then(function () {
      mark(p, 'yt');
      /* A video that is up, or waiting at YouTube for its hour, counts as published. */
      try { if (typeof window.logSkill === 'function') window.logSkill('editing'); } catch (e) {}
    });
  }
  function sendYt(p) {
    if (!p.file) return ytFail(p, 'lost').then(list);
    if (!yts()) return ytFail(p, locked() ? 'lock' : 'auth').then(list);
    return lock(p, function () {
      var go = false;
      p._pc = 0; live++;
      return change(p, function (r) { var s = r.st.yt; go = !!s && (!fixed(r) || s.s === 'up'); if (go) { s.s = 'up'; s.why = ''; } }).then(function () {
        list();
        if (!go || !p.file) { live--; return; }
        var s = p.st.yt;
        return Y().upload({ file: p.file, title: p.title, desc: p.caps.yt || '', tags: tagList(p.tags), when: timed(p) ? p.when : 0,
          vis: p.vis, kids: p.kids, ai: p.ai, session: s.sess || null }, {
          progress: function (f) { p._pc = Math.floor(f * 100); pct(p); },
          session: function (o) { return change(p, function (r) { if (r.st.yt) r.st.yt.sess = o; }); }
        }).then(function (r) { return landed(p, r); }, function (e) { return ytFail(p, (e && e.code) || 'other', e && e.more); })
          .then(function () { live--; list(); chans(); });
      });
    }, function () { say('#peSay', 'no', t('e_busy')); });
  }
  var live = 0;
  try { addEventListener('beforeunload', function (e) { if (live > 0) { e.preventDefault(); e.returnValue = ''; } }); } catch (e) {}

  /* ------------------------------------------------------------------ handing over */
  var saved = {};
  function asFile(p) {
    if (!p.file) return null;
    try { return p.file instanceof File ? p.file : new File([p.file], p.name || 'video.mp4', { type: p.file.type || 'video/mp4' }); } catch (e) { return null; }
  }
  function canShare(f) {
    if (!f || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
    try { return !!navigator.canShare({ files: [f] }); } catch (e) { return false; }
  }
  function copy(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text); } catch (e) {}
    return new Promise(function (ok, no) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var did = document.execCommand('copy'); ta.remove();
        if (did) ok(); else no(new Error('copy'));
      } catch (e) { no(e); }
    });
  }
  function download(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 20000);
  }
  function capOut(p, id) { return id === 'yt' ? (p.title + '\n\n' + (p.caps.yt || '')).trim() : (p.caps[id] || ''); }
  /* ONE PRESS, AND EVERYTHING IN IT HAPPENS INSIDE THE PRESS. The share menu, a
     new tab and the clipboard are only allowed while the browser can see a
     finger on a button, so nothing here waits for anything before it. */
  /* No "noopener" word here: with it the browser always answers "nothing", also
     when the tab did open, and then nobody can tell that it was blocked. The new
     page is cut off from this one by hand instead. */
  function tab(url) {
    try { var w = window.open(url, '_blank'); if (!w) return false; w.opener = null; return true; } catch (e) { return false; }
  }
  function hand(p, id, phone, file) {
    var text = capOut(p, id), st = site(id), copied = copy(text).then(function () { return true; }, function () { return false; });
    p._at = id;
    if (phone) {
      var sharing;
      try { sharing = navigator.share({ files: [file], text: text, title: p.title }); } catch (e) { sharing = Promise.reject(e); }
      return Promise.resolve(sharing).then(function () { p._sent = true; note(p, 'ok', t('sent_phone')); }, function (e) {
        if (e && e.name === 'AbortError') return note(p, '', t('closed'));
        p._sent = true; note(p, 'no', tab(st.url) ? t('refused') : t('blocked', { name: st.name }));
      });
    }
    if (!saved[p.id]) { try { download(file, p.name || 'video.mp4'); saved[p.id] = 1; } catch (e) {} }
    var opened = tab(st.url);
    p._sent = true; note(p, opened ? 'ok' : 'no', opened ? t('sent_lap') : t('blocked', { name: st.name }));
    copied.then(function (ok) { if (!ok && p._sent) note(p, 'no', t('nocopy')); });
  }
  function note(p, kind, text) { p._say = [kind, text]; list(); }
  function answer(p, yes) {
    var id = p._at, left = waiting(p), i = left.indexOf(id);
    p._sent = false; p._say = null;
    p._at = left[i + 1] || left[0];
    if (yes) mark(p, id);
    (yes ? change(p, function (r) { if (r.st[id]) r.st[id].s = 'done'; }) : Promise.resolve()).then(list);
  }

  /* A reminder that rings with this page shut: the phone's own calendar. */
  function ics(p) {
    function z(ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''); }
    function esc(s) { return String(s).replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' '); }
    /* A line of a calendar file may be 75 bytes, and an emoji is four. What is
       longer goes on in the next line, which then starts with a space. */
    function fold(line) {
      var out = '', n = 0, enc = new TextEncoder();
      Array.from(line).forEach(function (c) { var b = enc.encode(c).length; if (n + b > 75) { out += '\r\n '; n = 1; } out += c; n += b; });
      return out;
    }
    var title = esc(t('remind_t', { title: p.title }));
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//NovaClip//Post everywhere//EN', 'BEGIN:VEVENT', 'UID:' + p.id + '@novaclip.org',
      'DTSTAMP:' + z(Date.now()), 'DTSTART:' + z(p.when), 'DTEND:' + z(p.when + 10 * MIN), 'SUMMARY:' + title, 'URL:https://novaclip.org/trends.html#/post',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:NovaClip', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }

  /* -------------------------------------------------------------------- drawing */
  var BOX = null, ROOT = null, drawnIn = '', VIEW = 'queue', MONTH = 0, PICKDAY = 0;
  /* Everything typed goes in as text, never as markup. */
  function el(tag, a, kids) {
    var e = document.createElement(tag);
    Object.keys(a || {}).forEach(function (k) {
      var v = a[k];
      if (v == null || v === false) return;
      if (k === 'text') e.textContent = v;
      else if (k === 'cls') e.className = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    if (tag === 'button' && !e.getAttribute('type')) e.type = 'button';
    return e;
  }
  function $(s) { return ROOT ? ROOT.querySelector(s) : null; }
  function say(where, kind, text) {
    var s = $(where); if (!s) return;
    s.className = 'say' + (kind ? ' ' + kind : ''); s.textContent = text || ''; s.style.display = text ? '' : 'none';
  }
  var LOGO = { yt: ['\u25B6', '#e11d2e'], tt: ['\u266A', '#0b0b12'], ig: ['\u25CE', '#c13584'], fb: ['f', '#1877f2'], x: ['X', '#111318'] };
  function logo(id) { var l = LOGO[id] || ['\u2022', '#7c5cff']; return el('span', { cls: 'pe-logo', 'aria-hidden': 'true', style: 'background:' + l[1], text: l[0] }); }

  var CSS = [
    '#ncPost .pe-h2{font-size:1.05rem;font-weight:800;margin:0 0 10px}',
    /* 16px: under that an iPhone zooms the page in on every tap into a box. */
    '#ncPost input[type=text],#ncPost input[type=time],#ncPost input[type=datetime-local],#ncPost select,#ncPost textarea{font-size:16px;min-height:44px;max-width:100%}',
    '#ncPost textarea{min-height:104px}',
    '#ncPost .pe-hint{font-size:.84rem;opacity:.75;margin:6px 0 0;line-height:1.5}',
    '#ncPost button,#ncPost .pe-btn{min-height:44px}',
    '#ncPost button:focus-visible,#ncPost summary:focus-visible,#ncPost #peFile:focus-visible + .pe-btn,#ncPost .pe-pick:focus-visible + .pe-face{outline:2px solid #22d3ee;outline-offset:2px}',
    '#ncPost #peFile,#ncPost .pe-pick{position:absolute;width:1px;height:1px;min-height:0;opacity:0;overflow:hidden;padding:0;border:0}',
    '#ncPost .pe-btn{display:inline-flex;align-items:center;justify-content:center;margin:0;opacity:1;border:1px solid color-mix(in srgb,currentColor 24%,transparent);background:color-mix(in srgb,currentColor 8%,transparent);border-radius:11px;padding:10px 16px;font-size:.9rem;font-weight:700;cursor:pointer}',
    '#ncPost .pe-logo{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:0 0 auto;border-radius:9px;color:#fff;font-weight:800;font-size:.95rem;border:1px solid rgba(255,255,255,.22)}',
    '#ncPost .pe-chans{display:grid;gap:8px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}',
    '#ncPost .pe-chan{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:12px;border:1px solid color-mix(in srgb,currentColor 16%,transparent);min-width:0}',
    '#ncPost .pe-chan div{min-width:0;flex:1}#ncPost .pe-chan b{display:block;font-size:.93rem;overflow-wrap:anywhere;line-height:1.25}',
    '#ncPost .pe-chan small{display:block;font-size:.8rem;opacity:.75;line-height:1.35}#ncPost .pe-chan.is-on{border-color:#22c55e}',
    '#ncPost .pe-chan button{padding:8px 12px;font-size:.84rem}',
    '#ncPost details{margin-top:12px;font-size:.9rem;line-height:1.55}#ncPost summary{cursor:pointer;font-weight:700;min-height:32px}',
    '#ncPost .pe-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 16px}',
    '#ncPost .pe-tabs{display:flex;gap:4px;overflow-x:auto;max-width:100%;padding:3px}',
    '#ncPost .pe-tabs button{white-space:nowrap;padding:9px 13px;background:transparent;border-color:transparent}',
    '#ncPost .pe-tabs button[aria-selected=true]{background:color-mix(in srgb,#7c5cff 26%,transparent);border-color:#7c5cff}',
    '#ncPost .pe-comp{display:grid;gap:18px;grid-template-columns:minmax(0,1fr)}',
    '@media(min-width:900px){#ncPost .pe-comp{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}',
    '#ncPost .pe-to{display:flex;flex-wrap:wrap;gap:8px}#ncPost .pe-to label{margin:0;opacity:1;position:relative}',
    '#ncPost .pe-face{display:flex;align-items:center;gap:8px;min-height:44px;padding:5px 12px 5px 7px;border-radius:12px;cursor:pointer;font-size:.88rem;font-weight:700;border:1px solid color-mix(in srgb,currentColor 20%,transparent);opacity:.62}',
    '#ncPost .pe-pick:checked + .pe-face{opacity:1;border-color:#7c5cff;background:color-mix(in srgb,#7c5cff 18%,transparent)}',
    '#ncPost .pe-pick:checked + .pe-face::after{content:"\\2713";font-weight:900}',
    '#ncPost .pe-file{display:flex;align-items:center;gap:12px;flex-wrap:wrap}#ncPost #peFileName{margin:0;font-size:.9rem;overflow-wrap:anywhere;min-width:0}',
    '#ncPost .pe-th{width:54px;height:72px;object-fit:cover;border-radius:9px;background:#0b0b12;flex:0 0 auto}',
    '#ncPost .pe-look{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:14px;padding:12px}',
    '#ncPost .pe-pv{display:flex;gap:12px;margin:0 0 12px}#ncPost .pe-pv p{margin:0;font-size:.88rem;line-height:1.5;overflow-wrap:anywhere;min-width:0;white-space:pre-wrap}',
    '#ncPost .pe-count{font-size:.8rem;opacity:.75;font-variant-numeric:tabular-nums}',
    '#ncPost .pe-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:space-between;margin-top:6px}',
    '#ncPost .pe-opt{display:flex;align-items:center;gap:10px;margin:0;opacity:1;font-size:.92rem;min-height:44px;cursor:pointer}',
    '#ncPost .pe-opt input{width:22px;height:22px;min-height:0;flex:0 0 auto;margin:0;padding:0;accent-color:#7c5cff}',
    '#ncPost fieldset{border:1px solid color-mix(in srgb,currentColor 18%,transparent);border-radius:14px;padding:10px 14px 12px;margin:14px 0 0;min-width:0}',
    '#ncPost legend{font-weight:800;font-size:.92rem;padding:0 6px}',
    '#ncPost .pe-day{font-weight:800;margin:20px 0 8px;font-size:.98rem}#ncPost .pe-day:first-child{margin-top:0}',
    '#ncPost .pe-post{display:flex;gap:12px;padding:12px;border-radius:14px;margin-bottom:10px;border:1px solid color-mix(in srgb,currentColor 16%,transparent)}',
    '#ncPost .pe-post.is-due{border:2px solid #7c5cff}#ncPost .pe-main{min-width:0;flex:1}',
    '#ncPost .pe-main h3{margin:0;font-size:1rem;font-weight:800;overflow-wrap:anywhere}#ncPost .pe-time{font-size:.85rem;opacity:.8;font-variant-numeric:tabular-nums}',
    '#ncPost .pe-st{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.84rem}',
    '#ncPost .pe-st li{display:flex;align-items:center;gap:6px}#ncPost .pe-st .pe-logo{width:22px;height:22px;border-radius:7px;font-size:.72rem}',
    '#ncPost .pe-ok{font-weight:800}#ncPost .pe-ok::before{content:"\\2713 "}#ncPost .pe-bad{font-weight:800;text-decoration:underline}',
    '#ncPost .pe-prog{height:8px;border-radius:9px;background:color-mix(in srgb,currentColor 14%,transparent);overflow:hidden;margin-top:10px}#ncPost .pe-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7c5cff,#22d3ee)}',
    '#ncPost .pe-acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}#ncPost .pe-acts button,#ncPost .pe-acts a{font-size:.85rem;padding:8px 12px}',
    '#ncPost .pe-step{margin-top:12px;padding-top:12px;border-top:1px solid color-mix(in srgb,currentColor 16%,transparent)}#ncPost .pe-step p{margin:0 0 10px;font-size:.9rem;line-height:1.55}',
    '#ncPost .pe-send{width:100%}#ncPost .pe-empty{text-align:center;padding:34px 14px;border:1px dashed color-mix(in srgb,currentColor 28%,transparent);border-radius:16px}#ncPost .pe-empty b{display:block;margin-bottom:4px}',
    '#ncPost .pe-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}#ncPost .pe-cal span{font-size:.74rem;text-align:center;opacity:.75;font-weight:700;padding:4px 0}',
    '#ncPost .pe-cal button{padding:4px 2px;min-height:52px;display:flex;flex-direction:column;align-items:center;gap:3px;font-size:.88rem;border-radius:10px}',
    '#ncPost .pe-cal button[aria-pressed=true]{border-color:#22d3ee;border-width:2px}#ncPost .pe-cal button.is-today{font-weight:900;text-decoration:underline}',
    '#ncPost .pe-cal i{font-style:normal;font-size:.72rem;font-weight:800;background:#6d4aff;color:#fff;border-radius:8px;padding:1px 7px}',
    '#ncPost .pe-times{display:flex;flex-wrap:wrap;gap:8px}#ncPost .pe-tm{display:flex;gap:4px}#ncPost .pe-tm input{width:130px}#ncPost .pe-tm button{padding:8px 13px}',
    '#ncPost .pe-days{display:flex;flex-wrap:wrap;gap:6px}#ncPost .pe-days button[aria-pressed=true]{border-color:#7c5cff;background:color-mix(in srgb,#7c5cff 26%,transparent)}',
    '#ncPost .pe-priv{font-size:.82rem;opacity:.75;margin:16px 2px 0;line-height:1.5}',
    '@media(max-width:480px){#ncPost .pe-chans{grid-template-columns:repeat(2,minmax(0,1fr))}#ncPost .pe-chan[data-site=yt]{grid-column:1/-1}#ncPost .pe-chan:not([data-site=yt]) small{display:none}#ncPost .pe-chan:not([data-site=yt]){gap:7px;padding:7px}#ncPost .pe-chan:not([data-site=yt]) b{font-size:.82rem}#ncPost .pe-chan:not([data-site=yt]) .pe-logo{width:24px;height:24px;font-size:.78rem}#ncPost .pe-post{padding:10px;gap:10px}#ncPost .pe-bar .go{width:100%}#ncPost .pe-tabs button{padding:9px 10px;font-size:.85rem}}'
  ].join('');
  function css() {
    if (document.getElementById('pe-css')) return;
    document.head.appendChild(el('style', { id: 'pe-css', text: CSS }));
  }

  function draw() {
    css(); drawnIn = lang(); BOX.textContent = '';
    ROOT = el('div', { id: 'ncPost' }, [
      el('h1', { text: t('h') }), el('p', { cls: 'lede', text: t('lede') }),
      el('div', { id: 'peDue', role: 'status' }),
      el('div', { cls: 'card', id: 'peChans' }),
      el('div', { cls: 'card', id: 'peComp', style: 'display:none' }),
      el('div', { cls: 'pe-bar' }, [
        el('button', { cls: 'go', id: 'peNew', text: '+ ' + t('neu'), onclick: function () { compose(null); } }),
        el('div', { cls: 'pe-tabs', role: 'tablist' }, ['queue', 'cal', 'done', 'times'].map(function (v) {
          return el('button', { role: 'tab', 'data-v': v, text: t('v_' + v), onclick: function () { VIEW = v; list(); } });
        }))
      ]),
      el('div', { cls: 'say', id: 'peSay', role: 'status', style: 'display:none' }),
      el('div', { id: 'peList' }),
      el('p', { cls: 'pe-priv', text: t('priv') })
    ]);
    BOX.appendChild(ROOT);
    if (!X() || !Y()) say('#peSay', 'no', t('missing'));
    chans(); list();
    if (OPEN) comp();
    /* The first visit opens on the thing to do, not on an empty list. */
    load().then(function () { if (!POSTS.length && !OPEN && X()) compose(null, true); else list(); });
    if (Y() && !locked()) Y().warm().catch(function () {});
  }

  function chans(kind, text) {
    var box = $('#peChans'); if (!box) return;
    box.textContent = '';
    box.appendChild(el('h2', { cls: 'pe-h2', text: t('chans') }));
    box.appendChild(el('div', { cls: 'pe-chans' }, sites().map(function (st) {
      var yt = st.id === 'yt', ch = yt && Y() ? Y().channel() : null, on = yt && yts();
      return el('div', { cls: 'pe-chan' + (on ? ' is-on' : ''), 'data-site': st.id }, [logo(st.id),
        el('div', {}, [el('b', { text: ch ? ch.title : st.name }), el('small', { text: yt ? t(on ? 'yt_on' : ch ? 'yt_old' : 'yt_off') : t('other') })]),
        yt && Y() ? el('button', { cls: on ? '' : 'go', id: 'peConnect', text: t(on ? 'discon' : ch ? 'recon' : 'connect'), onclick: on ? leave : join }) : null]);
    })));
    box.appendChild(el('details', {}, [el('summary', { text: t('why_h') }), el('p', { cls: 'pe-hint', text: t('why') })]));
    box.appendChild(el('div', { cls: 'say' + (kind ? ' ' + kind : ''), id: 'peSayC', role: 'status', text: text || '', style: text ? '' : 'display:none' }));
  }
  function join() {
    if (locked()) return chans('no', t('e_lock'));
    var b = $('#peConnect'); if (b) b.disabled = true;
    Y().connect().then(function (c) { chans('ok', t('connected', { name: c.title })); return true; }, function (e) { chans('no', t('e_' + ((e && e.code) || 'other')) || t('e_other')); })
      .then(function (on) { if (OPEN) { ytBox(); whenBox(); } list(); if (on === true) catchUp(); });
  }
  /* What was lined up before YouTube was connected. A post that has its answers
     goes now, one after another, for the time that is on it. One without them
     asks on its card (askYt). One whose time has passed, or that is to be posted
     by hand, waits for a press. */
  function catchUp() {
    load().then(function () {
      POSTS.filter(function (p) { return canYt(p) && p.kids != null && p.when > Date.now() + MIN; })
        .reduce(function (q, p) { return q.then(function () { return canYt(p) && yts() ? sendYt(p) : null; }); }, Promise.resolve());
    });
  }
  function canYt(p) { var s = p.st.yt; return !!(s && s.s === 'wait' && !s.hand && p.file); }
  function leave() { Y().drop(); chans('ok', t('dropped')); if (OPEN) ytBox(); list(); }

  /* --------------------------------------------------------------- the composer */
  function compose(p, quiet) {
    if (p) {
      C = blank();
      C.id = p.id; C.file = asFile(p); C.thumb = p.thumb; C.title = p.title; C.desc = p.desc; C.tags = p.tags; C.picks = {}; C.own = {};
      p.sites.forEach(function (id) { C.picks[id] = 1; });
      C.kids = p.kids == null ? '' : p.kids ? 'y' : 'n'; C.ai = !!p.ai; C.vis = p.vis; C.mode = 'pick'; C.at = p.when > Date.now() + SOON ? p.when : 0;
      /* a caption is "own" only if it is not what would be written now */
      p.sites.forEach(function (id) { if (p.caps[id] !== captionOf(site(id))) C.own[id] = p.caps[id]; });
    } else if (!C || C.id) loadDraft();
    OPEN = true; TAB = ''; comp(); if (!quiet) say('#peSay', '', '');
    if (!quiet) { var b = $('#peComp'); try { b.scrollIntoView({ block: 'start', behavior: 'smooth' }); $('#peTitle').focus({ preventScroll: true }); } catch (e) {} }
  }
  function shut() { OPEN = false; var b = $('#peComp'); if (b) { b.textContent = ''; b.style.display = 'none'; $('#peNew').style.display = ''; } if (C && C.id) C = null; }

  function comp() {
    var box = $('#peComp'); if (!box) return;
    box.style.display = ''; box.textContent = ''; $('#peNew').style.display = 'none';
    function field(id, key, tag, max) {
      return [el('label', { 'for': id, text: t(key) }), el(tag, { id: id, type: tag === 'input' ? 'text' : null, maxlength: max, autocomplete: 'off', placeholder: t(key + '_ph'), value: C[key],
        oninput: function () { C[key] = this.value; saveDraft(); look(true); } })];
    }
    var left = el('div', {}, [
      el('input', { type: 'file', id: 'peFile', accept: 'video/*', 'aria-describedby': 'peFileName', onchange: function () { chosen(this.files && this.files[0]); } }),
      el('div', { cls: 'pe-file' }, [el('img', { cls: 'pe-th', id: 'peTh', alt: '', style: 'display:none' }), el('label', { cls: 'pe-btn', 'for': 'peFile', id: 'pePick' }), el('p', { id: 'peFileName', 'aria-live': 'polite' })]),
      el('label', { id: 'peToL', text: t('to') }),
      el('div', { cls: 'pe-to', role: 'group', 'aria-labelledby': 'peToL' }, sites().map(function (st) {
        return el('label', {}, [el('input', { type: 'checkbox', cls: 'pe-pick', 'data-site': st.id, checked: !!C.picks[st.id], onchange: function () {
          if (this.checked) C.picks[st.id] = 1; else delete C.picks[st.id];
          saveDraft(); look(); ytBox();
        } }), el('span', { cls: 'pe-face' }, [logo(st.id), st.name])]);
      }))
    ].concat(field('peTitle', 'title', 'input', 100), field('peDesc', 'desc', 'textarea', 5000), field('peTags', 'tags', 'input', 400), [el('p', { cls: 'pe-hint', text: t('tags_hint') })]));
    box.appendChild(el('h2', { cls: 'pe-h2', text: t(C.id ? 'c_edit' : 'c_new') }));
    box.appendChild(el('div', { cls: 'pe-comp' }, [left, el('div', {}, [el('h3', { cls: 'pe-h2', text: t('caps') }), el('div', { cls: 'pe-look', id: 'peLook' }), el('div', { id: 'peYt' })])]));
    box.appendChild(el('fieldset', { id: 'peWhen' }));
    box.appendChild(el('div', { cls: 'say', id: 'peSayW', role: 'status', style: 'display:none' }));
    box.appendChild(el('div', { cls: 'row' }, [el('button', { cls: 'go', id: 'peGo', onclick: submit }), el('button', { cls: 'ghost', id: 'peCancel', text: t('cancel'), onclick: function () { SAVING++; shut(); list(); } })]));
    fileLine(); look(); ytBox(); whenBox();
  }
  function size(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function fileLine(problem) {
    var l = $('#peFileName'); if (!l) return;
    l.textContent = problem || (C.file ? (C.file.name || 'video') + ' \u00b7 ' + size(C.file.size) : t('nofile'));
    $('#pePick').textContent = t(C.file ? 'change' : 'pick');
    var th = $('#peTh'); th.style.display = C.thumb ? '' : 'none'; if (C.thumb) th.src = C.thumb;
  }
  function chosen(f) {
    if (!f) return;
    /* Some phones give a video no type at all; only a file that SAYS it is
       something else is turned away. */
    if (f.type && f.type.indexOf('video/') !== 0) { C.file = null; C.thumb = ''; fileLine(t('notvideo')); look(); return; }
    var mine = C;
    C.file = f; C.thumb = ''; fileLine(); say('#peSayW', '', '');
    C._still = still(f).then(function (u) { if (mine.file === f) { mine.thumb = u; if (C === mine && OPEN) { fileLine(); look(true); } } });
  }

  /* The caption of one app at a time, and what people see of it before "more".
     typing: the box being typed in is on the left, so only what follows from
     it changes here and the keyboard is never taken away. */
  function look(typing) {
    var box = $('#peLook'); if (!box) return;
    var list = picked();
    if (!X() || !list.length) { box.textContent = t('need_pick'); return; }
    if (!list.some(function (s) { return s.id === TAB; })) { TAB = list[0].id; typing = false; }
    var st = site(TAB), text = capNow(TAB);
    if (!typing || !$('#peCap')) {
      box.textContent = '';
      box.appendChild(el('div', { cls: 'pe-tabs', role: 'tablist' }, list.map(function (s) { return el('button', { role: 'tab', 'data-cap': s.id, 'aria-selected': String(s.id === TAB), text: s.name, onclick: function () { TAB = s.id; look(); } }); })));
      box.appendChild(el('div', { cls: 'pe-pv', id: 'pePv' }));
      box.appendChild(el('textarea', { id: 'peCap', maxlength: st.cap, 'aria-label': t('cap_for', { name: st.name }), value: text, oninput: function () { C.own[TAB] = this.value; saveDraft(); after(); } }));
      box.appendChild(el('div', { cls: 'pe-line' }, [el('span', { cls: 'pe-count', id: 'peCount' }), el('button', { id: 'peAuto', cls: 'ghost', text: t('auto'), onclick: function () { delete C.own[TAB]; saveDraft(); look(); } })]));
      if (TAB === 'yt') box.appendChild(el('p', { cls: 'pe-hint', text: t('yt_title') }));
    } else if (C.own[TAB] == null) $('#peCap').value = text;
    after();
    function after() {
      var now = $('#peCap').value, pv = $('#pePv'), top = TAB === 'yt' ? C.title.trim() : now;
      $('#peCount').textContent = long(TAB, now) + ' / ' + st.cap + (C.own[TAB] != null ? ' \u00b7 ' + t('own') : '');
      $('#peAuto').style.display = C.own[TAB] != null ? '' : 'none';
      pv.textContent = '';
      if (C.thumb) pv.appendChild(el('img', { cls: 'pe-th', alt: '', src: C.thumb }));
      pv.appendChild(el('p', {}, [top.length > 125 ? top.slice(0, 125) + '\u2026 ' : top, top.length > 125 ? el('b', { text: t('more') }) : null]));
    }
  }
  /* YouTube asks these two of everybody who uploads. The first has no answer
     filled in, because it is the uploader who has to give it. */
  function ytBox() {
    var box = $('#peYt'); if (!box) return;
    box.textContent = '';
    if (!C.picks.yt || !yts()) return;
    function kid(v, key) { return el('label', { cls: 'pe-opt' }, [el('input', { type: 'radio', name: 'peKids', value: v, checked: C.kids === v, onchange: function () { C.kids = v; } }), t(key)]); }
    box.appendChild(el('fieldset', {}, [el('legend', { text: t('yt_h') }), el('p', { cls: 'pe-hint', text: t('kids') }), kid('n', 'kids_n'), kid('y', 'kids_y'),
      el('label', { cls: 'pe-opt' }, [el('input', { type: 'checkbox', id: 'peAi', checked: C.ai, onchange: function () { C.ai = this.checked; } }), t('ai')]),
      el('label', { 'for': 'peVis', text: t('vis') }),
      el('select', { id: 'peVis', onchange: function () { C.vis = this.value; saveDraft(); ytBox(); $('#peVis').focus(); } }, [['public', 'pub'], ['unlisted', 'unl'], ['private', 'pri']].map(function (o) { return el('option', { value: o[0], text: t(o[1]), selected: C.vis === o[0] }); })),
      C.mode !== 'now' ? el('p', { cls: 'pe-hint', id: 'peVisP', text: C.vis === 'public' ? t('vis_pub') : t('vis_now', { vis: t(C.vis === 'private' ? 'pri' : 'unl') }) }) : null]));
  }
  function whenBox() {
    var box = $('#peWhen'); if (!box) return;
    box.textContent = '';
    var next = nextFree(C.id);
    function opt(v) { return el('label', { cls: 'pe-opt' }, [el('input', { type: 'radio', name: 'peMode', value: v, checked: C.mode === v, onchange: function () { C.mode = v; whenBox(); ytBox(); var r = $('input[name=peMode]:checked'); if (r) r.focus(); } }), t('w_' + v)]); }
    box.appendChild(el('legend', { text: t('when') }));
    ['now', 'queue', 'pick'].forEach(function (v) { box.appendChild(opt(v)); });
    if (C.mode === 'queue') box.appendChild(el('p', { cls: 'pe-hint', id: 'peNext', text: next ? t('w_next', { when: whenText(next) }) : t('w_none') }));
    if (C.mode === 'pick') {
      if (!C.at) C.at = Math.ceil((Date.now() + 60 * MIN) / (5 * MIN)) * 5 * MIN;
      box.appendChild(el('label', { 'for': 'peAt', text: t('w_at') }));
      box.appendChild(el('input', { type: 'datetime-local', id: 'peAt', min: boxTime(Date.now()), value: boxTime(C.at), onchange: function () { var d = new Date(this.value).getTime(); C.at = isNaN(d) ? 1 : d; } }));
    }
    $('#peGo').textContent = t(C.id ? 'save' : 'go_' + C.mode);
  }

  var SAVING = 0;     /* the save that is going on; Cancel makes it an old one */
  function submit() {
    function no(k) { say('#peSayW', 'no', t(k)); }
    var go = $('#peGo'), list0 = picked().map(function (s) { return s.id; }), when, mine = C;
    if (!X() || !Y()) return no('missing');
    if (!C.file) return no('need_file');
    if (!C.title.trim()) return no('need_title');
    if (!list0.length) return no('need_pick');
    if (C.picks.yt && !Y().plain(C.title).trim()) return no('need_words');
    if (C.picks.yt && long('yt', capNow('yt')) > site('yt').cap) { TAB = 'yt'; look(); return no('need_short'); }
    var auto = !!C.picks.yt && yts();
    if (auto && !C.kids) return no('need_kids');
    if (C.mode === 'now') when = Date.now();
    else if (C.mode === 'queue') { when = nextFree(C.id); if (!when) return no('need_slot'); }
    else { when = C.at; if (!(when >= Date.now() + SOON - MIN)) return no('need_time'); }
    go.disabled = true;
    /* Everything is read off the form now. By the time the still is ready the
       form may be shut, or be about another post. Cancel stops the save. */
    var my = ++SAVING, v = { title: C.title.trim(), desc: C.desc, tags: C.tags, file: C.file, vis: C.vis, ai: C.ai, kids: C.kids ? C.kids === 'y' : null, caps: {} };
    list0.forEach(function (id) { v.caps[id] = capNow(id); });
    /* the still is worth a moment, never more than its own five seconds */
    Promise.resolve(C._still).then(function () {
      if (my !== SAVING) { go.disabled = false; return; }
      var stop = $('#peCancel'); if (stop) stop.disabled = true;     /* from here it is being written */
      var old = POSTS.filter(function (q) { return q.id === mine.id; })[0];
      var p = old || { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), made: Date.now(), st: {}, sites: [], when: when };
      p._at = ''; p._sent = false; p._say = null;
      if (POSTS.indexOf(p) < 0) POSTS.push(p);
      return change(p, function (r) {
        var st = {};
        list0.forEach(function (id) { var was = r.st[id]; st[id] = was && (OVER[was.s] || was.s === 'up' || was.s === 'sched') ? was : { s: 'wait' };
          /* it may have arrived although its answer was lost: ask before sending again */
          if (was && was.sess && !st[id].sess) st[id].sess = Object.assign({}, was.sess, { old: true }); });
        r.title = v.title; r.desc = v.desc; r.tags = v.tags; r.sites = list0; r.st = st; r.when = when; r.file = v.file; r.name = v.file.name || 'video.mp4';
        r.thumb = mine.thumb; r.vis = v.vis; r.ai = v.ai; r.kids = v.kids; r.caps = v.caps;
      }, true).then(function (ok) {
        if (!old) { try { localStorage.removeItem(DRAFT); } catch (e) {} }
        if (C === mine) { C = null; shut(); }
        VIEW = 'queue';
        say('#peSay', ok ? 'ok' : 'no', ok ? (when > Date.now() ? t('ready', { when: whenText(when) }) : '') : t('nokeep'));
        if (auto && p.st.yt.s === 'wait') sendYt(p); else VIEW = 'queue';
        list();
        var card = $('[data-id="' + p.id + '"]');
        if (card) try { card.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
      });
    }).catch(function () { go.disabled = false; no('missing'); });
  }

  /* ------------------------------------------------------------------- the lists */
  function pct(p) {
    var c = $('[data-id="' + p.id + '"]'); if (!c) return;
    var i = c.querySelector('.pe-prog i'), s = c.querySelector('.pe-up');
    if (i) i.style.width = (p._pc || 0) + '%';
    if (s) s.textContent = t('s_up', { p: p._pc || 0 });
  }
  function list() {
    if (!ROOT) return;
    [].forEach.call(ROOT.querySelectorAll('.pe-bar [data-v]'), function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-v') === VIEW)); });
    var ready = POSTS.filter(due), d = $('#peDue'), box = $('#peList');
    d.textContent = '';
    if (ready.length && VIEW !== 'queue') d.appendChild(el('div', { cls: 'card pe-line' }, [el('b', { text: ready.length === 1 ? t('due_1') : t('due_n', { n: ready.length }) }), el('button', { cls: 'go', text: t('due_see'), onclick: function () { VIEW = 'queue'; list(); } })]));
    var had = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute('data-f') : '';
    box.textContent = '';
    if (VIEW === 'times') times(box);
    else if (VIEW === 'cal') cal(box);
    else if (VIEW === 'done') {
      var up = POSTS.filter(finished).sort(function (a, b) { return b.when - a.when; });
      if (!up.length) box.appendChild(el('div', { cls: 'pe-empty' }, [el('b', { text: t('d_none') })]));
      up.forEach(function (p) { box.appendChild(card(p, true)); });
    } else {
      var q = POSTS.filter(function (p) { return !finished(p); }).sort(function (a, b) { return a.when - b.when; }), last = '';
      if (!q.length) box.appendChild(el('div', { cls: 'pe-empty' }, [el('b', { text: t('q_none') }), t('q_none_p')]));
      q.forEach(function (p) {
        var head = p.when <= Date.now() ? t('due') : dayName(p.when);
        if (head !== last) { box.appendChild(el('h2', { cls: 'pe-day', text: head })); last = head; }
        box.appendChild(card(p));
      });
    }
    if (had) { var f = box.querySelector('[data-f="' + had + '"]'); if (f) f.focus({ preventScroll: true }); }
  }
  function card(p, dated) {
    var y = p.st.yt || {}, now = p.when <= Date.now(), acts = el('div', { cls: 'pe-acts' }), main;
    function btn(key, f, cls) { acts.appendChild(el('button', { cls: cls || '', 'data-f': p.id + key, text: t(key), onclick: f })); }
    main = el('div', { cls: 'pe-main' }, [el('h3', { text: p.title }), el('div', { cls: 'pe-time', text: dated ? whenText(p.when) : now ? whenText(p.when) : hm(p.when) }),
      el('ul', { cls: 'pe-st' }, p.sites.map(function (id) {
        var s = p.st[id] || {}, k = id === 'yt' && yts() && canYt(p) ? (p.kids == null ? 's_ask' : 's_due') : s.s === 'wait' ? (now ? 's_due' : 's_wait') : s.s === 'noat' || (id === 'yt' && s.s === 'live' && p.vis === 'private') ? 's_priv' : 's_' + s.s;
        return el('li', { 'data-site': id, 'data-s': s.s }, [logo(id), el('span', { cls: (OVER[s.s] || s.s === 'sched' ? 'pe-ok' : s.s === 'fail' ? 'pe-bad' : s.s === 'up' ? 'pe-up' : ''), text: site(id).name + ': ' + t(k, { p: p._pc || 0 }) })]);
      }))]);
    var upEl = main.querySelector('.pe-up'); if (upEl) upEl.textContent = t('s_up', { p: p._pc || 0 });
    if (y.s === 'up') { main.appendChild(el('div', { cls: 'pe-prog' }, [el('i', { style: 'width:' + (p._pc || 0) + '%' })])); main.appendChild(el('p', { cls: 'pe-hint', text: t('up_stay') })); }
    if (y.s === 'sched' && !now) main.appendChild(el('p', { cls: 'pe-hint', text: t('sched_p') }));
    if (y.old) main.appendChild(el('p', { cls: 'pe-hint', text: t('old_p') }));
    if (y.s === 'noat' || y.s === 'priv') main.appendChild(el('p', { cls: 'pe-hint', text: t(y.s + '_p') }));
    if (y.s === 'fail') main.appendChild(el('div', { cls: 'say no', role: 'status', text: (t('e_' + y.why) || t('e_other')) + (y.why === 'other' && y.more ? ' (' + y.more + ')' : '') }));
    if (yts() && canYt(p)) main.appendChild(askYt(p));
    var hs = now && waiting(p).length ? step(p) : null; if (hs) main.appendChild(hs);
    if (y.s === 'fail') {
      if (y.why !== 'lock') btn('retry', function () { sendYt(p); }, 'go');
      btn('byhand', function () { (y.sess && yts() ? Y().sent(y.sess) : Promise.resolve(null)).then(function (r) { return r ? landed(p, r) : change(p, function (r) { if (r.st.yt.s === 'fail') { r.st.yt.s = 'wait'; r.st.yt.hand = true; } }); }).then(list); });
    }
    if (y.vid && /^[\w-]{5,20}$/.test(y.vid)) acts.appendChild(el('a', { cls: 'pe-btn', href: 'https://studio.youtube.com/video/' + y.vid + '/edit', target: '_blank', rel: 'noopener noreferrer', text: t('open_yt') }));
    if (!now && waiting(p).length) {
      if (waiting(p).some(function (id) { return id !== 'yt'; })) btn('remind', function () { download(new Blob([ics(p)], { type: 'text/calendar' }), 'novaclip-reminder.ics'); say('#peSay', 'ok', t('remind_p')); });
      if (!fixed(p)) btn('now_btn', function () { change(p, function (r) { if (!fixed(r)) r.when = Date.now(); }).then(function () { if (p.st.yt && canYt(p) && yts() && p.kids != null) sendYt(p); list(); }); });
    }
    if (!fixed(p) && !finished(p) && !p.sites.some(function (id) { return (p.st[id] || {}).s === 'done'; })) btn('edit', function () { compose(p); });
    if (y.s !== 'up') {
      if (p._del) { acts.appendChild(el('b', { text: t('del_sure') })); btn('del_yes', function () { var yt = !!y.vid; forget(p).then(function () { say('#peSay', 'ok', yt ? t('del_yt') : ''); list(); }); }); btn('del_no', function () { p._del = false; list(); }); }
      else btn('del', function () { p._del = true; list(); }, 'ghost');
    }
    main.appendChild(acts);
    return el('article', { cls: 'pe-post' + (now && waiting(p).length ? ' is-due' : ''), 'data-id': p.id }, [p.thumb ? el('img', { cls: 'pe-th', alt: '', src: p.thumb }) : el('span', { cls: 'pe-th', 'aria-hidden': 'true' }), main]);
  }
  /* YouTube is connected and this post is still waiting for it. */
  function askYt(p) {
    function go(kids) { return function () { change(p, function (r) { if (r.kids == null) r.kids = kids; }).then(function () { return sendYt(p); }); }; }
    var vis = t({ unlisted: 'unl', 'private': 'pri' }[p.vis] || 'pub');
    return el('div', { cls: 'pe-step pe-asky' }, [
      el('p', { text: t(p.kids == null ? 'ay_p' : 'ay_p2') + ' ' + t('ay_vis', { vis: vis }) }),
      p.kids == null ? el('p', {}, [el('b', { text: t('kids') })]) : null,
      el('div', { cls: 'pe-acts' }, p.kids == null
        ? [el('button', { 'data-f': p.id + 'kn', text: t('kids_n'), onclick: go(false) }), el('button', { 'data-f': p.id + 'ky', text: t('kids_y'), onclick: go(true) })]
        : [el('button', { cls: 'go', 'data-f': p.id + 'yg', text: t('ay_go'), onclick: go(p.kids) })])
    ]);
  }
  /* One place at a time: hand it over, then ask. Only a yes is written down. */
  function step(p) {
    var left = waiting(p).filter(function (id) { return id !== 'yt' || !(yts() && canYt(p)); });
    if (!left.length) return null;
    if (left.indexOf(p._at) < 0) { p._at = left[0]; p._sent = false; }
    var id = p._at, name = site(id).name, f = asFile(p), phone = canShare(f);
    if (!f) return el('div', { cls: 'say no', text: t('e_lost') });
    return el('div', { cls: 'pe-step', 'data-site': id }, [
      el('p', { text: t(phone ? 'p_phone' : saved[p.id] ? 'p_lap2' : 'p_lap', { name: name }) }),
      el('button', { cls: 'go pe-send', 'data-f': p.id + 'send', text: t(phone ? 'send_phone' : 'send_lap', { name: name }), onclick: function () { hand(p, id, phone, f); } }),
      p._say ? el('div', { cls: 'say ' + p._say[0], role: 'status', text: p._say[1] }) : null,
      p._sent ? el('div', { cls: 'row' }, [el('b', { text: t('ask') }), el('button', { cls: 'go pe-yes', text: t('yes'), onclick: function () { answer(p, true); } }), el('button', { cls: 'pe-no', text: t('no'), onclick: function () { answer(p, false); } })]) : null
    ]);
  }

  function cal(box) {
    var n = new Date(), m = new Date(n.getFullYear(), n.getMonth() + MONTH, 1), lead = (m.getDay() + 6) % 7, days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), by = {};
    POSTS.forEach(function (p) { var k = day0(p.when); (by[k] = by[k] || []).push(p); });
    if (!PICKDAY) PICKDAY = day0(Date.now());
    var grid = el('div', { cls: 'pe-cal' }), i;
    for (i = 0; i < 7; i++) grid.appendChild(el('span', { text: new Date(2024, 0, 1 + i).toLocaleDateString(loc(), { weekday: 'short' }) }));
    for (i = 0; i < lead; i++) grid.appendChild(el('span', {}));
    for (i = 1; i <= days; i++) (function (d) {
      var k = new Date(m.getFullYear(), m.getMonth(), d).getTime(), c = (by[k] || []).length;
      grid.appendChild(el('button', { cls: k === day0(Date.now()) ? 'is-today' : '', 'data-f': 'd' + k, 'aria-pressed': String(k === PICKDAY),
        'aria-label': new Date(k).toLocaleDateString(loc(), { day: 'numeric', month: 'long' }) + (c ? ', ' + t('posts_n', { n: c }) : ''),
        onclick: function () { PICKDAY = k; list(); } }, [String(d), c ? el('i', { text: String(c) }) : null]));
    })(i);
    box.appendChild(el('div', { cls: 'pe-line', style: 'margin-bottom:10px' }, [
      el('button', { 'aria-label': t('m_prev'), 'data-f': 'mp', text: '\u2039', onclick: function () { MONTH--; list(); } }),
      el('b', { 'aria-live': 'polite', text: m.toLocaleDateString(loc(), { month: 'long', year: 'numeric' }) }),
      el('button', { 'aria-label': t('m_next'), 'data-f': 'mn', text: '\u203a', onclick: function () { MONTH++; list(); } })]));
    box.appendChild(grid);
    box.appendChild(el('h2', { cls: 'pe-day', style: 'margin-top:18px', text: dayName(PICKDAY) }));
    var on = (by[PICKDAY] || []).sort(function (a, b) { return a.when - b.when; });
    if (!on.length) box.appendChild(el('p', { cls: 'pe-hint', text: t('m_day') }));
    on.forEach(function (p) { box.appendChild(card(p)); });
  }

  function times(box) {
    var s = slots();
    function set() { put(SLOTS, s); list(); if (OPEN) whenBox(); }
    box.appendChild(el('div', { cls: 'card' }, [el('p', { cls: 'pe-hint', style: 'margin:0 0 6px', text: t('t_p') }), el('h2', { cls: 'pe-h2', text: t('t_days') }),
      el('div', { cls: 'pe-days' }, [1, 2, 3, 4, 5, 6, 0].map(function (d) {
        var on = s.days.indexOf(d) >= 0;
        return el('button', { 'aria-pressed': String(on), 'data-f': 'day' + d, text: new Date(2024, 0, 7 + d).toLocaleDateString(loc(), { weekday: 'short' }), onclick: function () { s.days = on ? s.days.filter(function (x) { return x !== d; }) : s.days.concat(d); set(); } });
      })),
      el('h2', { cls: 'pe-h2', style: 'margin-top:16px', text: t('t_times') }),
      el('div', { cls: 'pe-times' }, s.times.map(function (x, i) {
        return el('div', { cls: 'pe-tm' }, [el('input', { type: 'time', value: x, 'aria-label': t('t_times') + ' ' + (i + 1), onchange: function () { if (this.value) { s.times[i] = this.value.slice(0, 5); s.times = s.times.filter(function (v, j, a) { return a.indexOf(v) === j; }); set(); } } }),
          el('button', { 'aria-label': t('t_del', { time: x }), text: '\u00d7', onclick: function () { s.times.splice(i, 1); set(); } })]);
      }).concat([s.times.length < 6 ? el('button', { id: 'peAddTime', 'data-f': 'addt', text: '+ ' + t('t_add'), onclick: function () {
        for (var h = 18; h < 42; h++) { var v = two(h % 24) + ':00'; if (s.times.indexOf(v) < 0) { s.times.push(v); break; } }
        set();
      } }) : el('p', { cls: 'pe-hint', text: t('t_max') })]))]));
  }

  /* ------------------------------------------------------------------- mounting */
  function mount(box) {
    if (!C) loadDraft();
    if (box.dataset.view === 'post' && ROOT && ROOT.parentNode === box && drawnIn === lang()) { BOX = box; return; }
    box.dataset.view = 'post'; BOX = box; draw();
  }
  try {
    addEventListener('nc-lang', function () { if (BOX && ROOT && ROOT.parentNode === BOX && drawnIn !== lang()) draw(); });
    /* A post comes due while the page is open. Only then is anything redrawn. */
    var was = 0;
    setInterval(function () {
      if (!ROOT || !ROOT.isConnected) return;
      var n = POSTS.filter(function (p) { return p.when <= Date.now(); }).length;
      if (n !== was) { was = n; list(); }
      if (Y() && Y().channel() && ROOT.querySelector('.pe-chan.is-on') && !yts()) chans();
    }, 15000);
  } catch (e) {}

  window.NC_POST = { mount: mount, _next: nextFree, _posts: function () { return POSTS; }, _ics: ics };
})();
