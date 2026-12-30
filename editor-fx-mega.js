/* NOVACLIP — THE THOUSAND: 1000 EFFECTS AND 1000 TRANSITIONS
 * ===========================================================================
 * Asked for in so many words: "expand the effects to 1000 and the transitions
 * too". editor-fx-pack.js, which this sits beside, argues at length against
 * writing to a number, and it is right about what goes wrong: vignette1 to
 * vignette9, a library where most tiles look the same. The request stands
 * anyway, so this file is built to meet the number WITHOUT doing that.
 *
 * HOW A THOUSAND CAN BE HONEST. Nothing here is one effect at nine strengths
 * — strength is already a slider on every effect. Each family below is ONE
 * engine and a set of parameters that change what you SEE: which two colours
 * a duotone maps to, which corner a light leak comes from, how many arms a
 * clock wipe has, which shape an iris opens as. Sixty duotones are sixty
 * different pictures. That is the same thing every large effects library is
 * made of; the difference is that this one says so, and that the Word file
 * listing them is generated from the registry rather than typed.
 *
 * WHAT IS NOT IN HERE, because it cannot be done honestly in a browser tab:
 * anything that needs a trained model (cut-outs, face effects, relighting),
 * and anything that is really licensed footage (overlay packs, stock light
 * leaks). Everything here is drawn, every frame, from the frame itself.
 *
 * IT WAS CHECKED, NOT ASSUMED. Before this shipped, every entry — these and
 * the ones already in the editor — was run through the real painters in a
 * browser on a test card and had to pass three things: it does not throw, it
 * visibly changes the picture, and its picture is not the same as another
 * entry's (compared at full size, at two moments in time for effects and at
 * three points through a transition). 975 effects and 978 transitions were
 * built; 40-odd failed that check as twins or as no change at all and are in
 * DROP below, and the weakest variants were trimmed to land on the number.
 * What the check cannot tell you is whether two entries that differ are
 * different ENOUGH to be worth having both. Sixty duotones differ; whether
 * anyone needs sixty is a fair question, and the answer is that a thousand
 * was asked for.
 *
 * WHERE IT PLUGS IN. The same four objects the pack uses, and nothing else:
 *
 *     NC_FX.PAINT[id]  = function (g, w, h, v, t)     v = strength 0..1
 *     NC_FX.TRANS[id]  = function (p, dir)            -> a frame transform
 *     NC_FX.TPAINT[id] = function (g, w, h, p, dir)   p = how much is visible
 *     NC_TRANS_UI.effects / .list                     what the panels show
 *
 * It registers a FIXED list — 929 effects and 918 transitions, the same on
 * every machine — which with the 71 and 82 the editor already had makes
 * exactly 1000 of each. See REGISTER at the bottom for why it is fixed and
 * not "top up to a thousand".
 *
 * THE IDS ARE FOREVER. A saved project stores the id of every effect and
 * transition on every clip. An id here is its family and its position in
 * that family's table, so: add to the END of a table, never the middle, and
 * never reorder one. Removing an entry leaves old projects with an effect
 * that silently does nothing.
 *
 * PERFORMANCE. A painter runs on every frame of the preview and of an export,
 * so nothing below loops over pixels. Everything is drawImage, gradients,
 * composite modes, clip paths and CSS filter strings — the paths a browser
 * runs on the GPU — and particle effects are capped at a couple of hundred
 * shapes.
 *
 * NO HARD STROBES. NovaClip is used by thirteen-year-olds and checks exports
 * for photosensitive flashing (moderate.js, WCAG 2.3.1: no more than three
 * flashes a second). An effects pack that shipped a 12Hz white strobe would
 * be handing people the thing the site then warns them about. The "pulse"
 * family is a smooth swell at 2Hz or slower, and nothing here flashes hard.
 *
 * GOES WITH editor-fx.js AND editor-trans.js. Loaded without them it does
 * nothing and says nothing.
 * ===========================================================================
 */
