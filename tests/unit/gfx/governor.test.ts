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
  test('a hard passage gets fewer pixels before it is half over, and the full picture soon after it', () => {
    const g = new Governor(), at: [number, number][] = []; let t = 0; while (t < 40e3) { const hard = t > 10e3 && t < 16e3, ms = Math.ceil((g.now.scale ** 2 * (hard ? 26 : 13)) / 16.67 - 1e-6) * 16.67; t += ms; if (g.note(ms)) at.push([t / 1000, g.level]); }
    const first = at.find(([, l]) => l > 0)!, good = at.find(([, l]) => 26 * LEVELS[l]!.scale ** 2 < 16.67)!, back = at.find(([s, l]) => s > 16 && l === 0)!; expect(first[0]).toBeLessThan(11); expect(good[0]).toBeLessThan(12.5); expect(back[0]).toBeLessThan(22); expect(at.length).toBeLessThan(6);
  });
  test('a tube in every wave does not make the picture swing for ever', () => { const g = new Governor(); let t = 0, early = 0, late = 0; while (t < 600e3) { const ms = Math.ceil((g.now.scale ** 2 * (t % 12e3 > 8e3 ? 26 : 13)) / 16.67 - 1e-6) * 16.67; t += ms; if (g.note(ms)) { if (t < 120e3) early++; if (t > 480e3) late++; } } expect(early).toBeLessThan(16); expect(late).toBeLessThan(5); });
  test('pictures that take more than twice the time cost two levels at once', () => { const g = new Governor(); run(g, 1.5, () => 5); let n = 0; while (!g.note(50)) n++; expect(n).toBeLessThan(20); expect(g.level).toBe(2); });
  test('a few long pictures, as when a page opens, change nothing', () => { const g = new Governor(); for (let i = 0; i < 3000; i++) g.note(i % 150 < 8 ? 50 : 16.7); expect(g.level).toBe(0); });
  test('a tab left in a tube does not begin the next visit with a coarse picture', () => { const g = new Governor(); run(g, 20, (s) => 13 * s * s); run(g, 3, (s) => 26 * s * s); expect(g.level).toBeGreaterThan(0); expect(g.usual).toBe(0); const weak = new Governor(); run(weak, 60, (s) => 26 * s * s); expect(weak.usual).toBeGreaterThan(0); });
});

/** The way of a screen: every picture takes whole beats, a little sooner or later. `empty`: before anything is drawn. */
const wobble = (i: number): number => 1 + 0.02 * Math.sin(i * 2.4), empty = (g: Governor, hz: number, n = 20): void => { for (let i = 0; i < n; i++) g.learn((1000 / hz) * wobble(i)); };
/** The level it spends most of these seconds at: now and then it tries a finer one. */
const mostly = (g: Governor, seconds: number, cost: (scale: number) => number, screen?: number): number => { const at = LEVELS.map(() => 0); for (let i = 0; i < seconds * 5; i++) { run(g, 0.2, cost, screen); at[g.level]!++; } return at.indexOf(Math.max(...at)); };
describe('it knows the beat of the screen', () => {
  test.each([30, 48, 50, 54, 60, 90, 120, 144])('a screen of %d beats never costs a pixel while the device keeps up', (hz) => { const g = new Governor(); empty(g, hz); expect(g.knows).toBe(true); let changes = 0; for (let i = 0, t = 0; t < 120; i++, t += 1 / hz) if (g.note((1000 / hz) * wobble(i))) changes++; expect(changes).toBe(0); expect(g.level).toBe(0); });
  test.each([[30, 45], [48, 32], [50, 30], [54, 28]])('and on a slow screen of %d beats a picture of %d ms is still too long', (hz, full) => { const g = new Governor(); empty(g, hz); run(g, 6, (s) => full * s * s, 1000 / hz); expect(full * LEVELS[mostly(g, 20, (s) => full * s * s, 1000 / hz)]!.scale ** 2).toBeLessThan(1000 / hz); });
  test('a device that stumbles while it begins is not taken for a slow screen', () => { const g = new Governor(); [90, 33, 50, 17, 67, 33, 33, 17, 50, 33, 17, 33].forEach((ms) => g.learn(ms)); expect(g.beat).toBeCloseTo(1000 / 60); expect(mostly(g, 12, (s) => 30 * s * s)).toBeGreaterThan(1); });
  test('and if it was, the first quicker pictures put that right', () => { const g = new Governor(); empty(g, 30); expect(g.beat).toBeCloseTo(1000 / 30, 0); run(g, 5, () => 9); expect(g.beat).toBeCloseTo(1000 / 60); expect(mostly(g, 12, (s) => 30 * s * s)).toBeGreaterThan(1); });
  test('it does not wait for ever for empty pictures', () => { const g = new Governor(); expect(g.knows).toBe(false); for (let i = 0; i < 8; i++) g.learn(400); expect(g.knows).toBe(true); expect(g.beat).toBeCloseTo(1000 / 60); });
  test('a phone that begins to save its battery has every pixel back within seconds', () => { const g = new Governor(); empty(g, 60); run(g, 20, () => 9); run(g, 9, () => 9, 1000 / 30); expect(g.level).toBe(0); expect(run(g, 120, () => 9, 1000 / 30)).toBe(0); });
});
