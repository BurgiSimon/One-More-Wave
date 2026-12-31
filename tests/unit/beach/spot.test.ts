// Where the evening stands: design/gdd/beach-and-print.md, rule 3; framing: art bible, section 2.
import { describe, expect, test } from 'vitest';
import { sinceCrest, PERIOD, reachAt, tongue } from '../../../src/sea/runup.ts';
import { fan, Sand } from '../../../src/beach/sand.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { wrapAngle } from '../../../src/core/math.ts';
import { lensFor, backToSea, sandAt, spotFor, type Pose } from '../../../src/beach/spot.ts';
import { shortest, SIZE } from '../../../src/sea/field.ts';
import { FIRST } from '../../../src/world/first.ts';
import { World } from '../../../src/world/world.ts';

const RAD = Math.PI / 180, world = new World(FIRST), sand = FIRST.beaches[0]!, pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 });
const share = (l: Pose, aspect: number, x: number, z: number): number => { const dx = x - l.x, dz = z - l.z, deep = dx * Math.cos(l.yaw) + dz * Math.sin(l.yaw), right = -dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw); return 0.5 + right / deep / (2 * Math.tan((l.fov * RAD) / 2) * aspect); };

describe.each([[16 / 9, 'wide'], [4 / 3, 'tablet'], [21 / 9, 'cinema'], [9 / 19.5, 'phone upright']] as const)('in a picture of %d (%s)', (aspect, _name) => {
  test.each([[76, 8], [-76, 8], [76, 1], [-76, 13]])('light at bearing %d, %d degrees high: disc, she, fire and board are all in it', (bearing, up) => {
    const disc = sand.yaw + bearing * RAD, s = spotFor(world, sand, sand.x, sand.z, disc, up, aspect), l = lensFor(world, s, aspect, pose()), at = (p: { x: number; z: number }): number => share(l, aspect, p.x, p.z);
    expect(at(s.seat)).toBeGreaterThan(0.3); expect(at(s.seat)).toBeLessThan(0.48); expect(at(s.fire)).toBeGreaterThan(at(s.seat)); expect(at(s.board)).toBeGreaterThan(at(s.fire)); expect(at(s.board)).toBeLessThan(0.93); const d = share(l, aspect, l.x + Math.cos(disc) * 1e5, l.z + Math.sin(disc) * 1e5); expect(d).toBeGreaterThan(0.06); expect(d).toBeLessThan(0.94);
    expect(Math.hypot(s.fire.x - s.seat.x, s.fire.z - s.seat.z)).toBeCloseTo(Math.hypot(1.4, 0.75), 2); expect(l.y - sandAt(world, l.x, l.z)).toBeGreaterThan(1);
  });
  test('high light and light behind the island leave a quiet picture along the shore', () => { for (const [bearing, up] of [[76, 64], [170, 10], [-170, 10], [0, 40]] as const) { const s = spotFor(world, sand, sand.x, sand.z, sand.yaw + bearing * RAD, up, aspect); expect(Math.abs(s.view - s.out)).toBeCloseTo(42 * RAD, 5); } });
});
test('she sits on dry sand above the longest tongue of water', () => { const s = spotFor(world, sand, sand.x, sand.z, 0, 10, 16 / 9); let most = 0; for (let t = 0; t < PERIOD; t += 0.05) most = Math.max(most, reachAt(t)); expect(s.seat.y).toBeGreaterThan(most * 1.27 + 0.05); expect(s.fire.y).toBeGreaterThan(most * 1.27); });
test('the stage is set on the copy of the island she landed on', () => { const s = spotFor(world, sand, sand.x - SIZE, sand.z + 2 * SIZE, 0, 10, 16 / 9), t = spotFor(world, sand, sand.x, sand.z, 0, 10, 16 / 9); expect(s.seat.x).toBeCloseTo(t.seat.x - SIZE, 3); expect(s.seat.z).toBeCloseTo(t.seat.z + 2 * SIZE, 3); });

