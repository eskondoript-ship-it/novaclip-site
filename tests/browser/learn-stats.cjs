/* Channel statistics: every upload is in the list, and numbers stand under the right words. REST-01, REST-02, PHONE-17.
   YouTube is answered on this machine.   node tests/browser/learn-stats.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(JSON.stringify(more)).slice(0, 300)); };
(async () => {
  const r = await rig(), id = process.env.L === 'id', c = await r.newCtx({ viewport: { width: 360, height: 740 } }); let N = 40, bad = 0, mins = 27, ratio = 1.43, slow28 = 0; const asks = [];
  await c.addInitScript(() => { try { sessionStorage.setItem('nc_ask_seen', '1'); } catch (e) {} });
  await c.route('https://*.googleapis.com/**', async (q) => {
    const u = new URL(q.request().url()), g = (k) => u.searchParams.get(k) || '', send = (status, b) => q.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, contentType: 'application/json', body: JSON.stringify(b) });
    if (q.request().method() === 'OPTIONS') return send(200, {});
    if (u.hostname !== 'youtubeanalytics.googleapis.com') { asks.push(u.pathname.split('/').pop());
      if (/channels/.test(u.pathname)) return send(200, { items: [{ id: 'UCme', snippet: { title: 'My Channel' }, statistics: { viewCount: '262345', subscriberCount: '12', videoCount: String(N) }, contentDetails: { relatedPlaylists: { uploads: 'UUme' } } }] });
      if (/playlistItems/.test(u.pathname)) { const at = +(g('pageToken') || 0); if (at && bad) return send(500, { error: { code: 500, message: 'backend' } }); const n = Math.min(50, N - at); return send(200, { pageInfo: { totalResults: N }, nextPageToken: at + n < N ? String(at + n) : undefined, items: Array.from({ length: n }, (_, i) => ({ contentDetails: { videoId: 'v' + (at + i) } })) }); }
      return send(200, { items: g('id').split(',').map((v) => { const i = +v.slice(1); return { id: v, snippet: { title: i === N - 1 ? 'The big hit' : 'Video ' + i, publishedAt: new Date(Date.now() - (i + 1) * 864e5).toISOString() }, statistics: { viewCount: i === N - 1 ? '250000' : String(100 + i % 50), likeCount: '1', commentCount: '0' } }; }) }); }
    const d = g('dimensions'), m = g('metrics'), days = Math.round((Date.parse(g('endDate')) - Date.parse(g('startDate'))) / 864e5) + 1;
    if (d === 'elapsedVideoTimeRatio') return send(200, { rows: [[0.01, ratio, 0.5], [0.5, 0.6, 0.5], [1, 0.3, 0.5]] });
    if (!d && /views/.test(m)) { if (days < 40 && slow28) await new Promise((k) => setTimeout(k, slow28)); return send(200, { rows: [[days < 40 ? 340 : 9000, mins, 48, 50, 1, 0]] }); }
    return send(200, { rows: [] });
  });
  const p = await c.newPage(); p.setDefaultTimeout(6000); await seed(p, { nc_lang: id ? 'id' : 'en', nc_help_hello: '1' }); await p.evaluate(() => sessionStorage.setItem('nc_yt_t', JSON.stringify({ t: 'pretend', exp: Date.now() + 3e6 })));
  const open = async (o) => { ({ N, bad = 0, mins = 27, ratio = 1.43, slow28 = 0 } = { N, ...o }); await p.goto('https://novaclip.org/analytics.html'); await p.waitForSelector('#dash', { state: 'visible' }); await p.waitForTimeout(o.wait || 1500); };
  const vids = async () => { await p.click('.nx-tab[data-v=videos]'); await p.selectOption('#nxoSort', 'views'); await p.waitForTimeout(150); return p.evaluate(() => ({ n: document.querySelectorAll('.nxo-card').length, top: (document.querySelector('.nxo-title') || {}).textContent, note: document.getElementById('nxoNote').innerText })); };
  for (const n of [40, 50, 51, 120]) { await open({ N: n }); const v = await vids(); say(v.n === n && v.top === 'The big hit' && v.note === '', (n > 50 ? 'REST-01 ' : 'control: ') + n + ' uploads are all there, the hit first', v); await p.fill('#nxoSearch', 'big hit'); say(await p.locator('.nxo-card').count() === 1, 'and the search finds it'); }
  await open({ N: 120, bad: 1 }); let v = await vids(); say(v.n === 50 && /50/.test(v.note) && /120/.test(v.note), 'REST-01 an error on the second page keeps the first, and says so', v);
  await open({ N: 420, wait: 2500 }); v = await vids(); say(v.n === 300 && /300/.test(v.note) && /420/.test(v.note), 'REST-01 where the list stops, it says so', v); await p.fill('#nxoSearch', 'big hit'); await p.waitForTimeout(100); say(/300/.test(await p.innerText('#nxVideos')) && !(await p.locator('.nxo-card').count()), 'also under a search with nothing in it'); if (process.env.SHOT) { await p.fill('#nxoSearch', ''); await p.locator('#nxoNote').scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.SHOT + '-vids.png' }); }

  await open({ N: 40 }); const top = await p.innerText('#stSince'); say(!/28/.test(top) && (id ? /Sejak/ : /Since the channel began/i).test(top), 'REST-02 the totals say since when', top);
  const k = await p.innerText('#perfKpis'); say(/27 min/i.test(k) && !/\b0 (h|j)/i.test(k), 'REST-02 27 minutes is not 0 hours', k);
  await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(500); const note = await p.innerText('#nxRetainNote'); say(id ? /menonton ulang/.test(note) : /again/.test(note), 'REST-02 above 100% is explained', note);
  await open({ N: 40, mins: 600, ratio: 0.9 }); say(/10 (h|j)/i.test(await p.innerText('#perfKpis')), 'control: 600 minutes is 10 h', await p.innerText('#perfKpis')); await p.click('.nx-tab[data-v=retention]'); await p.waitForTimeout(500); say(!/again|ulang/.test(await p.innerText('#nxRetainNote')), 'control: nothing of it when nobody watched twice');
  await open({ N: 40, slow28: 2500, wait: 300 }); await p.waitForFunction(() => document.querySelector('.pfp')); await p.waitForTimeout(700); await p.click('.pfp:nth-child(2)'); await p.waitForTimeout(3500); const s = await p.innerText('#perfKpis'); say(/9\.0K/.test(s) && !/340/.test(s), 'PHONE-17 the period pressed last is the one on screen', s);
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})();
