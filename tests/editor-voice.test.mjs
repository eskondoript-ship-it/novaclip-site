/* TEXT TO SPEECH IN THE EDITOR, the parts that can be read off the files: editor-voice.js has to agree with
   the server it asks (ai-worker.js) and with the page that loads it (editor.html). What it does in a browser
   is tests/browser/voice.cjs. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const page = fs.readFileSync('editor.html', 'utf8'), js = fs.readFileSync('editor-voice.js', 'utf8'), worker = fs.readFileSync('ai-worker.js', 'utf8');
const between = (s, a, b) => { const i = s.indexOf(a); assert.ok(i >= 0, 'not found: ' + a); return s.slice(i + a.length, s.indexOf(b, i)); };

test('the editor loads editor-voice.js once, before the keyboard file it has to get in front of', () => {
  assert.equal(page.split("<script src='editor-voice.js' defer></script>").length - 1, 1);
  const keys = page.indexOf("<script src='editor-keys.js' defer></script>");
  assert.ok(keys > 0, 'the keyboard file is still loaded (or this check proves nothing)');
  assert.ok(page.indexOf("<script src='editor-voice.js' defer></script>") < keys);
});
test('the AI panel tool opens it, and the browser-voice tool that kept nothing is gone', () => {
  assert.ok(page.includes('{name:"Text to Speech",desc:"Type words, pick a voice, and it goes on your timeline"'));
  assert.ok(page.includes('window.NC_VOICE.open('));
  assert.ok(!page.includes('name:"Read It Aloud"') && !page.includes('speechSynthesis'));
});
test('the voices offered are the ones the server takes, in its order', () => {
  const theirs = vm.runInNewContext('(' + between(worker, 'const TTS_VOICES = ', ';') + ')');
  const mine = vm.runInNewContext('(' + between(js, 'var VOICES = ', ';') + ')');
  assert.equal(theirs.length, 8); assert.equal(mine.map((v) => v[0]).join(), Array.from(theirs).join());
  for (const v of mine) assert.ok(v.length === 3 && v[1] && v[2] && v[1] !== v[2], v[0] + ' is described in English and in Indonesian');
});
test('the most it lets somebody type is the most the server reads', () => {
  const theirs = +between(worker, 'const TTS_MAX_TEXT = ', ';'), mine = +between(js, 'var MAX = ', ';');
  assert.ok(theirs > 0); assert.equal(mine, theirs);
});
test('every line it shows has an Indonesian version, and the two are not the same words', () => {
  const W = vm.runInNewContext('(' + between(js, 'var WORDS = ', '\n  };') + '\n  })');
  const en = Object.keys(W.en).sort(), id = Object.keys(W.id).sort();
  assert.ok(en.length >= 20); assert.equal(id.join(), en.join());
  for (const k of en) { assert.ok(W.id[k].trim(), k); assert.notEqual(W.id[k], W.en[k], k); }
  /* a line with a blank to fill has the same blank in both */
  for (const k of en) assert.equal((W.id[k].match(/\{\w+\}/g) || []).sort().join(), (W.en[k].match(/\{\w+\}/g) || []).sort().join(), k);
  /* and the three lines the page itself gained are in the Indonesian table */
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync('i18n-id.js', 'utf8'), ctx);
  for (const k of ['Text to Speech', 'Type words, pick a voice, and it goes on your timeline', 'Opened.', 'Text to speech did not load. Reload the page and try again.']) {
    assert.ok(page.includes(JSON.stringify(k)), 'the page says: ' + k); assert.ok(ctx.window.NC_PHRASES[k] && ctx.window.NC_PHRASES[k].id, 'Indonesian for: ' + k); }
});
test('it sends the words and the voice, to /tts, with the headers every AI request carries, and nothing else', () => {
  assert.ok(js.includes("fetch(base + '/tts', { method: 'POST', headers: headers, body: JSON.stringify({ text: text, voice: voice })"));
  assert.ok(js.includes('window.ncAiHeaders()'));
  assert.equal(js.split('fetch(').length - 1, 1, 'one request in the whole file');
  assert.ok(!/innerHTML|insertAdjacentHTML|document\.write/.test(js), 'built from nodes and text, never a string of HTML');
});
