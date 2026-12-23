// The Meadow's Slime King: a spiked, crowned, fanged slime (a real animated model, render/bossModels.ts) in place of the big splitter.
// Looks only: the clip comes from the engine state of his splitter (melee, belly flop, acid casts, hit, death).
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group } from 'three';
import { world } from '../engine/world';
import type { Enemy } from '../engine/types';
import { ENEMY_DEFS } from '../engine/enemyDefs';
import { MELEE_WINDUP, meleeT, strikeT, windK } from '../engine/systems/enemies';
import { GameStatus } from '../types';
import { useGameStore } from '../store';
import { useBossActor } from './bossActor';
import { isKingSlime } from './bossModels';
import { MONSTER_SKIN } from './monsterMap';
import { angleLerp, clamp, damp } from './util';

const SIZE = (MONSTER_SKIN.SPLITTER?.height ?? 2.25) * 1.12 / (ENEMY_DEFS.SPLITTER.scale || 1);

export function SlimeKing() {
  const actor = useBossActor('slimeking');
  const root = useRef<Group>(null!);
  const S = useRef({ id: -1, u: 0, hit: 0, yaw: 0, squash: 0, x: 0, z: 0, speed: 0 });
  useFrame((_, dt0) => {
    const g = root.current; if (!actor || !g) return;
    const st = useGameStore.getState().status, s = S.current;
    let e: Enemy | null = null;
    const list = world.enemies;
    for (let i = 0; i < list.length; i++) { const x = list[i]; if (x.active && isKingSlime(x)) { e = x; break; } }
    g.visible = !!e && e.hideT <= 0 && st !== GameStatus.MENU && st !== GameStatus.HERO_SELECT;
    if (!e) { s.id = -1; return; }
    const dt = st === GameStatus.PAUSED ? 0 : Math.min(dt0, 0.05);
    if (s.id !== e.id) { s.id = e.id; s.u = 0; s.hit = 0; s.yaw = e.facing; s.squash = 0; s.x = e.pos.x; s.z = e.pos.z; s.speed = 0; }
    if (dt > 0) { s.speed = damp(s.speed, Math.min(12, Math.hypot(e.pos.x - s.x, e.pos.z - s.z) / dt), 12, dt); s.x = e.pos.x; s.z = e.pos.z; }

    const dying = e.state === 'DYING', hold = !dying && (e.freezeT > 0 || e.stunT > 0 || e.downT > 0);
    const hitAt = actor.hit('attack');
    const wu = meleeT[e.id] > 0 ? 1 - meleeT[e.id] / MELEE_WINDUP : 0, strike = strikeT[e.id];
    const hitNow = e.hitFlash > 0.5 && e.hitFlash - s.hit > 0.3; s.hit = e.hitFlash;
    let dy = 0, sy = 1, squashT = 0;
    if (dying) actor.play('death', e.deathT / 0.46, false, dt, clamp((e.deathT - 0.3) / 0.28, 0, 1));
    else if (hold) actor.play(actor.clip, actor.u, false, 0);
    else if (wu > 0) actor.play('attack', wu * hitAt, false, dt);
    else if (e.state === 'WINDUP') { const k = windK(e, 0.6); squashT = 0.3 * k; actor.play('attack', k * hitAt, false, dt); }
    else if (strike > 0) actor.play('attack', hitAt + (1 - strike) * (1 - hitAt), false, dt);
    else if (e.state === 'ATTACK') { if (e.spKind) squashT = 0.12; actor.play('attack', actor.clip === 'attack' ? Math.min(1, actor.u + dt / actor.dur('attack')) : hitAt, false, dt); }
    else if (hitNow && actor.clip !== 'hit') actor.play('hit', 0, false, dt);
    else if (actor.clip === 'hit' && actor.u < 1) actor.play('hit', actor.u + dt / 0.34, false, dt);
    else if (s.speed > 0.4) {   // one hop per engine hop cycle
      const ph = (e.animT * 5) / (Math.PI * 2), u = ph - Math.floor(ph), h = Math.max(0, Math.sin(e.animT * 5));
      if (u < 0.5) actor.play('run', Math.min(0.999, u * 2), false, dt); else actor.play('idle', e.animT / actor.dur('idle'), true, dt);
      dy = h * 0.34; sy = 1 + h * 0.08;
    } else actor.play('idle', actor.clip === 'idle' ? actor.u + dt / actor.dur('idle') : 0, true, dt);

    s.squash = damp(s.squash, squashT, 14, dt);
    s.yaw = angleLerp(s.yaw, e.facing, 1 - Math.exp(-14 * dt));
    const size = SIZE * e.scale;
    g.position.set(e.pos.x, e.pos.y + dy, e.pos.z); g.rotation.y = s.yaw;
    g.scale.set(size * (1 + s.squash * 0.5), size * sy * (1 - s.squash), size * (1 + s.squash * 0.5));
    actor.material.emissive.setScalar(e.hitFlash * 0.35);
  });
  return <group ref={root} visible={false}>{actor && <primitive object={actor.mesh} />}</group>;
}
