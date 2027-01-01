// The colour of the disc (src/gfx/sky.ts): art bible section 4, decision 39. The rule is the shader's own; around it the sky and the last pass as they are written in the art bible, without the soft light.
import { describe, expect, it } from 'vitest';
import type { Color } from 'three';
import { clamp01, lerp, smooth } from '../../../src/core/math.ts';
import { SUN } from '../../../src/gfx/sky.ts';
import { Light } from '../../../src/light/light.ts';

type Rgb = { r: number; g: number; b: number }; const each = (f: (k: 'r' | 'g' | 'b') => number): Rgb => ({ r: f('r'), g: f('g'), b: f('b') });
const rule = new Function('sun', 'sky', 'edge', 'smoothstep', `const max = Math.max, seen = {}; let pale; ${SUN} return { seen, pale };`) as (sun: Color, sky: Rgb, edge: number, s: typeof smooth) => { seen: Rgb; pale: number };
/** The sky so many degrees beside the sun. */
const sky = (l: Light, off: number): Rgb => { const e = Math.max(0, l.sunUp), shine = l.power * (0.14 * Math.exp(-off / 24) + 0.16 * Math.exp(-off / 9) + 0.35 * Math.exp(-off / 2.6)); return each((k) => lerp(lerp(l.c.near[k], l.c.mid[k], smooth(0, 1, (e / 13) ** 0.8)), l.c.zenith[k], smooth(9, 50, e)) + l.c.sun[k] * shine); };
/** What the last pass makes of a colour, 0 to 255. */
const onScreen = (c: Rgb): Rgb => { const t = each((k) => { const x = c[k] < 0.8 ? c[k] : 0.8 + 0.2 * Math.tanh((c[k] - 0.8) / 0.2); return x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055; }), grey = 0.3 * t.r + 0.55 * t.g + 0.15 * t.b; return each((k) => { const x = Math.max(0, lerp(grey, t[k], 1.07)); return 255 * clamp01(lerp(x, x * x * (3 - 2 * x), 0.16)); }); };
const hue = ({ r, g, b }: Rgb): number => { const most = Math.max(r, g, b), d = most - Math.min(r, g, b) || 1; return (60 * (most === r ? (g - b) / d : most === g ? 2 + (b - r) / d : 4 + (r - g) / d) + 360) % 360; };
/** The disc, from its middle, 0, to its rim, 1. */
const disc = (l: Light, edge = 0): Rgb => { const s = sky(l, 0), { seen, pale } = rule(l.c.disc, s, edge, smooth); return each((k) => lerp(seen[k], l.c.disc[k] * 1.5 + s[k] * 0.5, pale)); };
const LOW = [5.9, 6, 6.1, 6.2, 17.8, 17.9, 18, 18.1, 18.2, 18.3, 18.4, 18.5];

describe('the disc of the sun', () => {
  it.each(LOW)('at %f h it is gold, not lemon', (h) => { const c = onScreen(disc(new Light().at(h))); expect(c.r).toBeGreaterThan(250); expect(hue(c)).toBeGreaterThan(24); expect(hue(c)).toBeLessThan(50); });
  it.each(LOW)('at %f h it melts into the sky at its rim: deeper than in the middle, never darker than what it stands in', (h) => { const l = new Light().at(h), mid = disc(l), rim = disc(l, 1), by = sky(l, 0); expect(rim.g).toBeLessThan(mid.g * 0.95); expect(rim.b).toBeLessThan(mid.b * 0.95); expect(rim.g).toBeGreaterThanOrEqual(by.g); });
  it.each(LOW.filter((h) => h > 7))('at %f h it stands out from the sky beside it', (h) => { const l = new Light().at(h), c = onScreen(disc(l)), by = onScreen(sky(l, 2)); expect(c.g - by.g).toBeGreaterThan(25); });
  it('is the brightest thing in the picture at every hour: the soft light round bright things feeds on it', () => { for (let h = 5.8; h < 18.8; h += 0.1) { const l = new Light().at(h), c = disc(l), by = sky(l, 1.25); expect(c.r, `${h}`).toBeGreaterThan(2); expect(c.r + c.g + c.b, `${h}`).toBeGreaterThan(by.r + by.g + by.b); } });
  it('by day it burns out to white, as it did', () => { for (const h of [7, 9.5, 12, 15, 16, 17]) { const c = onScreen(disc(new Light().at(h))); expect(Math.min(c.r, c.g, c.b)).toBeGreaterThan(245); } });
});
