// Which real 3D model (Quaternius "Ultimate Monsters", baked by art/tools/bake_monsters.mjs) draws which game kind,
// and in which colours. Pure data. Kinds not listed keep their creature-kit / procedural model (render/creatureMap.ts).
// Kinds that share a model MUST look clearly different (size, body colour, eyes, held item).
import type { EnemyKind } from '../engine/types';

export interface MonsterSkin {
  model: string;
  /** body height in world units at ENEMY_DEFS scale (without lift) */
  height: number;
  /** new sRGB colour per source colour of the model's atlas / materials (missing = unchanged) */
  colors: Record<number, number>;
  /** emissive strength 0..1 per source colour (eyes, embers) */
  glow?: Record<number, number>;
  lift?: number;
  /** hover bob amplitude in world units */ bob?: number;
  /** draws the held weapon of the model and attacks with it */ weapon?: boolean;
  /** attacks with the 'weapon' clip (the weapon is part of the body mesh) */ slash?: boolean;
  /** hops like the engine's slimes (engine phase sin(animT * 5)) */ hop?: boolean;
  /** linen wraps painted over the body in two tones */ wraps?: [number, number];
  /** extra width / length factor */ wide?: number;
}

// source swatches
const EYE = 0x8f92a0, PUPIL = 0x1e1f22, BROW = 0x010203;   // BROW = the angry brows added by the bake
/** eyes: a bright warm / cold iris-white with a near-black slit reads much angrier than the pack's grey */
const eyes = (c: number, brow = 0x1c1018) => ({ [EYE]: c, [PUPIL]: 0x120a10, [BROW]: brow });

const orc = (skin: number, shade: number, pants: number, hair: number, wood: number, eye: number, brow: number) =>
  ({ 0x738636: skin, 0x3b7942: shade, 0x645c42: pants, 0x2a6f8b: hair, 0x85653c: wood, 0x8b3d5e: 0x7a2438, 0x5b354a: 0x35182a, 0xcc9129: 0xe0a030, ...eyes(eye, brow) });

