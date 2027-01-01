// What the breaking wave throws. Seen along it, `d` metres ahead of the curl:
//   14 .. 0     the crest feathers, first in a few places: drops in the veil the wind takes (veil.ts)
//    0 .. -4    the lip falls and drops tear off its edge
//   -4 .. -13   it lands: the curtain
//  -10 .. -45   the white water tumbles; now and then a crown jumps out of it
// Every so often a hollow wave breathes out through its mouth.
// All of it is counted in the metres of a wave of size 1. On a bigger one, `g` times as big, every length is `g`
// times as long; what flies does so √g times as fast and as long, as falling water does; drops grow by √g.
// One look at the sea (`sea.at`) serves a whole tear of water, because it is dear.

import type { Moment } from '../../game/moment.ts';
import { clamp01, flat, lerp, smooth } from '../../core/math.ts';
import { hash2, noise1 } from '../../core/rng.ts';
import { CELERITY, phaseAt, spot, type Break, type Sea } from '../../sea/sea.ts';
import { grown, LIP } from '../../sea/profile.ts';
import { bowed, toDrawn } from '../mouth.ts';
import { along } from './pool.ts';
import { CLUSTER, SHEET, SINGLE, SPRAY, SPRINKLE, Tap, type Thrower } from './thrower.ts';

const S = SPRAY;
/** 0..1: the thrown sheet is drawn down on the water. The same sums as LANDED in src/gfx/water.ts. */
export const landed = (phase: number, hollow: number): number => smooth(2.5, 3.7, phase) * smooth(4.68, 4.46, phase) * smooth(0.35, 0.6, hollow);
/** What one curl remembers between two pictures. */
class Curl {
  readonly feather = new Tap(); readonly plume = new Tap(); readonly smoke = new Tap(); readonly fringe = new Tap(); readonly curtain = new Tap(); readonly inner = new Tap(); readonly haze = new Tap(); readonly wall = new Tap(); readonly crown = new Tap(); readonly tumble = new Tap(); readonly dust = new Tap(); readonly spitDrops = new Tap(); readonly spitMist = new Tap();
  /** Seconds until it breathes out, and how long it still does. */ wait: number; breath = 0; hollow = 0;
  constructor(wait: number) { this.wait = wait; }
}

/** How stout a cloud of spray is on a wave of this size. */
const stout = (amp: number): number => amp ** (amp > 1 ? 0.75 : 0.5);

/** How many m/s faster toward the beach a puff has to fly so that the wall of the wave behind it does not cut its soft rim off in a hard line. `way`: how fast the curl runs along x: ahead of it the wave looks later as it looks now behind that place. */
export function clearOf(sea: Sea, line: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number, drag: number, way: number): number {
  let more = 0; for (let f = 0.25; f < 0.9; f += 0.3) { const t = life * f, px = x + along(vx, S.wind[0]!, drag, t), from = px - way * t, face = sea.faceAt(from, line, Math.max(-0.4, y + along(vy, 0, drag, t))) - sea.crestZ(line, from) + sea.crestZ(line, px), over = z + along(vz, S.wind[1]!, drag, t) + CELERITY * t + 0.8 * size * (1.9 - 1.3 * Math.exp(-2.4 * f)) - face; if (over > 0) more = Math.max(more, (over * drag) / (1 - Math.exp(-drag * t))); }
  return more;
}

export class WaveSpray {
  private readonly t: Thrower; private readonly curls = new WeakMap<Break, { r: Curl; l: Curl }>(); private readonly o = spot();
  /** Seconds she has been in the tube. */ private inside = 0; /** She sees this curl from inside. */ private within = false; /** For an eye in the tube: how much further on the lip is drawn (../mouth.ts), in moments of breaking, and the same in metres for a wave of size 1. */ readonly mouth = { more: 0, metres: 0 }; /** That, for the curl at hand, in its own metres. */ private on = 0; /** Where the eye stands and looks; the way of the curl at hand past it, and how far behind it nobody looks. */ private readonly eye = { x: 0, z: 0, ax: 1, az: 0, by: 0, far: 5 };
  constructor(t: Thrower) { this.t = t; }

  /** True when she comes out of a tube after a second or more: then it breathes out behind her, in the picture as in the sound. */
  private leaves(m: Moment, dt: number): boolean { let out = false; for (const { e } of m.events) if (e === 'tubeIn') this.inside = 0; else if (e === 'tubeOut') { out ||= this.inside >= S.spit.after && m.board.mode === 'ride'; this.inside = 0; } if (m.board.cover > 0.5) this.inside += dt; return out; }

