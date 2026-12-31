// The water in front of a shore: the low waves that form a few metres out and roll
// in, the white water that breathes at the foot of a rock, the last hand's breadth
// of water through which the sand shows, and the land that lies mirrored before
// itself. All of it is light and colour on the sheet of water; nothing moves it.
// The nearest island is measured once, a few rows in every picture: how far each
// place is from its water's edge, when the swell gets there, what stands on it.
// Design: art bible, sections 5 and 7. Numbers: data/shore.json.

import { ClampToEdgeWrapping, DataTexture, HalfFloatType, LinearFilter, RepeatWrapping, RGBAFormat, Vector4, WebGLRenderTarget, type ShaderMaterial, type WebGLRenderer } from 'three';
import data from '../../data/shore.json' with { type: 'json' };
import { clamp01, smooth } from '../core/math.ts';
import { shortest } from '../sea/field.ts';
import type { Ground, Isle } from '../sea/ground.ts';
import { ahead, passed, SWASH, works } from '../sea/runup.ts';
import type { Sea } from '../sea/sea.ts';
import { pass, passMaterial, type Shared, type Uniforms } from './shared.ts';

const S = data.survey, B = data.breaker, F = data.foot, M = data.mirror, n = (v: number): string => v.toFixed(4);
/** Cells along one side of the picture of an island. */ export const CELLS = S.cells;
/** Half the side of that picture, metres. */ export const reachOf = (i: Isle): number => Math.max(i.rx, i.rz) + S.room;

/** One island as the water before it knows it. */
export interface Survey { /** For every cell: metres to the water's edge, negative on land; how many lines of swell sooner or later than at the island's middle one passes the shore there; 0 rock .. 1 sand; how much the sea works at it. */ readonly shore: Float32Array; /** Height of the land, 0 rock and green .. 1 sand, and two that are empty. */ readonly land: Float32Array }
/** Measures an island, some rows of cells between two yields. */
export function* survey(i: Isle, sea: Sea): Generator<void, Survey, void> {
  const N = CELLS, R = reachOf(i), cell = (2 * R) / N, shore = new Float32Array(N * N * 4).fill(99), land = new Float32Array(N * N * 4), at = (k: number): number => (k + 0.5) * cell - R, high = (x: number, z: number): number => i.high(i.x + x, i.z + z), px: number[] = [], pz: number[] = [], pa: number[] = [], ps: number[] = [], pw: number[] = [];
  for (let j = 0; j < N; j++) { if (j && j % S.rows === 0) yield; for (let k = 0; k < N; k++) { const o = (j * N + k) * 4, y = high(at(k), at(j)); land[o] = Math.max(y, -3); land[o + 1] = y > -1 ? i.soft(i.x + at(k), i.z + at(j)) : 0; } } yield;
  // where the ground comes out of the water, between two cells of which one is dry
  const edge = (ax: number, az: number, bx: number, bz: number, dry: boolean): void => {
    let a = 0, b = 1; for (let q = 0; q < 6; q++) { const m = (a + b) / 2; if (high(ax + (bx - ax) * m, az + (bz - az) * m) > 0 === dry) a = m; else b = m; } const x = ax + (bx - ax) * a, z = az + (bz - az) * a, e = cell * 0.8, gx = high(x - e, z) - high(x + e, z), gz = high(x, z - e) - high(x, z + e);
    px.push(x); pz.push(z); pa.push(ahead(sea, i.x + x, i.z + z, i.z)); ps.push(i.soft(i.x + x, i.z + z) > 0.5 ? 1 : 0); pw.push(works(sea, i.x + x, i.z + z, gz / (Math.hypot(gx, gz) || 1)));
  };
  for (let j = 0; j < N - 1; j++) { if (j && j % (S.rows * 2) === 0) yield; for (let k = 0; k < N - 1; k++) { const o = (j * N + k) * 4, dry = land[o]! > 0; if (land[o + 4]! > 0 !== dry) edge(at(k), at(j), at(k + 1), at(j), dry); if (land[o + N * 4]! > 0 !== dry) edge(at(k), at(j), at(k), at(j + 1), dry); } } yield;
  // toward its ends a beach is less and less one, so that the surf thins out there and does not stop at a corner
  const sand = ps.map((_, p) => { let sum = 0, many = 0; for (let q = 0; q < px.length; q++) { const l = Math.hypot(px[q]! - px[p]!, pz[q]! - pz[p]!); if (l < S.ends) { const w = 1 - l / S.ends; sum += w * ps[q]!; many += w; } } return sum / many; }); yield;
  for (let j = 0; j < N; j++) { if (j && j % S.rows === 0) yield; const z = at(j); for (let k = 0; k < N; k++) { const x = at(k), o = (j * N + k) * 4; let near = 1e9, q = -1; for (let p = 0; p < px.length; p++) { const dx = px[p]! - x, dz = pz[p]! - z, d = dx * dx + dz * dz; if (d < near) { near = d; q = p; } } if (q < 0) continue; shore[o] = Math.sqrt(near) * (land[o]! > 0 ? -1 : 1); shore[o + 1] = pa[q]!; shore[o + 2] = sand[q]!; shore[o + 3] = pw[q]!; } }
  return { shore, land };
}

