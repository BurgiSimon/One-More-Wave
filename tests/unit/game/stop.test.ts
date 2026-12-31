// Stop anywhere: design/accessibility-requirements.md, row 18. The menu and a hidden tab hold the sea in every state.
import { expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { SEA } from '../../../src/world/layout.ts';

const STATES = { 'on a wave': (g: Game) => g.board.mode === 'ride' && g.clock.carried, 'in a tube': (g: Game) => g.board.mode === 'ride' && g.board.cover > 0.5, 'in the air': (g: Game) => g.board.mode === 'air', 'under water': (g: Game) => g.board.mode === 'under' } as const;
/** All that the player could lose. */
const state = (g: Game): string => JSON.stringify([g.board.p, g.board.u, g.board.nose, g.board.mode, g.board.low, g.board.turn, g.board.cover, g.board.airTime, g.board.under, g.clock.hour, g.world.sea.t, g.flow.stage]);

test('the menu and a hidden tab stop everything in 100 steps, wherever she is, and it goes on from there', { timeout: 120_000 }, () => {
  const g = new Game(SEA, 7), left = new Set(Object.keys(STATES) as (keyof typeof STATES)[]); g.flow.go('play'); g.startOnWave(SEA.start.x, SEA.start.z, 240, 1); g.ghostly = true;
  for (let i = 0; i < 60 * 400 && left.size; i++) {
    if (left.size === 1 && left.has('under water')) { g.ghostly = false; (g.board as unknown as { fall(): void }).fall(); } g.step(1 / 60); // the ghost rides too well to fall
    for (const k of left) { if (!STATES[k](g)) continue; left.delete(k); for (const over of ['menu', 'hidden'] as const) { const was = state(g); g.flow.cover(over); for (let n = 0; n < 100; n++) g.step(1 / 60); expect(state(g), `${over} ${k}`).toBe(was); g.flow.cover('none'); g.step(1 / 60); g.step(1 / 60); expect(state(g), k).not.toBe(was); } }
  }
  expect([...left]).toEqual([]);
});
