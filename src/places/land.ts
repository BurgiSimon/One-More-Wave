// The ground of an island as a mesh. Every corner asks src/world/terrain.ts how
// high the land is there, so one sees what one bumps into; only above the water's
// edge the rock is chiselled a little and the hills get their folds. Corners lie
// on rays from the summit to the shore, close together at the cliff.

import data from '../../data/places.json' with { type: 'json' };
import shore1 from '../../data/shore.json' with { type: 'json' };
import { clamp, clamp01, lerp, smooth, TAU } from '../core/math.ts';
import { hash2, noise1 } from '../core/rng.ts';
import { heightOf, sandOf, type Hill, type Island } from '../world/terrain.ts';
import { KIND, type Paint, type Shape } from '../gfx/shape.ts';

const L = data.land, /** Metres down for a metre out on the sand. */ SLOPE = shore1.swash.slope;
/** Shares of the way from the shore to the summit at which corners lie: many at the cliff, few on the slopes. */
const CLIFF = [0, 0.014, 0.03, 0.052, 0.085] as const;
/** A place on the shore, for foam and surge: where the rock (or sand) meets the water at rest, and which way out to sea is. */
export interface Shore { readonly x: number; readonly z: number; readonly nx: number; readonly nz: number; /** 0 rock .. 1 sand. */ readonly sand: number; /** Metres of shore it stands for. */ readonly long: number }
export interface Land { /** Index numbers of the fine ground, and of the coarse one for far away. */ readonly fine: number; readonly coarse: number[]; readonly shore: Shore[]; /** The same shore in shorter steps, for the line where water and ground meet. */ readonly edge: Shore[]; /** Metres of one such step. */ readonly step: number }

/** 0..1: how much a place belongs to the sand of the island's beach. `u` along the water, `v` inland. */
export function beachAt(i: Island, x: number, z: number): { u: number; v: number; w: number } {
  const b = i.beach; if (!b) return { u: 0, v: 0, w: 0 }; const dx = x + i.x - b.x, dz = z + i.z - b.z, v = -(dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw)), u = -dx * Math.sin(b.yaw) + dz * Math.cos(b.yaw);
  return { u, v, w: smooth(b.wide / 2 + 11, b.wide / 2 - 1, Math.abs(u)) * smooth(52, 36, v) * smooth(-90, -50, v) };
}
/** What the paint of the ground is told about a place on or beside a beach: where it lies there, and how much of the beach it is; a cay is one all round. */
const onBeach = (i: Island, w: { u: number; v: number; w: number }): Paint => [w.u, w.v, i.look === 'cay' ? 2 : w.w, KIND.ground];
/** Does this hill stand by itself, or on the flank of a bigger one? */
export const alone = (h: Hill, all: readonly Hill[]): boolean => !all.some((o) => { if (o === h || o.r <= h.r) return false; const ax = o.ax ?? 0, az = o.az ?? 0, l = ax * ax + az * az, dx = h.x - o.x, dz = h.z - o.z, t = l ? clamp((dx * ax + dz * az) / l, -1, 1) : 0; return Math.hypot(dx - t * ax, dz - t * az) < o.r; });

/** What the picture adds to the height above the cliff: folds that run down from the summit, knolls along a ridge, steps on the lamp's rock. Nothing at the water, nothing on the sand. */
function carve(i: Island, h: Hill, x: number, z: number, y: number, f: number, a: number, along: number, seed: number, rocky: number): number {
  const inland = smooth(0.05, 0.28, f) * rocky; if (inland <= 0) return y; const fold = noise1(a * 5.1 + 40, seed + 7) * 0.6 + noise1(a * 11 + 9, seed + 8) * 0.4, knoll = 0.6 * noise1(along / 31 + 5, seed + 9) + 0.4 * noise1(along / 13, seed + 10), wild = noise1(x / 17 + z / 29, seed + 11) + 0.6 * noise1(x / 9 - z / 12, seed + 12);
  let v = y + h.high * L.relief * (fold * smooth(1, 0.7, f) + 0.5 * wild * smooth(1, 0.9, f) + (h.ax ? 1.5 * knoll : 0)) * inland; if (i.look === 'lamp') { const s = 1.9, q = v / s, b = Math.floor(q); v = lerp(v, (b + smooth(0.35, 0.65, q - b)) * s, 0.85 * inland); } return Math.max(v, Math.min(y, 1));
}

