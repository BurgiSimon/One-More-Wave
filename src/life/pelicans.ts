// Pelicans. A line of five to nine glides on the air that a standing wave pushes
// up, a metre over its lip, and beats its wings one bird after the other. Where
// the lip throws they lift, one after the other too, and come down again behind.
// The first bird leads; the others fly its way through the air, as far behind as
// their place in the line. The way is kept in the frame of the swell, so a line
// that flies along a wave stays on it.

import { approach, clamp, damp, lerp, smooth, wrapAngle, type Vec3 } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { CELERITY } from '../sea/sea.ts';
import { pose, type Pose } from './pose.ts';
import { bank, LIFE, range, type Kind, type Senses } from './senses.ts';

const N = LIFE.pelicans, HOURS = LIFE.hours.pelicans, TRAIL = 96, STEP = 0.6;
/** One bird: height, and what its wings are doing. */
interface Bird { readonly pose: Pose; y: number; vy: number; yaw: number; lifted: number; quiver: number }

export class Pelicans implements Kind {
  readonly birds: Bird[] = Array.from({ length: N.line[1]! }, () => ({ pose: pose(), y: 0, vy: 0, yaw: 0, lifted: 0, quiver: 0 }));
  /** off: nobody; along: over the wave; away: leaving. */ mode: 'off' | 'along' | 'away' = 'off'; count = 0;
  private wait = N.first; private time = 0; private stay = 0; /** Which way along the wave, which line. */ private way = 1; private line = 0; /** They match her pace, or only pass. */ private along = true;
  private x = 0; /** z in the frame of the swell. */ private q = 0; private v = 0; private w = 0; private gone = 0; private weak = 0; private visits = 0; /** How firmly each bird holds itself over the lip: 1, and slowly 0 when they leave. */ private hold = 1;
  // the leader's way: places STEP metres apart, newest at `head`
  private readonly tx = new Float64Array(TRAIL); private readonly tq = new Float64Array(TRAIL); private head = 0; private part = 0;
  // when the leader began to beat its wings, and for how long: the last four times
  private readonly bout = [[-99, 0], [-99, 0], [-99, 0], [-99, 0]] as [number, number][]; private next = 0; private readonly at: Vec3 = { x: 0, y: 0, z: 0 }; private readonly rng: Rng;
  constructor(rng: Rng) { this.rng = rng; }
  call(): void { this.wait = 0; }
  forget(): void { this.wait = this.mode === 'off' ? Math.min(this.wait, N.first) : N.first; this.mode = 'off'; for (const b of this.birds) b.pose.size = 0; }

  update(m: Moment, s: Senses): void {
    const awake = m.light.hour > HOURS[0]! && m.light.hour < HOURS[1]!;
    if (this.mode === 'off') { if (awake && (s.riding > 1.5 || s.gliding > 1.5 || m.seat)) this.wait -= m.dt; if (awake && this.wait <= 0 && !this.come(m, s)) this.wait = 1.5; return; }
    if (m.dt <= 0) { this.show(m, s, 0); return; }
    this.time += m.dt; this.lead(m, s, awake); this.show(m, s, m.dt);
    if (this.mode === 'away' && this.unseen(s)) { this.gone += m.dt; if (this.gone > 1) { this.mode = 'off'; this.wait = range(this.rng, N.gap); for (const b of this.birds) b.pose.size = 0; } } else this.gone = 0;
  }

