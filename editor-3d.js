/* NOVACLIP — 3D MODELS ON THE VIDEO
 * ===========================================================================
 * Asked for: "make the editor work on 3d models too on the video but still
 * make it simple".
 *
 * EVERY BUILT-IN MODEL IS MADE IN THIS FILE, from numbers: fifty-odd shapes
 * and objects, none downloaded, so there is no licence and nobody to credit.
 *
 * WHAT IT DOES. A 3D panel in the tool rail. Press a shape — or bring in your
 * own model file — and it lands on the timeline as a clip, on top of the
 * video, turning. It is an ordinary clip from then on: drag it, trim it,
 * scale and move it with Transform, put an effect or a transition on it.
 * Select it and the panel's controls change that model: colour, style, spin,
 * tilt, size. It is in the export, turning at the same speed.
 *
 * HOW, WITHOUT A 3D ENGINE AND WITHOUT TOUCHING THE BUNDLE. The editor
 * already knows how to draw a picture clip. So a model is added as a picture
 * — a transparent PNG of itself — and this file stands behind drawImage: when
 * the picture about to be drawn is one of those PNGs, the model is rendered
 * for the time of the frame being drawn and THAT is drawn instead. The bundle
 * never learns there is anything 3D in the room. The time comes from
 * window.__ncFrameT, which the bundle's draw sets (see editor-fx.js): the
 * playhead in the preview, the export clock in an export, so the two match.
 *
 * THE RENDERER IS SMALL ON PURPOSE. Triangles, sorted back to front and
 * filled on a 2D canvas, flat shaded from one light. No WebGL: the export
 * draws to a 2D canvas, WebGL contexts are a limited resource the GPU
 * transitions already use, and a few thousand flat triangles is a couple of
 * milliseconds. Models bigger than FACE_MAX triangles are thinned on import.
 *
 * WHAT IT DOES NOT DO, said here rather than discovered:
 *   - textures are the colour picture only (glTF "base colour"). Bump,
 *     shine and glow maps are not read. See TEXTURES further down for how a
 *     picture is put on a model, and why that has a renderer of its own.
 *   - no skeletons or animations stored in the file. The model turns; it
 *     does not walk.
 *   - .glb, .obj and .stl. Not .fbx, not .blend, not Draco-compressed .glb
 *     (it says so), not .gltf with separate files.
 *   - the sort is per triangle, so two surfaces passing through each other
 *     can flicker at the join. Shapes that do not intersect themselves are
 *     fine, which is nearly all of them.
 *
 * IT SURVIVES A RELOAD. The settings of each model are kept in localStorage
 * and an imported model's (thinned) triangles in IndexedDB, both keyed by
 * the asset's id, and are put back when the project's assets come back.
 * Nothing is uploaded anywhere.
 *
 * GOES WITH editor-rail.js (which gives .nc3d-btn its place in the rail) and
 * with the __ncFrameT line in editor.html. Without the first there is no way
 * to open it; without the second a model follows the playhead and stands
 * still in an export.
 * ===========================================================================
 */
