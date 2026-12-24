/* The Family Dashboard and the clock: R3N2-01, R3Q-01, 02, 03, 04, 05, R3A-07.
   node tests/browser/parents.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
const A = 'https://novaclip.org/'; let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log((ok ? 'ok     ' : 'NOT OK ') + n + (ok || more === undefined ? '' : '  ' + JSON.stringify(more))); };
const bare = (c) => c.replace(/^NOVA|-/g, '');
(async () => {
  const r = await rig(), M = r.DB.map, errs = [];
  const open = async (c, url, x) => { const p = await c.newPage(); p.on('pageerror', (e) => errs.push(url + ' ' + e.message)); if (x) await seed(p, x); await p.goto(A + url); return p; };
  /* --- the rules card --- */
  const kidC = await r.newCtx({ ip: '1.1.1.1' }), kid = await open(kidC, 'tools.html', { nc_username: 'budi' });
  const a = await kid.evaluate(async () => { const a = await ncNeedAccount(); ncGuardSync(); return a; }); await kid.waitForTimeout(600);
  const setPin = async (acc, pin) => { M.set('pmailok:' + bare(acc.code), JSON.stringify({ email: 'mum@example.com', at: 1 }));
    const p = await kidC.newPage(); await p.goto(A + 'offline.html'); };
  /* a PIN, the way a parent gets one: the emailed code */
  const viaMail = async (p, pin) => p.evaluate(async (pin) => { await ncParentApi('/parent/email/start', { email: 'mum' + (window.__n || '') + '@example.com' }); return 1; }).then(() => { const m = r.mails[r.mails.length - 1]; return p.evaluate(async ([code, pin]) => { const ok = await ncParentApi('/parent/email/check', { code6: code }); await ncParentApi('/parent/pin/set', { pin: pin, pass: ok.pass }); localStorage.setItem('nc_parent_set', '1'); }, [/\b(\d{6})\b/.exec(m.text)[1], pin]); });
  const first = await kid.evaluate(() => ncParentApi('/parent/pin/set', { pin: '11111', device: true }).then(() => 'set', (e) => e.status));
  check('R3A-07 a child cannot set the parent PIN first', first === 403, first);
  if (first === 'set') { M.delete('rpin:' + bare(a.code)); await kid.waitForTimeout(3100); }
  await viaMail(kid, '24680');
  const dash = async (p) => { await p.goto(A + 'parent.html'); await p.waitForTimeout(600); await p.fill('#pin', '24680'); await p.click('#pinbtn'); await p.waitForTimeout(700); await p.evaluate(() => pdShow('screentime')); };
  const say = (p) => p.textContent('#rulesOut'), rules = (acc) => JSON.parse(M.get('rules:' + bare(acc.code)) || 'null');
  await dash(kid); let pins = []; kid.on('dialog', (d) => d.type() === 'prompt' ? d.accept(pins.shift() || '24680') : d.accept());
  await kid.fill('#ruleMins', '90'); await kid.fill('#ruleFrom', '22'); await kid.fill('#ruleTo', ''); await kid.click('#rulesSave'); await kid.waitForTimeout(400);
  check('R3Q-04 "quiet from" without "quiet until" is refused, and says why', !rules(a) && /until|both/i.test(await say(kid)), [rules(a), await say(kid)]);
  await kid.fill('#ruleTo', '22'); await kid.click('#rulesSave'); await kid.waitForTimeout(300);
  check('R3Q-04 so are two hours that are the same', !rules(a), rules(a));
  await kid.fill('#ruleTo', '7'); await kid.evaluate(() => { PASS = ''; }); pins = ['99999', '24680'];
  await kid.click('#rulesSave'); await kid.waitForTimeout(700); const one = await say(kid); await kid.waitForTimeout(1600); await kid.click('#rulesSave'); await kid.waitForTimeout(800);
  check('R3Q-02 one mistyped PIN, then the right one', /Wrong PIN/.test(one) && rules(a) && rules(a).quietTo === 7, [one, await say(kid)]);
  /* the rules cannot be read: saving must not write an empty form over them */
  let cut = true; await kidC.route(/account\/state/, (q) => cut ? q.abort() : q.fallback());
  await dash(kid); await kid.waitForTimeout(500); await kid.click('#rulesSave', { timeout: 1500 }).catch(() => {}); await kid.waitForTimeout(700);
  check('R3Q-03 rules that could not be read are not wiped by Save', rules(a).dailyMinutes === 90 && rules(a).quietTo === 7, rules(a));
  cut = false; await kid.waitForTimeout(200); if (await kid.$('#rulesAgain')) await kid.click('#rulesAgain'); await kid.waitForTimeout(700);
  check('R3Q-03 and come back when they can be', await kid.inputValue('#ruleMins') === '90', await kid.inputValue('#ruleMins'));
  /* a parent on their own phone */
  const mumC = await r.newCtx({ ip: '2.2.2.2' }), mum = await open(mumC, 'offline.html', { nc_user_age: null, nc_username: null });
  await mum.goto(A + 'parent.html'); const b = await mum.evaluate(() => { window.__n = 2; return ncNeedAccount(true); }); await viaMail(mum, '24680'); mum.on('dialog', (d) => d.dismiss());
  await dash(mum); await mum.waitForTimeout(400); await mum.fill('#ruleMins', '60').catch(() => {}); await mum.click('#rulesSave', { timeout: 1500 }).catch(() => {}); await mum.waitForTimeout(700);
  check('R3Q-01 on a phone that is not the child\'s, it says so and saves nothing', !rules(b) && !/^Saved/.test(await say(mum)) && /child/i.test(await say(mum)), [rules(b), await say(mum)]);
  /* --- the comment scanner --- */
  const scan = await kid.evaluate(() => ['dasar goblok lu', 'kamu jelek banget', 'mati aja lu', 'anjing lu', 'eres muy fea', 'kill yourself', 'pap dong', 'nice edit bro', 'keren banget videonya', 'anjing aku lucu banget', 'very bad edit'].map((t) => { const h = ncClassify(t); return h ? h.tier : ''; }));
  check('R3Q-05 the scanner knows Indonesian and Spanish abuse', scan.slice(0, 7).every((x) => x && x !== 'negative') && scan.slice(7, 10).every((x) => !x) && scan[10] === 'negative', scan);
  check('no page errors', !errs.length, errs); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
