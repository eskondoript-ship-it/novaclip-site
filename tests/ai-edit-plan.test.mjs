/* The AI edit plan on a small stand-in for the editor's store (R4MED-07, -08, -09). */
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
const src = readFileSync((process.env.SITE ? process.env.SITE + '/' : new URL('../', import.meta.url).pathname) + 'ai-edit.js', 'utf8');
function open({ locked = false, say = true } = {}) {
  let st, n = 0; const asked = [];
  const set = (p) => { st = { ...st, ...(typeof p === 'function' ? p(st) : p) }; }, clip = (id, f) => set({ clips: st.clips.map((c) => (c.id === id ? f(c) : c)) });
  st = { past: [], future: [], selectedClipId: null, tracks: [{ id: 'T', kind: 'text', ncFxBars: [{ iid: 'b', fx: 'twirl', start: 4, dur: 1, v: 1 }] }, { id: 'V', kind: 'video', locked }, { id: 'A', kind: 'audio' }],
    clips: [{ id: 'v', kind: 'video', trackId: 'V', start: 0, duration: 6, sourceStart: 0, speed: { rate: 1 } }, { id: 'm', kind: 'audio', trackId: 'A', start: 0, duration: 6 }],
    pushHistory: () => set({ past: [...st.past, { clips: st.clips, tracks: st.tracks }] }), undo: () => { const p = st.past[st.past.length - 1]; set({ ...p, past: st.past.slice(0, -1) }); },
    addTextClip: (t, at, words) => set({ clips: [...st.clips, { id: 't' + n++, kind: 'text', trackId: t, start: at, duration: 4, text: { content: words } }] }), updateClip: (id, p) => clip(id, (c) => ({ ...c, ...p })),
    updateClipSpeed: (id, p) => { const c = st.clips.find((x) => x.id === id), d = c.duration / p.rate, by = d - c.duration, end = c.start + c.duration; set({ clips: st.clips.map((x) => (x.id === id ? { ...x, speed: { rate: p.rate }, duration: d } : x.trackId === c.trackId && x.start >= end ? { ...x, start: x.start + by } : x)) }); },
    splitClip: (id, at) => { const c = st.clips.find((x) => x.id === id); if (st.tracks.find((t) => t.id === c.trackId).locked) return; set({ clips: st.clips.flatMap((x) => (x.id === id ? [{ ...x, duration: at - x.start }, { ...x, id: 's' + n++, start: at, duration: x.start + x.duration - at }] : [x])) }); } };
  const w = { __ncStore: { getState: () => st, setState: set }, localStorage: { getItem: () => null }, confirm: (q) => { asked.push(q); return say; }, console, Date, JSON, Math }; w.window = w; vm.createContext(w); vm.runInContext(src, w);
  return { E: w.NC_AI_EDIT, st: () => st, asked };
}
const title = (at, text, args = {}) => ({ at, tool: 'Text and titles', do: 'title', args: { text, ...args } }), speed = (at, rate) => ({ at, tool: 'Speed up or slow down', do: 'speed', args: { rate } }), split = (at) => ({ at, tool: 'Split at the playhead', do: 'split' });
test('R4MED-07: what sat over a clip moves with it when its speed changes', () => {
  const { E, st } = open(); E.apply([speed('0:01', 2), title('0:05', 'BYE', { seconds: 1 }), split('0:04')]);
  const vids = st().clips.filter((c) => c.kind === 'video'), end = Math.max(...vids.map((c) => c.start + c.duration)), bye = st().clips.find((c) => c.kind === 'text');
  assert.equal(end, 4); assert.equal(bye.start, 3); assert.ok(bye.start + bye.duration <= end);
  assert.equal(st().clips.find((c) => c.id === 'm').start, 0, 'the music stays'); assert.equal(st().tracks[0].ncFxBars[0].start, 2, 'the timed effect goes along');
});
test('R4MED-08: ranges, hours and times past the end', () => {
  const { E, st } = open(); assert.deepEqual(['0:04 - 0:05', '00:00:04', '1:02:03.5', '0:07', 3, 'at 0:02'].map(E._secs), [4, 4, 3723.5, 7, 3, 2]);
  const r = E.apply([title('0:04 - 0:05', 'A'), title('0:30', 'LATE')]).results; assert.deepEqual(Array.from(r).map((x) => x.done), [true, false]);
  const t = st().clips.filter((c) => c.kind === 'text'); assert.equal(t.length, 1); assert.equal(t[0].start, 4); assert.equal(t[0].start + t[0].duration, 6, 'no title over black at the end');
});
test('R4MED-08: a clip on a locked track is left alone, and that is what is said', () => {
  const { E, st } = open({ locked: true }), r = E.apply([split('0:03'), speed('0:02', 2)]).results; assert.deepEqual(Array.from(r).map((x) => x.done), [false, false]); assert.match(r[0].msg, /locked/); assert.equal(st().clips[0].duration, 6);
  const free = open().E.apply([split('0:03')]).results; assert.equal(free[0].done, true, 'control');
});
test('R4MED-09: Undo all of it asks first, and can itself be undone', () => {
  let x = open(); let out = x.E.apply([title('0:01', 'PLAN')]); assert.equal(x.E.restore(out.before), true); assert.equal(x.asked.length, 0, 'control: nothing changed since, nothing to ask'); assert.equal(x.st().clips.length, 2);
  x = open(); out = x.E.apply([title('0:01', 'PLAN')]); x.st().addTextClip('T', 2, 'MINE'); x.E.restore(out.before); assert.equal(x.asked.length, 1); x.st().undo(); assert.ok(x.st().clips.some((c) => c.text && c.text.content === 'MINE'), 'Undo brings my title back');
  x = open({ say: false }); out = x.E.apply([title('0:01', 'PLAN')]); x.st().addTextClip('T', 2, 'MINE'); assert.equal(x.E.restore(out.before), false); assert.equal(x.st().clips.length, 4);
});
