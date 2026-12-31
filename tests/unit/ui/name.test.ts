import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { GOLD, Host } from '../../../src/game/host.ts';
import { LETTERS, NameWalk, onPage, placeName, WORDS, type NameLook, type NamePlace } from '../../../src/ui/name.ts';
import { SEA } from '../../../src/world/layout.ts';

const RAD = Math.PI / 180, look = (aspect: number, fov = 40): NameLook => ({ aspect, fov: fov * RAD, pitch: 4 * RAD, down: 3.5 }), high = (l: NameLook): number => 2 * Math.tan(l.fov / 2);
/** Middle of the O and height of the capitals, em, as they are drawn. */ const O = { x: 0.384, y: 0.8 + 0.364 }, CAP = 0.742;
/** The ink of the name in shares of the picture, from bottom left. */
const box = (l: NameLook, p: NamePlace): { left: number; right: number; top: number } => { const h = high(l); return { left: 0.5 + p.x / (h * l.aspect), right: 0.5 + (p.x + p.wide * p.em) / (h * l.aspect), top: 0.5 + (p.y + (p.words[0]![1] + CAP) * p.em) / h }; };
const WIDE = [4 / 3, 1.5, 16 / 9, 2.17, 2.4], TALL = [390 / 844, 0.6, 0.75, 1], fov = (aspect: number): number => (aspect < 1.1 ? 60 : 40);

describe('the letters', () => {
  test('every letter of the three words is drawn, and stands to the right of the one before', () => { for (const w of WORDS) { expect(w.at).toHaveLength(w.text.length); for (const c of w.text) expect(LETTERS[c as keyof typeof LETTERS]).toMatch(/^M.*Z$/); w.at.forEach((x, i) => { if (i) expect(x).toBeGreaterThan(w.at[i - 1]! + 0.3); }); expect(w.wide).toBeGreaterThan(w.at.at(-1)!); } });
  test('nothing hangs below the water line but the round letters, and nothing leaves its row', () => { for (const d of Object.values(LETTERS)) { const all = d.match(/-?\d+/g)!.map(Number); expect(Math.max(...all.filter((_, i) => i % 2))).toBeLessThanOrEqual(20); expect(Math.min(...all)).toBeGreaterThan(-800); } });
});
describe('the name stays whole in the picture', () => {
  test.each([...WIDE, ...TALL])('at %f to 1, wherever the light stands', (aspect) => { const l = look(aspect, fov(aspect)), h = high(l); for (let x = -0.7; x <= 0.7; x += 0.1) for (let y = -0.1; y <= 0.6; y += 0.05) for (const disc of [{ x: x * h * aspect, y: y * h }, null]) { const b = box(l, placeName(l, disc)); expect(b.left).toBeGreaterThan(0.02); expect(b.right).toBeLessThan(0.98); expect(b.top).toBeLessThan(0.96); } });
  test('its size gives way by about a quarter at most', () => { const l = look(16 / 9), h = high(l), usual = placeName(l, null).em; for (let x = -0.5; x < 0.5; x += 0.05) for (let y = 0; y < 0.6; y += 0.02) { const { em } = placeName(l, { x: x * h * l.aspect, y: y * h }); expect(em / usual).toBeGreaterThan(0.75); expect(em / usual).toBeLessThan(1.23); } });
  test('it is a fifth of the picture high and half of it wide', () => { const l = look(16 / 9), p = placeName(l, null), b = box(l, p); expect(p.em / high(l)).toBeCloseTo(0.2, 3); expect(b.right - b.left).toBeCloseTo(0.486, 2); });
});
test('at gold the light stands inside the O', () => { const l = look(16 / 9), usual = placeName(l, null), disc = { x: usual.x + 1.2 * usual.em, y: usual.y + O.y * usual.em }, p = placeName(l, disc); expect(p.lit).toBe(true); expect((disc.x - p.x) / p.em).toBeCloseTo(O.x - 0.006, 2); expect((disc.y - p.y) / p.em).toBeCloseTo(O.y, 1); });
test('a low light keeps its place before "Wave"', () => { const l = look(16 / 9), usual = placeName(l, null), p = placeName(l, { x: usual.x + 1.2 * usual.em, y: usual.y + 0.4 * usual.em }); expect(p.words[2]![0]).toBeGreaterThan(0.7); expect(placeName(l, null).words[2]![0]).toBeCloseTo(0, 1); });
test('a light at the left edge is never behind the letters: the name begins after it', () => { const l = look(16 / 9), h = high(l), disc = { x: -0.49 * h * l.aspect, y: 0.2 * h }, p = placeName(l, disc); expect(p.x - disc.x).toBeGreaterThan(0.2 * p.em); });
test('without a light in reach it takes the free half', () => { const l = look(16 / 9), left = box(l, placeName(l, null, -1)), right = box(l, placeName(l, null, 1)); expect(left.left).toBeCloseTo(0.045, 2); expect(right.right).toBeCloseTo(0.955, 2); });
test('it ends where her clear sky begins, on either side', () => { const l = look(16 / 9), full = high(l) * l.aspect; for (const at of [0.62, 0.7, 0.8]) for (const disc of [null, { x: -0.25 * full, y: 0.14 * high(l) }]) { expect(box(l, placeName(l, disc, -1, false, (at - 0.5) * full)).right).toBeLessThanOrEqual(at + 1e-6); expect(box(l, placeName(l, null, 1, false, (0.5 - at) * full)).left).toBeGreaterThanOrEqual(1 - at - 1e-6); } });
test('upright: the same two lines, across the whole picture', () => { for (const aspect of [390 / 844, 0.5]) { const l = look(aspect, 70), p = placeName(l, null), b = box(l, p); expect(new Set(p.words.map((w) => w[1])).size).toBe(2); expect(b.right - b.left).toBeCloseTo(0.952, 2); expect((b.left + b.right) / 2).toBeCloseTo(0.5, 2); } });