  update(m: Moment, dt: number, much: number): void {
    const { sea } = m, { eye, yaw } = m.lens, end = S.reach.end, she = m.board, out = this.leaves(m, dt); this.eye.x = eye.x; this.eye.z = eye.z; this.eye.ax = Math.cos(yaw); this.eye.az = Math.sin(yaw);
    for (const b of sea.breaks) {
      if (!b.born && Math.max(b.powerL, b.powerR) < 0.3) continue;
      for (let side = 1; side >= -1; side -= 2) {
        const right = side > 0, x = right ? b.xr : b.xl, z = sea.crestZ(b.line, x), power = (right ? b.powerR : b.powerL) * Math.min(1.1, b.size), g = Math.max(1, right ? b.sizeR : b.sizeL), away = flat(x - eye.x, z - eye.z) / Math.sqrt(g); if (power < 0.3 || away > end) continue; this.eye.by = (z - eye.z) * this.eye.az; this.eye.far = 5 * g;
        let two = this.curls.get(b); if (!two) { two = { r: new Curl(this.t.in(S.spit.every)), l: new Curl(this.t.in(S.spit.every)) }; this.curls.set(b, two); }
        const c = right ? two.r : two.l, hers = b === she.o.st.brk && side === she.side; this.on = hers ? this.mouth.metres * g : 0; this.within = hers && (she.cover > 0.1 || this.mouth.metres > 1); if (out && hers) c.wait = 0; const hollow = right ? b.hollowR : b.hollowL, run = right ? b.vr : b.vl, fade = 1 - smooth(end * 0.75, end, away), coarse = smooth(S.reach.fine, S.reach.coarse, away);
        // a point break has one curl; the other end stays where it is and only crumbles
        const strong = smooth(0.3, 0.9, power) * fade * (right ? (b.reef.right ? 1 : 0.35) : b.reef.left ? 1 : 0.35), detail = strong * (1 - coarse) * much * this.t.room;
        if (detail > 0.02) this.near(sea, c, b, side, x, run, hollow, detail, g, dt); if (coarse > 0.02) this.far(sea, c, b, side, x, hollow, strong * coarse * much, g, dt);
        this.breathe(sea, c, b, side, x, run, hollow, strong * much, g, dt); c.hollow = hollow;
      }
    }
  }

