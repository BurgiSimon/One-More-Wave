// The shape of a breaking wave, cut across: drawn by hand as a row of control
// points for each moment of breaking, blended smoothly, and baked into one table.
// Physics (CPU) and picture (GPU) read the same table, so what you see is what
// you ride. See docs/architecture/adr-0002-wave-surface.md.
//
// Across the wave runs `u`, 0 in front of the trough to 1 behind the back. A
// particle of water at rest sits at `restS(u)` metres from the crest line; the
// table says how far the wave lifts and pushes it: (dz, dy) for a wave of
// amplitude 1, which is a face of about 5 m.
//
// `phase` is the moment of breaking: 0 a swell standing up, 1 a wall, 2 the lip
// feathers, 3 it throws, 4 it lands (the tube), 5 it collapses, 6 a rolling
// bore, 7 spent. `hollow` blends from a crumbling wave (0) to a throwing one (1).

import { clamp, clamp01, lerp } from '../core/math.ts';

type P = readonly [z: number, y: number];

/**
 * Where each control point rests, metres from the crest line. Negative is the shore side.
 * Spaced so the water keeps about its own length as it is lifted: foam and streaks on it
 * run up the face at the wave's own speed instead of racing.
 */
/** Metres behind the crest where the water rests that becomes the edge of the falling lip. */
export const LIP = 7.1;
const REST: readonly number[] = [
  -21, -18, -15.4, -13, -10.8, -8.7, -6.7, -4.8, -2.9, -1.1, 0.6, 2.3, 4, 5.6, 7.1, 8.5, 9.9, 11.4, 13.2, 15.6, 18.6, 22, 25.5, 29, 32.5, 36, 39.5,
];
export const POINTS = REST.length;
const SPANS = POINTS - 3;

// Control points 3..22; the three at either end always rest, so the wave melts
// into the sea without a seam.
const HUMP: readonly P[] = [
  [-8.9, -0.2], [-7.2, -0.3], [-5.6, -0.25], [-4.1, 0.05], [-2.7, 0.5], [-1.4, 1.05], [-0.2, 1.65], [0.95, 2.2], [2.1, 2.65], [3.2, 2.95],
  [4.2, 3.05], [5.1, 3.02], [6.05, 2.9], [7.1, 2.7], [8.4, 2.35], [9.9, 1.9], [12, 1.3], [14.6, 0.7], [17.6, 0.25], [20.6, 0.05],
];
const WALL: readonly P[] = [
  [-9.2, -0.25], [-7.3, -0.5], [-5.2, -0.5], [-3.4, -0.1], [-1.9, 0.7], [-0.8, 1.8], [-0.15, 2.9], [0.2, 3.8], [0.45, 4.4], [0.9, 4.8],
  [1.6, 4.95], [2.5, 4.9], [3.5, 4.7], [4.6, 4.35], [5.9, 3.9], [7.5, 3.3], [9.6, 2.5], [12.4, 1.55], [15.8, 0.75], [19.4, 0.2],
];
const FEATHER: readonly P[] = [
  [-9.2, -0.25], [-7.3, -0.52], [-5.1, -0.55], [-3, -0.1], [-1.3, 0.8], [-0.15, 2.1], [0.25, 3.5], [-0.15, 4.5], [-1, 4.8], [-1.9, 4.6],
  [-2.6, 4.2], [-3, 3.9], [-2.6, 4.7], [-1.4, 5.25], [0.2, 5.45], [2.3, 5.2], [5.2, 4.3], [8.9, 2.9], [13.2, 1.4], [17.8, 0.4],
];
const THROW: readonly P[] = [
  [-9.2, -0.25], [-7.3, -0.55], [-5, -0.6], [-2.8, -0.1], [-0.9, 0.9], [0.3, 2.35], [0.25, 3.8], [-1, 4.75], [-2.7, 4.75], [-4.1, 4],
  [-5.1, 3], [-5.7, 2.1], [-5.45, 3.2], [-4.4, 4.5], [-2.5, 5.35], [0, 5.5], [3.2, 4.7], [7.4, 3.1], [12.1, 1.5], [17, 0.42],
];
const TUBE: readonly P[] = [
  [-9.2, -0.25], [-7.2, -0.55], [-4.9, -0.6], [-2.6, -0.1], [-0.6, 1], [0.45, 2.5], [0.1, 3.9], [-1.5, 4.75], [-3.6, 4.5], [-5.4, 3.2],
  [-6.5, 1.2], [-7, -0.8], [-7.2, 1.3], [-6.1, 3.7], [-4.1, 5.05], [-1.2, 5.4], [2.4, 4.6], [6.8, 3], [11.6, 1.45], [16.6, 0.4],
];
const COLLAPSE: readonly P[] = [
  [-10.4, 0], [-9.9, 0.05], [-9.5, 0.4], [-9.2, 1], [-8.9, 1.6], [-8.5, 2.2], [-7.9, 2.7], [-7.2, 3.1], [-6.4, 3.4], [-5.5, 3.6],
  [-4.5, 3.7], [-3.5, 3.72], [-2.4, 3.7], [-1.1, 3.6], [0.6, 3.45], [2.8, 3.1], [5.8, 2.45], [9.6, 1.6], [13.8, 0.8], [18.2, 0.25],
];
const scaled = (s: readonly P[], y: number, z = 0): P[] => s.map(([a, b]) => [a + z, b * y]);
const mixed = (a: readonly P[], b: readonly P[], t: number): P[] => a.map((p, i) => [lerp(p[0], b[i]![0], t), lerp(p[1], b[i]![1], t)]);

