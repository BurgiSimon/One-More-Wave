// White water: the weather side foams, the lee is quiet, and a rip shows as a lane that runs out to sea.
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { JETTY, postsAt } from '../../../src/places/made.ts';
import { Lane, Piles, works } from '../../../src/places/shore.ts';
import { pier } from '../../../src/places/sites.ts';
import { SEA } from '../../../src/world/layout.ts';
import { islandOf, type Mark, stage } from './stage.ts';

const head = islandOf('head'), SECONDS = 15; // one line of swell passes everywhere
/** The rip on her flank foams at its edges, whatever the swell does. */ const inRip = (x: number, z: number): boolean => SEA.rips.some(({ path, wide }) => path.slice(1).some(([bx, bz], k) => { const [ax, az] = path[k]!, ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); return Math.hypot(x - ax - t * ux, z - az - t * uz) < wide / 2 + 5; }));
const foamed = (z: number): { white: number; most: number; splashes: number } => { const s = stage(); s.stand(head.x, z); let white = 0, most = 0; s.run(SECONDS, () => { const now = s.marks.filter((q) => Math.hypot(q.x - head.x, q.z - head.z) < 190 && !inRip(q.x, q.z)); most = Math.max(most, s.marks.length); for (const q of now) white += q.along * q.wide * q.foam; s.marks = []; }, 30); return { white, most, splashes: s.splashes.length }; };

describe('the shore', () => {
  const s = stage(), weather = foamed(head.z + head.rz + 25), lee = foamed(head.z - head.rz - 25);
  test('foams far more where the swell arrives than in the lee', () => { console.log(weather, lee); expect(weather.white).toBeGreaterThan(lee.white * 4); });
  test('sends spray up the cliffs now and then', () => { expect(weather.splashes).toBeGreaterThan(1); expect(weather.splashes).toBeLessThan(40); expect(lee.splashes).toBeLessThan(weather.splashes / 2); });
  test('keeps within its share of the foam map', () => { expect(weather.most).toBeLessThanOrEqual(data.shore.marks + 2 * data.rips.flecks); });
  test('works between nothing and everything', () => { s.stand(head.x, head.z + 300); s.run(0.1); const { sea } = s.game.world; for (const i of SEA.islands) for (const nz of [-1, 0, 1]) { const w = works(sea, i.x, i.z + nz * (i.rz + 5), nz); expect(w).toBeGreaterThanOrEqual(0); expect(w).toBeLessThanOrEqual(1); } });
});

test('the sea foams a little round the posts of the jetty when she is near, and only there (S9)', () => {
  const s = stage(), i = islandOf('cay'), p = SEA.rocks.map((r) => pier(i, r)).find((q) => !!q)!, x = i.x + p.x, z = i.z + p.z, end = z + p.way * p.long, piles = new Piles(x, z, p.long, p.way), m = s.game.moment, posts = postsAt(p.long).flatMap((d) => [-JETTY, JETTY].map((k) => [x + k, z + p.way * d] as const));
  const marked = (): Mark[] => { s.marks = []; m.dt = 1 / 60; for (let k = 0; k < 120; k++) piles.update(m); return s.marks; }; s.stand(x + 14, end); s.run(0.1); const near = marked();
  expect(near.length).toBeGreaterThan(20); expect(near.length / 120).toBeLessThan(2); for (const q of near) { expect(q.foam).toBeGreaterThan(0); expect(Math.min(...posts.map(([a, b]) => Math.hypot(a - q.x, b - q.z)))).toBeLessThan(2.5); } s.stand(x + 400, end); s.run(0.1); expect(marked().length).toBe(0);
});

describe.each(SEA.rips.map((r, k) => [k, r] as const))('rip %i', (k, r) => {
  test('draws a lane: foam lies inside it, along it, and moves out', () => {
    const s = stage(), [mx, mz] = r.path[1]!; s.stand(mx, mz); s.run(6, () => { s.marks = []; }, 30); const lane = new Lane(r, k, 3), o = { x: 0, z: 0, a: 0 }; s.marks = []; const m = s.game.moment; for (let q = 0; q < 200; q++) { m.dt = 1 / 30; lane.update(m); }
    expect(s.marks.length).toBeGreaterThan(200); expect(s.marks.length / 200).toBeLessThan(12); for (const q of s.marks) { let near = 1e9; for (let d = 0; d < 700; d += 4) { lane.place(d, 0, o); near = Math.min(near, Math.hypot(q.x - o.x, q.z - o.z)); } expect(near).toBeLessThan(r.wide / 2 + 8); }
    const out = r.path.at(-1)![1] - r.path[0]![1]; expect(out).toBeGreaterThan(0); lane.place(0, 0, o); expect(Math.hypot(o.x - r.path[0]![0], o.z - r.path[0]![1])).toBeLessThan(0.01);
  });
  test('shows as a dark road between two broken lines: nothing pale inside, the foam on its edges, and gaps in both', () => { // the first one had milk in its middle and no edge: nobody saw it (QA-05)
    const s = stage(), [ax, az] = r.path[0]!, [bx, bz] = r.path[1]!, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; s.stand((ax + bx) / 2, (az + bz) / 2); s.run(6, () => {}, 30); const lane = new Lane(r, k, 3), m = s.game.moment; s.marks = []; m.dt = 1 / 30; for (let q = 0; q < 150; q++) lane.update(m);
    const here = s.marks.map((q) => ({ along: (q.x - ax) * ux + (q.z - az) * uz, off: ((q.z - az) * ux - (q.x - ax) * uz) / (r.wide / 2), much: q.along * q.wide * q.foam, milk: q.milk })).filter((q) => q.along > 45 && q.along < l - 20), sum = (from: number, to: number): number => here.reduce((v, q) => v + (Math.abs(q.off) >= from && Math.abs(q.off) < to ? q.much : 0), 0);
    expect(here.length).toBeGreaterThan(100); for (const q of here) expect(q.milk).toBe(0); expect(sum(0.75, 1.3)).toBeGreaterThan(5 * sum(0, 0.75)); let bare = 0; for (const side of [-1, 1]) for (let d = 48; d < l - 24; d += 4) if (!here.some((q) => Math.sign(q.off) === side && Math.abs(q.off) > 0.75 && q.much > 0.05 && Math.abs(q.along - d) < 2)) bare++; expect(bare).toBeGreaterThan(2);
  });
  test('is left alone when she is far away', () => { const s = stage(), [mx, mz] = r.path[1]!, lane = new Lane(r, k, 3); s.stand(mx + 900, mz + 900); s.run(0.1); s.marks = []; lane.update(s.game.moment); expect(s.marks.length).toBe(0); });
});
