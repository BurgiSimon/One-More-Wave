// What the breaking wave throws. Seen along it, `d` metres ahead of the curl:
//   14 .. 0     the crest feathers, first in a few places, and the wind takes it back over the wave
//    0 .. -4    the lip falls and drops tear off its edge
//   -4 .. -13   it lands: the curtain
//  -10 .. -45   the white water tumbles; now and then a crown jumps out of it
// Every so often a hollow wave breathes out through its mouth.
// One look at the sea (`sea.at`) serves a whole tear of water, because it is dear.

import type { Moment } from '../../game/moment.ts';
import { clamp01, lerp, smooth } from '../../core/math.ts';
import { hash2, noise1 } from '../../core/rng.ts';
import { CELERITY, phaseAt, spot, type Break, type Sea } from '../../sea/sea.ts';
import { grown } from '../../sea/profile.ts';
import { CLUSTER, SHEET, SINGLE, SPRAY, SPRINKLE, Tap, type Thrower } from './thrower.ts';

const S = SPRAY;
/** What one curl remembers between two pictures. */
class Curl {
  readonly feather = new Tap(); readonly veil = new Tap(); readonly plume = new Tap(); readonly smoke = new Tap(); readonly fringe = new Tap(); readonly curtain = new Tap(); readonly wall = new Tap(); readonly crown = new Tap(); readonly tumble = new Tap(); readonly dust = new Tap(); readonly spitDrops = new Tap(); readonly spitMist = new Tap();
  /** Seconds until it breathes out, and how long it still does. */ wait: number; breath = 0; hollow = 0;
  constructor(wait: number) { this.wait = wait; }
}

export class WaveSpray {
  private readonly t: Thrower; private readonly curls = new WeakMap<Break, { r: Curl; l: Curl }>(); private readonly o = spot();
  /** Seconds she has been in the tube. */ private inside = 0;
  constructor(t: Thrower) { this.t = t; }

  /** True when she comes out of a tube after a second or more: then it breathes out behind her, in the picture as in the sound. */
  private leaves(m: Moment, dt: number): boolean { let out = false; for (const { e } of m.events) if (e === 'tubeIn') this.inside = 0; else if (e === 'tubeOut') { out ||= this.inside >= S.spit.after && m.board.mode === 'ride'; this.inside = 0; } if (m.board.cover > 0.5) this.inside += dt; return out; }

  update(m: Moment, dt: number, much: number): void {
    const { sea } = m, eye = m.lens.eye, end = S.reach.end, she = m.board, out = this.leaves(m, dt);
    for (const b of sea.breaks) {
      if (!b.born && Math.max(b.powerL, b.powerR) < 0.3) continue;
      for (let side = 1; side >= -1; side -= 2) {
        const right = side > 0, x = right ? b.xr : b.xl, z = sea.crestZ(b.line, x), power = (right ? b.powerR : b.powerL) * Math.min(1.1, b.size), away = Math.hypot(x - eye.x, z - eye.z); if (power < 0.3 || away > end) continue;
        let two = this.curls.get(b); if (!two) { two = { r: new Curl(this.t.in(S.spit.every)), l: new Curl(this.t.in(S.spit.every)) }; this.curls.set(b, two); }
        const c = right ? two.r : two.l; if (out && b === she.o.st.brk && side === she.side) c.wait = 0; const hollow = right ? b.hollowR : b.hollowL, run = right ? b.vr : b.vl, fade = 1 - smooth(end * 0.75, end, away), coarse = smooth(S.reach.fine, S.reach.coarse, away);
        // a point break has one curl; the other end stays where it is and only crumbles
        const strong = smooth(0.3, 0.9, power) * fade * (right ? (b.reef.right ? 1 : 0.35) : b.reef.left ? 1 : 0.35), detail = strong * (1 - coarse) * much * this.t.room;
        if (detail > 0.02) this.near(sea, c, b, side, x, run, hollow, detail, dt); if (coarse > 0.02) this.far(sea, c, b, side, x, hollow, strong * coarse * much, dt);
        this.breathe(sea, c, b, side, x, run, hollow, strong * much, dt); c.hollow = hollow;
      }
    }
  }

