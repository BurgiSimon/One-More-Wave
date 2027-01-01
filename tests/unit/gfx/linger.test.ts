// What lingers of the old picture (src/gfx/linger.ts): art bible section 2, accessibility-requirements.md row 2. The rules are the shader's own; the passes are watched on a renderer that only writes them down.
import { describe, expect, it } from 'vitest';
import type { WebGLRenderer } from 'three';
import LENS from '../../../data/lens.json' with { type: 'json' };
import { KEEPS, Linger, SHOWS } from '../../../src/gfx/linger.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { Lens } from '../../../src/lens/lens.ts';

const keeps = new Function('kept', 'blurred', 'fresh', `${KEEPS} return kept;`) as (kept: number, blurred: number, fresh: number) => number;
const shows = new Function('lines', 'kept', 'blurred', 'fresh', `const max = Math.max; ${SHOWS} return lines;`) as (lines: number, kept: number, blurred: number, fresh: number) => number;
const WIDE = 720, CELL = 24, N = WIDE / CELL, at = (a: readonly number[], x: number): number => { const u = Math.min(N - 1, Math.max(0, (x + 0.5) / CELL - 0.5)), i = Math.min(N - 2, Math.floor(u)); return a[i]! + (a[i + 1]! - a[i]!) * (u - i); };
/** One line of a picture, as coarse as the grid: each cell with half of its neighbours. */
const blur = (line: readonly number[]): number[] => Array.from({ length: N }, (_, c) => { let sum = 0, all = 0; for (let x = (c - 0.5) * CELL; x < (c + 1.5) * CELL; x++) { const w = 1 - Math.abs(x + 0.5 - (c + 0.5) * CELL) / CELL; sum += w * line[Math.min(WIDE - 1, Math.max(0, x))]!; all += w; } return sum / all; });
/** Shows a film of lines through a wet lens; the first of them still stood in the dry one. */
const through = (film: readonly number[][], fresh: number): number[][] => { let kept = blur(film[0]!); return film.map((line, i) => { if (!i) return line; const b = blur(line); kept = b.map((v, c) => keeps(kept[c]!, v, fresh)); return line.map((v, x) => shows(v, at(kept, x), at(b, x), fresh)); }); };
/** Places where the line jumps from one pixel to the next: outlines. */
const outlines = (line: readonly number[]): number => line.filter((v, x) => x > 0 && Math.abs(v - line[x - 1]!) > 0.06).length;
const wet = (fps: number): number => { const l = new Lens(); l.shut = 1; return l.comes(1 / fps); };

describe('what lingers of the old picture', () => {
  it.each([30, 60, 120])('she stands in the picture once, however fast she crosses it, at %i pictures a second', (fps) => {
    const film = Array.from({ length: fps / 2 }, (_, i) => Array.from({ length: WIDE }, (_, x) => (Math.abs(x - 200 - (i * 900) / fps) < 35 ? 0.9 : 0.35))), seen = through(film, wet(fps));
    for (const line of seen) expect(outlines(line)).toBe(2);
    const old = film.reduce<number[][]>((all, line, i) => [...all, i ? line.map((v, x) => all[i - 1]![x]! + (v - all[i - 1]![x]!) * wet(fps)) : line], []); expect(outlines(old[6]!)).toBeGreaterThan(5); // as it was: one sharp picture over the other
  });
  it('but the light lingers: a sheet that covers all at once has come through by half after .04 s, and is there after a quarter of a second', () => {
    for (const fps of [30, 60, 120]) { const seen = through([new Array<number>(WIDE).fill(0.3), ...Array.from({ length: fps }, () => new Array<number>(WIDE).fill(0.8))], wet(fps)), near = (s: number): number => (seen[Math.round(s * fps)]![WIDE / 2]! - 0.3) / 0.5; expect(near(1 / 30)).toBeGreaterThan(0.35); expect(near(1 / 30)).toBeLessThan(0.5); expect(near(0.25)).toBeGreaterThan(0.97); }
  });
  it('a picture that stands still is as sharp as ever where it is fine, and nothing of it is lost', () => {
    const line = Array.from({ length: WIDE }, (_, x) => 0.5 + 0.2 * (Math.floor(x / 3) % 2 ? 1 : -1)), last = through(new Array<number[]>(60).fill(line), wet(60)).at(-1)!, swing = Math.max(...last.slice(100, 600)) - Math.min(...last.slice(100, 600)); expect(swing).toBeGreaterThan(0.4 * LENS.wet.lines - 0.01); expect(last.reduce((a, b) => a + b) / WIDE).toBeCloseTo(0.5, 2);
  });
});

describe('when it begins', () => {
  const run = (fresh: readonly number[]): string[] => { const told: string[] = []; let to = ''; const names = new Map<unknown, string>(), r = { setRenderTarget: (t: unknown) => { to = t ? (names.get(t) ?? names.set(t, `t${names.size}`).get(t)!) : 'screen'; }, render: () => { told.push(to); } } as unknown as WebGLRenderer, l = new Linger(new Shared(), 'vec3 shown(vec2 uv) { return vec3(0.); }', {}); l.resize(640, 360); for (const f of fresh) { told.push('|'); l.before(r, f); told.push('scene'); l.step(r); } return told.join(' ').split('| ').slice(1).map((s) => s.trim()); };
  it('takes the old picture before the new one is drawn over it, in the very picture the wall comes down in', () => {
    const [first, dry, wall, next, after, again] = run([1, 1, 0.3, 0.3, 1, 0.3]); expect(first!.split(' ')[0]).toBe('scene'); expect(dry).toBe('scene'); expect(wall).toMatch(/^t\d scene t\d t\d$/); expect(next).toMatch(/^scene t\d t\d$/); expect(after).toBe('scene'); expect(again).toMatch(/^t\d scene t\d t\d$/);
  });
  it('makes its shaders with the first picture, not when she falls', () => { expect(run([1])[0]).toMatch(/^scene t\d t\d t\d$/); });
});
