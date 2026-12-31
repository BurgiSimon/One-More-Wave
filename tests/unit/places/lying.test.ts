// What lies on the land lies on it: on the ground as it is drawn, no underside to be seen, and no stone in the water where she can ride (last round: S3, B2, S8).
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { makeRng } from '../../../src/core/rng.ts';
import { carved } from '../../../src/places/carve.ts';
import { floorOf, lying, under } from '../../../src/places/floor.ts';
import { land } from '../../../src/places/land.ts';
import { Casts } from '../../../src/places/shade.ts';
import { KIND, Shape, type Stand } from '../../../src/places/shape.ts';
import { furnish } from '../../../src/places/sites.ts';
import { SEA } from '../../../src/world/layout.ts';
import { rockOf } from '../../../src/world/terrain.ts';

type P = readonly [x: number, y: number, z: number];
/** Every island with its furniture for three seeds: the corners of each stone, the rim it stands on (edges that only one face has), and all that was put down with a `stand`. */
const sites = SEA.islands.flatMap((i) => [708, 101, 2303].map((seed) => {
  const s = new Shape(), g = i.look === 'eye' || i.look === 'sisters' ? carved(i, s) : land(i, s), floor = floorOf(s, s.index.length, data.land.deep), stands: { at: Stand; from: number; to: number }[] = []; let now: Stand | null = null;
  Object.defineProperty(s, 'stand', { get: () => now, set: (v: Stand | null) => { if (now) stands.at(-1)!.to = s.count; now = v; if (v) stands.push({ at: v, from: s.count, to: 0 }); } });
  furnish(i, s, makeRng(seed + i.id), SEA.rocks, new Casts(), g.shore, g.edge); const at = (v: number): P => [s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!], stones = new Map<number, { all: Map<string, P>; edges: Map<string, { n: number; a: P; b: P }>; place: number }>();
  for (let k = 0; k < s.extra.length; k += 3) { const f = [0, 1, 2].map((q) => s.extra[k + q]!), v = f[0]!; if (s.paint[v * 4 + 3] !== KIND.stone || stands.some((o) => v >= o.from && v < o.to) /* those of a cairn lie on one another */) continue; const id = s.more[v * 4]!; let o = stones.get(id); if (!o) stones.set(id, (o = { all: new Map(), edges: new Map(), place: s.more[v * 4 + 3]! })); for (let e = 0; e < 3; e++) { const a = at(f[e]!), b = at(f[(e + 1) % 3]!), key = [a.join(), b.join()].sort().join('|'), h = o.edges.get(key); o.all.set(a.join(), a); if (h) h.n++; else o.edges.set(key, { n: 1, a, b }); } }
  return { name: `${i.name}, seed ${seed}`, i, s, floor, stands, stones: [...stones.values()].map((o) => ({ all: [...o.all.values()], rim: [...o.edges.values()].filter((e) => e.n === 1).flatMap((e) => [e.a, e.b]), place: o.place })) };
}));

describe('a stone', () => {
  test('stands with its whole rim in the ground, on every island', () => { let n = 0; for (const { name, floor, stones } of sites) for (const { rim } of stones) { n++; expect(rim.length, name).toBeGreaterThan(8); for (const [x, y, z] of rim) expect(y - floor(x, z), `${name}: ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.01); } expect(n).toBeGreaterThan(200); });
  test('lies on no slope down which it would roll', () => { const o = { low: 0, high: 0 }; for (const { name, floor, stones } of sites) for (const { all, place } of stones) { if (place) continue; const x = all.reduce((a, p) => a + p[0], 0) / all.length, z = all.reduce((a, p) => a + p[2], 0) / all.length, r = Math.max(...all.map((p) => Math.hypot(p[0] - x, p[2] - z))); under(floor, x, z, r * 0.8, o); expect(o.high - o.low, `${name}: ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(1.3 * r); } });
  test('at the foot of a cliff is in nobody\'s way, and the shore knows where it stands', () => { const hit = { d: 0, x: 0, z: 0 }; let n = 0; for (const { name, i, stones } of sites) for (const { all, place } of stones) { if (!place) { expect(Math.max(...all.map((p) => p[1])), name).toBeGreaterThan(0.3); continue; } n++; for (const [x, y, z] of all) if (y > -1) { hit.d = 99; rockOf(i, i.x + x, i.z + z, hit); expect(hit.d, `${name}: ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(data.drift.juts + 0.06); } } expect(n).toBeGreaterThan(30); });
});
describe('what is put down on the land', () => {
  type Things = Record<string, { huts: unknown[]; things: { what: string }[] }>; const own = sites.map((q) => ({ ...q, things: (data.sites as unknown as Things)[q.i.look]!.things.filter((t) => t.what !== 'grove' && t.what !== 'stone') }));
  test('is really there', () => { for (const { name, i, stands, things } of own) expect(stands.length, name).toBe((data.sites as unknown as Things)[i.look]!.huts.length + things.length + (i.look === 'lamp' ? 2 : 0)); });
  test('a boat and a trunk lie along the ground, not on the end of it', () => {
    let n = 0; for (const { name, s, floor, stands, things } of own) for (const [k, t] of things.entries()) {
      if (!['canoe', 'skiff', 'trunk'].includes(t.what)) continue; n++; const { at, from, to } = stands[stands.length - things.length + k]!, c = Math.cos(at.yaw), w = Math.sin(at.yaw), all = Array.from({ length: to - from }, (_, q) => { const v = (from + q) * 3, x = s.pos[v]!, z = s.pos[v + 2]!; return { l: (x - at.x) * c + (z - at.z) * w, over: s.pos[v + 1]! - floor(x, z) }; }), a = Math.min(...all.map((p) => p.l)), b = Math.max(...all.map((p) => p.l));
      for (let h = 0; h < 3; h++) expect(Math.min(...all.filter((p) => Math.min(2, Math.floor((3 * (p.l - a)) / (b - a))) === h).map((p) => p.over)), `${name}: ${t.what}, third ${h}`).toBeLessThan(0.12);
    } expect(n).toBeGreaterThan(9);
  });
});

describe('the ground as it is drawn', () => {
  const s = new Shape(); for (const [x, y, z] of [[0, 1, 0], [10, 3, 0], [0, 1, 10], [0, 8, 0], [10, 8, 0], [0, 8, 10]] as const) s.corner(x, y, z, 0, 1, 0, [0, 0, 0, 0]); s.face(0, 1, 2); s.face(3, 4, 5); const floor = floorOf(s, 6, -24), low = (x: number, z: number): number => floor(x, z, 5);
  test('is found between the corners, under what hangs over it too', () => { expect(floor(5, 2)).toBeCloseTo(8, 6); expect(low(5, 2)).toBeCloseTo(2, 6); expect(floor(9, 9)).toBe(-24); expect(floor(-30, 4)).toBe(-24); });
  test('gives something long its slope', () => { const q = lying(low, 4, 3, 0, 2, 1); expect(q.y).toBeCloseTo(1.8, 6); expect(q.rise).toBeCloseTo(0.2, 6); expect(q.roll).toBeCloseTo(0, 6); });
});
