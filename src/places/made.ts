// What people have built: huts on stilts, the lighthouse with its keeper's room,
// a boat with one sail, a bell in a cage. Few big shapes, exact where it counts.

import { clamp01, TAU } from '../core/math.ts';
import { KIND, type P3, type Paint, Shape } from './shape.ts';

/** Paint in the colours of the art bible, linear. */
const CREAM: Paint = [0.80, 0.70, 0.52, KIND.plain], INK: Paint = [0.0137, 0.0290, 0.0467, KIND.plain], PLANK: Paint = [0.25, 0.155, 0.095, KIND.plain], POST: Paint = [0.115, 0.075, 0.052, KIND.plain], REED: Paint = [0.40, 0.27, 0.11, KIND.plain], RIDGE: Paint = [0.235, 0.15, 0.07, KIND.plain], AMBER: Paint = [0.745, 0.352, 0.042, KIND.plain], PANE: Paint = [0.035, 0.04, 0.055, KIND.window], GLASS: Paint = [0.30, 0.34, 0.33, KIND.lamp], BELL: Paint = [0.20, 0.115, 0.04, KIND.plain];
const at = (x: number, y: number, z: number): P3 => ({ x, y, z });

/** Steps of a hut; the lowest lie in the sand where it does not fall away. */ const STEPS = 6;
/** A hut that looks along +x, 5 m wide; its door and windows light up when the sun is `lamp` degrees high. Stands with its floor 1.7 m over (0, 0, 0). */
export function hut(s: Shape, lamp: number): void {
  const F = 1.7, W = 2.5, D = 2, H = 2.2; for (const x of [-D, D]) for (const z of [-W + 0.1, 0, W - 0.1]) s.box(x * 0.92, F / 2 - 0.9, z, 0.1, F / 2 + 0.9, 0.1, POST); s.box(0.35, F, 0, D + 0.85, 0.09, W + 0.25, PLANK); s.box(0, F + H / 2, 0, D, H / 2, W, PLANK);
  // a steep roof of grass, wider than the hut, its ridge a little longer than its eaves
  const e = F + H - 0.35, r = F + H + 2.9, ew = W + 0.75, ed = D + 1, rw = W + 0.35; s.plate(at(ed, e, ew), at(ed, e, -ew), at(0.12, r, -rw), at(0.12, r, rw), REED); s.plate(at(-ed, e, -ew), at(-ed, e, ew), at(-0.12, r, rw), at(-0.12, r, -rw), REED); for (const k of [1, -1]) s.plate(at(-ed * k, e, ew * k), at(ed * k, e, ew * k), at(0.12 * k, r, rw * k), at(-0.12 * k, r, rw * k), RIDGE); s.box(0, r + 0.04, 0, 0.24, 0.16, rw + 0.3, RIDGE);
  s.plate(at(ed, e, -ew), at(ed, e, ew), at(-ed, e, ew), at(-ed, e, -ew), POST);
  const x = D + 0.02, pane = (z: number, y: number, w: number, h: number): void => s.plate(at(x, y - h, z + w), at(x, y - h, z - w), at(x, y + h, z - w), at(x, y + h, z + w), PANE, [lamp, 0, 0, 0]); pane(-1.35, F + 1.2, 0.5, 0.42); pane(1.35, F + 1.2, 0.5, 0.42); pane(0, F + 0.98, 0.42, 0.88); for (const k of [1, -1]) { const z = (W + 0.02) * k; s.plate(at(-0.55 * k, F + 0.8, z), at(0.55 * k, F + 0.8, z), at(0.55 * k, F + 1.6, z), at(-0.55 * k, F + 1.6, z), PANE, [lamp - 0.5, 0, 0, 0]); }
  // steps down to the sand, between two boards that go on into it wherever it lies
  s.small = true; for (let k = 0; k < STEPS; k++) s.box(D + 1.05 + k * 0.32, F - 0.25 - k * 0.42, 0.9, 0.17, 0.05, 0.55, PLANK); for (const z of [0.32, 1.48]) s.tube([{ p: at(D + 0.80, F - 0.02, z), r: 0.10, paint: POST }, { p: at(D + 0.80 + STEPS * 0.32, F - 0.02 - STEPS * 0.42, z), r: 0.10, paint: POST }], 4, undefined, false); s.small = false;
}