(function () {
  'use strict';
  if (window.NC_3D) return;

  var SIZE = 640;              /* the model's own canvas, and its poster */
  var FACE_MAX = 6000;         /* triangles kept from an imported model */
  var FILE_MAX = 60 * 1048576; /* bytes */
  var LS_KEY = 'nc_3d_models';
  var TAU = Math.PI * 2;

  var MODELS = new Map();      /* poster url -> model */
  var BY_ASSET = {};           /* asset id -> model */
  var VERSION = 0;             /* bumped whenever MODELS changes */

  function store() { return window.__ncStore; }
  function state() { try { return store().getState(); } catch (e) { return null; } }

  /* ==========================================================================
     MESHES — { v: Float32Array xyz, f: Uint32Array abc, fc: Uint8Array rgb per
     face or null }
     ========================================================================== */
  function mesh(vs, fs, fc) {
    return { v: new Float32Array(vs), f: new Uint32Array(fs), fc: fc ? new Uint8Array(fc) : null };
  }
  /* Centre it and scale it to fit a unit sphere, so every model, whatever
     units it was drawn in, arrives the same size. */
  function normalise(m) {
    var v = m.v, n = v.length / 3, i;
    if (!n) return m;
    var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (i = 0; i < v.length; i += 3) for (var k = 0; k < 3; k++) {
      if (v[i + k] < lo[k]) lo[k] = v[i + k];
      if (v[i + k] > hi[k]) hi[k] = v[i + k];
    }
    var c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], r = 0;
    for (i = 0; i < v.length; i += 3) {
      var dx = v[i] - c[0], dy = v[i + 1] - c[1], dz = v[i + 2] - c[2];
      var d = dx * dx + dy * dy + dz * dz; if (d > r) r = d;
    }
    r = Math.sqrt(r) || 1;
    for (i = 0; i < v.length; i += 3) { v[i] = (v[i] - c[0]) / r; v[i + 1] = (v[i + 1] - c[1]) / r; v[i + 2] = (v[i + 2] - c[2]) / r; }
    return m;
  }
  /* A surface swept round the Y axis from a profile of [radius, height]. */
  function lathe(profile, seg) {
    var vs = [], fs = [], rows = profile.length, i, j;
    for (i = 0; i < rows; i++) for (j = 0; j < seg; j++) {
      var a = j / seg * TAU;
      vs.push(Math.cos(a) * profile[i][0], profile[i][1], Math.sin(a) * profile[i][0]);
    }
    for (i = 0; i < rows - 1; i++) for (j = 0; j < seg; j++) {
      var p = i * seg + j, q = i * seg + (j + 1) % seg, r = p + seg, s = q + seg;
      if (profile[i][0] > 1e-6) fs.push(p, q, r);
      if (profile[i + 1][0] > 1e-6) fs.push(q, s, r);
    }
    return mesh(vs, fs);
  }
  /* Cut a flat outline into triangles, by clipping ears. The first version
     fanned from the middle of the shape, which is only right for outlines
     you can see all of from their middle — a star, a heart. A crescent's
     middle is not even inside it, and a lightning bolt folds back on itself. */
  function triangulate(pts) {
    var n = pts.length, idx = [], i, area = 0;
    for (i = 0; i < n; i++) { idx.push(i); var p = pts[i], q = pts[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    if (area < 0) idx.reverse();
    var cross = function (A, B, C) { return (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); };
    var inside = function (P, A, B, C) { return cross(A, B, P) >= -1e-9 && cross(B, C, P) >= -1e-9 && cross(C, A, P) >= -1e-9; };
    var out = [], guard = 0;
    while (idx.length > 3 && guard++ < 4000) {
      var cut = false;
      for (i = 0; i < idx.length; i++) {
        var i0 = idx[(i + idx.length - 1) % idx.length], i1 = idx[i], i2 = idx[(i + 1) % idx.length];
        var A = pts[i0], B = pts[i1], C = pts[i2];
        if (cross(A, B, C) <= 1e-9) continue;                       /* a dent, not an ear */
        var clear = true;
        for (var j = 0; j < idx.length && clear; j++) {
          var k = idx[j];
          if (k !== i0 && k !== i1 && k !== i2 && inside(pts[k], A, B, C)) clear = false;
        }
        if (!clear) continue;
        out.push(i0, i1, i2); idx.splice(i, 1); cut = true; break;
      }
      if (!cut) break;                                              /* a bad outline: keep what was cut */
    }
    if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
    return out;
  }
  /* A flat outline given thickness. */
  function extrude(pts, depth) {
    var vs = [], fs = [], n = pts.length, i;
    for (i = 0; i < n; i++) vs.push(pts[i][0], pts[i][1], depth / 2);
    for (i = 0; i < n; i++) vs.push(pts[i][0], pts[i][1], -depth / 2);
    var tri = triangulate(pts);
    for (i = 0; i < tri.length; i += 3) {
      fs.push(tri[i], tri[i + 1], tri[i + 2]);                      /* front */
      fs.push(n + tri[i + 2], n + tri[i + 1], n + tri[i]);          /* back */
    }
    for (i = 0; i < n; i++) { var j2 = (i + 1) % n; fs.push(i, n + i, j2, j2, n + i, n + j2); }
    return mesh(vs, fs);
  }
  function torus(R, r, a, b) {
    var vs = [], fs = [], i, j;
    for (i = 0; i < a; i++) for (j = 0; j < b; j++) {
      var u = i / a * TAU, w = j / b * TAU, x = R + r * Math.cos(w);
      vs.push(Math.cos(u) * x, r * Math.sin(w), Math.sin(u) * x);
    }
    for (i = 0; i < a; i++) for (j = 0; j < b; j++) {
      var p = i * b + j, q = ((i + 1) % a) * b + j, s = i * b + (j + 1) % b, t = ((i + 1) % a) * b + (j + 1) % b;
      fs.push(p, q, s, q, t, s);
    }
    return mesh(vs, fs);
  }
  function sphereProfile(rows) {
    var p = [];
    for (var i = 0; i <= rows; i++) { var a = -Math.PI / 2 + i / rows * Math.PI; p.push([Math.cos(a), Math.sin(a)]); }
    p[0][0] = 0; p[rows][0] = 0;
    return p;
  }

  function boxMesh(w, h, d) {
    var x = w / 2, y = h / 2, z = d / 2;
    return mesh([-x,-y,-z, x,-y,-z, x,y,-z, -x,y,-z, -x,-y,z, x,-y,z, x,y,z, -x,y,z],
                [0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4, 3,6,2,3,7,6, 0,4,7,0,7,3, 1,2,6,1,6,5]);
  }
  function ball(r, seg) { var m = lathe(sphereProfile(10), seg || 16); for (var i = 0; i < m.v.length; i++) m.v[i] *= r; return m; }
  /* One part of a model: scaled, turned (degrees, x then z then y), moved,
     and given a colour. */
  function part(m, o) {
    o = o || {};
    var v = m.v, sc = o.s == null ? [1, 1, 1] : (typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s), t = o.t || [0, 0, 0];
    var rx = (o.rx || 0) * Math.PI / 180, ry = (o.ry || 0) * Math.PI / 180, rz = (o.rz || 0) * Math.PI / 180;
    for (var i = 0; i < v.length; i += 3) {
      var x = v[i] * sc[0], y = v[i + 1] * sc[1], z = v[i + 2] * sc[2], a, b;
      a = y * Math.cos(rx) - z * Math.sin(rx); b = y * Math.sin(rx) + z * Math.cos(rx); y = a; z = b;
      a = x * Math.cos(rz) - y * Math.sin(rz); b = x * Math.sin(rz) + y * Math.cos(rz); x = a; y = b;
      a = x * Math.cos(ry) + z * Math.sin(ry); b = -x * Math.sin(ry) + z * Math.cos(ry); x = a; z = b;
      v[i] = x + t[0]; v[i + 1] = y + t[1]; v[i + 2] = z + t[2];
    }
    m.col = o.c || null;
    return m;
  }
  /* Several parts as one model. If any part has a colour, every face gets
     one, so a tree is green and brown without a texture in sight. */
  function join(parts) {
    var vs = [], fs = [], fc = [], any = false, i;
    for (i = 0; i < parts.length; i++) if (parts[i].col) any = true;
    for (i = 0; i < parts.length; i++) {
      var m = parts[i], base = vs.length / 3, c = m.col || [208, 208, 216], k;
      for (k = 0; k < m.v.length; k++) vs.push(m.v[k]);
      for (k = 0; k < m.f.length; k++) fs.push(m.f[k] + base);
      for (k = 0; k < m.f.length / 3; k++) fc.push(c[0], c[1], c[2]);
    }
    return mesh(vs, fs, any ? fc : null);
  }
  function arc(cx, cy, r, from, to, n) {
    var out = [];
    for (var i = 0; i <= n; i++) { var a = (from + (to - from) * i / n) * Math.PI / 180; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return out;
  }
  /* The outline of several overlapping circles, seen from the middle. */
  function blob(circles, floor) {
    var pts = [];
    for (var i = 0; i < 72; i++) {
      var a = i / 72 * TAU, dx = Math.cos(a), dy = Math.sin(a), best = 0;
      for (var k = 0; k < circles.length; k++) {
        var c = circles[k], bb = dx * c[0] + dy * c[1], disc = bb * bb - (c[0] * c[0] + c[1] * c[1] - c[2] * c[2]);
        if (disc >= 0) { var t = bb + Math.sqrt(disc); if (t > best) best = t; }
      }
      var y = dy * best;
      pts.push([dx * best, floor != null && y < floor ? floor : y]);
    }
    return pts;
  }
  var C = { red: [226, 54, 72], white: [240, 240, 245], grey: [150, 156, 170], dark: [44, 46, 58], gold: [245, 190, 40],
            green: [44, 160, 84], brown: [120, 78, 46], cream: [248, 232, 200], cyan: [60, 205, 235], orange: [250, 140, 40],
            pink: [250, 130, 170], tan: [214, 160, 98], blue: [60, 120, 240], yellow: [252, 220, 70], purple: [140, 92, 246] };

  /* EVERY ONE OF THESE IS MADE HERE, FROM NUMBERS.
     Asked for: more 3D models "that don't have licence nor credits asked".
     The only models that are certain to carry no licence are the ones nobody
     else made, so none of these was downloaded: each is a profile spun round
     an axis, an outline given thickness, or a few of those put together.
     There is nothing to credit and nothing to check.
     THE IDS ARE KEPT IN SAVED PROJECTS. Add to the end; never rename one. */
  var SHAPES = [
    ['cube', 'Cube', function () {
      var vs = [-1,-1,-1, 1,-1,-1, 1,1,-1, -1,1,-1, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1];
      return mesh(vs, [0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4, 3,6,2,3,7,6, 0,4,7,0,7,3, 1,2,6,1,6,5]);
    }],
    ['ball', 'Ball', function () { return lathe(sphereProfile(14), 22); }],
    ['gem', 'Gem', function () { return lathe([[0, -1], [.62, .25], [.38, .62], [0, .62]], 8); }],
    ['pyramid', 'Pyramid', function () { return lathe([[0, .9], [1, -.6], [0, -.6]], 4); }],
    ['cone', 'Cone', function () { return lathe([[0, 1], [.8, -.8], [0, -.8]], 28); }],
    ['can', 'Cylinder', function () { return lathe([[0, .9], [.7, .9], [.7, -.9], [0, -.9]], 28); }],
    ['ring', 'Ring', function () { return torus(.78, .2, 30, 12); }],
    ['donut', 'Donut', function () { return torus(.62, .36, 28, 14); }],
    ['star', 'Star', function () {
      var pts = [];
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i / 10 * TAU, r = i % 2 ? .42 : 1; pts.push([Math.cos(a) * r, -Math.sin(a) * r]); }
      return extrude(pts, .34);
    }],
    ['heart', 'Heart', function () {
      var pts = [];
      for (var i = 0; i < 40; i++) {
        var t = i / 40 * TAU;
        pts.push([16 * Math.pow(Math.sin(t), 3) / 17,
                  (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]);
      }
      return extrude(pts, .42);
    }],
    ['coin', 'Coin', function () { return lathe([[0, .09], [.92, .09], [1, .05], [1, -.05], [.92, -.09], [0, -.09]], 36); }],
    ['crystal', 'Crystal', function () { return lathe([[0, 1], [.42, .5], [.42, -.5], [0, -1]], 6); }],
    ['capsule', 'Capsule', function () {
      var p = [], i;
      for (i = 0; i <= 8; i++) { var a = i / 8 * Math.PI / 2; p.push([Math.sin(a) * .5, .5 + Math.cos(a) * .5]); }
      for (i = 0; i <= 8; i++) { var b = i / 8 * Math.PI / 2; p.push([Math.cos(b) * .5, -.5 - Math.sin(b) * .5]); }
      p[0][0] = 0; p[p.length - 1][0] = 0; return lathe(p, 20);
    }],
    ['egg', 'Egg', function () { var m = lathe(sphereProfile(14), 20); for (var i = 1; i < m.v.length; i += 3) m.v[i] *= m.v[i] > 0 ? 1.45 : 1.05; return m; }],
    ['prism', 'Hexagon', function () { return lathe([[0, .85], [.85, .85], [.85, -.85], [0, -.85]], 6); }],
    ['tube', 'Tube', function () { return lathe([[.5, .9], [.8, .9], [.8, -.9], [.5, -.9], [.5, .9]], 28); }],
    ['octa', 'Octahedron', function () { return lathe([[0, 1], [1, 0], [0, -1]], 4); }],

    ['rocket', 'Rocket', function () {
      var parts = [part(lathe([[.32, 1], [.36, .4], [.36, -.7], [.26, -.9], [0, -.9]], 16), { c: C.white }),
                   part(lathe([[0, 1.6], [.18, 1.35], [.32, 1], [0, 1]], 16), { c: C.red }),
                   part(lathe([[.2, -.9], [.12, -1.2], [0, -1.5]], 10), { c: C.orange })];
      for (var i = 0; i < 3; i++) parts.push(part(boxMesh(.05, .55, .42), { t: [0, -.62, .5], ry: i * 120, c: C.red }));
      return join(parts);
    }],
    ['ufo', 'UFO', function () {
      return join([part(lathe([[.45, .1], [1, 0], [1, -.08], [.5, -.18], [0, -.2]], 24), { c: C.grey }),
                   part(lathe([[0, .46], [.28, .4], [.42, .22], [.45, .1], [0, .1]], 20), { c: C.cyan })]);
    }],
    ['planet', 'Planet', function () {
      return join([part(ball(1, 20), { c: C.orange }),
                   part(lathe([[1.35, .03], [1.95, .03], [1.95, -.03], [1.35, -.03], [1.35, .03]], 36), { rz: 20, c: C.cream })]);
    }],
    ['trophy', 'Trophy', function () {
      return join([part(lathe([[.6, 1], [.7, 1], [.62, .5], [.4, .15], [.12, 0], [.1, -.45], [.45, -.55], [.5, -.8], [0, -.8]], 20), { c: C.gold }),
                   part(torus(.26, .06, 14, 6), { rx: 90, t: [.82, .62, 0], c: C.gold }),
                   part(torus(.26, .06, 14, 6), { rx: 90, t: [-.82, .62, 0], c: C.gold })]);
    }],
    ['pawn', 'Chess pawn', function () { return lathe([[0, 1], [.2, .95], [.28, .8], [.2, .62], [.12, .55], [.3, .5], [.14, .42], [.2, -.3], [.42, -.55], [.48, -.8], [0, -.8]], 18); }],
    ['vase', 'Vase', function () { return lathe([[.22, 1], [.3, 1], [.24, .7], [.5, .2], [.62, -.3], [.42, -.9], [0, -.9]], 20); }],
    ['bottle', 'Bottle', function () { return lathe([[0, 1], [.14, 1], [.14, .55], [.2, .45], [.4, .2], [.4, -.9], [0, -.9]], 20); }],
    ['bell', 'Bell', function () {
      return join([part(lathe([[0, 1], [.12, .95], [.3, .6], [.42, 0], [.6, -.5], [.75, -.65], [.75, -.72], [0, -.72]], 20), { c: C.gold }),
                   part(ball(.13, 10), { t: [0, -.82, 0], c: C.brown })]);
    }],
    ['mushroom', 'Mushroom', function () {
      return join([part(lathe([[0, .9], [.5, .8], [.85, .45], [.9, .2], [.3, .15], [0, .15]], 20), { c: C.red }),
                   part(lathe([[.3, .15], [.26, -.6], [.36, -.8], [0, -.8]], 14), { c: C.cream })]);
    }],
    ['top', 'Spinning top', function () { return lathe([[0, 1], [.05, 1], [.05, .55], [.75, .35], [.8, .25], [0, -.9]], 20); }],
    ['hourglass', 'Hourglass', function () { return lathe([[0, 1], [.6, 1], [.6, .9], [.5, .8], [.08, 0], [.5, -.8], [.6, -.9], [.6, -1], [0, -1]], 18); }],
    ['barrel', 'Barrel', function () { return lathe([[0, .9], [.55, .9], [.68, .5], [.72, 0], [.68, -.5], [.55, -.9], [0, -.9]], 18); }],
    ['mug', 'Mug', function () {
      return join([part(lathe([[.6, .8], [.7, .8], [.7, -.8], [0, -.8], [0, -.7], [.6, -.7], [.6, .8]], 22), { c: C.white }),
                   part(torus(.38, .09, 16, 8), { rx: 90, t: [.95, 0, 0], c: C.white })]);
    }],
    ['icecream', 'Ice cream', function () {
      return join([part(lathe([[.5, .2], [0, -1.2]], 16), { c: C.tan }), part(ball(.55, 16), { t: [0, .5, 0], c: C.pink })]);
    }],
    ['tree', 'Tree', function () {
      var cone = function (r, y0, y1) { return lathe([[0, y1], [r, y0], [0, y0]], 14); };
      return join([part(lathe([[.14, -.4], [.14, -1], [0, -1]], 10), { c: C.brown }),
                   part(cone(.75, -.45, .2), { c: C.green }), part(cone(.6, -.05, .6), { c: C.green }), part(cone(.42, .35, 1), { c: C.green })]);
    }],
    ['snowman', 'Snowman', function () {
      return join([part(ball(.62, 16), { t: [0, -.55, 0], c: C.white }), part(ball(.45, 14), { t: [0, .28, 0], c: C.white }),
                   part(ball(.32, 12), { t: [0, .9, 0], c: C.white }),
                   part(lathe([[0, .3], [.07, 0], [0, 0]], 8), { rx: 90, t: [0, .9, .3], c: C.orange })]);
    }],
    ['tophat', 'Top hat', function () {
      return join([part(lathe([[0, .9], [.5, .9], [.5, -.5], [.9, -.5], [.9, -.6], [0, -.6]], 22), { c: C.dark }),
                   part(lathe([[.52, -.2], [.52, -.48]], 22), { c: C.red })]);
    }],
    ['bulb', 'Light bulb', function () {
      return join([part(lathe([[0, 1], [.4, .9], [.6, .55], [.6, .3], [.35, -.2], [.3, -.4], [0, -.4]], 18), { c: C.yellow }),
                   part(lathe([[.3, -.4], [.3, -.8], [.15, -.95], [0, -.95]], 14), { c: C.grey })]);
    }],
    ['balloon', 'Balloon', function () {
      return join([part(lathe([[0, 1], [.5, .85], [.75, .4], [.7, 0], [.45, -.5], [.1, -.85], [.14, -.95], [0, -.95]], 20), { c: C.red })]);
    }],
    ['drop', 'Drop', function () { return join([part(lathe([[0, 1], [.15, .6], [.45, .1], [.6, -.3], [.5, -.7], [.25, -.9], [0, -.95]], 20), { c: C.blue })]); }],
    ['dumbbell', 'Dumbbell', function () {
      return part(lathe([[0, 1], [.45, 1], [.45, .6], [.12, .6], [.12, -.6], [.45, -.6], [.45, -1], [0, -1]], 16), { rz: 90 });
    }],
    ['house', 'House', function () {
      return join([part(boxMesh(1.3, .8, 1.1), { t: [0, -.3, 0], c: C.cream }),
                   part(lathe([[0, .75], [1.05, .1], [0, .1]], 4), { ry: 45, c: C.red }),
                   part(boxMesh(.26, .46, .04), { t: [0, -.47, .56], c: C.brown })]);
    }],
    ['gift', 'Gift', function () {
      return join([part(boxMesh(1.2, 1, 1.2), { c: C.red }), part(boxMesh(1.24, 1.03, .22), { c: C.gold }),
                   part(boxMesh(.22, 1.03, 1.24), { c: C.gold }), part(torus(.2, .07, 12, 6), { rx: 90, t: [0, .62, 0], c: C.gold })]);
    }],
    ['crown', 'Crown', function () {
      var parts = [part(lathe([[.7, 0], [.72, -.5], [.66, -.5], [.64, 0], [.7, 0]], 24), { c: C.gold })];
      for (var i = 0; i < 6; i++) parts.push(part(lathe([[0, .5], [.17, 0], [0, 0]], 6), { t: [Math.sin(i * Math.PI / 3) * .67, 0, Math.cos(i * Math.PI / 3) * .67], c: C.gold }));
      return join(parts);
    }],
    ['lollipop', 'Lollipop', function () {
      return join([part(ball(.6, 18), { s: [1, 1, .32], t: [0, .4, 0], c: C.pink }),
                   part(lathe([[.05, -.1], [.05, -1.1], [0, -1.1]], 8), { c: C.white })]);
    }],
    ['pin', 'Map pin', function () { return join([part(lathe([[0, 1], [.45, .85], [.62, .45], [.5, .05], [0, -1]], 18), { c: C.red })]); }],

    ['arrow', 'Arrow', function () { return extrude([[-1, .25], [.2, .25], [.2, .6], [1, 0], [.2, -.6], [.2, -.25], [-1, -.25]], .3); }],
    ['bolt', 'Lightning', function () { return join([part(extrude([[.1, 1], [-.5, .05], [-.05, .05], [-.3, -1], [.55, .2], [.1, .2], [.45, 1]], .28), { c: C.yellow })]); }],
    ['plus', 'Plus', function () { var a = .28; return extrude([[-a, 1], [a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a]], .34); }],
    ['times', 'Cross', function () { var a = .24; return part(extrude([[-a, 1], [a, 1], [a, a], [1, a], [1, -a], [a, -a], [a, -1], [-a, -1], [-a, -a], [-1, -a], [-1, a], [-a, a]], .34), { rz: 45 }); }],
    ['moon', 'Moon', function () { return join([part(extrude(arc(0, 0, 1, 52.4, 307.6, 26).concat(arc(.5, 0, .8, 277.9, 82.1, 20)), .3), { c: C.yellow })]); }],
    ['cloud', 'Cloud', function () { return join([part(extrude(blob([[-.55, -.1, .42], [-.1, .25, .55], [.5, 0, .45], [0, -.25, .45]], -.42), .45), { c: C.white })]); }],
    ['flame', 'Flame', function () {
      return join([part(extrude([[0, 1], [.35, .45], [.6, 0], [.55, -.5], [.3, -.85], [0, -1], [-.3, -.85], [-.55, -.5], [-.6, 0], [-.25, .3], [-.2, .65]], .3), { c: C.orange })]);
    }],
    ['play', 'Play button', function () { return extrude([[-.7, .9], [.9, 0], [-.7, -.9]], .34); }],
    ['bubble', 'Speech bubble', function () {
      var p = arc(.55, .35, .3, 0, 90, 5).concat(arc(-.55, .35, .3, 90, 180, 5)).concat(arc(-.55, -.2, .3, 180, 270, 5));
      p.push([-.35, -.5], [-.5, -.95], [0, -.5]);
      return extrude(p.concat(arc(.55, -.2, .3, 270, 360, 5)), .3);
    }],
    ['note', 'Music note', function () {
      return join([part(ball(.32, 14), { s: [1.25, .9, .7], rz: -18, t: [-.3, -.7, 0] }),
                   part(boxMesh(.09, 1.5, .09), { t: [.03, .05, 0] }),
                   part(boxMesh(.5, .2, .09), { rz: -28, t: [.26, .68, 0] })]);
    }],
    ['check', 'Tick', function () { return join([part(extrude([[-1, -.05], [-.65, .3], [-.25, -.15], [.7, .85], [1, .55], [-.25, -.75]], .3), { c: C.green })]); }],

    /* ---- THE THIRD BATCH: 48 more, asked for as "make the 3d model library
       larger". Still every one from numbers in this file — no file fetched,
       no licence, nobody to credit. Grouped by what they are for. A model
       with no colours of its own (the chess set) takes the colour you pick,
       which is how you get a black set and a white one. */

    /* games and sport */
    ['chess_king', 'Chess king', function () {
      return join([part(lathe([[0, 1.02], [.2, 1.02], [.27, .88], [.16, .78], [.31, .68], [.31, .6], [.14, .53], [.2, -.45], [.42, -.6], [.46, -.84], [.5, -.9], [.5, -1], [0, -1]], 20)),
                   part(boxMesh(.09, .34, .09), { t: [0, 1.2, 0] }), part(boxMesh(.26, .09, .09), { t: [0, 1.24, 0] })]);
    }],
    ['chess_queen', 'Chess queen', function () {
      var parts = [part(lathe([[0, .96], [.26, .96], [.2, .78], [.31, .68], [.31, .6], [.14, .53], [.2, -.45], [.42, -.6], [.46, -.84], [.5, -.9], [.5, -1], [0, -1]], 20)),
                   part(ball(.11, 8), { t: [0, 1.08, 0] })];
      for (var i = 0; i < 8; i++) parts.push(part(ball(.06, 6), { t: [Math.cos(i * Math.PI / 4) * .25, 1.0, Math.sin(i * Math.PI / 4) * .25] }));
      return join(parts);
    }],
    ['chess_bishop', 'Chess bishop', function () {
      return join([part(lathe([[0, .98], [.08, .94], [.2, .72], [.22, .6], [.12, .46], [.27, .38], [.27, .32], [.13, .26], [.18, -.5], [.4, -.62], [.44, -.84], [.48, -.9], [.48, -1], [0, -1]], 18)),
                   part(ball(.07, 8), { t: [0, 1.04, 0] })]);
    }],
    ['chess_rook', 'Chess rook', function () {
      var parts = [part(lathe([[0, .72], [.2, .72], [.2, .86], [.32, .86], [.32, .58], [.22, .48], [.26, -.5], [.42, -.62], [.46, -.84], [.5, -.9], [.5, -1], [0, -1]], 20))];
      for (var i = 0; i < 4; i++) { var a = i * Math.PI / 2 + Math.PI / 4; parts.push(part(boxMesh(.16, .16, .12), { ry: -a * 180 / Math.PI + 90, t: [Math.cos(a) * .26, .94, Math.sin(a) * .26] })); }
      return join(parts);
    }],
    ['chess_knight', 'Chess knight', function () {
      return join([part(extrude([[-.24, -.42], [.26, -.42], [.3, .05], [.16, .42], [.38, .5], [.42, .72], [.16, .98], [.02, 1.06], [-.04, .9], [-.2, .68], [-.3, .2]], .3)),
                   part(lathe([[0, -.42], [.32, -.42], [.42, -.6], [.46, -.84], [.5, -.9], [.5, -1], [0, -1]], 20))]);
    }],
    ['dice', 'Dice', function () {
      var parts = [part(boxMesh(1.2, 1.2, 1.2), { c: C.white })], d = .61, q = .3;
      function pip(x, y, z) { parts.push(part(ball(.1, 6), { t: [x, y, z], c: C.dark })); }
      pip(0, 0, d);                                                             /* one */
      pip(d, q, q); pip(d, -q, -q);                                              /* two */
      pip(-q, d, -q); pip(0, d, 0); pip(q, d, q);                                 /* three */
      pip(-q, -d, -q); pip(q, -d, -q); pip(-q, -d, q); pip(q, -d, q);              /* four */
      pip(-d, q, q); pip(-d, -q, q); pip(-d, q, -q); pip(-d, -q, -q); pip(-d, 0, 0);  /* five */
      for (var i = -1; i <= 1; i++) { pip(-q, i * q, -d); pip(q, i * q, -d); }      /* six */
      return join(parts);
    }],
    ['draughts', 'Draughts piece', function () {
      return join([part(lathe([[0, .16], [.8, .16], [.92, .1], [.92, -.1], [.8, -.16], [0, -.16]], 28)),
                   part(lathe([[.46, .22], [.62, .22], [.62, .16], [.46, .16], [.46, .22]], 28))]);
    }],
    ['card', 'Playing card', function () {
      return join([part(boxMesh(1.1, 1.6, .04), { c: C.white }),
                   part(extrude([[0, .34], [.24, 0], [0, -.34], [-.24, 0]], .06), { c: C.red }),
                   part(extrude([[0, .12], [.085, 0], [0, -.12], [-.085, 0]], .06), { t: [-.4, .62, 0], c: C.red }),
                   part(extrude([[0, .12], [.085, 0], [0, -.12], [-.085, 0]], .06), { t: [.4, -.62, 0], c: C.red })]);
    }],
    ['bowling_pin', 'Bowling pin', function () {
      return join([part(lathe([[0, 1.2], [.12, 1.18], [.18, 1.05], [.16, .86], [.11, .66], [.2, .3], [.3, -.2], [.28, -.7], [.18, -1.2], [0, -1.2]], 18), { c: C.white }),
                   part(lathe([[.14, .82], [.2, .8], [.2, .72], [.13, .7], [.14, .82]], 18), { c: C.red })]);
    }],
    ['basketball', 'Basketball', function () {
      var band = function (o) { o.c = C.dark; return part(lathe([[1, .03], [1.02, .03], [1.02, -.03], [1, -.03], [1, .03]], 28), o); };
      return join([part(ball(1, 20), { c: C.orange }), band({}), band({ rz: 90 }), band({ rx: 90 })]);
    }],
    ['tennis_ball', 'Tennis ball', function () {
      return join([part(ball(1, 20), { c: C.yellow }),
                   part(lathe([[1, .04], [1.02, .04], [1.02, -.04], [1, -.04], [1, .04]], 28), { rz: 35, c: C.white })]);
    }],
    ['medal', 'Medal', function () {
      return join([part(lathe([[0, .08], [.55, .08], [.62, 0], [.55, -.08], [0, -.08]], 28), { rx: 90, t: [0, -.45, 0], c: C.gold }),
                   part(boxMesh(.3, .95, .05), { rz: 20, t: [-.2, .45, 0], c: C.blue }),
                   part(boxMesh(.3, .95, .05), { rz: -20, t: [.2, .45, 0], c: C.red })]);
    }],
    ['target', 'Target', function () {
      /* Discs stacked like a wedding cake, each a little prouder than the one
         under it. Rings laid ON a disc at nearly the same depth fought with it. */
      function disc(r, z, col) { return part(lathe([[0, z], [r, z], [r, -.06], [0, -.06]], 32), { rx: 90, c: col }); }
      return join([disc(1, .06, C.red), disc(.76, .13, C.white), disc(.52, .2, C.red), disc(.28, .27, C.white), disc(.1, .34, C.gold)]);
    }],
    ['gamepad', 'Game controller', function () {
      var parts = [part(boxMesh(1.5, .55, .3), { c: C.dark }),
                   part(ball(.38, 12), { s: [1, 1.35, .8], t: [-.72, -.22, 0], c: C.dark }), part(ball(.38, 12), { s: [1, 1.35, .8], t: [.72, -.22, 0], c: C.dark }),
                   part(lathe([[0, .1], [.13, .1], [.13, 0], [0, 0]], 12), { rx: 90, t: [-.42, .02, .17], c: C.grey }),
                   part(boxMesh(.3, .09, .06), { t: [-.42, .02, .19], c: C.grey })];
      [[.3, .12, C.green], [.54, .12, C.red], [.42, .24, C.yellow], [.42, 0, C.blue]].forEach(function (b) { parts.push(part(ball(.07, 6), { t: [b[0], b[1] - .08, .17], c: b[2] })); });
      return join(parts);
    }],

    /* food */
    ['apple', 'Apple', function () {
      return join([part(lathe([[0, .7], [.2, .8], [.55, .74], [.82, .3], [.8, -.3], [.5, -.76], [.2, -.86], [0, -.78]], 18), { c: C.red }),
                   part(boxMesh(.06, .32, .06), { rz: -12, t: [.03, .92, 0], c: C.brown }),
                   part(ball(.2, 8), { s: [1.2, .25, .6], rz: 25, t: [.26, .98, 0], c: C.green })]);
    }],
    ['pear', 'Pear', function () {
      return join([part(lathe([[0, 1], [.18, .98], [.3, .7], [.36, .3], [.62, -.2], [.7, -.6], [.5, -.95], [0, -1]], 18), { c: C.yellow }),
                   part(boxMesh(.06, .3, .06), { rz: 10, t: [0, 1.12, 0], c: C.brown })]);
    }],
    ['cherries', 'Cherries', function () {
      return join([part(ball(.42, 14), { t: [-.45, -.5, 0], c: C.red }), part(ball(.42, 14), { t: [.45, -.6, 0], c: C.red }),
                   part(boxMesh(.05, 1.15, .05), { rz: -24, t: [-.22, .08, 0], c: C.brown }), part(boxMesh(.05, 1.2, .05), { rz: 22, t: [.22, .02, 0], c: C.brown }),
                   part(ball(.24, 8), { s: [1.4, .22, .7], rz: 20, t: [.26, .66, 0], c: C.green })]);
    }],
    ['burger', 'Burger', function () {
      return join([part(lathe([[0, -.42], [.9, -.42], [.95, -.6], [.8, -.74], [0, -.74]], 24), { c: C.tan }),
                   part(lathe([[0, -.24], [.98, -.24], [.98, -.42], [0, -.42]], 24), { c: C.brown }),
                   part(boxMesh(1.75, .06, 1.75), { ry: 45, t: [0, -.2, 0], c: C.yellow }),
                   part(lathe([[0, -.08], [1.02, -.1], [1.02, -.17], [0, -.17]], 16), { c: C.green }),
                   part(lathe([[0, .62], [.4, .56], [.75, .36], [.95, .06], [.95, -.08], [0, -.08]], 24), { c: C.tan })]);
    }],
    ['cake', 'Cake', function () {
      return join([part(lathe([[0, -.1], [.95, -.1], [.95, -.7], [0, -.7]], 28), { c: C.cream }),
                   part(lathe([[0, .38], [.66, .38], [.66, -.1], [0, -.1]], 24), { c: C.pink }),
                   part(boxMesh(.08, .36, .08), { t: [0, .56, 0], c: C.white }),
                   part(lathe([[0, .96], [.07, .84], [0, .76]], 8), { c: C.orange })]);
    }],
    ['cupcake', 'Cupcake', function () {
      return join([part(lathe([[0, -.15], [.62, -.15], [.46, -.9], [0, -.9]], 20), { c: C.tan }),
                   part(ball(.66, 16), { s: [1, .5, 1], t: [0, .02, 0], c: C.pink }),
                   part(ball(.48, 14), { s: [1, .5, 1], t: [0, .34, 0], c: C.pink }),
                   part(ball(.28, 12), { s: [1, .6, 1], t: [0, .58, 0], c: C.pink }),
                   part(ball(.13, 10), { t: [0, .82, 0], c: C.red })]);
    }],
    ['iced_donut', 'Iced donut', function () {
      return join([part(torus(.7, .33, 28, 12), { c: C.tan }),
                   part(torus(.7, .3, 28, 12), { s: [1, .7, 1], t: [0, .14, 0], c: C.pink })]);
    }],
    ['pizza', 'Pizza slice', function () {
      var parts = [part(extrude([[0, -1], [.75, .8], [-.75, .8]], .1), { c: C.yellow }),
                   part(extrude([[-.8, .78], [.8, .78], [.84, .98], [-.84, .98]], .18), { c: C.tan })];
      [[0, .4], [-.3, .58], [.32, .55], [.02, -.15], [-.1, -.55]].forEach(function (q) { parts.push(part(lathe([[0, .04], [.13, .04], [.13, 0], [0, 0]], 12), { rx: 90, t: [q[0], q[1], .06], c: C.red })); });
      return join(parts);
    }],
    ['carrot', 'Carrot', function () {
      return join([part(lathe([[0, .55], [.3, .5], [.26, 0], [.12, -.7], [0, -1.1]], 14), { c: C.orange }),
                   part(lathe([[0, 1.1], [.1, .8], [0, .55]], 6), { t: [0, 0, 0], c: C.green }),
                   part(lathe([[0, 1.0], [.09, .75], [0, .55]], 6), { rz: 22, t: [-.02, .02, 0], c: C.green }),
                   part(lathe([[0, 1.0], [.09, .75], [0, .55]], 6), { rz: -22, t: [.02, .02, 0], c: C.green })]);
    }],
    ['sweet', 'Sweet', function () {
      return join([part(ball(.5, 16), { s: [1.2, 1, 1], c: C.pink }),
                   part(lathe([[0, 0], [.34, .5], [0, .5]], 10), { rz: 90, t: [-.5, 0, 0], c: C.white }),
                   part(lathe([[0, 0], [.34, .5], [0, .5]], 10), { rz: -90, t: [.5, 0, 0], c: C.white })]);
    }],

    /* places and vehicles */
    ['car', 'Car', function () {
      var parts = [part(boxMesh(1.9, .4, .9), { t: [0, -.1, 0], c: C.red }), part(boxMesh(1, .38, .8), { t: [-.1, .28, 0], c: C.cyan }),
                   part(boxMesh(.1, .14, .7), { t: [.95, -.08, 0], c: C.yellow })];
      [[-.6, .46], [.6, .46], [-.6, -.46], [.6, -.46]].forEach(function (w) { parts.push(part(torus(.2, .11, 14, 8), { rx: 90, t: [w[0], -.32, w[1]], c: C.dark })); });
      return join(parts);
    }],
    ['bus', 'Bus', function () {
      var parts = [part(boxMesh(2.1, .9, .85), { t: [0, .1, 0], c: C.yellow }), part(boxMesh(1.9, .3, .87), { t: [0, .3, 0], c: C.cyan })];
      [[-.7, .44], [.7, .44], [-.7, -.44], [.7, -.44]].forEach(function (w) { parts.push(part(torus(.19, .1, 14, 8), { rx: 90, t: [w[0], -.4, w[1]], c: C.dark })); });
      return join(parts);
    }],
    ['plane', 'Aeroplane', function () {
      return join([part(ball(.3, 14), { s: [3.6, 1, 1], c: C.white }),
                   part(boxMesh(.55, .06, 2.5), { t: [.1, -.02, 0], c: C.grey }),
                   part(boxMesh(.3, .05, .95), { t: [-.92, .08, 0], c: C.grey }),
                   part(boxMesh(.34, .44, .06), { t: [-.92, .28, 0], c: C.red }),
                   part(ball(.2, 10), { s: [1.2, .8, .9], t: [.75, .1, 0], c: C.cyan })]);
    }],
    ['boat', 'Sailing boat', function () {
      return join([part(extrude([[-1, .1], [1.05, .1], [.7, -.32], [-.75, -.32]], .62), { c: C.brown }),
                   part(boxMesh(.06, 1.35, .06), { t: [0, .76, 0], c: C.dark }),
                   part(extrude([[.06, .2], [.06, 1.38], [.85, .25]], .04), { c: C.white }),
                   part(extrude([[-.04, .28], [-.04, 1.15], [-.6, .28]], .04), { c: C.red })]);
    }],
    ['castle', 'Castle', function () {
      var parts = [part(boxMesh(1.4, .8, 1.4), { t: [0, -.3, 0], c: C.grey }), part(boxMesh(.36, .5, .05), { t: [0, -.45, .71], c: C.brown })];
      [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]].forEach(function (q) {
        parts.push(part(lathe([[0, .55], [.26, .55], [.26, -.7], [0, -.7]], 12), { t: [q[0], 0, q[1]], c: C.grey }));
        parts.push(part(lathe([[0, 1.05], [.32, .55], [0, .55]], 12), { t: [q[0], 0, q[1]], c: C.red }));
      });
      return join(parts);
    }],
    ['lighthouse', 'Lighthouse', function () {
      return join([part(lathe([[0, .62], [.28, .62], [.46, -1], [0, -1]], 18), { c: C.white }),
                   part(lathe([[.33, .18], [.36, .18], [.4, -.2], [.37, -.2], [.33, .18]], 18), { c: C.red }),
                   part(lathe([[.42, -.56], [.45, -.56], [.47, -.9], [.44, -.9], [.42, -.56]], 18), { c: C.red }),
                   part(lathe([[0, .9], [.24, .9], [.24, .62], [0, .62]], 14), { c: C.yellow }),
                   part(lathe([[0, 1.22], [.32, .9], [0, .9]], 14), { c: C.red })]);
    }],
    ['city', 'City block', function () {
      return join([part(boxMesh(.6, 1.9, .6), { t: [-.55, -.05, 0], c: C.blue }), part(boxMesh(.55, 1.3, .55), { t: [.12, -.35, .12], c: C.grey }),
                   part(boxMesh(.5, 1.0, .5), { t: [.72, -.5, -.1], c: C.cyan }), part(boxMesh(.08, .4, .08), { t: [-.55, 1.1, 0], c: C.dark }),
                   part(boxMesh(2.2, .06, 1.1), { t: [.05, -1.03, 0], c: C.dark })]);
    }],
    ['tent', 'Tent', function () {
      return join([part(extrude([[-.95, -.5], [0, .75], [.95, -.5]], 1.4), { c: C.orange }),
                   part(extrude([[-.28, -.5], [0, .15], [.28, -.5]], 1.42), { c: C.dark })]);
    }],
    ['table', 'Table', function () {
      var parts = [part(boxMesh(1.7, .1, 1.05), { t: [0, .35, 0], c: C.brown })];
      [[-.75, -.42], [.75, -.42], [-.75, .42], [.75, .42]].forEach(function (q) { parts.push(part(boxMesh(.1, .95, .1), { t: [q[0], -.17, q[1]], c: C.brown })); });
      return join(parts);
    }],
    ['chair', 'Chair', function () {
      var parts = [part(boxMesh(.8, .09, .8), { t: [0, -.1, 0], c: C.tan }), part(boxMesh(.8, .95, .09), { t: [0, .42, -.36], c: C.tan })];
      [[-.34, -.34], [.34, -.34], [-.34, .34], [.34, .34]].forEach(function (q) { parts.push(part(boxMesh(.09, .8, .09), { t: [q[0], -.54, q[1]], c: C.brown })); });
      return join(parts);
    }],
    ['lamp', 'Lamp', function () {
      return join([part(lathe([[0, -.86], [.4, -.86], [.44, -.95], [0, -.95]], 20), { c: C.dark }),
                   part(lathe([[0, .5], [.04, .5], [.04, -.86], [0, -.86]], 8), { c: C.dark }),
                   part(lathe([[.24, .98], [.6, .38], [.56, .38], [.2, .98], [.24, .98]], 20), { c: C.yellow })]);
    }],
    ['podium', 'Podium', function () {
      return join([part(boxMesh(.7, 1.1, .7), { t: [0, -.25, 0], c: C.gold }), part(boxMesh(.7, .8, .7), { t: [-.7, -.4, 0], c: C.grey }),
                   part(boxMesh(.7, .55, .7), { t: [.7, -.52, 0], c: C.tan })]);
    }],
    ['flag', 'Flag', function () {
      return join([part(boxMesh(.07, 2.1, .07), { t: [-.6, 0, 0], c: C.grey }), part(ball(.08, 8), { t: [-.6, 1.1, 0], c: C.gold }),
                   part(extrude([[-.56, 1], [-.1, 1.06], [.4, .96], [.85, 1.02], [.85, .34], [.4, .28], [-.1, .38], [-.56, .32]], .04), { c: C.red })]);
    }],
    ['traffic_cone', 'Traffic cone', function () {
      return join([part(lathe([[0, 1], [.08, 1], [.42, -.82], [0, -.82]], 18), { c: C.orange }),
                   part(lathe([[.2, .38], [.23, .38], [.3, 0], [.27, 0], [.2, .38]], 18), { c: C.white }),
                   part(boxMesh(1.1, .1, 1.1), { t: [0, -.87, 0], c: C.orange })]);
    }],
    ['cactus', 'Cactus', function () {
      var cap = function (r, h) { return lathe([[0, h / 2 + r], [r * .7, h / 2 + r * .7], [r, h / 2], [r, -h / 2], [0, -h / 2]], 14); };
      return join([part(cap(.3, 1.4), { t: [0, -.1, 0], c: C.green }),
                   part(cap(.16, .5), { t: [-.62, .2, 0], c: C.green }), part(boxMesh(.36, .16, .16), { t: [-.42, -.05, 0], c: C.green }),
                   part(cap(.16, .4), { t: [.6, .42, 0], c: C.green }), part(boxMesh(.34, .16, .16), { t: [.42, .22, 0], c: C.green }),
                   part(lathe([[.36, -.8], [.3, -1.1], [0, -1.1]], 14), { c: C.orange })]);
    }],
    ['mountain', 'Mountain', function () {
      return join([part(lathe([[0, 1], [1.2, -.8], [0, -.8]], 7), { c: C.grey }),
                   part(lathe([[0, 1.02], [.41, .4], [0, .4]], 7), { c: C.white }),
                   part(lathe([[0, .2], [.75, -.8], [0, -.8]], 6), { t: [.95, 0, .3], c: C.grey })]);
    }],
    ['sun', 'Sun', function () {
      var parts = [part(ball(.6, 18), { c: C.yellow })];
      for (var i = 0; i < 10; i++) parts.push(part(lathe([[0, 1.1], [.11, .72], [0, .72]], 6), { rz: i * 36, c: C.orange }));
      return join(parts);
    }],
    ['rainbow', 'Rainbow', function () {
      var cols = [C.red, C.orange, C.yellow, C.green, C.blue, C.purple], parts = [];
      cols.forEach(function (c, i) { var r1 = 1.1 - i * .13, r0 = r1 - .13; parts.push(part(extrude(arc(0, 0, r1, 0, 180, 24).concat(arc(0, 0, r0, 180, 0, 24)), .22), { t: [0, -.5, 0], c: c })); });
      return join(parts);
    }],

    /* tech and objects */
    ['phone', 'Phone', function () {
      return join([part(boxMesh(.82, 1.65, .09), { c: C.dark }), part(boxMesh(.72, 1.45, .03), { t: [0, .02, .09], c: C.cyan }),
                   part(lathe([[0, .02], [.05, .02], [.05, 0], [0, 0]], 10), { rx: 90, t: [0, -.76, .1], c: C.grey })]);
    }],
    ['laptop', 'Laptop', function () {
      return join([part(boxMesh(1.7, .07, 1.1), { t: [0, -.45, .2], c: C.grey }),
                   part(boxMesh(1.7, 1.05, .06), { rx: -14, t: [0, .08, -.44], c: C.grey }),
                   part(boxMesh(1.52, .88, .02), { rx: -14, t: [0, .09, -.4], c: C.cyan }),
                   part(boxMesh(1.3, .02, .5), { t: [0, -.41, .12], c: C.dark })]);
    }],
    ['tv', 'TV', function () {
      return join([part(boxMesh(1.9, 1.1, .1), { t: [0, .12, 0], c: C.dark }), part(boxMesh(1.76, .96, .03), { t: [0, .12, .11], c: C.cyan }),
                   part(boxMesh(.12, .3, .08), { t: [0, -.55, 0], c: C.dark }), part(boxMesh(.8, .05, .36), { t: [0, -.72, 0], c: C.dark })]);
    }],
    ['camera', 'Camera', function () {
      return join([part(boxMesh(1.5, .9, .55), { c: C.dark }), part(boxMesh(.5, .2, .4), { t: [-.2, .54, 0], c: C.dark }),
                   part(lathe([[0, .42], [.36, .42], [.36, 0], [0, 0]], 20), { rx: 90, t: [0, -.02, .27], c: C.grey }),
                   part(lathe([[0, .46], [.25, .46], [.25, .4], [0, .4]], 20), { rx: 90, t: [0, -.02, .27], c: C.cyan }),
                   part(boxMesh(.22, .12, .06), { t: [.52, .26, .28], c: C.white }), part(ball(.08, 8), { t: [.52, .5, .05], c: C.red })]);
    }],
    ['mic', 'Microphone', function () {
      return join([part(ball(.36, 16), { t: [0, .72, 0], c: C.grey }),
                   part(lathe([[.3, .5], [.34, .5], [.34, .42], [.3, .42], [.3, .5]], 16), { c: C.dark }),
                   part(lathe([[0, .44], [.22, .44], [.15, -1], [0, -1]], 14), { c: C.dark })]);
    }],
    ['headphones', 'Headphones', function () {
      var cup = function (x) { return part(lathe([[0, .14], [.3, .14], [.34, 0], [.3, -.14], [0, -.14]], 16), { rz: 90, t: [x, -.3, 0], c: C.dark }); };
      return join([part(extrude(arc(0, 0, .95, 0, 180, 20).concat(arc(0, 0, .82, 180, 0, 20)), .2), { t: [0, -.2, 0], c: C.dark }),
                   cup(-.84), cup(.84),
                   part(lathe([[0, .2], [.22, .2], [.22, .14], [0, .14]], 14), { rz: 90, t: [-.72, -.3, 0], c: C.red }),
                   part(lathe([[0, .2], [.22, .2], [.22, .14], [0, .14]], 14), { rz: -90, t: [.72, -.3, 0], c: C.red })]);
    }],
    ['robot', 'Robot', function () {
      return join([part(boxMesh(.8, .62, .7), { t: [0, .62, 0], c: C.grey }), part(boxMesh(.9, .9, .6), { t: [0, -.2, 0], c: C.blue }),
                   part(ball(.1, 8), { t: [-.2, .68, .36], c: C.cyan }), part(ball(.1, 8), { t: [.2, .68, .36], c: C.cyan }),
                   part(boxMesh(.36, .06, .04), { t: [0, .45, .36], c: C.dark }),
                   part(boxMesh(.05, .28, .05), { t: [0, 1.06, 0], c: C.dark }), part(ball(.08, 8), { t: [0, 1.24, 0], c: C.red }),
                   part(boxMesh(.2, .75, .2), { t: [-.6, -.2, 0], c: C.grey }), part(boxMesh(.2, .75, .2), { t: [.6, -.2, 0], c: C.grey }),
                   part(boxMesh(.26, .5, .3), { t: [-.24, -.9, 0], c: C.dark }), part(boxMesh(.26, .5, .3), { t: [.24, -.9, 0], c: C.dark })]);
    }],
    ['battery', 'Battery', function () {
      return join([part(lathe([[0, .7], [.4, .7], [.4, -.9], [0, -.9]], 18), { c: C.green }),
                   part(lathe([[0, .9], [.4, .9], [.4, .7], [0, .7]], 18), { c: C.grey }),
                   part(lathe([[0, 1.02], [.16, 1.02], [.16, .9], [0, .9]], 12), { c: C.grey })]);
    }],
    ['magnet', 'Magnet', function () {
      return join([part(extrude([[-.9, .9], [-.9, -.1]].concat(arc(0, -.1, .9, 180, 360, 20)).concat([[.9, .9], [.4, .9], [.4, -.1]]).concat(arc(0, -.1, .4, 360, 180, 14)).concat([[-.4, .9]]), .4), { c: C.red }),
                   part(boxMesh(.52, .3, .42), { t: [-.65, .78, 0], c: C.white }), part(boxMesh(.52, .3, .42), { t: [.65, .78, 0], c: C.white })]);
    }],
    ['key', 'Key', function () {
      return join([part(torus(.34, .1, 18, 8), { rx: 90, t: [0, .75, 0], c: C.gold }), part(boxMesh(.14, 1.5, .1), { t: [0, -.3, 0], c: C.gold }),
                   part(boxMesh(.3, .14, .1), { t: [.2, -.7, 0], c: C.gold }), part(boxMesh(.22, .14, .1), { t: [.16, -.98, 0], c: C.gold })]);
    }],
    ['padlock', 'Padlock', function () {
      return join([part(boxMesh(1.2, .95, .42), { t: [0, -.4, 0], c: C.gold }),
                   part(extrude([[-.46, .05]].concat(arc(0, .45, .46, 180, 0, 16)).concat([[.46, .05], [.3, .05]]).concat(arc(0, .45, .3, 0, 180, 12)).concat([[-.3, .05]]), .16), { c: C.grey }),
                   part(ball(.1, 8), { t: [0, -.3, .22], c: C.dark }), part(boxMesh(.07, .26, .04), { t: [0, -.5, .22], c: C.dark })]);
    }],
    ['clock', 'Clock', function () {
      return join([part(lathe([[0, .08], [.95, .08], [.95, -.08], [0, -.08]], 32), { rx: 90, c: C.white }),
                   part(lathe([[.93, .12], [1.03, .12], [1.03, -.12], [.93, -.12], [.93, .12]], 32), { rx: 90, c: C.dark }),
                   part(boxMesh(.07, .6, .04), { t: [0, .28, .2], c: C.dark }), part(boxMesh(.42, .06, .04), { t: [.2, 0, .2], c: C.dark }),
                   part(ball(.07, 8), { t: [0, 0, .22], c: C.red })]);
    }],
    ['sword', 'Sword', function () {
      return join([part(extrude([[-.08, -.3], [.08, -.3], [.08, 1.15], [0, 1.4], [-.08, 1.15]], .05), { c: C.grey }),
                   part(boxMesh(.62, .09, .12), { t: [0, -.34, 0], c: C.gold }), part(boxMesh(.1, .5, .1), { t: [0, -.64, 0], c: C.brown }),
                   part(ball(.09, 8), { t: [0, -.94, 0], c: C.gold })]);
    }],
    ['shield', 'Shield', function () {
      return join([part(extrude([[-.8, .9], [.8, .9], [.8, .1], [.5, -.6], [0, -1], [-.5, -.6], [-.8, .1]], .16), { c: C.blue }),
                   part(boxMesh(.16, 1.5, .2), { t: [0, .05, 0], c: C.white }), part(boxMesh(1.3, .16, .2), { t: [0, .35, 0], c: C.white })]);
    }],
    ['hammer', 'Hammer', function () {
      return join([part(boxMesh(.8, .34, .34), { t: [0, .8, 0], c: C.grey }), part(boxMesh(.12, 1.6, .12), { t: [0, -.15, 0], c: C.brown })]);
    }],
    ['bomb', 'Bomb', function () {
      return join([part(ball(.8, 18), { t: [0, -.2, 0], c: C.dark }), part(lathe([[0, .78], [.2, .78], [.2, .55], [0, .55]], 12), { c: C.grey }),
                   part(boxMesh(.06, .34, .06), { rz: -25, t: [.08, .94, 0], c: C.tan }), part(ball(.1, 8), { t: [.17, 1.12, 0], c: C.orange })]);
    }],
    ['potion', 'Potion', function () {
      return join([part(lathe([[.16, .62], [.18, .2], [.62, -.3], [.66, -.6], [.5, -.9], [0, -.9]], 18), { c: C.purple }),
                   part(lathe([[0, .68], [.22, .68], [.22, .6], [0, .6]], 12), { c: C.grey }),
                   part(lathe([[0, .95], [.14, .95], [.16, .68], [0, .68]], 10), { c: C.brown })]);
    }],
    ['gem_ring', 'Diamond ring', function () {
      return join([part(torus(.62, .09, 28, 8), { rx: 90, t: [0, -.25, 0], c: C.gold }),
                   part(lathe([[0, .9], [.2, .9], [.34, .72], [0, .36]], 8), { c: C.cyan })]);
    }],
    ['ghost', 'Ghost', function () {
      return join([part(lathe([[0, 1], [.4, .9], [.62, .5], [.66, -.6], [.5, -.8], [.66, -1], [0, -.8]], 12), { c: C.white }),
                   part(ball(.1, 8), { s: [1, 1.4, 1], t: [-.22, .42, .56], c: C.dark }), part(ball(.1, 8), { s: [1, 1.4, 1], t: [.22, .42, .56], c: C.dark })]);
    }],
    ['duck', 'Duck', function () {
      return join([part(ball(.7, 16), { s: [1.25, .85, 1], t: [-.1, -.4, 0], c: C.yellow }), part(ball(.42, 14), { t: [.5, .32, 0], c: C.yellow }),
                   part(lathe([[0, .3], [.14, 0], [0, 0]], 8), { rz: -90, s: [1, 1, 1.6], t: [.88, .26, 0], c: C.orange }),
                   part(ball(.06, 6), { t: [.66, .46, .32], c: C.dark }), part(ball(.06, 6), { t: [.66, .46, -.32], c: C.dark }),
                   part(lathe([[0, .1], [.3, 0], [0, 0]], 8), { rz: 60, s: [1, 1, .5], t: [-.9, -.2, 0], c: C.yellow })]);
    }],
    ['fish', 'Fish', function () {
      return join([part(ball(.6, 16), { s: [1.5, .9, .5], c: C.orange }),
                   part(extrude([[-.8, 0], [-1.35, .5], [-1.25, 0], [-1.35, -.5]], .08), { c: C.orange }),
                   part(extrude([[-.1, .5], [.3, .5], [.1, .85]], .06), { c: C.orange }),
                   part(ball(.08, 6), { t: [.55, .14, .24], c: C.dark }), part(ball(.08, 6), { t: [.55, .14, -.24], c: C.dark })]);
    }]
  ];
  /* Which heading each shape sits under in the panel. */
  var GROUP = { capsule: 'Basic', egg: 'Basic', prism: 'Basic', tube: 'Basic', octa: 'Basic',
    arrow: 'Signs', bolt: 'Signs', plus: 'Signs', times: 'Signs', moon: 'Signs', cloud: 'Signs', flame: 'Signs',
    play: 'Signs', bubble: 'Signs', note: 'Signs', check: 'Signs', star: 'Signs', heart: 'Signs' };
  (function () {
    var more = {
      'Games and sport': 'chess_king chess_queen chess_bishop chess_rook chess_knight dice draughts card bowling_pin basketball tennis_ball medal target gamepad',
      'Food': 'apple pear cherries burger cake cupcake iced_donut pizza carrot sweet',
      'Places and vehicles': 'car bus plane boat castle lighthouse city tent table chair lamp podium flag traffic_cone cactus mountain sun rainbow',
      'Tech and objects': 'phone laptop tv camera mic headphones robot battery magnet key padlock clock sword shield hammer bomb potion gem_ring ghost duck fish'
    };
    Object.keys(more).forEach(function (g) { more[g].split(' ').forEach(function (id) { GROUP[id] = g; }); });
  })();
  var GROUP_ORDER = ['Basic', 'Things', 'Signs', 'Games and sport', 'Food', 'Places and vehicles', 'Tech and objects'];
  function groupOf(id) { return GROUP[id] || (SHAPES.slice(0, 12).some(function (S) { return S[0] === id; }) ? 'Basic' : 'Things'); }
  /* ==========================================================================
     MODELS FROM THE WEB, NOT FROM HERE
     ==========================================================================
     Asked for, after two batches of models built in this file: "dont make the
     3d models yourself make it from the web if they dont have any requirments
     like license". So the library people now see is other people's work:
     168 models from Kenney's asset packs (kenney.nl) — Food Kit, Car Kit,
     Furniture Kit, Space Kit, Nature Kit, Pirate Kit, Castle Kit, Graveyard
     Kit and Watercraft Kit. (A tenth pack, Blocky Characters, was converted
     and left out: its people are painted with textures, this renderer shows
     one flat colour per triangle, and they came out as blotches.) Every pack's own licence file
     was read before anything was taken from it and says the same thing:
     Creative Commons Zero — public domain, any use, and crediting the author
     "is not a requirement".

     THEY ARE NOT STORED AS MODEL FILES. Each was converted, once, into the
     only things the renderer here uses — points, triangles and one flat
     colour per triangle (taken from the pack's material colour, or from its
     colour-map at the middle of the triangle) — and all of them packed into
     one data file, editor-3d-models.json. It is fetched the first time the 3D
     panel is opened, or when a project that uses one is restored, and never
     for anybody who does not use 3D.

     WHAT HAPPENED TO THE ONES BUILT HERE. The plain shapes (Basic) and the
     flat symbols (Signs) are geometry rather than models and stay. The
     hand-built objects are no longer offered, but the code that builds them
     is kept, because a project saved with a hand-built rocket in it must
     still open with its rocket. */
  var WEB_URL = 'editor-3d-models.json';
  var WEB = { state: 'idle', byId: {}, list: [], promise: null };
  var WEB_GROUPS = ['Characters', 'Food', 'Vehicles', 'Home', 'Space', 'Adventure', 'Nature'];
  function loadWeb() {
    if (WEB.promise) return WEB.promise;
    WEB.state = 'loading';
    WEB.promise = fetch(WEB_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (j) {
      (j.models || []).forEach(function (m) { if (m && m.id && !WEB.byId[m.id]) { WEB.byId[m.id] = m; WEB.list.push(m); } });
      WEB.state = 'ready';
      try { WEB.list.forEach(function (m) { window.NC_3D.shapes.push([m.id, m.n]); }); } catch (e) {}
      return WEB.list;
    }, function (e) { WEB.state = 'failed'; WEB.promise = null; throw e; });
    return WEB.promise;
  }
  /* A fresh copy every time: normalise() and the renderer write into it. */
  function webMesh(id) {
    var m = WEB.byId[id]; if (!m) return null;
    if (!m.bin) {
      var raw = atob(m.d), bin = new Uint8Array(raw.length);
      for (var i = 0; i < raw.length; i++) bin[i] = raw.charCodeAt(i);
      m.bin = bin; m.d = null;
      m.rgb = m.p.map(function (h) { return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; });
    }
    var dv = new DataView(m.bin.buffer), nv = m.nv, nf = m.nf, o = 0, k;
    var vs = new Float32Array(nv * 3), fs = new Uint32Array(nf * 3), fc = new Uint8Array(nf * 3);
    for (k = 0; k < nv * 3; k++, o += 2) vs[k] = dv.getInt16(o, true) / 2047;
    for (k = 0; k < nf * 3; k++, o += 2) fs[k] = dv.getUint16(o, true);
    for (k = 0; k < nf; k++, o++) { var c = m.rgb[m.bin[o]] || [200, 200, 205]; fc[k * 3] = c[0]; fc[k * 3 + 1] = c[1]; fc[k * 3 + 2] = c[2]; }
    return { v: vs, f: fs, fc: fc };
  }
  function isWeb(id) { return typeof id === 'string' && id.slice(0, 2) === 'k_'; }
  function builtin(id) {
    if (isWeb(id)) { var w = webMesh(id); return w ? normalise(w) : null; }
    for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i][0] === id) return normalise(SHAPES[i][2]());
    return null;
  }

  /* ==========================================================================
     READING MODEL FILES
     ========================================================================== */
  function readObj(text) {
    var vs = [], fs = [], vt = [], uv = [], anyUv = false, lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (L.charCodeAt(0) === 118 && L.charCodeAt(1) === 32) {              /* "v " */
        var p = L.trim().split(/\s+/);
        vs.push(+p[1] || 0, +p[2] || 0, +p[3] || 0);
      } else if (L.charCodeAt(0) === 118 && L.charCodeAt(1) === 116 && L.charCodeAt(2) === 32) {   /* "vt " */
        var w = L.trim().split(/\s+/);
        vt.push(+w[1] || 0, 1 - (+w[2] || 0));         /* .obj counts v from the bottom */
      } else if (L.charCodeAt(0) === 102 && L.charCodeAt(1) === 32) {       /* "f " */
        var q = L.trim().split(/\s+/), idx = [], tix = [];
        for (var k = 1; k < q.length; k++) {
          var n = parseInt(q[k], 10);
          if (!n) continue;
          idx.push(n < 0 ? vs.length / 3 + n : n - 1);
          /* "v/vt/vn": the picture coordinate is the second number */
          var sl = q[k].split('/'), ti = sl.length > 1 ? parseInt(sl[1], 10) : 0;
          tix.push(!ti ? -1 : ti < 0 ? vt.length / 2 + ti : ti - 1);
        }
        for (var t = 1; t + 1 < idx.length; t++) {                           /* a fan */
          fs.push(idx[0], idx[t], idx[t + 1]);
          [0, t, t + 1].forEach(function (c) {
            var at = tix[c];
            if (at >= 0 && at * 2 + 1 < vt.length) { uv.push(vt[at * 2], vt[at * 2 + 1]); anyUv = true; }
            else uv.push(0, 0);
          });
        }
      }
    }
    var out = mesh(vs, fs);
    if (anyUv) out.uv = new Float32Array(uv);
    return out;
  }
  function readStl(buf) {
    var dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    var vs = [], fs = [], i;
    if (n && 84 + n * 50 === buf.byteLength) {                               /* binary */
      for (i = 0; i < n; i++) {
        var o = 84 + i * 50 + 12;
        for (var k = 0; k < 9; k++) vs.push(dv.getFloat32(o + k * 4, true));
        fs.push(i * 3, i * 3 + 1, i * 3 + 2);
      }
      return mesh(vs, fs);
    }
    var text = new TextDecoder().decode(buf), re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, m;
    while ((m = re.exec(text))) vs.push(+m[1], +m[2], +m[3]);
    for (i = 0; i + 2 < vs.length / 3; i += 3) fs.push(i, i + 1, i + 2);
    return mesh(vs, fs);
  }

  /* 4x4 matrices, column-major as glTF writes them. */
  function mmul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function nodeMatrix(n) {
    if (n.matrix) return n.matrix.slice();
    var t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
    var x = q[0], y = q[1], z = q[2], w = q[3];
    return [
      (1 - 2 * (y * y + z * z)) * s[0], (2 * (x * y + z * w)) * s[0], (2 * (x * z - y * w)) * s[0], 0,
      (2 * (x * y - z * w)) * s[1], (1 - 2 * (x * x + z * z)) * s[1], (2 * (y * z + x * w)) * s[1], 0,
      (2 * (x * z + y * w)) * s[2], (2 * (y * z - x * w)) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
      t[0], t[1], t[2], 1];
  }
  function readGlb(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('That is not a .glb file.');
    var json = null, bin = null, p = 12;
    while (p + 8 <= buf.byteLength) {
      var len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, p + 8, len)));
      else if (type === 0x004E4942) bin = { o: p + 8, n: len };
      p += 8 + len + ((4 - len % 4) % 4);
    }
    if (!json || !bin) throw new Error('That .glb has no model data in it.');
    var used = (json.extensionsRequired || []).join(' ');
    if (/draco|meshopt/i.test(used)) {
      throw new Error('That model is compressed (' + used + '). Export it again without compression and it will open.');
    }
    function accessor(i) {
      var a = json.accessors[i], bv = json.bufferViews[a.bufferView];
      if (!bv || (bv.buffer || 0) !== 0) throw new Error('That .glb keeps its data in a separate file.');
      var comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type] || 1;
      var size = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType] || 4;
      var stride = bv.byteStride || comps * size, base = bin.o + (bv.byteOffset || 0) + (a.byteOffset || 0);
      var out = a.componentType === 5126 ? new Float32Array(a.count * comps) : new Uint32Array(a.count * comps);
      for (var k = 0; k < a.count; k++) for (var c = 0; c < comps; c++) {
        var at = base + k * stride + c * size;
        out[k * comps + c] = a.componentType === 5126 ? dv.getFloat32(at, true)
          : a.componentType === 5125 ? dv.getUint32(at, true)
          : a.componentType === 5123 ? dv.getUint16(at, true)
          : a.componentType === 5121 ? dv.getUint8(at) : a.componentType === 5122 ? dv.getInt16(at, true) : dv.getInt8(at);
      }
      return out;
    }
    /* Texture coordinates may be stored as small whole numbers standing for
       0..1 ("normalized"); accessor() hands those back raw. */
    function accessorF(i) {
      var a = json.accessors[i], raw = accessor(i);
      if (a.componentType === 5126) return raw;
      var div = !a.normalized ? 1 : a.componentType === 5121 ? 255 : a.componentType === 5123 ? 65535
              : a.componentType === 5120 ? 127 : a.componentType === 5122 ? 32767 : 1;
      var out = new Float32Array(raw.length);
      for (var k = 0; k < raw.length; k++) out[k] = raw[k] / div;
      return out;
    }
    /* The colour pictures this file carries, each read once. -> its slot, or
       -1 when it is not inside the file or there are too many. */
    var imgs = [], slotOf = {};
    function pictureSlot(texIndex, cut) {
      var t = json.textures && json.textures[texIndex]; if (!t) return -1;
      var src = t.source;
      if (src == null && t.extensions && t.extensions.EXT_texture_webp) src = t.extensions.EXT_texture_webp.source;
      var im = src != null && json.images ? json.images[src] : null; if (!im) return -1;
      if (slotOf[src] !== undefined) { if (cut && slotOf[src] >= 0) imgs[slotOf[src]].cut = true; return slotOf[src]; }
      var bytes = null;
      try {
        if (im.bufferView != null) {
          var bv = json.bufferViews[im.bufferView];
          if (bv && (bv.buffer || 0) === 0) bytes = new Uint8Array(buf.slice(bin.o + (bv.byteOffset || 0), bin.o + (bv.byteOffset || 0) + bv.byteLength));
        } else if (typeof im.uri === 'string' && im.uri.slice(0, 5) === 'data:') {
          var raw = atob(im.uri.slice(im.uri.indexOf(',') + 1));
          bytes = new Uint8Array(raw.length);
          for (var k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
        }
      } catch (e) { bytes = null; }
      if (!bytes || imgs.length >= TEX_SLOTS) { slotOf[src] = -1; return -1; }
      slotOf[src] = imgs.length;
      imgs.push({ bytes: bytes, mime: im.mimeType || 'image/png', cut: !!cut });
      return slotOf[src];
    }
    var vs = [], fs = [], fc = [], uvs = [], fts = [], fas = [], anyColour = false, anyUv = false, anyTex = false, anyGlass = false;
    function addMesh(mi, M) {
      var prims = (json.meshes[mi] || {}).primitives || [];
      for (var i = 0; i < prims.length; i++) {
        var pr = prims[i];
        if (pr.mode !== undefined && pr.mode !== 4) continue;               /* triangles only */
        if (pr.attributes == null || pr.attributes.POSITION == null) continue;
        var pos = accessor(pr.attributes.POSITION), base = vs.length / 3;
        for (var k = 0; k < pos.length; k += 3) {
          var x = pos[k], y = pos[k + 1], z = pos[k + 2];
          vs.push(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]);
        }
        var col = [200, 200, 205];
        var mat = pr.material != null && json.materials ? json.materials[pr.material] : null;
        var bc = mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorFactor;
        if (bc) { anyColour = true; col = [bc[0], bc[1], bc[2]].map(function (c) { return Math.round(Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2) * 255); }); }
        /* GLASS. A part its file calls see-through was drawn solid, so a car's
           windows were grey slabs and whatever sat inside a bottle was gone. How
           much shows through is the fourth number of its colour, or, in files
           that say "transmission" instead, most of it. */
        var see = 255;
        if (mat && mat.alphaMode === 'BLEND' && bc && bc[3] < 1) see = Math.max(26, Math.round(Math.max(0, bc[3]) * 255));
        var tm = mat && mat.extensions && mat.extensions.KHR_materials_transmission;
        if (tm && tm.transmissionFactor > 0) see = Math.min(see, Math.round(255 * (1 - .7 * Math.min(1, tm.transmissionFactor))));
        if (see < 250) anyGlass = true;
        /* The picture on this part, and where each corner sits on it. */
        var tc = pr.attributes.TEXCOORD_0 != null ? accessorF(pr.attributes.TEXCOORD_0) : null;
        var bt = mat && mat.pbrMetallicRoughness && mat.pbrMetallicRoughness.baseColorTexture;
        var slot = bt && tc && !(bt.texCoord > 0) ? pictureSlot(bt.index, mat.alphaMode === 'MASK' || mat.alphaMode === 'BLEND') : -1;
        var tt = bt && bt.extensions && bt.extensions.KHR_texture_transform;
        var su = tt && tt.scale ? +tt.scale[0] || 1 : 1, sv = tt && tt.scale ? +tt.scale[1] || 1 : 1;
        var ou = tt && tt.offset ? +tt.offset[0] || 0 : 0, ov = tt && tt.offset ? +tt.offset[1] || 0 : 0;
        if (slot >= 0) { anyTex = true; anyColour = true; if (!bc) col = [255, 255, 255]; }
        if (tc) anyUv = true;
        var idx = pr.indices != null ? accessor(pr.indices) : null, count = idx ? idx.length : pos.length / 3;
        for (var t = 0; t + 2 < count; t += 3) {
          var i0 = idx ? idx[t] : t, i1 = idx ? idx[t + 1] : t + 1, i2 = idx ? idx[t + 2] : t + 2;
          fs.push(base + i0, base + i1, base + i2);
          fc.push(col[0], col[1], col[2]);
          fts.push(slot < 0 ? 255 : slot);
          fas.push(see);
          if (tc) uvs.push(tc[i0 * 2] * su + ou, tc[i0 * 2 + 1] * sv + ov, tc[i1 * 2] * su + ou, tc[i1 * 2 + 1] * sv + ov, tc[i2 * 2] * su + ou, tc[i2 * 2 + 1] * sv + ov);
          else uvs.push(0, 0, 0, 0, 0, 0);
        }
      }
    }
    var I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], seen = 0;
    function walk(ni, M) {
      if (++seen > 20000) return;
      var n = json.nodes[ni]; if (!n) return;
      var W = mmul(M, nodeMatrix(n));
      if (n.mesh != null) addMesh(n.mesh, W);
      (n.children || []).forEach(function (c) { walk(c, W); });
    }
    var scene = json.scenes && json.scenes[json.scene || 0];
    if (scene && scene.nodes) scene.nodes.forEach(function (n) { walk(n, I4); });
    else (json.meshes || []).forEach(function (_, i) { addMesh(i, I4); });
    var out = mesh(vs, fs, anyColour ? fc : null);
    if (anyUv) out.uv = new Float32Array(uvs);
    if (anyTex) { out.ft = new Uint8Array(fts); out.imgs = imgs; }
    if (anyGlass) out.fa = new Uint8Array(fas);
    return out;
  }

  /* Too many triangles: snap the corners to a grid and drop what collapses.
     Crude, fast, and it keeps the outline — which is what a model seen a
     few hundred pixels tall is. The grid is coarsened until it fits. */
  function thin(m) {
    if (m.f.length / 3 <= FACE_MAX) return m;
    var best = m;
    for (var cells = 56; cells >= 6; cells = Math.floor(cells * .8)) {
      var map = new Map(), vs = [], remap = new Uint32Array(m.v.length / 3), i;
      for (i = 0; i < m.v.length; i += 3) {
        var kx = Math.round((m.v[i] + 1) * cells / 2), ky = Math.round((m.v[i + 1] + 1) * cells / 2), kz = Math.round((m.v[i + 2] + 1) * cells / 2);
        var key = kx + ky * 1024 + kz * 1048576, at = map.get(key);
        if (at === undefined) { at = vs.length / 3; map.set(key, at); vs.push(m.v[i], m.v[i + 1], m.v[i + 2]); }
        remap[i / 3] = at;
      }
      var fs = [], fc = m.fc ? [] : null, uv = m.uv ? [] : null, ft = m.ft ? [] : null, fa = m.fa ? [] : null;
      for (i = 0; i < m.f.length; i += 3) {
        var a = remap[m.f[i]], b = remap[m.f[i + 1]], c = remap[m.f[i + 2]];
        if (a === b || b === c || a === c) continue;
        fs.push(a, b, c);
        if (fc) fc.push(m.fc[i], m.fc[i + 1], m.fc[i + 2]);
        /* A triangle that survives keeps its own corners of the picture, so
           the picture stays where it was even though the shape is coarser. */
        if (uv) for (var q = 0; q < 6; q++) uv.push(m.uv[i * 2 + q]);
        if (ft) ft.push(m.ft[i / 3]);
        if (fa) fa.push(m.fa[i / 3]);
      }
      best = mesh(vs, fs, fc);
      if (uv) best.uv = new Float32Array(uv);
      if (ft) best.ft = new Uint8Array(ft);
      if (fa) best.fa = new Uint8Array(fa);
      if (m.imgs) best.imgs = m.imgs;
      if (fs.length / 3 <= FACE_MAX) break;
    }
    return best;
  }

  function readFile(file) {
    if (file.size > FILE_MAX) return Promise.reject(new Error('That file is bigger than 60 MB.'));
    var name = String(file.name || '').toLowerCase();
    return file.arrayBuffer().then(function (buf) {
      var m;
      if (/\.glb$/.test(name)) m = readGlb(buf);
      else if (/\.stl$/.test(name)) m = readStl(buf);
      else if (/\.obj$/.test(name)) m = readObj(new TextDecoder().decode(buf));
      else if (/\.gltf$/.test(name)) throw new Error('A .gltf comes with separate files. Export it as a single .glb and it will open.');
      else throw new Error('That kind of file is not supported. Use .glb, .obj or .stl.');
      if (!m.f.length) throw new Error('No triangles were found in that file.');
      var before = m.f.length / 3;
      m = thin(normalise(m));
      m.thinnedFrom = before > m.f.length / 3 ? before : 0;
      return decodePictures(m);
    });
  }

  /* ==========================================================================
     TEXTURES
     ==========================================================================
     Asked for: "make it possible for 3d imported or from novaclip to have
     textures".

     TWO WAYS A MODEL GETS ONE.
       - A .glb that carries its own colour pictures keeps them, each on the
         triangles it was made for. That is "From the file".
       - ANY model — imported, or one of NovaClip's own — can be given one:
         a pattern made here from numbers (checks, bricks, wood…), tinted
         with the model's colour, or a picture of your own.
     A model with no picture coordinates of its own (every built-in one, and
     every .stl) is given some: wrapped round it like a label on a ball,
     laid on from the front like a projector, or pressed on from each side
     like a stamp on a box.

     WHY A SECOND RENDERER. The one above fills triangles with one colour
     each, which is all a 2D canvas does quickly. Measured: stretching a
     picture over 3,000 triangles with the canvas's own tools took 60 to 120
     milliseconds a frame, which is a preview at ten frames a second. So a
     textured model is drawn a pixel at a time into a plain array of numbers
     — for each triangle, each pixel inside it looks up its colour in the
     picture — and the array is put on the canvas in one go. That is a few
     milliseconds, the same in every browser, and it brings a depth buffer
     with it, so surfaces that pass through each other no longer flicker.

     It draws at twice the size and is shrunk, because pixels set one at a
     time have hard stair-step edges. A machine that cannot keep up with
     that in the preview drops to once the size there; an export is always
     drawn at twice.

     WHAT IS READ FROM A FILE: the base colour picture, its repeat, and
     KHR_texture_transform's offset and scale. Not normal maps, not
     roughness, not emission — one light and one picture.
     ========================================================================== */
  var TEX_MAX = 512;           /* a picture's longest side, in the renderer */
  var TEX_SLOTS = 16;          /* pictures kept from one file */
  var PATTERNS = [['checks', 'Checks'], ['stripes', 'Stripes'], ['dots', 'Dots'], ['bricks', 'Bricks'],
                  ['wood', 'Wood'], ['marble', 'Marble'], ['camo', 'Camo'], ['rainbow', 'Rainbow']];
  function isPattern(k) { for (var i = 0; i < PATTERNS.length; i++) if (PATTERNS[i][0] === k) return true; return false; }

  /* Sides are powers of two, so "wrap round" is one AND instead of a
     division for every pixel. The picture is stretched to fit; its
     coordinates are fractions of its size, so nothing moves. */
  function pow2(n) { var p = 16; while (p < n && p < TEX_MAX) p *= 2; return p; }
  function texFrom(src, sw, sh) {
    var w = pow2(sw || 1), h = pow2(sh || 1);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(src, 0, 0, w, h);
    var d = g.getImageData(0, 0, w, h);
    return { w: w, h: h, px: new Uint32Array(d.data.buffer.slice(0)), cut: false };
  }
  /* The average of a picture where it is not a hole. Worked out once. */
  function solidColour(t) {
    if (t.avg !== undefined) return t.avg;
    var r = 0, g = 0, b = 0, n = 0, px = t.px, step = Math.max(1, (px.length / 4096) | 0);
    for (var i = 0; i < px.length; i += step) { var q = px[i]; if ((q >>> 24) >= 110) { r += q & 255; g += (q >> 8) & 255; b += (q >> 16) & 255; n++; } }
    return (t.avg = n ? ((0xFF000000 | (Math.round(b / n) << 16) | (Math.round(g / n) << 8) | Math.round(r / n)) >>> 0) : 0xFF808080);
  }
  function decodeBytes(bytes, mime) {
    try {
      var blob = new Blob([bytes], { type: mime || 'image/png' });
      if (typeof createImageBitmap === 'function') {
        return createImageBitmap(blob).then(function (bm) {
          var t = texFrom(bm, bm.width, bm.height);
          try { bm.close(); } catch (e) {}
          return t;
        }, function () { return null; });
      }
      return new Promise(function (res) {
        var url = URL.createObjectURL(blob), im = new Image();
        im.onload = function () { var t = null; try { t = texFrom(im, im.naturalWidth, im.naturalHeight); } catch (e) {} URL.revokeObjectURL(url); res(t); };
        im.onerror = function () { URL.revokeObjectURL(url); res(null); };
        im.src = url;
      });
    } catch (e) { return Promise.resolve(null); }
  }
  /* After a file is read: turn the pictures it carried into ones the
     renderer can use. A picture that will not open takes its triangles back
     to their flat colour rather than taking the model down. */
  function decodePictures(m) {
    var imgs = m.imgs; delete m.imgs;
    if (!imgs || !imgs.length || !m.ft || !m.uv) { m.ft = null; m.tex = null; return Promise.resolve(m); }
    return Promise.all(imgs.map(function (im) { return decodeBytes(im.bytes, im.mime); })).then(function (list) {
      var ok = false, nf = m.f.length / 3, i;
      for (i = 0; i < list.length; i++) if (list[i]) { list[i].cut = !!imgs[i].cut; ok = true; }
      for (i = 0; i < nf; i++) {
        var s = m.ft[i];
        if (s === 255) continue;
        var t = list[s];
        if (!t) { m.ft[i] = 255; continue; }
        /* What the triangle looks like with textures switched off: the
           colour in the middle of its piece of the picture. */
        if (m.fc) {
          var u = (m.uv[i * 6] + m.uv[i * 6 + 2] + m.uv[i * 6 + 4]) / 3, v = (m.uv[i * 6 + 1] + m.uv[i * 6 + 3] + m.uv[i * 6 + 5]) / 3;
          var px = t.px[((((v + 64) * t.h) | 0) & (t.h - 1)) * t.w + ((((u + 64) * t.w) | 0) & (t.w - 1))];
          /* The middle of a leaf's card is often the gap between two leaves,
             and a gap has no colour: it read as black. Then the picture's
             colour where it has any. */
          if (t.cut && (px >>> 24) < 110) px = solidColour(t);
          m.fc[i * 3] = px & 255; m.fc[i * 3 + 1] = (px >> 8) & 255; m.fc[i * 3 + 2] = (px >> 16) & 255;
        }
      }
      if (!ok) { m.ft = null; m.tex = null; return m; }
      m.tex = list;
      return m;
    });
  }

  /* ---- patterns, made from the model's colour --------------------------- */
  var patCache = {}, patCount = 0;
  function mixRgb(a, b, k) { return [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)]; }
  function cssRgb(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function pattern(kind, color) {
    var key = kind + '|' + color;
    if (patCache[key]) return patCache[key];
    var S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    var g = c.getContext('2d', { willReadFrequently: true });
    var main = hexRgb(color), light = mixRgb(main, [255, 255, 255], .74), dark = mixRgb(main, [0, 0, 0], .55);
    var seed = 12345, rnd = function () { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    var x, y, i;
    if (kind === 'checks') {
      for (y = 0; y < 8; y++) for (x = 0; x < 8; x++) { g.fillStyle = cssRgb((x + y) % 2 ? light : main); g.fillRect(x * 32, y * 32, 32, 32); }
    } else if (kind === 'stripes') {
      g.fillStyle = cssRgb(light); g.fillRect(0, 0, S, S);
      g.fillStyle = cssRgb(main); for (x = 0; x < S; x += 64) g.fillRect(x, 0, 32, S);
    } else if (kind === 'dots') {
      g.fillStyle = cssRgb(main); g.fillRect(0, 0, S, S);
      g.fillStyle = cssRgb(light);
      for (y = 0; y <= 4; y++) for (x = 0; x <= 4; x++) {
        g.beginPath(); g.arc(x * 64 + (y % 2 ? 32 : 0), y * 64, 15, 0, TAU); g.fill();
        if (y % 2) { g.beginPath(); g.arc(x * 64 + 32 - S, y * 64, 15, 0, TAU); g.fill(); }
      }
    } else if (kind === 'bricks') {
      g.fillStyle = cssRgb(light); g.fillRect(0, 0, S, S);
      for (y = 0; y < 8; y++) for (x = -1; x < 4; x++) {
        g.fillStyle = cssRgb(mixRgb(main, dark, rnd() * .45));
        var bx = x * 64 + (y % 2 ? 32 : 0);
        g.fillRect(bx + 2, y * 32 + 2, 60, 28);
        if (bx + 64 > S) g.fillRect(bx + 2 - S, y * 32 + 2, 60, 28);
      }
    } else if (kind === 'wood') {
      g.fillStyle = cssRgb(mixRgb(main, light, .35)); g.fillRect(0, 0, S, S);
      for (i = 0; i < 32; i++) {
        var y0 = i * 8 + rnd() * 3, amp = 2 + rnd() * 5, ph = rnd() * TAU, k = 1 + Math.floor(rnd() * 3);
        g.strokeStyle = 'rgba(' + dark[0] + ',' + dark[1] + ',' + dark[2] + ',' + (.18 + rnd() * .3).toFixed(2) + ')';
        g.lineWidth = 1 + rnd() * 2.2; g.beginPath();
        for (x = 0; x <= S; x += 4) { var yy = y0 + Math.sin(x / S * TAU * k + ph) * amp; if (x) g.lineTo(x, yy); else g.moveTo(x, yy); }
        g.stroke();
      }
    } else if (kind === 'marble' || kind === 'camo') {
      var img = g.createImageData(S, S), d = img.data;
      for (y = 0; y < S; y++) for (x = 0; x < S; x++) {
        /* whole-number frequencies, so the square repeats without a seam */
        var a = x / S * TAU, b = y / S * TAU;
        var n = Math.sin(a * 2 + Math.sin(b * 3) * 1.6) + Math.sin(b * 2 + Math.sin(a * 2) * 1.9) * .8 + Math.sin(a * 5 + b * 4) * .35 + Math.sin(b * 7 - a * 3) * .2;
        var col;
        if (kind === 'marble') { var v = Math.abs(Math.sin(n * 2.2)); col = mixRgb(light, main, Math.pow(1 - v, 3)); }
        else col = n > .75 ? dark : n > -.2 ? main : n > -1.05 ? mixRgb(main, light, .55) : mixRgb(dark, main, .35);
        var o = (y * S + x) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    } else {                                           /* rainbow */
      for (x = 0; x < S; x++) { g.fillStyle = 'hsl(' + (x / S * 360).toFixed(1) + ',88%,58%)'; g.fillRect(x, 0, 1, S); }
    }
    if (++patCount > 40) { patCache = {}; patCount = 1; }
    return (patCache[key] = texFrom(c, S, S));
  }

  /* ---- where each corner sits on a picture the model was not made for ---- */
  function uvFor(M, wrap) {
    var m = M.mesh;
    if (wrap === 'own' && m.uv) return m.uv;
    if (wrap === 'own') wrap = 'around';
    if (M.uvw && M.uvw.wrap === wrap) return M.uvw.uv;
    var f = m.f, v = m.v, nf = f.length / 3, uv = new Float32Array(nf * 6), i, k;
    for (i = 0; i < nf; i++) {
      var ia = f[i * 3] * 3, ib = f[i * 3 + 1] * 3, ic = f[i * 3 + 2] * 3, o = i * 6, ids = [ia, ib, ic];
      if (wrap === 'front') {
        for (k = 0; k < 3; k++) { uv[o + k * 2] = v[ids[k]] * .5 + .5; uv[o + k * 2 + 1] = .5 - v[ids[k] + 1] * .5; }
      } else if (wrap === 'box') {
        var ux = v[ib] - v[ia], uy = v[ib + 1] - v[ia + 1], uz = v[ib + 2] - v[ia + 2], wx = v[ic] - v[ia], wy = v[ic + 1] - v[ia + 1], wz = v[ic + 2] - v[ia + 2];
        var nx = Math.abs(uy * wz - uz * wy), ny = Math.abs(uz * wx - ux * wz), nz = Math.abs(ux * wy - uy * wx);
        for (k = 0; k < 3; k++) {
          var p = ids[k];
          if (nx >= ny && nx >= nz) { uv[o + k * 2] = v[p + 2] * .5 + .5; uv[o + k * 2 + 1] = .5 - v[p + 1] * .5; }
          else if (ny >= nz) { uv[o + k * 2] = v[p] * .5 + .5; uv[o + k * 2 + 1] = v[p + 2] * .5 + .5; }
          else { uv[o + k * 2] = v[p] * .5 + .5; uv[o + k * 2 + 1] = .5 - v[p + 1] * .5; }
        }
      } else {                                         /* round it, like a label on a ball */
        var lo = 9, hi = -9;
        for (k = 0; k < 3; k++) {
          var q = ids[k], r = Math.sqrt(v[q] * v[q] + v[q + 1] * v[q + 1] + v[q + 2] * v[q + 2]) || 1;
          var u = Math.atan2(v[q], v[q + 2]) / TAU + .5;
          uv[o + k * 2] = u; uv[o + k * 2 + 1] = .5 - Math.asin(Math.max(-1, Math.min(1, v[q + 1] / r))) / Math.PI;
          if (u < lo) lo = u; if (u > hi) hi = u;
        }
        /* A triangle that straddles the back seam has corners at 0.98 and
           0.02; drawn as given, the whole picture is squeezed backwards
           across it. Lifting the low ones past 1 lets it carry on round. */
        if (hi - lo > .5) for (k = 0; k < 3; k++) if (uv[o + k * 2] < .5) uv[o + k * 2] += 1;
      }
    }
    M.uvw = { wrap: wrap, uv: uv };
    return uv;
  }
  /* WHICH WAY, WHEN NOBODY HAS SAID. Round a ball is right for a ball and
     wrong for a box: on a cube, whose sides are two big triangles each, the
     curve of "round" is drawn with straight lines across a whole side and
     the bricks come out bent. So a model made mostly of flat sides that
     face straight up, down or outwards gets the picture pressed on from
     each side, and anything rounder has it wrapped. Measured by how much of
     its surface faces along an axis. */
  function autoWrap(M) {
    if (M.auto) return M.auto;
    var m = M.mesh, f = m.f, v = m.v, nf = f.length / 3, flat = 0, all = 0;
    for (var i = 0; i < nf; i++) {
      var a = f[i * 3] * 3, b = f[i * 3 + 1] * 3, c = f[i * 3 + 2] * 3;
      var ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
      var nx = Math.abs(uy * wz - uz * wy), ny = Math.abs(uz * wx - ux * wz), nz = Math.abs(ux * wy - uy * wx);
      var len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      all += len;
      if (Math.max(nx, ny, nz) > len * .96) flat += len;
    }
    return (M.auto = all > 0 && flat / all > .6 ? 'box' : 'around');
  }
  function wrapOf(M) { var s = M.spec; return s.wrap || (M.mesh.uv ? 'own' : autoWrap(M)); }
  /* What is to be drawn on this model now, or null for flat colours. */
  function activeTex(M) {
    var s = M.spec, m = M.mesh, kind = s.tex || 'none';
    if (s.style === 'wire') return null;
    /* Pictures off, on a model whose pictures have holes in them (leaves, a
       fence): the holes are still holes. Each card was drawn whole, a tree
       of squares. And glass needs the pixel renderer to be seen through. */
    if (kind === 'none') {
      var holes = !!(m.tex && m.ft && m.uv && m.tex.some(function (t) { return t && t.cut; }));
      if (holes) return { list: m.tex, ft: m.ft, uv: m.uv, tile: 1, holes: true };
      return m.fa ? { list: [], ft: null, uv: null, tile: 1, flat: true } : null;
    }
    if (kind === 'file') {
      if (!(m.tex && m.tex.length && m.uv && m.ft)) return null;
      return { list: m.tex, ft: m.ft, uv: m.uv, tile: 1 };
    }
    var one = kind === 'pic' ? picOf(M) : isPattern(kind) ? pattern(kind, s.color) : null;
    if (!one) return null;
    return { list: [one], ft: null, uv: uvFor(M, wrapOf(M)), tile: s.tile > 1 ? s.tile : 1 };
  }

  /* ---- the pixel renderer ------------------------------------------------ */
  var SW = {};                 /* scale -> { n, canvas, ctx, img, u32, zb } shared by every model */
  var ssPreview = 2, slowRuns = 0;
  function swFor(ss) {
    if (SW[ss]) return SW[ss];
    var n = SIZE * ss, c = document.createElement('canvas'); c.width = c.height = n;
    var g = c.getContext('2d', { willReadFrequently: true }), img = g.createImageData(n, n);
    return (SW[ss] = { n: n, canvas: c, ctx: g, img: img, u32: new Uint32Array(img.data.buffer), zb: new Float32Array(n * n) });
  }
  function exportingNow() { try { return !!(window.NC_AWAKE && window.NC_AWAKE.exporting()); } catch (e) { return false; } }
  function renderTex(M, T) {
    var t0 = (window.performance && performance.now) ? performance.now() : 0;
    var exp = exportingNow(), ss = exp ? 2 : ssPreview, B = swFor(ss), n = B.n, u32 = B.u32, zb = B.zb;
    u32.fill(0); zb.fill(-1e9);
    var m = M.mesh, s = M.spec, f = m.f, tv = M.tv, rv = M.rv, nf = f.length / 3, uv = T.uv, ft = T.ft, list = T.list, tile = T.tile;
    var base = hexRgb(s.color), own = s.own && m.fc, fc = m.fc;
    var lx = -.42, ly = .62, lz = .66, EPS = -1e-4;
    /* SOLID FIRST, THEN THE GLASS, FAR TO NEAR. Glass is laid over what is
       already there and leaves the depth alone, so the thing behind a window
       is still there to be seen through the next one. */
    var fa = m.fa || null, holesOnly = !!T.holes, flatOnly = !!T.flat, order = null, glass = [];
    if (fa) {
      for (var gi = 0; gi < nf; gi++) if (fa[gi] < 250) glass.push(gi);
      if (glass.length) {
        glass.sort(function (p, q) { return (tv[f[p * 3] * 3 + 2] + tv[f[p * 3 + 1] * 3 + 2] + tv[f[p * 3 + 2] * 3 + 2]) - (tv[f[q * 3] * 3 + 2] + tv[f[q * 3 + 1] * 3 + 2] + tv[f[q * 3 + 2] * 3 + 2]); });
        order = new Uint32Array(nf); var on = 0;
        for (gi = 0; gi < nf; gi++) if (fa[gi] >= 250) order[on++] = gi;
        for (gi = 0; gi < glass.length; gi++) order[on++] = glass[gi];
      }
    }
    for (var oi = 0; oi < nf; oi++) {
      var fi = order ? order[oi] : oi, al = fa && fa[fi] < 250 ? fa[fi] : 255, ia, da, oa;
      var a = f[fi * 3] * 3, b = f[fi * 3 + 1] * 3, c = f[fi * 3 + 2] * 3;
      var ax = tv[a] * ss, ay = tv[a + 1] * ss, az = tv[a + 2], bx = tv[b] * ss, by = tv[b + 1] * ss, bz = tv[b + 2], cx = tv[c] * ss, cy = tv[c + 1] * ss, cz = tv[c + 2];
      var area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
      if (area > -1e-7 && area < 1e-7) continue;
      var minx = Math.max(0, Math.floor(Math.min(ax, bx, cx))), maxx = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx)));
      var miny = Math.max(0, Math.floor(Math.min(ay, by, cy))), maxy = Math.min(n - 1, Math.ceil(Math.max(ay, by, cy)));
      if (minx > maxx || miny > maxy) continue;
      /* the light, exactly as the flat renderer works it out */
      var ux = rv[b] - rv[a], uy = rv[b + 1] - rv[a + 1], uz = rv[b + 2] - rv[a + 2], wx = rv[c] - rv[a], wy = rv[c + 1] - rv[a + 1], wz = rv[c + 2] - rv[a + 2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      var d = Math.abs((nx * lx + ny * ly + nz * lz) / nl), lit = .34 + .66 * d, sh = Math.pow(d, 22) * .3 * 255;
      var tex = flatOnly ? null : ft ? (ft[fi] === 255 ? null : list[ft[fi]]) : list[0];
      if (holesOnly && tex && !tex.cut) tex = null;        /* no holes in this one: its flat colour */
      var inv = 1 / area;
      /* how much of corner A and corner B a pixel is, and how that changes a
         pixel to the right */
      var d0x = (by - cy) * inv, d0y = (cx - bx) * inv, d1x = (cy - ay) * inv, d1y = (ax - cx) * inv;
      var px0 = minx + .5, py0 = miny + .5;
      var w0r = ((bx - px0) * (cy - py0) - (cx - px0) * (by - py0)) * inv, w1r = ((cx - px0) * (ay - py0) - (ax - px0) * (cy - py0)) * inv;
      var x, y, w0, w1, w2, z, at, r, g, bl, dst;
      var col = own ? [fc[fi * 3], fc[fi * 3 + 1], fc[fi * 3 + 2]] : base;
      var fr = Math.min(255, col[0] * lit + sh) | 0, fg = Math.min(255, col[1] * lit + sh) | 0, fb = Math.min(255, col[2] * lit + sh) | 0;
      if (!tex) {
        r = fr; g = fg; bl = fb;
        var flat = (0xFF000000 | (bl << 16) | (g << 8) | r) >>> 0;
        for (y = miny; y <= maxy; y++, w0r += d0y, w1r += d1y) {
          w0 = w0r; w1 = w1r; at = y * n + minx;
          for (x = minx; x <= maxx; x++, w0 += d0x, w1 += d1x, at++) {
            w2 = 1 - w0 - w1;
            if (w0 < EPS || w1 < EPS || w2 < EPS) continue;
            z = w0 * az + w1 * bz + w2 * cz;
            if (z <= zb[at]) continue;
            if (al === 255) { zb[at] = z; u32[at] = flat; continue; }
            /* glass over what is there, which may be nothing at all */
            dst = u32[at]; da = (dst >>> 24) * (255 - al) / 255; oa = al + da;
            u32[at] = ((Math.round(oa) << 24) | (((bl * al + ((dst >> 16) & 255) * da) / oa) << 16) | (((g * al + ((dst >> 8) & 255) * da) / oa) << 8) | ((r * al + (dst & 255) * da) / oa)) >>> 0;
          }
        }
        continue;
      }
      var o = fi * 6, tw = tex.w, th = tex.h, mw = tw - 1, mh = th - 1, tp = tex.px, cut = tex.cut;
      var u0 = (uv[o] * tile + 64) * tw, v0 = (uv[o + 1] * tile + 64) * th, u1 = (uv[o + 2] * tile + 64) * tw, v1 = (uv[o + 3] * tile + 64) * th, u2 = (uv[o + 4] * tile + 64) * tw, v2 = (uv[o + 5] * tile + 64) * th;
      for (y = miny; y <= maxy; y++, w0r += d0y, w1r += d1y) {
        w0 = w0r; w1 = w1r; at = y * n + minx;
        for (x = minx; x <= maxx; x++, w0 += d0x, w1 += d1x, at++) {
          w2 = 1 - w0 - w1;
          if (w0 < EPS || w1 < EPS || w2 < EPS) continue;
          z = w0 * az + w1 * bz + w2 * cz;
          if (z <= zb[at]) continue;
          var t = tp[(((w0 * v0 + w1 * v1 + w2 * v2) | 0) & mh) * tw + (((w0 * u0 + w1 * u1 + w2 * u2) | 0) & mw)];
          if (cut && (t >>> 24) < 110) continue;        /* a hole in the picture is a hole in the model */
          if (holesOnly) { r = fr; g = fg; bl = fb; }
          else { r = (t & 255) * lit + sh; g = ((t >> 8) & 255) * lit + sh; bl = ((t >> 16) & 255) * lit + sh; r = r > 255 ? 255 : r | 0; g = g > 255 ? 255 : g | 0; bl = bl > 255 ? 255 : bl | 0; }
          if (al === 255) { zb[at] = z; u32[at] = (0xFF000000 | (bl << 16) | (g << 8) | r) >>> 0; continue; }
          dst = u32[at]; da = (dst >>> 24) * (255 - al) / 255; oa = al + da;
          u32[at] = ((Math.round(oa) << 24) | (((bl * al + ((dst >> 16) & 255) * da) / oa) << 16) | (((g * al + ((dst >> 8) & 255) * da) / oa) << 8) | ((r * al + (dst & 255) * da) / oa)) >>> 0;
        }
      }
    }
    var G = M.ctx;
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.clearRect(0, 0, SIZE, SIZE);
    if (ss === 1) G.putImageData(B.img, 0, 0);
    else {
      B.ctx.putImageData(B.img, 0, 0);
      G.imageSmoothingEnabled = true; try { G.imageSmoothingQuality = 'high'; } catch (e) {}
      G.drawImage(B.canvas, 0, 0, SIZE, SIZE);
    }
    /* A preview that cannot keep up at twice the size stops trying to. Three
       slow frames running, so one hiccup does not decide it. */
    if (!exp && ss === 2 && t0) {
      if (performance.now() - t0 > 22) { if (++slowRuns >= 3) ssPreview = 1; } else slowRuns = 0;
    }
  }

  /* ==========================================================================
     DRAWING ONE
     ========================================================================== */
  var DEF = { color: '#7C5CFF', style: 'solid', spin: 40, tilt: 18, zoom: 1, own: true, tex: 'none', tile: 1 };

  function hexRgb(h) {
    var n = parseInt(String(h || '#7C5CFF').replace('#', ''), 16) || 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function makeModel(spec, m) {
    var c = document.createElement('canvas');
    c.width = c.height = SIZE;
    var nf = m.f.length / 3;
    return { spec: spec, base: spec, mesh: m, canvas: c, ctx: c.getContext('2d'), key: '',
             tv: new Float32Array(m.v.length), rv: new Float32Array(m.v.length),
             z: new Float32Array(nf), order: new Uint32Array(nf) };
  }
  function render(M, t) {
    var s = M.spec, m = M.mesh;
    var ry = ((s.spin || 0) * t + (s.turn || 0)) * Math.PI / 180, rx = ((s.tilt || 0) + (s.tumble || 0) * t) * Math.PI / 180;
    var key = ry.toFixed(3) + '|' + rx.toFixed(3) + '|' + s.color + '|' + s.style + '|' + s.zoom + '|' + (s.own ? 1 : 0) +
              '|' + (s.tex || 'none') + '|' + (s.wrap || '') + '|' + (s.tile || 1) + '|' + (s.tex === 'pic' ? (s.pic || '') + (picOf(M) ? 1 : 0) : 0) + '|' + (exportingNow() ? 'x' : ssPreview);
    if (key === M.key) return;
    M.key = key;
    var g = M.ctx, v = m.v, tv = M.tv, rv = M.rv, f = m.f, nf = f.length / 3, i;
    var cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    var cam = 3.4, scale = SIZE * .43 * (s.zoom || 1) * cam / (cam + .001), half = SIZE / 2;
    for (i = 0; i < v.length; i += 3) {
      var x = v[i] * cy + v[i + 2] * sy, z = -v[i] * sy + v[i + 2] * cy, y = v[i + 1];
      var y2 = y * cx - z * sx, z2 = y * sx + z * cx;
      var p = cam / (cam - z2);                       /* nearer is bigger */
      tv[i] = half + x * p * scale * .78; tv[i + 1] = half - y2 * p * scale * .78; tv[i + 2] = z2;
      /* The corner as turned, before "nearer is bigger" is applied — what
         the light is worked out from. See the note at the normal below. */
      rv[i] = x; rv[i + 1] = y2; rv[i + 2] = z2;
    }
    /* A picture on it: the pixel renderer takes it from here (see TEXTURES). */
    var T = activeTex(M);
    if (T) { renderTex(M, T); return; }
    for (i = 0; i < nf; i++) { M.z[i] = tv[f[i * 3] * 3 + 2] + tv[f[i * 3 + 1] * 3 + 2] + tv[f[i * 3 + 2] * 3 + 2]; M.order[i] = i; }
    var zz = M.z;
    Array.prototype.sort.call(M.order, function (a, b) { return zz[a] - zz[b]; });   /* far first */

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, SIZE, SIZE);
    var base = hexRgb(s.color), wire = s.style === 'wire', own = s.own && m.fc;
    g.lineJoin = 'round';
    if (wire) { g.strokeStyle = s.color; g.lineWidth = 1.6; g.beginPath(); }
    /* one light, up and to the left of the camera */
    var lx = -.42, ly = .62, lz = .66;
    for (var k = 0; k < nf; k++) {
      var fi = M.order[k], a = f[fi * 3] * 3, b = f[fi * 3 + 1] * 3, c = f[fi * 3 + 2] * 3;
      var ax = tv[a], ay = tv[a + 1], bx = tv[b], by = tv[b + 1], qx = tv[c], qy = tv[c + 1];
      if (wire) { g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(qx, qy); g.lineTo(ax, ay); continue; }
      /* THE FACE'S NORMAL, FROM ITS CORNERS AS TURNED — NOT AS DRAWN. It used
         to be taken from the corners on screen, after nearer-is-bigger had
         been applied to x and y and not to z. That bends a flat face very
         slightly, differently for each of its two triangles, so the two
         halves of a cube's side were lit a shade apart and every square
         face had a diagonal line across it. Plain to see once there was a
         picture on the face; it had been there all along. */
      var ux = rv[b] - rv[a], uy = rv[b + 1] - rv[a + 1], uz = rv[b + 2] - rv[a + 2], wx = rv[c] - rv[a], wy = rv[c + 1] - rv[a + 1], wz = rv[c + 2] - rv[a + 2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      /* Either side lit: a file's triangles are wound whichever way its
         author's tool felt like, and a model that is black from one side is
         worse than one that is lit from both. */
      var d = Math.abs((nx * lx + ny * ly + nz * lz) / nl);
      var lit = .34 + .66 * d, shine = Math.pow(d, 22) * .3;
      var col = own ? [m.fc[fi * 3], m.fc[fi * 3 + 1], m.fc[fi * 3 + 2]] : base;
      var r = Math.min(255, col[0] * lit + 255 * shine) | 0, gg = Math.min(255, col[1] * lit + 255 * shine) | 0, bb = Math.min(255, col[2] * lit + 255 * shine) | 0;
      var css = 'rgb(' + r + ',' + gg + ',' + bb + ')';
      g.fillStyle = css; g.strokeStyle = css; g.lineWidth = .8;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(qx, qy); g.closePath();
      g.fill(); g.stroke();                           /* the stroke closes the hairline between neighbours */
    }
    if (wire) g.stroke();
  }

  /* ==========================================================================
     STANDING BEHIND drawImage
     ========================================================================== */
  function frameTime() {
    var t = window.__ncFrameT;
    if (typeof t === 'number' && isFinite(t)) return t;
    var st = state();
    return (st && st.playhead) || 0;
  }
  var P = CanvasRenderingContext2D.prototype, drawImage = P.drawImage;
  P.drawImage = function (img) {
    if (MODELS.size && img && img.tagName === 'IMG') {
      var M;
      if (img.__nc3dV === VERSION) M = img.__nc3d;
      else { M = MODELS.get(img.src) || null; img.__nc3d = M; img.__nc3dV = VERSION; }
      if (M) {
        try { M.spec = specOf(M, window.__ncClipNow); render(M, frameTime()); } catch (e) {}
        var a = Array.prototype.slice.call(arguments);
        a[0] = M.canvas;
        return drawImage.apply(this, a);
      }
    }
    return drawImage.apply(this, arguments);
  };

  /* ==========================================================================
     KEEPING THEM
     ========================================================================== */
  function saved() { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(id, rec) {
    try {
      var all = saved(); if (rec) all[id] = rec; else delete all[id];
      /* Not for ever. Past sixty, the oldest ones no clip is using go — the
         ids start with the time they were made, so sorted is oldest first. */
      var ids = Object.keys(all).sort();
      if (ids.length > 60) {
        var st = state(), used = {};
        if (st && st.clips) st.clips.forEach(function (c) { if (c.assetId) used[c.assetId] = 1; });
        for (var i = 0; i < ids.length && Object.keys(all).length > 60; i++) {
          if (!used[ids[i]] && ids[i] !== id) { delete all[ids[i]]; meshDrop(ids[i]); }
        }
      }
      localStorage.setItem(LS_KEY, JSON.stringify(all));
    } catch (e) {}
  }
  function meshDrop(id) {
    idb().then(function (db) { try { var os = db.transaction('mesh', 'readwrite').objectStore('mesh'); os.delete(IDBKeyRange.bound(id, id + '#pic\uffff')); } catch (e) {} }).catch(function () {});
  }
  function idb() {
    return new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('nc3d', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('mesh'); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
  }
  function meshPut(id, m) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('mesh', 'readwrite');
        /* The pictures go in as the arrays of pixels the renderer reads, so
           nothing has to be decoded again when the project is opened. */
        tx.objectStore('mesh').put({ v: m.v, f: m.f, fc: m.fc, uv: m.uv || null, ft: m.ft || null, fa: m.fa || null,
          tex: m.tex ? m.tex.map(function (t) { return t ? { w: t.w, h: t.h, px: t.px, cut: !!t.cut } : null; }) : null }, id);
        tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); };
      });
    }).catch(function () { return false; });
  }
  function meshGet(id) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction('mesh').objectStore('mesh').get(id);
        q.onsuccess = function () {
          var x = q.result; if (!x || !x.v) { res(null); return; }
          var m = { v: x.v, f: x.f, fc: x.fc || null };
          if (x.uv) m.uv = x.uv;
          if (x.fa) m.fa = x.fa;
          if (x.ft && x.tex) { m.ft = x.ft; m.tex = x.tex; }
          res(m);
        };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  /* A picture somebody put on a model. Kept beside the meshes under the
     model's id with "#pic" on the end, because a built-in model has no mesh
     record of its own to carry it. */
  function picPut(id, t, name) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('mesh', 'readwrite');
        if (t) tx.objectStore('mesh').put({ w: t.w, h: t.h, px: t.px }, id + '#pic' + name);
        else tx.objectStore('mesh').delete(id + '#pic' + name);
        tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); };
      });
    }).catch(function () { return false; });
  }
  function picGet(id, name) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction('mesh').objectStore('mesh').get(id + '#pic' + name);
        q.onsuccess = function () { var x = q.result; res(x && x.px ? { w: x.w, h: x.h, px: x.px, cut: false } : null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }
  /* The picture a model is showing now. One made before pictures had names is under ''. */
  function picOf(M) {
    var name = M.spec.pic || '', p = M.pics = M.pics || {};
    if (p[name] === undefined && M.id) wantPic(M.id, M, name);
    return p[name] || null;
  }
  function wantPic(id, M, name) {
    M.pics[name] = null;                                /* asked for once */
    picGet(id, name).then(function (t) { if (t && BY_ASSET[id] === M) { M.pics[name] = t; M.key = ''; poke(); } });
  }

  function register(assetId, url, M) {
    M.id = assetId; MODELS.set(url, M); BY_ASSET[assetId] = M; VERSION++;
  }
  /* PUT THEM BACK AFTER A RELOAD.
     The editor restores a project's clips and not its media — a video's
     blob: address dies with the page, so there is nothing for it to restore.
     A model is different: everything needed to make it again is kept here.
     So when a clip turns up pointing at one of these ids and the asset is
     not there, the asset is made again and handed to the store, and the
     clip that looked empty is a turning model once more. */
  var restoring = {};
  function assetFor(id, label, M) {
    render(M, 0);
    var url = M.canvas.toDataURL('image/png');
    register(id, url, M);
    return { id: id, name: label, kind: 'image', url: url, duration: 5,
             width: SIZE, height: SIZE, thumbnail: url, createdAt: Date.now() };
  }
  function restore() {
    var st = state(); if (!st || !st.assets || !st.clips) return;
    var all = saved(), have = {};
    st.assets.forEach(function (a) { have[a.id] = a; });
    Object.keys(all).forEach(function (id) {
      if (BY_ASSET[id] || restoring[id]) return;
      var rec = all[id], a = have[id];
      var clip = st.clips.filter(function (c) { return c.assetId === id; })[0];
      if (!a && !clip) return;                         /* not part of this project */
      var label = (a && a.name) || (clip && clip.name) || '3D';
      var finish = function (m) {
        if (!m || BY_ASSET[id]) return;
        var M = makeModel(rec.spec, m);
        if (a && a.url) { register(id, a.url, M); return; }
        try { state().addAssets([assetFor(id, label, M)]); } catch (e) {}
       
      };
      if (rec.shape && isWeb(rec.shape) && WEB.state !== 'ready') {
        /* A model from the web library, and the library is not here yet. */
        if (WEB.state !== 'failed') loadWeb().then(function () { restore(); }, function () {});
        return;
      }
      if (rec.shape) { finish(builtin(rec.shape)); return; }
      restoring[id] = true;
      meshGet(id).then(function (m) { restoring[id] = false; finish(m); });
    });
  }

  /* ==========================================================================
     PUTTING ONE ON THE TIMELINE
     ========================================================================== */
  function freeTrack(st, at, len) {
    var vts = st.tracks.filter(function (t) { return t.kind === 'video' && !t.locked; });
    /* Later video tracks are drawn later, so they are on top. Take the
       topmost one with room; failing that, the topmost one. */
    for (var i = vts.length - 1; i >= 0; i--) {
      var busy = st.clips.some(function (c) { return c.trackId === vts[i].id && c.start < at + len && c.start + c.duration > at; });
      if (!busy) return vts[i];
    }
    return vts[vts.length - 1] || null;
  }
  function add(label, m, shape) {
    var st = state();
    if (!st) { say('The editor is still loading.'); return null; }
    var spec = {}; for (var k in DEF) spec[k] = DEF[k];
    spec.own = !!m.fc;
    /* A file that brought pictures shows them. Otherwise whatever was last
       chosen with nothing selected — except "my picture", which belongs to
       the model it was put on and not to the next one. */
    spec.tex = (m.tex && m.tex.length) ? 'file' : (isPattern(DEF.tex) ? DEF.tex : 'none');
    if (spec.wrap === 'own' && !m.uv) delete spec.wrap;
    var M = makeModel(spec, m);
    render(M, 0);
    var url = M.canvas.toDataURL('image/png');
    var id = 'm3d_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    register(id, url, M);
    save(id, { shape: shape || '', spec: spec });
    if (!shape) meshPut(id, m);
    var at = st.playhead || 0, tr = freeTrack(st, at, 5);
    if (!tr) { say('There is no video track to put it on.'); return null; }
    try { if (st.pushHistory) st.pushHistory(); } catch (e) {}
    st.addAssets([{ id: id, name: '3D · ' + label, kind: 'image', url: url, duration: 5,
                    width: SIZE, height: SIZE, thumbnail: url, createdAt: Date.now() }]);
    state().addClipFromAsset(id, tr.id, at);
    var clip = state().clips.filter(function (c) { return c.assetId === id; })[0];
    if (clip) {
      try { state().updateClipTransform(clip.id, { scale: .7 }); } catch (e) {}
      try { state().selectClip(clip.id); } catch (e) {}
    }
    return M;
  }
  /* THE SETTINGS ARE THE CLIP'S. They used to be the model's, so two clips of
     one model changed together and Undo knew nothing of it. A clip that has
     none of its own yet is drawn with the ones the model was made with. */
  function specOf(M, clip) { return (clip && BY_ASSET[clip.assetId] === M && clip.nc3d) || M.base; }
  /* The model of the clip that is selected, if it is one of these. */
  function current() {
    var st = state(); if (!st || !st.selectedClipId) return null;
    var c = st.clips.filter(function (x) { return x.id === st.selectedClipId; })[0];
    var M = c && c.assetId && BY_ASSET[c.assetId]; if (!M) return null;
    M.spec = specOf(M, c);
    return { M: M, id: c.assetId, clip: c };
  }
  function change(patch) {
    var cur = current();
    if (!cur) { for (var k in patch) DEF[k] = patch[k]; return; }       /* nothing selected: the next one made */
    /* Asking for something this model does not have is not a change. */
    if (patch && patch.tex === 'file' && !(cur.M.mesh.tex && cur.M.mesh.tex.length)) {
      say('This model did not come with a picture of its own. Pick a pattern, or use your own picture.');
      poke();                                          /* so a list that was set to it goes back */
      return;
    }
    if (patch && patch.tex === 'pic' && !picOf(cur.M)) { pickPicture(); poke(); return; }
    put(cur.M, cur.clip.id, patch);
  }
  var lastPut = 0, lastWhat = '';
  function put(M, clipId, patch) {
    /* One Undo step for one change; a slider being dragged is one change. */
    var now = Date.now(), what = clipId + Object.keys(patch).join();
    if (now - lastPut > 900 || what !== lastWhat) { try { state().pushHistory(); } catch (e) {} }
    lastPut = now; lastWhat = what;
    window.__ncStore.setState({ clips: state().clips.map(function (c) {
      return c.id !== clipId ? c : Object.assign({}, c, { nc3d: Object.assign({}, specOf(M, c), patch) });
    }) });
    current(); poke();
  }
  /* ---- a picture of your own on the selected model ----------------------- */
  function setPicture(file) {
    var cur = current();
    if (!cur) { say('Select a 3D clip first, then choose the picture for it.'); return Promise.resolve(false); }
    if (!file || !/^image\//.test(String(file.type || '')) && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(String(file.name || ''))) {
      say('That is not a picture. Use a PNG, JPG or WebP.'); return Promise.resolve(false);
    }
    if (file.size > 30 * 1048576) { say('That picture is bigger than 30 MB.'); return Promise.resolve(false); }
    var M = cur.M, id = cur.id, clipId = cur.clip.id;
    return file.arrayBuffer().then(function (buf) { return decodeBytes(new Uint8Array(buf), file.type); }).then(function (t) {
      if (!t) { say('That picture could not be opened.'); return false; }
      /* a new name for a new picture: the old one is still there to undo to,
         and another clip of this model keeps its own */
      var name = Date.now().toString(36);
      picOf(M); M.pics[name] = t;
      picPut(id, t, name);
      put(M, clipId, { tex: 'pic', pic: name });
      say('Your picture is on the model. Wrap changes how it is laid on.');
      paint();
      return true;
    }, function () { say('That picture could not be opened.'); return false; });
  }
  var picInput = null;
  function pickPicture() {
    if (!current()) { say('Select a 3D clip first, then choose the picture for it.'); return; }
    if (!picInput) {
      picInput = document.createElement('input'); picInput.type = 'file'; picInput.accept = 'image/*';
      picInput.style.display = 'none'; picInput.setAttribute('aria-label', 'Picture to put on the 3D model');
      picInput.onchange = function () { var f = picInput.files && picInput.files[0]; picInput.value = ''; if (f) setPicture(f); };
      document.body.appendChild(picInput);
    }
    picInput.click();
  }
  /* What the Texture list offers for the model that is selected. */
  function textureChoices() {
    var cur = current(), out = [['None', 'none']];
    if (cur && cur.M.mesh.tex && cur.M.mesh.tex.length) out.push(['From the file', 'file']);
    PATTERNS.forEach(function (p) { out.push([p[1], p[0]]); });
    out.push([cur && picOf(cur.M) ? 'My picture' : 'My picture…', 'pic']);
    return out;
  }

  /* The preview only redraws when something in the store changes. */
  function poke() {
    try { var st = state(); st.setPlayhead((st.playhead || 0) + 1e-6); st.setPlayhead(Math.max(0, (st.playhead || 0))); } catch (e) {}
  }

  /* ==========================================================================
     THE PANEL
     ========================================================================== */
  var panel = null, pill = null;
  var CSS = [
    '.nc3d-btn{position:fixed;left:-9999px;top:-9999px}',
    '.nc3d{position:fixed;left:84px;top:112px;width:304px;max-height:calc(100vh - 140px);overflow:auto;z-index:10000;',
      'background:rgba(17,19,30,.96);color:#E6E9F2;border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 18px 50px rgba(0,0,0,.45);padding:14px;font:500 13px/1.4 Inter,system-ui,sans-serif}',
    '.nc3d h4{margin:0 0 2px;font:800 15px/1.2 Inter,system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center}',
    '.nc3d h4 button{all:unset;cursor:pointer;width:26px;height:26px;border-radius:8px;text-align:center;font-size:16px;color:inherit}',
    '.nc3d h4 button:hover{background:rgba(255,255,255,.1)}',
    '.nc3d p{margin:0 0 10px;color:#A8B0C6;font-size:12px}',
    '.nc3d .shapes{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px}',
    '.nc3d .src{margin:6px 2px 10px;font-size:11px;color:#A8B0C6}',
    '.nc3d .grp{margin:8px 2px 5px;font:800 10px/1 system-ui;letter-spacing:.09em;text-transform:uppercase;color:#A8B0C6}',
    'html[data-theme="light"] .nc3d .grp{color:#4A556B}',
    '.nc3d .shapes button{all:unset;cursor:pointer;border-radius:10px;border:1px solid rgba(255,255,255,.12);padding:4px 2px 5px;',
      'text-align:center;font:600 10px/1.2 system-ui;color:#C9D0E2;background:rgba(255,255,255,.04)}',
    '.nc3d .shapes button:hover,.nc3d .shapes button:focus-visible{border-color:#00E5FF;color:#fff}',
    '.nc3d .shapes canvas{display:block;width:52px;height:52px;margin:0 auto 2px}',
    '.nc3d .file{display:block;width:100%;box-sizing:border-box;text-align:center;cursor:pointer;padding:9px;border-radius:10px;',
      'border:1px dashed rgba(255,255,255,.3);color:#E6E9F2;font-weight:700;margin-bottom:12px}',
    '.nc3d .file:hover{border-color:#00E5FF}',
    '.nc3d .row{display:flex;align-items:center;gap:8px;margin:7px 0}',
    '.nc3d .row label{width:52px;color:#A8B0C6;font-size:12px;flex:none}',
    '.nc3d .row input[type=range]{flex:1;min-width:0}',
    '.nc3d .row input[type=color]{width:38px;height:28px;padding:0;border:0;background:none;cursor:pointer}',
    '.nc3d .seg{display:flex;gap:4px;flex:1}',
    '.nc3d .seg button{all:unset;cursor:pointer;flex:1;text-align:center;padding:5px 0;border-radius:8px;font:700 11px/1 system-ui;',
      'border:1px solid rgba(255,255,255,.14);color:#C9D0E2}',
    '.nc3d .seg button.on{background:#5B3FD6;border-color:#7C5CFF;color:#fff}',
    '.nc3d .row select{flex:1;min-width:0;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:inherit;font:600 12px/1 system-ui;padding:0 6px}',
    '.nc3d .row select option{color:#1B2233}',
    '.nc3d .row button.pic{all:unset;cursor:pointer;flex:none;padding:6px 9px;border-radius:8px;border:1px solid rgba(255,255,255,.18);font:700 11px/1 system-ui;color:#C9D0E2}',
    '.nc3d .row button.pic:hover{border-color:#00E5FF}',
    'html[data-theme="light"] .nc3d .row select{border-color:rgba(15,23,42,.22);background:rgba(15,23,42,.03)}',
    'html[data-theme="light"] .nc3d .row button.pic{color:#2B3447;border-color:rgba(15,23,42,.22)}',
    '.nc3d .who{margin:10px 0 2px;padding:7px 9px;border-radius:9px;background:rgba(255,255,255,.06);font-size:12px;color:#C9D0E2}',
    '.nc3d .msg{min-height:16px;margin-top:8px;font-size:12px;color:#7DE3F4}',
    'html[data-theme="light"] .nc3d{background:rgba(255,255,255,.98);color:#1B2233;border-color:rgba(15,23,42,.16)}',
    'html[data-theme="light"] .nc3d p,html[data-theme="light"] .nc3d .row label{color:#4A556B}',
    'html[data-theme="light"] .nc3d .shapes button{color:#2B3447;border-color:rgba(15,23,42,.18);background:rgba(15,23,42,.03)}',
    'html[data-theme="light"] .nc3d .file{color:#1B2233;border-color:rgba(15,23,42,.35)}',
    'html[data-theme="light"] .nc3d .seg button{color:#2B3447;border-color:rgba(15,23,42,.2)}',
    'html[data-theme="light"] .nc3d .seg button.on{color:#fff}',
    'html[data-theme="light"] .nc3d .who{background:rgba(15,23,42,.06);color:#2B3447}',
    'html[data-theme="light"] .nc3d .msg{color:#0B7285}',
    '@media (max-width:640px){.nc3d{left:8px;right:8px;width:auto;top:auto;bottom:8px;max-height:62vh}}'
  ].join('');

  function say(text) { var m = panel && panel.querySelector('.msg'); if (m) m.textContent = text || ''; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function seg(row, options, get, set) {
    var box = el('div', 'seg');
    options.forEach(function (o) {
      var b = el('button', '', o[0]); b.type = 'button';
      b.onclick = function () { set(o[1]); paint(); };
      b.__v = o[1]; box.appendChild(b);
    });
    box.__get = get; row.appendChild(box);
    return box;
  }
  var segs = [], inputs = {};
  function paint() {
    if (!panel) return;
    var cur = current(), s = cur ? cur.M.spec : DEF;
    segs.forEach(function (b) { var v = b.__get(s); Array.prototype.forEach.call(b.children, function (c) { c.classList.toggle('on', c.__v === v); }); });
    if (inputs.color) inputs.color.value = s.color;
    if (inputs.tilt) inputs.tilt.value = s.tilt;
    if (inputs.zoom) inputs.zoom.value = Math.round(s.zoom * 100);
    var who = panel.querySelector('.who');
    if (who) who.textContent = cur ? 'Changing the 3D clip you have selected.' : 'These settings are used for the next one you add. Select a 3D clip to change it.';
    if (inputs.ownRow) inputs.ownRow.style.display = cur && cur.M.mesh.fc ? '' : 'none';
    if (inputs.tex) {
      var opts = textureChoices(), tv = s.tex || 'none';
      if (inputs.tex.__sig !== JSON.stringify(opts)) {
        inputs.tex.textContent = '';
        opts.forEach(function (o) { var op = el('option', '', o[0]); op.value = o[1]; inputs.tex.appendChild(op); });
        inputs.tex.__sig = JSON.stringify(opts);
      }
      inputs.tex.value = opts.some(function (o) { return o[1] === tv; }) ? tv : 'none';
      var laid = tv !== 'none' && tv !== 'file';
      if (inputs.wrapRow) inputs.wrapRow.style.display = laid ? '' : 'none';
      if (inputs.tileRow) inputs.tileRow.style.display = laid ? '' : 'none';
      if (inputs.picBtn) inputs.picBtn.style.display = cur && tv === 'pic' ? '' : 'none';
    }
  }

  function open() {
    if (panel) { close(); return; }
    if (!document.getElementById('nc3dcss')) { var st = el('style'); st.id = 'nc3dcss'; st.textContent = CSS; document.head.appendChild(st); }
    panel = el('div', 'nc3d'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '3D models');
    var h = el('h4', '', '3D'); var x = el('button', '', '×'); x.type = 'button'; x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.onclick = close; h.appendChild(x);
    panel.appendChild(h);
    panel.appendChild(el('p', '', 'Press a shape and it goes on the video where the playhead is, turning. Then move and resize it like any clip.'));

    /* One tile. Its picture is drawn a few at a time, off the first paint:
       170 models rendered before the panel appeared was a second of nothing. */
    var toDraw = [];
    function tile(id, name, grid) {
      var b = el('button'); b.type = 'button'; b.title = 'Add: ' + name;
      var c = el('canvas'); c.width = c.height = 104;
      toDraw.push(function () {
        try {
          var bm = builtin(id); if (!bm) return;
          var M = makeModel({ color: '#8B7CFF', style: 'solid', spin: 0, turn: 28, tilt: 20, zoom: 1, own: !!bm.fc }, bm);
          render(M, 0); c.getContext('2d').drawImage(M.canvas, 0, 0, 104, 104);
        } catch (e) {}
      });
      b.appendChild(c); b.appendChild(document.createTextNode(name));
      b.onclick = function () { var m = builtin(id); if (m && add(name, m, id)) { say(name + ' added at the playhead.'); paint(); } };
      grid.appendChild(b);
    }
    function drawSome() {
      if (!panel) { toDraw = []; return; }
      var t0 = Date.now();
      while (toDraw.length && Date.now() - t0 < 10) toDraw.shift()();
      if (toDraw.length) setTimeout(drawSome, 16);
    }
    ['Basic', 'Signs'].forEach(function (G) {
      panel.appendChild(el('div', 'grp', G));
      var grid = el('div', 'shapes');
      SHAPES.forEach(function (S) { if (groupOf(S[0]) === G) tile(S[0], S[1], grid); });
      panel.appendChild(grid);
    });
    var webBox = el('div', 'web');
    panel.appendChild(webBox);
    function fillWeb() {
      if (!panel || !webBox.parentNode) return;
      webBox.textContent = '';
      WEB_GROUPS.forEach(function (G) {
        var some = WEB.list.filter(function (m) { return m.g === G; });
        if (!some.length) return;
        webBox.appendChild(el('div', 'grp', G));
        var grid = el('div', 'shapes');
        some.forEach(function (m) { tile(m.id, m.n, grid); });
        webBox.appendChild(grid);
      });
      webBox.appendChild(el('p', 'src', 'These models are from Kenney (kenney.nl) and are public domain (CC0): free for anything, no credit needed.'));
      drawSome();
    }
    if (WEB.state === 'ready') fillWeb();
    else {
      webBox.appendChild(el('p', 'src', 'Loading the model library…'));
      loadWeb().then(fillWeb, function () { if (webBox.parentNode) { webBox.textContent = ''; webBox.appendChild(el('p', 'src', 'The model library could not be loaded. Check the connection and open this panel again.')); } });
    }
    drawSome();

    var file = el('label', 'file', 'Use your own model (.glb .obj .stl)');
    var inp = el('input'); inp.type = 'file'; inp.accept = '.glb,.obj,.stl,model/gltf-binary'; inp.style.display = 'none';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.value = '';
      if (!f) return;
      say('Reading ' + f.name + '…');
      readFile(f).then(function (m) {
        var name = String(f.name).replace(/\.[^.]+$/, '').slice(0, 30);
        if (add(name, m, '')) {
          say(name + ' added' + (m.thinnedFrom ? ' — simplified from ' + m.thinnedFrom.toLocaleString() + ' to ' + (m.f.length / 3).toLocaleString() + ' triangles so it stays smooth.' : '.') +
              (m.tex && m.tex.length ? ' Its pictures are on it.' : ' It came with no picture of its own — Texture, below, puts one on.'));
          paint();
        }
      }, function (e) { say((e && e.message) || 'That file could not be read.'); });
    };
    file.appendChild(inp); panel.appendChild(file);

    panel.appendChild(el('div', 'who'));
    segs = [];
    var r1 = el('div', 'row'); r1.appendChild(el('label', '', 'Colour'));
    inputs.color = el('input'); inputs.color.type = 'color'; inputs.color.setAttribute('aria-label', 'Colour');
    inputs.color.oninput = function () { change({ color: inputs.color.value, own: false }); paint(); };
    r1.appendChild(inputs.color);
    segs.push(seg(r1, [['Solid', 'solid'], ['Wire', 'wire']], function (s) { return s.style; }, function (v) { change({ style: v }); }));
    panel.appendChild(r1);

    var r2 = el('div', 'row'); r2.appendChild(el('label', '', 'Spin'));
    segs.push(seg(r2, [['Off', 0], ['Slow', 40], ['Fast', 140], ['Back', -40]], function (s) { return s.spin; }, function (v) { change({ spin: v }); }));
    panel.appendChild(r2);

    /* Tumble: over and over, forwards. With Spin it is a model thrown in the air. */
    var r2b = el('div', 'row'); r2b.appendChild(el('label', '', 'Tumble'));
    segs.push(seg(r2b, [['Off', 0], ['Slow', 50], ['Fast', 160]], function (s) { return s.tumble || 0; }, function (v) { change({ tumble: v }); }));
    panel.appendChild(r2b);

    var r3 = el('div', 'row'); r3.appendChild(el('label', '', 'Tilt'));
    inputs.tilt = el('input'); inputs.tilt.type = 'range'; inputs.tilt.min = -80; inputs.tilt.max = 80; inputs.tilt.setAttribute('aria-label', 'Tilt');
    inputs.tilt.oninput = function () { change({ tilt: +inputs.tilt.value }); };
    r3.appendChild(inputs.tilt); panel.appendChild(r3);

    var r4 = el('div', 'row'); r4.appendChild(el('label', '', 'Size'));
    inputs.zoom = el('input'); inputs.zoom.type = 'range'; inputs.zoom.min = 30; inputs.zoom.max = 130; inputs.zoom.setAttribute('aria-label', 'Size');
    inputs.zoom.oninput = function () { change({ zoom: +inputs.zoom.value / 100 }); };
    r4.appendChild(inputs.zoom); panel.appendChild(r4);

    inputs.ownRow = el('div', 'row'); inputs.ownRow.appendChild(el('label', '', 'Colours'));
    segs.push(seg(inputs.ownRow, [['The model’s own', true], ['One colour', false]], function (s) { return !!s.own; }, function (v) { change({ own: v }); }));
    panel.appendChild(inputs.ownRow);

    /* Texture: a picture on the surface. See TEXTURES. */
    var r5 = el('div', 'row'); r5.appendChild(el('label', '', 'Texture'));
    inputs.tex = el('select'); inputs.tex.setAttribute('aria-label', 'Texture');
    inputs.tex.onchange = function () { change({ tex: inputs.tex.value }); paint(); };
    r5.appendChild(inputs.tex);
    inputs.picBtn = el('button', 'pic', 'Change…'); inputs.picBtn.type = 'button'; inputs.picBtn.title = 'Choose a different picture';
    inputs.picBtn.onclick = pickPicture;
    r5.appendChild(inputs.picBtn);
    panel.appendChild(r5);
    inputs.wrapRow = el('div', 'row'); inputs.wrapRow.appendChild(el('label', '', 'Wrap'));
    segs.push(seg(inputs.wrapRow, [['Around', 'around'], ['Front', 'front'], ['Sides', 'box'], ['Its own', 'own']],
      function (s) { var c = current(); return c ? wrapOf(c.M) : (s.wrap || 'around'); },
      function (v) { var c = current(); if (v === 'own' && c && !c.M.mesh.uv) { say('This model has no layout of its own, so Around is used.'); v = 'around'; } change({ wrap: v }); }));
    panel.appendChild(inputs.wrapRow);
    inputs.tileRow = el('div', 'row'); inputs.tileRow.appendChild(el('label', '', 'Repeat'));
    segs.push(seg(inputs.tileRow, [['1×', 1], ['2×', 2], ['4×', 4]], function (s) { return s.tile > 1 ? s.tile : 1; }, function (v) { change({ tile: v }); }));
    panel.appendChild(inputs.tileRow);

    panel.appendChild(el('div', 'msg'));
    document.body.appendChild(panel);
    paint();
    document.addEventListener('keydown', onKey);
  }
  function close() {
    if (panel && panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; segs = []; inputs = {};
    document.removeEventListener('keydown', onKey);
  }
  function onKey(e) { if (e.key === 'Escape') close(); }

  function boot() {
    if (!document.body) return setTimeout(boot, 50);
    if (!document.getElementById('nc3dcss')) { var st = el('style'); st.id = 'nc3dcss'; st.textContent = CSS; document.head.appendChild(st); }
    /* Off screen: editor-rail.js gives it its place, the way it does for
       Edits and the floating window. */
    pill = el('button', 'nc3d-btn', '3D'); pill.type = 'button'; pill.title = '3D shapes and models on your video';
    pill.onclick = open;
    document.body.appendChild(pill);
    var tries = 0, iv = setInterval(function () {
      var s = store();
      if (s && s.subscribe) {
        clearInterval(iv);
        var lastAssets = null, lastClips = null, lastSel = null;
        s.subscribe(function (st) {
          if (st.assets !== lastAssets || st.clips !== lastClips) { lastAssets = st.assets; lastClips = st.clips; restore(); }
          if (st.selectedClipId !== lastSel) { lastSel = st.selectedClipId; paint(); }
        });
        restore();
      } else if (++tries > 200) clearInterval(iv);
    }, 100);
  }

  window.NC_3D = {
    open: open, close: close, shapes: SHAPES.map(function (s) { return [s[0], s[1]]; }),
    add: function (shape) { var m = builtin(shape); return m ? !!add(shape, m, shape) : false; },
    /* the web library: a promise of its list, and its state */
    library: function () { return loadWeb(); },
    libraryState: function () { return WEB.state; },
    read: readFile,
    count: function () { return MODELS.size; },
    /* for editor-inspect.js: the selected clip's model, and changing it */
    current: current, change: change,
    /* textures: what can be chosen for the selected model, a picture of
       your own (a File), and the chooser for one */
    textures: textureChoices, setPicture: setPicture, pickPicture: pickPicture,
    wrap: function () { var c = current(); return c ? wrapOf(c.M) : 'around'; },
    /* for the tests: the model canvas of an asset, and a forced render */
    _model: function (assetId) { return BY_ASSET[assetId] || null; },
    _addMesh: function (label, m) { return add(label, m, ''); },
    _render: render
  };
  boot();
})();
