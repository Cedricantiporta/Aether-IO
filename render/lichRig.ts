// The Lich: the real KayKit skeleton (public/models/skeletons.glb, already in the game - no extra download) towering in black robes, a spiked
// iron crown, bone-horned pauldrons, a torn high collar and a horned soul staff. render/Bosses.tsx <Lich> poses it (body, two arms);
// without the skeleton kit the old procedural lich is shown.
import { BufferGeometry, ConeGeometry, DoubleSide, Group, LatheGeometry, Material, Mesh, MeshStandardMaterial, Vector2 } from 'three';
import { kitRig, type SkeletonKit } from './skeletonKit';
import { GB, TAU } from './util';
import { blade, limb, spike } from './bossShapes';

const K = 1.85;   // skeleton units -> the lich's body frame (~3.4 tall, like the old one)
export interface LichRig { body: Group; armL: Group; armR: Group; armLPos: [number, number, number]; armRPos: [number, number, number]; bone: MeshStandardMaterial }

export function buildLichRig(kit: SkeletonKit, lit: Material, glow: Material): LichRig {
  const rg = kitRig(kit, 'W', '#000000'), ribs = kitRig(kit, 'A', '#000000');   // horned helm skull + bare ribcage and arm
  const bone = new MeshStandardMaterial({ map: kit.map, color: '#e8f4e0', roughness: 0.7, transparent: true });
  const mesh = (g: BufferGeometry, m: Material) => { const o = new Mesh(g, m); o.castShadow = m !== glow; return o; };
  const robe = '#3d1b6e', robe2 = '#6630a8', trim = '#b45cff', iron = '#2c2340', gold = '#f2b834', ivory = '#d8cfae', soul = '#5cffd2';
  const b = new GB([0.7, 1.15]), g = new GB([1, 1]);
  const lathe = (pts: [number, number][], seg: number) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), seg);
  // ---- robe: a flaring, torn bell from the ribs to the floor, a darker over-layer, ragged points at the hem
  b.add(lathe([[1.05, 0.12], [0.82, 0.45], [0.56, 0.95], [0.42, 1.45], [0.36, 1.62]], 11), [0, 0, 0], [0, 0, 0], 1, robe);
  b.add(lathe([[0.72, 0.85], [0.56, 1.15], [0.47, 1.45], [0.44, 1.62]], 11), [0, 0, 0], [0, 0.28, 0], 1, robe2);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, long = i % 2 ? 0.42 : 0.25;
    blade(b, [Math.sin(a) * 1.0, 0.2, Math.cos(a) * 1.0], [Math.sin(a) * 1.16, 0.2 - long, Math.cos(a) * 1.16], 0.17, 0.02, i % 2 ? robe : robe2);
  }
  blade(b, [0, 1.62, 0.44], [0, 0.35, 0.98], 0.17, 0.02, trim);   // tabard
  for (let i = 0; i < 3; i++) g.octa(0.07, [0, 1.38 - i * 0.32, 0.53 + i * 0.13], soul, [0.7, 1.3, 0.4]);
  b.torus(0.45, 0.07, [0, 1.6, 0], gold, [Math.PI / 2, 0, 0], 1, 14);
  g.torus(0.95, 0.028, [0, 0.27, 0], soul, [Math.PI / 2, 0, 0], 1, 28);   // soulfire running round the hem
  for (const s of [-1, 1]) blade(g, [s * 0.14, 1.55, 0.5], [s * 0.45, 0.45, 0.95], 0.025, 0.02, trim);
  g.octa(0.17, [0, 2.12, 0.3], soul, [1, 1.3, 0.6]);   // the soul burning in the ribs
  // ---- torn cape and a high collar of black spikes behind the skull
  for (let i = -3; i <= 3; i++) {
    blade(b, [i * 0.2, 2.45, -0.34], [i * 0.42, 0.35 + Math.abs(i % 2) * 0.35, -0.95 - (3 - Math.abs(i)) * 0.07], 0.2, 0.03, i % 2 ? robe : robe2);
    if (i) spike(b, [i * 0.17, 2.4, -0.33], [i * 0.42, 3.55 - Math.abs(i) * 0.16, -0.62], 0.15, 4, i % 2 ? iron : robe2, [1, 0.4, 1]);
  }
  // ---- pauldrons: black domes with a gold rim and swept bone horns
  for (const s of [-1, 1]) {
    limb(b, [s * 0.4, 2.3, 0], [s * 0.84, 2.56, 0], 0.36, 0.2, 7, iron);
    limb(b, [s * 0.42, 2.31, 0], [s * 0.5, 2.36, 0], 0.4, 0.4, 7, gold);
    spike(b, [s * 0.75, 2.55, 0.02], [s * 1.42, 3.12, -0.1], 0.13, 5, ivory);
    spike(b, [s * 0.66, 2.6, 0.18], [s * 0.98, 3.0, 0.34], 0.09, 4, ivory);
    spike(b, [s * 0.66, 2.55, -0.2], [s * 1.02, 2.86, -0.52], 0.09, 4, ivory);
  }
  const body = new Group();
  body.add(mesh(b.build(), lit), mesh(g.build(), glow));
  const torso = mesh(ribs.geo.torso, bone); torso.position.set(0, 1.4, 0); torso.scale.setScalar(K); body.add(torso);
  // ---- the skull (a little smaller than the toy proportions), crown, heavy brow, slit eyes, fangs
  const head = new Group(); head.position.set(0, 2.55, 0.12);
  const skull = mesh(rg.geo.head, bone); skull.scale.setScalar(0.82); head.add(skull);
  const h = new GB([0.75, 1.1]), he = new GB([1, 1]);
  h.torus(0.47, 0.085, [0, 0.82, -0.03], iron, [Math.PI / 2 - 0.1, 0, 0], 1, 14);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, tall = i === 0 ? 0.85 : i % 2 ? 0.4 : 0.62, x = Math.sin(a) * 0.46, z = Math.cos(a) * 0.46 - 0.03;
    spike(h, [x, 0.82, z], [x * 1.45, 0.82 + tall, z * 1.3], 0.1, 4, i % 2 ? iron : gold, [1, 0.55, 1]);
  }
  he.octa(0.08, [0, 0.93, 0.47], soul, [1, 1.5, 0.6]);
  for (const s of [-1, 1]) {
    limb(h, [s * 0.04, 0.5, 0.56], [s * 0.5, 0.72, 0.42], 0.09, 0.065, 4, iron);                 // brow: low inside, high outside
    blade(he, [s * 0.1, 0.43, 0.6], [s * 0.4, 0.57, 0.5], 0.075, 0.06, soul);                     // narrow burning eyes
    h.add(new ConeGeometry(0.035, 0.17, 4), [s * 0.11, 0.1, 0.52], [Math.PI, 0, 0], [1, 1, 1], '#efe8cc');
    spike(h, [s * 0.44, 0.6, 0], [s * 0.95, 0.9, -0.3], 0.1, 4, ivory);                          // horns out of the temples
    spike(h, [s * 0.95, 0.9, -0.3], [s * 1.05, 1.5, -0.2], 0.065, 4, ivory);
  }
  head.add(mesh(h.build(), lit), mesh(he.build(), glow));
  body.add(head);
  // ---- arms: the skeleton's, in torn wide sleeves; the right one holds the soul staff
  const arm = (s: number) => {
    const a = new Group();
    const bones = mesh(ribs.geo.armL.clone(), bone); bones.scale.set(-s * K, K, K); a.add(bones);   // (the left arm, mirrored for the right)
    const sl = new GB([0.75, 1.1]);
    sl.add(lathe([[0.13, 0.05], [0.19, -0.25], [0.31, -0.56]], 8), [s * 0.1, 0, 0], [0, 0, s * 0.22], 1, robe2);
    for (let i = 0; i < 6; i++) { const t = (i / 6) * TAU; blade(sl, [s * 0.22 + Math.cos(t) * 0.27, -0.52, Math.sin(t) * 0.27], [s * 0.26 + Math.cos(t) * 0.34, -0.86, Math.sin(t) * 0.34], 0.09, 0.02, robe); }
    a.add(mesh(sl.build(), lit));
    return a;
  };
  const armL = arm(-1), armR = arm(1);
  const st = new GB([0.8, 1.1]), sg = new GB([1, 1]);
  st.cyl(0.055, 0.07, 3.5, 6, [0, -0.25, 0], iron);
  for (const y of [-1.3, 0.1, 0.9]) st.torus(0.085, 0.03, [0, y, 0], gold, [Math.PI / 2, 0, 0], 1, 8);
  spike(st, [0, -2.0, 0], [0, -2.4, 0], 0.09, 4, gold);
  for (const s of [-1, 1]) {   // two great horns cradle the soul flame
    limb(st, [0, 1.35, 0], [s * 0.42, 1.72, 0], 0.12, 0.085, 5, ivory);
    spike(st, [s * 0.42, 1.72, 0], [s * 0.22, 2.42, 0], 0.085, 5, ivory);
    spike(st, [s * 0.24, 1.55, 0], [s * 0.6, 1.3, 0], 0.07, 4, iron);
  }
  sg.octa(0.27, [0, 1.95, 0], soul, [1, 1.35, 1]); sg.octa(0.12, [0, 1.95, 0], '#ffffff');
  const staff = new Group(); staff.position.set(0.34, -0.92, 0.12); staff.add(mesh(st.build(), lit), mesh(sg.build(), glow));
  armR.add(staff);
  (lit as MeshStandardMaterial).side = DoubleSide;
  return { body, armL, armR, armLPos: [-0.4, 2.32, 0], armRPos: [0.4, 2.32, 0], bone };
}