/** A jetty from (x, z), `long` metres toward +z when `way` is 1: planks 2.2 m wide, 1.1 m over the water, a pair of posts every 4 m that stand on the `ground`, a ladder and two bollards at its end. */
export function jetty(s: Shape, x: number, z: number, long: number, way: 1 | -1, ground: (x: number, z: number) => number): void {
  const H = 1.1, W = 1.1, bay = 4, n = Math.round(long / bay); s.box(x, H, z + (way * long) / 2, W, 0.07, long / 2, PLANK); for (const k of [-1, 1]) s.box(x + k * (W - 0.12), H - 0.17, z + (way * long) / 2, 0.07, 0.11, long / 2, POST);
  for (let i = 0; i <= n; i++) for (const k of [-1, 1]) { const y = z + way * Math.min(long - 0.15, 0.15 + i * bay), high = i === n || i % 3 === 0 ? 0.55 : 0.02, foot = Math.min(-0.4, ground(x + k * W, y) - 0.6); s.box(x + k * (W + 0.02), (H + high + foot) / 2, y, 0.11, (H + high - foot) / 2, 0.11, POST); }
  s.small = true; for (let i = 1; i * 1.6 < long; i++) s.box(x, H + 0.075, z + way * i * 1.6, W, 0.012, 0.025, POST); for (let i = 0; i < 5; i++) s.box(x + W + 0.16, 0.85 - i * 0.38, z + way * (long - 1.2), 0.03, 0.03, 0.26, PLANK); for (const k of [-1, 1]) s.box(x + W + 0.16, 0.30, z + way * (long - 1.2) + k * 0.28, 0.045, 1.35, 0.035, POST); s.small = false; // seams; a ladder with two sides that reach up past the planks and down into the water
}

/** Where the lamp of the lighthouse is above its foot, metres. */
export const LAMP_UP = 16.6;
/** The lighthouse, 19 m, standing at (0, 0, 0): a slender cream tower with one ink band, a gallery, the lamp under an ink cap; the keeper's room at its foot. */
export function lighthouse(s: Shape): void {
  const ring = (y: number, r: number, paint: Paint): { p: P3; r: number; paint: Paint } => ({ p: at(0, y, 0), r, paint }), sides = 14;
  s.tube([ring(-2.5, 3, CREAM), ring(0.5, 2.75, CREAM), ring(3.5, 2.3, CREAM), ring(8.4, 1.86, CREAM)], sides, undefined, false); s.tube([ring(8.4, 1.87, INK), ring(11.6, 1.64, INK)], sides, undefined, false); s.tube([ring(11.6, 1.63, CREAM), ring(14.4, 1.5, CREAM), ring(14.9, 1.95, CREAM), ring(15.25, 2.25, CREAM)], sides);
  s.small = true; for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, x = Math.cos(a) * 2.1, z = Math.sin(a) * 2.1; s.box(x, 15.7, z, 0.045, 0.5, 0.045, INK); } s.tube([ring(16.16, 2.13, INK), ring(16.26, 2.13, INK)], sides, undefined, false);
  s.tube([ring(15.25, 1.1, GLASS), ring(17.5, 1.1, GLASS)], 10); for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.2; s.box(Math.cos(a) * 1.13, 16.4, Math.sin(a) * 1.13, 0.05, 1.12, 0.05, INK); } s.small = false; s.tube([ring(17.45, 1.5, INK), ring(17.75, 1.42, INK), ring(18.55, 0.5, INK), ring(18.7, 0.12, INK), ring(19.2, 0.06, INK)], 12);
  const pane = (y: number, r: number, a: number): void => { const c = Math.cos(a), n = Math.sin(a), w = 0.28, h = 0.5, p = (u: number, v: number): P3 => at(c * r - n * u, y + v, n * r + c * u); s.plate(p(w, -h), p(-w, -h), p(-w, h), p(w, h), PANE, [-2.5, 0, 0, 0]); }; pane(5.6, 2.13, 1.5); pane(13, 1.6, 1.5); pane(6.4, 2.06, -1.7);
  // the keeper's room leans on the tower
  s.box(-4.1, 0.9, 0.4, 2.2, 1.9, 1.9, CREAM); const e = 2.75, r = 4.3; s.plate(at(-6.7, e, 2.7), at(-1.6, e, 2.7), at(-1.6, r, 0.4), at(-6.7, r, 0.4), INK); s.plate(at(-1.6, e, -1.9), at(-6.7, e, -1.9), at(-6.7, r, 0.4), at(-1.6, r, 0.4), INK); s.plate(at(-6.3, e, -1.5), at(-6.3, e, 2.3), at(-6.3, r, 0.4), at(-6.3, r, 0.4), CREAM);
  for (const k of [1, -1]) { const z = 0.4 + 1.93 * k; s.plate(at(-4.1 - 0.45 * k, 0.9, z), at(-4.1 + 0.45 * k, 0.9, z), at(-4.1 + 0.45 * k, 1.9, z), at(-4.1 - 0.45 * k, 1.9, z), PANE, [-3.5, 0, 0, 0]); } s.box(-5.3, 3.9, -0.7, 0.28, 0.9, 0.28, CREAM);
}

