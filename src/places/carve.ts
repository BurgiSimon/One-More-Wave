// Rock that is no hill: the Eye with its opening and the three leaning Sisters.
// Each is one solid known by its distance (negative inside), cut with large flat
// planes and turned into a mesh. The feet stand exactly where the ground of
// src/world/terrain.ts meets the water. Measures: art bible 7.

import data from '../../data/places.json' with { type: 'json' };
import { clamp01, lerp, smooth } from '../core/math.ts';
import { hash2, noise1 } from '../core/rng.ts';
import { rockOf, type Island } from '../world/terrain.ts';
import type { Land, Shore } from './land.ts';
import { KIND, type Shape } from '../gfx/shape.ts';

/** Soft minimum: two solids grow together over `k` metres. */
const join = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const probe = { d: 99, x: 0, z: 0 };
/** Metres to the rock of an island at the water, places in its own metres. */
const outline = (i: Island, x: number, z: number): number => { probe.d = 99; rockOf(i, i.x + x * i.turn, i.z + z, probe); return probe.d; };

// --- the Eye: 26 m high, opening 14 x 11, one foot twice the other ------------------------------------------------------------

/** The skyline of the bridge, metres up at x. The summit stands over the big foot; toward the small one it steps down. */
const skyline = (x: number): number => 26 - 0.03 * Math.max(0, -11.5 - x) ** 2.35 - 0.0085 * Math.max(0, x + 11.5) ** 1.92 - 1.5 * smooth(-1, 3.5, x) - 3.2 * smooth(8, 17, x) + 0.55 * noise1(x / 3.1, 91);
/** How far (x, y) lies outside the opening: an egg that stands on the water, its round end up. Nothing solid may be nearer than 0. */
export function opening(x: number, y: number): number { const up = Math.max(0, y + 2) / 14.6, half = 7.35 * Math.sqrt(Math.max(0, 1 - up ** 2.7)) + 0.3 * noise1(y / 2.7 + 3, 95) - 0.2, d = Math.abs(x + 0.35 + 0.05 * y) - half; return y > 12.6 ? Math.max(d, 0) + y - 12.4 : d; }
/** Big cuts that give both sides of the Eye their planes: way out (x, y, z) and how far. */
const CUTS: readonly (readonly [number, number, number, number])[] = [[-0.62, 0.3, 0.72, 20.4], [0.12, 0.34, 0.93, 9.9], [0.72, 0.3, 0.62, 16.6], [-0.7, 0.24, -0.66, 20.6], [-0.1, 0.36, -0.92, 11.2], [0.6, 0.34, -0.72, 15.6], [-0.9, 0.42, 0.1, 27.2]];
/** Metres to the surface of the Eye, negative inside. */
export function eye(out: number, x: number, y: number, z: number): number {
  const foot = Math.max(out + 0.07 * Math.max(0, y) + 0.5 * smooth(0.6, 1.4, y) * smooth(3.4, 2.2, y), y - 19), deep = lerp(7.8, 4.2, smooth(-14, 9, x)); let slab = Math.max(y - skyline(x), Math.abs(z - 0.8 * noise1(x / 9, 99)) - deep, 6.5 - y, -25.5 + 0.13 * y - x, x - 16.6 + 0.12 * y); for (const [a, b, c, d] of CUTS) slab = Math.max(slab, a * x + b * y + c * z - d);
  const ledge = 0.35 * smooth(0.25, 0.7, noise1(y / 2.3 + 0.11 * x, 96)); return Math.max(join(foot, slab + ledge, 3), -opening(x, y) + Math.max(0, Math.abs(z) - 12));
}

// --- the Sisters: 22, 13 and 6 m, leaning 6 degrees together ---------------------------------------------------------------------

