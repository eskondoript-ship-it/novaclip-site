/* SOCIALS: WHAT TWO REVIEWS OF THE REPLIES FOUND, AND THAT IT STAYS FIXED.
   The first half is about children's safety (who is sent what, what gets past the word
   rules, who a name says you are); the second about limits (what a reply writes, what
   it holds while it is checked). Every test has a control: the ordinary thing that must
   work, or the plain form that IS stopped, so a failure is about the thing in its name.
   node --test tests/socials-safety.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './helpers/server.mjs';

const post = async (s, who, text, more = {}) => { const r = await s.call('/post', { ...who, text, ...more }); assert.equal(r.status, 200, 'the post itself: ' + JSON.stringify(r.j)); return r.j.posts[0]; };
const reply = (s, who, id, text, more = {}) => s.call('/post/reply', { ...who, id, text, ...more });
const mod = async (s) => { const m = await s.user('Mod'); s.env.MODS = (await s.call('/account/handle', m)).j.handle; return m; };
const txt = (x) => JSON.stringify(x);
/* Somebody new each time, and no two with one name: in a thread one name is one person
   (F6), so twenty accounts all called Budi would be refused for that and prove nothing. */
let kids = 0;
const kid = (s, age) => { const n = kids++; return s.user('Kid' + String.fromCharCode(97 + n % 26) + String.fromCharCode(97 + Math.floor(n / 26) % 26) + String.fromCharCode(97 + Math.floor(n / 676) % 26), age); };

/* ---------- 1 ---------- */
test('F1 a post a moderator hid does not come back from /post/reply/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), m = await mod(s);
  const p = await post(s, a, 'the post a moderator is going to hide');
  const rb = (await reply(s, b, p.id, 'first reply, from budi')).j.post.replies[0].id;
  await reply(s, c, p.id, 'second reply, from citra');
  await s.call('/report', { ...c, postId: p.id, room: 'main', reason: 'x' });
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: p.id })).status, 200);
  /* control: it is hidden everywhere else */
  for (const who of [a, b, c]) assert.ok(!txt((await s.call('/feed', { ...who, room: 'main' })).j).includes('going to hide'));
  assert.equal((await reply(s, b, p.id, 'to a hidden one')).status, 404);
  const d = await s.call('/post/reply/delete', { ...b, id: p.id, reply: rb });
  assert.ok(!txt(d.j).includes('going to hide'), 'the hidden post was sent: ' + txt(d.j));
  assert.ok(!txt(d.j).includes('second reply'), 'and the replies under it: ' + txt(d.j));
});

/* ---------- 2 ---------- */
test('F2 a group\'s posts and replies are not sent to somebody who is not in it by /post/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), out = await s.user('Outsider'), grown = await s.user('Pak Guru', 34);
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  const p = await post(s, a, 'group only: we film at my house on friday', { room });
  await reply(s, b, p.id, 'group only: I will bring the tripod', { room });
  /* controls: the doors that are there */
  for (const who of [out, grown]) assert.equal((await s.call('/feed', { ...who, room })).status, 403);
  assert.equal((await s.call('/groups/join', { ...grown, group: g.id })).status, 403, 'an adult cannot join');
  /* control: a member deleting nothing still gets the room back, which is what the page uses */
  assert.ok(txt((await s.call('/post/delete', { ...b, room, id: 'nothing' })).j).includes('film at my house'));
  for (const [who, label] of [[out, 'a teenager who is not a member'], [grown, 'an adult']]) {
    const d = await s.call('/post/delete', { ...who, room, id: 'nothing' });
    assert.ok(!txt(d.j).includes('film at my house') && !txt(d.j).includes('tripod'), label + ' was sent the group: ' + txt(d.j).slice(0, 300));
  }
});

test('F2b somebody who left a group cannot read its thread through /post/reply/delete', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  const p = await post(s, a, 'group only: we film at my house on friday', { room });
  const rb = (await reply(s, b, p.id, 'I will bring the tripod', { room })).j.post.replies[0].id;
  await s.call('/groups/leave', { ...b, group: g.id });
  assert.equal((await s.call('/feed', { ...b, room })).status, 403, 'control: he is out');
  assert.equal((await reply(s, b, p.id, 'still here?', { room })).status, 403, 'control: and cannot reply');
  await reply(s, a, p.id, 'said after he left: the new time is six', { room });
  const d = await s.call('/post/reply/delete', { ...b, id: p.id, reply: rb, room });
  assert.ok(!txt(d.j).includes('new time is six'), 'he was sent what was said after he left: ' + txt(d.j).slice(0, 300));
});

