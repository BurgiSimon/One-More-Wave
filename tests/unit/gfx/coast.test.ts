// The shore as the water before it knows it: measured where the land really ends, and in time with the tongues on the sand (places-001).
import { beforeAll, describe, expect, test } from 'vitest';
import data from '../../../data/shore.json' with { type: 'json' };
import { mod, smooth } from '../../../src/core/math.ts';
import { CELLS, COAST, reachOf, survey, type Survey } from '../../../src/gfx/coast.ts';
import { Shape } from '../../../src/gfx/shape.ts';
import { FRAGMENT } from '../../../src/gfx/water.ts';
import { land } from '../../../src/places/land.ts';
import type { Isle } from '../../../src/sea/ground.ts';
import { ahead, crestAge, passed, PERIOD } from '../../../src/sea/runup.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

const world = new World(SEA, 7), { sea } = world, isles = world.ground.islands, /** Lines of swell in the whole sea. */ LINES = 24;
const measured = new Map<Isle, { s: Survey; steps: number }>();
beforeAll(() => { for (const i of isles) { const go = survey(i, sea); let steps = 0; for (;;) { const r = go.next(); steps++; if (r.done) { measured.set(i, { s: r.value, steps }); break; } } } });
/** Every cell of an island's picture: its middle in the world, and where its four numbers begin. */
const cells = (i: Isle, each: (x: number, z: number, o: number) => void): void => { const R = reachOf(i), c = (2 * R) / CELLS; for (let j = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++) each(i.x + (k + 0.5) * c - R, i.z + (j + 0.5) * c - R, (j * CELLS + k) * 4); };

describe('an island as the water before it knows it', () => {
  test('is measured a little in every picture, never at once', () => { for (const { steps } of measured.values()) expect(steps).toBeGreaterThan(CELLS / data.survey.rows); });
  test('has its edge where the land comes out of the water', () => { for (const i of isles) { const { shore, land } = measured.get(i)!.s; let dry = 0, wet = 0; cells(i, (x, z, o) => { const h = i.high(x, z); if (h > 0) dry++; else wet++; expect(h > 0 ? -shore[o]! : shore[o]!).toBeGreaterThanOrEqual(0); /* nought where a cell lies right on the edge */ expect(land[o]).toBeCloseTo(Math.max(h, -3), 4); }); expect(dry).toBeGreaterThan(20); expect(wet).toBeGreaterThan(20); } });
  test('says how far that edge is: walking so far toward it one stands at it', () => {
    for (const i of isles) { const { shore } = measured.get(i)!.s, cell = (2 * reachOf(i)) / CELLS; let worst = 0; cells(i, (_x, _z, o) => { const q = o / 4, k = q % CELLS, j = (q - k) / CELLS; if (k < 1 || j < 1 || k > CELLS - 2 || j > CELLS - 2) return; for (const n of [o + 4, o + CELLS * 4]) worst = Math.max(worst, Math.abs(shore[n]! - shore[o]!)); }); expect(worst).toBeLessThan(cell * 1.6); } // two neighbours never differ by more than the way between them
  });
  test('knows sand from rock: a beach has both numbers right in front of it', () => { for (const b of SEA.beaches) { const isle = SEA.islands.findIndex((q) => q.name === b.island), i = isles[isle]!, { shore } = measured.get(i)!.s; let best = 1e9, soft = -1; cells(i, (x, z, o) => { const d = Math.hypot(x - b.x, z - b.z); if (d < best) { best = d; soft = shore[o + 2]!; } }); expect(soft, b.name).toBeGreaterThan(0.95); } });
});

