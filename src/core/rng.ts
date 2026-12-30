// Repeatable chance: the same seed always gives the same sea.

export type Rng = () => number;

/** mulberry32: small, fast, good enough for scenery. */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A repeatable number 0..1 for a pair of whole numbers. */
export function hash2(i: number, j: number, seed = 0): number {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul((j | 0) + 0x165667b1, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth 1D noise, -1..1, one bump per unit. */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x), f = x - i, w = f * f * f * (f * (f * 6 - 15) + 10);
  return (hash2(i, 17, seed) * (1 - w) + hash2(i + 1, 17, seed) * w) * 2 - 1;
}

export const between = (r: Rng, a: number, b: number): number => a + (b - a) * r();
export const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
