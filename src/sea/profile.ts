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

import { clamp, clamp01, lerp, smooth } from '../core/math.ts';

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

/** The table's size. `FAMILIES` blocks of `ROWS` rows, from the crumbling wave to the throwing one. */
export const COLS = SPANS * 8 + 1, ROWS = (PHASES - 1) * 8 + 1, FAMILIES = 5;
export const TABLE_W = COLS, TABLE_H = ROWS * FAMILIES;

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
/** Where to begin looking in that table: its last entry before every eighth of a metre. */
const NEARLY = Int16Array.from({ length: Math.ceil((S_BACK - S_FRONT) * 8) + 1 }, (_, i) => { let lo = 0; while (lo < 1023 && REST_TABLE[lo + 1]! < S_FRONT + i / 8) lo++; return lo; });
/** The `u` of the water resting at `s`. */
export function uAtRest(s: number): number {
  if (s <= S_FRONT) return 0; if (s >= S_BACK) return 1; let lo = NEARLY[((s - S_FRONT) * 8) | 0]!; while (lo < 1023 && REST_TABLE[lo + 1]! < s) lo++;
  return (lo + (s - REST_TABLE[lo]!) / (REST_TABLE[lo + 1]! - REST_TABLE[lo]!)) / 1024;
}

const uTip = uAtRest(LIP), uTop = uAtRest(12), uToe = uAtRest(-13.6), uFoot = uAtRest(-12), uShoulder = uAtRest(3);
/** How white the water is by itself at (u, phase), 0..1. */
function whiteness(u: number, phase: number, throwing: boolean): number {
  const at = (a: number, b: number): number => clamp01((u - a) / (b - a));
  const bump = (c: number, w: number): number => Math.exp(-(((u - c) / w) ** 2));
  const broken = clamp01(phase - 4) ; // 0 while there is a tube, 1 when it has collapsed
  const all = at(uToe - 0.02, uToe + 0.02) * (1 - at(uTop, uTop + 0.2)) * broken;
  if (throwing) return clamp01(Math.max(all, bump(uTip, 0.013) * clamp01(phase - 1.9) * 0.75, bump(uFoot, 0.045) * clamp01((phase - 3.75) / 0.25)));
  // the white roller eats its way down from the crest
  const edge = lerp(uShoulder, uToe, clamp01((phase - 1.7) / 3)), roll = at(edge - 0.015, edge + 0.03) * (1 - at(uTop, uTop + 0.15)) * clamp01((phase - 1.6) / 0.5);
  return clamp01(Math.max(all, roll));
}

