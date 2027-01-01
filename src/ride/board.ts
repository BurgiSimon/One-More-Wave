// The board on the moving water. It owns a resting place on the water, so the
// sea carries it the way it carries foam; its own speed is speed over the water.
// Rules and numbers: design/gdd/riding.md, data/ride.json.

import data from '../../data/ride.json' with { type: 'json' };
import { approach, clamp, clamp01, damp, lerp, smooth, type Vec3 } from '../core/math.ts';
import { grown, S_BACK } from '../sea/profile.ts';
import { CELERITY, GAP, HALF, spot, type Break, type Sea } from '../sea/sea.ts';

const K = data, G = K.gravity, RAD = Math.PI / 180;
const v3 = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const mad = (a: Vec3, b: Vec3, k: number): Vec3 => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const unit = (a: Vec3): Vec3 => { const l = len(a) || 1; return v3(a.x / l, a.y / l, a.z / l); };
const cross = (a: Vec3, b: Vec3): Vec3 => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
/** `a` laid onto the plane whose up is `n`. */
const lay = (a: Vec3, n: Vec3): Vec3 => mad(a, n, -dot(a, n));

/** What the player's hands want. */
export interface Hands {
  /** -1..1, positive turns the board to its own right. */ lean: number;
  low: boolean;
  /** How quickly lean follows, per second: depends on the device. */ follow: number;
  /** A flip was asked for: 1 back, -1 forward. Read once. */ flip: number;
  /** Something was pressed that asks for nothing else: it only stands her up. Read once. */ press?: boolean;
}
export const hands = (): Hands => ({ lean: 0, low: false, follow: 12, flip: 0 });
const NOBODY = hands();

/** The world as far as a board cares. */
/** A buoy or a boat, round for the board. `hit`: how hard she touched it since somebody looked, 0..1, and which way that pushed it. */
export interface Float { x: number; z: number; readonly r: number; hit: number; hx: number; hz: number }
export interface Around {
  readonly sea: Sea;
  /** Metres to the nearest rock (negative inside) and the way out. `soft`: that shore is sand, or wood, and fells nobody. */
  rock(x: number, z: number, out: { d: number; x: number; z: number; soft?: boolean }): void;
  /** Adds the pull of the water here, m/s: a rip runs out to sea. `holds`: she belongs to it, and it draws her toward its middle too. */
  rip(x: number, z: number, out: { x: number; z: number }, holds?: boolean): void;
  /** The nearest thing afloat whose rim is within `reach` metres, and the way to its middle. */
  float?(x: number, z: number, reach: number, to: { x: number; z: number }): Float | null;
  /** Height of the ground over the water at rest, metres: negative under water. Without it the sea is deep everywhere. */
  land?(x: number, z: number): number;
  /** Where somebody who glides from here meets the next wave from in front, no sooner than in `least` seconds. False when none comes soon. */
  next?(x: number, z: number, least: number, out: { x: number; z: number }): boolean;
}
export type RideEvent = 'surge' | 'offLip' | 'launch' | 'pop' | 'land' | 'tubeIn' | 'tubeOut' | 'fall' | 'hat' | 'up' | 'floater' | 'duck' | 'flip';
export type BoardName = keyof typeof data.boards;

export class Board {
  /** How fast she moves up the wave, metres of water a second. */ get climbing(): number { return this.sdot; }
  /** Where she is on the wave in the metres of a wave of size 1, how many times bigger than that this one is, and metres ahead of the curl in the same measure: every rule reads these three. */
  get r(): number { return this.o.r; } get big(): number { return this.o.big; } get near(): number { return this.o.st.near; }
  // --- where it is
  mode: 'ride' | 'air' | 'under' = 'ride';
  /** Its place on the water at rest: along the wave, which line, metres behind the crest. */
  x = 0; line = 0; s = -30;
  /** World position, velocity; nose and up of the board. */
  readonly p = v3(); readonly v = v3(); readonly nose = v3(1, 0, 0); readonly up = v3(0, 1, 0);
  /** Velocity over the water. */
  u = v3(8, 0, 0);
  /** The water under it. */
  readonly o = spot();
  // --- what others want to know
  speed = 8; load = 1; lean = 0; low = 0; charge = 0; turn = 0;
  /** Push across the board, 0..1: how hard the rail bites. */
  rail = 0; /** Which rail, -1 left, 1 right. */ railSide = 1;
  /** Metres ahead of the curl, which way the wave runs, 999 when there is none. */
  d = 999; side = 1;
  /** 0..1 inside the tube, in broken water, and how much of the last surge is still coming. */
  cover = 0; foam = 0; surge = 0; /** The last surge's worth, m/s. */ won = 0;
  /** Nose below the line of the wave, radians. Climbing speed against the wave, m/s. */
  dive = 0; climb = 0;
  airTime = 0; airLeft = 0; spin = 0; /** Turned since leaving the water. */ spun = 0; flip = 0; flipping = 0; grab = 0;
  /** Seconds since a fall began. */ under = 0; floating = 0; ducking = 0; /** Seconds the wall has been leaning over her: no water holds a board from above. */ roof = 0;
  /** The board came down tail first: how far the picture still has to turn it, radians. */ revert = 0;
  /** What the last landing hit with, m/s. */ impact = 0;
  /** 0 on her feet .. 1 sitting on the board: pose, lens and sound read it. */ sitting = 0;
  /** Seconds since the hands asked for anything. */ quiet = 0;
  /** Which way her nose pointed when they last did. */ readonly meant = v3(1);
  /** False from the moment she rests until somebody on her feet leans again: the key that wakes her points nowhere. */ aimed = true;
  /** She goes where she meant to, and no swell, wave or rip turns her: the beach says so, to whoever is on her way home. */ homeward = false; /** The same, on the last metres: no rock turns her either. */ landing = false; /** How the beach helps her there, rad/s, while nobody leans. */ homing = 0;
  /** May she sit down? The game says so: only while the player rides. */ rests = false;
  /** A ride is going on: the clock says so. */ carried = false;
  /** Low stays on by itself until the next press (a choice in the menu): only its change is something the hands did. */ lowStays = false; private lowSeen = false;
  kind: BoardName = 'egg'; /** Comfort "Lean". */ quick = 1;
  /** May she fall at all? */ falls = true; /** Nobody steers: the hands do not reach the board. */ deaf = false;
  on: (e: RideEvent, value: number) => void = () => {};