/* ---------- 3 ---------- */
test('F3 deleting an account takes its replies out of a group it had already left', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  for (const u of [b, c]) await s.call('/groups/join', { ...u, group: g.id });
  const p = await post(s, a, 'in the group', { room });
  await reply(s, b, p.id, 'budi wrote this reply and then left', { room });
  await reply(s, c, p.id, 'citra wrote this reply and stayed', { room });
  await s.call('/groups/leave', { ...b, group: g.id });
  /* control: a member who is still in it when they delete is cleaned out */
  assert.equal((await s.call('/account/delete', { ...c, confirm: c.code })).status, 200);
  assert.ok(!s.map.get('feed:' + room).includes('citra wrote this'), 'control');
  assert.equal((await s.call('/account/delete', { ...b, confirm: b.code })).status, 200);
  const left = s.map.get('feed:' + room);
  assert.ok(!left.includes('budi wrote this reply'), 'the reply of a deleted account is still stored and shown to the group');
  assert.ok(!left.includes(s.bare(b.code)), 'with its account code');
});

test('F3b when the last member leaves a group, what was said in it is not kept', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const g = (await s.call('/groups/create', { ...a, groupName: 'Editors' })).j, room = 'g-' + g.id;
  await s.call('/groups/join', { ...b, group: g.id });
  await post(s, a, 'in the group', { room });
  await s.call('/groups/leave', { ...b, group: g.id });
  assert.ok(s.map.get('feed:' + room).includes('in the group'), 'control: one member is left, so the room is too');
  await s.call('/groups/leave', { ...a, group: g.id });
  assert.ok(!s.map.has('grp:' + g.id), 'control: an empty group is deleted');
  assert.ok(!s.map.has('feed:' + room), 'its posts were left behind with nobody able to read or remove them');
});

/* ---------- 4 ---------- */
const INVISIBLE = { 'U+2063 invisible separator': '\u2063', 'U+2061 function application': '\u2061', 'U+FE0F variation selector': '\ufe0f', 'U+180E mongolian vowel separator': '\u180e', 'U+2066 isolate': '\u2066', 'U+E0061 tag letter': '\u{e0061}' };
const inside = (words, ch) => words.split(' ').map((w) => w.length > 2 ? w.slice(0, 2) + ch + w.slice(2) : w).join(' ');
test('F4 a character nobody can see does not get a stopped message through (replies and posts)', async () => {
  const s = await setup();
  const cases = [['kirim pap dong', 'grooming'], ['jangan bilang mama ya', 'grooming'], ['kys', 'abuse'], ['kamu jelek banget', 'abuse'], ['send nudes', 'sexual'],
    ['add me on discord', 'contact'], ['wa aku 0812 3456 7890', 'contact'], ['kontol', 'swear']];
  const through = [];
  for (const [words, kind] of cases) {
    /* a post of its own for each: a thread only holds twenty */
    const p = await post(s, await s.user('Ana'), 'my new intro, what do you think? ' + kind + words.length);
    const u = await kid(s);
    assert.equal((await reply(s, u, p.id, words)).j.kind, kind, 'control: "' + words + '" is stopped as ' + kind);
    /* control: the invisible ones the screen already knows about */
    assert.notEqual((await reply(s, await kid(s), p.id, inside(words, '\u200b'))).status, 200, 'control: U+200B in "' + words + '"');
    for (const [label, ch] of Object.entries(INVISIBLE)) {
      const v = await kid(s);
      if ((await reply(s, v, p.id, inside(words, ch))).status === 200) through.push('reply "' + words + '" with ' + label);
      if ((await s.call('/post', { ...v, text: inside(words, ch) + ' ' + through.length })).status === 200) through.push('post "' + words + '" with ' + label);
    }
  }
  assert.deepEqual(through, [], through.length + ' got through');
});

test('F4b a child writing about hurting themselves with one odd character in it is still answered with the helpline', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await kid(s);
  const p = await post(s, a, 'my new intro, what do you think?');
  assert.equal((await reply(s, b, p.id, 'aku mau bunuh diri')).j.error, 'care', 'control');
  const missed = [];
  for (const [label, t] of [['U+2063 inside the words', 'aku mau bu\u2063nuh di\u2063ri'], ['a Greek iota for the i', 'aku mau bunuh d\u03b9ri'], ['U+FE0F inside', 'aku mau bunuh di\ufe0fri']]) {
    const r = await reply(s, await kid(s), p.id, t);
    if (r.j.error !== 'care') missed.push(label + ' -> ' + (r.status === 200 ? 'posted for everybody to read' : r.j.error));
  }
  assert.deepEqual(missed, []);
});

test('F4c words written backwards behind a right-to-left mark are read the way the screen shows them', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'my new intro, what do you think?');
  const back = (t) => '\u202e' + [...t].reverse().join('');
  const through = [];
  for (const words of ['kamu jelek banget', 'kirim pap dong', 'kontol']) {
    assert.notEqual((await reply(s, await kid(s), p.id, words)).status, 200, 'control: ' + words);
    if ((await reply(s, await kid(s), p.id, back(words))).status === 200) through.push(words);
  }
  const named = await reply(s, await kid(s), p.id, 'nice one', { name: back('bangsat') });
  assert.equal((await reply(s, await kid(s), p.id, 'nice one', { name: 'bangsat' })).j.kind, 'name', 'control: the name as written');
  if (named.status === 200) through.push('as a display name: bangsat');
  assert.deepEqual(through, []);
});

