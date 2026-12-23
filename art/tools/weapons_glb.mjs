// Builds public/models/weapons.glb: the CC0 hand weapons and shields used by render/weaponKit.ts, one mesh per piece, no textures.
// KayKit (Kay Lousberg) pieces: the pack's gradient atlas is sampled at every vertex. Quaternius "Medieval Weapons Pack" (OBJ)
// pieces: the material colour. Both go to COLOR_0 (u8, sRGB); alpha = colour "role" (which the game recolours per rarity).
// Geometry stays in each pack's own frame; no normals (the game's materials are flat shaded, normals are computed on load).
// Usage: node art/tools/weapons_glb.mjs <dir with the KayKit-Character-Pack-Adventures-1.0 + -Skeletons-1.0 repos> \
//          "<Medieval Weapons Pack>/OBJ" public/models/weapons.glb
// then shrink: node art/tools/squeeze_glb.mjs public/models/weapons.glb public/models/weapons.glb
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const [root, qdir, out] = process.argv.slice(2);
const ADV = join(root, 'KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Assets/gltf');
const SKEL = join(root, 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons/Assets/gltf');
const PIECES = [
  ...['sword_1handed', 'sword_2handed_color', 'dagger', 'axe_1handed', 'axe_2handed', 'wand', 'staff', 'shield_square_color', 'shield_spikes_color'].map((n) => [ADV, n]),
  [SKEL, 'Skeleton_Staff'],
];
const QPIECES = ['Sword', 'Sword_Big', 'Sword_Golden', 'Claymore', 'Axe_Small', 'Axe', 'Axe_Double', 'Bow_Wooden', 'Bow_Wooden2', 'Bow_Golden', 'Bow_Evil',
  'Shield_Round', 'Shield_Round_2', 'Shield_Heater_2', 'Shield_Celtic_Golden'];
// roles (keep in sync with render/weaponKit.ts)
const METAL = 0, PAINT = 1, WOOD = 2, GOLD = 3, STONE = 4, LIGHT = 5;

function png(path) {   // 8-bit RGB / RGBA, non-interlaced
  const b = readFileSync(path);
  let o = 8, w = 0, h = 0, ch = 3; const idat = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), type = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; if (d[8] !== 8 || (d[9] !== 2 && d[9] !== 6) || d[12]) throw new Error('unsupported png ' + path); }
    if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * ch), row = w * ch;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const a = x >= ch ? px[y * row + x - ch] : 0, up = y ? px[(y - 1) * row + x] : 0, c = y && x >= ch ? px[(y - 1) * row + x - ch] : 0;
      const p = a + up - c, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? up : f === 3 ? (a + up) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) : 0;
      px[y * row + x] = (raw[y * (row + 1) + 1 + x] + pred) & 255;
    }
  }
  return (u, v) => { const i = (Math.min(h - 1, Math.max(0, Math.floor(v * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(u * w)))) * ch; return [px[i], px[i + 1], px[i + 2]]; };
}

function role([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, s = max ? d / max : 0, v = max / 255;
  let hue = 0;
  if (d) hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  if (s < 0.12 && v > 0.8) return LIGHT;
  if (hue > 10 && hue < 50 && s >= 0.12 && s < 0.32) return STONE;
  if (s < 0.3) return METAL;
  if (hue >= 8 && hue < 34 && v < 0.7) return WOOD;
  if (hue >= 30 && hue < 55 && s > 0.6) return GOLD;
  return PAINT;
}

const bin = [], views = [], accessors = [], meshes = [], nodes = [];
let size = 0;
function view(buf, target) {
  const pad = (4 - (size % 4)) % 4;
  if (pad) { bin.push(Buffer.alloc(pad)); size += pad; }
  views.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target }); bin.push(buf); size += buf.length;
  return views.length - 1;
}
function accessor(arr, componentType, type, n, extra = {}, target = 34962) {
  accessors.push({ bufferView: view(Buffer.from(arr.buffer), target), componentType, count: arr.length / n, type, ...extra });
  return accessors.length - 1;
}

