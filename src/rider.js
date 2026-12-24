// THE RIDER - rail, gravity and flow on the wave surface.
// ---------------------------------------------------------------------------
// Steering picks a target heading in the plane of the face:
//   steer +1 (right) = nose up toward the lip, -1 (left) = nose down / cutback,
//   0 = trim down the line. The board carves there with a limited turn rate, so
//   every input becomes an arc.
// Hold = compress. Heavier on the way down, lighter once you release: hold down
// the face, let go as you climb. Near the lip the release becomes a pop.
// In the air: steer spins, pitch flips, hold grabs.
//
// Three rules keep it kind without taking the board away from you:
//   1. The wave breathes for you. Any input held forever becomes a rhythm, not a
//      dead end: right bounces off the lip, left swoops through the trough.
//   2. Energy arrives over time. Pumps, snaps and exits fill `boost`, which
//      drains into speed over ~0.15 s, so nothing ever pops.
//   3. Every air comes home, tangent to the face, like a skate transition.
import { clamp, sat, lerp, smooth, damp, wrapPi, v3, set3, copy3, dot3, len3, cross3, norm3, addScaled3, Spring } from './mathx.js';
import { Wave, U } from './wave.js';

const DEG = Math.PI / 180;
export const TUNE = {
  g: 9.8, gAir: 14.2, hang: 0.50,               // quick off the lip, slow over the top
  climb: 57, dive: 68, cut: 70,                 // degrees
  turn: 3.4, turnFast: 2.7, turnResp: 15, headGain: 7.0,
  grip: 9.5, carveKeep: 0.94,
  drive: 5.4, cruise: 15.0, dragL: 0.030, dragQ: 0.0056, vMax: 24, vMin: 8,
  climbHelp: 0.30, holdHeavy: 0.42, pumpBase: 0.5, pumpGain: 2.7, popGain: 1.7,
  boostRate: 8.5,
  spinRate: 6.7, flipRate: 6.6,
};
export const GRABS = ['Indy', 'Method', 'Mute', 'Stalefish'];
const PI = Math.PI, TAU = PI * 2;
const airG = (vy) => TUNE.gAir * lerp(TUNE.hang, 1, smooth(0.4, 7.0, Math.abs(vy)));   // light at the top of the arc

export class Rider {
  constructor(wave, bus) {
    this.wave = wave; this.bus = bus; this.s = Wave.newSample(); this.q = Wave.newSample();
    // --- kinematics
    this.mode = 'ride';           // 'ride' | 'air' | 'under'
    this.x = 0; this.u = U.MID;   // surface coordinates
    this.p = v3(); this.vel = v3(11, 0, 0); // world position / velocity (wave frame)
    this.va = 11; this.vb = 0;    // tangent velocity: along eX, along eU
    this.theta = 0; this.omega = 0; // heading in the face plane (0 down the line, + up), turn rate
    this.boost = 0;               // m/s still to be released along the heading
    // --- orientation for visuals
    this.fwd = v3(1, 0, 0); this.up = v3(0, 1, 0); this.right = v3(0, 0, 1);
    this.lean = 0;                // -1..1 rail pressure, + = turning up into the wave; leads the turn slightly
    this.steer = 0;               // what the hands ask for right now (sharpened), for shoulders and head
    this.rail = 0;                // 0..1 how long the rail has been sinking into this turn
    this.compress = 0;            // 0 tall .. 1 deep crouch (spring driven, may overshoot)
    this.crouch = new Spring(0.25, 190, 17);
    this.load = 1;                // g-force through the board, smoothed
    this.revert = 0;              // leftover yaw being slid out after a backwards landing
    // --- feel state read by fx/audio/camera
    this.speed = 11; this.slip = 0; this.carve = 0; // carve: signed lateral accel /g
    this.spray = 0;               // 0..1 how much water the rail throws now
    this.charge = 0; this.holding = false; this.pop = 0; this.popT = 9;
    this.tube = 0; this.tubeT = 0; this.tubeDeep = 0; this.inTube = false; this.d = 10; this.foam = 0;
    this.pull = 0;                // 0..1 set by the director while a barrel is throwing: launches wait
    this.drive = 0;               // 0..1 recent pumping, lets you drive out of a tube
    this.floatT = 0;
    // --- air
    this.airT = 0; this.airEta = 1; this.airPeak = 0; this.spin = 0; this.spinV = 0; this.flip = 0; this.flipV = 0;
    this.grab = 0; this.grabKind = 0; this.grabT = 0; this.y0 = 0; this.nLaunch = v3(0, 1, 0); this.nLand = v3(0, 1, 0); this.airDir = v3(1, 0, 0);
    this.underT = 0; this.sinceLand = 9; this.landQ = 1; this.sinceLaunch = 9; this.t = 0; this.snapT = 9; this.dist = 0;
    // --- private
    this._n = v3(); this._D = v3(); this._off = v3(); this._lp = v3(); this._gate = v3(); this._f = v3(); this._u = v3(); this._sf = 0; this._dive = 1; this._lipTired = 0; this._bank = 0; this._soft = 0; this._pumpAt = -9; this._back = 0; this._leftT = 0; this._heavy = 0; this._want = 0; this._reb = 0; this._round = false; this._sink = 0; this._spit = 0; this._up = 9; this._level = 0;
    this.reset(0, U.MID);
  }
  reset(x, u, v = 11, theta = -0.15) {
    this.mode = 'ride'; this.x = x; this.u = u; this.va = v * Math.cos(theta); this.vb = v * Math.sin(theta); this.theta = theta; this.omega = 0;
    this.revert = 0; this.spin = this.flip = this.spinV = this.flipV = 0; this.grab = 0; this.charge = 0; this.inTube = false; this.tubeT = 0; this.boost = 0;
    this._dive = 1; this._lipTired = 0; this._bank = 0; set3(this._off, 0, 0, 0);
    this.wave.sample(x, u, this.s); copy3(this.p, this.s.p); this._setVel(); this._soft = 0; this._orient(1); return this;
  }
  _setVel() { const s = this.s; set3(this.vel, this.va * s.eX.x + this.vb * s.eU.x, this.va * s.eX.y + this.vb * s.eU.y, this.va * s.eX.z + this.vb * s.eU.z); }

