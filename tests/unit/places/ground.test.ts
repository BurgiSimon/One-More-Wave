// The islands as meshes: they stand on the ground that bends the waves, one can ride through the Eye, and they cost what they may.
import { describe, expect, test } from 'vitest';
import type { BufferGeometry, Mesh } from 'three';
import data from '../../../data/places.json' with { type: 'json' };
import { shortest, SIZE } from '../../../src/sea/field.ts';
import { SEA } from '../../../src/world/layout.ts';
import { beachAt } from '../../../src/places/land.ts';
import { away, heightOf } from '../../../src/world/terrain.ts';
import { islandOf, stage } from './stage.ts';

const s = stage(), GROUND = 0, CALLS = 14, TRIANGLES = 26_000; s.stand(SEA.start.x, SEA.start.z); s.run(0.05);
const mesh = (k: number): Mesh<BufferGeometry> => s.places.group.children[k] as Mesh<BufferGeometry>;
/** The faces of island `k` as somebody sees them who is `far` metres off its shore: first and last index number. */
function faces(k: number, far = 60): readonly [number, number] { const i = SEA.islands[k]!; s.stand(i.x, i.z + i.rz + far); s.run(1 / 60); const { start, count } = mesh(k).geometry.drawRange; return [start, start + count]; }
/** Corners of the bare ground of island `k`: place from its middle, share of sand. */
function corners(k: number): { x: number; y: number; z: number; sand: number }[] { const g = mesh(k).geometry, p = g.getAttribute('position'), kind = g.getAttribute('aPaint'), more = g.getAttribute('aMore'), out = []; for (let i = 0; i < p.count; i++) if (kind.getW(i) === GROUND) out.push({ x: p.getX(i), y: p.getY(i), z: p.getZ(i), sand: more.getY(i) }); return out; }

describe.each(SEA.islands.map((i, k) => [i.name, i, k] as const))('%s', (_, i, k) => {
  const all = corners(k);
  test('is whole: no corner is lost', () => { expect(all.length).toBeGreaterThan(300); expect(all.every((c) => Number.isFinite(c.x + c.y + c.z))).toBe(true); const g = mesh(k).geometry, n = g.getAttribute('normal'), kind = g.getAttribute('aPaint'); let bad = 0; for (let v = 0; v < n.count; v++) { const l = Math.hypot(n.getX(v), n.getY(v), n.getZ(v)); if (kind.getW(v) === GROUND ? Math.abs(l - 1) > 0.02 : !(l > 0.05)) bad++; } expect(bad).toBeLessThan(5); });
  test('meets the water where she would hit the rock', () => { const edge = all.filter((c) => Math.abs(c.y) < 0.5 && c.sand < 0.3); if (i.look === 'cay') { expect(edge.length).toBe(0); return; } expect(edge.length).toBeGreaterThan(8); /* the cay is all sand */ const off = edge.map((c) => Math.abs(away(i, i.x + c.x, i.z + c.z))).sort((a, b) => a - b); expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(2); });
  if (i.beach) test('has its sand at the height she walks on', () => { const sand = all.filter((c) => c.y > -1 && beachAt(i, c.x, c.z).w > 0.99); expect(sand.length).toBeGreaterThan(20); for (const c of sand) expect(Math.abs(c.y - heightOf(i, i.x + c.x, i.z + c.z))).toBeLessThan(0.25); });
  test('is as high as the sea design says', () => { const top = Math.max(...all.map((c) => c.y)); expect(top).toBeGreaterThan(i.height * 0.85); expect(top).toBeLessThan(i.height * 1.3 + 3); });
});