/** The cream line painted along a hull just over the water, metres. */ const WATERLINE = [0.27, 0.17] as const;
/** A small boat, 7.4 m long, its bow toward +x, water at y 0: ink hull with a cream strake and waterline, red under it, one cream sail. */
export function boat(): Shape {
  const s = new Shape(), HULL: Paint = [0.020, 0.045, 0.062, KIND.plain], KEEL: Paint = [0.21, 0.055, 0.032, KIND.plain], AROUND = 17, n = 9, rows: number[][] = [], face = s.index.length, L = 7.4;
  const rib = (f: number): { x: number; w: number; top: number; low: number } => ({ x: (f - 0.45) * L, w: 1.18 * Math.max(0, 1 - Math.abs((f - 0.42) / (f < 0.42 ? 0.6 : 0.58)) ** 2.6) + 0.03, top: 0.62 + 0.62 * Math.max(0, f - 0.35) ** 1.6 + 0.35 * Math.max(0, 0.2 - f), low: -0.55 + 0.5 * Math.max(0, f - 0.62) ** 1.4 * 2.4 });
  for (let i = 0; i < n; i++) { const { x, w, top, low } = rib(i / (n - 1)), row: number[] = [], side = WATERLINE.map((y) => 0.97 - 0.19 * clamp01((top - 0.165 - y) / (top - 0.165 - low) / 0.5)), at_ = [[1, top, CREAM], [0.985, top - 0.16, CREAM], [0.98, top - 0.165, HULL], [side[0]!, WATERLINE[0], HULL], [side[0]!, WATERLINE[0], CREAM], [side[1]!, WATERLINE[1], CREAM], [side[1]!, WATERLINE[1], KEEL], [0.70, (WATERLINE[1] + low) / 2, KEEL]] as const; for (const [k, y, paint] of at_) row.push(s.corner(x + 0.06, y, w * k, 0, 0, 1, paint)); row.push(s.corner(x, low, 0, 0, -1, 0, KEEL)); for (const [k, y, paint] of [...at_].reverse()) row.push(s.corner(x + 0.06, y, -w * k, 0, 0, -1, paint)); rows.push(row); }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < AROUND - 1; j++) { if (j === 3 || j === 5 || j === 10 || j === 12) continue; /* two paints meet here */ const a = rows[i]![j]!, b = rows[i]![j + 1]!, c = rows[i + 1]![j + 1]!, d = rows[i + 1]![j]!; s.face(a, b, c); s.face(a, c, d); } s.smooth(0, face);
  for (let i = 0; i < n - 1; i++) { const a = rib(i / (n - 1)), b = rib((i + 1) / (n - 1)); s.plate(at(a.x, a.top - 0.12, a.w * 0.95), at(b.x, b.top - 0.12, b.w * 0.95), at(b.x, b.top - 0.12, -b.w * 0.95), at(a.x, a.top - 0.12, -a.w * 0.95), PLANK); }
  // bow and stern are closed by the very corners of their ribs, strip by strip, so nothing gapes
  const p = (v: number): P3 => at(s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!), tint = (v: number): Paint => [s.paint[v * 4]!, s.paint[v * 4 + 1]!, s.paint[v * 4 + 2]!, KIND.plain]; for (const [row, flip] of [[rows[0]!, false], [rows[n - 1]!, true]] as const) for (let j = 0; j < (AROUND - 1) / 2; j++) { const a = p(row[j]!), b = p(row[AROUND - 1 - j]!), c = p(row[AROUND - 2 - j]!), d = p(row[j + 1]!); if (a.y - d.y < 1e-4) continue; if (flip) s.plate(a, d, c, b, tint(row[j + 1]!)); else s.plate(a, b, c, d, tint(row[j + 1]!)); }
  s.box(-1.5, 0.98, 0, 0.85, 0.36, 0.62, CREAM); s.box(-1.5, 1.38, 0, 0.98, 0.05, 0.74, INK); s.tube([{ p: at(0.7, 0.4, 0), r: 0.07, paint: PLANK }, { p: at(0.64, 7.7, 0), r: 0.04, paint: PLANK }], 5); s.tube([{ p: at(0.7, 1.75, 0), r: 0.05, paint: PLANK }, { p: at(-3.15, 1.95, 0.35), r: 0.045, paint: PLANK }], 5);
  // the sail: three-cornered, full of a light wind
  const rowsUp = 6, across = 4, from = s.count, f0 = s.index.length; for (let j = 0; j <= rowsUp; j++) for (let i = 0; i <= across; i++) { const v = j / rowsUp, u = i / across, wide = 3.75 * (1 - v) ** 0.86 + 0.05; s.corner(0.6 - u * wide, 1.95 + v * 5.55 + 0.1 * u * (1 - v), 0.62 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.06)) * (1 - v * 0.75) + 0.33 * u * (1 - v), 0, 0, 1, CREAM, [1, 0, 0, 0]); }
  for (let j = 0; j < rowsUp; j++) for (let i = 0; i < across; i++) { const a = from + j * (across + 1) + i, b = a + across + 1; s.face(a, a + 1, b); s.face(a + 1, b + 1, b); } s.smooth(from, f0); s.tube([{ p: at(-3.2, 0.9, 0), r: 0.03, paint: POST }, { p: at(-3.2, 2.35, 0), r: 0.03, paint: POST }], 4, undefined, false); s.box(-3.2, 2.42, 0, 0.09, 0.13, 0.09, GLASS); return s;
}
/** Where a boat's lamp hangs, in its own metres. */
export const BOAT_LAMP: P3 = { x: -3.2, y: 2.42, z: 0 };

