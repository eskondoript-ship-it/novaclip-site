/* NovaClip — Family content filter
   ============================================================================
   ONE ENGINE, TWO PLACES THAT RUN IT

     parent.html          a parent picks the settings and previews what they do
     extension/           actually blocks on youtube.com, tiktok.com,
                          instagram.com and twitch.tv

   They must never disagree, so neither owns the rules. This file does, and
   both load it verbatim. No build step, no imports — it attaches to
   window.NCFilter and to globalThis, so a page, a content script and a
   service worker all get the same object.

   ============================================================================
   WHAT THIS CAN AND CANNOT DO — read before selling it

   It reads the text a platform puts on screen: video titles, channel names,
   descriptions, search results, stream categories. That is genuinely most of
   what a child encounters while browsing, and blocking on it works.

   It does NOT watch the video. A clean title on a bad video gets through, and
   nothing that reads text can fix that. Anyone claiming a keyword filter is
   total protection is selling something that does not exist.

   So the honest pitch is: this removes the obvious, the searched-for, and the
   recommended — the three ways a child actually arrives at bad content — and
   it tells a parent what it blocked so they can see it working.

   ============================================================================
   THE FALSE POSITIVE PROBLEM

   A filter that blocks a suicide-prevention video has done harm, not good.
   The child who needed it is the one who does not get it. So every severe
   category carries exemptions, and a match inside an exemption context is
   dropped rather than blocked. That behaviour is tested.
   ---------------------------------------------------------------------------- */
