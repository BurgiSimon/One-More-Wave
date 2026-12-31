// Fish that are only light (QA-33): a swarm flees side by side. From one spot into all directions its strokes drew an arrow on the water.
import { expect, test } from 'vitest';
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
