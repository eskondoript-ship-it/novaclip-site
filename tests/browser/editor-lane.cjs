/* The editor in a real browser: what the store tests (tests/editor-core.test.mjs) cannot see.
   node tests/browser/editor-lane.cjs [part ...]   parts: small, touch, panels, sound, play */
const { open } = require('./edit-rig.cjs'); let fails = 0; const only = process.argv.slice(2), on = (n) => !only.length || only.includes(n);
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  if (on('small')) {
    const o = await open({ ctx: { viewport: { width: 360, height: 740 } }, seed: { nc_lang: 'id' } }), p = o.p; await p.waitForTimeout(2500);
    const small = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height && Math.min(r.width, r.height) < 32; }).map((b) => (b.title || b.textContent).slice(0, 30)));
    say(!small.length, 'R5-29 no button in the editor is smaller than 32 pixels at 360 wide', small);
    const zoom = await p.evaluate(() => { const r = [...document.querySelectorAll('input[type=range]')].find((x) => x.max === '400'); return r && r.getAttribute('aria-label'); });
    say(zoom === 'Perbesar lini masa', 'R5-29 the zoom slider has a name, in Indonesian here', zoom);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    /* R5-08: the AI Editor's own picker */
    await p.evaluate(() => NC_DIRECTOR.open()); await p.waitForSelector('.ncdir .pick');
    const up = (n) => ({ name: n, mimeType: 'image/png', buffer: Buffer.from(o.png || '', 'base64') }); o.png = (await p.evaluate(() => card(64, 36))).split(',')[1];
    let fc = p.waitForEvent('filechooser'); await p.evaluate(() => document.querySelector('.ncdir .pick').click()); await fc;
    const inp = await p.evaluateHandle(() => [...document.querySelectorAll('input[type=file]')].find((i) => i.multiple && /video|image/.test(i.accept || '')) || document.querySelector('input[type=file]'));
    await inp.evaluate((i) => i.dispatchEvent(new Event('cancel', { bubbles: true }))); await inp.setInputFiles(up('later.png')); await p.waitForFunction(() => S().assets.length === 1); await p.waitForTimeout(600);
    say(await p.evaluate(() => S().clips.length) === 0, 'R5-08 after a cancelled picker, a later import stays in the library', await p.evaluate(() => S().clips.length));
    await p.evaluate(() => S().removeAsset(S().assets[0].id)); fc = p.waitForEvent('filechooser'); await p.evaluate(() => document.querySelector('.ncdir .pick').click()); await (await fc).setFiles(up('now.png')); await p.waitForTimeout(1200);
    say(await p.evaluate(() => S().clips.length) === 1, 'control: a file that was picked there goes on the timeline', await p.evaluate(() => [S().clips.length, S().assets.length])); await o.close();
  }
  /* a wav: silence with tones at the given seconds */
  const wav = () => { window.wav = (secs, tones) => { const rate = 8000, n = secs * rate, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const t = i / rate; b.setInt16(44 + i * 2, tones.some(([a, z]) => t >= a && t < z) ? Math.sin(t * 2700) * 12000 : 0, true); } return new Blob([b.buffer], { type: 'audio/wav' }); };
    window.addSound = (id, secs, tones) => { S().addAssets([{ id, name: id, kind: 'audio', url: URL.createObjectURL(wav(secs, tones)), duration: secs, thumbnail: '', createdAt: 1 }]); S().addClipFromAsset(id, S().tracks.find((t) => t.kind === 'audio').id, 0); S().selectClip(S().clips[S().clips.length - 1].id); };
    window.tool = (n) => { const b = [...document.querySelectorAll('#root nav button')].find((x) => x.textContent.trim() === n); b.click(); }; window.btn = (n) => [...document.querySelectorAll('#root button')].find((x) => x.textContent.trim() === n); };
  if (on('sound')) {
    const o = await open({ seed: { nc_lang: 'en' } }), p = o.p; await p.waitForTimeout(2500); await p.evaluate(wav);
    await p.evaluate(() => { const fake = () => { const c = new AudioContext(), g = c.createOscillator(), d = c.createMediaStreamDestination(); g.connect(d); g.start(); window.mic = d.stream.getAudioTracks()[0]; return Promise.resolve(d.stream); }; Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: fake, enumerateDevices: () => Promise.resolve([]), addEventListener() {} } }); tool('Audio'); });
    await p.waitForTimeout(400); await p.evaluate(() => btn('Record Voiceover').click()); await p.waitForTimeout(1500); const live = await p.evaluate(() => mic.readyState); await p.evaluate(() => tool('Text')); await p.waitForTimeout(1200);
    let r = await p.evaluate(() => ({ mic: mic.readyState, n: S().assets.length, t: (document.querySelector('.nccore-say') || {}).textContent })); say(live === 'live' && r.mic === 'ended' && r.n === 1, 'R4CORE-10 leaving the panel keeps the recording and switches the microphone off', [live, r]); await p.evaluate(() => tool('Audio')); await p.waitForTimeout(300);
    await p.evaluate(() => btn('Record Voiceover').click()); await p.waitForTimeout(1200); await p.evaluate(() => btn('Stop Recording').click()); await p.waitForTimeout(900); say(await p.evaluate(() => S().assets.length === 2 && mic.readyState === 'ended'), 'control: Stop still saves one');
    /* four sounds that take 700 ms each to open */
    r = await p.evaluate(async () => { const was = [...S().assets]; __ncStore.setState({ assets: [] }); window.NC_PROBE_AUDIO = () => new Promise((ok) => setTimeout(() => ok({ duration: 1 }), 700)); const t0 = performance.now(), f = ['a', 'b', 'c', 'd'].map((n) => new File([wav(1, [])], n + '.wav', { type: 'audio/wav' })); f.splice(1, 0, new File(['x'], 'no.xyz', { type: 'x/y' })); const n = await __ncImportFiles(f); return { ms: Math.round(performance.now() - t0), n, names: S().assets.map((a) => a.name).join() }; });
    say(r.ms < 1500 && r.n === 4 && r.names === 'a.wav,b.wav,c.wav,d.wav', 'R4CORE-12 four files are read together and stay in order', r);
    /* a microphone that starts late: the page's own decoder puts the silence back */
    r = await p.evaluate(async () => { addSound('talk', 6, [[0, 1], [2, 3]]); const real = window.ncDecodeSound; let used = 0; window.ncDecodeSound = (c, b) => { used++; return real(c, b); }; S().setMode && S().setMode('complex'); await new Promise((r) => setTimeout(r, 400)); tool('AI'); await new Promise((r) => setTimeout(r, 400)); [...document.querySelectorAll('#root button')].find((b) => /^Cut the Silence/.test(b.textContent)).click(); await new Promise((r) => setTimeout(r, 1200)); return { used, clips: S().clips.length }; });
    say(r.used === 1 && r.clips > 1, 'R4CORE-28 Cut the Silence reads the sound with the late start put back', r);
    r = await p.evaluate(async () => { const b = [...document.querySelectorAll('#root button')].find((b) => /^Beat Sync/.test(b.textContent)); b.click(); await new Promise((r) => setTimeout(r, 400)); return { dis: b.disabled, open: !!document.querySelector('.ncbeat'), t: b.textContent }; }); say(r.open && !/not built/.test(r.t), 'R4CORE-29 Beat Sync opens Beats', r);
    say(!o.errs.filter((e) => !/console:/.test(e)).length, 'no errors', o.errs); await o.close();
  }
  if (on('panels')) {
    const o = await open({ seed: { nc_lang: 'en' } }), p = o.p; await p.waitForTimeout(3500); await p.evaluate(wav); const asked = []; p.on('dialog', (d) => { asked.push(d.message()); d[p.no ? 'dismiss' : 'accept'](); });
    /* captions */
    const caps = () => p.evaluate(() => S().clips.filter((c) => c.name === 'Caption').map((c) => [c.text.content, c.start + c.duration])), go = (t, times = 1) => p.evaluate(([t, times]) => { document.querySelector('.nccap textarea').value = t; for (let i = 0; i < times; i++) document.querySelector('.nccap .go').click(); }, [t, times]);
    await p.evaluate(() => { addSound('talk', 5, [[0, 2], [3, 5]]); document.querySelector('.nccap-btn').click(); }); await go('One two three. Four five six.', 2); await p.waitForTimeout(1500); let r = await caps(); say(r.length === 2, 'R4CORE-20 two presses make the captions once', r);
    p.no = true; await go('Other words now.'); await p.waitForTimeout(1200); r = await caps(); say(asked.length === 1 && r.length === 2, 'R4CORE-20 it asks before it replaces, and No changes nothing', [asked, r]); p.no = false;
    await go(Array.from({ length: 100 }, (_, i) => 'w' + i).join(' ')); await p.waitForTimeout(1500); r = await caps(); const note = await p.evaluate(() => document.querySelector('.nccap .note').textContent); say(r.length === 25 && r.every((x) => x[1] <= 5.01) && /long for this clip/.test(note), 'R4CORE-20 a long text replaces the old one, stays in the clip and is said to be long', [r.length, r.at(-1), note]);
    await p.evaluate(() => S().undo()); r = await caps(); say(r.length === 2, 'control: one Undo brings the first set back', r.length);
    /* one panel at a time */
    const up = () => p.evaluate(() => ['.nccap', '.nced', '.ncbeat', '.ncdir', '.ncmv'].filter((x) => document.querySelector(x)).join()); const seen = [await up()]; for (const b of ['.nced-btn', '.ncbeat-btn', '.ncdir-btn', '.nccap-btn']) { await p.evaluate((b) => document.querySelector(b).click(), b); await p.waitForTimeout(250); seen.push(await up()); }
    say(seen.join(' ') === '.nccap .nced .ncbeat .ncdir .nccap', 'R4CORE-22 each panel closes the one before it', seen); await p.evaluate(() => NC_TOOLS.closeAllBut(''));
    /* Complex: groups, search */
    await p.evaluate(() => S().setMode('complex')); await p.waitForTimeout(1500); const heads = () => p.evaluate(() => [...document.querySelectorAll('.nctool-g')].map((x) => x.textContent).join()), find = (w) => p.evaluate((w) => { if (!document.querySelector('.nctool-p')) NC_TOOLS.open(); const q = document.querySelector('.nctool-p input'); q.value = w; q.oninput(); return [...document.querySelectorAll('.nctool-p .t strong')].map((x) => x.textContent).join(); }, w);
    say(/Add,Text,Style,Smart/.test(await heads()), 'R4CORE-23 Complex mode has its groups', await heads()); say(/Audio/.test(await find('music')), 'R4CORE-23 and finds Audio for "music"', await find('music')); await p.evaluate(() => NC_TOOLS.close());
    /* the language */
    const order = () => p.evaluate(() => [...document.querySelectorAll('#root nav button:not(.nctool-all)')].filter((b) => !+b.style.order).map((b) => b.textContent.trim())); await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find((x) => [...x.options].some((q) => q.value === 'id')); s.value = 'id'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(3500);
    r = await order(); say(!r.length, 'R4CORE-24 after a change of language every tool keeps its place', r); const names = await p.evaluate(() => [...document.querySelectorAll('#root nav button')].map((b) => b.textContent.trim())); say(names.filter((x) => x === 'Teks').length === 1 && names.includes('Takarir'), 'R4CORE-23 Text and Captions have two names in Indonesian', names);
    r = [await find('musik'), await find('warna'), await find('hujan')]; say(r.every(Boolean), 'R4CORE-23 Indonesian words find tools', r); await find(''); await p.waitForTimeout(500); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await p.evaluate(() => NC_TOOLS.close());
    /* the credits */
    p.no = true; asked.length = 0; r = await p.evaluate(() => { NC_MEDIA.credit.add({ title: 'T', author: 'A', licence: 'CC0', page: 'https://x/', source: 'x', id: '1' }); const n = NC_MEDIA.credit.count(); NC_MEDIA.credit.open(); document.querySelector('#nccr-clear').click(); return [n, NC_MEDIA.credit.count()]; }); say(asked.length === 1 && r[0] === 1 && r[1] === 1, 'R4CORE-30 Clear asks first', [asked, r]);
    p.no = false; r = await p.evaluate(() => { document.querySelector('#nccr-clear').click(); return NC_MEDIA.credit.count(); }); say(r === 0, 'control: and clears after Yes', r);
    say(!o.errs.filter((e) => !/console:/.test(e)).length, 'no errors', o.errs); await o.close();
  }
  if (on('touch')) {
    const o = await open({ ctx: { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, seed: { nc_lang: 'en' } }), p = o.p; await p.waitForTimeout(2500);
    const id = await p.evaluate(() => { const i = addPic('a', 0, 5); S().selectClip(null); return i; }); await p.waitForTimeout(400);
    const cdp = await p.context().newCDPSession(p), at = () => p.evaluate(() => { const c = S().clips[0].transform, r = [...document.querySelectorAll('#root canvas')].map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { y: c.positionY, x: c.positionX, sel: S().selectedClipId, past: S().past.length, cx: r.left + r.width / 2, cy: r.top + r.height / 2, top: [...document.querySelectorAll('*')].reduce((m, e) => Math.max(m, e.scrollTop), window.scrollY) }; });
    const swipe = async (x, y, dy, dx = 0) => { const t = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * i / 8, y: y + dy * i / 8 }] }); await t('touchStart', 0); for (let i = 1; i <= 8; i++) { await t('touchMove', i); await p.waitForTimeout(16); } await t('touchEnd'); await p.waitForTimeout(400); };
    let a = await at(); await swipe(a.cx, a.cy, -110); let b = await at();
    say(b.y === a.y && b.past === a.past && !b.sel, 'R4CORE-25 a swipe on the picture moves nothing and adds no Undo step', [a, b]); say(b.top > a.top + 30, 'control: the page scrolled', [a.top, b.top]);
    a = await at(); await p.touchscreen.tap(a.cx, a.cy); await p.waitForTimeout(300); b = await at(); say(b.sel === id && b.y === a.y, 'control: a tap chooses the clip', b);
    a = await at(); await swipe(a.cx, a.cy, 0, 60); b = await at(); say(Math.abs(b.x - a.x) > .05 && b.past > a.past, 'control: the chosen clip is dragged by a finger', [a, b]);
    /* a drag the browser takes back */
    a = await at(); await p.evaluate(({ cx, cy }) => { const el = document.elementFromPoint(cx, cy), f = (t, x) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: cy, button: 0, buttons: 1, isPrimary: true })); f('pointerdown', cx); for (let i = 1; i < 6; i++) f('pointermove', cx + i * 10); f('pointercancel', cx + 50); }, a); await p.waitForTimeout(300);
    b = await at(); say(b.x === a.x && b.past === a.past, 'R4CORE-25 a drag that is taken back puts the clip back', [a, b]);
    /* the library card */
    await p.evaluate(() => { S().deleteClip(S().clips[0].id); [...document.querySelectorAll('#root nav button')][0].click(); }); await p.waitForTimeout(600);
    const card = await p.evaluate(() => { const g = document.querySelector('div.nc-card-acts') || [...document.querySelectorAll('button[title="Remove"]')][0].parentElement; g.scrollIntoView({ block: 'center' }); const r = g.getBoundingClientRect(); return { o: getComputedStyle(g).opacity, w: [...g.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().width)), x: r.left + 12, y: r.top + 12 }; });
    say(card.o === '1' && card.w.every((x) => x >= 40), 'R4CORE-26 what a card can do is shown where there is no hover', card); await p.touchscreen.tap(card.x, card.y); await p.waitForTimeout(500);
    const r = await p.evaluate(() => ({ n: S().clips.length, a: S().assets.length, t: (document.querySelector('.nccore-say') || {}).textContent })); say(r.n === 1 && r.a === 1 && /Added/.test(r.t), 'R4CORE-26 a tap on the card adds it once and says so', r);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    let asked = ''; p.on('dialog', (d) => { asked = d.message(); d.dismiss(); }); await p.locator('button[title="Remove"]').first().tap(); await p.waitForTimeout(300);
    say(!!asked && await p.evaluate(() => S().clips.length === 1 && S().assets.length === 1), 'R4CORE-26 removing a file that is in use asks first', asked); say(!o.errs.filter((e) => !/console:/.test(e)).length, 'no errors', o.errs); await o.close();
  }
  if (on('play')) {
    const o = await open({ seed: { nc_lang: 'en' } }), p = o.p; await p.waitForTimeout(2500); await p.evaluate(() => { addPic('a', 0, 3); });
    const st = () => p.evaluate(() => ({ t: S().playhead, on: S().isPlaying }));
    await p.evaluate(() => { S().setPlayhead(3); }); await p.waitForTimeout(200); await p.keyboard.press('Space'); await p.waitForTimeout(700); let s = await st(); say(s.on && s.t > .2 && s.t < 2, 'R4CORE-17 Play at the end starts again and keeps playing', s); await p.waitForTimeout(3200); s = await st(); say(!s.on, 'control: and it still stops at the end', s);
    await p.evaluate(() => { S().updateClip(S().clips[0].id, { duration: 60 }); S().setPlayhead(0); __ncStore.setState({ isPlaying: true }); }); await p.waitForTimeout(300);
    const press = async (sel) => { const b = await p.locator(sel).boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(110); await p.mouse.up(); await p.waitForTimeout(250); };
    await press('#ncARbtn'); await press('#ncARrow button:has-text("9:16")'); const z = await p.evaluate(() => [S().settings.width, S().settings.height, S().isPlaying]); say(z[1] > z[0] && z[2], 'R4CORE-11 the picture shape can be changed while the video plays', z);
    await press('#ncARbtn'); await press('#ncARrow button >> nth=0'); await p.locator('#ncARrow input').first().fill('1000').catch(() => {}); await p.locator('#ncARrow input').nth(1).fill('500').catch(() => {}); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT }); await press('#ncARrow .ncar-free button').catch(() => {});
    say(await p.evaluate(() => S().settings.width === 1000 && S().settings.height === 500), 'R4CORE-29 your own size is width by height', await p.evaluate(() => S().settings)); await p.evaluate(() => __ncStore.setState({ isPlaying: false }));
    /* Space on a button reached with Tab */
    await p.evaluate(() => { window.hit = 0; const b = document.createElement('button'); b.id = 'mine'; b.textContent = 'x'; b.onclick = () => hit++; document.body.prepend(b); document.activeElement && document.activeElement.blur(); }); await p.mouse.click(4, 4); await p.keyboard.press('Tab'); await p.evaluate(() => document.getElementById('mine').focus()); await p.keyboard.press('Space'); await p.waitForTimeout(200);
    say(await p.evaluate(() => hit === 1 && !S().isPlaying), 'R4CORE-16 Space presses the button that Tab reached', await p.evaluate(() => [hit, S().isPlaying])); await p.evaluate(() => { document.activeElement.blur(); }); await p.keyboard.press('Space'); await p.waitForTimeout(200); say(await p.evaluate(() => S().isPlaying), 'control: Space elsewhere still plays'); await p.evaluate(() => { __ncStore.setState({ isPlaying: false }); NC_TIMELINES.create(); }); await p.waitForTimeout(300);
    await p.keyboard.press('Tab'); await p.evaluate(() => document.querySelector('.nc-tl-tab').focus()); await p.keyboard.press('Enter'); await p.waitForTimeout(300); say(await p.evaluate(() => document.querySelector('.nc-tl-tab').classList.contains('on') && S().clips.length === 1), 'R4CORE-16 a timeline tab opens from the keyboard');
    /* a long song */
    const n = await p.evaluate(async () => { S().addAssets([{ id: 'song', name: 'song', kind: 'audio', url: 'data:audio/wav;base64,', duration: 1800, thumbnail: '', createdAt: 1 }]); S().addClipFromAsset('song', S().tracks.find((t) => t.kind === 'audio').id, 0); S().setZoom && S().setZoom(400); const t0 = performance.now(); __ncStore.setState({ zoom: 400 }); await new Promise((r) => setTimeout(r, 50)); await new Promise(requestAnimationFrame); const t1 = performance.now(); for (let i = 0; i < 10; i++) { S().setPlayhead(i / 10); await new Promise(requestAnimationFrame); } return { els: document.querySelectorAll('*').length, first: Math.round(t1 - t0), step: Math.round((performance.now() - t1) / 10), top: Object.entries([...document.querySelectorAll('#root *')].reduce((m, e) => { const k = String(e.className).slice(0, 60); m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 4), bars: !!document.querySelector('.nc-bars') }; });
    say(n.els < 9000 && n.step < 100, 'R4CORE-27 a 30 minute sound at full zoom draws no element per bar', n); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-song.png') }); console.log('     ', JSON.stringify(n)); say(!o.errs.filter((e) => !/console:/.test(e)).length, 'no errors', o.errs); await o.close();
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
