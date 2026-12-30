// The vertex shader repeats the sums of Sea.lift (WAVE.lift in src/gfx/water.ts). This test runs the shader's own text in plain numbers over
// what Sheet hands to the graphics card, and asks whether the board stands on the triangle that is drawn: ADR-0002.
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { clamp, lerp, mod } from '../../../src/core/math.ts';
import { Game } from '../../../src/game/game.ts';
import { Sheet, linesAround } from '../../../src/gfx/sheet.ts';
import { WAVE } from '../../../src/gfx/water.ts';
import { COLS, ROWS, TABLE, TABLE_W } from '../../../src/sea/profile.ts';
import { CHOP } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { deepOnes, putOn } from '../help/giants.ts';

const GIANT = deepOnes(SEA.reefs).at(-1)!;

const TWO = Math.PI * 2, NEAR = { laptop: { cols: 352, rows: 100, flatFront: 24, flatBack: 12 }, phone: { cols: 224, rows: 72, flatFront: 14, flatBack: 8 } };
interface Col { x: number; c: number; b: number; a: number; amp: number; phase: number; hollow: number; base: number; back: Vec }
/** A GLSL vector with the few parts the shader asks for. */
class Vec { x: number; y: number; z: number; w: number; constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; } get xyz(): Vec { return new Vec(this.x, this.y, this.z); } get yz(): Vec { return new Vec(this.y, this.z); } }
/** The shader's own text, run as numbers: nothing is written a second time here. */
const shader = ((): { lift(l: Col, s: number, u: number): Vec; chops: Vec[] } => {
  const text = WAVE.slice(WAVE.indexOf('vec3 family(')).replace(/^(?:vec3|vec4|float) (\w+)\(([^)]*)\)/gm, (_, name: string, args: string) => `function ${name}(${args.replace(/\w+ (\w+)/g, '$1')})`).replace(/\b(?:float|int|i?vec[234]) (?=\w+ =)/g, 'let ').replace(/o \+ (ivec2\([^)]*\))/g, 'add(o, $1)'), chops: Vec[] = [];
  const num = (f: (...v: number[]) => number) => f, mix = (a: number | Vec, b: number | Vec, t: number): number | Vec => (a instanceof Vec && b instanceof Vec ? new Vec(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t)) : lerp(a as number, b as number, t));
  const env = { COLS, ROWS, uTable: TABLE, uChop: chops, mix, clamp, vec2: (x: number, y: number) => new Vec(x, y), ivec2: (x: number, y: number) => new Vec(x, y), vec4: (x: number, y: number, z: number, w: number) => new Vec(x, y, z, w), int: Math.trunc, floor: Math.floor, min: num(Math.min), max: num(Math.max), sin: Math.sin, cos: Math.cos, dot: (a: Vec, b: Vec) => a.x * b.x + a.y * b.y,
    smoothstep: (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, add: (a: Vec, b: Vec) => new Vec(a.x + b.x, a.y + b.y), texelFetch: (t: Float32Array, at: Vec) => { const i = (at.y * TABLE_W + at.x) * 4; return new Vec(t[i], t[i + 1], t[i + 2], t[i + 3]); } };
  return { ...(new Function(...Object.keys(env), `${text}\nreturn { lift };`)(...Object.values(env)) as { lift(l: Col, s: number, u: number): Vec }), chops };
})();
const lift = (l: Col, s: number, u: number): [number, number, number] => { const p = shader.lift(l, s, u); return [p.x, p.y, p.z]; };

/** She stands on the drawn water on a wave of 18 m and more as well: story water-005. */
test('the details of the test are those of the game', () => { const s = readFileSync('src/gfx/picture.ts', 'utf8'); for (const d of Object.values(NEAR)) expect(s).toContain(`cols: ${d.cols}, rows: ${d.rows}, flatFront: ${d.flatFront}, flatBack: ${d.flatBack}`); });
test.each([['laptop', false, 0.03], ['phone', false, 0.05], ['laptop', true, 0.07], ['phone', true, 0.1]] as const)('she stands on the drawn water: %s, every second column %s', (kind, thin, most) => {
  const g = new Game(SEA, 7), sheet = new Sheet({ ...NEAR[kind], lines: 3, crowd: 5.3 }), { cols } = sheet.d, step = thin ? 2 : 1, pos = sheet.geometry.attributes.position!.array, us = sheet.geometry.attributes.aU!.array, rows = pos.length / 3 / cols; sheet.thin = thin; g.flow.go('watch'); expect(putOn(g, GIANT, 70)).not.toBe(0); let worst = 0, seen = 0, tallest = 0;
  for (let i = 0; i < 30 * 60; i++) {
    g.step(1 / 60); const b = g.board, m = g.moment; if (i % 20 || b.mode !== 'ride') continue; const { sea } = g.world, ks = linesAround(sea, b.p.x, b.p.z, 3), n = ks.indexOf(b.line); expect(n).toBeGreaterThanOrEqual(0); sheet.fill(sea, ks, b.p.x, m.ox, m.oz); seen++; if (b.o.st.amp < 1.5) { seen--; continue; } tallest = Math.max(tallest, b.o.st.amp);
    const D = sheet.state.image.data as Float32Array, col = (c: number): Col => { const r = (n * 3 * cols + c) * 4, p = r + cols * 4, q = p + cols * 4; return { x: D[r]!, c: D[r + 1]!, b: D[r + 2]!, a: D[r + 3]!, amp: D[p]!, phase: D[p + 1]!, hollow: D[p + 2]!, base: D[p + 3]!, back: new Vec(D[q]!, D[q + 1]!) }; }; shader.chops.splice(0, 9, ...CHOP.map(([a, kx, kz, w]) => new Vec(a!, kx!, kz!, mod(m.ox * kx! + m.oz * kz! + sea.t * w!, TWO))));
    const rx = b.x - m.ox; let c = 0, r = 0; while (c + step < cols - 1 && D[(n * 3 * cols + c + step) * 4]! <= rx) c += step; while (r < rows - 2 && pos[(r + 1) * cols * 3 + 1]! <= b.s) r++; const L = col(c), R = col(Math.min(c + step, cols - 1)), s0 = pos[r * cols * 3 + 1]!, s1 = pos[(r + 1) * cols * 3 + 1]!, u0 = us[r * cols * 3 + 1]!, u1 = us[(r + 1) * cols * 3 + 1]!, tx = (rx - L.x) / (R.x - L.x), ty = (b.s - s0) / (s1 - s0);
    const A = lift(L, s0, u0), B = lift(L, s1, u1), C = lift(R, s0, u0), E = lift(R, s1, u1), v = tx + ty <= 1 ? A.map((q, k) => q + (C[k]! - q) * tx + (B[k]! - q) * ty) : E.map((q, k) => q + (B[k]! - q) * (1 - tx) + (C[k]! - q) * (1 - ty));
    worst = Math.max(worst, Math.abs((v[0]! + m.ox - b.p.x) * b.up.x + (v[1]! - b.p.y) * b.up.y + (v[2]! + m.oz - b.p.z) * b.up.z));
  } expect(seen).toBeGreaterThan(40); expect(tallest).toBeGreaterThan(3); expect(worst).toBeLessThan(most);
});
