// Where land meets the water: its foot under the sea, the numbers of its shore, the white line that breathes, and the things that stand in it (QA-20, QA-24, QA-33).
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import type { Moment } from '../../../src/game/moment.ts';
import { carved } from '../../../src/places/carve.ts';
import { land } from '../../../src/places/land.ts';
import { hut } from '../../../src/places/huts.ts';
import { boat, jetty } from '../../../src/places/made.ts';
import { Shape } from '../../../src/places/shape.ts';
import { EACH, Tide, TIDES } from '../../../src/places/tide.ts';
import { Game } from '../../../src/game/game.ts';
import { reachAt } from '../../../src/sea/runup.ts';
import { SEA } from '../../../src/world/layout.ts';

const grounds = SEA.islands.map((i) => { const s = new Shape(), g = i.look === 'eye' || i.look === 'sisters' ? carved(i, s) : land(i, s); return { i, s, g, far: g.coarse }; });
/** Edges that only one face has: there one can look into a hollow mesh. */
const open = (s: Shape, faces: readonly number[]): number[] => {
  const name = (v: number): string => `${s.pos[v * 3]!.toFixed(3)},${s.pos[v * 3 + 1]!.toFixed(3)},${s.pos[v * 3 + 2]!.toFixed(3)}`, seen = new Map<string, { n: number; y: number }>();
  for (let k = 0; k < faces.length; k += 3) for (let e = 0; e < 3; e++) { const a = faces[k + e]!, b = faces[k + ((e + 1) % 3)]!, p = name(a), q = name(b); if (p === q) continue; const key = p < q ? `${p}|${q}` : `${q}|${p}`, o = seen.get(key); if (o) o.n++; else seen.set(key, { n: 1, y: Math.max(s.pos[a * 3 + 1]!, s.pos[b * 3 + 1]!) }); }
  return [...seen.values()].filter((o) => o.n === 1 && o.y < 10).map((o) => o.y); // above, two slopes of a long hill meet along its ridge
};

describe('the foot of the land', () => {
  test.each(grounds.map((g) => [g.i.name, g] as const))('%s goes down to where nobody can see it', (_n, { s, far }) => { for (const faces of [s.index, far]) { const edges = open(s, faces); expect(edges.length).toBeGreaterThan(5); expect(Math.max(...edges)).toBeLessThan(-20); } });
  test('no face holds more than a few places of the shore', () => { for (const { i, s, g, far } of grounds) { expect(g.edge.length, i.name).toBeLessThanOrEqual(TIDES); for (const faces of [s.index, far]) { let most = 0; for (let k = 0; k < faces.length; k += 3) { const w = [0, 1, 2].map((q) => s.more[faces[k + q]! * 4 + 3]!), y = Math.min(...[0, 1, 2].map((q) => s.pos[faces[k + q]! * 3 + 1]!)); if (y < 4) most = Math.max(most, Math.max(...w) - Math.min(...w)); } expect(most, i.name).toBeLessThan(4); } } });
});

describe('the white line at the shore', () => {
  const game = new Game(SEA, 7), sea = game.world.sea, lamp = grounds.find((g) => g.i.look === 'lamp')!, cay = grounds.find((g) => g.i.look === 'cay')!; game.ghostly = false; game.flow.go('watch'); game.start(lamp.i.x + 60, lamp.i.z + 20);
  /** Runs a tide for some seconds and hands over place `k` in every picture. */
  const run = (g: typeof lamp, k: number, seconds: number, each: (level: number, wash: number, place: number) => void): void => { const t = new Tide(g.g.edge); for (let n = 0; n < seconds * 60; n++) { game.step(1 / 60); t.update(sea, g.i.x, g.i.z, g.i.x + 50, g.i.z, 1 / 60); each(t.at[k * EACH]!, t.at[k * EACH + 1]!, k); } };
  test('rises and falls with the swell against a rock, and drains slower than it climbs', () => {
    let low = 9, high = -9, was = NaN, up = 0, down = 0; const k = lamp.g.edge.findIndex((p) => p.nz > 0.95); run(lamp, k, 40, (level, wash) => { low = Math.min(low, level); high = Math.max(high, level); expect(wash).toBeGreaterThanOrEqual(level - 1e-6); if (!Number.isNaN(was)) { up = Math.max(up, wash - was); down = Math.max(down, was - wash); } was = wash; });
    expect(high - low).toBeGreaterThan(0.3); expect(down * 60).toBeLessThan(data.tide.drain + 1e-3); expect(up).toBeGreaterThan(down);
  });
  test('stands where the water stands', () => { const p = { x: 0, y: 0, z: 0 }, t = new Tide(lamp.g.edge); let worst = 0; for (let n = 0; n < 600; n++) { game.step(1 / 60); t.update(sea, lamp.i.x, lamp.i.z, lamp.i.x + 50, lamp.i.z, 1 / 60); if (n > 120 && n % 20 === 0) for (const [k, s] of lamp.g.edge.entries()) { const x = lamp.i.x + s.x + s.nx * 0.6, z = lamp.i.z + s.z + s.nz * 0.6; sea.point(x, z, p); const y = sea.heightAt(x, z); if (Math.abs(p.y - y) < 0.1) worst = Math.max(worst, Math.abs(t.at[k * EACH]! - Math.min(6, Math.max(-2.5, y)))); } } expect(worst).toBeLessThan(0.6); });
  test('on sand it comes in tongues and goes back between them', () => { let least = 9, most = 0; const k = cay.g.edge.findIndex((p) => p.sand > 0); expect(k).toBeGreaterThanOrEqual(0); run(cay, k, 20, (_l, wash) => { least = Math.min(least, wash); most = Math.max(most, wash); }); expect(least).toBeLessThan(0.05); expect(most).toBeCloseTo(Math.max(...Array.from({ length: 200 }, (_, q) => reachAt(q * 0.08))), 1); });
  test('asks the sea for only a few places in one picture', () => { const t = new Tide(grounds[0]!.g.edge); let asked = 0; const real = sea.point.bind(sea), count = { ...{ t: sea.t } }; t.update(sea, 0, 0, 0, 0, 1 / 60); sea.point = (x, z, o) => { asked++; return real(x, z, o); }; t.update(sea, 0, 0, 0, 0, 1 / 60); sea.point = real; expect(asked).toBeLessThanOrEqual(data.tide.perPicture * 2); expect(asked).toBeGreaterThan(0); expect(sea.t).toBe(count.t); });
});