const LEAN = Math.tan((6 * Math.PI) / 180);
/** The seven planes of a stack: the way out (x, z), how far off, how much they lean in, where they have a step. */
const planes = [0, 1, 2].map((k) => Array.from({ length: 7 }, (_, j) => { const a = ((j + 0.7 * hash2(j, k, 5)) / 7) * Math.PI * 2; return { x: Math.cos(a), z: Math.sin(a), off: lerp(0.66, 0.82, hash2(j, k, 6)), lean: lerp(0.1, 0.3, hash2(j, k, 8)), step: 0.25 + 0.35 * hash2(j, k, 9) }; }));
/** Metres to the surface of stack `k`; (x, z) from its middle. `out` is the distance to its foot. On a ledge the sea has cut stands a tower of seven tall planes, its top cut slantwise. */
export function stack(k: number, out: number, r: number, high: number, x: number, y: number, z: number): number {
  const up = Math.max(0, y), ledge = Math.max(out + 0.12 * up, y - 1.5 - 0.09 * high * (0.6 + 0.4 * noise1(Math.atan2(z, x) * 1.7, 50 + k))); x -= LEAN * up - 0.1 * r; let d = -99;
  for (const p of planes[k % 3]!) d = Math.max(d, x * p.x + z * p.z - r * p.off + (p.lean * r * up) / high + 0.06 * r * smooth(0.02, 0.07, up / high - p.step));
  const a = 0.5 + k * 1.1, u = x * Math.cos(a) + z * Math.sin(a), v = z * Math.cos(a) - x * Math.sin(a); d = Math.max(d, (y - high + 0.62 * u + 0.06 * r) * 0.85, (y - high - 0.8 * u + 0.35 * v) * 0.75, (y - high - 0.3 * r - 1.2 * v + 0.2 * u) * 0.63);
  return Math.max(join(ledge, d + 0.2 * noise1(y / 1.7 + 0.2 * x, 60 + k), 1.2), out);
}

// --- from distance to mesh ---------------------------------------------------------------------------------------------------------

/** Meshes the solid inside a box: one corner in every cell the surface passes through (surface nets), pushed off a little like chisel marks. `out(x, z)` is asked once for each column; more than `reach` metres outside the foot there is only air. */
function mesh(s: Shape, turn: number, cell: number, lo: readonly [number, number, number], hi: readonly [number, number, number], rough: number, reach: number, out: (x: number, z: number) => number, solid: (out: number, x: number, y: number, z: number) => number): void {
  const [X0, Y0, Z0] = lo, nx = Math.ceil((hi[0] - X0) / cell), ny = Math.ceil((hi[1] - Y0) / cell), nz = Math.ceil((hi[2] - Z0) / cell), W = nx + 1, H = ny + 1, d = new Float32Array(W * H * (nz + 1)), corner = new Int32Array(nx * ny * nz).fill(-1), box = (a: number, b: number, c: number): number => (c * ny + b) * nx + a, v = new Float64Array(8);
  for (let c = 0; c <= nz; c++) for (let a = 0; a <= nx; a++) { const x = X0 + a * cell, z = Z0 + c * cell, o = out(x, z); for (let b = 0; b <= ny; b++) d[(c * H + b) * W + a] = o > reach ? o : solid(o, x, Y0 + b * cell, z); }
  for (let c = 0; c < nz; c++) for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) {
    const o = (c * H + b) * W + a, u = o + W * H, f = d[o]! < 0; if (f === d[o + 1]! < 0 && f === d[o + W]! < 0 && f === d[o + W + 1]! < 0 && f === d[u]! < 0 && f === d[u + 1]! < 0 && f === d[u + W]! < 0 && f === d[u + W + 1]! < 0) continue; for (let e = 0; e < 8; e++) v[e] = d[o + (e & 1) + ((e >> 1) & 1) * W + (e >> 2) * W * H]!;
    let n = 0, x = 0, y = 0, z = 0; for (let p = 0; p < 8; p++) for (let axis = 1; axis < 8; axis <<= 1) { if (p & axis) continue; const f0 = v[p]!, f1 = v[p | axis]!; if (f0 < 0 === f1 < 0) continue; const t = f0 / (f0 - f1); n++; x += (p & 1) + (axis === 1 ? t : 0); y += ((p >> 1) & 1) + (axis === 2 ? t : 0); z += (p >> 2) + (axis === 4 ? t : 0); }
    const k = a * 131 + b * 17 + c * 7919, wx = X0 + (a + x / n) * cell, wy = Y0 + (b + y / n) * cell, wz = Z0 + (c + z / n) * cell, chip = rough * smooth(0.5, 3, wy);
    corner[box(a, b, c)] = s.corner((wx + (hash2(k, 1, 17) - 0.5) * chip) * turn, b ? wy + (hash2(k, 2, 17) - 0.5) * chip : data.land.deep /* the foot goes down to where nobody can see it */, wz + (hash2(k, 3, 17) - 0.5) * chip, 0, 1, 0, [0, 0, 0, KIND.ground], [clamp01(0.5 + 0.35 * noise1(wx / 6 + wz / 9, 101)), 0, 1, 0]);
  }
  const quad = (p: number, q: number, r: number, t: number, flip: boolean): void => { if (p < 0 || q < 0 || r < 0 || t < 0) return; if (flip !== turn < 0) { s.face(p, q, r); s.face(p, r, t); } else { s.face(p, r, q); s.face(p, t, r); } };
  for (let c = 1; c < nz; c++) for (let b = 1; b < ny; b++) for (let a = 1; a < nx; a++) {
    const o = (c * H + b) * W + a, f = d[o]! < 0; if (f === d[o + 1]! < 0 && f === d[o + W]! < 0 && f === d[o + W * H]! < 0) continue; const m = (x: number, y: number, z: number): number => corner[box(x, y, z)]!;
    if (f !== d[o + 1]! < 0) quad(m(a, b - 1, c - 1), m(a, b, c - 1), m(a, b, c), m(a, b - 1, c), f); if (f !== d[o + W]! < 0) quad(m(a - 1, b, c - 1), m(a - 1, b, c), m(a, b, c), m(a, b, c - 1), f); if (f !== d[o + W * H]! < 0) quad(m(a - 1, b - 1, c), m(a, b - 1, c), m(a, b, c), m(a - 1, b, c), f);
  }
}

