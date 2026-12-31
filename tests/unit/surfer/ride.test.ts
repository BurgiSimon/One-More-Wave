// A minute of everything she can do, measured at every picture.
import { describe, expect, it } from 'vitest';
import data from '../../../data/surfer.json' with { type: 'json' };
import { clamp } from '../../../src/core/math.ts';
import type { Board, Hands, RideEvent } from '../../../src/ride/board.ts';
import { B } from '../../../src/surfer/bones.ts';
import { Rider } from '../../../src/surfer/rider.ts';
import { onWave, pumper, trial, turner, type Trial } from '../../helpers/ride.ts';
import { finite, limbs, now, soles, whole } from './helper.ts';

const FEET = 0.02, STEPS = 60;
interface Film { modes: Set<string>; poses: Set<string>; feet: [number, number]; knees: number; elbows: number; stretch: number; pictures: number; fine: boolean; flipped: number; reverted: number }
const film = (): Film => ({ modes: new Set(), poses: new Set(), feet: [9, -9], knees: 9, elbows: 9, stretch: 0, pictures: 0, fine: true, flipped: 0, reverted: 0 });
/** Rides `sec` seconds and measures her, `fps` pictures a second. */
function shoot(f: Film, t: Trial, sec: number, think: (b: Board, h: Hands, t: number) => void, fps = STEPS): Rider {
  const r = new Rider(), b = t.board, events: { e: RideEvent; v: number }[] = []; b.on = (e, v) => { events.push({ e, v }); };
  for (let i = 0; i < sec * fps; i++) {
    events.length = 0; t.run(1 / fps, think, fps); r.update(now(b, t.sea, { dt: 1 / fps, t: t.t, events })); f.pictures++; f.modes.add(b.mode); for (const [k, v] of Object.entries(r.mind.much)) if (v > 0.5) f.poses.add(k);
    f.fine &&= finite(r) && whole(r); f.flipped = Math.max(f.flipped, Math.abs(b.flip)); f.reverted = Math.max(f.reverted, Math.abs(b.revert)); const l = limbs(r); f.knees = Math.min(f.knees, ...l.knees); f.elbows = Math.min(f.elbows, ...l.elbows); f.stretch = Math.max(f.stretch, l.stretch);
    if (b.mode !== 'under') for (const s of soles(r, b.kind)) { f.feet[0] = Math.min(f.feet[0], s); f.feet[1] = Math.max(f.feet[1], s); }
  } return r;
}
/** Metres between her front knee and the middle of her trunk, belly to neck. */
const beside = (r: Rider): number => { const p = r.bones.p, a = p[B.belly]!, b = p[B.neck]!, k = p[B.shin[0]]!, u = [b.x - a.x, b.y - a.y, b.z - a.z] as const, q = [k.x - a.x, k.y - a.y, k.z - a.z] as const, on = clamp((q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2), 0, 1); return Math.hypot(q[0] - u[0] * on, q[1] - u[1] * on, q[2] - u[2] * on); };
const check = (f: Film): void => { expect(f.fine).toBe(true); expect(f.feet[0]).toBeGreaterThan(-FEET); expect(f.feet[1]).toBeLessThan(FEET); expect(f.knees).toBeGreaterThan(-0.005); expect(f.elbows).toBeGreaterThan(-0.02); expect(f.stretch).toBeLessThan(0.002); };

describe('a ride of a minute', () => {
  it('keeps her feet on the deck and her joints whole, both ways, in the air, flipping and falling', () => {
    const f = film();
    for (const way of [1, -1]) {
      const t = trial([{ secs: 40, speed: 9.5, hollow: 0.2 }], way); t.board.kind = way > 0 ? 'fish' : 'egg'; onWave(t, 14); const turns = turner(way), fast = pumper(way); t.board.falls = false;
      shoot(f, t, 13, (b, h, s) => { (s % 9 < 5 ? turns : fast)(b, h, s); if (b.mode === 'air' && !b.flipping && b.airLeft > 0.45) h.flip = way; if (b.mode === 'air' && b.airTime > 0.3) h.low = true; }); t.board.falls = true;
      (t.board as unknown as { fall(): void }).fall(); shoot(f, t, 5, (_b, h) => { h.lean = 0; h.low = false; });
    }
    const hollow = trial([{ secs: 40, speed: 9, hollow: 0.95 }]); hollow.board.kind = 'log'; onWave(hollow, 5, -4, 10, 0.05); shoot(f, hollow, 14, (b, h) => { h.lean = b.s < -5 ? 0.35 : b.s > -2.5 ? -0.35 : 0; h.low = true; });
    const air = trial(); air.board.kind = 'egg'; onWave(air, 14); shoot(f, air, 14, (b, h, s) => { const go = s % 5; h.lean = 0; h.low = go > 1; if (b.mode === 'ride' && go < 0.02 && s > 1) (b as unknown as { leave(up: number, why: string): void }).leave(6.5, 'launch'); if (b.mode === 'air' && s < 9 && !b.flipping) h.flip = 1; if (b.mode === 'air' && s > 9) h.lean = Math.abs(b.spun) < 2.5 ? 1 : 0; /* half a turn, so that she lands tail first */ });
    expect(f.pictures).toBeGreaterThanOrEqual(3600); expect([...f.modes].sort()).toEqual(['air', 'ride', 'under']); expect(f.poses.size).toBeGreaterThanOrEqual(15); expect(f.flipped).toBeGreaterThan(6); expect(f.reverted).toBeGreaterThan(2.5);
    check(f);
  });
  it('folds over the board on the way up, and opens again before she lands', () => {
    const t = trial(), r = new Rider(), b = t.board; onWave(t, 14); b.falls = false; const at = (): number => limbs(r).kneeBend.reduce((x, y) => x + y) / 2, idle = (_b: Board, h: Hands): void => { h.lean = 0; h.low = false; }, go = (): void => { t.run(1 / STEPS, idle, STEPS); r.update(now(b, t.sea, { dt: 1 / STEPS, t: t.t })); };
    for (let i = 0; i < 60; i++) go(); const before = at(); (b as unknown as { leave(up: number, why: string): void }).leave(6.5, 'launch'); while (b.airTime < 0.25) go(); const up = at(); while (b.mode === 'air' && b.airLeft > 0.06) go(); expect(up).toBeGreaterThan(before + 25); expect(r.mind.much.air).toBeLessThan(0.5); expect(at()).toBeLessThan(up - 15);
  });
  it('is as steady with ten pictures a second', () => {
    const f = film(), t = trial(); onWave(t, 14); shoot(f, t, 12, turner(1), 10); (t.board as unknown as { fall(): void }).fall(); shoot(f, t, 4, (_b, h) => { h.lean = 0; }, 10); check(f);
  });
  it('low, her chest comes down beside her front knee and not onto it: no leg stands out of the back of her shirt', () => {
    let near = 9; for (const way of [1, -1]) { const t = trial([{ secs: 40, speed: 9, hollow: 0.95 }], way), r = new Rider(); t.board.kind = 'fish'; onWave(t, 5, -4, 10); t.board.falls = false; for (let i = 0; i < 420; i++) { t.run(1 / STEPS, (_b, h) => { h.low = true; h.lean = Math.sin(i / 45) * way * 0.3; }, STEPS); r.update(now(t.board, t.sea, { t: t.t })); if (r.mind.much.low > 0.9) near = Math.min(near, beside(r)); } }
    expect(near).toBeGreaterThan(data.body.ribs - 0.03);
  });
});