// Between two drawn shapes the points do not travel in straight lines: a tube would shrink through itself. What is
// blended is which way the skin of the water runs from point to point, and how far. So a lip unrolls instead.
const FIRST = 2, LAST = SPANS - 1, EDGES = LAST - FIRST; // the outermost points that never move, and the edges between
interface Skin { readonly way: readonly number[]; readonly long: readonly number[]; /** Its crest and its trough, metres. */ readonly high: number; readonly deep: number }
const point = (shape: readonly P[], i: number): P => shape[i - 3] ?? [REST[i]!, 0];
function skin(shape: readonly P[]): Skin {
  const way: number[] = [], long: number[] = [];
  for (let e = 0; e < EDGES; e++) {
    const a = point(shape, FIRST + e), b = point(shape, FIRST + e + 1), before = way[e - 1] ?? 0; let w = Math.atan2(b[1] - a[1], b[0] - a[0]);
    while (w - before > Math.PI) w -= Math.PI * 2; while (before - w > Math.PI) w += Math.PI * 2; // the way round never jumps
    way.push(w); long.push(Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { way, long, high: Math.max(...shape.map((p) => p[1])), deep: Math.min(...shape.map((p) => p[1])) };
}
/** The points again, from the first to the last that rest; what does not meet at the end is shared out along the way. */
function points(s: Skin): P[] {
  const at: [number, number][] = [[REST[FIRST]!, 0]], along = [0];
  for (let e = 0; e < EDGES; e++) { const [z, y] = at[e]!, l = s.long[e]!; at.push([z + Math.cos(s.way[e]!) * l, y + Math.sin(s.way[e]!) * l]); along.push(along[e]! + l); }
  const [ez, ey] = at[EDGES]!, whole = along[EDGES]!, dz = REST[LAST]! - ez, met = at.map(([z, y], i): P => [z + (dz * along[i]!) / whole, y - (ey * along[i]!) / whole]);
  const tall = Math.max(0.1, ...met.map((p) => p[1])), dip = Math.min(-0.01, ...met.map((p) => p[1])), less = 1 - s.high / tall, sunk = Math.min(1, s.deep / dip);
  return met.map(([z, y]): P => [z, y < 0 ? y * sunk : y * (1 - less * smooth(0, tall, y))]); // an unrolled tube would stand too tall in too deep a trough; the foot of the face keeps its height
}

/** The table: dz, dy, whiteness; `TABLE_W` x `TABLE_H`. The fourth number of the first row is `uAtRest` over the whole width. */
export const TABLE: Float32Array = bake();
function bake(): Float32Array {
  const out = new Float32Array(TABLE_W * TABLE_H * 4), low = CRUMBLING.map(skin), top = THROWING.map(skin), white = [false, true].map((throwing) => Float32Array.from({ length: ROWS * COLS }, (_, i) => whiteness((i % COLS) / (COLS - 1), Math.floor(i / COLS) / 8, throwing)));
  for (let f = 0; f < FAMILIES; f++) {
    const hollow = f / (FAMILIES - 1), throws = 1 - (1 - hollow) ** 1.7, key = (k: number, of: (s: Skin) => number): number => { const i = clamp(k, 0, PHASES - 1); return lerp(of(low[i]!), of(top[i]!), throws); }; // half hollow is already a lip one can sit under
    for (let r = 0; r < ROWS; r++) {
      const x = r / 8, k = Math.min(PHASES - 2, Math.floor(x)), t = x - k, now = (of: (s: Skin) => number): number => catmull(key(k - 1, of), key(k, of), key(k + 1, of), key(k + 2, of), t), each = (of: (s: Skin, e: number) => number): number[] => Array.from({ length: EDGES }, (_, e) => now((s) => of(s, e)));
      const shape = points({ way: each((s, e) => s.way[e]!), long: each((s, e) => s.long[e]!).map((l) => Math.max(0.05, l)), high: now((s) => s.high), deep: now((s) => s.deep) }), ctrl = (i: number, c: 0 | 1): number => { const p = shape[i - FIRST]; return p ? (c ? p[1] : p[0] - REST[i]!) : 0; };
      for (let q = 0; q < COLS; q++) {
        const u = q / (COLS - 1), o = ((r + f * ROWS) * COLS + q) * 4;
        out[o] = alongU((i) => ctrl(i, 0), u); out[o + 1] = alongU((i) => ctrl(i, 1), u); out[o + 2] = lerp(white[0]![r * COLS + q]!, white[1]![r * COLS + q]!, hollow);
      }
    }
  }
  for (let q = 0; q < COLS; q++) out[q * 4 + 3] = uAtRest(lerp(S_FRONT, S_BACK, q / (COLS - 1))); // the shader looks `u` up here
  return out;
}

/**
 * How many metres of water one metre of the drawn wave takes. A breaking wave is the same shape whatever its size, so a
 * small one is narrower as well as lower; swell that does not break only gets lower.
 */
export function grown(amp: number, phase: number): number {
  const breaks = smooth(1, 2.1, phase) * (1 - smooth(4.6, 5.8, phase)), o = Math.max(amp - 1, 0);
  return 1 + (Math.max(amp, 0.35) - 1) * breaks + ((o * o) / (o + 0.5)) * (1 - breaks); // over 1 all of it widens, broken or not: 20 m of face need 60 m of foot
}
/** Behind this place a giant's back is steeper than a small wave's: two lines of swell are only 104 m apart. */
export const CROWN = 12;
/** The place on the table of the water resting `m` metres behind the crest, for a wave `g` times as wide. */
export function onTable(m: number, g: number): number {
  const t = m - CROWN * g; if (t <= 0 || g <= 1) return m / g;
  return CROWN + t / g + (1 / (1 + (g - 1) / 6) - 1 / g) * ((t * t) / (t + 1.5 * g));
}
/** How many metres more than half a line a wave of this size takes, before and behind its crest. */
export const FRONT = 8, BACK = 10.6, MOST = 4.15;

/** Reads the table: `out` gets dz, dy, whiteness for a wave of amplitude 1. */
export function readProfile(u: number, phase: number, hollow: number, out: Float64Array): void { out[0] = u; out[1] = phase; out[2] = hollow; lookUp(out); }
/** The same for u, phase and hollow in the list itself: numbers handed over one by one are put in boxes. */
export function lookUp(out: Float64Array): void {
  const x = clamp01(out[0]!) * (COLS - 1), y = clamp(out[1]!, 0, PHASES - 1) * 8, k = clamp01(out[2]!) * (FAMILIES - 1);
  const i = Math.min(COLS - 2, x | 0), j = Math.min(ROWS - 2, y | 0), first = Math.min(FAMILIES - 2, k | 0), fx = x - i, fy = y - j, h = k - first;
  for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let f = 0; f < 2; f++) {
      const w = f ? h : 1 - h; if (w === 0) continue;
      const o = ((j + (first + f) * ROWS) * COLS + i) * 4 + c, up = o + COLS * 4;
      v += w * ((TABLE[o]! * (1 - fx) + TABLE[o + 4]! * fx) * (1 - fy) + (TABLE[up]! * (1 - fx) + TABLE[up + 4]! * fx) * fy);
    }
    out[c] = v;
  }
}
/** The first of these three, dz, for many places on the table at once: `at` are metres behind the crest of a wave of size 1. */
export function pushes(at: Float64Array, phase: number, hollow: number, out: Float64Array): void {
  const y = clamp(phase, 0, PHASES - 1) * 8, k = clamp01(hollow) * (FAMILIES - 1), j = Math.min(ROWS - 2, y | 0), first = Math.min(FAMILIES - 2, k | 0), fy = y - j, h = k - first, near = 1 - h, row = COLS * 4, a = (j + first * ROWS) * row, b = a + ROWS * row;
  for (let n = 0; n < at.length; n++) {
    const u = uAtRest(at[n]!); if (u <= 0 || u >= 1) { out[n] = 0; continue; } const x = u * (COLS - 1), i = Math.min(COLS - 2, x | 0), fx = x - i, p = a + i * 4, q = b + i * 4; let v = 0;
    if (near !== 0) v += near * ((TABLE[p]! * (1 - fx) + TABLE[p + 4]! * fx) * (1 - fy) + (TABLE[p + row]! * (1 - fx) + TABLE[p + row + 4]! * fx) * fy); if (h !== 0) v += h * ((TABLE[q]! * (1 - fx) + TABLE[q + 4]! * fx) * (1 - fy) + (TABLE[q + row]! * (1 - fx) + TABLE[q + row + 4]! * fx) * fy); out[n] = v;
  }
}