  private around: Around; private n = G; private peak = 1; private peakOpen = 1; private slope = 0; private left = 0; private wasLow = false; private sdot = 0; /** How fast the water climbs past a board that does not move, metres of rest a second. */ private flow = 7; private t = 0; private sore = 0; /** 0..1 how rested her legs are, and how much of her is on the face of a wave. */ private legs = 1; onFace = 0; /** Seconds since she met this wave. */ private met = 0; private boost = 0; private sepT = 0; private lipT = 0; private still = 0; private stallP = 0; private inTube = false; private topT = 9; private pre: { zr: number; p0: Vec3; u: Vec3; along: number; across: number; /** Speed after rock has had its say. */ whole: number; drift: Vec3; ur0: number } | null = null; /** The pull of a rip here, m/s. */ private readonly pull = v3(); private readonly rockAt = { d: 99, x: 0, z: 0, soft: false };
  /** Seconds since the last ride. */ private since = 0; /** She lets the board run out, or sits. */ private resting = false; /** The waves go by under her: true from the first moment of rest until she is up and the water is hers again. */ private adrift = false; /** Getting her speed back. */ private rising = false; /** A rip carries her out: whoever lets go here wants to be carried, not to rest. */ private taken = false; /** Seconds since she last got low: that is somebody who wants the next wave. */ private pushed = 99;
  /** What the water did with her when she let go, dying away, m/s. */ private readonly swept = v3();
  /** She has chosen a way of her own since the last wave: no water turns her off it. */ private own = true; /** Where the next wave will stand up for her, whether one does, and seconds until that is asked again. */ private readonly meets = { x: 0, z: 0 }; private coming = false; private asks = 0; /** The wave of the last ride. */ private rode: Break | null = null; /** 0..1 how much an ordinary wave she could still get onto draws her. */ drawn = 0;
  constructor(around: Around) { this.around = around; }

  /** Puts it on the water: `dive` is the nose below the wave's line, `dir` which way along it. */
  place(x: number, line: number, s: number, speed: number, dive = 0, dir = 1): void {
    this.mode = 'ride'; this.x = x; this.line = line; this.s = s; const o = this.around.sea.at(x, line, s, this.o), { es, e1 } = this.frame();
    this.set(this.nose, unit(mad(mad(v3(), e1, dir * Math.cos(dive)), es, -Math.sin(dive)))); this.u = mad(v3(), this.nose, speed); this.speed = speed; this.set(this.p, o.p); this.set(this.up, o.n); this.set(this.v, this.u); this.rWas = o.r; this.legs = 1; this.met = 0;
    this.n = G; this.load = this.peak = this.peakOpen = 1; this.left = this.charge = this.sdot = this.spun = this.flip = this.flipping = this.under = this.floating = this.roof = this.behind = 0; this.topT = 9; this.quiet = this.since = this.sitting = 0; this.resting = this.adrift = this.rising = this.homeward = this.landing = this.taken = false; this.homing = 0; this.aimed = true; this.read();
  }
  private set(a: Vec3, b: Vec3): void { a.x = b.x; a.y = b.y; a.z = b.z; }
  /** Unit steps on the surface: `es` up the wave (out to sea), `e1` along it. */
  private frame(): { es: Vec3; e1: Vec3 } { const es = unit(this.o.es); return { es, e1: unit(mad(this.o.ex, es, -dot(this.o.ex, es))) }; }

  /** One step of `h` seconds; `advance` moves the sea by the same step. */
  step(h: number, want: Hands, advance: () => void): void {
    if (this.deaf) want = NOBODY; this.t += h; const free = this.sore > 0 ? 0.5 : 1; this.sore = Math.max(0, this.sore - h);
    this.still = Math.abs(want.lean) < 0.08 ? this.still + h : 0; this.rest(h, this.still === 0 || (want.low && !this.lowStays) || want.low !== this.lowSeen || want.flip !== 0 || want.press === true); this.pushed = this.resting || (want.low && !this.lowStays) || want.low !== this.lowSeen ? 0 : this.pushed + h; this.lowSeen = want.low;
    const aim = this.mode === 'under' && this.under < 2.6 ? 0 : want.lean * free, low = want.low && !this.resting && !(this.mode === 'under' && this.under < 2.6);
    this.lean = damp(this.lean, aim, Math.abs(aim) < Math.abs(this.lean) ? want.follow * 1.17 : want.follow, h); this.low = damp(this.low, low ? 1 : 0, low ? K.lowDown : K.lowUp, h);
    this.revert = damp(this.revert, 0, 7, h); this.surge = Math.max(0, this.surge - h / 0.5);
    if (this.mode === 'air') { this.fly(h, want, low); advance(); this.come(h); }
    else if (this.mode === 'under') { this.sink(h, advance); }
    else if (this.adrift) this.sit(h, advance);
    else { this.push(h, want, low); advance(); this.move(h, want); }
    want.flip = 0; want.press = false; this.wasLow = low; this.read();
  }

  // --- on the water ------------------------------------------------------------------------------------------------------