/** What the paint of the water needs of it. */
export const COAST = SWASH + /* glsl */ `
uniform sampler2D uShore, uMirror; uniform vec4 uIsle; uniform float uSwell, uAfloat; // the nearest island: its middle, 1 / the side of its picture, how much of all this is drawn; the lines of swell that have passed it; 1 where the eye looks from the sea, 0 from the beach
/** How far the shore is and what it is like (see Survey), 99 metres where there is none to speak of. */
vec4 shoreAt(vec2 p) { vec2 q = (p - uIsle.xy) * uIsle.z + .5; return uIsle.w > .004 && uBelow < .5 && max(abs(q.x - .5), abs(q.y - .5)) < .496 ? textureLod(uShore, q, 0.) : vec4(99., 0., 0., 0.); }
/** The low surf d metres before the edge of the water, px metres of it in one point of the picture, so that from far away it is one calm line and never dashes: how much foam; how fresh it is; the shade (less than 0) and the light on the small wave that carries it. */
vec3 surf(vec2 q, float d, vec4 sh, float px) {
  float sand = smoothstep(.35, .65, sh.z), open1 = smoothstep(.68, .97, sh.z), past = sh.y + uSwell, ragged = noise(q * .47 + 5.) - .5 + .5 * (noise(q * 1.7) - .5); vec3 o = vec3(0.);
  if (sand > .01) for (int i = 0; i < 3; i++) { // the tongue of the next line, the small one of this line, the long one of this line
    vec3 r = tongueAt(i == 0 ? -1. : 0., i == 1 ? 1. : 0., q, past); float to = -r.x; if (to > ${n(B.forms)} || to < -${n(B.stays)}) continue; float big = r.y / ${n(0.27)}, uneven = noise(q * .062 + r.z * 1.9), part = smoothstep(.12, .36, noise(q * .037 + r.z * 2.7 + 11.)) * open1; if (part < .01) continue; // never one line along the whole beach
    float s = d - ${n(B.speed)} * max(to, 0.) - .55 * ragged, breaks = smoothstep(0., 1.8, ${n(B.breaks)} - to - 3.2 * uneven), wide = mix(${n(B.wide[0]!)}, ${n(B.wide[1]!)}, smoothstep(5.5, -1., to)), stays = smoothstep(-${n(B.stays)}, -.6, to), much = mix(1., ${n(B.small)}, i == 1 ? 1. : 0.) * mix(.62, 1.1, smoothstep(.55, 1.05, big + .3 * sh.w));
    float foam = smoothstep(-.30 - .6 * px, .12 + .3 * px, s) * exp(-max(s - .25, 0.) / max(wide, 1.1 * px)) * breaks * stays * much * part; if (foam > o.x) { o.x = foam; o.y = breaks * smoothstep(1.1, .1, abs(s - .1)) * smoothstep(-2., .5, to); }
    float rises = part * smoothstep(${n(B.forms)}, ${n(B.breaks - 1)}, to) * smoothstep(-.6, .8, to); o.z += rises * (.55 * smoothstep(.3, 1.2, s) * smoothstep(4., 1.4, s) - smoothstep(.15, -.35, s) * smoothstep(-2.1, -.6, s));
  }
  if (sand < .99) { // at a rock the swell heaves, turns white and sinks back
    float t = fract(past) * PERIOD - 1.2 * noise(q * .13), heave = max(smoothstep(-1.2, .9, t) * exp(-max(t - .6, 0.) / ${n(F.ebbs)}), max(smoothstep(PERIOD - 1.2, PERIOD + .9, t), .55 * smoothstep(5.8, 7.4, t) * exp(-max(t - 7.2, 0.) / ${n(F.ebbs * 0.8)})));
    float wide = mix(${n(F.least)}, ${n(F.most)}, sh.w * heave) * (.35 + 1.5 * noise(q * .23 + 3.)) + .6 * heave, foam = smoothstep(wide, wide * .15 - .4, d - 1.3 * ragged) * mix(${n(F.still)}, ${n(F.much)}, heave * (.45 + .55 * sh.w)); o = mix(vec3(foam, heave * smoothstep(wide * .7, 0., d) * (.3 + .7 * sh.w), 0.), o, sand);
  }
  return o * vec3(${n(B.much)}, 1., 1.) * uIsle.w;
}
const vec3 UNDER = vec3(.62, .53, .37); // sand under a hand's breadth of water
/** The land as the water before it mirrors it in the direction r, for an eye at uEye that looks along ahead: colour, and how much of it there is. The ripples draw it out up and down far more than sideways. */
vec4 landAt(vec3 r, vec2 ahead) { float l = max(length(r.xz), 1e-3), up = ${n(M.drawn)} * max(r.y, 0.) / l; r.xz = mix(ahead * l / max(length(ahead), 1e-3), r.xz, ${n(M.sideways)}); return textureLod(uMirror, vec2(atan(r.z, r.x) / (2. * PI), sqrt(up / 1.3)), 0.); }
`;

