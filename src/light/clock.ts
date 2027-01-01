// The sun only moves while a breaking wave carries her. This is the one clock of
// the game; everything that answers the hour reads it. Rules and numbers:
// design/gdd/clock-and-light.md.

import K from '../../data/clock.json' with { type: 'json' };
import { clamp, clamp01, smooth } from '../core/math.ts';
import type { Board } from '../ride/board.ts';
import { paceAt } from './light.ts';

const RAD = Math.PI / 180, REST = (90 - K.offLine) * RAD;
/** Knobs come in pairs: lively, calm. */
const of = (pair: readonly number[], calm: boolean): number => pair[calm ? 1 : 0]!;

export class DayClock {
  hour = 17.15; /** Bearing of sun and moon, radians from the beach, + toward +x. */ bearing = REST;
  /** "Hold this light". */ hold = false; calm = false;
  /** How fast the light moves now, 0..1. */ pull = 0;
  /** A breaking wave has her this very moment. */ pulled = false;
  /** This counts as a ride. */ carried = false; /** Seconds of the ride so far. */ ride = 0; /** How far the clouds have moved, degrees. */ drift = 0;
  private e = 0; private side = 1; private sideRead = false; /** Seconds she has gone along with a curl that runs to the other side. */ private other = 0; private since = 0; private without = 9; private toBeach = 0; /** Seconds since she last went toward the beach. */ private climbs = 0;

  /** `out` is how far the disc stands outside the picture, degrees; 0 inside. */
  update(dt: number, b: Board, out: number): void {
    dt = Math.min(dt, 0.1); const st = b.o.st; this.toBeach += (-b.v.z - this.toBeach) * Math.min(1, dt / 0.5);
    this.climbs = this.toBeach > K.toBeach ? 0 : this.climbs + dt; const goes = this.climbs === 0 || (this.carried && this.climbs < K.climb); // a turn off the top or a leap goes out to sea for a moment: the wave still has her
    const place = st.amp > 0.35 && st.near > -15 && st.near < K.aheadMax && b.r > -13 && b.r < 6, was = this.pulled; this.pulled = b.mode === 'ride' ? place && goes && b.foam < 0.6 : b.mode === 'air' ? was || this.carried : false;
    this.since = this.pulled ? this.since + dt : 0; this.without = this.pulled ? 0 : this.without + dt;
    if (!this.carried && this.since > 0.5) { this.carried = true; this.ride = 0; } if (this.carried && (this.without > 1.5 || b.mode === 'under')) this.carried = false; if (this.carried) this.ride += dt;
    const up = this.pulled && !this.hold; this.e = clamp01(this.e + (up ? dt / of(K.easeIn, this.calm) : -dt / of(K.easeOut, this.calm))); this.pull = this.e * this.e * (3 - 2 * this.e); if (this.e === 0) { this.pull = 0; this.sideRead = false; }
    // the side the curl she is with runs to. The end of a reef that breaks one way only lies still: who goes from there to the other one is on that other one's ride
    const { brk } = st, runs = !brk || (b.side > 0 ? brk.reef.right : brk.reef.left) ? b.side : -b.side, along = b.v.x * runs > K.along; if (runs === this.side) this.other = 0; else if (this.pulled && along) this.other += dt;
    if (this.sideRead ? this.other > K.again : this.since > 1) { this.sideRead = true; this.side = along ? runs : b.side; this.other = 0; }
    if (this.pull === 0) return;
    const on = (paceAt(this.hour) / 60) * this.pull * dt; this.hour = (this.hour + on) % 24; this.drift = (this.drift + on * of(K.clouds, this.calm)) % 360;
    const goal = this.side * REST, left = Math.abs(goal - this.bearing) / RAD, slow = of(K.swingIn, this.calm), fast = of(K.swingOut, this.calm), rate = Math.min(slow + (fast - slow) * smooth(0, 10, out), 0.8 * left + 0.3) * RAD; this.bearing += clamp(goal - this.bearing, -rate * this.pull * dt, rate * this.pull * dt);
  }
}
