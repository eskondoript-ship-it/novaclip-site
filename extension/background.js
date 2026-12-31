/* NovaClip Family Shield — service worker
   ============================================================================
   Two jobs, both small:

     1. Keep the blocked-attempt log the dashboard shows a parent.
     2. Accept settings from the Family Dashboard page when it pairs.

   No network calls. Settings live in chrome.storage.local and never leave the
   device, because a filter that ships a child's browsing to a server is a
   worse privacy problem than the one it solves.
   ---------------------------------------------------------------------------- */
const LOG_KEY = 'nc_family_log';
const LOG_MAX = 300;

/* One at a time. A feed hides twenty things at once, and twenty readers of the
   same log each wrote back a log with one new line in it. */
let logTurn = Promise.resolve();
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'ncfs-blocked') return;
  logTurn = logTurn.then(async () => {
    const v = await chrome.storage.local.get([LOG_KEY]);
    const log = Array.isArray(v[LOG_KEY]) ? v[LOG_KEY] : [];
    const item = msg.item || {};

    /* One entry per category per hour per platform. Without this an infinite
       feed writes hundreds of identical rows and the log stops being
       readable — which is the only thing it is for. */
    const bucket = Math.floor((item.at || Date.now()) / 3600000);
    const key = [item.platform, item.category, item.where, bucket].join('|');
    const existing = log.find(e => e.key === key);
    if (existing) {
      existing.count++;
      existing.last = item.at;
    } else {
      log.unshift({ key, platform: item.platform, category: item.category,
        label: item.label, where: item.where, first: item.at, last: item.at, count: 1 });
    }
    await chrome.storage.local.set({ [LOG_KEY]: log.slice(0, LOG_MAX) });
  }).catch(() => {});
  return false;
});

/* ---------------------------------------------------------------------------
   WHO MAY CHANGE THE RULES
   ---------------------------------------------------------------------------
   This used to accept { enabled: false } from any page on novaclip.org, with no
   PIN. The person the shield is for can open the console on novaclip.org, so
   one line switched it off.

   Now every change carries the parent's PIN, and it is checked HERE:

     - the PIN is chosen on the shield's own page (options.html), which no
       website can reach, and kept as PBKDF2 output with a random salt in this
       extension's storage, which no website can read. It is not the hash the
       dashboard keeps in the page's storage: that one the child can read, and
       five digits fall to a loop in a second.
     - five wrong PINs and nothing is accepted for a minute, then two, four,
       eight and at most fifteen. That is some hundred guesses a day out of a
       hundred thousand. It used to grow to sixteen hours, which let a child
       shut the parent out for a day by guessing on purpose.
     - the site and the shield's own page are counted apart, so a script on
       the one does not close the other to a parent standing at the computer.
     - with no PIN chosen yet, nothing is accepted at all.

   It cannot stop somebody removing the extension from the browser, or writing
   into its storage from the shield's own page. No extension can; that takes a
   managed child account, and shield.html and options.html say so. The second one
   is noticed: see THE SEAL.
   --------------------------------------------------------------------------- */
const VERSION = chrome.runtime.getManifest().version;
const ORIGIN = 'https://novaclip.org';
const PIN_ROUNDS = 210000;
const PROFILES = ['young', 'tween', 'teen'];

const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PIN_ROUNDS }, k, 256));
}
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
/* One at a time, or fifty guesses sent together would all read "no wrong tries
   yet". */
