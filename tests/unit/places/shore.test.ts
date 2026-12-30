// White water: the weather side foams, the lee is quiet, and a rip shows as a lane that runs out to sea.
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { Lane, works } from '../../../src/places/shore.ts';
import { SEA } from '../../../src/world/layout.ts';
import { islandOf, stage } from './stage.ts';

const head = islandOf('head'), SECONDS = 15; // one line of swell passes everywhere
const foamed = (z: number): { white: number; most: number; splashes: number } => { const s = stage(); s.stand(head.x, z); let white = 0, most = 0; s.run(SECONDS, () => { const now = s.marks.filter((q) => Math.hypot(q.x - head.x, q.z - head.z) < 190); most = Math.max(most, s.marks.length); for (const q of now) white += q.along * q.wide * q.foam; s.marks = []; }, 30); return { white, most, splashes: s.splashes.length }; };

describe('the shore', () => {
  const s = stage(), weather = foamed(head.z + head.rz + 25), lee = foamed(head.z - head.rz - 25);
  test('foams far more where the swell arrives than in the lee', () => { console.log(weather, lee); expect(weather.white).toBeGreaterThan(lee.white * 4); });
  test('sends spray up the cliffs now and then', () => { expect(weather.splashes).toBeGreaterThan(1); expect(weather.splashes).toBeLessThan(40); expect(lee.splashes).toBeLessThan(weather.splashes / 2); });
  test('keeps within its share of the foam map', () => { expect(weather.most).toBeLessThanOrEqual(data.shore.marks + 2 * data.rips.flecks); });
  test('works between nothing and everything', () => { s.stand(head.x, head.z + 300); s.run(0.1); const { sea } = s.game.world; for (const i of SEA.islands) for (const nz of [-1, 0, 1]) { const w = works(sea, i.x, i.z + nz * (i.rz + 5), nz); expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(1); } });
});

describe.each(SEA.rips.map((r, k) => [k, r] as const))('rip %i', (k, r) => {
  test('draws a lane: foam lies inside it, along it, and moves out', () => {
    const s = stage(), [mx, mz] = r.path[1]!; s.stand(mx, mz); s.run(6, () => { s.marks = []; }, 30); const lane = new Lane(r, k, 3), o = { x: 0, z: 0, a: 0 }; s.marks = []; const m = s.game.moment; for (let q = 0; q < 200; q++) { m.dt = 1 / 30; lane.update(m); }
    expect(s.marks.length).toBeGreaterThan(200); expect(s.marks.length / 200).toBeLessThan(12); for (const q of s.marks) { let near = 1e9; for (let d = 0; d < 700; d += 4) { lane.place(d, 0, o); near = Math.min(near, Math.hypot(q.x - o.x, q.z - o.z)); } expect(near).toBeLessThan(r.wide / 2 + 8); }
    const out = r.path.at(-1)![1] - r.path[0]![1]; expect(out).toBeGreaterThan(0); lane.place(0, 0, o); expect(Math.hypot(o.x - r.path[0]![0], o.z - r.path[0]![1])).toBeLessThan(0.01);
  });
  test('is left alone when she is far away', () => { const s = stage(), [mx, mz] = r.path[1]!, lane = new Lane(r, k, 3); s.stand(mx + 900, mz + 900); s.run(0.1); s.marks = []; lane.update(s.game.moment); expect(s.marks.length).toBe(0); });
});