/** The small picture of the mirrored land: across it the way round, upward how high one looks. For every way it goes over the heights of the island until the look meets the ground. Under a low sun land lies in the water in its own colours; by day hill and cliff lie there mostly as a deeper blue, and pale sand, where it is no darker than the water, only as clear water without the sky on it: warm on turquoise is mud; at night half as light as the land itself and half of it blue, so that lamps and fire stay the brightest thing there. */
const GLASS = /* glsl */ `
uniform sampler2D uLand; uniform vec4 uIsle;
const vec3 ROCK = vec3(.235, .165, .125), GREEN = vec3(.120, .200, .064), SAND = vec3(.80, .655, .43);
float high(vec2 q) { return textureLod(uLand, q, 0.).x; }
void main() {
  outColor = vec4(0.); float a = vUv.x * 2. * PI, up = vUv.y * vUv.y * 1.3, half1 = .5 / uIsle.z; vec2 dir = vec2(cos(a), sin(a)) + 1e-5, to = uIsle.xy - uEye.xz, u = (to - half1) / dir, v = (to + half1) / dir; float s0 = max(max(min(u.x, v.x), min(u.y, v.y)), 3.), s1 = min(max(u.x, v.x), max(u.y, v.y)), low = clamp(uEye.y, .6, 12.); if (s1 <= s0) return;
  float left = 1., day = smoothstep(${n(M.low[0]!)}, ${n(M.low[1]!)}, uSunDir.y), own = mix(mix(1., ${n(M.own)}, day), ${n(M.night.own)}, uNight); vec3 c = vec3(0.), clear = mix(uFace, uShallowTint, .5); const vec3 LUM = vec3(.2126, .7152, .0722);
  for (int i = 0; i < ${M.steps}; i++) {
    float k = (float(i) + .5) / ${M.steps}., s = mix(s0, s1, k * sqrt(k)), ray = s * up - low; vec2 q = (dir * s - to) * uIsle.z + .5, g = textureLod(uLand, q, 0.).xy; float on = smoothstep(.05, .5, g.x) * smoothstep(-.05 * s, .05 * s, g.x - ray) * step(-.6, ray); if (on < .01) continue;
    float e = 1.4 * uIsle.z * half1 * 2. / ${S.cells}.; vec3 nn = normalize(vec3(high(q - vec2(e, 0.)) - high(q + vec2(e, 0.)), 2. * e / uIsle.z, high(q - vec2(0., e)) - high(q + vec2(0., e)))); float l = dot(nn, uKeyDir), t = .35 * smoothstep(-.1, .1, l) + .40 * smoothstep(.3, .5, l);
    vec3 paint = mix(mix(ROCK, GREEN, smoothstep(.56, .70, nn.y)), SAND, smoothstep(.3, .7, g.y)); vec3 lit1 = paint * (.7 * uAmbient * (.8 + .2 * nn.y) + uKey.rgb * uKey.a * t); lit1 = mix(lit1, uHaze, .8 * (1. - exp(-pow(s / 900., 1.3)))); lit1 = mix(uDeep, lit1 * mix(${n(M.dark)}, 1., smoothstep(.3, .7, g.y)) * mix(1., ${n(M.night.light)}, uNight), own); c += mix(lit1, clear, day * smoothstep(.3, .7, g.y) * smoothstep(-.10, .02, dot(lit1, LUM) - dot(clear, LUM) + .06)) * on * left; left *= 1. - on; if (left < .03) break;
  }
  outColor = vec4(c, 1. - left);
}`;

