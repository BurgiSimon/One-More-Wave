// How far the water runs up the sand. Each line of swell sends one long tongue
// and a smaller one after it; both come fast and leave slowly. The shader in
// src/beach/sand.ts says the same in its own words, the one in src/places/paint.ts
// is told.

import { CELERITY, GAP, type Sea } from './sea.ts';

/** Seconds between two lines of swell. */
export const PERIOD = GAP / CELERITY;
/** The tongues of one line: seconds after the crest, and how high the water climbs, metres above rest. */
export const TONGUES = [{ at: 0, high: 0.27 }, { at: 7.1, high: 0.17 }] as const;
export const UP = 2.1, DOWN = 5.6;

/** 0..1..0 over the life of a tongue, `t` seconds old. */
export const tongue = (t: number): number => (t < 0 || t > UP + DOWN ? 0 : t < UP ? Math.sin(((t / UP) * Math.PI) / 2) : Math.cos((((t - UP) / DOWN) * Math.PI) / 2) ** 2);
/** Seconds since a crest passed (x, z). */
export function crestAge(sea: Sea, x: number, z: number): number { const past = (z - sea.delay(x, z) + CELERITY * sea.t) / GAP; return (past - Math.floor(past)) * PERIOD; }
/** The same, and which line of swell it was. */
export function sinceCrest(sea: Sea, x: number, z: number): { t: number; line: number } { const past = (z - sea.delay(x, z) + CELERITY * sea.t) / GAP, line = Math.floor(past); return { t: (past - line) * PERIOD, line }; }
/** Height the water reaches on the sand at this moment, metres above rest. */
export function reachAt(t: number): number { let high = 0; for (const q of TONGUES) high = Math.max(high, q.high * Math.max(tongue(t - q.at), tongue(t - q.at + PERIOD))); return high; }
