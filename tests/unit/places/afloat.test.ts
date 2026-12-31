// Bells and boats: they ride the real swell, the bell speaks now and then, and no boat lies where somebody rides.
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { along, courses, free, pier } from '../../../src/places/sites.ts';
import { heightOf } from '../../../src/world/terrain.ts';
import { SEA } from '../../../src/world/layout.ts';
import { SEED, stage } from './stage.ts';

describe('the bell', () => {
  const s = stage(), b = SEA.buoys[0]!, lean: number[] = [], up: number[] = [], [least, most] = data.buoys.between as [number, number]; s.stand(b.x + 20, b.z); const hers = () => s.bells.filter((q) => Math.hypot(q.x - b.x, q.z - b.z) < 30); s.run(120, () => { const a = s.places.bells[0]!.at; lean.push(Math.hypot(a.leanX, a.leanZ)); up.push(a.y); }, 30);
  test('speaks again and again, never sooner than four seconds', () => { const all = hers(); expect(all.length).toBeGreaterThan(8); all.forEach((q, k) => { if (k) expect(q.t - all[k - 1]!.t).toBeGreaterThanOrEqual(least - 0.05); }); const mean = (all.at(-1)!.t - all[0]!.t) / (all.length - 1); expect(mean).toBeLessThan(most * 1.6); });
  test('has its own note and stands where the design says', () => { for (const q of hers()) { expect(q.note).toBe(b.note); expect(Math.hypot(q.x - b.x, q.z - b.z)).toBeLessThan(1); expect(q.strength).toBeGreaterThan(0); expect(q.strength).toBeLessThanOrEqual(1); } });
  test('leans 15 degrees and sways, but never falls over', () => { const deg = lean.map((q) => (q * 180) / Math.PI), mean = deg.reduce((p, q) => p + q, 0) / deg.length; expect(mean).toBeGreaterThan(10); expect(mean).toBeLessThan(22); expect(Math.max(...deg)).toBeLessThan(49); expect(Math.max(...deg) - Math.min(...deg)).toBeGreaterThan(6); });
  test('goes up and down with the swell', () => { expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(0.8); });
  test('is not heard far away', () => { const n = hers().length; s.stand(b.x + 900, b.z); s.run(12, undefined, 20); expect(hers().length).toBe(n); });
});

test('who touches a buoy pushes it aside and hears it at once, and a boat rocks', () => {
  const s = stage(), b = SEA.buoys[0]!, w = s.game.world; s.stand(b.x + 20, b.z); s.run(1); const n = s.bells.length, f = w.floats[0]!, at = s.places.bells[0]!.at, x = at.leanX; f.hit = 1; f.hx = 1; f.hz = 0; s.run(0.35); expect(s.bells.length).toBe(n + 1); expect(s.bells.at(-1)!.strength).toBe(1); expect(at.leanX - x).toBeGreaterThan(0.1); expect(f.hit).toBe(0);
  expect(w.floats.length).toBe(SEA.buoys.length + s.places.boats.length); const boat = s.places.boats[0]!, g = w.floats[SEA.buoys.length]!; expect(Math.hypot(boat.at.x - g.x, boat.at.z - g.z)).toBeLessThan(0.01);
});

test('a long pause and the slowest picture do no harm', () => { const s = stage(), b = SEA.buoys[0]!; s.stand(b.x + 12, b.z); s.run(20, () => { const a = s.places.bells[0]!.at; expect(Number.isFinite(a.y + a.leanX + a.leanZ)).toBe(true); expect(Math.abs(a.y)).toBeLessThan(6); }, 10); });

describe('boats', () => {
  const all = courses(SEA, SEED), o = { x: 0, z: 0, yaw: 0 }; test('are there: one off each beach, two at a jetty instead, and some under sail', () => { const piers = SEA.rocks.filter((r) => r.ax || r.az).length; expect(all.filter((c) => !c.pace && !c.tied).length).toBe(SEA.beaches.length - piers); expect(all.filter((c) => c.tied).length).toBe(2 * piers); expect(all.filter((c) => c.pace).length).toBeGreaterThanOrEqual(1); });
  test('never come near a wave that is ridden, a rock, a rip or a bell', () => { for (const seed of [1, 7, 23]) for (const c of courses(SEA, seed)) if (!c.tied) for (let t = 0; t < 900; t += 4) { along(c, t, o); expect(free(SEA, o.x, o.z)).toBeGreaterThan(12); } });
  test('at the jetty they float, each on its own side of it', () => { const isle = SEA.islands.find((i) => i.name === 'Palm Cay')!, r = SEA.rocks[0]!; for (const c of all.filter((q) => q.tied)) { along(c, 0, o); expect(heightOf(isle, o.x, o.z)).toBeLessThan(-1.5); expect(Math.abs(o.x - r.x)).toBeGreaterThan(1.1 + 1.2); expect(Math.abs(o.x - r.x)).toBeLessThan(4); } const p = pier(isle, r)!; expect(heightOf(isle, isle.x + p.x, isle.z + p.z)).toBeGreaterThan(0); expect(p.long).toBe(44); });
  test('draw slowly past, their bows ahead', () => { for (const c of all.filter((q) => q.pace)) for (let t = 0; t < 600; t += 50) { along(c, t, o); const { x, z, yaw } = o; along(c, t + 1, o); const v = Math.hypot(o.x - x, o.z - z); expect(v).toBeGreaterThan(0.6); expect(v).toBeLessThan(3); expect(Math.cos(Math.atan2(o.z - z, o.x - x) - yaw)).toBeGreaterThan(0.99); } });
  test('the same seed gives the same sea', () => { expect(courses(SEA, SEED)).toEqual(all); });
});
