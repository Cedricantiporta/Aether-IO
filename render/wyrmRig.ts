// Glacius the Frost Wyrm: a real low-poly ice dragon model (CC0, render/wyrmMesh.ts from art/tools/bake_ice_dragon.py) as a SkinnedMesh with bones
// built here: the body lies beyond the far rim, the neck is bent along a curve up to the head, the wings spread behind, two of its clawed legs grip
// the rim (render/GiantBosses.tsx drives it from the engine state). Extra ice horns, fangs, neck crystals and glowing slit eyes hang on the bones.
// The geometry is bundled (20 KB), so there is nothing to load and nothing can pop in. No per-frame allocations.
import {
  Bone, BufferGeometry, Color, ConeGeometry, Euler, Float32BufferAttribute, Group, Material, Matrix4, Mesh, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3,
} from 'three';
import { WYRM_F, WYRM_V } from './wyrmMesh';
import { GB, clamp } from './util';
import { glowOf, type RigDef } from './skeletonRig';
import { blade, spike } from './bossShapes';

type V3 = [number, number, number];
const K = 3;   // model units -> world units
// colour codes of bake_ice_dragon.py: scales, belly, membrane, wing bone, spines / horns, mouth
const COL = ['#2a679e', '#9fd4ea', '#1f3478', '#86d4f4', '#e6f9ff', '#2a1038'];
const ICE = '#e6f9ff', ICE2 = '#8fdcff';
// bones and their bind positions (model units: y up, +z = the snout)
const BODY = 0, N1 = 1, N2 = 2, N3 = 3, HEAD = 4, JAW = 5, WL = 6, WR = 7, TAIL = 8;
const BIND: V3[] = [[0, 2.5, 0], [0, 2.8, 1.45], [0, 3.12, 2.25], [0, 3.25, 3.0], [0, 3.3, 3.65], [0, 3.2, 3.95], [-0.45, 3.4, 0.2], [0.45, 3.4, 0.2], [0, 2.0, -1.8]];
const HEAD_W = 2.9, HEAD_SCALE = 2.15, NECK_W = [2.2, 2.0, 1.75];

const smooth = (v: number): number => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
/** two bones + the weight of the first, by the bind position of a vertex */
function weightOf(x: number, y: number, z: number): [number, number, number] {
  if (Math.abs(x) > 0.34 && y > 3.45 && z < 1.6) { const w = smooth((y - 3.45) / 0.6); return [x > 0 ? WR : WL, BODY, w]; }
  if (z > 3.82 && y < 3.2) { return [JAW, HEAD, smooth((z - 3.8) / 0.25)]; }
  if (z < -0.6) return [TAIL, BODY, smooth((-0.6 - z) / 2.2)];
  const at = [0.55, 1.45, 2.25, 3.0, 3.6], bone = [BODY, N1, N2, N3, HEAD];
  if (z <= at[0]) return [BODY, BODY, 1];
  for (let i = 1; i < at.length; i++) if (z < at[i]) { const k = (z - at[i - 1]) / (at[i] - at[i - 1]); return [bone[i], bone[i - 1], k]; }
  return [HEAD, HEAD, 1];
}

