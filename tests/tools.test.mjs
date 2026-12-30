/* The tools page: every tool listed once, and the answers that used to be wrong
   (ED-04, ED-08 to ED-25). The panels are run against a few stand-in elements. */
import { test } from 'node:test';
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const els = {};
const doc = { getElementById: (i) => els[i] || null };
const win = {};
for (const f of ['tools-text.js', 'tools-data.js', 'tools-extra.js']) new Function('window', 'document', 'crypto', read(f))(win, doc, globalThis.crypto);
function use(impl, set) {
  for (const k in els) delete els[k];
  for (const m of impl.html.matchAll(/id=['"](\w+)['"]/g)) { assert.ok(!els[m[1]], 'the id ' + m[1] + ' twice in one tool'); els[m[1]] = { value: '', textContent: '', checked: false }; }
  for (const k in set) els[k].value = set[k];
  impl.wire(); for (const k in set) els[k].value = set[k];
  const first = Object.keys(set)[0]; if (first) (els[first].oninput || els.go.onclick)();
  return { out: els.o.textContent, note: (els.wk || els.nt || {}).textContent };
}
const gen = (id) => win.NC_TOOLS_IMPL(win.NC_TOOLS.find((t) => t.id === id));
const extra = (id) => win.NC_TOOLS_EXTRA_IMPL[id];
test('every tool has its own address', () => {
  const page = [...read('tools.html').matchAll(/^\s*\{ id:'([\w-]+)'/gm)].map((m) => m[1]);
  const ids = [...page, ...win.NC_TOOLS_EXTRA.map((t) => t.id), ...win.NC_TOOLS.map((t) => t.id)];
  assert.ok(page.length > 40); assert.equal(new Set(ids).size, ids.length);
});
test('the list is made after the page has added its own tools', () => {
  const s = read('tools.html');
  assert.ok(s.indexOf('\ngather();') > s.indexOf('buildGenerated()')); assert.ok(s.indexOf('\ngather();') < s.indexOf('\nrender();'));
});
test('time zones follow the clocks of the day asked about', () => {
  const t = gen('tz-EST-GMT');
  assert.equal(use(t, { dy: '2026-07-01', v: '12:00' }).out, '17:00');
  assert.equal(use(t, { dy: '2026-03-20', v: '12:00' }).out, '16:00');
  assert.equal(use(gen('tz-ICT-WET'), { dy: '2026-07-01', v: '03:00' }).out, '21:00 (previous day)');
  assert.equal(use(gen('tz-IST-NPT'), { dy: '2026-07-01', v: '23:50' }).out, '00:05 (next day)');
});
test('every zone is one the browser knows', () => {
  for (const t of win.NC_TOOLS.filter((x) => x.gen === 'tz' && x.from[0] === 'UTC')) assert.match(use(win.NC_TOOLS_IMPL(t), { dy: '2026-07-01', v: '12:00' }).out, /^\d\d:\d\d/);
});
test('large numbers stay exact between bases', () => {
  assert.equal(use(gen('base-10-16'), { v: '18446744073709551617' }).out, '10000000000000001');
  assert.match(use(gen('base-8-10'), { v: '129' }).out, /not a base-8/);
});
test('timecode at 29.97 counts thirty frames and runs behind the clock', () => {
  const r = use(extra('frame-calc'), { f: '29.97', t: '01:00:00:00' }).out;
  assert.match(r, /Frames {4}108000/); assert.match(r, /Seconds {3}3603\.600/); assert.match(r, /01:00:00:00/);
  assert.equal(use(extra('frame-calc'), { f: '25', t: '00:00:01:30' }).out, '—');
});
test('a passphrase is worth something, and its words are fit for teenagers', () => {
  const r = use(extra('strong-password'), { s: '-' });
  assert.equal(r.out.split('-').length, 5); assert.ok(+/(\d+) bits/.exec(r.note)[1] >= 54);
  assert.doesNotMatch(read('tools-extra.js').slice(read('tools-extra.js').indexOf('BIP-39')), /\b(gun|kill|suffer|drug|abuse|weapon|poison|suicide)\b/);
});
test('small ones', () => {
  assert.match(use(extra('fraction'), { a: '1.5', b: '2' }).out, /= {2}3\/4/);
  assert.equal(use(extra('text-diff'), { a: 'a\nb', b: 'x\na\nb' }).out, '+ x\n  a\n  b');
  assert.equal(use(extra('remove-duplicates'), { t: 'constructor\na\na' }).out, 'constructor\na');
  assert.match(use(extra('cron'), { t: '0 9 * * MON-7' }).out, /Monday to Sunday/);
});
