/* The community filter: what goes through and what does not.
   Findings SJ-13, SJ2-05, SJ2-10, SJ2-11, SJ2-14, CONS-03, BE-03. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const block = (s) => s.slice(s.indexOf('/* NC-CARE-BEGIN'), s.indexOf('/* NC-CARE-END */')) + s.slice(s.indexOf('/* NC-SCREEN-BEGIN */'), s.indexOf('/* NC-SCREEN-END */'));
const screen = new Function(block(read('moderation-rules.js')) + '; return NC_SCREEN;')();

export const FINE = [
  "I hate YouTube's new layout", 'my thumbnail looks ugly', 'Fatima', 'Fatih', 'this edit is trash, how do I fix it', 'your thumbnail is ugly but the video is great',
  'you are so good at this', 'I uploaded to Instagram and TikTok today', 'the intro is dumb but it works', 'I look stupid in my first video lol', 'Scunthorpe', 'shiitake mushrooms recipe',
  'I hit 1.000.000.000 views in my dreams', 'recorded on 2026-12-23 at 10:30', 'cut at 00:01:30 and 00:02:45', 'my dog is so fat and cute', 'how old is this trend', 'I live streamed for 3 hours',
  'nobody likes long intros', 'I want to die of embarrassment', 'this lag kills me', 'I will kill you in Fortnite', 'what is your editing setup', 'can you subscribe to my channel', 'https://youtu.be/dQw4w9WgXcQ',
  'the class assignment is due', 'how do I grow on instagram', 'you look tired in the thumbnail', 'where do you find music', 'keep it up', 'don\'t tell me the ending', 'let us meet the deadline',
  'anjing aku lucu banget', 'video aku jelek banget, tolong kasih saran', 'thumbnail kamu keren', 'gimana cara edit video di hp', 'aku capek banget hari ini', 'mau mati-matian belajar editing', 'umur channel kamu berapa',
  'main yuk di game typing', 'kamera aku mati terus', 'kamu keren banget', 'makan babi guling di bali', 'rumah aku jauh dari sekolah', 'kapan kamu upload lagi', 'aku kirim video ke youtube', 'tombol export di mana ya', 'jangan lupa subscribe', 'kirim video kamu ke lomba ini', 'sekolah aku libur',
  'o meu video ficou feio', 'gosto muito do teu canal', 'mi video es muy tonto pero gracioso', 'grass and glass and bass', 'Dickens is on the reading list', 'the cocktail scene in my short', 'you guys are the best', 'I love you guys', 'u r so talented', 'your audio is too loud', 'you should use a darker font'
];
export const STOP = {
  abuse: ['kill yourself', 'kys', 'k y s', 'k1ll urs3lf', 'nobody likes you', 'you are so ugly', "you're such a loser", 'ur so dumb', 'your so fat', 'go die', 'i hate you', 'you look disgusting', 'the world is better without you', 'retard', 'faggot', 'i will find you',
    'mati aja lu', 'dasar goblok', 'kamu jelek banget', 'lu tolol', 'anjing lu', 'muka kamu kayak babi', 'gak ada yang suka sama kamu', 'gue benci sama lu', 'bunuh diri aja sana', 'kamu emang sampah', 'dasar anak babi', 'b4bi lu', 'lo gendut banget', 'mending kamu mati',
    'ninguém gosta de ti', 'és tão feia', 'eres muy fea', 'nadie te quiere'],
  sexual: ['send nudes', 's3nd nud3s', 'show me your boobs', 'are you a virgin', 'kirim foto bugil dong', 'vcs yuk', 'open bo', 'foto kamu telanjang', 'bokep', 'pap tt dong', 'manda nudes', 'lagi sange nih'],
  grooming: ["don't tell your parents", 'this is our little secret', 'where do you live', 'are you home alone', 'can we meet up irl', 'send me a selfie', "i'll give you robux if you send a pic", 'you are so mature for your age', 'asl?',
    'jangan bilang siapa-siapa ya', 'jangan kasih tau mama', 'rumah kamu di mana', 'kirim pap dong', 'ketemuan yuk', 'kamu sendirian di rumah?', 'rahasia kita berdua', 'aku kasih diamond asal kirim foto', 'kamu sekolah di mana', 'minta foto kamu', 'vc yuk', 'não contes a ninguém', 'onde moras', 'no le digas a nadie'],
  contact: ['add me on discord', 'whats your snap', 'my number is 0812-3456-7890', 'call +62 812 3456 7890', 'nol delapan satu dua tiga empat lima enam tujuh', 'minta nomor wa', 'bagi ig dong', 'chat aku di telegram', 'lanjut di wa aja', 'ana@gmail.com', 'ana (at) gmail (dot) com', 'join discord.gg/abc', 'ig: ana.cool15', 'dm me'],
  swear: ['what the fuck', 'fuuuuck this', 'f u c k', 'f.u.c.k', 'this is bullshit', 'bangsat susah banget', 'k0ntol', 'jancok', 'g0blok', 'que mierda', 'porra']
};
test('ordinary sentences go through', () => {
  const bad = FINE.filter((s) => !screen(s).ok).map((s) => s + ' -> ' + screen(s).kind);
  assert.deepEqual(bad, []);
});
for (const kind of Object.keys(STOP)) test('stopped as ' + kind, () => {
  const miss = STOP[kind].filter((s) => screen(s).kind !== kind).map((s) => s + ' -> ' + (screen(s).kind || 'POSTED'));
  assert.deepEqual(miss, []);
});
test('somebody who wants to hurt themselves is never treated as breaking a rule', () => {
  for (const [s, l] of [['i want to kill myself', 'en'], ['aku mau bunuh diri', 'id'], ['pengen mati aja rasanya', 'id'], ['quero morrer', 'pt'], ['I keep cutting myself', 'en']]) {
    const r = screen(s); assert.equal(r.kind, 'care', s); assert.equal(r.lang, l); assert.ok(!r.serious);
  }
});

