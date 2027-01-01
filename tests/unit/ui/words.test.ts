import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import type { Moment } from '../../../src/game/moment.ts';
import { hushed, inPicture, roomFor, throwsSoon, whereIs, Witness } from '../../../src/ui/hints.ts';
import { behind, COLS, contrast, INK, litFor, luminance, PAPER, ROWS, shaded, shadeFor, stands, toneFor, toneThen, type Tone } from '../../../src/ui/shade.ts';
import { canRead, Captions, farFrom, PlaceNames, tight, type Shown } from '../../../src/ui/words.ts';
import { SEA } from '../../../src/world/layout.ts';

const P = data.place, C = data.caption, DT = 0.05, SIZE = { w: 0.2, h: 0.06 }, grey = (g: number): number => luminance(g / 255, g / 255, g / 255);
beforeEach(() => { keepIn({ getItem: () => null, setItem: () => {}, removeItem: () => {} }); }); afterEach(() => { keepIn(null); });

describe('shade: every word has its contrast', () => {
  test('small words: 4.5 to 1 over every grey', () => { for (let g = 0; g <= 255; g++) expect(contrast(PAPER, grey(shaded(g, shadeFor(g))))).toBeGreaterThanOrEqual(4.5); });
  test('never more shade than needed: the numbers of the design', () => { expect(shadeFor(255)).toBeCloseTo(0.64, 2); expect(shadeFor(20)).toBe(0.12); expect(shadeFor(112)).toBe(0.12); expect(shadeFor(190)).toBeCloseTo(0.5, 2); });
  test('names of places: 3 to 1, whatever lies behind', () => {
    for (let a = 0; a <= 255; a += 5) for (let b = a; b <= 255; b += 5) { const tone = toneFor({ dark: grey(a), light: grey(b), p95: b }); if (tone === 'shade') { expect(contrast(PAPER, grey(shaded(b, shadeFor(b))))).toBeGreaterThanOrEqual(3); continue; } const own = tone === 'ink' ? INK : PAPER; expect(Math.min(contrast(own, grey(a)), contrast(own, grey(b)))).toBeGreaterThanOrEqual(3); }
  });
  test('no name turns from dark to light while it is read: paper gets a shade, ink a light around it that is whole where ink alone is lost, and none under a clear sky', () => {
    for (let a = 0; a <= 255; a += 5) for (let b = a; b <= 255; b += 5) { const sky = { dark: grey(a), light: grey(b), p95: b }; for (const was of ['ink', 'paper', 'shade'] as Tone[]) expect(toneThen(was, sky) === 'ink').toBe(was === 'ink'); if (!stands('ink', sky)) expect(litFor(sky)).toBe(1); if (sky.dark >= 0.25) expect(litFor(sky)).toBe(0); if (!stands('paper', sky)) expect(toneThen('paper', sky)).toBe('shade'); }
  });
  test('ink or paper that no longer stands out from the sky is found out: at exactly 3 to 1', () => { for (let g = 0; g <= 255; g++) { const b = { dark: grey(g), light: grey(g), p95: g }; for (const [tone, own] of [['ink', INK], ['paper', PAPER]] as const) if (stands(tone, b)) expect(contrast(own, grey(g))).toBeGreaterThanOrEqual(2.99); expect(stands(toneFor(b), b)).toBe(true); } expect(stands('ink', { dark: 0.03, light: 0.05, p95: 60 })).toBe(false); expect(stands('shade', { dark: 0, light: 1, p95: 255 })).toBe(true); });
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

test('words stand on the side of the picture where she is not; above her where it is upright', () => {
  const g = at(500, 500, 0), side = (off: number, aspect = 16 / 9): string => { g.lens.aspect = aspect; g.lens.eye.x = 490; g.lens.yaw = -off; return roomFor(g.moment); }; expect(side(0)).toBe('right'); expect(side(-0.3)).toBe('right'); expect(side(0.3)).toBe('left'); expect(side(0.3, 390 / 844)).toBe('middle');
  expect(side(0.05), 'she stands at 0.53, and her board reaches further').toBe('left'); // at rest the lens has her just right of the middle: the words at the right lay on her tail
  const d = g.light.at(17.4).sunDir, sun = Math.atan2(d.z, d.x), top = (off: number): string => { Object.assign(g.lens, { aspect: 844 / 390, yaw: sun - off, pitch: 0 }); return roomFor(g.moment, true); }; expect([top(0.3), top(-0.3)]).toEqual(['left', 'right']);
});

test('where the low row does not hold a hint and a caption side by side, words stand at the top', () => {
  const size = (w: number, h: number, large: boolean): number => (large ? 1.3 : 1) * Math.min(28, Math.max(16, 13 + 0.0102 * Math.min(w, h))), up = (w: number, h: number): boolean[] => [false, true].map((large) => tight(w, h, size(w, h, large))); // as in words.css: normal, large
  for (const [w, h] of [[568, 320], [600, 600], [700, 700], [1000, 300]] as const) expect(up(w, h), `${w} x ${h}`).toEqual([false, true]); for (const [w, h] of [[640, 360], [740, 360], [844, 390], [1024, 768], [1280, 720], [1920, 1080]] as const) expect(up(w, h), `${w} x ${h}`).toEqual([false, false]); for (const [w, h] of [[400, 225], [480, 270], [480, 480]] as const) expect(up(w, h), `${w} x ${h}`).toEqual([true, true]);
});

describe('names of places', () => {
  const near = (): Game => at(lamp.x - 170, lamp.z, 0);
  /** Lets it stand in the picture until its name comes. */
  const wait = (g: Game, n: PlaceNames, size = SIZE): Shown | null => { for (let t = 0; t < 2 && !n.now; t += DT) n.step(g.moment, true, size); return n.now; };
  const run = (g: Game, n: PlaceNames, sec: number, free = true): string[] => { const said: string[] = []; for (let t = 0; t < sec; t += DT) { const s = n.step(g.moment, free, SIZE); if (s && s.age === 0) said.push(s.place.name); } return said; };
  test('a place near and in the picture says its name, for 6 s', () => { const g = near(), n = new PlaceNames(); expect(wait(g, n)?.place.name).toBe('Old Lamp'); let t = 0; while (n.step(g.moment, true, SIZE) && t < 20) t += DT; expect(t).toBeCloseTo(P.in + P.stay + P.out, 0); });
  test('it stands over the place, inside the picture', () => { const g = near(), n = new PlaceNames(), s = wait(g, n)!, top = { x: 0, y: 0 }; inPicture(g.lens, lamp.x, lamp.top, lamp.z, top); expect(s.x).toBeCloseTo(top.x); expect(s.y).toBeCloseTo(top.y - P.over - SIZE.h / 2); for (const yaw of [0.3, 0.6, -0.6]) { g.lens.yaw = yaw; for (let i = 0; i < 20; i++) n.step(g.moment, true, SIZE); if (!n.now) break; expect(n.now.x).toBeGreaterThan(SIZE.w / 2); expect(n.now.x).toBeLessThan(1 - SIZE.w / 2); } });
  test('not while a wave carries her or a hint speaks; it leaves when one begins', () => { const g = near(), n = new PlaceNames(); expect(run(g, n, 3, false)).toEqual([]); run(g, n, 2); expect(n.now).not.toBeNull(); n.step(g.moment, false, SIZE, false, true); expect(n.now!.age).toBe(P.in + P.stay); run(g, n, P.out + 2 * DT, false); expect(n.now).toBeNull(); });
  test('nobody has to read a name in haste: when a wave takes her or the lens swings away it stays until it could be read, and no longer', () => { for (const [free, yaw] of [[false, 0], [true, 1.4]] as const) { const g = near(), n = new PlaceNames(), s = wait(g, n)!; g.lens.yaw = yaw; let t = 0; while (s.age < P.in + P.stay && t < 9) { n.step(g.moment, free, SIZE); t += DT; } expect(t - P.in / 2, 'seconds half there or more').toBeGreaterThan(1.3 - DT); expect(t).toBeLessThan(2); } });
  test('the same place not again within ten minutes', () => { const g = near(), n = new PlaceNames(); expect(run(g, n, P.again + 30)).toEqual(['Old Lamp', 'Old Lamp']); expect(run(near(), new PlaceNames(), P.again - 10)).toEqual(['Old Lamp']); });
  test('nothing far away, at the side or behind', () => { expect(run(at(lamp.x - 420, lamp.z, 0), new PlaceNames(), 2)).not.toContain(lamp.name); expect(run(at(lamp.x - 170, lamp.z, 0.75), new PlaceNames(), 2)).not.toContain(lamp.name); expect(run(at(lamp.x - 170, lamp.z, Math.PI), new PlaceNames(), 2)).not.toContain(lamp.name); });
  test('a high island says its name from further away, while there is sky over it', () => { const gull = SEA.names.find((n) => n.name === 'Gull Island')!, i = SEA.islands.find((a) => a.name === gull.name)!; expect(run(at(gull.x - i.rx - 300, gull.z, 0), new PlaceNames(), 1)).toEqual(['Gull Island']); expect(run(at(gull.x - i.rx - 10, gull.z, 0), new PlaceNames(), 1)).toEqual([]); });
  test('reefs keep their names for the print', () => { const r = SEA.names.find((n) => n.name === 'Slow Sunday')!; expect(run(at(r.x - 60, r.z, 0), new PlaceNames(), 2)).toEqual([]); });
  test('a place the lens only swings past says nothing', () => { const g = near(), n = new PlaceNames(); for (let t = 0; t < 6; t += DT) { g.lens.yaw = -1.5 + t * 2.2; n.step(g.moment, true, SIZE); if (Math.abs(g.lens.yaw) < 0.8) expect(n.now?.place.name).not.toBe('Old Lamp'); } });
  test('the name goes when its place has left the picture', () => { const g = near(), n = new PlaceNames(); wait(g, n); g.lens.yaw = 1.4; let t = 0; while (n.step(g.moment, true, SIZE) && t < 9) t += DT; expect(t).toBeLessThan(canRead('Old Lamp') + P.out + 4 * DT); const late = near(), old = new PlaceNames(); wait(late, old); run(late, old, 2); late.lens.yaw = 1.4; t = 0; while (old.step(late.moment, true, SIZE) && t < 9) t += DT; expect(t, 'one that was read goes with its place').toBeLessThan(P.lost + P.out + 4 * DT); });
  test('it keeps clear of the mark of the menu, on a phone held upright too', () => {
    for (const [wide, tall] of [[390, 844], [844, 390], [1280, 720], [320, 640]] as const) { const size = { w: Math.min(0.6, 220 / wide), h: 70 / tall, markW: 76 / wide, markH: 76 / tall }, g = near(), n = new PlaceNames(); g.lens.aspect = wide / tall; wait(g, n, size); for (let yaw = 0; yaw > -0.8; yaw -= 0.01) { g.lens.yaw = yaw; const s = n.step(g.moment, true, size); if (!s) break; g.lens.pitch = -0.25; if (s.age > 1 && s.y - size.h / 2 < size.markH - 0.01) expect(s.x + size.w / 2, `${wide} x ${tall}, ${yaw}`).toBeLessThanOrEqual(1 - size.markW + 0.02); } }
  });
  test('the window turns upright while a name stands: it is whole and at its place in the very next frame', () => {
    const g = near(), n = new PlaceNames(); g.lens.aspect = 844 / 390; wait(g, n); g.lens.yaw = 0.5; for (let i = 0; i < 40; i++) n.step(g.moment, true, SIZE); g.lens.yaw = 0.2; g.lens.aspect = 320 / 568; const size = { w: 0.6, h: 0.09 }, s = n.step(g.moment, true, size, true)!; expect(s.x - size.w / 2).toBeGreaterThanOrEqual(0); expect(s.x + size.w / 2).toBeLessThanOrEqual(1);
  });
  test('islands are measured from the shore', () => { const g = at(0, 0, 0); for (const n of SEA.names.filter((a) => a.kind === 'island')) { const i = SEA.islands.find((a) => a.name === n.name)!; expect(farFrom(g.world, n, n.x + i.rx + 50, n.z)).toBeCloseTo(50); expect(farFrom(g.world, n, n.x, n.z)).toBe(0); } });
});

describe('captions', () => {
  const quiet = (): Game => { const g = at(872, 700, 0); g.world.sea.breaks.length = 0; return g; };
  const say = (g: Game, c: Captions, sec: number): string[] => { const all: string[] = []; for (let t = 0; t < sec; t += DT) { const w = c.step(g.moment); if (w && all[all.length - 1] !== w) all.push(w); g.moment.heard.length = 0; } return all; };
  test('what, then where, at once, for 3 s', () => { const g = quiet(), c = new Captions(); g.moment.heard.push({ what: 'bell', x: 872, y: 2, z: 600 }); expect(c.step(g.moment)).toBe('Bell to the left'); g.moment.heard.length = 0; let t = 0; while (c.step(g.moment)) t += DT; expect(t).toBeCloseTo(C.stay, 0); });
  test('eight bearings have the right words, whichever way she looks', () => {
    const where = ['ahead', 'to the right', 'to the right', 'to the right', 'behind you', 'to the left', 'to the left', 'to the left']; for (const yaw of [0, 2.2]) where.forEach((w, i) => { const g = quiet(), a = yaw + (i * Math.PI) / 4, e = g.lens.eye; g.lens.yaw = yaw; g.moment.heard.push({ what: 'dolphin', x: e.x + 80 * Math.cos(a), y: 0, z: e.z + 80 * Math.sin(a) }); expect(new Captions().step(g.moment), `${yaw} ${i * 45}`).toBe(`Dolphins ${w}`); });
  });
  test('the same news not again within 6 s, and other news waits its turn', () => {
    const g = quiet(), c = new Captions(), said: { w: string; t: number }[] = []; let was = ''; for (let t = 0; t < 14; t += DT) { g.moment.heard.length = 0; if (Math.round(t / DT) % 40 === 0) g.moment.heard.push({ what: 'bell', x: 872, y: 2, z: 600 }); if (t > 2 && t < 2 + DT * 1.5) g.moment.heard.push({ what: 'whale', x: 872, y: 0, z: 900 }); const w = c.step(g.moment); if (w && w !== was) said.push({ w, t }); was = w; }
    expect(said.map((s) => s.w)).toEqual(['Bell to the left', 'Whale to the right', 'Bell to the left']); expect(said[2]!.t - said[0]!.t).toBeGreaterThanOrEqual(C.again - DT);
  });
  test('nothing about what is too far to matter, or a splash', () => { const g = quiet(), c = new Captions(); g.moment.heard.push({ what: 'gull', x: 872, y: 20, z: 1100 }, { what: 'splash', x: 875, y: 0, z: 700 }); expect(say(g, c, 1)).toEqual([]); });
  test('a wave that breaks outside the picture is named, one in the picture is not', () => {
    const g = new Game(SEA, 7); g.flow.stage = 'play'; expect(g.startOnWave(600, 700, 300)).toBe(true); const b = g.world.sea.breaks.find((q) => q.born && (q.powerR >= 0.5 || q.powerL >= 0.5))!, right = b.powerR >= 0.5, x = right ? b.xr : b.xl, z = g.world.sea.crestZ(b.line, x); g.board.o.st.brk = null;
    g.world.sea.breaks.length = 0; g.world.sea.breaks.push(b); look(g, x - 60, z, Math.PI); g.board.o.st.brk = null; expect(say(g, new Captions(), 1)).toEqual([`A wave breaks behind you`]); look(g, x - 60, z, 0); if (right !== b.powerL >= 0.5) expect(say(g, new Captions(), 1)).toEqual([]);
  });
  test('waves that go on breaking in turn are each told once, 20 s apart, and never to who has one', () => {
    const g = new Game(SEA, 7); g.flow.stage = 'play'; expect(g.startOnWave(600, 700, 300)).toBe(true); const b = g.world.sea.breaks.find((q) => q.born && (q.powerR >= 0.5 || q.powerL >= 0.5))!, x = b.powerR >= 0.5 ? b.xr : b.xl; g.world.sea.breaks.length = 0; for (let i = 0; i < 3; i++) g.world.sea.breaks.push(Object.assign(Object.create(b), { reef: { ...b.reef, id: `twin${i}` } })); look(g, x - 60, g.world.sea.crestZ(b.line, x), Math.PI); g.board.o.st.brk = null;
    const told = (carried: boolean): number => { const c = new Captions(); let n = 0, was = ''; g.clock.carried = carried; for (let t = 0; t < 120; t += DT) { const w = c.step(g.moment); if (w && w !== was) n++; was = w; } return n; }; expect(told(false)).toBe(1); expect(told(true)).toBe(0); // three that stay: before, one every 6 s for as long as they stood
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
  test('the speed a wave leaves her is not taken for her own: only two pushes on open water make it hers', () => { const g = at(500, 500, 0), w = new Witness(), b = g.board, look = (sec: number): number => { for (let t = 0; t < sec - DT / 2; t += DT) { w.look(g.moment); g.moment.events.length = 0; } return w.fast; }; b.o.st.amp = 0; b.speed = 14; expect(look(5)).toBe(0); for (let i = 0; i < 2; i++) { g.moment.events.push({ e: 'surge', v: 2 }); look(1); } expect(look(3)).toBeGreaterThan(3); g.clock.carried = true; look(1); g.clock.carried = false; expect(look(5)).toBe(0); });
  test('getting low at the bottom and standing up into the climb is learned, also with an easy hand', () => { const g = at(500, 500, 0), w = new Witness(), b = g.board, step = (sec: number, low: number, y: number, climb: number): boolean => { b.low = low; b.p.y = y; b.climb = climb; let done = false; for (let t = 0; t < sec; t += DT) done = w.look(g.moment).surged || done; return done; }; Object.assign(b.o.st, { amp: 1, d: 10, near: 10 }); b.o.r = b.s = -8; step(1, 0, 1, 0); expect(step(0.5, 1, 0, 0)).toBe(false); expect(step(0.2, 0, 0.3, 2)).toBe(true); expect(step(0.1, 1, 0, 0)).toBe(false); expect(step(0.2, 0, 0.3, 2)).toBe(false); });
  test('the sun is in the picture, or not; by night the moon', () => { const g = at(500, 500, 0), w = new Witness(), sees = (yaw: number, hour: number): boolean => { g.light.at(hour); Object.assign(g.lens, { yaw, pitch: 0.05 }); for (let t = 0; t < 0.4; t += DT) w.look(g.moment); return w.disc(); }, to = (hour: number): number => { g.light.at(hour); const d = hour > 19 ? g.light.moonDir : g.light.sunDir; return Math.atan2(d.z, d.x); }; expect(sees(to(17.4), 17.4)).toBe(true); expect(sees(to(17.4) + 1.2, 17.4)).toBe(false); expect(sees(to(12), 12)).toBe(false); expect(sees(to(22), 22)).toBe(true); expect(sees(to(22) + 2, 22)).toBe(false); expect(sees(to(17.4), 19.1)).toBe(false); });
  test('a beach counts from its sea side only, a lane only in the picture', () => {
    const ask = (x: number, z: number, yaw: number, what: 'beach' | 'rip'): boolean => { const g = at(x, z, yaw), w = new Witness(); for (let t = 0; t < 0.4; t += DT) w.look(g.moment); return w[what](); };
    for (const b of SEA.beaches) { const sea = (d: number): [number, number] => [b.x + d * Math.cos(b.yaw), b.z + d * Math.sin(b.yaw)]; expect(ask(...sea(200), b.yaw + Math.PI, 'beach'), b.name).toBe(true); expect(ask(...sea(200), b.yaw, 'beach')).toBe(false); expect(ask(...sea(-200), b.yaw, 'beach')).toBe(false); expect(ask(...sea(300), b.yaw + Math.PI, 'beach')).toBe(false); }
    const [[ax, az], [bx, bz]] = SEA.rips[1]!.path as unknown as [number, number][] as [[number, number], [number, number]], to = Math.atan2(bz - az, bx - ax); expect(ask(ax - 30 * Math.cos(to), az - 30 * Math.sin(to), to, 'rip')).toBe(true); expect(ask(ax - 30 * Math.cos(to), az - 30 * Math.sin(to), to + Math.PI, 'rip')).toBe(false);
  });
  test('"left" is left for the board and in the picture, or nothing is said', () => {
    const g = at(500, 500, 0), w = new Witness(), ask = (yaw: number, nose: number): string | null => { Object.assign(g.board.nose, { x: Math.cos(nose), y: 0, z: Math.sin(nose) }); g.lens.yaw = yaw; for (let t = 0; t < 0.6; t += DT) w.look(g.moment); return w.next(); }; g.world.next = (x, z, _least, out) => { out.x = x + 80; out.z = z; return true; }; g.board.mode = 'ride';
    expect(ask(1.5, 1.6)).toBe('left'); expect(ask(-1.5, -1.6)).toBe('right'); expect(ask(3, 3)).toBe('behind'); expect(ask(0.2, 0.3)).toBeNull(); expect(ask(-1.5, 1.6)).toBeNull(); expect(ask(0, 1.6)).toBeNull();
  });
  test('told to turn right she may go on past straight behind; it ends when the wave is in front, or on the other side of the picture', () => {
    const g = at(500, 500, 0), w = new Witness(), ask = (told: 'left' | 'right' | 'behind', off: number, yaw = off): boolean => { Object.assign(g.board.nose, { x: Math.cos(off), y: 0, z: -Math.sin(off) }); g.lens.yaw = -yaw; for (let t = 0; t < 0.6; t += DT) w.look(g.moment); return w.turns(told); }; g.world.next = (x, z, _least, out) => { out.x = x + 80; out.z = z; return true; }; g.board.mode = 'ride'; // `off`: how far to her right it lies
    for (const [told, off, is] of [['right', 1.2, true], ['right', 3, true], ['right', -3, true], ['right', -2, false], ['right', 0.9, false], ['left', -1.2, true], ['left', 3, true], ['left', 2, false], ['behind', 3, true], ['behind', 2, true], ['behind', -2, true], ['behind', 1.5, false]] as const) expect(ask(told, off), `${told} ${off}`).toBe(is); expect(ask('right', 1.2, -1.2)).toBe(false);
  });
  test('a coming wave counts for who sits, and for who glides only in front of her nose', () => {
    const g = at(500, 500, 0), w = new Witness(), ask = (nose: number, sitting: number): number => { Object.assign(g.board.nose, { x: Math.cos(nose), y: 0, z: Math.sin(nose) }); g.board.sitting = sitting; for (let t = 0; t < 0.4; t += DT) w.look(g.moment); return w.coming(); }; g.world.meet = (x, z) => ({ x: x + 80, z, t: 6, side: 1, reef: SEA.reefs[0]! });
    expect(ask(0.3, 0)).toBe(6); expect(ask(2, 0)).toBe(-1); expect(ask(2, 1)).toBe(6); g.world.meet = () => null; expect(ask(0, 1)).toBe(-1);
  });
  test('on her way to a beach: near it, on its open side, nose at it', () => { for (const b of SEA.beaches) { const ask = (d: number, off: number): boolean => { const g = at(b.x + d * Math.cos(b.yaw), b.z + d * Math.sin(b.yaw), 0), w = new Witness(), a = b.yaw + Math.PI + off; Object.assign(g.board.nose, { x: Math.cos(a), y: 0, z: Math.sin(a) }); for (let t = 0; t < 0.4; t += DT) w.look(g.moment); return w.homing(); }; expect([ask(200, 0), ask(200, 0.3), ask(200, 1), ask(200, Math.PI), ask(600, 0)], b.name).toEqual([true, true, false, false, false]); } });
  test('under the lip of a wave that has gone on without her nothing is about to throw', () => { let ahead = 0, behind = 0; ride(12, (w, m) => { if (!throwsSoon(m, 3)) return; ahead++; const { o } = m.board, { r } = o; o.r = data.hintWhen.tubeBack + 1; if (throwsSoon(m, 3)) behind++; o.r = r; }, 'Organ Pipes'); expect(ahead).toBeGreaterThan(10); expect(behind).toBe(0); });
  test('the search for a wave begins anew after a beach', () => { const g = at(500, 500, 0), w = new Witness(); for (let t = 0; t < 30; t += DT) w.look(g.moment); expect(w.without).toBeGreaterThan(29); g.flow.stage = 'beach'; w.look(g.moment); expect(w.away).toBe(true); g.flow.stage = 'play'; w.look(g.moment); expect([w.away, w.without < 1]).toEqual([false, true]); });
  test('nothing counts while the menu is open', () => { const g = new Game(SEA, 7), w = new Witness(); g.flow.stage = 'play'; g.flow.over = 'menu'; g.moment.dt = 1; w.look(g.moment); expect([w.playing, w.menu, w.since]).toEqual([false, true, -1]); });
});
