/* ============================================================================
   tools-search.js — the search box of the tools page
   ============================================================================
   It used to look for the letters typed, all of them together, in the English
   name and description. So "cm to inches" found nothing (the tool is called
   "Centimetres to inches"), and somebody reading the page in Indonesian could
   not find a tool by the name on its own card.

   Now every word typed is looked for by itself, in any order: in the English
   text, in the translation shown on the card, in the short name of a unit, its
   singular and plural, the American spelling and the Indonesian word for it.
   "X to Y" also knows which way round it goes.

     ncToolSearch(list, 'cm to inches')   -> the tools that match, best first
   ========================================================================== */
(function () {
  'use strict';
  /* What people call a unit, beside its own names. By its singular name. */
  var ALSO = {
    'metre': 'm', 'kilometre': 'kilometer', 'centimetre': 'sentimeter senti', 'millimetre': 'milimeter mili',
    'inch': 'inci', 'foot': 'kaki', 'mile': 'mil', 'yard': 'yar',
    'kilogram': 'kgs kilo', 'gram': 'grams', 'pound': 'lbs pon', 'ounce': 'ons', 'tonne': 'ton', 'milligram': 'miligram',
    'litre': 'liter', 'millilitre': 'mililiter', 'US cup': 'cangkir', 'metric cup': 'cangkir', 'US gallon': 'galon', 'imperial gallon': 'galon',
    'US tablespoon': 'tbsp sendok makan', 'metric tablespoon': 'tbsp sendok makan', 'US teaspoon': 'tsp sendok teh', 'metric teaspoon': 'tsp sendok teh',
    'US fluid ounce': 'oz', 'imperial fluid ounce': 'oz',
    'square metre': 'sqm meter persegi', 'square kilometre': 'kilometer persegi', 'square foot': 'sqft kaki persegi', 'hectare': 'hektare hektar',
    'second': 'sec secs detik', 'minute': 'mins menit', 'hour': 'hrs jam', 'day': 'hari', 'week': 'minggu', 'month': 'bulan', 'year': 'yrs tahun', 'century': 'abad',
    'kilometre per hour': 'km h kmh kilometer jam', 'metre per second': 'm s meter detik', 'mile per hour': 'mil jam',
    'Celsius': 'centigrade celcius', 'Fahrenheit': 'farenheit',
    'kilobyte': 'kb', 'calorie': 'kalori', 'kilocalorie': 'kilokalori kalori'
  };
  var BASE = { 2: 'bin biner', 8: 'oct oktal', 10: 'dec desimal', 16: 'hex heksadesimal' };
  var CITY = { 'Asia/Jakarta': 'WIB indonesia', 'Asia/Makassar': 'WITA indonesia bali', 'Asia/Jayapura': 'WIT indonesia papua',
    'UTC': 'gmt', 'America/New_York': 'et edt', 'America/Los_Angeles': 'pt pdt', 'America/Chicago': 'ct cdt' };
  /* novatools/ names its units by the short form: 'cm to inch', 'sq foot to acre'. */
  var LONG = { m: 'metre', km: 'kilometre', cm: 'centimetre', mm: 'millimetre', kg: 'kilogram', g: 'gram', mg: 'milligram', lb: 'pound', oz: 'ounce', ml: 'millilitre', 'fl oz': 'fluid ounce',
    MB: 'megabyte', KB: 'kilobyte', GB: 'gigabyte', TB: 'terabyte', PB: 'petabyte', 'km/h': 'kilometre per hour', 'm/s': 'metre per second', mph: 'mile per hour', kJ: 'kilojoule', kcal: 'kilocalorie', kWh: 'kilowatt hour', px: 'pixel', pt: 'point' };
  function short(u) {
    var l = LONG[u] || u.replace(/^sq /, 'square ').replace(/metre$/, 'metre');
    return bag([u, l, l.replace(/foot/, 'feet'), /(?:ch|x|s)$/.test(l) ? l + 'es' : l.replace(/y$/, 'ie').replace(/( per .*)?$/, 's$1'), ALSO[l] || ''].join(' '));
  }
  /* Words that say nothing about which tool is meant. */
  var SMALL = /^(to|into|ke|dan|and|or|atau|the|a|an|of|for|untuk|dari|from|with|dengan|in|di|yang|free|gratis|online|tool|tools|alat|berapa|how|many|much|is)$/;

  /* One spelling for both sides, without accents. */
  function plain(s) {
    return String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/metre/g, 'meter').replace(/litre/g, 'liter').replace(/colour/g, 'color')
      .replace(/gramme/g, 'gram').replace(/grey/g, 'gray').replace(/jpeg/g, 'jpg');
  }
  function words(s) { return s.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean); }
  /* The words between spaces, both as written and in the one spelling, so that
     "centimetr" still finds its tool while it is being typed. */
  function bag(s) { var a = words(String(s).toLowerCase()).concat(words(plain(s))); return ' ' + a.join(' ') + ' '; }

  /* What the card says in the language of the page. */
  function shown(en) {
    var l = ''; try { l = localStorage.getItem('nc_lang') || document.documentElement.lang || ''; } catch (e) {}
    if (!l || l === 'en') return '';
    var row = (window.NC_PHRASES || {})[en]; if (row) return row[l] || '';
    var P = window.NC_PHRASE_PATTERNS || [];
    for (var i = 0; i < P.length; i++) { var m = P[i].re.exec(en); if (m) return P[i][l] ? P[i][l].replace(/\$(\d)/g, function (_, d) { return m[+d] || ''; }) : ''; }
    return '';
  }
  function side(t, u) {
    if (typeof u === 'string') return short(u);
    if (t.gen === 'unit') return bag([u[0].replace(/_.*/, ''), u[1], u[2], ALSO[u[1]] || ''].join(' '));
    if (t.gen === 'base') return bag([u[1], 'base', u[0], BASE[u[0]] || ''].join(' '));
    if (t.gen === 'tz') return bag([u[0].replace(/_.*/, ''), u[1], CITY[u[2]] || ''].join(' '));
    return '';
  }

  var kept = new WeakMap();
  function entry(t, key) {
    var e = kept.get(t);
    if (e && e.key === key) return e;
    e = { key: key };
    if (t.from && t.to) { e.from = side(t, t.from); e.to = side(t, t.to); e.all = e.from + e.to + bag(t.name + ' ' + t.desc + (t.gen === 'tz' ? ' waktu jam zona' : '')); e.flat = ''; }
    else {
      var n = shown(t.name), d = shown(t.desc);
      e.name = bag(t.name + ' ' + n); e.all = e.name + bag(t.desc + ' ' + d);
      e.flat = plain(t.name + ' ' + t.desc + ' | ' + n + ' ' + d);
    }
    kept.set(t, e); return e;
  }
  /* 0 = one of the words is not there, 1 = each is the start of one, 2 = each is one */
  function has(where, ws) {
    var all = 2;
    for (var i = 0; i < ws.length; i++) {
      if (where.indexOf(' ' + ws[i] + ' ') >= 0) continue;
      if (where.indexOf(' ' + ws[i]) < 0) return 0;
      all = 1;
    }
    return all;
  }

  window.ncToolSearch = function (list, text) {
    var q = plain(text).trim().replace(/\s+/g, ' ');
    if (!q) return list;
    var key = 'x'; try { key = (localStorage.getItem('nc_lang') || '') + !!window.NC_PHRASES + !!window.NC_ID_LOADED; } catch (e) {}
    var ws = words(q), some = ws.filter(function (w) { return !SMALL.test(w); }); if (some.length) ws = some;
    var way = /^(.+?)\s*(?:\s(?:to|into|in|ke|2|berapa)\s|=|\u2192|->)\s*(.+)$/.exec(q), a = null, b = null;
    if (way) {
      /* "10 cm to inches": the ten is for the tool, not for the search. */
      var no = function (w) { return !SMALL.test(w); }, L = words(way[1]).filter(no), R = words(way[2]).filter(no), un = L.filter(function (w) { return !/^\d+$/.test(w); });
      a = un.length ? un : L; b = R; if (!a.length || !b.length) a = null;
    }
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i], e = entry(t, key), s = -1, h;
      if (e.from) {
        if (a) { h = Math.min(has(e.from, a), has(e.to, b)); if (h) s = h === 2 ? 1 : 3; }
        if (s < 0 && ws.length && (!a || (t.gen && t.gen !== 'unit'))) { h = has(e.all, ws); if (h) s = h === 2 ? 1 : 3; }
      } else {
        if (ws.length && has(e.name, ws)) s = 0;
        else if (ws.length && has(e.all, ws)) s = 2;
        else if (q.length > 2 || /[^\x00-\x7f]/.test(q)) { if (e.flat.indexOf(q) >= 0) s = 4; }
      }
      if (s >= 0) out.push([s, i, t]);
    }
    out.sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; });
    return out.map(function (x) { return x[2]; });
  };
  /* The same for one short name, for the sound board. */
  window.ncNameMatches = function (name, text) {
    var q = plain(text).trim(); if (!q) return true;
    var s = plain(name + ' | ' + shown(name)); return s.indexOf(q.replace(/\s+/g, ' ')) >= 0 || !!has(bag(s), words(q));
  };
})();
