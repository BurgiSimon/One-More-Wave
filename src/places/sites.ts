// Where things stand. Nothing here is placed by hand in the sea: fires, huts and
// palms keep to the beach of their island, boats look for water where nobody
// rides. All of it follows from the layout and a seed. Numbers: data/places.json.

import data from '../../data/places.json' with { type: 'json' };
import { clamp, clamp01, lerp, TAU } from '../core/math.ts';
import { between, makeRng, type Rng } from '../core/rng.ts';
import { shortest, SIZE } from '../sea/field.ts';
import type { Beach, Layout, Rock } from '../world/layout.ts';
import { heightOf, rockOf, type Island } from '../world/terrain.ts';
import { cairn, canoe, hearth, ladder, line, nets, posts, rack, skiff, stone, sunshade, tuft } from './dress.ts';
import { driftwood, TRUNK } from '../gfx/driftwood.ts';
import { floorOf, lying, under, type Floor } from './floor.ts';
import { bush, palms } from './growth.ts';
import { hut, type HutKind } from './huts.ts';
import { beachAt, type Shore } from './land.ts';
import { gangway, jetty, JETTY, LAMP_UP, lighthouse, PLANKS } from './made.ts';
import { Casts, CASTS } from './shade.ts';
import type { P3, Shape } from '../gfx/shape.ts';
import { onPath, turfAt, type Way } from './turf.ts';

interface Site { readonly beach?: readonly number[]; readonly isle?: readonly number[]; readonly n?: number }
/** A hut: its kind, how it is turned from the way to the sea, degrees, its size, and how late its lamp is lit: 0 with the first of all huts, 1 with the last. */
interface House extends Site { readonly kind: HutKind; readonly turn: number; readonly size: number; readonly late: number }
/** Something that lies or stands about: what, which way (degrees from the way to the sea), how big. */
interface Thing extends Site { readonly what: 'canoe' | 'skiff' | 'rack' | 'line' | 'nets' | 'sunshade' | 'trunk' | 'posts' | 'cairn' | 'stone' | 'grove'; readonly turn?: number; readonly size?: number; readonly paint?: number; /** A stone: how high for its width. */ readonly flat?: number }
interface Furniture { readonly palms: readonly Site[]; readonly huts: readonly House[]; readonly things: readonly Thing[]; readonly bushes: number; /** Clumps of beach grass along the border of the sand, and stones where it meets the rock. */ readonly tufts: number; readonly stones: number; /** Rocks that have fallen to the foot of its cliffs. */ readonly fallen: number; /** The hut the path leads to. */ readonly path?: number }
/** What shines on an island; places in metres from its middle. */
export interface Lights { /** Each hut with the sun height at which its lamp is lit. */ readonly huts: (P3 & { readonly sun: number })[]; /** The fire on the sand. */ readonly fire: P3 | null; /** The lamp of the lighthouse. */ readonly lamp: P3 | null; /** The path from the fire to a hut, in metres along the water and inland. */ readonly way: Way | null }

/** Where the fire of a beach burns: on dry sand, a step to the side of the middle. World place. */
export function fireAt(i: Island, b: Beach): P3 {
  const ox = Math.cos(b.yaw), oz = Math.sin(b.yaw), side = data.fire.aside; let v = 3; while (v < 26 && heightOf(i, b.x - ox * v - oz * side, b.z - oz * v + ox * side) < data.fire.height) v += 0.25;
  const x = b.x - ox * v - oz * side, z = b.z - oz * v + ox * side; return { x, y: heightOf(i, x, z), z };
}