  step(dt, input) {
    if (!(dt > 0)) return;   // the felt load divides by dt
    this.t += dt; this.sinceLand += dt; this.sinceLaunch += dt; this.popT += dt; this.snapT += dt;
    this._sharpen(dt, clamp(input.steer, -1, 1));
    if (this.mode === 'ride') this._ride(dt, input);
    else if (this.mode === 'air') this._air(dt, input);
    else this._under(dt, input);
    this.d = this.x - this.wave.peelX; this.speed = len3(this.vel); this.dist += Math.max(0, this.vel.x) * dt;
  }
  // Key smoothing makes arcs gentle but eats the first 80 ms. Leading the input
  // by its own rate of change gives the attack back without making it twitchy.
  _sharpen(dt, raw) {
    this._sf = damp(this._sf, raw, 13, dt); let s = clamp(raw + 2.1 * (raw - this._sf), -1, 1); if (s * raw <= 0) s = 0; this.steer = s;
  }

  // ------------------------------------------------------------------ riding
  _ride(dt, input) {
    const T = TUNE, w = this.wave, s = w.sample(this.x, this.u, this.s), d = s.d, u0 = this.u;
    copy3(this._n, s.n);
    const steer = this.steer, hold = !!input.hold;
    const c = Math.cos(this.theta), sn = Math.sin(this.theta);
    let vf = this.va * c + this.vb * sn, vs = -this.va * sn + this.vb * c;

    // --- hold / release
    if (hold) this.charge = Math.min(1, this.charge + dt / 0.45);
    else if (this.holding) this._release();
    if (!hold) this.charge = 0;
    this.holding = hold;

    // --- where are we on the wave
    const high = smooth(U.MID + 0.6, U.LIP - 0.4, u0), low = smooth(U.LOW + 0.3, U.TROUGH - 0.2, u0);
    const cover = w.cover(this.x), slot = Math.max(smooth(0.1, 0.55, cover), 0.75 * this.pull);
    const throwing = Math.max(smooth(0.35, 0.6, s.hollow) * smooth(6.5, 4.5, d), this.pull);
    const cap = lerp(U.LIP + 0.05, U.HIGH - 0.2, throwing);     // how high the board may go: a throwing lip leaves less room
    this._up = steer > 0.25 ? 0 : (this._up ?? 9) + dt;            // the lip only throws those who ask for it: right (or a pop) flies, hands off floats, left snaps
    const canLaunch = throwing < 0.4 && d > -5 && (this._up < 0.12 || hold || this.popT < 0.35);

    // --- steering: choose a target heading, carve toward it
    const wDes = this._line(dt, steer, vf, d, slot, cap, canLaunch, hold);
    // a turn gathers: the rail sinks in over the first quarter second, then bites
    const press = clamp(wDes / 3, -1, 1), same = press * this.omega > 0 && Math.abs(press) > 0.45;
    this.rail = damp(this.rail, same ? 1 : 0, same ? 5 : 9, dt);
    let wMax = lerp(T.turn, T.turnFast, smooth(9, 20, vf)) * (0.84 + 0.30 * this.rail) * (1 + 0.12 * this.charge) * lerp(0.46, 1, this._reb > 0 ? 1 : Math.max(Math.abs(steer), this._level || 0));  // hands off = glide
    if (this._reb > 0) wMax *= 1.8; else if (wDes < 0) wMax *= 1 + Math.max(0.80 * high, 0.45 * this._back);                       // whip off the top
    else wMax *= 1 + 0.28 * low * (1 + 0.8 * smooth(-0.9, -1.7, this.theta));                                 // drive through the bottom turn
    const want = this._want = clamp(wDes, -wMax, wMax); this.omega = damp(this.omega, want, T.turnResp + 7 * high * (wDes < 0 ? 1 : 0), dt);
    this.theta += this.omega * dt;

    // --- forces in the board frame
    const gk = T.g * (1 + T.holdHeavy * (hold ? 1 : 0) * (this.vb < 0 ? 1 : 0.35));
    let gU = -gk * s.eU.y; const gX = -gk * s.eX.y;
    // water moving up the face carries you; slow boards more than fast ones, so
    // everybody reaches the lip but speed still decides how high you leave it
    if (this.vb > 0) gU *= 1 - lerp(T.climbHelp + 0.3, 0, smooth(8.5, 14, vf));
    const pocket = smooth(34, 10, d) * 0.75 + 0.35, steep = smooth(0.05, 0.6, s.eU.y), stall = cover > 0.3 && hold ? 1 : 0;
    vf += (gX * c + gU * sn) * dt;
    vs += (-gX * sn + gU * c) * 0.16 * dt;
    vf += T.drive * pocket * (0.45 + 0.55 * steep) * Math.max(0, 1 - vf / T.cruise) * dt * (stall ? 0.2 : 1);
    vf += Math.max(0, T.vMin - vf) * 2.4 * dt;
    let drag = T.dragL * vf + T.dragQ * vf * vf + 2.0 * stall;
    if (u0 < U.TROUGH) drag += 1.1 * (U.TROUGH - u0);            // flats are slow
    vf -= drag * dt;
    const give = this.boost * (1 - Math.exp(-T.boostRate * dt)); this.boost -= give; vf = Math.min(vf + give, T.vMax);
    const sp = (this._spit || 0) * (1 - Math.exp(-3.6 * dt)); this._spit = (this._spit || 0) - sp; vf = Math.min(vf + sp, T.vMax);   // the tube breathes out and takes you with it: a longer, deeper ride leaves faster
    this.drive = damp(this.drive, 0, 0.9, dt);

    // --- rail grip: sideways motion bends into forward motion instead of dying.
    // Just after a snap the fins let go for a moment: the tail slides, then hooks.
    const vsPrev = vs; vs *= Math.exp(-T.grip * (1 - 0.45 * smooth(0.28, 0.05, this.snapT)) * dt);
    vf = Math.sqrt(Math.max(0, vf * vf + T.carveKeep * (vsPrev * vsPrev - vs * vs))) * Math.sign(vf || 1);

    // rotate back using the *old* heading: the heading moved ahead of the
    // velocity by omega*dt, which is what creates slip on the next step.
    this.va = vf * c - vs * sn; this.vb = vf * sn + vs * c;

    // --- water on the flats is sucked toward the wave
    const flats = smooth(U.TROUGH + 0.5, U.FLAT + 0.8, u0);
    const vb0 = this.vb; this.vb += flats * (w.flow * 1.1 - Math.min(vb0, w.flow)) * 0.9 * dt;
    if (vb0 < 0) this.va += 0.5 * (this.vb - vb0) * smooth(0.2, 1.5, this.omega) * smooth(-2.0, -1.0, this.theta);  // a carve keeps what the suck-back takes

    // --- foam: white water shoves you back out into the open face
    const inFoam = lerp(smooth(0, -5, d), smooth(-9.5, -14, d), smooth(0.35, 0.6, s.hollow));
    this.foam = damp(this.foam, inFoam, 6, dt);
    this.va += inFoam * 11 * dt;

    // --- the lip
    if (canLaunch && u0 > cap - 0.05 && this.vb > (hold || this.popT < 0.35 ? 2.0 : 2.7) && steer > -0.35) { this._launch(s); return this._air(dt, input); }
    this._lip(dt, u0, cap, canLaunch, steer);

    // --- advance over the surface
    const dx = this.va * s.eX.x * dt, D = this._D;
    set3(D, 0, (this.va * s.eX.y + this.vb * s.eU.y) * dt - s.Px.y * dx, (this.va * s.eX.z + this.vb * s.eU.z) * dt - s.Px.z * dx);
    this.x += dx; this.u = clamp(this.u + dot3(D, s.eU) / s.lu, U.FLAT, U.LIP + 0.35);
    w.sample(this.x, this.u, s); this._setVel();
    // whatever gap was left when the board touched down closes over a few frames
    const k = Math.exp(-15 * dt), o = this._off; o.x *= k; o.y *= k; o.z *= k; set3(this.p, s.p.x + o.x, s.p.y + o.y, s.p.z + o.z);

    // --- felt load (curvature + rail)
    const N = this._n, an = -((s.n.x - N.x) * this.vel.x + (s.n.y - N.y) * this.vel.y + (s.n.z - N.z) * this.vel.z) / dt;
    this.carve = damp(this.carve, this.omega * vf / 9.8, 16, dt);
    this.load = damp(this.load, clamp((an + 9.8 * s.n.y) / 9.8, -1, 5) + 0.35 * Math.abs(this.carve), 10, dt);
    this.slip = damp(this.slip, vs, 12, dt);
    this.lean = damp(this.lean, clamp(0.5 * press + this.carve / 4.4, -1, 1), 13, dt);   // the body goes first, the board follows
    this.spray = damp(this.spray, sat((Math.abs(this.carve) - 0.75) / 2.2) * smooth(6, 12, vf), 16, dt);
    this.revert = damp(this.revert, 0, 4.2, dt);
    this.compress = clamp(this.crouch.step(dt, clamp(0.22 + 0.62 * (hold ? 1 : 0) + 0.10 * (this.load - 1) + 0.34 * this.tube + 0.12 * Math.abs(this.lean) + (this._sink = damp(this._sink || 0, 0, 5, dt)), 0.05, 1.05)), -0.1, 1.25);
    this._orient(dt);
    this._moments(dt, d, vf, high, low, cover);
  }

