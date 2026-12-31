// "Just watch" shows the sea: design/gdd/riding.md, rule 16.
import { beforeEach, expect, test } from 'vitest';
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

beforeEach(() => { const box = new Map<string, string>(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } }); });

test.each([5, 77])('from Old Rope, where two reefs lie side by side, the ghost travels on (sea %d)', (seed) => {
  const g = new Game(SEA, seed), r = SEA.reefs.find((q) => q.name === 'Old Rope')!, rides: string[] = []; g.flow.go('watch'); expect(g.startOnWave(r.x, r.z - 60, 300)).toBe(true); let last: object | null = null;
  for (let t = 0; t < 300; t += 1 / 30) { g.step(1 / 30); const brk = g.board.o.st.brk; if (g.clock.carried && g.clock.ride >= 3 && brk && brk !== last) { last = brk; rides.push(brk.reef.name ?? ''); } }
  expect(rides.length).toBeGreaterThanOrEqual(5); expect(new Set(rides).size).toBeGreaterThanOrEqual(5); let row = 1, most = 1; for (let i = 2; i < rides.length; i++) { row = rides[i] === rides[i - 2] || rides[i] === rides[i - 1] ? row + 1 : 1; most = Math.max(most, row); } expect(most).toBeLessThanOrEqual(3); // it was up to 23 rides on the same two
});
test('no way leads to a reef that is left out', () => { const w = new World(SEA, 3); w.sea.t = 300; for (const r of SEA.reefs.slice(0, 12)) { w.settle(r.x, r.z); const a = w.meet(r.x, r.z - 80, 8.5, 45); if (!a) continue; const b = w.meet(r.x, r.z - 80, 8.5, 45, [a.reef]); expect(b?.reef).not.toBe(a.reef); } });
