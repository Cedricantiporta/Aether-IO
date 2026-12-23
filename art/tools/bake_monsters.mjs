// Bakes the Quaternius "Ultimate Monsters" glTFs (CC0) into one compact asset for GPU instanced skinning
// (read by render/skinned/skinnedAsset.ts): simplified mesh (colour-atlas UVs -> palette index per vertex, 2 bone
// weights), and per clip the final skin matrices of every baked frame (3x4, half floats).
// Usage: node art/tools/bake_monsters.mjs <dir with the .gltf files + Atlas_Monsters.png> [out.bin]
//   out defaults to public/models/creatures/monsters_v1.bin. Uses only node + the meshoptimizer package of the repo.
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import { shapes, slimeKing, warlord } from './boss_extras.mjs';
await MeshoptSimplifier.ready;

const BOSS = process.argv.includes('--bosses');   // the boss set (art/tools/boss_extras.mjs): its own file
const [SRC, out] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const OUT = out || new URL(`../../public/models/creatures/${BOSS ? 'bosses' : 'monsters'}_v1.bin`, import.meta.url).pathname;
if (!SRC) throw new Error('usage: node bake_monsters.mjs <source dir> [out.bin] [--bosses]');
const FPS = 15;

// canonical clip -> source clip name (first that exists)
const BIG = { idle: ['Idle'], move: ['Walk'], run: ['Run'], attack: ['Punch'], weapon: ['Weapon'], hit: ['HitReact'], death: ['Death'] };
const FLY = { idle: ['Flying_Idle'], move: ['Fast_Flying'], attack: ['Headbutt', 'Punch'], hit: ['HitReact'], death: ['Death'] };
const BLOB = { idle: ['Idle'], move: ['Walk'], run: ['Jump'], attack: ['Bite_Front'], hit: ['HitRecieve'], death: ['Death'] };
const WOLF = { idle: ['Idle'], move: ['Walk'], run: ['Gallop'], attack: ['Attack'], hit: ['Idle_HitReact1'], death: ['Death'] };
const LOOP = new Set(['idle', 'move', 'run']);
// asset key -> source file, clips, triangle target
const MODELS = {
  greenblob: ['Blob_GreenBlob', BLOB, 1200], pinkblob: ['Blob_PinkBlob', BLOB, 1100], spikyblob: ['Blob_GreenSpikyBlob', BLOB, 1600],
  wizard: ['Blob_Wizard', BLOB, 1400], mushnub: ['Blob_Mushnub_Evolved', BLOB, 1600],
  orc: ['Big_Orc', BIG, 1800], orcskull: ['Big_Orc_Skull', BIG, 1800], tribal: ['Big_Tribal', BIG, 1800], ninja: ['Big_Ninja', BIG, 1800],
  yeti: ['Big_Yeti', BIG, 1800], bluedemon: ['Big_BlueDemon', BIG, 1800],
  demon: ['Fly_Demon', FLY, 1700], dragon: ['Fly_Dragon', FLY, 1700], ghost: ['Fly_Ghost', FLY, 1500], ghostskull: ['Fly_Ghost_Skull', FLY, 1600],
  goleling: ['Fly_Goleling_Evolved', FLY, 1700], squidle: ['Fly_Squidle', FLY, 1700],
  wolf: ['Animal_Wolf', WOLF, 1962],
};

const BOSSES = {
  slimeking: ['Blob_GreenSpikyBlob', BLOB, 4200, slimeKing],
  warlord: ['Big_Demon', BIG, 3600, warlord],
};

const HIT = { Punch: 0.5, Weapon: 0.55, Bite_Front: 0.5, Headbutt: 0.3, Attack: 0.35 };
// models that get angry brows (the pack's faces are sleepy)
const browed = new Set(['greenblob', 'pinkblob', 'orc', 'tribal', 'ninja', 'yeti', 'bluedemon', 'demon', 'dragon', 'squidle', 'mushnub', 'spikyblob', 'ghost', 'goleling']);
const EYE_WHITE = 0x8f92a0, PUPIL = 0x1e1f22, BROW = 0x010203;

