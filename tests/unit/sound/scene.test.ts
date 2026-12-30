// What the scene tells the sound: sides, distances, the tube, the board. Sound bible, sections 3, 4 and 6.
import { describe, expect, test } from 'vitest';
import { Game } from '../../../src/game/game.ts';
import type { Heard } from '../../../src/game/moment.ts';
import type { RideEvent } from '../../../src/ride/board.ts';
import { curlDb, hear, hum, place, railGain, Scene, spread, type Shot } from '../../../src/sound/scene.ts';
import { SIZE } from '../../../src/sea/field.ts';
import { FIRST } from '../../../src/world/first.ts';
import data from '../../../data/audio.json' with { type: 'json' };

const TURN = Math.PI / 4, dB = (g: number): number => 20 * Math.log10(g);
/** The real game with a scene that listens; `ride` puts her on a wave, `each` may change the moment before it is heard. */
function make(ride = true, x = 600, z = 700) {
  const game = new Game(FIRST, 7), scene = new Scene(3), shots: Shot[] = []; game.flow.stage = 'play'; game.ghostly = false; if (ride) expect(game.startOnWave(x, z, 300)).toBe(true); else game.start(x, z, 0, 300);
  const me = { game, scene, shots, run(secs: number, each?: (t: number) => void, dt = 1 / 30) { for (let t = 0; t < secs; t += dt) { game.step(dt); each?.(t); scene.notice(game.moment); scene.step(dt, game.moment); scene.take((s) => shots.push({ ...s })); } return me; },
    /** One picture in which this happened. */ tell(events: [RideEvent, number][], heard: Heard[] = []) { const m = game.moment; m.events.length = m.heard.length = 0; for (const [e, v] of events) m.events.push({ e, v }); m.heard.push(...heard); m.t += 1 / 30; scene.notice(m); m.events.length = m.heard.length = 0; const out: Shot[] = []; scene.take((s) => out.push({ ...s })); return out; } };
  return me;
}

