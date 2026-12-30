/* NovaClip Family Shield — options page
   ============================================================================
   Manifest V3 forbids inline scripts: a <script> block inside options.html is
   refused by the extension CSP and the page renders empty with only a console
   warning to say why. That is exactly what happened, so this lives in its own
   file.
   ---------------------------------------------------------------------------- */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };

  var lang = 'en', say = function (t, a, b) { return NCWords.say(lang, t, a, b); };
  chrome.runtime.sendMessage({ type: 'ncfs-touched' }, function (yes) { void chrome.runtime.lastError; $('touched').hidden = yes !== true; });
  chrome.storage.local.get(['nc_family_settings', 'nc_family_log'], function (v) {
    lang = NCWords.lang(v.nc_family_settings);
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-w]').forEach(function (e) { e.textContent = say(e.textContent); });
    paintPin();
    var s = v.nc_family_settings, paired = !!s;
    if (!s) s = NCFilter.defaults('tween');

    var plats = [['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['twitch', 'Twitch']];
    var works = plats.some(function (p) { return !(s.platforms && s.platforms[p[0]] === false); }) && !!((s.categories || []).length || (s.block || []).length);
    var rows = [
      row(say('Filtering'), say(s.enabled === false ? 'off' : works ? 'on' : 'nothing is ticked'), s.enabled !== false && works),
      row(say('Age profile'), say((NCFilter.PROFILES[s.profile] || {}).label || s.profile), true),
      row(say('Categories blocked'), say('{1} of {2}', (s.categories || []).length, NCFilter.CATEGORIES.length), (s.categories || []).length > 0),
      row(say('Settings'), say(paired ? 'from the dashboard' : 'defaults — not paired yet'), paired)
    ].concat(plats.map(function (p) {
      var enabled = !(s.platforms && s.platforms[p[0]] === false);
      return row(p[1], say(enabled ? 'filtered' : 'not filtered'), enabled);
    }));
    $('status').innerHTML = rows.join('');

    var log = Array.isArray(v.nc_family_log) ? v.nc_family_log : [];
    if (!log.length) {
      $('log').innerHTML = '<p class="empty">' + esc(say('Nothing blocked yet.')) + '</p>';
    } else {
      $('log').innerHTML = '<table>' + log.slice(0, 12).map(function (e) {
        return '<tr><td>' + esc(say(e.label || e.category)) + '<br><span style="color:#6F8098;font-size:.8rem">' +
          esc(e.platform) + ' · ' + esc(say(e.where)) + ' · ' + when(e.last) + '</span></td>' +
          '<td>' + e.count + '</td></tr>';
      }).join('') + '</table>';
      $('logNote').hidden = false;
    }
  });

  /* The PIN. Checked and kept by background.js; this page only asks. */
  function paintPin() {
    chrome.storage.local.get(['nc_shield_pin'], function (v) {
      var has = !!v.nc_shield_pin;
      $('oldRow').hidden = !has;
      $('pinWhy').textContent = say(has
        ? 'A PIN is set. The Family Dashboard has to send it with every change.'
        : 'Choose a PIN now. Until there is one, the Family Dashboard cannot change these rules. Make it a different one from your Family Dashboard PIN, and do not let your child see it.');
    });
  }
  $('pinForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var a = $('pinNew').value.trim(), b = $('pinTwo').value.trim(), out = $('pinSay');
    if (!/^\d{5,12}$/.test(a)) { out.textContent = say('Use 5 to 12 digits.'); return; }
    if (/^(\d)\1+$/.test(a) || '01234567890123'.indexOf(a) >= 0) { out.textContent = say('Pick something harder to guess than that.'); return; }
    if (a !== b) { out.textContent = say('The two do not match.'); return; }
    chrome.runtime.sendMessage({ type: 'ncfs-set-pin', pin: a, old: $('pinOld').value.trim() }, function (r) {
      r = r || {};
      out.textContent = r.ok ? say('Saved. Use this PIN when the dashboard asks for it.')
        : r.error === 'locked' ? say('Too many wrong tries. Wait {1} minutes.', r.minutes)
        : r.error === 'wrong_pin' ? say('That is not the current PIN. {1} tries left.', r.left)
        : say('That did not save. Close this page, open it again and retry.');
      if (r.ok) { $('pinNew').value = $('pinTwo').value = $('pinOld').value = ''; paintPin(); }
    });
  });

  function row(label, value, good) {
    return '<div class="row"><span>' + esc(label) + '</span>' +
      '<span class="pill ' + (good ? 'on' : 'off') + '">' + esc(value) + '</span></div>';
  }
  function when(t) {
    var m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return say('just now');
    if (m < 60) return say('{1} min ago', m);
    var h = Math.round(m / 60);
    return h < 24 ? say('{1}h ago', h) : say('{1}d ago', Math.round(h / 24));
  }
})();
