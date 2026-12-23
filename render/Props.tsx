// Obstacle renderer: trees (Kenney GLB), pines, rocks, houses, fences, ruins. Rebuilt per run (obstaclesVersion).
import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, InstancedMesh, MeshBasicMaterial, Color, Group, OctahedronGeometry } from 'three';
import { world } from '../engine/world';
import type { Obstacle } from '../engine/types';
import { Inst } from './Inst';
import { GB, glowMat, litMat, mulberry32, setInst, TAU } from './util';
import { KB, kkBrazier, splitFlame, useKK, type KK } from './kkProps';
import { makeRockGeo, useNature } from './models';
import { useObstaclesVersion } from './hooks';
import { QualityCfg } from './quality';
import { QtBatch } from './qtNature';
import type { Place } from './natureKit';
import { roomTrail } from './groundPath';
import { useHorseStatueGeo } from './qtVillage';
import { useKitColumnGeo } from './HallsMarble';
import { N2, QT_R, QT_PREFIX, QT_H, QT_COMMON, QT_PINE, QT_TWISTED, QT_DEAD, QT_ROCKS, QT_PATH, QT_FLOWERS, QT_GRASS, QT_CLOVER, QT_PEBBLES, qtPick } from '../engine/qtData';
import { shape, shapeLimit } from '../engine/roomShape';
import { onBridge as onBridgeQt, inLiquid as inLiquidQt, feat as featQt } from '../engine/roomFeatures';

export function makeHouse() {
  const body = new GB([0.82, 1.06]);
  const glow = new GB([1, 1]);
  const stone = '#9b9488', plaster = '#efe0bd', wood = '#6e4b2b', roof = '#b9492f', roof2 = '#9c3a26';
  body.box(6.6, 1.1, 5.6, [0, 0.55, 0], stone);
  body.box(6.0, 2.7, 5.0, [0, 2.45, 0], plaster, [0, 0, 0], [0.9, 1.0]);
  // timber frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.box(0.34, 2.8, 0.34, [sx * 3.0, 2.45, sz * 2.5], wood);
  for (const sz of [-1, 1]) { body.box(6.2, 0.26, 0.3, [0, 3.7, sz * 2.52], wood); body.box(6.2, 0.22, 0.3, [0, 2.2, sz * 2.52], wood); }
  for (const sx of [-1, 1]) body.box(0.3, 0.26, 5.2, [sx * 3.02, 3.7, 0], wood);
  body.box(0.2, 1.5, 0.25, [-1.6, 3.0, 2.54], wood, [0, 0, 0.6]); body.box(0.2, 1.5, 0.25, [1.6, 3.0, 2.54], wood, [0, 0, -0.6]);
  // roof
  body.prism(7.4, 3.0, 6.2, [0, 3.8, 0], roof, [0, 0, 0], [0.8, 1.05]);
  body.box(0.35, 0.3, 6.4, [0, 6.8, 0], roof2);
  // gable trim
  body.box(0.18, 0.18, 6.4, [-3.7, 3.85, 0], wood, [0, 0, -0.78]); body.box(0.18, 0.18, 6.4, [3.7, 3.85, 0], wood, [0, 0, 0.78]);
  // chimney
  body.box(1.0, 3.0, 1.0, [2.0, 6.0, -1.0], '#8a7f74'); body.box(1.25, 0.25, 1.25, [2.0, 7.55, -1.0], '#6f665d');
  // door + steps
  body.box(1.35, 2.1, 0.22, [0, 1.65, 2.55], '#5a3a1e'); body.cyl(0.675, 0.675, 0.22, 10, [0, 2.7, 2.55], '#5a3a1e', [Math.PI / 2, 0, 0]);
  body.box(0.12, 0.12, 0.12, [0.45, 1.6, 2.7], '#e6b53a');
  body.box(2.2, 0.28, 1.0, [0, 0.14, 3.1], '#a29a8e'); body.box(1.9, 0.28, 0.7, [0, 0.42, 2.95], '#b3ab9f');
  // windows (front x2, sides)
  const win = (x: number, y: number, z: number, ry: number) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    glow.box(0.95, 0.95, 0.12, [x, y, z], '#ffd88a', [0, ry, 0]);
    body.box(1.2, 0.14, 0.2, [x, y + 0.55, z], wood, [0, ry, 0]); body.box(1.2, 0.14, 0.2, [x, y - 0.55, z], wood, [0, ry, 0]);
    body.box(0.14, 0.95, 0.2, [x - c * 0.55, y, z + s * 0.55 * 0], wood, [0, ry, 0]); body.box(0.14, 0.95, 0.2, [x + c * 0.55, y, z - s * 0.55 * 0], wood, [0, ry, 0]);
    body.box(0.06, 0.95, 0.16, [x, y, z + 0.02], wood, [0, ry, 0]);
    body.box(1.3, 0.3, 0.45, [x + s * 0.2, y - 0.85, z + c * 0.2], '#7a5230', [0, ry, 0]);
    body.sph(0.15, [x - 0.35 * c, y - 0.62, z + 0.3 * c], '#ff7aa8', 1, 5); body.sph(0.15, [x + 0.05, y - 0.62, z + 0.3], '#ffe14a', 1, 5); body.sph(0.15, [x + 0.4, y - 0.62, z + 0.3], '#ffffff', 1, 5);
  };
  win(-1.9, 2.5, 2.56, 0); win(1.9, 2.5, 2.56, 0);
  glow.box(0.12, 0.9, 0.9, [3.04, 2.5, 0.4], '#ffd88a'); glow.box(0.12, 0.9, 0.9, [-3.04, 2.5, -0.4], '#ffd88a');
  glow.cyl(0.55, 0.55, 0.12, 8, [0, 5.3, 3.0], '#ffd88a', [Math.PI / 2, 0, 0]);   // attic round window
  body.torus(0.6, 0.07, [0, 5.3, 3.03], wood, [0, 0, 0], 1, 10);
  // lantern by door
  body.box(0.08, 0.5, 0.08, [-1.1, 2.7, 2.75], '#333'); glow.sph(0.16, [-1.1, 2.45, 2.75], '#ffcf6a', 1, 6);
  return { body: body.build(), glow: glow.build() };
}

function makeFence() {
  const g = new GB([0.8, 1.05]);
  const w = '#a97c4c', d = '#86603a';
  g.box(0.2, 1.15, 0.2, [0, 0.55, 0], d); g.box(0.26, 0.1, 0.26, [0, 1.15, 0], w);
  g.box(1.5, 0.13, 0.08, [0.75, 0.42, 0], w); g.box(1.5, 0.13, 0.08, [0.75, 0.82, 0], w);
  return g.build();
}

function makeRuin() {
  const g = new GB([0.7, 1.12]);
  const st = '#b9b3a4', st2 = '#968f80', moss = '#5aa03a';
  g.box(1.8, 0.4, 1.8, [0, 0.2, 0], st2); g.box(1.45, 0.25, 1.45, [0, 0.52, 0], st);
  g.cyl(0.58, 0.64, 3.0, 8, [0, 2.1, 0], st); g.cyl(0.7, 0.7, 0.18, 8, [0, 1.2, 0], st2); g.cyl(0.7, 0.7, 0.18, 8, [0, 2.7, 0], st2);
  g.ico(0.62, [0.05, 3.7, 0], st2, [1, 0.55, 1], 0, [0.2, 0.3, 0.3]);
  g.sph(0.5, [0.2, 0.4, 0.4], moss, [1.4, 0.45, 1.2], 6); g.sph(0.35, [-0.35, 2.0, 0.45], moss, [1, 0.6, 0.7], 5); g.sph(0.28, [0.4, 3.3, -0.3], moss, [1, 0.55, 1], 5);
  // fallen drum + chunks
  g.cyl(0.55, 0.55, 0.9, 8, [1.7, 0.5, 0.6], st, [0, 0, Math.PI / 2 - 0.2]); g.box(0.7, 0.4, 0.55, [-1.3, 0.2, -0.8], st2, [0, 0.5, 0.1]); g.box(0.4, 0.3, 0.4, [0.9, 0.15, -1.3], st, [0.2, 0.9, 0]);
  return g.build();
}

function makeBush() {
  const g = new GB([0.7, 1.15]);
  g.ico(0.7, [0, 0.45, 0], '#3f9a38', [1.2, 0.8, 1.1], 1);
  g.ico(0.5, [0.55, 0.35, 0.2], '#4eaa42', [1, 0.8, 1], 0);
  g.ico(0.45, [-0.5, 0.35, -0.2], '#2f8a34', [1, 0.8, 1], 0);
  for (let i = 0; i < 4; i++) { const a = i * 1.7; g.sph(0.07, [Math.cos(a) * 0.7, 0.62 + (i % 2) * 0.1, Math.sin(a) * 0.6], i % 2 ? '#ff7a9a' : '#ffe14a', 1, 4); }
  return g.build();
}


