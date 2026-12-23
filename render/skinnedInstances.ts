// ============================================================================
// GPU instanced skinning: many animated characters of one model = ONE InstancedMesh, one draw call, no AnimationMixer.
// The asset (art/tools/bake_monsters.mjs) holds, per model, a low-poly mesh (2 bone weights, palette index per vertex)
// and the final skin matrices (3x4, half float) of every baked frame of every clip. They sit in a data texture
// (x = bone * 3, y = frame); each instance picks its frame(s) through the `aAnim` / `aAnim2` attributes:
//   aAnim  = (frame0, frame1, mix between them, frame of the clip being left)
//   aAnim2 = (weight of the left clip 1 -> 0, dissolve 0..1)
// Usage (monsters: render/monsterSkin.ts; a boss can use the same with capacity 1):
//   const asset = await loadSkinnedAsset(url);  const model = asset.models.orc;
//   (pets: art/tools/bake_pets.mjs -> render/petSkin.ts, capacity 1)
//   const s = makeSkinned(model, { capacity, colors: (srgbSwatch) => ({ color, glow }) });
//   const mesh = new InstancedMesh(s.geometry, s.material, capacity); mesh.customDepthMaterial = s.depthMaterial;
//   per frame: clipFrame(model.clips.idle, u, true, out) -> s.set(i, out.f0, out.f1, out.k, prevFrame, prevW, dissolve);
//   then mesh.setMatrixAt(i, m) and s.commit(count). bonePoint() gives a CPU position on a bone (held items, muzzles).
// ============================================================================
import {
  BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, Material, MeshDepthMaterial,
  MeshStandardMaterial, NearestFilter, RGBADepthPacking, RGBAFormat, Color, Sphere, Vector3, DataUtils,
} from 'three';

export interface Clip { start: number; n: number; dur: number; stride?: number; hit?: number }
export type ClipName = 'idle' | 'move' | 'run' | 'attack' | 'weapon' | 'hit' | 'death' | 'happy';
export interface SkinnedModel {
  key: string;
  /** shared by every kind that draws this model */
  position: BufferAttribute; normal: BufferAttribute; joint: BufferAttribute; weight: BufferAttribute; index: BufferAttribute;
  /** palette index per vertex, and the palette (sRGB 0xRRGGBB) with the source material names (untextured models) */
  colorIndex: Uint8Array; palette: number[]; materials?: string[];
  /** index count of the body; the rest of the index is the held weapon */
  body: number;
  bones: string[]; clips: Partial<Record<ClipName, Clip>>;
  anim: Uint16Array; texture: DataTexture;
  /** footprint of the idle pose in model heights (the model is 1 unit tall, feet on y = 0, facing +z) */
  size: { w: number; d: number; /** pets: highest point (accessories stick out above 1) */ top?: number };
}
export interface SkinnedAsset { fps: number; models: Record<string, SkinnedModel> }

export function parseSkinnedAsset(buf: ArrayBuffer): SkinnedAsset {
  const head = new DataView(buf);
  if (head.getUint32(0, true) !== 0x314e4d41) throw new Error('not a skinned asset');   // 'AMN1'
  const jlen = head.getUint32(4, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jlen)));
  const base = 8 + jlen, models: Record<string, SkinnedModel> = {};
  for (const m of json.models) {
    const [aPos, aNrm, aCol, aJnt, aW, aIdx, aAnim] = m.at.map((o: number) => base + o);
    const q = new Int16Array(buf, aPos, m.nv * 3), pos = new Float32Array(m.nv * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = (q[i] / 32767) * m.ext;
    const anim = new Uint16Array(buf, aAnim, m.frames * m.bones.length * 12);
    const texture = new DataTexture(anim, m.bones.length * 3, m.frames, RGBAFormat, HalfFloatType);
    texture.magFilter = texture.minFilter = NearestFilter; texture.generateMipmaps = false; texture.needsUpdate = true;
    models[m.key] = {
      key: m.key, position: new BufferAttribute(pos, 3), normal: new BufferAttribute(new Int8Array(buf, aNrm, m.nv * 3), 3, true),
      joint: new BufferAttribute(new Uint8Array(buf, aJnt, m.nv * 2), 2), weight: new BufferAttribute(new Uint8Array(buf, aW, m.nv), 1, true),
      index: new BufferAttribute(new Uint16Array(buf, aIdx, m.ni), 1), colorIndex: new Uint8Array(buf, aCol, m.nv),
      palette: m.palette, materials: m.materials, body: m.body, bones: m.bones, clips: m.clips, anim, texture, size: m.size,
    };
  }
  return { fps: json.fps, models };
}

