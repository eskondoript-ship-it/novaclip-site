/* CAPTIONS (EDIT-02, EDIT-16): a pasted script lies along the whole of the speech, in every language of the site. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { editor } from './helpers/editor-store.mjs';
const w = editor(['editor-moves.js', 'editor-core.js', 'captions.js']).w, plan = (...a) => JSON.parse(JSON.stringify(w.NC_CAPTIONS.plan(...a)));
const fine = (l, dur, what) => { assert.ok(l.length, what); l.forEach((r, i) => { assert.ok(r.duration > 0 && r.start >= 0 && r.start + r.duration <= dur + 1e-6, what + ' inside ' + i); assert.ok(!i || r.start >= l[i - 1].start + l[i - 1].duration - 1e-6, what + ' overlap at ' + i); }); };
const S3 = 'When I woke up this morning, the whole street was already flooded, and nobody had told me. So I took my old bike, the one with the broken bell, and went to school anyway. My teacher looked at my shoes, laughed out loud, and gave me the day off.';
const nine = [[.3, 1.9], [2.2, 4.1], [4.4, 5.6], [6.3, 7.6], [7.9, 9.6], [9.9, 11.4], [12.1, 13.9], [14.2, 15.4], [15.7, 17.3]], three = [[.3, 5.6], [6.3, 11.4], [12.1, 17.3]];

test('a breath inside a sentence does not use the script up early', () => {
  const l = plan(S3, nine, 17.6, 4); fine(l, 17.6, 'nine'); assert.ok(l.at(-1).start + l.at(-1).duration > 17, 'to the end: ' + l.at(-1).start);
  const at = (re) => l.find((r) => re.test(r.text)).start; assert.equal(at(/^So I/), 6.3); assert.equal(at(/^My teacher/), 12.1);
});
test('control: a pause at each sentence only', () => { const l = plan(S3, three, 17.6, 4); fine(l, 17.6, 'three'); assert.equal(l[0].start, .3); assert.equal(l.find((r) => /^So I/.test(r.text)).start, 6.3); assert.ok(l.at(-1).start + l.at(-1).duration > 17); });
test('one stretch, more sentences than stretches, and a click between two', () => {
  fine(plan(S3, [[0, 10]], 10, 4), 10, 'one'); const many = plan('One here. Two here. Three here. Four here. Five here. Six here.', [[0, 4], [5, 9]], 10, 4); fine(many, 10, 'many'); assert.equal(many[3].start, 5);
  const l = plan(S3, [[.3, 5.6], [5.9, 6.05], [6.3, 11.4], [12.1, 17.3]], 17.6, 4); fine(l, 17.6, 'click'); assert.ok(Math.abs(l.find((r) => /^So I/.test(r.text)).start - 6.1) < .3); assert.ok(l.every((r) => r.duration >= .39), 'none too short to read');
  const none = plan(S3.replace(/[.,]/g, ''), nine, 17.6, 4); fine(none, 17.6, 'no stops'); assert.ok(none.at(-1).start > 14);
});
const four = [[0, 2.5], [3, 5.5], [6, 8.5], [9, 11.5]];
for (const [lang, text, starts] of [
  ['Indonesian', 'Hari ini aku masak nasi goreng. Bumbunya cuma bawang dan kecap. Apinya harus besar dari awal. Jangan lupa telur di atasnya.', ['Hari', 'Bumbunya', 'Apinya', 'Jangan']],
  ['Chinese', '今天我来做炒饭。调料只有大蒜和酱油。火一开始就要大！别忘了上面的鸡蛋。', ['今天', '调料', '火', '别']],
  ['Japanese', '今日はチャーハンを作ります。味付けはニンニクと醤油だけです。火は最初から強くします。最後に卵をのせてください。', ['今日', '味', '火', '最後']],
  ['Hindi', 'आज मैं तला हुआ चावल बना रहा हूँ। मसाले में सिर्फ लहसुन और सोया सॉस है। आंच शुरू से तेज होनी चाहिए। ऊपर अंडा डालना मत भूलना।', ['आज', 'मसाले', 'आंच', 'ऊपर']],
  ['Bengali', 'আজ আমি ভাজা ভাত রান্না করছি। মশলা শুধু রসুন আর সয়া সস। আঁচ শুরু থেকেই বেশি হবে। উপরে ডিম দিতে ভুলবেন না।', ['আজ', 'মশলা', 'আঁচ', 'উপরে']],
  ['Urdu', 'آج میں فرائیڈ رائس بنا رہا ہوں۔ مسالے میں صرف لہسن اور سویا ساس ہے۔ آنچ شروع سے تیز ہونی چاہیے۔ اوپر انڈا ڈالنا مت بھولنا۔', ['آج', 'مسالے', 'آنچ', 'اوپر']],
  ['Arabic', 'هل تحب الأرز المقلي؟ التوابل هي الثوم وصلصة الصويا فقط. يجب أن تكون النار قوية من البداية. لا تنس البيضة في الأعلى.', ['هل', 'التوابل', 'يجب', 'لا']] ]) test(lang + ': every sentence on its own piece of speech', () => {
  const l = plan(text, four, 12, 4); fine(l, 12, lang); assert.ok(l.length >= 5, String(l.length)); starts.forEach((s, i) => { const r = l.find((x) => x.start === four[i][0]); assert.ok(r && r.text.startsWith(s), i + ' ' + JSON.stringify(l.map((x) => [x.start, x.text]))); });
  assert.ok(l.every((r) => !/^[。！？।۔؟.]/.test(r.text))); assert.equal(l.map((r) => r.text).join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
});
test('two scripts in one line keep their space', () => assert.equal(plan('NovaClip 今天很好', [], 5, 9)[0].text, 'NovaClip 今天很好'));
