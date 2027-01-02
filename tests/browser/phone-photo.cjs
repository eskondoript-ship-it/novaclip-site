/* The photo editor on a 360 x 640 phone, in Indonesian, with a photo open (PH-15, PH-23):
   the photo has the width, the tools and the groups are rows that move sideways, and a
   group opens its own settings in a panel with the photo still in sight above it.
   node tests/browser/phone-photo.cjs        SHOT=dir/ keeps pictures */
const fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { photo, run } = require('./photo-rig.cjs');

/* a picture file to give to the page's own file input: w x h, blue with a sand box in it */
function png(w, h) {
  const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4), c = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const box = x > w * .2 && x < w * .6 && y > h * .2 && y < h * .7, o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = box ? 224 : 74; raw[o + 1] = box ? 192 : 120; raw[o + 2] = box ? 144 : 160; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-photo-')), file = path.join(dir, 'wide.png');
fs.writeFileSync(file, png(800, 600));
const VP = (process.env.VP || '360x640').split('x').map(Number);   /* VP=320x568 for a smaller phone */
const PHONE = { viewport: { width: VP[0], height: VP[1] }, isMobile: true, hasTouch: true };

/* In the page: is each of these in the screen, on top, and big enough once it has been scrolled to?
   `within` is the box it must also be inside (the open panel). */
const reach = (p, sel, within) => p.evaluate(([sel, within]) => {
  const bad = [], W = innerWidth, H = innerHeight, lim = within ? document.querySelector(within).getBoundingClientRect() : null; let n = 0;
  for (const e of document.querySelectorAll(sel)) {
    if (!e.offsetParent && getComputedStyle(e).position !== 'sticky') continue;
    if (!e.getBoundingClientRect().width) continue;
    n++; e.scrollIntoView({ block: 'center', inline: 'center' });
    const b = e.getBoundingClientRect(), name = (e.id || e.dataset.tool || e.dataset.pg || e.title || e.textContent.trim() || e.tagName).slice(0, 24);
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2, top = document.elementFromPoint(cx, cy);
    const isBtn = e.matches('button,.filebtn,.swatches i');
    if (b.left < -1 || b.right > W + 1 || b.top < -1 || b.bottom > H + 1) bad.push(name + ' is off the screen ' + [b.left, b.top, b.right, b.bottom].map(Math.round));
    else if (lim && (b.top < lim.top - 1 || b.bottom > lim.bottom + 1)) bad.push(name + ' is outside the panel');
    else if (!top || !(top === e || e.contains(top) || top.contains(e) && top.matches('label'))) bad.push(name + ' is under ' + (top ? top.tagName + '#' + top.id + '.' + top.className : 'nothing'));
    else if (isBtn && (b.width < 43.5 || b.height < 43.5)) bad.push(name + ' is ' + Math.round(b.width) + ' x ' + Math.round(b.height));
  }
  return { n, bad };
}, [sel, within || '']);
const box = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel), b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, shown: !!b.width && getComputedStyle(e).display !== 'none' }; }, sel);