  // Steer -> desired turn rate. All the kindness lives here.
  _line(dt, steer, vf, d, slot, cap, canLaunch, hold) {
    const T = TUNE, u = this.u, th = this.theta;
    // trim: long lazy lines across the middle of the face
    const weave = 0.62 * Math.sin(this.t * 0.83) + 0.25 * Math.sin(this.t * 1.37 + 1.1);
    const trim = clamp((U.MID - 0.3 + weave - u) * 0.20, -0.45, 0.36);
    let target = trim;
    if (steer > 0) {
      // at the lip without the speed to fly: float, then fall away and try again
      const stuck = u > cap - 0.35 && this.vb < 2.7; if (stuck) this._lipTired = 1; else if (u < U.MID + 0.5) this._lipTired = 0;
      const up = lerp(T.climb * DEG, -40 * DEG, this._lipTired);
      target = lerp(trim, up, steer ** 0.8);
    } else this._lipTired = 0;
    if (steer < 0) {
      // a dive spends itself at the bottom: the trough scoops you up and gives
      // the turn back once you are on the face again
      if (!this._left) { this._left = true; this._leftT = 0; this._heavy = hold ? 1 : 0; this._dive = smooth(U.TROUGH - 0.2, U.LOW + 0.6, u) * 0.8 + 0.2; }
      // with room behind us, a long unweighted turn comes all the way round: a
      // cutback. Weight on (hold) keeps the drop straight and fast instead.
      this._leftT += dt; this._heavy = damp(this._heavy, hold ? 1 : 0, 10, dt);
      const back = this._back = smooth(12.5, 18, d) * smooth(8, 11, vf) * smooth(-0.6, -1, steer) * smooth(0.12, 0.4, this._leftT) * (1 - this._heavy);
      const want = u > U.MID + 0.1 ? 1 : u < lerp(U.LOW + 0.25, U.LOW - 0.6, back) && this.vb < 1 ? 0 : this._dive > 0.5 ? 1 : 0; this._dive = damp(this._dive, want, want ? 6 : 8, dt);
      const scoop = lerp(38, 15, smooth(U.TROUGH, U.MID - 0.2, u)) * DEG;
      target = lerp(trim, lerp(scoop, -(T.dive + T.cut * back) * DEG, this._dive), (-steer) ** 0.8);
      // still leaning on it past straight down: carry it level across the face, all the way back to the white water
      if (!this._round && back > 0.3 && steer < -0.9 && this._leftT > 0.7 && th < -85 * DEG && slot < 0.1) { this._round = true; this._roundT = 0; }
      if (this._round) { this._back = 1; target = -PI - clamp((U.MID - 0.4 - u) * 0.30, -0.5, 0.35); if (d < 7) this._rebound(vf); else if ((this._roundT += dt) > 1.8) { this._round = false; this._leftT = -3; } }
    } else { this._left = false; this._back = 0; this._round = false; }
    // the foam throws you round: the second half of the figure eight is a gift
    if (this._reb > 0) { this._reb -= dt; this._back = 0; if (th > 20 * DEG) this._reb = 0; return (38 * DEG - th) * T.headGain; }
    if (slot > 0) {
      // in the tube steering picks a line, high or low, and the board holds it
      const line = U.LOW + 1.0 + (steer > 0 ? 1.15 : 1.25) * steer + 0.22 * Math.sin(this.t * 1.9);
      target = lerp(target, clamp((line - u) * 0.36, -0.62, 0.55), slot);
    }
    // hands off high on the face: the board levels out along the lip by itself
    const level = this._level = (1 - Math.abs(steer)) * smooth(U.HIGH - 1.2, U.LIP - 0.6, u) * smooth(0.0, 0.5, th) * (canLaunch ? 0 : 1);
    return (target - th) * T.headGain * lerp(0.42, 1, Math.max(Math.abs(steer), level));
  }
  _rebound(vf) {
    this._round = false; this._reb = 0.8; this._leftT = -4; this._dive = 0; this.snapT = 0; this.boost += 3; this.crouch.kick(-3);
    const e = { power: sat(0.4 + vf / 26), p: { ...this.p }, high: 0.6 }; this.bus.emit('snap', e); this.bus.emit('rebound', e);   // 'snap' gives it spray, sound, rumble and camera for free
  }
  // The lip as a soft ceiling: a spring that turns climbing into sliding along.
  _lip(dt, u, cap, canLaunch, steer) {
    const top = cap + (steer < -0.35 ? 0.2 : 0), room = top - u, vb = this.vb;
    if (vb > 0 && room < 1.5 && !(canLaunch && steer > -0.35 && vb > 2.7)) { const most = 0.4 + 6.5 * Math.max(0, room); if (vb > most) this.vb = damp(vb, most, 24, dt); }
    if (room < 0) this.vb -= Math.min(1.2, -room) * 34 * dt;
    // the lip bends you rather than stopping you: most of the climb comes out sideways
    if (this.va > 0 && this.vb < vb && vb > 0) { const e = vb * vb - Math.max(0, this.vb) ** 2; this.va = Math.sqrt(this.va * this.va + 0.72 * e); }
  }

