// Where things stand. Nothing here is placed by hand in the sea: fires, huts and
// palms keep to the beach of their island, boats look for water where nobody
// rides. All of it follows from the layout and a seed. Numbers: data/places.json.

import data from '../../data/places.json' with { type: 'json' };
import { clamp, lerp, TAU } from '../core/math.ts';
import { between, makeRng, type Rng } from '../core/rng.ts';
import { shortest, SIZE } from '../sea/field.ts';
import type { Beach, Layout, Rock } from '../world/layout.ts';
import { heightOf, type Island } from '../world/terrain.ts';
import { bush, palms } from './growth.ts';
import { beachAt } from './land.ts';
import { hut, jetty, LAMP_UP, lighthouse } from './made.ts';
import type { P3, Shape } from './shape.ts';

interface Site { readonly beach?: readonly number[]; readonly isle?: readonly number[]; readonly n?: number }
interface Furniture { readonly palms: readonly Site[]; readonly huts: readonly Site[]; readonly bushes: number }
/** What shines on an island; places in metres from its middle. */
export interface Lights { /** Each hut with the sun height at which its lamp is lit. */ readonly huts: (P3 & { readonly sun: number })[]; /** The fire on the sand. */ readonly fire: P3 | null; /** The lamp of the lighthouse. */ readonly lamp: P3 | null }

/** Where the fire of a beach burns: on dry sand, a step to the side of the middle. World place. */
export function fireAt(i: Island, b: Beach): P3 {
  const ox = Math.cos(b.yaw), oz = Math.sin(b.yaw), side = data.fire.aside; let v = 3; while (v < 26 && heightOf(i, b.x - ox * v - oz * side, b.z - oz * v + ox * side) < data.fire.height) v += 0.25;
  const x = b.x - ox * v - oz * side, z = b.z - oz * v + ox * side; return { x, y: heightOf(i, x, z), z };
}

/** A long rock near a beach is a jetty: from its end on the sand, how long, which way it runs (z). */
export function pier(i: Island, r: Rock): { x: number; z: number; long: number; way: 1 | -1 } | null {
  if (!r.az || r.ax || Math.abs(shortest(r.x - i.x)) > i.rx || Math.abs(shortest(r.z - i.z)) > i.rz + 40) return null; const x = shortest(r.x - i.x), z = shortest(r.z - i.z), way = heightOf(i, i.x + x, i.z + z - r.az) > heightOf(i, i.x + x, i.z + z + r.az) ? 1 : -1; return { x, z: z - way * Math.abs(r.az), long: 2 * Math.abs(r.az), way };
}