function makeStump() {
  const g = new GB([0.7, 1.1]);
  g.cyl(0.75, 0.95, 0.8, 9, [0, 0.4, 0], '#7a5430');
  g.cyl(0.7, 0.7, 0.06, 9, [0, 0.82, 0], '#d8b27a');
  g.torus(0.45, 0.025, [0, 0.86, 0], '#b08850', [Math.PI / 2, 0, 0], 1, 10); g.torus(0.22, 0.025, [0, 0.86, 0], '#b08850', [Math.PI / 2, 0, 0], 1, 8);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4; g.cone(0.22, 0.9, 4, [Math.cos(a) * 0.9, 0.18, Math.sin(a) * 0.9], '#6a4828', [0, 0, Math.cos(a) * 1.3], [1, 1, 1]); }
  g.sph(0.4, [0.3, 0.75, -0.45], '#5aa03a', [1.2, 0.35, 1], 5);
  g.sph(0.12, [-0.5, 0.15, 0.7], '#d8433a', [1, 0.7, 1], 5); g.cyl(0.04, 0.05, 0.14, 4, [-0.5, 0.07, 0.7], '#f0e6d0');
  return g.build();
}
function makeWell() {
  const g = new GB([0.75, 1.1]);
  const st = '#a29a8c', wood = '#7a5230';
  g.cyl(1.35, 1.45, 1.2, 10, [0, 0.6, 0], st); g.cyl(1.55, 1.55, 0.2, 10, [0, 1.25, 0], '#b8b0a0');
  g.cyl(1.1, 1.1, 0.05, 10, [0, 1.2, 0], '#1a3a4a');
  for (const s of [-1, 1]) g.box(0.2, 3.0, 0.2, [s * 1.3, 2.5, 0], wood);
  g.box(0.14, 0.14, 2.8, [0, 3.0, 0], wood, [0, 0, 0]); g.cyl(0.14, 0.14, 2.6, 6, [0, 3.0, 0], '#6a4828', [0, 0, Math.PI / 2]);
  g.prism(3.6, 1.4, 3.4, [0, 3.9, 0], '#b9492f', [0, Math.PI / 2, 0]);
  g.cyl(0.015, 0.015, 1.4, 4, [0.2, 2.3, 0], '#ccc'); g.cyl(0.22, 0.17, 0.3, 7, [0.2, 1.5, 0], '#6a4828');
  return g.build();
}
/** Run-room STATUE obstacles: the village pack's horse statue on its pedestal (the only statue in the game, owner 2026-10-24). */
function HorseStatues({ list, mat }: { list: Obstacle[]; mat: import('three').Material }) {
  const geo = useHorseStatueGeo();
  if (!geo) return null;
  return <Inst geo={geo} mat={mat} count={list.length} fill={(m: InstancedMesh) => list.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, o.scale * 1.25))} cast receive />;
}
function makeStatue() {
  const g = new GB([0.72, 1.1]);
  const st = '#b4b0a6', st2 = '#8c887e', moss = '#5aa03a';
  g.box(2.4, 0.5, 2.4, [0, 0.25, 0], st2); g.box(1.9, 0.5, 1.9, [0, 0.75, 0], st); g.box(1.5, 0.3, 1.5, [0, 1.15, 0], st2);
  g.box(0.5, 1.5, 0.35, [-0.22, 2.1, 0], st); g.box(0.5, 1.5, 0.35, [0.22, 2.1, 0], st);
  g.box(1.1, 1.5, 0.6, [0, 3.45, 0], st); g.box(1.5, 0.35, 0.6, [0, 4.1, 0], st2);
  g.sph(0.42, [0, 4.55, 0], st, 1, 7);
  g.box(0.3, 1.3, 0.3, [-0.85, 3.3, 0.1], st, [0, 0, 0.15]); g.box(0.3, 1.5, 0.3, [0.85, 4.0, 0.15], st, [0, 0, -0.5]);
  g.box(0.14, 2.2, 0.14, [1.5, 5.0, 0.2], '#c8ccd2', [0, 0, -0.5]); g.box(0.6, 0.12, 0.14, [1.1, 4.1, 0.2], st2, [0, 0, -0.5]);
  g.box(0.25, 1.5, 1.2, [-1.1, 3.6, -0.5], st2, [0.2, 0, 0.15]);   // cape
  g.sph(0.5, [0.5, 0.55, 0.9], moss, [1.4, 0.4, 1], 5); g.sph(0.4, [-0.3, 3.9, 0.3], moss, [1, 0.5, 0.8], 5); g.sph(0.35, [-0.2, 1.4, 0.7], moss, [1.3, 0.5, 1], 5);
  return g.build();
}
function makeTent() {
  const g = new GB([0.8, 1.08]);
  const glow = new GB([1, 1]);
  g.prism(4.6, 3.0, 5.2, [0, 0, 0], '#c84a3a'); g.prism(4.62, 3.02, 1.3, [0, 0, -1.3], '#efe2c4'); g.prism(4.62, 3.02, 1.3, [0, 0, 1.3], '#efe2c4');
  g.prism(1.5, 1.9, 0.1, [0, 0, 2.62], '#2a1a14');
  g.cyl(0.06, 0.06, 3.5, 5, [0, 1.6, 2.7], '#5a3a1e'); g.cyl(0.05, 0.05, 3.3, 5, [0, 1.5, -2.7], '#5a3a1e');
  for (const s of [-1, 1]) { g.cyl(0.03, 0.03, 1.2, 4, [s * 2.7, 0.5, 2.0], '#5a3a1e', [0, 0, s * 0.5]); g.cyl(0.03, 0.03, 1.2, 4, [s * 2.7, 0.5, -2.0], '#5a3a1e', [0, 0, s * 0.5]); }
  g.box(0.9, 0.5, 0.9, [-3.2, 0.25, 1.2], '#a8733a'); g.sph(0.45, [-2.8, 0.35, 2.4], '#cdb78a', [1, 0.8, 1], 6);
  return { body: g.build(), glow: glow.build() };
}
function makeLog() {
  const g = new GB([0.75, 1.1]);
  g.cyl(0.6, 0.65, 4.0, 8, [0, 0.6, 0], '#7a5430', [0, 0, Math.PI / 2]);
  g.cyl(0.52, 0.52, 0.06, 8, [2.02, 0.6, 0], '#d8b27a', [0, 0, Math.PI / 2]);
  g.sph(0.7, [-0.5, 1.15, 0], '#5aa03a', [2.0, 0.3, 0.9], 6);
  for (let i = 0; i < 3; i++) { g.cyl(0.04, 0.05, 0.2, 4, [0.6 + i * 0.3, 1.3, 0.3 * (i - 1)], '#f0e6d0'); g.sph(0.14, [0.6 + i * 0.3, 1.43, 0.3 * (i - 1)], i % 2 ? '#d8433a' : '#e8a050', [1, 0.6, 1], 5); }
  return g.build();
}
function makeSpire() {
  const body = new GB([0.7, 1.1]);
  const glow = new GB([0.7, 1.25]);
  body.ico(1.8, [0, 0.2, 0], '#6f7480', [1.3, 0.55, 1.2], 0);
  body.sph(0.8, [0.9, 0.5, 0.8], '#5aa03a', [1.2, 0.35, 1], 5);
  const spires: [number, number, number, number, number, number][] = [[0, 0, 1.0, 5.5, 0.1, 0], [0.9, 0.4, 0.65, 3.3, 0.35, -0.3], [-0.9, -0.3, 0.7, 3.8, -0.3, 0.2], [0.2, -1.0, 0.5, 2.5, 0.2, 0.45], [-0.5, 1.0, 0.45, 2.2, -0.4, -0.3]];
  spires.forEach(([x, z, r, h, rz, rx], i) => {
    glow.add(new (OctahedronGeometry as any)(1, 0), [x, h * 0.5 + 0.2, z], [rx, i, rz], [r, h * 0.5, r], i % 2 ? '#c88bff' : '#6fe8ff', [0.7, 1.2]);
  });
  return { body: body.build(), glow: glow.build() };
}
function makeWindmillBody() {
  const g = new GB([0.75, 1.08]);
  g.cyl(2.6, 3.2, 4.0, 10, [0, 2.0, 0], '#a69e90');
  g.cyl(2.3, 2.6, 4.5, 10, [0, 6.2, 0], '#efe0bd');
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.box(0.3, 4.4, 0.3, [Math.cos(a) * 2.45, 6.2, Math.sin(a) * 2.45], '#6e4b2b'); }
  g.cone(3.1, 2.6, 10, [0, 9.8, 0], '#b9492f'); g.sph(0.35, [0, 11.2, 0], '#6e4b2b', 1, 5);
  g.box(1.3, 2.2, 0.3, [0, 1.3, 3.1], '#5a3a1e'); g.box(1.0, 1.0, 0.2, [0, 7.0, 2.4], '#6e4b2b'); g.box(0.1, 0.9, 0.1, [0, 7.0, 2.5], '#ffd88a');
  g.cyl(0.4, 0.4, 1.2, 6, [0, 8.2, 2.7], '#4a3a2a', [Math.PI / 2, 0, 0]);
  return g.build();
}
function makeBlades() {
  const g = new GB([0.85, 1.05]);
  g.cyl(0.35, 0.35, 0.8, 7, [0, 0, 0], '#4a3a2a', [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    const ca = Math.cos(a), sa = Math.sin(a);
    g.box(0.22, 8.4, 0.22, [-sa * 4.2, ca * 4.2, 0.1], '#6e4b2b', [0, 0, a]);
    for (let k = 0; k < 4; k++) { const d = 2.2 + k * 1.6; g.box(1.3, 0.12, 0.08, [-sa * d + ca * 0.75, ca * d + sa * 0.75, 0.2], '#efe8d4', [0, 0, a]); g.box(1.3, 0.05, 0.1, [-sa * d + ca * 0.75, ca * d + sa * 0.75, 0.22], '#b89a6a', [0, 0, a + 0.0]); }
  }
  return g.build();
}

// ------------------------------------------------------------ biome scenery (run rooms) ---
function makeCactus() {
  const g = new GB([0.72, 1.12]);
  const c = '#4f8f3a', c2 = '#3f7a2e';
  g.cyl(0.36, 0.42, 3.2, 8, [0, 1.6, 0], c); g.sph(0.36, [0, 3.2, 0], c, [1, 0.8, 1], 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.box(0.05, 3.0, 0.05, [Math.cos(a) * 0.4, 1.6, Math.sin(a) * 0.4], c2); }
  // two arms
  g.cyl(0.2, 0.22, 0.8, 7, [0.55, 1.5, 0], c, [0, 0, Math.PI / 2]); g.cyl(0.2, 0.22, 1.2, 7, [0.9, 2.05, 0], c); g.sph(0.2, [0.9, 2.65, 0], c, [1, 0.8, 1], 6);
  g.cyl(0.18, 0.2, 0.6, 7, [-0.48, 2.0, 0], c, [0, 0, Math.PI / 2]); g.cyl(0.18, 0.2, 0.9, 7, [-0.75, 2.4, 0], c); g.sph(0.18, [-0.75, 2.85, 0], c, [1, 0.8, 1], 6);
  g.sph(0.14, [0, 3.45, 0], '#f07ab0', 1, 6); g.sph(0.08, [0.9, 2.8, 0], '#ffd24a', 1, 5);
  g.cyl(0.6, 0.7, 0.12, 8, [0, 0.04, 0], '#c8a060');
  return g.build();
}
function makeSandstone() {
  // eroded hoodoo: stacked, wind-cut sandstone blocks with darker strata
  const g = new GB([0.72, 1.1]);
  const a = '#d8a868', b = '#c08a50', c = '#a87440';
  g.box(2.2, 0.9, 2.0, [0, 0.45, 0], b, [0, 0.2, 0]); g.box(1.8, 1.0, 1.7, [0.1, 1.35, 0], a, [0, -0.1, 0]);
  g.box(1.3, 0.25, 1.2, [0.1, 1.95, 0], c); g.box(1.5, 1.1, 1.4, [-0.05, 2.6, 0.05], a, [0, 0.35, 0]);
  g.box(1.1, 0.22, 1.0, [0, 3.25, 0], c); g.box(1.7, 0.7, 1.5, [0.1, 3.7, -0.05], b, [0, -0.25, 0.05]);
  g.ico(0.5, [1.2, 0.25, 0.8], b, [1, 0.6, 1], 0); g.ico(0.35, [-1.1, 0.2, -0.6], a, [1, 0.6, 1], 0);
  return g.build();
}
function makeBones() {
  const g = new GB([0.8, 1.1]);
  const bone = '#efe6d0', bone2 = '#d8ccb0';
  g.cyl(0.07, 0.06, 2.2, 5, [0, 0.12, 0], bone, [0, 0, Math.PI / 2]);   // spine
  for (let i = 0; i < 6; i++) { const x = -0.8 + i * 0.32; for (const s of [-1, 1]) g.torus(0.42 - Math.abs(i - 2.5) * 0.04, 0.035, [x, 0.36, s * 0.05], bone, [0, Math.PI / 2, s * 0.35], [1, 1, 1], 8, Math.PI * 0.9); }
  g.sph(0.32, [1.35, 0.28, 0], bone, [1.3, 0.85, 1], 8); g.box(0.36, 0.14, 0.3, [1.7, 0.16, 0], bone2);   // skull + snout
  for (const s of [-1, 1]) { g.sph(0.08, [1.45, 0.38, s * 0.18], '#3a2a1a', 1, 5); g.cone(0.08, 0.7, 5, [1.2, 0.55, s * 0.3], bone, [0, 0, -0.9 + s * 0.0], [1, 1, 1]); }
  g.cyl(0.05, 0.05, 1.0, 4, [-0.4, 0.06, 0.8], bone2, [0, 0.6, Math.PI / 2]);
  return g.build();
}
function makeLowWall() {
  // a 3.2 long broken stone wall segment (built along local x): ashlar blocks, coping, a broken notch
  const g = new GB([0.74, 1.08]);
  const m = '#9a9488', m2 = '#857f73', m3 = '#736d62', moss = '#5a7a40';
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    const off = row % 2 ? 0.4 : 0, x = -1.2 + i * 0.8 + off;
    if (x > 1.4 || (row === 2 && i === 2)) continue;
    g.box(0.78, 0.48, 0.8, [x, 0.25 + row * 0.5, 0], [m, m2, m3][(row + i) % 3]);
  }
  g.box(3.3, 0.18, 0.95, [0, 1.6, 0], m, [0, 0, 0.0]);
  g.box(0.8, 0.5, 0.8, [1.0, 1.95, 0], m2, [0, 0.1, 0.06]);
  g.sph(0.4, [-0.8, 1.7, 0.3], moss, [1.4, 0.3, 0.9], 5); g.sph(0.3, [0.6, 0.15, 0.45], moss, [1.6, 0.4, 0.8], 5);
  g.ico(0.3, [1.7, 0.15, 0.6], m3, [1, 0.6, 1], 0); g.ico(0.22, [-1.6, 0.12, -0.6], m2, [1, 0.6, 1], 0);
  return g.build();
}
function makeCastleWall(v: number) {
  // ruined castle curtain wall segment (built along local x, +z faces the room): ashlar courses, merlons, and per variant
  // a torch sconce + hanging banner (0), a tall arched window open to the dark (1) or a collapsed breach with rubble (2)
  const body = new GB([0.7, 1.08]), glow = new GB([1, 1]);
  const S = ['#8d877c', '#7d776c', '#9a9488', '#6f695f'], moss = '#4f6a3a', L = 3.7, T = 1.3, H = v === 2 ? 2.6 : 4.8;
  const rnd = mulberry32(91 + v * 7);
  const course = (x0: number, x1: number, y0: number, y1: number) => {
    for (let y = y0, row = 0; y < y1 - 0.05; y += 0.6, row++) {
      const h = Math.min(0.6, y1 - y);
      for (let x = x0 - (row % 2 ? 0.45 : 0); x < x1 - 0.05; x += 0.9) {
        const a = Math.max(x, x0), b = Math.min(x + 0.9, x1);
        if (b - a < 0.1) continue;
        body.box(b - a - 0.05, h - 0.05, T + (rnd() - 0.5) * 0.08, [(a + b) / 2, y + h / 2, (rnd() - 0.5) * 0.05], S[Math.floor(rnd() * 4)]);
      }
    }
  };
  body.box(L + 0.2, 0.5, T + 0.4, [0, 0.25, 0], S[3]);   // plinth
  if (v === 1) {
    course(-L / 2, -0.75, 0.5, H); course(0.75, L / 2, 0.5, H);
    course(-0.75, 0.75, 0.5, 1.4); course(-0.75, 0.75, 3.6, H);
    body.torus(0.75, 0.16, [0, 3.0, T / 2 + 0.02], S[2], [0, 0, 0], 1, 12, Math.PI);   // arch rim
    body.box(0.2, 1.7, 0.2, [-0.75, 2.2, T / 2 + 0.02], S[2]); body.box(0.2, 1.7, 0.2, [0.75, 2.2, T / 2 + 0.02], S[2]);
    body.box(1.5, 0.2, T + 0.3, [0, 1.45, 0.1], S[0]);   // sill
    body.box(0.08, 2.0, 0.08, [0, 2.4, 0], '#2a2a2e'); body.box(1.5, 0.08, 0.08, [0, 2.6, 0], '#2a2a2e');   // iron bars
  } else course(-L / 2, L / 2, 0.5, H);
  if (v !== 2) {
    body.box(L + 0.1, 0.25, T + 0.25, [0, H + 0.1, 0], S[2]);   // wall walk
    for (let i = 0; i < 4; i++) if (!(v === 0 && i === 2)) body.box(0.62, 0.7, T * 0.55, [-L / 2 + 0.45 + i * 0.95, H + 0.55, -0.15], S[i % 3]);   // merlons (one fallen)
  } else {
    // jagged broken top and the fallen blocks spilling into the room
    for (let i = 0; i < 5; i++) body.box(0.7, 0.4 + rnd() * 0.9, T * 0.8, [-L / 2 + 0.4 + i * 0.72, H + 0.25, (rnd() - 0.5) * 0.3], S[i % 4], [0, 0, (rnd() - 0.5) * 0.4]);
    for (let i = 0; i < 6; i++) body.box(0.5 + rnd() * 0.4, 0.4 + rnd() * 0.25, 0.5 + rnd() * 0.4, [(rnd() - 0.5) * 3, 0.2, T / 2 + 0.4 + rnd() * 1.1], S[i % 4], [rnd() * 0.5, rnd() * 3, rnd() * 0.5]);
  }
  if (v === 0) {
    // torch sconce + maroon banner on the inner face
    body.box(0.14, 0.5, 0.14, [-1.1, 2.6, T / 2 + 0.15], '#2a2a2e', [0.5, 0, 0]); body.cyl(0.16, 0.1, 0.25, 6, [-1.1, 2.95, T / 2 + 0.32], '#3a2a1a');
    glow.cone(0.16, 0.5, 5, [-1.1, 3.3, T / 2 + 0.32], '#ff9a2a'); glow.cone(0.09, 0.35, 4, [-1.08, 3.25, T / 2 + 0.34], '#ffe08a');
    body.box(1.0, 0.1, 0.14, [0.7, 4.25, T / 2 + 0.08], '#2a2a2e');
    body.box(0.85, 2.3, 0.06, [0.7, 3.05, T / 2 + 0.1], '#6a1820'); body.box(0.85, 0.12, 0.07, [0.7, 4.1, T / 2 + 0.11], '#d9b04a');
    body.prism(0.85, 0.45, 0.06, [0.7, 1.68, T / 2 + 0.1], '#6a1820', [Math.PI, 0, 0]);
    body.sph(0.17, [0.7, 3.2, T / 2 + 0.14], '#d9b04a', [1, 1, 0.3], 6);
  }
  body.sph(0.4, [(rnd() - 0.5) * 2.4, 0.55, T / 2 + 0.05], moss, [1.6, 0.4, 0.5], 5);
  body.sph(0.3, [(rnd() - 0.5) * 2.4, H - 0.2, T / 2], moss, [1.4, 0.4, 0.6], 5);
  return { body: body.build(), glow: glow.build() };
}
function makeBrazier() {
  const body = new GB([0.7, 1.1]), glow = new GB([1, 1]);
  const br = '#9a6a2a', br2 = '#6a4418';
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; body.cyl(0.05, 0.06, 1.5, 5, [Math.cos(a) * 0.32, 0.72, Math.sin(a) * 0.32], br2, [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25]); }
  body.cyl(0.62, 0.32, 0.45, 12, [0, 1.55, 0], br); body.torus(0.62, 0.05, [0, 1.77, 0], br2, [Math.PI / 2, 0, 0], 1, 14);
  body.cyl(0.55, 0.55, 0.06, 10, [0, 1.72, 0], '#2a1a10');
  glow.cone(0.42, 0.9, 6, [0, 2.15, 0], '#ff9a2a'); glow.cone(0.24, 0.7, 5, [0.12, 2.1, 0.05], '#ffe08a'); glow.cone(0.2, 0.5, 5, [-0.15, 2.0, -0.08], '#ffc040');
  return { body: body.build(), glow: glow.build() };
}
function makeArcherTower() {
  const g = new GB([0.72, 1.08]);
  const w = '#7a5230', w2 = '#5a3a1e', w3 = '#9a6a3e';
  const H = 3.15;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(0.24, H + 0.9, 0.24, [sx * 1.05, (H + 0.9) / 2, sz * 1.05], w2, [sz * 0.06, 0, -sx * 0.06]);
  for (const y of [0.9, 2.1]) for (let k = 0; k < 4; k++) {   // cross braces
    const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    g.box(2.2, 0.14, 0.12, [s * 1.07, y, c * 1.07], w, [0, a, (k % 2 ? 0.5 : -0.5)]);
  }
  g.box(2.8, 0.2, 2.8, [0, H - 0.1, 0], w3);   // deck
  for (let i = 0; i < 7; i++) g.box(0.36, 0.06, 2.8, [-1.2 + i * 0.4, H + 0.02, 0], i % 2 ? w : w3);
  for (let k = 0; k < 4; k++) {   // railing
    const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    g.box(2.8, 0.12, 0.1, [s * 1.38, H + 0.75, c * 1.38], w2, [0, a, 0]);
    for (let i = -1; i <= 1; i++) g.box(0.1, 0.75, 0.1, [s * 1.38 + c * i * 0.9, H + 0.38, c * 1.38 - s * i * 0.9], w2);
  }
  // ladder on the back + a banner pole
  for (const sx of [-0.3, 0.3]) g.box(0.08, H, 0.08, [sx, H / 2, -1.45], w2, [0.12, 0, 0]);
  for (let i = 0; i < 6; i++) g.box(0.6, 0.06, 0.06, [0, 0.4 + i * 0.5, -1.42 + i * 0.03], w);
  g.cyl(0.04, 0.04, 2.0, 4, [1.3, H + 1.0, 1.3], w2); g.box(0.04, 0.5, 0.7, [1.3, H + 1.7, 1.66], '#b83a2a');
  g.ico(0.35, [1.1, 0.18, 1.3], '#8d8f94', [1, 0.6, 1], 0); g.ico(0.3, [-1.2, 0.15, -1.0], '#8d8f94', [1, 0.6, 1], 0);
  return g.build();
}
function makeDeadTree() {
  const g = new GB([0.7, 1.1]);
  const b = '#4a3a2e', b2 = '#3a2c22';
  g.cyl(0.22, 0.42, 3.4, 7, [0, 1.7, 0], b, [0.06, 0, 0.04]);
  g.cyl(0.08, 0.16, 1.6, 5, [0.5, 2.9, 0.1], b2, [0, 0, -0.85]); g.cyl(0.06, 0.12, 1.3, 5, [-0.45, 3.1, -0.1], b2, [0.2, 0, 0.9]);
  g.cyl(0.05, 0.1, 1.1, 5, [0.15, 3.6, -0.35], b2, [-0.7, 0, 0.1]); g.cyl(0.04, 0.08, 0.8, 4, [0.95, 3.4, 0.1], b2, [0, 0, -0.3]);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.3; g.cone(0.2, 0.9, 4, [Math.cos(a) * 0.45, 0.2, Math.sin(a) * 0.45], b2, [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2]); }
  return g.build();
}
function makeObsidian() {
  const body = new GB([0.6, 1.25]), glow = new GB([1, 1]);
  const o = '#2a2230', o2 = '#3e3448';
  const sp: [number, number, number, number, number][] = [[0, 0, 0.8, 3.2, 0.1], [0.8, 0.3, 0.55, 2.2, 0.35], [-0.7, -0.2, 0.6, 2.5, -0.3], [0.2, -0.8, 0.45, 1.6, 0.2], [-0.3, 0.8, 0.4, 1.4, -0.4]];
  sp.forEach(([x, z, r, h, tilt], i) => body.add(new (OctahedronGeometry as any)(1, 0), [x, h * 0.45, z], [tilt, i, tilt * 0.5], [r, h * 0.5, r], i % 2 ? o : o2, [0.5, 1.3]));
  body.ico(1.1, [0, 0.1, 0], '#1e1820', [1.4, 0.4, 1.3], 0);
  glow.box(0.08, 0.06, 1.4, [0.3, 0.32, 0.1], '#ff6a1a', [0, 0.4, 0]); glow.box(0.06, 0.06, 1.0, [-0.4, 0.3, -0.2], '#ff8a2a', [0, -0.7, 0]);
  glow.box(0.05, 1.0, 0.05, [0.02, 1.2, 0.42], '#ff5a1a', [0.1, 0, 0]);
  return { body: body.build(), glow: glow.build() };
}

