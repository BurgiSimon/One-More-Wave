import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import type { Moment } from '../../../src/game/moment.ts';
import { hushed, inPicture, whereIs, Witness } from '../../../src/ui/hints.ts';
import { behind, COLS, contrast, INK, luminance, PAPER, ROWS, shaded, shadeFor, toneFor } from '../../../src/ui/shade.ts';
import { Captions, farFrom, PlaceNames } from '../../../src/ui/words.ts';
import { SEA } from '../../../src/world/layout.ts';

const P = data.place, C = data.caption, DT = 0.05, SIZE = { w: 0.2, h: 0.06 }, grey = (g: number): number => luminance(g / 255, g / 255, g / 255);
beforeEach(() => { keepIn({ getItem: () => null, setItem: () => {}, removeItem: () => {} }); }); afterEach(() => { keepIn(null); });

describe('shade: every word has its contrast', () => {
  test('small words: 4.5 to 1 over every grey', () => { for (let g = 0; g <= 255; g++) expect(contrast(PAPER, grey(shaded(g, shadeFor(g))))).toBeGreaterThanOrEqual(4.5); });
  test('never more shade than needed: the numbers of the design', () => { expect(shadeFor(255)).toBeCloseTo(0.64, 2); expect(shadeFor(20)).toBe(0.12); expect(shadeFor(112)).toBe(0.12); expect(shadeFor(190)).toBeCloseTo(0.5, 2); });
  test('names of places: 3 to 1, whatever lies behind', () => {
    for (let a = 0; a <= 255; a += 5) for (let b = a; b <= 255; b += 5) { const tone = toneFor({ dark: grey(a), light: grey(b), p95: b }); if (tone === 'shade') { expect(contrast(PAPER, grey(shaded(b, shadeFor(b))))).toBeGreaterThanOrEqual(3); continue; } const own = tone === 'ink' ? INK : PAPER; expect(Math.min(contrast(own, grey(a)), contrast(own, grey(b)))).toBeGreaterThanOrEqual(3); }
  });
  test('a box is read from the right rows: the copy begins at the bottom', () => {
    const copy = new Uint8Array(COLS * ROWS * 4); for (let i = 0; i < COLS; i++) copy.set([255, 255, 255, 255], ((ROWS - 1) * COLS + i) * 4); // the top row is white
    expect(behind(copy, 0, 0, 1, 0.05).p95).toBe(255); expect(behind(copy, 0, 0.9, 1, 0.1)).toEqual({ dark: 0, light: 0, p95: 0 }); expect(behind(copy, 0, 0, 1, 1).light).toBe(1); expect(behind(copy, -5, -5, 0.1, 0.1).p95).toBe(255); expect(behind(copy, 2, 2, 1, 1).p95).toBe(0);
  });
  test('glints count: the lighter parts of a dark place decide', () => { const copy = new Uint8Array(COLS * ROWS * 4); for (let i = 0; i < COLS * ROWS; i++) copy.set([30, 40, 60, 210], i * 4); expect(behind(copy, 0.3, 0.8, 0.4, 0.1).p95).toBe(210); });
});

/** A game with her at (x, z) and the lens beside her, looking along `yaw`. */
function at(x: number, z: number, yaw: number): Game { const g = new Game(SEA, 7); g.flow.stage = 'play'; look(g, x, z, yaw); return g; }
function look(g: Game, x: number, z: number, yaw: number): void { g.board.p.x = x; g.board.p.z = z; g.board.p.y = 0; Object.assign(g.lens, { yaw, pitch: 0, fov: 50, aspect: 16 / 9 }); Object.assign(g.lens.eye, { x, y: 2.5, z }); g.moment.dt = DT; }
const lamp = SEA.names.find((n) => n.name === 'Old Lamp')!;

