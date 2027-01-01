// The end of a day and the way back to sea, second by second: sand under the
// board, a look into the sky, the fire, the print, the rip. No pictures here.
// Rules 1, 2 and 8 of design/gdd/beach-and-print.md; numbers in data/beach.json.

import data from '../../data/beach.json' with { type: 'json' };
import { clamp01, lerp, smooth, wrapAngle, type Vec3 } from '../core/math.ts';
import type { Game } from '../game/game.ts';
import type { Moment } from '../game/moment.ts';
import { Lens } from '../lens/lens.ts';
import type { Board } from '../ride/board.ts';
import { shortest } from '../sea/field.ts';
import type { Beach } from '../world/layout.ts';
import type { World } from '../world/world.ts';
import { Recorder } from '../print/recorder.ts';
import { lensFor, backToSea, spotFor, type Pose, type Spot } from './spot.ts';

const { contact: C, home: H, arrive: A, leave: L, calm: Q } = data, RAD = Math.PI / 180;
const ease = (span: readonly number[], t: number): number => smooth(span[0]!, span[1]!, t), pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 40 });

export class Ashore {
  /** At sea; sand under her and the picture not changed yet; sitting; on the way back. */
  state: 'sea' | 'slide' | 'sit' | 'back' = 'sea';
  /** Seconds since the sand took her, or since the way back began. */ t = 0;
  /** The stage of this evening, known from the first moment on the sand until she is back at sea. */ spot: Spot | null = null;
  /** The stage is what the lens sees: true from the change behind the first look into the sky to the change behind the second. */ set = false;
  /** How far the picture is darkened, 0..1: only the calm lens does that. */ fade = 0;
  /** Where the board comes to rest on the sand. */ readonly groove = { x: 0, z: 0 };
  readonly recorder = new Recorder();
  private readonly game: Game; private readonly now: () => Date; private touch = 0; private asked = false; private v0 = 0; private wayX = 0; private wayZ = 0; private x0 = 0; private z0 = 0; private peak = 0;
  private readonly from = pose(); private readonly held = pose(); private readonly rest = pose(); private next: Lens | null = null; private goal = { x: 0, z: 0, yaw: 0 };
  /** The beach she is on her way to; seconds her nose has stood on its sand, and since the hands last turned her. */ private home: Beach | null = null; private aim = 0; private leant = 99; /** Which way they did, positive to the right. */ private hand = 0; private readonly rock = { d: 99, x: 0, z: 0 };
  /** `now` tells the date that stands on the print. */
  constructor(game: Game, now: () => Date = () => new Date()) { this.game = game; this.now = now; }

  /** A press on the beach: the print now, or as soon as she sits. */
  hurry(): void { if (this.t > A.ignore) this.asked = true; }
  /** Steering belongs to the player (again 0.9 s after "One more wave"). */
  get steering(): boolean { return this.state === 'sea' || (this.state === 'back' && this.t >= L.steer); }

  update(m: Moment): void {
    if (m.dt <= 0) return; this.recorder.update(m); if (this.state === 'sea') { if (m.flow.stage === 'play') this.feel(m); else { m.board.homeward = m.board.landing = false; this.home = null; this.keep(m, this.sand(m), 0); } return; } this.t += m.dt;
    if (this.state === 'slide') this.slide(m); else if (this.state === 'sit' && m.flow.stage === 'play') { this.state = 'back'; this.t = 0; Object.assign(this.from, this.held); this.peak = steep(this.from.fov); this.goal = backToSea(m.world, this.spot!.beach, m.board.p.x, m.board.p.z); }
    if (this.state === 'sit') this.sit(m); else if (this.state === 'back') this.back(m);
  }