export const MONSTER_SKIN: Partial<Record<EnemyKind, MonsterSkin>> = {
  SLIME: { model: 'greenblob', height: 1.2, hop: true, colors: { 0x3d5235: 0x63bd2c, ...eyes(0xfff6c8, 0x1e4a10) }, glow: { [EYE]: 0.1 } },
  SPLITTER: { model: 'pinkblob', height: 2.25, hop: true, colors: { 0x8b3d5e: 0x2f8a55, 0x5b354a: 0x185034, ...eyes(0xffe27a) }, glow: { [EYE]: 0.12 } },
  GOBLIN: { model: 'orc', height: 1.85, wide: 1.15, weapon: true, colors: orc(0x8fb422, 0x4e6e14, 0xb23c22, 0xc83820, 0x8a5a30, 0xffd23a, 0x23400e), glow: { [EYE]: 0.18 } },
  GOBLIN_ARCHER: { model: 'orc', height: 1.95, wide: 1.1, lift: 3.15, colors: orc(0x4f8a3a, 0x2f5a24, 0x5a3a1e, 0x2e4a18, 0x6a4828, 0xffe060, 0x1a300c), glow: { [EYE]: 0.18 } },
  BRUTE: { model: 'orc', height: 2.95, wide: 1.1, weapon: true, colors: orc(0xa85a32, 0x6e3418, 0x3a3440, 0x1c1418, 0x5c3a22, 0xff7a2a, 0x2a0e08), glow: { [EYE]: 0.35 } },
  ZOMBIE: { model: 'orcskull', height: 2.4, colors: { 0x738636: 0x76996a, 0x645c42: 0x4a4658, 0x3b7942: 0x4c6b46, 0xa58c72: 0xd6ceac, 0x8b3d5e: 0x5c2c3c, 0x85653c: 0x5a4632, ...eyes(0xd8ff6a) }, glow: { [EYE]: 0.4 } },
  MUMMY: { model: 'orcskull', height: 2.35, wraps: [0xe4dabc, 0x84704c], colors: { 0x738636: 0xd2bc88, 0x645c42: 0xb89c68, 0x3b7942: 0x8a7048, 0xa58c72: 0xe8dcb4, 0x8b3d5e: 0x6a4a2c, 0x85653c: 0x6a5030, ...eyes(0x40e0d0) }, glow: { [EYE]: 0.8 } },
  BAT: { model: 'demon', height: 1.05, lift: 1.3, bob: 0.14, colors: { 0x721923: 0x5a3296, 0x222422: 0x2a1440, ...eyes(0xffd23a) }, glow: { [EYE]: 0.6 } },
  BOSS_IMP: { model: 'demon', height: 1.5, lift: 0.75, bob: 0.12, colors: { 0x721923: 0xd0362a, 0x222422: 0x2e1414, ...eyes(0xffe25a) }, glow: { [EYE]: 0.6, 0x721923: 0.08 } },
  BOSS_WYRMLING: { model: 'dragon', height: 1.45, lift: 0.75, bob: 0.14, colors: { 0x965221: 0x46a8e0, 0x5b354a: 0xbfe6ff, ...eyes(0xf4ffff) }, glow: { [EYE]: 0.3 } },
  WRAITH: { model: 'ghostskull', height: 2.1, lift: 0.35, bob: 0.14, colors: { 0x2a1030: 0x40306e, 0xa58c72: 0xd4e2f4 }, glow: { 0x2a1030: 0.1 } },
  FROST_WISP: { model: 'ghost', height: 1.5, lift: 1.1, bob: 0.18, colors: { ...eyes(0xf4feff, 0x1c4a78), 0x2a1030: 0x3fb4ff, [PUPIL]: 0x0c2a50 }, glow: { [EYE]: 0.5, 0x2a1030: 0.2 } },
  CULTIST: { model: 'wizard', height: 1.95, colors: { 0x281136: 0x3a1860, 0x5d8132: 0x8a46c0, ...eyes(0xffd84a) }, glow: { [EYE]: 0.5 } },
  CINDER_SHAMAN: { model: 'tribal', height: 2.5, colors: { 0x792b1d: 0x9a3018, 0xa5831c: 0xffb024, 0x286426: 0x3a1c18, ...eyes(0xffe68a) }, glow: { 0xa5831c: 0.3, [EYE]: 0.4 } },
  BOMBER: { model: 'spikyblob', height: 1.75, colors: { 0x3d5235: 0xe86a1a, ...eyes(0xfff0a0) }, glow: { [EYE]: 0.25 } },
  SPORECAP: { model: 'mushnub', height: 2.2, colors: { 0x2a6f8b: 0x9a3cae, 0xa58c72: 0xd8c69c, 0x5b354a: 0x4a2250, 0xcc9129: 0xc8ec40, ...eyes(0xeaff8a) }, glow: { 0xcc9129: 0.45, [EYE]: 0.25 } },
  BANDIT: { model: 'ninja', height: 2.05, slash: true, colors: { 0x1d1d1d: 0x8a3420, 0x4c4b4a: 0x4a2c1a, 0x9e8159: 0xe0b080, 0xcc9129: 0xe0a830, 0x979593: 0xd4dae4, ...eyes(0xfff4d0) } },
  YETI: { model: 'yeti', height: 3.6, wide: 1.1, colors: { 0xa2a3a1: 0xe4eef8, 0x477d8d: 0x3f86b8, 0xc2a586: 0x8ac0e0, 0x5b354a: 0x34284a, ...eyes(0xffe45a) }, glow: { [EYE]: 0.35 } },
  VOID_STALKER: { model: 'bluedemon', height: 2.55, slash: true, colors: { 0x316179: 0x7a2aa8, 0xa5831c: 0xff5ae0, 0x85653c: 0x2c1048, ...eyes(0xff6ad8) }, glow: { 0xa5831c: 0.5, [EYE]: 0.8 } },
  GARGOYLE: { model: 'goleling', height: 2.3, lift: 0.35, bob: 0.1, colors: { 0x738636: 0x858da0, 0x5b354a: 0x4a5064, 0xcc9129: 0xaab0c0, 0xa58c72: 0x969cac, ...eyes(0xffb030) }, glow: { [EYE]: 0.9 } },
  VOID_EYE: { model: 'squidle', height: 1.9, lift: 1.1, bob: 0.16, colors: { 0xa58c72: 0x7a46b8, 0x8b3d5e: 0xc03c9c, 0x2a6f8b: 0x3a1a70, 0x5b354a: 0x2a1048, ...eyes(0xffee70) }, glow: { [EYE]: 0.6 } },
  DIREWOLF: { model: 'wolf', height: 1.65, wide: 1.2, colors: { 0x777972: 0x6c7690, 0x2e2e2e: 0x2a2e3c, 0xa3a59c: 0xd4dae6, 0x181818: 0xffd84a }, glow: { 0x181818: 0.6 } },
  HELLHOUND: { model: 'wolf', height: 1.55, wide: 1.2, colors: { 0x777972: 0x3a2028, 0x2e2e2e: 0x140a0c, 0xa3a59c: 0xd8481c, 0x181818: 0xffc020 }, glow: { 0xa3a59c: 0.4, 0x181818: 1 } },
};