/** The title of a first visit, second after second. */
function evening(aspect: number, sec: number, hour = GOLD, calm = false): { clear: number; inO: number; first: number } {
  const g = new Game(SEA, 7), host = new Host(g, { steering: true, rides: 0, keep: () => [], restore() {} }), walk = new NameWalk(), out = { clear: Infinity, inO: 0, first: 0 }; let n = 0; g.lens.aspect = aspect; host.keeper.off = true; if (calm) g.settings.set('lens', 'calm'); host.begin(null, SEA.start); g.clock.hour = hour;
  g.parts.push({ update(m) {
    const p = walk.step(m), l = m.lens, b = m.board, full = 2 * Math.tan((l.fov * RAD) / 2) * aspect, cp = Math.cos(l.pitch), sp = Math.sin(l.pitch), cy = Math.cos(l.yaw), sy = Math.sin(l.yaw), see = (x: number, y: number, z: number): [number, number, number] => { const f = x * cp * cy + y * sp + z * cp * sy; return [(-x * sy + z * cy) / f, (-x * sp * cy + y * cp - z * sp * sy) / f, f]; };
    const [x, y, far] = see(b.p.x - l.eye.x, b.p.y + 0.9 - l.eye.y, b.p.z - l.eye.z), arms = 0.95 / far; // she from hand to hand and from the board to the hat
    WORDS.forEach((w, i) => { const from = p.x + walk.words[i]![0] * p.em, to = from + w.wide * p.em, foot = p.y + walk.words[i]![1] * p.em, side = Math.max(from - x - arms, x - arms - to), up = Math.max(foot - y - 1.05 / far, y - 1 / far - foot - CAP * p.em); out.clear = Math.min(out.clear, Math.max(side, up) / full); });
    const d = m.light.sunUp > m.light.moonUp ? m.light.sunDir : m.light.moonDir, s = see(d.x, d.y, d.z), off = Math.hypot(s[0] - p.x - (walk.words[0]![0] + O.x) * p.em, s[1] - p.y - O.y * p.em) / p.em; if (off < 0.14) out.inO++; if (!n) { out.first = (x - arms - p.x - p.wide * p.em) / full; } n++;
  } }); for (let i = 0; i < sec * 60; i++) { host.drive(1 / 60, () => {}); g.step(1 / 60); } out.inO /= n; return out;
}
describe('while the title is up', () => {
  test.each([4 / 3, 16 / 9, 844 / 390])('at %f to 1 she never stands behind or before a letter', (aspect) => { const e = evening(aspect, 45); expect(e.clear).toBeGreaterThan(0); expect(e.first).toBeGreaterThan(0.052); }); // 50 px of 960
  test.each([390 / 844, 0.6, 0.75, 1, 1.2])('upright and square, at %f to 1, neither', (aspect) => { expect(evening(aspect, 45).clear).toBeGreaterThan(0.01); });
test('after a turn of the phone it is whole in the first picture, there and back, and stays so', () => {
  const g = new Game(SEA, 7), host = new Host(g, { steering: true, rides: 0, keep: () => [], restore() {} }), walk = new NameWalk(), { lens: l } = g; host.keeper.off = true; host.begin(null, SEA.start); g.clock.hour = GOLD; l.aspect = 844 / 390; let least = 1; g.parts.push({ update(m) { const p = walk.step(m), full = 2 * Math.tan((l.fov * RAD) / 2) * l.aspect; for (const [i, w] of WORDS.entries()) { const from = p.x + walk.words[i]![0] * p.em; least = Math.min(least, 0.5 + from / full, 0.5 - (from + w.wide * p.em) / full); } } });
  for (const aspect of [844 / 390, 390 / 844, 844 / 390]) { l.aspect = aspect; for (let i = 0; i < 240; i++) { host.drive(1 / 60, () => {}); g.step(1 / 60); } expect(least, `${aspect}`).toBeGreaterThan(0.01); }
});
test('nor at night, nor with the calm lens', () => { expect(evening(16 / 9, 30, 22).clear).toBeGreaterThan(0); expect(evening(16 / 9, 30, GOLD, true).clear).toBeGreaterThan(0); });
  test.each([16 / 9, 844 / 390])('at %f to 1 the first gold sun stands inside the O for ten seconds', (aspect) => { expect(evening(aspect, 10).inO).toBeGreaterThan(0.95); });
});
test('the letters of the first page go to the same place, in pixels', () => { const l = look(16 / 9), p = placeName(l, null), b = box(l, p), at = onPage(p, p.words, l.fov, 1600, 900); expect(at.left).toBeCloseTo(b.left * 1600, 3); expect(at.em).toBeCloseTo(180, 3); expect(at.feet).toBeCloseTo(900 * (0.5 - p.y / high(l)), 3); expect(at.words[0]).toEqual([-6, -800]); expect(at.words[2]![1]).toBe(0); });
