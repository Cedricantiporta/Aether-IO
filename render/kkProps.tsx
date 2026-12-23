// KayKit structure / prop pieces (public/models/kk_props.glb, built by art/tools/build_kk_props.mjs; CC0). The pieces keep their pack
// size + origin and carry the pack's palette as vertex colours, so they merge / instance with the same vertex-colour materials as the
// code-built scenery: no texture, no new material, no extra draw call. Loading is non-suspending: `useKK()` is null until the GLB is in
// and every user keeps its old code-built geometry as the fallback.
// `KB` = util.GB (the low-poly builder) plus `kit(data, piece, pos, rot, scale, opts)`, so real pieces and small primitives merge into one mesh.
import { useEffect, useState } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BASE } from './models';
import { GB } from './util';

export type KK = Record<string, BufferGeometry>;
export interface KKOpts { /** multiplied into every colour */ tint?: string; /** recolours the grey (stone / iron) parts */ metal?: string; /** recolours the coloured (wood / cloth) parts */ wood?: string; /** [bottom, top] brightness gradient */ shade?: [number, number] }

let data: KK | null = null, pending: Promise<KK> | null = null;

/** De-quantize one mesh to plain non-indexed float position / normal / color (the layout GB builds). */
function bake(m: Mesh): BufferGeometry {
  const g = m.geometry, idx = g.index!, out = new BufferGeometry();
  for (const key of ['position', 'normal', 'color']) {
    const a = g.attributes[key], arr = new Float32Array(idx.count * 3);
    for (let t = 0; t < idx.count; t++) { const i = idx.getX(t); arr[t * 3] = a.getX(i); arr[t * 3 + 1] = a.getY(i); arr[t * 3 + 2] = a.getZ(i); }
    out.setAttribute(key, new Float32BufferAttribute(arr, 3));
  }
  out.applyMatrix4(m.matrixWorld);   // (the quantization scale / offset lives on the node; normals are renormalised)
  return out;
}

export function loadKK(): Promise<KK> {
  return (pending ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`${BASE}models/kk_props.glb`).then((gltf) => {
    const kit: KK = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh) kit[o.name] = bake(o as Mesh); });
    return (data = kit);
  }).catch((e) => { pending = null; throw e; }));
}

export function useKK(): KK | null {
  const [kit, setKit] = useState<KK | null>(data);
  useEffect(() => {
    if (kit) return;
    let on = true;
    loadKK().then((k) => { if (on) setKit(k); }).catch(() => { /* offline: the code-built fallback stays */ });
    return () => { on = false; };
  }, [kit]);
  return kit;
}

const _c = new Color();
export class KB extends GB {
  kit(kit: KK, name: string, pos: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scl: [number, number, number] | number = 1, o: KKOpts = {}): this {
    const g = kit[name].clone();
    const col = g.attributes.color, p = g.attributes.position;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; }
    const sh = o.shade ?? [0.9, 1.06], span = Math.max(1e-4, hi - lo);
    for (let i = 0; i < col.count; i++) {
      let r = col.getX(i), gg = col.getY(i), b = col.getZ(i);
      const max = Math.max(r, gg, b), grey = max - Math.min(r, gg, b) < max * 0.45, lum = r * 0.3 + gg * 0.6 + b * 0.1;
      if (grey && o.metal) { _c.set(o.metal).multiplyScalar(lum / 0.3); r = _c.r; gg = _c.g; b = _c.b; }
      else if (!grey && o.wood) { _c.set(o.wood).multiplyScalar(lum / 0.17); r = _c.r; gg = _c.g; b = _c.b; }
      if (o.tint) { _c.set(o.tint); r *= _c.r; gg *= _c.g; b *= _c.b; }
      const k = sh[0] + (sh[1] - sh[0]) * ((p.getY(i) - lo) / span);
      col.setXYZ(i, r * k, gg * k, b * k);
    }
    this.addColored(g, pos, rot, scl);
    g.dispose();
    return this;
  }
}

/** Splits the orange / yellow flame triangles of a built geometry into their own (emissive) geometry. */
export function splitFlame(geo: BufferGeometry): { body: BufferGeometry; glow: BufferGeometry } {
  const c = geo.attributes.color, body: number[] = [], glow: number[] = [];
  for (let t = 0; t < c.count; t += 3) {
    let hot = true;
    for (let k = 0; k < 3; k++) if (!(c.getX(t + k) > 0.55 && c.getY(t + k) > 0.15 && c.getZ(t + k) < 0.2)) hot = false;
    (hot ? glow : body).push(t, t + 1, t + 2);
  }
  const pick = (ids: number[]): BufferGeometry => {
    const g = new BufferGeometry();
    for (const key of ['position', 'normal', 'color']) {
      const a = geo.attributes[key], arr = new Float32Array(Math.max(3, ids.length) * 3);
      ids.forEach((i, n) => { arr[n * 3] = a.getX(i); arr[n * 3 + 1] = a.getY(i); arr[n * 3 + 2] = a.getZ(i); });
      g.setAttribute(key, new Float32BufferAttribute(arr, 3));
    }
    g.computeBoundingSphere();
    return g;
  };
  const out = { body: pick(body), glow: pick(glow) };
  geo.dispose();
  return out;
}

/** The standing brazier: a short round pillar with the pack's torch basket on top (flame split off as the glow mesh). */
export function kkBrazier(kit: KK, o: KKOpts = {}): { body: BufferGeometry; glow: BufferGeometry } {
  const b = new KB([1, 1]);
  b.kit(kit, 'pillar', [0, 0, 0], [0, 0, 0], [0.75, 0.34, 0.75], { shade: [1.2, 1.55], ...o }).kit(kit, 'torch_lit', [0, 1.85, 0], [0, 0, 0], 2.3, { shade: [1, 1], ...o, wood: undefined });
  b.cone(0.4, 0.95, 6, [0, 2.95, 0], '#ff9a2a', [0, 0, 0], 1, [1, 1]).cone(0.22, 0.7, 5, [0.1, 2.85, 0.05], '#ffc028', [0, 0, 0], 1, [1, 1]);   // (a taller, livelier flame)
  return splitFlame(b.build());
}