describe('what people have built stands on something', () => {
  test('the posts of a jetty reach the ground', () => { const s = new Shape(), ground = (_x: number, z: number): number => 0.6 - z * 0.35; jetty(s, 0, 0, 24, 1, ground); const feet = new Map<string, number>(); for (let v = 0; v < s.count; v++) { const x = s.pos[v * 3]!, y = s.pos[v * 3 + 1]!, z = s.pos[v * 3 + 2]!; if (Math.abs(Math.abs(x) - 1.12) > 0.13) continue; const k = `${Math.sign(x)}${Math.round(z / 0.6)}`; feet.set(k, Math.min(feet.get(k) ?? 9, y)); } const deep = [...feet.values()].filter((y) => y < -5); expect(deep.length).toBeGreaterThan(3); expect(Math.min(...feet.values())).toBeLessThan(ground(0, 24)); });
  test('the steps of a hut have two sides that go into the sand', () => { const s = new Shape(); hut(s, 0); const low = new Set<string>(); for (const v of s.extra) if (s.pos[v * 3 + 1]! < -0.5 && s.pos[v * 3]! > 2.8 /* past the stilts */) low.add((s.pos[v * 3 + 2]! > 0.9).toString()); expect(low.size).toBe(2); });
  test('a hull is closed at bow and stern', () => {
    const s = boat(), hit = (y: number, z: number, x0: number, x1: number): boolean => { for (let k = 0; k < s.index.length; k += 3) { const [a, b, c] = [0, 1, 2].map((q) => { const v = s.index[k + q]! * 3; return [s.pos[v]!, s.pos[v + 1]!, s.pos[v + 2]!] as const; }) as [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]; const d = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]); if (Math.abs(d) < 1e-7) continue; const u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / d, w = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / d; if (u < -1e-6 || w < -1e-6 || u + w > 1 + 1e-6) continue; const x = a[0] + u * (b[0] - a[0]) + w * (c[0] - a[0]); if (x > x0 && x < x1) return true; } return false; };
    for (const y of [0.05, 0.2, 0.4, 0.6]) for (const z of [-0.45, -0.2, 0.01, 0.2, 0.45]) expect(hit(y, z, -3.5, -3.1), `stern ${y} ${z}`).toBe(true); for (const y of [0.05, 0.3, 0.6, 0.8]) expect(hit(y, 0.004, 3.9, 4.3), `bow ${y}`).toBe(true);
  });
  test('while she sits, her island is drawn as a far one', async () => { const { stage, islandOf } = await import('./stage.ts'), s = stage(), i = islandOf('green'), m = s.game.moment as Moment, b = s.game.world.layout.beaches?.find((q) => q.island === i.name) ?? i.beach!; expect(b).toBeTruthy(); const size = (): number => { const mesh = (s.places as unknown as { standing: { isle: typeof i; mesh: { geometry: { drawRange: { count: number } } } }[] }).standing.find((q) => q.isle === i)!.mesh; return mesh.geometry.drawRange.count; }; s.stand(b.x, b.z - 12); s.run(0.1); const near = size(); m.seat = { x: b.x, y: 1, z: b.z, yaw: 0, board: null as never }; s.places.update(m); expect(size()).toBeLessThan(near * 0.6); });
});
