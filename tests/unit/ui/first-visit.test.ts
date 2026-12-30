// The first visit in the real sea, without a screen: the title runs, somebody presses, and the hints
// have to come in time. design/ux/screens-and-words.md, "Hints", the test below the table.
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import data from '../../../data/words.json' with { type: 'json' };
import { keepIn, load } from '../../../src/core/store.ts';
import { Game } from '../../../src/game/game.ts';
import { Host } from '../../../src/game/host.ts';
import type { Hands } from '../../../src/ride/board.ts';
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
  test('hands off: after the wave 4 s of silence, then the sentence that explains the game', () => {
    const { said, gone } = visit(1, 4, 40), after = said.filter((s) => s.at >= gone[0]!); expect(after[0]!.id).toBe('sun'); expect(after[0]!.at - gone[0]!).toBeCloseTo(data.hintTime.hush, 0); expect(said.length).toBe(3);
  });
});

test('a tube the ghost was in when somebody pressed teaches nobody: the hint for the tube is not lost', () => { for (const press of [17, 18, 19, 20]) expect(visit(1, press, 6.1).soon, `press at ${press} s`).toBe(false); });

test('a push or a flight the ghost began teaches nobody either', () => { for (const press of [1, 2, 3, 4, 5, 6]) expect(visit(1, press, 1.2).known, `press at ${press} s`).toEqual([]); });
