// The wind blows from the land and takes the top off every wave that stands up:
// a long torn veil, highest near the curl, which leans back out to sea.
//
// It is a strip that follows the crest. Its columns stand at fixed places along
// the sea, so nothing swims when the curl runs on; its rows are how long ago the
// water left the crest. The pattern belongs to the water: a thread is born at one
// place of the crest at one moment and travels up and back with the wind, so the
// picture moves by reading older water further out. Rows of near waves lie on
// three sheets, one behind the other; of far ones on one.

import { BufferAttribute, DynamicDrawUsage, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute } from 'three';
import type { Moment } from '../../game/moment.ts';
import { clamp01, flat, lerp, mod, smooth, vec } from '../../core/math.ts';
import { grown, readProfile, restS } from '../../sea/profile.ts';
import { lineShape, lineState, phaseAt, type Break, type Sea } from '../../sea/sea.ts';
import { AWAY, held, upOf } from '../water.ts';
import { SPRAY_LIGHT } from './look.ts';
import { SPRAY } from './thrower.ts';

const S = SPRAY.veil;
/** Numbers for each piece of the strip: both its ends (place, strength), then the place along the sea, the width, both heights; the way back over the wave, the side and the seed; and which way the crest runs at both ends. */
const STRIDE = 20;
/** Numbers for each column while a strip is laid: place, strength, height; and over how many metres to each side the line it stands on is smoothed. */
const HELD = 5, ROUNDED = 2.8, MOST = Math.ceil((S.ahead[1]! - S.behind[1]!) / Math.min(...S.step)) + 3;
/** Every thread, wisp and cloud repeats after this many metres and seconds, so the numbers stay small and nothing jumps. */
export const ROUND = 96, LAP = 240;
/** How often each picture fits into those metres: near her, and in the strip far away. There one sees 100 m of crest at once, so its numbers are whole ones without a common divisor: else it shows one tuft of spray, stamped five times side by side. */
export const FITS = { near: { bend: 8, fine: 16, wisp: 6, puff: 12, small: 32 }, far: { bend: 7, fine: 17, wisp: 5, puff: 11, small: 31 } } as const;
/** The far strip says so by a sheet that is no whole number. */
const AFAR = 0.25;
/** x along the crest, as one of these pictures reads it. */
const at = (k: keyof typeof FITS.near): string => `x * (afar ? ${(FITS.far[k] / ROUND).toFixed(8)} : ${(FITS.near[k] / ROUND).toFixed(8)})`;

// Where the highest water of a wave rests, for every moment of breaking and every kind of wave; smoothed, because the top of a throwing wave is long and flat.
const PHASE_STEPS = 71, KINDS = 5;
const TOPS = ((): Float32Array => {
  const o = new Float64Array(3), raw = new Float32Array(PHASE_STEPS * KINDS), out = new Float32Array(PHASE_STEPS * KINDS);
  for (let k = 0; k < KINDS; k++) {
    for (let p = 0; p < PHASE_STEPS; p++) { let top = -9, at = 0; for (let i = 60; i < 180; i++) { const u = i / 200; readProfile(u, p / 10, k / (KINDS - 1), o); if (o[1]! > top) { top = o[1]!; at = restS(u); } } raw[k * PHASE_STEPS + p] = at; }
    for (let p = 0; p < PHASE_STEPS; p++) { let sum = 0, n = 0; for (let d = -4; d <= 4; d++) { const q = p + d; if (q >= 0 && q < PHASE_STEPS) { sum += raw[k * PHASE_STEPS + q]!; n++; } } out[k * PHASE_STEPS + p] = sum / n; }
  }
  return out;
})();
/** Metres behind the crest line where the top of a wave of size 1 rests. */
export function topOf(phase: number, hollow: number): number {
  const x = Math.min(PHASE_STEPS - 1.001, Math.max(0, phase * 10)), k = clamp01(hollow) * (KINDS - 1.001), i = x | 0, j = k | 0, at = (a: number, b: number): number => TOPS[b * PHASE_STEPS + a]!;
  return lerp(lerp(at(i, j), at(i + 1, j), x - i), lerp(at(i, j + 1), at(i + 1, j + 1), x - i), k - j);
}
/** How much water the wind takes `d` metres ahead of a curl (negative: behind it): 0 .. 1. */
export const taken = (d: number): number => smooth(S.ahead[1]!, S.ahead[0]!, d) ** 1.4 * smooth(S.behind[1]!, S.behind[0]!, d);