  private push(h: number, want: Hands, lowNow: boolean): void {
    const { o } = this, sea = this.around.sea, st = o.st, board = K.boards[this.kind]; sea.at(this.x, this.line, this.s, o); const n = o.n, { es, e1 } = this.frame();
    // the load rule: low charges, letting go pays out what the water pushes with
    const tilt = Math.acos(clamp(Math.abs(n.y), 0, 1)); this.slope = Math.max(tilt, this.slope - h * 1.2);
    const O = K.open; this.onFace = smooth(0.2, 0.4, st.amp) * smooth(-18, -13, o.r) * smooth(12, 7, o.r);
    if (lowNow) this.charge = Math.min(1, this.charge + h / K.chargeTime);
    else if (this.wasLow) {
      const peak = st.amp < 0.3 ? this.peakOpen : this.peak, face = Math.min(K.surgeMax, K.surge * this.charge * smooth(2 * RAD, 8 * RAD, this.slope) * Math.max(0, peak - 1));
      // on open water no wave pushes back: she shoves herself along like a skater, and further out of a turn. The same work every time, so it is worth most when she is slow
      const open = 1 - this.onFace, work = O.stroke * this.charge * this.legs ** 1.5 * (1 + O.carve * clamp(this.peak - 1, 0, 1.2)), won = Math.max(face, open * (Math.sqrt(this.speed ** 2 + 2 * work) - this.speed)); if (open > 0.1) this.legs = 0;
      this.left = this.won = won; if (won > 0.25) { this.surge = 1; this.on('surge', won); }
      if (st.amp < 0.3 && this.speed > 7 && this.topT < 8 / Math.max(3, this.speed) && this.s > -9 && this.s < 5) { this.leave(Math.max(0, this.v.y) + this.charge * Math.min(5, 1.5 + 10 * (this.peakOpen - 1)), 'pop'); this.charge = 0; return; }
      this.charge = 0;
    }
    if (!lowNow && !this.wasLow) this.charge = Math.max(0, this.charge - h * 4); this.legs = Math.min(1, this.legs + h / O.rest);
    // a rip takes along whoever goes with it, as long as no curl is near; whoever steered into it and let go it carries through the waves too, all the way out
    const pull = this.pull, borne = this.taken && this.rests && this.own && this.still > 0.1 && this.pushed > K.ripAfter; pull.x = pull.y = pull.z = 0; this.around.rip(this.x, o.z, pull, borne); const strong = Math.hypot(pull.x, pull.z), flatNose = Math.max(0.2, Math.hypot(this.nose.x, this.nose.z)), withRip = strong < 0.05 || (!borne && st.amp > 0.3 && Math.abs(st.near) < 45 && o.r > -20 && o.r < 6) ? 0 : smooth(0.5, 2.5, strong) * smooth(0.42, 0.55, (pull.x * this.nose.x + pull.z * this.nose.z) / (strong * flatNose)); this.taken = withRip > 0.3;
    // the back of a giant is so steep and so long that she could hang on it for ever: after a while its water takes her down and out to sea
    if (o.big < K.back.big || o.m < K.back.from || o.m > K.back.to) { this.behind = Math.max(0, this.behind - 2 * h); this.gained = 99; } else if (o.m < this.gained - K.back.gain) { this.gained = o.m; this.behind = 0; } else this.behind += h;
    // turning
    const V = Math.max(0.01, len(this.u)), right = cross(this.nose, n), along = dot(this.nose, e1), dive = Math.atan2(-dot(this.nose, es), Math.abs(along)); this.dive = dive;
    const wave = st.amp > 0.3 && o.r > -16 && o.r < (dive > -0.35 && st.near > -3 ? K.trimTop : 4), hill = st.amp <= 0.3 && st.base > 0.1 && this.s > -14 && this.s < 6 && V > 6 && dive > -0.15 && strong < 0.5; /* a swell only takes along whoever goes its way: heading out to sea, or in a rip, she keeps her course */
    const snapping = st.amp > 0.35 && o.r > -2.2 && dive < -0.1 && Math.abs(this.lean) > 0.3; if (snapping && this.lipT <= 0) { this.lipT = 1; this.on('offLip', V); } this.lipT = Math.max(0, this.lipT - h);
    const grip = G * lerp(K.turnStand, K.turnLow, this.low) * board.turn * (snapping ? 1 + K.snap : 1); let rate = this.lean * this.quick * Math.min(K.turnMax, grip / Math.max(V, 5));
    const W = K.along, right0 = st.side > 0, edge = st.brk === null ? null : right0 ? st.brk.reef.right : st.brk.reef.left, runs = edge !== null && !st.brk!.reef.deep, /* metres it still runs in the time she takes to get there */ more = edge === null ? 0 : edge.run - (right0 ? st.brk!.zetaR : st.brk!.zetaL) - CELERITY * W.time;
    // a wave has let go of her and nobody asks for anything: the board comes round to where the next one will stand up, so that it comes toward her in the picture. The first lean ends that
    const toWave = dot(right, es) > 0 ? 1 : -1, gone = 1 - this.onFace * smooth(-14, -6, st.near) * smooth(0, 20, more), round = !this.own && this.since > 0 && gone > 0.5 && !this.homeward ? this.comeRound(h) * gone : 0; rate += round;
    // the wall leans over her: whoever does not steer further up slides down it, nose first, back into the tube
    this.climbs = this.lean * toWave > K.roof.lean; this.slides = this.roof > 0 && !this.climbs ? K.roof.slide * this.roof * o.big : 0;
    if (this.slides > 0) rate = toWave * clamp(4 * (dive - K.roof.nose), -K.roof.turn, K.roof.turn);
    else if (this.floating > 0) { const goal = this.floating < K.floaterTime ? 2.5 : -3; rate = clamp(0.5 * (clamp((goal - o.r) * 1.6, -5, 3) - this.sdot), -1.6, 1.6) * toWave; }
    else if (this.still > 0.1 && this.homeward) rate += this.homing;
    else if (this.still > 0.1 && withRip > 0.3) rate += clamp((1.2 * (this.nose.x * pull.z - this.nose.z * pull.x)) / (strong * flatNose), -0.6, 0.6); // hands off: it also points her the way it runs
    else if (this.still > 0.1 && (wave || hill) && round === 0 && this.foam < 0.5 && !(this.drawn > 0.3 && st.near > K.along.curl)) { // hands off: hold a height on the face
      const H = K.hold, steep = wave ? Math.max(this.cover, smooth(1, 1.7, st.phase)) : 0, goal = !wave ? -1 : (this.low > 0.5 ? H.tube : lerp(lerp(H.near, H.far, smooth(4, 18, st.near)), H.tube, this.cover)) * grown(st.amp, st.phase) + (this.low > 0.5 ? 0 : H.giant * (o.big - 1) * (1 - this.cover)), most = 3.5 * Math.sqrt(o.big), climb = clamp(H.pull * (goal - o.m) - H.calm * this.sdot * lerp(0.2, 1, steep), -most, most), firm = 1 + H.firm * steep; // the nearer the curl, the faster the water climbs
      // the water climbs under the board; the nose points as far down as it takes to rise or sink at the pace wanted
      let nose = Math.asin(clamp((this.flow - climb) / V, -0.34, 0.95)); if (V < 6.5) nose = Math.max(nose, 46 * RAD); const e = clamp(2 * firm * (dive - nose), -firm, firm); // turning toward the wave lifts the nose
      rate += e * toWave;
    }
    const meets = runs && !borne && st.amp > 0.28 && o.r > -24 && o.r < 5 && st.near > -3 && st.near < (this.drawn > 0 ? K.along.curl : 70) && this.foam < 0.5; this.met = clamp(this.met + (meets ? h : -h), 0, O.bankFor + 1);
    // an ordinary wave draws whoever steers at its back, or glides where it will stand up, to the part of it that stands: no board catches a crest from behind by itself. Leaning away ends it
    const drawn = this.drawn = !runs || borne || !this.rests || this.foam > 0.5 || this.homeward ? 0 : (st.brk === this.rode ? 1 : smooth(W.after, W.after + 1, this.since)) * smooth(W.least, 2 * W.least, st.amp) * smooth(-24, -14, o.r) * smooth(W.behind, W.behind - 10, o.r) * smooth(-W.past, 10 - W.past, st.near) * smooth(W.near, W.near - 20, st.near) * smooth(20, 50, more) * (1 - this.low * smooth(-2, -6, o.r)); let wish = 0, suck = 0;
    if (drawn > 0 && !(meets && this.met < O.bankFor)) {
      const soon = lerp(W.soon, W.time, smooth(-6, 10, o.r)), out = (18 - st.near) / soon + Math.abs(right0 ? st.brk!.vr : st.brk!.vl) * smooth(W.near, 40, st.near), down = Math.max(0, o.r + 6) / soon + 7, goal = Math.atan2(-down, st.side * out), now = Math.atan2(dot(this.nose, es), along), e = Math.atan2(Math.sin(goal - now), Math.cos(goal - now)), bank = clamp(1.5 * e, -1, 1) * W.bank * drawn * smooth(W.away * RAD, W.cone * RAD, Math.abs(e)) * (1 - this.onFace * smooth(0.4, 0.55, st.amp) * smooth(W.curl + 8, W.curl, st.near));
      if (this.lean * bank > -0.2 * W.bank) rate += bank; const goes = drawn * smooth(W.cone * RAD, 0.5 * W.cone * RAD, Math.abs(e)); wish = Math.min(W.most, Math.hypot(out, down) - O.cruise) * goes * smooth(-10, -4, o.r); suck = W.suck * goes * smooth(-4, 6, o.r);
    }
    // the first seconds on a wave: its hollow foot banks her round toward the open side, unless she leans the other way or goes out to sea through it low. Low with the nose anywhere else is somebody who pushes at the right moment. The still end of a one-sided reef does not
    if (meets && this.met < O.bankFor && !this.homeward) {
      const goal = Math.atan2(-0.5, st.side), now = Math.atan2(dot(this.nose, es), along), e = Math.atan2(Math.sin(goal - now), Math.cos(goal - now)), bank = clamp(2 * e, -1, 1) * O.bank * smooth(0.28, 0.45, st.amp) * smooth(-24, -14, o.r); // counted from the wave's line, positive out to sea, which is a turn to the right
      if (this.lean * bank > -0.2 * O.bank && (this.low < 0.5 || (dive > 0 && Math.abs(e) > O.bankLow))) rate += bank;
    }
    // nobody steers and there is rock ahead: the backwash turns her along the shore, long before it is near
    const shore = this.rockAt; if (this.still > 0.1 && shore.d < O.shy && this.onFace < 0.5 && !this.landing) { const into = -(this.nose.x * shore.x + this.nose.z * shore.z), side = right.x * shore.x + right.z * shore.z; if (into > -0.1) rate += (side >= 0 ? 1 : -1) * Math.min(1, 2 * (into + 0.1)) * 1.6 * smooth(O.shy, O.shy * 0.5, shore.d); }
    // sand, or a jetty, turns her along it, whatever she steers: the way she leans, or the shorter one
    if (shore.soft && shore.d < K.soft.reach) { const into = -(this.nose.x * shore.x + this.nose.z * shore.z), side = right.x * shore.x + right.z * shore.z; if (into < -0.1) this.coast = 0; else { if (this.coast === 0) this.coast = Math.abs(side) < 0.5 && Math.abs(this.lean) > 0.1 ? Math.sign(this.lean) : side >= 0 ? 1 : -1; rate = lerp(rate, this.coast * Math.min(1, 2 * (into + 0.1)) * K.soft.turn, smooth(K.soft.reach, 0.6 * K.soft.reach, shore.d)); } } else this.coast = 0;
    this.turn = damp(this.turn, rate, K.turnFollow, h); this.set(this.nose, unit(lay(mad(this.nose, right, this.turn * h), n))); const r = cross(this.nose, n);
    // the water's pull along the board and across it
    const breaking = smooth(0.15, 0.6, st.amp) * smooth(-13, -8, o.r) * smooth(11, 5, o.r), stalling = this.low * (Math.abs(want.lean) < 0.25 ? 1 : 0) * breaking * (st.hollow > 0.3 || st.near > 2 ? 1 : 0); this.stallP = stalling;
    const out = dot(this.nose, es) > K.duck.out, through = clamp01(this.ducking / 0.3), /* she goes out through white water: under it when she is low, over it when she stands */ wades = this.foam > 0.3 && out, deep = st.near < 2 ? clamp((st.near - K.coverAt) / 3, -0.65, 1) : 1, foamy = this.foam, k = lerp(K.kFlat, K.kFace * o.big ** -K.kBig, breaking) * board.drag * (1 + (K.stall - 1) * stalling * deep) * (this.floating > 0 ? 0.5 : 1) * lerp(1, K.tubeDrag, this.cover * (1 - this.low));
    let fwd = dot(this.u, this.nose); const ur0 = dot(this.u, r); let across = ur0 * Math.exp(-K.grip * h); const whole = Math.hypot(fwd, ur0); fwd = lerp(fwd, Math.sqrt(Math.max(0, whole * whole - across * across)) * Math.sign(fwd || 1), K.keep);
    across -= G * r.y * h; fwd -= G * this.nose.y * h * (1 - through); fwd -= k * Math.abs(fwd) * fwd * h; if (foamy > 0.5 && fwd > K.foamSpeed) fwd = damp(fwd, K.foamSpeed, 3 * foamy * (1 - through), h);
    // she glides a little faster than the swell runs, so no wave slips away under her; near rock she slows down
    const floor = Math.max(0, wish) + lerp(lerp(O.cruise, K.floorSpeed, Math.max(this.onFace, smooth(40, 25, this.rockAt.d))), K.ripFloor, withRip) + (K.duck.speed - K.floorSpeed) * through * this.onFace; if (fwd < floor) fwd += Math.min(lerp(this.rising || wades ? K.sit.push + Math.max(0, G * this.nose.y) : wish > 0 ? W.push : K.floorPush, K.ripPush, withRip) * h, floor - fwd); else this.rising = false; if (this.boost > 0) fwd += this.boost * h;
    if (this.left > 0) { const q = Math.min(this.left, (this.won * h) / K.surgeTime); fwd += q; this.left -= q; }
    // rock pushes away before it is touched
    const rock = this.rockAt; this.around.rock(o.p.x, o.p.z, rock); let u = mad(mad(v3(), this.nose, fwd), r, across);
    if (rock.soft) { const into = -(u.x * rock.x + u.z * rock.z); if (into > 0) u = mad(u, v3(rock.x, 0, rock.z), into * (1 - Math.exp(-K.soft.brake * smooth(K.soft.reach, K.soft.least, rock.d) * h))); } // it takes the speed she runs at it with, and nothing else
    else if (rock.d < 4) { const a = 12 * (1 - clamp01(rock.d / 4)); u = mad(u, v3(rock.x, 0, rock.z), a * h); const into = -(this.v.x * rock.x + this.v.z * rock.z); if (rock.d < 0.4 && into > 0) { if (into > 6 && this.falls) { this.fall(); this.x += rock.x * 10; o.z += rock.z * 10; return; } u = mad(u, v3(rock.x, 0, rock.z), into); /* what ran into the rock is gone */ } const away = v3(rock.x, 0, rock.z), turnTo = dot(cross(this.nose, n), away); this.turn += turnTo * a * 0.12 * h * 10; }
    const whole1 = rock.d < (rock.soft ? K.soft.reach : 4) ? Math.hypot(dot(u, this.nose), dot(u, r)) : Math.hypot(fwd, across), left = K.back.pull * smooth(K.back.after, K.back.after + 1, this.behind), drift = v3(pull.x - es.x * suck, 0, pull.z - K.foamPush * foamy * (1 - through) - es.z * suck + left);
    this.pre = { zr: o.z, p0: v3(o.p.x, o.p.y, o.p.z), u, along: fwd, across, whole: whole1, drift, ur0 };
  }

