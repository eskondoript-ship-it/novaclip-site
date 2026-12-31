/* CUTTING A CLIP (EDIT-01, EDIT-26): the second half goes on where the first stopped, whichever add-on wrapped the
   cut first, and only a video standing alone goes to the start.   node tests/browser/editor-cut.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), fs = require('fs'), path = require('path'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig();
  for (const late of [0, 4000]) {
    const c = await r.newCtx({ viewport: { width: 1280, height: 850 } }), p = await c.newPage(), t = (f, a) => p.evaluate(f, a); await seed(p, { nc_lang: 'en' });
    /* editor-tidy.js at once is the inner wrapper, late it is the outer one */
    const src = fs.readFileSync(path.join(process.env.SITE || path.resolve(__dirname, '../..'), 'editor-tidy.js'), 'utf8');
    await p.route('**/editor-tidy.js*', (q) => q.fulfill({ contentType: 'text/javascript', body: late ? 'setTimeout(function(){' + src + '},' + late + ')' : src }));
    await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && window.NC_TIDY && NC_TIDY.wrapped() && window.NC_CORE && NC_CORE.installed() && window.NC_KEYS !== 0, null, { timeout: 30000 }); await p.waitForTimeout(600);
    await t(() => { window.S = () => __ncStore.getState(); const V = S().tracks.filter((x) => x.kind === 'video'), A = S().tracks.find((x) => x.kind === 'audio'), T = S().tracks.find((x) => x.kind === 'text');
      S().addAssets([{ id: 'v', name: 'v.mp4', kind: 'video', url: 'data:video/mp4;base64,AAAA', duration: 40, width: 100, height: 100, thumbnail: '', createdAt: 1 }, { id: 'm', name: 'm.mp3', kind: 'audio', url: 'data:audio/mp3;base64,AAAA', duration: 40, thumbnail: '', createdAt: 1 }]);
      window.put = (l) => { __ncStore.setState({ clips: [], past: [], future: [], selectedClipId: null }); l.forEach(([id, on, start, dur, x]) => { if (on === 'T') S().addTextClip(T.id, start, id); else S().addClipFromAsset(on === 'A' ? 'm' : 'v', on === 'A' ? A.id : V[+on].id, start); const k = S().clips[S().clips.length - 1]; __ncStore.setState({ clips: S().clips.map((c) => c.id === k.id ? { ...c, id, name: id, start, duration: dur, ...x } : c), selectedClipId: null, past: [], future: [] }); }); };
      window.see = () => S().clips.slice().sort((a, b) => a.start - b.start || (a.name < b.name ? -1 : 1)).map((k) => k.name + ':' + +k.start.toFixed(2) + '-' + +(k.start + k.duration).toFixed(2)).join(' ');
      window.halves = () => S().clips.filter((k) => k.name === 'A').sort((a, b) => a.start - b.start); });
    const how = late ? ' (tidy last)' : ' (tidy first)';
    for (const at of [0, 5]) for (const rate of [2, .5, 1]) {
      const h = await t(([at, rate]) => { put([['A', '0', at, 8, { speed: { rate }, fadeIn: 1, fadeOut: 1, transitionIn: { type: 'fade', duration: .5 }, transitionOut: { type: 'fade', duration: .5 }, keyframes: { scale: [{ id: 'k1', time: 0, value: 1 }, { id: 'k2', time: 8, value: 9 }] } }]]); S().splitClip('A', at + 3); return halves(); }, [at, rate]);
      const [a, b] = h, k = (x) => x.keyframes.scale.map((y) => +(+y.time).toFixed(2) + '=' + +(+y.value).toFixed(2)).join();
      say(Math.abs(b.sourceStart - 3 * rate) < 1e-6 && k(a) === '0=1,3=4' && k(b) === '0=4,5=9' && !a.fadeOut && a.fadeIn === 1 && !b.fadeIn && b.fadeOut === 1 && !a.transitionOut && !b.transitionIn, 'EDIT-01 ' + rate + 'x at ' + at + ' s goes on where it stopped' + how, [b.sourceStart, k(a), k(b), a.fadeOut, b.fadeIn]);
    }
    const cut = (l, id, at) => t(([l, id, at]) => { put(l); S().setPlayhead(at); S().splitClip(id, at); return see() + ' @' + S().playhead; }, [l, id, at]);
    const is = async (l, id, at, want, what) => { const got = await cut(l, id, at); say(got === want, what + how, got); };
    await is([['A', '0', 5, 4]], 'A', 6, 'A:0-1 A:1-4 @1', 'control: a video alone goes to the start');
    await is([['M', '0', 0, 7], ['B', '1', 4, 3], ['t', 'T', 4, 2]], 'B', 5, 'M:0-7 B:4-5 t:4-6 B:5-7 @5', 'EDIT-26 a small video over the main one stays');
    await is([['t', 'T', 0, 3], ['A', '0', 3, 4]], 'A', 5, 't:0-3 A:3-5 A:5-7 @5', 'EDIT-26 a video after an opening title stays');
    await is([['s', 'A', 0, 20], ['A', '0', 3, 4]], 'A', 5, 's:0-20 A:3-5 A:5-7 @5', 'EDIT-26 a video over music stays');
    await is([['A', '0', 2, 2], ['C', '0', 10, 4]], 'C', 12, 'A:2-4 C:10-12 C:12-14 @12', 'cutting a later video leaves the first where it is');
    await t(() => { put([['M', '0', 0, 7], ['B', '1', 4, 3]]); S().setPlayhead(5); S().splitClip('B', 5); S().undo(); }); say(await t(() => see()) === 'M:0-7 B:4-7', 'one Undo takes the cut back' + how, await t(() => see()));
    for (const [k, l, want] of [['i', [['A', '0', 1, 6]], 'A:0-4'], ['o', [['A', '0', 1, 6]], 'A:0-2'], ['i', [['M', '0', 0, 7], ['B', '1', 1, 4]], 'M:0-7 B:1-3'], ['o', [['M', '0', 0, 7], ['B', '1', 1, 4]], 'M:0-7 B:1-3']]) {
      const got = await t(([k, l]) => { put(l); S().selectClip(l[l.length - 1][0]); S().setPlayhead(3); window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); return see(); }, [k, l]); say(got === want, 'the ' + k.toUpperCase() + ' key trims to the playhead, ' + l.length + ' video' + how, got); }
    await c.close();
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