  _moments(dt, d, vf, high, low, cover) {
    // floater: sliding along the crumbling edge
    if (this.u > U.LIP - 0.6 && Math.abs(this.theta) < 0.6) { this.floatT += dt; if (this.floatT > 0.42 && !this._fl) { this._fl = true; this.bus.emit('floater', { p: { ...this.p } }); } }
    else if (this.u < U.HIGH) { this.floatT = 0; this._fl = false; }
    // off the top: the whip, then a slingshot back down the face
    if (Math.abs(this.steer) > 0.2 && high > 0.3 && this.omega < -2.4 && this.theta < 0.5 && this.snapT > 0.8 && this._wasUp) {
      this.snapT = 0; this._wasUp = false; const power = (1 - Math.exp(-Math.max(0, Math.abs(this.omega) * vf - 14) / 40)) * lerp(0.7, 1, high);
      this.boost += 1.4 + 2.4 * power; this.crouch.kick(-2.5 * power); this.bus.emit('snap', { power, p: { ...this.p }, high });
    }
    if (this.theta > 0.6) this._wasUp = true; else if (this.u < U.LOW + 0.4) this._wasUp = false;
    if (this.theta < -115 * DEG && !this._cb) { this._cb = true; this.bus.emit('cutback', { p: { ...this.p }, power: sat(vf / 16) }); }
    if (this.theta > -60 * DEG) this._cb = false;
    // bottom turn: load banked in the rail comes back as projection up the face
    if (this.omega > 0.8) this._bank = Math.min(1, this._bank + low * Math.abs(this.carve) * 0.55 * dt); else this._bank = damp(this._bank, 0, 5, dt);
    if (this._bank > 0.08 && this.theta > 0.42) { this.boost += 1.7 * this._bank; this._bank = 0; }
    // carve starts are announced with the size the turn is heading for, carve ends with what it became
    const g = Math.abs(this.carve), carving = g > 1.35, isLow = low > 0.2 || this.u < U.LOW + 0.5;
    if (carving && !this._carving) { this._cd = Math.sign(this.carve); this._cg = g; this._ct = 0; this.bus.emit('carve', { dir: this._cd, power: sat(Math.max(g, Math.abs(this._want) * vf / 9.8) / 5.5), p: { ...this.p }, low: isLow }); }
    const was = this._carving; this._carving = carving || (was && g > 0.8 && Math.sign(this.carve) === this._cd);
    if (was) { this._cg = Math.max(this._cg, g); this._ct += dt; if (!this._carving) this.bus.emit('carveEnd', { dir: this._cd, power: sat(this._cg / 5.5), time: this._ct, p: { ...this.p }, low: isLow }); }
    // tube
    const cov = cover * smooth(U.TROUGH - 1.6, U.TROUGH - 0.4, this.u);
    this.tube = damp(this.tube, cov, 7, dt);
    if (!this.inTube && cov > 0.6) { this.inTube = true; this.tubeT = 0; this.tubeDeep = 0; this.bus.emit('tubeEnter', { p: { ...this.p } }); }
    if (this.inTube) {
      this.tubeT += dt; this.tubeDeep = Math.max(this.tubeDeep, -d);
      if (cov < 0.18) { this.inTube = false; if (this.tubeT > 1.2) this._spit = 3.4 + 0.35 * Math.min(8, this.tubeT) + 0.38 * Math.min(10, this.tubeDeep); this.bus.emit('tubeExit', { time: this.tubeT, deep: this.tubeDeep, p: { ...this.p } }); }
    }
  }
  _release() {
    const ch = this.charge; if (ch < 0.12) return;
    if (this.u > U.HIGH - 0.9 && this.vb > 1.5) { this.pop = ch; this.popT = 0; return; }
    // Best when let go at the bottom as the nose starts to come round. Early or
    // late still pays something, so the sweet spot is found by feel.
    const place = smooth(U.MID + 1.1, U.LOW + 0.5, this.u) * smooth(U.FLAT, U.TROUGH - 0.9, this.u);
    const rising = 0.35 + 0.65 * smooth(-0.85, -0.1, this.theta), q = place * rising;
    const fresh = smooth(0.15, 1.1, this.t - this._pumpAt); this._pumpAt = this.t;   // rhythm pays, hammering does not
    this.boost += ch * fresh * (TUNE.pumpBase + TUNE.pumpGain * q) * (this.tube > 0.4 ? 0.7 : 1); if (this.inTube) this.drive = Math.min(1, this.drive + 0.6 * ch);
    this.crouch.kick(-3.4 * ch); this.bus.emit('pump', { q, charge: ch, p: { ...this.p } });
  }