  /** How fast she turns toward the next wave, rad/s. Asked for once a second: the answer costs a walk through the reefs. */
  private comeRound(h: number): number {
    const R = K.round, { p, nose, meets } = this; if ((this.asks -= h) <= 0) { this.asks = 1; this.coming = this.around.next?.(p.x, p.z, Math.max(0, R.calm - this.since), meets) ?? false; } if (!this.coming) return 0;
    const a = Math.atan2(meets.z - p.z, meets.x - p.x) - Math.atan2(nose.z, nose.x), e = Math.atan2(Math.sin(a), Math.cos(a)); return clamp(1.5 * e, -R.turn, R.turn) * smooth(R.wait, R.wait + R.ease, this.since);
  }
  private move(h: number, want: Hands): void {
    const pre = this.pre; if (!pre || this.mode !== 'ride') return; const sea = this.around.sea, o = this.o, u = pre.u;
    // the same drop of water after the step: where the sea has carried it
    const m0 = o.m, s1 = sea.behind(pre.zr, sea.shape(this.x, this.line, o.sh)); sea.at(this.x, this.line, s1, o);
    // and the board's own way over it, in metres of water at rest
    const a = dot(o.ex, o.ex), b = dot(o.ex, o.es), c = dot(o.es, o.es), g = dot(u, o.ex) * h, q = dot(u, o.es) * h, D = a * c - b * b || 1e-6; const before = o.big > 1 ? sea.sOf(this.rWas, o.st, o.sh) : this.s, sNew = s1 + (a * q - b * g) / D + ((pre.drift.z - this.slides) * h) / (o.sh.b || 1), was = this.s, at = (r: number): number => sea.sOf(r, o.st, o.sh);
    this.x += (g * c - q * b) / D + pre.drift.x * h; this.s = sNew; const st = o.st, folded = st.hollow > 0.3 && st.phase > 1.9 && st.phase < 4.5 && st.amp > 0.35;
    if (folded && this.rWas > 7.35 && sNew <= at(7.35)) { this.s = at(7.4); this.leave(Math.min(0.5, this.v.y), 'launch', true); return; } // rode off the edge of the lip
    if (folded && this.rWas < 5 && this.s > at(0.4)) this.s = Math.min(before, sNew, Math.max(at(0.4), before - 3 * h)); // the ceiling of the tube is not a road
    this.wrap(); sea.at(this.x, this.line, this.s, o); this.rWas = o.r; const up1 = Math.abs(this.s - was) > HALF ? this.sdot : (o.m - m0) / h; this.sdot = damp(this.sdot, up1, 20, h); this.flow = damp(this.flow, up1 + pre.along * Math.sin(this.dive), 6, h);
    { const { x, y, z } = o.p, aside = this.slip(h); if (this.clear() || aside) { pre.p0.x += o.p.x - x; pre.p0.y += o.p.y - y; pre.p0.z += o.p.z - z; } } // set aside, not thrown: it is no speed and no load
    const n = o.n, v = v3((o.p.x - pre.p0.x) / h, (o.p.y - pre.p0.y) / h, (o.p.z - pre.p0.z) / h), whole = pre.whole, flat = unit(lay(u, n)); this.u = mad(v3(), flat, whole); this.speed = whole; this.set(this.nose, unit(lay(this.nose, n))); this.set(this.up, n);
    // what the water pushes with
    const acc = v3((v.x - this.v.x) / h, (v.y - this.v.y) / h, (v.z - this.v.z) / h); this.n = damp(this.n, clamp(dot(acc, n) + G * n.y, -20, 60), 25, h); const sideways = (pre.ur0 - pre.across) / h; this.set(this.v, v); this.set(this.p, o.p);
    this.load = damp(this.load, Math.hypot(Math.max(0, this.n), sideways) / G, 20, h); const fade = (p: number, sec: number): number => Math.max(this.load, p - (h / sec) * Math.max(0.4, p - this.load)); this.peak = fade(this.peak, K.loadMemory); this.peakOpen = fade(this.peakOpen, 1);
    this.rail = damp(this.rail, clamp01(Math.abs(sideways) / (2.3 * G)), 16, h); if (this.rail > 0.05) this.railSide = sideways > 0 ? 1 : -1;
    const { es } = this.frame(); this.climb = dot(v, es) + CELERITY * es.z; const up = dot(this.nose, es); this.topT = this.climb > 1 ? Math.max(0, (6 - o.r) / Math.max(1, this.sdot)) : 9;
    this.roof = n.y < K.roof.over && st.amp > 0.35 ? this.roof + h : 0; if (this.falls && this.ducking === 0 && this.roof > (this.climbs ? K.roof.hold : K.roof.most)) { this.fall(); return; }
    this.special(h, want, up);
  }

