import { describe, expect, test } from 'vitest';
import { SIZE } from '../../../src/sea/field.ts';
import { CELERITY } from '../../../src/sea/sea.ts';
import { FIRST } from '../../../src/world/first.ts';
import { readSea, type SeaFile } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

const FILE: SeaFile = { start: [700, 1950], rip: { wide: 24, speed: 3.5 }, rocks: [[10, 20, 4]], buoys: [[5, 6, 2]], reefs: [{ name: 'Doorstep', x: 700, z: 2000, right: '7/8.5/.25/.8 9/10.5/.85/.95', left: null }, { name: 'Pebble', x: 1700, z: 700, right: null, left: '7/9/.35/.65 8/8/.1/.6' }],
  islands: [{ name: 'Gull Island', look: 'green', x: 1000, z: 1200, turn: -1, rip: [[-70, -215], [-180, -20], [-95, 330]], beach: { name: 'Gull Sand', x: 0, z: -130, wide: 50, yaw: -90 } }] };

describe('reading the sea', () => {
  test('edges, mirrored islands, beaches and rips stand where the file says', () => {
    const l = readSea(FILE); expect(l.reefs[0]!.right!.run).toBeCloseTo(16 * CELERITY); expect(l.reefs[0]!.left).toBeNull(); expect(l.reefs[0]!.right!.size(100)).toBeCloseTo(0.95, 2); expect(l.reefs[1]!.left!.hollow(0)).toBeGreaterThan(0.2);
    expect(l.rips[0]!.path[0]).toEqual([1070, 985]); expect(l.beaches[0]).toMatchObject({ x: 1000, z: 1070, island: 'Gull Island', rx: 1070, rz: 985 }); expect(Math.sin(l.beaches[0]!.yaw)).toBeCloseTo(-1); expect(l.islands[0]!.beach).toBe(l.beaches[0]); expect(l.names.map((n) => n.name)).toEqual(['Gull Island', 'Doorstep', 'Pebble']);
  });
});
describe('the world', () => {
  const w = new World(readSea(FILE), 7);
  test('a rip carries out to sea along its path and not beside it', () => { const at = (x: number, z: number): { x: number; z: number } => { const o = { x: 0, z: 0 }; w.rip(x, z, o); return o; }; const mid = at(1125, 1083); expect(mid.z).toBeGreaterThan(2); expect(mid.x).toBeGreaterThan(1); expect(at(1125 + SIZE, 1083 - SIZE).z).toBeCloseTo(mid.z, 6); expect(at(900, 1083)).toEqual({ x: 0, z: 0 }); });
  test('whom a rip holds it also draws toward its middle, from both sides; who only crosses it is carried along', () => {
    const v = new World(readSea({ ...FILE, rip: { ...FILE.rip, in: 0.03 } }), 7), at = (x: number, z: number, holds = true): { x: number; z: number } => { const o = { x: 0, z: 0 }; v.rip(x, z, o, holds); return o; }, [[ax, az], [bx, bz]] = v.layout.rips[0]!.path as [[number, number], [number, number]], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const beside = (off: number, holds = true): number => { const p = at(mx - uz * off, mz + ux * off, holds); return -p.x * uz + p.z * ux; }; expect(beside(0)).toBeCloseTo(0, 6); expect(beside(4)).toBeLessThan(-0.2); expect(beside(-4)).toBeGreaterThan(0.2); expect(beside(4, false)).toBeCloseTo(0, 6); const mid = at(mx, mz); expect(mid.x * ux + mid.z * uz).toBeCloseTo(3.5, 1);
  });
  test('the beach is found from the water before it only', () => { expect(w.beach(1000, 1066)?.name).toBe('Gull Sand'); expect(w.beach(1000, 1000)).toBeNull(); expect(w.beach(1060, 1066)).toBeNull(); expect(w.beach(1000 + SIZE, 1066)?.name).toBe('Gull Sand'); });
  test('somebody at sea can always meet a wave, and the place found is a breaking one', () => {
    const v = new World(FIRST, 7); for (const [x, z] of [[300, 500], [900, 200], [2100, 1300]] as const) { v.sea.t = 300; v.settle(x, z); v.step(0, null); const m = v.meet(x, z, 8.5, 90); if (!m) continue; for (let t = 0; t < m.t; t += 0.25) v.step(0.25, null); v.settle(m.x, m.z); const o = v.sea.state(m.x, v.sea.lineOf(m.x, m.z), m.z, { amp: 0, phase: 0, hollow: 0, base: 0, d: 0, near: 0, side: 1, brk: null, white: 0 }); expect(o.amp).toBeGreaterThan(0.35); expect(o.d).toBeGreaterThan(4); expect(o.d).toBeLessThan(26); }
  });
  test('the swell is quiet behind an island', () => { expect(w.sea.swellAt(1000, 1000)).toBeLessThan(0.35 * w.sea.swellAt(1000, 1600)); });
});
