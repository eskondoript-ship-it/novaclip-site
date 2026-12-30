const { rig } = require('./rig.cjs'); (async () => {
  const r = await rig(), c = await r.newCtx({ viewport: { width: 900, height: 900 }, locale: 'id-ID' }), p = await c.newPage(); await p.addInitScript(() => { localStorage.setItem('nc_user_age', '15'); localStorage.setItem('nc_consent', 'no'); });
  const list = (process.env.PAGES || '').split(' ');
  for (const f of list) { try { await p.goto('https://novaclip.org/' + f, { waitUntil: 'load' }); await p.waitForTimeout(1500);
    const out = await p.evaluate(() => { const EN = /\b(the|and|your|you|is|are|of|to|with|for|this|that|not|yet|from|nobody|every|what|how|can|per|on|by|Showing|Terms)\b/i, got = new Set(), w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (!e || /^(SCRIPT|STYLE|TEXTAREA|OPTION|NOSCRIPT)$/.test(e.tagName)) continue; const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t.length > 2 && EN.test(t)) got.add((e.offsetParent ? '' : '(hidden) ') + t.slice(0, 220)); } return { title: document.title, h1: (document.querySelector('h1') || {}).innerText, left: [...got] }; });
    console.log('## ' + f + ' | ' + out.title + ' | ' + (out.h1 || '').replace(/\n/g, ' ')); out.left.slice(0, 40).forEach((x) => console.log('   ' + x)); } catch (e) { console.log('## ' + f + ' ERR ' + e.message.slice(0, 100)); } }
  process.exit(0); })();
