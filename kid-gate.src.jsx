/* ============================================================================
   kid-gate.src.jsx — the source of kid-gate.js. This file is NOT loaded by the
   site; kid-gate.js is what ships, and it is this file built into one script.
   ============================================================================
   WHAT IT IS. k-ID's age check (their product is called Kai). Their kit is
   React-only and NovaClip is plain pages with no build step, so this wraps
   their all-in-one <KidAgeGate> widget in a few lines and is bundled, with
   React inside it, into a single file a plain <script> tag can load.

   HOW TO REBUILD IT, after changing anything here:

     mkdir kidbuild && cd kidbuild && npm init -y
     npm install @k-id/core-react react react-dom esbuild
     NODE_PATH=$PWD/node_modules npx esbuild ../kid-gate.src.jsx --bundle \
       --minify --format=iife --target=es2019 --jsx=automatic \
       --loader:.jsx=jsx '--define:process.env.NODE_ENV="production"' \
       --outfile=../kid-gate.js

   (NODE_PATH is what lets the build find the packages from a file that sits
   outside the build folder. Delete kidbuild afterwards; it is not part of
   the site.)

   THE KEY BELOW IS A PUBLISHABLE KEY. k-ID's own documentation says it is
   "safe to ship in the browser"; it only works from the web addresses listed
   against it in the Kai dashboard. The SECRET key is a different thing and
   must never be in this file or any other file in this repo — it belongs on
   the Cloudflare Worker.

   IT IS A TEST KEY (kgp_test_), talking to k-ID's test service. Nothing here
   is a real age check until the live key replaces it, which is why nova.js
   only loads this file when it has been switched on by hand (?kid=1).

   THE SERVER STEP. k-ID hands the page a one-time "claim token" and expects
   the site's server to confirm it using the secret key. This file passes the
   token to window.ncKidClaim (nova.js), which posts it to the server
   (leaderboard-worker.js, /kid/claim). Until the secret key is set on that
   worker the server answers "not switched on" and the result below is the
   browser's word for it.
   ============================================================================ */
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  KidCoreProvider, KidSessionProvider,
  KidAgeGate, KidAgeGatePass, KidAgeGatePending, KidAgeGateFail,
  KidAgeGateProhibited, KidAgeGateError,
  KidSettingsProvider, KidSettings,
  useKidAgeGate, useKidSession
} from '@k-id/core-react';
import { getKidLocalization } from '@k-id/core-react/localizations';

const CONFIG = {
  publishableKey: 'kgp_test_mdwjkwg5ppaaafhsquqnweifkqswmxfuq7onfn355g6enbbzic4565gqdkeqfti',
  baseUrl: 'https://kai-api.test.k-id.com/fapi/v1',
  /* What NovaClip really has, one entry each, from the kit's PERMISSIONS.md.
     Each was checked against the code before it went on this list:
       leaderboard-and-rankings      the game boards (/board, /scores)
       custom-username               accounts have a username others can see
       public-profile                the Academy creator profile: name, tagline, bio
       join-groups                   Community groups (/groups)
       send-accept-friend-requests   friends (/friends/add, /friends/accept)
       text-chat-public              Community room posts, text only (/post, /feed)
       share-to-social-media         the share sheet and cross-posting
       in-game-purchases             Pro and coin packs, through Stripe
       camera-access                 Record yourself, voiceover
       mods                          Academy lessons that people publish and open
       ai-chat                       the AI tutor and Ask Nova
       ai-media-upload               pictures, sound and frames sent to the AI tools
     Deliberately NOT here because NovaClip does not do them: private messages,
     voice or video chat, ads, push notifications, location, AI-made pictures. */
  declare: {
    permissions: [
      { name: 'leaderboard-and-rankings' }, { name: 'custom-username' },
      { name: 'public-profile' }, { name: 'join-groups' },
      { name: 'send-accept-friend-requests' }, { name: 'text-chat-public' },
      { name: 'share-to-social-media' }, { name: 'in-game-purchases' },
      { name: 'camera-access' }, { name: 'mods' },
      { name: 'ai-chat' }, { name: 'ai-media-upload' }
    ],
    privacyPolicyUrl: 'https://novaclip.org/privacy.html',
    termsOfServiceUrl: 'https://novaclip.org/terms.html',
    iconUrl: 'https://novaclip.org/icons/icon-512.png',
    /* The contact address the site already prints on its own pages. */
    supportEmail: 'novacliptools@gmail.com'
  }
};