function WindmillView({ o, body, blades, mat }: { o: Obstacle; body: any; blades: any; mat: any }) {
  const ref = useRef<Group>(null!);
  useFrame(({ clock }) => { if (ref.current) ref.current.rotation.z = clock.elapsedTime * 0.55 + o.id; });
  return (
    <group position={[o.pos.x, 0, o.pos.z]} rotation={[0, o.rot, 0]} scale={o.scale}>
      <mesh geometry={body} material={mat} castShadow receiveShadow />
      <group position={[0, 8.2, 3.4]} ref={ref}><mesh geometry={blades} material={mat} castShadow /></group>
    </group>
  );
}

/** `tint` multiplies every prop colour (run rooms tint scenery per biome). */
/** Which obstacle kinds of a run room are drawn with the Quaternius nature pieces (public/models/nature_qt.glb, render/qtNature.tsx), by biome (name) and depth variant (0..2). Colliders / positions are the room's own. */
// ---- the KayKit versions (same footprint, height and facing as the builders above; used once kk_props.glb is loaded)
const STONE_TINT = '#fff0dc';   // warms the pack's blue-grey stone to the castle tone (the shade below lifts it to the old walls' brightness)
function kitCastleWall(k: KK, v: number): { body: BufferGeometry; glow: BufferGeometry } {
  const b = new KB([1, 1]), o = { tint: STONE_TINT, shade: [1.25, 1.65] as [number, number] };
  if (v === 1) {   // arched window with iron bars
    b.kit(k, 'wall_archedwindow_open', [0, 0, 0], [0, 0, 0], [0.93, 1.2, 1.3], o);
    b.box(0.08, 2.0, 0.08, [0, 2.3, 0], '#2a2a2e'); b.box(1.6, 0.08, 0.08, [0, 2.4, 0], '#2a2a2e');
  } else if (v === 2) {   // collapsed breach with rubble
    b.kit(k, 'wall_broken', [0, 0, 0], [0, 0, 0], [0.93, 0.66, 1.3], o).kit(k, 'rubble_half', [-1.3, 0, 0.75], [0, 0.4, 0], [0.34, 0.3, 0.34], { tint: '#d8ccbc' });
  } else {   // torch sconce + hanging banner
    b.kit(k, 'wall', [0, 0, 0], [0, 0, 0], [0.93, 1.2, 1.3], o);
    b.kit(k, 'torch_lit', [-1.1, 2.7, 0.92], [0.15, 0, 0], 1.35, { shade: [1, 1] });
    b.kit(k, 'banner_white', [0.7, 0.85, 0.34], [0, 0, 0], [0.9, 0.95, 1], { tint: '#d8483a' });
  }
  return splitFlame(b.build());
}
function kitLowWall(k: KK): BufferGeometry {
  return new KB([1, 1]).kit(k, 'wall_broken', [0, 0, 0], [0, 0, 0], [0.82, 0.44, 0.9], { tint: STONE_TINT, shade: [1.3, 1.7] })
    .kit(k, 'rubble_half', [1.35, 0, 0.45], [0, -0.3, 0], [0.18, 0.18, 0.22], { tint: '#d8ccbc' }).build();
}
function kitBones(k: KK): BufferGeometry {
  const t = { tint: '#fff6e2', shade: [0.95, 1.1] as [number, number] };
  return new KB([1, 1])
    .kit(k, 'ribcage', [-0.45, 0.5, 0], [0, Math.PI / 2, 0], [1.5, 1.35, 1.7], t).kit(k, 'ribcage', [0.45, 0.42, 0], [0, Math.PI / 2, 0], [1.25, 1.1, 1.4], t)
    .kit(k, 'skull', [1.45, 0, 0], [0, Math.PI / 2, 0.08], 0.95, t).kit(k, 'bone_C', [-1.35, 0.12, 0.2], [0, 0.3, 0], 1.3, t)
    .kit(k, 'bone_A', [-0.3, 0.1, 0.95], [0, 1.0, 0], 1.3, t).kit(k, 'bone_A', [0.7, 0.1, -0.85], [0, -0.6, 0], 1.1, t).build();
}
/** Archer tower: the pack's stone tower base; its wooden deck sits at the same height (3.15, render/enemyModels TOWER_Y). */
function kitArcherTower(k: KK): BufferGeometry {
  return new KB([1, 1]).kit(k, 'tower_base', [0, 0, 0], [0, 0, 0], [2.6, 3.15 / 1.4, 2.5], { shade: [0.92, 1.15] }).build();
}

