/* PAYMENTS AND SMALL PAGES, THIRD PART: what a plan and the free weeks add up to, Pro's own page,
   coins, a gift wrapped twice, the pay calculator, and what counts as work done.
   SITE=/another/copy runs it there.   node tests/browser/pay3.cjs [plans|pages] */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs'); let fails = 0;
const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok || more === undefined ? '' : JSON.stringify(more).slice(0, 420)); };
const step = async (what, fn) => { try { await fn(); } catch (e) { say(false, what, String(e).slice(0, 260)); } };
const A = 'https://novaclip.org/', want = process.argv[2] || 'all', SHOTS = process.env.SHOTS;
(async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 360, height: 740 } }), p = await c.newPage(); p.setDefaultTimeout(6000);
  const bad = []; p.on('pageerror', (e) => bad.push(String(e)));
  const go = async (u, lang) => { if (lang) await p.evaluate((x) => { localStorage.setItem('nc_lang', x); localStorage.removeItem('nc_lang_auto'); }, lang); await p.goto(A + u); await p.waitForFunction(() => window.ncPro && window.addPts); await p.waitForTimeout(150); };
  const text = (s) => p.evaluate((x) => { const e = document.querySelector(x); return e ? e.innerText : ''; }, s), shot = async (n) => { if (SHOTS) await p.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  const day = 864e5; await seed(p, { nc_lang: 'en', nc_currency: 'eur' });
  if (want !== 'pages') {
    /* the account's answer, handed to the real function as the page does it */
    const acct = (pro, trial) => p.evaluate(([a, b]) => { ncProFromAccount(a, b); }, [pro, trial]); await go('pro.html');
    const who = await p.evaluate(() => ncNeedAccount(true)); await p.waitForTimeout(800); r.DB.map.set('pro:' + who.code.replace(/^NOVA|-/g, ''), '{}');
    const trial = { start: Date.now() - day, until: Date.now() + 27 * day }, over = { start: Date.now() - 40 * day, until: Date.now() - 12 * day };
    await step('R4PAY-14 trial', async () => { await acct({ plans: [] }, trial); const t = await text('.wrap'); say(/free trial/i.test(await text('#ptitle')) && !/you are paying for/.test(t), 'R4PAY-14 the free weeks are not called a purchase', await text('#ptitle')); say(!/free plan/.test(t), 'R4PAY-14 and the page follows the account without a reload'); });
    await step('R4PAY-08', async () => {
      await acct({ plans: ['family'], until: { family: Date.now() + 5 * day }, renews: [] }, trial); const has = () => p.evaluate(() => [ncProHas('family'), ncProHas('tools')]);
      say((await has()).join() === 'true,true', 'R4PAY-08 Family bought in the free weeks leaves the tools on', await has());
      const at = (d) => p.evaluate((n) => { const w = Date.now; Date.now = () => w() + n; try { const q = JSON.parse(localStorage.nc_pro); q.seen = Date.now(); localStorage.nc_pro = JSON.stringify(q); return [ncProHas('family'), ncProHas('tools')]; } finally { Date.now = w; } }, d * day);
      say((await at(10)).join() === 'true,true', 'and until the last day of them', await at(10)); say((await at(28)).join() === 'false,false', 'and not after', await at(28));
      await acct({ plans: ['family'], until: { family: Date.now() + 300 * day }, renews: [] }, trial); say((await at(28)).join() === 'true,false', 'the bought half goes on alone', await at(28));
      await acct({ plans: ['family', 'tools'], until: { family: Date.now() + 300 * day, tools: Date.now() + 5 * day }, renews: [] }, over); say((await at(28)).join() === 'true,false', 'each half ends on its own day', await at(28));
    });
    await step('R4PAY-14 paid', async () => {
      await acct({ plans: ['tools'], until: { tools: Date.UTC(2027, 5, 15) }, renews: ['tools'] }, over); let t = await text('#pstatus'); say(/Creator Tools: renews by itself/.test(t) && !/^tools/m.test(t), 'R4PAY-14 a plan by its name, and that it renews', t); await shot('pro-en');
      await acct({ plans: ['bundle'], until: { bundle: Date.UTC(2027, 5, 15) }, renews: [] }, over); t = await text('#pstatus'); say(/Family Bundle: on until 15 June 2027, and does not renew/.test(t), 'R4PAY-14 and one that was cancelled has its last day', t);
      await p.evaluate(() => localStorage.setItem('nc_lang', 'id')); await go('pro.html', 'id'); await acct({ plans: ['bundle'], until: { bundle: Date.UTC(2027, 5, 15) }, renews: [] }, over); await p.waitForTimeout(400); t = await text('.wrap'); say(/Paket keluarga: aktif sampai 15 Juni 2027/.test(t) && !/Your plan|Manage plan|does not renew|INCLUDED|What the plan|Open the/.test(t), 'R4PAY-14 in Indonesian', t); await shot('pro-id');
    });
    await step('R4PAY-07, 18', async () => {
      await p.evaluate(() => { localStorage.setItem('nc_cert_enrolled', '["Basic Certificate"]'); localStorage.setItem('nc_courses', '[]'); }); await go('pricing.html', 'en'); let t = await text('#myTraining');
      say(/Ask us to move this/.test(t) && !/nothing more to pay/.test(t), 'R4PAY-07 a course from before the accounts says how to have it moved', t); await p.locator('#myTraining').scrollIntoViewIfNeeded().catch(() => {}); await shot('move-en');
      await acct({ plans: ['basic'], until: {}, renews: [] }, over); t = await text('#myTraining'); say(!/Ask us/.test(t) && /Still to do/.test(t), 'and one the account has does not', t);
      await acct({ plans: [], until: {} }, over); say((await p.evaluate(() => localStorage.nc_cert_enrolled)) === '[]', 'R4PAY-18 a course that was refunded is no longer enrolled in', await p.evaluate(() => localStorage.nc_cert_enrolled));
      await go('pricing.html', 'id'); await p.evaluate(() => { localStorage.setItem('nc_cert_enrolled', '["Basic Certificate"]'); renderMyTraining(); }); say(/Minta kami memindahkannya/.test(await text('#myTraining')), 'in Indonesian too'); await p.locator('#myTraining').scrollIntoViewIfNeeded().catch(() => {}); await shot('move-id');
    });
  }
  if (want !== 'plans') {
    const skill = (k) => p.evaluate((x) => (getSkills()[x] || 0), k); await p.goto(A + 'offline.html');
    await step('R4PAY-19, 20', async () => {
      await go('academy.html', 'en'); await p.evaluate(() => document.getElementById('tab-coins').click()); await p.waitForFunction(() => /\u20ac/.test(document.getElementById('coinshop').innerText)); const t = await text('#pane-coins');
      say(!(await p.locator('#coinshop button').count()) && /Not on sale yet/.test(t), 'R4PAY-19 nothing to press for coins that are not on sale', t.slice(-160)); say(/purse of their own/.test(t) && !/You earn them by doing/.test(t), 'R4PAY-20 the page says which coins are which', t.slice(0, 200)); await shot('coins-en');
      await go('academy.html', 'id'); await p.evaluate(() => document.getElementById('tab-coins').click()); await p.waitForTimeout(900); say(!/Lessons are paid|The coins in the corner|Not on sale|to spend on lessons/.test(await p.evaluate(() => document.body.innerText)), 'in Indonesian', (await text('#pane-coins')).slice(0, 300)); await shot('coins-id');
      await go('pricing.html', 'id'); await p.waitForTimeout(400); say(!/These coins are for|The coins you earn/.test(await text('#coinpacks')), 'and on the price page', await text('#coinpacks'));
    });
    await step('R4PAY-22', async () => {
      await go('gift.html', 'en'); await p.evaluate(() => ncNeedAccount(true)); await p.evaluate(() => { addPts(50, 'edit'); window.__n = 0; ncParentApi = async () => ({ id: 'gid' + (++window.__n) }); });
      await p.click('[data-k=points]');
      const wrap = async (to) => { await p.fill('#to', to); await p.click('#wrapit'); await p.waitForTimeout(250); return p.evaluate(() => [getPts(), window.__n, document.getElementById('url').value]); };
      const was = await p.evaluate(() => { spendPts(getPts() - 45); return getPts(); }), a = await wrap('Smam'), b = await wrap('Sam'); say(a[0] === was - 25 && b[0] === was - 25 && b[1] === 1 && a[2] !== b[2], 'R4PAY-22 a typo mended is still one gift', [was, a.slice(0, 2), b.slice(0, 2)]);
      await p.evaluate(() => document.getElementById('copy').click()); const d = await wrap('Ana'); say(d[0] === was - 25 && d[1] === 1 && /have 20/.test(await text('#err')), 'and once it was handed out, another name is another gift, to be paid for', d.slice(0, 2)); say((await skill('community')) === 0, 'R4NOVA-12 a gift is not a community post', await skill('community'));
    });
    await step('R4NOVA-08, 09', async () => {
      await go('parent.html', 'en'); const work = (age, v) => p.evaluate(([age, v]) => { if (age) localStorage.setItem('nc_kid_age', age); else localStorage.removeItem('nc_kid_age'); localStorage.setItem('nc_user_age', '41'); if (!document.getElementById('payViews')) { const h = document.getElementById('payBox') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'payBox' })); void h; } renderPay(); const i = document.getElementById('payViews'); i.value = v; i.dispatchEvent(new Event('input')); return [document.getElementById('payOut').innerText || document.getElementById('payOut').textContent, document.querySelector('.paygate').textContent]; }, [age, v]);
      const plain = await work('14', '10000'), dot = await work('14', '10.000'), comma = await work('14', '10,000'); say(plain[0] === dot[0] && dot[0] === comma[0] && /5/.test(plain[0]), 'R4NOVA-08 10.000 views are ten thousand', [plain[0], dot[0]]);
      say(/Nobody/.test(dot[1]) && !/old enough/.test(dot[1]), 'R4NOVA-09 it goes by the age of the child', dot[1]); say(/old enough/.test((await work('18', '1'))[1]), 'and one of eighteen may'); const none = (await work('', '1'))[1]; say(/Nobody under 18/.test(none) && !/old enough/.test(none), 'and says the rule for under 18 when nobody told it', none); await p.evaluate(() => localStorage.setItem('nc_user_age', '15'));
    });
    await step('R4NOVA-12, 16', async () => {
      await p.route('**/groups', (q) => q.fulfill({ json: { groups: [{ id: 'ABC123', name: 'Editors', members: 2 }] }, headers: { 'access-control-allow-origin': '*' } })); await p.route('**/post', (q) => q.fulfill({ json: { ok: true, posts: [] }, headers: { 'access-control-allow-origin': '*' } }));
      const tv = 'socials.html';
      await p.goto(A + tv); await p.waitForFunction(() => document.getElementById('tvMain')); await p.waitForTimeout(500);
      const was = await skill('community'); await p.evaluate(() => { localStorage.setItem('nc_name', 'Ana'); document.getElementById('tvCreate').click(); document.getElementById('tvPostText').value = 'my first edit'; document.getElementById('tvPostGo').click(); }); await p.waitForTimeout(500); say((await skill('community')) === was + 1, 'R4NOVA-12 a post counts as a post', [was, await skill('community')]);
      const tab = (id) => p.evaluate((x) => { location.hash = x; }, id).then(() => p.waitForTimeout(150)); await tab('study');
      const clock = await p.evaluate(async () => { const g = document.getElementById('tvPomGo'), t = () => document.getElementById('tvClock').textContent, w = Date.now; let add = 0; Date.now = () => w() + add; g.click(); add = 600000; await new Promise((x) => setTimeout(x, 400)); g.click(); const paused = t(); g.click(); await new Promise((x) => setTimeout(x, 300)); const on = t(); g.click(); document.getElementById('tvPomReset').click(); const reset = t(); const f = getSkills().focus || 0; document.querySelector('[data-pom=short]').click(); g.click(); add += 400000; await new Promise((x) => setTimeout(x, 500)); const brk = (getSkills().focus || 0) - f; document.querySelector('[data-pom=focus]').click(); g.click(); add += 1600000; await new Promise((x) => setTimeout(x, 500)); const foc = (getSkills().focus || 0) - f; Date.now = w; return { paused, on, reset, brk, foc }; });
      say(/^1[45]:/.test(clock.paused) && /^1[45]:/.test(clock.on), 'R4NOVA-16 Pause keeps the time and Start goes on', clock); say(clock.reset === '25:00', 'and Reset is the way back'); say(clock.brk === 0 && clock.foc === 1, 'R4NOVA-16 a break is not work, a focus block is', clock);
      const name = await p.evaluate(async () => { let n = 0; const add = document.addEventListener; document.addEventListener = function () { n++; return add.apply(this, arguments); }; const save = (v) => { document.getElementById('tvProfile').click(); document.getElementById('tvPName').value = v; document.getElementById('tvPSave').click(); }; save('Rina'); const ok = localStorage.nc_name; save('fuck you'); const no = localStorage.nc_name; document.addEventListener = add; return { ok, no, n }; }); say(name.ok === 'Rina' && name.no === 'Rina', 'R4NOVA-16 a name goes through the filter', name); say(name.n === 0, 'R4NOVA-16 Save does not add the listeners again', name.n);
      await p.keyboard.press('Escape'); await tab('clubs'); await p.waitForTimeout(300); await p.click('[data-join]'); await p.waitForTimeout(900); say(/community|groups|friends/.test(p.url()) && (await p.evaluate(() => { const e = document.getElementById('room'); return e ? e.value : ''; })) === 'g-ABC123', 'R4NOVA-16 Open on a club opens its feed', p.url());
    });
  }
  say(!bad.length, 'no script errors', bad.slice(0, 3)); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
