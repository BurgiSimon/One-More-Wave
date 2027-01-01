// The first visit in the real sea, without a screen: the title runs, somebody presses, and the hints
// have to come in time. design/ux/screens-and-words.md, "Hints", the test below the table.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };
import { wrapAngle } from '../../../src/core/math.ts';
import { keepIn, load } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { Host } from '../../../src/game/host.ts';
import type { Hands } from '../../../src/ride/board.ts';
import { shortest } from '../../../src/sea/field.ts';
import { Hints, Witness, type HintId } from '../../../src/ui/hints.ts';
import { SEA } from '../../../src/world/layout.ts';

const DT = 1 / 60;
interface Visit { /** She counted as having been in a tube six seconds after the press. */ soon: boolean; /** What counted as learned one second after the press. */ known: string[]; said: { id: HintId; at: number }[]; /** When a wave let go of her. */ gone: number[]; /** First second inside a tube, -1 for never. */ covered: number }
/** Presses `press` seconds into the title and rides on for `sec`; `low` seconds after the hint for the tube she goes low, never without it. */
function visit(seed: number, press: number, sec: number, low = Infinity): Visit {
  const g = new Game(SEA, seed), host = new Host(g, { steering: true, rides: 0, keep: () => [], restore() {} }), w = new Witness(), h = new Hints(), v: Visit = { soon: false, known: [], said: [], gone: [], covered: -1 }; host.begin(null, SEA.start); let t = -press, riding = false;
  const hands = (to: Hands): void => { const told = v.said.find((s) => s.id === 'tube'); to.lean = 0; to.low = told !== undefined && t >= told.at + low; };
  g.parts.push({ update(m) { if (!m.flow.playing) return; if (t < 6 && w.inTube >= 1) v.soon = true; if (t < 1) v.known = load('omw.hints', 1, (k) => (k as { done: string[] }).done) ?? []; const was = h.voice, now = h.step(w.look(m), () => 'Hold Space'); if (now && now !== was) v.said.push({ id: now.id, at: t }); } });
  for (; t < sec; t += DT) { if (t >= 0 && !g.flow.playing) g.flow.go('play'); host.drive(DT, hands); g.step(DT); if (t < 0) continue; if (riding && !g.clock.carried) v.gone.push(t); riding = g.clock.carried; if (v.covered < 0 && g.board.cover > 0.4) v.covered = t; } return v;
}
beforeEach(() => { const kept = new Map<string, string>(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }); }); afterEach(() => { keepIn(null); });

describe('press 4 s into the title', () => {
  test.each([1, 3])('the hint for the tube comes in time for the very first tube, sea %d', (seed) => {
    const { said, covered } = visit(seed, 4, 15, 2); expect(said.map((s) => s.id).slice(0, 2)).toEqual(['lean', 'tube']); expect(said[1]!.at).toBeLessThan(7.5); expect(covered).toBeGreaterThan(said[1]!.at + 2); expect(covered).toBeLessThan(14);
  });
  test('hands off: after the wave 4 s of silence, then what she can do on flat water, as the first word there', () => {
    const { said, gone } = visit(1, 4, 40), after = said.filter((s) => s.at >= gone[0]!); expect(after[0]!.id).toBe('glide'); expect(after[0]!.at - gone[0]!).toBeGreaterThanOrEqual(data.hintTime.hush); expect(after[0]!.at - gone[0]!).toBeLessThan(data.hintWhen.glideOpen + 4); expect(said.length).toBe(3);
  });
});

test('a tube the ghost was in when somebody pressed teaches nobody: the hint for the tube is not lost', () => { for (const press of [17, 18, 19, 20]) expect(visit(1, press, 6.1).soon, `press at ${press} s`).toBe(false); });

test('a push or a flight the ghost began teaches nobody either', () => { for (const press of [1, 2, 3, 4, 5, 6]) expect(visit(1, press, 1.2).known, `press at ${press} s`).toEqual([]); });

