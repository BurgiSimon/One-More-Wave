// The land: one height for every place, read by the board that must not ride
// through rock, by the swell, and by the picture that draws the island. An island
// is a few hills with a cliff at the water and, where there is a fire, a slope of
// sand. Sizes: art bible 7 and design/gdd/sea-and-places.md.

import { clamp, clamp01, lerp, smooth } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { shortest } from '../sea/field.ts';
import type { Beach } from './layout.ts';

/** A hill in the island's own metres. `r` is where it meets the water, (ax, az) half the ridge of a long one, `peak` how far the top is pushed toward one side (parts of r), `cliff` the wall at the water, `soft` how round it is. */
export interface Hill { readonly x: number; readonly z: number; readonly r: number; readonly ax?: number; readonly az?: number; readonly high: number; readonly peak: readonly [number, number]; readonly cliff: number; readonly soft: number; readonly rough: number }
export type Look = 'green' | 'cay' | 'head' | 'eye' | 'sisters' | 'lamp';
export const HILLS: Record<Look, readonly Hill[]> = {
  green: [{ x: 0, z: 0, r: 124, high: 50, peak: [-0.36, 0.22], cliff: 6, soft: 1.5, rough: 0.07 }, { x: 62, z: -8, r: 62, high: 27, peak: [0.2, 0.1], cliff: 4, soft: 1.1, rough: 0.09 }, { x: -46, z: 27, r: 23, high: 64, peak: [-0.45, 0.2], cliff: 46, soft: 0.75, rough: 0.14 }],
  cay: [{ x: 0, z: 0, r: 74, high: 4.4, peak: [0.05, 0.1], cliff: 0.2, soft: 0.8, rough: 0.06 }, { x: -22, z: 20, r: 40, high: 13, peak: [-0.2, 0.2], cliff: 1.2, soft: 1.2, rough: 0.1 }],
  head: [{ x: 0, z: 0, r: 45, ax: 103, az: -79, high: 44, peak: [0, 0.3], cliff: 9, soft: 0.95, rough: 0.12 }],
  eye: [{ x: -16.5, z: 0, r: 9, high: 24, peak: [0.2, 0], cliff: 15, soft: 0.7, rough: 0.1 }, { x: 12, z: 0, r: 4.8, high: 22, peak: [-0.2, 0], cliff: 14, soft: 0.6, rough: 0.1 }],
  sisters: [{ x: -21, z: 0, r: 9, high: 22, peak: [0.25, 0.1], cliff: 12, soft: 0.6, rough: 0.12 }, { x: 9, z: 7, r: 6.2, high: 13, peak: [0.25, 0.1], cliff: 8, soft: 0.6, rough: 0.12 }, { x: 28, z: -7, r: 4.2, high: 6, peak: [0.25, 0.1], cliff: 4, soft: 0.6, rough: 0.12 }],
  lamp: [{ x: 0, z: 0, r: 29, high: 9, peak: [-0.15, 0.1], cliff: 4.5, soft: 0.7, rough: 0.14 }],
};

/** An island as it stands in the sea. `turn` -1 is its mirror image. */
export interface Island { readonly id: number; readonly name: string; readonly look: Look; readonly turn: 1 | -1; readonly x: number; readonly z: number; /** Half its width along the swell, and half its depth. */ readonly rx: number; readonly rz: number; readonly height: number; readonly hills: readonly Hill[]; readonly beach: Beach | null }
/** Puts a kind of island at a place. */
export function island(id: number, name: string, look: Look, x: number, z: number, turn: 1 | -1 = 1, beach: Beach | null = null, hills = HILLS[look]): Island {
  const reach = (f: (h: Hill) => number): number => Math.max(...hills.map(f)); return { id, name, look, turn, x, z, rx: reach((h) => Math.abs(h.x) + h.r + Math.abs(h.ax ?? 0)), rz: reach((h) => Math.abs(h.z) + h.r + Math.abs(h.az ?? 0)), height: reach((h) => h.high), hills, beach };
}