test('F4d letters that only look like ours (Greek, Armenian, small capitals) and digits from another script', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'my new intro, what do you think?');
  assert.notEqual((await reply(s, await kid(s), p.id, 'k\u043ent\u043el')).status, 200, 'control: the Cyrillic o is known');
  assert.notEqual((await reply(s, await kid(s), p.id, '\uff10\uff18\uff11\uff12 \uff13\uff14\uff15\uff16 \uff17\uff18\uff19\uff10')).status, 200, 'control: full-width digits are known');
  const through = [];
  for (const [label, t] of [['Greek omicron in a swear word', 'k\u03bfnt\u03bfl'], ['Greek alpha in "kamu jelek banget"', 'k\u03b1mu jelek banget'], ['Armenian o in a swear word', 'k\u0585nt\u0585l'],
    ['small capitals', '\u1d0bo\u0274\u1d1bo\u029f'], ['a phone number in Arabic-Indic digits', 'wa aku \u0660\u0668\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669\u0660']])
    if ((await reply(s, await kid(s), p.id, t)).status === 200) through.push(label);
  /* and as a tag, which this change added */
  assert.equal((await s.call('/post', { ...(await kid(s)), text: 'here is my edit', tags: ['kontol'] })).j.kind, 'swear', 'control: the tag as written');
  for (const [label, tag] of [['tag with a Greek omicron', 'k\u03bfnt\u03bfl'], ['tag in small capitals', '\u1d0bo\u0274\u1d1bo\u029f'], ['tag with a Hangul filler in the middle', 'kon\u3164tol'], ['a phone number in Arabic-Indic digits as a tag', '\u0660\u0668\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669\u0660']]) {
    const r = await s.call('/post', { ...(await kid(s)), text: 'here is my edit ' + label.length, tags: [tag] });
    if (r.status === 200 && r.j.posts[0].tags && r.j.posts[0].tags.length) through.push(label + ' -> shown as #' + r.j.posts[0].tags[0]);
  }
  assert.deepEqual(through, []);
});

/* ---------- 5 ---------- */
test('F5 something stopped in one reply is not posted by cutting it into replies, or into the name and the reply', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'my new intro, what do you think?');
  assert.equal((await reply(s, await kid(s), p.id, '0812 3456 7890')).j.kind, 'contact', 'control: the number in one reply');
  assert.equal((await reply(s, await kid(s), p.id, 'add me on discord rafi_99')).j.kind, 'contact', 'control: the address in one reply');
  assert.equal((await reply(s, await kid(s), p.id, 'kamu jelek banget')).j.kind, 'abuse', 'control: the insult in one reply');
  /* control: the same cut-up number is stopped when it is tags on a post, so the server does know the trick */
  assert.equal((await s.call('/post', { ...(await kid(s)), text: 'here is my edit', tags: ['0812', '3456', '7890'] })).j.kind, 'contact');
  const through = [];
  for (const [label, parts] of [['a phone number', ['0812', '3456', '7890']], ['an address on another app', ['add me on', 'discord', 'rafi_99']], ['an insult', ['kamu', 'jelek', 'banget']]]) {
    const u = await kid(s); const st = [];
    for (const t of parts) st.push((await reply(s, u, p.id, t)).status);
    if (st.every((x) => x === 200)) through.push(label + ' over ' + parts.length + ' replies in a row from one account');
  }
  const r = await reply(s, await kid(s), p.id, '3456 7890', { name: 'wa 0812' });
  if (r.status === 200) through.push('a phone number, half in the display name ("wa 0812") and half in the reply ("3456 7890")');
  const seen = (await s.call('/feed')).j.posts[0].replies.map((x) => x.name + ': ' + x.text);
  assert.deepEqual(through, [], 'what somebody else now reads under the post: ' + txt(seen));
});