run({
  phone: async (r, say) => {
    const f = await photo(r, PHONE, { nc_lang: 'id', nc_trial_off: '1', nc_theme: 'light' });
    await f.p.evaluate(() => sessionStorage.setItem('nc_ask_seen', '1')); await f.go();   /* the card that asks what to do today is not this test's */
    const none = await f.p.evaluate(() => ['#rail', '#pgroups', '#dock'].filter((s) => document.querySelector(s).getBoundingClientRect().height > 0));
    say(!none.length, 'with nothing open there are no rows of tools for nothing', none);
    await f.p.setInputFiles('#file', file);
    await f.p.waitForFunction(() => NC_PHOTO.ready() && NC_PHOTO.doc().w === 800, null, { timeout: 30000 }); await f.p.waitForTimeout(900);
    if (process.env.SHOT) await f.p.screenshot({ path: process.env.SHOT + 'phone-photo-closed.png' });

    const w0 = await box(f.p, '#wrap'), st = await box(f.p, '#stage');
    say(w0.w >= 300 && st.w === VP[0], 'PH-15 the photo is at least 300 pixels wide and its room is the whole width', [Math.round(w0.w), Math.round(w0.h), st.w]);
    const rows = await f.p.evaluate(() => ['.bar', '#rail', '#pgroups'].map((s) => { const e = document.querySelector(s), b = e.getBoundingClientRect(); return [s, Math.round(b.height), e.scrollWidth > e.clientWidth, document.documentElement.scrollWidth]; }));
    say(rows.every((x) => x[1] <= 56 && x[3] <= VP[0]), 'PH-15 the buttons, the tools and the groups are one row each and the page is not wider than the screen', rows);
    const tools = await reach(f.p, '#rail button'), groups = await reach(f.p, '#pgroups button'), bar = await reach(f.p, '.bar button,.bar .filebtn,.bar select');
    say(tools.n >= 12 && !tools.bad.length, 'PH-23 every tool is 44 pixels and can be reached by moving the row sideways (' + tools.n + ')', tools.bad);
    say(groups.n === 9 && !groups.bad.length, 'PH-23 every group is 44 pixels and can be reached by moving the row sideways (' + groups.n + ')', groups.bad);
    say(bar.n >= 7 && !bar.bad.length, 'the buttons above the photo can be reached the same way (' + bar.n + ')', bar.bad);
    const help = await f.p.evaluate(() => { const h = document.getElementById('nchq-btn'); if (!h) return null; const b = h.getBoundingClientRect(); return ['.bar', '#stage', '#rail', '#pgroups'].filter((s) => { const q = document.querySelector(s).getBoundingClientRect(); return b.left < q.right && b.right > q.left && b.top < q.bottom && b.bottom > q.top; }); });
    say(help && !help.length, 'the Help button is not on top of the photo or the rows', help);

    const ids = await f.p.evaluate(() => [...document.querySelectorAll('#pgroups [aria-controls]')].map((b) => b.dataset.pg));
    for (const g of ids) {
      await f.p.evaluate((g) => { const b = document.querySelector('#pgroups [data-pg="' + g + '"]'); b.scrollIntoView({ inline: 'center' }); b.click(); }, g); await f.p.waitForTimeout(350);
      const d = await box(f.p, '#dock'), w = await box(f.p, '#wrap'), bad = [];
      if (!d.shown || d.b > VP[1] + 1 || d.h < 100) bad.push('no panel ' + JSON.stringify(d));
      const shut = await reach(f.p, '#pclose'); if (shut.n !== 1 || shut.bad.length) bad.push('close: ' + shut.bad);
      if (!(w.w >= 100 && w.h >= 100 && w.l >= 0 && w.r <= VP[0] && w.b <= d.t + 1 && w.t >= 52)) bad.push('the photo is not whole above the panel ' + JSON.stringify(w));
      const sects = await f.p.evaluate(() => [...document.querySelectorAll('#dock .sect')].filter((s) => s.offsetParent).length); if (!sects) bad.push('the panel is empty');
      const inside = await reach(f.p, '#dock button,#dock input,#dock select,#dock textarea,#dock .swatches i,#dock .layer', '#dock'); if (!inside.n || inside.bad.length) bad.push(...inside.bad);
      const wide = await f.p.evaluate(() => { const e = document.getElementById('dock'); return e.scrollWidth - e.clientWidth; }); if (wide > 0) bad.push('the panel is ' + wide + ' too wide');
      say(!bad.length, 'PH-23 ' + g + ': a panel with ' + sects + ' part(s) and ' + inside.n + ' controls, all in reach; the photo is ' + Math.round(w.w) + ' x ' + Math.round(w.h) + ' above it', bad);
      if (process.env.SHOT) await f.p.screenshot({ path: process.env.SHOT + 'phone-photo-' + g + '.png' });
    }
    await f.p.click('#pclose'); await f.p.waitForTimeout(350);
    const w1 = await box(f.p, '#wrap'), d1 = await box(f.p, '#dock');
    say(!d1.shown && Math.abs(w1.w - w0.w) < 2, 'the close button puts the panel away and the photo is large again', [d1.shown, Math.round(w1.w)]);

    /* and the photo above an open panel still takes a finger */
    await f.p.click('#pgroups [data-pg="draw"]'); await f.p.waitForTimeout(350);
    const was = await f.px(700, 100); await f.drag([[650, 100], [700, 100], [760, 100]]); const now = await f.px(700, 100);
    const tl = await f.p.evaluate(() => NC_PHOTO.tool ? NC_PHOTO.tool() : document.querySelector('#rail .on').dataset.tool);
    say(tl === 'brush' && String(was) !== String(now), 'Draw takes the brush, and a stroke on the photo above the open panel paints it', [tl, was, now]);
    await f.undo(); await f.p.click('#pclose'); await f.p.waitForTimeout(200);

    /* the words */
    const dict = fs.readFileSync((process.env.SITE || path.resolve(__dirname, '../..')) + '/i18n-id.js', 'utf8');
    if (!/\n "Raise":/.test(dict)) console.log('skip the words: "Raise" is not in i18n-id.js yet');
    else { await f.p.click('#pgroups [data-pg="layers"]'); await f.p.waitForTimeout(1200); const en = await f.p.evaluate(() => [...document.querySelectorAll('#pgroups button,#dock h3,#dock button,#dock .layer b,#dock label')].map((e) => e.textContent.trim()).filter((t) => /^(Layers|Background|Raise|Lower|Merge down|Flatten|Filters|Draw|Image|Blend mode|Mask)$/.test(t))); say(!en.length, 'PH-15 Layers, Background, Raise and Lower are in Indonesian', en); await f.p.click('#pclose'); }

    /* light theme: the letters of Sticker and Export against every colour of their own button */
    const con = await f.p.evaluate(() => { const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
      const rgba = (s) => (s.match(/rgba?\([^)]+\)/g) || []).map((m) => m.match(/[\d.]+/g).map(Number));
      const k = document.createElement('canvas').getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, 1, 1); k.fillStyle = getComputedStyle(document.querySelector('.bar')).backgroundColor; k.fillRect(0, 0, 1, 1); const under = [...k.getImageData(0, 0, 1, 1).data].slice(0, 3);
      return ['nckit-photo-btn', 'save'].map((id) => { const e = document.getElementById(id); if (!e) return [id, 0]; const c = getComputedStyle(e), ink = rgba(c.color)[0], back = rgba(c.backgroundImage).concat(rgba(c.backgroundColor));
        return [id, Math.min(...back.map((b) => { const a = b.length > 3 ? b[3] : 1, mix = [0, 1, 2].map((i) => b[i] * a + under[i] * (1 - a)), l1 = lum(ink), l2 = lum(mix); return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); })).toFixed(2)]; }); });
    say(con.every((x) => x[1] >= 4.5), 'PH-15 light theme: Sticker and Export are 4.5 to 1 or better against their buttons (' + con.map((x) => x[1]).join(', ') + ')', con);
    /* last: it opens the sticker window over everything */
    const kit = await f.p.evaluate(() => { const s = document.getElementById('nckit-photo-btn'); if (!s) return 'no sticker button'; let n = 0; s.addEventListener('click', () => n++); document.querySelector('#pgroups [data-pg="stickers"]').click(); return n; });
    say(kit === 1, 'Stickers in the row presses the sticker button', kit);
    if (process.env.SHOT) { await f.p.waitForTimeout(700); await f.p.screenshot({ path: process.env.SHOT + 'phone-photo-stickers.png' }); }
    say(!f.errs.length, 'and the page threw nothing', f.errs);
    await f.c.close(); fs.rmSync(dir, { recursive: true, force: true });
  },
});
