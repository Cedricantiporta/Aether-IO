// Real boss models baked into public/models/creatures/bosses_v1.bin (art/tools/bake_monsters.mjs --bosses + boss_extras.mjs) and drawn with the
// instanced skinning of render/skinnedInstances.ts, one instance each. A separate small file, fetched as soon as this module is imported
// (with the game scene), so it is in long before the first boss room; until then every boss keeps its old model.
import { useEffect, useState } from 'react';
import { BASE } from './models';
import { world } from '../engine/world';
import { isSlimeKing } from '../engine/systems/bossSpecials';
import type { Enemy } from '../engine/types';
import { loadSkinnedAsset, type SkinnedAsset, type SwatchLook } from './skinnedInstances';

export const BOSS_URL = `${BASE}models/creatures/bosses_v1.bin`;

let asset: SkinnedAsset | null = null, loading = false;
const listeners = new Set<() => void>();
function load(): void {
  if (asset || loading) return;
  loading = true;
  loadSkinnedAsset(BOSS_URL).then((a) => { asset = a; listeners.forEach((f) => f()); }).catch((err) => { loading = false; console.warn('boss models failed to load', err); });
}
export function useBossModels(): SkinnedAsset | null {
  const [a, set] = useState<SkinnedAsset | null>(asset);
  useEffect(() => {
    if (asset) { set(asset); return; }
    const f = () => set(asset);
    listeners.add(f); load();

    return () => { listeners.delete(f); };
  }, []);
  return a;
}
load();

/** the glowing colours of boss_extras.mjs */
const GLOW: Record<number, number> = { 0xfff23a: 0.85, 0xff6a12: 0.8 };
/** pack colours -> darker, richer boss colours */
const DYE: Record<string, Record<number, number>> = {
  slimeking: { 0x3d5235: 0x3f8f1e, 0x8f92a0: 0xd9e6b0 },
  warlord: { 0x721923: 0x8a1c20, 0x222422: 0x17110f, 0x8f92a0: 0xe8dcc0 },
};
export const bossColors = (key: string) => (swatch: number): SwatchLook => ({ color: DYE[key]?.[swatch] ?? swatch, glow: GLOW[swatch] });

/** the Meadow's Slime King (a giant splitter; a co-op guest knows him by the boss bar's id) */
export const isKingSlime = (e: Enemy): boolean => e.kind === 'SPLITTER' && (isSlimeKing(e) || world.director.bossId === e.id);
/** true once RealBosses draws him, so the instanced splitter model is left out */
export const kingDrawnApart = (e: Enemy): boolean => !!asset && isKingSlime(e);
