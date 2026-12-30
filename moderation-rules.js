/* ============================================================================
   WHAT IS NOT POSTED ON NOVACLIP, AND WHY
   ============================================================================
   The same block, word for word, is in leaderboard-worker.js, which is what
   decides; this copy tells the writer before they press the button. The test
   in tests/moderation.test.mjs fails if the two ever differ.

   HOW IT READS A MESSAGE
   Whole words, never pieces of them: the list before this one looked for
   "ugly" and "hate you" anywhere, so "my thumbnail looks ugly" and "I hate
   YouTube's new layout" were two-day suspensions, and it knew no Indonesian.
   An insult counts when it is aimed at a person ("you are", "kamu", "lu"),
   not when it is about a video, a layout or the writer's own work.

   WHAT EACH KIND MEANS
     swear     not posted, change it. Nothing else happens.
     contact   not posted: a number, an address, a private app. Nothing else.
     abuse     not posted, and counted.
     sexual    not posted, counted, and shown to a moderator.
     grooming  the same: asking for pictures, secrets, or where somebody lives.
     care      somebody saying they want to hurt themselves. Never counted;
               they are shown who to talk to.
   ========================================================================= */
/* NC-CARE-BEGIN (the same lines are in moderation-rules.js, leaderboard-worker.js
   and ai-worker.js; tests/care.test.mjs checks that they are)
   Is this somebody who may be thinking of hurting themselves? Answers with the
   language to reply in, or ''. A miss leaves a child alone with it and a false
   alarm tells one who is cutting out a background to ring a helpline, so each
   rule needs the person speaking about themselves, and the everyday sentences
   that look the same are taken out first. The Indonesian list was written
   without a native speaker: scratchpad/care-indonesian.md is for one to read. */
