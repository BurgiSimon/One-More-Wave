// Terns. Every reef has a few of them, by day: they wheel over the shallow water,
// stand still in the air, fall, come up again. Whoever sees them from far away
// knows where the ground is near. They make room for her and scold.

import { clamp, clamp01, damp, lerp, smooth, wrapAngle, type Vec3 } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import type { Reef } from '../sea/reef.ts';
import { pose, type Pose } from './pose.ts';
import { bank, G, LIFE, range, type Kind, type Senses } from './senses.ts';

const N = LIFE.terns, HOURS = LIFE.hours.terns;
type Doing = 'wheel' | 'hover' | 'dive' | 'under' | 'leave';
interface Bird { readonly pose: Pose; doing: Doing; x: number; y: number; z: number; vx: number; vy: number; vz: number; /** Where it wants to go. */ tx: number; ty: number; tz: number; left: number; yaw: number; readonly own: number }
/** The birds of one reef. */
interface Colony { reef: Reef | null; readonly birds: Bird[]; leaving: boolean }

export class Terns implements Kind {
  readonly colonies: Colony[]; private scold = 8; private readonly rng: Rng; private readonly p: Vec3 = { x: 0, y: 0, z: 0 }; private readonly at: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(rng: Rng) { this.rng = rng; this.colonies = Array.from({ length: N.reefs }, () => ({ reef: null, leaving: false, birds: Array.from({ length: N.birds }, () => ({ pose: pose(), doing: 'wheel' as Doing, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, tx: 0, ty: 0, tz: 0, left: 0, yaw: 0, own: rng() })) })); }
  call(): void { this.scold = 0; }
  forget(): void { for (const c of this.colonies) { c.reef = null; for (const b of c.birds) b.pose.size = 0; } }

  update(m: Moment, s: Senses): void {
    const { hour } = m.light, awake = hour > HOURS[0]! && hour < HOURS[1]!; this.scold -= m.dt; for (let i = s.moved ? N.reefs : 1; i > 0; i--) this.settle(m, s, awake); let nearest: Bird | null = null, near = 130;
    for (const c of this.colonies) if (c.reef) { let left = 0; for (const b of c.birds) if (b.pose.size > 0 || b.doing !== 'leave') { left++; this.fly(m, s, c, b); const d = s.far(b.x, b.y, b.z); if (d < near && b.doing !== 'under') { near = d; nearest = b; } } if (!left) c.reef = null; }
    if (nearest && this.scold <= 0) { this.scold = range(this.rng, N.call); s.say('gull', nearest.x, nearest.y, nearest.z, lerp(1, 0.5, near / 130), Math.floor(this.rng() * 3)); }
  }

  /** Gives the nearest reefs their birds, and takes them from reefs that are far behind. */
  private settle(m: Moment, s: Senses, awake: boolean): void {
    for (const c of this.colonies) if (c.reef && (!awake || Math.hypot(c.reef.x - s.x, c.reef.z - s.z) > N.sight * 1.5)) { if (!c.leaving) { c.leaving = true; for (const b of c.birds) if (b.doing === 'wheel' || b.doing === 'hover') this.go(b, 'leave', 0); } }
    if (!awake) return;
    const free = this.colonies.find((c) => !c.reef); if (!free) return; let best: Reef | null = null, least = N.sight * 1.35;
    for (const r of m.world.reefs) { const d = Math.hypot(r.x - s.x, r.z - s.z); if (d < least && !this.colonies.some((c) => c.reef === r)) { least = d; best = r; } }
    if (!best) return; free.reef = best; free.leaving = false; const e = m.lens.eye, hid = s.moved || !s.seen(best.x, 9, best.z - 30, N.wide * 1.6), away = Math.atan2(best.z - e.z, best.x - e.x);
    for (const b of free.birds) { // there already after a cut and when nobody looks, else they come in from beyond sight
      this.aim(m, free, b); b.vx = b.vy = b.vz = 0; b.doing = 'wheel'; b.left = between(this.rng, 2, 8); b.yaw = this.rng() * 6; if (hid || least > N.sight) { b.x = b.tx; b.y = b.ty; b.z = b.tz; } else { b.x = e.x + Math.cos(away) * (N.sight + 20) + between(this.rng, -40, 40); b.z = e.z + Math.sin(away) * (N.sight + 20) + between(this.rng, -40, 40); b.y = 14; b.yaw = away + Math.PI; } this.aim(m, free, b);
    }
  }
  /** A new place to fly to, over the shallow part of the reef where waves are about to stand up. */
  private aim(m: Moment, c: Colony, b: Bird): void {
    const { rng } = this, r = c.reef!, deep = between(rng, -34, 74), side = r.right && (!r.left || rng() < 0.5) ? 1 : -1, e = side > 0 ? r.right : r.left, out = e ? e.offset(clamp(deep, 0, e.run)) : 0; let x = r.x, z = r.z;
    for (let i = 0; i < 5; i++) { x = r.x + side * out * between(rng, 0.2, 1) + between(rng, -1, 1) * N.wide * 0.6; z = r.z - deep + between(rng, -10, 10); if (Math.hypot(x - m.board.p.x, z - m.board.p.z) > N.shy * 1.3) break; } b.tx = x; b.tz = z; b.ty = between(rng, N.low, N.high);
  }
  private go(b: Bird, doing: Doing, left: number): void { b.doing = doing; b.left = left; }

