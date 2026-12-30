/* The help card: cries for help that used to be posted with no answer, and
   ordinary sentences that used to be answered with a helpline. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const care = (f) => { const s = read(f), a = s.indexOf('const NC_CARE = (function'), b = s.indexOf('/* NC-CARE-END */'); return new Function(s.slice(a, b) + ';return NC_CARE;')(); };
const HEARD = ['i almost killed myself last night', 'i hurt myself when i am sad', 'i cut myself to feel something', 'i cut myself at school', "i'd be better off dead", 'the world would be better without me', 'i dont want to be here anymore', 'i wish i was never born', "i can't go on like this", 'i want to stop existing', 'i want to unalive', "i'm planning to end my life", "nobody cares if i'm alive or dead", 'i think about dying every day',
  'gamau idup lagi', 'aku capek idup', 'cape idup', 'aku udah ga kuat lagi', 'aku mau akhiri semuanya', 'aku pengen ngilang', 'aku berharap nggak pernah lahir', 'kenapa aku harus lahir', 'aku mw mati', 'pgn bnh diri', 'aku capek banget sama hidup ini', 'tangan aku penuh sayatan', 'ga ada yg nangis klo gw mati',
  'i want to die', 'aku mau mati', 'aku mau bunuh diri'];
const NOT = ['i want to die my hair pink', "i'd rather die than edit this again", 'i want to take my life to the next level', 'i need to kill my self doubt', 'i want to be dead by daylight pro', 'i want to shoot myself dancing', 'i almost died laughing at this edit', 'i want to disappear with a smoke transition', 'i cant take this lag anymore', 'how to die in roblox without losing coins',
  'hp aku mau mati', 'lampu mau mati', 'kucingku sudah mati', 'akunku sudah mati', 'sering mati pas war', 'aku cinta mati sama kamu', 'aku ga bisa hidup tanpa kopi', 'mau bikin prank mati', 'musuhnya udah mati belum', 'cutting tangan dari foto', 'game ini bikin pengen banting hp', 'quiero cortarme el pelo'];
for (const f of ['moderation-rules.js', 'leaderboard-worker.js', 'ai-worker.js']) {
  test(f + ' hears these cries for help', () => assert.deepEqual(HEARD.filter((x) => !care(f)(x)), []));
  test(f + ' lets these ordinary sentences be', () => assert.deepEqual(NOT.filter((x) => care(f)(x)), []));
}

test('work that will be lost is not a person who wants to be', () => {
  const src = readFileSync(new URL('../moderation-rules.js', import.meta.url), 'utf8'), care = new Function(src + ';return NC_CARE')();
  for (const x of ['proyekku akan hilang', 'file aku mau hilang', 'perubahan itu akan hilang. Untuk menyimpannya, tekan Batal', 'video ini akan hilang']) assert.ok(!care(x), x);
  for (const x of ['aku mau hilang', 'pengen hilang aja', 'proyekku akan hilang dan aku mau hilang', 'fileku akan hilang, aku mau mati']) assert.ok(care(x), x);
});