describe('a beach with its fire is never passed over in silence', () => {
  /** She comes toward a beach from the sea, `off` radians beside the straight way; seconds from the first sight of it within 250 m until it is spoken of, -1 for never. */
  const approach = (name: string, off: number, hour: number): number => {
    const g = new Game(SEA, 7), b = SEA.beaches.find((s) => s.name === name)!, w = new Witness(), h = new Hints(), to = b.yaw + off; g.flow.go('play'); g.ghostly = false; g.clock.hour = hour; g.start(b.x + 270 * Math.cos(to), b.z + 270 * Math.sin(to), to + Math.PI); w.rides = 1; let seen = 0, told = -1;
    g.parts.push({ update(m) { const v = h.step(w.look(m), () => '', true, false); w.rides = Math.max(1, w.rides); if (told >= 0 || !m.flow.playing) return; if (v?.id === 'sand') told = seen; else if (w.beach() && !m.clock.carried) seen += m.dt; } }); for (let t = 0; t < 25 && told < 0; t += DT) { const { p, nose } = g.board, a = wrapAngle(Math.atan2(shortest(b.z - p.z), shortest(b.x - p.x)) - Math.atan2(nose.z, nose.x)); g.hands.lean = Math.abs(a) < 0.1 ? 0 : Math.sign(a); g.hands.low = false; g.step(DT); } return told;
  };
  test.each(SEA.beaches.map((b) => b.name))('%s, by day and by night', (name) => { for (const hour of [12, 18.4, 21]) for (const off of [-0.3, 0.3]) { keepIn(null); const kept = new Map<string, string>(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } }); const s = approach(name, off, hour); expect(s, `${hour} h, ${off}`).toBeGreaterThanOrEqual(0); expect(s, `${hour} h, ${off}`).toBeLessThan(data.hintTime.stand + 2); } });
});

test('whoever sits on her board and does what the word says is carried by a wave, in most seas', () => {
  let told = 0, carried = 0; for (const own of [false, true]) for (const [seed, x, z, way] of [[12, 661, 864, -0.75], [13, 1432, 1239, 0.82], [14, 949, 1700, 0.86], [15, 981, 515, 2.72], [16, 952, 1706, 0.87], [12, 771, 923, -1.74]] as const) {
    const g = new Game(SEA, seed), { board: b, clock: c, hands: h } = g, w = new Witness(), hints = new Hints(); g.flow.go('play'); g.ghostly = false; g.start(x, z, way, 350); b.rests = true; b.speed = 0; b.u.x = b.u.y = b.u.z = 0; b.sitting = 1; Object.assign(b, { quiet: 99, since: 99, own }); /* the last wave left her here, or she came here by herself */ w.rides = 2; w.since = w.without = 60; let said = -1; g.parts.push({ update(m) { hints.step(w.look(m), () => 'Hold Space, then let go'); } });
    for (let t = 0; t < 75; t += 1 / 30) { h.low = said >= 0 && t > said + 2 && t < said + 2.4; g.step(1 / 30); if (said < 0 && hints.voice?.id === 'wake') { said = t; told++; } if (said >= 0 && c.carried && c.ride >= 3) { carried++; break; } if (said >= 0 && t > said + 25) break; }
  } expect(told).toBeGreaterThanOrEqual(10); expect(carried).toBeGreaterThanOrEqual(told - 2);
});

test('whoever has sat for 40 s in silence hears of a wave within reach, and a few pushes bring her to it', () => {
  const places = [[14, -714, -212, -1.86, 584], [12, 343, 261, 2.99, 735], [16, 1673, -734, 0.21, 523], [14, -688, -171, -1.83, 549], [13, 1225, 1052, -2.39, 362], [12, 1364, -347, -1.59, 599], [13, 921, 1650, -1.61, 671], [15, 1698, -81, -3.12, 405]] as const; /* seeds, places and times at which a wave had left somebody whom no wave came to */ let told = 0, carried = 0; for (const [seed, x, z, way, from] of places) {
    const g = new Game(SEA, seed), { board: b, clock: c, hands: h } = g, w = new Witness(), hints = new Hints(), sits = 38; g.flow.go('play'); g.ghostly = false; g.start(x, z, way, from + sits); b.rests = true; b.speed = 0; b.u.x = b.u.y = b.u.z = 0; b.sitting = 1; Object.assign(b, { quiet: 99, since: 99 }); w.rides = 2; w.since = w.without = 60; w.sat = sits; let said = -1; g.parts.push({ update(m) { hints.step(w.look(m), () => 'Hold Space, then let go'); } });
    for (let t = 0; t < 40; t += 1 / 30) { const u = t - said - 2.5; h.low = said >= 0 && u >= 0 && u < 4.5 && u % 1.5 < 0.4; g.step(1 / 30); if (said < 0 && hints.voice) { expect(hints.voice.id).toBe('reach'); said = t; told++; expect(t).toBeLessThan(5); } if (said >= 0 && c.carried && c.ride >= 3) { carried++; break; } if (said >= 0 && t > said + 30) break; }
  } expect(told).toBe(places.length); expect(carried).toBeGreaterThanOrEqual(told - 2);
});
