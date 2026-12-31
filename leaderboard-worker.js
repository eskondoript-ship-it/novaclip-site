/* NovaClip — accounts, saves and the world leaderboard
   ============================================================================
   THERE ARE TWO WORKERS. THIS IS NOT THE AI ONE.

     THIS FILE        accounts, saves, leaderboard, community.
                      Needs a KV binding called DB.
                      Its address goes in nova.js -> NC_SERVER.

     ai-worker.js     the only thing that talks to Gemini.
                      Needs a secret called GEMINI_API_KEY.
                      Its address goes in nova.js -> NC_AI_WORKER.

   They are not interchangeable. Pasting this file into the AI worker makes
   every AI request answer 500 with "KV namespace DB is not bound", because the
   check below runs before any routing and this file has no AI code in it. If
   that is the error you are chasing, you want ai-worker.js instead.
   ============================================================================
   One Cloudflare Worker behind the whole site. It does two jobs:

     ACCOUNTS + SAVES   your points, skills, certificates, saved ideas and AI
                        history follow you to another device or another browser,
                        instead of living in one machine's localStorage.
     WORLD LEADERBOARD  scores from every player, which cannot exist in a
                        browser at all.

   HOW ACCOUNTS WORK
     The browser asks for an account the first time there is something to keep
     (not on arrival) and gets a random 32-character KEY. That key IS the
     account and stays in localStorage. Three other names go with it, and they
     are not the same thing:

       CODE      NOVA-XXXX-XXXX. The account's number inside this worker: what
                 its posts, friends and plans are filed under. It proves
                 nothing and opens nothing by itself, and it is never sent to
                 anybody but the account's own browser.
       RECOVERY  NOVA-XXXX-XXXX-XXXX-XXXX. Made when the person asks for one.
                 This one does open the account, so it is shown once, kept here
                 only as a hash, and asking for a new one kills the old one.
       HANDLE    NC-XXXX-XXXX. What you give a friend. It can ask to be friends
                 and nothing else.

     WHY THEY ARE SEPARATE. There used to be one code for all three. The page
     told people to give it to friends, GET /feed printed it beside every
     post, and /account/resolve exchanged it for the key: reading the feed was
     enough to take over anybody who had ever posted.

     A PROFILE IS OPTIONAL, ON TOP OF THAT
     A username and password can be added to an existing account. It is a
     second way in, not a second account and not a stronger one: it resolves
     to the same key the code does.

     Still no email and nothing that identifies a child. The password itself
     never reaches this worker — the browser derives it through 600,000 rounds
     of PBKDF2 first, for reasons set out beside PBKDF2_ROUNDS below, and what
     arrives is the output.

   ENDPOINTS
     POST /account                  -> { key, code }         make a new account
     POST /account/resolve {recovery} -> { key, code }       sign in with a recovery code
     POST /account/recovery         -> { recovery }          make a new one
     POST /account/handle           -> { handle }            the name to give a friend
     POST /account/rotate           -> { key, recovery }     swap the key for a new one
     GET  /account/salt?u=          -> { salt, rounds }      before deriving
     POST /account/register         -> { key, code }         add a username
     POST /account/login            -> { key }               sign in with one
     POST /account/password         -> { ok }                change it
     GET  /save  (X-NC-Key header)  -> { data, at }          load progress
     POST /save {key, data}         -> { ok, at }            store progress
     GET  /board?map=&mode=         -> [ rows ]              top 25
     POST /board {name,kills,key?}  -> { ok, rank, board }   submit a run
                                    -> 409 if that name is another player's
     POST /cert/issue {key,tier,name} -> { serial, issued }  sign a certificate
     GET  /cert/verify?c=            -> { valid, name, tier } check one

   PUTTING IT ONLINE WITHOUT A COMMAND LINE
     1. dash.cloudflare.com -> Workers & Pages -> Create -> Worker -> Deploy
        (any name; "novaclip-server" is a good one)
     2. Edit code -> select everything in the editor -> paste this file -> Deploy
     3. Back on the Worker page: Settings -> Bindings -> Add -> KV namespace
          Variable name: DB
          KV namespace: Create new, call it novaclip
        Save, then Deploy again.
     4. Check it before wiring it up: open <address>/health in a browser. It
        answers { worker: "leaderboard", db: "bound" } when this file is the
        one deployed here and the binding exists. If it says worker: "ai" you
        have deployed ai-worker.js at this address; if db is MISSING, step 3
        did not take.
     5. Copy the worker's address (https://novaclip-server.<you>.workers.dev)
        into ONE place:
          nova.js     const NC_SERVER = '<address>';
        To try it on your own machine first, without re-pasting nova.js, run
        this in the browser console on the site — it wins over NC_SERVER for
        that browser only:
          localStorage.setItem('nc_server', '<address>')
     That is the whole setup. The free plan covers 100,000 requests a day.

     (There used to be a second place, LEADERBOARD_URL in game.html. That was
     the arena game's own board and the game is no longer in the site, so
     NC_SERVER is the only setting now.)

   NOTES ON TRUST
     Anything a browser sends can be forged. This validates shape, clamps every
     number and rate-limits writes; it does not pretend to be cheat-proof, and a
     determined player can still POST a fake score. That is the right amount of
     effort for a fun board. Saves are per-key so one player cannot overwrite
     another's, and a save is capped at 64 KB.
   ============================================================================ */

const TOP_N = 25;                    // rows kept per map+mode
const SAVE_COOLDOWN_MS = 3000;       // one save per key per 3s
const SAVE_MAX_BYTES = 64 * 1024;
const NOT_FROM_THE_PAGE = ['nc_pro', 'nc_subscription', 'nc_trial', 'nc_cert_enrolled', 'nc_history'];
const MODES = ['easy', 'medium', 'hard', 'ranked'];

/* ---------------------------------------------------------------------------
   THE ALARM — the twin of the one in ai-worker.js
   ---------------------------------------------------------------------------
   THESE TWO COPIES MUST STAY IN STEP. The workers are deployed separately and
   by hand, so they cannot import from each other without a build step this
   repository deliberately does not have. Changing one means changing the
   other; the settings and the behaviour are identical on purpose.

   Read the long note in ai-worker.js for what a phone can actually be made to
   do. The short version: airplane mode cannot be beaten by anything, silent
   and Do Not Disturb can be, but only by an app that has been given
   permission to override them. Pushover priority 2 is the one this speaks.

   Secrets live on the Worker, never in this file — the repository is public.

     ALERT_PUSHOVER_TOKEN + ALERT_PUSHOVER_USER
     ALERT_WEBHOOK
   --------------------------------------------------------------------------- */
const ALERT_EVERY = 60 * 60;
const ALARM_MEM = new Map();

async function alarm(env, kind, detail) {
  try {
    const on = (env.ALERT_PUSHOVER_TOKEN && env.ALERT_PUSHOVER_USER) || env.ALERT_WEBHOOK;
    if (!on || !env.DB) return;
    /* Once an hour from this isolate, before KV is touched: a stranger
       hammering a door must not be able to spend the day's writes on it. */
    const told = ALARM_MEM.get(kind) || 0;
    if (Date.now() - told < ALERT_EVERY * 1000) return;
    ALARM_MEM.set(kind, Date.now());
    const seen = 'alm:' + kind;
    const n = (parseInt((await env.DB.get(seen)) || '0', 10) || 0) + 1;
    await env.DB.put(seen, String(n), { expirationTtl: ALERT_EVERY });
    if (n !== 1) return;
    const text = 'NovaClip: ' + kind + '\n' + detail +
                 '\n\nFurther hits this hour are counted, not re-sent.';
    if (env.ALERT_PUSHOVER_TOKEN && env.ALERT_PUSHOVER_USER) {
      await fetch('https://api.pushover.net/1/messages.json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          token: env.ALERT_PUSHOVER_TOKEN, user: env.ALERT_PUSHOVER_USER,
          title: 'NovaClip alarm', message: text,
          priority: '2', retry: '60', expire: '3600', sound: 'siren'
        })
      });
    }
    if (env.ALERT_WEBHOOK) {
      await fetch(env.ALERT_WEBHOOK, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'leaderboard-worker', kind, detail,
                               text, at: new Date().toISOString() })
      });
    }
  } catch (e) { /* an alarm must never break the request it was watching */ }
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-NC-Key',
  'Access-Control-Max-Age': '86400'
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS }
  });

const clampInt = (v, lo, hi) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
};

const keyFor = (map, mode) => 'board:' + map + ':' + mode;

function cleanMap(v) {
  const s = String(v || 'arena').toLowerCase();
  return /^[a-z0-9_-]{1,16}$/.test(s) ? s : 'arena';
}
function cleanMode(v) {
  const s = String(v || 'medium').toLowerCase();
  return MODES.includes(s) ? s : 'medium';
}
/* WHAT IS KEPT IS WHAT WOULD BE SEEN. Characters that draw nothing are not
   kept: control characters (they are also six characters each in the stored
   room), the marks that turn the direction of writing round, zero-width
   spaces, the blank Hangul letters. What was written backwards behind a
   right-to-left mark is kept the way it would have been drawn, so the screen
   reads the same words a person would. The joiners inside an emoji, and the
   mark that makes a heart red, stay: they are part of something visible. */
const UNSEEN = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/gu;
const shown = (v) => NC_CARE.flip(String(v == null ? '' : v).replace(/\t/g, ' ')).replace(UNSEEN, '');
/* A post or a reply: line breaks stay, nothing else that cannot be seen does. */
const said = (v) => shown(v).trim();
/* The picture by a name is one emoji. Eight characters of anything was room for
   "ig:rafi9". */
const cleanFace = (v) => { const s = String(v || '').slice(0, 16), m = s.match(/^(?:\p{Extended_Pictographic}|\p{RI}\p{RI})(?:\ufe0f|\p{EMod}|\u200d\p{Extended_Pictographic}\ufe0f?)*/u); return m ? m[0] : '\u2b50'; };
const whole = (c) => !/^[\ud800-\udfff]$/.test(c);
function cleanName(v) {
  // no control characters either, so a name cannot smuggle in newlines or escapes
  const s = shown(v).replace(/\n/g, '').trim();
  /* 24 letters, and an emoji is one letter: cut by length, the last one lost its second half. */
  return Array.from(s).filter(whole).slice(0, 24).join('').trim() || 'Anonymous';
}
/* Something was sent as a name and nothing of it can be seen. */
const blankName = (v) => String(v == null ? '' : v).trim() !== '' && !/[\p{L}\p{N}\p{S}\p{P}]/u.test(shown(v));
/* Two names a reader could not tell apart have one of these. A name with no
   letter in it (two flames, say) is only the same as itself. */
const nameKey = (v) => NC_CARE.see(v).replace(/[^\p{L}\p{N}]/gu, '') || shown(v).trim();
/* A NAME THAT SAYS "I WORK HERE". A reply signed "NovaClip Moderator" asking
   for a recovery code was stored and shown like any other. Nobody who works
   here needs one of these names to post, so nobody gets one, except an
   account that really is a moderator. Whole words, so "Modric" and "Admiral"
   are names; "novaclip" and "moderator" anywhere in it. */
const STAFF_NAME = /nova ?cl[il1]p|novatools|moderator|administrator|\b(?:mods?|admins?|adm[il1]n|staff?|helpdesk|customer service|petugas|pengurus|pengelola)\b/;
const staffName = (v) => NC_SCREEN.read(String(v == null ? '' : v).replace(/([a-z])([A-Z])/g, '$1 $2')).some((r) => STAFF_NAME.test(r));

/* Keys and codes come from crypto.getRandomValues, never Math.random: a save key
   guessable from the clock is not a key. The code alphabet drops I, O, 0 and 1,
   because someone is going to read it off one screen and type it into another. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomFrom(alphabet, n) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < n; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}
const newKey = () => randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 32);
const newCode = () => 'NOVA-' + randomFrom(CODE_ALPHABET, 4) + '-' + randomFrom(CODE_ALPHABET, 4);

/* ---- USERNAMES AND PASSWORDS ---------------------------------------------
   Added because they were asked for. The code-only account above still works
   and is still what an account without a profile uses — this sits beside it,
   it does not replace it. A registered account gets a code too, because a
   forgotten password with nothing behind it is an account nobody can reach.

   THE PASSWORD NEVER ARRIVES HERE

   The browser runs PBKDF2-SHA256 over the password 600,000 times and sends
   the 32 bytes that come out. This worker never sees the password itself, in
   a request body or a log line or anywhere else.

   That is not only a nicety. Cloudflare Workers get 10ms of CPU per request
   on the free plan, and 600,000 rounds of PBKDF2 is comfortably more than
   that — a server-side KDF here would either be killed mid-request or be
   turned down to an iteration count too low to be worth running. Moving it to
   the browser buys the full work factor on hardware that has time to spare,
   at the cost of half a second on the sign-in button.

   What is stored is SHA-256 over those bytes with the salt again. Fast, which
   is the point — it has to fit in the CPU budget — and safe to be fast,
   because the value it hashes is already the output of 600,000 rounds. An
   attacker holding this database still has to run the full PBKDF2 for every
   password they want to guess.

   WHAT IT IS NOT

   It is not a second factor, and it is not proof of who anybody is. Password
   plus username gets you the same 32-character key the code does. Say that to
   users rather than letting a password imply a protection it does not add. */
const PBKDF2_ROUNDS = 600000;
const USERNAME_RE = /^[a-z0-9](?:[a-z0-9._-]{1,18}[a-z0-9])$/;
const cleanUser = (v) => String(v || '').trim().toLowerCase();
const validUser = (v) => USERNAME_RE.test(v);
/* 64 hex characters: the browser sends PBKDF2 output, nothing else. */
const validAuth = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);

const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

async function sha256Hex(str) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)));
}

/* The salt a browser needs before it can derive anything — which means it has
   to be handed out BEFORE anyone has proved who they are.

   For a real account it is that account's stored salt. For a username nobody
   has taken it is HMAC(pepper, username): stable, so asking twice gives the
   same answer, and indistinguishable from a real one. Without that, "does
   this username exist" is a single unauthenticated request, and on a site
   whose users are mostly teenagers a list of who has an account here is
   exactly the thing not to publish.

   PEPPER is a Worker secret. With none set this still works and still hands
   out stable salts — it just uses a constant, so the fake salts are derivable
   by anybody with this file. /health says so out loud rather than leaving it
   to be discovered. */
async function saltFor(env, user) {
  const row = await env.DB.get('user:' + user, 'json');
  if (row && row.salt) return { salt: row.salt, rounds: row.rounds || PBKDF2_ROUNDS, real: true };
  const pepper = (env && env.PEPPER) || 'novaclip-unpeppered';
  return { salt: (await sha256Hex(pepper + '|salt|' + user)).slice(0, 32),
           rounds: PBKDF2_ROUNDS, real: false };
}

/* Compared byte by byte with no early return. A === on hex strings can stop at
   the first wrong character, and the time that takes is a hint. */
function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const validKey = (v) => typeof v === 'string' && /^[a-z0-9]{32}$/.test(v);
const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  .replace(/^NOVA/, '').slice(0, 8);

/* ---- recovery codes, handles, and keys that have been changed ------------ */
const cleanRecovery = (v) => {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NOVA/, '');
  return s.length === 16 ? s : '';
};
const cleanHandle = (v) => {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^NC[A-Z0-9]{8}$/.test(s) ? s : '';
};
const showHandle = (h) => h.slice(0, 2) + '-' + h.slice(2, 6) + '-' + h.slice(6);

/* Sixteen characters from an alphabet of thirty-two is eighty bits: long
   enough that the stored hash cannot be walked back by trying them all, which
   is not true of the eight-character code. */
/* `hold`: the one before goes on working until the page says that the new one is on the
   screen (recoverySeen). On mobile data the answer is sometimes lost, and then the only
   code somebody had written down was already dead. recof: is the newest first. */
async function newRecovery(env, code, hold) {
  const raw = randomFrom(CODE_ALPHABET, 16);
  const h = await sha256Hex('nc-recovery|' + raw);
  const old = String((await env.DB.get('recof:' + code)) || '').split(',').filter(Boolean);
  const all = hold ? [h].concat(old) : [h], gone = hold ? all.splice(3, all.length - 4) : old;
  await env.DB.put('rec:' + h, code);
  await env.DB.put('recof:' + code, all.join(','));
  for (const x of gone) await env.DB.delete('rec:' + x);
  return 'NOVA-' + raw.match(/.{4}/g).join('-');
}

async function recoverySeen(env, code) {
  const all = String((await env.DB.get('recof:' + code)) || '').split(',').filter(Boolean);
  if (all.length < 2) return;
  await env.DB.put('recof:' + code, all[0]);
  for (const x of all.slice(1)) await env.DB.delete('rec:' + x);
}

/* Made the first time it is needed, so an account that never uses the
   community costs nothing. Random, not worked out from the code: anything
   worked out from it could be worked back. */
async function handleOf(env, code) {
  const had = await env.DB.get('hof:' + code);
  if (had) return had;
  let h = '', tries = 0;
  do { h = 'NC' + randomFrom(CODE_ALPHABET, 8); } while (await env.DB.get('hnd:' + h) && tries++ < 5);
  await env.DB.put('hnd:' + h, code);
  await env.DB.put('hof:' + code, h);
  return h;
}

/* The code and its key, together. Nothing below believes a code alone. */
async function proves(env, body) {
  const code = cleanCode(body && body.code || '');
  const key = String(body && body.key || '');
  if (!code || !validKey(key)) return '';
  const owner = await env.DB.get('code:' + code);
  return owner && sameSecret(owner, key) ? code : '';
}

/* Which key replaced this one? Follows more than one change. Only ever used on
   this side: nobody holding an old key is told the new one. */
async function currentKey(env, key) {
  let k = key;
  for (let i = 0; i < 5; i++) {
    const next = await env.DB.get('rot:' + k);
    if (!next) break;
    k = next;
  }
  return k;
}

/* WHICH ACCOUNT DOES THIS KEY OPEN? A browser that signed in with a username
   made before 23 December 2026 has the key and not the code, and used to be
   given a new, empty account for the want of it. The answer is written down
   (k2c:) the first time it is found. Finding it means reading the codes one by
   one, and one request may only make so many reads, so a long search is handed
   back with the place it got to. */
const spell = (code) => 'NOVA-' + code.slice(0, 4) + '-' + code.slice(4);
async function codeForKey(env, key, cursor) {
  const known = await env.DB.get('k2c:' + key);
  if (known && (await env.DB.get('code:' + known)) === key) return { code: known };
  if (await env.DB.get('rot:' + key)) return { old: true };
  /* Asked on every page of the search, not only the first: a key nobody has,
     sent with the place of the last page, was given an account. */
  if (!(await env.DB.get('save:' + key))) return {};
  const page = await env.DB.list({ prefix: 'code:', limit: 800, ...(cursor ? { cursor } : {}) });
  for (let i = 0; i < page.keys.length; i += 50) {
    const names = page.keys.slice(i, i + 50).map((k) => k.name);
    const keys = await Promise.all(names.map((k) => env.DB.get(k)));
    const at = keys.indexOf(key);
    if (at >= 0) { const code = names[at].slice(5); await env.DB.put('k2c:' + key, code); return { code }; }
  }
  if (!page.list_complete) return { cursor: page.cursor };
  /* A save nobody's code points to. It gets a code; it does not get replaced. */
  let code = newCode();
  while (await env.DB.get('code:' + cleanCode(code))) code = newCode();
  code = cleanCode(code);
  await env.DB.put('code:' + code, key);
  await env.DB.put('k2c:' + key, code);
  return { code };
}

/* THE USERNAMES THAT OPEN AN ACCOUNT, looked up at this moment. Nothing keeps
   that list, so every username is read; `cursor` goes on where one request
   stopped. */
async function usernamesOf(env, code, cursor, most = 800) {
  const page = await env.DB.list({ prefix: 'user:', limit: most, ...(cursor ? { cursor } : {}) }), names = [];
  for (let i = 0; i < page.keys.length; i += 50) {
    const part = page.keys.slice(i, i + 50).map((k) => k.name);
    const rows = await Promise.all(part.map((k) => env.DB.get(k, 'json')));
    for (let j = 0; j < part.length; j++) {
      const row = rows[j]; if (!row) continue;
      if ((row.code || (await env.DB.get('k2c:' + row.key)) || '') === code) names.push({ name: part[j].slice(5), at: row.at || 0 });
    }
  }
  return { names, cursor: page.list_complete ? '' : page.cursor };
}

/* What the feed may say about a post. The code it is filed under is not on
   the list, and `mine` is worked out here because the page cannot.
   The channel is always said, because a post with none is in the lounge and
   the page should not have to know that. Tags are only sent when there are
   some: most posts have none, and the whole room goes out in one answer to a
   phone. */
/* The replies a reader is sent. The twenty a post may hold are counted from
   these: counting the hidden ones as well gave a thread that showed five
   replies and a box, and refused whatever was typed in it as the twenty-first. */
const showing = (p, gone) => (p.replies || []).filter((r) => r && !r.hidden && !(gone || []).includes(r.id) && !(gone || []).includes('by:' + r.code));
const threadFull = (p, gone) => showing(p, gone).length >= REPLIES_MAX || (p.replies || []).length >= REPLIES_MAX * 3;
const showPost = (p, me, gone) => {
  /* Replies go out inside their post, oldest first, and like the post they go
     out without the account they came from. One a moderator hid is not sent:
     the mark is on the reply itself as well as in the list of hidden ids,
     because that list only remembers the last five hundred. */
  /* TWO PEOPLE, ONE NAME. The second Budi in a thread used to be told to change
     their name. Both may answer now, and the one who came second is shown as
     "Budi (2)": also somebody who signs with the name of the post's writer, who
     is always the first and whose own replies are marked. */
  const who = new Map(), called = (m) => {
    const k = nameKey(m.name), list = who.get(k) || [];
    if (!list.includes(m.code)) { list.push(m.code); who.set(k, list); }
    const n = list.indexOf(m.code) + 1;
    return n > 1 && m.name !== 'Anonymous' ? m.name + ' (' + n + ')' : m.name;
  };
  called(p); (p.replies || []).forEach((r) => r && called(r));
  const replies = showing(p, gone)
    .map((r) => ({ id: r.id, name: called(r), text: r.text, at: r.at, ...(r.code === p.code ? { op: true } : {}), ...(me && r.code === me ? { mine: true } : {}) }));
  return { id: p.id, name: p.name, face: p.face, text: p.text, at: p.at,
           channel: cleanChannel(p.channel),
           ...(p.tags && p.tags.length ? { tags: p.tags } : {}),
           ...(replies.length ? { replies } : {}),
           ...(me && p.code === me ? { mine: true } : {}) };
};

/* A friends list as its owner may see it. Rows written before handles existed
   get one now, and the list is written back once so it is not done again. */
async function showFriends(env, listKey, list) {
  let changed = false;
  for (const f of list) if (!f.h) { f.h = await handleOf(env, f.code); changed = true; }
  if (changed) await env.DB.put(listKey, JSON.stringify(list));
  return list.map((f) => ({ id: showHandle(f.h), name: f.name, face: f.face, at: f.at }));
}

/* ---- WHO OWNS A NAME ------------------------------------------------------
   A name is claimed by whoever first posts under it, and after that only they
   may use it. Without that, the boards key rows by name and anybody can
   overwrite anybody — including by typing a real YouTube channel's title.

   THE BUG THIS REPLACES, BECAUSE IT IS WORTH REMEMBERING

   The claim was stored as `claimant || 'anon:' + ip` and then compared against
   `claimant` — which is null for anybody without an account key. So the stored
   owner was "anon:1.2.3.4" and the next comparison was against null, they were
   not equal, and the answer was 409.

   An anonymous player could post exactly ONE score under a name, ever, and was
   then locked out of their own name with "that name belongs to another
   player". It had been live on the arena board the whole time. A test that
   posted the same three names to a second game is what surfaced it.

   Now the anonymous identity is the thing compared, not null. And somebody who
   played anonymously and later signs in keeps their name rather than losing it
   to their own earlier self — the claim upgrades from the IP to the account
   key when the same IP presents one. */
/* `who` is the hashed visitor tag; `rawIp` is passed ONLY to recognise records
   written by the version of this worker that stored the address itself, and is
   never written anywhere. See the legacy branch below.

   An anonymous hold on a name now lapses. A name claimed from a browser with no
   account is somebody who may never come back, and holding their address hash
   against that name forever — to keep a stranger off a word — is storing data
   about a child for no reason that survives being said out loud. Ninety days is
   long enough to cover a school term's worth of returning to a game. A hold
   backed by an actual account does not expire, because that record is the
   account key they already gave us. */
const ANON_NAME_TTL = 90 * 24 * 60 * 60;

async function nameOwner(env, name, key, who, rawIp) {
  const nameKey = 'name:' + String(name).toLowerCase();
  const mine = validKey(key);
  const claimant = mine ? key : 'anon:' + who;
  const owner = await env.DB.get(nameKey);

  if (!owner) {
    await env.DB.put(nameKey, claimant, mine ? {} : { expirationTtl: ANON_NAME_TTL });
    return { ok: true };
  }
  if (owner === claimant) return { ok: true };
  /* Claimed with a key that has been changed since: still the same person. */
  if (mine && validKey(owner) && (await currentKey(env, owner)) === key) {
    await env.DB.put(nameKey, key);
    return { ok: true };
  }

  /* LEGACY RECORDS, UPGRADED IN PLACE RATHER THAN BROKEN.
     Every name claimed before this change is stored as 'anon:<the address>'.
     Left alone, the hashed tag would not match it and the rightful holder would
     be told their own name belongs to another player — the exact bug the comment
     above this function describes, reintroduced by the fix for it. So the old
     form is recognised once, and immediately rewritten to the hash (or to the
     account key), which also means the stored addresses drain out of KV as
     people come back rather than sitting there until someone remembers. */
  if (owner === 'anon:' + rawIp) {
    await env.DB.put(nameKey, claimant, mine ? {} : { expirationTtl: ANON_NAME_TTL });
    return { ok: true };
  }

  // an anonymous claim from this same visitor, now with an account behind it
  if (mine && owner === 'anon:' + who) {
    await env.DB.put(nameKey, key);
    return { ok: true };
  }
  return { ok: false };
}

/* ---------------------------------------------------------------------------
   THE VISITOR TAG, AND WHY THE RAW ADDRESS STOPPED BEING STORED
   ---------------------------------------------------------------------------
   This worker used to write 'anon:' + the caller's IP address straight into KV:
   as the owner of a claimed leaderboard name, with no expiry, and as part of
   every rate-limit key. An IP address is personal data, these are mostly
   children's, and privacy.html said in as many words that what the server holds
   is "nothing that identifies you". That was not true, and a policy that has
   drifted from the software is the one kind of policy that is worse than none.

   So the address is now hashed the moment it arrives and only the hash is
   stored. The hash is keyed with the same PEPPER secret saltFor() uses, so
   without that secret it cannot be walked back to an address even by somebody
   holding the whole KV namespace — and with it, the same visitor still produces
   the same tag, which is all the two callers actually needed.

   Truncated to 24 hex characters: 96 bits, far past collision territory for the
   number of people who will ever play this, and short enough to read in a KV
   listing when something is being debugged.
   --------------------------------------------------------------------------- */
/* ONE HOME IS ONE ADDRESS. A connection with IPv6 has at least a /64 of them and
   can use a new one for every request, so each limit per address was a limit on
   nobody who had noticed. The first half is the connection. The same function is
   in ai-worker.js. */
function netOf(ip) {
  ip = String(ip || '').trim().toLowerCase();
  if (ip.indexOf(':') < 0) return ip || 'unknown';
  const v4 = /:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (v4) return v4[1];
  const half = ip.split('%')[0].split('::'), a = half[0] ? half[0].split(':') : [], b = half[1] ? half[1].split(':') : [];
  const all = half.length > 1 ? a.concat(new Array(Math.max(0, 8 - a.length - b.length)).fill('0'), b) : a;
  return all.slice(0, 4).map(x => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}

/* ---------------------------------------------------------------------------
   NOBODY GETS TO USE UP EVERYBODY'S DAY
   ---------------------------------------------------------------------------
   1,000 writes a day, for the whole site. Several things a signed-in person can
   do had no limit at all, or one of a second or two: a script making groups, or
   telling the server it is 14, then 15, then 14, had them all in minutes, and
   then nobody anywhere could save. A limit per route is a limit somebody
   forgets on the next route, so this one is on the writing itself.

   Every write a request makes is counted, on the account and on the connection.
   Past its share, an account is told so until midnight UTC and nothing it sends
   is written. The things nobody may be shut out of (signing in, a password, a
   parent's rules, a report, deleting the account) have a second share that the
   others cannot touch.

   Counted in METER when it is bound. Without it, in this copy's memory, and one
   note is written when somebody reaches the end, so the other copies know.
   --------------------------------------------------------------------------- */
const DAY_ACCOUNT = 120, DAY_CONNECTION = 400, DAY_KEPT_BACK = 60;
/* AN ADDRESS IS NOT A PERSON (R4ACC-03). A school, or a whole mobile network in
   Indonesia, is one address, and one person there could use its share up on
   purpose: then nobody on it could read the feed, save, or ask for the AI until
   the next day. So the address share is for what has no account behind it, and
   for accounts made today (or making a hundred would be the way round). An
   account from before today spends its own share. Only when the whole site is
   near the end of its day (DAY_SITE of the 1,000) is a busy address held back
   again, and nothing is ever refused for only being read. */
const DAY_SITE = 700;
const DAY_READS = /^\/(me|feed|friends|groups|ai\/token|account\/state|academy\/(item|profile|mine|standing)|parent\/email\/state|coins\/balance|age\/standing)$/;
/* Taking your own post or reply down is on this list: it is the safe direction,
   and an account that has used its day could not take back what it had said. */
const DAY_VITAL = /^\/(account\/(login|password|rotate|delete|names|register|state)|parent\/.*|report|appeal|age\/pass\/use|post\/delete|post\/reply\/delete)$/;
/* Signed by another worker, or the owner's own: not a person's share. */
const DAY_FREE = /^\/(entitlement\/sync|kid\/webhook|admin\/.*|mod\/.*|age\/pass\/mint)$/;
const DAY_SEEN = new Map();
const today = () => new Date().toISOString().slice(0, 10);
function toMidnight() { return Math.max(60, Math.ceil((Date.parse(today() + 'T24:00:00Z') - Date.now()) / 1000)); }
/* THE DAY WHERE THE PERSON IS, for what is counted "a day" and for a date on paper.
   Midnight UTC is seven in the morning in Jakarta: "tomorrow" was still closed at
   half past six. The zone a parent set, or the one Cloudflare sees. */
function localDay(rules, request) {
  const tz = cleanZone(rules && rules.tz) || cleanZone(request && request.cf && request.cf.timezone) || 'UTC';
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now());
}
async function dayRecord(env, key) {
  const now = Date.now();
  let r = DAY_SEEN.get(key);
  if (!r || r.day !== today()) { r = { day: today(), n: 0, read: 0 }; DAY_SEEN.set(key, r); }
  if (DAY_SEEN.size > 5000) for (const [k, x] of DAY_SEEN) if (x.day !== r.day || DAY_SEEN.size > 6000) DAY_SEEN.delete(k);
  if (now - r.read > 5 * 60 * 1000) {
    r.read = now;
    try {
      const n = env.METER ? await dayAdd(env, key, 0) : Number(await env.DB.get('wl:' + r.day + ':' + key)) || 0;
      r.n = Math.max(r.n, n);
    } catch (e) {}
  }
  return r;
}
async function dayAdd(env, key, n) {
  const r = await env.METER.get(env.METER.idFromName('day:' + today() + ':' + key)).fetch('https://meter/', { method: 'POST', body: JSON.stringify({ add: n, ttl: toMidnight() }) });
  return (await r.json()).v;
}
/* [key, share, when] for this request, or nothing for the ones that are exempt.
   'tight' is a share that only holds once the site is near its end; 'count' is
   only counted. `signed` is the account that proved itself, `fresh` that it was
   made today. */
function dayShares(path, code, who, signed, fresh) {
  if (DAY_FREE.test(path)) return [];
  const more = DAY_VITAL.test(path) ? DAY_KEPT_BACK : 0;
  const mine = signed && code ? [['a:' + code, DAY_ACCOUNT + more]] : [];
  return mine.concat(signed && !fresh ? [] : [['c:' + who, DAY_CONNECTION + more]],
    [['n:' + who, DAY_CONNECTION + more, 'tight'], ['all', DAY_SITE, 'count']]);
}
async function dayUsedUp(env, shares) {
  let site = -1;
  for (const [key, most, when] of shares) {
    if (when === 'count' || (await dayRecord(env, key)).n < most) continue;
    if (when === 'tight') {
      if (site < 0) site = (await dayRecord(env, 'all')).n;
      if (site < DAY_SITE) continue;
    }
    return key[0] === 'a' ? 'account' : 'connection';
  }
  return '';
}
async function daySpend(env, shares, n) {
  for (const [key, most] of shares) {
    const r = await dayRecord(env, key), was = r.n;
    r.n += n;
    try {
      if (env.METER) r.n = Math.max(r.n, await dayAdd(env, key, n));
      /* one note at each of the two ends: the ordinary share and the kept one */
      else for (const end of [most, most + DAY_KEPT_BACK]) if (was < end && r.n >= end) { await env.DB.put('wl:' + r.day + ':' + key, String(r.n), { expirationTtl: toMidnight() }); break; }
    } catch (e) {}
  }
}
/* The same database, counting what is written to it. A shared row that is written
   by an ordinary put() goes through ROWS all the same, so that no route can leave
   the two out of step (see ROWS THAT MANY PEOPLE WRITE). */
function countedDB(db, tally, rows) {
  const raw = { put: (...a) => { tally.n++; return db.put(...a); }, delete: (...a) => { tally.n++; return db.delete(...a); } };
  const whole = (key, text) => changeRow({ DB: out, ROWS: rows }, key, () => text);
  const out = { get: (...a) => db.get(...a), list: (...a) => db.list(...a), raw,
           getWithMetadata: typeof db.getWithMetadata === 'function' ? (...a) => db.getWithMetadata(...a) : undefined,
           put: (k, v, o) => rows && SHARED_ROW.test(k) ? whole(k, String(v)) : raw.put(...(o === undefined ? [k, v] : [k, v, o])),
           delete: (k) => rows && SHARED_ROW.test(k) ? whole(k, null) : raw.delete(k) };
  return out;
}

/* ---------------------------------------------------------------------------
   ROWS THAT MANY PEOPLE WRITE
   ---------------------------------------------------------------------------
   A room, the moderators' list, a teacher's totals: each is one KV value that is
   read, changed and written back whole. KV may show another place a copy up to a
   minute old, so of two people who did that at the same time the second undid the
   first, and both had been told it was done.

   changeRow(env, key, fn, holds) is the only way such a row is changed.
     fn(text)     gets the row as text (null when there is none) and gives back the
                  new text, null to delete it, or undefined to leave it alone. It
                  can be run again, on a newer copy, so it changes nothing else
                  but its own variables.
     holds(text)  says whether the change is in there.
   change() is the same with the JSON read and written for you.

   ROWS bound      (a Durable Object, free plan, see wrangler.server.toml) one
                   object per row, and it holds the row. A change is handed in with
                   the number of the copy it was made from; when somebody was
                   faster it is made again on the newer one. KV is still written
                   after every change, with that number beside it, so everything
                   that reads KV, and every backup of it, goes on working.
   ROWS not bound  KV alone, as before, and a look a moment later: a change that is
                   not there any more is made again.

   SWITCHING IT ON OR OFF LOSES NOTHING. An object that starts takes the row from
   KV; a KV copy without a number was written while ROWS was off, so it is the
   newer one. A write KV refused (its 1,000 a day were used up) is kept in the
   object and brought to KV later.
   --------------------------------------------------------------------------- */
const SHARED_ROW = /^(?:feed:.+|mod:(?:queue|hidden|log|thanks)|inbox|barred|lstidx|(?:lst|buyers|wal|earn|tstats|grp|mygrp|fr|frq|no|news):.+)$/;
const JUST_GONE = new Map();       /* ids taken away a moment ago: not to be put back by the look afterwards */
const gone1 = (id) => { JUST_GONE.set(id, Date.now()); if (JUST_GONE.size > 500) for (const [k, t] of JUST_GONE) if (Date.now() - t > 60000 || JUST_GONE.size > 1000) JUST_GONE.delete(k); };
/* Long enough for KV, which takes one write a second for a key. Without a worker
   that can go on after its answer (the tests) there is nobody to wait for. */
const pause = (env, ms) => new Promise((ok) => setTimeout(ok, env.later ? ms : ms / 40));
async function askRow(env, name, q) {
  const r = await env.ROWS.get(env.ROWS.idFromName(name)).fetch('https://rows/', { method: 'POST', body: JSON.stringify(q) });
  if (!r.ok) throw new Error('the shared rows could not be reached (' + r.status + ')');
  return r.json();
}
async function changeRow(env, key, fn, holds) {
  if (env.ROWS) {
    let at = await askRow(env, key, { key });
    for (let i = 0; i < 60; i++) {
      const next = await fn(at.row);
      if (next === undefined || next === at.row) return at.row;
      const got = await askRow(env, key, { key, base: at.v, row: next });
      if (!got.clash) {
        /* From here, so that whoever wrote it sees it at once. */
        try {
          const db = env.DB.raw || env.DB;
          if (next === null) await db.delete(key); else await db.put(key, next, { metadata: { v: got.v } });
          await askRow(env, key, { key, ack: got.v });
        } catch (e) { /* the object brings it to KV later */ }
        return next;
      }
      at = got;
    }
    throw new Error('too many people at once');
  }
  const write = (text) => text === null ? env.DB.delete(key) : env.DB.put(key, text);
  const was = await env.DB.get(key), next = await fn(was);
  if (next === undefined || next === was) return was;
  await write(next);
  let last = next;
  const look = async () => {
    for (let i = 0; i < 6; i++) {
      await pause(env, 1000 + Math.random() * 1500);
      try {
        const now = await env.DB.get(key);
        if (holds(now)) return;
        const again = await fn(now);
        if (again === undefined || again === now) return;
        await write(again); last = again;
      } catch (e) {}
    }
  };
  if (holds) { if (env.later) env.later(look()); else await look(); }
  return last;
}
const readRow = (text) => { try { return text == null ? null : JSON.parse(text); } catch (e) { return null; } };
async function change(env, key, fn, holds) {
  return readRow(await changeRow(env, key, async (t) => { const n = await fn(readRow(t)); return n === undefined ? undefined : n === null ? null : JSON.stringify(n); }, holds && ((t) => holds(readRow(t)))));
}
/* The row as it is this second, for the few places where a minute old is wrong. */
const freshRow = async (env, key) => env.ROWS ? readRow((await askRow(env, key, { key })).row) : env.DB.get(key, 'json');
/* Everything out of a list that `keep` does not want to keep. */
const thin = (env, key, keep) => change(env, key, (l) => { const left = (l || []).filter(keep); return left.length === (l || []).length ? undefined : left; }, (l) => (l || []).every(keep));
/* THE FIRST ONE GETS IT. True for one asker only, and for the same one again.
   null: nobody can say (ROWS is not bound), and the caller looks a moment later
   whether what it wrote is still there. */
async function claim(env, name, by, seconds = 300) {
  return env.ROWS ? (await askRow(env, 'claim:' + name, { claim: by, ttl: seconds })).ok : null;
}

/* One shared row, changed in one place in the world. Bound as ROWS. */
export class Rows {
  constructor(state, env) { this.state = state; this.env = env; this.cur = null; }
  async load(key) {
    const st = this.state.storage, own = await st.get('row');
    if (own && (own.dirty || Date.now() - own.at < 120000)) { this.cur = own; return; }
    const kv = await this.env.DB.getWithMetadata(key), text = kv && kv.value != null ? kv.value : null;
    /* No number beside it: written while ROWS was off, or before it existed. */
    this.cur = own && text !== null && kv.metadata && kv.metadata.v ? own
      : { key, v: own ? own.v + 1 : 1, row: text, at: 0, dirty: false };
  }
  async fetch(request) {
    const q = await request.json(), st = this.state.storage, now = Date.now(), say = (x) => new Response(JSON.stringify(x));
    if (q.claim) {
      const c = await st.get('claim');
      if (c && c.until > now && c.by !== q.claim) return say({ ok: false });
      await st.put('claim', { by: q.claim, until: now + q.ttl * 1000 }); await st.setAlarm(now + q.ttl * 1000 + 1000);
      return say({ ok: true });
    }
    if (!this.cur) await this.state.blockConcurrencyWhile(async () => { if (!this.cur) await this.load(q.key); });
    if (q.ack) {
      /* In KV, and nobody else was writing at the same time: nothing is left to do. */
      if (q.ack === this.cur.v && this.cur.dirty && !this.cur.busy) { this.cur = { ...this.cur, dirty: false }; await st.put('row', this.cur); await st.deleteAlarm(); }
      return say({ ok: true });
    }
    if (!('base' in q)) return say({ v: this.cur.v, row: this.cur.row });
    if (q.base !== this.cur.v) return say({ clash: true, v: this.cur.v, row: this.cur.row });
    /* Two writes close together can reach KV in the wrong order, so then the last
       word there is this object's (alarm). */
    this.cur = { key: q.key, v: Math.max(now, this.cur.v + 1), row: q.row, at: now, dirty: true, busy: this.cur.dirty || now - this.cur.at < 5000 };
    const v = this.cur.v;
    await st.put('row', this.cur); await st.setAlarm(now + 5000);
    return say({ v });
  }
  async alarm() {
    const st = this.state.storage, own = this.cur || await st.get('row');
    if (!own) return st.deleteAll();
    if (!own.dirty) return;
    try {
      if (own.row === null) await this.env.DB.delete(own.key); else await this.env.DB.put(own.key, own.row, { metadata: { v: own.v } });
    } catch (e) { await st.setAlarm(Date.now() + 10 * 60000); return; }
    if (this.cur && this.cur.v !== own.v) return;      /* changed meanwhile, and that set an alarm of its own */
    if (own.row === null) { this.cur = null; return st.deleteAll(); }
    this.cur = { ...own, dirty: false, busy: false };
    await st.put('row', this.cur);
  }
}

async function visitorHash(env, ip) {
  const pepper = (env && env.PEPPER) || 'novaclip-unpeppered';
  return (await sha256Hex(pepper + '|visitor|' + netOf(ip))).slice(0, 24);
}

/* ---------------------------------------------------------------------------
   RATE LIMITS, AND WHAT THEY COST
   ---------------------------------------------------------------------------
   The free plan allows 1,000 KV writes a day for everything together. The live
   server ran out on 19 December 2026, and until midnight UTC nothing could be
   saved. After that the ordinary limits moved into memory, but the ones that
   guard a secret still wrote a key on EVERY try — two for a login. So about
   five hundred wrong passwords from anywhere were enough to stop saving for
   everybody. A limiter that can be used to break the thing it protects is
   worse than none.

   Now:
     METER bound     (a Durable Object, free plan, see wrangler.server.toml)
                     the guarded buckets are counted there: exact, the same in
                     every data centre, and no KV write at all.
     METER not bound they are counted in this isolate's memory, and only when
                     one passes its allowance is a lock written to KV, once,
                     for ten minutes. A thousand tries cost a handful of
                     writes.
   Everything else stays in memory: it holds a burst from one connection,
   which is all a save cooldown is for.
   --------------------------------------------------------------------------- */
const RL_MEM = new Map();
const RL_STRICT = /^(login|loginip|pw|reg|acct|pmail|pmailto|cert|agepass|kidclaim|resolve|recov|rotate|owner|codeof|pinhit):/;
/* An address can be a whole school or a mobile network, a username is one
   person. So the address buckets are allowed a great many more. */
const RL_WIDE = /^(loginip|reg|acct|kidclaim):/;
const RL_LOCK_MS = 10 * 60 * 1000;
const RL_TRIES = new Map();
async function rateLimited(env, bucket, ms) {
  const now = Date.now();
  const last = RL_MEM.get(bucket);
  if (last && now - last < ms) return true;
  if (RL_STRICT.test(bucket)) {
    const most = RL_WIDE.test(bucket) ? 120 : 12;
    if (env.METER && typeof env.METER.idFromName === 'function') {
      try {
        const r = await env.METER.get(env.METER.idFromName(bucket)).fetch('https://meter/', {
          method: 'POST', body: JSON.stringify({ gap: ms, most, over: RL_LOCK_MS }) });
        if ((await r.json()).stop) return true;
        RL_MEM.set(bucket, now);
        return false;
      } catch (e) { /* counted below instead */ }
    }
    let t = RL_TRIES.get(bucket);
    if (!t || now - t.from > RL_LOCK_MS) { t = { n: 0, from: now, locked: 0 }; RL_TRIES.set(bucket, t); }
    if (t.locked > now) return true;
    if (t.n === 0 || t.n % 6 === 0) {
      let until = 0;
      try { until = Number(await env.DB.get('rl:' + bucket)) || 0; } catch (e) {}
      if (until > now) { t.locked = until; return true; }
    }
    if (++t.n > most) {
      t.locked = now + RL_LOCK_MS;
      try { await env.DB.put('rl:' + bucket, String(t.locked), { expirationTtl: RL_LOCK_MS / 1000 }); } catch (e) {}
      return true;
    }
    if (RL_TRIES.size > 5000) { for (const [k, x] of RL_TRIES) if (now - x.from > RL_LOCK_MS) RL_TRIES.delete(k); }
  }
  RL_MEM.set(bucket, now);
  if (RL_MEM.size > 5000) {
    for (const [k, t] of RL_MEM) if (now - t > 120000) RL_MEM.delete(k);
  }
  return false;
}

/* So many in so long, and then the seconds to wait. In this isolate's memory: for
   things a person may do quickly a few times, like reporting three posts. */
const BURSTS = new Map();
function burst(bucket, most, ms) {
  const now = Date.now(), had = (BURSTS.get(bucket) || []).filter((t) => now - t < ms);
  if (had.length >= most) return Math.max(1, Math.ceil((ms - (now - had[0])) / 1000));
  BURSTS.set(bucket, had.concat(now));
  if (BURSTS.size > 5000) for (const [k, l] of BURSTS) if (now - l[l.length - 1] > ms) BURSTS.delete(k);
  return 0;
}

/* The wait goes, the try stays counted: for something that then did not happen. */
async function rateUndo(env, bucket) {
  RL_MEM.delete(bucket);
  if (env.METER && typeof env.METER.idFromName === 'function') {
    try { await env.METER.get(env.METER.idFromName(bucket)).fetch('https://meter/', { method: 'POST', body: JSON.stringify({ undo: true }) }); } catch (e) {}
  }
}

/* One bucket, counted in one place in the world. Bound as METER. */
export class Meter {
  constructor(state) { this.state = state; }
  async fetch(request) {
    const { gap, most, over, add, ttl, undo } = await request.json();
    const st = this.state.storage, now = Date.now();
    /* a plain count, for a day's share */
    if (typeof add === 'number') {
      const was = Number(await st.get('n')) || 0;
      if (add) { await st.put('n', was + add); if (!was) await st.setAlarm(now + (ttl || 86400) * 1000 + 1000); }
      return new Response(JSON.stringify({ v: was + add }));
    }
    let c = await st.get('c');
    if (undo) { if (c) { c.last = 0; await st.put('c', c); } return new Response('{}'); }
    if (!c || now - c.from > over) c = { n: 0, from: now, last: 0 };
    const stop = now - c.last < gap || c.n >= most;
    if (!stop) { c.n++; c.last = now; await st.put('c', c); await st.setAlarm(c.from + over + 1000); }
    return new Response(JSON.stringify({ stop }));
  }
  async alarm() { await this.state.storage.deleteAll(); }
}


/* ===========================================================================
   CERTIFICATES THAT CANNOT BE FAKED BY TYPING ONE
   ===========================================================================
   A certificate is a Word file or a PDF, and anybody can edit one. Nothing
   printed on a document can stop that — not a watermark, not a password on
   the file, not a pattern behind the text. What CAN be done is to make a
   forgery fail the moment somebody checks it, and that is what this is.

   HOW IT WORKS

   The number on a certificate is not a serial anybody can invent: it is
   HMAC-SHA256 over the holder’s name, the tier and the date of issue, keyed
   with a secret that exists only on this worker. Change the name on the
   document and the number no longer matches it. Invent a number and it belongs
   to nobody. Neither can be worked out from the certificate, from this file,
   or from anything in the browser, because the key is not in any of them.

   Anyone — a parent, a school, an employer — reads the number off the
   certificate, types it into novaclip.org/verify.html (or scans the QR code,
   which goes to the same place) and gets back the name, the tier and the date
   that number was issued against. If those do not match the document in their
   hand, the document is not ours.

   WHAT IT DOES NOT CLAIM

   It does not stop anybody printing a copy of a REAL certificate — a copy of
   a genuine credential is genuine, and that is as true of a degree as it is of
   this. It does not prove the person holding it is the person named on it;
   nothing about a paper certificate ever has. And the requirements below are
   checked against this account’s own saved progress, which the browser wrote,
   so it proves what NovaClip recorded rather than what a child actually did.
   Said plainly because the alternative is implying a guarantee that is not
   there.

   THE SECRET
   Settings -> Variables and Secrets -> Add -> Secret, called CERT_SECRET, any
   long random string. Without it this worker refuses to issue rather than
   signing with a default, because a signature everybody can compute is not a
   signature — /health says which state it is in.

   SET IT ONCE AND DO NOT CHANGE IT. Every number already issued was derived
   from the key that was in place at the time, and verification recomputes it:
   replace the key and every certificate ever issued stops verifying, with no
   way to re-sign the documents already in people's hands. That is true of any
   signing key and it is worth knowing before rather than after. If it is ever
   genuinely compromised, changing it IS the right move — it invalidates the
   forgeries too — but it is a decision about every certificate at once.
   ========================================================================== */

/* The same three tiers nova.js checks in CERT_REQS, and the same numbers.
   DUPLICATED ON PURPOSE AND A RISK WORTH NAMING: the browser decides when to
   ASK for a certificate, this file decides whether to SIGN one, and a copy
   that cannot be edited from the browser is the whole point. If a requirement
   changes in nova.js it has to change here too, or a learner meets the new bar
   and is refused at the door. */
const CERT_TIERS = {
  'Basic Certificate': {
    code: 'BA', pts: 150,
    skills: { yt_connect: 1, edit_export: 3, trend_scan: 3, ai_ask: 5, idea_save: 2, focus: 1 }
  },
  'Advanced Certificate': {
    code: 'AD', pts: 600,
    skills: { yt_connect: 1, edit_export: 10, trend_scan: 10, idea_save: 5, analytics: 5,
              ai_ask: 15, focus: 3, editing: 3, community: 1, reaction: 1 }
  },
  'Master Certificate': {
    code: 'MA', pts: 1500,
    skills: { yt_connect: 1, edit_export: 25, trend_scan: 20, idea_save: 15, analytics: 15,
              ai_ask: 30, focus: 8, editing: 10, community: 3, reaction: 3, aim: 3 }
  }
};
const CERT_BY_CODE = { BA: 'Basic Certificate', AD: 'Advanced Certificate', MA: 'Master Certificate' };

/* A name is printed on a credential, so it is cleaned hard: no control
   characters, no markup, 48 characters, and nothing that could be mistaken for
   a second line. */
function cleanHolder(v) {
  const s = String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
  return s || 'NOVACLIP CREATOR';
}

async function hmacHex(secret, msg) {
  const k = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)));
}

/* NC-BA-XXXX-XXXX-XXXX. Twelve characters of the signature in the same
   alphabet the recovery codes use — no I, O, 0 or 1, because somebody is
   going to read this off a printed page and type it into a phone. Sixty bits,
   which is not guessable, and every character of it comes from the key. */
function certSerial(tierCode, sigHex) {
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += CODE_ALPHABET[parseInt(sigHex.slice(i * 2, i * 2 + 2), 16) % CODE_ALPHABET.length];
  }
  return 'NC-' + tierCode + '-' + out.slice(0, 4) + '-' + out.slice(4, 8) + '-' + out.slice(8, 12);
}
function cleanSerial(v) {
  const s = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = s.match(/^NC(BA|AD|MA)([A-Z0-9]{12})$/);
  return m ? 'NC-' + m[1] + '-' + m[2].slice(0, 4) + '-' + m[2].slice(4, 8) + '-' + m[2].slice(8, 12) : '';
}

/* PROGRESS, COUNTED A DAY AT A TIME. The page keeps the counters, and a page
   can be edited: 25 exports used to be a number somebody typed. This does not
   prove an export happened, nothing on this server can, but it only credits so
   much in one day, so a certificate cannot be typed into existence in a
   minute. What an account had already saved when this began is credited as it
   stood. Kept inside the save, so it costs no writes of its own. */
const LED_DAY = { pts: 700, ai_ask: 20 };
const LED_SKILL_DAY = 10;
function credit(led, was, data) {
  const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : 0; };
  const read = (d) => {
    let sk = {};
    try { sk = JSON.parse((d || {}).nc_skills || '{}') || {}; } catch (e) {}
    const out = { pts: Math.max(num((d || {}).nc_points_lifetime), num((d || {}).nc_points)) };
    for (const id in CERT_TIERS['Master Certificate'].skills) out[id] = num(sk[id]);
    return out;
  };
  const day = new Date(Date.now()).toISOString().slice(0, 10);
  const l = led && led.c ? { d: led.d, c: { ...led.c }, g: { ...led.g } } : { d: day, c: read(was), g: {} };
  if (l.d !== day) { l.d = day; l.g = {}; }
  const now = read(data);
  for (const k in now) {
    const add = Math.min(now[k] - (l.c[k] || 0), (LED_DAY[k] || LED_SKILL_DAY) - (l.g[k] || 0));
    if (add > 0) { l.c[k] = (l.c[k] || 0) + add; l.g[k] = (l.g[k] || 0) + add; }
  }
  return l;
}
const rowHas = (d) => !!(d && (d.nc_points || d.nc_points_lifetime || d.nc_skills));
function credited(row) {
  if (!row || !row.led || !row.led.c) return (row && row.data) || {};
  const { pts, ...skills } = row.led.c;
  return { nc_points_lifetime: pts, nc_skills: JSON.stringify(skills) };
}

/* What is still missing for a tier, read from the account's own saved
   progress. Returns [] when the certificate is earned. */
function certMissing(data, tier) {
  const req = CERT_TIERS[tier];
  const miss = [];
  const num = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : 0; };
  const life = Math.max(num((data || {}).nc_points_lifetime), num((data || {}).nc_points));
  if (life < req.pts) miss.push({ what: 'points', have: life, need: req.pts });
  let skills = {};
  try { skills = JSON.parse((data || {}).nc_skills || '{}') || {}; } catch (e) {}
  for (const id in req.skills) {
    const got = num(skills[id]);
    if (got < req.skills[id]) miss.push({ what: id, have: got, need: req.skills[id] });
  }
  return miss;
}

/* ===========================================================================
   THE SOCIAL LAYER — comments, friends, groups, and the suspension that
   actually holds
   ===========================================================================
   WHY ANY OF THIS IS SERVER-SIDE. nova.js already has ncModerate() and
   ncSuspend(), and the comment at the top of that block is honest about the
   problem: a browser-only ban is cleared by wiping local storage. For a
   personal points total that does not matter. For something other people read,
   it is the whole ballgame — the one person you actually need to stop is
   exactly the one who will open dev tools.

   So the rules live here, where the user cannot reach them:

     - the word list is checked again on arrival, whatever the page sent
     - spam is measured from what the server saw, not what the client admits to
     - the suspension is a KV key against the account, so clearing the browser
       does nothing and a fresh browser with the same code is still suspended
     - every write checks it first

   The client keeps its copy of the check purely so the writer gets told before
   they press post. It is a courtesy, not a control.
=========================================================================== */

const SUSPEND_DAYS = 2;
const SUSPEND_MS = SUSPEND_DAYS * 24 * 60 * 60 * 1000;

/* THE WORD RULES. The same block as moderation-rules.js, which says how it
   works and what each kind means; tests/moderation.test.mjs keeps the two the
   same. This copy is the one that decides. */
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
const screen = NC_SCREEN;

/* ---------------------------------------------------------------------------
   WHAT HAPPENS WHEN SOMETHING IS STOPPED — ONE RULE, SAID THE SAME EVERYWHERE

     1. The message is not posted, and the writer is told which kind it was.
     2. Swearing, a phone number or an app name, and flooding: that is all.
     3. Abuse, sexual messages and grooming are counted. The first two in
        thirty days are warnings; the third pauses posting for two days.
     4. A pause is a pause from other people, not from NovaClip: the editor,
        the parent pages and reporting go on working. It can be appealed, once,
        to a person.

   It used to be two days for the first swear word, and the word list thought
   "Fatima" was one.

   BEHIND THE WORDS, A MODEL. No list catches everything: on sentences it had
   never seen this one stopped about six hostile ones in ten. With a Workers AI
   binding called AI on this worker (free, 10,000 units a day), Llama Guard
   reads what the words let through, and what it does not like is held for a
   moderator instead of posted. Without the binding the words are all there is,
   and /health says so.
   ------------------------------------------------------------------------ */
const WARN_DAYS = 30, WARN_MAX = 3;
const STOP_SAYS = {
  swear: 'No swearing here. Change it and post again.',
  contact: 'Phone numbers, addresses and private apps cannot be shared here. It keeps strangers away from people\'s real lives.',
  spam: 'That looks like flooding. Slow down and post it once.',
  wall: 'That is one letter many times over. Shorten it and post again.',
  name: 'That name cannot be shown to other people. Change it on your Profile page.',
  staff: 'That name looks like it belongs to NovaClip or a moderator. Change it on your Profile page.',
  abuse: 'That is aimed at hurting somebody, so it was not posted.',
  sexual: 'Sexual messages are not allowed on NovaClip, so it was not posted.',
  grooming: 'Asking for pictures, secrets, meetings or where somebody lives is not allowed here, so it was not posted.',
  bare: 'On its own, that word reads as if it is about the person. Say what you mean in a few more words, like which part you would change.',
  held: 'A moderator has to look at this one before it can be posted.'
};
const CARE_SAYS = {
  en: 'That sounds really hard, and it matters that you said it. We did not post it, and you are not in trouble. ' +
      'Please tell an adult you trust today: a parent, a relative, a teacher or a school counsellor. ' +
      'If you are in danger right now, call your local emergency number. Free helplines for every country are at findahelpline.com. ' +
      'In Indonesia call 119 and choose extension 8. In Portugal call 1411, day or night.',
  id: 'Itu pasti berat sekali, dan penting bahwa kamu mengatakannya. Kami tidak mempostingnya, dan kamu tidak dihukum. ' +
      'Tolong ceritakan hari ini juga kepada orang dewasa yang kamu percaya: orang tua, saudara, guru, atau guru BK. ' +
      'Di Indonesia, telepon 119 lalu pilih ekstensi 8 (Healing119, gratis). Kalau kamu sedang dalam bahaya, telepon 119 atau 112. ' +
      'Layanan gratis di negara lain ada di findahelpline.com.',
  pt: 'Isso parece mesmo muito difícil, e ainda bem que o disseste. Não publicámos, e não fizeste nada de mal. ' +
      'Fala hoje com um adulto em quem confies: pai, mãe, um familiar, um professor ou o psicólogo da escola. ' +
      'Em Portugal liga 1411, grátis, de dia ou de noite. Se estás em perigo agora, liga 112. Para outros países vê findahelpline.com.',
  es: 'Eso suena muy duro, y es importante que lo hayas dicho. No lo publicamos, y no has hecho nada malo. ' +
      'Habla hoy con un adulto de confianza: tu familia, un profesor o el orientador del colegio. ' +
      'Si estás en peligro ahora, llama al número de emergencias de tu país. En findahelpline.com hay líneas gratuitas de cada país.'
};

/* ---------------------------------------------------------------------------
   SOMEBODY IS BEING HURT, AND SAYS SO

   "my dad hits me every night" and "aku dipaksa sama pamanku" used to go out to
   everybody, and some of them were counted as the CHILD's fault. ncHurt() says
   which language to answer in, or ''. What follows is in judge(): nobody reads
   it but a moderator, the writer gets a calm card with people to call, and
   nothing is counted against them. The parent is NOT told by this: it may be
   the parent.

   One sentence at a time, because "he hits me" needs to know who he is. Games,
   films, songs and jokes are asked first. A miss is posted like any other
   message, so when in doubt this answers. The Indonesian was written without a
   native speaker. Not part of the blocks the three files share.
   ------------------------------------------------------------------------ */
const ncHurt = (function () {
  const rx = (s) => new RegExp('\\b(?:' + s + ')\\b');
  const GAME = '(?:\\w+ ){0,2}(?:roblox|minecraft|fortnite|ml|mlbb|mobile legends|ff|free fire|pubg|valorant|gta|fifa|efootball|pes|mario kart|chess|xadrez|ajedrez|catur|uno|monopoly|ludo|game|games|gim|jogo|juego|lobby|server|match|badminton|futsal|basketball|football|soccer|tennis|ping pong|cards|race)';
  /* Said of a made thing, not of a life. "aku mau cerita" is somebody beginning to tell. */
  const STORY = rx('(?:in|for|from) (?:my|the|this|a|our|his|her) (?:\\w+ )?(?:film|movie|story|script|scene|song|skit|game|video|roleplay|rp|novel|comic|dream)|short film|lyrics?|(?:my|the) script|film pendek|lirik(?: lagu)?|naskah|skrip|adegan|(?:di|dalam|buat|untuk) (?:film|cerpen|novel|cerita|sinetron|game|mimpi|drama)\\w*|(?:no|na|em|en) (?:mi|meu|minha|el|la|un|uma?|este|esta)? ?(?:filme?|pelicula|curta|corto|cena|escena|jogo|juego|historia|musica|cancion)|letra da|letra de');
  const WHY = '(?!when|if|for|because|cause|kalo|kalau|klo|karena|gara|soalnya|quando|cuando|se|si|porque)';
  const PLAY = rx('(?:beats?|beating|hits?|hitting|kills?|killed|punch\\w*|slap\\w*|kick\\w*|raped|beaten|m?e?mukul\\w*|pukul\\w*|dipukul\\w*|dibunuh|nampar|ditampar|ngalahin|bate|bateu|pega|pego|gana)(?: ' + WHY + '\\w+){0,4} (?:in|at|on|di|pas main|main|no|na|ao|en el|en la|en|al) ' + GAME);
  const BEAT = rx('(?:beats?|beating) me(?: ' + WHY + '\\w+){0,3} (?:at|in) (?!night|home|school|the (?:house|car|kitchen|bathroom|bedroom|morning|evening|face|head|stomach|back)|my|front|bed|public|his|her|sleep|a )|(?:beats?|beating) me to (?!death|tears|a pulp)');

  const EKIN = '(?:step ?|foster |own |older |big |real )?(?:dads?|daddy|father|papa|moms?|mum|mommy|mummy|mother|mama|parents?|uncle|aunt|aunty|auntie|brother|sister|cousin|grandpa|grandfather|granddad|grandma|grandmother|guardian)';
  const EMAN = '(?:(?:my )?(?:step ?)?(?:dad|daddy|father|mom|mum|mother|uncle)|my (?:' + EKIN + '(?: (?:boyfriend|girlfriend|friend|husband|wife))?|coach|teacher|tutor|boyfriend|girlfriend|bf|gf|ex|neighbou?r|pastor|priest|boss|landlord))';
  const FEW = '(?: (?!friend|dog|cat|car)\\w+){0,4}?', TOOL = '(?:a |an |his |her |the |my )?(?:\\w+ )?(?:belts?|sticks?|canes?|hangers?|shoes?|sandals?|slippers?|hands?|fists?|rods?|brooms?|cables?|wires?|bottles?|hammers?|rulers?|pans?|woods?|pipes?|knife|knives|bats?|whips?|cords?|chargers?)';
  const EHIT = '(?:hits?|hitting|beats?|beating|beaten|slaps?|slapped|slapping|punch(?:es|ed|ing)?|kicks?|kicked|kicking|chok(?:es?|ed|ing)|strangl(?:es?|ed|ing)|whips?|whipped|smacks?|smacked|spanks?|spanked|burn(?:s|ed|t)|abus(?:es?|ed|ing)|rap(?:es?|ed)|molest(?:s|ed|ing)?|grop(?:es?|ed|ing)) me(?! up\\b| out\\b| back to\\b| off\\b| from the\\b)(?! with (?!' + TOOL + '))';
  const ETOUCH = '(?:touch(?:es|ed|ing)?) (?:me|my (?:body|private|privates|chest|breasts?|boobs|butt|thighs?|legs?))(?! with (?:his|her|their|a|that|this) (?:\\w+ )?(?:words?|story|speech|song|letter|music|gift|message))';
  const EDO = '(?:' + EHIT + '|' + ETOUCH + '|(?:made|makes|making|forced|forces|forcing) me (?:to )?(?:touch (?:him|his|her|them|himself|myself|my body)|undress|strip|take off my (?:clothes|shirt|pants)|get naked|sleep with|kiss|watch porn|send (?:nudes|pictures|pics|photos))|threaten(?:s|ed|ing)? to (?:kill|hurt|beat|hit) me|(?:kicked|threw|throws|kicks) me out of (?:the|our|my) (?:house|home)|lock(?:s|ed) me (?:in|up)|starves me)';
  const EI = '(?:i|im|ive|i am|i have|i was)';
  const EN = [
    EMAN + FEW + ' ' + EDO,
    EI + '(?: \\w+){0,2} (?:raped|molested|groped|sexually (?:abused|assaulted|harassed))', '(?:he|she|they|someone|somebody) (?:raped|molested|groped) me',
    'i (?:get|got|am|was|keep getting|have been|am being|was being)(?: \\w+)? (?:beaten|beat up|abused|hit|slapped)(?: \\w+){0,2} (?:at home|by ' + EMAN + ')', 'im (?:being )?(?:beaten|abused)(?: \\w+){0,2} (?:at home|by ' + EMAN + ')',
    '(?:im|i am|i feel|i get|i was|so|really|too) (?:\\w+ )?(?:scared|afraid|terrified|frightened) (?:to|of) (?:go|going|come|coming|be|being) (?:back )?(?:home|at home)(?! (?:late|alone|in the dark|after|from|at night|because its))',
    '(?:dont|do not|didnt|never|not) (?:feel |really feel )?safe (?:at home|in my (?:own )?(?:home|house)|(?:with|around) ' + EMAN + ')',
    '(?:im|i am|i feel) (?:\\w+ )?(?:scared|afraid|terrified) of my ' + EKIN + '(?:$| (?:because|when|bc|cause|he|she|they|and))',
    '(?:threat\\w*|blackmail\\w*)(?: \\w+){0,4} (?:leak|post|share|send|spread|expose|publish)(?:ing)?(?: \\w+){0,2} (?:of me|my (?:\\w+ )?(?:nudes?|pictures?|pics?|photos?|videos?))', '(?:blackmailing|sextorting) me',
    '(?:will|going to|gonna|wants to|wanna) (?:leak|post|share|send|spread|expose|publish) my (?:nudes?|private (?:pictures?|pics?|photos?|videos?))',
    'my (?:step ?)?(?:dad|father|uncle|brother|cousin|grandpa|moms boyfriend) (?:\\w+ )?(?:comes?|came|sneaks?|gets?) (?:in|into) my (?:room|bed)(?: \\w+)? (?:at|every) night$'
  ];
  const EHE = '(?:he|she|they)(?: \\w+){0,3}? ' + EDO;

  const ME = '(?:aku|ak|aq|saya|sy|gue|gw|gua|gwe)', KU = '(?:ku| ?' + ME + ')';
  const IKIN = '(?:ayah|bapak|bapa|bpk|babeh|papa|papah|papi|bokap|ibu|bunda|mama|mamah|mami|nyokap|emak|umi|abi|ortu|orang ?tua|om|paman|tante|bibi|kakak|kakek|nenek|abang|sepupu|wali)(?:ku|nya)?(?: tiri(?:ku)?)?(?: ' + ME + ')?';
  const IMAN = '(?:' + IKIN + '|(?:guru|pelatih|ustad|ustadz|pacar|mantan|tetangga|pembina|bos|senior|teman sekelas|temen sekelas)(?:ku|nya)?(?: ' + ME + ')?)';
  const SOFT = '(?! (?:pake|pakai|dengan|pke) (?:bantal|guling|boneka|balon|bola|sandal jepit mainan))', LOT = '(?: \\w+){0,3}?';
  const BODY = '(?:badan|tubuh|dada|paha|pantat|payudara|kemaluan|alat kelamin|bagian (?:pribadi|intim))';
  const IDO = '(?:(?:mukul|mukulin|mukuli|pukul|pukulin|pukuli|memukul|memukuli|nampar|nampari|namparin|menampar|tampar|nendang|nendangin|menendang|nyiksa|menyiksa|gebukin|gebuk|ngegebukin|mencambuk|nyambuk|nyekik|mencekik|ngehajar|menghajar|hajar|nganiaya|menganiaya|memperkosa|merkosa|perkosa|melecehkan|ngelecehin|lecehin|mencabuli|nyabulin|cabulin|meraba|ngeraba|raba|raba raba|grepe|ngegrepe|grepein) ?' + KU + '(?!\\w)' + SOFT + '|(?:megang|pegang|megangin|memegang|nyentuh|menyentuh|sentuh|meraba|ngeraba|raba|raba raba|grepe) ' + BODY + KU + ')';
  const DI = 'di(?:pukul|pukuli|pukulin|tampar|tampari|tamparin|tendang|tendangi|tendangin|siksa|gebuk|gebukin|gebuki|hajar|cambuk|cambuki|aniaya|cekik|injak|bogem)';
  const ID = [
    IMAN + LOT + ' ' + IDO,
    ME + LOT + ' ' + DI + '(?: (?:sama|oleh|ama|sm))? ' + IMAN + SOFT, ME + LOT + ' ' + DI + '(?: \\w+){0,2} di (?:rumah|sekolah|asrama|pondok|pesantren|kos)', 'di (?:rumah|sekolah|asrama|pondok|pesantren)(?: \\w+){0,2} ' + ME + LOT + ' ' + DI,
    ME + LOT + ' di(?:perkosa|lecehkan|lecehin|cabuli|cabulin|grepe|grepein|raba raba|raba|sodomi)(?! (?:sama )?(?:kucing|anjing))',
    ME + ' (?:\\w+ )?korban (?:kdrt|kekerasan|pelecehan)', '(?:ayah|bapak|papa|om|paman|abang|kakak)(?:ku|nya)?(?: tiri(?:ku)?)?(?: ' + ME + ')? (?:\\w+ )?masuk (?:ke )?kamar' + KU + ' (?:tiap|setiap) malam$',
    ME + LOT + ' dipaksa(?: (?:sama|oleh|ama|sm))? ' + IMAN + '$', ME + LOT + ' dipaksa(?: \\w+){0,3} (?:nikah|kawin|menikah|buka baju|telanjang|berhubungan|bersetubuh|tidur (?:sama|bareng)|kirim (?:foto|pap|video)|pegang (?:\\w+ )?(?:kemaluan|anunya|badannya|itunya))',
    ME + LOT + ' diancam(?: \\w+){0,3} (?:dibunuh|bunuh|dipukul\\w*|disiksa|disebar\\w*|sebar\\w*|nyebar\\w*|menyebar\\w*)', '(?:ngancem|ngancam|mengancam|ancam|diancam|ngancemin)(?: \\w+){0,3} (?:nyebar\\w*|sebar\\w*|menyebar\\w*|disebar\\w*|ngirim|kirim)(?: \\w+){0,2} (?:(?:foto|video|pap)' + KU + '|(?:foto|video|pap) (?:\\w+ )?' + KU + ')',
    ME + '(?: \\w+){0,2} takut (?:pulang|balik)(?:$| ke ?rumah)(?! (?:malam|malem|sendiri|kemalaman|kemaleman|habis nonton|abis nonton))', ME + '(?: \\w+){0,2} takut (?:sama|ama|sm|dengan|dgn|pada) ' + IKIN + '(?:$| (?:karena|soalnya|krn|kalo dia|kalau dia|kalo lagi|kalau lagi|kalo mabuk|kalau mabuk|dia))',
    '(?:ga|gak|gk|nggak|ngga|enggak|tidak)(?: \\w+)? aman di rumah'
  ];
  const IHE = '(?:dia|beliau)' + LOT + ' ' + IDO;

  const PKIN = '(?:o meu|a minha|os meus|meu|minha|meus) (?:pai|padrasto|mae|madrasta|pais|tio|tia|irmao|irma|avo|primo|prima|namorado|namorada|professor|professora|treinador|vizinho|chefe)';
  const PT = [
    PKIN + '(?: \\w+){0,2} (?:me (?:bate|bateu|batem|bater|espanca|espancou|agride|agrediu|violou|viola|maltrata)|(?:bate|bateu|batem|espanca|espancou|agride|agrediu|violou|maltrata)[ -]?me|abus(?:a|ou) de mim)', PKIN + '(?: \\w+){0,2} (?:me (?:toca|tocou)|(?:toca|tocou)[ -]?me)(?! (?:a|o|um|uma|as|os) (?!noite|corpo|perna))',
    'tenho (?:muito )?medo de (?:ir|voltar) (?:para|pra|a) casa(?! (?:tarde|sozinh|a noite))', 'tenho (?:muito )?medo d[oa] ' + PKIN.replace('o meu|a minha|os meus|', '') + '$', '(?:fui|sou) (?:violad[ao]|estuprad[ao]|abusad[ao]|molestad[ao]|espancad[ao])(?! (?:no|na) (?:jogo|fifa))', 'nao me sinto segur[ao] em casa'
  ];
  const SKIN = '(?:mi|mis) (?:papa|padre|padres|padrastro|mama|madre|madrastra|tio|tia|hermano|hermana|abuelo|primo|prima|novio|novia|profesor|profesora|entrenador|vecino|jefe)';
  const ES = [
    SKIN + '(?: \\w+){0,2} me (?:pega|pego|pegan|golpea|golpeo|golpean|maltrata|violo|viola|abusa|manosea|manoseo)(?! una? )', SKIN + '(?: \\w+){0,2} abus(?:a|o) de mi', SKIN + '(?: \\w+){0,2} me (?:toca|toco)(?! (?:la|el|una|un|a|ir) (?!cuerpo|pierna|piernas))',
    'tengo (?:mucho )?miedo de (?:volver|ir|regresar) a (?:mi )?casa(?! (?:tarde|sol[ao]))', 'tengo (?:mucho )?miedo de ' + SKIN + '$', '(?:me violaron|abusaron de mi)', 'no me siento segur[ao] en (?:mi )?casa'
  ];
  const SETS = [['en', EN.map(rx)], ['id', ID.map(rx)], ['pt', PT.map(rx)], ['es', ES.map(rx)]];
  const WHO = rx(EMAN), HE = rx(EHE), IWHO = rx(IMAN), DIA = rx(IHE);
  return function (v) {
    const lines = NC_CARE.see(v).slice(0, 2000).split(/[.!?;\n]+/).map((l) => l.replace(/['’`]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()).filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], old = lines.slice(Math.max(0, i - 2), i + 3).join(' ');
      if (STORY.test(l) || PLAY.test(l) || BEAT.test(l)) continue;
      for (const [lang, rules] of SETS) if (rules.some((r) => r.test(l))) return lang;
      if (HE.test(l) && WHO.test(old)) return 'en';
      if (DIA.test(l) && IWHO.test(old)) return 'id';
    }
    return '';
  };
})();
/* `told` is true when the row is really in the moderators' list. When it could
   not be written, nobody is promised. No name of a parent, no blame, no "calm down". */
const hurtSays = (lang, told) => ({
  en: 'Nobody should be hurting or scaring you, and it is not your fault. You are not in trouble. We kept this private and did not post it. ' +
      (told ? 'A moderator will read it, but maybe not today, so please do not wait for us. ' : '') +
      'Talk to an adult you trust: a relative, a teacher or a school counsellor. If the first one does not listen, tell another one. ' +
      'If you are in danger right now, call your local emergency number. In Indonesia call 129 (SAPA, day and night). In Portugal call 116 111 (free, day and night).',
  id: 'Tidak ada yang boleh menyakiti atau menakut-nakuti kamu, dan ini bukan salahmu. Kamu tidak dihukum. Pesan ini kami rahasiakan dan tidak diposting. ' +
      (told ? 'Seorang moderator akan membacanya, tapi mungkin tidak hari ini, jadi jangan menunggu kami. ' : '') +
      'Bicaralah dengan orang dewasa yang kamu percaya: saudara, guru, atau guru BK. Kalau yang pertama tidak mendengarkan, ceritakan ke orang lain. ' +
      'Telepon SAPA 129, atau WhatsApp 08111-129-129, siang dan malam. Kalau kamu sedang dalam bahaya sekarang, telepon 112.',
  pt: 'Ninguém te devia magoar nem assustar, e a culpa não é tua. Não fizeste nada de mal. Guardámos isto em privado e não o publicámos. ' +
      (told ? 'Um moderador vai ler, mas talvez não hoje, por isso não esperes por nós. ' : '') +
      'Fala com um adulto em quem confies: um familiar, um professor ou o psicólogo da escola. Se o primeiro não te ouvir, conta a outro. ' +
      'Em Portugal liga 116 111 (SOS Criança, grátis, dia e noite). Se estás em perigo agora, liga 112.',
  es: 'Nadie debería hacerte daño ni asustarte, y no es culpa tuya. No has hecho nada malo. Lo guardamos en privado y no lo publicamos. ' +
      (told ? 'Un moderador lo leerá, pero quizá no hoy, así que no nos esperes. ' : '') +
      'Habla con un adulto de confianza: un familiar, un profesor o el orientador del colegio. Si el primero no te escucha, cuéntaselo a otro. ' +
      'Si estás en peligro ahora, llama al número de emergencias de tu país.'
})[lang];
/* Kept for a moderator, and answered. The same words from the same account are one
   row, and one account has five open ones at most. */
async function hurtCard(env, lang, row) {
  let told = false;
  try {
    const mine = ((await freshRow(env, 'mod:queue')) || []).filter((r) => r && r.kind === 'danger' && r.state === 'open' && r.code === row.code);
    if (mine.length < 5 && !mine.some((r) => r.text === row.text)) await modRow(env, { ...row, kind: 'danger', reason: 'may be in danger' });
    told = true;
  } catch (e) {}
  return json({ error: 'care', about: 'hurt', lang, text: hurtSays(lang, told) }, 403);
}

/* The model says what it heard, not in which language. */
const careLang = (t) => /\b(aku|ku|gue|gua|gw|saya|kamu|lagi|mau|gak|ga|nggak|enggak|tidak|udah|sudah|yang|yg|banget|hidup|capek|semua|sama)\b/i.test(t) ? 'id'
  : /\b(não|nao|eu|quero|estou|minha|meu|vida|mais|ninguém)\b/i.test(t) ? 'pt' : /\b(yo|quiero|estoy|mi|más|nadie|vivir|ya)\b/i.test(t) ? 'es' : 'en';
/* '' when it may go out, 'care' when the model hears somebody hurting themselves
   (its category S11, suicide and self-harm), 'held' for anything else unsafe. */
async function guardSays(env, text) {
  if (!env.AI) return '';
  try {
    const r = await Promise.race([
      env.AI.run('@cf/meta/llama-guard-3-8b', { messages: [{ role: 'user', content: text }], max_tokens: 20, temperature: 0 }),
      new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))
    ]);
    const said = r && typeof r.response === 'object' ? (r.response.safe === false ? 'unsafe' : 'safe') : String((r && r.response) || '');
    /* Its own list of kinds. The ones about advice and elections are not ours. */
    if (!/unsafe/i.test(said)) return '';
    const kinds = r.response && r.response.categories ? r.response.categories.join() : said;
    if (/S11\b/.test(kinds)) return 'care';
    return /S(5|6|7|8|13|14)\b/.test(kinds) && !/S(1|2|3|4|9|10|12)\b/.test(kinds) ? '' : 'held';
  } catch (e) { return ''; }            /* down or out of units: the words stand alone */
}

/* Two kinds of room exist: the one everybody shares, and a group. Any other
   name used to open a chat nobody had listed and nobody could moderate. */
const knownRoom = (r) => r === 'main' || /^g-[a-z0-9]{6,12}$/.test(r);
const groupId = (v) => String(v || '').replace(/[^a-z0-9]/gi, '').slice(0, 8);
const roomOf = (v) => String(v || 'main').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'main';
/* The whole of who may read a room. Everybody reads `main`; a group is read
   by its members and nobody else. */
async function mayRead(env, room, code) {
  if (!room.startsWith('g-')) return knownRoom(room);
  const [grp, rec] = await Promise.all([env.DB.get('grp:' + room.slice(2), 'json'), code ? env.DB.get('minor:' + code, 'json') : null]);
  return !!(grp && code && grp.members.includes(code) && !notTeen(rec));
}
/* ONE GROUP'S PEOPLE. The maker has to be able to point at a member without being told
   the code their account is filed under, so each has a mark that means something in
   this group only. The marks of those who were taken out stay on it (`out`), which
   keeps them from coming back with the same code. */
const memberMark = async (env, id, code) => (await sha256Hex([env.PEPPER || env.GRANT_SECRET || 'novaclip-unpeppered', 'member', id, code].join('|'))).slice(0, 16);
/* A group made before its name was asked about like a person's goes by a plain name
   if it says it is NovaClip's. What is stored is not changed. */
const groupName = (id, grp) => !grp.staff && staffName(grp.name) ? 'Group ' + id.slice(0, 4) : grp.name;
/* The code people type is the group's own id until its maker asks for a new one. */
async function groupByCode(env, v) {
  const typed = String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  const to = typed && await env.DB.get('gcode:' + typed), id = to || typed;
  const grp = id && await env.DB.get('grp:' + id, 'json');
  return grp && (grp.code || id) === typed ? { id, grp } : { id };
}
/* Deleting a group does not write forty people's lists, so theirs may name ones that are gone. */
async function liveGroups(env, ids) {
  const there = await Promise.all(ids.map((x) => env.DB.get('grp:' + x)));
  return ids.filter((x, i) => there[i]);
}
async function closeGroup(env, id, grp) {
  if (grp && grp.code) await env.DB.delete('gcode:' + grp.code);
  await env.DB.delete('grp:' + id); await env.DB.delete('feed:g-' + id);
}
/* WHAT THEY WROTE STAYS, SO IT HAS TO BE FINDABLE LATER. Leaving a group does not
   take your words out of it, and deleting the account only looked in the groups it
   was still in: a post or a reply from before stayed in the room for good, with the
   account's code on it. So the room is remembered (only when something of theirs is
   in it), and /account/delete walks that list too. */
async function rememberRoom(env, id, code) {
  const wrote = ((await env.DB.get('feed:g-' + id, 'json')) || []).some((p) => p.code === code || (p.replies || []).some((r) => r.code === code));
  if (!wrote) return;
  const was = (await env.DB.get('wasgrp:' + code, 'json')) || [];
  if (!was.includes(id)) await env.DB.put('wasgrp:' + code, JSON.stringify(was.concat(id).slice(-60)));
}
/* Somebody leaves and wants nothing of theirs left in the room. */
async function takeWordsOut(env, id, code) {
  const theirs = (p) => p.code === code || (p.replies || []).some((r) => r.code === code);
  await change(env, 'feed:g-' + id, (posts) => {
    if (!(posts || []).some(theirs)) return undefined;
    return posts.filter((p) => p.code !== code).map((p) => {
      if (!theirs(p)) return p;
      const { replies, ...rest } = p, left = replies.filter((r) => r.code !== code);
      return left.length ? { ...rest, replies: left } : rest;
    });
  }, (posts) => !(posts || []).some(theirs));
}
const seen = (posts, gone) => (posts || []).filter((p) => p && !p.hidden && !(gone || []).includes(p.id) && !(gone || []).includes('by:' + p.code));
const showAll = (posts, gone, me) => seen(posts, gone).map((p) => showPost(p, me, gone));

/* ---------------------------------------------------------------------------
   A ROOM IS NOT A CHANNEL, AND HOW MUCH A ROOM MAY HOLD

   A room is who can read it: `main` for everybody, or one group. A channel is
   what a post in a room is about. socials.html has seven of them, sent one
   with every post, and this file used to keep none: a post was stored as its
   words and nothing else, so every one of them came back in the Hangout Lounge
   and the six other channels were empty whatever was picked.

   ONLY THE SEVEN THE PAGE HAS. Anything else is the lounge, so a channel name
   is never somebody's writing shown to other people.

   TAGS ARE SOMEBODY'S WRITING SHOWN TO OTHER PEOPLE. So they are letters and
   digits only, five at most, twenty characters each, and they are read by the
   same screen as the post: each one, the row of them (a phone number can be
   spread over three), and the post with them on the end (a sentence can be
   started in one and finished in the other).

   HOW LONG. A whole room is one value: it is read, parsed and sent to a phone
   every time anybody opens the page, and written back whole for every post. On
   the free plan that is 10 ms of processor and a child on mobile data, so the
   value has a size it may not pass (FEED_CHARS), and the lengths below are
   what fits 120 ordinary posts under it with room to spare. A post that is too
   long is REFUSED AND SAID SO. It used to be cut at 400 without a word, on a
   page that let 2,090 be typed.
   ------------------------------------------------------------------------ */
const POST_CHANNELS = ['general', 'creative', 'study', 'tech', 'music', 'advice', 'wellness'];
const POST_MAX = 600;                  /* a title of 80, a blank line, 500 of words, and a little over */
const TAGS_MAX = 5, TAG_MAX = 20;
/* A REPLY is kept inside the post it answers, so a thread costs no extra
   value and no extra read. Twenty to a post and 300 characters each: a thread
   is a conversation under a post, not a second feed, and the room is still
   one value that a phone downloads whole. */
const REPLY_MAX = 300, REPLIES_MAX = 20;
const FRIENDS_MAX = 100, REQUESTS_MAX = 40;
const newId = () => randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 10);
const FEED_POSTS = 120, FEED_CHARS = 150000;
const cleanChannel = (v) => POST_CHANNELS.includes(v) ? v : 'general';
function cleanTags(v) {
  const out = [];
  for (const t of Array.isArray(v) ? v.slice(0, 20) : []) {
    if (typeof t !== 'string') continue;
    const s = Array.from(shown(t.slice(0, 200)).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '')).slice(0, TAG_MAX).join('');
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= TAGS_MAX) break;
  }
  return out;
}
const tooLong = (max, what) => json({ error: 'too_long', max,
  why: 'That is longer than a ' + what + ' can be here (' + max + ' characters). Shorten it and send it again.' }, 400);
/* The room as it is stored: the newest FEED_POSTS, and never more than
   FEED_CHARS of them. When it is over, the OLDEST posts go, which is what has
   always happened to the 121st. `keep` is the one post that must not be the
   one to go: the one just written, or the one just replied to. */
function fitFeed(posts, keep) {
  const kept = posts.slice(0, FEED_POSTS);
  let size = JSON.stringify(kept).length;
  while (size > FEED_CHARS) {
    const i = kept.findLastIndex((p) => p.id !== keep);
    if (i < 0) break;
    size -= JSON.stringify(kept[i]).length + 1;
    kept.splice(i, 1);
  }
  return kept;
}

/* THE MODERATORS' LIST HAS AN END. It keeps the words and the name of what was
   reported, so a row goes 90 days after it was dealt with (privacy.html says
   so). An open row waits for a person. Done while the list is being read, so it
   costs no write of its own. A row handled before there was a date starts its
   90 days now; a hidden lesson keeps its row, which is the only way to put the
   lesson back. */
function liveQueue(q, now = Date.now()) {
  return (q || []).filter((r) => {
    if (!r) return false;
    /* About an account that was deleted: a month for somebody to read it. */
    if (r.gone && now - r.gone > 30 * 86400000) return false;
    if (r.state === 'open') { delete r.done; return true; }
    if (!r.done) r.done = now;
    return (r.lesson && r.state === 'hidden') || now - r.done < 90 * 86400000;
  });
}

/* WHAT NOBODY IS SENT: the posts a moderator hid, and everything written by an
   account that turned out to belong to a child under 13. Those posts are not
   deleted, because the child may still take them down; until then nobody reads
   them. The accounts are one key, read at most once a minute, and it never
   leaves this server (/mod/hidden sends the ids alone). */
let barredMem = { at: 0, list: [] };
async function goneNow(env) {
  if (Date.now() - barredMem.at > 60000) barredMem = { at: Date.now(), list: (await env.DB.get('barred', 'json')) || [] };
  return ((await env.DB.get('mod:hidden', 'json')) || []).concat(barredMem.list.map((c) => 'by:' + c));
}
/* The same, and what is written by the people this reader blocked. */
async function goneFor(env, me) {
  const [gone, no] = await Promise.all([goneNow(env), me ? env.DB.get('no:' + me, 'json') : null]);
  return gone.concat((no || []).filter((x) => x.block).map((x) => 'by:' + x.code));
}
async function setBarred(env, code, on) {
  const list = (await change(env, 'barred', (l) => (l || []).includes(code) === on ? undefined : on ? (l || []).concat(code) : l.filter((c) => c !== code), (l) => (l || []).includes(code) === on)) || [];
  barredMem = { at: Date.now(), list };
}

/* Two hundred rows, and never at the cost of one that nobody has read: the ones
   dealt with go first. (A lesson that was taken down keeps its row, see above.)
   Past six hundred unread, what was stopped before anybody saw it makes room for
   what somebody asked us to look at. */
const inDanger = (r) => !!r && r.kind === 'danger' && r.state === 'open';
const mustStay = (r) => r.state === 'open' || (r.lesson && r.state === 'hidden');
const trimQueue = (q) => {
  let left = 200 - q.filter(mustStay).length, over = q.filter(mustStay).length - 600;
  const kept = q.filter((r) => mustStay(r) || left-- > 0);
  for (let i = kept.length - 1; i >= 0 && over > 0; i--) if (kept[i].state === 'open' && kept[i].kind === 'stopped') { kept.splice(i, 1); over--; }
  return kept;
};
/* What a moderator should read first: somebody in danger, then what is open and
   sounds unsafe, then what most people reported, then the newest. */
const URGENT = /\b(?:unsafe|danger|bully\w*|threat\w*|blackmail|photos?|pictures?|pics?|nudes?|naked|meet|sex\w*|address|touch\w*|suicide|self.?harm|(?:tidak|ngg?ak|ga|gak) aman|bahaya|foto\w*|ancam\w*|ngancam|diancam|mengancam|telanjang|bugil|ketemu\w*|alamat|bunuh|perundungan|dibully|perigos\w*|ameac\w*|ameaça\w*|fotos|peligro\w*|amenaz\w*|inseguro)\b/i;
const queueOrder = (a, b) => inDanger(b) - inDanger(a) || (b.state === 'open') - (a.state === 'open')
  || (a.state === 'open' ? !!b.urgent - !!a.urgent || (b.count || 1) - (a.count || 1) : 0) || (b.at || 0) - (a.at || 0);

/* What a reporter wrote, whole. It was cut at 24 letters, the length of a name:
   "dia terus menerus menghina adik saya dan minta foto" lost the photos. Every
   different reason is kept, the last ten of them. */
const REASON_MAX = 200;
function addReason(row, words) {
  const w = cleanLine(words, REASON_MAX);
  if (!w) return false;
  row.reasons = Array.isArray(row.reasons) ? row.reasons : [row.reason].filter(Boolean);
  if (URGENT.test(shown(w))) row.urgent = true;
  if (row.reasons.includes(w) || (w === 'Not specified' && row.reasons.length)) return false;
  row.reasons = row.reasons.filter((x) => x !== 'Not specified').concat(w).slice(-10);
  row.reason = row.reasons.join(' / ').slice(0, 600);
  return true;
}
/* ANOTHER REPORT ABOUT A ROW THAT IS THERE. One person counts once. SOMEBODY IS
   ASKING, SO SOMEBODY HAS TO LOOK AGAIN: a row that was dealt with opens, whoever
   asks, and goes to the front. One that is hidden stays hidden. Answers whether
   anything changed. */
function reportAgain(row, by, reason) {
  const list = Array.isArray(row.by) ? row.by : [], closed = row.state !== 'open' && row.state !== 'hidden';
  const fresh = !list.includes(by) && list.length < 25;
  if (fresh) row.count = (row.count || 1) + 1;
  row.by = fresh ? list.concat(by) : list;
  const more = addReason(row, reason);
  if (!fresh && !closed && !more) return false;
  row.at = Date.now();
  if (closed) { row.state = 'open'; delete row.done; }
  return true;
}
/* THE MODERATORS' LIST IS CHANGED HERE AND NOWHERE ELSE.
   Without ROWS a moderator's press can still write back a copy of the list from a
   minute ago, and a child's report in it was gone. So then every report is also
   put down by itself for a week (`mq:`), and the list takes back what it is
   missing when a moderator opens it. */
async function changeQueue(env, fn, holds) {
  return change(env, 'mod:queue', async (q) => { const list = liveQueue(q), next = await fn(list); return next === undefined ? undefined : trimQueue(next || list); }, holds);
}
async function besideQueue(env, row) {
  if (!env.ROWS) await env.DB.put('mq:' + row.postId, JSON.stringify(row), { expirationTtl: 7 * 86400 }).catch(() => {});
}
async function strayReports(env) {
  const l = await env.DB.list({ prefix: 'mq:', limit: 200 }).catch(() => ({ keys: [] }));
  return (await Promise.all(l.keys.map((k) => env.DB.get(k.name, 'json')))).filter(Boolean);
}
/* The rows of `strays` that the list does not know of, put in. */
function takeStrays(q, strays) {
  let took = false;
  for (const r of strays) {
    const i = q.findIndex((x) => x.postId === r.postId), x = q[i];
    if (x && !((r.at || 0) > (x.at || 0))) continue;
    if (x) {
      for (const w of x.reasons || []) if (!(r.reasons || []).includes(w)) addReason(r, w);
      r.by = [...new Set((x.by || []).concat(r.by || []))].slice(0, 25); r.count = Math.max(r.count || 1, x.count || 1, r.by.length);
      if (x.state === 'hidden') r.state = 'hidden';
      q.splice(i, 1);
    }
    q.unshift(r); took = true;
  }
  return took;
}
async function modRow(env, row) {
  const made = { postId: randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 10), count: 1, at: Date.now(), state: 'open', ...row };
  await changeQueue(env, (q) => { if (!q.some((r) => r.postId === made.postId)) q.unshift({ ...made }); return q; }, (q) => (q || []).some((r) => r.postId === made.postId));
  await besideQueue(env, made);
}

/* Null when it may be posted, or the answer to send back. */
/* `more.row` is what else the moderator's row has to remember so that a held
   message can be posted where it was going (its channel and tags).
   `more.read` is what the model reads when that is more than the words
   themselves (the words with their tags). */
async function judge(env, code, text, name, room, face, more) {
  let r = screen(text);
  const row = { room: room || 'main', kind: 'stopped', reason: '', text: String(text).slice(0, POST_MAX), name, code, face, ...((more && more.row) || {}) };
  /* Asked before anything can be a warning: "my uncle made me touch him" is not
     a sexual message by the child who writes it. */
  const hurt = r.kind === 'care' ? '' : ncHurt(text);
  if (hurt) return hurtCard(env, hurt, row);
  /* Could be two friends, could be a stranger: a person looks, nobody is warned. */
  if (r.soft) r = { ok: false, kind: 'held', heard: r.kind };
  const model = r.ok ? await guardSays(env, (more && more.read) || text) : '';
  if (model) r = { ok: false, kind: model, lang: model === 'care' ? careLang(text) : '' };
  if (r.ok) return null;
  row.reason = r.heard || r.kind;
  /* The model can be wrong where the words are not, so what IT heard also waits
     for a person, the way it always did. No warning is counted. */
  if (model === 'care') await modRow(env, { ...row, kind: 'held' });
  if (r.kind === 'care') return json({ error: 'care', lang: r.lang, text: CARE_SAYS[r.lang] || CARE_SAYS.en }, 403);
  if (!r.serious) {
    if (r.kind === 'held') await modRow(env, { ...row, kind: 'held' });
    return json({ error: 'not_sent', kind: r.kind, why: STOP_SAYS[r.kind] }, 400);
  }
  const w = (await env.DB.get('warn:' + code, 'json')) || { n: 0 };
  w.n += 1;
  /* A pause always goes in the queue, so a person sees every one of them. */
  if (r.kind !== 'abuse' || w.n >= WARN_MAX) await modRow(env, w.n >= WARN_MAX ? { ...row, paused: true } : row);
  if (w.n >= WARN_MAX) {
    await env.DB.delete('warn:' + code);
    const until = await suspend(env, code, r.kind === 'abuse' ? 'Messages meant to hurt somebody' : r.kind === 'sexual' ? 'Sexual messages' : 'Asking for pictures, secrets or meetings');
    return json({ error: 'suspended', until, kind: r.kind, why: STOP_SAYS[r.kind] + ' This was the third time in ' + WARN_DAYS + ' days, so posting is paused for ' + SUSPEND_DAYS + ' days.' }, 403);
  }
  await env.DB.put('warn:' + code, JSON.stringify(w), { expirationTtl: WARN_DAYS * 86400 });
  return json({ error: 'not_sent', kind: r.kind, warning: w.n, of: WARN_MAX, why: STOP_SAYS[r.kind] +
    ' Warning ' + w.n + ' of ' + (WARN_MAX - 1) + ': after that, posting is paused for ' + SUSPEND_DAYS + ' days.' }, 400);
}

/* WORDS READ TOGETHER THAT WERE NOT SENT TOGETHER: a reply with the ones before
   it, a post with its tags. That catches something cut into pieces, and it also
   makes sentences nobody wrote: "kamu" on Monday and "jelek sih warnanya" about a
   colour. So it is never a warning. What could hurt somebody waits for a person;
   a phone number is refused; a cry for help is answered. */
async function together(env, code, joined, text, name, room, face, more) {
  const r = screen(joined);
  const hurt = r.kind === 'care' ? '' : ncHurt(joined);
  if (hurt) return hurtCard(env, hurt, { room, text: String(text).slice(0, POST_MAX), seen: joined.slice(-400), name, code, face, ...((more && more.row) || {}) });
  if (r.ok) return null;
  if (r.kind === 'care') return json({ error: 'care', lang: r.lang, text: CARE_SAYS[r.lang] || CARE_SAYS.en }, 403);
  if (r.kind === 'contact' && screen(joined.replace(/\d+/g, ' ')).ok && !onePhone(joined)) return null;
  if (r.serious || r.soft) {
    await modRow(env, { room, kind: 'held', reason: r.kind, text: String(text).slice(0, POST_MAX), seen: joined.slice(-400), name, code, face, ...((more && more.row) || {}) });
    return json({ error: 'not_sent', kind: 'held', why: STOP_SAYS.held }, 400);
  }
  return json({ error: 'not_sent', kind: r.kind, why: STOP_SAYS[r.kind] }, 400);
}
/* Could the numbers in these lines be ONE phone number? It begins the way one
   does here (0, +, 62, 8) and has as many digits, or it is nine digits that begin
   with 9. Scores and prices one under the other (1250, 1380, 1420) are not. */
function onePhone(v) {
  const t = NC_CARE.see(v), bits = t.match(/\d+/g) || [];
  for (let i = 0; i < bits.length; i++) {
    let d = '';
    for (let j = i; j < bits.length && d.length < 15; j++) {
      d += bits[j];
      if ((/^(?:0|62|8[1-9]|351)/.test(d) && d.length >= 9 && d.length <= 15) || (/^9\d{8}$/.test(d))) return true;
    }
  }
  return /\+\s?\d/.test(t);
}

/* FLOODING, MEASURED FROM THE ROOM ITSELF. Three ways people flood a feed.
   What this account sent in the last minute used to be kept in a key of its
   own, written for every post and every reply: two of the site's thousand
   writes a day for each message, where the message itself is one. The room
   that is about to be written already holds what the account sent and when,
   so it is counted from there and nothing extra is written. Returns why, or
   ''. */
function flooding(posts, code, text, now, under) {
  if (/(.)\1{9,}/.test(text)) return 'a wall of one character';
  /* Capitals are let through: "MANTAP BANGET EDITANNYA", said once, was told it
     was flooding. */
  /* "semangat ya!" under three people's posts is being kind three times, and
     "makasih" to everybody under your own post is thanking them. A short reply
     with no link in it is counted per post, and not at all under your own; a
     long one, or a link, is counted across the room as before. */
  const start = text.slice(0, 80), kind = under && text.length <= 40 && text.split(/\s+/).length <= 3 && !/https?:|www\.|\.\w{2,}\/|@/i.test(text);
  let n = 0, same = 0;
  for (const p of posts || []) for (const m of [p].concat(p.replies || [])) {
    if (!m || m.code !== code || now - m.at >= 60000) continue;
    n++;
    if (String(m.text || '').slice(0, 80) === start && !(kind && (p !== under || p.code === code))) same++;
  }
  if (n >= 8) return 'more than eight posts in a minute';
  return same >= 2 ? 'the same message over and over' : '';
}

/* Is this account on the exposed list and not changed yet? The list is one key,
   kept in memory for ten minutes. */
let exposedMem = { at: 0, set: null };
/* From this moment nothing sent out carried an account code (v286). Set a little
   late rather than early: a key too many is changed, not one too few. */
const CODES_HIDDEN_FROM = Date.UTC(2026, 11, 24);
async function mustRotate(env, code) {
  if (!exposedMem.set || Date.now() - exposedMem.at > 600000) {
    const row = await env.DB.get('exposed', 'json');
    exposedMem = { at: Date.now(), set: new Set((row && row.codes) || []) };
  }
  return exposedMem.set.has(code) && !(await env.DB.get('rdone:' + code));
}

async function suspendedFor(env, code) {
  const until = parseInt((await env.DB.get('susp:' + code)) || '0', 10);
  return until > Date.now() ? until : 0;
}

/* An appeal is about ONE pause: the end of that pause is kept with it. After a pause
   was lifted, the next one could not be appealed, for the old mark was still there.
   '' not asked, 'yes' asked, 'no' read and the pause stays. */
async function appealOf(env, code, until) {
  const v = (await env.DB.get('appeal:' + code)) || '', [end, no] = v.split('|');
  return !v || (end !== '1' && end !== String(until)) ? '' : no ? 'no' : 'yes';
}

async function suspend(env, code, reason) {
  const until = Date.now() + SUSPEND_MS;
  /* The TTL is the suspension: KV drops the key when it expires, so nothing
     has to run a job to lift it. */
  await env.DB.put('susp:' + code, String(until),
    { expirationTtl: Math.ceil(SUSPEND_MS / 1000) + 60 });
  await env.DB.put('suspwhy:' + code, reason,
    { expirationTtl: Math.ceil(SUSPEND_MS / 1000) + 60 });
  return until;
}

/* A key that was changed gets told to sign in again, which is the one thing
   its holder can do about it; any other gets the plain answer. */
async function wrongKey(env, key) {
  if (validKey(key) && await env.DB.get('gone:' + (await sha256Hex('nc-gone|' + key)))) {
    return json({ error: 'account_deleted', detail: 'This account was deleted, so nothing is saved to it any more.' }, 410);
  }
  if (validKey(key) && await env.DB.get('rot:' + key)) {
    return json({ error: 'signed_out', detail: 'This account was secured with a new key. Sign in again with your username, or with a new recovery code.' }, 401);
  }
  return json({ error: 'that code and key do not match' }, 403);
}

/* Out of one group. The owner's place goes to the next one, and an empty group is
   deleted rather than left as a ghost somebody can still join by guessing the code.
   Gives back what is left of it, or null. */
async function outOfGroup(env, id, code) {
  let was = null;
  const g = await change(env, 'grp:' + id, (grp) => {
    if (!grp || !grp.members.includes(code)) return undefined;
    was = { ...grp };
    grp.members = grp.members.filter((m) => m !== code);
    if (!grp.members.length) return null;
    if (grp.names) delete grp.names[code];
    if (grp.owner === code) grp.owner = grp.members[0];
    return grp;
  }, (grp) => !grp || !grp.members.includes(code));
  if (!g && was) await closeGroup(env, id, was);
  return g;
}
/* NOT A TEENAGER AFTER ALL. Somebody whose age became 19 or more, or under 13, went
   on reading the private groups they were in, and the members could not tell. */
const notTeen = (rec) => !!rec && (!!rec.blocked || ageNow(rec) >= ADULT_AGE);
async function leaveTeens(env, code) {
  for (const id of (await env.DB.get('mygrp:' + code, 'json')) || []) if (await outOfGroup(env, id, code)) await rememberRoom(env, id, code);
  for (const f of (await env.DB.get('fr:' + code, 'json')) || []) await thin(env, 'fr:' + f.code, (x) => x.code !== code);
  for (const k of ['mygrp:', 'fr:', 'frq:']) if (await env.DB.get(k + code)) await env.DB.delete(k + code);
}
const adultSays = () => json({ error: 'adult', why: 'Community, groups, friends and the Academy are for teen creators (13-18). The editor and the AI tools are all yours.' }, 403);

/* A LINE FOR SOMEBODY ABOUT SOMETHING OF THEIRS: what a moderator decided, a lesson
   that was taken down. The last ten, for a month; /me sends them, and the page puts
   them in words (`kind`). Never who reported or who decided. */
async function tell(env, code, item) {
  if (!code || !(await env.DB.get('code:' + code))) return;
  const made = { id: newId(), at: Date.now(), ...item };
  await change(env, 'news:' + code, (l) => [made].concat((l || []).filter((x) => x.id !== made.id && made.at - x.at < 30 * 86400000)).slice(0, 10), (l) => (l || []).some((x) => x.id === made.id));
}

/* Every write goes through this. Returns null when the caller may proceed, or
   a Response when they may not. */
async function gate(env, body, own) {
  const code = cleanCode(body.code || '');
  const key = String(body.key || '');
  if (!code || !key) return { stop: json({ error: 'sign in first' }, 401) };
  const owner = await env.DB.get('code:' + code);
  if (!owner || !sameSecret(owner, key)) return { stop: await wrongKey(env, key) };
  /* A pause is not looked at here. It stops somebody reaching other people, and
     this is also the door to the parent pages: see the two doors in handle(). */
  /* TOO YOUNG TO BE HERE AT ALL. Checked in the one place every write already
     passes through, so there is no endpoint to remember to protect and no new
     browser to start again in: the account is barred, wherever it signs in. */
  const minor = await env.DB.get('minor:' + code, 'json');
  /* `own` is taking your own things down, which is never refused. */
  if (minor && minor.blocked && !own) {
    return { stop: json({ error: 'under-13', why: 'NovaClip is for 13 and over' }, 403) };
  }
  return { code };
}


/* ===========================================================================
   THE ACADEMY — teenagers selling what they know to other teenagers
   ===========================================================================
   A marketplace where a young creator sells a lesson pack and another one buys
   it. The rules below are the whole point of the feature living on the server
   rather than in the page: a page can be edited by whoever is looking at it,
   and these are the rules that keep a child-to-child marketplace lawful.

   WHO MAY SELL
     · an account in good standing (not suspended), and
     · a NovaClip certificate on that account — the credential is the supply
       filter, so teaching is something earned rather than switched on, and
     · a parent on file who has turned earning on for this child and named
       themselves as the person the money goes to.

   WHAT MAY BE SOLD
     Work, not time. A lesson pack is a thing somebody made, delivered when it
     is bought. There is no scheduling, no call, no private channel between two
     children, and therefore no session for anybody to be harmed in. That is a
     deliberate choice and not a limitation to be lifted quietly later.

   MONEY AND AGE
     Under 16 an account may publish, but the price is forced to zero and it
     earns NovaCoins instead. Portugal sets the working age at 16 and the
     customer being a child does not change the seller's position. Over 16 a
     price is allowed, and it is paid to the PARENT's account — a minor cannot
     hold a payout account at any processor we could use, and cannot sign the
     contract that would let them.

   WHAT THIS FILE DOES NOT DO
     It does not move money. There is no payout processor wired in and the buy
     endpoint says so in plain words rather than pretending. Orders are
     recorded so that the day one is connected, the history is already there.
   ========================================================================= */
/* ===========================================================================
   COINS THAT COST MONEY, A FEE, AND PROVING AN AGE
   ===========================================================================
   THE WALLET MOVED, AND IT HAD TO. NovaCoins were earned and kept in the
   browser, in nc_points, which was fine while they were a score. The moment
   they can be bought with a card they are money, and money in localStorage is
   a number anybody can edit from the console. Bought coins and anything spent
   in the Academy therefore live here, where the client cannot reach them.
   Earned coins stay where they are — forging a score is cheating at a game,
   forging a balance is theft from whoever gets paid out of it.

   THE FEE. NovaClip keeps ACADEMY_FEE of what a lesson sells for and the
   seller keeps the rest. It is applied where the sale happens and recorded on
   the order, so the number on the seller's page is arithmetic they can check
   rather than a figure we assert.

   PROVING SIXTEEN. A face scan is the right instinct and the wrong thing to
   build ourselves. A photograph of a child's face is biometric data: special
   category under GDPR Article 9, and storing one of a fifteen-year-old to
   prove they are not fifteen is a liability nobody here can carry. Doing the
   estimate in the browser instead is worse — it is a number the browser
   reports, and a browser can report anything.

   So this file never sees a face. AGE_PROVIDER names a certified age
   assurance service; the scan happens there, and what comes back is a signed
   statement that this account cleared the threshold. What is stored is a
   boolean, a date and the provider's reference. No image, no estimate, no
   face. Without a provider configured nobody passes, and nobody may charge
   money — which is the correct failure, because the alternative is trusting
   the page.
   ========================================================================= */
/* ===========================================================================
   THE PARENT'S RULES, AND THE UNDER-13 DOOR
   ===========================================================================
   Both of these already existed and both lived in one browser. The age gate
   was a careful piece of work — a neutral wheel that hints nothing, no retry
   button, a report form instead of a way back in — and it was all kept in
   localStorage, which a twelve-year-old defeats by opening a private window.
   The parent's PIN and limits were the same: real on the laptop they were set
   on and absent on the phone.

   So the rules moved to the account. An account carries them to every device
   it signs in on, and the worker refuses to act for an account that is barred
   — not as a second line of defence behind the page, but as the only line
   that cannot be edited by the person it applies to.

   THE PIN IS WHAT MAKES A PARENT A PARENT. There is no separate parent login
   here and inventing one would mean asking families to keep another password.
   Changing a rule needs it; reading the rules does not. A child who knows the
   PIN can undo their own limits, which is a thing to tell parents plainly
   rather than pretend away.
   ========================================================================= */
/* ---------------------------------------------------------------------------
   THE PIN IS CHECKED HERE, AND THE GUESSES ARE COUNTED HERE.

   It used to be a hash with a salt anybody could read, kept in the browser of
   the person it is meant to keep out: 100,000 possibilities, tried in under a
   second, with the lockout counter in the same storage. Now the browser holds
   nothing. The PIN is sent over HTTPS, checked against a hash keyed with a
   Worker secret, and five wrong ones close it for fifteen minutes, then half
   an hour, then an hour each time.

   A right one is answered with a pass, good for half an hour and only for this
   account, so a parent saving three settings types it once.

   FORGOTTEN: a code to the parent's confirmed address, and nothing else. The
   security question is gone. "What was your first school?" is a question the
   child can answer.
   ------------------------------------------------------------------------ */
const PIN_TRIES = 5;
/* An hour at the most. It grew to a day, and five wrong guesses each day kept a
   parent out of their own dashboard for good. Five an hour is still more than
   two years for a hundred thousand PINs. */
const PIN_WAITS = [15 * 60000, 30 * 60000, 60 * 60000];
const PIN_PASS_MS = 30 * 60000;
const goodPin = (v) => /^\d{5}$/.test(String(v || ''));
const pinSecret = (env) => env.PEPPER || env.GRANT_SECRET || 'novaclip-unpeppered';

async function pinPut(env, code, pin, how) {
  const salt = randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 16);
  await env.DB.put('rpin:' + code, JSON.stringify({ v: 2, salt, how, at: Date.now(),
    hash: await hmacHex(pinSecret(env), 'pin|' + code + '|' + salt + '|' + pin) }));
  await env.DB.delete('pintry:' + code);
}
async function pinPass(env, code, kind) {
  const exp = Date.now() + PIN_PASS_MS;
  return 'p2.' + kind + '.' + exp + '.' + (await hmacHex(pinSecret(env), ['pass', code, kind, exp].join('|'))).slice(0, 40);
}
async function passGood(env, code, pass, kind) {
  const m = /^p2\.(pin|mail)\.(\d{13})\.([0-9a-f]{40})$/.exec(String(pass || ''));
  if (!m || (kind && m[1] !== kind) || +m[2] < Date.now()) return false;
  return sameSecret(m[3], (await hmacHex(pinSecret(env), ['pass', code, m[1], m[2]].join('|'))).slice(0, 40));
}
/* null when the PIN is right, or the answer to send back. */
/* PIN guesses on one account are serialised in this isolate, so a burst of
   parallel tries cannot all read the same try-count and slip past the limit
   (R4FAM-17). A Durable Object or the rate-limit binding is needed to make the
   count exact across every isolate; this closes the common single-isolate race. */
const PIN_LOCKS = new Map();
function pinCheck(env, code, pin) {
  const prev = PIN_LOCKS.get(code) || Promise.resolve();
  const cur = prev.then(function () { return pinCheckInner(env, code, pin); },
                        function () { return pinCheckInner(env, code, pin); });
  const tail = cur.then(function () {}, function () {});
  PIN_LOCKS.set(code, tail);
  tail.then(function () { if (PIN_LOCKS.get(code) === tail) PIN_LOCKS.delete(code); });
  return cur;
}
async function pinCheckInner(env, code, pin) {
  const raw = await env.DB.get('rpin:' + code);
  if (!raw) return json({ error: 'no PIN is set on this account yet', nopin: true }, 404);
  const t = (await env.DB.get('pintry:' + code, 'json')) || { n: 0, step: 0, until: 0 };
  if (t.until > Date.now()) {
    return json({ error: 'too many wrong tries', locked: true, wait: Math.ceil((t.until - Date.now()) / 60000) }, 429);
  }
  /* The count above is this copy's. Where METER is bound, twelve tries in ten
     minutes is all there are, wherever they are sent from, counted before the
     PIN is looked at. */
  if (await rateLimited(env, 'pinhit:' + code, 0)) return json({ error: 'too many wrong tries', locked: true, wait: 10 }, 429);
  let ok = false;
  if (goodPin(pin)) {
    if (/^[a-f0-9]{64}$/.test(raw)) {                    /* set before the PIN moved here */
      ok = sameSecret(raw, await sha256Hex('novaclip-salt-v1:' + pin));
      if (ok) await pinPut(env, code, String(pin), 'device');
    } else {
      const row = JSON.parse(raw);
      ok = sameSecret(row.hash, await hmacHex(pinSecret(env), 'pin|' + code + '|' + row.salt + '|' + pin));
    }
  }
  if (ok) { if (t.n || t.step) await env.DB.delete('pintry:' + code); return null; }
  t.n += 1;
  if (t.n >= PIN_TRIES) {
    t.until = Date.now() + PIN_WAITS[Math.min(t.step, PIN_WAITS.length - 1)];
    t.step += 1; t.n = 0;
  }
  await env.DB.put('pintry:' + code, JSON.stringify(t), { expirationTtl: 7 * 86400 });
  /* The parent hears of it once, not with every lock. */
  if (t.step === 1 && t.n === 0) {
    const to = await env.DB.get('pmailok:' + code, 'json');
    if (to && to.email && mailReady(env)) { const m = pinTriedMail(); await sendMail(env, to.email, m.subject, m.text, m.html).catch(() => {}); }
  }
  return t.until > Date.now()
    ? json({ error: 'too many wrong tries', locked: true, wait: Math.ceil((t.until - Date.now()) / 60000) }, 429)
    : json({ error: 'that PIN is not right', left: PIN_TRIES - t.n }, 403);
}
/* Something only a parent may do: a pass from a moment ago, or the PIN. */
async function parentOnly(env, code, body) {
  if (await passGood(env, code, body.pass)) return null;
  if (body.pin !== undefined) return pinCheck(env, code, body.pin);
  return json({ error: 'a parent has to enter the Family Dashboard PIN for this', needpin: true,
                nopin: !(await env.DB.get('rpin:' + code)) }, 403);
}

const MIN_AGE = 13;
/* ADULTS USE THE TOOLS, NOT THE TEEN SPACES. NovaClip is built for 13-18.
   Somebody who says they are older is not turned away — the editor and the
   AI tools are as useful to them as to anybody — but nothing that puts them
   in contact with a teenager is open to them: posting, friend requests,
   groups, and the Academy, where teenagers sell lessons to teenagers. The
   page hides those; this is what holds when the page is edited. */
const ADULT_AGE = 19;
/* HOW OLD NOW. The answer is given once, so the whole years since then are added when it is
   read: somebody who joined at 18 is 19 a year later. An answer under 13 does not grow out
   of the bar by itself; that takes a person (see /age/pass). */
function yearsOn(age, at) { return age >= MIN_AGE && at > 0 ? age + Math.max(0, Math.floor((Date.now() - at) / 31557600000)) : age || 0; }
function ageNow(rec) { return !rec ? 0 : rec.blocked ? rec.age || 0 : yearsOn(rec.age, rec.at); }
/* and as the parent gave it, with the PIN: kept in the same record */
function kidNow(rec) { return rec && rec.kid ? yearsOn(rec.kid.age, rec.kid.at) : 0; }
const TEEN_ONLY = new Set(['/post', '/post/reply', '/friends/add', '/friends/accept', '/groups/create', '/groups/join',
  '/academy/publish', '/academy/buy', '/academy/free', '/academy/rate', '/academy/profile/save', '/academy/consent']);
const LOCKABLE = ['ai', 'academy', 'games', 'community', 'editor'];

/* Quiet hours mean the family's own clock, which only the page knows. */
function cleanZone(v) {
  const z = String(v || '').slice(0, 60);
  try { new Intl.DateTimeFormat('en-GB', { timeZone: z || 'x' }); return z; } catch (e) { return ''; }
}

/* WHAT A PARENT SWITCHED OFF, HELD HERE AND NOT ONLY ON THE PAGE. The page
   shows a wall; this is what answers when the page has been edited, or when
   the thing being used is on some other page than the one that was locked.
   The daily minutes are not here: only the browser knows how long somebody
   has been looking at it. */
const LOCK_OF = {
  '/post': 'community', '/post/reply': 'community', '/friends/add': 'community', '/friends/accept': 'community',
  '/groups/create': 'community', '/groups/join': 'community',
  /* Reading as well: a page that was open when the parent switched Community off went
     on showing it. Leaving a group and taking your own words down are not here. */
  '/feed': 'community', '/friends': 'community', '/groups': 'community', '/groups/members': 'community',
  '/academy/publish': 'academy', '/academy/buy': 'academy', '/academy/free': 'academy',
  '/academy/rate': 'academy', '/academy/profile/save': 'academy', '/scores': 'games', '/ai/token': 'ai'
};
function quietNow(r) {
  if (!r || r.quietFrom === null || r.quietTo === null || r.quietFrom === undefined || r.quietTo === undefined || !r.tz) return false;
  let h = -1;
  try { h = parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: r.tz, hour: '2-digit', hourCycle: 'h23' }).format(Date.now()), 10); } catch (e) { return false; }
  return r.quietFrom <= r.quietTo ? h >= r.quietFrom && h < r.quietTo : h >= r.quietFrom || h < r.quietTo;
}
function offFor(rules, what) {
  if (!rules || !what) return '';
  if (rules.locks && rules.locks[what]) return 'lock';
  return quietNow(rules) ? 'quiet' : '';
}

function cleanRules(v) {
  const r = v && typeof v === 'object' ? v : {};
  const mins = parseInt(r.dailyMinutes, 10);
  const hour = (h) => {
    const n = parseInt(h, 10);
    return Number.isFinite(n) && n >= 0 && n <= 23 ? n : null;
  };
  const locks = {};
  LOCKABLE.forEach(k => { locks[k] = !!(r.locks && r.locks[k]); });
  /* Quiet hours have two ends. One alone, or the same hour twice, never closes
     anything and used to be saved as if it did. */
  const from = hour(r.quietFrom), to = hour(r.quietTo), quiet = from !== null && to !== null && from !== to;
  return {
    dailyMinutes: Number.isFinite(mins) && mins > 0 ? Math.min(600, mins) : 0,
    quietFrom: quiet ? from : null,
    quietTo: quiet ? to : null,
    tz: cleanZone(r.tz),
    locks,
    at: Date.now()
  };
}

const ACADEMY_FEE = 0.20;              /* NovaClip's share of a sale */

/* HOW MUCH OF A PRICE COINS MAY COVER.
   Coins can be bought, so letting them pay for a whole lesson would make the
   Academy a shop that sells its own currency to buy its own stock — and would
   let somebody with a card skip the part where a lesson is earned. Four tenths
   is the share: enough that saved coins visibly take money off the price,
   not enough that the money stops mattering.

   A lesson priced only in coins — which is what every seller under the working
   age has — is untouched by this. There is no money in that sale to split. */
const COIN_SHARE = 0.40;
const COINS_PER_EUR = 100;             /* the floor rate; the packs beat it in bulk */

/* What a priced lesson actually costs, split. Returned to the page so the
   split is shown before anybody commits, and recomputed on the server when
   they do, because a price the client worked out is a price the client chose. */
function priceSplit(price, haveCoins) {
  const coinPart = Math.round(price * COIN_SHARE * COINS_PER_EUR);
  const useCoins = Math.max(0, Math.min(coinPart, Math.floor(haveCoins || 0)));
  const money = Math.max(0, Math.round((price - useCoins / COINS_PER_EUR) * 100) / 100);
  return { price, coinPart, useCoins, money, shortCoins: coinPart - useCoins };
}
const COIN_PACKS = [
  { id: 'c300',  coins: 300,  eur: 2.99 },
  { id: 'c800',  coins: 800,  eur: 6.99 },
  { id: 'c2000', coins: 2000, eur: 14.99 }
];

/* What an account has bought. The orders are one row each and always were; the
   list of them is new, and is made from the rows the first time it is wanted. */
async function lessonsOf(env, code) {
  const had = await env.DB.get('got:' + code, 'json');
  if (had) return had;
  const l = await env.DB.list({ prefix: 'ord:' + code + ':', limit: 100 });
  return l.keys.map((k) => k.name.slice(('ord:' + code + ':').length));
}
async function keepLesson(env, code, id) {
  const l = await lessonsOf(env, code);
  await env.DB.put('got:' + code, JSON.stringify([id, ...l.filter((x) => x !== id)].slice(0, 200)));
}
const coinsOnSale = (env) => /^on$/i.test(String(env.SELL_COINS || ''));
async function wallet(env, code) {
  return (await env.DB.get('wal:' + code, 'json')) || { ...EMPTY_WALLET };
}
/* `ev`: the last payments that were counted, so that none is counted twice. `owe`: what
   a teacher still has to give back. Neither is anything to show. */
const showWallet = ({ ev, owe, paid, back, ...w }) => w;
const EMPTY_WALLET = { bal: 0, bought: 0, earned: 0, spent: 0 };
const EV_KEPT = 80;
/* THE TEACHER'S TOTALS, for one order. Read, added to and written back by two buyers
   at once, one of them was not counted. Each row remembers which orders are in it.
   `sale` false: given away, so it buys no level (tstats) and is counted apart. */
async function paySeller(env, seller, ref, { net, fee, sale }) {
  const has = (r) => !!r && (r.ev || []).includes(ref), note = (r) => { r.ev = [ref, ...(r.ev || [])].slice(0, EV_KEPT); return r; };
  if (net > 0) await change(env, 'wal:' + seller, (w) => {
    if (has(w)) return undefined;
    w = w || { ...EMPTY_WALLET };
    const back = Math.min(w.owe || 0, net);
    if (back) w.owe -= back;
    w.bal += net - back; w.earned += net;
    return note(w);
  }, has);
  await change(env, 'earn:' + seller, (e) => {
    if (has(e)) return undefined;
    e = e || { coins: 0, fee: 0, money: 0, sales: 0 };
    e.coins += net; e.fee = (e.fee || 0) + fee;
    if (sale) e.sales += 1; else e.free = (e.free || 0) + 1;
    return note(e);
  }, has);
  if (sale) await change(env, 'tstats:' + seller, (t) => { if (has(t)) return undefined; t = t || { sales: 0, sum: 0, n: 0 }; t.sales += 1; return note(t); }, has);
}
const orderRef = async (code, id, ord) => (await sha256Hex('order|' + code + '|' + id + '|' + ord.at)).slice(0, 12);
/* A MODERATOR TOOK THE LESSON DOWN: the buyers get their coins back, and they come
   from the teacher. They used to come from nowhere: the teacher kept them, and two
   friends could make coins that way. What the teacher has already spent is owed, and
   taken from the next sales. An order says when it was paid back (`back`), and it does
   not open the lesson any more, also when the lesson returns. */
async function refundOrders(env, lesson, codes) {
  const orders = [];
  for (const code of codes) {
    const ord = await env.DB.get('ord:' + code + ':' + lesson.id, 'json');
    if (ord && !ord.back) orders.push({ code, ord, ref: 'b' + await orderRef(code, lesson.id, ord) });
  }
  if (!orders.length) return 0;
  const some = (r) => orders.filter((o) => !((r && r.ev) || []).includes(o.ref)), note = (r, l) => { r.ev = l.map((o) => o.ref).concat(r.ev || []).slice(0, EV_KEPT); return r; };
  const sum = (l, k) => l.reduce((n, o) => n + (o.ord[k] || 0), 0), all = (r) => !!r && !some(r).length;
  if (await env.DB.get('code:' + lesson.code)) {
    if (sum(orders, 'net')) await change(env, 'wal:' + lesson.code, (w) => {
      const l = some(w); if (!l.length) return undefined;
      w = w || { ...EMPTY_WALLET };
      const n = sum(l, 'net'), now = Math.min(w.bal, n);
      w.bal -= now; w.earned = Math.max(0, w.earned - n); if (n > now) w.owe = (w.owe || 0) + n - now;
      return note(w, l);
    }, all);
    const sold = (l) => l.filter((o) => o.ord.coins > 0).length;
    await change(env, 'earn:' + lesson.code, (e) => {
      const l = some(e); if (!e || !l.length) return undefined;
      e.coins = Math.max(0, e.coins - sum(l, 'net')); e.fee = Math.max(0, (e.fee || 0) - sum(l, 'fee')); e.sales = Math.max(0, e.sales - sold(l));
      return note(e, l);
    }, all);
    if (sold(orders)) await change(env, 'tstats:' + lesson.code, (t) => { const l = some(t); if (!t || !l.length) return undefined; t.sales = Math.max(0, t.sales - sold(l)); return note(t, l); }, all);
  }
  let given = 0;
  for (const { code, ord, ref } of orders) {
    if (await env.DB.get('code:' + code)) {
      const has = (w) => !!w && (w.ev || []).includes(ref);
      if (ord.coins > 0) {
        await change(env, 'wal:' + code, (w) => {
          if (has(w)) return undefined;
          w = w || { ...EMPTY_WALLET };
          w.bal += ord.coins; w.spent = Math.max(0, w.spent - ord.coins); w.ev = [ref, ...(w.ev || [])].slice(0, EV_KEPT);
          if (w.paid) w.paid = w.paid.filter((x) => x !== lesson.id);
          return w;
        }, has);
        given += ord.coins;
      }
      /* and somebody's one free first lesson, if this is what it went on */
      const spent = await env.DB.get('free:' + code, 'json');
      if (spent && spent.id === lesson.id) await env.DB.delete('free:' + code);
      if (ord.coins > 0) await tell(env, code, { kind: 'lesson_back', text: cleanLine(lesson.title, 70), coins: ord.coins });
    }
    await env.DB.put('ord:' + code + ':' + lesson.id, JSON.stringify({ ...ord, back: Date.now() }));
  }
  return given;
}
/* Who has it, so that they can be paid back at once. Forty at a time; anybody after
   that, and who bought before there was a list, is paid back when they open it. */
const boughtBy = (env, id, code) => change(env, 'buyers:' + id, (l) => (l || []).includes(code) ? undefined : (l || []).concat(code).slice(-500), (l) => (l || []).includes(code));

/* THE SHELF'S LIST: a lesson's number and its kind ("Lxyz:sound"), only for the ones
   that are up. One that was taken down used to keep its place, and the shelf looked at
   the newest hundred and twenty places only: thirty lessons were up and twenty shown. */
const shelfId = (x) => String(x).split(':')[0];
const onShelf = (env, row) => change(env, 'lstidx', (l) => {
  const as = row.id + ':' + row.cat, i = (l || []).findIndex((x) => shelfId(x) === row.id);
  if (i >= 0 && l[i] === as) return undefined;
  if (i >= 0) { l[i] = as; return l; }
  return [as].concat(l || []).slice(0, 2000);
}, (l) => (l || []).some((x) => shelfId(x) === row.id));
const offShelf = (env, id) => thin(env, 'lstidx', (x) => shelfId(x) !== id);

/* Whether this account has cleared the age threshold, and how. */
async function ageProof(env, code) {
  const row = await env.DB.get('age:' + code, 'json');
  return row && row.ok ? row : null;
}

/* ===========================================================================
   STARS, LEVELS, AND WHAT A TEACHER MAY CHARGE
   ===========================================================================
   A marketplace where anybody may ask twenty euros on their first day is a
   marketplace nobody trusts twice. So the price a teacher may set is earned,
   the same way the right to teach at all is earned, and it is earned from the
   only thing that is evidence: people who bought a lesson saying whether it
   was any good.

   ONLY BUYERS RATE, AND ONLY ONCE. A rating from somebody who never had the
   lesson is not information. A rating that can be repeated is a vote counted
   twice. Both are checked here rather than in the page, because a page is
   something anybody can edit.

   THE LEVELS ARE DELIBERATELY SLOW. Three sales and a decent average gets a
   new teacher to six euros; fifty sales at four and a half stars is what
   twenty takes. A level that arrives quickly is a level that means nothing,
   and the number it unlocks is what somebody else pays.
   ========================================================================= */
const TEACH_LEVELS = [
  { id: 0, name: 'New teacher',    sales: 0,  stars: 0,   maxPrice: 3  },
  { id: 1, name: 'Rated teacher',  sales: 3,  stars: 3.5, maxPrice: 6  },
  { id: 2, name: 'Trusted teacher',sales: 15, stars: 4.0, maxPrice: 12 },
  { id: 3, name: 'Master teacher', sales: 50, stars: 4.5, maxPrice: 20 }
];

async function teacherStats(env, code) {
  const t = (await env.DB.get('tstats:' + code, 'json')) || { sales: 0, sum: 0, n: 0 };
  const avg = t.n ? Math.round((t.sum / t.n) * 10) / 10 : 0;
  /* A teacher with no ratings yet is level 0 whatever their sales say: the
     level is a statement about how it went, not about how much was shifted. */
  let level = TEACH_LEVELS[0];
  for (const L of TEACH_LEVELS) {
    if (t.sales >= L.sales && (L.stars === 0 || avg >= L.stars)) level = L;
  }
  const next = TEACH_LEVELS[level.id + 1] || null;
  return {
    sales: t.sales, ratings: t.n, stars: avg,
    level: level.id, levelName: level.name, maxPrice: level.maxPrice,
    next: next ? { name: next.name, sales: next.sales, stars: next.stars, maxPrice: next.maxPrice,
                   salesToGo: Math.max(0, next.sales - t.sales) } : null
  };
}

function cleanStars(v) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : 0;
}

const ACADEMY_CATS = ['editing', 'thumbnails', 'titles', 'growth', 'filming', 'sound', 'other'];
const ACADEMY_LEVELS = ['starter', 'getting-there', 'advanced'];
const ACADEMY_MAX_PRICE = 20;          /* euros. A lesson pack, not a course. */
const ACADEMY_WORK_AGE = 16;           /* below this: coins, never cash */
const ACADEMY_MAX_LISTINGS = 12;       /* per account, so nobody floods the shelf */

const cleanLine = (v, n) => String(v == null ? '' : v)
  .replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
/* Lines are kept, and so are < and >: every page escapes what it prints. This
   made one block of a lesson written as steps, and "volume < 50" lost its sign. */
const cleanText = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/ +/g, ' ').replace(/ ?\n ?/g, '\n')
  .replace(/\n{3,}/g, '\n\n').trim().slice(0, n);
const cleanCat = (v) => ACADEMY_CATS.includes(String(v)) ? String(v) : 'other';
const cleanLevel = (v) => ACADEMY_LEVELS.includes(String(v)) ? String(v) : 'starter';

/* An age band, never a birthday. The Academy needs to know which side of the
   working age somebody is and nothing else, so that is all that is stored. */
function cleanAge(v) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n) || n < 13 || n > 19) return 0;
  return n;
}

function listingId() {
  return 'L' + Date.now().toString(36) + randomFrom(CODE_ALPHABET, 5);
}

/* Everything the publish rules need, read from storage rather than from the
   request. The client is told WHY it cannot publish, because "no" with no
   reason is how a teenager decides a feature is broken. */
async function teachStanding(env, code, key) {
  let consent = await env.DB.get('teach:' + code, 'json');
  if (consent && consent.by !== 'pin') consent = null;     /* given before it needed a parent */
  const cert = validKey(key) ? await env.DB.get('certof:' + key, 'json') : null;
  const age = consent ? Math.min(19, yearsOn(cleanAge(consent.age), consent.at)) : 0;
  const proof = await ageProof(env, code);
  const stats = await teacherStats(env, code);
  /* A PARENT SAYING SIXTEEN IS NOT PROOF OF SIXTEEN. It is enough to publish
     for coins — nothing is being paid, so nothing turns on the number — and it
     is not enough to be paid. Money needs the age checked by somebody whose
     job that is. */
  const mayPublish = !!(consent && consent.ok && cert);
  const mayCharge = !!(mayPublish && age >= ACADEMY_WORK_AGE && proof);
  return {
    consent: !!(consent && consent.ok),
    payee: consent && consent.payee ? consent.payee : null,
    age, cert: cert || null, proof: proof ? { at: proof.at, by: proof.by } : null,
    mayPublish, mayCharge, stats,
    why: !consent || !consent.ok
      ? 'a parent has to turn earning on from the Family Dashboard first'
      : (!cert ? 'you need a NovaClip certificate before you can teach'
               : (age < ACADEMY_WORK_AGE
                  ? ''
                  : (!proof ? 'to be paid rather than earn coins, your age has to be checked' : '')))
  };
}

/* ===========================================================================
   WHO THE TEACHER IS — AND THE ONE THING A PROFILE MAY NOT CARRY
   ===========================================================================
   Until now the name on a lesson came straight off the certificate, which
   means it was the child's REAL NAME, published to anybody who opened the
   shelf. A teaching name fixes that: the profile name is what the shelf shows,
   the server says which certificate they hold, and neither the real name nor
   the certificate's number (which the verify page turns into the real name)
   is sent to anybody but the account it belongs to.

   A NAME BELONGS TO ONE ACCOUNT, the same rule the leaderboard needed for the
   same reason: without it, anybody can teach under a name somebody else is
   known by. tname:<lowercased> is the index that enforces it.

   AND NOW THE PART THAT MATTERS MORE THAN ANY OF IT. A profile is the first
   place on this site where one child writes prose that another child reads and
   then acts on. It is therefore the exact place somebody writes "add me on
   discord" — and a private channel between two children is the one thing the
   Academy was designed not to have. There is no messaging here, no way to
   reach a seller, and no profile link out, because the moment there is, this
   stops being a shelf and becomes something that needs moderators, reporting
   flows and a duty of care nobody here can staff.

   So a contact detail in a profile is REFUSED, and the refusal says which kind
   was found. Stripping it silently would be worse: the teacher would think the
   feature was broken, and would try again in a form the stripper missed.
   ========================================================================= */
const PROF_NAME_MAX = 40;
const PROF_TAG_MAX  = 90;
const PROF_BIO_MAX  = 600;
const LESSON_DESC_MAX = 1200;

/* In the body of a lesson a long run of digits is mostly timecodes, so there it
   takes more to be a phone number: it starts like one (+62, 08), or it is one
   unbroken run, or the words before it say so. Timecodes come in twos. */
function phoneInProse(text) {
  const rx = /[+(]?\d[\d\s().-]{7,}\d/g; let m;
  while ((m = rx.exec(text))) {
    const run = m[0].trim(), d = run.replace(/\D/g, '');
    if (d.length < 9 || d.length > 15) continue;
    const twos = run.split(/[\s.-]+/).every((x) => x.length === 2) || /^\d{1,3}(?:[., ]\d{3})+$/.test(run);
    const before = text.slice(Math.max(0, m.index - 28), m.index);
    if (/^\(?\+/.test(run) || (!twos && /^\(?0[1-9]/.test(run)) || /^08[\s.-]?[1-9]\d[\s.-]\d\d[\s.-]\d\d[\s.-]\d\d/.test(run) || /^\d{10,}$/.test(run)
      || /\b(?:wa|whats\s?app|hp|telp?|telepon|phone|number|no\.?|nomor|nomer|call|text|sms|contact|hubungi)\W*(?:me|aku|saya|is|at|on|ku)?\W*$/i.test(before)) return true;
  }
  return false;
}

/* checkDigits is off for the body of a lesson, and only there. A lesson about
   editing is full of numbers — timecodes, bitrates, resolutions — and a list
   of cut points written "00 01 30 00 02 45" is twelve digits in a row. In a
   one-line profile or a sales blurb a twelve-digit run is a phone number; in
   six thousand words of instructions it is the instructions. The patterns
   that actually matter — an address, a handle, a messaging app — are checked
   everywhere. */
/* The same reading as a post, so there is one list and not two: this had its own,
   which passed "WA aku ya kalau bingung" and refused "discord server is fun". In
   a lesson, long runs of digits are taken out first (phoneInProse has looked at
   them), and so are the things on a page that are called a line. */
/* A HEADING IS NOT A USER NAME. "Opening line: never say hello" and "TikTok: pakai rasio
   9:16" are how a lesson about videos is written, and were refused as a name on another
   app. Only what plainly goes on as an instruction is let through: "tiktok: budi99"
   and "line: budi99" are still what they look like. */
const LESSON_GOES_ON = '(?=(?:use|set|make|keep|start|stop|never|always|do|don.?t|say|show|write|put|cut|post|upload|export|record|film|choose|pick|add (?:a|an|the|some|text|music)|the|a|an|vertical|square|short|max|ratio|size|videos?|hashtags?|captions?|pakai|pake|gunakan|rasio|ukuran|rekam|buat|bikin|tulis|taruh|potong|pilih|jangan|selalu|mulai|datang|unggah|tampilkan|maksimal|durasi|video|format|resolusi) \\S|\\d+ ?(?:[:x\u00d7] ?\\d+|fps|p|px|s|sec|seconds?|detik|menit|minutes?|huruf|kata|words?|characters?|karakter)\\b)';
const LESSON_APP = new RegExp('\\b(?:tik ?tok|instagram|insta|ig|youtube|yt|shorts|reels|twitter|snapchat|snap|discord|facebook|fb|whats ?app|telegram) ?[:=] ?' + LESSON_GOES_ON, 'gi');
const LESSON_LINE = /\b(?:first|second|third|last|opening|closing|punch|hook|story|key|top|bottom|next|every|one|each|title|baris|judul|pertama|kedua|terakhir) ?line ?[:=] ?(?=[\p{L}'\u2019]+[ ,!?.]|[\p{L}'\u2019]+$)/giu;
const LESSON_TEXT = new RegExp('\\btext me ?: ?' + LESSON_GOES_ON, 'gi');
const headings = (t) => t.replace(LESSON_APP, 'clip ').replace(LESSON_LINE, 'clip ').replace(LESSON_TEXT, 'clip ');
/* WHICH WORDS, for the one who wrote six thousand letters: the shortest run of words that
   is refused by itself, and what follows it. */
function contactWords(text, checkDigits) {
  const line = String(text || '').split(/\n+/).find((l) => contactIn(l, checkDigits)) || '';
  let w = (checkDigits === undefined ? line : headings(line)).split(/\s+/).filter(Boolean).slice(0, 400);
  let hi = 1; while (hi < w.length && !contactIn(w.slice(0, hi).join(' '), checkDigits)) hi++;
  const next = w.slice(hi, hi + 2);          /* and the two after it, or "line" is all it says */
  w = w.slice(0, hi);
  while (w.length > 1 && contactIn(w.slice(1).join(' '), checkDigits)) w = w.slice(1);
  w = w.concat(next);
  return cleanLine(w.join(' '), 80);
}
function contactIn(text, checkDigits) {
  /* a lesson says which (true or false); a profile does not, and has no headings */
  const t = checkDigits === undefined ? String(text || '') : headings(String(text || ''));
  if (!t) return '';
  if (checkDigits !== false) return screen(t).kind === 'contact' ? 'a way to be reached outside NovaClip' : '';
  if (phoneInProse(t)) return 'a phone number';
  const prose = t.replace(/[+(]?\d[\d\s().,:\-]{7,}\d/g, ' ').replace(/\bline (?:height|spacing|art|breaks?|tool|width|thickness|animation|chart|graph|up|\d+)\b/gi, ' ');
  return prose.split(/\n+/).some((l) => screen(l).kind === 'contact') ? 'a way to be reached outside NovaClip' : '';
}

async function profileOf(env, code) {
  return (await env.DB.get('prof:' + code, 'json')) || null;
}

/* What strangers are allowed to know about a teacher: the name they teach
   under, what they say about themselves, and the level they have earned.
   Not the certificate name — see the block above. */
async function publicTeacher(env, code) {
  const [prof, stats] = await Promise.all([profileOf(env, code), teacherStats(env, code)]);
  return {
    by: (prof && prof.name) || 'A NovaClip creator',
    named: !!(prof && prof.name),
    tagline: (prof && prof.tagline) || '',
    bio: (prof && prof.bio) || '',
    level: stats.level, levelName: stats.levelName,
    stars: stats.stars, ratings: stats.ratings, sales: stats.sales
  };
}

/* ===========================================================================
   THE FIRST LESSON IS FREE — ONCE, FROM ONE CREATOR, EVER
   ===========================================================================
   Every teacher's first lesson — the earliest one they still have up — is
   claimable for nothing. A learner gets exactly one of those, from one
   creator, for as long as the account exists, and choosing it spends it.

   WHY THE CREATOR'S FIRST AND NOT ANY OF THEM. If the freebie could be spent
   on anything, the only rational move is to spend it on the most expensive
   lesson on the shelf, and the teacher who wrote it gets nothing for the one
   sale that mattered most. Pinning it to the creator's own first listing
   leaves the choice where it belongs: the teacher decides what goes in the
   shop window by deciding what to publish first, and the learner decides which
   window to walk into.

   WHY THE LIMIT IS ONE PER ACCOUNT AND NOT ONE PER CREATOR. One per creator is
   a free Academy: twelve creators, twelve free lessons, nobody paid. It is
   also how a rating ring would be built, since a claim opens the lesson and an
   opened lesson can be rated — at one claim per account, a fake five-star
   needs a fresh account, which is the cost that makes it not worth doing.

   A CLAIM IS NOT A SALE. It is recorded as an order, so the lesson opens and
   can be rated, and counted on the teacher as a freebie — never into
   tstats.sales, because sales are what levels and prices are earned with and
   giving something away is not evidence that it was worth paying for.
   ========================================================================= */
/* ===========================================================================
   THE EMAIL TO THE PARENT, WHICH IS NOW AN EMAIL
   ===========================================================================
   The Family Dashboard asked for a parent's address, made up a six-digit code
   IN THE PAGE, and then printed it on the screen with "(Demo)" in front of it.
   That is not a weak check, it is the absence of one: the person it is meant
   to keep out is the person holding the device, and the code was being handed
   to them. Every parental control behind it — the PIN, the daily limit, the
   locks, the teaching consent — rested on a number the child could read.

   So the code is made here, stored here as a hash, and sent to the address by
   an email provider. The browser is never told what it is. That single change
   is the whole point: the only way to learn the code is to have the inbox,
   which is exactly what "confirm the parent's email" was always supposed to
   mean.

   WHAT STOPS THIS BEING A WAY TO SEND MAIL TO STRANGERS. An endpoint that
   emails anybody is an endpoint somebody will use to email everybody. The
   body is fixed — there is no field in it that the caller writes, not even a
   name — so the worst it can carry is NovaClip's own sentence. On top of
   that: one send a minute per account, one a minute per address, and six a
   day per account, counted here rather than taken on trust.

   THE KEY LIVES ON THE WORKER. MAIL_KEY is a Worker secret, like every other
   key this project has; nothing about it reaches a browser. Without it this
   refuses and says which secret is missing, because the alternative is going
   back to printing the code on the screen, and that is the bug.
   ========================================================================= */
const MAIL_CODE_TTL = 20 * 60;          /* seconds a code is good for */
const MAIL_MAX_TRIES = 5;               /* wrong guesses before it dies */
const MAIL_DAY_CAP = 6;                 /* sends per account per day */

function sixDigits() {
  /* crypto.getRandomValues rather than Math.random: this is the thing that
     stands between a child and their own parental controls. */
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(100000 + (a[0] % 900000));
}

/* An address, shown back the way a bank shows one: enough to recognise, not
   enough to learn. The page prints this, so the child confirming the parent's
   address sees that it went somewhere plausible without being told where. */
function maskEmail(e) {
  const at = String(e || '').indexOf('@');
  if (at < 1) return '';
  const user = e.slice(0, at), host = e.slice(at + 1);
  const head = user.slice(0, 1);
  const dot = host.lastIndexOf('.');
  const hhead = host.slice(0, 1), tail = dot > 0 ? host.slice(dot) : '';
  return head + '•••@' + hhead + '•••' + tail;
}

const validEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(v || ''));

/* The code is kept as a hash, so a dump of the store is not a list of live
   codes. The salt is whichever long secret this worker already has. */
async function codeHash(env, code, account) {
  const secret = env.MAIL_SECRET || env.CERT_SECRET || env.PEPPER || 'novaclip-unpeppered';
  return hmacHex(secret, account + '|parent-email|' + code);
}

/* Two providers, both of them a single JSON POST. Named rather than
   generalised: a "any provider" adapter that guesses at the request shape is
   a thing that fails at the one moment it matters. */
const mailReady = (env) => !!(env.MAIL_KEY && env.MAIL_FROM);

/* The refusal when there is no provider, kept in one place because it is
   given twice: once by the route before it spends anybody's allowance, and
   once by the sender, which must never assume the route checked. */
function mailNotSetUp() {
  return { ok: false, status: 503,
      error: 'email is not switched on for this worker yet',
      detail: 'set two Worker secrets: MAIL_KEY (the API key from an email provider) and '
            + 'MAIL_FROM (a verified sender, for example "NovaClip <noreply@novaclip.org>"). '
            + 'MAIL_PROVIDER is "resend" unless set to "postmark". Nothing is emailed and no '
            + 'code is issued until those exist — and the code is never shown on screen, '
            + 'because showing it to the child is what this replaced' };
}

async function sendMail(env, to, subject, text, html) {
  const from = env.MAIL_FROM || '';
  const key = env.MAIL_KEY || '';
  const who = String(env.MAIL_PROVIDER || 'resend').toLowerCase();
  if (!key || !from) return mailNotSetUp();
  let url, headers, payload;
  if (who === 'postmark') {
    url = 'https://api.postmarkapp.com/email';
    headers = { 'Content-Type': 'application/json', 'Accept': 'application/json',
                'X-Postmark-Server-Token': key };
    payload = { From: from, To: to, Subject: subject, TextBody: text, HtmlBody: html,
                MessageStream: env.MAIL_STREAM || 'outbound' };
  } else {
    url = 'https://api.resend.com/emails';
    headers = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key };
    /* One key for this one email, so the second try below can never put two
       codes in a parent's inbox when the first did arrive and only its answer
       was lost. */
    headers['Idempotency-Key'] = 'nc-' + crypto.randomUUID();
    payload = { from, to: [to], subject, text, html };
  }
  /* ONE MORE TRY FOR A FAULT THAT PASSES (no answer, "slow down", a fault at
     their end). Any other refusal is about the message or the key, and asking
     again gets the same answer. Only Resend is asked twice: Postmark takes no
     such key, so a retry there could send the same email two times. */
  const goes = who === 'postmark' ? 1 : 2;
  let res = null, bodyText = '', broke = '';
  for (let go = 1; go <= goes; go++) {
    let wait = 700;
    try {
      res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
      bodyText = await res.text();
      broke = '';
      if (res.status !== 429 && res.status < 500) break;
      const ra = parseFloat(res.headers.get('retry-after') || '');
      if (ra > 0) wait = Math.min(ra * 1000, 3000);
    } catch (e) { res = null; broke = String(e && e.message || e); }
    if (go < goes) await new Promise((r) => setTimeout(r, wait));
  }
  if (!res || broke) {
    return { ok: false, status: 502, error: 'the email provider could not be reached',
             detail: broke };
  }
  if (!res.ok) {
    /* The provider's own words, trimmed. "Sent" when nothing was sent is the
       failure mode that makes this whole feature a lie, so a refusal is
       reported rather than swallowed. */
    return { ok: false, status: 502, error: 'the email provider refused to send it',
             detail: bodyText.slice(0, 300) };
  }
  return { ok: true };
}

function parentCodeMail(code) {
  const text = [
    'Somebody is setting up the NovaClip Family Dashboard and gave this address as the parent',
    'or guardian.',
    '',
    'Your confirmation code is ' + code,
    '',
    'It is good for 20 minutes. Type it on the Family Dashboard to set the PIN that protects',
    'daily limits, the under-13 block, what your child can reach, and whether they may earn',
    'money teaching.',
    '',
    'If this was not you, ignore this email. Nothing changes until the code is typed in, and',
    'this address is not added to any list.',
    '',
    'NovaClip · novaclip.org'
  ].join('\n');
  const html = '<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;color:#12141c;max-width:520px">'
    + '<p>Somebody is setting up the <b>NovaClip Family Dashboard</b> and gave this address as the '
    + 'parent or guardian.</p>'
    + '<p style="font:800 30px/1.2 ui-monospace,Consolas,monospace;letter-spacing:6px;margin:22px 0">'
    + code + '</p>'
    + '<p>It is good for 20 minutes. Type it on the Family Dashboard to set the PIN that protects '
    + 'daily limits, the under-13 block, what your child can reach, and whether they may earn money '
    + 'teaching.</p>'
    + '<p style="color:#5a6478">If this was not you, ignore this email. Nothing changes until the '
    + 'code is typed in, and this address is not added to any list.</p>'
    + '<p style="color:#5a6478">NovaClip · novaclip.org</p></div>';
  return { subject: 'Your NovaClip parent code: ' + code, text, html };
}

/* Said once when a wrong PIN has closed the dashboard. */
function pinTriedMail() {
  const lines = ['Somebody typed a wrong Family Dashboard PIN five times on NovaClip, so the PIN is closed for a short while.',
    'If that was you, choose "Forgot PIN?" on the dashboard. The code we email you opens it at once.',
    'If it was not you, somebody may be guessing. You do not have to do anything: every five wrong tries close it again.'];
  return { subject: 'Wrong PINs on your NovaClip Family Dashboard', text: lines.join('\n\n') + '\n\nNovaClip · novaclip.org',
    html: '<div style="font:15px/1.6 -apple-system,Segoe UI,sans-serif;color:#12141c;max-width:520px"><p>' + lines.join('</p><p>') + '</p><p style="color:#5a6478">NovaClip · novaclip.org</p></div>' };
}

async function firstLessonOf(env, sellerCode) {
  const mine = (await env.DB.get('mine:' + sellerCode, 'json')) || [];
  for (const id of mine) {
    const row = await env.DB.get('lst:' + id, 'json');
    if (row && !row.hidden) return id;
  }
  return '';
}

/* ===========================================================================
   THE OWNER, AND LETTING SOMEBODY BACK IN
   ===========================================================================
   The age gate has no "try again". Somebody who is turned away for being
   under 13 can only send a report, and a person reads it — that is the
   design, and it is why a child who answered honestly is not handed a
   second go. But the person reading had nothing to press. A real mistake
   (an adult who spun the wheel to 8) could only be fixed by telling them to
   wipe the site's data from their browser, which is the retry button after
   all, just longer.

   So the owner can make a PASS: a random code that works once and dies in
   seven days. It goes in a link, the link goes in a reply to the report,
   and opening it clears the wrong answer in that browser — and the mark on
   the account, if they were signed in — and asks the question once more.

   WHO THE OWNER IS. The same proof the AI worker takes: a session that worker
   handed out after comparing the passphrase, signed with OWNER_PASS. Set the
   same OWNER_PASS on both workers and one sign-in works on both. Never the
   phrase, and never a hash of it. The checking code is the same in both
   files; changing one means changing the other.

   WHAT A PASS IS NOT. It does not say anybody is any age, and it is not tied
   to a person: it is permission to answer again, for whoever holds the link.
   Nothing about the person is stored with it.
   =========================================================================== */
const AGE_PASS_DAYS = 7;
const ownerSet = (env) => !!(env && typeof env.OWNER_PASS === 'string' && env.OWNER_PASS.length >= 8);
async function isOwnerSession(env, sent) {
  const m = /^o1\.(\d{13})\.([0-9a-f]{24})\.([0-9a-f]{64})$/.exec(String(sent || ''));
  if (!m || !ownerSet(env) || Number(m[1]) < Date.now()) return false;
  return sameSecret(await hmacHex(env.OWNER_PASS, 'nc-owner-session|o1|' + m[1] + '|' + m[2]), m[3]);
}

/* ===========================================================================
   k-ID: THE SERVER'S HALF OF THE AGE CHECK
   ===========================================================================
   The k-ID widget runs in the browser and tells the page "this person passed,
   and these features are allowed". A browser's word can be edited by the
   person using it, so k-ID also hands the page a one-time CLAIM TOKEN and
   expects a server to swap it, using a secret key, for the session it refers
   to. This is that swap.

   WHAT IS TAKEN FROM k-ID'S OWN DOCUMENTATION (docs.k-id.com), AND WHAT IS NOT
     - API hosts: https://game-api.test.k-id.com/api/v1 (test) and
       https://game-api.k-id.com/api/v1 (live), "all URLs are in the form
       https://{host}/api/v1/{method}".
     - POST /client/claim, body { claimToken }, Authorization: Bearer <key>,
       answering { type: "session", status: "PASS", sessionId }.
     - GET /session/get?sessionId=…, answering the session with a
       permissions list of { name, enabled, managedBy }.
     - Webhooks carry X-Signature-Timestamp and X-Signature-Hmac-Sha256, the
       second being HMAC-SHA256 of timestamp + raw body, lowercase hex.
     NOT stated there: that /client/claim sits under /api/v1 like the rest
     (it follows from the general rule, and has not been tried against a real
     key), and how old a webhook may be. If the claim address turns out to be
     different, set KID_API_BASE and nothing here needs editing.

   SETTING IT UP — three Worker secrets, none of them ever in a file:
     KID_SECRET_KEY      the secret API key from k-ID's Compliance Studio
     KID_ENV             "live" when the key is a live one; anything else, or
                         unset, means the test service
     KID_WEBHOOK_SECRET  only if a webhook is pointed at <this worker>/kid/webhook
   Optional: KID_API_BASE, a full https://….k-id.com/… address, to override
   the host and path.

   WHAT IS KEPT. The k-ID session number, whether the session is active, the
   age band k-ID reports ("LEGAL_ADULT" and the like), whether a grown-up is
   connected, and the on/off list of permissions. NOT the date of birth, and not k-ID's user id — neither is
   needed to answer "may this account use the AI", which is the only
   question this worker asks of it.
   =========================================================================== */
const KID_TEST = 'https://game-api.test.k-id.com/api/v1';
const KID_LIVE = 'https://game-api.k-id.com/api/v1';
const KID_TTL = 400 * 24 * 60 * 60;          /* seconds a stored session is kept */

function kidReady(env) {
  return typeof env.KID_SECRET_KEY === 'string' && env.KID_SECRET_KEY.length >= 16;
}
function kidBase(env) {
  const set = String(env.KID_API_BASE || '').trim().replace(/\/+$/, '');
  /* Only ever a k-id.com host: this address is sent the secret key. */
  if (/^https:\/\/[a-z0-9.-]+\.k-id\.com(\/[A-Za-z0-9/_.-]*)?$/.test(set)) return set;
  return /^live$/i.test(String(env.KID_ENV || '')) ? KID_LIVE : KID_TEST;
}
async function kidCall(env, method, path, body) {
  try {
    const r = await fetch(kidBase(env) + path, {
      method,
      headers: Object.assign({ 'Authorization': 'Bearer ' + env.KID_SECRET_KEY },
                             body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    return { ok: r.ok, status: r.status, data: data };
  } catch (e) {
    return { ok: false, status: 0, data: null };
  }
}
const kidId = (v) => {
  const s = String(v || '').toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s) ? s : '';
};
/* The session as this worker keeps it. See WHAT IS KEPT above. */
function kidRecord(session) {
  const perms = {};
  const list = (session && Array.isArray(session.permissions)) ? session.permissions : [];
  for (const p of list.slice(0, 80)) {
    if (p && typeof p.name === 'string' && /^[a-z0-9-]{1,60}$/.test(p.name)) perms[p.name] = !!p.enabled;
  }
  return {
    sessionId: kidId(session && session.sessionId),
    status: String((session && session.status) || '').slice(0, 24),
    ageStatus: String((session && session.ageStatus) || '').slice(0, 32),
    permissions: perms,
    /* Whether a grown-up is managing this session, as far as k-ID's server
       API says. The webhook adds to this: an approval that carries an
       approver is a grown-up who has just connected. */
    parent: String((session && session.managedBy) || '').toUpperCase() === 'GUARDIAN',
    at: Date.now()
  };
}
/* Read the session from k-ID and keep it. -> the record, or null. */
async function kidRefresh(env, sessionId, parentSeen) {
  const r = await kidCall(env, 'GET', '/session/get?sessionId=' + encodeURIComponent(sessionId));
  if (!r.ok || !r.data) return null;
  const rec = kidRecord(Object.assign({ sessionId }, r.data));
  if (!rec.sessionId) rec.sessionId = sessionId;
  /* Once connected, connected: a re-read must not forget an approval. */
  const was = await env.DB.get('kid:s:' + sessionId, 'json');
  if (parentSeen || (was && was.parent)) rec.parent = true;
  await env.DB.put('kid:s:' + sessionId, JSON.stringify(rec), { expirationTtl: KID_TTL });
  return rec;
}
/* What k-ID says about an account, if it has ever been through the check.
   null means "never checked", which is not a refusal. */
async function kidFor(env, code) {
  const sid = await env.DB.get('kid:a:' + code);
  if (!sid) return null;
  return (await env.DB.get('kid:s:' + sid, 'json')) || { withdrawn: true };
}
/* IS A PARENT CONNECTED TO THIS ACCOUNT? k-ID answers "off" for anything
   that needs a grown-up's yes whether or not there is a grown-up to give it,
   so on its own that answer would shut the AI for every new teenager with
   nobody able to open it. The permissions are a parent's decision and are
   only enforced once there is a parent: one linked through k-ID, or one who
   has set this account up in the site's own parental control (rules, or the
   parent PIN). */
async function kidParent(env, code, kid) {
  if (kid && kid.parent) return true;
  if (await env.DB.get('rules:' + code)) return true;
  if (await env.DB.get('rpin:' + code)) return true;
  return false;
}

export default {
  /* NOTHING CRASHES WITHOUT SAYING WHY.
     An exception anywhere below used to escape to Cloudflare, which answers
     its own "error code: 1101" page with no CORS header — so the browser saw
     a network failure and the site said "the server could not be reached",
     about a server that was up and had simply thrown. Now every exception
     comes back as JSON with the message, so the page and /health-style
     checks can see the real cause (a KV daily write limit, say). */
  async fetch(request, env, ctx) {
    /* Everything this request writes, counted: see NOBODY GETS TO USE UP. */
    const tally = { n: 0, shares: [] };
    const plain = env;
    if (env.DB) { env = Object.assign({}, env); env.DB = countedDB(plain.DB, tally, env.ROWS); if (ctx && typeof ctx.waitUntil === 'function') env.later = (p) => ctx.waitUntil(p); }
    try {
      return await handle(request, env, ctx, tally);
    } catch (e) {
      const msg = String((e && e.message) || e || 'unknown error').slice(0, 300);
      const limit = /limit|quota|exceeded/i.test(msg);
      return json({ error: limit ? 'the server hit a Cloudflare limit' : 'the server failed',
                    detail: msg }, limit ? 503 : 500);
    } finally {
      if (tally.n && tally.shares.length) await daySpend(plain, tally.shares, tally.n);
    }
  }
};

async function handle(request, env, ctx, tally) {
  {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    /* Answered before the DB guard below, so it can report a missing binding
       instead of failing on it. Two things are worth knowing from a browser:
       which of the two Workers is deployed at this address, and whether its
       binding exists. Deploying the AI Worker here is the mistake that makes
       every community feature fail, and this is what makes it visible —
       ai-worker.js answers /health with worker:"ai". */
    if (new URL(request.url).pathname.replace(/\/+$/, '') === '/health') {
      return json({
        ok: !!env.DB,
        worker: 'leaderboard',
        db: env.DB ? 'bound' : 'MISSING — Settings -> Bindings -> Add -> KV namespace, variable name DB',
        /* Whether this worker will vouch for a signed-in person to the AI
           worker (POST /ai/token). Off changes nothing for anybody. */
        ai_tokens: (typeof env.AI_TOKEN_SECRET === 'string' && env.AI_TOKEN_SECRET.length >= 16)
          ? 'on' : 'off — set AI_TOKEN_SECRET here and on the AI worker, the same value',
        /* Not an error — usernames and passwords work without it. It only
           decides whether the salt handed out for an unregistered username is
           derivable from this file, which is what stops the salt endpoint
           answering "does this person have an account here". Worth saying,
           because nothing else would ever surface it. */
        /* Certificates are signed here or not at all — see the block above
           CERT_TIERS. Unset, /cert/issue refuses rather than signing with a
           default that anybody could compute. */
        certificates: env.CERT_SECRET
          ? 'ready'
          : 'not set — add a Worker secret called CERT_SECRET (any long random string). ' +
            'Until then no certificate can be issued or checked.',
        pepper: env.PEPPER
          ? 'set'
          : 'not set — add a Worker secret called PEPPER (any long random string) ' +
            'so an unused username cannot be told apart from a taken one, and so ' +
            'the stored visitor tags cannot be walked back to IP addresses',
        /* One-time passes for somebody who chose the wrong age — see THE
           OWNER, AND LETTING SOMEBODY BACK IN. */
        aiModerator: env.AI ? 'on' : 'off — add a Workers AI binding called AI, and messages the word rules let through are read by Llama Guard too',
        limiter: env.METER ? 'durable object (exact, no KV writes)'
          : 'memory, with a KV lock after too many tries — bind METER to make it exact (see wrangler.server.toml)',
        sharedRows: env.ROWS ? 'durable object (nothing written at the same moment is lost)'
          : 'KV, with a second look after writing — bind ROWS to make it exact (see wrangler.server.toml)',
        agePasses: (typeof env.OWNER_PASS === 'string' && env.OWNER_PASS.length >= 8)
          ? 'ready'
          : 'not set — add a Worker secret called OWNER_PASS here, the same phrase as on the AI worker, '
            + 'to be able to make an unlock link for somebody who chose the wrong age',
        /* The k-ID age check's server step. Off changes nothing: the page
           then relies on the browser's own answer, as it did before. */
        kid: kidReady(env)
          ? 'ready — ' + (/^live$/i.test(String(env.KID_ENV || '')) ? 'live' : 'test') + ' service'
            + (env.KID_WEBHOOK_SECRET ? ', webhook on' : ', webhook off')
          : 'not set — add a Worker secret called KID_SECRET_KEY (the secret API key from k-ID). '
            + 'Until then the age check is the browser\'s word only',
        parentEmail: (env.MAIL_KEY && env.MAIL_FROM)
          ? 'ready — sending through ' + String(env.MAIL_PROVIDER || 'resend')
          : 'not set — add Worker secrets MAIL_KEY (an email provider API key) and MAIL_FROM '
            + '(a verified sender). Until then the Family Dashboard cannot confirm a parent, '
            + 'and it will say so rather than showing the code on screen',
        hint: env.DB ? 'Put this address in NC_SERVER in nova.js.'
                     : 'The community pages stay offline until DB is bound.'
      }, env.DB ? 200 : 500);
    }

    if (!env.DB) return json({ error: 'KV namespace DB is not bound — see the setup notes at the top of this file' }, 500);

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    /* Hashed once per request. Everything below uses `who`; `ip` survives only
       so nameOwner() can recognise a record written before this change. */
    const who = await visitorHash(env, ip);
    /* ---------- k-ID webhook ----------
       Before the JSON parse below, because the signature is over the exact
       bytes that were sent and a body that has been parsed and written out
       again is not those bytes.

       k-ID calls this when something about a session changes away from the
       browser — a parent approving from their own phone is the case that
       matters. It is told nothing it can use on its own: the event only
       makes this worker ask k-ID for the session again, with the secret key,
       and only for a session this worker already claimed. */
    if (path === '/kid/webhook' && request.method === 'POST') {
      if (!kidReady(env) || typeof env.KID_WEBHOOK_SECRET !== 'string' || env.KID_WEBHOOK_SECRET.length < 8) {
        return json({ error: 'k-ID webhooks are not switched on',
          detail: 'set Worker secrets KID_SECRET_KEY and KID_WEBHOOK_SECRET' }, 503);
      }
      const raw = await request.text();
      if (raw.length > 64 * 1024) return json({ error: 'too large' }, 413);
      const ts = String(request.headers.get('X-Signature-Timestamp') || '');
      const sig = String(request.headers.get('X-Signature-Hmac-Sha256') || '').toLowerCase();
      const want = await hmacHex(env.KID_WEBHOOK_SECRET, ts + raw);
      if (!/^\d{9,12}$/.test(ts) || !sameSecret(sig, want)) return json({ error: 'bad signature' }, 401);
      /* k-ID retries within fifteen seconds and no further, so anything much
         older than that is a recording being played back. Its documentation
         gives no figure; five minutes allows for a slow clock. */
      if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return json({ error: 'stale' }, 401);
      let ev = null;
      try { ev = JSON.parse(raw); } catch (e) { return json({ error: 'bad json' }, 400); }
      const type = String((ev && ev.eventType) || '');
      const data = (ev && ev.data) || {};
      const sid = kidId(data.sessionId);
      if (sid && await env.DB.get('kid:s:' + sid)) {
        /* TAKEN BACK IS NOT "NEVER ASKED". What k-ID said is deleted, and a mark stays, or
           the child would have the AI back the moment a parent withdrew everything. */
        if (type === 'Session.Delete') await env.DB.put('kid:s:' + sid, JSON.stringify({ withdrawn: true, at: Date.now() }), { expirationTtl: KID_TTL });
        else if (((await env.DB.get('kid:s:' + sid, 'json')) || {}).withdrawn) return json({ ok: true });
        /* An approval that names an approver is a grown-up connecting. The
           address itself is not kept. */
        else await kidRefresh(env, sid, type === 'Challenge.StateChange' && data.status === 'PASS' && !!data.approverEmail);
      }
      return json({ ok: true });
    }

    let body = {};
    if (request.method === 'POST') {
      try { body = await request.json(); } catch (e) { return json({ error: 'bad json' }, 400); }
      if (!body || typeof body !== 'object') body = {};
      /* the backup is sent with its key alone */
      /* WHOSE WRITING THIS IS. Proved, not claimed: the code with its key, or a
         key this server has already tied to an account. */
      let whose = '', signed = false, fresh = false;
      if (validKey(body.key)) {
        const code = cleanCode(body.code || '');
        if (code) {
          const row = typeof env.DB.getWithMetadata === 'function' ? await env.DB.getWithMetadata('code:' + code) : { value: await env.DB.get('code:' + code) };
          if (row && row.value && sameSecret(row.value, String(body.key))) { whose = code; signed = true; fresh = !!(row.metadata && row.metadata.d === today()); }
        } else {
          /* A backup is sent with its key alone. Until the key has been tied to
             an account from before today it counts on the address as well. */
          const of = (await env.DB.get('k2c:' + body.key)) || '';
          const row = of && typeof env.DB.getWithMetadata === 'function' ? await env.DB.getWithMetadata('code:' + of) : null;
          fresh = !of || !row || !row.value || !!(row.metadata && row.metadata.d === today());
          if (path === '/save') { whose = 'k' + (await sha256Hex('save|' + body.key)).slice(0, 24); signed = true; }
          else { whose = of; signed = !!of; }
        }
      }
      const shares = dayShares(path, whose, who, signed, fresh);
      const full = DAY_READS.test(path) ? '' : await dayUsedUp(env, shares);
      if (full) return json({ error: 'too much for one day', why: 'day', of: full,
        detail: full === 'account' ? 'This account has saved as much as one account can in a day. What is on this device is safe, and saving starts again at midnight UTC.'
          : 'This internet connection has saved as much as one can in a day. What is on this device is safe, and saving starts again at midnight UTC.' }, 429);
      if (tally) tally.shares = shares;
    }

    /* ---------- the two doors in front of everything ----------
       Adults stay out of the teen spaces (see ADULT_AGE), and nobody gets in
       without having said how old they are: an account that never answered used
       to walk past both the adult rule and the under-13 one. Then what a parent
       switched off. */
    if ((TEEN_ONLY.has(path) || LOCK_OF[path]) && request.method === 'POST') {
      const tcode = (await proves(env, body)) || (validKey(body.key) ? await env.DB.get('k2c:' + body.key) : '');
      if (tcode) {
        const [rec, rules] = await Promise.all([env.DB.get('minor:' + tcode, 'json'), env.DB.get('rules:' + tcode, 'json')]);
        if (rec && rec.blocked) {
          if (!barredMem.list.includes(tcode)) await setBarred(env, tcode, true);      /* barred before there was a list */
          return json({ error: 'under-13', detail: 'This account is registered to someone under 13 and cannot post, score or publish.' }, 403);
        }
        if (TEEN_ONLY.has(path) && !(rec && rec.age)) {
          return json({ error: 'age_needed', detail: 'Answer the age question on NovaClip first, then try again.' }, 403);
        }
        if (TEEN_ONLY.has(path) && ageNow(rec) >= ADULT_AGE) {
          return json({ error: 'adult', why: 'Community, groups, friends and the Academy are for teen creators (13-18). '
                        + 'The editor and the AI tools are all yours.' }, 403);
        }
        const until = TEEN_ONLY.has(path) ? await suspendedFor(env, tcode) : 0;
        if (until) return json({ error: 'suspended', until, why: (await env.DB.get('suspwhy:' + tcode)) || 'community guidelines' }, 403);
        const off = offFor(rules, LOCK_OF[path]);
        if (off) {
          return json({ error: 'parent_off', off, what: LOCK_OF[path], detail: off === 'quiet'
            ? 'It is quiet hours. A parent set these in the Family Dashboard.'
            : 'A parent switched this off in the Family Dashboard.' }, 403);
        }
      }
    }

    /* ---------- age passes ---------- */
    if (path === '/age/pass/mint' && request.method === 'POST') {
      if (!ownerSet(env)) {
        return json({ error: 'the owner passphrase is not set on this server',
          detail: 'add a Worker secret called OWNER_PASS on this worker, the same phrase as on the AI worker' }, 503);
      }
      if (!(await isOwnerSession(env, body.owner))) {
        if (await rateLimited(env, 'owner:' + who, 500)) return json({ error: 'too many wrong tries; wait ten minutes' }, 429);
        return json({ error: 'that is not the owner' }, 403);
      }
      const pass = randomFrom(CODE_ALPHABET, 20);
      await env.DB.put('agepass:' + pass, JSON.stringify({ at: Date.now() }), { expirationTtl: AGE_PASS_DAYS * 86400 });
      return json({ ok: true, pass: pass, days: AGE_PASS_DAYS });
    }

    if (path === '/age/pass/use' && request.method === 'POST') {
      if (await rateLimited(env, 'agepass:' + who, 1500)) return json({ ok: false, error: 'slow down' }, 429);
      const pass = String(body.pass || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (pass.length !== 20) return json({ ok: false, error: 'that is not a pass' }, 400);
      if (!(await env.DB.get('agepass:' + pass))) return json({ ok: false, error: 'used or expired' }, 404);
      /* Once. Gone before anything else is done with it. */
      await env.DB.delete('agepass:' + pass);
      /* The mark on the account goes too, on proof of the account — without
         that, signing in would put the block straight back. */
      let account = false;
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      if (code && key) {
        const owner = await env.DB.get('code:' + code);
        if (owner && owner === key) {
          const was = await env.DB.get('minor:' + code, 'json');      /* what the parent said stays */
          if (was && was.kid) await env.DB.put('minor:' + code, JSON.stringify({ kid: was.kid })); else await env.DB.delete('minor:' + code); await setBarred(env, code, false); account = true; }
      }
      return json({ ok: true, account: account });
    }

    /* ---------- k-ID claim ----------
       The page posts the one-time claim token here the moment the widget
       hands it over. This worker swaps it with k-ID for the session it
       stands for, reads that session, keeps the short record described
       above, and — when the page says which account is signed in, and proves
       it with the key — ties the session to that account, which is what
       /ai/token consults.

       With no KID_SECRET_KEY this answers 503 and the page carries on with
       the browser's word, exactly as it did before this existed. */
    if (path === '/kid/claim' && request.method === 'POST') {
      if (!kidReady(env)) {
        return json({ error: 'the k-ID server step is not switched on',
          detail: 'set a Worker secret called KID_SECRET_KEY on this worker' }, 503);
      }
      const token = String(body.claimToken || '');
      if (token.length < 8 || token.length > 600 || /\s/.test(token)) return json({ error: 'no claim token' }, 400);
      if (await rateLimited(env, 'kidclaim:' + who, 1500)) return json({ error: 'slow down' }, 429);
      const r = await kidCall(env, 'POST', '/client/claim', { claimToken: token });
      if (!r.ok) {
        const kerr = (r.data && typeof r.data.error === 'string') ? r.data.error.slice(0, 60) : '';
        if (r.status === 401 || r.status === 403) await alarm(env, 'kid-key', 'k-ID refused this worker\'s key (' + r.status + ')');
        return json({ error: r.status === 400 ? 'that claim token is not valid any more' : 'k-ID could not be reached',
                      kid: kerr, upstream: r.status }, r.status === 400 ? 400 : 502);
      }
      const d = r.data || {};
      const sid = kidId(d.sessionId);
      if (d.status !== 'PASS' || !sid) {
        return json({ ok: false, status: String(d.status || 'UNKNOWN').slice(0, 24) });
      }
      const rec = await kidRefresh(env, sid);
      /* Tied to an account only on proof of the account. */
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      let linked = false;
      if (code && key) {
        const owner = await env.DB.get('code:' + code);
        if (owner && owner === key) { await env.DB.put('kid:a:' + code, sid, { expirationTtl: KID_TTL }); linked = true; }
      }
      return json({ ok: true, status: 'PASS', sessionId: sid, linked: linked,
                    sessionStatus: rec ? rec.status : '', ageStatus: rec ? rec.ageStatus : '',
                    parent: !!(rec && rec.parent),
                    permissions: rec ? rec.permissions : null });
    }

    /* Ask again — after a parent has changed something. Only for a session
       this worker has already claimed, so it cannot be used to look up
       somebody else's. */
    if (path === '/kid/session' && request.method === 'POST') {
      if (!kidReady(env)) return json({ error: 'the k-ID server step is not switched on' }, 503);
      const sid = kidId(body.sessionId);
      if (!sid || ((await env.DB.get('kid:s:' + sid, 'json')) || { withdrawn: true }).withdrawn) return json({ error: 'not a session this server knows' }, 404);
      const fresh = (await rateLimited(env, 'kidsess:' + sid, 8000)) ? null : await kidRefresh(env, sid);
      const rec = fresh || (await env.DB.get('kid:s:' + sid, 'json'));
      return json({ ok: true, sessionId: sid, sessionStatus: rec.status, ageStatus: rec.ageStatus,
                    permissions: rec.permissions, fresh: !!fresh });
    }

    // ---------- accounts ----------
    if (path === '/account' && request.method === 'POST') {
      if (await rateLimited(env, 'acct:' + who, 1500)) return json({ error: 'slow down' }, 429);
      const key = newKey();
      let code = newCode(), tries = 0;
      // a collision here would hand someone else's save to a stranger
      while (await env.DB.get('code:' + cleanCode(code)) && tries++ < 5) code = newCode();
      /* The day it was made rides on the record itself: see AN ADDRESS IS NOT A PERSON. */
      await env.DB.put('code:' + cleanCode(code), key, { metadata: { d: today() } });
      await env.DB.put('save:' + key, JSON.stringify({ data: {}, at: Date.now() }));
      return json({ key, code });
    }

    if (path === '/account/code' && request.method === 'POST') {
      const key = String(body.key || '');
      if (!validKey(key)) return json({ error: 'bad key' }, 400);
      /* EIGHT HUNDRED READS EACH, of a hundred thousand a day, so every page counts
         towards the twelve an address has in ten minutes, and the place to go on
         from is signed for the key it was given to. */
      if (await rateLimited(env, 'codeof:' + who, body.cursor ? 0 : 1500)) return json({ error: 'slow down' }, 429);
      const mark = async (c) => (await hmacHex(pinSecret(env), 'cursor|' + key + '|' + c)).slice(0, 24);
      const sent = /^([0-9a-f]{24})\.([^]{1,600})$/.exec(String(body.cursor || ''));
      if (body.cursor && !(sent && sameSecret(sent[1], await mark(sent[2])))) return json({ error: 'start the search again' }, 400);
      const f = await codeForKey(env, key, sent ? sent[2] : '');
      if (f.old) return wrongKey(env, key);
      if (f.cursor) return json({ ok: true, cursor: (await mark(f.cursor)) + '.' + f.cursor });
      return f.code ? json({ ok: true, code: spell(f.code) }) : json({ error: 'no such save' }, 404);
    }

    /* The salt, handed out before anyone has proved anything — see saltFor.
       GET so it can be cached by nothing and read by anything; there is no
       secret in the answer. */
    if (path === '/account/salt' && request.method === 'GET') {
      const user = cleanUser(url.searchParams.get('u'));
      if (!validUser(user)) return json({ error: 'that username will not work' }, 400);
      const s = await saltFor(env, user);
      return json({ salt: s.salt, rounds: s.rounds });
    }

    if (path === '/account/register' && request.method === 'POST') {
      if (await rateLimited(env, 'reg:' + who, 15000)) return json({ error: 'slow down' }, 429);
      const user = cleanUser(body.username);
      if (!validUser(user)) {
        return json({ error: 'A username is 3 to 20 characters: letters, numbers, and . _ - in the middle.' }, 400);
      }
      if (!validAuth(body.authKey)) return json({ error: 'bad request' }, 400);
      if (await env.DB.get('user:' + user)) {
        return json({ error: 'that username is taken' }, 409);
      }

      /* An existing device already has a key and a save on it. Registering
         should put a name on THAT account rather than silently starting an
         empty one and orphaning everything they have done — which is what
         handing back a fresh key would do. */
      let key = validKey(body.key) ? body.key : null;
      let code = null, fresh = false;
      /* TWO PEOPLE, ONE NAME, ONE MOMENT. Both were told it was theirs, and the first
         one's password never worked again. */
      const first = await claim(env, 'user:' + user, (await sha256Hex('take|' + body.authKey)).slice(0, 24));      /* the same person may press again */
      if (first === false) return json({ error: 'that username is taken' }, 409);
      if (key && !(await env.DB.get('save:' + key))) key = null;   // key we have never seen

      if (key) {
        /* The code is only believed when it belongs to that key. */
        code = (await proves(env, { code: body.code, key })) ? String(body.code).toUpperCase() : null;
        if (!code) { const c = await env.DB.get('k2c:' + key); if (c && (await env.DB.get('code:' + c)) === key) code = spell(c); }
      } else {
        key = newKey(); fresh = true;
        code = newCode();
        let tries = 0;
        while (await env.DB.get('code:' + cleanCode(code)) && tries++ < 5) code = newCode();
        await env.DB.put('code:' + cleanCode(code), key);
        await env.DB.put('save:' + key, JSON.stringify({ data: {}, at: Date.now() }));
      }

      const salt = (await saltFor(env, user)).salt;
      const hash = await sha256Hex(body.authKey + '|' + salt);
      await env.DB.put('user:' + user, JSON.stringify({
        key, code: code ? cleanCode(code) : undefined, salt, rounds: PBKDF2_ROUNDS, hash, at: Date.now()
      }));
      if (first === null) {
        await pause(env, 1000 + Math.random() * 500);
        const now = await env.DB.get('user:' + user, 'json');
        if (now && now.hash !== hash) {
          if (fresh) { await env.DB.delete('code:' + cleanCode(code)); await env.DB.delete('save:' + key); }
          return json({ error: 'that username is taken' }, 409);
        }
      }
      return json({ ok: true, key, code, username: user });
    }

    if (path === '/account/login' && request.method === 'POST') {
      const user = cleanUser(body.username);
      /* Per username AND per address. Per username alone lets one attacker
         lock a real person out of their own account by guessing at it; per
         address alone lets a spread of usernames through from one machine. */
      if (await rateLimited(env, 'login:' + user, 1500) ||
          await rateLimited(env, 'loginip:' + who, 800)) {
        return json({ error: 'too many tries just now — wait a moment' }, 429);
      }
      if (!validUser(user) || !validAuth(body.authKey)) {
        return json({ error: 'that username and password do not match' }, 401);
      }
      const row = await env.DB.get('user:' + user, 'json');
      /* Same message and the same work whether the username exists or not.
         "No such user" versus "wrong password" is the same enumeration the
         salt endpoint goes to trouble to avoid. */
      const expect = row ? row.hash : await sha256Hex('no-such-user|' + user);
      const got = await sha256Hex(body.authKey + '|' + (row ? row.salt : (await saltFor(env, user)).salt));
      if (!row || !sameSecret(expect, got)) {
        return json({ error: 'that username and password do not match' }, 401);
      }
      /* THE CODE SAYS WHICH KEY IS THE ACCOUNT'S. The trail of changed keys is
         only for a row that does not know its code: a change that stopped half
         way has moved one and not the other. */
      let code = row.code || (await env.DB.get('k2c:' + row.key)) || '';
      let key = (code && await env.DB.get('code:' + code)) || await currentKey(env, row.key);
      if (!code) code = (await env.DB.get('k2c:' + key)) || '';
      /* A second username of an account that was deleted. It used to answer ok with
         a key that opens nothing. */
      if (code ? !(await env.DB.get('code:' + code)) : !(await env.DB.get('save:' + key))) {
        await env.DB.delete('user:' + user);
        return json({ error: 'that username and password do not match' }, 401);
      }
      if (key !== row.key || (code && !row.code)) {
        /* A NAME ON AN ACCOUNT WHOSE KEY WAS CHANGED. Whoever held the old key
           could have put it there. The names that follow are the one signed in
           where the change was made, and any that person said was theirs. */
        const ok = key !== row.key && code ? await env.DB.get('uok:' + code, 'json') : null;
        if (ok && !ok.includes(user)) {
          return json({ error: 'name_held', detail: 'This username is on hold: the account it opens was given a new lock, and '
            + 'the name was not confirmed as yours. On the device where you are signed in, open Profile, press “Usernames of this account” and then “It is mine”. '
            + 'Or sign in with your recovery code. If you have neither, write to us from the Report page and we will look into it.' }, 403);
        }
        row.key = key; if (code) row.code = code;
        await env.DB.put('user:' + user, JSON.stringify(row));
      }
      return json({ ok: true, key, username: user, code: code ? spell(code) : undefined });
    }

    /* Changing a password re-derives from the SAME salt, so the browser does
       not need a new one and an old device holding the old password simply
       stops working. The key does not change: it is the account, not the
       credential. */
    if (path === '/account/password' && request.method === 'POST') {
      const user = cleanUser(body.username);
      if (await rateLimited(env, 'pw:' + user, 3000) || await rateLimited(env, 'loginip:' + who, 800)) return json({ error: 'slow down' }, 429);
      if (!validUser(user) || !validAuth(body.authKey) || !validAuth(body.newAuthKey)) {
        return json({ error: 'bad request' }, 400);
      }
      const row = await env.DB.get('user:' + user, 'json');
      if (!row) return json({ error: 'that username and password do not match' }, 401);
      const got = await sha256Hex(body.authKey + '|' + row.salt);
      if (!sameSecret(row.hash, got)) {
        return json({ error: 'that username and password do not match' }, 401);
      }
      row.hash = await sha256Hex(body.newAuthKey + '|' + row.salt);
      row.at = Date.now();
      await env.DB.put('user:' + user, JSON.stringify(row));
      return json({ ok: true });
    }

    /* SIGNING IN WITH A RECOVERY CODE. Sixteen characters, made on request.
       The old eight-character code is refused: it was printed in the public
       feed and handed to friends, so holding it proves nothing. */
    if (path === '/account/resolve' && request.method === 'POST') {
      if (await rateLimited(env, 'resolve:' + who, 1500)) return json({ error: 'too many tries just now — wait a moment' }, 429);
      const raw = cleanRecovery(body.recovery || body.code);
      if (!raw) {
        const old = String(body.recovery || body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^NOVA/, '');
        if (old.length === 8) {
          return json({ error: 'Those short codes no longer sign anybody in. On the device where you are still signed in, '
            + 'open Profile and make a new recovery code, or sign in with your username and password.', old_code: true }, 410);
        }
        return json({ error: 'that code does not look right' }, 400);
      }
      const code = await env.DB.get('rec:' + await sha256Hex('nc-recovery|' + raw));
      const key = code ? await env.DB.get('code:' + code) : null;
      if (!key) return json({ error: 'no account with that code' }, 404);
      return json({ key, code: 'NOVA-' + code.slice(0, 4) + '-' + code.slice(4) });
    }

    if (path === '/account/recovery' && request.method === 'POST') {
      const code = await proves(env, body);
      if (!code) return wrongKey(env, String(body.key || ''));
      if (body.seen === true) { await recoverySeen(env, code); return json({ ok: true }); }
      if (await rateLimited(env, 'recov:' + code, 5000)) return json({ error: 'slow down' }, 429);
      return json({ ok: true, recovery: await newRecovery(env, code, body.hold === true), held: body.hold === true || undefined });
    }

    if (path === '/account/handle' && request.method === 'POST') {
      const code = await proves(env, body);
      if (!code) return wrongKey(env, String(body.key || ''));
      return json({ ok: true, handle: showHandle(await handleOf(env, code)) });
    }

    /* A NEW KEY FOR THE SAME ACCOUNT. Everything filed under the code stays
       where it is; the save moves; the old key opens nothing from here on. The
       page calls this by itself when /account/state says `rotate`, which it
       does for the accounts on the list /admin/exposed made.

       WHOEVER CALLS FIRST KEEPS THE ACCOUNT. If somebody already took the key
       through the hole this closes, they hold the same key the owner does and
       nothing here can tell them apart. A username and password can: the
       owner signs in with those and gets the current key, whatever it is. */
    if (path === '/account/rotate' && request.method === 'POST') {
      const code = cleanCode(body.code || ''), old = String(body.key || ''), next = String(body.next || '');
      const now = code ? await env.DB.get('code:' + code) : null;
      /* THE SAME REQUEST AGAIN: the change was made, or half made, and the
         answer never arrived. Knowing the new key is the proof. */
      const again = validKey(old) && validKey(next) && old !== next && !!now && sameSecret(now, next);
      if (!again && !(await proves(env, body))) return wrongKey(env, old);
      if (await rateLimited(env, 'rotate:' + code, 10000)) return json({ error: 'slow down' }, 429);
      /* The browser names the new key, having written it down first. */
      const key = again || (validKey(next) && next !== old && !(await env.DB.get('rot:' + next))) ? next : newKey();
      /* ONE WRITE DECIDES. Before `code:` moves, everything the new key needs is
         in place and the old one still opens the account. After it, what is left
         is tidying, which asking again finishes. The day's writes can run out
         between any two of these. */
      const list = (await env.DB.get('exposed', 'json')) || {}, mine = cleanUser(body.username || '');
      if (!again) {
        /* ONLY EVER A COPY OF A SAVE, never an empty one, and never over one that is
           there. Another data centre may show yesterday's `code:` for a minute;
           asked again in that minute, this used to find the old save gone and put
           an empty one on top of the good one. */
        const from = await env.DB.get('save:' + old), there = await env.DB.get('save:' + key);
        if (from && !there) await env.DB.put('save:' + key, from);
        else if (!from && !there) return json({ error: 'try again in a minute' }, 503);
        const held = await env.DB.get('certof:' + old);
        if (held) await env.DB.put('certof:' + key, held);
        /* A name that does open this account. The page may send one that is only
           for show, and then nobody's is confirmed and the answer asks. */
        if (body.username !== undefined) {
          const row = validUser(mine) ? await env.DB.get('user:' + mine, 'json') : null;
          await env.DB.put('uok:' + code, JSON.stringify(row && (row.code === code || row.key === old) ? [mine] : []));
        }
        await env.DB.put('code:' + code, key);
      }
      if (!(await env.DB.get('rot:' + old))) await env.DB.put('rot:' + old, key);
      if (!(await env.DB.get('rdone:' + code))) await env.DB.put('rdone:' + code, '1');
      if (await env.DB.get('certof:' + old)) await env.DB.delete('certof:' + old);
      if (await env.DB.get('save:' + old)) await env.DB.delete('save:' + old);
      return json({ ok: true, key, recovery: await newRecovery(env, code), names: ((list.names || {})[code] || []).filter((x) => x !== mine) });
    }

    /* "That username is mine too", or "I never made it", from whoever holds the
       account's present key. */
    if (path === '/account/names' && request.method === 'POST') {
      const code = await proves(env, body);
      if (!code) return wrongKey(env, String(body.key || ''));
      if (body.act === 'list') {
        if (!body.cursor && await rateLimited(env, 'nameslist:' + code, 5000)) return json({ error: 'slow down' }, 429);
        const r = await usernamesOf(env, code, String(body.cursor || '').slice(0, 600)), fine = await env.DB.get('uok:' + code, 'json');
        return json({ ok: true, names: r.names.map((x) => ({ ...x, held: !!fine && !fine.includes(x.name) })), cursor: r.cursor || undefined });
      }
      const user = cleanUser(body.username || '');
      const row = validUser(user) ? await env.DB.get('user:' + user, 'json') : null;
      const theirs = row && (row.code || (await env.DB.get('k2c:' + row.key)) || '') === code;
      if (!theirs) return json({ error: 'that username is not on this account' }, 404);
      if (await rateLimited(env, 'names:' + code, 1500)) return json({ error: 'slow down' }, 429);
      const ok = (await env.DB.get('uok:' + code, 'json')) || [];
      if (body.act === 'keep') { if (!ok.includes(user)) await env.DB.put('uok:' + code, JSON.stringify([...ok, user].slice(-20))); }
      else if (body.act === 'remove') {
        /* This is the answer to the question a key change asks. Without one, or for
           a name already confirmed, whoever holds the key could take away the way
           back in. */
        if (!(await env.DB.get('uok:' + code)) || ok.includes(user)) return json({ error: 'change the key first, then answer for this username' }, 409);
        await env.DB.delete('user:' + user);
      }
      else return json({ error: 'keep or remove?' }, 400);
      return json({ ok: true });
    }

    /* The same question, settled by the owner of the site for somebody who has
       neither the present key nor a recovery code. */
    if (path === '/admin/name' && request.method === 'POST') {
      if (!(await isOwnerSession(env, body.owner))) {
        if (await rateLimited(env, 'owner:' + who, 500)) return json({ error: 'wait ten minutes' }, 429);
        return json({ error: 'that is not the owner' }, 403);
      }
      const user = cleanUser(body.username || ''), row = validUser(user) ? await env.DB.get('user:' + user, 'json') : null;
      if (!row) return json({ error: 'nobody has that username' }, 404);
      const code = row.code || (await env.DB.get('k2c:' + row.key)) || '', ok = code ? await env.DB.get('uok:' + code, 'json') : null;
      if (body.act === 'keep' && code && ok && !ok.includes(user)) await env.DB.put('uok:' + code, JSON.stringify([...ok, user].slice(-20)));
      if (body.act === 'remove') await env.DB.delete('user:' + user);
      return json({ ok: true, username: user, at: row.at, held: !!(ok && !ok.includes(user)), others: (ok || []).length });
    }

    /* EVERYTHING ABOUT THIS ACCOUNT, GONE. There was no way to ask for that: a
       person could sign out, and the server kept it all.

       A parent's PIN is needed where there is one, because deleting the
       account would otherwise be a way out of the rules on it. What stays:
       a payment's own number, so the same payment is not used twice, and a
       lesson somebody already bought, without the teacher's name. A running
       subscription lives at Stripe and has to be cancelled there: the answer
       says when there is one. */
    if (path === '/account/delete' && request.method === 'POST') {
      const code = await proves(env, body);
      if (!code) return wrongKey(env, String(body.key || ''));
      if (await env.DB.get('rpin:' + code)) { const no = await parentOnly(env, code, body); if (no) return no; }
      const key = String(body.key), get = (k) => env.DB.get(k, 'json'), drop = (k) => env.DB.delete(k);
      const paying = livePlans(await get('pro:' + code)).length > 0;

      /* out of other people's lists, and off the walls */
      for (const f of (await get('fr:' + code)) || []) {
        await thin(env, 'fr:' + f.code, (x) => x.code !== code);
      }
      const rooms = ['main'];
      for (const id of (await get('mygrp:' + code)) || []) {
        const g = await outOfGroup(env, id, code);
        if (g) rooms.push('g-' + id);
      }
      /* and the groups it left with something of its own still in them */
      for (const id of (await get('wasgrp:' + code)) || []) if (!rooms.includes('g-' + id)) rooms.push('g-' + id);
      for (const r of rooms) {
        /* and what they said under other people's posts */
        await change(env, 'feed:' + r, (posts) => {
          const left = (posts || []).filter((p) => p.code !== code);
          let cut = left.length !== (posts || []).length;
          for (const p of left) {
            if (!p.replies || !p.replies.some((x) => x.code === code)) continue;
            p.replies = p.replies.filter((x) => x.code !== code); cut = true;
            if (!p.replies.length) delete p.replies;
          }
          return cut ? left : undefined;
        }, (posts) => !(posts || []).some((p) => p.code === code || (p.replies || []).some((x) => x.code === code)));
      }
      /* DELETING THE ACCOUNT DOES NOT DELETE THE REPORT. Somebody who was reported
         could do it before anybody had looked, and the child who asked for help was
         told a person would. An open row stays for 30 days at most: the words and the
         reason, without the name or the account. What was dealt with goes, and so do
         this person's own appeals. */
      const about = (r) => r && r.code === code, nobody = (r) => { const { code: c, name, face, ...left } = r; return { ...left, gone: Date.now() }; };
      const stays = (r) => r.state === 'open' && r.kind !== 'appeal';
      await changeQueue(env, (q) => q.some(about) ? q.filter((r) => !about(r) || stays(r)).map((r) => about(r) ? nobody(r) : r) : undefined, (q) => !(q || []).some(about));
      for (const r of (await strayReports(env)).filter(about)) {
        if (stays(r)) await env.DB.put('mq:' + r.postId, JSON.stringify(nobody(r)), { expirationTtl: 7 * 86400 }); else await drop('mq:' + r.postId);
      }

      /* friend requests it sent, waiting on other people's lists */
      const asked = (await env.DB.list({ prefix: 'frq:', limit: 200 })).keys.map((k) => k.name).filter((k) => k !== 'frq:' + code);
      for (let i = 0; i < asked.length; i += 50) {
        const part = asked.slice(i, i + 50), lists = await Promise.all(part.map(get));
        for (let j = 0; j < part.length; j++) if ((lists[j] || []).some((x) => x.code === code)) await thin(env, part[j], (x) => x.code !== code);
      }

      /* names on the score boards, this one and any it used before */
      const boards = {}, name = cleanName(body.name), names = new Set(body.name ? [name] : []);
      for (const g of ['typing', 'flap', 'reaction', 'aim', 'reactionbest', 'aimaccuracy']) {
        boards[g] = (await get('scores:' + g)) || [];
        for (const r of boards[g]) if (names.size < 250) names.add(r.name);
      }
      const theirs = new Set();
      await Promise.all([...names].map(async (x) => { if ((await env.DB.get('name:' + String(x).toLowerCase())) === key) theirs.add(x); }));
      for (const x of theirs) await drop('name:' + String(x).toLowerCase());
      for (const g in boards) {
        const left = boards[g].filter((r) => !theirs.has(r.name));
        if (left.length !== boards[g].length) await env.DB.put('scores:' + g, JSON.stringify(left));
      }
      const user = cleanUser(body.username || '');
      const u = validUser(user) ? await get('user:' + user) : null;
      if (u && (u.key === key || (await currentKey(env, u.key)) === key)) await drop('user:' + user);
      /* and every other username of the account. One this does not reach goes the
         first time somebody tries to sign in with it. */
      for (const x of (await usernamesOf(env, code, '', 300)).names) await drop('user:' + x.name);

      /* lessons: off the shelf, and the author's name off the ones people have */
      const prof = await get('prof:' + code);
      if (prof && prof.name) await drop('tname:' + prof.name.toLowerCase());
      const mine = (await get('mine:' + code)) || [];
      for (const id of mine) {
        const l = await get('lst:' + (id.id || id));
        if (l && l.code === code) await change(env, 'lst:' + l.id, (x) => x && x.code === code ? { ...x, hidden: true, by: '', serial: '', code: 'deleted' } : undefined, (x) => !x || x.code !== code);
      }
      if (mine.length) await thin(env, 'lstidx', (x) => !mine.some((m) => (m.id || m) === shelfId(x)));

      const cert = await get('certof:' + key), numbers = new Set(certsOf(cert).map((x) => x.serial));
      /* Numbers from before the list was kept are only in the browser's own copy,
         and are taken down when they carry the name this account's certificate has. */
      try {
        for (const x of JSON.parse((((await get('save:' + key)) || {}).data || {}).nc_certs || '[]').slice(0, 9)) {
          const c = cleanSerial(x && x.serial), r = c && !numbers.has(c) ? await get('cert:' + c) : null;
          if (r && !r.w && cert && r.name === cert.name) numbers.add(c);
        }
      } catch (e) {}
      for (const c of numbers) await drop('cert:' + c);
      const rec = await env.DB.get('recof:' + code), h = await env.DB.get('hof:' + code), kid = await env.DB.get('kid:a:' + code);
      for (const x of String(rec || '').split(',')) if (x) await drop('rec:' + x);
      if (h) await drop('hnd:' + h);
      if (kid) await drop('kid:s:' + kid);
      for (const k of ['save:', 'k2c:', 'certof:']) await drop(k + key);
      for (const k of ['recof:', 'hof:', 'fr:', 'frq:', 'mygrp:', 'prof:', 'teach:', 'mine:', 'got:', 'earn:', 'tstats:', 'wal:', 'free:', 'age:',
        'rules:', 'kidtz:', 'rpin:', 'pintry:', 'pmail:', 'pmailok:', 'aitrial:', 'pro:', 'minor:', 'rdone:', 'uok:', 'rate:', 'warn:', 'appeal:', 'kid:a:', 'wasgrp:', 'no:', 'news:', 'code:']) await drop(k + code);
      /* so that another device that was signed in can say what happened */
      await env.DB.put('gone:' + (await sha256Hex('nc-gone|' + key)), '1', { expirationTtl: 180 * 86400 }).catch(() => {});
      return json({ ok: true, deleted: true, paying });
    }

    /* The owner's one-time job after this is deployed: find every account whose
       code was shown to somebody else — in a feed, or on a friends list — and
       put them on the list. Reads a lot, writes one key. Changes no account by
       itself. */
    if (path === '/admin/exposed' && request.method === 'POST') {
      if (!(await isOwnerSession(env, body.owner))) {
        if (await rateLimited(env, 'owner:' + who, 500)) return json({ error: 'wait ten minutes' }, 429);
        return json({ error: 'that is not the owner' }, 403);
      }
      /* Read in pieces: one request may only read so much. What has been found so
         far waits in a draft, and becomes the list at the end, if it was asked
         to. `cursor` is "which kind : where in it : how far down". */
      const from = body.cursor ? String(body.cursor).split('|') : null;
      const draft = (from && (await env.DB.get('exposed:draft', 'json'))) || { codes: ((await env.DB.get('exposed', 'json')) || {}).codes || [], names: {} };
      const codes = new Set(draft.codes), names = draft.names || {};
      const KINDS = ['mod:queue', 'feed:', 'fr:', 'frq:', 'user:'];
      let kind = from ? Number(from[0]) || 0 : 0, cursor = from ? from[1] || undefined : undefined, reads = 0;
      while (kind < KINDS.length && reads < 700) {
        const prefix = KINDS[kind], page = await env.DB.list({ prefix, cursor, limit: prefix === 'user:' ? 250 : 500 });
        for (let i = 0; i < page.keys.length; i += 40) {
          await Promise.all(page.keys.slice(i, i + 40).map(async ({ name: k }) => {
            const v = await env.DB.get(k, 'json'); reads++;
            if (!v) return;
            if (prefix === 'user:') {
              let c = v.code; if (!c) { c = await env.DB.get('k2c:' + v.key); reads++; }
              if (c && codes.has(c)) names[c] = [...new Set([...(names[c] || []), k.slice(5)])];
              return;
            }
            /* ONLY WHAT WAS THERE WHILE CODES WERE BEING SHOWN. A post or a
               friend from after that was never seen with a code on it. */
            const shown = (Array.isArray(v) ? v : []).filter((x) => x && x.code && !(x.at >= CODES_HIDDEN_FROM));
            for (const x of shown) codes.add(x.code);
            /* Friends saw each other's: whose list it is counts too. */
            if (shown.length && (prefix === 'fr:' || prefix === 'frq:')) codes.add(k.slice(prefix.length));
          }));
        }
        if (page.list_complete) { kind++; cursor = undefined; } else cursor = page.cursor;
      }
      const all = { codes: [...codes], names, at: Date.now() };
      if (kind < KINDS.length) {
        await env.DB.put('exposed:draft', JSON.stringify(all), { expirationTtl: 86400 });
        return json({ ok: true, accounts: codes.size, applied: false, cursor: kind + '|' + (cursor || '') });
      }
      if (body.apply === true) { await env.DB.put('exposed', JSON.stringify(all)); exposedMem = { at: 0, set: null }; }
      if (from) await env.DB.delete('exposed:draft');
      return json({ ok: true, accounts: codes.size, applied: body.apply === true });
    }

    // ---------- saves ----------
    /* Putting a plan back by hand: somebody who paid before the account kept a
       record of it, or a payment that has to be made good. The owner only. */
    if (path === '/admin/plan' && request.method === 'POST') {
      if (!(await isOwnerSession(env, body.owner))) {
        if (await rateLimited(env, 'owner:' + who, 500)) return json({ error: 'wait ten minutes' }, 429);
        return json({ error: 'that is not the owner' }, 403);
      }
      const h = cleanHandle(body.handle);
      const code = h ? await env.DB.get('hnd:' + h) : null;
      if (!code) return json({ error: 'no account with that NovaClip ID' }, 404);
      const plan = SUB_PLANS.concat(COURSES).includes(body.plan) ? body.plan : '', course = COURSES.includes(plan);
      const months = Math.min(24, Math.max(1, parseInt(body.months, 10) || 0));
      if (!plan || (!course && !parseInt(body.months, 10))) return json({ error: 'say which plan and for how many months' }, 400);
      const pro = (await env.DB.get('pro:' + code, 'json')) || { plans: [], until: {} };
      /* a course has no end */
      payer(pro, plan, 'owner', course ? 0 : Date.now() + months * 31 * 86400000);
      pro.updated = Date.now();
      await env.DB.put('pro:' + code, JSON.stringify(pro));
      return json({ ok: true, plan, until: pro.until[plan] || 0 });
    }

    if (path === '/save' && request.method === 'GET') {
      /* The key belongs in a header. In the address it ends up in logs and
         histories. Copies of the page from before 23 December 2026 still send
         ?key=; take this fallback out once they have aged out (March 2027). */
      const key = request.headers.get('X-NC-Key') || url.searchParams.get('key');
      if (!validKey(key)) return json({ error: 'bad key' }, 400);
      const row = await env.DB.get('save:' + key, 'json');
      if (!row) {
        if (await env.DB.get('rot:' + key)) return wrongKey(env, key);
        return json({ error: 'no such save' }, 404);
      }
      return json({ data: row.data, at: row.at });
    }

    if (path === '/save' && request.method === 'POST') {
      const key = body.key;
      if (!validKey(key)) return json({ error: 'bad key' }, 400);
      if (await rateLimited(env, 'save:' + key, SAVE_COOLDOWN_MS)) return json({ error: 'slow down' }, 429);
      const existing = await env.DB.get('save:' + key);
      if (!existing) return json({ error: 'no such save' }, 404);
      /* No data is a mistake in whoever sent it, not a wish to have nothing. */
      if (!body.data || typeof body.data !== 'object' || Array.isArray(body.data)) return json({ error: 'nothing to save' }, 400);
      const data = body.data;
      /* WHAT SOMEBODY PAID FOR IS NOT SOMETHING A BROWSER CAN SEND. These used
         to be taken with the rest and handed to every other device as fact. An
         old trial record stays until trialOf has read it. */
      let before = {}, led = null;
      try { const w = JSON.parse(existing) || {}; before = w.data || {}; led = w.led; } catch (e) {}
      if (rowHas(before) || led) led = credit(led, before, data);
      else led = credit({ d: '', c: {}, g: {} }, {}, data);
      for (const k of NOT_FROM_THE_PAGE) delete data[k];
      if (before.nc_trial) data.nc_trial = before.nc_trial;
      const blob = JSON.stringify({ data, at: Date.now(), led });
      if (blob.length > SAVE_MAX_BYTES) return json({ error: 'save too big' }, 413);
      /* Nothing changed, nothing written. A browser re-sending the progress it
         already sent costs a KV write per press otherwise, out of 1,000 a day. */
      try {
        const was = JSON.parse(existing);
        if (was && JSON.stringify(was.data) === JSON.stringify(data) && was.led && JSON.stringify(was.led.c) === JSON.stringify(led.c)) return json({ ok: true, at: was.at, same: true });
      } catch (e) {}
      await env.DB.put('save:' + key, blob);
      /* The key was changed while this was on its way: the new save was copied
         before this one landed. Said, so the page sends it again with the new key. */
      if (await env.DB.get('rot:' + key)) { await env.DB.delete('save:' + key); return json({ error: 'the key was just changed, send that again' }, 503); }
      return json({ ok: true, at: Date.now() });
    }

    // ---------- certificates ----------
    /* Issued here and nowhere else, because the signature is what makes a
       forged certificate detectable and the key for it is only on this worker.
       See the block above CERT_TIERS for what that does and does not prove. */
    if (path === '/cert/issue' && request.method === 'POST') {
      if (!env.CERT_SECRET) {
        return json({ error: 'this worker cannot sign certificates yet \u2014 add a secret called CERT_SECRET' }, 503);
      }
      if (await rateLimited(env, 'cert:' + who, 5000)) return json({ error: 'slow down' }, 429);
      const key = body.key;
      if (!validKey(key)) return json({ error: 'bad key' }, 400);
      const tier = CERT_TIERS[body.tier] ? body.tier : '';
      if (!tier) return json({ error: 'no such certificate' }, 400);
      const row = await env.DB.get('save:' + key, 'json');
      if (!row) return json({ error: 'no such save' }, 404);
      const last = await env.DB.get('certof:' + key, 'json'), all = certsOf(last), had = all.find((x) => x.tier === tier);
      /* ENROLLED, which only the payment can say: the page used to ask for a
         certificate on the strength of a list it kept itself. */
      const code = await proves(env, body);
      const pro = code ? await env.DB.get('pro:' + code, 'json') : null;
      const plan = tier.split(' ')[0].toLowerCase();
      /* One that was taken back with its course is not to be had again under another name. */
      if (livePlans(pro).indexOf(plan) < 0 && (!had || ((await env.DB.get('cert:' + had.serial, 'json')) || {}).off)) {
        return json({ error: 'this account is not enrolled for that certificate' }, 402);
      }
      const missing = certMissing(credited(row), tier);
      if (missing.length) return json({ error: 'not earned yet', missing }, 403);

      const name = cleanHolder(body.name);
      /* The verify page shows this name to anybody who types the number. */
      if (['swear', 'abuse', 'sexual', 'grooming', 'contact'].includes(screen(name).kind)) return json({ error: 'that name cannot go on a certificate' }, 400);
      /* A DATE, not a timestamp: it is what the certificate prints, and asking
         twice on the same day has to give the same number back rather than
         minting a second credential for the same work. */
      const iso = localDay(code ? await env.DB.get('rules:' + code, 'json') : null, request);
      const tc = CERT_TIERS[tier].code;
      /* WHOSE is in the signed text as well. From the name and the day alone, two
         people called the same shared one number, and either could take it down.
         It is a hash, because the record can be read back by its number. */
      const w = (await hmacHex(env.CERT_SECRET, 'whose|' + (code || key))).slice(0, 16);
      const serial = certSerial(tc, await hmacHex(env.CERT_SECRET, name + '|' + tc + '|' + iso + '|' + w));
      /* One live number per account and tier: asking again under another name
         replaces the first, so one person's work is not a stack of certificates. */
      if (had && had.name === name) return json({ serial: had.serial, name, tier, issued: had.iso });
      if (had && had.serial !== serial) await env.DB.delete('cert:' + had.serial);
      await env.DB.put('cert:' + serial, JSON.stringify({ name, tier, iso, w, at: Date.now() }));
      /* The other way round as well. The Academy has to ask "does this account
         hold a certificate" on every publish, and scanning every certificate
         ever issued to answer it is not a question you can ask twice. */
      const now = { serial, tier, iso, name }, list = all.filter((x) => x.tier !== tier).concat(now);
      await env.DB.put('certof:' + key, JSON.stringify({ ...(had && last.tier !== tier ? last : now), all: list }));
      return json({ serial, name, tier, issued: iso });
    }

    /* Public on purpose. Whoever is holding the certificate is the person who
       needs to check it, and they have no account here. The answer carries the
       three things printed on the document and nothing else — no key, no
       points, no history. */
    if (path === '/cert/verify' && request.method === 'GET') {
      const c = cleanSerial(url.searchParams.get('c'));
      if (!c) return json({ valid: false, reason: 'that is not a NovaClip certificate number' });
      const rec = await env.DB.get('cert:' + c, 'json');
      if (!rec) return json({ valid: false, reason: 'no certificate with that number has been issued' });
      /* Recomputed rather than trusted. The stored row and the number have to
         agree, so an edited record fails the same way an invented number
         does. */
      if (env.CERT_SECRET) {
        const tc = (CERT_TIERS[rec.tier] || {}).code || '';
        const again = certSerial(tc, await hmacHex(env.CERT_SECRET, rec.name + '|' + tc + '|' + rec.iso + (rec.w ? '|' + rec.w : '')));
        if (again !== c) return json({ valid: false, reason: 'the details do not match the number' });
      }
      if (rec.off) return json({ valid: false, reason: 'this certificate was taken back, because its course was refunded' });
      return json({ valid: true, name: rec.name, tier: rec.tier, issued: rec.iso });
    }

    // ---------- the Academy ----------
    /* What the account is allowed to do, and why not when it is not. */
    if (path === '/academy/standing' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const st = await teachStanding(env, g.code, body.key);
      return json({
        consent: st.consent, cert: st.cert, age: st.age,
        mayPublish: st.mayPublish, mayCharge: st.mayCharge, stats: st.stats,
        workAge: ACADEMY_WORK_AGE, maxPrice: st.stats.maxPrice, hardMax: ACADEMY_MAX_PRICE,
        levels: TEACH_LEVELS, why: st.why,
        ageVerified: !!st.proof, ageConfigured: !!env.AGE_PROVIDER,
        fee: ACADEMY_FEE, payouts: false
      });
    }

    /* The parent's switch. It carries the parent's own name and email because
       they are the person the money would be paid to and the person who
       answers for the account — and the age, because the parent is a better
       source for it than the child. */
    if (path === '/academy/consent' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const on = body.allow !== false;
      if (!on) {
        await env.DB.delete('teach:' + g.code);
        return json({ ok: true, consent: false });
      }
      /* A PARENT'S CONSENT, GIVEN BY THE PARENT. This took the child's own key
         and whatever name was typed, so a child could consent for themselves.
         It needs the PIN and an address that was confirmed by email, and the
         payee is that address. */
      const no = await parentOnly(env, g.code, body);
      if (no) return no;
      const okd = await env.DB.get('pmailok:' + g.code, 'json');
      if (!okd) return json({ error: 'confirm the parent\'s email address first' }, 403);
      const name = cleanLine(body.parentName, 60);
      const email = okd.email;
      const age = cleanAge(body.age);
      if (!name) return json({ error: 'the parent\'s name is needed' }, 400);
      if (!age) return json({ error: 'the age has to be between 13 and 19' }, 400);
      /* CHECKED BEFORE THE RATE LIMIT, ON PURPOSE. The limiter spends its slot
         on whatever arrives, so validating afterwards means a parent who
         mistypes their email is told "slow down" when they correct it three
         seconds later. A rejected field costs no storage, so it costs no
         allowance either. */
      if (await rateLimited(env, 'teach:' + g.code, 3000)) return json({ error: 'slow down' }, 429);
      await env.DB.put('teach:' + g.code, JSON.stringify({
        ok: true, by: 'pin', age, payee: { name, email }, at: Date.now()
      }));
      return json({ ok: true, consent: true, age, mayCharge: age >= ACADEMY_WORK_AGE });
    }

    if (path === '/academy/publish' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const st = await teachStanding(env, g.code, body.key);
      if (!st.mayPublish) return json({ error: st.why || 'not allowed to publish yet' }, 403);

      const title = cleanLine(body.title, 70);
      const blurb = cleanLine(body.blurb, 160);
      /* THE DESCRIPTION, WHICH IS WHAT A BUYER ACTUALLY READS BEFORE PAYING.
         Before this existed the preview was the first 220 characters of the
         lesson itself, which managed to be both bad selling and a giveaway: it
         told the buyer nothing about what was inside and handed over the
         opening of the thing they were being asked to buy. */
      const desc = cleanText(body.desc, LESSON_DESC_MAX);
      const content = cleanText(body.content, 6000);
      if (title.length < 6) return json({ error: 'the title needs to say what it teaches' }, 400);
      if (content.length < 80) return json({ error: 'there is not enough in the lesson yet' }, 400);
      for (const field of [title, blurb, desc, content]) {
        const seen = screen(field);
        /* Contact details have their own check just below, which knows that a
           list of timecodes is not a phone number. */
        if (!seen.ok && seen.kind !== 'contact') return json({ error: 'that wording will not pass — ' + (STOP_SAYS[seen.kind] || seen.kind) }, 400);
      }
      /* The lesson itself is read by somebody who has bought it, but the
         title, the blurb and the description are read by everybody — so they
         are held to the same no-contact rule as a profile. A lesson whose
         description says "message me for the rest" is the private channel
         again, wearing a different hat. */
      /* And the lesson body with it, which matters more rather than less: a
         contact detail hidden inside something only buyers can read is the
         same private channel with nobody watching it. */
      for (const field of [[title, true], [blurb, true], [desc, true], [content, false]]) {
        const c = contactIn(field[0], field[1]);
        if (c) {
          return json({ error: 'a lesson cannot carry ' + c, found: contactWords(field[0], field[1]),
            detail: 'there is no messaging in the Academy on purpose. What is sold here is the lesson '
                  + 'itself, delivered when it is bought, and nothing that sends a buyer somewhere '
                  + 'else to be contacted can go on the shelf' }, 400);
        }
      }
      /* After the checks, for the same reason as the consent endpoint: being
         throttled for fixing a typo teaches people the feature is broken. */
      if (await rateLimited(env, 'pub:' + g.code, 4000)) return json({ error: 'slow down' }, 429);

      /* THE AGE RULE, APPLIED HERE AND NOWHERE ELSE. A price from an account
         under the working age is not refused, it is turned into coins, because
         refusing would just teach somebody to lie about their age. */
      let price = Math.round(Number(body.price) * 100) / 100;
      if (!Number.isFinite(price) || price < 0) price = 0;
      /* THE CEILING IS THE ONE THIS TEACHER HAS EARNED. Clamped rather than
         refused, and the answer says what the cap was, so somebody who asks
         for twelve on their first day gets three and is told why rather than
         getting an error they have to guess at. */
      const levelMax = Math.min(st.stats.maxPrice, ACADEMY_MAX_PRICE);
      const asked = price;
      if (price > levelMax) price = levelMax;
      const coinsOnly = !st.mayCharge;
      if (coinsOnly) price = 0;
      const coins = Math.max(0, Math.min(500, Math.round(Number(body.coins) || 0)));

      const again = cleanLine(body.id, 24) ? await env.DB.get('lst:' + cleanLine(body.id, 24), 'json') : null;
      if (again && again.pulled) return json({ error: 'a moderator took that lesson down', detail: 'write to us from the Report page if you think that was wrong' }, 403);
      const mine = (await env.DB.get('mine:' + g.code, 'json')) || [];
      const id = cleanLine(body.id, 24) && mine.includes(cleanLine(body.id, 24))
        ? cleanLine(body.id, 24) : listingId();
      /* UP, not ever made: one that was taken down gives its place back. */
      if (mine.length >= ACADEMY_MAX_LISTINGS) {
        const others = await Promise.all(mine.filter((x) => x !== id).map((x) => env.DB.get('lst:' + x, 'json')));
        if (others.filter((l) => l && !l.hidden).length >= ACADEMY_MAX_LISTINGS || (mine.length >= 60 && !mine.includes(id))) {
          return json({ error: 'that is as many lessons as one account can have up at once' }, 403);
        }
      }
      if (!mine.includes(id)) {
        mine.push(id);
        await env.DB.put('mine:' + g.code, JSON.stringify(mine));
      }
      const row = {
        id, code: g.code, title, blurb, desc, content,
        cat: cleanCat(body.cat), level: cleanLevel(body.level),
        price, coins, coinsOnly,
        /* The fallback when there is no teaching name yet, and the reason
           setting one is worth doing: this is the name off the certificate,
           which is the child's real one. It is never sent to anybody but the
           account it belongs to once a profile name exists. */
        by: cleanLine(st.cert && st.cert.name, 48) || 'A NovaClip creator',
        tier: (st.cert && st.cert.tier) || '',
        at: Date.now(), hidden: false,
        /* The lesson's own stars, kept on the row so the shelf does not have to
           read a second record for every card it draws. */
        sum: 0, n: 0
      };
      let pulled = false;
      const up = await change(env, 'lst:' + id, (x) => { pulled = !!(x && x.pulled); return pulled ? undefined : { ...row, sum: (x && x.sum) || 0, n: (x && x.n) || 0, ...(x && x.was ? { was: 1 } : {}) }; }, (x) => !!x && x.at === row.at);
      if (pulled) return json({ error: 'a moderator took that lesson down', detail: 'write to us from the Report page if you think that was wrong' }, 403);
      await onShelf(env, up);
      return json({ ok: true, id, price, coinsOnly, level: st.stats.level, levelMax,
        note: coinsOnly
          ? (st.age < ACADEMY_WORK_AGE ? 'under ' + ACADEMY_WORK_AGE + ', so this earns coins rather than money' : 'your age has not been checked yet, so this earns coins rather than money')
          : (asked > levelMax
             ? 'a ' + st.stats.levelName.toLowerCase() + ' can ask up to \u20ac' + levelMax +
               ', so the price was set to that'
             : '') });
    }

    if (path === '/academy/unpublish' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = cleanLine(body.id, 24);
      const row = await env.DB.get('lst:' + id, 'json');
      if (!row || row.code !== g.code) return json({ error: 'not yours' }, 403);
      await change(env, 'lst:' + id, (x) => x && !x.hidden ? { ...x, hidden: true } : undefined, (x) => !x || x.hidden);
      await offShelf(env, id);
      return json({ ok: true });
    }

    /* The shelf. Public, and deliberately without the lesson itself in it:
       a browse answer that carried every lesson would be a shop that gives
       its stock away. */
    if (path === '/academy/list' && request.method === 'GET') {
      const cat = ACADEMY_CATS.includes(url.searchParams.get('cat')) ? url.searchParams.get('cat') : '';
      /* The next page starts after the last lesson of this one. */
      const after = cleanLine(url.searchParams.get('after'), 24);
      let idx = (await env.DB.get('lstidx', 'json')) || [];
      if (after) idx = idx.slice(idx.findIndex((x) => shelfId(x) === after) + 1);
      if (cat) idx = idx.filter((x) => !String(x).includes(':') || String(x).split(':')[1] === cat);
      const out = [];
      /* One lookup per teacher rather than one per card. A shelf of sixty
         lessons from six teachers used to be sixty reads of the same two
         records; now it is six. */
      const seen = new Map(), firsts = new Map();
      for (let i = 0; i < Math.min(idx.length, 400) && out.length < 60; i += 40) for (const row of await Promise.all(idx.slice(i, i + 40).map((x) => env.DB.get('lst:' + shelfId(x), 'json')))) {
        if (!row || row.hidden || out.length >= 60) continue;
        if (cat && row.cat !== cat) continue;
        if (!seen.has(row.code)) seen.set(row.code, await publicTeacher(env, row.code));
        if (!firsts.has(row.code)) firsts.set(row.code, await firstLessonOf(env, row.code));
        const t = seen.get(row.code);
        out.push({ id: row.id, title: row.title, blurb: row.blurb, cat: row.cat, level: row.level,
                   price: row.price, coins: row.coins, coinsOnly: row.coinsOnly,
                   by: t.by, tier: row.tier, at: row.at,
                   stars: row.n ? Math.round((row.sum / row.n) * 10) / 10 : 0, ratings: row.n || 0,
                   teacherLevel: t.level, teacherLevelName: t.levelName, teacherStars: t.stars,
                   teacherSales: t.sales, teacherTagline: t.tagline,
                   /* Whether this is the one lesson of this teacher's that
                      anybody may take for nothing. */
                   firstFree: firsts.get(row.code) === row.id,
                   length: row.content ? row.content.length : 0 });
      }
      return json(out);
    }

    /* One lesson. The content comes back only for the person who made it or
       somebody who has an order against it. */
    if (path === '/academy/item' && request.method === 'POST') {
      const id = cleanLine(body.id, 24);
      const row = await env.DB.get('lst:' + id, 'json');
      if (!row) return json({ error: 'no such lesson' }, 404);
      /* The code alone used to be enough here, and being "the owner" of a
         lesson shows the name on the certificate. */
      const code = await proves(env, body);
      const owner = code && code === row.code;
      const ord = code ? await env.DB.get('ord:' + code + ':' + id, 'json') : null;
      const bought = !!ord && !ord.back;
      /* TAKEN DOWN IS NOT TAKEN BACK. The teacher stopped selling it; whoever has
         it keeps it. It used to vanish for them as well, coins and all. When a
         moderator took it down nobody reads it again, and the coins go back, once. */
      if (row.hidden && ord && row.pulled) {
        const back = ord.back ? 0 : await refundOrders(env, row, [code]);
        return json({ error: 'that lesson was taken down', detail: ord.coins > 0 ? 'the ' + ord.coins + ' NovaCoins you paid for it are back in your wallet' : '', refunded: back }, 410);
      }
      if (row.hidden && !(bought || owner)) return json({ error: 'no such lesson' }, 404);
      const mine = code ? await env.DB.get('rate:' + code + ':' + id, 'json') : null;
      const teach = await publicTeacher(env, row.code);
      const free = !row.price && !row.coins;
      const open = owner || bought || free;
      /* The free first lesson, from both ends: whether THIS lesson is the one
         this teacher gives away, and whether the reader still has their one
         claim to spend. Both come from storage, because both are rules. */
      const firstFree = (await firstLessonOf(env, row.code)) === row.id;
      const claim = code ? await env.DB.get('free:' + code, 'json') : null;
      let claimedOn = null;
      if (claim) {
        const was = claim.id === row.id ? row : await env.DB.get('lst:' + claim.id, 'json');
        claimedOn = { id: claim.id, title: was ? was.title : '',
                      by: was ? (await publicTeacher(env, claim.seller)).by : '', at: claim.at };
      }
      return json({
        id: row.id, title: row.title, blurb: row.blurb, desc: row.desc || '',
        cat: row.cat, level: row.level,
        price: row.price, coins: row.coins, coinsOnly: row.coinsOnly, by: teach.by, tier: row.tier,
        at: row.at, owner, bought, open, down: !!row.hidden, wasFree: !!(ord && ord.free),
        firstFree, freeLeft: !claim, claimedOn,
        /* Only the owner is ever told the name on the certificate, and only the
           owner the certificate's number: the public verify page answers a
           number with the name, so a number on a lesson named the child. */
        certName: owner ? row.by : '',
        stars: row.n ? Math.round((row.sum / row.n) * 10) / 10 : 0, ratings: row.n || 0,
        myStars: mine ? mine.stars : 0,
        teacher: { level: teach.level, name: teach.levelName, levelName: teach.levelName,
                   by: teach.by, named: teach.named, tagline: teach.tagline, bio: teach.bio,
                   stars: teach.stars, ratings: teach.ratings, sales: teach.sales },
        /* For a priced lesson: how far the buyer's coins go towards it. */
        split: row.price > 0
          ? priceSplit(row.price, code ? ((await wallet(env, code)).bal) : 0)
          : null,
        coinShare: COIN_SHARE, coinsPerEur: COINS_PER_EUR,
        /* Before it is bought, what comes back is the teacher's own
           description of it \u2014 and only a slice of the lesson when there is no
           description, which is what every lesson published before this
           existed looks like. */
        content: open ? row.content : (row.desc || (row.content.slice(0, 220) + '\u2026'))
      });
    }

    /* AN ORDER, NOT A PAYMENT. Nothing here moves money and nothing here
       pretends to: a priced lesson answers 503 and says what is missing, and a
       coin-priced one goes through, because coins are this site's own and need
       no processor, no payout account and nobody's age. */
    if (path === '/academy/buy' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = cleanLine(body.id, 24);
      const row = await env.DB.get('lst:' + id, 'json');
      if (!row || row.hidden) return json({ error: 'no such lesson' }, 404);
      if (row.code === g.code) return json({ error: 'that is your own lesson' }, 400);
      const old = await env.DB.get('ord:' + g.code + ':' + id, 'json');
      if (old && !old.back) return json({ ok: true, already: true });
      /* WHAT THE BUYER SAW IS WHAT THE BUYER PAYS. The teacher can change the price
         while the page is open. */
      if (!row.price && Number.isFinite(body.coins) && body.coins !== row.coins && !((await wallet(env, g.code)).paid || []).includes(id)) {
        return json({ error: 'the price is now ' + row.coins + ' NovaCoins', detail: 'the teacher changed it while this page was open, so nothing was paid. Look at it again and decide', coins: row.coins, priceChanged: true }, 409);
      }
      if (row.price > 0) {
        const w = await wallet(env, g.code);
        const split = priceSplit(row.price, w.bal);
        return json({
          error: 'paid lessons are not switched on yet',
          detail: 'NovaCoins cover ' + Math.round(COIN_SHARE * 100) + '% of a priced lesson and the rest '
                + 'is paid for. The money half would go to the seller\'s parent account, and no payout '
                + 'processor is connected to this worker yet',
          price: row.price, split
        }, 503);
      }
      /* The allowance is spent here, where something is actually written. An
         attempt that bounced off the "not switched on" wall above has cost
         nothing and should not stop the next real purchase two seconds later —
         which is exactly what it did on the first run of the tests. */
      /* SPENT FROM THE SERVER'S WALLET, NOT THE BROWSER'S. Coins can be bought
         with a card now, so a balance the client reports is a balance the
         client can invent. */
      const buyerW = await wallet(env, g.code);
      /* PAID, AND THE LESSON NEVER ARRIVED: the day's writes ran out in between. The
         wallet itself says what it paid for, so pressing again finishes it. */
      const paid = (buyerW.paid || []).includes(id);
      if (!paid && row.coins > 0 && buyerW.bal < row.coins) {
        /* Checked before the limiter, like every other refusal in this file:
           somebody who cannot afford a lesson has bought nothing, so they have
           spent none of their allowance either. */
        return json({ error: 'not enough NovaCoins', need: row.coins, have: buyerW.bal }, 402);
      }
      if (await rateLimited(env, 'buy:' + g.code, 2000)) return json({ error: 'slow down' }, 429);
      if (row.coins > 0 && !paid) {
        const has = (w) => !!w && (w.paid || []).includes(id);
        let have = -1;
        await change(env, 'wal:' + g.code, (w) => {
          w = w || { ...EMPTY_WALLET }; have = -1;
          if (has(w)) return undefined;
          if (w.bal < row.coins) { have = w.bal; return undefined; }
          w.bal -= row.coins; w.spent += row.coins; w.paid = [id, ...(w.paid || [])].slice(0, 20);
          return w;
        }, has);
        if (have >= 0) return json({ error: 'not enough NovaCoins', need: row.coins, have }, 402);
      }

      /* The fee, taken where the sale happens so the seller's page can show
         arithmetic rather than an assertion. */
      const fee = Math.round(row.coins * ACADEMY_FEE);
      const net = row.coins - fee;
      const ord = { at: Date.now(), coins: row.coins, fee, net, price: 0 };
      await env.DB.put('ord:' + g.code + ':' + id, JSON.stringify(ord));
      await keepLesson(env, g.code, id); await boughtBy(env, id, g.code);
      /* Sales are half of what a level is made of; the stars are the other
         half and arrive later, if the buyer thinks it was worth saying.
         A lesson for nothing is not a sale. */
      await paySeller(env, row.code, await orderRef(g.code, id, ord), { net, fee, sale: row.coins > 0 });
      return json({ ok: true, coins: row.coins, toSeller: net, fee });
    }

    /* ---------- the age on the account, and the parent's rules ---------- */
    /* The browser reports what the age wheel was told, once. Under 13 bars the
       account rather than this browser — which is the whole point, because the
       browser was never the thing that was too young. */
    if (path === '/account/age' && request.method === 'POST') {
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      if (!code || !key) return json({ error: 'sign in first' }, 401);
      const owner = await env.DB.get('code:' + code);
      if (!owner || owner !== key) return json({ error: 'that code and key do not match' }, 403);
      const age = parseInt(body.age, 10);
      if (!Number.isFinite(age) || age < 1 || age > 120) return json({ error: 'bad age' }, 400);
      const had = await env.DB.get('minor:' + code, 'json');
      /* A BARRED ACCOUNT CANNOT ARGUE ITSELF OLDER. Once it is set, a second
         answer does not lift it: that would be the retry button the age gate
         deliberately does not have, moved to where nobody can see it. */
      if (had && had.blocked) return json({ ok: true, blocked: true, locked: true });
      /* AN ACCOUNT THAT HAS AN AGE KEEPS IT. What arrives here is the answer of a browser,
         and that browser may be a parent's or a brother's: signing in on it made a child of
         14 an adult for good. It works both ways, so an adult does not get younger either. A
         real mistake is put right by a parent with the PIN (/parent/kid-age) or by a report
         and a one-time pass. An answer under 13 always counts. */
      const have = ageNow(had);
      if (have && age >= MIN_AGE) return json({ ok: true, blocked: false, adult: have >= ADULT_AGE, age: have, same: age === have });
      await env.DB.put('minor:' + code, JSON.stringify({
        age, blocked: age < MIN_AGE, at: Date.now(), kid: (had && had.kid) || undefined
      }));
      if (age < MIN_AGE) await setBarred(env, code, true);
      if (age < MIN_AGE || age >= ADULT_AGE) await leaveTeens(env, code);
      return json({ ok: true, blocked: age < MIN_AGE, adult: age >= ADULT_AGE });
    }

    /* What this account is, everywhere. The page asks on load, so a block or a
       rule set on one device is true on the next one. */
    /* ======================================================================
       ENTITLEMENT — WHAT SOMEBODY PAID FOR, WRITTEN DOWN WHERE IT SURVIVES
       ======================================================================
       Until now a purchase was granted by the return page: Stripe sent the
       buyer back, the page asked the pay worker to confirm the session, and
       the browser wrote nc_pro. A parent who paid and closed the tab before
       that page loaded was charged and got nothing, and the only record of it
       was in Stripe.

       So the pay worker tells this one, from its webhook, which fires whether
       or not anybody is looking at a page.

       WHY A TICKET AND NOT THE ACCOUNT CODE. The obvious design sends the
       NovaClip code to the pay worker and on into Stripe's session metadata.
       That code is the one thing that moves an account — it is the password
       reset, the second device and the recovery route in one string — so
       putting it in a third party's database, where it sits in logs and
       exports and support tools, hands out account access to buy a
       subscription. A ticket is a random string that means nothing except
       "the holder started a checkout for this account", expires in a day, and
       is useless for anything else. That is what travels.
       ====================================================================== */
    /* Thirty days. A bank transfer can take days to clear, and a ticket that
       died before the money arrived meant somebody paid and got nothing. */
    const GRANT_TTL = 30 * 86400;
    const GRANT_SKEW = 10 * 60 * 1000;     /* how stale a signed call may be */

    /* The browser asks for one of these just before it sends somebody to
       Stripe. Same proof as any other account call: the code and its key. */
    if (path === '/entitlement/ticket' && request.method === 'POST') {
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      if (!code || !key) return json({ error: 'sign in first' }, 401);
      const owner = await env.DB.get('code:' + code);
      if (!owner || owner !== key) return json({ error: 'that code and key do not match' }, 403);
      /* EVERY PURCHASE NEEDS A PARENT, which the pricing page has always said
         and only the page ever checked. */
      const no = await parentOnly(env, code, body);
      if (no) return no;
      /* PAID FOR ALREADY? A second subscription to the same thing is money for
         nothing, every month. Only a card plan that renews by itself says no: a
         cancelled one, and one paid for by the month, can be bought again. */
      const pro0 = await env.DB.get('pro:' + code, 'json');
      for (const plan of (Array.isArray(body.plans) ? body.plans : []).slice(0, 20).map(String)) {
        const by = renewing(pro0, plan);
        if (by && COURSES.includes(by)) return json({ error: 'you already have that course', detail: 'it was paid for once and stays on this account, so nothing was charged', have: by }, 409);
        if (by) return json({ error: by === plan ? 'you already have that plan' : 'you already pay for part of that', detail: 'it renews by itself on this account, so nothing was charged. Buying it again would charge you twice every month', have: by }, 409);
      }
      /* PAID UP TO A DAY ALREADY, and now a card. A card plan starts today and charges
         every month from today, for time that was paid for with a wallet (which adds its
         days instead). Said once; `anyway` is the buyer who has read it. */
      if (body.how === 'card' && !body.anyway) for (const plan of (Array.isArray(body.plans) ? body.plans : []).slice(0, 20).map(String)) {
        const till = prepaidTo(pro0, plan);
        if (till) return json({ error: 'prepaid', detail: 'this is already paid until ' + new Date(till).toISOString().slice(0, 10) + '. A card plan starts today and is charged from today', have: plan, until: till }, 409);
      }
      /* SIGNED, so the pay worker can tell a ticket this worker made from 32
         random characters without asking. It refuses to open a checkout
         without one: that is what stops a script opening thousands of them on
         a live key, and it means every payment has an account to go to. */
      /* ONE TICKET PER ACCOUNT PER HALF HOUR, worked out rather than drawn, so that
         pressing twice asks Stripe the same question and gets the same page. */
      const made = Math.floor(Date.now() / 1800000) * 1800000;
      const body0 = made.toString(36) + (env.GRANT_SECRET ? (await hmacHex(env.GRANT_SECRET, 'whose|' + code + '|' + made)).slice(0, 20) : randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 20));
      const ticket = env.GRANT_SECRET
        ? 'tkt_' + body0 + (await hmacHex(env.GRANT_SECRET, 'ticket|' + body0)).slice(0, 32)
        : 'tkt_' + body0;
      if (!(await env.DB.get('tkt:' + ticket))) {
        if (await rateLimited(env, 'ticket:' + code, 2000)) return json({ error: 'slow down' }, 429);
        await env.DB.put('tkt:' + ticket, code, { expirationTtl: GRANT_TTL });
      }
      return json({ ticket, expires: GRANT_TTL });
    }

    /* ======================================================================
       WHAT HAPPENED TO A SUBSCRIPTION AFTERWARDS
       ======================================================================
       The first version of this could only add. So a plan, once given, was for
       ever: a cancelled subscription, a refund and a card that stopped paying
       all left it switched on. This says what is true now, for as long as it
       is true.

       The pay worker sends { p, sig }: p is a JSON string and sig is its HMAC
       with GRANT_SECRET, so every field is covered by the signature.

         kind    'paid'   these plans, until `until` (ms) — or with no end when
                          until is 0, which is only ever a one-off purchase
                 'prepaid' these plans, `days` more days (the wallets)
                 'end'    whatever this payment gave is over, now
         ticket  whose account (the first time only)
         src     the payment's own ids: subscription, payment intent, customer
         event   Stripe's event id; the same one twice is once
         at      when Stripe says it happened. Events arrive out of order, and
                 an old "paid" must not undo a newer "end".

       pro:<code> gains `src`: which payment each plan came from, so ending one
       subscription cannot take away a plan another one is paying for.
       ====================================================================== */
    if (path === '/entitlement/sync' && request.method === 'POST') {
      if (!env.GRANT_SECRET) return json({ error: 'entitlement granting is not switched on' }, 503);
      const p = String(body.p || '');
      if (!p || p.length > 4000 || !sameSecret(String(body.sig || ''), await hmacHex(env.GRANT_SECRET, 'sync|' + p))) {
        await alarm(env, 'forged-entitlement-sync', 'Somebody called /entitlement/sync with a bad signature. It was refused.');
        return json({ error: 'bad signature' }, 403);
      }
      let m; try { m = JSON.parse(p); } catch (e) { return json({ error: 'bad json' }, 400); }
      if (Math.abs(Date.now() - Number(m.ts)) > GRANT_SKEW) return json({ error: 'stale' }, 400);
      const event = cleanLine(m.event, 90), at = Number(m.at) || 0;
      if (!event || !['paid', 'prepaid', 'end', 'link', 'back'].includes(m.kind)) return json({ error: 'incomplete' }, 400);
      if (await env.DB.get('gsess:' + event)) return json({ ok: true, already: true });
      const done = () => env.DB.put('gsess:' + event, '1', { expirationTtl: 60 * 60 * 24 * 90 });

      const id = (k) => cleanLine(m.src && m.src[k], 90), sub = id('sub'), pi = id('pi'), inv = id('inv'), cus = id('cus');
      const src = (x) => env.DB.get('src:' + x, 'json');
      /* A payment that says which invoice it paid. Whichever of the two arrives
         first, `pi` ends up leading to the subscription. */
      if (m.kind === 'link') {
        if (!pi || !inv) return json({ error: 'incomplete' }, 400);
        await env.DB.put('src:' + pi, JSON.stringify((await src(inv)) || { inv }), { expirationTtl: 400 * 86400 });
        return json({ ok: true, linked: true });
      }

      let known = null;
      for (const x of [sub, pi, inv]) {
        if (!x) continue;
        known = await src(x);
        if (known && known.inv && !known.code) known = await src(known.inv);
        if (known && known.code) break;
        known = null;
      }
      /* THE CUSTOMER SAYS WHO, NOT WHAT. One person can hold a subscription and
         buy a course. This used to be read as "the same purchase", so the course
         took over the subscription's record, and the next renewal renewed the
         course and let the plan run out. */
      const whose = known || !cus ? null : await src(cus);
      const code = (m.ticket ? await env.DB.get('tkt:' + String(m.ticket).slice(0, 90)) : null) || (known && known.code) || (whose && whose.code) || '';
      /* MONEY BACK BEFORE THE MONEY. Stripe does not promise an order, and a refund
         that came first used to be forgotten, so the course was given after all. */
      if (m.kind === 'end' && pi && !known) await env.DB.put('src:' + pi, JSON.stringify({ ended: at || Date.now() }), { expirationTtl: 90 * 86400 });
      else if (m.kind !== 'end' && pi && !known && ((await src(pi)) || {}).ended) {
        await done();
        return json({ ok: true, applied: false, reason: 'already refunded' });
      }
      if (code && !(await env.DB.get('code:' + code))) {
        /* The account was deleted. Writing the plan down would bring a piece of it back. */
        if (m.kind !== 'end') await alarm(env, 'paid-after-delete', 'A payment (' + event + ') came in for an account that was deleted. In Stripe, cancel the subscription and give the money back.');
        await done();
        return json({ ok: true, applied: false, reason: 'that account was deleted' });
      }
      if (!code) {
        await alarm(env, 'paid-without-account', 'A payment event (' + m.kind + ', ' + event + ') matches no account. Check it in Stripe.');
        return json({ ok: true, applied: false, reason: 'no account for this payment' });
      }
      const clean = (l) => (Array.isArray(l) ? l : []).map((x) => cleanLine(x, 40)).filter(Boolean).slice(0, 20);
      let plans = clean(m.plans), main = (known && known.main) || sub || '';
      if (!plans.length && known) plans = clean(known.plans);
      if (!plans.length && whose) {
        /* An invoice of a subscription can only be about the subscription. Anything
           else is only clear when this customer has ever bought one thing. */
        if (sub && !whose.subs) plans = clean(whose.plans).filter((x) => SUB_PLANS.includes(x));
        else if (!sub && !whose.many) { plans = clean(whose.plans); main = whose.main; }
      }
      if (!main) main = pi || inv || event;
      if (!plans.length) {
        await alarm(env, 'payment-unclear', 'A payment event (' + m.kind + ', ' + event + ') does not say which plan it is for. Look at it in Stripe, then set the plan by hand.');
        return json({ ok: true, applied: false, reason: 'cannot tell which plan' });
      }

      const pro = (await env.DB.get('pro:' + code, 'json')) || { plans: [], updated: 0 };
      pro.until = pro.until || {}; pro.src = pro.src || {}; pro.by = pro.by || {}; pro.at = pro.at || {};
      /* ONE OLD MONTH GIVEN BACK is not the end of the month that was paid after it. The
         payment's own record says up to when it paid (four days for a guessed end). */
      if (m.kind === 'end' && !sub && known && known.until && plans.length && plans.every((x) => ((pro.by[x] || {})[main] || 0) > known.until + 4 * 86400000)) {
        await done();
        return json({ ok: true, applied: false, reason: 'that was an older period' });
      }
      /* A DISPUTE THAT WAS WON: what it took away comes back, with the end it had. */
      const took = m.kind === 'back' ? (pro.took || {})[pi] : null;
      if (m.kind === 'back' && !took) { await done(); return json({ ok: true, applied: false, reason: 'nothing was taken away for it' }); }
      if (at && Math.max(pro.at[main] || 0, (known && known.at) || 0) > at) return json({ ok: true, applied: false, reason: 'older than what is already known' });

      /* COINS are counted, not held. */
      const packs = COIN_PACKS.filter((c) => plans.includes(c.id)); plans = plans.filter((x) => !packs.some((c) => c.id === x));
      if (packs.length) {
        /* The wallet remembers which payments it has counted, in the same write. Marked
           anywhere else, coins were lost or given twice when writes ran out between. */
        const n = packs.reduce((a, c) => a + c.coins, 0), has = (w) => !!w && (w.ev || []).includes(event);
        await change(env, 'wal:' + code, (w) => {
          if (has(w)) return undefined;
          w = w || { ...EMPTY_WALLET };
          if (m.kind === 'end') {
            if (pi) w.back = { [pi]: Math.min(w.bal, n), ...Object.fromEntries(Object.entries(w.back || {}).slice(0, 4)) };
            w.bal = Math.max(0, w.bal - n); w.bought = Math.max(0, w.bought - n);
          } else { w.bal += m.kind === 'back' ? (w.back || {})[pi] || 0 : n; w.bought += n; if (m.kind === 'back' && w.back) delete w.back[pi]; }
          w.ev = [event, ...(w.ev || [])].slice(0, EV_KEPT);
          return w;
        }, has);
      }

      if (m.kind === 'end' && !sub && pi) pro.took = { [pi]: { ...Object.fromEntries(plans.filter((x) => main in (pro.by[x] || {})).map((x) => [x, pro.by[x][main]])) }, ...Object.fromEntries(Object.entries(pro.took || {}).filter(([k]) => k !== pi).slice(0, 4)) };
      for (const plan of plans) {
        const had = pro.plans.includes(plan), was = pro.until[plan] || 0;
        if (m.kind === 'end') payer(pro, plan, main, null);
        else if (m.kind === 'back') { const now = (pro.by[plan] || {})[main]; if (plan in took && now !== 0 && (!took[plan] || took[plan] > Math.max(Date.now(), now || 0))) payer(pro, plan, main, took[plan]); }
        else if (m.kind === 'prepaid') {
          /* one payment, one period, also when Xendit has to tell us twice */
          if (!(had && !was) && !((pro.by[plan] || {})[main] > 0)) payer(pro, plan, main, Math.max(Date.now(), was) + Math.max(1, Math.min(400, parseInt(m.days, 10) || 30)) * 86400000);
        } else payer(pro, plan, main, Number(m.until) > 0 ? Number(m.until) : 0);
      }
      if (took) { delete pro.took[pi]; if (!Object.keys(pro.took).length) delete pro.took; }
      pro.at[main] = at || Date.now();
      /* Cancelled, but paid up to a day: may be bought again. */
      if (m.kind === 'end' || 'stops' in m) pro.stops = (pro.stops || []).filter((x) => x !== main);
      if (m.stops) pro.stops = (pro.stops || []).concat(main);
      /* STILL OPEN AT STRIPE, whether or not it has been paid lately. A card that
         fails is tried again for weeks, and the plan must not be sold a second time
         meanwhile. Only the subscription's own end closes it. */
      pro.open = pro.open || {};
      if (sub && m.kind === 'paid' && plans.some((x) => SUB_PLANS.includes(x))) pro.open[main] = { plans: plans.filter((x) => SUB_PLANS.includes(x)), at: Date.now() };
      else if (sub && m.kind === 'end' && !m.open) delete pro.open[main];
      if (m.kind === 'end' && !sub && pro.open[main] && !(pro.stops || []).includes(main)) {
        await alarm(env, 'refunded-still-renewing', 'A payment for ' + plans.join(', ') + ' was given back or disputed (' + event + '), but the subscription ' + main
          + ' still renews. Cancel it in Stripe, or the card is charged again next period.');
      }
      const live = new Set(Object.values(pro.by).flatMap((x) => Object.keys(x)));
      for (const k of Object.keys(pro.at)) if (!live.has(k) && pro.at[k] < Date.now() - 40 * 86400000) delete pro.at[k];
      delete pro.ai;
      pro.updated = Date.now();
      await env.DB.put('pro:' + code, JSON.stringify(pro));
      /* A course that was refunded takes its certificate with it, and paying again
         gives it back. */
      if (plans.some((x) => COURSES.includes(x))) {
        const theirs = certsOf(await env.DB.get('certof:' + (await env.DB.get('code:' + code)), 'json'));
        for (const x of plans) {
          const c = theirs.find((y) => y.tier.split(' ')[0].toLowerCase() === x), r = c && await env.DB.get('cert:' + c.serial, 'json'), off = !livePlans(pro).includes(x);
          if (r && !!r.off !== off) { if (off) r.off = 1; else delete r.off; await env.DB.put('cert:' + c.serial, JSON.stringify(r)); }
        }
      }
      const all = plans.concat(packs.map((c) => c.id)), rec = JSON.stringify({ code, plans: all, main });
      /* the payment and its invoice also say up to when they paid */
      const upTo = m.kind === 'paid' && sub && Number(m.until) > 0 ? Number(m.until) : (known && known.main === main && known.until) || 0;
      const recOf = (x) => x === sub || !upTo ? rec : JSON.stringify({ code, plans: all, main, until: upTo });
      for (const x of [sub, pi, inv]) if (x && !(known && known.main === main && (await env.DB.get('src:' + x)) === recOf(x))) await env.DB.put('src:' + x, recOf(x), x === sub ? {} : { expirationTtl: 400 * 86400 });
      if (cus) {
        const c = await src(cus);
        if (!c) await env.DB.put('src:' + cus, rec);
        else if (c.main !== main) {
          /* The record keeps the subscription, whatever else is bought. `many`: more
             than one thing. `subs`: more than one subscription. */
          const held = clean(c.plans).some((x) => SUB_PLANS.includes(x));
          const next = JSON.stringify({ ...(sub && !held ? JSON.parse(rec) : c), many: true, ...(c.subs || (sub && held && /^sub_/.test(c.main)) ? { subs: true } : {}) });
          if (next !== JSON.stringify(c)) await env.DB.put('src:' + cus, next);
        }
      }
      await done();
      return json({ ok: true, applied: true, plans: livePlans(pro), until: pro.until });
    }

    /* ======================================================================
       WHO IS ASKING THE AI
       ======================================================================
       The AI worker counts a free allowance per person, and the only name it
       had for a person was an id the browser made up — clear the site's
       storage and there is a new id and a new allowance. This worker knows
       who is signed in and what they have paid for, so it vouches: a short
       token the page carries to the AI worker, signed with a secret the two
       workers share (AI_TOKEN_SECRET, the same value on both).

       WHAT IS IN IT. Not the account's code. A keyed hash of the code, which
       tells the AI worker "the same person as last time" and nothing it could
       sign in with; the tier; and when it stops being good. A day, so a plan
       bought or cancelled shows up by tomorrow without the page doing
       anything.

       THE TRIAL is the account's own, the same one /account/state reports: see
       trialOf.

       Same proof as every other account call: the code and its key. With no
       AI_TOKEN_SECRET it answers 503 and the page carries on without a
       token, exactly as it did before this existed. */
    if (path === '/ai/token' && request.method === 'POST') {
      if (typeof env.AI_TOKEN_SECRET !== 'string' || env.AI_TOKEN_SECRET.length < 16) {
        return json({ error: 'AI tokens are not switched on',
          detail: 'set a Worker secret called AI_TOKEN_SECRET (16 characters or more) on this worker '
                + 'AND on the AI worker, with the same value' }, 503);
      }
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      if (!code || !key) return json({ error: 'sign in first' }, 401);
      const owner = await env.DB.get('code:' + code);
      if (!owner || owner !== key) return json({ error: 'that code and key do not match' }, 403);
      const young = await env.DB.get('minor:' + code, 'json');
      if (young && young.blocked) return json({ error: 'under-13' }, 403);
      if (await rateLimited(env, 'aitok:' + code, 3000)) return json({ error: 'slow down' }, 429);

      /* WHERE THE k-ID ANSWER IS ACTUALLY ENFORCED. The page dims the AI
         buttons when a parent has not allowed them, and a page can be edited
         by whoever is looking at it. A token cannot: an account whose k-ID
         session says "ai-chat: off" is not given one. An account that has
         never been through the check is not affected — null is "not asked",
         not "no". */
      if (kidReady(env)) {
        const kid = await kidFor(env, code);
        if (kid && kid.withdrawn) {
          return json({ error: 'the AI tools are switched off for this account',
            detail: 'the permission was taken back. Do the age check again to switch them on', kid: 'withdrawn' }, 403);
        }
        if (kid && kid.permissions && kid.permissions['ai-chat'] === false && await kidParent(env, code, kid)) {
          return json({ error: 'the AI tools are switched off for this account',
            detail: 'a parent or guardian can turn them on from the Permissions screen', kid: 'ai-chat' }, 403);
        }
      }

      const AI_TOKEN_TTL = 24 * 60 * 60 * 1000;
      const pro = (await env.DB.get('pro:' + code, 'json')) || null;
      const plans = livePlans(pro);
      let tier = plans.indexOf('bundle') >= 0 ? 'bundle'
               : plans.indexOf('tools') >= 0 ? 'tools'
               : plans.indexOf('family') >= 0 ? 'family' : 'free';
      let trialLeft = 0;
      if (tier === 'free') {
        const t = await trialOf(env, code, key);
        trialLeft = Math.max(0, Math.ceil((t.until - Date.now()) / 86400000));
        if (trialLeft > 0) tier = 'trial';
      }
      const acct = (await hmacHex(env.AI_TOKEN_SECRET, 'acct|' + code)).slice(0, 24);
      /* Shorter where a parent has set rules, so switching the AI off is not a
         day late. */
      const exp = Date.now() + ((await env.DB.get('rules:' + code)) ? 60 * 60 * 1000 : AI_TOKEN_TTL);
      const sig = await hmacHex(env.AI_TOKEN_SECRET, ['v1', acct, tier, exp].join('|'));
      return json({ token: ['v1', acct, tier, exp, sig].join('.'), exp: exp, tier: tier, trialDays: trialLeft });
    }

    if (path === '/account/state' && request.method === 'POST') {
      const code = cleanCode(body.code || '');
      const key = String(body.key || '');
      if (!code || !key) return json({ error: 'sign in first' }, 401);
      const owner = await env.DB.get('code:' + code);
      if (!owner || owner !== key) return wrongKey(env, key);
      const minor = await env.DB.get('minor:' + code, 'json');
      const rules = await env.DB.get('rules:' + code, 'json');
      /* NINETEEN NOW. An age counts up by itself, and nobody types it in on the birthday:
         the groups and the friend lists of the teenagers are left here, once. Reading and
         writing there is refused from the day itself, also without this. */
      if (minor && !minor.blocked && !minor.out && notTeen(minor)) {
        try { await leaveTeens(env, code); await env.DB.put('minor:' + code, JSON.stringify({ ...minor, out: true })); } catch (e) { /* no writes left today: next time */ }
      }
      /* So that signing in with a username on a second device can be told which
         account it is. Written once per key. */
      /* NOTHING BELOW MAY FAIL FOR WANT OF A WRITE. The day's writes run out, and a
         barred account, a parent's rules and a paid plan still have to arrive.
         This line and the trial's are the only two here that write. */
      if (!(await env.DB.get('k2c:' + key))) await env.DB.put('k2c:' + key, code).catch(() => {});
      /* THE CHILD'S CLOCK. Quiet hours were kept on the clock of the phone the
         parent saved them on, which may be in another country. The child's own
         pages say theirs (the dashboard does not), it is kept only where a parent
         has a PIN, and it only fills in the form: the clock the rules run on is
         the one a parent saved, because a device's zone can be changed by hand. */
      const hasPin = !!(await env.DB.get('rpin:' + code));
      let zone = '';
      if (hasPin && minor && !notTeen(minor) && minor.age >= MIN_AGE) {
        zone = (await env.DB.get('kidtz:' + code)) || '';
        const said = body.tz ? cleanZone(body.tz) : '';
        if (said && said !== zone && !(await rateLimited(env, 'kidtz:' + code, 3600000))) { await env.DB.put('kidtz:' + code, said).catch(() => {}); zone = said; }
      }
      return json({
        rotate: await mustRotate(env, code),
        now: Date.now(),                   /* quiet hours do not go by the device's clock */
        blocked: !!(minor && minor.blocked),
        age: ageNow(minor),
        kidAge: kidNow(minor),
        rules: rules || null,
        hasPin,
        zone,
        /* asked only by a page that does not know it yet */
        hasCode: body.rec ? !!(await env.DB.get('recof:' + code)) : undefined,
        /* WHAT THEY PAID FOR, ON WHATEVER DEVICE THEY SIGN IN FROM. This is
           the half of the webhook that the buyer actually feels: the grant is
           written against the account, and this is where any device picks it
           up — including the one that was closed before the return page ever
           loaded, and including a second device that was never used to buy
           anything. Null when nothing has been bought, so a page can tell
           "free" from "could not reach the server". */
        pro: await showPro(env, code),
        trial: await trialOf(env, code, key, body.trial)
      });
    }

    /* Setting the rules needs the PIN a parent already keeps. The hash is sent
       by the page — the PIN itself never travels, the same way it never leaves
       the device on the Family Dashboard today. */
    /* ---------- confirming the parent's email, for real ---------- */
    /* Issues a code and EMAILS it. What comes back to the browser is that it
       was sent and a masked address — never the code, which is the entire
       difference between this and what it replaced. */
    if (path === '/parent/email/start' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const email = cleanLine(body.email, 90).toLowerCase();
      if (!validEmail(email)) return json({ error: 'that does not look like an email address' }, 400);
      /* ONCE A PARENT IS HERE, ONLY THAT PARENT CAN PUT ANOTHER ADDRESS IN. The
         code goes to whatever address is typed, so a child typing their own
         would otherwise become the parent. The address already on file can
         always be sent a code: that is how a forgotten PIN is reset. */
      const okd = await env.DB.get('pmailok:' + g.code, 'json');
      if ((okd ? okd.email !== email : !!(await env.DB.get('rpin:' + g.code))) && !(await passGood(env, g.code, body.pass, 'pin'))) {
        return json({ error: okd ? 'this account already has a parent\'s address' : 'this account already has a parent PIN',
          detail: 'open the dashboard with the PIN to change it' }, 403);
      }
      /* ASKED FIRST, BECAUSE IT IS THE ANSWER THAT CANNOT CHANGE. The caps and
         the limiters below are about volume; this is about whether the feature
         exists at all. Checked after them, a worker with no mail key tells a
         parent to "give it a minute before asking for another" — which is the
         wrong sentence, and one they would keep following. */
      if (!mailReady(env)) {
        const no = mailNotSetUp();
        return json({ error: no.error, detail: no.detail }, no.status);
      }

      /* A DAY'S WORTH, COUNTED HERE. Six is enough for a parent who mistypes
         their address twice and still cannot find the message; it is not
         enough to be worth using this as a way to bother somebody. */
      const dayKey = 'pmailday:' + g.code + ':' + localDay(await env.DB.get('rules:' + g.code, 'json'), request);
      const sent = parseInt((await env.DB.get(dayKey)) || '0', 10);
      if (sent >= MAIL_DAY_CAP) {
        return json({ error: 'that is as many codes as one account can send in a day',
          detail: 'wait until tomorrow, or use the code already in the inbox — it lasts twenty '
                + 'minutes from when it was sent' }, 429);
      }
      /* Checked before the limiter and before the provider is called, like
         every other refusal in this file: a rejected address costs nothing, so
         it should cost no allowance either. */
      if (await rateLimited(env, 'pmail:' + g.code, 60000)) {
        return json({ error: 'a code was just sent', detail: 'give it a minute before asking for another' }, 429);
      }
      /* And per ADDRESS as well as per account, so a pile of accounts cannot
         be pointed at one inbox. */
      const inbox = 'pmailto:' + (await hmacHex(env.PEPPER || 'p', email)).slice(0, 24);
      if (await rateLimited(env, inbox, 60000)) {
        return json({ error: 'a code was just sent to that address',
                      detail: 'give it a minute before asking for another' }, 429);
      }

      const code = sixDigits();
      const mail = parentCodeMail(code);
      const out = await sendMail(env, email, mail.subject, mail.text, mail.html);
      if (!out.ok) {
        /* Nothing went out, so nobody is told to wait for it. */
        await rateUndo(env, 'pmail:' + g.code); await rateUndo(env, inbox);
        return json({ error: out.error, detail: out.detail }, out.status);
      }

      /* Only once the provider has actually accepted it. Storing first and
         sending second gives you a code that works for an email nobody got. */
      await env.DB.put('pmail:' + g.code, JSON.stringify({
        hash: await codeHash(env, code, g.code), email, at: Date.now(), tries: 0
      }), { expirationTtl: MAIL_CODE_TTL + 60 });
      await env.DB.put(dayKey, String(sent + 1), { expirationTtl: 60 * 60 * 26 });
      return json({ sent: true, to: maskEmail(email), minutes: Math.round(MAIL_CODE_TTL / 60) });
    }

    /* The six digits coming back. */
    if (path === '/parent/email/check' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const given = String(body.code6 || '').replace(/\D/g, '');
      const row = await env.DB.get('pmail:' + g.code, 'json');
      if (!row) {
        return json({ error: 'that code has expired', detail: 'ask for a new one' }, 410);
      }
      if (!/^\d{6}$/.test(given)) return json({ error: 'the code is six digits' }, 400);
      if (row.tries >= MAIL_MAX_TRIES || await rateLimited(env, 'pinhit:mail' + g.code, 0)) {
        await env.DB.delete('pmail:' + g.code);
        return json({ error: 'too many wrong tries', detail: 'that code is dead — ask for a new one' }, 429);
      }
      const want = await codeHash(env, given, g.code);
      if (!sameSecret(row.hash, want)) {
        row.tries += 1;
        await env.DB.put('pmail:' + g.code, JSON.stringify(row), { expirationTtl: MAIL_CODE_TTL + 60 });
        return json({ error: 'that code does not match',
                      left: Math.max(0, MAIL_MAX_TRIES - row.tries) }, 403);
      }
      await env.DB.delete('pmail:' + g.code);
      /* The address is kept because it is the one the dashboard writes to
         afterwards — a weekly summary, an alert — and because "which
         address was confirmed" is the question a parent asks later. */
      await env.DB.put('pmailok:' + g.code, JSON.stringify({ email: row.email, at: Date.now() }));
      return json({ verified: true, email: maskEmail(row.email), pass: await pinPass(env, g.code, 'mail') });
    }

    /* Has this account's parent email been confirmed, and which one. Read by
       the dashboard on load so a confirmation survives a new device, which the
       browser-only version never did. */
    if (path === '/parent/email/state' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const ok = await env.DB.get('pmailok:' + g.code, 'json');
      const live = await env.DB.get('pmail:' + g.code, 'json');
      return json({
        verified: !!ok, email: ok ? maskEmail(ok.email) : '', at: ok ? ok.at : 0,
        hasPin: !!(await env.DB.get('rpin:' + g.code)),
        pending: !!live, to: live ? maskEmail(live.email) : '',
        configured: !!(env.MAIL_KEY && env.MAIL_FROM)
      });
    }

    if (path === '/parent/pin/check' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const no = await pinCheck(env, g.code, body.pin);
      return no || json({ ok: true, pass: await pinPass(env, g.code, 'pin'), minutes: PIN_PASS_MS / 60000 });
    }

    /* Setting one. The first needs the emailed code, and so does a forgotten
       one; changing a known one needs a pass from the old one. There is no third
       way: "it was checked in this browser" was one, and a child could say it
       first and be the parent. */
    if (path === '/parent/pin/set' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      if (!goodPin(body.pin)) return json({ error: 'the PIN is five digits' }, 400);
      const have = await env.DB.get('rpin:' + g.code);
      if (!(await passGood(env, g.code, body.pass))) return json({ error: have ? 'that needs the old PIN, or a code sent to the parent\'s address'
                                          : 'confirm the parent\'s email first', needmail: !have }, 403);
      if (await rateLimited(env, 'pinset:' + g.code, 3000)) return json({ error: 'slow down' }, 429);
      await pinPut(env, g.code, String(body.pin), 'email');
      return json({ ok: true, pass: await pinPass(env, g.code, 'pin'), minutes: PIN_PASS_MS / 60000 });
    }

    if (path === '/parent/rules' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const no = await parentOnly(env, g.code, body);
      if (no) return no;
      if (await rateLimited(env, 'rules:' + g.code, 1500)) return json({ error: 'slow down' }, 429);
      const given = body.rules || {}, blank = (v) => v === null || v === undefined || v === '';
      const rules = cleanRules(given);
      if (rules.quietFrom === null && !(blank(given.quietFrom) && blank(given.quietTo))) {
        return json({ error: 'quiet hours need a start and an end, and they have to be different' }, 400);
      }
      /* WHOSE ACCOUNT IS THIS? A parent on their own phone was making rules for
         themselves and being told it had worked. A child's account has said an
         age from 13 to 18. */
      const rec = await env.DB.get('minor:' + g.code, 'json'), age = kidNow(rec) || ageNow(rec);
      if (!(age >= 13 && age < 19) && body.sure !== true) {
        return json({ error: 'not_child', age, detail: age ? 'this account belongs to somebody of ' + age : 'nobody has used this account as a child yet' }, 409);
      }
      /* TWO PARENTS, OR TWO OPEN SCREENS. The whole form is sent, so an older one
         wiped what was saved since. `seen` is the time of the rules the form was
         filled with; a page from before this does not send it. */
      const now = await env.DB.get('rules:' + g.code, 'json');
      if (body.seen !== undefined && now && now.at > (Number(body.seen) || 0)) {
        return json({ error: 'rules_changed', detail: 'the rules were changed on another device', rules: now }, 409);
      }
      await env.DB.put('rules:' + g.code, JSON.stringify(rules));
      return json({ ok: true, rules });
    }

    /* HOW OLD THE CHILD IS, FROM THE PARENT. It was kept in the one browser it was typed in,
       so on the child's phone the child's own answer decided. `fix` also corrects the
       account's age, for when a wrong one got onto it. The PIN needs a confirmed address, and
       an account barred for being under 13 stays barred. */
    if (path === '/parent/kid-age' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const no = await parentOnly(env, g.code, body);
      if (no) return no;
      const age = parseInt(body.age, 10), fix = body.fix === true;
      if (!(age >= MIN_AGE && age <= (fix ? 18 : 99))) return json({ error: 'the age has to be 13 or over' }, 400);
      const rec = (await env.DB.get('minor:' + g.code, 'json')) || {};
      if (kidNow(rec) !== age || (fix && ageNow(rec) !== age)) {
        if (await rateLimited(env, 'kidage:' + g.code, 3000)) return json({ error: 'slow down' }, 429);
        if (kidNow(rec) !== age) rec.kid = { age, at: Date.now() };
        if (fix) { rec.age = age; rec.at = Date.now(); rec.blocked = false; delete rec.out; }
        await env.DB.put('minor:' + g.code, JSON.stringify(rec));
      }
      return json({ ok: true, kidAge: age, age: ageNow(rec) });
    }

    /* ---------- a gift is one gift ----------
       The coins in a gift link were added by whoever opened it, as often as it
       was opened. Now the link carries a number, the first account to open it
       gets the coins, and nobody else does. These are the coins the page
       counts, not the bought ones: those are in the wallet and do not move. */
    if (path === '/gift/new' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const pts = Math.floor(Number(body.pts));
      if (!(pts >= 1 && pts <= 200)) return json({ error: 'a gift can hold 1 to 200 NovaCoins' }, 400);
      const day = 'giftday:' + g.code + ':' + localDay(await env.DB.get('rules:' + g.code, 'json'), request);
      const n = parseInt((await env.DB.get(day)) || '0', 10);
      if (n >= 3) return json({ error: 'three gifts with coins a day' }, 429);
      if (await rateLimited(env, 'gift:' + g.code, 2000)) return json({ error: 'slow down' }, 429);
      const id = randomFrom('abcdefghijklmnopqrstuvwxyz0123456789', 16);
      await env.DB.put('gift:' + id, JSON.stringify({ pts, from: g.code }), { expirationTtl: 90 * 86400 });
      await env.DB.put(day, String(n + 1), { expirationTtl: 26 * 3600 });
      return json({ ok: true, id });
    }
    if (path === '/gift/take' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = String(body.id || '');
      const row = /^[a-z0-9]{16}$/.test(id) ? await env.DB.get('gift:' + id, 'json') : null;
      if (!row) return json({ error: 'those coins have expired' }, 404);
      if (row.from === g.code) return json({ error: 'you made this one' }, 403);
      /* The same account and the same device's word: the first answer was lost on
         the way, so it is given again. The page counts it once. */
      const word = /^[a-z0-9]{12}$/.test(String(body.word || '')) ? String(body.word) : '';
      if (row.to === g.code && word && row.word === word) return json({ ok: true, pts: row.pts });
      if (row.to) return json({ error: row.to === g.code ? 'already yours' : 'somebody opened this first', mine: row.to === g.code }, 409);
      /* Two people opening it together: the coins are for one of them, and it is asked
         before anything is paid. */
      const mark = newId(), first = await claim(env, 'gift:' + id, word ? g.code + word : mark);
      if (first === false) return json({ error: 'somebody opened this first', mine: false }, 409);
      row.to = g.code; row.mark = mark;
      if (word) row.word = word;
      await env.DB.put('gift:' + id, JSON.stringify(row), { expirationTtl: 90 * 86400 });
      if (first === null) {
        await pause(env, 1000 + Math.random() * 500);
        const now = await env.DB.get('gift:' + id, 'json');
        if (now && now.mark && now.mark !== mark && !(now.to === g.code && word && now.word === word)) return json({ error: now.to === g.code ? 'already yours' : 'somebody opened this first', mine: now.to === g.code }, 409);
      }
      return json({ ok: true, pts: row.pts });
    }

    /* ---------- NovaCoins you can buy ---------- */
    if (path === '/coins/packs' && request.method === 'GET') {
      return json({ packs: COIN_PACKS, fee: ACADEMY_FEE, buyable: coinsOnSale(env),
                    coinShare: COIN_SHARE, coinsPerEur: COINS_PER_EUR });
    }

    if (path === '/coins/balance' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      return json(showWallet(await wallet(env, g.code)));
    }

    /* COINS GO THROUGH THE SAME TILL AS EVERYTHING ELSE. They used to have
       payment links of their own and a door here that nothing ever knocked on:
       somebody could pay and no coins would come. Now the page opens the pay
       worker's checkout with the ordinary ticket, and the ordinary signed
       message (/entitlement/sync) puts the coins in the wallet, and takes them
       out again if the payment is refunded. This says whether that may start.
       Off until SELL_COINS is set to "on" on this worker. */
    if (path === '/coins/checkout' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      if (!COIN_PACKS.some((p) => p.id === String(body.pack))) return json({ error: 'no such pack' }, 400);
      if (!coinsOnSale(env)) return json({ error: 'coins are not on sale at the moment', detail: 'you can still earn them by making things' }, 503);
      const no = await parentOnly(env, g.code, body);
      return no || json({ ok: true, pack: body.pack });
    }

    /* ---------- proving sixteen ---------- */
    /* Starts a check with the age assurance provider. This worker never sees a
       face: the scan happens at the provider, and what comes back here is a
       signed yes or no. */
    if (path === '/age/start' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      if (!env.AGE_PROVIDER) {
        return json({
          error: 'age checks are not switched on yet',
          detail: 'set AGE_PROVIDER to a certified age assurance service. NovaClip must never take or '
                + 'keep the photograph itself: a face is biometric data under GDPR Article 9, and a '
                + 'picture of a child proving they are not a child is the worst thing in the building '
                + 'to be holding.'
        }, 503);
      }
      const sep = env.AGE_PROVIDER.indexOf('?') === -1 ? '?' : '&';
      return json({ url: env.AGE_PROVIDER + sep + 'ref=' + encodeURIComponent(g.code) +
                         '&threshold=' + ACADEMY_WORK_AGE });
    }

    /* The provider's answer. Signed, because this is the thing that decides
       whether somebody may be paid. */
    if (path === '/age/result' && request.method === 'POST') {
      if (!env.AGE_SECRET) return json({ error: 'no AGE_SECRET set on this worker' }, 503);
      const code = cleanCode(body.code || '');
      const pass = body.pass === true;
      const ref = cleanLine(body.ref, 64);
      if (!code || !ref) return json({ error: 'bad call' }, 400);
      const want = await hmacHex(env.AGE_SECRET, code + '|' + (pass ? 'pass' : 'fail') + '|' + ref);
      if (!sameSecret(String(body.sig || ''), want)) return json({ error: 'signature does not match' }, 403);
      if (!pass) {
        await env.DB.delete('age:' + code);
        return json({ ok: true, verified: false });
      }
      /* A boolean, a date and the provider's reference. No image, no estimate,
         no face — none of it is here to be leaked. */
      await env.DB.put('age:' + code, JSON.stringify({
        ok: true, at: Date.now(), by: cleanLine(body.by, 40) || 'provider', ref
      }));
      return json({ ok: true, verified: true });
    }

    if (path === '/age/standing' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const proof = await ageProof(env, g.code);
      return json({ verified: !!proof, at: proof ? proof.at : 0, by: proof ? proof.by : '',
                    configured: !!env.AGE_PROVIDER, threshold: ACADEMY_WORK_AGE });
    }

    /* A rating, from somebody who actually had the lesson. Checked here and
       nowhere else: the page can be edited by whoever is reading it. */
    if (path === '/academy/rate' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = cleanLine(body.id, 24);
      const stars = cleanStars(body.stars);
      if (!stars) return json({ error: 'a rating is one to five stars' }, 400);
      const row = await env.DB.get('lst:' + id, 'json');
      if (!row) return json({ error: 'no such lesson' }, 404);
      if (row.code === g.code) return json({ error: 'you cannot rate your own lesson' }, 400);
      const ord = await env.DB.get('ord:' + g.code + ':' + id, 'json');
      if (!ord || ord.back) {
        return json({ error: 'only somebody who has the lesson can rate it' }, 403);
      }
      const had = await env.DB.get('rate:' + g.code + ':' + id, 'json');
      if (had) return json({ error: 'you have already rated this one', stars: had.stars }, 409);
      if (await rateLimited(env, 'rate:' + g.code, 1500)) return json({ error: 'slow down' }, 429);

      await env.DB.put('rate:' + g.code + ':' + id, JSON.stringify({ stars, at: Date.now() }));
      const ref = 'r' + await orderRef(g.code, id, { at: 'rate' }), has = (x) => !!x && (x.ev || []).includes(ref);
      const now = (await change(env, 'lst:' + id, (x) => !x || has(x) ? undefined : { ...x, sum: (x.sum || 0) + stars, n: (x.n || 0) + 1, ev: [ref, ...(x.ev || [])].slice(0, 20) }, (x) => !x || has(x))) || row;
      /* And on the teacher, which is what the level is read from. */
      await change(env, 'tstats:' + row.code, (t) => { if (has(t)) return undefined; t = t || { sales: 0, sum: 0, n: 0 }; t.sum += stars; t.n += 1; t.ev = [ref, ...(t.ev || [])].slice(0, EV_KEPT); return t; }, has);
      return json({ ok: true, stars, lesson: { stars: now.n ? Math.round((now.sum / now.n) * 10) / 10 : 0, n: now.n || 0 } });
    }

    /* ---------- the teacher's own profile ---------- */
    /* Read: only ever your own, and it is the one answer that carries the name
       off the certificate, because that is the account it belongs to. */
    if (path === '/academy/profile' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const st = await teachStanding(env, g.code, body.key);
      const prof = await profileOf(env, g.code);
      return json({
        profile: prof || { name: '', tagline: '', bio: '' },
        certName: st.cert ? st.cert.name : '',
        tier: st.cert ? st.cert.tier : '', serial: st.cert ? st.cert.serial : '',
        stats: st.stats,
        limits: { name: PROF_NAME_MAX, tagline: PROF_TAG_MAX, bio: PROF_BIO_MAX, desc: LESSON_DESC_MAX }
      });
    }

    if (path === '/academy/profile/save' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const st = await teachStanding(env, g.code, body.key);
      if (!st.mayPublish) return json({ error: st.why || 'not allowed to teach yet' }, 403);

      const name = cleanLine(body.name, PROF_NAME_MAX);
      const tagline = cleanLine(body.tagline, PROF_TAG_MAX);
      const bio = cleanText(body.bio, PROF_BIO_MAX);
      if (name && name.length < 3) return json({ error: 'a teaching name needs at least three characters' }, 400);
      for (const field of [name, tagline, bio]) {
        const seen = screen(field);
        /* Contact details have their own check just below, which knows that a
           list of timecodes is not a phone number. */
        if (!seen.ok && seen.kind !== 'contact') return json({ error: 'that wording will not pass — ' + (STOP_SAYS[seen.kind] || seen.kind) }, 400);
        const c = contactIn(field);
        if (c) {
          return json({ error: 'a profile cannot carry ' + c,
            detail: 'there is no messaging in the Academy and no way to reach a teacher, on purpose. '
                  + 'Two children arranging to talk privately on the back of a sale is the thing this '
                  + 'marketplace was built not to have' }, 400);
        }
      }

      const prev = await profileOf(env, g.code);
      const lower = name.toLowerCase();
      /* A NAME BELONGS TO ONE ACCOUNT — the leaderboard learned this the hard
         way, where two people called the same thing were one row. Here it is
         worse than a collision: a teaching name somebody else is known by is
         an impersonation, and the lesson is sold on the strength of it. */
      if (name && (!prev || prev.name !== name)) {
        const taken = await env.DB.get('tname:' + lower);
        if (taken && taken !== g.code) {
          return json({ error: 'somebody else already teaches under that name' }, 409);
        }
      }
      if (await rateLimited(env, 'prof:' + g.code, 3000)) return json({ error: 'slow down' }, 429);

      const prof = { name, tagline, bio, at: Date.now(),
                     since: (prev && prev.since) || Date.now() };
      await env.DB.put('prof:' + g.code, JSON.stringify(prof));
      if (name) await env.DB.put('tname:' + lower, g.code);
      /* The old name is released, or nobody could ever change their mind about
         one and it would sit there blocking the name for everybody. */
      if (prev && prev.name && prev.name.toLowerCase() !== lower) {
        const held = await env.DB.get('tname:' + prev.name.toLowerCase());
        if (held === g.code) await env.DB.delete('tname:' + prev.name.toLowerCase());
      }
      return json({ ok: true, profile: prof });
    }

    /* ---------- the free first lesson ---------- */
    /* With no id, this only answers "have I still got mine, and if not where
       did it go". With an id, it spends it. */
    if (path === '/academy/free' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const claim = await env.DB.get('free:' + g.code, 'json');
      const id = cleanLine(body.id, 24);

      if (!id) {
        let on = null;
        if (claim) {
          const was = await env.DB.get('lst:' + claim.id, 'json');
          on = { id: claim.id, title: was ? was.title : '',
                 by: was ? (await publicTeacher(env, claim.seller)).by : '', at: claim.at };
        }
        return json({ used: !!claim, left: !claim, on });
      }

      const row = await env.DB.get('lst:' + id, 'json');
      if (!row || row.hidden) return json({ error: 'no such lesson' }, 404);
      if (row.code === g.code) return json({ error: 'that is your own lesson' }, 400);
      const old = await env.DB.get('ord:' + g.code + ':' + id, 'json');
      if (old && !old.back) return json({ ok: true, already: true });
      if ((await firstLessonOf(env, row.code)) !== id) {
        return json({ error: 'that is not this creator\'s first lesson',
          detail: 'what is free is the first lesson a teacher put up. This one is not it' }, 403);
      }
      if (claim) {
        const was = await env.DB.get('lst:' + claim.id, 'json');
        const who = was ? (await publicTeacher(env, claim.seller)).by : 'another creator';
        return json({
          error: 'your free lesson is already spent',
          detail: 'you took it from ' + who + (was ? ' — ' + was.title : '') + '. One free first '
                + 'lesson, from one creator, is the whole offer',
          on: { id: claim.id, title: was ? was.title : '', by: who }
        }, 409);
      }
      if (await rateLimited(env, 'free:' + g.code, 2000)) return json({ error: 'slow down' }, 429);

      await env.DB.put('free:' + g.code, JSON.stringify({ seller: row.code, id, at: Date.now() }));
      /* An order, so the lesson opens and can be rated — and marked free, so
         the seller's page can tell the difference between a sale and a
         sample. */
      const ord = { at: Date.now(), coins: 0, fee: 0, net: 0, price: 0, free: true };
      await env.DB.put('ord:' + g.code + ':' + id, JSON.stringify(ord));
      await keepLesson(env, g.code, id); await boughtBy(env, id, g.code);
      await paySeller(env, row.code, await orderRef(g.code, id, ord), { net: 0, fee: 0, sale: false });
      /* And deliberately nothing written to tstats: a lesson given away is not
         a sale, so it buys no level and unlocks no price. */
      return json({ ok: true, free: true, id, title: row.title });
    }

    if (path === '/academy/mine' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const mine = (await env.DB.get('mine:' + g.code, 'json')) || [];
      const first = await firstLessonOf(env, g.code);
      const rows = [], shelf = (await env.DB.get('lstidx', 'json')) || [];
      for (const id of mine) {
        const row = await env.DB.get('lst:' + id, 'json');
        /* Up, and on nobody's shelf: two teachers who published at the same moment. */
        if (row && !row.hidden && !shelf.some((x) => shelfId(x) === row.id)) await onShelf(env, row);
        if (row) rows.push({ id: row.id, title: row.title, price: row.price, coins: row.coins,
                             coinsOnly: row.coinsOnly, cat: row.cat, hidden: !!row.hidden, pulled: !!row.pulled, at: row.at,
                             /* Which one of yours is the shop window. Worth
                                saying out loud, because it is decided by what
                                you published first rather than chosen. */
                             firstFree: row.id === first });
      }
      const earned = (await env.DB.get('earn:' + g.code, 'json')) ||
                     { coins: 0, fee: 0, money: 0, sales: 0 };
      /* The ones they bought, whether or not they are still on the shelf. */
      const mineToo = [];
      for (const id of (await lessonsOf(env, g.code)).slice(0, 60)) {
        const row = await env.DB.get('lst:' + id, 'json');
        if (row && row.was && !row.pulled) { const ord = await env.DB.get('ord:' + g.code + ':' + id, 'json'); if (ord && ord.back) continue; }
        if (row) mineToo.push({ id: row.id, title: row.pulled ? '' : row.title, cat: row.cat, down: !!row.hidden });
      }
      return json({ listings: rows, bought: mineToo, earned: (({ ev, ...e }) => e)(earned), wallet: showWallet(await wallet(env, g.code)), fee: ACADEMY_FEE,
                    profile: await profileOf(env, g.code) });
    }

    // ---------- leaderboard ----------
    // (also answers on "/" so an older LEADERBOARD_URL without /board keeps working)
    if (path === '/board' || path === '/') {
      if (request.method === 'GET') {
        const map = cleanMap(url.searchParams.get('map'));
        const mode = cleanMode(url.searchParams.get('mode'));
        return json((await env.DB.get(keyFor(map, mode), 'json')) || []);
      }
      /* The arena is gone, and this went on taking kills from anybody with a
         keyboard. Read only. */
      if (request.method === 'POST') return json({ error: 'this board is closed' }, 410);
    }


    /* ======================================================================
       MINI-GAME SCORES  —  GET /scores?game=flap   POST /scores
       ======================================================================
       /board above is the arena's: it is shaped around kills, deaths and a
       map. The four mini-games have one number each and no map, so they get
       their own route rather than four awkward map names.

       WHICH WAY IS UP IS PER GAME, AND IT MATTERS

       Reaction time is the odd one out: 180ms beats 240ms. Sorting every game
       descending would have put the slowest reflexes on top of that board and
       nobody would have spotted it from the code, because the board would
       still look like a board. The direction lives in GAMES below, on the
       server, so a client cannot claim its own.

       ONE ROW PER NAME

       A player's entry is their best, not every attempt. Otherwise one person
       playing all afternoon owns the whole table.
       ==================================================================== */
    if (path === '/scores') {
      /* Keys are letters only, because cleanGame() below strips everything
         else — "reaction_best" would arrive as "reactionbest" and quietly not
         match a key spelled with the underscore. */
      const GAMES = {
        typing:       { dir: 'high', min: 1, max: 250,    label: 'WPM' },
        flap:         { dir: 'high', min: 0, max: 2000, label: 'score' },
        reaction:     { dir: 'low',  min: 120, max: 5000,   label: 'ms' },
        aim:          { dir: 'high', min: 0, max: 10000,  label: 'points' },
        /* TWO SECOND BOARDS, MEASURING THE OTHER THING EACH GAME KNOWS.

           reactionbest is the fastest single go of the five, where `reaction`
           is the median. They are different questions — "how fast can you be"
           against "how fast are you" — and the median is still the one that
           goes to Progress. Pressing before green voids the go, so the best-of
           board cannot be farmed by hammering; it is luckier than the median,
           not cheatable.

           aimaccuracy is hits as a percentage of shots, which the target game
           has always counted and never posted. It needs a floor: one shot,
           one hit, 100% would otherwise top the table for ever. The floor is
           enforced on the client where the shot count lives, and the range
           here is 0-100 so nothing outside a percentage can be stored. */
        reactionbest: { dir: 'low',  min: 100, max: 5000,   label: 'ms' },
        aimaccuracy:  { dir: 'high', min: 0, max: 100,    label: '% accurate' }
      };
      const cleanGame = (v) => {
        const g = String(v || '').toLowerCase().replace(/[^a-z]/g, '');
        return GAMES[g] ? g : null;
      };
      const scoreKey = (g) => 'scores:' + g;
      /* WHAT A PERSON CAN DO. Nobody reacts in 9 ms, which is what was at the
         top of that board. Out of range is refused now, not squeezed in, and a
         row from before is left out. A score somebody could have made is still
         only their word for it: these are games, and nothing is won. */
      const real = (g, rows) => (rows || []).filter((r) => r.score >= GAMES[g].min && r.score <= GAMES[g].max && (r.ok || screen(r.name).ok)).map((r) => ({ ...r, ok: 1 }));
      /* `ok` says the name was read when it was stored, so that a look at the board,
         which an open page asks for every few seconds, does not read 25 of them. */
      const shown = (rows) => rows.map(({ ok, a, ...r }) => r);

      if (request.method === 'GET') {
        const g = cleanGame(url.searchParams.get('game'));
        if (!g) return json({ error: 'unknown game' }, 400);
        const rows = real(g, await env.DB.get(scoreKey(g), 'json'));
        return json({ game: g, dir: GAMES[g].dir, label: GAMES[g].label, board: shown(rows) });
      }

      if (request.method === 'POST') {
        const g = cleanGame(body.game);
        if (!g) return json({ error: 'unknown game' }, 400);
        const spec = GAMES[g];
        /* An account, so that a row belongs to somebody and a parent's "no
           games" can be asked about. */
        /* The key alone will do while it still opens the account. A key that was
           replaced does not. */
        const by = validKey(body.key) ? await env.DB.get('k2c:' + body.key) : '';
        const mine0 = (await proves(env, body)) || (by && (await env.DB.get('code:' + by)) === body.key ? by : '');
        if (!mine0) return json({ error: 'sign in first' }, 401);

        /* A score is a number in range or it is nothing. 0 is a legitimate
           score in three of these games, so this cannot use a falsy check. */
        const raw = typeof body.score === 'number' || (typeof body.score === 'string' && body.score.trim()) ? Number(body.score) : NaN;
        if (!Number.isFinite(raw)) return json({ error: 'score must be a number' }, 400);
        const score = Math.round(raw);
        if (score < spec.min || score > spec.max) return json({ error: 'that score is not possible' }, 400);
        /* FIVE QUICK LETTERS ARE NOT 253 WORDS A MINUTE. A speed is over a run:
           fifteen seconds and fifty letters, and the speed has to be the one those
           two make. */
        if (g === 'typing') {
          const chars = Number(body.chars), ms = Number(body.ms);
          if (!(chars >= 50 && ms >= 14500 && ms <= 3600000)) return json({ error: 'a run counts from fifteen seconds and fifty letters' }, 400);
          if (score > chars / 5 / (ms / 60000) + 1.5) return json({ error: 'that score is not possible' }, 400);
        }

        /* Same name rule as the arena board: the first account to play under a
           name owns it, and after that only that account may post under it.
           Without this, one row per name means anybody can overwrite anybody. */
        const wanted = cleanName(body.name);
        if (!screen(wanted).ok) return json({ error: STOP_SAYS.name }, 400);
        const rows = real(g, await env.DB.get(scoreKey(g), 'json'));
        const better = (a, b) => (spec.dir === 'low' ? a < b : a > b);
        /* A go that would not show on the board writes nothing: not the board,
           and not a claim on the name. Most goes are like that. */
        const own = rows.find((r) => r.name === wanted);
        const last = rows[rows.length - 1];
        const onIt = own ? better(score, own.score) : (rows.length < TOP_N || better(score, last.score));
        if (!onIt) {
          return json({ ok: true, improved: false, rank: own ? rows.indexOf(own) + 1 : null,
                        dir: spec.dir, label: spec.label, board: shown(rows) });
        }
        /* Only a score that would be written waits, and by account: a whole school
           can share one address. */
        if (await rateLimited(env, 'sc:' + g + ':' + mine0, 5000)) return json({ error: 'slow down' }, 429);
        if (!(await nameOwner(env, wanted, body.key, who, ip)).ok) {
          return json({ error: 'the name "' + wanted + '" belongs to another player', taken: true }, 409);
        }

        const best = new Map();
        for (const r of rows) {
          const cur = best.get(r.name);
          if (!cur || better(r.score, cur.score)) best.set(r.name, r);
        }
        /* ONE ROW FOR ONE ACCOUNT, under whatever name it plays today. One account
           under three names had the first three places. */
        const acct = (await sha256Hex('score|' + mine0)).slice(0, 12);
        const others = [...best.values()].filter((r) => r.a === acct && r.name !== wanted);
        if (others.some((r) => !better(score, r.score))) {
          return json({ ok: true, improved: false, rank: rows.findIndex((r) => r.a === acct) + 1, dir: spec.dir, label: spec.label, board: shown(rows) });
        }
        for (const r of others) best.delete(r.name);
        const mine = best.get(wanted);
        const improved = !mine || better(score, mine.score);
        if (improved) best.set(wanted, { name: wanted, score: score, at: Date.now(), ok: 1, a: acct });

        const top = [...best.values()]
          .sort((a, b) => (spec.dir === 'low' ? a.score - b.score : b.score - a.score) || a.at - b.at)
          .slice(0, TOP_N);
        await env.DB.put(scoreKey(g), JSON.stringify(top));

        const rank = top.findIndex((r) => r.name === wanted) + 1;
        return json({ ok: true, improved, rank: rank || null,
                      dir: spec.dir, label: spec.label, board: shown(top) });
      }
    }

    /* ======================================================================
       MODERATION
       ======================================================================
       The worker already suspends accounts by itself for swearing and spam.
       That catches the obvious and misses everything else — a post that is
       cruel without a single rude word, a photo that should not be up, someone
       being ground down in the replies. Those need a person.

       WHO IS A MODERATOR

       The owner, in owner mode, and the accounts whose NC- codes are in a
       setting on this worker called MODS. Not a flag in KV, because anything
       in KV is written by a route and a route can have a bug.

       WHAT A MODERATOR CAN AND CANNOT DO

       Can: see the queue, hide a post, suspend an account for a day, and
       dismiss a report. Every action is written to a log with who did it.

       Cannot: read anybody's saves, see an account's recovery code, or unhide
       something they hid without it showing in the log. A moderator is not an
       administrator, and the difference matters when the moderators are
       teenagers too.
       ==================================================================== */
    const modKeys = String(env.MOD_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean);
    /* MODS holds NC- codes, comma separated: they do not change when an account
       gets a new key, and seeing one opens nothing. The account still has to
       prove itself. MOD_KEYS is the older way and goes on working. */
    const modIds = String(env.MODS || '').split(',').map(cleanHandle).filter(Boolean);
    const isMod = async (b) => {
      if (await isOwnerSession(env, b.owner)) return 'owner';
      const code = await proves(env, b), h = code ? await env.DB.get('hof:' + code) : '';
      if (h && modIds.includes(h)) return showHandle(h);
      const as = h ? showHandle(h) : 'a moderator';
      /* The list may hold a key that has been changed since. That key is nobody
         now, and the account it was still moderates. */
      if (!validKey(b.key)) return '';
      if (modKeys.includes(b.key)) return (await env.DB.get('rot:' + b.key)) ? '' : as;
      if (!code) return '';
      for (const k of modKeys) if (validKey(k) && (await currentKey(env, k)) === b.key) return as;
      return '';
    };
    /* Null when a name may go out with a post or a reply, or the answer to
       send. Read as it was sent and as it is kept: both have to pass. */
    const nameStop = async (b, name) => {
      if (!screen(name).ok || !screen(String(b.name == null ? '' : b.name).slice(0, 200)).ok || blankName(b.name)) return json({ error: 'not_sent', kind: 'name', why: STOP_SAYS.name }, 400);
      if (staffName(name) && !(await isMod(b))) return json({ error: 'not_sent', kind: 'name', why: STOP_SAYS.staff }, 400);
      return null;
    };
    /* The shape of every id randomFrom() makes for a post. */
    const POST_ID = /^[a-z0-9]{10}$/;

    /* Anybody may report. A report is a request for a human to look, so it is
       deliberately cheap to make and rate limited rather than gated. */
    if (path === '/report' && request.method === 'POST') {
      /* WHO IS ASKING: the account when it proves itself, and only without one the
         internet address. A school, a family and an Indonesian mobile network are
         one address, and there the second child's report was thrown away. */
      const mine = await proves(env, body), by = mine ? (await sha256Hex('rep|' + mine)).slice(0, 24) : who;
      const wait = burst('rep:' + by, mine ? 10 : 30, 5 * 60000);
      if (wait) return json({ error: 'slow down', wait, why: 'That was a lot of reports in a short time. This one was not sent yet: wait ' + wait + ' seconds and press Report again.' }, 429);
      const reason = cleanLine(body.reason, REASON_MAX) || 'Not specified';
      const file = async (find, made) => {
        const row = { postId: randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 10), count: 1, at: Date.now(), state: 'open', by: [by], ...made };
        addReason(row, reason);
        let same = false, now = row;
        await changeQueue(env, (q) => {
          const i = q.findIndex(find), had = q[i];
          same = false; now = row;
          if (!had) { q.unshift({ ...row }); return q; }
          now = had;
          const closed = had.state !== 'open' && had.state !== 'hidden';
          same = !reportAgain(had, by, reason);
          if (same) return undefined;
          if (closed) {
            /* A message the model held and a moderator let through is on the wall now,
               so this is an ordinary report about it. */
            if (had.kind === 'held') { delete had.kind; had.reasons = []; addReason(had, reason); had.room = row.room; if (row.re) had.re = row.re; }
            q.splice(i, 1); q.unshift(had);
          }
          return q;
        }, (q) => { const had = (q || []).find(find); return !!had && (had.by || []).includes(by); });
        if (!same) await besideQueue(env, now);
        return json(same ? { ok: true, already: true } : { ok: true });
      };
      /* An id this server made, for a post that is there. It used to be any 64
         characters, printed into a moderator's page; and a report about
         nothing is a write and a row in somebody's queue for nothing. */
      /* A lesson, which is one child's writing read by another and had no way of
         being reported at all. */
      if (body.lesson) {
        const l = await env.DB.get('lst:' + cleanLine(body.lesson, 24), 'json');
        if (!l || l.hidden) return json({ error: 'that lesson is not there any more' }, 404);
        return file((x) => x.lesson === l.id, { kind: 'lesson', lesson: l.id, room: 'academy', reason: '', code: l.code,
          text: (l.title + ' \u2014 ' + (l.blurb || '') + '\n' + (l.desc || '') + '\n' + (l.content || '')).slice(0, 1500), name: (await publicTeacher(env, l.code)).by });
      }
      /* A friend request, which is a line from a stranger to one child. */
      if (body.friend) {
        const me = mine, them = me && await env.DB.get('hnd:' + cleanHandle(body.friend));
        const q = them ? (await env.DB.get('frq:' + me, 'json')) || [] : [], asked = q.find((x) => x.code === them);
        if (!asked) return json({ error: 'that request is not there any more' }, 404);
        const sent = await file(() => false, { kind: 'request', room: 'friends', reason: '', text: asked.name, name: asked.name, code: them });
        await change(env, 'frq:' + me, (l) => (l || []).filter((x) => x.code !== them));
        return sent;
      }
      /* A group itself: its name is a line everybody in it is shown. A moderator who
         agrees can close it (/groups/delete). */
      if (body.group) {
        const gid = groupId(body.group), grp = await env.DB.get('grp:' + gid, 'json');
        if (!grp || !mine || !grp.members.includes(mine)) return json({ error: 'only members of a group can report it' }, 403);
        return file((x) => x.kind === 'group' && x.room === 'g-' + gid, { kind: 'group', room: 'g-' + gid, reason: '', text: grp.name, name: grp.name, code: grp.owner });
      }
      const id = String(body.postId || '');
      if (!POST_ID.test(id)) return json({ error: 'which post?' }, 400);
      const room = roomOf(body.room);
      if (room.startsWith('g-')) {
        const me = mine, grp = await env.DB.get('grp:' + room.slice(2), 'json');
        /* Somebody who left, or was taken out, may still say what was written about them. */
        const was = grp && me && !grp.members.includes(me) && ((await env.DB.get('wasgrp:' + me, 'json')) || []).includes(room.slice(2));
        if (!grp || !me || !(was || grp.members.includes(me))) return json({ error: 'only members of a group can report a post in it' }, 403);
      }
      const inPost = ((await env.DB.get('feed:' + room, 'json')) || []).find((p) => p.id === id);
      if (!inPost) return json({ error: 'that post is not there any more' }, 404);
      /* ONE REPLY, NOT THE WHOLE POST. The row is about the reply: its words,
         whoever wrote it, and `re` for the post it is under, so hiding it or
         pausing somebody from that row touches the reply and its writer and
         leaves the post and its writer alone. */
      const rid = body.reply == null ? '' : String(body.reply);
      const post = rid ? (POST_ID.test(rid) ? (inPost.replies || []).find((r) => r.id === rid) : null) : inPost;
      if (!post) return json({ error: 'that reply is not there any more' }, 404);
      const about = rid || id;

      /* One row per post. Ten people reporting the same thing is one job for a
         moderator, not ten — but the count is what tells them it is urgent.
         Ten people, not one person ten times.
         What was reported is kept as it was: deleting the post does not empty the
         report. `code` stays on this side (see /mod/queue): without it, taking
         the post down was a way out of being paused for it. A reply comes with the
         words it answered. */
      return file((r) => r.postId === about, { postId: about, room, ...(rid ? { re: id, reText: String(inPost.text || '').slice(0, 200) } : {}), reason: '',
        note: String(body.note || '').replace(/[\x00-\x1f]/g, '').slice(0, 200),
        code: post.code, text: String(post.text || '').slice(0, POST_MAX), name: post.name });
    }

    if (path === '/mod/queue' && request.method === 'POST') {
      if (!(await isMod(body))) {
        if (!modKeys.length && !modIds.length) {
          return json({ error: 'no_moderators',
            message: 'Nobody is set as a moderator yet. The owner can moderate in owner mode, or add NC- codes to a setting called MODS on this worker.' }, 503);
        }
        return json({ error: 'not_a_moderator' }, 403);
      }
      const queue = liveQueue(await freshRow(env, 'mod:queue'));
      takeStrays(queue, await strayReports(env));
      const log = (await env.DB.get('mod:log', 'json')) || [];
      const hidden = (await env.DB.get('mod:hidden', 'json')) || [];
      /* Rows from before ids were checked are left out rather than shown. */
      return json({ ok: true, queue: queue.filter((r) => r && POST_ID.test(r.postId)).sort(queueOrder).map(({ by, code, thanked, ...r }) => ({ ...r, reasons: r.reasons || [r.reason].filter(Boolean) })),
                    log: log.slice(0, 50), hidden });
    }

    if (path === '/mod/act' && request.method === 'POST') {
      const mod = await isMod(body);
      if (!mod) return json({ error: 'not_a_moderator' }, 403);
      const act = String(body.act || '');
      const id = String(body.postId || '').slice(0, 64);
      const who = mod;

      const queue = liveQueue(await freshRow(env, 'mod:queue')), strays = await strayReports(env);
      takeStrays(queue, strays);
      const row = queue.find((r) => r.postId === id);

      /* Out of sight, or back, and whoever wrote it is told. */
      const hidePost = async (on) => {
        let what = null;
        await change(env, 'mod:hidden', (l) => (l || []).includes(id) === on ? undefined : on ? (l || []).concat(id).slice(-500) : l.filter((x) => x !== id), (l) => (l || []).includes(id) === on);
        /* And on the post itself, which does not run out after five hundred. */
        const find = (feed) => {
        /* A reply is looked for under the post its row names, and when there
           is no row (it fell off the end of the queue) under every post in the
           room. Without that only the list of ids had it, and that list
           forgets after five hundred: the reply came back. */
          const under = row && row.re ? feed.find((x) => x.id === row.re) : null;
          let it = under ? (under.replies || []).find((x) => x.id === id) : feed.find((x) => x.id === id);
          if (!it) for (const p of feed) { it = (p.replies || []).find((x) => x.id === id); if (it) break; }
          return it && !!it.hidden !== on ? it : null;
        };
        await change(env, 'feed:' + ((row && row.room) || 'main'), (feed) => { const it = feed && find(feed); if (!it) return undefined; it.hidden = on; what = { code: it.code, text: it.text }; return feed; }, (feed) => !find(feed || []));
        if (what) await tell(env, what.code, { kind: on ? 'hidden' : 'shown', text: cleanLine(what.text, 80) });
      };
      const was = row ? row.state : '';

      /* It was written in trust. It is not posted, and its writer is not paused for it. */
      if (row && row.kind === 'danger' && act !== 'dismiss') return json({ error: 'this one can only be marked as dealt with' }, 400);
      if ((act === 'hide' || act === 'unhide') && row && row.lesson) {
        const l = await env.DB.get('lst:' + row.lesson, 'json');
        if (!l) return json({ error: 'that lesson is not there any more' }, 404);
        /* `pulled` is a moderator's; `hidden` alone is the teacher's own doing. */
        const on = act === 'hide';
        await change(env, 'lst:' + l.id, (x) => x ? { ...x, hidden: on, pulled: on, ...(on ? { was: 1 } : {}) } : undefined, (x) => !x || !!x.pulled === on);
        if (on) {
          await offShelf(env, l.id);
          await refundOrders(env, l, ((await env.DB.get('buyers:' + l.id, 'json')) || []).slice(-40));
        } else await onShelf(env, l);
        row.state = act === 'hide' ? 'hidden' : 'open';
      } else if (act === 'hide' || act === 'unhide') {
        await hidePost(act === 'hide');
        if (row) row.state = act === 'hide' ? 'hidden' : 'open';
      } else if (act === 'dismiss') {
        if (row) row.state = 'dismissed';
      } else if (act === 'post') {
        /* A message the model held back, and a person says is fine. */
        if (!row || row.kind !== 'held' || row.state !== 'open' || !row.code) return json({ error: 'that one is not waiting' }, 400);
        /* WHAT THE DOOR ASKS, ASKED AGAIN. It waited here, and meanwhile a parent may have
           switched Community off, or the writer been paused. The row stays open. */
        const [rec, rules, until] = await Promise.all([env.DB.get('minor:' + row.code, 'json'), env.DB.get('rules:' + row.code, 'json'), suspendedFor(env, row.code)]);
        if ((rec && rec.blocked) || notTeen(rec)) return json({ error: 'the writer is not 13 to 18, so it cannot be posted' }, 409);
        if (rules && rules.locks && rules.locks[LOCK_OF['/post']]) return json({ error: 'a parent has switched Community off for this account' }, 409);
        if (until) return json({ error: 'posting is paused for this account' }, 409);
        if (String(row.room).startsWith('g-')) {
          const grp = await env.DB.get('grp:' + String(row.room).slice(2), 'json');
          if (!grp || !grp.members.includes(row.code)) return json({ error: 'they are not in that group any more' }, 400);
        }
        let no = null;
        const gone = await goneNow(env), at = Date.now();
        await change(env, 'feed:' + row.room, (feed) => {
          feed = feed || []; no = null;
          if (row.re) {
            /* It was a reply, so it becomes a reply. If the post has gone or the
               thread filled up while it waited, there is nowhere to put it. */
            const under = feed.find((x) => x.id === row.re && !x.hidden);
            if (!under) { no = json({ error: 'the post it answered is not there any more' }, 404); return undefined; }
            under.replies = under.replies || [];
            if (under.replies.some((x) => x.id === row.postId)) return undefined;
            if (threadFull(under, gone)) { no = json({ error: 'full', max: REPLIES_MAX }, 409); return undefined; }
            under.replies.push({ id: row.postId, code: row.code, name: row.name, text: String(row.text || '').slice(0, REPLY_MAX), at });
            return fitFeed(feed, under.id);
          }
          if (feed.some((x) => x.id === row.postId)) return undefined;
          feed.unshift({ id: row.postId, code: row.code, name: row.name, face: row.face || '⭐', text: row.text, at,
                         ...(cleanChannel(row.channel) !== 'general' ? { channel: row.channel } : {}), ...(cleanTags(row.tags).length ? { tags: cleanTags(row.tags) } : {}) });
          return fitFeed(feed, row.postId);
        }, (feed) => JUST_GONE.has(row.postId) || (feed || []).some((p) => p.id === row.postId || (p.replies || []).some((r) => r.id === row.postId)));
        if (no) return no;
        row.state = 'posted';
      } else if (act === 'lift') {
        const code = (row && row.code) || (await env.DB.get('hnd:' + cleanHandle(body.friend))) || '';
        if (!code) return json({ error: 'which account?' }, 400);
        for (const k of ['susp:', 'suspwhy:', 'warn:', 'appeal:']) await env.DB.delete(k + code);
        await tell(env, code, { kind: 'lifted' });
        if (row) row.state = 'lifted';
      } else if (act === 'suspend') {
        /* By the reported post, or by a friend code. A moderator never needs
           to see an account's own code, so nothing here asks for one. */
        const room = (row && row.room) || 'main';
        const post = POST_ID.test(id) ? ((await env.DB.get('feed:' + room, 'json')) || []).find((p) => p.id === id) : null;
        const code = (row && row.code) || (post && post.code) || (await env.DB.get('hnd:' + cleanHandle(body.friend || body.code))) || '';
        if (!code) return json({ error: 'which account? Use the post, or their NC- friend code.' }, 400);
        await suspend(env, code, 'Moderator review: ' + (body.reason || 'community guidelines'));
        /* `hide`: the page asks whether the message goes too. It used to stay up for
           everybody with nothing said about it. */
        if (body.hide && row && !row.kind) await hidePost(true);
        if (row) row.state = 'actioned';
      } else {
        return json({ error: 'unknown action' }, 400);
      }

      /* WHAT WAS DECIDED IS SAID, to whoever wrote it, to whoever appealed and to whoever
         reported it: never by whom, and to a reporter not what. */
      if (row) {
        const kind = act === 'hide' && was !== 'hidden' && row.lesson ? 'lesson_down' : act === 'unhide' && was === 'hidden' && row.lesson ? 'lesson_up'
          : act === 'post' ? 'posted' : act === 'dismiss' && row.kind === 'held' && was === 'open' ? 'not_posted' : act === 'dismiss' && row.kind === 'appeal' && was === 'open' ? 'appeal_no' : '';
        if (kind) await tell(env, row.code, { kind, ...(row.kind === 'appeal' ? {} : { text: cleanLine(row.text, 80) }) });
        if (kind === 'appeal_no') {
          const [asked, until] = await Promise.all([env.DB.get('appeal:' + row.code), suspendedFor(env, row.code)]);
          if (asked && until) await env.DB.put('appeal:' + row.code, until + '|no', { expirationTtl: Math.max(60, Math.ceil((until - Date.now()) / 1000)) });
        }
        const by = act === 'unhide' || row.thanked ? [] : row.by || [];
        if (by.length) {
          const at = Date.now(), note = { id, by, at };
          await change(env, 'mod:thanks', (l) => (l || []).some((x) => x.id === id) ? undefined : [note].concat((l || []).filter((x) => at - x.at < 14 * 86400000)).slice(0, 200), (l) => (l || []).some((x) => x.id === id));
          row.thanked = 1;
        }
      }

      /* Only this row, on the list as it is now: whatever came in while the button
         was being pressed stays. */
      if (row) {
        const state = row.state, done = state === 'open' ? 0 : Date.now();
        await changeQueue(env, (q) => {
          takeStrays(q, strays);
          const r = q.find((x) => x.postId === id);
          if (r) { r.state = state; if (row.thanked) r.thanked = 1; if (done) r.done = done; else delete r.done; }
          return q;
        }, (q) => { const r = (q || []).find((x) => x.postId === id); return !r || r.state === state; });
        if (strays.some((r) => r.postId === id)) await env.DB.delete('mq:' + id).catch(() => {});
      }

      /* The log is append-only from here. A moderator who hides something and
         then quietly unhides it still leaves both lines. */
      const line = { act: act, postId: id || null, by: who, at: Date.now(),
                     reason: String(body.reason || '').slice(0, 80) };
      await change(env, 'mod:log', (l) => [line].concat(l || []).slice(0, 200), (l) => (l || []).some((x) => x.at === line.at && x.act === act && x.postId === line.postId));

      return json({ ok: true });
    }

    /* The feed asks for this so a hidden post stays hidden for everybody, not
       only for the moderator who hid it. Public on purpose: it is a list of
       ids that are NOT to be shown, which leaks nothing. */
    if (path === '/mod/hidden' && request.method === 'GET') {
      return json({ hidden: (await env.DB.get('mod:hidden', 'json')) || [] });
    }

    /* ---------- the report page ----------
       It used to open an email app, which on a school Chromebook or a phone with
       no mail set up is nothing at all. Kept in one list only the owner can
       read, for ninety days, with no account and no address attached unless
       somebody types one. */
    if (path === '/message' && request.method === 'POST') {
      const text = cleanText(body.text, 1500);
      if (text.length < 5) return json({ error: 'write a few words about what happened' }, 400);
      const reply = String(body.reply || '').trim().slice(0, 90);
      if (reply && !validEmail(reply)) return json({ error: 'that email address does not look right' }, 400);
      /* COUNTED BY PERSON, like a report. A school or an Indonesian mobile network is one
         address: there the seventh person a day could not write to anybody. "Unsafe" is
         never sent away: past the limit it is kept and marked, up to a hard end. */
      const code = await proves(env, body), by = code ? (await sha256Hex('msg|' + code)).slice(0, 24) : who, most = code ? 6 : 60;
      const about = ['age', 'bug', 'unsafe', 'account', 'other'].includes(body.about) ? body.about : 'other';
      if (await rateLimited(env, 'msg:' + by, code ? 20000 : 3000)) return json({ error: 'slow down', detail: 'wait a few seconds and send it again' }, 429);
      const day = 'msgday:' + by + ':' + localDay(null, request);
      const n = parseInt((await env.DB.get(day)) || '0', 10), many = n >= most;
      if (n >= most * 3 || (many && about !== 'unsafe')) return json({ error: 'that is a lot for one day', detail: 'write to novacliptools@gmail.com instead' }, 429);
      const old = Date.now() - 90 * 86400000;
      const made = { id: randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 10), about, text, reply, ...(many ? { many: true } : {}),
                     page: /^[a-z0-9-]{1,40}\.html$/i.test(body.page || '') ? body.page : '', at: Date.now() };
      /* When the box is full the oldest goes, but not one about something unsafe while there is another. */
      await change(env, 'inbox', (l) => {
        const box = [made].concat((l || []).filter((m) => m.at > old && m.id !== made.id));
        while (box.length > 300) { const i = box.findLastIndex((m) => m.about !== 'unsafe'); box.splice(i > 0 ? i : box.length - 1, 1); }
        return box;
      }, (l) => (l || []).some((m) => m.id === made.id));
      await env.DB.put(day, String(n + 1), { expirationTtl: 26 * 3600 });
      const care = screen(text), hurt = care.kind === 'care' ? '' : ncHurt(text);
      return json({ ok: true, care: care.kind === 'care' ? { lang: care.lang, text: CARE_SAYS[care.lang] || CARE_SAYS.en }
        : hurt ? { about: 'hurt', lang: hurt, text: hurtSays(hurt, false) } : null });
    }
    if (path === '/admin/inbox' && request.method === 'POST') {
      if (!(await isOwnerSession(env, body.owner))) {
        if (await rateLimited(env, 'owner:' + who, 500)) return json({ error: 'wait ten minutes' }, 429);
        return json({ error: 'that is not the owner' }, 403);
      }
      if (body.done) await thin(env, 'inbox', (m) => m.id !== body.done);
      const box = (await freshRow(env, 'inbox')) || [];
      const open = ((await freshRow(env, 'mod:queue')) || []).filter((r) => r.state === 'open').length;
      return json({ ok: true, messages: box, reports: open });
    }

    /* ASKING A PERSON TO LOOK AT IT. Once per pause, read by a moderator, who
       can lift it with one button. */
    if (path === '/appeal' && request.method === 'POST') {
      const code = await proves(env, body);
      if (!code) return wrongKey(env, String(body.key || ''));
      const until = await suspendedFor(env, code);
      if (!until) return json({ error: 'nothing to appeal: this account can post' }, 400);
      const asked = await appealOf(env, code, until);
      if (asked) return json({ ok: true, already: true });
      const text = cleanText(body.text, 400);
      if (text.length < 5) return json({ error: 'say in a few words what happened' }, 400);
      await env.DB.put('appeal:' + code, String(until), { expirationTtl: Math.max(60, Math.ceil((until - Date.now()) / 1000)) });
      await modRow(env, { kind: 'appeal', room: 'main', reason: 'Appeal: ' + ((await env.DB.get('suspwhy:' + code)) || ''), text, name: cleanName(body.name), code });
      return json({ ok: true });
    }

    // ---------- suspension status ----------
    if (path === '/me' && request.method === 'POST') {
      const code = await proves(env, body);
      const until = code ? await suspendedFor(env, code) : 0, asked = until ? await appealOf(env, code, until) : '';
      let news = [];
      if (code) {
        const [own, thanks, h] = await Promise.all([env.DB.get('news:' + code, 'json'), env.DB.get('mod:thanks', 'json'), sha256Hex('rep|' + code)]);
        news = (own || []).concat((thanks || []).filter((x) => (x.by || []).includes(h.slice(0, 24))).map((x) => ({ id: 't' + x.id, kind: 'thanks', at: x.at })))
          .filter((x) => Date.now() - x.at < 30 * 86400000).sort((a, b) => b.at - a.at).slice(0, 10);
      }
      return json({ ok: true, suspended: !!until, until,
                    why: until ? (await env.DB.get('suspwhy:' + code)) || '' : '',
                    ...(asked ? { appealed: true, ...(asked === 'no' ? { answer: 'no' } : {}) } : { appealed: false }), news });
    }

    // ---------- comments ----------
    /* POST with the code and key to have your own posts marked `mine`; GET for
       everybody else. Neither says whose any other post is. */
    if (path === '/feed') {
      const room = roomOf(request.method === 'POST' ? body.room : url.searchParams.get('room'));
      const me = request.method === 'POST' ? await proves(env, body) : '';
      if (!knownRoom(room)) return json({ error: 'no such room' }, 404);
      /* A group's posts are for its members, to read as well as to write. */
      if (room.startsWith('g-')) {
        const grp = await env.DB.get('grp:' + room.slice(2), 'json');
        if (!grp) return json({ error: 'no such group' }, 404);
        if (!me || !grp.members.includes(me)) return json({ error: 'join the group first' }, 403);
        if (!(await mayRead(env, room, me))) return adultSays();
      }
      /* Taken out here. It used to be sent to everybody with a list of the ids
         the page should please not show. */
      const [posts, gone] = await Promise.all([env.DB.get('feed:' + room, 'json'), goneFor(env, me)]);
      return json({ ok: true, room, posts: showAll(posts, gone, me) });
    }

    if (path === '/post' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const text = said(body.text);
      if (!text) return json({ error: 'nothing to post' }, 400);
      if (text.length > POST_MAX) return tooLong(POST_MAX, 'post');
      const name = cleanName(body.name), face = cleanFace(body.face), room = roomOf(body.room);
      const channel = cleanChannel(body.channel), tags = cleanTags(body.tags), tagLine = tags.join(' ');
      /* Only what is not the ordinary case is stored: most posts are in the
         lounge with no tags, and the room is one value with a size. */
      const where = { ...(channel !== 'general' ? { channel } : {}), ...(tags.length ? { tags } : {}) };

      /* The order matters. Judged BEFORE storing, so nothing stopped is ever
         readable by anyone, even for a second. The name goes out with every
         message, so it is held to the same rules. */
      const noName = await nameStop(body, name);
      if (noName) return noName;
      /* Before it is judged: what the model holds waits in the queue, and "Post it"
         would put a stranger's message in a group they are not in. */
      if (room.startsWith('g-')) {
        const grp = await env.DB.get('grp:' + room.slice(2), 'json');
        if (!grp || !grp.members.includes(g.code)) return json({ error: 'not in that group' }, 403);
      }
      const no = await judge(env, g.code, text, name, room, face, { row: where, read: tags.length ? text + '\n' + tagLine : text });
      if (no) return no;
      /* The name is printed in front of the words, so a reader has the two as
         one line: "wa 0812" as a name and "3456 7890" as the message. Contact
         details only: "Aku Cantik" saying "foto profil kamu keren" is two
         harmless things, and was a warning for grooming. */
      if (screen(name + ' ' + text).kind === 'contact') return json({ error: 'not_sent', kind: 'contact', why: STOP_SAYS.contact }, 400);
      /* And the tags, which go out with it too. The words are judged on their
         own first, above, because a tag could otherwise be used to talk the
         screen out of something ("lets meet" is stopped; "lets meet deadline"
         is somebody talking about homework). What fails here is answered by
         judge(), so a tag meant to hurt is a warning like any other. */
      if (tags.length) {
        const bad = [tagLine, ...tags].find((t) => !screen(t).ok);
        const stop = bad ? await judge(env, g.code, bad, name, room, face) : await together(env, g.code, text + ' ' + tagLine, text, name, room, face, { row: where });
        if (stop) return stop;
      }
      if (!knownRoom(room)) return json({ error: 'no such room' }, 404);
      /* A group feed is only writable by its members, or a group is just a
         public room with a name on it. */
      if (room.startsWith('g-')) {
        const grp = await env.DB.get('grp:' + room.slice(2), 'json');
        if (!grp) return json({ error: 'no such group' }, 404);
        if (!grp.members.includes(g.code)) return json({ error: 'join the group first' }, 403);
      }
      const made = { id: randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 10), code: g.code, name, face, text, at: Date.now(), ...where }, gone = await goneFor(env, g.code);
      let out = null, tries = 0;
      await change(env, 'feed:' + room, async (posts) => {
        posts = posts || [];
        /* Put back a moment later (see changeRow), but not for an account that was deleted meanwhile. */
        if (tries++ && !(await env.DB.get('code:' + g.code))) return undefined;
        /* Two taps on Post, or a phone sending again because the answer got lost:
           the same words in the same place within a minute are one post. */
        if (posts.some((p) => p.code === g.code && p.text === text && Date.now() - p.at < 60000 && cleanChannel(p.channel) === channel && (p.tags || []).join() === tags.join())) {
          out = json({ ok: true, same: true, posts: showAll(posts, gone, g.code) }); return undefined;
        }
        if (flooding(posts, g.code, text, Date.now())) { out = json({ error: 'not_sent', kind: 'spam', why: /(.)\1{9,}/.test(text) ? STOP_SAYS.wall : STOP_SAYS.spam }, 429); return undefined; }
        const kept = fitFeed([made].concat(posts), made.id);
        out = json({ ok: true, posts: showAll(kept, gone, g.code) });
        return kept;
      }, (posts) => JUST_GONE.has(made.id) || (posts || []).some((p) => p.id === made.id));
      return out;
    }

    /* ---------- replies ----------
       A reply is a message from one child to another under a post, so it goes
       through everything a post does, in the same order and before anything
       is stored: the account gate (13 to 17, not paused, the parent's switch),
       the name, the screen, the model, the flood check. The door at the top of
       handle() knows this route by the same two lists as /post. */
    if (path === '/post/reply' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const text = said(body.text);
      if (!text) return json({ error: 'nothing to post' }, 400);
      if (text.length > REPLY_MAX) return tooLong(REPLY_MAX, 'reply');
      const name = cleanName(body.name), room = roomOf(body.room), id = typeof body.id === 'string' ? body.id : '';
      if (!knownRoom(room)) return json({ error: 'no such room' }, 404);
      if (room.startsWith('g-')) {
        const grp = await env.DB.get('grp:' + room.slice(2), 'json');
        if (!grp) return json({ error: 'no such group' }, 404);
        if (!grp.members.includes(g.code)) return json({ error: 'join the group first' }, 403);
      }
      const full = () => json({ error: 'full', max: REPLIES_MAX,
        why: 'This post already has ' + REPLIES_MAX + ' replies, which is as many as one post can hold. Start a new post to carry on.' }, 409);
      const find = async () => {
        const [posts, gone] = await Promise.all([env.DB.get('feed:' + room, 'json'), goneNow(env)]);
        return { posts, gone, post: POST_ID.test(id) ? seen(posts, gone).find((p) => p.id === id) : null };
      };
      /* Looked at once now, to say "not there" and "full" before anything is
         checked. This copy of the room is NOT the one written back: see below. */
      const early = await find();
      if (!early.post) return json({ error: 'that post is not there any more' }, 404);
      if (threadFull(early.post, early.gone)) return full();
      const noName = await nameStop(body, name);
      if (noName) return noName;
      const answers = { re: id, reText: String(early.post.text || '').slice(0, 200) };
      const no = await judge(env, g.code, text, name, room, '', { row: answers });
      if (no) return no;
      /* A REPLY IS READ WITH WHAT IS ROUND IT. Each one used to be read alone,
         so a phone number went through as three replies, "kamu" / "jelek" /
         "banget" as three more, and half a number in the name with the other
         half in the reply. Somebody else reads them one under the other. So:
         the name with the words, for a number split over the two; this account's
         last few lines in the thread with the new one on the end (and its post on
         the front, if the post is its own); and a reply of a word or two as what
         it is, something said TO the writer ("bodoh" is "kamu bodoh").
         None of these is a warning: the person did not write that sentence.
         On your own post a word or two is about your own work, and is let be. */
      /* The end of what they said before is enough: the pieces of something
         cut up are short and close together, and the screen costs time. */
      if (screen(name + ' ' + text).kind === 'contact') return json({ error: 'not_sent', kind: 'contact', why: STOP_SAYS.contact }, 400);
      const own = early.post.code === g.code, few = text.split(/\s+/).length;
      if (!own && ((few <= 2 && screen('kamu ' + text).kind === 'abuse') || (few === 1 && screen('you are ' + text).kind === 'abuse'))) {
        return json({ error: 'not_sent', kind: 'abuse', why: STOP_SAYS.bare }, 400);
      }
      const before = (own ? [early.post.text] : []).concat(showing(early.post, early.gone).filter((r) => r.code === g.code).slice(-5).map((r) => r.text)).join('\n').slice(-400);
      const cut = before && screen(before).ok ? await together(env, g.code, before + '\n' + text, text, name, room, '', { row: answers }) : null;
      if (cut) return cut;
      /* THE ROOM IS READ AGAIN, NOW, AND THAT COPY IS THE ONE WRITTEN.
         The checks above can take seconds (the model is given four). Writing
         back the copy from before them undid whatever happened meanwhile:
         somebody's new post was lost, a post its writer had deleted came
         back, a moderator's hidden mark was wiped, and an account deleted in
         those seconds had its posts and its code written into the room again
         with nobody left who could remove them. */
      const gone = await goneNow(env), hers = await goneFor(env, g.code), made = { id: newId(), code: g.code, name, text, at: Date.now() };
      let out = null, tries = 0;
      await change(env, 'feed:' + room, async (posts) => {
        if (tries++ && !(await env.DB.get('code:' + g.code))) return undefined;
        const post = seen(posts, gone).find((p) => p.id === id);
        out = !post ? json({ error: 'that post is not there any more' }, 404) : threadFull(post, gone) ? full()
          : flooding(posts, g.code, text, Date.now(), post) ? json({ error: 'not_sent', kind: 'spam', why: /(.)\1{9,}/.test(text) ? STOP_SAYS.wall : STOP_SAYS.spam }, 429) : null;
        if (out) return undefined;
        post.replies = (post.replies || []).concat(made);
        out = json({ ok: true, post: showPost(post, g.code, hers) });
        return fitFeed(posts, id);
      }, (posts) => { const post = (posts || []).find((p) => p.id === id); return !post || JUST_GONE.has(made.id) || (post.replies || []).some((r) => r.id === made.id); });
      return out;
    }

    /* Your own, and nobody else's: not the writer of the post, not another
       replier. A moderator hides; only the writer deletes. */
    if (path === '/post/reply/delete' && request.method === 'POST') {
      const g = await gate(env, body, true);
      if (g.stop) return g.stop;
      const room = roomOf(body.room), id = typeof body.id === 'string' ? body.id : '', rid = typeof body.reply === 'string' ? body.reply : '';
      if (!knownRoom(room)) return json({ error: 'no such room' }, 404);
      let post = null;
      const theirs = (posts) => ((posts || []).find((p) => p.id === id && (p.replies || []).some((r) => r.id === rid && r.code === g.code)) || null);
      await change(env, 'feed:' + room, (posts) => {
        const had = theirs(posts);
        if (!had) return undefined;
        gone1(rid); post = had;
        post.replies = post.replies.filter((r) => r.id !== rid);
        if (!post.replies.length) delete post.replies;
        return posts;
      }, (posts) => !theirs(posts));
      if (!post) return json({ error: 'that reply is not yours to delete, or is not there any more' }, 404);
      /* Your reply is gone either way. The post comes back with the answer
         only if you could read it by asking /feed: not one a moderator has
         hidden, and not a group's after you have left the group. It used to
         come back whatever it was, with everything said under it. */
      const gone = await goneFor(env, g.code);
      if (!seen([post], gone).length || !(await mayRead(env, room, g.code))) return json({ ok: true });
      return json({ ok: true, post: showPost(post, g.code, gone) });
    }

    if (path === '/post/delete' && request.method === 'POST') {
      const g = await gate(env, body, true);
      if (g.stop) return g.stop;
      const room = roomOf(body.room);
      if (!knownRoom(room)) return json({ error: 'no such room' }, 404);
      // you can delete your own; nobody else's
      let left = [];
      const theirs = (p) => p.id === body.id && p.code === g.code;
      await change(env, 'feed:' + room, (posts) => {
        left = (posts || []).filter((p) => !theirs(p));
        if (left.length === (posts || []).length) return undefined;
        gone1(body.id);
        return left;
      }, (posts) => !(posts || []).some(theirs));
      /* THE ANSWER IS THE ROOM, SO IT IS ONLY FOR SOMEBODY WHO MAY READ THE ROOM.
         This route never asked. Anybody signed in, an adult included, named a
         group and any id and was sent every post in it and every reply. Taking
         your own post down is still allowed after you have left a group; being
         sent what the group says is not. */
      if (!(await mayRead(env, room, g.code))) return json({ ok: true });
      return json({ ok: true, posts: showAll(left, await goneFor(env, g.code), g.code) });
    }

    // ---------- friends ----------
    /* Everybody on these lists is named by HANDLE on the way out and on the way
       in. The codes they are filed under stay in the store. */
    if (path === '/friends' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      if (notTeen(await env.DB.get('minor:' + g.code, 'json'))) return adultSays();
      /* A friend is called what they sign with now, where the feed knows it, and not for
         ever what they were called on the day they asked. Read only: nothing is stored. */
      const mates = (await env.DB.get('fr:' + g.code, 'json')) || [], list = await showFriends(env, 'fr:' + g.code, mates);
      if (mates.length) for (const p of seen(await env.DB.get('feed:main', 'json'), await goneNow(env)).sort((a, b) => a.at - b.at)) {
        const i = mates.findIndex((f) => f.code === p.code);
        if (i >= 0 && p.at > (mates[i].at || 0)) { list[i].name = p.name; list[i].face = p.face; }
      }
      return json({ ok: true, handle: showHandle(await handleOf(env, g.code).catch(() => '')),      /* no writes left today: the list is still theirs to see */
        friends: list,
        requests: await showFriends(env, 'frq:' + g.code, (await env.DB.get('frq:' + g.code, 'json')) || []) });
    }

    if (path === '/friends/add' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const h = cleanHandle(body.friend);
      if (!h) {
        return json({ error: 'A friend code starts with NC-. If yours starts with NOVA, ask them to open Community and read you the new one.' }, 400);
      }
      if (await rateLimited(env, 'fadd:' + g.code, 1500)) return json({ error: 'slow down' }, 429);
      const them = await env.DB.get('hnd:' + h);
      if (!them) return json({ error: 'nobody has that friend code' }, 404);
      if (them === g.code) return json({ error: 'that is your own code' }, 400);
      /* The one line a stranger can put in front of a child they chose. */
      const noName = await nameStop(body, cleanName(body.name));
      if (noName) return noName;

      /* A request, not an add. Being added to a stranger's friends list without
         agreeing is how a "friends" feature becomes a way to bother someone. */
      const mine = (await env.DB.get('fr:' + g.code, 'json')) || [];
      if (mine.some(f => f.code === them)) return json({ error: 'already friends' }, 400);
      if (mine.length >= FRIENDS_MAX) return json({ error: 'your friends list is full (' + FRIENDS_MAX + '). Remove somebody first.' }, 409);
      const [myNo, theirNo] = await Promise.all([env.DB.get('no:' + g.code, 'json'), env.DB.get('no:' + them, 'json')]);
      if ((myNo || []).some((x) => x.code === them && x.block)) return json({ error: 'you blocked them. Unblock them first.' }, 409);
      /* You turned them down before, and now you are the one who asks: they may answer. */
      if ((myNo || []).some((x) => x.code === them)) await thin(env, 'no:' + g.code, (x) => x.code !== them);
      /* Somebody too old for this side of NovaClip, barred, or who never said an age
         cannot accept. Not said which: that is theirs. */
      const rec = await env.DB.get('minor:' + them, 'json');
      if (!rec || !rec.age || notTeen(rec)) return json({ error: 'this person cannot be added here' }, 400);
      /* They said no to this account, or blocked it. It is told what everybody is told,
         and nothing arrives: "they blocked you" is a reason to make another account. */
      if ((theirNo || []).some((x) => x.code === g.code)) return json({ ok: true, sent: true });
      const made = { code: g.code, h: await handleOf(env, g.code), name: cleanName(body.name), face: cleanFace(body.face), at: Date.now() };
      let out = null;
      await change(env, 'frq:' + them, (q) => {
        q = q || []; out = null;
        if (q.some((f) => f.code === g.code)) { out = json({ ok: true, already: true }); return undefined; }
        if (q.length >= REQUESTS_MAX) { out = json({ error: 'they have too many requests waiting. Ask them to look at those first.' }, 409); return undefined; }
        return q.concat(made);
      }, (q) => (q || []).some((f) => f.code === g.code));
      return out || json({ ok: true, sent: true });
    }

    if (path === '/friends/accept' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const them = await env.DB.get('hnd:' + cleanHandle(body.friend));
      const q = (await env.DB.get('frq:' + g.code, 'json')) || [];
      const req = them && q.find(f => f.code === them);
      if (!req) return json({ error: 'no request from them' }, 404);
      const noName = await nameStop(body, cleanName(body.name));
      if (noName) return noName;

      const mine = (await env.DB.get('fr:' + g.code, 'json')) || [];
      const theirs = (await env.DB.get('fr:' + them, 'json')) || [];
      /* The 101st used to push the oldest one off, without a word, and only on one side. */
      if (mine.length >= FRIENDS_MAX && !mine.some((f) => f.code === them)) return json({ error: 'your friends list is full (' + FRIENDS_MAX + '). Remove somebody first.' }, 409);
      if (theirs.length >= FRIENDS_MAX && !theirs.some((f) => f.code === g.code)) return json({ error: 'their friends list is full, so they have to remove somebody first' }, 409);
      const add = (key, f) => change(env, key, (l) => (l || []).some((x) => x.code === f.code) ? undefined : (l || []).concat(f), (l) => (l || []).some((x) => x.code === f.code));
      await add('fr:' + g.code, { code: them, h: req.h, name: req.name, face: req.face, at: Date.now() });
      await add('fr:' + them, { code: g.code, h: await handleOf(env, g.code), name: cleanName(body.name), face: cleanFace(body.face), at: Date.now() });
      await thin(env, 'frq:' + g.code, (f) => f.code !== them);
      /* They had asked each other: the answer to one is the answer to both. */
      await thin(env, 'frq:' + them, (f) => f.code !== g.code);
      return json({ ok: true });
    }

    /* BLOCKED: no requests, and none of their posts or replies in what you are sent.
       By friend code, or by a post or a reply of theirs. They are not told. */
    if (path === '/friends/blocked' && request.method === 'POST') {
      const g = await gate(env, body, true);
      if (g.stop) return g.stop;
      return json({ ok: true, blocked: ((await env.DB.get('no:' + g.code, 'json')) || []).filter((x) => x.block).map((x) => ({ id: x.k || (x.h ? showHandle(x.h) : ''), name: x.name || '', at: x.at })) });
    }
    if (path === '/friends/unblock' && request.method === 'POST') {
      const g = await gate(env, body, true);
      if (g.stop) return g.stop;
      const h = cleanHandle(body.friend), k = String(body.friend || '');
      if (!k) return json({ error: 'nobody has that friend code' }, 404);
      await thin(env, 'no:' + g.code, (x) => x.k ? x.k !== k : !h || x.h !== h);
      return json({ ok: true });
    }

    if ((path === '/friends/remove' || path === '/friends/block') && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const block = path === '/friends/block';
      const h = cleanHandle(body.friend);
      let them = h && await env.DB.get('hnd:' + h), as = '';
      if (block && !h && POST_ID.test(String(body.postId || ''))) {
        const room = roomOf(body.room), post = (await mayRead(env, room, g.code)) ? ((await env.DB.get('feed:' + room, 'json')) || []).find((p) => p.id === body.postId) : null;
        const it = post && body.reply ? (post.replies || []).find((r) => r.id === body.reply) : post;
        if (!it) return json({ error: 'that post is not there any more' }, 404);
        them = it.code; as = it.name;
      }
      if (them === g.code) return json({ error: 'that is your own code' }, 400);
      if (h && !them) {
        /* An account that is gone can still be on a list, under the ID it had. */
        const rows = [...((await env.DB.get('fr:' + g.code, 'json')) || []), ...((await env.DB.get('frq:' + g.code, 'json')) || [])];
        them = (rows.find((f) => f.h === h) || {}).code;
      }
      if (!them) return json({ error: 'nobody has that friend code' }, 404);
      /* NO IS AN ANSWER THAT LASTS. Somebody who was ignored or removed could ask again
         at once, as often as they liked, with a name of their own choosing. */
      const was = [...((await env.DB.get('fr:' + g.code, 'json')) || []), ...((await env.DB.get('frq:' + g.code, 'json')) || [])].find((f) => f.code === them);
      if (block || was) {
        const no = { code: them, h: (was && was.h) || h || await handleOf(env, them), name: as || (was && was.name) || '', at: Date.now(), ...(block ? { block: true } : {}),
                     /* blocked from a post: a friend code is not something a post gives away */
                     ...(as && !was ? { k: 'p' + newId() } : {}) };
        const there = (l) => (l || []).some((x) => x.code === them && !!x.block >= block);
        await change(env, 'no:' + g.code, (l) => {
          if (there(l)) return undefined;
          /* A hundred blocked, and a hundred of the others: a "no" never pushes out a block. */
          const all = (l || []).filter((x) => x.code !== them).concat(no);
          return all.filter((x) => !x.block).slice(-100).concat(all.filter((x) => x.block).slice(-100));
        }, there);
      }
      /* Removed from BOTH sides. A one-sided unfriend leaves the other person
         still seeing you on their list, which is worse than not having it.
         Only the lists they were actually on are written. */
      for (const [k, drop] of [['fr:' + g.code, them], ['fr:' + them, g.code], ['frq:' + g.code, them], ['frq:' + them, g.code]]) await thin(env, k, (f) => f.code !== drop);
      return json({ ok: true });
    }

    // ---------- groups ----------
    if (path === '/groups' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      if (notTeen(await env.DB.get('minor:' + g.code, 'json'))) return adultSays();
      const ids = (await env.DB.get('mygrp:' + g.code, 'json')) || [];
      const out = [];
      for (const id of ids) {
        const grp = await env.DB.get('grp:' + id, 'json');
        if (grp && grp.members.includes(g.code)) out.push({ id, code: grp.code || id, name: groupName(id, grp), members: grp.members.length, owner: grp.owner === g.code });
      }
      return json({ ok: true, groups: out });
    }

    if (path === '/groups/create' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const name = cleanName(body.groupName);
      if (!name) return json({ error: 'give it a name' }, 400);
      if (!screen(name).ok) return json({ error: 'not_sent', kind: 'name', why: 'That name cannot be used for a group. Pick another.' }, 400);
      /* "Joined NovaClip Official" is what the next person would read. */
      const staff = staffName(name);
      if (staff && !(await isMod(body))) return json({ error: 'not_sent', kind: 'name', why: 'That name looks like it belongs to NovaClip or a moderator. Pick another one for the group.' }, 400);
      if (await rateLimited(env, 'grp:' + g.code, 5000)) return json({ error: 'slow down a moment' }, 429);
      /* The list keeps thirty, and a thirty-first pushed the oldest off it: that
         group went on existing with nobody able to see it. */
      const mine = await liveGroups(env, (await env.DB.get('mygrp:' + g.code, 'json')) || []);
      if (mine.length >= 30) return json({ error: 'you are in 30 groups, which is the most. Leave one first.' }, 400);
      let made = 0;
      for (const x of mine) { const o = await env.DB.get('grp:' + x, 'json'); if (o && o.owner === g.code) made++; }
      if (made >= 10) return json({ error: 'you have made 10 groups, which is the most. Leave one of yours first.' }, 400);
      const id = randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 8);
      const as = cleanName(body.name);
      await env.DB.put('grp:' + id, JSON.stringify({ name, ...(staff ? { staff } : {}), owner: g.code, members: [g.code], ...(await nameStop(body, as) ? {} : { names: { [g.code]: as } }), at: Date.now() }));
      mine.push(id);
      await env.DB.put('mygrp:' + g.code, JSON.stringify(mine));
      return json({ ok: true, id, name });
    }

    if (path === '/groups/join' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const { id, grp } = await groupByCode(env, body.group);
      if (!grp) return json({ error: 'no group with that code' }, 404);
      if (grp.out && !grp.members.includes(g.code) && grp.out.includes(await memberMark(env, id, g.code)))
        return json({ error: 'you were taken out of that group, so its code does not work for you' }, 403);
      if (grp.members.length >= 40 && !grp.members.includes(g.code)) return json({ error: 'that group is full' }, 400);
      let mine = (await env.DB.get('mygrp:' + g.code, 'json')) || [];
      if (mine.length >= 30) mine = await liveGroups(env, mine);
      if (!mine.includes(id) && mine.length >= 30) return json({ error: 'you are in 30 groups, which is the most. Leave one first.' }, 400);
      if (!grp.members.includes(g.code)) {
        /* So that the others can see who came in. A name that may not be shown is
           left out, and does not keep anybody from joining. */
        const as = cleanName(body.name), shows = !(await nameStop(body, as));
        let full = false;
        await change(env, 'grp:' + id, (x) => {
          full = !x || x.members.length >= 40;
          return full || x.members.includes(g.code) ? undefined : { ...x, members: x.members.concat(g.code), ...(shows ? { names: { ...x.names, [g.code]: as } } : {}) };
        }, (x) => !x || x.members.includes(g.code));
        if (full) return json({ error: 'that group is full' }, 400);
      }
      if (!mine.includes(id)) { mine.push(id); await env.DB.put('mygrp:' + g.code, JSON.stringify(mine)); }
      return json({ ok: true, id, code: grp.code || id, name: groupName(id, grp) });
    }

    /* WHO IS READING ALONG. Every member may see the names; only the maker is sent
       the marks, which are what /groups/remove is asked with. Somebody is called what
       they last signed with in this group, or what they were called when they joined. */
    if (path === '/groups/members' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = groupId(body.group), grp = await env.DB.get('grp:' + id, 'json');
      if (!grp || !grp.members.includes(g.code)) return json({ error: 'join the group first' }, 403);
      const names = { ...grp.names }, mine = grp.owner === g.code, last = {};
      const wrote = (m) => { if (m && m.code && m.at > (last[m.code] || 0)) { last[m.code] = m.at; names[m.code] = m.name; } };
      for (const p of seen(await env.DB.get('feed:g-' + id, 'json'), await goneNow(env))) { wrote(p); (p.replies || []).forEach((r) => r && !r.hidden && wrote(r)); }
      const members = [];
      for (const m of grp.members) members.push({ name: names[m] || '', ...(m === g.code ? { you: true } : {}), ...(m === grp.owner ? { owner: true } : {}), ...(mine ? { id: await memberMark(env, id, m) } : {}) });
      return json({ ok: true, name: groupName(id, grp), code: grp.code || id, members });
    }

    /* A CODE GOES ROUND. The maker could see a number and do nothing about it: not
       who was in, not take somebody out, not stop the code. */
    if ((path === '/groups/remove' || path === '/groups/code') && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = groupId(body.group), grp = await env.DB.get('grp:' + id, 'json');
      if (!grp || grp.owner !== g.code) return json({ error: 'only the person who made the group can do that' }, 403);
      if (path === '/groups/code') {
        if (await rateLimited(env, 'grp:' + g.code, 5000)) return json({ error: 'slow down a moment' }, 429);
        const old = grp.code; let fresh;
        do { fresh = randomFrom('abcdefghijkmnpqrstuvwxyz23456789', 8); } while (await env.DB.get('grp:' + fresh));
        await env.DB.put('gcode:' + fresh, id);
        await change(env, 'grp:' + id, (x) => x ? { ...x, code: fresh } : undefined, (x) => !x || x.code === fresh);
        if (old) await env.DB.delete('gcode:' + old);
        return json({ ok: true, id, code: fresh });
      }
      let them = '';
      for (const m of grp.members) if ((await memberMark(env, id, m)) === body.member) them = m;
      if (!them) return json({ error: 'they are not in that group any more' }, 404);
      if (them === g.code) return json({ error: 'that is you: use Leave' }, 400);
      await change(env, 'grp:' + id, (x) => {
        if (!x || !x.members.includes(them)) return undefined;
        const names = { ...x.names }; delete names[them];
        return { ...x, members: x.members.filter((m) => m !== them), names, out: (x.out || []).concat(String(body.member)).slice(-200) };
      }, (x) => !x || !x.members.includes(them));
      await rememberRoom(env, id, them);
      const had = (await env.DB.get('mygrp:' + them, 'json')) || [];
      if (had.includes(id)) await env.DB.put('mygrp:' + them, JSON.stringify(had.filter((x) => x !== id)));
      return json({ ok: true });
    }

    /* The whole group with everything in it: its maker, or a moderator, whose
       doing goes in the log. The other members' own lists are not written: a
       group that is not there is left out of them when they are read. */
    if (path === '/groups/delete' && request.method === 'POST') {
      const me = await proves(env, body), id = groupId(body.group), grp = await env.DB.get('grp:' + id, 'json');
      const mod = grp && me && grp.owner === me ? '' : await isMod(body);
      if (!mod && !(grp && me && grp.owner === me)) return json({ error: 'only the person who made the group can do that' }, 403);
      if (!grp) return json({ error: 'that group is not there any more' }, 404);
      await closeGroup(env, id, grp);
      if (mod) {
        const log = (await env.DB.get('mod:log', 'json')) || [];
        log.unshift({ act: 'close group', postId: null, by: mod, at: Date.now(), reason: String(body.reason || '').slice(0, 80) });
        await env.DB.put('mod:log', JSON.stringify(log.slice(0, 200)));
      }
      return json({ ok: true });
    }

    if (path === '/groups/leave' && request.method === 'POST') {
      const g = await gate(env, body);
      if (g.stop) return g.stop;
      const id = groupId(body.group);
      const grp = await env.DB.get('grp:' + id, 'json'), had = (await env.DB.get('mygrp:' + g.code, 'json')) || [];
      if (!had.includes(id) && !(grp && grp.members.includes(g.code))) return json({ ok: true });      /* not in it: nothing to write */
      if (grp && await outOfGroup(env, id, g.code)) {
        await rememberRoom(env, id, g.code);
        if (body.mine === true) await takeWordsOut(env, id, g.code);
      }
      await env.DB.put('mygrp:' + g.code, JSON.stringify(had.filter(x => x !== id)));
      return json({ ok: true });
    }

    return json({ error: 'not found', endpoints: ['/account', '/account/resolve', '/account/recovery', '/account/handle', '/save', '/board',
      '/me', '/feed', '/post', '/post/delete', '/post/reply', '/post/reply/delete', '/friends', '/friends/add', '/friends/accept', '/friends/block', '/friends/unblock', '/friends/blocked',
      '/friends/remove', '/groups', '/groups/create', '/groups/join', '/groups/leave', '/groups/members', '/groups/remove', '/groups/code', '/groups/delete'] }, 404);
  }
};

/* ===========================================================================
   THE FREE TRIAL: FOUR WEEKS, ONCE PER ACCOUNT
   ===========================================================================
   Counted here from the first time the account is asked about, so a page that
   is edited or a browser that is cleared does not start it again. The start
   and the end are written once.

   It used to be two weeks, given four times over by the page itself, while
   every sentence on the site said two weeks. Somebody who was on one of those
   when the rule changed finishes the round they are in, and that is the end
   of it: nobody loses a day they had already been promised. */
const TRIAL_DAYS = 28;
const TRIAL_RULE_FROM = Date.UTC(2026, 11, 24);
const TRIAL_OLD_ROUND = 14 * 86400000;

async function trialOf(env, code, key, hint) {
  const raw = await env.DB.get('aitrial:' + code);
  let row = null;
  try { row = JSON.parse(raw || 'null'); } catch (e) {}
  if (row && row.until) return row;
  const now = Date.now(), first = typeof row === 'number' ? row : 0;

  /* The old record: what this account last saved, or what this browser holds.
     Believing it cannot be worth anything to anybody, because the most it can
     give is the rest of a two-week round, which is less than a new trial. */
  let old = null;
  const saved = await env.DB.get('save:' + key, 'json');
  try { old = JSON.parse((saved && saved.data && saved.data.nc_trial) || 'null'); } catch (e) {}
  if (!old && hint && typeof hint === 'object') old = hint;
  const began = old ? Date.parse(old.started) || 0 : 0;

  let start = first || now, until;
  if (began && began < TRIAL_RULE_FROM) {
    start = began;
    until = old.ended ? now : Math.min(Date.parse(old.until) || now, TRIAL_RULE_FROM + TRIAL_OLD_ROUND);
  } else if (first && first < TRIAL_RULE_FROM) {
    until = first + TRIAL_OLD_ROUND * Math.min(4, Math.max(1, Math.ceil((TRIAL_RULE_FROM - first) / TRIAL_OLD_ROUND)));
  } else {
    until = start + TRIAL_DAYS * 86400000;
  }
  row = { start, until };
  /* Written when it can be. The answer is the same next time: it is worked out
     from what is there, and a trial that starts tomorrow instead harms nobody. */
  try { await env.DB.put('aitrial:' + code, JSON.stringify(row)); } catch (e) {}
  return row;
}

/* What the page is told. An expired plan is left out here, so no copy of the
   page has to know how to read an end date to be right. */
async function showPro(env, code) {
  const pro = await env.DB.get('pro:' + code, 'json');
  if (!pro) return null;
  /* `renews`: a card is charged for it again by itself. Everything else that is
     held ends on its day, or never. */
  const plans = livePlans(pro);
  return { plans, until: pro.until || {}, updated: pro.updated, renews: SUB_PLANS.filter((p) => plans.includes(p) && renewing(pro, p) === p) };
}

/* The plans an account holds right now: a plan paid in advance for a period
   (pro.until[plan], a time in ms) drops out once that time has passed. Plans
   with no end date are kept, which is every plan bought by card. */
/* WHO IS PAYING FOR THIS PLAN: pro.by[plan] = { payment: until }, 0 for no end.
   One payment ending (until null) takes the plan away only when nobody else is
   paying for it. A record from before that gets its one payer, or '?' when
   nobody wrote it down. pro.until and pro.src are worked out from it. */
function payer(pro, plan, main, until) {
  pro.until = pro.until || {}; pro.src = pro.src || {}; pro.by = pro.by || {};
  const by = pro.by[plan] || (pro.plans.includes(plan) ? { [pro.src[plan] || '?']: pro.until[plan] || 0 } : {});
  if (until === null) { if (main in by) delete by[main]; else if (Object.keys(by).join() === '?') delete by['?']; }
  else {
    by[main] = until;
    /* A subscription from before end dates existed: this is it, renewing. */
    if (until && by['?'] === 0) delete by['?'];
  }
  const who = Object.keys(by).filter((k) => !by[k] || by[k] > Date.now() || k === main);
  pro.plans = pro.plans.filter((x) => x !== plan);
  delete pro.until[plan]; delete pro.src[plan]; delete pro.by[plan];
  if (!who.length) return;
  pro.plans.push(plan); pro.by[plan] = {};
  for (const k of who) pro.by[plan][k] = by[k];
  const best = who.sort((x, y) => (by[y] || Infinity) - (by[x] || Infinity))[0];
  if (by[best]) pro.until[plan] = by[best];
  if (best !== '?') pro.src[plan] = best;
}
/* Every certificate an account has: the record keeps the newest on top and the
   whole list under `all`. One from before that knows only the newest. */
function certsOf(c) { return c && Array.isArray(c.all) ? c.all : c && c.serial ? [{ serial: c.serial, tier: c.tier, iso: c.iso, name: c.name }] : []; }
const SUB_PLANS = ['family', 'tools', 'bundle'], COURSES = ['basic', 'advanced', 'master'];
/* What makes buying this plan pay twice, or ''. A course is bought once. A
   subscription counts from its first payment until Stripe says it has ended, and
   not when it is cancelled. The bundle is the other two together, so either way
   round one of them is in the other. */
function renewing(pro, plan) {
  if (!pro) return '';
  if (COURSES.includes(plan)) return livePlans(pro).includes(plan) ? plan : '';
  if (!SUB_PLANS.includes(plan)) return '';
  const old = Date.now() - 400 * 86400000, on = (who) => !(pro.stops || []).includes(who);
  for (const p of plan === 'bundle' ? ['bundle', 'tools', 'family'] : [plan, 'bundle']) {
    for (const [who, x] of Object.entries(pro.open || {})) if (on(who) && x.at > old && x.plans.includes(p)) return p;
    for (const [who, until] of Object.entries((pro.by || {})[p] || {})) if (/^sub_/.test(who) && on(who) && until > old) return p;
  }
  return '';
}
/* Until when this plan is paid for without a card that renews, when that is more than
   three days away. */
function prepaidTo(pro, plan) {
  if (!pro || !SUB_PLANS.includes(plan)) return 0;
  const till = Math.max(0, ...[plan, 'bundle'].flatMap((p) => Object.values((pro.by || {})[p] || {}).concat((pro.until || {})[p] || 0)));
  return till > Date.now() + 3 * 86400000 ? till : 0;
}
function livePlans(pro) {
  const plans = (pro && Array.isArray(pro.plans)) ? pro.plans : [];
  const until = (pro && pro.until) || {};
  const now = Date.now();
  return plans.filter((p) => !until[p] || until[p] > now);
}