  // --------------------------------------------------------------------- air
  _launch(s) {
    const T = TUNE; this.mode = 'air'; this.airT = 0; this.sinceLaunch = 0; this.spin = this.spinV = this.flip = this.flipV = 0; this.grab = 0; this.grabT = 0;
    const pop = this.popT < 0.35 ? this.pop : 0; this._pending = this.holding && this.charge > 0.2 ? this.charge : 0;
    const v = Math.hypot(this.va, this.vb);
    // The lip gives small climbs a hand and rounds off the biggest ones; the
    // difference is fed in over the first tenth of a second.
    this._lift = lerp(1.6, -1.3, smooth(2, 11, this.vel.y)) + T.popGain * pop + 0.7 * Math.max(0, s.H - 5.6);   // a set wave throws harder
    this.y0 = this.p.y; this.airPeak = 0; copy3(this.nLaunch, s.n); copy3(this.nLand, s.n); this.tube = 0; this.popT = 9; this.boost = 0;
    this._steerAtLaunch = true; this._wind = lerp(0, 380, smooth(7.0, 10.4, this.vel.y + this._lift)) * DEG; this._soft = 0.3; this.crouch.kick(-4.5); copy3(this.airDir, this.vel); this.floatT = 0; this._fl = false; this._spit = 0; this._aimLand(); this.airEta = this._eta(this._lp.y);
    this.bus.emit('launch', { speed: v, up: this.vel.y + this._lift, pop, p: { ...this.p } });
  }
  _aimLand() { // the patch of face we are coming home to, and the lip we have to clear on the way
    const w = this.wave, eta = this.airEta; this._lx = Math.max(this.p.x + this.vel.x * eta, w.peelX + w.peelSpeed * eta + 6); w.sample(this._lx, U.HIGH - 1.0, this.q); copy3(this._lp, this.q.p);
    const g = w.point(this._lx, U.LIP + 1.5, this._gate), z = g.z, y = g.y; w.point(this._lx, U.TIP, g); g.z = Math.min(z, g.z) - 0.42; g.y = y;
  }
  _eta(yl) { // seconds until the arc comes down to height yl
    let y = this.p.y, v = this.vel.y + this._lift, t = 0; const h = 1 / 40; while (t < 5) { const g = airG(v); v -= g * h; y += v * h; t += h; if (v < 0 && y <= yl) return Math.max(0.01, t + (y - yl) / Math.max(1, -v)); } return t;
  }
  _air(dt, input) {
    const T = TUNE, w = this.wave; this.airT += dt;
    // late release still counts as a pop
    const hold = !!input.hold;
    if (this._pending && !hold) { if (this.airT < 0.25) { this._lift += T.popGain * this._pending * 0.9; this.bus.emit('pop', { pop: this._pending }); } this._pending = 0; }
    if (this._pending && this.airT > 0.3) this._pending = 0;
    const lift = this._lift * (1 - Math.exp(-18 * dt)); this._lift -= lift;
    this.vel.y += lift - airG(this.vel.y) * dt;
    // --- guidance: a cubic that meets the face moving parallel to it
    // First over and around the lip, then down the face.
    this._aimLand(); const eta = this.airEta = this._eta(this._lp.y), q = this.q, G = this._gate, slope = q.eU.z / Math.max(0.35, q.eU.y), above = this.p.y > G.y || this.vel.y > 0;
    const n = Math.max(above ? this._eta(G.y) : eta, 0.1), zT = above ? G.z : this._lp.z, vzT = clamp(this._vyAt(above ? G.y : this._lp.y) * slope, -10, 0) * (above ? 0.78 : 0.95);
    const az = clamp(6 * (zT - this.p.z) / (n * n) - (4 * this.vel.z + 2 * vzT) / n, -30, 30) * smooth(0, 0.12, this.airT); this.vel.z += az * dt;
    const vxw = clamp(w.peelSpeed * 0.95, 8.5, 13); if (this.vel.x < vxw) this.vel.x = damp(this.vel.x, vxw, 1.8, dt); else this.vel.x = damp(this.vel.x, vxw, 0.08, dt);
    addScaled3(this.p, this.vel, dt); this.x = this.p.x;
    this.airPeak = Math.max(this.airPeak, this.p.y - this.y0);
    this._tricks(dt, input, hold, eta);
    const near = smooth(0.5, 0.16, eta);
    this.compress = clamp(this.crouch.step(dt, clamp(0.35 + 0.5 * this.grab - 0.25 * near + 0.1 * Math.abs(this.spinV) / 6, 0, 1)), -0.1, 1.2);
    this.lean = damp(this.lean, 0, 4, dt); this.carve = damp(this.carve, 0, 8, dt); this.spray = damp(this.spray, 0, 10, dt); this.load = damp(this.load, 0, 8, dt); this.slip = damp(this.slip, 0, 8, dt); this.foam = damp(this.foam, 0, 5, dt); this.tube = damp(this.tube, 0, 6, dt); this.rail = damp(this.rail, 0, 9, dt); this.omega = 0;
    this.charge = 0; this.holding = false; this._left = false; this._lipTired = 0;
    // --- orientation: board follows the arc, normal rolls from launch to landing
    this.nLand.x = damp(this.nLand.x, q.n.x, 6, dt); this.nLand.y = damp(this.nLand.y, q.n.y, 6, dt); this.nLand.z = damp(this.nLand.z, q.n.z, 6, dt);
    this._orient(dt);
    // --- touch down
    if (this.airT > 0.16 && this.vel.y < 0.5) {
      const pr = w.project(this.p.x, this.p.y, this.p.z, U.FLAT, U.LIP, null);
      const real = pr.u < U.LIP - 0.05;                       // the end of the search range is not a hit
      if (real && (pr.dist < 0.06 || (pr.side < 0 && pr.dist < 1.1))) this._land(pr.u, hold);
      else if (!real && pr.dist < 1.2) this.vel.z -= 22 * dt;  // skim off the lip, back to the face
      else if (this.p.y < 0.05) this._land(pr.u, hold);
    }
  }
  _vyAt(y) { const v = this.vel.y; return -Math.sqrt(Math.max(4, (v > 0 ? 0 : v * v) + 2 * T9 * Math.max(0, this.p.y + (v > 0 ? v * v / (2 * T9) : 0) - y))); }
  _tricks(dt, input, hold, eta) {
    const T = TUNE, steer = this.steer, pitch = clamp(input.pitch || 0, -1, 1);
    if (steer < 0.3) this._steerAtLaunch = false;
    // the climb input should not instantly spin you, and a key simply left down
    // from the climb winds a relaxed spin that ends by itself
    const eff = this._steerAtLaunch ? smooth(0.2, 0.4, this.airT) * smooth(this._wind + 50 * DEG, this._wind - 50 * DEG, Math.abs(this.spin)) * steer : steer;
    this.spinV = damp(this.spinV, eff * T.spinRate * (1 + 0.2 * this.grab), eff ? 9 : 1.6, dt);
    this.flipV = damp(this.flipV, pitch * T.flipRate, pitch ? 8 : 1.6, dt);
    // Finish the rotation for the player as the water comes up. Only a spin that
    // is still being pushed past 720 keeps its own mind.
    const greedy = smooth(650 * DEG, 800 * DEG, Math.abs(this.spin)) * Math.abs(eff);
    const near = smooth(0.62, 0.14, eta), go = this.spin + this.spinV * eta * 0.62, tgt = Math.round(go / PI) * PI;
    this.spin += this.spinV * dt; this.spin = damp(this.spin, tgt, near * 15 * (1 - 0.9 * greedy), dt); this.spinV *= 1 - near * sat(7 * dt) * (1 - greedy);
    const nearF = smooth(0.85, 0.18, eta), fGo = Math.round((this.flip + this.flipV * eta * 0.75) / TAU) * TAU;
    this.flip += this.flipV * dt; this.flip = damp(this.flip, fGo, nearF * 11, dt); this.flipV *= 1 - nearF * sat(6 * dt);
    const wantGrab = hold && this.airT > 0.12 && !this._pending && eta > 0.22;
    if (wantGrab && this.grab < 0.05) { this.grabKind = pitch > 0.3 ? 1 : pitch < -0.3 ? 3 : steer < -0.3 ? 2 : steer > 0.3 ? 0 : (Math.floor(this.t * 7) % 4); this.bus.emit('grab', { kind: this.grabKind, name: GRABS[this.grabKind] }); }
    this.grab = damp(this.grab, wantGrab ? 1 : 0, wantGrab ? 12 : 9, dt); if (this.grab > 0.6) this.grabT += dt;
  }
  _land(u, hold) {
    const w = this.wave; this.u = clamp(u, U.FLAT + 0.2, U.LIP - 0.2); const s = w.sample(this.x, this.u, this.s);
    const v3d = this.vel, vn = dot3(v3d, s.n), a = dot3(v3d, s.eX), b = dot3(v3d, s.eU);
    const half = Math.round(this.spin / PI), sErr = Math.abs(this.spin - half * PI), fErr = Math.abs(wrapPi(this.flip)), flips = Math.round(Math.abs(this.flip) / TAU);
    const info = { air: this.airT, peak: this.airPeak, half: Math.abs(half), dir: Math.sign(half), flips, flipDir: Math.sign(this.flip), grabT: this.grabT, grabKind: this.grabKind, grab: GRABS[this.grabKind], impact: -vn };
    if ((sErr > 62 * DEG || fErr > 70 * DEG) && this.airT > 0.5) return this._wipe(info);
    const q = sat(1 - sErr / (50 * DEG)) * sat(1 - fErr / (62 * DEG)); this.landQ = q;
    // the face is a downhill transition: the fall becomes speed
    const total = len3(v3d), tang = Math.hypot(a, b), v = Math.min(TUNE.vMax, Math.max(tang, total * lerp(0.86, 0.97, q)));
    const th = clamp(Math.atan2(b, a), -68 * DEG, 35 * DEG); this.va = v * Math.cos(th); this.vb = v * Math.sin(th); this.theta = th; this.omega = 0; this.boost = 0.6 * q + (hold ? 0.6 : 0);
    this.revert = (Math.abs(half) % 2) * PI * (Math.sign(half) || 1); this.spin = this.flip = this.spinV = this.flipV = 0; this.grab = 0;
    this.mode = 'ride'; this.sinceLand = 0; this.holding = hold; this.charge = hold ? 0.4 : 0; this._reb = 0; this._round = false; this._sink = Math.min(0.75, 0.22 + 0.11 * this.airPeak); this.crouch.kick(5.0 + Math.min(8, this.airPeak * 1.3 - vn * 0.5));  // the knees take the whole fall: deep within a tenth, tall again after half a second
    this._wasUp = false; this._pending = 0; this._bank = 0; this._dive = 1; this._lipTired = 1;  // a held climb first falls with the wave, then rises again
   
    set3(this._off, this.p.x - s.p.x, this.p.y - s.p.y, this.p.z - s.p.z); this._setVel(); this._soft = 0.3; this._orient(1 / 120);
    this.bus.emit('land', { ...info, q, p: { ...this.p } });
  }

