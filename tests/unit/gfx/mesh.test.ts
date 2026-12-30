// The vertex shader repeats the sums of Sea.lift (WAVE.lift in src/gfx/water.ts). This test does the shader's sums in plain numbers over
// what Sheet hands to the graphics card, and asks whether the board stands on the triangle that is drawn: ADR-0002.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { clamp, lerp, mod } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { Sheet, linesAround } from '../../../src/gfx/sheet.ts';
import { COLS, ROWS, TABLE, TABLE_W } from '../../../src/sea/profile.ts';
import { CHOP, GAP } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';

type Chop = readonly (readonly [number, number, number, number])[]; const TWO = Math.PI * 2, NEAR = { laptop: { cols: 352, rows: 100, flatFront: 24, flatBack: 12 }, phone: { cols: 224, rows: 72, flatFront: 14, flatBack: 8 } };
function family(u: number, phase: number, h: number): number[] { const x = u * (COLS - 1), y = clamp(phase, 0, 7) * 8, i = Math.min(COLS - 2, Math.floor(x)), j = Math.min(ROWS - 2, Math.floor(y)), at = (a: number, b: number, c: number): number => TABLE[((b + h * ROWS) * TABLE_W + a) * 4 + c]!; return [0, 1, 2].map((c) => lerp(lerp(at(i, j, c), at(i + 1, j, c), x - i), lerp(at(i, j + 1, c), at(i + 1, j + 1, c), x - i), y - j)); }
interface Col { x: number; c: number; b: number; a: number; amp: number; phase: number; hollow: number; base: number; sx: number; sz: number }
function lift(l: Col, s: number, u: number, chop: Chop): [number, number, number] {
  const z = l.c + s * (l.b + l.a * s); let dy = 0.55 * (l.base / 0.34) * Math.cos((TWO / GAP) * (s - 6)), dz = 0; if (u > 0 && u < 1) { const h = family(u, 0, 0); dz = h[0]! * l.base; dy += h[1]! * l.base; if (l.amp > 1e-4) { const p = family(u, l.phase, 0), q = family(u, l.phase, 1), k = clamp(l.hollow, 0, 1); dz += lerp(p[0]!, q[0]!, k) * l.amp; dy += lerp(p[1]!, q[1]!, k) * l.amp; } }
  for (const [a, kx, kz, ph] of chop) dy += a * Math.sin(l.x * kx + z * kz + ph); return [l.x + dz * l.sx, dy, z + dz * l.sz];
}

test('the details of the test are those of the game', () => { const s = readFileSync('src/gfx/picture.ts', 'utf8'); for (const d of Object.values(NEAR)) expect(s).toContain(`cols: ${d.cols}, rows: ${d.rows}, flatFront: ${d.flatFront}, flatBack: ${d.flatBack}`); });
test.each([['laptop', false, 0.03], ['phone', false, 0.05], ['laptop', true, 0.07], ['phone', true, 0.1]] as const)('she stands on the drawn water: %s, every second column %s', (kind, thin, most) => {
  const g = new Game(SEA, 7), sheet = new Sheet({ ...NEAR[kind], lines: 3, crowd: 5.3 }), { cols } = sheet.d, step = thin ? 2 : 1, pos = sheet.geometry.attributes.position!.array, us = sheet.geometry.attributes.aU!.array, rows = pos.length / 3 / cols; sheet.thin = thin; g.flow.go('watch'); g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); let worst = 0, seen = 0;
  for (let i = 0; i < 90 * 60; i++) {
    g.step(1 / 60); const b = g.board, m = g.moment; if (i % 20 || b.mode !== 'ride') continue; const { sea } = g.world, ks = linesAround(sea, b.p.x, b.p.z, 3), n = ks.indexOf(b.line); expect(n).toBeGreaterThanOrEqual(0); sheet.fill(sea, ks, b.p.x, m.ox, m.oz); seen++;
    const D = sheet.state.image.data as Float32Array, chop: Chop = CHOP.map(([a, kx, kz, w]) => [a!, kx!, kz!, mod(m.ox * kx! + m.oz * kz! + sea.t * w!, TWO)] as const), col = (c: number): Col => { const r = (n * 3 * cols + c) * 4, p = r + cols * 4, q = p + cols * 4; return { x: D[r]!, c: D[r + 1]!, b: D[r + 2]!, a: D[r + 3]!, amp: D[p]!, phase: D[p + 1]!, hollow: D[p + 2]!, base: D[p + 3]!, sx: D[q]!, sz: D[q + 1]! }; };
    const rx = b.x - m.ox; let c = 0, r = 0; while (c + step < cols - 1 && D[(n * 3 * cols + c + step) * 4]! <= rx) c += step; while (r < rows - 2 && pos[(r + 1) * cols * 3 + 1]! <= b.s) r++; const L = col(c), R = col(Math.min(c + step, cols - 1)), s0 = pos[r * cols * 3 + 1]!, s1 = pos[(r + 1) * cols * 3 + 1]!, u0 = us[r * cols * 3 + 1]!, u1 = us[(r + 1) * cols * 3 + 1]!, tx = (rx - L.x) / (R.x - L.x), ty = (b.s - s0) / (s1 - s0);
    const A = lift(L, s0, u0, chop), B = lift(L, s1, u1, chop), C = lift(R, s0, u0, chop), E = lift(R, s1, u1, chop), v = tx + ty <= 1 ? A.map((q, k) => q + (C[k]! - q) * tx + (B[k]! - q) * ty) : E.map((q, k) => q + (B[k]! - q) * (1 - tx) + (C[k]! - q) * (1 - ty));
    worst = Math.max(worst, Math.abs((v[0]! + m.ox - b.p.x) * b.up.x + (v[1]! - b.p.y) * b.up.y + (v[2]! + m.oz - b.p.z) * b.up.z));
  } expect(seen).toBeGreaterThan(150); expect(worst).toBeLessThan(most);
});
