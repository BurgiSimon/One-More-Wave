// Remembers the evening between visits: hour, way of the light, place, and the
// day's rides. Rule 11 of design/gdd/clock-and-light.md.

import { load, save } from '../core/store.ts';
import type { RideLine } from '../print/print.ts';

/** What is kept in `omw.day`. */
export interface Evening { readonly hour: number; readonly bearing: number; readonly x: number; readonly z: number; readonly rides: readonly RideLine[]; /** Hour the day's first ride began; null before it. */ readonly from: number | null }
const KEY = 'omw.day', VERSION = 1, EVERY = 10, num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi;

/** Keeps only what makes sense of what was stored. */
export function evening(v: unknown): Evening | null {
  if (typeof v !== 'object' || v === null) return null; const s = v as Record<string, unknown>; if (!num(s.hour, 0, 24) || !num(s.bearing, -4, 4) || !num(s.x, -1e7, 1e7) || !num(s.z, -1e7, 1e7)) return null;
  const ride = (r: unknown): boolean => typeof r === 'object' && r !== null && num((r as RideLine).way, -1, 1) && num((r as RideLine).n, 1, 4096) && typeof (r as RideLine).data === 'string';
  const whole = Array.isArray(s.rides) && s.rides.every(ride); return { hour: s.hour % 24, bearing: s.bearing, x: s.x, z: s.z, rides: whole ? (s.rides as RideLine[]).slice(0, 64) : [], from: whole && num(s.from, 0, 24) ? s.from : null };
}
/** The evening of the last visit, null on the first. */
export const recall = (): Evening | null => load(KEY, VERSION, evening);

/** Writes the evening down while the light moves, when it comes to rest, and when the page may close. */
export class Keeper {
  /** Writes nothing: the page was opened for a check, and the player's own evening stays as it was. */ off = false;
  private since = 0; private pull = 0; private readonly tell: () => Evening;
  constructor(tell: () => Evening) { this.tell = tell; }
  /** Every picture: how fast the light moves now. */
  step(dt: number, pull: number): void { const rest = pull === 0 && this.pull > 0; this.pull = pull; if (pull > 0) this.since += dt; if (rest || this.since >= EVERY) this.now(); }
  now(): void { this.since = 0; if (!this.off) save(KEY, VERSION, this.tell()); }
}