  /** Lip, foam, tube, falls. */
  private special(h: number, want: Hands, up: number): void {
    const { o } = this, st = o.st, breaking = st.amp > 0.35, away = Math.abs(want.lean) > 0.3 && Math.sign(want.lean) !== Math.sign(dot(cross(this.nose, o.n), o.es)); this.d = st.d; this.side = st.side;
    const inside = breaking && st.hollow > 0.45 && st.phase > 2 && st.phase < 4.55 && o.r < 1 && o.r > -9.5 && st.near < 0.5, covered = inside && st.near < -1; this.cover = damp(this.cover, covered ? 1 : 0, covered ? 6 : 9, h);
    if (covered !== this.inTube) { this.inTube = covered; this.widest = 0; this.on(covered ? 'tubeIn' : 'tubeOut', st.d); } if (covered) this.widest = Math.max(this.widest, st.hollow);
    const broken = breaking && !inside && (o.white > 0.5 || (st.near < -14 && o.r < 12 && o.r > -14)); this.foam = damp(this.foam, broken ? 1 : 0, broken ? 8 : 4, h);
    if (broken && up > K.duck.out && this.low > 0.5 && (st.hollow < 0.45 || st.phase > 4.55)) { if (this.ducking === 0) { this.u = mad(v3(), this.u, K.duck.keep); this.on('duck', 0); } this.ducking = 0.8; } // low, and heading out: under the white water, not back to the beach with it. Where a lip still falls ahead of her, that comes first
    this.boost = covered && (st.near < K.blastAt || st.hollow < this.widest * K.spitAt) ? K.blast : 0; // from deep inside, or when the hollow part ends, the wave breathes her out
    // leaving at the top
    if (breaking && o.r > 0.3 && o.r < 4 && up > 0.15 && !away && st.near > -1 && this.floating === 0 && this.roof === 0) {
      if (this.climb >= K.launchClimb && o.r > 0.4 && (st.phase > 0.6 || Math.abs(st.near) < K.launchNear)) { /* a swell that does not break is ridden over, it throws nobody back */ const vy = Math.min(K.launchMax, K.launchBase + K.launchGain * (this.climb - K.launchClimb)); this.leave(vy, 'launch'); return; }
      if (st.near < 3 && st.hollow < 0.45) { this.floating = 1e-3; this.on('floater', 0); }
    }
    if (this.floating > 0) { this.floating += h; if (this.floating > K.floaterTime + 0.9 || o.r < -1.5 || !breaking) { if (o.r < 1) this.drop(3); this.floating = 0; } else if (away && this.floating < K.floaterTime) this.floating = K.floaterTime; }
    // the lip on her head, the tube falling in
    if (this.ducking > 0) this.ducking = Math.max(0, this.ducking - h * (this.low > 0.5 && breaking ? 0.25 : 1)); // as long as she stays low it lasts until she is through
    if (breaking && st.hollow > 0.45 && st.phase > 2.2 && this.falls) {
      const lip = this.lip, sea = this.around.sea; sea.atLip(this.x, this.line, lip); const zd = lip.p.z - this.p.z, yd = lip.p.y - this.p.y, hit = Math.abs(zd) < 0.45 && yd > -0.2 && yd < 1.3 && o.r < 2 && !(this.inTube && o.r < K.lipAt); // under the roof only climbing into it hurts: when the hollow part ends, the lip comes down behind her
      if (hit) { if (dot(this.nose, v3(0, 0, 1)) > 0.3 && this.low > 0.5) { if (this.ducking === 0) { this.ducking = 0.8; this.u = mad(v3(), this.u, 0.7); this.on('duck', 0); } } else if (this.ducking === 0) this.fall(); }
      else if (this.inTube && st.near < K.closeAt && this.ducking === 0) this.fall();
    }
    if (this.n < -1.5 && !breaking) { this.sepT += h; if (this.sepT > 0.04 && this.v.y > 1.2) { this.sepT = 0; this.leave(this.v.y, 'pop'); } } else this.sepT = 0;
  }
  private rWas = 0; /** Under the roof: she steers further up it, and how fast she slides down it, metres a second. */ private climbs = false; private slides = 0; /** Seconds on the back of a giant without coming nearer to its crest, and how near she has come. */ private behind = 0; private gained = 99; /** Which way round a sandy shore turns her, 0 away from one. */ private coast = 0; private readonly lip = spot(); /** The most hollow this tube has been. */ private widest = 0;
  /** A hard touchdown can be stood up into. */
  private drop(impact: number): void { this.impact = impact; this.peak = Math.max(this.peak, 1 + 0.28 * impact); this.load = Math.max(this.load, 1 + 0.2 * impact); this.slope = Math.max(this.slope, 0.3); this.on('land', impact); }
  private wrap(): void { while (this.s > HALF) { this.s -= GAP; this.line++; } while (this.s < -HALF) { this.s += GAP; this.line--; } }
  private nudge(dz: number): void { this.s += dz; this.wrap(); }
  /** Never closer to rock than this, however she came there. True when she had to be set aside. */
  private clear(): boolean {
    const { o, rockAt: r } = this; let moved = false;
    for (let i = 0; i < 3; i++) { this.around.rock(o.p.x, o.p.z, r); const d = (r.soft ? K.soft.least : K.rockLeast) - r.d; if (d <= 0) break; this.x += r.x * d; this.nudge(r.z * d); this.around.sea.at(this.x, this.line, this.s, o); moved = true; }
    return moved;
  }

