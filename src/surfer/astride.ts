// Sitting on her board between the waves: where hips, feet and hands go on the way
// down and up again, and what she does while nothing happens. rider.ts asks it
// between the pose and the bones. Art bible, section 6, pose 13; riding rule 14.
// Numbers: data/surfer.json, `astride`. No drawing here.

import data from '../../data/surfer.json' with { type: 'json' };
import { clamp, damp, lerp, smooth } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import { deck, deckAt, halfWidth, type BoardShape } from './boards.ts';
import { POSES } from './mind.ts';
import { W, WORDS, type Pose, type Stance } from './solve.ts';

const A = data.astride, RAD = Math.PI / 180;
/** What moves together on the way: 0 and 1 a foot, 2 hips, 3 trunk, 4 arms, 5 eyes, 6 and 7 a knee. */
const GROUP = WORDS.map((w) => (w === 'heelF' ? 0 : w === 'heelB' ? 1 : w === 'kf' ? 6 : w === 'kb' ? 7 : /^(hip|hx|hz|open|bow|tip)$/.test(w) ? 2 : /^(bend|twist|side)$/.test(w) ? 3 : /^(gaze|look)$/.test(w) ? 5 : 4)), during = (d: readonly number[], a: number): number => smooth(d[0]!, d[1]!, a);
const cubic = (a: number, b: number, c: number, d: number, t: number): number => { const s = 1 - t; return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d; };

export class Astride {
  /** 0 on her feet .. 1 sitting: the board's own number. */ much = 0;
  /** 0..1: she has let go of the deck and rests. */ calm = 0;
  /** 0..1: water comes over her, or the board stands steep: she bends down to it. */ duck = 0;
  /** The board's own small movements in the water: radians up at the nose, to the right, metres up. */ pitch = 0; roll = 0; heave = 0;
  private side = 1; private eyes = 0; private readonly pose: Pose = POSES.astride.slice(); private readonly on = [0, 0, 0, 0, 0, 0, 0, 0];

  /** One picture on. `over`: metres of water over the board; `steep`: degrees the water leans; `snap`: she was elsewhere a moment ago. */
  update(much: number, dt: number, t: number, over: number, steep: number, calm: boolean, snap: boolean): void {
    this.much = much; if (much <= 0) { this.calm = this.duck = this.pitch = this.roll = this.heave = 0; return; } const R = A.rock, life = (calm ? 0.5 : 1) * smooth(0.5, 1, much);
    this.calm = Math.min(snap ? 1 : damp(this.calm, much >= 1 ? 1 : 0, A.settle, dt), smooth(0.7, 1, much)); this.duck = snap ? 0 : damp(this.duck, Math.max(smooth(A.duck.water[0]!, A.duck.water[1]!, over), A.duck.half * smooth(A.duck.steep[0]!, A.duck.steep[1]!, steep)) * much, A.duck.follow, dt);
    const bob = t / R.every; this.pitch = R.pitch * RAD * noise1(bob, 41) * life; this.roll = R.roll * RAD * noise1(bob * 0.83, 42) * life; this.heave = R.heave * noise1(bob * 1.21, 43) * life;
  }
  /** Where the deck's middle is over the water when the board stands `pitch` radians up at the nose: the hips press the tail down. */
  rise(shape: BoardShape, pitch: number): number { const x = A.hips[0]! * shape.long; return A.deck - x * Math.sin(pitch) - deckAt(shape, x) + this.heave; }
  /** Feet, hips and the places for her hands. */
  place(s: Stance, shape: BoardShape, t: number): void {
    const a = this.much, hx = A.hips[0]! * shape.long, H = s.hips; H.x = hx; H.y = deckAt(shape, hx) + A.hips[1]!; H.z = 0; s.sat = this.on[2] = during(A.down.hips, a); s.mid.x = (s.feet[0].x + s.feet[1].x) / 2; s.mid.z = (s.feet[0].z + s.feet[1].z) / 2;
    for (const i of [0, 1] as const) {
      const f = s.feet[i], side = i ? 1 : -1, u = (this.on[i] = during(A.down.feet[i]!, a)), L = A.legs, x = hx + L.ahead + L.swing * noise1(t / L.every, 51 + i) * a, w = halfWidth(shape, x + 0.05), z = side * (w + L.out), over = A.over[i]!; this.on[6 + i] = during(A.down.knees[i]!, a);
      if (u > 0) { f.x = cubic(f.x, lerp(f.x, x, over[0]!), lerp(f.x, x, over[1]!), x, u); f.y = cubic(f.y, f.y + over[2]!, over[3]!, -L.deep, u); f.z = cubic(f.z, lerp(f.z, z, 0.35), side * (w + over[4]!), z, u); f.turn = lerp(f.turn, 90 - side * L.turn, u); } f.free = smooth(0, 0.35, u); f.knee += A.knee * smooth(0, 0.3, u) * smooth(1, 0.7, u);
      const p = s.prop[i], ax = hx + A.hands[0]!, az = side * A.hands[1]!, ay = deck(shape, ax, az) + 0.03; p.x = s.at.x + s.nose.x * ax + s.up.x * ay + s.right.x * az; p.y = s.at.y + s.nose.y * ax + s.up.y * ay + s.right.y * az; p.z = s.at.z + s.nose.z * ax + s.up.z * ay + s.right.z * az;
    }
  }
  /** Lays sitting over the pose she would stand in. `sea`: degrees from the nose to the open sea, positive to the right; `glance`: degrees she looks aside for a moment. */
  over(from: Pose, t: number, dt: number, sea: number, glance: number, calm: boolean, snap: boolean): Pose {
    const { much: a, on, pose: o, duck, calm: rest } = this, P = POSES.astride, E = A.eyes; on[3] = during(A.down.trunk, a); on[4] = during(A.down.arms, a); on[5] = during(A.down.eyes, a); for (let i = 0; i < o.length; i++) o[i] = lerp(from[i]!, P[i]!, on[GROUP[i]!]!);
    // the sea is where the waves come from; when it is behind her she looks along the horizon and lets it be
    const far = Math.abs(sea); if (far < 150) this.side = sea < 0 ? -1 : 1; const to = this.side * Math.min(far, E.most) * lerp(1, E.behind, smooth(125, 165, far)) * (1 - 0.6 * duck); this.eyes = snap ? to : damp(this.eyes, to, E.follow, dt); const eye = clamp(this.eyes + glance * (1 - duck), -E.furthest, E.furthest) * rest, add = (k: keyof typeof W, v: number): void => { o[W[k]]! += v; };
    add('gaze', eye + 3 * noise1(t * 0.4, 44) * rest); add('look', 1.5 * noise1(t * 0.3, 45) * rest - 10 * duck); add('twist', -eye * E.trunk); add('open', -eye * E.hips);
    // hands on the deck while the legs are on their way, then on her thighs; the back lets go last
    const low = smooth(0, 0.45, a) * (1 - rest), hold = Math.max(on[4]! * (1 - rest), duck * a), life = (calm ? 0.6 : 1) * rest, breath = Math.sin((t * Math.PI * 2) / A.breath); add('bow', A.bent[0]! * low); add('bend', A.bent[1]! * low + A.duck.bend * duck); add('bow', A.duck.bow * duck);
    o[W.propF] = hold; o[W.propB] = hold; o[W.lapF]! *= rest * (1 - duck); o[W.lapB]! *= rest * (1 - duck);
    add('bend', -1.6 * breath + 1.5 * noise1(t * 0.23, 46) * life); add('side', 2 * noise1(t * 0.19, 47) * life); add('fy', 0.006 * breath); add('by', 0.006 * breath); return o;
  }
}
