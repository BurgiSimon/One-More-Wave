// Everything that shines or is only smoke: fires with their sparks and columns,
// lit windows, lamps, the turning beam, and the broken paths of light they lay on
// the water. One mesh, one draw call; every kind is a plate that turns to the eye.
// Hours: design/gdd/clock-and-light.md, rule 9.

import { CustomBlending, AddEquation, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, Mesh, OneFactor, OneMinusSrcAlphaFactor, type ShaderMaterial } from 'three';
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared } from '../gfx/shared.ts';

/** Kinds of light. Each says what `size`, `to` and `wide` mean for it. */
export const GLOW = { /** size: radius; number 1: a lamp that is seen from far away. toY and wide: over the ground at that height it comes up within so many metres, for the ground would cut it off in a line. */ halo: 0, /** size: height. */ flame: 1, /** size: height, wide: width at the top. */ smoke: 2, /** From here to `to`, `wide` there. */ beam: 3, /** size: how high it flies. */ spark: 4, /** The light stands at the place, `to` is where its water begins, `wide` how broad. */ path: 5 } as const;
const MOST = 160;

const VERTEX = /* glsl */ `
in vec4 aAt, aTo, aHow, aTint; // place, size; second place, width; kind, number, strength, share of the warm colours; colour
out vec2 vUv; out vec3 vP; flat out vec4 vHow; flat out vec3 vTint; flat out float vSize; out float vFar, vOver;
void main() {
  int kind = int(aHow.x + .5); vec2 q = position.xy; vec3 right = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), up = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y), at = aAt.xyz, p; float far = distance(at, uEye), size = aAt.w, pull = 0.; vec2 side = normalize(vec2(uEye.z - at.z, -(uEye.x - at.x)) + 1e-5); vUv = q; vOver = 1.;
  if (kind == 0) { size = max(size, far * mix(.009, .028, aHow.y)); p = at + (right * q.x + up * q.y) * size; pull = min(size * .5, 3.); if (aTo.w > 0.) { vec3 to = uEye - p; float l = length(to); vOver = (p.y + to.y / l * min(pull, l * .7) - aTo.y) / aTo.w; } }
  else if (kind == 1) { size = max(size, far * .0075); p = at + vec3(side.x, 0., side.y) * q.x * size * .62 + vec3(0., (q.y * .5 + .5) * size * 1.15 - .06 * size, 0.); pull = .4; }
  else if (kind == 2) { float f = q.y * .5 + .5; p = at + vec3(side.x, 0., side.y) * q.x * aTo.w * .5 + vec3(aTo.x * f * f, f * size, aTo.z * f * f); }
  else if (kind == 4) { float n = aHow.y, life = 1.5 + 1.9 * hash(vec2(n, 3.)), c = uT / life + n * .618, a = fract(c), k = floor(c); float r = hash(vec2(k, n * 3.1)), s = hash(vec2(k * 1.7, n + 9.)), dot_ = max(.035, far * .00115); vec3 o = vec3((r - .5) * .4 + sin(a * 6. + r * 6.) * .35 * a + a * a * .6, .5 + a * size * (.5 + s), (s - .5) * .4 + cos(a * 5. + s * 6.) * .35 * a + a * a * .9); p = at + o + (right * q.x + up * q.y) * dot_; vHow = aHow; vHow.z = aHow.z * smoothstep(0., .1, a) * smoothstep(1., .5, a) * step(.3, r); }
  else if (kind == 3) { vec3 d = aTo.xyz - at; float f = q.x * .5 + .5; vec3 m = at + d * f, s = normalize(cross(d, uEye - m)); vOver = mix(.7, aTo.w, f) + distance(m, uEye) * .0022; vUv.y = q.y * vOver; p = m + s * vUv.y; } /* it widens: how far off its middle is counted in metres, or one of its two triangles would end it in a hard line */
  else { vec3 foot = vec3(aTo.x, .25, aTo.z), low = vec3(uEye.x, .25, uEye.z); float high = max(uEye.y - .25, .5), l = distance(foot.xz, low.xz), start = min(high / (high + aAt.y) * distance(at.xz, low.xz) * .72, l * .8), f = q.y * .5 + .5, along_ = 1. / mix(1. / max(start, 2.), 1. / l, f); vec3 m = low + (foot - low) * (along_ / l); vOver = aTo.w * min(1., along_ / 20.) + along_ * .012; vUv.x = q.x * vOver; p = m + vec3(side.x, 0., side.y) * vUv.x; /* the nearer, the narrower: it leads to the eye */ pull = 1.5 + along_ * .10; vUv.y = f; }
  if (kind != 4) vHow = aHow; vTint = aTint.rgb; vSize = size; vP = p; vFar = far; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  if (pull > 0.) { vec3 to = uEye - p; float l = length(to); vec4 near = projectionMatrix * viewMatrix * vec4(p + to / l * min(pull, l * .7), 1.); gl_Position.z = near.z / near.w * gl_Position.w; }
}`;

