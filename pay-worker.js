/* ============================================================================
   PAY WORKER — a real checkout, on Cloudflare
   ============================================================================
   THIS IS A THIRD WORKER. IT IS NOT EITHER OF THE OTHER TWO.

     ai-worker.js           Gemini            needs GEMINI_API_KEY
     leaderboard-worker.js  accounts, scores  needs the DB KV binding
     pay-worker.js          THIS ONE          needs STRIPE_SECRET_KEY
                                              (and XENDIT_SECRET_KEY for
                                              the Indonesian methods)

   Deploying one of these at another one's address is what made every AI
   feature answer 500 last time. Give this its own worker name and its own
   route. Do not add the Stripe key to either of the others and do not add
   their bindings to this one.

   WHY THE CARD NEVER TOUCHES NOVACLIP

   pricing.html used to ask for a card number in its own form. That form was
   labelled a demo and did nothing, which was honest, but the shape of it was
   wrong and shipping the same shape with real processing behind it would have
   been a serious mistake:

     - a page that touches a PAN is in PCI DSS scope, and this one is a static
       file on GitHub Pages
     - a page that touches a PAN can leak one, through an npm dependency, an
       analytics tag, or a browser extension
     - the audience is 13-18 and the payer is a parent

   So the card details are entered on Stripe's own hosted page, on Stripe's
   domain, and NovaClip never sees them. This worker creates the Checkout
   Session and hands back a URL to redirect to. That is the whole client-side
   payment story.

   WHAT THE BROWSER MAY AND MAY NOT ASK FOR

   The browser sends a PLAN ID and a CURRENCY. It does not send a price. If it
   sent a price, somebody would send 0.01 — the amounts live in the table below
   and are looked up here, on the server, where they cannot be edited.

   WHAT STILL HAS TO BE DONE BY A HUMAN BEFORE MONEY MOVES

   Everything in DEPLOYING below. This file is complete and correct; it cannot
   be complete and LIVE, because going live needs a Stripe account that only
   the owner of this site can open. Until then /checkout answers 503 with a
   message saying exactly that, rather than pretending.

   ============================================================================
   DEPLOYING
   ============================================================================
     1  Make a Stripe account and finish the onboarding for real payments.
        Test mode works for everything below without that, using a key that
        starts sk_test_ and card 4242 4242 4242 4242.

     2  wrangler secret put STRIPE_SECRET_KEY        (paste the key)
        wrangler secret put STRIPE_WEBHOOK_SECRET    (see step 5)

        MAKE IT A RESTRICTED KEY. Stripe issues two kinds: a secret key (sk_)
        which can do everything the account can do, and a restricted key (rk_)
        which can do only what you tick. This worker calls exactly one resource
        — Checkout Sessions, create and retrieve — so the key it needs is a
        restricted key with:

            Checkout Sessions .................... Write
            everything else ...................... None

        That key cannot issue a refund, read a customer list, change a price or
        move a payout, which is the whole point: the blast radius of a leak is
        one checkout, not the business. Dashboard → Developers → API keys →
        Create restricted key.

        Start in test mode. A test key is the same shape with _test_ in it, and
        card 4242 4242 4242 4242 takes the whole flow end to end. Swap in the
        live key only once the webhook in step 5 is landing.

        The key is pasted into wrangler, which stores it encrypted on
        Cloudflare. It is never typed into a file in this repo, never sent to
        anybody, and never shown by /health — which reports only whether a key
        is present, which mode it is in, and whether it is restricted.

     3  Set SITE_ORIGIN in wrangler.toml [vars] to https://novaclip.org — this
        is where Stripe sends the buyer back. It is a var and not a secret
        because it is not one.

     4  wrangler deploy --name novaclip-pay
        Then in pricing.html set NC_PAY to that worker's URL.

     5  THE WEBHOOK. NOTHING IS SOLD WITHOUT IT: /checkout refuses to open on a
        live key until STRIPE_WEBHOOK_SECRET is set, because without it a
        buyer who closes the tab gets nothing and a cancelled plan never stops.

        Stripe dashboard -> Developers -> Webhooks -> Add endpoint:
            https://<this worker>/webhook
        with exactly these events:
            checkout.session.completed
            checkout.session.async_payment_succeeded
            invoice.paid
            customer.subscription.updated
            customer.subscription.deleted
            charge.refunded
            charge.dispute.created
        Stripe shows a signing secret (whsec_...). Then:
            wrangler secret put STRIPE_WEBHOOK_SECRET
        Press "Send test webhook" and look for a 200.

     5b CANCELLING. Stripe dashboard -> Settings -> Billing -> Customer portal:
        switch on "Cancel subscriptions" and "Update payment methods", then
        activate the LINK it offers (https://billing.stripe.com/p/login/...).
        Put it here as a plain variable:
            PORTAL_LINK = https://billing.stripe.com/p/login/...
        The page sends people there to cancel or change a card. They sign in
        with the email address they paid with, so no key and no permission is
        needed for it.

     6  Optional but wise: put the plan table below into Stripe as Products and
        Prices and swap price_data for a price ID. Then prices change in the
        dashboard instead of in a deploy.

     7  TAX (IVA / VAT). Off until you switch it on, because Stripe refuses a
        checkout that asks for tax on an account where Stripe Tax has not
        been set up, and a refused checkout is a lost sale.

        In Stripe: Settings -> Tax. Give it your business address, add your
        tax registration (Portugal), and choose a default product tax
        category for digital services. Then on THIS worker add a plain
        variable (not a secret):

            STRIPE_TAX = on

        From then on every checkout asks Stripe to work out the tax for the
        buyer's country and add it to the receipt.

        THE PRICE STAYS THE PRICE. The amounts in the table below are treated
        as INCLUDING tax: somebody who is shown 11.00 pays 11.00, and the tax
        is the part of that 11.00 that is not yours. That is how a price has
        to be shown to a consumer in the EU. If you would rather the tax were
        added on top (11.00 becomes 13.53 at 23%), set

            STRIPE_TAX_PRICES = exclusive

        and change the prices on pricing.html to say "plus tax", because a
        page that advertises 11.00 and charges 13.53 is the fraud the note
        above the plan table is about.

        /health says which of these is on.

     8  INDONESIAN PAYMENT METHODS (GoPay, OVO, DANA, ShopeePay, QRIS, bank
        virtual accounts) go through XENDIT, not Stripe. Stripe lists QRIS and
        GoPay only for businesses based in Indonesia, the US or Singapore, and
        not OVO, DANA or ShopeePay at all, so a Portuguese Stripe account cannot
        take them. Xendit can, in rupiah. Its own docs say Indonesian channels
        are not switched on by default for a business registered abroad: ask
        help@xendit.co to activate them for this account.

          wrangler secret put XENDIT_SECRET_KEY       (Dashboard -> Settings ->
                                                       API keys; test mode first)
          wrangler secret put XENDIT_CALLBACK_TOKEN   (Dashboard -> Settings ->
                                                       Webhooks, the verification
                                                       token)

        Then in Xendit's webhook settings point "Payment Session" events at
        https://<this worker>/webhook/xendit.

        These are ONE-TIME payments. Wallets like OVO and DANA cannot be charged
        again on a schedule the way a card can, so a monthly plan bought this
        way is paid in advance for one month (or one year on the Yearly tab)
        and is not renewed automatically. The grant carries how many days it
        bought; the account server counts them down. The pricing page says so
        before anybody pays.

        Optional: XENDIT_CHANNELS = OVO,DANA,SHOPEEPAY,QRIS,GOPAY,...  limits
        the hosted page to those channels. Left unset, Xendit shows every
        channel switched on for the account, which is the safer default: a
        channel named here that is not activated makes Xendit refuse the whole
        checkout.

        /health says whether this half is set up.
   ========================================================================== */

