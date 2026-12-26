/* ============================================================================
   CREATOR LEVEL  —  what you have done here, not how big your channel is
   ============================================================================
   There was a creator level before, read off a YouTube channel's subscribers.
   YouTube's rules for its API do not allow an app to make numbers out of its
   numbers, so this one uses none: it counts work done on NovaClip, from the same
   record the certificates use (nc_skills) and the longest daily streak. It works
   for somebody with no channel at all.

   WHAT IT IS NOT. Not NovaCoins: those are spent, and can come from playing. Not a
   judgement of a video: nothing here watches one, and it does not say it does.

   MAKING THINGS COUNTS MOST, AND HAS NO CEILING. Everything else stops counting at
   some point, so a level cannot be reached by pressing one easy button all day.
   Nothing leaves the device. Goes with progress.html, after nova.js.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_LEVEL) return;

  /* skill, points each, most points it can bring (0: no ceiling) */
  var WORTH = [
    ['edit_export', 10, 0,   'Videos exported'],
    ['editing',      8, 0,   'Videos published or animated'],
    ['focus',        5, 150, 'Focus blocks finished'],
    ['trend_scan',   4, 120, 'Trend scans'],
    ['idea_save',    3, 90,  'Ideas saved'],
    ['community',    2, 40,  'Community posts'],
    ['ai_ask',       1, 60,  'Questions to the AI tutors'],
    ['reaction',     1, 20,  'Reaction games'],
    ['aim',          1, 20,  'Target games']
  ];
  var STREAK = [3, 300];                         /* a day of the longest streak */
  var AT = [0, 20, 60, 120, 220, 360, 560, 820, 1200, 1700];
  var NAMES = ['First Cut', 'Finding Your Feet', 'Clip Maker', 'Storyteller', 'On a Roll', 'Editor', 'Trend Reader', 'Showrunner', 'Studio Head', 'Master Maker'];

  function n(v) { v = Math.floor(Number(v)); return isFinite(v) && v > 0 ? v : 0; }
  function read() {
    var s = {}, best = 0;
    try { s = JSON.parse(localStorage.getItem('nc_skills') || '{}') || {}; } catch (e) {}
    try { best = typeof window.ncStreakState === 'function' ? n(window.ncStreakState().best) : 0; } catch (e) {}
    return { skills: s, best: best };
  }

  function level(from) {
    var d = from || read(), rows = [], total = 0;
    WORTH.forEach(function (w) {
      var did = n(d.skills[w[0]]), pts = did * w[1];
      if (w[2]) pts = Math.min(w[2], pts);
      total += pts;
      rows.push({ id: w[0], label: w[3], did: did, pts: pts, each: w[1], full: !!w[2] && pts >= w[2] });
    });
    var st = Math.min(STREAK[1], n(d.best) * STREAK[0]);
    total += st;
    rows.push({ id: 'streak', label: 'Longest daily streak', did: n(d.best), pts: st, each: STREAK[0], full: st >= STREAK[1] });
    var i = 0;
    while (i + 1 < AT.length && total >= AT[i + 1]) i++;
    var next = i + 1 < AT.length ? AT[i + 1] : 0;
    return { n: i + 1, of: AT.length, name: NAMES[i], total: total, next: next, toNext: next ? next - total : 0,
             /* a full bar means the next level and nothing else */
             pct: next ? Math.min(99, Math.floor((total - AT[i]) / (next - AT[i]) * 100)) : 100, rows: rows };
  }

  function css() {
    if (document.getElementById('ncml-css')) return;
    var s = document.createElement('style');
    s.id = 'ncml-css';
    s.textContent = '.ncml{border:1px solid var(--nc-line2,rgba(255,255,255,.14));border-radius:16px;background:var(--nc-bg2,rgba(255,255,255,.04));padding:16px 18px;margin:0 0 18px;color:var(--nc-text,#EAF2FF)}' +
      '.ncml h2{font-size:1rem;margin:0}.ncml-top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:8px}' +
      '.ncml-n{font-weight:800;font-size:1.9rem;line-height:1.1}.ncml-name{font-weight:700;font-size:1.05rem;min-width:0}' +
      '.ncml-bar{height:9px;border-radius:999px;margin:12px 0 8px;overflow:hidden;background:var(--nc-bg3,rgba(255,255,255,.08))}' +
      '.ncml-bar i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,#7C5CFF,#00E5FF)}' +
      '.ncml-dim{font-size:.85rem;line-height:1.6;color:var(--nc-dim,#8c96ad);margin:0}' +
      '.ncml ul{list-style:none;margin:12px 0;padding:0;display:grid;gap:6px 18px;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))}' +
      '.ncml li{display:flex;gap:8px;font-size:.86rem;align-items:baseline}.ncml li span:first-child{flex:1 1 auto;min-width:0}' +
      '.ncml li b{font-variant-numeric:tabular-nums}.ncml li i{font-style:normal;color:var(--nc-dim,#8c96ad);min-width:3.6em;text-align:right}';
    document.head.appendChild(s);
  }
  function put(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function render(where) {
    var box = typeof where === 'string' ? document.getElementById(where) : where;
    if (!box) return null;
    css();
    var l = level();
    box.textContent = '';
    var card = put('section', 'ncml');
    card.appendChild(put('h2', '', 'Creator level'));
    var top = put('div', 'ncml-top');
    top.appendChild(put('span', 'ncml-n', String(l.n)));
    top.appendChild(put('span', 'ncml-name', l.name));
    card.appendChild(top);
    var bar = put('div', 'ncml-bar'), fill = put('i');
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100'); bar.setAttribute('aria-valuenow', String(l.pct));
    fill.style.width = Math.max(2, l.pct) + '%'; bar.appendChild(fill); card.appendChild(bar);
    var line = put('p', 'ncml-dim');
    if (l.next) { line.appendChild(put('b', '', String(l.toNext))); line.appendChild(document.createTextNode(' ')); line.appendChild(put('span', '', 'points to the next level')); }
    else line.textContent = 'That is the top level.';
    card.appendChild(line);
    var ul = put('ul');
    l.rows.forEach(function (r) {
      var li = put('li');
      li.appendChild(put('span', '', r.label)); li.appendChild(put('b', '', String(r.did))); li.appendChild(put('i', '', '+' + r.pts));
      ul.appendChild(li);
    });
    card.appendChild(ul);
    card.appendChild(put('p', 'ncml-dim', 'It counts what you do on NovaClip. Making videos counts most. Nothing from YouTube is used, so you do not need a channel.'));
    box.appendChild(card);
    if (typeof window.ncRephrase === 'function') window.ncRephrase();
    return l;
  }
  window.NC_LEVEL = { level: level, render: render, at: AT, names: NAMES };
})();
