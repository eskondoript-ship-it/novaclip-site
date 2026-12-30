/* The two real payment workers, talking to each other; Stripe and Xendit stand in at the fetch
   boundary. SRC=/some/other/copy runs the same tests on another version. */
import { readFileSync } from 'node:fs'; import { createHmac } from 'node:crypto';
export const SRC = process.env.SRC || new URL('../..', import.meta.url).pathname; const G = 'grant-secret-for-tests', HOOK = 'whsec_test'; let n = 0;
const load = async (f) => (await import('data:text/javascript;base64,' + Buffer.from(readFileSync(SRC + '/' + f, 'utf8') + '\n//' + (++n)).toString('base64'))).default;
export const DAY = 86400, sec = () => Math.floor(Date.now() / 1000);
export async function setup(o = {}) {
  const srv = await load('leaderboard-worker.js'), worker = await load('pay-worker.js'), map = new Map(), mails = [];
  const DB = { get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; }, put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); },
    list: async ({ prefix }) => ({ keys: [...map.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
  const env = { DB, GRANT_SECRET: G, PEPPER: 'p', ...(o.senv || {}) }; let ip = 0;
  const penv = { STRIPE_SECRET_KEY: 'rk_live_abc', STRIPE_WEBHOOK_SECRET: HOOK, GRANT_URL: 'https://s.test', GRANT_SECRET: G, XENDIT_SECRET_KEY: 'xnd_development_abcdefghijkl', XENDIT_CALLBACK_TOKEN: 'cb', ...(o.penv || {}) };
  const real = Date.now; let shift = 0;
  const call = async (path, body) => { shift += 20000; const t = Date.now; Date.now = () => t() + shift; try { const r = await srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': '10.1.' + (++ip >> 8) + '.' + (ip & 255) }, body: JSON.stringify(body) }), env, {}); return { status: r.status, j: await r.json() }; } finally { Date.now = t; } };
  const get = async (path) => (await srv.fetch(new Request('https://s.test' + path, { headers: { 'CF-Connecting-IP': '10.9.0.' + (++ip & 255) } }), env, {})).json();
  const asked = [], xendit = {};
  const pay = async (path, init, e = penv) => { const was = globalThis.fetch;
    globalThis.fetch = async (u, i = {}) => { u = String(u); if (u.startsWith('https://s.test')) return srv.fetch(new Request(u, i), env, {});
      if (u.includes('xendit')) { if (i.method === 'POST') { asked.push({ xendit: JSON.parse(i.body) }); return Response.json({ payment_link_url: 'https://xendit/x', payment_session_id: 'ps-abcdefghij' }); } return Response.json(xendit.session || {}); }
      asked.push({ form: new URLSearchParams(i.body), once: (i.headers || {})['Idempotency-Key'] }); return Response.json({ id: 'cs_1', url: 'https://checkout.stripe.com/x' }); };
    try { const r = await worker.fetch(new Request('https://p.test' + path, init), e, {}); return { status: r.status, j: await r.json() }; } finally { globalThis.fetch = was; } };
  const user = async () => { const u = (await call('/account', {})).j; await call('/account/age', { ...u, age: 15 }); map.set('rpass:' + 'x', '1');
    const { createHash } = await import('node:crypto'); map.set('rpin:' + u.code.replace(/^NOVA|-/g, ''), createHash('sha256').update('novaclip-salt-v1:24680').digest('hex')); return u; };
  const ticket = (u, plans) => call('/entitlement/ticket', { code: u.code, key: u.key, pin: '24680', plans });
  const buy = (body, path = '/checkout') => pay(path, { method: 'POST', headers: { Origin: 'https://novaclip.org', 'CF-Connecting-IP': '9.9.' + (++ip >> 8) + '.' + (ip & 255) }, body: JSON.stringify(body) });
  const hook = (type, object, at = sec(), prev) => { const raw = JSON.stringify({ id: 'evt_' + (++n), type, created: at, data: { object, previous_attributes: prev } }), t = sec();
    return pay('/webhook', { method: 'POST', body: raw, headers: { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', HOOK).update(t + '.' + raw).digest('hex') } }); };
  const plans = async (u, days = 0) => { Date.now = () => real() + days * DAY * 1000; try { return (((await call('/account/state', { code: u.code, key: u.key })).j.pro || {}).plans || []).sort(); } finally { Date.now = real; } };
  const start = async (u, sub, plan, cus = 'cus_1', at = sec()) => { const t = (await ticket(u)).j.ticket;
    await hook('checkout.session.completed', { mode: 'subscription', payment_status: 'paid', subscription: sub, customer: cus, invoice: 'in_' + sub, metadata: { nc_ticket: t, plans: plan, cycle: 'month' } }, at); };
  const course = async (u, pi, plan, cus = 'cus_1', at = sec()) => { const t = (await ticket(u)).j.ticket; await hook('checkout.session.completed', { mode: 'payment', payment_status: 'paid', payment_intent: pi, customer: cus, metadata: { nc_ticket: t, plans: plan } }, at); };
  const renew = (sub, cus, end, at, x = {}) => hook('invoice.paid', { id: 'in_' + (++n), customer: cus, parent: { subscription_details: { subscription: sub, metadata: {} } }, lines: { data: [{ period: { end } }] }, ...x }, at);
  return { call, get, pay, user, ticket, buy, hook, plans, start, course, renew, asked, map, env, xendit, penv, bare: (c) => c.replace(/^NOVA|-/g, '') };
}
/* One real function out of a page or a script, by name. */
export function cut(file, name) {
  const s = readFileSync(SRC + '/' + file, 'utf8').replace(/\r\n/g, '\n'), a = s.search(new RegExp('(async )?function ' + name + '\\('));
  if (a < 0) throw new Error(name + ' is not in ' + file);
  for (let e = s.indexOf('}', a); e > 0; e = s.indexOf('}', e + 1)) { const t = s.slice(a, e + 1); try { new Function(t); return t; } catch (x) {} }
  throw new Error(name + ' does not end');
}
/* A stand-in for localStorage. */
export function store(x = {}) {
  const m = new Map(Object.entries(x));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