const FRAGMENT = SKY_READ + /* glsl */ `
in vec2 vUv; in vec3 vP; flat in vec4 vHow; flat in vec3 vTint; flat in float vSize; in float vFar, vOver; uniform float uDay;
/** Inside of one tongue of fire: over 0; 1 in its heart. */
float tongue(vec2 p, float seed, float tall, float wide) { float y = p.y / tall; if (y < -.1 || y > 1.3) return -1.; float s = uT * 1.9 + seed * 9.; p.x += (.10 * sin(y * 5. - uT * 5.3 + seed * 4.) + .16 * (noise(vec2(y * 2.2 - s * 1.5, seed)) - .5)) * y * wide * 2.6; float w = wide * pow(sat(1. - y), .62) * smoothstep(-.10, .22, y) * (.86 + .28 * noise(vec2(y * 3.4 - s * 1.7, seed + 5.))); return (w - abs(p.x)) / wide; }
float thin(float d) { return 1. - .88 * (1. - exp(-pow(d / 900., 1.3))); }
void main() {
  int kind = int(vHow.x + .5); float a = 0., k = vHow.z; vec3 c = vec3(0.);
  if (kind == 0) { float r = length(vUv); if (r > 1.) discard; c = vTint * k * (pow(1. - r, 3.) * .55 + .9 * smoothstep(.10, .04, r)) * mix(smoothstep(-.60, -.10, vUv.y), 1., min(vHow.y * 4., 1.)) * smoothstep(0., 1., vOver) * thin(vFar); } /* a fire or a window has no light under it: the ground would cut it off in a line */
  else if (kind == 1) {
    vec2 p = vec2(vUv.x * .62, (vUv.y * .5 + .5) * 1.1 - .05); float big = .84 + .24 * noise(vec2(uT * 3.1, vHow.y)) + .10 * noise(vec2(uT * 6.7, 4.)), f = tongue(p, .3 + vHow.y, .86 * big, .24); f = max(f, tongue(p - vec2(-.19, 0.), 1.7, .5 * (.75 + .5 * noise(vec2(uT * 2.7, 9.))), .13)); f = max(f, tongue(p - vec2(.19, 0.), 2.9, .58 * (.7 + .55 * noise(vec2(uT * 2.3, 17.))), .14));
    float e = fwidth(f) + .015, solid = smoothstep(0., e, f); if (solid < .004) discard; vec3 rim = mix(vec3(1., .20, .035), vec3(.90, .085, .02), sat(p.y)), body = vec3(1.2, .40, .08), heart = vec3(1.7, 1., .36); c = mix(rim, body, smoothstep(.18, .18 + e, f)); c = mix(c, heart, smoothstep(.48, .48 + e, f - .2 * p.y)); a = solid; c *= a * mix(1., thin(vFar), .6); }
  else if (kind == 2) { // a thread that opens into a plume: warm where the light falls through it, grey-violet in itself
    float y = vUv.y * .5 + .5, x = vUv.x, t = uT * .055; float way = ((noise(vec2(y * 2.4 - t * 2.2, vHow.y + 7.)) - .5) * .62 + (noise(vec2(y * 6.1 - t * 6.1, vHow.y)) - .5) * .30) * smoothstep(0., .5, y), wide = .020 + .055 * sqrt(y) + .26 * y * y; wide = max(wide, vFar * .0034 / 13. * (.55 + .9 * y)); float puff = fbm(vec2((x - way) * 5., y * 15. - t * 15.)), u = (x - way) / wide, f = 1. - abs(u) + (puff - .5) * (.9 + 1.4 * y);
    a = smoothstep(.0, mix(.95, .45, smoothstep(.02, .3, y)), f) * mix(.5, 1., smoothstep(.03, .3, y)) * mix(1., .35 + 1.1 * noise(vec2(x * 9., y * 34. - t * 34.)), smoothstep(.3, .03, y)) * smoothstep(0., .012, y) * pow(sat(1. - y), .9) * mix(1., .55 + .6 * puff, y) * k; if (a < .004) discard; vec3 V = normalize(uEye - vP); float turn = dot(uKeyDir, vec3(V.z, 0., -V.x)), lit = smoothstep(-.35, .55, u * sign(turn) * .8 + (puff - .5) * 1.6), back = smoothstep(.2, .95, dot(-V, uKeyDir));
    c = mix(uFoamShade * .52 + vec3(.05, .025, .0), uFoamTint * vec3(1., .88, .74), lit * (.42 + .3 * back)) * (.45 * uAmbient + .42 * uKey.rgb * uKey.a + .12); c += vec3(1., .33, .08) * exp(-y * 26.) * .5 * (1. - uDay); vec3 to = uEye - vP; c = airy(c, to, 2200.); a = min(1., a * (1. + .5 * smoothstep(300., 800., vFar))); c *= a; }
  else if (kind == 3) { float f = vUv.x * .5 + .5, y = vUv.y / vOver, w = 1. - y * y; c = vTint * k * w * w * exp(-f * 4.6) * smoothstep(1., .55, f) * smoothstep(8., 70., distance(vP, uEye)) * (.8 + .4 * noise(vP.xz * .05 + uT * .1)); } /* it has no end: it thins out, and round the eye there is none */
  else if (kind == 4) { float r = length(vUv); c = vec3(1.7, .62, .15) * smoothstep(1., .3, r) * vHow.z * thin(vFar); }
  else { // many small lights that touch: each a dash lying on the water, longer near by, and the whole column leans to and fro with the swell
    float d = max(distance(vP.xz, uEye.xz), 1.), row = log(d) * 32., off = vUv.x / vOver, x = off + (noise(vec2(row * .30 - uT * .6, 3.)) - .5) * 1.1 + (noise(vec2(row * 1.1 + uT * .9, 9.)) - .5) * .5, near = 1. - smoothstep(.15, 1., abs(x)), g = noise(vec2(x * 1.7 + 7., row + uT * 1.3)) * .55 + noise(vec2(x * 3.6 + 30., row * 2.3 - uT * 1.9)) * .45;
    c = vTint * k * (near * near * .26 + smoothstep(.0, .16, g - .72 + .34 * near) * (.35 + .65 * near)) * smoothstep(1., .75, abs(off)) * smoothstep(0., .22, vUv.y) * (.35 + .65 * vUv.y) * thin(vFar); }
  outColor = vec4(c, a);
}`;

