// What the board and the body throw: the sheet off the rail is in fan.ts, here are
// the drops that fly round it and everything else. The size of a fan is what a turn
// was worth, so the player reads the load rule from the water. Rules: design/gdd/riding.md, 3 to 10.

import type { Moment } from '../../game/moment.ts';
import type { RideEvent } from '../../ride/board.ts';
import { clamp01, lerp, smooth, type Vec3 } from '../../core/math.ts';
import { noise1 } from '../../core/rng.ts';
import { CELERITY, spot, type Spot } from '../../sea/sea.ts';
import { Fan } from './fan.ts';
import { CLUSTER, SHEET, SINGLE, SPRAY, SPRINKLE, STREAK, Tap, type Thrower } from './thrower.ts';

const S = SPRAY, GOLDEN = 0.618034;
/** 0..1: this place is on the front of a breaking wave. What is thrown there must travel with the wave, or the face runs over it at once. */
const onFace = (s: number, st: Spot['st']): number => smooth(0.25, 0.7, st.amp) * smooth(-17, -13, s) * smooth(10, 6, s);

export class RiderSpray {
  /** The sheet off her rail. */ readonly fan = new Fan();
  private readonly t: Thrower; private readonly rim = new Tap(); private readonly haze = new Tap(); private readonly wake = new Tap(); private readonly burst = new Tap(); private readonly foam = new Tap(); private readonly trail = new Tap();
  /** Seconds a burst off the lip still lasts, and how hard it is. */ private left = 0; private hard = 0; /** Seconds water still runs off the board after a launch. */ private wet = 0; private step = 0; private bubbles = 0; private readonly right: Vec3 = { x: 0, y: 0, z: 1 }; private readonly here = spot();
  constructor(t: Thrower) { this.t = t; }

  update(m: Moment, dt: number, much: number): void {
    if (m.seat) { this.left = this.wet = this.bubbles = 0; this.fan.rest(); this.fan.update(dt, m.board, 0, m.ox, m.oz, 0); return; } // she sits on the sand, her board stands beside her
    const b = m.board, n = b.nose, u = b.up, right = this.right; right.x = n.y * u.z - n.z * u.y; right.y = n.z * u.x - n.x * u.z; right.z = n.x * u.y - n.y * u.x;
    for (const { e, v } of m.events) this.event(m, e, v, much);
    const press = b.mode === 'ride' ? this.press(m) : 0; this.fan.update(dt, b, press, m.ox, m.oz, Math.min(1, much * 1.2));
    if (b.mode === 'ride') { this.rail(m, dt, much, press); this.white(m, dt, much); } else if (b.mode === 'air' && this.wet > 0) { this.wet -= dt; this.drip(m, dt, much); }
    if (this.left > 0 && b.mode !== 'under') { this.left -= dt; this.offLip(m, dt, much); }
    if (b.mode === 'under') this.sunk(m, dt, much);
  }

  /** How big the fan is, 0 .. 1.25: how hard the rail bites, and what the last surge was worth. */
  private press(m: Moment): number { const b = m.board, bite = clamp01((b.rail - S.rail.from) / (0.85 - S.rail.from)) * smooth(3, 7, b.speed), worth = b.surge * clamp01(b.won / lerp(2.5, 5, onFace(b.r, b.o.st))); /* a push on open water is smaller, and shows as much */ return Math.min(1.25, bite * (1 + 0.5 * worth) + 0.45 * worth) * (1 - S.rail.inTube * b.cover); } // in the tube the lens is close behind her: a smaller fan leaves her to be seen

