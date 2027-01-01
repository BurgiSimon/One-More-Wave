// What stands and lies on the beaches (art bible 7): each beach by its own set, everything on dry land, every shadow has room, and little enough of it for a phone.
import { describe, expect, test } from 'vitest';
import data from '../../../data/places.json' with { type: 'json' };
import { makeRng } from '../../../src/core/rng.ts';
import { land } from '../../../src/places/land.ts';
import { Casts, CASTS } from '../../../src/places/shade.ts';
import { KIND, Shape } from '../../../src/gfx/shape.ts';
import { nets } from '../../../src/places/dress.ts';
import { bush } from '../../../src/places/growth.ts';
import { furnish } from '../../../src/places/sites.ts';
import { onPath, turfAt } from '../../../src/places/turf.ts';
import { SEA } from '../../../src/world/layout.ts';
import { heightOf } from '../../../src/world/terrain.ts';

interface Set { readonly huts: readonly { readonly kind: string; readonly late: number }[]; readonly things: readonly { readonly what: string; readonly beach?: readonly number[] }[] }
const sites = data.sites as unknown as Record<string, Set>;
/** The island with all its furniture; `faces` counts what stands on it, `far` what of that is also drawn from far away and while she sits. */
const furnished = SEA.islands.filter((i) => i.beach).map((i) => { const s = new Shape(), g = land(i, s), casts = new Casts(), lights = furnish(i, s, makeRng(708 + i.id), SEA.rocks, casts, g.shore); return { i, casts, lights, set: sites[i.look]!, faces: (s.index.length + s.extra.length - g.fine) / 3, far: (s.index.length - g.fine) / 3 }; });
const each = furnished.map((f) => [f.i.name, f] as const);

describe('the beaches', () => {
  test('are known by what lies on them', () => { const own = furnished.map((f) => f.set.things.map((t) => t.what).filter((w) => !['trunk', 'grove', 'stone'].includes(w))); for (const [k, a] of own.entries()) { expect(a.length).toBeGreaterThan(1); for (const b of own.slice(k + 1)) expect(a.filter((w) => b.includes(w))).toEqual([]); } });
  test.each(each)('%s has huts of different kinds whose lamps are not lit together', (_n, { set, lights }) => { expect(new Set(set.huts.map((h) => h.kind)).size).toBe(set.huts.length); const suns = lights.huts.map((h) => h.sun); expect(suns.length).toBe(set.huts.length); expect(Math.max(...suns) - Math.min(...suns)).toBeGreaterThan(1); });
  test.each(each)('%s: everything stands on dry land', (_n, { i, set }) => { const b = i.beach!, ox = Math.cos(b.yaw), oz = Math.sin(b.yaw); for (const t of set.things) if (t.beach) { const [u, v] = t.beach as [number, number]; expect(heightOf(i, b.x - ox * v - oz * u, b.z - oz * v + ox * u), t.what).toBeGreaterThan(t.what === 'posts' ? 0.05 : 0.6); } });
  test.each(each)('%s: no shadow is left out for want of room', (_n, { casts }) => { expect(casts.count).toBeGreaterThan(5); expect(casts.count).toBeLessThan(CASTS); });
  test.each(each)('%s: a path leads from the fire to a hut', (_n, { lights }) => { const w = lights.way!, a = onPath(w, 0), b = onPath(w, 1); expect(Math.hypot(a.u - w[0], a.v - w[1])).toBeLessThan(0.01); expect(Math.hypot(b.u - w[2], b.v - w[3])).toBeLessThan(0.01); expect(w[3] - w[1]).toBeGreaterThan(12); });
  test.each(each)('%s: every group of palms given for it stands', (_n, { i, casts, set }) => { const palms = (set as unknown as { palms: { beach?: number[]; n: number }[] }).palms.filter((p) => p.beach || i.look === 'cay').length * 2, others = set.huts.length + set.things.filter((t) => !['posts', 'cairn', 'stone', 'grove'].includes(t.what)).length; expect(casts.count).toBeGreaterThanOrEqual(others + palms); });
  test.each(each)('%s: as much as a phone can draw while she sits there', (_n, f) => { expect(f.far).toBeLessThan({ green: 2500, cay: 3200, head: 2130 }[f.i.look as 'green' | 'cay' | 'head']); expect(f.faces).toBeLessThan(9000); }); // what 40 000 triangles leave for it, measured upright at 390 x 844
});

