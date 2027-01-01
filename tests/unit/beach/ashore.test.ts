// The day ends on the sand: design/gdd/beach-and-print.md, rules 1, 2 and 8, criteria 1, 2, 9.
import { beforeEach, describe, expect, test } from 'vitest';
import { Ashore } from '../../../src/beach/ashore.ts';
import { wrapAngle } from '../../../src/core/math.ts';
import { keepIn } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { SIZE, shortest } from '../../../src/sea/field.ts';
import { FIRST } from '../../../src/world/first.ts';
import { SEA, type Beach, type Layout } from '../../../src/world/layout.ts';

const NOW = new Date(2026, 11, 30, 20, 0), RAD = Math.PI / 180, SAND = FIRST.beaches[0]!;
beforeEach(() => { const box = new Map<string, string>(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } }); });
interface Out { game: Game; ashore: Ashore; step(sec: number, each?: () => void, dt?: number): void }
/** A game in which she stands at (x, z) and rides with `speed` along `heading`; hour and lens as asked. */
function near(x: number, z: number, heading: number, speed: number, o: { hour?: number; calm?: boolean; layout?: Layout; aspect?: number } = {}): Out {
  const game = new Game(o.layout ?? FIRST), ashore = new Ashore(game, () => NOW); game.ghostly = false; game.clock.hour = o.hour ?? 17.5; if (o.calm) game.settings.set('lens', 'calm'); game.lens.aspect = o.aspect ?? 16 / 9; game.flow.go('play'); game.start(x, z, heading); game.board.u = { x: Math.cos(heading) * speed, y: 0, z: Math.sin(heading) * speed }; game.parts.push(ashore);
  return { game, ashore, step(sec, each, dt = 1 / 60) { for (let t = 0; t < sec - 1e-6; t += dt) { game.step(dt); each?.(); } } };
}
/** Steers for the sand until it has her; returns the seconds it took, or -1. */
const land = (o: Out, most = 60, to: Beach = SAND): number => { for (let t = 0; t < most; t += 1 / 60) { const { board: b, hands } = o.game; hands.lean = Math.max(-1, Math.min(1, 1.5 * wrapAngle(Math.atan2(shortest(to.z - 6 * Math.sin(to.yaw) - b.p.z), shortest(to.x - 6 * Math.cos(to.yaw) - b.p.x)) - Math.atan2(b.nose.z, b.nose.x)))); o.step(1 / 60); if (o.ashore.state !== 'sea') return t; } return -1; };
/** Where something lies in the picture: shares from the top left; null behind the eye. */
function seen(g: Game, x: number, y: number, z: number): { x: number; y: number } | null { const l = g.lens, dx = x - l.eye.x, dy = y - l.eye.y, dz = z - l.eye.z, f = { x: Math.cos(l.yaw) * Math.cos(l.pitch), y: Math.sin(l.pitch), z: Math.sin(l.yaw) * Math.cos(l.pitch) }, deep = dx * f.x + dy * f.y + dz * f.z; if (deep < 0.1) return null; const right = -dx * Math.sin(l.yaw) + dz * Math.cos(l.yaw), up = -dx * Math.cos(l.yaw) * Math.sin(l.pitch) + dy * Math.cos(l.pitch) - dz * Math.sin(l.yaw) * Math.sin(l.pitch), h = 2 * Math.tan((l.fov * RAD) / 2); return { x: 0.5 + right / deep / h / l.aspect, y: 0.5 - up / deep / h }; }
const inside = (p: { x: number; y: number } | null, by = 0): boolean => !!p && p.x > -by && p.x < 1 + by && p.y > -by && p.y < 1 + by;

