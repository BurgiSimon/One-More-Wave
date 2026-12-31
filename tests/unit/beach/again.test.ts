// design/gdd/beach-and-print.md rule 8, criterion 9: after "One more wave" the next wave is there within 18 s, for the ghost and for somebody who touches nothing.
import { describe, expect, test } from 'vitest';
import data from '../../../data/beach.json' with { type: 'json' };
import { backToSea } from '../../../src/beach/spot.ts';
import { Game } from '../../../src/game/game.ts';
import { shortest } from '../../../src/sea/field.ts';
import { CELERITY, GAP } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';

const PHASES = 7, PERIOD = GAP / CELERITY, DT = 1 / 60;
describe.each(SEA.beaches.map((b) => [b.name, b] as const))('back at sea from %s', (_, beach) => {
  test.each(['the ghost', 'nobody'])('%s is on a wave within 18 s, whatever the sea does', (who) => {
    for (let k = 0; k < PHASES; k++) { const g = new Game(SEA, 7 + k), b = g.board, t = 260 + k * PERIOD * (1 + 1 / PHASES); g.world.sea.t = t; const p = backToSea(g.world, beach, beach.x, beach.z);
      const off = Math.hypot(shortest(p.x - beach.x), shortest(p.z - beach.z)); expect(off).toBeGreaterThan(data.leave.near - 1); expect(off).toBeLessThan(data.leave.far + 1); g.ghostly = who !== 'nobody'; g.flow.go(g.ghostly ? 'watch' : 'play'); g.start(p.x, p.z, p.yaw, t + data.leave.change); b.u.x *= 7 / 8; b.u.z *= 7 / 8;
      let on = 0; while (g.clock.ride < 2 && on < 24) { g.step(DT); on += DT; } expect(on - 2, `from phase ${k}`).toBeLessThan(18); }
  });
  test('clear of land and rock, also from another copy of the sea', () => { const { world: w } = new Game(SEA, 7), rock = { d: 99, x: 0, z: 0 }; for (let t = 300; t < 330; t += 5) { w.sea.t = t; const p = backToSea(w, beach, beach.x, beach.z); w.rock(p.x, p.z, rock); expect(w.land(p.x, p.z)).toBeLessThan(-1.5); expect(rock.d).toBeGreaterThan(20); const q = backToSea(w, beach, beach.x + 2496, beach.z - 2496); expect(q.x - p.x).toBeCloseTo(2496, 3); expect(q.z - p.z).toBeCloseTo(-2496, 3); expect(q.yaw).toBeCloseTo(p.yaw, 6); } });
});