test('the Eye is open: nothing solid stands in the way of a rider', () => {
  const k = SEA.islands.indexOf(islandOf('eye')), g = mesh(k).geometry, p = g.getAttribute('position'), ix = g.index!, turn = SEA.islands[k]!.turn;
  /** Does any face cover (x, y), looking along z? */
  const [from, to] = faces(k), covered = (x: number, y: number): boolean => { for (let f = from; f < to; f += 3) { const [a, b, c] = [ix.getX(f), ix.getX(f + 1), ix.getX(f + 2)] as const, e = (q: number, r: number): number => (p.getX(r) - p.getX(q)) * (y - p.getY(q)) - (p.getY(r) - p.getY(q)) * (x - p.getX(q)), u = e(a, b), v = e(b, c), w = e(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return true; } return false; };
  let wide = 0, high = 0; for (let x = -12; x < 12; x += 0.25) if (!covered(x, 1)) wide += 0.25; for (let y = 0; y < 16; y += 0.25) if (!covered(-0.4 * turn, y)) high += 0.25; expect(wide).toBeGreaterThan(12.5); expect(wide).toBeLessThan(16); expect(high).toBeGreaterThan(10); expect(high).toBeLessThan(14); console.log('the Eye is open', wide, 'm wide 1 m over the water and', high, 'm high');
});

describe('known by outline', () => {
  const N = 40;
  /** What is dark of island `k` when it is N picture points wide, seen along +z or, with `side`, along +x. */
  const outline = (k: number, side: boolean): Set<number> => {
    const g = mesh(k).geometry, p = g.getAttribute('position'), ix = g.index!, a = (v: number): number => (side ? p.getZ(v) : p.getX(v)), dark = new Set<number>(); let lo = 1e9, hi = -1e9; for (let v = 0; v < p.count; v++) if (p.getY(v) > 0) { lo = Math.min(lo, a(v)); hi = Math.max(hi, a(v)); } const px = (hi - lo) / N;
    const [from, to] = faces(k); for (let f = from; f < to; f += 3) { const q = [0, 1, 2].map((c) => { const v = ix.getX(f + c); return [(a(v) - lo) / px, p.getY(v) / px] as const; }) as [readonly [number, number], readonly [number, number], readonly [number, number]], x0 = Math.floor(Math.min(...q.map((c) => c[0]))), x1 = Math.ceil(Math.max(...q.map((c) => c[0]))), y0 = Math.max(0, Math.floor(Math.min(...q.map((c) => c[1])))), y1 = Math.ceil(Math.max(...q.map((c) => c[1])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const e = (i: number, j: number): number => (q[j]![0] - q[i]![0]) * (y + 0.5 - q[i]![1]) - (q[j]![1] - q[i]![1]) * (x + 0.5 - q[i]![0]), u = e(0, 1), v = e(1, 2), w = e(2, 0); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) dark.add(y * 1000 + x); } } return dark;
  };
  // Shared area says little here: a tower is a few points wide and yet nobody overlooks it. So the skylines are compared, and the area is only printed.
  const SEEN = 3, skyline = (dark: Set<number>): number[] => Array.from({ length: N }, (_, x) => { let y = 0; while (y < N * 3 && [...Array(3).keys()].every((d) => !dark.has((N * 3 - y - d) * 1000 + x))) y++; return Math.max(0, N * 3 - y); });
  test.each([false, true])('no two islands have the same skyline at 40 px (from the side: %s)', (side) => {
    const all = SEA.islands.map((_, k) => outline(k, side)), tops = all.map(skyline); let least = 1e9, alike = 0, who = ''; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { let both = 0, differs = 0; for (const q of all[i]!) if (all[j]!.has(q)) both++; alike = Math.max(alike, both / (all[i]!.size + all[j]!.size - both)); for (let x = 1; x < N; x++) differs = Math.max(differs, Math.min(Math.abs(tops[i]![x]! - tops[j]![x]!), Math.abs(tops[i]![x - 1]! - tops[j]![x - 1]!))); if (differs < least) { least = differs; who = `${SEA.islands[i]!.name} and ${SEA.islands[j]!.name}`; } }
    console.log('nearest skylines:', who, 'differ by', least, 'px in two neighbouring columns; most shared area', alike.toFixed(2)); expect(least).toBeGreaterThanOrEqual(SEEN);
  });
});

test('everywhere on the sea the picture costs at most 14 draw calls and 26,000 triangles', () => {
  let calls = 0, triangles = 0, where = ''; const spots = [...SEA.reefs, ...SEA.beaches, SEA.start, ...SEA.islands.map((i) => ({ x: i.x, z: i.z + i.rz + 60 }))];
  for (const r of spots) for (let k = 0; k < 16; k++) { s.stand(r.x, r.z, 21, (k / 16) * Math.PI * 2); s.run(1 / 60); const c = s.cost(60); if (c.triangles > triangles) { triangles = c.triangles; where = `${r.x.toFixed(0)}, ${r.z.toFixed(0)} looking ${(k * 22.5).toFixed(0)}`; } calls = Math.max(calls, c.calls); } console.log('most', calls, 'calls,', triangles, 'triangles at', where); expect(calls).toBeLessThanOrEqual(CALLS); expect(triangles).toBeLessThanOrEqual(TRIANGLES);
});

test('the sea repeats: an island is drawn at its nearest copy and is gone before it changes sides', () => {
  const far = data.sight.fade[1]!, last = new Map<number, number>(); expect(far).toBeLessThan(SIZE / 2 - 5); let seen = 0;
  for (let x = 0; x < SIZE * 1.2; x += 13) { s.stand(x, 640, 12); s.run(1 / 60); const m = s.game.moment, e = m.lens.eye; SEA.islands.forEach((i, k) => { const q = mesh(k), rel = q.position.x + m.ox - e.x; if (!q.visible) { last.delete(k); return; } seen++; expect(rel).toBeCloseTo(shortest(i.x - e.x), 3); const was = last.get(k); if (was !== undefined) expect(Math.abs(rel - was)).toBeLessThan(40); last.set(k, rel); }); } expect(seen).toBeGreaterThan(200);
});