  /** The drops of the fan: threads that tear off its foot, and fine ones that fly ahead of its edge. */
  private rail(m: Moment, dt: number, much: number, k: number): void {
    const b = m.board, t = this.t, r = t.rnd, { nose: q, up: u, v, u: over } = b, right = this.right, side = b.railSide;
    // the water itself moves with the wave; what is thrown keeps some of the board's way
    const wx = v.x - over.x, wy = v.y - over.y, wz = v.z - over.z; let n = this.rim.pour(S.rail.rate * k ** 1.25 * much, dt);
    for (let i = 0; i < n; i++) {
      const ago = this.rim.ago(i), e = (this.step = (this.step + GOLDEN) % 1), finger = 0.72 + 0.42 * noise1((m.t - ago) * 13, 31) + 0.16 * noise1((m.t - ago) * 37, 32), at = lerp(-0.85, 0.1, r() ** 0.8), out = lerp(S.rail.out[0]!, S.rail.out[1]!, k) * (0.55 + 0.5 * r()) * finger, high = lerp(S.rail.up[0]!, S.rail.up[1]!, k) * (0.08 + 0.92 * e) * finger, keep = lerp(0.62, 0.3, e) * (0.85 + 0.25 * r());
      const px = b.p.x - v.x * ago + q.x * at + right.x * side * 0.24, py = b.p.y - v.y * ago + q.y * at + right.y * side * 0.24 + 0.04, pz = b.p.z - v.z * ago + q.z * at + right.z * side * 0.24;
      t.drop(px, py, pz, wx + over.x * keep + right.x * side * out + u.x * high * 0.6, wy * 0.6 + over.y * keep * 0.5 + right.y * side * out * 0.6 + (u.y * 0.6 + 0.4) * high, wz + over.z * keep + right.z * side * out + u.z * high * 0.5, lerp(S.rail.size[1]!, S.rail.size[0]!, e) * lerp(0.7, 1.2, k) * (0.7 + 0.6 * r()), r() < 0.93 ? STREAK : SINGLE, lerp(0.35, 0.9, e), 1, Math.min(b.p.y - 0.15, -0.35), ago);
    }
    n = this.haze.pour(S.rail.mist * k * much, dt); // it stands on the track behind her and thins as it rises
    for (let i = 0; i < n; i++) { const ago = this.haze.ago(i), up = lerp(0.4, 1, k) * (0.6 + 0.8 * r()); t.puff(b.p.x - v.x * ago - q.x * 1.5 + right.x * side * 0.4, b.p.y - v.y * ago - q.y * 1.5 + 0.15, b.p.z - v.z * ago - q.z * 1.5 + right.z * side * 0.4, wx + over.x * 0.2 + right.x * side * 1.4 * k, wy * 0.6 + up, wz + over.z * 0.2 + right.z * side * 1.4 * k, 0.14 + 0.12 * k + 0.12 * r(), 0.7, 1, 0.22 + 0.18 * r(), 0.7, b.p.y - 0.5, ago); }
    // a fast board always lifts a little water at its nose and leaves some behind
    n = this.wake.pour(S.wake.rate * smooth(S.wake.from, 13, b.speed) * much, dt);
    for (let i = 0; i < n; i++) { const ago = this.wake.ago(i), s = r() < 0.5 ? 1 : -1, tail = r() < 0.6 ? -0.8 : 0.45; t.drop(b.p.x - v.x * ago + q.x * tail + right.x * s * 0.22, b.p.y - v.y * ago + q.y * tail + 0.03, b.p.z - v.z * ago + q.z * tail + right.z * s * 0.22, wx + over.x * 0.45 + right.x * s * (0.8 + r()), wy * 0.6 + 0.7 + 1.1 * r(), wz + over.z * 0.45 + right.z * s * (0.8 + r()), 0.04 + 0.06 * r(), STREAK, 0.65, 0.9, b.p.y - 0.4, ago); }
  }

  /** Riding through broken water, or sliding along on top of it. */
  private white(m: Moment, dt: number, much: number): void {
    const b = m.board, t = this.t, r = t.rnd, k = Math.max(b.foam, b.floating > 0 ? 0.8 : 0) * smooth(2, 7, b.speed), v = b.v, n = this.foam.pour(70 * k * much, dt);
    for (let i = 0; i < n; i++) { const ago = this.foam.ago(i), a = r() * 6.283, o = 0.3 + 0.7 * r(); t.drop(b.p.x - v.x * ago + Math.cos(a) * o, b.p.y - v.y * ago + 0.05, b.p.z - v.z * ago + Math.sin(a) * o * 0.7, v.x * 0.6 + Math.cos(a) * 1.5, 0.8 + 2.4 * r(), v.z * 0.8 + Math.sin(a) * 1.5, 0.08 + 0.16 * r(), r() < 0.4 ? SHEET : CLUSTER, 0.5 + 0.35 * r(), 0.9, b.p.y - 0.5, ago); }
  }