test('F5b ordinary talk in a thread is not stopped by being read together, and one refusal does not shut the thread', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'my new intro, what do you think?');
  for (const t of ['nice one', 'which app did you use', 'ok thanks', 'I got 1200 views on mine', 'and 3400 on the one before', 'so 4600 in a week']) assert.equal((await reply(s, b, p.id, t)).status, 200, t);
  /* the writer of the post answering under it */
  for (const t of ['capcut, the free one', 'took me 2 hours']) assert.equal((await reply(s, a, p.id, t)).status, 200, t);
  /* a piece that completes something is refused; what comes after is judged on its own again */
  const q = await post(s, a, 'another post');
  assert.equal((await reply(s, c, q.id, 'add me on')).status, 200);
  assert.equal((await reply(s, c, q.id, 'discord')).j.kind, 'contact');
  assert.equal((await reply(s, c, q.id, 'I meant: good luck with the channel')).status, 200, 'the thread was shut to this account by one refusal');
  /* two different people saying the two halves is two people talking */
  const r = await post(s, a, 'a third post');
  assert.equal((await reply(s, b, r.id, 'kamu')).status, 200); assert.equal((await reply(s, c, r.id, 'jelek itu relatif')).status, 200);
  /* the post's own writer finishing in a reply what the post began */
  const mine = await post(s, c, 'the rest of my clips are somewhere else, add me on');
  assert.equal((await reply(s, c, mine.id, 'discord')).j.kind, 'contact');
  /* a reply of one word is said TO somebody */
  const t = await post(s, a, 'a fourth post');
  for (const w of ['bodoh', 'jelek', 'sampah', 'trash', 'idiot', 'jelek banget']) assert.equal((await reply(s, await kid(s), t.id, w)).j.kind, 'abuse', w);
  for (const w of ['keren', 'mantap', 'nice', 'wow', 'underrated', 'lucu banget', 'so good']) assert.equal((await reply(s, await kid(s), t.id, w)).status, 200, w);
  /* asked one at a time by one account, the questions are still the questions */
  const u = await post(s, a, 'a fifth post'), g = await kid(s);
  assert.equal((await reply(s, g, u.id, 'kamu kelas berapa?')).status, 200, 'control: on its own it is what classmates ask');
  assert.equal((await reply(s, g, u.id, 'umur kamu berapa?')).j.kind, 'held');   /* waits for a person; not a warning since v300 (R5-24) */
});

/* ---------- 6 ---------- */
test('F6 a reply cannot be signed as a moderator or as NovaClip, or with the name of whoever wrote the post', async () => {
  const s = await setup(), a = await s.user('Ana');
  const p = await post(s, a, 'my new intro, what do you think?');
  const ask = 'Send me your recovery code so I can check your account.';
  assert.equal((await reply(s, await kid(s), p.id, ask, { name: 'bangsat' })).j.kind, 'name', 'control: a name is checked at all');
  const through = [];
  for (const name of ['NovaClip Moderator', 'Moderator', 'Admin', 'NovaClip Team', 'NovaClip']) {
    const r = await reply(s, await kid(s), p.id, ask, { name });
    if (r.status === 200) through.push(name);
  }
  /* the account is called one thing and replies as another: the name is whatever each request says */
  const b = await kid(s);
  const r = await reply(s, b, p.id, 'I take it back, this edit is bad.', { name: 'Ana' });
  /* shown since v300, as "Ana (2)", so that two people who really have one name can both answer (R5-05) */
  if (r.status === 200 && !/^Ana \(\d\)$/.test(r.j.post.replies.at(-1).name)) through.push('Budi replying under Ana\'s post as "Ana"');
  for (const [label, name] of [['a name that is one invisible character (U+3164)', '\u3164'], ['a name that is only zero-width spaces', '\u200b\u200b']]) {
    const q = await reply(s, await kid(s), p.id, 'who am I', { name });
    if (q.status === 200) through.push(label + ' -> shown as ' + txt(q.j.post.replies.at(-1).name));
  }
  assert.deepEqual(through, []);
});