  /** On her way home? It begins where the hands have turned her toward the fire on open water, and ends when they turn her away, a wave carries her off, or nobody has touched anything for a while. */
  private head(m: Moment): void {
    const { board: b, world: w } = m, held = b.carried && m.clock.pulled; /* a ride is over only 1.5 s after its wave has let go: the hands turn her from the first of them on */ if (Math.abs(b.lean) > H.lean && !held) { this.leant = 0; this.hand = Math.sign(b.lean); } else this.leant += m.dt; let to = this.home;
    if (!to && this.leant < H.within) for (const q of w.layout.beaches) { const off = offSand(b, q), far = Math.hypot(off, beside(b, q)); if (far < H.from && off > C.washReach && off > far * Math.cos(H.side * RAD)) to = q; }
    if (!to) { this.aim = b.homing = 0; return; } const e = bearing(b, to, 0), l = bearing(b, to, to.wide / 2), r = bearing(b, to, -to.wide / 2), off = l * r < 0 && Math.abs(l - r) < Math.PI ? 0 : Math.abs(l) < Math.abs(r) ? l : r; // the way to the middle of the sand, and by how much her nose misses all of it
    if (!this.home) { this.aim = b.mode === 'ride' && !held && b.onFace < 0.3 && Math.abs(e) < H.cone * RAD ? this.aim + m.dt : 0; if (this.aim >= H.hold) this.home = to; }
    else if (b.quiet >= C.idle || Math.hypot(offSand(b, to), beside(b, to)) > H.to || (Math.abs(off) > H.off * RAD && (held || (Math.abs(b.lean) > H.lean && b.lean * off < 0)))) { this.home = null; this.aim = 0; }
    b.homing = this.home ? Math.max(-H.help, Math.min(H.help, e)) : 0;
  }
  /** Short leans toward sand close by add up: between them the rock beside it does not turn her back, until it is `clear` metres away. */
  private dabs(b: Board, w: World): boolean {
    if (this.leant >= H.within || b.mode !== 'ride') return false; for (const q of w.layout.beaches) if (Math.hypot(offSand(b, q), beside(b, q)) < H.near && this.hand * bearing(b, q, 0) > 0) { w.rock(b.p.x, b.p.z, this.rock); return this.rock.d > H.clear; } return false;
  }
  /** The sand within reach of her. Where a trough leaves it dry the board lies on it. */
  private sand(m: Moment): Beach | null { const { board: b, world: w } = m, near = b.mode === 'under' ? null : w.beach(b.p.x, b.p.z, C.aimReach); if (near) b.p.y = Math.max(b.p.y, w.land(b.p.x, b.p.z) + C.over); return near; }
  /** Keeps off it whoever does not land there; the ghost never does. `hand`: as in `pass`. */
  private keep(m: Moment, near: Beach | null, hand: number): void { const { board: b } = m; if (!near) return; stay(b, near, m.dt); if (b.mode === 'ride' && !b.homeward) pass(b, near, m.dt, hand); }
  /** The last metres to the sand, and the moment it has her. */
  private feel(m: Moment): void {
    this.head(m); const { board: b, world: w, lens: l } = m, rides = b.mode === 'ride', near = this.sand(m), u = near ? beside(b, near) : 0, half = near ? near.wide / 2 : 0, least = Math.cos(C.noseIn * RAD), lands = near !== null && rides && Math.abs(u) < half + C.edge && b.aimed && b.quiet < C.idle && headsIn(b.nose, near) > least && (this.home !== null || headsIn(b.meant, near) > least); b.homeward = lands || this.home !== null; // nobody ends the day but the player
    b.landing = lands || this.dabs(b, w);
    if (!near || !lands || offSand(b, near) > C.washReach) { this.touch = 0; this.keep(m, near, this.leant < H.within ? this.hand : 0); return; }
    b.x -= Math.cos(near.yaw) * C.washPush * m.dt; b.s -= Math.sin(near.yaw) * C.washPush * m.dt; // the wash carries her in
    this.touch = b.p.y - w.land(b.p.x, b.p.z) < C.sandDepth ? this.touch + m.dt : 0; if (this.touch < C.hold) return;
    const v = Math.hypot(b.v.x, b.v.z), d = m.light.keyDir; this.touch = 0; this.state = 'slide'; this.t = 0; this.asked = this.set = false; this.v0 = Math.min(C.slideMost, v); this.wayX = v > 0.1 ? b.v.x / v : -Math.cos(near.yaw); this.wayZ = v > 0.1 ? b.v.z / v : -Math.sin(near.yaw); this.x0 = b.p.x; this.z0 = b.p.z; const run = this.v0 * C.slideFade, sx = -Math.sin(near.yaw), sz = Math.cos(near.yaw), end = u + (this.wayX * sx + this.wayZ * sz) * run, bend = Math.max(0, Math.abs(end) - half + C.inner) / Math.max(run, 1) * -Math.sign(end); this.wayX += sx * bend; this.wayZ += sz * bend; /* the slide ends on the sand, not in the rock beside it */ this.groove.x = this.x0 + this.wayX * run; this.groove.z = this.z0 + this.wayZ * run;
    this.spot = spotFor(w, near, b.p.x, b.p.z, Math.atan2(d.z, d.x), Math.max(m.light.sunUp, m.light.moonUp), l.aspect); Object.assign(this.from, { ...l.eye, yaw: l.yaw, pitch: l.pitch, fov: l.fov }); this.peak = steep(l.fov);
    this.game.asleep = true; m.day = this.recorder.end(near.island, this.now()); m.flow.go('beach'); b.rail = b.turn = b.charge = b.surge = b.cover = b.foam = b.lean = 0; this.hold(m, this.from);
  }
  private hold(m: Moment, p: Pose): void { Object.assign(this.held, p); m.lens.held = this.held; m.lens.update(0, m.board, m.sea); }

