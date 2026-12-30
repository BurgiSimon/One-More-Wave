// Lamps, windows, smoke and fire keep the hours of the clock: design/gdd/clock-and-light.md, rule 9.
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { GLOW } from '../../../src/places/glow.ts';
import { SEA } from '../../../src/world/layout.ts';
import { islandOf, stage, type Shine } from './stage.ts';

const s = stage(), beach = SEA.beaches[0]!, off = (b: typeof beach, d: number): [number, number] => [b.x + Math.cos(b.yaw) * d, b.z + Math.sin(b.yaw) * d], of = (k: number): Shine[] => s.shines().filter((q) => q.kind === k), near = (q: Shine, b: { x: number; z: number }, d = 40): boolean => Math.hypot(q.x - b.x, q.z - b.z) < d, lamp = islandOf('lamp');
/** The first hour after noon at which the sun is as low as `up` degrees. */
const hourAt = (up: number): number => { for (let h = 12; h < 23; h += 0.02) { s.game.light.at(h); if (s.game.light.sunUp <= up) return h; } throw new Error(`the sun never sinks to ${up}`); };

describe('fires', () => {
  test('stand as columns of smoke by day and burn without sparks', () => { s.stand(...off(beach, 90), 12); s.run(0.1); const smoke = of(GLOW.smoke).find((q) => near(q, beach))!; expect(smoke.strength).toBeGreaterThan(0.8); expect(smoke.size).toBeGreaterThan(60); expect(of(GLOW.spark).length).toBe(0); expect(of(GLOW.flame).some((q) => near(q, beach))).toBe(true); });
  test('glow with sparks when it is dark, the smoke almost gone', () => { s.stand(...off(beach, 90), 22); s.run(0.1); expect(of(GLOW.spark).filter((q) => near(q, beach)).length).toBe(data.fire.sparks); expect(of(GLOW.smoke).find((q) => near(q, beach))!.strength).toBeLessThan(0.2); expect(of(GLOW.path).some((q) => near(q, beach))).toBe(true); });
  test('burn on dry sand', () => { s.stand(...off(beach, 90), 22); s.run(0.1); for (const q of of(GLOW.flame)) { expect(q.y).toBeGreaterThan(0.35); expect(q.y).toBeLessThan(2); } });
  test('leave the beach she sits on to the beach itself', () => { const [x, z] = off(beach, -6); s.stand(...off(beach, 30), 21); s.game.moment.seat = { x, y: 0.5, z, yaw: beach.yaw, board: null }; s.run(0.1); expect(of(GLOW.flame).some((q) => near(q, beach))).toBe(false); expect(of(GLOW.smoke).some((q) => near(q, beach))).toBe(false); s.game.moment.seat = null; s.run(0.1); expect(of(GLOW.flame).some((q) => near(q, beach))).toBe(true); });
});

test('windows light up one after another while the sun sinks from 1 to 6 degrees below the sea', () => {
  const suns = (s.places as unknown as { standing: { lights: { huts: { sun: number }[] } }[] }).standing.flatMap((q) => q.lights.huts.map((h) => h.sun)); expect(suns.length).toBeGreaterThanOrEqual(6); for (const u of suns) { expect(u).toBeLessThanOrEqual(-1); expect(u).toBeGreaterThanOrEqual(-6); }
  for (const b of SEA.beaches) { const seen: number[] = []; for (const up of [0, -2, -3.5, -5, -7]) { s.stand(...off(b, 80), hourAt(up)); s.run(0.05); seen.push(of(GLOW.halo).filter((q) => q.size === 5 && near(q, b, 90)).length); } expect(seen[0]).toBe(0); expect(seen.at(-1)).toBeGreaterThanOrEqual(2); expect([...seen].sort((p, q) => p - q)).toEqual(seen); }
});

describe('the lighthouse', () => {
  const stand = (hour: number): void => s.stand(lamp.x, lamp.z + 200, hour), beams = (): Shine[] => of(GLOW.beam);
  test('is dark while there are no stars', () => { for (const h of [9, 12, 16]) { stand(h); s.run(2.5); expect(s.game.light.stars).toBeLessThanOrEqual(data.light.stars); expect(beams().length).toBe(0); } });
  test('comes up in two seconds', () => { stand(12); s.run(2.5); stand(22); expect(s.game.light.stars).toBeLessThanOrEqual(1); s.run(1); expect(s.game.light.stars).toBeGreaterThan(data.light.stars); const half = beams()[0]!.strength; s.run(3); const full = Math.max(...beams().map((q) => q.strength)); expect(half).toBeLessThan(full * 0.75); });
  test('turns once in nine seconds', () => { stand(22); s.run(3); const angle = (): number => { const q = beams()[0]!; return Math.atan2(q.toZ - q.z, q.toX - q.x); }, first = angle(); s.run(9); expect(Math.abs(Math.atan2(Math.sin(angle() - first), Math.cos(angle() - first)))).toBeLessThan(0.05); s.run(4.5); expect(Math.cos(angle() - first)).toBeLessThan(-0.98); });
  test('never blinds: the beam is thin when it points at the eye', () => { let toward = 1, aside = 0; stand(22); s.run(3); s.run(9, () => { const e = s.game.moment.lens.eye, q = beams()[0]!, to = Math.cos(Math.atan2(q.toZ - q.z, q.toX - q.x) - Math.atan2(e.z - q.z, e.x - q.x)); if (to > 0.995) toward = Math.min(toward, q.strength); if (Math.abs(to) < 0.3) aside = Math.max(aside, q.strength); }); expect(toward).toBeLessThan(aside * 0.35); });
});

test('while the menu stops the sea the lights still follow the hour, and nothing else happens', () => {
  const [x, z] = off(beach, 80); s.stand(x, z, 12); s.run(0.5); const lit = (): number => of(GLOW.halo).filter((q) => q.size === 5 && near(q, beach, 90)).length; expect(lit()).toBe(0); s.game.flow.over = 'menu'; s.marks = []; const t = s.game.t, bell = s.places.bells[0]!.at.y; s.game.pickHour(22); s.run(3);
  expect(s.game.t).toBe(t); expect(lit()).toBeGreaterThanOrEqual(2); expect(s.marks.length).toBe(0); expect(s.places.bells[0]!.at.y).toBe(bell); expect(s.game.moment.heard.length).toBe(0); s.game.flow.over = 'none';
});
