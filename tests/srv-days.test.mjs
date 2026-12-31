/* What is counted per person and per day. node --test tests/srv-days.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const box = (s) => JSON.parse(s.map.get('inbox') || '[]');
test('SRV-12 the seventh person on one connection can write, and unsafe is never sent away', async () => {
  const s = await setup(), ip = '9.9.9.9', send = (b, o) => s.call('/message', { about: 'unsafe', text: 'somebody is being mean', ...b }, { ip, ...o });
  for (let i = 0; i < 8; i++) assert.equal((await send()).status, 200);
  const a = await s.user('Ana'), out = []; for (let i = 0; i < 8; i++) out.push((await send({ ...a, about: 'bug' })).status);
  assert.deepEqual(out, [200, 200, 200, 200, 200, 200, 429, 429], 'one account: six');
  assert.equal((await send(a)).status, 200); assert.equal(box(s)[0].many, true);
  assert.equal((await send({ ...(await s.user('Budi')), about: 'bug' })).status, 200, 'the next account here');
  assert.ok(!s.map.get('inbox').includes(s.bare(a.code)) && !s.map.get('inbox').includes(a.key), 'nothing about the account is kept with it');
});
test('SRV-12 there is an end', async () => {
  const s = await setup(), a = await s.user('Ana'); let last; for (let i = 0; i < 19; i++) last = await s.call('/message', { ...a, about: 'unsafe', text: 'somebody is being mean' }); assert.equal(last.status, 429);
});
test('SRV-12 two messages at the same moment are two', async () => {
  const s = await setup({ slow: true }); await Promise.all([1, 2, 3].map(() => s.call('/message', { about: 'bug', text: 'it is broken' }))); assert.equal(box(s).length, 3);
});
test('SRV-17 a day ends at midnight where the person is', async () => {
  const s = await setup(), a = await s.user('Ana'), code = s.bare(a.code), real = Date.now; s.env.CERT_SECRET = 'c';
  const at = async (iso, path, body, tz = 'Asia/Jakarta') => { Date.now = () => Date.parse(iso);
    try { const q = new Request('https://s.test' + path, { method: 'POST', body: JSON.stringify({ ...a, ...body }) }); if (tz) q.cf = { timezone: tz }; const r = await s.srv.fetch(q, s.env, {}); return { status: r.status, j: await r.json() }; } finally { Date.now = real; } };
  const gift = (iso, tz) => at(iso, '/gift/new', { pts: 5 }, tz);
  for (const m of [0, 1, 2]) assert.equal((await gift('2027-01-05T14:0' + m + ':00Z')).status, 200);          /* 21:00 WIB */
  assert.equal((await gift('2027-01-05T15:00:00Z')).status, 429);
  assert.equal((await gift('2027-01-05T23:30:00Z')).status, 200, '06:30 the next morning in Jakarta');
  s.map.set('save:' + a.key, JSON.stringify({ data: {}, at: 1, led: { d: '', c: { pts: 9000, yt_connect: 9, edit_export: 50, trend_scan: 50, ai_ask: 50, idea_save: 50, focus: 50 }, g: {} } }));
  s.map.set('pro:' + code, JSON.stringify({ plans: ['basic'] }));
  s.map.set('rules:' + code, JSON.stringify({ tz: 'Asia/Jakarta' }));
  assert.equal((await gift('2027-01-06T01:00:00Z', 'Europe/Lisbon')).status, 200, 'the zone the parent set comes first');
  s.map.delete('rules:' + code);
  const c = await at('2026-12-30T20:00:00Z', '/cert/issue', { tier: 'Basic Certificate', name: 'Ana' }); assert.equal(c.j.issued, '2026-12-31', 'three in the morning in Jakarta');
});