/* ---------------------------------------------------------------------------
   THE PLANS
   ---------------------------------------------------------------------------
   Amounts in the smallest unit of each currency — cents, pence, paise. Stripe
   wants them that way and floats and money do not mix.

   These mirror the six plans in pricing.html. If one changes, both change: a
   page that advertises 6.99 and charges 7.99 is fraud, not a bug.

   THE RUPIAH HAS TWO DECIMALS HERE EVEN THOUGH NOBODY USES THEM. Stripe
   counts IDR in hundredths like the euro (its own limit for it is written
   9,999,999,999.99), so Rp 189.000 is 18900000 below. Dropping the two
   zeros would charge Rp 1.890.
   ------------------------------------------------------------------------- */
/* Tax — step 7 in DEPLOYING. Two plain variables, read in one place. */
function taxOn(env) { return /^(on|true|1|yes)$/i.test(String((env && env.STRIPE_TAX) || '')); }
function taxInclusive(env) { return !/^exclusive$/i.test(String((env && env.STRIPE_TAX_PRICES) || '')); }

const PLANS = {
  family: {
    name: 'NovaClip Family Plus',
    mode: 'subscription',
    interval: 'month',
    price: { eur: 700, usd: 799, gbp: 599, cny: 4990, chf: 690, inr: 59900, bdt: 79900, idr: 11900000 }
  },
  tools: {
    name: 'NovaTools Creator',
    mode: 'subscription',
    interval: 'month',
    price: { eur: 1100, usd: 1299, gbp: 999, cny: 7990, chf: 1090, inr: 94900, bdt: 124900, idr: 18900000 }
  },
  bundle: {
    name: 'NovaClip Bundle',
    mode: 'subscription',
    interval: 'month',
    price: { eur: 1500, usd: 1699, gbp: 1299, cny: 10990, chf: 1490, inr: 129900, bdt: 169900, idr: 25900000 }
  },
  basic: {
    name: 'Creator Course — Basic',
    mode: 'payment',
    price: { eur: 2499, usd: 2799, gbp: 2199, cny: 19900, chf: 2490, inr: 199900, bdt: 279900, idr: 42900000 }
  },
  advanced: {
    name: 'Creator Course — Advanced',
    mode: 'payment',
    price: { eur: 4999, usd: 5499, gbp: 4499, cny: 39900, chf: 4990, inr: 399900, bdt: 549900, idr: 84900000 }
  },
  master: {
    name: 'Creator Course — Master',
    mode: 'payment',
    price: { eur: 9999, usd: 10999, gbp: 8999, cny: 79900, chf: 9990, inr: 799900, bdt: 1099900, idr: 169900000 }
  }
};

/* ---------------------------------------------------------------------------
   THE AI TIER SURCHARGE
   ---------------------------------------------------------------------------
   pricing.html asks which AI the subscription comes with before it sends
   anybody to Stripe, and the two paid tiers raise the monthly figure. The
   amounts live HERE and not there, for the same reason every other amount
   does: the browser sends a tier id, this file decides what it costs. A page
   that could send its own surcharge is a page that could send 0.01.

   These mirror the three tiers in pricing.html. If one changes, both change —
   a page that advertises +2.99 and charges +3.99 is fraud, not a bug.

   basic is zero and adds no line at all, which is the point of it: the plan
   costs what the plan costs. Pro's surcharge is deliberately the same row as
   the Family plan's price, an amount this table has already been using.
   ------------------------------------------------------------------------- */
const AI_TIERS = {
  basic:   { name: 'Basic AI', price: null },
  premium: { name: 'Premium AI',
             price: { eur: 299, usd: 349, gbp: 259, cny: 2129, chf: 295, inr: 25900, bdt: 34900, idr: 4900000 } },
  pro:     { name: 'Pro AI',
             price: { eur: 699, usd: 799, gbp: 599, cny: 4990, chf: 690, inr: 59900, bdt: 79900, idr: 11900000 } }
};

/* Stripe will not take a subscription in every currency in every account, and
   zero-decimal currencies behave differently again. Keeping the list explicit
   means an unsupported one fails here with a sentence rather than at Stripe
   with a stack trace. */
