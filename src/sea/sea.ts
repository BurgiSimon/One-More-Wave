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
import { hash2, noise1 } from '../core/rng.ts';
import { Comb, Strip, type Field } from './field.ts';
import { BACK, FRONT, grown, LIP, lookUp, MOST, onTable, pushes, readProfile, S_BACK, S_FRONT, uAtRest } from './profile.ts';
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
/** Places along one line of swell, from left to right, and what the line does at each. One place or hundreds: the sums are written once, for a row (`Sea.row`). They stand in lists because a number that a function hands back is put in a box, and thousands of boxes a picture are garbage. */
export class Row {
  readonly n: number; readonly x: Float64Array;
  /** As in LineShape. */ readonly c: Float64Array; readonly b: Float64Array; readonly a: Float64Array; readonly sx: Float64Array; readonly sz: Float64Array;
  /** As in LineState; `brk` counts the waves of the line from 1. */ readonly amp: Float64Array; readonly phase: Float64Array; readonly hollow: Float64Array; readonly base: Float64Array; readonly d: Float64Array; readonly near: Float64Array; readonly side: Float64Array; readonly brk: Uint8Array;
  /** For the picture alone, which must not end light at a line: `d`, only that a curl does not stop to count where its power is spent but moves away, up to SPENT metres; and `side`, only that it goes from 1 to -1 through 0 where one curl hands over to the next. She knows nothing of either. */ readonly shine: Float64Array; readonly turn: Float64Array;
  /** `Sea.over` for this line, the next and the last. */ readonly own: Float64Array; readonly next: Float64Array; readonly last: Float64Array;
  /** The ground along these places and 3 m to the right and left of them, how tall it lets the sea stand, and where their z lie on its grid. */ ground: { readonly here: Strip; readonly right: Comb; readonly left: Comb } | null = null; readonly z: Comb;
  /** What one wave does at each place: `amount`, its size, power and hollowness there, metres to its curl as they are and for a wave of size 1, which curl, how much of the right one (0..1), how far it is spent. */
  readonly much: Float64Array; readonly size: Float64Array; readonly power: Float64Array; readonly hol: Float64Array; readonly far: Float64Array; readonly nigh: Float64Array; readonly way: Float64Array; readonly half: Float64Array; readonly spent: Float64Array;
  /** The phase `r` was worked out for; NaN: none. */ to = NaN; /** Sums on the way. */ readonly f: Float64Array; readonly r: Float64Array; readonly v: Float64Array; readonly lee: Float64Array; readonly quiet: Float64Array; readonly many: Uint8Array; readonly sum: Float64Array; readonly phases: Float64Array; readonly hollows: Float64Array;
  constructor(n: number) {
    const a = (): Float64Array => new Float64Array(n); this.n = n; this.x = a(); this.c = a(); this.b = a(); this.a = a(); this.sx = a(); this.sz = a(); this.amp = a(); this.phase = a(); this.hollow = a(); this.base = a(); this.d = a(); this.near = a(); this.side = a(); this.brk = new Uint8Array(n); this.shine = a(); this.turn = a(); this.own = a(); this.next = a(); this.last = a(); this.z = new Comb(n);
    this.much = a(); this.size = a(); this.power = a(); this.hol = a(); this.far = a(); this.nigh = a(); this.way = a(); this.half = a(); this.spent = a(); this.f = a(); this.r = a(); this.v = a(); this.lee = a(); this.quiet = a(); this.many = new Uint8Array(n); this.sum = a(); this.phases = a(); this.hollows = a();
  }
}
/** Metres a curl without any power seems further away than it is: there its light is gone. Full power begins at half. */ const SPENT = 110;
/** How a breaking wave stands at the places p to q of a row, before land has its say. */
function stand(b: Break, r: Row, p: number, q: number): void {
  const { x, much, size, power, hol, far, nigh, way, half: right, spent } = r, { xl, xr, sizeL, sizeR, powerL, powerR, hollowL, hollowR, hill, last } = b, wide = 34 * Math.max(1, b.size), born = b.born ? 1 : 0;
  for (let c = p; c < q; c++) {
    const ahead = x[c]! - xr, before = xl - x[c]!, d = Math.max(ahead, before), half = smooth(-wide, wide, ahead - before), whole = lerp(sizeL, sizeR, half), g = Math.max(1, whole), l = g === 1 ? d : d / g ** LONGER, m = l / 62, reach = d > 0 ? (1 / (1 + m * m)) * (1 - smooth(110, 185, l)) : 1 - 0.3 * smooth(-20, -110, l), pow = lerp(powerL, powerR, half), gone = smooth(-16, -34, d / g);
    much[c] = whole * reach * smooth(0, 1, Math.max(hill, pow) + 0.5 * gone * born) * (1 - 0.9 * smooth(-70, -170, l)) * last; size[c] = whole; power[c] = pow; hol[c] = lerp(hollowL, hollowR, half); far[c] = d; nigh[c] = d / g; way[c] = ahead > before ? 1 : -1 /* halfway between the two curls one side turns into the other */; right[c] = half; spent[c] = gone;
  }
}
/** Lets the `nr`th wave of the line into the places p to q of a row, after `stand`. */
function join(nr: number, r: Row, p: number, q: number, giants: boolean): void {
  const { amp, phase, hollow, d, near, side, brk, lee, many, sum, phases, hollows, much, size, power, hol, far, nigh, way, half, spent, shine, turn } = r;
  for (let c = p; c < q; c++) {
    const w = lee[c]!; if (w < 0.01) continue; const high = much[c]! * w, pow = power[c]!, m = far[c]!, more = giants ? r.own[c]! : 0, least = more > 0.3 ? 0.6 * (1 + more) : 0; // on a giant the curl of a small wave running into it is only foam: it must not count as the curl she rides
    // (the sums are begun by the second wave: a power is the dearest thing here) deep in the white water the wave is spent whatever the reef does; near the curl it follows the reef's power. Water too low for a tube throws none
    const full = phaseAt(nigh[c]!, hol[c]!), ph = lerp(full * smooth(0, 0.8, pow), full, spent[c]!), ho = hol[c]! * smooth(0.45, 0.95, pow) * smooth(0.4, 0.6, size[c]! * w); if (many[c]!++) { if (many[c] === 2) { const u = amp[c]! ** 4; sum[c] = u; phases[c] = u * phase[c]!; hollows[c] = u * hollow[c]!; } const u = high ** 4; sum[c]! += u; phases[c]! += u * ph; hollows[c]! += u * ho; }
    const curl = pow > 0.35 && m < d[c]! && high > least; if (curl) { d[c] = m; near[c] = nigh[c]!; }
    const gone = Math.max(smooth(0.5, 0, pow), smooth(0.35, 0.05, much[c]!), more && smooth(0.15, 0.45, more) * smooth(0.8 * (1 + more), 0.5 * (1 + more), much[c]!)), light = Math.min(m, 0) * (1 - gone) + Math.max(m, 0) + SPENT * gone, over = shine[c]! - light; turn[c] = lerp(turn[c]!, clamp(4 * half[c]! - 2, -1, 1), smooth(-12, 12, over)); if (over > 0) shine[c] = light;
    if (brk[c]! && high <= amp[c]!) { if (curl) side[c] = way[c]!; continue; } phase[c] = ph; hollow[c] = ho; amp[c] = high; side[c] = way[c]!; brk[c] = nr;
  }
}
const ONE = new Row(1);
/** How tall a breaking wave stands at x, before land has its say. */
export function amount(b: Break, x: number): number { ONE.x[0] = x; stand(b, ONE, 0, 1); return ONE.much[0]!; }
/** How a line of swell is never even along its length: `noise1` with a bump every so many metres, other ones on every line. The bumps are kept: the same few come back a thousand times a picture. */
class Bumps {
  private readonly at = Int32Array.from({ length: 256 }, (_, i) => i + 1) /* none yet */; private readonly high = new Float64Array(256); private readonly seed: number; private readonly long: number; private readonly shift: number;
  constructor(seed: number, long: number, shift: number) { this.seed = seed; this.long = long; this.shift = shift; }
  along(x: Float64Array, k: number, out: Float64Array): void {
    const { at, high, long, shift, seed } = this;
    for (let c = 0; c < x.length; c++) {
      const v = x[c]! / long + k * shift, i = Math.floor(v), f = v - i, w = f * f * f * (f * (f * 6 - 15) + 10), p = i & 255, q = (i + 1) & 255; if (at[p] !== i) { at[p] = i; high[p] = hash2(i, 17, seed); } if (at[q] !== i + 1) { at[q] = i + 1; high[q] = hash2(i + 1, 17, seed); }
      out[c] = (high[p]! * (1 - w) + high[q]! * w) * 2 - 1;
    }
  }
}
/** `s` counts the drawn sheet, 104 of it between two crests; a giant is measured in true metres, or it would be as steep as its strip is wide. */
const metresOf = (s: number, st: LineState, sh: LineShape): number => { const w = smooth(1, 1.6, st.amp); return w === 0 ? s : s + w * (s * (sh.b + sh.a * s) - s); };
/** The place on the table of the water at `s`. */
const placeOf = (s: number, st: LineState, sh: LineShape): number => onTable(metresOf(s, st, sh), grown(st.amp, st.phase));
const prof = new Float64Array(3), hump = new Float64Array(3), /** What the methods of the sea hand to each other: x, metres behind the crest, how white the water is there, z of the crest. */ drop = new Float64Array(4), /** For `pull`: x and z in, metres out. */ held = new Float64Array(3);
/** The places behind the crest where `heightAt` looks, on a small wave and on a tall one, and how far a swell pushes the water there. */
const LOOK = 72, LOOKS = [[S_FRONT - 14, S_BACK + 6], [-HALF, HALF]].map(([lo, hi]) => { const s = Float64Array.from({ length: LOOK + 1 }, (_, i) => lerp(lo!, hi!, i / LOOK)); return { s, swell: s.map((v) => { readProfile(uAtRest(v), 0, 0, hump); return v > S_FRONT && v < S_BACK ? hump[0]! : 0; }) }; }), LOOK_AT = new Float64Array(LOOK + 1), LOOK_Z = new Float64Array(LOOK + 1);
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
  /** Both as maps of the ground, for whole rows at once; `delay` and `swellAt` are what they were made into. */ private maps: { held: Field; tall: Field; delay: Sea['delay']; swellAt: Sea['swellAt'] } | null = null;
  /** Lets the sea lie over a ground: how it holds the swell back, and how tall it lets it stand. Both maps have the same grid. */
  lie(held: Field, tall: Field): void { this.delay = (x, z) => held.read(x, z); this.swellAt = (x, z) => tall.read(x, z); this.maps = { held, tall, delay: this.delay, swellAt: this.swellAt }; }
  private readonly seed: number;
  /** Those taller than a line of swell is wide, the first `tall` of the list: a list that is emptied and filled again is garbage. */ private readonly giants: Break[] = []; private tall = 0;
  /** The waves breaking on the line asked for last, the first `some` of the list: almost every question comes many times for the same line. */ private readonly few: Break[] = []; private some = 0; private fewK = NaN; private fewOf = -1; /** How tall this line stands among its neighbours. */ private group = 0;
  /** Along a line it is never even. */ private readonly long: Bumps; private readonly short: Bumps; private readonly one = new Row(1);
  private readonly tmpA = lineState(); private readonly tmpB = lineState();
  private readonly shA = lineShape(); private readonly shB = lineShape(); private readonly shC = lineShape();
  private readonly q = v3(); private readonly q2 = v3();
  constructor(seed = 7) { this.seed = seed; this.long = new Bumps(seed + 1, 130, 7.7); this.short = new Bumps(seed + 2, 47, 3.1); }

  /** To be called when the x of a row have changed. */
  place(r: Row): void {
    r.to = NaN; const { maps } = this; if (!maps) return; const { held } = maps, g = r.ground ??= { here: new Strip(new Comb(r.n), held), right: new Comb(r.n), left: new Comb(r.n) }; held.comb(r.x, 0, g.here.x); held.comb(r.x, 3, g.right); held.comb(r.x, -3, g.left); g.here.now++;
  }
  /** What line k does at every place of a row: `shape`, and `state` at its crest. From one line to the next it is cheaper than from any other. */
  row(r: Row, k: number): void { this.beside(r, k); this.lay(r, k); this.stir(r, k); }
  /** `over` for this line and its two neighbours. */
  private beside(r: Row, k: number): void { if (!this.tall) return; this.overs(r, k, r.own); this.overs(r, k + 1, r.next); this.overs(r, k - 1, r.last); }
  private overs(r: Row, k: number, o: Float64Array): void {
    const { n, x, much } = r, { giants, reach, tall } = this; o.fill(0); let any = false;
    for (let i = 0; i < tall; i++) { const b = giants[i]!; if (b.line !== k) continue; const from = reach[2 * i]!, to = reach[2 * i + 1]!; let p = 0; while (p < n && x[p]! <= from) p++; let q = p; while (q < n && x[q]! < to) q++; if (p === q) continue; any = true; stand(b, r, p, q); for (let c = p; c < q; c++) o[c] = Math.max(o[c]!, much[c]! - 1); }
    if (any) for (let c = 0; c < n; c++) o[c] = Math.min(o[c]!, MOST - 1);
  }
  /** LineShape at every place; `beside` comes before it. */
  private lay(r: Row, k: number): void {
    const at = k * GAP - CELERITY * this.t, { n, x, c: mid, f, r: rear, v, a, b, sx, sz, ground } = r, { maps, delay } = this, quick = maps && ground && maps.delay === delay, giants = this.tall > 0;
    for (let h = 0; h < 3; h++) { // the z where the swell has this phase: in the middle of the line, in front and behind
      const o = h ? (h > 1 ? rear : f) : mid, to = h ? (h > 1 ? at + HALF : at - HALF) : at; if (h === 1 && r.to === to) { f.set(rear); continue; } // where the line before ends this one begins
      for (let c = 0; c < n; c++) o[c] = to; for (let i = 0, moved = true; i < 3 && moved; i++) { if (quick) { maps.held.comb(o, 0, r.z); maps.held.along(ground.here, r.z, v); } else for (let c = 0; c < n; c++) v[c] = delay(x[c]!, o[c]!); moved = false; for (let c = 0; c < n; c++) { const z = to + v[c]!; if (z !== o[c]) { o[c] = z; moved = true; } } }
    }
    r.to = at + HALF;
    for (let c = 0; c < n; c++) {
      let front = f[c]! - mid[c]!, back = rear[c]! - mid[c]!; if (giants) { const own = r.own[c]!, next = r.next[c]!, last = r.last[c]!; front += BACK * last - FRONT * own; back += BACK * own - FRONT * next; } // a giant takes the room of the flat water before and behind it
      b[c] = (back - front) / GAP; a[c] = (back + front) / (2 * HALF * HALF);
    }
    if (quick) { maps.held.comb(mid, 0, r.z); maps.held.spots(ground.right, r.z, f); maps.held.spots(ground.left, r.z, v); } else for (let c = 0; c < n; c++) { f[c] = delay(x[c]! + 3, mid[c]!); v[c] = delay(x[c]! - 3, mid[c]!); }
    for (let c = 0; c < n; c++) { const dx = (f[c]! - v[c]!) / 6, l = Math.sqrt(dx * dx + 1); sx[c] = -dx / l; sz[c] = 1 / l; }
  }
  /** LineState at every place, for a crest at c; `beside` comes before it. */
  private stir(r: Row, k: number): void {
    const { n, x, c: mid, v: open, lee, quiet, amp, phase, hollow, base, d, near, side, shine, turn, brk, many, sum, phases, hollows } = r, { maps, few, long, short } = this, giants = this.tall > 0;
    if (k !== this.fewK || this.fewOf !== this.breaks.length) { this.fewK = k; this.fewOf = this.breaks.length; this.some = 0; for (const b of this.breaks) if (b.line === k) few[this.some++] = b; this.group = noise1(k * 0.37 + 5.1, this.seed); }
    if (maps && r.ground && maps.swellAt === this.swellAt) { maps.tall.comb(mid, 0, r.z); maps.tall.spots(r.ground.here.x, r.z, open); } else for (let c = 0; c < n; c++) open[c] = this.swellAt(x[c]!, mid[c]!);
    long.along(x, k, sum); short.along(x, k, phases); const tall = this.tallness(k), group = 0.72 + 0.28 * this.group; // swell comes in groups: some lines stand taller, and along a line it is never even
    for (let c = 0; c < n; c++) {
      const beside = giants ? 1 - smooth(1.15, 2.1, Math.max(r.last[c]!, r.next[c]!)) : 1; base[c] = 0.34 * (group + 0.2 * sum[c]! + 0.1 * phases[c]!) * open[c]! * tall * beside; quiet[c] = beside; lee[c] = smooth(0.12, 0.5, open[c]!); // an island in the way takes a breaking wave out as well
      amp[c] = phase[c] = hollow[c] = 0; d[c] = near[c] = shine[c] = 999; side[c] = turn[c] = 1; brk[c] = 0; many[c] = 0; sum[c] = phases[c] = hollows[c] = 0;
    }
    for (let i = 0; i < this.some; i++) {
      const b = few[i]!, reach = 190 * Math.max(1, b.size) ** LONGER, lo = b.xl - reach, hi = b.xr + reach; let p = 0; while (p < n && x[p]! < lo) p++; let q = p; while (q < n && x[q]! <= hi) q++; if (p === q) continue; stand(b, r, p, q); join(i + 1, r, p, q, giants);
    }
    for (let c = 0; c < n; c++) {
      if (many[c]! > 1 && sum[c]! > 1e-12) { phase[c] = phases[c]! / sum[c]!; hollow[c] = hollows[c]! / sum[c]!; } // where an old wave's foam meets a new wave the one turns into the other, without a step
      amp[c]! *= quiet[c]!; base[c]! *= 1 - 0.75 * clamp01(amp[c]!); // the lines beside a giant lie down
    }
  }

  /** `delay` at held[0], held[1], into held[2]. */
  private pull(): void { const { maps } = this; if (maps && maps.delay === this.delay) maps.held.look(held); else held[2] = this.delay(held[0]!, held[1]!); }
  /** z of line k's crest at x: where the swell has this phase. */
  crestZ(k: number, x: number): number { const at = k * GAP - CELERITY * this.t; let z = at; held[0] = x; for (let i = 0; i < 3; i++) { held[1] = z; this.pull(); const to = at + held[2]!; if (to === z) break; z = to; } return z; }
  /** Metres line k has come since its crest passed the tip of a reef; negative: still on its way. */
  travel(tip: { readonly x: number; readonly z: number }, k: number): number { return tip.z - this.delay(tip.x, tip.z) - k * GAP + CELERITY * this.t; }
  /** The line whose stretch of water rests at (x, z). */
  lineOf(x: number, z: number): number {
    held[0] = drop[0] = x; held[1] = z; this.pull(); const k = Math.round((z - held[2]! + CELERITY * this.t) / GAP) | 0; if (!this.tall) return k; const sh = this.lies(k, this.shC), d = z - sh.c;
    return d > HALF * (sh.b + sh.a * HALF) ? k + 1 : d < -HALF * (sh.b - sh.a * HALF) ? k - 1 : k; // a giant reaches past the middle between two lines
  }
  /** How line k lies at x. */
  shape(x: number, k: number, o: LineShape): LineShape { drop[0] = x; return this.lies(k, o); }
  /** The same at drop[0]. */
  private lies(k: number, o: LineShape): LineShape { const r = this.go(k); if (!this.laid) { this.lay(r, k); this.laid = true; } return shapeOf(r, o); }
  /** Metres behind the crest for a rest place at z, the other way round from `shape`. */
  behind(z: number, sh: LineShape): number { const d = z - sh.c; if (Math.abs(sh.a) < 1e-7) return d / sh.b; return (-sh.b + Math.sqrt(Math.max(1e-6, sh.b * sh.b + 4 * sh.a * d))) / (2 * sh.a); }

  /** To be called when the list of breaking waves has changed, or a wave in it. */
  recount(): void {
    const { giants } = this; this.counted++; this.fewOf = -1; this.tall = 0; for (const b of this.breaks) if (b.size > 1.15) giants[this.tall++] = b; if (this.reach.length < this.tall * 2) this.reach = new Float64Array(this.tall * 4);
    for (let i = 0; i < this.tall; i++) { const b = giants[i]!, wide = 62 * Math.sqrt(b.size - 1) * b.size ** LONGER; this.reach[2 * i] = b.xl - wide; this.reach[2 * i + 1] = b.xr + wide; }
  }
  /** Between which x each of the giants stands over size 1: beyond that `amount` is below 1 for certain, and nobody has to ask. */ private reach = new Float64Array(16);
  /** How much bigger than size 1 line k stands at x, 0 for all but giants. */
  over(x: number, k: number): number { const { giants, reach } = this; let most = 0; for (let i = 0; i < this.tall; i++) if (giants[i]!.line === k && x > reach[2 * i]! && x < reach[2 * i + 1]!) most = Math.max(most, amount(giants[i]!, x) - 1); return Math.min(most, MOST - 1); }
  /** The places a rule names (metres of a wave of size 1) as `s` of this wave. */
  sOf(r: number, st: LineState, sh: LineShape): number { const g = Math.max(1, grown(st.amp, st.phase)), w = smooth(1, 1.6, st.amp), b = 1 + w * (sh.b - 1), a = w * sh.a, m = r * g; return Math.abs(a) < 1e-7 ? m / b : (-b + Math.sqrt(Math.max(1e-6, b * b + 4 * a * m))) / (2 * a); }
  /** What line k is doing at x, for a crest at z. */
  state(x: number, k: number, z: number, o: LineState): LineState { drop[0] = x; drop[3] = z; return this.does(k, o); }
  /** The same at drop[0], for a crest at drop[3]. */
  private does(k: number, o: LineState): LineState {
    const r = this.go(k), z = drop[3]!; if (z !== this.oneZ) { this.laid &&= r.c[0] === z; r.c[0] = this.oneZ = z; this.stir(r, k); this.oneBrk = r.brk[0] ? this.few[r.brk[0]! - 1]! : null; }
    o.amp = r.amp[0]!; o.phase = r.phase[0]!; o.hollow = r.hollow[0]!; o.base = r.base[0]!; o.d = r.d[0]!; o.near = r.near[0]!; o.side = r.side[0]!; o.brk = this.oneBrk; o.white = 0; return o;
  }
  /** `shape` and `state` at the crest of line k, x being at[0]; `rise` then says where the water at[1] metres behind it is, and how white. For whoever asks hundreds of times a picture: a number handed over is put in a box, one in a list is not. */
  both(at: Float64Array, k: number, sh: LineShape, st: LineState): void { drop[0] = at[0]!; this.lies(k, sh); drop[3] = sh.c; this.does(k, st); }
  rise(at: Float64Array, sh: LineShape, st: LineState, o: Vec3): number { drop[0] = at[0]!; drop[1] = at[1]!; this.raise(st, sh, o); return drop[2]!; }
  /** Where `one` is now: line, time and how often the waves were counted, whether its shape is worked out, and for a crest at which z its state. */
  private oneK = NaN; private oneT = NaN; private oneOf = -1; private laid = false; private oneZ = NaN; private oneBrk: Break | null = null; private oneDelay: unknown = null; private oneSwell: unknown = null; private counted = 0;
  /** Moves it to line k at drop[0], unless it is there already: the same place is asked for three or four times in a row. */
  private go(k: number): Row {
    const r = this.one, x = drop[0]!, of = this.counted * 4096 + this.breaks.length, same = x === r.x[0] && this.oneDelay === this.delay && this.oneSwell === this.swellAt; if (same && k === this.oneK && this.t === this.oneT && of === this.oneOf) return r;
    if (!same) { r.x[0] = x; this.oneDelay = this.delay; this.oneSwell = this.swellAt; this.place(r); } this.oneK = k; this.oneT = this.t; this.oneOf = of; this.laid = false; this.oneZ = NaN; this.beside(r, k); return r;
  }

  /** Where the water of line k resting drop[1] metres behind its crest at drop[0] is, for a known state. How white it is goes into drop[2]. */
  private raise(st: LineState, sh: LineShape, o: Vec3): void {
    const x = drop[0]!, s = drop[1]!, zr = sh.c + s * (sh.b + sh.a * s); let dy = 0.55 * (st.base / 0.34) * (Math.cos(LONG * (s - CREST_REST)) - TROUGH), dz = 0, white = 0;
    if (s > S_FRONT && s < S_BACK) { hump[0] = uAtRest(s); hump[1] = hump[2] = 0; lookUp(hump); dz = hump[0]! * st.base; dy += hump[1]! * st.base; }
    if (st.amp > 1e-4) { const u = uAtRest(placeOf(s, st, sh)); if (u > 0 && u < 1) { prof[0] = u; prof[1] = st.phase; prof[2] = st.hollow; lookUp(prof); dz += prof[0]! * st.amp; dy += prof[1]! * st.amp; white = prof[2]!; } }
    o.x = x + dz * sh.sx; o.y = dy + this.chop(x, zr); o.z = zr + dz * sh.sz; drop[2] = white;
  }

  /** The same for x and s, for whoever asks seldom; returns how white. */
  lift(x: number, s: number, st: LineState, sh: LineShape, o: Vec3): number { drop[0] = x; drop[1] = s; this.raise(st, sh, o); return drop[2]!; }

  /** The small uneven life of the water, centimetres. */
  chop(x: number, z: number): number { let y = 0; for (let i = 0; i < CHOP.length; i++) { const c = CHOP[i]!; y += c[0] * Math.sin(x * c[1] + z * c[2] + this.t * c[3]); } return y; }

  /** The edge of the falling lip of line k at x. */
  atLip(x: number, k: number, o: Spot): Spot { this.shape(x, k, o.sh); drop[3] = o.sh.c; this.does(k, o.st); return this.at(x, k, o.st.amp > 1 ? this.sOf(LIP, o.st, o.sh) : LIP * grown(o.st.amp, o.st.phase), o); }
  /** Where the face of line k at x first reaches height y, coming from the beach: its z. Infinity where it stays lower. */
  faceAt(x: number, k: number, y: number): number {
    const sh = this.shape(x, k, this.shA); drop[3] = sh.c; const st = this.does(k, this.tmpA), p = this.q; let pz = 0, py = 0;
    for (let i = 0; i <= 18; i++) { drop[1] = this.sOf(-15 + i * 0.9, st, sh); this.raise(st, sh, p); if (p.y >= y) return i ? lerp(pz, p.z, (y - py) / (p.y - py || 1)) : p.z; pz = p.z; py = p.y; }
    return Infinity;
  }
  /** Everything about the spot of water resting `s` metres behind the crest of line k at x. */
  at(x: number, k: number, s: number, o: Spot): Spot {
    while (s > HALF) { s -= GAP; k++; } while (s < -HALF) { s += GAP; k--; } const a = this.q, b = this.q2;
    this.shape(x, k, o.sh); drop[3] = o.sh.c; this.does(k, o.st); o.x = x; o.line = k; o.s = s; place(o); drop[1] = s; this.raise(o.st, o.sh, o.p); o.white = drop[2]!;
    drop[1] = s + E; this.raise(o.st, o.sh, a); drop[1] = s - E; this.raise(o.st, o.sh, b); slope(a, b, o.es);
    // a step along the wave keeps its distance to the crest, so the line's own bend is part of the slope
    drop[1] = s; drop[0] = x + E; this.lies(k, this.shA); drop[3] = this.shA.c; this.raise(this.does(k, this.tmpA), this.shA, a); drop[0] = x - E; this.lies(k, this.shB); drop[3] = this.shB.c; this.raise(this.does(k, this.tmpB), this.shB, b); slope(a, b, o.ex); up(o); return o;
  }

  /** Where the water resting at (x, z) is now. Returns how white it is. */
  point(x: number, z: number, o: Vec3): number {
    const k = this.lineOf(x, z), sh = this.lies(k, this.shA); drop[3] = sh.c; const st = this.does(k, this.tmpA);
    drop[1] = this.behind(z, sh); this.raise(st, sh, o); return drop[2]!;
  }

  /** The topmost water above the spot (x, z) seen from the sky: its height, or a full `Spot` when asked. */
  heightAt(x: number, z: number, o?: Spot): number {
    let rx = x, top = -99, best = 0, slope = 0; const k = this.lineOf(x, z), a = this.q;
    for (let pass = 0; pass < 2; pass++) { // the wave leans, so the water above x may rest a little to the side
      drop[0] = rx; const sh = this.lies(k, this.shA); drop[3] = sh.c; const st = this.does(k, this.tmpA), s0 = this.behind(z, sh); top = -99;
      const look = LOOKS[st.amp > 1.1 ? 1 : 0]!; if (st.amp <= 1.1 && (s0 < S_FRONT - 12 || s0 > S_BACK + 4)) { drop[1] = s0; this.raise(st, sh, a); top = a.y; best = s0; break; }
      // how far off the water is that rests at each place of the line; how high it is matters only where it crosses z
      drift(look, st, sh); for (let i = 1; i <= LOOK; i++) { const pz = LOOK_Z[i - 1]!, az = LOOK_Z[i]!; if ((pz - z) * (az - z) > 0) continue; const ps = look.s[i - 1]!, s = look.s[i]!; drop[1] = ps; this.raise(st, sh, a); const py = a.y; drop[1] = s; this.raise(st, sh, a); const f = (z - pz) / (az - pz || 1e-6), y = lerp(py, a.y, f); if (y > top) { top = y; best = lerp(ps, s, f); slope = (s - ps) / (az - pz || 1e-6); } }
      if (top < -90) { drop[1] = s0; this.raise(st, sh, a); top = a.y; best = s0; }
      drop[1] = best; this.raise(st, sh, a); if (slope) { best += clamp((z - a.z) * slope, -0.4, 0.4); drop[1] = best; this.raise(st, sh, a); top = a.y; } if (Math.abs(x - a.x) < 0.015) break; rx += x - a.x;
    }
    if (o) this.at(rx, k, best, o); return top;
  }
  /** The water nearest to a place in the air near a wave, for whoever is inside its curl or right before its face: how far the place is out of it, metres, below 0 within it. */
  nearest(x: number, y: number, z: number, o: Spot): number {
    let rx = x, best = 0; const k = this.lineOf(x, z), a = this.q;
    for (let pass = 0; pass < 2; pass++) {
      drop[0] = rx; const sh = this.lies(k, this.shA); drop[3] = sh.c; const st = this.does(k, this.tmpA), { s } = LOOKS[st.amp > 1.1 ? 1 : 0]!; let least = Infinity, pz = 0, py = 0;
      for (let i = 0; i <= LOOK; i++) { drop[1] = s[i]!; this.raise(st, sh, a); if (i) { const dz = a.z - pz, dy = a.y - py, f = clamp01(((z - pz) * dz + (y - py) * dy) / (dz * dz + dy * dy || 1)), off = Math.hypot(z - pz - f * dz, y - py - f * dy); if (off < least) { least = off; best = lerp(s[i - 1]!, s[i]!, f); } } pz = a.z; py = a.y; }
      drop[1] = best; this.raise(st, sh, a); rx += x - a.x;
    }
    this.at(rx, k, best, o); const { es, p } = o, on = ((z - p.z) * es.z + (y - p.y) * es.y) / (es.z * es.z + es.y * es.y || 1); this.at(rx, k, best + clamp(on, -0.5, 0.5), o); return (x - o.p.x) * o.n.x + (y - o.p.y) * o.n.y + (z - o.p.z) * o.n.z;
  }
}
/** The z of the water that rests at each of those places: `raise` without the heights. */
function drift(look: { readonly s: Float64Array; readonly swell: Float64Array }, st: LineState, sh: LineShape): void {
  const { s: at, swell } = look, { base, amp, phase } = st, { c, b, a, sz } = sh, g = grown(amp, phase), breaks = amp > 1e-4; if (breaks) { const w = smooth(1, 1.6, amp); for (let i = 0; i <= LOOK; i++) { const s = at[i]!; LOOK_AT[i] = onTable(w === 0 ? s : s + w * (s * (b + a * s) - s), g); } pushes(LOOK_AT, phase, st.hollow, LOOK_AT); }
  for (let i = 0; i <= LOOK; i++) { const s = at[i]!, swells = swell[i]! * base; LOOK_Z[i] = c + s * (b + a * s) + (breaks ? swells + LOOK_AT[i]! * amp : swells) * sz; }
}
/** Half of the step over which `at` measures a slope. */ const E = 0.22;
const slope = (a: Vec3, b: Vec3, o: Vec3): void => set3(o, (a.x - b.x) / (2 * E), (a.y - b.y) / (2 * E), (a.z - b.z) / (2 * E));
/** Where on its wave a spot is. */
const place = (o: Spot): void => { const { s, st, sh } = o; o.z = sh.c + s * (sh.b + sh.a * s); o.u = uAtRest(placeOf(s, st, sh)); o.m = metresOf(s, st, sh); o.big = Math.max(1, grown(st.amp, st.phase)); o.r = o.big > 1 ? onTable(o.m, o.big) : o.m; };
/** up = across x along: points out of the water, also under the lip */
const up = (o: Spot): void => { const { es, ex } = o, nx = es.y * ex.z - es.z * ex.y, ny = es.z * ex.x - es.x * ex.z, nz = es.x * ex.y - es.y * ex.x, l = Math.hypot(nx, ny, nz) || 1; set3(o.n, nx / l, ny / l, nz / l); };
const shapeOf = (r: Row, o: LineShape): LineShape => { o.c = r.c[0]!; o.b = r.b[0]!; o.a = r.a[0]!; o.sx = r.sx[0]!; o.sz = r.sz[0]!; return o; };
const set3 = (o: Vec3, x: number, y: number, z: number): void => { o.x = x; o.y = y; o.z = z; };