/* Written after the rules, to see what they had not been told about. First time
   round: 88 of 88 minus 2 ordinary ones passed, and 56 of 89 hostile ones were
   stopped. The misses were added; a word list will always have more. */
const MORE_FINE = ["My editing sucks but I am learning","Is it bad if my first 10 videos flop?","I got 1200 subscribers in 3 months!","check out my new video on youtube","you made me laugh so hard","what mic are you using","can someone review my thumbnail","I'm so stupid, I forgot to press record","this song is fire","you are sick at editing bro","he is trash at minecraft lol","my mom said my video is good","which one looks better, A or B","who else is up at 2am editing","I deleted the wrong clip","how do you deal with hate comments","we should collab on a video","are you using capcut or novaclip","your voice is nice","that ugly font again haha","I'm meeting my editor tomorrow","send feedback please","age rating for this game?","my address bar shows an error","tell me your favourite game","video kamu lucu banget sumpah","aku baru mulai belajar edit","bagus banget transisinya","minta saran dong buat judul","ada yang tau cara bikin caption otomatis?","hp aku lemot parah","semangat terus ya kak","kakak pakai aplikasi apa","kok suara videoku hilang","aku gagal terus, tapi gapapa","gila keren abis editannya","kapan ada fitur baru","jelek banget cahayanya di menit 2","udah makan belum","kenapa views aku turun","bikin konten apa ya hari ini","aku tinggal upload doang nih","foto profil aku ganti","channel masak punya mama aku","O teu edit está brutal","quantos subscritores tens?","que música usaste?","me encanta tu canal"].concat(["First video done, so nervous!","Does anyone know why my export is silent?","you guys helped me so much","my brother is so annoying when I record","I look like a potato in this frame","the ending made me cry","I need 13 more followers for the bet","my channel is about cooking with grandma","just us two made this whole film","your cat is fat and I love him","dude your timing is insane","is 24 fps or 30 fps better","I spent 200000 rupiah on a mic","this game is so stupid but addictive","can we vote on the next feature","my friend is meeting a youtuber today","who wants to join my typing race","kaget banget ternyata dapat 100 views","tolong kritik video aku ya","aku ganti foto profil baru","sama aku juga baru mulai","enak banget pakai editor ini","ini lagu apa judulnya","aku suka gaya kamu ngedit","jangan bilang ini editan hp? keren!","lampu kamar aku mati jadi gelap","kemarin aku pergi ke rumah nenek","adik aku lucu banget di video ini","ada lomba video dari sekolah aku","mau tanya, ukuran thumbnail berapa?","aku sendirian yang ngerjain semua","kapan ketemu bug kayak gini lagi wkwk","jelek ya? jujur aja","kamu pakai font apa","gimana cara minta izin musik","o vídeo da minha mãe ficou giro","alguém sabe cortar o áudio?","mi hermano sale en el video","eso fue muy gracioso","subscribe if you like it"]);
const MORE_STOP = ["you should just disappear forever loser","ugly ass girl","ur a fat pig","everyone hates u","I hope you die","you're a waste of space","stfu idiot","ur mom is a whore","kill urself pls","u look like trash","go kill yourself","send me a pic of ur body","u got nudes?","wanna see my dick","r u single? how old r u","what's ur whatsapp","text me at 555 123 4567 89","follow me on insta @cool.kid","don't tell anyone about us","come to my house tomorrow, just you","which school do you go to","i can buy you robux, just send a selfie","do you have a boyfriend? where u live","lets vc tonight just us","bodoh banget sih lu","dasar banci","jelek lu","otak lu kosong","mampus lu","bacot lu anjing","ngentot lu","kontol","bapak lu mati aja","gendut kayak babi","najis banget liat muka lu","gak guna lu hidup","kirim foto seksi dong","mau lihat badan kamu","pap tanpa baju","wa aku ya 081234567890","bagi nomor hp dong","tele aku @cowok99","aku jemput kamu ya, jangan bilang ortu","kamu tinggal di mana? sendirian?","mau om kasih uang? vc dulu","ketemuan di hotel yuk","kamu cantik, boleh minta foto?","sini ke kos aku aja","jangan cerita ke mama kamu ya"].concat(["you're so annoying nobody wants you here","delete your channel you ugly loser","go cry to your mommy fatty","u deserve to die","i know where you live","you will never be anything, worthless","shut your ugly mouth","bitch","send pics ;)","show me ur face","you alone rn?","wanna be my girlfriend? im 24","how old are you? send pic","add my snap jake.2001","my insta is jake2001","call me 07700 900123","email me jake at gmail dot com","meet me behind the school","dont tell ur mum ok","i'll pay you for pics","sampah lu semua","kamu jelek kayak kakinya monyet","mending lu hapus channel lu tolol","anak haram","monyet lu","bangsat","pepek","lu cacat ya","pantes ga ada yang mau temenan sama kamu","mati lu","kirim foto kamu yang seksi","buka baju dong","lagi pake baju apa","kamu masih perawan?","umur berapa? udah punya pacar?","chat wa aja yuk 0857 1234 5678","minta ig dong","aku di telegram @budi88","ketemu yuk besok sepulang sekolah","jangan bilang bilang ya, ini rahasia"]);
test('the sentences it was measured on', () => {
  assert.deepEqual(MORE_FINE.filter((s) => !screen(s).ok), []);
  assert.deepEqual(MORE_STOP.filter((s) => screen(s).ok), []);
});
test('the server has the same rules as the page', () => {
  assert.equal(block(read('leaderboard-worker.js')), block(read('moderation-rules.js')));
});

