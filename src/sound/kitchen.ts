// Cooks every sound once, a little at a time, while the title is up. What is
// needed first comes first: the surf can start before the band has tuned.

import data from '../../data/audio.json' with { type: 'json' };
import { db } from './dsp.ts';
import { bass, bell, choir, grit, keys, noiseLoop, pluck, room, shower, single, song, type Cooking, type Grit, type Layer, type Part, type Shower, type Sound } from './recipes.ts';

/** One sound to be cooked: `name` is `kind` or `kind.variant`. */
export interface Dish { name: string; rate: number; loop: boolean; /** Loudness is brought to -23 LUFS; echoes are not. */ level: boolean; cook(): Cooking }
interface LoopRow { secs: number; rate: number; small: number; seed: number; mono?: boolean; layers?: Layer[]; shower?: Shower; grit?: Grit; pops?: Shower }
interface ShotRow { many: number; spread: number; secs: number; rate: number; seed: number; parts: Part[] }
interface Rows { from: number; to: number; every: number; secs: number; rate: number }

export const LOOPS = data.loops as unknown as Record<string, LoopRow>, SHOTS = data.shots as unknown as Record<string, ShotRow>, BAND = data.band;
const FIRST = ['roarRoll', 'far', 'face', 'wind', 'rail', 'roarThrow', 'grain'], SOON = ['nylon', 'pad', 'press', 'room', 'thump', 'slap', 'stand', 'heave', 'lap', 'body', 'launch', 'spray', 'plunge', 'keys', 'bass', 'kick', 'tap', 'swirl', 'cave', 'fizzOld', 'fizzFresh', 'bubbles', 'spit', 'nylonBright'];

function* mix(a: Cooking, b: Cooking, gain: number): Cooking { const x = yield* a, y = yield* b; for (const [c, d] of x.entries()) for (let i = 0; i < d.length; i++) d[i]! += y[c]![i]! * gain; return x; }
const loop = (name: string, r: LoopRow, small: boolean): Dish => { const rate = small ? r.small : r.rate, ch = r.mono ? 1 : 2; return { name, rate, loop: true, level: true, cook: () => { const main = r.layers ? noiseLoop(rate, r.secs, r.layers, ch, r.seed) : r.shower ? shower(rate, r.secs, r.shower, ch, r.seed) : grit(rate, r.secs, r.grit!, ch, r.seed); return r.pops ? mix(main, shower(rate, r.secs, r.pops, ch, r.seed + 5), 8) : main; } }; };
/** Which notes of an instrument are cooked. */
export const rows = (kind: 'nylon' | 'keys' | 'pad' | 'bass', small: boolean): Rows => { const r: Rows & { phone?: Partial<Rows> } = BAND[kind]; return small && r.phone ? { ...r, ...r.phone } : r; };
/** The same short sound a little higher or lower. */
const bent = (parts: readonly Part[], semitones: number): Part[] => { const k = 2 ** (semitones / 12); return parts.map((p) => ({ ...p, f: p.f.map((f) => f! * k) as [number, number?] })); };
const steps = (r: Rows): number[] => { const out: number[] = []; for (let m = r.from; m <= r.to; m += r.every) out.push(m); return out; };

/** Everything there is to cook, in the order it is needed. On a phone (`small`) with fewer samples and one strength of pluck. */
export function menu(small = false): Dish[] {
  const out: Dish[] = [], one = (name: string, rate: number, cook: () => Cooking, more: Partial<Dish> = {}): void => { out.push({ name, rate, loop: false, level: true, cook, ...more }); };
  for (const [name, r] of Object.entries(LOOPS)) if (name !== '$about') out.push(loop(name, r, small));
  for (const [name, r] of Object.entries(SHOTS)) if (name !== '$about') for (let v = 0; v < r.many; v++) one(`${name}.${v}`, r.rate, () => single(r.rate, r.secs, bent(r.parts, (v - (r.many - 1) / 2) * r.spread), r.seed + v));
  const b = { nylon: rows('nylon', small), keys: rows('keys', small), pad: rows('pad', small), bass: rows('bass', small), room: BAND.room, cave: BAND.cave }; for (const m of steps(b.nylon)) { one(`nylon.${m}`, b.nylon.rate, () => pluck(b.nylon.rate, b.nylon.secs, m, false, 300 + m)); if (!small) one(`nylonBright.${m}`, b.nylon.rate, () => pluck(b.nylon.rate, b.nylon.secs, m, true, 400 + m)); }
  for (const m of steps(b.keys)) one(`keys.${m}`, b.keys.rate, () => keys(b.keys.rate, b.keys.secs, m)); for (const m of steps(b.bass)) one(`bass.${m}`, b.bass.rate, () => bass(b.bass.rate, b.bass.secs, m));
  for (const m of steps(b.pad)) one(`pad.${m}`, b.pad.rate, () => choir(b.pad.rate, b.pad.secs, m, 500 + m, BAND.pad.cents, BAND.pad.outer), { loop: true });
  one('room', b.room.rate, () => room(b.room.rate, small ? b.room.small : b.room.secs, b.room.from, b.room.to, 600, b.room.piece, b.room.join), { level: false }); one('cave', b.cave.rate, () => room(b.cave.rate, b.cave.secs, b.cave.from, b.cave.to, 610), { level: false });
  const l = data.bells; for (const m of l.midi) one(`bell.${m}`, l.rate, () => bell(l.rate, l.secs, m, l.partials, l.levels, l.t60)); for (const [i, n] of data.songs.notes.entries()) one(`song.${i}`, data.songs.rate, () => song(data.songs.rate, data.songs.secs, n));
  const rank = (d: Dish): number => { const k = d.name.split('.')[0]!, a = FIRST.indexOf(k), b2 = SOON.indexOf(k); return a >= 0 ? a : b2 >= 0 ? 20 + b2 : 90; }; return out.map((d, i) => ({ d, i })).sort((p, q) => rank(p.d) - rank(q.d) || p.i - q.i).map((p) => p.d);
}

/** The gain that brings a cooked sound to -23 LUFS, measured once by tools/listen.mjs; `small` lists only what differs on a phone. */
export function factor(name: string, small: boolean): number { const f = data.factors as Record<'large' | 'small', Record<string, number>>; return db((small ? f.small[name] : undefined) ?? f.large[name] ?? 0); }

/** Works through the menu in short bites and hands over each sound as it is done. */
export class Kitchen {
  private readonly dishes: Dish[]; private readonly serve: (d: Dish, s: Sound) => void; private readonly small: boolean; private at = 0; private pot: Cooking | null = null;
  constructor(small: boolean, serve: (d: Dish, s: Sound) => void) { this.small = small; this.dishes = menu(small); this.serve = serve; }
  get done(): boolean { return this.at >= this.dishes.length; }
  /** Cooks for about `ms`; false when nothing is left. */
  work(ms: number, now: () => number = () => performance.now()): boolean {
    const end = now() + ms;
    while (!this.done) {
      const d = this.dishes[this.at]!; this.pot ??= d.cook(); const r = this.pot.next();
      if (r.done) { const s = r.value, g = d.level ? factor(d.name, this.small) : 1; if (g !== 1) for (const e of s) for (let i = 0; i < e.length; i++) e[i]! *= g; this.serve(d, s); this.pot = null; this.at++; }
      if (now() >= end) break;
    }
    return !this.done;
  }
}