describe('going in', () => {
  const ways = [-150, -120, -90, -60, -30, 0, 30, 60]; // from straight out to along the shore on both sides
  test.each(ways.flatMap((a) => [3, 12].map((v) => [a, v] as const)))('from %d degrees at %d m/s she sits 3.1 s after the sand has her', (deg, v) => {
    const a = -Math.PI / 2 + ((deg + 45) * 0.7) * RAD, far = 34, x = SAND.x + Math.cos(a) * far * 0.6, z = SAND.z + Math.sin(a) * far, o = near(x, z, Math.atan2(SAND.z + 6 - z, SAND.x - x), v), t = land(o); expect(t).toBeGreaterThan(0); expect(o.game.flow.stage).toBe('beach'); const b = o.game.board; expect(b.p.y - o.game.world.land(b.p.x, b.p.z)).toBeLessThan(0.6); o.step(3.1); expect(o.ashore.state).toBe('sit'); expect(o.game.moment.seat).not.toBeNull(); const q = o.game.moment.seat!, w = o.game.world; expect(w.land(q.x, q.z)).toBeGreaterThan(0.35); const at = seen(o.game, q.x, q.y + 0.6, q.z); expect(at!.x).toBeGreaterThan(0.28); expect(at!.x).toBeLessThan(0.4); expect(inside(at)).toBe(true);
  });
  test('ten steps a second do the same', () => { const o = near(900, 890, Math.PI / 2, 8); for (let i = 0; i < 300 && o.ashore.state === 'sea'; i++) o.game.step(0.1); expect(o.ashore.state).toBe('slide'); o.step(3.2, undefined, 0.1); expect(o.ashore.state).toBe('sit'); });
  test('over the seam of the repeating sea', () => { const o = near(900 + SIZE, 890 - SIZE, Math.PI / 2, 8); expect(land(o)).toBeGreaterThan(0); o.step(3.1); const q = o.game.moment.seat!; expect(Math.abs(q.x - 900 - SIZE)).toBeLessThan(5); expect(Math.abs(q.z - SAND.z + SIZE)).toBeLessThan(16); });
  test('never away from the sand of a beach', () => { const o = near(985, 960, Math.PI / 2, 6); o.step(12); expect(o.ashore.state).toBe('sea'); const p = near(900, 1090, -Math.PI / 2, 8); p.step(14); expect(p.ashore.state).toBe('sea'); });
  test('only the player ends a day', () => { const o = near(900, 890, Math.PI / 2, 8); o.game.flow.go('watch'); expect(o.game.flow.stage).toBe('watch'); expect(land(o, 20)).toBe(-1); });
});

describe.each(SEA.beaches)('$name', (sand) => {
  test.each([-70, -25, 25, 70])('takes her from %d degrees off straight in, and sends her out again', (deg) => {
    const a = sand.yaw + deg * RAD, x = sand.x + 34 * Math.cos(a), z = sand.z + 34 * Math.sin(a), o = near(x, z, a + Math.PI, 7, { layout: SEA }), { game } = o; expect(land(o, 60, sand)).toBeGreaterThan(0); o.step(3.1); expect(o.ashore.state).toBe('sit'); expect(game.world.land(game.moment.seat!.x, game.moment.seat!.z)).toBeGreaterThan(0.35);
    o.ashore.hurry(); o.step(0.1); game.flow.go('play'); o.step(1.5); const b = game.board, rock = { d: 99, x: 0, z: 0 }, d = Math.hypot(shortest(b.p.x - sand.x), shortest(b.p.z - sand.z)); game.world.rock(b.p.x, b.p.z, rock); expect(o.ashore.state).toBe('sea'); expect(d).toBeGreaterThan(50); expect(d).toBeLessThan(240); expect(rock.d).toBeGreaterThan(8); expect(b.mode).not.toBe('under'); // off Long Sand a swell may lift her
  });
});

