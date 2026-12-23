// Giant ROOTED bosses that are only partly in the arena (owner request): Glacius the Frost Wyrm rises out of the far rim (head, long neck and the two
// front claws gripping the rim; the rest of the dragon is below the arena), and the Mire Hydra's long necks that arch in from its body beyond the
// rim to its five heads. Elderroot (rooted, huge) uses the ordinary Bosses2 rig. Angular low-poly style (owner 2026-10-25): tapered wedges, spikes and faceted plates, bright palette, no round blobs.
// Glacius is a real dragon model (render/wyrmRig.ts). Engine side: systems/bosses2.ts (patterns), enemies.ts (rooted: pinned at rootX / rootZ), enemyDefs.rootedHome.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, type BufferGeometry } from 'three';
import { world } from '../engine/world';
import { bossView } from '../engine/systems/bosses2';
import { GameStatus } from '../types';
import { useGameStore } from '../store';
import { CELL, FX, pushHalo, smokePuff } from './fx';
import { GB, TAU, clamp, commitInst, damp } from './util';
import { spike } from './bossShapes';
import { buildWyrmRig, type WyrmPose } from './wyrmRig';

const sin = Math.sin, cos = Math.cos;
const wrapPi = (a: number): number => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

// ============================================================================ the hydra necks
const HN = 16, MAX_HEADS = 8;
function buildNeck() {
  const seg = new GB([0.8, 1.12]).ico(1, [0, 0, 0], '#35823f', [1, 0.9, 1.2], 0).build();
  const belly = new GB([0.9, 1.1]).ico(1, [0, 0, 0], '#c8d88a', [0.5, 0.8, 0.5], 0).build();
  const ridge = new GB([1, 1]);   // dorsal plate with two swept side barbs, one per neck segment
  spike(ridge, [0, 0.25, 0], [0, 1.5, -0.4], 0.3, 4, '#1f4a28', [0.55, 1, 1]);
  for (const s of [-1, 1]) spike(ridge, [s * 0.5, 0.2, 0], [s * 1.0, 0.85, -0.3], 0.12, 4, '#e4e0b8');
  return { seg, belly, ridge: ridge.build() };
}

const _o = new Object3D();
function put(m: InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, ry = 0, rx = 0): void {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, 0, 'YXZ'); _o.scale.set(sx, sy, sz); _o.updateMatrix(); m.setMatrixAt(i, _o.matrix);
}
const inst = (g: BufferGeometry, m: MeshStandardMaterial, cap: number): InstancedMesh => { const im = new InstancedMesh(g, m, cap); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(DynamicDrawUsage); im.castShadow = true; return im; };