const CURRENCIES = ['eur', 'usd', 'gbp', 'cny', 'chf', 'inr', 'bdt', 'idr'];

/* The site and nobody else. ALLOW_ORIGINS adds a local copy for testing. */
const SITE = 'https://novaclip.org';
function originOk(env, o) {
  return o === SITE || o === 'https://www.novaclip.org' ||
    String((env && env.ALLOW_ORIGINS) || '').split(',').map((x) => x.trim()).filter(Boolean).includes(o);
}
const CORS = {
  'Access-Control-Allow-Origin': SITE,
  'Vary': 'Origin',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS }
  });
}

/* ---------------------------------------------------------------------------
   WHO MAY OPEN A CHECKOUT, AND HOW OFTEN
   ---------------------------------------------------------------------------
   /checkout used to open a session for anybody, as many as they liked, on a
   live key. Now it takes a TICKET: the accounts worker makes one for a
   signed-in account and signs it with GRANT_SECRET, which this worker also
   has, so a made-up one is refused here without asking anybody. It also means
   there is always an account for the money to buy something for.
   ------------------------------------------------------------------------- */
async function goodTicket(env, t) {
  const m = /^tkt_([a-z0-9]{8,10}[a-z0-9]{20})([0-9a-f]{32})$/.exec(String(t || ''));
  if (!m || !env.GRANT_SECRET) return false;
  const made = parseInt(m[1].slice(0, -20), 36);
  if (!(made > Date.now() - 86400000 && made < Date.now() + 600000)) return false;      /* start within a day */
  const want = (await hmacHex(env.GRANT_SECRET, 'ticket|' + m[1])).slice(0, 32);
  let d = 0;
  for (let i = 0; i < 32; i++) d |= want.charCodeAt(i) ^ m[2].charCodeAt(i);
  return d === 0;
}
/* Per isolate, which is enough here: a ticket already limits who. */
const SEEN = new Map();
function tooMany(key, most, ms) {
  const now = Date.now(), t = SEEN.get(key);
  if (SEEN.size > 5000) for (const [k, x] of SEEN) if (x.until < now) SEEN.delete(k);
  if (!t || t.until < now) { SEEN.set(key, { n: 1, until: now + ms }); return false; }
  return ++t.n > most;
}
/* The reason this checkout may not open, or null. */
async function checkoutBar(request, env, body) {
  if (!env.GRANT_URL || !env.GRANT_SECRET) {
    return json({ error: 'not_configured', message: 'Payments are paused: this worker cannot switch on what is bought '
      + '(GRANT_URL and GRANT_SECRET). Nothing was charged.' }, 503);
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (tooMany('ip:' + ip, 20, 600000)) return json({ error: 'slow_down', message: 'Too many checkouts from this connection. Wait ten minutes.' }, 429);
  if (!(await goodTicket(env, body && body.ticket))) {
    return json({ error: 'sign_in_first', message: 'We could not tell which NovaClip account this is for, so nothing was charged. Reload the page and try again.' }, 401);
  }
  if (tooMany('t:' + body.ticket, 8, 86400000)) return json({ error: 'slow_down', message: 'Too many tries. Reload the page and start again.' }, 429);
  return null;
}

export default {
  async fetch(request, env) {
    const res = await route(request, env);
    const o = request.headers.get('Origin');
    if (o && o !== SITE && originOk(env, o)) { try { res.headers.set('Access-Control-Allow-Origin', o); } catch (e) {} }
    return res;
  }
};

async function route(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    /* Browsers name the page that is asking. Stripe and Xendit are not
       browsers and sign what they send instead. */
    const from = request.headers.get('Origin');
    if (from && !originOk(env, from) && url.pathname !== '/health') return json({ error: 'wrong_site' }, 403);

    if (url.pathname === '/health') {
      /* Deliberately says whether the key is present and never what it is.
         The whole reason this worker exists is that the key is not in the
         browser; echoing it from a health check would undo that. */
      return json({
        ok: true,
        /* USABLE, NOT MERELY PRESENT. This reported true for a placeholder
           that happened to be non-empty, so the one line anybody reads to
           check a deploy said the worker was configured while /checkout
           could only ever return a Stripe 401. keyKind and mode below say
           what is wrong with it; this says whether it can be used. */
        configured: stripeKeyOK(env.STRIPE_SECRET_KEY),
        webhook: !!env.STRIPE_WEBHOOK_SECRET,
        selling: sellable(env) || 'on',
        portal: portalLink(env) ? 'ready' : 'not set — people cannot cancel by themselves; see step 5b',
        /* Both prefixes, because the key this should be given is a RESTRICTED
           one. Stripe's own advice is a restricted key (rk_) over a secret key
           (sk_) wherever possible: it carries only the permissions you tick,
           so a leaked one cannot refund, read customers or move a payout — it
           can do the one job this worker has. The two prefixes are otherwise
           interchangeable in use, and matching only sk_ here reported a
           perfectly good rk_ key as "unset", which reads as a broken deploy
           and invites somebody to replace a restricted key with a full one. */
        mode: /^[sr]k_live_/.test(env.STRIPE_SECRET_KEY || '') ? 'live'
            : /^[sr]k_test_/.test(env.STRIPE_SECRET_KEY || '') ? 'test' : 'unset',
        keyKind: /^rk_/.test(env.STRIPE_SECRET_KEY || '') ? 'restricted'
               : /^sk_/.test(env.STRIPE_SECRET_KEY || '') ? 'secret — a restricted key (rk_) is safer'
               : 'none',
        /* Granting needs both halves: somewhere to call and a secret to sign
           with. Reported together because one without the other is the state
           that looks configured and silently never grants. */
        grant: (env.GRANT_URL && env.GRANT_SECRET) ? 'ready'
             : !env.GRANT_URL && !env.GRANT_SECRET ? 'not set — the return page grants on the device only'
             : env.GRANT_URL ? 'HALF SET — GRANT_URL without GRANT_SECRET, so nothing will be granted'
             : 'HALF SET — GRANT_SECRET without GRANT_URL, so nothing will be granted',
        /* Whether checkouts ask Stripe to work out tax — see step 7. */
        tax: taxOn(env)
          ? 'on — prices ' + (taxInclusive(env) ? 'include tax (the buyer pays the price shown)' : 'have tax added on top')
          : 'off — set the variable STRIPE_TAX = on once Stripe Tax is set up in the dashboard',
        /* The Indonesian half — step 8. Present and shaped like a key, never
           the key itself. */
        local: xenditKeyOK(env.XENDIT_SECRET_KEY),
        localMode: /^xnd_production_/.test(env.XENDIT_SECRET_KEY || '') ? 'live'
                 : /^xnd_development_/.test(env.XENDIT_SECRET_KEY || '') ? 'test'
                 : env.XENDIT_SECRET_KEY ? 'unrecognised' : 'unset',
        localWebhook: !!env.XENDIT_CALLBACK_TOKEN,
        plans: Object.keys(PLANS)
      });
    }

    if (url.pathname === '/checkout' && request.method === 'POST') return checkout(request, env);
    if (url.pathname === '/verify' && request.method === 'GET') return verify(url, env);
    if (url.pathname === '/webhook' && request.method === 'POST') return webhook(request, env);
    if (url.pathname === '/checkout/local' && request.method === 'POST') return checkoutLocal(request, env);
    if (url.pathname === '/verify/local' && request.method === 'GET') return verifyLocal(url, env);
    if (url.pathname === '/webhook/xendit' && request.method === 'POST') return webhookXendit(request, env);

    if (url.pathname === '/portal' && request.method === 'GET') {
      const link = portalLink(env);
      return link ? json({ url: link })
        : json({ error: 'not_configured', message: 'The page for managing a plan is not set up yet. Write to novacliptools@gmail.com and it will be cancelled for you.' }, 503);
    }

    return json({ error: 'Not found' }, 404);
}

function portalLink(env) {
  const l = String((env && env.PORTAL_LINK) || '');
  return /^https:\/\/billing\.stripe\.com\/p\/login\/[\w-]+$/.test(l) ? l : '';
}
/* '' when selling is fine, else why it is not. Live only: test mode is where
   the webhook gets set up. */
function sellable(env) {
  if (/_live_/.test(env.STRIPE_SECRET_KEY || '') && !env.STRIPE_WEBHOOK_SECRET) {
    return 'PAUSED — live key without STRIPE_WEBHOOK_SECRET. See step 5.';
  }
  return '';
}

/* ---------------------------------------------------------------------------
   POST /checkout   { plan, currency, email? }  ->  { url }
   ------------------------------------------------------------------------- */
/* PRESENT IS NOT THE SAME AS VALID, AND THE DIFFERENCE SHOWS UP AT THE TILL.

   This used to ask only whether the key was non-empty. A placeholder is
   non-empty — the setup notes said to store `<the Stripe key>` and that exact
   text, angle brackets and all, is what reached the worker on the first real
   deploy. It sailed through the check, /checkout called Stripe with it, and
   Stripe answered 401. So the failure surfaced as a payment error at the
   moment a parent pressed Pay, rather than as a configuration error at the
   moment somebody could still fix it.

   Every Stripe key begins sk_ or rk_ followed by test_ or live_. Nothing else
   is one, so nothing else is worth a round trip to Stripe to find out. */
const stripeKeyOK = (k) => /^[sr]k_(test|live)_[A-Za-z0-9]/.test(k || '');

/* HMAC-SHA256 as lowercase hex. Used to sign a grant for the server worker,
   which verifies it with the identical function over the identical string —
   the two must stay byte for byte the same or every grant is refused. Separate
   from the Stripe signature check further down, which verifies rather than
   signs and has its own constant-time compare to do. */
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(msg)));
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function checkout(request, env) {
  if (!stripeKeyOK(env.STRIPE_SECRET_KEY)) {
    return json({
      error: 'not_configured',
      message: env.STRIPE_SECRET_KEY
        ? 'Payments are not switched on yet. The value set as STRIPE_SECRET_KEY on the ' +
          'payment worker is not a Stripe key — a real one starts sk_ or rk_ followed by ' +
          'test_ or live_. Check /health, which reports its shape without revealing it.'
        : 'Payments are not switched on yet. The Stripe key has not been set on the ' +
          'payment worker, so nothing can be charged — see DEPLOYING in pay-worker.js.'
    }, 503);
  }

  if (sellable(env)) {
    return json({ error: 'not_configured', message: 'Payments are paused for a moment while we finish setting them up. Nothing was charged.' }, 503);
  }

  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  const bar = await checkoutBar(request, env, body);
  if (bar) return bar;

  /* A CART, NOT A PLAN.
     This took one plan id and nothing else, so a cart with a certificate and a
     subscription in it could not be paid for at all — the page gave up before
     it called, with "Could not work out which plan this is", on a cart the
     buyer had filled correctly.

     A Checkout Session is ONE mode. Stripe has no session that is part
     subscription and part one-off purchase, so a mixed cart is genuinely two
     sessions and no amount of code here makes it one. What this can do, and
     now does, is take any number of items that share a mode: three
     certificates are one checkout. A mixed cart is refused by name, so the
     page can say which half to buy first instead of guessing. */
  const want = Array.isArray(body.items) && body.items.length
    ? body.items
    : [{ plan: body.plan, qty: 1 }];
  if (want.length > 20) return json({ error: 'too_many_items' }, 400);

  const lines = [];
  for (const it of want) {
    const p = PLANS[String((it && it.plan) || '')];
    if (!p) return json({ error: 'unknown_plan', detail: String((it && it.plan) || '') }, 400);
    const qty = Math.min(Math.max(parseInt(it.qty, 10) || 1, 1), 20);
    lines.push({ id: String(it.plan), plan: p, qty });
  }
  const modes = [...new Set(lines.map((l) => l.plan.mode))];
  if (modes.length > 1) {
    return json({
      error: 'mixed_cart',
      message: 'A subscription and a one-time purchase cannot go through the same Stripe '
             + 'checkout — Stripe sessions are one or the other. Buy them one after the other.'
    }, 400);
  }
  /* Two subscriptions on different intervals are the same problem one level
     down: one session bills on one cycle. */
  if (lines[0].plan.mode === 'subscription'
      && [...new Set(lines.map((l) => l.plan.interval))].length > 1) {
    return json({ error: 'mixed_interval',
      message: 'A monthly and a yearly plan bill on different cycles and cannot share one checkout.' }, 400);
  }
  const plan = lines[0].plan;

  const currency = String(body.currency || 'eur').toLowerCase();
  if (!CURRENCIES.includes(currency)) return json({ error: 'unsupported_currency' }, 400);

  /* Every item, not just the first. This checked one price and then priced
     the whole cart, so a currency that one plan happens to carry and another
     does not would have sent Stripe a line with no amount. */
  const missing = lines.filter((l) => !l.plan.price[currency]).map((l) => l.id);
  if (missing.length) return json({ error: 'no_price_for_currency', detail: missing.join(',') }, 400);

  /* MONTHLY OR YEARLY. The page has a Yearly switch — "2 months free", ten
     times the monthly figure once a year — and it never told this worker
     which one had been chosen. Every subscription was created monthly at the
     monthly price, so somebody who was shown 110.00 a year arrived at Stripe
     to be asked for 11.00 a month. Stripe's page said so, which is the only
     reason it was not worse; it was still not what they had picked.
     The arithmetic is the page's: a year is ten months. Only a subscription
     has a cycle, and anything but "year" is a month. */
  const yearly = plan.mode === 'subscription' && String(body.cycle || '').toLowerCase() === 'year';
  const times = yearly ? 10 : 1;

  const origin = env.SITE_ORIGIN || 'https://novaclip.org';

  /* Stripe's API is form-encoded, not JSON. The bracket notation is how nested
     objects are expressed in it. */
  const form = new URLSearchParams();
  form.set('mode', plan.mode);
  form.set('success_url', `${origin}/pay-return.html?session_id={CHECKOUT_SESSION_ID}`);
  form.set('cancel_url', `${origin}/pricing.html?checkout=cancelled`);
  /* One line per item, priced here and not by the browser. The amounts come
     from the table above in every case, so a cart that says 0.01 on the way
     in is still charged the real price. */
  lines.forEach((l, i) => {
    const a = l.plan.price[currency] * (l.plan.mode === 'subscription' ? times : 1);
    form.set(`line_items[${i}][quantity]`, String(l.qty));
    form.set(`line_items[${i}][price_data][currency]`, currency);
    form.set(`line_items[${i}][price_data][unit_amount]`, String(a));
    form.set(`line_items[${i}][price_data][product_data][name]`, l.plan.name);
    if (taxOn(env)) form.set(`line_items[${i}][price_data][tax_behavior]`, taxInclusive(env) ? 'inclusive' : 'exclusive');
    if (l.plan.mode === 'subscription') {
      form.set(`line_items[${i}][price_data][recurring][interval]`, yearly ? 'year' : l.plan.interval);
    }
  });

  /* THE AI TIER, AS ITS OWN RECURRING LINE.
     A separate line rather than an adjusted plan price, so the buyer sees on
     Stripe's own page what the plan costs and what the AI costs — the same two
     numbers the checkout showed them, rather than one total they have to take
     on trust. Only on a subscription, and only above basic: a certificate has
     no monthly AI and basic adds nothing.

     An unknown tier id is treated as basic rather than refused. The checkout
     only ever sends one of three strings, so anything else is a stale tab or
     somebody poking at the endpoint, and neither is worth failing a payment
     over — it just does not get the upgrade it did not pay for. */
  const tierId = String((body && body.aiTier) || 'basic').toLowerCase();
  const tier = AI_TIERS[tierId] || AI_TIERS.basic;
  let tierCharged = 'basic';
  if (plan.mode === 'subscription' && tier.price) {
    const amount = tier.price[currency];
    if (amount) {
      const i = lines.length;
      form.set(`line_items[${i}][quantity]`, '1');
      form.set(`line_items[${i}][price_data][currency]`, currency);
      form.set(`line_items[${i}][price_data][unit_amount]`, String(amount * times));
      form.set(`line_items[${i}][price_data][product_data][name]`, tier.name);
      if (taxOn(env)) form.set(`line_items[${i}][price_data][tax_behavior]`, taxInclusive(env) ? 'inclusive' : 'exclusive');
      form.set(`line_items[${i}][price_data][recurring][interval]`, yearly ? 'year' : plan.interval);
      tierCharged = tierId;
    }
    /* No amount in this currency: the plan still sells, at basic. Refusing the
       whole checkout over an upgrade would lose the sale as well as the
       upgrade, and tierCharged staying 'basic' is what the webhook grants. */
  }
  /* The webhook grants what this names, so it names all of them. The first is
     kept under `plan` as well because that is the key the grant call and the
     return page already read. */
  form.set('metadata[plan]', lines[0].id);
  /* What the AI tier actually got charged, not what was asked for. The webhook
     grants from this, so a tier that fell back to basic for want of a price in
     this currency grants basic — the record says what was paid, which is the
     only thing it is safe to grant from. */
  form.set('metadata[ai_tier]', tierCharged);
  if (plan.mode === 'subscription') form.set('metadata[cycle]', yearly ? 'year' : 'month');
  form.set('metadata[plans]', lines.map((l) => l.id).join(','));
  /* THE ONLY THING ABOUT THE BUYER THAT GOES TO STRIPE. A random string the
     accounts worker made a moment ago; it buys nothing and opens nothing. */
  const ticket = String(body.ticket);
  form.set('metadata[nc_ticket]', ticket);
  form.set('client_reference_id', ticket);
  /* The same on the subscription itself: renewals and cancellations are about
     the subscription and never mention this checkout. */
  if (plan.mode === 'subscription') {
    form.set('subscription_data[metadata][nc_ticket]', ticket);
    form.set('subscription_data[metadata][plans]', lines.map((l) => l.id).join(','));
    form.set('subscription_data[metadata][ai_tier]', tierCharged);
  }
  /* An email is optional. If one is given Stripe prefills it and sends the
     receipt there; if not, Stripe asks. Either way it is Stripe holding it. */
  if (body.email && /.+@.+\..+/.test(String(body.email))) {
    form.set('customer_email', String(body.email).slice(0, 200));
  }
  form.set('allow_promotion_codes', 'true');
  /* Card details are collected by Stripe, on Stripe's page. Apple Pay and
     Google Pay come along automatically wherever the buyer's device offers
     them, which is most of the point of using the hosted page. */
  form.set('billing_address_collection', 'auto');
  /* Tax, when it has been switched on (step 7). Stripe works it out from
     where the buyer is; 'auto' above already lets its page ask for as much
     of an address as that needs. */
  if (taxOn(env)) form.set('automatic_tax[enabled]', 'true');

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: form
  });

  const out = await res.json();
  if (!res.ok) {
    /* Stripe's message is safe to pass on — it describes the request, not the
       account — and it is far more useful than "payment failed". */
    return json({ error: 'stripe', message: (out.error && out.error.message) || 'Stripe refused the request.' },
                res.status);
  }
  return json({ url: out.url, id: out.id });
}

