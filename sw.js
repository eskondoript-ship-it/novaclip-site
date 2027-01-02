/* ============================================================================
   NOVACLIP SERVICE WORKER
   ============================================================================
   Here so NovaClip can be installed — from the browser, and through PWABuilder
   for the Microsoft Store. It is written to be dull on purpose. This site has
   a video editor holding somebody's unsaved project, two live APIs, and
   seventy sound files that play through <audio>; a clever cache is a good way
   to break all three. Reliability first, offline second.

   WHAT IT WILL NOT TOUCH, AND WHY

   Anything that is not a GET. A POST is a thing happening, not a thing to
   keep.

   Anything on another origin. The AI worker, the leaderboard worker, fonts,
   map tiles, the pose model — all of it goes straight to the network, never
   into a cache. That rules out ever serving a stale answer from an API, and
   it means no session or account response can be written to disk here.

   Anything with a Range header. Audio and video are fetched in pieces; a
   cached 206 handed back later is a file that will not play. The sound effects
   and every video in the editor go through this path.

   Anything under /api/. There is nothing there today. There will be one day,
   and by then nobody will remember to come back and add this line.

   HOW THE REST IS SERVED

   Pages: network first. Online, you always get the page that is on the server
   — a stale page is how somebody ends up looking at last week's editor. The
   cached copy is the fallback for when the network is not there, and
   offline.html is the fallback for a page that has never been visited. A server
   that does not answer within four seconds counts as no network, if there is a
   copy to show.

   Scripts and styles: network first as well, for the same reason. They pair
   with the HTML, and serving a fresh page beside a script from three deploys
   ago is worse than being a little slower.

   WHAT IS KEPT

   The front of the site at once (SHELL, below), and after that whatever this
   person opens: a page they have visited works without a network, one they have
   never seen does not. It used to fetch all 122 files, 6.5 MB, on the first
   visit and again at every change, on phones paying for each megabyte.

   A new version asks the server about the files the old one held. Those that
   have not changed cost a few bytes each.

   Images and fonts: the cached copy immediately, with a fresh one fetched in
   the background for next time. They are large, they change rarely, and one
   visit behind on a picture costs nobody anything.

   UPDATES

   The page decides when a new version takes over (see TAKING A NEW VERSION in
   nova.js). Bump CACHE below when what is cached changes shape; what each bump
   was for is in scratchpad/sw-history.md, not here, because browsers download
   this file on every visit.
   ============================================================================ */

const CACHE = 'novaclip-v311';

/* Short on purpose: what every page needs, and the page that says there is no
   network. Everything else is kept when it is first used. */
const SHELL = [
  '/',
  '/offline.html',
  '/nova.js',
  '/nova-ask.js',
  '/nc-wait.js',
  '/nova-guide.js',
  '/nc-links.js',
  '/nova-help.js',
  '/nova-mascot.js',
  '/nc-float.js',
  '/categories.js',
  '/category-scene.js',
  '/account.js',
  '/moderation-rules.js',
  '/manifest.json',
  '/logo.svg',
  '/icons/icon-192.png'
];

/* What this browser already had, so a page that worked offline before an update
   works after it too. */
async function had() {
  const out = new Set();
  for (const n of await caches.keys()) {
    if (n === CACHE || !n.startsWith('novaclip-')) continue;
    for (const r of await (await caches.open(n)).keys()) {
      const u = new URL(r.url);
      if (u.origin === self.location.origin && !u.search) out.add(u.pathname);
    }
  }
  return out;
}

/* 'no-cache' asks "has it changed?" rather than fetching it whatever the
   answer. Kept as it was when there is no answer. */
async function store(cache, path) {
  let res = null;
  try { res = await fetch(new Request(path, { cache: 'no-cache' })); } catch (e) {}
  if (res && res.ok && res.type === 'basic') return cache.put(path, res);
  if (res && res.status === 404) return;
  const old = await caches.match(path);
  if (old) await cache.put(path, old);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* allSettled, not addAll: addAll rejects the whole install if a single
       file 404s, and then the site has no service worker at all because of
       one missing icon. Six at a time, so it never crowds out the page. */
    const list = [...new Set([...SHELL, ...(await had())])];
    for (let i = 0; i < list.length; i += 6) {
      await Promise.allSettled(list.slice(i, i + 6).map((p) => store(cache, p)));
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.map((n) => (n !== CACHE && n !== SHARE ? caches.delete(n) : null)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  /* The first page somebody opens is loaded before there is a worker to see it.
     So the page says what it used, and it is kept from the browser's own copy. */
  if (event.data && event.data.type === 'KEEP' && Array.isArray(event.data.paths)) {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      for (const p of event.data.paths.slice(0, 80)) {
        if (typeof p !== 'string' || p[0] !== '/' || p[1] === '/' || p.startsWith('/api/') || p.includes('?') || PRIVATE.test(pathOf(p)) || MEDIA.test(p)) continue;
        if (await cache.match(p)) continue;
        try { const res = await fetch(p); if (res.ok && res.type === 'basic') await cache.put(p, res); } catch (e) {}
      }
    })());
  }
  /* Which build is actually serving this page. Asked for implicitly and
     repeatedly: several rounds of "it is still not fixed" turned out to be
     screenshots of a build from before the fix, and there was no way for
     either side to tell. The page puts this where a screenshot will catch
     it. */
  if (event.data && event.data.type === 'VERSION' && event.source) {
    try { event.source.postMessage({ type: 'VERSION', cache: CACHE }); } catch (e) {}
  }
});

