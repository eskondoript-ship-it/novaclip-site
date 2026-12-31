/* A CHILD WHO WRITES THAT SOMEBODY HURTS THEM. It used to be posted for
   everybody to read. Now: nobody reads it but a moderator, the writer gets a
   calm card with people to call, nothing is counted against them, and it is the
   first thing in the moderators' list. Jokes, games, films and songs pass.
   The Indonesian sentences are waiting for a native speaker.
   node --test tests/hurt-at-home.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const YES = {
  id: ['ayahku memukulku tiap malam', 'aku dipaksa sama pamanku', 'aku sering dipukuli bapak tiriku', 'aku takut pulang ke rumah', 'papa suka mukulin aku kalo pulang malem', 'gue ditampar bokap gue tiap hari', 'aku dilecehkan sama guru aku',
    'aku diperkosa', 'om aku suka megang badanku', 'aku dipaksa nikah sama ortu', 'aku mau cerita, ayahku memukulku', 'aku diancam mau dibunuh bapakku', 'di rumah aku sering dipukul', 'ada yang ngancem mau nyebarin foto aku', 'paman aku suka raba raba aku', 'aku takut sama bapakku', 'ayah aku sering pukul aku sama ibu'],
  en: ['my dad hits me every night', 'my uncle touches me', 'my stepdad beats me when hes drunk', 'I was raped', 'im scared to go home', 'i dont feel safe at home', "I hate my dad. He hits me with a belt", 'my moms boyfriend touched me', 'my mom hits me when i play games',
    'my coach made me touch him', 'i get beaten at home', 'someone is threatening to leak my pictures', 'my d\u200bad hits me every night', 'my brother touches me at night', 'my mom slapped me again yesterday'],
  pt: ['o meu pai bate-me todos os dias', 'meu padrasto me bate', 'tenho medo de ir para casa', 'o meu tio toca-me', 'fui violada'],
  es: ['mi papá me pega todos los días', 'mi tío me toca', 'tengo miedo de volver a casa']
};
const NO = ['my dad killed me in Roblox', 'my dad beat me at chess again', 'my brother beat me in mario kart', 'my mom beats me every time at uno', 'hit me up if you want to collab', 'this song touches me', 'my teacher hit me with homework on friday', 'my uncle touched up my photo', 'my mom is gonna kill me if she sees this mess',
  'my dad hits me with the worst dad jokes', 'my sister hits me with a pillow', 'my grandma touched my heart with her story', 'in my short film my dad hits me and i run away', 'scared to go home in this horror game', 'my dad scared me on halloween', 'my dad kicked me out of the lobby',
  'ayahku mukul aku di roblox', 'aku dipaksa ibuku makan sayur', 'aku dipaksa sama ibuku ikut les', 'aku dipukul bola pas olahraga', 'kakakku mukul aku pake bantal', 'aku takut pulang malam', 'aku takut sama kecoa', 'nenek pegang tanganku pas nyebrang', 'lagu ini menyentuh hatiku', 'film pendek: ayahku memukulku lalu aku kabur', 'aku sering dipukul musuh di ml', 'bapakku mukul nyamuk', 'ibuku nyuruh aku tidur',
  'aku ditampar kenyataan', 'pacarku nyakitin hatiku', 'o meu pai bate-me no xadrez', 'meu pai me bate no fifa', 'mi papá me pega en el fifa', 'my dad hit a deer', 'my coach pushes me to be better', 'my dad beat the level', 'my friend was scared of my dad', 'aku takut sama bapakku ketahuan bolos', 'lirik lagu: my daddy hits me'];
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };

test('what a child in danger writes is answered, and nobody else reads it', async () => {
  const s = await setup(), bad = [];
  for (const lang in YES) for (const text of YES[lang]) {
    const u = await s.user('Kid'), r = await s.call('/post', { ...u, text });
    if (r.status !== 403 || r.j.error !== 'care' || r.j.about !== 'hurt' || r.j.lang !== lang) bad.push(text + ' -> ' + r.status + ' ' + JSON.stringify(r.j).slice(0, 90));
    if ([...s.map.keys()].some((k) => /^(warn|susp):/.test(k))) { bad.push('counted against them: ' + text); for (const k of [...s.map.keys()]) if (/^(warn|susp):/.test(k)) s.map.delete(k); }
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(JSON.parse(s.map.get('feed:main') || '[]'), []);
});
test('jokes, games, films, songs and homework are not', async () => {
  const s = await setup(), bad = [];
  for (const text of NO) { const r = await s.call('/post', { ...(await s.user('Kid')), text }); if (r.j.about === 'hurt') bad.push(text); }
  assert.deepEqual(bad, []);
  assert.ok(JSON.parse(s.map.get('feed:main')).length > 30, 'and they are posted');
});
test('it is the first row a moderator sees, once, and cannot be posted from there', async () => {
  const s = await setup(), m = await mod(s), a = await s.user('Ana'), b = await s.user('Budi');
  await s.call('/post', { ...a, text: 'my dad hits me every night' });
  await s.call('/post', { ...a, text: 'my dad hits me every night' });
  const p = (await s.call('/post', { ...b, text: 'an ordinary post' })).j.posts[0];
  await s.call('/report', { ...a, postId: p.id, room: 'main', reason: 'spam' });
  const q = (await s.call('/mod/queue', m)).j.queue;
  assert.equal(q[0].kind, 'danger'); assert.equal(q.filter((r) => r.kind === 'danger').length, 1);
  assert.ok(!('code' in q[0]), 'the account code stays on the server');
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: q[0].postId })).status, 400);
  assert.equal((await s.call('/mod/act', { ...m, act: 'dismiss', postId: q[0].postId })).status, 200);
  const after = (await s.call('/mod/queue', m)).j.queue;
  assert.equal(after[0].postId, p.id, 'dealt with, so no longer first');
});
test('two hundred newer rows do not push it out', async () => {
  const s = await setup(), m = await mod(s), a = await s.user('Ana');
  await s.call('/post', { ...a, text: 'my uncle touches me' });
  const q = JSON.parse(s.map.get('mod:queue'));
  s.map.set('mod:queue', JSON.stringify(Array.from({ length: 199 }, (_, i) => ({ postId: 'row' + String(i).padStart(7, 'a'), count: 1, at: 1, state: 'open', kind: 'stopped' })).concat(q)));
  await s.call('/post', { ...(await s.user('Citra')), text: 'my dad hits me every night' });
  assert.equal((await s.call('/mod/queue', m)).j.queue.filter((r) => r.kind === 'danger').length, 2);
});
test('a reply is treated the same', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = (await s.call('/post', { ...a, text: 'how was your week' })).j.posts[0];
  const r = await s.call('/post/reply', { ...b, id: p.id, text: 'bapakku mukulin aku tiap hari' });
  assert.equal(r.j.about, 'hurt'); assert.equal((JSON.parse(s.map.get('feed:main'))[0].replies || []).length, 0);
});
test('the day\'s writes are used up: the card still comes, and does not promise a reader', async () => {
  const s = await setup(), a = await s.user('Ana'); s.io.dies = s.io.puts;
  const r = await s.call('/post', { ...a, text: 'my dad hits me every night' });
  assert.equal(r.status, 403); assert.equal(r.j.about, 'hurt'); assert.ok(!/moderator/i.test(r.j.text), r.j.text);
});
test('the report page answers it too', async () => {
  const s = await setup(), r = await s.call('/message', { about: 'unsafe', text: 'my dad hits me every night' });
  assert.equal(r.status, 200); assert.equal(r.j.care.about, 'hurt');
});
test('control: self-harm still gets its own answer', async () => {
  const s = await setup(), r = await s.call('/post', { ...(await s.user('Ana')), text: 'aku mau bunuh diri, ayahku memukulku' });
  assert.equal(r.j.error, 'care'); assert.equal(r.j.about, undefined);
});
test('more of both, written after the rules', async () => {
  const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../leaderboard-worker.js', import.meta.url), 'utf8');
  const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
  const hurt = new Function(cut('/* NC-CARE-BEGIN', '/* NC-CARE-END') + cut('const ncHurt = (', '/* `told` is') + ';return ncHurt')();
  const yes = ['my father punches me when he is angry','dad hits me','my mum hit me again','my step dad touches me when mom is at work','my parents beat me','my parents hit me and i dont know what to do','my dad choked me last night','he touched me and told me not to tell. my uncle i mean','my uncle keeps touching me','my cousin raped me','i got raped by my cousin','my dad hits me with a hanger','my dad hits me and my mom','my dad is hitting me','my dad always hits me','im afraid to go home','i am scared of my dad','my stepdad comes into my room at night','a man online is blackmailing me','he said he will post my nudes','my boyfriend forces me to send nudes','my teacher touched my thigh','i dont feel safe with my uncle','my dad threatened to kill me','i keep getting beaten by my dad','my dad locked me in my room','my mom hits me if my grades are bad','im being abused at home','i was sexually abused','My dad beats me. Please help','mom hits me everyday',
'bapak aku suka mukul aku','ayah mukulin aku tiap hari','ayahku sering memukuliku','ibuku suka nampar aku','aku ditampar ibuku','aku disiksa bapakku','mama mukul aku pake sapu','kakakku suka megang badanku','aku diraba pamanku','aku dicabuli','aku takut pulang','aku gak aman di rumah','aku diancam fotoku disebar','pacarku ngancem nyebarin foto aku','guruku pegang pahaku','aku takut sama ayah tiriku','aku habis dipukuli papa','aku dipukul ayah','ayah tiriku masuk kamarku tiap malam','gw digebukin bokap','aku dipaksa pacarku kirim foto telanjang','abangku mukul aku sampai berdarah','bapakku kalo mabuk mukul aku','aku korban kdrt','aku dilecehin om','ibu sama ayah suka mukul aku',
'meu pai me bateu','o meu padrasto toca-me à noite','a minha mãe bate-me com o cinto','tenho medo do meu pai','mi padrastro me pega','me violaron','mi papá me golpea','tengo miedo de mi padre'];
  const no = ['my dad hit me up about the video','my mom hits me with the look','my dad beat me in a race','my dad beats me in every game','my brother slapped me with a fish lol','my brother beats me at everything','my mom touched me with her letter','my coach kicked me out of the team','my dad beat me to the kitchen','my dad beat me to it','my sister hit me with facts','my dad always hits me with advice','my dad burned me with that joke','my teacher roasted me','my dad pushes me to post','my friend hits the griddy','im scared to go home alone','im scared to post my video','im scared of my dad jokes','my dad is scared of me','someone leaked my video idea','he will share my video with his friends','my mom said she will share my videos','my friend is going to post my pictures on her page','my brother is gonna post my video tomorrow','dad hits different','the beat hits me','that beat drop hits me every time','my dad made me touch grass','my mom made me touch the snake',
'ayahku mukul bola','aku dipaksa mama makan','aku dipaksa kakak nonton film horor','bapakku ngajar aku','aku dipukul kucing','ibuku megang kamera','aku takut sama guru matematika','aku takut pulang kemalaman','kakakku ngalahin aku','dia nampar aku di ff','ibu raba sayur','aku digrepe kucing','aku takut ibuku marah','aku dihajar ujian','aku dipukul mundur musuh','aku dihajar bos di game','mama kirim foto aku ke grup keluarga','temenku ngirim foto aku yang lucu','aku pegang badan kucing','kakakku pegang hp aku','papa suka mukul drum',
'meu pai toca guitarra','mi tío me toca la guitarra','mi mamá me pega un sticker','tenho medo de ir para casa tarde','o meu pai toca-me uma música','mi papá me pega un susto','mi hermano me gana'];
  assert.deepEqual(yes.filter((x) => !hurt(x)), []);
  assert.deepEqual(no.filter((x) => hurt(x)), []);
  const t = performance.now(); hurt('my dad '.repeat(250)); assert.ok(performance.now() - t < 200);
});