  /** The crest, the lip, the curtain and the white water, close enough to see drops. */
  private near(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, g: number, dt: number): void {
    const { t, o } = this, r = t.rnd, q = Math.sqrt(g); let n = c.feather.pour(S.feather.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.feather.ago(i), x = this.ready(b, side, cx, hollow, g); if (Number.isNaN(x) || !this.crest(sea, b, x, r() * 1.4 - 0.4)) continue; const ripe = clamp01(o.st.phase - 0.5);
      const high = q * t.in(S.feather.up) * lerp(0.55, 1, ripe), lean = side * (0.4 + r()) + t.around(); for (let j = 0; j < 5; j++) { const e = (j + r()) / 5; t.drop(o.p.x + t.around() * 0.3 * g, o.p.y + 0.02, o.p.z + CELERITY * ago + t.around() * 0.12 * g, lean + t.around() * 0.5, high * (0.25 + 0.8 * e), -CELERITY * (1 - 0.3 * e), q * lerp(S.feather.size[1]!, S.feather.size[0]!, e) * (0.7 + 0.6 * r()), e < 0.4 ? CLUSTER : SPRINKLE, 0.6 + 0.4 * r(), 0.45, 0, ago); } }
    // behind the lip the top keeps shedding water
    n = c.plume.pour(S.plume.rate * k * lerp(0.5, 1, hollow), dt);
    for (let i = 0; i < n; i++) { const ago = c.plume.ago(i), d = -r() * 24 * g, x = cx + side * (d - run * ago); if (!this.look(sea, b, x, 8.5 + r() * 3.5)) continue; const up = q * t.in(S.plume.up); for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.6 * g, o.p.y + 0.05, o.p.z + CELERITY * ago, side * r() + t.around(), up * (0.6 + 0.8 * r()), -CELERITY * (1 - 0.4 * r()), q * t.in(S.plume.size, 1.5), r() < 0.6 ? SPRINKLE : CLUSTER, 0.6 + 0.35 * r(), 0.4, 0, ago); }
    if (hollow > 0.35) this.falling(sea, c, b, side, cx, run, hollow, k * smooth(0.35, 0.8, hollow), g, dt);
    this.tumble(sea, c, b, side, cx, run, hollow, k, g, dt);
  }

  /** The thrown edge and the place where it comes down. */
  private falling(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, g: number, dt: number): void {
    const { t, o } = this, r = t.rnd, q = Math.sqrt(g); let n = c.fringe.pour(S.fringe.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.fringe.ago(i), x = cx + side * ((0.8 - 5 * r()) * g + this.on - run * ago); if (!this.lip(sea, b, x)) continue; const f = clamp01((o.st.phase - 2) / 2), y = lerp(o.p.y, -0.6 * o.st.amp, this.down()); if (o.st.phase > 3.95) continue;
      for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.5 * g, y + t.around() * 0.12 * g, o.p.z + CELERITY * ago, side * 0.6 + t.around() * 0.7, q * lerp(0.8, -6, f) + r() * 2, -CELERITY - q * lerp(6, 3, f) * (0.4 + 0.5 * r()), q * t.in(S.fringe.size, 1.5), r() < 0.65 ? SPRINKLE : r() < 0.7 ? CLUSTER : SINGLE, 0.7 + 0.25 * r(), 0.5, -0.5, ago); }
    n = c.curtain.pour(S.curtain.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.curtain.ago(i), deep = r(), x = cx + side * ((-4.3 - 9.5 * deep) * g + this.on - run * ago); if (!this.look(sea, b, x, LIP) || o.st.phase < 3.7 || o.st.phase > 4.8) continue;
      const hard = Math.sqrt(o.st.amp) * lerp(1, 0.62, deep) * (0.75 + 0.45 * noise1(x * 0.55 + b.line * 3.3, 21)), floor = -0.45, y = Math.max(o.p.y, floor) + 0.1, z = o.p.z + CELERITY * ago, lean = t.around();
      for (let j = 0; j < 7; j++) { const e = (j + r()) / 7, up = lerp(S.curtain.up[0]!, S.curtain.up[1]!, e ** 1.3) * hard, foot = e < 0.5; // low and thick at the foot, high and fine at the top
        t.drop(o.p.x + t.around() * 0.7 * g, y, z - 0.3 * g * r(), side * run * 0.3 + (lean + t.around()) * 1.5, up * (0.8 + 0.3 * r()), -CELERITY - q * lerp(5.5, 2, e) * (0.4 + 0.8 * r()), q * lerp(S.curtain.size[1]!, S.curtain.size[0]!, e) * (0.7 + 0.6 * r()), foot && r() < 0.6 ? SHEET : r() < 0.4 ? CLUSTER : SPRINKLE, lerp(0.3, 0.8, e) + 0.15 * r(), 0.8, floor, ago, 0.55); } }
    n = c.wall.pour(S.curtain.mist * k * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.wall.ago(i), deep = r(), x = cx + side * ((-4 - 11 * deep) * g + this.on - run * ago); if (!this.look(sea, b, x, LIP) || o.st.phase < 3.7) continue; const size = t.in(S.curtain.puff) * stout(o.st.amp), up = q * (3.4 + 4.2 * r()) * lerp(1, 0.7, deep), vz = -CELERITY - q * (1.5 + 2.5 * r()), life = 1.1 + 0.7 * r(), off = clearOf(sea, b.line, x, size * 0.5, o.p.z - 0.4, side * run * 0.35, up, vz, size, life, 0.7, side * run); if (off < 5 * q) t.puff(o.p.x, size * 0.5, o.p.z + CELERITY * ago - 0.4, side * run * 0.35, up, vz - off, size, 1, 0.45 + 0.3 * r(), life, 0.45, -0.4, ago, 0.7); }
    // inside the tube the same water jumps up in a low white wall, about as high as she is, and a haze hangs over it
    n = c.inner.pour(this.within ? S.inner.rate * k : 0, dt);
    for (let i = 0; i < n; i++) { const ago = c.inner.ago(i), x = cx + side * ((-1.9 - 3 * r()) * g + this.on - run * ago); if (!this.lip(sea, b, x) || this.down() < 0.35) continue; const hard = Math.sqrt(o.st.amp) * (0.85 + 0.35 * noise1(x * 0.8 + b.line * 5.1, 22)), lean = t.around();
      for (let j = 0; j < S.inner.drops; j++) { const e = (j + r()) / S.inner.drops; t.drop(o.p.x + t.around() * 0.6 * g, (0.5 * e - (this.on > 0 ? 0.15 : 0.4)) * o.st.amp, o.p.z + CELERITY * ago + (0.2 + 0.7 * r()) * o.st.amp, side * run * 0.85 + (lean + t.around()) * 1.2, lerp(S.inner.up[0]!, S.inner.up[1]!, e) * hard, -CELERITY + lerp(3, 1.2, e) * r(), q * lerp(S.inner.size[1]!, S.inner.size[0]!, e) * (0.7 + 0.6 * r()), e < 0.45 ? SHEET : r() < 0.5 ? CLUSTER : SPRINKLE, lerp(0.35, 0.85, e) + 0.12 * r(), 0.8, -0.6 * o.st.amp, ago, 0.6); } }
    n = c.haze.pour(this.within ? S.inner.mist * k * t.spare : 0, dt);
    for (let i = 0; i < n; i++) { const ago = c.haze.ago(i), x = cx + side * ((-1.9 - 3 * r()) * g + this.on - run * ago); if (!this.lip(sea, b, x) || this.down() < 0.35) continue; t.puff(o.p.x, (1.3 * r() - 0.3) * o.st.amp, o.p.z + CELERITY * ago + (0.1 + 0.8 * r()) * o.st.amp, side * run * 0.92, q * (0.1 + 0.5 * r()), -CELERITY + q * (0.8 + 2.6 * r()), t.in(S.inner.puff) * stout(Math.max(1, o.st.amp)), 1, 0.5 + 0.4 * r(), 0.7 + 0.5 * r(), 0.4, -0.5, ago, 0.9); }
  }

  /** The front of the white water: spray all along, and crowns that jump and fall. */
  private tumble(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, g: number, dt: number): void {
    const { t, o } = this, r = t.rnd, q = Math.sqrt(g), from = lerp(-1, -11.5, smooth(0.3, 0.7, hollow)); let n = c.crown.pour(S.crown.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.crown.ago(i), f = r() ** 1.5, d = (from - 40 * f) * g, x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.75)) continue; const hard = Math.sqrt(o.st.amp) * lerp(1, 0.45, f) * (0.65 + 0.5 * r()), lean = t.around() * 1.4, nx = o.n.x, nz = o.n.z;
      for (let j = 0; j < S.crown.drops; j++) { // slow ones at the root and quick ones at the tip, so it stays one piece while it rises
        const e = (j + r()) / S.crown.drops, a = t.around() * (1.2 - 0.5 * e), up = lerp(S.crown.up[0]!, S.crown.up[1]!, e * (1 - 0.35 * a * a)) * hard; t.drop(o.p.x + a * 0.6 * g, o.p.y + 0.05, o.p.z + CELERITY * ago + t.around() * 0.15 * g, (lean + a * 2.2) * (0.3 + 0.7 * e) * hard + nx, up, -CELERITY - (0.6 + 2.8 * e) * hard + nz, q * lerp(S.crown.size[1]!, S.crown.size[0]!, e ** 0.8) * (0.75 + 0.5 * r()), e < 0.5 ? SHEET : r() < 0.6 ? CLUSTER : SPRINKLE, lerp(0.2, 0.75, e) + 0.12 * r(), 0.7, Math.max(-0.2, o.p.y - 2.6 * g), ago, 0.6); } }
    n = c.tumble.pour(S.tumble.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.tumble.ago(i), f = r() ** 1.3, d = (from - 44 * f) * g, x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.5)) continue; const hard = Math.sqrt(o.st.amp) * lerp(1, 0.5, f), up = t.in(S.tumble.up) * hard;
      for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.6 * g, o.p.y + 0.02, o.p.z + CELERITY * ago, t.around() * 1.5, up * (0.6 + 0.7 * r()), -CELERITY - 1 - 2.5 * r() + 1.5 * o.n.z, q * t.in(S.tumble.size, 1.3), r() < 0.35 ? SHEET : r() < 0.5 ? CLUSTER : SPRINKLE, 0.25 + 0.5 * r(), 0.6, Math.max(-0.2, o.p.y - 1.8 * g), ago, 0.7); }
    n = c.dust.pour(S.tumble.mist * k * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.dust.ago(i), d = (from - 40 * r()) * g, x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.8)) continue; const size = t.in(S.tumble.puff) * stout(o.st.amp); t.puff(o.p.x, o.p.y + 0.2 * g, o.p.z + CELERITY * ago, t.around(), q * (1.2 + 1.4 * r()), -CELERITY, size, 0.8, 0.6, 1.1 + 0.8 * r(), 0.35, Math.max(-0.2, o.p.y - 1.4 * g), ago); }
  }

  /** Waves further away: the veil does the rest, here is the white that jumps at the foot. Only where the wave has broken: a hill that still comes has both its curls at one place and green water behind them. */
  private far(sea: Sea, c: Curl, b: Break, side: number, cx: number, hollow: number, k: number, g: number, dt: number): void {
    const { t, o } = this, r = t.rnd, q = Math.sqrt(g); let n = c.smoke.pour(S.far.mist * k * t.misty, dt);
    for (let i = 0; i < n; i++) { const x = cx + side * g * lerp(-4, -34, r()); if (!this.look(sea, b, x, -6) || o.st.phase < S.far.from) continue; const size = stout(g) * (1 + 1.3 * r()); t.puff(o.p.x, o.p.y + size * 0.3, o.p.z, side, q * (1.4 + 2 * r()), -CELERITY, size, 1, 0.8, 1.4 + 0.8 * r(), 0.3, o.p.y - 0.8 * g, c.smoke.ago(i)); }
    n = c.crown.pour(S.far.rate * k * t.room, dt);
    for (let i = 0; i < n; i++) { const x = cx + side * g * lerp(-3, -30, r()); if (!this.look(sea, b, x, hollow > 0.45 && r() < 0.5 ? 7.1 : -7) || o.st.phase < S.far.from) continue; t.drop(o.p.x, o.p.y + 0.2, o.p.z, t.around() * 2, q * (2 + 4 * r()), -CELERITY - r(), q * (0.4 + 0.5 * r()), r() < 0.4 ? SHEET : CLUSTER, 0.35 + 0.5 * r(), 0.6, -0.3, c.crown.ago(i)); }
  }

  /** Air caught in the tube comes out with a sigh: at times, and always when the tube closes. */
  private breathe(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, g: number, dt: number): void {
    if (hollow > 0.7) c.wait -= dt; if (c.breath <= 0 && (c.wait <= 0 || (c.hollow >= 0.62 && hollow < 0.62))) { c.breath = S.spit.seconds; c.wait = this.t.in(S.spit.every); } if (c.breath <= 0) return; c.breath -= dt; this.spit(sea, b, side, cx - side * 3.2 * g, run, k, dt, c.spitMist, c.spitDrops);
  }
  /** Blows mist and drops out of the tube along the wave. `x`: a few metres inside the mouth. The hollow is about 4.5 m wide and 2.6 m high there. */
  spit(sea: Sea, b: Break, side: number, x: number, run: number, k: number, dt: number, puffs: Tap, drips: Tap): void {
    const { t, o } = this, r = t.rnd; this.at(sea, b, x, -2.5); /* also behind the eye: it blows past it */ if (o.st.brk !== b || o.st.amp <= 0.25) return; const amp = o.st.amp, wide = stout(amp), quick = S.spit.speed * Math.sqrt(Math.max(1, amp)), z = sea.crestZ(b.line, x) - 3 * amp, y = 2 * amp; let n = puffs.pour(S.spit.mist * k, dt);
    for (let i = 0; i < n; i++) { const ago = puffs.ago(i), a = r() * 6.283, q = Math.sqrt(r()), v = run + quick * (0.65 + 0.5 * r()); const py = y + Math.sin(a) * q * 0.9 * amp, pz = z + Math.cos(a) * q * 1.5 * amp, up = 0.6 * Math.sin(a) + 0.5 * r(), vz = -CELERITY + Math.cos(a) * 1.2, size = wide * (0.35 + 0.5 * r()), life = 0.75 + 0.6 * r(), off = clearOf(sea, b.line, x, py, pz, side * v, up, vz, size, life, 0.6, side * run); if (off < 9 * Math.sqrt(Math.max(1, amp))) t.puff(x - side * run * ago, py, pz + CELERITY * ago, side * v, up, vz - off, size, 1, 0.85, life, 0.4, -0.4, ago, 0.6); }
    n = drips.pour(S.spit.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = drips.ago(i), v = run + quick * (0.7 + 0.6 * r()); for (let j = 0; j < 3; j++) { const a = r() * 6.283, q = Math.sqrt(r()); t.drop(x - side * run * ago, y + Math.sin(a) * q * 1.1 * amp, z + CELERITY * ago + Math.cos(a) * q * 1.8 * amp, side * v, 1.4 + 2.2 * r() + Math.sin(a), -CELERITY + Math.cos(a) * 2, 0.08 + 0.15 * r(), r() < 0.8 ? SPRINKLE : CLUSTER, 0.55 + 0.35 * r(), 0.7, -0.4, ago, 0.4); } }
  }

  /** Is the crest at x ready to feather? One place in every few metres long before the rest. */
  private ripe(x: number, line: number, phase: number): number {
    const i = Math.floor(x / S.feather.apart), at = (i + 0.2 + 0.6 * hash2(i, line, 13)) * S.feather.apart, wide = 0.8 + 1.5 * hash2(i, line, 14), here = (0.5 + 0.5 * hash2(i, line, 15)) * Math.exp(-(((x - at) / wide) ** 2));
    return Math.max(smooth(0.3, 0.95, phase) * Math.max(here, 0.12), smooth(1.3, 1.95, phase));
  }
  /** Looks for a place on the crest that feathers now; NaN when there is none, which costs next to nothing. */
  private ready(b: Break, side: number, cx: number, hollow: number, g: number): number { const r = this.t.rnd; for (let i = 0; i < 5; i++) { const d = lerp(-1.5, 30, r() ** 1.1), x = cx + side * d * g; if (r() < this.ripe(x, b.line, phaseAt(d, hollow))) return x; } return NaN; }
  /** The spot that stands against the sky for an eye low on the beach side, `up` metres of rest behind it. False when nothing breaks there. */
  private crest(sea: Sea, b: Break, x: number, up: number): boolean { const { o } = this; if (this.unseen(x)) return false; sea.at(x, b.line, 6, o); if (o.st.brk !== b || o.st.amp < 0.3) return false; const top = lerp(3.2, 8, smooth(1.1, 2.1, o.st.phase) * o.st.hollow), s = o.st.amp > 1 ? sea.sOf(top + up, o.st, o.sh) : top * grown(o.st.amp, o.st.phase) + up; if (Math.abs(s - 6) > 0.5) sea.at(x, b.line, s, o); const lean = 0.7 * o.st.amp * smooth(0.4, 0.95, o.st.phase) * smooth(2.7, 1.1, o.st.phase); /* the lip as the water draws it */ o.p.x -= o.sh.sx * lean; o.p.z -= o.sh.sz * lean; return true; }
  /** Behind the eye: what is thrown there nobody sees. */
  private unseen(x: number): boolean { const e = this.eye; return (x - e.x) * e.ax + e.by < -e.far; }
  /** Reads the sea `r` metres behind the crest, as counted on a wave of size 1. */
  private at(sea: Sea, b: Break, x: number, r: number): void { const { o } = this; let s = r; if (b.size > 1) { sea.shape(x, b.line, o.sh); sea.state(x, b.line, o.sh.c, o.st); s = sea.sOf(r, o.st, o.sh); } sea.at(x, b.line, s, o); }
  private look(sea: Sea, b: Break, x: number, r: number): boolean { if (this.unseen(x)) return false; this.at(sea, b, x, r); if (r === LIP && this.on > 0) toDrawn(sea, x, this.o, this.mouth.more); return this.o.st.brk === b && this.o.st.amp > 0.25; }
  /** 0..1: how far the edge of the sheet, at the place asked for last, is drawn down on the water. */
  private down(): number { const { phase, hollow } = this.o.st; return this.on > 0 ? bowed(phase, hollow) : landed(phase, hollow); }
  private lip(sea: Sea, b: Break, x: number): boolean { if (this.unseen(x)) return false; sea.atLip(x, b.line, this.o); if (this.on > 0) toDrawn(sea, x, this.o, this.mouth.more); return this.o.st.brk === b && this.o.st.amp > 0.25; }
  /** A place on the front of the white water; on a crumbling wave the front works its way down the face. `high`: how often it is the upper edge. */
  private front(sea: Sea, b: Break, x: number, high: number): boolean { const { o, t } = this; if (this.unseen(x)) return false; this.at(sea, b, x, t.rnd() < high ? lerp(-3, 7, t.rnd()) : lerp(-11, -2, t.rnd())); if (o.st.brk !== b || o.st.amp < 0.25) return false; return o.white > 0.35 || (o.st.phase > 1.8 && t.rnd() < 0.25); }
}
