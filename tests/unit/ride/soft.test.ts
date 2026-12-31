// design/gdd/riding.md rule 11: sand slows her and turns her along the shore, what floats pushes her aside. Neither ever fells her.
import { describe, expect, test } from 'vitest';
import ride from '../../../data/ride.json' with { type: 'json' };
import { Game } from '../../../src/game/game.ts';
import { shortest, SIZE } from '../../../src/sea/field.ts';
import { SEA } from '../../../src/world/layout.ts';

/** She starts at (x, z) looking along `a` and somebody steers her at `to`, for good, pushing or not. */
function at(x: number, z: number, a: number): Game { const g = new Game(SEA, 7); g.ghostly = false; g.flow.go('play'); g.start(x, z, a); return g; }
function steer(g: Game, to: { x: number; z: number }, i: number, push: boolean): void { const b = g.board, a = Math.atan2(shortest(to.z - b.p.z), shortest(to.x - b.p.x)) - Math.atan2(b.nose.z, b.nose.x), e = Math.atan2(Math.sin(a), Math.cos(a)); g.hands.lean = Math.abs(e) < 0.1 ? 0 : Math.max(-1, Math.min(1, e * 3)); g.hands.low = push && i % 90 < 36; g.step(1 / 60); }
const CAY = SEA.islands.find((i) => i.look === 'cay')!;

describe('a shore of sand', () => {
  test.each([0, 40, 90, 135, 180, 225, 315])('from %d degrees, at full speed: no fall, no halt, along the shore', (deg) => {
    const a = (deg * Math.PI) / 180, R = CAY.rx + 50, g = at(CAY.x + Math.cos(a) * R, CAY.z + Math.sin(a) * R, a + Math.PI), b = g.board, o = { d: 99, x: 0, z: 0 }; let least = 99, slow = 0, way = 0;
    for (let i = 0; i < 20 * 60 && !g.world.beach(b.p.x, b.p.z, 6); i++) { const { x, z } = b.p; steer(g, CAY, i, true); expect(b.mode).not.toBe('under'); if (b.mode !== 'ride') continue; g.world.rock(b.p.x, b.p.z, o); least = Math.min(least, o.d); if (o.d < ride.soft.reach) { slow = b.speed < 1.5 ? slow + 1 / 60 : 0; way += Math.hypot(b.p.x - x, b.p.z - z); expect(slow).toBeLessThan(2); } }
    expect(least).toBeGreaterThan(ride.soft.least - 1); if (least < 99) expect(way).toBeGreaterThan(15);
  });
  test('leaning away from it she is free at once', () => { const g = at(CAY.x, CAY.z + CAY.rz + 5, 0), b = g.board; for (let i = 0; i < 90; i++) { g.hands.lean = 1; g.step(1 / 60); } expect(b.nose.z).toBeGreaterThan(0.5); });
});

describe('what floats', () => {
  test.each(SEA.buoys.map((q, k) => [k, q] as const))('buoy %d, straight at it: she slips past at her speed, and it gives way', (k, q) => {
    for (const a of [0.4, 2.5]) { const g = at(q.x - Math.cos(a) * 50, q.z - Math.sin(a) * 50, a), b = g.board; let least = 99, slow = 99, jump = 0, near = 99; for (let i = 0; i < 12 * 60 && !(near > 12 && least < 6); i++) { const V = b.speed; near = Math.hypot(shortest(q.x - b.p.x), shortest(q.z - b.p.z)); if (near > 3) steer(g, q, i, true); else { g.hands.lean = 0; g.step(1 / 60); } if (near < 8) { slow = Math.min(slow, b.speed / Math.max(1, V)); jump = Math.max(jump, V - b.speed); } if (b.mode === 'ride') least = Math.min(least, near); expect(b.mode).not.toBe('under'); }
      expect(least).toBeGreaterThan(1.2); expect(least).toBeLessThan(3); expect(jump).toBeLessThan(1); expect(slow).toBeGreaterThan(0.8); expect(g.world.floats[k]!.hit).toBeGreaterThan(0.2); }
  });
  test('a boat that somebody moves is one of them, on the next copy of the sea too', () => { const g = at(900, 1500, 0), w = g.world, f = w.launch(930, 1500, 2.4), to = { x: 0, z: 0 }; expect(w.float(928, 1500, 3, to)).toBe(f); f.x = 2000; expect(w.float(928, 1500, 3, to)).toBe(null); expect(w.float(2001 + SIZE, 1500 - SIZE, 3, to)).toBe(f); expect(to.x).toBeCloseTo(-1); });
  test('she makes room for a boat while she sits', () => { const g = at(900, 1500, 0), b = g.board; b.rests = true; b.u = { x: 0, y: 0, z: 0 }; b.speed = 0; (b as unknown as { since: number }).since = b.quiet = 99; for (let i = 0; i < 90; i++) g.step(1 / 60); expect(b.sitting).toBe(1); const f = g.world.launch(b.p.x - 12, b.p.z, 2.4); let least = 99; for (let i = 0; i < 20 * 60; i++) { f.x += 1.7 / 60; g.step(1 / 60); least = Math.min(least, Math.hypot(f.x - b.p.x, f.z - b.p.z)); } expect(least).toBeGreaterThan(2.6); expect(b.sitting).toBe(1); });
});