  /** Chooses a wave and a place nobody looks at, and sets out. False when there is none right now. */
  private come(m: Moment, s: Senses): boolean {
    const { rng } = this, sea = m.sea, onWave = s.riding > 0, sailing = Math.abs(Math.cos(s.way)); this.along = onWave ? this.visits++ === 0 || rng() >= N.against : sailing > 0.75; this.way = onWave ? (this.along ? s.side : -s.side) : sailing > 0.3 ? Math.sign(Math.cos(s.way)) : rng() < 0.5 ? 1 : -1;
    this.line = onWave ? s.line : sea.lineOf(s.x, s.z + (this.along ? 26 : Math.sin(s.way) * 62)) ; const r = 12;
    for (let i = 0; i < 6; i++) { // from behind her, from the sea; or for a line that passes, from far to the side
      const x = s.x + this.way * (this.along ? -between(rng, 24, 46) : onWave ? -between(rng, 150, 190) : -between(rng, 120, 170)), z = sea.crestZ(this.line, x) + (onWave ? 1 : rng() < 0.7 ? 1 : -1) * (onWave && !this.along ? between(rng, 90, 170) : between(rng, 32, 62)); if (s.seen(x, 8, z, r) || s.seen(x - this.way * N.apart * (N.line[1]! - 1), 8, z, r) /* nor the last of them */ || m.world.land(x, z) > 2) continue;
      this.mode = 'along'; this.time = this.gone = this.weak = 0; this.hold = 1; this.stay = range(rng, N.stay); this.count = Math.round(range(rng, N.line)); this.x = x; this.q = z + CELERITY * sea.t; this.v = N.speed; this.w = 0; this.next = 0.6; this.part = 0;
      for (const b of this.bout) b[0] = -99; for (let k = 0; k < TRAIL; k++) { const j = (this.head - k + TRAIL * 2) % TRAIL; this.tx[j] = x - this.way * k * STEP; this.tq[j] = this.q; }
      this.birds.forEach((b, k) => { b.y = 7 + (k % 2) * 0.4; b.vy = 0; b.yaw = this.way > 0 ? 0 : Math.PI; b.lifted = 0; b.quiver = rng(); b.pose.size = 0; b.pose.beat = rng() * 6; }); return true;
    }
    return false;
  }

  /** The first bird chooses the pace and holds the line over the crest. */
  private lead(m: Moment, s: Senses, awake: boolean): void {
    const { dt } = m, now = CELERITY * m.sea.t, crest = s.crest(this.x, this.line), off = crest + now - this.q, rel = (this.x - s.x) * this.way;
    if (this.mode === 'along') {
      this.weak = s.riding > 0 && s.state.amp < 0.12 && Math.abs(off) < 10 && rel > 60 ? this.weak + dt : 0; const lost = Math.hypot(this.x - s.x, crest - s.z) > 320;
      if (this.time > this.stay || !awake || this.weak > 3 || lost || rel > (this.along ? 150 : 70) || m.world.land(this.x + this.way * 45, crest) > -1) this.mode = 'away';
    }
    const going = this.mode === 'away', pace = this.along && !going && s.vx * this.way > 4 ? s.vx * this.way + clamp((N.ahead - rel) * 0.24, -3, 7) : N.speed + (going ? 2 : 0);
    this.v = approach(this.v, clamp(pace, N.slowest, N.fastest), 3.5 * dt); const eta = this.along ? 1.8 : Math.max(1.5, (rel - 48) / (this.v + Math.max(0, -s.vx * this.way))), aside = going ? 6 : clamp(off / eta, -15, 15); this.w = damp(this.w, aside, 1.6, dt); // those that pass have reached the lip well before her
    const dx = this.way * this.v * dt, dq = this.w * dt; this.x += dx; this.q += dq; this.part += Math.hypot(dx, dq);
    while (this.part >= STEP) { this.part -= STEP; this.head = (this.head + 1) % TRAIL; this.tx[this.head] = this.x; this.tq[this.head] = this.q; }
    if (this.time > this.next) { const long = between(this.rng, 1.6, 3); this.bout.pop(); this.bout.unshift([this.time, long]); this.next = this.time + long + between(this.rng, 2.4, 5.5); }
  }

  /** How strongly the bird that is `late` seconds behind the leader beats now. */
  private beating(late: number): number { let v = 0; const t = this.time - late; for (const [from, long] of this.bout) v = Math.max(v, smooth(0, 0.35, t - from) * smooth(long, long - 0.5, t - from)); return v; }

