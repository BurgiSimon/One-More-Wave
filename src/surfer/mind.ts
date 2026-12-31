// Which pose, and how she gets there. The board says what is going on; this turns
// it into one pose that is always on its way to another. Hips go first, the trunk
// follows, the arms come last. Poses and springs: data/surfer.json.

import data from '../../data/surfer.json' with { type: 'json' };
import { clamp, clamp01, damp, smooth } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import type { Board, RideEvent } from '../ride/board.ts';
import { W, WORDS, type Pose, type Word } from './solve.ts';

export type PoseName = keyof typeof data.poses;
type Written = Partial<Record<string, number | number[]>>;
const ARMS: Record<string, readonly Word[]> = { f: ['fx', 'fy', 'fz'], fe: ['fex', 'fey', 'fez'], b: ['bx', 'by', 'bz'], be: ['bex', 'bey', 'bez'] };
const written = (o: Pose, p: Written): Pose => { for (const [k, v] of Object.entries(p)) { if (Array.isArray(v)) ARMS[k]!.forEach((w, i) => { o[W[w]] = v[i]!; }); else if (k in W) o[W[k as Word]] = v!; } return o; };
/** All poses in full. */
export const POSES = ((): Record<PoseName, Pose> => { const trim = written(new Float64Array(WORDS.length), data.poses.trim); return Object.fromEntries(Object.entries(data.poses).map(([k, p]) => [k, written(trim.slice(), p)])) as Record<PoseName, Pose>; })();
/** Laid over each other in this order, the later ones on top. */
const ORDER = ['race', 'glide', 'hat', 'low', 'bottomToe', 'bottomHeel', 'climb', 'cutToe', 'cutHeel', 'lipToe', 'lipHeel', 'stand', 'tubeFront', 'tubeBack', 'duck', 'air', 'grab', 'land', 'rise', 'tumble'] as const satisfies readonly PoseName[];
type Layer = (typeof ORDER)[number];

const GIVE = data.body.give, SPRING = WORDS.map((w): readonly number[] => { const b = data.body; return /^(hip|hx|hz|open|bow|tip|kf|kb|heel)/.test(w) ? b.hips : /^(gaze|look)/.test(w) ? b.eyes : /^(bend|twist|side)/.test(w) ? b.trunk : b.arms; });

export class Mind {
  /** What the bones are asked for now. */ readonly pose: Pose = POSES.trim.slice();
  /** How much of each layer there is, 0..1. */ readonly much = Object.fromEntries(ORDER.map((k) => [k, 0])) as Record<Layer, number>;
  /** 1 when the wave stands on the side she faces, -1 behind her back. */ facing = 1;
  private readonly goal: Pose = POSES.trim.slice(); private readonly speed: Pose = new Float64Array(WORDS.length); private lip = 9; private landed = 9; private hit = 0; private follow = 0; private toWave = 1; private usual = 1;
  private readonly want = { ...this.much };
  /** Forgets every movement: after a jump to another place. */
  still(name: PoseName = 'trim'): void { this.pose.set(POSES[name]); this.speed.fill(0); for (const k of ORDER) this.much[k] = k === name ? 1 : 0; this.lip = this.landed = 9; this.follow = 0; this.usual = 1; }
  /** Something happened on the board. */
  hear(e: RideEvent, v: number): void { if (e === 'offLip') this.lip = 0; if (e === 'land') { this.landed = 0; this.hit = clamp(0.35 + v * 0.12, 0.35, 1); } }
  /** One pose alone, for the picture of a pose. */
  only(name: PoseName): void { this.pose.set(POSES[name]); }