/** A long rock near a beach is a jetty: from its end on the sand, how long, which way it runs (z). */
export function pier(i: Island, r: Rock): { x: number; z: number; long: number; way: 1 | -1 } | null {
  if (!r.az || r.ax || Math.abs(shortest(r.x - i.x)) > i.rx || Math.abs(shortest(r.z - i.z)) > i.rz + 40) return null; const x = shortest(r.x - i.x), z = shortest(r.z - i.z), way = heightOf(i, i.x + x, i.z + z - r.az) > heightOf(i, i.x + x, i.z + z + r.az) ? 1 : -1; return { x, z: z - way * Math.abs(r.az), long: 2 * Math.abs(r.az), way };
}

const RAD = Math.PI / 180;
/** Puts huts, palms, bushes, the lighthouse, a jetty and all that lies about on an island. `s` holds nothing but its fine ground yet, and on that as it is drawn (floor.ts) all of it stands; `casts` takes what throws a shadow on the sand; `shore` is where its rock meets the water, `line` the same in short steps. */
export function furnish(i: Island, s: Shape, rng: Rng, rocks: readonly Rock[] = [], casts = new Casts(), shore: readonly Shore[] = [], line: readonly Shore[] = []): Lights {
  const floor = floorOf(s, s.index.length, data.land.deep), f = (data.sites as unknown as Record<string, Furniture>)[i.look]!, high = (x: number, z: number): number => heightOf(i, i.x + x, i.z + z), b = i.beach, lights: Lights = { huts: [], fire: null, lamp: null, way: null }, own = lights as { -readonly [K in keyof Lights]: Lights[K] }, out = b?.yaw ?? -Math.PI / 2, ox = Math.cos(out), oz = Math.sin(out), /** where the ladder of the lighthouse goes down, in the lee */ way = i.look === 'lamp' ? shore.reduce<Shore | null>((a, q) => (q.long && (!a || q.nz < a.nz) ? q : a), null) : null;
  /** A place on the beach: `u` along the water, `v` inland. */
  const spot = (u: number, v: number): { x: number; z: number } => ({ x: b!.x - i.x - ox * v - oz * u, z: b!.z - i.z - oz * v + ox * u });
  /** A place given beside the beach or in the island's metres; null when the island has no beach or it lies under water. */
  const at = (q: Site): { x: number; z: number } | null => { if (q.beach && !b) return null; const p = q.beach ? spot(q.beach[0]!, q.beach[1]!) : { x: q.isle![0]! * i.turn, z: q.isle![1]! }; return high(p.x, p.z) > 0.6 ? p : null; };
  const [w0, w1] = data.light.windows as [number, number]; f.huts.forEach((q, k) => {
    const p = at(q); if (!p) return; const y = Math.min(high(p.x - 2, p.z), high(p.x + 2, p.z), high(p.x, p.z - 2), high(p.x, p.z + 2)), yaw = out + q.turn * RAD, { size } = q, c = Math.cos(yaw), n = Math.sin(yaw), to = (x: number, z: number): { x: number; z: number } => ({ x: p.x + (x * c - z * n) * size, z: p.z + (x * n + z * c) * size }), sun = lerp(w0, w1, q.late); s.stand = { ...p, y, yaw, size }; const h = hut(s, sun, q.kind); s.stand = null;
    lights.huts.push({ ...to(h.lit.x, h.lit.z), y: y + h.lit.y * size, sun }); casts.box(p.x, p.z, y + h.low * size, y + h.top * size, h.deep * size, h.wide * size, yaw); if (k === f.path && b) { const e = to(h.foot.x, h.foot.z), dx = e.x + i.x - b.x, dz = e.z + i.z - b.z; own.way = [data.turf.pathFrom[0]!, data.turf.pathFrom[1]!, -dx * oz + dz * ox, -(dx * ox + dz * oz)]; }
  });
  for (const q of f.palms) { const p = at(q); if (p) palms(s, rng, p.x, p.z, q.n!, q.beach ? out + between(rng, -0.9, 0.9) : 1.2, high, q.beach || i.look === 'cay' ? casts : null, floor); }
  if (i.look === 'lamp') { const h = i.hills[0]!, x = (h.x + h.peak[0] * h.r) * i.turn, z = h.z + h.peak[1] * h.r, y = high(x, z) - 0.3; s.stand = { x, y, z, yaw: 0.6, size: 1 }; lighthouse(s); s.stand = null; const p = way ?? { x: 0, z: -29, nx: 0, nz: -1 }, top = data.drift.ladder; s.small = true; s.stand = { x: p.x - p.nx * 1.2, y: top, z: p.z - p.nz * 1.2, yaw: Math.atan2(p.nz, p.nx), size: 1 }; ladder(s, top + 2); s.stand = null; s.small = false; own.lamp = { x, y: y + LAMP_UP, z }; }
  for (const r of rocks) { const p = pier(i, r); if (!p) continue; jetty(s, p.x, p.z, p.long, p.way, high); const more = gangway((t) => high(p.x, p.z - p.way * t)), down = high(p.x, p.z - p.way * more); casts.box(p.x, p.z + (p.way * p.long) / 2, PLANKS - 0.24, PLANKS + 0.07, JETTY, p.long / 2, 0); casts.box(p.x, p.z - (p.way * more) / 2, down, (PLANKS + down) / 2, JETTY, more / 2, 0); }
  if (b) { const p = fireAt(i, b); own.fire = { x: p.x - i.x, y: p.y, z: p.z - i.z }; s.small = true; hearth(s, makeRng(i.id + 5), own.fire.x, own.fire.z, data.fire.ring, floor); s.small = false; }
  bushes(i, s, rng, f.bushes, high); s.small = true; for (const q of f.things) { const p = at(q); if (p) place(s, rng, q, p, out, high, floor, casts); }
  if (b) { edge(i, s, rng, f, spot, high, floor, casts); if (lights.way) kerb(s, rng, lights.way, spot, floor); } foot(i, s, rng, shore, line, f.fallen, floor, way); s.small = false; return lights;
}

