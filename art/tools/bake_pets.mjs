// Bakes the companion pets (CC0 models, see public/models/CREDITS.md) into public/models/creatures/pets_v1.bin,
// the same 'AMN1' format as monsters_v1.bin (read by render/skinnedInstances.ts, drawn by render/petSkin.ts).
// Per pet: a source rig with its real clips, chibi bone scaling, new big bright eyes, recolour and accessories.
// Usage: node art/tools/bake_pets.mjs <source dir> [out.bin] [--only=blob,bat]
//   <source dir> holds:  mon/*.gltf + mon/Atlas_Monsters.png   (Quaternius Ultimate Monsters + animals)
//                        fish/Whale.fbx                        (Quaternius Animated Fish Pack)
//                        animals2/Cat.fbx                      (Quaternius Animal Pack Vol.2)
//                        kaykit/chest.glb                      (KayKit Dungeon Remastered)
import { readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';
import { RECIPES } from './pet_recipes.mjs';
await MeshoptSimplifier.ready;
globalThis.self = globalThis; globalThis.window = globalThis;
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
console.warn = () => {};

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const SRC = args[0];
const OUT = args[1] || new URL('../../public/models/creatures/pets_v1.bin', import.meta.url).pathname;
if (!SRC) throw new Error('usage: node bake_pets.mjs <source dir> [out.bin]');
const FPS = 10;
const LOOP = new Set(['idle', 'move', 'run']);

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
  return { at: (u, v) => { const x = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y = Math.min(h - 1, Math.max(0, Math.floor(v * h))), i = (y * w + x) * bpp; if (ct === 3) { const k = px[i] * 3; return (plte[k] << 16) | (plte[k + 1] << 8) | plte[k + 2]; } return (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; } };
}
const lin2srgb = (c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
const V3 = THREE.Vector3, M4 = THREE.Matrix4;

// ------------------------------------------------------------------ sources
// A source is { names, verts, tris, anims: {name: duration}, pose(name, t, boneScale) -> { skin: M4[], world: M4[] } }
function topTwo(list) {
  const top = list.sort((a, b) => b[1] - a[1]).slice(0, 2), sum = top.reduce((s, e) => s + e[1], 0) || 1;
  return { j0: top[0]?.[0] ?? 0, j1: top[1]?.[0] ?? top[0]?.[0] ?? 0, w0: top[1] ? top[0][1] / sum : 1 };
}

function gltfSource(file) {
  const raw = readFileSync(file);
  let d, bin = null;
  if (file.endsWith('.glb')) { const n = raw.readUInt32LE(12); d = JSON.parse(raw.subarray(20, 20 + n)); bin = raw.subarray(28 + n); }
  else d = JSON.parse(raw);
  const bufs = d.buffers.map((b) => (b.uri ? Buffer.from(b.uri.slice(b.uri.indexOf(',') + 1), 'base64') : bin));
  const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, CT = { 5121: [1, 'readUInt8', 255], 5123: [2, 'readUInt16LE', 65535], 5125: [4, 'readUInt32LE', 1], 5126: [4, 'readFloatLE', 1], 5120: [1, 'readInt8', 127], 5122: [2, 'readInt16LE', 32767] };
  const acc = (i) => {
    const a = d.accessors[i], v = d.bufferViews[a.bufferView], n = SIZE[a.type], [sz, fn, norm] = CT[a.componentType];
    const stride = v.byteStride || n * sz, base = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Array(a.count * n);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { let x = bufs[v.buffer][fn](base + k * stride + c * sz); if (a.normalized) x /= norm; out[k * n + c] = x; }
    return out;
  };
  let tex = null;
  if (d.images?.[0]?.bufferView !== undefined) { const v = d.bufferViews[d.images[0].bufferView]; tex = decodePng(bufs[v.buffer].subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); }
  else { try { tex = decodePng(readFileSync(file.replace(/[^/]+$/, 'Atlas_Monsters.png'))); } catch { /* untextured */ } }
  const N = d.nodes, parent = new Array(N.length).fill(-1);
  N.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
  const skin = d.skins?.[0];
  const joints = skin ? skin.joints : N.map((_, i) => i);
  const names = joints.map((j) => N[j].name || '');
  const ibm = skin ? acc(skin.inverseBindMatrices) : null;
  const verts = [], tris = [];
  for (let ni = 0; ni < N.length; ni++) {
    const n = N[ni]; if (n.mesh === undefined) continue;
    if (/weapon|trident/i.test(n.name || '')) continue;
    for (const p of d.meshes[n.mesh].primitives) {
      const pos = acc(p.attributes.POSITION), nor = acc(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : null;
      const jn = p.attributes.JOINTS_0 !== undefined ? acc(p.attributes.JOINTS_0) : null, wt = jn ? acc(p.attributes.WEIGHTS_0) : null, idx = acc(p.indices), base = verts.length;
      const mat = d.materials[p.material], t = mat.pbrMetallicRoughness?.baseColorTexture, f = mat.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1];
      for (let i = 0; i < pos.length / 3; i++) {
        const w = new Map();
        if (jn) for (let k = 0; k < 4; k++) { const x = wt[i * 4 + k]; if (x > 0) { let j = jn[i * 4 + k]; while (/^(Thumb|Index|Middle|Ring|Pinky)\d|^Ear[2-4]\.|^Tail[2468]$/.test(names[j])) j = joints.indexOf(parent[joints[j]]); w.set(j, (w.get(j) || 0) + x); } }
        else w.set(ni, 1);
        verts.push({ p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], color: t && uv && tex ? tex.at(uv[i * 2], uv[i * 2 + 1]) : (lin2srgb(f[0]) << 16) | (lin2srgb(f[1]) << 8) | lin2srgb(f[2]), mat: t ? '' : mat.name, ...topTwo([...w]) });
      }
      for (const i of idx) tris.push(base + i);
    }
  }
  const anims = Object.fromEntries((d.animations || []).map((a) => [a.name.split('|').pop(), a]));
  const durations = Object.fromEntries(Object.entries(anims).map(([k, a]) => [k, Math.max(...a.samplers.map((s) => { const t = acc(s.input); return t[t.length - 1]; }))]));
  const pose = (name, time, boneScale = {}) => {
    const local = N.map((r) => ({ t: r.translation || [0, 0, 0], q: r.rotation || [0, 0, 0, 1], s: r.scale || [1, 1, 1], m: r.matrix }));
    for (const ch of anims[name] ? anims[name].channels : []) {
      const s = anims[name].samplers[ch.sampler], times = (s._t ||= acc(s.input)), vals = (s._v ||= acc(s.output)), path = ch.target.path;
      if (path === 'weights') continue;
      const n = path === 'rotation' ? 4 : 3, cubic = s.interpolation === 'CUBICSPLINE', step = cubic ? n * 3 : n, off = cubic ? n : 0;
      let k = 0; while (k < times.length - 1 && times[k + 1] <= time) k++;
      const k1 = Math.min(times.length - 1, k + 1), span = times[k1] - times[k];
      const u = span > 0 && s.interpolation !== 'STEP' ? Math.min(1, Math.max(0, (time - times[k]) / span)) : 0;
      const a = vals.slice(k * step + off, k * step + off + n), b = vals.slice(k1 * step + off, k1 * step + off + n);
      let sign = 1; if (n === 4 && a.reduce((t, x, i) => t + x * b[i], 0) < 0) sign = -1;
      const out = a.map((x, i) => x + (b[i] * sign - x) * u);
      if (n === 4) { const l = Math.hypot(...out); out.forEach((x, i) => (out[i] = x / l)); }
      local[ch.target.node][path === 'rotation' ? 'q' : path === 'translation' ? 't' : 's'] = out;
    }
    const W = new Array(N.length);
    const get = (i) => {
      if (W[i]) return W[i];
      const l = local[i], k = boneScale[N[i].name] ?? 1;
      const m = l.m ? new M4().fromArray(l.m) : new M4().compose(new V3(...l.t), new THREE.Quaternion(...l.q), new V3(...l.s).multiplyScalar(k));
      return (W[i] = parent[i] < 0 ? m : get(parent[i]).clone().multiply(m));
    };
    for (let i = 0; i < N.length; i++) get(i);
    return { skin: joints.map((j, i) => (ibm ? W[j].clone().multiply(new M4().fromArray(ibm, i * 16)) : W[j].clone())), world: joints.map((j) => W[j]) };
  };
  return { names, verts, tris, durations, pose };
}

function fbxSource(file) {
  const b = readFileSync(file), root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
  root.updateMatrixWorld(true);
  let mesh = null; root.traverse((n) => { if (n.isSkinnedMesh && !mesh) mesh = n; });
  const bones = mesh.skeleton.bones, names = bones.map((x) => x.name), g = mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal;
  const mats = [].concat(mesh.material), groups = g.groups.length ? g.groups : [{ start: 0, count: pos.count, materialIndex: 0 }];
  const verts = [], tris = [];
  for (const gr of groups) for (let k = gr.start; k < gr.start + gr.count; k++) {
    const i = g.index ? g.index.getX(k) : k, w = new Map();
    for (let c = 0; c < 4; c++) { const x = g.attributes.skinWeight.getComponent(i, c); if (x > 0) { const j = g.attributes.skinIndex.getComponent(i, c); w.set(j, (w.get(j) || 0) + x); } }
    tris.push(verts.length);
    verts.push({ p: [pos.getX(i), pos.getY(i), pos.getZ(i)], n: [nor.getX(i), nor.getY(i), nor.getZ(i)], color: 0x808080, mat: mats[gr.materialIndex].name, ...topTwo([...w]) });
  }
  const clips = Object.fromEntries(root.animations.map((a) => [a.name.split('|').pop(), a]));
  const mixer = new THREE.AnimationMixer(root);
  const rest = bones.map((x) => x.scale.clone());
  const pose = (name, time, boneScale = {}) => {
    mixer.stopAllAction(); bones.forEach((x, i) => x.scale.copy(rest[i]));
    if (clips[name]) { mixer.clipAction(clips[name]).reset().play(); mixer.setTime(Math.min(time, clips[name].duration - 1e-4)); }
    bones.forEach((x) => { if (boneScale[x.name]) x.scale.multiplyScalar(boneScale[x.name]); });
    root.updateMatrixWorld(true);
    return { skin: bones.map((x, i) => x.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[i]).multiply(mesh.bindMatrix)), world: bones.map((x) => x.matrixWorld.clone()) };
  };
  return { names, verts, tris, durations: Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, c.duration])), pose };
}

