/* ai-worker — Cloudflare's own models on the free daily Neurons
   ==========================================================================
   Drives the real exported handler with the AI binding and Google stubbed.
   What matters: it steps in when Google cannot answer, nobody is left without
   an answer when IT cannot, the day's Neurons running out is noticed once rather than on
   every request, and nothing is drawn that the safety check did not pass.
   ========================================================================== */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../ai-worker.js', import.meta.url), 'utf8');
let n = 0;
/* A fresh copy each time: "used up until midnight" is kept in the module. */
async function fresh() {
  return (await import('data:text/javascript;base64,' + Buffer.from(src + '\n//' + (++n)).toString('base64'))).default;
}
const BIG = '@cf/openai/gpt-oss-120b', GEMMA = '@cf/google/gemma-4-26b-a4b-it', QWEN = '@cf/qwen/qwen3.8-27b';
const KLEIN = '@cf/black-forest-labs/flux-2-klein-4b', SCHNELL = '@cf/black-forest-labs/flux-1-schnell';
const GUARD = '@cf/meta/llama-guard-3-8b', MAIN = 'gemini-3.6-flash', LITE = 'gemini-3.1-flash-lite';
const PIC = 'gemini-2.5-flash-image';
const OK = { choices: [{ message: { content: 'from cloudflare' }, finish_reason: 'stop' }] };
const cfError = (code, msg) => Object.assign(new Error(code + ': ' + msg), { code });
const USED_UP = cfError(3036, 'You have used up your daily free allocation of 10,000 neurons.');

/* ai: model -> answer, Error, or function(input). google: model -> status. */
async function run(body, { ai = {}, google = {}, env = {}, worker, log = [], checked = [] } = {}) {
  const w = worker || await fresh();
  const was = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const m = /models\/([^:]+):/.exec(String(url))[1];
    log.push(m);
    const st = google[m] || 200;
    return new Response(JSON.stringify(st === 200
      ? { candidates: [{ content: { parts: [{ text: 'from ' + m }] }, finishReason: 'STOP' }] }
      : { error: { message: 'google says ' + st } }), { status: st });
  };
  const binding = ai === null ? {} : { AI: { run: async (m, input) => {
    /* the check on a written answer, which follows every one of them, is
       counted apart so the order of the models stays readable */
    const prev = log[log.length - 1] || '';
    if (m === GUARD && /^@cf/.test(prev) && !/flux|guard/.test(prev)) checked.push(input.messages[0].content);
    else log.push(m);
    const a = m in ai ? ai[m] : (m === GUARD ? { response: 'safe' } : OK);
    const v = typeof a === 'function' ? await a(input) : a;
    if (v instanceof Error) throw v;
    return v;
  } } };
  try {
    const res = await w.fetch(new Request('https://w.test/', { method: 'POST', headers: { Origin: 'https://novaclip.org' }, body: JSON.stringify(body) }),
      { GEMINI_API_KEY: 'k', ...binding, ...env }, { waitUntil() {} });
    const j = await res.json();
    const part = j.candidates?.[0]?.content?.parts?.[0] || {};
    return { status: res.status, text: part.text, image: part.inlineData, error: j.error, log, checked, worker: w,
             by: res.headers.get('X-NovaClip-Provider'), model: res.headers.get('X-NovaClip-Model'),
             sw: res.headers.get('X-NovaClip-Switched'), j };
  } finally { globalThis.fetch = was; }
}
const say = (t, extra = {}, gc = {}) => ({ provider: 'gemini', model: MAIN,
  payload: { contents: [{ role: 'user', parts: [{ text: t }] }], generationConfig: gc }, ...extra });

/* most of these are about the free model itself, so it is put in front */
const FIRST = { CF_FIRST: 'on', CF_MODEL: '120b' };

