/* The same three checks at several widths. The phone work touched rules that
   desktop shares — every `@media (min-width:761px)` wrapper added around a
   pill rule is a chance to have moved something on a laptop instead. This is
   the regression half. */
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const { chromium } = pw;

const BASE = 'http://localhost:8099';
/* biometrics.html is not here because it no longer exists — the face and voice
   modules were deleted (Article 9 data, on a site for children). The sweep is
   what caught the stale entry: a deleted page 404s, and a 404 has no links on
   it, so it reported as TRAPPED at all seven widths. */
const PAGES = ['404.html', 'academy.html', 'index.html', 'tools.html', 'socials.html', 'editor.html',
  'pricing.html', 'game.html', 'analytics.html', 'study.html', 'photo.html',
  'community.html', 'typing.html', 'parent.html', 'trends.html', 'ai.html', 'progress.html', 'shield.html', 'pro.html', 'app.html', 'gift.html', 'coder.html', 'publish.html', 'studio-ai.html',
  'hype.html',
  /* The two documents. They are plain text pages and unlikely to break, but
     they are also the two most likely to be read on a phone by a parent who
     has never opened the site before. */
  'privacy.html', 'terms.html', 'profile.html',
  /* Their Indonesian copies (v279). Same documents, longer lines. */
  'privacy-id.html', 'privacy-pt.html', 'terms-id.html',
  /* THE EIGHT THAT NOTHING WAS CHECKING.
     Every one of these is a page a reader can land on, and none of them was in
     this list — so the sweep has been reporting "all clean" while missing a
     fifth of the site. categories.html and history.html are the newest and the
     reason this was noticed: both are in the rail, and neither had ever been
     measured at any width.

     offline.html is here too. It looks like an internal fallback, but it is
     the page somebody sees when their train goes into a tunnel, which is the
     worst possible moment for it to be broken on a phone. */
  'categories.html', 'history.html', 'start.html', 'verify.html', 'aim.html', 'flap.html', 'reaction.html',
  'report.html', 'pay-return.html', 'offline.html'];

const SIZES = [
  { w: 360, h: 640, m: true,  label: 'phone-s' },
  { w: 390, h: 844, m: true,  label: 'phone' },
  { w: 412, h: 915, m: true,  label: 'phone-l' },
  { w: 844, h: 390, m: true,  label: 'landscape' },
  { w: 768, h: 1024, m: true, label: 'tablet' },
  { w: 1280, h: 800, m: false, label: 'laptop' },
  { w: 1920, h: 1080, m: false, label: 'desktop' }
  /* node width-sweep.mjs phone,tablet   — just those, so the seven can be run
     side by side */
].filter((s) => !process.argv[2] || process.argv[2].split(',').includes(s.label));