// ------------------------------------------------------------------ one pet
/** Connected patches of one colour (used to find eyeballs, horns, noses ...). */
function components(verts, tris) {
  const id = new Map(), up = [];
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  const node = (v) => { const k = v.p.map((x) => Math.round(x * 2000)).join(',') + ',' + v.color + v.mat; let i = id.get(k); if (i === undefined) { i = up.length; up.push(i); id.set(k, i); } return i; };
  for (let t = 0; t < tris.length; t += 3) { const a = node(verts[tris[t]]), b = node(verts[tris[t + 1]]), c = node(verts[tris[t + 2]]); up[find(a)] = find(b); up[find(b)] = find(c); }
  const comps = new Map();
  for (let t = 0; t < tris.length; t += 3) {
    const r = find(node(verts[tris[t]])); let c = comps.get(r);
    if (!c) comps.set(r, (c = { color: verts[tris[t]].color, mat: verts[tris[t]].mat, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], tris: [], bone: verts[tris[t]].j0 }));
    c.tris.push(t);
    for (let q = 0; q < 3; q++) { const p = verts[tris[t + q]].q; for (let k = 0; k < 3; k++) { c.min[k] = Math.min(c.min[k], p[k]); c.max[k] = Math.max(c.max[k], p[k]); } }
  }
  for (const c of comps.values()) { c.c = c.min.map((x, k) => (x + c.max[k]) / 2); c.s = c.max.map((x, k) => x - c.min[k]); }
  return [...comps.values()];
}