let turn = Promise.resolve();
function checkPin(pin, door) {
  const run = turn.then(async () => {
    const v = await chrome.storage.local.get(['nc_shield_pin', 'nc_shield_tries']);
    const all = v.nc_shield_tries && v.nc_shield_tries.site ? v.nc_shield_tries : { site: { n: 0, until: 0 }, own: { n: 0, until: 0 } };
    const rec = v.nc_shield_pin, t = all[door];
    /* A quiet day and the count starts again. */
    if (t.n && t.last && Date.now() - t.last > 86400000) { t.n = 0; t.until = 0; }
    /* A wait is a date on this computer's clock, and that clock can be wrong: set a
       year ahead for a moment, it shut the parent out for a year. No wait is
       longer than fifteen minutes and none starts in the future. The count stays. */
    if (t.until - Date.now() > 900000 || t.last > Date.now()) { t.until = 0; t.last = Math.min(t.last || 0, Date.now()); }
    if (!rec) return { ok: false, error: 'no_pin' };
    if (t.until > Date.now()) return { ok: false, error: 'locked', minutes: Math.ceil((t.until - Date.now()) / 60000) };
    if (/^\d{5,12}$/.test(String(pin || '')) && same(rec.hash, await pinHash(pin, rec.salt))) {
      if (t.n) { all[door] = { n: 0, until: 0 }; await chrome.storage.local.set({ nc_shield_tries: all }); }
      return { ok: true };
    }
    const n = t.n + 1, lock = n >= 5 ? Math.min(15, Math.pow(2, n - 5)) * 60000 : 0;
    all[door] = { n, until: lock ? Date.now() + lock : 0, last: Date.now() };
    await chrome.storage.local.set({ nc_shield_tries: all });
    return lock ? { ok: false, error: 'locked', minutes: lock / 60000 } : { ok: false, error: 'wrong_pin', left: 5 - n };
  });
  turn = run.catch(() => {});
  return run;
}

/* THE SEAL. The PIN stands in front of the dashboard's door and not in front of
   the store itself: somebody at this computer can open the shield's own page and
   write other rules straight into it. That cannot be prevented here, so it is
   noticed. Every save leaves two marks beside the rules: a plain sum, which any
   ordinary edit breaks, and one made with the parent's PIN, which nobody can make
   again without it. The sum is looked at whenever the dashboard asks; the other
   one whenever the right PIN is there. */
const enc = (s) => new TextEncoder().encode(s);
/* chrome.storage gives an object back with its names in another order. */
const flat = (v) => Array.isArray(v) ? '[' + v.map(flat) + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + flat(v[k])) + '}' : JSON.stringify(v === undefined ? null : v);
const sum = async (s) => hex(await crypto.subtle.digest('SHA-256', enc(flat(s))));
async function sealOf(settings, pin, rec) {
  const seal = { sum: await sum(settings) };
  if (pin && rec) { seal.pinAt = rec.at || 0; seal.mac = await pinHash(pin, rec.salt + ':seal:' + seal.sum); }
  return seal;
}
/* Were the rules changed by anything but the dashboard? */
async function touched(pin) {
  const v = await chrome.storage.local.get(['nc_family_settings', 'nc_shield_pin', 'nc_shield_seal', 'nc_shield_sealed']);
  const s = v.nc_family_settings, seal = v.nc_shield_seal, rec = v.nc_shield_pin;
  if (!seal) return !!v.nc_shield_sealed;
  if (seal.sum !== await sum(s)) return true;
  if (!seal.mac) return false;
  if (!rec || seal.pinAt !== (rec.at || 0)) return true;
  return pin ? !same(seal.mac, await pinHash(pin, rec.salt + ':seal:' + seal.sum)) : false;
}

/* Only the fields the filter knows, in the shapes it knows. */
function cleanSettings(s) {
  s = s && typeof s === 'object' ? s : {};
  const words = (a) => (Array.isArray(a) ? a : []).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 300);
  const platforms = {};
  ['youtube', 'tiktok', 'instagram', 'twitch'].forEach((p) => { platforms[p] = !(s.platforms && s.platforms[p] === false); });
  return { enabled: s.enabled !== false, profile: PROFILES.includes(s.profile) ? s.profile : 'tween',
    strictness: String(s.strictness || 'normal').slice(0, 20), categories: words(s.categories), allow: words(s.allow),
    block: words(s.block), platforms,
    /* A new field has to be added here too. Without this line every save
       switched the search check off: missing looked like "no". */
    safeSearch: s.safeSearch !== false, hideComments: s.hideComments === true,
    /* what the cover speaks */
    lang: s.lang === 'id' ? 'id' : 'en' };
}

chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  if ((sender.origin || '') !== ORIGIN) { reply({ ok: false, error: 'origin not allowed' }); return; }
  /* How it stands, for the pages that tell a parent. No PIN: none of it is a
     secret from somebody sitting at this browser, who can open this page. */
  if (msg && msg.type === 'ncfs-status') {
    chrome.storage.local.get(['nc_family_settings', 'nc_shield_pin']).then(async (v) => {
      const s = v.nc_family_settings;
      /* The rules go along, so that the dashboard shows the ones in force and
         not its own copy of them. */
      reply({ ok: true, version: VERSION, hasPin: !!v.nc_shield_pin, fromParent: !!s, enabled: !s || s.enabled !== false, platforms: (s && s.platforms) || null,
        settings: s ? cleanSettings(s) : null, touched: await touched() });
    }).catch(() => reply({ ok: false, error: 'failed' }));
    return true;
  }
  if (!msg || msg.type !== 'ncfs-settings') { reply({ ok: false, error: 'unknown message' }); return; }
  checkPin(msg.pin, 'site').then(async (r) => {
    let changed = false;
    if (r.ok) {
      changed = await touched(msg.pin);
      const s = cleanSettings(msg.settings), rec = (await chrome.storage.local.get(['nc_shield_pin'])).nc_shield_pin;
      await chrome.storage.local.set({ nc_family_settings: s, nc_shield_seal: await sealOf(s, msg.pin, rec), nc_shield_sealed: true });
    }
    reply({ ...r, version: VERSION, touched: changed });
  }).catch(() => reply({ ok: false, error: 'failed' }));
  return true;
});

/* From the shield's own page only: choosing the PIN, or changing it with the
   old one. */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'ncfs-set-pin') return;
  if (sender.id !== chrome.runtime.id || !String(sender.url || '').startsWith(chrome.runtime.getURL('options.html'))) return;
  (async () => {
    if (!/^\d{5,12}$/.test(String(msg.pin || ''))) return { ok: false, error: 'shape' };
    const v = await chrome.storage.local.get(['nc_shield_pin']);
    if (v.nc_shield_pin) { const r = await checkPin(msg.old, 'own'); if (!r.ok) return r; }
    /* With the old PIN and rules nobody touched, the seal moves to the new one.
       Otherwise it stays broken, and the dashboard says so. */
    const whole = v.nc_shield_pin && !(await touched(msg.old)), s = (await chrome.storage.local.get(['nc_family_settings'])).nc_family_settings;
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const rec = { salt, hash: await pinHash(msg.pin, salt), at: Date.now() };
    if (whole && s) await chrome.storage.local.set({ nc_shield_seal: await sealOf(s, msg.pin, rec), nc_shield_sealed: true });
    await chrome.storage.local.set({ nc_shield_pin: rec, nc_shield_tries: { site: { n: 0, until: 0 }, own: { n: 0, until: 0 } } });
    return { ok: true };
  })().then(reply, () => reply({ ok: false, error: 'failed' }));
  return true;
});

/* From the shield's own page: whether the rules were changed around the PIN. */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== 'ncfs-touched') return;
  touched().then(reply, () => reply(false));
  return true;
});

/* TABS THAT ARE ALREADY OPEN. Chrome puts these scripts only into pages opened
   after the install or the update, so an open YouTube tab was not filtered, and
   the install page a parent had left open never heard that it had worked. */
async function openTabs() {
  for (const c of chrome.runtime.getManifest().content_scripts) {
    const tabs = await chrome.tabs.query({ url: c.matches }).catch(() => []);
    /* All at once and without waiting for a page to finish: one slow tab kept
       every tab after it unprotected. */
    for (const t of tabs) {
      const target = { tabId: t.id };
      if (c.css) chrome.scripting.insertCSS({ target, files: c.css }).catch(() => {});
      chrome.scripting.executeScript({ target, files: c.js, injectImmediately: true }).catch(() => {});   /* a tab asleep */
    }
  }
}

/* No PIN means nobody can change the rules, so ask for one straight away:
   on a new install, and once after the update that brought this in. */
chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'chrome_update') return;
  openTabs();
  chrome.storage.local.get(['nc_shield_pin', 'nc_family_settings', 'nc_shield_seal', 'nc_shield_sealed']).then(async (v) => {
    /* Rules from before there was a seal get the plain one, once. */
    if (v.nc_family_settings && !v.nc_shield_seal && !v.nc_shield_sealed) await chrome.storage.local.set({ nc_shield_seal: await sealOf(v.nc_family_settings), nc_shield_sealed: true });
    if (!v.nc_shield_pin) chrome.runtime.openOptionsPage();
  });
});
