// Her whole body from moment to moment: how the board lies on the water, how she
// balances on it, the pose, the braid, the hem of the shirt, the fall and the hat.
// No drawing here: everything is numbers, metres from the board's place.
// Sitting between the waves: astride.ts. Rules: art bible, section 6; riding rules 3, 4, 5, 9, 10 and 14; beach rule 3.

import data from '../../data/surfer.json' with { type: 'json' };
import { clamp, clamp01, damp, lerp, smooth, type Vec3 } from '../core/math.ts';
import { noise1 } from '../core/rng.ts';
import type { Seat } from '../game/moment.ts';
import type { Board, RideEvent } from '../ride/board.ts';
import type { Sea } from '../sea/sea.ts';
import { Astride } from './astride.ts';
import { BOARDS, deck, halfWidth } from './boards.ts';
import { bears, boil, CALM, UNDER } from '../sea/boil.ts';
import { B, BRAIDS, REST, TALL } from './bones.ts';
import { Mind, type PoseName } from './mind.ts';
import { bones, KNEE, solve, stance, W, type Stance } from './solve.ts';
import { about, between, fromAxes, mul, quat, turnVec, type Quat } from './turn.ts';

/** What she needs to know of a moment. */
export interface Now { readonly dt: number; readonly t: number; readonly board: Board; readonly sea: Sea; readonly events: readonly { e: RideEvent; v: number }[]; readonly seat: Seat | null; readonly calm: boolean; /** Height of the ground at a place, for sitting. */ land(x: number, z: number): number }