describe.each(SEA.beaches)('$name is only for who wants it', (sand) => {
  /** She is `out` metres off the water line and `along` beside its middle, her nose `off` degrees from straight in. */
  const put = (out: number, along: number, off: number, speed: number, t = 300): Out => { const c = Math.cos(sand.yaw), s = Math.sin(sand.yaw), a = sand.yaw + Math.PI + off * RAD, x = sand.x + out * c - along * s, z = sand.z + out * s + along * c, o = near(x, z, a, speed, { layout: SEA }); o.game.start(x, z, a, t); o.game.board.u = { x: Math.cos(a) * speed, y: 0, z: Math.sin(a) * speed }; return o; };
  const out = (o: Out): number => { const { p } = o.game.board; return shortest(p.x - sand.x) * Math.cos(sand.yaw) + shortest(p.z - sand.z) * Math.sin(sand.yaw); };
  test.each([5.5, 9].flatMap((v) => [1, -1].flatMap((way) => [90, 65].map((off) => [v, way * off] as const))))('gliding by three metres off at %f m/s, %d degrees from straight in, never ends the day', (v, off) => { const o = put(3, Math.sign(off) * 20, off, v); let least = 99; o.step(11, () => { least = Math.min(least, out(o)); }, 1 / 30); expect(o.ashore.state).toBe('sea'); expect(least).toBeGreaterThan(2.5); });
  test.each([300, 305, 310].flatMap((t) => [-45, 0, 45].map((off) => [t, off] as const)))('aimed at from 28 m and let go, it takes her (second %d, %d degrees)', (t, off) => { const o = put(28 * Math.cos(off * RAD), 28 * Math.sin(off * RAD), off, 7, t); o.step(16, undefined, 1 / 30); expect(o.ashore.state).not.toBe('sea'); });
  test.each([1, -1].flatMap((way) => [60, 70].map((off) => [way, off] as const)))('fast from beside it, weaving along (side %d, %d degrees off straight in), she runs neither under the sand nor into the rock at its end', (way, off) => {
    const o = put(8, -38 * way, -off * way, 13), { board: b, world: w, hands } = o.game; let t = 0, ground = -9, least = 9; // before, she was 0.15 to 0.6 m under Gull Sand and Palm Cay's, and up to 3 m deep in the cliff of Long Sand
    o.step(4, () => { const e = wrapAngle(sand.yaw + Math.PI - off * way * RAD + way * 30 * RAD * Math.sin(2.5 * t) - Math.atan2(b.nose.z, b.nose.x)); t += 1 / 60; hands.lean = Math.max(-1, Math.min(1, 6 * e)); hands.low = t % 1.4 < 0.5; if (o.ashore.state !== 'sea' || b.mode === 'under') return; const y = w.land(b.p.x, b.p.z); ground = Math.max(ground, y); least = Math.min(least, b.p.y - y); });
    expect(least).toBeGreaterThan(-0.03); expect(ground).toBeLessThan(0.3);
  });
  test('somebody whom the sea has turned toward it is taken along the shore', () => { const o = put(12, 0, 90, 5.5); o.step(0.5); o.game.board.veer(-80 * RAD); o.step(14, undefined, 1 / 30); expect(o.ashore.state).toBe('sea'); });
  test('nor does drifting in twenty seconds after the last touch: she sits down in deeper water', () => { const o = put(26, 0, 0, 5.5), b = o.game.board; o.step(0.1); b.quiet = 20; let least = 99; o.step(25, () => { least = Math.min(least, out(o)); }, 1 / 30); expect(o.ashore.state).toBe('sea'); expect(least).toBeGreaterThan(4); expect(b.sitting).toBe(1); expect(o.game.world.land(b.p.x, b.p.z)).toBeLessThan(-1.2); });
  test('the key that wakes her points nowhere: one press beside the sand ends no day, a lean toward it does', () => {
    const rest = (): Out => { const o = put(26, 0, 0, 5.5); o.step(0.1); o.game.board.quiet = 20; o.step(25, undefined, 1 / 30); expect(o.game.board.sitting).toBe(1); return o; };
    const o = rest(); o.game.hands.press = true; o.step(15, undefined, 1 / 30); expect(o.ashore.state).toBe('sea');
    const p = rest(), b = p.game.board, { hands } = p.game; hands.low = true; p.step(1, undefined, 1 / 30); hands.low = false; p.step(25, () => { if (p.ashore.state !== 'sea') return; const want = Math.atan2(sand.z - b.p.z, sand.x - b.p.x), e = wrapAngle(want - Math.atan2(b.nose.z, b.nose.x)); hands.lean = Math.abs(e) > 0.1 || !b.aimed ? Math.sign(e) : 0; }, 1 / 30); expect(p.ashore.state).not.toBe('sea');
  });
});