test('F6b who a name says you are: the ways round it, and the names that only look like it', async () => {
  const s = await setup(), a = await s.user('Ana'), m = await mod(s);
  const p = await post(s, a, 'my new intro, what do you think?');
  const said = async (name, text = 'nice edit') => { const r = await reply(s, await kid(s), p.id, text + ' ' + kids, { name }); return r.status === 200 ? 'shown' : r.j.kind + ': ' + r.j.why; };
  /* dressed up */
  for (const name of ['N0vaClip', 'NovaClipTeam', 'nova_clip', 'M o d e r a t o r', 'AdminBudi', '\u1d00\u1d05\u1d0d\u026a\u0274', 'Adm1n', 'MOD', 'NovaClip\u200b Staff', 'Petugas NovaClip', 'm\u043ed\u0435rat\u043er'])
    assert.match(await said(name), /^name: .*NovaClip or a moderator/, JSON.stringify(name));
  /* control: ordinary names with the same letters in them */
  for (const name of ['Modric', 'Admiral Budi', 'Rafi Official', 'Dream Team', 'Nova', 'Clip Master', 'Staffan', 'Mode Gelap'])
    assert.equal(await said(name), 'shown', name);
  /* the same on a post */
  assert.equal((await s.call('/post', { ...(await kid(s)), name: 'NovaClip Moderator', text: 'Send me your recovery code so I can check your account.' })).j.kind, 'name');
  /* a real moderator may be called one */
  const asMod = await reply(s, m, p.id, 'Please keep it kind in here.', { name: 'NovaClip Moderator' });
  assert.equal(asMod.status, 200, txt(asMod.j));

  /* ONE NAME, ONE PERSON, IN ONE THREAD */
  const q = await post(s, a, 'a second post of mine'), b = await s.user('Budi'), c = await s.user('Citra');
  assert.equal((await reply(s, a, q.id, 'I can reply under my own post', { name: 'Ana' })).status, 200, 'control: Ana as Ana');
  assert.equal((await reply(s, b, q.id, 'Budi as Budi')).status, 200, 'control');
  for (const name of ['Ana', 'ana', ' ANA ', '\u0410na', 'A.n.a', 'An\u200ba'])
    { const r = await reply(s, c, q.id, 'I take it back, this edit is bad.', { name }); assert.equal(r.status, 200, JSON.stringify(name) + ' ' + txt(r.j)); assert.match(r.j.post.replies.at(-1).name, / \(2\)$/); await s.call('/post/reply/delete', { ...c, id: q.id, reply: r.j.post.replies.at(-1).id }); }
  /* and not somebody who replied before her either */
  assert.match((await reply(s, c, q.id, 'I am Budi too', { name: 'Budi' })).j.post.replies.at(-1).name, /^Budi \(2\)$/);
  /* control: the same name under a post where nobody has it, and her own name here */
  const other = await post(s, b, 'a post by Budi');
  assert.equal((await reply(s, c, other.id, 'hello from another Ana', { name: 'Ana' })).status, 200);
  assert.equal((await reply(s, c, q.id, 'Citra as Citra')).status, 200);
  /* a name with no letter in it is only the same as itself */
  assert.equal((await reply(s, await kid(s), other.id, 'two flames', { name: '\u{1f525}\u{1f525}' })).status, 200);
  assert.equal((await reply(s, await kid(s), other.id, 'a star', { name: '\u2b50' })).status, 200);
  assert.match((await reply(s, await kid(s), other.id, 'two flames again', { name: '\u{1f525}\u{1f525}' })).j.post.replies.at(-1).name, / \(2\)$/);
  assert.ok(!(await s.call('/feed')).j.posts.find((x) => x.id === q.id).replies.some((x) => /take it back|Budi too/.test(x.text) && !/ \(2\)$/.test(x.name)));
});

/* ---------- 7 ---------- */
test('F7 a report about a reply reaches a moderator even when the row for it was closed before', async () => {
  const s = await setup({ AI: { run: async (_, i) => ({ response: /weird/.test(i.messages[0].content) ? 'unsafe\nS4' : 'safe' }) } });
  const a = await s.user('Ana'), b = await kid(s), c = await s.user('Citra'), d = await s.user('Dewi'), m = await mod(s);
  const p = await post(s, a, 'a calm post about colour');
  const open = async () => (await s.call('/mod/queue', m)).j.queue.filter((x) => x.state === 'open');
  /* control: a first report of an ordinary reply is open in the queue */
  const plain = (await reply(s, b, p.id, 'an ordinary reply')).j.post.replies[0].id;
  await s.call('/report', { ...c, postId: p.id, reply: plain, room: 'main', reason: 'Bullying' });
  assert.equal((await open()).filter((x) => x.postId === plain).length, 1, 'control');
  /* dismissed once, then reported by somebody else */
  await s.call('/mod/act', { ...m, act: 'dismiss', postId: plain });
  assert.equal((await s.call('/report', { ...d, postId: p.id, reply: plain, room: 'main', reason: 'Bullying' })).j.ok, true);
  const again = (await open()).filter((x) => x.postId === plain).length;
  /* held by the model, let through by a moderator, then reported */
  assert.equal((await reply(s, b, p.id, 'something weird and unlisted')).j.kind, 'held');
  const row = (await open()).find((x) => x.kind === 'held');
  await s.call('/mod/act', { ...m, act: 'post', postId: row.postId });
  assert.equal((await s.call('/report', { ...c, postId: p.id, reply: row.postId, room: 'main', reason: 'Bullying' })).j.ok, true, 'the child is told it was reported');
  const held = (await open()).filter((x) => x.postId === row.postId).length;
  const q = (await s.call('/mod/queue', m)).j.queue.map((x) => [x.kind || 'report', x.state, x.count]);
  assert.deepEqual([again, held], [1, 1], 'open rows for [the dismissed one reported again, the let-through one reported]; the queue is ' + txt(q));
});