// The crumbling wave never throws: its crest rounds over and rolls down the face.
const CRUMBLE: readonly P[] = [
  [-9.1, -0.22], [-7.3, -0.45], [-5.4, -0.42], [-3.7, 0], [-2.3, 0.75], [-1.3, 1.75], [-0.75, 2.75], [-0.6, 3.6], [-0.35, 4.2], [0.2, 4.6],
  [1, 4.75], [2, 4.7], [3.1, 4.5], [4.3, 4.15], [5.7, 3.7], [7.4, 3.1], [9.7, 2.3], [12.6, 1.4], [16, 0.65], [19.5, 0.18],
];
const ROLL: readonly P[] = [
  [-9.1, -0.22], [-7.4, -0.42], [-5.7, -0.3], [-4.4, 0.2], [-3.6, 1], [-3.1, 1.9], [-2.6, 2.7], [-2, 3.35], [-1.3, 3.85], [-0.4, 4.2],
  [0.6, 4.35], [1.7, 4.32], [2.9, 4.15], [4.2, 3.85], [5.7, 3.4], [7.5, 2.85], [9.9, 2.1], [12.9, 1.25], [16.2, 0.58], [19.6, 0.16],
];
const BORE = scaled(COLLAPSE, 0.62, -0.6), SPENT = scaled(COLLAPSE, 0.24, -0.6);

export const PHASES = 8;
const THROWING: readonly (readonly P[])[] = [HUMP, WALL, FEATHER, THROW, TUBE, COLLAPSE, BORE, SPENT];
const CRUMBLING: readonly (readonly P[])[] = [HUMP, mixed(HUMP, WALL, 0.8), CRUMBLE, ROLL, mixed(ROLL, COLLAPSE, 0.6), scaled(COLLAPSE, 0.9), BORE, SPENT];

/** The table's size. Two families of `ROWS` rows, the crumbling one first. */
export const COLS = SPANS * 8 + 1, ROWS = (PHASES - 1) * 8 + 1;
export const TABLE_W = COLS, TABLE_H = ROWS * 2;

// Uniform cubic B-spline along u: smooth enough to surf on.
const bspline = (a: number, b: number, c: number, d: number, t: number): number => {
  const s = 1 - t, t2 = t * t;
  return (s * s * s * a + (3 * t2 * t - 6 * t2 + 4) * b + (3 * s * s * s - 6 * s * s + 4) * c + t2 * t * d) / 6;
};
// Catmull-Rom through the moments of breaking.
const catmull = (a: number, b: number, c: number, d: number, t: number): number =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

const alongU = (list: (i: number) => number, u: number): number => {
  const x = clamp01(u) * SPANS, i = Math.min(SPANS - 1, Math.floor(x));
  return bspline(list(i), list(i + 1), list(i + 2), list(i + 3), x - i);
};

