// The sheet of water her rail throws: it leaves the edge of the board, opens like
// a fan, hangs, catches the light and falls. How big it is says what the turn was
// worth, so the player reads the load rule from the water (design/gdd/riding.md).
//
// The fan remembers. Every forty-fifth of a second the rail leaves a column: a
// place, a moment, and how fast the slowest and the quickest water of it flew. The
// graphics card works out where each has got to, and draws it as a few torn tufts
// of drops that face the eye: a sheet of triangles would fold and shine like film.
// Nothing in a column ever changes again, so no tuft jumps while it hangs and falls.

import { BufferAttribute, BufferGeometry, DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import type { Board } from '../../ride/board.ts';
import { clamp01, damp, lerp, smooth } from '../../core/math.ts';
import { noise1 } from '../../core/rng.ts';
import { CELERITY } from '../../sea/sea.ts';
import { SPRAY_LIGHT } from './look.ts';
import { SPRAY } from './thrower.ts';

const S = SPRAY.fan, TEXELS = 4;
/** Columns a second, how many are kept, and tufts in each from the slowest water to the quickest. */
export const RATE = 45, COLUMNS = 64, ROWS = 6;
/** What one column is made of, as it is handed to the shader: where and when it left; how fast the slow water flew, and how much of it there is; what the quick water has more, and its place along the sheet; which way the water it left was facing, and whether it was thrown off the lip. */
const COLUMN = TEXELS * 4;

export class Fan {
  readonly geometry = new BufferGeometry(); readonly data = new Float32Array(COLUMNS * COLUMN); readonly texture = new DataTexture(this.data, TEXELS, COLUMNS, RGBAFormat, FloatType);
  /** Its own clock, seconds. */ now = 0; /** The most water any column still in the air holds. */ most = 0;
  private due = 0; private along = 0; private k = 0; private burst = 0; private hard = 0; private readonly live = new Float32Array(COLUMN); private readonly was = new Float32Array(COLUMN); private ready = false; private side = 0;
  constructor() {
    const at: number[] = [], index: number[] = []; for (let c = COLUMNS - 1; c >= 0; c--) for (let r = 0; r < ROWS; r++) { const o = at.length / 3; for (let i = 0; i < 4; i++) at.push(c, r, i); index.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); this.geometry.setIndex(index); this.texture.minFilter = this.texture.magFilter = NearestFilter;
    for (let c = 0; c < COLUMNS; c++) this.data[c * COLUMN + 3] = -99;
  }
  /** A burst off the lip: for a moment the whole sheet goes up. `hard` 0..1. */
  lip(hard: number): void { this.burst = S.lip[2]!; this.hard = hard; }
  /** Nothing is thrown: the sheet in the air falls on alone. */
  rest(): void { this.k = 0; this.burst = 0; }

  /** Lets `dt` pass; the board throws `press` 0..1 to the side it skids to. `ox, oz`: the origin of the picture. */
  update(dt: number, b: Board, press: number, ox: number, oz: number, much: number): void {
    this.now += dt; if (this.now > 128) { this.now -= 128; for (let c = 0; c < COLUMNS; c++) this.data[c * COLUMN + 3]! -= 128; this.was[3]! -= 128; }
    const riding = b.mode === 'ride' || (b.mode === 'air' && this.burst > 0); this.burst = Math.max(0, this.burst - dt); const left = this.burst / S.lip[2]!, up = left ** 0.6 * smooth(1, 0.8, left) * this.hard;
    this.k = riding ? Math.max(damp(this.k, press, press > this.k ? 16 : 9, dt), up * S.lip[1]!) : 0; this.set(b, this.k * much, up, ox, oz);
    const l = this.live, w = this.was, flip = b.railSide !== this.side, jump = !this.ready || Math.hypot(l[0]! - w[0]!, l[2]! - w[2]!) > 3 + 30 * dt; this.side = b.railSide;
    if (jump || flip) { if (this.ready) { this.push(); this.data.set(w, COLUMN); this.data[COLUMN + 7] = 0; } this.k = 0; l[7] = 0; w.set(l); this.ready = true; this.due = 0; } // the old sheet ends where it was, a new one begins from nothing: no water hangs between the two rails
    this.due += dt * RATE; const n = Math.min(COLUMNS, Math.floor(this.due)), rest = this.due - n; // the columns fall due inside the step, wherever the board was then
    for (let i = 0; i < n; i++) { const f = Math.min(1, 1 - (rest + n - 1 - i) / Math.max(1e-6, dt * RATE)); this.push(); for (let j = 0; j < COLUMN; j++) this.data[COLUMN + j] = lerp(w[j]!, l[j]!, f); }
    this.due = rest; this.data.set(l, 0); w.set(l); this.texture.needsUpdate = true; this.most = 0; for (let c = 0; c < COLUMNS; c++) if (this.now - this.data[c * COLUMN + 3]! < S.life) this.most = Math.max(this.most, this.data[c * COLUMN + 7]!);
  }
  /** Makes room for a new column behind the living one. */
  private push(): void { this.data.copyWithin(COLUMN * 2, COLUMN, (COLUMNS - 1) * COLUMN); }
  /** The origin of the picture jumped. */
  shift(dx: number, dz: number): void { for (let c = 0; c < COLUMNS; c++) { this.data[c * COLUMN]! -= dx; this.data[c * COLUMN + 2]! -= dz; } this.was[0]! -= dx; this.was[2]! -= dz; }

  /** What leaves the rail now. */
  private set(b: Board, k: number, lip: number, ox: number, oz: number): void {
    const { nose: q, up: u, v, u: over } = b, l = this.live, side = b.railSide, rx = (q.y * u.z - q.z * u.y) * side, ry = (q.z * u.x - q.x * u.z) * side, rz = (q.x * u.y - q.y * u.x) * side, size = Math.min(1.25, k), out = lerp(S.out[0]!, S.out[1]!, size) * (1 - 0.45 * lip), high = lerp(lerp(S.up[0]!, S.up[1]!, size ** 1.2), S.lip[0]!, lip), uneven = 0.82 + 0.30 * noise1(this.along * 0.8, 41) + 0.14 * noise1(this.along * 2.9, 42);
    this.along += Math.hypot(over.x, over.y, over.z) * (this.now - (this.was[3] || this.now)); const at = lerp(S.at, -0.85, lip);
    l[0] = b.p.x - ox + q.x * at + rx * 0.24; l[1] = b.p.y + q.y * at + ry * 0.24; l[2] = b.p.z - oz + q.z * at + rz * 0.24; l[3] = this.now;
    // up: half off the board's deck, half to the sky, so that on the steep wall it still stands up against the light
    const wx = u.x * 0.5, wy = u.y * 0.5 + 0.5, wz = u.z * 0.5, off = 0.45 * out, keep = lerp(S.keep[0]!, S.keep[0]! * 0.7, lip); // the water of the wave is on its way already, and the sheet keeps a part of the board's
    l[4] = v.x - over.x + over.x * keep + rx * 0.5 + u.x * 0.8; l[5] = (v.y - over.y) * 0.8 + over.y * keep * 0.5 + 0.2 + u.y * 0.8; l[6] = v.z - over.z + over.z * keep + rz * 0.5 + u.z * 0.8; l[7] = k * smooth(0.02, 0.2, k);
    const less = S.keep[1]! - S.keep[0]!; l[8] = over.x * less + rx * out + u.x * off + wx * high * uneven; l[9] = over.y * less * 0.5 + ry * out * 0.6 + u.y * off * 0.5 + wy * high * uneven; l[10] = over.z * less + rz * out + u.z * off + wz * high * uneven; l[11] = this.along;
    const { n } = b.o; l[12] = n.x; l[13] = n.y; l[14] = n.z; l[15] = clamp01(lip); // the slope of the water it left: the wave rolls on under the sheet and takes it back
  }
}

/** Each corner knows its column, its tuft and which corner it is; all else is read from the memory of the rail. */
export const FAN_VERTEX = SPRAY_LIGHT + /* glsl */ `
uniform sampler2D uPast, uWeave; uniform float uFanNow; uniform vec4 uFan; uniform vec2 uWind, uNearFade; // uFan: seconds it lasts, drag, how solid
out vec4 vAt, vHow; out vec3 vLight, vShade, vGlow;
vec3 fall(vec3 v, float t) { float k = uFan.y, e = exp(-k * t); vec3 end = vec3(uWind.x, -9.81 / k, uWind.y); return end * t + (v - end) * (1. - e) / k; }
vec4 dice(float x, float y) { vec4 p = fract(vec4(x, y, x + 3.7, y + 1.9) * vec4(.3731, .7297, .5813, .4639)); p += dot(p, p.wzxy + 19.19); return fract((p.xxyz + p.yzzw) * p.zywx); }
void main() {
  int c = int(position.x); float row = position.y; vec2 at = vec2(mod(position.z, 2.), floor(position.z * .5)) * 2. - 1.; vec4 a = texelFetch(uPast, ivec2(0, c), 0), s = texelFetch(uPast, ivec2(1, c), 0); vAt = vHow = vec4(0.); vLight = vShade = vGlow = vec3(0.);
  float age = uFanNow - a.w, f = age / uFan.x; if (s.w < .003 || f >= 1. || f <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 q = texelFetch(uPast, ivec2(2, c), 0), w = texelFetch(uPast, ivec2(3, c), 0), one = dice(q.w * 7.3, row), two = dice(q.w * 3.1 + 5., row + 11.); float e = (row + one.x) / ${ROWS}., quick = length(q.xyz);
  // fingers: along the rail the water flies further here and less far there, and between two fingers there is less of it
  float finger = textureLod(uWeave, vec2(q.w / 6., .3), 1.5).g, reach = e * mix(.55, 1.25, smoothstep(.25, .75, finger)); vec3 v0 = s.xyz + q.xyz * reach + (two.xyz - .5) * vec3(1.3, .8, 1.) * (.5 + .20 * quick);
  vec3 p = a.xyz + fall(v0, age), toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist, way = p - a.xyz + v0 * .06, right = normalize(cross(way, V) + vec3(1e-4)), up = cross(V, right); // threads lie the way they flew
  float open_ = 1. - exp(-2.6 * age), size = mix(.10, .16, one.y) + open_ * (.16 + .035 * quick) * mix(.55, 1.15, one.z), thin = length(way - V * dot(way, V)) / max(length(way), .01), longer = 1. + .9 * thin * exp(-1.4 * age);
  float alpha = min(s.w * 1.2, 1.) * uFan.z * smoothstep(0., .05, f) * smoothstep(1., .35, f) * mix(1., .55, e) * mix(.6, 1., finger) * smoothstep(uNearFade.x, uNearFade.y * 1.7, dist) * mix(1., .80, uNight), back = before(-V);
  // she is always seen: what flies between her and the eye thins out, and nothing from behind her is drawn in front
  vec3 her = texelFetch(uPast, ivec2(0), 0).xyz + vec3(0., .8, 0.) - uEye; float far = length(her), on = dot(-toEye, her / far), beside = length(-toEye - her / far * on), room = mix(.5, max(0., (on - far - .2) / max(on, .1)), smoothstep(1.0, .6, beside) * smoothstep(far - .2, far + .2, on));
  alpha *= 1. - .68 * smoothstep(1.15, .5, beside) * smoothstep(far + .1, far - .6, on);
  vec3 from = a.xyz - vec3(0., 0., ${CELERITY.toFixed(1)}) * age; alpha *= smoothstep(-.7, .2, dot(p - from, w.xyz)); // the wave rolls on and takes the sheet back, softly
  vec3 bright = brightSpray(back), dark = darkSpray(back); vLight = airy(bright * (1. + .15 * back), toEye, 900.); vShade = airy(mix(dark, bright, .16 + .40 * back), toEye, 900.); vGlow = vec3(.05, .32, .66) * uGlow * exp(-age * .9) * .55;
  vAt = vec4(at, one.w * 7. + at.x * mix(.13, .20, two.w), two.w * 5. + at.y * .23 * longer); vHow = vec4(alpha, clamp(f * 1.15 + e * mix(.45, .15, w.w) - .06, 0., 1.), at.y * up.y + at.x * right.y, e); 
  // a corner that lies in the wave comes toward the eye until it is in front: that does not move it in the picture, and the slope cuts no straight line through the tuft
  p += right * at.x * size + up * at.y * size * longer; vec3 look = uEye - p; float sunk = .06 + .5 * smoothstep(0., .4, age) + size - dot(p - from, w.xyz), rise = dot(look, w.xyz); p += look * clamp(max(sunk / max(rise, .3), .5 * size / dist), 0., room); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
/** White at the board, then a haze with threads in it, then loose drops: what the weave is cut by grows with age. */
export const FAN_FRAGMENT = /* glsl */ `
uniform sampler2D uWeave; in vec4 vAt, vHow; in vec3 vLight, vShade, vGlow;
void main() {
  vec4 t = texture(uWeave, vAt.zw); float old = vHow.y, r = length(vAt.xy + (t.gb - .5) * .5); if (vHow.x < .003 || r > 1.) discard;
  float inside = smoothstep(1., .15, r), body = t.r * .30 + t.b * .38 + t.g * .32, cut = mix(.10, .60, old), haze = smoothstep(cut, cut + .50, body * mix(.45, 1.1, inside)) * inside * mix(.85, .36, smoothstep(.05, .7, old)), drops = max(t.a, texture(uWeave, vAt.zw * 1.7 + .31).a * .8) * smoothstep(0., .35, inside) * smoothstep(.02, .3, old);
  float a = min((haze + drops * .9 * (1. - haze)) * vHow.x, .92); if (a < .004) discard;
  float lit = clamp(.45 + .30 * vHow.z + .5 * (t.b - .5) + .5 * drops, 0., 1.); outColor = vec4(mix(vShade, vLight, lit) + vGlow * (.4 + .6 * t.r), a);
}`;