export function GiantBosses() {
  const G = useMemo(() => {
    const n = buildNeck();
    const lit = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.82, metalness: 0.05, side: DoubleSide });
    const glowM = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(2, 2, 2) });
    const wyrm = buildWyrmRig(lit, glowM);
    return {
      wyrm, lit, glowM,
      claws: inst(wyrm.claw, lit, 2),
      hSeg: inst(n.seg, lit, MAX_HEADS * HN), hBelly: inst(n.belly, lit, MAX_HEADS * HN), hRidge: inst(n.ridge, lit, MAX_HEADS * HN),
    };
  }, []);
  const root = useRef<Group>(null!);
  const S = useRef({ dy: 0, pitch: 0, jaw: 0, yaw: 0, claw: 0, glow: 0 });
  const P = useMemo<WyrmPose>(() => ({ headX: 0, headY: 0, headZ: 0, yaw: 0, pitch: 0, jaw: 0, flap: 0, sink: 0, t: 0 }), []);

  useFrame(({ clock }, dtRaw) => {
    const status = useGameStore.getState().status;
    const dt = status === GameStatus.PAUSED ? 0 : Math.min(dtRaw, 0.05), TT = clock.elapsedTime;
    const id = bossView.id;
    const e = id >= 0 ? world.enemies[id] : null;
    const on = !!e && e.active && e.rooted && status !== GameStatus.MENU && status !== GameStatus.HERO_SELECT;
    const dragon = on && e!.kind === 'BOSS_WYRM', hydra = on && e!.kind === 'BOSS_HYDRA';
    root.current.visible = dragon;
    let nHead = 0;
    if (dragon && e) {
      const s = S.current, t = e.animT, st = e.state, p = e.pattern, k = e.stateT;
      let tDy = sin(t * 1.4) * 0.22, tPitch = 0.1, tJaw = 0.12, tClaw = 0, tGlow = 1 + e.phase * 0.3;
      if (st === 'SPAWN') { const q = clamp(k / 1.6, 0, 1); tDy = -(1 - q * q) * 12; }
      if (p === 0 && st === 'WINDUP') { tPitch = -0.28 * clamp(k / 1.0, 0, 1); tJaw = 0.2 + 0.7 * clamp(k / 1.0, 0, 1); tGlow += 1; }
      else if (p === 0 && st === 'ATTACK') { tPitch = 0.12; tJaw = 0.95; tGlow += 1.6; }
      else if (p === 2 && (st === 'WINDUP' || st === 'ATTACK')) { tPitch = -0.7; tJaw = 0.8; tDy += 1.2; tGlow += 1.2; }   // roars at the sky
      else if (p === 3 && st !== 'RECOVER') { tPitch = -0.45; tJaw = 0.6; tGlow += 1.2; }
      else if ((p === 1 || p === 5) && (st === 'WINDUP' || st === 'ATTACK')) { tClaw = 1; tPitch = 0.2; tDy -= 0.5; tGlow += 1; }   // claws dig in as the ice erupts
      else if (p === 4 && (st === 'WINDUP' || st === 'ATTACK')) { tPitch = 0.3; tJaw = 0.5; }
      if (st === 'DYING') tDy = -clamp(e.deathT / 0.6, 0, 1) * 10;
      const f = st === 'WINDUP' || st === 'ATTACK' ? 11 : 6;
      s.dy = damp(s.dy, tDy, 9, dt); s.pitch = damp(s.pitch, tPitch, f, dt); s.jaw = damp(s.jaw, tJaw, f, dt); s.claw = damp(s.claw, tClaw, 14, dt); s.glow = damp(s.glow, tGlow, 8, dt);
      const baseYaw = Math.atan2(-e.pos.x, -e.pos.z);
      s.yaw = damp(s.yaw, clamp(wrapPi(e.facing - baseYaw), -1.15, 1.15), 7, dt);
      root.current.position.set(e.pos.x, 0, e.pos.z); root.current.rotation.y = baseYaw;
      const H = 6.2 + s.dy;
      const fl = 0.04 + sin(t * 1.6) * 0.07 + (p === 2 && (st === 'WINDUP' || st === 'ATTACK') ? 0.22 : 0) + (st === 'WINDUP' ? 0.05 : 0);   // slow flap, big on the roar
      G.glowM.color.setScalar(1.2 + s.glow * 0.8 + 0.2 * sin(TT * 5));
      P.headX = s.yaw * 2.4; P.headY = H - 0.8; P.headZ = -2.2 - s.pitch * 2; P.yaw = s.yaw; P.pitch = s.pitch - 0.3; P.jaw = s.jaw; P.flap = fl; P.sink = s.dy; P.t = t;
      G.wyrm.pose(P);
      for (let i = 0; i < 2; i++) {   // front claws grip the rim (dig in / clench on the ice attacks)
        const sd = i ? 1 : -1;
        put(G.claws, i, sd * 6.2, -0.15 - s.claw * 0.1 + Math.min(0, s.dy) * 0.6, -0.8 + s.claw * 0.9, sd * 1.3, 1.3 * (1 - s.claw * 0.2), 1.3, sd * (-0.2 - s.claw * 0.08), -0.55 - s.claw * 0.2);
      }
      if (dt > 0 && st !== 'DYING') {   // cold mist from the nostrils, sparkles round the claws, a soft glow on the head
        const hx = e.pos.x + sin(baseYaw + s.yaw) * 6, hz = e.pos.z + cos(baseYaw + s.yaw) * 6;
        if (Math.random() < dt * 8) smokePuff(hx, H - 0.8, hz, 1, 0xd6f1ff, 1.3, 1.2, 0.5, 1.2, 0.3);
        if (Math.random() < dt * 4) FX.add.emit(e.pos.x + (Math.random() - 0.5) * 14, 0.5 + Math.random() * 1.5, e.pos.z - 1 + Math.random() * 2, 0, 0.8, 0, 0.9, 0.22, 0.03, 1.4, 2.0, 2.4, 0.7, CELL.STAR, 0, 1, 0, 3);
        pushHalo(e.pos.x + sin(baseYaw + s.yaw) * 1.0, H + 0.3, e.pos.z + cos(baseYaw + s.yaw) * 1.0, 5 + s.glow, 0.5, 1.2, 1.7, 0.18 + 0.07 * s.glow, CELL.GLOW);
      }
    }
    G.claws.count = dragon ? 2 : 0; G.claws.instanceMatrix.needsUpdate = true; G.claws.visible = dragon;

    // ---- hydra necks: every living head gets a chain of segments arching in from the body beyond the rim
    if (hydra && e) {
      const list = world.enemies;
      for (let i = 0; i < list.length && nHead < MAX_HEADS; i++) {
        const h = list[i];
        if (!h.active || h.kind !== 'BOSS_HYDRA_HEAD' || h.state === 'DYING') continue;
        const bx = e.pos.x + (nHead - 2) * 1.8, bz = e.pos.z + 1.6, by = 0.6;
        const hx = h.pos.x, hz = h.pos.z, hy = 1.5;
        const dist = Math.hypot(hx - bx, hz - bz), arch = 5 + dist * 0.16;
        const mx = (bx + hx) / 2, mz = (bz + hz) / 2, my = Math.max(by, hy) + arch;
        const nx = -(hz - bz) / (dist || 1), nz = (hx - bx) / (dist || 1);
        for (let q = 0; q < HN; q++) {
          const u = (q + 0.5) / HN, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
          const sw = sin(TT * 1.4 + u * 5 + nHead * 1.3) * 0.7 * sin(Math.PI * u);
          const x = a * bx + b * mx + c * hx + nx * sw, y = a * by + b * my + c * hy, z = a * bz + b * mz + c * hz + nz * sw;
          const r = 1.4 - 0.45 * u;
          put(G.hSeg, nHead * HN + q, x, y, z, r, r, r);
          put(G.hBelly, nHead * HN + q, x, y - r * 0.35, z, r * 0.75, r * 0.7, r * 0.75);
          put(G.hRidge, nHead * HN + q, x, y + r * 0.7, z, r * 0.9, r * 0.9, r * 0.9);
        }
        nHead++;
      }
    }
    commitInst(G.hSeg, nHead * HN); commitInst(G.hBelly, nHead * HN); commitInst(G.hRidge, nHead * HN);
  });

  return (
    <>
      <group ref={root} visible={false}>
        <primitive object={G.wyrm.root} /><primitive object={G.claws} />
      </group>
      <primitive object={G.hSeg} /><primitive object={G.hBelly} /><primitive object={G.hRidge} />
    </>
  );
}
