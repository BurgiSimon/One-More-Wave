// The sea of the game itself: every reef must do what data/sea.json says.
import { describe, expect, test } from 'vitest';
import { spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

const EDGES = SEA.reefs.flatMap((r) => [...(r.right ? [{ name: `${r.name} right`, r, side: 1 }] : []), ...(r.left ? [{ name: `${r.name} left`, r, side: -1 }] : [])]);
describe('the sea', () => {
  const w = new World(SEA, 3);
  test.each(EDGES)('$name: the curl runs as fast as written, and over the shallow water', ({ r, side }) => {
    const e = side > 0 ? r.right! : r.left!, x = (b: (typeof w.sea.breaks)[number]): number => (side > 0 ? b.xr : b.xl); let looked = 0; w.settle(r.x, r.z);
    for (const t of [240, 247, 254]) {
      w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const was = w.sea.breaks.filter((b) => b.reef.id === r.id).map((b) => ({ b, x: x(b), q: b.zetaR })); for (let i = 0; i < 60; i++) w.step(1 / 60, null);
      for (const { b, x: x0, q } of was) { if (q < 4 || q > e.run - 60) continue; looked++; expect((x(b) - x0) * side).toBeCloseTo(e.offset(q + 7) - e.offset(q), 1); expect(w.ground.shallow(x(b) - side * 14, w.sea.crestZ(b.line, x(b)))).toBeGreaterThan(0.5); }
    }
    expect(looked).toBeGreaterThan(0);
  });
});

describe('behind an island', () => {
  test.each(SEA.beaches.map((b) => [b.name, b] as const))('%s: no breaking wave reaches the sand', (_name, b) => {
    const w = new World(SEA, 3), o = spot(); w.settle(b.x, b.z); let most = 0;
    for (let t = 240; t < 330; t += 1) { w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); for (const far of [6, 15, 30]) { w.sea.heightAt(b.x + Math.cos(b.yaw) * far, b.z + Math.sin(b.yaw) * far, o); most = Math.max(most, o.st.amp); } }
    expect(most).toBeLessThan(0.35);
  });
});
