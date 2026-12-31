/* leaderboard-worker.js over a stub KV that can be made to run out of writes. */
import { readFileSync } from 'node:fs';
let n = 0;
export async function setup(extra = {}) {
  const src = readFileSync(new URL('../../leaderboard-worker.js', import.meta.url), 'utf8');
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src + '\n//h' + process.pid + (++n)).toString('base64')), srv = mod.default;
  const map = new Map(), meta = new Map(), io = { puts: 0, dies: Infinity };
  const DB = { map, meta, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    getWithMetadata: async (k) => ({ value: map.has(k) ? map.get(k) : null, metadata: meta.get(k) || null }),
    put: async (k, v, o) => { if (io.puts >= io.dies) throw new Error('KV put() limit exceeded for the day.'); io.puts++; map.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); else meta.delete(k); }, delete: async (k) => { map.delete(k); meta.delete(k); },
    list: async ({ prefix, cursor, limit = 1000 }) => { const all = [...map.keys()].filter((k) => k.startsWith(prefix)).sort(), at = Number(cursor || 0);
      return { keys: all.slice(at, at + limit).map((name) => ({ name })), list_complete: at + limit >= all.length, cursor: String(at + limit) }; } };
  /* `slow`: every read and write takes a moment, so that calls made together really overlap. */
  if (extra.slow) for (const k of ['get', 'getWithMetadata', 'put']) { const f = DB[k]; DB[k] = async (...a) => { const v = await f(...a); await new Promise((ok) => setTimeout(ok, 2)); return v; }; }
  const { rows, slow, ...more } = extra, env = { DB, PEPPER: 'p', GRANT_SECRET: 'grant-secret-for-tests', ...more };
  const shared = rows ? env.ROWS = fakeRows(mod.Rows, DB) : null;
  let ip = 0, shift = 0; const real = Date.now, bare = (c) => c.replace(/^NOVA|-/g, '');
  const call = async (path, body, o = {}) => {
    shift += 'wait' in o ? o.wait : 20000; Date.now = () => real() + shift;                       /* past every cooldown */
    try {
      const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'CF-Connecting-IP': o.ip || '10.2.' + (++ip >> 8) + '.' + (ip & 255), ...(o.h || {}) },
        body: body === undefined ? undefined : JSON.stringify(body) }), o.env || env, {});
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } finally { Date.now = real; }
  };
  const user = async (name, age = 15) => { const u = { ...(await call('/account', {})).j, name }; if (age) await call('/account/age', { ...u, age }); return u; };
  /* an account put there by hand, for when nothing can be written */
  const user2 = async () => { const code = 'HANDMADE', key = 'h'.repeat(32); map.set('code:' + code, key); map.set('save:' + key, '{"data":{},"at":1}'); map.set('minor:' + code, '{"age":15}'); return { code: 'NOVA-HAND-MADE', key }; };
  /* The same database seen from another place: what was read there is read again
     from its own copy for a minute, as KV does. */
  const faraway = () => { const kept = new Map(); const now = () => real() + shift;
    const get = async (k, t) => { const c = kept.get(k); let v; if (c && now() - c.at < 60000) v = c.v; else { v = map.has(k) ? map.get(k) : null; kept.set(k, { v, at: now() }); } return t === 'json' && v ? JSON.parse(v) : v; };
    return { ...env, DB: { ...DB, get, put: async (k, v, o) => { await DB.put(k, v, o); kept.set(k, { v: String(v), at: now() }); }, delete: async (k) => { await DB.delete(k); kept.set(k, { v: null, at: now() }); } } }; };
  return { call, user, user2, map, env, io, bare, srv, DB, mod, shared, faraway };
}

/* A Durable Object namespace as small as the worker needs: one object per name, its
   own storage, one alarm. `restart()` forgets what the objects had in memory. */
export function fakeRows(Rows, DB) {
  const objects = new Map(), stores = new Map(), io = { asks: 0 };
  const make = (name) => {
    const kept = stores.get(name) || { map: new Map(), alarm: 0 }; stores.set(name, kept);
    let gate = Promise.resolve();
    const storage = { get: async (k) => structuredClone(kept.map.get(k)), put: async (k, v) => { kept.map.set(k, structuredClone(v)); },
      setAlarm: async (t) => { kept.alarm = t; }, deleteAlarm: async () => { kept.alarm = 0; }, deleteAll: async () => { kept.map.clear(); kept.alarm = 0; } };
    const state = { storage, blockConcurrencyWhile: (f) => (gate = gate.then(f)) };
    return new Rows(state, { DB });
  };
  const obj = (name) => { if (!objects.has(name)) objects.set(name, make(name)); return objects.get(name); };
  return { idFromName: (x) => x, io, stores, restart: () => objects.clear(),
    get: (name) => ({ fetch: async (u, o) => { io.asks++; return obj(name).fetch(new Request(u, o)); } }),
    alarms: async () => { for (const [name, k] of stores) if (k.alarm) { k.alarm = 0; await obj(name).alarm(); } } };
}