const LOOK = {
  variables: {
    colorPrimary: '#00F0FF', colorOnPrimary: '#04121a',
    colorText: '#EAF2FF', colorTextMuted: 'rgba(234,242,255,.68)',
    colorSurface: '#0c0e18', colorSurfaceMuted: 'rgba(255,255,255,.05)',
    colorBorder: 'rgba(255,255,255,.16)', colorDanger: '#ff6b81',
    fontFamily: 'inherit', radius: '14px'
  }
};

/* Storage that cannot throw. */
const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const set = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch (e) {} };

const state = (window.NC_KID = window.NC_KID || { status: 'idle', permissions: null });
try { state.permissions = JSON.parse(get('nc_kid_perms') || 'null'); } catch (e) { state.permissions = null; }
state.parent = get('nc_kid_parent') === '1';

/* THE PERMISSIONS ONLY BITE ONCE A PARENT IS CONNECTED.
   k-ID answers "off" for a feature that needs a grown-up's yes, whether or
   not there is a grown-up to give it. So a fourteen-year-old who had only
   just arrived met a site with most of it shut and nobody who could open it.
   A permission is a parent's decision; until there is a parent it is nobody's
   decision, and nothing is locked.

   "Connected" is either of two things: k-ID says a grown-up is linked to this
   session (they were emailed and can approve), or the site's own parental
   control has rules set for this account (nova.js keeps those in nc_rules).
   The Permissions button is there either way — it is how a parent gets
   connected in the first place. */
function parentConnected() {
  if (state.parent) return true;
  try { return !!JSON.parse(get('nc_rules') || 'null'); } catch (e) { return false; }
}
state.parentConnected = parentConnected;

function announce(status, extra) {
  state.status = status;
  try { window.dispatchEvent(new CustomEvent('nc-kid', { detail: Object.assign({ status: status }, extra || {}) })); } catch (e) {}
  applyPermissions();
}

/* Anything on a page marked data-kid-permission="ai-chat" is hidden while that
   permission is off. Unknown (the check has never run) counts as on, so a page
   never loses a feature because this file failed to load. */
function can(name) {
  const p = state.permissions;
  if (!parentConnected()) return true;
  return !p || !(name in p) || !!p[name];
}
/* The site's own parental control answers a moment after the page opens
   (nova.js asks the account), so the locks are looked at again when it does. */
try { window.addEventListener('nc-kid-parent', () => applyPermissions()); } catch (e) {}
function applyPermissions() {
  try {
    document.querySelectorAll('[data-kid-permission]').forEach((el) => {
      const ok = can(el.getAttribute('data-kid-permission'));
      if (!ok) { el.setAttribute('data-kid-off', '1'); el.style.setProperty('display', 'none', 'important'); }
      else if (el.getAttribute('data-kid-off')) { el.removeAttribute('data-kid-off'); el.style.removeProperty('display'); }
    });
  } catch (e) {}
  applyLocks();
  if (document.body) applyWall();
}
window.ncKidCan = can;

/* ---- A PERMISSION THAT IS OFF HAS TO MEAN SOMETHING -------------------------
   The first real run let a 14-year-old in with most of the list reading "Ask",
   and then every one of those features simply worked, because nothing on the
   site was reading the list. This is the part that reads it.

   A locked thing is not hidden. Hidden is confusing ("where did the AI go?")
   and gives nobody a way to ask. It stays where it is, dimmed, and pressing it
   opens the Permissions sheet, which is where asking a parent happens.

   Each rule names the ways in to a feature (the links and buttons) and the
   pages that ARE the feature, so typing the address does not walk round it.
   Only features with one clear way in are here. The editor's camera button,
   publishing a lesson and the public profile are not locked yet.

   THIS IS THE BROWSER'S SIDE ONLY. It stops the honest case. Somebody who
   edits their own storage can walk past it, which is what the server step
   (the claim, with the secret key) is for. */
