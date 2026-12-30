// The eye. It rides along on the beach side of the wave and looks where she is
// going; it never cuts, never tilts, and never loses her. On a wave it follows
// the wave and not her nose, so turns stay calm. Framings: art bible section 2.

import data from '../../data/lens.json' with { type: 'json' };
import { clamp, clamp01, damp, lerp, smooth, wrapAngle, type Vec3 } from '../core/math.ts';
import type { Board } from '../ride/board.ts';
import { CELERITY, spot, type Sea } from '../sea/sea.ts';

type Shot = readonly [back: number, out: number, up: number, yaw: number, pitch: number, fov: number];
/** Where on the face of the wave the eye looks for the wall, metres behind the crest. */
const WALL = -3.6;
/** Metres between the eye and her, at least. */
const CLOSEST = 2;
/** Where on the way from the eye to her the wall is looked at; how far it must stand from that line there, per metre still to go; the furthest step out for it, metres. */
const SIGHT = [0.35, 0.6, 0.8] as const, FREE: number = data.free, FREE_UPRIGHT: number = data.freeUpright, STEP_OUT: number = data.stepOut;
const S = data as unknown as Record<string, Shot>, RAD = Math.PI / 180, /** Degrees the title's picture turns away from the wave, toward the light. */ TITLE_WAY: number = data.titleWay;
export type LensMode = 'play' | 'title' | 'beach';

export class Lens {
  readonly eye: Vec3 = { x: 0, y: 3, z: 0 };
  /** Where it looks: angle in the plane (0 = +x, PI/2 = out to sea), height angle, field of view in degrees. */
  yaw = 0; pitch = 0; fov = 40; aspect = 16 / 9;
  mode: LensMode = 'play';
  /** 0..1: the eye is under water. */ under = 0;
  /** Comfort "Lens": fewer and slower movements. */ calm = false;
  /** Seconds since the last breaking wave let go. */ private lost = 9;
  private way = 0; private seen = 0; private off = 0; private swing = 0; private readonly at: Vec3 = { x: 0, y: 0, z: 0 }; private readonly shot: number[] = [...S.ride!]; private tube = 0; private wave = 0; private wide = 0; /** 0..1: the wave is a giant, the eye stands back. */ private grand = 0; private air = 0; /** 0..1 fast on open water. */ private run = 0; private kick = 0; private title = 0; private fresh = true; private dip = 0; private dipV = 0; private lift = 0; private readonly fix = { x: 0, y: 0 };
  /** While set, the eye is held exactly here: the beach does that. */ held: { x: number; y: number; z: number; yaw: number; pitch: number; fov: number } | null = null;
  /** Puts it in place at once: at the start, or after a jump. */
  jump(): void { this.fresh = true; }
  /** A hard landing makes it nod. */
  nod(v: number): void { if (!this.calm) this.dipV -= Math.min(2.4, v * 0.22); }