describe('the low surf comes in with the tongue that runs up the sand', () => {
  test('both count the lines of swell alike, wherever the sea has come to', () => { for (const t of [0, 5.3, 200.1, 1234.5]) { sea.t = t; for (const i of isles) for (const [dx, dz] of [[0, i.rz], [i.rx, 0], [-i.rx, -i.rz]] as const) { const x = i.x + dx, z = i.z + dz, past = passed(sea, i.z) + ahead(sea, x, z, i.z), off = Math.abs(mod(past, 1) * PERIOD - crestAge(sea, x, z)); expect(Math.min(off, PERIOD - off)).toBeLessThan(1e-6); } } });
  test('a copy of an island beyond the end of the sea has the same surf', () => { sea.t = 77; const i = isles[0]!, far = 2496; expect(passed(sea, i.z + far)).toBeCloseTo(passed(sea, i.z), 6); expect(passed(sea, i.z)).toBeLessThan(LINES); });
});

describe('on sand the sea thins out and never ends at a line (S2, B7)', () => {
  const { edge, swash } = data;
  /** What the shader makes of it: how deep the water is over the sand, from the picture of the shore. */ const deep = (far: number, high: number): number => far * swash.slope + high;
  test('it knows how deep it is over the sand, to a few centimetres, on every beach', () => {
    for (const b of SEA.beaches) { const i = isles[SEA.islands.findIndex((q) => q.name === b.island)]!, { shore } = measured.get(i)!.s; let many = 0; cells(i, (x, z, o) => { if (shore[o + 2]! < 0.95 || Math.hypot(x - b.x, z - b.z) > 22 || Math.abs(shore[o]!) > 5) return; many++; expect(Math.abs(deep(shore[o]!, 0) + i.high(x, z)), b.name).toBeLessThan(0.12); }); expect(many, b.name).toBeGreaterThan(8); }
  });
  test('where the water meets the sand nothing of it is left, whatever the lace does, and it is whole again within a board and a half', () => { expect(edge.from).toBeGreaterThanOrEqual(0); /* the lace only ever takes away */ expect(FRAGMENT).toMatch(/float ends = deep1 - [\d.]+ \* \(noise\(rest \* \.9\) \* \.45 \+ f2\.g \* \.3 \+ f3\.g \* \.25\)/); expect((edge.full + edge.uneven) / swash.slope).toBeLessThan(3.6); expect(edge.uneven).toBeGreaterThan(edge.full * 0.5); });
  test('the paint says so in its cover, and foam does not end at the line either', () => { const said = FRAGMENT.match(/float ends = deep1[^\n]*/)![0]; expect(FRAGMENT).toContain(`deep1 = sh.x * ${swash.slope.toFixed(4)} + vP.y`); expect(said).toMatch(/cover1 = min\(cover1, mix\(1\., max\(smoothstep\([\d.]+, [\d.]+, ends\), \.9 \* mask \* smoothstep\(0\., [\d.]+, ends\)\), clear1\)\)/); });
  /** How high the drawn ground lies at a place, metres; -99 where none is drawn. */
  const drawnAt = (s: Shape, x: number, z: number): number => { let y = -99; for (let f = 0; f < s.index.length; f += 3) { const [a, b, c] = [s.index[f]! * 3, s.index[f + 1]! * 3, s.index[f + 2]! * 3] as const, at = (o: number, k: number): number => s.pos[o + k]!, w = (at(b, 2) - at(c, 2)) * (at(a, 0) - at(c, 0)) + (at(c, 0) - at(b, 0)) * (at(a, 2) - at(c, 2)); if (Math.abs(w) < 1e-9) continue; const u = ((at(b, 2) - at(c, 2)) * (x - at(c, 0)) + (at(c, 0) - at(b, 0)) * (z - at(c, 2))) / w, v = ((at(c, 2) - at(a, 2)) * (x - at(c, 0)) + (at(a, 0) - at(c, 0)) * (z - at(c, 2))) / w; if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.max(y, u * at(a, 1) + v * at(b, 1) + (1 - u - v) * at(c, 1)); } return y; };
  test('wherever it thins out there is ground right under it, also past both ends of the sand: else one sees the sky through the sea', () => {
    const thins = (edge.full + edge.uneven + 0.12 /* the deepest trough before a beach */) / swash.slope;
    for (const b of SEA.beaches) { const k = SEA.islands.findIndex((q) => q.name === b.island), i = isles[k]!, { shore } = measured.get(i)!.s, s = new Shape(); land(SEA.islands[k]!, s); let many = 0; cells(i, (x, z, o) => { if (shore[o]! < 0 || shore[o]! > thins || shore[o + 2]! < edge.sand[0]! || Math.hypot(x - b.x, z - b.z) > 50) return; many++; expect(drawnAt(s, x - i.x, z - i.z) - deep(-shore[o]!, 0), `${b.name}, ${Math.round(x - b.x)}, ${Math.round(z - b.z)} from its middle`).toBeGreaterThan(-0.6); }); expect(many, b.name).toBeGreaterThan(10); }
  });
  test('it thins out only where the look that goes on under it meets the ground, and that is always so before the sand', () => {
    /** The rule of the shader: `down` metres down and `out` metres away from the shore for each metre the look goes on. */ const thin = (down: number, out: number): number => smooth(edge.meets[0]!, edge.meets[1]!, down - edge.falls * out);
    for (const far of [10, 30, 60, 100]) expect(thin(1.2 / far, -1), `${far} m before the sand`).toBe(1); /* past a tip, out to sea: the sand falls away faster than so flat a look */ for (const far of [10, 30, 60]) expect(thin(1.2 / far, 1), `${far} m behind a tip`).toBe(0); expect(edge.falls).toBeGreaterThan(swash.slope); expect(FRAGMENT).toContain(`V.y / flat1 - ${edge.falls.toFixed(4)} * clamp(out2, -1., 1.)`);
  });
  test('it takes that from the picture of the shore itself, one step on, and not from one point of the screen to the next: a graphics card reads between two cells in 256 steps only, and near by that made flickering blocks', () => {
    const cell = Math.max(...isles.map(reachOf)) * 2 / CELLS, coarse = cell / 256; expect(edge.step / coarse, 'steps of the card in one step on').toBeGreaterThan(50); expect(edge.step).toBeLessThan((edge.full + edge.uneven) / swash.slope); expect(FRAGMENT).toContain(`out2 = (shoreAt(vP.xz - V.xz / flat1 * ${edge.step.toFixed(4)}).x - sh.x) / ${edge.step.toFixed(4)}`);
  });
  test('nothing in the paint of the water stands on the screen', () => { expect(FRAGMENT).not.toContain('gl_FragCoord'); });
});

