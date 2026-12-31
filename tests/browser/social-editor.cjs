/* LANG-02 in the editor: a clip called "Game over" is called that in every language. */
const { open } = require('./edit-rig.cjs'); let fails = 0; const say = (ok, what, more) => { if (!ok) fails++; console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : String(more).slice(0, 400)); };
(async () => {
  const e = await open({ seed: { nc_lang: 'id' } }), p = e.p;
  const got = await p.evaluate(async () => {
    const wait = (ms) => new Promise((k) => setTimeout(k, ms)), S0 = window.__ncStore; addPic('rain', 0, 3); S().updateClip(S().clips[0].id, { name: 'Rain' }); S0.setState({ assets: S().assets.map((a) => ({ ...a, name: 'Rain' })) });
    const v = S().clips[0]; S0.setState({ clips: S().clips.concat({ ...v, id: 'tx1', kind: 'text', name: 'Game over', start: 4, text: { content: 'Game over', fontFamily: 'Inter', fontSize: 40, fontWeight: 700, color: '#fff', align: 'center', opacity: 1 } }) });
    try { ncRephrase(); } catch (x) {} await wait(1500); try { ncRephrase(); } catch (x) {} await wait(300);
    const has = (t) => [...document.querySelectorAll('span,div,p')].filter((x) => !x.children.length && x.textContent.trim() === t).length;
    return { rain: has('Rain'), hujan: has('Hujan'), over: has('Game over'), selesai: has('Permainan selesai'), where: [...document.querySelectorAll('span,div,p')].filter((x) => !x.children.length && x.textContent.trim() === 'Hujan').map((x) => x.parentElement.outerHTML.slice(0, 260)), ui: /Ekspor|Potong|Pisah/.test(document.body.innerText) };
  });
  say(got.rain >= 1 && !got.hujan, 'a file called Rain', JSON.stringify(got)); say(got.over >= 1 && !got.selesai, 'a title that says Game over', JSON.stringify(got)); say(got.ui, 'control: the buttons around it are in Indonesian', JSON.stringify(got));
  await e.close(); console.log(fails ? fails + ' FAILED' : 'all ok'); process.exit(fails ? 1 : 0);
})().catch((x) => { console.log('FAIL', String(x.stack).slice(0, 600)); process.exit(1); });
