/* TEXT TO SPEECH IN THE EDITOR (editor-voice.js): type words, pick a voice, and the voice goes on the timeline.
   The real editor against the real AI worker code. Only the speech model itself is stood in for: it answers with
   1.5 seconds of a 440 Hz tone as raw 16-bit sound, which is the shape the real one sends, so the WAV the page is
   handed is made by ai-worker.js and nothing here.

   WHAT THE OLD TOOL DID, seen with this test before editor-voice.js existed (1280, 360 and 360 in Indonesian,
   the same each time, in English even for the Indonesian reader):
     FAIL (1280) the AI panel has a tool called Text to Speech   the tool there was "Read It Aloud"
     FAIL (1280) pressing it opens the voice box   it said: "Spoken through your browser voice. It is not added
          to the timeline. | Ready"   sound clips on the timeline: 0
     FAIL (1280) the Audio panel has a Text to speech button   Record Voiceover
     ok   (1280) (and the speech model was never asked)
   That was with a text clip picked. With none it only said "Select a text clip with something written in it."
   Nothing was ever added to the timeline and the speech model was never asked.

   THREE MORE THINGS THIS TEST CAUGHT WHILE THE NEW BOX WAS BEING BUILT, each seen failing first:
     - with the box open and the new clip picked, Delete removed the clip and Space played the video behind it
       ({"clips":3,"playing":false} became {"clips":2,"playing":true}): the box now keeps the keys to itself;
     - in Indonesian on a 360 by 740 phone the two buttons at the bottom were cut off by 25px;
     - with a picture picked, the box opened with "Your Text Here" in it (every clip carries those words):
       only a text clip's words are handed over now.

   Controls: the tone is measured after it comes back out of the timeline (length, loudness, pitch), so "it is
   playable sound" cannot pass on a silent or empty file; after every refusal the next press works, so a refusal
   is known to be for the reason given.
   node tests/browser/voice.cjs            SHOTS=/some/folder to keep the screenshots */
const { open } = require('./edit-rig.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more === undefined ? '' : typeof more === 'string' ? more : JSON.stringify(more)); };
const SHOTS = process.env.SHOTS || '/tmp', SEC = 1.5, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const tone = () => { const n = 24000 * SEC, b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / 24000) * 12000), i * 2); return b.toString('base64'); };
/* the speech model: what it was asked, and how it answers next */
const model = { asked: [], next: 'ok', slow: 0 };
const standIn = () => { const inner = globalThis.fetch; globalThis.fetch = async (u, i) => { const s = String(u && u.url || u);
  if (!s.includes('generativelanguage') || !i || !/"AUDIO"/.test(String(i.body))) return inner(u, i);
  const b = JSON.parse(i.body); model.asked.push({ text: b.contents[0].parts[0].text, voice: b.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName });
  if (model.slow) await wait(model.slow);
  if (model.next === '500') { model.next = 'ok'; return new Response(JSON.stringify({ error: { message: 'The model is overloaded. Please try again later.' } }), { status: 500 }); }
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: tone() } }] } }] })); }; };

const W = { en: { h: 'Text to speech', go: 'Make the voice', busy: /Making it/, add: 'Add to timeline', save: 'Save the file', added: /Added at 0:03/, open: 'Text to speech', note: /Only the words you type leave this device/, close: 'Close',
                  fail: /could not be made/i, off: /No connection/, limit: /limit/i, long: /too long/i, lock: /switched off for your account/, tool: 'Text to Speech' },
            id: { h: 'Teks ke suara', go: 'Buat suaranya', busy: /Sedang dibuat/, add: 'Taruh di timeline', save: 'Simpan filenya', added: /Ditambahkan di 0:03/, open: 'Teks ke suara', note: /Hanya kata-kata yang kamu ketik/, close: 'Tutup',
                  fail: /tidak bisa dibuat/i, off: /Tidak ada koneksi/, limit: /batas/i, long: /terlalu panjang/i, lock: /dimatikan untuk akunmu/, tool: 'Teks ke Suara' } };