  /** Every pose as much as it is wanted, one laid over the other. (By itself, so that the engine writes the sums out: inside `update` every number would be put in a box.) */
  private blend(dt: number): void {
    const { want: w, much, goal } = this; goal.set(POSES.trim); for (const k of ORDER) { const v = (much[k] = damp(much[k], w[k], 3 / data.poses[k].in, dt)); if (v < 0.003) continue; const p = POSES[k]; for (let i = 0; i < goal.length; i++) goal[i]! += (p[i]! - goal[i]!) * v; }
  }
  update(dt: number, b: Board, t: number, calm: boolean): void {
    const { want: w, much, goal } = this, st = b.o.st, es = b.o.es, n = b.up, f = b.nose; this.lip += dt; this.landed += dt; for (const k of ORDER) w[k] = 0;
    const across = (f.y * n.z - f.z * n.y) * es.x + (f.z * n.x - f.x * n.z) * es.y + (f.x * n.y - f.y * n.x) * es.z; if (Math.abs(across) > 0.12 * Math.hypot(es.x, es.y, es.z)) this.toWave = across > 0 ? 1 : -1; this.facing = this.toWave;
    const wave = smooth(0.2, 0.4, st.amp) * (b.r > -18 && b.r < 6 ? 1 : 0), lean = b.lean, turning = smooth(0.2, 0.85, Math.abs(lean)), away = -lean * this.toWave, foamy = b.foam;
    if (b.mode === 'ride') {
      const easy = (1 - wave) * (1 - b.low); w.race = wave * smooth(data.fast.from, data.fast.to, b.speed); w.glide = easy; w.hat = easy * (b.speed > 6.5 && noise1(t / 7, 31) > 0.12 && Math.abs(lean) < 0.3 ? 1 : 0); w.low = Math.max(b.low, foamy * 0.6);
      const carve = turning * (0.72 + 0.28 * b.low) * smooth(5, 8, b.speed); w[lean > 0 ? 'bottomToe' : 'bottomHeel'] = carve; w.climb = smooth(0.15, 0.55, -b.dive) * wave * (1 - 0.8 * b.low) * (1 - turning * 0.6);
      const cut = wave * smooth(0.35, 0.85, away) * smooth(-0.8, -2.4, b.r) * (b.dive < 0.9 ? 1 : 0.3); w[lean > 0 ? 'cutToe' : 'cutHeel'] = cut; if (this.lip < 0.55) w[lean > 0 ? 'lipToe' : 'lipHeel'] = 1;
      w.stand = smooth(0.05, 0.45, b.surge) * clamp(0.45 + b.won * 0.2, 0, 1) * (1 - b.low) + smooth(0.05, 0.3, b.floating) * 0.5;
      const under = st.near < 3.5 && st.near > -15 && st.hollow > 0.45 && b.low > 0.5 && b.r < 1 && b.r > -9 ? 1 : 0, tube = Math.max(smooth(0.08, 0.4, b.cover), under * wave) * (0.45 + 0.55 * Math.max(b.low, smooth(0.5, 0.9, b.cover))); w[this.toWave > 0 ? 'tubeFront' : 'tubeBack'] = tube; w.duck = b.ducking > 0 ? 1 : 0;
      w.land = this.landed < 0.5 ? this.hit * (1 - smooth(0.12, 0.5, this.landed)) : 0;
    } else if (b.mode === 'air') { const down = smooth(0.5, 0.85, b.airTime / Math.max(0.1, b.airTime + b.airLeft)); w.air = smooth(0, 0.06, b.airTime) * (1 - 0.85 * down); w.stand = 0.8 * down; /* folded over the board on the way up, open again before she lands */ w.grab = Math.max(b.grab, Math.abs(b.flip) > 0.05 ? 0.8 : 0); w.land = 0; }
    else { const F = data.fall; w.tumble = b.under < F.head - 0.45 ? 1 : 0; w.rise = b.under >= F.head - 0.45 && b.under < F.head + 0.3 ? 1 : 0; w.low = b.under > F.head + 0.1 ? 1 : 0; }
    this.blend(dt);
    // what no pose says: shoulders start a turn before the hips, eyes before both; the legs take the load; she breathes
    this.follow = damp(this.follow, lean, 4.5, dt); const add = (k: Word, v: number): void => { goal[W[k]]! += v; }, life = calm ? 0.5 : 1, ride = b.mode === 'ride' ? 1 : 0, busy = 1 - 0.7 * Math.max(b.low, turning);
    add('twist', -34 * (lean - this.follow) * ride); add('gaze', 26 * lean * ride * (1 - Math.max(much.cutToe, much.cutHeel, much.lipToe, much.lipHeel))); add('open', -10 * lean * ride);
    add('hip', -0.045 * clamp(b.load - 1.15, 0, 2) * ride); add('look', clamp(-b.dive * 14, -10, 12) * wave * ride); add('bow', clamp(b.load - 1, 0, 1.5) * 5 * ride);
    // on a face her back hand goes to the wall and the front one down the line, so the arms stand open on either side of her
    const face = this.toWave * wave * ride * (1 - Math.max(turning, much.tubeFront, much.tubeBack)); add('bz', 0.2 * face); add('fz', -0.1 * face);
    // every bump of the water ends in her knees: they give and stretch, the hands and the head stay behind
    this.usual = damp(this.usual, b.load, 1.4, dt); const bump = clamp(b.load - this.usual, -0.6, 0.8) * ride * life * GIVE; add('hip', -0.062 * bump); add('hx', 0.02 * bump); add('bow', 5 * bump); add('look', -4 * bump); add('fy', 0.075 * bump); add('by', 0.095 * bump); add('side', -2 * bump);
    const breath = Math.sin(t * 1.9); add('bend', (0.9 * breath + 1.6 * noise1(t * 0.7, 3)) * life); add('side', 2.6 * noise1(t * 0.8, 5) * life * busy); add('hx', 0.03 * noise1(t * 0.7, 8) * life * busy); add('twist', 4 * noise1(t * 0.55, 6) * life * busy); add('kb', 8 * noise1(t * 0.6, 17) * life * busy); add('hip', 0.012 * noise1(t * 1.3, 9) * life);
    add('fy', (0.045 * noise1(t * 1.1, 11) + 0.012 * breath) * life * busy); add('fz', 0.04 * noise1(t * 0.9, 12) * life * busy); add('by', (0.05 * noise1(t * 1.0, 13) - 0.01 * breath) * life * busy); add('bx', 0.035 * noise1(t * 0.8, 14) * life * busy); add('gaze', 7 * noise1(t * 0.45, 15) * life * busy * (1 - b.cover));
    // chop under the board goes into the arms, not the head
    const steps = Math.max(1, Math.ceil(dt * 90)), h = dt / steps; for (let s = 0; s < steps; s++) for (let i = 0; i < goal.length; i++) { const own = SPRING[i]!, k = own[0]!, c = own[1]!; this.speed[i]! += ((goal[i]! - this.pose[i]!) * k - this.speed[i]! * c) * h; this.pose[i]! += this.speed[i]! * h; }
    for (const k of ['hat', 'rail', 'dragB', 'wall', 'dragF', 'heelF', 'heelB'] as const) if (this.pose[W[k]]! < 0) this.pose[W[k]] = 0; for (const k of ['hat', 'rail', 'dragB', 'wall', 'dragF'] as const) this.pose[W[k]] = clamp01(this.pose[W[k]]!);
  }
}