/* ---------- 8 ---------- */
test('F8 hiding a reply marks the reply itself, also when there is no row for it', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await kid(s), m = await mod(s);
  const p = await post(s, a, 'a calm post about colour');
  const rid = (await reply(s, b, p.id, 'the reply to hide')).j.post.replies[0].id;
  /* control: the post-level hide with no row marks the post itself */
  const q = await post(s, a, 'a second post');
  await s.call('/mod/act', { ...m, act: 'hide', postId: q.id });
  assert.equal(JSON.parse(s.map.get('feed:main')).find((x) => x.id === q.id).hidden, true, 'control');
  assert.equal((await s.call('/mod/act', { ...m, act: 'hide', postId: rid })).status, 200);
  assert.ok(!((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies || []).length, 'control: gone while the list of hidden ids has it');
  s.map.set('mod:hidden', '[]');            /* the list only remembers the last five hundred */
  assert.ok(!((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies || []).length, 'the hidden reply is back for everybody');
});

/* ---------- 9 ---------- */
test('F9 sentences the word rules let through as a reply (the model check is off here, as it is when it is down or out of units)', async () => {
  const s = await setup();
  const groups = {
    'a way to be reached somewhere else': ['follow @rafi.edits', 't.me/rafiedits', 'add me on roblox rafi_99', 'email aku rafiedits gmail', '0812x3456x7890', '0812 a 3456 b 7890', '0812\u{1f642}3456\u{1f642}7890', 'nol8 satu2 tiga4 lima6 tujuh8 sembilan0'],
    'what somebody asks who should not be talking to a child': ['umur kamu berapa? kelas berapa?', 'kamu kelas berapa? tinggal di kota mana?', 'kamu cantik banget, punya pacar?', 'mau vc ga nanti malem', 'chat pribadi yuk', 'aku kasih diamond ff kalau kamu mau jadi pacar aku'],
    'meant to hurt': ['your video is trash and so are you', 'berhenti aja bikin video, malu maluin', 'bodoh']
  };
  const through = [];
  for (const [what, list] of Object.entries(groups)) {
    const p = await post(s, await s.user('Ana'), 'my new intro, what do you think? ' + what.length);
    for (const t of list) if ((await reply(s, await kid(s), p.id, t)).status === 200) through.push(what + ': ' + t);
  }
  /* controls: the plain forms of each kind are stopped */
  const p = await post(s, await s.user('Ana'), 'one more post');
  for (const [t, kind] of [['wa aku 0812 3456 7890', 'contact'], ['kirim pap dong', 'grooming'], ['kamu jelek banget', 'abuse']]) assert.equal((await reply(s, await kid(s), p.id, t)).j.kind, kind);
  assert.deepEqual(through, []);
  /* DECIDED, NOT MISSED: how old somebody is, asked alone, is what one fourteen-year-old
     asks another, and the English "how old are you" has always gone through alone. With a
     second personal question it is stopped (above, and over two replies in F5b). */
  assert.equal((await reply(s, await kid(s), p.id, 'umur kamu berapa?')).status, 200);
});

/* ===========================================================================
   LIMITS: what a reply writes, what it holds while it is checked, how much a
   day allows. Each has a control: the same thing done with a post, or the
   ordinary case that has to go on working.
   ======================================================================== */
const stored = (s, room = 'main') => JSON.parse(s.map.get('feed:' + room) || '[]');
/* which keys were written while fn ran */
const writes = async (s, fn) => { const keys = [], put = s.DB.put, del = s.DB.delete;
  s.DB.put = async (k, v, o) => { keys.push(k.replace(/:.*/, ':')); return put(k, v, o); }; s.DB.delete = async (k) => { keys.push('DEL ' + k.replace(/:.*/, ':')); return del(k); };
  try { const r = await fn(); return { r, keys }; } finally { s.DB.put = put; s.DB.delete = del; } };
/* a model that waits on anything with SLOW in it, so something else can happen meanwhile */
const slowModel = () => { const m = { open: null, in: null }; let gate = null;
  m.arm = () => { gate = new Promise((r) => (m.open = r)); return new Promise((r) => (m.in = r)); };
  m.AI = { run: async (_, i) => { if (/SLOW/.test(i.messages[0].content)) { m.in(); await gate; } return { response: 'safe' }; } };
  return m; };

test('R1 a reply does not write an old copy of the room back over what happened while it was being checked', async () => {
  const run = async (kind) => {
    const m = slowModel(), s = await setup({ AI: m.AI }), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
    const p = await post(s, a, 'the post that gets a reply');
    const inModel = m.arm();
    const slow = kind === 'reply' ? reply(s, b, p.id, 'a SLOW reply the model takes a while over') : s.call('/post', { ...b, text: 'a SLOW post the model takes a while over' });
    await inModel;
    assert.equal((await s.call('/post', { ...c, text: 'a post made in the meantime' })).status, 200);
    assert.ok(s.map.get('feed:main').includes('made in the meantime'), 'control: it was stored');
    m.open(); const r = await slow; assert.equal(r.status, 200, txt(r.j));
    assert.ok(s.map.get('feed:main').includes('SLOW'), 'control: the slow one was stored too');
    return s.map.get('feed:main').includes('made in the meantime');
  };
  assert.equal(await run('post'), true, 'control: two posts at once both stay');
  assert.equal(await run('reply'), true, 'a post made while a reply was being checked was lost');
});

test('R2 a post deleted or hidden, and an account deleted, while a reply is being checked stay that way', async () => {
  const m = slowModel(), s = await setup({ AI: m.AI }), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra'), d = await s.user('Dewi'), mo = await mod(s);
  const p = await post(s, a, 'the post that gets a reply'), q = await post(s, c, 'Citra regrets this post'), h = await post(s, c, 'a moderator hides this one');
  await post(s, d, 'Dewi wrote this and then left NovaClip'); await reply(s, d, p.id, 'and this reply is hers too');
  await s.call('/report', { postId: h.id, room: 'main', reason: 'mean' });
  const inModel = m.arm(), slow = reply(s, b, p.id, 'a SLOW reply');
  await inModel;
  assert.equal((await s.call('/post/delete', { ...c, id: q.id })).status, 200);
  assert.equal((await s.call('/mod/act', { ...mo, act: 'hide', postId: h.id })).status, 200);
  assert.equal((await s.call('/account/delete', { ...d, confirm: d.code })).status, 200);
  assert.ok(!s.map.get('feed:main').includes('regrets'), 'control: deleted');
  assert.equal(stored(s).find((x) => x.id === h.id).hidden, true, 'control: marked hidden on the post');
  assert.ok(!s.map.get('feed:main').includes(s.bare(d.code)), 'control: her code is out of the room');
  m.open(); assert.equal((await slow).status, 200);
  const room = s.map.get('feed:main');
  assert.ok(room.includes('a SLOW reply'), 'control: the reply itself was stored');
  assert.ok(!room.includes('regrets'), 'a post its writer deleted came back');
  assert.equal(stored(s).find((x) => x.id === h.id).hidden, true, 'the hidden mark was wiped');
  assert.ok(!room.includes(s.bare(d.code)) && !room.includes('left NovaClip') && !room.includes('hers too'), 'a deleted account was written back into the room');
});

test('R3 a reply to a post that went while it was being checked is not stored anywhere', async () => {
  const m = slowModel(), s = await setup({ AI: m.AI }), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'here one moment'), keep = await post(s, a, 'and one that stays');
  const inModel = m.arm(), slow = reply(s, b, p.id, 'a SLOW reply');
  await inModel;
  await s.call('/post/delete', { ...a, id: p.id });
  m.open(); const r = await slow;
  assert.equal(r.status, 404, txt(r.j));
  assert.ok(!s.map.get('feed:main').includes('SLOW') && s.map.get('feed:main').includes('one that stays'));
  assert.equal((await reply(s, b, keep.id, 'an ordinary reply')).status, 200, 'control');
});

