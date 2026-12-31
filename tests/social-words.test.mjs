/* NEW-10: the safety box on Socials, the rules, and what is said about the shield's PIN, the YouTube permission
   and paying can be read in Indonesian and in Portuguese. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), nova = read('nova.js');
const W = {}; new Function('window', 'document', read('i18n-ui.js'))(W, {}); new Function('window', 'document', read('i18n-id.js'))(W, {});
/* the words of a piece of a page, as the phrase layer sees them; a word that is the same in every language is left out */
const pieces = (h) => h.replace(/<!--[\s\S]*?-->|<(script|style|svg)[\s\S]*?<\/\1>/g, '').split(/<[^>]+>/).map((x) => x.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()).filter((x) => /[a-z]{3}/i.test(x) && !/^(Portugal:|findahelpline\.com|@username)$/.test(x));
const missing = (list) => list.flatMap((t) => { const p = W.NC_PHRASES[t] || {}; return ['id', 'pt'].filter((l) => !p[l] && !nova.includes(JSON.stringify(t).slice(1, -1))).map((l) => l + ': ' + t); });
const body = (f) => read(f).replace(/^[\s\S]*<body/, '<body');
const part = (f, from, to) => { const s = read(f), i = s.indexOf(from); assert.ok(i > 0, f + ': ' + from); return s.slice(i, s.indexOf(to, i)); };
test('NEW-10: every word of the safety box and the rules on Socials', () => {
  const box = pieces(part('socials.html', "id='tvSafetyModal'", "<div class='tv-modal' id='tvProfileModal'").replace(/^[^>]*>/, '')); assert.ok(box.some((x) => /Samaritans/.test(x)) && box.some((x) => /^1411/.test(x)));
  const all = box.flatMap((t) => ['id', 'pt'].filter((l) => !(W.NC_PHRASES[t] || {})[l]).map((l) => l + ': ' + t)); assert.deepEqual(all, []);
  for (const t of box) for (const l of ['id', 'pt']) assert.deepEqual(W.NC_PHRASES[t][l].match(/\d[\d ]*\d/g), t.match(/\d[\d ]*\d/g), 'the same numbers to call: ' + l + ' ' + t);
});
test('NEW-10: the rest of Socials and Community', () => { assert.deepEqual(missing([...pieces(body('socials.html')), ...pieces(body('community.html'))]), []); });
test('NEW-10: the notices about the PIN of the shield, the YouTube permission and paying', () => {
  assert.deepEqual(missing([...pieces(part('analytics.html', "id='connectrow'", '</div>').replace(/^[^>]*>/, '')), ...pieces(part('parent.html', "data-t='par_pay_h'", '</div>').replace(/^[^>]*>/, '')),
    ...pieces(part('index.html', 'Ask for feedback, share what you made', '</section>')), 'Only a managed child account fully prevents removal.', 'Have neither?']), []);
  const shield = pieces(body('shield.html')).filter((t) => /PIN|removal|remove the/.test(t)); assert.ok(shield.length >= 4); assert.deepEqual(missing(shield), []);
});
test('NEW-10: the heading of the safety box can be read on the light page: no white written into the page itself', () => {
  assert.ok(!/color:\s*#fff/i.test(body('socials.html'))); assert.ok(!/color:[^;]*'#fff'/.test(read('teenverse.js')));
});