describe('left, right, ahead, behind', () => {
  test('seen from the lens', () => { const { lens } = at(500, 500, 0); expect([whereIs(lens, 600, 500), whereIs(lens, 500, 600), whereIs(lens, 500, 400), whereIs(lens, 400, 500)]).toEqual(['ahead', 'right', 'left', 'behind']); });
  test('over the seam of the sea', () => { const { lens } = at(5, 5, Math.PI); expect(whereIs(lens, -40, 5)).toBe('ahead'); const out = { x: 0, y: 0 }; expect(inPicture(lens, -40, 2.5, 5, out)).toBe(true); expect(out.x).toBeCloseTo(0.5); expect(out.y).toBeCloseTo(0.5); expect(inPicture(lens, 60, 2.5, 5, out)).toBe(false); });
  test('the picture: right is right, up is up', () => { const { lens } = at(500, 500, 0), out = { x: 0, y: 0 }; inPicture(lens, 600, 12.5, 520, out); expect(out.x).toBeGreaterThan(0.5); expect(out.y).toBeLessThan(0.5); });
});

describe('names of places', () => {
  const near = (): Game => at(lamp.x - 170, lamp.z, 0);
  const run = (g: Game, n: PlaceNames, sec: number, free = true): string[] => { const said: string[] = []; for (let t = 0; t < sec; t += DT) { const s = n.step(g.moment, free, SIZE); if (s && s.age === 0) said.push(s.place.name); } return said; };
  test('a place near and in the picture says its name, for 6 s', () => { const g = near(), n = new PlaceNames(); expect(n.step(g.moment, true, SIZE)?.place.name).toBe('Old Lamp'); let t = 0; while (n.step(g.moment, true, SIZE) && t < 20) t += DT; expect(t).toBeCloseTo(P.in + P.stay + P.out, 0); });
  test('it stands over the place, inside the picture', () => { const g = near(), n = new PlaceNames(), s = n.step(g.moment, true, SIZE)!, top = { x: 0, y: 0 }; inPicture(g.lens, lamp.x, lamp.top, lamp.z, top); expect(s.x).toBeCloseTo(top.x); expect(s.y).toBeCloseTo(top.y - P.over - SIZE.h / 2); for (const yaw of [0.3, 0.6, -0.6]) { g.lens.yaw = yaw; for (let i = 0; i < 20; i++) n.step(g.moment, true, SIZE); if (!n.now) break; expect(n.now.x).toBeGreaterThan(SIZE.w / 2); expect(n.now.x).toBeLessThan(1 - SIZE.w / 2); } });
  test('not while a wave carries her or a hint speaks; it leaves when one begins', () => { const g = near(), n = new PlaceNames(); expect(run(g, n, 3, false)).toEqual([]); run(g, n, 2); expect(n.now).not.toBeNull(); run(g, n, P.out + 2 * DT, false); expect(n.now).toBeNull(); });
  test('the same place not again within ten minutes', () => { const g = near(), n = new PlaceNames(); expect(run(g, n, P.again + 30)).toEqual(['Old Lamp', 'Old Lamp']); expect(run(near(), new PlaceNames(), P.again - 10)).toEqual(['Old Lamp']); });
  test('nothing far away, at the side or behind', () => { expect(run(at(lamp.x - 420, lamp.z, 0), new PlaceNames(), 2)).not.toContain(lamp.name); expect(run(at(lamp.x - 170, lamp.z, 0.75), new PlaceNames(), 2)).not.toContain(lamp.name); expect(run(at(lamp.x - 170, lamp.z, Math.PI), new PlaceNames(), 2)).not.toContain(lamp.name); });
  test('a high island says its name from further away, while there is sky over it', () => { const gull = SEA.names.find((n) => n.name === 'Gull Island')!, i = SEA.islands.find((a) => a.name === gull.name)!; expect(run(at(gull.x - i.rx - 300, gull.z, 0), new PlaceNames(), 1)).toEqual(['Gull Island']); expect(run(at(gull.x - i.rx - 10, gull.z, 0), new PlaceNames(), 1)).toEqual([]); });
  test('reefs keep their names for the print', () => { const r = SEA.names.find((n) => n.name === 'Slow Sunday')!; expect(run(at(r.x - 60, r.z, 0), new PlaceNames(), 2)).toEqual([]); });
  test('islands are measured from the shore', () => { const g = at(0, 0, 0); for (const n of SEA.names.filter((a) => a.kind === 'island')) { const i = SEA.islands.find((a) => a.name === n.name)!; expect(farFrom(g.world, n, n.x + i.rx + 50, n.z)).toBeCloseTo(50); expect(farFrom(g.world, n, n.x, n.z)).toBe(0); } });
});