const CHECK = () => {
  const de = document.documentElement;
  const vw = de.clientWidth;
  const out = { bleed: 0, offscreen: [], covered: [], squeezed: -1 };
  if (de.scrollWidth > vw + 1) out.bleed = de.scrollWidth - vw;

  /* A COLUMN TOO NARROW TO READ, which is the one that got away.
     verify.html shipped with its sidebar div unclosed, so the whole page was
     nested inside a fixed 200px rail and the heading came out one word per
     line. Nothing bled, nothing was off screen, nothing was covered and there
     was a way off the page, so all four existing checks passed it — and a
     human looked at it for one second and saw it immediately.

     Measured off the first paragraph of real prose rather than off a
     container: a container can be any width for good reasons, but a line of
     body text in a column under 220px on a screen 760px wide is a layout
     fault every time. */
  if (vw >= 760) {
    const para = [...document.querySelectorAll('p, li')].find((el) => {
      const t = (el.textContent || '').trim();
      if (t.length < 60) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    });
    if (para) {
      const w = Math.round(para.getBoundingClientRect().width);
      /* -1 is "nothing to report", NOT 0. The first version of this used 0 for
         that and then failed to fire on the very page it was written for:
         verify.html's column was not narrow, it was COLLAPSED, and a width of
         exactly zero read as no finding. A check that cannot report the worst
         case is not a check. */
      if (w < 220) out.squeezed = w;
    }
  }

  /* Two things that are always wrong at any width: a control whose box is
     entirely off the side of the screen (you cannot scroll sideways to it if
     the page does not scroll sideways), and the Nova pill or the top bar
     landing on the page's own first heading. */
  const nav = document.querySelector('.sidebar');
  document.querySelectorAll('a[href], button:not([disabled])').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return;
    if (r.top > innerHeight || r.bottom < 0) return;
    /* Inside a horizontal scroller, off to the side is a swipe away and fine. */
    let sc = el.parentElement, scrolls = false;
    while (sc && sc !== document.body) {
      const o = getComputedStyle(sc).overflowX;
      if ((o === 'auto' || o === 'scroll') && sc.scrollWidth > sc.clientWidth + 1) { scrolls = true; break; }
      sc = sc.parentElement;
    }
    if (scrolls) return;
    if (r.right < 2 || r.left > vw - 2) {
      out.offscreen.push(el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
        ' «' + (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 22) + '»' +
        ' at x=' + Math.round(r.left));
    }
  });

  /* CAN YOU GET OFF THIS PAGE?
     trends.html passed every other check on this list while being a dead end:
     no site rail, every link a hash route inside itself, and the one way out
     sitting in a drawer that the desktop rail's own hide-rule had switched
     off. Nothing that measures boxes or hit-tests controls can see that. */
  const out2 = [...document.querySelectorAll('a[href]')].filter((a) => {
    const href = a.getAttribute('href') || '';
    if (!/(^\/|\.html)(\?|#|$)/.test(href) || /^https?:/.test(href)) return false;
    const r = a.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const cs = getComputedStyle(a);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  });
  if (!out2.length) out.trapped = true;
  /* A burger counts as a way out, but only if opening it actually produces
     one — which is the whole point, since the bug was a burger that opened a
     menu CSS had switched off. The driver clicks it and asks again. */
  out.menuBtn = out.trapped && [...document.querySelectorAll('button')].some((x) => {
    const r = x.getBoundingClientRect();
    return r.width > 0 && r.height > 0 &&
      /menu|burger|nav|btn-ico/i.test(x.className + ' ' + (x.id || '') + ' ' + (x.getAttribute('aria-label') || ''));
  });

  /* Is the page's first heading readable, or is something floating on it? */
  const h = document.querySelector('h1, h2');
  if (h) {
    const r = h.getBoundingClientRect();
    if (r.width > 0 && r.top >= 0 && r.top < innerHeight) {
      const hit = document.elementFromPoint(Math.min(r.left + 12, innerWidth - 2), r.top + r.height / 2);
      if (hit && !h.contains(hit) && hit !== h && !hit.contains(h)) {
        out.covered.push('heading «' + h.textContent.trim().slice(0, 26) + '» covered by ' +
          hit.tagName.toLowerCase() + (hit.id ? '#' + hit.id : '') +
          (typeof hit.className === 'string' && hit.className ? '.' + hit.className.trim().split(/\s+/)[0] : ''));
      }
    }
  }
  return out;
};

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let bad = 0;
for (const s of SIZES) {
  const ctx = await browser.newContext({
    viewport: { width: s.w, height: s.h }, isMobile: s.m, hasTouch: s.m
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem('nc_user_age', '17');
      localStorage.setItem('nc_consent', 'yes');
      sessionStorage.setItem('nc_gate_ok', '1');
      /* A returning visitor who already has a profile, which is what every
         page below is being measured as. The first-run sign-up sheet is a
         full-screen overlay, so without this every page would report its own
         heading as covered — by the thing deliberately covering it. The sheet
         has its own test. */
      localStorage.setItem('nc_username', 'sweeper');
      /* THE SAME TRAP, A THIRD TIME.
         The first-run category dialog is a full-screen overlay like the age
         gate and the sign-up sheet, and it arrived after this list was
         written. The run that caught it reported 190 findings across 27 pages
         and 7 widths, and all but three of them were `covered by
         div#ncCatGate` — the sweep measuring the dialog it had opened itself.
         A sweep that reports everything reports nothing.

         Both keys, not just the answer: ncCategoryGate() opens whenever the
         question has not been ASKED, so setting only nc_category still shows
         the dialog. */
      localStorage.setItem('nc_category', 'gaming');
      localStorage.setItem('nc_category_asked', '1');
      /* And the three-second "what do you want to do today?" card, for the
         same reason — it is a panel over the page on a timer. */
      sessionStorage.setItem('nc_ask_seen', '1');
      /* The site tour. One modal, on the first page of a first visit, so
         without this it covers whichever page the sweep happens to open —
         which is all of them, because each gets a fresh context.

         It was five per-page walkthroughs under 'nc_howto_done' until the tour
         replaced them; the old key is left set as well, because a returning
         visitor's browser still has it and a stale seed costs nothing next to
         another 190-finding run. */
      localStorage.setItem('nc_tour_done', '1');
      localStorage.setItem('nc_howto_done', JSON.stringify(
        ['editor.html', 'publish.html', 'trends.html', 'photo.html', 'tools.html']));
    } catch (e) {}
  });
  /* The font host is unreachable from this sandbox, and every page now asks
     for it. Left alone, each navigation spends its timeout on a TLS handshake
     that cannot succeed — which measures the network, not the layout, and on
     a loaded machine took the whole run down. Failed fast here so the sweep
     sees what a reader with the fonts cached sees. */
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://fonts.gstatic.com/**', r => r.abort());
  /* And Analytics. The sweep seeds nc_consent=yes, so every run was 7 fresh
     "users" and 245 page views in the site's real Google Analytics. The pages
     now only measure on novaclip.org, but a test should not lean on that. */
  await ctx.route(/googletagmanager\.com|google-analytics\.com/, r => r.abort());
  /* Nor the real servers: 245 page loads were making accounts and spending
     the day's writes on the live site every time this ran. */
  await ctx.route(/\.workers\.dev\//, r => r.abort());

  const page = await ctx.newPage();
  const lines = [];
  for (const p of PAGES) {
    const errs = [];
    page.removeAllListeners('pageerror');
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 90)));
    try {
      await page.goto(BASE + '/' + p, { waitUntil: 'load', timeout: 20000 });
      await page.waitForTimeout(1200);
      let r = await page.evaluate(CHECK);
      /* Nothing visible leads off the page — try the burger the way a reader
         would, then ask again. */
      if (r.trapped && r.menuBtn) {
        await page.evaluate(() => {
          const b = [...document.querySelectorAll('button')].find((x) => {
            const q = x.getBoundingClientRect();
            return q.width > 0 && q.height > 0 &&
              /menu|burger|nav|btn-ico/i.test(x.className + ' ' + (x.id || '') + ' ' + (x.getAttribute('aria-label') || ''));
          });
          if (b) b.click();
        });
        await page.waitForTimeout(600);
        const after = await page.evaluate(CHECK);
        /* Keep the trapped verdict from the second look — that is what the
           click was for — but keep the heading verdict from the first. An
           open menu covering the page behind it is a menu working, and
           reporting it as a covered heading is the tool lying about a page
           it disturbed itself. */
        r = { ...after, covered: r.covered };
      }
      const f = [];
      if (r.bleed) f.push('BLEED +' + r.bleed);
      if (r.trapped) f.push('TRAPPED (no way off this page)');
      if (r.squeezed >= 0) {
        f.push(r.squeezed === 0
          ? 'COLLAPSED text column has no width at all'
          : 'SQUEEZED text column is only ' + r.squeezed + 'px wide');
      }
      r.offscreen.slice(0, 4).forEach((o) => f.push('OFFSCREEN ' + o));
      r.covered.forEach((c) => f.push('COVERED ' + c));
      errs.slice(0, 2).forEach((e) => f.push('JS ' + e));
      if (f.length) { bad++; lines.push('  ' + p + ': ' + f.join(' | ')); }
    } catch (e) { bad++; lines.push('  ' + p + ': FATAL ' + String(e).slice(0, 80)); }
  }
  console.log(`\n## ${s.label} ${s.w}x${s.h}` + (lines.length ? '' : '  — all clean'));
  lines.forEach((l) => console.log(l));
  await ctx.close();
}
await browser.close();
console.log('\n' + (bad ? bad + ' page/size combinations with findings' : 'all clean'));
