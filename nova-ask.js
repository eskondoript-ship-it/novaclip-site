/* NOVA ASK — one question, once, and it takes you where you said.
 * ===============================================================
 * This replaces two things that were both removed: the n8n chat widget that
 * floated on every page, and the Nova voice pill pinned to the top of every
 * page. Between them a reader arrived at NovaClip and was offered two
 * assistants they had not asked for, neither of which knew where anything was.
 *
 * WHAT THIS DOES INSTEAD
 *
 * Three seconds after somebody arrives, once per visit, a card appears in the
 * top right and asks what they want to do today. They TYPE it. It reads the
 * answer and goes there.
 *
 * AND THERE IS A BUTTON FOR IT
 *
 * "Ask Nova", at the right-hand end of the top bar, built by nova.js and
 * calling open() here. The three-second card is one moment, and somebody who
 * was reading something else when it arrived had no way back to it — which
 * made the one assistant on the site available only by luck. The button is
 * the way back, on every page, at any time.
 *
 * ONCE PER VISIT MEANS ONCE PER ARRIVAL, NOT ONCE PER PAGE
 *
 * sessionStorage is exactly that lifetime: a new tab, or coming back after
 * closing the site, asks again; walking from Home to the Editor does not. A
 * card that reopened on every navigation would be the n8n widget with extra
 * steps, and the button covers every case in between.
 *
 * WHY TYPED AND NOT SPOKEN
 *
 * Asked for directly, and right: a microphone permission prompt three seconds
 * into a first visit is the fastest way to make somebody leave, half this
 * audience is using a shared or school machine where speaking to it is not an
 * option, and a typed box works with no permission, in silence, on a bus.
 *
 * HOW IT DECIDES WHERE TO GO
 *
 * Local first. "i wanna edit" is matched against a table of destinations in
 * this file — no network, no key, no wait, and the same answer every time.
 * Only if nothing matches does it ask the AI to choose from the SAME list, and
 * the AI is given the list rather than being asked to invent a URL, because a
 * model inventing a page name sends somebody to a 404.
 *
 * AND IF IT CANNOT, IT SAYS SO
 *
 * The one rule that matters. If nothing matches and the AI is unreachable or
 * unsure, it says it does not know how to do that and leaves the person where
 * they are. It never guesses a page to look useful, and it never silently does
 * nothing.
 */
