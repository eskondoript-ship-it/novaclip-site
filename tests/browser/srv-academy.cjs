/* The Academy's shelf page by page, a price that changed while the page was open, and the words that were refused. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  const bare = (c) => c.replace(/^NOVA|-/g, ''), db = r.DB.map, text = 'Cut on the beat and keep every clip short, then listen to it again. '.repeat(3);
  const t = await user('Ana'), ids = []; db.set('teach:' + bare(t.code), JSON.stringify({ ok: true, by: 'pin', age: 17, payee: {} })); db.set('certof:' + t.key, JSON.stringify({ serial: 'NC-BA-XXXX', tier: 'Basic Certificate', iso: '2026-01-01', name: 'Ana' }));
  for (let i = 0; i < 70; i++) { ids.unshift('L' + i + ':editing'); db.set('lst:L' + i, JSON.stringify({ id: 'L' + i, code: bare(t.code), title: 'Lesson number ' + i, blurb: 'x', content: text, cat: 'editing', level: 'starter', coins: 20, price: 0, at: i })); }
  db.set('lstidx', JSON.stringify(ids)); db.set('mine:' + bare(t.code), '["L0"]');
  for (const lang of ['en', 'id']) {
    const L = (e, i) => lang === 'id' ? i : e, b = await user('Budi'); db.set('wal:' + bare(b.code), JSON.stringify({ bal: 900, bought: 900, earned: 0, spent: 0 })); db.set('lst:L69', JSON.stringify({ ...JSON.parse(db.get('lst:L69')), coins: 20 }));
    const p = await page(b, lang, 'academy.html'), n = () => p.evaluate(() => document.querySelectorAll('#shelf .lesson').length);
    say(await p.till(() => document.querySelectorAll('#shelf .lesson').length === 60), lang + ': sixty lessons', await n()); await later(300); say((await p.txt('#shelfmore')) === L('Show more lessons', 'Tampilkan lebih banyak pelajaran'), lang + ': a button for the rest', await p.txt('#shelfmore'));
    await p.evaluate(() => document.querySelector('#shelfmore').scrollIntoView({ block: 'center' })); await p.shot('shelf-' + lang); await p.press('#shelfmore');
    say(await p.till(() => document.querySelectorAll('#shelf .lesson').length === 70), lang + ': all seventy', await n()); say(!(await p.evaluate(() => document.querySelector('#shelfmore'))), lang + ': and no button any more'); say(await p.evaluate(() => document.documentElement.scrollWidth <= 360), lang + ': it fits 360');
    await p.press('button[data-id="L69"]');
    await p.till(() => [...document.querySelectorAll('button')].some((x) => /(Get it for|Ambil dengan)/.test(x.textContent)));
    db.set('lst:L69', JSON.stringify({ ...JSON.parse(db.get('lst:L69')), coins: 500 }));
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /(Get it for|Ambil dengan)/.test(x.textContent)).click());
    say(await p.till((w) => document.body.innerText.includes(w), L('It is 500 coins now, and nothing was paid', 'Sekarang 500 koin, dan tidak ada yang dibayar')), lang + ': the new price is said first', (await p.txt('#r-out'))); say(JSON.parse(db.get('wal:' + bare(b.code))).bal === 900, lang + ': nothing was paid'); await p.shot('price-' + lang);
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /(Get it for|Ambil dengan)/.test(x.textContent)).click()); await later(900); say(JSON.parse(db.get('wal:' + bare(b.code))).bal === 400, lang + ': control: pressed again, it is bought');
    await p.ctx.close();
    const q = await page(t, lang, 'academy.html'); await later(900);
    await q.evaluate((x) => { document.querySelector('#t-title').value = 'How to cut on the beat'; document.querySelector('#t-body').value = x + '\nTikTok: pakai rasio 9:16\nadd me on ig: ana_cuts99 for more'; document.querySelector('#publish').click(); }, text);
    say(await q.till(() => /ana_cuts99/.test(document.querySelector('#t-out').textContent)), lang + ': the words that were refused', (await q.evaluate(() => document.querySelector('#t-out').textContent)).slice(-300)); await later(300); say((await q.evaluate(() => document.querySelector('#t-out').textContent)).includes(L('These are the words we mean', 'Ini kata-kata yang kami maksud')), lang + ': in this language'); await q.ctx.close();
  }
});