/** flat triangles of the faces that pass `keep` (mirrored: the source is the right half) */
function faces(mirror: boolean, keep: (x: number, y: number, z: number) => boolean): { pos: number[]; col: number[]; src: number[] } {
  const pos: number[] = [], col: number[] = [], src: number[] = [], c = new Color();
  for (let i = 0, n = 0; i < WYRM_F.length; n++) {
    const code = WYRM_F[i], nc = WYRM_F[i + 1], at = i + 2; i = at + nc;
    let ok = true;
    for (let k = 0; k < nc && ok; k++) { const v = WYRM_F[at + k] * 3; ok = keep(WYRM_V[v] / 100, WYRM_V[v + 1] / 100, WYRM_V[v + 2] / 100); }
    if (!ok) continue;
    c.set(COL[code]).multiplyScalar(0.9 + ((n * 37) % 11) * 0.02);   // a little facet variation
    for (let side = 1; side >= (mirror ? -1 : 1); side -= 2) {
      for (let t = 1; t < nc - 1; t++) {
        const tri = side > 0 ? [0, t, t + 1] : [0, t + 1, t];
        for (const k of tri) {
          const v = WYRM_F[at + k] * 3, x = (WYRM_V[v] / 100) * side, y = WYRM_V[v + 1] / 100, z = WYRM_V[v + 2] / 100;
          pos.push(x * K, y * K, z * K); col.push(c.r, c.g, c.b); src.push(x, y, z);
        }
      }
    }
  }
  return { pos, col, src };
}
function geom(pos: number[], col: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** extra parts authored in model units, moved into a bone's frame */
function onBone(b: GB, bone: number): BufferGeometry { const g = b.build(); g.translate(-BIND[bone][0], -BIND[bone][1], -BIND[bone][2]); g.scale(K, K, K); return g; }
function fang(b: GB, at: V3, len: number, r: number, up: boolean): void { b.add(new ConeGeometry(r, len, 4), [at[0], at[1] + (up ? len / 2 : -len / 2), at[2]], [up ? 0 : Math.PI, 0, 0], [1, 1, 1], '#ffffff'); }

export interface WyrmPose { headX: number; headY: number; headZ: number; yaw: number; pitch: number; jaw: number; flap: number; sink: number; t: number }
export interface Wyrm { root: Group; claw: BufferGeometry; pose(p: WyrmPose): void }

export function buildWyrmRig(lit: Material, glow: Material): Wyrm {
  const all = faces(true, () => true);
  const geo = geom(all.pos, all.col), n = all.pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [a, b, w] = weightOf(all.src[i * 3], all.src[i * 3 + 1], all.src[i * 3 + 2]);
    si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = w; sw[i * 4 + 1] = 1 - w;
  }
  geo.setAttribute('skinIndex', new Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new Float32BufferAttribute(sw, 4));

  const mesh = new SkinnedMesh(geo, lit); mesh.castShadow = true; mesh.frustumCulled = false;
  const bones = BIND.map(() => new Bone());
  bones.forEach((b, i) => {
    const p = BIND[i];
    if (i === JAW) { b.position.set((p[0] - BIND[HEAD][0]) * K, (p[1] - BIND[HEAD][1]) * K, (p[2] - BIND[HEAD][2]) * K); bones[HEAD].add(b); }
    else { b.position.set(p[0] * K, p[1] * K, p[2] * K); mesh.add(b); }
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones), new Matrix4());
  const root = new Group(); root.add(mesh);
  const part = (bone: number, g: BufferGeometry, m: Material) => { const o = new Mesh(g, m); o.castShadow = m === lit; o.frustumCulled = false; bones[bone].add(o); return o; };

  // ---- head: long swept horns, cheek and chin spikes, heavy brows, fangs, narrow glowing eyes
  const head = new GB([0.8, 1.1]), eyes = new GB([1, 1]), jaw = new GB([0.8, 1.1]);
  for (const s of [-1, 1]) {
    spike(head, [s * 0.24, 3.72, 4.1], [s * 0.95, 4.55, 2.55], 0.17, 5, ICE);
    spike(head, [s * 0.34, 3.6, 3.85], [s * 1.05, 3.85, 2.75], 0.11, 4, ICE);
    spike(head, [s * 0.36, 3.35, 3.9], [s * 0.85, 3.15, 3.2], 0.09, 4, ICE2);
    blade(head, [s * 0.06, 3.8, 4.74], [s * 0.56, 4.14, 4.16], 0.12, 0.09, '#0e2a48');   // brow: low at the snout, high at the back = a glare
    blade(eyes, [s * 0.14, 3.72, 4.78], [s * 0.45, 3.93, 4.36], 0.085, 0.07, '#aef8ff');
    fang(head, [s * 0.2, 3.3, 5.05], 0.34, 0.06, false); fang(head, [s * 0.26, 3.3, 4.7], 0.22, 0.05, false); fang(head, [s * 0.3, 3.3, 4.4], 0.18, 0.045, false);
    fang(jaw, [s * 0.17, 2.98, 4.85], 0.24, 0.05, true); fang(jaw, [s * 0.26, 3.02, 4.5], 0.16, 0.045, true);
    spike(jaw, [s * 0.3, 2.95, 4.15], [s * 0.68, 2.55, 3.65], 0.09, 4, ICE);
  }
  spike(head, [0, 3.68, 4.95], [0, 4.15, 4.6], 0.09, 4, ICE);
  spike(jaw, [0, 2.82, 4.8], [0, 2.4, 4.65], 0.09, 4, ICE2);
  part(HEAD, onBone(head, HEAD), lit); part(HEAD, onBone(eyes, HEAD), glow); part(JAW, onBone(jaw, JAW), lit);
  const throat = new GB([1, 1]).octa(0.2, [0, 3.15, 4.25], '#48e0ff', [1, 0.5, 2.2]);
  const mouth = part(JAW, onBone(throat, JAW), glow);
  // ---- ice crystals bursting out of the neck and shoulders
  const crystals = (bone: number, len: number) => {
    const c = new GB([0.85, 1.15]), p = BIND[bone];
    for (const s of [-1, 1]) { spike(c, [s * 0.18, p[1] + 0.12, p[2]], [s * (0.25 + len * 0.6), p[1] + 0.2 + len * 0.75, p[2] - len * 0.6], 0.13, 4, ICE); spike(c, [s * 0.22, p[1] + 0.05, p[2] + 0.2], [s * (0.3 + len * 0.55), p[1] + len * 0.3, p[2] - len * 0.25], 0.08, 4, ICE2); }
    part(bone, onBone(c, bone), lit);
  };
  crystals(N1, 0.95); crystals(N2, 0.75); crystals(N3, 0.55);
  const sh = new GB([0.85, 1.15]);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) spike(sh, [s * 0.5, 2.9, 0.7 - i * 0.45], [s * (1.5 - i * 0.12), 3.9 - i * 0.15, 0.3 - i * 0.55], 0.22 - i * 0.03, 4, ICE);
  part(BODY, onBone(sh, BODY), lit);

  // ---- a clawed hind leg of the model, reused as the two fists on the rim (origin under the foot, toes toward +z)
  const leg = faces(false, (x, y, z) => x > 0.3 && y < 1.9 && Math.abs(z) < 1.5);
  const lg = geom(leg.pos, leg.col); lg.translate(-1.1 * K, 0, 0.1 * K);
  const talons = new GB([0.85, 1.1]);
  for (let i = -1; i <= 1; i++) { spike(talons, [i * 0.18, 0.2, 0.3], [i * 0.3, -0.06, 0.95], 0.11, 4, '#ffffff'); spike(talons, [i * 0.14, 0.62, -0.12], [i * 0.34, 1.15, -0.55], 0.09, 4, ICE); }
  const tg = talons.build(); tg.scale(K, K, K);
  const tp = tg.attributes.position.array as Float32Array, tc = tg.attributes.color.array as Float32Array;
  const claw = geom([...(lg.attributes.position.array as Float32Array), ...(tg.index ? tg.toNonIndexed().attributes.position.array as Float32Array : tp)],
    [...(lg.attributes.color.array as Float32Array), ...(tg.index ? tg.toNonIndexed().attributes.color.array as Float32Array : tc)]);
  lg.dispose(); tg.dispose();

  // ---- posing: body below the rim, neck along a cubic curve to the head
  const A = new Vector3(), B = new Vector3(), C = new Vector3(), H = new Vector3(), P = new Vector3(), T = new Vector3(), Z = new Vector3(0, 0, 1);
  const bodyP = new Vector3(), e = new Euler(0, 0, 0, 'YXZ'), U = [0.1, 0.4, 0.7];
  const joint = [new Vector3(), new Vector3(), new Vector3()];
  const bindLen = [BIND[N2], BIND[N3], BIND[HEAD]].map((p, i) => Math.hypot(p[1] - BIND[N1 + i][1], p[2] - BIND[N1 + i][2]) * K);
  const bez = (u: number, out: Vector3) => { const v = 1 - u; return out.set(0, 0, 0).addScaledVector(A, v * v * v).addScaledVector(B, 3 * v * v * u).addScaledVector(C, 3 * v * u * u).addScaledVector(H, u * u * u); };
  const follow = (i: number) => {   // wing / tail roots stay on the body
    const p = BIND[i];
    bones[i].position.set((p[0] - BIND[BODY][0]) * K, (p[1] - BIND[BODY][1]) * K, (p[2] - BIND[BODY][2]) * K).applyQuaternion(bones[BODY].quaternion).add(bodyP);
  };
  return {
    root, claw,
    pose(p) {
      bodyP.set(0, -3.2 + p.sink * 0.55 + Math.sin(p.t * 1.4) * 0.15, -9.5);
      bones[BODY].position.copy(bodyP); bones[BODY].rotation.set(-0.45 + p.pitch * 0.2, p.yaw * 0.25, 0);
      follow(TAIL);
      bones[TAIL].rotation.set(-0.5, Math.sin(p.t * 0.9) * 0.3, 0);
      for (let s = -1; s <= 1; s += 2) {   // wings: chord pitched up toward the camera, spread out to the sides
        const w = bones[s < 0 ? WL : WR];
        w.position.set(s * 2.4, 3.4 + p.sink * 0.6, -5.2);   // (the shoulders are raised above the rim so the wings frame the head at the game camera)
        w.rotation.set(0.75 + p.pitch * 0.15, s * 0.5, -s * (1.2 + p.flap * 1.4), 'ZYX'); w.scale.setScalar(1.15);
      }
      H.set(p.headX, p.headY, p.headZ);
      A.set(0, bodyP.y + 0.6, bodyP.z + 2.6);
      B.set(p.headX * 0.2, A.y + 7.5, A.z + 0.5);
      C.set(p.headX - Math.sin(p.yaw) * 3.5, p.headY + 0.6 + p.pitch * 2.5, p.headZ - Math.cos(p.yaw) * 4.5);
      for (let i = 0; i < 3; i++) { bez(U[i], joint[i]); joint[i].x += Math.sin(p.t * 0.8 + i * 1.3) * 0.35 * (1 - U[i]); }
      for (let i = 0; i < 3; i++) {
        const bone = bones[N1 + i], next = i < 2 ? joint[i + 1] : H;
        T.copy(next).sub(i ? joint[i - 1] : A).normalize();
        bone.position.copy(joint[i]); bone.quaternion.setFromUnitVectors(Z, T);
        const len = P.copy(next).sub(joint[i]).length();
        bone.scale.set(NECK_W[i], NECK_W[i], clamp(len / bindLen[i], 1, 2.4));
      }
      bones[HEAD].position.copy(H); bones[HEAD].quaternion.setFromEuler(e.set(p.pitch, p.yaw, 0, 'YXZ')); bones[HEAD].scale.set(HEAD_W, HEAD_SCALE, HEAD_SCALE);
      bones[JAW].rotation.x = p.jaw * 0.6;
      mouth.visible = p.jaw > 0.35;
    },
  };
}

