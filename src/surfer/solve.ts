// From a pose to bones. The feet stand where the deck is, the hips go where the
// pose wants them, and the legs and arms find their way between: two bones each,
// knees and elbows always bend the right way. Places are metres from the board's
// place, directions are the world's.

import data from '../../data/surfer.json' with { type: 'json' };
import { clamp, smooth, type Vec3 } from '../core/math.ts';
import { armWay, B, BALL, BONES, FORE, REST, SHIN, THIGH, UPPER } from './bones.ts';
import { about, between, copyTurn, fromAxes, mul, quat, turnVec, unturnVec, type Quat } from './turn.ts';

/** What a pose says, in this order. Directions in the stance: x toward the nose, y up along her, z the side she faces. Angles in degrees. */
export const WORDS = [
  /** Hips: metres above the deck, toward the nose, toward the toes; opened toward the nose, bowed, bent toward the nose. */ 'hip', 'hx', 'hz', 'open', 'bow', 'tip',
  /** Trunk against the hips: bowed, turned toward the nose, bent toward the nose. */ 'bend', 'twist', 'side',
  /** Eyes against the way she goes: to the side she faces, up. */ 'gaze', 'look',
  /** Front hand from its shoulder, metres; the way the elbow points. */ 'fx', 'fy', 'fz', 'fex', 'fey', 'fez',
  /** The same for the back hand. */ 'bx', 'by', 'bz', 'bex', 'bey', 'bez',
  /** Knees: 0 toward her toes' side, 90 toward the nose; heels off the deck. */ 'kf', 'kb', 'heelF', 'heelB',
  /** 0..1: back hand on the hat, on the toe side rail, on the water behind her, on the wall; front hand on the water. */ 'hat', 'rail', 'dragB', 'wall', 'dragF',
  /** 0..1, front and back hand: on her own thigh, flat on the deck before her. */ 'lapF', 'lapB', 'propF', 'propB',
] as const;
export type Word = (typeof WORDS)[number];
export const W = Object.fromEntries(WORDS.map((w, i) => [w, i])) as Record<Word, number>;
export type Pose = Float64Array;

/** Bones as turns from rest and the places of their joints. */
export interface Bones { readonly q: Quat[]; readonly p: Vec3[] }
const v = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const bones = (): Bones => ({ q: Array.from({ length: BONES }, quat), p: REST.map((r) => ({ ...r })) });

/** Where she stands: the deck's place and axes, the way her body stands, feet on the deck. */
export interface Stance {
  /** The deck between her feet. */ readonly at: Vec3; readonly nose: Vec3; readonly up: Vec3; readonly right: Vec3;
  /** The way from her feet to her head. */ readonly tall: Vec3;
  /** Feet: along the board, across it, degrees the toes point toward the nose; height over the deck. Front, back. */ readonly feet: [Foot, Foot];
  /** Things to touch. */ readonly water: Vec3; readonly wall: Vec3; readonly wallUp: Vec3; readonly rail: Vec3; /** On the deck, for the front and the back hand. */ readonly prop: readonly [Vec3, Vec3];
  /** Sitting on the board: how much, 0..1; her hips then, along, over and across the deck; the middle between her feet as she stood. */ sat: number; readonly hips: Vec3; readonly mid: { x: number; z: number };
  /** Straight up in the world; heads keep to it. */ readonly sky: Vec3;
}
export interface Foot { x: number; z: number; turn: number; y: number; /** 0 stands on its toes .. 1 hangs, toes and all. */ free: number; /** How much the knee points up. */ knee: number }
/** How much a knee points up when she stands. */ export const KNEE = 0.25;
export const stance = (): Stance => ({ at: v(), nose: v(1), up: v(0, 1), right: v(0, 0, 1), tall: v(0, 1), feet: [{ x: 0.29, z: -0.055, turn: 38, y: 0, free: 0, knee: KNEE }, { x: -0.33, z: -0.06, turn: 8, y: 0, free: 0, knee: KNEE }], water: v(0, -0.05, 0), wall: v(0, 0, 9), wallUp: v(0, 1), rail: v(0, 0, 0.28), prop: [v(), v()], sat: 0, hips: v(), mid: { x: 0, z: 0 }, sky: v(0, 1) });

