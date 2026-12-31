// Fish that are only light (QA-33): a swarm flees side by side. From one spot into all directions its strokes drew an arrow on the water.
import { expect, test } from 'vitest';
import { smooth } from '../../../src/core/math.ts';
import { makeRng } from '../../../src/core/rng.ts';
import type { Moment } from '../../../src/game/moment.ts';
import { Sparks } from '../../../src/life/fish.ts';
import type { Senses } from '../../../src/life/senses.ts';

interface Fish { left: number; x: number; z: number; way: number }

test('a swarm of light swims in lanes: no two ways meet', () => {
  let swarms = 0, nearest = 99, apart = 0; const s = { x: 0, z: 0, way: 0.7, speed: 9 } as Senses;
  for (let seed = 1; seed < 60; seed++) {
    const k = new Sparks(makeRng(seed)), m = { dt: 1 / 60, light: { glow: 1 }, board: { mode: 'ride' }, seat: null, mark: () => {} } as unknown as Moment, fish = (k as unknown as { fish: Fish[] }).fish; k.call(); k.update(m, s); const swarm = fish.filter((f) => f.left > 0); if (swarm.length < 5) continue; swarms++;
    const tracks = swarm.map(() => [] as { x: number; z: number }[]), ways = swarm.map((f) => f.way); apart = Math.max(apart, Math.max(...ways) - Math.min(...ways)); for (let n = 0; n < 40; n++) { for (const [i, f] of swarm.entries()) if (f.left > 0) tracks[i]!.push({ x: f.x, z: f.z }); (k as unknown as { wait: number }).wait = 9; k.update(m, s); }
    for (const [i, a] of tracks.entries()) for (const b of tracks.slice(i + 1)) for (const p of a) for (const q of b) nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.z - q.z));
  }
  expect(swarms).toBeGreaterThan(5); expect(nearest).toBeGreaterThan(0.4); expect(apart).toBeLessThan(0.4);
});

/** How even the glow of one fish is: its marks painted as src/gfx/foam.ts paints them on a map with a point every `px` metres, read along its way. 1 is a line of one brightness. */
function evenness(seed: number, dt: number, px: number): number {
  const map = new Map<string, number>(), way: { x: number; z: number }[] = [], s = { x: 0, z: 0, way: 0.7, speed: 9 } as Senses;
  const mark = (x: number, z: number, along: number, wide: number, a: number, _f: number, _m: number, glow: number): void => { for (let i = Math.floor((x - 3) / px); i * px < x + 3; i++) for (let k = Math.floor((z - 3) / px); k * px < z + 3; k++) { const dx = i * px - x, dz = k * px - z, q = Math.hypot((dx * Math.cos(a) + dz * Math.sin(a)) / along, (dz * Math.cos(a) - dx * Math.sin(a)) / wide); map.set(`${i},${k}`, (map.get(`${i},${k}`) ?? 0) + glow * (1 - smooth(0.25, 1, q))); } };
  const k = new Sparks(makeRng(seed)), m = { dt, light: { glow: 1 }, board: { mode: 'ride' }, seat: null, mark } as unknown as Moment, inner = k as unknown as { fish: Fish[]; wait: number }; k.call(); k.update(m, s); const f = inner.fish[0]!; for (const o of inner.fish) if (o !== f) o.left = 0;
  while (f.left > 0.3) { way.push({ x: f.x, z: f.z }); inner.wait = 9; k.update(m, s); }
  const at = (i: number, j: number): number => map.get(`${i},${j}`) ?? 0, read = (x: number, z: number): number => { const i = Math.floor(x / px), j = Math.floor(z / px), u = x / px - i, v = z / px - j; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  let low = 9, high = 0; const from = way[0]!, to = way.at(-1)!; for (let n = 1; n < way.length; n++) for (let e = 0; e < 1; e += 0.2) { const a = way[n - 1]!, b = way[n]!, x = a.x + (b.x - a.x) * e, z = a.z + (b.z - a.z) * e; if (Math.hypot(x - from.x, z - from.z) < 1.5 || Math.hypot(x - to.x, z - to.z) < 1.5) continue; const g = read(x, z); low = Math.min(low, g); high = Math.max(high, g); }
  return high ? low / high : 1;
}

test('a fish leaves one streak of light, not a row of beads (B10)', () => {
  for (const dt of [1 / 60, 1 / 30]) for (const px of [0.3125, 0.40625]) { let sum = 0; for (let seed = 1; seed <= 20; seed++) sum += evenness(seed, dt, px); expect(sum / 20, `${dt} s a picture, a point every ${px} m`).toBeGreaterThan(0.62); }
});
