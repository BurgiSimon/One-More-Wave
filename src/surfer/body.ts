// Her shape: skin, head and hair, straw hat, loose shirt and shorts, braid. One
// mesh, made once. Every number below is metres on the standing figure of
// bones.ts; proportions: art bible, section 6 (7 heads, legs 52%, hands and feet
// 15% large, shirt 1.35 times her width).

import { clamp, smooth, type Vec3 } from '../core/math.ts';
import { ANKLE, armWay, B, BALL, BRAIDS, FORE, REST, UPPER } from './bones.ts';
import { Clay, fieldOf, melt, union, type Field, type Loft, type Row, type Skin } from './clay.ts';

/** What a point is made of. */
export const MADE = { skin: 0, hair: 1, shirt: 2, shorts: 3, straw: 4 } as const;
export interface Shape { readonly position: Float32Array; readonly normal: Float32Array; readonly bone: Uint8Array; readonly share: Uint8Array; /** made of, looseness, openness, edge */ readonly look: Float32Array; readonly index: Uint16Array }

const X: Vec3 = { x: 1, y: 0, z: 0 }, Y: Vec3 = { x: 0, y: 1, z: 0 }, Z: Vec3 = { x: 0, y: 0, z: 1 }, O: Vec3 = { x: 0, y: 0, z: 0 };
const side = (s: number): number => (s ? -1 : 1);

