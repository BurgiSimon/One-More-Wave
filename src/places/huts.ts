// The huts of the beaches: a long house, one that is mostly veranda, a small
// store. Three outlines nobody mixes up from the water. All look along +x, stand
// on stilts over (0, 0, 0) and have a steep roof of grass. Measures: art bible 7.

import { KIND, type More, type P3, type Paint, type Shape } from '../gfx/shape.ts';

export type HutKind = 'long' | 'open' | 'store';
/** What others need to know of a hut, in its own metres. */
export interface HutBody { /** Half its size and how high its floor and its ridge lie, for its shadow. */ readonly deep: number; readonly wide: number; readonly low: number; readonly top: number; /** Where its light shines, and where its steps end. */ readonly lit: P3; readonly foot: { readonly x: number; readonly z: number } }

/** Paint in the colours of the art bible, linear. `POLE` is the dark wood of posts and rails. */
export const PLANK: Paint = [0.25, 0.155, 0.095, KIND.wall], BOARDS: Paint = [0.25, 0.155, 0.095, KIND.plain], POLE: Paint = [0.115, 0.075, 0.052, KIND.plain], REED: Paint = [0.40, 0.27, 0.11, KIND.reed], RIDGE: Paint = [0.235, 0.15, 0.07, KIND.plain], PANE: Paint = [0.035, 0.04, 0.055, KIND.window];
const PALE: Paint = [0.34, 0.235, 0.14, KIND.wall], GREY: Paint = [0.30, 0.225, 0.16, KIND.wall], NEVER = -99, at = (x: number, y: number, z: number): P3 => ({ x, y, z });

/** A thin post without ends: four sides, eight triangles. */
export const pole = (s: Shape, a: P3, b: P3, r: number, paint: Paint = POLE): void => s.tube([{ p: a, r, paint }, { p: b, r, paint }], 4, undefined, false);
/** A wall from (x0, z0) to (x1, z1); the roof stands `over` metres out before it and begins `gap` metres above it. */
function wall(s: Shape, x0: number, z0: number, x1: number, z1: number, low: number, high: number, over: number, paint: Paint = PLANK, gap = 0): void { const l = Math.hypot(x1 - x0, z1 - z0); s.plate(at(x0, low, z0), at(x1, low, z1), at(x1, high, z1), at(x0, high, z0), paint, [[0, high - low + gap, over, 0], [l, high - low + gap, over, 0], [l, gap, over, 0], [0, gap, over, 0]]); }
/** One side of a roof: ridge from a to b, eaves from d (under a) to c (under b). `whole`: over 1 its eaves are not torn, for another roof goes on there. */
export function slope(s: Shape, a: P3, b: P3, c: P3, d: P3, paint: Paint = REED, whole = 0): void { const long = (p: P3, q: P3): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), l = (long(a, d) + long(b, c)) / 2, e = long(c, d), r = long(a, b), m = (along: number, down: number): More => [along, down, l - down + whole, 0]; s.plate(a, b, c, d, paint, [m((e - r) / 2, 0), m((e + r) / 2, 0), m(e, l), m(0, l)]); }
/** A window or door in a wall that looks along +x. */
const pane = (s: Shape, x: number, y: number, z: number, w: number, h: number, sun: number): void => s.plate(at(x, y - h, z + w), at(x, y - h, z - w), at(x, y + h, z - w), at(x, y + h, z + w), PANE, [sun, 0, 0, 0]);
/** The same in a wall that looks along z. */
const side = (s: Shape, x: number, y: number, z: number, w: number, h: number, sun: number): void => s.plate(at(x - w, y - h, z), at(x + w, y - h, z), at(x + w, y + h, z), at(x - w, y + h, z), PANE, [sun, 0, 0, 0]);
/** Steps down to the sand from the edge of a floor F metres up, between two boards that go on into it wherever it lies. */
function steps(s: Shape, x: number, z: number, F: number, n: number): void {
  s.small = true; for (let k = 0; k < n; k++) { const a = x + 0.2 + k * 0.32, y = F - 0.22 - k * 0.42; s.plate(at(a - 0.17, y, z + 0.55), at(a + 0.17, y, z + 0.55), at(a + 0.17, y, z - 0.55), at(a - 0.17, y, z - 0.55), BOARDS); s.plate(at(a + 0.17, y - 0.1, z + 0.55), at(a + 0.17, y - 0.1, z - 0.55), at(a + 0.17, y, z - 0.55), at(a + 0.17, y, z + 0.55), BOARDS); }
  for (const k of [-0.58, 0.58]) pole(s, at(x - 0.05, F - 0.02, z + k), at(x - 0.05 + (n + 1) * 0.32, F - 0.02 - (n + 1) * 0.42, z + k), 0.1); s.small = false;
}
/** A floor of boards, half sizes. */
const floor = (s: Shape, x: number, y: number, z: number, hx: number, hz: number): void => s.box(x, y, z, hx, 0.09, hz, BOARDS);

