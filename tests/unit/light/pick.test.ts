// Setting another hour, for tests and tools: the whole picture turns over, nothing flashes. design/gdd/clock-and-light.md, rule 8.
import { expect, test } from 'vitest';
import clock from '../../../data/clock.json' with { type: 'json' };
import { Game } from '../../../src/game/game.ts';
import { SEA } from '../../../src/world/layout.ts';

/** Every number the picture is painted with. */
const seen = (g: Game): number[] => { const l = g.light; return [...Object.values(l.c).flatMap((c) => [c.r, c.g, c.b]), l.power, l.stars, l.glow, l.night, l.keyDir.x, l.keyDir.y, l.keyDir.z]; };
const make = (hour: number): Game => { const g = new Game(SEA, 7); g.start(SEA.start.x, SEA.start.z); g.clock.hour = hour; g.flow.go('play'); g.step(1 / 60); g.flow.cover('menu'); return g; };
const most = (a: number[], b: number[]): number => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)));

test.each([[17.15, 12], [12, 22], [22, 6.5], [19.3, 17]])('from %d h to %d h nothing jumps, also when another hour is picked on the way', (from, to) => {
  const g = make(from); let was = seen(g), worst = 0; const run = (n: number): void => { for (let i = 0; i < n; i++) { g.step(1 / 60); const now = seen(g); worst = Math.max(worst, most(now, was)); was = now; } };
  const start = seen(g); g.pickHour(to); run(1); expect(most(was, start)).toBeLessThan(0.05); run(12); g.pickHour(8.5); run(12); g.pickHour(to); run(90); expect(worst).toBeLessThan(0.09); expect(g.turning).toBe(false);
  const there = make(to); expect(most(seen(g), seen(there))).toBeLessThan(1e-3);
});
test('while it turns, what the water mirrors is asked for anew every time, and once more at the end', () => { const g = make(17.15), key = (): number => g.light.hour + g.light.bearing + g.light.shown; g.pickHour(9); let same = 0, was = key(); for (let i = 0; i < 70; i++) { g.step(1 / 60); if (key() === was) same++; was = key(); } expect(same).toBeLessThan(3); });
test('the knobs of the clock keep the calm lens the slower one', () => { for (const k of ['easeIn', 'easeOut'] as const) expect(clock[k][1]).toBeGreaterThanOrEqual(clock[k][0]!); for (const k of ['swingOut', 'swingIn', 'clouds'] as const) expect(clock[k][1]).toBeLessThan(clock[k][0]!); });