// --- lofts: [place, outside, inside, front, back, centre out, centre front] ------------------------------------------------
const LEG: Row[] = [[0.05, 0.03, 0.03, 0.03, 0.036, 0.09, -0.014], [0.086, 0.032, 0.034, 0.028, 0.034, 0.09, -0.013], [0.13, 0.031, 0.031, 0.029, 0.035, 0.09, -0.011], [0.2, 0.039, 0.038, 0.032, 0.049, 0.091, -0.007], [0.29, 0.051, 0.051, 0.036, 0.067, 0.092, -0.002], [0.36, 0.053, 0.053, 0.039, 0.064, 0.092, 0.001], [0.43, 0.047, 0.049, 0.046, 0.05, 0.092, 0.006], [0.487, 0.05, 0.051, 0.052, 0.045, 0.092, 0.009], [0.55, 0.055, 0.056, 0.057, 0.053, 0.09, 0.01], [0.63, 0.066, 0.065, 0.067, 0.066, 0.088, 0.008], [0.7, 0.068, 0.062, 0.062, 0.066, 0.088, 0.004], [0.8, 0.055, 0.05, 0.045, 0.05, 0.085, -0.004]];
const FOOT: Row[] = [[-0.074, 0.012, 0.012, 0.012, 0.012, 0.09, 0.022], [-0.066, 0.025, 0.025, 0.026, 0.022, 0.09, 0.027], [-0.045, 0.033, 0.033, 0.036, 0.028, 0.09, 0.03], [-0.01, 0.034, 0.034, 0.044, 0.03, 0.09, 0.03], [0.04, 0.038, 0.034, 0.036, 0.029, 0.091, 0.029], [0.09, 0.046, 0.04, 0.025, 0.024, 0.092, 0.024], [0.13, 0.05, 0.044, 0.018, 0.019, 0.092, 0.019], [0.165, 0.047, 0.044, 0.014, 0.015, 0.09, 0.015], [0.188, 0.036, 0.038, 0.012, 0.012, 0.086, 0.013], [0.2, 0.018, 0.024, 0.008, 0.008, 0.083, 0.012]];
const ARM: Row[] = [[-0.02, 0.042, 0.04, 0.042, 0.042], [0.05, 0.045, 0.042, 0.044, 0.046], [0.13, 0.037, 0.039, 0.038, 0.04], [0.21, 0.031, 0.034, 0.033, 0.034], [0.272, 0.03, 0.03, 0.03, 0.033], [0.325, 0.033, 0.032, 0.035, 0.033], [0.4, 0.027, 0.027, 0.031, 0.029], [0.47, 0.02, 0.02, 0.026, 0.024], [0.515, 0.0165, 0.0175, 0.025, 0.024], [0.55, 0.0165, 0.02, 0.034, 0.033, 0, 0.002], [0.585, 0.0155, 0.02, 0.041, 0.039, -0.002, 0.002], [0.62, 0.0145, 0.016, 0.04, 0.038, -0.005, 0.001], [0.641, 0.012, 0.0125, 0.035, 0.034, -0.008, 0], [0.652, 0.005, 0.005, 0.026, 0.026, -0.01, 0]];
/** Fingers of a hand that rests, from the thumb outward: where each begins across the hand, how far it is bent, how far it stands aside, how long; metres and radians. */
const FINGERS: readonly (readonly [number, number, number, number])[] = [[0.028, 0.34, 0.2, 0.074], [0.0095, 0.5, 0.05, 0.082], [-0.0095, 0.66, -0.07, 0.076], [-0.0275, 0.8, -0.22, 0.06]];
const NECK: Row[] = [[1.32, 0.125, 0.125, 0.082, 0.078, 0, -0.012], [1.372, 0.118, 0.118, 0.072, 0.075, 0, -0.014], [1.412, 0.082, 0.082, 0.056, 0.064, 0, -0.018], [1.445, 0.055, 0.055, 0.048, 0.053, 0, -0.018], [1.48, 0.0475, 0.0475, 0.046, 0.049, 0, -0.012], [1.53, 0.047, 0.047, 0.044, 0.05, 0, -0.004], [1.58, 0.046, 0.046, 0.042, 0.05, 0, 0]];
const SHIRT: Row[] = [[0.82, 0.204, 0.204, 0.152, 0.148, 0, -0.012], [0.87, 0.2, 0.2, 0.148, 0.144, 0, -0.012], [0.94, 0.189, 0.189, 0.138, 0.135, 0, -0.012], [1.04, 0.17, 0.17, 0.122, 0.112, 0, -0.012], [1.13, 0.162, 0.162, 0.12, 0.102, 0, -0.012], [1.24, 0.164, 0.164, 0.131, 0.104, 0, -0.012], [1.32, 0.166, 0.166, 0.121, 0.106, 0, -0.012], [1.38, 0.158, 0.158, 0.1, 0.096, 0, -0.014], [1.418, 0.124, 0.124, 0.08, 0.08, 0, -0.018], [1.44, 0.09, 0.09, 0.068, 0.068, 0, -0.02], [1.462, 0.069, 0.069, 0.062, 0.064, 0, -0.02]];
const SLEEVE: Row[] = [[-0.06, 0.05, 0.06, 0.055, 0.055], [0, 0.056, 0.07, 0.06, 0.058], [0.07, 0.06, 0.078, 0.064, 0.063], [0.15, 0.061, 0.087, 0.07, 0.068], [0.235, 0.064, 0.1, 0.077, 0.074]];
const SHORTS: Row[] = [[0.79, 0.12, 0.12, 0.07, 0.085, 0, -0.012], [0.83, 0.172, 0.172, 0.098, 0.12, 0, -0.012], [0.88, 0.176, 0.176, 0.1, 0.128, 0, -0.012], [0.94, 0.158, 0.158, 0.088, 0.112, 0, -0.012], [1.0, 0.13, 0.13, 0.078, 0.088, 0, -0.012], [1.06, 0.115, 0.115, 0.074, 0.078, 0, -0.012]];
const TROUSER: Row[] = [[0.58, 0.1, 0.086, 0.094, 0.104, 0.095, 0.006], [0.63, 0.098, 0.085, 0.093, 0.105, 0.094, 0.005], [0.7, 0.096, 0.084, 0.094, 0.108, 0.092, 0], [0.78, 0.093, 0.084, 0.096, 0.114, 0.09, -0.004], [0.86, 0.088, 0.082, 0.094, 0.118, 0.088, -0.008], [0.92, 0.076, 0.076, 0.08, 0.1, 0.086, -0.01]];

