// The animals: when they come, how they move, and that nobody sees how it is done.
import { describe, expect, test } from 'vitest';
import { LIFE } from '../../../src/life/senses.ts';
import { FIRST } from '../../../src/world/first.ts';
import { SEA } from '../../../src/world/layout.ts';
import { deepOnes } from '../help/giants.ts';
import { KINDS, poses, watch, type Kind } from './watch.ts';

const LONG = 60_000, OPEN = [1000, 2200] as const, there = (c: Parameters<typeof poses>[0], k: Kind): number => poses(c, k).filter((o) => o.size > 0).length;

describe('pelicans', () => {
  const over: number[] = [], lifted: number[] = []; let most = 0, least = 99, now = 0;
  const n = watch({ seconds: 26, call: ['pelicans'], each: (c, g) => { const p = c.pelicans, s = c.senses; if (p.mode !== 'along') return; now = there(c, 'pelicans'); if (!now) return; most = Math.max(most, now); least = Math.min(least, now); for (const b of p.birds) if (b.pose.size > 0) { const line = g.world.sea.lineOf(b.pose.x, b.pose.z), crest = s.crest(b.pose.x, line), off = Math.abs(b.pose.z - crest); if (off > 5 || s.state.amp < 0.3) continue; const h = b.pose.y - s.top(b.pose.x, crest); (b.lifted > 0.8 ? lifted : b.lifted < 0.1 ? over : []).push(h); } } }), mid = (a: number[]): number => a.sort((x, y) => x - y)[a.length >> 1]!;
  test('fly in one line of five to nine', () => { expect(least).toBe(most); expect(most).toBeGreaterThanOrEqual(5); expect(most).toBeLessThanOrEqual(9); });
  test('glide about a metre over a standing lip', () => { expect(over.length).toBeGreaterThan(50); expect(mid(over)).toBeGreaterThan(0.6); expect(mid(over)).toBeLessThan(2); });
  test('lift where the lip throws', () => { expect(lifted.length).toBeGreaterThan(20); expect(mid(lifted)).toBeGreaterThan(mid(over) + 1.5); });
  test('stay in the picture for a while', () => { expect(n.seen.pelicans).toBeGreaterThan(6); });
});

test('no bird passes between the lens and her', () => {
  let least = 99, flew = 0; for (const [seed, seconds] of [[4, 56], [5, 105]] as const) watch({ seconds, seed, layout: SEA, at: OPEN, hour: 16.8, each: (c, g, i) => {
    if (!i) g.lens.aspect = 390 / 844; if (i % 750 === 0) c.call('pelicans'); const { eye: e } = g.lens, h = g.board.p, dx = h.x - e.x, dy = h.y + 0.9 - e.y, dz = h.z - e.z, long = dx * dx + dy * dy + dz * dz;
    for (const k of ['pelicans', 'terns'] as const) for (const o of poses(c, k)) { if (o.size < 0.1) continue; flew++; const t = ((o.x - e.x) * dx + (o.y - e.y) * dy + (o.z - e.z) * dz) / long; if (t > 0.05 && t < 0.95) least = Math.min(least, Math.hypot(e.x + dx * t - o.x, e.y + dy * t - o.y, e.z + dz * t - o.z)); }
  } }); expect(flew).toBeGreaterThan(5000); expect(least).toBeGreaterThan(1.8);
}, LONG);

test('terns stay over the shallow ground of the reef she is at', () => {
  let far = 0, all = 0; watch({ seconds: 25, at: [300, 520], each: (c) => { const q = c.terns.colonies[0]!; if (q.reef) for (const b of q.birds) { all++; if (Math.hypot(b.x - q.reef.x, b.z - q.reef.z) > 190) far++; } } }); expect(all).toBeGreaterThan(1000); expect(far / all).toBeLessThan(0.02);
});

describe('dolphins', () => {
  let near = 0, along = 0, off = 0, air = 0; const n = watch({ seconds: 40, at: OPEN, call: ['dolphins'], each: (c) => { const d = c.dolphins, s = c.senses; if (d.mode !== 'along') { off++; return; } air += d.pod.filter((q) => q.doing === 'air').length ? 1 : 0; if (s.gliding < 8) return; for (const q of d.pod) if (q.doing !== 'off') { along++; if (Math.hypot(q.x - s.x, q.z - s.z) < 32) near++; } } });
  test('two to five keep her company', () => { expect(n.life.dolphins.count).toBeGreaterThanOrEqual(2); expect(n.life.dolphins.count).toBeLessThanOrEqual(5); expect(along).toBeGreaterThan(200); expect(near / along).toBeGreaterThan(0.9); });
  test('leap, and the water answers', () => { expect(air).toBeGreaterThan(10); expect(n.splashes.length).toBeGreaterThan(3); expect(n.marks).toBeGreaterThan(10); expect(n.heard.some((h) => h.what === 'dolphin')).toBe(true); });
});

describe('the whale', () => {
  const modes = new Set<string>(); let plume = 0, dist = [999, 0]; const n = watch({ seconds: 80, fps: 15, hour: 7, at: OPEN, call: ['whale'], each: (c) => { const w = c.whale; modes.add(w.mode); plume = Math.max(plume, ...w.plumes.filter((p) => p.age < 3).map((p) => p.high)); if (w.pose.size > 0) { const d = c.senses.far(w.pose.x, w.pose.y, w.pose.z); dist = [Math.min(dist[0]!, d), Math.max(dist[1]!, d)]; } } });
  test('breathes, rests and dives', () => { expect([...modes].sort()).toEqual(expect.arrayContaining(['between', 'breath', 'dive'])); expect(plume).toBeGreaterThan(4); expect(n.heard.filter((h) => h.what === 'whale').length).toBeGreaterThan(1); });
  test('stays far off', () => { expect(dist[0]).toBeGreaterThan(70); expect(dist[1]).toBeLessThan(800); });
});

