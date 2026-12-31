/* The AI worker, the real handler over a stand-in Google. R4AI-03, 05, 09, 10. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
const src = readFileSync(process.env.SRC || new URL('../ai-worker.js', import.meta.url), 'utf8'), SITE = 'https://novaclip.org'; let n = 0;
const say = (t, extra = {}, gc = {}) => ({ provider: 'gemini', model: 'gemini-3.6-flash', payload: { contents: [{ parts: [{ text: t }] }], generationConfig: { temperature: 0.5, ...gc } }, light: false, ...extra });
const good = { candidates: [{ content: { parts: [{ text: 'hello' }] }, finishReason: 'STOP' }] };
async function setup(google = () => [200, good], env = {}) {
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src + '\n//A' + (++n)).toString('base64')), sent = [], map = new Map();
  const RL = { get: async (k) => map.get(k) ?? null, put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); } };
  const e = { GEMINI_API_KEY: 'k', RL, ...env };
  const call = async (body, headers = {}, path = '/', method = 'POST') => {
    const was = globalThis.fetch;
    globalThis.fetch = async (u, i = {}) => { const b = i.body ? JSON.parse(i.body) : null; sent.push({ url: String(u), body: b }); const [st, j] = google(b, String(u), sent.length); return new Response(JSON.stringify(j), { status: st }); };
    try {
      const r = await mod.default.fetch(new Request('https://w.test' + path, { method, headers: { Origin: SITE, 'CF-Connecting-IP': '198.51.100.7', ...headers }, body: method === 'POST' ? JSON.stringify(body) : undefined }), e, {});
      const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (x) {}
      return { status: r.status, h: r.headers, j, left: Number(r.headers.get('X-NC-Budget-Left')) };
    } finally { globalThis.fetch = was; }
  };
  return { call, sent, map, e };
}
const blocked = { promptFeedback: { blockReason: 'SAFETY' } }, scan = (q) => say('what is popular in ' + q, { search: true, searchQuery: q });
const token = (acct) => { const exp = Date.now() + 3600000, s = 'token-secret-token-secret'; return ['v1', acct, 'free', exp, createHmac('sha256', s).update(['v1', acct, 'free', exp].join('|')).digest('hex')].join('.'); };

test('R4AI-03: an answer with nothing in it costs nothing, and is not kept for the next person', async () => {
  let j = good; const s = await setup(() => [200, j]), a = await s.call(say('one'));
  j = blocked; const b = await s.call(say('two')); assert.equal(b.status, 200); assert.equal(b.left, a.left, 'refused: not charged');
  j = { candidates: [{ content: { parts: [] }, finishReason: 'RECITATION' }] }; assert.equal((await s.call(say('three'))).left, a.left);
  j = blocked; const c = await s.call(scan('sepak bola')); assert.equal(c.left, a.left); assert.equal(c.h.get('X-NC-Budget-Grounded-Left'), a.h.get('X-NC-Budget-Grounded-Left'));
  j = good; const d = await s.call(scan('sepak bola')); assert.equal(d.h.get('X-NovaClip-Cache'), 'miss', 'the empty one was not kept'); assert.equal(d.left, a.left - 18, 'control: a real scan is charged');
  assert.equal((await s.call(scan('sepak bola'), { 'CF-Connecting-IP': '203.0.113.9' })).h.get('X-NovaClip-Cache'), 'hit', 'control: and kept');
});
test('R4AI-03: a scan that lost the live web is a question, not a scan', async () => {
  const s = await setup((b) => (b.tools ? [429, { error: { message: 'quota' } }] : [200, good])), a = await s.call(say('one')), b = await s.call(scan('sepak bola'));
  assert.equal(b.h.get('X-NovaClip-Grounding'), 'dropped'); assert.equal(b.left, a.left - 1); assert.equal(b.h.get('X-NC-Budget-Grounded-Left'), a.h.get('X-NC-Budget-Grounded-Left'));
  assert.equal((await s.call(scan('sepak bola'))).h.get('X-NovaClip-Grounding'), 'dropped', 'the next one is told too');
});
test('R4AI-05, R5-17: thinking is off unless asked for, and a model that does not know the field is asked without it', async () => {
  const s = await setup(); await s.call(say('one', {}, { maxOutputTokens: 900 })); assert.deepEqual(s.sent[0].body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  await s.call(say('two', {}, { thinkingConfig: { thinkingBudget: -1 } })); assert.equal(s.sent[1].body.generationConfig.thinkingConfig.thinkingBudget, -1, 'control');
  const o = await setup((b) => (b.generationConfig.thinkingConfig ? [400, { error: { message: 'Request contains an invalid argument.' } }] : [200, good]));
  const r = await o.call(say('one', {}, { maxOutputTokens: 900 })); assert.equal(r.status, 200); assert.equal(o.sent.length, 2); assert.equal(o.sent[1].body.generationConfig.maxOutputTokens, 2948);
  await o.call(say('two')); assert.equal(o.sent.length, 3, 'and that is remembered');
  const x = await setup(() => [400, { error: { message: 'The prompt was refused.' } }]); assert.equal((await x.call(say('one'))).status, 400); assert.equal(x.sent.length, 1, 'another 400 is not asked twice');
});
test('R4AI-09: somebody in trouble is answered on every road', async () => {
  const s = await setup(), t = 'aku mau bunuh diri';
  for (const [b, p] of [[say(t), '/'], [say(t, { shared: true }), '/'], [say(t, { model: 'gemini-2.5-flash-image' }), '/'], [{ text: t }, '/tts']]) assert.equal((await s.call(b, {}, p)).h.get('X-NovaClip-Care'), 'id', p + JSON.stringify(b).slice(0, 60));
  assert.equal(s.sent.length, 0); assert.equal((await s.call(say('perubahan itu akan hilang', { shared: true }))).h.get('X-NovaClip-Care'), null, 'control: a page that says work will be lost');
});
test('R4AI-10: limits that say what they are, and a class that is not one person', async () => {
  const s = await setup(undefined, { AI_TOKEN_SECRET: 'token-secret-token-secret' }), who = (i) => ({ 'X-NC-Token': token(String(i).padStart(24, '0')) });
  const none = await s.call(say('hi')); assert.equal(none.status, 401); assert.match(none.h.get('Access-Control-Expose-Headers'), /X-NC-Need-Token/);
  for (let i = 0; i < 30; i++) assert.equal((await s.call(say('q'), who(i))).status, 200, 'pupil ' + i);
  let last = 0; for (let i = 0; i < 21; i++) last = (await s.call(say('q'), who(99))).status; assert.equal(last, 429, 'control: one person still has a limit');
  const p = await setup(); let st = []; for (let i = 0; i < 4; i++) st.push((await p.call(null, {}, '/health?probe=1', 'GET')).status); assert.deepEqual(st, [200, 200, 200, 429]);
  assert.ok(!/'get:' \+ addrOf/.test(src)); assert.match(src, /This connection has used all its AI for today/);
});

test('R4STU-08: a refusal by YouTube is an error, never an empty list the page keeps all day', async () => {
  const id = 'UC' + 'a'.repeat(22), no = (st) => [st, { error: { message: 'backend' } }];
  const ok = { channels: [200, { items: [{ id, snippet: { title: 'T' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] }], playlistItems: [200, { items: [{ contentDetails: { videoId: 'v1' } }] }],
    videos: [200, { items: [{ id: 'v1', snippet: { title: 'one' }, statistics: { viewCount: '5' }, contentDetails: { duration: 'PT5M' } }] }], search: [200, { items: [{ id: { channelId: id } }] }] };
  const ask = async (over, name = id) => { const s = await setup((b, u) => ({ ...ok, ...over })[/v3\/(\w+)/.exec(u)[1]], { YOUTUBE_API_KEY: 'y' }); return { ...(await s.call(null, {}, '/yt?channel=' + encodeURIComponent(name), 'GET')), sent: s.sent }; };
  const good = await ask({}); assert.equal(good.status, 200); assert.equal(good.j.videos.length, 1);
  for (const part of ['channels', 'playlistItems', 'videos']) { const r = await ask({ [part]: no(500) }); assert.equal(r.status, 502, part); assert.equal(r.j.error, 'backend'); }
  assert.equal((await ask({ videos: no(403) })).status, 429, 'the quota is a wait, not a fault');
  assert.equal((await ask({ playlistItems: no(404) })).j.state, 'NONE', 'control: a channel that never posted has no list at all');
  const h = await ask({ channels: no(500) }, '@somebody'); assert.equal(h.status, 502); assert.equal(h.sent.length, 1, 'and a failed handle does not go on to the search, which costs 100 times as much');
});
test('LEARN-19: your own channel is the newest videos, Shorts too; without all=1 it is still the best to study', async () => {
  const id = 'UC' + 'a'.repeat(22), ids = Array.from({ length: 20 }, (_, i) => 'v' + i);      /* v0 is the newest, with the fewest views, and a Short */
  const fake = (b, u) => ({ channels: [200, { items: [{ id, snippet: { title: 'T' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] }], playlistItems: [200, { items: ids.map((v) => ({ contentDetails: { videoId: v } })) }],
    videos: [200, { items: ids.map((v, i) => ({ id: v, snippet: { title: v, publishedAt: new Date(Date.now() - i * 864e5).toISOString() }, statistics: { viewCount: String(i) }, contentDetails: { duration: i ? 'PT5M' : 'PT20S' } })) }] })[/v3\/(\w+)/.exec(u)[1]];
  const get = async (q) => (await (await setup(fake, { YOUTUBE_API_KEY: 'y' })).call(null, {}, '/yt?channel=' + id + q, 'GET')).j;
  const mine = await get('&n=12&all=1'); assert.equal(mine.all, true); assert.deepEqual(mine.videos.map((v) => v.id), ids);
  const best = await get('&n=12'); assert.equal(best.all, undefined); assert.equal(best.videos.length, 12); assert.equal(best.videos[0].id, 'v19'); assert.ok(!best.videos.some((v) => v.id === 'v0'));
});
/* A vendor that never answers, on a clock that jumps to the next alarm: nobody waits for real. */
async function hang(env, body, answers = () => null, ctx = {}) {
  const mod = await import('data:text/javascript;base64,' + Buffer.from(src + '\n//H' + (++n)).toString('base64')), map = new Map(), RL = { get: async (k) => map.get(k) ?? null, put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); } };
  const was = [globalThis.fetch, globalThis.setTimeout, globalThis.clearTimeout, Date.now], real = Date.now(), alarms = new Map(); let now = 0, id = 0, sent = 0;
  globalThis.setTimeout = (f, ms = 0) => { alarms.set(++id, { at: now + ms, f }); return id; }; globalThis.clearTimeout = (i) => alarms.delete(i); Date.now = () => real + now;
  globalThis.fetch = (u, i = {}) => { sent++; const a = answers(String(u), sent); if (a) { now += a.after || 0; const m = new Response(JSON.stringify(a.j || good), { status: a.status || 200 }); return Promise.resolve(a.stuck ? { ok: true, status: 200, headers: new Headers(), text: () => wait(i.signal) } : m); } return wait(i.signal); };
  const wait = (signal) => new Promise((ok, no) => { signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' }))); setImmediate(() => { const [k, a] = [...alarms].sort((x, y) => x[1].at - y[1].at)[0]; alarms.delete(k); now = Math.max(now, a.at); a.f(); }); });
  try { const r = await mod.default.fetch(new Request('https://w.test/', { method: 'POST', headers: { Origin: SITE, 'CF-Connecting-IP': '198.51.100.7' }, body: JSON.stringify(body) }), { GEMINI_API_KEY: 'k', RL, ...env }, ctx); const t = await r.text(); return { status: r.status, j: JSON.parse(t), secs: now / 1000, sent, map }; }
  finally { [globalThis.fetch, globalThis.setTimeout, globalThis.clearTimeout, Date.now] = was; }
}
test('SRV-20: an AI that hangs is given up after a minute, in true words, and the question is not counted', async () => {
  const spent = (r) => [...r.map].filter(([k, v]) => /^(ai|bud|day|gnd|use)/i.test(k) && Number(v) > 0);
  for (const [what, env, body] of [['one key', {}, say('one')], ['two keys', { OPENAI_API_KEY: 'o' }, say('one')], ['a live scan', {}, scan('sepak bola')]]) {
    const r = await hang(env, body); assert.ok(r.secs <= 61, what + ' ' + r.secs); assert.ok(r.sent > 1, what); assert.equal(r.status, 504, what); assert.equal(r.j.error, 'The AI is too slow right now, try again in a few minutes. This one was not counted.'); assert.deepEqual(spent(r), [], what); }
  const second = await hang({}, say('one', {}, { maxOutputTokens: 900 }), (u, k) => (k > 1 ? {} : null)); assert.equal(second.status, 200); assert.ok(second.secs <= 21, 'the first is left after 20 seconds when there is another to ask: ' + second.secs);
  const late = await hang({}, say('one'), () => ({ after: 19000 })); assert.equal(late.status, 200, 'control: a slow answer is an answer'); assert.equal(late.sent, 1);
  const long = await hang({}, { ...say('one', {}, { maxOutputTokens: 6000 }) }, (u, k) => (k > 1 ? {} : null)); assert.ok(long.secs > 40, 'control: a long piece of writing keeps its 45 seconds: ' + long.secs);
  const stuck = await hang({}, say('one'), (u, k) => (k > 1 ? {} : { stuck: true })); assert.equal(stuck.status, 200, 'an answer that starts and stops halfway is a hang too');
  const kept = []; await hang({}, say('one'), () => ({}), { waitUntil: (p) => kept.push(p) }); assert.equal(kept.length, 1, 'and the count is put right also when the reader has gone');
});
