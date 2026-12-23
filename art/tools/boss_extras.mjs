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

/** the skin of the body under a ray: farthest hit along `ax` (2 = front, 1 = top) at the other two coordinates; pulled toward the middle where it misses */
function skin(body, ax, u, v) {
  const [a, b] = ax === 2 ? [0, 1] : [0, 2];
  for (let k = 0; k < 12; k++, u *= 0.93, v = ax === 1 ? v * 0.93 : v) {
    let best = -Infinity;
    for (const [p, q, r] of body) {
      const d = (q[b] - r[b]) * (p[a] - r[a]) + (r[a] - q[a]) * (p[b] - r[b]); if (Math.abs(d) < 1e-9) continue;
      const w0 = ((q[b] - r[b]) * (u - r[a]) + (r[a] - q[a]) * (v - r[b])) / d, w1 = ((r[b] - p[b]) * (u - r[a]) + (p[a] - r[a]) * (v - r[b])) / d, w2 = 1 - w0 - w1;
      if (w0 >= 0 && w1 >= 0 && w2 >= 0) best = Math.max(best, w0 * p[ax] + w1 * q[ax] + w2 * r[ax]);
    }
    if (best > -Infinity) return best;
  }
  return 0;
}

slimeKing.skin = 0x3d5235;
export function slimeKing(k, eyes, body) {
  const gold = 0xf2b62c, gem = 0xd4202a, bone = 0xf1ead0, dark = 0x12240c, maw = 0x1c0608, head = eyes[0].bone;
  const on = (x, y, out = 0) => [x, y, skin(body, 2, x, y) + out];   // a point on the front of the body
  /** a bar that follows the round body: from (x0, y0) to (x1, y1) */
  const bar = (x0, y0, x1, y1, out, r0, r1, n, color, squash, seg = 5) => {
    for (let i = 0; i < seg; i++) {
      const at = (t) => on(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, out), r = (t) => r0 + (r1 - r0) * t;
      k.limb(at(i / seg), at((i + 1) / seg), r(i / seg), r((i + 1) / seg), n, color, head, squash);
    }
  };
  for (const s of [-1, 1]) {   // glaring slits under heavy brows, the inner ends low
    bar(s * 0.07, 0.46, s * 0.3, 0.55, 0.012, 0.042, 0.024, 4, GLOW_EYE, 0.7);
    bar(s * 0.04, 0.5, s * 0.34, 0.65, 0.022, 0.05, 0.036, 4, dark, 1);
  }
  // a wide grin of jagged fangs over a black maw
  bar(-0.34, 0.29, 0.34, 0.29, 0.0, 0.07, 0.07, 6, maw, 0.9, 10);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.095;
    k.spike(on(x, 0.345, 0.04), on(x * 1.03, 0.22 + (i % 2 ? 0.03 : -0.02), 0.085), 0.034, 4, bone, head);
    if (i < 3) k.spike(on(x + 0.047, 0.21, 0.035), on(x + 0.05, 0.31, 0.075), 0.028, 4, bone, head);
  }
  // the crown: a heavy gold band seated on the head, with tall points leaning out a little
  const n = 7, r = 0.2, cz = 0.03; let cy = 0;
  for (let i = 0; i < n; i++) cy += (skin(body, 1, Math.sin((i / n) * Math.PI * 2) * r, cz + Math.cos((i / n) * Math.PI * 2) * r) + 0.015) / n;
  const at = (i, rr, h) => { const t = (i / n) * Math.PI * 2; return [Math.sin(t) * rr, cy + h - Math.cos(t) * rr * 0.12, cz + Math.cos(t) * rr]; };
  for (let i = 0; i < n; i++) {
    k.limb(at(i, r, 0), at(i + 1, r, 0), 0.05, 0.05, 4, gold, head);
    k.limb(at(i, r, 0.02), at(i, r * 1.25, i ? 0.2 : 0.28), 0.06, 0, 4, gold, head, 0.6);
    k.spike(at(i + 0.5, r + 0.025, 0), at(i + 0.5, r + 0.085, 0.01), 0.034, 4, gem, head);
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