  // ------------------------------------------------- a dunk, not a punishment
  _wipe(info = {}) { this.mode = 'under'; this.underT = 0; this.bus.emit('wipeout', { ...info, p: { ...this.p } }); this.grab = 0; this.holding = false; this.charge = 0; this.boost = 0; this.wipeSpin = (Math.sign(this.spinV) || 1) * 3; }
  _under(dt) {
    this.underT += dt; const w = this.wave; this.vel.x = damp(this.vel.x, w.peelSpeed, 5, dt); this.x += this.vel.x * dt; this.vel.y = damp(this.vel.y, 0, 3, dt); this.vel.z = damp(this.vel.z, 0, 3, dt);
    const tgtX = w.peelX + 13; this.x = damp(this.x, tgtX, 1.2, dt);
    const s = w.sample(this.x, U.LOW - 0.6, this.s); this.p.x = this.x; const dep = Math.sin(sat(this.underT / 2.1) * PI);
    this.p.y = damp(this.p.y, s.p.y - 1.5 * dep, 5, dt); this.p.z = damp(this.p.z, s.p.z, 4, dt); this.spray = 0; this.tube = damp(this.tube, 0, 4, dt); this.carve = this.lean = 0;
    if (this.underT > 2.1) { const px = this.p.x, py = this.p.y, pz = this.p.z; this.reset(this.x, U.LOW + 0.3, 11.5, 0.12); set3(this._off, px - this.s.p.x, py - this.s.p.y, pz - this.s.p.z); copy3(this.p, { x: px, y: py, z: pz }); this.crouch.x = 1; this.sinceLand = 0; this.bus.emit('resurface', { p: { ...this.p } }); }
  }

