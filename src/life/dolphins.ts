// Dolphins. When she goes well for a while, two to five of them come up from
// behind and keep her company: on a wave they hang in its face ahead of her, just
// under the skin of the water; in the open they swim at her sides, come up to
// breathe, and leap. When she leaps, they leap. Then they have somewhere to go.
// A dolphin owns a resting place on the water like the board, so waves carry it.

import { approach, clamp, clamp01, damp, lerp, smooth, wrapAngle, type Vec3 } from '../core/math.ts';
import { between, type Rng } from '../core/rng.ts';
import type { Moment } from '../game/moment.ts';
import { spot } from '../sea/sea.ts';
import { pose, type Pose } from './pose.ts';
import { G, LIFE, range, type Kind, type Senses } from './senses.ts';

const N = LIFE.dolphins, MOST = N.pod[1]!;
/** Where each one likes to be. In the open: metres ahead of her and to her right. On a wave: metres ahead of her along it, metres behind the crest. */
const OPEN = [[7.5, -5.6], [5, 5.8], [12, 6.6], [13.5, -6.4], [17, 3.6]] as const, WALL = [[8.5, -1.6], [12.5, -3.2], [15.5, -1.2], [19.5, -2.8], [23.5, -1.6]] as const;
type Doing = 'off' | 'swim' | 'rise' | 'air';
interface Swimmer {
  readonly pose: Pose; doing: Doing;
  /** Resting place on the water, and pace over it. */ x: number; z: number; vx: number; vz: number;
  /** Metres under the surface, and how fast that grows. */ deep: number; sink: number;
  /** World place and velocity while in the air; how far a leap has carried it from its water. */ readonly p: Vec3; readonly v: Vec3; ax: number; az: number;
  /** Seconds into a breath, until the next one, until the leap it was called to. */ breath: number; rest: number; cue: number; track: number; /** Room is given downward (-1) in the water, upward (1) in the air; it glides from one to the other. */ give: number; up: number; wasX: number; wasY: number; wasZ: number; readonly own: number; /** It has a place in the picture already. */ shown: boolean;
  /** Which way is out of the water where it swims: softened, and straight up when it is deep. */ readonly n: Vec3;
}

/** Moves p to (x, y, z), but no further than `most` metres at once. */
function reach(p: Vec3, x: number, y: number, z: number, most: number): void { const dx = x - p.x, dy = y - p.y, dz = z - p.z, l = Math.hypot(dx, dy, dz), k = l > most ? most / l : 1; p.x += dx * k; p.y += dy * k; p.z += dz * k; }

export class Dolphins implements Kind {
  readonly pod: Swimmer[]; mode: 'off' | 'along' | 'away' = 'off'; count = 0;
  private wait = N.first; private time = 0; private stay = 0; private slow = 0; private leap = 0; /** 0 in the open, 1 on a wave. */ private wall = 0; private readonly rng: Rng; private readonly o = spot(); private readonly at: Vec3 = { x: 0, y: 0, z: 0 };
  constructor(rng: Rng) { this.rng = rng; this.pod = Array.from({ length: MOST }, () => ({ pose: pose(), doing: 'off' as Doing, x: 0, z: 0, vx: 0, vz: 0, deep: 4, sink: 0, p: { x: 0, y: 0, z: 0 }, v: { x: 0, y: 0, z: 0 }, ax: 0, az: 0, shown: false, breath: -1, rest: 0, cue: 99, track: 0, give: -1, up: 0, wasX: 0, wasY: 0, wasZ: 0, own: rng(), n: { x: 0, y: 1, z: 0 } })); }
  call(): void { this.wait = 0; }
  forget(): void { this.wait = this.mode === 'off' ? Math.min(this.wait, N.first) : N.first; this.mode = 'off'; for (const d of this.pod) { d.doing = 'off'; d.pose.size = 0; } }

