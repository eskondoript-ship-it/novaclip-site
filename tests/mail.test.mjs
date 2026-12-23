/* The parent's email code: the request Resend gets, and what happens when it
   does not answer the first time. Nothing here reaches a real provider. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../leaderboard-worker.js', import.meta.url), 'utf8');
const a = src.indexOf('const mailReady'), b = src.indexOf('function parentCodeMail');
const sendMail = new Function(src.slice(a, b) + '; return sendMail;')();
const ENV = { MAIL_KEY: 'test-key', MAIL_FROM: 'NovaClip <noreply@novaclip.org>' };
async function run(answers, env = ENV) {
  const calls = [], was = globalThis.fetch;
  globalThis.fetch = async (url, o) => {
    calls.push({ url, headers: o.headers, body: JSON.parse(o.body) });
    const x = answers[Math.min(calls.length, answers.length) - 1];
    if (x === 'down') throw new Error('no route');
    return new Response(x[1] || '{"id":"1"}', { status: x[0], headers: x[2] || {} });
  };
  try { return { out: await sendMail(env, 'mum@example.com', 's', 't', 'h'), calls }; } finally { globalThis.fetch = was; }
}
test('one email, addressed as Resend asks', async () => {
  const { out, calls } = await run([[200]]);
  assert.equal(out.ok, true); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.equal(calls[0].headers.Authorization, 'Bearer test-key');
  assert.deepEqual(calls[0].body, { from: ENV.MAIL_FROM, to: ['mum@example.com'], subject: 's', text: 't', html: 'h' });
});
test('a passing fault is tried once more, as the same email', async () => {
  for (const first of [[500], [429, 'slow', { 'retry-after': '0.01' }], 'down']) {
    const { out, calls } = await run([first, [200]]);
    assert.equal(out.ok, true); assert.equal(calls.length, 2);
    assert.ok(calls[0].headers['Idempotency-Key']);
    assert.equal(calls[0].headers['Idempotency-Key'], calls[1].headers['Idempotency-Key']);
  }
});
test('a refusal is not repeated, and is never called sent', async () => {
  const { out, calls } = await run([[403, 'domain not verified']]);
  assert.equal(out.ok, false); assert.equal(calls.length, 1); assert.match(out.detail, /not verified/);
  const d = await run(['down', 'down']);
  assert.equal(d.out.ok, false); assert.equal(d.calls.length, 2);
});
test('Postmark is asked once, and no key means nothing is sent', async () => {
  const p = await run([[500]], { ...ENV, MAIL_PROVIDER: 'postmark' });
  assert.equal(p.calls.length, 1); assert.equal(p.out.ok, false);
  const n = await run([[200]], {});
  assert.equal(n.calls.length, 0); assert.equal(n.out.status, 503);
});