const DEEP = -20, SAND = 1 / 12, INLAND = 34;
const at = { d: 0, nx: 0, nz: 0, r: 1, k: 0 };
/** Where (x, z), in the island's metres, lies on a hill: metres outside its edge, the way out, and how far up it is, 0..1. */
function on(h: Hill, x: number, z: number, seed: number): typeof at {
  let dx = x - h.x, dz = z - h.z; const { ax = 0, az = 0 } = h, l = ax * ax + az * az; if (l) { const t = clamp((dx * ax + dz * az) / l, -1, 1); dx -= t * ax; dz -= t * az; }
  const d = Math.hypot(dx, dz) || 1e-6, a = Math.atan2(dz, dx), r = h.r * (1 + h.rough * (noise1(Math.cos(a) * 1.7 + 9, seed) + 0.7 * noise1(Math.sin(a) * 2.6 + 31, seed + 1)) + (l ? h.rough * 0.8 * noise1((x + z) / 23, seed + 2) : 0));
  at.d = d - r; at.nx = dx / d; at.nz = dz / d; at.r = r; const px = dx / r, pz = dz / r, [qx, qz] = h.peak, A = qx * qx + qz * qz - 1, B = 2 - 2 * (px * qx + pz * qz), C = px * px + pz * pz - 1; at.k = C >= 0 ? 0 : clamp01((-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A)); return at;
}
/** The sand carries her this many metres beside the painted width of a beach before the ground counts as rock. */ export const SAND_SIDE = 7;
/** How sandy a place is, 0..1, and how high the sand lies there. */
const sand = { w: 0, h: 0 };
function sandy(b: Beach | null, x: number, z: number): typeof sand {
  sand.w = 0; if (!b) return sand; const dx = shortest(x - b.x), dz = shortest(z - b.z), v = -(dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw)), u = Math.abs(-dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw)); if (u > b.wide || v < -90 || v > 70) return sand;
  sand.w = smooth(b.wide / 2 + SAND_SIDE + 6, b.wide / 2 + SAND_SIDE - 8, u) * smooth(INLAND + 22, INLAND, v) * smooth(-90, -50, v); sand.h = v * SAND + 0.35 * smooth(8, 26, v) * noise1(u / 9 + v / 13, 5); return sand;
}
/** What is sand: 0 rock or grass .. 1 sand, for ground `y` metres high on which a beach lies `w` thick (0..1). The picture paints by it and the board feels by it: sand never fells her. A cay is sand all round, as high as it is low. */
export const sandOf = (i: Island, w: number, y: number): number => clamp01(Math.max(w, i.look === 'cay' ? smooth(3.9, 3.1, y) : 0));
/** Height of an island's ground above the water at rest at world (x, z), metres; negative under water. */
export function heightOf(i: Island, x: number, z: number): number {
  const dx = shortest(x - i.x) * i.turn, dz = shortest(z - i.z); if (Math.abs(dx) > i.rx + 90 || Math.abs(dz) > i.rz + 90) return DEEP; let y = DEEP;
  for (const h of i.hills) { const o = on(h, dx, dz, i.id * 7), up = o.k; if (o.d >= 0) { y = Math.max(y, -o.d * (h.cliff < 1 ? 0.12 : 0.45)); continue; } const ridge = 1 + h.rough * 1.4 * noise1(Math.atan2(o.nz, o.nx) * 2.4 + 7, i.id * 7 + 3) * smooth(0, 0.25, up) * smooth(1, 0.6, up); y = Math.max(y, h.cliff * smooth(0, 0.05, up) + (h.high - h.cliff) * Math.pow(up, h.soft) * ridge); }
  const s = sandy(i.beach, x, z); return s.w > 0 ? lerp(y, s.h, s.w) : y;
}
/** The same at a place: 0 rock or grass .. 1 sand. */
export const softAt = (i: Island, x: number, z: number): number => { const y = heightOf(i, x, z); return sandOf(i, sandy(i.beach, x, z).w, y); };
/** Metres from (x, z) to where the nearest hill of an island comes out of the water, negative inside, the way out, and whether that shore is `soft`: sand (`sandOf`). A beach is none: it lets her up. */
export function rockOf(i: Island, x: number, z: number, out: { d: number; x: number; z: number; soft?: boolean }): void {
  const dx = shortest(x - i.x) * i.turn, dz = shortest(z - i.z); if (Math.abs(dx) > i.rx + 60 || Math.abs(dz) > i.rz + 60) return; const w = i.beach ? sandy(i.beach, x, z).w : 0; if (w > 0.4) return;
  for (const h of i.hills) { const o = on(h, dx, dz, i.id * 7); if (o.d < out.d) { out.d = o.d; out.x = o.nx * i.turn; out.z = o.nz; out.soft = sandOf(i, w, 0) > 0.5; } }
}
/** Metres of water between (x, z) and an island, 0 on land. */
export function away(i: Island, x: number, z: number): number { const dx = shortest(x - i.x) * i.turn, dz = shortest(z - i.z), rough = Math.max(Math.abs(dx) - i.rx, Math.abs(dz) - i.rz); if (rough > 90) return rough; let d = 1e9; for (const h of i.hills) d = Math.min(d, on(h, dx, dz, i.id * 7).d); return Math.max(0, d); }