/** Metres between two places at its foot. */ const STEP = 4.7;
/** Adds a carved island around (0, 0), and the places on its shore. */
export function carved(i: Island, s: Shape): Land {
  const face0 = s.index.length, from = s.count, spots = 6, steps = i.hills.map((h) => Math.max(6, Math.round((Math.PI * 2 * h.r) / STEP))), slots = steps.map((_, k) => steps.slice(0, k).reduce((a, n) => a + n + 1, 0)), shore: Shore[] = [], edge: Shore[] = [];
  const build = (far: number): void => { if (i.look === 'eye') mesh(s, i.turn, 1.45 * far, [-29, -5, -12.5], [20.5, 28.5, 12.5], 0.34, Infinity, (x, z) => outline(i, x, z), eye);
  else i.hills.forEach((h, k) => { const w = h.r * 1.34, cell = Math.max(0.8, h.r / 6.4) * far; mesh(s, i.turn, cell, [h.x - w, -4.6, h.z - w], [h.x + w + LEAN * h.high, h.high + 2.2, h.z + w], 0.16 * cell, cell * 2.5, (x, z) => { const d = Math.hypot(x - h.x, z - h.z); return d > h.r * 1.6 ? d - h.r : outline(i, x, z); }, (o, x, y, z) => stack(k, o, h.r, h.high, x - h.x, y, z - h.z)); }); };
  build(1); const fine = s.index.length; build(1.75); s.smooth(from, face0); const coarse = s.index.splice(fine);
  const round = (much: (k: number) => number, to: Shore[]): void => i.hills.forEach((h, k) => { const many = much(k); for (let q = 0; q <= many; q++) { const a = (q / many) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a); let r = h.r * 0.6; while (r < h.r * 1.5 && outline(i, h.x + cx * r, h.z + cz * r) < 0) r += h.r * 0.045; to.push({ x: (h.x + cx * r) * i.turn, z: h.z + cz * r, nx: cx * i.turn, nz: cz, sand: 0, long: q < many ? (Math.PI * 2 * h.r) / many : 0 }); } }); round(() => spots, shore); round((k) => steps[k]!, edge);
  for (let v = from; v < s.count; v++) { const x = s.pos[v * 3]! * i.turn, z = s.pos[v * 3 + 2]!; let best = 0, near = 1e9; i.hills.forEach((h, k) => { const d = Math.hypot(x - h.x, z - h.z) - h.r; if (d < near) { near = d; best = k; } }); const h = i.hills[best]!, a = Math.atan2(z - h.z, x - h.x) / (Math.PI * 2); s.more[v * 4 + 3] = slots[best]! + (a - Math.floor(a)) * steps[best]!; }
  const rounds = steps.map((long, k) => ({ from: slots[k]!, long })); s.unwrap(s.index, rounds); s.unwrap(coarse, rounds);
  return { shore, edge, step: STEP, fine: fine - face0, coarse };
}
