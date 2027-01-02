// The water from close by and from behind: what looked broken there (production/qa/playtests, 2026-12-30: newcomer 3, 4, 5, 8, 9, 13, phone 3, 11, 12, skilled 4, 10, 12) stays whole.
import { describe, expect, test } from 'vitest';
import { Vector2 } from 'three';
import { smooth } from '../../../src/core/math.ts';
import { FITS, ROUND, VEIL_FRAGMENT } from '../../../src/gfx/spray/veil.ts';
import { landed } from '../../../src/gfx/spray/wave.ts';
import { dry, FRAGMENT, HITS, LUMPY, Water } from '../../../src/gfx/water.ts';
import type { Board } from '../../../src/ride/board.ts';
import { bears, boil, CALM, LUMPS, UNDER } from '../../../src/sea/boil.ts';
import type { Sea } from '../../../src/sea/sea.ts';

const TOOLS = { hits: (fall: number, amp: number): number => fall + (smooth(0.62, 1, fall) - fall) * smooth(1.2, 2.6, amp), smoothstep: smooth, max: Math.max, min: Math.min, abs: Math.abs, mix: (a: number, b: number, k: number): number => a + (b - a) * k, noise: (): number => 0.5, vec2: (): number => 0, wave0: (): number => 1, landed };
/** Runs lines of the paint, from the first `from` to the end of the line that holds `to`, and gives back `want`. */
function paint(from: string, to: string, want: string, given: Record<string, unknown>): number {
  const a = FRAGMENT.indexOf(from), text = FRAGMENT.slice(a, FRAGMENT.indexOf('\n', FRAGMENT.indexOf(to, a))), all = { ...TOOLS, ...given }; expect(a, from).toBeGreaterThan(0);
  return (new Function(...Object.keys(all), `${text.replace(/\bfloat /g, 'let ')}\nreturn ${want};`) as (...v: unknown[]) => number)(...Object.values(all));
}

test('on a giant, and for the eye in a tube, no white water stands where the sheet comes down before it is nearly there; a wave of usual size keeps its own', () => {
  const f = new Function(...Object.keys(TOOLS).slice(1), 'fall', 'amp', 'inner', 'ends', HITS.slice(HITS.indexOf('{') + 1, HITS.lastIndexOf('}'))) as (...v: unknown[]) => number, hits = (fall: number, amp: number, inner = 0, ends = 0): number => f(...Object.values(TOOLS).slice(1), fall, amp, inner, ends);
  for (let fall = 0; fall <= 1; fall += 0.1) { expect(hits(fall, 1.2)).toBeCloseTo(fall, 9); expect(hits(fall, 3)).toBeLessThanOrEqual(fall + 1e-9); expect(hits(fall, 2)).toBeCloseTo(TOOLS.hits(fall, 2), 9); expect(hits(fall, 1, 1)).toBeCloseTo(smooth(0.8, 1, fall), 9); expect(hits(fall, 3, 1)).toBeCloseTo(smooth(0.8, 1, fall), 9); expect(hits(fall, 1, 1, 1)).toBeGreaterThanOrEqual(hits(fall, 1, 1)); } expect(hits(0.6, 3)).toBe(0); expect(hits(1, 3)).toBe(1);
});

describe('behind a breaking wave', () => {
  const at = (r: number, want: string): number => paint('float huge =', 'drape =', want, { amp: 1.4, r, phase: 4.1, W: { z: 0.9 } });
  test('haze, tongues and the warm light of the tube end where the thrown sheet goes over into the top of the wave', () => {
    for (const r of [20, 25, 40]) { expect(at(r, 'drape')).toBe(0); expect(at(r, 'cave')).toBe(0); } expect(at(8, 'drape')).toBe(1); expect(at(8, 'cave')).toBe(1);
    const haze = (r: number): number => { const text = /haze = (max\(.*?\* \.45 \* \(1\. - inside1\) \* hit \/ max\(fall, \.01\)\));/.exec(FRAGMENT)![1]!; return (new Function(...Object.keys(TOOLS), 'r', 'drape', 'up', 'inside1', 'fall', 'hit', `return ${text};`) as (...v: unknown[]) => number)(...Object.values(TOOLS), r, at(r, 'drape'), 0, 0, 1, 1); };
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

describe('the water that washes over her deck', () => {
  /** Her board on a wall tilted by `tilt`, its nose turned by `turn` on it, and an eye 6 m away: `round` the board from its nose over its right rail, `high` over the plane it lies in. */
  const at = (round: number, high: number, more: object, turn = 0.7, tilt = 0.6): number => {
    const u = { x: 0, y: Math.cos(tilt), z: -Math.sin(tilt) }, a = { x: 1, y: 0, z: 0 }, c = { x: 0, y: Math.sin(tilt), z: Math.cos(tilt) }, on = (k: number): { x: number; y: number; z: number } => ({ x: a.x * Math.cos(k) + c.x * Math.sin(k), y: a.y * Math.cos(k) + c.y * Math.sin(k), z: a.z * Math.cos(k) + c.z * Math.sin(k) });
    const p = { x: 40, y: 2, z: -7 }, n = on(turn), w = on(turn + round), h = Math.cos(high) * 6, v = Math.sin(high) * 6; return dry({ mode: 'ride', speed: 9, rail: 0, railSide: 1, nose: n, up: u, p, ...more } as unknown as Board, { x: p.x + w.x * h + u.x * v, y: p.y + w.y * h + u.y * v, z: p.z + w.z * h + u.z * v });
  }, RIGHT = Math.PI / 2, BEHIND = Math.PI;
  test('steps back behind the board from every side while it lies flat, and only while it runs and the eye sees the deck', () => {
    for (let k = 0; k < 12; k++) for (const turn of [0, 1, 3, 5]) expect(at((k * Math.PI) / 6, 0.25, { rail: 0.5 }, turn)).toBeCloseTo(1, 5);
    expect(at(RIGHT, 0, {})).toBe(0); expect(at(RIGHT, -0.3, {})).toBe(0); expect(at(RIGHT, 0.25, { speed: 2 })).toBe(0); for (const mode of ['air', 'under']) expect(at(RIGHT, 0.25, { mode })).toBe(0);
  });
  test('in the hardest turn the deck stays whole for an eye on the side of the rail that goes down; from behind and from the raised side the water hides the fins', () => {
    for (const railSide of [1, -1]) for (const turn of [0, 1, 3, 5]) { const low = -railSide * RIGHT, hard = { rail: 1, railSide };
      for (const k of [-0.9, -0.4, 0, 0.4, 0.9]) expect(at(low + k, 0.22, hard, turn)).toBeCloseTo(1, 5);
      for (const k of [-1.2, 0, 1.2]) expect(at(-low + k, 0.22, hard, turn)).toBe(0); expect(at(BEHIND, 0.3, hard, turn)).toBe(0); }
  });
});

test('the spray of a long crest far away is not one tuft stamped side by side: its pictures repeat together only after the whole round', () => {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a), fits = Object.values(FITS.far); for (const a of fits) { expect(Number.isInteger(a)).toBe(true); expect(VEIL_FRAGMENT).toContain(`x * (afar ? ${(a / ROUND).toFixed(8)}`); for (const b of fits) if (a !== b) expect(gcd(a, b)).toBe(1); }
  expect(VEIL_FRAGMENT).not.toMatch(/vec2\(x \//);
});