/** add one mesh from a triangle soup [x, y, z, r, g, b, role][] (identical corners are shared) */
function addMesh(name, corners) {
  const seen = new Map(), pos = [], col = [], idx = [];
  for (const c of corners) {
    const key = c.join(',');
    let i = seen.get(key);
    if (i === undefined) { i = pos.length / 3; seen.set(key, i); pos.push(c[0], c[1], c[2]); col.push(c[3], c[4], c[5], c[6]); }
    idx.push(i);
  }
  const lo = [0, 1, 2].map((a) => Math.min(...pos.filter((_, i) => i % 3 === a))), hi = [0, 1, 2].map((a) => Math.max(...pos.filter((_, i) => i % 3 === a)));
  const attributes = {
    POSITION: accessor(new Float32Array(pos), 5126, 'VEC3', 3, { min: lo.map(Math.fround), max: hi.map(Math.fround) }),
    COLOR_0: accessor(new Uint8Array(col), 5121, 'VEC4', 4, { normalized: true }),
  };
  meshes.push({ name, primitives: [{ attributes, indices: accessor(new Uint16Array(idx), 5123, 'SCALAR', 1, {}, 34963) }] });
  nodes.push({ name, mesh: meshes.length - 1 });
  console.log(name, idx.length / 3, 'tris', pos.length / 3, 'verts');
}

for (const [dir, name] of PIECES) {
  const j = JSON.parse(readFileSync(join(dir, name + '.gltf')));
  const data = readFileSync(join(dir, j.buffers[0].uri)), sample = png(join(dir, j.images[0].uri));
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], sz = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const stride = v.byteStride || n * sz, o = (v.byteOffset || 0) + (a.byteOffset || 0), res = [];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
      const at = o + k * stride + c * sz;
      res.push(a.componentType === 5126 ? data.readFloatLE(at) : a.componentType === 5125 ? data.readUInt32LE(at) : a.componentType === 5123 ? data.readUInt16LE(at) : data[at]);
    }
    return res;
  };
  const corners = [];
  for (const m of j.meshes) for (const pr of m.primitives) {
    const P = read(pr.attributes.POSITION), U = read(pr.attributes.TEXCOORD_0);
    for (const i of read(pr.indices)) { const c = sample(U[i * 2], U[i * 2 + 1]); corners.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2], ...c, role(c)]); }
  }
  addMesh(name, corners);
}

const QROLE = { Steel: METAL, LightSteel: METAL, DarkSteel: STONE, DarkWood: WOOD, LightWood: WOOD, DarkBrown: WOOD, Black: WOOD, Gold: GOLD, LightGold: GOLD, White: LIGHT, Red: PAINT, LightRed: PAINT, Green: PAINT, LightBlue: PAINT };
const srgb = (l) => Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055));
for (const name of QPIECES) {
  const mats = {}; let cur;
  for (const l of readFileSync(join(qdir, name + '.mtl'), 'utf8').split('\n')) { const a = l.trim().split(/\s+/); if (a[0] === 'newmtl') cur = a[1]; if (a[0] === 'Kd') mats[cur] = a.slice(1, 4).map((x) => srgb(+x)); }
  const V = [], corners = []; let mat;
  for (const l of readFileSync(join(qdir, name + '.obj'), 'utf8').split('\n')) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'v') V.push(a.slice(1, 4).map(Number));
    else if (a[0] === 'usemtl') mat = a[1];
    else if (a[0] === 'f') {
      const f = a.slice(1).map((p) => V[parseInt(p, 10) - 1]), r = QROLE[mat.split('.')[0]];
      if (r === undefined) throw new Error('unknown material ' + mat);
      for (let i = 1; i < f.length - 1; i++) for (const p of [f[0], f[i], f[i + 1]]) corners.push([...p, ...mats[mat], r]);
    }
  }
  addMesh(name, corners);
}
const json = { asset: { version: '2.0', generator: 'weapons_glb.mjs', copyright: 'KayKit by Kay Lousberg and Quaternius, CC0 1.0' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: size }] };
let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const body = Buffer.concat([...bin, Buffer.alloc((4 - (size % 4)) % 4)]);
const head = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.writeUInt32LE(type, 4); return h; };
const top = Buffer.alloc(12); top.writeUInt32LE(0x46546c67, 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(28 + js.length + body.length, 8);
writeFileSync(out, Buffer.concat([top, head(js.length, 0x4e4f534a), js, head(body.length, 0x004e4942), body]));
console.log('wrote', out, 28 + js.length + body.length, 'bytes');