  // Board frame in world space (before spin/flip/revert, which visuals apply)
  _orient(dt) {
    const F = this.fwd, N = this.up, a = this._f, b = this._u;
    if (this.mode === 'ride') {
      const s = this.s, c = Math.cos(this.theta), n = Math.sin(this.theta);
      set3(a, s.eX.x * c + s.eU.x * n, s.eX.y * c + s.eU.y * n, s.eX.z * c + s.eU.z * n); copy3(b, s.n);
    } else {
      const k = smooth(0, 1, this.airT / Math.max(0.2, this.airT + this.airEta)), l = this.nLaunch, m = this.nLand; set3(b, lerp(l.x, m.x, k), lerp(l.y, m.y, k) + 0.55 * Math.sin(k * PI), lerp(l.z, m.z, k)); norm3(b);
      const f = this.airDir, r = 5; f.x = damp(f.x, this.vel.x, r, dt); f.y = damp(f.y, this.vel.y * 0.85, r, dt); f.z = damp(f.z, this.vel.z, r, dt); copy3(a, f); norm3(a);
    }
    // for a moment after leaving or meeting the water the board eases into its new line
    let k = 1; if (this._soft > 0) { k = 1 - Math.exp(-dt * 13 / sat(this._soft / 0.3)); this._soft -= dt; }
    N.x = lerp(N.x, b.x, k); N.y = lerp(N.y, b.y, k); N.z = lerp(N.z, b.z, k); norm3(N); F.x = lerp(F.x, a.x, k); F.y = lerp(F.y, a.y, k); F.z = lerp(F.z, a.z, k);
    const d = dot3(F, N); F.x -= N.x * d; F.y -= N.y * d; F.z -= N.z * d; norm3(F); cross3(this.right, F, N); norm3(this.right); // +right points into the wave when trimming
  }
}
const T9 = 10.6; // mean air gravity, for predicting touchdown speed