/** Where the water at `u` rests, metres behind the crest line. */
export const restS = (u: number): number => alongU((i) => REST[i]!, u);
export const S_FRONT = restS(0), S_BACK = restS(1);

const REST_TABLE = Float32Array.from({ length: 1025 }, (_, i) => restS(i / 1024));
/** The `u` of the water resting at `s`. */
export function uAtRest(s: number): number {
  if (s <= S_FRONT) return 0; if (s >= S_BACK) return 1;
  let lo = 0, hi = 1024;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (REST_TABLE[m]! < s) lo = m; else hi = m; }
  return (lo + (s - REST_TABLE[lo]!) / (REST_TABLE[hi]! - REST_TABLE[lo]!)) / 1024;
}

/** How white the water is by itself at (u, phase), 0..1. */
function whiteness(u: number, phase: number, throwing: boolean): number {
  const at = (a: number, b: number): number => clamp01((u - a) / (b - a));
  const bump = (c: number, w: number): number => Math.exp(-(((u - c) / w) ** 2));
  const uTip = uAtRest(LIP), uTop = uAtRest(12), uToe = uAtRest(-13.6);
  const broken = clamp01(phase - 4) ; // 0 while there is a tube, 1 when it has collapsed
  const all = at(uToe - 0.02, uToe + 0.02) * (1 - at(uTop, uTop + 0.2)) * broken;
  if (throwing) return clamp01(Math.max(all, bump(uTip, 0.013) * clamp01(phase - 1.9) * 0.75, bump(uAtRest(-12), 0.045) * clamp01((phase - 3.75) / 0.25)));
  // the white roller eats its way down from the crest
  const edge = lerp(uAtRest(3), uToe, clamp01((phase - 1.7) / 3)), roll = at(edge - 0.015, edge + 0.03) * (1 - at(uTop, uTop + 0.15)) * clamp01((phase - 1.6) / 0.5);
  return clamp01(Math.max(all, roll));
}

/** The table: dz, dy, whiteness, spare; `TABLE_W` x `TABLE_H`. */
export const TABLE: Float32Array = bake();
function bake(): Float32Array {
  const out = new Float32Array(TABLE_W * TABLE_H * 4);
  [CRUMBLING, THROWING].forEach((family, f) => {
    // displacement of control point i at key moment k, padded with resting ends
    const at = (k: number, i: number, c: 0 | 1): number => {
      const shape = family[clamp(k, 0, PHASES - 1)]!, p = shape[i - 3];
      return p ? (c === 0 ? p[0] - REST[i]! : p[1]) : 0;
    };
    for (let r = 0; r < ROWS; r++) {
      const x = r / 8, k = Math.min(PHASES - 2, Math.floor(x)), t = x - k;
      const ctrl = (i: number, c: 0 | 1): number => catmull(at(k - 1, i, c), at(k, i, c), at(k + 1, i, c), at(k + 2, i, c), t);
      for (let q = 0; q < COLS; q++) {
        const u = q / (COLS - 1), o = ((r + f * ROWS) * COLS + q) * 4;
        out[o] = alongU((i) => ctrl(i, 0), u); out[o + 1] = alongU((i) => ctrl(i, 1), u); out[o + 2] = whiteness(u, x, f === 1);
      }
    }
  });
  return out;
}

/** Reads the table: `out` gets dz, dy, whiteness for a wave of amplitude 1. */
export function readProfile(u: number, phase: number, hollow: number, out: Float64Array): void {
  const x = clamp01(u) * (COLS - 1), y = clamp(phase, 0, PHASES - 1) * 8;
  const i = Math.min(COLS - 2, x | 0), j = Math.min(ROWS - 2, y | 0), fx = x - i, fy = y - j, h = clamp01(hollow);
  for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let f = 0; f < 2; f++) {
      const w = f ? h : 1 - h; if (w === 0) continue;
      const o = ((j + f * ROWS) * COLS + i) * 4 + c, up = o + COLS * 4;
      v += w * ((TABLE[o]! * (1 - fx) + TABLE[o + 4]! * fx) * (1 - fy) + (TABLE[up]! * (1 - fx) + TABLE[up + 4]! * fx) * fy);
    }
    out[c] = v;
  }
}