/** How many times as long the strip along a wave of this reef is laid, a whole number that never changes while the wave runs, or its columns would swim. */
const scaleOf = (b: Break): number => { let top = topSize.get(b.reef); if (top === undefined) { top = 0; for (const e of [b.reef.left, b.reef.right]) if (e) for (let q = 0; q <= e.run; q += 7) top = Math.max(top, e.size(q)); topSize.set(b.reef, top); } return Math.max(1, Math.ceil(top * b.set - 0.35)); };
const topSize = new WeakMap<Break['reef'], number>();

/** Metres behind the eye from which on a crest is left out: nothing of its veil can blow into the picture. */
const AROUND = 12;
/** Metres from its foot, on a wave of size 1, that no piece of a veil flies past: what the picture cannot show is not drawn. */
const FLIES = 15;
/** Metres over which the veils of two curls on one crest go over into each other. */
const SHARED = 16;

/** One kind of strip: so many sheets of so many rows. */
class Strip {
  readonly geometry = new InstancedBufferGeometry(); readonly most: number; n = 0; readonly data: Float32Array; private readonly buffer: InstancedInterleavedBuffer;
  constructor(most: number, sheets: number, rows: number, first = 0) {
    this.most = most; this.data = new Float32Array(most * STRIDE); this.buffer = new InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buffer.setUsage(DynamicDrawUsage);
    const at: number[] = [], index: number[] = []; for (let s = 0; s < sheets; s++) for (let r = 0; r <= rows; r++) { const v = (r / rows) ** 1.25, o = at.length / 3; at.push(0, v, first + s, 1, v, first + s); if (r < rows) index.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    const g = this.geometry; g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); ['aA', 'aB', 'aC', 'aD', 'aE'].forEach((n, i) => g.setAttribute(n, new InterleavedBufferAttribute(this.buffer, 4, i * 4))); g.instanceCount = 0;
  }
  send(): void { this.geometry.instanceCount = this.n; if (!this.n) return; const b = this.buffer; b.clearUpdateRanges(); b.addUpdateRange(0, this.n * STRIDE); b.needsUpdate = true; }
}

export class Veil {
  readonly near = new Strip(SPRAY.veil.places[0]!, 3, 9); readonly far = new Strip(SPRAY.veil.places[1]!, 1, 4, AFAR);
  private readonly st = lineState(); private readonly sh = lineShape(); private readonly p = vec(); private readonly end = new Float64Array(HELD); private readonly row = new Float64Array(HELD * MOST); private readonly flat = new Float64Array(MOST);
  /** Where the lip stands back from her, and how far: as in the picture of the water. */ private high = 0; private herX = 0; private herLine = 0;

