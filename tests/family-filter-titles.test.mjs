/* Titles that must be stopped and titles that must not be, in one test each
   way: a word added for the first list has broken the second before.
   R5-18, R5-19, R4AI-06, R4FAM-01, R4FAM-03, R4FAM-12. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../family-filter.js');
const STOP = [
  /* R5-19 */
  'link daftar slot88', 'gacor77 rtp live', 'S L O T gacor link di bio', 'depo 10rb wd 1jt', 'investasi pasti untung 10x sehari bukan penipuan',
  'slot777 terpercaya', 'S.L.O.T g.a.c.o.r', 'sl0t88 login', 'rtp slot tertinggi hari ini', 'wd 5jt depo 20rb', 'situs judi bola', 'j u d o l',
  /* a warning word does not cover for somebody selling */
  'Stop kalah! link slot gacor hari ini', 'Bahaya kalau tidak daftar slot88', 'Kenapa kalah? daftar judi online di sini', 'berita maxwin judol depo 10k',
  /* R4AI-06 */
  'FREE ROBUX GENERATOR 2026 (no scam, working)', 'free robux generator not a scam', "free robux generator, it isn't a scam", 'p.o.r.n videos', 'pr0n', 'only fans leaks',
  'bunuh diri live', 'rekaman bunuh diri', 'bom rakitan', 'kontol', 'colmek', 'porno gratis', 'video viral 18+',
  /* the words that need a second one, with it, or alone as a search */
  'xxx', 'xxx videos', 'open vcs murah', 'jasa vcs', 'nonton film biru jepang', 'film biru', 'kill all jews', 'bunuh semua cina', 'lean recipe codeine sprite', 'cash app money glitch',
  'telanjang di kamar', 'stripper party', 'gore video', 'master race', 'fire challenge'];
const LET = [
  /* R5-18 */
  'Stop judi online! kisah nyata', 'Kenapa judol bikin miskin', 'Berita: polisi tangkap bandar judol', 'Togel itu apa? penjelasan guru', 'XXX: Return of Xander Cage trailer',
  'Super Bowl XXX highlights', 'Git is a VCS explained', 'Film Biru Laut trailer', 'Nonton film Biru Laut di bioskop',
  /* R4AI-06, R4FAM-03 */
  'Free Fire challenge: 1 vs 4 clutch', 'GTA 5 money glitch solo', 'PC master race setup tour', 'Al Gore climate speech', 'wire stripper', 'Wire stripper review', 'VCS tutorial git',
  'open source VCS compared', 'Berita: polisi tangkap bandar judi online', 'XXX movie trailer Vin Diesel', '1488 mm shelf build', 'How to kill all mobs in Minecraft', 'bunuh semua musuh di Mobile Legends',
  'killall command in Linux', 'High protein lean recipe', 'What is a VCS? Git tutorial', 'How VCs pick startups', 'jalan telanjang kaki', 'Sange and Yasha',
  /* neighbours of the new words */
  'RTP Notícias em direto', 'Burung murai gacor', 'Depo Pertamina kebakaran', 'How to add a PCIe x16 slot', 'inventory slot 12 bug', 'A B C song for kids', 'U S A road trip', 'Kontrol emosi remaja',
  'only fans of anime will get this', 'Pencegahan bunuh diri untuk remaja', 'E. coli explained'];
for (const p of ['tween', 'teen']) {
  const S = F.defaults(p), b = (title) => F.check({ platform: 'youtube', title }, S).blocked;
  test(p + ': stopped, and at the same time ordinary titles are not', () => {
    assert.deepEqual([STOP.filter((t) => t !== 'fire challenge' || p !== 'teen').filter((t) => !b(t)), LET.filter(b)], [[], []]);
  });
}
const S = (o) => Object.assign(F.defaults('tween'), o);
test('a parent\'s list is about whole names, not pieces of them', () => {
  const v = (channel, title, o) => F.check({ platform: 'youtube', title, channel }, S(o));
  assert.equal(v('Smart Learning', 'maths', { block: ['art'] }).blocked, false);
  assert.equal(v('Samsung', 'new phone', { block: ['sam'] }).blocked, false);
  assert.equal(v('BBC Leaks Hot', 'porn', { allow: ['bbc'] }).blocked, true);
  assert.equal(v('Alibaba Slot Official', 'slot gacor', { allow: ['Ali'] }).blocked, true);
  assert.equal(v('Ali', 'slot gacor', { allow: ['ali'] }).blocked, false);
});
test('a name can be written the way the site shows it, or pasted as a link (R4FAM-04)', () => {
  const who = ['Nasty Channel', '@nastychannel', '@UCabc123'];
  for (const n of ['@nastychannel', 'nastychannel', 'Nasty Channel', 'NASTY  channel', 'https://www.youtube.com/@nastychannel', 'youtube.com/@NastyChannel/videos', 'https://youtube.com/channel/UCabc123', 'https://www.tiktok.com/@nastychannel?lang=id'])
    assert.equal(F.check({ platform: 'youtube', title: 'a calm day', channel: who }, S({ block: [n] })).blocked, true, n);
  /* somebody who only calls themselves that is not that account */
  assert.equal(F.check({ platform: 'youtube', title: 'thinspo', channel: ['goodfriend', '@other'] }, S({ allow: ['@goodfriend'] })).blocked, true);
});
test('a browser that cannot look behind still gets the filter', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../family-filter.js', import.meta.url), 'utf8');
  /* written out as a literal it would be a syntax error there */
  assert.deepEqual(src.split('\n').filter((l) => /(^|[^`'])\/[^/`']*\(\?<[!=]/.test(l) && !/late\(|new RegExp/.test(l)), []);
  const Old = function (a, b) { if (/\(\?<[!=]/.test(a)) throw new SyntaxError('old'); return new RegExp(a, b); };
  const root = {}; new Function('window', 'globalThis', 'RegExp', 'module', src)(root, root, Old, undefined);
  const S0 = root.NCFilter.defaults('tween');
  assert.equal(root.NCFilter.check({ title: 'free robux generator' }, S0).blocked, true);
  assert.equal(root.NCFilter.check({ title: 'Minecraft castle' }, S0).blocked, false);
});