describe('on her way home', () => {
  /** She is `far` metres off the middle of a beach, `side` degrees beside straight out, her nose `off` degrees from it (positive: the sand lies to her left); it is `t` seconds of sea time. */
  const from = (sand: Beach, far: number, side: number, off: number, t: number): Out => { const a = sand.yaw + side * RAD, x = sand.x + far * Math.cos(a), z = sand.z + far * Math.sin(a), o = near(x, z, a + Math.PI + off * RAD, 8, { layout: SEA }); o.game.start(x, z, a + Math.PI + off * RAD, t); return o; };
  /** Radians the middle of the sand lies to the right of her nose. */
  const way = (o: Out, sand: Beach): number => { const b = o.game.board; return wrapAngle(Math.atan2(shortest(sand.z - 6 * Math.sin(sand.yaw) - b.p.z), shortest(sand.x - 6 * Math.cos(sand.yaw) - b.p.x)) - Math.atan2(b.nose.z, b.nose.x)); };
  const turnTo = (o: Out, sand: Beach): void => { const { hands } = o.game; for (let i = 0; i < 120 && Math.abs(way(o, sand)) > 0.12; i++) { hands.lean = Math.sign(way(o, sand)); o.step(1 / 30, undefined, 1 / 30); } hands.lean = 0; };
  test('turned toward the fire of Long Sand, where waves stand in the way, hands off: two of three land', () => {
    const sand = SEA.beaches.find((b) => b.name === 'Long Sand')!; let landed = 0, all = 0; for (const far of [115, 130, 145]) for (const [side, off] of [[-20, 60], [10, -70], [25, 80], [0, -50]] as const) for (const t of [300, 514]) { const o = from(sand, far, side, off, t); turnTo(o, sand); o.step(32, undefined, 1 / 30); all++; if (o.ashore.state !== 'sea') landed++; }
    expect(landed / all).toBeGreaterThan(0.65); // it was half of them; the others climb over a standing crest, or a wave takes them along
  }, 60000);
  test.each(SEA.beaches)('short leans toward the sand of $name add up, also beside its rock', (sand) => {
    for (const s of [1, -1]) for (const t of [300, 450]) { const o = from(sand, 35, 50 * s, -105 * s, t), { hands } = o.game; let sec = 0; for (; sec < 25 && o.ashore.state === 'sea'; sec += 1.1) { hands.lean = Math.abs(way(o, sand)) > 0.26 ? Math.sign(way(o, sand)) : 0; o.step(0.35, undefined, 1 / 30); hands.lean = 0; o.step(0.75, undefined, 1 / 30); } expect(sec).toBeLessThan(25); }
  });
  test('it is her own turn that begins it, and turning away ends it', () => {
    const sand = SEA.beaches[0]!, o = from(sand, 100, 0, 0, 300), { board: b, hands } = o.game; o.step(1); expect(b.homeward).toBe(false); // nobody has turned toward anything
    const p = from(sand, 100, 0, 50, 300), q = p.game.board; turnTo(p, sand); p.step(0.6); expect(q.homeward).toBe(true); p.game.hands.lean = 1; p.step(1.2); expect(q.homeward).toBe(false); p.game.hands.lean = 0; p.step(12, () => expect(q.homeward).toBe(false)); expect(hands.lean).toBe(0);
  });
  /** A ride counts for 1.5 s after its wave has let go of her: the clock stands still at that moment, with or without the wave. */
  const ridden = (o: Out, held: boolean): void => { const { clock } = o.game; clock.update = () => { clock.carried = true; clock.pulled = held; }; clock.update(0, o.game.board, 0); };
  test.each(SEA.beaches)('a turn toward the fire of $name counts as soon as no wave holds her, though the ride is not over yet', (sand) => {
    for (const off of [55, -55]) { const o = from(sand, 100, 0, off, 300), { board: b, hands } = o.game; ridden(o, false); turnTo(o, sand); o.step(0.6); expect(b.carried).toBe(true); expect(b.homeward).toBe(true); o.step(1); expect(b.homeward).toBe(true); expect(Math.abs(way(o, sand))).toBeLessThan(0.3); hands.lean = Math.sign(off); o.step(1.2); expect(b.homeward).toBe(false); } // and turning away still ends it
  });
  test('no lean counts while a wave holds her; one that is kept until after it does', () => {
    const sand = SEA.beaches[0]!, o = from(sand, 100, 0, 55, 300); ridden(o, true); turnTo(o, sand); o.step(1, () => expect(o.game.board.homeward).toBe(false)); ridden(o, false); o.step(0.8); expect(o.game.board.homeward).toBe(false); // let go before: it was the wave she leaned on
    const p = from(sand, 100, 0, 75, 300); ridden(p, true); p.game.hands.lean = Math.sign(way(p, sand)); p.step(0.3); ridden(p, false); turnTo(p, sand); p.step(0.6); expect(p.game.board.homeward).toBe(true);
  });
});

