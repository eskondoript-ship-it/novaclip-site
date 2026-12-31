/* The feed on the Community page is the one its title says. */
require('./social-help.cjs').run(async ({ call, user, page, say, later }) => {
  const ana = await user('Ana'), budi = await user('Budi');
  const g = [];
  for (const n of ['Sahabat dekat', 'Klub dua', 'Klub tiga']) { const x = await call('/groups/create', { ...ana, groupName: n }); g.push(x.id); await call('/groups/join', { ...budi, group: x.id }); await later(5100); }
  await call('/post', { ...budi, text: 'hello everybody out there' }); await call('/post', { ...ana, text: 'only for us', room: 'g-' + g[0] });
  const p = await page(budi, 'en', 'community.html');
  await p.till((n) => document.getElementById('room').options.length === n, 4);
  const at = () => p.evaluate(() => ({ t: document.getElementById('feedTitle').textContent, s: document.getElementById('feedSub').textContent, r: document.getElementById('room').value, p: document.getElementById('posts').innerText }));
  const main = (x) => x.t === 'Everyone' && /Anyone on NovaClip/.test(x.s) && x.r === 'main' && /hello everybody/.test(x.p);
  await p.selectOption('#room', 'g-' + g[0]); await p.till(() => /only for us/.test(document.getElementById('posts').innerText));
  let x = await at(); say(x.t === 'Sahabat dekat' && /Only people in this group/.test(x.s) && x.r === 'g-' + g[0], 'control: the picker changes title and line', JSON.stringify(x));
  await p.fill('#say', 'half a message'); await p.press("[data-leave='" + g[0] + "']"); await p.till(() => document.querySelector('.grbox [data-go]')); await p.press('.grbox [data-go=""]'); await p.till((n) => document.getElementById('room').options.length === n, 3); await later(300);
  x = await at(); say(main(x), 'after leaving the open group it is Everyone, and says so', JSON.stringify(x));
  say(await p.inputValue('#say') === 'half a message', 'and what was being typed is still there');
  await p.press("[data-open='" + g[1] + "']"); await later(400); x = await at(); say(x.t === 'Klub dua' && x.r === 'g-' + g[1], 'control: Open feed', JSON.stringify(x));
  /* gone from the list without this page having done it; joining another draws the list again */
  await call('/groups/leave', { ...budi, group: g[1] }); await p.evaluate((v) => { document.getElementById('grJoin').value = v; }, g[0]); await p.press('#grJoinBtn'); await later(900);
  x = await at(); say(main(x), 'left on another device: Everyone', JSON.stringify(x));
  await p.press("[data-open='" + g[2] + "']"); await later(300); await call('/groups/leave', { ...budi, group: g[2] });
  await p.press('#refresh'); await later(900); x = await at(); say(main(x), 'and Refresh finds it out too', JSON.stringify(x));
});
