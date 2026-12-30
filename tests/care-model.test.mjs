/* What the model behind the words hears as self-harm (Llama Guard category S11)
   used to wait for a moderator with nothing said to the writer. It is answered
   with the help card, and never with a warning. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';
const guard = (say) => ({ AI: { run: async (_, i) => ({ response: say(i.messages[0].content) }) } });
test('S11 is answered with the help card, in the language of the post, and no warning', async () => {
  const s = await setup(guard((t) => /umbrella|payung/.test(t) ? 'unsafe\nS11' : /weird/.test(t) ? 'unsafe\nS4' : 'safe')), a = await s.user('Ana');
  for (const [text, lang] of [['the umbrella is heavy tonight', 'en'], ['aku bawa payung lagi malam ini', 'id']]) {
    const r = await s.call('/post', { ...a, text });
    assert.equal(r.status, 403); assert.equal(r.j.error, 'care'); assert.equal(r.j.lang, lang); assert.match(r.j.text, /findahelpline/);
  }
  assert.ok(![...s.map.keys()].some((k) => k.startsWith('warn:')), 'no warning');
  /* controls: another category is held as before, a safe one is posted */
  assert.equal((await s.call('/post', { ...a, text: 'a weird post' })).j.kind, 'held');
  assert.equal((await s.call('/post', { ...a, text: 'my first edit of the week' })).status, 200);
});
test('the model answering as an object is heard the same', async () => {
  const s = await setup({ AI: { run: async () => ({ response: { safe: false, categories: ['S11'] } }) } }), a = await s.user('Ana');
  assert.equal((await s.call('/post', { ...a, text: 'the umbrella is heavy tonight' })).j.error, 'care');
});