const LOCKS = [
  { need: ['ai-chat'], what: 'The AI tools',
    sel: '#ncaskbtn,#nchq-btn,a[href$="ai.html"],a[href$="studio-ai.html"]',
    page: /(^|\/)(ai|studio-ai)\.html$/i },
  { need: ['in-game-purchases'], what: 'Buying things',
    sel: 'a[href$="pricing.html"],a[href$="pro.html"]',
    page: /(^|\/)(pricing|pro)\.html$/i },
  /* Community is three things at once; it is shut only when all three are. */
  { need: ['text-chat-public', 'join-groups', 'send-accept-friend-requests'], allOff: true, what: 'Community',
    sel: 'a[href$="community.html"]',
    page: /(^|\/)community\.html$/i },
  { need: ['share-to-social-media'], what: 'Sharing to social media',
    sel: 'a[href$="socials.html"]',
    page: /(^|\/)socials\.html$/i }
];
function locked(rule) {
  if (!state.permissions) return false;
  return rule.allOff ? rule.need.every((n) => !can(n)) : rule.need.some((n) => !can(n));
}
function applyLocks() {
  try {
    LOCKS.forEach((rule) => {
      const on = locked(rule);
      document.querySelectorAll(rule.sel).forEach((el) => {
        /* never the Permissions button or anything inside this file's own sheets */
        if (el.closest('#nckid,#nckid-settings,#nckid-wall') || el.id === 'nckidmenu') return;
        if (on && !el.hasAttribute('data-kid-locked')) {
          el.setAttribute('data-kid-locked', rule.what);
          el.setAttribute('aria-disabled', 'true');
          if (!el.hasAttribute('data-kid-title')) el.setAttribute('data-kid-title', el.getAttribute('title') || '');
          el.setAttribute('title', rule.what + ' need a parent or guardian to say yes. Press to ask.');
        } else if (!on && el.hasAttribute('data-kid-locked')) {
          el.removeAttribute('data-kid-locked'); el.removeAttribute('aria-disabled');
          const was = el.getAttribute('data-kid-title');
          if (was) el.setAttribute('title', was); else el.removeAttribute('title');
          el.removeAttribute('data-kid-title');
        }
      });
    });
  } catch (e) {}
}
/* Pressing a locked thing asks, instead of doing. Capture phase, so the
   site's own handler on the same button never hears about it. */
function onLockedPress(e) {
  const el = e.target && e.target.closest && e.target.closest('[data-kid-locked]');
  if (!el) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  if (e.type === 'click' || (e.type === 'keydown' && (e.key === 'Enter' || e.key === ' '))) {
    if (window.ncKidSettings) window.ncKidSettings();
  }
}
['click', 'auxclick'].forEach((t) => document.addEventListener(t, onLockedPress, true));
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') onLockedPress(e); }, true);
/* The sidebar and the top bar are built after the page loads, and rebuilt
   when the language changes, so the marks are put back whenever they move. */
let lockTimer = 0;
try {
  new MutationObserver(() => { clearTimeout(lockTimer); lockTimer = setTimeout(applyLocks, 120); })
    .observe(document.documentElement, { childList: true, subtree: true });
} catch (e) {}

/* The page itself is the locked feature: say so, and offer the way to ask. */
function Wall({ what }) {
  return (
    <div className="nckid-cover">
      <div className="nckid-box" role="dialog" aria-modal="true" aria-label="Needs permission">
        <Note title="This needs a grown-up to say yes">
          <p>{what} are switched off for you for now. You can ask your parent or guardian to turn them on.</p>
          <div className="nckid-row">
            <button type="button" className="nckid-btn" onClick={() => window.ncKidSettings && window.ncKidSettings()}>Ask a parent</button>
            <a className="nckid-btn ghost" href="index.html" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>Back to home</a>
          </div>
        </Note>
      </div>
    </div>
  );
}
let wallRoot = null, wallHost = null;
function applyWall() {
  try {
    const rule = LOCKS.filter((r) => r.page.test(location.pathname) && locked(r))[0];
    if (rule && !wallRoot) {
      css();
      wallHost = document.createElement('div'); wallHost.id = 'nckid-wall';
      document.body.appendChild(wallHost);
      wallRoot = createRoot(wallHost);
      wallRoot.render(<Wall what={rule.what} />);
    } else if (!rule && wallRoot) {
      try { wallRoot.unmount(); } catch (e) {}
      try { wallHost.remove(); } catch (e) {}
      wallRoot = null; wallHost = null;
    }
  } catch (e) {}
}

function locale() {
  let lang = '';
  try { lang = localStorage.getItem('nc_lang') || ''; } catch (e) {}
  try { return getKidLocalization(lang || navigator.language || 'en'); } catch (e) { return undefined; }
}

/* The claim token is one-time and lasts ten minutes. It is handed to whatever
   the site has registered to take it to the server; nothing is registered
   yet, so for now it is only announced. It is never stored. */
function claim(token) {
  try {
    if (typeof window.ncKidClaim === 'function') window.ncKidClaim(token);
    else announce(state.status, { claimReady: true });
  } catch (e) {}
}