/** A bell in a cage on a float: 2.4 m over the water. */
export function buoy(): Shape {
  const s = new Shape(), ring = (y: number, r: number, paint: Paint = AMBER): { p: P3; r: number; paint: Paint } => ({ p: at(0, y, 0), r, paint }); s.tube([ring(-0.9, 0.35), ring(-0.3, 0.98), ring(0.12, 1.02), ring(0.34, 0.92)], 12); s.tube([ring(0.02, 1.035, CREAM), ring(0.16, 1.025, CREAM)], 12, undefined, false);
  for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + 0.4, c = Math.cos(a), n = Math.sin(a), p = (r: number, y: number): P3 => at(c * r, y, n * r); s.tube([{ p: p(0.78, 0.3), r: 0.055, paint: AMBER }, { p: p(0.34, 2.0), r: 0.05, paint: AMBER }], 4, undefined, false); } for (const [y, r] of [[1.02, 0.6], [1.98, 0.35]] as const) for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, b = ((k + 1) / 8) * TAU, w = 0.05; const q = (t: number, o: number, h: number): P3 => at(Math.cos(t) * (r + o), y + h, Math.sin(t) * (r + o)); s.plate(q(a, 0.03, -w), q(b, 0.03, -w), q(b, 0.03, w), q(a, 0.03, w), AMBER); }
  s.tube([ring(0.98, 0.3, BELL), ring(1.12, 0.255, BELL), ring(1.42, 0.19, BELL), ring(1.56, 0.07, BELL)], 9); s.tube([ring(1.56, 0.03, INK), ring(2.0, 0.03, INK)], 4, undefined, false); s.tube([ring(2.0, 0.04), ring(2.2, 0.21), ring(2.42, 0.03)], 6); return s;
}
/** A rock of the size 1 as the sea leaves it: broad, low, cut by a few planes; its foot at the water has the radius 1. */
export function boulder(high: (a: number, f: number) => number): Shape {
  const s = new Shape(), N = 13, fs = [1.12, 1, 0.94, 0.8, 0.55, 0.28] as const, from = s.count; for (const [k, f] of fs.entries()) for (let j = 0; j < N; j++) { const a = ((j + (k % 2) * 0.5) / N) * TAU; s.corner(Math.cos(a) * f, k === 0 ? -0.6 : k === 1 ? -0.05 : high(a, f), Math.sin(a) * f, 0, 1, 0, [0, 0, 0, KIND.ground], [0.6, 0, 0, 0]); } const top = s.corner(0, high(0, 0), 0, 0, 1, 0, [0, 0, 0, KIND.ground], [0.6, 0, 0, 0]);
  for (let k = 0; k < fs.length - 1; k++) for (let j = 0; j < N; j++) { const a = from + k * N + j, b = from + k * N + ((j + 1) % N); s.face(a, a + N, b); s.face(b, a + N, b + N); } for (let j = 0; j < N; j++) s.face(from + (fs.length - 1) * N + j, top, from + (fs.length - 1) * N + ((j + 1) % N)); s.smooth(0, 0); return s;
}
