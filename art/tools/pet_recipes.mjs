import * as THREE from 'three';
// Per pet: which CC0 source + clips, chibi bone scaling, and what is painted / added on top (see bake_pets.mjs).
// All coordinates are in the idle pose: body 1 unit tall, feet on y = 0, facing +z, +x = its left.
const FLY = { idle: 'Flying_Idle', move: 'Fast_Flying', attack: 'Headbutt', happy: 'Yes' };
const BLOB = { idle: 'Idle', move: 'Walk', attack: 'Bite_Front', happy: 'Jump' };
const BIPED = { idle: 'Idle', move: 'Walk', attack: 'Punch', happy: 'Yes' };
const QUAD = { idle: ['Idle', { cut: 1.4, fps: 8 }], move: 'Walk', run: 'Gallop', attack: ['Attack', { fps: 10 }], happy: ['Jump_ToIdle', { fps: 9 }] };

// the packs' source colours (atlas swatches)
const WHITE = 0x8f92a0, DARK = 0x1e1f22;
const lum = (c) => (((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255)) / 3;
const star = (B, bone, at, r, color = 0xfff6c0) => B.ico(bone, at, [r * 0.42, r, r * 0.42], color, { glow: true });
const smile = (B, bone, at, r, color = 0x5a2438) => B.torus(bone, at, r, r * 0.3, color, { rot: [0, 0, Math.PI * 1.12], seg: 8, arc: Math.PI * 0.76 });
/** an open happy mouth: a dark half-disc with a pink tongue */
const mouth = (B, bone, at, r) => { B.ell(bone, at, [r, r * 0.7, r * 0.4], 0x4a1830); B.ell(bone, [at[0], at[1] - r * 0.3, at[2] + r * 0.22], [r * 0.56, r * 0.3, r * 0.3], 0xff7a90); };
/** two big eyes on the front of the body at (+-dx, y), with blush under their outer corners */
function face(B, bone, { x = 0, dx, y, r, iris, z, out = 0.3, blush = true, lift = 0.55 }) {
  for (const s of [-1, 1]) {
    const zz = z ?? B.front(x + s * dx, y);
    B.eye(bone, [x + s * dx, y, zz + r * (lift - 0.5)], r, { iris, dir: [s * out, 0, 1] });
    if (blush) B.blush(bone, [x + s * (dx + r * 0.95), y - r * 1.15, (z ?? B.front(x + s * (dx + r * 0.95), y - r * 1.15)) + r * 0.05], r * 0.5, [s * 0.55, 0, 1]);
  }
}
const leaf = (B, bone, base, tip, w, color) => {
  const m = base.map((v, i) => (v + tip[i]) / 2);
  B.fan(bone, [base, [m[0] + w, m[1] + w * 0.35, m[2]], tip, [m[0] - w, m[1] + w * 0.35, m[2]]], color);
};

// ------------------------------------------------------------------ Yeti-based golems
function golemBase(B, stone, dark) {
  B.takeEyes();
  B.drop((c) => c.color === 0xc2a586 || c.color === 0x5b354a || (c.color === DARK) || c.color === WHITE);   // teeth, mouth, nostrils
  B.paint((c, m, p) => (c === 0x477d8d ? dark : c === 0xa2a3a1 ? (p[1] < 0.3 ? dark : stone) : stone));
}
function golemEyes(B, hex, z) {
  for (const s of [-1, 1]) {
    B.ell('Head', [s * 0.11, 0.78, z], [0.082, 0.094, 0.05], 0x20242c);
    B.ell('Head', [s * 0.11, 0.778, z + 0.028], [0.062, 0.074, 0.042], hex, { glow: true });
    B.ell('Head', [s * 0.1, 0.772, z + 0.064], [0.026, 0.036, 0.012], 0x30200c);
    B.ell('Head', [s * 0.085, 0.805, z + 0.072], [0.017, 0.019, 0.009], 0xffffff, { glow: true });
  }
}

// ------------------------------------------------------------------ the mimic: a KayKit chest with a synthetic lid bone and clips
const chestRig = (src) => {
  const lid = src.names.indexOf('chest_lid');
  const dur = { idle: 1.6, move: 0.6, attack: 0.8, happy: 0.9 };
  const angle = (name, u) => (name === 'idle' ? 0.5 + Math.sin(u * Math.PI * 2) * 0.1
    : name === 'move' ? 0.42 + Math.abs(Math.sin(u * Math.PI * 2)) * 0.28
      : name === 'attack' ? (u < 0.45 ? 0.5 + (u / 0.45) * 0.75 : u < 0.6 ? 1.25 - ((u - 0.45) / 0.15) * 1.2 : 0.05 + ((u - 0.6) / 0.4) * 0.45)
        : 0.55 + Math.abs(Math.sin(u * Math.PI * 3)) * 0.4);
  return {
    durations: dur,
    pose(name, t) {
      const u = t / dur[name], M = THREE.Matrix4;
      const tilt = name === 'move' ? Math.sin(u * Math.PI * 2) * 0.09 : 0;
      const root = new M().makeRotationZ(tilt);
      const L = root.clone().multiply(new M().makeTranslation(0, 0.5, -0.565)).multiply(new M().makeRotationX(-angle(name, u)));
      const world = src.names.map((_, i) => (i === lid ? L : root));
      return { skin: world, world };
    },
  };
};

export const RECIPES = {
  pet_mimic: {
    source: 'kaykit/chest.glb', rig: chestRig, clips: { idle: 'idle', move: 'move', attack: 'attack', happy: 'happy' }, target: 1500,
    build(B) {
      B.paint((c) => c);   // keep the chest's own colours
      const P = (b, x, y, z) => B.local(b, [x, y, z]), u = B.unit;
      B.ell('chest', P('chest', 0, 0.56, 0.02), [0.68 * u, 0.07 * u, 0.5 * u], 0x5a1630, { seg: 10 });
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.2, big = Math.abs(i) === 2 ? 1.35 : 1;
        B.cone('chest', P('chest', x, 0.57, 0.55), P('chest', x, 0.57 + 0.2 * big, 0.57), 0.085 * u, 0xfff6e0, { seg: 5 });
        B.cone('chest_lid', P('chest_lid', x + 0.02, 0.05, 1.08), P('chest_lid', x + 0.02, -0.19 * big, 1.1), 0.085 * u, 0xfff6e0, { seg: 5 });
      }
      for (const [y, z, rx, ry, rz] of [[0.63, 0.3, 0.3, 0.09, 0.36], [0.6, 0.68, 0.27, 0.08, 0.2], [0.42, 0.83, 0.23, 0.17, 0.09], [0.24, 0.87, 0.19, 0.13, 0.08]]) B.ell('chest', P('chest', 0.12, y, z), [rx * u, ry * u, rz * u], 0xff6a8e, { seg: 9 });
      for (const s of [-1, 1]) {
        const at = P('chest_lid', s * 0.38, 0.36, 1.27);
        B.eye('chest_lid', at, 0.23 * u, { iris: 0xffb01c, white: true, dir: [s * 0.15, 0.22, 1] });
        B.ell('chest', P('chest', s * 0.66, 0.22, 0.66), [0.12 * u, 0.07 * u, 0.03 * u], 0xff8fa0);
        B.ell('chest', P('chest', s * 0.55, 0.06, 0.45), [0.2 * u, 0.1 * u, 0.22 * u], 0x6a4426, { seg: 8 });
      }
    },
  },
  pet_blob: {
    source: 'mon/Blob_PinkBlob.gltf', clips: BLOB, target: 700, squash: [1.08, 0.92, 1.08],
    build(B) {
      B.takeEyes();
      B.paint((c, m, p) => (c === 0x8b3d5e ? (p[1] < 0.2 ? 0x4cc032 : p[1] > 0.66 ? 0x9cf05c : 0x72dc40) : p[1] < 0.2 ? 0x4cc032 : p[1] > 0.66 ? 0x9cf05c : 0x72dc40));
      face(B, 'Head2', { dx: 0.17, y: 0.56, r: 0.105, iris: 0x8a4a14 });
      mouth(B, 'Head2', [0, 0.4, B.front(0, 0.4) - 0.01], 0.075);
      const top = B.bb('Head').max[1];
      B.cone('Head2', [0, top - 0.06, 0], [0.02, top + 0.12, 0], 0.028, 0x3a9a28, { tip: 0.018 });
      leaf(B, 'Head2', [0.02, top + 0.11, 0], [0.27, top + 0.21, 0.02], 0.07, 0x8ae846);
      leaf(B, 'Head2', [0.02, top + 0.11, 0], [-0.19, top + 0.2, 0.01], 0.055, 0x6ad03a);
      B.ell('Head2', [0.2, 0.82, B.front(0.2, 0.82) - 0.012], [0.055, 0.075, 0.03], 0xe4ffd0, { rot: [-0.5, 0.4, -0.5] });   // gloss
      B.ell('Head2', [0.27, 0.73, B.front(0.27, 0.73) - 0.008], [0.025, 0.03, 0.018], 0xe4ffd0);
      for (const [x, y, z, r] of [[0.52, 0.1, 0.1, 0.085], [-0.5, 0.07, 0.2, 0.065]]) B.ell('Body', [x, y, z], [r, r * 0.85, r], 0x72dc40);
    },
  },
  pet_rock: {
    source: 'mon/Blob_PinkBlob.gltf', clips: BLOB, target: 420, squash: [1.2, 0.84, 1.12],
    build(B) {
      B.takeEyes();
      B.paint((c, m, p) => (p[1] < 0.16 ? 0x7a7670 : p[1] > 0.64 ? 0xbab6a8 : 0xa29e94));
      for (const [at, r, col] of [[[0.46, 0.24, -0.05], 0.18, 0x8e8a82], [[-0.45, 0.34, -0.14], 0.2, 0x9a968c], [[0.3, 0.6, -0.3], 0.17, 0xb0aca0], [[-0.12, 0.3, -0.45], 0.24, 0x86827a]]) B.ico('Head2', at, [r, r * 0.9, r], col, { rot: [at[0] * 3, at[1] * 5, at[2] * 4] });
      const top = B.bb('Head').max[1];
      B.ico('Head2', [-0.03, top - 0.08, -0.03], [0.33, 0.14, 0.3], 0x74b43c, { detail: 1 });
      for (const [x, y, z, r] of [[0.27, top - 0.16, 0.14, 0.11], [-0.33, top - 0.19, 0.06, 0.12], [-0.2, top - 0.15, 0.23, 0.08], [0.2, top - 0.1, -0.22, 0.13]]) B.ico('Head2', [x, y, z], [r, r * 0.6, r], 0x86c446);
      B.cone('Head2', [0.02, top, 0], [0.04, top + 0.2, 0], 0.024, 0x5a9a30, { tip: 0.016 });
      leaf(B, 'Head2', [0.04, top + 0.18, 0], [0.25, top + 0.31, 0], 0.07, 0x9ae84a);
      leaf(B, 'Head2', [0.04, top + 0.18, 0], [-0.15, top + 0.29, 0], 0.06, 0x7ed040);
      face(B, 'Head2', { dx: 0.18, y: 0.47, r: 0.085, iris: 0x5a3818 });
      smile(B, 'Head2', [0, 0.36, B.front(0, 0.36) + 0.005], 0.05, 0x453a30);
    },
  },
  pet_bat: {
    source: 'mon/Fly_Goleling.gltf', clips: FLY, target: 800,
    build(B) {
      B.takeEyes();
      B.drop((c) => (Math.abs(c.c[0]) < 0.05 && (c.color === 0x5b354a || (c.color === 0x738636 && c.s[1] < 0.3))) || c.color === WHITE);   // the long nose + brow, claws
      B.paint((c, m, p) => (c === 0x738636 ? (Math.abs(p[0]) > 0.45 ? 0x3c3050 : p[1] < 0.22 ? 0x6e5c88 : 0x52446e) : c === 0x5b354a ? 0xb4488a : 0x52446e));
      for (const s of [-1, 1]) {
        B.cone('Head', [s * 0.24, 0.78, 0.02], [s * 0.52, 1.3, -0.02], 0.2, 0x52446e, { seg: 6, flatten: 0.55 });
        B.cone('Head', [s * 0.27, 0.82, 0.075], [s * 0.47, 1.17, 0.045], 0.11, 0xff8ab0, { seg: 6, flatten: 0.35 });
      }
      face(B, 'Head', { dx: 0.19, y: 0.55, r: 0.13, iris: 0xd03048 });
      B.ell('Head', [0, 0.38, B.front(0, 0.38)], [0.05, 0.035, 0.035], 0xff7a9a);
      mouth(B, 'Head', [0, 0.27, B.front(0, 0.28) - 0.02], 0.075);
      for (const s of [-1, 1]) B.cone('Head', [s * 0.048, 0.31, B.front(0, 0.28) + 0.03], [s * 0.052, 0.21, B.front(0, 0.28) + 0.035], 0.028, 0xffffff, { seg: 5 });
      for (const s of [-1, 1]) B.ell('Head', [s * 0.15, 0.03, 0.08], [0.075, 0.06, 0.09], 0x3c3050);
    },
  },
  pet_dragon: {
    source: 'mon/Fly_Dragon_Evolved.gltf', clips: FLY, target: 1300, bones: { 'UpperArm.L': 0.42, 'UpperArm.R': 0.42, Head: 1.12 },
    build(B) {
      const eyes = B.takeEyes();
      B.paint((c, m, p, n) => (c === WHITE ? 0xfff2c4 : c === DARK ? 0x6a2a10 : lum(c) < 80 ? 0xf0862c : n[2] > 0.45 && p[1] < 0.42 && Math.abs(p[0]) < 0.2 ? 0xffeaa8 : 0xffc434));
      for (const e of eyes) { const s = Math.sign(e.at[0]); B.eye(e.bone, [e.at[0] * 0.98, e.at[1] - 0.01, e.at[2] + e.r * 0.35], e.r * 1.25, { iris: 0xe06a10, dir: [s * 0.3, 0, 1] }); B.blush(e.bone, [e.at[0] * 1.5, e.at[1] - e.r * 1.6, e.at[2] + e.r * 0.3], e.r * 0.6, [s * 0.6, 0, 1]); }
    },
  },
  pet_phoenix: {
    source: 'mon/Fly_Pigeon.gltf', clips: FLY, target: 800,
    build(B) {
      B.takeEyes();
      B.paint((c, m, p) => {
        if (c === 0xcc9129) return 0xffd83c;
        if (c === DARK) return 0x8a2a10;
        if (Math.abs(p[0]) > 0.45) return c === WHITE ? [Math.abs(p[0]) > 1.05 ? 0xffd93a : 0xffa326, 'soft'] : [0xf4491c, 'soft'];
        return [p[2] > 0.25 && p[1] < 0.4 ? 0xffb43c : 0xff6a1c, 'soft'];
      });
      for (const [x, y, z, r, col] of [[0, 1.38, -0.08, 0.1, 0xffd23a], [0.15, 1.24, -0.12, 0.08, 0xff8a1c], [-0.15, 1.24, -0.12, 0.08, 0xff8a1c]]) B.cone('Head', [x * 0.3, 0.9, 0.05], [x, y, z], r, col, { glow: true, seg: 6, flatten: 0.5 });
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.34, L = 0.95 - Math.abs(i) * 0.14;
        B.cone('Torso', [i * 0.07, 0.34, -0.3], [Math.sin(a) * L, 0.02 + Math.abs(i) * 0.12, -0.3 - Math.cos(a) * L * 0.85], 0.11, i % 2 ? 0xffd23a : 0xff5a14, { glow: true, seg: 6, flatten: 0.45 });
        B.ico('Torso', [Math.sin(a) * L * 0.86, 0.06 + Math.abs(i) * 0.13, -0.3 - Math.cos(a) * L * 0.73], [0.07, 0.045, 0.1], 0xfff08a, { glow: true, rot: [0, -a, 0] });
      }
      face(B, 'Head', { dx: 0.24, y: 0.58, r: 0.12, iris: 0xd86a10, out: 0.45 });
      for (const s of [-1, 1]) B.cone('Torso', [s * 0.14, 0.14, 0.06], [s * 0.16, -0.04, 0.14], 0.045, 0xffc22c, { tip: 0.025 });
    },
  },
  pet_owl: {
    source: 'mon/Fly_Pigeon.gltf', clips: FLY, target: 800, squash: [0.96, 1.08, 0.96],
    build(B) {
      B.takeEyes();
      B.drop((c) => c.color === 0xcc9129 || c.color === DARK || (c.color === WHITE && c.c[1] > 0.5 && Math.abs(c.c[0]) < 0.1));   // beak
      B.paint((c, m, p) => {
        if (Math.abs(p[0]) > 0.5) return c === WHITE ? (Math.abs(p[0]) > 1.05 ? 0x6e9ae8 : 0xb8d4ff) : 0xf2f7ff;
        return p[2] > 0.2 && p[1] < 0.35 ? 0xffffff : p[1] > 0.82 ? 0xdbe8ff : 0xf0f6ff;
      });
      const z = B.front(0.2, 0.62);
      for (const s of [-1, 1]) {
        B.ell('Head', [s * 0.2, 0.62, z - 0.05], [0.23, 0.25, 0.08], 0xc4dcff, { rot: [0, s * 0.3, 0] });
        B.eye('Head', [s * 0.2, 0.62, z + 0.05], 0.14, { iris: 0x2a86e8, dir: [s * 0.3, 0, 1] });
        B.cone('Head', [s * 0.28, 0.86, 0.05], [s * 0.48, 1.22, 0.02], 0.13, 0xf0f6ff, { seg: 6, flatten: 0.6 });
        B.cone('Head', [s * 0.4, 1.09, 0.04], [s * 0.5, 1.27, 0.02], 0.06, 0x7aa8ee, { seg: 6, flatten: 0.6 });
        B.blush('Head', [s * 0.36, 0.42, B.front(s * 0.33, 0.42) + 0.01], 0.055, [s * 0.6, 0, 1]);
      }
      const bz = B.front(0, 0.47);
      B.cone('Head', [0, 0.52, bz], [0, 0.38, bz + 0.12], 0.07, 0xffc23c, { seg: 5 });
      for (const [x, y] of [[-0.12, 0.27], [0.12, 0.27], [0, 0.19], [-0.2, 0.17], [0.2, 0.17]]) B.ell('Head', [x, y, B.front(x, y) - 0.002], [0.04, 0.025, 0.015], 0x9cc0f6);
      for (let i = -1; i <= 1; i++) B.cone('Torso', [i * 0.1, 0.24, -0.34], [i * 0.24, 0.02, -0.72], 0.11, i ? 0x9cc0f6 : 0x6e9ae8, { seg: 6, flatten: 0.35 });
      for (const s of [-1, 1]) B.cone('Torso', [s * 0.15, 0.12, 0.1], [s * 0.17, -0.04, 0.18], 0.055, 0xffc23c, { tip: 0.028 });
    },
  },
  pet_golem: {
    source: 'mon/Big_Yeti.gltf', clips: BIPED, target: 900, bones: { Head: 1.2 }, squash: [1.12, 0.94, 1.1],
    build(B) {
      golemBase(B, 0x9a9e98, 0x6c6e70);
      const z = B.front(0.11, 0.78) - 0.02;
      golemEyes(B, 0xffd23a, z);
      B.ell('Head', [0, 0.68, B.front(0, 0.68) - 0.02], [0.08, 0.018, 0.03], 0x34383e);
      const cz = B.front(0, 0.44);
      B.torus('Torso', [0, 0.44, cz], 0.075, 0.022, 0xc89a44);
      B.ico('Torso', [0, 0.44, cz], [0.055, 0.055, 0.04], 0xffd860, { glow: true, detail: 1 });
      const h = B.bb('^Head$');
      B.ell('Head', [0, h.max[1] - 0.03, -0.02], [0.17, 0.075, 0.17], 0xaeb2ac);
      B.ico('Head', [0.1, h.max[1] + 0.02, -0.03], [0.12, 0.05, 0.12], 0x74a83c);
      B.cone('Head', [0, h.max[1], 0], [0, h.max[1] + 0.14, 0], 0.016, 0x8a6a3a, { tip: 0.016 });
      B.ell('Head', [0, h.max[1] + 0.16, 0], [0.038, 0.038, 0.038], 0xffd23a, { glow: true });
      for (const s of [-1, 1]) {
        const a = B.bb(`^UpperArm.${s > 0 ? 'L' : 'R'}`);
        B.ico(`UpperArm.${s > 0 ? 'L' : 'R'}`, [a.c[0], a.max[1] - 0.01, a.c[2]], [0.13, 0.11, 0.13], 0xb0a488);
        B.ell(`UpperArm.${s > 0 ? 'L' : 'R'}`, [a.c[0] + s * 0.05, a.max[1] + 0.08, a.c[2] + 0.03], [0.024, 0.024, 0.024], 0xd8a84c);
        B.ell('Head', [s * 0.22, 0.79, z - 0.14], [0.05, 0.05, 0.05], 0xc89a44);
      }
      B.ico('Torso', [-0.16, 0.56, B.front(-0.16, 0.56) - 0.02], [0.08, 0.05, 0.04], 0x74a83c);
    },
  },
  pet_crystal: {
    source: 'mon/Big_Yeti.gltf', clips: BIPED, target: 800, bones: { Head: 1.15 }, squash: [1.08, 0.96, 1.08],
    build(B) {
      golemBase(B, 0x626c84, 0x434b62);
      const z = B.front(0.11, 0.78) - 0.02;
      golemEyes(B, 0x6af0ff, z);
      const gem = (bone, base, tip, r, i = 0) => { const col = [0x4ac8ff, 0x8ae6ff, 0x2a9cf0][i % 3]; B.cone(bone, base, tip, r, col, { seg: 5, flat: true, tip: r * 0.62, glow: i % 3 === 1 }); const d = tip.map((v, a) => v + (v - base[a]) * 0.28); B.cone(bone, tip, d, r * 0.62, col, { seg: 5, flat: true, glow: i % 3 === 1 }); };
      const h = B.bb('^Head$'), t = h.max[1];
      gem('Head', [0, t - 0.06, -0.02], [0, t + 0.17, -0.05], 0.085, 1);
      gem('Head', [0.1, t - 0.08, -0.02], [0.22, t + 0.07, -0.05], 0.058, 0);
      gem('Head', [-0.1, t - 0.08, -0.02], [-0.22, t + 0.07, -0.05], 0.058, 2);
      for (const s of [-1, 1]) {
        const n = `UpperArm.${s > 0 ? 'L' : 'R'}`, a = B.bb(`^${n.replace('.', '\\.')}`), x = a.c[0], y = a.max[1] - 0.04;
        gem(n, [x, y, a.c[2]], [x + s * 0.08, y + 0.24, a.c[2] - 0.04], 0.085, 0);
        gem(n, [x, y - 0.03, a.c[2]], [x + s * 0.2, y + 0.1, a.c[2]], 0.062, 1);
        const f = B.bb(`^LowerArm.${s > 0 ? 'L' : 'R'}`);
        gem(`LowerArm.${s > 0 ? 'L' : 'R'}`, [f.c[0], f.c[1], f.c[2]], [f.max[0] * (s > 0 ? 1 : 0) + f.min[0] * (s < 0 ? 1 : 0) + s * 0.05, f.c[1] + 0.12, f.c[2] - 0.02], 0.065, 2);
        gem('Torso', [s * 0.08, 0.54, -0.14], [s * 0.2, 0.8, -0.34], 0.085, s > 0 ? 2 : 0);
      }
      const cz = B.front(0, 0.44);
      B.ico('Torso', [0, 0.45, cz], [0.075, 0.1, 0.05], 0x8af4ff, { glow: true });
    },
  },
  pet_demigod: {
    source: 'mon/Fly_Ghost.gltf', clips: FLY, target: 800, bones: { Head: 1.12, 'UpperArm.L': 0.42, 'UpperArm.R': 0.42 },
    build(B) {
      B.takeEyes();
      B.drop((c) => c.color === WHITE || c.color === DARK);
      B.paint((c, m, p) => [p[1] > 0.93 ? 0xffb43c : p[1] < 0.2 ? 0xffd27a : Math.abs(p[0]) > 0.4 ? 0xffe4a0 : 0xfff0c8, 'soft']);
      face(B, 'Head', { dx: 0.15, y: 0.68, r: 0.1, iris: 0xd88a14 });
      B.ell('Head', [0, 0.5, B.front(0.14, 0.5) - 0.06], [0.2, 0.13, 0.1], 0xfff0c8);   // closes the cut-out mouth
      B.ell('Torso', [0, 0.38, B.front(0.14, 0.38) - 0.13], [0.2, 0.17, 0.13], 0xfff0c8);   // ... and the gap behind it when the head tips
      smile(B, 'Head', [0, 0.55, B.front(0.14, 0.5) + 0.045], 0.042, 0x8a4a20);
      B.torus('Head', [0, 1.2, -0.02], 0.25, 0.034, 0xffd860, { glow: true, rot: [Math.PI / 2 - 0.22, 0, 0] });
      for (const [x, y, z, r] of [[0.68, 0.96, 0.06, 0.1], [-0.72, 0.64, 0.1, 0.075], [-0.52, 1.13, -0.05, 0.055], [0.55, 0.18, 0.12, 0.06]]) { star(B, 'Body1', [x, y, z], r); B.ico('Body1', [x, y, z], [r, r * 0.36, r * 0.36], 0xfff6c0, { glow: true }); }
    },
  },
  pet_sprite: {
    source: 'mon/Fly_Hywirl.gltf', clips: FLY, target: 600, bones: { 'Shoulder.L': 0.45, 'Shoulder.R': 0.45 },
    build(B) {
      B.takeEyes();
      B.paint((c, m, p) => [p[1] < 0.3 ? 0x8cc4f4 : p[1] < 0.55 ? 0xc4e2ff : 0xe8f4ff, 'soft']);
      const puff = (x, y, z, r, col = 0xf4faff) => B.ell('Head', [x, y, z], [r, r * 0.92, r * 0.9], col, { seg: 10 });
      puff(0, 0.74, 0, 0.3);
      puff(0.27, 0.68, 0.02, 0.22, 0xe4f2ff); puff(-0.27, 0.68, 0.02, 0.22, 0xe4f2ff);
      puff(0.14, 0.93, -0.02, 0.21); puff(-0.14, 0.94, -0.04, 0.19); puff(0.01, 1.04, -0.05, 0.13);
      puff(0.21, 0.52, 0.03, 0.17, 0xc8e4ff); puff(-0.21, 0.52, 0.03, 0.17, 0xc8e4ff);
      puff(0, 0.76, -0.22, 0.25, 0xd4eaff);
      for (const s of [-1, 1]) {
        B.eye('Head', [s * 0.13, 0.71, 0.3], 0.085, { iris: 0x2a7ae0, dir: [s * 0.2, 0, 1] });
        B.blush('Head', [s * 0.25, 0.61, 0.25], 0.045, [s * 0.5, 0, 1]);
        const bolt = [[0.5, 0.95], [0.72, 0.99], [0.66, 0.8], [0.82, 0.82], [0.58, 0.48], [0.62, 0.7], [0.48, 0.69]].map(([x, y]) => [s * x, y, -0.02]);
        B.fan('Head', [bolt[0], bolt[1], bolt[2], bolt[6]], 0xffe23a, { glow: true });
        B.fan('Head', [bolt[6], bolt[2], bolt[3], bolt[5]], 0xffe23a, { glow: true });
        B.fan('Head', [bolt[5], bolt[3], bolt[4]], 0xffe23a, { glow: true });
      }
      smile(B, 'Head', [0, 0.615, 0.305], 0.035, 0x35507a);
    },
  },
  pet_wolf: {
    source: 'mon/Animal_Wolf.gltf', clips: QUAD, target: 800, bones: { Head: 2.0 }, squash: [1.55, 0.82, 0.76],
    build(B) {
      B.puff(0.035, 'Body|Back|Torso|Leg|Shoulder|FF|Neck|Tail');
      B.drop((c) => c.mat === 'Eyes_Black');
      B.paint((c, m, p) => (m === 'Nose' ? [0xeef8ff, 'soft'] : m === 'Main_Light' ? [0xffffff, 'soft'] : p[1] < 0.2 ? 0x7ec8ff : [0xcfeaff, 'soft']));
      const h = B.bb('^Head$'), nz = h.max[2];
      for (const s of [-1, 1]) {
        const x = s * 0.105, y = h.min[1] + h.s[1] * 0.5, z = B.front(x, y, 0.06);
        B.eye('Head', [x, y, z - 0.045], 0.072, { iris: 0x2a9cf0, dir: [s * 0.5, 0.05, 1] });
        B.blush('Head', [s * 0.17, y - 0.08, z - 0.05], 0.035, [s * 0.8, 0, 1]);
      }
      B.ell('Head', [0, h.min[1] + h.s[1] * 0.34, nz - 0.012], [0.045, 0.035, 0.035], 0x23324e);
      for (const [a, b, r, col] of [[[0, 0.72, 0.22], [0, 0.93, 0.0], 0.11, 0x8adcff], [[0, 0.68, 0.0], [0, 0.83, -0.24], 0.085, 0x6ac4ff]]) B.cone('Torso', a, b, r, col, { seg: 6, flatten: 0.5, glow: true });
      const t = B.bb('^Tail[3-8]');
      for (const [dx, dy, r] of [[0, 0.3, 0.13], [0.12, 0.16, 0.09], [-0.12, 0.16, 0.09]]) B.cone('Tail5', [0, t.c[1], t.c[2]], [dx, t.c[1] + dy, t.c[2] - 0.24], r, 0x6ad8ff, { seg: 6, glow: true });
    },
  },
  pet_fox: {
    source: 'mon/Animal_Fox.gltf', clips: QUAD, target: 800, bones: { Head: 2.0 }, squash: [1.55, 0.82, 0.76],
    build(B) {
      B.puff(0.035, 'Body|Back|Torso|Leg|Shoulder|FF|Neck|Tail');
      B.drop((c) => c.mat === 'Eyes');
      B.paint((c, m, p) => (m === 'Black' ? 0x2a1408 : m === 'Main_Light' ? 0xfff2dc : m === 'Grey' ? (p[1] < 0.3 ? 0x6a2c12 : 0x8a3814) : 0xff7a1e));
      const h = B.bb('^Head$'), nz = h.max[2];
      for (const s of [-1, 1]) {
        const x = s * 0.105, y = h.min[1] + h.s[1] * 0.5, z = B.front(x, y, 0.06);
        B.eye('Head', [x, y, z - 0.045], 0.075, { iris: 0xd87a10, dir: [s * 0.5, 0.05, 1] });
        B.blush('Head', [s * 0.17, y - 0.08, z - 0.05], 0.035, [s * 0.8, 0, 1]);
      }
      B.ell('Head', [0, h.min[1] + h.s[1] * 0.34, nz - 0.012], [0.042, 0.033, 0.033], 0x2a1408);
      const t = B.bb('^Tail[3-8]'), c = [0, t.c[1], t.c[2]];
      B.ell('Tail4', [0, c[1], c[2] + 0.02], [0.22, 0.2, 0.3], 0xff8a20);
      B.cone('Tail6', [0, c[1] + 0.02, c[2] - 0.08], [0, c[1] + 0.46, c[2] - 0.36], 0.2, 0xffa224, { seg: 7, glow: true });
      for (const s of [-1, 1]) B.cone('Tail6', [s * 0.07, c[1], c[2] - 0.08], [s * 0.18, c[1] + 0.18, c[2] - 0.34], 0.09, 0xff6a14, { seg: 6, glow: true });
      B.cone('Tail7', [0, c[1] + 0.16, c[2] - 0.2], [0, c[1] + 0.58, c[2] - 0.36], 0.09, 0xffe25a, { seg: 6, glow: true });
    },
  },
  pet_shadowcat: {
    source: 'animals2/Cat.fbx', clips: { idle: ['Idle', { fps: 10 }], move: ['Walking', { fps: 10 }] }, yaw: -Math.PI / 2, target: 800, bones: { Bone003: 1.75 }, squash: [1.35, 0.9, 0.82],
    build(B) {
      B.paint((c, m, p) => (m === 'Pink' ? [0xc478ff, 'soft'] : m === 'White' ? 0x7050a8 : 0x3e2e62));
      const h = B.bb('^Bone003$'), y = h.min[1] + h.s[1] * 0.42;
      for (const s of [-1, 1]) {
        const x = s * 0.11, z = B.front(x, y, 0.06);
        B.eye('Bone003', [x, y, z - 0.022], 0.078, { iris: 0xffc21c, dir: [s * 0.42, 0, 1] });
        B.blush('Bone003', [s * 0.18, y - 0.09, z - 0.04], 0.033, [s * 0.8, 0, 1]);
        for (const d of [-0.012, 0.03]) B.cone('Bone003', [s * 0.1, y - 0.08 + d, h.max[2] - 0.08], [s * 0.34, y - 0.09 + d * 2.2, h.max[2] - 0.14], 0.007, 0xd8c4ff, { seg: 4 });
      }
      B.ell('Bone003', [0, y - 0.085, B.front(0, y - 0.085, 0.05)], [0.028, 0.02, 0.02], 0xff8ac0);
      // violet shadow flames: the tail tip
      const t = B.bb('^Bone007$');
      for (const [dx, dy, dz, r] of [[0, 0.24, -0.08, 0.1], [0.11, 0.11, -0.13, 0.07], [-0.11, 0.13, -0.11, 0.07]]) B.cone('Bone007', [0, t.c[1], t.c[2]], [dx, t.c[1] + dy, t.c[2] + dz], r, 0x9a4af0, { seg: 6, glow: true });
    },
  },
  pet_leviathan: {
    source: 'fish/Whale.fbx', clips: { idle: ['Swim', { fps: 10 }], move: ['Swim', { cut: 1.6 }], attack: ['Swim', { cut: 1.0 }] }, target: 500, squash: [1.34, 1.2, 0.7],
    build(B) {
      B.paint((c, m, p) => (m === 'Bottom' ? 0xdcfcf2 : p[1] > 0.86 ? [0x34bcd4, 'soft'] : [0x52d4d8, 'soft']));
      B.puff(0.07, '^(Head|Spine1)$');
      const h = B.bb('^Head$'), nz = h.max[2];
      for (const s of [-1, 1]) {
        const y = h.min[1] + h.s[1] * 0.5, z = nz - 0.24;
        const hit = B.ray([s * 3, y, z], [-s, 0, 0]), x = Math.abs(hit ? hit[0] : 0.3);
        B.eye('Head', [s * (x + 0.02), y, z], 0.125, { iris: 0x1a78a8, dir: [s * 0.85, 0.05, 0.55] });
        B.blush('Head', [s * (x + 0.0), y - 0.2, z + 0.02], 0.065, [s * 0.8, -0.2, 0.55]);
        for (const [dz, r] of [[-0.55, 0.05], [-0.8, 0.038], [-1.02, 0.028]]) B.ell('Spine2', [s * 0.3, h.max[1] - 0.12 + dz * 0.08, nz + dz], [r, r * 0.6, r], 0xc8fff4, { glow: true });
      }
      smile(B, 'Head', [0, h.min[1] + h.s[1] * 0.45, B.front(0, h.min[1] + h.s[1] * 0.45) + 0.006], 0.1, 0x14586a);
      for (const s of [-1, 0, 1]) B.ell('Head', [s * 0.07, h.max[1] + 0.16 + (s ? 0 : 0.07), nz - 0.4], [0.026, 0.045, 0.026], 0xbff4ff, { glow: true });   // spout
    },
  },
};
