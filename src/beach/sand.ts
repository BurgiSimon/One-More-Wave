// The beach under her: pale sand in two or three flat tones, wet and shining
// where the water has been, a tongue of water with a torn white edge running up
// and back, footprints, the groove of the board, long shadows, the light of the
// fire. One mesh, one shader. Colours: art bible, sections 4 and 7.

import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, UnsignedByteType, Vector3, Vector4, type IUniform } from 'three';
import { clamp, smooth } from '../core/math.ts';
import { makeRng } from '../core/rng.ts';
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared } from '../gfx/shared.ts';
import { TONE } from '../places/tone.ts';
import type { World } from '../world/world.ts';
import { DOWN, PERIOD, TONGUES, UP } from '../sea/runup.ts';
import { sandAt, type Spot } from './spot.ts';

const RINGS = 44, SEGS = 64, /** The same for a small device. */ FEWER = [32, 40] as const, NEAR = 1.4, FAR = 80, PRINTS = 512, PRINT_M = 15;

/** Ways out from under the eye, radians to either side of where it looks in the end: what the picture shows then, how much of all lines go there, and as far as anything is seen while the eye turns. */
const SEEN = 0.65, SHARE = 0.6, ROUND = 1.9;
/** The way of line `t`, -1..1 across the fan: even and close where the eye rests, wide apart where it only passes. */
export const fan = (t: number): number => { const q = Math.abs(t); return Math.sign(t) * (q < SHARE ? (q / SHARE) * SEEN : SEEN + (ROUND - SEEN) * ((q - SHARE) / (1 - SHARE)) ** 1.35); };

/** Tufts of grass: only their feet and a streak of shadow. */
export const FEET = 9;
/** What stands in the light: thick lines, from a to b with a radius. Hers and the board's, filled by `Sand.set`; the last is the trunk's (growth.ts). */
export const BLOCKERS = 8;
/** Light of the fire on something at p, with the shadows of her and the board in it. */
export const WARM = /* glsl */ `
uniform vec4 uBlaze; // place in the picture's world, strength
uniform vec4 uBlockA[${BLOCKERS}]; uniform vec3 uBlockB[${BLOCKERS}];
/** How much of a light along l reaches p past everything that stands there; far: how far away the light is. */
float past(vec3 p, vec3 l, float far, float soft) {
  float o = 1.; for (int i = 0; i < ${BLOCKERS}; i++) {
    vec3 a = uBlockA[i].xyz - p, u = uBlockB[i] - uBlockA[i].xyz; float uu = dot(u, u), ul = dot(u, l), au = dot(a, u), al = dot(a, l), k = uu - ul * ul, s = clamp((ul * al - au) / max(k, 1e-4), 0., 1.); float t = dot(a + u * s, l); if (t < .02 || t > far) continue;
    float d = length(a + u * s - l * t) - uBlockA[i].w; o = min(o, smoothstep(-.35, .65, d / (.03 + soft * t)));
  } return o;
}
/** Warm light of the fire at p with normal n. */
vec3 warm(vec3 p, vec3 n) { vec3 l = uBlaze.xyz - p; float d = length(l); l /= d; float w = uBlaze.w / (1. + d * d * .62); float lit = sat(dot(n, l) * 1.6 + .25); return vec3(1., .33, .075) * w * lit; }
`;