  /** Water runs off the tail for a moment after she leaves the wave. */
  private drip(m: Moment, dt: number, much: number): void {
    const b = m.board, t = this.t, r = t.rnd, v = b.v, n = this.trail.pour(150 * clamp01(this.wet / 0.4) * much, dt); for (let i = 0; i < n; i++) { const ago = this.trail.ago(i); t.drop(b.p.x - v.x * ago - b.nose.x * 0.8, b.p.y - v.y * ago, b.p.z - v.z * ago - b.nose.z * 0.8, v.x * 0.7 + t.around(), v.y * 0.75 - r(), v.z * 0.7 + t.around(), 0.05 + 0.1 * r(), r() < 0.7 ? SPRINKLE : SINGLE, 0.7, 0.8, -0.4, ago); }
  }

  /** The drops of the burst off the top: up, over the crest, and back with the wind. */
  private offLip(m: Moment, dt: number, much: number): void {
    const b = m.board, t = this.t, r = t.rnd, { nose: q, v } = b, k = this.hard, side = b.railSide, right = this.right, n = this.burst.pour((S.lip.drops / S.lip.seconds) * k * much, dt), push = b.side; // the wave runs to `side`; the fan opens the other way too
    for (let i = 0; i < n; i++) { const ago = this.burst.ago(i), e = (this.step = (this.step + GOLDEN) % 1), a = lerp(-1, 1, r()), finger = 0.75 + 0.4 * noise1(a * 5 + this.left * 9, 33), high = lerp(S.lip.up[0]!, S.lip.up[1]!, k) * (0.08 + 0.92 * e) * finger;
      t.drop(b.p.x - v.x * ago - q.x * 0.6 + a * 0.35, b.p.y - v.y * ago + 0.05, b.p.z - v.z * ago - q.z * 0.6 + right.z * side * 0.2, v.x * 0.35 + push * a * 2.2 * finger, high, -4.5 + 3.6 * e * k + right.z * side * 1.5, lerp(0.3, 0.2, e) * (0.7 + 0.6 * r()), r() < 0.8 ? SPRINKLE : r() < 0.7 ? STREAK : SINGLE, lerp(0.4, 0.95, e), 1, Math.max(0, b.p.y - 3), ago); }
  }

  /** Under water she is wrapped in bubbles; they rise until she does. */
  private sunk(m: Moment, dt: number, much: number): void {
    const b = m.board, t = this.t, r = t.rnd; if (b.under > 2.4 || this.bubbles <= 0) return; const n = Math.min(this.bubbles, this.foam.pour(S.fall.bubbles * lerp(1.4, 0.4, b.under / 2.4) * much, dt)); this.bubbles -= n;
    for (let i = 0; i < n; i++) { const a = r() * 6.283, o = 0.2 + 1.1 * r(); t.bubble(b.p.x + Math.cos(a) * o, b.p.y - 0.25 - 1.1 * r(), b.p.z + Math.sin(a) * o, b.v.x + t.around() * 0.6, -0.4 * r(), b.v.z + t.around() * 0.6, 0.12 + 0.2 * r(), b.p.y - 0.06, 0.8); }
  }

  private event(m: Moment, e: RideEvent, v: number, much: number): void {
    if (e === 'offLip') { this.left = S.lip.seconds; this.hard = clamp01((v - 4) / 9); this.fan.lip(this.hard); this.mist(m, S.lip.mist * this.hard * much, 0.7, 3.6 * this.hard); }
    else if (e === 'launch' || e === 'pop') this.wet = 0.45;
    else if (e === 'land') { const k = clamp01(v / 9); this.crown(m, Math.min(S.land.most, S.land.drops * v) * much, lerp(1.2, 6.4, k), lerp(1.4, 4.4, k)); this.mist(m, S.land.mist * k * much, 1.4, 1.2 + 1.6 * k); }
    else if (e === 'fall') { this.bubbles = 160; this.crown(m, S.fall.drops * much, S.fall.up[1]!, 3.6); this.mist(m, S.fall.mist * much, 1.8, 2.6); }
    else if (e === 'hat') this.crown(m, 26 * much, 1.7, 0.8); else if (e === 'up') { this.crown(m, 70 * much, 2.9, 2); this.wet = 0.3; } else if (e === 'duck') { this.crown(m, 90 * much, 3.4, 2.6); this.mist(m, 6 * much, 1.6, 1.8); }
  }

