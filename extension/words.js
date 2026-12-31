/* NovaClip Family Shield — what the cover and the shield's own page say.
   English and Indonesian. The language is the one the parent uses on the
   dashboard, which travels with the rules; until there are any, the browser's.
   A plain file and not _locales, so that the download on shield.html is one
   list of files and the language can follow the dashboard. */
(function (root) {
  'use strict';
  var ID = {
    'Blocked': 'Diblokir',
    'This page matched {1} in your family settings.': 'Halaman ini cocok dengan {1} di pengaturan keluargamu.',
    'A parent can change this in the NovaClip Family Dashboard.': 'Orang tua bisa mengubahnya di Dasbor Keluarga NovaClip.',
    'Go back': 'Kembali',
    'You are not alone': 'Kamu tidak sendirian',
    'Is somebody threatening you, or asking for pictures?': 'Ada yang mengancammu, atau meminta fotomu?',
    'It is not your fault. Do not send anything more, keep the messages, and tell an adult you trust today.': 'Ini bukan salahmu. Jangan kirim apa pun lagi, simpan pesannya, dan ceritakan hari ini juga kepada orang dewasa yang kamu percaya.',
    'If you or a friend is hurting, tell an adult you trust today. These are free, and people answer:': 'Kalau kamu atau temanmu sedang tidak baik-baik saja, ceritakan hari ini juga kepada orang dewasa yang kamu percaya. Layanan ini gratis, dan ada orang yang menjawab:',
    '119, then extension 8 (Healing119). In danger now: 112.': '119, lalu ekstensi 8 (Healing119). Kalau dalam bahaya sekarang: 112.',
    '1411, day or night. In danger now: 112.': '1411, siang atau malam. Kalau dalam bahaya sekarang: 112.',
    'Find a free helpline in any country': 'Cari layanan bantuan gratis di negara mana pun',
    'a blocked category': 'kategori yang diblokir',
    'Blocked by a parent': 'Diblokir oleh orang tua',
    'Sexual content': 'Konten seksual',
    'Self-harm and eating disorders': 'Melukai diri dan gangguan makan',
    'Hate and extremism': 'Kebencian dan ekstremisme',
    'Graphic violence and shock': 'Kekerasan sadis',
    'Weapon making': 'Pembuatan senjata',
    'Drugs and vaping': 'Narkoba dan vape',
    'Gambling and loot boxes': 'Judi dan loot box',
    'Scams and generators': 'Penipuan dan generator palsu',
    'Dangerous challenges': 'Tantangan berbahaya',
    'Horror and scary stories': 'Horor dan cerita seram',
    'Swearing': 'Kata-kata kasar',
    'Settings come from the Family Dashboard. This window shows what the shield is doing.': 'Aturannya berasal dari Dasbor Keluarga. Halaman ini menunjukkan apa yang sedang dilakukan shield.',
    'Parent PIN': 'PIN orang tua',
    'Current PIN': 'PIN sekarang',
    'New PIN, 5 to 12 digits': 'PIN baru, 5 sampai 12 angka',
    'Type it again': 'Ketik sekali lagi',
    'Save the PIN': 'Simpan PIN',
    'Status': 'Status',
    'Blocked recently': 'Baru saja diblokir',
    'Counts only — the shield records the category, never what was on the screen.': 'Hanya jumlahnya — shield mencatat kategori, tidak pernah mencatat apa yang ada di layar.',
    'Not set up?': 'Belum diatur?',
    'Open the Family Dashboard': 'Buka Dasbor Keluarga',
    'Unlock it and press Save and send to the shield. It asks for the PIN chosen here. Until then the shield runs the default 10-to-13 settings.': 'Buka kuncinya, lalu tekan Simpan dan kirim ke shield. Dasbor akan meminta PIN yang dipilih di sini. Sampai saat itu shield memakai aturan bawaan untuk umur 10 sampai 13.',
    'What the PIN cannot do': 'Yang tidak bisa dilakukan PIN',
    'The PIN guards the rules sent from the dashboard. Somebody who has full control of this computer can still remove the shield, or change what it has stored. No extension can prevent that. Only a managed child account can: Google Family Link or Windows Family Safety.': 'PIN menjaga aturan yang dikirim dari dasbor. Orang yang memegang kendali penuh atas komputer ini tetap bisa menghapus shield atau mengubah data yang disimpannya. Tidak ada ekstensi yang bisa mencegahnya. Hanya akun anak yang dikelola yang bisa: Google Family Link atau Windows Family Safety.',
    'A PIN is set. The Family Dashboard has to send it with every change.': 'PIN sudah dibuat. Dasbor Keluarga harus mengirimnya setiap kali ada perubahan.',
    'Choose a PIN now. Until there is one, the Family Dashboard cannot change these rules. Make it a different one from your Family Dashboard PIN, and do not let your child see it.': 'Pilih PIN sekarang. Selama belum ada PIN, Dasbor Keluarga tidak bisa mengubah aturan ini. Pakai PIN yang berbeda dari PIN Dasbor Keluarga, dan jangan sampai anakmu melihatnya.',
    'Use 5 to 12 digits.': 'Pakai 5 sampai 12 angka.',
    'Pick something harder to guess than that.': 'Pilih yang lebih sulit ditebak.',
    'The two do not match.': 'Keduanya tidak sama.',
    'Saved. Use this PIN when the dashboard asks for it.': 'Tersimpan. Pakai PIN ini saat dasbor memintanya.',
    'Too many wrong tries. Wait {1} minutes.': 'Terlalu banyak percobaan salah. Tunggu {1} menit.',
    'That is not the current PIN. {1} tries left.': 'Itu bukan PIN yang sekarang. Sisa {1} percobaan.',
    'That did not save. Close this page, open it again and retry.': 'Belum tersimpan. Tutup halaman ini, buka lagi, lalu coba sekali lagi.',
    'The rules were changed without the PIN': 'Aturan diubah tanpa PIN',
    'Something other than the dashboard changed the rules on this computer. Open the Family Dashboard and send your own again.': 'Ada yang mengubah aturan di komputer ini, bukan dari dasbor. Buka Dasbor Keluarga dan kirim lagi aturanmu.',
    'Filtering': 'Penyaringan', 'on': 'aktif', 'off': 'mati', 'nothing is ticked': 'tidak ada yang dicentang',
    'Age profile': 'Profil umur', 'Under 10': 'Di bawah 10', '10 to 13': '10 sampai 13', '14 to 17': '14 sampai 17',
    'Categories blocked': 'Kategori diblokir', '{1} of {2}': '{1} dari {2}',
    'Settings': 'Aturan', 'from the dashboard': 'dari dasbor', 'defaults — not paired yet': 'bawaan — belum terhubung',
    'filtered': 'disaring', 'not filtered': 'tidak disaring',
    'Nothing blocked yet.': 'Belum ada yang diblokir.',
    'feed': 'beranda', 'page': 'halaman',
    'just now': 'baru saja', '{1} min ago': '{1} menit lalu', '{1}h ago': '{1} jam lalu', '{1}d ago': '{1} hari lalu'
  };
  function lang(settings) {
    var l = settings && settings.lang;
    if (!l) { try { l = chrome.i18n.getUILanguage(); } catch (e) { l = navigator.language; } }
    return /^(id|in)\b/i.test(String(l || '')) ? 'id' : 'en';
  }
  root.NCWords = {
    ID: ID,
    lang: lang,
    say: function (l, text) {
      var s = l === 'id' && ID[text] || text;
      for (var i = 2; i < arguments.length; i++) s = s.replace('{' + (i - 1) + '}', arguments[i]);
      return s;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