/* ---------------------------------------------------------------------------
   GET /verify?session_id=...  ->  { paid, plan, plans }
   ---------------------------------------------------------------------------
   For the return page, so it can say "thank you" truthfully. It asks Stripe
   rather than trusting the query string, because a query string is typed by
   whoever is looking at it.

   This is a convenience, NOT the source of truth. The webhook below is.
   ------------------------------------------------------------------------- */
async function verify(url, env) {
  if (!stripeKeyOK(env.STRIPE_SECRET_KEY)) return json({ error: 'not_configured' }, 503);
  const id = url.searchParams.get('session_id') || '';
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return json({ error: 'bad_session_id' }, 400);

  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}`, {
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` }
  });
  const s = await res.json();
  if (!res.ok) return json({ error: 'stripe', message: (s.error && s.error.message) || '' }, res.status);

  return json({
    /* PAID, not "complete". A session is complete as soon as the form is
       finished, and a bank payment can still fail days after that. */
    paid: isPaid(s),
    waiting: s.status === 'complete' && !isPaid(s),
    plan: (s.metadata && s.metadata.plan) || null,
    plans: plansOf(s.metadata),
    ai_tier: (s.metadata && s.metadata.ai_tier) || 'basic',
    /* The buyer's email used to be here, readable by anybody with the
       session's id. The page does not need it: Stripe sends the receipt. */
    amount: s.amount_total,
    currency: s.currency
  });
}

