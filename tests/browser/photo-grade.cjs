/* Colour, memes and the camera in the editor (R4PHO-33 to 36).   node tests/browser/photo-grade.cjs */
const { open } = require('./edit-rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
const part = (f) => f().catch((e) => say(false, 'part', String(e).slice(0, 300)));
(async () => {
  const { p, close } = await open();
  const id = await p.evaluate(() => addPic('one', 0, 3)), clips = () => p.evaluate(() => S().clips.length), colour = () => p.evaluate(() => JSON.parse(JSON.stringify((S().clips[0] || {}).color || null)));
  const sheet = (w) => p.evaluate(([w, id]) => __ncOpenGrade(w, id), [w, id]), undo = () => p.evaluate(() => S().undo());
  const drag = async (fx, fy, tx, ty) => { const b = await p.locator('.ncgr-canvas').boundingBox(), at = (x, y) => [b.x + x * b.width, b.y + (1 - y) * b.height]; await p.mouse.move(...at(fx, fy)); await p.mouse.down(); for (let i = 1; i <= 4; i++) await p.mouse.move(...at(fx + (tx - fx) * i / 4, fy + (ty - fy) * i / 4)); await p.mouse.up(); };
  await part(async () => {
    await sheet('curves'); const n0 = await clips(); await drag(.33, .33, .33, .6); const one = await colour(); await drag(.66, .66, .66, .9); const two = await colour();
    say(one.curves.r[1].y > .55 && two.curves.r[2].y > .85, 'the curve can be dragged', [one, two]);
    await undo(); const b1 = await colour(); say((await clips()) === n0 && b1.curves.r && Math.abs(b1.curves.r[1].y - .6) < .03 && Math.abs(b1.curves.r[2].y - .66) < .03, 'R4PHO-33 Undo takes back the last curve point only', [await clips(), b1]);
    await undo(); const b2 = await colour(); say((await clips()) === n0 && !(b2.curves && b2.curves.r), 'R4PHO-33 and the next Undo the one before, with the clip still there', [await clips(), b2]);
    await sheet('wheels'); const slide = (v) => p.evaluate((v) => { const r = document.querySelector('.ncgr input[type=range]'); for (const x of [v / 2, v]) { r.value = x; r.dispatchEvent(new Event('input')); } r.dispatchEvent(new Event('change')); }, v);
    await slide(20); await slide(60); await undo(); const w = await colour(); say((await clips()) === n0 && Math.abs(w.wheels.shadows.r - .2) < .001, 'R4PHO-33 one drag of a wheel is one step', w); await undo();
    await sheet('lut'); await p.click('.ncgr-look button:nth-child(4)'); await p.click('.ncgr-look button:nth-child(6)'); await undo(); say((await clips()) === n0 && (await colour()).lut === 'cool_blue', 'R4PHO-33 a look is a step too', await colour()); await p.click('.ncgr-foot button'); await undo(); say((await clips()) === n0 && (await colour()).lut === 'cool_blue', 'R4PHO-33 and so is Reset', await colour());
  });
  await part(async () => {
    await p.evaluate(() => { const c = S().clips[0], l = (y) => [{ x: 0, y: 0 }, { x: .33, y }, { x: .66, y: .66 }, { x: 1, y: 1 }]; S().updateClip(c.id, { color: { ...c.color, curves: { g: l(.8) } } }); });
    await sheet('curves'); await drag(.66, .66, .66, .86); const c = (await colour()).curves; say(c.g && Math.abs(c.g[1].y - .8) < .01 && Math.abs(c.g[2].y - .86) < .03 && Math.abs(c.r[1].y - .33) < .01 && Math.abs(c.r[2].y - .86) < .03, 'R4PHO-34 All moves the three channels and keeps the shape green had', c);
    await p.locator('.ncgr-chip').nth(1).click(); await p.click('.ncgr-foot button'); const d = (await colour()).curves; say(!d.r && d.g && Math.abs(d.g[1].y - .8) < .01, 'R4PHO-34 Reset clears the channel that is chosen', d); await p.keyboard.press('Escape');
  });
  await part(async () => {   /* a stand-in for the template dialog: the two inputs, the picture and the button that meme-fix.js looks for */
    await p.evaluate(() => { const k = document.createElement('canvas'); k.width = k.height = 600; const g = k.getContext('2d'); g.fillStyle = '#465064'; g.fillRect(0, 0, 600, 600); const d = document.createElement('div'); d.id = 'fake'; d.className = 'glass-strong'; d.style.cssText = 'position:fixed;left:0;top:0;width:420px;z-index:2147483000;background:#222;padding:10px';
      d.innerHTML = '<h3>t</h3><div><img src="' + k.toDataURL() + '"></div><div><input placeholder="Top text..."><input placeholder="Bottom text..."></div><button>Generate Meme</button><button>Cancel</button>'; document.body.appendChild(d); });
    await p.waitForSelector('.ncmeme-cap'); await p.waitForTimeout(400);
    /* the rows and columns with white in them, in parts of the picture */
    const ink = (url) => p.evaluate(async (url) => { const i = new Image(); i.src = url; await i.decode(); const k = document.createElement('canvas'); k.width = i.naturalWidth; k.height = i.naturalHeight; const g = k.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, k.width, k.height).data; let t = 1, b = 0, l = 1, r = 0; for (let y = 0; y < k.height; y++) for (let x = 0; x < k.width; x++) { const q = (y * k.width + x) * 4; if (d[q] > 215 && d[q + 1] > 215 && d[q + 2] > 215) { t = Math.min(t, y / k.height); b = Math.max(b, y / k.height); l = Math.min(l, x / k.width); r = Math.max(r, x / k.width); } } return [t, b, l, r].map((v) => Math.round(v * 1000) / 1000); }, url);
    for (const [box, words] of [[[.03, .02, .94, .36], 'short'], [[.1, .3, .6, .4], 'one\nmore'], [[.03, .02, .94, .22], 'a rather long caption that takes several lines to say'], [[.2, .5, .3, .06], 'words taller than the box they are in']]) {
      await p.evaluate(([box, words]) => { const s = document.getElementById('fake').__ncCaps(); s.caps[1].text = s.caps[1].el.value = ''; s.caps[1].el.placeholder = ''; const c = s.caps[0]; [c.x, c.y, c.w, c.h] = box; c.el.value = words; c.el.dispatchEvent(new Event('input')); dispatchEvent(new Event('resize')); c.el.blur(); document.querySelectorAll('.ncmeme-box').forEach((b) => { b.style.display = 'none'; }); }, [box, words]);
      await p.waitForTimeout(150); const seen = await ink('data:image/png;base64,' + (await p.locator('.ncmeme-stage').screenshot()).toString('base64'));
      const made = await ink(await p.evaluate(() => { const s = document.getElementById('fake').__ncCaps(), k = document.createElement('canvas'); k.width = s.w; k.height = s.h; k.getContext('2d').drawImage(s.img, 0, 0); NC_MEME.drawAt(k, s.caps.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, lum: c.lum, text: c.text || '' }))); return k.toDataURL(); }));
      say(seen.every((v, i) => Math.abs(v - made[i]) < .012), 'R4PHO-35 "' + words.slice(0, 24).replace('\n', '/') + '" comes out where it was shown', { seen, made });
    }
    const n = await p.evaluate(() => { const g = document.createElement('canvas').getContext('2d'); return NC_MEME.squeeze(g, 'one\ntwo', { x: 0, y: 0, w: 1, h: .4 }, 600, 600).lines; }); say(n.join('/') === 'ONE/TWO', 'R4PHO-35 a line break that was typed is kept', n); await p.evaluate(() => document.getElementById('fake').remove());
  });
  await part(async () => {
    await p.evaluate(() => { const k = document.createElement('canvas'); k.width = 640; k.height = 480; const g = k.getContext('2d'); setInterval(() => { g.fillStyle = '#888'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#f00'; g.fillRect(0, 0, 60, 480); g.fillStyle = '#00f'; g.fillRect(580, 0, 60, 480); }, 40); Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => k.captureStream(25), addEventListener() {} } });
      const s = S(); __ncStore.setState({ settings: { ...s.settings, width: 1920, height: 1080 } }); __ncOpenSelfie(); });
    await p.waitForFunction(() => !document.getElementById('ncSsGo').disabled); await p.waitForTimeout(500);
    const shot = await p.evaluate(async (b) => { const i = new Image(); i.src = b; await i.decode(); const k = document.createElement('canvas'); k.width = i.naturalWidth; k.height = i.naturalHeight; const g = k.getContext('2d'); g.drawImage(i, 0, 0); const at = (x) => [...g.getImageData(Math.round(x * k.width), k.height >> 1, 1, 1).data].slice(0, 3); return { shape: k.width / k.height, left: at(.03), right: at(.97) }; }, 'data:image/png;base64,' + (await p.locator('#ncss .stage').screenshot()).toString('base64'));
    say(Math.abs(shot.shape - 16 / 9) < .05 && shot.left[2] > 200 && shot.right[0] > 200, 'R4PHO-36 the whole width that is recorded is shown, as in a mirror', shot);
    const label = () => p.evaluate(() => [document.getElementById('ncSsBrightN').textContent, document.getElementById('ncSsBright').value, (+document.getElementById('ncSsGlow').style.opacity).toFixed(2)]);
    await p.click('#ncSsGo'); await p.waitForTimeout(3400); const lit = await label(); say(lit.join() === '100,100,1.00', 'R4PHO-36 the light says 100% when it is', lit); await p.click('#ncSsGo'); await p.waitForTimeout(500); const back = await label(); say(back.join() === '55,55,0.55', 'R4PHO-36 and goes back after the take', back); await p.waitForTimeout(900);
  });
  await part(async () => {
    const q = await p.context().newPage(); await seed(q); await q.goto('https://novaclip.org/index.html'); await q.waitForSelector('#nclogo3d canvas', { state: 'attached' });
    const draws = async () => { await q.evaluate(() => { const g = document.querySelector('#nclogo3d canvas').getContext('2d'); if (!window.__n) { window.__n = 1; const f = g.clearRect; g.clearRect = function () { window.__n++; return f.apply(this, arguments); }; } }); const a = await q.evaluate(() => __n); await q.waitForTimeout(600); return (await q.evaluate(() => __n)) - a; };
    const top = await draws(); await q.evaluate(() => scrollTo(0, document.body.scrollHeight)); await q.waitForTimeout(500); const gone = await draws(); await q.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await q.waitForTimeout(100); const after = await draws(); await q.evaluate(() => scrollTo(0, 0)); await q.waitForTimeout(500); const again = await draws();
    say(top > 2 && again > 2 && gone === 0, 'the star turns while it can be seen', [top, gone, again]); say(after === 0, 'R4PHO-37 coming back to the tab does not start it out of view', after); await q.close();
  });
  await close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