const RAD = Math.PI / 180;
const set = (o: Vec3, a: Vec3): void => { o.x = a.x; o.y = a.y; o.z = a.z; };
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (o: Vec3, a: Vec3, b: Vec3): Vec3 => { const x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x; o.x = x; o.y = y; o.z = z; return o; };
const unit = (o: Vec3): Vec3 => { const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
/** o = a + X x + Y y + Z z */
const from = (o: Vec3, a: Vec3, X: Vec3, x: number, Y: Vec3, y: number, Z: Vec3, z: number): Vec3 => { const p = a.x + X.x * x + Y.x * y + Z.x * z, q = a.y + X.y * x + Y.y * y + Z.y * z, r = a.z + X.z * x + Y.z * y + Z.z * z; o.x = p; o.y = q; o.z = r; return o; };
/** Takes the part along the unit `n` out of `o`. */
const flatten = (o: Vec3, n: Vec3): Vec3 => { const k = dot(o, n); o.x -= n.x * k; o.y -= n.y * k; o.z -= n.z * k; return o; };

// rest frames of the limbs: along the bone, the way the joint points, and across
interface Axes { X: Vec3; Y: Vec3; Z: Vec3 }
const axes = (along: Vec3, point: Vec3): Axes => { const X = unit({ ...along }), Y = unit(flatten({ ...point }, X)); return { X, Y, Z: cross(v(), X, Y) }; };
const minus = (a: Vec3, b: Vec3): Vec3 => v(a.x - b.x, a.y - b.y, a.z - b.z);
const LIMB = [0, 1].map((s) => { const i = s as 0 | 1, d = armWay(s); return { thigh: axes(minus(REST[B.shin[i]]!, REST[B.thigh[i]]!), v(0, 0, 1)), shin: axes(minus(REST[B.foot[i]]!, REST[B.shin[i]]!), v(0, 0, 1)), arm: axes(d, v(0, 0, -1)), palm: axes(d, v(-Math.abs(d.y) * (s ? -1 : 1), -Math.abs(d.x), 0)) }; });
const inverse = (a: Axes): Quat => { const q = fromAxes(quat(), a.X, a.Y, a.Z); q.x = -q.x; q.y = -q.y; q.z = -q.z; return q; };
const BACK = LIMB.map((l) => ({ thigh: inverse(l.thigh), shin: inverse(l.shin), arm: inverse(l.arm), palm: inverse(l.palm) }));

const X = v(), Z = v(), Y = v(), hip = v(), t1 = v(), t2 = v(), t3 = v(), t4 = v(), mid = v(), end = v(), pole = v(), ankles = [v(), v()] as const, stand = quat(), qa = quat(), qb = quat(), feetQ = [quat(), quat()] as const, look = v(), ZERO = v();
/** The turn that carries a rest frame onto (along, point). */
function onto(o: Quat, back: Quat, along: Vec3, point: Vec3): Quat { set(t3, along); unit(t3); set(t4, point); unit(flatten(t4, t3)); return mul(o, fromAxes(qb, t3, t4, cross(t2, t3, t4)), back); }
/** Two bones from `a` to `goal`: finds the joint between them. The end stops where the bones end. */
function reach(a: Vec3, goal: Vec3, l1: number, l2: number, way: Vec3): void {
  t1.x = goal.x - a.x; t1.y = goal.y - a.y; t1.z = goal.z - a.z; const far = Math.hypot(t1.x, t1.y, t1.z) || 1e-6, d = clamp(far, Math.abs(l1 - l2) + 0.06, (l1 + l2) * 0.9985); t1.x /= far; t1.y /= far; t1.z /= far; unit(flatten(way, t1));
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), s = Math.sqrt(1 - c * c); from(mid, a, t1, l1 * c, way, l1 * s, way, 0); from(end, a, t1, d, way, 0, way, 0);
}
const axis = v(), wide = v(), front = v(), off = v(), toes = v();
/** Low over the board her chest comes down on her front knee: the knee (in `mid`) goes outward past the ribs, as far as it must and its toes let it, instead of through her back. Ankle and hip stay. */
function aside(o: Bones, h: Vec3): void {
  const a = o.p[B.belly]!, chest = o.q[B.chest]!, ankle = ankles[0]; minusInto(axis, o.p[B.neck]!, a); const long = dot(axis, axis); wide.x = 1; wide.y = wide.z = 0; turnVec(wide, chest, wide); front.x = front.y = 0; front.z = 1; turnVec(front, chest, front);
  toes.x = toes.y = 0; toes.z = 1; turnVec(toes, feetQ[0], toes); unit(minusInto(off, ankle, h)); unit(flatten(toes, off));
  for (let n = 0; n < 3; n++) { // on its circle round hip and ankle, so a few steps
    minusInto(off, mid, a); const up = dot(off, axis) / long, near = smooth(-0.45, -0.05, up) * smooth(1.35, 1, up), fore = Math.max(0, dot(off, front)) /* behind her ribs is as bad as in them */, room = Math.sqrt(Math.max(0, ROOM * ROOM - fore * fore)) * near, out = dot(off, wide), by = Math.max(0, room - out) * smooth(-0.36, -0.2, out); if (by < 1e-4) return;
    minusInto(pole, mid, h); pole.x += wide.x * by; pole.y += wide.y * by; pole.z += wide.z * by; const back = Math.max(0, 0.01 - dot(pole, toes)); pole.x += toes.x * back; pole.y += toes.y * back; pole.z += toes.z * back; reach(h, ankle, THIGH, SHIN, pole);
  }
}
/** Where a joint of a bone's child goes. */
function child(o: Bones, i: number, parent: number): Vec3 { const r = REST[i]!, q = REST[parent]!; t1.x = r.x - q.x; t1.y = r.y - q.y; t1.z = r.z - q.z; turnVec(t1, o.q[parent]!, t1); const p = o.p[i]!, a = o.p[parent]!; p.x = a.x + t1.x; p.y = a.y + t1.y; p.z = a.z + t1.z; return p; }
const ROOM = data.body.ribs;
/** Hips and trunk: turned open, then bowed, then bent to the side. */
function bow(o: Quat, by: Quat, turn: number, fore: number, aside: number): Quat { mul(o, by, about(qa, 0, 1, 0, turn * RAD)); mul(o, o, about(qa, 1, 0, 0, fore * RAD)); return mul(o, o, about(qa, 0, 0, 1, -aside * RAD)); }