describe('the water on the sand', () => {
  test('comes fast, leaves slowly and never jumps', () => { let was = reachAt(0), up = 0, down = 0; for (let t = 0.02; t < PERIOD * 2; t += 0.02) { const now = reachAt(t % PERIOD), d = (now - was) / 0.02; expect(Math.abs(d)).toBeLessThan(0.25); up = Math.max(up, d); down = Math.min(down, d); was = now; } expect(up).toBeGreaterThan(-1.5 * down); });
  test('starts and ends at the line of rest', () => { expect(tongue(-1)).toBe(0); expect(tongue(0)).toBe(0); expect(tongue(99)).toBe(0); expect(tongue(2.1)).toBeCloseTo(1, 3); });
  test('follows the lines of swell', () => { const { sea } = world, t0 = sea.t, a = sinceCrest(sea, sand.x, sand.z); sea.t = t0 + 5; const b = sinceCrest(sea, sand.x, sand.z); sea.t = t0 + PERIOD; const c = sinceCrest(sea, sand.x, sand.z); sea.t = t0; expect(((b.t - a.t + PERIOD) % PERIOD)).toBeCloseTo(5, 3); expect(c.t).toBeCloseTo(a.t, 3); expect(c.line).toBe(a.line + 1); });
});
test('the sand is shaped bit by bit, whole and without holes', () => { const s = spotFor(world, sand, sand.x, sand.z, 0, 10, 16 / 9), l = lensFor(world, s, 16 / 9, pose()), ground = new Sand(new Shared()); expect(ground.work(9)).toBe(false); ground.set(world, s, l, { x: sand.x, z: sand.z + 2 }); let n = 0; while (ground.work(0)) n++; expect(n).toBeGreaterThan(40); const p = ground.mesh.geometry.attributes.position!, a = p.array as Float32Array; expect(a.every(Number.isFinite)).toBe(true); let low = 9, high = -9; for (let i = 1; i < a.length; i += 3) { low = Math.min(low, a[i]!); high = Math.max(high, a[i]!); } expect(low).toBeLessThan(-0.5); expect(high).toBeGreaterThan(1); });
test('a disc the lens cannot bring in is left out: it turns 42 degrees to its side', () => { for (const [aspect, most] of [[16 / 9, 88], [0.46, 78]] as const) for (const side of [1, -1]) { const turn = (deg: number): number => Math.abs(wrapAngle(spotFor(world, sand, sand.x, sand.z, sand.yaw + side * deg * (Math.PI / 180), 8, aspect).view - sand.yaw)) * (180 / Math.PI); expect(turn(most - 1)).toBeGreaterThan(60); expect(turn(most + 1.5)).toBeCloseTo(42, 1); } });
test('back at sea she is 60 to 225 m off the sand, in water deep enough, away from rock', () => { for (let t = 300; t < 330; t += 5) { world.sea.t = t; const p = backToSea(world, sand, sand.x, sand.z), d = Math.hypot(shortest(p.x - sand.x), shortest(p.z - sand.z)), rock = { d: 99, x: 0, z: 0 }; world.rock(p.x, p.z, rock); expect(d).toBeGreaterThan(55); expect(d).toBeLessThan(226); expect(world.land(p.x, p.z)).toBeLessThan(-0.5); expect(rock.d).toBeGreaterThan(10); } });
test('the sand has its lines where the picture looks, and few enough of them (QA-35)', () => {
  const step = (a: number): number => fan(a + 2 / 64) - fan(a); expect(fan(0)).toBe(0); expect(fan(-1)).toBeCloseTo(-1.9, 6); expect(fan(1)).toBeCloseTo(1.9, 6); for (let t = -1; t < 1; t += 0.05) expect(step(t)).toBeGreaterThan(0); for (let t = -0.55; t < 0.52; t += 0.05) expect(step(t)).toBeLessThan(0.036);
  const faces = (small: boolean): number => new Sand(new Shared(), small).mesh.geometry.index!.count / 3; expect(faces(false)).toBeLessThan(6000); expect(faces(true)).toBeLessThan(3500);
});