// ---------------------------------------------------------------- the Necromancer's Dark Dragon: the same real model, small and shadow-black
/** The parts of a jointed RigDef (render/skeletonRig.ts) so render/Minions.tsx poses it like before: torso + tail, neck + head, the two wings laid
 *  out flat (they flap about z) and the two legs. No extra download. */
export function darkWyrmDef(): RigDef {
  const S = 0.34, HEAD_UP = 1.55, hips: V3 = [0, 1.1, 0], head: V3 = [0, 1.35, 0.6];
  const armL: V3 = [-0.3, 1.45, 0.05], armR: V3 = [0.3, 1.45, 0.05], legL: V3 = [-0.3, 0.8, 0], legR: V3 = [0.3, 0.8, 0];
  const dark = ['#2a1c4e', '#6a45a8', '#451a72', '#9a6ae0', '#cfb0ff', '#190a2c'], c = new Color();
  /** triangles that pass `keep`, moved by `map` (model units -> the part's frame) */
  const cut = (side: number, keep: (x: number, y: number, z: number) => boolean, map: (x: number, y: number, z: number, out: Vector3) => Vector3): BufferGeometry => {
    const pos: number[] = [], col: number[] = [], v3 = new Vector3();
    for (let i = 0; i < WYRM_F.length;) {
      const code = WYRM_F[i], nc = WYRM_F[i + 1], at = i + 2; i = at + nc;
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < nc; k++) { const v = WYRM_F[at + k] * 3; cx += WYRM_V[v] / 100; cy += WYRM_V[v + 1] / 100; cz += WYRM_V[v + 2] / 100; }
      if (!keep(cx / nc, cy / nc, cz / nc)) continue;
      c.set(dark[code]);
      for (let sd = -1; sd <= 1; sd += 2) {
        if (side && sd !== side) continue;
        for (let t = 1; t < nc - 1; t++) for (const k of sd > 0 ? [0, t, t + 1] : [0, t + 1, t]) {
          const v = WYRM_F[at + k] * 3;
          map((WYRM_V[v] / 100) * sd, WYRM_V[v + 1] / 100, WYRM_V[v + 2] / 100, v3);
          pos.push(v3.x, v3.y, v3.z); col.push(c.r, c.g, c.b);
        }
      }
    }
    return geom(pos, col);
  };
  const isWing = (x: number, y: number, z: number) => Math.abs(x) > 0.4 && y > 3.9 && z < 1.6, isLeg = (x: number, y: number, z: number) => Math.abs(x) > 0.3 && y < 1.9 && Math.abs(z) < 1.5;
  const isHead = (_x: number, _y: number, z: number) => z > 2.3;
  const torso = cut(0, (x, y, z) => !isWing(x, y, z) && !isLeg(x, y, z) && !isHead(x, y, z), (x, y, z, o) => o.set(x * S * 1.5, (y - 2.4) * S * 1.3, (z < -1.8 ? -1.8 + (z + 1.8) * 0.55 : z) * S));
  // the neck rises and the head grows, so it reads as a dragon at the small size
  const headGeo = cut(0, isHead, (x, y, z, o) => { const u = Math.min(1, Math.max(0, (z - 2.3) / 1.3)), k = 1.2 + u * HEAD_UP * 0.65; return o.set(x * S * k * 1.25, (y - 3.25) * S * k + u * 0.3, (z - 2.3) * S * (1 + u * 0.5) + 0.18); });
  const wing = (s: number) => cut(s, isWing, (x, y, z, o) => o.set(s * (y - 3.4) * S * 1.35 + (x - s * 0.7) * S * 0.3, -(x - s * 0.7) * s * S * 0.3 + Math.max(0, y - 4) * S * 0.12, (z + 0.2) * S));
  const leg = (s: number) => cut(s, isLeg, (x, y, z, o) => o.set((x - s * 0.8) * S * 1.3, (y - 1.9) * S * 0.9, z * S * 1.2));
  const eyes = new GB([1, 1]);
  for (const s of [-1, 1]) { blade(eyes, [s * 0.1, 0.56, 0.98], [s * 0.3, 0.66, 0.8], 0.06, 0.05, '#ffffff'); spike(eyes, [s * 0.1, 0.5, 1.0], [s * 0.16, 0.5, 1.02], 0.02, 3, '#ffffff'); }
  glowOf.set(headGeo, eyes.build());
  return { hips, head, armL, armR, legL, legR, geo: { torso, head: headGeo, armL: wing(-1), armR: wing(1), legL: leg(-1), legR: leg(1) } };
}