/** Eyes = small white patches with a pupil slit; a dark wedge over the top of each, inner end low, reads as a glare. */
function addBrows(verts, tris) {
  const id = new Map(), up = [];
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const node = (v) => { const k = v.p.map((x) => Math.round(x * 500)).join(',') + ',' + v.color; let i = id.get(k); if (i === undefined) { i = up.length; up.push(i); id.set(k, i); } return i; };
  for (let t = 0; t < tris.length; t += 3) { const a = node(verts[tris[t]]), b = node(verts[tris[t + 1]]), c = node(verts[tris[t + 2]]); up[find(a)] = find(b); up[find(b)] = find(c); }
  const comps = new Map();
  for (const i of tris) {
    const v = verts[i]; if (v.color !== EYE_WHITE && v.color !== PUPIL) continue;
    const r = find(node(v)); let c = comps.get(r);
    if (!c) comps.set(r, (c = { color: v.color, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], j: v.j0 }));
    for (let k = 0; k < 3; k++) { c.min[k] = Math.min(c.min[k], v.p[k]); c.max[k] = Math.max(c.max[k], v.p[k]); }
  }
  const mid = (c, k) => (c.min[k] + c.max[k]) / 2, size = (c, k) => c.max[k] - c.min[k];
  const whites = [...comps.values()].filter((c) => c.color === EYE_WHITE), pupils = [...comps.values()].filter((c) => c.color === PUPIL);
  // an eyeball: about as wide as tall, with a flat, wide pupil in front of it
  const eyes = whites.filter((w) => {
    const sx = size(w, 0), sy = size(w, 1);
    return sx > 0 && sy / sx > 0.6 && sy / sx < 1.7 && pupils.some((p) => Math.abs(mid(p, 0) - mid(w, 0)) < sx * 0.4 && Math.abs(mid(p, 1) - mid(w, 1)) < sy * 0.4 && size(p, 0) > size(p, 1) * 1.4 && size(p, 0) < sx && p.max[2] >= w.max[2] - sx * 0.2);
  });
  let added = 0;
  for (const e of eyes) {
    const sx = size(e, 0), sy = size(e, 1), sz = size(e, 2), cx = mid(e, 0), single = Math.abs(cx) < sx * 0.2;
    for (const half of single ? [-1, 1] : [Math.sign(cx)]) {
      const w = single ? sx * 0.56 : sx * 1.02, h = sy * 0.21, d = Math.max(sz * 0.3, sx * 0.14);
      const x = single ? half * w * 0.52 : cx, y = e.max[1] - sy * 0.2, z = e.max[2] - d * 0.4, a = half * 0.4;   // + angle: outer end up
      const P = (dx, dy, dz) => [x + dx * Math.cos(a) - dy * Math.sin(a), y + dx * Math.sin(a) + dy * Math.cos(a), z + dz - Math.max(0, dx * half) * 0.55];   // the outer end follows the round head back
      const c = [];
      for (const dz of [-d / 2, d / 2]) for (const dy of [-h / 2, h / 2]) for (const dx of [-w / 2, w / 2]) c.push(P(dx, dy, dz));
      for (const [q, n] of [[[4, 5, 7, 6], [0, 0, 1]], [[2, 6, 7, 3], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]], [[1, 3, 7, 5], [1, 0, 0]], [[0, 4, 6, 2], [-1, 0, 0]]]) {
        const base = verts.length;
        for (const k of q) verts.push({ p: c[k], n, color: BROW, mat: '', j0: e.j, j1: e.j, w0: 1 });
        tris.push(base, base + 1, base + 2, base, base + 2, base + 3); added += 2;
      }
    }
  }
  return added;
}

