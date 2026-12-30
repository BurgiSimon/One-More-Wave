// The sea as one surface. Every drop of water has a resting place (x, z) on the
// flat; the waves lift it, push it and pour it over, and `point` says where it is
// now. Foam, driftwood and the board all live in resting places, so a wave that
// passes under them carries them the way it carries the water.
//
// Lines of swell run along x and roll toward the beach (-z) at CELERITY. Lines
// have numbers. Shallow ground holds a line back, so it bends: `delay` says by how
// many metres, and line k's crest is where z - delay(x, z) = k * GAP - CELERITY * t.
// See docs/architecture/adr-0002-wave-surface.md.

import { clamp, clamp01, lerp, smooth, type Vec3 } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { BACK, FRONT, grown, LIP, MOST, onTable, readProfile, S_BACK, S_FRONT, uAtRest } from './profile.ts';
import type { Reef } from './reef.ts';

export const CELERITY = 7, GAP = 104, HALF = GAP / 2;

/** A wave breaking on a reef: white water between two curls that run away from each other. */
export interface Break {
  readonly reef: Reef; readonly line: number;
  /** Where the two curls are now. A point break has one that stays put. */
  xl: number; xr: number;
  /** Their speeds, both positive. */
  vl: number; vr: number;
  /** Metres of ground covered since the tip, at either curl. */
  zetaL: number; zetaR: number;
  /** 0 swell .. 1 breaking, for either curl; falls again in the deep water after the reef. */
  powerL: number; powerR: number;
  /** 0..1: the hill of a giant, which stands long before anything breaks; 0 for all others. */ hill: number;
  /** It has thrown at least once: there is white water. */
  born: boolean;
  /** 1, and down to 0 while the last of its foam goes: nothing is taken away while it still lifts the water. */ last: number;
  /** What this wave of the set brings: times the size of the reef. */ set: number;
  /** How big it is at either curl, and the bigger of the two. 1 is a face of about 5 m. */
  sizeL: number; sizeR: number; size: number; hollowL: number; hollowR: number;
  /** The rider's wave waits for them, or hurries: metres the right and left curl have been moved. */
  leadL: number; leadR: number;
}

/** What a line of swell is doing at one x. */
export interface LineState { amp: number; phase: number; hollow: number; base: number; d: number; side: number; brk: Break | null; white: number; /** `d` in the metres of a wave of size 1. */ near: number }
export const lineState = (): LineState => ({ amp: 0, phase: 0, hollow: 0, base: 0, d: 999, side: 1, brk: null, white: 0, near: 999 });