export async function loadSkinnedAsset(url: string): Promise<SkinnedAsset> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return parseSkinnedAsset(await r.arrayBuffer());
}

// ------------------------------------------------------------------ clip sampling (CPU)
export interface Frame { f0: number; f1: number; k: number }
/** Texture rows of `clip` at `u` (cycles for a looping clip, 0..1 progress otherwise). Writes into `out`. */
export function clipFrame(clip: Clip, u: number, loop: boolean, out: Frame): Frame {
  if (loop) {
    const x = (u - Math.floor(u)) * clip.n, i = Math.min(clip.n - 1, x | 0);
    out.f0 = clip.start + i; out.f1 = clip.start + ((i + 1) % clip.n); out.k = x - i;
  } else {
    const x = Math.max(0, Math.min(1, u)) * (clip.n - 1), i = x | 0;
    out.f0 = clip.start + i; out.f1 = clip.start + Math.min(clip.n - 1, i + 1); out.k = x - i;
  }
  return out;
}

/** Model-space position of the bind-space point `p` carried by `bone` at texture row `frame`. */
export function bonePoint(model: SkinnedModel, frame: number, bone: number, p: Vector3, out: Vector3): Vector3 {
  const a = model.anim, o = (frame * model.bones.length + bone) * 12, h = DataUtils.fromHalfFloat, x = p.x, y = p.y, z = p.z;
  return out.set(
    h(a[o]) * x + h(a[o + 1]) * y + h(a[o + 2]) * z + h(a[o + 3]),
    h(a[o + 4]) * x + h(a[o + 5]) * y + h(a[o + 6]) * z + h(a[o + 7]),
    h(a[o + 8]) * x + h(a[o + 9]) * y + h(a[o + 10]) * z + h(a[o + 11]));
}

/** Bind-space point near the outer end of a bone's vertices (e.g. the hand on 'LowerArm.L'): use with bonePoint. */
export function boneAnchor(model: SkinnedModel, bone: number, out = new Vector3()): Vector3 {
  const j = model.joint.array, p = model.position.array as Float32Array, list: number[] = [];
  for (let i = 0; i < model.joint.count; i++) if (j[i * 2] === bone) list.push(i);
  list.sort((a, b) => Math.abs(p[b * 3]) - Math.abs(p[a * 3]));
  const n = Math.max(1, Math.round(list.length * 0.3));
  out.set(0, 0, 0);
  for (let k = 0; k < n && k < list.length; k++) out.x += p[list[k] * 3], out.y += p[list[k] * 3 + 1], out.z += p[list[k] * 3 + 2];
  return out.multiplyScalar(1 / Math.min(n, list.length || 1));
}

// ------------------------------------------------------------------ shader
const VS_PARS = /* glsl */`
attribute vec2 aJoint; attribute float aWeight; attribute vec4 aAnim; attribute vec2 aAnim2;
uniform highp sampler2D uBones;
varying float vDissolve; varying vec3 vBind;
bool amnDone = false; vec4 amnX, amnY, amnZ;
void amnAdd(int frame, float w) {
  int a = int(aJoint.x) * 3, b = int(aJoint.y) * 3; float wa = aWeight * w, wb = (1.0 - aWeight) * w;
  amnX += texelFetch(uBones, ivec2(a, frame), 0) * wa; amnY += texelFetch(uBones, ivec2(a + 1, frame), 0) * wa; amnZ += texelFetch(uBones, ivec2(a + 2, frame), 0) * wa;
  if (wb > 0.0) { amnX += texelFetch(uBones, ivec2(b, frame), 0) * wb; amnY += texelFetch(uBones, ivec2(b + 1, frame), 0) * wb; amnZ += texelFetch(uBones, ivec2(b + 2, frame), 0) * wb; }
}
void amnSkin() {
  if (amnDone) return; amnDone = true;
  amnX = vec4(0.0); amnY = vec4(0.0); amnZ = vec4(0.0);
  float left = aAnim2.x;
  amnAdd(int(aAnim.x + 0.5), (1.0 - aAnim.z) * (1.0 - left));
  if (aAnim.z > 0.001) amnAdd(int(aAnim.y + 0.5), aAnim.z * (1.0 - left));
  if (left > 0.001) amnAdd(int(aAnim.w + 0.5), left);
}`;
const VS_POS = /* glsl */`
amnSkin();
vBind = position; vDissolve = aAnim2.y;
{ vec4 amnP = vec4(transformed, 1.0); transformed = vec3(dot(amnX, amnP), dot(amnY, amnP), dot(amnZ, amnP)); }`;
const VS_NRM = /* glsl */`
amnSkin();
objectNormal = vec3(dot(amnX.xyz, objectNormal), dot(amnY.xyz, objectNormal), dot(amnZ.xyz, objectNormal));`;
const FS_PARS = /* glsl */`
varying float vDissolve; varying vec3 vBind;`;
const FS_DISSOLVE = /* glsl */`
if (vDissolve > 0.001) { float amnH = fract(sin(dot(floor(vBind * 26.0), vec3(12.99, 78.23, 37.72))) * 43758.55); if (amnH < vDissolve) discard; }`;