  /** The board runs up the sand; the lens leaves her for the sky. */
  private slide(m: Moment): void {
    const { board: b, world: w } = m, t = this.t, calm = m.settings.now.lens === 'calm', f = this.from, rest = Math.exp(-t / C.slideFade), far = this.v0 * C.slideFade * (1 - rest), x = this.x0 + this.wayX * far, z = this.z0 + this.wayZ * far, lie = 1 - Math.exp(-m.dt * 9);
    const y = (px: number, pz: number): number => Math.max(m.sea.heightAt(px, pz), w.land(px, pz) + C.over), dx = (y(x + 0.4, z) - y(x - 0.4, z)) / 0.8, dz = (y(x, z + 0.4) - y(x, z - 0.4)) / 0.8, l = Math.hypot(dx, 1, dz);
    b.p.x = x; b.p.z = z; b.p.y = lerp(b.p.y, y(x, z), lie); b.up.x = lerp(b.up.x, -dx / l, lie); b.up.y = lerp(b.up.y, 1 / l, lie); b.up.z = lerp(b.up.z, -dz / l, lie); const lift = b.nose.x * b.up.x + b.nose.y * b.up.y + b.nose.z * b.up.z; b.nose.x -= b.up.x * lift; b.nose.y -= b.up.y * lift; b.nose.z -= b.up.z * lift;
    b.v.x = this.wayX * this.v0 * rest; b.v.y = 0; b.v.z = this.wayZ * this.v0 * rest; b.speed = this.v0 * rest; this.fade = calm ? clamp01((t - A.tilt[0]!) / Q.out) : 0;
    if (t < (calm ? A.tilt[0]! + Q.out : A.change)) { this.hold(m, { x: f.x + this.wayX * far, y: f.y, z: f.z + this.wayZ * far, yaw: calm ? f.yaw : f.yaw + wrapAngle(this.spot!.view - f.yaw) * ease(A.turn, t), pitch: calm ? f.pitch : lerp(f.pitch, this.peak, ease(A.tilt, t)), fov: f.fov }); return; }
    const { seat, board } = this.spot!; m.seat = { x: seat.x, y: seat.y, z: seat.z, yaw: seat.yaw, board }; b.p.x = seat.x; b.p.y = seat.y; b.p.z = seat.z; b.v.x = b.v.z = b.speed = 0; this.state = 'sit'; this.set = true; if (calm) this.t = A.seated - Q.in;
  }

  private sit(m: Moment): void {
    const t = this.t, calm = m.settings.now.lens === 'calm', l = lensFor(m.world, this.spot!, m.lens.aspect, this.rest), most = data.lens.driftMost, slide = calm ? 0 : most * (1 - Math.exp((-data.lens.drift / most) * Math.max(0, t - A.down[0]!)));
    this.fade = calm ? clamp01((A.seated - t) / Q.in) : 0; const x = l.x - Math.sin(l.yaw) * slide, z = l.z + Math.cos(l.yaw) * slide;
    this.hold(m, calm ? l : { x, y: l.y, z, yaw: this.from.yaw + wrapAngle(l.yaw - this.from.yaw) * ease(A.turn, t), pitch: lerp(this.peak, l.pitch, ease(A.down, t)), fov: lerp(this.from.fov, l.fov, ease(A.turn, t)) });
    if (m.flow.stage === 'beach' && (t >= A.seated + A.quiet || (this.asked && t >= A.seated))) m.flow.go('print');
  }

