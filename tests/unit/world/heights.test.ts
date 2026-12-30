// Waves of many heights (design/gdd/sea-and-places.md, "Heights"): measured in the running sea, not read from the data.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import { makeRng } from '../../../src/core/rng.ts';
import type { Reef } from '../../../src/sea/reef.ts';
import { CELERITY, GAP, spot } from '../../../src/sea/sea.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

/** The highest face of the first release, metres from trough to lip. */
const ONCE = 7.1, FIRST = 36, LINES = [0, 1, 2, 3, 4, 5].map((k) => FIRST + k);
const GIANTS = SEA.reefs.filter((r) => r.deep), REEFS = SEA.reefs.filter((r) => !r.deep), sides = (r: Reef): (1 | -1)[] => [...(r.right ? [1 as const] : []), ...(r.left ? [-1 as const] : [])], edge = (r: Reef, side: number) => (side > 0 ? r.right : r.left)!;

const w = new World(SEA, 3), { sea } = w, o = spot();
/** Trough to lip of line `k` at x, metres. */
const face = (x: number, k: number): number => { let hi = -99, lo = 99; for (let s = -51; s <= 51; s += 0.75) { const { y } = sea.at(x, k, s, o).p; hi = Math.max(hi, y); if (s < 8) lo = Math.min(lo, y); } return hi - lo; };
/** The face beside the curl where that edge is at its biggest, or 0 when line `k` does not break there. */
const highest = (r: Reef, side: number, k: number): number => {
  const e = edge(r, side); let at = 0; for (let q = 0; q < e.run; q += 7) if (e.size(q) > e.size(at)) at = q;
  w.settle(r.x, r.z); sea.t = (k * GAP - (r.z - sea.delay(r.x, r.z)) + at) / CELERITY; sea.breaks.length = 0; w.step(0, null); const b = sea.breaks.find((c) => c.reef.id === r.id && c.line === k); return b ? face(side > 0 ? b.xr + 3 : b.xl - 3, k) : 0;
};

describe('waves of many heights', () => {
  test('ordinary waves stand 3.3 to 16 m tall, in small, middle and big, and every reef has its own height', () => {
    const seen = REEFS.flatMap((r) => sides(r).flatMap((s) => LINES.map((k) => highest(r, s, k)))).filter((h) => h > 0); expect(Math.min(...seen)).toBeGreaterThan(3.3); expect(Math.max(...seen)).toBeLessThan(16);
    for (const [from, to] of [[3, 5], [5, 10], [10, 16]] as const) expect(seen.filter((h) => h >= from && h < to).length / seen.length, `${from} to ${to} m`).toBeGreaterThan(0.1);
  });
  test.each(GIANTS.map((r) => [r.name, r] as const))('%s breaks on one line of six, and stands over three times as tall as the highest wave there was', (_name, r) => {
    const all = LINES.map((k) => highest(r, r.right ? 1 : -1, k)); expect(all.filter((h) => h > 0).length).toBe(1); expect(Math.max(...all)).toBeGreaterThan(3 * ONCE);
  });
  test.each(GIANTS.map((r) => [r.name, r] as const))('the hill of %s stands 15 s before it breaks: time to get there', (_name, r) => {
    const k = LINES.find((n) => sea.tallness(n) >= r.deep!)!; w.settle(r.x, r.z); sea.t = (k * GAP - (r.z - sea.delay(r.x, r.z))) / CELERITY - 15; sea.breaks.length = 0; w.step(0, null); let most = 0; for (let x = r.x - 60; x <= r.x + 60; x += 20) most = Math.max(most, face(x, k)); expect(most).toBeGreaterThan(6);
  });
  test('no wave is pressed flat by a giant while it looks as if it could be ridden: less than 15 s in a whole set', () => {
    let flat = 0, looked = 0; const near = (a: number, b: number): boolean => Math.abs((((a - b + 1248) % 2496) + 2496) % 2496 - 1248) < 800;
    for (const r of REEFS) if (GIANTS.some((g) => near(g.x, r.x) && near(g.z, r.z))) for (const side of sides(r)) for (const k of LINES) for (let q = 10; q < edge(r, side).run - 5; q += 14) {
      let t = (k * GAP - r.z + q) / CELERITY; for (let i = 0; i < 6; i++) { sea.t = t; t += (q - sea.travel(r, k)) / CELERITY; } // when that line is q metres past the tip
      sea.t = t; sea.breaks.length = 0; w.settle(r.x + side * edge(r, side).offset(q), r.z - q); w.step(0, null); const b = sea.breaks.find((c) => c.reef.id === r.id && c.line === k); if (!b) continue; looked++;
      const want = (side > 0 ? b.sizeR : b.sizeL) * Math.min(1, side > 0 ? b.powerR : b.powerL); if (sea.atLip((side > 0 ? b.xr : b.xl) + side * 5, k, o).st.amp < 0.62 * want) flat += 14 / CELERITY;
    }
    expect(looked).toBeGreaterThan(500); expect(flat).toBeLessThan(15);
  }, 30_000);
});

describe('a giant is hers only if she wants it', () => {
  test('gliding with hands off where giants break, she is rarely carried along by one, and never felled', () => {
    const rnd = makeRng(77); let carried = 0, falls = 0;
    for (let i = 0; i < 20; i++) {
      const r = GIANTS[i % GIANTS.length]!, side = r.right ? 1 : -1, e = edge(r, side), q = rnd() * e.run, g = new Game(SEA, i + 1), b = g.board; g.flow.go('play'); g.ghostly = false; g.start(r.x + side * (e.offset(q) + rnd() * 140 - 20), r.z - q, rnd() * 6.28, 300 + rnd() * 89); b.on = (k) => { if (k === 'fall') falls++; };
      let on = 0; for (let n = 0; n < 100 * 60; n++) { g.world.settle(b.p.x, b.p.z); for (let h = 0; h < 2; h++) b.step(1 / 120, g.hands, () => g.world.step(1 / 120, b)); g.events.length = 0; const { st } = b.o; if (st.brk?.reef.deep && st.amp > 1.2 && st.near < 34 && st.near > -15 && b.r > -20 && b.r < 8 && b.foam < 0.6) on += 1 / 60; }
      if (on > 8) carried++;
    }
    expect(carried).toBeLessThanOrEqual(3); expect(falls).toBe(0);
  }, 300_000); // half an hour at sea; a busy machine needs its time
  test('neither the ghost nor a hint ever sends her to one', () => { for (let i = 0; i < 60; i++) { const r = GIANTS[i % GIANTS.length]!; sea.t = 240 + i * 4.1; w.settle(r.x, r.z - 60); w.step(0, null); expect(w.meet(r.x + (r.right ? 60 : -60), r.z - 60)?.reef?.deep).toBeUndefined(); } });
});