test('however long the print is looked at, her back never comes under the button beside her', () => { // .ui .deeds in src/ui/style.css ends at 34% of the width less 15.4% of the height and 14 px
  for (const [w, h] of [[640, 360], [844, 390], [1280, 720]] as const) { const o = near(900, 890, Math.PI / 2, 9, { hour: 18, aspect: w / h }); land(o); o.step(60, () => {}, 1 / 30); const s = o.game.moment.seat!, l = o.game.lens, back = seen(o.game, s.x + 0.27 * Math.sin(l.yaw), s.y + 0.2, s.z - 0.27 * Math.cos(l.yaw))!; expect(back.x * w, `${w} x ${h}`).toBeGreaterThan(0.34 * w - 0.154 * h - 14 + 7); }
});

describe('the look into the sky', () => {
  test.each([[17.5, 16 / 9], [17.5, 9 / 16], [23, 16 / 9], [12, 4 / 3], [6.5, 16 / 9], [7, 21 / 9]])('hides the change at %d h, aspect %d', (hour, aspect) => {
    const o = near(900, 890, Math.PI / 2, 9, { hour, aspect }); land(o); let was = o.ashore.set, changes = 0; const { game, ashore } = o;
    const clear = (): void => { const b = game.board, s = ashore.spot!; for (const [px, py, pz] of [[b.p.x, b.p.y + 1.8, b.p.z], [s.seat.x, s.seat.y + 1.1, s.seat.z], [s.board.x, s.board.y + 2.2, s.board.z], [s.fire.x, s.fire.y + 1.2, s.fire.z], [game.world.layout.islands[0]!.x, 26, 1000]] as const) expect(inside(seen(game, px, py, pz), 0.02)).toBe(false); };
    o.step(7, () => { if (ashore.t > 1.35 && ashore.t < 1.68) clear(); if (ashore.set !== was) { was = ashore.set; changes++; clear(); } }); expect(changes).toBe(1);
  });
  test('moves without a jump', () => { const o = near(900, 890, Math.PI / 2, 9); let l = { yaw: o.game.lens.yaw, pitch: o.game.lens.pitch, on: false }, worst = 0; land(o); o.step(7, () => { const n = o.game.lens; if (l.on) worst = Math.max(worst, Math.abs(wrapAngle(n.yaw - l.yaw)), Math.abs(n.pitch - l.pitch)); l = { yaw: n.yaw, pitch: n.pitch, on: true }; }); expect((worst / RAD) * 60).toBeLessThan(110); });
  test('calm: a dissolve and nothing that moves', () => { const o = near(900, 890, Math.PI / 2, 9, { calm: true }); land(o); let dark = 0, yaws = new Set<number>(); o.step(6, () => { dark = Math.max(dark, o.ashore.fade); yaws.add(Math.round(o.game.lens.yaw * 1e4)); }); expect(dark).toBeGreaterThan(0.95); expect(o.ashore.fade).toBe(0); expect(yaws.size).toBe(2); });
});

