// The hand that throws: everything the sources share. Counts depend on time and
// never on how many pictures a second there are.

import data from '../../../data/spray.json' with { type: 'json' };
import { clamp01, lerp } from '../../core/math.ts';
import { makeRng, type Rng } from '../../core/rng.ts';
import { airTime, GRAVITY, Pool, toss } from './pool.ts';

export const SPRAY = data;
export type Span = readonly number[];

/** Drips `rate` times a second. `pour` says how many fall due in this step, `ago` how many seconds ago number `i` of them did. */
export class Tap {
  private left = 0; private rate = 1; private n = 0;
  constructor(left = 0) { this.left = left; }
  pour(rate: number, dt: number): number { this.rate = rate; this.left += rate * dt; this.n = Math.floor(this.left); this.left -= this.n; return this.n; }
  ago(i: number): number { return (this.left + this.n - 1 - i) / this.rate; }
}

/** How torn a drop starts: a sheet that breaks up, a loose cluster, a fine sprinkle, a few streaks, one big drop. */
export const SHEET = 0.1, CLUSTER = 0.45, SPRINKLE = 0.75, STREAK = 0.85, SINGLE = 0.95;

export class Thrower {
  readonly drops: Pool; readonly mist: Pool; readonly rnd: Rng; ox = 0; oz = 0; private readonly o = toss();
  constructor(seed: number, size: number) { this.rnd = makeRng(seed); this.drops = new Pool(Math.round(data.pool.drops * size)); this.mist = new Pool(Math.round(data.pool.mist * size)); }
  /** A number between the two of `s`; `pow` over 1 favours the first. */
  in(s: Span, pow = 1): number { return lerp(s[0]!, s[1]!, this.rnd() ** pow); }
  /** -1..1, mostly near 0. */
  around(): number { return this.rnd() + this.rnd() - 1; }
  /** Less when the air is full already: 1 .. 0. */
  get room(): number { return 1 - clamp01((this.drops.load - 0.72) / 0.25); }
  /** The same for mist; it starts sooner, because only distant waves ask. */
  get misty(): number { return 1 - clamp01((this.mist.load - 0.6) / 0.3); }
  /** For mist that is always there, along the crest: it makes room when something bigger needs it. */
  get spare(): number { return 1 - clamp01((this.mist.load - 0.78) / 0.14); }
  /** One drop, or a cluster of them: the finer, the sooner the air stops it (`air` below 1: it flies in a crowd that shelters it). It lives until it is back on the water at `floor`. */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, torn: number, light: number, glow: number, floor: number, ago: number, air = 1): boolean {
    const o = this.o, drag = (torn < 0.3 ? 0.45 : torn < 0.6 ? 0.75 : torn < 0.9 ? 1.6 : 0.3) * air; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.size = torn < 0.9 ? size : 0.02 + size * 0.14; o.torn = torn; o.light = light; o.glow = glow; o.floor = floor; o.ago = ago; o.drag = drag; o.sink = GRAVITY / drag; o.seed = this.rnd();
    o.life = Math.min(torn < 0.3 ? 0.95 : 2.6, Math.max(0.12, airTime(vy, y - floor, drag, o.sink))); return this.drops.add(o, this.ox, this.oz);
  }
  /** A soft puff that opens, drifts with the wind and is gone after `life` seconds. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, opaque: number, light: number, life: number, glow: number, floor: number, ago: number, drag = 1.7): boolean {
    const o = this.o; o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.size = size; o.torn = Math.min(data.opaque, opaque * data.opaque); o.light = light; o.glow = glow; o.floor = floor; o.ago = ago; o.drag = drag; o.sink = 0.25; o.seed = this.rnd(); o.life = life; return this.mist.add(o, this.ox, this.oz);
  }
  /** A bubble cloud under water: it rises to `top` and is gone. */
  bubble(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, top: number, glow: number): boolean {
    const o = this.o, rise = 0.7 + 0.6 * this.rnd(); o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.size = size; o.torn = this.rnd() < 0.5 ? CLUSTER : SPRINKLE; o.light = 0.55; o.glow = glow; o.floor = y - 2; o.ago = 0; o.drag = 3; o.sink = -rise; o.seed = this.rnd(); o.life = Math.min(1.8, Math.max(0.25, (top - y) / rise)); return this.drops.add(o, this.ox, this.oz);
  }
}
