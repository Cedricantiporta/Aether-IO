// What makes a boss out of a pack monster (used by bake_monsters.mjs --bosses). Authored in the idle pose, the model 1 unit tall, feet on y = 0,
// facing +z; every piece rides one bone. Colours are the final sRGB colours; the glowing ones are listed in render/bossModels.ts.
export const GLOW_EYE = 0xfff23a, GLOW_HOT = 0xff6a12;

/** primitive builders on top of tri(a, b, c, colour, bone) */
export function shapes(tri) {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
  const frame = (d) => { const u = norm(cross(Math.abs(d[1]) > 0.9 * Math.hypot(...d) ? [1, 0, 0] : [0, 1, 0], d)); return [u, norm(cross(d, u))]; };
  /** tapered prism from a to b (r1 = 0: a spike) */
  const limb = (a, b, r0, r1, n, color, bone, squash = 1) => {
    const d = sub(b, a), [u, v] = frame(d);
    const ring = (c, r) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return add(c, add(mul(u, Math.cos(t) * r), mul(v, Math.sin(t) * r * squash))); });
    const A = ring(a, r0), B = r1 > 0 ? ring(b, r1) : null;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (B) { tri(A[i], A[j], B[j], color, bone); tri(A[i], B[j], B[i], color, bone); tri(b, B[i], B[j], color, bone); } else tri(A[i], A[j], b, color, bone);
      tri(a, A[j], A[i], color, bone);
    }
  };
  return { tri, limb, spike: (a, b, r, n, color, bone, squash) => limb(a, b, r, 0, n, color, bone, squash) };
}

/** glaring slit + a heavy brow over an eye: the inner end low, the outer high */
function glare(k, e, side, s, brow) {
  const { x, y, z, bone } = e;
  k.limb([x - side * s * 0.55, y - s * 0.12, z + s * 0.05], [x + side * s * 0.65, y + s * 0.3, z - s * 0.12], s * 0.2, s * 0.1, 4, GLOW_EYE, bone, 0.6);
  k.limb([x - side * s * 0.75, y + s * 0.06, z + s * 0.16], [x + side * s * 0.85, y + s * 0.74, z - s * 0.12], s * 0.24, s * 0.17, 4, brow, bone);
}

export function slimeKing(k, eyes) {
  const gold = 0xf2b62c, gem = 0xd4202a, bone = 0xf1ead0, dark = 0x12240c, maw = 0x1c0608;
  const head = eyes[0].bone, ex = 0.19, ey = 0.52, ez = Math.max(...eyes.map((e) => e.z));
  for (const s of [-1, 1]) glare(k, { x: s * ex, y: ey, z: ez - 0.02, bone: head }, s, 0.2, dark);
  // a wide grin of jagged fangs over a black maw
  k.limb([-0.34, 0.25, ez - 0.06], [0.34, 0.25, ez - 0.06], 0.085, 0.085, 6, maw, head, 0.5);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.095, z = ez + 0.03 - i * i * 0.008;
    k.spike([x, 0.33, z], [x * 1.05, 0.2 + (i % 2 ? 0.03 : -0.02), z + 0.05], 0.033, 4, bone, head);
    if (i < 3) k.spike([x + 0.047, 0.17, z - 0.01], [x + 0.05, 0.27, z + 0.04], 0.027, 4, bone, head);
  }
  // the crown: a heavy gold band with tall points, tipped forward so it reads from above
  const n = 7, cy = 0.86, cz = 0.1, r = 0.27;
  const at = (i, rr, h) => { const t = (i / n) * Math.PI * 2; return [Math.sin(t) * rr, cy + h - Math.cos(t) * rr * 0.16, cz + Math.cos(t) * rr]; };
  for (let i = 0; i < n; i++) {
    k.limb(at(i, r, 0), at(i + 1, r, 0), 0.05, 0.05, 4, gold, head);
    k.limb(at(i, r, 0.02), at(i, r * 1.28, i ? 0.24 : 0.34), 0.07, 0, 4, gold, head, 0.6);
    k.spike(at(i + 0.5, r + 0.03, 0), at(i + 0.5, r + 0.11, 0.01), 0.04, 4, gem, head);
  }
}

