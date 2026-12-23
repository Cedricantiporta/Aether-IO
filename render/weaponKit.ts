// Real weapon / shield / bow models (KayKit + Quaternius, CC0): public/models/weapons.glb, built by art/tools/weapons_glb.mjs.
// Loaded once at boot (through three's DefaultLoadingManager, so the loading screen waits for it). Until it is in (or if it
// fails) `kitReady()` is false and render/weapons.ts draws its code-built fallback; components that build a weapon once
// take `useWeaponKit()` as a dependency so they rebuild when the models arrive.
import { useSyncExternalStore } from 'react';
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, SRGBColorSpace } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/** Colour role of a vertex (baked by the build tool into the colour's alpha). */
export const ROLE = { METAL: 0, PAINT: 1, WOOD: 2, GOLD: 3, STONE: 4, LIGHT: 5, BONE: 6 } as const;
/** brightness of the pack's colour that maps to 100% of the replacement colour, per role */
const REF = [0.6, 0.66, 0.48, 0.75, 0.5, 0.82, 0.83];

interface Piece { pos: Float32Array; rgb: Float32Array; role: Uint8Array; nor?: Float32Array }
const pieces = new Map<string, Piece>();
let ready = false;
const subs = new Set<() => void>();

export const kitReady = () => ready;
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useWeaponKit = () => useSyncExternalStore(subscribe, kitReady);

function store(mesh: Mesh) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const P = g.attributes.position, C = g.attributes.color, n = P.count;
  const p: Piece = { pos: new Float32Array(n * 3), rgb: new Float32Array(n * 3), role: new Uint8Array(n) };
  for (let i = 0; i < n; i++) {
    p.pos.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3);
    p.rgb.set([C.getX(i), C.getY(i), C.getZ(i)], i * 3);
    p.role[i] = Math.round(C.getW(i) * 255);
  }
  pieces.set(mesh.name, p);
}

if (typeof window !== 'undefined') {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const base = ((import.meta as any).env?.BASE_URL as string) || '/';
  loader.load(`${base}models/weapons.glb`, (gltf) => {
    gltf.scene.traverse((o) => { if ((o as Mesh).isMesh) store(o as Mesh); });
    ready = true;
    for (const f of subs) f();
  }, undefined, (e) => console.warn('weapon models not loaded, using the built-in shapes', e));
}

const _c = new Color();
/** outward direction per corner, shared by corners at the same point (so a piece can be thickened without cracking) */
function smoothNormals(p: Piece): Float32Array {
  const P = p.pos, sum = new Map<string, number[]>(), keys: string[] = [];
  for (let i = 0; i < P.length; i += 9) {
    const ux = P[i + 3] - P[i], uy = P[i + 4] - P[i + 1], uz = P[i + 5] - P[i + 2], vx = P[i + 6] - P[i], vy = P[i + 7] - P[i + 1], vz = P[i + 8] - P[i + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    for (let c = i; c < i + 9; c += 3) {
      const k = `${P[c]},${P[c + 1]},${P[c + 2]}`;
      keys[c / 3] = k;
      const s = sum.get(k) ?? [0, 0, 0];
      s[0] += nx / l; s[1] += ny / l; s[2] += nz / l; sum.set(k, s);
    }
  }
  const out = new Float32Array(P.length);
  keys.forEach((k, i) => { const s = sum.get(k)!, l = Math.hypot(s[0], s[1], s[2]) || 1; out.set([s[0] / l, s[1] / l, s[2] / l], i * 3); });
  return out;
}
/** A fresh, recoloured copy of a piece (position / normal / color, non-indexed: merges with `GB` parts).
 *  `pal[role]` replaces that role's colour (missing = keep the pack's colour); `remap` can move vertices to another role;
 *  `fat` pushes the surface out by that much (piece units) to thicken thin parts (LIGHT vertices, i.e. bow strings, stay). */
export function kitGeo(name: string, pal: (string | undefined)[], remap?: (role: number, x: number, y: number, z: number) => number, fat = 0): BufferGeometry {
  const p = pieces.get(name)!, n = p.role.length, col = new Float32Array(n * 3);
  const tints = pal.map((c) => (c ? new Color(c).convertLinearToSRGB() : null));
  for (let i = 0; i < n; i++) {
    const r = p.rgb[i * 3], g = p.rgb[i * 3 + 1], b = p.rgb[i * 3 + 2];
    let role = p.role[i];
    if (remap) role = remap(role, p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]);
    const t = tints[role];
    if (t) { const k = Math.min(1.25, Math.max(0.55, Math.max(r, g, b) / REF[role])); _c.setRGB(Math.min(1, t.r * k), Math.min(1, t.g * k), Math.min(1, t.b * k), SRGBColorSpace); } else _c.setRGB(r, g, b, SRGBColorSpace);
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  const pos = p.pos.slice();
  if (fat) {
    const nor = (p.nor ??= smoothNormals(p));
    for (let i = 0; i < n; i++) if (p.role[i] !== ROLE.LIGHT) for (let a = i * 3; a < i * 3 + 3; a++) pos[a] += nor[a] * fat;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();   // non-indexed: flat normals
  return geo;
}
