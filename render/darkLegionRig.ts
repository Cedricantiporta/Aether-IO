// Dark Legion (Necromancer's Mythic staff, weaponPerks.ts DARK_LEGION): the DARK KNIGHT (replaces skeleton warriors). The DARK DRAGON (replaces the Bone Golem)
// is the real ice dragon model dyed shadow-black: render/wyrmRig.ts darkWyrmDef().
// Same jointed RigDef as the skeletons (render/skeletonRig.ts) so render/Minions.tsx poses them with the same walk / swing code; glow parts (violet visor, eyes,
// runes, wing edges) go in the second geometry (glowOf). Rounded, toy-like shapes in near-black plum with soft violet light: dark, but still cute.
import { GB } from './util';
import { glowOf, sub, type V3, type RigDef } from './skeletonRig';
import type { BufferGeometry } from 'three';

const PLATE = '#2a2142', PLATE2 = '#1d1630', TRIM = '#6a3fb0', PURPLE = '#8a4cff';
type Fn = (g: GB, at: (p: V3) => V3, gl: GB) => void;
const maker = (shade: [number, number]) => (o: V3, f: Fn): BufferGeometry => {
  const g = new GB(shade), gl = new GB([1, 1]); f(g, (p) => sub(p, o), gl);
  const geo = g.build(); if (gl.parts.length) glowOf.set(geo, gl.build()); return geo;
};

/** Dark Knight: chunky near-black armour, big round pauldrons, plumed helm with a glowing visor slit, kite shield and a glowing blade. */
export function darkKnightDef(): RigDef {
  const hips: V3 = [0, 0.8, 0], head: V3 = [0, 1.45, 0], armL: V3 = [-0.3, 1.4, 0], armR: V3 = [0.3, 1.4, 0], legL: V3 = [-0.12, 0.8, 0], legR: V3 = [0.12, 0.8, 0];
  const mk = maker([0.85, 1.1]);
  const leg = (s: number, o: V3) => mk(o, (g, at) => { g.cyl(0.085, 0.07, 0.62, 7, at([s * 0.12, 0.45, 0]), PLATE); g.sph(0.095, at([s * 0.12, 0.72, 0.02]), TRIM, 1, 6); g.box(0.15, 0.09, 0.26, at([s * 0.12, 0.05, 0.05]), PLATE2); });
  return {
    hips, head, armL, armR, legL, legR,
    geo: {
      torso: mk(hips, (g, at, gl) => {
        g.sph(0.31, at([0, 1.1, 0]), PLATE, [1.1, 1.1, 0.88], 9);                              // breastplate
        g.cyl(0.27, 0.33, 0.3, 9, at([0, 0.78, 0]), PLATE2);                                   // skirt
        g.cyl(0.3, 0.3, 0.06, 9, at([0, 0.9, 0]), TRIM);                                       // belt
        gl.sph(0.075, at([0, 1.12, 0.26]), '#ffffff', [1, 1, 0.5], 6);                         // soul gem
        g.sph(0.22, at([0, 1.2, -0.17]), PLATE2, [1, 1.2, 0.6], 7);                            // back plate
      }),
      head: mk(head, (g, at, gl) => {
        g.sph(0.25, at([0, 1.64, 0]), PLATE, [1, 1.05, 1.05], 9);                              // great helm
        gl.box(0.24, 0.05, 0.05, at([0, 1.65, 0.23]), '#ffffff');                              // glowing visor slit
        for (const s of [-1, 1]) g.cone(0.06, 0.26, 6, at([s * 0.2, 1.84, -0.02]), TRIM, [0, 0, -s * 0.7]);   // little horns
        g.cone(0.07, 0.42, 6, at([0, 1.92, -0.14]), PURPLE, [-0.8, 0, 0]);                      // plume
      }),
      armL: mk(armL, (g, at, gl) => {
        g.sph(0.15, at([-0.3, 1.4, 0]), PLATE, [1.1, 0.8, 1], 8);                              // pauldron
        g.cyl(0.055, 0.05, 0.5, 6, at([-0.32, 1.14, 0]), PLATE2);
        g.sph(0.07, at([-0.33, 0.88, 0.02]), PLATE, 1, 6);
        g.cyl(0.3, 0.3, 0.07, 10, at([-0.4, 0.96, 0.08]), PLATE2, [0, 0, Math.PI / 2], [1, 1.2, 1]);   // round shield
        g.cyl(0.31, 0.31, 0.04, 10, at([-0.435, 0.96, 0.08]), TRIM, [0, 0, Math.PI / 2], [0.6, 0.75, 0.6]);
        gl.sph(0.07, at([-0.46, 0.96, 0.08]), '#ffffff', [0.5, 1, 1], 6);
      }),
      armR: mk(armR, (g, at, gl) => {
        g.sph(0.15, at([0.3, 1.4, 0]), PLATE, [1.1, 0.8, 1], 8);
        g.cyl(0.055, 0.05, 0.5, 6, at([0.32, 1.14, 0]), PLATE2);
        g.sph(0.07, at([0.33, 0.88, 0.02]), PLATE, 1, 6);
        g.box(0.11, 0.95, 0.035, at([0.34, 0.48, 0]), '#3a2f5c'); gl.box(0.03, 0.9, 0.05, at([0.34, 0.47, 0]), '#ffffff');   // blade (points down, swings up)
        g.box(0.3, 0.06, 0.07, at([0.34, 0.95, 0]), TRIM); g.cyl(0.03, 0.03, 0.18, 5, at([0.34, 1.05, 0]), PLATE2);
      }),
      legL: leg(-1, legL), legR: leg(1, legR),
    },
  };
}