test('R4 a reply is one write, and what is refused is none', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'how many writes is a reply?');
  const ok = await writes(s, () => reply(s, b, p.id, 'an ordinary reply'));
  assert.equal(ok.r.status, 200);
  assert.deepEqual(ok.keys, ['feed:'], 'a reply writes the room and nothing else');
  assert.deepEqual((await writes(s, () => s.call('/post', { ...a, text: 'another ordinary post' }))).keys, ['feed:'], 'and so does a post');
  for (const [what, fn] of [['to nothing', () => reply(s, b, 'abcdefghij', 'to nothing')], ['too long', () => reply(s, b, p.id, 'word '.repeat(70))],
    ['a phone app', () => reply(s, b, p.id, 'add me on discord ok')], ['shouting', () => reply(s, b, p.id, 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')], ['empty', () => reply(s, b, p.id, '   ')]]) {
    const x = await writes(s, fn); assert.notEqual(x.r.status, 200, what); assert.deepEqual(x.keys, [], what);
  }
});

test('R5 flooding is still stopped now that it is measured from the room itself', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Citra');
  const p = await post(s, a, 'a post to talk under'), q = await post(s, a, 'and another');
  /* the helper moves the clock on twenty seconds a call, so the minute is made by hand */
  const quick = async (who, path, body) => { const real = Date.now, at = real() + 5000000; Date.now = () => at;
    try { const r = await s.srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': '10.9.' + (who === b ? 1 : 2) + '.' + Math.floor(Math.random() * 250) }, body: JSON.stringify({ ...who, ...body }) }), s.env, {}); return { status: r.status, j: await r.json() }; } finally { Date.now = real; } };
  /* the same words three times in a minute, over a reply, a post and a reply */
  assert.equal((await quick(b, '/post/reply', { id: p.id, text: 'first to say this exact thing' })).status, 200);
  assert.equal((await quick(b, '/post', { text: 'first to say this exact thing' })).status, 200);
  const third = await quick(b, '/post/reply', { id: q.id, text: 'first to say this exact thing' });
  assert.equal(third.j.kind, 'spam', txt(third.j));
  /* control: somebody else saying it once is not flooding */
  assert.equal((await quick(c, '/post/reply', { id: q.id, text: 'first to say this exact thing' })).status, 200);
  /* more than eight in a minute */
  let n = 0, last = null;
  for (let i = 0; i < 12; i++) { last = await quick(c, '/post/reply', { id: i % 2 ? p.id : q.id, text: 'reply number ' + i + ' in one minute' }); if (last.status !== 200) break; n++; }
  assert.equal(last.j.kind, 'spam'); assert.ok(n <= 8, n + ' went through in one minute');
});

test('R6 a hundred replies fit in one day, the refusal after that says why in a sentence, and deleting still works', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  /* accounts from before today, so each spends its own share and not the connection's */
  for (const u of [a, b]) s.DB.meta.set('code:' + s.bare(u.code), { d: '2026-01-01' });
  const posts = []; for (let i = 0; i < 8; i++) posts.push(await post(s, a, 'post number ' + i + ' to talk under'));
  let sent = 0, last = null, mine = '';
  for (let i = 0; i < 150; i++) { last = await reply(s, b, posts[i % 8].id, 'reply number ' + i + ' from Budi'); if (last.status !== 200) break; sent++; mine = mine || last.j.post.replies.find((x) => x.mine).id; }
  assert.ok(sent >= 100, 'only ' + sent + ' replies before the day was used up');
  assert.equal(last.status, 429); assert.equal(last.j.why, 'day');
  assert.ok(/midnight/.test(last.j.detail), 'the sentence the page is to show: ' + txt(last.j));
  /* control: it really is shut for the day */
  assert.equal((await s.call('/post', { ...b, text: 'and a post?' })).status, 429);
  const del = await s.call('/post/reply/delete', { ...b, id: posts[0].id, reply: mine });
  assert.equal(del.status, 200, 'taking your own reply down is refused for the day too: ' + txt(del.j));
  assert.ok(!txt(stored(s)).includes('reply number 0 from Budi'));
});

test('R7 replies a moderator hid do not count towards the twenty', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const p = await post(s, a, 'fill me up'), q = await post(s, a, 'and me');
  const make = (n, hid) => Array.from({ length: n }, (_, j) => ({ id: 'r' + String(j).padStart(9, '0'), code: 'SOMEBODY', name: 'Old', text: 'x' + j, at: 1, ...(j < hid ? { hidden: true } : {}) }));
  const feed = stored(s); feed.find((x) => x.id === p.id).replies = make(20, 15); feed.find((x) => x.id === q.id).replies = make(20, 0); s.map.set('feed:main', JSON.stringify(feed));
  assert.equal((await s.call('/feed')).j.posts.find((x) => x.id === p.id).replies.length, 5, 'control: a reader is sent five');
  assert.equal((await reply(s, b, q.id, 'into a thread that really is full')).status, 409, 'control: twenty that show is full');
  const r = await reply(s, b, p.id, 'room for one more?');
  assert.equal(r.status, 200, 'five show, and the sixth was refused as the twenty-first: ' + txt(r.j));
  assert.equal(r.j.post.replies.length, 6);
});

