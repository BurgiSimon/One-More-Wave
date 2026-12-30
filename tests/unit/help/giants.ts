// Puts her on a wave of a given reef, just ahead of the curl: for tests that need a certain size of wave.
import type { Game } from '../../../src/game/game.ts';
import type { Reef } from '../../../src/sea/reef.ts';

/** The outer reefs of a layout. */
export const deepOnes = (reefs: readonly Reef[]): Reef[] => reefs.filter((r) => r.deep);

/** Waits for the next wave of `reef` that is `into` metres into its run, puts her on it and returns the side she rides; 0 when none comes in two sets. */
export function putOn(g: Game, reef: Reef, into = 14, ahead = 9): number {
  const { world: w, board: b } = g, side = reef.right ? 1 : -1; w.settle(reef.x, reef.z);
  for (let t = 240; t < 420; t += 0.25) {
    w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.id === reef.id && Math.abs((side > 0 ? k.zetaR : k.zetaL) - into) < 4); if (!q) continue;
    const g1 = Math.max(1, side > 0 ? q.sizeR : q.sizeL); b.place((side > 0 ? q.xr : q.xl) + side * ahead * g1, q.line, -3 * g1, 12, 0.4, side as 1 | -1); g.lens.jump(); return side;
  }
  return 0;
}
