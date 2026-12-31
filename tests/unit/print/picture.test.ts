// The day as a picture: design/gdd/beach-and-print.md, rule 6, formulas 3 and 4, criteria 3, 5, 6.
import { describe, expect, test } from 'vitest';
import { contrast, hoursLine, inkAt, PAPER, span, wordAt, type Rgb } from '../../../src/print/hours.ts';
import { altText, fileName, paint } from '../../../src/print/paint.ts';
import { PRINT_H, PRINT_W, type DayPrint, type RideLine } from '../../../src/print/print.ts';
import { FALL, flagsOf, pack, type Sample } from '../../../src/print/samples.ts';
import { dayScale, lineWidth, outline, rideShapes, scaleFor } from '../../../src/print/shapes.ts';
import days from '../../../dev/print.days.json' with { type: 'json' };

/** 12 s along at 9 m/s: a tube from 2 to 5 s, a leap with a full turn from 7 to 8.4 s, a fall at the end. */
const scripted = (way = 1): RideLine => { const list = Array.from({ length: 61 }, (_, i): Sample => { const t = i / 5; return { a: 9 * t, h: 2.4 + 1.8 * Math.sin(t * 1.3), lip: 5.2, rail: 0.3 + 0.3 * Math.sin(t), hour: 17.3, flags: flagsOf(t >= 2 && t <= 5, t >= 7 && t <= 8.4, t >= 7.8 && t <= 8.4 ? 1 : 0) | (i === 60 ? FALL : 0) }; }); return { way, n: list.length, data: pack(list) }; };
const dayOf = (rides: RideLine[], to = 18): DayPrint => ({ id: 'x', date: '2026-12-30', place: 'Gull Island', from: 17, to, rides });

describe('one ride', () => {
  test('a tube, a leap with a full turn and a fall draw one almond, one arc with one ring, three dots', () => { const day = dayOf([scripted()]), s = rideShapes(day.rides[0]!, 0, dayScale(day)); expect(s.tubes).toHaveLength(1); expect(s.airs).toHaveLength(1); expect(s.airs[0]!.rings).toHaveLength(1); expect(s.dots.map((d) => d.r)).toEqual([6, 5, 4]); expect(s.waves).toHaveLength(1); expect(s.strokes.filter((k) => k.bare)).toHaveLength(1); expect(s.strokes.filter((k) => !k.bare).length).toBeGreaterThanOrEqual(3); });
  test('the almond is 2.8 m tall, or 34 px at least', () => { const day = dayOf([scripted()]), scale = dayScale(day), ys = rideShapes(day.rides[0]!, 0, scale).tubes[0]!.outer.map((p) => p[1]), tall = Math.max(...ys) - Math.min(...ys); expect(tall).toBeGreaterThan(Math.max(34, 2.4 * scale.sy)); expect(tall).toBeLessThan(3.6 * scale.sy); });
  test('runs left to right to her right, and the other way to her left', () => { const day = dayOf([scripted(1), scripted(-1)]), sc = dayScale(day), [r, l] = day.rides.map((q, i) => rideShapes(q, i, sc)); expect(r!.x1).toBeGreaterThan(r!.x0); expect(l!.x1).toBeLessThan(l!.x0); expect(r!.dots[0]!.x).toBeGreaterThan(r!.x1); expect(l!.dots[0]!.x).toBeLessThan(l!.x1); });
  test('half a ride is half as long and ends in no dots yet', () => { const day = dayOf([scripted()]), sc = dayScale(day), whole = rideShapes(day.rides[0]!, 0, sc), half = rideShapes(day.rides[0]!, 0, sc, 0.5), far = (s: typeof whole): number => Math.max(...s.strokes.flatMap((k) => k.dabs.map((d) => d[0]))); expect(half.dots).toHaveLength(0); expect(far(half)).toBeLessThan(far(whole) - 300); expect(half.swell).toEqual(whole.swell); });
  test('a ride that ends where it began can be drawn', () => { const line: RideLine = { way: 1, n: 3, data: pack([40, 0, 40].map((a): Sample => ({ a, h: 2, lip: 4, rail: 0.2, hour: 17.3, flags: 0 }))) }; expect(rideShapes(line, 0, dayScale(dayOf([line]))).strokes.length).toBeGreaterThan(0); });
  test('a hard rail draws a thick line', () => { expect(lineWidth(0.1, 31.9)).toBeCloseTo(4, 0); expect(lineWidth(1, 31.9)).toBeCloseTo(18.8, 1); expect(lineWidth(1, 90)).toBe(22); });
});
test('the scale fits the longest ride and every row', () => { const s = scaleFor(6, 282); expect(s.sx).toBeCloseTo(5.32, 2); expect(s.row).toBeCloseTo(266.7, 1); expect(s.sy).toBeCloseTo(31.9, 1); expect(scaleFor(1, 20).sx).toBe(12); expect(scaleFor(1, 20).row).toBe(620); });