  update(dt: number, b: Board, sea: Sea): void {
    if (this.held) { const h = this.held; this.eye.x = h.x; this.eye.y = h.y; this.eye.z = h.z; this.yaw = h.yaw; this.pitch = h.pitch; this.fov = h.fov; this.under = 0; this.fresh = true; return; }
    const snap = this.fresh; this.fresh = false; const go = (from: number, to: number, rate: number): number => (snap ? to : damp(from, to, this.calm ? rate * 0.7 : rate, dt));
    this.line = b.line; const st = b.o.st, onWave = b.mode !== 'under' && st.amp > 0.3 && st.near < 60 && b.r > -22 && b.r < 9 && b.foam < 0.8; this.lost = onWave ? 0 : this.lost + dt;
    this.wave = go(this.wave, onWave || (b.mode === 'air' && this.lost < 2) ? 1 : 0, onWave ? 2.2 : 1.1); this.air = go(this.air, b.mode === 'air' && b.airTime > 0.12 ? 1 : 0, 3.2); this.title = go(this.title, this.mode === 'title' ? 1 : 0, 1.5);
    const going = b.mode === 'ride' && b.wants.comfort < 0 && st.hollow > 0.35 && st.near < 7, inside = b.mode === 'ride' && b.sitting < 0.5 && !snap && b.r < 9 && this.behindLip(sea, b.line); this.tube = go(this.tube, b.cover > 0.3 || going || inside ? 1 : 0, going || inside || b.cover > 0.3 ? 2.9 : 1.8); // it goes in early, and comes out by the mouth
    // near the curl there is no room behind her: the eye steps out toward the beach
    const room = b.d - 1.5; this.grand = go(this.grand, onWave ? smooth(1.15, 3.4, b.big) : this.grand * 0.98, 1.4); const grand = this.grand; this.wide = go(this.wide, onWave && b.mode === 'ride' && room < 4.2 && b.foam < 0.5 && Math.abs(this.swing) < 0.5 ? smooth(4.2, 2, room) : 0, Math.abs(this.swing) < 0.5 ? 2.4 : 5);
    // which way the picture faces
    const heading = Math.atan2(b.nose.z, b.nose.x), along = (b.side >= 0 ? 0 : Math.PI) + (this.mode === 'title' ? TITLE_WAY * RAD * (b.side >= 0 ? 1 : -1) : Math.atan2(-b.o.sh.sx, b.o.sh.sz)); /* on the title the picture stands still, so that the sun stays in its letter */ let want = this.wave > 0.5 ? along : heading; if (b.mode === 'air' && this.wave <= 0.5) want = Math.atan2(b.v.z, b.v.x);
    if (snap) { this.way = want; this.swing = 0; } else {
      let turn = wrapAngle(want - this.way); if (this.wave > 0.5 && Math.abs(turn) > 2) turn = -Math.abs(turn) * (Math.cos(this.way) > 0 ? 1 : -1); // changing sides always swings over the beach
      const most = (this.calm ? 34 : 74) * RAD; this.swing = damp(this.swing, clamp(turn * (this.wave > 0.5 ? 1.9 : 1.6), -most, most), 4.5, dt); this.way = wrapAngle(this.way + this.swing * dt);
    }
    // fast on open water: lower, nearer and wider, so that the water runs. A push shoots her ahead of the eye for a moment
    this.run = go(this.run, b.mode === 'ride' || b.mode === 'air' ? smooth(data.runAt[0]!, data.runAt[1]!, b.speed) : 0, data.runIn); this.kick = go(this.kick, this.calm ? 0 : data.kick * b.surge * clamp01(b.won / 2), 5);
    // the framing, as a mix of the ones in the table
    const upright = smooth(1.05, 0.72, this.aspect), named = (i: number): number => (this.aspect < 1 ? lerp(S.uprightTitle![i]!, S.squareTitle![i]!, clamp01((this.aspect - 0.46) / 0.54)) : lerp(S.squareTitle![i]!, S.title![i]!, clamp01((this.aspect - 1) / 0.6))), pick = (land: Shot, tall: Shot, i: number): number => lerp(land[i]!, tall[i]!, upright), mix: number[] = [];
    for (let i = 0; i < 6; i++) { let v = lerp(lerp(pick(S.glide!, S.uprightGlide!, i), pick(S.run!, S.uprightRun!, i), this.run), pick(S.ride!, S.uprightRide!, i), this.wave); v = lerp(v, S.giant![i]! + (i === 5 ? 4 * upright : 0), grand * this.wave); v = lerp(v, S.wide![i]! + (i === 5 ? 12 * upright : 0), this.wide * (1 - this.tube) * (1 - grand)); v = lerp(v, lerp(pick(S.tube!, S.uprightTube!, i), S.giantTube![i]! + (i === 5 ? 6 * upright : 0), grand), this.tube * this.wave); v = lerp(v, S.air![i]! + (i === 5 ? 14 * upright : 0), this.air * (1 - this.tube) * (1 - 0.8 * grand)); v = lerp(v, named(i), this.title); mix.push(v); }
    if (this.wave > 0.5 && this.tube < 0.5) mix[0] = lerp(mix[0]!, clamp(room, 3.4, mix[0]!), this.wave * (1 - this.wide) * (1 - this.title)); // stay ahead of the curl
    if (this.tube > 0.3 && this.title < 0.5) mix[0] = Math.min(mix[0]!, clamp(b.d + 12.6 * b.big, 1.7, 12)); // the tube closes behind her: the eye stays out of the white water
    if (this.calm) { const one = lerp(S.calm![0]!, S.calm![1]!, upright), much = Math.tan((mix[5]! * RAD) / 2) / Math.tan((one * RAD) / 2); if (this.tube < 0.3) { mix[0]! *= much; mix[1]! *= much; } mix[5] = one; } // one field of view for everything: the eye steps nearer or further instead
    mix[0]! += this.kick * (1 - this.wave);
    for (let i = 0; i < 6; i++) this.shot[i] = go(this.shot[i]!, mix[i]!, i === 5 ? 2 : 2.6);
    const [near, out, up, yaw, pitch, fov] = this.shot as unknown as Shot;
    // she is followed closely along the way and softly up and down
    this.at.x = go(this.at.x + b.v.x * dt * (snap ? 0 : 1), b.p.x, 7); this.at.z = go(this.at.z + b.v.z * dt * (snap ? 0 : 1), b.p.z, 5); this.at.y = go(this.at.y, b.p.y, b.mode === 'air' ? 3.4 : 2.2);
    const sway = clamp(Math.cos(this.way) * 1.35, -1, 1), cx = Math.cos(this.way), cz = Math.sin(this.way), e = this.eye, round = (1 - sway * sway) * (1 - this.tube) * this.wave, back = near + round * Math.max(0, 9.5 - near); // the beach side is the same side whichever way she rides; swinging round takes a longer arm
    e.x = this.at.x - cx * back + cz * out * sway; e.z = this.at.z - cz * back - cx * out * sway;
    // in the tube: off its wall, where the eye is
    let close = 0; if (this.tube > 0.2 && this.title < 0.5 && b.mode === 'ride' && b.r < 9) { sea.at(e.x, b.line, 0, this.o); sea.at(e.x, b.line, this.o.big > 1 ? sea.sOf(WALL, this.o.st, this.o.sh) : WALL, this.o); close = Math.max(0, e.z - this.o.p.z + 1.25) * this.tube; }
    // the wall never stands between the eye and her board, nor does it lie edge on; under the roof there is no room for that
    if (this.wave > 0.3 && this.title < 0.5 && b.mode === 'ride' && b.r < 2) { const open = 1 - smooth(0.05, 0.4, b.cover), far = Math.hypot(e.x - b.p.x, e.z - b.p.z), eyeY = Math.max(e.y, b.p.y - 1.2); let more = 0; for (const t of SIGHT) { const w = this.wallAt(sea, lerp(e.x, b.p.x, t), lerp(eyeY, b.p.y, t)); if (w < Infinity) more = Math.max(more, e.z - (w - lerp(FREE, FREE_UPRIGHT, upright) * far * (1 - t) - b.p.z * t) / (1 - t)); } close = Math.max(close, Math.min(more, STEP_OUT) * open * this.wave); }
    this.off = go(this.off, close, close > this.off ? 9 : 3); e.z -= this.off;
    // never in her face: whoever turns wildly right at the eye goes round it
    { const dx = e.x - b.p.x, dz = e.z - b.p.z, l = Math.hypot(dx, dz), more = CLOSEST - l; if (more > 0) { e.x += (l > 0.05 ? dx / l : -cx) * more; e.z += (l > 0.05 ? dz / l : -cz) * more; } }
    const rise = lerp(0.8, 0.34, this.wave) * (this.at.y - lerp(0, 1.4, this.wave)); this.dipV += (-this.dip * 90 - this.dipV * 14) * dt; this.dip += this.dipV * dt; let y = up + rise * (1 - 0.4 * this.tube) + this.dip;
    // over the water, not in it: also over what will be here in a moment
    const sunk = b.mode === 'under' && b.under < 1.5 ? 1 : 0, need = Math.max(this.water(sea, e.x, e.z), this.water(sea, e.x + b.v.x * 0.3, e.z + b.v.z * 0.3 + CELERITY * 0.3) - 0.2, this.water(sea, e.x + b.v.x * 0.6, e.z + b.v.z * 0.6 + CELERITY * 0.6) - 0.6) + 0.75 - y;
    this.lift = go(this.lift, Math.max(0, need) * (1 - this.under), need > this.lift ? 11 : 1.6); y += this.lift; this.under = go(this.under, sunk, sunk ? 7 : 4); y = lerp(y, Math.min(y, b.p.y - 0.4), this.under); e.y = snap ? y : damp(e.y, y, 10, dt); if (this.under < 0.1) e.y = Math.max(e.y, Math.min(this.water(sea, e.x, e.z) + 0.3, e.y + (snap ? 99 : 14 * dt))); // rather a wet picture for a moment than a leap
    this.yaw = this.way + yaw * RAD * sway; this.pitch = pitch * RAD; this.fov = clamp(fov + (this.calm ? 0 : 2.5 * smooth(10, 16, b.speed) * (1 - this.tube)), 24, 82);
    // whatever happens, she stays in the picture
    const dx = b.p.x - e.x, dy = b.p.y + 0.8 - e.y, dz = b.p.z - e.z, dist = Math.hypot(dx, dz), half = Math.tan((this.fov * RAD) / 2), ax = wrapAngle(Math.atan2(dz, dx) - this.yaw), ay = Math.atan2(dy, dist) - this.pitch, maxX = Math.atan(half * this.aspect * 0.6), maxY = Math.atan(half * 0.62), minY = Math.atan(half * 0.56), /* her board too: the end of it that is nearer to the eye */ end = b.nose.x * dx + b.nose.z * dz > 0 ? -1 : 1, foot = Math.atan2(b.p.y + end * b.nose.y - 0.1 - e.y, Math.max(1, (dx + end * b.nose.x) * Math.cos(this.yaw) + (dz + end * b.nose.z) * Math.sin(this.yaw))) - this.pitch, minFoot = Math.atan(half * 0.95);
    this.fix.x = go(this.fix.x, Math.abs(ax) > maxX ? ax - Math.sign(ax) * maxX : 0, 6); const nod = go(this.fix.y, ay > maxY ? ay - maxY : Math.min(0, ay + minY, foot + minFoot), 9), slow = snap ? 9 : 32 * RAD * dt; this.fix.y += clamp(nod - this.fix.y, -slow, slow); this.yaw += this.fix.x; const quick = (this.calm ? 40 : 90) * RAD * dt; if (!snap) this.yaw = this.seen + clamp(wrapAngle(this.yaw - this.seen), -quick, quick); this.seen = this.yaw; this.pitch = clamp(this.pitch + this.fix.y, -1.2, 1.1);
  }
  /** The water below (x, z); the lip over the eye does not count. */
  /** The falling lip stands between the eye and the beach. */
  private behindLip(sea: Sea, line: number): boolean { const { eye: e, o } = this; sea.atLip(e.x, line, o); const { st } = o; return st.hollow > 0.3 && st.phase > 1.6 && st.phase < 4.6 && st.amp > 0.35 && e.z > o.p.z && o.p.y < e.y + 1.4 && e.z < o.sh.c + 1.5; }
  private water(sea: Sea, x: number, z: number): number { const o = this.o, h = sea.heightAt(x, z, o), st = o.st; if (st.hollow > 0.25 && st.phase > 1.35 && st.phase < 4.75 && st.amp > 0.4 && o.r > (st.phase < 1.5 ? 6 : -1) && z < o.sh.c + 1.5) return o.big > 1.1 ? this.floor(sea, x, z, h) : Math.min(h, 0.4); return h; }
  /** Under a giant's roof: the wall climbs high beside the eye, so the water below is looked up, from the beach side. */
  private floor(sea: Sea, x: number, z: number, roof: number): number { const { o, spare: q } = this, k = o.line; let pz = NaN, py = 0; for (let i = 0; i <= 26; i++) { sea.at(x, k, sea.sOf(-16 + i * 0.7, o.st, o.sh), q); if (q.p.z >= z && !Number.isNaN(pz)) return lerp(py, q.p.y, (z - pz) / (q.p.z - pz || 1)); pz = q.p.z; py = q.p.y; } return Math.min(roof, py); }
  /** Where the face of her wave stands at this height, seen from the beach; Infinity where the wave is lower. */
  private wallAt(sea: Sea, x: number, y: number): number { const { o, spare: q } = this, k = this.line; sea.at(x, k, 0, o); let pz = NaN, py = 0; for (let i = 0; i <= 18; i++) { sea.at(x, k, sea.sOf(-15 + i * 0.9, o.st, o.sh), q); if (q.p.y >= y) return i ? lerp(pz, q.p.z, (y - py) / (q.p.y - py || 1)) : q.p.z; pz = q.p.z; py = q.p.y; } return Infinity; }
  /** The line of swell she is on. */ private line = 0;
  private readonly spare = spot();
  private readonly o = spot();
  /** A point well ahead in the middle of the picture. */
  aim(): Vec3 { const c = Math.cos(this.pitch); return { x: this.eye.x + Math.cos(this.yaw) * c * 10, y: this.eye.y + Math.sin(this.pitch) * 10, z: this.eye.z + Math.sin(this.yaw) * c * 10 }; }
  /** How much of the picture's height a thing 1 m tall takes at this distance. */
  size(m: number, distance: number): number { return clamp01(m / (2 * distance * Math.tan((this.fov * RAD) / 2))); }
}
