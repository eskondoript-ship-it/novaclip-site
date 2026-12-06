/* NOVACLIP — 3D MODELS ON THE VIDEO
 * ===========================================================================
 * Asked for: "make the editor work on 3d models too on the video but still
 * make it simple".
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
 *   - no textures. A model's surface colours (glTF base colours) are kept;
 *     its image maps are not. A textured character comes in as its shape,
 *     in flat colours.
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
  /* A flat outline given thickness. */
  function extrude(pts, depth) {
    var vs = [], fs = [], n = pts.length, i, cx = 0, cy = 0;
    for (i = 0; i < n; i++) { cx += pts[i][0]; cy += pts[i][1]; }
    cx /= n; cy /= n;
    for (i = 0; i < n; i++) vs.push(pts[i][0], pts[i][1], depth / 2);
    for (i = 0; i < n; i++) vs.push(pts[i][0], pts[i][1], -depth / 2);
    vs.push(cx, cy, depth / 2, cx, cy, -depth / 2);
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n;
      fs.push(2 * n, i, j);                 /* front */
      fs.push(2 * n + 1, n + j, n + i);     /* back */
      fs.push(i, n + i, j, j, n + i, n + j);/* side */
    }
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
    ['crystal', 'Crystal', function () { return lathe([[0, 1], [.42, .5], [.42, -.5], [0, -1]], 6); }]
  ];
  function builtin(id) {
    for (var i = 0; i < SHAPES.length; i++) if (SHAPES[i][0] === id) return normalise(SHAPES[i][2]());
    return null;
  }

  /* ==========================================================================
     READING MODEL FILES
     ========================================================================== */
  function readObj(text) {
    var vs = [], fs = [], lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (L.charCodeAt(0) === 118 && L.charCodeAt(1) === 32) {              /* "v " */
        var p = L.trim().split(/\s+/);
        vs.push(+p[1] || 0, +p[2] || 0, +p[3] || 0);
      } else if (L.charCodeAt(0) === 102 && L.charCodeAt(1) === 32) {       /* "f " */
        var q = L.trim().split(/\s+/), idx = [];
        for (var k = 1; k < q.length; k++) {
          var n = parseInt(q[k], 10);
          if (!n) continue;
          idx.push(n < 0 ? vs.length / 3 + n : n - 1);
        }
        for (var t = 1; t + 1 < idx.length; t++) fs.push(idx[0], idx[t], idx[t + 1]);   /* a fan */
      }
    }
    return mesh(vs, fs);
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
    var vs = [], fs = [], fc = [], anyColour = false;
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
        var idx = pr.indices != null ? accessor(pr.indices) : null, count = idx ? idx.length : pos.length / 3;
        for (var t = 0; t + 2 < count; t += 3) {
          fs.push(base + (idx ? idx[t] : t), base + (idx ? idx[t + 1] : t + 1), base + (idx ? idx[t + 2] : t + 2));
          fc.push(col[0], col[1], col[2]);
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
    return mesh(vs, fs, anyColour ? fc : null);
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
      var fs = [], fc = m.fc ? [] : null;
      for (i = 0; i < m.f.length; i += 3) {
        var a = remap[m.f[i]], b = remap[m.f[i + 1]], c = remap[m.f[i + 2]];
        if (a === b || b === c || a === c) continue;
        fs.push(a, b, c);
        if (fc) fc.push(m.fc[i], m.fc[i + 1], m.fc[i + 2]);
      }
      best = mesh(vs, fs, fc);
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
      return m;
    });
  }

  /* ==========================================================================
     DRAWING ONE
     ========================================================================== */
  var DEF = { color: '#7C5CFF', style: 'solid', spin: 40, tilt: 18, zoom: 1, own: true };

  function hexRgb(h) {
    var n = parseInt(String(h || '#7C5CFF').replace('#', ''), 16) || 0;
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function makeModel(spec, m) {
    var c = document.createElement('canvas');
    c.width = c.height = SIZE;
    var nf = m.f.length / 3;
    return { spec: spec, mesh: m, canvas: c, ctx: c.getContext('2d'), key: '',
             tv: new Float32Array(m.v.length), z: new Float32Array(nf), order: new Uint32Array(nf) };
  }
  function render(M, t) {
    var s = M.spec, m = M.mesh;
    var ry = ((s.spin || 0) * t + (s.turn || 0)) * Math.PI / 180, rx = (s.tilt || 0) * Math.PI / 180;
    var key = ry.toFixed(3) + '|' + rx.toFixed(3) + '|' + s.color + '|' + s.style + '|' + s.zoom + '|' + (s.own ? 1 : 0);
    if (key === M.key) return;
    M.key = key;
    var g = M.ctx, v = m.v, tv = M.tv, f = m.f, nf = f.length / 3, i;
    var cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    var cam = 3.4, scale = SIZE * .43 * (s.zoom || 1) * cam / (cam + .001), half = SIZE / 2;
    for (i = 0; i < v.length; i += 3) {
      var x = v[i] * cy + v[i + 2] * sy, z = -v[i] * sy + v[i + 2] * cy, y = v[i + 1];
      var y2 = y * cx - z * sx, z2 = y * sx + z * cx;
      var p = cam / (cam - z2);                       /* nearer is bigger */
      tv[i] = half + x * p * scale * .78; tv[i + 1] = half - y2 * p * scale * .78; tv[i + 2] = z2;
    }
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
      /* the face's normal, from its corners as they now stand (screen y is
         down, so it is flipped back) */
      var ux = bx - ax, uy = -(by - ay), uz = tv[b + 2] - tv[a + 2], wx = qx - ax, wy = -(qy - ay), wz = tv[c + 2] - tv[a + 2];
      /* x and y are in pixels and z is not, so z is put on the same footing */
      uz *= scale * .78; wz *= scale * .78;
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
        try { render(M, frameTime()); } catch (e) {}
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
    idb().then(function (db) { try { db.transaction('mesh', 'readwrite').objectStore('mesh').delete(id); } catch (e) {} }).catch(function () {});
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
        tx.objectStore('mesh').put({ v: m.v, f: m.f, fc: m.fc }, id);
        tx.oncomplete = function () { res(true); }; tx.onerror = function () { res(false); };
      });
    }).catch(function () { return false; });
  }
  function meshGet(id) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var q = db.transaction('mesh').objectStore('mesh').get(id);
        q.onsuccess = function () { var x = q.result; res(x ? { v: x.v, f: x.f, fc: x.fc || null } : null); };
        q.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }

  function register(assetId, url, M) {
    MODELS.set(url, M); BY_ASSET[assetId] = M; VERSION++;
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
  /* The model of the clip that is selected, if it is one of these. */
  function current() {
    var st = state(); if (!st || !st.selectedClipId) return null;
    var c = st.clips.filter(function (x) { return x.id === st.selectedClipId; })[0];
    return c && c.assetId && BY_ASSET[c.assetId] ? { M: BY_ASSET[c.assetId], id: c.assetId } : null;
  }
  function change(patch) {
    var cur = current();
    if (!cur) { for (var k in patch) DEF[k] = patch[k]; return; }       /* nothing selected: the next one made */
    for (var j in patch) cur.M.spec[j] = patch[j];
    var rec = saved()[cur.id] || { shape: '', spec: cur.M.spec };
    rec.spec = cur.M.spec; save(cur.id, rec);
    poke();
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
    '.nc3d{position:fixed;left:84px;top:112px;width:304px;max-height:calc(100vh - 140px);overflow:auto;z-index:8990;',
      'background:rgba(17,19,30,.96);color:#E6E9F2;border:1px solid rgba(255,255,255,.12);border-radius:16px;',
      'box-shadow:0 18px 50px rgba(0,0,0,.45);padding:14px;font:500 13px/1.4 Inter,system-ui,sans-serif}',
    '.nc3d h4{margin:0 0 2px;font:800 15px/1.2 Inter,system-ui,sans-serif;display:flex;justify-content:space-between;align-items:center}',
    '.nc3d h4 button{all:unset;cursor:pointer;width:26px;height:26px;border-radius:8px;text-align:center;font-size:16px;color:inherit}',
    '.nc3d h4 button:hover{background:rgba(255,255,255,.1)}',
    '.nc3d p{margin:0 0 10px;color:#A8B0C6;font-size:12px}',
    '.nc3d .shapes{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:10px}',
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
  }

  function open() {
    if (panel) { close(); return; }
    if (!document.getElementById('nc3dcss')) { var st = el('style'); st.id = 'nc3dcss'; st.textContent = CSS; document.head.appendChild(st); }
    panel = el('div', 'nc3d'); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '3D models');
    var h = el('h4', '', '3D'); var x = el('button', '', '×'); x.type = 'button'; x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.onclick = close; h.appendChild(x);
    panel.appendChild(h);
    panel.appendChild(el('p', '', 'Press a shape and it goes on the video where the playhead is, turning. Then move and resize it like any clip.'));

    var grid = el('div', 'shapes');
    SHAPES.forEach(function (S) {
      var b = el('button'); b.type = 'button'; b.title = 'Add a ' + S[1].toLowerCase();
      var c = el('canvas'); c.width = c.height = 104;
      try {
        var M = makeModel({ color: '#8B7CFF', style: 'solid', spin: 0, turn: 28, tilt: 20, zoom: 1, own: false }, builtin(S[0]));
        render(M, 0); c.getContext('2d').drawImage(M.canvas, 0, 0, 104, 104);
      } catch (e) {}
      b.appendChild(c); b.appendChild(document.createTextNode(S[1]));
      b.onclick = function () { if (add(S[1], builtin(S[0]), S[0])) { say(S[1] + ' added at the playhead.'); paint(); } };
      grid.appendChild(b);
    });
    panel.appendChild(grid);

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
              ' Shape and flat colours only; textures are not shown.');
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
    read: readFile,
    count: function () { return MODELS.size; },
    /* for the tests: the model canvas of an asset, and a forced render */
    _model: function (assetId) { return BY_ASSET[assetId] || null; },
    _render: render
  };
  boot();
})();
