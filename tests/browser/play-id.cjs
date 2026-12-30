/* The Indonesian pages of the community, the Academy, Coder, gifts and the games: what is still English, on a 360px phone. R4SOC-36. */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : more || ''); };
(async () => {
  const r = await rig(); let ipn = 0;
  const call = async (path, body) => (await r.srv.fetch(new Request('https://novaclip-server.eskondori-pt.workers.dev' + path, { method: 'POST', headers: { origin: 'https://novaclip.org', 'cf-connecting-ip': '7.7.7.' + (++ipn) }, body: JSON.stringify(body) }), r.senv, {})).json();
  const user = async (name) => { const u = { ...(await call('/account', {})), name }; await call('/account/age', { ...u, age: 15 }); return u; }, put = (k, v) => r.senv.DB.put(k, JSON.stringify(v));
  const ana = await user('Ana'), budi = await user('Budi'), citra = await user('Citra'), bare = (c) => c.replace(/^NOVA|-/g, '');
  await call('/post', { ...budi, text: 'halo semua di sini' }); const g = await call('/groups/create', { ...ana, groupName: 'tim edit' });
  const ha = (await call('/friends', ana)).handle; await call('/friends/add', { ...budi, friend: ha }); await call('/friends/add', { ...citra, friend: ha });
  await call('/friends/accept', { ...ana, friend: (await call('/friends', ana)).requests[0].id });
  await put('teach:' + bare(budi.code), { ok: true, by: 'pin', age: 15, at: 1 }); await put('certof:' + budi.key, { serial: 'X', tier: 'basic', iso: '2026-01-01', name: 'Budi' });
  const id = (await call('/academy/publish', { ...budi, title: 'Potongan pas', blurb: 'Potongan pas', desc: 'Tandai', cat: 'editing', level: 'starter', price: 0, coins: 0, content: 'Langkah satu: tandai semua ketukan lagu di garis waktu. Langkah dua: potong di setiap tanda, lalu dengarkan sekali lagi.' })).id;
  const c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(5000); p.on('dialog', (d) => d.dismiss());
  await seed(p, { nc_lang: 'id', nc_key: ana.key, nc_code: ana.code, nc_name: 'Ana', nc_ask_seen: '1' });
  /* words that only English has, in what can be seen */
  const english = (sel) => p.evaluate((s) => { const out = [], w = document.createTreeWalker(document.querySelector(s), NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const t = n.nodeValue.trim().replace(/\s+/g, ' '), e = n.parentElement; if (/SCRIPT|STYLE|OPTION/.test(e.nodeName) || !e.getClientRects().length) continue;
      if (/\b(the|is|are|you|your|with|and|this|that|for|not|yet|has|have|friend|friends|request|requests|report|accept|ignore|remove|keep|new|score|again|lesson|lessons|leave|open)\b/i.test(t)) out.push(t); } return out; }, sel);
  const look = async (what, sel = '.wrap') => { await p.waitForTimeout(500); const e = await english(sel); say(!e.length, what, JSON.stringify(e).slice(0, 900)); say(await p.evaluate(() => document.documentElement.scrollWidth <= 361), what + ' fits');
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT + '-id-' + what.replace(/\W+/g, '-') + '.png', fullPage: true }); };
  await p.goto('https://novaclip.org/community.html'); await p.waitForSelector('.post'); await p.waitForFunction(() => window.NC_ID_LOADED); await look('community');
  await p.click(".tab[data-p='friends']"); await look('friends'); await p.click(".tab[data-p='groups']"); await p.fill('#grJoin', 'aaaaaaaa'); await p.click('#grJoinBtn'); await look('groups');
  await p.goto('https://novaclip.org/academy.html'); await p.waitForSelector('#shelf button'); await p.click("#shelf button[data-id='" + id + "']"); await p.waitForSelector('#r-keep'); await look('lesson');
  await p.click('#tab-teach'); await p.waitForSelector('#gate .gate'); await look('teach'); say(/orang tua/i.test(await p.innerText('#gate')), 'the consent card is in Indonesian');
  await p.goto('https://novaclip.org/coder.html'); await p.waitForFunction(() => window.NC_ID_LOADED); await p.fill('#ask', 'bot 10000 subscribers'); await p.click('#go'); await look('coder', '#verdict');
  await p.goto('https://novaclip.org/gift.html'); await p.waitForFunction(() => window.NC_ID_LOADED); for (const k of ['note', 'points', 'doodle']) await p.click("#picker button[data-k='" + k + "']"); await p.fill('#to', 'Budi'); await p.click('#wrapit'); await look('gift');
  await p.goto('https://novaclip.org/aim.html'); await p.waitForFunction(() => window.NC_ID_LOADED && document.querySelector('.ncbd')); await look('target');
  await p.goto('https://novaclip.org/flap.html'); await p.waitForFunction(() => window.NC_ID_LOADED); await p.evaluate(() => localStorage.removeItem('nc_name')); await p.evaluate(() => localStorage.removeItem('nc_username')); await p.mouse.click(180, 300);
  await p.waitForFunction(() => document.getElementById('ov').style.display === 'flex'); await look('flap over', '#ov');
  await r.b.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message); process.exit(1); });
