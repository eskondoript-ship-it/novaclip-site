/* The tools page, round four: every check opens the real tools.html (tests/helpers/toolspage.mjs). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { page, indonesian } from './helpers/toolspage.mjs';
const EN = page({ esc: true }), ID = page({ esc: true, lang: 'id', phrases: indonesian() });
const names = (p, q) => p.T.search(q).map((t) => t.name);
test('R4TOOL-07 in Indonesian a tool is found by the name on its card', () => {
  for (const [q, want] of [['penghitung kata', 'Word counter'], ['kata sandi', 'Password generator'], ['Kata  Sandi', 'Password generator'], ['warna', 'Colour converter'], ['ukuran gambar', 'Image resizer'], ['acak', 'Random picker'], ['dadu', 'Dice roller']])
    assert.ok(names(ID, q).slice(0, 12).includes(want), q + ' -> ' + names(ID, q).slice(0, 5));
  const I = indonesian(); let shown = 0;
  for (const t of ID.T.ALL()) { const id = !t.gen && I[t.name] && I[t.name].id; if (!id) continue; shown++; assert.ok(ID.T.search(id).slice(0, 8).includes(t), id); }
  assert.ok(shown > 100, 'names in Indonesian: ' + shown);
  assert.ok(names(ID, 'word counter').includes('Word counter'), 'and still by its English name');
  assert.equal(names(EN, 'penghitung kata').length, 0, 'English page: nothing on it says that');
  assert.equal(names(ID, 'zzqx').length, 0);
});
test('R4TOOL-07 the units and the sound board know Indonesian too', () => {
  for (const [q, want] of [['kaki ke sentimeter', 'Feet to centimetres'], ['kilogram ke pon', 'Kilograms to pounds'], ['jam ke menit', 'Hours to minutes'], ['1 kg berapa gram', 'Kilograms to grams']]) assert.equal(names(ID, q)[0], want, q);
  ID.T.open('soundboard', true); const b = ID.$('sfxq'); b.value = 'hujan'; b.oninput({ target: b }); assert.match(ID.$('sfxgrid').textContent, /Rain/); assert.doesNotMatch(ID.$('sfxgrid').textContent, /Laser/);
  b.value = 'tepuk tangan'; b.oninput({ target: b }); assert.match(ID.$('sfxgrid').textContent, /Applause/);
});
test('R4TOOL-02 a conversion is found the way people type it', () => {
  for (const [q, want] of [['cm to inches', 'Centimetres to inches'], ['inches to cm', 'Inches to centimetres'], ['kg to lb', 'Kilograms to pounds'], ['kg to lbs', 'Kilograms to pounds'], ['MB to GB', 'Megabytes to gigabytes'], ['feet to cm', 'Feet to centimetres'], ['ml to cups', 'Millilitres to US cups'], ['meters to feet', 'Metres to feet'], ['km to miles', 'Kilometres to miles'], ['km/h to mph', 'Kilometres per hour to miles per hour'], ['cm in inches', 'Centimetres to inches'], ['Centimetres to inches', 'Centimetres to inches'], ['celsius to fahrenheit', 'Celsius to Fahrenheit'], ['10 cm to inches', 'Centimetres to inches'], ['decimal to hex', 'Decimal to hexadecimal'], ['color', 'Colour converter'], ['jpg to png', 'Image format converter'], ['json csv', 'CSV to JSON']])
    assert.ok(names(EN, q).slice(0, q === 'color' ? 4 : 1).includes(want), q + ' -> ' + names(EN, q).slice(0, 4));
  assert.equal(names(EN, 'json')[0], 'JSON formatter'); assert.equal(names(EN, '').length, EN.T.ALL().length); assert.equal(names(EN, 'cm to zebra').length, 0);
  assert.ok(EN.T.search('time').findIndex((t) => t.id === 'timestamp') < EN.T.search('time').findIndex((t) => t.gen), 'hand-built ones first');
});
test('R4TOOL-02 a search over ten thousand tools stays quick', () => { const t = performance.now(); for (const q of ['c', 'cm', 'cm to', 'cm to i', 'cm to inches']) EN.T.search(q); assert.ok(performance.now() - t < 1500); });
test('R4TOOL-01 every tool opens from its link, before nova.js is there', () => {
  const p = page({ search: '?t=soundboard' }); assert.deepEqual(p.errors.map(String), []); assert.match(p.$('sfxgrid').textContent, /Laser/); assert.ok(p.w.ncSitemap, 'the rest of the page script ran');
  for (const t of p.T.ALL()) { if (t.gen && Math.abs(t.id.length * 7 + t.id.charCodeAt(5)) % 97) continue; if (t.go || /^(cleanup|draw|animate-drawing)$/.test(t.id)) continue; p.T.open(t.id, true); assert.equal(p.$('sTitle').textContent, t.name); assert.ok(p.$('sBody').innerHTML.length > 20, t.id); }
});
test('R4TOOL-03 no tool has the same id twice, and the note is shown', () => {
  const p = page({ esc: true });
  for (const t of p.T.ALL()) if (!t.gen && !t.go && !/^(cleanup|draw|animate-drawing)$/.test(t.id)) { p.doubles.length = 0; p.T.open(t.id, true); assert.deepEqual(p.doubles, [], t.id); }
  p.use('strong-password', { n: '4' }); assert.match(p.$('nt').textContent, /44 bits/); p.use('prime-check', { n: '1' }); assert.match(p.$('nt').textContent, /start at 2/);
  p.use('note-freq', { n: 'H4' }); assert.match(p.$('nt').textContent, /Write it like/); p.use('colour-blend', { n: '3' }); assert.match(p.$('nt').textContent, /sRGB/); assert.equal(p.$('n').value, '3');
});
test('R4TOOL-05 the JSON formatter changes the spaces and nothing else', () => {
  assert.equal(EN.use('json-formatter', { t: '{"id":123456789012345678,"v":1.0,"v":2,"s":"a, b: \\u0041","e":{},"l":[1,[]]}' }), '{\n  "id": 123456789012345678,\n  "v": 1.0,\n  "v": 2,\n  "s": "a, b: \\u0041",\n  "e": {},\n  "l": [\n    1,\n    []\n  ]\n}');
  assert.equal(EN.use('json-formatter', { t: ' { "id" : 12345678901234567890 , "a b" : [ 1 , 2 ] } ' }, 'min'), '{"id":12345678901234567890,"a b":[1,2]}');
  const same = { a: [1, { b: null, c: 'x\n"y"' }], d: true }; assert.equal(EN.use('json-formatter', { t: JSON.stringify(same) }), JSON.stringify(same, null, 2));
  for (const [bad, at] of [['{"a": tru}', 'Line 1, column 7'], ['{\n "a": 1,\n}', 'Line 3, column 1'], ['[1 2]', 'Line 1, column 4'], ['{a:1}', 'Line 1, column 2'], ['{"a":"b', 'Line 1, column 6']]) assert.ok(EN.use('json-formatter', { t: bad }).includes(at), bad + ': ' + EN.use('json-formatter', { t: bad }));
});
test('R4TOOL-04 CPM is before the cut of YouTube, and small money is not nothing', () => {
  EN.T.open('cpm', true); const run = (v, e, m) => { EN.$('v').value = v; EN.$('e').value = e; EN.$('m').value = m; EN.$('m').oninput(); return EN.$('st').textContent; };
  assert.match(run('1000', '5', '1000'), /\$9\.09.*CPM/); assert.match(run('1000', '5', '1000'), /\$5RPM/); assert.match(run('50000', '120', ''), /\$0\.0024per view/); assert.match(EN.$('out').textContent, /RPM/);
  run('1000', '5', '1000'); assert.match(EN.$('out').textContent, /55%/); assert.match(EN.$('out').textContent, /Shorts/);
  EN.T.open('calc-cost-per-click', true); EN.$('i0').value = '1'; EN.$('i1').value = '1000'; EN.$('i0').oninput(); assert.match(EN.$('st').textContent, /\$0\.001per click/);
  EN.$('i0').value = '50'; EN.$('i0').oninput(); assert.match(EN.$('st').textContent, /\$0\.05per click/);
});
test('R4TOOL-06 hashtags in Hindi, Bengali and Thai stay whole', () => {
  assert.equal(EN.use('tx-hashtag-formatter', { t: 'हिन्दी বাংলা ไทยแลนด์ Café! أهلاً' }), '#हिन्दी #বাংলা #ไทยแลนด์ #café #أهلاً');
  assert.equal(EN.use('tx-hashtag-extractor', { t: 'a #हिन्दी, #ไทยแลนด์ #日本. #ok' }), '#हिन्दी\n#ไทยแลนด์\n#日本\n#ok');
  assert.match(EN.use('tx-duplicate-hashtag-finder', { t: '#हिन्दी #हिन्दू #हिन्दी' }), /#हिन्दी {2}×2/); assert.doesNotMatch(EN.use('tx-first-comment-builder', { t: 'नमस्ते #हिन्दी' }).split('FIRST')[0], /ी/);
  assert.match(EN.use('hashtags', { t: 'AI' }), /^#ai$/); assert.match(EN.use('hashtags', { t: 'हिन्दी वीडियो' }), /#हिन्दी #वीडियो/); assert.match(EN.use('hashtags', { t: 'video editing' }), /#video #editing #videoediting/);
});
test('R4TOOL-08 a drag that ends outside does not close the tool, and the text is kept', () => {
  const p = page({ esc: true }), sheet = p.$('sheet'), open = () => sheet.classList.contains('show'), at = (kind, target) => { const f = sheet['on' + kind]; if (f) f({ target }); (sheet.on[kind] || []).forEach((g) => g({ target })); };
  p.T.open('word-counter', true); p.$('t').value = 'my long text'; at('pointerdown', p.$('t')); at('click', sheet); assert.ok(open(), 'pressed in the text, let go outside');
  at('pointerdown', sheet); at('click', sheet); assert.ok(!open(), 'a real press outside closes it');
  p.T.open('case-converter', true); assert.equal(p.$('t').value, '', 'another tool starts empty'); p.$('mode').value = 'lowercase'; p.T.close(true);
  p.T.open('word-counter', true); assert.equal(p.$('t').value, 'my long text'); assert.match(p.$('st').textContent, /3words/); p.T.open('case-converter', true); assert.equal(p.$('mode').value, 'lowercase');
});
test('R4TOOL-09 no sound effect stops before its last note', () => {
  const need = [];
  EN.w.OfflineAudioContext = class { constructor(_, n, rate) { need.push([n / rate, this]); this.end = 0; this.destination = {}; this.sampleRate = rate; this.currentTime = 0; }
    startRendering() { return Promise.resolve({}); } createBuffer() { return { getChannelData: () => [] }; }
    node() { const self = this, par = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }); return { connect() {}, start(t) { if (this.buffer === undefined) self.end = Math.max(self.end, t || 0); }, stop(t) { self.end = Math.max(self.end, t); }, gain: par(), frequency: par(), Q: par(), detune: par(), playbackRate: par(), delayTime: par(), offset: par() }; }
    createGain() { return this.node(); } createOscillator() { return this.node(); } createBiquadFilter() { return this.node(); } createBufferSource() { return this.node(); } createDelay() { return this.node(); } };
  const n = EN.w.__T.renderAll(); assert.equal(n, 97); for (const [i, [long, c]] of need.entries()) assert.ok(long >= c.end + 0.05, i + ': ' + long + ' s for ' + c.end);
});
test('R4TOOL-11 the chapters box holds only the chapters', () => {
  assert.equal(EN.use('chapters', { t: '0 A\n1:00 B\n2:00 C' }), '0:00 A\n1:00 B\n2:00 C'); assert.match(EN.$('chk').textContent, /[Vv]alid/);
  assert.equal(EN.use('chapters', { t: '0:05 A\n1:00 B' }), '0:05 A\n1:00 B'); assert.match(EN.$('chk').textContent, /will NOT work[\s\S]*must start at 0:00[\s\S]*at least three/);
  EN.use('chapters', { t: 'nothing' }); assert.equal(EN.$('chk').textContent, '');
});
test('R4TOOL-13 no number-base tool opens on a mistake', () => {
  let n = 0; for (const t of EN.T.ALL()) if (t.gen === 'base') { n++; EN.T.open(t.id, true); assert.match(EN.$('wk').textContent, /in decimal/, t.id); }
  assert.ok(n > 300); assert.match(EN.use('base-3-10', { v: '3' }), /not a base-3/);
});
test('R4TOOL-12 every tool with an answer can copy it, and shifted subtitles can be saved', async () => {
  for (const t of EN.T.ALL()) { if (t.go || t.ai || (t.gen && t.id.length % 9)) continue; EN.T.open(t.id, true); if ((EN.$('out') || EN.$('o')) && !EN.$('file') && !/^(draw|cleanup|animate-drawing)$/.test(t.id)) assert.ok(EN.$('copy'), t.id); }
  EN.use('csv-to-json', { t: 'a\n1' }); EN.w.copied = ''; EN.$('copy').click(); assert.match(EN.w.copied, /"a": 1|"a": "1"/);
  EN.use('gradient'); EN.w.copied = ''; const b = EN.$('copy'); assert.equal(b.textContent, 'Copy CSS'); b.click(); assert.match(EN.w.copied, /^background/); await Promise.resolve(); await Promise.resolve(); assert.equal(b.textContent, 'Copied');
  EN.use('json-to-csv', { t: '{' }); EN.w.copied = ''; EN.$('copy').click(); assert.equal(EN.w.copied, '', 'a dash is not an answer');
  EN.use('srt-shift', { t: '1\n00:00:02,000 --> 00:00:04,000\nHi' }); EN.w.URL = class extends URL {}; EN.w.URL.createObjectURL = () => 'blob:x'; EN.$('save').click(); assert.equal(EN.saved.at(-1), 'subtitles.srt');
});
test('R4TOOL-10 the page says which tools send what is typed', () => {
  const s = readFileSync(new URL('../tools.html', import.meta.url), 'utf8') + readFileSync(new URL('../tools-extra.js', import.meta.url), 'utf8');
  for (const old of ['Everything here runs in your browser', 'all of them running in this tab', 'nothing on this page does', 'Nothing uploads, nothing needs an account', 'No signup, nothing uploaded']) assert.ok(!s.replace(/\s+/g, ' ').includes(old), old);
  const ai = EN.T.ALL().filter((t) => t.ai); assert.equal(ai.length, 3); assert.match(s.replace(/\s+/g, ' '), /three (tools )?marked Assistant/);
  const I = indonesian(), body = s.slice(s.indexOf('<body>')); for (const m of [/<p class='lede'>([\s\S]*?)<\/p>/, /<b id='toolcount'>0<\/b>([\s\S]*?)<\/p>/]) { const k = m.exec(body)[1].trim().replace(/\s+/g, ' '); assert.ok(I[k] && I[k].id && I[k].pt, k); }
  EN.T.open('ai-title', true); assert.doesNotMatch(EN.document.querySelector('meta[name="description"]').getAttribute('content'), /runs in your browser/); EN.T.open('uuid', true); assert.match(EN.document.querySelector('meta[name="description"]').getAttribute('content'), /runs in your browser/);
  assert.match(EN.$('grid').innerHTML, /data-id="editor"/); assert.match(EN.$('grid').innerHTML.split('data-id="aieditor"')[1].split('</button>')[0], /Assistant/); assert.match(EN.$('grid').innerHTML.split('data-id="editor"')[1].split('</button>')[0], /In your browser/);
});
test('R4TOOL-14 two tools with one name give one answer', () => {
  const csv = 'name,score,id\nAri,9,007\n\n"Budi, S",8.5,12\n'; assert.equal(EN.use('csv-json', { t: csv }), EN.use('csv-to-json', { t: csv })); assert.match(EN.$('nt').textContent, /^2 rows/); assert.match(EN.$('o').textContent, /"score": 9,\n +"id": "007"/);
  assert.match(EN.use('csv-to-json', { t: 'nama;umur\nAri;9,5' }), /"nama": "Ari",\n +"umur": "9,5"/); assert.match(EN.use('csv-json', { t: 'nama;umur\nAri;9' }), /"umur": 9/);
  assert.equal(EN.use('json-to-csv', { t: '[{"a,b":1,"c":2}]' }), '"a,b",c\n1,2'); assert.equal(EN.use('json-to-csv', { t: '[1,"ab"]' }), 'value\n1\nab'); assert.equal(EN.use('csv-json', { t: '[{"a":1},{"b":2}]' }, 'back'), 'a,b\n1,\n,2');
  const words = (s) => s.split('\n').filter(Boolean).map((l) => l.match(/[\p{L}]{3,}/u)[0] + l.match(/[\d.]+%/)[0]); const text = 'Edit the video. Edit fast, video editing for creators and video fans'; assert.deepEqual(words(EN.use('text-stats-adv', { t: text })), words(EN.use('tx-keyword-density', { t: text })));
  EN.T.open('filesize', true); assert.match(EN.$('out').textContent, /About {2}614\.40 MB/); EN.T.open('bitrate', true); assert.match(EN.$('o').textContent, /614\.4 MB/);
  assert.match(EN.use('regex', { p: 'a', f: '', t: 'aa' }), /^1 match\b/); EN.use('regex-test', { re: 'a', fl: '', t: 'aa' }); assert.match(EN.$('nt').textContent, /^1 match\b/); EN.use('regex-test', { re: 'a', fl: 'g', t: 'aa' }); assert.match(EN.$('nt').textContent, /^2 matches/);
});
test('R4TOOL-14 the pickers roll numbers and dice, as their cards say', () => {
  for (let i = 0; i < 20; i++) { const n = +/1\. (\d+)/.exec(EN.use('picker', { t: '5-8' }))[1]; assert.ok(n >= 5 && n <= 8); assert.match(EN.use('random-picker', { m: 'Roll a die' }), /^[1-6]$/); }
  const all = EN.use('picker', { t: '1 to 6', n: '6' }).match(/\. \d/g).sort().join(); assert.equal(all, '. 1,. 2,. 3,. 4,. 5,. 6'); assert.match(EN.use('picker', { t: 'Ari\nBudi', n: '2' }), /Ari[\s\S]*Budi|Budi[\s\S]*Ari/); assert.match(EN.use('random-picker', { m: 'Roll two dice' }), /^\d+\n\n[1-6] \+ [1-6]$/);
});
test('R4TOOL-14 numbers and dates the way they are written here', () => {
  EN.use('stats', { t: '1,5\n2,5' }); assert.match(EN.$('st').textContent, /2values2mean/); assert.match(EN.$('out').textContent, /decimal/); EN.use('stats', { t: '12,40,7' }); assert.match(EN.$('st').textContent, /3values/); EN.use('stats', { t: '1, 2, 3' }); assert.match(EN.$('st').textContent, /3values2mean/);
  assert.match(EN.use('timestamp', { t: '25/12/2026' }), /Fri Dec 25 2026|Fri, 25 Dec 2026|25\/12|12\/25/); assert.match(EN.use('timestamp', { t: '03/04/2026' }), /3 April 2026/); assert.match(EN.use('timestamp', { t: '12/25/2026' }), /25 December 2026/); assert.match(EN.use('timestamp', { t: '31/02/2026' }), /Could not/); assert.match(EN.use('timestamp', { t: '1767225600' }), /2026-01-01T00:00:00/);
  EN.T.open('timezone', true); for (const z of ['Jakarta WIB', 'Makassar WITA', 'Jayapura WIT']) assert.ok(EN.$('out').textContent.includes(z)); for (const q of ['WIB', 'WITA', 'WIT', 'Makassar', 'Jayapura']) assert.ok(names(EN, q + ' to Tokyo').length, q);
});
test('R4TOOL-14 text tools leave alone what they should', () => {
  assert.equal(EN.use('reverse-text', { t: 'a🇮🇩👨‍👩‍👧b' }), 'b👨‍👩‍👧🇮🇩a'); assert.equal(EN.use('text-cleaner', { t: 'a\u00a0b\u00ad\u2060\u200ec 👨‍👩‍👧 می‌روم' }), 'a bc 👨‍👩‍👧 می‌روم');
  assert.equal(EN.use('tx-strip-formatting', { t: '# Hi\n**bold** _it_ @my_name #gaming [x](https://a.b) `c`' }), 'Hi\nbold it @my_name #gaming x c');
  assert.equal(EN.use('tx-caption-from-filename', { t: 'the_final_lap_v2\nmy_video_final_v2.mp4' }), 'The final lap\nMy video'); assert.equal(EN.use('tx-title-case-for-titles', { t: 'my iPhone AI of the year' }), 'My iPhone AI of the Year'); assert.equal(EN.use('tx-title-case-for-titles', { t: 'MY VIDEO' }), 'My Video'); assert.equal(EN.use('case-converter', { t: 'my iPhone AI', mode: 'Title Case' }), 'My iPhone AI');
  assert.equal(EN.use('tx-emoji-remover', { t: 'a 🇮🇩 ⭐ ⏰ 1️⃣ 👍🏽 b 1 #' }), 'a b 1 #'); assert.match(EN.use('tx-emoji-counter', { t: '👍🏽 👨‍👩‍👧 🇮🇩 ⭐' }), /^4 emoji/);
  assert.equal(EN.use('tx-mention-extractor', { t: 'me@mail.com @ari. (@budi_s)' }), '@ari\n@budi_s');
  const long = 'Para one.\n\nPara two ' + '👨‍👩‍👧'.repeat(60) + ' ' + 'word '.repeat(80), parts = EN.use('tx-thread-splitter', { t: long }); assert.match(parts, /^1\/\d+ Para one\.\n\nPara two/); assert.doesNotMatch(parts, /\u200d(\n|$)|(^|\n)\d+\/\d+ \u200d/); assert.equal(parts.replace(/\d+\/\d+ /g, '').replace(/\s/g, ''), long.replace(/\s/g, ''));
  EN.T.open('lim-x-post', true); EN.$('t').value = 'see https://example.com/' + 'a'.repeat(300); EN.$('t').oninput(); assert.match(EN.$('bar').textContent, /27 \/ 280/); assert.match(EN.use('char-limits', { t: 'see https://example.com/' + 'a'.repeat(300) }), /ok {2}X \/ Twitter +27\/280/);
  assert.match(EN.use('srt-shift', { t: 'WEBVTT\n\n00:02.000 --> 01:04.000\nHi', s: '1' }), /00:03\.000 --> 01:05\.000/); assert.match(EN.use('srt-shift', { t: '00:00:02,000 --> 00:59:59,500', s: '1' }), /00:00:03,000 --> 01:00:00,500/);
  EN.use('reading-level', { t: 'Aku suka bikin video yang lucu dan seru. Kamu juga bisa' }); assert.match(EN.$('o').textContent, /Sentences +2/); assert.doesNotMatch(EN.$('o').textContent, /grade/i); assert.match(EN.$('nt').textContent, /English/); assert.match(EN.use('reading-level', { t: 'The cat sat. It ran off' }), /Words\/sentence {2}3\.0/);
});
test('R4TOOL-14 small wrong answers', () => {
  const cron = (t) => { const o = EN.use('cron', { t }); return o + ' | ' + EN.$('nt').textContent; };
  assert.match(cron('60 25 * * 8'), /^— \| .*minute.*0 to 59/); assert.match(cron('0 9 * * MON,WED-FRI'), /Monday, Wednesday to Friday/); assert.match(cron('*/1 * * * *'), /every minute/); assert.doesNotMatch(cron('*/1 * * * *'), /1 minutes/); assert.match(cron('@daily'), /minute 0, hour 0/); assert.match(cron('0-30/10 * * * *'), /every 10 minutes from 0 to 30/); assert.match(cron('0 9 * * 8'), /^—/); assert.match(cron('0 9 * * MON-7'), /Monday to Sunday/);
  EN.use('dice', { t: '200d6' }); assert.match(EN.$('nt').textContent, /100/); assert.equal(EN.$('o').textContent, '—'); EN.use('dice', { t: '1d5000' }); assert.equal(EN.$('o').textContent, '—'); assert.match(EN.use('dice', { t: '2d6+1' }), /^\d+\n/);
  assert.doesNotMatch(EN.use('quadratic', { a: '-1', b: '1', c: '-1' }), /\+ -|− -/);
  for (const id of ['calc-hours-to-partner', 'calc-subs-to-partner']) { EN.T.open(id, true); EN.$('i0').value = '100'; EN.$('i1').value = '-5'; EN.$('i0').oninput(); assert.doesNotMatch(EN.$('st').textContent, /-\d|cannot be zero/); assert.match(EN.$('st').textContent, /never/); }
  EN.T.open('utm', true); EN.$('u').value = 'httpbin.org'; EN.$('s').value = 'yt'; EN.$('u').oninput(); assert.equal(EN.$('out').textContent, 'https://httpbin.org/?utm_source=yt');
  EN.T.open('palette', true); EN.$('c').value = '#FFFFFF'; EN.$('c').oninput(); assert.match(EN.$('out').textContent, /Light +#FFFFFF/); EN.$('c').value = '#000000'; EN.$('c').oninput(); assert.match(EN.$('out').textContent, /Dark +#000000/);
});
test('R4TOOL-14 Back after closing a tool does not open it again', () => {
  const p = page({ esc: true }); p.T.open('uuid'); assert.equal(p.pushed.length, 1); p.T.close(); assert.equal(p.w.backs, 1, 'closing goes back one step'); assert.equal(p.pushed.length, 1);
  p.w.location.search = ''; p.w.history.state = null; p.on.popstate.forEach((f) => f({})); assert.ok(!p.$('sheet').classList.contains('show')); assert.doesNotMatch(p.document.title, /UUID/);
  const l = page({ esc: true, search: '?t=uuid' }); assert.match(l.document.title, /UUID/); l.T.close(); assert.equal(l.w.backs, undefined, 'came by a link: there is no list to go back to'); assert.equal(l.w.location.search, ''); assert.equal(l.pushed.length, 0); assert.doesNotMatch(l.document.title, /UUID/);
});
test('R4TOOL-14 a tool is a dialog, and the keyboard is in it', () => {
  const p = page({ esc: true }), card = p.$('toolcount'); card.focus(); const s = p.$('sheet').querySelector('.sbox') || p.$('sheet'); assert.equal(p.$('sheet').kids.length >= 0 && (s.getAttribute('role') || p.all().find((e) => e.attrs.role === 'dialog')?.attrs.role), 'dialog');
  p.T.open('uuid', true); assert.equal(p.document.activeElement, p.$('sTitle')); p.T.close(true); assert.equal(p.document.activeElement, card);
});
test('R4TOOL-15 the category page tells nobody to drop a file into a folder', () => {
  const s = readFileSync(new URL('../categories.html', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, ''); assert.doesNotMatch(s, /Drop an image|backgrounds\/|Background photo|by filename/); assert.match(s, /id='catNow'/);
});
test('R4TOOL-14 the new answers of the tools are in Indonesian too', () => {
  const I = indonesian(); for (const k of ['Use numbers that are not below zero.', 'At that rate you never get there: it has to be more than zero.', 'Roll a die', 'Roll two dice', 'Two dice with six sides.', 'One die with six sides. The Dice roller has the others.', 'Up to 100 dice at a time, with up to 1,000 sides.', 'One name per line, or a range of numbers such as 1-100', 'That is not a colour CSS understands.', 'Add some options first.']) assert.ok(I[k] && I[k].id, k);
});
