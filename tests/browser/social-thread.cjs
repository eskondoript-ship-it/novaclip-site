/* Community: replies, a page left open while somebody else signs in or a parent locks it, and a lost answer. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  const ana = await user('Ana'), budi = await user('Rain'), bare = (c) => c.replace(/^NOVA|-/g, '');
  const feed = (room) => JSON.parse(r.DB.map.get('feed:' + (room || 'main')) || '[]');
  const post = async (u, text, o) => (await call('/post', { ...u, text, ...o })).posts.find((x) => x.mine && x.text === text).id;
  const g = (await call('/groups/create', { ...budi, groupName: 'Klub Edit' })).id; await call('/groups/join', { ...ana, group: g });
  const q = await post(ana, 'gimana cara bikin transisi zoom'), theirs = await post(budi, 'Game over'), inG = await post(budi, 'halo teman grup semua', { room: 'g-' + g });
  await call('/post/reply', { ...budi, id: q, text: 'pakai keyframe di awal' });
  const p = await page(ana, 'id', 'community.html'); await p.waitForSelector('.post'); const at = (id) => "[data-post='" + id + "']", has = (s) => p.evaluate((x) => !!document.querySelector(x), s);
  const type = (sel, v) => p.evaluate(([s, t]) => { const e = document.querySelector(s); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, v]);
  /* GROUP-05 */
  await later(500); say(/Balasan \(1\)/.test(await p.txt(at(q))), 'the writer sees that somebody answered', await p.txt(at(q)));
  if (await has(at(q) + ' [data-th]')) {
    await p.press(at(q) + ' [data-th]'); say(/keyframe/.test(await p.txt(at(q))) && /Rain/.test(await p.txt(at(q))), 'and can read it');
    say(await has(at(q) + ' [data-rrep]') && !(await has(at(q) + ' [data-rdel]')), "somebody else's reply has Report, not Delete");
    await type(at(q) + ' textarea', 'makasih banyak ya'); await p.press(at(q) + ' [data-rsend]'); say(await p.till((s) => document.querySelectorAll(s + ' [data-rdel]').length === 1, at(q)), 'an answer goes, with Delete on it'); say(await p.inputValue(at(q) + ' textarea') === '', 'and the box is empty');
    await p.shot('thread', at(q)); say(await p.evaluate((s) => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll(s + ' .th button')].every((b) => b.getBoundingClientRect().height >= 38), at(q)), 'it fits a phone');
    await p.press(at(q) + ' [data-rdel]'); say(await p.till((s) => !document.querySelector(s + ' [data-rdel]'), at(q)), 'and Delete takes it away');
    await p.press(at(q) + ' [data-rrep]'); await later(500); say(JSON.parse(r.DB.map.get('mod:queue') || '[]').some((x) => x.re === q && /keyframe/.test(x.text)), 'a reply can be reported');
    await p.selectOption('#room', 'g-' + g); await p.waitForSelector(at(inG)); await p.press(at(inG) + ' [data-th]'); await type(at(inG) + ' textarea', 'halo juga ya'); await p.press(at(inG) + ' [data-rsend]'); say(await p.till((s) => /halo juga/.test((document.querySelector(s + ' .th .list') || {}).innerText || ''), at(inG)) && feed('g-' + g)[0].replies.length === 1, 'in a group too');
    await p.selectOption('#room', 'main'); await p.waitForSelector(at(q));
    /* GROUP-15: typed while the last one was on its way */
    await p.press(at(theirs) + ' [data-th]'); await type(at(theirs) + ' textarea', 'yang pertama'); await p.press(at(theirs) + ' [data-rsend]'); await type(at(theirs) + ' textarea', 'yang kedua masih ditulis'); await later(700);
    say(await p.inputValue(at(theirs) + ' textarea') === 'yang kedua masih ditulis', 'words typed while the last reply was on its way stay', await p.inputValue(at(theirs) + ' textarea'));
    await call('/post/delete', { ...budi, id: theirs }); await p.press(at(theirs) + ' [data-rsend]'); await later(900); say(await p.inputValue('#say') === 'yang kedua masih ditulis', 'the post is gone: the reply is in the box at the top', await p.inputValue('#say')); await type('#say', '');
  } else say(false, 'there are replies to open');
  /* GROUP-15: x beside your own post */
  p.asked.length = 0; p.answer = false; await p.press(at(q) + ' .del'); await later(400); say(p.asked.length === 1 && /1/.test(p.asked[0]) && feed().some((x) => x.id === q), 'x asks first and names the replies', p.asked.join());
  /* GROUP-24 */
  { const f = feed(); f.find((x) => x.id === q).at = Date.now() - 95 * 60000; r.DB.map.set('feed:main', JSON.stringify(f)); await p.press('#refresh'); await later(500); say(/^1h|1 jam/m.test(await p.txt(at(q) + ' .when')), '95 minutes is one hour, as on Socials', await p.txt(at(q) + ' .when')); }
  /* PHONE-28: the server does it, the answer is lost */
  { let lose = true; await p.route('**/post', async (x) => { if (lose && x.request().method() === 'POST') { await call('/post', JSON.parse(x.request().postData())); return x.abort(); } return x.fallback(); });
    await type('#say', 'halo dari kereta tadi pagi'); await p.press('#postBtn'); await later(1500);
    say(feed().filter((x) => /kereta/.test(x.text)).length === 1 && /kereta/.test(await p.txt('#posts')) && !/Tidak diposting/.test(await p.txt('#postSay')) && await p.inputValue('#say') === '', 'a lost answer: it is found in the feed and said to be posted', await p.txt('#postSay'));
    /* nothing gets through at all, then the line is back; long after the minute in which the server knows a second tap */
    await p.route('**/feed', (x) => x.abort()); await type('#say', 'halo dari lift kantor ibu'); await p.press('#postBtn'); await later(1500);
    const said = await p.txt('#postSay'); say(/[Bb]elum pasti/.test(said), 'no line at all: it says it is not sure', said); await p.unroute('**/feed'); lose = false;
    const f = feed(); f.filter((x) => /lift/.test(x.text)).forEach((x) => { x.at -= 120000; }); r.DB.map.set('feed:main', JSON.stringify(f));
    await p.evaluate(() => { document.getElementById('postBtn').disabled = false; if (!document.getElementById('say').value) document.getElementById('say').value = 'halo dari lift kantor ibu'; }); await p.press('#postBtn'); await later(1500);
    say(feed().filter((x) => /lift/.test(x.text)).length === 1 && await p.inputValue('#say') === '', 'and pressing again does not post it twice', feed().filter((x) => /lift/.test(x.text)).length);
    await p.route('**/post', (x) => x.abort()); await type('#say', 'ini tidak pernah sampai'); await p.press('#postBtn'); await later(1500); say(await p.inputValue('#say') === 'ini tidak pernah sampai', 'control: one that never arrived is still in the box'); await p.unroute('**/post'); }
  /* GROUP-16 */
  { const wall = () => p.evaluate(() => !!document.getElementById('ncRuleWall')), rules = (l) => r.DB.map.set('rules:' + bare(ana.code), JSON.stringify({ dailyMinutes: 0, quietFrom: null, quietTo: null, tz: '', locks: l }));
    say(!(await wall()), 'control: no wall yet'); rules({ community: true }); await p.press('#refresh'); say(await p.till(() => !!document.getElementById('ncRuleWall'), null, 5000), 'a parent locks Community: Refresh puts the wall up'); say(!/kereta/.test(await p.txt('#posts')), 'and the posts are gone from behind it');
    rules({}); await p.evaluate(() => { const n = Date.now; Date.now = () => n() + 60000; document.dispatchEvent(new Event('visibilitychange')); }); say(await p.till(() => !document.getElementById('ncRuleWall'), null, 5000), 'unlocked: coming back to the page takes it down');
    rules({ community: true }); await p.evaluate(() => { const n = Date.now; Date.now = () => n() + 60000; document.dispatchEvent(new Event('visibilitychange')); }); say(await p.till(() => !!document.getElementById('ncRuleWall'), null, 5000), 'locked again: coming back puts it up without a tap'); rules({}); }
  /* GROUP-17 */
  { const p2 = await page(ana, 'id', 'community.html', { ctx: p.ctx }); await p2.waitForSelector('.post'); const tab = await page(ana, 'id', 'offline.html', { ctx: p.ctx });
    await tab.evaluate(() => localStorage.setItem('nc_name', 'Anisa')); await p2.evaluate(() => { document.getElementById('say').value = 'namaku baru lho sekarang'; document.getElementById('postBtn').click(); }); await later(900); say(feed().some((x) => x.name === 'Anisa' && x.code === bare(ana.code)), 'control: a new name from another tab is used');
    await p2.evaluate(() => { document.getElementById('say').value = 'pesan ini dari siapa ya'; window.__old = 1; });
    await tab.evaluate((u) => { localStorage.setItem('nc_key', u.key); localStorage.setItem('nc_code', u.code); localStorage.setItem('nc_name', 'Rain'); }, budi); await p2.evaluate(() => { if (window.__old) document.getElementById('postBtn').click(); }).catch(() => {}); await later(1500);
    say(!feed().some((x) => /dari siapa/.test(x.text)), 'somebody else signed in: nothing goes out under one name from the other account', JSON.stringify(feed()[0])); say(await p2.evaluate(() => !window.__old).catch(() => true), 'and the page has loaded itself again'); }
});