describe('the whole sheet', () => {
  test.each(['1', '6', '18', '24'])('%s rides keep 60 px from the edge of the paper', (k) => {
    const day = (days as unknown as Record<string, DayPrint>)[k]!, sc = dayScale(day); expect(day.rides).toHaveLength(Number(k)); let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0; const see = (x: number, y: number, r = 0): void => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
    day.rides.forEach((r, i) => { const s = rideShapes(r, i, sc); for (const w of [...s.waves, ...s.tubes.map((t) => t.outer), s.swell]) for (const [x, y] of w) see(x, y); for (const q of s.strokes) for (const [x, y] of outline(q.dabs)) see(x, y); for (const a of s.airs) { for (const [x, y] of a.path) see(x, y, a.wide / 2); for (const q of a.rings) see(q.x, q.y, q.r); } for (const d of s.dots) see(d.x, d.y, d.r); });
    expect(x0).toBeGreaterThanOrEqual(60); expect(x1).toBeLessThanOrEqual(PRINT_W - 60); expect(y0).toBeGreaterThanOrEqual(60); expect(y1).toBeLessThanOrEqual(2128); // the words begin below
  });
  test('the words are set as designed, readable on a phone', () => {
    const texts: { t: string; font: string; ink: string; x: number; y: number }[] = [], noop = (): void => {}, state: Record<string, unknown> = { fillText(t: string, x: number, y: number) { texts.push({ t, font: String(state.font), ink: String(state.fillStyle), x, y }); }, createLinearGradient: () => ({ addColorStop: noop }), createPattern: () => null }; (globalThis as Record<string, unknown>).OffscreenCanvas ??= class { getContext(): null { return null; } };
    const ctx = new Proxy(state, { get: (o, k) => (k in o ? o[k as string] : noop), set: (o, k, v) => { o[k as string] = v; return true; } }) as unknown as CanvasRenderingContext2D; paint(ctx, dayOf([scripted()], 21)); expect(texts.map((t) => t.t)).toEqual(['Gull Island', 'From gold into night', 'One More Wave']); expect(texts.map((t) => t.y)).toEqual([2200, 2322, 2200]); for (const t of texts) { expect((parseFloat(t.font) * 0.69 * 360) / PRINT_W, t.t).toBeGreaterThanOrEqual(14); expect(contrast(t.ink.match(/\d+/g)!.map(Number) as unknown as Rgb, PAPER), t.t).toBeGreaterThanOrEqual(4.5); } expect(PRINT_H - 2322).toBeGreaterThanOrEqual(60);
  });
});

describe('hours', () => {
  test('every line colour stands 3:1 or more on the paper', () => { let least = 99; for (let h = 0; h < 24; h += 0.05) least = Math.min(least, contrast(inkAt(h), PAPER)); expect(least).toBeGreaterThanOrEqual(3); });
  test('have their words', () => { expect([3, 5, 7.5, 11, 14, 16.5, 18.2, 19, 20.5, 23.9].map(wordAt)).toEqual(['night', 'dawn', 'morning', 'noon', 'afternoon', 'gold', 'sunset', 'dusk', 'night', 'night']); expect(hoursLine(17, 22)).toBe('From gold into night'); expect(hoursLine(17, 18)).toBe('Gold'); expect(span(17, 22)).toBe('from gold into night'); });
  test('the print has a name and a sentence', () => { const d = { ...dayOf([scripted()], 21), place: 'Île du Gull' }; expect(fileName(dayOf([]))).toBe('one-more-wave-2026-12-30-gull-island.png'); expect(fileName(d)).toBe('one-more-wave-2026-12-30-ile-du-gull.png'); expect(altText(dayOf([], 21))).toBe('Print of the day: Gull Island, from gold into night.'); });
});
