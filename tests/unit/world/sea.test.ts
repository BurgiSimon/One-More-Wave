// The sea of the game itself: every reef must do what data/sea.json says.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { makeRng } from '../../../src/core/rng.ts';
import { shortest, SIZE } from '../../../src/sea/field.ts';
import { CELERITY, GAP, spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

const EDGES = SEA.reefs.flatMap((r) => [...(r.right ? [{ name: `${r.name} right`, r, side: 1 }] : []), ...(r.left ? [{ name: `${r.name} left`, r, side: -1 }] : [])]);
/** Moments at which an outer reef has a giant 40, 90 and 140 m into its run: it waits for the tall line of a set. */
const tallTimes = (w: World, r: (typeof SEA.reefs)[number]): number[] => { const k = [...w.sea.set.keys()].map((i) => i + 36).find((i) => w.sea.tallness(i) >= r.deep!)!; return [40, 90, 140].map((q) => (k * GAP - (r.z - w.sea.delay(r.x, r.z)) + q) / CELERITY); };

describe('the sea', () => {
  const w = new World(SEA, 3);
  test.each(EDGES)('$name: the curl runs as fast as written, and over the shallow water', ({ r, side }) => {
    const e = side > 0 ? r.right! : r.left!, x = (b: (typeof w.sea.breaks)[number]): number => (side > 0 ? b.xr : b.xl); let looked = 0; w.settle(r.x, r.z);
    for (const t of r.deep ? tallTimes(w, r) : [240, 247, 254]) {
      w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const was = w.sea.breaks.filter((b) => b.reef.id === r.id).map((b) => ({ b, x: x(b), q: b.zetaR })); for (let i = 0; i < 60; i++) w.step(1 / 60, null);
      for (const { b, x: x0, q } of was) { if (q < 4 || q > e.run - 60) continue; looked++; expect((x(b) - x0) * side).toBeCloseTo(e.offset(q + 7) - e.offset(q), 1); expect(w.ground.shallow(x(b) - side * 14, w.sea.crestZ(b.line, x(b)))).toBeGreaterThan(r.deep ? 0.2 : 0.5); }
    }
    expect(looked).toBeGreaterThan(0);
  });
});

describe('from any water', () => {
  test('a wave with 8 s left in it is met soon: half within 13 s, 98.5 % within 27 s, none over 36 s', () => {
    const w = new World(SEA, 3), rnd = makeRng(11), waits: number[] = []; for (let k = 0; k < 1500; k++) { const x = rnd() * SIZE, z = rnd() * SIZE; w.sea.t = 200 + rnd() * 400; w.settle(x, z); const rock = { d: 0, x: 0, z: 0 }; w.rock(x, z, rock); if (rock.d < 6 || w.land(x, z) > -0.5) continue; const m = w.meet(x, z); waits.push(m ? m.t : 99); }
    waits.sort((a, b) => a - b); expect(waits.length).toBeGreaterThan(1300); expect(waits[waits.length >> 1]).toBeLessThan(13); expect(waits[Math.floor(waits.length * 0.985)]).toBeLessThan(27); expect(waits.at(-1)).toBeLessThan(36);
  });
});

describe('a rip', () => {
  const RIPS = SEA.rips.map((r, k) => [k + 1, r] as const);
  test.each(RIPS)('number %i carries whoever goes with it out, 12 m/s over the ground within 5 s', (_k, r) => {
    const [ax, az] = r.path[0]!, [bx, bz] = r.path[1]!, yaw = Math.atan2(bz - az, bx - ax), c = Math.cos(yaw), n = Math.sin(yaw), paces: number[] = [];
    for (const seed of [1, 2, 3]) { const g = new Game(SEA, seed), b = g.board; g.world.settle(ax, az); g.start(ax + 15 * c, az + 15 * n, yaw); g.flow.go('play'); g.ghostly = false; b.speed = 0; b.u.x = b.u.y = b.u.z = 0; for (let i = 0; i < 240; i++) g.step(1 / 60); const x = b.p.x, z = b.p.z; for (let i = 0; i < 60; i++) g.step(1 / 60); paces.push(Math.hypot(shortest(b.p.x - x), shortest(b.p.z - z))); }
    paces.sort((p, q) => p - q); expect(paces[1]).toBeGreaterThan(11.5); expect(paces[1]).toBeLessThan(17);
  });
  test.each(RIPS)('number %i keeps clear of rock', (_k, r) => {
    const w = new World(SEA, 3), rock = { d: 0, x: 0, z: 0 }; for (let i = 0; i < r.path.length - 1; i++) for (let t = 0; t <= 1; t += 0.05) { const [px, pz] = r.path[i]!, [qx, qz] = r.path[i + 1]!; w.rock(px + (qx - px) * t, pz + (qz - pz) * t, rock); expect(rock.d).toBeGreaterThan(r.wide / 2 - 4); }
  });
});

describe('behind an island', () => {
  test.each(SEA.beaches.map((b) => [b.name, b] as const))('%s: no breaking wave reaches the sand', (_name, b) => {
    const w = new World(SEA, 3), o = spot(); w.settle(b.x, b.z); let most = 0;
    for (let t = 240; t < 330; t += 1) { w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); for (const far of [6, 15, 30]) { w.sea.heightAt(b.x + Math.cos(b.yaw) * far, b.z + Math.sin(b.yaw) * far, o); most = Math.max(most, o.st.amp); } }
    expect(most).toBeLessThan(0.35);
  });
});
