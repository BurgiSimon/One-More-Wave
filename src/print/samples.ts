// What is kept of a ride: where the board was on the wave twenty times a second,
// in seven bytes. Values and steps: design/gdd/beach-and-print.md, rule 5.

import { clamp } from '../core/math.ts';

/** One moment of a ride. Lengths in metres. */
export interface Sample {
  /** Along the wave, from the least to the most; grows the way the ride ended up going. */ a: number;
  /** The board above the trough, and the lip above it. */ h: number; lip: number;
  /** Push on the rail, 0..1. */ rail: number;
  /** Hour of the day, 0..24. */ hour: number;
  /** TUBE, AIR, FALL; full turns in the air from bit 4 up. */ flags: number;
}
export const TUBE = 1, AIR = 2, FALL = 4, BYTES = 7;
/** Letters in the longest ride that is taken back from what a browser kept: 4,096 moments. The game never writes over 2,400. */
export const LONGEST = Math.ceil((4096 * BYTES) / 3) * 4;
export const turnsOf = (flags: number): number => flags >> 4;
export const flagsOf = (tube: boolean, air: boolean, turns: number): number => (tube ? TUBE : 0) | (air ? AIR : 0) | (clamp(turns, 0, 15) << 4);

const PER_METRE = 20, HOUR = 256 / 24, byte = (v: number): number => clamp(Math.round(v), 0, 255);

/** Samples as text. What comes back from `unpack` packs to the same text again. */
export function pack(list: readonly Sample[]): string {
  let text = ''; for (const s of list) { const a = clamp(Math.round(s.a * PER_METRE), 0, 65535); text += String.fromCharCode(a >> 8, a & 255, byte(s.h * PER_METRE), byte(s.lip * PER_METRE), byte(s.rail * 255), Math.round(s.hour * HOUR) & 255, s.flags & 255); } return btoa(text);
}
export function unpack(data: string): Sample[] {
  const t = atob(data), at = (i: number): number => t.charCodeAt(i), out: Sample[] = [];
  for (let i = 0; i + BYTES <= t.length; i += BYTES) out.push({ a: ((at(i) << 8) | at(i + 1)) / PER_METRE, h: at(i + 2) / PER_METRE, lip: at(i + 3) / PER_METRE, rail: at(i + 4) / 255, hour: at(i + 5) / HOUR, flags: at(i + 6) }); return out;
}

/** Hours lie on a circle: the way from a to b over midnight when that is shorter. */
export const hourBetween = (a: number, b: number, t: number): number => { const d = ((b - a + 36) % 24) - 12; return (((a + d * t) % 24) + 24) % 24; };

const RAIL = 0.1, LIP = 0.3;
/**
 * Leaves out what a straight line between its neighbours says as well
 * (Ramer, Douglas and Peucker): the path within `tolerance` metres, the rail
 * within a tenth, every change of flags. Coarser again until `most` are left.
 */
export function thin(list: readonly Sample[], tolerance = 0.12, most = 320): Sample[] {
  const n = list.length; if (n < 3) return [...list];
  let forced = 2; for (let i = 1; i < n; i++) if (list[i]!.flags !== list[i - 1]!.flags) forced += 2; // these stay however coarse it gets
  for (let tol = tolerance; ; tol *= 1.5) {
    const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; for (let i = 1; i < n; i++) if (list[i]!.flags !== list[i - 1]!.flags) keep[i] = keep[i - 1] = 1;
    const jobs: [number, number][] = []; for (let i = 1, from = 0; i < n; i++) if (keep[i]) { jobs.push([from, i]); from = i; }
    while (jobs.length) {
      const [i, j] = jobs.pop()!, p = list[i]!, q = list[j]!, dx = q.a - p.a, dy = q.h - p.h, l = dx * dx + dy * dy; let worst = 1, at = -1;
      for (let k = i + 1; k < j; k++) { const s = list[k]!, t = l > 0 ? clamp(((s.a - p.a) * dx + (s.h - p.h) * dy) / l, 0, 1) : 0, off = Math.hypot(s.a - p.a - dx * t, s.h - p.h - dy * t) / tol, along = (k - i) / (j - i), e = Math.max(off, (Math.abs(s.rail - p.rail - (q.rail - p.rail) * along) / RAIL) * (tolerance / tol), (Math.abs(s.lip - p.lip - (q.lip - p.lip) * along) / LIP) * (tolerance / tol)); if (e > worst) { worst = e; at = k; } }
      if (at > 0) { keep[at] = 1; jobs.push([i, at], [at, j]); }
    }
    const out = list.filter((_, i) => keep[i]); if (out.length <= Math.max(most, forced)) return out;
  }
}
