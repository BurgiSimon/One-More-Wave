// The eye. It rides along on the beach side of the wave and looks where she is
// going; it never cuts, never tilts, and never loses her. On a wave it follows
// the wave and not her nose, so turns stay calm. Framings: art bible section 2.

import data from '../../data/lens.json' with { type: 'json' };
import { clamp, clamp01, damp, lerp, smooth, TAU, wrapAngle, type Vec3 } from '../core/math.ts';
import type { Board } from '../ride/board.ts';
import { CELERITY, spot, type Sea } from '../sea/sea.ts';
import { Sight } from './sight.ts';

type Shot = readonly [back: number, out: number, up: number, yaw: number, pitch: number, fov: number];
/** Where on the face of the wave the eye looks for the wall, metres behind the crest. */
const WALL = -3.6;
/** The steepest edge of the picture the leash reckons with, radians: past the plumb line there is no upper and lower any more, and the leash ran away. */
const STEEP = 1.35;
/** Metres between the eye and her, at least. */
const CLOSEST = 2;
/** Where on the way from the eye to her the wall is looked at; how far it must stand from that line there, per metre still to go; the furthest step out for it, metres. */
const SIGHT = [0.35, 0.6, 0.8] as const, FREE: number = data.free, FREE_UPRIGHT: number = data.freeUpright, STEP_OUT: number = data.stepOut, /** The same off the wall of the tube. */ TUBE_OUT: number = data.tubeOut;
const S = data as unknown as Record<string, Shot>, RAD = Math.PI / 180, /** Degrees the title's picture turns away from the wave, toward the light. */ TITLE_WAY: number = data.titleWay;
const C = data.course, B = data.box, V = data.view, W = data.wet, Q = data.clear;
export type LensMode = 'play' | 'title' | 'beach';
/** The land as far as the eye cares: its height above the water at rest, far below it on the open sea. */
export type Land = (x: number, z: number) => number;

/** Leaves an angle alone up to `knee` parts of `most`, and lets it come near `most` but never past it. */
const hem = (a: number, most: number, knee: number): number => { const m = Math.abs(a) / most; return m <= knee ? a : Math.sign(a) * most * (knee + (1 - knee) * Math.tanh((m - knee) / (1 - knee))); };

/** Swings `e` round (cx, cy, cz), as far from it as before, until at least `share` of the way there runs along n; `much` of that, 0..1. */
function swing(e: Vec3, cx: number, cy: number, cz: number, nx: number, ny: number, nz: number, share: number, much: number): void {
  const x = e.x - cx, y = e.y - cy, z = e.z - cz, long = Math.hypot(x, y, z), a = x * nx + y * ny + z * nz, want = share * long; if (a >= want) return;
  const tx = x - a * nx, ty = y - a * ny, tz = z - a * nz, k = (Math.sqrt(1 - share * share) * long) / (Math.hypot(tx, ty, tz) || 1); e.x = cx + lerp(x, tx * k + nx * want, much); e.y = cy + lerp(y, ty * k + ny * want, much); e.z = cz + lerp(z, tz * k + nz * want, much);
}

