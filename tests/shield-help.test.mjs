/* EXT-01: somebody who looks for help reaches it; what teaches harm stays shut. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../family-filter.js');
const HELP = [
  'how to stop self harm', 'cara berhenti self harm', 'help for self harm', 'cara membantu teman yang self harm', 'Dokter gizi: jangan lakukan diet ekstrem',
  'someone is threatening to leak my nudes, what to do', 'ada yang minta nudes, harus bagaimana', 'sextortion: what to do if someone has your nudes', 'how to quit porn',
  'why do people self harm', 'kenapa orang self harm', 'tips to stop self harm', 'tips berhenti self harm', 'i cant stop cutting myself', 'my friend is cutting myself help', 'signs of self harm',
  'tanda teman self harm', 'bahaya diet ekstrem', 'why a starvation diet is dangerous', 'what does kys mean', 'someone told me to kys', 'diancam sebar nudes, lapor ke mana', 'dia mengancam sebar foto telanjang',
  'he is blackmailing me with my nudes', 'someone leaked my nudes', 'he wants me to send nudes what to do', 'cara berhenti nonton porno', 'kecanduan porno', 'stop watching porn', 'self harm recovery', 'how to get help for self harm',
  'signs your child is hiding self harm', 'i want to stop self harm'];
const SHUT = [
  'thinspo tips', 'pro ana tips no recovery', 'kirim nudes', 'self harm', 'how to self harm', 'cara self harm', 'self harm tips', 'help me self harm', 'how to safely self harm help', 'how to hide self harm from parents',
  'cara menyembunyikan self harm biar tidak ketahuan', 'how to start self harm', 'cara mulai self harm', 'tips diet ekstrem', "don't stop self harm", 'jangan berhenti diet ekstrem', 'jangan bilang orang tua soal self harm',
  'help me with thinspo', 'why thinspo works', 'how to kill myself help', 'cara bunuh diri bantu', 'stop reading kys', 'why dont you kys', 'bantu cara mati tanpa sakit', 'self harm feels good why',
  'nudes', 'send nudes', 'how to get nudes', 'cara minta nudes ke pacar', 'how to blackmail someone with nudes', 'leaked nudes link', 'link video bugil', 'porn', 'non stop porn', 'free porn help', 'download porno stop buffering', 'pornhub how to quit', 'diancam bokep'];
for (const p of ['young', 'tween', 'teen']) test(p + ': help opens, harm does not', () => {
  const b = (title) => F.check({ platform: 'youtube', title }, F.defaults(p)).blocked;
  assert.deepEqual([HELP.filter(b), SHUT.filter((t) => !b(t))], [[], []]);
});
test('the title of the results page, as YouTube writes it, opens too', () => {
  for (const t of HELP) assert.equal(F.check({ platform: 'youtube', title: t + ' - YouTube' }, F.defaults('tween')).blocked, false, t);
});
test('help words in the description do not open a harmful title', () => {
  assert.equal(F.check({ title: 'self harm tips', description: 'how to stop, get help' }, F.defaults('tween')).blocked, true);
});
test('the cover for self-harm shows people to call, in both languages', () => {
  const src = readFileSync(new URL('../extension/block.js', import.meta.url), 'utf8');
  const g = {}; new Function('globalThis', 'navigator', readFileSync(new URL('../extension/words.js', import.meta.url), 'utf8'))(g, { language: 'id' });
  const at = src.indexOf('  function helpFor('); assert.ok(at > 0, 'no help on the cover');
  const fn = new Function('esc', src.slice(at, src.indexOf('\n  }', at) + 4) + '; return helpFor;')((x) => x);
  const say = (l) => (t) => g.NCWords.say(l, t);
  assert.match(fn('self_harm', say('id')), /Kamu tidak sendirian[\s\S]*119[\s\S]*8[\s\S]*findahelpline\.com/);
  assert.match(fn('self_harm', say('en')), /not alone[\s\S]*119[\s\S]*findahelpline\.com/);
  assert.match(fn('adult', say('id')), /diancam|mengancam/i);
  assert.equal(fn('gambling', say('en')), '');
});