const VERTEX = /* glsl */ `
in vec3 aNormal; out vec3 vP, vN, vL; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = aNormal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAGMENT = /* glsl */ `
in vec3 vP, vN, vL; uniform sampler2D uPrints; uniform vec4 uPrintAt; uniform vec4 uShore; uniform vec3 uCrest; uniform vec4 uFeet[${FEET}]; // shore: way out (x, z), way along; crest: seconds since the last, number of its line, 1 when the lens is calm
${SKY_READ}${WARM}${TONE}
float tongue(float t) { return t < 0. || t > ${(UP + DOWN).toFixed(2)} ? 0. : t < ${UP.toFixed(2)} ? sin(t / ${UP.toFixed(2)} * PI * .5) : pow(cos((t - ${UP.toFixed(2)}) / ${DOWN.toFixed(2)} * PI * .5), 2.); }
/** Height one tongue reaches here, how old it is, and the highest it came. */
vec3 reach(float at, float high, float id, float along) {
  float lag = 1.1 * noise(vec2(along * .11, id * 3.7)), t = uCrest.x - at - lag, big = high * (.62 + .55 * noise(vec2(along * .22, id * 5.3)) + .10 * noise(vec2(along * .9, id * 7.1))); return vec3(big * tongue(t), t, big);
}
float strands(vec2 p) { p += .35 * vec2(noise(p * 1.3), noise(p * 1.3 + 40.)); float a = abs(noise(p * 2.1) - .5), b = abs(noise(p * 4.3 + 13.) - .5); return max(1. - a * 9., .8 - b * 9.); }
void main() {
  vec3 toEye = uEye - vP; float dist = length(toEye); vec3 V = toEye / dist; vec2 q = vL.xz; float h = vL.y, along = dot(q, uShore.zw), out_ = dot(q, uShore.xy), px = dist * .0012;
  // water on the sand: the highest of the tongues that are here now, and the mark they left
  float F = 0., mark = .10, age = 9., left = 0.; float line = uCrest.y;
  for (int i = 0; i < 4; i++) { float first = i < 2 ? 0. : 1.; bool small = i == 1 || i == 3; vec3 r = reach((small ? ${TONGUES[1].at.toFixed(2)} : 0.) - first * ${PERIOD.toFixed(3)}, small ? ${TONGUES[1].high.toFixed(3)} : ${TONGUES[0].high.toFixed(3)}, (line - first) * 2. + (small ? 1. : 0.), along); if (r.x > F) { F = r.x; age = r.y; } if (r.y > 0.) { float dry = exp(-max(0., r.y - ${UP.toFixed(2)}) / 7.); mark = max(mark, r.y < ${UP.toFixed(2)} ? r.x : r.z * (.55 + .45 * dry)); left = max(left, r.z * step(${UP.toFixed(2)}, r.y) * dry); } }
  float slope = max(.05, length(vN.xz) / max(vN.y, .3)), behind = (F - h) / slope, film = smoothstep(-.01, .02 + px * 4., behind); // metres of water behind the running edge
  float wet = max(film, smoothstep(-.03, .035, mark - h + .02 * (noise(q * 1.7) - .5)));
  // the shape of the sand
  vec4 pr = texture(uPrints, (q - uPrintAt.xy) / uPrintAt.z + .5); float dry = 1. - wet, near = smoothstep(26., 5., dist); vec3 n = normalize(vN);
  vec2 rip = vec2(0.); if (near > .01) { float bend = noise(q * .5) * 2.2 + noise(q * 1.9) * .5, w = (out_ * .82 + along * .57) * 38. + bend * 6.; float patchy = smoothstep(.46, .66, noise(q * .42 + 8.)); rip = (uShore.xy * .82 + uShore.zw * .57) * cos(w) * .22 * patchy * smoothstep(11., 4., dist); vec2 e = vec2(.08, 0.); float b0 = noise(q * 2.3); rip += vec2(noise((q + e.xy) * 2.3) - b0, noise((q + e.yx) * 2.3) - b0) * .55; rip *= dry; }
  vec2 dent = (pr.rg - .5) * 2.4 * (1. - .75 * film) * step(abs(q.x - uPrintAt.x), uPrintAt.z * .495) * step(abs(q.y - uPrintAt.y), uPrintAt.z * .495); n = normalize(n + vec3(rip.x * near + dent.x, 0., rip.y * near + dent.y));
  float nl = dot(n, uKeyDir), low = smoothstep(.02, .16, uKeyDir.y), t = .35 * smoothstep(-.06, .10, nl) + .40 * smoothstep(.30, .46, nl);
  float shut = 1.; if (length(q) < 24.) shut = past(vP + vec3(0., .01, 0.), uKeyDir, 99., .035);
  if (dist < 40.) { vec2 k = normalize(uKeyDir.xz + 1e-5); float flat_ = length(uKeyDir.xz) / max(uKeyDir.y, .06); for (int i = 0; i < ${FEET}; i++) { vec4 o = uFeet[i]; vec2 d = q - o.xy; float a = -dot(d, k), b = dot(d, vec2(-k.y, k.x)), len = o.w * flat_, f = a / len; float blades = .55 + .6 * noise(vec2(b * 24. + float(i) * 9., f * 1.5)); shut = min(shut, 1. - sat(blades) * smoothstep(1., .75, abs(b) / (o.z * (1. + .5 * f))) * smoothstep(-.05, .02, a) * smoothstep(1., .3, f)); shut = min(shut, .35 + .65 * smoothstep(.5, 1.25, length(d) / o.z)); } }
  vec3 sand = SAND * mix(1., .92, smoothstep(.35, .7, fbm(q * .21 + 4.))); sand *= 1. - .10 * smoothstep(.58, .66, noise(q * 1.1 + 31.)) * near; sand *= 1. + .16 * (hash(floor(vL.xz * 70.)) - .5) * smoothstep(9., 3., dist);
  sand *= mix(1., .42, pr.b); vec3 ground = mix(sand, sand * vec3(.50, .47, .50), wet); vec3 L = uKey.rgb * uKey.a * mix(1., .82, smoothstep(.2, .75, uKeyDir.y)); vec3 c = ground * (.7 * uAmbient + L * shut * (t * 1.12 + (1. - wet * .6) * .42 * pow(sat(dot(-V, normalize(uKeyDir * vec3(1., .3, 1.)))), 5.) * smoothstep(.5, .1, uKeyDir.y)));
  c = dusk(c);
  // the fire
  vec3 toFire = uBlaze.xyz - vP; float far = length(toFire); if (uBlaze.w > .01 && far < 14.) c += ground * warm(vP, n) * past(vP + vec3(0., .01, 0.), toFire / far, far - .3, .10) * 2.6;
  // what lies on it shines
  float ripple = film * near; vec3 m = normalize(vec3((noise(q * 7. + uT * .9) - .5) * .05 * ripple, 1., (noise(q * 7. + 50. - uT * .8) - .5) * .05 * ripple) + vec3(dent.x, 0., dent.y) * .12); float cosV = sat(dot(m, V)), fres = .03 + .97 * pow(1. - cosV, 4.2); vec3 R = reflect(-V, m); R.y = abs(R.y);
  float shine = max(film, wet * smoothstep(.045, -.02, h - mark + .03) * .8) * smoothstep(0., .25, wet); vec3 sky = skyAt(R, 1.5); float hit = dot(R, uKeyDir); sky += uKey.rgb * uKey.a * uShown * (smoothstep(.9988, .9996, hit) * 2.2 + .30 * pow(sat(hit), 260.) + .12 * pow(sat(hit), 24.));
  vec3 fireSeen = vec3(uBlaze.x, vP.y - (uBlaze.y - vP.y), uBlaze.z); vec3 tw = normalize(vec3(uBlaze.x, uBlaze.y + .1, uBlaze.z) - vP); sky += vec3(1., .33, .07) * uBlaze.w * .9 * pow(sat(dot(normalize(vec3(R.x, R.y * .35, R.z)), normalize(vec3(tw.x, tw.y * .35, tw.z)))), 420.);
  float deep = sat((F - h) * 5.) * film; c = mix(c, uShallowTint * (.7 * uAmbient + L * .55) * .9, deep * .55); c = mix(c, sky, fres * shine);
  // the torn white edge
  float young = smoothstep(${(UP + DOWN).toFixed(1)}, 1.5, age), edge = smoothstep(.0, .02, behind) * smoothstep(.12 + .30 * young * noise(q * 2.3) + px * 6., .05, behind), web = smoothstep(.25, .5 + px * 9., strands(q * 1.15 + uShore.xy * out_ * -.35) - .9 * smoothstep(.1, 1.9 + 1.4 * young, behind) + .25 * young) * film * (.35 + .65 * young);
  float dregs = smoothstep(.012, .002, abs(h - left - .006 * noise(q * 3.))) * smoothstep(.45, .6, noise(q * 3.1)) * .5 * (1. - film) * step(.01, left); float seam = smoothstep(.055, .0, h + .02 * noise(q * 2.)) * smoothstep(.3, .62, strands(q * .9 - uT * .05) + .5);
  float white = sat(max(max(edge, web * .85), max(dregs, seam * .9))); vec3 foam = mix(uFoamShade, uFoamTint, .30 + .62 * smoothstep(.0, .35, t * shut) + .2 * edge); foam += warm(vP, n) * .5; c = mix(c, max(foam, c * .9), white);
  outColor = vec4(airy(c, toEye, 900.), 1.);
}`;

/** Where her body is while she sits, for shadows: along her view, up, to her right; radius. */
const HERS: readonly (readonly [readonly [number, number, number], readonly [number, number, number], number])[] = [[[0, 0.14, 0], [0.02, 0.6, 0], 0.15], [[0.08, 0.86, -0.1], [0.08, 0.86, 0.1], 0.13], [[0, 0.14, -0.12], [0.4, 0.46, -0.13], 0.075], [[0, 0.14, 0.12], [0.4, 0.46, 0.13], 0.075], [[0.4, 0.46, -0.13], [0.6, 0.06, -0.12], 0.055], [[0.4, 0.46, 0.13], [0.6, 0.06, 0.12], 0.055]];

export class Sand {
  readonly mesh: Mesh; /** Shared with everything that stands here. */ readonly u: Record<string, IUniform>;
  private readonly at = new Vector3(); private readonly a = Array.from({ length: BLOCKERS }, () => new Vector4()); private readonly b = Array.from({ length: BLOCKERS }, () => new Vector3()); private readonly la = this.a.slice(1).map((v) => v.clone()); private readonly lb = this.b.slice(1).map((v) => v.clone());
  private readonly dents: Uint8Array; private readonly map: DataTexture; private readonly pos: Float32Array; private readonly nor: Float32Array; private readonly rings: number; private readonly segs: number;
  constructor(s: Shared, small = false) {
    const [R, S] = small ? FEWER : [RINGS, SEGS], n = (R + 1) * (S + 1); this.rings = R; this.segs = S; this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); const index = new Uint16Array(R * S * 6); let k = 0; for (let i = 0; i < R; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; index.set([a, a + 1, b, a + 1, b + 1, b], k); k += 6; }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(this.pos, 3)); g.setAttribute('aNormal', new BufferAttribute(this.nor, 3)); g.setIndex(new BufferAttribute(index, 1));
    this.dents = new Uint8Array(PRINTS * PRINTS * 4); this.map = new DataTexture(this.dents, PRINTS, PRINTS, RGBAFormat, UnsignedByteType); this.map.magFilter = LinearFilter; this.map.minFilter = LinearMipmapLinearFilter; this.map.generateMipmaps = true; this.map.anisotropy = 4;
    this.u = { uPrints: { value: this.map }, uPrintAt: { value: new Vector4(0, 0, PRINT_M, 0) }, uShore: { value: new Vector4() }, uCrest: { value: new Vector3() }, uBlaze: (s.u as Record<string, IUniform>).uFire ?? { value: new Vector4(0, -9, 0, 0) }, uBlockA: { value: this.a }, uBlockB: { value: this.b }, uUp: { value: 10 }, uFeet: { value: Array.from({ length: FEET }, () => new Vector4(0, 999, 1, 1)) } };
    this.mesh = new Mesh(g, s.material(VERTEX, FRAGMENT, this.u)); this.mesh.frustumCulled = false;
  }
  /** Begins to shape the sand for one evening; `work` does it, a little in every picture. Places are kept relative to where she sits. */
  set(w: World, s: Spot, eye: { x: number; z: number }, groove: { x: number; z: number }): void { this.task = this.shape(w, s, { x: eye.x, z: eye.z }, groove); }
  /** Goes on shaping for `ms` milliseconds; false when nothing is left to do. */
  work(ms: number): boolean { const end = performance.now() + ms; while (this.task) { if (this.task.next().done) this.task = null; else if (performance.now() > end) return true; } return false; }
  private task: Generator<void> | null = null;
  private *shape(w: World, s: Spot, eye: { x: number; z: number }, groove: { x: number; z: number }): Generator<void> {
    const { seat, view } = s, { pos, nor, rings: R, segs: S } = this, high = (x: number, z: number): number => sandAt(w, x, z); let k = 0;
    for (let i = 0; i <= R; i++) { const r = NEAR * (FAR / NEAR) ** (i / R), sink = 0.9 * smooth(55, FAR, r); for (let j = 0; j <= S; j++, k += 3) { const a = view + fan((j / S) * 2 - 1), x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r, h = high(x, z), e = Math.max(0.12, r * 0.04); pos[k] = x - seat.x; pos[k + 1] = h - sink; pos[k + 2] = z - seat.z; const nx = (high(x - e, z) - high(x + e, z)) / (2 * e), nz = (high(x, z - e) - high(x, z + e)) / (2 * e), l = Math.hypot(nx, 1, nz); nor[k] = nx / l; nor[k + 1] = 1 / l; nor[k + 2] = nz / l; } yield; }
    const g = this.mesh.geometry; g.attributes.position!.needsUpdate = g.attributes.aNormal!.needsUpdate = true; (this.u.uShore!.value as Vector4).set(Math.cos(s.out), Math.sin(s.out), -Math.sin(s.out), Math.cos(s.out)); this.block(s); yield* this.tread(s, groove);
  }
  private block(s: Spot): void {
    const { seat, board } = s, c = Math.cos(seat.yaw), z = Math.sin(seat.yaw), put = (p: readonly [number, number, number], o: { set(x: number, y: number, z: number): unknown }): void => { o.set(c * p[0] - z * p[2], seat.y + p[1], z * p[0] + c * p[2]); };
    HERS.forEach(([a, b, r], i) => { const v = new Vector3(); put(a, v); this.la[i]!.set(v.x, v.y, v.z, r); put(b, v); this.lb[i]!.copy(v); }); const right = board.yaw + Math.PI / 2, lean = Math.sin(board.lean) * 2, x = board.x - seat.x, y = board.z - seat.z; this.la[6]!.set(x, board.y, y, 0.2); this.lb[6]!.set(x + Math.cos(right) * lean, board.y + 1.9, y + Math.sin(right) * lean);
  }
  /** Footprints from where the board came to rest, its groove, the trampled place, the hole of the fire. */
  private *tread(s: Spot, groove: { x: number; z: number }): Generator<void> {
    const N = PRINTS, M = PRINT_M, high = new Float32Array(N * N), dark = new Float32Array(N * N), { seat, fire, board, out } = s, rng = makeRng(Math.round(seat.x * 7 + seat.z * 13) & 0xffff), ox = Math.cos(out), oz = Math.sin(out); (this.u.uPrintAt!.value as Vector4).set(ox * 1.5, oz * 1.5, M, 0); const cx = ox * 1.5, cz = oz * 1.5;
    /** Presses an oval into the sand, with a rim around it. */
    const stamp = (x: number, z: number, long: number, wide: number, a: number, deep: number, soot = 0, rim = 0.35): void => { const c = Math.cos(a), t = Math.sin(a), reach = Math.max(long, wide) * 1.9, i0 = Math.max(1, Math.floor(((x - reach - cx) / M + 0.5) * N)), i1 = Math.min(N - 2, Math.ceil(((x + reach - cx) / M + 0.5) * N)), j0 = Math.max(1, Math.floor(((z - reach - cz) / M + 0.5) * N)), j1 = Math.min(N - 2, Math.ceil(((z + reach - cz) / M + 0.5) * N)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = ((i + 0.5) / N - 0.5) * M + cx - x, dz = ((j + 0.5) / N - 0.5) * M + cz - z, r = Math.hypot((dx * c + dz * t) / long, (dz * c - dx * t) / wide), o = j * N + i; high[o]! += deep * (-smooth(1.05, 0.55, r) + rim * smooth(0.8, 1.15, r) * smooth(1.85, 1.2, r)); dark[o] = Math.max(dark[o]!, soot * smooth(1.25, 0.5, r)); } };
    /** Steps of bare feet from a to b. */
    const walk = (ax: number, az: number, bx: number, bz: number, bend: number): void => { const l = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(l / 0.52)), ux = (bx - ax) / l, uz = (bz - az) / l; for (let i = 0; i <= n; i++) { const f = i / n, sway = Math.sin(f * Math.PI) * bend, side = i % 2 ? 1 : -1, dir = Math.atan2(uz, ux) + Math.cos(f * Math.PI) * bend * 0.6 + (rng() - 0.5) * 0.24, x = ax + ux * l * f - uz * (sway + side * 0.1), z = az + uz * l * f + ux * (sway + side * 0.1); stamp(x + Math.cos(dir) * 0.055, z + Math.sin(dir) * 0.055, 0.075, 0.05, dir, 0.024); stamp(x - Math.cos(dir) * 0.06, z - Math.sin(dir) * 0.06, 0.05, 0.04, dir, 0.03); } };
    const gx = groove.x - seat.x, gz = groove.z - seat.z, lx = clamp(gx, -5, 5), lz = clamp(gz, -5, 5), bx = board.x - seat.x, bz = board.z - seat.z, fx = fire.x - seat.x, fz = fire.z - seat.z; // the board is dragged from the water to where it stands
    const wx = bx + ox * 6.5 - oz * 1.2, wz = bz + oz * 6.5 + ox * 1.2; for (let i = 0; i < 70; i++) { if (i % 12 === 0) yield; const f = i / 69, w = Math.sin(f * Math.PI) * 0.35, x = bx + (wx - bx) * f - oz * w, z = bz + (wz - bz) * f + ox * w; stamp(x, z, 0.12, 0.1, 0, 0.016, 0, 0.25); }
    walk(wx - oz * 0.5, wz + ox * 0.5, bx + ox * 0.5 - oz * 0.35, bz + oz * 0.5 + ox * 0.35, 0.25); yield; walk(bx, bz + 0.3, 0.1, 0, -0.3); walk(fx * 0.3, fz * 0.3, fx * 2.6 + ox * 1.2, fz * 2.6 + oz * 1.2, 0.3); walk(lx - ox * 2, lz - oz * 2, lx + ox * 1.5, lz + oz * 1.5, 0.1); yield;
    stamp(0, 0, 0.42, 0.34, seat.yaw, 0.05, 0, 0.5); stamp(fx, fz, 0.46, 0.44, 0, 0.09, 0.9, 0.5); stamp(bx, bz, 0.3, 0.26, 0, -0.07, 0.12, 0); for (let i = 0; i < 26; i++) { const a = rng() * 6.283, r = 0.5 + rng() * 1.5; stamp(Math.cos(a) * r, Math.sin(a) * r, 0.1 + rng() * 0.12, 0.07 + rng() * 0.07, rng() * 3, 0.012 + 0.01 * rng()); }
    yield; const cell = M / N, d = this.dents; for (let j = 0; j < N; j++) { if (j % 16 === 0) yield; for (let i = 0; i < N; i++) { const o = j * N + i, p = o * 4, x = i && i < N - 1 ? (high[o - 1]! - high[o + 1]!) / (2 * cell) : 0, z = j && j < N - 1 ? (high[o - N]! - high[o + N]!) / (2 * cell) : 0; d[p] = clamp((x / 2.4 + 0.5) * 255, 0, 255); d[p + 1] = clamp((z / 2.4 + 0.5) * 255, 0, 255); d[p + 2] = clamp(dark[o]! * 255, 0, 255); d[p + 3] = 255; } } this.map.needsUpdate = true;
  }
  /** `x`, `z`: where she sits, in the picture's world; `up`: height of the sun, degrees. */
  update(x: number, z: number, crest: { t: number; line: number }, up: number): void {
    this.u.uUp!.value = up; this.at.set(x, 0, z); this.mesh.position.copy(this.at); (this.u.uCrest!.value as Vector3).set(crest.t, crest.line % 512, 0); for (let i = 0; i < this.la.length; i++) { const a = this.la[i]!, b = this.lb[i]!; this.a[i]!.set(a.x + x, a.y, a.z + z, a.w); this.b[i]!.set(b.x + x, b.y, b.z + z); }
  }
}
