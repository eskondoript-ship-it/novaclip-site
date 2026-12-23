/* Where the Ask Nova box takes people (SJ2-17). */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../nova-ask.js', import.meta.url), 'utf8');
const win = { };
win.top = win.self = win;
new Function('window', 'document', 'location', 'sessionStorage', src)(win, { readyState: 'loading', addEventListener() {} }, { pathname: '/index.html' }, null);
const to = (s) => (win.NC_ASK.match(s) || {}).id || '-';
const WANT = {
  'I want to edit a video': 'editor', 'edit': 'editor', 'trends': 'trends', 'games': 'games', 'pricing': 'pricing', 'how much does it cost': 'pricing', 'my subscription': 'pricing',
  'change my category': 'category', 'categories': 'category', 'edit a photo': 'photo', 'photo': 'photo', 'find an idea': 'trends', 'ideas': 'trends', 'play something': 'games', 'get my video ready to post': 'aiedit',
  'aku mau mengedit video': 'editor', 'edit foto': 'photo', 'cari ide video': 'trends', 'harga': 'pricing', 'main game': 'games', 'cari teman': 'socials', 'quero editar um vídeo': 'editor', 'quiero editar un vídeo': 'editor', 'jogar': 'games',
  'someone is bullying me': 'unsafe', 'a man on youtube is threatening me': 'unsafe', 'report a comment': 'unsafe', 'aku dibully teman': 'unsafe', 'I feel unsafe': 'unsafe',
  'the export is not working': 'bug', 'what did i ask before': 'history', 'ask the ai': 'ai', 'log in': 'profile', 'parent controls': 'family', 'ai edit this': 'aiedit', 'find the slow bit': 'hype', 'my channel stats': 'studio', 'home': 'home', 'main page': 'home', 'my youtube stats': 'studio', 'edit my profile': 'profile', 'banana': '-'
};
test('it understands what it suggests, and what people type', () => {
  const bad = Object.entries(WANT).filter(([s, id]) => to(s) !== id).map(([s, id]) => s + ' -> ' + to(s) + ', not ' + id);
  assert.deepEqual(bad, []);
});