export class Lens {
  readonly eye: Vec3 = { x: 0, y: 3, z: 0 };
  /** Where it looks: angle in the plane (0 = +x, PI/2 = out to sea), height angle, field of view in degrees. */
  yaw = 0; pitch = 0; fov = 40; aspect = 16 / 9;
  mode: LensMode = 'play';
  /** 0..1: the eye is under water. */ under = 0; /** 0..1: a wall of water stands right before the glass and hides her. */ shut = 0;
  /** Comfort "Lens": fewer and slower movements. */ calm = false;
  /** Seconds since the last breaking wave let go. */ private lost = 9; /** Which way it looked in the last picture. */ private readonly sent = { yaw: 0, pitch: 0 };
  private way = 0; private rim = 0; private readonly seen = { x: 0, y: 0 }; private off = 0; private swing = 0; private readonly at: Vec3 = { x: 0, y: 0, z: 0 }; private readonly shot: number[] = [...S.ride!]; private tube = 0; private wave = 0; private wide = 0; /** 0..1: the wave is a giant, the eye stands back. */ private grand = 0; private air = 0; /** 0..1 fast on open water. */ private run = 0; private kick = 0; private title = 0; private fresh = true; private dip = 0; private dipV = 0; private lift = 0; private readonly fix = { x: 0, y: 0 };
  /** Which way along the wave the picture looks: 1 to +x, -1 to -x, 0 on open water; and for how long she has gone the other way. */ private side = 0; private against = 0;
  /** 0..1 how much the wave says where the picture looks, and how far that is from her course: it never leaps from one side to the other. */ private hold = 0; private bend = 0;
  /** Metres she has pulled the eye along when no turn of the picture was quick enough. */ private readonly leash: Vec3 = { x: 0, y: 0, z: 0 }; /** 0..1 how much of its arm the eye has before rock or a wall of white water; how far it has gone round her, radians; metres it would have to rise to look over what stands behind her. */ private arm = 1; private dodge = 0; private wall = 0; private shape = 0; private readonly mix = [0, 0, 0, 0, 0, 0];
  /** The game says where land is; without it there is none. */ land: Land | null = null;
  /** While set, the eye is held exactly here: the beach does that. */ held: { x: number; y: number; z: number; yaw: number; pitch: number; fov: number } | null = null;
  /** Whether the eye is under the water drawn there, which stands `height` high as the board feels it: the drawn one is a net with flat meshes, and a hand's breadth higher here and there. */ below(height: number): boolean { return height + W.over > this.eye.y; }
  /** How much of a new picture comes through `dt` seconds after the last one, 1 all of it. While the eye is under water, as it comes up through the foam, and while it goes through a wall the old one lingers, longer with the calm lens: white water right before the glass would flash. So it does while the beach swings the eye up into the sky and down to the fire, for hut, hill and sand fly past. Asked once a picture. */
  comes(dt: number): number { const q = this.sent, turn = Math.hypot(wrapAngle(this.yaw - q.yaw) * Math.cos(this.pitch), this.pitch - q.pitch) / Math.max(dt, 0.001); q.yaw = this.yaw; q.pitch = this.pitch; if (this.held) return lerp(1, 1 - Math.exp(-dt / W.swept), smooth(W.sweep[0]!, W.sweep[1]!, turn)); const wet = smooth(W.from[0]!, W.from[1]!, Math.max(this.under, this.shut)); return wet > 0 ? lerp(1, 1 - Math.exp(-dt / (this.calm ? W.lingerCalm : W.linger)), wet) : 1; }
  /** Puts it in place at once: at the start, or after a jump. */
  jump(): void { this.fresh = true; }
  /** A hard landing makes it nod. */
  nod(v: number): void { if (!this.calm) this.dipV -= Math.min(2.4, v * 0.22); }

