// The sheet of water: ADR-0003, and what a slow device leaves out.
import { expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { FINE } from '../../../src/gfx/picture.ts';
import { Sheet, linesAround } from '../../../src/gfx/sheet.ts';
import { SEA } from '../../../src/world/layout.ts';

test('with every second column the drawn ones stay exact, and what lies between is their middle', () => {
  const g = new Game(SEA, 7); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); g.step(1 / 60); const { sea } = g.world, { p } = g.board, d = { cols: 113, rows: 26, flatFront: 6, flatBack: 4, lines: 3, crowd: 5.3 }, numbers = (s: Sheet): Float32Array => (s as unknown as { data: Float32Array }).data;
  const fine = new Sheet(d), thin = new Sheet(d); thin.thin = true; const ks = linesAround(sea, p.x, p.z, 3); fine.fill(sea, ks, p.x, 0, 0); thin.fill(sea, ks, p.x, 0, 0); const a = numbers(fine), b = numbers(thin);
  let off = 0, between = 0; for (let row = 0; row < 9; row++) for (let c = 0; c < d.cols; c++) for (let i = 0; i < 4; i++) { const at = (row * d.cols + c) * 4 + i; if (c % 2 === 0) off = Math.max(off, Math.abs(a[at]! - b[at]!)); else if (!(row % 3 === 0 && i === 0)) between = Math.max(between, Math.abs(b[at]! - (b[at - 4]! + b[at + 4]!) / 2)); } expect(off).toBe(0); expect(between).toBeLessThan(1e-3);
});

/** How often a card that remembers the last `n` places has to work one out. */
const runs = (index: ArrayLike<number>, n: number): number => { const kept: number[] = []; let made = 0; for (let i = 0; i < index.length; i++) { if (kept.includes(index[i]!)) continue; made++; kept.push(index[i]!); if (kept.length > n) kept.shift(); } return made; };
test.each([['every column', false], ['every second one', true]])('the mesh with %s is knitted so that a card that remembers sixteen places hardly works one out twice', (_, thin) => {
  const { cols, rows, flatFront, flatBack } = FINE.near, s = new Sheet({ cols, rows, flatFront, flatBack, lines: 1, crowd: 5.3 }); s.thin = thin; const index = s.geometry.index!.array, places = new Set(index).size;
  expect(runs(index, 16) / places).toBeLessThan(1.25); expect(runs(index, 32) / places).toBeLessThan(1.25);
  // and it is the whole sheet, each piece once and the same way round
  const all = rows + flatFront + flatBack, step = thin ? 2 : 1, wide = Math.ceil((cols - 1) / step); expect(places).toBe((wide + 1) * all); expect(index.length).toBe(wide * (all - 1) * 6); let area = 0; const seen = new Set<string>();
  for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [index[i]!, index[i + 1]!, index[i + 2]!], x = (k: number): number => k % cols, y = (k: number): number => Math.floor(k / cols), two = (x(b) - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (y(b) - y(a)); expect(two).toBeLessThan(0); area -= two / 2; seen.add(`${a} ${b} ${c}`); } expect(seen.size).toBe(index.length / 3); expect(area).toBe((cols - 1) * (all - 1));
});
test.each([['every column', false], ['every second one', true]])('with %s the wave is painted before the flat water it hides', (_, thin) => {
  const { cols, rows, flatFront, flatBack } = FINE.near, s = new Sheet({ cols, rows, flatFront, flatBack, lines: 1, crowd: 5.3 }); s.thin = thin; const index = s.geometry.index!.array, wave: number[] = [], flat: number[] = [];
  for (let i = 0; i < index.length; i += 3) { const row = Math.min(...[0, 1, 2].map((k) => Math.floor(index[i + k]! / cols))); (row >= flatFront && row < flatFront + rows ? wave : flat).push(i); } expect(wave.length).toBeGreaterThan(flat.length); expect(wave.at(-1)!).toBeLessThan(flat[0]!);
});