/** Connected pieces of the body mesh (same colour, shared positions), with their bind-space bounds. */
function pieces(verts, t) {
  const id = new Map(), up = [];
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const node = (v) => { const k = v.p.map((x) => Math.round(x * 500)).join(',') + ',' + v.color; let i = id.get(k); if (i === undefined) { i = up.length; up.push(i); id.set(k, i); } return i; };
  for (let i = 0; i < t.length; i += 3) { const a = node(verts[t[i]]), b = node(verts[t[i + 1]]), c = node(verts[t[i + 2]]); up[find(a)] = find(b); up[find(b)] = find(c); }
  const out = new Map();
  for (let i = 0; i < t.length; i++) {
    const v = verts[t[i]], r = find(node(v)); let c = out.get(r);
    if (!c) out.set(r, (c = { color: v.color, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], j: v.j0, at: new Set() }));
    for (let k = 0; k < 3; k++) { c.min[k] = Math.min(c.min[k], v.p[k]); c.max[k] = Math.max(c.max[k], v.p[k]); }
    c.at.add(i - (i % 3));
  }
  return [...out.values()];
}
/** Removes the eyeballs (white + pupil; same test as addBrows) and returns where each eye was (bind space: centre of the front face, width, bone).
 *  `drop(piece)` also removes other pieces (a halo, ...). */
function cutEyes(verts, t, drop) {
  const all = pieces(verts, t);
  const mid = (c, k) => (c.min[k] + c.max[k]) / 2, size = (c, k) => c.max[k] - c.min[k];
  const pupils = all.filter((c) => c.color === PUPIL);
  const whites = all.filter((w) => {
    if (w.color !== EYE_WHITE) return false;
    const sx = size(w, 0), sy = size(w, 1);
    return sx > 0 && sy / sx > 0.6 && sy / sx < 1.7 && pupils.some((p) => Math.abs(mid(p, 0) - mid(w, 0)) < sx * 0.4 && Math.abs(mid(p, 1) - mid(w, 1)) < sy * 0.4 && size(p, 0) < sx);
  });
  const gone = new Set();
  for (const c of all) if (whites.includes(c) || c.color === BROW || (drop && drop(c)) || (c.color === PUPIL && whites.some((w) => [0, 1].every((k) => Math.abs(mid(c, k) - mid(w, k)) < size(w, k))))) for (const i of c.at) gone.add(i);
  for (let i = t.length - 3; i >= 0; i -= 3) if (gone.has(i)) t.splice(i, 3);
  const eyes = [];
  for (const w of whites) {
    const sx = size(w, 0), single = Math.abs(mid(w, 0)) < sx * 0.2;
    for (const side of single ? [-1, 1] : [Math.sign(mid(w, 0))]) eyes.push({ p: [single ? side * sx * 0.3 : mid(w, 0), mid(w, 1), w.max[2]], size: sx, j: w.j });
  }
  return eyes;
}
const xyz = (a) => ({ x: a[0], y: a[1], z: a[2] });
/** inverse of an affine 4x4 (column-major) */
function invert(m) {
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C);
  const r = [A * D, B * D, C * D, 0, (c * h - b * i) * D, (a * i - c * g) * D, (b * g - a * h) * D, 0, (b * f - c * e) * D, (c * d - a * f) * D, (a * e - b * d) * D, 0, 0, 0, 0, 1];
  const t = xform(r, [m[12], m[13], m[14]]); r[12] = -t[0]; r[13] = -t[1]; r[14] = -t[2];
  return r;
}

// ------------------------------------------------------------------ helpers
function decodePng(buf) {
  let o = 8, w = 0, h = 0, ct = 0; const idat = []; let plte = null;
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('png: only 8-bit non-interlaced'); }
    else if (type === 'PLTE') plte = d; else if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 1, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * bpp), stride = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const r = raw[y * (stride + 1) + 1 + x], a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = y && x >= bpp ? px[(y - 1) * stride + x - bpp] : 0;
      let v = r;
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * stride + x] = v & 255;
    }
  }
  return { w, h, at: (u, v) => { const x = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y = Math.min(h - 1, Math.max(0, Math.floor(v * h))), i = (y * w + x) * bpp; if (ct === 3) { const k = px[i] * 3; return (plte[k] << 16) | (plte[k + 1] << 8) | plte[k + 2]; } return (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; } };
}
const atlas = decodePng(readFileSync(`${SRC}/Atlas_Monsters.png`));
const lin2srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));

