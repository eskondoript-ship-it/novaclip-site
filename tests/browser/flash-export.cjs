/* IS AN EXPORT CHECKED FOR FLASHING? (R3F-17)  Two pictures cut back and forth, exported for real:
   ten cuts a second must bring the warning, one cut a second must not.   node tests/browser/flash-export.cjs */
const { rig } = require('./rig.cjs'), { seed } = require('./seed.cjs');
(async () => {
  const r = await rig(); let bad = 0;
  for (const [name, gap, want] of [['ten cuts a second', 0.1, true], ['one cut a second', 1, false]]) {
    const c = await r.newCtx({ acceptDownloads: true }), p = await c.newPage(); await seed(p, { nc_trial_off: '1' }); await p.goto('https://novaclip.org/editor.html');
    await p.waitForFunction(() => window.__ncStore && window.NC_EXPORT_OFFLINE && window.__ncStamp, null, { timeout: 30000 });
    await p.evaluate(async (gap) => {
      const pic = (c) => { const k = document.createElement('canvas'); k.width = 640; k.height = 360; const g = k.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 640, 360); return k.toDataURL('image/png'); };
      const S = () => window.__ncStore.getState(), a = (id, c) => ({ id, name: id + '.png', kind: 'image', url: pic(c), duration: 5, width: 640, height: 360, thumbnail: '', createdAt: Date.now() });
      S().addAssets([a('w', '#eeeeee'), a('b', '#101010')]);
      const t = S().tracks.filter((x) => x.kind === 'video')[0].id;
      for (let i = 0; i * gap < 2; i++) { S().addClipFromAsset(i % 2 ? 'b' : 'w', t, i * gap); const l = S().clips[S().clips.length - 1]; S().updateClip(l.id, { start: i * gap, duration: gap }); }
      window.__ncStore.setState({ exportOpen: true, exportSettings: { resolution: '', aspect: 'project', quality: 480, fps: 30, bitrate: 2, codec: 'H.264', format: 'MP4' } });
    }, gap);
    await p.waitForTimeout(700);
    const dl = p.waitForEvent('download', { timeout: 90000 }); await p.getByRole('button', { name: 'Start Export' }).click();
    await dl; await p.waitForTimeout(400);
    const got = await p.evaluate(() => ({ f: NC_EXPORT_OFFLINE.flash, path: (NC_EXPORT_OFFLINE.last || {}).path, frames: (NC_EXPORT_OFFLINE.last || {}).frames, say: (document.querySelector('#ncexpsay .t') || {}).textContent || '' }));
    const ok = !!got.f && got.f.over === want && /flashes fast/.test(got.say) === want; if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(got)); await p.close();
  }
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
