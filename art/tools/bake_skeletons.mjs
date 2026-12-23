// Bakes the KayKit Skeletons pack (CC0) into public/models/skeletons.glb for render/skeletonKit.ts.
// Each skinned character is split into the game's rig parts (torso / head / armL / armR / legL / legR, by dominant bone, in bind
// pose), arms are swung down from the T-pose, weapons / shields are welded to their arm, the whole figure is mirrored (so the
// weapon arm is at +x, as render/skeletonRig.ts expects) and every part is stored relative to its pivot.
// Output is compact: int16 positions (x 1/POS_K), int8 normals, uint16 UVs, EXT_meshopt_compression, one shared WebP atlas.
// Usage (from the repo root; needs python3 + Pillow for the atlas):
//   node art/tools/bake_skeletons.mjs <KayKit-Character-Pack-Skeletons-1.0>/addons/kaykit_character_pack_skeletons public/models/skeletons.glb
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Matrix4, Quaternion, Vector3, Matrix3 } from 'three';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;

const [srcDir, outPath] = process.argv.slice(2);
const POS_K = 4;          // stored positions are x / POS_K (normalized int16)
const KEEP = 0.5;          // share of triangles the simplifier aims for (dozens of skeletons can be on screen)
const MAX_ERR = 0.012;     // ...but never moving the surface more than this share of the part's size
const HEIGHT = 1.92;      // game height of the warrior's bare skull top (the old primitive rig: ~1.9)
const ARM_DOWN = 57;      // degrees the arms are swung down from the T-pose (90 = straight down; the splay keeps them outside the chest)

// ---------------------------------------------------------------- glTF reading
function load(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) === 0x46546c67) {   // .glb
    const n = b.readUInt32LE(12);
    return { j: JSON.parse(b.subarray(20, 20 + n).toString()), bin: b.subarray(28 + n) };
  }
  const j = JSON.parse(b.toString());
  return { j, bin: fs.readFileSync(path.join(path.dirname(file), j.buffers[0].uri)) };
}
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const COMP = { 5120: [1, 'readInt8', 127], 5121: [1, 'readUInt8', 255], 5122: [2, 'readInt16LE', 32767], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1] };
function read({ j, bin }, i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = SIZE[a.type], [cs, fn, norm] = COMP[a.componentType];
  const stride = v.byteStride || n * cs, off = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Array(a.count);
  for (let k = 0; k < a.count; k++) {
    const e = new Array(n);
    for (let c = 0; c < n; c++) { const x = bin[fn](off + k * stride + c * cs); e[c] = a.normalized ? x / norm : x; }
    out[k] = e;
  }
  return out;
}
function worldMatrices(j) {
  const parent = new Array(j.nodes.length).fill(-1);
  j.nodes.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
  const W = new Array(j.nodes.length);
  const get = (i) => {
    if (W[i]) return W[i];
    const n = j.nodes[i], m = new Matrix4();
    if (n.matrix) m.fromArray(n.matrix);
    else m.compose(new Vector3(...(n.translation || [0, 0, 0])), new Quaternion(...(n.rotation || [0, 0, 0, 1])), new Vector3(...(n.scale || [1, 1, 1])));
    return (W[i] = parent[i] >= 0 ? get(parent[i]).clone().multiply(m) : m);
  };
  j.nodes.forEach((_, i) => get(i));
  return { W, parent };
}

// ---------------------------------------------------------------- characters -> parts (model space)
const PARTS = ['torso', 'head', 'armL', 'armR', 'legL', 'legR'];
function partOfBone(name) {
  const side = /\.l$/i.test(name) ? 'L' : /\.r$/i.test(name) ? 'R' : '';
  if (side && /^(upperarm|lowerarm|wrist|hand|handslot)/i.test(name)) return 'arm' + side;
  if (side && /^(upperleg|lowerleg|foot|toes)/i.test(name)) return 'leg' + side;
  return /^head/i.test(name) ? 'head' : 'torso';
}
const newBuf = () => ({ pos: [], nrm: [], uv: [], idx: [] });
/** append the triangles of `tris` (vertex records {p, n, uv}) to a part, de-duplicating shared vertices */
function append(buf, verts, tris) {
  const map = new Map();
  for (const i of tris) {
    let k = map.get(i);
    if (k === undefined) { k = buf.pos.length; map.set(i, k); buf.pos.push(verts[i].p.clone()); buf.nrm.push(verts[i].n.clone()); buf.uv.push(verts[i].uv); }
    buf.idx.push(k);
  }
}

