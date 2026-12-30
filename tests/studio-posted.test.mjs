/* STUDIO WITHOUT A BROWSER: what is kept for a day, the self-check, short numbers, captions, and posted.js's list. */
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };
const store = (o = {}) => ({ m: { ...o }, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } });
const nova = read('nova.js'), today = new Date().toISOString().slice(0, 10);
const day = (ls) => { const w = {}; new Function('localStorage', 'window', cut(nova, 'const ncDayAsked', 'async function ncPush') )(ls, w); return w.ncOnceADay; };

test('a looked-up channel from another day is gone as soon as a page opens', () => {
  const old = store({ nc_day: JSON.stringify({ day: '2026-08-01', v: { 'yt12:x': 1 } }) }); day(old); assert.equal(old.getItem('nc_day'), null);
  const broken = store({ nc_day: '{oops' }); day(broken); assert.equal(broken.getItem('nc_day'), null);
  const now = JSON.stringify({ day: today, v: { 'yt12:x': 1 } }), same = store({ nc_day: now }); day(same); assert.equal(same.getItem('nc_day'), now, 'control: today\'s is kept');
});
for (const f of ['posted.js', 'clipfinder.js']) test(f + ': an empty answer is asked again, a full one is kept', async () => {
  const src = read(f), m = /function \(res\) \{ return (res\.ok[^;]*); \}/.exec(src); assert.ok(m);
  const good = new Function('res', 'return ' + m[1]), once = day(store()); let n = 0;
  const ask = (videos) => once('a', async () => { n++; return { ok: true, j: { channel: { title: 'x' }, videos } }; }, good);
  await ask([]); await ask([{ id: 1 }]); await ask([{ id: 1 }]); assert.equal(n, 2);
});
test('the self-check looks for the pass where it is', () => {
  const run = (l, s) => new Function('localStorage', 'sessionStorage', cut(nova, 'function ncYouTube()', 'async function ncProbe') + ';return ncYouTube();')(store(l), store(s));
  const yt = JSON.stringify({ channel: 'Me' }); assert.deepEqual(run({ nc_yt: yt }, { nc_yt_t: JSON.stringify({ t: 'x', exp: Date.now() + 1e6 }) }), { on: true, channel: 'Me' });
  assert.equal(run({ nc_yt: yt }, { nc_yt_t: JSON.stringify({ t: 'x', exp: 5 }) }).expired, true); assert.equal(run({}, {}).on, false);
});
test('no short number reads 1000K', () => {
  const big = new Function(cut(read('posted.js'), 'function big(n)', 'function clock') + ';return big;')(), nf = new Function(cut(read('analytics.html'), 'const nfmt', 'function hms') + ';return nfmt;')();
  assert.deepEqual([999, 1500, 999949, 999950, 1e6, 999.96e6].map(big), ['999', '1.5K', '999.9K', '1M', '1M', '1B']); assert.deepEqual([999949, 999950].map(nf), ['999.9K', '1.0M']);
});
test('captions: hashtags of every script, and never past the limit', () => {
  const win = {}, box = { window: win, document: { readyState: 'complete', getElementById: () => null } }; vm.runInNewContext(read('crosspost.js'), box); const X = win.NC_XPOST, tt = X.sites.find((s) => s.id === 'tt'), yt = X.sites.find((s) => s.id === 'yt');
  assert.match(X.captionFor(tt, { title: 't', desc: 'd', hook: 'd', tags: ['مرحبا', '日本語', 'my tag!', '#ok'] }), /#مرحبا #日本語 #mytag #ok$/);
  const long = X.captionFor(yt, { title: 't', desc: 'word '.repeat(1100), hook: 'w', tags: ['one'] }, 50); assert.ok(long.length <= 4950 && / *#one$/.test(long)); assert.equal(X.captionFor(yt, { title: 't', desc: 'short', hook: 's', tags: [] }), 'short', 'control');
});

/* a page small enough for posted.js */
test('sorting the list while the AI is working does not lose the answer or free the button', async () => {
  const mk = (tag) => ({ tag, kids: [], dataset: {}, style: {}, set innerHTML(h) { this.kids = []; this.html = h; }, get innerHTML() { return this.html || ''; }, appendChild(c) { this.kids.push(c); return c; }, setAttribute() {}, focus() {}, querySelector() { return this.body; } });
  let ask, n = 0; const win = { ncEscape: String, ncAsk: () => { n++; return new Promise((r) => { ask = r; }); }, NC_AI_WORKER_URL: 'x' }, ls = store();
  vm.runInNewContext(read('posted.js'), { window: win, localStorage: ls, document: { getElementById: () => ({}), createElement: mk } });
  const P = win.NC_POSTED, host = mk('div'), box = mk('div'); box.body = host; P.state.videos = [{ id: 'a', title: 'A', views: 5, likes: 1 }, { id: 'b', title: 'B', views: 9, likes: 1 }]; P.mount(box);
  const all = (e, f, out = []) => { if (f(e)) out.push(e); e.kids.forEach((k) => all(k, f, out)); return out; };
  const card = (id) => { const c = all(host, (e) => e.className === 'ncpost-card').find((x) => all(x, (e) => (e.html || '').includes('>' + id + '<')).length); return { btn: all(c, (e) => e.tag === 'button')[0], out: all(c, (e) => e.className === 'ncpost-note')[0] }; };
  card('A').btn.onclick(); P.state.sort = 'new'; P.paint(); assert.equal(card('A').btn.disabled, true, 'still busy after sorting'); assert.ok(!card('B').btn.disabled, 'control: the other video can be asked about'); card('A').btn.onclick(); assert.equal(n, 1);
  ask({ text: 'Say what happens.' }); await new Promise((r) => setTimeout(r, 5)); assert.equal(card('A').out.textContent, 'Say what happens.'); assert.equal(card('A').out.hidden, false); assert.equal(card('A').btn.disabled, false); assert.equal(card('B').out.hidden, true);
});
test('no text for a feature that is gone', () => { assert.doesNotMatch(read('index.html'), /win a duel|duelo|un duel|Duell/); assert.doesNotMatch(read('i18n-ui.js'), /"Video ratings"/); });
test('nobody signing in is shown the owner\'s console steps', () => { const s = read('analytics.html'); const src = cut(s, 'function explainAuth(e)', '/* Also in the channel menu'); const x = new Function('ncEsc', 'location', 'OWNER_STEPS', 'console', src + ';return explainAuth;')(String, { hostname: 'h' }, '', { warn() {} });
  for (const c of ['popup-closed-by-user', 'unauthorized-domain', 'operation-not-allowed', 'internal-error', 'invalid-api-key', 'popup-blocked', 'network-request-failed', 'admin-restricted-operation', 'something-new']) assert.doesNotMatch(x({ code: 'auth/' + c, message: 'raw message' }), /console|firebase|novaclip-eaf8c|OAuth|raw message/i, c); });
