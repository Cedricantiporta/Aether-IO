// Ignar's clips from his engine state (render/Bosses2.tsx keeps the spin, spawn, death sink, form tint, wings and auras): wind-ups raise the
// great sword, the strike frame lands as ATTACK (the damage) starts, his charge is a run, the guard and the burst hold the raise.
import type { MeshStandardMaterial } from 'three';
import type { Enemy } from '../engine/types';
import { bf } from '../engine/systems/bossForms';
import { bossView } from '../engine/systems/bosses2';
import type { BossActor } from './bossActor';
import { clamp } from './util';

/** model height -> the boss's rig units (the old rig stood ~3.4 to the helm, 4.5 to the horn tips) */
const H = 3.55;
/** seconds of each pattern's wind-up (only paces the raise) */
const WIND = [1.0, 1.0, 0.8, 0.8, 0.5, 0.8, 0.5, 0.5];
let lastHit = 0, x = 0, z = 0, speed = 0;

export function warlordAnim(a: BossActor, e: Enemy, dt: number, look: MeshStandardMaterial, dy: number): void {
  const hitAt = a.hit('weapon'), st = e.state, p = e.pattern, k = e.stateT;
  if (dt > 0) { speed += (Math.min(20, Math.hypot(e.pos.x - x, e.pos.z - z) / dt) - speed) * Math.min(1, dt * 10); x = e.pos.x; z = e.pos.z; }
  const hitNow = e.hitFlash > 0.5 && e.hitFlash - lastHit > 0.3; lastHit = e.hitFlash;
  const raised = p === 2 || p === 5 || p === 6;   // arms held up / guard: no chop
  const hold = st !== 'DYING' && (e.freezeT > 0 || e.stunT > 0 || e.downT > 0);
  if (st === 'DYING') a.play('death', e.deathT / 0.6, false, dt);
  else if (hold) a.play(a.clip, a.u, false, 0);
  else if (bf.beat[e.id] > 0) a.play('weapon', 0.25, false, dt);
  else if (st === 'WINDUP') a.play('weapon', clamp(k / (WIND[p] ?? 0.8), 0, 1) * hitAt * (raised ? 0.6 : 0.9), false, dt);
  else if (st === 'ATTACK') {
    if (p === 7) { if (bossView.dashPh === 0) a.play('run', a.clip === 'run' ? a.u + dt * 2.6 : 0, true, dt); else a.play('weapon', hitAt, false, dt); }
    else if (raised) a.play('weapon', hitAt * 0.6, false, dt);
    else if (p === 0) a.play('weapon', hitAt, false, dt);   // the spinning cleave: the blade stays out
    else a.play('weapon', Math.min(1, hitAt + (k / 0.45) * (1 - hitAt)), false, dt);
  } else if (a.clip === 'weapon' && a.u > 0.3 && a.u < 1) a.play('weapon', Math.min(1, a.u + dt / a.dur('weapon')), false, dt);   // follow-through
  else if (speed > 0.6) {
    const run = speed > 3.2 ? 'run' : 'move';
    const stride = a.stride(run) * H * e.radius;   // world units per cycle (scale = radius / rig radius 1)
    a.play(run, (a.clip === run ? a.u : 0) + dt * clamp(speed / (stride || 1), 0.6, 2.6), true, dt);
  } else if (hitNow && a.clip !== 'hit') a.play('hit', 0, false, dt);
  else if (a.clip === 'hit' && a.u < 1) a.play('hit', a.u + dt / 0.34, false, dt);
  else a.play('idle', a.clip === 'idle' ? a.u + dt / a.dur('idle') : 0, true, dt);

  a.mesh.scale.setScalar(H);
  a.mesh.position.y = dy;
  a.material.color.copy(look.color);   // the Burning Form's tint and glow (and the white-hot switch)
  a.material.emissive.copy(look.emissive).multiplyScalar(look.emissiveIntensity * 0.35);   // (less than the old rig: keeps the armour readable)
  a.material.emissive.r += e.hitFlash * 0.3; a.material.emissive.g += e.hitFlash * 0.3; a.material.emissive.b += e.hitFlash * 0.3;
}