/** Puts every bone except hat and braid. */
export function solve(o: Bones, w: Pose, s: Stance): void {
  const { p, q } = o, g = (k: Word): number => w[W[k]]!; set(Y, s.tall); set(X, s.nose); unit(flatten(X, Y)); cross(Z, X, Y); fromAxes(stand, X, Y, Z);
  // feet: heel up means turning about the ball of the foot, which stays on the deck
  const mx = s.sat ? s.mid.x : (s.feet[0].x + s.feet[1].x) / 2, mz = (s.sat ? s.mid.z : (s.feet[0].z + s.feet[1].z) / 2) + 0.05;
  for (const i of [0, 1] as const) {
    const f = s.feet[i], heel = Math.max(0, i ? g('heelB') : g('heelF')) * RAD, c = Math.cos(f.turn * RAD), n = Math.sin(f.turn * RAD); from(look, ZERO, s.nose, n, s.right, c, s.up, 0); cross(t1, s.up, look); mul(feetQ[i], fromAxes(qb, t1, s.up, look), about(qa, 1, 0, 0, heel));
    const r = REST[B.foot[i]]!, ball = REST[B.toes[i]]!; from(t2, s.at, s.nose, f.x + n * BALL, s.up, f.y + ball.y, s.right, f.z + c * BALL); t1.x = 0; t1.y = r.y - ball.y; t1.z = r.z - ball.z; turnVec(t1, feetQ[i], t1); ankles[i].x = t2.x + t1.x; ankles[i].y = t2.y + t1.y; ankles[i].z = t2.z + t1.z;
  }
  // hips, never further from a foot than the leg is long
  bow(q[B.pelvis]!, stand, g('open'), g('bow'), g('tip')); from(hip, s.at, s.nose, mx, s.right, mz, s.up, 0); from(hip, hip, X, g('hx'), Y, g('hip'), Z, g('hz')); if (s.sat) { from(t1, s.at, s.nose, s.hips.x, s.up, s.hips.y, s.right, s.hips.z); hip.x += (t1.x - hip.x) * s.sat; hip.y += (t1.y - hip.y) * s.sat; hip.z += (t1.z - hip.z) * s.sat; } set(p[B.pelvis]!, hip);
  for (let k = 0; k < 5; k++) for (const i of [0, 1] as const) { const h = child(o, B.thigh[i], B.pelvis), a = ankles[i], dx = a.x - h.x, dy = a.y - h.y, dz = a.z - h.z, d = Math.hypot(dx, dy, dz) || 1, m = (THIGH + SHIN) * 0.992, e = d > m ? (d - m) / d : d < 0.27 ? (d - 0.27) / d : 0; if (e) { const u = p[B.pelvis]!; u.x += dx * e; u.y += dy * e; u.z += dz * e; } }
  // trunk and shoulders
  child(o, B.belly, B.pelvis); bow(q[B.belly]!, q[B.pelvis]!, g('twist') * 0.42, g('bend') * 0.5, g('side') * 0.5); child(o, B.chest, B.belly); bow(q[B.chest]!, q[B.belly]!, g('twist') * 0.58, g('bend') * 0.5, g('side') * 0.5); child(o, B.neck, B.chest);
  // eyes first: the way she goes, kept near the horizon, then no further than a neck turns
  set(t2, s.nose); const a = g('gaze') * RAD, up = g('look') * RAD; from(look, ZERO, X, Math.cos(a), Z, Math.sin(a), Y, 0); look.y *= 0.45; unit(look); const flat = Math.hypot(look.x, look.z) || 1, rise = Math.atan2(look.y, flat) + up; look.x *= Math.cos(rise) / flat; look.z *= Math.cos(rise) / flat; look.y = Math.sin(rise);
  headTo(o, look, s.sky);
  // legs
  for (const i of [0, 1] as const) {
    const k = (i ? g('kb') : g('kf')) * RAD, h = child(o, B.thigh[i], B.pelvis); from(pole, ZERO, X, Math.sin(k), Z, Math.cos(k), Y, s.feet[i].knee); reach(h, ankles[i], THIGH, SHIN, pole); if (!i) aside(o, h); set(p[B.shin[i]]!, mid); set(p[B.foot[i]]!, end);
    onto(q[B.thigh[i]]!, BACK[i]!.thigh, minusInto(t1, mid, h), pole); onto(q[B.shin[i]]!, BACK[i]!.shin, minusInto(t1, end, mid), pole); copyTurn(q[B.foot[i]]!, feetQ[i]);
    child(o, B.toes[i], B.foot[i]); const f = s.feet[i], cc = Math.cos(f.turn * RAD), n = Math.sin(f.turn * RAD); from(t3, ZERO, s.nose, n, s.right, cc, s.up, 0); cross(t1, s.up, t3); fromAxes(q[B.toes[i]]!, t1, s.up, t3); if (f.free) between(q[B.toes[i]]!, q[B.toes[i]]!, feetQ[i], f.free);
  }
  for (const i of [0, 1] as const) arm(o, w, s, i);
}
const minusInto = (o: Vec3, a: Vec3, b: Vec3): Vec3 => { o.x = a.x - b.x; o.y = a.y - b.y; o.z = a.z - b.z; return o; };
const inChest = v(), upInChest = v();
/** Turns neck and head so that she looks along `way`, as far as she can. */
function headTo(o: Bones, way: Vec3, sky: Vec3): void {
  const chest = o.q[B.chest]!; unturnVec(inChest, chest, way); from(t1, ZERO, sky, 0.75, Y, 0.35, Y, 0); unturnVec(upInChest, chest, unit(t1));
  const yaw = clamp(Math.atan2(inChest.x, inChest.z), -1.32, 1.32), pitch = clamp(Math.asin(clamp(inChest.y, -1, 1)), -0.75, 1.1), cp = Math.cos(pitch); t3.x = Math.sin(yaw) * cp; t3.y = Math.sin(pitch); t3.z = Math.cos(yaw) * cp;
  set(t4, upInChest); unit(flatten(t4, t3)); // the head may tilt 43 degrees against the shoulders
  t2.x = 0; t2.y = 1; t2.z = 0; unit(flatten(t2, t3)); cross(t1, t4, t2); const roll = Math.atan2(dot(t1, t3), dot(t4, t2)), keep = clamp(roll, -0.75, 0.75); cross(t1, t3, t2); from(t4, ZERO, t2, Math.cos(keep), t1, -Math.sin(keep), t1, 0); cross(t1, t4, t3);
  mul(o.q[B.head]!, chest, fromAxes(qb, unit(t1), t4, t3)); between(o.q[B.neck]!, chest, o.q[B.head]!, 0.45); child(o, B.head, B.neck); copyTurn(o.q[B.hat]!, o.q[B.head]!); child(o, B.hat, B.head);
}
const goal = v(), spot = v(), palm = v(), touch = v(), away = v();
/** One arm: the pose's place for the hand, or something she touches. */
function arm(o: Bones, w: Pose, s: Stance, i: 0 | 1): void {
  const { p, q } = o, g = (k: Word): number => w[W[k]]!, chest = q[B.chest]!, m = i ? -1 : 1; copyTurn(q[B.collar[i]]!, chest); const sh = child(o, B.upper[i], B.chest);
  if (i) from(goal, sh, X, g('bx'), Y, g('by'), Z, g('bz')); else from(goal, sh, X, g('fx'), Y, g('fy'), Z, g('fz'));
  if (i) from(pole, ZERO, X, g('bex'), Y, g('bey'), Z, g('bez')); else from(pole, ZERO, X, g('fex'), Y, g('fey'), Z, g('fez'));
  palm.x = -s.sky.x * 0.6 - Y.x * 0.6; palm.y = -s.sky.y * 0.6 - Y.y * 0.6; palm.z = -s.sky.z * 0.6 - Y.z * 0.6;
  const to = (k: number, at: Vec3, face: Vec3 | null): void => { if (k < 0.004) return; goal.x += (at.x - goal.x) * k; goal.y += (at.y - goal.y) * k; goal.z += (at.z - goal.z) * k; if (face) { palm.x += (face.x - palm.x) * k; palm.y += (face.y - palm.y) * k; palm.z += (face.z - palm.z) * k; } };
  const drag = i ? g('dragB') : g('dragF'); if (drag > 0.004) { set(touch, goal); const h = (touch.x - s.water.x) * s.up.x + (touch.y - s.water.y) * s.up.y + (touch.z - s.water.z) * s.up.z; from(touch, touch, s.up, 0.035 - h, s.up, 0, s.up, 0); to(drag, touch, null); }
  const lap = g(i ? 'lapB' : 'lapF'), prop = g(i ? 'propB' : 'propF'); if (lap > 0.004) { touch.x = -m * LAP[2]!; touch.y = -THIGH * LAP[0]!; touch.z = LAP[1]!; const leg = q[B.thigh[i]]!, h = p[B.thigh[i]]!; turnVec(touch, leg, touch); touch.x += h.x; touch.y += h.y; touch.z += h.z; away.x = away.y = 0; away.z = -1; to(lap, touch, turnVec(away, leg, away)); }
  if (prop > 0.004) { away.x = -s.up.x; away.y = -s.up.y; away.z = -s.up.z; to(prop, s.prop[i], away); }
  if (i) {
    if (g('hat') > 0.004) { turnVec(t1, q[B.hat]!, HAT_GRIP); const h = p[B.hat]!; touch.x = h.x + t1.x; touch.y = h.y + t1.y; touch.z = h.z + t1.z; turnVec(away, q[B.hat]!, HAT_PALM); to(g('hat'), touch, away); }
    if (g('rail') > 0.004) { away.x = -s.right.x; away.y = -s.right.y; away.z = -s.right.z; to(g('rail'), s.rail, away); }
    if (g('wall') > 0.004) { away.x = -s.wallUp.x; away.y = -s.wallUp.y; away.z = -s.wallUp.z; to(g('wall'), s.wall, away); }
  }
  // the shoulder rises and comes forward with the arm
  minusInto(t1, goal, sh); unit(t1); unturnVec(t2, chest, t1); mul(q[B.collar[i]]!, chest, about(qa, 0, 0, 1, m * 0.42 * smooth(-0.15, 1, t2.y))); mul(q[B.collar[i]]!, q[B.collar[i]]!, about(qa, 0, 1, 0, -m * 0.3 * clamp(t2.z, -0.6, 1))); child(o, B.collar[i], B.chest); const at = child(o, B.upper[i], B.collar[i]);
  // the hand is longer than its wrist: bring the palm, not the wrist, to what is touched
  minusInto(t1, goal, at); const far = Math.hypot(t1.x, t1.y, t1.z), held = Math.min(1, (i ? g('hat') + g('rail') + g('wall') : 0) + drag + lap + prop) * 0.085; set(spot, goal); if (far > held) from(goal, goal, t1, -held / far, t1, 0, t1, 0);
  const flat = Math.min(1, lap + prop); if (flat > 0.004) for (let n = 0; n < 2; n++) { reach(at, goal, UPPER, FORE, pole); unit(minusInto(away, end, mid)); goal.x += (spot.x - away.x * 0.085 - goal.x) * flat; goal.y += (spot.y - away.y * 0.085 - goal.y) * flat; goal.z += (spot.z - away.z * 0.085 - goal.z) * flat; } // a hand that lies on something goes on where the forearm ends
  reach(at, goal, UPPER, FORE, pole); set(p[B.fore[i]]!, mid); set(p[B.hand[i]]!, end); onto(q[B.upper[i]]!, BACK[i]!.arm, minusInto(t1, mid, at), pole); onto(q[B.fore[i]]!, BACK[i]!.arm, minusInto(t1, end, mid), pole);
  // the wrist: the palm turned as far as a forearm turns; lifted a little where it holds something, else it hangs, the more the higher the hand
  unit(minusInto(away, end, mid)); turnVec(t1, q[B.fore[i]]!, LIMB[i]!.palm.Y); unit(flatten(palm, away)); cross(t2, t1, palm); const roll = clamp(Math.atan2(dot(t2, away), clamp(dot(t1, palm), -1, 1)), -1.45, 1.45); mul(q[B.hand[i]]!, about(qa, away.x, away.y, away.z, roll), q[B.fore[i]]!);
  turnVec(t1, q[B.hand[i]]!, LIMB[i]!.palm.Y); cross(t2, away, t1); mul(q[B.hand[i]]!, about(qa, t2.x, t2.y, t2.z, -0.3 + (1 - held / 0.085) * (0.2 + 0.5 * smooth(0, 0.8, dot(away, s.sky)))), q[B.hand[i]]!);
}
/** Where a hand lies on her thigh: how far down it, over the bone, inward. Where one lies on the hat, and the way its palm looks, from the middle of the hat at rest. */
const LAP = data.astride.thigh, HAT_GRIP = v(-0.05, 0.1, -0.02), HAT_PALM = v(0.3, -0.95, 0);