const leg = (s: number, rows: Row[]): Loft => ({ o: O, d: Y, u: { x: side(s), y: 0, z: 0 }, v: Z, rows });
const foot = (s: number): Loft => ({ o: O, d: Z, u: { x: side(s), y: 0, z: 0 }, v: Y, rows: FOOT });
const arm = (s: number, rows: Row[]): Loft => { const d = armWay(s); return { o: REST[B.upper[s as 0 | 1]]!, d, u: { x: -d.y * side(s), y: Math.abs(d.x), z: 0 }, v: Z, rows }; };
const trunk = (rows: Row[]): Loft => ({ o: O, d: Y, u: X, v: Z, rows });

// --- which bones carry a point --------------------------------------------------------------------------------------------
/** Metres along an arm and away from its line. */
const alongArm = (p: Vec3, s: number): { s: number; off: number } => { const o = REST[B.upper[s as 0 | 1]]!, d = armWay(s), x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, a = x * d.x + y * d.y; return { s: a, off: Math.hypot(x - a * d.x, y - a * d.y, z) }; };
type Shares = [number, number][];
/** The trunk by height, the shoulders by how near they are to an arm. */
function trunkBones(p: Vec3, cloth: boolean): Shares {
  const belly = smooth(0.95, 1.1, p.y), chest = smooth(1.08, 1.26, p.y), neck = cloth ? 0 : smooth(1.4, 1.465, p.y), head = smooth(1.48, 1.55, p.y); const out: Shares = [[B.pelvis, 1 - belly], [B.belly, belly - chest * belly], [B.chest, chest * (1 - neck)], [B.neck, neck * (1 - head)], [B.head, neck * head]];
  for (const s of [0, 1] as const) { const a = alongArm(p, s), w = smooth(-0.05, 0.075, a.s) * smooth(0.17, 0.085, a.off), c = smooth(0.05, 0.13, side(s) * p.x) * smooth(1.26, 1.38, p.y) * (1 - w); if (w > 0 || c > 0) { for (const x of out) x[1] *= 1 - w - c * 0.8; out.push([B.upper[s], w], [B.collar[s], c * 0.8]); } }
  return out;
}
const armBones = (s: 0 | 1, at: number): Shares => { const e = smooth(UPPER - 0.045, UPPER + 0.045, at), h = smooth(UPPER + FORE - 0.13, UPPER + FORE + 0.012, at), r = smooth(-0.05, 0.04, at); return [[B.collar[s], 1 - r], [B.upper[s], r * (1 - e)], [B.fore[s], e * (1 - h)], [B.hand[s], h]]; };
const legBones = (s: 0 | 1, p: Vec3): Shares => { const k = smooth(0.545, 0.425, p.y), f = smooth(ANKLE + 0.045, ANKLE - 0.025, p.y - Math.max(0, p.z - 0.02) * 0.6), t = smooth(BALL - 0.035, BALL + 0.02, p.z); return [[B.thigh[s], 1 - k], [B.shin[s], k * (1 - f)], [B.foot[s], k * f * (1 - t)], [B.toes[s], k * f * t]]; };
/** Cloth over the hips goes with both thighs, more the lower it hangs. */
const hipBones = (p: Vec3, low: number, high: number, most: number): Shares => { const w = smooth(high, low, p.y) * most, l = smooth(-0.045, 0.045, p.x); return [[B.pelvis, 1 - w], [B.thigh[0], w * l], [B.thigh[1], w * (1 - l)]]; };