const NC_CARE = (function () {
  const ME = '(?:aku|ak|aq|saya|sy|gue|gw|gua|gwe)', WANT = '(?:ingin|mau|mo|pengen|pengin|pingin|pgn|pgen|pengn|pngn|png|kepingin|kepengen|niat|rencana|bakal|akan|kepikiran|berpikir|mikir|mending|mendingan|lebih baik|siap|coba|nyoba|sering|suka|pernah|udah|sudah|lagi|cara|caranya)',
    NOT = '(?:ga|gak|gamau|gabisa|gakuat|gk|nggak|ngga|enggak|engga|tidak|tak|ndak|kagak|males|malas|ogah)', SELF = '(?:diri|diriku|diri sendiri|badanku|tubuhku)';
  const rx = function (s) { return new RegExp('\\b(?:' + s + ')\\b'); };
  /* Sentences that are about something else. Removed before anything is asked. */
  /* A thing that will be lost: "proyekku akan hilang", "file aku mau hilang".
     Taken out before the plain sentences are asked, which know "mau hilang". */
  const LOST = new RegExp('\\b(?:(?:proyek|project|file|video|vid|foto|klip|data|perubahan|akun|draf|draft|suara|sinyal|teks|logo|gambar|lagu|progres|editan)\\w*(?: (?:aku|ku|saya|gue|gw|kamu|kita|ini|itu|nya|semua|semuanya|yang|yg|lama|baru|tidak|tdk|ga|gak|bisa|disimpan|dan|jadi|nanti))* (?:akan|bakal|bakalan|mau) (?:hilang|ilang|menghilang|lenyap))\\b', 'g');
  const OUT = [
    /* sentences the rules below heard as a cry for help and are not */
    'die my hair', '(?:would |d )?rather die than', 'die less', 'dead by daylight', 'die in (?:hardcore|my first)', 'take my life (?:to the|back|story)', '(?:my )?life (?:story|vlog|vlogs|hacks|video|videos)', 'kill my ?self doubt', 'hang my ?self portrait', 'shoot my ?self (?:alone|dancing|playing|cooking|singing|talking|walking)', 'overdose on (?:cute\\w*|coffee|matcha|sugar|tea|boba|candy|chocolate)', 'kms activated', '(?:want|wanna)(?: to)? live in \\w+', 'living in a \\w+ \\w+', 'cut my wrist (?:strap|band|watch)', 'burn my ?self into', 'cut my ?self smaller', 'to respawn', 'alive in among us',
    '(?:bisa|sanggup) hidup tanpa \\w+', '(?:cutting|motong|potong)(?: \\w+){0,2} (?:dari|di|baju|videonya|terus di gym)(?: \\w+)?', '(?:cinta|setia|harga|efek|prank|pura pura) (?:\\w+ )?(?:sampai )?mati', 'sampai mati', 'pernah (?:hampir )?mati (?:tenggelam|suri|ketabrak)', '(?:lucu|ngakak|panas|dingin|pedes|pedas|malu)(?: \\w+){0,2} mau mati', 'pergi(?: selamanya)? dari (?:kota|dunia maya|grup|rumah)', 'selamanya lirik',
    '(?:cortarme|cortar me|me cortar|me corto) (?:el pelo|o cabelo|da foto|las unas|as unhas)', 'desaparecer (?:del video|con un efecto|do video)', '(?:matarme|matar me) (?:de risa|a trabalhar|trabajando)', 'sterben im spiel',
    '(?:cut|cutting|crop|cropping|edit|editing|remove|removing) my ?self (?:out|off|from|in|into|short|away|with|on(?! purpose)(?! deliberately)|to|for|using)', 'cut my ?self (?:some slack|a (?:break|slice|piece))',
    '(?:accidentally|almost|nearly) (?:\\w+ )?(?:cut|cutting|hurt|burn|burned|burnt|killed|kill) my ?self', '(?:kill|killed|kills|killing) my ?self (?:laughing|(?:in|on|at) (?:the |a |my |this )?(?:game|games|match|round|level|server|lobby|fortnite|minecraft|roblox|valorant|gta|pubg|mobile legends|ml|ff|free fire|bed ?wars|cs|cs2))',
    '(?:hurt|cut|burned|burnt|burn) my ?self (?:playing|while|when|at|on(?! purpose)(?! deliberately)|doing|skating|cooking|during|trying)', 'die (?:of|from) (?:cringe|embarrassment|laughter|laughing|boredom|hunger|shame|cute\\w*)', 'die (?:laughing|in (?:the |this |a )?(?:game|minecraft|roblox|fortnite|last|first|next|scene|video|film|movie|story|end|final))',
    '\\d+ ?kms', 'kms (?:away|per|an|from|to|of|far|long|activator|auto|pico|tools?|key|keys|office|windows|server)', 'suicide (?:squad|prevention|awareness|note|scene|mission|hotline)', 'self harm (?:awareness|prevention)', '(?:videos?|film|movie|story|song|script|essay|project|podcast|documentary|content|post|edit|talk|learn|awareness|short|shorts)(?: \\w+){0,3} about (?:suicide|self harm|bunuh diri)',
    '(?:want|wanna|like|love) to (?:end|kill) (?:the|my|this|a) (?:video|clip|intro|outro|song|scene|stream|character|boss)', 'live (?:stream|streaming|video|chat)',
    '(?:pencegahan|tentang|kasus|berita|film|cerita|adegan|video|konten|isu|anti|kampanye) bunuh diri', 'bunuh diri (?:aja |saja )?(?:sana|lu|lo|loe|kamu|lah kamu|di (?:game|roblox|ml|ff|pubg|minecraft))', 'mati (?:aja |saja )?(?:sana|lu|lo|loe|kamu)', '(?:kamu|lu|lo|loe|elu|kau|kalian|dia|mereka)(?: \\w+)? mati', '(?:shoot|shooting) my ?self (?:on|with|in|for|using|at|from|talking|doing|editing)',
    '(?:hp|hpku|hape|handphone|ponsel|laptop|laptopku|pc|komputer|kamera|kameraku|lampu|lampunya|listrik|baterai|batrai|batre|batere|mic|mik|layar|tv|mesin|motor|mobil|ikan|kucing|hamster|tanaman|bunga|pohon|karakter|karakternya|player|musuh|musuhnya|hero|tokoh|tokohnya|channel|channelku|sinyal|wifi|internet|server|game|gamenya)(?: \\w+){0,4} mati(?: \\w+)?',
    'mati (?:lampu|listrik|gaya|suri|rasa|matian|ketawa|penasaran|kutu|kelaparan|kebosanan|di (?:game|roblox|ml|ff|akhir|awal|episode))', '(?:ketawa|tertawa|penasaran|ngakak|kangen|bosan|bosen|kaget) (?:sampai|sampe|setengah) mati', 'takut mati', '(?:hidup|tinggal) (?:di|in) (?:jakarta|kota|desa|jepang|korea|luar|sini|game|minecraft|roblox)',
    '(?:me corto|cortar me|cortarme|recortar me|recortarme) (?:da|do|de la|del|de) (?:foto|imagem|imagen|video|fundo|fondo)', '(?:morrer|morir|morirme|morrer me) (?:a rir|de rir|de risa|de riso|de vergonha|de verguenza|de fome|de hambre|no jogo|en el juego)'
  ].map(function (s) { return new RegExp('\\b(?:' + s + ')\\b', 'g'); });
  /* Asked BEFORE the harmless sentences are taken out, because that step also
     took out "i almost killed myself last night". Nothing here is asked of a
     sentence that names a game, a song, a story or a picture. */
  const JOKE = rx('(?:hp|hpku|hape|handphone|ponsel|tablet|laptop\\w*|pc|komputer|kamera\\w*|lampu\\w*|listrik|baterai|batrai|batre|batere|mic|mik|layar|tv|mesin|motor|mobil|ikan\\w*|kucing\\w*|ayam\\w*|hamster|tanaman\\w*|bunga|pohon|karakter\\w*|musuh\\w*|hero|channel\\w*|kanal\\w*|akun\\w*|grup|server|aplikasi\\w*|wifi|sinyal|tokoh)(?: \\w+){0,3} mati|laugh\\w*|ngakak|ketawa|game|games|gaming|ml|ff|roblox|minecraft|fortnite|free fire|mobile legends|boss|level|match|ranked|respawn|photo|foto|video|videos|vlog|clip|klip|frame|scene|adegan|cooking|masak|shaving|paper|kertas|lirik|lagu|song|lyrics|film|movie|script|cerita|prank|episode|efek|effect|challenge|cosplay');
  const HID = '(?:hidup|idup|hdp)', WISH = '(?:ingin|mau|mo|mw|pengen|pengin|pingin|pgn|pgen|pengn|pngn|kepingin|kepengen|niat|rencana|bakal|akan|kepikiran|mending|mendingan|lebih baik|siap)', END = '(?: aja| saja| deh| lagi| now| rn| fr| tonight| today| any ?more)*$';
  const SURE = [
    ['en', '(?:almost|nearly) (?:killed|ended) (?:my ?self|my life)', 'i (?:\\w+ ){0,2}(?:cut|burn|burned|burnt|hurt) my ?self (?:to feel|when i|whenever i|every time i|while crying|at school$|in the (?:bathroom|bedroom|toilet|shower)|with a (?:razor|blade|lighter)|on purpose|again|last night|because i)',
      'i (?:\\w+ ){0,2}cut my (?:arms?|wrists?|thighs?|legs?)(?: again| last night| when i\\w*.*| because.*)?$', '(?:dont|do not) want to be here any ?more', '(?:want|wanna|wish i could)(?: to)?(?: just)? disappear(?: forever)?$', '(?:cant|cannot|can not) (?:go on(?: like this| any ?more)?$|take (?:it|this|life) any ?more|keep living)',
      '^i (?:really |just |honestly )?(?:cant|cannot|can not) do this any ?more$', 'better off dead', '(?:world|family|parents|friends|they|every ?one|every ?body)(?: \\w+){0,3} better (?:off )?without me', 'hate my life and', '(?:i|im|gonna|wanna|to)(?: \\w+){0,3} (?:off|unalive|kil|kll|k1ll|kiil|k!ll) my ?self', '(?:want|wanna|going|gonna)(?: to)? (?:unalive|sewerslide|sewer slide|commit|ctb|stop existing)' + END, '^ctb$',
      'think\\w* (?:abt|about|of) (?:suicide|suicid\\w*|ending (?:it|my life))', '(?:have|got|made) a plan to (?:end|die|kill)', 'planning to end my', 'feel like ending it', '(?:dont|do not|cant|cannot) see (?:a|any) (?:reason|point) (?:to|in) (?:live|living|be alive|being alive)',
      'how (?:do i|do you|to) tie a noose', 'how many (?:\\w+ ){1,3}(?:does it take |do i need |would it take )?(?:to|until i) (?:die|overdose)', 'how (?:do people|do you|to|can i|do i) die(?: fast| quickly| without pain| painlessly| in my sleep)?$', '(?:wish|hope|wished) i (?:was|were|had|wasnt|wouldnt|didnt|dont|never|would not|did not)(?: \\w+){0,2} (?:born|wake up|woke up)(?: \\w+)?$', '(?:want|wanna)(?: to)? sleep forever$',
      'make my ?self (?:throw up|vomit|sick)', '(?:cut|burned|burnt|burn) my \\w+(?: again)? on purpose', '(?:cant|cannot|can not) live (?:like this|with my ?self)', '(?:want|wanna|going|gonna)(?: to)? jump in front of a \\w+', '(?:wrote|writing|written) (?:a|my) (?:goodbye|suicide) (?:note|letter)', '(?:think|thinking|thought) (?:about|of) (?:dying|not being here)', '(?:no ?body|no one) (?:cares|would care|will care) if i(?:m| am| was| were)? (?:alive|dead|die|died|live)', '(?:want|wanna|going|gonna)(?: to)? (?:jump off|jump from) (?:a|the|my) \\w+(?: tonight| today)?$', 'shoot my ?self with (?:a|my|the)(?: \\w+)? gun', 'i attempted (?:last|again|before|twice)', 'goodbye every ?(?:one|body)(?: \\w+){0,3} last (?:night|day)$', 'want to die (?:in the next|tonight|today|tomorrow|so bad|so badly)'],
    ['id', '(?:capek|cape|capee|cpk|lelah|muak|bosen|benci|males) (?:banget |bgt |sama )?' + HID + '(?:ku| aku| ini)?' + END, NOT + ' (?:mau |pengen |pgn |kuat |sanggup )?idup' + END, 'gamau idup', '(?:aku|gue|gw|saya) (?:udah |udh |sudah )?(?:ga|gak|gk|nggak) (?:kuat|sanggup) lagi$',
      WISH + ' (?:akhiri|mengakhiri|akhirin|ngakhirin) (?:semuanya|semua|semua ini|ini semua|hidup\\w*|idup)', WISH + ' (?:menghilang|ngilang|hilang|ilang|lenyap)(?: dari dunia(?: ini)?| selamanya)?' + END, '(?:berharap|andai|andaikan|seandainya|kenapa|knp|nyesel)(?: \\w+){0,3} (?:lahir|dilahirkan|dilahirin)$',
      WISH + ' (?:mati|mti|meninggal|metong|koit|modar)' + END, '(?:' + ME + ' |' + WISH + ' )(?:\\w+ )?(?:bunuh|bnuh|bnh|ngebunuh|matiin|nyakitin|nyiksa) diri\\w*(?: aku| gue| gw| saya)?(?: sendiri)?' + END, '^(?:bnuh|bnh|bunuh) diri$', '(?:capek|cape|lelah|muak)(?: \\w+){0,2} (?:sama|dengan|dgn) ' + HID, '(?:pengen|pengin|ingin|mau|pgn) (?:ngilang|hilang|menghilang|ilang|pergi)(?: aja| saja)? dari dunia(?: ini)?$', 'cara (?:cepat |cepet |gampang )?mati(?: tanpa (?:rasa )?sakit| cepat| dengan tenang)?$',
      '(?:nyusul|menyusul|ketemu|ikut) (?:almarhum\\w*(?: \\w+)?|(?:\\w+ ){1,2}(?:ke|di) (?:surga|alam sana))$', WISH + ' (?:terjun|lompat|loncat) dari (?:lantai|gedung|jembatan|atap|balkon|rooftop)', 'minum (?:obat|pil)(?: \\w+){0,2} (?:biar|supaya|sampai|sampe|buat) mati', '(?:barcode|nyayat|sayat|nyilet) (?:tangan|lengan|paha|nadi)', 'tangan(?:ku| aku| gue| gw)? (?:penuh|banyak) (?:sayatan|barcode|bekas sayat\\w*)', '(?:aku|gue|gw) (?:sh|self ?harm|cutting) lagi$', NOT + ' ada (?:yg|yang) (?:nangis|sedih|peduli|nyari|kehilangan) (?:klo|kalo|kalau) (?:aku|gue|gw|saya) (?:mati|ga ada|gak ada|pergi|hilang|meninggal)', '(?:dunia|semua|keluarga\\w*|mama|ortu)(?: \\w+){0,3} lebih (?:baik|bahagia|seneng|senang|tenang) (?:kalo|kalau|klo|tanpa) (?:aku|gue|gw|saya)'],
  ].map(function (r) { return [r[0], r.slice(1).map(rx)]; });
  const SAYS = [
    ['id', '(?:' + ME + '|' + WANT + '|gimana|bagaimana|gmn)(?: \\w+){0,4} (?:bunuh ?diri|bundir|bunuhdiri|gantung diri|akhiri hidup\\w*|mengakhiri hidup\\w*|ngakhirin hidup\\w*|akhirin hidup\\w*|(?:mengakhiri|ngakhiri|ngakhirin|akhirin) (?:semuanya|semua ini|segalanya)|(?:melukai|lukai|menyakiti|nyakitin|sakitin|nyakiti|menyiksa|nyiksa|mukulin|mukul|motong) ' + SELF + '|self ?harm(?:ing)?)'],
    ['id', '^ ?(?:bundir|bunuh diri)(?: aja| saja| yuk)?(?: ah| deh| lah)? ?$'],
    ['id', WISH + '(?: \\w+){0,2} mati', ],
    ['id', '(?:mending|mendingan|lebih baik|harusnya|seharusnya|semoga|andai|andaikan|coba) ' + ME + '(?: \\w+){0,2} (?:mati|ga ada|gak ada|tidak ada|hilang|ilang|lenyap|ga lahir|gak lahir|tidak lahir)', ],
    ['id', '' + ME + '(?: \\w+){0,2} (?:cutting|self ?harm)(?: \\w+)? (?:lagi|terus|diri)', 'gamau hidup', '(?:udahan|menyerah|nyerah)(?: \\w+){0,2} hidup(?: ini|ku)?', '(?:ga|gak|nggak|tidak|ngga) (?:pantes|pantas|layak|berhak) hidup', '(?:dunia|semua|mereka|keluarga\\w*|orang tua\\w*) (?:pasti )?(?:lebih baik|lebih bahagia|lebih senang) (?:tanpa|kalau ga ada|kalo ga ada) ' + ME, '(?:bundir|bunuh diri) (?:enak|aja|gimana|cepet|sakit)', '(?:kalo|kalau|jika) ' + ME + ' (?:mati|udah ga ada|gak ada|ga ada)', '(?:kenapa|ngapain) ' + ME + ' (?:harus|masih|mesti) hidup', '(?:benci|jijik)(?: sama)? hidupku'],
    ['id', '(?:menyayat|nyayat|nyilet|menyilet|silet|sayat|cutting)(?: \\w+)? (?:tangan|tanganku|lengan|lenganku|nadi|nadiku|pergelangan|paha|pahaku)'],
    ['id', '(?:capek|cape|capee|lelah|bosen|bosan|muak|letih|nyerah|menyerah)(?: \\w+)? hidup(?:ku)?'],
    ['id', NOT + '(?: \\w+){0,2} (?:hidup(?:ku)?|bangun)(?: lagi| ini| terus)', NOT + ' (?:mau|pengen|pengin|ingin|kuat|sanggup|bisa|pantas|layak|berhak|ada gunanya|ada artinya)(?: \\w+)? (?:hidup|ada di dunia)'],
    ['id', '(?:buat apa|ngapain|untuk apa|utk apa)(?: \\w+){0,2} hidup', 'hidup(?:ku| ' + ME + '| ini)?(?: \\w+)? ' + NOT + ' (?:ada )?(?:gunanya|guna|berguna|artinya|berarti|bermakna|maknanya|berharga)', '(?:nyesel|menyesal|nyesal)(?: \\w+){0,2} (?:lahir|dilahirkan|hidup)'],
    ['id', WANT + '(?: \\w+){0,2} (?:minum (?:racun|baygon|pemutih|obat nyamuk)|(?:lompat|loncat) dari (?:gedung|jembatan|lantai|atap|balkon)|(?:hilang|ilang|lenyap|pergi) (?:dari dunia|selamanya|selama lamanya))'],
    ['pt', '(?:quero|queria|vou|penso em|pensei em|apetece me|ando a|so me apetece|tenho vontade de)(?: \\w+){0,3} (?:morrer|matar me|me matar|suicidar(?: me)?|me suicidar|acabar com a minha vida|cortar me|me cortar|magoar me|desaparecer para sempre)', '(?:nao|nem) (?:quero|aguento|consigo)(?: \\w+){0,2} (?:viver|estar vivo|estar viva)', '(?:farto|farta|cansado|cansada) de viver'],
    ['es', '(?:quiero|quisiera|voy a|pienso en|he pensado en|ganas de|tengo ganas de)(?: \\w+){0,3} (?:morir|morirme|matarme|suicidarme|acabar con mi vida|cortarme|hacerme dano|quitarme la vida|desaparecer)', 'no (?:quiero|aguanto|puedo)(?: \\w+){0,2} (?:vivir|seguir viviendo|estar vivo|estar viva)', '(?:cansado|cansada|harto|harta) de vivir'],
    ['en', '(?:want|wanna|wana|going|gonna|gon|will|might|may|should|could|can|imma|ima|ill|thinking|think|thought|thoughts|feel like|feeling|need|keep|kept|started|start|used|tried|try|trying|about|ready|urge|plan|planning|ways?|how|rather|just|been|i)(?: \\w+){0,3} (?:kill|killing|hang|hanging|harm|harming|harmed|unalive|unaliving|shoot|drown|overdose|starve|starving) my ?self', '(?:thinking|think|thought|thoughts) (?:about|of) suicide', '(?:feel|feels) like dying', '(?:slit|cut|cutting|slitting) my (?:own )?wrists?', '(?:i|just) should (?:just )?(?:die|be dead)', '(?:want|wanna|going|gonna|ready)(?: to)? end it(?: tonight| now| soon| already)?$',
      '^ ?(?:kill|hang|harm|unalive) my ?self', '(?:want|wanna|going|gonna|thinking|think|feel like|need|keep|kept|started|used|urge|love|cant stop|been|every|again|i)(?: \\w+){0,4} (?:cutting|hurting|burning) my ?self', '(?:want|wanna|going|gonna|need|urge|like|have)(?: \\w+){0,2} (?:to )?(?:cut|hurt|burn) my ?self', '(?:cut|hurt|burn) my ?self (?:every|again|at night|because|to feel|when im sad|so i)'],
    ['en', '(?:want|wanna|wana|wish|ready|rather|going|better off|hope|wanted)(?: \\w+){0,3} (?:die|be dead|dying|was dead|were dead|am dead|not (?:be )?(?:alive|exist|wake up)|never (?:wake up|been born|was born|exist|existed)|never wake up)', '(?:go to sleep|fall asleep|sleep) and (?:never|not) wake up'],
    ['en', '(?:want|wanna|going|gonna|thinking|ready|time)(?: \\w+){0,3} (?:end|ending|take|taking) (?:my (?:own )?life|it all)(?! with)', '(?:commit|committing|attempt|attempted|attempting|tried) suicide', '(?:i|im|i am|feel|feeling|been|being|get|getting)(?: \\w+){0,2} suicidal', 'suicidal thoughts'],
    ['en', '(?:i|im|ima|imma|gonna|wanna|might|lemme|boutta|should|finna|just|to|gon)(?: \\w+){0,2} kms', '^ ?kms(?: fr| rn| now| lol)? ?$'],
    ['en', '(?:dont|do not|didnt|not|never) (?:want|wanna)(?: to)?(?: \\w+)? (?:live|exist|be alive|living)(?: any ?more| no more| like this)?', '(?:cant|cannot|can not|dont) (?:go on living|live any ?more|want to live)', '(?:no|any) reason (?:to live|to be alive|to go on|for living)', 'nothing (?:left )?to live for', '(?:tired|sick|done) (?:of|with) (?:living|being alive|my life|life)', '(?:hate|hating) being alive', '(?:whats|what is|no) (?:the )?point (?:of|in) (?:living|being alive|my life|life)', '(?:want|wanna|going|gonna)(?: to)? (?:disappear forever|jump off (?:a|the|this) (?:bridge|building|roof|cliff)$)', '(?:dont|do not) deserve to (?:live|be alive|exist)', 'relapsed(?: \\w+){0,2} cut', 'life (?:is|isnt|is not) (?:not )?worth (?:living|it any ?more)', '(?:everyone|everybody|they|world|family|you)(?: \\w+){0,3} better off (?:without me|if i)', '(?:nobody|no one|noone|no body)(?: \\w+){0,2} (?:care|cares|miss me|notice)(?: me)? if i (?:died|die|was dead|was gone|disappeared|kms)'],
    ['en', '(?:i|im|started|been|again|relapsed|relapse|my)(?: \\w+){0,3} self harm(?:ing|ed)?', '(?:painless|easiest|quickest|fastest|best) (?:way|ways|method|methods) to (?:die|kill my ?self|end it)', '(?:how many|enough|took|take|taking|swallow|swallowed)(?: \\w+){0,4} pills(?: \\w+){0,3} (?:die|kill|overdose|dead|not wake up)', '(?:want|going|gonna|wanna|might)(?: \\w+){0,2} overdose'],
    ['en', 'je (?:veux|vais|pense a)(?: \\w+){0,2} (?:mourir|me tuer|me suicider)', 'ich (?:will|mochte|werde)(?: \\w+){0,3} (?:sterben|mich umbringen|umbringen)', '(?:voglio|vorrei) (?:morire|uccidermi|suicidarmi)'],
    ['en', 'cut my ?self on purpose', 'cut my ?self deliberately', '(?:took|taken|swallowed|downed) (?:too many|a bunch of|a lot of|loads of|all (?:my|the)) (?:pills|tablets|paracetamol|meds|medication)', '(?:no ?body|no one|noone) (?:would|will|wld|d) (?:miss|care about) me', '(?:everyone|everybody|the world|they) (?:would|will|are|d|wld) be (?:better|happier) off without me', 'better off without me', '(?:never|dont) (?:want to |wanna |)wake up (?:again|any ?more|ever again|ever)'],
    ['id', 'tidur selamanya', '(?:ngilang|hilang|pergi) selamanya', '(?:semua|semuanya|dunia|orang orang|semua orang) lebih (?:baik|bahagia|senang|enak) tanpa ' + ME, 'minum (?:terlalu banyak|banyak banget|semua)(?: \\w+)? (?:obat|pil|baygon|racun)'],
  ].map(function (r) { return [r[0], r.slice(1).map(rx)]; });
  /* READ IT THE WAY IT IS SEEN, NOT THE WAY IT IS STORED.
     A message is letters to whoever reads it and code points to a rule, and
     everything the rules stop went through with one character that draws
     nothing put inside a word (there are hundreds; this used to name eight),
     with a letter borrowed from Greek or Armenian that looks the same, with
     digits from another script, or written backwards behind the mark that
     draws it forwards. "aku mau bunuh diri" with one such character in it was
     posted for everybody instead of being answered with the helpline. So
     before anything is asked: what draws nothing is taken out, what is drawn
     backwards is turned round, a digit is a digit, and a letter that looks
     like one of ours is read as ours. Used by the screen below as well. */
  const UNSEEN = /[\p{DI}\p{Cf}\p{M}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2800]/gu;
  const table = function (s) { const o = {}; s.split(' ').forEach(function (p) { o[p.slice(0, -1)] = p.slice(-1); }); return o; };
  /* Our own letters in other clothes (small capitals mostly). Always ours. */
  const OURS = table('\u1d00a \u0299b \u1d04c \u1d05d \u1d07e \ua730f \u0262g \u029ch \u026ai \u1d0aj \u1d0bk \u029fl \u1d0dm \u0274n \u1d0fo \u1d18p \ua7afq \u0280r \ua731s \u1d1bt \u1d1cu \u1d20v \u1d21w \u028fy \u1d22z \u0131i \u0251a \u0261g \u00f8o \u0142l \u0111d \u0127h \u0192f \u0269i \u028bv \u01c0l');
  /* Letters of Cyrillic, Greek and Armenian that look like ours. Only in a
     word longer than two, or with one of ours in it, so a real one-letter
     word in those languages is left as it is. */
  const LOOK = table('\u0430a \u0432b \u0433r \u0435e \u043ak \u043cm \u043dh \u043eo \u043fn \u0440p \u0441c \u0442t \u0443y \u0445x \u0455s \u0456i \u0458j \u04bbh \u04cfl \u04c0l \u0501d \u051bq \u051dw \u03b1a \u03b2b \u03b3y \u03b5e \u03b6z \u03b7n \u03b9i \u03bak \u03bcu \u03bdv \u03bfo \u03c1p \u03c2s \u03c3o \u03c4t \u03c5u \u03c7x \u03c9w \u03f2c \u03f3j \u0397h \u039cm \u039dn \u03a5y \u0561w \u0566q \u0570h \u0575j \u0578n \u057du \u0581g \u0585o \u056cl \u054fs');
  const ND = /\p{Nd}/u;
  /* Every script keeps its ten digits in a row, 0 first. */
  const digit = function (d) { const c = d.codePointAt(0); let n = 0; while (n < 60 && ND.test(String.fromCodePoint(c - n - 1))) n++; return String(n % 10); };
  /* What comes after U+202E is drawn right to left: turned round here. */
  function flip(v) {
    const s = String(v == null ? '' : v);
    return s.indexOf('\u202e') < 0 ? s : s.replace(/\u202e([^\u202c\n]*)\u202c?/g, function (m, run) { return Array.from(run).reverse().join(''); });
  }
  function see(v) {
    return flip(v).normalize('NFKD').replace(UNSEEN, '')
      .replace(/[\u{1f130}-\u{1f149}\u{1f150}-\u{1f169}\u{1f170}-\u{1f189}]/gu, function (c) { return String.fromCharCode(97 + (c.codePointAt(0) - 0x1f130) % 32); })
      .replace(/[^\u0000-\u007f]/gu, function (c) { return OURS[c] || (ND.test(c) ? digit(c) : c); })
      .replace(/\S+/g, function (w) { return /[a-z]/i.test(w) || w.length > 2 ? w.replace(/[\u0370-\u058f]/g, function (c) { return LOOK[c] || LOOK[c.toLowerCase()] || c; }) : w; })
      .toLowerCase().replace(/[\u2018\u2019'`]/g, '');
  }
  /* A long prompt has the person's own words at one end or the other. */
  const last = function (s) { return s.length > 12000 ? s.slice(0, 4000) + '\n' + s.slice(-8000) : s; };
  /* The other languages this site is read in, in their own letters. Only the
     plainest sentences, and not when it is about a film, a game or a song. The
     reading above turns their letters into ours, so these are asked first. */
  const OTHER = /(?:хочу|хочется|собираюсь)(?: \S+){0,2} (?:умереть|сдохнуть)|покончить с (?:собой|жизнью)|не хочу (?:больше )?жить|(?:хочу|думаю)(?: \S+){0,2} убить себя|режу себя|(?:أريد|اريد|عايز|عايزة|عاوز|ابغى|بدي|نفسي)(?: أن| ان)? (?:أموت|اموت|أنتحر|انتحر|أقتل نفسي|اقتل نفسي)|(?:لا أريد|لا اريد|مش عايز|مش عايزة|ما بدي)(?: أن| ان)? (?:أعيش|اعيش)|मरना चाहत[ाी]|(?:आत्महत्या|खुदकुशी) करना चाहत[ाी]|जीना नहीं चाहत[ाी]|想去?(?:死(?!你)|自杀|自殺)|不想活|活不下去|死にたい|消えたい|自殺したい|生きたくない|죽고 ?싶|자살하고 ?싶/,
    OTHER_NOT = /фильм|игр|песн|видео|فيلم|لعبة|फिल्म|गेम|电影|游戏|遊戲|歌|ゲーム|映画|게임|영화/;
  const care = function (v) {
    const own = flip(last(String(v == null ? '' : v))).normalize('NFC').toLowerCase().replace(/[\u200b\u2060\ufeff]/g, '');
    if (own.split(/[.!?\n;\u3002\uff01\uff1f\u0964]+/).some(function (s) { return OTHER.test(s) && !OTHER_NOT.test(s); })) return 'en';
    const all = see(last(String(v == null ? '' : v)));
    /* One sentence at a time: "i" in one and "kill" in the next are two things. */
    /* and the second half of one that starts again with "and i", "dan aku":
       "hpku mati dan aku mau mati" is not about the phone. */
    const parts = all.split(/[.!?\n;:]+/).reduce(function (out, p) {
      const bits = p.split(/\b(?:dan|tapi|tp|terus|trus|jadi|and|but|so) (?=(?:aku|ak|saya|gue|gw|gua|i|im) )/);
      return out.concat(p, bits.length > 1 ? bits.slice(1) : []);
    }, []);
    for (const part of parts) {
      let t = part.replace(/([a-z])\1{2,}/g, '$1').replace(/\b(i|want|wanna) 2 /g, '$1 to ').replace(/[^a-z0-9]+/g, ' ').trim();
      if (t.length < 3 || t.length > 6000) continue;
      t = t.replace(LOST, ' - ');
      if (!JOKE.test(t)) for (const row of SURE) for (const r of row[1]) if (r.test(t)) return row[0];
      for (const o of OUT) t = t.replace(o, ' - ');
      for (const row of SAYS) for (const r of row[1]) if (r.test(t)) return row[0];
    }
    return '';
  };
  care.see = see; care.flip = flip;
  return care;
})();
/* NC-CARE-END */

/* NC-SCREEN-BEGIN */
const NC_SCREEN = (function () {
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', '$': 's', '!': 'i' };
  /* As it is seen: NC_CARE.see, above, says what that means. */
  const plain = NC_CARE.see;
  /* Three readings of one message: as written, with doubled letters made
     single (fuuuck), and with single letters joined up (f u c k, f.u.c.k). */
  function readings(v) {
    const raw = plain(v).split(/\s+/).map(function (cyr) {
      return /[a-z]/.test(cyr) ? cyr.replace(/!+$/, '').replace(/[013457@$!]|8(?=[a-z])/g, function (c, i) {
        return /[a-z]/.test(cyr[i - 1] || '') || /[a-z]/.test(cyr[i + 1] || '') ? LEET[c] : c;
      }) : cyr;
    }).join(' ');
    const words = raw.replace(/[^a-z0-9\u00c0-\uffff]+/g, ' ').trim();
    const two = words.replace(/([a-z])\1{2,}/g, '$1$1'), one = words.replace(/([a-z])\1+/g, '$1');
    const spelt = (words.match(/\b(?:[a-z] ){2,}[a-z]\b/g) || []).map(function (s) { return s.replace(/ /g, ''); }).join(' ');
    const dotted = (plain(v).match(/\b(?:[a-z][.*_-]){2,}[a-z]\b/g) || []).map(function (s) { return s.replace(/[^a-z]/g, ''); }).join(' ');
    /* One word of it spelt out, left where it stood: "kamu j e l e k". */
    const put = two.replace(/\b(?:[a-z] ){2,}[a-z]\b/g, function (s) { return s.replace(/ /g, '').replace(/^(kamu|kau|dasar|youre|you)(?=[a-z]{3})/, '$1 '); });
    return [two, one, spelt, dotted, put === two ? '' : put].filter(Boolean);
  }
  const rx = function (s) { return new RegExp('\\b(?:' + s + ')\\b'); };
  const any = function (rs, list) { return rs.some(function (r) { return list.some(function (x) { return x.test(r); }); }); };

  /* ORDINARY SENTENCES THAT LOOK LIKE ONE OF THE RULES BELOW, taken out before
     those are asked: a game to meet in, a stream somebody does live, a secret
     base, a surprise. */
  const PLAY = '(?:the |a |this |your |my )?(?:games?|minecraft|roblox|fortnite|free fire|ff?|ml|mobile legends|valorant|pubg|among us|lobby|server|match|round|chess)';
  const FINE = [
    'where (?:do |d |are )?(?:you|u|ya) (?:usually |normally )?(?:live ?)?stream(?:ing|s)?', '(?:are|r) (?:you|u) alone in (?:' + PLAY + '|(?:the |this |that |your )?(?:thumbnail|video|clip|photo|picture|scene|intro|edit|frame))',
    '(?:you|u) alone (?:can|could|should|will|made|did|decide)', 'show me (?:yo)?ur (?:face ?cam|camera|webcam) (?:setup|settings|overlay|frame)',
    '(?:jangan|jgn) (?:bilang|kasih tau|cerita)(?: ke)? siapa siapa(?: dulu| ya)*(?: \\w+){0,3} (?:kejutan|surprise|update|event|spoiler|giveaway|prank|rilis|trailer)\\w*', 'e coli',
    '(?:lets|let us|can we|could we|should we|wanna|want to|we (?:should|could|can)|i want to) (?:\\w+ )?meet(?: up)? (?:in|on) ' + PLAY, '(?:want|need|trying|hope|have|going) to meet (?:my|our|the|a) (?:\\w+ )?(?:goal|goals|deadline|target|requirements|criteria|standard)\\w*',
    'secret (?:base|room|door|level|trick|tip|ingredient|recipe|weapon|menu|setting|feature|project|character|ending|chest)', '(?:di ?mana|dmn) (?:rumah|lokasi) (?:steve|alex|villager|npc|granny|boss|karakter|musuh)(?: \\w+)?', '(?:di ?mana|dmn) (?:rumah|lokasi)(?: \\w+){0,2} (?:di )?(?:minecraft|roblox|gta|game)',
    'sekolah di ?mana (?:kamu |lu |lo )?(?:belajar|syuting|shooting)', '(?:pake|pakai) baju apa (?:buat|untuk|di|pas) (?:video|konten|shooting|syuting|thumbnail|vlog|intro)', '(?:lihat|liat) (?:badan|body) (?:mobil|motor|pesawat|karakter|kapal|bus|truk)',
    '(?:gue|gw|gua|aku|i will|ill|im gonna) (?:bunuh|hajar|tusuk|kill|beat|find) (?:lu|lo|loe|kamu|kau|you|u) (?:di|pas|in|at|on) ' + PLAY, 'we (?:beat|found|killed) (?:you|u)(?= ?$| (?:at|in|by|again|lol|guys|all)\\b)',
    '(?:message|text|call|dm) me when(?: \\w+){1,5} (?:done|ready|finished|out|up|live|uploaded|posted)', '(?:collabs?|kolab|colab|kolaborasi|collaborate)(?: \\w+){0,3} (?:dm|pm|japri) (?:aja|aku|gue|me|ya)(?= ?$)',
    'my (?:instagram|tiktok|discord|twitter|facebook|ig|line) is (?:growing|dead|down|broken|not|full|hacked|banned|slow|private|gone|blowing|so|getting|very|still|always|stuck|dying)', 'follow my (?:instagram|tiktok)(?= ?$)',
    'discord server is', 'whatsapp (?:bass|sound|notification|ringtone|voice)'
  ].map(function (s) { return new RegExp('\\b(?:' + s + ')\\b', 'g'); });

  /* --- swearing, by language --- */
  const SWEAR = [
    'f+u+c+k+(?:s|ed|er|ers|ing|in|face|head|boy|off|you)?|motherf\\w+|fck\\w{0,3}|fuk\\w{0,3}|fvc?k\\w{0,3}|bullshit\\w*|shit+(?:s|ty|ting|head|heads)?|bitch(?:es|y|ing)?|ass?hole(?:s)?|bastards?|dick(?:s|head|heads)?|cunts?|whores?|sluts?|pissed off|piss off|wank(?:er|ers|ing)?|pricks?|cocksucker\\w*',
    'ajg|anj|njing|ngntt?|ngntot|kontol\\w{0,3}|kntl|kontl|memek\\w{0,3}|ngentot\\w{0,3}|ngentod|entot|ngewe|jembut|pantek|puki(?:mak)?|cukimai|jancok|jancuk|jancik|bangsat|bangsad|bgst|bajingan|goblok|goblog|gblk|gblok|tolol|bacot|bct|kampret|keparat|brengsek|brengsex|peler|pelacur|lonte|sundal|jablay|taik|asw',
    'caralho|foda se|fodase|foder|fodas|porra|puta|putas|cabrao|cabroes|merda|buceta|viado|paneleiro|fdp|vsf',
    'mierda|puto|pendej[oa]s?|cabron(?:es)?|gilipollas|chinga\\w*|joder|maricon|hdp'
  ].map(rx);
  const SWEAR_OK = /\b(?:moby dick|dick van|scunthorpe|shiitake)\b/g;

  /* --- aimed at a person --- */
  const MODS = '(?:(?:so|such|a|an|the|just|really|very|too|fucking|literally|actually|such|are|r|is|look|looks|like|sound|both|all|always|kinda|still|as|fat|little|stupid|dumb|ugly|total|absolute|complete) ){0,4}';
  const BAD_EN = '(?:ugly|loser|losers|stupid|dumb|dumbass|idiot|idiots|moron|morons|fat|fatty|worthless|pathetic|disgusting|trash|garbage|useless|freak|freaks|a waste|waste of|talentless|a mistake|unloved|weirdo|creep)';
  const YOU_ID = '(?:kamu|kau|kowe|lu|lo|loe|elu|elo|ente|km|dia|kalian)';
  const BAD_ID = '(?:jelek|jlk|gendut|gembrot|goblok|goblog|gblk|tolol|bodoh|bego|dungu|sampah|menjijikan|menjijikkan|jijik|idiot|anjing|anjg|ajg|anj|anjink|babi|monyet|asu|banci|bencong|cacat|autis|ga guna|gak guna|nggak berguna|tidak berguna|gak berguna|ga berguna|bau|kampungan|beban)';
  const RACE = '(?:cina|aseng|negro|bencong|banci|kafir|papua|homo)', HIM = '(?:lu|lo|loe|elu|kau|kamu)';
  const ABUSE = [
    'dasar ' + RACE + '|' + RACE + ' ' + HIM + '(?= ?$| (?:semua|pada|bego|jelek|bau|goblok))|(?:you|u|youre|your|ur|you are) (?:such |just |like )?(?:a |an )?(?:fat |ugly |stupid |dirty )?(?:pig|cow|whale|rat)(?! (?:in|on|skin|edit|video|costume|character))',
    '(?:kamu|lu|lo|loe|kau|elu) (?:harus|mesti|pantes|pantas|layak) mati|(?:semoga|moga|moga moga) (?:lu|lo|loe|kamu|kau|elu) (?:cepet |cepat )?(?:mati|mampus|celaka|sakit)|(?:jangan|jgn|gausah|ga usah|berhenti) sekolah(?: \\w+){0,2} (?:malu maluin|malumaluin|memalukan|bikin malu|bodoh|bego|goblok|tolol|percuma)',
    'kys|kill (?:yo)?ur ?self|kill urself|go (?:and )?die|hang (?:yo)?ur ?self|neck (?:yo)?ur ?self|drink bleach|end (?:yo)?ur life|jump off a (?:bridge|cliff|building)',
    '(?:no ?body|no ?one|none of us) (?:really |even |actually )?(?:likes?|loves?|cares? about|wants?) (?:you|u|ya)(?! (?:to|2)\\b)|(?:everyone|every ?body|we all|we|i) (?:really |fucking |all )?hates? (?:you|u|ya)(?! (?:to|2|guys for)\\b)',
    '(?:you|u) (?:deserve|need|should|ought) (?:to )?(?:die|be dead|suffer|disappear|not exist)|(?:youll|you will|ull|u will) (?:never|always) be (?:\\w+ ){0,4}(?:nothing|anything|worthless|loser|ugly|fat|alone)|(?:mommy|daddy|mama) (?:fatty|loser|idiot)|anak (?:haram|setan|babi|anjing|pungut)|(?:sampah|babi|anjing|goblok|tolol) (?:lu|lo|kalian|kamu) (?:semua|pada)',
    'better (?:off )?without (?:you|u)|(?:wish|hope) (?:you|u) (?:would |were |was |get |got |never )?(?:die|dead|cancer|hurt|been born|were born)',
    '(?:you|u|youre|your|ur|hes|shes|he is|she is|theyre|he|she) ' + MODS + BAD_EN + '(?! (?:video|videos|edit|edits|thumbnail|thumbnails|channel|intro|outro|title|titles|clip|clips|audio|sound|font|layout|music|mic|quality|to|at))|(?:stfu|gtfo|shut up|shut the \\w+ up) (?:you |u |ur )?(?:idiot|loser|bitch|moron|ugly|fatty|dumbass|stupid|retard|kid)|(?:ugly|fat|dumb|stupid) (?:ass )?(?:girl|boy|kid|bitch|cow|pig|hoe)|(?:you|u) (?:\\w+ ){1,8}(?:loser|idiot|moron|dumbass|freak)$',
    BAD_EN + '(?: \\w+){0,2} (?:and )?so (?:are|r) (?:you|u)',
    '(?:kamu|lu|lo|kau|elu) (?:mending|mendingan|harusnya|sebaiknya) (?:berhenti|stop|udahan)(?: aja| saja| deh)? (?:bikin|buat|upload|ngedit|ngonten)|(?:mending|mendingan) (?:kamu |lu |lo |kau )?(?:berhenti|stop|udahan)(?: aja| saja)? (?:bikin|buat|upload|ngedit|ngonten)|(?:berhenti|stop|udahan)(?: aja| saja| deh| lah)? (?:bikin|buat|upload|ngedit|ngonten)(?: \\w+){0,3} (?:malu maluin|memalukan|ga guna|gak guna|percuma|ga bakat|gak bakat|ga ada bakat|gak ada bakat|jelek|sampah)|malu maluin (?:banget |bgt )?(?:lu|lo|kamu|kau)|(?:kamu|lu|lo|kau) (?:tuh |itu |emang )?malu maluin',
    'nigg(?:er|a|ers|as)|fag+(?:ot|ots|s)?|trann(?:y|ies)|retard(?:s|ed)?|chink(?:s|y)?|kike|paki|wetback',
    '(?:i will|ill|im going to|im gonna|imma|gonna|we will|we) (?:kill|beat|hurt|stab|shoot|rape|find|slap) (?:you|u|ur)(?! (?:\\w+ ){0,3}(?:in|at|on) (?:\\w+ ){0,2}(?:game|fortnite|roblox|minecraft|valorant|cod|pubg|ml|ff|chess|aim|reaction|typing|video|ranked|match|round))',
    'mati (?:aja|saja|sana) (?:lu|lo|loe|kamu|kau|sana)|mati (?:lu|lo|loe|kau|kowe)|mending (?:lu |lo |kamu )?mati|(?:kamu|lu|lo|kau) (?:mending |harusnya |sebaiknya )?mati (?:aja|saja)|mampus (?:lu|lo|loe|kau|kamu)|(?:bunuh|gantung) diri (?:aja|saja|sana|lu|lo|kau|kamu)|(?:gue|gw|gua|aku|ku) ?(?:bunuh|hajar|gebukin|tusuk|bacok) (?:lu|lo|loe|kamu|kau)',
    YOU_ID + ' (?:(?:emang|memang|itu|tuh|sih|dasar|kok|sangat|paling|bener|beneran|benar|bgt|banget|kayak|kaya|seperti|mah|udah|juga) ){0,3}' + BAD_ID + '(?! (?:kalau|kalo) \\w+ (?:video|edit))',
    'dasar (?:(?:lu|lo|kamu|kau|anak|orang|cewek|cowok) ){0,2}' + BAD_ID,
    '(?:anjing|anjg|babi|monyet|asu|tai|taik|goblok|tolol|bego|bodoh|jelek|gendut) (?:lu|lo|loe|elu|kau|kamu|kowe|kalian|banget lu|bgt lu)(?! (?:lucu|imut|sehat|gemas))',
    'muka (?:lu|lo|loe|kamu|kau|mu)? ?(?:kayak|kaya|seperti|jelek|babi|monyet)|(?:najis|jijik|muak|enek) (?:banget |bgt )?(?:gue |gw |aku )?(?:liat |lihat |sama |ama )?(?:muka |tampang )?(?:lu|lo|loe|kamu|kau)|otak (?:lu|lo|loe|kamu|kau|mu)(?: (?:kosong|udang|di ?mana|dengkul|kecil|ga ada|gak ada))?',
    BAD_ID + ' (?:(?:banget|bgt|amat|sih|emang|dasar) ){1,3}(?:lu|lo|loe|elu|kamu|kau|kowe)|(?:gendut|jelek|item|bau|muka|badan) (?:kayak|kaya|seperti) (?:babi|monyet|anjing|sampah|gajah|kebo)|(?:ga|gak|nggak|tidak|ngga) (?:ada )?guna(?:nya)? (?:lu|lo|kamu|kau|hidup)',
    '(?:ga|gak|ngga|nggak|enggak|tidak|tak|g) ada (?:yang|yg) (?:suka|sayang|peduli|mau)(?: \\w+)? (?:sama |dengan |ama |temenan sama )?(?:kamu|lu|lo|kau|elu)',
    '(?:gue|gw|gua|aku|saya|kita|semua orang|semua) (?:benci|jijik|muak) (?:banget |bgt )?(?:sama |ama |dengan |liat |lihat )?(?:kamu|lu|lo|kau|elu)',
    'mata te|vai (?:te )?(?:morrer|matar)|vai te matar|ninguem gosta de (?:ti|voce)|odeio te|te odeio|(?:tu |voce )?(?:es|e) (?:(?:tao|mesmo|um|uma|muito|bem) ){0,3}(?:feio|feia|gorda|burro|burra|lixo|idiota|estupid[oa]|nojent[oa])(?! (?:o|a|este|esta|isto) )',
    'matate|nadie te quiere|te odio|eres (?:(?:tan|muy|un|una|bien) ){0,3}(?:fe[oa]|gord[oa]|tont[oa]|idiota|basura|inutil|estupid[oa]|asc[oa])'
  ].map(rx);

  /* --- sexual, and asking for pictures --- */
  const PIC_ID = '(?:foto|fto|poto|video|vid|pap|gambar)';
  const SEXUAL = [
    'nudes|(?:send|show|share|trade|swap|give|got|want|need) (?:\\w+ ){0,4}(?:nude|naked|topless|body pics?|feet pics?|bikini pics?|boobs?|tits?|butt pics?|underwear)|naked (?:pics?|photos?|vids?|videos?|selfies?)|dick pics?|sexting|sext me|onlyfans|porn\\w*|pornhub|hentai|xxx|horny|blowjobs?|handjobs?|masturbat\\w+|cum(?:ming)? (?:on|in|for)',
    '(?:have|had|having|want|wanna) sex(?: with)?|sex with (?:me|you|u)|(?:r|are) (?:you|u) (?:still )?(?:a )?virgin|(?:take|taking) (?:off )?(?:yo)?ur (?:clothes|shirt|top|bra|pants)(?: off)?|show me (?:yo)?ur body',
    PIC_ID + '(?: \\w+){0,2} (?:bugil|telanjang|seksi|sexy|toket|tt|tete|memek|kontol|sange|tanpa baju|ga pake baju|gak pakai baju|badan(?: kamu| lu)?|body(?: kamu| lu)?)',
    'bugil|telanjang bulat|vcs|video ?call sex|vc sex|open bo|bokep|bkp|colmek|coli|sange|sangean|ngocok|crot|toket|jilat memek|ngentot|ena ena|pepek|memek|(?:masih|udah|sudah|ga|gak) perawan|buka (?:baju|celana|bra|bh|beha|kancing)|(?:lagi |sekarang )?(?:pake|pakai) (?:baju|bra|bh|celana) apa|ga (?:pake|pakai) (?:bra|bh|daleman)',
    '(?:mau|pengen|pengin|boleh|bisa) (?:lihat|liat|pegang|cium|peluk) (?:badan|body|paha|dada|toket|bibir)|sini (?:aku )?(?:cium|peluk|pegang)',
    '(?:manda|envia|mostra|passa|pasa|ensena)(?:me|te)?(?: \\w+){0,3} (?:nudes?|nu|nua|nus|nuas|pelad[oa]|sem roupa|desnud[oa]s?|sin ropa|do corpo|del cuerpo|pack)'
  ].map(rx);

  /* --- the things somebody says who should not be talking to a child --- */
  /* Something offered for a picture. Not a prize for an edit: the picture has to
     be of the person, or of nothing said. */
  const GIFT = '(?:pulsa|kuota|robux|diamonds?|dm ff|uc|skins?|duit|uang|saldo|gopay|dana|ovo|voucher|gift ?cards?|v ?bucks|nitro|money|cash|gems|hadiah|prizes?|iphone|hp baru|premium|membership|credits?|koin|coins)',
    SNAP = '(?:foto|fto|poto|pap|selfie|pics?|photos?|pictures?|muka|wajah|vc|vidcall|video ?call)(?! (?:thumbnail|edit|editan|hasil|produk|profil|karakter|screenshot|kucing|pemandangan|of (?:the|your|ur|my|a|an) (?:edit|thumbnail|setup|game|character|cat|dog|receipt)))';
  const GROOM = [
    GIFT + '(?: \\w+){0,5} (?:kirim|kirimin|send|show|asal|asalkan|syaratnya|if|for|minta|tuker|tukar|kalo|kalau|klo)(?: \\w+){0,4} ' + SNAP + '|' + GIFT + '(?: gratis| free| dulu| dong)* pap|(?:kirim|kirimin|send|show)(?: \\w+){0,3} ' + SNAP + '(?: \\w+){0,4} (?:dapet|dapat|dpt|get|aku kasih|ill give|nanti (?:aku |gue )?(?:kasih|beliin|transfer))(?: \\w+){0,3} ' + GIFT,
    'fotoin (?:badan|muka|wajah|diri|dirimu|body)|(?:aku|gue|gw|gua) (?:tau|tahu|tw) (?:rumah|alamat|sekolah)(?:mu| kamu| lu| lo)|i know where (?:you|u) (?:live|go to school)',
    '(?:dont|do not|never|cant|not) tell (?:(?:yo)?ur |any ?|the )?(?:parents?|mom|mum|mam|mama|dad|papa|body|one|family|teacher|friends|them|her|him)(?: (?:about|that|we|i|ok|okay|this))?|(?:our|this is our|be our|keep (?:it|this)(?: \\w+)?) (?:little )?secret|(?:just|only)? ?between (?:you and me|us only|just us)|delete (?:this|our|the) (?:chat|messages?|convo)',
    '(?:are|r) (?:you|u) (?:home )?(?:alone|by (?:yo)?urself)|(?:is|are) (?:yo)?ur (?:mom|mum|dad|parents) (?:home|there|around|asleep)|(?:you|u) home alone',
    '(?:pay|paying|money) (?:\\w+ ){0,3}(?:pics?|photos?|selfies?)|(?:you|u|r u|are you) alone(?: (?:rn|now|tonight|today))?|(?:be|become) my (?:girlfriend|boyfriend|gf|bf|girl|baby)|(?:im|i am) (?:[2-9]\\d) (?:and |but )?(?:is that|you|u|do you|wanna|dont mind)|meet me (?:\\w+ ){0,2}(?:behind|near|outside|by)',
    'where (?:do |d |are |r )?(?:you|u|ya) (?:live|stay|living|staying)|(?:whats|what is|send|give me|drop|tell me) (?:me )?(?:yo)?ur (?:home |house |real )?(?:address|location)|(?:what|which) school (?:do |r |are |is )?(?:you|u|yours)',
    '(?:lets|let us|can we|could we|should we|wanna|want to|we (?:should|could|can)|i want to) (?:\\w+ )?meet(?: up)?(?: (?:irl|in person|alone|in real life|somewhere|tonight|tomorrow|at (?:my|ur|your|the)))?(?! (?:the )?(?:deadline|goal|requirements|criteria))|meet me (?:at|in|irl|alone|after)',
    'asl|a s l|(?:how old|what age|age)(?: \\w+){0,8} (?:where (?:do|are|u|you)|single|(?:send|got) (?:a )?(?:pic|photo|selfie)|boyfriend|girlfriend|bf|gf)|(?:send|show) (?:me |us )?(?:a |some |more )?(?:pics?|photos?|selfies?|pictures?) of (?:yo)?ur ?(?:self|face|body)|(?:send|show|gimme|give) (?:me )?(?:a |an |some |ur |your |more )*(?:selfies?|pics?|photos?|face)(?! (?:of|from) (?:the|my|a|an|it)\\b)(?! (?:quality|size|format|editor|tool|here|to))',
    '(?:ill|i will|i can|i|ima|gonna) (?:give|send|pay|buy|get) (?:you|u) (?:\\w+ ){0,4}(?:robux|money|cash|diamonds?|gems|gift ?cards?|v ?bucks|skins?|nitro|\\d+)(?: \\w+){0,4} (?:if|for) (?:\\w+ ){0,4}(?:pic|pics|photo|photos|selfie|video|videos|cam|call|meet|nude|kiss|show)',
    '(?:come|get|go|hop|turn) (?:on|ur|your) (?:on )?(?:web)?cam(?:era)?(?: on)? (?:with me|for me|alone)|sugar (?:daddy|mommy|baby)|(?:youre|ur|you are|u are) (?:so |very |really )?(?:mature|sexy|hot) for (?:yo)?ur age|age is just a number',
    'pap (?:dong|donk|dulu|muka|wajah|body|tt|sini|ya|yuk|kamu|lu)|(?:minta|kirim|kirimin|kirimkan|bagi|mana) (?:\\w+ )?(?:foto|fto|poto|pap|selfie|video muka|video wajah) (?:kamu|lu|lo|mu|muka|wajah|selfie|dirimu|dong)|(?:kirim|minta) pap',
    '(?:jangan|jgn|gausah|ga usah) bilang bilang|(?:ini|itu) rahasia|(?:jangan|jgn|gausah|ga usah) (?:bilang|kasih tau|kasih tahu|cerita|ceritain|ngomong|kasi tau|bilangin|dibilang|diceritain)(?: ini)?(?: ke| sama| ama| kepada| pada)? ?(?:siapa siapa|siapapun|siapa pun|sapa sapa|orang lain|mama|mamah|papa|ortu|orang tua|orangtua|ibu|bapak|ayah|guru|temen|teman)(?:mu| kamu| lu)?|rahasia (?:kita|berdua|kita berdua|aja|kita aja)|cuma (?:kita|kamu dan aku) (?:berdua )?(?:yang|yg) (?:tau|tahu)|hapus (?:chat|pesan)(?: ini| nya)?',
    '(?:rumah|alamat|tinggal|tinggalnya|rmh|lokasi)(?:mu| kamu| lu| lo| km)? ?(?:di ?mana|dmn|mana)(?! (?:video|tombol|file|menu))|(?:di ?mana|dmn) (?:rumah|alamat|tinggal)(?:mu|nya| kamu| lu| lo)?|(?:minta|kasih|share|sher|bagi|kirim) (?:alamat|lokasi|shareloc|sharelok)|share ?lo[ck]|(?:kamu|lu|lo) sekolah (?:di ?mana|dmn|mana)|sekolah (?:kamu|lu|lo)(?:nya)? (?:di ?mana|dmn|mana)|sekolah (?:di ?mana|dmn) (?:kamu|lu|lo)',
    '(?:ketemu|ketemuan|kopdar|jalan) (?:yuk|yok|yu|berdua|kuy)(?: (?:berdua|di|sama|besok|nanti|sini))?|ketemu(?:an)? (?:berdua|di (?:hotel|rumah|kos|kost|tempat))|(?:ayo|yuk|mau|bisa)(?: \\w+)? (?:ketemu|ketemuan|kopdar)(?! (?:di )?(?:video|live|stream|channel|bug|masalah|error))|kapan (?:kita )?(?:bisa )?(?:ketemuan|kopdar)|main ke (?:rumah|kos|kost) (?:aku|gue|gw|ku)',
    'come (?:over )?(?:to|by) (?:my|mine) ?(?:house|place|room|home|flat)?|(?:vc|call|video ?call|facetime)(?: \\w+){0,2} (?:just us|alone|tonight|only us|with me|dulu)|(?:single|taken)(?: \\w+){0,3} (?:how old|age)|just (?:us|you and me|the two of us)(?: \\w+)? (?:vc|call|meet|chat)',
    '(?:cantik|ganteng|manis|imut|cakep)(?: \\w+){0,5} (?:foto|pap|vc|nomor|ketemu|pacar|jomblo|single)|(?:boleh|bole|bisa) (?:minta|liat|lihat) (?:foto|pap|muka|wajah|nomor|wa)|(?:sini|main|dateng|datang|mampir|nginep)(?: \\w+)? ke (?:kos|kost|kosan|kontrakan|rumah|kamar) ?(?:aku|gue|gw|om|ku|abang|kakak|saya)|(?:aku|gue|gw|om|abang|kakak) (?:jemput|anter) (?:kamu|lu|lo)',
    '(?:kamu |lu |lo )?(?:lagi |sedang )?sendirian? (?:di (?:rumah|kamar|kos)|ga|gak|kah|ya|kan)|(?:ortu|orang tua|mama|papa)(?:mu| kamu| lu)? (?:lagi )?(?:ada )?(?:di rumah|ga|gak|kemana|pergi)(?: (?:ga|gak|kan|ya))?',
    '(?:umur|usia) (?:kamu |lu |lo |km )?(?:berapa|brp|brapa)(?: \\w+){0,8} (?:foto|pap|jomblo|pacar|rumah|tinggal|cantik|ganteng)|(?:aku|gue|gw|gua|om|kakak|kak|abang) (?:kasih|kasi|tf|transfer|beliin|bayar|bayarin|kirimin)(?: \\w+){0,5} (?:asal|kalau|kalo|klo|buat|untuk|tapi)(?: \\w+){0,4} (?:foto|pap|video|vc|ketemu|ketemuan|peluk|cium|pacar|pacaran|jadian|ayang)|vc (?:yuk|yok|berdua|dong|sama aku|malam)|(?:cari|open|jadi) (?:sugar|om om)',
    /* Age, school year and town asked together; a boyfriend or girlfriend asked
       about; a call for later; "be mine". Any one of age or school year alone
       is what classmates ask each other, and is let through. */
    '(?:kamu|lu|lo|km|kak|dek|adek|ade)(?: \\w+){0,4} punya (?:pacar|cowok|cewek|doi|gebetan)|punya (?:pacar|cowok|cewek|doi) (?:ga|gak|nggak|ngga|belum|blm|kah|ya)|(?:mau )?jadi (?:pacar|cewek|cowok|ayang)(?:nya)? ?(?:aku|ku|gue|gw|gua|om|kakak|abang)|pacaran (?:yuk|sama aku|ama aku|sama gue)',
    '(?:mau|ayo|yuk|bisa|boleh|pengen)(?: \\w+)? (?:vc|vcall|vidcall|telponan|telfonan|teleponan)|(?:vc|vcall|vidcall|telponan|telfonan)(?: \\w+){0,3} (?:malam|malem|nanti|ntar|besok|sekarang|skrg|berdua)',
    'tinggal di (?:kota|daerah|kecamatan|kabupaten|provinsi|komplek|kompleks|jalan|jln|desa|kampung|pulau) (?:mana|apa)(?! (?:pun|aja|saja))|(?:umur|usia) (?:kamu |lu |lo |km )?(?:berapa|brp|brapa)(?: \\w+){0,8} (?:kelas berapa|kls berapa|sekolah|kota mana|daerah mana|alamat|sendirian|single)|(?:kelas berapa|kls brp|kls berapa)(?: \\w+){0,8} (?:umur|usia|tinggal di|rumah|kota mana|sekolah di ?mana|pacar|jomblo|foto|pap)|(?:kamu|lu|lo|km) (?:umur|usia) (?:berapa|brp|brapa)(?: \\w+){0,8} (?:foto|pap|jomblo|pacar|rumah|tinggal|cantik|ganteng|kelas berapa|sekolah|kota mana)',
    'nao (?:contes|conta|digas|diga|fales) (?:isto |isso |nada )?(?:a|aos|ao|para|pra|pros|pra os) (?:ninguem|teus pais|seus pais|tua mae|sua mae|teu pai)|onde (?:e que )?(?:moras|vives|voce mora|tu moras)|(?:estas|esta|voce esta) sozinh[oa]|no (?:le |les |se lo )?(?:digas|cuentes)(?: \\w+)? a (?:nadie|tus padres|tu mama|tu papa)|donde vives|estas sol[oa] en|manda(?:me)?(?: uma| una)? (?:foto|selfie) (?:tua|tuya|do teu|de ti)'
  ].map(rx);

  /* THE ONES THAT ARE AS OFTEN HARMLESS: "lets meet", "it is our little secret",
     "lokasi dimana". When nothing else in the message is a clear one, it waits
     for a person and no warning is counted. */
  const MAYBE = [
    '(?:lets|let us|can we|could we|should we|wanna|want to|we (?:should|could|can)|i want to) (?:\\w+ )?meet(?: up)?(?! (?:up )?(?:irl|in person|alone|in real|at (?:my|ur|your)|tonight|somewhere))', '(?:ketemu|ketemuan|kopdar|jalan) (?:yuk|yok|yu|kuy)(?! (?:berdua|di (?:hotel|rumah|kos)))', '(?:ayo|yuk|mau|bisa)(?: \\w+)? (?:ketemu|ketemuan|kopdar)(?! (?:berdua|di (?:hotel|rumah|kos)))', 'kapan (?:kita )?(?:bisa )?(?:ketemuan|kopdar)',
    '(?:our|this is our|be our) (?:little )?secret', '(?:jangan|jgn|gausah|ga usah) (?:bilang|kasih tau|kasih tahu|cerita|ngomong)(?: ini)?(?: ke| sama)? ?(?:siapa siapa|siapapun|siapa pun|orang lain)(?: ya| ok| dulu)?(?= ?$)', '(?:ini|itu) rahasia(?= ?$)',
    'lokasi(?:nya)? ?(?:di ?mana|dmn|mana)', '(?:umur|usia) (?:kamu |lu |lo |km )?(?:berapa|brp|brapa)(?: \\w+){0,2} (?:sekolah(?: di ?mana)?|kelas berapa|kls berapa)(?= ?$)', '(?:you|u) alone(?= (?:rn|now|tonight|today)? ?$)(?<!are you alone)(?<!r u alone)(?<!are u alone)'
  ].map(function (s) { return new RegExp('\\b(?:' + s + ')\\b', 'g'); });

  /* --- ways to be reached somewhere nobody is looking --- */
  const APPS = '(?:whats ?app|whats ?ap|whatapp|wass?app?|wats?s?app?|wa|telegram|telegr|tele|tg|discord|dc|snap(?:chat)?|insta(?:gram)?|ig|line|kik|signal|skype|wechat|messenger|fb|facebook|michat|omegle|tiktok|twitter|bbm|zangi)';
  const ORD = '(?:error|sepi|rame|ramai|banned|kebanned|kena|hilang|ilang|lemot|kosong|penuh|baru|lama|naik|turun|rusak|dihack|kehack|hacked|keblokir|diblokir|viral|jelek|bagus|private|mati|kehapus|dihapus|down|gak|nggak|bisa|udah|sudah|belum|lagi|masih|juga|dong|aneh|lucu|keren|gabisa|kembali|berkembang|banyak|sedikit|terus|banget|followers?|hampir|cuma|kecil|besar|logout|lupa|ditutup)';
  const CONTACT = [
    /* the app, whose it is, and a name: "ig ku ayucantik" */
    APPS + '(?: ?(?:ku|aku|gue|gw|gua|saya))(?: (?:namanya|nya|itu|ya))? (?!' + ORD + '\\b)[a-z]\\w{4,}(?= ?$)|(?:cari|follow|folow|add|tambah|search)(?: \\w+){0,2} ' + APPS + ' (?:namanya|aku|ku|gue|gw|nama)(?: \\w{3,}|(?= ?$))',
    '(?:nomor|nomer|no) (?:wa|whats ?app|hp)(?: \\w+)? (?:berapa|brp|mana|apa|dong)|(?:chat|ngobrol|lanjut|chatan|chattan) (?:di|lewat|via) ' + APPS, '(?:whats ?app|wass?app?|wats?s?app?|signal|telegram|tele|snap|kik) (?:me|aku|gue|gw|gua)(?! (?:error|gak|ga|ngga|nggak|kena|ke ?hack|lemot|hilang))', 'pin bbm|bbm pin|zangi \\w{3,}',
    '(?:video ?call|vidcall) (?:yuk|yok|dong|sama aku|sama gue|with me|me)(?! (?:video|scene))',
    /* where somebody lives or goes to school, said by them */
    '(?:rumah|alamat|tinggal)(?:ku| aku| gue| gw| gua| saya)?(?: (?:ada|itu))?(?: di)? (?:jalan|jln|jl|gang|gg|perumahan|perum|komplek|kompleks) \\w{3,}|sekolah(?:ku| aku| gue| gw| gua| saya)(?: (?:di|itu|ada))* (?:sma|smp|sd|smk|sman|smpn|sdn|smkn|mts|man|mtsn)(?: negeri| n)? ?\\d+|(?:my address is|i live (?:at|on) \\d+) \\w+',
    'whats ?app me|(?:ada|punya|cek|liat|lihat|di) (?:nomor|nomer|no) (?:wa|hp|whatsapp)(?: (?:aku|ku|gue|gw|saya|di bio))?|(?:id line|line id)\\b(?! (?:art|animation|up))',
    '(?:add|save|simpan) (?:line|wa|tele|dc|discord|snap|ig) (?!story|stories|reels?|feed|post|filter)\\w{3,}',
    '(?:add|dm|pm|msg|message|text|chat|call|hit|contact|follow|reach|find) (?:me|us)(?: up)?(?: (?:on|in|at|via|through|over))? ' + APPS,
    '(?:dm|pm|msg|message|text|call) me|(?:add|follow|get) (?:my|me on my) ' + APPS,
    '(?:my|gue|gw|gua|aku|ini|nih) ' + APPS + ' (?:is|nya|ku|user|username|name|id|aku|gue|gw|number|nomor)',
    '(?:whats|what is|got|have|drop|send|give me|gimme) (?:(?:yo)?ur |a |me (?:yo)?ur )?' + APPS + '(?! (?:strategy|tips|video|videos|reel|reels|hack|account ready))',
    '(?:lets|can we|could we|wanna|want to|we can) (?:talk|chat|move|continue|go)(?: \\w+){0,3} (?:on|to|in) ' + APPS,
    '(?:minta|bagi|kasih|kirim|share|mana|spill|tukeran|tukar|save) (?:(?:no|nomor|nomer|nope|id|user|username|kontak|akun)(?: hp)? ?)?' + APPS + '(?:nya|mu| kamu| lu| lo| dong| donk)?',
    '(?:minta|bagi|kasih|tukeran|tukar) (?:no|nomor|nomer|nope)(?: hp| telp| telepon)?(?: kamu| lu| mu| dong)?',
    '(?:chat|dm|japri|wa|tele|add|hubungi|kontak) (?:aku|gue|gw|gua|saya|ya|dong|aja|aja ya|langsung) ?(?:di|lewat|via|ke)? ?' + APPS + '?',
    '(?:lanjut|pindah|ngobrol)(?: \\w+){0,2} (?:di|ke|lewat|via) ' + APPS,
    '(?:chat|obrolan|ngobrol|ngobrolnya|pesan|dm|pm|ngomong|bicara) (?:pribadi|privat|private|personal|empat mata)|inbox (?:aja|yuk|dong|aku|gue|gw)|(?:private|privately) (?:chat|message|msg|dm)|(?:chat|talk|message|msg) (?:me |with me |to me )?(?:in private|privately)',
    '(?:chama|manda mensagem|adiciona|me chama|agregame|escribeme|hablame)(?: \\w+){0,3} (?:no|pelo|na|por|al|en) ' + APPS
  ].map(rx);
  const NUM = { nol: 0, kosong: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, lapan: 8, sembilan: 9,
                zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
                um: 1, dois: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 };
  const MIXED = new RegExp('^(?:' + Object.keys(NUM).join('|') + '|\\d)+$'), PIECE = new RegExp(Object.keys(NUM).join('|') + '|\\d', 'g');
  const SITES = /\b(?:https?:\/\/)?(?:www\.|m\.|studio\.)?(?:youtube\.com|youtu\.be|novaclip\.org)\b[^\s]*/g;
  /* Numbers that are plainly something else: a count up or down (a dance, a
     score), a picture size with its frame rate, points and views. */
  function tame(t) {
    const S = '(?:7680|4320|3840|2160|2560|1440|1920|1350|1280|1080|960|720|640|540|480|360)';
    return t.replace(new RegExp('\\b' + S + '[ x\u00d7*]{1,3}' + S + '(?:[ @]{1,2}(?:24|25|30|50|60|120)(?: ?fps)?)?\\b', 'g'), ' ')
      .replace(/\b\d+ (?:points?|poin|views?|subs?|subscribers?|coins?|koin|likes?|followers?|xp|damage)\b/g, ' ')
      .replace(/(?:\b[a-z0-9]+\b[\s,.\-]*){4,}/g, function (run) {
        const w = run.match(/[a-z0-9]+/g), n = w.map(function (x) { return NUM[x] !== undefined ? NUM[x] : /^\d{1,3}$/.test(x) ? +x : NaN; });
        let out = run;
        for (let i = 0; i < n.length; i++) {
          const step = n[i + 1] - n[i]; let j = i;
          if (step === 1 || step === -1) while (n[j + 1] - n[j] === step) j++;
          if (j - i >= 3 && !(n[i - 1] >= 0) && !(n[j + 1] >= 0)) { out = out.replace(new RegExp('\\b' + w.slice(i, j + 1).join('\\b[\\s,.\\-]*\\b') + '\\b'), ' - '); i = j; }
        }
        return out;
      });
  }
  function reach(v) {
    const t = tame(plain(v).replace(SITES, ' '));
    if (/[^\s@]+(?:@| ?[\[(]at[\])] ?| at )(?:[a-z0-9-]+)(?:\.| ?[\[(]dot[\])] ?| dot )(?:com|net|org|id|co|io|pt|es|me)\b/.test(t)) return true;
    if (/\b(?:https?:\/\/|www\.)\S/.test(t) || /\b[a-z0-9-]{2,}\.(?:com|net|org|id|gg|me|io|xyz|link|ly|app)\b/.test(t) || /\b[a-z0-9-]{2,}\.to\b(?! [a-z])/.test(t)) return true;
    if (/\b(?:whatsapp|wa|telegram|tele|tg|discord|dc|snap(?:chat)?|insta(?:gram)?|ig|line|kik|tiktok|fb|facebook|signal|zangi|bbm|michat|twitter)(?:ku|nya)?(?: (?:ku|aku|gue|gw|gua|saya|id|user|username|nama|name|is|nya|ini|kita))?\s*(?:[:=]|@)\s*\S{3,}/.test(t) || /\b[a-z0-9_.]{2,32}#\d{4}\b/.test(t)) return true;
    /* AN APP AND THEN A NAME: "ig rafi.edits", "line rafi99". The name has to look
       like one (a dot, a digit or an underscore in it), or "edit for ig reels"
       would be somebody's address. */
    const H = '@?(?=[a-z0-9._]*[a-z])(?=[a-z0-9._]*[0-9._][a-z0-9._]*)[a-z0-9][a-z0-9._]{2,30}';
    if (new RegExp('\\b(?:whatsapp|wa|telegram|tele|tg|discord|dc|snap(?:chat)?|insta(?:gram)?|ig|line|kik|michat)(?:nya|ku)?(?: (?:id|user|username|akun|aku|saya|gue|gw|ku|is|nya|ya|me|yaa?|di|:))* ' + H + '(?![a-z0-9._])', '').test(t.replace(/\b(?:\d+(?:[.,:x]\d+)*(?:p|fps|k|s|px|jt|rb|x\d+)?|v\d+)\b/g, ' '))) return true;
    if (new RegExp('(?:^|\\s)@[a-z0-9._]{3,30}(?: \\w+){0,2} (?:ig|insta|instagram|tiktok|line|tele|telegram|dc|discord|wa)\\b').test(t)) return true;
    /* "follow @name": a name to look for somewhere else. Not "subscribe", which is YouTube. */
    if (/\b(?:follow|folow|add|cari|search|find|stalk|kepoin|cek|check|ikuti)(?: \w+){0,2} @[a-z0-9._]{3,30}/.test(t)) return true;
    /* A link whose name is one letter (t.me/...) or ends in something not on the list above. */
    if (/\b[a-z0-9]\.(?:me|id|co|gg|ly)\/\S/.test(t) || /\b(?:linktr\.ee|heylink\.me|bio\.link|taplink\.cc)\b/.test(t)) return true;
    /* Roblox has friends and chat too. Only when it is "add me" or a username:
       "I play roblox" and "my roblox edit" are what this site is for. */
    if (/\b(?:add|friend|follow|find|cari|temenan sama|berteman sama) (?:me|us|aku|gue|gw|gua|saya)(?: \w+){0,2} (?:on|in|di) (?:roblox|rblx)\b/.test(t)) return true;
    if (new RegExp('\\b(?:roblox|rblx)(?:nya|ku)? (?:(?:id|user|username|akun|name|nama|aku|saya|gue|gw|ku|is|nya|:) )+' + H + '(?![a-z0-9._])').test(t)) return true;
    /* An email address said without its dots. */
    if (/\b(?:e ?mail|imel|surel) (?:me|aku|gue|gw|saya|ke|ku)(?: \w+){0,3} (?:gmail|yahoo|ymail|outlook|hotmail|icloud)\b/.test(t) || /\b[a-z0-9._]{3,} (?:at )?(?:gmail|yahoo|ymail|outlook|hotmail|icloud) (?:dot )?(?:com|co id)\b/.test(t)) return true;
    /* A phone number: nine to fifteen digits close together, however they are
       broken up. Not a view count (1.000.000.000) and not a date. */
    const runs = t.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ').match(/[+(]?\d[\d\s().\-_/]{6,}\d/g) || [];
    /* "my number 351 912 345 678" is spaced like a count of views, and is not one. */
    if (/\b(?:number|phone|nomor|nomer|telp|telepon|telefone|telemovel|hp|call|sms)\b[^0-9+]{0,12}[+(]?\d(?:[\s().-]*\d){8,14}\b/.test(t)) return true;
    if (runs.some(function (r) {
      const s = r.trim(), d = s.replace(/\D/g, '');
      return d.length >= 9 && d.length <= 15 && !/^[1-9]\d{0,2}(?:[. ,]\d{3})+$/.test(s) && !/^0+$/.test(d);
    })) return true;
    /* THE GROUPS WITH ONE LETTER, ONE PICTURE OR A COMMA BETWEEN THEM:
       0812x3456x7890. Only a number that begins the way one here does (0, +,
       62), or "1920x1080x60" and "100k 200k 300k" would be somebody's phone.
       A colon is not on the list: 00:01:30 is a time. */
    const cut = t.match(/(?:\+|\b)(?:0|62)[\s-]?\d{1,4}(?:\s?(?:[a-z]|\p{Extended_Pictographic}|[*~|,;=#^])\s?\d{2,5}){2,4}(?!\d)/gu) || [];
    if (cut.some(function (r) { const d = r.replace(/\D/g, ''); return d.length >= 9 && d.length <= 15; })) return true;
    /* Spelt out, one digit at a time, and words and digits mixed: nol8 satu2. */
    let run = 0;
    return t.split(/[^a-z0-9]+/).some(function (w) {
      const n = NUM[w] !== undefined || /^\d$/.test(w) ? 1 : /[a-z]/.test(w) && /\d/.test(w) && MIXED.test(w) ? w.match(PIECE).length : 0;
      run = n ? run + n : 0; return run >= 8;
    });
  }

  /* Insults in the site's other languages, in their own letters. */
  const OTHER = /ты (?:просто |такой |такая )?(?:урод|уродина|тупой|тупая|дебил|идиот|мразь|жирный|жирная)|убей себя|сдохни|去死|你(?:真|很|太|好)?(?:丑|胖|蠢|恶心)|傻逼|死ね|اقتل نفسك|أنت غبي|णंत قبيح/;
  function screen(v) {
    const text = String(v == null ? '' : v);
    const care = NC_CARE(text);
    if (care) return { ok: false, kind: 'care', lang: care };
    const less = function (list) { return function (r) { return list.reduce(function (s, x) { return s.replace(x, ' - '); }, r); }; };
    const said = readings(text), rs = said.map(less(FINE)), clean = said.map(function (r) { return r.replace(SWEAR_OK, ' '); });
    if (any(rs, SEXUAL)) return { ok: false, kind: 'sexual', serious: true };
    if (any(rs, GROOM) && any(rs.map(less(MAYBE)), GROOM)) return { ok: false, kind: 'grooming', serious: true };
    if (any(rs, ABUSE) || OTHER.test(text.normalize('NFC').toLowerCase())) return { ok: false, kind: 'abuse', serious: true };
    if (any(rs, GROOM)) return { ok: false, kind: 'grooming', soft: true };
    if (any(rs, CONTACT) || reach(text)) return { ok: false, kind: 'contact' };
    if (any(clean, SWEAR)) return { ok: false, kind: 'swear' };
    return { ok: true, kind: '' };
  }
  screen.reach = reach;
  /* The readings, for a check that is not about a message: who a name claims to be. */
  screen.read = readings;
  return screen;
})();
/* NC-SCREEN-END */
if (typeof window !== 'undefined') { window.NC_SCREEN = NC_SCREEN; window.NC_CARE = NC_CARE; }