  update(dt: number, b: Board, sea: Sea): void {
    if (this.held) { const h = this.held; this.eye.x = h.x; this.eye.y = h.y; this.eye.z = h.z; this.yaw = h.yaw; this.pitch = h.pitch; this.fov = h.fov; this.under = this.shut = 0; this.fresh = true; return; }
    const snap = this.fresh, /* the picture has another shape: the phone was turned */ turned = this.shape > 0 && Math.abs(this.aspect / this.shape - 1) > V.turned, now = snap || turned; this.fresh = false; this.shape = this.aspect; const go = (from: number, to: number, rate: number): number => (now ? to : damp(from, to, this.calm ? rate * 0.7 : rate, dt));
    const st = b.o.st, onWave = b.mode !== 'under' && st.amp > 0.3 && st.near < 60 && b.r > -22 && b.r < 9 && (b.foam < 0.8 || b.big > 1.6); this.lost = onWave ? 0 : this.lost + dt;
    this.wave = go(this.wave, onWave || (b.mode === 'air' && this.lost < 2) ? 1 : 0, onWave ? 2.2 : 1.1); this.air = go(this.air, b.mode === 'air' && b.airTime > 0.12 ? 1 : 0, 3.2); this.title = go(this.title, this.mode === 'title' ? 1 : 0, 1.5);
    const going = b.mode === 'ride' && b.wants.comfort < 0 && st.hollow > 0.35 && st.near < 7, inside = b.mode === 'ride' && b.sitting < 0.5 && !snap && b.r < 3 && this.behindLip(sea, b.line); this.tube = go(this.tube, b.cover > 0.3 || going || inside ? 1 : 0, going || inside || b.cover > 0.3 ? 2.9 : b.r > 1 || b.mode === 'air' ? 4 : 1.8); // it goes in early, and comes out by the mouth
    // near the curl there is no room behind her: the eye steps out toward the beach
    const room = b.d - 1.5; this.grand = go(this.grand, onWave ? smooth(1.15, 3.4, b.big) : this.grand * 0.98, 1.4); const grand = this.grand; this.wide = go(this.wide, onWave && b.mode === 'ride' && room < 4.2 && b.foam < 0.5 && Math.abs(this.swing) < 0.5 ? smooth(4.2, 2, room) : 0, Math.abs(this.swing) < 0.5 ? 2.4 : 5);
    this.face(dt, b, snap); this.eye.y = this.high;
    // fast on open water: lower, nearer and wider, so that the water runs. A push shoots her ahead of the eye for a moment
    this.run = go(this.run, b.mode === 'ride' || b.mode === 'air' ? smooth(data.runAt[0]!, data.runAt[1]!, b.speed) : 0, data.runIn); this.kick = go(this.kick, this.calm ? 0 : data.kick * b.surge * clamp01(b.won / 2), 5);
    // the framing, as a mix of the ones in the table
    const upright = smooth(1.05, 0.72, this.aspect), named = (i: number): number => (this.aspect < 1 ? lerp(S.uprightTitle![i]!, S.squareTitle![i]!, clamp01((this.aspect - 0.46) / 0.54)) : lerp(S.squareTitle![i]!, S.title![i]!, clamp01((this.aspect - 1) / 0.6))), pick = (land: Shot, tall: Shot, i: number): number => lerp(land[i]!, tall[i]!, upright), { mix } = this;
    for (let i = 0; i < 6; i++) { let v = lerp(lerp(pick(S.glide!, S.uprightGlide!, i), pick(S.run!, S.uprightRun!, i), this.run), pick(S.ride!, S.uprightRide!, i), this.wave); v = lerp(v, S.giant![i]! + (i === 5 ? 4 * upright : 0), grand * this.wave); v = lerp(v, S.wide![i]! + (i === 5 ? 12 * upright : 0), this.wide * (1 - this.tube) * (1 - grand)); v = lerp(v, lerp(pick(S.tube!, S.uprightTube!, i), S.giantTube![i]! + (i === 5 ? 6 * upright : 0), grand), this.tube * this.wave); v = lerp(v, S.air![i]! + (i === 5 ? 14 * upright : 0), this.air * (1 - this.tube) * (1 - 0.8 * grand)); v = lerp(v, named(i), this.title); mix[i] = v; }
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
    // in the tube: off its wall, where the eye is. A wave is thrown along itself as well, on a giant metres far: what stands beside the eye comes from further on. Behind the crest there is no wall beside it
    let close = 0; if (this.tube > 0.2 && this.title < 0.5 && b.mode === 'ride' && b.r < 9) { sea.at(e.x, b.line, 0, this.o); const s = this.o.big > 1 ? sea.sOf(WALL, this.o.st, this.o.sh) : WALL; sea.at(e.x, b.line, s, this.o); sea.at(2 * e.x - this.o.p.x, b.line, s, this.o); close = clamp(e.z - this.o.p.z + 1.25, 0, TUBE_OUT) * this.tube * smooth(6, 2, b.r); }
    // the wall never stands between the eye and her board, nor does it lie edge on; under the roof there is no room for that
    if (this.wave > 0.3 && this.title < 0.5 && b.mode === 'ride' && b.r < 2) { const open = 1 - smooth(0.05, 0.4, b.cover), far = Math.hypot(e.x - b.p.x, e.z - b.p.z), eyeY = Math.max(e.y, b.p.y - 1.2); let more = 0; for (const t of SIGHT) { const w = sea.faceAt(lerp(e.x, b.p.x, t), b.line, lerp(eyeY, b.p.y, t)); if (w < Infinity) more = Math.max(more, e.z - (w - lerp(FREE, FREE_UPRIGHT, upright) * far * (1 - t) - b.p.z * t) / (1 - t)); } close = Math.max(close, Math.min(more, STEP_OUT) * open * this.wave); }
    this.off = go(this.off, close, close > this.off ? 9 : 3); e.z -= this.off;
    // before rock it goes round her to where there is room, and draws its arm in meanwhile; before a wall of white water too high to look over it only comes nearer
    { const { land } = this; let free = this.wall > V.most ? Math.max(0.55, V.most / this.wall) : 1, to = 0; if (land && this.title < 0.5 && (land(e.x, e.z) > -9 || land(b.p.x, b.p.z) > -9)) { let best = this.room(b, 0); const first = this.dodge < 0 ? -1 : 1; for (let k = 2; k < 10 && best < 0.9; k++) { const a = (k >> 1) * (k & 1 ? -first : first) * 0.4, r = this.room(b, a); if (r > best + (k & 1 && Math.abs(this.dodge) > 0.1 ? 0.4 : 0.1) /* rather on than back */) { best = r; to = a; } } free = Math.min(free, Math.max(0.45, this.room(b, this.dodge))); }
      this.dodge = go(this.dodge, to, 2.2); this.arm = go(this.arm, free, free < this.arm ? 10 : 1.2); const a = this.dodge, dx = e.x - b.p.x, dz = e.z - b.p.z; e.x = b.p.x + (dx * Math.cos(a) - dz * Math.sin(a)) * this.arm; e.z = b.p.z + (dx * Math.sin(a) + dz * Math.cos(a)) * this.arm; }
    // never in her face: whoever turns wildly right at the eye goes round it
    { const dx = e.x - b.p.x, dz = e.z - b.p.z, l = Math.hypot(dx, dz), more = CLOSEST - l; if (more > 0) { e.x += (l > 0.05 ? dx / l : -cx) * more; e.z += (l > 0.05 ? dz / l : -cz) * more; } }
    const rise = lerp(0.8, 0.34, this.wave) * (this.at.y - lerp(0, 1.4, this.wave)); this.dipV += (-this.dip * 90 - this.dipV * 14) * dt; this.dip += this.dipV * dt; let y = up + rise * (1 - 0.4 * this.tube) + this.dip;
    // over the water, not in it: also over what will be here in a moment
    const sunk = b.mode === 'under' && b.under < 1.5 ? 1 : 0; const on = 0.3 * (1 - this.tube) /* under the roof that place may lie behind the wall */, dx = b.v.x * on, dz = (b.v.z + CELERITY) * on; let need = Math.max(this.water(sea, e.x, e.z), this.water(sea, e.x + dx, e.z + dz) - 0.2, this.water(sea, e.x + 2 * dx, e.z + 2 * dz) - 0.6) + 0.75 - y;
    // and over whatever water stands between them, never through it: white water, the back of a wave that has passed. Under a roof it looks out by the mouth
    const top = b.r > 1 && e.y > sea.heightAt(e.x, e.z) - 0.2 /* both are up on the crest or behind it: the lip counts */, open = (1 - smooth(0.05, 0.4, b.cover)) * (top ? 1 : (1 - this.tube) * (1 - this.hold)) /* on the face it steps out before the wave instead: higher up is the lip */ * (1 - this.title) * (1 - this.under) * (1 - b.sitting) /* who sits lets the swell pass */; if (open > 0.01 && b.mode !== 'under') { const h = b.p.y + V.chest * (1 - 0.3 * b.low); let over = 0; for (const t of V.look) over = Math.max(over, ((top ? sea.heightAt(lerp(e.x, b.p.x, t), lerp(e.z, b.p.z, t)) : this.water(sea, lerp(e.x, b.p.x, t), lerp(e.z, b.p.z, t))) - h * t) / (1 - t) + V.clear - y); this.wall = go(this.wall, (over * open) / Math.sqrt(b.big) / this.arm, 6); need = Math.max(need, Math.min(over, V.most * Math.sqrt(b.big)) * open); } else this.wall = 0;
    this.lift = go(this.lift, Math.max(0, need) * (1 - this.under), need > this.lift ? 11 : 1.6); y += this.lift; this.under = go(this.under, sunk, sunk ? 7 : 4); if (!sunk && this.under < W.gone) this.under = 0; y = lerp(y, Math.min(y, b.p.y - 0.4), this.under); e.y = now ? y : damp(e.y, y, 10, dt); if (this.under < 0.1) e.y = Math.max(e.y, Math.min(this.water(sea, e.x, e.z) + 0.3, e.y + (now ? 99 : 14 * dt))); // rather a wet picture for a moment than a leap
    this.high = e.y; this.clear(dt, b, sea, now); e.x += this.leash.x; e.y += this.leash.y; e.z += this.leash.z;
    this.fov = clamp(fov + (this.calm ? 0 : 2.5 * smooth(10, 16, b.speed) * (1 - this.tube)), 24, 82); this.keep(dt, b, this.way + this.dodge + yaw * RAD * sway + this.round * (this.calm ? 1 : upright) /* a narrow picture, and the slow one of the calm lens, have no room for that: they turn along */, pitch * RAD, now);
  }
  /** The height of the eye before all that follows. */ private high = 3;
  /** What a breaking wave does to its place. 0..1 how much it keeps to the side her hat is on, and which side that is; 0..1 the wave stands between her and the place the eye would have without all this; 0..1 how far the curl has left her behind in the tube; 0..1 she is hidden there from behind too; how much of its arm it has. */ private aside = 0; private readonly up: Vec3 = { x: 0, y: 1, z: 0 }; private cut = 0; private deep = 0; private twice = 0; private free = 1;
  /** Metres all this has moved it, and radians round her. */ private readonly mend: Vec3 = { x: 0, y: 0, z: 0 }; private round = 0; private readonly sight = new Sight();
  /** The last word on a breaking wave: whatever the wall does under her board, the eye is on the side her hat is on; and where wall, lip or white water cut her off it comes nearer on the straight way to her. */
  private clear(dt: number, b: Board, sea: Sea, now: boolean): void {
    const { eye: e, mend: m, sight, up: n } = this, { x: x0, y: y0, z: z0 } = e, st = b.o.st, on = b.mode !== 'under' && this.title < 0.5 && st.amp > 0.3 && st.phase > 0.8 && b.r > -20 && b.r < 14, own = on && b.mode === 'ride', go = (from: number, to: number, rate: number): number => (now ? to : damp(from, to, rate, dt));
    const h = 1.5 - 0.5 * b.low, l = Math.hypot(b.up.x, b.up.y + 1, b.up.z) || 1, ux = (b.up.x / l) * h, uy = ((b.up.y + 1) / l) * h, uz = (b.up.z / l) * h /* from her soles to her hat */, cx = b.p.x + ux * 0.8, cy = b.p.y + uy * 0.8, cz = b.p.z + uz * 0.8;
    const seen = (): number => { let free = 2; sight.look(sea, b.line, b.p.x, e.x); for (let at = 0.7 /* chest */; at < 1.1; at += 0.3 /* hat */) { const f = sight.free(b.p.x + ux * at, b.p.y + uy * at, b.p.z + uz * at, e.x, e.y, e.z, Q.skip); if (f >= 0) free = Math.min(free, f); } return free; };
    n.x = go(n.x, own ? b.up.x : 0, 8); n.y = go(n.y, own ? b.up.y : 1, 8); n.z = go(n.z, own ? b.up.z : 0, 8); this.aside = go(this.aside, own ? smooth(0.9, 0.6, n.y) : 0, own ? 5 : 2.5); this.deep = go(this.deep, own ? smooth(Q.deep[0]!, Q.deep[1]!, st.near) * smooth(0.05, 0.4, b.cover) : 0, 6);
    let free = on ? seen() : 1; this.cut = go(this.cut, free < 1 ? 1 : 0, free < 1 ? 14 : 2.5); const inside = this.deep * this.cut, much = this.aside * this.cut * (1 - inside), a = Math.hypot(n.x, n.y, n.z);
    if (much > 0.01 && a > 0.05) { swing(e, cx, cy, cz, n.x / a, n.y / a, n.z / a, Q.aside, much); if (on) free = seen(); }
    // where the tube closes behind her: right behind her, a little above and toward the beach, so that the light in its mouth stays in the picture. Beside her only where she is hidden from there as well
    if (inside > 0.01) { const { over, beside } = Q, wx = Math.cos(this.way), wz = Math.sin(this.way), s = beside * Math.sign(wx), q = Math.hypot(e.x - cx, e.y - cy, e.z - cz) / Math.hypot(1, over, beside); e.x = lerp(e.x, cx + (wz * s - wx) * q, inside); e.y = lerp(e.y, cy + over * q, inside); e.z = lerp(e.z, cz - (wx * s + wz) * q, inside); if (on) free = seen(); }
    this.twice = go(this.twice, inside > 0.5 && free < 1 ? 1 : 0, free < 1 ? 14 : 2.5); if (this.twice * this.aside > 0.01 && a > 0.05) { swing(e, cx, cy, cz, n.x / a, n.y / a, n.z / a, Q.aside, this.twice * this.aside); if (on) free = seen(); }
    const long = Math.hypot(e.x - cx, e.y - cy, e.z - cz) || 1; if (free > 1) free = this.free; /* the water has closed over her: nothing to be gained */ else if (free < 1) free -= Q.short / long;
    this.free = go(this.free, Math.max(free, Math.min(1, Q.least / long)), free < this.free ? Q.in : Q.out);
    // it goes there quickly, but never leaps
    const dx = lerp(cx, e.x, this.free) - x0 - m.x, dy = lerp(cy, e.y, this.free) - y0 - m.y, dz = lerp(cz, e.z, this.free) - z0 - m.z, k = now ? 1 : Math.min(1 - Math.exp(-Q.in * dt), ((this.calm ? Q.fastCalm : Q.fast) * dt) / (Math.hypot(dx, dy, dz) || 1)); m.x += dx * k; m.y += dy * k; m.z += dz * k; e.x = x0 + m.x; e.y = y0 + m.y; e.z = z0 + m.z;
    // and where it still has to go through the water: how near that is
    { const open = on && this.cut > 0.05 && this.under < 0.1 ? seen() : 2, off = open < 1 ? (1 - open) * Math.hypot(e.x - cx, e.y - cy, e.z - cz) : Infinity, to = smooth(W.glass[0]!, W.glass[1]!, off); this.shut = now ? 0 : damp(this.shut, to, to > this.shut ? W.shuts : W.clears, dt); if (this.shut < W.gone) this.shut = 0; }
    this.round = Math.hypot(m.x, m.z) > 0.01 ? clamp(wrapAngle(Math.atan2(e.z - cz, e.x - cx) - Math.atan2(z0 - cz, x0 - cx)), -1.2, 1.2) : 0;
  }
  /** How much of the way from her to the eye is free of land when the eye goes `a` radians round her, 0..1: here, and where she will be in a moment. */
  private room(b: Board, a: number): number { const { eye: e, land } = this, dx = e.x - b.p.x, dz = e.z - b.p.z, c = Math.cos(a), s = Math.sin(a), h = b.p.y + V.chest; let free = 1; for (const soon of V.soon) for (let i = 1; i <= 6; i++) { const t = i / 6; if (land!(b.p.x + b.v.x * soon + (dx * c - dz * s) * t, b.p.z + b.v.z * soon + (dx * s + dz * c) * t) > lerp(h, Math.max(e.y, b.p.y + 2), t) - V.rock) { free = Math.min(free, (i - 1) / 6); break; } } return free; }
  /** Whatever happens, she stays in the picture: it turns to her, and where no turn is quick enough she pulls the eye along. */
  private keep(dt: number, b: Board, yaw: number, pitch: number, now: boolean): void {
    const e = this.eye, { nose } = b, half = Math.tan((this.fov * RAD) / 2), wide = half * this.aspect, dx = b.p.x - e.x, dz = b.p.z - e.z, dist = Math.max(0.5, Math.hypot(dx, dz)), calm = this.calm, quick = (calm ? B.panCalm : B.pan) * RAD * dt, slow = (calm ? B.nodCalm : B.nod) * RAD * dt, soon = b.v.y * B.ahead, follow = (from: number, to: number, rate: number): number => (now ? to : damp(from, to, rate, dt));
    // across: her body well inside, and both ends of her board
    // reckoned from its own place: on the leash she is always near the middle, no turn would be asked for, and the leash would hold itself
    const fx = dx + this.leash.x, fz = dz + this.leash.z, ax = wrapAngle(Math.atan2(fz, fx) - yaw), put = ax - hem(ax, Math.atan(wide * lerp(B.side, B.sideAir, this.air * smooth(1.05, 0.72, this.aspect))), 0.9), end = (k: number): number => wrapAngle(Math.atan2(fz + k * nose.z, fx + k * nose.x) - yaw) - put, a = end(B.board), c = end(-B.board), rim = Math.atan(wide * B.rim), right = Math.max(0, Math.max(a, c) - rim), left = Math.min(0, Math.min(a, c) + rim);
    this.rim = follow(this.rim, right && left ? (Math.max(a, c) + Math.min(a, c)) / 2 : right + left, 5); this.fix.x = follow(this.fix.x, put, B.follow); const wantX = yaw + this.fix.x + this.rim; this.yaw = now ? wantX : this.seen.x + clamp(wrapAngle(wantX - this.seen.x), -quick, quick); this.seen.x = this.yaw;
    // up and down: her chest between two lines, her hat under the upper edge, the nearer end of her board over the lower one; also where she will be in a moment
    const near = nose.x * dx + nose.z * dz > 0 ? -1 : 1, deep = Math.max(1, (dx + near * nose.x) * Math.cos(this.yaw) + (dz + near * nose.z) * Math.sin(this.yaw)), chest = Math.atan2(b.p.y + 0.8 + Math.max(0, soon) - e.y, dist) - pitch, low = Math.atan2(b.p.y + 0.8 + Math.min(0, soon) - e.y, dist) - pitch, foot = Math.atan2(b.p.y + near * nose.y - 0.1 + Math.min(0, soon) - e.y, deep) - pitch;
    const up = Math.max(0, chest - Math.atan(half * B.high)), down = Math.min(0, low + Math.atan(half * B.low), foot + Math.atan(half * B.foot)); this.fix.y = follow(this.fix.y, up && down ? (up + down) / 2 : up + down, B.follow); const wantY = clamp(pitch + this.fix.y, -1.2, 1.1); this.pitch = now ? wantY : this.seen.y + clamp(wantY - this.seen.y, -slow, slow); this.seen.y = this.pitch;
    // the rest is the leash
    const L = this.leash, loose = Math.exp(-B.loose * dt); L.x *= loose; L.y *= loose; L.z *= loose; if (now) { L.x = L.y = L.z = 0; return; } if (this.title > 0.5 || this.under > 0.1) return;
    const cx = Math.cos(this.yaw), cz = Math.sin(this.yaw), straight = dx * cx + dz * cz, back = Math.max(0, B.near - straight) /* never over her head */, ahead = straight + back, beside = dz * cx - dx * cz, edge = Math.max(0.2, ahead * wide * B.hard - B.wide), pull = beside - clamp(beside, -edge, edge); const mx = -cz * pull - cx * back, mz = cx * pull - cz * back; L.x += mx; L.z += mz; e.x += mx; e.z += mz;
    const top = b.p.y + 1.75 /* the top of her hat */ - e.y - ahead * Math.tan(Math.min(STEEP, this.pitch + Math.atan(half * B.hard))), bottom = b.p.y + Math.min(-0.1, 1.6 * b.up.y) /* head down under the roof */ - e.y - ahead * Math.tan(Math.max(-STEEP, this.pitch - Math.atan(half * B.hard))), lift = top > 0 ? top : Math.min(0, bottom); L.y += lift; e.y += lift;
  }
  /** Turns the picture. On a wave it looks along the wave, the way she runs on it; as the wave lets go it comes round to where her nose points, the short way. */
  private face(dt: number, b: Board, snap: boolean): void {
    const { st, sh } = b.o, title = this.mode === 'title', way = b.mode === 'air' ? b.v : b.nose /* a turn in the air is hers alone */, heading = Math.atan2(way.z, way.x), line = title ? 0 : Math.atan2(-sh.sx, sh.sz), H = C.hold;
    if (title) this.hold = this.wave > 0.5 ? 1 : 0; else if (b.mode === 'ride') this.hold = smooth(H.amp[0]!, H.amp[1]!, st.amp) * smooth(H.near[0]!, H.near[1]!, st.near) * smooth(H.over[0]!, H.over[1]!, b.r) * smooth(H.foot[0]!, H.foot[1]!, b.r) * Math.max(smooth(H.foam[0]!, H.foam[1]!, b.foam), smooth(1.4, 2, b.big)); else if (b.mode === 'under' || this.lost > 2) this.hold = 0; // a leap off the lip comes back to the wave
    // the wave may turn to its other end, and she may turn back for a moment: the picture changes sides only when she really goes there
    const goes = Math.cos(heading - line), to = Math.abs(goes) > 0.25 ? Math.sign(goes) : 0; if (title) this.side = b.side; else if (this.hold < 0.02 && b.mode === 'ride') { this.side = 0; this.against = 0; } else if (!this.side) this.side = to || b.side; else { this.against = to && to !== this.side ? this.against + dt : 0; if (this.against > (to === b.side ? C.after : C.wrong)) { this.side = to; this.against = 0; } }
    const along = line + (this.side >= 0 ? 0 : Math.PI) + (title ? TITLE_WAY * RAD * (this.side >= 0 ? 1 : -1) : 0); /* on the title the picture stands still, so that the sun stays in its letter */ let e = this.bend + wrapAngle(along - heading - this.bend); if (Math.abs(e) > 3.9) e -= Math.sign(e) * TAU; this.bend = e; const want = heading + e * this.hold;
    if (snap) { this.way = want; this.swing = 0; return; }
    let turn = wrapAngle(want - this.way); if (this.hold > 0.5 && Math.abs(turn) > 2) turn = Math.abs(turn) * (Math.cos(this.way) > 0 === title ? -C.swings : C.swings); else if (Math.abs(turn) > 2.6 && turn * this.swing < 0) turn -= Math.sign(turn) * TAU; // never to and fro
    const top = (this.calm ? C.calm : C.quick) * RAD, most = this.calm ? top : lerp(C.soft, C.quick, smooth(C.far[0]!, C.far[1]!, Math.abs(turn) / RAD)) * RAD; /* it comes round softly, but it goes along with a turn of hers */ this.swing = damp(this.swing, clamp(clamp(turn * C.pull, -most, most) + (b.mode === 'ride' ? b.turn * C.along * (1 - this.hold) : 0), -top, top), 4.5, dt);
    // where the picture has fallen behind, the place of the eye waits for it: the leash would pull it round her
    const late = wrapAngle(this.way - this.yaw); this.way = wrapAngle(this.way + this.swing * (late * this.swing > 0 ? smooth(C.wait[1]!, C.wait[0]!, Math.abs(late) / RAD) : 1) * dt);
  }
  /** The falling lip stands between the eye and the beach. */
  private behindLip(sea: Sea, line: number): boolean { const { eye: e, o } = this; sea.atLip(e.x, line, o); const { st } = o; return st.hollow > 0.3 && st.phase > 1.6 && st.phase < 4.6 && st.amp > 0.35 && e.z > o.p.z && o.p.y < e.y + 1.4 && e.z < o.sh.c + 1.5; }
  /** The water below (x, z); the lip over the eye does not count. */
  private water(sea: Sea, x: number, z: number): number { const o = this.o, h = sea.heightAt(x, z, o), st = o.st; if (st.hollow > 0.25 && st.phase > 1.35 && st.phase < 4.75 && st.amp > 0.4 && o.r > (st.phase < 1.5 ? 6 : -1) && z < o.sh.c + 1.5) return o.big > 1.1 ? this.floor(sea, x, z, h) : Math.min(h, 0.4); return h; }
  /** Under a giant's roof: the wall climbs high beside the eye, so the water below is looked up, from the beach side. */
  private floor(sea: Sea, x: number, z: number, roof: number): number { const { o, spare: q } = this, k = o.line; let pz = NaN, py = 0; for (let i = 0; i <= 26; i++) { sea.at(x, k, sea.sOf(-16 + i * 0.7, o.st, o.sh), q); if (q.p.z >= z && !Number.isNaN(pz)) return lerp(py, q.p.y, clamp01((z - pz) / (q.p.z - pz || 1))); if (q.p.y - py > 1.2 * (q.p.z - pz)) return py; pz = q.p.z; py = q.p.y; } return Math.min(roof, py); }
  private readonly spare = spot();
  private readonly o = spot();
  /** 0..1: how much the eye looks as in a tube; never on the title. */
  get inTube(): number { return this.tube * (1 - this.title); }
  /** A point well ahead in the middle of the picture. */
  aim(): Vec3 { const c = Math.cos(this.pitch); return { x: this.eye.x + Math.cos(this.yaw) * c * 10, y: this.eye.y + Math.sin(this.pitch) * 10, z: this.eye.z + Math.sin(this.yaw) * c * 10 }; }
  /** Can anything within `r` metres of (x, y, z) be in the picture? What cannot need not be drawn. */
  shows(x: number, y: number, z: number, r: number): boolean {
    const { eye: e } = this, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), dx = x - e.x, dy = y - e.y, dz = z - e.z, flat = dx * cy + dz * sy, deep = flat * cp + dy * sp, high = Math.tan((this.fov * RAD) / 2), wide = high * this.aspect;
    return deep > -r && Math.abs(dz * cy - dx * sy) < deep * wide + r * Math.sqrt(1 + wide * wide) && Math.abs(dy * cp - flat * sp) < deep * high + r * Math.sqrt(1 + high * high);
  }
  /** The same for a thing at (x, y, z) that fills some boxes along the axes of the world: each its middle and half its sides, one after the other. Closer than one ball where a thing is long and flat. */
  showsAny(x: number, y: number, z: number, boxes: Float64Array): boolean {
    const { eye: e } = this, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), high = Math.tan((this.fov * RAD) / 2), wide = high * this.aspect, fx = cy * cp, fz = sy * cp;
    for (let k = 0; k < boxes.length; k += 6) {
      const dx = x + boxes[k]! - e.x, dy = y + boxes[k + 1]! - e.y, dz = z + boxes[k + 2]! - e.z, hx = boxes[k + 3]!, hy = boxes[k + 4]!, hz = boxes[k + 5]!; let inside = fx * dx + sp * dy + fz * dz > -(Math.abs(fx) * hx + Math.abs(sp) * hy + Math.abs(fz) * hz);
      for (let s = -1; s <= 1 && inside; s += 2) { // not past the left or the right edge of the picture, nor below or above it
        const ax = s * sy + wide * fx, ay = wide * sp, az = wide * fz - s * cy, bx = s * cy * sp + high * fx, by = high * sp - s * cp, bz = s * sy * sp + high * fz; inside = ax * dx + ay * dy + az * dz > -(Math.abs(ax) * hx + Math.abs(ay) * hy + Math.abs(az) * hz) && bx * dx + by * dy + bz * dz > -(Math.abs(bx) * hx + Math.abs(by) * hy + Math.abs(bz) * hz);
      } if (inside) return true;
    } return false;
  }
  /** How much of the picture's height a thing 1 m tall takes at this distance. */
  size(m: number, distance: number): number { return clamp01(m / (2 * distance * Math.tan((this.fov * RAD) / 2))); }
}