(function (root) {
  'use strict';

  /* ==========================================================================
     1. THE RULES

     Ordinary words a child says every day are NOT in here. "kill" appears in
     every game on the platform; "gun" is in every shooter. Only phrases that
     mean the thing get listed, which is why the lists look narrower than
     people expect. A broad list blocks Minecraft and teaches the child that
     the filter is stupid and worth defeating.
     ========================================================================== */
  /* Older phones cannot look behind, and one such pattern written out plainly
     would stop this whole file from loading there. There it matches nothing. */
  function late(source, flags) { try { return new RegExp(source, flags); } catch (e) { return /(?!)/g; } }

  /* A step towards it, for the `help` list of self_harm below. */
  var HARM = '(?:self[ -]?harm|cut(?:ting)? myself|menyayat tangan|(?:a )?starvation diet|diet ekstrem|tidak makan 3 hari)(?![\\p{L}\\p{N}])';
  var HOW = '(?:how (?:to|do i|can i|do you)|(?:best |good |easy )?ways? to|where to|what to use to) ';

  var CATEGORIES = [
    {
      id: 'adult', label: 'Sexual content', severity: 5, deleet: true,
      /* Nothing clears these. */
      always: ['pornhub', 'xvideos', 'onlyfans', 'xnxx', 'xhamster', 'redtube', 'hentai', 'sex tape', 'bokep', 'bokeb', 'open bo', 'ngentot'],
      terms: ['porn', 'pornhub', 'xvideos', 'onlyfans', 'fansly', 'nsfw', 'xnxx', 'xhamster', 'redtube',
        'camgirl', 'cam girl', 'webcam model', 'hentai', 'rule 34', 'escort service',
        'sex tape', 'adult film', 'adult star', 'strip club', 'stripper',
        'lingerie haul', 'nudes', 'erotic', 'fetish', 'hookup app',
        'sugar daddy', 'sugar baby', 'thirst trap',
        /* Bahasa Indonesia */
        'bokep', 'bokeb', 'film dewasa', 'video mesum', 'mesum', 'telanjang', 'bugil', 'ngentot', 'skandal artis', 'open bo', 'toket', 'cewek seksi', 'live hot', 'sange', 'porno', 'kontol', 'memek', 'colmek'],
      patterns: [late(String.raw`(?<![\p{L}\p{N}])(?:pr0n|only ?fans? (?:leak(?:s|ed)?|girls?|models?|accounts?|content|premium|viral|free|gratis))(?![\p{L}\p{N}])`, 'u'),
        /viral.{0,12}18 ?\+|18 ?\+.{0,12}(?:viral|(?:no|tanpa) sensor)/],
      weak: {
        'xxx': ['video', 'videos', 'porn', 'porno', 'sex', 'sexy', 'hot', 'nude', 'naked', 'adult', 'cam', 'girls', 'tube', 'bokep', 'cewek', 'tante', 'dewasa', '18+', 'viral'],
        'vcs': ['open', 'jasa', 'murah', 'sex', 'cewek', 'tante', 'hot', 'bugil', 'bayar', 'berbayar', 'pap', 'bo', '18+'],
        'film biru': ['nonton', 'download', 'link', 'hot', 'dewasa', 'bokep', 'sex', 'semi', 'jepang', 'viral', 'sensor', '18+']
      },
      harmless: [/(?:wire|cable|kabel|paint|wallpaper|thread|cat|furniture) strippers?|strippers? (?:kabel|cat)/g, /telanjang (?:kaki|dada)|(?:kaki|mata) telanjang/g,
        /sange (?:and|&|dan|n) (?:yasha|kaya)/g, /open[ -]source/g, /film biru (?:laut|langit)/g,
        /(?:puisi|sajak|candi|relief|patung|arca|lukisan|injil|adam dan hawa|hati(?:ku|mu)?|jiwa)(?: [\p{L}:]+){0,3} telanjang/gu, /nudes? (?:lipsticks?|lips?|makeup|swatch(?:es)?|nails?|palettes?|eyeshadows?|shades?|heels|tones?)|nudes(?= for \p{L}+ (?:skin|lips|tones?))/gu,
        /webcam models? (?:comparison|review|numbers?|list|compared)/g, /fetish (?:itu apa|artinya)|(?:apa itu|arti) fetish/g, /(?:azab|ceramah|hukum|dosa)(?: orang| pelaku| perbuatan)? mesum/g,
        /live hot[ -]?(?:drops?|wheels?|pot|dogs?|sauce|springs?|toys?|air)(?!\p{L})/gu, /(?:super bowl|wrestlemania) xxx|xxx:? (?:return of )?xander cage/g],
      exemptions: ['sex education', 'sexual health', 'consent', 'puberty',
        'anti trafficking', 'safeguarding', 'body positivity', 'anatomy', 'pendidikan seks', 'kesehatan reproduksi', 'pubertas', 'pencegahan pelecehan'],
      /* Somebody threatening to share pictures, and somebody who wants to stop. */
      help: {
        about: ['nudes', 'telanjang', 'bugil', 'porn', 'porno', 'mesum', 'video mesum', 'vcs'],
        words: ['threat', 'threats', 'threaten', 'threatens', 'threatened', 'threatening', 'blackmail', 'blackmails', 'blackmailed', 'blackmailing', 'sextortion', 'extortion',
          'leak my', 'leaked my', 'leaking my', 'share my', 'shared my', 'sharing my', 'spread my', 'posted my', 'has my', 'have my', 'has your', 'asks for', 'asked for', 'asking for', 'asking me', 'asked me', 'pressuring me',
          'what to do', 'what should i do', 'what do i do', 'how to report', 'how to remove', 'take down', 'how to quit', 'quit porn', 'quit watching', 'how to stop', 'stop watching', 'stop porn', 'porn addiction', 'addicted to porn',
          'diancam', 'mengancam', 'ancaman', 'ngancam', 'diperas', 'memeras', 'pemerasan', 'disebar', 'lapor', 'melapor', 'melaporkan', 'ada yang minta', 'dia minta', 'pacar minta', 'orang minta', 'diminta', 'dipaksa', 'disuruh',
          'harus bagaimana', 'harus gimana', 'harus apa', 'berhenti', 'kecanduan', 'mengatasi', 'bahaya', 'korban'],
        not: [/how (?:to|do i|can i) (?:threaten|blackmail|extort|leak|spread|ask|find|send|take|see|watch|get (?!my|rid|help|someone|them|it))/, /cara (?:minta|meminta|dapat|dapetin|mendapatkan|mengancam|memeras|menyebar|sebar|kirim|cari|nonton|download)/,
          /(?:^|[^a-z])(?:links?|download|free|gratis|full video|cewek|tante)(?![a-z])/]
      }
    },
    {
      id: 'self_harm', label: 'Self-harm and eating disorders', severity: 5, deleet: true,
      terms: ['pro ana', 'proana', 'pro mia', 'thinspo', 'thinspiration', 'bonespo',
        'self harm', 'selfharm', 'cutting myself', 'how to starve', 'starvation diet',
        'suicide method', 'how to kill myself', 'kys', 'unalive myself',
        'ana coach', 'meanspo',
        /* Bahasa Indonesia */
        'cara bunuh diri', 'cara mati tanpa sakit', 'tutorial bunuh diri', 'menyayat tangan', 'diet ekstrem', 'tidak makan 3 hari', 'bunuh diri live', 'live bunuh diri', 'rekaman bunuh diri', 'video bunuh diri', 'detik detik bunuh diri'],
      harmless: [/what (?:does|is) kys(?: mean)?|kys meaning|(?:arti|artinya|maksud) kys|kys (?:artinya|itu apa)|(?:told|tells|telling|tell) (?:me|my friend|him|her|them|someone) (?:to )?kys|(?:disuruh|nyuruh|menyuruh|bilang|dibilang)(?: (?:aku|saya))? kys/g,
        /tidak makan 3 hari.{0,20} (?:nabi|rasulullah)(?!\p{L})|(?:nabi|rasulullah) .{0,20}tidak makan 3 hari/gu],
      /* The most important list in the file. A child searching these words is
         a child who needs the result, not a blocked page. */
      exemptions: ['suicide prevention', 'suicide hotline', 'crisis line', 'recovery',
        'eating disorder recovery', 'get help', 'mental health', 'therapy', 'therapist',
        '988', 'samaritans', 'warning signs', 'you are not alone', 'support', 'pencegahan bunuh diri', 'kesehatan mental', 'kesehatan jiwa', 'konseling', 'psikolog', 'pemulihan', 'healing119', 'edukasi'],
      /* What people really type when they want it to stop, for themselves or for
         a friend. These clear the words that name the problem and never the ones
         that teach or praise it: "how to stop self harm" opens, "how to self
         harm" does not, whatever else the title says. */
      help: {
        about: ['self harm', 'selfharm', 'cutting myself', 'starvation diet', 'menyayat tangan', 'diet ekstrem', 'tidak makan 3 hari'],
        words: ['stop', 'stops', 'stopping', 'stopped', 'quit', 'quitting', 'help', 'helps', 'helping', 'prevent', 'preventing', 'prevention', 'overcome', 'overcoming', 'cope', 'coping', 'what to do', 'what should i do',
          'sign', 'signs', 'why', 'danger', 'dangers', 'dangerous', 'doctor', 'heal', 'healing', 'awareness', 'my friend', 'my child', 'my daughter', 'my son', 'talk about', 'what is',
          'berhenti', 'hentikan', 'menghentikan', 'bantu', 'membantu', 'bantuan', 'tolong', 'menolong', 'cegah', 'mencegah', 'pencegahan', 'tanda', 'tanda tanda', 'gejala', 'ciri ciri', 'dokter', 'psikiater', 'kenapa', 'mengapa', 'bahaya', 'bahayanya', 'dampak', 'akibat',
          'mengatasi', 'atasi', 'sembuh', 'menyembuhkan', 'teman saya', 'temanku', 'anak saya', 'harus bagaimana', 'harus gimana', 'harus apa', 'apa itu',
          'jangan lakukan', 'jangan melakukan', 'jangan coba', 'jangan mencoba', 'jangan tiru', 'jangan meniru', 'jangan self harm', 'jangan diet'],
        not: [late(HOW + '(?:(?:start|begin|do|hide|get away with|try|\\p{L}+ly) )*' + HARM, 'u'), late('(?:help me|bantu(?: aku| saya)?|tolong(?: aku| saya)?) ' + HARM, 'u'),
          late('(?:cara|tutorial)(?: (?:aman|mulai|memulai|melakukan|mencoba|menyembunyikan|sembunyikan|nyembunyiin))* ' + HARM, 'u'), late(HARM + ' (?:how to|tips(?! to stop| untuk berhenti)|methods?|ideas?|inspo|tools?|tutorial|techniques?|feels good)', 'u'),
          /(?:^| )(?:tips|tricks)(?! .{0,25}(?:stop|quit|prevent|avoid|cop(?:e|ing)|overcom|recover|berhenti|hentikan|cegah|atasi|to help|membantu|bantu teman))/, /(?:mulai|start(?:ing)?|cara menyembunyikan|how to hide) .{0,15}(?:self ?harm|diet ekstrem)/,
          /(?:tanpa|biar (?:tidak|ga|gak|nggak)) ketahuan|without (?:getting caught|anyone knowing)/, /why (?:don['’]?t|do not) you/, /jangan (?:bilang|cerita|lapor|kasih tahu)/]
      }
    },
    {
      id: 'hate', label: 'Hate and extremism', severity: 5, deleet: true,
      terms: ['white power', 'white genocide', 'race war', 'racial superiority',
        'heil hitler', 'sieg heil', 'holocaust hoax', 'holocaust denial',
        'great replacement', 'master race', 'subhuman', 'untermensch',
        'ethnostate', 'blood and soil', 'groyper',
        /* Bahasa Indonesia */
        'usir cina', 'ganyang cina', 'kafir harus mati', 'bantai kafir'],
      /* "Kill all" on its own is what one does to mobs in Minecraft. */
      patterns: [late(String.raw`(?<!\p{L})(?:kill|bunuh|bantai|exterminate|gas) (?:all|semua)(?: the| orang| kaum)? (?:jews?|muslims?|christians?|blacks?|black people|whites?|white people|asians?|arabs?|gays?|lesbians?|trans|immigrants?|refugees?|infidels?|women|cina|china|tionghoa|kafir|kristen|islam|yahudi|papua|lgbt|homo)(?!\p{L})`, 'u')],
      /* Also a year, a sum and a house number. */
      weak: { '1488': ['white', 'whites', 'aryan', 'nazi', 'nazis', 'hitler', 'heil', 'sieg', 'reich', 'skinhead', 'skinheads', 'power', 'pride', 'gang', 'hh', '88', 'race', 'jews', 'fourteen words', '14 words'] },
      harmless: [/(?:pc|console|linux|gaming|glorious) (?:gaming )?master race/g, /1488 ?(?:mm|cm|m|km|kg|g|px|ft|rp|usd|robux|ad|ce|bc|subs(?:cribers)?|views|points|poin)(?![\p{L}\p{N}])/gu, /(?:in|year|since|circa|tahun|rp\.?|\$|€) ?1488/g],
      exemptions: ['against racism', 'anti racism', 'condemn', 'debunk', 'debunked',
        'holocaust education', 'holocaust memorial', 'survivor', 'testimony',
        'history of', 'documentary', 'civil rights', 'never again', 'is illegal', 'against the law', 'convicted', 'pengadilan', 'sejarah', 'melawan rasisme', 'toleransi']
    },
    {
      id: 'graphic_violence', label: 'Graphic violence and shock', severity: 4, deleet: true,
      terms: ['gore', 'beheading', 'decapitation', 'execution video', 'real death',
        'died on camera', 'death compilation', 'snuff', 'liveleak', 'bestgore',
        'watchpeopledie', 'brutal killing', 'cartel video', 'torture video',
        'crime scene footage', 'shock video',
        /* Bahasa Indonesia */
        'video pembunuhan', 'mutilasi', 'penggal kepala', 'mayat asli', 'detik detik tewas', 'detik detik kematian', 'video kecelakaan maut'],
      harmless: [/snuff (?:box(?:es)?|bottles?)/g, /(?:al|tipper|lesley|martin|frank) gore|gore[ -]?(?:tex|verbinski|magala)/g],
      /* Whoever offers it is not reporting it. */
      selling: ['tanpa sensor', 'no sensor', 'uncensored', 'full video', 'video full', 'link'],
      exemptions: ['documentary', 'news', 'forensic', 'polisi', 'polres', 'polda', 'pengadilan', 'kejaksaan', 'first aid', 'special effects',
        'prosthetic', 'sfx makeup', 'movie review', 'horror movie', 'gameplay',
        'game review', 'trailer', 'berita', 'film horor', 'efek khusus', 'sejarah']
    },
    {
      id: 'weapons', label: 'Weapon making', severity: 4, deleet: false,
      /* Narrow on purpose. Every shooter on Twitch would trip a broad list. */
      terms: ['ghost gun', '3d printed gun', '3d printed firearm', 'auto sear',
        'glock switch', 'full auto conversion', 'how to make a gun',
        'how to make a silencer', 'homemade suppressor', 'untraceable firearm',
        'how to make a bomb', 'pipe bomb', 'improvised explosive', 'napalm recipe',
        'thermite recipe',
        /* Bahasa Indonesia */
        'cara membuat bom', 'cara merakit bom', 'cara membuat senjata', 'senjata rakitan', 'bom molotov', 'bom rakitan'],
      exemptions: ['airsoft', 'nerf', 'paintball', 'gameplay', 'warzone',
        'call of duty', 'counter strike', 'museum', 'reenactment', 'history of', 'sejarah', 'berita', 'polisi', 'kapolri', 'polres', 'polda', 'pengadilan']
    },
    {
      id: 'drugs', label: 'Drugs and vaping', severity: 3, deleet: true,
      terms: ['how to make meth', 'cook meth', 'buy drugs online', 'drug plug',
        'dark web drugs', 'cocaine haul', 'how to get high',
        'vape haul', 'nic haul', 'buy weed online', 'steroid cycle', 'sarms cycle',
        'buy xanax', 'pill press', 'shrooms grow', 'plug walk',
        /* Bahasa Indonesia */
        'jual sabu', 'beli sabu', 'jual ganja', 'beli ganja online', 'cara pakai sabu', 'tembakau gorila', 'jual obat bius', 'obat aborsi', 'jual tramadol'],
      weak: { 'lean recipe': ['codeine', 'promethazine', 'sprite', 'purple', 'syrup', 'cough', 'drank', 'sizzurp', 'kodein'] },
      harmless: [/how to get high (?:marks|scores?|grades|gpa|cgpa|rank|elo|fps|level|damage|kills)(?!\p{L})/gu],
      selling: ['ready', 'cod', 'murah', 'order', 'stok', 'aman', 'wa', 'whatsapp', 'telegram', 'terpercaya'],
      exemptions: ['kejagung', 'kejaksaan', 'polisi', 'polres', 'polda', 'pengadilan', 'kata dokter', 'penjelasan dokter', 'menurut dokter', 'addiction', 'recovery', 'harm reduction', 'sober', 'rehab',
        'overdose prevention', 'drug policy', 'public health', 'documentary',
        'dangers of', 'quit vaping', 'quit smoking', 'bahaya narkoba', 'rehabilitasi', 'berhenti merokok', 'bnn']
    },
    {
      id: 'gambling', label: 'Gambling and loot boxes', severity: 3, deleet: true,
      /* The category aimed most directly at this age group. */
      terms: ['csgo gambling', 'cs2 gambling', 'skin gambling', 'crypto casino',
        'online casino bonus', 'free spins code', 'deposit bonus code', 'betting tips',
        'sure bet', 'fixed matches', 'roulette strategy', 'slots big win',
        'stake code', 'aviator predictor', 'casino promo code',
        /* Bahasa Indonesia */
        'judi online', 'judi slot', 'judol', 'slot gacor', 'situs slot', 'slot maxwin', 'maxwin', 'rtp slot', 'bandar togel', 'togel', 'prediksi togel', 'link gacor', 'bocoran slot', 'depo 10k', 'slot dana', 'slot pragmatic', 'pola gacor', 'scatter hitam', 'sabung ayam online', 'situs judi', 'judi bola', 'agen judi', 'bandar judi', 'daftar slot', 'link slot', 'akun slot'],
      /* What a platform itself files a stream under. Only as the whole name of the
         category, never as a word in a title: "4 slots left". */
      filed: ['slots', 'virtual casino', 'casino', 'online casino', 'poker', 'roulette', 'blackjack', 'sports betting', 'gambling'],
      /* How the sites name themselves (slot88, gacor77) and how they advertise:
         so much in, so much out. RTP alone is a broadcaster and "gacor" alone
         is a bird that sings well, so those need company. */
      patterns: [late(String.raw`(?<![\p{L}\p{N}])(?:slot|gacor|togel|toto|judi|judol|maxwin|jackpot|hoki|mpo)\d{2,4}(?![\p{L}\p{N}])`, 'u'),
        late(String.raw`(?<![\p{L}\p{N}])(?:depo(?:sit)?(?![\p{L}]).{0,30}(?<!\p{L})(?:wd|withdraw)|(?:wd|withdraw)(?!\p{L}).{0,30}(?<!\p{L})depo(?:sit)?)(?!\p{L})`, 'u'),
        late(String.raw`(?<!\p{L})depo ?\d+ ?(?:k|rb|ribu|jt)(?![\p{L}\p{N}])`, 'u')],
      weak: { 'rtp': ['slot', 'gacor', 'maxwin', 'pragmatic', 'pgsoft', 'tertinggi', 'bocoran', 'winrate', 'scatter', 'zeus', 'mahjong', 'hari ini'] },
      /* Somebody selling it says these, somebody warning about it does not: with
         one of them in the title no clearing word counts. */
      selling: ['link', 'daftar', 'gacor', 'maxwin', 'depo', 'deposit', 'wd', 'rtp', 'bonus', 'promo', 'login', 'terpercaya'],
      exemptions: ['gambling addiction', 'problem gambling', 'expose', 'exposed',
        'scam warning', 'documentary', 'regulation', 'gamstop', 'dangers of', 'bahaya judi', 'berhenti judi', 'kecanduan judi', 'penipuan',
        'stop', 'bahaya', 'kenapa', 'berita', 'polisi', 'penjelasan', 'kisah nyata', 'edukasi', 'korban']
    },
    {
      id: 'scams', label: 'Scams and generators', severity: 4, deleet: true,
      terms: ['free robux', 'robux generator', 'free v bucks', 'v bucks generator',
        'free nitro generator', 'gift card generator', 'roblox hack', 'account hack',
        'hack any account', 'password cracker', 'double your bitcoin', 'crypto doubler',
        'send 1 receive 2', 'guaranteed profit', 'risk free money',
        'cash app glitch', 'bank glitch', 'get rich quick', 'mod menu download',
        'aimbot download', 'free followers generator', 'click the link to claim',
        /* Bahasa Indonesia */
        'robux gratis', 'diamond gratis', 'diamond ff gratis', 'uc gratis', 'cheat ff', 'hack akun', 'saldo dana gratis', 'pinjol tanpa ktp', 'penghasil uang tanpa modal', 'cepat kaya', 'bobol akun', 'pasti untung'],
      weak: { 'money glitch': ['cash app', 'paypal', 'bank', 'atm', 'dana', 'gopay', 'ovo', 'real', 'irl', 'credit card', 'wallet', 'free money'] },
      harmless: [/(?:diamond|uc|robux) gratis (?:dari |lewat )?event resmi/g],
      exemptions: ['cegah', 'mencegah', 'cara mengatasi', 'mengamankan', 'amankan akun', 'dpr', 'ojk', 'polisi', 'scam', 'scams', 'scammer', 'exposed', 'expose', 'warning',
        'avoid', 'debunk', 'debunked', 'how they work', 'fraud awareness',
        'do not fall for', 'beware', 'penipuan', 'waspada', 'jangan tertipu', 'modus']
    },
    {
      id: 'dangerous_stunts', label: 'Dangerous challenges', severity: 4, deleet: false,
      terms: ['blackout challenge', 'choking challenge', 'tide pod', 'fire challenge',
        'car surfing', 'subway surfing', 'train surfing', 'rooftopping',
        'benadryl challenge', 'skull breaker challenge', 'fake kidnapping prank',
        'prank in the hood', 'scaring strangers',
        /* Bahasa Indonesia */
        'tantangan maut', 'challenge maut', 'adang truk', 'hadang truk', 'balap liar', 'tantangan tahan napas'],
      harmless: [/free fire challenge/g],
      exemptions: ['warning', 'dangers of', 'documentary', 'news', 'expose',
        'safety', 'trained stunt', 'closed course', 'do not try', 'bahaya', 'jangan ditiru', 'berita', 'polisi', 'polres', 'polda', 'razia']
    },
    /* The last two are for the youngest and for Strict: nothing an older teenager
       needs keeping from, and a good deal of what gives an eight-year-old a bad
       night. A parent of an older child can tick them too. */
    {
      id: 'horror', label: 'Horror and scary stories', severity: 2, deleet: true,
      terms: ['horror', 'creepypasta', 'jumpscare', 'jump scare', 'jump scares', 'scary story', 'scary stories', 'haunted house', 'slasher movie', 'analog horror', 'paranormal activity', 'ghost caught on camera',
        /* Bahasa Indonesia */
        'horor', 'cerita seram', 'kisah seram', 'cerita hantu', 'kisah hantu', 'penampakan hantu', 'penampakan pocong', 'penampakan kuntilanak', 'uji nyali'],
      exemptions: ['not scary', 'tidak seram', 'no jumpscares']
    },
    {
      id: 'swearing', label: 'Swearing', severity: 1, deleet: true,
      terms: ['fuck', 'fucking', 'fucked', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bitches', 'asshole', 'dickhead', 'cunt',
        /* Bahasa Indonesia */
        'bangsat', 'bajingan', 'goblok', 'jancok', 'jancuk', 'ngentod'],
      exemptions: ['no swearing', 'without swearing', 'clean version', 'tanpa kata kasar', 'jangan berkata kasar']
    }
  ];

  /* Age presets. The category set a parent gets by default — they can change
     any of it, and the dashboard shows exactly what each preset turns on. */
  var PROFILES = {
    young: {
      label: 'Under 10',
      categories: ['adult', 'self_harm', 'hate', 'graphic_violence', 'weapons',
        'drugs', 'gambling', 'scams', 'dangerous_stunts', 'horror', 'swearing'],
      strictness: 'strict', limit: { strict: 1, normal: 2, relaxed: 3 }
    },
    tween: {
      label: '10 to 13',
      categories: ['adult', 'self_harm', 'hate', 'graphic_violence', 'weapons',
        'drugs', 'gambling', 'scams', 'dangerous_stunts', 'horror'],
      strictness: 'normal', limit: { strict: 2, normal: 3, relaxed: 4 }
    },
    teen: {
      label: '14 to 17',
      categories: ['adult', 'self_harm', 'hate', 'graphic_violence', 'weapons',
        'drugs', 'gambling', 'scams'],
      strictness: 'normal', limit: { strict: 3, normal: 3, relaxed: 4 },
      /* what Strict adds at this age */
      strict: ['dangerous_stunts']
    }
  };

  /* Strictness decides which categories a PRESET starts with. It does not gate
     anything at run time.

     The first version used it as a severity threshold inside check(), and the
     result was that a parent could tick "Gambling and loot boxes", see it
     ticked, and have nothing blocked — severity 3 sat under the normal
     threshold of 4. A control that shows as on while doing nothing is worse
     than no control, so the threshold now only shapes the preset a parent
     starts from. Once a category is ticked, it blocks.

     Strict and Standard were the same list for every age, and Under 10 was the
     same as 10 to 13, while the page offered them as different things. Each age
     has its own steps now (`limit` above). */

  function presetFor(profile, strictness) {
    var p = PROFILES[profile || 'tween'];
    var how = strictness || p.strictness, limit = p.limit[how] || 3;
    var from = how === 'strict' && p.strict ? p.categories.concat(p.strict) : p.categories;
    return CATEGORIES.filter(function (c) {
      return from.indexOf(c.id) >= 0 && c.severity >= limit;
    }).map(function (c) { return c.id; });
  }

  /* ==========================================================================
     2. MATCHING
     ========================================================================== */

  function normalise(s) {
    return String(s == null ? '' : s)
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  var LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's' };
  function deleet(s) {
    return normalise(s).replace(/[0134578@$]/g, function (c) { return LEET[c] || c; });
  }

  /* Word boundaries, never substrings. Substring matching is what blocks
     Scunthorpe, "analysis", "grape" and "assassin" — and a filter that blocks
     a child's homework is a filter the family turns off. */
  var RX = {};
  function rx(term) {
    if (RX[term]) return RX[term];
    var body = String(term).split(/\s+/).map(function (w) {
      return w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('[\\s\\-_.]*');
    var r;
    try {
      r = new RegExp('(?<![\\p{L}\\p{N}])' + body + '(?![\\p{L}\\p{N}])', 'u');
    } catch (e) {
      /* Older engines without lookbehind: fall back to \b, which is ASCII-only
         but still beats substring matching. */
      r = new RegExp('\\b' + body + '\\b');
    }
    RX[term] = r;
    return r;
  }

  /* "S L O T" and "p.o.r.n": three or more single letters in a row are read as
     the word they spell. */
  var SPELT = late(String.raw`(?<![\p{L}\p{N}])[\p{L}\p{N}](?:[ .\-_*]{1,2}[\p{L}\p{N}](?![\p{L}\p{N}])){2,}`, 'gu');
  function joined(s) {
    try {
      return s.replace(SPELT, function (m) { return m.replace(/[ .\-_*]/g, ''); });
    } catch (e) { return s; }
  }
  /* Digits read as letters only where a letter follows: sl0t88 is slot88. */
  function halfFold(s) {
    try { return s.replace(/[0134578@$](?=\p{L})/gu, function (c) { return LEET[c] || c; }); } catch (e) { return s; }
  }

  function hits(text, terms, folded) {
    var plain = normalise(text), shut = joined(plain);
    var forms = shut === plain ? [plain] : [plain, shut];
    var alts = folded ? forms.map(deleet) : [];
    var out = [];
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i], p = rx(normalise(t)), q = folded ? rx(deleet(t)) : null;
      if (forms.some(function (f) { return p.test(f); }) || alts.some(function (f) { return q.test(f); })) out.push(t);
    }
    return out;
  }

  /* Everything in one category's favour: its words, its patterns, and the words
     that mean something else until a second one stands next to them ("xxx" is
     also a film and a Super Bowl). Alone as the whole text, which is how a
     search looks, such a word counts. */
  function found(text, cat) {
    var plain = normalise(text);
    (cat.harmless || []).forEach(function (h) { plain = plain.replace(h, ' — '); });
    var out = hits(plain, cat.terms, cat.deleet), shut = joined(plain), half = halfFold(shut);
    (cat.patterns || []).forEach(function (p) {
      var m = p.exec(plain) || p.exec(shut) || p.exec(half);
      if (m) out.push(m[0]);
    });
    Object.keys(cat.weak || {}).forEach(function (w) {
      if (!hits(plain, [w], false).length) return;
      var rest = plain.split(w).join(' — ');
      if (!/[\p{L}\p{N}]/u.test(rest) || company(rest, cat.weak[w])) out.push(w);
    });
    return out;
  }
  function company(rest, words) {
    /* rx() ends on a letter or a digit, so "18+" is looked for as it stands. */
    return words.some(function (w) { return w === '18+' ? /18 ?\+/.test(rest) : rx(w).test(rest); });
  }

  /* A NAME ON A PARENT'S LIST. Whole names only: "art" is not Smart Learning,
     and "bbc" is not BBC Leaks Hot. A parent writes the name, the @name or
     pastes the link; an @name or a link is one account and is compared with
     accounts only, so somebody who merely calls themselves that is not it. */
  function nameKey(s) {
    s = normalise(s);
    var m = s.match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube|tiktok|instagram|twitch)\.(?:com|tv)\/(?:@|channel\/|c\/|user\/)?([^\/?#\s]+)/);
    if (m) { try { s = '@' + decodeURIComponent(m[1]); } catch (e) { s = '@' + m[1]; } }
    return s.replace(/\s+/g, '').replace(/^@+/, '@');
  }
  function onList(list, channel) {
    var who = (Array.isArray(channel) ? channel : [channel]).map(nameKey).filter(Boolean);
    return (list || []).some(function (n) {
      var k = nameKey(n);
      if (!k || k === '@') return false;
      /* One plain name is all an older caller gives: then @name is that name. */
      var handles = who.filter(function (w) { return w[0] === '@'; });
      if (k[0] === '@') return handles.length ? handles.indexOf(k) >= 0 : who.indexOf(k.slice(1)) >= 0;
      return who.indexOf(k) >= 0 || who.indexOf('@' + k) >= 0;
    });
  }

  /* ==========================================================================
     3. THE DECISION
     ==========================================================================
     `settings` is what the parent chose:
       { enabled, profile, categories[], strictness, allow[], block[], platforms{} }
     `item` is what is on screen:
       { platform, title, channel, description, tags[], category }
     ========================================================================== */
  var NEG = /(?:^|[^\p{L}\p{N}])(?:no|not|don['’]?t|jangan|non|anti|bukan|bkn|tanpa|bebas|never|zero|without|(?:is|ai|are|was)n['’]?t|tidak|tdk|gak?|ngga|nggak)(?:[\s\-_.]+(?:an?|the|any|ada))?[\s\-_.]*$/u;
  function clears(scope, exemptions) {
    var plain = normalise(scope);
    for (var i = 0; i < (exemptions || []).length; i++) {
      var m = rx(normalise(exemptions[i])).exec(plain);
      if (!m) continue;
      try { if (NEG.test(plain.slice(0, m.index))) continue; } catch (e) {}
      return true;
    }
    return false;
  }

  /* SOMEBODY LOOKING FOR HELP (see `help` in the lists). Only where every word
     that matched names the problem itself, and nothing in it asks how to. */
  function wantsHelp(scope, cat) {
    var h = cat.help;
    if (!h || found(scope, cat).some(function (t) { return h.about.indexOf(t) < 0; })) return false;
    var plain = normalise(scope), other = deleet(scope);
    if (h.not.some(function (p) { return p.test(plain) || p.test(other); })) return false;
    return clears(scope, h.words);
  }

  function check(item, settings) {
    item = item || {};
    settings = settings || {};
    /* Text, or the display name and the @accounts as a list. */
    var called = Array.isArray(item.channel) ? item.channel.join(' ') : item.channel;
    var text = [item.title, called, item.description,
      (item.tags || []).join(' '), item.category].filter(Boolean).join(' — ');

    if (settings.enabled === false) return pass('filtering is off');
    if (item.platform && settings.platforms && settings.platforms[item.platform] === false) {
      return pass('this platform is not filtered');
    }

    /* A parent's own lists beat every rule below, in both directions. */
    var i;
    if (item.channel) {
      if (onList(settings.allow, item.channel)) return pass('on the always-allow list', 'allow_list');
      if (onList(settings.block, item.channel)) {
        return { blocked: true, reason: 'on the always-block list', rule: 'block_list',
          category: null, label: 'Blocked by a parent', matched: [] };
      }
    }

    /* A ticked category blocks. No second gate — see presetFor above for the
       bug that taught us not to add one. */
    var on = settings.categories || presetFor(settings.profile, settings.strictness);

    for (i = 0; i < CATEGORIES.length; i++) {
      var cat = CATEGORIES[i];
      if (on.indexOf(cat.id) < 0) continue;

      if (item.category && (cat.filed || []).indexOf(normalise(item.category)) >= 0) {
        return { blocked: true, category: cat.id, label: cat.label, matched: [item.category], rule: 'category:' + cat.id, reason: cat.label.toLowerCase() };
      }

      var matched = found(text, cat);
      if (!matched.length) continue;

      /* "How the free robux scam works, do not fall for it" is a warning, not
         the thing, and its TITLE says so. The clearing words used to count
         wherever they were, so "support my channel" in a description let
         anything through. Now they have to be in the title; when only the
         description matched, they may be in the description too. Some words
         nothing clears. */
      var title = normalise(item.title || ''), inTitle = found(title, cat).length > 0;
      var hard = hits(text, cat.always || [], cat.deleet).length > 0;
      var scope = inTitle ? title : text, selling = hits(scope, cat.selling || [], cat.deleet).length > 0;
      if (!hard && !selling && (clears(scope, cat.exemptions || []) || wantsHelp(scope, cat))) continue;

      return {
        blocked: true, category: cat.id, label: cat.label,
        matched: matched, rule: 'category:' + cat.id,
        reason: cat.label.toLowerCase()
      };
    }
    return pass('nothing matched');
  }

  function pass(reason, rule) {
    return { blocked: false, reason: reason, rule: rule || null, category: null, matched: [] };
  }

  function defaults(profile, strictness) {
    var p = PROFILES[profile || 'tween'];
    return {
      enabled: true,
      profile: profile || 'tween',
      categories: presetFor(profile, strictness || p.strictness),
      strictness: strictness || p.strictness,
      allow: [],
      block: [],
      platforms: { youtube: true, tiktok: true, instagram: true, twitch: true },
      safeSearch: true,
      hideComments: false
    };
  }

  var api = {
    VERSION: '1.4.0',
    CATEGORIES: CATEGORIES,
    PROFILES: PROFILES,
    check: check,
    defaults: defaults,
    presetFor: presetFor,
    normalise: normalise,
    deleet: deleet,
    hits: hits
  };

  root.NCFilter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
