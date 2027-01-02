/* What the policies promise, held against the code and against each other. The English,
   Indonesian and Portuguese copies change together. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs'; import { langFiles } from './helpers/lang.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ');
const PRIV = ['privacy.html', 'privacy-id.html', 'privacy-pt.html'], TERMS = ['terms.html', 'terms-id.html'], raw = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const code = readdirSync(new URL('../', import.meta.url)).filter((f) => /\.(js|html)$/.test(f) && !/^(privacy|terms|policy|i18n)/.test(f)).concat(langFiles).map((f) => [f, raw(f)]);

test('R4SITE-01 no saved card is described: there is none', () => {
  for (const f of [...PRIV, ...TERMS]) assert.doesNotMatch(read(f), /last four digits|[Ee]mpat digit terakhir|quatro dígitos|that checkout is a demonstration|hanya demonstrasi|simulated purchase|Pembelian simulasi/, f);
  for (const f of TERMS) assert.match(read(f), /Stripe's own page|halaman milik Stripe sendiri/, f);
});
test('R4SITE-02 no list of sign-in attempts is promised', () => {
  for (const f of PRIV) assert.doesNotMatch(read(f), /sign-in attempts|percobaan masuk|tentativas de início de sessão/, f);
});
test('R4SITE-03 the policy says what the server keeps for an account', () => {
  for (const f of PRIV) { const s = read(f); assert.doesNotMatch(s, /What our server stores for your account is the progress|Yang disimpan server kami untuk akunmu adalah progres yang|O que o nosso servidor guarda da tua conta é o progresso que/, f); assert.doesNotMatch(/<meta name='description' content='([^']*)'/.exec(s)[1], /no email addresses|tanpa alamat email/, f);
    const at = s.search(/For an account, our server keeps|Untuk sebuah akun, server kami menyimpan|De uma conta, o nosso servidor guarda/); assert.ok(at > 0, f); const p = s.slice(at, at + 900); for (const w of [/display name|nama tampilan|nome de apresentação/, /\bage\b|usia|idade/, /certifica|sertifikat/i, /warnings|peringatan|avisos/, /parent|orang tua|pais/]) assert.match(p, w, f); }
  for (const f of TERMS) assert.doesNotMatch(read(f), /there is no copy on our side|tidak ada salinan di pihak kami/, f);
  const window = {}, document = { documentElement: { lang: 'en' }, querySelector: () => null, getElementById: () => null }; new Function('window', 'document', 'MutationObserver', 'location', raw('policy-short.js'))(window, document, class { observe() {} }, { pathname: '/' });
  const all = Object.values(window.NC_POLICY_SHORT).map((d) => d.t[6]); assert.equal(new Set(all).size, 18); for (const w of ['我们这边没有副本', 'मिटाया तो सब गया', 'no tenemos copia.', 'nous n\'avons pas de copie.', 'não temos cópia.', 'Wir haben keine Kopie.', 'copia.']) assert.ok(!all.some((x) => x.includes(w)), w);
});
test('R4SITE-04 the outside services named are the ones contacted, and all of them', () => {
  const used = code.filter(([f]) => !/worker\.js$/.test(f)).map(([, s]) => s.replace(/http-equiv="Content-Security-Policy"[^>]*>/g, '')).join('\n'); assert.match(used, /api\.imgflip\.com/); assert.match(used, /cdn\.jsdelivr\.net/); assert.doesNotMatch(used, /https:\/\/unpkg\.com|arcgisonline|maps\.googleapis\.com\/maps/);
  for (const f of PRIV) { const s = read(f); assert.doesNotMatch(s, /unpkg|ArcGIS|Google Maps/, f); assert.match(s, /imgflip/, f); assert.match(s, /jsDelivr/, f); } for (const f of TERMS) assert.doesNotMatch(read(f), /map providers|penyedia peta/, f);
});
test('R4SITE-05 the copies say what the English says', () => {
  assert.doesNotMatch(read('privacy-id.html'), /Akun adalah <strong>sebuah kode/); assert.match(read('privacy-id.html'), /Akun adalah <strong>kunci yang disimpan browser ini/); for (const f of TERMS) assert.doesNotMatch(read(f), /Your account is a code|Akunmu adalah sebuah kode/, f);
  assert.match(read('privacy-id.html'), /menambahkan aturan untuk pengguna remaja/); assert.match(read('privacy-id.html'), /dibaca dulu oleh model keamanan/); assert.match(read('privacy-id.html'), /setelah tanda tanya/); assert.match(read('privacy-pt.html'), /depois de um ponto de interrogação/); assert.match(read('privacy-id.html'), /nomor pembayaran itu sendiri/);
});
test('R4SITE-11 under 13: the answer is kept, and the page says so', () => {
  assert.match(raw('nova.js'), /localStorage\.setItem\('nc_user_age', String\(a\)\)/); for (const f of PRIV) { const s = read(f); assert.doesNotMatch(s, /under 13 we do not keep|kami tidak menyimpan apa yang kamu ketik|não guardamos o que escreveste/, f); assert.match(s, /we keep that answer and nothing else about it|kami menyimpan jawaban itu saja|guardamos essa resposta e mais nada/, f); }
});
test('R4SITE-17 how long things are kept', () => {
  assert.match(raw('leaderboard-worker.js'), /'pintry:' \+ code, [^;]*expirationTtl: 7 \* 86400/);
  for (const f of PRIV) { const s = read(f); assert.doesNotMatch(s, /"just in case"|"untuk berjaga-jaga"|"por via das dúvidas"/, f); assert.match(s, /seven days|tujuh hari|sete dias/); assert.match(s, /26 (hours|jam|horas)/, f); assert.match(s, /90 days after a moderator|90 hari setelah moderator|90 dias depois de um moderador/, f); }
  for (const f of TERMS) { assert.doesNotMatch(read(f), /Nothing on this site is removed by an automatic system|Tidak ada apa pun di situs ini yang dihapus oleh sistem otomatis/, f); assert.match(read(f), /No copyright removal is made by an automatic|Tidak ada penghapusan karena hak cipta yang dilakukan oleh sistem otomatis/, f); }
});
test('R4SITE-17 a handled report leaves the moderators\' list after 90 days, an open one waits', () => {
  const w = raw('leaderboard-worker.js'), i = w.indexOf('function liveQueue('); assert.ok(i > 0); const live = new Function(w.slice(i, w.indexOf('\n}', i) + 2) + '; return liveQueue;')();
  const now = Date.UTC(2027, 5, 1), d = 86400000, ids = (q) => live(q, now).map((r) => r.id).join();
  assert.equal(ids([{ id: 'open', state: 'open', at: 1 }, { id: 'old', state: 'dismissed', done: now - 91 * d }, { id: 'new', state: 'hidden', done: now - 89 * d }]), 'open,new');
  const legacy = live([{ id: 'x', state: 'dismissed', at: 1 }], now); assert.equal(legacy[0].done, now, 'handled before there was a date: the clock starts now');
  assert.equal(live([{ id: 'x', state: 'open', done: 5 }], now)[0].done, undefined, 'opened again'); assert.equal(live([{ id: 'l', state: 'hidden', lesson: 'a', done: 5 }], now).length, 1, 'a hidden lesson can still be put back');
  assert.doesNotMatch(w, /env\.DB\.(get|put)\('mod:queue'/, 'the list is read fresh and changed in one place');
  for (const l of w.split('\n')) if (/freshRow\(env, 'mod:queue'\)/.test(l)) assert.match(l, /liveQueue\(|\.filter\(/, 'read through liveQueue, or only counted');
});
test('the mark kept after an account is deleted is in the policy, with the days the worker uses', () => {
  const days = /'gone:'[^\n]*expirationTtl: (\d+) \* 86400/.exec(read('leaderboard-worker.js'))[1];
  for (const f of PRIV) assert.match(read(f), new RegExp(days + ' (days|hari|dias)'), f);
});