  /** Lays the strips along every crest that breaks within reach. */
  update(m: Moment, much: number): void {
    this.near.n = this.far.n = 0; this.high = held(this.high, upOf(m.board), m.dt); this.herX = m.board.p.x; this.herLine = m.board.line; const { sea } = m, { eye, yaw } = m.lens, ax = Math.cos(yaw), az = Math.sin(yaw), ahead = (x: number, line: number): number => (x - eye.x) * ax + (sea.crestZ(line, x) - eye.z) * az;
    for (const b of sea.breaks) for (let side = 1; side >= -1; side -= 2) {
      const right = side > 0, power = right ? b.powerR : b.powerL; if (power < 0.2 || (!b.born && power < 0.3)) continue;
      const cx = right ? b.xr : b.xl, g = Math.max(1, right ? b.sizeR : b.sizeL), hollow = right ? b.hollowR : b.hollowL, away = flat(cx - eye.x, sea.crestZ(b.line, cx) - eye.z) / Math.sqrt(g), seen = 1 - smooth(S.reach[1]! * 0.7, S.reach[1]!, away); if (seen <= 0 || (ahead(cx + side * g * S.behind[1]!, b.line) < -AROUND * g && ahead(cx + side * g * S.ahead[1]!, b.line) < -AROUND * g)) continue;
      const k = smooth(0.25, 0.85, power) * seen * much * lerp(S.soft, 1, hollow) * (right ? (b.reef.right ? 1 : 0.4) : b.reef.left ? 1 : 0.4), close = 1 - smooth(S.reach[0]! * 0.75, S.reach[0]!, away);
      if (close > 0) this.lay(this.near, m, b, side, cx, hollow, k * close, g, S.step[0]!); if (close < 1) this.lay(this.far, m, b, side, cx, hollow, k * (1 - close), g, S.step[1]!);
    }
    this.near.send(); this.far.send();
  }
  /** One strip along one crest; its columns stand on a grid that never moves. */
  private lay(to: Strip, m: Moment, b: Break, side: number, cx: number, hollow: number, k: number, g: number, one: number): void {
    const { sea } = m, { end: e, row: h } = this, step = one * scaleOf(b), d0 = g * S.behind[1]!, d1 = g * S.ahead[1]!, i0 = Math.floor((side > 0 ? cx + d0 : cx - d1) / step), n = Math.min(MOST - 1, Math.ceil((d1 - d0) / step) + 1);
    const find = (i: number): void => { const x = (i0 + i) * step, d = (side * (x - cx)) / g, wind = taken(d), s = k * wind; if (s > 0.004) { e[0] = x; e[1] = d; e[2] = s; e[4] = wind; sea.both(e, b.line, this.sh, this.st); if (this.place(sea, b, hollow)) { h.set(e, i * HELD); return; } } h[i * HELD + 3] = 0; }; // by the list, not one by one: numbers handed over are put in boxes, some hundred a picture
    // where the columns stand close, every other one is the mean of its neighbours: the line is smoothed anyway, and finding the top of the wave is what costs time. Which ones is counted along the sea, so that it is always the same
    const each = one < 1.5 ? 2 : 1, first = mod(i0, each); for (let i = first; i <= n; i += each) find(i);
    if (each > 1) for (let i = 1 - first; i <= n; i += 2) { const o = i * HELD, p = o - HELD, q = o + HELD; if (i > 0 && i < n && h[p + 3] && h[q + 3]) for (let j = 0; j < HELD; j++) h[o + j] = (h[p + j]! + h[q + j]!) / 2; else find(i); }
    for (let from = 0; from <= n; from++) { // a piece needs both its ends; at the ends of a strip there is nothing left to see
      if (!h[from * HELD + 3]) continue; let last = from; while (last < n && h[(last + 1) * HELD + 3]) last++; const wide = Math.max(1, Math.round(ROUNDED / one)); this.iron(from, last, wide); this.iron(from, last, wide);
      for (let i = from + 1; i <= last && to.n < to.most; i++) {
        const p = (i - 1) * HELD, o = i * HELD, q = to.data; if (!m.lens.shows(h[p]!, h[p + 1]!, h[p + 2]!, FLIES * g + step)) continue; const a = to.n++ * STRIDE; q[a] = h[p]! - m.ox; q[a + 1] = h[p + 1]!; q[a + 2] = h[p + 2]! - m.oz; q[a + 3] = h[p + 3]!; q[a + 4] = h[o]! - m.ox; q[a + 5] = h[o + 1]!; q[a + 6] = h[o + 2]! - m.oz; q[a + 7] = h[o + 3]!;
        q[a + 8] = mod((i0 + i - 1) * step, ROUND); q[a + 9] = step; q[a + 10] = h[p + 4]!; q[a + 11] = h[o + 4]!; q[a + 12] = this.sh.sx; q[a + 13] = this.sh.sz; q[a + 14] = side; q[a + 15] = mod(b.line * 0.37 + (side > 0 ? 0 : 0.5), 1);
        this.run(q, a + 16, i - 1, from, last, wide); this.run(q, a + 18, i, from, last, wide);
      }
      from = last;
    }
  }
  /** Where the tube falls in, the highest water jumps to and fro behind the crest. The wind does not: the line the veil stands on is the mean of what is around, and at its ends stays where it is. */
  private iron(from: number, last: number, wide: number): void {
    const h = this.row, t = this.flat; for (const k of [0, 2]) { for (let i = from; i <= last; i++) { const w = Math.min(wide, i - from, last - i); let sum = 0; for (let j = i - w; j <= i + w; j++) sum += h[j * HELD + k]!; t[i] = sum / (2 * w + 1); } for (let i = from; i <= last; i++) h[i * HELD + k] = t[i]!; }
  }
  /** Which way the crest runs at a column, so that round the curl a sheet turns away from the eye bit by bit and not from one piece to the next. */
  private run(q: Float32Array, at: number, i: number, from: number, last: number, wide: number): void {
    const h = this.row, a = Math.max(from, i - wide) * HELD, b = Math.min(last, i + wide) * HELD, x = h[b]! - h[a]!, z = h[b + 2]! - h[a + 2]!, l = flat(x, z); q[at] = l ? x / l : 1; q[at + 1] = l ? z / l : 0;
  }
  /** Finds the top of the wave at x, `d` metres ahead of the curl as counted on a wave of size 1, and how high the wind takes it there; false when this wave does not stand there. x, d, how much veil there is and how much the wind takes are in `end`, where the answer goes, and how the wave stands there is known. */
  private place(sea: Sea, b: Break, hollow: number): boolean {
    const { st, sh, p, end: e } = this, d = e[1]!, s = e[2]!, lost = st.brk && st.brk !== b ? Math.abs(d) - Math.abs(st.near) : 0; if (st.amp < 0.12 || lost >= SHARED) return false; // where another curl is nearer the veil is that one's: this one fades into it
    const top = topOf(st.phase, st.hollow), rest = st.amp > 1 ? sea.sOf(top, st, sh) : top * grown(st.amp, st.phase); e[1] = rest; const big = Math.max(1, st.amp), stands1 = b.line === this.herLine ? 1 - this.high * smooth(AWAY[1] * big, AWAY[0] * big, Math.abs(e[0]! - this.herX)) : 1, lean = 0.7 * st.amp * smooth(0.4, 0.95, st.phase) * smooth(2.7, 1.1, st.phase) * stands1; /* the lip as the water draws it (drawn in water.ts) */
    const stands = smooth(0.12, 0.5, st.amp), ripe = lerp(S.early, 1, smooth(0.35, 1.7, phaseAt(d, hollow))); e[3] = s * stands * ripe * smooth(SHARED, 0, lost); e[4] = lerp(S.high[0]!, S.high[1]!, ripe * e[4]!) * Math.sqrt(st.amp);
    sea.rise(e, sh, st, p); e[0] = p.x - sh.sx * lean; e[1] = p.y - S.sunk + 0.1 * lean; e[2] = p.z - sh.sz * lean; return true;
  }
}

