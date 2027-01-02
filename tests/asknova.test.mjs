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

/* LEARN-13: every row of the menus, by the name it has there, opens its own page. */
const at = (s) => (win.NC_ASK.match(s) || {}).page || '-';
import { words } from './helpers/lang.mjs';
const nova = readFileSync(new URL('../nova.js', import.meta.url), 'utf8'), nav = readFileSync(new URL('../trends-nav.js', import.meta.url), 'utf8');
const word = (key, l) => { if (l !== 'en') return words(l)[key] || '';   /* lang/<l>.js */ const m = nova.match(new RegExp('\\n  ' + key + ': *\\{([^\\n]*)')); const w = m && m[1].match(new RegExp('(?:^|[ ,])' + l + ': *"([^"]*)"')); return w ? w[1] : ''; };
test('every name in the site menu opens that page, in English and Indonesian', () => {
  const rows = [...nova.slice(nova.indexOf("['start.html', 'Start here'") - 300, nova.indexOf("['pricing.html', 'Pricing'") + 60).matchAll(/\['([a-z-]+\.html)', '([^']+)', '([a-z_]+)', '[a-z]+'\]/g)].map((m) => m.slice(1));
  assert.ok(rows.length >= 10); const bad = []; assert.ok(rows.filter(([, , key]) => word(key, 'id')).length >= 10, 'control: the Indonesian names are read');
  for (const [page, en, key] of rows) for (const name of [en, word(key, 'id')]) { const got = at(name).replace('ai.html', 'studio-ai.html'); if (name && got.split('?')[0] !== page) bad.push(name + ' -> ' + got + ', not ' + page); }
  assert.deepEqual(bad, []);
});
test('every row of the Studio menu too', () => {
  const rows = [...nav.slice(nav.indexOf('var PANELS'), nav.indexOf('var LEAVE')).matchAll(/'(\/[a-z-]+)': *\{ label: '([^']+)', key: '([a-z_]+)'/g)].map((m) => m.slice(1));
  assert.ok(rows.length >= 12); const bad = [], own = { '/trends': 'trends.html', '/editor': 'editor.html', '/photo': 'photo.html', '/hype': 'hype.html', '/studio': 'trends.html' };
  rows.push(['/ideas', 'Video Planner', 'st_plan_h']);
  for (const [r, en, key] of rows) for (const name of [en, word(key, 'id')]) if (name && at(name) !== (own[r] || 'trends.html#' + r)) bad.push(name + ' -> ' + at(name) + ', not ' + r);
  assert.deepEqual(bad, []);
});
test('the pages no menu row was found for', () => {
  const W = { 'take a lesson': 'academy.html', 'Coder': 'coder.html', 'make a website': 'coder.html', 'bikin website': 'coder.html', 'Tools': 'tools.html', 'calculator': 'tools.html', 'alat': 'tools.html', 'kalkulator': 'tools.html', 'Progress': 'progress.html', 'my streak': 'progress.html', 'my badges': 'progress.html', 'progres': 'progress.html',
    'focus timer': 'study.html', 'study timer': 'study.html', 'study lounge': 'study.html', 'timer belajar': 'study.html', 'send a gift': 'gift.html', 'kirim hadiah': 'gift.html', 'check a certificate': 'verify.html', 'cek sertifikat': 'verify.html', 'post to all my apps': 'trends.html#/post',
    /* and what stays where it was */ 'my recovery code': '-', 'get a certificate': 'pricing.html', 'belajar matematika': 'ai.html', 'the website is not working': 'report.html?about=bug', 'someone in my lesson is bullying me': 'report.html?about=unsafe', 'cut my video': 'editor.html' };
  assert.deepEqual(Object.entries(W).filter(([s, p]) => at(s) !== p).map(([s, p]) => s + ' -> ' + at(s) + ', not ' + p), []);
});
