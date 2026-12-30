/* ============================================================================
   HOW WELL A VIDEO IS SET UP  —  one number out of ten, before it goes out
   ============================================================================
   For the Publish page. It scores what is still in your hands an hour before
   you post: the title, the length for the shape it is in, whether there is a
   thumbnail, whether the description and tags are filled in.

   It is not a prediction of how the video will do, and it uses nothing from
   YouTube. It used to rate posted videos too, from their views and likes, and
   to measure this one against the channel's usual posting days. YouTube's rules
   for its API do not allow numbers made out of its numbers, so that is gone.

   1-10 AND NOT 0-100: nobody can tell 63 from 67. The floor is 1.0, because a
   video that exists is not a zero.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_RANK) return;

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d || 0); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function titleScore(t) {
    var s = String(t || ''), score = 40, len = s.length;
    if (len >= 30 && len <= 70) score += 22;          // survives mobile truncation
    else if (len >= 20 && len <= 85) score += 10;
    if (/\d/.test(s)) score += 12;                    // a number is a promise
    if (/\?/.test(s)) score += 8;                     // a question is a hook
    if (/^(how|why|what|i |we |this|the day|stop|never|do not|don't)/i.test(s)) score += 10;
    var caps = s.replace(/[^A-Z]/g, '').length;
    if (len > 8 && caps / len > 0.6) score -= 20;     // ALL CAPS reads as spam
    if (len < 15) score -= 15;
    return clamp(score, 0, 100);
  }

  /* 0-100 in, 1.0-10.0 out, one decimal. Clamped at the bottom rather than
     allowed to reach zero — see the header. */
  function outOfTen(hundred) {
    return Math.round(clamp(hundred / 10, 1, 10) * 10) / 10;
  }

  var LABELS = {
    title:      'Title',
    length:     'Length',
    thumbnail:  'Thumbnail',
    setup:      'Description'
  };

  /* No views, no likes, nothing to compare against: this scores the only
     things that are knowable in advance. */
  function draft(d) {
    d = d || {};
    var parts = { title: titleScore(d.title) };

    /* Length. The sweet spot depends on shape: a vertical clip lives or dies
       in under a minute, a landscape upload has room. Both are wide bands,
       because "the right length" is mostly a myth and only the extremes
       actually cost you. */
    var secs = num(d.duration, 0);
    if (secs > 0) {
      var vertical = d.vertical === true || (num(d.width) > 0 && num(d.height) > num(d.width));
      var lo = vertical ? 7 : 60, hi = vertical ? 60 : 900;
      if (secs >= lo && secs <= hi) parts.length = 85;
      else if (secs < lo) parts.length = clamp(Math.round(30 + (secs / lo) * 45), 0, 100);
      else parts.length = clamp(Math.round(85 - (secs / hi - 1) * 35), 25, 85);
    }

    if (typeof d.hasThumbnail === 'boolean') parts.thumbnail = d.hasThumbnail ? 90 : 25;

    /* A description and some tags are the cheapest thing on this list and the
       one most often skipped. */
    var desc = String(d.description || '').trim();
    var tags = Array.isArray(d.tags) ? d.tags.length : num(d.tags, 0);
    if (d.description !== undefined || d.tags !== undefined) {
      var setup = 30;
      if (desc.length >= 40) setup += 35;
      else if (desc.length > 0) setup += 15;
      if (tags >= 3) setup += 25;
      else if (tags > 0) setup += 12;
      parts.setup = clamp(setup, 0, 100);
    }

    /* Weighted by how much each actually moves the needle, then renormalised
       over whatever was available — a draft with no thumbnail info is scored
       out of what it does have rather than penalised for what was not asked. */
    var W = { title: 0.40, length: 0.20, thumbnail: 0.25, setup: 0.10 };
    var sum = 0, weight = 0;
    Object.keys(parts).forEach(function (k) { sum += parts[k] * (W[k] || 0.1); weight += (W[k] || 0.1); });
    var overall = weight ? sum / weight : 50;
    var worst = Object.keys(parts).sort(function (a, b) { return parts[a] - parts[b]; })[0];
    var weak = parts[worst] < 60;    /* the lowest is not always a problem */

    return {
      parts: parts,
      score: outOfTen(overall),
      weakest: weak ? worst : null,
      tip: weak ? draftTip(worst, parts, secs, d)
                : 'Nothing obvious to fix — this is set up about as well as it can be before it goes out.',
      predicted: false
    };
  }

  function draftTip(worst, parts, secs, d) {
    if (worst === 'title')
      return 'The title is the whole of the first impression. Thirty to seventy characters, with a number or a question in it.';
    /* Worded for what the caller actually passes: publish.html always has a
       frame on the canvas, so `false` here means nobody has chosen one —
       which is a different sentence from "there is no image". */
    if (worst === 'thumbnail')
      return 'The thumbnail is still whatever frame happened to be a quarter of the way in. Pick the moment and put three or four words on it — it is the only thing most people will ever see of this video.';
    if (worst === 'length') {
      /* Which side of the band it fell off, not which shape it is. Branching
         on shape alone told a three-second vertical clip it was "long for a
         vertical clip", which is the opposite of true and the opposite of
         useful. Same bands as the score above, so the words and the number
         cannot disagree. */
      var vertical = d.vertical === true || (num(d.width) > 0 && num(d.height) > num(d.width));
      var lo = vertical ? 7 : 60, hi = vertical ? 60 : 900;
      var len = secs < 60 ? Math.round(secs) + 's' : Math.round(secs / 60) + ' minutes';
      if (secs < lo)
        return 'At ' + len + ' there is not enough here to hold anyone. ' +
               (vertical ? 'Even a Short needs about ten seconds to land.'
                         : 'A landscape upload this short is a Short — post it vertical instead.');
      return 'At ' + len + ' this is long for ' + (vertical ? 'a vertical clip' : 'one upload') +
             '. ' + (vertical ? 'Under a minute holds attention'
                              : 'Under fifteen minutes holds attention') +
             ', and the cut usually improves it too.';
    }
    if (worst === 'setup')
      return 'Add a couple of lines of description and three tags. It takes a minute and it is how anybody finds this later.';
    return 'Nothing obvious to fix — this is set up about as well as it can be before it goes out.';
  }

  /* ==========================================================================
     THE LIST
     ==========================================================================
     One renderer, so the ranked channel list and the single draft card cannot
     drift apart. Styling is injected once and scoped to .ncrk.
     ========================================================================== */
  function boot() {
    if (document.getElementById('ncrk-css')) return;
    var st = document.createElement('style');
    st.id = 'ncrk-css';
    st.textContent = [
      '.ncrk{display:flex;flex-direction:column;gap:10px}',
      '.ncrk-row{display:flex;gap:13px;align-items:flex-start;padding:13px;border-radius:14px;',
        'background:var(--nc-bg2,rgba(255,255,255,.04));border:1px solid var(--nc-line,rgba(255,255,255,.09))}',
      '.ncrk-pos{flex:0 0 26px;text-align:center;font-weight:800;font-size:13px;line-height:1.1;font-family:inherit;color:var(--nc-dim,#8c96ad);padding-top:8px}',
      '.ncrk-score{flex:0 0 62px;text-align:center;border-radius:12px;padding:8px 4px;',
        'background:var(--nc-bg3,rgba(255,255,255,.05));border:1px solid var(--nc-line2,rgba(255,255,255,.12))}',
      '.ncrk-score b{display:block;font:800 1.32rem/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:-.02em}',
      '.ncrk-score i{display:block;font-style:normal;font-size:9.5px;letter-spacing:.09em;text-transform:uppercase;',
        'color:var(--nc-dim,#8c96ad);margin-top:3px}',
      '.ncrk-s9 b{color:#34d399}.ncrk-s7 b{color:#7DFF00}.ncrk-s5 b{color:#fbbf24}.ncrk-s3 b{color:#fb7185}',
      '.ncrk-main{flex:1 1 auto;min-width:0}',
      '.ncrk-title{font-weight:700;font-size:.95rem;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.ncrk-meta{font-size:11.5px;color:var(--nc-dim,#8c96ad);margin:3px 0 9px}',
      '.ncrk-parts{display:flex;flex-direction:column;gap:5px;margin-bottom:9px}',
      '.ncrk-part{display:flex;align-items:center;gap:9px;font-size:11.5px}',
      '.ncrk-part span{flex:0 0 82px;color:var(--nc-dim,#8c96ad)}',
      '.ncrk-part .t{flex:1 1 auto;height:6px;border-radius:4px;overflow:hidden;',
        'background:var(--nc-bg3,rgba(255,255,255,.07))}',
      '.ncrk-part .t i{display:block;height:100%;border-radius:4px;background:var(--nc-cyan,#00F0FF)}',
      '.ncrk-part .t.low i{background:#fb7185}.ncrk-part .t.mid i{background:#fbbf24}',
      '.ncrk-part b{flex:0 0 26px;text-align:right;font:700 11px/1 ui-monospace,monospace;color:var(--nc-dim,#8c96ad)}',
      '.ncrk-tip{font-size:12px;line-height:1.5;color:var(--nc-dim,#8c96ad)}',
      '.ncrk-tip b{color:var(--nc-text,#EAF2FF)}',
      '@media (max-width:600px){.ncrk-row{gap:9px;padding:11px}',
        '.ncrk-pos{flex-basis:18px}.ncrk-score{flex-basis:54px}.ncrk-part span{flex-basis:66px}}'
    ].join('');
    document.head.appendChild(st);
  }

  function esc(s) { return window.ncEscape(s); }
  function band(score) {
    return score >= 8.5 ? 'ncrk-s9' : score >= 7 ? 'ncrk-s7' : score >= 5 ? 'ncrk-s5' : 'ncrk-s3';
  }

  function partsHtml(parts) {
    return '<div class="ncrk-parts">' + Object.keys(parts).map(function (k) {
      var v = Math.round(parts[k]);
      var cls = v < 40 ? ' low' : (v < 65 ? ' mid' : '');
      return '<div class="ncrk-part"><span>' + esc(LABELS[k] || k) + '</span>' +
             '<span class="t' + cls + '" style="flex:1 1 auto"><i style="width:' + v + '%"></i></span>' +
             '<b>' + Math.round(v / 10) + '</b></div>';
    }).join('') + '</div>';
  }

  function rowHtml(r, opts) {
    var meta = opts && opts.meta ? opts.meta(r) : '';
    return '<div class="ncrk-row">' +
      (r.rank ? '<div class="ncrk-pos">' + r.rank + '</div>' : '') +
      '<div class="ncrk-score ' + band(r.score) + '"><b>' + r.score.toFixed(1) + '</b><i>out of 10</i></div>' +
      '<div class="ncrk-main">' +
        '<div class="ncrk-title">' + esc((r.v && r.v.title) || (opts && opts.title) || 'This video') + '</div>' +
        (meta ? '<div class="ncrk-meta">' + meta + '</div>' : '') +
        partsHtml(r.parts) +
        '<div class="ncrk-tip"><b>Do this next:</b> ' + esc(r.tip) + '</div>' +
      '</div>' +
    '</div>';
  }

  function render(el, rated, opts) {
    boot();
    if (!el) return;
    var list = Array.isArray(rated) ? rated : [rated];
    el.className = 'ncrk';
    el.innerHTML = list.map(function (r) { return rowHtml(r, opts); }).join('');
  }

  window.NC_RANK = {
    draft: draft,
    render: render,
    outOfTen: outOfTen,
    titleScore: titleScore,
    labels: LABELS
  };
})();