/** Puts huts, palms, bushes, the lighthouse and a jetty on an island. */
export function furnish(i: Island, s: Shape, rng: Rng, rocks: readonly Rock[] = []): Lights {
  const f = (data.sites as Record<string, Furniture>)[i.look]!, high = (x: number, z: number): number => heightOf(i, i.x + x, i.z + z), b = i.beach, lights: Lights = { huts: [], fire: null, lamp: null };
  /** A place given beside the beach or in the island's metres; null when the island has no beach or it lies under water. */
  const at = (q: Site): { x: number; z: number } | null => { let x: number, z: number; if (q.beach) { if (!b) return null; const [u, v] = q.beach as [number, number], ox = Math.cos(b.yaw), oz = Math.sin(b.yaw); x = b.x - i.x - ox * v - oz * u; z = b.z - i.z - oz * v + ox * u; } else { x = q.isle![0]! * i.turn; z = q.isle![1]!; } return high(x, z) > 0.6 ? { x, z } : null; };
  const out = b?.yaw ?? -Math.PI / 2, wind = 1.2, [w0, w1] = data.light.windows as [number, number]; f.huts.forEach((q, k) => {
    const p = at(q); if (!p) return; const sun = lerp(w0, w1, (k + 0.5 * rng()) / f.huts.length), y = Math.min(high(p.x - 2, p.z), high(p.x + 2, p.z), high(p.x, p.z - 2), high(p.x, p.z + 2)), yaw = out + between(rng, -0.35, 0.35); s.stand = { ...p, y, yaw, size: between(rng, 0.95, 1.15) }; hut(s, sun); s.stand = null; lights.huts.push({ x: p.x + Math.cos(yaw) * 2.6, y: y + 2.9, z: p.z + Math.sin(yaw) * 2.6, sun });
  });
  for (const q of f.palms) { const p = at(q); if (p) palms(s, rng, p.x, p.z, q.n!, q.beach ? out + between(rng, -0.9, 0.9) : wind, high); }
  if (i.look === 'lamp') { const h = i.hills[0]!, x = (h.x + h.peak[0] * h.r) * i.turn, z = h.z + h.peak[1] * h.r, y = high(x, z) - 0.3; s.stand = { x, y, z, yaw: 0.6, size: 1 }; lighthouse(s); s.stand = null; (lights as { lamp: P3 | null }).lamp = { x, y: y + LAMP_UP, z }; }
  for (const r of rocks) { const p = pier(i, r); if (p) jetty(s, p.x, p.z, p.long, p.way, high); }
  if (b) { const p = fireAt(i, b); (lights as { fire: P3 | null }).fire = { x: p.x - i.x, y: p.y, z: p.z - i.z }; }
  // bushes where the ground is not too steep: some on the ridge against the sky, most in the folds, a few behind the sand
  for (let k = 0, tries = 0; k < f.bushes && tries < f.bushes * 12; tries++) {
    const h = i.hills[tries % i.hills.length]!, a = rng() * TAU, r = h.r * Math.sqrt(rng()) * 0.9, t = between(rng, -1, 1), x = (h.x + (h.ax ?? 0) * t + Math.cos(a) * r) * i.turn, z = h.z + (h.az ?? 0) * t + Math.sin(a) * r, y = high(x, z), sand = beachAt(i, x, z), steep = Math.hypot(high(x + 2, z) - y, high(x, z + 2) - y) / 2; if (y < (i.look === 'cay' ? 3.6 : 7) || steep > 0.95 || (sand.w > 0.05 && sand.v < 40)) continue;
    const clump = i.look === 'lamp' ? 1 : 1 + Math.floor(rng() * 3); for (let c = 0; c < clump && k < f.bushes; c++, k++) { const px = x + between(rng, -4, 4) * c, pz = z + between(rng, -4, 4) * c, size = i.look === 'lamp' ? between(rng, 0.6, 1.1) : between(rng, 1.7, 3.4) * (i.look === 'cay' ? 0.75 : 1); s.small = k % 3 === 2; bush(s, rng, px, high(px, pz) - 0.25 * size, pz, size, rng()); s.small = false; }
  }
  return lights;
}