test('flying fish burst out ahead of her in open water', () => { let most = 0; const n = watch({ seconds: 8, at: OPEN, call: ['flyers'], each: (c) => { most = Math.max(most, there(c, 'flyers')); } }); expect(most).toBeGreaterThan(2); expect(n.splashes.length).toBeGreaterThan(most); expect(n.pops).toEqual([]); });

describe('the hours of the clock', () => {
  test('at night no bird flies, and of the whale there is only the breath', () => { const seen = new Set<Kind>(), n = watch({ seconds: 70, fps: 15, hour: 22.5, call: ['pelicans', 'terns', 'whale'], each: (c) => { for (const k of ['pelicans', 'terns', 'whale'] as const) if (there(c, k)) seen.add(k); } }); expect([...seen]).toEqual([]); expect(n.heard.some((h) => h.what === 'whale')).toBe(true); });
  test('whoever is in the air when their hour ends finishes the flight', () => {
    const [, end] = LIFE.hours.pelicans, last = end! - 0.004; let after = 0; const n = watch({ seconds: 45, hour: last, call: ['pelicans'], each: (c, g, i) => { if (i === 30 * 8) g.clock.hour = end! + 0.01; if (i > 30 * 8) after += there(c, 'pelicans') ? 1 : 0; } }); expect(after).toBeGreaterThan(10); expect(there(n.life, 'pelicans')).toBe(0); expect(n.pops).toEqual([]);
  });
});

describe('nobody sees how it is done', () => {
  test.each([[7, 9.5, 30, FIRST], [3, 17.3, 60, FIRST], [5, 18.3, 10, SEA], [11, 7, 20, SEA]] as const)('seed %i at %f h with %i pictures a second', (seed, hour, fps, layout) => {
    const n = watch({ seconds: 70, seed, hour, fps, layout, call: ['pelicans', 'dolphins', 'whale', 'flyers'], each: (c, _g, i) => { if (i === Math.round(fps * 35)) { c.call('pelicans'); c.call('dolphins'); } for (const k of KINDS) for (const o of poses(c, k)) if (!Number.isFinite(o.x + o.y + o.z + o.yaw + o.pitch + o.roll + o.size)) throw new Error(`${k} is nowhere`); } });
    expect(n.pops).toEqual([]); expect(n.leaps).toEqual([]);
    expect(n.toHer.pelicans).toBeGreaterThan(LIFE.pelicans.fromHer); expect(n.toHer.dolphins).toBeGreaterThan(LIFE.dolphins.fromHer * 0.95); expect(n.toHer.terns).toBeGreaterThan(LIFE.terns.fromHer); expect(n.toHer.whale).toBeGreaterThan(60); expect(n.toLens.pelicans).toBeGreaterThan(LIFE.pelicans.fromLens * 0.95); expect(n.toLens.dolphins).toBeGreaterThan(LIFE.dolphins.fromLens * 0.95); expect(n.toLens.terns).toBeGreaterThan(LIFE.terns.fromLens * 0.95);
  }, LONG);
});

test.each(deepOnes(SEA.reefs).slice(0, 2).map((r) => [r.name ?? '']))('beside a giant they know how high it is and how far its foam reaches: %s', (reef) => {
  let big = 0, drowned = 0; const n = watch({ seconds: 45, seed: 4, at: { reef }, layout: SEA, call: ['pelicans', 'dolphins'], each: (c, g) => { big = Math.max(big, g.board.o.big); for (const b of c.pelicans.birds) if (b.pose.size > 0 && b.pose.y < c.senses.water(b.pose.x, b.pose.z)) drowned++; } });
  expect(big).toBeGreaterThan(2.5); expect(drowned).toBe(0); expect(n.pops).toEqual([]); expect(n.leaps).toEqual([]); expect(n.toHer.dolphins).toBeGreaterThan(LIFE.dolphins.fromHer * 0.95); expect(n.seen.pelicans).toBeGreaterThan(10);
}, LONG);

test('the same seed is the same evening, another seed another', () => {
  const trace = (seed: number, own = seed): string => { const out: string[] = []; watch({ seconds: 20, seed: own, call: ['pelicans', 'dolphins'], each: (c, _g, i) => { if (i % 60 === 0) out.push(KINDS.flatMap((k) => poses(c, k)).map((o) => `${o.x.toFixed(3)},${o.y.toFixed(3)},${o.size.toFixed(2)}`).join(' ')); } }); return out.join('|'); }; const a = trace(7); expect(trace(7)).toBe(a); expect(trace(8)).not.toBe(a);
}, LONG);

test('when she is put somewhere else everyone starts anew', () => {
  let moved = false, left = -1; watch({ seconds: 20, call: ['pelicans', 'dolphins'], each: (c, g, i) => { if (i === 420) g.start(2400, 2600); if (c.senses.moved && i > 0) { moved = true; left = there(c, 'pelicans') + there(c, 'dolphins'); } } }); expect(moved).toBe(true); expect(left).toBe(0);
});