(function () {
  'use strict';
  if (window.NC_FX_MEGA) return;

  var TAU = Math.PI * 2;

  /* ---- private scratch pool, handed back clean (see the pack for why) ---- */
  var _p = [];
  function sc(n, w, h) {
    var c = _p[n];
    if (!c) c = _p[n] = document.createElement('canvas');
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    var g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.filter = 'none';
    g.clearRect(0, 0, w, h);
    return c;
  }
  function copyOf(n, g, w, h) {
    var c = sc(n, w, h);
    c.getContext('2d').drawImage(g.canvas, 0, 0, w, h);
    return c;
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function rnd(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  /* Replace the frame with what `draw` makes of a copy of it, at strength v.
     Used by everything that redraws the picture rather than adding to it. */
  function redo(g, w, h, v, draw) {
    var src = copyOf(0, g, w, h), out = sc(1, w, h), og = out.getContext('2d');
    draw(og, src);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = clamp(v, 0, 1); g.globalCompositeOperation = 'source-over';
    g.drawImage(out, 0, 0);
    g.restore();
  }
  /* Draw something OVER the frame with a blend mode, and only where the frame
     itself has pixels — so an effect on a cut-out, a sticker or a 3D model
     stays inside its shape instead of filling the rectangle around it. */
  function layer(g, w, h, alpha, mode, draw) {
    var L = sc(2, w, h), lg = L.getContext('2d');
    draw(lg);
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalAlpha = 1; lg.filter = 'none';
    lg.globalCompositeOperation = 'destination-in';
    lg.drawImage(g.canvas, 0, 0, w, h);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = clamp(alpha, 0, 1); g.globalCompositeOperation = mode || 'source-over';
    g.drawImage(L, 0, 0);
    g.restore();
  }

  /* ---- the palette --------------------------------------------------------
     ORDER IS PART OF THE IDS. Add to the end. */
  var COL = [
    ['Amber', '#FFB300'], ['Rose', '#FF4D8D'], ['Crimson', '#E11D48'], ['Magenta', '#E040FB'],
    ['Violet', '#8B5CF6'], ['Indigo', '#4F46E5'], ['Blue', '#2F7BFF'], ['Cyan', '#00E5FF'],
    ['Teal', '#14B8A6'], ['Mint', '#5EEAD4'], ['Lime', '#A3E635'], ['Green', '#22C55E'],
    ['Gold', '#FACC15'], ['Orange', '#FB923C'], ['Peach', '#FDBA74'], ['Coral', '#FF7A6B'],
    ['Sepia', '#A9743A'], ['Cream', '#FFF1D6'], ['White', '#FFFFFF'], ['Slate', '#64748B'],
    ['Navy', '#1E3A8A'], ['Black', '#000000'], ['Burgundy', '#7F1D3A'], ['Forest', '#14532D']
  ];
  function col(name) { for (var i = 0; i < COL.length; i++) if (COL[i][0] === name) return COL[i][1]; return '#FFFFFF'; }

  var FX = [];     /* { id, name, group, desc, paint } */
  var TR = [];     /* { id, name, cat, desc, step, paint } */
  /* LEFT OUT, BECAUSE THE CHECK SAID SO. A family is a table multiplied by a
     table, and some of the products come out as the same picture: an iris
     that "spins open" is no different from one that opens when the shape is
     a circle, a four-armed clock wipe looks the same whichever hour it
     starts from, a white filter multiplied over a shot changes nothing. The
     check that runs every entry (see the header) found each of these as an
     exact twin of another entry, or as no visible change at all, and they
     are skipped rather than counted. Nothing listed here was ever shipped,
     so no saved project refers to one. */
  var DROP = {
    'mx_bars2_0': 1, 'mx_bars2_1': 1,   /* 1.85:1 bars on a 16:9 frame are four pixels tall */
    'mt_blind24_1_0': 1, 'mt_blind4_2_1': 1, 'mt_clock3_a_4_0': 1, 'mt_clock3_a_4_1': 1,
    'mt_clock3_c_4_0': 1, 'mt_clock3_c_4_1': 1, 'mt_clock6_a_2_0': 1, 'mt_clock6_a_2_1': 1,
    'mt_clock6_a_4_0': 1, 'mt_clock6_a_4_1': 1, 'mt_clock6_c_2_0': 1, 'mt_clock6_c_2_1': 1,
    'mt_clock6_c_4_0': 1, 'mt_clock6_c_4_1': 1, 'mt_clock9_a_2_0': 1, 'mt_clock9_a_2_1': 1,
    'mt_clock9_a_4_0': 1, 'mt_clock9_a_4_1': 1, 'mt_clock9_c_2_0': 1, 'mt_clock9_c_2_1': 1,
    'mt_clock9_c_4_0': 1, 'mt_clock9_c_4_1': 1, 'mt_filt8': 1, 'mt_flip1_0_0': 1,
    'mt_iris0_2_0': 1, 'mt_iris0_2_1': 1, 'mt_one1': 1, 'mt_one2': 1, 'mx_focus5': 1,
    'mx_mir0': 1, 'mx_mir4': 1,
    'mx_pop1_0': 1, 'mx_pop2_0': 1, 'mx_pop3_0': 1, 'mx_pop4_0': 1, 'mx_win6_2': 1
  };
  function fx(id, name, group, desc, paint) { if (DROP['mx_' + id]) return; FX.push({ id: 'mx_' + id, name: name, group: group, desc: desc, paint: paint }); }
  function tr(id, name, cat, desc, step, paint) { if (DROP['mt_' + id]) return; TR.push({ id: 'mt_' + id, name: name, cat: cat, desc: desc, step: step, paint: paint }); }

  /* =========================================================================
     EFFECTS
     ========================================================================= */

  /* ---- DUOTONE: the darks become one colour, the lights another ---------- */
  var DUO = [
    ['Teal & Orange', '#0B3B4A', '#FFB070'], ['Midnight & Peach', '#141B4D', '#FFC9A8'],
    ['Plum & Gold', '#3B0F4F', '#FFD35C'], ['Navy & Coral', '#10224F', '#FF8A75'],
    ['Forest & Cream', '#0F3B26', '#FFF1D6'], ['Wine & Rose', '#4A0D2A', '#FFB3CC'],
    ['Ink & Cyan', '#0A1024', '#5EEBFF'], ['Cocoa & Sand', '#3A2212', '#F2D7A6'],
    ['Violet & Lime', '#2D1466', '#C8FF5A'], ['Petrol & Mint', '#06333B', '#A8FFE6'],
    ['Charcoal & Amber', '#1C1C1F', '#FFC14D'], ['Indigo & Pink', '#231466', '#FF9BD0'],
    ['Oxblood & Bone', '#3F0B10', '#F3EAD9'], ['Deep sea & Aqua', '#042A4A', '#7DE8FF'],
    ['Moss & Lemon', '#26360F', '#FFF27A'], ['Grape & Sky', '#3A1A5C', '#A9D8FF'],
    ['Rust & Ice', '#5A2410', '#DDF3FF'], ['Black & Red', '#0A0A0A', '#FF3B4E'],
    ['Black & Gold', '#0A0A0A', '#FFD45C'], ['Black & Cyan', '#06080C', '#39E6FF'],
    ['Black & Green', '#050A06', '#5CFF8A'], ['Black & Magenta', '#0A060C', '#FF5CF0'],
    ['Navy & White', '#0E1B4D', '#FFFFFF'], ['Sepia & Cream', '#3B2410', '#FFF0D0'],
    ['Purple & Orange', '#33125C', '#FF9A3D'], ['Blue & Yellow', '#102A8C', '#FFE84D'],
    ['Green & Pink', '#0E4A2E', '#FFA6D5'], ['Red & Teal', '#5C0F1A', '#7DF0E0'],
    ['Slate & Peach', '#27303F', '#FFCDB0'], ['Aubergine & Mint', '#33103A', '#B6FFE0'],
    ['Olive & Rose', '#353A12', '#FFC2D1'], ['Storm & Lilac', '#1F2A3D', '#D9C2FF'],
    ['Espresso & Butter', '#2A180C', '#FFE9A8'], ['Cobalt & Tangerine', '#0F2FA8', '#FFA24D'],
    ['Pine & Apricot', '#0E3A2B', '#FFC08A'], ['Mulberry & Sky', '#4A1040', '#B5E3FF'],
    ['Graphite & Lime', '#1B1E22', '#C6FF4D'], ['Royal & Gold', '#1B1670', '#FFD84D'],
    ['Maroon & Sand', '#4A1218', '#EBD3A8'], ['Lagoon & Coral', '#053F4A', '#FF8F7A'],
    ['Night & Neon pink', '#0B0B2A', '#FF4DD2'], ['Night & Neon blue', '#070B2A', '#4DA6FF'],
    ['Night & Neon green', '#06180F', '#4DFF9E'], ['Clay & Sky', '#5A2E1E', '#BFE6FF'],
    ['Smoke & Rose gold', '#2A2A2E', '#F7C6B0'], ['Jungle & Sun', '#0C3A1A', '#FFE066'],
    ['Twilight & Blush', '#231B4D', '#FFC4D6'], ['Tar & Tangerine', '#111111', '#FF8A2A'],
    ['Denim & Cream', '#1A3157', '#FFF3DC'], ['Berry & Lemon', '#5A0F3A', '#FFF06A'],
    ['Abyss & Violet', '#06061C', '#B58CFF'], ['Copper & Teal', '#5A2E12', '#6FE8D8'],
    ['Ash & Ice blue', '#2B2F33', '#CFEFFF'], ['Cherry & Cream', '#6B0F1F', '#FFF4E0'],
    ['Spruce & Gold', '#0F3A33', '#FFD766'], ['Dusk & Flame', '#2A1440', '#FF7A3D'],
    ['Coal & Silver', '#141414', '#E6E9EE'], ['Kelp & Pearl', '#16331F', '#F4F0E6'],
    ['Cosmos & Aqua', '#150A40', '#6BFFF0'], ['Brick & Bone', '#5C1F14', '#F1E8D8']
  ];
  DUO.forEach(function (d, i) {
    fx('duo' + i, 'Duotone · ' + d[0], 'Colour',
       'Shadows go ' + d[0].split(' & ')[0].toLowerCase() + ', highlights go ' + d[0].split(' & ')[1].toLowerCase() + '. A two-colour print of the shot.',
       function (g, w, h, v) {
         redo(g, w, h, v, function (og, src) {
           og.filter = 'grayscale(1) contrast(1.12)'; og.drawImage(src, 0, 0); og.filter = 'none';
           og.globalCompositeOperation = 'multiply'; og.fillStyle = d[2]; og.fillRect(0, 0, w, h);
           og.globalCompositeOperation = 'lighten'; og.fillStyle = d[1]; og.fillRect(0, 0, w, h);
           og.globalCompositeOperation = 'destination-in'; og.drawImage(src, 0, 0);
         });
       });
  });

  /* ---- GELS: one colour laid over the shot three different ways ---------- */
  var GELMODES = [
    ['mono', 'color', 'Everything in shades of one colour — a monochrome print in %s.', 1],
    ['wash', 'soft-light', 'A %s wash that tints the mid-tones and leaves black and white alone.', .9],
    ['filter', 'multiply', 'A %s filter over the lens: the whole frame darkens towards it.', .75]
  ];
  /* The first twelve colours only. All twenty-four were built and checked;
     the darker and paler half make gels that are hard to tell apart on a
     small screen, and a thousand is the number, not a floor. */
  COL.slice(0, 12).forEach(function (c, ci) {
    GELMODES.forEach(function (m, mi) {
      fx('gel' + ci + '_' + mi, c[0] + ' ' + m[0], 'Colour', m[2].replace('%s', c[0].toLowerCase()),
         function (g, w, h, v) {
           layer(g, w, h, v * m[3], m[1], function (lg) { lg.fillStyle = c[1]; lg.fillRect(0, 0, w, h); });
         });
    });
  });

  /* ---- GRADIENT MAPS: two colours across the frame ----------------------- */
  var GRADS = [
    ['Sunset', '#FF5E62', '#FFC371'], ['Ocean', '#2193B0', '#6DD5ED'], ['Aurora', '#00C9A7', '#845EC2'],
    ['Peach sky', '#FFB199', '#B8E1FF'], ['Vaporwave', '#FF6AD5', '#8DFFFF'], ['Lava', '#FF4B1F', '#1F1C18'],
    ['Emerald', '#11998E', '#C8FF8A'], ['Royal', '#141E8C', '#F5C16C'], ['Candy', '#FF9A9E', '#FAD0C4'],
    ['Dusk', '#2C3E50', '#FD746C'], ['Citrus', '#FDC830', '#F37335'], ['Frost', '#E0EAFC', '#6B8DD6'],
    ['Berry', '#8E2DE2', '#FF6CAB'], ['Moss', '#3A6B35', '#E3F2A0'], ['Flame', '#F12711', '#F5AF19'],
    ['Lagoon', '#43C6AC', '#191654'], ['Rose gold', '#F7C6B0', '#B76E79'], ['Neon', '#12FFF7', '#FF00D4'],
    ['Storm', '#373B44', '#4286F4'], ['Honey', '#F9D423', '#B7791F'], ['Grape', '#5B247A', '#1BCEDF'],
    ['Coral reef', '#FF7E5F', '#2BC0E4'], ['Midnight', '#0F2027', '#2C5364'], ['Blush', '#FFDDE1', '#EE9CA7'],
    ['Lime soda', '#D4FC79', '#96E6A1'], ['Copper', '#B79891', '#5A2E12'], ['Ice', '#A1C4FD', '#C2E9FB'],
    ['Cherry', '#EB3349', '#F45C43'], ['Jungle', '#134E5E', '#71B280'], ['Cosmic', '#3A1C71', '#FFAF7B']
  ];
  var GDIR = [['down', 'top to bottom'], ['diagonal', 'corner to corner'], ['glow', 'out from the centre']];
  GRADS.forEach(function (gr, gi) {
    GDIR.forEach(function (d, di) {
      fx('grad' + gi + '_' + di, gr[0] + ' gradient · ' + d[0], 'Colour',
         'A ' + gr[0].toLowerCase() + ' gradient runs ' + d[1] + ' and blends into the shot.',
         function (g, w, h, v) {
           layer(g, w, h, v * .85, 'overlay', function (lg) {
             var G = di === 0 ? lg.createLinearGradient(0, 0, 0, h)
                   : di === 1 ? lg.createLinearGradient(0, 0, w, h)
                   : lg.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * .62);
             G.addColorStop(0, gr[1]); G.addColorStop(1, gr[2]);
             lg.fillStyle = G; lg.fillRect(0, 0, w, h);
           });
         });
    });
  });

  /* ---- LIGHT LEAKS: where it comes in, and what colour ------------------- */
  var LPOS = [['top left', .05, .05], ['top right', .95, .05], ['bottom left', .05, .95], ['bottom right', .95, .95],
              ['left', 0, .5], ['right', 1, .5], ['top', .5, 0], ['bottom', .5, 1]];
  var LCOL = ['Amber', 'Crimson', 'Magenta', 'Blue', 'Teal', 'Gold', 'White', 'Orange'];
  LPOS.forEach(function (p, pi) {
    LCOL.forEach(function (cn, ci) {
      fx('leak' + pi + '_' + ci, cn + ' leak · ' + p[0], 'Light',
         cn + ' light spills in from the ' + p[0] + ' and drifts, like a camera back left ajar.',
         function (g, w, h, v, t) {
           var hex = col(cn), dx = Math.sin((t || 0) * .7 + pi) * .06, dy = Math.cos((t || 0) * .5 + ci) * .06;
           layer(g, w, h, v, 'screen', function (lg) {
             var cx = (p[1] + dx) * w, cy = (p[2] + dy) * h, R = Math.max(w, h) * .85;
             var G = lg.createRadialGradient(cx, cy, 0, cx, cy, R);
             G.addColorStop(0, rgba(hex, .95)); G.addColorStop(.35, rgba(hex, .45)); G.addColorStop(1, rgba(hex, 0));
             lg.fillStyle = G; lg.fillRect(0, 0, w, h);
           });
         });
    });
  });

  /* ---- VIGNETTES: the shape of the darkening, and what it darkens to ----- */
  var VSHAPE = [['Round', 1, 1, .38], ['Wide oval', 1.45, .8, .34], ['Tall oval', .8, 1.45, .34],
                ['Tight spot', 1, 1, .16], ['Soft corners', 1.25, 1.25, .52], ['Heavy', 1, 1, .05]];
  var VCOL = ['Black', 'White', 'Navy', 'Sepia', 'Burgundy', 'Forest', 'Violet', 'Teal'];
  VSHAPE.forEach(function (s, si) {
    VCOL.forEach(function (cn, ci) {
      fx('vig' + si + '_' + ci, s[0] + ' vignette · ' + cn.toLowerCase(), 'Lens',
         'The edges fall away to ' + cn.toLowerCase() + ' in a ' + s[0].toLowerCase() + ' shape, pulling the eye in.',
         function (g, w, h, v) {
           var hex = col(cn);
           layer(g, w, h, v, 'source-over', function (lg) {
             lg.translate(w / 2, h / 2); lg.scale(s[1] * w / 2, s[2] * h / 2);
             var G = lg.createRadialGradient(0, 0, s[3], 0, 0, 1.25);
             G.addColorStop(0, rgba(hex, 0)); G.addColorStop(1, rgba(hex, .96));
             lg.fillStyle = G; lg.fillRect(-4, -4, 8, 8);
           });
         });
    });
  });

  /* ---- FRAMES: bars, borders and windows --------------------------------- */
  var BARS = [['2.39:1 scope', 2.39], ['2:1 univisium', 2.0], ['1.85:1 flat', 1.85], ['4:3 classic', 4 / 3],
              ['1:1 square', 1], ['9:16 phone', 9 / 16]];
  BARS.forEach(function (b, bi) {
    ['Black', 'White'].forEach(function (cn, ci) {
      fx('bars' + bi + '_' + ci, b[0] + ' bars · ' + cn.toLowerCase(), 'Frames',
         cn + ' bars crop the picture to ' + b[0] + '. Strength slides the bars in.',
         function (g, w, h, v) {
           layer(g, w, h, 1, 'source-over', function (lg) {
             lg.fillStyle = col(cn);
             var cur = w / h;
             if (b[1] > cur) { var bh = (h - w / b[1]) / 2 * clamp(v * 1.25, 0, 1); lg.fillRect(0, 0, w, bh); lg.fillRect(0, h - bh, w, bh); }
             else { var bw = (w - h * b[1]) / 2 * clamp(v * 1.25, 0, 1); lg.fillRect(0, 0, bw, h); lg.fillRect(w - bw, 0, bw, h); }
           });
         });
    });
  });
  var BORDERCOL = ['White', 'Black', 'Gold', 'Rose', 'Cyan', 'Lime', 'Violet', 'Orange', 'Cream', 'Crimson'];
  BORDERCOL.forEach(function (cn, ci) {
    [['Thin', .012], ['Thick', .04], ['Rounded', .03]].forEach(function (s, si) {
      fx('border' + ci + '_' + si, s[0] + ' border · ' + cn.toLowerCase(), 'Frames',
         'A ' + s[0].toLowerCase() + ' ' + cn.toLowerCase() + ' border around the frame. Strength sets its weight.',
         function (g, w, h, v) {
           var t = Math.min(w, h) * s[1] * (.4 + v * 1.2);
           layer(g, w, h, 1, 'source-over', function (lg) {
             lg.fillStyle = col(cn); lg.fillRect(0, 0, w, h);
             lg.globalCompositeOperation = 'destination-out';
             if (si === 2 && lg.roundRect) { lg.beginPath(); lg.roundRect(t, t, w - 2 * t, h - 2 * t, t * 2.2); lg.fill(); }
             else lg.fillRect(t, t, w - 2 * t, h - 2 * t);
           });
         });
    });
  });
  /* viewfinders and camera furniture, drawn in strokes */
  var HUD = [
    ['Rule of thirds', 'A thirds grid, for lining a shot up.', function (lg, w, h) {
      lg.beginPath(); for (var i = 1; i < 3; i++) { lg.moveTo(w * i / 3, 0); lg.lineTo(w * i / 3, h); lg.moveTo(0, h * i / 3); lg.lineTo(w, h * i / 3); } lg.stroke(); }],
    ['Corner brackets', 'Four corner brackets, like a camera viewfinder.', function (lg, w, h, u) {
      var m = u * 4, L = u * 9; lg.beginPath();
      [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]].forEach(function (c) {
        lg.moveTo(c[0] + L * c[2], c[1]); lg.lineTo(c[0], c[1]); lg.lineTo(c[0], c[1] + L * c[3]); }); lg.stroke(); }],
    ['Crosshair', 'A fine crosshair through the middle of the frame.', function (lg, w, h, u) {
      lg.beginPath(); lg.moveTo(w / 2 - u * 8, h / 2); lg.lineTo(w / 2 + u * 8, h / 2); lg.moveTo(w / 2, h / 2 - u * 8); lg.lineTo(w / 2, h / 2 + u * 8);
      lg.moveTo(w / 2 + u * 3.5, h / 2); lg.arc(w / 2, h / 2, u * 3.5, 0, TAU); lg.stroke(); }],
    ['REC', 'A red dot and REC in the corner. It blinks once a second.', function (lg, w, h, u, t) {
      if (Math.floor(t * 2) % 2 === 0) { lg.fillStyle = '#FF2D2D'; lg.beginPath(); lg.arc(u * 6, u * 6.4, u * 1.5, 0, TAU); lg.fill(); }
      lg.fillStyle = '#FFFFFF'; lg.font = '700 ' + (u * 3.6) + 'px ui-monospace,Menlo,monospace'; lg.fillText('REC', u * 9, u * 7.7); }],
    ['Timecode', 'A running timecode along the bottom, like camera footage.', function (lg, w, h, u, t) {
      var s = Math.floor(t), f = Math.floor((t - s) * 30), z = function (n) { return (n < 10 ? '0' : '') + n; };
      lg.fillStyle = '#FFFFFF'; lg.font = '600 ' + (u * 3.2) + 'px ui-monospace,Menlo,monospace';
      lg.fillText('00:' + z(Math.floor(s / 60) % 60) + ':' + z(s % 60) + ':' + z(f), u * 4, h - u * 4); }],
    ['Safe area', 'The title-safe and action-safe boxes broadcasters frame to.', function (lg, w, h) {
      lg.strokeRect(w * .05, h * .05, w * .9, h * .9); lg.strokeRect(w * .1, h * .1, w * .8, h * .8); }],
    ['Centre mark', 'A small plus dead centre.', function (lg, w, h, u) {
      lg.beginPath(); lg.moveTo(w / 2 - u * 2.5, h / 2); lg.lineTo(w / 2 + u * 2.5, h / 2); lg.moveTo(w / 2, h / 2 - u * 2.5); lg.lineTo(w / 2, h / 2 + u * 2.5); lg.stroke(); }],
    ['Scope', 'A round scope with a mil-dot line across it.', function (lg, w, h, u) {
      var r = Math.min(w, h) * .42; lg.beginPath(); lg.arc(w / 2, h / 2, r, 0, TAU); lg.moveTo(w / 2 - r, h / 2); lg.lineTo(w / 2 + r, h / 2);
      lg.moveTo(w / 2, h / 2 - r); lg.lineTo(w / 2, h / 2 + r); lg.stroke();
      for (var i = -4; i <= 4; i++) { if (!i) continue; lg.beginPath(); lg.arc(w / 2 + i * r / 5, h / 2, u * .5, 0, TAU); lg.fill(); } }],
    ['Battery & signal', 'A battery and signal bars, as on a camcorder screen.', function (lg, w, h, u) {
      lg.strokeRect(w - u * 13, u * 4, u * 8, u * 4); lg.fillRect(w - u * 5, u * 5.2, u * .8, u * 1.6); lg.fillRect(w - u * 12.3, u * 4.7, u * 5, u * 2.6);
      for (var i = 0; i < 4; i++) lg.fillRect(w - u * 22 + i * u * 1.6, u * 8 - (i + 1) * u, u * 1, (i + 1) * u); }],
    ['Film sprockets', 'Sprocket holes down both edges, like a strip of film.', function (lg, w, h, u) {
      lg.fillStyle = '#000'; lg.fillRect(0, 0, u * 6, h); lg.fillRect(w - u * 6, 0, u * 6, h); lg.fillStyle = '#FFF';
      for (var y = u * 2; y < h; y += u * 6) { lg.fillRect(u * 1.6, y, u * 2.8, u * 3.4); lg.fillRect(w - u * 4.4, y, u * 2.8, u * 3.4); } }],
    ['Diagonals', 'Corner-to-corner guide lines.', function (lg, w, h) {
      lg.beginPath(); lg.moveTo(0, 0); lg.lineTo(w, h); lg.moveTo(w, 0); lg.lineTo(0, h); lg.stroke(); }],
    ['Golden spiral grid', 'The phi grid: thirds, pulled in towards the centre.', function (lg, w, h) {
      var a = .382, b = .618; lg.beginPath(); [a, b].forEach(function (k) { lg.moveTo(w * k, 0); lg.lineTo(w * k, h); lg.moveTo(0, h * k); lg.lineTo(w, h * k); }); lg.stroke(); }]
  ];
  HUD.forEach(function (H, hi) {
    fx('hud' + hi, H[0], 'Frames', H[1], function (g, w, h, v, t) {
      layer(g, w, h, clamp(v * 1.3, 0, 1), 'source-over', function (lg) {
        var u = Math.min(w, h) / 100;
        lg.strokeStyle = 'rgba(255,255,255,.92)'; lg.fillStyle = 'rgba(255,255,255,.92)';
        lg.lineWidth = Math.max(1.5, u * .7); lg.lineCap = 'round'; lg.lineJoin = 'round';
        H[2](lg, w, h, u, t || 0);
      });
    });
  });

  /* ---- PATTERNS: a screen laid over the picture -------------------------- */
  var _pat = {};
  function patTile(kind) {
    if (_pat[kind]) return _pat[kind];
    var s = 16, c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 2;
    if (kind === 0) g.fillRect(0, 0, s, 2);                                   /* scanlines */
    else if (kind === 1) g.fillRect(0, 0, 2, s);                              /* vertical lines */
    else if (kind === 2) { g.fillRect(0, 0, s, 1); g.fillRect(0, 0, 1, s); }  /* grid */
    else if (kind === 3) { g.beginPath(); g.arc(s / 2, s / 2, 3.2, 0, TAU); g.fill(); }   /* dots */
    else if (kind === 4) { g.beginPath(); g.moveTo(-2, s + 2); g.lineTo(s + 2, -2); g.stroke(); g.beginPath(); g.moveTo(-2, 2); g.lineTo(2, -2); g.stroke(); g.beginPath(); g.moveTo(s - 2, s + 2); g.lineTo(s + 2, s - 2); g.stroke(); }
    else if (kind === 5) { g.beginPath(); g.moveTo(-2, -2); g.lineTo(s + 2, s + 2); g.stroke(); g.beginPath(); g.moveTo(-2, s + 2); g.lineTo(s + 2, -2); g.stroke(); }
    else if (kind === 6) { g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); }   /* checker */
    else if (kind === 7) g.fillRect(0, 0, s, 6);                              /* thick bands */
    else if (kind === 8) { g.beginPath(); g.moveTo(0, s / 2); g.quadraticCurveTo(s / 4, 0, s / 2, s / 2); g.quadraticCurveTo(3 * s / 4, s, s, s / 2); g.stroke(); }   /* waves */
    else if (kind === 9) { g.beginPath(); g.moveTo(0, s); g.lineTo(s / 2, 0); g.lineTo(s, s); g.stroke(); }   /* zigzag */
    else if (kind === 10) { g.beginPath(); g.moveTo(s / 2, 2); g.lineTo(s - 2, s / 2); g.lineTo(s / 2, s - 2); g.lineTo(2, s / 2); g.closePath(); g.stroke(); }   /* diamonds */
    else { g.fillRect(7, 2, 2, 12); g.fillRect(2, 7, 12, 2); }                /* plus signs */
    return (_pat[kind] = c);
  }
  var PNAME = ['Scanlines', 'Vertical lines', 'Fine grid', 'Dot screen', 'Diagonal hatch', 'Cross hatch',
               'Checkerboard', 'Wide bands', 'Wave lines', 'Zigzag', 'Diamond mesh', 'Plus signs'];
  var PTINT = [['dark', '#000000', 'multiply'], ['light', '#FFFFFF', 'screen'], ['cyan', '#00E5FF', 'screen'],
               ['magenta', '#FF4DD2', 'screen'], ['amber', '#FFB300', 'screen'], ['green', '#39FF88', 'screen']];
  PNAME.forEach(function (pn, pi) {
    PTINT.forEach(function (tn, ti) {
      fx('pat' + pi + '_' + ti, pn + ' · ' + tn[0], 'Pattern',
         pn + ' laid over the picture in ' + tn[0] + '. Strength sets how strongly it prints.',
         function (g, w, h, v) {
           var sc2 = Math.max(1, Math.round(Math.min(w, h) / 270));
           layer(g, w, h, v * (ti === 0 ? .8 : .6), tn[2], function (lg) {
             if (ti === 0) { lg.fillStyle = '#fff'; lg.fillRect(0, 0, w, h); }
             lg.save(); lg.scale(sc2, sc2);
             lg.fillStyle = lg.createPattern(patTile(pi), 'repeat');
             if (ti === 0) lg.globalCompositeOperation = 'destination-out';
             lg.fillRect(0, 0, w / sc2 + 2, h / sc2 + 2); lg.restore();
             if (ti === 0) {                       /* invert: black lines on white, for multiply */
               lg.globalCompositeOperation = 'destination-over'; lg.fillStyle = '#000'; lg.fillRect(0, 0, w, h);
             } else if (ti > 1) { lg.globalCompositeOperation = 'source-in'; lg.fillStyle = tn[1]; lg.fillRect(0, 0, w, h); }
           });
         });
    });
  });

  /* ---- MIRRORS, KALEIDOSCOPES AND TILES ---------------------------------- */
  var MIRR = [['Mirror left', 'The left half, reflected onto the right.'], ['Mirror right', 'The right half, reflected onto the left.'],
              ['Mirror top', 'The top half, reflected below.'], ['Mirror bottom', 'The bottom half, reflected above.'],
              ['Mirror quad', 'One corner, reflected into all four.'], ['Mirror diagonal', 'Folded along the diagonal.']];
  MIRR.forEach(function (m, mi) {
    fx('mir' + mi, m[0], 'Warp', m[1], function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) {
        og.drawImage(src, 0, 0);
        if (mi === 0 || mi === 4) { og.save(); og.translate(w, 0); og.scale(-1, 1); og.drawImage(src, 0, 0, w / 2, h, 0, 0, w / 2, h); og.restore(); }
        if (mi === 1) { og.save(); og.translate(w, 0); og.scale(-1, 1); og.drawImage(src, w / 2, 0, w / 2, h, w / 2, 0, w / 2, h); og.restore(); }
        if (mi === 2) { og.save(); og.translate(0, h); og.scale(1, -1); og.drawImage(src, 0, 0, w, h / 2, 0, 0, w, h / 2); og.restore(); }
        if (mi === 3) { og.save(); og.translate(0, h); og.scale(1, -1); og.drawImage(src, 0, h / 2, w, h / 2, 0, h / 2, w, h / 2); og.restore(); }
        if (mi === 4) { var half = copyOf(3, og, w, h); og.save(); og.translate(0, h); og.scale(1, -1); og.drawImage(half, 0, 0, w, h / 2, 0, 0, w, h / 2); og.restore(); }
        if (mi === 5) { og.save(); og.beginPath(); og.moveTo(0, 0); og.lineTo(w, h); og.lineTo(0, h); og.closePath(); og.clip();
          og.transform(0, h / w, w / h, 0, 0, 0); og.drawImage(src, 0, 0); og.restore(); }
      });
    });
  });
  [3, 4, 5, 6, 8, 10, 12, 16].forEach(function (n) {
    fx('kal' + n, 'Kaleidoscope · ' + n, 'Warp', 'The frame folded into ' + n + ' mirrored wedges that turn slowly.',
       function (g, w, h, v, t) {
         redo(g, w, h, v, function (og, src) {
           var R = Math.sqrt(w * w + h * h) / 2, a = TAU / n, spin = (t || 0) * .25;
           for (var i = 0; i < n; i++) {
             og.save(); og.translate(w / 2, h / 2); og.rotate(i * a + spin);
             og.beginPath(); og.moveTo(0, 0); og.lineTo(R * 1.02, -R * Math.tan(a / 2) * 1.02); og.lineTo(R * 1.02, R * Math.tan(a / 2) * 1.02); og.closePath(); og.clip();
             if (i % 2) og.scale(1, -1);
             og.drawImage(src, -w / 2, -h / 2); og.restore();
           }
         });
       });
  });
  [[2, 2], [3, 3], [4, 4], [2, 1], [1, 2], [3, 1], [1, 3], [5, 5], [4, 2], [2, 4]].forEach(function (d) {
    fx('tile' + d[0] + 'x' + d[1], 'Tiles · ' + d[0] + '×' + d[1], 'Warp', 'The shot repeated in a ' + d[0] + ' by ' + d[1] + ' grid.',
       function (g, w, h, v) {
         redo(g, w, h, v, function (og, src) {
           for (var y = 0; y < d[1]; y++) for (var x = 0; x < d[0]; x++) og.drawImage(src, x * w / d[0], y * h / d[1], w / d[0], h / d[1]);
         });
       });
  });
  [[2, 2], [3, 3], [4, 2], [2, 1]].forEach(function (d) {
    fx('mtile' + d[0] + 'x' + d[1], 'Mirror tiles · ' + d[0] + '×' + d[1], 'Warp', 'A ' + d[0] + ' by ' + d[1] + ' grid where every other tile is flipped, so the edges meet.',
       function (g, w, h, v) {
         redo(g, w, h, v, function (og, src) {
           var cw = w / d[0], ch = h / d[1];
           for (var y = 0; y < d[1]; y++) for (var x = 0; x < d[0]; x++) {
             og.save(); og.translate(x * cw + cw / 2, y * ch + ch / 2); og.scale(x % 2 ? -1 : 1, y % 2 ? -1 : 1);
             og.drawImage(src, -cw / 2, -ch / 2, cw, ch); og.restore();
           }
         });
       });
  });

  /* ---- PIXELS ------------------------------------------------------------- */
  [['Fine pixels', 60, 1, 1], ['Pixels', 34, 1, 1], ['Chunky pixels', 18, 1, 1], ['Huge pixels', 9, 1, 1],
   ['Wide mosaic', 30, 2.4, 1], ['Tall mosaic', 30, 1, 2.4], ['Bricks', 22, 2, 1], ['Slats', 60, 6, 1],
   ['Columns', 60, 1, 6], ['8-bit', 48, 1, 1]].forEach(function (p, pi) {
    fx('pix' + pi, p[0], 'Art', 'The picture rebuilt from ' + p[0].toLowerCase() + '. Strength makes the blocks bigger.',
       function (g, w, h, v) {
         redo(g, w, h, 1, function (og, src) {
           var n = Math.max(4, p[1] * (1.6 - v * 1.3)), bw = Math.max(2, Math.round(w / (n * (w / h)) * p[2])), bh = Math.max(2, Math.round(h / n * p[3]));
           var sw = Math.max(1, Math.round(w / bw)), sh = Math.max(1, Math.round(h / bh)), s = sc(3, sw, sh), sg = s.getContext('2d');
           sg.imageSmoothingEnabled = true; sg.drawImage(src, 0, 0, sw, sh);
           if (pi === 9) { og.filter = 'contrast(1.5) saturate(1.6)'; }
           og.imageSmoothingEnabled = false; og.drawImage(s, 0, 0, sw, sh, 0, 0, w, h); og.imageSmoothingEnabled = true; og.filter = 'none';
         });
       });
  });

  /* ---- BLURS -------------------------------------------------------------- */
  function smear(og, src, w, h, dx, dy, n) {
    og.globalAlpha = 1; og.drawImage(src, 0, 0);
    for (var i = 1; i <= n; i++) { og.globalAlpha = 1 / (i + 1); og.drawImage(src, dx * i / n, dy * i / n); og.drawImage(src, -dx * i / n, -dy * i / n); }
    og.globalAlpha = 1;
  }
  [0, 45, 90, 135].forEach(function (deg) {
    fx('mblur' + deg, 'Motion blur · ' + deg + '°', 'Blur', 'Smeared along a ' + deg + '° line, the way a fast pan looks.',
       function (g, w, h, v) {
         redo(g, w, h, 1, function (og, src) {
           var d = Math.min(w, h) * .09 * v, a = deg * Math.PI / 180;
           smear(og, src, w, h, Math.cos(a) * d, Math.sin(a) * d, 9);
         });
       });
  });
  fx('zblur', 'Zoom blur', 'Blur', 'Streaks outward from the centre, as if the lens were pushing in.', function (g, w, h, v) {
    redo(g, w, h, 1, function (og, src) {
      og.drawImage(src, 0, 0);
      for (var i = 1; i <= 10; i++) { var s = 1 + v * .22 * i / 10; og.globalAlpha = 1 / (i + 1); og.drawImage(src, w / 2 - w * s / 2, h / 2 - h * s / 2, w * s, h * s); }
      og.globalAlpha = 1;
    });
  });
  fx('sblur', 'Spin blur', 'Blur', 'Smeared around the centre, like a wheel turning.', function (g, w, h, v) {
    redo(g, w, h, 1, function (og, src) {
      og.drawImage(src, 0, 0);
      for (var i = 1; i <= 9; i++) {
        [1, -1].forEach(function (sg) { og.save(); og.globalAlpha = 1 / (i + 1); og.translate(w / 2, h / 2); og.rotate(sg * v * .16 * i / 9); og.drawImage(src, -w / 2, -h / 2); og.restore(); });
      }
    });
  });
  [['Tilt-shift · horizon', 0, .5], ['Tilt-shift · low', 0, .68], ['Tilt-shift · high', 0, .32],
   ['Tilt-shift · upright', 1, .5], ['Tilt-shift · left', 1, .32], ['Tilt-shift · right', 1, .68]].forEach(function (T, ti) {
    fx('tilt' + ti, T[0], 'Blur', 'A sharp band with everything either side of it thrown out of focus — the miniature look.',
       function (g, w, h, v) {
         var src = copyOf(0, g, w, h), b = sc(1, w, h), bg = b.getContext('2d');
         bg.filter = 'blur(' + (Math.min(w, h) * .022 * v).toFixed(1) + 'px)'; bg.drawImage(src, 0, 0); bg.filter = 'none';
         bg.globalCompositeOperation = 'destination-in';
         var G = T[1] ? bg.createLinearGradient(0, 0, w, 0) : bg.createLinearGradient(0, 0, 0, h), c = T[2];
         G.addColorStop(0, '#000'); G.addColorStop(clamp(c - .2, 0, 1), '#000'); G.addColorStop(clamp(c - .06, 0, 1), 'rgba(0,0,0,0)');
         G.addColorStop(clamp(c + .06, 0, 1), 'rgba(0,0,0,0)'); G.addColorStop(clamp(c + .2, 0, 1), '#000'); G.addColorStop(1, '#000');
         bg.fillStyle = G; bg.fillRect(0, 0, w, h);
         g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b, 0, 0); g.restore();
       });
  });
  [['centre', .5, .5], ['top left', .28, .3], ['top right', .72, .3], ['bottom left', .28, .7], ['bottom right', .72, .7],
   ['left', .25, .5], ['right', .75, .5], ['top', .5, .28], ['bottom', .5, .72]].forEach(function (P, pi) {
    fx('focus' + pi, 'Focus spot · ' + P[0], 'Blur', 'Sharp in a circle at the ' + P[0] + ', soft everywhere else.',
       function (g, w, h, v) {
         var src = copyOf(0, g, w, h), b = sc(1, w, h), bg = b.getContext('2d');
         bg.filter = 'blur(' + (Math.min(w, h) * .02 * v).toFixed(1) + 'px)'; bg.drawImage(src, 0, 0); bg.filter = 'none';
         bg.globalCompositeOperation = 'destination-in';
         var R = Math.min(w, h) * .55, G = bg.createRadialGradient(P[1] * w, P[2] * h, R * .3, P[1] * w, P[2] * h, R);
         G.addColorStop(0, 'rgba(0,0,0,0)'); G.addColorStop(1, '#000'); bg.fillStyle = G; bg.fillRect(0, 0, w, h);
         g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b, 0, 0); g.restore();
       });
  });
  [['Soft lens', 'A gentle overall softness.', 1, .010], ['Dream haze', 'Soft and lifted, as if through gauze.', 1.15, .018],
   ['Frosted pane', 'Heavily diffused, like a bathroom window.', 1, .04], ['Myopia', 'Simply out of focus.', 1, .028]].forEach(function (B, bi) {
    fx('soft' + bi, B[0], 'Blur', B[1], function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) { og.filter = 'blur(' + (Math.min(w, h) * B[3]).toFixed(1) + 'px) brightness(' + B[2] + ')'; og.drawImage(src, 0, 0); og.filter = 'none'; });
    });
  });

  /* ---- CHANNEL SPLITS ----------------------------------------------------- */
  var SPLIT = [['RGB', '#FF0000', '#00FF00', '#0000FF'], ['Cyan / red', '#FF0000', '#00FFFF', null], ['Yellow / blue', '#FFFF00', '#0000FF', null]];
  var DIR8 = [['right', 1, 0], ['down-right', .7, .7], ['down', 0, 1], ['down-left', -.7, .7],
              ['left', -1, 0], ['up-left', -.7, -.7], ['up', 0, -1], ['up-right', .7, -.7]];
  SPLIT.forEach(function (S, si) {
    DIR8.forEach(function (D, di) {
      fx('split' + si + '_' + di, S[0] + ' split · ' + D[0], 'Glitch',
         'The colour channels pulled apart towards the ' + D[0] + ', like a misaligned print.',
         function (g, w, h, v) {
           var src = copyOf(0, g, w, h), out = sc(1, w, h), og = out.getContext('2d');
           var d = Math.min(w, h) * .03 * v, chans = [S[1], S[2], S[3]].filter(Boolean);
           chans.forEach(function (hex, i) {
             var c = sc(3, w, h), cg = c.getContext('2d'), k = (i - (chans.length - 1) / 2);
             cg.drawImage(src, D[1] * d * k, D[2] * d * k);
             cg.globalCompositeOperation = 'multiply'; cg.fillStyle = hex; cg.fillRect(0, 0, w, h);
             og.globalCompositeOperation = i ? 'lighter' : 'source-over'; og.drawImage(c, 0, 0);
           });
           og.globalCompositeOperation = 'destination-in'; og.drawImage(src, 0, 0);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(out, 0, 0); g.restore();
         });
    });
  });

  /* ---- GLITCHES ----------------------------------------------------------- */
  [4, 8, 16, 32].forEach(function (n) {
    [['rows', 0], ['columns', 1]].forEach(function (ax) {
      fx('slice' + n + '_' + ax[1], 'Slice glitch · ' + n + ' ' + ax[0], 'Glitch',
         n + ' ' + ax[0] + ' knocked sideways at random and snapped back, several times a second.',
         function (g, w, h, v, t) {
           redo(g, w, h, 1, function (og, src) {
             var tick = Math.floor((t || 0) * 10), amp = (ax[1] ? h : w) * .12 * v;
             for (var i = 0; i < n; i++) {
               var r = rnd(i * 13 + tick * 7 + n), d = r > .62 ? (rnd(i + tick * 3) - .5) * 2 * amp : 0;
               if (ax[1]) og.drawImage(src, i * w / n, 0, w / n + 1, h, i * w / n, d, w / n + 1, h);
               else og.drawImage(src, 0, i * h / n, w, h / n + 1, d, i * h / n, w, h / n + 1);
             }
           });
         });
    });
  });
  [['Block scramble', 6], ['Block scramble · fine', 12], ['Block scramble · coarse', 3]].forEach(function (B, bi) {
    fx('blocks' + bi, B[0], 'Glitch', 'Square blocks of the picture jump out of place, like a corrupted download.',
       function (g, w, h, v, t) {
         redo(g, w, h, 1, function (og, src) {
           og.drawImage(src, 0, 0);
           var tick = Math.floor((t || 0) * 8), cw = w / B[1], ch = h / (B[1] * h / w), k = Math.round(B[1] * B[1] * .18 * (.3 + v));
           for (var i = 0; i < k; i++) {
             var x = Math.floor(rnd(i * 5 + tick) * B[1]) * cw, y = Math.floor(rnd(i * 9 + tick * 2) * (h / ch)) * ch;
             og.drawImage(src, x, y, cw, ch, x + (rnd(i + tick * 5) - .5) * cw * 2 * v, y + (rnd(i * 3 + tick) - .5) * ch * v, cw, ch);
           }
         });
       });
  });
  [['VHS tracking · top', .12], ['VHS tracking · middle', .5], ['VHS tracking · bottom', .86]].forEach(function (T, ti) {
    fx('track' + ti, T[0], 'Retro', 'A band of torn, displaced lines that wanders — a tape that will not track.',
       function (g, w, h, v, t) {
         redo(g, w, h, 1, function (og, src) {
           og.drawImage(src, 0, 0);
           var y0 = (T[1] + Math.sin((t || 0) * 1.3) * .05) * h, bh = h * .09;
           for (var i = 0; i < 14; i++) {
             var y = y0 + i * bh / 14 - bh / 2, d = (rnd(i + Math.floor((t || 0) * 14)) - .5) * w * .16 * v;
             og.drawImage(src, 0, y, w, bh / 14 + 1, d, y, w, bh / 14 + 1);
           }
           og.fillStyle = 'rgba(255,255,255,' + (.10 * v) + ')'; og.fillRect(0, y0 - bh / 2, w, 2);
         });
       });
  });
  [['Vertical roll', 1, 0], ['Horizontal roll', 0, 1], ['Slow roll', 1, 0]].forEach(function (R, ri) {
    fx('roll' + ri, R[0], 'Retro', 'The picture slips round and wraps, like an old set losing its hold.',
       function (g, w, h, v, t) {
         redo(g, w, h, 1, function (og, src) {
           var sp = ri === 2 ? .12 : .45, o = (((t || 0) * sp * (.4 + v)) % 1);
           if (R[1]) { var y = o * h; og.drawImage(src, 0, y - h); og.drawImage(src, 0, y); }
           else { var x = o * w; og.drawImage(src, x - w, 0); og.drawImage(src, x, 0); }
         });
       });
  });
  [['Interlace tear', 2], ['Interlace tear · coarse', 6]].forEach(function (I, ii) {
    fx('lace' + ii, I[0], 'Glitch', 'Alternate lines pulled left and right, the comb you get from a bad deinterlace.',
       function (g, w, h, v, t) {
         redo(g, w, h, 1, function (og, src) {
           var lh = Math.max(1, Math.round(h / 270) * I[1]), d = w * .02 * v * (1 + .4 * Math.sin((t || 0) * 9));
           for (var y = 0, i = 0; y < h; y += lh, i++) og.drawImage(src, 0, y, w, lh, i % 2 ? d : -d, y, w, lh);
         });
       });
  });

  /* ---- CAMERA MOVES -------------------------------------------------------- */
  var MOVES = [
    ['Handheld', 'A loose handheld wobble.', function (t, v) { return { x: Math.sin(t * 2.1) * .012 * v + Math.sin(t * 5.3) * .004 * v, y: Math.cos(t * 1.7) * .012 * v, r: Math.sin(t * 1.3) * .01 * v, s: 1.05 }; }],
    ['Earthquake', 'A hard, fast shake.', function (t, v) { return { x: (rnd(Math.floor(t * 30)) - .5) * .06 * v, y: (rnd(Math.floor(t * 30) + 9) - .5) * .06 * v, r: (rnd(Math.floor(t * 30) + 4) - .5) * .03 * v, s: 1.1 }; }],
    ['Side shake', 'Shaken left and right.', function (t, v) { return { x: Math.sin(t * 22) * .03 * v, y: 0, r: 0, s: 1.08 }; }],
    ['Up-down shake', 'Shaken up and down.', function (t, v) { return { x: 0, y: Math.sin(t * 22) * .03 * v, r: 0, s: 1.08 }; }],
    ['Twist shake', 'Rocked about the centre.', function (t, v) { return { x: 0, y: 0, r: Math.sin(t * 16) * .05 * v, s: 1.14 }; }],
    ['Heartbeat', 'Two quick pushes in, then a rest — a pulse.', function (t, v) { var p = t % 1; var b = Math.max(0, Math.sin(p * TAU * 2)) * (p < .5 ? 1 : 0); return { x: 0, y: 0, r: 0, s: 1 + b * .08 * v }; }],
    ['Breathing', 'A slow, even push in and out.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1.04 + Math.sin(t * 1.4) * .04 * v }; }],
    ['Slow push in', 'Creeps steadily closer.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1 + ((t * .04) % .3) * v * 1.5 }; }],
    ['Slow pull out', 'Eases steadily back.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1.3 - ((t * .04) % .3) * v }; }],
    ['Drift left', 'Slides slowly left.', function (t, v) { return { x: -(((t * .03) % .1) - .05) * 2 * v, y: 0, r: 0, s: 1.12 }; }],
    ['Drift right', 'Slides slowly right.', function (t, v) { return { x: (((t * .03) % .1) - .05) * 2 * v, y: 0, r: 0, s: 1.12 }; }],
    ['Drift up', 'Slides slowly up.', function (t, v) { return { x: 0, y: -(((t * .03) % .1) - .05) * 2 * v, r: 0, s: 1.12 }; }],
    ['Drift down', 'Slides slowly down.', function (t, v) { return { x: 0, y: (((t * .03) % .1) - .05) * 2 * v, r: 0, s: 1.12 }; }],
    ['Sway', 'Rocks gently side to side, like a boat.', function (t, v) { return { x: Math.sin(t * 1.1) * .02 * v, y: 0, r: Math.sin(t * 1.1) * .035 * v, s: 1.1 }; }],
    ['Dutch tilt', 'Held at an angle.', function (t, v) { return { x: 0, y: 0, r: .14 * v, s: 1 + .28 * v }; }],
    ['Dutch tilt · left', 'Held at an angle the other way.', function (t, v) { return { x: 0, y: 0, r: -.14 * v, s: 1 + .28 * v }; }],
    ['Slow spin', 'Turns slowly about the centre.', function (t, v) { return { x: 0, y: 0, r: t * .25 * v, s: 1.5 }; }],
    ['Bounce', 'Bobs up and down, bouncing off the floor.', function (t, v) { return { x: 0, y: -Math.abs(Math.sin(t * 5)) * .05 * v, r: 0, s: 1.1 }; }],
    ['Jitter', 'Tiny nervous jumps.', function (t, v) { return { x: (rnd(Math.floor(t * 12)) - .5) * .015 * v, y: (rnd(Math.floor(t * 12) + 5) - .5) * .015 * v, r: 0, s: 1.04 }; }],
    ['Held close', 'Held closer, as if cut in on.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1 + .45 * v }; }],
    ['Beat pump', 'Jumps in twice a second and settles — for cutting to music.', function (t, v) { var p = (t * 2) % 1; return { x: 0, y: 0, r: 0, s: 1 + Math.pow(1 - p, 3) * .1 * v }; }],
    ['Orbit', 'Circles a small orbit.', function (t, v) { return { x: Math.cos(t * 1.6) * .02 * v, y: Math.sin(t * 1.6) * .02 * v, r: 0, s: 1.08 }; }],
    ['Figure of eight', 'Traces a slow figure of eight.', function (t, v) { return { x: Math.sin(t * 1.2) * .025 * v, y: Math.sin(t * 2.4) * .015 * v, r: 0, s: 1.1 }; }],
    ['Wobble zoom', 'Pushes in and out while rocking.', function (t, v) { return { x: 0, y: 0, r: Math.sin(t * 3) * .02 * v, s: 1.08 + Math.sin(t * 4) * .05 * v }; }],
    ['Flipped', 'Mirrored left to right.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1, fx: v > .5 ? -1 : 1 }; }],
    ['Upside down', 'Turned over.', function (t, v) { return { x: 0, y: 0, r: 0, s: 1, fy: v > .5 ? -1 : 1 }; }],
    ['Quarter turn', 'Turned on its side.', function (t, v) { return { x: 0, y: 0, r: Math.PI / 2 * Math.round(v), s: 1 }; }]
  ];
  MOVES.forEach(function (M, mi) {
    fx('move' + mi, M[0], 'Motion', M[1], function (g, w, h, v, t) {
      redo(g, w, h, 1, function (og, src) {
        var m = M[2](t || 0, v);
        og.translate(w / 2 + m.x * w, h / 2 + m.y * h); og.rotate(m.r); og.scale(m.s * (m.fx || 1), m.s * (m.fy || 1));
        og.drawImage(src, -w / 2, -h / 2);
      });
    });
  });

  /* ---- PULSES (smooth, slow, never a strobe — see the header) ------------- */
  ['White', 'Amber', 'Rose', 'Violet', 'Blue', 'Cyan', 'Lime', 'Gold'].forEach(function (cn, ci) {
    [['slow', .5], ['steady', 1], ['quick', 2]].forEach(function (S, si) {
      fx('pulse' + ci + '_' + si, cn + ' pulse · ' + S[0], 'Light',
         'A soft ' + cn.toLowerCase() + ' glow that swells and fades ' + (S[1] === .5 ? 'every two seconds' : S[1] === 1 ? 'once a second' : 'twice a second') + '. A swell, not a flash.',
         function (g, w, h, v, t) {
           var a = (.5 - .5 * Math.cos((t || 0) * TAU * S[1])) * v * .45;
           layer(g, w, h, a, 'screen', function (lg) { lg.fillStyle = col(cn); lg.fillRect(0, 0, w, h); });
         });
    });
  });

  /* ---- GLOWS --------------------------------------------------------------- */
  ['White', 'Amber', 'Rose', 'Violet', 'Blue', 'Cyan', 'Lime', 'Gold'].forEach(function (cn, ci) {
    [['Glow', .018], ['Wide glow', .05]].forEach(function (S, si) {
      fx('glow' + ci + '_' + si, cn + ' ' + S[0].toLowerCase(), 'Light',
         'The bright parts bloom outward in ' + cn.toLowerCase() + (si ? ', far and soft.' : '.'),
         function (g, w, h, v) {
           var src = copyOf(0, g, w, h), b = sc(1, w, h), bg = b.getContext('2d');
           bg.filter = 'blur(' + (Math.min(w, h) * S[1]).toFixed(1) + 'px) brightness(1.25) contrast(1.3)'; bg.drawImage(src, 0, 0); bg.filter = 'none';
           if (cn !== 'White') { bg.globalCompositeOperation = 'multiply'; bg.fillStyle = col(cn); bg.fillRect(0, 0, w, h); }
           bg.globalCompositeOperation = 'destination-in'; bg.drawImage(src, 0, 0);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = clamp(v, 0, 1); g.globalCompositeOperation = 'screen'; g.drawImage(b, 0, 0); g.restore();
         });
    });
  });

  /* ---- GRADES: what a colourist would call a look -------------------------- */
  var GRADE = [
    ['Warm', 'sepia(.25) saturate(1.25) hue-rotate(-8deg)'], ['Warmer', 'sepia(.45) saturate(1.4) hue-rotate(-12deg)'],
    ['Golden hour', 'sepia(.5) saturate(1.7) brightness(1.06) hue-rotate(-14deg)'], ['Candlelight', 'sepia(.75) saturate(1.8) brightness(.94) hue-rotate(-18deg)'],
    ['Cool', 'saturate(1.1) hue-rotate(12deg) brightness(1.02)'], ['Cooler', 'saturate(1.15) hue-rotate(24deg)'],
    ['Moonlight', 'saturate(.55) hue-rotate(32deg) brightness(.82) contrast(1.15)'], ['Arctic', 'saturate(.7) hue-rotate(40deg) brightness(1.12)'],
    ['Black & white', 'grayscale(1)'], ['Black & white · hard', 'grayscale(1) contrast(1.6)'],
    ['Black & white · soft', 'grayscale(1) contrast(.82) brightness(1.08)'], ['Silver', 'grayscale(1) contrast(1.2) brightness(1.1)'],
    ['Muted', 'saturate(.55)'], ['Washed', 'saturate(.7) contrast(.82) brightness(1.1)'],
    ['Vivid', 'saturate(1.6)'], ['Hyper', 'saturate(2.3) contrast(1.15)'],
    ['Flat', 'contrast(.72) brightness(1.06)'], ['Punchy', 'contrast(1.35) saturate(1.2)'],
    ['Crushed', 'contrast(1.75) brightness(.92)'], ['Matte', 'contrast(.8) brightness(1.12) saturate(.85)'],
    ['Under-exposed', 'brightness(.62)'], ['Low key', 'brightness(.78) contrast(1.25)'],
    ['Over-exposed', 'brightness(1.5) contrast(.92)'], ['High key', 'brightness(1.24) contrast(.9) saturate(.9)'],
    ['Sepia', 'sepia(1)'], ['Old photograph', 'sepia(.85) contrast(.9) brightness(1.08)'],
    ['Tobacco', 'sepia(.7) saturate(1.3) contrast(1.15) brightness(.9)'], ['Tea stain', 'sepia(.5) contrast(.88) brightness(1.1)'],
    ['Negative', 'invert(1)'], ['Negative · mono', 'invert(1) grayscale(1)'],
    ['Solarise', 'invert(.75) contrast(1.6) saturate(1.5)'], ['X-ray', 'invert(1) grayscale(1) contrast(1.6) brightness(1.1)'],
    ['Night scope', 'grayscale(1) brightness(1.4) contrast(1.3) sepia(1) hue-rotate(70deg) saturate(5)'],
    ['Heat map', 'grayscale(1) contrast(1.7) sepia(1) hue-rotate(-40deg) saturate(9)'],
    ['Blueprint', 'grayscale(1) contrast(1.4) sepia(1) hue-rotate(170deg) saturate(4)'],
    ['Emerald city', 'sepia(1) hue-rotate(90deg) saturate(2.2)'], ['Rose tint', 'sepia(1) hue-rotate(-55deg) saturate(2.4) brightness(1.05)'],
    ['Purple haze', 'sepia(1) hue-rotate(220deg) saturate(2.6)'], ['Acid', 'saturate(3) hue-rotate(70deg) contrast(1.2)'],
    ['Bleached', 'saturate(.35) contrast(1.4) brightness(1.1)'], ['Noir', 'grayscale(1) contrast(1.9) brightness(.86)'],
    ['Faded film', 'contrast(.78) brightness(1.14) saturate(.75) sepia(.18)'], ['Summer', 'saturate(1.45) brightness(1.08) sepia(.15) hue-rotate(-6deg)'],
    ['Autumn', 'sepia(.4) saturate(1.7) hue-rotate(-20deg) contrast(1.08)'], ['Winter', 'saturate(.75) hue-rotate(18deg) brightness(1.1) contrast(1.05)'],
    ['Spring', 'saturate(1.35) hue-rotate(8deg) brightness(1.08)'], ['Desert', 'sepia(.55) saturate(1.5) brightness(1.1) contrast(1.1)'],
    ['Deep sea', 'saturate(1.2) hue-rotate(28deg) brightness(.78) contrast(1.2)'], ['Jungle', 'saturate(1.5) hue-rotate(14deg) contrast(1.1) brightness(.95)'],
    ['Neon night', 'saturate(2) contrast(1.3) brightness(.9) hue-rotate(-12deg)'], ['Pastel', 'saturate(.8) brightness(1.18) contrast(.82)'],
    ['Grit', 'contrast(1.5) saturate(.7) brightness(.95)'], ['Glossy', 'contrast(1.2) saturate(1.35) brightness(1.06)'],
    ['Dusty', 'sepia(.3) saturate(.7) contrast(.9) brightness(1.06)'], ['Mint', 'sepia(.5) hue-rotate(100deg) saturate(1.3) brightness(1.08)']
  ];
  GRADE.forEach(function (G, gi) {
    fx('grade' + gi, G[0], 'Colour', 'A ' + G[0].toLowerCase() + ' grade over the whole shot.', function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) { og.filter = G[1]; og.drawImage(src, 0, 0); og.filter = 'none'; });
    });
  });
  for (var hs = 1; hs <= 23; hs++) (function (deg) {
    fx('hue' + deg, 'Hue shift · ' + deg + '°', 'Colour', 'Every colour turned ' + deg + '° round the wheel.', function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) { og.filter = 'hue-rotate(' + deg + 'deg)'; og.drawImage(src, 0, 0); og.filter = 'none'; });
    });
  })(hs * 15);
  [['Faded · neutral', '#8A8A8A'], ['Faded · warm', '#A07A52'], ['Faded · cool', '#5C7BA0'], ['Faded · green', '#5E8C6A'],
   ['Faded · rose', '#A8667E'], ['Faded · violet', '#7A66A8']].forEach(function (F, fi) {
    fx('fade' + fi, F[0], 'Retro', 'Blacks lifted towards ' + F[0].split(' · ')[1] + ', the way an old print loses its darks.', function (g, w, h, v) {
      layer(g, w, h, v * .5, 'lighten', function (lg) { lg.fillStyle = F[1]; lg.globalAlpha = .55; lg.fillRect(0, 0, w, h); });
    });
  });

  /* ---- WEATHER AND PARTICLES ----------------------------------------------- */
  function particles(n, seed, t, each) { for (var i = 0; i < n; i++) each(i, rnd(i * 3 + seed), rnd(i * 7 + seed + 1), rnd(i * 11 + seed + 2), t); }
  [['Drizzle', 60, .05, .6], ['Rain', 130, .08, 1], ['Downpour', 220, .12, 1.5]].forEach(function (R, ri) {
    [['straight', 0], ['slanting', .22], ['driving', .5]].forEach(function (A, ai) {
      fx('rain' + ri + '_' + ai, R[0] + ' · ' + A[0], 'Weather', R[0] + ' falling ' + A[0] + ' across the shot.', function (g, w, h, v, t) {
        layer(g, w, h, v * (ri === 2 ? .5 : .7), 'screen', function (lg) {
          lg.strokeStyle = 'rgba(210,225,255,.95)'; lg.lineWidth = Math.max(1.5, w / 420); lg.beginPath();
          particles(R[1], ri * 9 + ai, t || 0, function (i, a, b, c, tt) {
            var y = ((b + tt * (1.2 + c * .8) * R[3]) % 1.2 - .1) * h, x = ((a + (y / h) * A[1]) % 1.2 - .1) * w, L = h * R[2] * (.6 + c * .7);
            lg.moveTo(x, y); lg.lineTo(x - A[1] * L, y - L);
          });
          lg.stroke();
        });
      });
    });
  });
  [['Light snow', 50, .008, .25], ['Snow', 110, .009, .35], ['Blizzard', 200, .008, .9], ['Big flakes', 40, .022, .18]].forEach(function (S, si) {
    fx('snow' + si, S[0], 'Weather', S[0] + ' drifting down, swaying as it falls.', function (g, w, h, v, t) {
      layer(g, w, h, v * .9, 'screen', function (lg) {
        lg.fillStyle = '#fff';
        particles(S[1], 40 + si, t || 0, function (i, a, b, c, tt) {
          var y = ((b + tt * S[3] * (.5 + c)) % 1.1 - .05) * h, x = ((a + Math.sin(tt * (.6 + c) + i) * .02 + (si === 2 ? tt * .25 : 0)) % 1.1 - .05) * w;
          lg.globalAlpha = .45 + c * .55; lg.beginPath(); lg.arc(x, y, Math.min(w, h) * S[2] * (.5 + c), 0, TAU); lg.fill();
        });
      });
    });
  });
  [['Gold dust', 'Gold'], ['White dust', 'White'], ['Embers', 'Orange'], ['Fireflies', 'Lime'], ['Blue motes', 'Cyan'],
   ['Rose petals', 'Rose'], ['Violet sparks', 'Violet'], ['Ash', 'Slate']].forEach(function (P, pi) {
    [['sparse', 40], ['dense', 120]].forEach(function (D, di) {
      fx('dust' + pi + '_' + di, P[0] + ' · ' + D[0], 'Weather', P[0] + ' floating through the frame, ' + D[0] + '.', function (g, w, h, v, t) {
        layer(g, w, h, v, pi === 7 ? 'source-over' : 'screen', function (lg) {
          lg.fillStyle = col(P[1]);
          particles(D[1], 80 + pi * 3 + di, t || 0, function (i, a, b, c, tt) {
            var up = (pi === 2 || pi === 6) ? -1 : (pi === 5 || pi === 7) ? 1 : 0;
            var x = ((a + Math.sin(tt * (.3 + c * .5) + i) * .03) % 1) * w, y = (((b + up * tt * .08 * (.5 + c)) % 1) + 1) % 1 * h;
            lg.globalAlpha = (.3 + .7 * Math.abs(Math.sin(tt * (.8 + c) + i))) * (pi === 3 ? 1 : .8);
            var dr = Math.min(w, h) * (.006 + c * .011);
            lg.beginPath(); lg.arc(x, y, dr, 0, TAU); lg.fill();
            lg.globalAlpha *= .28; lg.beginPath(); lg.arc(x, y, dr * 2.6, 0, TAU); lg.fill();   /* a soft halo */
          });
        });
      });
    });
  });
  ['White', 'Amber', 'Rose', 'Blue', 'Cyan', 'Violet', 'Lime', 'Gold'].forEach(function (cn, ci) {
    [['Bokeh', .035], ['Big bokeh', .08]].forEach(function (B, bi) {
      fx('bokeh' + ci + '_' + bi, cn + ' ' + B[0].toLowerCase(), 'Light', 'Soft out-of-focus ' + cn.toLowerCase() + ' discs drifting in front of the lens.', function (g, w, h, v, t) {
        layer(g, w, h, v * .8, 'screen', function (lg) {
          particles(bi ? 14 : 30, 200 + ci * 5 + bi, t || 0, function (i, a, b, c, tt) {
            var x = ((a + tt * .012 * (c - .5)) % 1 + 1) % 1 * w, y = ((b + Math.sin(tt * .3 + i) * .03) % 1 + 1) % 1 * h, r = Math.min(w, h) * B[1] * (.5 + c);
            var G = lg.createRadialGradient(x, y, r * .55, x, y, r);
            G.addColorStop(0, rgba(col(cn), .22 + c * .2)); G.addColorStop(.85, rgba(col(cn), .34 + c * .2)); G.addColorStop(1, rgba(col(cn), 0));
            lg.fillStyle = G; lg.beginPath(); lg.arc(x, y, r, 0, TAU); lg.fill();
          });
        });
      });
    });
  });
  [['Stars', 90, 'White'], ['Twinkle', 40, 'Cream'], ['Starfield', 180, 'White']].forEach(function (S, si) {
    fx('stars' + si, S[0], 'Weather', 'Points of light scattered over the shot, each one glinting in its own time.', function (g, w, h, v, t) {
      layer(g, w, h, v, 'screen', function (lg) {
        lg.fillStyle = col(S[2]);
        particles(S[1], 300 + si, t || 0, function (i, a, b, c, tt) {
          lg.globalAlpha = .2 + .8 * Math.pow(Math.abs(Math.sin(tt * (.6 + c * 1.6) + i * 1.7)), 3);
          var r = Math.min(w, h) * (.004 + c * .006) * (si === 1 ? 1.8 : 1); lg.beginPath(); lg.arc(a * w, b * h, r, 0, TAU); lg.fill();
          if (si === 1) { lg.fillRect(a * w - r * 3, b * h - r * .2, r * 6, r * .4); lg.fillRect(a * w - r * .2, b * h - r * 3, r * .4, r * 6); }
        });
      });
    });
  });
  [['Confetti', ['#FF4D8D', '#FACC15', '#22C55E', '#2F7BFF', '#E040FB']], ['Gold confetti', ['#FACC15', '#FFE9A8', '#B7791F']],
   ['Pastel confetti', ['#FFC4D6', '#BFE6FF', '#D9C2FF', '#C8FFD8']]].forEach(function (C, ci) {
    fx('confetti' + ci, C[0], 'Weather', C[0] + ' tumbling down the frame.', function (g, w, h, v, t) {
      layer(g, w, h, v, 'source-over', function (lg) {
        particles(90, 400 + ci, t || 0, function (i, a, b, c, tt) {
          var y = ((b + tt * .22 * (.6 + c)) % 1.1 - .05) * h, x = ((a + Math.sin(tt * 2 + i) * .02) % 1) * w, s = Math.min(w, h) * .012;
          lg.save(); lg.translate(x, y); lg.rotate(tt * (2 + c * 4) + i); lg.fillStyle = C[1][i % C[1].length];
          lg.fillRect(-s, -s * .4 * Math.abs(Math.cos(tt * 3 + i)), s * 2, s * .8 * Math.abs(Math.cos(tt * 3 + i)) + 1); lg.restore();
        });
      });
    });
  });
  [['Bubbles', 'White'], ['Hearts', 'Rose'], ['Sparkles', 'Gold'], ['Blue sparkles', 'Cyan']].forEach(function (S, si) {
    fx('float' + si, S[0], 'Weather', S[0] + ' rising gently through the shot.', function (g, w, h, v, t) {
      layer(g, w, h, v * .9, si === 1 ? 'source-over' : 'screen', function (lg) {
        lg.strokeStyle = lg.fillStyle = col(S[1]); lg.lineWidth = Math.max(1, w / 700);
        particles(si === 0 ? 26 : 34, 500 + si, t || 0, function (i, a, b, c, tt) {
          var y = (1.05 - ((b + tt * .09 * (.5 + c)) % 1.1)) * h, x = ((a + Math.sin(tt * (.7 + c) + i) * .025) % 1) * w, r = Math.min(w, h) * (.01 + c * .018);
          lg.globalAlpha = .5 + c * .5; lg.beginPath();
          if (si === 0) { lg.arc(x, y, r, 0, TAU); lg.stroke(); }
          else if (si === 1) { lg.moveTo(x, y + r * .8); lg.bezierCurveTo(x - r * 1.6, y - r * .4, x - r * .6, y - r * 1.4, x, y - r * .4); lg.bezierCurveTo(x + r * .6, y - r * 1.4, x + r * 1.6, y - r * .4, x, y + r * .8); lg.fill(); }
          else { var k = Math.abs(Math.sin(tt * 3 + i)); lg.moveTo(x, y - r * k); lg.lineTo(x + r * .22, y - r * .22); lg.lineTo(x + r * k, y); lg.lineTo(x + r * .22, y + r * .22); lg.lineTo(x, y + r * k); lg.lineTo(x - r * .22, y + r * .22); lg.lineTo(x - r * k, y); lg.lineTo(x - r * .22, y - r * .22); lg.closePath(); lg.fill(); }
        });
      });
    });
  });
  [['Mist', 'White'], ['Warm haze', 'Peach'], ['Cold fog', 'Blue'], ['Smoke', 'Slate'], ['Toxic fog', 'Lime'], ['Dusk haze', 'Violet']].forEach(function (F, fi) {
    fx('fog' + fi, F[0], 'Weather', F[0] + ' drifting slowly across, thicker towards the ground.', function (g, w, h, v, t) {
      layer(g, w, h, v * .75, fi === 3 ? 'source-over' : 'screen', function (lg) {
        for (var i = 0; i < 9; i++) {
          var x = (((rnd(i + fi * 4) + (t || 0) * .015 * (i % 2 ? 1 : -1)) % 1.4) + 1.4) % 1.4 * w - w * .2, y = (.45 + rnd(i * 5 + fi) * .6) * h, r = Math.max(w, h) * (.25 + rnd(i * 9) * .25);
          var G = lg.createRadialGradient(x, y, 0, x, y, r); G.addColorStop(0, rgba(col(F[1]), .42)); G.addColorStop(1, rgba(col(F[1]), 0));
          lg.fillStyle = G; lg.fillRect(0, 0, w, h);
        }
      });
    });
  });
  [['from the top left', .1, -.1], ['from the top right', .9, -.1], ['from above', .5, -.15], ['from the left', -.12, .4]].forEach(function (P, pi) {
    [['Sun rays', 'Gold'], ['Cold rays', 'Cyan']].forEach(function (C, ci) {
      fx('rays' + pi + '_' + ci, C[0] + ' · ' + P[0].replace('from ', ''), 'Light', 'Shafts of light fanning ' + P[0] + ', slowly shifting.', function (g, w, h, v, t) {
        layer(g, w, h, v * .6, 'screen', function (lg) {
          var ox = P[1] * w, oy = P[2] * h, R = Math.max(w, h) * 1.8;
          for (var i = 0; i < 11; i++) {
            var a = Math.atan2(h * .6 - oy, w * .5 - ox) + (i - 5) * .16 + Math.sin((t || 0) * .3 + i) * .03, wd = .035 + rnd(i + pi) * .05;
            var G = lg.createLinearGradient(ox, oy, ox + Math.cos(a) * R, oy + Math.sin(a) * R); G.addColorStop(0, rgba(col(C[1]), .55)); G.addColorStop(1, rgba(col(C[1]), 0));
            lg.fillStyle = G; lg.beginPath(); lg.moveTo(ox, oy); lg.lineTo(ox + Math.cos(a - wd) * R, oy + Math.sin(a - wd) * R); lg.lineTo(ox + Math.cos(a + wd) * R, oy + Math.sin(a + wd) * R); lg.closePath(); lg.fill();
          }
        });
      });
    });
  });

  /* ---- SHAPE WINDOWS: the shot seen through a shape ------------------------ */
  function poly(g, cx, cy, r, n, rot, inner) {
    g.beginPath();
    var steps = inner ? n * 2 : n;
    for (var i = 0; i < steps; i++) {
      var a = rot + i * TAU / steps, rr = inner && (i % 2) ? r * inner : r;
      if (i) g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); else g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
  }
  /* reach = how far the shape has to grow, as a multiple of the frame's
     half-diagonal, before nothing is left outside it */
  var SHAPES = [
    ['Circle', 1.02, function (g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }],
    ['Diamond', 1.45, function (g, x, y, r) { poly(g, x, y, r, 4, 0); }],
    ['Square', 1.45, function (g, x, y, r) { poly(g, x, y, r, 4, Math.PI / 4); }],
    ['Triangle', 2.05, function (g, x, y, r) { poly(g, x, y, r, 3, -Math.PI / 2); }],
    ['Pentagon', 1.26, function (g, x, y, r) { poly(g, x, y, r, 5, -Math.PI / 2); }],
    ['Hexagon', 1.17, function (g, x, y, r) { poly(g, x, y, r, 6, 0); }],
    ['Octagon', 1.1, function (g, x, y, r) { poly(g, x, y, r, 8, Math.PI / 8); }],
    ['Star', 2.7, function (g, x, y, r) { poly(g, x, y, r, 5, -Math.PI / 2, .4); }],
    ['Six-point star', 1.8, function (g, x, y, r) { poly(g, x, y, r, 6, -Math.PI / 2, .58); }],
    ['Burst', 1.45, function (g, x, y, r) { poly(g, x, y, r, 12, 0, .72); }],
    ['Heart', 2.3, function (g, x, y, r) { g.beginPath(); for (var t = 0; t <= 48; t++) { var a = t / 48 * TAU, hx = 16 * Math.pow(Math.sin(a), 3), hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)); if (t) g.lineTo(x + hx / 17 * r, y + hy / 17 * r); else g.moveTo(x + hx / 17 * r, y + hy / 17 * r); } g.closePath(); }],
    ['Cross', 3.4, function (g, x, y, r) { var a = r * .34; g.beginPath(); g.rect(x - a, y - r, a * 2, r * 2); g.rect(x - r, y - a, r * 2, a * 2); }],
    ['Wide oval', 1.5, function (g, x, y, r) { g.beginPath(); g.ellipse(x, y, r * 1.4, r * .72, 0, 0, TAU); }],
    ['Tall oval', 1.5, function (g, x, y, r) { g.beginPath(); g.ellipse(x, y, r * .72, r * 1.4, 0, 0, TAU); }],
    ['Arch', 2.1, function (g, x, y, r) { g.beginPath(); g.moveTo(x - r * .75, y + r); g.lineTo(x - r * .75, y - r * .2); g.arc(x, y - r * .2, r * .75, Math.PI, 0); g.lineTo(x + r * .75, y + r); g.closePath(); }],
    ['Shield', 2.0, function (g, x, y, r) { g.beginPath(); g.moveTo(x - r * .8, y - r * .85); g.lineTo(x + r * .8, y - r * .85); g.lineTo(x + r * .8, y); g.quadraticCurveTo(x + r * .7, y + r * .8, x, y + r * 1.05); g.quadraticCurveTo(x - r * .7, y + r * .8, x - r * .8, y); g.closePath(); }]
  ];
  SHAPES.forEach(function (S, si) {
    [['on black', 0], ['on white', 1], ['on blur', 2]].forEach(function (B) {
      fx('win' + si + '_' + B[1], S[0] + ' window · ' + B[0], 'Frames',
         'The shot seen through a ' + S[0].toLowerCase() + ', ' + (B[1] === 2 ? 'with a blurred copy of itself behind.' : B[0].replace('on ', 'on a ') + ' ground.'),
         function (g, w, h, v) {
           var src = copyOf(0, g, w, h), out = sc(1, w, h), og = out.getContext('2d');
           var r = Math.min(w, h) * (.5 - .18 * v) * (si === 3 || si === 7 || si === 10 ? 1.15 : 1);
           og.save(); S[2](og, w / 2, h / 2 + (si === 3 ? r * .12 : 0), r, 0); og.clip(); og.drawImage(src, 0, 0); og.restore();
           og.globalCompositeOperation = 'destination-over';
           if (B[1] === 2) { og.filter = 'blur(' + (Math.min(w, h) * .03).toFixed(1) + 'px) brightness(.6)'; og.drawImage(src, -w * .05, -h * .05, w * 1.1, h * 1.1); og.filter = 'none'; }
           else { og.fillStyle = B[1] ? '#fff' : '#000'; og.fillRect(0, 0, w, h); }
           og.globalCompositeOperation = 'destination-in'; og.drawImage(src, 0, 0);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(out, 0, 0); g.restore();
         });
    });
  });

  /* ---- GHOSTS AND CLONES ---------------------------------------------------- */
  DIR8.forEach(function (D, di) {
    fx('ghost' + di, 'Ghost · ' + D[0], 'Art', 'A faint second copy of the shot, slipped towards the ' + D[0] + '.', function (g, w, h, v) {
      redo(g, w, h, 1, function (og, src) {
        og.drawImage(src, 0, 0); var d = Math.min(w, h) * .09 * v;
        og.globalAlpha = .45; og.drawImage(src, D[1] * d, D[2] * d); og.globalAlpha = .25; og.drawImage(src, D[1] * d * 2, D[2] * d * 2);
      });
    });
  });
  [['Double vision', 2], ['Triple vision', 3], ['Echo ring', 6]].forEach(function (E, ei) {
    fx('echo' + ei, E[0], 'Art', E[1] === 6 ? 'Six faint copies arranged in a ring around the shot.' : E[1] + ' overlapping copies, side by side.', function (g, w, h, v, t) {
      redo(g, w, h, 1, function (og, src) {
        var d = Math.min(w, h) * .07 * v;
        for (var i = 0; i < E[1]; i++) { var a = i * TAU / E[1] + (E[1] === 6 ? (t || 0) * .3 : 0); og.globalAlpha = 1 / (i + 1); og.drawImage(src, Math.cos(a) * d * (E[1] === 6 ? 1 : 1.6), E[1] === 6 ? Math.sin(a) * d : 0); }
      });
    });
  });
  [['Picture in picture · corner', 0], ['Picture in picture · centre', 1], ['Stacked', 2], ['Side by side', 3], ['Triptych', 4], ['Film strip', 5]].forEach(function (P) {
    fx('pip' + P[1], P[0], 'Frames', 'The shot shown as ' + P[0].toLowerCase().replace(' · ', ' in the ') + '.', function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) {
        if (P[1] < 2) { og.filter = 'blur(' + (Math.min(w, h) * .02).toFixed(1) + 'px) brightness(.55)'; og.drawImage(src, 0, 0); og.filter = 'none';
          var s = .46; if (P[1]) og.drawImage(src, w * (1 - s * 1.3) / 2, h * (1 - s * 1.3) / 2, w * s * 1.3, h * s * 1.3); else og.drawImage(src, w * (1 - s) - w * .04, h * .04, w * s, h * s); }
        else if (P[1] === 2) { og.drawImage(src, 0, h * .25, w, h * .5, 0, 0, w, h / 2); og.drawImage(src, 0, h * .25, w, h * .5, 0, h / 2, w, h / 2); }
        else if (P[1] === 3) { og.drawImage(src, w * .25, 0, w * .5, h, 0, 0, w / 2, h); og.drawImage(src, w * .25, 0, w * .5, h, w / 2, 0, w / 2, h); }
        else if (P[1] === 4) { for (var i = 0; i < 3; i++) og.drawImage(src, w / 3, 0, w / 3, h, i * w / 3 + 2, 0, w / 3 - 4, h); }
        else { og.fillStyle = '#000'; og.fillRect(0, 0, w, h); for (var k = 0; k < 4; k++) og.drawImage(src, k * w / 4 + 4, h * .14, w / 4 - 8, h * .72); }
      });
    });
  });

  /* ---- WAVES AND BENDS ------------------------------------------------------- */
  [['Ripple', 0, 6, 2], ['Slow swell', 0, 2.5, .8], ['Shiver', 0, 22, 9], ['Flag', 1, 4, 2.5], ['Heat haze', 0, 30, 6],
   ['Underwater', 0, 9, 1.6], ['Jelly', 1, 7, 4], ['Seasick', 1, 2, 1], ['Static wave', 0, 12, 0], ['Curtain', 1, 10, 1.5]].forEach(function (W, wi) {
    fx('wave' + wi, W[0], 'Warp', 'The picture bends in ' + (W[1] ? 'upright' : 'level') + ' waves — ' + W[0].toLowerCase() + '.', function (g, w, h, v, t) {
      redo(g, w, h, 1, function (og, src) {
        var n = 72, amp = (W[1] ? h : w) * .025 * v * (wi === 4 ? .35 : 1);
        for (var i = 0; i < n; i++) {
          var d = Math.sin(i / n * W[2] * TAU / 3 + (t || 0) * W[3]) * amp;
          if (W[1]) og.drawImage(src, i * w / n, 0, w / n + 1, h, i * w / n, d, w / n + 1, h);
          else og.drawImage(src, 0, i * h / n, w, h / n + 1, d, i * h / n, w, h / n + 1);
        }
      });
    });
  });
  [['Lean right', .25, 0], ['Lean left', -.25, 0], ['Lean back', 0, .18], ['Lean forward', 0, -.18],
   ['Squeeze', 0, 0, .72, 1], ['Stretch tall', 0, 0, 1, .72], ['Wide screen squash', 0, 0, 1.3, 1], ['Funhouse', .12, .1]].forEach(function (S, si) {
    fx('skew' + si, S[0], 'Warp', 'The frame pulled out of square — ' + S[0].toLowerCase() + '.', function (g, w, h, v) {
      redo(g, w, h, 1, function (og, src) {
        og.translate(w / 2, h / 2); og.transform(1, S[2] * v, S[1] * v, 1, 0, 0);
        if (S[3]) og.scale(1 + (S[3] - 1) * v, 1 + (S[4] - 1) * v);
        var k = 1 + Math.abs(S[1] * v) + Math.abs(S[2] * v); og.scale(k, k); og.drawImage(src, -w / 2, -h / 2);
      });
    });
  });

  /* ---- GRAIN, FLICKER AND OLD STOCK ------------------------------------------ */
  var _noise = [];
  function noiseTile(kind) {
    if (_noise[kind]) return _noise[kind];
    var s = 128, c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d'), d = g.createImageData(s, s);
    for (var i = 0; i < d.data.length; i += 4) {
      var n = Math.floor(rnd(i * .37 + kind * 91) * 255);
      d.data[i] = kind === 1 ? Math.floor(rnd(i * .11 + 5) * 255) : n; d.data[i + 1] = kind === 1 ? Math.floor(rnd(i * .23 + 9) * 255) : n; d.data[i + 2] = n; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    return (_noise[kind] = c);
  }
  [['Fine grain', 1, 0], ['Grain', 2, 0], ['Coarse grain', 4, 0], ['Colour grain', 2, 1], ['Coarse colour grain', 4, 1], ['Static', 3, 0]].forEach(function (G, gi) {
    fx('grain' + gi, G[0], 'Retro', G[0] + ' over the picture, moving every frame like real film stock.', function (g, w, h, v, t) {
      /* BIG GRAINS COUNT AS FLASHES. New ones on every frame made coarse grain and
         static flash four to seven times a second (WCAG 2.3.1 allows three). So the
         strong pattern changes six times a second, and a faint one keeps the shimmer. */
      var big = G[1] > 2, all = v * (gi === 5 ? .7 : .42);
      [[big ? 6 : 24, all], [24, big ? all * .22 : 0]].forEach(function (N, ni) {
        if (N[1]) layer(g, w, h, N[1], gi === 5 ? 'screen' : 'overlay', function (lg) {
          var k = Math.max(1, Math.round(Math.min(w, h) / 540)) * G[1], tick = Math.floor((t || 0) * N[0]) + ni * 7;
          lg.save(); lg.scale(k, k); lg.translate(-rnd(tick) * 128, -rnd(tick + 3) * 128);
          lg.fillStyle = lg.createPattern(noiseTile(G[2]), 'repeat'); lg.fillRect(0, 0, w / k + 260, h / k + 260); lg.restore();
        });
      });
    });
  });
  [['Dust & scratches', 0], ['Heavy scratches', 1], ['Hair in the gate', 2]].forEach(function (S) {
    fx('scratch' + S[1], S[0], 'Retro', 'Marks on the film itself: ' + S[0].toLowerCase() + ', different on every frame.', function (g, w, h, v, t) {
      layer(g, w, h, v, 'screen', function (lg) {
        var tick = Math.floor((t || 0) * 12); lg.strokeStyle = 'rgba(255,255,255,.7)'; lg.fillStyle = 'rgba(255,255,255,.75)'; lg.lineWidth = Math.max(1, w / 1100);
        if (S[1] === 2) { lg.lineWidth = Math.max(1.5, w / 500); lg.beginPath(); lg.moveTo(w * .7, h * .02); lg.bezierCurveTo(w * .78, h * .1, w * .66, h * .16, w * .74, h * .26); lg.stroke(); return; }
        for (var i = 0; i < (S[1] ? 7 : 3); i++) { var x = rnd(i + tick * 3) * w; lg.globalAlpha = .25 + rnd(i * 5 + tick) * .5; lg.beginPath(); lg.moveTo(x, 0); lg.lineTo(x + (rnd(i + tick) - .5) * w * .01, h); lg.stroke(); }
        for (var k = 0; k < (S[1] ? 14 : 22); k++) { lg.globalAlpha = .5; lg.beginPath(); lg.arc(rnd(k * 7 + tick) * w, rnd(k * 11 + tick * 2) * h, Math.min(w, h) * (.0015 + rnd(k) * .004), 0, TAU); lg.fill(); }
      });
    });
  });
  [['Lamp flicker', .12], ['Projector flicker', .22], ['Dying bulb', .4]].forEach(function (F, fi) {
    fx('flick' + fi, F[0], 'Retro', 'The brightness wavers unevenly, like ' + (fi === 2 ? 'a bulb on its way out.' : 'film through an old projector.'), function (g, w, h, v, t) {
      var tick = Math.floor((t || 0) * (fi === 2 ? 5 : 3)), k = 1 - rnd(tick + fi * 17) * F[1] * v;
      redo(g, w, h, 1, function (og, src) { og.filter = 'brightness(' + k.toFixed(3) + ')'; og.drawImage(src, 0, 0); og.filter = 'none'; });
    });
  });
  [['Super 8', 'sepia(.45) saturate(1.3) contrast(1.12)', 4, .5], ['16mm', 'saturate(.9) contrast(1.1)', 2, .3], ['35mm', 'contrast(1.06) saturate(1.05)', 1, .16],
   ['Home video', 'saturate(1.3) contrast(.92) brightness(1.06)', 3, 0], ['Security camera', 'grayscale(1) contrast(1.3) brightness(.95)', 3, .25], ['Old newsreel', 'grayscale(1) contrast(1.45) sepia(.2)', 4, .5]].forEach(function (S, si) {
    fx('stock' + si, S[0], 'Retro', 'The whole look of ' + S[0] + ': its colour, its grain and its falloff together.', function (g, w, h, v, t) {
      redo(g, w, h, v, function (og, src) {
        og.filter = S[1]; og.drawImage(src, 0, 0); og.filter = 'none';
        var k = Math.max(1, Math.round(Math.min(w, h) / 540)) * S[2], tick = Math.floor((t || 0) * 24);
        og.save(); og.globalAlpha = .3; og.globalCompositeOperation = 'overlay'; og.scale(k, k); og.translate(-rnd(tick) * 128, -rnd(tick + 3) * 128);
        og.fillStyle = og.createPattern(noiseTile(0), 'repeat'); og.fillRect(0, 0, w / k + 260, h / k + 260); og.restore();
        if (S[3]) { var G = og.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.max(w, h) * .72); G.addColorStop(0, 'rgba(0,0,0,0)'); G.addColorStop(1, 'rgba(0,0,0,' + S[3] + ')'); og.fillStyle = G; og.fillRect(0, 0, w, h); }
        og.globalCompositeOperation = 'destination-in'; og.drawImage(src, 0, 0);
      });
    });
  });

  /* ---- COLOUR POP: colour survives in one part of the frame --------------- */
  var POPZ = [
    ['the centre', function (mg, w, h) { mg.beginPath(); mg.arc(w / 2, h / 2, Math.min(w, h) * .32, 0, TAU); mg.fill(); }],
    ['the left half', function (mg, w, h) { mg.fillRect(-w, -h, w * 1.5, h * 3); }],
    ['the right half', function (mg, w, h) { mg.fillRect(w / 2, -h, w * 1.5, h * 3); }],
    ['the top half', function (mg, w, h) { mg.fillRect(-w, -h, w * 3, h * 1.5); }],
    ['the bottom half', function (mg, w, h) { mg.fillRect(-w, h / 2, w * 3, h * 1.5); }],
    ['a diagonal band', function (mg, w, h) { mg.translate(w / 2, h / 2); mg.rotate(-Math.PI / 5); mg.fillRect(-w * 2, -Math.min(w, h) * .2, w * 4, Math.min(w, h) * .4); }],
    ['a stripe down the middle', function (mg, w, h) { mg.fillRect(w * .34, -h, w * .32, h * 3); }],
    ['the edges', function (mg, w, h) { mg.fillRect(-w, -h, w * 3, h * 3); mg.globalCompositeOperation = 'destination-out'; mg.beginPath(); mg.ellipse(w / 2, h / 2, w * .3, h * .3, 0, 0, TAU); mg.fill(); }]
  ];
  [['Colour pop', 'grayscale(1) contrast(1.08)', 'black and white'],
   ['Sepia pop', 'grayscale(1) sepia(1)', 'sepia'],
   ['Cold pop', 'grayscale(1) sepia(1) hue-rotate(175deg) saturate(1.5)', 'a cold blue']].forEach(function (T, ti) {
    POPZ.forEach(function (Z, zi) {
      fx('pop' + zi + '_' + ti, T[0] + ' · ' + Z[0].replace(/^(the|a) /, ''), 'Colour',
         'Colour survives in ' + Z[0] + '; everything else goes ' + T[2] + '.', function (g, w, h, v) {
        redo(g, w, h, v, function (og, src) {
          og.filter = T[1]; og.drawImage(src, 0, 0); og.filter = 'none';
          var m = sc(3, w, h), mg = m.getContext('2d');
          mg.save(); mg.filter = 'blur(' + (Math.min(w, h) * .035).toFixed(1) + 'px)'; mg.fillStyle = '#000'; Z[1](mg, w, h); mg.restore();
          mg.setTransform(1, 0, 0, 1, 0, 0); mg.filter = 'none'; mg.globalCompositeOperation = 'source-in'; mg.drawImage(src, 0, 0);
          og.drawImage(m, 0, 0);
        });
      });
    });
  });

  /* ---- BEFORE / AFTER: half the frame graded, half left as it was --------- */
  var HALVES = [
    ['left', function (g, w, h) { g.rect(0, 0, w / 2, h); }, function (g, w, h) { g.moveTo(w / 2, 0); g.lineTo(w / 2, h); }],
    ['right', function (g, w, h) { g.rect(w / 2, 0, w / 2, h); }, function (g, w, h) { g.moveTo(w / 2, 0); g.lineTo(w / 2, h); }],
    ['top', function (g, w, h) { g.rect(0, 0, w, h / 2); }, function (g, w, h) { g.moveTo(0, h / 2); g.lineTo(w, h / 2); }],
    ['bottom', function (g, w, h) { g.rect(0, h / 2, w, h / 2); }, function (g, w, h) { g.moveTo(0, h / 2); g.lineTo(w, h / 2); }],
    ['upper diagonal', function (g, w, h) { g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(0, h); g.closePath(); }, function (g, w, h) { g.moveTo(w, 0); g.lineTo(0, h); }],
    ['lower diagonal', function (g, w, h) { g.moveTo(w, h); g.lineTo(w, 0); g.lineTo(0, h); g.closePath(); }, function (g, w, h) { g.moveTo(w, 0); g.lineTo(0, h); }]
  ];
  [['black and white', 'grayscale(1) contrast(1.1)'], ['warm', 'sepia(.55) saturate(1.6)'],
   ['negative', 'invert(1)'], ['vivid', 'saturate(2.3) contrast(1.15)']].forEach(function (G, gi) {
    HALVES.forEach(function (H, hi) {
      fx('half' + hi + '_' + gi, 'Split · ' + H[0] + ' ' + G[0], 'Colour',
         'The ' + H[0] + ' of the frame goes ' + G[0] + ' and the rest is left alone, with a line between — a before and after in one shot.',
         function (g, w, h, v) {
        redo(g, w, h, v, function (og, src) {
          og.drawImage(src, 0, 0);
          og.save(); og.beginPath(); H[1](og, w, h); og.clip(); og.filter = G[1]; og.drawImage(src, 0, 0); og.restore();
          og.save(); og.filter = 'none'; og.strokeStyle = 'rgba(255,255,255,.92)'; og.lineWidth = Math.max(1.5, Math.min(w, h) * .007);
          og.beginPath(); H[2](og, w, h); og.stroke(); og.restore();
          og.globalCompositeOperation = 'destination-in'; og.drawImage(src, 0, 0);
        });
      });
    });
  });

  /* ---- CARDS: the shot as a card over a blurred copy of itself ------------
     The single most used look in short video: a wide clip in a tall frame,
     with its own blur filling the space the bars would have taken. */
  [['Blur background', 'The shot sits smaller over a blurred, dimmed copy of itself.', .8, 0, 0, 0],
   ['Blur background · small', 'The shot sits small in the middle of its own blur.', .6, 0, 0, 0],
   ['Rounded card', 'A round-cornered card with a shadow, over the shot blurred.', .7, 0, .1, 0],
   ['Tilted card', 'A card leaning a little to the left, over the shot blurred.', .74, -4, .04, 0],
   ['Tilted card · other way', 'A card leaning a little to the right, over the shot blurred.', .74, 4, .04, 0],
   ['Polaroid', 'A white-bordered instant print, slightly crooked, over the shot blurred.', .6, -3, 0, 1],
   ['Phone card', 'The middle of the shot cropped tall like a phone screen, over its own blur.', .9, 0, .06, 2],
   ['Square card', 'The middle of the shot cropped square, over its own blur.', .82, 0, .03, 3]
  ].forEach(function (C, ci) {
    fx('card' + ci, C[0], 'Frames', C[1], function (g, w, h, v) {
      redo(g, w, h, v, function (og, src) {
        var m = Math.min(w, h);
        og.save();
        og.filter = 'blur(' + (m * .05).toFixed(1) + 'px) brightness(.62)'; og.drawImage(src, -w * .12, -h * .12, w * 1.24, h * 1.24); og.filter = 'none';
        var sx = 0, sy = 0, sw = w, sh = h;
        if (C[5] === 2) { sw = Math.min(w, h * 9 / 16); sx = (w - sw) / 2; }
        if (C[5] === 3) { sw = sh = Math.min(w, h); sx = (w - sw) / 2; sy = (h - sh) / 2; }
        var k = Math.min(w * C[2] / sw, h * C[2] / sh), dw = sw * k, dh = sh * k;
        og.translate(w / 2, h / 2); og.rotate(C[3] * Math.PI / 180);
        og.shadowColor = 'rgba(0,0,0,.55)'; og.shadowBlur = m * .05; og.shadowOffsetY = m * .015;
        if (C[5] === 1) {
          var b = dw * .05; og.fillStyle = '#fff'; og.fillRect(-dw / 2 - b, -dh / 2 - b, dw + 2 * b, dh + b * 4.4);
          og.shadowColor = 'transparent'; og.drawImage(src, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        } else {
          og.fillStyle = '#000'; og.beginPath();
          if (og.roundRect && C[4]) og.roundRect(-dw / 2, -dh / 2, dw, dh, m * C[4]); else og.rect(-dw / 2, -dh / 2, dw, dh);
          og.fill(); og.shadowColor = 'transparent'; og.clip(); og.drawImage(src, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        }
        og.restore();
      });
    });
  });

  /* ---- SPEED LINES --------------------------------------------------------
     They drift and breathe; they do not flicker. Re-drawing them at random
     every frame is how these are usually done, and it is a strobe. */
  ['White', 'Black', 'Gold', 'Cyan'].forEach(function (cn, ci) {
    [['Speed lines', 64, .5, 1], ['Focus lines', 30, .38, 2.2], ['Rush lines', 0, 0, 0]].forEach(function (K, ki) {
      fx('speed' + ci + '_' + ki, K[0] + ' · ' + cn.toLowerCase(), 'Motion',
         ki === 2 ? cn + ' streaks rushing sideways across the shot.' : cn + ' lines closing in on the middle of the shot from every side, the way a comic shows speed.',
         function (g, w, h, v, t) {
        t = t || 0;
        layer(g, w, h, clamp(v * 1.1, 0, 1), 'source-over', function (lg) {
          lg.fillStyle = col(cn);
          if (ki === 2) {
            particles(46, 700 + ci, t, function (i, a, b, c, tt) {
              var x = ((a + tt * (.8 + c * 1.05)) % 1.5 - .3) * w /* any faster and they flash */, L = w * (.1 + c * .28);
              lg.globalAlpha = .35 + c * .6; lg.fillRect(x, b * h, L, Math.max(1.5, h * (.003 + c * .006)));
            });
            return;
          }
          var cx = w / 2, cy = h / 2, R = Math.sqrt(w * w + h * h) / 2 * 1.08, n = K[1];
          lg.beginPath();
          for (var i = 0; i < n; i++) {
            var a = (i + rnd(i * 5 + ci) * .8) / n * TAU + t * .05;
            var inner = R * (K[2] + (.5 + .5 * Math.sin(t * 2.2 + i * 2.4)) * .28 + rnd(i * 3) * .12);
            var wd = TAU / n * (.1 + rnd(i + 9) * .22) * K[3];
            lg.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
            lg.lineTo(cx + Math.cos(a - wd) * R, cy + Math.sin(a - wd) * R);
            lg.lineTo(cx + Math.cos(a + wd) * R, cy + Math.sin(a + wd) * R);
            lg.closePath();
          }
          lg.fill();
        });
      });
    });
  });

  /* ---- LIGHT SWEEPS: a glint that crosses the shot ------------------------ */
  ['White', 'Gold', 'Cyan', 'Rose'].forEach(function (cn, ci) {
    [['Glint sweep', 22, 2.4, .13], ['Slow shine', -24, 5, .24]].forEach(function (K, ki) {
      fx('sweep' + ci + '_' + ki, K[0] + ' · ' + cn.toLowerCase(), 'Light',
         'A band of ' + cn.toLowerCase() + ' light slides across the shot every ' + (ki ? 'five seconds' : 'couple of seconds') + ', like light catching glass.',
         function (g, w, h, v, t) {
        layer(g, w, h, v * .85, 'screen', function (lg) {
          var q = (((t || 0) + .9) / K[2]) % 1, M = Math.max(w, h), x = (-1 + q * 2) * M * .85, bw = M * K[3], c = col(cn);
          lg.translate(w / 2, h / 2); lg.rotate(K[1] * Math.PI / 180);
          var G = lg.createLinearGradient(x - bw, 0, x + bw, 0);
          G.addColorStop(0, rgba(c, 0)); G.addColorStop(.5, rgba(c, .8)); G.addColorStop(1, rgba(c, 0));
          lg.fillStyle = G; lg.fillRect(x - bw, -M * 2, bw * 2, M * 4);
        });
      });
    });
  });

  /* ---- BOUNCING BARS ------------------------------------------------------
     They move on a rhythm of their own. They do NOT follow the sound — an
     effect cannot hear the clip — and the description says so. */
  ['Cyan', 'Rose', 'Lime', 'White', 'Gold', 'Violet'].forEach(function (cn, ci) {
    [['along the bottom', 0], ['across the middle', 1]].forEach(function (K) {
      fx('eq' + ci + '_' + K[1], 'Bouncing bars · ' + cn.toLowerCase() + (K[1] ? ' · centre' : ''), 'Motion',
         cn + ' bars bouncing ' + K[0] + ' like a music visualiser. They keep their own rhythm; they do not follow the sound.',
         function (g, w, h, v, t) {
        layer(g, w, h, clamp(v * 1.15, 0, 1) * .9, 'source-over', function (lg) {
          var n = 28, bw = w / n; lg.fillStyle = col(cn);
          for (var i = 0; i < n; i++) {
            var a = .12 + .88 * Math.abs(Math.sin((t || 0) * (2 + rnd(i) * 3) + i * 1.7)) * (.35 + .65 * rnd(i * 9 + ci));
            var bh = h * .3 * a;
            lg.fillRect(i * bw + bw * .16, K[1] ? h / 2 - bh / 2 : h - bh, bw * .68, bh);
          }
        });
      });
    });
  });

  /* =========================================================================
     TRANSITIONS
     =========================================================================
     p is how much of the clip is on screen: 0 to 1 arriving, 1 to 0 leaving.
     dir is 'in' or 'out' and only says which way round to play it. */

  var EASE = [
    ['smooth', function (p) { return p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }, 'eases in and out'],
    ['snap', function (p) { return 1 - Math.pow(1 - p, 4); }, 'starts fast and lands softly'],
    ['bounce', function (p) { var n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + .75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + .9375; return n * (p -= 2.625 / d) * p + .984375; }, 'bounces as it lands'],
    ['elastic', function (p) { return p === 0 ? 0 : p === 1 ? 1 : Math.pow(2, -10 * p) * Math.sin((p * 10 - .75) * TAU / 3) + 1; }, 'overshoots and springs back'],
    ['overshoot', function (p) { var c = 2.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); }, 'goes a little too far and settles']
  ];
  var sm = EASE[0][1];
  function sign(dir) { return dir === 'out' ? 1 : -1; }

  /* the mask: what is left of the frame is what the mask draws */
  function mask(g, w, h, make) {
    var m = sc(7, w, h), mg = m.getContext('2d');
    mg.save(); make(mg); mg.restore();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
    g.drawImage(m, 0, 0); g.restore();
  }

  /* ---- slides ---- */
  DIR8.forEach(function (D, di) {
    EASE.forEach(function (E, ei) {
      [['', 0], [' & fade', 1]].forEach(function (F) {
        tr('slide' + di + '_' + ei + '_' + F[1], 'Slide ' + D[0] + ' · ' + E[0] + F[0], 'Motion',
           'Travels ' + D[0] + ' and ' + E[2] + (F[1] ? ', fading as it goes.' : '.'),
           function (p, d) { var k = (1 - E[1](p)) * 1.25 * sign(d); return { a: F[1] ? Math.min(1, p * 1.6) : 1, tx: D[1] * k, ty: D[2] * k }; });
      });
    });
  });
  /* ---- zoom slides ---- */
  DIR8.forEach(function (D, di) {
    [['shrinking', .35], ['growing', 1.9]].forEach(function (Z, zi) {
      tr('zslide' + di + '_' + zi, 'Zoom slide ' + D[0] + ' · ' + Z[0], 'Motion', 'Slides ' + D[0] + ' while ' + Z[0] + '.',
         function (p, d) { var e = sm(p), k = (1 - e) * 1.1 * sign(d), s = Z[1] + (1 - Z[1]) * e; return { a: Math.min(1, p * 2), tx: D[1] * k, ty: D[2] * k, sx: s, sy: s }; });
    });
  });
  /* ---- zooms ---- */
  [['in', .12], ['out', 2.6]].forEach(function (Z, zi) {
    EASE.slice(0, 4).forEach(function (E, ei) {
      [['', 0, 0], [' & blur', 14, 0], [' & quarter turn', 0, 90], [' & half turn', 0, 180], [' & tilt', 0, 24]].forEach(function (X, xi) {
        tr('zoom' + zi + '_' + ei + '_' + xi, 'Zoom ' + Z[0] + ' · ' + E[0] + X[0], 'Motion',
           (zi ? 'Arrives large and settles back' : 'Grows from a point') + '; ' + E[2] + (X[0] ? ', with' + X[0].replace(' &', '') + '.' : '.'),
           function (p, d) { var e = E[1](p), s = Z[1] + (1 - Z[1]) * e; return { a: Math.min(1, p * 2), sx: s, sy: s, blur: (1 - p) * X[1], rot: (1 - e) * X[2] * sign(d) }; });
      });
    });
  });
  /* ---- spins ---- */
  [90, 180, 360, 720].forEach(function (deg) {
    [['clockwise', 1], ['anticlockwise', -1]].forEach(function (C) {
      [['shrinking', .2], ['growing', 2.2], ['in place', 1]].forEach(function (S, si) {
        tr('spin' + deg + '_' + (C[1] > 0 ? 'c' : 'a') + '_' + si, 'Spin ' + deg + '° ' + C[0] + ' · ' + S[0], 'Motion',
           'Turns ' + deg + '° ' + C[0] + (si === 2 ? '.' : ' while ' + S[0] + '.'),
           function (p) { var e = sm(p), s = S[1] + (1 - S[1]) * e; return { a: Math.min(1, p * 1.7), rot: (1 - e) * deg * C[1], sx: s, sy: s }; });
      });
    });
  });
  /* ---- flips and folds ---- */
  [['sideways', 1, 0], ['over', 0, 1]].forEach(function (A, ai) {
    EASE.slice(0, 4).forEach(function (E, ei) {
      [['', 0], [' & fade', 1]].forEach(function (F) {
        tr('flip' + ai + '_' + ei + '_' + F[1], 'Flip ' + A[0] + ' · ' + E[0] + F[0], 'Motion', 'Turns ' + A[0] + ' edge-on and back; ' + E[2] + '.',
           function (p) { var e = Math.max(.02, E[1](p)); return { a: F[1] ? p : 1, sx: A[1] ? e : 1, sy: A[2] ? e : 1 }; });
      });
    });
  });
  [['left', -1, 0], ['right', 1, 0]].forEach(function (S, si) {
    [['Door', .7, .5], ['Swing door', 1.1, .7], ['Hinge', .45, .3], ['Page', .9, .9]].forEach(function (K, ki) {
      tr('door' + si + '_' + ki, K[0] + ' · ' + S[0], 'Motion', 'Swings ' + (si ? 'from the right' : 'from the left') + ' like a ' + K[0].toLowerCase() + ' on its hinge.',
         function (p, d) { var e = sm(p), k = (1 - e) * sign(d) * S[1] * -1; return { a: Math.min(1, p * 1.6), skx: k * K[1], tx: k * K[2], sx: .5 + e * .5 }; });
    });
  });
  /* ---- skew swipes ---- */
  DIR8.slice(0, 8).forEach(function (D, di) {
    [['gentle', .25], ['hard', .6]].forEach(function (S, si) {
      tr('swipe' + di + '_' + si, 'Skew swipe ' + D[0] + ' · ' + S[0], 'Motion', 'Sweeps ' + D[0] + ' leaning into the move, ' + S[0] + '.',
         function (p, d) { var e = sm(p), k = (1 - e) * 1.2 * sign(d); return { a: 1, tx: D[1] * k, ty: D[2] * k, skx: (1 - e) * S[1] * (D[1] || .6) * sign(d) }; });
    });
  });
  /* ---- blur moves ---- */
  [['Soft', 10], ['Heavy', 30]].forEach(function (B, bi) {
    [['fade', 0, 0, 1], ['zoom in', 0, 0, .6], ['zoom out', 0, 0, 1.5], ['from the left', -1, 0, 1], ['from the right', 1, 0, 1], ['from above', 0, -1, 1], ['from below', 0, 1, 1]].forEach(function (M, mi) {
      tr('blur' + bi + '_' + mi, B[0] + ' blur · ' + M[0], 'Smooth', 'Comes into focus as it arrives — ' + M[0] + '.',
         function (p, d) { var e = sm(p), s = M[3] + (1 - M[3]) * e, k = (1 - e) * .5 * (d === 'out' ? -1 : 1); return { a: Math.min(1, p * 1.8), blur: (1 - p) * B[1], sx: s, sy: s, tx: M[1] * k, ty: M[2] * k }; });
    });
  });
  /* ---- filter transitions ---- */
  [['Flash in', function (p) { return { a: Math.min(1, p * 2.4), bright: 1 + Math.pow(1 - p, 2) * 4 }; }, 'Arrives out of a burst of white.', 'Light'],
   ['Soft flash', function (p) { return { a: Math.min(1, p * 2), bright: 1 + Math.pow(1 - p, 2) * 1.6 }; }, 'Arrives out of a gentle brightening.', 'Light'],
   ['Up from black', function (p) { return { a: 1, bright: Math.max(.02, p) }; }, 'Comes up from black.', 'Smooth'],
   ['Saturate in', function (p) { return { a: Math.min(1, p * 2.5), sat: Math.max(.01, p) }; }, 'Arrives grey and fills with colour.', 'Smooth'],
   ['Colour burst', function (p) { return { a: Math.min(1, p * 2), sat: 1 + (1 - p) * 3 }; }, 'Arrives over-coloured and calms down.', 'Light'],
   ['Hue wheel', function (p) { return { a: Math.min(1, p * 2), hue: (1 - p) * 360 }; }, 'Runs once round the colour wheel as it arrives.', 'Light'],
   ['Hue swing', function (p) { return { a: Math.min(1, p * 2), hue: (1 - p) * 120 }; }, 'Arrives a third of the wheel out and swings true.', 'Light'],
   ['Burn in', function (p) { return { a: Math.min(1, p * 1.6), bright: 1 + (1 - p) * 2.2, sat: 1 + (1 - p) * 1.5, hue: (1 - p) * -24 }; }, 'Arrives hot and over-exposed, then cools.', 'Light'],
   ['Fade', function (p) { return { a: p }; }, 'A plain cross-fade, evenly timed.', 'Smooth'],
   ['Fade · slow start', function (p) { return { a: p * p }; }, 'A fade that holds back, then comes up.', 'Smooth'],
   ['Fade · fast start', function (p) { return { a: Math.sqrt(p) }; }, 'A fade that comes up quickly and settles.', 'Smooth'],
   ['Dream fade', function (p) { return { a: p, blur: (1 - p) * 8, bright: 1 + (1 - p) * .5 }; }, 'Fades in soft and a little bright, like waking.', 'Smooth']
  ].forEach(function (T, ti) { tr('filt' + ti, T[0], T[3], T[2], T[1]); });
  /* ---- shakes ---- */
  [['Side shake', 1, 0, 0], ['Up-down shake', 0, 1, 0], ['Shake', 1, 1, 0], ['Rattle', .4, .4, 1]].forEach(function (S, si) {
    [['light', .05], ['firm', .11], ['violent', .2]].forEach(function (I, ii) {
      tr('shake' + si + '_' + ii, S[0] + ' in · ' + I[0], 'Glitch', 'Arrives shaking and steadies — ' + I[0] + '.',
         function (p) { var k = (1 - p) * I[1]; return { a: Math.min(1, p * 3), tx: Math.sin(p * 71) * k * S[1], ty: Math.cos(p * 59) * k * S[2], rot: Math.sin(p * 47) * k * 60 * S[3] }; });
    });
  });

  /* ---- straight wipes at every angle ---- */
  function wipeMask(mg, w, h, deg, p, soft) {
    var a = deg * Math.PI / 180, L = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, M = Math.max(w, h);
    mg.translate(w / 2, h / 2); mg.rotate(a);
    var band = soft * L * 2, edge = -L - band + p * (2 * L + band * 2);
    if (soft) { var G = mg.createLinearGradient(edge - band, 0, edge + band, 0); G.addColorStop(0, '#000'); G.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = G; }
    else mg.fillStyle = '#000';
    mg.fillRect(-L - M, -M * 2, (edge + band) + L + M, M * 4);
  }
  for (var wa = 0; wa < 24; wa++) (function (deg) {
    [['hard', 0], ['soft', .12], ['feathered', .34]].forEach(function (S, si) {
      tr('wipe' + deg + '_' + si, 'Wipe ' + deg + '° · ' + S[0], 'Smooth', 'A ' + S[0] + ' edge crosses the frame at ' + deg + '°.',
         null, function (g, w, h, p, d) { mask(g, w, h, function (mg) { wipeMask(mg, w, h, d === 'out' ? deg + 180 : deg, sm(p), S[1]); }); });
    });
  })(wa * 15);

  /* ---- iris in sixteen shapes ---- */
  SHAPES.forEach(function (S, si) {
    [['opens', 0], ['closes in', 1], ['spins open', 2]].forEach(function (M) {
      [['hard', 0], ['soft', 1]].forEach(function (E) {
        tr('iris' + si + '_' + M[1] + '_' + E[1], S[0] + ' iris · ' + M[0] + (E[1] ? ' · soft' : ''), 'Shape',
           'A ' + S[0].toLowerCase() + ' that ' + (M[1] === 1 ? 'closes in from the edges' : M[1] === 2 ? 'opens out while turning' : 'opens out from the centre') + (E[1] ? ', with a soft edge.' : '.'),
           null, function (g, w, h, p) {
             var R = Math.sqrt(w * w + h * h) / 2 * S[1], e = sm(p);
             mask(g, w, h, function (mg) {
               if (E[1]) mg.filter = 'blur(' + (Math.min(w, h) * .025).toFixed(1) + 'px)';
               mg.fillStyle = '#000';
               if (M[1] === 1) { mg.fillRect(-w, -h, w * 3, h * 3); mg.globalCompositeOperation = 'destination-out'; S[2](mg, w / 2, h / 2, R * (1 - e) + .01); mg.fill(); }
               else { mg.translate(w / 2, h / 2); if (M[1] === 2) mg.rotate((1 - e) * Math.PI); S[2](mg, 0, 0, R * e + .01); mg.fill(); }
             });
           });
      });
    });
  });
  /* ---- circles from a corner or an edge ---- */
  [['top left', 0, 0], ['top right', 1, 0], ['bottom left', 0, 1], ['bottom right', 1, 1], ['left', 0, .5], ['right', 1, .5], ['top', .5, 0], ['bottom', .5, 1]].forEach(function (P, pi) {
    [['hard', 0], ['soft', 1]].forEach(function (E) {
      tr('corner' + pi + '_' + E[1], 'Circle from the ' + P[0] + (E[1] ? ' · soft' : ''), 'Shape', 'A circle grows from the ' + P[0] + ' until it fills the frame.',
         null, function (g, w, h, p) {
           mask(g, w, h, function (mg) {
             if (E[1]) mg.filter = 'blur(' + (Math.min(w, h) * .03).toFixed(1) + 'px)';
             mg.fillStyle = '#000'; mg.beginPath(); mg.arc(P[1] * w, P[2] * h, Math.sqrt(w * w + h * h) * 1.05 * sm(p) + .01, 0, TAU); mg.fill();
           });
         });
    });
  });
  /* ---- blinds ---- */
  [2, 3, 4, 6, 8, 12, 16, 24, 32].forEach(function (n) {
    [['level', 0], ['upright', 1], ['slanted', 2]].forEach(function (O) {
      [['together', 0], ['one after another', 1]].forEach(function (S) {
        tr('blind' + n + '_' + O[1] + '_' + S[1], n + ' blinds · ' + O[0] + (S[1] ? ' · staggered' : ''), 'Shape',
           n + ' ' + O[0] + ' slats open ' + S[0] + '.',
           null, function (g, w, h, p) {
             mask(g, w, h, function (mg) {
               mg.fillStyle = '#000';
               var M = Math.max(w, h) * 1.5, span = O[1] === 1 ? w : h;
               if (O[1] === 2) { mg.translate(w / 2, h / 2); mg.rotate(Math.PI / 4); mg.translate(-M, -M); span = M * 2; }
               for (var i = 0; i < n; i++) {
                 var q = S[1] ? clamp((p - i / n * .6) / .4, 0, 1) : p, th = span / n;
                 if (O[1] === 1) mg.fillRect(i * th, 0, th * sm(q) + .5, h);
                 else mg.fillRect(O[1] === 2 ? 0 : 0, i * th, O[1] === 2 ? M * 2 : w, th * sm(q) + .5);
               }
             });
           });
      });
    });
  });
  /* ---- grids ---- */
  var ORDER = [
    ['diagonally', function (x, y, c, r) { return (x + y) / (c + r - 2); }],
    ['at random', function (x, y, c, r) { return rnd(x * 7 + y * 13 + c); }],
    ['from the centre', function (x, y, c, r) { var dx = (x - (c - 1) / 2) / c, dy = (y - (r - 1) / 2) / r; return Math.min(1, Math.sqrt(dx * dx + dy * dy) * 1.5); }],
    ['left to right', function (x, y, c) { return x / (c - 1 || 1); }],
    ['top to bottom', function (x, y, c, r) { return y / (r - 1 || 1); }],
    ['in a snake', function (x, y, c, r) { return (y * c + (y % 2 ? c - 1 - x : x)) / (c * r - 1); }]
  ];
  [[3, 2], [4, 3], [6, 4], [8, 6], [12, 8], [16, 9]].forEach(function (G) {
    ORDER.forEach(function (O, oi) {
      tr('grid' + G[0] + 'x' + G[1] + '_' + oi, G[0] + '×' + G[1] + ' grid · ' + O[0], 'Shape', 'A ' + G[0] + ' by ' + G[1] + ' grid of squares fills in ' + O[0] + '.',
         null, function (g, w, h, p) {
           mask(g, w, h, function (mg) {
             mg.fillStyle = '#000'; var cw = w / G[0], ch = h / G[1];
             for (var y = 0; y < G[1]; y++) for (var x = 0; x < G[0]; x++) {
               var q = clamp((p - O[1](x, y, G[0], G[1]) * .65) / .35, 0, 1); if (q <= 0) continue;
               mg.fillRect(x * cw + cw * (1 - q) / 2, y * ch + ch * (1 - q) / 2, cw * q + .5, ch * q + .5);
             }
           });
         });
    });
  });
  /* ---- clock wipes ---- */
  [['12', -90], ['3', 0], ['6', 90], ['9', 180]].forEach(function (S) {
    [['clockwise', 1], ['anticlockwise', -1]].forEach(function (C) {
      [1, 2, 3, 4].forEach(function (arms) {
        [['hard', 0], ['soft', 1]].forEach(function (E) {
          tr('clock' + S[0] + '_' + (C[1] > 0 ? 'c' : 'a') + '_' + arms + '_' + E[1], (arms > 1 ? arms + '-arm clock' : 'Clock') + ' from ' + S[0] + ' · ' + C[0] + (E[1] ? ' · soft' : ''), 'Shape',
             (arms > 1 ? arms + ' hands sweep' : 'A hand sweeps') + ' ' + C[0] + ' from ' + S[0] + " o'clock, uncovering the shot.",
             null, function (g, w, h, p) {
               mask(g, w, h, function (mg) {
                 if (E[1]) mg.filter = 'blur(' + (Math.min(w, h) * .03).toFixed(1) + 'px)';
                 mg.fillStyle = '#000'; var R = Math.sqrt(w * w + h * h), a0 = S[1] * Math.PI / 180, sweep = TAU / arms * sm(p);
                 for (var i = 0; i < arms; i++) {
                   var st = a0 + i * TAU / arms; mg.beginPath(); mg.moveTo(w / 2, h / 2);
                   if (C[1] > 0) mg.arc(w / 2, h / 2, R, st, st + sweep); else mg.arc(w / 2, h / 2, R, st - sweep, st);
                   mg.closePath(); mg.fill();
                 }
               });
             });
        });
      });
    });
  });
  /* ---- doors and curtains ---- */
  [['Barn doors', 0], ['Lift gate', 90], ['Diagonal doors', 45], ['Diagonal doors · other way', 135]].forEach(function (B, bi) {
    [['open', 0], ['close', 1]].forEach(function (M) {
      [['hard', 0], ['soft', .1]].forEach(function (E, ei) {
        tr('barn' + bi + '_' + M[1] + '_' + ei, B[0] + ' · ' + M[0] + (ei ? ' · soft' : ''), 'Shape', 'Two halves ' + (M[1] ? 'close in over' : 'part to show') + ' the shot.',
           null, function (g, w, h, p) {
             mask(g, w, h, function (mg) {
               var a = B[1] * Math.PI / 180, L = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, M2 = Math.max(w, h) * 2, e = sm(p);
               mg.translate(w / 2, h / 2); mg.rotate(a); mg.fillStyle = '#000';
               if (E[1]) mg.filter = 'blur(' + (Math.min(w, h) * .03).toFixed(1) + 'px)';
               if (M[1]) { mg.fillRect(-L - 9, -M2, L * e + 9, M2 * 2); mg.fillRect(L - L * e, -M2, L * e + 9, M2 * 2); }
               else mg.fillRect(-L * e, -M2, L * e * 2, M2 * 2);
             });
           });
      });
    });
  });
  /* ---- interleaved bars ---- */
  [4, 8, 12, 16, 24].forEach(function (n) {
    [['level', 0], ['upright', 1]].forEach(function (O) {
      tr('comb' + n + '_' + O[1], 'Comb · ' + n + ' ' + O[0], 'Shape', n + ' ' + O[0] + ' bars slide in from alternate sides and mesh.',
         null, function (g, w, h, p) {
           mask(g, w, h, function (mg) {
             mg.fillStyle = '#000'; var e = sm(p);
             for (var i = 0; i < n; i++) {
               if (O[1]) { var bw = w / n; mg.fillRect(i * bw, i % 2 ? h * (1 - e) : 0, bw + .5, h * e); }
               else { var bh = h / n; mg.fillRect(i % 2 ? w * (1 - e) : 0, i * bh, w * e, bh + .5); }
             }
           });
         });
    });
  });
  /* ---- dissolves ---- */
  [[24, 14, 'coarse'], [48, 27, 'medium'], [80, 45, 'fine'], [16, 9, 'chunky']].forEach(function (D, di) {
    tr('diss' + di, 'Dissolve · ' + D[2], 'Smooth', 'Breaks up into ' + D[2] + ' squares that fill in at random.',
       null, function (g, w, h, p) {
         mask(g, w, h, function (mg) {
           mg.fillStyle = '#000'; var cw = w / D[0], ch = h / D[1];
           for (var y = 0; y < D[1]; y++) for (var x = 0; x < D[0]; x++) if (rnd(x * 17 + y * 31 + di) < p) mg.fillRect(x * cw, y * ch, cw + .6, ch + .6);
         });
       });
  });
  [[12, 'big'], [20, 'medium'], [32, 'small'], [48, 'tiny']].forEach(function (D, di) {
    [['dots', 0], ['squares', 1], ['diamonds', 2]].forEach(function (K) {
      tr('half' + di + '_' + K[1], 'Halftone · ' + D[1] + ' ' + K[0], 'Shape', D[1].charAt(0).toUpperCase() + D[1].slice(1) + ' ' + K[0] + ' swell until they join up.',
         null, function (g, w, h, p) {
           mask(g, w, h, function (mg) {
             mg.fillStyle = '#000'; var c = w / D[0], rows = Math.ceil(h / c) + 1, r = c * .78 * sm(p) + .01;
             mg.beginPath();
             for (var y = 0; y < rows; y++) for (var x = 0; x <= D[0]; x++) {
               var cx = x * c + (y % 2 ? c / 2 : 0), cy = y * c;
               if (K[1] === 0) { mg.moveTo(cx + r, cy); mg.arc(cx, cy, r, 0, TAU); }
               else if (K[1] === 1) mg.rect(cx - r * .9, cy - r * .9, r * 1.8, r * 1.8);
               else { mg.moveTo(cx, cy - r * 1.3); mg.lineTo(cx + r * 1.3, cy); mg.lineTo(cx, cy + r * 1.3); mg.lineTo(cx - r * 1.3, cy); mg.closePath(); }
             }
             mg.fill();
           });
         });
    });
  });
  /* ---- shaped edges ---- */
  [['Wave', function (u) { return Math.sin(u * TAU); }], ['Zigzag', function (u) { return Math.abs((u % 1) * 4 - 2) - 1; }],
   ['Scallop', function (u) { return Math.abs(Math.sin(u * Math.PI)) * 2 - 1; }], ['Steps', function (u) { return (Math.floor(u * 2) % 2) * 2 - 1; }]].forEach(function (E, ei) {
    [['right', 0], ['down', 90], ['left', 180], ['up', 270]].forEach(function (D) {
      [['small', 9, .03], ['large', 4, .07]].forEach(function (S, si) {
        tr('edge' + ei + '_' + D[1] + '_' + si, E[0] + ' edge · ' + D[0] + ' · ' + S[0], 'Shape', 'A ' + S[0] + ' ' + E[0].toLowerCase() + ' edge travels ' + D[0] + '.',
           null, function (g, w, h, p, d) {
             mask(g, w, h, function (mg) {
               var a = (d === 'out' ? D[1] + 180 : D[1]) * Math.PI / 180, L = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, M = Math.max(w, h), amp = M * S[2];
               mg.translate(w / 2, h / 2); mg.rotate(a); mg.fillStyle = '#000';
               var edge = -L - amp + sm(p) * (2 * L + amp * 2);
               mg.beginPath(); mg.moveTo(-L - M, -M);
               for (var i = 0; i <= 120; i++) { var y = -M + i * (2 * M) / 120; mg.lineTo(edge + E[1]((y + M) / (2 * M) * S[1] * 2) * amp, y); }
               mg.lineTo(-L - M, M); mg.closePath(); mg.fill();
             });
           });
      });
    });
  });
  /* ---- rings ---- */
  [2, 3, 5, 8].forEach(function (n) {
    [['outward', 0], ['inward', 1]].forEach(function (M) {
      tr('rings' + n + '_' + M[1], n + ' rings · ' + M[0], 'Shape', n + ' rings widen ' + M[0] + ' until they meet.',
         null, function (g, w, h, p) {
           mask(g, w, h, function (mg) {
             var R = Math.sqrt(w * w + h * h) / 2, th = R / n, e = sm(p); mg.fillStyle = '#000'; mg.beginPath();
             for (var i = 0; i < n; i++) {
               var r0 = i * th, r1 = r0 + th * e;
               if (M[1]) { r1 = (i + 1) * th; r0 = r1 - th * e; }
               mg.moveTo(w / 2 + r1, h / 2); mg.arc(w / 2, h / 2, r1 + .5, 0, TAU, false); mg.moveTo(w / 2 + r0, h / 2); mg.arc(w / 2, h / 2, Math.max(0, r0), 0, TAU, true);
             }
             mg.fill('evenodd');
           });
         });
    });
  });
  /* ---- one-offs ---- */
  [['TV on', 'A line of light opens out into the picture, like a set warming up.', function (mg, w, h, e) { var ww = w * clamp(e * 2.2, 0, 1), hh = Math.max(h * .006, h * clamp((e - .4) / .6, 0, 1)); mg.fillRect(w / 2 - ww / 2, h / 2 - hh / 2, ww, hh); }],
   ['Letterbox open', 'Two bars part from a slit across the middle.', function (mg, w, h, e) { mg.fillRect(0, h / 2 - h * e / 2, w, h * e); }],
   ['Pillarbox open', 'Two bars part from a slit down the middle.', function (mg, w, h, e) { mg.fillRect(w / 2 - w * e / 2, 0, w * e, h); }],
   ['Box out', 'A rectangle the shape of the frame grows from the centre.', function (mg, w, h, e) { mg.fillRect(w / 2 - w * e / 2, h / 2 - h * e / 2, w * e, h * e); }],
   ['Box in', 'The frame fills in from its edges to its centre.', function (mg, w, h, e) { mg.fillRect(0, 0, w, h); mg.globalCompositeOperation = 'destination-out'; var k = 1 - e; mg.fillRect(w / 2 - w * k / 2, h / 2 - h * k / 2, w * k, h * k); }],
   ['Corners in', 'Four triangles close in from the corners.', function (mg, w, h, e) { var k = e * 1.02; mg.beginPath(); [[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].forEach(function (c) { mg.moveTo(c[0], c[1]); mg.lineTo(c[0] + c[2] * w * k, c[1]); mg.lineTo(c[0], c[1] + c[3] * h * k); mg.closePath(); }); mg.fill(); }],
   ['Cross open', 'A plus sign widens from the centre.', function (mg, w, h, e) { mg.fillRect(w / 2 - w * e / 2, 0, w * e, h); mg.fillRect(0, h / 2 - h * e / 2, w, h * e); }],
   ['X open', 'A saltire widens from the centre.', function (mg, w, h, e) { var M = Math.max(w, h) * 2, t = Math.min(w, h) * .75 * e; mg.translate(w / 2, h / 2); mg.rotate(Math.PI / 4); mg.fillRect(-t, -M, t * 2, M * 2); mg.fillRect(-M, -t, M * 2, t * 2); }]
  ].forEach(function (O, oi) {
    tr('one' + oi, O[0], 'Shape', O[1], null, function (g, w, h, p) { mask(g, w, h, function (mg) { mg.fillStyle = '#000'; O[2](mg, w, h, sm(p)); }); });
  });

  /* ---- neon-edged wipes ---- */
  for (var na = 0; na < 8; na++) (function (deg) {
    ['Cyan', 'Magenta', 'Lime', 'Amber'].forEach(function (cn, ci) {
      tr('neon' + deg + '_' + ci, cn + ' edge wipe · ' + deg + '°', 'Light', 'A wipe at ' + deg + '° with a glowing ' + cn.toLowerCase() + ' line riding its edge.',
         null, function (g, w, h, p, d) {
           var dd = d === 'out' ? deg + 180 : deg, e = sm(p);
           mask(g, w, h, function (mg) { wipeMask(mg, w, h, dd, e, 0); });
           var a = dd * Math.PI / 180, L = (Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a))) / 2, M = Math.max(w, h), x = -L + e * 2 * L, t = Math.min(w, h) * .035;
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.translate(w / 2, h / 2); g.rotate(a);
           var G = g.createLinearGradient(x - t * 3, 0, x, 0); G.addColorStop(0, rgba(col(cn), 0)); G.addColorStop(.75, rgba(col(cn), .85)); G.addColorStop(1, '#fff');
           g.globalAlpha = clamp(Math.sin(p * Math.PI) * 3, 0, 1); g.fillStyle = G; g.fillRect(x - t * 3, -M * 2, t * 3, M * 4); g.restore();
         });
    });
  })(na * 45);
  /* ---- glitch cuts ---- */
  [4, 8, 16, 32].forEach(function (n) {
    [['rows', 0], ['columns', 1]].forEach(function (A) {
      [['', 0], [' & colour split', 1]].forEach(function (X) {
        tr('gl' + n + '_' + A[1] + '_' + X[1], 'Glitch cut · ' + n + ' ' + A[0] + X[0], 'Glitch', n + ' ' + A[0] + ' thrown out of line and pulled back as it arrives' + (X[1] ? ', the colours splitting.' : '.'),
           function (p) { return { a: p > .06 ? 1 : p * 16 }; },
           function (g, w, h, p) {
             var src = copyOf(0, g, w, h), k = (1 - p), amp = (A[1] ? h : w) * .3 * k;
             g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
             for (var i = 0; i < n; i++) {
               var d = (rnd(i * 13 + Math.floor(p * 9) * 7 + n) - .5) * 2 * amp;
               if (A[1]) g.drawImage(src, i * w / n, 0, w / n + 1, h, i * w / n, d, w / n + 1, h); else g.drawImage(src, 0, i * h / n, w, h / n + 1, d, i * h / n, w, h / n + 1);
             }
             if (X[1]) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5 * k; g.drawImage(src, w * .03 * k, 0); g.drawImage(src, -w * .03 * k, 0); }
             g.restore();
           });
      });
    });
  });
  /* ---- channel splits ---- */
  DIR8.forEach(function (D, di) {
    [['tight', .04], ['wide', .12]].forEach(function (S, si) {
      tr('rgb' + di + '_' + si, 'Channel split ' + D[0] + ' · ' + S[0], 'Glitch', 'Red and blue arrive from either side along the ' + D[0] + ' line and lock together.',
         function (p) { return { a: Math.min(1, p * 2.5) }; },
         function (g, w, h, p) {
           var src = copyOf(0, g, w, h), d = Math.min(w, h) * S[1] * (1 - sm(p)) * 4, out = sc(1, w, h), og = out.getContext('2d');
           [['#FF0000', 1], ['#00FF00', 0], ['#0000FF', -1]].forEach(function (c, i) {
             var cc = sc(3, w, h), cg = cc.getContext('2d'); cg.drawImage(src, D[1] * d * c[1], D[2] * d * c[1]);
             cg.globalCompositeOperation = 'multiply'; cg.fillStyle = c[0]; cg.fillRect(0, 0, w, h);
             cg.globalCompositeOperation = 'destination-in'; cg.drawImage(src, D[1] * d * c[1], D[2] * d * c[1]);
             og.globalCompositeOperation = i ? 'lighter' : 'source-over'; og.drawImage(cc, 0, 0);
           });
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(out, 0, 0); g.restore();
         });
    });
  });
  /* ---- whips ---- */
  DIR8.forEach(function (D, di) {
    [['light', .08], ['hard', .2], ['extreme', .4]].forEach(function (S, si) {
      tr('whip' + di + '_' + si, 'Whip ' + D[0] + ' · ' + S[0], 'Motion', 'Whips in from the ' + D[0] + ' line smeared with speed, ' + S[0] + '.',
         function (p, d) { var k = (1 - sm(p)) * .7 * sign(d); return { a: Math.min(1, p * 2.2), tx: D[1] * k, ty: D[2] * k }; },
         function (g, w, h, p) {
           var k = Math.sin(p * Math.PI) * S[1], src = copyOf(0, g, w, h), dx = D[1] * w * k, dy = D[2] * h * k;
           if (Math.abs(dx) + Math.abs(dy) < 1) return;
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); smear(g, src, w, h, dx, dy, 8); g.restore();
         });
    });
  });
  /* ---- light leaks ---- */
  ['Amber', 'Crimson', 'Magenta', 'Blue', 'Teal', 'Gold', 'White', 'Orange'].forEach(function (cn, ci) {
    [['left', 0, .5], ['right', 1, .5], ['top', .5, 0], ['bottom', .5, 1], ['top left', 0, 0], ['bottom right', 1, 1]].forEach(function (P, pi) {
      tr('tleak' + ci + '_' + pi, cn + ' leak · ' + P[0], 'Light', 'A bloom of ' + cn.toLowerCase() + ' light crosses from the ' + P[0] + ' and carries the cut.',
         function (p) { return { a: Math.min(1, p * 1.4) }; },
         function (g, w, h, p) {
           var hex = col(cn), k = Math.sin(p * Math.PI), cx = (P[1] + (.5 - P[1]) * 2 * p) * w, cy = (P[2] + (.5 - P[2]) * 2 * p) * h;
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = clamp(k * 1.2, 0, 1);
           var G = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * .9); G.addColorStop(0, rgba(hex, .95)); G.addColorStop(.4, rgba(hex, .4)); G.addColorStop(1, rgba(hex, 0));
           g.fillStyle = G; g.fillRect(0, 0, w, h); g.restore();
         });
    });
  });
  /* ---- dips to a colour ---- */
  ['White', 'Black', 'Rose', 'Amber', 'Cyan', 'Violet', 'Lime', 'Crimson', 'Navy', 'Cream'].forEach(function (cn, ci) {
    [['', 1], [' · slow', 2]].forEach(function (S, si) {
      tr('dip' + ci + '_' + si, 'Dip to ' + cn.toLowerCase() + S[0], 'Smooth', 'Comes up out of solid ' + cn.toLowerCase() + (si ? ', taking its time.' : '.'),
         function (p) { return { a: Math.min(1, p * 3) }; },
         function (g, w, h, p) {
           var a = Math.pow(1 - p, S[1] === 2 ? .6 : 1.4);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = clamp(a, 0, 1); g.fillStyle = col(cn); g.fillRect(0, 0, w, h); g.restore();
         });
    });
  });
  /* ---- pixel resolves ---- */
  [['Pixel resolve', 6], ['Pixel resolve · chunky', 3], ['Pixel resolve · fine', 14], ['Mosaic resolve', 9]].forEach(function (P, pi) {
    [['', 0], [' & slide', 1]].forEach(function (X) {
      tr('pix' + pi + '_' + X[1], P[0] + X[0], 'Glitch', 'Arrives as a handful of big blocks that sharpen into the picture.',
         function (p, d) { return { a: Math.min(1, p * 2), tx: X[1] ? (1 - sm(p)) * .4 * sign(d) : 0 }; },
         function (g, w, h, p) {
           var n = Math.round(P[1] + (Math.min(w, 400) - P[1]) * Math.pow(p, 3));
           if (n >= Math.min(w, 400)) return;
           var sw = Math.max(1, n), sh = Math.max(1, Math.round(n * h / w)), s = sc(3, sw, sh), sg = s.getContext('2d');
           sg.drawImage(g.canvas, 0, 0, sw, sh);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.clearRect(0, 0, w, h); g.drawImage(s, 0, 0, sw, sh, 0, 0, w, h); g.imageSmoothingEnabled = true; g.restore();
         });
    });
  });
  /* ---- tiles that turn up one by one ---- */
  [[3, 2], [4, 3], [6, 4], [8, 5]].forEach(function (G) {
    [['shrink', 0], ['spin', 1], ['drop', 2], ['flip', 3]].forEach(function (K) {
      tr('tiles' + G[0] + 'x' + G[1] + '_' + K[1], G[0] + '×' + G[1] + ' tiles · ' + K[0], 'Shape', 'The shot arrives as ' + (G[0] * G[1]) + ' tiles that each ' + K[0] + ' into place.',
         null, function (g, w, h, p) {
           var src = copyOf(0, g, w, h), cw = w / G[0], ch = h / G[1];
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
           for (var y = 0; y < G[1]; y++) for (var x = 0; x < G[0]; x++) {
             var q = sm(clamp((p - (x + y) / (G[0] + G[1] - 2 || 1) * .55) / .45, 0, 1)); if (q <= 0) continue;
             g.save(); g.translate(x * cw + cw / 2, y * ch + ch / 2);
             if (K[1] === 1) g.rotate((1 - q) * Math.PI);
             if (K[1] === 2) g.translate(0, -(1 - q) * h * .5);
             g.globalAlpha = Math.min(1, q * 1.5);
             g.scale(K[1] === 3 ? Math.max(.02, q) : (K[1] === 2 ? 1 : q), K[1] === 2 ? 1 : (K[1] === 3 ? 1 : q));
             g.drawImage(src, x * cw, y * ch, cw, ch, -cw / 2, -ch / 2, cw + .5, ch + .5); g.restore();
           }
           g.restore();
         });
    });
  });

  /* ---- stretches ---- */
  [['wide', 1, 0], ['tall', 0, 1], ['and squashed', 1, -1]].forEach(function (A, ai) {
    [0, 1, 3, 4].forEach(function (ei) {
      var E = EASE[ei];
      tr('stretch' + ai + '_' + ei, 'Stretch ' + A[0] + ' · ' + E[0], 'Motion', 'Arrives pulled ' + (ai === 2 ? 'wide and squashed flat' : A[0]) + ' like rubber, and lets go; ' + E[2] + '.',
         function (p) { var k = 1 - E[1](p); return { a: Math.min(1, p * 2.5), sx: Math.max(.05, 1 + k * 2.2 * A[1]), sy: Math.max(.05, A[2] < 0 ? 1 - k * .7 : 1 + k * 2.2 * A[2]) }; });
    });
  });
  /* ---- swings ---- */
  [['left', -1], ['right', 1]].forEach(function (S, si) {
    [['gentle', 14], ['wide', 30], ['wild', 55]].forEach(function (K, ki) {
      tr('swing' + si + '_' + ki, 'Swing in · ' + K[0] + ' · ' + S[0], 'Motion', 'Swings in like a sign on a nail and settles — ' + K[0] + ', starting to the ' + S[0] + '.',
         function (p) { var k = 1 - p; return { a: Math.min(1, p * 3), rot: Math.cos(p * Math.PI * 3) * k * K[1] * S[1], ty: -k * k * .08 }; });
    });
  });
  /* ---- rolls in from a side ---- */
  [['left', -1, 0], ['right', 1, 0], ['top', 0, -1], ['bottom', 0, 1]].forEach(function (S, si) {
    [['one turn', 360], ['half a turn', 180]].forEach(function (T, ti) {
      tr('rollin' + si + '_' + ti, 'Roll in from the ' + S[0] + ' · ' + T[0], 'Motion', 'Rolls in from the ' + S[0] + ', ' + T[0] + ' on the way, growing as it comes.',
         function (p, d) { var k = 1 - sm(p), m = -sign(d); return { a: Math.min(1, p * 2.5), tx: S[1] * k * 1.05 * m, ty: S[2] * k * 1.05 * m, rot: k * T[1] * (S[1] || S[2]) * m, sx: 1 - k * .4, sy: 1 - k * .4 }; });
    });
  });
  /* ---- punch in from a corner or an edge ---- */
  [['top left', -1, -1], ['top right', 1, -1], ['bottom left', -1, 1], ['bottom right', 1, 1],
   ['left', -1, 0], ['right', 1, 0], ['top', 0, -1], ['bottom', 0, 1]].forEach(function (P, pi) {
    [['', 0], [' · snap', 1]].forEach(function (E) {
      tr('punch' + pi + '_' + E[1], 'Punch in · ' + P[0] + E[0], 'Motion', 'Starts pushed in close on the ' + P[0] + ' of the shot and pulls back to show all of it.',
         function (p) { var k = 1 - EASE[E[1]][1](p); return { a: Math.min(1, p * 3), sx: 1 + k * .9, sy: 1 + k * .9, tx: -P[1] * k * .42, ty: -P[2] * k * .42 }; });
    });
  });
  /* ---- a fade that drifts ---- */
  DIR8.forEach(function (D, di) {
    tr('drift' + di, 'Drift fade · ' + D[0], 'Smooth', 'A fade that drifts ' + D[0] + ' a little as it comes up — softer than a slide, livelier than a fade.',
       function (p, d) { var k = (1 - sm(p)) * .08 * sign(d); return { a: p, tx: D[1] * k, ty: D[2] * k }; });
  });
  /* ---- slices: the picture itself cut into strips that slide into place ----
     A comb wipe uncovers a picture that is standing still. Here the strips
     ARE the picture, each one travelling. */
  [2, 3, 4, 6, 8, 12].forEach(function (n) {
    [['level', 0], ['upright', 1]].forEach(function (O) {
      [['from both sides', 0], ['one after another', 1]].forEach(function (M) {
        tr('slice' + n + '_' + O[1] + '_' + M[1], n + ' slices · ' + O[0] + (M[1] ? ' · cascade' : ''), 'Shape',
           'The shot is cut into ' + n + ' ' + O[0] + ' strips that slide into place ' + M[0] + '.',
           null, function (g, w, h, p) {
             var src = copyOf(0, g, w, h);
             g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
             for (var i = 0; i < n; i++) {
               var q = M[1] ? sm(clamp((p - i / n * .55) / .45, 0, 1)) : sm(p), from = (!M[1] && i % 2) ? 1 : -1;
               if (O[1]) { var bw = w / n; g.drawImage(src, i * bw, 0, bw, h, i * bw, from * (1 - q) * h, bw + .5, h); }
               else { var bh = h / n; g.drawImage(src, 0, i * bh, w, bh, from * (1 - q) * w, i * bh, w, bh + .5); }
             }
             g.restore();
           });
      });
    });
  });
  /* ---- the picture rolling like a set losing its hold ---- */
  var vsm = null, vsm2 = null;
  [['up', 1, 1], ['down', 1, -1], ['left', 0, 1], ['right', 0, -1]].forEach(function (D, di) {
    [['once', 1], ['twice', 2], ['three times', 3]].forEach(function (K, ki) {
      tr('vroll' + di + '_' + ki, 'Roll ' + D[0] + ' · ' + K[0], 'Glitch', 'The picture rolls ' + D[0] + ' through the frame ' + K[0] + ' and locks, like an old set finding its hold.',
         function (p) { return { a: Math.min(1, p * 3) }; },
         function (g, w, h, p) {
           var span = D[1] ? h : w, off = (((1 - sm(p)) * K[1] * span * D[2]) % span + span) % span;
           if (off < .5) return;
           var src = copyOf(0, g, w, h);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
           if (D[1]) { g.drawImage(src, 0, off); g.drawImage(src, 0, off - h); }
           else { g.drawImage(src, off, 0); g.drawImage(src, off - w, 0); }
           /* A PICTURE GOING PAST FAST IS A SMEAR, NOT A STROBE. Rolled two or
              three times in a second with its edges sharp, the light and dark
              parts went by quickly enough to flash five times a second. While it
              is moving fast the picture is smeared along its own direction. */
           if (K[1] > 1) {
             var sp = Math.min(1, p * (1 - p) * 5.2) * (K[1] > 2 ? .92 : .86), a = vsm || (vsm = document.createElement('canvas')), b = vsm2 || (vsm2 = document.createElement('canvas'));
             a.width = D[1] ? 64 : 16; a.height = D[1] ? 16 : 64; b.width = D[1] ? 64 : 1; b.height = D[1] ? 1 : 64;
             var ag = a.getContext('2d'), bg = b.getContext('2d'); ag.imageSmoothingQuality = bg.imageSmoothingQuality = 'high';
             ag.drawImage(src, 0, 0, a.width, a.height); bg.drawImage(a, 0, 0, b.width, b.height);
             g.globalAlpha = sp; g.drawImage(b, 0, 0, w, h);
           }
           g.restore();
         });
    });
  });
  /* ---- accordion: strips that unfold ---- */
  [3, 5, 8].forEach(function (n) {
    [['sideways', 0], ['downwards', 1]].forEach(function (O) {
      tr('acc' + n + '_' + O[1], 'Accordion · ' + n + ' folds ' + O[0], 'Shape', 'The shot unfolds ' + O[0] + ' in ' + n + ' pleats, like paper opening out.',
         null, function (g, w, h, p) {
           var src = copyOf(0, g, w, h), e = Math.max(.01, sm(p));
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
           for (var i = 0; i < n; i++) {
             g.globalAlpha = i % 2 ? .55 + .45 * e : 1;
             if (O[1]) { var bh = h / n; g.drawImage(src, 0, i * bh, w, bh, 0, i * bh * e, w, bh * e + .5); }
             else { var bw = w / n; g.drawImage(src, i * bw, 0, bw, h, i * bw * e, 0, bw * e + .5, h); }
           }
           g.restore();
         });
    });
  });
  /* ---- strips that turn over ---- */
  [4, 8, 12, 16].forEach(function (n) {
    [['level', 0], ['upright', 1]].forEach(function (O) {
      tr('fstrip' + n + '_' + O[1], n + ' turning strips · ' + O[0], 'Shape', n + ' ' + O[0] + ' strips turn over one after another to show the shot.',
         null, function (g, w, h, p) {
           var src = copyOf(0, g, w, h);
           g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
           for (var i = 0; i < n; i++) {
             var q = sm(clamp((p - i / n * .6) / .4, 0, 1)); if (q <= 0) continue;
             if (O[1]) { var bw = w / n; g.drawImage(src, i * bw, 0, bw, h, i * bw + bw * (1 - q) / 2, 0, bw * q + .5, h); }
             else { var bh = h / n; g.drawImage(src, 0, i * bh, w, bh, 0, i * bh + bh * (1 - q) / 2, w, bh * q + .5); }
           }
           g.restore();
         });
    });
  });

  /* =========================================================================
     REGISTER — and why it is NOT "top up to a thousand" any more
     =========================================================================
     The first version of this counted what was already registered and added
     only enough to reach 1000. That makes WHICH entries exist depend on the
     machine: one whose graphics card passes editor-webgl.js's gate has 200
     more transitions registered first, so the top-up would stop 200 entries
     earlier — and a project saved on a laptop, using a transition from the
     end of the table, would open on that machine with a transition that
     silently did nothing.
     So the list is fixed instead. This file always registers the same
     MEGA_FX effects and MEGA_TR transitions, on every machine. With the 71
     effects and 82 transitions the editor had before it, that is exactly
     1000 of each; a machine that also runs the GPU transitions has 1200.
     Anything built beyond those numbers is spare and is not registered — add
     new families at the end and raise the numbers together. */
  var MEGA_FX = 929, MEGA_TR = 918;
  if (FX.length > MEGA_FX) FX.length = MEGA_FX;
  if (TR.length > MEGA_TR) TR.length = MEGA_TR;
  var XCATS = ['Frames', 'Weather', 'Pattern', 'Motion'];

  function register() {
    var F = window.NC_FX, U = window.NC_TRANS_UI;
    if (!F || !F.PAINT || !F.TRANS || !U || !U.effects || !U.list) return false;
    /* The pack registers on a retry loop of its own; counting before it has
       finished would over-fill by exactly what it then adds. */
    if (window.NC_FX_PACK && !window.NC_FX_PACK.ready) return false;

    var haveFx = Object.keys(U.effects).filter(function (k) { return F.PAINT[k]; }).length;
    var haveTr = Object.keys(U.list).filter(function (k) { return F.TRANS[k]; }).length;
    var addFx = 0, addTr = 0;

    if (U.fxcats) XCATS.forEach(function (c) { if (U.fxcats.indexOf(c) < 0) U.fxcats.push(c); });
    for (var i = 0; i < FX.length; i++) {
      var e = FX[i];
      if (F.PAINT[e.id] || U.effects[e.id]) continue;
      F.PAINT[e.id] = e.paint;
      U.effects[e.id] = [e.name, e.desc];
      if (U.fxgroup) U.fxgroup[e.id] = e.group;
      addFx++;
    }
    for (var j = 0; j < TR.length; j++) {
      var t = TR[j];
      if (F.TRANS[t.id] || U.list[t.id]) continue;
      F.TRANS[t.id] = t.step || function () { return { a: 1 }; };
      if (t.paint) F.TPAINT[t.id] = t.paint;
      U.list[t.id] = [t.name, t.cat, 0, t.desc];   /* not flagged NEW: 918 badges is no badge */
      addTr++;
    }
    window.NC_FX_MEGA.ready = true;
    window.NC_FX_MEGA.added = { effects: addFx, transitions: addTr };
    window.NC_FX_MEGA.totals = { effects: haveFx + addFx, transitions: haveTr + addTr };
    try { window.dispatchEvent(new CustomEvent('nc-fx-pack', { detail: window.NC_FX_MEGA.added })); } catch (x) {}
    return true;
  }

  window.NC_FX_MEGA = { ready: false, built: { effects: FX.length, transitions: TR.length }, register: register };

  if (!register()) {
    var tries = 0, iv = setInterval(function () { if (register() || ++tries > 120) clearInterval(iv); }, 100);
  }
})();