const SHARE = 'novaclip-share';
async function shared(req) {
  try {
    const form = await req.formData();
    const files = form.getAll('media').filter((f) => f && typeof f === 'object' && f.size);
    const cache = await caches.open(SHARE);
    for (const k of await cache.keys()) await cache.delete(k);
    let i = 0;
    for (const f of files.slice(0, 10)) {
      await cache.put('/__shared/' + (i++), new Response(f, { headers: {
        'Content-Type': f.type || 'application/octet-stream',
        'X-Name': encodeURIComponent(f.name || 'shared') } }));
    }
  } catch (e) {}
  return Response.redirect('/editor.html?shared=1', 303);
}

const IMAGE_OR_FONT = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)$/i;
const MEDIA = /\.(?:mp3|wav|ogg|m4a|mp4|webm|mov|glb|gltf)$/i;

self.addEventListener('fetch', (event) => {
  const req = event.request;

  /* Chrome throws on this combination if a worker tries to handle it. */
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;

  /* "Share" on a phone, with NovaClip picked from the list. The files go into
     a cache of their own on this device and the editor picks them up; nothing
     is sent anywhere. */
  if (req.method === 'POST' && req.url.indexOf('/share-target') > -1) { event.respondWith(shared(req)); return; }

  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;                 // audio/video seeking

  let url;
  try { url = new URL(req.url); } catch (e) { return; }

  if (url.origin !== self.location.origin) return;      // every API and CDN
  if (url.pathname.startsWith('/api/')) return;
  if (MEDIA.test(url.pathname)) return;                 // never worth caching here

  if (req.mode === 'navigate') { event.respondWith(page(event)); return; }
  if (IMAGE_OR_FONT.test(url.pathname)) { event.respondWith(quietly(req)); return; }

  event.respondWith(fresh(event));
});

/* One page, one address. The site answers at / and /index.html, and at /tools and
   /tools.html; the menu uses one and the store used to know only the other. */
function pathOf(address) {
  const p = new URL(address, self.location.origin).pathname;
  if (p === '/index.html' || p === '/index') return '/';
  return p.endsWith('/') || /\.[a-z0-9]+$/i.test(p) ? p : p + '.html';
}
/* Pages are kept under their address without what follows the question mark, and
   the page somebody comes back to from a payment is not kept: its address holds
   the number of that payment. */
const PRIVATE = /^\/pay-return\./;
async function stored(address) {
  return (await caches.match(pathOf(address))) || (await caches.match(address, { ignoreSearch: true }));
}

/* A SERVER THAT TAKES THE CALL AND SAYS NOTHING. On a weak connection that is
   what happens, and a request like that neither answers nor fails, so the stored
   copy was never used. With a copy here, the network gets four seconds. Its
   answer is still kept when it does come, for next time. */
const PATIENCE = 4000;
async function first(event, key, spare) {
  const net = fetch(event.request).then((res) => {
    if (res && res.ok && key) keep(key, res.clone());
    return res;
  });
  const hit = await spare();
  if (!hit) return net;
  event.waitUntil(net.catch(() => {}));
  /* "Out of order" (5xx) or "too many" (429) for a moment is no answer either.
     A 404 is one: that page is gone. */
  return Promise.race([net.then((res) => (res && (res.status >= 500 || res.status === 429) ? hit : res), () => hit), new Promise((ok) => setTimeout(() => ok(hit), PATIENCE))]);
}

/* A page: the server's copy when there is a network, the last one seen when
   there is not, and an honest offline page when neither exists. */
async function page(event) {
  const path = pathOf(event.request.url);
  try {
    return await first(event, PRIVATE.test(path) ? null : path, () => stored(event.request.url));
  } catch (e) {
    return (await caches.match('/offline.html')) ||
           new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

/* A script or a stylesheet: current if at all possible. When there is neither an
   answer nor a copy, the page sees the failure it would have seen. */
function fresh(event) {
  return first(event, event.request, () => caches.match(event.request));
}

/* A picture or a font: what we already have, and quietly fetch a fresh one
   for next time. */
async function quietly(req) {
  const hit = await caches.match(req);
  const spare = fetch(req).then((res) => {
    if (res && res.ok) keep(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await spare) ||
         new Response('', { status: 504, statusText: 'Not cached and not reachable' });
}

/* One place that decides what is allowed to be written down. */
function keep(req, res) {
  /* `basic` means same-origin and readable. Anything opaque, redirected or
     partial is left alone. */
  if (!res || res.status !== 200 || res.type !== 'basic') return;
  if ((res.headers.get('cache-control') || '').includes('no-store')) return;
  caches.open(CACHE).then((c) => c.put(req, res)).catch(() => {});
}