/* ---- pieces inside the widget's slots ------------------------------------ */
function Passed({ onPass }) {
  const s = useKidSession();
  useEffect(() => {
    if (!s || !s.isLoaded) return;
    const map = {};
    const src = s.permissions || {};
    Object.keys(src).forEach((k) => { map[k] = !!src[k]; });
    state.permissions = map;
    set('nc_kid_perms', JSON.stringify(map));
    /* Whether a grown-up is linked, as k-ID tells it. */
    state.parent = !!(s.session && s.session.hasApproverEmail);
    set('nc_kid_parent', state.parent ? '1' : '');
    set('nc_kid_challenge', '');
    announce('pass', { sessionId: s.sessionId });
    onPass();
  }, [s && s.isLoaded, s && s.sessionId, JSON.stringify((s && s.permissions) || {}), !!(s && s.session && s.session.hasApproverEmail)]);
  /* A parent may have said yes since this page opened: ask again whenever the
     Permissions sheet is closed, and when the tab is looked at again. */
  useEffect(() => {
    const again = () => { try { if (s && s.refresh) Promise.resolve(s.refresh()).catch(() => {}); } catch (e) {} };
    const seen = () => { if (!document.hidden) again(); };
    window.addEventListener('nc-kid-refresh', again);
    document.addEventListener('visibilitychange', seen);
    return () => { window.removeEventListener('nc-kid-refresh', again); document.removeEventListener('visibilitychange', seen); };
  }, [s && s.refresh]);
  return null;
}