// --- the head -------------------------------------------------------------------------------------------------------------
const egg = (p: Vec3, x: number, y: number, z: number, a: number, b: number, c: number): number => { const X = (Math.abs(p.x) - x) / a, Y = (p.y - y) / b, Z = (p.z - z) / c, k = Math.hypot(X, Y, Z), g = Math.hypot(X / a, Y / b, Z / c); return g < 1e-9 ? -Math.min(a, b, c) : (k * (k - 1)) / g; };
const stick = (p: Vec3, y0: number, z0: number, r0: number, y1: number, z1: number, r1: number): number => { const dy = y1 - y0, dz = z1 - z0, t = clamp(((p.y - y0) * dy + (p.z - z0) * dz) / (dy * dy + dz * dz), 0, 1); return Math.hypot(p.x, p.y - y0 - dy * t, p.z - z0 - dz * t) - (r0 + (r1 - r0) * t); };
const face: Field = (p) => {
  let d = melt(egg(p, 0, 1.627, -0.012, 0.0735, 0.0925, 0.093), egg(p, 0, 1.563, 0.026, 0.0545, 0.066, 0.063), 0.045); d = melt(d, egg(p, 0, 1.506, 0.062, 0.017, 0.015, 0.018), 0.04); d = melt(d, egg(p, 0.03, 1.571, 0.052, 0.026, 0.026, 0.03), 0.025);
  const eye = egg(p, 0.03, 1.594, 0.104, 0.019, 0.011, 0.02); d = -melt(-d, eye, 0.016); d = melt(d, stick(p, 1.602, 0.083, 0.007, 1.567, 0.1, 0.0095), 0.014); return melt(d, egg(p, 0, 1.532, 0.08, 0.0185, 0.0075, 0.0105), 0.008);
};
/** Metres inside the hair, measured up from the hairline: high over the forehead, down past the ears, low in the neck. */
export function hairline(p: Vec3): number { const z = p.z, line = z > 0.045 ? 1.638 + (z - 0.045) * 0.55 : z > 0.012 ? 1.566 + (z - 0.012) * 2.18 : z > -0.03 ? 1.545 + (z + 0.03) * 0.5 : 1.52 + (z + 0.09) * 0.42; return (p.y - line) * 0.72; }
const hairy: Field = (p) => { const h = hairline(p), wave = Math.sin(p.x * 95 + p.y * 30) * 0.0011; return melt(face(p) - (0.0125 + wave) * smooth(-0.004, 0.02, h), Math.hypot(p.x, p.y - 1.548, p.z + 0.083) - 0.026, 0.04); };

