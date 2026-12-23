// The pets' real models (public/models/creatures/pets_v1.bin, baked by art/tools/bake_pets.mjs): one GPU skinned mesh per
// pet actor (render/skinnedInstances.ts, capacity 1) plus the little clip player. Not suspending: until the asset is in
// (or if it fails) render/Pet.tsx draws the creature kit pet.
import { useEffect, useState } from 'react';
import { InstancedMesh, Matrix4 } from 'three';
import { BASE } from './models';
import { clipFrame, loadSkinnedAsset, makeSkinned, type ClipName, type Frame, type SkinnedAsset, type SkinnedModel } from './skinnedInstances';

let asset: SkinnedAsset | null = null;
let loading: Promise<SkinnedAsset | null> | null = null;
export function usePetAsset(): SkinnedAsset | null {
  const [a, setA] = useState(asset);
  useEffect(() => {
    if (a) return;
    let live = true;
    loading ??= loadSkinnedAsset(`${BASE}models/creatures/pets_v1.bin`).then((x) => (asset = x)).catch((e) => { console.warn('pet models', e); loading = null; return null; });
    loading.then((x) => { if (live && x) setA(x); });
    return () => { live = false; };
  }, [a]);
  return a;
}

export interface PetSkin {
  mesh: InstancedMesh;
  /** advance: `clip` (falls back to idle), at `u` (cycles when looping, 0..1 progress otherwise), `dt` drives the cross fade */
  play(clip: ClipName, u: number, loop: boolean, dt: number): void;
  dispose(): void;
}
const I = new Matrix4();
export function makePetSkin(model: SkinnedModel, cast: boolean): PetSkin {
  const s = makeSkinned(model, { capacity: 1, colors: (c, m) => ({ color: c, glow: m === 'glow' ? 0.3 : m === 'soft' ? 0.09 : 0 }) });
  const mesh = new InstancedMesh(s.geometry, s.material, 1);
  mesh.setMatrixAt(0, I);
  mesh.frustumCulled = false;
  mesh.castShadow = cast;
  mesh.customDepthMaterial = s.depthMaterial;
  // the whole model is 1 unit tall afterwards (ears, crystals and halos included)
  mesh.scale.setScalar(1 / (model.size.top || 1));
  const f: Frame = { f0: 0, f1: 0, k: 0 };
  let cur: ClipName = 'idle', prev = 0, fade = 0, last = -1;
  return {
    mesh,
    play(clip, u, loop, dt) {
      const name = model.clips[clip] ? clip : 'idle';
      if (name !== cur) { prev = f.f0; fade = last < 0 ? 0 : 1; cur = name; }
      fade = Math.max(0, fade - dt / 0.16);
      clipFrame(model.clips[name]!, u, loop, f);
      last = f.f0;
      s.set(0, f.f0, f.f1, f.k, prev, fade, 0);
      s.commit(1);
    },
    dispose() { s.geometry.dispose(); s.material.dispose(); s.depthMaterial.dispose(); mesh.dispose(); },
  };
}