function character(name) {
  const g = load(path.join(srcDir, 'Characters/gltf', name + '.glb')), { j } = g, { W, parent } = worldMatrices(j);
  const node = (n) => j.nodes.findIndex((x) => x.name === n);
  const P = Object.fromEntries(PARTS.map((p) => [p, newBuf()])), eyes = newBuf();
  j.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const skin = nd.skin !== undefined ? j.skins[nd.skin] : null;
    const ibm = skin ? read(g, skin.inverseBindMatrices).map((e) => new Matrix4().fromArray(e)) : null;
    const jm = skin ? skin.joints.map((jn, k) => W[jn].clone().multiply(ibm[k])) : null;
    let rigid = null;
    if (!skin) { let a = parent[ni]; while (a >= 0 && !/^(head|chest|spine|hips)$/.test(j.nodes[a].name)) a = parent[a]; rigid = partOfBone(a >= 0 ? j.nodes[a].name : 'chest'); }
    for (const pr of j.meshes[nd.mesh].primitives) {
      const pos = read(g, pr.attributes.POSITION), nrm = read(g, pr.attributes.NORMAL), uv = read(g, pr.attributes.TEXCOORD_0), idx = read(g, pr.indices).map((e) => e[0]);
      const jt = skin && read(g, pr.attributes.JOINTS_0), wt = skin && read(g, pr.attributes.WEIGHTS_0);
      const verts = pos.map((p, i) => {
        let m = W[ni], part = rigid;
        if (skin) {
          const e = new Array(16).fill(0); let best = 0;
          for (let c = 0; c < 4; c++) { const w = wt[i][c]; if (w > wt[i][best]) best = c; if (w) jm[jt[i][c]].elements.forEach((x, k) => (e[k] += x * w)); }
          m = new Matrix4().fromArray(e); part = partOfBone(j.nodes[skin.joints[jt[i][best]]].name);
        }
        return { p: new Vector3(...p).applyMatrix4(m), n: new Vector3(...nrm[i]).applyMatrix3(new Matrix3().getNormalMatrix(m)).normalize(), uv: uv[i], part };
      });
      const byPart = {};
      for (let t = 0; t < idx.length; t += 3) {
        const tri = [idx[t], idx[t + 1], idx[t + 2]], ps = tri.map((i) => verts[i].part);
        const part = ps[1] === ps[2] ? ps[1] : ps[0];
        (byPart[part] ||= []).push(...tri);
      }
      if (/_Eyes$/.test(nd.name)) append(eyes, verts, idx);
      else for (const [part, tris] of Object.entries(byPart)) append(P[part], verts, tris);
    }
  });
  const at = (n) => new Vector3().setFromMatrixPosition(W[node(n)]);
  const piv = { hips: at('hips'), head: at('head'), armL: at('upperarm.l'), armR: at('upperarm.r'), legL: at('upperleg.l'), legR: at('upperleg.r') };
  return { P, eyes, piv, slot: { L: W[node('handslot.l')], R: W[node('handslot.r')] }, hand: { L: at('hand.l'), R: at('hand.r') } };
}

/** a loose pack item (weapon / shield / quiver) placed with `m` and appended to a part */
function item(buf, name, m) {
  const g = load(path.join(srcDir, 'Assets/gltf', name + '.gltf')), { j } = g, { W } = worldMatrices(j);
  j.nodes.forEach((nd, ni) => {
    if (nd.mesh === undefined) return;
    const mm = m.clone().multiply(W[ni]), nm = new Matrix3().getNormalMatrix(mm);
    for (const pr of j.meshes[nd.mesh].primitives) {
      const pos = read(g, pr.attributes.POSITION), nrm = read(g, pr.attributes.NORMAL), uv = read(g, pr.attributes.TEXCOORD_0);
      const verts = pos.map((p, i) => ({ p: new Vector3(...p).applyMatrix4(mm), n: new Vector3(...nrm[i]).applyMatrix3(nm).normalize(), uv: uv[i] }));
      append(buf, verts, read(g, pr.indices).map((e) => e[0]));
    }
  });
}

/** swing an arm (and whatever it holds) down around its shoulder */
function armDown(C, side) {
  const s = side === 'L' ? 1 : -1;   // source: left arm along +x, right along -x
  const piv = C.piv['arm' + side], q = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -s * ARM_DOWN * Math.PI / 180), buf = C.P['arm' + side];
  buf.pos.forEach((p) => p.sub(piv).applyQuaternion(q).add(piv));
  buf.nrm.forEach((n) => n.applyQuaternion(q));
}