/** Makes her. Takes a few hundredths of a second. */
export function makeBody(fine = 1): Shape {
  const c = new Clay(fine), neck = trunk(NECK), neckF = fieldOf(neck);
  for (const s of [0, 1] as const) { // skin
    const l = leg(s, LEG), f = foot(s), both = union(0.045, fieldOf(l), fieldOf(f)), skin = (p: Vec3): Skin => ({ bones: legBones(s, p), mat: MADE.skin, edge: -1, open: 0.55 + 0.45 * smooth(0.72, 0.6, p.y) }), flat: Field = (p) => Math.max(both(p), -p.y);
    c.mould({ l, s0: 0.055, s1: 0.7, rows: 19, segs: 14, field: both, skin, crowd: (t) => 0.7 * t + 0.3 * t * t }); c.mould({ l: f, s0: -0.0735, s1: 0.1985, rows: 13, segs: 12, field: flat, skin, endA: true, endB: true });
    const a = arm(s, ARM), d = armWay(s), h = { x: a.o.x + d.x * 0.542 + a.u.x * -0.004, y: a.o.y + d.y * 0.542 + a.u.y * -0.004, z: a.o.z + 0.02 }, w = { x: d.x * 0.76 - a.u.x * 0.22, y: d.y * 0.76 - a.u.y * 0.22, z: 0.61 }, thumb: Loft = { o: h, d: w, u: a.u, v: { x: a.u.y * w.z, y: -a.u.x * w.z, z: a.u.x * w.y - a.u.y * w.x }, rows: [[0, 0.013, 0.013, 0.013, 0.013], [0.035, 0.0125, 0.0125, 0.012, 0.012], [0.065, 0.0105, 0.0105, 0.0105, 0.0105], [0.083, 0.008, 0.008, 0.008, 0.008], [0.09, 0.003, 0.003, 0.003, 0.003]] };
    const handF = union(0.014, fieldOf(a), fieldOf(thumb)), on = (p: Vec3): Skin => ({ bones: armBones(s, alongArm(p, s).s), mat: MADE.skin, edge: -1, open: 0.6 + 0.4 * smooth(0.16, 0.26, alongArm(p, s).s) });
    c.mould({ l: a, s0: 0.1, s1: 0.6515, rows: 17, segs: 12, field: handF, skin: on, endB: true });
    for (const [z, bend, aside, long] of FINGERS) { const C = Math.cos(bend), S = Math.sin(bend), k = Math.hypot(1, aside), y: Loft = { o: { x: a.o.x + d.x * 0.632 - a.u.x * 0.006, y: a.o.y + d.y * 0.632 - a.u.y * 0.006, z: a.o.z + z }, d: { x: (d.x * C - a.u.x * S) / k, y: (d.y * C - a.u.y * S) / k, z: aside / k }, u: { x: a.u.x * C + d.x * S, y: a.u.y * C + d.y * S, z: 0 }, v: { x: ((a.u.x * S - d.x * C) * aside) / k, y: ((a.u.y * S - d.y * C) * aside) / k, z: 1 / k }, rows: [[-0.014, 0.008, 0.008, 0.008, 0.008], [0.004, 0.0105, 0.0105, 0.0098, 0.0098], [long * 0.45, 0.0095, 0.0095, 0.009, 0.009, -0.001], [long * 0.75, 0.0084, 0.0084, 0.008, 0.008, -0.007], [long * 0.95, 0.0062, 0.0062, 0.006, 0.006, -0.015], [long, 0.0025, 0.0025, 0.0025, 0.0025, -0.018]] }; c.mould({ l: y, s0: -0.012, s1: long * 0.999, rows: 4, segs: 6, field: fieldOf(y), skin: () => ({ bones: [[B.hand[s], 1]], mat: MADE.skin, edge: -1 }), endB: true }); } c.mould({ l: thumb, s0: 0.012, s1: 0.0895, rows: 6, segs: 8, field: handF, skin: (p) => ({ bones: [[B.hand[s], 1]], mat: MADE.skin, edge: -1 }), endB: true });
  }
  c.mould({ l: neck, s0: 1.33, s1: 1.57, rows: 9, segs: 16, field: (p) => melt(neckF(p), face(p), 0.03), skin: (p) => ({ bones: trunkBones(p, false), mat: MADE.skin, edge: -1, open: 0.62 + 0.38 * smooth(1.5, 1.44, p.y) }) });
  const mid = { x: 0, y: 1.598, z: 0.004 }, cols = c.less(30, 12), rows = c.less(23, 9);
  c.star(mid, rows, cols, 0.13, hairy, (p) => { const h = hairline(p); return { bones: [[B.head, 1]], mat: MADE.skin, edge: h, open: h > 0 ? 1 : 0.72 + 0.28 * smooth(1.5, 1.53, p.y) }; }, (i, j) => { const t = (j / cols) * Math.PI * 2, a = t - 0.55 * Math.sin(t), e = 0.02 + (i / rows) * 2.62; return { x: Math.sin(a) * Math.sin(e), y: Math.cos(e), z: Math.cos(a) * Math.sin(e) }; });
  // braid: two strands that cross every 3 cm, a tie, a tuft
  const long = 0.45, thick: Row[] = [[0, 0.016, 0.016, 0.016, 0.016], [0.03, 0.022, 0.022, 0.02, 0.02], [0.12, 0.022, 0.022, 0.019, 0.019], [0.3, 0.0185, 0.0185, 0.016, 0.016], [0.37, 0.0145, 0.0145, 0.013, 0.013], [0.383, 0.009, 0.009, 0.009, 0.009], [0.41, 0.016, 0.016, 0.014, 0.014], [0.44, 0.011, 0.011, 0.01, 0.01], [long, 0.002, 0.002, 0.002, 0.002]], braid: Loft = { o: { x: 0, y: 1.545, z: -0.094 }, d: { x: 0, y: -1, z: 0 }, u: X, v: Z, rows: thick }, plait = fieldOf(braid), LAP = 0.052;
  const woven: Field = (p) => { const s = braid.o.y - p.y; if (s > 0.375 || s < 0) return plait(p); const w = Math.sin((s / LAP) * Math.PI * 2); return plait({ x: p.x - 0.0055 * w, y: p.y, z: p.z }) - 0.0035 * Math.abs(Math.cos((s / LAP) * Math.PI * 2)); };
  c.mould({ l: braid, s0: 0, s1: long - 0.001, rows: 38, segs: 8, field: woven, skin: (_p, s) => { const t = clamp(s / 0.1125 - 0.5, 0, BRAIDS - 1), i = Math.floor(t), f = smooth(0, 1, t - i), root = smooth(0.03, 0, s); return { bones: [[B.head, root], [B.braid + i, (1 - f) * (1 - root)], [B.braid + Math.min(BRAIDS - 1, i + 1), f * (1 - root)]], mat: MADE.hair, edge: s > 0.375 && s < 0.392 ? -1 : 1 }; } });
  // hat: crown, band, a brim that is not quite even
  const cut: readonly (readonly [number, number])[] = [[0.002, 0.094], [0.035, 0.0965], [0.062, 0.094], [0.08, 0.084], [0.089, 0.066], [0.0935, 0.044], [0.096, 0.02], [0.099, 0.004], [0.11, -0.002], [0.14, -0.004], [0.175, -0.009], [0.21, -0.018], [0.23, -0.026], [0.2305, -0.031], [0.226, -0.0305]], segs = c.less(32, 16), hat = REST[B.hat]!, tilt = 0.15;
  const at = (i: number, j: number): Vec3 => { const [r, h] = cut[i]!, a = (j / segs) * Math.PI * 2, crown = 1 - smooth(0.095, 0.13, r), t = clamp((r - 0.1) / 0.13, 0, 1), x = Math.sin(a) * r * (1 - 0.13 * crown), z = Math.cos(a) * r * (1 + 0.02 * crown), y = h - (h > 0.05 ? 0.012 * Math.exp(-((x / 0.022) ** 2)) * smooth(-0.09, 0.05, z) : 0) + t * t * (0.014 * -Math.cos(2 * a) + 0.004 * Math.sin(3 * a + 1)), C = Math.cos(tilt), S = Math.sin(tilt); return { x: hat.x + x, y: hat.y + y * C + z * S, z: hat.z + z * C - y * S }; };
  c.sheet(cut.length, segs, at, (i, p) => { const h = cut[i]![1], brim = cut[i]![0] > 0.1; return { bones: [[B.hat, 1]], mat: MADE.straw, loose: brim ? smooth(0.12, 0.23, cut[i]![0]) : 0, edge: brim ? -0.02 : Math.min(h + 0.002, 0.034 - h), open: p.y > 0 ? 1 : 1 }; });
  // shirt: a trunk and two sleeves melted together, longer behind, open at the throat
  const body = trunk(SHIRT), sleeves = [arm(0, SLEEVE), arm(1, SLEEVE)] as const, cloth = union(0.075, fieldOf(body), fieldOf(sleeves[0]), fieldOf(sleeves[1]));
  const fold: Field = (p) => { const h = smooth(1.12, 0.86, p.y) * (Math.abs(p.x) < 0.24 ? 1 : 0), a = Math.atan2(p.z + 0.012, p.x); return cloth(p) - h * (0.008 * Math.sin(a * 6 + 0.7) + 0.005 * Math.sin(a * 9 + 2.1)); };
  const shirt = (p: Vec3): Skin => { const l = smooth(1.2, 0.87, p.y), hips = smooth(1.0, 0.87, p.y) * (0.04 + 0.38 * smooth(-0.04, 0.08, p.z)), arms = Math.max(smooth(0.06, 0.235, alongArm(p, 0).s) * (alongArm(p, 0).off < 0.13 ? 1 : 0), smooth(0.06, 0.235, alongArm(p, 1).s) * (alongArm(p, 1).off < 0.13 ? 1 : 0)) * (p.y > 1.1 ? 1 : 0); const b = trunkBones(p, true); for (const x of b) x[1] *= 1 - hips; const side = smooth(-0.11, 0.11, p.x); b.push([B.thigh[0], hips * side], [B.thigh[1], hips * (1 - side)]); return { bones: b, mat: MADE.shirt, loose: Math.max(l * l, arms * 0.62), open: 1 - 0.35 * smooth(1.3, 1.22, p.y) * smooth(0.13, 0.17, Math.abs(p.x)) * smooth(1.08, 1.2, p.y) }; };
  const wrap = (a: number): number => Math.cos(a - Math.PI / 2); // 1 in front, -1 behind
  c.mould({ l: body, s0: 0.885, s1: 1.458, rows: 19, segs: 30, field: fold, skin: shirt, hem: 0.006, crowd: (t) => 1 - t, shift: (s, a) => smooth(1.1, 0.885, s) * (-0.018 - 0.03 * Math.max(0, -wrap(a)) + 0.045 * (1 - wrap(a) ** 2) ** 3) + smooth(1.36, 1.458, s) * (-0.052 * Math.max(0, wrap(a)) ** 3) });
  for (const s of [0, 1] as const) c.mould({ l: sleeves[s], s0: -0.02, s1: 0.225, rows: 9, segs: 16, field: fold, skin: shirt, hem: 0.006, sink: (q) => 0.03 * smooth(0.02, -0.02, q) });
  // shorts
  const seat = trunk(SHORTS), legs = [leg(0, TROUSER), leg(1, TROUSER)] as const, short = [union(0.05, fieldOf(seat), fieldOf(legs[0])), union(0.05, fieldOf(seat), fieldOf(legs[1]))] as const, all = union(0.05, fieldOf(seat), fieldOf(legs[0]), fieldOf(legs[1]));
  const pants = (s: number) => (p: Vec3): Skin => ({ bones: s < 0 ? hipBones(p, 0.79, 0.95, 0.92) : [[B.pelvis, 1 - smooth(0.95, 0.8, p.y)], [B.thigh[s as 0 | 1], smooth(0.95, 0.8, p.y)]], mat: MADE.shorts, loose: 0.75 * smooth(0.82, 0.6, p.y), open: 1 - 0.4 * smooth(0.7, 0.78, p.y) * smooth(0.07, 0.03, Math.abs(p.x)) });
  c.mould({ l: seat, s0: 0.795, s1: 1.055, rows: 8, segs: 26, field: all, skin: pants(-1), endA: true });
  for (const s of [0, 1] as const) { const creased: Field = (p) => short[s]!(p) - 0.007 * smooth(0.8, 0.62, p.y) * Math.sin(Math.atan2(p.z, p.x - side(s) * 0.094) * 5 + s * 2); c.mould({ l: legs[s]!, s0: 0.6, s1: 0.885, rows: 10, segs: 18, field: creased, skin: pants(s), hem: 0.005, crowd: (t) => 1 - t, shift: (q, a) => smooth(0.72, 0.6, q) * 0.016 * Math.cos(a) }); }
  return { position: Float32Array.from(c.p), normal: Float32Array.from(c.n), bone: Uint8Array.from(c.bone), share: Uint8Array.from(c.share, (x) => Math.round(x * 255)), look: Float32Array.from(c.look), index: Uint16Array.from(c.idx) };
}