  /** One more wave: from the fire back to sea. */
  private back(m: Moment): void {
    const { board: b, lens, sea } = m, t = this.t, calm = m.settings.now.lens === 'calm', f = this.from, change = calm ? Q.out : L.change; this.fade = calm ? (t < change ? t / Q.out : 1 - clamp01((t - change) / Q.in)) : 0;
    if (!this.next && t < change) { this.hold(m, { ...f, pitch: calm ? f.pitch : lerp(f.pitch, this.peak, ease(L.tilt, t)), yaw: calm ? f.yaw : f.yaw + wrapAngle(this.goal.yaw - f.yaw) * ease(L.turn, t) }); return; }
    const n = (this.next ??= this.launch(m)), down = calm ? 1 : ease(L.down, t), turned = calm ? 1 : ease(L.turn, t); n.aspect = lens.aspect; n.calm = lens.calm; n.update(m.dt, b, sea); if (t >= L.steer) b.deaf = false;
    this.hold(m, { ...n.eye, yaw: f.yaw + wrapAngle(n.yaw - f.yaw) * turned, pitch: lerp(this.peak, n.pitch, down), fov: lerp(f.fov, n.fov, turned) }); if (down < 1 || t < L.steer || this.fade > 0) return;
    const { eye } = lens; Object.assign(eye, n.eye); Object.assign(lens, n, { eye, held: null }); this.next = null; this.spot = null; this.state = 'sea'; b.deaf = false; // the lens of the game goes on exactly where this one is
  }
  /** Puts her to sea, nose at the next wave; nobody steers yet. Returns the lens that follows her there. */
  private launch(m: Moment): Lens {
    const { board: b, world: w, sea } = m, p = this.goal, k = sea.lineOf(p.x, p.z); w.settle(p.x, p.z); b.place(p.x, k, sea.behind(p.z, sea.shape(p.x, k, b.o.sh)), L.speed, 0, 1); b.nose.x = Math.cos(p.yaw); b.nose.y = 0; b.nose.z = Math.sin(p.yaw); b.u = { x: b.nose.x * L.speed, y: 0, z: b.nose.z * L.speed };
    b.deaf = true; this.game.asleep = this.set = false; m.seat = m.day = null; const n = new Lens(); n.calm = m.lens.calm; n.mode = m.lens.mode; n.aspect = m.lens.aspect; n.land = m.lens.land; n.jump(); return n;
  }
}
/** So high into the sky that neither she nor the island is left in the picture. */
const steep = (fov: number): number => Math.min(A.steepest, A.above + fov / 2) * RAD;
/** 1 for a way straight at the sand, 0 along the shore, -1 out to sea. */
const headsIn = (way: Vec3, to: Beach): number => -(way.x * Math.cos(to.yaw) + way.z * Math.sin(to.yaw)) / (Math.hypot(way.x, way.z) || 1);
/** Metres from the water line, straight out. */
const offSand = (b: Board, by: Beach): number => shortest(b.p.x - by.x) * Math.cos(by.yaw) + shortest(b.p.z - by.z) * Math.sin(by.yaw);
/** The same along the water line, from the middle of the sand. */
const beside = (b: Board, by: Beach): number => shortest(b.p.z - by.z) * Math.cos(by.yaw) - shortest(b.p.x - by.x) * Math.sin(by.yaw);
/** How far to the right of her nose a place on the sand lies, radians: `u` metres beside its middle, a little up the slope. */
const bearing = (b: Board, by: Beach, u: number): number => { const c = Math.cos(by.yaw), s = Math.sin(by.yaw); return wrapAngle(Math.atan2(shortest(by.z - b.p.z) - s * H.up + c * u, shortest(by.x - b.p.x) - c * H.up - s * u) - Math.atan2(b.nose.z, b.nose.x)); };
/** Only who lands gets past the water line: nearer than `passOut` it takes her way up the slope, and whoever comes down on the sand it carries out again. */
function stay(b: Board, by: Beach, dt: number): void {
  const x = Math.cos(by.yaw), z = Math.sin(by.yaw), out = offSand(b, by), k = Math.max(0, -(b.v.x * x + b.v.z * z)) * smooth(C.passOut, 0, out) + Math.max(0, -out) * C.back; if (b.mode === 'air') { b.p.x += x * k * dt; b.p.z += z * k * dt; } else { b.x += x * k * dt; b.s += z * k * dt; }
}
/** Somebody who only glides by: the wash takes her speed toward the sand, turns her along the shore while nobody leans (beside the sand: toward it), and keeps her a few metres out. What the `hand` has just turned toward the sand (positive to the right) it leaves alone: short leans add up. */
function pass(b: Board, by: Beach, dt: number, hand: number): void {
  const x = Math.cos(by.yaw), z = Math.sin(by.yaw), out = offSand(b, by), near = headsIn(b.nose, by); if (out > C.washReach) return; const over = -(b.u.x * x + b.u.z * z) - Math.max(0, out - C.passOut) * C.passBrake;
  if (over > 0) { b.u.x += x * over; b.u.z += z * over; } if (out < C.passOut) { b.x += x * C.washPush * dt; b.s += z * C.washPush * dt; }
  const u = beside(b, by), along = Math.abs(u) > by.wide / 2 ? Math.sign(u) : b.nose.x * z - b.nose.z * x > 0 ? 1 : -1; if (near > 0 && Math.abs(b.lean) < 0.08 && hand !== -along) b.veer(along * Math.min(C.passTurn * dt, Math.asin(Math.min(1, near))));
}