describe('nothing lies alone on open sand', () => {
  test.each(each)('%s: no spot of grass far out before the border', (_n, { i }) => {
    const b = i.beach!, ox = Math.cos(b.yaw), oz = Math.sin(b.yaw), step = 0.5, U = 80, V = 80, cay = i.look === 'cay', grass = (a: number, c: number): boolean => { const u = (a - U / 2) * step, v = c * step, x = b.x - i.x - ox * v - oz * u, z = b.z - i.z - oz * v + ox * u; return turfAt(x, z, u, cay ? heightOf(i, i.x + x, i.z + z) * 12 : v) > 0.25; }; // over the fringe of blades
    const seen = new Set<number>(), fill = (from: [number, number]): number => { const open = [from]; let n = 0; seen.add(from[0] * 1000 + from[1]); while (open.length) { const [a, c] = open.pop()!; n++; for (const [p, q] of [[a + 1, c], [a - 1, c], [a, c + 1], [a, c - 1]] as const) { const k = p * 1000 + q; if (p < 0 || q < 0 || p > U || q > V || seen.has(k) || !grass(p, q)) continue; seen.add(k); open.push([p, q]); } } return n; };
    fill([U / 2, V]); /* all grass that hangs together with the land behind the beach */ const border = [...seen].map((k) => [Math.floor(k / 1000), k % 1000] as const), far = (a: number, c: number): number => Math.min(...border.map(([p, q]) => Math.hypot(p - a, q - c))) * step;
    for (let a = 0; a <= U; a++) for (let c = 0; c <= V; c++) if (Math.abs(a - U / 2) * step < 20 && !seen.has(a * 1000 + c) && grass(a, c)) expect(far(a, c), `${(a - U / 2) * step} along, ${c * step} inland: metres from the border`).toBeLessThan(3);
  });
});

test('a bush is one card of two triangles that knows how the ground slopes under it', () => {
  const s = new Shape(); bush(s, makeRng(3), 10, 20, 3, 0.5, (x, z) => 2 + 0.3 * x - 0.1 * z, true); expect(s.index.length).toBe(6); expect(s.extra.length).toBe(0); for (let k = 0; k < 4; k++) { expect(s.paint[k * 4]).toBeCloseTo(0.3, 6); expect(s.paint[k * 4 + 1]).toBeCloseTo(-0.1, 6); expect(s.pos[k * 3 + 1]).toBeCloseTo(3 + 3 * data.groves.up, 6); }
});

test('by night the threads of the nets are lighter than the hill behind them, and darker than their poles', () => {
  const s = new Shape(), light = (c: ArrayLike<number>): number => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!, all: { threads: boolean; light: number }[] = []; nets(s, makeRng(3), 6); for (let k = 0; k < s.count; k++) { const threads = s.paint[k * 4 + 3] === KIND.cloth && s.more[k * 4 + 1]! > 1.5, c = s.paint.slice(k * 4, k * 4 + 3); all.push({ threads, light: light(threads ? c.map((v, i) => v + (data.nets.salt[i]! - v) * data.nets.night) : c) }); }
  const /** The lightest paint of rock and of meadow in src/places/paint.ts. */ hill = Math.max(light([0.270, 0.198, 0.156]), light([0.112 * 1.9, 0.212 * 1.42, 0.068 * 1.05])), threads = all.filter((c) => c.threads).map((c) => c.light), poles = all.filter((c) => !c.threads).map((c) => c.light); expect(threads.length).toBeGreaterThan(20); expect(Math.min(...threads)).toBeGreaterThan(hill * 1.1); expect(Math.max(...threads)).toBeLessThan(Math.min(...poles) * 0.85);
});

describe('the border of the grass', () => {
  test('is sand at the water and grass far inland, and comes down to the rock at both ends', () => { for (let k = 0; k < 60; k++) { const x = k * 7.3, z = k * -4.1; expect(turfAt(x, z, 0, 4)).toBeLessThan(0); expect(turfAt(x, z, 0, 60)).toBeGreaterThan(0); expect(turfAt(x, z, 34, 24) - turfAt(x, z, 0, 24)).toBeCloseTo(data.turf.horns, 5); } });
});