export class Glow {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; /** 0 night .. 1 day, for the smoke. */ readonly day = { value: 1 }; private readonly attrs: InstancedBufferAttribute[]; private count = 0; private ox = 0; private oz = 0;
  constructor(s: Shared) {
    const g = new InstancedBufferGeometry(), all = ['aAt', 'aTo', 'aHow', 'aTint']; g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.attrs = all.map((n) => { const a = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(n, a); return a; });
    this.mesh = new Mesh(g, s.material(VERTEX, FRAGMENT, { uDay: this.day }, { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 58;
  }
  /** Begins a new picture around the origin (ox, oz). */
  clear(ox: number, oz: number): void { this.count = 0; this.ox = ox; this.oz = oz; }
  /** Adds one light at a world place. */
  add(kind: number, x: number, y: number, z: number, size: number, strength: number, tint: readonly [number, number, number], seed = 0, toX = 0, toY = 0, toZ = 0, wide = 0, moves = false): void {
    if (strength <= 0.003 || this.count >= MOST) return; const i = this.count++, [at, to, how, col] = this.attrs as [InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute, InstancedBufferAttribute]; at.setXYZW(i, x - this.ox, y, z - this.oz, size); if (moves) to.setXYZW(i, toX, toY, toZ, wide); else to.setXYZW(i, toX - this.ox, toY, toZ - this.oz, wide); how.setXYZW(i, kind, seed, strength, 0); col.setXYZW(i, tint[0], tint[1], tint[2], 1);
  }
  /** Sends what was added to the graphics card. */
  send(): void { this.mesh.visible = this.count > 0; this.mesh.geometry.instanceCount = this.count; for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * 4); a.needsUpdate = this.count > 0; } }
}