export interface QtRoom { biome: string; v: number; seed?: number; boss?: boolean; camp?: boolean }
interface QtPlan {
  ground?: boolean; path?: boolean; conks?: boolean; shrooms?: boolean;
  tree?: string[]; autumn?: string[]; autumnP?: number; water?: string[];   // TREE / PALM obstacles (autumn: swapped in for a fraction; water: used within a few metres of a river / lake)
  pine?: string[]; dead?: string[]; rock?: string[]; rockP?: string[]; boulder?: string[]; stump?: string; log?: string;
  cactus?: boolean; sandstone?: boolean; bushes?: string[]; deco?: string[]; decoN?: number;   // deco: plant / flower / grass pieces scattered at the feet of trees + rocks
  big?: boolean; legacy?: boolean;   // trees much bigger (palms)
}
const cat = (...l: string[][]): string[] => l.flat();
function qtPlan(r: QtRoom): QtPlan {
  const g = N2;
  switch (r.biome) {
    case 'Greenwood': {
      // (owner 2026-10-24: Greenwood keeps the textured pack-1 trees / rocks / bushes - pack-2's flat low-poly trees, blob rocks and berry bushes looked wrong here)
      const B1 = ['Bush_Common', 'Bush_Common', 'Bush_Common_Flowers'];
      if (r.v >= 2) return { legacy: true, tree: QT_TWISTED, pine: QT_PINE, dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stumpMoss, log: g.logMoss, bushes: B1, shrooms: true, conks: true, ground: true, deco: g.plants, decoN: 0.4 };
      return { legacy: true, tree: r.v === 0 ? QT_COMMON : cat(QT_COMMON, QT_COMMON, QT_PINE), pine: QT_PINE, dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stumpMoss, log: g.logMoss, bushes: B1, shrooms: r.v >= 1, conks: r.v >= 1, ground: true, path: !r.camp && !r.boss && ((r.seed ?? 1) % 5) !== 0, deco: g.plants, decoN: 0.3 };
    }
    case 'Marble Halls': return { tree: cat(QT_COMMON, QT_DEAD), pine: QT_DEAD, dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stumpMoss, log: g.logMoss };   // (owner 2026-10-24: no bushes / plants in the castle)   // (owner 2026-10-24: textured pack-1 trees, not pack-2's flat autumn blobs)
    case 'Sunscorch Desert': return { tree: QT_DEAD, pine: QT_DEAD, dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stump, log: g.log, cactus: true, sandstone: true, deco: ['N_Plant_2', 'N_Plant_2', 'N_Grass_Short', ...g.cactusFlower], decoN: 0.7 };
    case 'Coral Isles': return { tree: g.palm, pine: g.palm, dead: g.palm, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stump, log: g.log, sandstone: true, bushes: ['Bush_Common', 'Bush_Common', 'Bush_Common_Flowers'], deco: cat(g.plants, [g.flowers], g.grass), decoN: 0.6, big: true };
    case 'Ember Wastes': return { tree: QT_DEAD, pine: QT_DEAD, dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stump, log: g.log };
    case 'Frostpeak': return { tree: cat(g.commonSnow, g.birchSnow, g.willowSnow), pine: g.pineSnow, dead: cat(g.commonDeadSnow, g.birchDeadSnow, g.willowDeadSnow), rock: g.rockSnow, boulder: g.rockSnow, stump: g.stumpSnow, log: g.logSnow, bushes: g.bushSnow };
    case 'The Void': return { dead: QT_DEAD, rock: QT_ROCKS, boulder: QT_ROCKS, stump: g.stump, log: g.log };
    default: return { rock: QT_ROCKS, boulder: QT_ROCKS };
  }
}
const qtHash = (a: number, b: number, k = 0): number => { const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };

/** `tint` multiplies every prop colour (run rooms tint scenery per biome). `qt`: draw trees / rocks of this biome with the Quaternius pieces instead of the procedural ones. */
export function Props({ q, tint, qt }: { q: QualityCfg; tint?: string; qt?: QtRoom }) {
  const nat = useNature();
  useObstaclesVersion();
  const obs = world.obstacles;
  const lists = useMemo(() => {
    const by = { oak: [] as Obstacle[], palm: [] as Obstacle[], pineA: [] as Obstacle[], pineB: [] as Obstacle[], rock: [[], [], [], []] as Obstacle[][], house: [] as Obstacle[], fence: [] as Obstacle[], ruin: [] as Obstacle[], stump: [] as Obstacle[], boulder: [[], [], []] as Obstacle[][], well: [] as Obstacle[], statue: [] as Obstacle[], tent: [] as Obstacle[], log: [] as Obstacle[], spire: [] as Obstacle[], windmill: [] as Obstacle[],
      cactus: [] as Obstacle[], sandstone: [] as Obstacle[], bones: [] as Obstacle[], column: [] as Obstacle[], columnB: [] as Obstacle[], wall: [] as Obstacle[], cwall: [[], [], []] as Obstacle[][], brazier: [] as Obstacle[],
      tower: [] as Obstacle[], dead: [] as Obstacle[], ice: [[], []] as Obstacle[][], obsidian: [] as Obstacle[] };
    for (const o of obs) {
      switch (o.kind) {
        case 'TREE': (o.id % 4 === 0 ? by.palm : by.oak).push(o); break;
        case 'PALM': by.palm.push(o); break;
        case 'CACTUS': by.cactus.push(o); break;
        case 'SANDSTONE': by.sandstone.push(o); break;
        case 'BONES': by.bones.push(o); break;
        case 'COLUMN': (o.id % 3 === 0 ? by.column : by.columnB).push(o); break;
        case 'LOWWALL': by.wall.push(o); break;
        case 'CASTLEWALL': by.cwall[o.id % 3].push(o); break;
        case 'BRAZIER': by.brazier.push(o); break;
        case 'ARCHER_TOWER': by.tower.push(o); break;
        case 'DEAD_TREE': by.dead.push(o); break;
        case 'ICE_ROCK': by.ice[o.id % 2].push(o); break;
        case 'OBSIDIAN': by.obsidian.push(o); break;
        case 'PINE': (o.id % 2 ? by.pineA : by.pineB).push(o); break;
        case 'ROCK': by.rock[o.id % 4].push(o); break;
        case 'HOUSE': by.house.push(o); break;
        case 'FENCE': by.fence.push(o); break;
        case 'RUIN': by.ruin.push(o); break;
        case 'STUMP': by.stump.push(o); break;
        case 'BOULDER': by.boulder[o.id % 3].push(o); break;
        case 'WELL': by.well.push(o); break;
        case 'STATUE': by.statue.push(o); break;
        case 'TENT': by.tent.push(o); break;
        case 'LOG': by.log.push(o); break;
        case 'CRYSTAL_SPIRE': by.spire.push(o); break;
        case 'WINDMILL': by.windmill.push(o); break;
      }
    }
    return by;
  }, [obs]);

  const rocks = useMemo(() => [11, 12, 13, 14].map((s, i) => makeRockGeo(s * 7, i % 2 ? '#8a929c' : '#9a9aa0', '#5fa73c', 0.7 + i * 0.1)), []);
  const house = useMemo(makeHouse, []);
  const fence = useMemo(makeFence, []);
  const ruin = useMemo(makeRuin, []);
  const bush = useMemo(makeBush, []);
  const stump = useMemo(makeStump, []), well = useMemo(makeWell, []), tent = useMemo(makeTent, []), log = useMemo(makeLog, []), spire = useMemo(makeSpire, []);
  const wmBody = useMemo(makeWindmillBody, []), wmBlades = useMemo(makeBlades, []);
  const kitCol = useKitColumnGeo();
  const kk = useKK();
  const biomeGeo = useMemo(() => ({
    cactus: makeCactus(), sandstone: makeSandstone(), bones: kk ? kitBones(kk) : makeBones(), wall: kk ? kitLowWall(kk) : makeLowWall(), cwall: [0, 1, 2].map((v) => (kk ? kitCastleWall(kk, v) : makeCastleWall(v))),
    brazier: kk ? kkBrazier(kk, { tint: '#ffe8cc' }) : makeBrazier(), tower: kk ? kitArcherTower(kk) : makeArcherTower(), dead: makeDeadTree(), obsidian: makeObsidian(),
    ice: [61, 62].map((sd, i) => makeRockGeo(sd * 7, i ? '#b8d8ee' : '#d4ecfa', '#f4fbff', 0.9)),
  }), [kk]);
  const boulders = useMemo(() => [41, 42, 43].map((s, i) => makeRockGeo(s * 5, i === 1 ? '#7d8590' : '#8d8f94', '#5a9a3a', 0.8 + i * 0.12)), []);
  const mats = useMemo(() => ({ lit: litMat({ roughness: 0.85, color: tint ?? '#ffffff' }), glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(1.5, 1.3, 1.0) }), crystal: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(1.7, 1.7, 1.7) }), fire: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(2.2, 1.6, 1.1) }) }), [tint]);
  const natMat = useMemo(() => { if (!tint) return nat.mat; const m = nat.mat.clone(); m.color.set(tint); return m; }, [nat, tint]);
  useFrame(({ clock }) => {
    const k = 1.5 + Math.sin(clock.elapsedTime * 1.6) * 0.35; mats.crystal.color.setRGB(k, k, k);
    const f = 1 + Math.sin(clock.elapsedTime * 11) * 0.12 + Math.sin(clock.elapsedTime * 17.3) * 0.08; mats.fire.color.setRGB(2.2 * f, 1.6 * f, 1.1 * f);   // braziers / lava cracks flicker
  });

  const fillFor = (list: Obstacle[], tall: number, k: number, jitter: number) => (m: InstancedMesh) => {
    const rnd = mulberry32(list.length * 31 + k);
    list.forEach((o, i) => {
      const s = o.scale * tall * (0.9 + rnd() * 0.25);
      setInst(m, i, o.pos.x, -0.05, o.pos.z, o.rot, s, s * (0.9 + rnd() * jitter), s, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.06);
    });
  };
  const fills = useMemo(() => ({
    oak: fillFor(lists.oak, 3.7, 1, 0.3), palm: fillFor(lists.palm, 3.4, 2, 0.3), pineA: fillFor(lists.pineA, 4.0, 3, 0.35), pineB: fillFor(lists.pineB, 4.0, 4, 0.35),
    rock: lists.rock.map((l, k) => (m: InstancedMesh) => { const r = mulberry32(k + 5); l.forEach((o, i) => { const s = o.radius * 0.95; setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, s * (0.9 + r() * 0.2), s * (0.9 + r() * 0.4), s * (0.9 + r() * 0.2)); }); }),
    boulder: lists.boulder.map((l, k) => (m: InstancedMesh) => { const r = mulberry32(k + 50); l.forEach((o, i) => { const s = Math.max(2, o.radius) * 1.0; setInst(m, i, o.pos.x, -0.2, o.pos.z, o.rot, s * (0.95 + r() * 0.2), s * (0.9 + r() * 0.5), s * (0.95 + r() * 0.2)); }); }),
    simple: (list: Obstacle[], k = 1) => (m: InstancedMesh) => list.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, o.scale * k)),
    flat: (list: Obstacle[]) => (m: InstancedMesh) => list.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, 1)),
    wall: (m: InstancedMesh) => lists.wall.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, 1, o.scale, 1)),
    cwall: lists.cwall.map((l) => (m: InstancedMesh) => l.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, o.scale, o.scale, 1))),
    ice: lists.ice.map((l, k) => (m: InstancedMesh) => { const r = mulberry32(k + 77); l.forEach((o, i) => { const s = o.radius * 0.95; setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, s * (0.9 + r() * 0.2), s * (1.1 + r() * 0.6), s * (0.9 + r() * 0.2)); }); }),
    house: (m: InstancedMesh) => lists.house.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, o.scale)),
    fence: (m: InstancedMesh) => lists.fence.forEach((o, i) => setInst(m, i, o.pos.x - 0.75 * Math.cos(o.rot), 0, o.pos.z + 0.75 * Math.sin(o.rot), o.rot, o.scale)),
    ruin: (m: InstancedMesh) => lists.ruin.forEach((o, i) => setInst(m, i, o.pos.x, 0, o.pos.z, o.rot, o.scale * (0.8 + (i % 3) * 0.12), o.scale * (0.55 + (i % 3) * 0.3), o.scale * (0.8 + (i % 3) * 0.12))),
    bush: (m: InstancedMesh) => {
      const r = mulberry32(99); let c = 0;
      for (const o of [...lists.oak, ...lists.palm]) { if (c >= 64) break; const a = r() * TAU, bx = o.pos.x + Math.cos(a) * (o.radius + 0.6), bz = o.pos.z + Math.sin(a) * (o.radius + 0.6), sc = 0.9 + r() * 0.7; if (onBridge(bx, bz, sc * 1.6)) continue; setInst(m, c++, bx, 0, bz, r() * 6, sc); }   // (never on a bridge deck)
      m.count = c;
    },
  }), [lists]);

  const plan = useMemo(() => qtPlan(qt ?? { biome: 'Greenwood', v: 0, camp: true }), [qt?.biome, qt?.v]);   // (no old toy trees anywhere: rooms without a biome (tower arena, town) get the Greenwood set)
   // eslint-disable-line react-hooks/exhaustive-deps
  const qtSets = useMemo(() => {
    if (!plan) return null;
    const S = new Map<string, Place[]>(), add = (node: string, p: Place) => { const k = QT_PREFIX + node; let l = S.get(k); if (!l) S.set(k, (l = [])); l.push(p); };
    const hOld = (g: { boundingBox: { max: { y: number } } | null; computeBoundingBox: () => void }) => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox!.max.y; };
    const hOak = hOld(nat.oak), hPA = hOld(nat.pineA), hPB = hOld(nat.pineB);
    const wet = (x: number, z: number, pad: number): boolean => (featQt.river || featQt.nLakes > 0) && inLiquidQt(x, z, pad);
    // trees: the old fill scale x the old model's height = the height to match (x 1.1, a touch wider), the variant by obstacle id
    const tree = (o: Obstacle, nodes: string[], tall: number, h0: number, k: number) => {
      const r0 = mulberry32(o.id * 7 + k + 99);
      const list = plan.water && wet(o.pos.x, o.pos.z, 5) ? plan.water : plan.autumn && r0() < (plan.autumnP ?? 0.12) ? plan.autumn : nodes;
      const node = qtPick(list, qtHash(o.pos.x, o.pos.z, 3)), r = mulberry32(o.id * 7 + k), s = o.scale * tall * (0.9 + r() * 0.25), kk = (plan.big ? Math.min(8.5, Math.max(6.5 + r() * 0.8, s * h0 * 1.1 * 1.6)) : Math.min(11, Math.max(8 + r() * 1.2, s * h0 * 1.1 * 2.2))) / QT_H[node], w = kk * 1.05;   // (owner 2026-10-24: trees WAY bigger: 8-11 m, palms 6.5-8.5 m; crowns scale with the height)
      add(node, { x: o.pos.x, y: -0.05, z: o.pos.z, ry: o.rot, sx: w, sy: kk * (0.92 + r() * 0.14), sz: w });
      const rb = mulberry32(o.id * 13 + 5);
      if (plan.conks && rb() < 0.55) { const a = rb() * TAU, sc = 1.6 + rb() * 0.9; add('Mushroom_Laetiporus', { x: o.pos.x + Math.cos(a) * (o.radius * 0.5 + 0.3), y: 0.15, z: o.pos.z + Math.sin(a) * (o.radius * 0.5 + 0.3), ry: rb() * TAU, sx: sc, sy: sc, sz: sc }); }
    };
    if (plan.tree) for (const o of [...lists.oak, ...lists.palm]) tree(o, plan.tree, 3.7, hOak, 1);
    if (plan.pine) { for (const o of lists.pineA) tree(o, plan.pine, 4.0, hPA, 3); for (const o of lists.pineB) tree(o, plan.pine, 4.0, hPB, 4); }
    if (plan.dead && plan.dead.length) for (const o of lists.dead) { const node = qtPick(plan.dead, qtHash(o.pos.x, o.pos.z, 5)), k = Math.min(9, Math.max(7, 6.6 * o.scale)) / QT_H[node] * (0.9 + qtHash(o.id, 1) * 0.2); add(node, { x: o.pos.x, y: -0.05, z: o.pos.z, ry: o.rot, sx: k, sy: k, sz: k }); }
    // rounded rocks: a piece sized by the collider (half width = radius, height ~ radius), or a stacked outcrop of 4-7 pieces for boulders / sandstone
    const rockAt = (list: string[], x: number, z: number, halfW: number, hMul: number, y: number, r: () => number) => {
      const node = qtPick(list, r()), k = halfW / QT_R[node], h = halfW * hMul;
      add(node, { x, y, z, ry: r() * TAU, sx: k * (0.92 + r() * 0.16), sy: h / QT_H[node], sz: k * (0.92 + r() * 0.16) });
    };
    const outcrop = (o: Obstacle, list: string[], r: () => number) => {
      const R = Math.max(1.3, o.radius), hc = R * (1.0 + r() * 0.5);
      rockAt(list, o.pos.x, o.pos.z, R * 0.66, hc / (R * 0.66), -0.12, r);
      rockAt(list, o.pos.x + (r() - 0.5) * R * 0.3, o.pos.z + (r() - 0.5) * R * 0.3, R * 0.42, 0.9 + r() * 0.5, hc * 0.62, r);
      for (let i = 0, n = 3 + Math.floor(r() * 3), a0 = r() * TAU; i < n; i++) { const a = a0 + (i / n) * TAU + (r() - 0.5) * 0.6, d = R * (0.5 + r() * 0.3), hw = R * (0.28 + r() * 0.2); rockAt(list, o.pos.x + Math.cos(a) * d, o.pos.z + Math.sin(a) * d, hw, 0.6 + r() * 0.5, -0.06, r); }
    };
    if (plan.rock) {
      for (const o of lists.boulder.flat()) outcrop(o, plan.boulder ?? plan.rock!, mulberry32(o.id * 5 + 17));
      for (const o of lists.rock.flat()) {
        const r = mulberry32(o.id * 5 + 9);
        rockAt(plan.rock, o.pos.x, o.pos.z, o.radius * 0.95, 0.8 + r() * 0.5, -0.05, r);
        if (r() < 0.1) for (let i = 0, n = 2; i < n; i++) {   // (rarely) a couple of pebbles at the foot of a rock
          const a = r() * TAU, d = o.radius * (1.05 + r() * 0.5), sc = 1.7 + r() * 1.3;
          if (onBridgeQt(o.pos.x + Math.cos(a) * d, o.pos.z + Math.sin(a) * d, 0.5)) continue;
          add(qtPick(['Pebble_Round_1', 'Pebble_Round_2', 'Pebble_Round_3', 'Pebble_Square_1', 'Pebble_Square_2', 'Pebble_Square_3'], r()), { x: o.pos.x + Math.cos(a) * d, y: 0, z: o.pos.z + Math.sin(a) * d, ry: r() * TAU, sx: sc, sy: sc, sz: sc });
        }
      }
    }
    if (plan.sandstone) for (const o of lists.sandstone) outcrop(o, plan.boulder ?? N2.rockSand, mulberry32(o.id * 3 + 41));
    if (plan.stump) for (const o of lists.stump) { const r = mulberry32(o.id * 3 + 7), k = Math.max(0.8, o.scale) * (0.9 + r() * 0.3); add(plan.stump, { x: o.pos.x, y: -0.02, z: o.pos.z, ry: r() * TAU, sx: k, sy: k * (0.9 + r() * 0.3), sz: k }); }
    if (plan.log) for (const o of lists.log) { const r = mulberry32(o.id * 3 + 8), k = Math.max(0.9, o.scale) * 1.15; add(plan.log, { x: o.pos.x, y: -0.02, z: o.pos.z, ry: o.rot + Math.PI / 2, sx: k, sy: k, sz: k }); }
    if (plan.cactus) for (const o of lists.cactus) {
      const r = mulberry32(o.id * 3 + 9), node = r() < 0.5 ? qtPick(N2.cactusFlower, r()) : qtPick(N2.cactus, r()), k = Math.min(4.2, Math.max(2.2, 2.7 * o.scale)) / QT_H[node] * (0.9 + r() * 0.25);
      add(node, { x: o.pos.x, y: -0.03, z: o.pos.z, ry: o.rot, sx: k, sy: k, sz: k });
    }
    // (owner 2026-10-24) 2-5 pack bushes of mixed sizes (some flowering / berried) huddled round the foot of most trees, so trees + bushes read as natural clumps. Non-solid; never on the trail, a portal, the station, a trap or in water.
    if (plan.bushes && plan.bushes.length) {
      const hp = mulberry32((qt?.seed ?? 1) ^ 0x4b05), pool = plan.legacy ? [...plan.bushes, 'Bush_Common_Flowers'] : plan.bushes, tr = plan.ground && plan.path && qt && !qt.camp ? roomTrail(qt.seed ?? 1).discs : null;
      const keepH: number[] = []; { const rm = world.room; keepH.push(rm.station.x, rm.station.z, 2.8); for (const c of rm.chests) keepH.push(c.x, c.z, 2.2); for (const pt of rm.portals) keepH.push(pt.x, pt.z, 3.4); for (let i = 0; i < world.roomEvt.nTraps; i++) keepH.push(world.roomEvt.traps[i].x, world.roomEvt.traps[i].z, 1.8); }
      const others = lists.oak.concat(lists.palm, lists.pineA, lists.pineB, lists.rock.flat(), lists.stump, lists.log, lists.boulder.flat(), lists.dead, lists.sandstone, lists.cactus);
      const okH = (x: number, z: number, host: Obstacle): boolean => {
        if (Math.hypot(x, z) > shapeLimit(x, z) - 1.6 || onBridgeQt(x, z, 1.2) || (((featQt.river || featQt.nLakes > 0)) && inLiquidQt(x, z, 1.0))) return false;
        for (let i = 0; i < others.length; i++) { const o = others[i]; if (o === host) continue; const d = o.radius + 0.4; if ((o.pos.x - x) ** 2 + (o.pos.z - z) ** 2 < d * d) return false; }
        for (let i = 0; i < keepH.length; i += 3) { const d = keepH[i + 2]; if ((keepH[i] - x) ** 2 + (keepH[i + 1] - z) ** 2 < d * d) return false; }
        if (tr) for (let i = 0; i < tr.length; i++) { const d = tr[i]; if ((d.x - x) ** 2 + (d.z - z) ** 2 < (d.r + 0.8) ** 2) return false; }
        return true;
      };
      for (const o of [...lists.oak, ...lists.palm, ...lists.pineA, ...lists.pineB]) {
        if (hp() > 0.82 || Math.hypot(o.pos.x, o.pos.z) > shapeLimit(o.pos.x, o.pos.z) - 8) continue;   // (the free-standing trees in the middle of the stage, not the border ring)
        const n = 2 + Math.floor(hp() * 4), a0 = hp() * TAU;
        for (let i = 0; i < n; i++) {
          const a = a0 + (i / n) * TAU * (0.7 + hp() * 0.3) + (hp() - 0.5) * 0.5, d = o.radius + 0.5 + hp() * 0.9, x = o.pos.x + Math.cos(a) * d, z = o.pos.z + Math.sin(a) * d;
          if (!okH(x, z, o)) continue;
          const sc = 0.65 + hp() * 0.85; add(qtPick(pool, hp()), { x, y: 0, z, ry: hp() * TAU, sx: sc, sy: sc * (0.9 + hp() * 0.25), sz: sc });
        }
      }
    }
    if (plan.legacy) {   // (owner 2026-10-24 "bring back the old cluttered biome 1": Greenwood rooms keep the dense ground dressing of a72320e)
    if (plan.bushes || plan.shrooms) {   // bushes (with flowers) and little mushrooms at the foot of the trees, like the procedural bush set
      const r = mulberry32(99); let nb = 0;
      for (const o of [...lists.oak, ...lists.palm, ...lists.pineA, ...lists.pineB]) {
        if (nb >= 64) break;
        const a = r() * TAU, d = o.radius + 0.7 + r() * 0.6, bx = o.pos.x + Math.cos(a) * d, bz = o.pos.z + Math.sin(a) * d, roll = r();
        if (onBridgeQt(bx, bz, 1.2)) continue;
        if (false && plan.bushes && roll < 0.6) { const sc = 1.3 + r() * 0.8; add(roll < 0.25 ? 'Bush_Common_Flowers' : 'Bush_Common', { x: bx, y: 0, z: bz, ry: r() * TAU, sx: sc, sy: sc * (0.9 + r() * 0.2), sz: sc }); nb++; }
        else if (plan.shrooms && roll > 0.55) { for (let i = 0; i < 3; i++) { const sc = 1.6 + r() * 1.0; add('Mushroom_Common', { x: bx + (r() - 0.5) * 0.9, y: 0, z: bz + (r() - 0.5) * 0.9, ry: r() * TAU, sx: sc, sy: sc, sz: sc }); } nb++; }
      }
    }
    if (plan.ground && qt) {   // walk-through ground dressing (never solid): grass / clover / ferns / flowers / pebbles, stepping stones on the trail
      const dens = q.forest, camp = !!qt.camp, R = shape.maxR, seed = qt.seed ?? 1, so = (seed % 997) * 0.37, r = mulberry32(seed ^ 0x9d5a);
      const all = lists.oak.concat(lists.palm, lists.pineA, lists.pineB, lists.rock.flat(), lists.stump, lists.log, lists.boulder.flat(), lists.dead);
      const keep: number[] = [];   // x, z, r of spots to keep clear: stations / chests / portals / traps
      const rm = world.room;
      keep.push(rm.station.x, rm.station.z, 2.6); for (const c of rm.chests) keep.push(c.x, c.z, 2.2); for (const pt of rm.portals) keep.push(pt.x, pt.z, 3);
      for (let i = 0; i < world.roomEvt.nTraps; i++) keep.push(world.roomEvt.traps[i].x, world.roomEvt.traps[i].z, 1.6);
      const free = (x: number, z: number, pad: number): boolean => {
        for (let i = 0; i < all.length; i++) { const o = all[i], d = o.radius + pad; if ((o.pos.x - x) ** 2 + (o.pos.z - z) ** 2 < d * d) return false; }
        for (let i = 0; i < keep.length; i += 3) { const d = keep[i + 2] + pad * 0.5; if ((keep[i] - x) ** 2 + (keep[i + 1] - z) ** 2 < d * d) return false; }
        return !((featQt.river || featQt.nLakes > 0) && (inLiquidQt(x, z, 0.8) || onBridgeQt(x, z, 1.2)));
      };
      const mainT = plan.path && !qt.camp ? roomTrail(seed).discs : null;   // (the painted soil trail incl. branches + clearings: render/groundPath.ts)
      if (qt.camp) {   // the camp's own road / layout: dress only the feet of the scenery
        for (const o of all) {
          if (r() > 0.7) continue;
          for (let i = 0, n = 1 + Math.floor(r() * 2); i < n; i++) {
            const a = r() * TAU, d = o.radius + 0.5 + r() * 0.9, x = o.pos.x + Math.cos(a) * d, z = o.pos.z + Math.sin(a) * d;
            if (!free(x, z, 0.1) || (shapeLimit(x, z) - Math.hypot(x, z)) < 1) continue;
            const sc = 0.8 + r() * 0.6, roll = r();
            add(roll < 0.55 ? qtPick(QT_GRASS, r()) : roll < 0.8 ? qtPick(QT_CLOVER, r()) : qtPick(QT_FLOWERS, r()), { x, y: 0, z, ry: r() * TAU, sx: sc * (roll > 0.8 ? 0.6 : 1), sy: sc * (roll > 0.8 ? 0.6 : 1), sz: sc * (roll > 0.8 ? 0.6 : 1) });
          }
        }
      } else {
        const onTrail = (x: number, z: number): number => { if (!mainT) return 99; let m = 99; for (let i = 0; i < mainT.length; i++) { const d = mainT[i], e = Math.hypot(d.x - x, d.z - z) - d.r + 1.6; if (e < m) m = e; } return m; };
        const nG = Math.round(300 * dens), nF = Math.round(90 * dens), nP = Math.round(70 * dens), nB = Math.round(16 * dens);
        for (let i = 0, got = 0, tries = 0; got < nG + nF + nP + nB && tries < (nG + nF + nP + nB) * 4; tries++) {
          const a = r() * TAU, lim = shapeLimit(Math.cos(a), Math.sin(a)), kind = got < nG ? 0 : got < nG + nF ? 1 : got < nG + nF + nP ? 2 : 3;
          const d = kind === 3 ? lim - 3.5 - r() * 3 : Math.sqrt(r()) * (lim - 1.8), x = Math.cos(a) * d, z = Math.sin(a) * d;
          if (!free(x, z, kind === 3 ? 1.6 : 0.5) || (plan.path && onTrail(x, z) < (kind === 2 ? (r() < 0.25 ? 0 : 1.6) : 2.2))) continue;   // (owner 2026-10-24: nothing on the soil trail but a few pebbles)
          got++; i++;
          if (kind === 0) { const roll = r(), sc = 0.8 + r() * 0.7; if (roll < 0.62) add(qtPick(QT_GRASS, r()), { x, y: 0, z, ry: r() * TAU, sx: sc, sy: sc * (0.85 + r() * 0.4), sz: sc }); else if (roll < 0.86) add(qtPick(QT_CLOVER, r()), { x, y: 0, z, ry: r() * TAU, sx: sc, sy: sc, sz: sc }); else add('Fern_1', { x, y: 0, z, ry: r() * TAU, sx: sc * 0.9, sy: sc * 0.9, sz: sc * 0.9 }); }
          else if (kind === 1) { const sc = 0.5 + r() * 0.3; for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) add(qtPick(QT_FLOWERS, r()), { x: x + (r() - 0.5) * 1.1, y: 0, z: z + (r() - 0.5) * 1.1, ry: r() * TAU, sx: sc, sy: sc * (0.9 + r() * 0.3), sz: sc }); }
          else if (kind === 2) { const sc = 1.6 + r() * 1.4; for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) add(qtPick(QT_PEBBLES, r()), { x: x + (r() - 0.5) * 0.7, y: 0, z: z + (r() - 0.5) * 0.7, ry: r() * TAU, sx: sc, sy: sc, sz: sc }); }
          else { const sc = 1.4 + r() * 0.9; add(r() < 0.3 ? 'Bush_Common_Flowers' : 'Bush_Common', { x, y: 0, z, ry: r() * TAU, sx: sc, sy: sc * (0.9 + r() * 0.2), sz: sc }); }   // hedge bushes along the room edge
        }
        // (owner 2026-10-24: no stepping-stone path down the trail in Greenwood)
      }
    }
    } else {
    // (owner 2026-10-24 "everything is scattered": decor comes in a few intentional clusters with calm empty ground between them: bush PILES (3-7 overlapping bushes) at the edge and at the foot of
    //  trees / rocks, a few small flower patches, mushrooms in tight groups; no grass tufts / clover / fern / pebble confetti)
    const bushList = plan.bushes ?? [];
    const spotFreeStone = (x: number, z: number): boolean => { for (let i = 0; i < allSolid.length; i++) { const o = allSolid[i], d = o.radius + 0.5; if ((o.pos.x - x) ** 2 + (o.pos.z - z) ** 2 < d * d) return false; } for (let i = 0; i < keepOut.length; i += 3) { const d = keepOut[i + 2]; if ((keepOut[i] - x) ** 2 + (keepOut[i + 1] - z) ** 2 < d * d) return false; } return true; };
    const onTrailD = (x: number, z: number, trailMain: { x: number; z: number; r: number }[] | null, pad: number): boolean => { if (!trailMain) return false; for (let i = 0; i < trailMain.length; i++) { const d = trailMain[i]; if ((d.x - x) ** 2 + (d.z - z) ** 2 < (d.r + pad) ** 2) return true; } return false; };
    const seed0 = qt?.seed ?? 1, mainTrail = plan.ground && plan.path && qt && !qt.camp ? roomTrail(seed0).discs : null;
    const keepOut: number[] = [];   // stations / chests / portals / traps stay clear
    { const rm = world.room; keepOut.push(rm.station.x, rm.station.z, 2.8); for (const c of rm.chests) keepOut.push(c.x, c.z, 2.4); for (const pt of rm.portals) keepOut.push(pt.x, pt.z, 3.4); for (let i = 0; i < world.roomEvt.nTraps; i++) keepOut.push(world.roomEvt.traps[i].x, world.roomEvt.traps[i].z, 1.8); }
    const allSolid = lists.oak.concat(lists.palm, lists.pineA, lists.pineB, lists.rock.flat(), lists.stump, lists.log, lists.boulder.flat(), lists.dead, lists.sandstone, lists.cactus);
    const spotFree = (x: number, z: number, pad: number): boolean => {
      for (let i = 0; i < allSolid.length; i++) { const o = allSolid[i], d = o.radius + pad; if ((o.pos.x - x) ** 2 + (o.pos.z - z) ** 2 < d * d) return false; }
      for (let i = 0; i < keepOut.length; i += 3) { const d = keepOut[i + 2] + pad * 0.5; if ((keepOut[i] - x) ** 2 + (keepOut[i + 1] - z) ** 2 < d * d) return false; }
      if (Math.hypot(x, z) > shapeLimit(x, z) - 1.8 || onBridgeQt(x, z, 1.2) || wet(x, z, 1.0)) return false;
      return !onTrailD(x, z, mainTrail, 0.4);
    };
    const bushPile = (cx: number, cz: number, n: number, spread: number, r: () => number, sc0 = 0.95, sc1 = 1.4) => {
      for (let t = 0, k = 0; t < n * 6 && k < n; t++) {
        const a = r() * TAU, d = Math.sqrt(r()) * spread, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (!spotFree(x, z, 0.3)) continue;
        const sc = sc0 + r() * (sc1 - sc0); add(qtPick(bushList, r()), { x, y: 0, z, ry: r() * TAU, sx: sc, sy: sc * (0.9 + r() * 0.25), sz: sc }); k++;
      }
    };
    const rp = mulberry32((qt?.seed ?? 1) ^ 0x7e11);
    const feet = [...lists.oak, ...lists.palm, ...lists.pineA, ...lists.pineB];
    if (bushList.length) {
      let nPile = 0;
      for (const o of [...feet, ...lists.rock.flat(), ...lists.boulder.flat()]) {   // piles at the foot of a few trees / rocks
        if (nPile >= 9 || rp() > 0.16) continue;
        const a = rp() * TAU, d = o.radius + 1.0; bushPile(o.pos.x + Math.cos(a) * d, o.pos.z + Math.sin(a) * d, 3 + Math.floor(rp() * 4), 1.1, rp); nPile++;
      }
      if (plan.ground && qt && !qt.camp) {   // piles along the room edge
        for (let i = 0, n = Math.max(2, Math.round(5 * q.forest)); i < n; i++) { const a = rp() * TAU, lim = shapeLimit(Math.cos(a), Math.sin(a)), d = lim - 3.4 - rp() * 2; bushPile(Math.cos(a) * d, Math.sin(a) * d, 4 + Math.floor(rp() * 4), 1.5, rp, 1.0, 1.5); }
      }
    }
    if (plan.shrooms) for (const o of feet) { if (rp() > 0.1) continue; const a = rp() * TAU, d = o.radius + 0.9, bx = o.pos.x + Math.cos(a) * d, bz = o.pos.z + Math.sin(a) * d; if (!spotFree(bx, bz, 0.2)) continue; for (let i = 0; i < 4; i++) { const sc = 1.6 + rp() * 1.0; add('Mushroom_Common', { x: bx + (rp() - 0.5) * 0.8, y: 0, z: bz + (rp() - 0.5) * 0.8, ry: rp() * TAU, sx: sc, sy: sc, sz: sc }); } }
    if (plan.deco && plan.decoN) {   // plants / flowers / small cacti: small tight groups at the foot of some trees and rocks
      const rd = mulberry32(0x51de), all2 = [...feet, ...lists.rock.flat(), ...lists.boulder.flat(), ...lists.sandstone, ...lists.dead, ...lists.stump, ...lists.log];
      for (const o of all2) {
        if (rd() > plan.decoN) continue;
        const a = rd() * TAU, d = o.radius + 0.6 + rd() * 0.6, cx = o.pos.x + Math.cos(a) * d, cz = o.pos.z + Math.sin(a) * d;
        for (let i = 0, n = 2 + Math.floor(rd() * 2); i < n; i++) {
          const x = cx + (rd() - 0.5) * 0.9, z = cz + (rd() - 0.5) * 0.9, node = qtPick(plan.deco, rd());
          if (!spotFree(x, z, 0.1)) continue;
          const sc = (node.includes('Cactus') ? 0.4 : 0.85) * (0.8 + rd() * 0.5);
          add(node, { x, y: 0, z, ry: rd() * TAU, sx: sc, sy: sc, sz: sc });
        }
      }
    }
    if (plan.ground && qt) {
      const camp = !!qt.camp, r = mulberry32(seed0 ^ 0x9d5a);
      if (!camp) {
        // a few small flower patches (5-9 flowers tight together), well apart
        for (let i = 0, n = Math.max(2, Math.round(3 * q.forest)), tries = 0; i < n && tries < 40; tries++) {
          const a = r() * TAU, d = Math.sqrt(r()) * (shapeLimit(Math.cos(a), Math.sin(a)) - 5), cx = Math.cos(a) * d, cz = Math.sin(a) * d;
          if (!spotFree(cx, cz, 1.2)) continue; i++;
          for (let k = 0, m = 5 + Math.floor(r() * 5); k < m; k++) { const aa = r() * TAU, dd = Math.sqrt(r()) * 1.0, sc = 0.6 + r() * 0.35; add(r() < 0.5 ? 'N_Flowers' : qtPick(QT_FLOWERS, r()), { x: cx + Math.cos(aa) * dd, y: 0, z: cz + Math.sin(aa) * dd, ry: r() * TAU, sx: sc, sy: sc, sz: sc }); }
        }
        // the stepping path: big flat stones (1.3-1.8 m) laid along the painted trail's centre line (render/groundPath.ts roomTrail), clear stepping order, not scattered
        if (mainTrail) {
          const r2 = mulberry32(seed0 ^ 0x7a11), PATHS = ['RockPath_Round_Wide', 'RockPath_Square_Wide', 'RockPath_Round_Wide', 'RockPath_Square_Thin', 'RockPath_Round_Thin'];
          let acc = 0, px = mainTrail[0].x, pz = mainTrail[0].z;
          for (const d of mainTrail) {
            acc += Math.hypot(d.x - px, d.z - pz); px = d.x; pz = d.z;
            if (acc < 2.35) continue; acc = 0;
            const x = d.x + (r2() - 0.5) * 0.5, z = d.z + (r2() - 0.5) * 0.5;
            if (Math.hypot(x, z) > shapeLimit(x, z) - 2.6 || wet(x, z, 0.8) || onBridgeQt(x, z, 1) || !spotFreeStone(x, z)) continue;
            const sc = 1.15 + r2() * 0.35; add(qtPick(PATHS, r2()), { x, y: 0.02, z, ry: r2() * TAU, sx: sc, sy: 1.2, sz: sc });
          }
        }
      }
    }
    }
    return S;
  }, [plan, lists, nat, q.forest]);
  const nTrees = lists.oak.length + lists.palm.length + lists.pineA.length + lists.pineB.length;
  void nTrees;
  return (
    <group key={world.obstaclesVersion}>
      {qtSets && qtSets.size > 0 && <Suspense fallback={null}><QtBatch sets={qtSets} shadows={q.shadowMap > 0} tint={tint} /></Suspense>}
      {lists.oak.length > 0 && !plan?.tree && <Inst geo={nat.oak} mat={natMat} count={lists.oak.length} fill={fills.oak} cast receive />}
      {lists.palm.length > 0 && !plan?.tree && <Inst geo={nat.palm} mat={natMat} count={lists.palm.length} fill={fills.palm} cast receive />}
      {lists.pineA.length > 0 && !plan?.pine && <Inst geo={nat.pineA} mat={natMat} count={lists.pineA.length} fill={fills.pineA} cast receive />}
      {lists.pineB.length > 0 && !plan?.pine && <Inst geo={nat.pineB} mat={natMat} count={lists.pineB.length} fill={fills.pineB} cast receive />}
      {!plan?.rock && rocks.map((g, k) => lists.rock[k].length > 0 && <Inst key={k} geo={g} mat={mats.lit} count={lists.rock[k].length} fill={fills.rock[k]} cast receive />)}
      {lists.house.length > 0 && <>
        <Inst geo={house.body} mat={mats.lit} count={lists.house.length} fill={fills.house} cast receive />
        <Inst geo={house.glow} mat={mats.glow} count={lists.house.length} fill={fills.house} />
      </>}
      {lists.fence.length > 0 && <Inst geo={fence} mat={mats.lit} count={lists.fence.length} fill={fills.fence} cast receive />}
      {lists.ruin.length > 0 && <Inst geo={ruin} mat={mats.lit} count={lists.ruin.length} fill={fills.ruin} cast receive />}
      {!plan?.rock && boulders.map((g, k) => lists.boulder[k].length > 0 && <Inst key={'b' + k} geo={g} mat={mats.lit} count={lists.boulder[k].length} fill={fills.boulder[k]} cast receive />)}
      {lists.stump.length > 0 && !plan?.stump && <Inst geo={stump} mat={mats.lit} count={lists.stump.length} fill={fills.simple(lists.stump)} cast receive />}
      {lists.well.length > 0 && <Inst geo={well} mat={mats.lit} count={lists.well.length} fill={fills.simple(lists.well)} cast receive />}
      {lists.statue.length > 0 && <Suspense fallback={null}><HorseStatues list={lists.statue} mat={mats.lit} /></Suspense>}
      {lists.log.length > 0 && !plan?.log && <Inst geo={log} mat={mats.lit} count={lists.log.length} fill={fills.simple(lists.log)} cast receive />}
      {lists.tent.length > 0 && <><Inst geo={tent.body} mat={mats.lit} count={lists.tent.length} fill={fills.simple(lists.tent)} cast receive /><Inst geo={tent.glow} mat={mats.glow} count={lists.tent.length} fill={fills.simple(lists.tent)} /></>}
      {lists.spire.length > 0 && <><Inst geo={spire.body} mat={mats.lit} count={lists.spire.length} fill={fills.simple(lists.spire)} cast receive /><Inst geo={spire.glow} mat={mats.crystal} count={lists.spire.length} fill={fills.simple(lists.spire)} /></>}
      {lists.cactus.length > 0 && !plan?.cactus && <Inst geo={biomeGeo.cactus} mat={mats.lit} count={lists.cactus.length} fill={fills.simple(lists.cactus)} cast receive />}
      {lists.sandstone.length > 0 && !plan?.sandstone && <Inst geo={biomeGeo.sandstone} mat={mats.lit} count={lists.sandstone.length} fill={fills.simple(lists.sandstone, 0.85)} cast receive />}
      {lists.bones.length > 0 && <Inst geo={biomeGeo.bones} mat={mats.lit} count={lists.bones.length} fill={fills.simple(lists.bones)} receive />}
      {kitCol && lists.column.length > 0 && <Inst key={'c' + kitCol[0].id} geo={kitCol[0]} mat={mats.lit} count={lists.column.length} fill={fills.simple(lists.column)} cast receive />}
      {kitCol && lists.columnB.length > 0 && <Inst key={'cb' + kitCol[1].id} geo={kitCol[1]} mat={mats.lit} count={lists.columnB.length} fill={fills.simple(lists.columnB)} cast receive />}
      {lists.wall.length > 0 && <Inst geo={biomeGeo.wall} mat={mats.lit} count={lists.wall.length} fill={fills.wall} cast receive />}
      {biomeGeo.cwall.map((g, k) => lists.cwall[k].length > 0 && <React.Fragment key={'cw' + k}><Inst geo={g.body} mat={mats.lit} count={lists.cwall[k].length} fill={fills.cwall[k]} cast receive /><Inst geo={g.glow} mat={mats.fire} count={lists.cwall[k].length} fill={fills.cwall[k]} /></React.Fragment>)}
      {lists.brazier.length > 0 && <><Inst geo={biomeGeo.brazier.body} mat={mats.lit} count={lists.brazier.length} fill={fills.flat(lists.brazier)} cast receive /><Inst geo={biomeGeo.brazier.glow} mat={mats.fire} count={lists.brazier.length} fill={fills.flat(lists.brazier)} /></>}
      {lists.tower.length > 0 && <Inst geo={biomeGeo.tower} mat={mats.lit} count={lists.tower.length} fill={fills.flat(lists.tower)} cast receive />}
      {lists.dead.length > 0 && !plan?.dead && <Inst geo={biomeGeo.dead} mat={mats.lit} count={lists.dead.length} fill={fills.simple(lists.dead)} cast receive />}
      {biomeGeo.ice.map((g, k) => lists.ice[k].length > 0 && <Inst key={'i' + k} geo={g} mat={mats.lit} count={lists.ice[k].length} fill={fills.ice[k]} cast receive />)}
      {lists.obsidian.length > 0 && <><Inst geo={biomeGeo.obsidian.body} mat={mats.lit} count={lists.obsidian.length} fill={fills.simple(lists.obsidian)} cast receive /><Inst geo={biomeGeo.obsidian.glow} mat={mats.fire} count={lists.obsidian.length} fill={fills.simple(lists.obsidian)} /></>}
      {lists.windmill.map((o) => <WindmillView key={o.id} o={o} body={wmBody} blades={wmBlades} mat={mats.lit} />)}
    </group>
  );
}

