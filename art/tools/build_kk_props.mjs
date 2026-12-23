// Builds public/models/kk_props.glb: the KayKit (CC0) structure / prop pieces used by render/kkProps.tsx.
// Every piece keeps its original size and origin; the pack's flat palette atlas is baked into vertex colours (COLOR_0, linear),
// so the download has NO texture and the game draws the pieces with its ordinary vertex-colour materials.
// Setup (outside the repo): npm i @gltf-transform/core@4.1.1 @gltf-transform/extensions@4.1.1 @gltf-transform/functions@4.1.1 meshoptimizer@0.22.0 pngjs
// Usage (from that folder): node <repo>/art/tools/build_kk_props.mjs <folder holding the unpacked KayKit-* repos> <repo>/public/models/kk_props.glb
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const need = createRequire(path.join(process.cwd(), 'x.js'));
const { NodeIO, Document } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { quantize, weld } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');
const { PNG } = need('pngjs');

const [kk, out] = process.argv.slice(2);
if (!kk || !out) { console.error('usage: build_kk_props.mjs <kaykit dir> <out.glb>'); process.exit(1); }
const D = 'KayKit-Dungeon-Remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf';
const H = 'KayKit-Halloween-Bits-1.0/addons/kaykit_halloween_bits/Assets/gltf';
const M = 'KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf';

/** piece name -> [source file, node to take (default: every mesh node), keep the node's own translation (default true)] */
const PIECES = {};
const add = (dir, file, name = file.replace(/\..*$/, ''), node, local) => { PIECES[name] = [`${dir}/${file}`, node, local]; };
for (const f of ['box_large', 'box_small', 'barrel_large', 'barrel_small', 'wall', 'wall_broken', 'wall_archedwindow_open', 'pillar', 'torch_lit', 'banner_white', 'banner_patternA_white', 'rubble_half']) add(D, `${f}.gltf.glb`);
add(D, 'chest.glb', 'chest', 'chest'); add(D, 'chest.glb', 'chest_lid', 'chest_lid', true);   // (the lid stays in its hinge space)
add(D, 'floor_tile_big_spikes.glb', 'spike_plate', 'floor_tile_big_spikes'); add(D, 'floor_tile_big_spikes.glb', 'spikes', 'spikes');
for (const f of ['grave_A', 'grave_B', 'gravestone', 'gravemarker_A', 'fence_pillar', 'fence_pillar_broken', 'fence', 'fence_broken', 'arch', 'skull', 'ribcage', 'bone_A', 'bone_C', 'shrine_candles', 'lantern_standing']) add(H, `${f}.gltf`);
add(H, 'pillar.gltf', 'grave_pillar');
add(M, 'buildings/red/building_tower_base_red.gltf', 'tower_base');
add(M, 'decoration/props/wheelbarrow.gltf', 'wheelbarrow');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const texCache = new Map();
const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
function sample(img, u, v) {
  const x = Math.min(img.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * img.width)));
  const y = Math.min(img.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * img.height)));
  const i = (y * img.width + x) * 4;
  return [lin(img.data[i] / 255), lin(img.data[i + 1] / 255), lin(img.data[i + 2] / 255)];
}
const pngOf = (tex) => { let p = texCache.get(tex); if (!p) texCache.set(tex, (p = PNG.sync.read(Buffer.from(tex.getImage())))); return p; };

const outDoc = new Document();
const buf = outDoc.createBuffer();
const scene = outDoc.createScene();
const mat = outDoc.createMaterial('kk').setRoughnessFactor(0.9).setMetallicFactor(0);
let total = 0;
for (const [name, [rel, only, local]] of Object.entries(PIECES)) {
  const doc = await io.read(path.join(kk, rel));
  const pos = [], nrm = [], col = [];
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || (only && node.getName() !== only)) continue;
    const m = node.getWorldMatrix();
    for (const prim of mesh.listPrimitives()) {
      const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), U = prim.getAttribute('TEXCOORD_0'), idx = prim.getIndices();
      const pm = prim.getMaterial(), tex = pm.getBaseColorTexture(), fac = pm.getBaseColorFactor(), img = tex ? pngOf(tex) : null;
      const n = idx ? idx.getCount() : P.getCount();
      const v = [0, 0, 0], nn = [0, 0, 0], uv = [0, 0];
      for (let t = 0; t < n; t++) {
        const i = idx ? idx.getScalar(t) : t;
        P.getElement(i, v); N.getElement(i, nn);
        if (local) { pos.push(v[0], v[1], v[2]); nrm.push(...nn); }
        else {
          pos.push(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
          const x = m[0] * nn[0] + m[4] * nn[1] + m[8] * nn[2], y = m[1] * nn[0] + m[5] * nn[1] + m[9] * nn[2], z = m[2] * nn[0] + m[6] * nn[1] + m[10] * nn[2], l = Math.hypot(x, y, z) || 1;
          nrm.push(x / l, y / l, z / l);
        }
        let c = [1, 1, 1];
        if (img && U) { U.getElement(i, uv); c = sample(img, uv[0], uv[1]); }
        col.push(c[0] * fac[0], c[1] * fac[1], c[2] * fac[2]);
      }
    }
  }
  if (!pos.length) throw new Error('empty piece ' + name);
  const acc = (arr) => outDoc.createAccessor().setType('VEC3').setArray(new Float32Array(arr)).setBuffer(buf);
  const prim = outDoc.createPrimitive().setAttribute('POSITION', acc(pos)).setAttribute('NORMAL', acc(nrm)).setAttribute('COLOR_0', acc(col)).setMaterial(mat);
  scene.addChild(outDoc.createNode(name).setMesh(outDoc.createMesh(name).addPrimitive(prim)));
  total += pos.length / 9;
}
await MeshoptEncoder.ready;
await outDoc.transform(weld(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
outDoc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(out, outDoc);
console.log(Object.keys(PIECES).length, 'pieces,', total, 'tris,', (fs.statSync(out).size / 1024).toFixed(0), 'KB');