/** Metres of free water around a place: to where a wave breaks or a curl runs, to rock, to a rip, to a bell. Negative inside one of them. */
export function free(l: Layout, x: number, z: number): number {
  let d = 1e9; for (const r of l.reefs) { const zeta = -shortest(z - r.z), dx = shortest(x - r.x), run = Math.max(r.right?.run ?? 0, r.left?.run ?? 0), q = clamp(zeta, 0, run), hi = r.right ? r.right.offset(Math.min(q, r.right.run)) : 10, lo = r.left ? -r.left.offset(Math.min(q, r.left.run)) : -10; d = Math.min(d, Math.max(dx - hi, lo - dx, -zeta, zeta - run - 30) - 12); }
  for (const i of l.islands) for (const h of i.hills) { const ax = (h.ax ?? 0) * i.turn, az = h.az ?? 0, dx = shortest(x - i.x) - h.x * i.turn, dz = shortest(z - i.z) - h.z, q = ax * ax + az * az, t = q ? clamp((dx * ax + dz * az) / q, -1, 1) : 0; d = Math.min(d, Math.hypot(dx - t * ax, dz - t * az) - h.r * 1.12); }
  for (const r of l.rocks) { const dx = shortest(x - r.x), dz = shortest(z - r.z), q = r.ax * r.ax + r.az * r.az, t = q ? clamp((dx * r.ax + dz * r.az) / q, -1, 1) : 0; d = Math.min(d, Math.hypot(dx - t * r.ax, dz - t * r.az) - r.r); } for (const b of l.buoys) d = Math.min(d, Math.hypot(shortest(x - b.x), shortest(z - b.z)) - 4);
  for (const r of l.rips) for (let k = 0; k < r.path.length - 1; k++) { const [ax, az] = r.path[k]!, [bx, bz] = r.path[k + 1]!, ux = bx - ax, uz = bz - az, px = shortest(x - ax), pz = shortest(z - az), t = clamp((px * ux + pz * uz) / (ux * ux + uz * uz), 0, 1); d = Math.min(d, Math.hypot(px - t * ux, pz - t * uz) - r.wide / 2); }
  return d;
}
/** The way of a boat: round and round an oval, or, with no size, at anchor. Radians a second. */
export interface Course { readonly x: number; readonly z: number; readonly a: number; readonly b: number; readonly turn: number; readonly pace: number; readonly from: number; /** Made fast: it hardly swings. */ readonly tied?: boolean }
/** Is there free water all the way round? */
function clear(l: Layout, c: Course): boolean { const o = { x: 0, z: 0, yaw: 0 }; for (let k = 0; k < 64; k++) if (free(l, along(c, ((k / 64) * TAU) / Math.abs(c.pace), o).x, o.z) < data.boats.clear * 0.75) return false; return true; }
/** Boats for a sea: one at anchor off each beach, some drawing slowly past in open water, all where nobody rides. */
export function courses(l: Layout, seed: number): Course[] {
  const rng = makeRng(seed * 77 + 5), B = data.boats, out: Course[] = []; for (const b of l.beaches) {
    // a beach with a jetty has its two boats tied up there, one on either side of the end
    const isle = l.islands.find((i) => i.name === b.island), piers = isle ? l.rocks.map((r) => pier(isle, r)).filter((p) => !!p) : []; if (isle && piers.length) { for (const p of piers) for (const k of [-1, 1]) out.push({ x: isle.x + p.x + k * B.berth, z: isle.z + p.z + p.way * (p.long - 4.5 - (k > 0 ? 2.5 : 0)), a: 0, b: 0, turn: (p.way * Math.PI) / 2, pace: 0, from: rng() * 6, tied: true }); continue; }
    let best = null as { x: number; z: number } | null, most = 14; for (let k = 0; k < 90; k++) { const off = between(rng, B.off[0]!, B.off[1]!), side = between(rng, -115, 115), x = b.x + Math.cos(b.yaw) * off - Math.sin(b.yaw) * side, z = b.z + Math.sin(b.yaw) * off + Math.cos(b.yaw) * side, room = free(l, x, z), d = Math.min(room, 34) + Math.abs(side) * 0.12; if (room > 16 && Math.abs(side) > 22 && d > most) { most = d; best = { x, z }; } }
    if (best) out.push({ ...best, a: 0, b: 0, turn: b.yaw + between(rng, -0.8, 0.8), pace: 0, from: rng() * 6 });
  }
  const open: { x: number; z: number; d: number }[] = []; for (let k = 0; k < 260; k++) { const x = rng() * SIZE, z = rng() * SIZE, d = free(l, x, z); if (d > B.clear + 45) open.push({ x, z, d }); } open.sort((p, q) => q.d - p.d);
  let n = 0; for (const p of open) { if (n >= B.sailing) break; if (out.some((q) => Math.hypot(shortest(q.x - p.x), shortest(q.z - p.z)) < B.apart)) continue; const flat = between(rng, 0.5, 0.8), turn = rng() * TAU, way = rng() < 0.5 ? -1 : 1, from = rng() * TAU;
    for (let a = p.d - B.clear; a > 28; a *= 0.8) { const c = { x: p.x, z: p.z, a, b: a * flat, turn, pace: (way * B.speed) / (a * Math.sqrt((1 + flat * flat) / 2)), from }; if (!clear(l, c)) continue; out.push(c); n++; break; } }
  return out;
}
/** Where a boat is at second `t`, and which way it looks. */
export function along(c: Course, t: number, o: { x: number; z: number; yaw: number }): typeof o {
  if (!c.pace) { const loose = c.tied ? 0.12 : 1; o.x = c.x; o.z = c.z; o.yaw = c.turn + loose * (0.22 * Math.sin(t * 0.07 + c.from) + 0.06 * Math.sin(t * 0.31)); return o; } // at anchor it swings
  const p = c.from + c.pace * t, u = Math.cos(p) * c.a, v = Math.sin(p) * c.b, du = -Math.sin(p) * c.a * c.pace, dv = Math.cos(p) * c.b * c.pace, k = Math.cos(c.turn), q = Math.sin(c.turn); o.x = c.x + u * k - v * q; o.z = c.z + u * q + v * k; o.yaw = Math.atan2(du * q + dv * k, du * k - dv * q); return o;
}