  /** A ring of water thrown out and up around her. */
  private crown(m: Moment, count: number, up: number, out: number): void {
    const b = m.board, t = this.t, r = t.rnd, v = b.v, soft = b.mode === 'under' ? 0.35 : 0.55, n = Math.round(count), vz = lerp(v.z * soft, -CELERITY - 1.2, onFace(b.r, b.o.st)); for (let i = 0; i < n; i++) {
      const a = ((i + r()) / n) * 6.283, e = r(), finger = 0.7 + 0.45 * noise1(a * 2.2 + b.p.x, 35), c = Math.cos(a), s = Math.sin(a), x = b.nose.x * c * 0.9 + this.right.x * s * 0.35, z = b.nose.z * c * 0.9 + this.right.z * s * 0.35; t.drop(b.p.x + x, b.p.y + 0.04, b.p.z + z, v.x * soft + (this.right.x * s * 1.25 + b.nose.x * c * 0.5) * out * finger, up * (0.12 + 0.88 * e) * finger, vz + (this.right.z * s * 1.25 + b.nose.z * c * 0.5) * out * finger, lerp(0.34, 0.1, e) * (0.7 + 0.6 * r()), e < 0.45 ? SHEET : e < 0.75 ? CLUSTER : r() < 0.85 ? STREAK : SINGLE, lerp(0.25, 0.8, e), 1, b.p.y - 0.4, 0); }
  }
  private mist(m: Moment, count: number, size: number, up: number): void {
    const b = m.board, t = this.t, r = t.rnd, n = Math.round(count), vz = lerp(b.v.z * 0.45, -CELERITY - 1, onFace(b.r, b.o.st)); for (let i = 0; i < n; i++) t.puff(b.p.x + t.around(), b.p.y + 0.2 + 0.4 * r(), b.p.z + t.around() * 0.6 - 0.4, b.v.x * 0.35 + t.around() * 1.4, up * (0.4 + 0.8 * r()), vz + t.around(), size * (0.35 + 0.35 * r()), 0.9, 0.8, (0.8 + 0.6 * r()) * Math.min(1, size / 1.4), 0.7, b.p.y - 0.4, 0);
  }

  /** What animals and buoys throw up. Who throws it also leaves the foam on the water (`m.mark`). */
  splashes(m: Moment, much: number): void {
    const t = this.t, r = t.rnd; for (const s of m.splashes) {
      const wet = 1 - (s.mist ?? 0), n = Math.min(160, Math.round((14 + 46 * s.size) * wet * much)), vx = s.vx ?? 0, out = s.up * 0.42, y = Math.max(s.y, m.sea.heightAt(s.x, s.z, this.here)), vz = lerp(s.vz ?? 0, Math.min(s.vz ?? 0, -CELERITY - 1), onFace(this.here.r, this.here.st)); for (let i = 0; i < n; i++) { const a = ((i + r()) / n) * 6.283, e = r(), q = s.size * 0.5 * (0.5 + 0.5 * r()), finger = 0.7 + 0.45 * noise1(a * 1.6 + s.x, 36), c = Math.cos(a), d = Math.sin(a); t.drop(s.x + c * q, y + 0.03, s.z + d * q, vx + c * out * finger, s.up * (0.25 + 0.75 * e) * finger, vz + d * out * finger, Math.min(0.5, 0.1 + 0.13 * s.size) * lerp(1.3, 0.5, e) * (0.7 + 0.6 * r()), e < 0.4 ? SHEET : e < 0.75 ? CLUSTER : SPRINKLE, lerp(0.25, 0.8, e), 1, y - 0.1, 0); }
      const p = Math.min(14, Math.round((1 + 3 * s.size) * (0.35 + (s.mist ?? 0)) * much)); for (let i = 0; i < p; i++) t.puff(s.x + t.around() * s.size * 0.4, y + 0.1, s.z + t.around() * s.size * 0.4, vx + t.around() * 0.6, s.up * (0.35 + 0.5 * r()), vz + t.around() * 0.6, s.size * (0.3 + 0.35 * r()) + 0.15, 1, 0.75, 1 + 0.9 * r(), 0.6, y - 0.2, 0, 1.3);
    }
  }
}
