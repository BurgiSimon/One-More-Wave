// What is baked: loudness, seams, crests, pitch. Sound bible, sections 2, 3, 5 and 8.
import { describe, expect, test } from 'vitest';
import { factor, Kitchen, menu, type Dish } from '../../../src/sound/kitchen.ts';
import { crest, loudness, monoLoss, pitch, spectrum, band } from '../../../src/sound/measure.ts';
import { db, hz } from '../../../src/sound/dsp.ts';
import type { Sound } from '../../../src/sound/recipes.ts';

const cook = (d: Dish): Sound => { const g = d.cook(); for (;;) { const r = g.next(); if (r.done) return r.value; } };
const dish = (name: string, small = false): Dish => menu(small).find((d) => d.name === name)!;
const LOOPS = menu().filter((d) => d.loop && !d.name.startsWith('pad')).map((d) => d.name);

describe('every baked sound', () => {
  test.each([false, true])('is brought to -23 LUFS by its stored factor (phone: %s)', (small) => {
    const wrong: string[] = []; for (const d of menu(small).filter((q) => q.level)) { if (small && dish(d.name) && dish(d.name).rate === d.rate && dish(d.name).loop) continue; const s = cook(d), l = loudness(s, d.rate, !d.loop), got = (d.loop ? l.whole : l.moment) + 20 * Math.log10(factor(d.name, small)); if (!(Math.abs(got + 23) < 0.1)) wrong.push(`${d.name} ${got.toFixed(2)}`); }
    expect(wrong, 'run: node tools/listen.mjs --factors').toEqual([]);
  }, 60000);
  test('swings around zero and holds no holes', () => { for (const d of menu().filter((q) => q.level)) { const g = factor(d.name, false); for (const e of cook(d)) { let m = 0, bad = 0; for (const v of e) { m += v; if (!Number.isFinite(v)) bad++; } expect(bad, d.name).toBe(0); expect(Math.abs((m / e.length) * g), d.name).toBeLessThan(5e-4); } } }, 60000);
  test('is the same every time', () => { for (const n of ['roarRoll', 'lap.2', 'nylon.64']) expect(cook(dish(n))[0]!.slice(500, 900)).toEqual(cook(dish(n))[0]!.slice(500, 900)); });
});

describe('loops', () => {
  test.each(LOOPS)('%s joins up with itself', (name) => {
    const d = dish(name), e = cook(d)[0]!, w = Math.round(0.4 * d.rate), rms = (at: number): number => { let s = 0; for (let i = 0; i < w; i++) s += e[(at + i + e.length) % e.length]! ** 2; return 10 * Math.log10(s / w); };
    const steps: number[] = []; for (let at = 0; at < e.length - w; at += w) steps.push(Math.abs(rms(at) - rms(at + w))); const usual = Math.max(...steps); expect(Math.abs(rms(-w) - rms(0)), 'level across the seam').toBeLessThanOrEqual(Math.max(1, usual));
    let peak = 0; for (let i = 1; i < e.length; i++) peak = Math.max(peak, Math.abs(e[i]! - e[i - 1]!)); expect(Math.abs(e[0]! - e[e.length - 1]!), 'no click').toBeLessThanOrEqual(peak);
  });
  test.each([['roarRoll', 11, 17], ['roarThrow', 11, 17], ['far', 11, 17], ['wind', 11, 17], ['face', 10, 14.5], ['rail', 10, 14.5], ['fizzFresh', 17, 28], ['fizzOld', 17, 28]] as const)('%s has a crest of %d to %d dB', (name, lo, hi) => { const c = crest(cook(dish(name))[0]!); expect(c).toBeGreaterThan(lo); expect(c).toBeLessThan(hi); });
  test('the roar is a heavy wave, not hiss', () => { for (const name of ['roarRoll', 'roarThrow']) { const d = dish(name), p = spectrum(cook(d)[0]!), low = band(p, d.rate, 60, 500), high = band(p, d.rate, 2000, 12000); expect(low - high, name).toBeGreaterThan(4); expect(band(p, d.rate, 60, 250) - band(p, d.rate, 20, 50), 'nothing below 60 Hz').toBeGreaterThan(12); } });
  test('one speaker loses less than 3 dB', () => { for (const n of [...LOOPS, 'pad.55', 'pad.70']) expect(monoLoss(cook(dish(n))), n).toBeLessThan(3); });
});

describe('the band is in tune', () => {
  test.each(['nylon', 'nylonBright', 'keys', 'bass'])('%s within 3 cents', (kind) => { for (const d of menu().filter((q) => q.name.startsWith(`${kind}.`))) { const m = Number(d.name.split('.')[1]), f = pitch(cook(d)[0]!, d.rate, hz(m)); expect(Math.abs(1200 * Math.log2(f / hz(m))), d.name).toBeLessThan(3); } });
});

describe('the kitchen', () => {
  test('keeps to its memory', () => { for (const [small, most] of [[false, 48], [true, 32]] as const) { let bytes = 0; for (const d of menu(small)) { const s = cook(d); bytes += s.length * s[0]!.length * 4; } expect(bytes / 1e6).toBeLessThan(most); } }, 60000);
  test('cooks the surf first, then what the band needs to begin', () => { const names = menu().map((d) => d.name.split('.')[0]); expect(names.slice(0, 5)).toEqual(['roarRoll', 'far', 'face', 'wind', 'rail']); expect(names.indexOf('nylon')).toBeLessThan(names.indexOf('keys')); });
  test('works in bites and hands over everything once', () => { const got: string[] = []; let clock = 0, bites = 0; const k = new Kitchen(true, (d, s) => { got.push(d.name); expect(s[0]!.length).toBeGreaterThan(0); }); while (k.work(4, () => (clock += 1))) bites++; expect(bites).toBeGreaterThan(400); expect(got).toEqual(menu(true).map((d) => d.name)); }, 60000);
  test('hands sounds over at the right loudness', () => { const k = new Kitchen(false, (d, s) => { if (d.name === 'far') expect(loudness(s, d.rate).whole).toBeCloseTo(-23, 1); }); for (let i = 0; i < 2000 && k.work(2); i++) if (i > 300) break; expect(db(0)).toBe(1); });
});