/* ---------------------------------------------------------------------------
   POST /webhook
   ---------------------------------------------------------------------------
   The source of truth. A buyer who pays and then closes the tab never loads
   the return page, and their entitlement has to work anyway.

   The signature is checked before anything else. An unverified webhook body is
   just a POST from a stranger claiming somebody paid.
   ------------------------------------------------------------------------- */
async function webhook(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return json({ error: 'not_configured' }, 503);

  const sig = request.headers.get('stripe-signature') || '';
  const raw = await request.text();

  const ok = await verifySignature(raw, sig, env.STRIPE_WEBHOOK_SECRET);
  if (!ok) return json({ error: 'bad_signature' }, 400);

  let event;
  try { event = JSON.parse(raw); } catch (e) { return json({ error: 'bad_json' }, 400); }

  /* NovaClip's accounts live in the accounts worker's KV, and this worker has
     no binding to it, on purpose: it holds a payment key. It asks instead,
     with a signed call that can switch plans on and off and nothing else.

     IF THE ASKING FAILS, SAY SO TO STRIPE. This used to answer 200 whatever
     happened, so a grant lost to a bad minute was lost for good. A 500 makes
     Stripe send the event again, for up to three days, and the accounts
     worker counts the same event once. */
  const note = meaningOf(event);
  if (!note) return json({ received: true });
  const told = await tellAccounts(env, note);
  console.log('stripe', event.type, event.id, note.kind, note.plans.join(','), told.status, told.text);
  return told.ok ? json({ received: true }) : json({ error: 'not_delivered' }, 500);
}

