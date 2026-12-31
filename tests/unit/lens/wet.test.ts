// The eye goes under with her when she falls, and comes up through white water: accessibility row 2, art bible section 2.
import { describe, expect, test } from 'vitest';
import data from '../../../data/lens.json' with { type: 'json' };
import { Game } from '../../../src/game/game.ts';
import { Lens } from '../../../src/lens/lens.ts';
import { SEA } from '../../../src/world/layout.ts';

const W = data.wet, lens = (under: number, calm = false): Lens => { const l = new Lens(); l.under = under; l.calm = calm; return l; };
/** How much of a flicker of `hz` flashes a second is left when each picture is mixed with the one before: the light of a place swings from 0 to 1. */
const left = (l: Lens, hz: number, fps: number): number => { let v = 0.5, lo = 1, hi = 0; for (let i = 0; i < fps * 3; i++) { v += ((Math.sin((2 * Math.PI * hz * i) / fps) > 0 ? 1 : 0) - v) * l.comes(1 / fps); if (i > fps) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } return hi - lo; };

describe('the lens after a dive', () => {
  test('over the water every picture stands at once', () => { expect(lens(0).comes(1 / 60)).toBe(1); expect(lens(W.from[0]!, true).comes(1 / 60)).toBe(1); });
  test('white water right before the glass no longer flashes: six flashes a second lose a quarter of their strength, with the calm lens more than half', () => { expect(left(lens(1), 6, 60)).toBeLessThan(0.75); expect(left(lens(1, true), 6, 60)).toBeLessThan(0.5); });
  test('it takes as long at 30 pictures a second as at 60 or 120', () => { for (const calm of [false, true]) { const l = lens(1, calm), after = (fps: number): number => (1 - l.comes(1 / fps)) ** (fps / 10); expect(after(30)).toBeCloseTo(after(60), 6); expect(after(120)).toBeCloseTo(after(60), 6); } });
  test('it clears by and by, never with a jump, and is clear before the eye has settled', () => { let was = lens(1).comes(1 / 60); for (let u = 1; u >= 0; u -= 0.01) { const now = lens(u).comes(1 / 60); expect(now).toBeGreaterThanOrEqual(was - 1e-9); expect(now - was).toBeLessThan(0.06); was = now; } });
  test('it counts as under water until it is over the water that is drawn, not only over the reckoned one', () => { const l = lens(1); l.eye.y = 3.41; expect(l.below(3.41)).toBe(true); l.eye.y = 3.41 + W.over + 0.01; expect(l.below(3.41)).toBe(false); });
  test('four seconds after she is up again nothing of the dive is left: the eye may come near the water and the picture stays', () => {
    const g = new Game(SEA, 7); g.flow.go('play'); g.startOnWave(SEA.reefs[0]!.x, SEA.reefs[0]!.z, 300, 1); for (let i = 0; i < 60; i++) g.step(1 / 60); (g.board as unknown as { fall(): void }).fall(); let deep = 0; for (let i = 0; i < 600 && (g.board.mode === 'under' || !deep); i++) { g.step(1 / 60); deep = Math.max(deep, g.lens.under); }
    expect(deep).toBeGreaterThan(0.95); for (let i = 0; i < 240; i++) g.step(1 / 60); expect(g.lens.under).toBe(0);
  });
});
