// How she stands on the wave and how the board lies in it: the picture the game is remembered by.
import { describe, expect, it } from 'vitest';
import data from '../../../data/surfer.json' with { type: 'json' };
import type { Vec3 } from '../../../src/core/math.ts';
import { BOARDS } from '../../../src/surfer/boards.ts';
import { B } from '../../../src/surfer/bones.ts';
import { Rider } from '../../../src/surfer/rider.ts';
import { onWave, trial, turner, type Trial } from '../../helpers/ride.ts';
import { limbs, now } from './helper.ts';

const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z, from = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
/** Rides along the wave with quiet hands and calls `see` for every picture of the last `sec` seconds. */
function trimmed(way: number, sec: number, see: (r: Rider, t: Trial) => void): void { const t = trial(undefined, way), r = new Rider(); onWave(t, 12); for (let i = 0; i < 60 * (3 + sec); i++) { t.run(1 / 60, (_b, h) => { h.lean = 0; h.low = false; }); r.update(now(t.board, t.sea, { t: t.t })); if (i >= 180) see(r, t); } }
/** Height of the water at a place: the sea moves its points sideways too, so the one that ends up here is searched for. */
function water(t: Trial, atX: number, atZ: number): number { const c = { x: 0, y: 0, z: 0 }; let x = atX, z = atZ; for (let i = 0; i < 16; i++) { t.sea.point(x, z, c); x += (atX - c.x) * 0.7; z += (atZ - c.z) * 0.7; } return c.y; }
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;

describe.each([1, -1])('trim, way %i', (way) => {
  it('is a surfer, not a figure on a shelf: both knees well bent, one arm low ahead, the other behind', () => {
    const knee: number[][] = [[], []]; let straight = 180;
    trimmed(way, 3, (r) => {
      const l = limbs(r), p = r.bones.p; l.kneeBend.forEach((k, i) => knee[i]!.push(180 - k)); straight = Math.min(straight, ...l.elbowBend); const ahead = [0, 1].map((s) => dot(from(p[B.hand[s]!]!, p[B.chest]!), r.nose));
      expect(ahead[0]!).toBeGreaterThan(0.2); expect(ahead[1]!).toBeLessThan(-0.15); expect(dot(from(p[B.hand[0]]!, p[B.upper[0]]!), r.stand.tall)).toBeLessThan(-0.05);
    });
    for (const k of knee) { expect(mean(k)).toBeGreaterThan(85); expect(mean(k)).toBeLessThan(125); expect(Math.max(...k)).toBeLessThan(140); } expect(straight).toBeGreaterThan(25);
  });
  it('has the rail on the wave side in the water, the tail lower in it than the nose', () => {
    trimmed(way, 3, (r, t) => {
      const s = BOARDS[t.board.kind], half = s.wide * 0.4, spot = (along: number, across: number): { sea: number; over: number } => { const at = (k: 'x' | 'y' | 'z'): number => r.place[k] + r.deck[k] + r.nose[k] * along + r.right[k] * across, sea = water(t, at('x'), at('z')); return { sea, over: at('y') - sea }; };
      const back = -s.long * 0.25, a = spot(back, half), b = spot(back, -half), [wave, beach] = a.sea > b.sea ? [a, b] : [b, a]; expect(wave.over).toBeLessThan(-0.01); expect(wave.over).toBeGreaterThan(-0.12); expect(beach.over).toBeGreaterThan(0); const tail = spot(-s.long * 0.4, 0).over; expect(tail).toBeLessThan(0.02); expect(tail).toBeGreaterThan(-0.04); // the kick of the tail stands 4 cm over this plane
      expect(spot(s.long * 0.4, 0).over).toBeGreaterThan(tail);
    });
  });
  it('cuts the inside rail into the wall in a hard turn, and keeps the deck under her feet dry', () => {
    const t = trial(undefined, way), r = new Rider(); onWave(t, 12); const turns = turner(way); let most = 0, deep = 0, feet = 9;
    for (let i = 0; i < 300; i++) {
      t.run(1 / 60, turns); r.update(now(t.board, t.sea, { t: t.t })); const { roll } = r as unknown as { roll: number }; if (i < 60 || t.board.mode !== 'ride' || Math.abs(roll) < 0.5) continue;
      const s = BOARDS[t.board.kind], over = (along: number, across: number): number => { const at = (k: 'x' | 'y' | 'z'): number => r.place[k] + r.deck[k] + r.nose[k] * along + r.right[k] * across; return at('y') - water(t, at('x'), at('z')); };
      most = Math.max(most, Math.abs(roll)); deep = Math.min(deep, over(0, Math.sign(roll) * s.wide * 0.45)); feet = Math.min(feet, over(0, 0));
    } expect(most * 57.3).toBeGreaterThan(30); expect(most * 57.3).toBeLessThan(50); expect(deep).toBeLessThan(-0.04); expect(deep).toBeGreaterThan(-0.2); expect(feet).toBeGreaterThan(-0.02);
  });
  it('lets the braid lie on her back and swing without a jerk', () => {
    let was: Vec3 | null = null, far = 0, high = -9; trimmed(way, 4, (r) => { const b = r.bones.p[B.braid + 3]!, d = from(b, r.bones.p[B.chest]!); if (was) far = Math.max(far, Math.hypot(d.x - was.x, d.y - was.y, d.z - was.z)); was = d; high = Math.max(high, b.y - r.bones.p[B.head]!.y); }); expect(far).toBeLessThan(0.06); expect(high).toBeLessThan(0);
  });
});

describe('speed', () => {
  it('takes her lower the faster she goes', () => {
    const t = trial(), r = new Rider(); onWave(t, 12); const at = (speed: number): number => { const b = Object.create(t.board, { speed: { value: speed } }) as typeof t.board; for (let i = 0; i < 120; i++) r.update(now(b, t.sea, { t: i / 60 })); return r.mind.much.race; };
    expect(at(data.fast.from - 1)).toBeLessThan(0.05); expect(at(data.fast.to + 1)).toBeGreaterThan(0.9); expect(data.poses.race.tall).toBeLessThan(data.poses.trim.tall - 0.1);
  });
});
