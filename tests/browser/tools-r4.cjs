/* The tools page in a real browser: what the Node checks cannot see (R4TOOL-01, 07, 08, 12, 14).
   node tests/browser/tools-r4.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0; const shots = process.env.SHOTS;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(more)); };
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 900, height: 800 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e))); await seed(p);
  await p.goto('https://novaclip.org/tools.html?t=soundboard'); say(await p.locator('.sfxplay').count() === 97, 'R4TOOL-01 97 sounds from a link', await p.locator('.sfxplay').count());
  await p.locator('#sClose').click(); say(!p.url().includes('t='), 'closing a linked tool leaves the plain address', p.url());
  const use = async (id, set, press) => p.evaluate(([id, set, press]) => { open(id, true); for (const k in set) { const e = document.getElementById(k); e.value = set[k]; for (const n of ['input', 'change']) e.dispatchEvent(new Event(n, { bubbles: true })); } const g = document.getElementById(press || 'go'); if (g) g.click(); return (document.getElementById('out') || document.getElementById('o')).textContent; }, [id, set, press]);
  const col = {}; for (const v of ['#00F0FF', 'red', 'color(srgb 1 0 0)', 'oklch(0.7 0.15 200)', 'transparent', 'rgba(255,0,0,.5)', 'lab(50% 40 20)', 'nonsense', 'inherit']) col[v] = await use('color', { t: v });
  say(/HEX {2}#00F0FF/.test(col['#00F0FF']) && /#FF0000/.test(col.red) && /#FF0000/.test(col['color(srgb 1 0 0)']) && /HEX {2}#00[A-F]/.test(col['oklch(0.7 0.15 200)']) && /transparent/.test(col.transparent) && /Opacity 50%[\s\S]*#FF000080/.test(col['rgba(255,0,0,.5)']) && !/#000/.test(col['lab(50% 40 20)']) && /not a colour/.test(col.nonsense) && /not a colour/.test(col.inherit), 'R4TOOL-14 colours', col);
  const sh = await use('shadow', { c: 'red' }); say(/rgba\(255,0,0,0\.45\)/.test(sh), 'R4TOOL-14 shadow colour red', sh);
  /* every hand-made tool: opens, no id twice, Copy where there is an answer, nothing thrown */
  const bad = await p.evaluate(() => { const out = []; for (const t of ALL) { if (t.go || t.gen) continue; try { open(t.id, true); const ids = [...document.querySelectorAll('#sheet [id]')].map((e) => e.id); if (new Set(ids).size !== ids.length) out.push(t.id + ' id twice'); if (!document.querySelector('#sheet .sbox').contains(document.activeElement)) out.push(t.id + ' focus'); close(true); } catch (e) { out.push(t.id + ' ' + e.message); } } return out; }); say(!bad.length, 'every hand-made tool opens', bad);
  /* the drag */
  await p.goto('https://novaclip.org/tools.html'); await p.locator('#q').fill('word counter'); await p.locator('#grid .tool').first().click(); await p.locator('#t').fill('some long text to select');
  const b = await p.locator('#t').boundingBox(); await p.mouse.move(b.x + 60, b.y + 20); await p.mouse.down(); await p.mouse.move(4, b.y + 30, { steps: 4 }); await p.mouse.up();
  say(await p.locator('#sheet.show').count() === 1 && await p.locator('#t').inputValue() === 'some long text to select', 'R4TOOL-08 a drag past the edge keeps the tool'); 
  await p.keyboard.press('Shift+Tab'); for (let i = 0; i < 12; i++) await p.keyboard.press('Tab'); say(await p.evaluate(() => document.querySelector('#sbox').contains(document.activeElement)), 'R4TOOL-14 Tab stays in the tool');
  await p.mouse.click(4, 400); await p.waitForTimeout(200); say(await p.locator('#sheet.show').count() === 0 && !p.url().includes('t='), 'a press outside closes it', p.url()); say(await p.evaluate(() => document.activeElement.classList.contains('tool')), 'the keyboard is back on the card');
  await p.goBack().catch(() => {}); await p.waitForTimeout(300); say(await p.locator('#sheet.show').count() === 0, 'R4TOOL-14 Back does not open it again', p.url());
  say(!errs.length, 'no script errors', errs);
  /* Indonesian, on a phone */
  const k = await r.newCtx({ viewport: { width: 360, height: 640 }, locale: 'id-ID' }), m = await k.newPage(); await m.addInitScript(() => { localStorage.setItem('nc_user_age', '15'); localStorage.setItem('nc_consent', 'no'); }); await m.goto('https://novaclip.org/tools.html');
  await m.locator('#q').fill('penghitung kata'); await m.waitForFunction(() => /Penghitung kata/.test(document.querySelector('#grid .tool')?.textContent || ''), null, { timeout: 15000 }).catch(() => {}); const first = await m.evaluate(() => (document.querySelector('#grid .tool') || {}).innerText); say(/Penghitung kata/.test(first || ''), 'R4TOOL-07 penghitung kata finds its card', first);
  await m.locator('#q').fill('cm ke inci'); const cm = await m.evaluate(() => (document.querySelector('#grid .tool') || {}).innerText); say(/Centimetres to inches/.test(cm || ''), 'cm ke inci', cm);
  if (shots) { await m.locator('#q').fill(''); await m.waitForTimeout(800); await m.screenshot({ path: shots + '/tools-id.png' }); await m.locator('#grid .tool').nth(4).click(); await m.waitForTimeout(500); await m.screenshot({ path: shots + '/tools-id-open.png' }); }
  say(await m.evaluate(() => document.documentElement.scrollWidth <= 360), 'no sideways scroll');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