const RAD = Math.PI / 180, { balance: BAL, float: FLOAT, braid: BRAID, cloth: CLOTH, fall: FALL } = data, LINK = 0.1125;
const v = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
const set = (o: Vec3, a: Vec3): Vec3 => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const add = (o: Vec3, a: Vec3, k: number): Vec3 => { o.x += a.x * k; o.y += a.y * k; o.z += a.z * k; return o; };
const cross = (o: Vec3, a: Vec3, b: Vec3): Vec3 => { const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x; o.x = x; o.y = y; o.z = z; return o; };
const unit = (o: Vec3): Vec3 => { const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
const flatten = (o: Vec3, n: Vec3): Vec3 => add(o, n, -dot(o, n));
const spun = (o: Vec3, q: Quat, c: Vec3): Vec3 => { o.x -= c.x; o.y -= c.y; o.z -= c.z; turnVec(o, q, o); return add(o, c, 1); };
const SKY = v(0, 1, 0), EAST = v(1), NONE = v(), AHEAD = v(0, 0, 1), REAR = v(0, 0, -1);
/** Where the braid begins, from the joint of the head. */
const NAPE = v(REST[B.braid]!.x - REST[B.head]!.x, REST[B.braid]!.y - REST[B.head]!.y, REST[B.braid]!.z - REST[B.head]!.z);

/** Points of the water around her, in a net of GRID by GRID: the shadow lies on it, and it says how the water bends under the board. */
export const GRID = 5;
const STEP = { x: 1.15, z: 0.95 };

export class Rider {
  readonly bones = bones(); readonly mind = new Mind(); readonly astride = new Astride(); readonly stand: Stance = stance();
  /** The board's place in the world: everything else is measured from here. */ readonly place = v();
  /** The board: its deck's middle, its axes. */ readonly deck = v(); readonly nose = v(1); readonly up = v(0, 1); readonly right = v(0, 0, 1);
  /** The net of water points, x y z each. */ readonly water = new Float32Array(GRID * GRID * 3);
  /** How the air moves past her, m/s, and where the hems hang behind, metres. */ readonly wind = v(); readonly hem = v();
  /** 0..1: how near the board is to the water, for the dark line around it. */ touch = 1;
  /** She sits on the sand. */ seated = false;
  /** Only for looking at one pose: holds it. */ hold: PoseName | null = null;
  private readonly tall = v(0, 1); private readonly felt = v(0, 9.81); private readonly was = v(); private readonly wasPlace = v(NaN); private roll = 0; private pitch = 0; private dive = 0; private readonly sprung = v(); private readonly wasChest = v(); private readonly chestV = v(); private fresh = true;
  private readonly braid = Array.from({ length: BRAIDS + 1 }, () => v()); private readonly braidWas = Array.from({ length: BRAIDS + 1 }, () => v()); private readonly hat = v(); private readonly hatTurn = quat(); private readonly along = v(); private glance = 0; private glanceAt = 0; private nextGlance = 6;
  private gusts = 0; /** Metres the foam stands up under her, and how high it is drawn round her. */ private lump = 0; private level = 0; private readonly gc = v(); private readonly gr = v(); private readonly N = v(); private readonly F = v(); private readonly R = v(); private readonly a = v(); private readonly b = v(); private readonly c = v(); private readonly qa = quat(); private readonly qb = quat();
  /** Forgets how it was moving. */
  jump(): void { this.fresh = true; }

  update(m: Now): void {
    const b = m.board; for (const { e, v: x } of m.events) this.mind.hear(e, x);
    if (m.seat) { this.sit(m, m.seat); return; } if (this.seated) { this.seated = false; this.fresh = true; }
    if (Math.hypot(b.p.x - this.wasPlace.x, b.p.z - this.wasPlace.z) > 6 || Number.isNaN(this.wasPlace.x)) this.fresh = true;
    const dt = Math.max(m.dt, 1e-4), snap = this.fresh, { N, F, R, tall, stand: s, mind } = this; if (snap) { mind.still(b.mode === 'under' ? 'tumble' : 'trim'); set(this.was, b.v); this.felt.x = 0; this.felt.y = 9.81; this.felt.z = 0; }
    const moved = this.a; moved.x = snap ? 0 : b.p.x - this.place.x; moved.y = snap ? 0 : b.p.y - this.place.y; moved.z = snap ? 0 : b.p.z - this.place.z; set(this.place, b.p); set(this.wasPlace, b.p); this.net(m);
    // where the board points; after landing tail first the picture still has to turn it
    set(N, b.up); set(F, b.nose); unit(flatten(F, N)); if (Math.abs(b.revert) > 1e-3) turnVec(F, about(this.qa, N.x, N.y, N.z, b.revert), F); cross(R, F, N);
    // what she feels: how the board is pushed, and her weight
    const sharp = 1 - Math.exp(-7 * dt), cap = (x: number): number => clamp(x, -30, 30); this.felt.x += (cap((b.v.x - this.was.x) / dt) - this.felt.x) * sharp; this.felt.y += (cap((b.v.y - this.was.y) / dt) + 9.81 - this.felt.y) * sharp; this.felt.z += (cap((b.v.z - this.was.z) / dt) - this.felt.z) * sharp; set(this.was, b.v);
    const air = b.mode === 'air', under = b.mode === 'under', want = this.b, sat = this.hold ? +(this.hold === 'astride') : b.sitting; this.astride.update(sat, dt, m.t, -this.height(), Math.acos(clamp(N.y, -1, 1)) / RAD, m.calm, snap); if (air) set(want, N); else if (under) set(want, SKY); else add(set(want, this.felt), N, BAL.trust + 6 * b.foam + 8 * smooth(0, 0.3, b.cover)); if (!air && !under) add(want, SKY, BAL.upright + data.astride.upright * sat); add(want, R, 9.81 * Math.sin(BAL.leadBank * RAD) * b.lean); unit(want);
    if (!air && !under) unit(add(want, F, -dot(want, F) * (1 - BAL.along))); // she goes with the board down the wave: hanging back stalls it
    const off = Math.acos(clamp(dot(want, N), -1, 1)), most = BAL.most * RAD; if (off > most) { flatten(want, N); unit(want); want.x = N.x * Math.cos(most) + want.x * Math.sin(most); want.y = N.y * Math.cos(most) + want.y * Math.sin(most); want.z = N.z * Math.cos(most) + want.z * Math.sin(most); }
    const k = snap ? 1 : 1 - Math.exp(-BAL.follow * dt); tall.x += (want.x - tall.x) * k; tall.y += (want.y - tall.y) * k; tall.z += (want.z - tall.z) * k; unit(tall);
    // the board tips with her onto its rail, and its nose stays out of the water that rises before it
    const shape = BOARDS[b.kind], lean = Math.atan2(dot(tall, R), dot(tall, N)), tip = clamp(lean * (BAL.bank + BAL.bankTurn * Math.abs(b.lean)) + b.lean * BAL.steer * RAD * smooth(-0.5, 0.15, lean * Math.sign(b.lean)) /* she changes rails when her weight has come over, not before */, -BAL.bankMost * RAD, BAL.bankMost * RAD) * (air ? 0.4 : 1), ahead = this.bend(F, shape.long * 0.46), behind = this.bend(F, -shape.long * 0.42);
    const lift = air || under ? 0 : clamp((ahead - behind) * 0.5 / (shape.long * 0.44), -0.12, 0.3) + (FLOAT.nose + 0.14 * mind.much.land - 0.02 * clamp(b.speed / 12, 0, 1) - 0.05 * b.low * (1 - b.cover) - FLOAT.dig * Math.abs(Math.sin(this.roll))) + (sat ? data.astride.nose * smooth(0.2, 1, sat) + this.astride.pitch : 0); this.roll = snap ? tip : damp(this.roll, tip + this.astride.roll, 14, dt); this.pitch = snap ? lift : damp(this.pitch, lift, 10, dt);
    const { nose, up, right, deck: d } = this; set(nose, F); set(right, R); set(up, N); turnVec(up, about(this.qa, F.x, F.y, F.z, this.roll), up); turnVec(right, this.qa, right); turnVec(nose, about(this.qa, right.x, right.y, right.z, this.pitch), nose); turnVec(up, this.qa, up);
    this.touch = air ? smooth(0.5, 0, b.airTime > 0.05 ? this.height() : 0) : 1; const rise = shape.thick * FLOAT.deck + Math.abs(Math.sin(this.roll)) * shape.wide * FLOAT.rail[this.roll * mind.facing > 0 ? 0 : 1]! + (air ? 0 : this.lump) + (air || under ? 0 : Math.max(0, (ahead + behind) * 0.2) + Math.max(0, lift - 0.015) * shape.long * FLOAT.tail), afloat = sat ? lerp(rise, this.astride.rise(shape, this.pitch), smooth(0.2, 1, sat)) : rise; this.dive = snap ? afloat : damp(this.dive, afloat, 10, dt); d.x = N.x * this.dive; d.y = N.y * this.dive; d.z = N.z * this.dive;
    // a flip turns board and body round the middle of both
    if (Math.abs(b.flip) > 1e-3) { const c = add(set(this.c, d), up, 0.55), q = about(this.qa, right.x, right.y, right.z, b.flip); spun(d, q, c); turnVec(nose, q, nose); turnVec(up, q, up); turnVec(s.tall, q, tall); } else set(s.tall, tall);
    set(s.nose, nose); set(s.up, up); set(s.right, right); set(s.at, d); for (let i = 0; i < 2; i++) { const f = s.feet[i]!, o = data.feet.board[i] as [number, number, number]; f.x = o[0]; f.z = o[1]; f.turn = o[2]; f.y = deck(shape, f.x + Math.sin(f.turn * RAD) * 0.08, f.z + Math.cos(f.turn * RAD) * 0.08); f.free = 0; f.knee = KNEE; } s.sat = 0; if (sat) this.astride.place(s, shape, m.t); if (under) this.sink(b, m.t);
    this.things(b); if (this.hold) mind.only(this.hold); else mind.update(dt, b, m.t, m.calm);
    solve(this.bones, sat ? this.astride.over(mind.pose, m.t, dt, Math.atan2(s.right.z, s.nose.z) / RAD, this.glances(m.t), m.calm, snap) : mind.pose, s);
    this.hats(b, dt, m.t, snap); this.blow(b, dt, moved, m.calm, snap); this.fresh = false;
  }
  /** Reads the water around her. */
  private net(m: Now): void {
    const { water: w, place: p } = this, o = m.board.o, n = o.n, much = smooth(0, 0.5, o.st.amp) * Math.min(1, o.st.amp), high = bears(o.x, o.z, m.board.nose.x, m.board.nose.z, m.sea.t); this.level = this.fresh ? high - UNDER : damp(this.level, high - UNDER, 10, m.dt); let i = 0; for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) { const x = o.x + (c - 2) * STEP.x, z = o.z + (r - 2) * STEP.z, white = m.sea.point(x, z, this.c) * much, up = white > 0.01 ? white * lerp(boil(x, z, m.sea.t), this.level, smooth(CALM[1], CALM[0], Math.hypot(this.c.x - p.x, this.c.z - p.z))) : 0; if (i === (GRID * GRID - 1) / 2 * 3) this.lump = white > 0.01 ? white * high + FLOAT.foam * m.board.foam : 0; w[i++] = this.c.x - p.x + n.x * up; w[i++] = this.c.y - p.y + n.y * up; w[i++] = this.c.z - p.z + n.z * up; }
  }
  /** How high she is over the water, metres. */
  private height(): number { return -this.water[(GRID * GRID - 1) / 2 * 3 + 1]!; }
  /** The net between its points: its number `k` (0 x, 1 y, 2 z) at column c, row r. */
  private between(k: number, c: number, r: number): number {
    const w = this.water, C = clamp(Math.floor(c), 0, GRID - 2), Q = clamp(Math.floor(r), 0, GRID - 2), s = c - C, i = (Q * GRID + C) * 3 + k, j = i + GRID * 3; return lerp(lerp(w[i]!, w[i + 3]!, s), lerp(w[j]!, w[j + 3]!, s), r - Q);
  }
  /** How far the water stands above the plane under the board, `far` metres along it. Read off the net. */
  private bend(F: Vec3, far: number): number {
    const { water: w, N, gc, gr, c: e } = this, mid = ((GRID * GRID - 1) / 2) * 3, E = 0.25; let c = 2, r = 2; // a few steps of Newton in the net find the spot
    for (let i = 0; i < 4; i++) {
      e.x = F.x * far + w[mid]! - this.between(0, c, r); e.y = F.y * far + w[mid + 1]! - this.between(1, c, r); e.z = F.z * far + w[mid + 2]! - this.between(2, c, r);
      gc.x = this.between(0, c + E, r) - this.between(0, c - E, r); gc.y = this.between(1, c + E, r) - this.between(1, c - E, r); gc.z = this.between(2, c + E, r) - this.between(2, c - E, r); gr.x = this.between(0, c, r + E) - this.between(0, c, r - E); gr.y = this.between(1, c, r + E) - this.between(1, c, r - E); gr.z = this.between(2, c, r + E) - this.between(2, c, r - E);
      const aa = dot(gc, gc), bb = dot(gr, gr), ab = dot(gc, gr), p = dot(e, gc), q = dot(e, gr), D = (aa * bb - ab * ab) / (2 * E) || 1; c = clamp(c + clamp((p * bb - q * ab) / D, -1, 1), 0, GRID - 1); r = clamp(r + clamp((q * aa - p * ab) / D, -1, 1), 0, GRID - 1);
    }
    return clamp((this.between(0, c, r) - w[mid]!) * N.x + (this.between(1, c, r) - w[mid + 1]!) * N.y + (this.between(2, c, r) - w[mid + 2]!) * N.z, -0.12, 0.14);
  }
  /** Height of the water at (x, z) near her, read off the net. */
  private afloat(x: number, z: number): number {
    let c = 2, r = 2; const E = 0.25; for (let i = 0; i < 5; i++) { const ex = x - this.between(0, c, r), ez = z - this.between(2, c, r), a = (this.between(0, c + E, r) - this.between(0, c - E, r)) / (2 * E), b = (this.between(0, c, r + E) - this.between(0, c, r - E)) / (2 * E), d = (this.between(2, c + E, r) - this.between(2, c - E, r)) / (2 * E), e = (this.between(2, c, r + E) - this.between(2, c, r - E)) / (2 * E), D = a * e - b * d; if (Math.abs(D) < 0.05) break; c = clamp(c + clamp((ex * e - ez * b) / D, -1, 1), 0, GRID - 1); r = clamp(r + clamp((ez * a - ex * d) / D, -1, 1), 0, GRID - 1); }
    return this.between(1, c, r);
  }
  /** Places for her hands: the rail between her feet, the water beside her, the wall of the tube. */
  private things(b: Board): void {
    const { stand: s, deck: d, nose, up, right, water: w } = this, shape = BOARDS[b.kind]; add(add(add(set(s.rail, d), nose, -0.02), right, halfWidth(shape, 0) - 0.01), up, -0.02); s.water.x = this.N.x * 0.01; s.water.y = this.N.y * 0.01; s.water.z = this.N.z * 0.01;
    // the wall: the point of the net nearest to where her back hand would like to be, a bit behind her
    let best = 1e9; const gx = d.x + this.tall.x * 0.75 - nose.x * 0.35 + b.o.es.x * 0.4, gy = d.y + this.tall.y * 0.75 - nose.y * 0.35 + b.o.es.y * 0.4, gz = d.z + this.tall.z * 0.75 - nose.z * 0.35 + b.o.es.z * 0.4; let sum = 0; s.wall.x = s.wall.y = s.wall.z = 0;
    for (let i = 0; i < w.length; i += 3) best = Math.min(best, (w[i]! - gx) ** 2 + (w[i + 1]! - gy) ** 2 + (w[i + 2]! - gz) ** 2);
    for (let i = 0; i < w.length; i += 3) { const k = Math.exp(-((w[i]! - gx) ** 2 + (w[i + 1]! - gy) ** 2 + (w[i + 2]! - gz) ** 2 - best) * 3); sum += k; s.wall.x += w[i]! * k; s.wall.y += w[i + 1]! * k; s.wall.z += w[i + 2]! * k; } s.wall.x /= sum; s.wall.y /= sum; s.wall.z /= sum; set(s.wallUp, this.N);
  }
  /** Into the wave and under water: board and body part, she rolls once, slowly, and comes up on the board again. */
  private sink(b: Board, t: number): void {
    const u = b.under, { stand: s, deck: d, up, right, nose } = this, free = smooth(0, 0.3, u) * smooth(FALL.head - 0.1, FALL.head - 0.6, u), down = FALL.deep * smooth(0, 0.45, u) * smooth(FALL.head + 0.02, FALL.head - 0.6, u), rise = -TALL * 0.93 * smooth(0.4, FALL.head - 0.5, u) * smooth(FALL.up - 0.02, FALL.head, u);
    const side = this.roll >= 0 ? 1 : -1, tip = about(this.qa, nose.x, nose.y, nose.z, side * 1.9 * free); turnVec(up, tip, up); turnVec(right, tip, right); const into = set(this.b, this.N), level = smooth(0.4, 1.3, u); into.x *= 1 - level; into.y = lerp(into.y, 1, level); into.z *= 1 - level; add(d, unit(into), Math.min(rise, -down) - 0.05 * Math.sin(u * 3) * free);
    set(s.at, d); set(s.up, up); set(s.right, right); if (free <= 0) return; const whole = smooth(0.05, FALL.head - 0.15, u) * Math.PI * 2 * side; set(s.up, SKY); set(s.nose, nose); s.nose.y = 0; unit(s.nose); cross(s.right, s.nose, s.up); const q = about(this.qa, s.nose.x * 0.9, 0.2, s.nose.z * 0.9 + 0.1, whole), l = Math.hypot(q.x, q.y, q.z, q.w); q.x /= l; q.y /= l; q.z /= l; q.w /= l;
    turnVec(s.up, q, s.up); turnVec(s.nose, q, s.nose); turnVec(s.right, q, s.right); turnVec(s.tall, q, SKY); s.at.x = d.x - s.up.x * 0.7 * free - this.R.x * side * 0.55 * free; s.at.y = d.y + (0.7 - s.up.y * 0.7) * free - 0.25 * free + 0.04 * Math.sin(t * 1.7); s.at.z = d.z - s.up.z * 0.7 * free - this.R.z * side * 0.55 * free;
    for (let i = 0; i < 2; i++) { const f = s.feet[i]!; f.x = lerp(f.x, i ? -0.16 : 0.2, free); f.y += (i ? 0.16 : 0.3) * free + 0.05 * Math.sin(t * 2.3 + i * 2) * free; f.turn = lerp(f.turn, 10, free); }
  }
  /** The hat stays on her head, but not in a fall: it comes up by itself and waits for her. */
  private hats(b: Board, dt: number, t: number, snap: boolean): void {
    const q = this.bones.q[B.hat]!, p = this.bones.p[B.hat]!, u = b.under; if (b.mode !== 'under' || snap) { set(this.hat, p); this.hatTurn.x = q.x; this.hatTurn.y = q.y; this.hatTurn.z = q.z; this.hatTurn.w = q.w; return; }
    const away = smooth(0.12, 0.35, u) * smooth(FALL.head + 0.12, FALL.head - 0.04, u); if (away <= 0) return; const pop = u - FALL.hat, bob = pop < 0 ? -1.2 * smooth(0, -0.95, pop) - 0.12 * smooth(0, -0.1, pop) : 0.06 + 0.09 * Math.exp(-pop * 5) * Math.cos(pop * 13) * -1 + 0.09 * Math.exp(-pop * 9), near = smooth(FALL.hat - 0.6, FALL.hat, u);
    const w = this.a, to = 1 - Math.exp(-(3 + 11 * smooth(FALL.hat, FALL.hat + 0.35, u)) * dt); w.x = lerp(this.hat.x, p.x * near, to); w.z = lerp(this.hat.z, p.z * near, to); const y = this.afloat(w.x, w.z) + bob; w.y = u < 0.5 ? lerp(this.hat.y, y, 1 - Math.exp(-7 * dt)) : y; set(this.hat, w);
    const flat = about(this.qb, 0, 1, 0, u * 1.1); mul(flat, about(this.qa, 1, 0, 0, 0.1 * Math.sin(t * 2.6) + 1.5 * smooth(FALL.hat, 0.4, u)), flat); between(this.hatTurn, this.hatTurn, flat, 1 - Math.exp(-6 * dt)); p.x = lerp(p.x, w.x, away); p.y = lerp(p.y, w.y, away); p.z = lerp(p.z, w.z, away); between(q, q, this.hatTurn, away);
  }
  /** Braid and hems: they come after her. The braid swings in her own place, where a push of the board is felt as weight. */
  private blow(b: Board, dt: number, moved: Vec3, calm: boolean, snap: boolean): void {
    const { bones: o, braid, braidWas, wind, hem, a, c } = this, wet = b.mode === 'under', head = o.q[B.head]!, root = turnVec(a, head, NAPE); add(root, o.p[B.head]!, 1); const V = this.seated ? 0 : 1;
    const k = snap ? 1 : 1 - Math.exp(-5 * dt); const air = b.mode === 'air', way = air ? 1 : b.speed; wind.x += (-(air ? b.v.x : b.nose.x * way) * V - wind.x) * k; wind.y += (-b.v.y * 0.5 * V - wind.y) * k; wind.z += (-(air ? b.v.z : b.nose.z * way) * V - wind.z) * k; // the air of her own way over the water: that of the running wave would blow everything to its far side, where nobody sees it
    if (snap) for (let i = 0; i <= BRAIDS; i++) { const q = braid[i]!; set(q, root); add(q, SKY, -LINK * i); set(braidWas[i]!, q); }
    const steps = Math.max(1, Math.ceil(dt * 90)), h = dt / steps, G = BRAID.gravity / 9.81, felt = this.felt, light = V && !wet, gx = light ? -felt.x * G : 0, gy = light ? -felt.y * G : wet ? -0.5 : -BRAID.gravity, gz = light ? -felt.z * G : 0, chest = o.p[B.chest]!, pel = o.p[B.pelvis]!, neck = o.p[B.neck]!, back = turnVec(this.b, o.q[B.chest]!, REAR); const from = set(c, braid[0]!), gust = calm ? 0.15 : 0.35, down = this.along; down.x = 0; down.y = -1; down.z = 0; turnVec(down, o.q[B.chest]!, down); const hold = wet ? 0 : BRAID.hold;
    for (let n = 1; n <= steps; n++) {
      const f = n / steps, r = braid[0]!; r.x = lerp(from.x, root.x, f); r.y = lerp(from.y, root.y, f); r.z = lerp(from.z, root.z, f); set(braidWas[0]!, r); this.gusts += h;
      for (let i = 1; i <= BRAIDS; i++) { const p = braid[i]!, w = braidWas[i]!, still = Math.exp(-(wet ? 5 : BRAID.calm) * h), x = (p.x - w.x) * still, y = (p.y - w.y) * still, z = (p.z - w.z) * still, blowing = BRAID.drag * (wet ? 0 : 1) * (1 + gust * Math.sin(this.gusts * 7.3 + i * 0.9)); set(w, p); const lie = 0.05 + LINK * i * 0.97; /* its own weight on the cloth keeps it on her back, softly */ p.x += x + (wind.x * blowing + gx + (neck.x + down.x * lie + back.x * 0.15 - p.x) * hold) * h * h; p.y += y + (wind.y * blowing + gy + (neck.y + down.y * lie + back.y * 0.15 - p.y) * hold) * h * h; p.z += z + (wind.z * blowing + gz + (neck.z + down.z * lie + back.z * 0.15 - p.z) * hold) * h * h; }
      for (let it = 0; it < 4; it++) for (let i = 1; i <= BRAIDS; i++) {
        const p = braid[i]!, w0 = braidWas[i]!, w = braid[i - 1]!; let x = p.x - w.x, y = p.y - w.y, z = p.z - w.z; const l = Math.sqrt(x * x + y * y + z * z) || 1, e = (l - LINK) / l; if (i === 1) { p.x -= x * e; p.y -= y * e; p.z -= z * e; } else { p.x -= x * e * 0.6; p.y -= y * e * 0.6; p.z -= z * e * 0.6; w.x += x * e * 0.4; w.y += y * e * 0.4; w.z += z * e * 0.4; }
        // it lies on her back, not in it
        const lowEnd = pel, ax = neck.x - lowEnd.x, ay = neck.y - lowEnd.y, az = neck.z - lowEnd.z, t = clamp01(((p.x - lowEnd.x) * ax + (p.y - lowEnd.y) * ay + (p.z - lowEnd.z) * az) / (ax * ax + ay * ay + az * az)); x = p.x - lowEnd.x - ax * t; y = p.y - lowEnd.y - ay * t; z = p.z - lowEnd.z - az * t; const thick = BRAID.back * smooth(1.12, 0.8, t) + 0.045, d = x * back.x + y * back.y + z * back.z, beside = Math.sqrt(Math.max(0, x * x + y * y + z * z - d * d)), out = Math.min(BRAID.most, Math.max(0, thick - d) * BRAID.push) * smooth(0.24, 0.14, beside); add(p, back, out); add(w0, back, out); // laid there, not thrown off
      }
    }
    const { gc: d, gr: f, N: side } = this; for (let i = 0; i < BRAIDS; i++) { const p = braid[i]!, n = braid[i + 1]!; d.x = p.x - n.x; d.y = p.y - n.y; d.z = p.z - n.z; unit(d); unit(flatten(turnVec(f, head, AHEAD), d)); fromAxes(o.q[B.braid + i]!, cross(side, d, f), d, f); set(o.p[B.braid + i]!, p); }
    // the hems are pushed back when she is pushed forward
    const vx = (chest.x - this.wasChest.x + moved.x) / dt, vy = (chest.y - this.wasChest.y + moved.y) / dt, vz = (chest.z - this.wasChest.z + moved.z) / dt; if (snap) { const z = this.sprung; z.x = z.y = z.z = 0; set(hem, z); const w = this.chestV; w.x = vx; w.y = vy; w.z = vz; }
    const cap = (x: number): number => clamp(x, -26, 26), ax = snap ? 0 : cap((vx - this.chestV.x) / dt), ay = snap ? 0 : cap((vy - this.chestV.y) / dt), az = snap ? 0 : cap((vz - this.chestV.z) / dt); this.chestV.x = damp(this.chestV.x, vx, 30, dt); this.chestV.y = damp(this.chestV.y, vy, 30, dt); this.chestV.z = damp(this.chestV.z, vz, 30, dt); set(this.wasChest, chest);
    const nn = Math.max(1, Math.ceil(dt * 90)), hh = dt / nn, s = this.sprung, up = wet ? 3 : 0; for (let i = 0; i < nn; i++) { s.x += (-hem.x * CLOTH.spring - s.x * CLOTH.damp - ax * CLOTH.push) * hh; s.y += (-hem.y * CLOTH.spring - s.y * CLOTH.damp - ay * CLOTH.push * 0.7 + up) * hh; s.z += (-hem.z * CLOTH.spring - s.z * CLOTH.damp - az * CLOTH.push) * hh; hem.x += s.x * hh; hem.y += s.y * hh; hem.z += s.z * hh; }
    const l = Math.hypot(hem.x, hem.y, hem.z); if (l > CLOTH.most) { const e = CLOTH.most / l; hem.x *= e; hem.y *= e; hem.z *= e; }
  }
  /** On the sand: knees up, looking at the sea, turning her head now and then; the board stands beside her. */
  private sit(m: Now, at: Seat): void {
    const snap = !this.seated || this.fresh, { stand: s, mind, place, bones: o } = this, dt = Math.max(m.dt, 1e-4); this.seated = true; place.x = at.x; place.y = at.y; place.z = at.z; if (snap) { mind.still(); mind.only('seat'); } this.touch = 0;
    const front = this.F; front.x = Math.cos(at.yaw); front.y = 0; front.z = Math.sin(at.yaw); set(s.right, front); set(s.up, SKY); cross(s.nose, SKY, front); set(s.tall, SKY); s.at.x = s.at.y = s.at.z = 0; for (let i = 0; i < 2; i++) { const f = s.feet[i]!, q = data.feet.sand[i] as [number, number, number]; f.x = q[0]; f.z = q[1]; f.turn = q[2]; f.y = clamp(this.ground(m, at, s.nose, front, f.x, f.z), -0.12, 0.12); }
    let i = 0; for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) { const x = (c - 2) * 1.2, z = (r - 2) * 1.2; this.water[i++] = x; this.water[i++] = this.ground(m, at, EAST, AHEAD, x, z); this.water[i++] = z; }
    const g = this.glances(m.t); mind.only('seat'); const p = mind.pose, breath = Math.sin((m.t * Math.PI * 2) / 4); p[W.gaze]! += g + 3 * noise1(m.t * 0.4, 24); p[W.look]! += 1.5 * noise1(m.t * 0.3, 25); p[W.bend]! -= 1.6 * breath; p[W.twist]! -= g * 0.12; p[W.fy]! += 0.006 * breath; p[W.by]! += 0.006 * breath; solve(o, p, s);
    if (at.board) { const { yaw, lean, x, y, z } = at.board, d = this.deck; this.up.x = Math.cos(yaw); this.up.y = 0; this.up.z = Math.sin(yaw); set(this.nose, SKY); turnVec(this.nose, about(this.qa, this.up.x, 0, this.up.z, lean), this.nose); cross(this.right, this.nose, this.up); const half = BOARDS[m.board.kind].long / 2 - 0.26; d.x = x - at.x + this.nose.x * half; d.y = y - at.y + this.nose.y * half; d.z = z - at.z + this.nose.z * half; }
    this.blow(m.board, dt, NONE, true, snap); this.fresh = false; this.wasPlace.x = NaN;
  }
  /** Degrees she looks aside: a glance along the beach or the horizon every 8 to 14 seconds, held for two or three. */
  private glances(t: number): number {
    if (t > this.nextGlance || this.nextGlance > t + 20) { this.glanceAt = t; this.nextGlance = t + 11 + 3 * noise1(t * 3.1, 21); this.glance = (noise1(t * 5.3, 22) > 0 ? 1 : -1) * (38 + 14 * noise1(t, 23)); } return this.glance * smooth(0, 0.9, t - this.glanceAt) * smooth(3.4, 2.4, t - this.glanceAt);
  }
  private ground(m: Now, at: Seat, X: Vec3, Z: Vec3, x: number, z: number): number { const h = m.land(at.x + X.x * x + Z.x * z, at.z + X.z * x + Z.z * z) - m.land(at.x, at.z); return Math.abs(h) < 1 ? h : 0; }
}