// Held items. `slot` items keep the pack's hand-slot orientation (blades point forward from a hanging arm). The others are set
// upright / aimed by hand: placed at the hand AFTER the arm has come down, `at` = offset in source units (left arm: +x outward,
// right arm: -x outward, +z forward), `rot` = rotation in body space, `k` = size.
const RAD = Math.PI / 180;
const shield = (name) => ({ name, side: 'L', at: [0.2, 0.08, 0.12], rot: new Matrix4().makeRotationY(32 * RAD), k: 1 });
const VARIANTS = {
  W: { char: 'Skeleton_Warrior', held: [{ name: 'Skeleton_Blade', side: 'R', slot: true }, shield('Skeleton_Shield_Small_A')] },
  M: { char: 'Skeleton_Mage', held: [{ name: 'Skeleton_Staff', side: 'R', at: [-0.08, 0.12, 0.08], rot: new Matrix4().makeRotationX(22 * RAD), k: 0.85 }] },
  A: { char: 'Skeleton_Rogue', held: [{ name: 'Skeleton_Crossbow', side: 'R', at: [-0.04, 0, 0.1], rot: new Matrix4().makeRotationX(42 * RAD), k: 0.72 }] },
  D: { char: 'Skeleton_Warrior', held: [{ name: 'Skeleton_Axe', side: 'R', slot: true }, shield('Skeleton_Shield_Large_A')] },   // dark knight
};

const built = {};
let scale = 0;
for (const [key, v] of Object.entries(VARIANTS)) {
  const C = character(v.char);
  for (const h of v.held) if (h.slot) item(C.P['arm' + h.side], h.name, C.slot[h.side]);
  armDown(C, 'L'); armDown(C, 'R');
  for (const h of v.held) {
    if (h.slot) continue;
    const s = h.side === 'L' ? 1 : -1;
    const hand = new Vector3().setFromMatrixPosition(C.slot[h.side]).sub(C.piv['arm' + h.side]).applyAxisAngle(new Vector3(0, 0, 1), -s * ARM_DOWN * RAD).add(C.piv['arm' + h.side]).add(new Vector3(...h.at));
    item(C.P['arm' + h.side], h.name, new Matrix4().makeTranslation(hand.x, hand.y, hand.z).multiply(h.rot).multiply(new Matrix4().makeScale(h.k, h.k, h.k)));
  }
  if (!scale) scale = HEIGHT / Math.max(...C.P.head.pos.filter((p) => Math.abs(p.x) < 0.2).map((p) => p.y), 0);
  built[key] = C;
}

// ---------------------------------------------------------------- scale, mirror, make pivot-relative
const out = [], extras = { posK: POS_K, variants: {} };
for (const [key, C] of Object.entries(built)) {
  let top = 0, minY = 1e9, tris = 0;
  const pivots = {};
  const tf = (p) => new Vector3(-p.x * scale, p.y * scale, p.z * scale);
  for (const k of Object.keys(C.piv)) pivots[k] = tf(C.piv[k]).toArray().map((x) => +x.toFixed(4));
  for (const [part, buf, piv] of [...PARTS.map((p) => [p, C.P[p], p === 'torso' ? 'hips' : p]), ['eyes', C.eyes, 'head']]) {
    const o = tf(C.piv[piv]);
    const pos = buf.pos.map((p) => { const q = tf(p); top = Math.max(top, q.y); minY = Math.min(minY, q.y); return q.sub(o); });
    const nrm = buf.nrm.map((n) => new Vector3(-n.x, n.y, n.z));
    const src = [];
    for (let t = 0; t < buf.idx.length; t += 3) src.push(buf.idx[t], buf.idx[t + 2], buf.idx[t + 1]);   // mirrored: flip the winding
    // simplify (small parts such as the eyes stay whole), then drop the vertices nothing uses any more
    let idx = src;
    if (src.length > 900) idx = Array.from(MeshoptSimplifier.simplify(new Uint32Array(src), new Float32Array(pos.flatMap((p) => p.toArray())), 3, Math.floor(src.length * KEEP / 3) * 3, MAX_ERR)[0]);
    const remap = new Map(), used = [];
    idx = idx.map((i) => { let k = remap.get(i); if (k === undefined) { k = used.length; remap.set(i, k); used.push(i); } return k; });
    tris += idx.length / 3;
    out.push({ name: `${key}_${part}`, pos: used.map((i) => pos[i]), nrm: used.map((i) => nrm[i]), uv: used.map((i) => buf.uv[i]), idx });
  }
  extras.variants[key] = { ...pivots, top: +top.toFixed(3) };
  console.log(key, 'tris', tris, 'top', top.toFixed(2), 'minY', minY.toFixed(2), 'hips', pivots.hips, 'armR', pivots.armR);
}

