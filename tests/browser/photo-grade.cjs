/* Colour, memes and the camera in the editor (R4PHO-33 to 36).   node tests/browser/photo-grade.cjs */
const { open } = require('./edit-rig.cjs'); let fails = 0;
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
  await close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
