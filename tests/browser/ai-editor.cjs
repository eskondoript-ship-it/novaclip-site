/* THE AI EDITOR (trends.html#/ai-editor): the editor, full screen, with the AI panel already open
   (ai-director.js, switched on by ai=1 in the frame's address). You say what you want, it plans the edit in
   the editor's own tools, and nothing on the timeline changes until "Apply it"; "Undo" puts it back exactly.
   Four one-tap starters fill the box and send nothing. With an empty timeline it points at the editor's own
   Upload button and can press it for you.
   The model is a stand-in that answers with a fixed two-step plan.
   Controls: the plain Editor row does NOT open the panel by itself; "Plan the edit" is seen to reach the
   model once (so the starters sending nothing is a real observation); "Apply it" is seen to change the
   timeline (so "unchanged" before it means something).
   node tests/browser/ai-editor.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const path = require('path');
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
const SHOTS = process.env.SHOTS || '/tmp', CLIP = path.resolve(__dirname, 'clip.mp4');
const PLAN = { steps: [
  { tool: 'text and titles', at: 0.2, 'do': 'Put a title on the opening.', args: { text: 'HELLO', seconds: 2 } },
  { tool: 'colour: brightness, contrast, saturation, warmth', at: 0.6, 'do': 'Warm the colour up.', args: { contrast: 10, saturation: 15, warmth: 20 } }], note: '' };
const WORDS = { en: { title: 'AI Editor', chips: ['Make it punchy', 'Add a title and captions', 'Fix the colour', 'Cut the slow parts'], planned: /2 steps planned/, back: /Put back/ },
  id: { title: 'Editor AI', chips: ['Bikin lebih seru', 'Tambah judul dan teks', 'Perbaiki warna', 'Potong bagian lambat'], planned: /2 langkah/, back: /Dikembalikan/ } };
(async () => {
  const r = await rig(); let asked = 0; const base = globalThis.fetch;
  globalThis.fetch = async (u, i) => { if (String(u && u.url || u).includes('generativelanguage')) { asked++; return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(PLAN) }] }, finishReason: 'STOP' }] })); } return base(u, i); };
  const open = async (width, lang, where) => {
    const c = await r.newCtx({ viewport: { width, height: width === 360 ? 740 : 850 } }), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
    await seed(p, { nc_lang: lang, nc_trial_off: '1' }); await p.goto('https://novaclip.org/' + where);
    return { c, p, errs };
  };
  const frameOf = async (p, id) => { const h = await p.waitForSelector('#' + id, { timeout: 60000 }), f = await h.contentFrame();
    await f.waitForFunction(() => window.__ncStore && window.NC_DIRECTOR && window.NC_AI_EDIT, null, { timeout: 90000 }); return f; };
  const clips = (f) => f.evaluate(() => JSON.stringify(window.__ncStore.getState().clips));

  for (const [width, lang] of [[1280, 'en'], [360, 'id']]) {
    const { c, p, errs } = await open(width, lang, 'trends.html#/ai-editor'), tag = width + 'px (' + lang + '): ', W = WORDS[lang];
    try {
      const f = await frameOf(p, 'ncxAiEditor');
      const shell = await p.evaluate(() => ({ full: document.documentElement.classList.contains('nc-x-full'), src: document.querySelector('#ncxAiEditor').getAttribute('src'), who: (document.querySelector('.exitbar .who') || {}).textContent,
        box: (() => { const b = document.querySelector('#ncxAiEditor').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width), innerWidth]; })() }));
      say(shell.full && /embed=1/.test(shell.src) && /ai=1/.test(shell.src) && shell.box[0] === 0 && shell.box[1] === shell.box[2], tag + 'the AI Editor row opens the editor full screen', JSON.stringify(shell));
      say(shell.who === W.title, tag + 'the bar at the top names it', shell.who);
      /* nobody pressed anything: the panel is simply there */
      await f.waitForSelector('.ncdir', { timeout: 30000 }).catch(() => {});
      const head = await f.evaluate(() => { const d = document.querySelector('.ncdir'); if (!d) return null; const b = d.getBoundingClientRect(); return { title: (d.querySelector('h4 .ttl') || {}).textContent, l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: innerWidth, h: innerHeight }; });
      say(!!head && head.title === W.title, tag + 'the AI panel is already open, and is called ' + W.title, JSON.stringify(head));
      say(!!head && head.l >= 0 && head.r <= head.w && head.t >= 0 && head.b <= head.h, tag + 'the panel is inside the screen', JSON.stringify(head));
      /* an empty timeline: it points at the editor's own Upload button, and asks the model nothing */
      const up = await f.evaluate(() => { const i = document.querySelector('input[type=file][accept*="video"]'), b = i && [...i.parentNode.querySelectorAll('button')].find((x) => x.textContent.trim()); return b ? b.textContent.trim() : ''; });
      let empty = await f.evaluate(() => { const e = document.querySelector('.ncdir .empty'); return e && e.getClientRects().length ? e.textContent : ''; });
      say(!!up && empty.indexOf(up) >= 0, tag + 'with nothing on the timeline it says to add a video and names the editor\'s "' + up + '" button', empty);
      await f.fill('.ncdir .ask', 'make it better'); await f.click('.ncdir .plan'); await p.waitForTimeout(600);
      say(asked === 0 && (await f.evaluate(() => document.querySelector('.ncdir .note').textContent)).indexOf(up) >= 0, tag + 'Plan the edit with an empty timeline asks the model nothing and says the same', asked + ' ' + await f.evaluate(() => document.querySelector('.ncdir .note').textContent));
      if (width === 360) { await p.screenshot({ path: SHOTS + '/ai-editor-empty-360-' + lang + '.png' }); }
      /* its own button presses the editor's Upload for you, and the video lands on the timeline */
      const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 15000 }), f.click('.ncdir .empty .pick')]);
      await chooser.setFiles(CLIP);
      await f.waitForFunction(() => window.__ncStore.getState().clips.length === 1, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(500);
      empty = await f.evaluate(() => { const e = document.querySelector('.ncdir .empty'); return e && e.getClientRects().length ? e.textContent : ''; });
      say(JSON.parse(await clips(f)).length === 1 && empty === '', tag + 'the panel\'s own button opens the editor\'s file picker, and the video goes on the timeline', (await clips(f)).slice(0, 200) + ' | ' + empty);
      /* the four starters fill the box and send nothing */
      /* The editor checks every video it is given and shows what it found in a sheet of its own (moderate.js).
         On a phone that sheet lies over the bottom of this panel until it is closed, as it does after any
         upload, so it is closed the way a person would: with its x. */
      for (let i = 0, gone = 0; i < 40 && gone < 4; i++) { const x = await f.$('.ncmod .ncmod-x'); if (x) { gone = 0; await x.click().catch(() => {}); } else gone++; await p.waitForTimeout(700); }
      const chips = await f.evaluate(() => [...document.querySelectorAll('.ncdir .chips button')].map((b) => ({ t: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) })));
      say(chips.map((x) => x.t).join('|') === W.chips.join('|'), tag + 'four one-tap starters, in the right language', JSON.stringify(chips));
      const sentBefore = c.log.length, fills = [];
      for (let i = 0; i < 4; i++) { await f.locator('.ncdir .chips button').nth(i).click(); await p.waitForTimeout(150); fills.push(await f.inputValue('.ncdir .ask')); }
      await p.waitForTimeout(600);
      say(fills.every((x) => x.length > 20) && new Set(fills).size === 4, tag + 'each one writes its own request into the box', JSON.stringify(fills));
      say(asked === 0 && c.log.length === sentBefore && !(await f.evaluate(() => document.querySelectorAll('.ncdir li').length)), tag + 'and sends nothing by itself', asked + ' ' + JSON.stringify(c.log.slice(sentBefore).map((x) => x.u)));
      if (width === 360) {
        const fit = await f.evaluate(() => ({ ta: parseFloat(getComputedStyle(document.querySelector('.ncdir .ask')).fontSize), low: [...document.querySelectorAll('.ncdir button:not(.x)')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim().slice(0, 16) + ' ' + Math.round(b.getBoundingClientRect().height)),
          wide: [...document.querySelectorAll('.ncdir *')].filter((e) => e.getClientRects().length && (e.getBoundingClientRect().right > innerWidth + 0.5 || e.getBoundingClientRect().left < -0.5)).length }));
        say(fit.ta >= 16 && !fit.low.length && fit.wide === 0, tag + 'on a phone the box is 16px, the buttons are 44px tall and nothing runs off the side', JSON.stringify(fit));
        await p.screenshot({ path: SHOTS + '/ai-editor-360-' + lang + '.png' });
      }
      /* plan: the steps are listed and the timeline has not moved */
      const before = await clips(f);
      await f.locator('.ncdir .chips button').nth(2).click(); await f.click('.ncdir .plan');
      await f.waitForFunction(() => document.querySelectorAll('.ncdir li').length === 2, null, { timeout: 30000 }).catch(() => {});
      const planned = await f.evaluate(() => ({ li: [...document.querySelectorAll('.ncdir li')].map((l) => l.textContent), note: document.querySelector('.ncdir .note').textContent }));
      say(asked === 1, tag + '"Plan the edit" asks the model once (the control for the starters)', String(asked));
      say(planned.li.length === 2 && /Put a title/.test(planned.li[0]) && /Warm the colour/.test(planned.li[1]) && W.planned.test(planned.note), tag + 'the plan is listed, step by step', JSON.stringify(planned));
      say(await clips(f) === before, tag + 'and nothing on the timeline has changed yet');
      /* the panel is short in the editor's wide layout and scrolls inside itself: the button that carries the plan out must not be left under the fold */
      const seen = await f.evaluate(() => { const d = document.querySelector('.ncdir').getBoundingClientRect(), b = document.querySelector('.ncdir .do').getBoundingClientRect(); return { ok: b.height > 0 && b.top >= d.top - 0.5 && b.bottom <= d.bottom + 0.5 && b.bottom <= innerHeight, d: [Math.round(d.top), Math.round(d.bottom)], b: [Math.round(b.top), Math.round(b.bottom)] }; });
      say(seen.ok, tag + '"Apply it" is on screen once there is a plan, not under the fold of the panel', JSON.stringify(seen));
      if (width === 1280) await p.screenshot({ path: SHOTS + '/ai-editor-plan-1280.png' });
      /* apply: now it changes */
      await f.click('.ncdir .do'); await p.waitForTimeout(700);
      const after = JSON.parse(await clips(f)), was = JSON.parse(before);
      const title = after.find((x) => x.kind === 'text'), vid = after.find((x) => x.id === was[0].id);
      say(after.length === 2 && !!title && title.text && title.text.content === 'HELLO' && vid.color.contrast === 0.1 && was[0].color.contrast === 0, tag + '"Apply it" carries the plan out with the editor\'s own tools: a title clip and a grade', JSON.stringify(after.map((x) => [x.kind, x.start, x.color && x.color.contrast])));
      /* undo: exactly as it was */
      await f.click('.ncdir .undo'); await p.waitForTimeout(500);
      say(await clips(f) === before, tag + '"Undo" puts the timeline back exactly', (await clips(f)).slice(0, 200));
      say(W.back.test(await f.evaluate(() => document.querySelector('.ncdir .note').textContent)), tag + 'and says so', await f.evaluate(() => document.querySelector('.ncdir .note').textContent));
      asked = 0;
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }

  /* the control: the plain Editor row does not open the panel, and the starters are in it once it is opened */
  {
    const { c, p, errs } = await open(1280, 'en', 'trends.html#/editor'), tag = 'the plain Editor: ';
    try {
      const f = await frameOf(p, 'ncxEditor'); await p.waitForTimeout(4000);
      say(await f.evaluate(() => document.querySelectorAll('.ncdir').length) === 0, tag + 'does not open the AI panel by itself');
      await f.evaluate(() => window.NC_DIRECTOR.open()); await p.waitForTimeout(300);
      const d = await f.evaluate(() => ({ title: (document.querySelector('.ncdir h4 .ttl') || {}).textContent, chips: document.querySelectorAll('.ncdir .chips button').length }));
      say(d.title === 'Director' && d.chips === 4, tag + 'still calls its panel Director, with the same four starters', JSON.stringify(d));
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }
  /* "Open on its own page" goes to editor.html?ai=1, and the panel is open there too */
  {
    const { c, p, errs } = await open(1280, 'en', 'editor.html?ai=1'), tag = 'on its own page: ';
    try {
      await p.waitForFunction(() => window.__ncStore && window.NC_DIRECTOR, null, { timeout: 90000 });
      await p.waitForSelector('.ncdir', { timeout: 30000 }).catch(() => {});
      say(await p.evaluate(() => (document.querySelector('.ncdir h4 .ttl') || {}).textContent) === 'AI Editor', tag + 'editor.html?ai=1 opens the AI panel as well');
    } catch (e) { say(false, tag + 'the run got to the end', String(e && e.message || e).slice(0, 300)); }
    say(!errs.length, tag + 'no page errors', errs.join(' | ')); await c.close();
  }
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