function patchSkin(mat: Material, texture: DataTexture, lit: boolean): void {
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey.bind(mat), key = prevKey();
  mat.onBeforeCompile = (sh, renderer) => {
    prev.call(mat, sh, renderer);
    sh.uniforms.uBones = { value: texture };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VS_PARS}${lit ? '\nattribute float aGlow; varying float vGlow;' : ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${lit ? VS_NRM : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VS_POS}${lit ? '\nvGlow = aGlow;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FS_PARS}${lit ? '\nvarying float vGlow;' : ''}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FS_DISSOLVE}`);
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.2;');
  };
  // the texture is a per-material uniform, so one program serves every model
  mat.customProgramCacheKey = () => `amn${lit ? 'L' : 'D'}|${key}`;
}

// ------------------------------------------------------------------ per-kind instances
export interface SwatchLook { color: number; glow?: number }
export interface Skinned {
  geometry: BufferGeometry; material: MeshStandardMaterial; depthMaterial: MeshDepthMaterial;
  set(i: number, f0: number, f1: number, k: number, prevFrame: number, prevW: number, dissolve: number): void;
  /** upload the first n instances' animation data */
  commit(n: number): void;
}
const _c = new Color();
export function makeSkinned(model: SkinnedModel, opts: {
  capacity: number;
  /** new colour (sRGB) / glow (0..1) of a palette swatch */
  colors: (swatch: number, material: string | undefined) => SwatchLook;
  weapon?: boolean;
  /** wraps the lit material before the skinning patch (e.g. patchFlashRim) */
  material?: (m: MeshStandardMaterial) => MeshStandardMaterial;
}): Skinned {
  const g = new BufferGeometry();
  g.setAttribute('position', model.position); g.setAttribute('normal', model.normal);
  g.setAttribute('aJoint', model.joint); g.setAttribute('aWeight', model.weight);
  g.setIndex(model.index);
  if (!opts.weapon) g.setDrawRange(0, model.body);
  const looks = model.palette.map((s, i) => opts.colors(s, model.materials?.[i])), nv = model.position.count;
  const col = new Float32Array(nv * 3), glow = new Float32Array(nv);
  for (let i = 0; i < nv; i++) { const l = looks[model.colorIndex[i]]; _c.setHex(l.color); col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; glow[i] = l.glow ?? 0; }
  g.setAttribute('color', new BufferAttribute(col, 3)); g.setAttribute('aGlow', new BufferAttribute(glow, 1));
  const a = new InstancedBufferAttribute(new Float32Array(opts.capacity * 4), 4), b = new InstancedBufferAttribute(new Float32Array(opts.capacity * 2), 2);
  a.setUsage(DynamicDrawUsage); b.setUsage(DynamicDrawUsage);
  g.setAttribute('aAnim', a); g.setAttribute('aAnim2', b);
  g.boundingSphere = new Sphere(new Vector3(0, 0.5, 0), 1.5);
  let mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
  if (opts.material) mat = opts.material(mat);
  patchSkin(mat, model.texture, true);
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  patchSkin(depth, model.texture, false);
  const av = a.array as Float32Array, bv = b.array as Float32Array;
  return {
    geometry: g, material: mat, depthMaterial: depth,
    set(i, f0, f1, k, prevFrame, prevW, dissolve) { av[i * 4] = f0; av[i * 4 + 1] = f1; av[i * 4 + 2] = k; av[i * 4 + 3] = prevFrame; bv[i * 2] = prevW; bv[i * 2 + 1] = dissolve; },
    commit(n) {
      a.clearUpdateRanges(); b.clearUpdateRanges();
      if (n <= 0) return;
      a.addUpdateRange(0, n * 4); b.addUpdateRange(0, n * 2); a.needsUpdate = b.needsUpdate = true;
    },
  };
}
