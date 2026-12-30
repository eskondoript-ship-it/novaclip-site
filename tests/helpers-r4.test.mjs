/* The helpers that sit on every page: Ask Nova, the walkthrough, the floating window, the check of a new clip. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const pagePath = (p) => { const m = /function ncPagePath\(\) \{[\s\S]*?\n\}/.exec(read('nova.js'))[0]; return new Function('location', m + ';return ncPagePath;')({ pathname: p }); };
function ask(path = '/index.html', extra = {}) {
  const timers = [], w = { ncPagePath: pagePath(path), ...extra }; w.top = w.self = w;
  new Function('window', 'document', 'location', 'sessionStorage', 'setTimeout', 'setInterval', 'clearInterval', extra.src || read('nova-ask.js'))(w, extra.document || { readyState: 'loading', addEventListener() {} }, { pathname: path }, null, (f, ms) => timers.push([f, ms]), () => 1, () => {}); return { w, timers, to: (s) => (w.NC_ASK.match(s) || {}).id || '-' };
}
test('R4AI-07 Ask Nova: somebody in trouble gets the report page, somebody making a video does not', () => {
  const { to } = ask(), WANT = {
    unsafe: ['someone asked me for pictures', 'orang minta foto aku', 'ada yang ngancam aku', 'an adult is messaging me', 'stranger wants to meet me', 'he keeps asking for my address', 'cowok ini nyuruh aku kirim foto', 'orang asing ngajak ketemuan', 'someone bullied me in a video', 'he threatened to post my video', 'dia maksa aku kirim pap', 'someone is being creepy to me', 'report a user', 'aku takut sama orang ini', 'someone posted a video of me without asking', 'dia nyebarin foto aku', 'someone wants nudes', 'aku dibully di video', 'someone is making fake photos of me'],
    editor: ['i want to make a news report video', 'make a creepy video', 'gak bisa potong video', 'main character edit', 'how do i make a game video', 'play my video back', 'video about family', 'mama aku ulang tahun, mau bikin video', 'bikin video tentang bullying', 'edit a scary clip', 'i want to make a video about bullying', 'cara edit video game'],
    bug: ['the video editor is not working', 'editor error', 'export gak bisa', 'aplikasinya rusak'], photo: ['edit foto aku', 'crop my picture', 'my friend wants a picture edited'], games: ['i want to play a game', 'main game', 'bored'], family: ['parent controls', 'orang tua aku mau lihat', 'family dashboard'], socials: ['cari teman'] };
  assert.deepEqual(Object.entries(WANT).flatMap(([id, all]) => all.filter((s) => to(s) !== id).map((s) => s + ' -> ' + to(s) + ', not ' + id)), []);
});