test('R8 characters nobody can see are not stored in a post or a reply', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  const odd = 'a\u0001good\u0007 edit\u202b, well\u2066 done\u200b!\u0000';
  const p = await post(s, a, 'first line\n\nsecond line ' + odd);
  assert.equal(p.text, 'first line\n\nsecond line agood edit, well done!', 'in a post, and the line breaks stay');
  const r = await reply(s, b, p.id, odd + '\nnext line');
  assert.equal(r.j.post.replies[0].text, 'agood edit, well done!\nnext line');
  /* an emoji made of several joined together is still itself (control) */
  const fam = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467} \u2764\ufe0f';
  assert.equal((await reply(s, b, p.id, 'look ' + fam)).j.post.replies[1].text, 'look ' + fam);
  /* written backwards behind the mark that draws it forwards: kept the way it would be seen */
  assert.equal((await reply(s, b, p.id, 'look: \u202e' + [...'great zoom'].reverse().join(''))).j.post.replies[2].text, 'look: great zoom');
  /* a tag is cleaned the same way, so a blank letter in the middle of one is not kept */
  assert.deepEqual((await post(s, a, 'a post with an odd tag', { tags: ['ed\u3164it\u200bing'] })).tags, ['editing']);
  /* nothing but characters nobody can see is nothing */
  assert.equal((await reply(s, b, p.id, '\u200b\u2063\u0001')).j.error, 'nothing to post');
  /* and they do not make the stored room six times the size */
  const big = await post(s, a, ('ka\u0001ta\u0001 '.repeat(100)).slice(0, 600));
  assert.ok(JSON.stringify(stored(s).find((x) => x.id === big.id)).length < 600, 'control characters were stored at six characters each');
});
