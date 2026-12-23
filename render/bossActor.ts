// One skinned boss on screen: an InstancedMesh of capacity 1 from render/skinnedInstances.ts, played by clip name. The boss components decide
// which clip and where in it (from the engine state); this keeps the walk cycle, cross-fades, the hit flash and the death dissolve.
import { useEffect, useMemo } from 'react';
import { InstancedMesh, Matrix4, type MeshStandardMaterial } from 'three';
import { bossColors, useBossModels } from './bossModels';
import { clipFrame, makeSkinned, type ClipName, type Frame, type SkinnedAsset } from './skinnedInstances';

export interface BossActor {
  /** feet at the origin, facing +z, 1 unit = the model's height: put it under a scaled group */
  mesh: InstancedMesh;
  material: MeshStandardMaterial;
  /** clip position last shown (0..1) */
  u: number;
  /** show `clip` at `u` (cycles for loop = true). `dt` drives the cross-fade from the previous clip. */
  play(clip: ClipName, u: number, loop: boolean, dt: number, dissolve?: number): void;
  /** clip name currently shown */
  clip: ClipName;
  /** seconds of one cycle / ground covered per cycle in model heights / the strike moment */
  dur(clip: ClipName): number;
  stride(clip: ClipName): number;
  hit(clip: ClipName): number;
}

export function makeBossActor(asset: SkinnedAsset, key: string): BossActor {
  const model = asset.models[key], s = makeSkinned(model, { capacity: 1, colors: bossColors(key) });
  const mesh = new InstancedMesh(s.geometry, s.material, 1);
  mesh.customDepthMaterial = s.depthMaterial; mesh.castShadow = true; mesh.frustumCulled = false;
  mesh.setMatrixAt(0, new Matrix4());
  const f: Frame = { f0: 0, f1: 0, k: 0 }, clipOf = (c: ClipName) => model.clips[c] ?? model.clips.idle!;
  let row = model.clips.idle!.start, prevRow = row, prevW = 0;
  const a: BossActor = {
    mesh, material: s.material, clip: 'idle', u: 0,
    play(clip, u, loop, dt, dissolve = 0) {
      if (clip !== a.clip) { prevRow = row; prevW = 1; a.clip = clip; }
      a.u = u;
      prevW = Math.max(0, prevW - dt / 0.16);
      clipFrame(clipOf(clip), u, loop, f);
      row = f.k < 0.5 ? f.f0 : f.f1;
      s.set(0, f.f0, f.f1, f.k, prevRow, prevW, dissolve); s.commit(1);
    },
    dur: (c) => clipOf(c).dur, stride: (c) => clipOf(c).stride ?? 0, hit: (c) => clipOf(c).hit ?? 0.5,
  };
  return a;
}

/** The actor for `key` once bosses_v1.bin is in (null before: the caller keeps its old model). */
export function useBossActor(key: string | null): BossActor | null {
  const asset = useBossModels();
  const actor = useMemo(() => (asset && key && asset.models[key] ? makeBossActor(asset, key) : null), [asset, key]);
  useEffect(() => () => { if (actor) { actor.mesh.geometry.dispose(); actor.material.dispose(); actor.mesh.customDepthMaterial?.dispose(); actor.mesh.dispose(); } }, [actor]);
  return actor;
}
