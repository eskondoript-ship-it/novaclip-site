/* BROKEN TOOLS, first part (R3H-03, R3H-04, ED2-05, ED2-06, R3M-01, R3M-02, R3T-01, R3M-14).
   node tests/browser/tools1.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
(async () => {
  const r = await rig();
  const parts = [async () => {
    const c = await r.newCtx({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && document.getElementById('ncpj-btn')); await p.waitForTimeout(2500);
    const s = await c.newCDPSession(p), drag = async (y) => { await p.evaluate(() => scrollTo(0, 0)); await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y }] }); for (let i = 1; i <= 10; i++) { await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: y - 18 * i }] }); await p.waitForTimeout(16); } await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(350); return p.evaluate(() => scrollY); };
    const got = []; for (const y of [230, 300, 400, 470, 560, 620]) got.push(await drag(y)); say(got.every((v) => v > 100), 'R3H-04 a finger scrolls the editor from anywhere on it', got);
  }, async () => {
    const c = await r.newCtx({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/trends.html'); await p.waitForTimeout(3500);
    const hid = await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((k) => setTimeout(k, 450)); } await new Promise((k) => setTimeout(k, 900)); const all = [...document.querySelectorAll('.nc-reveal')]; return [all.length, all.filter((e) => getComputedStyle(e).opacity < 0.9 && e.getBoundingClientRect().height > 0).length]; });
    say(hid[0] > 0 && hid[1] === 0, 'R3H-03 every section of the trends page can be seen', hid);
  }, async () => {
    const c = await r.newCtx(), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/editor.html'); await p.waitForFunction(() => window.__ncStore && window.NC_PHOTOS && window.NC_AI_EDIT && window.NC_MEDIA, null, { timeout: 20000 });
    await c.route(/en\.wikipedia\.org/, (x) => { const u = new URL(x.request().url()).searchParams, body = u.get('generator') ? { query: { pages: { 1: { title: 'Cat', index: 1, pageimage: 'Cat_on_a_wall.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a.jpg' }, fullurl: 'x' }, 2: { title: 'Dog', index: 2, pageimage: 'Dog.jpg', thumbnail: { source: 'https://upload.wikimedia.org/b.jpg' }, fullurl: 'x' }, 3: { title: 'Film', index: 3, pageimage: 'Film_poster.jpg', thumbnail: { source: 'https://upload.wikimedia.org/c.jpg' }, fullurl: 'x' } } } }
      : { query: { pages: Object.fromEntries(u.get('titles').split('|').map((t, i) => [i, { title: t.replace(/_/g, ' '), imageinfo: [{ extmetadata: /poster/.test(t) ? { LicenseShortName: { value: 'Fair use' } } : { LicenseShortName: { value: 'CC BY-SA 4.0' }, License: { value: 'cc-by-sa-4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by-sa/4.0' }, Artist: { value: 'A' } } }] }])) } };
      x.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) }); });
    const found = await p.evaluate(() => NC_PHOTOS.search('cat').then((l) => l.map((x) => x.title))); say(found.join() === 'Cat,Dog', 'ED2-05 photo search keeps the free pictures and drops the rest', found);
    /* AI steps */
    const ai = await p.evaluate((PNG) => { const S = () => __ncStore.getState(); S().addAssets([{ id: 'i', name: 'i.png', kind: 'image', url: 'data:image/png;base64,' + PNG, duration: 5, width: 1920, height: 1080, thumbnail: '', createdAt: 1 }]); S().addClipFromAsset('i', S().tracks.find((t) => t.kind === 'video').id, 0);
      NC_AI_EDIT.apply([{ at: '0:01', tool: 'zoom and reposition a clip', args: { scale: 1.4, x: .2, y: -.1 } }, { at: '0:01', tool: 'colour: brightness, contrast, saturation, warmth', args: { brightness: 10, contrast: 20, warmth: 30 } }, { at: '0:01', tool: 'filters including night vision and hologram', args: { effect: 'vignette', amount: 50 } }]); const k = S().clips[0]; return [k.transform.positionX, k.transform.positionY, k.color.brightness, k.color.contrast, k.color.temperature, k.effects.vignette]; }, PNG);
    say(JSON.stringify(ai) === '[0.2,-0.1,0.1,0.2,30,0.5]', 'R3M-01 R3M-02 AI zoom, colour and effects are in the editor\u2019s own units', ai);
    /* libraries with another tab open */
    for (const [name, open] of [['Stickers', '__ncOpenStickers'], ['Photos', '__ncOpenPhotos'], ['Footage', '__ncOpenFootage']]) {
      const n = await p.evaluate(async ([open, PNG]) => { const t = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Text' && b.querySelector('svg')); if (t) t.click(); await new Promise((k) => setTimeout(k, 200)); if (document.querySelector('input[accept*="video/*,audio"]')) return 'media tab still open'; const was = __ncStore.getState().assets.length; const f = new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], 'x.png', { type: 'image/png' });
        const src = { __ncOpenStickers: window.NC_STICKERS && 'NC_STICKERS', __ncOpenPhotos: 'NC_PHOTOS', __ncOpenFootage: 'NC_FOOTAGE' }[open]; const keep = window[src]; window[open](); if (window.__ncImportFiles) await window.__ncImportFiles([f]); await new Promise((k) => setTimeout(k, 300)); return __ncStore.getState().assets.length - was; }, [open, PNG]);
      say(n === 1, 'R3M-14 ' + name + ' add with the Text tab open', n); await p.keyboard.press('Escape');
    }
  }, async () => {
    const c = await r.newCtx(), p = await c.newPage(); await seed(p); await p.goto('https://novaclip.org/trends.html'); await p.waitForFunction(() => window.ncEscape); await p.addScriptTag({ url: 'https://novaclip.org/tts.js' });
    const seen = await p.evaluate(async () => { const box = document.createElement('div'); document.body.appendChild(box); NC_TTS.mount(box); const real = window.fetch; window.fetch = async (u, i) => /\/tts$/.test(String(u)) ? new Response(new Uint8Array(100), { headers: { 'Content-Type': 'audio/wav' } }) : real(u, i); const ta = box.querySelector('.nctts-text'); ta.value = 'hello'; ta.dispatchEvent(new Event('input')); box.querySelector('.nctts-go').click(); await new Promise((k) => setTimeout(k, 1500)); return ['.nctts-out', '.nctts-say'].map((q) => getComputedStyle(box.querySelector(q)).display); });
    say(seen.join() === 'flex,block', 'ED2-06 text to speech shows the player and its message', seen);
    await p.addScriptTag({ url: 'https://novaclip.org/clipper.js' });
    const asked = await p.evaluate(async () => { const asked = []; window.ncAsk = async (q, o) => { asked.push(o.videoFrom); return { text: JSON.stringify({ video: 'v', seconds: 18000, chapters: [{ name: 'c', clips: [{ start: 10, end: 40, title: 't' + o.videoFrom, score: 80 }] }] }) }; }; const box = document.createElement('div'); document.body.appendChild(box); NC_CLIPPER.mount(box); const i = box.querySelector('input[type=text],input[type=url],input:not([type])'); i.value = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'; i.dispatchEvent(new Event('input', { bubbles: true })); const go = [...box.querySelectorAll('button')].find((b) => /find|watch|clip/i.test(b.textContent) && !b.disabled); go.click(); await new Promise((k) => setTimeout(k, 1500)); return asked; });
    say(asked.join() === '0,7200,14400', 'R3T-01 a five-hour stream is watched to the end', asked);
  }];
  await Promise.all(parts.map((f, i) => f().catch((e) => say(false, 'part ' + (i + 1), String(e).slice(0, 300))))); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
