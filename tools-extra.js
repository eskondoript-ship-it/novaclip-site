/* ============================================================================
   NOVATOOLS — the hand-built additions
   ============================================================================
   tools-data.js generates the conversion families. This file is the opposite:
   every tool here is its own thing, with its own interface and its own logic,
   across the categories that were asked for — text, developer, images, audio,
   video, generators, maths, marketing and AI.

   THE RULE THIS FILE FOLLOWS

   Nothing that needs a key, a server or a model download. Everything runs in
   the tab, on the visitor's own data. That is not a limitation being
   worked around, it is the whole promise of the page: "nothing uploads" is
   true of every tool in this file. The three marked Assistant are in tools.html.

   Which is why the AI category here is small and does what it says. Tools that
   would need a model are not listed as "coming soon" — they are not listed.
   ========================================================================== */
(function () {
  'use strict';
  if (window.NC_TOOLS_EXTRA) return;

  var L = [];      // catalogue entries
  var M = {};      // implementations

  /* Shorthands matching tools.html's own helpers, so these look native. */
  function ta(id, ph) {
    return "<textarea id='" + id + "' placeholder='" + ph + "'></textarea>";
  }
  function inp(id, ph, val, type) {
    return "<input id='" + id + "'" + (type ? " type='" + type + "'" : '') +
           " placeholder='" + (ph || '') + "'" + (val != null ? " value='" + val + "'" : '') + '>';
  }
  function field(label, inner) {
    return "<div class='field'><label>" + label + '</label>' + inner + '</div>';
  }
  /* The English word is the value: the words on the list are translated, and the
     tools ask for the English ones. */
  function sel(id, opts) {
    return "<select id='" + id + "'>" +
      opts.map(function (o) { return '<option value="' + String(o).replace(/"/g, '&quot;') + '">' + o + '</option>'; }).join('') + '</select>';
  }
  /* An answer is not a text of ours: "game over" in Sentence case came out as
     "Permainan selesai". What a tool says itself goes through own(). */
  var OUT = "<div class='out' id='o' translate='no'></div>";
  function own(t) { return window.ncSay ? window.ncSay(t) : t; }
  var NOTE = "<p class='note' id='nt'></p>";
  var $ = function (id) { return document.getElementById(id); };
  function say(v, note) {
    var o = $('o'); if (o) o.textContent = v;
    var n = $('nt'); if (n && note != null) n.textContent = note;
  }
  function esc(t) { return window.ncEscape(t); }
  /* Wire every input in the panel to one handler. Almost every tool here is
     "type and see", which is the right default for something this small. */
  function live(ids, fn) {
    ids.forEach(function (i) {
      var el = $(i);
      if (!el) return;
      el.oninput = fn;
      el.onchange = fn;
    });
    fn();
  }

  function add(id, cat, name, desc, html, wire) {
    /* Seven tools in the first draft of this file reused ids that already
       existed in tools.html. Nothing complained: the page's own IMPL is
       checked first, so the duplicates silently opened the OLD tool while
       still counting towards the catalogue total. Two of them had different
       interfaces from the ones they shadowed.

       Shouting about it in the console is the cheapest possible fix, and it
       is the check that would have caught all seven. */
    if (M[id]) {
      try { console.warn('NovaTools: duplicate id in tools-extra.js — ' + id); } catch (e) {}
      return;
    }
    L.push({ id: id, cat: cat, name: name, desc: desc });
    M[id] = { html: html, wire: wire };
  }

  /* ==========================================================================
     TEXT
     ======================================================================== */
  add('char-frequency', 'text', 'Letter frequency', 'Which letters and words a piece of text leans on.',
    ta('t', 'Paste some text…') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var v = ($('t').value || '').toLowerCase();
        var f = Object.create(null), total = 0;
        for (var i = 0; i < v.length; i++) {
          var c = v.charAt(i);
          if (/\p{L}/u.test(c)) { f[c] = (f[c] || 0) + 1; total++; }
        }
        if (!total) return say('—', '');
        var rows = Object.keys(f).sort(function (a, b) { return f[b] - f[a]; }).slice(0, 12);
        say(rows.map(function (c) {
          return c + '  ' + f[c] + '  ' + (f[c] / total * 100).toFixed(1) + '%';
        }).join('\n'), total + ' letters counted. Punctuation and spaces are ignored.');
      });
    });

  add('reading-level', 'text', 'Reading level', 'Flesch reading ease and the school year it maps to.',
    ta('t', 'Paste a paragraph…') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var v = ($('t').value || '').trim();
        var words = (v.match(/[A-Za-z']+/g) || []);
        var sents = window.ncText.sentences(v);
        /* The formula counts English syllables. It called easy Indonesian "hard". */
        var every = v.match(/[\p{L}\p{M}']+/gu) || [], ours = every.filter(function (w) { return /^(yang|dan|di|ini|itu|dengan|untuk|tidak|aku|kamu|saya|juga|bisa|dari|ada|nggak|gak|buat|bikin|ke|sudah|akan)$/i.test(w); });
        if (every.length && (ours.length / every.length > 0.1 || words.length < every.length / 2)) {
          return say('Words           ' + every.length + '\nSentences       ' + sents + '\nWords/sentence  ' + (every.length / (sents || 1)).toFixed(1),
            'No score: the Flesch formula is made for English, and this text is not. Under about 15 words a sentence is easy to read in most languages.');
        }
        if (!words.length || !sents) return say('—', 'Needs at least one sentence.');
        /* Syllables by vowel groups. It is the standard approximation and it
           is wrong on words like "queue" — the score is a guide, not a grade. */
        var syl = 0;
        words.forEach(function (w) {
          w = w.toLowerCase().replace(/e$/, '');
          var g = w.match(/[aeiouy]+/g);
          syl += Math.max(1, g ? g.length : 1);
        });
        var wps = words.length / sents, spw = syl / words.length;
        var ease = 206.835 - 1.015 * wps - 84.6 * spw;
        var grade = 0.39 * wps + 11.8 * spw - 15.59;
        var band = ease >= 90 ? 'very easy' : ease >= 70 ? 'easy' : ease >= 60 ? 'plain'
                 : ease >= 50 ? 'fairly hard' : ease >= 30 ? 'hard' : 'very hard';
        say('Reading ease  ' + ease.toFixed(1) + '  (' + band + ')\n' +
            'School grade  ' + Math.max(1, grade).toFixed(1) + '\n' +
            'Words/sentence  ' + wps.toFixed(1) + '\n' +
            'Syllables/word  ' + spw.toFixed(2),
            'Flesch–Kincaid. Syllables are counted by vowel groups, which is the ' +
            'usual approximation and is wrong on words like "queue".');
      });
    });

  add('text-diff', 'text', 'Compare two texts', 'Line by line, what changed between two versions.',
    field('Original', ta('a', 'First version')) + field('Changed', ta('b', 'Second version')) + OUT,
    function () {
      live(['a', 'b'], function () {
        var A = ($('a').value || '').split('\n'), B = ($('b').value || '').split('\n');
        /* The longest run of lines the two share, so one line added at the top
           is one change and not every line below it. */
        var out = [], n = A.length, m = B.length, i, j;
        if (n * m > 4e6) return say('—', 'Too long to compare here. Try a part of it.');
        var L2 = [];
        for (i = 0; i <= n; i++) L2.push(new Uint32Array(m + 1));
        for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) {
          L2[i][j] = A[i] === B[j] ? L2[i + 1][j + 1] + 1 : Math.max(L2[i + 1][j], L2[i][j + 1]);
        }
        for (i = 0, j = 0; i < n || j < m;) {
          if (i < n && j < m && A[i] === B[j]) { out.push('  ' + A[i]); i++; j++; }
          else if (i < n && (j >= m || L2[i + 1][j] >= L2[i][j + 1])) out.push('- ' + A[i++]);
          else out.push('+ ' + B[j++]);
        }
        say(out.join('\n'), '');
      });
    });

  add('remove-duplicates', 'text', 'Remove duplicate lines', 'Keeps the first of each, in order.',
    ta('t', 'One item per line') + field('', "<label><input type='checkbox' id='ci'> ignore case</label>") + OUT + NOTE,
    function () {
      live(['t', 'ci'], function () {
        var lines = ($('t').value || '').split('\n');
        var seen = Object.create(null), out = [], ci = $('ci').checked;
        lines.forEach(function (l) {
          var k = ci ? l.toLowerCase() : l;
          if (seen[k]) return;
          seen[k] = 1; out.push(l);
        });
        say(out.join('\n'), lines.length - out.length + ' duplicate lines removed.');
      });
    });

  add('text-stats-adv', 'text', 'Keyword density', 'The words a piece of writing actually repeats.',
    ta('t', 'Paste an article…') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var d = window.ncText.density($('t').value || '');
        if (!d.total) return say('—', '');
        say(d.top.slice(0, 20).map(function (w) {
          return w[1] + '  ' + (w[1] / d.total * 100).toFixed(1) + '%  ' + w[0];
        }).join('\n'), d.total + ' words counted, common filler words excluded.');
      });
    });

  add('reverse-text', 'text', 'Reverse text', 'By character, by word, or by line.',
    ta('t', 'Some text') + field('Reverse', sel('m', ['Characters', 'Words', 'Lines'])) + OUT,
    function () {
      live(['t', 'm'], function () {
        var v = $('t').value || '', m = $('m').value;
        /* What a person sees as one character: a flag is two codes and a family
           emoji seven, and turned round code by code they become something else. */
        say(m === 'Characters' ? window.ncText.graphemes(v).reverse().join('')
          : m === 'Words' ? v.split(/\s+/).reverse().join(' ')
          : v.split('\n').reverse().join('\n'), '');
      });
    });

  /* ==========================================================================
     DEVELOPER
     ======================================================================== */
  add('cron', 'developer', 'Cron expression reader', 'Says in English what a cron line means.',
    field('Expression', inp('t', '0 9 * * 1-5', '0 9 * * 1-5')) + OUT + NOTE,
    function () {
      var DOW = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      var MON = ['','January','February','March','April','May','June','July','August',
                 'September','October','November','December'];
      var SHORT = { '@hourly': '0 * * * *', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@weekly': '0 0 * * 0', '@monthly': '0 0 1 * *', '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *' };
      /* One field: numbers, names, ranges, steps and lists of those. Throws what is wrong. */
      function part(v, name, lo, hi, names) {
        function one(x) {
          var n = /^\d+$/.test(x) ? +x : names ? names.map(function (q) { return q.slice(0, 3).toLowerCase(); }).indexOf(x.toLowerCase()) : -1;
          if (!x || n < lo || n > hi) throw new Error('"' + x + '" cannot be a ' + name + ': it runs from ' + lo + ' to ' + hi + '.');
          return names ? names[names === DOW ? n % 7 : n] : String(n);
        }
        var all = v.split(',').map(function (item) {
          var m = /^([^\/]*)(?:\/(\d+))?$/.exec(item), step = m && m[2] ? +m[2] : 0; if (!m || (m[2] && !step)) throw new Error('"' + item + '" is not something a ' + name + ' can be.');
          var each = 'every ' + (step > 1 ? step + ' ' + name.replace(/^day/, 'days').replace(/(hour|minute|month|weekday)$/, function (w) { return name.indexOf('day of') === 0 ? w : w + 's'; }) : name);
          if (m[1] === '*') return each;
          var g = m[1].split('-'); if (g.length > 2) throw new Error('"' + item + '" is not something a ' + name + ' can be.');
          var what = g.length === 2 ? one(g[0]) + ' to ' + one(g[1]) : one(g[0]);
          return step ? each + ' from ' + what : what;
        });
        return all.length === 1 && /^every/.test(all[0]) ? all[0] : name + ' ' + all.join(', ');
      }
      live(['t'], function () {
        var v = ($('t').value || '').trim(); if (v.toLowerCase() === '@reboot') return say(own('When the computer starts.'), '');
        var p = (SHORT[v.toLowerCase()] || v).split(/\s+/);
        if (p.length !== 5) return say('—', 'A cron line has five fields: minute hour day month weekday.');
        try {
          say(['At ' + part(p[0], 'minute', 0, 59), part(p[1], 'hour', 0, 23),
               'on ' + part(p[2], 'day of the month', 1, 31),
               'in ' + part(p[3], 'month', 1, 12, MON),
               'on ' + part(p[4], 'weekday', 0, 7, DOW)].join(', ') + '.',
              'Read literally. Cron treats day-of-month and day-of-week as OR when both are set, ' +
              'which is the classic surprise.');
        } catch (e) { say('—', e.message); }
      });
    });

  add('regex-test', 'developer', 'Regex tester', 'Try a pattern against text and see every match.',
    field('Pattern', inp('re', '\\d+', '\\d+')) +
    field('Flags', inp('fl', 'gi', 'g')) + ta('t', 'Text to search') + OUT + NOTE,
    function () {
      live(['re', 'fl', 't'], function () {
        var p = $('re').value, f = $('fl').value, v = $('t').value || '';
        if (!p) return say('—', '');
        var rx;
        try { rx = new RegExp(p, f); }
        catch (e) { return say('—', 'Not a valid pattern: ' + e.message); }
        var out = [], m, guard = 0;
        while ((m = rx.exec(v)) !== null) {
          out.push(m.index + ': ' + m[0] + (m.length > 1 ? '   groups: ' + m.slice(1).join(' | ') : ''));
          /* A pattern that can match empty stops the engine advancing. */
          if (!rx.global) break;                 // one match, as without g everywhere else
          if (m.index === rx.lastIndex) rx.lastIndex++;
          if (++guard > 5000) break;
        }
        say(out.length ? out.join('\n') : 'no matches', out.length + (out.length === 1 ? ' match.' : ' matches.'));
      });
    });

  add('json-to-csv', 'developer', 'JSON to CSV', 'An array of objects becomes a spreadsheet.',
    ta('t', '[{"name":"Ari","score":9}]') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var v = ($('t').value || '').trim();
        if (!v) return say('—', '');
        var data;
        try { data = JSON.parse(v); } catch (e) { return say('—', 'Not valid JSON: ' + e.message); }
        if (!Array.isArray(data)) return say('—', 'Needs an array of objects at the top level.');
        if (!data.length) return say('', 'Empty array.');
        var r = window.ncText.toCsv(data);
        say(r.text, r.rows + ' rows, ' + r.cols + ' columns.');
      });
    });

  add('csv-to-json', 'developer', 'CSV to JSON', 'A pasted spreadsheet becomes an array of objects.',
    ta('t', 'name,score\nAri,9') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var v = ($('t').value || '').trim();
        if (!v) return say('—', '');
        var r = window.ncText.objects(v), n = r.list.length;
        say(JSON.stringify(r.list, null, 2), n + (n === 1 ? ' row.' : ' rows.') + (r.sep === ',' ? '' : ' Read with ' + (r.sep === ';' ? 'a semicolon' : 'a tab') + ' between the columns.'));
      });
    });

  add('escape-string', 'developer', 'String escaper', 'Escape text for JSON, JS, SQL or a shell.',
    ta('t', 'it&#39;s a "test"') + field('For', sel('m', ['JSON', 'JavaScript', 'SQL', 'Shell'])) + OUT + NOTE,
    function () {
      live(['t', 'm'], function () {
        var v = $('t').value || '', m = $('m').value;
        if (m === 'JSON' || m === 'JavaScript') say(JSON.stringify(v), '');
        else if (m === 'SQL') say("'" + v.replace(/'/g, "''") + "'",
          'Escaping by hand is a last resort. Use a parameterised query and this problem ' +
          'stops existing.');
        else say("'" + v.replace(/'/g, "'\\''") + "'",
          'Single quotes, because inside them a shell expands nothing at all.');
      });
    });

  add('diff-timestamps', 'developer', 'Time between two dates', 'Days, hours and working days.',
    field('From', inp('a', '', '', 'datetime-local')) +
    field('To', inp('b', '', '', 'datetime-local')) + OUT + NOTE,
    function () {
      live(['a', 'b'], function () {
        var a = new Date($('a').value), b = new Date($('b').value);
        if (isNaN(a) || isNaN(b)) return say('—', 'Pick both dates.');
        var ms = Math.abs(b - a), s = Math.floor(ms / 1000);
        /* Counted on the calendar: a day with a clock change is 23 or 25 hours. */
        var lo = a < b ? a : b, hi = a < b ? b : a;
        var cal = function (q) { return Date.UTC(q.getFullYear(), q.getMonth(), q.getDate(), q.getHours(), q.getMinutes()); };
        var days = Math.floor((cal(hi) - cal(lo)) / 86400000);
        var work = 0, d = new Date(Math.min(a, b));
        var end = new Date(Math.max(a, b));
        while (d < end && work < 100000) {
          var w = d.getDay();
          if (w !== 0 && w !== 6) work++;
          d.setDate(d.getDate() + 1);
        }
        say(days + ' days\n' + Math.floor(s / 3600) + ' hours\n' +
            Math.floor(s / 60) + ' minutes\n' + work + ' weekdays',
            'Weekdays count Monday to Friday and ignore public holidays.');
      });
    });

  /* ==========================================================================
     MATHS
     ======================================================================== */
  add('quadratic', 'math', 'Quadratic solver', 'Roots of ax² + bx + c, real or complex.',
    field('a', inp('a', '', '1', 'number')) + field('b', inp('b', '', '-3', 'number')) +
    field('c', inp('c', '', '2', 'number')) + OUT + NOTE,
    function () {
      live(['a', 'b', 'c'], function () {
        var a = parseFloat($('a').value), b = parseFloat($('b').value), c = parseFloat($('c').value);
        if (!isFinite(a) || !isFinite(b) || !isFinite(c)) return say('—', '');
        if (a === 0) {
          if (b === 0) return say('—', 'With a and b both zero this is not an equation in x.');
          return say('x = ' + (-c / b), 'a is zero, so this is linear, not quadratic.');
        }
        var d = b * b - 4 * a * c;
        if (d > 0) {
          say('x₁ = ' + ((-b + Math.sqrt(d)) / (2 * a)) + '\nx₂ = ' + ((-b - Math.sqrt(d)) / (2 * a)),
              'Discriminant ' + d + ' — two real roots.');
        } else if (d === 0) {
          say('x = ' + (-b / (2 * a)), 'Discriminant zero — one repeated root.');
        } else {
          var re = -b / (2 * a), im = Math.abs(Math.sqrt(-d) / (2 * a));
          say('x₁ = ' + re + ' + ' + im + 'i\nx₂ = ' + re + ' − ' + im + 'i',
              'Discriminant ' + d + ' — no real roots, so the pair is complex.');
        }
      });
    });

  add('prime-check', 'math', 'Prime checker & factors', 'Is it prime, and if not what divides it.',
    field('Number', inp('n', '', '360', 'number')) + OUT + NOTE,
    function () {
      live(['n'], function () {
        var n = Number($('n').value);
        if (n % 1) return say('—', 'Whole numbers only.');
        if (!isFinite(n) || n < 2) return say('—', 'Primes start at 2.');
        if (n > 1e12) return say('—', 'Too big to factor here without keeping the tab busy.');
        var f = [], m = n;
        for (var p = 2; p * p <= m; p++) {
          while (m % p === 0) { f.push(p); m /= p; }
        }
        if (m > 1) f.push(m);
        say(f.length === 1 ? n + ' is prime.' : n + ' = ' + f.join(' × '),
            f.length === 1 ? '' : f.length + ' prime factors.');
      });
    });

  add('compound-interest', 'math', 'Compound interest', 'What a sum grows to, and what you put in.',
    field('Starting amount', inp('p', '', '1000', 'number')) +
    field('Added each month', inp('m', '', '50', 'number')) +
    field('Annual rate %', inp('r', '', '5', 'number')) +
    field('Years', inp('y', '', '10', 'number')) + OUT + NOTE,
    function () {
      live(['p', 'm', 'r', 'y'], function () {
        var p = parseFloat($('p').value) || 0, m = parseFloat($('m').value) || 0;
        var r = (parseFloat($('r').value) || 0) / 100, y = parseFloat($('y').value) || 0;
        if (y < 0 || y > 200) return say('—', 'Between 0 and 200 years.');
        var months = Math.round(y * 12), i = r / 12, bal = p;
        for (var k = 0; k < months; k++) bal = bal * (1 + i) + m;
        var paid = p + m * months;
        say('Final balance   ' + bal.toFixed(2) + '\nYou put in      ' + paid.toFixed(2) +
            '\nInterest earned ' + (bal - paid).toFixed(2),
            'Compounded monthly, contributions at the end of each month. Ignores tax, fees and ' +
            'inflation — all three of which are real.');
      });
    });

  add('loan', 'math', 'Loan repayment', 'Monthly payment and what the borrowing costs.',
    field('Amount', inp('p', '', '10000', 'number')) +
    field('Annual rate %', inp('r', '', '6', 'number')) +
    field('Years', inp('y', '', '5', 'number')) + OUT + NOTE,
    function () {
      live(['p', 'r', 'y'], function () {
        var p = parseFloat($('p').value) || 0;
        var r = (parseFloat($('r').value) || 0) / 100 / 12;
        var n = Math.round((parseFloat($('y').value) || 0) * 12);
        if (!p || !n) return say('—', '');
        var pay = r === 0 ? p / n : p * r / (1 - Math.pow(1 + r, -n));
        say('Monthly payment  ' + pay.toFixed(2) + '\nTotal repaid     ' + (pay * n).toFixed(2) +
            '\nInterest         ' + (pay * n - p).toFixed(2),
            'Standard amortising loan. A real quote will differ — arrangement fees and the exact ' +
            'day count both move it.');
      });
    });

  add('triangle', 'math', 'Triangle solver', 'Area, perimeter and angles from three sides.',
    field('Side a', inp('a', '', '3', 'number')) + field('Side b', inp('b', '', '4', 'number')) +
    field('Side c', inp('c', '', '5', 'number')) + OUT + NOTE,
    function () {
      live(['a', 'b', 'c'], function () {
        var a = parseFloat($('a').value), b = parseFloat($('b').value), c = parseFloat($('c').value);
        if (![a, b, c].every(function (x) { return isFinite(x) && x > 0; })) return say('—', '');
        if (a + b <= c || a + c <= b || b + c <= a) {
          return say('—', 'No triangle has these sides — any two must add to more than the third.');
        }
        var s = (a + b + c) / 2;
        var area = Math.sqrt(s * (s - a) * (s - b) * (s - c));
        var deg = function (x) { return (x * 180 / Math.PI).toFixed(3); };
        var A = Math.acos((b * b + c * c - a * a) / (2 * b * c));
        var B = Math.acos((a * a + c * c - b * b) / (2 * a * c));
        say('Area       ' + area.toFixed(6) + '\nPerimeter  ' + (a + b + c) +
            '\nAngle A    ' + deg(A) + '°\nAngle B    ' + deg(B) +
            '°\nAngle C    ' + deg(Math.PI - A - B) + '°',
            "Heron's formula for the area, cosine rule for the angles.");
      });
    });

  add('fraction', 'math', 'Fraction simplifier', 'Lowest terms, decimal and percentage.',
    field('Numerator', inp('a', '', '84', 'number')) +
    field('Denominator', inp('b', '', '126', 'number')) + OUT,
    function () {
      live(['a', 'b'], function () {
        var a = parseFloat($('a').value), b = parseFloat($('b').value);
        /* 1.5 / 2 is 3 / 4, not 1 / 2: shift the point out of both first. */
        for (var k = 0; k < 9 && (a % 1 || b % 1); k++) { a = parseFloat((a * 10).toPrecision(15)); b = parseFloat((b * 10).toPrecision(15)); }
        if (!isFinite(a) || !isFinite(b) || b === 0) return say('—', 'A denominator of zero is not a fraction.');
        function gcd(x, y) { x = Math.abs(x); y = Math.abs(y); while (y) { var t = y; y = x % y; x = t; } return x; }
        var g = (gcd(a, b) || 1) * (b < 0 ? -1 : 1);
        say(a + '/' + b + '  =  ' + (a / g) + '/' + (b / g) + '\ndecimal  ' + (a / b) +
            '\npercent  ' + (a / b * 100).toFixed(4) + '%', 'Divided by a common factor of ' + Math.abs(g) + '.');
      });
    });

  /* ==========================================================================
     MARKETING
     ======================================================================== */
  add('headline-score', 'marketing', 'Headline checker', 'Length, word balance and what gets cut off.',
    field('Headline', inp('t', 'How I edited this in ten minutes', 'How I edited this in ten minutes')) + OUT + NOTE,
    function () {
      var POWER = ('you your how why what free new best worst never always secret proven easy fast ' +
        'stop start finally actually really truth mistake').split(' ');
      var EMO = ('amazing incredible shocking unbelievable insane crazy epic ultimate perfect').split(' ');
      live(['t'], function () {
        var v = ($('t').value || '').trim();
        if (!v) return say('—', '');
        var words = v.split(/\s+/);
        /* Whole words: "show" is not "how", and "news" is not "new". */
        var said = v.toLowerCase().match(/[\p{L}']+/gu) || [];
        var power = POWER.filter(function (w) { return said.indexOf(w) >= 0; });
        var emo = EMO.filter(function (w) { return said.indexOf(w) >= 0; });
        say('Characters   ' + v.length + (v.length > 60 ? '  (long)' : '') +
            '\nWords        ' + words.length +
            '\nYouTube      ' + (v.length > 70 ? v.slice(0, 70) + '…  (cut)' : 'fits') +
            '\nGoogle       ' + (v.length > 60 ? v.slice(0, 60) + '…  (cut)' : 'fits') +
            '\nStrong words ' + (power.length ? power.join(', ') : 'none') +
            '\nHype words   ' + (emo.length ? emo.join(', ') : 'none'),
            'Hype words are flagged, not rewarded. They raise clicks and lower trust, and on a ' +
            'channel you want people to come back to that is the wrong trade.');
      });
    });

  add('hashtags', 'marketing', 'Hashtag builder', 'Turns a topic into tags, sized per platform.',
    field('Topic words', inp('t', 'video editing beginner', 'video editing beginner')) +
    field('Platform', sel('p', ['Instagram (30)', 'TikTok (5)', 'YouTube (15)', 'X (2)'])) + OUT + NOTE,
    function () {
      live(['t', 'p'], function () {
        var w = ($('t').value || '').toLowerCase().split(/[\s,]+/)
          .map(function (x) { return window.ncText.tagWord(x); }).filter(Boolean);
        if (!w.length) return say('—', '');
        var caps = { 'Instagram (30)': 30, 'TikTok (5)': 5, 'YouTube (15)': 15, 'X (2)': 2 };
        var cap = caps[$('p').value];
        var out = [];
        w.forEach(function (x) { out.push('#' + x); });
        for (var i = 0; i < w.length; i++) {
          for (var j = i + 1; j < w.length; j++) out.push('#' + w[i] + w[j]);
        }
        out.push('#' + w.join(''));
        var seen = {}, list = out.filter(function (t) {
          if (seen[t] || t.length < 3) return false; seen[t] = 1; return true;
        }).slice(0, cap);
        say(list.join(' '), list.length + ' of a ' + cap + ' limit. Tags built from your own words — ' +
            'a generator that invents trending tags is guessing, and the wrong tag is worse than none.');
      });
    });

  add('ab-test', 'marketing', 'A/B test significance', 'Whether a difference in clicks is real or noise.',
    field('A: shown', inp('an', '', '1000', 'number')) + field('A: clicks', inp('ac', '', '100', 'number')) +
    field('B: shown', inp('bn', '', '1000', 'number')) + field('B: clicks', inp('bc', '', '130', 'number')) +
    OUT + NOTE,
    function () {
      live(['an', 'ac', 'bn', 'bc'], function () {
        var an = +$('an').value, ac = +$('ac').value, bn = +$('bn').value, bc = +$('bc').value;
        if (!an || !bn || ac > an || bc > bn) return say('—', 'Clicks cannot exceed the number shown.');
        var p1 = ac / an, p2 = bc / bn, p = (ac + bc) / (an + bn);
        var se = Math.sqrt(p * (1 - p) * (1 / an + 1 / bn));
        if (!se) return say('—', '');
        var z = (p2 - p1) / se;
        /* Normal CDF by the Abramowitz–Stegun erf approximation. */
        var t = 1 / (1 + 0.2316419 * Math.abs(z));
        var d = 0.3989423 * Math.exp(-z * z / 2);
        var pv = 2 * d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
        say('A  ' + (p1 * 100).toFixed(2) + '%\nB  ' + (p2 * 100).toFixed(2) + '%\n' +
            'Lift  ' + ((p2 - p1) / (p1 || 1) * 100).toFixed(1) + '%\n' +
            'p-value  ' + pv.toFixed(4) + '\n' +
            (pv < 0.05 ? 'Significant at 95%.' : 'Not significant — this could be noise.'),
            pv < 0.05 ? 'Significant does not mean large. Look at the lift too.'
                      : 'Run it longer, or accept that the difference may not be there.');
      });
    });

  add('roi', 'marketing', 'Campaign ROI', 'What it cost, what it made, and whether that is good.',
    field('Spend', inp('s', '', '200', 'number')) +
    field('Revenue', inp('r', '', '650', 'number')) +
    field('Conversions', inp('c', '', '26', 'number')) + OUT + NOTE,
    function () {
      live(['s', 'r', 'c'], function () {
        var s = parseFloat($('s').value) || 0, r = parseFloat($('r').value) || 0;
        var c = parseFloat($('c').value) || 0;
        if (!s) return say('—', 'Spend cannot be zero.');
        say('Profit         ' + (r - s).toFixed(2) +
            '\nROI            ' + ((r - s) / s * 100).toFixed(1) + '%' +
            '\nROAS           ' + (r / s).toFixed(2) + 'x' +
            (c ? '\nCost per sale  ' + (s / c).toFixed(2) : '') +
            (c ? '\nValue per sale ' + (r / c).toFixed(2) : ''),
            'Revenue, not profit — if the thing you sold cost you money to make, the real ROI is lower.');
      });
    });

  /* ==========================================================================
     IMAGES / VIDEO / AUDIO / GENERATORS
     ======================================================================== */
  add('image-resize-calc', 'images', 'Resize calculator', 'Keep the aspect ratio when you change one side.',
    field('Original width', inp('w', '', '1920', 'number')) +
    field('Original height', inp('h', '', '1080', 'number')) +
    field('New width', inp('nw', 'leave blank to solve', '', 'number')) +
    field('New height', inp('nh', 'leave blank to solve', '', 'number')) + OUT + NOTE,
    function () {
      live(['w', 'h', 'nw', 'nh'], function () {
        var w = +$('w').value, h = +$('h').value;
        var nw = parseFloat($('nw').value), nh = parseFloat($('nh').value);
        if (!w || !h) return say('—', '');
        function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
        var W = w, H = h;
        for (var k = 0; k < 9 && (W % 1 || H % 1); k++) { W = parseFloat((W * 10).toPrecision(15)); H = parseFloat((H * 10).toPrecision(15)); }
        var g = gcd(W, H) || 1;
        var ratio = (W / g) + ':' + (H / g);
        if (isFinite(nw) && nw > 0) say(Math.round(nw) + ' × ' + Math.round(nw * h / w), 'Aspect ratio ' + ratio + '.');
        else if (isFinite(nh) && nh > 0) say(Math.round(nh * w / h) + ' × ' + Math.round(nh), 'Aspect ratio ' + ratio + '.');
        else say(w + ' × ' + h, 'Aspect ratio ' + ratio + '. Fill in one new side and the other follows.');
      });
    });

  add('color-contrast', 'images', 'Colour contrast checker', 'Whether text on a background is readable.',
    field('Text colour', inp('a', '#ffffff', '#ffffff')) +
    field('Background', inp('b', '#7DFF00', '#7DFF00')) + OUT + NOTE,
    function () {
      function lum(hex) {
        var m = String(hex).replace('#', '').trim();
        if (m.length === 3) m = m.split('').map(function (c) { return c + c; }).join('');
        if (!/^[0-9a-f]{6}$/i.test(m)) return null;
        var v = [0, 2, 4].map(function (i) {
          var c = parseInt(m.substr(i, 2), 16) / 255;
          return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
      }
      live(['a', 'b'], function () {
        var la = lum($('a').value), lb = lum($('b').value);
        if (la == null || lb == null) return say('—', 'Use a hex colour like #7DFF00.');
        var hi = Math.max(la, lb), lo = Math.min(la, lb);
        var r = (hi + 0.05) / (lo + 0.05);
        say('Contrast ' + r.toFixed(2) + ':1\n\n' +
            'Body text   ' + (r >= 4.5 ? 'passes AA' : 'fails AA') + '\n' +
            'Large text  ' + (r >= 3 ? 'passes AA' : 'fails AA') + '\n' +
            'AAA body    ' + (r >= 7 ? 'passes' : 'fails'),
            'WCAG 2.1. Large means 24px, or 19px bold.');
      });
    });

  add('bitrate', 'video', 'File size from bitrate', 'How big a video will be, or what bitrate fits.',
    field('Minutes', inp('m', '', '10', 'number')) +
    field('Video bitrate (Mbps)', inp('v', '', '8', 'number')) +
    field('Audio bitrate (kbps)', inp('a', '', '192', 'number')) + OUT + NOTE,
    function () {
      live(['m', 'v', 'a'], function () {
        var m = parseFloat($('m').value) || 0, v = parseFloat($('v').value) || 0;
        var a = parseFloat($('a').value) || 0;
        var secs = m * 60;
        var bits = secs * (v * 1e6 + a * 1000);
        var bytes = bits / 8;
        say((bytes / 1e9).toFixed(3) + ' GB\n' + (bytes / 1e6).toFixed(1) + ' MB\n' +
            (bytes / 1048576).toFixed(1) + ' MiB',
            'Megabits per second, decimal — the unit every encoder uses. MiB is what your ' +
            'operating system will call it, which is why the two never match.');
      });
    });

  add('frame-calc', 'video', 'Frames and timecode', 'Convert between frames, seconds and timecode.',
    field('Frame rate', sel('f', ['24', '25', '30', '50', '60', '23.976', '29.97'])) +
    field('Timecode or frames', inp('t', '00:01:30:00', '00:01:30:00')) + OUT + NOTE,
    function () {
      live(['f', 't'], function () {
        /* 29.97 is 30000/1001, and its timecode still counts 30 frames to the
           second: that is why the clock and the timecode drift apart. */
        var fps = parseFloat($('f').value);
        var nom = Math.round(fps), real = fps % 1 ? nom * 1000 / 1001 : fps;
        var v = ($('t').value || '').trim();
        if (!v) return say('—', '');
        var frames;
        if (v.indexOf(':') >= 0) {
          var p = v.split(/[:;]/).map(function (x) { return /^\d+$/.test(x) ? +x : NaN; });
          if (p.length > 4) p = [NaN];
          while (p.length < 4) p.unshift(0);
          if (p[3] >= nom || p[2] > 59 || p[1] > 59) {
            return say('—', 'At this rate the frame number runs from 0 to ' + (nom - 1) + ', and minutes and seconds to 59.');
          }
          frames = (p[0] * 3600 + p[1] * 60 + p[2]) * nom + p[3];
        } else frames = /^\d+(\.\d+)?$/.test(v) ? Math.round(+v) : NaN;
        if (!isFinite(frames)) return say('—', 'Use frames, or hh:mm:ss:ff.');
        var whole = Math.floor(frames / nom);
        var h = Math.floor(whole / 3600), mn = Math.floor(whole % 3600 / 60), s = whole % 60, f = frames % nom;
        say('Frames    ' + frames + '\nSeconds   ' + (frames / real).toFixed(3) +
            '\nTimecode  ' + [h, mn, s, f].map(function (x) { return String(x).padStart(2, '0'); }).join(':'),
            fps === 29.97 || fps === 23.976
              ? 'Non-integer rate. This is non-drop-frame arithmetic; broadcast drop-frame timecode ' +
                'skips numbers to stay in step with the clock and will differ.'
              : '');
      });
    });

  add('bpm-delay', 'audio', 'BPM to delay & note lengths', 'Delay and reverb times that sit in the groove.',
    field('BPM', inp('b', '', '120', 'number')) + OUT + NOTE,
    function () {
      live(['b'], function () {
        var b = parseFloat($('b').value);
        if (!isFinite(b) || b <= 0) return say('—', '');
        var beat = 60000 / b;
        var rows = [['1/1', 4], ['1/2', 2], ['1/4', 1], ['1/8', 0.5], ['1/16', 0.25], ['1/32', 0.125]];
        say(rows.map(function (r) {
          var ms = beat * r[1];
          return r[0].padEnd(5) + ms.toFixed(1) + ' ms    dotted ' + (ms * 1.5).toFixed(1) +
                 '    triplet ' + (ms * 2 / 3).toFixed(1);
        }).join('\n'), 'One beat is ' + beat.toFixed(2) + ' ms at ' + b + ' BPM.');
      });
    });

  add('note-freq', 'audio', 'Note to frequency', 'The hertz of any note, at any tuning.',
    field('Note', inp('n', 'A4', 'A4')) + field('A4 tuning (Hz)', inp('a', '', '440', 'number')) + OUT + NOTE,
    function () {
      var NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
      live(['n', 'a'], function () {
        var v = ($('n').value || '').trim().toLowerCase();
        var a4 = parseFloat($('a').value) || 440;
        var m = v.match(/^([a-g])([#b]?)(-?\d+)$/);
        if (!m) return say('—', 'Write it like A4, C#3 or Bb5.');
        var semi = NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
        var midi = (parseInt(m[3], 10) + 1) * 12 + semi;
        var hz = a4 * Math.pow(2, (midi - 69) / 12);
        say(hz.toFixed(3) + ' Hz\nMIDI note ' + midi + '\nWavelength ' + (343 / hz).toFixed(3) + ' m',
            'Equal temperament. Wavelength assumes sound at 343 m/s, which is dry air at 20°C.');
      });
    });

  /* THERE IS NO QR GENERATOR HERE, AND THAT IS DELIBERATE.

     A correct QR encoder is a few hundred lines of Reed-Solomon and mask
     evaluation. The easy way is a CDN script or an image URL from a QR
     service — and both break the promise at the top of this file, because the
     second one posts whatever you typed to somebody else's server.

     A half-written encoder that produces a code no phone can read would be
     worse than either. So it is not here, rather than here and broken. */

  add('random-picker', 'generators', 'Random picker', 'Pick names, split into teams, or roll dice.',
    ta('t', 'One name per line') +
    field('Mode', sel('m', ['Pick one', 'Pick three', 'Shuffle all', 'Two teams', 'Three teams', 'Roll a die', 'Roll two dice'])) +
    "<div class='btns'><button class='go' id='go'>Go again</button></div>" + OUT + NOTE,
    function () {
      var draw = function () {
        if (/^Roll/.test($('m').value)) {
          var die = function () { var u = new Uint32Array(1); do crypto.getRandomValues(u); while (u[0] >= 4294967292); return u[0] % 6 + 1; }, a1 = die(), a2 = die();
          return $('m').value === 'Roll a die' ? say(String(a1), 'One die with six sides. The Dice roller has the others.') : say((a1 + a2) + '\n\n' + a1 + ' + ' + a2, 'Two dice with six sides.');
        }
        var a = ($('t').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
        if (!a.length) return say('—', '');
        for (var i = a.length - 1; i > 0; i--) {
          var j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
          var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        var m = $('m').value;
        if (m === 'Pick one') say(a[0], 'From ' + a.length + '.');
        else if (m === 'Pick three') say(a.slice(0, 3).join('\n'), '');
        else if (m === 'Shuffle all') say(a.join('\n'), '');
        else {
          var n = m === 'Two teams' ? 2 : 3, teams = [];
          for (var k = 0; k < n; k++) teams.push([]);
          a.forEach(function (x, i2) { teams[i2 % n].push(x); });
          say(teams.map(function (t2, i3) {
            return 'Team ' + (i3 + 1) + '\n' + t2.map(function (x) { return '  ' + x; }).join('\n');
          }).join('\n\n'), 'Dealt round-robin after shuffling, so the sizes differ by at most one.');
        }
      };
      $('go').onclick = draw;
      live(['t', 'm'], draw);
    });

  add('strong-password', 'generators', 'Passphrase generator', 'Words you can remember, entropy you can check.',
    field('Words', inp('n', '', '5', 'number')) +
    field('Separator', sel('s', ['-', '.', ' ', '_'])) + OUT + NOTE,
    function () {
      /* The BIP-39 English list (MIT licence), less the words that do not belong
         on a page for teenagers. It was 61 words before, and four words from
         61 can be guessed by a computer in no time at all. */
      var W = ('ability able about above absent absorb abstract absurd access accident account accuse achieve ' +
        'acid acoustic acquire across act action actor actress actual adapt add addict address adjust ' +
        'admit adult advance advice aerobic affair afford afraid again age agent agree ahead aim air ' +
        'airport aisle alarm album alert alien all alley allow almost alone alpha already also alter ' +
        'always amateur amazing among amount amused analyst anchor ancient anger angle angry animal ' +
        'ankle announce annual another answer antenna antique any apart apology appear apple approve ' +
        'april arch arctic area arena argue arm around arrange arrest arrive arrow art artefact artist ' +
        'artwork ask aspect asset assist assume asthma athlete atom attend attitude attract auction ' +
        'audit august aunt author auto autumn average avocado avoid awake aware away awesome awful ' +
        'awkward axis baby bachelor bacon badge bag balance balcony ball bamboo banana banner barely ' +
        'bargain barrel base basic basket battle beach bean beauty because become beef before begin ' +
        'behave behind believe below belt bench benefit best better between beyond bicycle bid bike bind ' +
        'biology bird birth black blade blanket blast bleak bless blossom blouse blue blur blush board ' +
        'boat body boil bone bonus book boost border boring borrow boss bottom bounce box bracket brain ' +
        'brand brass brave bread breeze brick bridge brief bright bring brisk broccoli broken bronze ' +
        'broom brother brown brush bubble buddy budget buffalo build bulb bulk bundle bunker burden ' +
        'burger burst bus business busy butter buyer buzz cabbage cabin cable cactus cage cake call calm ' +
        'camera camp can canal cancel candy canoe canvas canyon capable capital captain car carbon card ' +
        'cargo carpet carry cart case cash castle casual cat catalog catch category cattle caught cause ' +
        'caution cave ceiling celery cement census century cereal certain chair chalk champion change ' +
        'chaos chapter charge chase chat cheap check cheese chef cherry chest chicken chief child ' +
        'chimney choice choose chronic chuckle chunk churn cinnamon circle citizen city civil claim clap ' +
        'clarify claw clay clean clerk clever click client cliff climb clinic clip clock clog close ' +
        'cloth cloud clown club clump cluster clutch coach coast coconut code coffee coil coin collect ' +
        'color column combine come comfort comic common company concert conduct confirm congress connect ' +
        'consider control convince cook cool copper copy coral core corn correct cost cotton couch ' +
        'country couple course cousin cover crack cradle craft cram crane crater crawl crazy cream ' +
        'credit creek crew cricket crisp critic crop cross crouch crowd crucial cruise crumble crunch ' +
        'crush cry crystal cube culture cup cupboard curious current curtain curve cushion custom cute ' +
        'cycle dad damage dance danger daring dash daughter dawn day deal debate debris decade december ' +
        'decide decline decorate decrease deer defense define defy degree delay deliver demand denial ' +
        'dentist deny depart depend deposit depth deputy derive describe desert design desk detail ' +
        'detect develop device devote diagram dial diamond diary dice diesel diet differ digital dignity ' +
        'dilemma dinner dinosaur direct dirt disagree discover dish dismiss disorder display distance ' +
        'divert divide dizzy doctor document dog doll dolphin domain donate donkey donor door double ' +
        'dove draft dragon drama drastic draw dream dress drift drill drink drip drive drop drum dry ' +
        'duck dune during dust dutch duty dwarf dynamic eager eagle early earn earth easily east easy ' +
        'echo ecology economy edge edit educate effort egg eight either elbow elder electric elegant ' +
        'element elephant elevator elite else embark embody embrace emerge emotion employ empower empty ' +
        'enable enact end endless endorse enemy energy enforce engage engine enhance enjoy enlist enough ' +
        'enrich enroll ensure enter entire entry envelope episode equal equip era erase erode erosion ' +
        'error erupt escape essay essence estate eternal ethics evidence evoke evolve exact example ' +
        'excess exchange excite exclude excuse execute exercise exhaust exhibit exile exist exit exotic ' +
        'expand expect expire explain expose express extend extra eye eyebrow fabric face faculty fade ' +
        'faint faith fall false fame family famous fan fancy fantasy farm fashion father fatigue fault ' +
        'favorite feature february federal fee feed feel female fence festival fetch fever few fiber ' +
        'fiction field figure file film filter final find fine finger finish firm first fiscal fish fit ' +
        'fitness fix flag flame flash flat flavor flee flight flip float flock floor flower fluid flush ' +
        'fly foam focus fog foil fold follow food foot force forest forget fork fortune forum forward ' +
        'fossil foster found fox fragile frame frequent fresh friend fringe frog front frost frown ' +
        'frozen fruit fuel fun funny furnace fury future gadget gain galaxy gallery game gap garage ' +
        'garbage garden garlic garment gas gasp gate gather gauge gaze general genius genre gentle ' +
        'genuine gesture ghost giant gift giggle ginger giraffe give glad glance glare glass glide ' +
        'glimpse globe gloom glory glove glow glue goat goddess gold good goose gorilla gospel gossip ' +
        'govern gown grab grace grain grant grape grass gravity great green grid grief grit grocery ' +
        'group grow guard guess guide guilt guitar gym habit hair half hammer hamster hand happy harbor ' +
        'hard harsh harvest hat have hawk hazard head health heart heavy hedgehog height hello helmet ' +
        'help hen hero hidden high hill hint hip hire history hobby hockey hold hole holiday hollow home ' +
        'honey hood hope horn horse hospital host hotel hour hover hub huge human humble humor hundred ' +
        'hungry hunt hurdle hurry hybrid ice icon idea identify idle ignore illegal image imitate ' +
        'immense immune impact impose improve impulse inch include income increase index indicate indoor ' +
        'industry inform inhale inherit initial inner innocent input inquiry insect inside inspire ' +
        'install intact interest into invest invite involve iron island isolate issue item ivory jacket ' +
        'jaguar jar jazz jeans jelly jewel job join joke journey joy judge juice jump jungle junior just ' +
        'kangaroo keen keep ketchup key kick kid kidney kind kingdom kiss kit kitchen kite kitten kiwi ' +
        'knee knife knock know lab label labor ladder lake lamp language laptop large later latin laugh ' +
        'laundry lava law lawn layer lazy leader leaf learn leave lecture left leg legal legend leisure ' +
        'lemon lend length lens leopard lesson letter level liberty library license life lift light like ' +
        'limb limit link lion liquid list little live lizard load loan lobster local lock logic long ' +
        'loop loud lounge love loyal lucky luggage lumber lunar lunch luxury lyrics machine mad magic ' +
        'magnet maid mail main major make mammal man manage mandate mango mansion manual maple marble ' +
        'march margin marine market marriage mask mass master match material math matrix matter maximum ' +
        'maze meadow mean measure meat mechanic medal media melody melt member memory mention menu mercy ' +
        'merge merit merry mesh message metal method middle midnight milk million mimic mind minimum ' +
        'minor minute miracle mirror miss mistake mix mixed mixture mobile model modify mom moment ' +
        'monitor monkey monster month moon moral more morning mosquito mother motion motor mountain ' +
        'mouse move movie much muffin mule multiply muscle museum mushroom music must mutual myself ' +
        'mystery myth name napkin narrow nation nature near neck need negative neglect neither nephew ' +
        'nerve nest net network neutral never news next nice night noble noise nominee noodle normal ' +
        'north nose notable note nothing notice novel now number nurse nut oak obey object oblige ' +
        'obscure observe obtain obvious occur ocean october odor off offer office often oil okay old ' +
        'olive olympic omit once one onion online only open opera opinion oppose option orange orbit ' +
        'orchard order ordinary organ orient original orphan ostrich other outdoor outer output outside ' +
        'oval oven over own owner oxygen oyster ozone pact paddle page pair palace palm panda panel ' +
        'panther paper parade parent park parrot party pass patch path patient patrol pattern pause pave ' +
        'payment peace peanut pear peasant pelican pen penalty pencil people pepper perfect permit ' +
        'person pet phone photo phrase physical piano picnic picture piece pigeon pilot pink pioneer ' +
        'pipe pitch pizza place planet plastic plate play please pledge pluck plug plunge poem poet ' +
        'point polar pole police pond pony pool popular portion position possible post potato pottery ' +
        'powder power practice praise predict prefer prepare present pretty prevent price pride primary ' +
        'print priority private prize problem process produce profit program project promote proof ' +
        'property prosper protect proud provide public pudding pull pulp pulse pumpkin pupil puppy ' +
        'purchase purity purpose purse push put puzzle pyramid quality quantum quarter question quick ' +
        'quit quiz quote rabbit raccoon race rack radar radio rail rain raise rally ramp ranch random ' +
        'range rapid rare rate rather raven raw razor ready real reason rebel rebuild recall receive ' +
        'recipe record recycle reduce reflect reform refuse region regret regular reject relax release ' +
        'relief rely remain remember remind remove render renew rent reopen repair repeat replace report ' +
        'require rescue resemble resist resource response result retire retreat return reunion reveal ' +
        'review reward rhythm rib ribbon rice rich ride ridge right rigid ring riot ripple risk ritual ' +
        'rival river road roast robot robust rocket romance roof rookie room rose rotate rough round ' +
        'route royal rubber rude rug rule run runway rural saddle safe sail salad salmon salon salt ' +
        'salute same sample sand satisfy sauce sausage save say scale scan scare scatter scene scheme ' +
        'school science scissors scorpion scout scrap screen script scrub sea search season seat second ' +
        'secret section security seed seek segment select sell seminar senior sense sentence series ' +
        'service session settle setup seven shadow shaft shallow share shed shell sheriff shield shift ' +
        'shine ship shiver shock shoe shop short shoulder shrimp shrug shuffle shy sibling side siege ' +
        'sight sign silent silk silly silver similar simple since sing siren sister situate six size ' +
        'skate sketch ski skill skin skirt skull slam sleep slender slice slide slight slim slogan slot ' +
        'slow slush small smart smile smooth snack snake snap sniff snow soap soccer social sock soda ' +
        'soft solar soldier solid solution solve someone song soon sorry sort soul sound soup source ' +
        'south space spare spatial spawn speak special speed spell spend sphere spice spider spike spin ' +
        'spirit split spoil sponsor spoon sport spot spray spread spring spy square squeeze squirrel ' +
        'stable stadium staff stage stairs stamp stand start state stay steak steel stem step stereo ' +
        'stick still sting stock stomach stone stool story stove strategy street strike strong struggle ' +
        'student stuff stumble style subject submit subway success such sudden sugar suggest suit summer ' +
        'sun sunny sunset super supply supreme sure surface surge surprise surround survey suspect ' +
        'sustain swallow swamp swap swarm swear sweet swift swim swing switch symbol symptom syrup ' +
        'system table tackle tag tail talent talk tank tape target task taste taxi teach team tell ten ' +
        'tenant tennis tent term test text thank that theme then theory there they thing this thought ' +
        'three thrive throw thumb thunder ticket tide tiger tilt timber time tiny tip tired tissue title ' +
        'toast today toddler toe together token tomato tomorrow tone tongue tonight tool tooth top topic ' +
        'topple torch tornado toss total tourist toward tower town toy track trade traffic tragic train ' +
        'transfer trap travel tray treat tree trend trial tribe trick trigger trim trip trophy trouble ' +
        'truck true truly trumpet trust truth try tube tuition tumble tuna tunnel turkey turn turtle ' +
        'twelve twenty twice twin twist two type typical umbrella unable unaware uncle uncover under ' +
        'undo unfair unfold unhappy uniform unique unit universe unknown unlock until unusual unveil ' +
        'update upgrade uphold upon upper upset urban urge usage use used useful useless usual utility ' +
        'vacant vacuum vague valid valley valve van vanish vapor various vast vault vehicle velvet ' +
        'vendor venture venue verb verify version very vessel veteran viable vibrant victory video view ' +
        'village vintage violin virtual visa visit visual vital vivid vocal voice void volcano volume ' +
        'vote voyage wage wagon wait walk wall walnut want warm warrior wash wasp waste water wave way ' +
        'wealth wear weasel weather web wedding weekend weird welcome west wet whale what wheat wheel ' +
        'when where whisper wide width wild will win window wing wink winner winter wire wisdom wise ' +
        'wish witness wolf woman wonder wood wool word work world worry worth wrap wreck wrestle wrist ' +
        'write wrong yard year yellow you young youth zebra zero zone zoo').split(' ');
      live(['n', 's'], function () {
        var n = Math.min(12, Math.max(4, parseInt($('n').value, 10) || 5));
        var sep = $('s').value;
        /* Numbers past the last whole multiple are drawn again, so no word is
           likelier than another. */
        var top = Math.floor(4294967296 / W.length) * W.length, words = [], one = new Uint32Array(1);
        while (words.length < n) { crypto.getRandomValues(one); if (one[0] < top) words.push(W[one[0] % W.length]); }
        var bits = n * Math.log2(W.length);
        say(words.join(sep),
            'About ' + bits.toFixed(0) + ' bits of entropy from a ' + W.length + '-word list. ' +
            (bits < 50 ? 'Fine for a game. Use 5 or more words for email or anything with money in it.'
              : bits < 64 ? 'Good for an account. Use 7 or more for a password manager.' : 'Strong.'));
      });
    });

  add('nato', 'generators', 'NATO spelling', 'Read a code out loud without being misheard.',
    field('Text', inp('t', 'NOVA-7K2P', 'NOVA-7K2P')) + OUT,
    function () {
      var A = { a:'Alfa',b:'Bravo',c:'Charlie',d:'Delta',e:'Echo',f:'Foxtrot',g:'Golf',h:'Hotel',
        i:'India',j:'Juliett',k:'Kilo',l:'Lima',m:'Mike',n:'November',o:'Oscar',p:'Papa',
        q:'Quebec',r:'Romeo',s:'Sierra',t:'Tango',u:'Uniform',v:'Victor',w:'Whiskey',x:'X-ray',
        y:'Yankee',z:'Zulu','0':'Zero','1':'One','2':'Two','3':'Three','4':'Four','5':'Five',
        '6':'Six','7':'Seven','8':'Eight','9':'Niner','-':'Dash',' ':'(space)' };
      live(['t'], function () {
        var v = ($('t').value || '');
        say(Array.from(v).map(function (c) { return A[c.toLowerCase()] || c; }).join(' '), '');
      });
    });

  add('srt-shift', 'video', 'Subtitle timing shifter', 'Move every subtitle earlier or later by a set amount.',
    ta('t', 'Paste an .srt file') +
    field('Shift by (seconds, may be negative)', inp('s', '', '-1.5', 'number')) + OUT +
    "<div class='btns'><button class='go' id='save'>Save as a file</button><button class='alt' id='copy'>Copy</button></div>" + NOTE,
    function () {
      $('copy').onclick = function () { window.copyOut(); };
      $('save').onclick = function () {
        var v = $('o').textContent; if (!v || v === '—') return;
        window.dl(URL.createObjectURL(new Blob([v], { type: 'text/plain' })), 'subtitles.' + (/^\uFEFF?WEBVTT/.test(v) ? 'vtt' : 'srt'));
      };
      live(['t', 's'], function () {
        var v = $('t').value || '', off = parseFloat($('s').value) || 0;
        if (!v.trim()) return say('—', '');
        var n = 0;
        var out = v.replace(/(?:(\d{2,}):)?(\d{2}):(\d{2})([,.])(\d{3})/g, function (_, h, m, sec, dot, ms) {
          n++;
          var t = (+h || 0) * 3600000 + (+m) * 60000 + (+sec) * 1000 + (+ms) + off * 1000;
          /* Clamp at zero: a negative timestamp is not a valid cue, and every
             player handles it differently — usually by refusing the file. */
          if (t < 0) t = 0;
          t = Math.round(t);
          var hh = Math.floor(t / 3600000), mm = Math.floor(t % 3600000 / 60000);
          var ss = Math.floor(t % 60000 / 1000), mss = t % 1000;
          /* VTT may leave the hours out: they stay out until there is one. */
          return (h || hh ? String(hh).padStart(2, '0') + ':' : '') + String(mm).padStart(2, '0') + ':' +
                 String(ss).padStart(2, '0') + dot + String(mss).padStart(3, '0');
        });
        say(out, n + ' timestamps shifted by ' + off + 's' +
            (off < 0 ? '. Anything that would go before zero is clamped to 00:00:00,000.' : '.'));
      });
    });

  add('text-wrap', 'text', 'Hard wrap text', 'Break long lines at a set width without cutting words.',
    ta('t', 'A long paragraph…') + field('Width', inp('w', '', '72', 'number')) + OUT + NOTE,
    function () {
      live(['t', 'w'], function () {
        var w = Math.max(10, parseInt($('w').value, 10) || 72);
        var out = ($('t').value || '').split('\n').map(function (para) {
          var words = para.split(/\s+/), line = '', lines = [];
          words.forEach(function (x) {
            if (!line) { line = x; return; }
            if ((line + ' ' + x).length <= w) line += ' ' + x;
            else { lines.push(line); line = x; }
          });
          if (line) lines.push(line);
          return lines.join('\n');
        }).join('\n');
        say(out, 'Words are never split. A single word longer than the width will overrun it, ' +
            'which is better than breaking it in the middle.');
      });
    });

  add('colour-blend', 'images', 'Blend two colours', 'A step-by-step scale between any two hex colours.',
    field('From', inp('a', '#7DFF00', '#7DFF00')) + field('To', inp('b', '#00f2ff', '#00f2ff')) +
    field('Steps', inp('n', '', '7', 'number')) + OUT + NOTE,
    function () {
      function hex(h) {
        var m = String(h).replace('#', '').trim();
        if (m.length === 3) m = m.split('').map(function (c) { return c + c; }).join('');
        return /^[0-9a-f]{6}$/i.test(m) ? [0, 2, 4].map(function (i) { return parseInt(m.substr(i, 2), 16); }) : null;
      }
      live(['a', 'b', 'n'], function () {
        var A = hex($('a').value), B = hex($('b').value);
        var n = Math.min(30, Math.max(2, parseInt($('n').value, 10) || 7));
        if (!A || !B) return say('—', 'Use hex colours like #7DFF00.');
        var out = [];
        for (var i = 0; i < n; i++) {
          var t = i / (n - 1);
          /* Mixed through sRGB, which is what a CSS gradient does. Perceptual
             spaces give a smoother ramp but would not match the gradient you
             get if you paste these into CSS, which is the point of the list. */
          out.push('#' + A.map(function (c, j) {
            return Math.round(c + (B[j] - c) * t).toString(16).padStart(2, '0');
          }).join(''));
        }
        say(out.join('\n'), 'Mixed in sRGB, so these match what a CSS gradient between the two ends does.');
      });
    });

  add('dice', 'generators', 'Dice roller', 'Standard notation — 3d6+2, 1d20, 4d10.',
    field('Roll', inp('t', '3d6+2', '3d6+2')) +
    "<div class='btns'><button class='go' id='go'>Roll</button></div>" + OUT + NOTE,
    function () {
      function roll() {
        var m = String($('t').value || '').trim().toLowerCase()
          .match(/^(\d*)d(\d+)\s*([+-]\s*\d+)?$/);
        if (!m) return say('—', 'Write it like 3d6, 1d20 or 2d8+1.');
        var n = parseInt(m[1] || '1', 10), sides = parseInt(m[2], 10);
        if (n > 100 || sides > 1000) return say('—', 'Up to 100 dice at a time, with up to 1,000 sides.');
        var mod = m[3] ? parseInt(m[3].replace(/\s+/g, ''), 10) : 0;
        if (!n || !sides) return say('—', '');
        var buf = new Uint32Array(n);
        crypto.getRandomValues(buf);
        var rolls = [], total = 0;
        for (var i = 0; i < n; i++) { var r = buf[i] % sides + 1; rolls.push(r); total += r; }
        say(total + mod + '\n\n' + rolls.join(', ') + (mod ? '  (' + (mod > 0 ? '+' : '') + mod + ')' : ''),
            'Rolled with crypto.getRandomValues. Math.random is not uniform enough to be fair ' +
            'over a long game.');
      }
      $('go').onclick = roll;
      $('t').oninput = roll;
      roll();
    });

  add('time-until', 'math', 'Countdown to a date', 'How long until something, in every unit at once.',
    field('Date and time', inp('d', '', '', 'datetime-local')) + OUT + NOTE,
    function () {
      /* The box itself, not "is there a #d": the next tool has one too, and the
         old answer was written into it every second. */
      var timer = 0, box = $('d');
      live(['d'], function () {
        clearInterval(timer);
        var target = new Date($('d').value);
        if (isNaN(target)) return say('—', 'Pick a date.');
        function tick() {
          if (!box.isConnected || !document.getElementById('sheet').classList.contains('show')) return clearInterval(timer);
          var ms = target - Date.now();
          var past = ms < 0;
          ms = Math.abs(ms);
          var s = Math.floor(ms / 1000);
          say(Math.floor(s / 86400) + ' days\n' + Math.floor(s / 3600) + ' hours\n' +
              Math.floor(s / 60) + ' minutes\n' + s + ' seconds',
              past ? 'That is in the past.' : 'Counting down, live.');
        }
        tick();
        timer = setInterval(tick, 1000);
      });
    });

  add('vat', 'math', 'Add or remove tax', 'Gross from net, or net from gross, at any rate.',
    field('Amount', inp('a', '', '100', 'number')) +
    field('Rate %', inp('r', '', '20', 'number')) +
    field('The amount is', sel('m', ['Net (add tax)', 'Gross (remove tax)'])) + OUT + NOTE,
    function () {
      live(['a', 'r', 'm'], function () {
        var a = parseFloat($('a').value), r = parseFloat($('r').value);
        if (!isFinite(a) || !isFinite(r)) return say('—', '');
        var net, tax, gross;
        if ($('m').value.charAt(0) === 'N') { net = a; tax = a * r / 100; gross = net + tax; }
        else { gross = a; net = a / (1 + r / 100); tax = gross - net; }
        say('Net    ' + net.toFixed(2) + '\nTax    ' + tax.toFixed(2) + '\nGross  ' + gross.toFixed(2),
            'Removing tax divides by 1 + rate. Taking the percentage off the gross is the common ' +
            'mistake and gives the wrong answer every time.');
      });
    });

  add('char-limits', 'marketing', 'Platform length checker', 'One piece of text against every platform limit.',
    ta('t', 'Your caption or title…') + OUT + NOTE,
    function () {
      var P = [['X / Twitter', 280], ['Instagram caption', 2200], ['YouTube title', 100],
               ['YouTube description', 5000], ['TikTok caption', 2200], ['Meta title tag', 60],
               ['Meta description', 160], ['LinkedIn post', 3000], ['Email subject', 60],
               ['Bluesky', 300], ['Pinterest', 500], ['Discord message', 2000]];
      live(['t'], function () {
        /* What a person would count: a family emoji is seven codes and one emoji. */
        var v = $('t').value || '', n;
        try { n = Array.from(new Intl.Segmenter().segment(v)).length; } catch (e) { n = Array.from(v).length; }
        if (!n) return say('—', '');
        say(P.map(function (p) {
          /* X counts a link as 23 and an emoji as 2, whatever they look like. */
          var c = p[0] === 'X / Twitter' ? window.ncText.xLength(v) : n, left = p[1] - c;
          return (left >= 0 ? '  ok  ' : ' over ') + p[0].padEnd(22) +
                 c + '/' + p[1] + (left < 0 ? '   ' + (-left) + ' over' : '');
        }).join('\n'), n + ' characters. Counted as characters, not bytes — an emoji is one here ' +
           'and may be two or more to the platform.');
      });
    });

  add('easing', 'developer', 'Easing curve values', 'cubic-bezier values for the usual motion curves.',
    field('Curve', sel('c', ['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear',
      'back-out', 'anticipate', 'sharp', 'gentle'])) +
    field('Duration (ms)', inp('d', '', '300', 'number')) + OUT + NOTE,
    function () {
      var C = {
        'ease': '0.25, 0.1, 0.25, 1', 'ease-in': '0.42, 0, 1, 1',
        'ease-out': '0, 0, 0.58, 1', 'ease-in-out': '0.42, 0, 0.58, 1',
        'linear': '0, 0, 1, 1', 'back-out': '0.34, 1.56, 0.64, 1',
        'anticipate': '0.68, -0.55, 0.27, 1.55', 'sharp': '0.4, 0, 0.6, 1',
        'gentle': '0.4, 0, 0.2, 1'
      };
      live(['c', 'd'], function () {
        var k = $('c').value, d = parseInt($('d').value, 10) || 300;
        say('transition: all ' + d + 'ms cubic-bezier(' + C[k] + ');\n\n' +
            'animation-timing-function: cubic-bezier(' + C[k] + ');',
            (k === 'back-out' || k === 'anticipate')
              ? 'This one overshoots — the second or fourth number is outside 0 to 1 on purpose. ' +
                'It cannot be used on a property that must not go past its end value.'
              : 'Paste straight into CSS.');
      });
    });

  /* ==========================================================================
     AI
     ==========================================================================
     Deliberately short. These are the things that can honestly be done in a
     tab with no model behind them. Anything that needs one is not here at all
     rather than here as a card that opens a apology.
     ======================================================================== */
  add('prompt-builder', 'ai', 'Prompt builder', 'Turns a rough idea into a prompt with the parts that matter.',
    field('What do you want?', ta('t', 'a thumbnail for a video about learning to edit')) +
    field('Role', sel('r', ['(none)', 'Video editor', 'Designer', 'Copywriter', 'Teacher', 'Developer'])) +
    field('Tone', sel('tn', ['(none)', 'Plain', 'Friendly', 'Formal', 'Blunt'])) +
    field('Length', sel('l', ['(none)', 'One line', 'A paragraph', 'A short list', 'Step by step'])) +
    OUT + NOTE,
    function () {
      live(['t', 'r', 'tn', 'l'], function () {
        var t = ($('t').value || '').trim();
        if (!t) return say('—', '');
        var p = [];
        if ($('r').value !== '(none)') p.push('You are a ' + $('r').value.toLowerCase() + '.');
        p.push(t.charAt(0).toUpperCase() + t.slice(1) + (/[.?!]$/.test(t) ? '' : '.'));
        if ($('tn').value !== '(none)') p.push('Write it in a ' + $('tn').value.toLowerCase() + ' tone.');
        if ($('l').value !== '(none)') p.push('Answer as ' + $('l').value.toLowerCase() + '.');
        p.push('If something important is missing, ask before answering.');
        say(p.join(' '),
            'This arranges what you typed. It does not talk to a model, so nothing you ' +
            'type here is sent anywhere.');
      });
    });

  add('token-estimate', 'ai', 'Token estimator', 'Roughly how much of a context window a text uses.',
    ta('t', 'Paste the text you would send…') + OUT + NOTE,
    function () {
      live(['t'], function () {
        var v = $('t').value || '';
        if (!v) return say('—', '');
        var words = (v.match(/\S+/g) || []).length;
        /* ~4 chars per token is the usual English rule of thumb; word count
           gives a second estimate and the truth is normally between them. */
        var byChar = Math.ceil(v.length / 4), byWord = Math.ceil(words * 1.33);
        var lo = Math.min(byChar, byWord), hi = Math.max(byChar, byWord);
        say('Roughly ' + lo + '–' + hi + ' tokens\n' +
            'Characters ' + v.length + '\nWords ' + words,
            'An estimate, not a count. Real tokenisers differ per model, and code, other ' +
            'languages and long words all push it up.');
      });
    });

  add('ai-disclosure', 'ai', 'AI disclosure line', 'A one-line credit for work a model helped with.',
    field('What did it help with?', sel('w', ['Ideas and outline', 'A first draft', 'Editing and tidying',
      'Images', 'Code', 'Subtitles or translation'])) +
    field('Tool name', inp('t', 'e.g. NovaClip AI', 'NovaClip AI')) + OUT + NOTE,
    function () {
      live(['w', 't'], function () {
        var w = $('w').value.toLowerCase(), t = ($('t').value || 'an AI tool').trim();
        say('Made with help from ' + t + ' (' + w + '). Everything here was checked by a person ' +
            'before it went out.',
            'Say it where people will see it, not in a footer nobody reads. Several platforms now ' +
            'require the label, and the ones that do not still notice.');
      });
    });

  window.NC_TOOLS_EXTRA = L;
  window.NC_TOOLS_EXTRA_IMPL = M;
})();
