// Real animated 3D monsters: turns render/monsterMap.ts + public/models/creatures/monsters_v1.bin into ModelDefs
// that drop into render/Enemies.tsx (one InstancedMesh per kind, GPU skinned: render/skinnedInstances.ts).
// The clip to play comes from the engine state only (nothing here changes gameplay):
//   basic melee (meleeT / strikeT) and WINDUP -> attack clip, its strike frame on the engine's damage moment;
//   hit flash -> hit reaction; DYING -> death + dissolve; moving -> walk / run paced by the ground covered;
//   stunned / frozen / down -> the pose holds.
// Loading does not suspend: until the asset is in, every kind keeps its old model (useMonsterSkins() is null).
import { useEffect, useState } from 'react';
import { Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { BASE } from './models';
import { patchFlashRim } from './util';
import { ENEMY_DEFS } from '../engine/enemyDefs';
import { MELEE_WINDUP, meleeT, strikeT, windK } from '../engine/systems/enemies';
import type { Enemy, EnemyKind } from '../engine/types';
import type { ModelDef, Part } from './enemyModels';
import { makeBow } from './weapons';
import { kingDrawnApart } from './bossModels';
import { MONSTER_SKIN, type MonsterSkin } from './monsterMap';
import { boneAnchor, bonePoint, clipFrame, loadSkinnedAsset, makeSkinned, type ClipName, type Frame, type SkinnedAsset, type SkinnedModel } from './skinnedInstances';

export const MONSTER_URL = `${BASE}models/creatures/monsters_v1.bin`;
const MAX_INST = 400;   // = the pool size of render/Enemies.tsx

let asset: SkinnedAsset | null = null, loading = false;
const listeners = new Set<() => void>();
function load(): void {
  if (asset || loading) return;
  loading = true;
  loadSkinnedAsset(MONSTER_URL).then((a) => { asset = a; listeners.forEach((f) => f()); }).catch((err) => { loading = false; console.warn('monster models failed to load', err); });
}
export function useMonsterSkins(): SkinnedAsset | null {
  const [a, set] = useState<SkinnedAsset | null>(asset);
  useEffect(() => {
    if (asset) { set(asset); return; }
    const f = () => set(asset);
    listeners.add(f); load();
    return () => { listeners.delete(f); };
  }, []);
  return a;
}
load();

// ------------------------------------------------------------------ per-enemy animation state (pool slot = e.id)
const N = 1024;
const C_IDLE = 0, C_MOVE = 1, C_RUN = 2, C_ATTACK = 3, C_HIT = 4, C_DEATH = 5;
const sClip = new Uint8Array(N), sU = new Float32Array(N), sRow = new Int32Array(N), sPrevRow = new Int32Array(N), sPrevW = new Float32Array(N);
const sHit = new Float32Array(N), sX = new Float32Array(N), sZ = new Float32Array(N), sSpeed = new Float32Array(N), sSeen = new Int32Array(N);
const sKind: (EnemyKind | null)[] = new Array(N).fill(null);
let frameNo = 0, frameDt = 0;
/** Call once per rendered frame before the poses (dt = 0 while paused). */
export function monsterClock(dt: number): void { frameNo++; frameDt = dt; }

const _f: Frame = { f0: 0, f1: 0, k: 0 }, _m = new Matrix4(), _p = new Vector3(), _q = new Vector3();
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

function skinDef(kind: EnemyKind, cfg: MonsterSkin, model: SkinnedModel): ModelDef {
  const defScale = ENEMY_DEFS[kind].scale || 1, inv = 1 / defScale, H = cfg.height, lift = cfg.lift ?? 0, wide = cfg.wide ?? 1;
  const [wrapA, wrapB] = cfg.wraps ?? [0, 0];
  const skinned = makeSkinned(model, {
    capacity: MAX_INST, weapon: cfg.weapon,
    colors: (s) => ({ color: cfg.colors[s] ?? s, glow: cfg.glow?.[s] }),
    material: (m) => patchFlashRim(m, 0.4) as MeshStandardMaterial,
  });
  if (wrapA) paintWraps(skinned.geometry.attributes.color.array as Float32Array, model, wrapA, wrapB);
  const parts: Part[] = [{ geo: skinned.geometry, mat: 'skin', material: skinned.material, depth: skinned.depthMaterial }];
  // a bow in the left hand (the archer draws the same model as the goblin, without the club)
  let hand = -1; const anchor = new Vector3();
  if (kind === 'GOBLIN_ARCHER') {
    hand = model.bones.indexOf('LowerArm.L');
    if (hand >= 0) { boneAnchor(model, hand, anchor); const bow = makeBow('#6a4828', 0).body.clone(); bow.scale(0.62, 0.62, 0.62); parts.push({ geo: bow, mat: 'lit' }); }
  }
  const C = model.clips;
  const attack = ((cfg.weapon || cfg.slash) && C.weapon) || C.attack || C.idle!;
  const hitAt = attack.hit ?? 0.5;
  const clips = [C.idle!, C.move ?? C.idle!, C.run ?? C.move ?? C.idle!, attack, C.hit ?? C.idle!, C.death ?? C.hit ?? C.idle!];
  const stride = (c: number) => (clips[c].stride ?? 0) * H;   // world units per cycle at normal size

  return {
    parts, skinned: true,
    headY: (H + lift) * inv,
    shadow: Math.min(2.2, Math.max(0.3, H * Math.min(1.1, Math.sqrt(model.size.w * model.size.d)) * 0.45 * inv)),
    commit: (n) => skinned.commit(n),
    pose(e: Enemy, P) {
      const i = e.id, idx = P.idx;
      // a fresh slot (new monster, or back on screen): no blend, no stale speed
      if (sKind[i] !== kind || frameNo - sSeen[i] > 2 || (e.state === 'SPAWN' && e.stateT < 0.05)) {
        sKind[i] = kind; sClip[i] = C_IDLE; sU[i] = (i * 0.381) % 1; sPrevW[i] = 0; sHit[i] = 0; sX[i] = e.pos.x; sZ[i] = e.pos.z; sSpeed[i] = 0; sRow[i] = clips[0].start;
      }
      sSeen[i] = frameNo;
      const dying = e.state === 'DYING', hold = !dying && (e.freezeT > 0 || e.stunT > 0 || e.downT > 0);
      const dt = hold ? 0 : frameDt;
      // ground speed from the real displacement (so walls / knockback / a standing monster never leave the feet running)
      if (frameDt > 0) {
        const v = Math.min(20, Math.hypot(e.pos.x - sX[i], e.pos.z - sZ[i]) / frameDt);
        sSpeed[i] += ((hold || dying || e.state === 'SPAWN' ? 0 : v) - sSpeed[i]) * Math.min(1, frameDt * 12);
        sX[i] = e.pos.x; sZ[i] = e.pos.z;
      }
      const speed = sSpeed[i], size = e.scale * inv;
      let clip = sClip[i], u = sU[i], restart = false;
      const hitNow = e.hitFlash > 0.5 && e.hitFlash - sHit[i] > 0.3; sHit[i] = e.hitFlash;   // a fresh direct hit (DoT ticks only flash to 0.35)

      const wu = !dying && meleeT[i] > 0 ? 1 - meleeT[i] / MELEE_WINDUP : 0, st = dying ? 0 : strikeT[i];
      let want = -1;   // a clip forced by the engine state, with its own time `wu_`
      let wantU = 0, speedy = speed > 3.5;
      if (dying) { want = C_DEATH; wantU = e.deathT / 0.46; }
      else if (wu > 0) { want = C_ATTACK; wantU = wu * hitAt; }
      else if (e.state === 'WINDUP' && kind !== 'BOMBER') { want = C_ATTACK; wantU = windK(e, 0.6) * hitAt; }
      else if (st > 0) { want = C_ATTACK; wantU = hitAt + (1 - st) * (1 - hitAt); }
      else if (e.state === 'ATTACK' && !speedy) { want = C_ATTACK; wantU = Math.max(clip === C_ATTACK ? u + dt / attack.dur : hitAt, hitAt); }

      let next = clip;
      if (want >= 0) { next = want; restart = clip !== want; u = hold ? u : wantU; }
      else if (clip === C_ATTACK && u < 1 && !speedy) u += dt / attack.dur;          // follow-through after the strike
      else if (hitNow && clip !== C_HIT && !speedy) { next = C_HIT; u = 0; restart = true; }
      else if (clip === C_HIT && u < 1) u += dt / Math.min(0.34, clips[C_HIT].dur);
      else {
        const moving = speed > 0.4;
        next = !moving ? C_IDLE : stride(C_RUN) > 0 && C.run && speed > stride(C_MOVE) * size / clips[C_MOVE].dur * 1.5 ? C_RUN : C_MOVE;
        if (cfg.hop) next = C_RUN;   // slimes: one hop per engine hop cycle
        if (next !== clip) { restart = true; if (clip !== C_MOVE && clip !== C_RUN) u = (i * 0.381) % 1; }
        const c = clips[next];
        if (cfg.hop) { const ph = (e.animT * 5) / (Math.PI * 2); u = ph - Math.floor(ph); }
        else if (next === C_IDLE) u += dt / c.dur;
        else {
          // cycles per second: by the ground covered (feet do not slide) within a readable range; clips without feet by speed
          const s = stride(next) * size;
          u += dt * (s > 0.05 ? Math.min(3, Math.max(0.6, speed / s)) : (0.8 + Math.min(1.2, speed / 6)) / c.dur);
        }
        if (u > 64) u -= 64;
      }
      if (restart) { sPrevRow[i] = sRow[i]; sPrevW[i] = 1; }
      sClip[i] = next; sU[i] = u;
      sPrevW[i] = Math.max(0, sPrevW[i] - frameDt / 0.14);

      const loop = next === C_IDLE || next === C_MOVE || next === C_RUN;
      if (cfg.hop) clipFrame(clips[C_RUN], Math.min(0.999, u * 2), u < 0.5, _f); else clipFrame(clips[next], u, loop, _f);
      if (cfg.hop && u >= 0.5) clipFrame(clips[C_IDLE], e.animT / clips[C_IDLE].dur, true, _f);
      sRow[i] = _f.k < 0.5 ? _f.f0 : _f.f1;
      const phased = kind === 'WRAITH' && e.state === 'WINDUP' ? 0.55 : 0;
      skinned.set(idx, _f.f0, _f.f1, _f.k, sPrevRow[i], sPrevW[i], dying ? clamp01((e.deathT - 0.3) / 0.28) : phased);

      // whole body: size, lift, hover, lean
      let dy = lift / H, pitch = 0, sx = wide, sy = 1;
      if (cfg.bob) dy += (Math.sin(e.animT * 2.4 + i) * cfg.bob) / H;
      if (lift > 0 && cfg.bob && !dying) pitch = Math.min(0.22, speed * 0.03);
      if (dying && cfg.bob) dy *= Math.max(0, 1 - (e.deathT / 0.5) ** 2);   // flyers drop as they die
      if (cfg.hop && !dying && !hold) { const h = Math.max(0, Math.sin(e.animT * 5)); dy += h * 0.28 / H; sy = 1 + h * 0.08; sx *= 1 - h * 0.05; }
      if (kind === 'BOMBER' && e.state === 'WINDUP') { const k = windK(e, 1); sx *= 1 + 0.22 * k + Math.sin(e.stateT * 40) * 0.04; sy = 1 + 0.18 * k; }
      P.sc *= inv * H;
      if (kind === 'SPLITTER' && kingDrawnApart(e)) P.sc = 0;   // the Slime King has his own model (render/RealBosses.tsx)
      P.downLift = 0.36 / H;
      P.body(dy, pitch, 0, sx, sy);
      P.own(0);
      if (hand >= 0) {
        bonePoint(model, sRow[i], hand, anchor, _p);
        _m.makeTranslation(_p.x, _p.y, _p.z + 0.06).scale(_q.setScalar(1 / H));   // the bow is built in world units
        P.partM(1, _m);
      }
    },
  };
}

/** Mummy linen: two alternating tones in slightly tilted bands over everything but the eyes. */
function paintWraps(col: Float32Array, model: SkinnedModel, a: number, b: number): void {
  const p = model.position.array as Float32Array, n = model.position.count, m = new MeshStandardMaterial();
  let lo = 1e9, hi = -1e9;
  for (let i = 0; i < n; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); }
  for (let i = 0; i < n; i++) {
    const sw = model.palette[model.colorIndex[i]];
    if (sw === 0x8f92a0 || sw === 0x1e1f22 || sw === 0xa58c72) continue;
    const t = ((p[i * 3 + 1] - lo) / (hi - lo)) * 15 + p[i * 3] * 1.6;
    m.color.setHex((Math.floor(t) & 1) ? a : b);
    col[i * 3] = m.color.r; col[i * 3 + 1] = m.color.g; col[i * 3 + 2] = m.color.b;
  }
  m.dispose();
}

let built: { asset: SkinnedAsset; base: Partial<Record<EnemyKind, ModelDef>>; defs: Partial<Record<EnemyKind, ModelDef>> } | null = null;
/** `base` (kit / procedural defs) with every kind of MONSTER_SKIN replaced by its real model. */
export function getMonsterModels(base: Partial<Record<EnemyKind, ModelDef>>, a: SkinnedAsset | null): Partial<Record<EnemyKind, ModelDef>> {
  if (!a) return base;
  if (!built || built.asset !== a || built.base !== base) {
    const defs: Partial<Record<EnemyKind, ModelDef>> = { ...base };
    for (const k of Object.keys(MONSTER_SKIN) as EnemyKind[]) {
      const cfg = MONSTER_SKIN[k]!, model = a.models[cfg.model];
      if (model) defs[k] = skinDef(k, cfg, model);
    }
    built = { asset: a, base, defs };
  }
  return built.defs;
}
/** headY of a kind as currently drawn (status tags), undefined before the models are built. */
export const monsterHeadY = (k: EnemyKind): number | undefined => built?.defs[k]?.headY;