describe('what it costs the paint of the water', () => {
  test('two looks into pictures near a shore, both behind a gate that the open sea never passes', () => {
    expect(COAST.match(/texture(Lod)?\(/g)).toHaveLength(2); expect(COAST).toMatch(/uIsle\.w > \.004 [^;]*\? textureLod\(uShore/); expect(FRAGMENT).toMatch(/if \(shoal > \.004\) \{ vec4 land = landAt/); expect(FRAGMENT.match(/[^4] ?landAt\(/g)!.length).toBeLessThanOrEqual(2); expect(FRAGMENT.match(/= shoreAt\(/g)).toHaveLength(1);
  });
});

describe('what the pictures taught about the colour of the edge', () => {
  const { brim, damp, mirror } = data;
  test('the last metres are pale green over sand, never the brown of wet sand', () => { expect(brim.tint).toBeGreaterThanOrEqual(0.6); expect(brim.much).toBeLessThanOrEqual(brim.edge); });
  test('wet sand mirrors the pale band over the horizon, never the blue above it', () => { expect(damp.skyline).toBeLessThan(Math.tan((4 * Math.PI) / 180)); });
  test('at noon the land hardly lies in the water; at night it lies there half as light as it is, bluer, and only near the shore', () => { expect(mirror.noon).toBeLessThanOrEqual(0.12); expect(mirror.night.light).toBeLessThanOrEqual(0.5); expect(mirror.night.own).toBeLessThanOrEqual(0.5); expect(mirror.night.from).toBeLessThan(mirror.from * 0.6); expect(mirror.night.full).toBeLessThan(mirror.night.from); });
});