  private fly(m: Moment, s: Senses, c: Colony, b: Bird): void {
    const { dt } = m, { rng } = this, h = m.board.p, hx = b.x - h.x, hy = b.y - h.y, hz = b.z - h.z, her = Math.hypot(hx, hy, hz), ex = b.x - m.lens.eye.x, ez = b.z - m.lens.eye.z, far = Math.hypot(ex, ez); b.left -= dt; let want = 0, fold = 0, pitch = 0, beat: number = N.beat;
    if (b.doing === 'dive') {
      const p = this.p; m.sea.point(b.tx, b.tz, p); const dx = p.x - b.x, dz = p.z - b.z, down = Math.max(0.3, b.y - p.y), t = down / Math.max(5, -b.vy); b.vx = damp(b.vx, clamp(dx / t, -7, 7), 5, dt); b.vz = damp(b.vz, clamp(dz / t, -9, 9), 5, dt); b.vy = Math.max(-15, b.vy - G * 1.3 * dt); fold = smooth(0, 0.3, -b.left); pitch = Math.atan2(b.vy, Math.hypot(b.vx, b.vz) + 1.5);
      if (b.y <= p.y + 0.12) { b.y = p.y - 0.1; s.splash(p.x, p.y, p.z, b.tx, b.tz, 0.35, 1.9); if (far < 90) s.say('splash', p.x, p.y, p.z, 0.25); this.go(b, 'under', between(rng, 0.35, 0.7)); }
    } else if (b.doing === 'under') { const p = this.p; m.sea.point(b.tx, b.tz, p); b.x = p.x; b.z = p.z; b.y = p.y - 0.55; b.vx = b.vz = 0; if (b.left <= 0) { b.vy = 3.2; b.y = p.y - 0.1; this.aim(m, c, b); this.go(b, c.leaving ? 'leave' : 'wheel', between(rng, 4, 9)); } }
    else {
      const still = b.doing === 'hover'; let ax = b.tx - b.x, ay = b.ty - b.y, az = b.tz - b.z; const d = Math.hypot(ax, az) || 1;
      if (b.doing === 'leave') { ax = ex / (far || 1); az = ez / (far || 1); ay = 24 - b.y; const v = N.speed * 1.7; b.vx = damp(b.vx, ax * v, 1.1, dt); b.vz = damp(b.vz, az * v, 1.1, dt); b.vy = damp(b.vy, clamp(ay * 0.3, -2, 2), 1.5, dt); want = 0.75; }
      else if (still) { b.vx = damp(b.vx, clamp(ax, -1, 1) + 0.5 * Math.sin(m.t * 2 + b.own * 9), 3, dt); b.vz = damp(b.vz, clamp(az, -1, 1), 3, dt); b.vy = damp(b.vy, clamp(ay, -1.5, 1.5) + 0.35 * Math.sin(m.t * 2.7 + b.own * 20), 3, dt); want = 1; beat *= 1.5; pitch = 0.55; if (b.left <= 0) { const low = s.water(b.x, b.z); if (s.foam(b.x, b.z) < 0.1 && b.y - low > 3 && rng() < 0.75) { b.tx = b.x; b.tz = b.z; b.vy = 0.6; this.go(b, 'dive', 0); } else { this.aim(m, c, b); this.go(b, 'wheel', between(rng, 3, 9)); } } }
      else { // in long curves: it turns only so fast
        const goal = Math.atan2(az, ax), turn = clamp(wrapAngle(goal - b.yaw) * 1.6, -1.9, 1.9), v = N.speed * (far > 260 ? 2 : 1) * (0.9 + 0.25 * Math.sin(m.t * 0.6 + b.own * 30)), a = b.yaw + turn * dt; b.vx = damp(b.vx, Math.cos(a) * v, 3, dt); b.vz = damp(b.vz, Math.sin(a) * v, 3, dt); b.vy = damp(b.vy, clamp(ay * 0.5, -2.4, 2.4), 2, dt); want = clamp01(0.3 + 0.5 * Math.sin(m.t * (0.7 + 0.3 * b.own) + b.own * 40) + b.vy * 0.3);
        if (b.left <= 0 || d < 3) { if (rng() < 0.6 && b.y > N.low) { b.tx = b.x + b.vx * 0.5; b.tz = b.z + b.vz * 0.5; b.ty = b.y; this.go(b, 'hover', range(rng, N.hover)); } else { this.aim(m, c, b); this.go(b, 'wheel', between(rng, 3, 9)); } }
      }
      // she comes: they part, up and to the sides
      if (her < N.shy) { const k = (1 - her / N.shy) * 34 * dt, l = Math.hypot(hx, hz) || 1; b.vx += (hx / l) * k; b.vz += (hz / l) * k; b.vy += k * 0.7; want = 1; if (still) { this.aim(m, c, b); this.go(b, 'wheel', 5); } if (her < N.shy * 0.7 && this.scold < 18) { this.scold = range(rng, N.call); s.say('gull', b.x, b.y, b.z, 1, 3); } }
    }
    if (b.doing !== 'under') { b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.doing !== 'dive' && b.y < 9) { const low = s.water(b.x, b.z); if (b.y < low + 2.4) b.vy += (low + 2.4 - b.y) * 24 * dt; b.y += Math.min(16 * dt, Math.max(0, low + 0.4 - b.y)); } }
    this.wings(s, b, dt, want, beat, fold, pitch, far);
  }
  /** How it holds itself, and where it is drawn. (By itself, so that the engine writes the sums out: inside `fly` every number would be put in a box.) */
  private wings(s: Senses, b: Bird, dt: number, want: number, beat: number, fold: number, pitch: number, far: number): void {
    const o = b.pose, v = Math.hypot(b.vx, b.vz), yaw = v > 1.2 ? Math.atan2(b.vz, b.vx) : b.yaw, turn = dt > 0 ? wrapAngle(yaw - b.yaw) / dt : 0; b.yaw = wrapAngle(b.yaw + wrapAngle(yaw - b.yaw) * (1 - Math.exp(-7 * dt)));
    o.stroke = damp(o.stroke, want, 6, dt); o.beat += dt * Math.PI * 2 * beat * (0.94 + 0.12 * b.own); o.fold = damp(o.fold, fold, 9, dt); o.roll = damp(o.roll, b.doing === 'dive' ? 0 : bank(v, clamp(turn, -2, 2), 0.9), 4, dt); o.pitch = damp(o.pitch, pitch || Math.atan2(b.vy, v + 3) * 0.7, 6, dt); o.lift = b.doing === 'hover' ? 0.1 : 0;
    const a = this.at; a.x = b.x; a.y = b.y; a.z = b.z; if (b.doing !== 'under') { s.over(a, N.fromLine); s.apart(a, N.fromHer, N.fromLens, 1); } o.x = a.x; o.y = a.y; o.z = a.z; o.yaw = b.yaw;
    // a long lens remembers far birds larger than they were, and beyond sight there are none
    o.size = (1 + N.grow * smooth(20, 220, far)) * smooth(N.sight, N.sight - 130, far); if (b.doing === 'leave' && far > 60 && !s.seen(b.x, b.y, b.z, 1)) o.size = 0;
  }
}