  /** The crest, the lip, the curtain and the white water, close enough to see drops. */
  private near(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, dt: number): void {
    const { t, o } = this, r = t.rnd; let n = c.feather.pour(S.feather.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.feather.ago(i), x = this.ready(b, side, cx, hollow); if (Number.isNaN(x) || !this.crest(sea, b, x, r() * 1.4 - 0.4)) continue; const ripe = clamp01(o.st.phase - 0.5);
      const high = t.in(S.feather.up) * lerp(0.55, 1, ripe), lean = side * (0.4 + r()) + t.around(); for (let j = 0; j < 5; j++) { const e = (j + r()) / 5; t.drop(o.p.x + t.around() * 0.3, o.p.y + 0.02, o.p.z + CELERITY * ago + t.around() * 0.12, lean + t.around() * 0.5, high * (0.25 + 0.8 * e), -CELERITY * (1 - 0.3 * e), lerp(S.feather.size[1]!, S.feather.size[0]!, e) * (0.7 + 0.6 * r()), e < 0.6 ? CLUSTER : SPRINKLE, 0.55 + 0.35 * r(), 0.45, 0, ago); } }
    n = c.veil.pour(S.feather.mist * k * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.veil.ago(i), x = this.ready(b, side, cx, hollow); if (Number.isNaN(x) || !this.crest(sea, b, x, r() * 1.4)) continue; const ripe = clamp01(o.st.phase - 0.5); const size = t.in(S.feather.puff) * lerp(0.7, 1.1, ripe); t.puff(o.p.x, o.p.y + size * 0.35, o.p.z + CELERITY * ago, side * r(), 3 + 3 * r(), -CELERITY, size, 0.55 + 0.45 * ripe, 0.85, 0.8 + 0.6 * r(), 0.25, o.p.y - 0.6, ago, 1.1); }
    // behind the lip the top keeps smoking
    n = c.plume.pour(S.plume.rate * k * lerp(0.5, 1, hollow), dt);
    for (let i = 0; i < n; i++) { const ago = c.plume.ago(i), d = -r() * 24, x = cx + side * (d - run * ago); if (!this.look(sea, b, x, 8.5 + r() * 3.5)) continue; const up = t.in(S.plume.up); for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.6, o.p.y + 0.05, o.p.z + CELERITY * ago, side * r() + t.around(), up * (0.6 + 0.8 * r()), -CELERITY * (1 - 0.4 * r()), t.in(S.plume.size, 1.5), r() < 0.6 ? SPRINKLE : CLUSTER, 0.6 + 0.35 * r(), 0.4, 0, ago); }
    n = c.smoke.pour(S.plume.mist * k * lerp(0.6, 1, hollow) * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.smoke.ago(i), d = -r() * 26, x = cx + side * (d - run * ago); if (!this.look(sea, b, x, 8.5 + r() * 4)) continue; const size = t.in(S.plume.puff); t.puff(o.p.x, o.p.y + size * 0.3, o.p.z + CELERITY * ago, side * r(), 3 + 3.4 * r(), -CELERITY, size, 1, 0.8, 1 + 0.7 * r(), 0.2, o.p.y - 0.7, ago, 1.1); }
    if (hollow > 0.35) this.falling(sea, c, b, side, cx, run, hollow, k * smooth(0.35, 0.8, hollow), dt);
    this.tumble(sea, c, b, side, cx, run, hollow, k, dt);
  }

  /** The thrown edge and the place where it comes down. */
  private falling(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, dt: number): void {
    const { t, o } = this, r = t.rnd; let n = c.fringe.pour(S.fringe.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.fringe.ago(i), x = cx + side * (0.8 - 5 * r() - run * ago); if (!this.look(sea, b, x, 7.1)) continue; const f = clamp01((o.st.phase - 2) / 2); if (o.st.phase > 3.95) continue;
      for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.5, o.p.y + t.around() * 0.12, o.p.z + CELERITY * ago, side * 0.6 + t.around() * 0.7, lerp(0.8, -6, f) + r() * 2, -CELERITY - lerp(6, 3, f) * (0.4 + 0.5 * r()), t.in(S.fringe.size, 1.5), r() < 0.65 ? SPRINKLE : r() < 0.7 ? CLUSTER : SINGLE, 0.7 + 0.25 * r(), 0.5, -0.5, ago); }
    n = c.curtain.pour(S.curtain.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.curtain.ago(i), deep = r(), x = cx + side * (-4.3 - 9.5 * deep - run * ago); if (!this.look(sea, b, x, 7.1) || o.st.phase < 3.7 || o.st.phase > 4.8) continue;
      const hard = Math.sqrt(o.st.amp) * lerp(1, 0.62, deep) * (0.75 + 0.45 * noise1(x * 0.55 + b.line * 3.3, 21)), floor = -0.45, y = Math.max(o.p.y, floor) + 0.1, z = o.p.z + CELERITY * ago, lean = t.around();
      for (let j = 0; j < 7; j++) { const e = (j + r()) / 7, up = lerp(S.curtain.up[0]!, S.curtain.up[1]!, e ** 1.3) * hard, foot = e < 0.5; // low and thick at the foot, high and fine at the top
        t.drop(o.p.x + t.around() * 0.7, y, z - 0.3 * r(), side * run * 0.3 + (lean + t.around()) * 1.5, up * (0.8 + 0.3 * r()), -CELERITY - lerp(5.5, 2, e) * (0.4 + 0.8 * r()), lerp(S.curtain.size[1]!, S.curtain.size[0]!, e) * (0.7 + 0.6 * r()), foot ? SHEET : r() < 0.5 ? CLUSTER : SPRINKLE, lerp(0.2, 0.62, e) + 0.12 * r(), 0.8, floor, ago, 0.55); } }
    n = c.wall.pour(S.curtain.mist * k * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.wall.ago(i), deep = r(), x = cx + side * (-4 - 11 * deep - run * ago); if (!this.look(sea, b, x, 7.1) || o.st.phase < 3.7) continue; const size = t.in(S.curtain.puff) * Math.sqrt(o.st.amp); t.puff(o.p.x, size * 0.5, o.p.z + CELERITY * ago - 0.4, side * run * 0.35, (3.4 + 4.2 * r()) * lerp(1, 0.7, deep), -CELERITY - 1.5 - 2.5 * r(), size, 1, 0.45 + 0.3 * r(), 1.1 + 0.7 * r(), 0.45, -0.4, ago, 0.7); }
  }

  /** The front of the white water: spray all along, and crowns that jump and fall. */
  private tumble(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, dt: number): void {
    const { t, o } = this, r = t.rnd, from = lerp(-1, -11.5, smooth(0.3, 0.7, hollow)); let n = c.crown.pour(S.crown.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.crown.ago(i), f = r() ** 1.5, d = from - 40 * f, x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.75)) continue; const hard = Math.sqrt(o.st.amp) * lerp(1, 0.45, f) * (0.65 + 0.5 * r()), lean = t.around() * 1.4, nx = o.n.x, nz = o.n.z;
      for (let j = 0; j < S.crown.drops; j++) { // slow ones at the root and quick ones at the tip, so it stays one piece while it rises
        const e = (j + r()) / S.crown.drops, a = t.around() * (1.2 - 0.5 * e), up = lerp(S.crown.up[0]!, S.crown.up[1]!, e * (1 - 0.35 * a * a)) * hard; t.drop(o.p.x + a * 0.6, o.p.y + 0.05, o.p.z + CELERITY * ago + t.around() * 0.15, (lean + a * 2.2) * (0.3 + 0.7 * e) * hard + nx, up, -CELERITY - (0.6 + 2.8 * e) * hard + nz, lerp(S.crown.size[1]!, S.crown.size[0]!, e ** 0.8) * (0.75 + 0.5 * r()), e < 0.5 ? SHEET : r() < 0.6 ? CLUSTER : SPRINKLE, lerp(0.2, 0.75, e) + 0.12 * r(), 0.7, Math.max(-0.2, o.p.y - 2.6), ago, 0.6); } }
    n = c.tumble.pour(S.tumble.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = c.tumble.ago(i), f = r() ** 1.3, d = from - 44 * f, x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.5)) continue; const hard = Math.sqrt(o.st.amp) * lerp(1, 0.5, f), up = t.in(S.tumble.up) * hard;
      for (let j = 0; j < 4; j++) t.drop(o.p.x + t.around() * 0.6, o.p.y + 0.02, o.p.z + CELERITY * ago, t.around() * 1.5, up * (0.6 + 0.7 * r()), -CELERITY - 1 - 2.5 * r() + 1.5 * o.n.z, t.in(S.tumble.size, 1.3), r() < 0.35 ? SHEET : r() < 0.5 ? CLUSTER : SPRINKLE, 0.25 + 0.5 * r(), 0.6, Math.max(-0.2, o.p.y - 1.8), ago, 0.7); }
    n = c.dust.pour(S.tumble.mist * k * t.spare, dt);
    for (let i = 0; i < n; i++) { const ago = c.dust.ago(i), d = from - 40 * r(), x = cx + side * (d - run * ago); if (!this.front(sea, b, x, 0.8)) continue; const size = t.in(S.tumble.puff) * Math.sqrt(o.st.amp); t.puff(o.p.x, o.p.y + 0.2, o.p.z + CELERITY * ago, t.around(), 1.2 + 1.4 * r(), -CELERITY, size, 0.8, 0.6, 1.1 + 0.8 * r(), 0.35, Math.max(-0.2, o.p.y - 1.4), ago); }
  }

  /** Waves further away: a white plume along the top and one wall of white, a few big pieces instead of many small ones. */
  private far(sea: Sea, c: Curl, b: Break, side: number, cx: number, hollow: number, k: number, dt: number): void {
    const { t, o } = this, r = t.rnd; let n = c.smoke.pour(S.far.mist * k * t.misty, dt);
    for (let i = 0; i < n; i++) { const x = cx + side * lerp(4, -34, r()), low = r() < 0.4; if (!this.look(sea, b, x, low ? -6 : 9)) continue; const size = 1.6 + 2 * r(); t.puff(o.p.x, o.p.y + size * 0.4, o.p.z, side, 1.4 + 2 * r(), -CELERITY * (low ? 1 : 0.7), size, 1, 0.8, 1.6 + 0.9 * r(), 0.3, o.p.y - 0.8, c.smoke.ago(i)); }
    n = c.crown.pour(S.far.rate * k * t.room, dt);
    for (let i = 0; i < n; i++) { const x = cx + side * lerp(-3, -30, r()); if (!this.look(sea, b, x, hollow > 0.45 && r() < 0.5 ? 7.1 : -7)) continue; t.drop(o.p.x, o.p.y + 0.2, o.p.z, t.around() * 2, 2 + 4 * r(), -CELERITY - r(), 0.5 + 0.8 * r(), r() < 0.5 ? SHEET : CLUSTER, 0.35 + 0.5 * r(), 0.6, -0.3, c.crown.ago(i)); }
  }

  /** Air caught in the tube comes out with a sigh: at times, and always when the tube closes. */
  private breathe(sea: Sea, c: Curl, b: Break, side: number, cx: number, run: number, hollow: number, k: number, dt: number): void {
    if (hollow > 0.7) c.wait -= dt; if (c.breath <= 0 && (c.wait <= 0 || (c.hollow >= 0.62 && hollow < 0.62))) { c.breath = S.spit.seconds; c.wait = this.t.in(S.spit.every); } if (c.breath <= 0) return; c.breath -= dt; this.spit(sea, b, side, cx - side * 3.2, run, k, dt, c.spitMist, c.spitDrops);
  }
  /** Blows mist and drops out of the tube along the wave. `x`: a few metres inside the mouth. The hollow is about 4.5 m wide and 2.6 m high there. */
  spit(sea: Sea, b: Break, side: number, x: number, run: number, k: number, dt: number, puffs: Tap, drips: Tap): void {
    const { t, o } = this, r = t.rnd; if (!this.look(sea, b, x, -2.5)) return; const amp = o.st.amp, z = sea.crestZ(b.line, x) - 3 * amp, y = 2 * amp; let n = puffs.pour(S.spit.mist * k, dt);
    for (let i = 0; i < n; i++) { const ago = puffs.ago(i), a = r() * 6.283, q = Math.sqrt(r()), v = run + S.spit.speed * (0.65 + 0.5 * r()); t.puff(x - side * run * ago, y + Math.sin(a) * q * 0.9 * amp, z + CELERITY * ago + Math.cos(a) * q * 1.5 * amp, side * v, 0.6 * Math.sin(a) + 0.5 * r(), -CELERITY + Math.cos(a) * 1.2, 0.35 + 0.5 * r(), 1, 0.85, 0.75 + 0.6 * r(), 0.4, -0.4, ago, 0.6); }
    n = drips.pour(S.spit.rate * k, dt);
    for (let i = 0; i < n; i++) { const ago = drips.ago(i), v = run + S.spit.speed * (0.7 + 0.6 * r()); for (let j = 0; j < 3; j++) { const a = r() * 6.283, q = Math.sqrt(r()); t.drop(x - side * run * ago, y + Math.sin(a) * q * 1.1 * amp, z + CELERITY * ago + Math.cos(a) * q * 1.8 * amp, side * v, 1.4 + 2.2 * r() + Math.sin(a), -CELERITY + Math.cos(a) * 2, 0.08 + 0.15 * r(), r() < 0.8 ? SPRINKLE : CLUSTER, 0.55 + 0.35 * r(), 0.7, -0.4, ago, 0.4); } }
  }

  /** Is the crest at x ready to feather? One place in every few metres long before the rest. */
  private ripe(x: number, line: number, phase: number): number {
    const i = Math.floor(x / S.feather.apart), at = (i + 0.2 + 0.6 * hash2(i, line, 13)) * S.feather.apart, wide = 0.8 + 1.5 * hash2(i, line, 14), here = (0.5 + 0.5 * hash2(i, line, 15)) * Math.exp(-(((x - at) / wide) ** 2));
    return Math.max(smooth(0.42, 0.95, phase) * Math.max(here, 0.05), smooth(1.3, 1.95, phase));
  }
  /** Looks for a place on the crest that feathers now; NaN when there is none, which costs next to nothing. */
  private ready(b: Break, side: number, cx: number, hollow: number): number { const r = this.t.rnd; for (let i = 0; i < 5; i++) { const d = lerp(-1.5, 22, r() ** 1.1), x = cx + side * d; if (r() < this.ripe(x, b.line, phaseAt(d, hollow))) return x; } return NaN; }
  /** The spot that stands against the sky for an eye low on the beach side, `up` metres of rest behind it. False when nothing breaks there. */
  private crest(sea: Sea, b: Break, x: number, up: number): boolean { const { o } = this; sea.at(x, b.line, 6, o); if (o.st.brk !== b || o.st.amp < 0.3) return false; const s = lerp(3.2, 8, smooth(1.1, 2.1, o.st.phase) * o.st.hollow) * grown(o.st.amp, o.st.phase) + up; if (Math.abs(s - 6) > 0.5) sea.at(x, b.line, s, o); return true; }
  private look(sea: Sea, b: Break, x: number, s: number): boolean { sea.at(x, b.line, s, this.o); return this.o.st.brk === b && this.o.st.amp > 0.25; }
  /** A place on the front of the white water; on a crumbling wave the front works its way down the face. `high`: how often it is the upper edge. */
  private front(sea: Sea, b: Break, x: number, high: number): boolean { const { o, t } = this; sea.at(x, b.line, t.rnd() < high ? lerp(-3, 7, t.rnd()) : lerp(-11, -2, t.rnd()), o); if (o.st.brk !== b || o.st.amp < 0.25) return false; return o.white > 0.35 || (o.st.phase > 1.8 && t.rnd() < 0.25); }
}
