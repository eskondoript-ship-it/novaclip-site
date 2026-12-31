/* ============================================================================
   LIVE LEADERBOARD — one board, four games
   ============================================================================
   Drops a board into any of the mini-games, submits a score when one is set,
   and keeps the table current while somebody is looking at it.

   HOW "LIVE" IT ACTUALLY IS, SAID PLAINLY

   It polls. Cloudflare KV is not a push channel and there is no socket here,
   so every four seconds the board asks the worker what it holds now. That is
   not the same as a push and this file is not going to call it one.

   What makes it feel live rather than stale:

     - it polls only while the tab is VISIBLE and the board is ON SCREEN.
       A backgrounded tab polling a worker every four seconds forever is a
       battery drain and a bill, and nobody is reading it.
     - your own score appears instantly, because the POST response carries the
       new board. You never wait a poll cycle to see yourself move.
     - a row that changed since the last poll flashes, so movement is
       noticeable without watching.

   WHEN THERE IS NO SERVER

   Most people running this have not deployed the leaderboard worker. Rather
   than an empty box or a spinner for ever, the board says there is no server
   and shows the local best instead, which is a real number and the only one
   that exists in that case.

   WHICH WAY IS UP

   Reaction time is the one where lower wins. The direction comes from the
   worker with the board, so this file never has to know — and cannot get it
   wrong for a game added later.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_BOARD) return;

  var POLL_MS = 4000;
  var LOCAL_BEST = {
    typing: 'nc_typing_best',
    flap: 'nc_flap_best',
    reaction: 'nc_reaction_best',
    aim: 'nc_aim_best'
  };

  function server() {
    try {
      if (typeof ncServer === 'function') return ncServer();
      return localStorage.getItem('nc_server') || '';
    } catch (e) { return ''; }
  }
  function myKey() {
    try { return localStorage.getItem('nc_key') || ''; } catch (e) { return ''; }
  }
  /* ------------------------------------------------------------------------
     WHAT COUNTS AS YOUR NAME

     nc_name is the one the profile dialog in nova.js writes, so it wins.

     nc_username was missing from this list and that was the whole bug. It is
     what account.js stores when somebody registers or signs in — which is the
     one moment a player is most certain they have told this site who they are.
     Without it, registering an account and then playing produced {noName:true},
     the score was dropped before it was ever sent, and the board beside them
     carried on saying nobody had posted. Silently, because all four games call
     submit() inside a try/catch and throw the answer away.

     A YouTube channel last: it is the least deliberate of the three.
     ---------------------------------------------------------------------- */
  function myName() {
    try {
      var n = localStorage.getItem('nc_name');
      if (n) return n;
      var u = localStorage.getItem('nc_username');
      if (u) return u;
      var y = JSON.parse(localStorage.getItem('nc_yt') || 'null');
      if (y && y.channel) return y.channel;
    } catch (e) {}
    return '';
  }

  /* The worker truncates at 24 and strips control characters (cleanName).
     Doing the same here means the row that comes back matches what was typed,
     rather than a quietly shortened version of it. */
  function tidyName(v) {
    return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24);
  }
  function esc(t) { return window.ncEscape(t); }

  /* A SCORE THAT HAS NOT ARRIVED. The best one per game is kept here from before
     it is sent until the server says it has it, and is sent again when the page
     opens, when the connection is back and with the next run. It carries the
     account it was made on, so it is never posted for somebody else. */
  var LOW = { reaction: 1, reactionbest: 1 };       /* where a smaller number wins */
  function whose() { try { return localStorage.getItem('nc_code') || ''; } catch (e) { return ''; } }
  function beats(game, a, b) { return LOW[game] ? a < b : a > b; }
  function waiting(game) {
    try {
      var w = JSON.parse(localStorage.getItem('nc_unsent_' + game) || 'null');
      return w && Number.isFinite(w.score) && (!w.by || !whose() || w.by === whose()) ? w : null;
    } catch (e) { return null; }
  }
  function hold(game, score, proof) {
    try { localStorage.setItem('nc_unsent_' + game, JSON.stringify({ score: score, proof: proof, by: whose() })); } catch (e) {}
  }
  function arrived(game, score) {
    var w = waiting(game);
    if (w && beats(game, w.score, score)) return;   /* a better one was made meanwhile */
    try { localStorage.removeItem('nc_unsent_' + game); } catch (e) {}
  }
  function retry(game) {
    var w = waiting(game), b = boards[game];
    if (!w) return;
    if (!myName()) { if (b && b.note.hidden) b.askName(w.score); return; }
    submit(game, w.score, w.proof, true);
  }

  var CSS =
    /* TWO BOARDS SIDE BY SIDE. A game with two boards is asking one question
       twice — fastest single against median, accuracy against points — and the
       comparison only works if both are on screen at once. Stacked, the second
       one is below the fold and may as well not be there.
       Flex with a 300px basis: they sit in a row wherever there is room for
       two, and drop under each other on a phone without a media query. */
    '.ncbd-pair{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;' +
      'margin:18px auto 0;max-width:1060px}' +
    /* 260, not 300. reaction.html's .wrap is 640px wide, so its inner width is
       about 609 — two 300px items plus the 16px gap wanted 616 and wrapped by
       seven pixels, which looked exactly like the flex rule not working. */
    '.ncbd-pair>div{flex:1 1 260px;min-width:0;margin:0}' +
    '.ncbd-pair .ncbd{margin:0;max-width:none}' +
    '.ncbd{margin:18px auto 0;max-width:520px;border-radius:16px;overflow:hidden;' +
      'background:var(--nc-bg2,rgba(255,255,255,.04));' +
      'border:1px solid var(--nc-line,rgba(255,255,255,.1));' +
      "font:14px/1.5 system-ui,'Segoe UI',sans-serif;color:var(--nc-text,#EAF2FF)}" +
    '.ncbd h3{margin:0;padding:13px 16px;font-size:.82rem;font-weight:800;letter-spacing:.1em;' +
      'text-transform:uppercase;display:flex;align-items:center;gap:9px;' +
      'border-bottom:1px solid var(--nc-line,rgba(255,255,255,.1))}' +
    '.ncbd h3 .dot{width:8px;height:8px;border-radius:50%;background:#6FE3B0;flex:0 0 auto;' +
      'box-shadow:0 0 8px #6FE3B0;animation:ncbdPulse 2s ease-in-out infinite}' +
    '.ncbd h3 .dot.off{background:var(--nc-dim2,#6B7690);box-shadow:none;animation:none}' +
    '@keyframes ncbdPulse{0%,100%{opacity:1}50%{opacity:.35}}' +
    '.ncbd h3 .n{margin-left:auto;font-size:.7rem;font-weight:700;letter-spacing:.06em;' +
      'color:var(--nc-dim,#8B97B0)}' +
    '.ncbd ol{list-style:none;margin:0;padding:6px 0;max-height:290px;overflow-y:auto}' +
    '.ncbd li{display:flex;align-items:center;gap:12px;padding:9px 16px;font-size:.9rem}' +
    '.ncbd li.me{background:rgba(0,229,255,.08);box-shadow:inset 3px 0 0 var(--nc-cyan,#00E5FF)}' +
    '.ncbd li.moved{animation:ncbdFlash 1.4s ease-out}' +
    '@keyframes ncbdFlash{0%{background:rgba(111,227,176,.28)}100%{background:transparent}}' +
    '.ncbd .r{min-width:26px;font-variant-numeric:tabular-nums;font-weight:800;' +
      'color:var(--nc-dim,#8B97B0);font-size:.85rem}' +
    '.ncbd li:nth-child(1) .r{color:#FFD24A}.ncbd li:nth-child(2) .r{color:#D8E2F0}' +
    '.ncbd li:nth-child(3) .r{color:#E0A46B}' +
    '.ncbd .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.ncbd .sc{font-variant-numeric:tabular-nums;font-weight:800;color:var(--nc-cyan,#00E5FF)}' +
    '.ncbd .sc small{font-weight:600;color:var(--nc-dim,#8B97B0);font-size:.72rem;margin-left:3px}' +
    '.ncbd .msg{padding:16px;color:var(--nc-dim,#8B97B0);font-size:.86rem;line-height:1.6}' +
    '.ncbd .msg code{font-size:.8rem;background:rgba(0,0,0,.3);padding:2px 5px;border-radius:5px;' +
      'word-break:break-all}' +
    /* The note under the board. Only ever shown when there is something to
       say about YOUR score — an empty one is hidden, not a blank strip. */
    '.ncbd .note{padding:13px 16px;font-size:.84rem;line-height:1.55;' +
      'border-top:1px solid var(--nc-line,rgba(255,255,255,.1));' +
      'background:rgba(255,210,74,.07);color:var(--nc-text,#EAF2FF)}' +
    '.ncbd .note.bad{background:rgba(255,107,157,.09)}' +
    '.ncbd .note b{color:#FFD24A}' +
    '.ncbd .note form{display:flex;gap:8px;margin-top:9px}' +
    '.ncbd .note input{flex:1;min-width:0;padding:8px 11px;border-radius:9px;' +
      'border:1px solid var(--nc-line,rgba(255,255,255,.18));' +
      'background:var(--nc-bg,rgba(0,0,0,.28));color:inherit;font:inherit}' +
    '.ncbd .note button{padding:8px 15px;border-radius:9px;border:0;cursor:pointer;' +
      'font:inherit;font-weight:800;background:var(--nc-cyan,#00E5FF);color:#04121C}';

  function styles() {
    if (document.getElementById('ncbd-css')) return;
    var s = document.createElement('style');
    s.id = 'ncbd-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function Board(game, mount) {
    this.game = game;
    this.el = mount;
    this.rows = [];
    this.dir = 'high';
    this.label = '';
    this.prev = {};        // name -> score, to spot what moved
    this.timer = 0;
    this.visible = true;
    this.el.className = 'ncbd';
    this.el.innerHTML = "<h3><span class='dot off'></span><span>Leaderboard</span>" +
                        "<span class='n'></span></h3><div class='msg'>Loading…</div>";
    this.head = this.el.querySelector('h3 span:nth-child(2)');
    this.dot = this.el.querySelector('.dot');
    this.count = this.el.querySelector('.n');
    /* A permanent element rather than markup inside paint(): paint() replaces
       the list wholesale every four seconds, and a note rebuilt on that cycle
       would take the half-typed name in the box with it. */
    this.note = document.createElement('div');
    this.note.className = 'note';
    this.note.hidden = true;
    this.el.appendChild(this.note);
    this.held = null;      // a score waiting for a name to post it under
  }

  /* paint() and offline() both swap the list out by outerHTML, which leaves
     the note where it is — but the insertAdjacentHTML fallback in paint()
     would land after it. Moving it to the end afterwards costs nothing and
     means neither has to think about ordering. */
  Board.prototype.keepNoteLast = function () {
    if (this.note.parentNode === this.el) this.el.appendChild(this.note);
  };

  Board.prototype.clearNote = function () {
    this.note.hidden = true;
    this.note.className = 'note';
    this.note.innerHTML = '';
  };

  /* ------------------------------------------------------------------------
     ASK FOR A NAME, RIGHT WHERE THE SCORE WAS LOST

     A board cannot list somebody it has no name for, and until now that ended
     the story: submit() returned {noName:true} into a try/catch and the player
     watched a board that did not include them, with nothing on screen
     connecting the two. The name box goes here, next to the score it is
     holding, rather than on the profile page they would have to go and find.
     ---------------------------------------------------------------------- */
  Board.prototype.askName = function (score, lead, bad) {
    var self = this;
    this.held = score;
    this.note.hidden = false;
    this.note.className = 'note' + (bad ? ' bad' : '');
    this.note.innerHTML =
      (lead || ('<b>' + esc(String(score)) + (this.label ? ' ' + esc(this.label) : '') +
                '</b> <span>is not on the board yet. This browser has no name to put on it.</span>')) +
      '<form><input maxlength="24" placeholder="A name for the board" ' +
      'aria-label="A name for the board"><button type="submit">Post it</button></form>';
    var form = this.note.querySelector('form');
    var input = this.note.querySelector('input');
    /* Not focused by itself: that opened the keyboard over the game that had just
       ended, moved the page, and took the next key press. */
    form.onsubmit = function (ev) {
      ev.preventDefault();
      var v = tidyName(input.value);
      if (v.length < 2) { input.focus(); return; }
      if (window.ncModerate && !ncModerate(v).ok) { input.value = ''; input.placeholder = document.documentElement.lang === 'id' ? 'Pilih nama lain' : 'Pick another name'; input.focus(); return; }
      try { localStorage.setItem('nc_name', v); } catch (e) {}
      var s = self.held;
      self.clearNote();
      self.held = null;
      submit(self.game, s);      /* with its proof, which is kept with it */
      /* The other board of this game was waiting for the same name. */
      Object.keys(boards).forEach(function (g) {
        var o = boards[g], was = o.held;
        if (o === self || was == null) return;
        o.clearNote(); o.held = null;
        submit(g, was);
      });
    };
  };

  Board.prototype.sayNote = function (html, bad) {
    this.note.hidden = false;
    this.note.className = 'note' + (bad ? ' bad' : '');
    this.note.innerHTML = html;
  };

  Board.prototype.paint = function () {
    var me = myName();
    var self = this;
    if (!this.rows.length) {
      this.el.querySelector('ol, .msg').outerHTML =
        "<div class='msg'>Nobody has posted a score yet. Be the first.</div>";
      this.count.textContent = '';
      return;
    }
    var html = '<ol>' + this.rows.map(function (r, i) {
      var moved = self.prev[r.name] !== undefined && self.prev[r.name] !== r.score;
      var isMe = me && r.name === me;
      return "<li class='" + (isMe ? 'me ' : '') + (moved ? 'moved' : '') + "'>" +
        "<span class='r'>" + (i + 1) + "</span>" +
        "<span class='nm'>" + esc(r.name) + '</span>' +
        "<span class='sc'>" + r.score +
        (self.label ? "<small>" + esc(self.label) + '</small>' : '') + '</span></li>';
    }).join('') + '</ol>';
    var old = this.el.querySelector('ol, .msg');
    if (old) old.outerHTML = html; else this.el.insertAdjacentHTML('beforeend', html);
    this.count.textContent = this.rows.length + (this.rows.length === 1 ? ' player' : ' players');
    this.prev = {};
    this.rows.forEach(function (r) { self.prev[r.name] = r.score; });
    this.keepNoteLast();
  };

  Board.prototype.offline = function (why) {
    this.dot.className = 'dot off';
    var best = '';
    try {
      var v = localStorage.getItem(LOCAL_BEST[this.game] || '');
      if (v) best = '<br><br>Your best on this device: <b>' + esc(v) +
                    (this.label ? ' ' + esc(this.label) : '') + '</b>.';
    } catch (e) {}
    var old = this.el.querySelector('ol, .msg');
    var msg = "<div class='msg'>" + why + best + '</div>';
    if (old) old.outerHTML = msg; else this.el.insertAdjacentHTML('beforeend', msg);
    this.count.textContent = '';
    this.keepNoteLast();
  };

  Board.prototype.fetch = function () {
    var self = this;
    var s = server();
    if (!s) {
      return this.offline('No leaderboard server is set on this browser, so there is nobody ' +
        'to compare with. Deploy <code>leaderboard-worker.js</code> and run ' +
        "<code>localStorage.setItem('nc_server','https://your-worker.workers.dev')</code>");
    }
    /* --------------------------------------------------------------------
       SAY WHAT ACTUALLY WENT WRONG
       --------------------------------------------------------------------
       This used to catch everything and print "It may be waking up." That is
       one of at least five things it can be, and it is the only one that
       fixes itself — so the message was reassuring in exactly the case where
       it should not have been.

       The five, and why telling them apart matters:

         the fetch rejects          no such worker, DNS, or the response has
                                    no CORS header — nothing to wait for
         404 on /scores             something IS deployed there, but not the
                                    leaderboard. This is the mistake the repo
                                    has already made once: ai-worker.js put at
                                    the leaderboard's address. Named, because
                                    guessing costs an afternoon.
         500                        deployed, running, and its KV binding is
                                    missing — the DB binding, specifically
         a JSON error field         the worker answered properly and is
                                    telling you something
         not JSON at all            an HTML error page, which usually means a
                                    proxy or a parked domain, not the worker

       The address is printed either way, because "the server" is not a thing
       anybody can check and a URL is.
       -------------------------------------------------------------------- */
    var base = s.replace(/\/$/, '');
    var where = ' <small>Trying <code>' + esc(base) + '</code>.</small>';
    var game = this.game;          // `this` is gone inside the fetch callbacks

    return fetch(base + '/scores?game=' + encodeURIComponent(this.game),
                 { cache: 'no-store' })
      .then(function (r) {
        return r.text().then(function (body) {
          var out = null;
          try { out = JSON.parse(body); } catch (e) {}

          if (!r.ok) {
            if (r.status === 404) {
              throw new Error('The address answered, but it has no <code>/scores</code> — so ' +
                'something is deployed there and it is not the leaderboard. Check that it is ' +
                '<code>leaderboard-worker.js</code> and not <code>ai-worker.js</code>.');
            }
            if (r.status >= 500) {
              throw new Error('The leaderboard worker is running but failed (HTTP ' + r.status +
                '). The usual cause is a missing <code>DB</code> KV binding.');
            }
            /* The board exists here and not on the worker yet. This happens
               every time a game gains a board: GAMES lives on the server so a
               client cannot invent its own, which is right — but it means the
               page is correct and the deployment is behind, and "HTTP 400" is
               not a sentence anybody can act on. */
            if (r.status === 400 && out && /unknown game/i.test(out.error || '')) {
              throw new Error('This board is newer than the worker. <code>' + esc(game) +
                '</code> is not in the <code>GAMES</code> list of the deployed ' +
                '<code>leaderboard-worker.js</code> — redeploy it and the board fills in.');
            }
            throw new Error('The leaderboard server answered HTTP ' + r.status + '.');
          }
          if (!out) {
            throw new Error('The address answered with something that is not JSON, so it is ' +
              'probably not the worker.');
          }
          if (out.error) throw new Error('The leaderboard said: ' + esc(String(out.error)));
          return out;
        });
      })
      .then(function (out) {
        self.dir = out.dir || 'high';
        self.label = out.label || '';
        self.rows = Array.isArray(out.board) ? out.board : [];
        self.dot.className = 'dot';
        self.paint();
      })
      .catch(function (err) {
        var m = String((err && err.message) || err || '');
        /* A rejected fetch has no status to report — the request never got an
           answer at all. Everything above threw with a sentence in it. */
        if (!(err && err.unreachable) && /Failed to fetch|NetworkError|Load failed/i.test(m)) {
          m = navigator.onLine === false
            ? 'You are offline, so there is nothing to compare with yet.'
            : 'The scoreboard could not be reached. Check your connection and try again.';
        }
        self.offline(m + where);
      });
  };

  /* Only poll while somebody could actually be reading it. An IntersectionObserver
     for on-screen, visibilitychange for the tab. Both, because a board scrolled
     out of view in a foreground tab is just as unread as a backgrounded one. */
  Board.prototype.start = function () {
    var self = this;
    Promise.resolve(this.fetch()).then(function () { retry(self.game); });
    addEventListener('online', function () { retry(self.game); });

    var onScreen = true;
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (es) {
        onScreen = es[0].isIntersecting;
        tick();
      }, { threshold: 0 }).observe(this.el);
    }
    document.addEventListener('visibilitychange', tick);

    function tick() {
      var want = onScreen && document.visibilityState === 'visible';
      if (want && !self.timer) {
        self.timer = setInterval(function () { self.fetch(); }, POLL_MS);
        self.fetch();
      } else if (!want && self.timer) {
        clearInterval(self.timer);
        self.timer = 0;
      }
    }
    tick();
    addEventListener('pagehide', function () { clearInterval(self.timer); self.timer = 0; });
  };

  /* ---- the public bits --------------------------------------------------- */
  var boards = {}, later = {};

  /* `title` names the board in its own header. It was always possible to have
     two boards on a page and never possible to tell them apart: the header said
     "Leaderboard" on both, and this.head was assigned and then never used. */
  function mount(game, target, title) {
    styles();
    var el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) {
      el = document.createElement('div');
      document.body.appendChild(el);
    }
    var b = new Board(game, el);
    if (title && b.head) b.head.textContent = title;
    boards[game] = b;
    b.start();
    return b;
  }

  /* Called by a game when a run finishes. Posting every run rather than only
     personal bests is deliberate: the worker decides what is an improvement,
     and it is the only party that can see everybody's.

     WHY THIS TELLS THE BOARD AND NOT JUST ITS CALLER

     Every one of the four games calls this as

         try { if (window.NC_BOARD) NC_BOARD.submit('typing', b); } catch (e) {}

     — fire and forget, answer discarded. That is reasonable of them; a game
     should not have to know what a leaderboard can refuse. But it meant the
     four ways a score can fail to land were all invisible, and the commonest
     of them (no name on this browser) looked exactly like nobody having
     played. So every outcome that a person could act on now goes onto the
     board itself, which is the thing they are already looking at. */
  function submit(game, score, proof, quiet) {      /* proof: { chars, ms } for typing */
    var b = boards[game];
    var s = server();
    if (!s) return Promise.resolve({ offline: true });

    score = Number(score);
    if (!Number.isFinite(score)) return Promise.resolve({ bad: true });
    var before = waiting(game);
    if (before && !beats(game, score, before.score)) { score = before.score; proof = before.proof; }
    hold(game, score, proof);

    var name = myName();
    if (!name) {
      if (b) b.askName(score);
      return Promise.resolve({ noName: true });
    }

    /* A go that would change nothing on the board is not sent: the server would
       say so, and with two quick deaths the second was told to slow down. */
    if (b && b.rows.length) {
      var own = b.rows.filter(function (x) { return x.name === tidyName(name); })[0];
      var last = b.rows[b.rows.length - 1];
      if (own ? !beats(game, score, own.score) : (b.rows.length >= 25 && !beats(game, score, last.score))) {
        arrived(game, score);
        return Promise.resolve({ ok: true, improved: false });
      }
    }

    /* A row belongs to an account, so one is made here if there is none. */
    return (window.ncNeedAccount ? window.ncNeedAccount() : Promise.resolve({ key: myKey() })).then(function (a) {
      return fetch(s.replace(/\/$/, '') + '/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.assign({}, proof, { game: game, score: score, name: name, key: a.key, code: a.code }))
      });
    }).then(function (r) { return r.json().then(function (out) { out.status = r.status; return out; }); })
      .then(function (out) {
        /* A score nobody could have made is not worth keeping. Everything else is. */
        var never = /not possible|a run counts|must be a number|unknown game/.test(out.error || '');
        if (out.ok || never) arrived(game, score);
        /* The POST comes back with the new board, so your own row appears at
           once instead of on the next poll. */
        if (b && Array.isArray(out.board)) {
          b.dir = out.dir || b.dir;
          b.label = out.label || b.label;
          b.rows = out.board;
          b.dot.className = 'dot';
          b.paint();
        }
        if (b && out.ok) b.clearNote();
        /* 409: the first account to play under a name owns it, so this is
           somebody else's. Offering the box again is the fix, and it is the
           same box. */
        if (b && out.taken) {
          b.askName(score,
            '<b>' + esc(name) + '</b> <span>is already another player\'s name on this board, so ' +
            'your score could not be posted under it. Pick a different one.</span>', true);
        } else if (out.status === 429) {
          clearTimeout(later[game]);
          later[game] = setTimeout(function () { retry(game); }, 6000);
        } else if (b && out.status === 400 && !never) {
          b.askName(score, '<span>' + esc(String(out.error)) + '</span>', true);     /* the name was refused */
        } else if (b && out.error && !quiet) {
          b.sayNote('<span>Your score was not posted.</span> <span>' + esc(String(out.error)) + '</span>', true);
        }
        return out;
      })
      .catch(function () {
        if (b && !quiet) b.sayNote('Your score could not be sent just now. It stays saved on this ' +
                         'device, and the next run will try again.', true);
        return { failed: true };
      });
  }

  window.NC_BOARD = { mount: mount, submit: submit, retry: retry, POLL_MS: POLL_MS };
})();