export const VEIL_VERTEX = SPRAY_LIGHT + /* glsl */ `
in vec4 aA, aB, aC, aD, aE; uniform sampler2D uWeave; uniform float uBlow; uniform vec4 uVeil; uniform vec2 uNearFade; // uVeil: seconds from the crest to the end, metres back, drift along the wave, how solid
out vec4 vAt, vHow; out vec3 vLight, vShade; out vec4 vFace; out float vFront, vRim, vFoot;
vec3 blown(vec3 base, vec2 back, float x, float v, float high, float sheet, out float gust) {
  float t = uBlow - v * uVeil.x; vec2 q = vec2(x / 24., t / 5.) + sheet * vec2(.37, .61); gust = smoothstep(.22, .78, textureLod(uWeave, q, 2.).b); float wide = textureLod(uWeave, vec2(x / 48., t / 12.) + .31 + sheet * .23, 3.).b - .5;
  high *= mix(.80, 1.20, textureLod(uWeave, vec2(x / 16., t / 3.2) + sheet * .29, 2.).g); float h = high * (sheet < .5 ? 1. : sheet < 1.5 ? .66 : 1.75) * mix(.50, 1.22, gust), l = uVeil.y * (sheet < .5 ? 1. : sheet < 1.5 ? 1.22 : .52) * mix(.75, 1.15, gust) * (.45 + .25 * high);
  return base + vec3(back.x, 0., back.y) * l * v * (.52 + .48 * v) + vec3(back.y, 0., -back.x) * v * (uVeil.z * aD.z + 2.4 * wide * v) + vec3(0., h * v * (1.95 - .95 * v), 0.);
}
void main() {
  // the third sheet is a row of plumes, one for each piece, that turn to the eye: who looks along the crest sees the other two from their edge
  float plume = step(1.5, position.z), across = position.x * 2. - 1., f = mix(position.x, .5, plume), v = position.y, sheet = position.z, x = aC.x + aC.y * f, high = mix(aC.z, aC.w, f), much = mix(aA.w, aB.w, f), gust, g2; vec3 base = mix(aA.xyz, aB.xyz, f);
  vec3 along = vec3(mix(aE.x, aE.z, f), 0., mix(aE.y, aE.w, f)), p = blown(base, aD.xy, x, v, high, sheet, gust), q = blown(base, aD.xy, x, v + mix(.05, .14, plume), high, sheet, g2) - blown(base, aD.xy, x, v - .05 + .05 * plume, high, sheet, g2), r = blown(base + along, aD.xy, x + 1., v, high, sheet, g2) - blown(base - along, aD.xy, x - 1., v, high, sheet, g2), N = normalize(cross(r, q)), toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist; float slant = 1. - smoothstep(.10, .55, abs(dot(N, V)));
  float own = 1.; if (plume > .5) { vec2 die = vec2(hash(vec2(aC.x, 3.)), hash(vec2(aC.x, 8.))); if (die.x < .40) { gl_Position = vec4(2., 2., 2., 1.); return; } die.x = (die.x - .40) / .60; vec3 way = normalize(vec3(aD.x, 1.6, aD.y)), side = cross(normalize(uEye - base), way), rise = normalize(way - V * dot(way, V) + 1e-5); float wide = sqrt(aC.y) * (.15 + (1.5 + 1.1 * die.x) * sqrt(v)), flat1 = length(side); p += side / max(flat1, .05) * across * wide + vec3(0., high * v * (die.y - .4) * .7 - .25, 0.); x += across * wide + 17. * die.x; own = smoothstep(.10, .40, flat1) * smoothstep(.25, .75, dot(normalize(q), rise)) * mix(.45, 1.45, die.x) * smoothstep(4., 11., length(toEye)); N = V; toEye = uEye - p; } vRim = plume * across; // three pieces in five have one, some stand high, some low; where the next row no longer climbs in the picture it would fold over: there it is gone
  vFoot = mix(.04, .26, smoothstep(-.15, .35, dot(normalize(toEye.xz), aD.xy))); /* from before the wave its lip hides where a sheet begins; from behind one sees the line, and there it begins thin */ float back = before(-V); vFace = vec4(toEye, dot(N, V)); vFront = mix(dot(normalize(cross(along, vec3(aD.x, 1.4 * high / (.45 + .25 * high) * .4, aD.y))), V), 1., plume); // seen along its own plane a sheet would close up to a line: the fragment fades it there
  float alpha = much * uVeil.w * (sheet < .5 ? 1. : sheet < 1.5 ? .85 : mix(.40, 1.45, slant) * own) * smoothstep(uNearFade.x + .6, uNearFade.y * 2.4, dist) * mix(1., .62, uNight) * mix(.86, 1., back);
  vAt = vec4(x, uBlow - v * uVeil.x, v, sheet); vHow = vec4(alpha, gust, smoothstep(26., 110., dist), aD.w);
  vec3 bright = brightSpray(back), dark = darkSpray(back); vLight = airy(bright, toEye, 900.); vShade = airy(mix(dark, bright, .35 + .3 * back), toEye, 900.); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
export const VEIL_FRAGMENT = /* glsl */ `
uniform sampler2D uWeave; in vec4 vAt, vHow; in vec3 vLight, vShade; in vec4 vFace; in float vFront, vRim, vFoot;
void main() {
  bool afar = fract(vAt.w + .1) > .2; float x = vAt.x, t = vAt.y, v = vAt.z; vec2 off = vAt.w * vec2(.29, .43) + vHow.w; if (vHow.x < .003) discard;
  float bend = texture(uWeave, vec2(${at('bend')}, t / 2.5) + off).b - .5; x += bend * 3. * v; // the further it flies, the more the threads wander
  float fine = texture(uWeave, vec2(${at('fine')}, t / 2.5) + off).r, wisp = texture(uWeave, vec2(${at('wisp')}, t / 1.6) + off * 1.7).g; vec4 puff = texture(uWeave, vec2(${at('puff')}, t / 2.) + off * 2.3), small = texture(uWeave, vec2(${at('small')}, t / 1.5) + off * 3.1);
  float body = wisp * .42 + puff.b * .46 + mix(fine * .6 + small.b * .4, fine, vHow.z) * .12, cut = mix(.10, .60, pow(v, .8)) - .26 * (vHow.y - .5);
  float a = smoothstep(cut, cut + mix(.55, .40, v), body) * smoothstep(0., vFoot * (.4 + 1.2 * wisp), v) * pow(1. - v, 1.1) * smoothstep(1., .50, v + (vAt.w > 1.5 ? .70 : .22) * (.5 - wisp) + .3 * vRim * vRim) * (.94 + .16 * fine) + small.a * .5 * smoothstep(.1, .4, v) * smoothstep(1., .5, v + .4 * vRim * vRim) * smoothstep(cut - .12, cut + .1, body) * (1. - vHow.z);
  // where the sheet folds over it is seen from its edge: by its smooth slope it thins out toward the fold, what lies past the fold is not drawn, and by the slope of the triangle itself nothing is left on it
  float edge = vAt.w > 1.5 ? 1. : abs(dot(normalize(cross(dFdx(vFace.xyz), dFdy(vFace.xyz)) + 1e-9), normalize(vFace.xyz))); a = min(a * vHow.x * (1. - vRim * vRim) * (1. - vRim * vRim) * smoothstep(.03, .60, vFace.w * clamp(vFront * 7., -1., 1.)) * smoothstep(.02, .20, edge), .85); if (a < .003) discard;
  outColor = vec4(mix(vShade, vLight, smoothstep(.22, .72, puff.b * .60 + fine * .12 + wisp * .28 + .10 * (1. - v)) + small.a * .3), a);
}`;