describe('where things are heard', () => {
  test('eight bearings, whichever way she looks', () => { for (let yaw = -3; yaw < 3; yaw += 0.7) for (let k = 0; k < 8; k++) { const a = yaw + k * TURN, q = hear({ x: 5, y: 1.5, z: 9, yaw }, 5 + 40 * Math.cos(a), 1, 9 + 40 * Math.sin(a), 30, place()), right = -Math.sin(k * TURN); if (Math.abs(right) < 0.01) expect(Math.abs(q.pan)).toBeLessThan(0.05); else expect(Math.sign(q.pan), `yaw ${yaw} bearing ${k}`).toBe(Math.sign(right)); } });
  test('a thing to the right of the lens is on the right: looking along +x, the beach side', () => { expect(hear({ x: 0, y: 1, z: 0, yaw: 0 }, 0, 1, -30, 30, place()).pan).toBeGreaterThan(0.5); });
  test('farther is quieter and duller, and behind is duller still', () => { const e = { x: 0, y: 1, z: 0, yaw: 0 }, a = { ...hear(e, 10, 1, 0, 30, place()) }, b = { ...hear(e, 200, 1, 0, 30, place()) }, c = { ...hear(e, -10, 1, 0, 30, place()) }; expect(b.gain).toBeLessThan(a.gain); expect(b.lp).toBeLessThan(a.lp); expect(c.lp).toBeLessThan(a.lp); expect(b.lp).toBeGreaterThanOrEqual(data.sea.lpFar); });
  test('the sea repeats without a seam', () => { const a = { ...hear({ x: 2, y: 1, z: 0, yaw: 1 }, -10, 1, 5, 30, place()) }, b = { ...hear({ x: 2, y: 1, z: 0, yaw: 1 }, SIZE - 10, 1, 5 - SIZE, 30, place()) }; expect(b.pan).toBeCloseTo(a.pan, 9); expect(b.gain).toBeCloseTo(a.gain, 9); });
  test('near curls are wide, far ones narrow; big ones louder', () => { expect(spread(2)).toBeGreaterThan(spread(80)); expect(curlDb(1, 1.2)).toBeGreaterThan(curlDb(1, 0.6)); expect(curlDb(1, 4) - curlDb(1, 1.2)).toBeGreaterThan(4); expect(curlDb(1, 4) - curlDb(1, 1.2)).toBeLessThan(8); expect(curlDb(1, 0.9) - curlDb(0.5, 0.9)).toBeGreaterThan(2.5); });
});
describe('the board tells the one rule', () => {
  test('the hum climbs with the load, its beating slows and locks', () => { const a = hum(0.1), b = hum(0.5), c = hum(1); expect(b.f).toBeGreaterThan(a.f); expect(c.f).toBeGreaterThan(b.f); expect(a.beat).toBeGreaterThan(b.beat); expect(c.beat).toBe(0); expect(c.gain).toBeGreaterThan(b.gain); expect(hum(0).gain).toBe(0); });
  test('a harder and faster turn is louder', () => { expect(railGain(0.8, 11)).toBeGreaterThan(railGain(0.4, 11) * 1.4); expect(railGain(0.5, 14)).toBeGreaterThan(railGain(0.5, 8)); });
  test('standing up is answered at once with water and a string', () => { const s = make().run(0.5), out = s.tell([['surge', 3.2]]); expect(out.map((q) => q.kind)).toEqual(['stand', 'string']); expect(out.every((q) => q.wait === 0)).toBe(true); });
  test('every event of the board has its sound, but a hat found again is silent', () => { const s = make().run(0.3); for (const [e, kind] of [['launch', 'launch'], ['land', 'body'], ['offLip', 'slap'], ['floater', 'spray'], ['duck', 'slap'], ['fall', 'plunge'], ['hat', 'spray']] as const) expect(s.tell([[e, 6]]).map((q) => q.kind), e).toContain(kind); expect(s.tell([['up', 0]])).toEqual([]); });
  test('a hard landing is louder than a soft one', () => { const s = make().run(0.3), g = (v: number): number => dB(s.tell([['land', v]]).find((q) => q.kind === 'body')!.gain); expect(g(7) - g(1)).toBeGreaterThan(3); });
});
describe('scenes', () => {
  test('on a wave her own curl is the loudest thing', () => { const s = make().run(4), [a, b] = s.scene.mix.curls, x = s.scene.mix, mine = a.brk === s.game.board.o.st.brk ? a : b; expect(mine.brk).toBe(s.game.board.o.st.brk); expect(mine.gain).toBeGreaterThan(x.far); expect(mine.gain).toBeGreaterThan(x.wind); expect(mine.d).toBeLessThan(45); });
  test('nothing jumps: curls fade when they are swapped, at 30 and at 10 pictures a second', () => { for (const dt of [1 / 30, 0.1]) { const s = make(false, 900, 900); let worst = 0, was = [0, 0]; s.run(60, () => { s.scene.mix.curls.forEach((c, i) => { worst = Math.max(worst, Math.abs(c.gain - was[i]!)); was[i] = c.gain; }); for (const v of Object.values(s.scene.mix)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true); }, dt); expect(worst).toBeLessThan(dt > 0.05 ? 0.35 : 0.16); } });
  test('the tube closes over everything and opens again', () => { const s = make().run(2), b = s.game.board; for (let i = 0; i < 30; i++) { b.cover = 1; s.scene.step(1 / 30, s.game.moment); } expect(s.scene.mix.tube).toBeGreaterThan(0.95); expect(s.scene.news.tube).toBe(true); for (let i = 0; i < 45; i++) { b.cover = 0; s.scene.step(1 / 30, s.game.moment); } expect(s.scene.mix.tube).toBeLessThan(0.05); });
  test('a wave that throws takes a breath before', () => { const s = make(); s.game.ghostly = true; let t = 0; const heaves: number[] = [], thumps: number[] = []; s.run(80, () => { t += 1 / 30; for (const q of s.shots.splice(0)) (q.kind === 'heave' ? heaves : q.kind === 'thump' ? thumps : []).push(t); }); expect(heaves.length).toBeGreaterThan(0); expect(heaves.length).toBeLessThan(12); for (const h of heaves.filter((q) => q < 77)) expect(thumps.some((q) => Math.abs(q - h - 1.6) < 0.15), `the lip lands after ${h}`).toBe(true); }, 30000);
  test('on the sand the board is silent and the sea is held back', () => { const s = make().run(1); s.game.flow.go('beach'); s.run(2); const x = s.scene.mix; expect([x.rail, x.grain, x.hum, x.tube]).toEqual([0, 0, 0, 0]); expect(s.scene.news.home).toBe(true); expect(s.shots.filter((q) => q.kind === 'hiss')).toHaveLength(1); });
  test('the open menu holds back what the board says', () => { const s = make().run(0.3); s.game.flow.over = 'menu'; expect(s.tell([['fall', 9]])).toEqual([]); });
  test('a crossing of the seam is not heard', () => { const s = make(false, 5, 5); let worst = 0, was = 0; s.run(30, (t) => { const v = s.scene.mix.far; if (t > 0.1) worst = Math.max(worst, Math.abs(v - was)); was = v; }); expect(worst).toBeLessThan(0.03); });
});
describe('what others say', () => {
  const at = (s: ReturnType<typeof make>, what: Heard['what'], more: Partial<Heard> = {}): Heard => ({ what, x: s.game.board.p.x + 15, y: 0, z: s.game.board.p.z - 15, ...more });
  test('a buoy strikes three times for one crest, however often it is told', () => { const s = make(false).run(0.3), h = at(s, 'bell', { note: 2 }); expect(s.tell([], [h]).map((q) => q.kind)).toEqual(['bell:2', 'bell:2', 'bell:2']); expect(s.tell([], [h])).toEqual([]); expect(s.tell([], [at(s, 'bell', { note: 3 })])).toHaveLength(3); });
  test('gulls call a few times, a whale blows once, and far things come later', () => { const s = make(false).run(0.3); const calls = s.tell([], [at(s, 'gull')]); expect(calls.length).toBeGreaterThanOrEqual(3); expect(calls.length).toBeLessThanOrEqual(5); expect(s.tell([], [at(s, 'whale')]).map((q) => q.kind)).toEqual(['blow']); const far = s.tell([], [at(s, 'dolphin', { x: s.game.board.p.x + 60 })])[0]!; expect(far.wait).toBeCloseTo(Math.hypot(60, 15) / 343, 1); });
  test('inside the tube the world is shut out', () => { const s = make().run(0.3); s.game.board.cover = 1; expect(s.tell([], [at(s, 'gull')])).toEqual([]); });
});