// ---------------------------------------------------------------- atlas (256 px lossless WebP)
const tmp = path.join(os.tmpdir(), 'skel_atlas_' + process.pid + '.webp');
execFileSync('python3', ['-I', '-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").resize((256, 256), Image.LANCZOS).save(sys.argv[2], "WEBP", lossless=True, method=6)',
  path.join(srcDir, 'Textures/skeleton_texture.png'), tmp]);
const atlas = fs.readFileSync(tmp); fs.unlinkSync(tmp);

// ---------------------------------------------------------------- write the GLB
const chunks = []; let binLen = 0, fallbackLen = 0;
const push = (buf) => { const off = binLen; chunks.push(buf); binLen += buf.length; const pad = (4 - (binLen % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); binLen += pad; } return off; };
const j = {
  asset: { version: '2.0', generator: 'bake_skeletons.mjs' },
  extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'],
  extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'],
  scene: 0, scenes: [{ nodes: [], extras }], nodes: [], meshes: [], accessors: [], bufferViews: [],
  materials: [{ name: 'skeleton', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.8 } }],
  textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }], images: [], buffers: [],
};
/** one meshopt-compressed buffer view */
function view(data, count, stride, mode, target) {
  const enc = Buffer.from(MeshoptEncoder.encodeGltfBuffer(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), count, stride, mode));
  const off = push(enc), at = fallbackLen; fallbackLen += Math.ceil((count * stride) / 4) * 4;
  j.bufferViews.push({ buffer: 1, byteOffset: at, byteLength: count * stride, ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}), target,
    extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: off, byteLength: enc.length, byteStride: stride, count, mode } } });
  return j.bufferViews.length - 1;
}
const acc = (o) => { j.accessors.push(o); return j.accessors.length - 1; };
for (const m of out) {
  const n = m.pos.length, P = new Int16Array(n * 4), N = new Int8Array(n * 4), U = new Uint16Array(n * 2), I = new Uint16Array(m.idx);
  const mn = [32767, 32767, 32767], mx = [-32767, -32767, -32767];
  m.pos.forEach((p, i) => p.toArray().forEach((x, c) => { const q = Math.round((x / POS_K) * 32767); if (Math.abs(q) > 32767) throw new Error('POS_K too small'); P[i * 4 + c] = q; mn[c] = Math.min(mn[c], q); mx[c] = Math.max(mx[c], q); }));
  m.nrm.forEach((v, i) => v.toArray().forEach((x, c) => (N[i * 4 + c] = Math.round(x * 127))));
  m.uv.forEach((u, i) => u.forEach((x, c) => (U[i * 2 + c] = Math.round(Math.min(1, Math.max(0, x)) * 65535))));
  const attributes = {
    POSITION: acc({ bufferView: view(P, n, 8, 'ATTRIBUTES', 34962), componentType: 5122, normalized: true, count: n, type: 'VEC3', min: mn, max: mx }),
    NORMAL: acc({ bufferView: view(N, n, 4, 'ATTRIBUTES', 34962), componentType: 5120, normalized: true, count: n, type: 'VEC3' }),
    TEXCOORD_0: acc({ bufferView: view(U, n, 4, 'ATTRIBUTES', 34962), componentType: 5123, normalized: true, count: n, type: 'VEC2' }),
  };
  const indices = acc({ bufferView: view(I, I.length, 2, 'TRIANGLES', 34963), componentType: 5123, count: I.length, type: 'SCALAR' });
  j.meshes.push({ name: m.name, primitives: [{ attributes, indices, material: 0 }] });
  j.scenes[0].nodes.push(j.nodes.length); j.nodes.push({ name: m.name, mesh: j.meshes.length - 1 });
}
const aOff = push(atlas);
j.bufferViews.push({ buffer: 0, byteOffset: aOff, byteLength: atlas.length });
j.images.push({ mimeType: 'image/webp', bufferView: j.bufferViews.length - 1 });
j.buffers = [{ byteLength: binLen }, { byteLength: fallbackLen, extensions: { EXT_meshopt_compression: { fallback: true } } }];
let json = Buffer.from(JSON.stringify(j)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + binLen, 8); head.writeUInt32LE(json.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binLen, 0); bh.writeUInt32LE(0x004e4942, 4);
fs.writeFileSync(outPath, Buffer.concat([head, json, bh, ...chunks]));
console.log('wrote', outPath, fs.statSync(outPath).size, 'bytes');
