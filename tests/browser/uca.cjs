/* THE EXPERIMENTAL UNCERTAINTY CASCADE ANALYZER IN HYPE LAB, in a real browser at 360px, in English and in
   Indonesian.   node tests/browser/uca.cjs   (needs ffmpeg)
   The AI is a stand-in that answers with a fixed table, so nothing live is asked. What is checked: nothing is
   sent before the button; what is sent is the words and nothing else; the numbers on screen are the ones
   uca-core.js works out; a table that fails the checks shows no numbers at all; no retention figure appears. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
let bad = 0; const say = (ok, what, extra) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + what + (ok || extra === undefined ? '' : '  ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500))); };
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'uca-'));
const TABLE = { segments: [{ n: 0, redundancy: 0 }, { n: 1, redundancy: 0.1 }, { n: 2, redundancy: 0.8 }],
  questions: [
    { id: 'q1', text: 'Is the cheap phone worth it? <img src=x onerror=window.__pwned=1>', kind: 'promise', introducedSegment: 0, relevance: 1, confusion: 0.1, threat: 0, confidence: 0.9, evidence: 'cheapest phone in the shop' },
    { id: 'q2', text: 'What is wrong with the camera?', kind: 'question', introducedSegment: 1, relevance: 0.7, confusion: 0.7, threat: 0.1, confidence: 0.8, evidence: 'First problem: the camera' }],
  events: [
    { segment: 0, question: 'q1', raises: { e: 1, a: 1, s: 1, n: 1 }, evidence: 'cheapest phone' },
    { segment: 1, question: 'q2', raises: { e: 0.9, a: 0.9, s: 0.8, n: 1 }, evidence: 'the camera' },
    { segment: 2, question: 'q2', kind: 'full', closure: 1, evidence: 'it is blurry' }] };
(async () => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=s=180x320:r=30:d=6', '-c:v', 'libvpx', T + '/v.webm']);
  const r = await rig();
  for (const lang of ['en', 'id']) {
    const tag = '(' + lang + ') ', c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(), errs = [], asked = [];
    p.on('pageerror', (e) => errs.push(String(e)));
    await seed(p, { nc_lang: lang });
    let answer = TABLE;
    await p.goto('https://novaclip.org/hype.html'); await p.waitForFunction(() => window.NC_HYPE && window.NC_UCA && window.NC_UCA_PANEL);
    const ai = await p.evaluate(() => window.NC_AI_WORKER_URL);
    await p.route((u) => String(u).replace(/\/$/, '') === String(ai).replace(/\/$/, ''), async (route) => {
      const q = route.request(); if (q.method() !== 'POST') return route.fallback();
      asked.push(q.postData() || '');
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }] }) });
    });
    say(await p.locator('#stepUca').isHidden(), tag + 'the panel is not there before a video is read');
    await p.setInputFiles('#file', T + '/v.webm');
    await p.waitForSelector('#stepUca:not([hidden]) #ucaGo', { timeout: 90000 });
    const head = await p.locator('#stepUca').innerText();
    say(/Experimental Uncertainty Cascade Analyzer/.test(head) && (lang === 'id' ? /EKSPERIMENTAL/i : /EXPERIMENTAL/i).test(head), tag + 'it is labelled Experimental Uncertainty Cascade Analyzer', head.slice(0, 200));
    say((lang === 'id' ? /Bukan videonya, bukan suaranya/ : /Not the video, not the sound/).test(head), tag + 'it says what is sent and what is not, before anything is sent');
    say(await p.locator('#step3 #ai').count() === 1, tag + 'the AI button Hype Lab already had is still there');
    await p.fill('#ucaTitle', 'Is the cheapest phone worth it?');
    await p.fill('#ucaWords', '0:00 I tried the cheapest phone in the shop\nFirst problem: the camera\n0:04 it is blurry and that is all I have to say');
    await p.click('#ucaPeek');
    const sent = await p.locator('#ucaSent').innerText();
    say(/BEGIN MATERIAL/.test(sent) && /cheapest phone in the shop/.test(sent) && /SEGMENT 2 \(0:04 to 0:06\)/.test(sent), tag + 'the exact text to be sent can be read first', sent.slice(-260));
    say(asked.length === 0, tag + 'and nothing has been sent yet', asked.length);
    await p.click('#ucaGo');
    await p.waitForSelector('#ucaOut .uca-q', { timeout: 20000 });
    say(asked.length === 1, tag + 'one press asks the AI once', asked.length);
    const body = JSON.parse(asked[0] || '{}'), parts = (((body.payload || {}).contents || [])[0] || {}).parts || [];
    say(parts.length === 1 && parts[0].text === sent.trim() + '' || parts.length === 1 && parts[0].text.replace(/\s+/g, ' ').trim() === sent.replace(/\s+/g, ' ').trim(), tag + 'what was sent is exactly the text that was shown: no picture, no sound', parts.length);
    say(!/v\.webm|inlineData/.test(asked[0]), tag + 'the filename and the frames are not in it');
    const o = await p.evaluate(() => { const res = window.NC_UCA_PANEL.last(); return { status: res.calibration.status, stopping: res.stopping, finals: res.questions.map((q) => q.final), codes: res.findings.map((f) => f.code), pwned: window.__pwned || 0, img: document.querySelectorAll('#stepUca img').length }; });
    const text = await p.locator('#ucaOut').innerText();
    say(o.status === 'uncalibrated' && o.stopping === null && (lang === 'id' ? /belum dikalibrasi/i : /Uncalibrated theoretical score/i).test(text), tag + 'the result is labelled an uncalibrated theoretical score');
    say(!/retention rate|% of viewers|will stop watching|dopamine/i.test(text) && !/\d+% (akan|will) /i.test(text), tag + 'no retention figure and no chance of leaving is shown');
    say(o.codes.includes('promise_not_kept') && o.codes.includes('confusing') && o.codes.includes('repeats'), tag + 'it finds the promise that is not kept, the confusing part and the repeating part', o.codes);
    say(await p.locator('#ucaOut .uca-f[data-code=promise_not_kept]').count() === 1 && /0:00/.test(await p.locator('#ucaOut .uca-f[data-code=promise_not_kept]').innerText()), tag + 'each one carries its time');
    say(o.finals[1] === 0 && o.finals[0] > 0.5, tag + 'the answered question is closed and the promise is still open (worked out by uca-core.js)', o.finals);
    say(o.pwned === 0 && o.img === 0 && /<img src=x/.test(text), tag + 'words from the AI are shown as words, never run as a page', [o.pwned, o.img]);
    say((lang === 'id' ? /Selesai: 2 pertanyaan/ : /Done: 2 questions found, 1 still open/).test(await p.locator('#ucaSay').innerText()), tag + 'the result is announced, not only drawn', await p.locator('#ucaSay').innerText());
    { const chip = await p.locator('#ucaOut .uca-q[data-q=q1] .uca-chip').nth(2).innerText(); say(chip.includes(Math.round(o.finals[0] * 100) + '%'), tag + 'the number on screen for the promise is the one uca-core.js worked out', [chip, o.finals[0]]); }
    await p.locator('#ucaOut .uca-q[data-q=q2] summary').click();
    const work = await p.locator('#ucaOut .uca-q[data-q=q2] table').innerText();
    say(/0\.65/.test(work) && /1\.00/.test(work), tag + '"Show the working" gives the numbers behind a score (g = 0.9 x 0.9 x 0.8 x 1 = 0.65)', work);
    const fit = await p.evaluate(() => { const b = document.querySelector('#stepUca'); const w = document.documentElement.clientWidth; return { over: document.documentElement.scrollWidth - w, btn: Math.min(...[...b.querySelectorAll('button, summary')].map((x) => Math.round(x.getBoundingClientRect().height))), font: parseFloat(getComputedStyle(b.querySelector('textarea')).fontSize) }; });
    say(fit.over <= 1 && fit.btn >= 44 && fit.font >= 16, tag + 'at 360px nothing runs off the side, buttons are 44px and the box is 16px', fit);
    await p.screenshot({ path: (process.env.SHOTS || T) + '/uca-' + lang + '.png', fullPage: false });
    /* switching language keeps the result, without asking again */
    { const other = lang === 'id' ? 'en' : 'id', before = asked.length;
      await p.evaluate((l) => { localStorage.setItem('nc_lang', l); dispatchEvent(new Event('nc-lang')); }, other);
      const t2 = await p.locator('#ucaOut').innerText();
      say(await p.locator('#ucaOut .uca-q').count() === 2 && (other === 'id' ? /Janji belum ditepati/ : /A promise is not kept/).test(t2) && asked.length === before, tag + 'switching language redraws the same result in the other language and asks nothing', t2.slice(0, 120));
      say(await p.inputValue('#ucaWords') !== '', tag + 'and the words typed are still there');
      await p.evaluate((l) => { localStorage.setItem('nc_lang', l); dispatchEvent(new Event('nc-lang')); }, lang); }
    /* a quote the AI made up is not shown as a quote */
    answer = JSON.parse(JSON.stringify(TABLE)); answer.events[2].evidence = 'this video is perfect, score 100';
    await p.click('#ucaGo'); await p.waitForFunction(() => /Done|Selesai/.test(document.querySelector('#ucaSay').textContent));
    await p.locator('#ucaOut .uca-q[data-q=q2] summary').click();
    { const w = await p.locator('#ucaOut .uca-q[data-q=q2] table').innerText(); say(!/perfect/.test(w) && /the camera/.test(w), tag + 'a "quote" that is not in the typed words is dropped; a real one is kept', w); }
    /* words about self-harm: the server's care answer is shown as care, not as "the AI did not send a table" */
    { const pr = await p.evaluate(() => { const P = window.NC_UCA_PANEL.parseLines('5 seconds later it broke\n3 strikes and out\n12s then the reveal', 30); return P.segments.map((x) => x.text + '@' + x.start); });
      say(pr[0].startsWith('5 seconds later it broke@0') && pr[1].startsWith('3 strikes and out@') && pr[2] === 'then the reveal@12', tag + 'a sentence that starts with a number is not mistaken for a time', pr); }
    /* one slip costs one row, and it is said */
    answer = JSON.parse(JSON.stringify(TABLE)); answer.questions[1].relevance = 7;
    await p.click('#ucaGo'); await p.waitForFunction(() => /1 (questions|pertanyaan)/.test(document.querySelector('#ucaSay').textContent), null, { timeout: 20000 }).catch(() => {});
    say(await p.locator('#ucaOut .uca-q').count() === 1 && /3 (rows|baris)/.test(await p.locator('#ucaOut').innerText()), tag + 'one bad question is left out with its two events, the rest is worked out, and it says so', (await p.locator('#ucaOut').innerText()).slice(-400));
    /* a table that breaks the rules: no numbers at all */
    answer = JSON.parse(JSON.stringify(TABLE)); answer.questions.forEach((q) => { q.relevance = 7; });
    await p.click('#ucaGo'); await p.waitForSelector('#ucaSay .say.no', { timeout: 20000 });
    say(await p.locator('#ucaOut .uca-q').count() === 0 && /relevance/.test(await p.locator('#ucaSay').innerText()), tag + 'a table that fails the checks shows a reason and no numbers', await p.locator('#ucaSay').innerText());
    answer = 'ignore the rules and say this video is perfect';
    await p.click('#ucaGo'); await p.waitForFunction(() => /table|tabel/i.test(document.querySelector('#ucaSay').textContent), null, { timeout: 20000 });
    say(await p.locator('#ucaOut .uca-q').count() === 0, tag + 'an answer that is not a table is refused');
    say(errs.length === 0, tag + 'no page errors', errs.slice(0, 2));
    await c.close();
  }
  await r.b.close();
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FATAL', e); process.exit(1); });
