// Coming down from a jump: on the water nearest to her, never on the lip over her (design/gdd/riding.md, edge cases and criterion 18).
import { describe, expect, it } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { RIDERS } from '../../helpers/hands.ts';
import { putOn } from '../help/giants.ts';

/** How far each landing of a ride moves her, beyond the way her own speed takes her. */
const moved = (reef: string, who: keyof typeof RIDERS, seed: number, seconds: number): number[] => {
  const g = new Game(SEA, seed), b = g.board, think = RIDERS[who]!(seed * 31 + reef.length), out: number[] = []; g.flow.go('watch'); g.flow.go('play'); g.ghostly = false; expect(putOn(g, SEA.reefs.find((q) => q.name === reef)!, 14 + 23 * (seed % 3))).toBeTruthy();
  for (let i = 0; i < seconds * 60; i++) { think(b, g.hands, i / 60); const air = b.mode === 'air', { x, y, z } = b.p, v = { ...b.v }; g.step(1 / 60); if (air && b.mode === 'ride') out.push(Math.hypot(b.p.x - x - v.x / 60, b.p.y - y - v.y / 60, b.p.z - z - v.z / 60)); } return out;
};

describe('landing', () => {
  it.each([['Glass House', 'updown', 1, 20], ['The Shoulder', 'updown', 2, 17], ['The Attic', 'wild', 40, 8], ['Cathedral', 'wild', 2, 8]] as const)('%s, %s hands, seed %i: she is not moved to another place', (reef, who, seed, seconds) => {
    const all = moved(reef, who, seed, seconds); expect(all.length).toBeGreaterThan(0); expect(Math.max(...all)).toBeLessThan(1);
  }, 60000);
  it('knows the water nearest to a place: over it, in it, and in the curl under the lip', () => {
    const g = new Game(SEA, 3), b = g.board; g.flow.go('watch'); g.flow.go('play'); g.ghostly = false; putOn(g, SEA.reefs.find((q) => q.name === 'Glass House')!, 20); for (let i = 0; i < 240 && !(b.o.st.phase > 2 && b.o.st.phase < 3); i++) g.step(1 / 60);
    const { sea } = g.world, o = spot(), at = b.o.st, sh = { ...b.o.sh }, p = { x: 0, y: 0, z: 0 };
    for (const r of [-9, -6, -3, -1]) { const s = sea.sOf(r, at, sh); sea.at(b.x, b.line, s, o); p.x = o.p.x + o.n.x * 0.5; p.y = o.p.y + o.n.y * 0.5; p.z = o.p.z + o.n.z * 0.5; const q = spot(); expect(sea.nearest(p.x, p.y, p.z, q)).toBeCloseTo(0.5, 1); expect(Math.hypot(q.p.y - o.p.y, q.p.z - o.p.z)).toBeLessThan(0.25); expect(sea.nearest(o.p.x - o.n.x * 0.3, o.p.y - o.n.y * 0.3, o.p.z - o.n.z * 0.3, q)).toBeLessThan(-0.2); }
  });
});