function bake(key, R) {
  const src = R.source.endsWith('.fbx') ? fbxSource(`${SRC}/${R.source}`) : gltfSource(`${SRC}/${R.source}`);
  const { names } = src, scale = R.bones || {};
  let verts = src.verts, tris = src.tris;
  const rig = R.rig ? R.rig(src) : null;   // synthetic bones / clips (the chest)
  if (rig) Object.assign(src, rig);
  const clipMap = R.clips;
  const idle = [].concat(clipMap.idle)[0];
  const P0 = src.pose(idle, 0, scale);
  const yaw = new M4().makeRotationY(R.yaw ?? 0);
  const skinned = (S, v, out = new V3()) => {
    const a = new V3(...v.p).applyMatrix4(S[v.j0]), b = new V3(...v.p).applyMatrix4(S[v.j1]);
    return out.copy(a).multiplyScalar(v.w0).addScaledVector(b, 1 - v.w0);
  };
  // normalise: feet on y = 0, centred, height 1 (idle frame 0)
  const box = new THREE.Box3();
  for (const i of tris) box.expandByPoint(skinned(P0.skin, verts[i]).applyMatrix4(yaw));
  const k = 1 / (box.max.y - box.min.y), ctr = box.getCenter(new V3());
  const sq = R.squash || [1, 1, 1];   // chibi: wider / shorter than the real animal
  const Norm = new M4().makeScale(k * sq[0], k * sq[1], k * sq[2]).multiply(new M4().makeTranslation(-ctr.x, -box.min.y, -ctr.z)).multiply(yaw);
  const S0 = P0.skin.map((m) => Norm.clone().multiply(m));
  for (const v of verts) { const q = skinned(S0, v); v.q = [q.x, q.y, q.z]; const nm = new V3(...v.n).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(S0[v.j0])); v.qn = [nm.x, nm.y, nm.z]; }

  // --- builder handed to the recipe: everything in the normalised idle pose (height 1, feet y 0, facing +z)
  const extra = [];
  const boneIx = (re) => { if (typeof re === 'number') return re; let i = names.findIndex((n) => n === re); if (i < 0) i = names.findIndex((n) => new RegExp(re, 'i').test(n)); if (i < 0) throw new Error(`${key}: no bone ${re} in ${names.join(' ')}`); return i; };
  const colorFix = new Map();
  const put = (bone, pts, nrms, idx, color, glow) => {
    const j = boneIx(bone), inv = S0[j].clone().invert(), base = verts.length;
    pts.forEach((p, i) => {
      const b = p.clone().applyMatrix4(inv), n = nrms[i].clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(inv));
      verts.push({ p: [b.x, b.y, b.z], n: [n.x, n.y, n.z], q: [p.x, p.y, p.z], color, mat: glow ? 'glow' : '', j0: j, j1: j, w0: 1, extra: true });
    });
    for (const i of idx) extra.push(base + i);
  };
  const geo = (bone, g, color, { at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1], glow = false, flat = false } = {}) => {
    if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); }
    const m = new M4().compose(new V3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new V3(...size));
    const nm = new THREE.Matrix3().getNormalMatrix(m), pa = g.attributes.position, na = g.attributes.normal;
    const pts = [], nrms = [];
    for (let i = 0; i < pa.count; i++) { pts.push(new V3().fromBufferAttribute(pa, i).applyMatrix4(m)); nrms.push(new V3().fromBufferAttribute(na, i).applyMatrix3(nm).normalize()); }
    put(bone, pts, nrms, g.index ? Array.from(g.index.array) : pts.map((_, i) => i), color, glow);
  };
  const B = {
    names, bone: boneIx,
    /** a point given in a bone's own space (rigid models), as an idle-pose point */
    local: (bone, at) => new V3(...at).applyMatrix4(S0[boneIx(bone)]).toArray(),
    /** model units -> idle-pose units */ unit: k,
    /** bounds of the source vertices mainly carried by the bones matching `re` */
    bb(re) {
      const x = new RegExp(re || '.', 'i'), b = new THREE.Box3();
      for (const i of tris) { const v = verts[i]; if (x.test(names[v.w0 >= 0.5 ? v.j0 : v.j1])) b.expandByPoint(new V3(...v.q)); }
      if (b.isEmpty()) throw new Error(`${key}: no vertices on ${re}`);
      return { min: b.min.toArray(), max: b.max.toArray(), c: b.getCenter(new V3()).toArray(), s: b.getSize(new V3()).toArray() };
    },
    ell: (bone, at, r, color, o = {}) => geo(bone, new THREE.SphereGeometry(1, o.seg || 8, o.rows || 5), color, { ...o, at, size: r }),
    ico: (bone, at, r, color, o = {}) => geo(bone, new THREE.IcosahedronGeometry(1, o.detail || 0), color, { flat: true, ...o, at, size: r }),
    /** cone / tapered limb from `a` to `b` */
    cone(bone, a, b, r, color, o = {}) {
      const A = new V3(...a), D = new V3(...b).sub(A), L = D.length(), g = new THREE.CylinderGeometry(o.tip ?? 0, r, L, o.seg || 7, 1, false);
      g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), D.normalize()));
      if (o.flatten) g.scale(1, 1, o.flatten);
      geo(bone, g, color, { ...o, at: a });
    },
    torus: (bone, at, R1, r, color, o = {}) => geo(bone, new THREE.TorusGeometry(R1, r, 5, o.seg || 20, o.arc ?? Math.PI * 2), color, { ...o, at }),
    /** flat double-sided fan (wing membrane, leaf) */
    fan(bone, pts, color, o = {}) {
      const P = pts.map((p) => new V3(...p)), n = new V3().subVectors(P[1], P[0]).cross(new V3().subVectors(P[2], P[0])).normalize();
      for (const s of [1, -1]) {
        const idx = [];
        for (let i = 1; i + 1 < P.length; i++) idx.push(0, s > 0 ? i : i + 1, s > 0 ? i + 1 : i);
        const off = n.clone().multiplyScalar(s * 0.004);
        put(bone, P.map((p) => p.clone().add(off)), P.map(() => n.clone().multiplyScalar(s)), idx, color, o.glow);
      }
    },
    /** Big friendly Nintendo eyes: dark glossy oval, coloured lower iris, two white glints. `dir` is where it looks. */
    eye(bone, at, r, { iris = 0x6a3a1a, dir = [0, 0, 1], white = false } = {}) {
      const d = new V3(...dir).normalize(), yw = Math.atan2(d.x, d.z), pit = -Math.asin(d.y);
      const rot = [pit, yw, 0];
      const local = (x, y, z) => new V3(x * r, y * r, z * r).applyEuler(new THREE.Euler(pit, yw, 0, 'YXZ')).add(new V3(...at)).toArray();
      const o = { rot, seg: 8, rows: 5 }, tiny = { rot, seg: 6, rows: 4 };
      if (white) B.ell(bone, local(0, 0, -0.12), [r * 1.2, r * 1.32, r * 0.5], 0xffffff, o);
      B.ell(bone, at, [r * 0.92, r * 1.1, r * 0.52], 0x1c1430, { rot, seg: 10, rows: 7 });
      B.ell(bone, local(0, -0.45, 0.3), [r * 0.62, r * 0.46, r * 0.26], iris, o);
      B.ell(bone, local(0, -0.05, 0.4), [r * 0.46, r * 0.5, r * 0.17], 0x0c0818, o);
      B.ell(bone, local(-0.28, 0.42, 0.48), [r * 0.3, r * 0.34, r * 0.14], 0xffffff, { ...tiny, glow: true });
      B.ell(bone, local(0.34, -0.36, 0.52), [r * 0.14, r * 0.14, r * 0.08], 0xffffff, { ...tiny, glow: true });
    },
    blush(bone, at, r, dir = [0, 0, 1]) { const d = new V3(...dir).normalize(); B.ell(bone, at, [r, r * 0.62, r * 0.35], 0xff8fa0, { rot: [0, Math.atan2(d.x, d.z), 0], seg: 7, rows: 4 }); },
    /** removes the pack's sleepy eyeballs and returns their place: [{ at, r, bone }] (left, right) */
    takeEyes() {
      const WHITE = 0x8f92a0, PUPIL = 0x1e1f22, cs = components(verts, tris);
      const whites = cs.filter((c) => c.color === WHITE), pupils = cs.filter((c) => c.color === PUPIL);
      const eyes = whites.filter((w) => w.s[0] < 0.5 && w.s[1] / w.s[0] > 0.55 && w.s[1] / w.s[0] < 1.8 && pupils.some((p) => Math.abs(p.c[0] - w.c[0]) < w.s[0] * 0.5 && Math.abs(p.c[1] - w.c[1]) < w.s[1] * 0.45 && p.s[0] > p.s[1] * 1.3));
      const drop = new Set();
      for (const e of eyes) for (const c of [e, ...pupils.filter((p) => Math.abs(p.c[0] - e.c[0]) < e.s[0] * 0.6 && Math.abs(p.c[1] - e.c[1]) < e.s[1] * 0.6)]) for (const t of c.tris) drop.add(t);
      tris = tris.filter((_, i) => !drop.has(i - (i % 3)));
      return eyes.map((e) => ({ at: e.c, r: Math.max(e.s[0], e.s[1]) / 2, bone: e.bone })).sort((a, b) => a.at[0] - b.at[0]);
    },
    /** drop connected patches of the source mesh that match the test */
    drop(test) {
      const gone = new Set();
      for (const c of components(verts, tris)) if (test(c)) for (const t of c.tris) gone.add(t);
      tris = tris.filter((_, i) => !gone.has(i - (i % 3)));
    },
    comps: () => components(verts, tris),
    /** recolour the source mesh: fn(sourceColour, material, [x,y,z], normal, bone name) */
    paint(fn) { for (const i of tris) { const v = verts[i]; if (!colorFix.has(v)) colorFix.set(v, fn(v.color, v.mat, v.q, v.qn, names[v.j0])); } },
    /** first hit of the source surface going from `from` along `dir` (null = miss) */
    ray(from, dir) {
      const r = new THREE.Ray(new V3(...from), new V3(...dir).normalize()), a = new V3(), b = new V3(), c = new V3(), at = new V3(); let best = null, bd = 1e9;
      for (let i = 0; i < tris.length; i += 3) if (r.intersectTriangle(a.set(...verts[tris[i]].q), b.set(...verts[tris[i + 1]].q), c.set(...verts[tris[i + 2]].q), false, at)) { const d = at.distanceTo(r.origin); if (d < bd) { bd = d; best = at.toArray(); } }
      return best;
    },
    /** furthest forward point of the source mesh around (x, y): where a face part sits on the surface */
    front(x, y, rad = 0.09) { let z = -1e9; for (const i of tris) { const q = verts[i].q; if (Math.hypot(q[0] - x, q[1] - y) < rad) z = Math.max(z, q[2]); } if (z < -1e8) return rad < 0.5 ? this.front(x, y, rad * 1.5) : 0; return z; },
    /** inflate the source mesh along its normals (chubbier) */
    puff(amount, re = '.') {
      const x = new RegExp(re, 'i'), key3 = (v) => v.q.map((c) => Math.round(c * 2000)).join(','), sum = new Map(), list = [...new Set(tris.map((i) => verts[i]))];
      for (const v of list) { const n = sum.get(key3(v)) || sum.set(key3(v), new V3()).get(key3(v)); n.add(new V3(...v.qn)); }
      const moves = list.filter((v) => x.test(names[v.j0])).map((v) => [v, sum.get(key3(v)).clone().normalize().multiplyScalar(amount)]);
      for (const [v, d] of moves) { const inv = S0[v.j0].clone().invert(), q = new V3(...v.q), a = q.clone().applyMatrix4(inv), c = q.clone().add(d).applyMatrix4(inv); v.p = v.p.map((y, i) => y + c.getComponent(i) - a.getComponent(i)); v.q = q.add(d).toArray(); }
    },
  };
  R.build(B);
  for (const i of tris) verts[i].mat = '';
  for (const [v, c] of colorFix) { if (Array.isArray(c)) [v.color, v.mat] = c; else v.color = c; }

  // --- weld + simplify the source mesh, then append the accessories
  const map = new Map(), welded = [];
  const weld = (i) => {
    const v = verts[i];
    const key2 = v.q.map((x) => Math.round(x * 900)).join(',') + '|' + v.color + v.mat + '|' + (R.flat || v.extra ? v.qn.map((x) => Math.round(x * 6)).join(',') : '') + '|' + v.j0;
    let w = map.get(key2); if (w === undefined) { w = welded.length; welded.push(v); map.set(key2, w); } return w;
  };
  // accessory verts carry their normal in bind space already; give them a pose-space one for the weld key
  for (const i of extra) { const v = verts[i]; if (!v.qn) { const n = new V3(...v.n).transformDirection(S0[v.j0]); v.qn = [n.x, n.y, n.z]; } }
  let body = Uint32Array.from(tris, weld);
  const P = new Float32Array(welded.length * 3), A = new Float32Array(welded.length * 6);
  welded.forEach((v, i) => { P.set(v.q, i * 3); A.set([...v.qn, ((v.color >> 16) & 255) / 255, ((v.color >> 8) & 255) / 255, (v.color & 255) / 255], i * 6); });
  const want = (R.target || 1100) * 3;
  if (body.length > want) [body] = MeshoptSimplifier.simplifyWithAttributes(body, P, 3, A, 6, [0.4, 0.4, 0.4, 1.2, 1.2, 1.2], null, want, 0.08);
  const all = [...body, ...Uint32Array.from(extra, weld)];
  const used = new Map(), V = [], I = [];
  for (const i of all) { let u = used.get(i); if (u === undefined) { u = V.length; V.push(welded[i]); used.set(i, u); } I.push(u); }

  const bones = [...new Set(V.flatMap((v) => [v.j0, v.j1]))].sort((a, b) => a - b), bi = new Map(bones.map((j, i) => [j, i]));
  const clips = {}, frames = [];
  const feet = names.map((n, i) => [i, n]).filter(([, n]) => /foot|paw|^FFB?\./i.test(n) && !/target|pole|ik/i.test(n)).map(([i]) => i);
  const bounds = new THREE.Box3();
  for (const v of V) bounds.expandByPoint(new V3(...v.q));
  for (const [canon, [name, o = {}]] of Object.entries(clipMap).map(([c, x]) => [c, Array.isArray(x) ? x : [x]])) {
    const dur = src.durations[name];
    if (dur === undefined) throw new Error(`${key}: no clip ${name} (${Object.keys(src.durations)})`);
    const loop = LOOP.has(canon), n = Math.max(2, Math.round(Math.min(dur, o.cut ?? 2.2) * (o.fps ?? FPS)) + (loop ? 0 : 1));
    const start = frames.length, track = new Map();
    for (let f = 0; f < n; f++) {
      const t = (f / (loop ? n : n - 1)) * (o.cut ? Math.min(dur, o.cut) : dur), pz = src.pose(name, t, scale);
      frames.push(pz.skin.map((m) => Norm.clone().multiply(m)));
      for (const j of feet) { const z = new V3().setFromMatrixPosition(pz.world[j]).applyMatrix4(Norm).z; const e = track.get(j) || [1e9, -1e9]; e[0] = Math.min(e[0], z); e[1] = Math.max(e[1], z); track.set(j, e); }
    }
    clips[canon] = { start, n, dur: +Math.min(dur, o.cut ?? 99).toFixed(3) };
    if (canon === 'move' || canon === 'run') { const r = [...track.values()].map((e) => e[1] - e[0]); clips[canon].stride = +(r.length ? (2 * r.reduce((a, b) => a + b, 0)) / r.length : 0).toFixed(3); }
  }

  const nv = V.length, ext = Math.ceil(Math.max(...V.flatMap((v) => v.p.map(Math.abs))) * 1.01 * 100) / 100;
  const palKey = (v) => v.color + (v.mat === 'glow' ? 'g' : v.mat === 'soft' ? 's' : '');
  const pal = [...new Set(V.map(palKey))];
  if (pal.length > 255) throw new Error(key + ': palette');
  const pos = new Int16Array(nv * 3), nrm = new Int8Array(nv * 3), col = new Uint8Array(nv), jnt = new Uint8Array(nv * 2), w = new Uint8Array(nv), idx = Uint16Array.from(I);
  V.forEach((v, i) => {
    const nl = Math.hypot(...v.n) || 1;
    for (let c = 0; c < 3; c++) { pos[i * 3 + c] = Math.round((v.p[c] / ext) * 32767); nrm[i * 3 + c] = Math.round((v.n[c] / nl) * 127); }
    col[i] = pal.indexOf(palKey(v)); jnt[i * 2] = bi.get(v.j0); jnt[i * 2 + 1] = bi.get(v.j1); w[i] = Math.round(v.w0 * 255);
  });
  const anim = new Uint16Array(frames.length * bones.length * 12);
  frames.forEach((S, f) => bones.forEach((j, b) => { const m = S[j].elements, o = (f * bones.length + b) * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) anim[o + r * 4 + c] = THREE.DataUtils.toHalfFloat(m[c * 4 + r]); }));
  const out = {
    key, nv, ni: idx.length, body: idx.length, ext, palette: pal.map((p) => parseInt(p, 10)), materials: pal.map((p) => (String(p).endsWith('g') ? 'glow' : String(p).endsWith('s') ? 'soft' : '')), bones: bones.map((j) => names[j]), frames: frames.length, clips,
    size: { w: +(bounds.max.x - bounds.min.x).toFixed(3), d: +(bounds.max.z - bounds.min.z).toFixed(3), top: +bounds.max.y.toFixed(3) },
  };
  const bytes = [pos, nrm, col, jnt, w, idx, anim].reduce((s, a) => s + a.byteLength, 0);
  console.log(key.padEnd(14), 'tris', idx.length / 3, 'verts', nv, 'bones', bones.length, 'frames', frames.length, 'KB', (bytes / 1024).toFixed(0), Object.entries(clips).map(([n, c]) => `${n}:${c.n}${c.stride !== undefined ? ' s' + c.stride : ''}`).join(', '));
  return { out, blobs: [pos, nrm, col, jnt, w, idx, anim] };
}

const models = [], chunks = []; let off = 0;
const push = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), at = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return at; };
for (const [key, def] of Object.entries(RECIPES)) { if (only && !only.includes(key.slice(4))) continue; const r = bake(key, def); r.out.at = r.blobs.map(push); models.push(r.out); }
let json = Buffer.from(JSON.stringify({ fps: FPS, models }));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
const head = Buffer.alloc(8); head.write('AMN1'); head.writeUInt32LE(json.length, 4);
writeFileSync(OUT, Buffer.concat([head, json, ...chunks]));
console.log('wrote', OUT, ((8 + json.length + off) / 1024).toFixed(0), 'KB');
