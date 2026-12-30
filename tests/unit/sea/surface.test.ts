// One surface for board, picture and foam: docs/architecture/adr-0002-wave-surface.md.
import { describe, expect, test } from 'vitest';
import { makeRng } from '../../../src/core/rng.ts';
import { Field, shortest, SIZE } from '../../../src/sea/field.ts';
import { CELERITY, GAP, spot } from '../../../src/sea/sea.ts';
import { World } from '../../../src/world/world.ts';
import { FIRST } from '../../../src/world/first.ts';
import { SEA } from '../../../src/world/layout.ts';

const world = (t = 300, x = 300, z = 600): World => { const w = new World(FIRST, 7); w.sea.t = t; w.settle(x, z); w.step(0, null); return w; };

describe('the surface', () => {
  test('is whole between the two curls of every reef, also where one of them is missing', () => {
    const w = new World(SEA, 7), a = spot(), b = spot(); let worst = 0, seen = 0; w.sea.t = 200;
    for (const r of SEA.reefs) { w.settle(r.x, r.z); for (let i = 0; i < 4; i++) w.step(0.25, null); for (const q of w.sea.breaks) { const x = (q.xl + q.xr) / 2; if (Math.abs(x - r.x) > 300) continue; seen++; for (let s = -12; s < 12; s += 1.5) { w.sea.at(x - 0.01, q.line, s, a); w.sea.at(x + 0.01, q.line, s, b); worst = Math.max(worst, Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y, a.p.z - b.p.z)); } } }
    expect(seen).toBeGreaterThan(40); expect(worst).toBeLessThan(0.1);
  });
  test('has no step where the water of two waves meets', () => {
    const w = new World(SEA, 7), rnd = makeRng(9), a = spot(), b = spot(); let worst = 0; w.sea.t = 200;
    for (let i = 0; i < 1500; i++) { const x = rnd() * SIZE, k = w.sea.lineOf(x, rnd() * SIZE); w.sea.at(x, k, GAP / 2 - 0.001, a); w.sea.at(x, k + 1, 0.001 - GAP / 2, b); worst = Math.max(worst, Math.abs(a.p.y - b.p.y)); }
    expect(worst).toBeLessThan(0.02);
  });
  test('is a number everywhere and moves on without steps', () => {
    const w = world(), rnd = makeRng(3), n = 240, h = 1 / 60, spots = Array.from({ length: n }, () => ({ x: 300 + (rnd() - 0.5) * 700, k: 0, s: (rnd() - 0.5) * 60, o: spot(), v: 0 })); let fast = 0, jerk = 0, bad = 0;
    for (const p of spots) { p.k = w.sea.lineOf(p.x, 640) + Math.floor(rnd() * 3) - 1; w.sea.at(p.x, p.k, p.s, p.o); }
    for (let i = 0; i < 700; i++) { w.step(h, null); for (const p of spots) { const { x, y, z } = p.o.p; w.sea.at(p.x, p.k, p.s, p.o); const v = Math.hypot(p.o.p.x - x, p.o.p.y - y, p.o.p.z - z) / h; if (!Number.isFinite(v + p.o.n.x + p.o.n.y + p.o.n.z)) bad++; if (i > 1) { fast = Math.max(fast, v); jerk = Math.max(jerk, Math.abs(v - p.v)); } p.v = v; } }
    expect(bad).toBe(0); expect(fast).toBeLessThan(48); expect(jerk).toBeLessThan(12); // the fastest is the tube as it falls in
  });
  test('answers for a floating thing at a place', () => { const w = world(), o = spot(), q = spot(), rnd = makeRng(4), off: number[] = []; for (let i = 0; i < 4000; i++) { const x = 300 + (rnd() - 0.5) * 700, z = 600 + (rnd() - 0.5) * 700, y = w.sea.heightAt(x, z, o); w.sea.at(o.x, o.line, o.s, q); off.push(Math.max(Math.hypot(q.p.x - x, q.p.z - z), Math.abs(q.p.y - y))); } off.sort((a, b) => a - b); expect(off[3960]).toBeLessThan(0.03); expect(off[3999]).toBeLessThan(0.7); });
  test('crests come in at walking pace of the swell, one every 104 m', () => { const w = world(), z0 = w.sea.crestZ(4, 1500); w.sea.t += 1; expect(z0 - w.sea.crestZ(4, 1500)).toBeCloseTo(CELERITY, 0); expect(w.sea.crestZ(5, 1500) - w.sea.crestZ(4, 1500)).toBeGreaterThan(GAP * 0.75); });
});

describe('the sea without edges', () => {
  test('a field joins up with itself', () => { const f = new Field(156, (x, z) => Math.sin((x / SIZE) * 6.2832 * 3) + Math.cos((z / SIZE) * 6.2832 * 2)); for (const x of [0, 5, 1247, 2490]) { expect(f.read(x, 11)).toBeCloseTo(f.read(x + SIZE, 11), 6); expect(f.read(33, x)).toBeCloseTo(f.read(33, x - SIZE), 6); } expect(shortest(SIZE - 3)).toBeCloseTo(-3); });
  test('the same place one sea further on has the same wave', () => {
    const a = world(320, 300, 600), b = world(320, 300 + SIZE, 600 + SIZE), o = spot(), q = spot(); const lines = SIZE / GAP;
    let apart = 0; for (let i = 0; i < 400; i++) { const x = 120 + i, z = 560 + (i % 60); a.sea.heightAt(x, z, o); b.sea.heightAt(x + SIZE, z + SIZE, q); expect(q.line - o.line).toBe(lines); expect(Math.sign(q.st.d)).toBe(Math.sign(o.st.d)); apart += Math.abs(q.p.y - o.p.y) / 400; } expect(apart).toBeLessThan(0.35); // the same reef, another wave of the set
  });
});

test('somebody who waits is met by a wave', () => { const w = world(); for (const [x, z] of [[300, 600], [380, 500], [220, 560]] as const) { const m = w.meet(x, z); expect(m).not.toBeNull(); expect(m!.t).toBeLessThan(30); } });
