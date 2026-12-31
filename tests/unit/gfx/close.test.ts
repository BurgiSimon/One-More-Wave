// The water from close by and from behind: what looked broken there (production/qa/playtests, 2026-12-30: newcomer 3, 4, 5, 8, 9, 13, phone 3, 11, 12, skilled 4, 10, 12) stays whole.
import { describe, expect, test } from 'vitest';
import { Vector2 } from 'three';
import { smooth } from '../../../src/core/math.ts';
import { FITS, ROUND, VEIL_FRAGMENT } from '../../../src/gfx/spray/veil.ts';
import { landed } from '../../../src/gfx/spray/wave.ts';
import { FRAGMENT, LUMPY, Water } from '../../../src/gfx/water.ts';
import { bears, boil, CALM, LUMPS, UNDER } from '../../../src/sea/boil.ts';
import type { Sea } from '../../../src/sea/sea.ts';

const TOOLS = { smoothstep: smooth, max: Math.max, min: Math.min, abs: Math.abs, mix: (a: number, b: number, k: number): number => a + (b - a) * k, noise: (): number => 0.5, vec2: (): number => 0, wave0: (): number => 1, landed };
/** Runs lines of the paint, from the first `from` to the end of the line that holds `to`, and gives back `want`. */
function paint(from: string, to: string, want: string, given: Record<string, unknown>): number {
  const a = FRAGMENT.indexOf(from), text = FRAGMENT.slice(a, FRAGMENT.indexOf('\n', FRAGMENT.indexOf(to, a))), all = { ...TOOLS, ...given }; expect(a, from).toBeGreaterThan(0);
  return (new Function(...Object.keys(all), `${text.replace(/\bfloat /g, 'let ')}\nreturn ${want};`) as (...v: unknown[]) => number)(...Object.values(all));
}

describe('behind a breaking wave', () => {
  const at = (r: number, want: string): number => paint('float huge =', 'drape =', want, { amp: 1.4, r, phase: 4.1, W: { z: 0.9 } });
  test('haze, tongues and the warm light of the tube end where the thrown sheet goes over into the top of the wave', () => {
    for (const r of [20, 25, 40]) { expect(at(r, 'drape')).toBe(0); expect(at(r, 'cave')).toBe(0); } expect(at(8, 'drape')).toBe(1); expect(at(8, 'cave')).toBe(1);
    const haze = (r: number): number => { const text = /haze = (max\(.*?\* \.45\));/.exec(FRAGMENT)![1]!; return (new Function(...Object.keys(TOOLS), 'r', 'drape', 'up', `return ${text};`) as (...v: unknown[]) => number)(...Object.values(TOOLS), r, at(r, 'drape'), 0); };
    expect(haze(8)).toBe(1); for (const r of [14, 18, 30]) expect(haze(r)).toBe(0);
  });
  test('the glow falls from the crest to the back without a dark stripe between', () => {
    for (const [phase, hollow] of [[0.8, 0.2], [2.4, 0.8]] as const) { let last = 9, up = 0; for (let s = 0; s < 18; s += 0.25) { const h = smooth(17, 0, s), v = paint('float flung =', 'thin += (1. - top1)', 'thin', { phase, W: { z: hollow }, wave: 1, s, h, d: 0, cave: 0, sheet: 0, far: 0, gust: 0.5, fl: { g: 0.5 }, r0: { b: 0.5 }, vP: { y: 1.4 * h } }); up = Math.max(up, v - last); last = v; } expect(up).toBeLessThan(0.005); }
  });
});

describe('the thrown sheet', () => {
  test('stays down until the white water has closed the tube, and is gone when it has', () => { for (let p = 3.7; p <= 4.45; p += 0.05) expect(landed(p, 0.9)).toBe(1); expect(landed(4.7, 0.9)).toBe(0); });
  test('is torn round the lens, but the top of the wave behind it is not: under that is nothing but sky', () => {
    const much = (r: number): number => { const text = /float much = (.*?);/.exec(FRAGMENT)![1]!; return (new Function(...Object.keys(TOOLS), 'torn', 'uRider', 'r', `return ${text};`) as (...v: unknown[]) => number)(...Object.values(TOOLS), 1, { w: 1 }, r); };
    expect(much(5)).toBe(1); expect(much(12.5)).toBe(0); expect(much(16)).toBe(0); expect(much(-4)).toBe(0);
  });
});

describe('broken water', () => {
  test('has no lump the drawn sheet cannot carry: two points of the finest one to each', () => { const step = 0.28; for (const [many] of LUMPS) expect(1 / many).toBeGreaterThanOrEqual(2 * step); });
  test('is drawn from the list she stands on', () => { for (const [many, share] of LUMPS) { expect(LUMPY).toContain(`noised(q * ${many.toFixed(4)}`); expect(LUMPY).toContain(`* ${share.toFixed(4)};`); } });
  test('bears a board over its lumps, at its middle and most of the way at its ends, and never leaps', () => {
    let step = 0; for (let i = 0; i < 3000; i++) { const x = i * 1.37 - 900, z = i * 0.73 + 40, t = i / 60, a = i * 0.7, c = Math.cos(a), s = Math.sin(a), high = bears(x, z, c, s, t); expect(high).toBeGreaterThanOrEqual(boil(x, z, t)); expect(high).toBeGreaterThanOrEqual(0.65 * boil(x + c * 0.8, z + s * 0.8, t)); step = Math.max(step, Math.abs(bears(x, z, c, s, t + 1 / 60) - high)); }
    expect(step).toBeLessThan(0.06); expect(UNDER).toBeGreaterThan(0); expect(CALM[1]).toBeGreaterThan(CALM[0]);
  });
  test('lies down under her board to where it is borne, and comes up again when she has left', () => {
    const level = new Vector2(), self = { u: { uBears: { value: level } }, t: 0 }, sea = { t: 1 / 60 } as Sea, tell = (much: number): void => { for (let i = 0; i < 90; i++) Water.prototype.bear.call(self as unknown as Water, sea, 10, 20, 1, 0, much); };
    tell(1); expect(level.y).toBeGreaterThan(0.99); expect(level.x).toBeCloseTo(bears(10, 20, 1, 0, sea.t) - UNDER, 5); tell(0); expect(level.y).toBeLessThan(0.01);
  });
});

test('the spray of a long crest far away is not one tuft stamped side by side: its pictures repeat together only after the whole round', () => {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a), fits = Object.values(FITS.far); for (const a of fits) { expect(Number.isInteger(a)).toBe(true); expect(VEIL_FRAGMENT).toContain(`x * (afar ? ${(a / ROUND).toFixed(8)}`); for (const b of fits) if (a !== b) expect(gcd(a, b)).toBe(1); }
  expect(VEIL_FRAGMENT).not.toMatch(/vec2\(x \//);
});
