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

  var D = { uploads: [], days: 28, yta: null };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return window.ncEscape(s); }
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
    var ups = D.uploads || [];
    if (!ups.length) {
      grid.innerHTML = '<p class="nxo-empty">No public uploads came back for this channel yet.</p>';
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
          '<div class="nxo-meta">' + num(v.views).toLocaleString() + (v.views === 1 ? ' view' : ' views') + ' · ' +
            num(v.likes).toLocaleString() + (v.likes === 1 ? ' like' : ' likes') + ' · ' +
            num(v.comments).toLocaleString() + (v.comments === 1 ? ' comment' : ' comments') + ' · ' + fmtAge(v.date) + '</div>' +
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
  var retainFor = null;

  function retentionBoot() {
    var pick = $('nxPick');
    if (!pick || pick.dataset.built) return;
    var ups = (D.uploads || []).slice(0, 25);
    if (!ups.length) {
      var w = $('nxRetainNote');
      if (w) w.textContent = 'Once this page has your uploads, pick one here and it will show where people stopped watching.';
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
    if (retainFor === videoId) return;
    retainFor = videoId;
    note('Reading the retention curve…');

    var rows;
    try {
      var j = await D.yta({
        metrics: 'audienceWatchRatio,relativeRetentionPerformance',
        dimensions: 'elapsedVideoTimeRatio',
        filters: 'video==' + videoId,
        sort: 'elapsedVideoTimeRatio'
      });
      rows = j.rows || [];
    } catch (e) {
      /* The same 403 the performance panels handle, and the same fix. Worth
         its own message because somebody may only ever open this tab. */
      var scope = e.code === 403 || /scope|permission|insufficient/i.test(e.message || '');
      note(scope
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
      if (retainChart) { try { retainChart.destroy(); } catch (e) {} retainChart = null; }
      return;
    }

    var pcts = rows.map(function (r) { return Math.round(num(r[0]) * 100); });
    var ratio = rows.map(function (r) { return Math.round(num(r[1]) * 1000) / 10; });

    if (retainChart) { try { retainChart.destroy(); } catch (e) {} }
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
          tooltip: { callbacks: { label: function (c) { return c.parsed.y + '% still watching'; } } }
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

    note('Every point is a moment in the video and the share of viewers still there. ' +
         'Straight from your channel — where the line stays flat, people stayed.');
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
      if (wasDays !== D.days) {
        retainFor = null;
        var pick = $('nxPick');
        if (pick && pick.value && $('nxRetainBox') && $('nxRetainBox').style.display !== 'none') retention(pick.value);
      }
      try { tabs(); } catch (e) { console.warn('nx tabs', e); }
    },
    select: select
  };
})();