  /** What floats pushes her aside, early and softly: she slips past it at the speed she has. */
  private slip(h: number): boolean {
    const { o, v, to } = this, B = K.float, q = this.around.float?.(o.p.x, o.p.z, B.ahead, to); if (!q) { this.touched = null; return false; }
    const V = Math.hypot(v.x, v.z); if (V < 1) return false; const wx = v.x / V, wz = v.z / V, ahead = to.x * wx + to.z * wz, side = to.z * wx - to.x * wz, R = q.r + B.wide, want = R * smooth(R + B.ahead, 0.5 * R, Math.abs(ahead)); // `side`: how far right of her way it lies
    if (Math.hypot(ahead, side) < R + 0.3 && this.touched !== q) { this.touched = q; q.hit = clamp01(V / 12); q.hx = to.x / (R + 0.3); q.hz = to.z / (R + 0.3); }
    const d = Math.min(want - Math.abs(side), B.fast * h) * (side > 0 ? 1 : -1); if (want <= Math.abs(side)) return false; this.x += wz * d; this.nudge(-wx * d); this.around.sea.at(this.x, this.line, this.s, o); return true;
  }
  private readonly to = { x: 0, z: 0 }; private touched: Float | null = null;

  // --- sitting ----------------------------------------------------------------------------------------------------------

