import { describe, expect, test } from 'vitest';
import { nameAtStart, placeName, type NameLook, type NamePlace } from '../../../src/ui/name.ts';

const RAD = Math.PI / 180, look = (aspect: number, fov = 40): NameLook => ({ aspect, fov: fov * RAD, pitch: 4 * RAD, down: 3.5 }), high = (l: NameLook): number => 2 * Math.tan(l.fov / 2);
/** The ink of the name in shares of the picture, from bottom left. */
const box = (l: NameLook, p: NamePlace): { left: number; right: number; top: number } => { const h = high(l); return { left: 0.5 + p.x / (h * l.aspect), right: 0.5 + (p.x + p.wide * p.em) / (h * l.aspect), top: 0.5 + (p.y + (p.words[0]![1] + 0.766) * p.em) / h }; };
const WIDE = [4 / 3, 1.5, 16 / 9, 2.17, 2.4], TALL = [390 / 844, 0.6, 0.75];

describe('the name stays whole in the picture', () => {
  test.each([...WIDE, ...TALL])('at %f to 1, wherever the light stands', (aspect) => { const l = look(aspect, aspect < 0.9 ? 52 : 40), h = high(l); for (let x = -0.7; x <= 0.7; x += 0.1) for (let y = -0.1; y <= 0.6; y += 0.05) for (const disc of [{ x: x * h * aspect, y: y * h }, null]) { const b = box(l, placeName(l, disc)); expect(b.left).toBeGreaterThan(0.02); expect(b.right).toBeLessThan(0.98); expect(b.top).toBeLessThan(0.96); } });
  test('its size gives way by about a quarter at most', () => { const l = look(16 / 9), h = high(l), usual = placeName(l, null).em; for (let x = -0.5; x < 0.5; x += 0.05) for (let y = 0; y < 0.6; y += 0.02) { const { em } = placeName(l, { x: x * h * l.aspect, y: y * h }); expect(em / usual).toBeGreaterThan(0.75); expect(em / usual).toBeLessThan(1.23); } });
});
test('at gold the light stands inside the O', () => { const l = look(16 / 9), usual = placeName(l, null), disc = { x: usual.x + 1.2 * usual.em, y: usual.y + 1.2 * usual.em }, p = placeName(l, disc); expect(p.lit).toBe(true); expect((disc.x - p.x) / p.em).toBeCloseTo(0.414 - 0.031, 2); expect((disc.y - p.y) / p.em - p.words[0]![1]).toBeCloseTo(0.375, 1); });
test('on the first evening the sun stands in the middle of the O', () => {
  // the ghost's wave turns the title's lens 10.5 degrees from its usual place, which is the same as moving the sun
  const up = 8.8 * RAD, off = -15.5 * RAD, pitch = 4 * RAD, aspect = 16 / 9, n = nameAtStart(aspect, 86.5 * RAD, up), high = 2 * Math.tan(19 * RAD), f = Math.cos(up) * Math.cos(pitch) * Math.cos(off) + Math.sin(up) * Math.sin(pitch);
  const x = 0.5 + (Math.cos(up) * Math.sin(off)) / f / high / aspect, y = 0.5 - (Math.sin(up) * Math.cos(pitch) - Math.cos(up) * Math.sin(pitch) * Math.cos(off)) / f / high, O = n.words[0]!;
  expect(Math.abs(O.x + (0.414 * n.em) / aspect - x) * aspect).toBeLessThan(0.05 * n.em); expect(Math.abs(O.baseline - 0.375 * n.em - y)).toBeLessThan(0.12 * n.em);
});
test('half an hour later the light is still in the O', () => { const sun = 6.3 * RAD, n = nameAtStart(16 / 9, 76 * RAD, sun), usual = nameAtStart(16 / 9, 76 * RAD, 20 * RAD), h = 2 * Math.tan(19 * RAD), y = 0.5 - Math.tan(sun - 4 * RAD) / h; expect(n.words[2]!.x).toBeCloseTo(n.words[0]!.x, 1); expect(n.em).toBeLessThan(usual.em); const off = Math.abs(n.words[0]!.baseline - 0.375 * n.em - y) / n.em; expect(off + 0.17 - 0.31).toBeLessThan(0.17 / 2); }); // the opening is .31 em half high, the disc .17: at most a quarter of its height is behind the letter
test('a low light keeps its place before "Wave"', () => { const l = look(16 / 9), usual = placeName(l, null), p = placeName(l, { x: usual.x + 1.2 * usual.em, y: usual.y + 0.4 * usual.em }); expect(p.words[2]![0]).toBeGreaterThan(0.7); expect(placeName(l, null).words[2]![0]).toBeCloseTo(0); });
test('without a light in reach it takes the free half', () => { const l = look(16 / 9), left = box(l, placeName(l, null, -1)), right = box(l, placeName(l, null, 1)); expect(left.left).toBeCloseTo(0.045, 2); expect(right.right).toBeCloseTo(0.955, 2); });
test('upright: three lines, the longest 84% wide', () => { for (const aspect of [390 / 844, 0.5]) { const l = look(aspect, 52), p = placeName(l, null), b = box(l, p); expect(new Set(p.words.map((w) => w[1])).size).toBe(3); expect(b.right - b.left).toBeCloseTo(0.84, 2); expect((b.left + b.right) / 2).toBeCloseTo(0.5, 2); } });
test('the first page can put the same name in the same place', () => { for (const aspect of [16 / 9, 390 / 844]) { const n = nameAtStart(aspect); expect(n.words.map((w) => w.text)).toEqual(['One', 'More', 'Wave']); for (const w of n.words) { expect(w.x).toBeGreaterThan(0); expect(w.x).toBeLessThan(1); expect(w.baseline).toBeGreaterThan(0.1); expect(w.baseline).toBeLessThan(0.8); } expect(n.em).toBeGreaterThan(0.1); } });