// How far a wave has broken, `d` metres ahead of the curl (negative: behind it).
const KNOTS_THROW: readonly (readonly [number, number])[] = [[-90, 7], [-46, 6.6], [-27, 6], [-17, 5], [-12.5, 4.25], [-10, 4], [-5, 3.92], [-2.6, 3], [0, 2.1], [2.6, 1.55], [6, 1.16], [11, 0.86], [20, 0.52], [36, 0.2], [60, 0]];
const KNOTS_ROLL: readonly (readonly [number, number])[] = [[-90, 7], [-46, 6.7], [-28, 6], [-17, 5], [-10, 3.9], [-5, 2.95], [0, 1.95], [2.6, 1.55], [6, 1.16], [11, 0.86], [20, 0.52], [36, 0.2], [60, 0]];
const TAB0 = -90, TABN = 601, TABS = 0.25;
/** Monotone cubic through the knots (Fritsch-Carlson), so the curve never dips back. */
function table(knots: readonly (readonly [number, number])[]): Float32Array {
  const n = knots.length, m = new Array<number>(n).fill(0), s: number[] = [];
  for (let i = 0; i < n - 1; i++) s.push((knots[i + 1]![1] - knots[i]![1]) / (knots[i + 1]![0] - knots[i]![0]));
  for (let i = 1; i < n - 1; i++) m[i] = s[i - 1]! * s[i]! <= 0 ? 0 : (2 * s[i - 1]! * s[i]!) / (s[i - 1]! + s[i]!);
  return Float32Array.from({ length: TABN }, (_, j) => {
    const x = TAB0 + j * TABS; if (x >= knots[n - 1]![0]) return knots[n - 1]![1];
    let i = 0; while (i < n - 2 && x > knots[i + 1]![0]) i++;
    const h = knots[i + 1]![0] - knots[i]![0], t = (x - knots[i]![0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * knots[i]![1] + (t3 - 2 * t2 + t) * h * m[i]! + (3 * t2 - 2 * t3) * knots[i + 1]![1] + (t3 - t2) * h * m[i + 1]!;
  });
}
const THROW = table(KNOTS_THROW), ROLL = table(KNOTS_ROLL);
const readTab = (t: Float32Array, d: number): number => { const v = (d - TAB0) / TABS; if (v <= 0) return t[0]!; if (v >= TABN - 1) return t[TABN - 1]!; const i = v | 0; return t[i]! + (t[i + 1]! - t[i]!) * (v - i); };
/** The moment of breaking `d` metres ahead of a curl. */
export const phaseAt = (d: number, hollow: number): number => lerp(readTab(ROLL, d), readTab(THROW, d), clamp01(hollow));

/** How line k lies in the neighbourhood of one x. */
export interface LineShape {
  /** z of its crest. */ c: number;
  /** Rest place `s` metres behind the crest is at z = c + s * (b + a * s). */ b: number; a: number;
  /** Which way "behind" is: the crest's slant. (sin, cos) */ sx: number; sz: number;
}
export const lineShape = (): LineShape => ({ c: 0, b: 1, a: 0, sx: 0, sz: 1 });

/** Everything about one spot of the surface. */
export interface Spot {
  x: number; z: number; // the resting place
  line: number; s: number; u: number; // which line, metres behind its crest, position across the wave
  /** True metres behind the crest, how many times wider than a wave of size 1 it is, and `m` in the metres of such a wave: all rules read `r`. */ m: number; big: number; r: number;
  p: Vec3; n: Vec3; // where it is, and which way is up from it
  ex: Vec3; es: Vec3; // how it moves for a metre of rest along the wave, and across it (not unit)
  st: LineState; sh: LineShape; white: number;
}
const v3 = (): Vec3 => ({ x: 0, y: 0, z: 0 });
export const spot = (): Spot => ({ x: 0, z: 0, line: 0, s: 0, u: 0, m: 0, big: 1, r: 0, p: v3(), n: v3(), ex: v3(), es: v3(), st: lineState(), sh: lineShape(), white: 0 });

/** The long swell: how it goes round between two crests, and where its own crest lies. */ export const LONG = (Math.PI * 2) / GAP, CREST_REST = 6;
/** Its lowest value at the border of two lines: it is measured from there, so that lines of different height meet without a step. */ export const TROUGH = Math.cos(LONG * (HALF - CREST_REST));
/** A giant's shoulder is longer than a small wave's, by this power of its size: not as much as it is taller, or its neighbours would drown in it. */ const LONGER = 0.4;
/** How tall a breaking wave stands at x, before land has its say. */
export function amount(b: Break, x: number): number {
  const ahead = x - b.xr, before = b.xl - x, d = Math.max(ahead, before), wide = 34 * Math.max(1, b.size), half = smooth(-wide, wide, ahead - before), whole = lerp(b.sizeL, b.sizeR, half), g = Math.max(1, whole), l = d / g ** LONGER;
  const reach = d > 0 ? (1 / (1 + (l / 62) ** 2)) * (1 - smooth(110, 185, l)) : 1 - 0.3 * smooth(-20, -110, l), spent = smooth(-16, -34, d / g);
  return whole * reach * smooth(0, 1, Math.max(b.hill, lerp(b.powerL, b.powerR, half)) + 0.5 * spent * (b.born ? 1 : 0)) * (1 - 0.9 * smooth(-70, -170, l)) * b.last;
}
/** `s` counts the drawn sheet, 104 of it between two crests; a giant is measured in true metres, or it would be as steep as its strip is wide. */
const metresOf = (s: number, st: LineState, sh: LineShape): number => { const w = smooth(1, 1.6, st.amp); return w === 0 ? s : s + w * (s * (sh.b + sh.a * s) - s); };
/** The place on the table of the water at `s`. */
const placeOf = (s: number, st: LineState, sh: LineShape): number => onTable(metresOf(s, st, sh), grown(st.amp, st.phase));
const prof = new Float64Array(3), hump = new Float64Array(3);
/** The small uneven life of the water: amplitude, wave numbers in x and z, speed. The shaders read it too. */
export const CHOP: readonly (readonly [number, number, number, number])[] = [[0.05, 0.42, 0.23, 1.1], [0.045, -0.31, 0.47, 1.45], [0.03, 0.83, -0.61, 2.1]];

export class Sea {
  t = 0;
  breaks: Break[] = [];
  /** Swell comes in sets: how tall one line after the other stands. */ set: readonly number[] = [1];
  /** How tall line k is, 1 in the middle. */ tallness(k: number): number { const n = this.set.length; return this.set[((k % n) + n) % n]!; }
  /** How tall the open swell stands here, 0..1.6. Land in the way or deep water changes it. */
  swellAt: (x: number, z: number) => number = () => 1;
  /** By how many metres the ground has held the swell back here. */
  delay: (x: number, z: number) => number = () => 0;
  private readonly seed: number;
  /** The waves breaking on the line asked for last: almost every question comes many times for the same line. */
  /** Those taller than a line of swell is wide. */ private readonly giants: Break[] = []; private readonly few: Break[] = []; private fewK = NaN; private fewOf = -1;
  private readonly tmpA = lineState(); private readonly tmpB = lineState();
  private readonly shA = lineShape(); private readonly shB = lineShape(); private readonly shC = lineShape();
  private readonly q = v3(); private readonly q2 = v3();
  constructor(seed = 7) { this.seed = seed; }

  /** The z where the swell has phase `target` (metres) at x. */
  private solve(x: number, target: number): number { let z = target + this.delay(x, target); for (let i = 0; i < 2; i++) z = target + this.delay(x, z); return z; }
  /** z of line k's crest at x. */
  crestZ(k: number, x: number): number { return this.solve(x, k * GAP - CELERITY * this.t); }
  /** Metres line k has come since its crest passed the tip of a reef; negative: still on its way. */
  travel(tip: { readonly x: number; readonly z: number }, k: number): number { return tip.z - this.delay(tip.x, tip.z) - k * GAP + CELERITY * this.t; }
  /** The line whose stretch of water rests at (x, z). */
  lineOf(x: number, z: number): number {
    const k = Math.round((z - this.delay(x, z) + CELERITY * this.t) / GAP); if (!this.giants.length) return k; const sh = this.shape(x, k, this.shC), d = z - sh.c;
    return d > HALF * (sh.b + sh.a * HALF) ? k + 1 : d < -HALF * (sh.b - sh.a * HALF) ? k - 1 : k; // a giant reaches past the middle between two lines
  }
  /** How line k lies at x. */
  shape(x: number, k: number, o: LineShape): LineShape {
    const at = k * GAP - CELERITY * this.t, c = this.solve(x, at), f = this.solve(x, at - HALF), r = this.solve(x, at + HALF);
    let front = f - c, back = r - c;
    if (this.giants.length) { const own = this.over(x, k), next = this.over(x, k + 1), last = this.over(x, k - 1); front += BACK * last - FRONT * own; back += BACK * own - FRONT * next; } // a giant takes the room of the flat water before and behind it
    o.c = c; o.b = (back - front) / GAP; o.a = (back + front) / (2 * HALF * HALF);
    const dx = (this.delay(x + 3, c) - this.delay(x - 3, c)) / 6, l = Math.hypot(dx, 1); o.sx = -dx / l; o.sz = 1 / l; return o;
  }
  /** Metres behind the crest for a rest place at z, the other way round from `shape`. */
  behind(z: number, sh: LineShape): number { const d = z - sh.c; if (Math.abs(sh.a) < 1e-7) return d / sh.b; return (-sh.b + Math.sqrt(Math.max(1e-6, sh.b * sh.b + 4 * sh.a * d))) / (2 * sh.a); }

  /** To be called when the list of breaking waves has changed. */
  recount(): void {
    this.fewOf = -1; this.giants.length = 0; this.tops.clear();
    for (const b of this.breaks) if (b.size > 1.15) { this.giants.push(b); const wide = 62 * Math.sqrt(b.size - 1) * b.size ** LONGER, t = { b, from: b.xl - wide, to: b.xr + wide }, all = this.tops.get(b.line); if (all) all.push(t); else this.tops.set(b.line, [t]); }
  }
  /** The tall waves of every line, and between which x each stands over size 1: beyond that `amount` is below 1 for certain, and nobody has to ask. */ private readonly tops = new Map<number, { b: Break; from: number; to: number }[]>();
  /** How much bigger than size 1 line k stands at x, 0 for all but giants. */
  over(x: number, k: number): number { const all = this.tops.get(k); if (!all) return 0; let most = 0; for (const t of all) if (x > t.from && x < t.to) most = Math.max(most, amount(t.b, x) - 1); return Math.min(most, MOST - 1); }
  /** The places a rule names (metres of a wave of size 1) as `s` of this wave. */
  sOf(r: number, st: LineState, sh: LineShape): number { const g = Math.max(1, grown(st.amp, st.phase)), w = smooth(1, 1.6, st.amp), b = 1 + w * (sh.b - 1), a = w * sh.a, m = r * g; return Math.abs(a) < 1e-7 ? m / b : (-b + Math.sqrt(Math.max(1e-6, b * b + 4 * a * m))) / (2 * a); }
  /** What line k is doing at x, for a crest at z. */
  state(x: number, k: number, z: number, o: LineState): LineState {
    // Swell comes in groups: some lines stand taller, and along a line it is never even.
    const group = 0.72 + 0.28 * noise1(k * 0.37 + 5.1, this.seed) + 0.2 * noise1(x / 130 + k * 7.7, this.seed + 1) + 0.1 * noise1(x / 47 + k * 3.1, this.seed + 2);
    const open = this.swellAt(x, z), lee = smooth(0.12, 0.5, open); // an island in the way takes a breaking wave out as well
    o.base = 0.34 * group * open * this.tallness(k); o.amp = 0; o.phase = 0; o.hollow = 0; o.d = o.near = 999; o.side = 1; o.brk = null; o.white = 0; const quiet = this.giants.length ? 1 - smooth(1.15, 2.1, Math.max(this.over(x, k - 1), this.over(x, k + 1))) : 1; o.base *= quiet; if (lee < 0.01) return o;
    if (k !== this.fewK || this.fewOf !== this.breaks.length) { this.fewK = k; this.fewOf = this.breaks.length; this.few.length = 0; for (const b of this.breaks) if (b.line === k) this.few.push(b); }
    let sum = 0, phases = 0, hollows = 0, many = 0; const more = this.giants.length ? this.over(x, k) : 0, least = more > 0.3 ? 0.6 * (1 + more) : 0; // on a giant the curl of a small wave running into it is only foam: it must not count as the curl she rides
    for (const b of this.few) {
      const far = 190 * Math.max(1, b.size) ** LONGER; if (x < b.xl - far || x > b.xr + far) continue;
      const ahead = x - b.xr, before = b.xl - x, d = Math.max(ahead, before), side = ahead > before ? 1 : -1;
      const wide = 34 * Math.max(1, b.size), half = smooth(-wide, wide, ahead - before), whole = lerp(b.sizeL, b.sizeR, half), g = Math.max(1, whole), near = d / g, hollow = lerp(b.hollowL, b.hollowR, half), power = lerp(b.powerL, b.powerR, half); // halfway between the two curls one side turns into the other
      // deep in the white water the wave is spent whatever the reef does; near the curl it follows the reef's power
      const spent = smooth(-16, -34, near), full = phaseAt(near, hollow), tall = whole * lee, amp = amount(b, x) * lee;
      const phase = lerp(full * smooth(0, 0.8, power), full, spent), hol = hollow * smooth(0.45, 0.95, power) * smooth(0.4, 0.6, tall), w = amp ** 4; many++; sum += w; /* water too low for a tube throws none */ phases += w * phase; hollows += w * hol;
      if (o.brk && amp <= o.amp) { if (power > 0.35 && d < o.d && amp > least) { o.d = d; o.near = near; o.side = side; } continue; }
      o.phase = phase; o.hollow = hol; o.amp = amp;
      if (power > 0.35 && d < o.d && amp > least) { o.d = d; o.near = near; } o.side = side; o.brk = b;
    }
    if (many > 1 && sum > 1e-12) { o.phase = phases / sum; o.hollow = hollows / sum; } // where an old wave's foam meets a new wave the one turns into the other, without a step
    o.amp *= quiet; // the lines beside a giant lie down
    o.base *= 1 - 0.75 * clamp01(o.amp);
    return o;
  }

  /** Where the water of line k resting `s` metres behind its crest is, for a known state. */
  private lift(x: number, s: number, st: LineState, sh: LineShape, o: Vec3): number {
    const zr = sh.c + s * (sh.b + sh.a * s); let dy = 0.55 * (st.base / 0.34) * (Math.cos(LONG * (s - CREST_REST)) - TROUGH), dz = 0, white = 0;
    if (s > S_FRONT && s < S_BACK) { readProfile(uAtRest(s), 0, 0, hump); dz = hump[0]! * st.base; dy += hump[1]! * st.base; }
    if (st.amp > 1e-4) { const u = uAtRest(placeOf(s, st, sh)); if (u > 0 && u < 1) { readProfile(u, st.phase, st.hollow, prof); dz += prof[0]! * st.amp; dy += prof[1]! * st.amp; white = prof[2]!; } }
    o.x = x + dz * sh.sx; o.y = dy + this.chop(x, zr); o.z = zr + dz * sh.sz; return white;
  }

  /** The small uneven life of the water, centimetres. */
  chop(x: number, z: number): number { let y = 0; for (let i = 0; i < CHOP.length; i++) { const c = CHOP[i]!; y += c[0] * Math.sin(x * c[1] + z * c[2] + this.t * c[3]); } return y; }

  /** The edge of the falling lip of line k at x. */
  atLip(x: number, k: number, o: Spot): Spot { this.shape(x, k, o.sh); this.state(x, k, o.sh.c, o.st); return this.at(x, k, o.st.amp > 1 ? this.sOf(LIP, o.st, o.sh) : LIP * grown(o.st.amp, o.st.phase), o); }
  /** Where the face of line k at x first reaches height y, coming from the beach: its z. Infinity where it stays lower. */
  faceAt(x: number, k: number, y: number): number {
    const sh = this.shape(x, k, this.shA), st = this.state(x, k, sh.c, this.tmpA), p = this.q; let pz = 0, py = 0;
    for (let i = 0; i <= 18; i++) { this.lift(x, this.sOf(-15 + i * 0.9, st, sh), st, sh, p); if (p.y >= y) return i ? lerp(pz, p.z, (y - py) / (p.y - py || 1)) : p.z; pz = p.z; py = p.y; }
    return Infinity;
  }
  /** Everything about the spot of water resting `s` metres behind the crest of line k at x. */
  at(x: number, k: number, s: number, o: Spot): Spot {
    while (s > HALF) { s -= GAP; k++; } while (s < -HALF) { s += GAP; k--; }
    this.shape(x, k, o.sh); this.state(x, k, o.sh.c, o.st);
    o.x = x; o.line = k; o.s = s; o.z = o.sh.c + s * (o.sh.b + o.sh.a * s); o.u = uAtRest(placeOf(s, o.st, o.sh)); o.m = metresOf(s, o.st, o.sh); o.big = Math.max(1, grown(o.st.amp, o.st.phase)); o.r = o.big > 1 ? onTable(o.m, o.big) : o.m; o.white = this.lift(x, s, o.st, o.sh, o.p);
    const E = 0.22, a = this.q, b = this.q2;
    this.lift(x, s + E, o.st, o.sh, a); this.lift(x, s - E, o.st, o.sh, b);
    set3(o.es, (a.x - b.x) / (2 * E), (a.y - b.y) / (2 * E), (a.z - b.z) / (2 * E));
    // a step along the wave keeps its distance to the crest, so the line's own bend is part of the slope
    this.shape(x + E, k, this.shA); this.shape(x - E, k, this.shB);
    this.lift(x + E, s, this.state(x + E, k, this.shA.c, this.tmpA), this.shA, a); this.lift(x - E, s, this.state(x - E, k, this.shB.c, this.tmpB), this.shB, b);
    set3(o.ex, (a.x - b.x) / (2 * E), (a.y - b.y) / (2 * E), (a.z - b.z) / (2 * E));
    // up = across x along: points out of the water, also under the lip
    const { es, ex } = o, nx = es.y * ex.z - es.z * ex.y, ny = es.z * ex.x - es.x * ex.z, nz = es.x * ex.y - es.y * ex.x, l = Math.hypot(nx, ny, nz) || 1;
    set3(o.n, nx / l, ny / l, nz / l); return o;
  }

  /** Where the water resting at (x, z) is now. Returns how white it is. */
  point(x: number, z: number, o: Vec3): number {
    const k = this.lineOf(x, z), sh = this.shape(x, k, this.shA), s = this.behind(z, sh);
    return this.lift(x, s, this.state(x, k, sh.c, this.tmpA), sh, o);
  }

  /** The topmost water above the spot (x, z) seen from the sky: its height, or a full `Spot` when asked. */
  heightAt(x: number, z: number, o?: Spot): number {
    let rx = x, top = -99, best = 0, slope = 0; const k = this.lineOf(x, z), a = this.q;
    for (let pass = 0; pass < 2; pass++) { // the wave leans, so the water above x may rest a little to the side
      const sh = this.shape(rx, k, this.shA), st = this.state(rx, k, sh.c, this.tmpA), s0 = this.behind(z, sh); top = -99;
      const lo = st.amp > 1.1 ? -HALF : S_FRONT - 14, hi = st.amp > 1.1 ? HALF : S_BACK + 6; if (st.amp <= 1.1 && (s0 < S_FRONT - 12 || s0 > S_BACK + 4)) { this.lift(rx, s0, st, sh, a); top = a.y; best = s0; break; }
      let py = 0, pz = 0, ps = 0;
      for (let i = 0; i <= 72; i++) { const s = lerp(lo, hi, i / 72); this.lift(rx, s, st, sh, a); if (i && (pz - z) * (a.z - z) <= 0) { const f = (z - pz) / (a.z - pz || 1e-6), y = lerp(py, a.y, f); if (y > top) { top = y; best = lerp(ps, s, f); slope = (s - ps) / (a.z - pz || 1e-6); } } pz = a.z; py = a.y; ps = s; }
      if (top < -90) { this.lift(rx, s0, st, sh, a); top = a.y; best = s0; }
      this.lift(rx, best, st, sh, a); if (slope) { best += clamp((z - a.z) * slope, -0.4, 0.4); this.lift(rx, best, st, sh, a); top = a.y; } if (Math.abs(x - a.x) < 0.015) break; rx += x - a.x;
    }
    if (o) this.at(rx, k, best, o); return top;
  }
}
const set3 = (o: Vec3, x: number, y: number, z: number): void => { o.x = x; o.y = y; o.z = z; };