  update(m: Moment, s: Senses): void {
    const { dt } = m; if (this.mode === 'off') { if (s.riding > N.after || s.gliding > N.after) this.wait -= dt; if (this.wait <= 0 && !this.come(m, s)) this.wait = 2; return; }
    if (dt <= 0) return; this.time += dt; this.wall = damp(this.wall, s.riding > 0.4 ? 1 : 0, 1.4, dt); this.slow = s.speed < 4.5 || m.board.mode === 'under' || m.seat ? this.slow + dt : 0;
    if (this.mode === 'along') {
      this.leap -= dt; let call = 0; if (this.leap <= 0) { this.leap = range(this.rng, N.leap) * (m.settings.now.lens === 'calm' ? 1.8 : 1); call = 1 + Math.floor(this.rng() * 2.4); }
      for (const { e } of m.events) if (e === 'launch' || e === 'pop') call = this.count; // she flies: so do they
      if (call) { const first = Math.floor(this.rng() * this.count); for (let i = 0; i < call; i++) { const d = this.pod[(first + i) % this.count]!; if (d.doing === 'swim' && d.cue > 50) d.cue = 0.05 + i * between(this.rng, 0.14, 0.34); } }
      if (this.time > this.stay || this.slow > 2.5 || m.world.land(s.x + Math.cos(s.way) * 60, s.z + Math.sin(s.way) * 60) > -3) this.mode = 'away';
    }
    let left = 0; for (let i = 0; i < this.count; i++) { const d = this.pod[i]!; if (d.doing !== 'off') { left++; this.swim(m, s, d, i); } } if (!left) { this.mode = 'off'; this.wait = range(this.rng, N.gap); }
  }

  /** They come up from the deep behind her. */
  private come(m: Moment, s: Senses): boolean {
    const { rng } = this, c = Math.cos(s.way), n = Math.sin(s.way), wave = s.riding > 0, side = wave ? s.side : 1; this.count = Math.round(range(rng, N.pod)); if (m.world.land(s.x + c * 90, s.z + n * 90) > -4) return false;
    for (let i = 0; i < this.count; i++) { const d = this.pod[i]!, back = between(rng, 26, 38), out = wave ? side * between(rng, 9, 16) : (OPEN[i]![1] > 0 ? 1 : -1) * between(rng, 10, 18); // on a wave: from the back of it
      d.x = s.x - c * back - n * out; d.z = s.z - n * back + c * out; d.vx = s.vx * 1.3; d.vz = s.vz * 1.3; d.deep = 4.2 + i * 0.3; d.sink = 0; d.doing = 'swim'; d.breath = -1; d.rest = between(rng, 1.5, 4); d.cue = 99; d.give = -1; d.ax = d.az = 0; d.pose.size = 1; d.pose.yaw = s.way; d.pose.pitch = d.pose.roll = d.pose.fold = d.pose.lift = 0; d.wasX = NaN; d.shown = false; d.n.x = d.n.z = 0; d.n.y = 1; }
    this.mode = 'along'; this.time = this.slow = 0; this.wall = wave ? 1 : 0; this.stay = range(rng, N.stay); this.leap = between(rng, 5, 8); return true;
  }