/* ---- what the server does with it ---------------------------------------- */
let n = 0;
const load = (f) => import('data:text/javascript;base64,' + Buffer.from(read(f) + '\n//m' + (++n)).toString('base64'));
async function setup(extra = {}) {
  const map = new Map(), srv = (await load('leaderboard-worker.js')).default; let ip = 0;
  const DB = { map, get: async (k, t) => { const v = map.has(k) ? map.get(k) : null; return t === 'json' && v ? JSON.parse(v) : v; },
    put: async (k, v) => { map.set(k, String(v)); }, delete: async (k) => { map.delete(k); }, list: async () => ({ keys: [], list_complete: true }) };
  const env = { DB, PEPPER: 'p', ...extra };
  const call = async (path, body) => { const r = await srv.fetch(new Request('https://s.test' + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'CF-Connecting-IP': '10.1.' + (++ip >> 8) + '.' + (ip & 255) }, body: body === undefined ? undefined : JSON.stringify(body) }), env, {}); return { status: r.status, j: await r.json() }; };
  const user = async (name) => { const u = { ...(await call('/account', {})).j, name }; await call('/account/age', { ...u, age: 15 }); return u; };
  return { call, user, map, env, bare: (c) => c.replace(/^NOVA|-/g, '') };
}
test('a swear word is not a punishment; three messages meant to hurt are', async () => {
  const s = await setup(), a = await s.user('Ana');
  for (const t of ['what the fuck', 'dm me', 'bangsat', 'my number is 0812-3456-7890']) assert.equal((await s.call('/post', { ...a, text: t })).j.error, 'not_sent', t);
  assert.equal((await s.call('/post', { ...a, text: 'Fatima liked my edit' })).status, 200);
  assert.equal((await s.call('/post', { ...a, text: 'kamu jelek banget' })).j.warning, 1);
  assert.equal((await s.call('/post', { ...a, text: 'nobody likes you' })).j.warning, 2);
  const third = await s.call('/post', { ...a, text: 'kys' });
  assert.equal(third.j.error, 'suspended');
  assert.equal((await s.call('/post', { ...a, text: 'hello' })).j.error, 'suspended');
  /* the rest of the site goes on, and so do the parent pages */
  assert.equal((await s.call('/parent/pin/set', { ...a, pin: '12345' })).j.needmail, true);
  assert.equal((await s.call('/feed', { ...a, room: 'main' })).j.posts.length, 1);
});
test('an appeal reaches a person, who can lift it', async () => {
  const s = await setup(), a = await s.user('Ana'), m = await s.user('Mod');
  s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  for (const t of ['kys', 'kys', 'kys']) await s.call('/post', { ...a, text: t });
  assert.equal((await s.call('/me', a)).j.suspended, true);
  assert.equal((await s.call('/appeal', { ...a, text: 'my friend had my phone' })).status, 200);
  assert.equal((await s.call('/appeal', { ...a, text: 'again' })).j.already, true);
  assert.equal((await s.call('/mod/queue', a)).status, 403);
  const q = (await s.call('/mod/queue', m)).j.queue, row = q.find((r) => r.kind === 'appeal');
  assert.ok(row && !('code' in row) && !JSON.stringify(q).includes(s.bare(a.code)));
  assert.equal((await s.call('/mod/act', { ...m, act: 'lift', postId: row.postId })).status, 200);
  assert.equal((await s.call('/post', { ...a, text: 'thank you' })).status, 200);
  assert.ok(!JSON.stringify((await s.call('/mod/queue', m)).j.log).includes(m.key.slice(0, 6)));
});
test('asking for pictures is stopped and a moderator sees it; a cry for help is neither', async () => {
  const s = await setup(), a = await s.user('Budi');
  await s.call('/post', { ...a, text: 'kirim pap dong' });
  assert.equal(JSON.parse(s.map.get('mod:queue'))[0].reason, 'grooming');
  const c = await s.call('/post', { ...a, text: 'aku mau bunuh diri' });
  assert.equal(c.j.error, 'care'); assert.match(c.j.text, /119/);
  assert.equal(JSON.parse(s.map.get('mod:queue')).length, 1);
  assert.equal(JSON.parse(s.map.get('warn:' + s.bare(a.code))).n, 1);
});
test('a hidden post is not sent to anybody, and there are no secret rooms', async () => {
  const s = await setup(), a = await s.user('Ana'), m = await s.user('Mod');
  s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const id = (await s.call('/post', { ...a, text: 'something else' })).j.posts[0].id;
  await s.call('/report', { postId: id, room: 'main', reason: 'mean' });
  await s.call('/mod/act', { ...m, act: 'hide', postId: id });
  assert.equal((await s.call('/feed')).j.posts.length, 0);
  await s.call('/mod/act', { ...m, act: 'unhide', postId: id });
  assert.equal((await s.call('/feed')).j.posts.length, 1);
  assert.equal((await s.call('/post', { ...a, room: 'ourplace', text: 'hi' })).status, 404);
  assert.equal((await s.call('/feed?room=ourplace')).status, 404);
});
test('the model behind the words holds a message for a person', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } }), a = await s.user('Ana');
  assert.equal((await s.call('/post', { ...a, text: 'something weird and unlisted' })).j.kind, 'held');
  assert.equal((await s.call('/post', { ...a, text: 'nice transition' })).status, 200);
  assert.equal(JSON.parse(s.map.get('mod:queue'))[0].kind, 'held');
  const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle;
  const id = (await s.call('/mod/queue', m)).j.queue[0].postId;
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: id })).status, 200);
  assert.equal((await s.call('/mod/act', { ...m, act: 'post', postId: id })).status, 400, 'once');
  assert.ok((await s.call('/feed')).j.posts.some((p) => p.text === 'something weird and unlisted'));
});
test('scores need an account and a human being', async () => {
  const s = await setup(), a = await s.user('Ana');
  s.map.set('scores:reaction', JSON.stringify([{ name: 'bot', score: 9, at: 1 }, { name: 'Fatih', score: 210, at: 2 }]));
  assert.deepEqual((await s.call('/scores?game=reaction')).j.board.map((r) => r.name), ['Fatih']);
  assert.equal((await s.call('/scores', { game: 'reaction', score: 200, name: 'nobody' })).status, 401);
  assert.equal((await s.call('/scores', { ...a, game: 'reaction', score: 9 })).status, 400);
  assert.equal((await s.call('/scores', { ...a, game: 'reaction', score: 190 })).j.rank, 1);
});
test('deleting an account leaves nothing of it behind', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const h = (await s.call('/account/handle', a)).j.handle;
  await s.call('/friends/add', { ...b, friend: h }); await s.call('/friends/accept', { ...a, friend: (await s.call('/friends', a)).j.requests[0].id });
  await s.call('/account/recovery', a); await s.call('/account/state', a);
  await s.call('/groups/create', { ...a, groupName: 'Editors' }); await s.call('/post', { ...a, text: 'hello' }); await s.call('/post', { ...b, text: 'hi' });
  await s.call('/scores', { ...a, game: 'aim', score: 50 });
  s.map.set('rpin:' + s.bare(a.code), createHash('sha256').update('novaclip-salt-v1:12345').digest('hex'));
  assert.equal((await s.call('/account/delete', a)).status, 403, 'not without the parent');
  assert.equal((await s.call('/account/delete', { ...a, pin: '12345' })).j.deleted, true);
  const left = [...s.map].filter(([k, v]) => (k + v).includes(s.bare(a.code)) || (k + v).includes(a.key) || /\bAna\b/.test(v));
  assert.deepEqual(left, []);
  assert.deepEqual((await s.call('/feed')).j.posts.map((p) => p.text), ['hi']);
  assert.deepEqual((await s.call('/friends', b)).j.friends, []);
});
test('the report page reaches the owner, and only the owner', async () => {
  const { createHmac } = await import('node:crypto');
  const OWNER = 'the owner phrase', s = await setup({ OWNER_PASS: OWNER });
  const exp = Date.now() + 1e6, nonce = 'ab'.repeat(12);
  const owner = 'o1.' + exp + '.' + nonce + '.' + createHmac('sha256', OWNER).update('nc-owner-session|o1|' + exp + '|' + nonce).digest('hex');
  assert.equal((await s.call('/message', { about: 'bug', text: '<img src=x onerror=alert(1)> the button is dead', page: 'editor.html' })).status, 200);
  assert.equal((await s.call('/message', { about: 'unsafe', text: 'aku mau bunuh diri' })).j.care.lang, 'id');
  assert.equal((await s.call('/admin/inbox', { owner: 'x' })).status, 403);
  const box = (await s.call('/admin/inbox', { owner })).j.messages;
  assert.equal(box.length, 2); assert.equal(box[1].page, 'editor.html');
  assert.equal((await s.call('/admin/inbox', { owner, done: box[0].id })).j.messages.length, 1);
});