function Note({ title, children }) {
  return (
    <div className="nckid-note">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

function Problem({ onRetry, onContinue }) {
  const g = useKidAgeGate();
  const err = g && g.error;
  useEffect(() => { announce('error', { code: err && err.code }); }, [err && err.code]);
  return (
    <Note title="The age check could not be reached">
      <p>{(err && err.message) || 'Something went wrong talking to the age check.'}</p>
      {err && err.code ? <p className="nckid-small">Code: {err.code}{err.status ? ' (' + err.status + ')' : ''}</p> : null}
      <div className="nckid-row">
        <button type="button" className="nckid-btn" onClick={onRetry}>Try again</button>
        <button type="button" className="nckid-btn ghost" onClick={onContinue}>Carry on for now</button>
      </div>
    </Note>
  );
}

/* Tells the outside what is on screen, so the cover can stay out of the way
   for somebody who was already let in last time. */
function Watch({ onStatus }) {
  const g = useKidAgeGate();
  const status = g ? g.status : 'running';
  useEffect(() => { onStatus(status); }, [status]);
  return null;
}

/* WHY IT SAID NO, IN WORDS.
   When k-ID refuses to send the email its own form says "We could not send
   the request. Check the address and try again" for every kind of refusal —
   a mistyped address, an address that is not the one the request was first
   sent to, a request that has already been answered, too many tries. Those
   need different things done about them and the form does not say which.
   The SDK does write the real reason to the console; this turns that into
   a line under the form. */
function explain(e) {
  const raw = String((e && e.rawCode) || ''), code = String((e && e.code) || ''), msg = String((e && e.message) || '');
  let say = '';
  if (raw === 'INVALID_EMAIL' || /approver/i.test(msg)) {
    say = 'k-ID did not accept that address. If a request was already sent to a different address, it has to be that same one — or press Start again to make a new request.';
  } else if (/already resolved|completed challenge/i.test(msg)) {
    say = 'That request has already been answered, so there is nothing left to send. Press Start again.';
  } else if (code === 'rate_limited') {
    say = 'Too many tries in a short time. Wait a minute, then try once.';
  } else if (code === 'unauthorized') {
    say = 'k-ID did not recognise this site. That is a set-up problem, not something you typed.';
  } else if (code === 'not_found') {
    say = 'That request has run out. Press Start again to make a new one.';
  } else if (code === 'unavailable') {
    say = 'k-ID is not answering right now. Try again in a little while.';
  } else {
    say = 'k-ID refused the request. Check the address is a real one that can receive email, or press Start again.';
  }
  const detail = [msg, raw || code, e && e.status ? 'HTTP ' + e.status : ''].filter(Boolean).join(' · ');
  return { say, detail };
}

function Gate({ age, onClose }) {
  const [round, setRound] = useState(0);
  const [why, setWhy] = useState(null);
  const [state_, setState_] = useState('running');
  useEffect(() => {
    const orig = console.error;
    console.error = function () {
      try {
        const a = arguments[0];
        if (typeof a === 'string' && a.indexOf('[k-ID]') === 0 && /email|challenge/i.test(a)) setWhy(explain(arguments[1]));
      } catch (e) {}
      return orig.apply(console, arguments);
    };
    return () => { console.error = orig; };
  }, []);
  /* THE COVER STARTS OUT OF SIGHT, for everybody. While k-ID is only working
     out the answer the widget draws nothing, and a cover with nothing on it
     is a black screen: that is what the first run on the live site looked
     like, for a couple of seconds, before it let the person in. So the cover
     waits until there is something on the card to read. */
  const [show, setShow] = useState(false);
  const timer = useRef(0);
  const card = useRef(null);
  useEffect(() => {
    if (show) return undefined;
    const id = setInterval(() => {
      const el = card.current;
      if (el && el.offsetHeight > 12 && (el.innerText || '').trim()) setShow(true);
    }, 150);
    return () => clearInterval(id);
  }, [show, round]);
  const again = () => { set('nc_kid_challenge', ''); set('nc_kid_session', ''); setWhy(null); setRound((r) => r + 1); };

  const onStatus = (status) => {
    setState_(status);
    if (status === 'pass' || status === 'pending') setWhy(null);
    clearTimeout(timer.current);
    if (status === 'pass') return;
    if (status !== 'running') { setShow(true); announce(status); return; }
    /* Nothing to do while it is still working: the watcher above brings the
       cover up the moment the widget draws a question. */
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="nckid-cover" style={show ? undefined : { opacity: 0, pointerEvents: 'none' }} aria-hidden={show ? undefined : 'true'}>
      <div className="nckid-box" ref={card} role="dialog" aria-modal="true" aria-label="Age check">
        <KidCoreProvider publishableKey={CONFIG.publishableKey} baseUrl={CONFIG.baseUrl}
                         declare={CONFIG.declare} appearance={LOOK} localization={locale()}>
          <KidSessionProvider key={round} jurisdiction="auto"
                              age={age ? { age: age } : undefined}
                              sessionId={get('nc_kid_session') || undefined}
                              challengeId={get('nc_kid_challenge') || undefined}
                              onSession={(id) => set('nc_kid_session', id)}
                              onChallenge={(id) => set('nc_kid_challenge', id)}
                              onClaim={claim}>
            <Watch onStatus={onStatus} />
            <KidAgeGate>
              <KidAgeGatePass><Passed onPass={() => onClose('pass')} /></KidAgeGatePass>
              <KidAgeGatePending>
                <Note title="Waiting for a grown-up">
                  <p>We have emailed your parent or guardian. NovaClip opens here as soon as they say yes, so you can leave this page open or come back later.</p>
                  <div className="nckid-row"><button type="button" className="nckid-btn ghost" onClick={again}>Use a different email</button></div>
                </Note>
              </KidAgeGatePending>
              <KidAgeGateProhibited>
                <Note title="Not yet">
                  <p>NovaClip cannot be used at your age where you live. That is the law there, not a judgement about you.</p>
                </Note>
              </KidAgeGateProhibited>
              <KidAgeGateFail>
                <Note title="No permission yet">
                  <p>Your parent or guardian said no, or the request ran out of time.</p>
                  <div className="nckid-row"><button type="button" className="nckid-btn" onClick={again}>Ask again</button></div>
                </Note>
              </KidAgeGateFail>
              <KidAgeGateError>
                <Problem onRetry={again} onContinue={() => onClose('error')} />
              </KidAgeGateError>
            </KidAgeGate>
          </KidSessionProvider>
        </KidCoreProvider>
        {why ? (
          <div className="nckid-why" role="alert">
            <p>{why.say}</p>
            {why.detail ? <p className="nckid-small">What k-ID said: {why.detail}</p> : null}
          </div>
        ) : null}
        {/* The form k-ID draws while it waits for an address has no way back
            out of a request that has gone wrong, and the page remembers the
            request between visits. This is the way out. */}
        {show && why && state_ !== 'pass' ? (
          <div className="nckid-row nckid-startover">
            <button type="button" className="nckid-btn ghost" onClick={again}>Start again</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Settings({ sessionId, onClose }) {
  /* Escape closes it, like every other sheet on the site. */
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div className="nckid-cover" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nckid-box" role="dialog" aria-modal="true" aria-labelledby="nckid-settings-title">
        <div className="nckid-head">
          <b id="nckid-settings-title">Permissions</b>
          <button type="button" className="nckid-x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <p className="nckid-sub">What you can do on NovaClip. "Ask" sends a request to your parent or guardian.</p>
        <KidCoreProvider publishableKey={CONFIG.publishableKey} baseUrl={CONFIG.baseUrl}
                         declare={CONFIG.declare} appearance={LOOK} localization={locale()}>
          <KidSettingsProvider sessionId={sessionId}
                               challengeId={get('nc_kid_settings_challenge') || undefined}
                               onChallenge={(id) => set('nc_kid_settings_challenge', id)}>
            <KidSettings />
          </KidSettingsProvider>
        </KidCoreProvider>
      </div>
    </div>
  );
}

/* ---- mounting ------------------------------------------------------------ */
function css() {
  if (document.getElementById('nckid-css')) return;
  const s = document.createElement('style');
  s.id = 'nckid-css';
  /* EVERYTHING HERE IS SCOPED TO #nckid / #nckid-settings AND MARKED
     !important, and that is deliberate. k-ID ships its own styles inside a CSS
     layer so that a page can override them, which also means every loose rule
     the page already has wins over them without being asked. NovaClip has
     several: "section{padding:...}" on the home page (the settings menu IS a
     <section>, which is where its hundred pixels of empty space came from),
     "[class*=card]" hover and light-theme rules (k-ID's box is .kid-card),
     and minimum sizes on every button. The first version of this screen was
     k-ID's widget wearing the home page's clothes.

     The wrapper is called "box", not "card", for the same reason. */
  const R = '#nckid,#nckid-settings';
  const IN = (sel) => sel.split(',').map((x) => '#nckid ' + x + ',#nckid-settings ' + x).join(',');
  s.textContent =
    R + '{--kc:#00F0FF;--kc2:#7c5cff;--kt:#F2F6FF;--km:rgba(242,246,255,.72);--kl:rgba(255,255,255,.14)}' +
    '.nckid-cover{position:fixed;inset:0;z-index:99997;display:flex;align-items:flex-start;justify-content:center;' +
      'padding:max(24px,6vh) 16px 24px;background:rgba(4,6,14,.82);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);' +
      'color:#F2F6FF;overflow:auto;transition:opacity .2s;font-family:Geist,Inter,system-ui,sans-serif;font-size:16px;line-height:1.4}' +
    '#nckid-settings .nckid-cover{z-index:99999}#nckid-wall .nckid-cover{z-index:99996}' +
    /* A locked way in: still there, plainly not available, and pressable. */
    '[data-kid-locked]{opacity:.55!important;cursor:help!important;filter:saturate(.4)!important;position:relative}' +
    '[data-kid-locked]::after{content:"";display:inline-block;flex:0 0 auto;width:13px;height:13px;margin-left:6px;vertical-align:-1px;' +
      'background:currentColor;-webkit-mask:var(--nckid-lock) center/contain no-repeat;mask:var(--nckid-lock) center/contain no-repeat}' +
    ':root{--nckid-lock:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Cpath d=%27M17 9V7A5 5 0 0 0 7 7v2H5v12h14V9h-2zm-8 0V7a3 3 0 0 1 6 0v2H9z%27/%3E%3C/svg%3E")}' +
    '.nckid-box{position:relative;width:100%;max-width:460px;margin:auto;border-radius:22px;overflow:hidden;' +
      'background:#0f1322;border:1px solid rgba(255,255,255,.16);box-shadow:0 24px 70px rgba(0,0,0,.6),0 0 0 1px rgba(0,240,255,.08)}' +
    '.nckid-box::before{content:"";display:block;height:4px;background:linear-gradient(90deg,#00F0FF,#7c5cff,#ff4fa3)}' +
    '.nckid-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px 4px 20px}' +
    '.nckid-head b{font-size:1.2rem;font-weight:800;color:#F2F6FF;letter-spacing:.01em}' +
    '.nckid-sub{margin:0;padding:2px 20px 10px;font-size:.86rem;color:rgba(242,246,255,.72)}' +
    '.nckid-x{flex:0 0 auto;width:36px;height:36px;min-width:36px;min-height:36px;padding:0;border-radius:50%;cursor:pointer;' +
      'border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#F2F6FF;font-size:20px;line-height:1}' +
    '.nckid-x:hover{background:rgba(255,255,255,.14)}' +
    '.nckid-note{padding:22px 22px 24px;text-align:center}' +
    '.nckid-note h2{margin:0 0 10px;font-size:1.3rem;font-weight:800;color:#F2F6FF}' +
    '.nckid-note p{margin:0 0 12px;line-height:1.5;color:rgba(242,246,255,.84)}' +
    '.nckid-small{font-size:.8rem;opacity:.7}' +
    '.nckid-why{margin:14px 0 0;padding:12px 14px;border-radius:12px;text-align:left;' +
      'background:rgba(255,170,60,.12);border:1px solid rgba(255,170,60,.45)}' +
    '.nckid-why p{margin:0 0 6px;font-size:.9rem;line-height:1.5}.nckid-why p:last-child{margin:0}' +
    '.nckid-startover{margin-top:12px}' +
    '.nckid-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px}' +
    '.nckid-btn{min-height:44px;padding:11px 20px;border:0;border-radius:30px;font-weight:800;font-size:.92rem;line-height:1;font-family:inherit;cursor:pointer;' +
      'background:linear-gradient(90deg,#00F0FF,#7c5cff);color:#04121a}' +
    '.nckid-btn.ghost{background:transparent;color:#F2F6FF;border:1px solid rgba(255,255,255,.3)}' +

    /* ---- k-ID's own pieces, made to belong here ------------------------- */
    IN('.kid-card') + '{display:flex!important;flex-direction:column!important;gap:8px!important;width:100%!important;max-width:none!important;' +
      'margin:0!important;padding:10px 16px 18px!important;box-sizing:border-box!important;background:transparent!important;' +
      'border:0!important;border-radius:0!important;box-shadow:none!important;transform:none!important;color:var(--kt)!important;' +
      'min-height:0!important;text-align:left!important}' +
    IN('.kid-card:hover') + '{transform:none!important;box-shadow:none!important}' +
    /* The menu's own heading repeats the one above it. */
    '#nckid-settings .kid-settings>.kid-title{display:none!important}' +
    IN('.kid-title') + '{margin:4px 4px 6px!important;padding:0!important;font-size:1.15rem!important;font-weight:800!important;color:var(--kt)!important;text-align:left!important}' +
    IN('.kid-row') + '{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px!important;' +
      'min-height:52px!important;margin:0!important;padding:8px 10px 8px 14px!important;box-sizing:border-box!important;' +
      'border:1px solid var(--kl)!important;border-radius:14px!important;background:rgba(255,255,255,.045)!important}' +
    IN('.kid-label') + '{font-size:.97rem!important;font-weight:650!important;color:var(--kt)!important;line-height:1.25!important;text-align:left!important}' +
    IN('.kid-muted') + '{margin:0!important;font-size:.86rem!important;color:var(--km)!important;line-height:1.4!important}' +
    IN('.kid-danger') + '{margin:0!important;font-size:.84rem!important;color:#ff8d9d!important}' +
    IN('.kid-controlColumn') + '{display:flex!important;flex-direction:column!important;align-items:flex-end!important;gap:4px!important;flex:0 0 auto!important}' +
    /* "Ask" was a word with a hairline round it. It is a button, so it looks like one. */
    IN('.kid-pill') + '{min-width:74px!important;min-height:36px!important;padding:7px 16px!important;border-radius:999px!important;' +
      'font:inherit!important;font-size:.86rem!important;font-weight:800!important;line-height:1!important;cursor:pointer!important;' +
      'transition:background .15s,transform .1s!important;box-shadow:none!important}' +
    IN('.kid-pillAsk') + '{border:1.5px solid var(--kc)!important;background:rgba(0,240,255,.10)!important;color:var(--kc)!important}' +
    IN('.kid-pillAsk:hover') + '{background:rgba(0,240,255,.22)!important}' +
    IN('.kid-pillAdded') + '{border:1.5px solid transparent!important;background:linear-gradient(90deg,#00F0FF,#7c5cff)!important;color:#04121a!important}' +
    IN('.kid-pill:active') + '{transform:scale(.96)!important}' +
    IN('.kid-pill:disabled,.kid-button:disabled') + '{opacity:.5!important;cursor:default!important}' +
    /* The on/off tick box becomes a switch, with its word beside it. */
    IN('.kid-row label.kid-muted') + '{display:inline-flex!important;align-items:center!important;gap:9px!important;cursor:pointer!important;' +
      'font-weight:700!important;color:var(--kt)!important;min-width:74px!important;justify-content:flex-end!important}' +
    IN('.kid-row input[type=checkbox]') + '{-webkit-appearance:none!important;appearance:none!important;position:relative!important;flex:0 0 auto!important;' +
      'width:44px!important;height:26px!important;min-width:44px!important;min-height:26px!important;margin:0!important;padding:0!important;' +
      'border-radius:999px!important;border:1px solid rgba(255,255,255,.28)!important;background:rgba(255,255,255,.14)!important;' +
      'cursor:pointer!important;transition:background .15s!important;outline-offset:3px!important}' +
    IN('.kid-row input[type=checkbox]::after') + '{content:""!important;position:absolute!important;top:2px!important;left:2px!important;width:20px!important;' +
      'height:20px!important;border-radius:50%!important;background:#fff!important;transition:transform .15s!important}' +
    IN('.kid-row input[type=checkbox]:checked') + '{background:var(--kc)!important;border-color:var(--kc)!important}' +
    IN('.kid-row input[type=checkbox]:checked::after') + '{transform:translateX(18px)!important;background:#04121a!important}' +
    IN('.kid-row input[type=checkbox]:disabled') + '{opacity:.5!important;cursor:default!important}' +
    /* Asking a grown-up, and every other form the widget draws. */
    IN('.kid-askForm') + '{display:flex!important;flex-direction:column!important;gap:10px!important;margin:8px 0 0!important;padding:14px!important;' +
      'border:1px solid rgba(0,240,255,.35)!important;border-radius:14px!important;background:rgba(0,240,255,.06)!important}' +
    IN('.kid-input,select') + '{width:100%!important;min-height:46px!important;box-sizing:border-box!important;padding:11px 13px!important;' +
      'border-radius:12px!important;border:1px solid rgba(255,255,255,.26)!important;background:rgba(0,0,0,.35)!important;' +
      'color:var(--kt)!important;font:inherit!important;font-size:1rem!important}' +
    IN('.kid-input:focus,select:focus') + '{outline:2px solid var(--kc)!important;outline-offset:1px!important;border-color:var(--kc)!important}' +
    IN('.kid-input::placeholder') + '{color:rgba(242,246,255,.5)!important}' +
    IN('.kid-button') + '{width:100%!important;min-height:46px!important;padding:12px 18px!important;border:0!important;border-radius:30px!important;' +
      'background:linear-gradient(90deg,#00F0FF,#7c5cff)!important;color:#04121a!important;font:inherit!important;font-weight:800!important;' +
      'font-size:.95rem!important;cursor:pointer!important;box-shadow:none!important}' +
    /* The age gate's own cards get the roomier padding a first screen wants. */
    '#nckid .kid-card{padding:20px 20px 22px!important;gap:12px!important}' +
    '@media (max-width:420px){' + IN('.kid-row') + '{padding:8px 8px 8px 12px!important}' + IN('.kid-label') + '{font-size:.92rem!important}}' +
    '@media (prefers-reduced-motion:reduce){.nckid-cover,' + IN('.kid-pill,.kid-row input[type=checkbox],.kid-row input[type=checkbox]::after') + '{transition:none!important}}';
  document.head.appendChild(s);
}

let gateRoot = null, gateHost = null;
window.ncKidGate = function (opts) {
  opts = opts || {};
  if (gateRoot) return;
  css();
  gateHost = document.createElement('div');
  gateHost.id = 'nckid';
  document.body.appendChild(gateHost);
  gateRoot = createRoot(gateHost);
  announce('running');
  const close = (why) => {
    /* Left mounted on a pass so the session keeps itself fresh; simply taken
       off the screen. On "carry on for now" it is removed outright. */
    if (why === 'pass') { gateHost.style.display = 'none'; return; }
    try { gateRoot.unmount(); } catch (e) {}
    try { gateHost.remove(); } catch (e) {}
    gateRoot = null; gateHost = null;
  };
  gateRoot.render(<Gate age={opts.age || 0} onClose={close} />);
};

let setRoot = null, setHost = null;
window.ncKidSettings = function () {
  const sessionId = get('nc_kid_session');
  if (!sessionId || setRoot) return false;
  css();
  setHost = document.createElement('div');
  setHost.id = 'nckid-settings';
  document.body.appendChild(setHost);
  setRoot = createRoot(setHost);
  const close = () => {
    try { setRoot.unmount(); } catch (e) {}
    try { setHost.remove(); } catch (e) {}
    setRoot = null; setHost = null;
    try { window.dispatchEvent(new Event('nc-kid-refresh')); } catch (e) {}
  };
  setRoot.render(<Settings sessionId={sessionId} onClose={close} />);
  return true;
};

function start() { css(); applyPermissions(); }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