async function run(width, lang) {
  const tag = '(' + width + (lang === 'id' ? ' id' : '') + ') ', w = W[lang], phone = width < 600;
  const t = await open({ ctx: { viewport: { width, height: phone ? 740 : 850 } }, seed: { nc_lang: lang } }), p = t.p; standIn();
  model.asked.length = 0; model.next = 'ok'; model.slow = 0;
  const tts = () => t.c.log.filter((x) => /\/tts$/.test(x.u));
  await p.evaluate(() => { addPic('pic1', 0, 8);
    window.sounds = () => S().clips.filter((c) => c.kind === 'audio').map((c) => ({ id: c.id, start: c.start, dur: c.duration, track: c.trackId, asset: c.assetId }));
    /* what is really in a sound file: how long, how loud, and how many times a second it swings */
    window.listen = async (url) => { const b = await (await fetch(url)).arrayBuffer(), a = await new AudioContext().decodeAudioData(b.slice(0)), d = a.getChannelData(0); let q = 0, x = 0;
      for (let i = 0; i < d.length; i++) { q += d[i] * d[i]; if (i && (d[i - 1] < 0) !== (d[i] < 0)) x++; } return { bytes: b.byteLength, dur: a.duration, rms: Math.sqrt(q / d.length), hz: x / 2 / a.duration }; }; });
  const box = p.getByRole('dialog', { name: w.h }), text = box.locator('textarea'), status = box.locator('[aria-live]'), go = box.getByRole('button', { name: w.go });
  const isOpen = async () => (await box.count()) > 0 && await box.isVisible();
  const make = async (words, voice) => { if (words !== null) await text.fill(words); if (voice) await box.locator('select').selectOption(voice); await go.click(); };
  const made = () => box.getByRole('button', { name: w.add }).waitFor({ state: 'visible', timeout: 30000 }).then(() => true, () => false);

  /* ---- the tool in the AI panel ---- */
  await p.evaluate(() => { const tx = S().tracks.find((x) => x.kind === 'text').id; S().addTextClip(tx, 0, 'Hello from the test'); S().setPlayhead(3); S().setActivePanel('ai'); });
  await p.waitForTimeout(600);
  const tool = p.locator('button', { hasText: /Text to Speech|Teks ke Suara|Read It Aloud/ }).first();
  const toolName = (await tool.count()) ? (await tool.locator('p').first().innerText()).trim() : '(none)';
  say(toolName === w.tool, tag + 'the AI panel has a tool called Text to Speech', 'the tool there was "' + toolName + '"');
  if (await tool.count()) { await tool.scrollIntoViewIfNeeded(); await tool.click(); await p.waitForTimeout(700); }
  if (!(await isOpen())) {
    say(false, tag + 'pressing it opens the voice box', 'it said: ' + JSON.stringify((await tool.count()) ? (await tool.locator('span').allInnerTexts()).join(' | ') : '') + '   sound clips on the timeline: ' + await p.evaluate(() => sounds().length));
    await p.evaluate(() => S().setActivePanel('audio')); await p.waitForTimeout(500);
    say(false, tag + 'the Audio panel has a Text to speech button', (await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Voiceover|speech/i.test(b.textContent)).map((b) => b.textContent.trim()))).join(' | '));
    say(model.asked.length === 0, tag + '(and the speech model was never asked)'); await t.close(); return;
  }
  say(true, tag + 'pressing it opens the voice box');
  say((await text.inputValue()) === 'Hello from the test', tag + 'with the picked text clip\'s words already in it', await text.inputValue());
  say(await text.evaluate((e) => e === document.activeElement), tag + 'and the typing box is ready to type in');
  say(/^19 \/ 2000/.test(await box.locator('.ncvo-count').innerText()), tag + 'the count shows how much is typed', await box.locator('.ncvo-count').innerText());
  say(w.note.test(await box.innerText()), tag + 'it says what leaves the device', (await box.innerText()).slice(0, 300));
  say(JSON.stringify(await box.locator('select option').evaluateAll((o) => o.map((x) => x.value))) === JSON.stringify(['Orus', 'Charon', 'Zephyr', 'Puck', 'Kore', 'Fenrir', 'Aoede', 'Leda']), tag + 'the eight voices the server takes are offered');
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  say(!(await isOpen()), tag + 'Escape closes it');
  say((await p.evaluate(() => sounds().length)) === 0 && model.asked.length === 0, tag + 'and nothing was sent or added just by opening it');
  await p.evaluate(() => S().selectClip(null)); await p.waitForTimeout(200); await tool.click(); await p.waitForTimeout(500);
  say(await isOpen() && (await text.inputValue()) === '', tag + 'with nothing picked the tool still opens, empty');
  say(await go.isDisabled(), tag + 'and there is nothing to make until something is typed');
  await box.getByRole('button', { name: w.close }).click(); await p.waitForTimeout(250);
  say(!(await isOpen()), tag + 'the X closes it');
  /* a picture is picked, not a text clip. Every clip carries the words "Your Text Here" inside it, and they are not what anybody typed */
  await p.evaluate(() => S().selectClip(S().clips.find((c) => c.assetId === 'pic1').id)); await p.waitForTimeout(200); await tool.click(); await p.waitForTimeout(500);
  say(await isOpen() && (await text.inputValue()) === '', tag + 'with a picture picked it opens empty too, not with the placeholder every clip carries', await text.inputValue().catch(() => '(not open)'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);

  /* ---- the button in the Audio panel ---- */
  if (phone) await p.evaluate(() => S().setActivePanel('audio')); else await p.locator('nav button', { hasText: /^Audio$/ }).first().click();
  await p.waitForTimeout(600);
  const opener = p.locator('button.ncvo-open');
  say((await opener.count()) === 1 && (await opener.innerText()).trim() === w.open, tag + 'the Audio panel has a Text to speech button', (await opener.count()) + ' ' + ((await opener.count()) ? await opener.first().innerText() : ''));
  const under = await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Record Voiceover/.test(x.textContent) || [x, ...x.querySelectorAll('[data-en]')].some((e) => /Record Voiceover/.test(e.getAttribute('data-en') || ''))), o = document.querySelector('button.ncvo-open'); if (!b || !o) return null; const r = b.getBoundingClientRect(), q = o.getBoundingClientRect(); return { gap: Math.round(q.top - r.bottom), left: Math.round(q.left - r.left), wide: Math.round(q.width - r.width), h: Math.round(q.height) }; });
  say(under && under.gap >= 0 && under.gap < 30 && Math.abs(under.left) <= 1 && Math.abs(under.wide) <= 1 && under.h >= 44, tag + 'directly under Record Voiceover, the same width, tall enough to tap', under);
  /* React draws the panel again: leave it and come back, twice */
  let elsewhere = 0;
  for (const x of ['media', 'audio', 'text', 'audio']) { await p.evaluate((x) => S().setActivePanel(x), x); await p.waitForTimeout(350); if (x !== 'audio') elsewhere += await opener.count(); }
  say((await opener.count()) === 1, tag + 'still there, once, after the panel is drawn again', String(await opener.count()));
  say(elsewhere === 0, tag + 'and it is not put into any other panel', String(elsewhere));
  await opener.scrollIntoViewIfNeeded(); await opener.click(); await p.waitForTimeout(400);
  say(await isOpen() && await text.evaluate((e) => e === document.activeElement), tag + 'it opens the same box');

  /* ---- the phone: it fits, and is big enough to tap ---- */
  await text.fill('Welcome back to my channel. Today we build a castle.');
  await p.waitForTimeout(200); await p.screenshot({ path: SHOTS + '/voice-' + width + '-' + lang + '-open.png' });
  const fit = await box.evaluate((d) => { const r = d.getBoundingClientRect(), s = (q) => [...d.querySelectorAll(q)].filter((e) => e.offsetParent !== null).map((e) => Math.round(e.getBoundingClientRect().height));
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), vw: innerWidth, vh: innerHeight, side: d.scrollWidth - d.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      taps: s('button,select'), font: [...d.querySelectorAll('textarea,select')].map((e) => parseFloat(getComputedStyle(e).fontSize)) }; });
  say(fit.left >= 0 && fit.right <= fit.vw && fit.top >= 0 && fit.bottom <= fit.vh && fit.side <= 0 && fit.page <= 0, tag + 'the box is inside the screen and nothing scrolls sideways', fit);
  say(fit.taps.length >= 3 && fit.taps.every((h) => h >= 44), tag + 'every button in it is at least 44px tall', fit.taps);
  say(fit.font.length === 2 && fit.font.every((f) => f >= 16), tag + 'the typing box and the voice list are 16px, so an iPhone does not zoom', fit.font);

  /* ---- making a voice ---- */
  const before = await p.evaluate(() => ({ sounds: sounds().length, assets: S().assets.length }));
  model.slow = 900; await make(null, 'Kore'); await p.waitForTimeout(250);
  const mid = await p.evaluate(() => { const b = document.querySelector('.ncvo-go'); b.click(); b.click(); document.querySelector('.ncvo-text').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); return { off: b.disabled, says: b.textContent.trim(), busy: b.getAttribute('aria-busy') }; });
  say(mid.off && w.busy.test(mid.says), tag + 'while it works the button is off and says so', mid);
  say(await made(), tag + 'the voice is made'); model.slow = 0;
  say(model.asked.length === 1 && tts().length === 1, tag + 'pressing again while it worked did not ask twice', model.asked.length + ' asked, ' + tts().length + ' sent');
  say(model.asked[0] && model.asked[0].voice === 'Kore' && model.asked[0].text === 'Welcome back to my channel. Today we build a castle.', tag + 'the model was asked for those words in that voice', model.asked[0]);
  const sent = tts()[0] ? JSON.parse(tts()[0].b) : {};
  say(Object.keys(sent).sort().join() === 'text,voice', tag + 'only the words and the voice name were sent', Object.keys(sent));
  const player = await box.locator('audio').evaluate((a) => new Promise((ok) => { const done = () => ok({ src: a.src.slice(0, 5), dur: a.duration, controls: a.controls }); if (a.readyState >= 1) done(); else { a.onloadedmetadata = done; setTimeout(done, 5000); } }));
  say(player.src === 'blob:' && player.controls && Math.abs(player.dur - SEC) < 0.05, tag + 'there is a player to listen to it first', player);
  const dl = await box.getByRole('link', { name: w.save }).evaluate((a) => ({ name: a.download, href: a.href.slice(0, 5), h: Math.round(a.getBoundingClientRect().height) }));
  say(/\.wav$/.test(dl.name) && dl.href === 'blob:' && dl.h >= 44, tag + 'and a link that saves the file', dl);
  say((await p.evaluate(() => sounds().length)) === before.sounds, tag + 'nothing is on the timeline until Add is pressed');
  if (phone) { await p.screenshot({ path: SHOTS + '/voice-' + width + '-' + lang + '-made.png' });
    const f2 = await box.evaluate((d) => { const r = d.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), bottom: Math.round(r.bottom), vh: innerHeight, side: d.scrollWidth - d.clientWidth, down: d.scrollHeight - d.clientHeight, taps: [...d.querySelectorAll('button,select,a')].filter((e) => e.offsetParent !== null).map((e) => Math.round(e.getBoundingClientRect().height)) }; });
    say(f2.left >= 0 && f2.right <= width && f2.bottom <= f2.vh && f2.side <= 0 && f2.taps.every((h) => h >= 44), tag + 'with the player showing it still fits the phone', f2);
    say(f2.down <= 0, tag + 'and all of it shows at once: the two buttons at the bottom are not cut off', f2); }

  /* ---- onto the timeline ---- */
  await box.getByRole('button', { name: w.add }).click(); await p.waitForTimeout(500);
  const one = await p.evaluate(() => { const s = sounds(), c = s[s.length - 1]; if (!c) return null; const a = S().assets.find((x) => x.id === c.asset), tk = S().tracks.find((x) => x.id === c.track);
    return { n: s.length, start: c.start, dur: c.dur, track: tk && tk.kind, locked: tk && tk.locked, name: a && a.name, kind: a && a.kind, adur: a && a.duration, url: a && a.url, picked: S().selectedClipId === c.id, id: c.id, tid: c.track }; });
  say(one && one.n === before.sounds + 1 && one.start === 3 && one.track === 'audio' && !one.locked, tag + 'Add to timeline puts a sound clip at the playhead, on a sound track', one);
  say(one && Math.abs(one.dur - SEC) < 0.05 && Math.abs(one.adur - SEC) < 0.05, tag + 'as long as the voice is (1.5 s), not the five seconds a file of unknown length gets', one && [one.dur, one.adur]);
  const heard = one && one.url ? await p.evaluate((u) => listen(u), one.url) : null;
  say(heard && Math.abs(heard.dur - SEC) < 0.05 && heard.rms > 0.2 && heard.rms < 0.32 && Math.abs(heard.hz - 440) < 6, tag + 'and what is on the timeline is the sound itself: 1.5 s of a 440 Hz tone, not silence', heard);
  say(w.added.test(await status.innerText()), tag + 'it says where it went', await status.innerText());
  /* the sound an export would be given, mixed by the export's own code: the voice is in it where the clip is, and nowhere else */
  const mix = await p.evaluate(async () => { const X = NC_EXPORT_OFFLINE._sound, b = X && await X.whole(6); if (!b) return null; const d = b.getChannelData(0), sr = b.sampleRate;
    const loud = (a, z) => { let q = 0; for (let i = Math.round(a * sr); i < Math.round(z * sr); i++) q += d[i] * d[i]; return +Math.sqrt(q / ((z - a) * sr)).toFixed(4); }; return { before: loud(0.5, 2.9), during: loud(3.1, 4.4), after: loud(4.7, 5.9) }; });
  say(mix && mix.before < 0.005 && mix.during > 0.15 && mix.after < 0.005, tag + 'an exported video would have the voice in it, from 3.0 to 4.5 s and silence either side', mix);
  say(one && one.kind === 'audio' && one.picked, tag + 'the new clip is the one picked, as with any clip just added', one);
  say(await box.getByRole('button', { name: w.add }).isDisabled().catch(() => true), tag + 'the same voice cannot be added twice by a second press');

  /* ---- the keyboard is the box's while it is open: the new clip is picked, and Delete must not reach it ---- */
  await box.getByRole('link', { name: w.save }).focus();
  const k0 = await p.evaluate(() => ({ clips: S().clips.length, playing: S().isPlaying, head: S().playhead }));
  for (const k of ['Delete', 'Backspace', 'Space', 'd', 'x', 'c', 'v', 'Home']) await p.keyboard.press(k);
  await text.focus(); await p.keyboard.press('End'); await p.keyboard.type(' sdx'); await p.keyboard.press('Backspace'); await p.waitForTimeout(200);
  const k1 = await p.evaluate(() => ({ clips: S().clips.length, playing: S().isPlaying, head: S().playhead }));
  say(JSON.stringify(k0) === JSON.stringify(k1) && await isOpen(), tag + 'Delete, Space and the editor\'s letter keys do nothing to the timeline behind the open box', [k0, k1]);
  say(/castle\. sd$/.test(await text.inputValue()), tag + 'and typing in the box still types', await text.inputValue());

  /* ---- a second one at the same place ---- */
  await make('And this is the second line.', 'Puck'); say(await made(), tag + 'a second voice is made');
  await box.getByRole('button', { name: w.add }).click(); await p.waitForTimeout(500);
  const two = await p.evaluate((first) => { const s = sounds(), a = s.find((c) => c.id === first), b = s[s.length - 1]; const over = a && b && a.track === b.track && a.start < b.start + b.dur && b.start < a.start + a.dur;
    return { n: s.length, start: b && b.start, over, same: a && b && a.track === b.track, kind: (S().tracks.find((x) => x.id === b.track) || {}).kind, tracks: S().tracks.filter((x) => x.kind === 'audio').length }; }, one && one.id);
  say(two.n === before.sounds + 2 && two.start === 3 && !two.over && two.kind === 'audio', tag + 'a second voice at the same playhead does not land on top of the first', two);
  /* every sound track locked: a new one is made rather than a locked one changed */
  await p.evaluate(() => S().tracks.filter((x) => x.kind === 'audio' && !x.locked).forEach((x) => S().toggleTrackLock(x.id)));
  await make('A third line.', 'Leda'); say(await made(), tag + 'a third voice is made');
  await box.getByRole('button', { name: w.add }).click(); await p.waitForTimeout(500);
  const three = await p.evaluate(() => { const s = sounds(), c = s[s.length - 1], tk = S().tracks.find((x) => x.id === c.track); return { n: s.length, locked: tk.locked, kind: tk.kind, tracks: S().tracks.filter((x) => x.kind === 'audio').length, past: S().past.length }; });
  say(three.n === before.sounds + 3 && !three.locked && three.kind === 'audio' && three.tracks === two.tracks + 1, tag + 'with every sound track locked it makes a new one and uses that', three);
  await p.evaluate(() => S().undo()); await p.waitForTimeout(300);
  const undone = await p.evaluate(() => ({ n: sounds().length, tracks: S().tracks.filter((x) => x.kind === 'audio').length }));
  say(undone.n === three.n - 1 && undone.tracks === three.tracks - 1, tag + 'and one Undo takes the clip and its new track away together', undone);
  await p.evaluate(() => S().tracks.filter((x) => x.kind === 'audio' && x.locked).forEach((x) => S().toggleTrackLock(x.id)));

  /* ---- when it does not work, it says so and adds nothing ---- */
  const calm = await p.evaluate(() => ({ sounds: sounds().length, assets: S().assets.length }));
  const refused = async (what, re, arm, disarm) => { const n = model.asked.length; await arm(); await make('This one will not work.', 'Orus');
    await p.waitForFunction((b) => { const g = document.querySelector('.ncvo-go'); return g && !g.disabled && g.getAttribute('aria-busy') !== 'true' && document.querySelector('.ncvo-say').textContent.trim().length > 0 && !b.test(document.querySelector('.ncvo-go').textContent); }, w.busy, { timeout: 30000 }).catch(() => {});
    const said = (await status.innerText()).trim(), now = await p.evaluate(() => ({ sounds: sounds().length, assets: S().assets.length, out: !!document.querySelector('.ncvo-out') && document.querySelector('.ncvo-out').offsetParent !== null }));
    say(re.test(said), tag + what + ': it says so in words', said);
    say(now.sounds === calm.sounds && now.assets === calm.assets && !now.out, tag + what + ': nothing is added and there is nothing to add', now);
    if (disarm) await disarm(); return model.asked.length - n; };
  await refused('the speech model fails', w.fail, async () => { model.next = '500'; });
  say(/overloaded/.test(await status.innerText()), tag + 'with the service\'s own words under it', await status.innerText());
  await make(null, null); say(await made(), tag + 'and the next press works (so the refusal was the failure, not the box)');
  const locked = await refused('a parent switched the AI off', w.lock, () => p.evaluate(() => localStorage.setItem('nc_rules', JSON.stringify({ dailyMinutes: 0, quietFrom: null, quietTo: null, locks: { ai: true } }))),
    () => p.evaluate(() => localStorage.setItem('nc_rules', JSON.stringify({ dailyMinutes: 0, quietFrom: null, quietTo: null, locks: {} }))));
  say(locked === 0, tag + 'and the words were not sent anywhere', String(locked));
  const dead = (r) => r.abort('internetdisconnected');
  await refused('no connection', w.off, () => t.c.route(/workers\.dev\/tts$/, dead), () => t.c.unroute(/workers\.dev\/tts$/, dead));
  const full = (r) => r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ error: 'This month\'s free AI allowance is used up.' }) });
  await refused('the limit is reached', w.limit, () => t.c.route(/workers\.dev\/tts$/, full), () => t.c.unroute(/workers\.dev\/tts$/, full));
  await make(null, null); say(await made(), tag + 'after all three the next press works');
  /* too long: the box will not take more than 2000, and words put in from a long text clip are cut and it says so */
  const n0 = model.asked.length;
  await text.fill('x'.repeat(2100));
  say((await text.inputValue()).length === 2000, tag + 'the typing box stops at 2000', String((await text.inputValue()).length));
  await text.evaluate((e) => { e.value = 'y'.repeat(2100); e.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(150);
  say(await go.isDisabled() && w.long.test(await status.innerText()) && model.asked.length === n0, tag + 'words that are too long are not sent, and it says why', await status.innerText());
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);
  say(await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('ncvo-open')), tag + 'closing puts the keyboard back on the button that opened it', await p.evaluate(() => document.activeElement && document.activeElement.className));
  await p.evaluate(() => NC_VOICE.open('z'.repeat(2500))); await p.waitForTimeout(300);
  say((await text.inputValue()).length === 2000 && w.long.test(await status.innerText()), tag + 'a text clip longer than 2000 is cut to fit, and it says so', (await text.inputValue()).length + ' ' + await status.innerText());
  /* Tab stays inside */
  await box.getByRole('button', { name: w.close }).focus(); await p.keyboard.press('Shift+Tab');
  const inside1 = await p.evaluate(() => !!document.activeElement.closest('[role=dialog]')); await p.keyboard.press('Tab');
  say(inside1 && await p.evaluate(() => !!document.activeElement.closest('[role=dialog]')), tag + 'Tab does not leave the box for the editor behind it');
  await p.evaluate(() => NC_VOICE.close()); await p.waitForTimeout(200);
  say(!(await isOpen()), tag + 'NC_VOICE.close() closes it');
  if (phone) { await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + '/voice-' + width + '-' + lang + '-timeline.png' }); }

  /* ---- it is still there after the page is loaded again ---- */
  if (!phone && lang === 'en') {
    const keep = await p.evaluate((id) => { const c = S().clips.find((x) => x.id === id); return c && c.assetId; }, one && one.id);
    await p.waitForTimeout(13000); await p.reload(); await p.waitForFunction(() => window.__ncStore && window.NC_VOICE && window.__ncStore.getState().clips.length > 0, null, { timeout: 40000 }).catch(() => {}); await p.waitForTimeout(2500);
    const back = await p.evaluate(async (id) => { const S = () => __ncStore.getState(), a = S().assets.find((x) => x.id === id), c = S().clips.find((x) => x.assetId === id); if (!a || !c) return { a: !!a, c: !!c };
      let bytes = 0; try { bytes = (await (await fetch(a.url)).arrayBuffer()).byteLength; } catch (e) {} return { a: true, c: true, start: c.start, dur: c.duration, bytes }; }, keep);
    say(back.a && back.c && back.start === 3 && Math.abs(back.dur - 1.5) < 0.05 && back.bytes === 44 + 24000 * 2 * SEC, tag + 'after a reload the voice is still on the timeline, with its sound', back);
  }
  /* the three refusals above were made on purpose, and the browser notes each failed request: those are not errors of the page */
  const errs = t.errs.filter((e) => !/^console: Failed to load resource: (the server responded with a status of (500|429)|net::ERR_INTERNET_DISCONNECTED)/.test(e));
  say(t.errs.length - errs.length === 3 && !errs.length, tag + 'no page errors (beyond the three failed requests this test caused)', t.errs.join(' | ').slice(0, 600));
  await t.close();
}
(async () => {
  const only = process.argv[2];
  for (const [width, lang] of [[1280, 'en'], [360, 'en'], [360, 'id']]) if (!only || only === width + lang) await run(width, lang);
  console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
