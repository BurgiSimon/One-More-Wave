// The sheet of water: ADR-0003, and what a slow device leaves out.
import { expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { Sheet, linesAround } from '../../../src/gfx/sheet.ts';
import { SEA } from '../../../src/world/layout.ts';

test('with every second column the drawn ones stay exact, and what lies between is their middle', () => {
  const g = new Game(SEA, 7); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); g.step(1 / 60); const { sea } = g.world, { p } = g.board, d = { cols: 113, rows: 26, flatFront: 6, flatBack: 4, lines: 3, crowd: 5.3 }, numbers = (s: Sheet): Float32Array => (s as unknown as { data: Float32Array }).data;
  const fine = new Sheet(d), thin = new Sheet(d); thin.thin = true; const ks = linesAround(sea, p.x, p.z, 3); fine.fill(sea, ks, p.x, 0, 0); thin.fill(sea, ks, p.x, 0, 0); const a = numbers(fine), b = numbers(thin);
  let off = 0, between = 0; for (let row = 0; row < 9; row++) for (let c = 0; c < d.cols; c++) for (let i = 0; i < 4; i++) { const at = (row * d.cols + c) * 4 + i; if (c % 2 === 0) off = Math.max(off, Math.abs(a[at]! - b[at]!)); else if (!(row % 3 === 0 && i === 0)) between = Math.max(between, Math.abs(b[at]! - (b[at - 4]! + b[at + 4]!) / 2)); } expect(off).toBe(0); expect(between).toBeLessThan(1e-3);
});