  /** Who asks nothing of her for a while gets the evening to look at; whoever asks again finds her on her feet. */
  private rest(h: number, asked: boolean): void {
    const S = K.sit, { p, u, v } = this, was = this.resting; this.quiet = asked || !this.rests ? 0 : this.taken && !was ? this.quiet : this.quiet + h; if (this.quiet <= h || this.mode !== 'ride') this.set(this.meant, this.nose); this.since = this.carried ? 0 : this.since + h; if (this.carried) { this.own = !this.rests; this.asks = 0; this.rode = this.o.st.brk; } else if (this.still === 0 && Math.abs(this.lean) > S.aim) this.own = true;
    this.resting = this.rests && this.mode === 'ride' && this.quiet >= S.after && this.since >= S.free && (was || (this.cover < 0.1 && this.floating === 0 && this.ducking === 0)); if (was && !this.resting) this.rising = true; if (this.resting) this.aimed = this.own = false; /* who has sat down follows no way of her own any more: the board may come round to the wave she is told of */ else if (asked && this.sitting === 0 && Math.abs(this.lean) > S.aim) this.aimed = true;
    if (this.resting && !this.adrift) { this.adrift = true; this.speed = len(u); this.swept.x = v.x - u.x; this.swept.z = v.z - u.z; this.x = p.x; this.anchor(p.z); }
    this.sitting = approach(this.sitting, this.resting && this.speed <= S.below ? 1 : 0, h / S.pose);
  }
  /** From here on `x`, `line` and `s` name a place in the world and no longer a drop of water. */
  private anchor(z: number): void { const { sea } = this.around, sh = this.lip.sh; this.line = sea.lineOf(this.x, z); this.s = sea.behind(z, sea.shape(this.x, this.line, sh)); this.wrap(); }
  /** The board runs out and the sea goes by. Swell and white water lift her where she is; no slope pushes her, and a falling lip goes over her as it does when she ducks. */
  private sit(h: number, advance: () => void): void {
    const { o, p, v, nose, swept } = this, S = K.sit, { sea } = this.around, sh = sea.shape(this.x, this.line, this.lip.sh), V = this.speed = this.resting ? Math.max(0, this.speed - (this.since > S.breath ? S.slow * h : 0)) : Math.max(this.speed, Math.min(K.floorSpeed, this.speed + S.push * h));
    this.turn = damp(this.turn, this.resting ? 0 : this.lean * this.quick * Math.min(K.turnMax, (G * K.turnStand * K.boards[this.kind].turn) / Math.max(V, 5)), K.turnFollow, h); const a = Math.atan2(nose.z, nose.x) + this.turn * h, way = v3(Math.cos(a), 0, Math.sin(a));
    swept.x = damp(swept.x, 0, S.calm, h); swept.z = damp(swept.z, 0, S.calm, h); const go = mad(swept, way, V), z = sh.c + this.s * (sh.b + sh.a * this.s); this.keepOff(go); this.x += go.x * h; // the last wave, or a rip, lets go of her
    advance(); this.anchor(z + go.z * h); p.x = this.x; p.z = z + go.z * h; const gap = sea.heightAt(p.x, p.z, o) - p.y, most = lerp(Math.min(S.quick, S.swell + S.ease * Math.abs(gap)), S.rise + S.lift * Math.abs(gap), smooth(0.2, 0.45, o.st.hollow)) * h, up = clamp(gap, -most, most), k = smooth(0.2, 1, Math.abs(gap)); p.y += up; v.x = go.x; v.y = up / h; v.z = go.z;
    this.set(this.up, unit(mad(this.up, unit(mad(mad(v3(), o.n, 1 - k), v3(0, 1, 0), k)), h * 8))); way.y = -(way.x * this.up.x + way.z * this.up.z) / Math.max(0.2, this.up.y); this.set(nose, unit(way)); this.u = mad(v3(), nose, V); // straight on over the hills: laid flat on them, every slope would turn her a little
    this.n = G; this.peak = this.peakOpen = 1; this.charge = this.left = this.slope = this.sdot = this.climb = this.dive = 0; this.load = damp(this.load, 1, 6, h); this.rail = damp(this.rail, 0, 6, h); this.foam = damp(this.foam, 0, 4, h); this.cover = damp(this.cover, 0, 9, h); this.topT = 9;
    if (!this.resting && Math.abs(gap) < S.near) { this.adrift = false; this.x = o.x; this.line = o.line; this.s = o.s; const w = this.water(h); v.x += w.x; v.y = w.y + this.u.y; v.z += w.z; } // up, and the water is hers again
    const st = o.st; st.amp = st.phase = st.hollow = 0; st.d = 999; st.brk = null; // no wave has her: clock, lens, sound and animals see open water
  }
  /** Rock and shallow water stop her before she is there, and take her a little way off. */
  private keepOff(go: Vec3): void {
    const { around, rockAt: r } = this, S = K.sit, { x, z } = this.p, off = (ox: number, oz: number, near: number): void => { const k = near * (Math.max(0, -(go.x * ox + go.z * oz)) + S.off); go.x += ox * k; go.z += oz * k; };
    around.rock(x, z, r); if (r.d < S.rock) off(r.x, r.z, smooth(S.rock, S.rock / 2, r.d)); const q = around.float?.(x, z, 3, this.to); if (q) { const l = Math.hypot(this.to.x, this.to.z) || 1; off(-this.to.x / l, -this.to.z / l, 4 * smooth(3, 1, l - q.r)); } /* a boat goes its way, she makes room */ if (!around.land) return;
    const deep = -around.land(x, z); if (deep > S.deep * 2) return; const gx = around.land(x - 2, z) - around.land(x + 2, z), gz = around.land(x, z - 2) - around.land(x, z + 2), l = Math.hypot(gx, gz); if (l > 1e-3) off(gx / l, gz / l, smooth(S.deep * 2, S.deep, deep));
  }

  // --- in the air -------------------------------------------------------------------------------------------------------