  private swim(m: Moment, s: Senses, d: Swimmer, i: number): void {
    const { dt, sea } = m, { rng, o } = this, g = d.pose, going = this.mode === 'away', wall = this.wall > 0.5 && !going, c = Math.cos(s.way), n = Math.sin(s.way);
    // where it wants to be, and how that place moves
    if (d.doing !== 'air') {
      let tx: number, tz: number, wx = s.vx, wz = s.vz; const sway = Math.sin(m.t * (0.4 + 0.25 * d.own) + d.own * 9);
      if (wall) { const [ahead, up] = WALL[i]!, x = s.x + s.side * (ahead + 1.6 * sway), k = s.line, sh = sea.shape(x, k, s.shape), at = up + 0.7 * Math.sin(m.t * 0.7 + d.own * 20); tx = x; tz = sh.c + at * (sh.b + sh.a * at); wz = -7 - ((sh.sx / sh.sz) || 0) * s.vx; }
      else { const [ahead, aside] = OPEN[i]!, a = ahead + 1.8 * sway, b = aside + Math.sin(m.t * 0.5 + d.own * 17); tx = s.x + c * a - n * b; tz = s.z + n * a + c * b; }
      if (going) { const out = OPEN[i]![1] > 0 ? 1 : -1, a = s.way + (s.riding > 0 ? s.side : out) * clamp((this.time - this.stay) * 0.35, 0, 1.2) ; wx = Math.cos(a) * 11; wz = Math.sin(a) * 11; tx = d.x; tz = d.z; }
      wx += clamp((tx - d.x) * 0.55, -6, 6); wz += clamp((tz - d.z) * (wall ? 1.1 : 0.55), -7, 7); const soon = N.foresee, hx = d.x - s.x + (d.vx - s.vx) * soon, hz = d.z - s.z + (d.vz - s.vz) * soon, her = Math.hypot(hx, hz); if (her < 6) { const k = (6 - her) * N.shy / (her || 1); wx += hx * k; wz += hz * k; } // never through her
      const v = Math.hypot(wx, wz), k = v > N.fastest ? N.fastest / v : 1, ease = 1 - Math.exp(-(wall ? 3.2 : 1.8) * dt); d.vx += (wx * k - d.vx) * ease; d.vz += (wz * k - d.vz) * ease;
    }
    d.x += d.vx * dt; d.z += d.vz * dt; const line = sea.lineOf(d.x, d.z), at = sea.behind(d.z, sea.shape(d.x, line, s.shape)); sea.at(d.x, line, at, o); const fast = Math.hypot(d.vx, d.vz), whole = Math.max(4, fast);
    if (d.doing === 'air') this.fly(s, d, dt);
    else {
      d.cue -= dt; d.rest -= dt; const placed = Math.hypot(d.x - s.x, d.z - s.z) > N.fromHer * 1.6 && s.far(o.p.x, o.p.y, o.p.z) > 7, foam = Math.max(s.foam(d.x, d.z), o.white), free = placed && foam < 0.1; // leaps only where there is room for one
      if (d.cue <= 0 && d.doing === 'swim') { d.cue = 99; if (free && !going) { d.doing = 'rise'; d.breath = -1; d.up = range(rng, N.up); } }
      let goal = going ? 5 : wall ? N.wall + 0.25 * Math.sin(m.t * 0.9 + d.own * 12) : N.deep + 0.3 * Math.sin(m.t * 0.6 + d.own * 12);
      goal = lerp(goal, 3.9, foam); // under broken water they go deep
      if (d.doing === 'rise') d.sink = approach(d.sink, -d.up, 17 * dt);
      else { // up for a breath: back and fin come out, then down again
        if (d.breath < 0 && d.rest <= 0 && !going && !wall && free) d.breath = 0; if (d.breath >= 0) { const was = d.breath; d.breath += dt; goal = lerp(goal, -0.17, smooth(0, 0.35, d.breath) * smooth(1.25, 0.8, d.breath)); if (was < 0.55 && d.breath >= 0.55) { s.say('dolphin', o.p.x, o.p.y, o.p.z, 0.7 + 0.3 * d.own, i % 3); m.splashes.push({ x: o.p.x + (d.vx / whole) * 0.8, y: o.p.y + 0.3, z: o.p.z + (d.vz / whole) * 0.8, size: 0.4, up: 1.6, vx: d.vx * 0.5, vz: d.vz * 0.5, mist: 1 }); } if (d.breath > 1.5) { d.breath = -1; d.rest = range(rng, N.breath); } }
        d.sink = damp(d.sink, clamp((goal - d.deep) * 3.4, -2.6, going ? 1.3 : 1.8), 7, dt);
      }
      d.deep += d.sink * dt; const e = Math.exp(-3 * dt); d.ax *= e; d.az *= e;
      const p = d.p, fresh = Number.isNaN(d.wasX), vx = dt > 0 && !Number.isNaN(d.wasX) ? (o.p.x - d.wasX) / dt : d.vx, vy = dt > 0 && !Number.isNaN(d.wasX) ? (o.p.y - d.wasY) / dt : 0, vz = dt > 0 && !Number.isNaN(d.wasX) ? (o.p.z - d.wasZ) / dt : d.vz; d.wasX = o.p.x; d.wasY = o.p.y; d.wasZ = o.p.z;
      const u = d.n, flat = smooth(1.2, 3, d.deep), ny = Math.max(0.2, o.n.y); u.x = damp(u.x, o.n.x * (1 - flat), 9, dt); u.y = damp(u.y, lerp(ny, 1, flat), 9, dt); u.z = damp(u.z, o.n.z * (1 - flat), 9, dt); const ul = Math.hypot(u.x, u.y, u.z) || 1;
      // where the water folds over, it takes the longer way
      reach(p, o.p.x - (u.x / ul) * d.deep + d.ax, o.p.y - (u.y / ul) * d.deep, o.p.z - (u.z / ul) * d.deep + d.az, fresh ? Infinity : N.jolt * dt); d.v.x = damp(d.v.x, vx, 12, dt); d.v.y = damp(d.v.y, vy, 12, dt); d.v.z = damp(d.v.z, vz, 12, dt);
      if (d.doing === 'rise' && d.deep < -0.05) { d.doing = 'air'; d.v.x += o.n.x * d.up * 0.5; d.v.y = Math.max(0, d.v.y * 0.6) + d.up; d.v.z += o.n.z * d.up * 0.25; s.splash(o.p.x, o.p.y, o.p.z, d.x, d.z, 0.55, 2, d.vx * 0.3, d.vz * 0.3); }
      // which way it points: along its way over the bent water, nose toward where depth changes
      const { ex, es } = o, dx = ex.x * d.vx + es.x * d.vz * 0.75, dy = ex.y * d.vx + es.y * d.vz * 0.75, dz = ex.z * d.vx + es.z * d.vz * 0.75, l = Math.hypot(dx, dy, dz) || 1, yaw = Math.atan2(dz, dx), pitch = Math.asin(clamp(dy / l, -0.95, 0.95)) - Math.atan2(d.sink, whole) * 0.9, turn = wrapAngle(yaw - g.yaw);
      g.yaw = wrapAngle(g.yaw + turn * (1 - Math.exp(-5 * dt))); g.pitch = damp(g.pitch, pitch, d.doing === 'rise' ? 14 : 7, dt); g.roll = damp(g.roll, clamp(Math.asin(clamp(-Math.sin(g.yaw) * o.n.x + Math.cos(g.yaw) * o.n.z, -1, 1)) * 0.7 + clamp(turn * 2.2, -0.5, 0.5), -1.1, 1.1), 5, dt);
      const push = clamp01(0.35 + (fast - 6) / 14 + (d.doing === 'rise' ? 0.6 : 0)) * (wall ? 0.45 : 1); g.stroke = damp(g.stroke, push * 0.42, 5, dt); g.beat += dt * Math.PI * 2 * lerp(1.1, 2.4, push); g.fold = damp(g.fold, d.breath > 0.2 && d.breath < 1.2 ? 0.5 : 0.08, 5, dt); g.lift = damp(g.lift, 0, 5, dt); this.trail(m, d, whole);
      if (going && (d.deep > 4 || (this.time - this.stay > 6 && !s.seen(p.x, p.y, p.z, 2)))) { d.doing = 'off'; g.size = 0; return; }
    }
    // the water beside it, so the picture knows what is under and what is over
    const a = this.at; a.x = d.p.x; a.y = d.p.y; a.z = d.p.z; d.give = approach(d.give, d.doing === 'air' || a.y > m.board.p.y + 1.6 ? 1 : -1, 4 * dt); /* in a lip over her head it gives way upward */ s.apart(a, N.fromHer, N.fromLens, d.give); reach(g, a.x, a.y, a.z, d.shown ? N.jolt * dt : Infinity); d.shown = true; const ny = Math.max(0.25, o.n.y); g.nx = o.n.x; g.nz = o.n.z; g.over = o.p.y - a.y - ((a.x - o.p.x) * o.n.x + (a.z - o.p.z) * o.n.z) / ny; g.through = d.doing === 'air' ? 0.35 : clamp(d.deep * 5 + 1.2, 0.35, 9);
  }

