// design/gdd/riding.md rules 5 and 10: low and still is carried to the end of the hollow part and breathed out.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { SEA } from '../../../src/world/layout.ts';

const HOLLOW = SEA.reefs.flatMap((reef) => [1, -1].flatMap((side) => { const e = side > 0 ? reef.right : reef.left; if (!e) return []; for (let q = 0; q < e.run; q += 2) if (e.hollow(q) > 0.7) return [{ name: `${reef.name} ${side > 0 ? 'right' : 'left'}`, reef, side, from: q }]; return []; }));
describe('the tube', () => {
  test('there are tubes to find', () => { expect(HOLLOW.length).toBeGreaterThan(5); });
  test.each(HOLLOW.slice(0, 6))('$name: low and still, she is covered and comes out on her board', ({ reef, side, from }) => {
    const g = new Game(SEA, 5), b = g.board, w = g.world; w.settle(reef.x, reef.z); g.flow.go('play'); g.ghostly = false; let there = false;
    for (let t = 240; t < 270 && !there; t += 0.25) { w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.id === reef.id && k.zetaR > from - 26 && k.zetaR < from - 18); if (q) { b.place((side > 0 ? q.xr : q.xl) + side * 8, q.line, -4, 10.5, 0.4, side); there = true; } }
    expect(there).toBe(true); let inside = 0, fell = 0, after = 0;
    for (let i = 0; i < 25 * 60 && after < 1.5; i++) { g.hands.lean = 0; g.hands.low = inside < 1 || (b.cover > 0.5); g.step(1 / 60); if (b.cover > 0.5) { inside += 1 / 60; after = 0; } else if (inside > 1) after += 1 / 60; if (b.mode === 'under') fell++; }
    expect(fell).toBe(0); expect(inside).toBeGreaterThan(3); expect(b.mode).toBe('ride');
  });
});
