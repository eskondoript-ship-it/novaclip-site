/* leaderboard-worker.js over a stub KV that can be made to run out of writes. */
import { readFileSync } from 'node:fs';
let n = 0;
export async function setup(extra = {}) {
  const src = readFileSync(new URL('../../leaderboard-worker.js', import.meta.url), 'utf8');
  const srv = (await import('data:text/javascript;base64,' + Buffer.from(src + '\n//h' + process.pid + (++n)).toString('base64'))).default;
  const map = new Map(), meta = new Map(), io = { puts: 0, dies: Infinity };
  const DB = { map, meta, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    getWithMetadata: async (k) => ({ value: map.has(k) ? map.get(k) : null, metadata: meta.get(k) || null }),
    put: async (k, v, o) => { if (io.puts >= io.dies) throw new Error('KV put() limit exceeded for the day.'); io.puts++; map.set(k, String(v)); if (o && o.metadata) meta.set(k, o.metadata); else meta.delete(k); }, delete: async (k) => { map.delete(k); meta.delete(k); },
    list: async ({ prefix, cursor, limit = 1000 }) => { const all = [...map.keys()].filter((k) => k.startsWith(prefix)).sort(), at = Number(cursor || 0);
      return { keys: all.slice(at, at + limit).map((name) => ({ name })), list_complete: at + limit >= all.length, cursor: String(at + limit) }; } };
  const env = { DB, PEPPER: 'p', GRANT_SECRET: 'grant-secret-for-tests', ...extra };
  let ip = 0, shift = 0; const real = Date.now, bare = (c) => c.replace(/^NOVA|-/g, '');
  const call = async (path, body, o = {}) => {
    shift += 20000; Date.now = () => real() + shift;                       /* past every cooldown */
    try {
      const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'CF-Connecting-IP': o.ip || '10.2.' + (++ip >> 8) + '.' + (ip & 255), ...(o.h || {}) },
        body: body === undefined ? undefined : JSON.stringify(body) }), env, {});
      return { status: r.status, j: await r.json().catch(() => ({})) };
    } finally { Date.now = real; }
  };
  const user = async (name, age = 15) => { const u = { ...(await call('/account', {})).j, name }; if (age) await call('/account/age', { ...u, age }); return u; };
  /* an account put there by hand, for when nothing can be written */
  const user2 = async () => { const code = 'HANDMADE', key = 'h'.repeat(32); map.set('code:' + code, key); map.set('save:' + key, '{"data":{},"at":1}'); map.set('minor:' + code, '{"age":15}'); return { code: 'NOVA-HAND-MADE', key }; };
  return { call, user, user2, map, env, io, bare, srv, DB };
}
