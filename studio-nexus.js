/* ============================================================================
   NOVACLIP STUDIO — THE TABS, THE VIDEOS AND THE RETENTION CURVE
   ============================================================================
   studio-nexus.css is the look. Three things on the Studio dashboard:

     THE VIEW TABS        Overview / Videos / Retention
     THE VIDEOS           every upload with its own views, likes and comments
     THE RETENTION CURVE  how far through a video people actually get

   ONLY WHAT YOUTUBE REPORTS. This file used to work numbers out of YouTube's: a
   score out of ten for every video, "3x your usual", how far to the next round
   number, what fell where on the curve. YouTube's rules for its API do not allow
   an app to make new numbers from its data, so those are gone. Show a number as
   it came, or do not show it: no sums, ratios, ranks or ratings here.

   HOW IT GETS THE DATA. Handed to it: analytics.html holds its state in `let`
   bindings, which are not properties of window, so they are passed to
   NX.refresh(). The one thing fetched here is the retention curve, with the
   page's own yta(). The three files go together.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NX) return;

  var D = { uploads: [], upErr: '', days: 28, yta: null, more: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return window.ncEscape(s); }
  function gone(e) { return typeof window.ncYtGone === 'function' && window.ncYtGone(e); }
  var AGAIN = 'Your YouTube connection has run out. Google only gives it for about an hour at a time. Press ' +
    '<a href="#" onclick="ncReconnect();return false;" style="color:#22d3ee">reconnect</a> and it carries on.';
  /* why there are no videos: YouTube's own refusal, or a channel that has none */
  function noVideos() {
    return D.upErr === 'gone' ? AGAIN : D.upErr ? 'YouTube did not send your videos: ' + esc(D.upErr) : 'No public uploads came back for this channel yet.';
  }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }

  /* ==========================================================================
     THE VIEW TABS
     ==========================================================================
     The panels are already on the page, so this shows and hides the ones that
     belong to each view: nothing is fetched again by changing tab. */
  var PANELS = ['perfbox', 'nxRetainBox', 'nxVideos'];
  var VIEWS = {
    overview:  ['perfbox'],
    videos:    ['nxVideos'],
    retention: ['nxRetainBox', 'perfbox']
  };
  var TABS = [['overview', 'Overview'], ['videos', 'Videos'], ['retention', 'Retention']];

  function show(id, on) {
    var el = $(id);
    if (el) el.style.display = on ? '' : 'none';
  }

  function select(view) {
    var wanted = VIEWS[view] || VIEWS.overview;
    PANELS.forEach(function (id) { show(id, wanted.indexOf(id) >= 0); });
    var row = $('nxTabs');
    if (row) row.querySelectorAll('.nx-tab').forEach(function (b) {
      b.setAttribute('aria-selected', b.dataset.v === view ? 'true' : 'false');
    });
    /* Chart.js sizes to the container, and a canvas laid out while its parent
       was display:none comes back 0 high. Ask every chart to remeasure once
       the panels are visible again. */
    requestAnimationFrame(function () {
      try {
        if (window.Chart && Chart.instances) {
          Object.keys(Chart.instances).forEach(function (k) { Chart.instances[k].resize(); });
        }
      } catch (e) {}
      if (view === 'retention') retentionBoot();
      if (view === 'videos') videosBoot();
    });
  }

  function tabs() {
    var row = $('nxTabs');
    if (!row || row.dataset.built) return;
    row.dataset.built = '1';
    row.setAttribute('role', 'tablist');
    row.innerHTML = TABS.map(function (t) {
      return '<button class="nx-tab" type="button" role="tab" data-v="' + t[0] + '" ' +
             'aria-selected="' + (t[0] === 'overview') + '">' + t[1] + '</button>';
    }).join('');
    row.querySelectorAll('.nx-tab').forEach(function (b) {
      b.onclick = function () { select(b.dataset.v); };
    });
    select('overview');
  }

  /* ==========================================================================
     THE VIDEOS
     ========================================================================== */
  var list = { q: '', sort: 'new' };

  function fmtAge(d) {
    var days = Math.floor((Date.now() - d.getTime()) / 86400000);
    if (days < 30 && window.ncAgo) return window.ncAgo(d.getTime());
    if (days < 1) return 'today';
    if (days < 2) return 'yesterday';
    if (days < 30) return days + ' days ago';
    var months = Math.round(days / 30.4);
    if (months < 24) return months + ' month' + (months > 1 ? 's' : '') + ' ago';
    return Math.round(months / 12) + ' years ago';
  }

  function videosBoot() {
    var s = $('nxoSearch'), so = $('nxoSort');
    if (s && !s.dataset.built) {
      s.dataset.built = '1';
      s.addEventListener('input', function () { list.q = s.value.trim().toLowerCase(); videosDraw(); });
    }
    if (so && !so.dataset.built) {
      so.dataset.built = '1';
      so.addEventListener('change', function () { list.sort = so.value; videosDraw(); });
    }
    videosDraw();
  }

  function videosDraw() {
    var grid = $('nxoGrid');
    if (!grid) return;
    var ups = D.uploads || [], foot = $('nxoNote'), m = D.more;
    /* how much of the channel is in this list, when it is not all of it */
    if (foot) foot.textContent = !m || !ups.length ? '' : m.busy ? 'Loading the older videos…'
      : m.stopped === 'error' ? 'The older videos did not load. These are the newest ' + ups.length + ' of ' + m.all + '.'
      : 'These are the newest ' + ups.length + ' of ' + m.all + ' videos.';
    if (!ups.length) {
      grid.innerHTML = '<p class="nxo-empty">' + noVideos() + '</p>';
      return;
    }
    var rows = ups.filter(function (v) { return !list.q || String(v.title).toLowerCase().indexOf(list.q) >= 0; });
    rows.sort(list.sort === 'views' ? function (a, b) { return b.views - a.views; } : function (a, b) { return b.date - a.date; });
    if (!rows.length) {
      grid.innerHTML = '<p class="nxo-empty">Nothing matches “' + esc(list.q) + '”.</p>';
      return;
    }
    grid.innerHTML = rows.map(function (v) {
      return '<a class="nxo-card" href="https://www.youtube.com/watch?v=' + esc(v.id) + '" ' +
             'target="_blank" rel="noopener noreferrer" title="' + esc(v.title) + '">' +
        /* No thumbnail is rare but real: a very new upload, or one still being
           processed. The first letter reads as a picture that has not arrived. */
        '<div class="nxo-thumb">' +
          (v.thumb
            ? '<img src="' + esc(v.thumb) + '" alt="" loading="lazy" decoding="async">'
            : '<span class="nxo-noimg">' + esc((v.title || '?').trim().charAt(0).toUpperCase()) + '</span>') +
        '</div>' +
        '<div class="nxo-body">' +
          '<div class="nxo-title">' + esc(v.title) + '</div>' +
          '<div class="nxo-meta">' + [[v.views, 'view'], [v.likes, 'like'], [v.comments, 'comment']].map(function (x) {
            /* hidden likes and switched-off comments have no number: nothing is said, not 0 */
            return x[0] === null ? '' : '<span>' + num(x[0]).toLocaleString(window.NC_LOCALE) + ' ' + x[1] + (x[0] === 1 ? '' : 's') + '</span>';
          }).concat('<span>' + fmtAge(v.date) + '</span>').filter(Boolean).join(' · ') + '</div>' +
        '</div></a>';
    }).join('');
  }

  /* ==========================================================================
     THE RETENTION CURVE
     ==========================================================================
     audienceWatchRatio against elapsedVideoTimeRatio: for each 1% of the way
     through the video, what share of viewers were still there. It is the one
     report in the Analytics API that answers "where did they go". */
  var retainChart = null;
  var retainFor = null, retainRun = 0;
  function wipeCurve() { if (retainChart) { try { retainChart.destroy(); } catch (e) {} retainChart = null; } }

  function retentionBoot() {
    var pick = $('nxPick');
    if (!pick) return;
    if (pick.dataset.built) { retention(pick.value); return; }      /* the period may have changed since */
    var ups = (D.uploads || []).slice(0, 25);
    if (!ups.length) {
      var w = $('nxRetainNote');
      pick.innerHTML = ''; wipeCurve(); retainFor = null; retainRun++;
      if (w) { if (D.upErr) note(noVideos(), true); else w.textContent = 'Once this page has your uploads, pick one here and it will show where people stopped watching.'; }
      return;
    }
    pick.dataset.built = '1';
    pick.innerHTML = ups.map(function (v) {
      return '<option value="' + esc(v.id) + '">' + esc(String(v.title).slice(0, 70)) + '</option>';
    }).join('');
    pick.onchange = function () { retention(pick.value); };
    retention(ups[0].id);
  }

  function note(msg, warn) {
    var n = $('nxRetainNote');
    if (!n) return;
    n.innerHTML = msg;
    n.style.color = warn ? '#fbbf24' : '';
  }

  async function retention(videoId) {
    if (!videoId || typeof D.yta !== 'function' || typeof Chart === 'undefined') return;
    /* The curve on screen is always the one named in the picker: the old one goes
       first, and an answer to an earlier question is dropped. */
    var key = videoId + ' ' + D.days, run;
    if (retainFor === key) return;
    retainFor = key; run = ++retainRun;
    wipeCurve();
    note('Reading the retention curve…');

    var rows;
    try {
      var j = await D.yta({
        metrics: 'audienceWatchRatio,relativeRetentionPerformance',
        dimensions: 'elapsedVideoTimeRatio',
        filters: 'video==' + videoId,
        sort: 'elapsedVideoTimeRatio'
      });
      if (run !== retainRun) return;
      rows = j.rows || [];
    } catch (e) {
      if (run !== retainRun) return;
      /* The same 403 the performance panels handle, and the same fix. Worth
         its own message because somebody may only ever open this tab. */
      var scope = e.code === 403 || /scope|permission|insufficient/i.test(e.message || '');
      note(gone(e) ? AGAIN : scope
        ? '<b>This needs the analytics permission.</b> Press ' +
          '<a href="#" onclick="ncReconnect();return false;" style="color:#22d3ee">reconnect</a> ' +
          'and allow “View YouTube Analytics reports”.'
        : 'YouTube would not return the retention curve: ' + esc(e.message), true);
      retainFor = null;
      return;
    }

    if (!rows.length) {
      note('YouTube has no retention data for this video yet. It needs a few hundred views ' +
           'before the curve means anything, and very new uploads have none at all.', true);
      return;
    }

    var pcts = rows.map(function (r) { return Math.round(num(r[0]) * 100); });
    var ratio = rows.map(function (r) { return Math.round(num(r[1]) * 1000) / 10; });

    var el = $('nxRetainChart');
    if (!el) return;
    retainChart = new Chart(el.getContext('2d'), {
      type: 'line',
      data: {
        labels: pcts.map(function (p) { return p + '%'; }),
        datasets: [{
          label: 'Still watching',
          data: ratio,
          borderColor: '#22d3ee',
          backgroundColor: 'rgba(34,211,238,0.14)',
          fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: function (c) { return c.parsed.y + (c.parsed.y > 100 ? '% — watched again' : '% still watching'); } } }
        },
        scales: {
          x: { ticks: { color: '#7E8AA6', font: { size: 9 }, maxRotation: 0, autoSkip: true },
               grid: { color: 'rgba(255,255,255,0.05)' },
               title: { display: true, text: 'How far through the video', color: '#7E8AA6', font: { size: 10 } } },
          y: { ticks: { color: '#7E8AA6', font: { size: 9 }, callback: function (v) { return v + '%'; } },
               grid: { color: 'rgba(255,255,255,0.05)' }, beginAtZero: true }
        }
      }
    });

    note('<span>Every point is a moment in the video and the share of viewers still there. ' +
         'Straight from your channel — where the line stays flat, people stayed.</span>' +
         /* YouTube counts every time a part is watched, so a Short that loops is above 100% */
         (Math.max.apply(null, ratio) > 100 ? ' <span>Above 100% means that people watched that part again.</span>' : ''));
  }

  window.NX = {
    refresh: function (ctx) {
      /* Merge rather than replace: the page calls this as each answer arrives. */
      var wasDays = D.days;
      if (ctx) Object.keys(ctx).forEach(function (k) {
        if (ctx[k] !== undefined) D[k] = ctx[k];
      });
      /* The curve is measured over the same window as everything else, so
         28 -> 90 is a different curve: drop the one that is showing. */
      var pick = $('nxPick'), open = function (id) { return $(id) && $(id).style.display !== 'none'; };
      try { tabs(); } catch (e) { console.warn('nx tabs', e); }
      /* Another channel, or the same one read again: its videos, not the last one's. */
      if (ctx && ctx.uploads) {
        if (pick) delete pick.dataset.built;
        retainFor = null;
        if (open('nxVideos')) videosBoot();
        if (open('nxRetainBox')) retentionBoot();
      } else if (ctx && ctx.more !== undefined) { if (open('nxVideos')) videosDraw();
      } else if (wasDays !== D.days && pick && pick.value && open('nxRetainBox')) retention(pick.value);
    },
    select: select
  };
})();