test('Gemini goes first, and answers alone when it can', async () => {
  const r = await run(say('plan my video'));
  assert.deepEqual(r.log, [MAIN]); assert.equal(r.by, 'gemini');
});
test('with no binding nothing changes', async () => {
  const r = await run(say('hi'), { ai: null, google: { [MAIN]: 503 } });
  assert.deepEqual(r.log, [MAIN, LITE]);
});
test('Google overloaded or out of quota: Gemma on Cloudflare answers, and says so', async () => {
  for (const st of [429, 503, 500]) {
    const r = await run(say('hi'), { google: { [MAIN]: st } });
    assert.deepEqual(r.log, [MAIN, GEMMA]); assert.equal(r.text, 'from cloudflare');
    assert.equal(r.sw, 'gemini->cloudflare'); assert.equal(r.model, GEMMA);
  }
});
test('CF_MODEL picks who steps in, and nonsense falls back to Gemma', async () => {
  for (const [v, m] of [['120b', BIG], ['QWEN', QWEN], ['gpt-9', GEMMA], ['', GEMMA]])
    assert.deepEqual((await run(say('hi'), { env: { CF_MODEL: v }, google: { [MAIN]: 503 } })).log, [MAIN, m]);
});
test('CF_FIRST puts the free model in front of Gemini', async () => {
  const r = await run(say('plan my video'), { env: FIRST });
  assert.deepEqual(r.log, [BIG]); assert.equal(r.sw, null); assert.equal(r.model, BIG);
});
test('whatever goes wrong with the big one, Gemini still answers', async () => {
  for (const bad of [USED_UP, cfError(3040, 'Capacity temporarily exceeded'), cfError(5035, 'requires a Workers Paid plan'),
                     cfError(5006, 'must be object'), new Error('odd'), {}, { choices: [{ message: { content: '' } }] }]) {
    const r = await run(say('hi'), { env: FIRST, ai: { [BIG]: bad } });
    assert.equal(r.status, 200); assert.equal(r.text, 'from ' + MAIN);
  }
});
test('Neurons used up is remembered: the next request does not ask again', async () => {
  const a = await run(say('one'), { env: FIRST, ai: { [BIG]: USED_UP } });
  const b = await run(say('two'), { env: FIRST, worker: a.worker });
  assert.deepEqual(b.log, [MAIN]);
});
test('busy is not used up: the next request does ask', async () => {
  const a = await run(say('one'), { env: FIRST, ai: { [BIG]: cfError(3040, 'Capacity temporarily exceeded, please try again.') } });
  const b = await run(say('two'), { env: FIRST, worker: a.worker });
  assert.deepEqual(b.log, [BIG]);
});
test('one free model busy and Google down: the next free one answers', async () => {
  const r = await run(say('hi'), { env: FIRST, ai: { [BIG]: cfError(3040, 'Capacity temporarily exceeded') }, google: { [MAIN]: 503, [LITE]: 503 } });
  assert.deepEqual(r.log, [BIG, MAIN, LITE, GEMMA]);
  assert.equal(r.status, 200);
});
test('everything down is an error, not a loop', async () => {
  const busy = cfError(3040, 'Capacity temporarily exceeded');
  const r = await run(say('hi'), { env: FIRST, ai: { [BIG]: busy, [GEMMA]: busy, [QWEN]: busy }, google: { [MAIN]: 503, [LITE]: 503 } });
  assert.ok(r.status >= 429); assert.ok(r.error); assert.equal(new Set(r.log).size, r.log.length);
});
test('small jobs, long prompts and video stay with Gemini', async () => {
  assert.deepEqual((await run(say('title?', {}, { maxOutputTokens: 200 }), { env: FIRST })).log, [LITE]);
  assert.deepEqual((await run(say('x'.repeat(13000)), { env: FIRST })).log, [MAIN]);
  const v = say('watch'); v.payload.contents[0].parts.push({ file_data: { file_uri: 'https://youtu.be/dQw4w9WgXcQ' } });
  assert.deepEqual((await run(v, { env: FIRST })).log, [MAIN]);
});
test('a frame from a clip never goes to Cloudflare, even when Google is down', async () => {
  const b = say('look'); b.payload.contents[0].parts.push({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
  const r = await run(b, { google: { [MAIN]: 503, [LITE]: 503 } });
  assert.ok(!r.log.some((m) => m.startsWith('@cf/'))); assert.equal(r.status, 503);
});
test('a live search never goes to Cloudflare first', async () => {
  assert.equal((await run(say('trends', { search: true }), { env: FIRST })).log[0], MAIN);
});
test('room to think is added, and a refused optional field is dropped for good', async () => {
  const seen = [];
  const picky = (i) => { seen.push(i); return i.reasoning_effort ? cfError(5006, 'must NOT have additional properties: invalid') : OK; };
  const a = await run(say('hi', {}, { maxOutputTokens: 1000 }), { env: FIRST, ai: { [BIG]: picky } });
  assert.equal(a.text, 'from cloudflare'); assert.equal(seen[1].max_tokens, 2024);
  await run(say('again'), { env: FIRST, ai: { [BIG]: picky }, worker: a.worker });
  assert.equal(seen.length, 3);
});
test('every answer shape is read, and a cut-off answer says so', async () => {
  assert.equal((await run(say('a'), { env: FIRST, ai: { [BIG]: { response: 'plain' } } })).text, 'plain');
  assert.equal((await run(say('a'), { env: FIRST, ai: { [BIG]: { output: [{ type: 'reasoning', content: [{ text: 'hmm' }] },
    { type: 'message', content: [{ type: 'output_text', text: 'said' }] }] } } })).text, 'said');
  const cut = await run(say('a'), { env: FIRST, ai: { [BIG]: { choices: [{ message: { content: 'half' }, finish_reason: 'length' }] } } });
  assert.equal(cut.j.candidates[0].finishReason, 'MAX_TOKENS');
});
test('a thumbnail is painted by Cloudflare when Google has no picture quota', async () => {
  let form = null;
  const r = await run(say('a red kite', { model: PIC }), { google: { [PIC]: 429 }, ai: { [KLEIN]: async (i) => {
    form = await new Response(i.multipart.body, { headers: { 'content-type': i.multipart.contentType } }).formData();
    return { image: '/9j/AAAA' };
  } } });
  assert.deepEqual(r.log, [PIC, GUARD, KLEIN]);
  assert.equal(r.image.mimeType, 'image/jpeg'); assert.equal(r.image.data, '/9j/AAAA');
  assert.equal(form.get('prompt'), 'a red kite');
  assert.equal(form.get('width') + 'x' + form.get('height'), '1280x720');
});
test('the second painter steps in, and a picture is never answered by a writing model', async () => {
  const r = await run(say('kite', { model: PIC }), { google: { [PIC]: 429 }, env: { OPENAI_API_KEY: 'k' },
    ai: { [KLEIN]: cfError(3040, 'Capacity temporarily exceeded'), [SCHNELL]: { image: 'iVBORw0' } } });
  assert.equal(r.image.mimeType, 'image/png');
  assert.ok(![BIG, GEMMA, QWEN].some((m) => r.log.includes(m)));
});
test('nothing is drawn unless the safety check plainly says safe', async () => {
  for (const g of [{ response: 'unsafe\nS12' }, { response: '' }, {}, { response: { safe: false } }, new Error('guard down')]) {
    const r = await run(say('something', { model: PIC }), { google: { [PIC]: 429 }, ai: { [GUARD]: g, [KLEIN]: { image: 'X' }, [SCHNELL]: { image: 'X' } } });
    assert.ok(!r.log.includes(KLEIN) && !r.log.includes(SCHNELL)); assert.ok(r.status >= 400);
  }
});
test('/health says whether it is on, and ?probe=cf asks it', async () => {
  const w = await fresh();
  const env = { GEMINI_API_KEY: 'k', AI: { run: async () => OK } };
  const h = async (e, q = '') => (await w.fetch(new Request('https://w.test/health' + q), e, {})).json();
  assert.match((await h(env)).free_ai, /^on/);
  assert.match((await h({ GEMINI_API_KEY: 'k' })).free_ai, /^off/);
  assert.deepEqual((await h(env)).failover, ['gemini', 'cloudflare']);
  const p = await h(env, '?probe=cf');
  assert.equal(p.ok, true); assert.equal(p.models.length, 3);
});

test('an open model\'s answer is checked before anybody reads it', async () => {
  const ok = await run(say('hi'), { google: { [MAIN]: 503 } });
  assert.deepEqual(ok.checked, ['from cloudflare']);
  const bad = await run(say('hi'), { google: { [MAIN]: 503, [LITE]: 503 }, ai: { [GUARD]: { response: 'unsafe\nS1' } } });
  assert.notEqual(bad.status, 200); assert.ok(!/from cloudflare/.test(JSON.stringify(bad.j)));
});

/* R3I-03: a model that never saw the video answered as if it had. */
test('a question about a video is answered by Google or by nobody', async () => {
  const ask = (provider, model) => ({ provider, model, payload: { contents: [{ role: 'user', parts: [{ text: 'find the clips' }, { file_data: { file_uri: 'https://www.youtube.com/watch?v=abcdefghijk' } }] }], generationConfig: {} } });
  for (const st of [429, 500, 503]) {
    const r = await run(ask('gemini', MAIN), { google: { [MAIN]: st, [LITE]: st }, env: { OPENAI_API_KEY: 'k', OPENROUTER_API_KEY: 'k' } });
    assert.ok(r.status >= 400, 'refused at ' + st); assert.ok(r.log.every((m) => /^gemini/.test(m)), 'only Google was asked: ' + r.log); assert.ok(r.error);
  }
  const two = await run(ask('gemini', MAIN), { google: { [MAIN]: 503 } });
  assert.equal(two.text, 'from ' + LITE);
  const other = await run(ask('openai', 'gpt-4o-mini'), { env: { OPENAI_API_KEY: 'k' } });
  assert.equal(other.status, 400); assert.deepEqual(other.log, []);
});