(function () {
  'use strict';
  if (window.NC_ASK) return;
  if (window.top !== window.self) return;   /* iframes: the host asks */

  /* Once per visit, not once per page: navigating inside the site is not
     arriving at it. sessionStorage is exactly the right lifetime. */
  var SEEN = 'nc_ask_seen';
  var DELAY = 3000;

  /* Pages a first-time visitor should not be interrupted on: the parent's own
     pages, the policies, and the ones that are already a conversation.

     The editor joined them. It is a tool, not a page to be read: the card is
     340px wide and opens three seconds in over the preview, the tool panel
     and the top of the timeline, and on a phone that is most of the screen
     covered while somebody is in the middle of a cut. The button in the
     header still opens it, which is the version somebody asked for. */
  /* And start.html: that page IS the answer to "what would you like to do",
     laid out in full, and on a phone the card covered its first screen. */
  var SKIP = /(^|\/)(parent|shield|report|privacy|terms|offline|pay-return|editor|start)\.html$/i;

  /* ---------------------------------------------------------------------
     WHERE IT CAN TAKE YOU
     Every destination is a real page in this repo. `when` is matched against
     what was typed, lowercased. Order matters: the first match wins, so the
     specific patterns come before the general ones. */

  /* The words of somebody who is making something. "Make a creepy video" is not a
     cry for help, and "main character edit" is not a wish to play a game. */
  var MAKING = /\b(videos?|vlog|clips?|klip|montage|edit(s|ing|or)?|ngedit|mengedit|film|konten|make|making|bikin|membuat)\b/;
  /* Somebody is doing something to them, whatever else is in the sentence: asking
     for pictures or an address, wanting to meet, threatening, spreading a photo. */
  var WHO = '\\b(some(one|body)|strangers?|he|she|they|guy|man|boy|girl|adult|person|people|friend|ex|orang|dia|mereka|cowok|cewek|om|kenalan|teman|ada yang|alguem|alguien|um homem|un hombre)\\b';
  var HURT = {
    test: function (t) {
      /* "I want to make a video about bullying" is a topic. It is about them when
         there is a "me" that is not the one doing the making. */
      var topic = MAKING.test(t) && /\b(about|tentang|soal|anti|sobre)\b/.test(t) && !/\b(me|to my|ke aku|sama aku|fake)\b/.test(t);
      if (/\b(nudes?|bugil|telanjang)\b/.test(t)) return true;
      if (!topic && /\b(bull(y|ied|ying|ies)|harass\w*|threat\w*|blackmail\w*|groom(ed|ing|er)|abus(e|ed|ive)|dibully|bully\w*|dirundung|perundungan|diancam|m?eng?ancam\w*|ngancam\w*|ancam\w*|diperas|dilecehkan|pelecehan|ameac\w*|assedi\w*|acos\w*|amenaz\w*)\b/.test(t)) return true;
      if (!new RegExp(WHO).test(t)) return false;
      return new RegExp(WHO + '.*\\b(ask(s|ed|ing)?|want(s|ed)?|send|sent|minta\\w*|(me)?nyuruh|suruh|disuruh|maksa|paksa|pede|pediu|pide|pidio)\\b.*\\b(pic(ture)?s?|photos?|selfies?|foto\\w*|pap|vcs|address|alamat\\w*|phone number|password|nomor\\w*)\\b').test(t) && !/\b(edit\w*|crop|thumbnail|filter|resize|print)\b/.test(t) ||
        /\b(adult|stranger|strangers|man|orang asing|orang dewasa|om|cowok)\b.*\b(messag(e|es|ed|ing)|text(s|ed|ing)?|dm(s|ed|ing)?|chat\w*|nge(chat|dm)|contact\w*|follow(s|ed|ing)?)\b.*\b(me|aku|gue|gw|saya)\b/.test(t) ||
        /\b(wants?|asks?|asked|asking|ngajak|ajak|mengajak|quer|quiere)\b.*\b(meet( up)?( with)? me|to meet|ketemu\w*|bertemu|encontrar\w*)\b/.test(t) && !/\b(i want|aku mau|aku pengen|friends? .*(event|party))\b/.test(t) ||
        /\b(post(s|ed|ing)?|shar(es|ed|ing)|leak(s|ed|ing)?|spread(s|ing)?|mak(es|ing)|made|nyebar\w*|menyebar\w*|sebar\w*|disebar\w*)\b.*\b(fake|of me|(foto|video|pap) ?(aku|ku|gue|gw|saya)|(foto|video)ku)\b/.test(t);
    }
  };
  function named(names) { return new RegExp('^\\W*(?:open |go to |the |my |buka )*(?:' + names + ')\\W*$'); }
  var GO = [
    /* FIRST, BECAUSE NOTHING ELSE ON THIS LIST MATTERS MORE. "Somebody is
       bullying me on youtube" used to open the page for posting to YouTube. */
    { id: 'unsafe',   page: 'report.html?about=unsafe', say: 'Opening the report page. A person reads these.',
      first: HURT,
      when: /\b(creep(y|s)?|stalk\w*|unsafe|scared|report|hate comments?|mean to me|being mean|laporkan|lapor|takut|melapor|denunciar)\b/, unless: MAKING },
    { id: 'bug',      page: 'report.html?about=bug', say: 'Opening the report page.',
      when: /\b(broken|bug|does ?n.?t work|not working|won.?t (load|open|work|export)|crash\w*|error|rusak|ga bisa|gak bisa|tidak bisa|nao funciona|no funciona)\b/,
      /* "Gak bisa potong video": not a fault, somebody who does not know how. */
      unless: /\b(ga|gak|nggak|tidak) bisa (di)?(potong|motong|edit|ngedit|mengedit|gabung|bikin|buat|main|masuk|login)\w*/ },
    /* PAGES BY THEIR OWN NAMES, before the broad words further down: "Audio
       editor" has "editor" in it, and "study timer" has "study". A name that is
       also an ordinary word counts only when it is all somebody typed. */
    { id: 'startpage', page: 'start.html',    say: 'Opening Start here.',
      when: named('start here|mulai di sini') },
    { id: 'clipper',  page: 'trends.html#/clipper', say: 'Opening the AI Clipper.',
      when: /\b(ai clipper|clipper ai|clipper)\b/ },
    { id: 'aieditor', page: 'trends.html#/ai-editor', say: 'Opening the AI Editor.',
      when: named('ai editor|editor ai') },
    { id: 'audio',    page: 'trends.html#/audio', say: 'Opening the Audio editor.',
      when: /\b(audio editor|editor audio|edit (my |the )?(audio|sound|voice)|edit (suara|audio))\b/ },
    { id: 'posting',  page: 'trends.html#/post', say: 'Opening Post everywhere.',
      when: /\b(post(ing)? (it )?every ?where|post (it )?to all|posting ke semua)\b/ },
    { id: 'posted',   page: 'trends.html#/posted', say: 'Opening what you posted.',
      when: /\b(what (you|i)( have|.ve)? posted|yang sudah (kamu|aku) unggah)\b/ },
    { id: 'planner',  page: 'trends.html#/ideas', say: 'Opening Video Planner.',
      when: named('(the )?video planner|perencana video|video ideas|ide video|plan (a|my) video') },
    { id: 'scripts',  page: 'trends.html#/scripts', say: 'Opening Scripts.', when: named('scripts|naskah') },
    { id: 'thumbs',   page: 'trends.html#/thumbnails', say: 'Opening Thumbnails.', when: named('thumbnails?') },
    { id: 'academy',  page: 'academy.html',   say: 'Opening the Academy.',
      when: /\b(academy|akademi|lessons?|pelajaran|kursus)\b/ },
    { id: 'coder',    page: 'coder.html',     say: 'Opening the Coder.',
      when: /\b(coder|coding|websites?|web ?pages?|html|koding|ngoding|(bikin|buat) (web|situs)\w*)\b/ },
    { id: 'study',    page: 'study.html',     say: 'Opening the Study Lounge.',
      when: /\b((study|focus) (timer|lounge|room)|pomodoro|timer (belajar|fokus)|ruang belajar)\b/ },
    { id: 'gift',     page: 'gift.html',      say: 'Opening NovaGift.',
      when: /\b(gifts?|novagift|kado|hadiah)\b/, unless: MAKING },
    { id: 'verify',   page: 'verify.html',    say: 'Opening Check a certificate.',
      when: /\b(check|verify|cek|periksa)\b.*\b(certificate|sertifikat)\b/ },
    { id: 'progress', page: 'progress.html',  say: 'Opening your Progress.',
      when: /\b(progress|progres|streaks?|badges?|achievements?|lencana)\b/, unless: MAKING },
    { id: 'tools',    page: 'tools.html',     say: 'Opening the Tools.',
      when: new RegExp(named('tools?|alat|alat-alat').source + '|\\b(calculator|kalkulator|converter|konverter|qr code)\\b') },
    { id: 'make',     page: 'trends.html', say: 'Opening Studio.',
      when: /^\W*(open |go to |the |buka )*studio\W*$/ },
    { id: 'studio',   page: 'analytics.html', say: 'Opening your channel analytics.',
      when: /\b(studio|analytics|stats|how did.*do|views|score my|channel|statistik|penonton|estatisticas|canal)\b/ },
    /* Before the plain Editor, not after it. First match wins, and "edit" on
       its own belongs to the Editor — so "ai edit this" was opening the manual
       timeline, which is the one thing the person had just said they did not
       want to do. Nothing here matches a bare "edit". */
    { id: 'aiedit',   page: 'publish.html',   say: 'Opening the AI Editor — it plans the edit and applies it.',
      when: /\b(ai edit|plan (my |the )?edit|edit for me|do it for me|auto edit|publish|post( it)?|upload|tiktok|youtube|shorts|reels|thumbnail|title|tags?|hashtags?|description|posting|judul|deskripsi|siap (di)?posting|editkan|publicar|titulo)\b/ },
    { id: 'photo',    page: 'photo.html',     say: 'Opening the Photo editor.',
      when: /\b(photo|image|picture|crop|filter a photo|fotos?|gambar|poto|imagem|imagen|photos|images|pictures)\b/ },
    { id: 'trends',   page: 'trends.html',    say: 'Opening Trend Spotter.',
      when: /\b(trend|trending|what.s hot|research|niche|ideas?|trends|niches|viral|tren|sedang tren|cari ide|ide|ideias?|tendencias?)\b/ },
    { id: 'hype',     page: 'hype.html',      say: 'Opening Hype Lab.',
      when: /\b(hype|boring bit|attention|retention|flat seconds|slow (bit|part)s?|boring|bosan|membosankan|parte lenta|bagian lambat)\b/ },
    { id: 'games',    page: 'game.html',      say: 'Opening Games.',
      when: /\b(game|games|play|bored|fun|reaction|typing|flap|target|aim|main(?! (?:page|menu))|mainin|permainan|balapan ketik|jogar|jogos?|jugar|juegos?)\b/, unless: MAKING },
    { id: 'socials',  page: 'socials.html',   say: 'Opening Socials.',
      when: /\b(social|socials|media sosial|friends|community|feed|club|teenverse|teman|komunitas|amigos|comunidade|clubs)\b/ },
    { id: 'history',  page: 'history.html',   say: 'Opening your History.',
      when: /\b(history|what did i ask|my questions|past chats|riwayat|historico)\b/ },
    { id: 'category', page: 'categories.html',say: 'Opening Categories.',
      when: /\b(change my category|what i make|my niche|category|categories|kategori|categorias?)\b/ },
    { id: 'pricing',  page: 'pricing.html',   say: 'Opening Pricing.',
      when: /\b(pay|certificate|upgrade|pro\b|pricing|prices?|costs?|plans?|payments?|refund|cancel( my)? (plan|subscription)|harga|berapa|bayar|langganan|langgananku|paket|preco|precos|precios?|subscription|subscribe)\b/ },
    { id: 'profile',  page: 'profile.html',   say: 'Opening your Profile.',
      when: /\b(profile|account|my name|avatar|sign in|log in|login|signin|sign up|akun|masuk|daftar|profil|conta|perfil|cuenta|password|username)\b/ },
    { id: 'family',   page: 'parent.html',    say: 'Opening the Family Dashboard.',
      when: /\b(parents?|parental|family|shield|block(ing)?|safe(ty)?|controls?|screen time|parents?|orang tua|keluarga|ortu|mama|papa|pais|padres)\b/, unless: MAKING },
    /* Late, for the same reason: "edit a photo" and "an idea for a video" both
       have its words in them and neither is about the timeline. */
    { id: 'editor',   page: 'editor.html',    say: 'Opening the Editor.',
      when: /\b(editor|cut|trim|timeline|video edit|make a video|montage|edit(ing|ed)?|mengedit|ngedit|potong|gabung|video|editar|montar|cortar|monter|schneiden)\b/ },
    /* Last but one, because it is the broadest rule here and first-match wins.
       Higher up, its bare "ask" swallowed "what did i ask before" — a question
       about your own history, answered by opening a tutor instead. "ask" alone
       is also the wrong signal in a box whose entire purpose is being asked
       something, so it only counts when it is the tutor being asked. */
    { id: 'ai',       page: 'ai.html',        say: 'Opening NovaClip AI.',
      when: /\b(ai|tutor|coach|homework|help me write|script|seo|ask (nova|the ai|a question)|belajar|tugas|naskah|skrip|bantu aku menulis|roteiro|estudar|study|tanya ai|quiz)\b/ },
    { id: 'home',     page: 'index.html',     say: 'Back to the start.',
      when: /\b(home|start|beginning|main page|beranda|awal|inicio)\b/ }
  ];

  function match(text) {
    /* Accents off: "título" and "titulo" are the same request. */
    var t = String(text || '').toLowerCase();
    try { t = t.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) {}
    for (var i = 0; i < GO.length; i++) if (GO[i].first && GO[i].first.test(t)) return GO[i];
    for (var j = 0; j < GO.length; j++) if (GO[j].when.test(t) && !(GO[j].unless && GO[j].unless.test(t))) return GO[j];
    return null;
  }

  /* --------------------------------------------------------------------- */
  var el = null, input = null, said = null, busy = false;
  var asked = 0;   // the question being waited for; closing the card calls it off

  function css() {
    if (document.getElementById('nca-css')) return;
    var s = document.createElement('style');
    s.id = 'nca-css';
    s.textContent = [
      /* Top right, under the theme bar — the spot the old assistants fought
         over, now used by the one thing that asks a question. */
      '.nca{position:fixed;right:18px;top:74px;z-index:99950;width:340px;',
        'max-width:calc(100vw - 28px);border-radius:18px;padding:16px 17px 15px;',
        /* --nc-bg2, not --nc-card2. Both themes define --nc-card2 as a 6%
           overlay — it is meant to lift a panel off the page behind it, not to
           BE a surface. This card floats over whatever the page happens to be
           showing, so at 6% the hero heading read straight through it and the
           text sat on top of the text underneath. --nc-bg2 is the one opaque
           surface token the palette has in both themes (#FFFFFF and #0C1220).
           Measured on a phone, which is where it was worst. */
        'background:var(--nc-bg2,#0C1220);color:var(--nc-text,#EAF2FF);',
        'border:1px solid var(--nc-line2,rgba(124,92,255,.45));',
        'box-shadow:0 20px 60px -18px rgba(0,0,0,.65);',
        'font:14px/1.5 "Segoe UI",system-ui,sans-serif;',
        'opacity:0;transform:translateY(-8px) scale(.98);',
        'transition:opacity .28s ease,transform .32s cubic-bezier(.2,.9,.3,1.1)}',
      '.nca.on{opacity:1;transform:none}',
      '.nca.nca-up{z-index:99995}',
      /* Out of the way while a menu is open — see watchMenus(). Not display:none:
         it keeps the same transition the card opens with, so it slides out and
         back rather than blinking, and it is still the same element when the
         menu closes. */
      '.nca.nca-hid{opacity:0;transform:translateY(-8px) scale(.98);pointer-events:none}',
      '@media (max-width:760px){.nca{right:10px;left:10px;width:auto;top:66px}}',
      '.nca-top{display:flex;align-items:center;gap:10px;margin-bottom:10px}',
      '.nca-top .ncm{flex:0 0 auto}',
      '.nca-h{font-size:14.5px;font-weight:700;line-height:1.3}',
      '.nca-h small{display:block;font-weight:400;font-size:12px;',
        'color:var(--nc-dim,#8b93a7);margin-top:2px}',
      '.nca-x{margin-left:auto;min-width:40px;min-height:40px;background:none;border:0;cursor:pointer;font-size:19px;',
        'line-height:1;color:var(--nc-dim,#8b93a7);padding:0 2px;flex:0 0 auto}',
      '.nca-x:hover{color:var(--nc-text,#EAF2FF)}',
      '.nca-row{display:flex;gap:8px}',
      '.nca input{flex:1;min-width:0;padding:11px 13px;border-radius:12px;font:inherit;font-size:13.5px;',
        /* A black wash is a dark-theme assumption. On the light theme it put
           near-black text on a dark grey box. --nc-card is the palette's own
           inset, and it inverts with the theme the way this needs to. */
        'background:var(--nc-card,rgba(0,0,0,.30));color:var(--nc-text,#EAF2FF);',
        'border:1px solid var(--nc-line,rgba(255,255,255,.16))}',
      '.nca input:focus{outline:none;border-color:var(--nc-cyan,#00E5FF)}',
      /* width, margin and min-height are named because profile.html has its own .go{width:100%;margin-top:18px;
         min-height:48px}: the button came out 296px wide and left the text box 28px */
      '.nca button.go{flex:0 0 auto;width:auto;margin:0;min-height:0;padding:11px 15px;border-radius:12px;border:0;cursor:pointer;',
        'font:inherit;font-size:13px;font-weight:700;color:#04121a;',
        'background:linear-gradient(110deg,var(--nc-violet,#7C5CFF),var(--nc-cyan,#00E5FF) 55%,var(--nc-pink,#FF2E97))}',
      '.nca button.go[disabled]{opacity:.55;cursor:default}',
      '.nca-said{margin-top:9px;font-size:12.5px;line-height:1.5;color:var(--nc-dim,#8b93a7);min-height:17px}',
      /* #FFB0C0 was picked against a dark card and vanished on a light one.
         A red that carries on both, stated once. */
      '.nca-said.no{color:#D93052}',
      '@media (prefers-color-scheme:dark){.nca-said.no{color:#FFB0C0}}',
      'html[data-theme=dark] .nca-said.no{color:#FFB0C0}',
      'html[data-theme=light] .nca-said.no{color:#D93052}',
      '.nca-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}',
      '.nca-chips button{padding:6px 11px;border-radius:99px;cursor:pointer;font:inherit;font-size:12px;',
        /* Same reason as the box above: a white wash is invisible on a white
           page, so the chips had no edge at all in the light theme. */
        'background:var(--nc-card,rgba(255,255,255,.06));color:var(--nc-text,#EAF2FF);',
        'border:1px solid var(--nc-line,rgba(255,255,255,.14))}',
      '.nca-chips button:hover{border-color:var(--nc-cyan,#00E5FF)}',
      '@media (prefers-reduced-motion:reduce){.nca{transition:opacity .2s}}'
    ].join('');
    document.head.appendChild(s);
  }

  function close() {
    asked++; busy = false;
    if (!el) return;
    el.classList.remove('on');
    var g = el;
    setTimeout(function () { if (g && g.parentNode) g.remove(); }, 320);
    el = null;
    if (watch) { clearInterval(watch); watch = null; }
  }

  /* AND IF A MENU OPENS UNDER AN ALREADY-OPEN CARD.
     Holding it back until the menu closes covers the common case; this covers
     the other order. The card is fixed at z-index 99950 and the drawer is at
     45, so a card that was already on screen when the burger is pressed stays
     on top of it — same covered menu, arrived at from the other direction.
     It steps aside rather than closing, because the reader did not dismiss it
     and it should still be there when they come back out of the menu.

     Polled, not observed. It runs only while the card is on screen, which is
     a few seconds of a visit, and a MutationObserver watching the whole
     document for a drawer that may be created by React at any depth is a lot
     more machinery for the same answer. */
  var watch = null;
  function watchMenus() {
    if (watch) clearInterval(watch);
    watch = setInterval(function () {
      if (!el) { clearInterval(watch); watch = null; return; }
      el.classList.toggle('nca-hid', menuOpen());
    }, 400);
  }

  function say(msg, bad) {
    if (!said) return;
    said.textContent = msg;
    said.className = 'nca-said' + (bad ? ' no' : '');
  }

  function go(dest) {
    say(dest.say);
    setTimeout(function () { location.href = dest.page; }, 420);
  }

  /* The AI is only reached when the local table has already failed, and it is
     asked to CHOOSE from that table rather than to answer freely — the reply is
     one id or the word "no". A model that cannot be wrong about the URL cannot
     send anybody to a page that does not exist. */
  function free() { busy = false; var b = document.getElementById('ncaGo'); if (b) b.disabled = false; }
  function askAI(text) {
    var mine = ++asked;
    if (typeof window.ncAsk !== 'function') {
      free();
      say('I do not know how to do that one, and the AI is not loaded to ask. Try the rail on the left.', true);
      return;
    }
    say('Thinking…');
    var ids = GO.map(function (g) { return g.id; }).join(', ');
    var note = (typeof window.ncCategoryNote === 'function') ? window.ncCategoryNote() : '';
    var prompt =
      'A teenager on the NovaClip site typed: "' + String(text).slice(0, 200) + '"\n' +
      (note ? note.trim() + '\n' : '') +
      'Which ONE of these pages should they be taken to?\n' + ids + '\n' +
      'Answer with the single id and nothing else. If none of them genuinely fits ' +
      'what they asked for, answer exactly: no';
    /* Inside a promise, so that a failure of any kind gives the box back. */
    Promise.resolve().then(function () { return window.ncAsk(prompt, { maxTokens: 12, temperature: 0 }); }).catch(function () { return null; }).then(function (r) {
      /* The card was closed while this was on its way: whoever closed it is
         doing something else now, and must not be taken away from it. */
      if (mine !== asked || !el) return;
      free();
      if (r && r.care) { say(r.err); return; }
      if (!r || r.err) {
        say('I could not reach the AI to work that one out. The rail on the left has everything.', true);
        return;
      }
      var id = String(r.text || '').toLowerCase().replace(/[^a-z]/g, '');
      var hit = null;
      for (var i = 0; i < GO.length; i++) if (GO[i].id === id) hit = GO[i];
      if (!hit) {
        say('I cannot do that one. I can open a page for you — try "edit", "trends", "games" or "pricing".', true);
        return;
      }
      go(hit);
    });
  }

  /* SOMEBODY WHO IS NOT ALL RIGHT GETS PEOPLE, NOT A PAGE.
     "I want to die" was sent to a model that was asked to pick a page for it.
     The words are the ones the community filter already knows; the sentence is
     the same one the server says, less the part about posting. */
  var CARE = {
    en: 'That sounds really hard, and it matters that you said it. Please tell an adult you trust today: a parent, a relative, a teacher or a school counsellor. If you are in danger right now, call your local emergency number. Free helplines for every country are at findahelpline.com. In Indonesia call 119 and choose extension 8. In Portugal call 1411, day or night.',
    id: 'Itu pasti berat sekali, dan penting bahwa kamu mengatakannya. Tolong ceritakan hari ini juga kepada orang dewasa yang kamu percaya: orang tua, saudara, guru, atau guru BK. Di Indonesia, telepon 119 lalu pilih ekstensi 8 (Healing119, gratis). Kalau kamu sedang dalam bahaya, telepon 119 atau 112. Layanan gratis di negara lain ada di findahelpline.com.',
    pt: 'Isso parece mesmo muito difícil, e ainda bem que o disseste. Fala hoje com um adulto em quem confies: pai, mãe, um familiar, um professor ou o psicólogo da escola. Em Portugal liga 1411, grátis, de dia ou de noite. Se estás em perigo agora, liga 112. Para outros países vê findahelpline.com.',
    es: 'Eso suena muy duro, y es importante que lo hayas dicho. Habla hoy con un adulto de confianza: tu familia, un profesor o el orientador del colegio. Si estás en peligro ahora, llama al número de emergencias de tu país. En findahelpline.com hay líneas gratuitas de cada país.'
  };
  function care(text) {
    var k = null;
    try { k = window.NC_SCREEN ? window.NC_SCREEN(text) : null; } catch (e) {}
    if (k) return k.kind === 'care' ? (k.lang || 'en') : '';
    /* The filter has not arrived: the plainest ways of saying it. */
    var m = /\b(suicid\w*|kill(ing)? my ?self|want to die|wanna die|end my life|hurt(ing)? my ?self)\b|\b(bunuh diri|(pengen|ingin|mau) mati)\b|\b(quero morrer|matar-?me)\b|\b(quiero morir|matarme)\b/i.exec(text);
    return m ? (m[1] ? 'en' : m[4] ? 'id' : m[6] ? 'pt' : 'es') : '';
  }

  function inEditor() { return /(^|\/)editor\.html$/i.test(location.pathname) && !!window.__ncStore; }
  /* what was typed -> the label on the editor's own button. Specific first. */
  var TOOLS = [
    [/\b(captions?|subtitles?|subtitel|teks otomatis|legendas?)\b/, 'Captions'],
    [/\b(voice ?changer|change (my |the )?voice|ubah suara|ganti suara)\b/, 'Voice changer'],
    [/\b(sound effects?|sfx|efek suara)\b/, 'SFX'],
    [/\b(transitions?|transisi)\b/, 'Transitions'],
    [/\b(export|download|save (my |the |this )?(video|clip)|ekspor|unduh|simpan video)\b/, 'Export'],
    [/\b(record|rekam|webcam|camera|kamera)\b/, 'Record yourself'],
    [/\b(stock|footage|b-?roll)\b/, 'Footage'],
    [/\b(memes?)\b/, 'Memes'],
    [/\b(emojis?)\b/, 'Emojis'],
    [/\b(stickers?|stiker)\b/, 'Stickers'],
    [/\b(3d|three d)\b/, '3D'],
    [/\b(cinema|cinematic|sinematik)\b/, 'Cinema'],
    [/\b(looks?|colou?r grad\w*|luts?)\b/, 'Looks'],
    [/\b(director|sutradara)\b/, 'Director'],
    [/\b(mini window|picture in picture|pip)\b/, 'Mini window'],
    [/\b(moves?|zoom|shake|gerakan)\b/, 'Moves'],
    [/\b(effects?|filters?|efek|filter)\b/, 'Effects'],
    [/\b(music|songs?|audio|sound|musik|lagu|suara)\b/, 'Audio'],
    [/\b(photos?|pictures?|images?|foto|gambar)\b/, 'Photos'],
    [/\b(text|titles?|words?|teks|judul|tulisan)\b/, 'Text'],
    [/\b(split|cut|trim|potong|memotong)\b/, 'Split'],
    [/\b(upload|import|add (a |my |the )?(video|clip|file)s?|unggah|media)\b/, 'Media'],
    [/\b(all tools|tools|semua alat|alat)\b/, 'All tools']
  ];
  function editorTool(text) {
    var t = String(text || '').toLowerCase();
    for (var i = 0; i < TOOLS.length; i++) if (TOOLS[i][0].test(t)) return TOOLS[i][1];
    return null;
  }
  function useTool(label) {
    var want = label.toLowerCase(), found = null;
    var all = document.querySelectorAll('button,[role="tab"]');
    for (var i = 0; i < all.length && !found; i++) {
      var b = all[i];
      if (el && el.contains(b)) continue;
      if (!b.offsetParent) continue;
      var name = (b.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (name === want || (b.getAttribute('aria-label') || '').toLowerCase() === want || (want === 'split' && /^split\b/.test((b.getAttribute('title') || '').toLowerCase()))) found = b;
    }
    if (!found) { say('I could not find ' + label + ' on this screen. Try All tools at the top.', true); return; }
    if (label === 'Split') {
      var st = window.__ncStore.getState();
      if (!st.selectedClipId) { say('Click a clip on the timeline first, then press Split to cut it where the line is.'); return; }
    }
    try { found.click(); } catch (e) {}
    say('Opened ' + label + '.');
    setTimeout(close, 900);
  }

  function submit() {
    if (busy || !input) return;
    var text = input.value.trim();
    if (!text) { say('Type what you want to do — "I want to edit a video", say.'); return; }
    var c = care(text);
    if (c && window.ncCareShow) { window.ncCareShow(c, CARE[c] || CARE.en); return; }
    var hit = match(text);
    /* IN THE EDITOR, "ADD CAPTIONS" MEANS HERE.
       Reported twice as "Ask Nova isn't working". It was doing what the table
       says: "captions", "text", "effects" all have "edit a video" as their
       nearest page, so it answered "Opening the editor" and loaded editor.html
       again, from inside the editor. To the person asking, the card closed and
       nothing happened. Here the editor's own tools are tried first, and a
       destination that is the page already open is said, not reloaded. The
       report and safety rows still win: somebody in trouble is not shown a
       tool panel. */
    if (inEditor() && !(hit && (hit.id === 'unsafe' || hit.id === 'bug'))) {
      var tool = editorTool(text);
      if (tool) { useTool(tool); return; }
      if (hit && /(^|\/)editor\.html/.test(hit.page)) {
        say('You are in the editor already. Try "captions", "text", "music", "effects" or "export".');
        return;
      }
    }
    if (hit) { go(hit); return; }
    busy = true;
    var b = document.getElementById('ncaGo'); if (b) b.disabled = true;
    askAI(text);
  }

  /* THE THREE SHORTCUTS, FROM WHAT THEY SAID THEY MAKE.
     They were fixed at "Edit a video / Find an idea / Play something", which
     is the right general answer and the wrong one for anybody who has
     actually told us what they do — somebody who makes cooking videos was
     being offered a gameplay shortcut on every visit. categories.js owns the
     table; this only draws it, and falls back to the same three as before
     when nothing is set or the answer was written in.

     Escaped, because a written-in category can reach these labels and any
     string a person typed is a string that can contain a bracket. */
  function esc(t) { return window.ncEscape(t); }
  function chipHTML() {
    var rows = (window.NC_CATEGORY && window.NC_CATEGORY.chips)
      ? window.NC_CATEGORY.chips()
      : [['editor', 'Edit a video'], ['trends', 'Find an idea'], ['games', 'Play something']];
    var out = '';
    for (var i = 0; i < rows.length; i++) {
      /* Only ids this file can actually reach get drawn. A chip that goes
         nowhere is worse than one chip fewer. */
      for (var j = 0; j < GO.length; j++) {
        if (GO[j].id === rows[i][0]) {
          /* THE CATEGORY'S OWN WORDING IN ENGLISH, THE DESTINATION'S IN EVERY
             OTHER LANGUAGE. categories.js writes a specific label per category
             — "Cut a music video", "Find the flat seconds" — thirty strings,
             all of them English, sitting on the one card a reader meets three
             seconds into the page. Thirty into twenty languages is six hundred
             strings for three buttons, so the table carries one per
             destination instead and the specific English is kept for English.
             data-t rides along, so switching language repaints the chips
             rather than waiting for a reload. */
          var key = 'chip_' + rows[i][0];
          var word = '';
          try { if (typeof tr === 'function' && lang && lang() !== 'en') word = tr(key) || ''; } catch (e) {}
          out += '<button data-go="' + esc(rows[i][0]) + '"' +
                 (word ? ' data-t="' + key + '"' : '') + '>' +
                 esc(word || rows[i][1]) + '</button>';
          break;
        }
      }
    }
    return out;
  }

  function focusInput() {
    var i = document.getElementById('ncaIn');
    if (!i) return;
    try { i.focus({ preventScroll: true }); } catch (e) { i.focus(); }
  }

  /* `auto` is true only when the three-second timer opened it. A press is a
     question already being asked; a timer is an interruption, and the two do
     not deserve the same behaviour from the keyboard. */
  /* A PRESS PUTS IT ON TOP. Inside Studio the open tool (#nc-x-panel, 99990)
     lies over this card's own layer, so Ask Nova in the editor there opened a
     card nobody could see. The timer's card stays below: it must not land on
     somebody's edit. */
  function open(auto) { show(auto); if (el && !auto) el.classList.add('nca-up'); }
  function show(auto) {
    if (el) {
      /* Already on screen because the timer put it there. A press is still a
         question being asked, so it gets the keyboard even though there is
         nothing to build — without this, the card that opened itself could
         never be typed into without a second click into the box. */
      if (!auto) focusInput();
      return;
    }
    markSeen();          /* claimed by the document that actually shows it */
    css();
    el = document.createElement('div');
    el.className = 'nca';
    el.setAttribute('role', 'dialog');
    /* THROUGH tr(), NOT WRITTEN IN ENGLISH.
       This card is the first thing a returning reader sees, three seconds into
       any page — and every word of it was hard-coded, so a Persian or Arabic
       reader got an English dialog over a Persian site. The keys live in
       nova.js's table with everything else; the guard is for the case where
       this file runs before nova.js has defined tr, which leaves English
       rather than leaving blanks. */
    var s = function (k, fallback) {
      try { return (typeof tr === 'function' && tr(k)) || fallback; } catch (e) { return fallback; }
    };
    el.setAttribute('aria-label', s('ask_h', 'What would you like to do?'));
    el.innerHTML =
      '<div class="nca-top">' +
        '<div id="ncaFace"></div>' +
        /* The heading in a span of its own. data-t writes textContent for any
           string without markup in it, so putting the key on .nca-h — which
           holds the <small> as well — would delete the second line the first
           time the language pass ran over it. */
        '<div class="nca-h"><span data-t="ask_h">' + s('ask_h', 'What would you like to do today?') +
          '</span><small data-t="ask_sub">' + s('ask_sub', 'Type it and I will take you there.') + '</small></div>' +
        '<button class="nca-x" id="ncaX" title="' + s('ask_not_now', 'Not now') +
          '" aria-label="' + s('ask_close', 'Close') + '">&times;</button>' +
      '</div>' +
      '<div class="nca-row">' +
        '<input type="text" id="ncaIn" autocomplete="off" spellcheck="false" ' +
               'data-tph="ask_ph" placeholder="' + s('ask_ph', 'I want to edit a video…') + '">' +
        '<button class="go" id="ncaGo" data-t="ask_go">' + s('ask_go', 'Go') + '</button>' +
      '</div>' +
      '<div class="nca-said" id="ncaSaid"></div>' +
      '<div class="nca-chips">' + chipHTML() + '</div>';
    document.body.appendChild(el);

    /* The same Nova the guide used. She is the only piece of the old assistant
       worth keeping — a face on the question rather than a chat bubble. */
    if (window.NC_MASCOT) {
      try { document.getElementById('ncaFace').appendChild(window.NC_MASCOT.el(38)); } catch (e) {}
    }

    try { if (!window.NC_SCREEN && window.ncRulesLoad) window.ncRulesLoad(); } catch (e) {}
    input = document.getElementById('ncaIn');
    said = document.getElementById('ncaSaid');
    document.getElementById('ncaX').onclick = close;
    document.getElementById('ncaGo').onclick = submit;
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') submit();
      if (e.key === 'Escape') close();
    });
    el.querySelectorAll('.nca-chips button').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-go');
        for (var i = 0; i < GO.length; i++) if (GO[i].id === id) return go(GO[i]);
      };
    });

    void el.offsetWidth;
    el.classList.add('on');
    watchMenus();
    /* Focused, because the whole card is one text box and asking somebody to
       click it first is a step for nothing.

       NOT WHEN IT OPENED ITSELF ON A PHONE. Focusing a text box raises the
       keyboard, and a keyboard that comes up on its own three seconds into a
       page nobody asked a question on takes half the screen and hides the
       thing they were reading. On a pointer it costs a click; on a phone it
       costs the page. */
    var small = false;
    try { small = window.matchMedia('(max-width: 900px)').matches; } catch (e) {}
    /* AND NOT WHEN IT OPENED ITSELF AT ALL, ON ANY SCREEN.

       The phone rule above was right for a reason that is not about phones:
       somebody who did not ask for a text box should not have one take their
       keyboard. On the editor that is not a nuisance, it is the end of the
       keyboard — measured: three seconds into the page this card opens, takes
       focus, and from the next keystroke on, S no longer splits, Space no
       longer plays, Delete no longer deletes, and every letter goes quietly
       into a prompt box in the corner. The editor's own shortcuts, killed by
       a card nobody opened.

       Clicking Ask Nova still focuses it, because then the text box is the
       thing that was asked for. */
    if (!auto) focusInput();
    void small;
  }

  /* THE MARK GOES DOWN WHEN THE CARD OPENS, NOT WHEN THE TIMER IS SET.
     This is the whole reason a first-time visitor saw nothing at all, which is
     precisely the visitor the card exists for. On a first visit the service
     worker installs, activates, and nova.js reloads the page the moment it
     takes control — inside this three-second window, every time. Marking the
     visit "asked" up front meant the first document spent the token, the
     reload threw away the timer that would have spent it usefully, and the
     second document read the mark and stayed quiet. Every deploy did the same
     thing to returning readers, because a new worker taking over reloads too.

     Setting it in open() instead means only the document that actually puts
     the card on screen claims the visit. A reload before that simply tries
     again, and one after it is a card already seen. */
  /* IS A MENU OPEN RIGHT NOW?

     This card is fixed at z-index 99950 and three seconds is exactly how long
     it takes somebody on a phone to press the burger. So the card was landing
     on top of an open drawer and covering the first four rows of it — the
     drawer was there, it worked, and it looked like it had gone again.

     Two menus can be open: the app's own .nc-drawer inside Studio, and
     nova.js's #ncsheet everywhere else. Checked by what is on screen rather
     than by a flag, because neither of them tells this file anything. */
  function menuOpen() {
    try {
      var d = document.querySelector('.nc-drawer, .nc-drawer-backdrop');
      if (d && d.getBoundingClientRect().width > 0) return true;
      var s = document.getElementById('ncsheet');
      if (s && !s.hasAttribute('hidden') && getComputedStyle(s).display !== 'none') return true;
    } catch (e) {}
    return false;
  }

  function boot() {
    if (SKIP.test(window.ncPagePath ? window.ncPagePath() : location.pathname)) return;
    if (seen()) return;
    /* Never by itself on a phone. Measured at 360 x 640 the card ran from y = 66 to about 330, so it sat on the
       headline of the home page, the sign-up tabs on Profile and the toolbar of the photo editor, three seconds
       after somebody arrived, and again in every new tab. The menu has "Ask Nova" for whoever wants it. */
    try { if (window.matchMedia('(max-width: 760px), (hover: none) and (pointer: coarse) and (max-width: 900px)').matches) return; } catch (e) {}
    /* Waits rather than gives up. Somebody who opened the menu in the first
       three seconds is the reader this card is most for — they are looking
       for something and have not found it. It asks once they have closed the
       menu, and stops asking after a minute of menus, because at that point
       they are navigating perfectly well without being interrupted. */
    var waited = 0;
    (function tick() {
      setTimeout(function () {
        if (seen()) return;
        if (menuOpen()) {
          waited += 1200;
          if (waited > 60000) return;
          return tick();
        }
        open(true);
      }, waited ? 1200 : DELAY);
    })();
  }

  function seen() {
    try { return !!sessionStorage.getItem(SEEN); }
    catch (e) { return false; }   /* no sessionStorage: ask, and accept a repeat */
  }
  function markSeen() {
    try { sessionStorage.setItem(SEEN, '1'); } catch (e) {}
  }

  window.NC_ASK = { open: open, close: close, match: match, GO: GO, boot: boot };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