const GRACE = 3 * 86400000;                 /* a renewal that is retried over a weekend is not a cancellation */
function isPaid(s) { return s.payment_status === 'paid' || s.payment_status === 'no_payment_required'; }
function plansOf(m) {
  return String((m && (m.plans || m.plan)) || '').split(',').map((x) => x.trim()).filter((x) => PLANS[x]);
}
const idOf = (x) => (typeof x === 'string' ? x : (x && x.id) || '');

/* One Stripe event as a sentence for the accounts worker, or null when it
   changes nothing. The shapes differ between Stripe's API versions — where an
   invoice keeps its subscription, where a subscription keeps its period — so
   both places are looked in. */
function meaningOf(event) {
  const o = (event.data && event.data.object) || {}, at = (Number(event.created) || 0) * 1000;
  const say = (kind, meta, src, until) => ({ kind, event: event.id, at, ticket: (meta && meta.nc_ticket) || '',
    plans: plansOf(meta), ai_tier: (meta && meta.ai_tier) || '', src, until: until || 0 });

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    if (!isPaid(o) || !plansOf(o.metadata).length) return null;
    /* Until the first invoice says exactly when, a period and the grace. */
    const until = o.mode === 'subscription'
      ? (at || Date.now()) + ((o.metadata || {}).cycle === 'year' ? 366 : 31) * 86400000 + GRACE : 0;
    return say('paid', o.metadata, { sub: idOf(o.subscription), pi: idOf(o.payment_intent), cus: idOf(o.customer) }, until);
  }
  if (event.type === 'invoice.paid') {
    const d = (o.parent && o.parent.subscription_details) || o.subscription_details || {};
    const sub = idOf(o.subscription) || idOf(d.subscription);
    if (!sub) return null;
    const ends = ((o.lines && o.lines.data) || []).map((l) => Number(l.period && l.period.end) || 0);
    const end = Math.max(0, ...ends);
    if (!end) return null;
    return say('paid', d.metadata, { sub, pi: idOf(o.payment_intent), cus: idOf(o.customer) }, end * 1000 + GRACE);
  }
  if (event.type === 'customer.subscription.updated') {
    const src = { sub: o.id, cus: idOf(o.customer) };
    if (['canceled', 'unpaid', 'incomplete_expired', 'paused'].includes(o.status)) return say('end', o.metadata, src);
    if (!['active', 'trialing'].includes(o.status)) return null;     /* past_due: Stripe is still trying */
    const items = (o.items && o.items.data) || [];
    const end = Number(o.current_period_end) || Math.max(0, ...items.map((x) => Number(x.current_period_end) || 0));
    if (!end) return null;
    return say('paid', o.metadata, src, end * 1000 + (o.cancel_at_period_end || o.cancel_at ? 0 : GRACE));
  }
  if (event.type === 'customer.subscription.deleted') return say('end', o.metadata, { sub: o.id, cus: idOf(o.customer) });
  /* The whole amount back is the end of it. Part of it is not. */
  if (event.type === 'charge.refunded') return o.refunded === true ? say('end', null, { pi: idOf(o.payment_intent), cus: idOf(o.customer) }) : null;
  if (event.type === 'charge.dispute.created') return idOf(o.payment_intent) ? say('end', null, { pi: idOf(o.payment_intent) }) : null;
  return null;
}

