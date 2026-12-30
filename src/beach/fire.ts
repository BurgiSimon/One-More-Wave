// The fire: stones, logs, flames in three flat tones, sparks, a thread of
// smoke by day. It wanders by 12 percent, 3 to 7 times a second, and warms
// what is near. Rule 3 of design/gdd/beach-and-print.md.

import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Matrix4, Mesh, PlaneGeometry, Points, Quaternion, Vector3, Vector4, type IUniform } from 'three';
import { makeRng } from '../core/rng.ts';
import type { Shared } from '../gfx/shared.ts';
import { WARM } from './sand.ts';

/** Several solids in one mesh; `glow` 0..1 marks where wood is burnt. */
export function gather(parts: readonly { g: BufferGeometry; m: Matrix4; c: readonly [number, number, number]; char?: (y: number) => number }[]): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], v = new Vector3(); for (const { g, m, c, char } of parts) { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position!, n = q.attributes.normal!; for (let i = 0; i < p.count; i++) { const burnt = char ? char(p.getY(i)) : 0; v.fromBufferAttribute(p, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).transformDirection(m); nor.push(v.x, v.y, v.z); col.push(c[0], c[1], c[2], burnt); } }
  const out = new BufferGeometry(); out.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); out.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); out.setAttribute('aColor', new BufferAttribute(new Float32Array(col), 4)); return out;
}
/** Solid things on the sand: flat tones, light of sky, disc and fire. */
export const SOLID_VERTEX = /* glsl */ `in vec4 aColor; out vec3 vP, vN; out vec4 vC; void main() { vC = aColor; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
export const SOLID_FRAGMENT = /* glsl */ `in vec3 vP, vN; in vec4 vC; uniform float uLife; ${WARM}
void main() { vec3 n = normalize(vN); float nl = dot(n, uKeyDir), t = .35 * smoothstep(-.08, .08, nl) + .40 * smoothstep(.32, .48, nl); vec3 a = mix(vC.rgb, vec3(.018, .014, .014), vC.a); vec3 c = a * (.7 * uAmbient * (.75 + .25 * n.y) + uKey.rgb * uKey.a * t);
  vec3 l = uBlaze.xyz - vP; float d = length(l); float lit = smoothstep(-.1, .5, dot(n, l / d)); c += a * vec3(1., .33, .075) * uBlaze.w * lit * 3.2 / (1. + d * d * 2.2); float vein = smoothstep(.55, .72, noise(vP.xz * 23. + vP.y * 31. + vec2(0., uT * .25))); c += vec3(1., .20, .03) * vC.a * vein * uLife * (.8 + .4 * sin(uT * 2.3 + vP.x * 9.));
  outColor = vec4(c, 1.); }`;

const FLAME = /* glsl */ `in vec2 vUv; uniform float uLife, uDay; uniform vec2 uLean;
/** Inside of one tongue: over 0; 1 in its heart. */
float tongueAt(vec2 p, float seed, float tall, float wide) { float y = p.y / tall; if (y < -.1 || y > 1.35) return -1.; float s = uT * 1.9 + seed * 9.; p.x += (.10 * sin(y * 5. - uT * 5.3 + seed * 4.) + .16 * (noise(vec2(y * 2.2 - s * 1.5, seed)) - .5)) * y * wide * 2.6; float w = wide * pow(sat(1. - y), .62) * smoothstep(-.10, .22, y) * (.86 + .28 * noise(vec2(y * 3.4 - s * 1.7, seed + 5.))); return (w - abs(p.x)) / wide; }
void main() {
  vec2 p = vec2((vUv.x - .5) * 1.3, vUv.y * 1.15 - .06); p.x -= uLean.x * p.y * p.y; float big = .84 + .24 * noise(vec2(uT * 3.1, 1.)) + .10 * noise(vec2(uT * 6.7, 4.)); big *= mix(.7, 1., uLife); float f = -1.;
  f = max(f, tongueAt(p - vec2(-.02, -.01), .3, .78 * big, .215)); f = max(f, tongueAt(p - vec2(-.17, -.01), 1.7, .47 * (.75 + .5 * noise(vec2(uT * 2.7, 9.))), .125)); f = max(f, tongueAt(p - vec2(.17, -.01), 2.9, .55 * (.7 + .55 * noise(vec2(uT * 2.3, 17.))), .13)); f = max(f, tongueAt(p - vec2(.07, .0), 4.1, .66 * (.7 + .5 * noise(vec2(uT * 3.7, 23.))), .12));
  // sparks of flame that tear off
  for (int i = 0; i < 3; i++) { float fi = float(i), a = fract(uT * (.55 + .13 * fi) + fi * .37), y = .42 + a * .52; vec2 q = p - vec2((noise(vec2(fi * 7., floor(uT * (.55 + .13 * fi) + fi * .37))) - .5) * .22 + .04 * sin(uT * 4. + fi), y); f = max(f, (.045 * (1. - a) - length(q * vec2(1., .55))) / .09); }
  float e = fwidth(f) + .015, solid = smoothstep(0., e, f); if (solid < .004) discard; float up = sat(p.y / .75); vec3 rim = mix(vec3(1.00, .20, .035), vec3(.90, .085, .02), up), body = vec3(1.15, .36, .07), heart = vec3(1.55, .88, .30); vec3 c = mix(rim, body, smoothstep(.20, .20 + e, f + .10 * (1. - up))); c = mix(c, heart, smoothstep(.50, .50 + e, f + .16 * (1. - up) - .30 * up)); outColor = vec4(c * mix(1., 1.12, uDay), solid * .97);
}`;
const HALO = /* glsl */ `in vec2 vUv; uniform vec4 uBlaze; void main() { float r = length(vUv - .5) * 2.; outColor = vec4(vec3(1., .33, .08) * uBlaze.w * .115 * pow(sat(1. - r), 2.4), 1.); }`;
const SMOKE = /* glsl */ `in vec2 vUv; uniform float uDay; uniform vec2 uLean;
void main() { // one soft ribbon that bends as it rises, wider and paler toward the top
  float y = vUv.y, up = uT * .30, x = (vUv.x - .5) * 2.; float path = (.62 * (noise(vec2(y * 2.3 - up, 7.)) - .5) + .24 * (noise(vec2(y * 5.6 - up * 2.2, 2.)) - .5)) * smoothstep(0., .55, y) + uLean.x * .8 * y * y, wide = .040 + .34 * y * (.7 + .6 * noise(vec2(y * 4. - up * 1.7, 11.)));
  float d = (x - path) / wide, curl = fbm(vec2(d * 1.3 + 3., y * 6. - up * 2.6)); float a = smoothstep(1., .1, abs(d) + (curl - .5) * 1.1 * smoothstep(0., .25, y)) * (.45 + .9 * smoothstep(.3, .65, curl)) * smoothstep(0., .05, y) * pow(1. - y, 1.35) * smoothstep(1., .8, abs(x)); if (a < .004) discard;
  vec3 c = mix(uFoamShade, uFoamTint, sat(.45 - d * .35 + (curl - .5))) * (.62 * uAmbient + .5 * uKey.rgb * uKey.a + .08); c = mix(c, vec3(1., .42, .14), .5 * smoothstep(.14, 0., y)); outColor = vec4(c, sat(a) * mix(.16, .44, uDay)); }`;
/** Stands upright and turns to the lens. */
const board = (wide: string, tall: string, low: string): string => /* glsl */ `out vec2 vUv; void main() { vUv = uv; vec4 w = modelMatrix * vec4(0., 0., 0., 1.); vec2 r = normalize(vec2(uEye.z - w.z, -(uEye.x - w.x))); w.xyz += vec3(r.x, 0., r.y) * (uv.x - .5) * ${wide}; w.y += uv.y * ${tall} + ${low}; gl_Position = projectionMatrix * viewMatrix * w; }`;

export class Fire {
  readonly group = new Group(); private readonly blaze: Vector4;
  private readonly u: Record<string, IUniform> = { uLife: { value: 1 }, uDay: { value: 0 }, uLean: { value: new Vector4() } }; private wait = 0; private from = 1; private to = 1; private f = 1; private rate = 5; private readonly rng = makeRng(31);
  /** `lit`: uniforms of everything that stands in its light (Sand.u); its light is written into `uBlaze`: place in the picture's world, strength. */
  constructor(s: Shared, lit: Record<string, IUniform>) {
    this.blaze = lit.uBlaze!.value as Vector4; const u = { ...lit, ...this.u }, rng = makeRng(5), up = new Vector3(0, 1, 0), parts: Parameters<typeof gather>[0][number][] = [];
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + rng() * 0.2, r = 0.43 + rng() * 0.05, k = 0.085 + rng() * 0.05, g = new IcosahedronGeometry(1, 2); const p = g.attributes.position!; for (let j = 0; j < p.count; j++) { const x = p.getX(j), y = p.getY(j), z = p.getZ(j), w = 1 + 0.12 * Math.sin(x * 3 + i) + 0.1 * Math.sin(z * 4 + i * 2); p.setXYZ(j, x * w, y * w, z * w); } g.computeVertexNormals(); const tone = 0.8 + rng() * 0.45; parts.push({ g, m: new Matrix4().compose(new Vector3(Math.cos(a) * r, k * 0.42, Math.sin(a) * r), new Quaternion().setFromAxisAngle(up, rng() * 6), new Vector3(k * 1.25, k * 0.8, k)), c: [0.27 * tone, 0.198 * tone, 0.156 * tone], char: (y) => (y > 2 ? 1 : 0) }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.35 + rng() * 0.25, long = 0.5 + rng() * 0.16, thick = 0.032 + rng() * 0.014, g = new CylinderGeometry(thick * 0.86, thick * 1.12, long, 9, 5), lean = 0.86 + rng() * 0.2, dir = new Vector3(Math.cos(a) * Math.sin(lean), -Math.cos(lean), Math.sin(a) * Math.sin(lean)).normalize(), mid = new Vector3(0, 0.30, 0).addScaledVector(dir, long * 0.42); parts.push({ g, m: new Matrix4().compose(mid, new Quaternion().setFromUnitVectors(up, dir), new Vector3(1, 1, 1)), c: [0.40, 0.235, 0.125], char: (y) => (y < 0.02 ? Math.min(1, 0.55 - y * 5) : 0) }); }
    const solid = new Mesh(gather(parts), s.material(SOLID_VERTEX, SOLID_FRAGMENT, u)), plane = new PlaneGeometry(1, 1), see = { transparent: true, depthWrite: false, side: DoubleSide };
    const flame = new Mesh(plane, s.material(board('1.05', '.92', '.02'), FLAME, u, see)), smoke = new Mesh(plane, s.material(board('3.4', '4.6', '.5'), SMOKE, u, see)), halo = new Mesh(plane, s.material(board('4.6', '4.6', '-1.9'), HALO, u, { ...see, blending: AdditiveBlending })); smoke.renderOrder = 60; halo.renderOrder = 61; flame.renderOrder = 62;
    this.group.add(solid, flame, smoke, halo, sparks(s, u)); for (const c of this.group.children) c.frustumCulled = false;
  }
  /** No light any more. */
  out(): void { this.blaze.w = 0; }
  /** `x`, `y`, `z`: its place in the picture's world. `day` 0..1: how light it is. */
  update(dt: number, x: number, y: number, z: number, day: number, lean: number): void {
    this.wait -= Math.max(0, dt) * this.rate; if (this.wait <= 0) { this.wait += 1; this.from = this.to; this.to = 1 + (this.rng() - 0.5) * 0.24; this.rate = 3 + this.rng() * 4; } const k = 1 - Math.max(0, this.wait); this.f = this.from + (this.to - this.from) * k * k * (3 - 2 * k);
    this.group.position.set(x, y, z); this.u.uDay!.value = day; (this.u.uLean!.value as Vector4).set(lean, 0, 0, 0); this.blaze.set(x + 0.04 * Math.sin(this.f * 40), y + 0.34, z, this.f * (1.15 - 0.85 * day));
  }
}
function sparks(s: Shared, u: Record<string, IUniform>): Points {
  const tall = { value: 540 }, n = 26, seed = new Float32Array(n * 3), rng = makeRng(77); for (let i = 0; i < seed.length; i++) seed[i] = rng(); const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(seed, 3));
  const p = new Points(g, s.material(/* glsl */ `uniform vec2 uLean; uniform float uTall; out float vA; void main() { float life = 1.6 + 1.8 * position.x, c = uT / life + position.y * 7., a = fract(c), k = floor(c) + position.z * 90.; float r = hash(vec2(k, position.x * 31.)), q = hash(vec2(k * 1.7, position.y * 17.)); vec3 o = vec3((r - .5) * .22 + sin(a * 7. + r * 6.) * .10 * a + uLean.x * a * a * 1.2, .3 + a * (1.0 + 1.5 * q), (q - .5) * .22 + cos(a * 6. + q * 6.) * .10 * a); vec4 v = viewMatrix * (modelMatrix * vec4(o, 1.)); vA = smoothstep(0., .08, a) * smoothstep(1., .55, a) * step(.25, r); gl_Position = projectionMatrix * v; gl_PointSize = max(1.3, (.007 + .011 * q) * projectionMatrix[1][1] * uTall / -v.z) ; }`,
    /* glsl */ `in float vA; void main() { float r = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., .5, r) * vA; if (a < .01) discard; outColor = vec4(1.6, .62, .16, a); }`, { ...u, uTall: tall }, { transparent: true, depthWrite: false })); p.renderOrder = 63; p.onBeforeRender = (r) => { tall.value = (r.getRenderTarget()?.height ?? 1080) / 2; }; return p;
}
