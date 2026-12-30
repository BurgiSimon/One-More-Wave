import { describe, expect, test } from 'vitest';
import { Governor, LEVELS } from '../../../src/gfx/governor.ts';

/** A device: time of a picture from how many pixels it draws, never faster than its screen. */
const run = (g: Governor, seconds: number, cost: (scale: number, samples: number) => number, screen = 1000 / 60): number => { let changes = 0; for (let t = 0; t < seconds * 1000;) { const need = cost(g.now.scale, g.now.samples), ms = Math.ceil(need / screen - 1e-6) * screen; t += ms; if (g.note(ms)) changes++; } return changes; };

describe('the picture stays smooth', () => {
  test('a fast device keeps every pixel', () => { const g = new Governor(); expect(run(g, 60, () => 9)).toBe(0); expect(g.level).toBe(0); });
  test('a slow device finds its level in a few seconds and stays there', () => { const g = new Governor(), cost = (s: number, n: number): number => 30 * s * s * (0.8 + 0.05 * n); run(g, 8, cost); expect(cost(g.now.scale, g.now.samples)).toBeLessThan(1000 / 60); expect(run(g, 240, cost)).toBeLessThan(14); });
  test.each([20, 24, 28, 31, 34, 38, 44, 52, 60, 70])('a device that needs %d ms for the full picture still gets over 52 pictures a second', (full) => {
    const V = 1000 / 60, g = new Governor(); let done = 0, shown = 0, last = 0; while (shown < 300e3) { done = Math.max(done, shown - V) + full * g.now.scale ** 2 * (0.8 + 0.05 * g.now.samples); const at = Math.max(shown + V, Math.ceil(done / V - 1e-6) * V), ms = at - shown; shown = at; if (shown > 240e3) last++; g.note(ms); } // pictures follow each other and are shown at the next beat
    expect(last / 60).toBeGreaterThan(52); if (full === 20) expect(g.level).toBeLessThan(3);
  });
  test('goes finer again when a hard moment is over', () => { const g = new Governor(); run(g, 10, (s) => 40 * s * s); const low = g.level; expect(low).toBeGreaterThan(1); run(g, 120, (s) => 9 * s * s); expect(g.level).toBeLessThan(2); });
  test('a screen that runs at 30 does not cost pixels', () => { const g = new Governor(); run(g, 40, () => 5, 1000 / 30); expect(g.level).toBe(0); expect(run(g, 200, () => 5, 1000 / 30)).toBe(0); run(g, 20, () => 5); run(g, 30, (s) => 40 * s * s); expect(g.level).toBeGreaterThan(1); });
  test('a screen of 50 or 120 beats keeps every pixel in the end', () => { for (const hz of [50, 120, 144]) { const g = new Governor(); run(g, 60, () => 5, 1000 / hz); expect(g.level).toBe(0); } });
  test('a hopeless device ends at the coarsest picture, not in an endless search', () => { const g = new Governor(); run(g, 60, (s) => 400 * s * s); expect(g.level).toBe(LEVELS.length - 1); });
  test('a hidden tab is not a slow picture', () => { const g = new Governor(); for (let i = 0; i < 500; i++) g.note(i % 3 ? 16.7 : 4000); expect(g.level).toBe(0); });
});