/** The long house: ridge along the water, a gallery before it, a row of windows of which not all are lit. */
function long(s: Shape, lamp: number): HutBody {
  const F = 1.7, D = 1.8, W = 3.9, H = 2.1, x = D + 0.02; s.small = true; for (const a of [-D * 0.9, D + 0.75]) for (const z of [-W + 0.1, -W / 3, W / 3, W - 0.1]) pole(s, at(a, -1.8, z), at(a, F, z), 0.12); s.small = false;
  floor(s, 0.45, F, 0, D + 0.55, W + 0.15); const o = 0.95; wall(s, D, W, D, -W, F, F + H, o); wall(s, -D, -W, -D, W, F, F + H, o); wall(s, D, -W, -D, -W, F, F + H, 0.8); wall(s, -D, W, D, W, F, F + H, 0.8);
  const e = F + H - 0.35, r = F + H + 2.5, ew = W + 0.8, ed = D + 1.05, rw = W - 0.5; slope(s, at(0.1, r, rw), at(0.1, r, -rw), at(ed, e, -ew), at(ed, e, ew)); slope(s, at(-0.1, r, -rw), at(-0.1, r, rw), at(-ed, e, ew), at(-ed, e, -ew)); for (const k of [1, -1]) slope(s, at(-0.1 * k, r, rw * k), at(0.1 * k, r, rw * k), at(ed * k, e, ew * k), at(-ed * k, e, ew * k)); s.box(0, r + 0.04, 0, 0.22, 0.15, rw + 0.25, RIDGE); s.plate(at(ed, e, -ew), at(ed, e, ew), at(-ed, e, ew), at(-ed, e, -ew), POLE);
  for (const [z, sun] of [[-3, NEVER], [-1.45, lamp], [2.55, lamp - 1.4]] as const) pane(s, x, F + 1.2, z, 0.46, 0.42, sun); pane(s, x, F + 0.98, 0.9, 0.44, 0.88, lamp); for (const k of [1, -1]) side(s, 0, F + 1.2, (W + 0.02) * k, 0.5, 0.4, k > 0 ? lamp - 0.5 : NEVER);
  s.small = true; pole(s, at(D + 0.92, F + 0.85, W), at(D + 0.92, F + 0.85, 1.65), 0.05); pole(s, at(D + 0.92, F + 0.85, 0.1), at(D + 0.92, F + 0.85, -W), 0.05); for (const z of [W, 1.65, 0.1, -W / 2, -W]) pole(s, at(D + 0.92, F, z), at(D + 0.92, F + 0.88, z), 0.05); s.small = false; steps(s, D + 1.0, 0.9, F, 5);
  return { deep: D + 0.6, wide: W + 0.5, low: F, top: r - 0.6, lit: at(D + 0.6, F + 1.2, -0.3), foot: { x: D + 2.6, z: 0.9 } };
}
/** The open one: a small room far back, before it a wide veranda under a roof that runs on flatter and lower, held by four posts. */
function open(s: Shape, lamp: number): HutBody {
  const F = 1.35, W = 2.7, B = -2.5, M = -0.3, P = 2.5, H = 2.25; s.small = true; for (const z of [-W, -W / 3, W / 3, W]) { pole(s, at(P, -1.8, z), at(P, F + H - 0.42, z), 0.1); if (Math.abs(z) > 2) pole(s, at(B + 0.2, -1.8, z), at(B + 0.2, F, z), 0.12); } s.small = false; floor(s, 0.05, F, 0, P + 0.2, W + 0.2);
  wall(s, M, W, M, -W, F, F + H + 0.3, 2.9, PALE, 0.2); wall(s, B, -W, B, W, F, F + H, 0.8, PALE); wall(s, M, -W, B, -W, F, F + H, 0.7, PALE); wall(s, B, W, M, W, F, F + H, 0.7, PALE);
  const e = F + H - 0.3, r = F + H + 2.7, k0 = F + H + 0.62, kx = 0.35, ew = W + 0.75, rw = W - 0.55, fx = P + 0.75, fy = F + H - 0.52; slope(s, at(-1.3, r, rw), at(-1.3, r, -rw), at(kx, k0, -ew + 0.12), at(kx, k0, ew - 0.12), REED, 2); slope(s, at(kx - 0.12, k0 + 0.02, ew - 0.12), at(kx - 0.12, k0 + 0.02, -ew + 0.12), at(fx, fy, -ew), at(fx, fy, ew)); slope(s, at(-1.5, r, -rw), at(-1.5, r, rw), at(B - 0.85, e, ew), at(B - 0.85, e, -ew));
  for (const k of [1, -1]) { slope(s, at(-1.5, r, rw * k), at(-1.3, r, rw * k), at(kx, k0, (ew - 0.12) * k), at(B - 0.85, e, ew * k)); } s.box(-1.4, r + 0.03, 0, 0.22, 0.15, rw + 0.28, RIDGE); s.plate(at(kx, k0 - 0.12, -ew + 0.1), at(kx, k0 - 0.12, ew - 0.1), at(fx, fy - 0.08, ew), at(fx, fy - 0.08, -ew), POLE);
  pane(s, M + 0.02, F + 1.02, 0.35, 0.95, 0.92, lamp); pane(s, M + 0.02, F + 1.3, -1.75, 0.42, 0.4, NEVER); side(s, -1.4, F + 1.2, W + 0.02, 0.45, 0.4, lamp - 1); side(s, -1.4, F + 1.2, -W - 0.02, 0.45, 0.4, NEVER);
  s.small = true; for (const [a, b] of [[W, 1.75], [0.6, -W]] as const) for (const y of [0.45, 0.88]) pole(s, at(P, F + y, a), at(P, F + y, b), 0.045); for (const z of [1.75, 0.6]) pole(s, at(P, F, z), at(P, F + 0.9, z), 0.05); s.box(1.2, F + 0.5, -1.7, 0.35, 0.06, 0.8, BOARDS); s.box(1.2, F + 0.25, -1.7, 0.06, 0.25, 0.5, POLE); s.box(P - 0.05, F + H - 0.8, -W / 3 + 0.45, 0.09, 0.15, 0.09, PANE, [lamp, 0, 0, 0]); s.small = false; steps(s, P + 0.2, 1.18, F, 4);
  return { deep: P + 0.1, wide: W + 0.4, low: F + H - 0.7, top: r - 0.8, lit: at(P - 0.6, F + 1.3, 0.2), foot: { x: P + 1.6, z: 1.18 } };
}
/** The store: narrow, low over the sand, its gable to the sea, a wide counter with a flap that stands open, a box and a barrel beside it. */
function store(s: Shape, lamp: number): HutBody {
  const F = 0.55, W = 1.75, D = 1.7, H = 2.1; s.small = true; for (const a of [-D * 0.9, D * 0.9]) for (const z of [-W + 0.1, W - 0.1]) pole(s, at(a, -1.6, z), at(a, F, z), 0.12); s.small = false; floor(s, 0.2, F, 0, D + 0.35, W + 0.15);
  const e = F + H - 0.3, r = F + H + 2.35, ez = W + 0.7, ex = D + 0.95, h = H + 0.42; wall(s, D, W, D, -W, F, F + h, 0.7, GREY, 0.8); wall(s, -D, -W, -D, W, F, F + h, 0.7, GREY); wall(s, D, -W, -D, -W, F, F + h, 0.6, GREY); wall(s, -D, W, D, W, F, F + h, 0.6, GREY); for (const k of [1, -1]) s.plate(at(D * k, F + h, W), at(D * k, F + h, -W), at(D * k, r - 0.04, 0), at(D * k, r - 0.04, 0), GREY, [[0, 1.6, 0.8, 0], [W * 2, 1.6, 0.8, 0], [W, 0, 0.8, 0], [W, 0, 0.8, 0]]);
  for (const k of [1, -1]) slope(s, at(-ex * k, r, 0), at(ex * k, r, 0), at(ex * k, e, ez * k), at(-ex * k, e, ez * k)); s.box(0, r, 0, ex + 0.12, 0.13, 0.17, RIDGE);
  pane(s, D + 0.02, F + 1.35, 0.35, 1.05, 0.5, lamp); pane(s, D + 0.02, F + 0.95, -1.25, 0.34, 0.85, NEVER); side(s, 0, F + 1.25, W + 0.02, 0.45, 0.38, NEVER); side(s, 0, F + 1.25, -W - 0.02, 0.45, 0.38, lamp - 2);
  s.small = true; s.plate(at(D + 0.05, F + 1.95, 1.45), at(D + 0.05, F + 1.95, -0.75), at(D + 1.15, F + 2.2, -0.75), at(D + 1.15, F + 2.2, 1.45), [0.34, 0.19, 0.05, KIND.plain]); for (const z of [1.4, -0.7]) pole(s, at(D + 0.04, F + 0.95, z), at(D + 1.1, F + 2.18, z), 0.035); s.box(D + 0.22, F + 0.82, 0.35, 0.22, 0.05, 1.15, BOARDS); s.box(D + 1.05, F - 0.2, 2.3, 0.36, 0.36, 0.42, BOARDS); s.box(D + 0.95, F + 0.36, 2.2, 0.27, 0.22, 0.3, POLE); s.tube([{ p: at(D + 0.7, -0.4, -2.35), r: 0.3, paint: POLE }, { p: at(D + 0.7, 0.35, -2.35), r: 0.38, paint: BOARDS }, { p: at(D + 0.7, 0.85, -2.35), r: 0.31, paint: BOARDS }], 6); s.small = false; steps(s, D + 0.5, -1.25, F, 2);
  return { deep: D + 0.4, wide: W + 0.4, low: F - 0.3, top: r - 0.7, lit: at(D + 0.5, F + 1.35, 0.35), foot: { x: D + 1.6, z: -1.25 } };
}
/** Adds a hut that looks along +x; its lamps are lit when the sun is about `lamp` degrees high, some windows later, some never. */
export const hut = (s: Shape, lamp: number, kind: HutKind = 'long'): HutBody => (kind === 'open' ? open : kind === 'store' ? store : long)(s, lamp);