describe('captions', () => {
  const quiet = (): Game => { const g = at(872, 700, 0); g.world.sea.breaks.length = 0; return g; };
  const say = (g: Game, c: Captions, sec: number): string[] => { const all: string[] = []; for (let t = 0; t < sec; t += DT) { const w = c.step(g.moment); if (w && all[all.length - 1] !== w) all.push(w); g.moment.heard.length = 0; } return all; };
  test('what, then where, at once, for 3 s', () => { const g = quiet(), c = new Captions(); g.moment.heard.push({ what: 'bell', x: 872, y: 2, z: 600 }); expect(c.step(g.moment)).toBe('Bell to the left'); g.moment.heard.length = 0; let t = 0; while (c.step(g.moment)) t += DT; expect(t).toBeCloseTo(C.stay, 0); });
  test('the same news not again within 6 s, and other news waits its turn', () => {
    const g = quiet(), c = new Captions(), said: { w: string; t: number }[] = []; let was = ''; for (let t = 0; t < 14; t += DT) { g.moment.heard.length = 0; if (Math.round(t / DT) % 40 === 0) g.moment.heard.push({ what: 'bell', x: 872, y: 2, z: 600 }); if (t > 2 && t < 2 + DT * 1.5) g.moment.heard.push({ what: 'whale', x: 872, y: 0, z: 900 }); const w = c.step(g.moment); if (w && w !== was) said.push({ w, t }); was = w; }
    expect(said.map((s) => s.w)).toEqual(['Bell to the left', 'Whale to the right', 'Bell to the left']); expect(said[2]!.t - said[0]!.t).toBeGreaterThanOrEqual(C.again - DT);
  });
  test('nothing about what is too far to matter, or a splash', () => { const g = quiet(), c = new Captions(); g.moment.heard.push({ what: 'gull', x: 872, y: 20, z: 1100 }, { what: 'splash', x: 875, y: 0, z: 700 }); expect(say(g, c, 1)).toEqual([]); });
  test('a wave that breaks outside the picture is named, one in the picture is not', () => {
    const g = new Game(SEA, 7); g.flow.stage = 'play'; expect(g.startOnWave(600, 700, 300)).toBe(true); const b = g.world.sea.breaks.find((q) => q.born && (q.powerR >= 0.5 || q.powerL >= 0.5))!, right = b.powerR >= 0.5, x = right ? b.xr : b.xl, z = g.world.sea.crestZ(b.line, x); g.board.o.st.brk = null;
    g.world.sea.breaks.length = 0; g.world.sea.breaks.push(b); look(g, x - 60, z, Math.PI); g.board.o.st.brk = null; expect(say(g, new Captions(), 1)).toEqual([`A wave breaks behind you`]); look(g, x - 60, z, 0); if (right !== b.powerL >= 0.5) expect(say(g, new Captions(), 1)).toEqual([]);
  });
  test('a fire near her is told once', () => { const b = SEA.beaches[0]!, g = at(b.x - 80, b.z, 0), c = new Captions(); g.world.sea.breaks.length = 0; const said: string[] = []; for (let i = 0; i < 3; i++) said.push(...say(g, c, 8)); expect(said).toEqual(['A fire ahead']); });
});

