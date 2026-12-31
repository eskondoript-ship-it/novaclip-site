/* The tools page: lists and answers in Indonesian (LANG-01), a closed countdown (PIC-01), the
   resizer (PIC-03), drawing with two fingers and quickly (PIC-13), "50.000" (PHONE-23).
   node tests/browser/site-tools.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), shots = process.env.SHOTS;
  for (const L of ['id', 'en']) {
    const c = await r.newCtx({ viewport: { width: 360, height: 740 }, locale: 'en-US' }), p = await c.newPage(); await seed(p); await p.addInitScript((l) => localStorage.setItem('nc_lang', l), L);
    await p.goto('https://novaclip.org/tools.html'); await p.waitForFunction((l) => window.ncSay && (l === 'en' || window.NC_ID_LOADED), L, { timeout: 30000 });
    const sel = async (tool, box, set, pick, value) => { await p.evaluate((t) => open(t, true), tool); await p.waitForTimeout(900); const label = await p.evaluate(([b, v]) => [...document.getElementById(b).options].find((o) => o.value === v)?.textContent, [pick, value]);
      for (const k in set) await p.fill('#' + k, set[k]); await p.selectOption('#' + pick, value).catch(() => {}); if (await p.locator('#sBody #go').count()) await p.click('#sBody #go'); await p.waitForTimeout(700); return [await p.locator('#out, #o').first().textContent(), label]; };
    const rv = await sel('reverse-text', 'o', { t: 'satu dua tiga' }, 'm', 'Words'); say(rv[0] === 'tiga dua satu' && rv[1] === (L === 'id' ? 'Kata' : 'Words'), 'LANG-01 ' + L + ' reverse by word, the choice in this language', rv);
    const cc = await sel('case-converter', 'out', { t: 'game over' }, 'mode', 'Sentence case'); say(cc[0] === 'Game over', 'LANG-01 ' + L + ' what was typed is not translated', cc);
    /* typed with the keys */
    await p.evaluate(() => open('cpm', true)); const rpm = {}; for (const v of ['50.000', '50,000', '50000']) { await p.fill('#v', ''); await p.locator('#v').pressSequentially(v); rpm[v] = await p.textContent('#st'); }
    say(new Set(Object.values(rpm)).size === 1 && /\$2[.,]4/.test(rpm['50000']), 'PHONE-23 ' + L + ' 50.000, 50,000 and 50000 are one number', rpm);
    await p.fill('#v', '50.000'); say(/= 50000/.test(await p.locator('#v').locator('..').textContent()), 'PHONE-23 ' + L + ' and it says how it was read'); if (shots) await p.screenshot({ path: shots + '/cpm-' + L + '.png' });
    if (L === 'id') { await p.evaluate(() => open('vat', true)); await p.fill('#a', '2,5'); const t = await p.textContent('#o'); say(/Net {4}2\.50/.test(t), 'PHONE-23 2,5 is two and a half', t);
      await p.goto('https://novaclip.org/progress.html'); await p.waitForFunction(() => window.NC_LOCALE); say(await p.evaluate(() => (12345).toLocaleString(window.NC_LOCALE)) === '12.345', 'PHONE-23 numbers follow the site, not the phone'); await c.close(); continue; }
    const dark = await p.evaluate(() => { document.documentElement.dataset.theme = 'light'; open('cpm', true); const f = (e) => getComputedStyle(e).color.match(/\d+/g).slice(0, 3).reduce((a, b) => a + +b, 0); return [f(document.getElementById('v')), f(document.getElementById('sClose'))]; }); say(dark.every((v) => v < 250), 'PHONE-23 in the light theme what is typed can be seen', dark);
    /* the countdown */
    const at = (d) => p.evaluate((d) => { const t = new Date(Date.now() + d * 864e5 - new Date().getTimezoneOffset() * 6e4 + 3e5).toISOString().slice(0, 16); document.getElementById('d').value = t; document.getElementById('d').oninput(); }, d);
    await p.evaluate(() => open('time-until', true)); await at(10); await p.waitForTimeout(1200); const a = await p.textContent('#o'); await p.waitForTimeout(1300); say(/^10 days/.test(a) && a !== await p.textContent('#o'), 'PIC-01 it counts while it is open', a);
    await p.evaluate(() => close(true)); const first = await p.evaluate(() => { open('time-until', true); document.getElementById('d').value = ''; document.getElementById('d').oninput(); return document.getElementById('o').textContent; }); await p.waitForTimeout(1500); say(await p.textContent('#o') === first, 'PIC-01 opened again: no old answer', await p.textContent('#o'));
    await at(100); const seen = []; for (let i = 0; i < 5; i++) { seen.push((await p.textContent('#o')).split(' ')[0]); await p.waitForTimeout(450); } say(new Set(seen).size === 1 && seen[0] === '100', 'PIC-01 one answer at a time', seen);
    const ease = await p.evaluate(() => ALL.find((t) => /easing/i.test(t.name) && !t.gen).id); await p.evaluate((i) => open(i, true), ease); await p.waitForTimeout(1500); say(/cubic-bezier/.test(await p.textContent('#o')), 'PIC-01 the next tool keeps its own answer', await p.textContent('#o'));
    /* the resizer */
    const pic = (type, clear) => p.evaluate(async ([type, clear]) => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const x = c.getContext('2d'), d = x.createImageData(1200, 900); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = i / 9000 + Math.random() * 60; d.data[i + 1] = i / 20000 + Math.random() * 60; d.data[i + 2] = Math.random() * 90; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); if (clear) x.clearRect(0, 0, 300, 300); return c.toDataURL(type, .9).split(',')[1]; }, [type, clear]);
    const run = async (tool, mime, buf, pct) => { await p.evaluate((t) => open(t, true), tool); await p.setInputFiles('#file', { name: 'x', mimeType: mime, buffer: Buffer.from(buf, 'base64') }); await p.waitForFunction(() => /1200/.test(document.getElementById('out').textContent)); if (pct) await p.fill('#pc', String(pct));
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#go')]); const b = require('fs').readFileSync(await d.path()); return { name: d.suggestedFilename(), size: b.length, b, text: await p.textContent('#out') }; };
    const jpg = await pic('image/jpeg'), size = Buffer.from(jpg, 'base64').length;
    const half = await run('img-resize', 'image/jpeg', jpg, 50); say(half.name === 'resized-600x450.jpg' && half.b[0] === 0xff && half.size < size, 'PIC-03 half a photo is a smaller JPEG', [half.name, half.size, size, half.text]);
    const post = await run('sz-youtube-thumbnail', 'image/jpeg', jpg); say(/\.jpg$/.test(post.name) && post.b[0] === 0xff, 'PIC-03 the sizes for posts too', post.name);
    const see = await run('img-resize', 'image/png', await pic('image/png', true), 50); const alpha = await p.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = 9; c.height = 9; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(4, 4, 1, 1).data[3]; }, see.b.toString('base64')); say(/\.png$/.test(see.name) && alpha === 0, 'PIC-03 a see-through PNG stays one', [see.name, alpha]);
    await p.evaluate(() => open('img-convert', true)); await p.setInputFiles('#file', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpg, 'base64') }); await p.waitForFunction(() => /1200/.test(document.getElementById('out').textContent)); await p.setInputFiles('#file', { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') }); await p.waitForFunction(() => /could not be read/.test(document.getElementById('out').textContent)); await p.click('#go'); await p.waitForTimeout(300);
    say(/Choose an image/.test(await p.textContent('#out')), 'PIC-04 an unreadable second picture does not save the first', await p.textContent('#out'));
    /* two fingers on the drawing board, and a quick stroke in the cleanup */
    const two = await p.evaluate(async () => { open(ALL.find((t) => IMPL[t.id] && /dwC/.test(IMPL[t.id].html || '')).id, true); const cv = document.getElementById('dwC'), b = cv.getBoundingClientRect(), f = (t, id, x, y) => cv.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: b.left + x * b.width, clientY: b.top + y * b.height, bubbles: true }));
      f('pointerdown', 1, .1, .5); f('pointermove', 1, .2, .5); f('pointerdown', 2, .9, .5); f('pointermove', 2, .9, .6); f('pointerup', 2, .9, .6); f('pointermove', 1, .3, .5); f('pointerup', 1, .3, .5);
      const x = cv.getContext('2d'), dark = (l, w) => { const d = x.getImageData(cv.width * l, 0, cv.width * w, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n; }; return [dark(.6, .4), dark(.25, .04)]; }); say(two[0] === 0 && two[1] > 0, 'PIC-13 a second finger draws nothing and the first goes on', two);
    await c.close();
  }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