const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
function compose(t, q, s) {
  const [x, y, z, w] = q, [sx, sy, sz] = s;
  const x2 = x + x, y2 = y + y, z2 = z + z, xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
  return [(1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0, (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0, (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0, t[0], t[1], t[2], 1];
}
const xform = (m, v) => [m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]];

function load(file) {
  const d = JSON.parse(readFileSync(`${SRC}/${file}.gltf`, 'utf8'));
  const bufs = d.buffers.map((b) => Buffer.from(b.uri.slice(b.uri.indexOf(',') + 1), 'base64'));
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, CT = { 5121: [1, 'readUInt8', 255], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1], 5120: [1, 'readInt8', 127], 5122: [2, 'readInt16LE', 32767] };
  const acc = (i) => {
    const a = d.accessors[i], v = d.bufferViews[a.bufferView], n = SIZE[a.type], [sz, fn, norm] = CT[a.componentType];
    const stride = v.byteStride || n * sz, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { let x = bufs[v.buffer][fn](base + k * stride + c * sz); if (a.normalized) x /= norm; out[k * n + c] = x; }
    return out;
  };
  return { d, acc };
}

// ------------------------------------------------------------------ one model
function bake(key, [file, clipMap, target, boss]) {
  const { d, acc } = load(file), N = d.nodes;
  const parent = new Array(N.length).fill(-1);
  N.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
  const rest = N.map((n) => ({ t: n.translation || [0, 0, 0], q: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1], m: n.matrix }));

  // --- geometry: every skinned primitive merged; weapons form a second index range
  const verts = [], tris = [[], []];   // [body, weapon]
  const skin = d.skins[0], joints = skin.joints, ibm = acc(skin.inverseBindMatrices);
  const names = joints.map((j) => N[j].name || '');
  // finger joints fold into the hand (they are never seen at game size)
  const fold = (ji) => { while (/^(Thumb|Index|Middle|Ring|Pinky)\d/.test(names[ji])) ji = joints.indexOf(parent[joints[ji]]); return ji; };
  for (let ni = 0; ni < N.length; ni++) {
    const n = N[ni]; if (n.mesh === undefined) continue;
    if (n.skin !== 0 && n.skin !== undefined && JSON.stringify(d.skins[n.skin].joints) !== JSON.stringify(joints)) throw new Error(file + ': second skeleton');
    const weapon = /weapon|trident/i.test(n.name || '') ? 1 : 0;
    for (const p of d.meshes[n.mesh].primitives) {
      const pos = acc(p.attributes.POSITION), nor = acc(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null;
      const jn = acc(p.attributes.JOINTS_0), wt = acc(p.attributes.WEIGHTS_0), idx = acc(p.indices), base = verts.length;
      const mat = d.materials[p.material], tex = mat.pbrMetallicRoughness?.baseColorTexture, f = mat.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
      for (let i = 0; i < pos.length / 3; i++) {
        const acc2 = new Map();
        for (let k = 0; k < 4; k++) { const w = wt[i * 4 + k]; if (w > 0) { const j = fold(jn[i * 4 + k]); acc2.set(j, (acc2.get(j) || 0) + w); } }
        const top = [...acc2].sort((a, b) => b[1] - a[1]).slice(0, 2);
        const sum = top.reduce((s, e) => s + e[1], 0) || 1;
        const color = tex && uv ? atlas.at(uv[i * 2], uv[i * 2 + 1]) : (lin2srgb(f[0]) << 16) | (lin2srgb(f[1]) << 8) | lin2srgb(f[2]);
        verts.push({
          p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], color,
          mat: tex ? '' : mat.name, j0: top[0]?.[0] ?? 0, j1: top[1]?.[0] ?? top[0]?.[0] ?? 0, w0: top[1] ? top[0][1] / sum : 1,
        });
      }
      for (const i of idx) tris[weapon].push(base + i);
    }
  }
  const brows = browed.has(key) ? addBrows(verts, tris[0]) : 0;
  // bosses: the pack's eyes are cut out (their places are handed to the extras, which put glaring slits there)
  const eyes = boss ? cutEyes(verts, tris[0], boss.drop) : [];
  if (boss && process.env.PIECES) for (const c of pieces(verts, tris[0])) console.log(c.color.toString(16), c.at.size, c.min.map((x) => x.toFixed(2)), c.max.map((x) => x.toFixed(2)));
  // weld (position + colour + main bone), then simplify each range with colour + normal as attributes
  const map = new Map(), welded = [], remap = verts.map((v) => {
    const k = v.p.map((x) => Math.round(x * 2000)).join(',') + '|' + v.color + '|' + v.n.map((x) => Math.round(x * 5)).join(',') + '|' + v.j0;
    let i = map.get(k); if (i === undefined) { i = welded.length; welded.push(v); map.set(k, i); } return i;
  });
  const P = new Float32Array(welded.length * 3), A = new Float32Array(welded.length * 6);
  welded.forEach((v, i) => { P.set(v.p, i * 3); A.set([...v.n, ((v.color >> 16) & 255) / 255, ((v.color >> 8) & 255) / 255, (v.color & 255) / 255], i * 6); });
  const total = (tris[0].length + tris[1].length) / 3 - brows;
  const ranges = tris.map((t) => {
    const src = Uint32Array.from(t, (i) => remap[i]);
    if (!src.length) return src;
    const want = Math.floor((src.length / 3) * Math.min(1, target / total)) * 3;
    if (want >= src.length) return src;
    const [out] = MeshoptSimplifier.simplifyWithAttributes(src, P, 3, A, 6, [0.4, 0.4, 0.4, 1.2, 1.2, 1.2], null, want, 0.05);
    return out;
  });
  // drop unused vertices
  const used = new Map(), V = [], I = [];
  for (const r of ranges) for (const i of r) { let k = used.get(i); if (k === undefined) { k = V.length; V.push(welded[i]); used.set(i, k); } I.push(k); }
  let bodyN = ranges[0].length;

  // --- bones: only joints that carry weight
  const bones = [...new Set(V.flatMap((v) => [v.j0, v.j1]))].sort((a, b) => a - b), bi = new Map(bones.map((j, i) => [j, i]));

  // --- animation
  const anims = Object.fromEntries((d.animations || []).map((a) => [a.name.split('|').pop(), a]));
  const worldAt = (anim, time) => {
    const local = rest.map((r) => ({ t: r.t, q: r.q, s: r.s }));
    for (const ch of anim ? anim.channels : []) {
      const s = anim.samplers[ch.sampler], times = (s._t ||= acc(s.input)), vals = (s._v ||= acc(s.output)), path = ch.target.path;
      if (path === 'weights') continue;
      const n = path === 'rotation' ? 4 : 3, cubic = s.interpolation === 'CUBICSPLINE', step = cubic ? n * 3 : n, off = cubic ? n : 0;
      let k = 0; while (k < times.length - 1 && times[k + 1] <= time) k++;
      const k1 = Math.min(times.length - 1, k + 1), span = times[k1] - times[k];
      let u = span > 0 && s.interpolation !== 'STEP' ? Math.min(1, Math.max(0, (time - times[k]) / span)) : 0;
      const a = vals.slice(k * step + off, k * step + off + n), b = vals.slice(k1 * step + off, k1 * step + off + n);
      let sign = 1; if (n === 4 && a.reduce((t, x, i) => t + x * b[i], 0) < 0) sign = -1;
      const out = a.map((x, i) => x + (b[i] * sign - x) * u);
      if (n === 4) { const l = Math.hypot(...out); out.forEach((x, i) => (out[i] = x / l)); }
      local[ch.target.node][path === 'rotation' ? 'q' : path === 'translation' ? 't' : 's'] = out;
    }
    const W = new Array(N.length);
    const get = (i) => W[i] || (W[i] = parent[i] < 0 ? (rest[i].m || compose(local[i].t, local[i].q, local[i].s)) : mul(get(parent[i]), rest[i].m || compose(local[i].t, local[i].q, local[i].s)));
    for (let i = 0; i < N.length; i++) get(i);
    return W;
  };
  const skinAt = (W) => joints.map((j, i) => mul(W[j], ibm.slice(i * 16, i * 16 + 16)));
  const skinned = (S, v) => { const a = xform(S[v.j0], v.p), b = xform(S[v.j1], v.p); return a.map((x, i) => x * v.w0 + b[i] * (1 - v.w0)); };

  // normalise: feet on y = 0, centred on x, height 1 (idle frame 0, weapons ignored)
  const idleName = clipMap.idle.find((n) => anims[n]);
  const S0 = skinAt(worldAt(anims[idleName], 0));
  const bodyVerts = new Set(); for (let k = 0; k < bodyN; k++) bodyVerts.add(I[k]);
  let minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const i of bodyVerts) { const q = skinned(S0, V[i]); minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); minZ = Math.min(minZ, q[2]); maxZ = Math.max(maxZ, q[2]); }
  const k = 1 / (maxY - minY);
  const Norm = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, -((minX + maxX) / 2) * k, -minY * k, 0, 1];

  if (boss) {   // armour / horns / weapons, authored in the normalised idle pose and bound to one bone each
    const M = skinAt(worldAt(anims[idleName], 0)).map((m) => mul(Norm, m));
    const inv = M.map(invert);
    const added = [];
    const tri = (a, b, c, color, bone) => {
      const j = names.indexOf(bone); if (j < 0) throw new Error(`${key}: no bone ${bone} (${names.join(' ')})`);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = M[j];
      const nb = [0, 1, 2].map((r) => m[r * 4] * n[0] + m[r * 4 + 1] * n[1] + m[r * 4 + 2] * n[2]), l = Math.hypot(...nb) || 1;
      for (const p of [a, b, c]) { added.push(V.length); V.push({ p: xform(inv[j], p), n: nb.map((x) => x / l), color, mat: '', j0: j, j1: j, w0: 1 }); }
    };
    const headOf = (e) => ({ ...xyz(xform(M[e.j], e.p)), size: e.size * Math.hypot(M[e.j][0], M[e.j][1], M[e.j][2]), bone: names[e.j] });
    if (process.env.PIECES) { const W = worldAt(anims[idleName], 0); joints.forEach((j, i) => console.log(names[i], xform(Norm, [W[j][12], W[j][13], W[j][14]]).map((x) => x.toFixed(2)).join(' '))); console.log('eyes', JSON.stringify(eyes.map(headOf))); }
    // the skin (colour `boss.skin`) in the same pose, for extras that must follow the body
    const posed = (v) => { const a = xform(M[v.j0], v.p), b = xform(M[v.j1], v.p); return a.map((x, i) => x * v.w0 + b[i] * (1 - v.w0)); }, body = [];
    if (boss.skin) for (let t = 0; t < bodyN; t += 3) if (V[I[t]].color === boss.skin) body.push([posed(V[I[t]]), posed(V[I[t + 1]]), posed(V[I[t + 2]])]);
    boss(shapes(tri), eyes.map(headOf), body);
    I.splice(bodyN, 0, ...added); bodyN += added.length;
  }

  const clips = {}, frames = [];
  const feet = joints.map((j, i) => [j, names[i]]).filter(([, n]) => /foot|paw|^FFB?\./i.test(n) && !/target|pole/i.test(n)).map(([j]) => j);
  const limbs = joints.map((j, i) => [j, names[i]]).filter(([, n]) => /^(lowerarm|head|neck|palm|hand)/i.test(n)).map(([j]) => j);
  for (const [canon, cands] of Object.entries(clipMap)) {
    const name = cands.find((n) => anims[n]); if (!name) continue;
    const anim = anims[name], dur = Math.max(...anim.samplers.map((s) => { const t = acc(s.input); return t[t.length - 1]; }));
    const loop = LOOP.has(canon), n = Math.max(2, Math.round(dur * FPS) + (loop ? 0 : 1));
    const start = frames.length, track = new Map();
    let best = -1e9, hit = 0.5;
    for (let f = 0; f < n; f++) {
      const t = (f / (loop ? n : n - 1)) * dur, W = worldAt(anim, t);
      frames.push(skinAt(W).map((m) => mul(Norm, m)));
      for (const j of feet) { const z = W[j][14] * k; const e = track.get(j) || [1e9, -1e9]; e[0] = Math.min(e[0], z); e[1] = Math.max(e[1], z); track.set(j, e); }
      if (canon === 'attack' || canon === 'weapon') {   // strike frame: the furthest reach forward of the hands / head (or, without them, of the mesh)
        let z = -1e9;
        if (limbs.length) for (const j of limbs) z = Math.max(z, W[j][14]); else { const S = skinAt(W); for (let i = 0; i < V.length; i += 3) z = Math.max(z, skinned(S, V[i])[2]); }
        if (z > best && f > 0 && f < n - 1) { best = z; hit = f / (n - 1); }
      }
    }
    clips[canon] = { start, n, dur: +dur.toFixed(3) };
    // ground covered per cycle (model heights): each foot sweeps its z range twice per cycle
    if (canon === 'move' || canon === 'run') { const r = [...track.values()].map((e) => e[1] - e[0]); clips[canon].stride = +(r.length ? (2 * r.reduce((a, b) => a + b, 0)) / r.length : 0).toFixed(3); }
    // (hand-set where the measured frame did not look like the strike)
    if (canon === 'attack' || canon === 'weapon') clips[canon].hit = HIT[name] ?? +Math.min(0.8, Math.max(0.25, hit)).toFixed(3);
  }

  // --- pack
  const nv = V.length, ext = 8;   // positions are stored as int16 over +-ext model units (bind space)
  const palette = [...new Set(V.map((v) => v.color))];
  const pos = new Int16Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv), jnt = new Uint8Array(nv * 2), w = new Uint8Array(nv), idx = Uint16Array.from(I);
  V.forEach((v, i) => {
    for (let c = 0; c < 3; c++) { if (Math.abs(v.p[c]) > ext) throw new Error('pos range'); pos[i * 3 + c] = Math.round((v.p[c] / ext) * 32767); nrm[i * 3 + c] = Math.round(v.n[c] * 127); }
    col[i] = palette.indexOf(v.color); jnt[i * 2] = bi.get(v.j0); jnt[i * 2 + 1] = bi.get(v.j1); w[i] = Math.round(v.w0 * 255);
  });
  const anim = new Uint16Array(frames.length * bones.length * 12);
  frames.forEach((S, f) => bones.forEach((j, b) => { const m = S[j], o = (f * bones.length + b) * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) anim[o + r * 4 + c] = half(m[c * 4 + r]); }));
  const out = {
    key, nv, ni: idx.length, body: bodyN, ext, palette, bones: bones.map((j) => names[j]), frames: frames.length, clips,
    materials: V[0].mat ? palette.map((c) => V.find((v) => v.color === c).mat) : undefined,
    size: { w: +((maxX - minX) * k).toFixed(3), d: +((maxZ - minZ) * k).toFixed(3) },
  };
  console.log(key.padEnd(11), 'brow tris', brows, 'tris', total, '->', idx.length / 3, 'verts', nv, 'bones', bones.length, 'frames', frames.length, 'colors', palette.map((c) => c.toString(16).padStart(6, '0')).join(' '),
    Object.entries(clips).map(([n, c]) => `${n}:${c.n}${c.stride !== undefined ? ' s' + c.stride : ''}${c.hit !== undefined ? ' h' + c.hit : ''}`).join(', '));
  return { out, blobs: [pos, nrm, col, jnt, w, idx, anim] };
}
function half(v) {
  const f = new Float32Array(1), u = new Uint32Array(f.buffer); f[0] = v; const x = u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) return s; if (e >= 31) return s | 0x7c00; const r = (e << 10) | (m >> 13); return s | (r + ((m >> 12) & 1));
}

const models = [], chunks = []; let off = 0;
const push = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return at; };
for (const [key, def] of Object.entries(BOSS ? BOSSES : MODELS)) { const r = bake(key, def); r.out.at = r.blobs.map(push); models.push(r.out); }
let json = Buffer.from(JSON.stringify({ fps: FPS, models }));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const head = Buffer.alloc(8); head.write('AMN1'); head.writeUInt32LE(json.length, 4);
writeFileSync(OUT, Buffer.concat([head, json, ...chunks]));
console.log('wrote', OUT, ((8 + json.length + off) / 1024).toFixed(0), 'KB');
