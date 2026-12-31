/* Groups on the Community page: who is in, taking somebody out, a new code, deleting, leaving. */
require('./social-help.cjs').run(async ({ r, call, user, page, say, later }) => {
  const ana = await user('Ana'), budi = await user('Rain'), citra = await user('Citra');
  const make = async (n, ...more) => { const id = (await call('/groups/create', { ...ana, groupName: n })).id; for (const u of more) await call('/groups/join', { ...u, group: id }); await later(5100); return id; };
  const one = await make('Klub Edit', budi, citra), two = await make('Kelas 9B', budi), solo = await make('Sendiri');
  await call('/post', { ...ana, text: 'cerita pribadi aku', room: 'g-' + two }); await call('/post', { ...budi, text: 'halo dari aku juga', room: 'g-' + two });
  const p = await page(ana, 'id', 'community.html'); await p.till(() => document.querySelectorAll('[data-open]').length === 3); await p.press(".tab[data-p='groups']");
  const box = () => p.txt('.grbox'), has = (s) => p.evaluate((x) => !!document.querySelector(x), s);
  const labels = () => p.evaluate(() => [...document.querySelectorAll('.grbox button')].map((b) => b.innerText));
  if (await has("[data-who='" + one + "']")) {
  await p.press("[data-who='" + one + "']"); await p.till(() => document.querySelectorAll('.grbox [data-out]').length === 2); await p.till(() => /KAMU/.test(document.querySelector('.grbox').innerText));
  say(/Rain/.test(await box()) && /Citra/.test(await box()) && /KAMU/i.test(await box()), 'the maker sees the names, not translated, and which is their own', await box());
  await p.shot('group-members', '.grbox'); say(await p.evaluate(() => document.documentElement.scrollWidth <= 360 && [...document.querySelectorAll('.grbox button')].every((b) => { const q = b.getBoundingClientRect(); return q.right <= 350 && q.height >= 38; })), 'it fits a phone');
  p.answer = false; await p.press('.grbox [data-out]'); await later(200); say(p.asked.length === 1 && /Rain/.test(p.asked[0]) && JSON.parse(r.DB.map.get('grp:' + one)).members.length === 3, 'it asks before taking somebody out', p.asked[0]);
  p.answer = 'x'; await p.press('.grbox [data-out]'); say(await p.till(() => document.querySelectorAll('.grbox [data-out]').length === 1), 'taken out'); say(JSON.parse(r.DB.map.get('grp:' + one)).members.length === 2, 'on the server too');
  await p.press('[data-newcode]'); await p.till((x) => !document.getElementById('groups').innerText.includes(x), one); const code = JSON.parse(r.DB.map.get('grp:' + one)).code;
  say(code && (await p.txt('#groups')).includes(code), 'the new code is shown instead of the old one', await p.txt('#groups'));
  if (!(await has('[data-close]'))) { await p.press("[data-who='" + one + "']"); await p.till(() => document.querySelector('[data-close]')); }
  await p.press('[data-close]'); say(await p.till(() => document.querySelectorAll('[data-open]').length === 2), 'and the group can be deleted'); say(!r.DB.map.has('grp:' + one), 'on the server too');
  } else say(false, 'there is a Members button');
  /* somebody who did not make it */
  { const q = await page(budi, 'en', 'community.html'); await q.till(() => document.querySelector('[data-who]'));
    if (await q.evaluate(() => !!document.querySelector('[data-who]'))) { await q.press("[data-who='" + two + "']"); await q.till(() => /Ana/.test((document.querySelector('.grbox') || {}).innerText || '')); }
    say(/Ana/.test(await q.txt('.grbox')) && !(await q.evaluate(() => document.querySelector('.grbox [data-out], .grbox [data-newcode], .grbox [data-close]'))), 'a member sees the names and none of the buttons', await q.txt('.grbox')); await q.ctx.close(); }
  /* GROUP-06 */
  await p.press("[data-leave='" + two + "']"); await p.till(() => document.querySelector('.grbox [data-go]')); await later(400);
  say(r.DB.map.get('grp:' + two).includes('Ana') && /Kelas 9B/.test(await box()) && (await box()).includes(two) && /1 pesan/.test(await box()), 'Leave asks first, with the code and how many messages', await box()); await p.shot('group-leave', '.grbox');
  say((await labels()).length === 3, 'three answers', JSON.stringify(await labels()));
  if (await has('.grbox [data-stay]')) {
  await p.press('.grbox [data-stay]'); say(!(await has('.grbox')) && await has("[data-leave='" + two + "']"), 'control: Stay stays');
  await p.press("[data-leave='" + two + "']"); await p.till(() => document.querySelector('.grbox [data-go="mine"]')); await p.press('.grbox [data-go="mine"]'); await p.till(() => document.querySelectorAll('[data-open]').length === 1);
  const left = JSON.parse(r.DB.map.get('feed:g-' + two)); say(left.length === 1 && left[0].name === 'Rain', 'my messages went with me, the other one is there', JSON.stringify(left));
  await p.press("[data-leave='" + solo + "']"); await p.till(() => document.querySelector('.grbox [data-go]')); say(/orang terakhir/.test(await box()) && !(await has('.grbox [data-go="mine"]')), 'the last person is told the group goes', await box());
  await p.press('.grbox [data-go]'); say(await p.till(() => !document.querySelector('[data-open]')) && !r.DB.map.has('grp:' + solo), 'and it does');
  /* a server from before this */
  await call('/groups/join', { ...ana, group: two }); await p.route('**/groups', (x) => x.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, groups: [{ id: two, name: 'Kelas 9B', members: 2, owner: true }] }) }));
  await p.goto('https://novaclip.org/community.html'); await p.till(() => document.querySelector('[data-open]')); say(!(await has('[data-who]')), 'control: with the old server there is no Members button');
  await p.press("[data-leave='" + two + "']"); await p.till(() => document.querySelector('.grbox [data-go]')); say(!(await has('.grbox [data-go="mine"]')), 'and nothing is promised it cannot do'); }
});