// ---------------------------------------------------------------- campfire ---
import { REGIONS } from '../engine/mapgen';
import { CELL, FX, embers, pushHalo, smokePuff } from './fx';
import { PointLight } from 'three';
import { GameStatus } from '../types';
import { onBridge } from '../engine/roomFeatures';
import { useGameStore } from '../store';
import { isLobbyStatus } from './CameraRig';

export function Campfire({ q }: { q: QualityCfg }) {
  const camp = REGIONS.find((r) => r.kind === 'CAMP') || { x: 66, z: -12 };
  const { body, glow } = useMemo(() => {
    const b = new GB([0.75, 1.1]), g = new GB([1, 1]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.cyl(0.13, 0.15, 1.5, 6, [Math.cos(a) * 0.45, 0.28, Math.sin(a) * 0.45], '#5a3a1e', [Math.cos(a) * 1.15, 0, -Math.sin(a) * 1.15]); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; b.ico(0.28, [Math.cos(a) * 1.15, 0.14, Math.sin(a) * 1.15], i % 2 ? '#8a8a86' : '#706f6c', [1, 0.7, 1]); }
    b.cyl(1.0, 1.05, 0.08, 12, [0, 0.03, 0], '#2a2420');
    g.ico(0.35, [0, 0.22, 0], '#ff7a1a', [1.4, 0.5, 1.4], 0); g.ico(0.22, [0.2, 0.28, 0.1], '#ffc040', 1, 0);
    // roasting spit
    b.cyl(0.04, 0.04, 2.8, 5, [0, 1.15, 0], '#4a3626', [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) b.cyl(0.05, 0.05, 1.3, 5, [s * 1.4, 0.65, 0], '#4a3626', [0, 0, s * 0.2]);
    return { body: b.build(), glow: g.build() };
  }, []);
  const mats = useMemo(() => ({ lit: litMat({ roughness: 0.9 }), glow: new MeshBasicMaterial({ vertexColors: true, toneMapped: false, color: new Color(1.8, 1.4, 1) }) }), []);
  const light = useRef<PointLight>(null!);
  useFrame(({ clock }, dtRaw) => {
    const st = useGameStore.getState().status;
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = 22 + Math.sin(t * 11) * 4 + Math.sin(t * 23) * 2.5;
    const px = world.player.pos.x - camp.x, pz = world.player.pos.z - camp.z;
    if (isLobbyStatus(st)) return;
    const dist2 = px * px + pz * pz;
    if (dist2 > 70 * 70) return;
    pushHalo(camp.x, 1.2, camp.z, 5 + Math.sin(t * 9) * 0.5, 1.8, 0.6, 0.12, 0.45, CELL.GLOW);
    if (st === GameStatus.PAUSED) return;
    const dt = Math.min(dtRaw, 0.05);
    if (Math.random() < dt * 30) FX.add.emit(camp.x + (Math.random() - 0.5) * 0.9, 0.3, camp.z + (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.4, 1.8 + Math.random() * 1.4, (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.3, 0.9, 0.1, 2.4, 0.85, 0.18, 0.85, CELL.FLAME, -0.4, 1.2);
    if (Math.random() < dt * 8) embers(camp.x, 0.8, camp.z, 1, 0xffa030, 0.4, 3, 1.2, 0.14);
    if (Math.random() < dt * 3) smokePuff(camp.x, 1.8, camp.z, 1, 0x5a5550, 1.4, 2.4, 1.2, 0.4, 0.3);
  }, -0.2);
  return (
    <group position={[camp.x, 0, camp.z]}>
      <mesh geometry={body} material={mats.lit} castShadow receiveShadow />
      <mesh geometry={glow} material={mats.glow} />
      {q.lights && <pointLight ref={light} position={[0, 1.6, 0]} color="#ff9a50" distance={22} decay={1.7} intensity={22} />}
    </group>
  );
}
export const __builders = { makeCactus, makeSandstone, makeLowWall, makeArcherTower, makeHouse, makeFence, makeRuin, makeBush, makeStump, makeWell, makeStatue, makeTent, makeLog, makeSpire, makeWindmillBody, makeBlades };