describe('the witness', () => {
  /** Lets the ghost ride for a while under the eyes of a witness. */
  const ride = (sec: number, each?: (w: Witness, m: Moment) => void, reef = 'Drumskin'): Witness => { const g = new Game(SEA, 7), w = new Witness(); g.flow.stage = 'play'; const { x, z } = SEA.reefs.find((r) => r.name === reef)!; expect(g.startOnWave(x, z, 300)).toBe(true); g.parts.push({ update(m) { w.look(m); each?.(w, m); } }); for (let i = 0; i < sec * 30; i++) g.step(1 / 30); return w; };
  test('a good rider climbs and drops enough within a minute', () => { const w = ride(60); expect(w.climbed).toBeGreaterThan(1.5); expect(w.dropped).toBeGreaterThan(1.5); expect(w.since).toBeGreaterThan(59); });
  test('only standing up out of a heavy turn counts, not out of an easy one', () => {
    const turn = (load: number): boolean => { const g = at(500, 500, 0), w = new Witness(); for (let t = 0; t < data.hintWhen.lentFor + 0.1; t += DT) { g.moment.dt = DT; w.look(g.moment); } g.board.load = load; w.look(g.moment); g.board.load = 1; g.moment.events.push({ e: 'surge', v: 1 }); w.look(g.moment); return w.surged; }; expect(turn(1.15)).toBe(false); expect(turn(data.hintWhen.lowLoad + 0.4)).toBe(true); expect(turn(2.3)).toBe(true);
  });
  test('at a hollow reef the tube is told before it is there', () => { let told = -1, there = -1; ride(20, (w, m) => { if (told < 0 && w.throwing()) told = m.t; if (there < 0 && w.covered) there = m.t; }, 'Organ Pipes'); expect(told).toBeGreaterThanOrEqual(0); expect(there).toBeGreaterThan(told + 0.5); });
  test('it knows how long ago a wave let go of her, also after a ride too short to count', () => { const g = at(500, 500, 0), w = new Witness(), look = (carried: boolean, sec: number): number => { g.clock.carried = carried; g.clock.ride = 1; for (let t = 0; t < sec - DT / 2; t += DT) w.look(g.moment); return w.sinceWave; }; expect(look(false, 3)).toBe(-1); expect(look(true, 1)).toBe(-1); expect(look(false, 2)).toBeCloseTo(2, 0); expect(w.rides).toBe(0); expect(hushed(w)).toBe(true); expect(look(false, 2.2)).toBeGreaterThan(4); expect(hushed(w)).toBe(false); look(true, 1); look(false, 1); expect(hushed(w)).toBe(true); look(true, 1); expect(hushed(w)).toBe(false); });
  test('she stands on a breaking face only where one can climb: on the wave, 3 to 40 m from the curl', () => { const g = at(500, 500, 0), w = new Witness(), b = g.board, on = (amp: number, d: number, s = -5): boolean => { Object.assign(b.o.st, { amp, d, near: d }); b.s = b.o.r = s; return w.look(g.moment).standing; }; expect([on(0.8, 10), on(0.36, 3), on(0.8, 40)]).toEqual([true, true, true]); expect([on(0.3, 10), on(0.8, 2.5), on(0.8, 41), on(0.8, 10, 12)]).toEqual([false, false, false, false]); });
  test('slow on open water counts, sitting down to rest does not', () => { const g = at(500, 500, 0), w = new Witness(), b = g.board, look = (sec: number, sitting: number): number => { b.sitting = sitting; for (let t = 0; t < sec - DT / 2; t += DT) w.look(g.moment); return w.slow; }; b.o.st.amp = 0; b.speed = 5.5; expect(look(3, 0)).toBeCloseTo(3, 0); expect(look(3, 0.1)).toBe(0); b.speed = data.hintWhen.glideSlow; expect(look(3, 0)).toBe(0); });
  test('nothing counts while the menu is open', () => { const g = new Game(SEA, 7), w = new Witness(); g.flow.stage = 'play'; g.flow.over = 'menu'; g.moment.dt = 1; w.look(g.moment); expect([w.playing, w.menu, w.since]).toEqual([false, true, -1]); });
});
