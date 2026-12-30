/* The editor in a real browser: what the store tests (tests/editor-core.test.mjs) cannot see.
   node tests/browser/editor-lane.cjs [part ...]   parts: small, load, touch, panels, sound, play */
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
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