  private show(m: Moment, s: Senses, dt: number): void {
    const now = CELERITY * m.sea.t, going = this.mode === 'away'; this.hold = damp(this.hold, going ? 0 : 1, 0.9, dt);
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i]!, o = b.pose; if (i >= this.count) { o.size = 0; continue; }
      // its place on the leader's way, a little to the side of the bird before it
      const back = (i * N.apart - this.part) / STEP + 1, k = Math.max(0, Math.floor(back)), f = i ? clamp(back - k, 0, 1) : 0, a = (this.head - k + TRAIL * 2) % TRAIL, c = (a - 1 + TRAIL) % TRAIL, d = (a - 5 + TRAIL) % TRAIL, e = k > 4 ? (a + 4) % TRAIL : this.head;
      let x = i ? lerp(this.tx[a]!, this.tx[c]!, f) : this.x, q = i ? lerp(this.tq[a]!, this.tq[c]!, f) : this.q; const ex = this.tx[e]! - this.tx[d]!, eq = this.tq[e]! - this.tq[d]!, el = Math.hypot(ex, eq) || 1; x += (-eq / el) * this.way * N.aside * i * 0.35; q += (ex / el) * this.way * N.aside * i;
      let z = q - now; const crest = s.crest(x, this.line), off = z - crest, over = smooth(26, 8, Math.abs(off)); z = lerp(z, crest + N.aside * i * 0.6 + 2 * smooth(1, 2.2, s.state.phase), smooth(30, 5, Math.abs(off - N.aside * i)) * 0.8 * this.hold);
      // how high: over the lip, higher where it throws, higher again where there is land
      const throwing = s.state.amp > 0.35 && s.state.phase > (b.lifted > 0.4 ? 1.35 : 1.75) && over > 0.3; b.lifted = damp(b.lifted, throwing ? 1 : 0, throwing ? 5 : 1.6, dt); const top = Math.max(s.top(x, crest) * over, s.water(x, z)), climb = going ? smooth(0, 9, this.gone + this.time - this.stay) * 9 : (1 - over) * 2.6;
      const goal = Math.max(top + N.over + N.lift * b.lifted + climb, m.world.land(x, z) + 7); const lift = clamp((goal - b.y) * 9 - b.vy * 6, -6.5, 13); b.vy += lift * dt; b.y += b.vy * dt; if (b.y < top + 0.5) { b.y = top + 0.5; b.vy = Math.max(b.vy, 0); }
      const work = clamp(Math.max(this.beating(i * 0.27), smooth(0.7, 2.2, b.vy), throwing ? 1 - smooth(0.2, 1, b.y - goal + 1) : 0, this.v > N.speed + 2.5 ? 0.8 : 0), 0, 1); o.stroke = damp(o.stroke, work, work > o.stroke ? 9 : 4, dt); if (o.stroke > 0.02) o.beat += dt * Math.PI * 2 * N.beat * (1 + 0.12 * (b.quiver - 0.5)) * lerp(0.8, 1, o.stroke);
      const yaw = Math.atan2((eq / el) * this.v - N.crab * CELERITY, (ex / el) * this.v), turn = dt > 0 ? wrapAngle(yaw - b.yaw) / dt : 0; b.yaw = wrapAngle(b.yaw + wrapAngle(yaw - b.yaw) * (1 - Math.exp(-4 * dt))); o.roll = damp(o.roll, bank(this.v, clamp(turn, -1.2, 1.2), 0.6) + 0.05 * Math.sin(this.time * 0.9 + b.quiver * 9), 2.5, dt);
      this.at.x = x; this.at.y = b.y; this.at.z = z; s.over(this.at, N.fromLine); s.apart(this.at, N.fromHer, m.settings.now.lens === 'calm' ? N.fromLens * 1.5 : N.fromLens, 1); o.x = this.at.x; o.y = this.at.y; o.z = this.at.z; o.yaw = b.yaw; o.pitch = damp(o.pitch, Math.atan2(b.vy, this.v) * 0.7, 6, dt); o.lift = 0.05 * Math.sin(this.time * 1.3 + i); o.fold = 0; o.size = 1;
    }
  }
  /** None of them is in the picture, and they are not right beside her. */
  private unseen(s: Senses): boolean { for (let i = 0; i < this.count; i++) { const o = this.birds[i]!.pose; if (s.seen(o.x, o.y, o.z, 2) || s.far(o.x, o.y, o.z) < 25) return false; } return true; }
}