  /** Free flight, back arched, and in again nose first. */
  private fly(s: Senses, d: Swimmer, dt: number): void {
    const { p, v, pose: g } = d, o = this.o; v.y -= G * dt; p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt; const h = Math.hypot(v.x, v.z);
    g.yaw = wrapAngle(g.yaw + wrapAngle(Math.atan2(v.z, v.x) - g.yaw) * (1 - Math.exp(-2.5 * dt))); g.pitch = damp(g.pitch, Math.atan2(v.y, h) * 1.15, 9, dt); g.roll = damp(g.roll, 0.35 * (d.own - 0.5), 3, dt); g.fold = damp(g.fold, 0.85, 6, dt); g.stroke = damp(g.stroke, 0.12, 6, dt); g.beat += dt * 7;
    if (v.y < 0 && p.y < o.p.y + 0.05) { d.doing = 'swim'; d.deep = 0.05; d.sink = Math.min(4, -v.y * 0.75); d.ax = clamp(p.x - o.p.x, -3, 3); d.az = clamp(p.z - o.p.z, -3, 3); d.wasX = NaN; d.rest = Math.max(d.rest, 1.8); s.splash(p.x, o.p.y, p.z, d.x, d.z, 1.15, 3.1, v.x * 0.25, v.z * 0.25); s.say('splash', p.x, p.y, p.z, 0.8); }
  }

  /** What it leaves on the water: a little foam where the fin cuts, and at night the glow of its whole way. */
  private trail(m: Moment, d: Swimmer, whole: number): void {
    d.track += whole * m.dt; if (d.track < 0.75) return; d.track = 0; const a = Math.atan2(d.vz, d.vx), cut = smooth(0.45, 0, d.deep), glow = m.light.glow * Math.exp(-Math.max(0, d.deep) * 0.55) * smooth(3.4, 2, d.deep); if (cut < 0.05 && glow < 0.05) return; m.mark(d.x, d.z, 0.62, 0.26 + 0.1 * d.deep, a, 0.3 * cut, 0.25 * cut, 0.7 * glow);
  }
}