async function tellAccounts(env, note) {
  if (!env.GRANT_URL || !env.GRANT_SECRET) return { ok: false, status: 0, text: 'GRANT_URL or GRANT_SECRET missing' };
  const p = JSON.stringify({ ...note, ts: Date.now() });
  try {
    const r = await fetch(String(env.GRANT_URL).replace(/\/+$/, '') + '/entitlement/sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ p, sig: await hmacHex(env.GRANT_SECRET, 'sync|' + p) })
    });
    return { ok: r.ok, status: r.status, text: (await r.text()).slice(0, 120) };
  } catch (e) { return { ok: false, status: 0, text: String(e).slice(0, 120) }; }
}

/* Stripe signs with HMAC-SHA256 over "timestamp.body". Web Crypto is available
   in a Worker, so this needs no library.

   The timestamp check is not decoration: without it a captured webhook can be
   replayed for ever, and it stays valid because the signature is still good. */
async function verifySignature(payload, header, secret) {
  const parts = Object.fromEntries(
    header.split(',').map((kv) => kv.split('=').map((s) => s.trim()))
  );
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(t));
  if (!Number.isFinite(age) || age > 300) return false;      // five minutes

  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');

  /* Constant-time compare. A === on a MAC leaks how much of it was right, one
     byte at a time, to anybody willing to send enough requests. */
  if (hex.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ v1.charCodeAt(i);
  return diff === 0;
}

/* ============================================================================
   INDONESIAN METHODS, THROUGH XENDIT — step 8 in DEPLOYING
   ============================================================================
   GoPay, OVO, DANA, ShopeePay, QRIS and bank virtual accounts, in rupiah, on
   Xendit's own hosted page. Same rules as the Stripe half above: the browser
   sends plan ids and never an amount, and NovaClip never sees how the buyer
   paid beyond the fact that they did.

   Uses Xendit's Payment Sessions API (POST /sessions, session_type PAY, mode
   PAYMENT_LINK), which its docs recommend over the older /v2/invoices. */
const XENDIT_API = 'https://api.xendit.co';

/* Shaped like a key, not merely present: the same lesson as stripeKeyOK. A
   placeholder with angle brackets in it is non-empty too. */
const xenditKeyOK = (k) => typeof k === 'string' && k.length >= 20 && /^[A-Za-z0-9_]+$/.test(k);

function xenditAuth(env) {
  /* HTTP Basic, the secret key as the user name and no password. */
  return 'Basic ' + btoa(env.XENDIT_SECRET_KEY + ':');
}

/* How long a plan bought this way lasts. A wallet payment is one payment, so
   a subscription plan is bought a period at a time. A year is paid at ten
   months, as on the Yearly tab. */
function prepaidDays(cycle) { return cycle === 'year' ? 365 : 30; }

