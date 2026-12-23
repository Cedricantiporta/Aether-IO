// The real skeleton models (KayKit Skeletons, CC0): public/models/skeletons.glb, baked by art/tools/bake_skeletons.mjs into the same
// jointed parts as render/skeletonRig.ts, so render/enemyModels.ts and render/Minions.tsx animate them with their existing poses.
// Variants: W warrior (sword + shield), M mage (staff), A archer (hooded, crossbow), D dark knight (axe + tower shield).
// Loading does not suspend: useSkeletonKit() returns null (callers keep the primitive skeletons) and re-renders once when it is in.
import { useEffect, useState } from 'react';
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshStandardMaterial, Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BASE } from './models';
import { glowOf, type RigDef, type V3 } from './skeletonRig';

export type SkelVariant = 'W' | 'M' | 'A' | 'D';
const PARTS = ['torso', 'head', 'armL', 'armR', 'legL', 'legR'] as const;
type Info = Record<'hips' | 'head' | 'armL' | 'armR' | 'legL' | 'legR', V3> & { top: number };
export interface SkeletonKit { map: Texture; info: Record<SkelVariant, Info>; geo: Record<string, BufferGeometry> }

let kitData: SkeletonKit | null = null, loading = false;
const listeners = new Set<() => void>();

/** quantized / interleaved attribute -> a plain float one */
function floats(a: BufferAttribute, k = 1): BufferAttribute {
  const n = a.itemSize, out = new Float32Array(a.count * n);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a.getComponent(i, c) * k;
  return new BufferAttribute(out, n);
}

export function loadSkeletonKit(): void {
  if (kitData || loading) return;
  loading = true;
  const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder as any);
  l.load(`${BASE}models/skeletons.glb`, (gltf) => {
    const x = gltf.scene.userData as { posK: number; variants: Record<SkelVariant, Info> };
    const geo: Record<string, BufferGeometry> = {};
    let map: Texture | null = null;
    for (const o of gltf.scene.children as Mesh[]) {
      const src = o.geometry, g = new BufferGeometry();
      g.setAttribute('position', floats(src.attributes.position as BufferAttribute, x.posK));
      g.setAttribute('normal', floats(src.attributes.normal as BufferAttribute));
      g.setAttribute('uv', floats(src.attributes.uv as BufferAttribute));
      g.setIndex(src.index);
      g.computeBoundingSphere();
      geo[o.name] = g;
      map = (o.material as MeshStandardMaterial).map;
    }
    kitData = { map: map!, info: x.variants, geo };
    listeners.forEach((f) => f());
  }, undefined, (err) => { loading = false; console.warn('skeleton models failed to load', err); });
}

export const getSkeletonKit = (): SkeletonKit | null => kitData;
export function useSkeletonKit(): SkeletonKit | null {
  const [k, set] = useState<SkeletonKit | null>(kitData);
  useEffect(() => {
    if (kitData) { set(kitData); return; }
    const f = () => set(kitData);
    listeners.add(f); loadSkeletonKit();
    return () => { listeners.delete(f); };
  }, []);
  return k;
}
loadSkeletonKit();

/** enlarge each eye about its own centre so the glow still reads from the game camera */
function bigger(g: BufferGeometry, k = 1.3): BufferGeometry {
  const p = g.attributes.position;
  for (const s of [-1, 1]) {
    let x = 0, y = 0, z = 0, n = 0;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * s > 0) { x += p.getX(i); y += p.getY(i); z += p.getZ(i); n++; }
    if (!n) continue;
    x /= n; y /= n; z /= n;
    for (let i = 0; i < p.count; i++) if (p.getX(i) * s > 0) p.setXYZ(i, x + (p.getX(i) - x) * k, y + (p.getY(i) - y) * k, z + (p.getZ(i) - z) * k + 0.008);
  }
  g.computeBoundingSphere();
  return g;
}

/** A RigDef with its own geometry copies (each consumer adds its own instance attributes); the eyes are the head's glow part, in `eye`. */
export function kitRig(kit: SkeletonKit, v: SkelVariant, eye: string): RigDef {
  const i = kit.info[v];
  const geo = {} as RigDef['geo'];
  for (const p of PARTS) geo[p] = kit.geo[`${v}_${p}`].clone();
  const eyes = bigger(kit.geo[`${v}_eyes`].clone()), c = new Color(eye), n = eyes.attributes.position.count, col = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) c.toArray(col, k * 3);
  eyes.setAttribute('color', new BufferAttribute(col, 3));
  glowOf.set(geo.head, eyes);
  return { hips: i.hips, head: i.head, armL: i.armL, armR: i.armR, legL: i.legL, legR: i.legR, geo, cast: -0.6, aim: -0.75 };
}