/** Rounds to half floats, which every graphics card can smooth. */
export function half(a: Float32Array): Uint16Array {
  const f = new Float32Array(1), b = new Uint32Array(f.buffer);
  return Uint16Array.from(a, (v) => { f[0] = v; const x = b[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112, m = (x >>> 13) & 0x3ff; return e <= 0 ? s : s | (e << 10) | m; });
}
const picture = (a: Float32Array): DataTexture => { const t = new DataTexture(half(a), CELLS, CELLS, RGBAFormat, HalfFloatType); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; };

/** The nearest shore, for the water in front of it. */
export class Coast {
  readonly u: Uniforms; private readonly isles: readonly Isle[]; private readonly known = new Map<Isle, { shore: DataTexture; land: DataTexture }>(); private readonly glass: ShaderMaterial; private readonly seen: WebGLRenderTarget; private readonly r: WebGLRenderer;
  private here: Isle | null = null; private much = 0; private asks = 0; private afloat = true; private work: { isle: Isle; go: ReturnType<typeof survey> } | null = null;
  constructor(r: WebGLRenderer, s: Shared, ground: Ground) {
    this.r = r; this.isles = ground.islands; const none = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat); none.needsUpdate = true;
    this.seen = new WebGLRenderTarget(M.columns, M.rows, { type: HalfFloatType, format: RGBAFormat, wrapS: RepeatWrapping, wrapT: ClampToEdgeWrapping, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.u = { uShore: { value: none }, uMirror: { value: this.seen.texture }, uIsle: { value: new Vector4(0, 0, 1, 0) }, uSwell: { value: 0 }, uAfloat: { value: 1 } }; this.glass = passMaterial(s, GLASS, { uLand: { value: none }, uIsle: this.u.uIsle! });
  }
  /** Chooses the island nearest to (x, z) and goes on measuring it; (ox, oz) is the origin of the picture, `dt` the seconds since the last one. */
  update(sea: Sea, x: number, z: number, ox: number, oz: number, dt: number): void {
    let near: Isle | null = null, least = S.seen[0]!; for (const i of this.isles) { const d = Math.max(Math.abs(shortest(i.x - x)) - i.rx, Math.abs(shortest(i.z - z)) - i.rz); if (d < least) { least = d; near = i; } }
    if (near && !this.known.has(near)) this.measure(near, sea, least < S.at && this.here !== near);
    const known = near ? this.known.get(near) : undefined, first = !this.here || this.much <= 0.004; if (near !== this.here) { this.much = Math.max(0, this.much - dt / S.seconds); if (this.much <= 0 && known) { this.here = near; this.u.uShore!.value = known.shore; this.glass.uniforms.uLand!.value = known.land; if (first && least < S.at) this.much = 1; } } else if (known) this.much = Math.min(1, this.much + dt / S.seconds);
    const at = this.u.uIsle!.value as Vector4, i = this.here; if (!i) { at.w = 0; return; } const dx = shortest(i.x - x), dz = shortest(i.z - z), d = Math.max(Math.abs(dx) - i.rx, Math.abs(dz) - i.rz); at.set(x + dx - ox, z + dz - oz, 0.5 / reachOf(i), this.much * smooth(S.seen[0]!, S.seen[1]!, d)); this.u.uSwell!.value = passed(sea, i.z); this.u.uAfloat!.value = clamp01((this.u.uAfloat!.value as number) + (this.afloat ? dt : -dt) * 4);
  }
  private measure(isle: Isle, sea: Sea, now: boolean): void {
    if (this.work?.isle !== isle) this.work = { isle, go: survey(isle, sea) }; for (;;) { const s = this.work.go.next(); if (s.done) { this.known.set(isle, { shore: picture(s.value.shore), land: picture(s.value.land) }); this.work = null; return; } if (!now) return; }
  }
  /** Draws the mirrored land for the eye as it stands now, `x` and `z` in the world; not from the beach itself, where she looks out to sea (asked in every tenth picture: the heights leave garbage). */
  reflect(x: number, z: number): void { const i = this.here; if (!i || (this.u.uIsle!.value as Vector4).w <= 0.004) { this.asks = 0; return; } if (--this.asks < 0) { this.asks = 9; this.afloat = i.high(x, z) < 0.2; } if (this.afloat) pass(this.r, this.glass, this.seen); }
  dispose(): void { this.seen.dispose(); this.glass.dispose(); for (const k of this.known.values()) { k.shore.dispose(); k.land.dispose(); } }
}