describe('the evening', () => {
  test('the print comes at 7.6 s by itself', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); o.step(7.4); expect(o.game.flow.stage).toBe('beach'); o.step(0.4); expect(o.game.flow.stage).toBe('print'); });
  test('or at a press, once she sits', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); o.ashore.hurry(); o.step(2); o.ashore.hurry(); o.step(1); expect(o.game.flow.stage).toBe('beach'); o.step(0.2); expect(o.game.flow.stage).toBe('print'); });
  test('a press in the moment of landing is still steering', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); o.step(0.3); o.ashore.hurry(); o.step(4); expect(o.game.flow.stage).toBe('beach'); });
  test('waits while the menu is open', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); o.step(4); o.game.flow.cover('menu'); const t = o.ashore.t; o.step(10); expect(o.ashore.t).toBe(t); o.game.flow.cover('none'); o.step(4.2); expect(o.game.flow.stage).toBe('print'); });
  test('without a ride there is no print to show', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); expect(o.game.moment.day).toBeNull(); });
  test('the sea goes on and the hour stands', () => { const o = near(900, 890, Math.PI / 2, 9); land(o); const t = o.game.world.sea.t, h = o.game.clock.hour; o.step(6); expect(o.game.world.sea.t - t).toBeGreaterThan(5.5); expect(o.game.clock.hour).toBe(h); });
});

describe('one more wave', () => {
  const back = (calm = false, hour = 17.5): Out => { const o = near(900, 890, Math.PI / 2, 9, { calm, hour }); land(o); o.step(8); expect(o.game.flow.stage).toBe('print'); o.game.flow.go('play'); return o; };
  test('she is 60 to 225 m off, nose at the next wave, and steers after 0.9 s', () => { const o = back(), b = o.game.board, h = o.game.clock.hour; o.step(0.85); expect(o.ashore.steering).toBe(false); expect(o.game.moment.seat).toBeNull(); const d = Math.hypot(shortest(b.p.x - SAND.x), shortest(b.p.z - SAND.z)); expect(d).toBeGreaterThan(50); expect(d).toBeLessThan(240); expect(Math.hypot(b.v.x, b.v.z)).toBeGreaterThan(4); o.game.hands.lean = 1; const n = b.nose.z; o.step(0.03); expect(Math.abs(b.nose.z - n)).toBeLessThan(0.02); o.step(1); expect(o.ashore.state).toBe('sea'); expect(o.ashore.steering).toBe(true); expect(Math.abs(b.nose.z)).toBeLessThan(0.95); expect(Math.abs(wrapAngle(o.game.clock.hour - h))).toBeLessThan(0.05); });
  test.each([false, true])('the lens is handed over without a jump (calm: %s)', (calm) => { const o = back(calm), l = o.game.lens; let last = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 0 }, far = 0, turn = 0, state = ''; o.step(4, () => { const same = state === 'sea' || (o.ashore.state === 'sea' && state === 'back'); if (same) { far = Math.max(far, Math.hypot(l.eye.x - last.x, l.eye.y - last.y, l.eye.z - last.z)); turn = Math.max(turn, Math.abs(wrapAngle(l.yaw - last.yaw)), Math.abs(l.pitch - last.pitch)); } last = { ...l.eye, yaw: l.yaw, pitch: l.pitch, fov: l.fov }; state = o.ashore.state; }); expect(state).toBe('sea'); expect(l.held).toBeNull(); expect(far).toBeLessThan(0.35); expect(turn).toBeLessThan(1.5 * RAD); });
  test('neither beach nor she is in the picture when the place changes', () => { const o = back(); let was = true; o.step(2, () => { if (was && !o.ashore.set) { const b = o.game.board; expect(inside(seen(o.game, b.p.x, b.p.y + 1.8, b.p.z), 0.02)).toBe(false); } was = o.ashore.set; }); expect(was).toBe(false); });
  test('and a second evening follows the first', () => { const o = back(); o.step(3); const { game } = o; game.start(900, 890, Math.PI / 2, game.world.sea.t); expect(land(o)).toBeGreaterThan(0); o.step(3.2); expect(o.ashore.state).toBe('sit'); });
});

