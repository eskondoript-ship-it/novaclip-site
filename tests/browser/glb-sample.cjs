/* A small .glb made by hand: a red box inside a pale blue glass box, and a card of "leaves"
   (a picture that is green on the right half and nothing on the left). Run in the page. */
exports.GLB = `(() => {
  const box = (s, cx = 0, cy = 0, cz = 0) => { const p = [], idx = []; const c = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map((v) => [v[0]*s+cx, v[1]*s+cy, v[2]*s+cz]);
    c.forEach((v) => p.push(...v)); [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[3,6,2],[3,7,6],[0,4,7],[0,7,3],[1,2,6],[1,6,5]].forEach((t) => idx.push(...t)); return { p, idx }; };
  const k = document.createElement('canvas'); k.width = 64; k.height = 64; const g = k.getContext('2d'); g.clearRect(0, 0, 64, 64); g.fillStyle = '#18a038'; g.fillRect(32, 0, 32, 64);
  const png = Uint8Array.from(atob(k.toDataURL('image/png').split(',')[1]), (c) => c.charCodeAt(0));
  const parts = [], views = [], accs = []; let off = 0;
  const push = (bytes, target) => { const pad = (4 - bytes.byteLength % 4) % 4; parts.push(new Uint8Array(bytes.buffer || bytes, bytes.byteOffset || 0, bytes.byteLength)); if (pad) parts.push(new Uint8Array(pad)); views.push({ buffer: 0, byteOffset: off, byteLength: bytes.byteLength, ...(target ? { target } : {}) }); off += bytes.byteLength + pad; return views.length - 1; };
  const acc = (arr, type, comp) => { const v = push(arr, comp === 5123 ? 34963 : 34962); const n = type === 'SCALAR' ? 1 : type === 'VEC2' ? 2 : 3; const a = { bufferView: v, componentType: comp, count: arr.length / n, type };
    if (type === 'VEC3') { a.min = [0,1,2].map((i) => Math.min(...arr.filter((_, j) => j % 3 === i))); a.max = [0,1,2].map((i) => Math.max(...arr.filter((_, j) => j % 3 === i))); } accs.push(a); return accs.length - 1; };
  const prim = (b, material, uv) => ({ attributes: { POSITION: acc(new Float32Array(b.p), 'VEC3', 5126), ...(uv ? { TEXCOORD_0: acc(new Float32Array(uv), 'VEC2', 5126) } : {}) }, indices: acc(new Uint16Array(b.idx), 'SCALAR', 5123), material });
  const inner = box(0.35), glass = box(0.8), card = { p: [1.2,-0.8,0, 2.8,-0.8,0, 2.8,0.8,0, 1.2,0.8,0], idx: [0,1,2, 0,2,3] };
  const prims = [prim(inner, 0), prim(glass, 1), prim(card, 2, [0,1, 1,1, 1,0, 0,0])];
  const img = push(png);
  const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], meshes: [{ primitives: prims }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 0, 0, 1] } }, { alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.8, 1, 0.25] } }, { alphaMode: OPT.leafMode || 'MASK', doubleSided: true, pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }], images: [{ bufferView: img, mimeType: 'image/png' }], bufferViews: views, accessors: accs, buffers: [{ byteLength: off }] };
  let js = new TextEncoder().encode(JSON.stringify(json)); const jp = (4 - js.length % 4) % 4; const jb = new Uint8Array(js.length + jp).fill(32); jb.set(js);
  const total = 12 + 8 + jb.length + 8 + off, out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true); dv.setUint32(12, jb.length, true); dv.setUint32(16, 0x4E4F534A, true); out.set(jb, 20);
  let o = 20 + jb.length; dv.setUint32(o, off, true); dv.setUint32(o + 4, 0x004E4942, true); o += 8; for (const part of parts) { out.set(part, o); o += part.length; }
  return new File([out], 'glasshouse.glb');
})()`;
