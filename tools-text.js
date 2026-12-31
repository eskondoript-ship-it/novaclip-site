/* ============================================================================
   tools-text.js — the parts of the text tools that are easy to get wrong
   ============================================================================
   Reading JSON, CSV, hashtags, emoji, Roman numerals and lists of numbers.
   Two tools on one page used to do the same job in two ways and gave two
   answers, and novatools/ had a third copy without the repairs. This file is
   the one place now. novatools/tools-text.js is the same file, byte for byte:
   tests/tools-r4.test.mjs checks.
   ========================================================================== */
(function () {
  'use strict';
  /* A letter as a person counts one: in Hindi, Bengali and Thai a vowel sign
     is a mark of its own (\p{M}), and leaving marks out took words apart. */
  var W = '\\p{L}\\p{N}\\p{M}\\u200c\\u200d_';
  var EMOJI = new RegExp('\\p{Regional_Indicator}\\p{Regional_Indicator}|[0-9#*]\\ufe0f?\\u20e3|' +
    '(?:\\p{Emoji_Presentation}|\\p{Extended_Pictographic}\\ufe0f|[\\u2600-\\u27bf]|[\\u{1f300}-\\u{1faff}])(?:\\ufe0f|\\p{Emoji_Modifier})?[\\u{e0020}-\\u{e007f}]*' +
    '(?:\\u200d\\p{Extended_Pictographic}(?:\\ufe0f|\\p{Emoji_Modifier})?)*', 'gu');
  var STOP = new Set(('the a an and or but if then than that this these those of to in on at for with is are was were be been being it its as by ' +
    'from we you they he she i not no do does did have has had will would can could should our your their my me him her them what which who so ' +
    'yang dan di ke dari ini itu untuk dengan pada adalah juga atau tidak ada aku kamu saya dia kita kami mereka akan sudah bisa').split(' '));

  function graphemes(v) {
    try { return Array.from(new Intl.Segmenter().segment(v), function (x) { return x.segment; }); } catch (e) { return Array.from(v); }
  }
  function tags(v) { return v.match(new RegExp('#[' + W + ']+', 'gu')) || []; }

  /* ---- JSON ---- */
  /* Where it goes wrong. Browsers no longer say so for every mistake. */
  function where(s) {
    var i = 0, bad = function (why) { var e = new Error(why); e.at = i; throw e; };
    var ws = function () { while (i < s.length && ' \t\n\r'.indexOf(s[i]) >= 0) i++; };
    var str = function () {
      var from = i; i++;
      for (;;) {
        if (i >= s.length) { i = from; bad('This text starts with " and never ends'); }
        if (s[i] === '"') { i++; return; }
        if (s[i] < ' ') bad('A line break or tab inside a text has to be written as \\n or \\t');
        if (s[i] === '\\') { if (!/^\\(["\\\/bfnrt]|u[0-9a-fA-F]{4})/.test(s.substr(i, 6))) bad('This backslash does not belong here'); i += s[i + 1] === 'u' ? 6 : 2; } else i++;
      }
    };
    var val = function () {
      ws(); if (i >= s.length) bad('It stops before it is finished');
      var c = s[i], m;
      if (c === '"') return str();
      if (c === '{') {
        i++; ws(); if (s[i] === '}') { i++; return; }
        for (;;) {
          ws(); if (i >= s.length) bad('A } is missing at the end');
          if (s[i] !== '"') bad(s[i] === '}' ? 'There is a comma too many before this }' : 'A name has to be in double quotes');
          str(); ws(); if (s[i] !== ':') bad('A : is missing after the name'); i++; val(); ws();
          if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; return; } bad(i >= s.length ? 'A } is missing at the end' : 'A comma or } is missing here');
        }
      }
      if (c === '[') {
        i++; ws(); if (s[i] === ']') { i++; return; }
        for (;;) { ws(); if (s[i] === ']') bad('There is a comma too many before this ]'); val(); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === ']') { i++; return; } bad(i >= s.length ? 'A ] is missing at the end' : 'A comma or ] is missing here'); }
      }
      m = /^(?:true|false|null)(?![\w])|^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])/.exec(s.substr(i, 400)); if (!m) bad('This is not a value'); i += m[0].length;
    };
    try { val(); ws(); if (i < s.length) bad('There is something after the end'); } catch (e) {
      if (e.at === undefined) return null; var up = s.slice(0, e.at);
      return { why: e.message, at: e.at, line: up.split('\n').length, col: up.length - up.lastIndexOf('\n') };
    }
    return null;
  }
  /* New spaces, the same data. Reading it and writing it out again changed a
     long number (every Discord and X id), 1.0, and dropped a repeated name. */
  function json(text, gap) {
    JSON.parse(text);
    var T = text.match(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/g) || [], out = '', deep = 0, nl = function () { return gap ? '\n' + ' '.repeat(gap * deep) : ''; };
    for (var i = 0; i < T.length; i++) {
      var t = T[i], next = T[i + 1];
      if (t === '{' || t === '[') { if (next === '}' || next === ']') { out += t + next; i++; } else { deep++; out += t + nl(); } }
      else if (t === '}' || t === ']') { deep--; out += nl() + t; }
      else if (t === ',') out += t + nl(); else if (t === ':') out += gap ? ': ' : ':'; else out += t;
    }
    return out;
  }

  /* ---- CSV ---- */
  /* Excel in Indonesia and much of Europe saves "CSV" with semicolons. */
  function sepOf(text) {
    var n = { ',': 0, ';': 0, '\t': 0 }, q = false;
    for (var i = 0; i < text.length; i++) { var c = text[i]; if (c === '"') q = !q; else if (!q && c === '\n') { if (n[','] + n[';'] + n['\t']) break; } else if (!q && c in n) n[c]++; }
    return n[';'] > n[','] && n[';'] >= n['\t'] ? ';' : n['\t'] > n[','] ? '\t' : ',';
  }
  function csv(text) {
    text = String(text).replace(/^\uFEFF/, ''); var sep = sepOf(text), rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && cur.trim() === '') { q = true; cur = ''; }
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (c !== '\r') cur += c;
    }
    row.push(cur); rows.push(row);
    return { sep: sep, rows: rows.filter(function (x) { return x.some(function (y) { return y.trim() !== ''; }); }) };
  }
  /* Only a number that comes back the same is turned into one: 007 and a phone
     number starting with 0 are text, and stay text. */
  function typed(raw) { return raw !== '' && String(Number(raw)) === raw && isFinite(raw) ? Number(raw) : raw; }
  function objects(text) {
    var c = csv(text), head = (c.rows[0] || []).map(function (h) { return h.trim(); });
    return { sep: c.sep, list: c.rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, i) { o[h] = typed((r[i] == null ? '' : r[i]).trim()); }); return o; }) };
  }
  function cell(v) { var s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCsv(a) {
    if (a.every(Array.isArray)) return { text: a.map(function (r) { return r.map(cell).join(','); }).join('\n'), rows: a.length, cols: Math.max.apply(null, a.map(function (r) { return r.length; })) };
    var plain = function (o) { return !o || typeof o !== 'object' || Array.isArray(o); }, head = [];
    a.forEach(function (o) { (plain(o) ? ['value'] : Object.keys(o)).forEach(function (k) { if (head.indexOf(k) < 0) head.push(k); }); });
    return { rows: a.length, cols: head.length, text: [head.map(cell).join(',')].concat(a.map(function (o) { return head.map(function (h) { return cell(plain(o) ? (h === 'value' ? o : '') : o[h]); }).join(','); })).join('\n') };
  }

  /* ---- words ---- */
  function sentences(v) { return v.split(/[.!?\u3002\uff01\uff1f\u0964]+(?=\s|$)|[\u3002\uff01\uff1f]+|\n+/).filter(function (x) { return /[\p{L}\p{N}]/u.test(x); }).length; }
  function density(v) {
    var w = (v.toLowerCase().match(/[\p{L}\p{M}'\u200c\u200d]{2,}/gu) || []).filter(function (x) { return !STOP.has(x); }), f = Object.create(null);
    w.forEach(function (x) { f[x] = (f[x] || 0) + 1; });
    return { total: w.length, top: Object.entries(f).sort(function (a, b) { return b[1] - a[1]; }) };
  }
  /* What a copy from a PDF or a chat leaves behind and nobody can see. A joiner
     that does its work stays: it holds a family emoji together, and in Persian
     and Hindi it is part of how a word is written. */
  function clean(v) {
    return v.replace(/[\u200b\u2060-\u2064\ufeff\u00ad\u200e\u200f\u202a-\u202e\u2066-\u2069\u180e]/g, '')
      .replace(/[\u200c\u200d]/g, function (c, i, s) {
        var a = Array.from(s.slice(Math.max(0, i - 2), i)).pop() || '', b = String.fromCodePoint(s.codePointAt(i + 1) || 32);
        if (c === '\u200d' && /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f]/u.test(a) && /\p{Extended_Pictographic}/u.test(b)) return c;
        return /[\u0600-\u08ff\u0900-\u0dff]/.test(a) ? c : '';
      })
      .replace(/[\u00a0\u202f\u2000-\u200a\u205f]/g, ' ');
  }
  /* A post on X: a link is 23 whatever its length; an emoji and a Chinese,
     Japanese or Korean character are two. X's own counting rules. */
  function xLength(v) {
    var links = 0; v = v.replace(/\bhttps?:\/\/[^\s]+/gi, function () { links++; return ''; });
    return links * 23 + graphemes(v).reduce(function (n, g) {
      EMOJI.lastIndex = 0; if (EMOJI.test(g)) return n + 2;
      return n + Array.from(g).reduce(function (m, c) { var p = c.codePointAt(0); return m + (p <= 4351 || (p >= 8192 && p <= 8205) || (p >= 8208 && p <= 8223) || (p >= 8242 && p <= 8247) ? 1 : 2); }, 0);
    }, 0);
  }
  /* "iPhone AI" keeps its capitals, unless the whole text was in capitals. */
  function capital(w, all) { var a = Array.from(w); if (!all && /\p{Lu}/u.test(a.slice(1).join(''))) return w; return a[0].toUpperCase() + a.slice(1).join('').toLowerCase(); }
  function shouting(v) { return !/\p{Ll}/u.test(v); }

  /* ---- numbers ---- */
  /* "1,5" on lines of its own is one and a half; "12,40,7" is three numbers. */
  function numbers(v) {
    var bits = v.split(/[\s;]+/).filter(Boolean), point = false, comma = bits.length > 1 && !bits.some(function (x) { return /,$/.test(x); }), out = [];
    bits.forEach(function (x) {
      if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(x)) out.push(x.replace(/,/g, ''));
      else if (comma && /^-?\d+,\d+$/.test(x)) { point = true; out.push(x.replace(',', '.')); }
      else out = out.concat(x.split(','));
    });
    return { list: out.filter(Boolean).map(Number).filter(isFinite), comma: point };
  }
  /* One number as a person types it, as text that Number() reads ('' when it is
     not one). "50.000", "50,000" and "50000" are all fifty thousand; "2,5" is two
     and a half. "1.125" is 1125 where the dot separates thousands (dots), and
     1.125 where it does not. */
  function num(v, dots) {
    var s = String(v == null ? '' : v).replace(/[\s\u00a0\u202f'\u2019]/g, '').replace(/^[\u2212\u2013]/, '-').replace(/^\+/, ''), m;
    if (/^-?(\d+\.?\d*|\.\d+)e[-+]?\d+$/i.test(s)) return s;
    if (!/^-?[\d.,]*\d[\d.,]*$/.test(s)) return '';
    var last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), sign = s[last], other = sign === '.' ? ',' : '.';
    if (last < 0) return s;
    if (/^-?\d{1,3}([.,])\d{3}(\1\d{3})+$/.test(s)) return s.replace(/[.,]/g, '');
    if ((m = /^-?[1-9]\d{0,2}([.,])\d{3}$/.exec(s)) && ((m[1] === '.') === !!dots || /0$/.test(s))) return s.replace(/[.,]/g, '');
    if (s.indexOf(sign) !== last) return '';
    return s.split(other).join('').replace(',', '.');
  }
  var ROMAN = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  function toRoman(n) { var o = ''; ROMAN.forEach(function (r) { while (n >= r[0]) { o += r[1]; n -= r[0]; } }); return o; }
  /* The number, or 0 when nobody would write it so (IIII, IC, MMMM). */
  function fromRoman(v) {
    var V = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }, n = 0;
    for (var i = 0; i < v.length; i++) n += V[v[i]] < V[v[i + 1]] ? -V[v[i]] : V[v[i]];
    return n > 0 && n < 4000 && toRoman(n) === v ? n : 0;
  }
  function base64(s) { var bin = '', u = new TextEncoder().encode(s); for (var i = 0; i < u.length; i += 8192) bin += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(bin); }

  window.ncText = { graphemes: graphemes, tags: tags, tagWord: function (w) { return w.replace(new RegExp('[^' + W + ']', 'gu'), ''); },
    noTags: function (v) { return v.replace(new RegExp('#[' + W + ']+', 'gu'), ''); }, emoji: function (v) { return v.match(EMOJI) || []; }, noEmoji: function (v) { return v.replace(EMOJI, ''); },
    where: where, json: json, csv: csv, objects: objects, toCsv: toCsv, sentences: sentences, density: density, clean: clean, xLength: xLength, capital: capital, shouting: shouting,
    numbers: numbers, num: num, toRoman: toRoman, fromRoman: fromRoman, base64: base64 };
})();