async function checkoutLocal(request, env) {
  if (!xenditKeyOK(env.XENDIT_SECRET_KEY)) {
    return json({ error: 'not_configured',
      message: 'Indonesian payment methods are not switched on yet: XENDIT_SECRET_KEY is not set '
             + 'on the payment worker. See step 8 of DEPLOYING in pay-worker.js.' }, 503);
  }
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }

  const bar = await checkoutBar(request, env, body);
  if (bar) return bar;
  const want = Array.isArray(body.items) && body.items.length ? body.items : [{ plan: body.plan, qty: 1 }];
  if (want.length > 20) return json({ error: 'too_many_items' }, 400);
  const lines = [];
  for (const it of want) {
    const p = PLANS[String((it && it.plan) || '')];
    if (!p) return json({ error: 'unknown_plan', detail: String((it && it.plan) || '') }, 400);
    if (!p.price.idr) return json({ error: 'no_price_for_currency', detail: String(it.plan) }, 400);
    lines.push({ id: String(it.plan), plan: p, qty: Math.min(Math.max(parseInt(it.qty, 10) || 1, 1), 20) });
  }
  /* One payment could carry both kinds, but the grant below names one plan,
     as the Stripe half does — so the same rule, the same sentence. */
  if (new Set(lines.map((l) => l.plan.mode)).size > 1) {
    return json({ error: 'mixed_cart',
      message: 'A plan and a one-time purchase have to be paid for separately. Buy them one after the other.' }, 400);
  }
  const sub = lines[0].plan.mode === 'subscription';
  const cycle = sub && String(body.cycle || '').toLowerCase() === 'year' ? 'year' : 'month';
  const times = sub && cycle === 'year' ? 10 : 1;

  /* Rupiah has no smaller unit in use, and Xendit takes whole rupiah. The
     table above keeps IDR in hundredths for Stripe, so divide by 100 here —
     forgetting this would charge a hundred times the price. */
  let amount = 0;
  const names = [];
  for (const l of lines) {
    amount += (l.plan.price.idr / 100) * (sub ? times : 1) * l.qty;
    names.push(l.plan.name + (l.qty > 1 ? ' x' + l.qty : ''));
  }
  const tierId = String(body.aiTier || 'basic').toLowerCase();
  const tier = AI_TIERS[tierId] || AI_TIERS.basic;
  let tierCharged = 'basic';
  if (sub && tier.price && tier.price.idr) {
    amount += (tier.price.idr / 100) * times;
    names.push(tier.name);
    tierCharged = tierId;
  }
  amount = Math.round(amount);
  if (!(amount > 0)) return json({ error: 'bad_amount' }, 400);

  const origin = env.SITE_ORIGIN || 'https://novaclip.org';
  const rnd = [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const ref = 'nc_' + Date.now().toString(36) + '_' + rnd;
  const metadata = { plan: lines[0].id, plans: lines.map((l) => l.id).join(','), ai_tier: tierCharged };
  if (sub) { metadata.cycle = cycle; metadata.days = String(prepaidDays(cycle)); }
  metadata.nc_ticket = String(body.ticket);

  const req = {
    reference_id: ref,
    session_type: 'PAY',
    mode: 'PAYMENT_LINK',
    amount: amount,
    currency: 'IDR',
    country: 'ID',
    description: (names.join(', ') + (sub ? (cycle === 'year' ? ' — 1 tahun / 1 year' : ' — 1 bulan / 1 month') : '')).slice(0, 1000),
    locale: String(body.lang || '').toLowerCase() === 'id' ? 'id' : 'en',
    success_return_url: origin + '/pay-return.html?via=local',
    cancel_return_url: origin + '/pricing.html?checkout=cancelled',
    /* Longer than the 30-minute default: a teenager asking a parent to open
       their banking app can take a while. */
    expires_at: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    metadata: metadata
  };
  const ch = String(env.XENDIT_CHANNELS || '').split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
  if (ch.length) req.allowed_payment_channels = ch;

  const res = await fetch(XENDIT_API + '/sessions', {
    method: 'POST',
    headers: { Authorization: xenditAuth(env), 'Content-Type': 'application/json' },
    body: JSON.stringify(req)
  });
  let out = {};
  try { out = await res.json(); } catch (e) {}
  if (!res.ok || !out.payment_link_url) {
    return json({ error: 'xendit', message: out.message || out.error_code || 'Xendit refused the request.' },
                res.ok ? 502 : res.status);
  }
  return json({ url: out.payment_link_url, id: out.payment_session_id });
}

/* Asks Xendit, never the address bar. The webhook below is the source of
   truth; this is for the return page's "thank you". */
async function getSession(env, id) {
  const r = await fetch(XENDIT_API + '/sessions/' + encodeURIComponent(id), { headers: { Authorization: xenditAuth(env) } });
  let s = {};
  try { s = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, s };
}

async function verifyLocal(url, env) {
  if (!xenditKeyOK(env.XENDIT_SECRET_KEY)) return json({ error: 'not_configured' }, 503);
  const id = url.searchParams.get('id') || '';
  if (!/^ps-[A-Za-z0-9]{8,60}$/.test(id)) return json({ error: 'bad_session_id' }, 400);
  const { ok, status, s } = await getSession(env, id);
  if (!ok) return json({ error: 'xendit', message: s.message || '' }, status);
  const m = s.metadata || {};
  return json({
    paid: s.status === 'COMPLETED',
    status: s.status || null,
    plan: m.plan || null,
    plans: plansOf(m),
    ai_tier: m.ai_tier || 'basic',
    cycle: m.cycle || null,
    days: parseInt(m.days, 10) || null,
    /* In hundredths, like the Stripe half, so the return page formats both
       the same way. */
    amount: typeof s.amount === 'number' ? Math.round(s.amount * 100) : null,
    currency: 'idr'
  });
}

/* Xendit sends the verification token from its dashboard in x-callback-token.
   Compared in constant time, as the Stripe signature is. */
async function webhookXendit(request, env) {
  if (!env.XENDIT_CALLBACK_TOKEN || !xenditKeyOK(env.XENDIT_SECRET_KEY)) return json({ error: 'not_configured' }, 503);
  const got = request.headers.get('x-callback-token') || '';
  const want = String(env.XENDIT_CALLBACK_TOKEN);
  let diff = got.length ^ want.length;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i % (got.length || 1));
  if (diff !== 0) return json({ error: 'bad_token' }, 401);

  let event;
  try { event = await request.json(); } catch (e) { return json({ error: 'bad_json' }, 400); }
  if (!event || event.event !== 'payment_session.completed') return json({ received: true });

  const id = String((event.data && event.data.payment_session_id) || '');
  if (!/^ps-[A-Za-z0-9]{8,60}$/.test(id)) return json({ received: true });
  /* The body said it was paid; ask Xendit whether it was, and read the plan
     from Xendit's copy rather than from the body. */
  const { ok, s } = await getSession(env, id);
  if (!ok) return json({ error: 'try_again' }, 500);
  if (s.status !== 'COMPLETED') { console.log('xendit: not completed', id); return json({ received: true }); }
  const m = s.metadata || {}, days = parseInt(m.days, 10) || 0;
  if (!plansOf(m).length) return json({ received: true });
  const told = await tellAccounts(env, { kind: days ? 'prepaid' : 'paid', event: id, at: Date.now(), ticket: m.nc_ticket || '',
    plans: plansOf(m), ai_tier: m.ai_tier || '', src: { pi: id }, until: 0, ...(days ? { days } : {}) });
  console.log('xendit', id, plansOf(m).join(','), days, told.status, told.text);
  return told.ok ? json({ received: true }) : json({ error: 'not_delivered' }, 500);
}