  private leave(vy: number, why: 'launch' | 'pop', edge = false): void {
    const sea = this.around.sea, st = this.o.st, top = 2.2 * st.amp; this.mode = 'air'; this.roof = this.airTime = this.spun = this.flip = this.flipping = this.spin = this.floating = 0; this.v.y = vy;
    if (why === 'launch' && !edge) { const T = (vy + Math.sqrt(vy * vy + 2 * G * top)) / G, x = this.x + this.v.x * 0.95 * T; this.v.x *= 0.95; this.v.z = (sea.crestZ(this.line, x) - 1.6 * st.amp - CELERITY * T - this.p.z) / T; this.airLeft = T; } else this.airLeft = (vy + Math.sqrt(Math.max(0, vy * vy) + 2 * G * (edge ? 4 : 1))) / G;
    if (this.inTube) { this.inTube = false; this.on('tubeOut', 0); } this.on(why, vy);
  }
  private fly(h: number, want: Hands, lowNow: boolean): void {
    this.airTime += h; this.airLeft = Math.max(0, this.airLeft - h); this.v.y -= G * h; this.p.x += this.v.x * h; this.p.y += this.v.y * h; this.p.z += this.v.z * h;
    const wall = this.rockAt; this.around.rock(this.p.x, this.p.z, wall); const least = wall.soft ? K.soft.least : K.rockLeast; if (wall.d < least) { const d = least - wall.d, into = Math.max(0, -(this.v.x * wall.x + this.v.z * wall.z)); this.p.x += wall.x * d; this.p.z += wall.z * d; this.v.x += wall.x * into; this.v.z += wall.z * into; } // a cliff stops a leap too
    this.grab = damp(this.grab, lowNow ? 1 : 0, 9, h); this.charge = lowNow ? Math.min(1, this.charge + h / K.chargeTime) : this.charge;
    if (want.flip && !this.flipping && this.airLeft > 0.8) { this.flipping = want.flip; this.on('flip', want.flip); }
    if (this.flipping && Math.abs(this.flip) < Math.PI * 2) { const f = Math.abs(this.flip) / (Math.PI * 2); this.flip += this.flipping * ((Math.PI * 2) / K.flipTime) * (0.55 + 1.35 * Math.sin(Math.PI * clamp01(f + 0.04))) * 0.74 * h; if (Math.abs(this.flip) >= Math.PI * 2) { this.flip = 0; this.flipping = 0; } }
    this.spin = damp(this.spin, K.spin * this.lean * K.boards[this.kind].spin * (1 + (K.grabSpin - 1) * this.grab), K.spinFollow, h); let turn = this.spin * h;
    if (this.airLeft < 0.3) { const e = this.off(); turn += clamp(e.err, -50 * RAD, 50 * RAD) * Math.min(1, h / Math.max(h, this.airLeft)) * 0.9; }
    this.spun += turn; const c = Math.cos(turn), s = Math.sin(turn), nx = this.nose.x * c - this.nose.z * s, nz = this.nose.x * s + this.nose.z * c, flat = Math.hypot(nx, nz) || 1, pitch = damp(this.nose.y, clamp(this.v.y * 0.035, -0.4, 0.45), 3, h), r = Math.sqrt(Math.max(0.05, 1 - pitch * pitch)); this.nose.x = (nx / flat) * r; this.nose.z = (nz / flat) * r; this.nose.y = pitch;
    const bank = this.lean * 0.35, side = unit(cross(this.nose, v3(0, 1, 0))), level = unit(cross(side, this.nose)), up = unit(mad(level, side, bank)); this.up.x = damp(this.up.x, up.x, 5, h); this.up.y = damp(this.up.y, up.y, 5, h); this.up.z = damp(this.up.z, up.z, 5, h); this.set(this.up, unit(this.up));
  }
  /** How far the board points off its way, turning positive to the right; `tail` when tail first is nearer. */
  private off(): { err: number; tail: boolean } { const a = Math.atan2(this.v.z, this.v.x) - Math.atan2(this.nose.z, this.nose.x); let e = Math.atan2(Math.sin(a), Math.cos(a)); const tail = Math.abs(e) > Math.PI / 2; if (tail) e -= Math.sign(e) * Math.PI; return { err: e, tail }; }
  /** How the drop of water under her moves by itself, m/s. */
  private water(h: number): Vec3 { const { o } = this, { sea } = this.around, p = v3(), q = v3(); sea.point(o.x, o.z, p); sea.t += h; sea.point(o.x, o.z, q); sea.t -= h; return v3((q.x - p.x) / h, (q.y - p.y) / h, (q.z - p.z) / h); }
  private come(h: number): void {
    const sea = this.around.sea, o = this.o, y = sea.heightAt(this.p.x, this.p.z, o), within = y - this.p.y > K.landReach, out = within ? sea.nearest(this.p.x, this.p.y, this.p.z, o) : this.p.y - y; this.x = o.x; this.line = o.line; this.s = o.s; this.rWas = o.r; if (out > 0 || this.airTime < 0.1 || (within && o.n.y < 0)) return; // the water over her is the lip: inside the curl and before the face she comes down on what is nearest, never on the ceiling
    const w = this.water(h), rel = mad(this.v, w, -1), impact = Math.max(0, -dot(rel, o.n)), slide = lay(rel, o.n), { err, tail } = this.off(), deg = Math.abs(err) / RAD;
    if (tail) { this.nose.x *= -1; this.nose.y *= -1; this.nose.z *= -1; this.revert = Math.PI * (this.spin >= 0 ? 1 : -1); } if (deg > 60) this.sore = 0.5;
    const V = clamp(len(slide) * (1 - 0.4 * smooth(30, 90, deg)), K.floorSpeed, K.landMax); this.mode = 'ride'; this.set(this.nose, unit(lay(mad(unit(slide), this.nose, 0.6), o.n))); this.u = mad(v3(), unit(mad(unit(slide), this.nose, 1)), V); this.speed = V; this.set(this.p, o.p); this.set(this.up, o.n); this.set(this.v, mad(w, this.u, 1)); this.n = G; this.flip = this.flipping = this.grab = 0; this.turn = 0; this.sdot = 0; this.topT = 9; this.airLeft = 0; this.drop(impact);
  }

  // --- the soft fall ----------------------------------------------------------------------------------------------------

  private fall(): void { if (this.mode === 'under') return; this.mode = 'under'; this.under = 0; this.pre = null; this.charge = this.left = this.boost = this.floating = this.roof = 0; if (this.inTube) { this.inTube = false; } this.cover = 0; this.on('fall', this.speed); }
  private sink(h: number, advance: () => void): void {
    const sea = this.around.sea, o = this.o, was = this.under; this.under += h; const z = o.z + (this.under < 1.2 ? -1.5 * h : 0); advance(); this.line = sea.lineOf(this.x, z); this.s = sea.behind(z, sea.shape(this.x, this.line, o.sh)); this.wrap(); sea.at(this.x, this.line, this.s, o); this.rWas = o.r; const set = this.clear() || was === 0; // put aside, not thrown: no speed comes of it
    const px = this.p.x, py = this.p.y, pz = this.p.z; this.set(this.p, o.p); if (!set) { this.v.x = (this.p.x - px) / h; this.v.y = (this.p.y - py) / h; this.v.z = (this.p.z - pz) / h; } this.set(this.up, unit(mad(this.up, o.n, h * 4))); this.speed = 0; this.load = 1; this.rail = 0; this.foam = 0; this.d = o.st.d;
    if (was < 1.6 && this.under >= 1.6) this.on('hat', 0); if (this.under < K.fallTime) return;
    const rock = this.rockAt; this.around.rock(this.p.x, this.p.z, rock); let f = v3(this.nose.x, 0, this.nose.z); if (rock.d < 40 && f.x * rock.x + f.z * rock.z < 0) f = v3(rock.x, 0, rock.z); this.mode = 'ride'; this.set(this.nose, unit(lay(unit(f), o.n))); this.u = mad(v3(), this.nose, K.fallSpeed); this.speed = K.fallSpeed; this.set(this.up, o.n); this.n = G; this.peak = this.peakOpen = 1; this.turn = this.sdot = 0; this.under = 0; this.topT = 9; this.on('up', 0);
  }

  /** Turns her and her way by `a` radians, positive to the right: the wash does that along a beach. */
  veer(a: number): void { const c = Math.cos(a), s = Math.sin(a); for (const q of [this.nose, this.u]) { const { x, z } = q; q.x = x * c - z * s; q.z = x * s + z * c; } }
  /** Tells the wave who rides it, so its curl waits a little. */
  private read(): void { const st = this.o.st; this.d = st.d; this.side = st.side; if (this.mode !== 'ride') this.foam = damp(this.foam, 0, 4, 1 / 120); }
  /** Is she on the face of a breaking wave, and where she would like the curl to be. */
  get wants(): { riding: boolean; comfort: number } { return { riding: this.mode !== 'under' && this.o.st.amp > 0.3 && this.o.r > -16 && this.o.r < Math.min(8, S_BACK), comfort: (this.stallP > 0.3 || (this.cover > 0.4 && this.low > 0.5) ? K.coverAt : 8) * this.o.big }; }
}