warlord.drop = (c) => c.color === 0x222422 && c.min[1] > 2.6 && c.max[0] < 0.5;   // the halo
export function warlord(k, eyes) {
  const iron = 0x2a2229, iron2 = 0x4b3b46, gold = 0xd9962a, steel = 0xc8ccd8, horn = 0x1b1216;
  for (const e of eyes) glare(k, e, Math.sign(e.x), e.size * 0.95, horn);
  for (const s of [-1, 1]) {
    const arm = s > 0 ? 'LowerArm.L' : 'LowerArm.R', sh = s > 0 ? 'UpperArm.L' : 'UpperArm.R', leg = s > 0 ? 'LowerLeg.L' : 'LowerLeg.R';
    // great ram horns: out, then forward and up
    k.limb([s * 0.13, 0.85, 0.08], [s * 0.37, 0.93, 0.02], 0.085, 0.062, 6, horn, 'Head');
    k.limb([s * 0.37, 0.93, 0.02], [s * 0.46, 1.1, 0.1], 0.062, 0.042, 6, horn, 'Head');
    k.spike([s * 0.46, 1.1, 0.1], [s * 0.4, 1.27, 0.26], 0.042, 6, gold, 'Head');
    k.spike([s * 0.07, 0.62, 0.23], [s * 0.11, 0.73, 0.33], 0.028, 4, 0xf1ead0, 'Head');   // tusks
    // spiked pauldrons
    k.limb([s * 0.13, 0.57, -0.04], [s * 0.27, 0.67, -0.04], 0.15, 0.09, 6, iron2, sh);
    k.limb([s * 0.14, 0.575, -0.04], [s * 0.17, 0.6, -0.04], 0.165, 0.165, 6, gold, sh);
    k.spike([s * 0.24, 0.66, -0.04], [s * 0.45, 0.84, -0.06], 0.055, 4, steel, sh);
    k.spike([s * 0.22, 0.68, 0.04], [s * 0.34, 0.86, 0.12], 0.042, 4, steel, sh);
    k.spike([s * 0.22, 0.66, -0.13], [s * 0.34, 0.8, -0.24], 0.042, 4, steel, sh);
    // gauntlets and greaves
    k.limb([s * 0.34, 0.37, -0.075], [s * 0.43, 0.25, -0.05], 0.085, 0.1, 6, iron, arm);
    k.limb([s * 0.345, 0.365, -0.074], [s * 0.36, 0.345, -0.07], 0.098, 0.098, 6, gold, arm);
    k.spike([s * 0.36, 0.34, -0.09], [s * 0.56, 0.42, -0.16], 0.035, 4, steel, arm);
    k.limb([s * 0.12, 0.19, -0.02], [s * 0.125, 0.04, -0.07], 0.08, 0.095, 6, iron, leg);
    k.spike([s * 0.12, 0.19, 0.03], [s * 0.13, 0.27, 0.13], 0.035, 4, gold, leg);
  }
  // breastplate with a furnace core, belt and tattered tassets
  k.limb([0, 0.36, -0.07], [0, 0.6, -0.04], 0.17, 0.235, 8, iron, 'Torso', 0.82);
  k.limb([0, 0.585, -0.04], [0, 0.625, -0.04], 0.245, 0.2, 8, gold, 'Torso', 0.82);
  k.limb([0, 0.485, 0.12], [0, 0.49, 0.19], 0.075, 0.055, 6, GLOW_HOT, 'Torso');
  k.limb([0, 0.485, 0.11], [0, 0.488, 0.17], 0.105, 0.095, 6, gold, 'Torso');
  k.limb([0, 0.27, -0.08], [0, 0.345, -0.08], 0.19, 0.18, 8, gold, 'Hips', 0.9);
  for (let i = -2; i <= 2; i++) k.spike([i * 0.085, 0.29, 0.09 - Math.abs(i) * 0.04], [i * 0.12, 0.08 + Math.abs(i) * 0.03, 0.15 - Math.abs(i) * 0.05], 0.06, 4, i % 2 ? iron2 : 0x6e1418, 'Hips', 0.35);
  // back spikes and a crest of embers
  for (let i = 0; i < 3; i++) k.spike([0, 0.6 - i * 0.09, -0.24], [0, 0.78 - i * 0.1, -0.46], 0.05 - i * 0.008, 4, horn, 'Torso');
  for (let i = -1; i <= 1; i++) k.spike([i * 0.08, 0.93, 0.02], [i * 0.14, 1.12 - Math.abs(i) * 0.06, -0.08], 0.05, 4, GLOW_HOT, 'Head', 0.45);
  // the great sword in the right fist: a long broad blade with a burning fuller
  const g = [-0.47, 0.215, -0.02], d = [-0.2, 0.55, 0.81], at = (t, x = 0, y = 0) => [g[0] + d[0] * t + x, g[1] + d[1] * t + y, g[2] + d[2] * t];
  k.limb(at(-0.13), at(0.07), 0.028, 0.028, 5, horn, 'LowerArm.R');
  k.spike(at(-0.12), at(-0.22), 0.05, 4, gold, 'LowerArm.R');
  for (const s of [-1, 1]) k.spike(at(0.08), at(0.14, s * 0.19, s * 0.02), 0.045, 4, gold, 'LowerArm.R');
  k.limb(at(0.08), at(0.62), 0.11, 0.09, 4, steel, 'LowerArm.R', 0.28);
  k.spike(at(0.62), at(0.92), 0.09, 4, steel, 'LowerArm.R', 0.28);
  k.limb(at(0.1), at(0.72), 0.034, 0.012, 4, GLOW_HOT, 'LowerArm.R', 1.0);
}
