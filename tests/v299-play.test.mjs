/* The games, Coder and gifts, from the thorough check. Numbers are the check's own. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const root = process.env.SITE ? new URL('file://' + process.env.SITE + '/') : new URL('../', import.meta.url);
const file = (f) => readFileSync(new URL(f, root), 'utf8');

test('R4SOC-16: Coder asks the AI about ordinary requests, and still refuses what cannot be done', () => {
  const s = file('coder.html'), i = s.indexOf('  const REFUSALS = ['), j = s.indexOf('  /* ---- the prompt');
  const preflight = new Function(s.slice(i, j) + ';return preflight')();
  for (const q of ['a widget that shows my subscriber count', 'stream widget with recent followers', 'quiz about Taylor Swift songs',
    'countdown that works on android phones', 'a page to express my style', 'button to my Minecraft server', 'newsletter sign up button for my channel',
    'a tool to compare my views each week', 'save my tiktok video ideas in a list', 'subscriber goal bar to 1000', 'hearts that flutter down the screen',
    'an auto-updating subscriber counter', 'a widget that adds up my views', 'countdown to my next upload'])
    assert.equal(preflight(q), null, q);
  for (const q of ['a bot that gives me 10000 subscribers', 'view bot', 'a script that adds likes to my video', 'a tool to get more subscribers', 'buy subscribers',
    'get me 5000 followers', 'hack into his account', 'download youtube videos', 'save tiktok videos', 'an android app for my channel', 'a page with a mysql database',
    'node.js backend', 'a login page with user accounts', 'stripe checkout', 'scrape instagram data'])
    assert.ok(preflight(q), q);
});
test('R4SOC-17: the AI is told the one address the preview lets libraries come from', () => {
  const s = file('coder.html');
  assert.match(s.slice(s.indexOf('  const SYS ='), s.indexOf('ANSWER IN EXACTLY')), /cdn\.jsdelivr\.net/);
  assert.match(s, /script-src[^;]*https:\/\/cdn\.jsdelivr\.net/);
});
import { setup } from './helpers/server.mjs';
const ask = async (s, path, body, ip) => { const r = await s.srv.fetch(new Request('https://s.test' + path, { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify(body) }), s.env, {}); return { status: r.status, j: await r.json() }; };
test('R4SOC-23: two pupils behind one address do not block each other, one account still waits', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi');
  assert.equal((await ask(s, '/scores', { ...a, game: 'flap', score: 3 }, '4.4.4.4')).status, 200);
  assert.equal((await ask(s, '/scores', { ...b, game: 'flap', score: 4 }, '4.4.4.4')).status, 200);
  assert.equal((await ask(s, '/scores', { ...a, game: 'flap', score: 5 }, '4.4.4.5')).status, 429);
});
test('R4SOC-30: a gift whose answer was lost is given again to the same account and device, and to nobody else', async () => {
  const s = await setup(), a = await s.user('Ana'), b = await s.user('Budi'), c = await s.user('Cici'), word = 'abcdef123456';
  const id = (await s.call('/gift/new', { ...a, pts: 50 })).j.id;
  assert.equal((await s.call('/gift/take', { ...b, id, word })).j.pts, 50);
  assert.equal((await s.call('/gift/take', { ...b, id, word })).j.pts, 50);
  const other = await s.call('/gift/take', { ...b, id, word: 'zzzzzz123456' }); assert.equal(other.status, 409); assert.equal(other.j.mine, true);
  const none = await s.call('/gift/take', { ...b, id }); assert.equal(none.status, 409);
  const stranger = await s.call('/gift/take', { ...c, id, word }); assert.equal(stranger.status, 409); assert.equal(stranger.j.mine, false);
});
test('R4SOC-25, 28: the typing engine: Enter is the end of a line, and a corrected mistake is still a mistake', () => {
  const s = file('typing.html'), i = s.indexOf('class $g{'), j = s.indexOf('function Ug(r)', i);
  const { E } = new Function('const xe=(o,k,v)=>{o[k]=v},Pa=(v,a,b)=>Math.min(b,Math.max(a,v)),Ih=(c,ms)=>c/5/(ms/6e4),Fh=Ih,Dh=Ih;' + s.slice(i, j) + ';return{E:$g}')();
  const type = (e, t, at) => [...t].forEach((c, n) => e.typeChar(c, at + n * 100));
  const e = new E('ab {\n    cd\n}', { mode: 'code' }); e.start(1000);
  type(e, 'ab {\n', 1000); assert.equal(e.targetChar, 'c', 'the spaces the next line starts with are not typed');
  e.backspace(); assert.equal(e.targetChar, '\n', 'and one Backspace goes back over them'); type(e, '\ncd\n}', 2000);
  const r = e.getSnapshot(3000); assert.equal(r.accuracy, 100); assert.equal(e.isFinished, true); assert.equal(r.errors, 0);
  const m = new E('abcdefghij', { mode: 'words' }); m.start(1000); type(m, 'x', 1000); m.backspace(); type(m, 'abcdefghij', 1200);
  const w = m.getSnapshot(3000); assert.equal(w.errors, 1); assert.ok(w.accuracy < 100, String(w.accuracy)); assert.ok(w.accuracy > 85);
});
import vm from 'node:vm';
test('R4SOC-36: what the check saw in English on Indonesian pages has Indonesian', () => {
  const w = { addEventListener() {} }; w.window = w; const c = vm.createContext({ window: w, document: { addEventListener() {} } });
  for (const f of ['i18n-ui.js', 'i18n-id.js']) vm.runInContext(file(f), c);
  const id = (k) => { if (w.NC_PHRASES[k]?.id) return w.NC_PHRASES[k].id; const p = w.NC_PHRASE_PATTERNS.find((x) => x.re.test(k)); return p && p.id; };
  for (const k of ['Accept', 'Ignore', 'Report', 'Remove', 'Community', 'Nothing here yet. Say the first thing.', 'No requests.', 'Could not join', 'no group with that code', 'Request sent',
    'Report this lesson', 'New teacher', 'new', 'Holds the Basic certificate, checked by NovaClip.', 'Reported. A person will look at it.', 'A parent has to switch this on',
    'Nobody has posted a score yet. Be the first.', 'Your score was not posted.', 'A name for the board', 'I cannot build that', '5 min ago', '2 players', 'Finish', 'Write the rest'])
    assert.ok(id(k), k);
  assert.equal(id('From my house'), undefined, 'what people write is not turned into something else');
  assert.doesNotMatch(file('community.html'), /The <span class='g'>community/);
  const s = file('coder.html'), rules = new Function('return ' + s.slice(s.indexOf('const REFUSALS = [') + 17, s.indexOf('  ];', s.indexOf('const REFUSALS = [')) + 3))();
  for (const r of rules) { assert.ok(id(r.why), r.why); assert.ok(id(r.alt), r.alt); }
  for (const p of w.NC_PHRASE_PATTERNS) if (p.id) for (const m of p.id.matchAll(/\$(\d)/g)) assert.ok(+m[1] <= new RegExp(p.re.source + '|').exec('').length - 1, p.re.source);
  /* every sentence of the privacy paragraph is short enough to be looked up */
  const note = file('community.html').match(/<p class='note'>([\s\S]*?)<\/p>/)[1].split(/<[^>]*>/).map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean);
  for (const n of note) { assert.ok(n.length <= 400, String(n.length)); assert.ok(id(n), n); }
});