describe('"Just watch" chosen close to a beach', () => {
  test.each(SEA.beaches.map((b) => [b.name, b] as const))('%s: the ghost keeps off sand and rock, and finds its way out', (_name, sand) => {
    let dry = 0, under = 0, out = 0, n = 0; for (const [k, far] of [35, 80].entries()) for (const off of [-60, 0, 60]) {
      const a = sand.yaw + off * RAD, x = sand.x + Math.cos(a) * far, z = sand.z + Math.sin(a) * far, game = new Game(SEA, 7), { world: w, board: b } = game; if (w.land(x, z) > -2) continue; n++; game.parts.push(new Ashore(game, () => NOW)); game.clock.hour = 16; game.ghostly = false; game.flow.go('play'); game.start(x, z, a + Math.PI, 300 + 40 * k + off); game.step(1 / 30); game.flow.go('watch'); game.ghostly = true;
      let away = 0; for (let t = 0; t < 30; t += 1 / 30) { game.step(1 / 30); const h = w.land(b.p.x, b.p.z); if (h > 0.3) dry += 1 / 30; under = Math.max(under, h > 0 ? h - b.p.y : 0); away = Math.max(away, Math.hypot(shortest(b.p.x - sand.x), shortest(b.p.z - sand.z))); } if (away > far + 40) out++;
    } expect(n).toBeGreaterThanOrEqual(5); expect(dry).toBe(0); expect(under).toBeLessThan(0.1); expect(out).toBeGreaterThanOrEqual(n - 1);
  }, 60_000);
});

test('beside the sand nothing throws her about, and she never rides through the ground', () => {
  for (const q of SEA.beaches) for (const u of [-1, 1]) for (const off of [-2, 2, 5, 9]) {
    const c = Math.cos(q.yaw), s = Math.sin(q.yaw), a = u * (q.wide / 2 + off), head = q.yaw + Math.PI, o = near(q.x + 45 * c - s * a, q.z + 45 * s + c * a, head, 8, { layout: SEA }), { board: b, hands, world } = o.game, rock = { d: 99, x: 0, z: 0 }; let px = b.p.x, pz = b.p.z, buried = 0;
    o.step(25, () => { if (o.ashore.state !== 'sea') return; hands.lean = Math.max(-1, Math.min(1, 3 * wrapAngle(head - Math.atan2(b.nose.z, b.nose.x)))); if (b.mode === 'ride') { expect(Math.hypot(b.p.x - px, b.p.z - pz)).toBeLessThan(1); world.rock(b.p.x, b.p.z, rock); expect(rock.d).toBeGreaterThan(-1); if (world.land(b.p.x, b.p.z) > b.p.y + 0.3) buried++; } px = b.p.x; pz = b.p.z; });
    expect(buried).toBeLessThan(60);
  }
}, 60_000);