/** Does a wall of rock stand so near that a bush of `r` metres would grow into it, or would it hang over an edge? */
const against = (high: (x: number, z: number) => number, x: number, z: number, r: number): boolean => { const y = high(x, z), { rise, fall } = data.groves; for (let k = 0; k < 8; k++) { const up = high(x + Math.cos((k / 8) * TAU) * r, z + Math.sin((k / 8) * TAU) * r) - y; if (up > rise * r || up < -fall * r) return true; } return false; };
/** Bushes in groves: each a big crown with smaller ones leaning on it, one light for the whole grove. Some stand on the ridge against the sky, most in the folds; none on sand, none where it is too steep to stand. */
function bushes(i: Island, s: Shape, rng: Rng, many: number, high: (x: number, z: number) => number): void {
  const cay = i.look === 'cay', lamp = i.look === 'lamp', G = data.groves; for (let k = 0, tries = 0; k < many && tries < many * 12; tries++) {
    const h = i.hills[tries % i.hills.length]!, a = rng() * TAU, r = h.r * Math.sqrt(rng()) * 0.9, t = between(rng, -1, 1), x = (h.x + (h.ax ?? 0) * t + Math.cos(a) * r) * i.turn, z = h.z + (h.az ?? 0) * t + Math.sin(a) * r, lean = rng() * TAU, light = rng(), clump = lamp ? 1 : 3 + Math.floor(rng() * 4), wide = (lamp ? 0.85 : between(rng, G.size[0]!, G.size[1]!)) * (cay ? 0.7 : 1);
    for (let c = 0; c < clump && k < many; c++) {
      const far = c ? wide * (0.75 + 0.42 * c) : 0, way = lean + (c % 2 ? 0 : Math.PI) + between(rng, -0.7, 0.7), px = x + Math.cos(way) * far, pz = z + Math.sin(way) * far, y = high(px, pz), sand = beachAt(i, px, pz), steep = Math.hypot(high(px + 2, pz) - y, high(px, pz + 2) - y) / 2; if (y < (cay ? 3.6 : 7) || steep > G.steepest || (sand.w > 0.05 && sand.v < 40)) { if (c) continue; break; }
      const size = c ? wide * between(rng, 0.5, 0.82) : wide; if (against(high, px, pz, size)) { if (c) continue; break; } bush(s, rng, px, pz, size, clamp01(light + between(rng, -0.12, 0.12)), high); k++;
    }
  }
}
const ring = { low: 0, high: 0 };
/** Can a stone of `r` metres lie at (x, z)? Not where the ground under its rim climbs by more than half its size: there it would roll. */
export const lies = (floor: Floor, x: number, z: number, r: number): boolean => { under(floor, x, z, r, ring); return ring.high - ring.low < data.drift.tilt * 2 * r; };
/** The shadow of a big stone. */
const dim = (casts: Casts, x: number, y: number, z: number, r: number, flat: number): void => casts.crown(x, y, z, x, y + 0.55 * flat * r, z, 0.95 * r, false);
/** One thing on the sand, and its shadow. */
function place(s: Shape, rng: Rng, q: Thing, p: { x: number; z: number }, out: number, high: (x: number, z: number) => number, floor: Floor, casts: Casts): void {
  const yaw = out + (q.turn ?? 0) * RAD, size = q.size ?? 1, y = floor(p.x, p.z), n = q.n ?? 4, c = Math.cos(yaw), w = Math.sin(yaw), box = (low: number, top: number, hx: number, hz: number): void => casts.box(p.x, p.z, y + low * size, y + top * size, hx * size, hz * size, yaw);
  if (q.what === 'grove') {
    const ox = Math.cos(out), oz = Math.sin(out); for (let k = 0; k < n; k++) {
      const a = rng() * TAU, far = k ? size * between(rng, 0.7, 1.7) : 0, r = k ? size * between(rng, 0.45, 0.8) : size, light = clamp01((q.paint ?? 0.5) + between(rng, -0.1, 0.1)); let x = p.x + Math.cos(a) * far, z = p.z + Math.sin(a) * far, step = 0; while (step < 14 && against(high, x, z, r)) { x += ox * 0.6; z += oz * 0.6; step++; } /* down from the cliff behind it */
      if (step < 14) { const foot = floor(x, z); casts.crown(x, foot, z, x, foot + 0.7 * r, z, r, false); bush(s, rng, x, z, r, light, floor, true); }
    } return;
  }
  if (q.what === 'stone') { const flat = q.flat ?? 0.8; stone(s, rng, p.x, y, p.z, size, flat, n > 4, true, floor); dim(casts, p.x, y, p.z, size, flat); return; } const long = { canoe: [2.6, 1.2], skiff: [1.4, 0.5], trunk: [1.9, 0.3] }[q.what as string]; s.stand = long ? lying(floor, p.x, p.z, yaw, long[0]! * size, long[1]! * size, size) : { ...p, y, yaw, size };
  if (q.what === 'canoe') { canoe(s, q.paint); box(0, 0.75, 3.2, 0.42); } else if (q.what === 'skiff') { skiff(s); box(0, 0.6, 1.8, 0.65); } else if (q.what === 'rack') { rack(s, n); box(0, 2.4, 0.28, n * 0.42); } else if (q.what === 'line') { line(s, rng, 6.6, n); box(0.95, 2.05, 0.05, 2.8); } else if (q.what === 'nets') { nets(s, rng, 4.4); box(0.8, 2.1, 0.06, 2.1); }
  else if (q.what === 'sunshade') { sunshade(s); casts.crown(p.x, y, p.z, p.x, y + 2.4 * size, p.z, 1.9 * size, false); } else if (q.what === 'trunk') { driftwood(s, rng, TRUNK.long, TRUNK.thick, !!q.paint); box(0, 0.6, 2.5, 0.4); } else if (q.what === 'posts') posts(s, rng, n, 2.6, (l) => floor(p.x + c * l, p.z + w * l) - y); else cairn(s, rng, n); s.stand = null;
}
/** Tufts with their feet in the border of the grass, and stones where the sand drifts against the rock at both ends. */
function edge(i: Island, s: Shape, rng: Rng, f: Furniture, spot: (u: number, v: number) => { x: number; z: number }, high: (x: number, z: number) => number, floor: Floor, casts: Casts): void {
  const wide = i.beach!.wide / 2, over = (p: { x: number; z: number }, v: number): number => high(p.x, p.z) - Math.max(0, v) / 12, cay = i.look === 'cay', T = data.turf, D = data.drift, taken = (u: number, v: number, room: number): boolean => f.things.some((q) => q.beach && q.what !== 'grove' && (Math.hypot(q.beach[0]! - u, q.beach[1]! - v) < room || (q.what === 'canoe' && v > q.beach[1]! && Math.abs(q.beach[0]! - u) < room)) /* from the water nothing grows out of a boat */);
  for (let k = 0, tries = 0; k < f.tufts && tries < f.tufts * 8; tries++) { const u = between(rng, -1, 1) * (wide + 9); let v = 11, p = spot(u, v), y = high(p.x, p.z); while (v < 48 && turfAt(p.x, p.z, u, cay ? y * 12 : v) < 0.35) { v += 0.35; p = spot(u, v); y = high(p.x, p.z); } if (v >= 48 || (!cay && over(p, v) > 1.4) || taken(u, v, 5.2)) continue; k++; for (let c = 0; c < 3; c++) { const q = c ? spot(u + between(rng, -1.1, 1.1), v + between(rng, 0, 0.9)) : p; const foot = high(q.x, q.z), tall = between(rng, T.tall[0]!, T.tall[1]!) * (c ? 0.75 : 1); if (Math.abs(foot - y) < 0.7) tuft(s, rng, q.x, floor(q.x, q.z), q.z, tall, 8, c === 0 && k % 3 === 0 ? 3 : 0); /* none on the cliff beside it */ } }
  const laid: { x: number; y: number; z: number; r: number; flat: number }[] = [], lay = (p: { x: number; z: number }, r: number, flat: number, sunk: number, dark: boolean): void => { const y = floor(p.x, p.z) - sunk; stone(s, rng, p.x, y, p.z, r, flat, dark, false, floor); laid.push({ ...p, y, r, flat }); };
  if (!cay) for (let k = 0, tries = 0; k < f.stones && tries < f.stones * 30; tries++) {
    const side = k % 2 ? -1 : 1, far = between(rng, wide - 4, wide + 13), v = between(rng, far > wide + 7 ? -1 : 4, 26), up = over(spot(side * far, v), v); if (up < D.stonesUp || up > 2.4) continue; const r = lerp(D.stones[0]!, D.stones[1]!, rng() ** 2.2); let u = far, p = spot(side * u, v), low = under(floor, p.x, p.z, r, ring).low;
    while (u > wide - 7 && (!lies(floor, p.x, p.z, r) || ring.low < low - 9)) { u -= 0.4; p = spot(side * u, v); } /* from the slope it has rolled down to where the sand holds it, one further than the other */ if (u < far) { u -= 3 * rng() ** 2; p = spot(side * u, v); } if (!lies(floor, p.x, p.z, r) || u <= wide - 7 || floor(p.x, p.z) < 0.25 || taken(side * u, v, 3) || laid.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.9 * (q.r + r))) continue; const dark = rng() < 0.4; low = floor(p.x, p.z); lay(p, r, between(rng, 0.55, 0.95), 0.12 * r, dark);
    if (r > D.alone) for (let c = 0; c < 2; c++) { const a = rng() * TAU, q = { x: p.x + Math.cos(a) * r * 1.35, z: p.z + Math.sin(a) * r * 1.35 }, l = r * between(rng, 0.25, 0.45); if (lies(floor, q.x, q.z, l) && Math.abs(floor(q.x, q.z) - low) < 0.5 * r) lay(q, l, 0.7, 0.05, dark); } /* a stone and its splinters are of one kind, and no chip lies alone */ k++;
  }
  laid.sort((p, q) => q.r - p.r); for (const q of laid) if (q.r > 0.9 && casts.count < CASTS - 1) dim(casts, q.x, q.y, q.z, q.r, q.flat);
}
/** Fallen rocks at the foot of the cliffs. They lie half in the rock with a flat side to the sea and no corner further out than `juts` from the line that stops her, so she never stands among them, and only where the rock leans back enough for them to be seen; the white line of the shore runs round them. None at `clear`. */
function foot(i: Island, s: Shape, rng: Rng, shore: readonly Shore[], line: readonly Shore[], many: number, floor: Floor, clear: Shore | null): void {
  const cliffs = shore.filter((p) => !p.sand && p.long && p !== clear), hit = { d: 0, x: 0, z: 0 }, { fallen, juts, sunk } = data.drift, laid: { x: number; z: number; r: number }[] = [];
  /** Moves a place that is further out than `d` from the rock back onto that line. */
  const back = (p: { x: number; z: number }, d: number): void => { for (let q = 0; q < 3; q++) { hit.d = 99; rockOf(i, i.x + p.x, i.z + p.z, hit); if (hit.d > 90 || hit.d <= d) return; p.x -= hit.x * (hit.d - d); p.z -= hit.z * (hit.d - d); } };
  /** Does a ring round a place touch the sand, where nothing stops her? */
  const onSand = (p: { x: number; z: number }, r: number): boolean => { for (let q = 0; q < 8; q++) { hit.d = 99; rockOf(i, i.x + p.x + Math.cos((q / 8) * TAU) * r, i.z + p.z + Math.sin((q / 8) * TAU) * r, hit); if (hit.d > 90) return true; } return false; };
  for (let k = 0, tries = 0; k < many && tries < many * 12 && cliffs.length; tries++) { const p = cliffs[Math.floor(((tries * 0.618 + 0.1 * rng()) % 1) * cliffs.length)]!, along = between(rng, -0.5, 0.5) * p.long, size = between(rng, fallen[0]!, fallen[1]!), flat = between(rng, 0.7, 1.05), side = rng() < 0.5 ? -1 : 1; let lies = 0; for (let c = 0; c < 2; c++) {
    const r = size * (c ? 0.5 : 1), l = along + c * r * 3.4 * side, q = { x: p.x + p.nx - p.nz * l, z: p.z + p.nz + p.nx * l }; back(q, -sunk * r); const y = -0.1 * r; if (floor(q.x, q.z) > y + 0.55 * flat * r || onSand(q, 2 * r) || laid.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + r)) break; /* the rock would swallow it */
    let near = 0; for (const [n, o] of line.entries()) if (Math.hypot(o.x - q.x, o.z - q.z) < Math.hypot(line[near]!.x - q.x, line[near]!.z - q.z)) near = n; stone(s, rng, q.x, y, q.z, r, flat, true, false, floor, near + 0.001, (o) => back(o, juts)); laid.push({ ...q, r }); lies++;
  } if (lies) k++; }
}
/** Small stones on both sides of the path to a hut. */
function kerb(s: Shape, rng: Rng, way: Way, spot: (u: number, v: number) => { x: number; z: number }, floor: Floor): void { const n = data.turf.kerb; for (let k = 0; k < n; k++) { const o = onPath(way, 0.42 + (0.55 * (k + 0.5)) / n), p = spot(o.u + (k % 2 ? 1 : -1) * between(rng, 0.95, 1.2), o.v); stone(s, rng, p.x, floor(p.x, p.z), p.z, between(rng, 0.17, 0.3), 0.8, false, false, floor); } }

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