/** Adds the ground of `i` around (0, 0). `slot` counts the places on the shore handed out so far. */
export function land(i: Island, s: Shape): Land {
  const coarse: number[] = [], shore: Shore[] = [], edge: Shore[] = [], rounds: { from: number; long: number }[] = [], face0 = s.index.length, high = (x: number, z: number): number => heightOf(i, x + i.x, z + i.z), seed = i.id * 31;
  for (const h of i.hills) if (alone(h, i.hills)) {
    const ax = (h.ax ?? 0) * i.turn, az = h.az ?? 0, half = Math.hypot(ax, az), ux = half ? ax / half : 1, uz = half ? az / half : 0, hx = h.x * i.turn, hz = h.z, around = TAU * h.r + 4 * half, tx = hx + h.peak[0] * i.turn * h.r, tz = hz + h.peak[1] * h.r, N = Math.max(26, Math.round(L.rays * Math.min(1, Math.sqrt(around / 780)) / 2) * 2), slopes = Math.max(7, Math.round(L.rings * Math.min(1, Math.sqrt(h.r / 90))));
    // the way round the hill: `at` a share of it gives where the ray begins and where it goes
    const ray = (share: number): { ox: number; oz: number; dx: number; dz: number } => {
      let q = (share - Math.floor(share)) * around; const arc = Math.PI * h.r, base = Math.atan2(uz, ux); let t = 1, a = 0;
      if (q < arc) a = base - Math.PI / 2 + q / h.r; else if (q < arc + 2 * half) { t = 1 - (q - arc) / half; a = base + Math.PI / 2; } else if (q < 2 * arc + 2 * half) { t = -1; a = base + Math.PI / 2 + (q - arc - 2 * half) / h.r; } else { t = -1 + (q - 2 * arc - 2 * half) / half; a = base - Math.PI / 2; }
      const ox = tx + t * ax, oz = tz + t * az, ex = hx + t * ax + Math.cos(a) * h.r - ox, ez = hz + t * az + Math.sin(a) * h.r - oz, l = Math.hypot(ex, ez); return { ox, oz, dx: ex / l, dz: ez / l };
    };
    /** Metres from the start of a ray to the water. */
    const reach = (r: { ox: number; oz: number; dx: number; dz: number }): number => { let a = h.r * 0.35, b = a; while (b < h.r * 2.4 + 60 && high(r.ox + r.dx * b, r.oz + r.dz * b) > 0) { a = b; b += Math.max(1, h.r * 0.05); } for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (high(r.ox + r.dx * m, r.oz + r.dz * m) > 0) a = m; else b = m; } return a; };
    // rays stand closer where there is sand, closest where it ends and the land rises beside it, and nowhere evenly: chiselled, not turned on a lathe
    const steps = 360, sum = new Float64Array(steps + 1); for (let k = 0; k < steps; k++) { const r = ray((k + 0.5) / steps), d = h.r * 0.9, w = beachAt(i, r.ox + r.dx * d, r.oz + r.dz * d), off = i.beach ? Math.abs(w.u) - i.beach.wide / 2 : 99, b = w.v < 60 ? smooth(26, 0, off) * L.onSand + smooth(-9, -1, off) * smooth(19, 11, off) * L.atEnds : 0; sum[k + 1] = sum[k]! + 1 + b; }
    const shareAt = (f: number): number => { const want = f * sum[steps]!; let k = 0; while (sum[k + 1]! < want) k++; return (k + (want - sum[k]!) / (sum[k + 1]! - sum[k]!)) / steps; };
    const fs = [...CLIFF, ...Array.from({ length: slopes }, (_, k) => lerp(CLIFF.at(-1)!, 1, ((k + 1) / slopes) ** 0.92))], M = fs.length + 2, from = s.count, slot = edge.length, spots = Math.max(6, Math.round(around / 26)), steps1 = Math.max(12, Math.round(around / L.edge)), amp = Math.min(L.chiselMost, L.chisel * h.r), rows: { x: number; z: number; r: number }[] = [];
    for (let j = 0; j < N; j++) {
      const jit = (hash2(j, 3, seed) - 0.5) * 0.55, r = ray(shareAt((j + 0.5 + jit) / N)), R = reach(r); rows.push({ x: r.ox + r.dx * R, z: r.oz + r.dz * R, r: R }); const place = (j / N) * steps1 + slot, own = beachAt(i, r.ox + r.dx * R, r.oz + r.dz * R), flat = i.look === 'cay' ? 1 : own.w; // under water rock falls off steeply, sand runs out slowly; both end where nobody can see it
      const apron = flat > 0 || (i.beach && own.v < 60 && Math.abs(own.u) < i.beach.wide / 2 + shore1.survey.ends) ? L.apron : 0; // as far beside a beach as the water thins out before it the ground lies right under the water, as sand would: else one looked through under the island and saw the sky (src/gfx/water.ts, clear1)
      for (let k = 0; k < M; k++) {
        const out = k === 0 ? lerp(L.under, L.shelf, flat) : k === 1 ? Math.max(lerp(2, L.shelf * 0.6, flat), apron) : 0, f = k < 2 ? 0 : fs[k - 2]!, d = R * (1 - f) + out; let x = r.ox + r.dx * d, z = r.oz + r.dz * d; const w = beachAt(i, x, z); let y = k === 2 ? 0 : high(x, z); if (k === 0) y = L.deep; else if (k === 1 && apron) y = Math.max(y, -out * SLOPE);
        const rocky = 1 - w.w, chip = amp * rocky * (0.55 + 0.45 * noise1(j * 0.37, seed + 5)) * hash2(j, k, seed + 1) * smooth(0, 0.02, f) * smooth(0.3, 0.09, f); x -= r.dx * chip; z -= r.dz * chip;
        if (f > 0) y = carve(i, h, x, z, y, f, Math.atan2(r.dz, r.dx), (r.ox - tx) * ux + (r.oz - tz) * uz, seed, rocky);
        const sand = sandOf(i, w.w, y); s.corner(x, y, z, 0, 1, 0, onBeach(i, w), [0, sand, f, place]);
      }
    }
    s.corner(tx, high(tx, tz), tz, 0, 1, 0, onBeach(i, beachAt(i, tx, tz)), [0, 0, 1, slot]); if (half) for (let j = 0; j < N; j++) { const q = (from + j * M + M - 1) * 3; s.pos[q + 1] = high(s.pos[q]!, s.pos[q + 2]!); }
    const at = (j: number, k: number): number => from + (j % N) * M + k;
    for (let j = 0; j < N; j++) for (let k = 0; k < M - 1; k++) { const a = at(j, k), b = at(j + 1, k), c = at(j + 1, k + 1), d = at(j, k + 1); if ((j + k) % 2) { s.face(a, d, b); s.face(b, d, c); } else { s.face(a, d, c); s.face(a, c, b); } }
    const ks = [0, 2, 4, 6]; for (let k = 8; k < M - 1; k += 2) ks.push(k); ks.push(M - 1); for (let j = 0; j < N; j += 2) for (let q = 0; q < ks.length - 1; q++) { const a = at(j, ks[q]!), b = at(j + 2, ks[q]!), c = at(j + 2, ks[q + 1]!), d = at(j, ks[q + 1]!); coarse.push(a, d, c, a, c, b); }
    // how hollow a place is: lower than what lies around it
    const y = (j: number, k: number): number => s.pos[at(j + N, k) * 3 + 1]!; for (let j = 0; j < N; j++) for (let k = 5; k < M - 1; k++) { const mean = (y(j - 2, k) + y(j + 2, k) + y(j, k - 1) + y(j, k + 1) + y(j - 1, k) + y(j + 1, k)) / 6; s.more[at(j, k) * 4] = clamp01(0.42 + ((mean - y(j, k)) / h.high) * 16); }
    const along = (many: number, to: Shore[]): void => { for (let q = 0; q <= many; q++) { const f = (q / many) * N, j = Math.floor(f), t = f - j, row = (k: number): { x: number; z: number } => rows[(k + N) % N]!, p = row(j), o = row(j + 1), a = row(j + Math.round(t) - 1), b = row(j + Math.round(t) + 1), tx2 = b.x - a.x, tz2 = b.z - a.z, l = Math.hypot(tx2, tz2) || 1, x = lerp(p.x, o.x, t), z = lerp(p.z, o.z, t); to.push({ x, z, nx: tz2 / l, nz: -tx2 / l, sand: sandOf(i, beachAt(i, x, z).w, 0) > 0.5 ? 1 : 0, long: q < many ? around / many : 0 }); } };
    along(spots, shore); along(steps1, edge); rounds.push({ from: slot, long: steps1 });
  }
  const fine = s.index.length - face0; s.smooth(0, face0); s.unwrap(s.index, rounds); s.unwrap(coarse, rounds); return { fine, coarse, shore, edge, step: L.edge };
}
