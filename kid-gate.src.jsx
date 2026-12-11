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

   WHAT IT DOES NOT DO YET. k-ID hands the page a one-time "claim token" and
   expects the site's server to confirm it using the secret key. That server
   step is not written: its address and format are only shown inside the Kai
   dashboard. Until it is, the result below is the browser's word for it.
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
  return !p || !(name in p) || !!p[name];
}
function applyPermissions() {
  try {
    document.querySelectorAll('[data-kid-permission]').forEach((el) => {
      const ok = can(el.getAttribute('data-kid-permission'));
      if (!ok) { el.setAttribute('data-kid-off', '1'); el.style.setProperty('display', 'none', 'important'); }
      else if (el.getAttribute('data-kid-off')) { el.removeAttribute('data-kid-off'); el.style.removeProperty('display'); }
    });
  } catch (e) {}
}
window.ncKidCan = can;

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
    set('nc_kid_challenge', '');
    announce('pass', { sessionId: s.sessionId });
    onPass();
  }, [s && s.isLoaded, s && s.sessionId]);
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

function Gate({ age, onClose }) {
  const [round, setRound] = useState(0);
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
  const again = () => { set('nc_kid_challenge', ''); set('nc_kid_session', ''); setRound((r) => r + 1); };

  const onStatus = (status) => {
    clearTimeout(timer.current);
    if (status === 'pass') return;
    if (status !== 'running') { setShow(true); announce(status); return; }
    /* Nothing to do while it is still working: the watcher above brings the
       cover up the moment the widget draws a question. */
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <div className="nckid-cover" style={show ? undefined : { opacity: 0, pointerEvents: 'none' }} aria-hidden={show ? undefined : 'true'}>
      <div className="nckid-card" ref={card} role="dialog" aria-modal="true" aria-label="Age check">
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
      </div>
    </div>
  );
}

function Settings({ sessionId, onClose }) {
  return (
    <div className="nckid-cover" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nckid-card" role="dialog" aria-modal="true" aria-label="Permissions">
        <button type="button" className="nckid-x" aria-label="Close" onClick={onClose}>×</button>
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
  s.textContent =
    '.nckid-cover{position:fixed;inset:0;z-index:99997;display:flex;align-items:center;justify-content:center;' +
      'padding:20px;background:rgba(5,6,10,.96);color:#EAF2FF;overflow:auto;transition:opacity .2s;' +
      'font-family:Geist,Inter,system-ui,sans-serif}' +
    '.nckid-card{position:relative;width:100%;max-width:440px;margin:auto}' +
    '.nckid-note{padding:22px;border-radius:18px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);text-align:center}' +
    '.nckid-note h2{margin:0 0 10px;font-size:1.3rem}' +
    '.nckid-note p{margin:0 0 12px;line-height:1.5;color:rgba(234,242,255,.82)}' +
    '.nckid-small{font-size:.8rem;opacity:.7}' +
    '.nckid-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px}' +
    '.nckid-btn{padding:11px 18px;border:0;border-radius:30px;font:800 .92rem/1 inherit;cursor:pointer;' +
      'background:linear-gradient(90deg,#00F0FF,#7c5cff);color:#04121a}' +
    '.nckid-btn.ghost{background:transparent;color:#EAF2FF;border:1px solid rgba(255,255,255,.28)}' +
    '.nckid-x{position:absolute;right:-6px;top:-40px;width:34px;height:34px;border-radius:50%;cursor:pointer;' +
      'border:1px solid rgba(255,255,255,.28);background:rgba(12,14,24,.9);color:#EAF2FF;font-size:20px;line-height:1}';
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
  };
  setRoot.render(<Settings sessionId={sessionId} onClose={close} />);
  return true;
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyPermissions);
else applyPermissions();
