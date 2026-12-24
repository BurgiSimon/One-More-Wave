// THE RIDER - rail, gravity and flow on the water, anywhere on it.
// ---------------------------------------------------------------------------
// The board can point and go in any direction. Steering is always yours: right
// turns right, left turns left. What the sea does with that depends on where you are:
//
//   open water   you carve freely. A turn gathers and pays when you come out of it.
//                Swells are hills: climb them, fly off their backs, let go of a held
//                board just before the top for a bigger jump. Hands off, the board
//                holds its course for a while, then bends toward the next swell.
//   on a wave    riding along a face that is breaking, steering picks a line on it.
//                Toward the wave = nose up to the lip, away = nose down the face,
//                hands off = trim down the line. Keep leaning away and the turn
//                carries on: a cutback, then right round and off the other way.
//
// Hold = compress. Heavier on the way down, lighter once you release: hold down
// the face, let go as you climb. Near the lip the release becomes a pop.
// In the air: steer spins, pitch flips, hold grabs.
//
// Inside, everything on a wave is worked out as if it broke to the right.
// `side` (+1 right, -1 left) mirrors it: `th` is the heading along the ride
// (0 down the line, + up the face), `va` the speed along the ride, `up` the
// steering toward the wave. theta, omega, carve, lean and steer are the board's
// own: + = turning to the rider's right.
//
// The frame travels with the swell, so out in the flats the sea streams through it
// toward +z. `carry` is what that adds to the board's own way: `vel` is the board
// through the water (heading, wake, spray, camera), vel + carry is where it goes.
// Heading out you meet the swells faster, and whoever idles is met by the next one.
//
// Land is never hit. The shallows turn you along the shore in good time (`_shore`).
//
// Three rules keep it kind without taking the board away from you:
//   1. The wave breathes for you. Climbing for ever bounces off the lip in a rhythm.
//   2. Energy arrives over time. Pumps, snaps and exits fill `boost`, which
//      drains into speed over ~0.15 s, so nothing ever pops.
//   3. Every air on a face comes home, tangent to it, like a skate transition.
import { clamp, sat, lerp, smooth, damp, wrapPi, noise1, v3, set3, copy3, dot3, len3, cross3, norm3, addScaled3, Spring } from './mathx.js';
import { Wave, U, P } from './wave.js';

const DEG = Math.PI / 180;
export const TUNE = {
  g: 9.8, gAir: 14.2, hang: 0.50,               // quick off the lip, slow over the top
  climb: 57, dive: 68, cut: 70,                 // degrees
  turn: 3.4, turnFast: 2.7, turnResp: 15, headGain: 7.0,
  grip: 9.5, carveKeep: 0.94,
  drive: 5.4, cruise: 15.0, dragL: 0.030, dragQ: 0.0056, vMax: 24, vMin: 8,
  climbHelp: 0.30, holdHeavy: 0.42, pumpBase: 0.5, pumpGain: 2.7, popGain: 1.7,
  boostRate: 8.5,
  roam: 12.8, glide: 3.6, free: 2.25, freeFast: 1.75,   // open water: the pace it settles at, how much more along the face of a roller, how hard it carves
  shore: 4, scrape: 2.2,                        // metres kept from the rocks: by steering, and at the very least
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
    this.k = 0;                   // which line of swell we are on
    this.side = 1;                // which way along it: +1 toward +x, -1 toward -x
    this.va = 11; this.vb = 0;    // tangent velocity: along the ride, along eU
    this.th = 0;                  // heading along the ride: 0 down the line, + up the face
    this.theta = 0; this.omega = 0; // the same heading in the (eX, eU) plane, and the turn rate, + = to the right
    this.pocket = 0;              // 0..1 riding a breaking face, going the way it peels
    this.boost = 0;               // m/s still to be released along the heading
    this.carry = v3();            // m/s the streaming water adds in the open (y unused)
    this.closing = 0;             // 0..1 set by the director: another curl is about to meet yours
    this.rush = 0;                // 1 on tipping over a crest toward the beach, fading over the run out in front: a drop
    // --- orientation for visuals
    this.fwd = v3(1, 0, 0); this.up = v3(0, 1, 0); this.right = v3(0, 0, 1);
    this.lean = 0;                // -1..1 rail pressure, + = to the right; leads the turn slightly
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
    this._n = v3(); this._D = v3(); this._off = v3(); this._lp = v3(); this._gate = v3(); this._f = v3(); this._u = v3(); this._sf = 0; this._dive = 1; this._lipTired = 0; this._bank = 0; this._home = 0; this._soft = 0; this._pumpAt = -9; this._back = 0; this._leftT = 0; this._heavy = 0; this._want = 0; this._reb = 0; this._round = false; this._sink = 0; this._spit = 0; this._up = 9; this._upT = 0; this._lowT = 0; this._level = 0; this._om = 0; this._pend = 0; this._commit = 0; this._flipT = 0; this._try = 0; this._free = false; this._bump = 0; this.rush = 0; this._ran = false; this._pr = { u: 0, k: 0, y: 0 }; this._cut = 0; this._idle = 0; this._arc = 0; this._at = { k: NaN, y: 0, z: 0 }; this._shT = 0; this._sh = { turn: 0, c: 0, x: 0, z: 0, d: 1e9, nx: 0, nz: 1 }; this._so = { d: 1e9, nx: 0, nz: 1, place: null };
    this.reset(0, U.MID);
  }
  reset(x, u, v = 11, th = -0.15, side = this.side || 1, k = this.wave.k) {
    this.mode = 'ride'; this.x = x; this.u = u; this.k = k; this.side = side; this.va = v * Math.cos(th); this.vb = v * Math.sin(th); this.th = th; this.omega = this._om = 0;
    this.revert = 0; this.spin = this.flip = this.spinV = this.flipV = 0; this.grab = 0; this.charge = 0; this.inTube = false; this.tubeT = 0; this.boost = 0;
    this._dive = 1; this._lipTired = 0; this._bank = 0; this._commit = this._home = this._cut = 0; this._round = false; this._reb = 0; this._spit = 0; set3(this._off, 0, 0, 0); set3(this.carry, 0, 0, 0); this._idle = this._arc = 0; this._at.k = NaN;
    this.wave.sample(x, u, this.s, k); copy3(this.p, this.s.p); this._setVel(); this._soft = 0; this._orient(1); return this;
  }
  _setVel() { const s = this.s, a = this.va * this.side; set3(this.vel, a * s.eX.x + this.vb * s.eU.x, a * s.eX.y + this.vb * s.eU.y, a * s.eX.z + this.vb * s.eU.z); this.theta = this.side > 0 ? this.th : wrapPi(PI - this.th); }
  _wrap() { if (this.u < 0) { this.u += P; this.k--; } else if (this.u >= P) { this.u -= P; this.k++; } }
  // the same motion, told from the other side
  _mirror() { this.side = -this.side; this.th = wrapPi(PI - this.th); this.va = -this.va; this._om = -this._om; this._cut = 0; this._left = false; this._leftT = 0; this._back = 0; this._round = false; this._commit = 0; this._lipTired = 0; this._wasUp = false; this._flipT = 0; this._dive = 1; this._bank = 0; }

  step(dt, input) {
    if (!(dt > 0)) return;   // the felt load divides by dt
    this.t += dt; this.sinceLand += dt; this.sinceLaunch += dt; this.popT += dt; this.snapT += dt;
    this._sharpen(dt, clamp(input.steer, -1, 1)); this._upT = this.steer * this.side > 0.7 && this.mode !== 'under' ? this._upT + (this.mode === 'ride' && !(this.pull > 0.2) && !(this.tube > 0.2) && !(this._sh.c > 0.1) ? dt : 0) : 0;   // in the air the key spins, under a throwing lip it waits: neither asks for the sea
    if (this.mode === 'ride') this._ride(dt, input);
    else if (this.mode === 'air') this._air(dt, input);
    else this._under(dt, input);
    this.d = this.mode === 'ride' ? this.s.d : this.wave.dAt(this.x, this.k); this.speed = len3(this.vel); this.dist += Math.hypot(this.vel.x, this.vel.z) * dt;
  }
  // Key smoothing makes arcs gentle but eats the first 80 ms. Leading the input
  // by its own rate of change gives the attack back without making it twitchy.
  _sharpen(dt, raw) {
    this._sf = damp(this._sf, raw, 13, dt); let s = clamp(raw + 2.1 * (raw - this._sf), -1, 1); if (s * raw <= 0) s = 0; this.steer = s;
  }

  // ------------------------------------------------------------------ riding
  _ride(dt, input) {
    const T = TUNE, w = this.wave, s = w.sample(this.x, this.u, this.s, this.k), at = this._at;
    // while a wave stands up its cross-section slides about under the board: stay where we are, not where our u went
    if (at.k === this.k) { const f = 1 - this.pocket * smooth(U.TROUGH - 1.4, U.TROUGH, this.u), m = clamp((at.y - s.p.y) * s.eU.y + (at.z - s.p.z) * s.eU.z, -0.6, 0.6) * f; if (Math.abs(m) > 2e-4) { this.u += m / s.lu; this._wrap(); w.sample(this.x, this.u, s, this.k); } }
    const d = s.d, u0 = this.u;
    copy3(this._n, s.n); const S0 = this.side;
    const hold = !!input.hold;
    // --- which way are we riding this line? A turn that has gone well past straight up or down is a new direction
    const up0 = this.side * this.steer, turned = Math.abs(this.th) > (this.pocket > 0.4 ? 106 : 94) * DEG && !this._round && !(this._reb > 0) && (this._commit > 0.6 || (this._back < 0.3 && !(this._cut > 0 || (this.pocket > 0.4 && this.th < 0)) && !(this._home > 0.15 && Math.abs(this.steer) < 0.25 && (this.th < 0 || this.th > 1.9))));   // letting go in the middle of a cutback brings you back to the line; only leaning on carries you off the other way
    this._flipT = turned ? this._flipT + dt : 0; if (this._flipT > (this.pocket > 0.4 ? 0.1 : 0.02)) this._mirror();
    this._cut = up0 > -0.25 && Math.abs(this.th) > 1 ? Math.max(0, this._cut - dt) : 0;   // coming out of a cutback
    const S = this.side, up = S * this.steer, going = d < 900 && S === w.sideAt(this.x, this.k);
    const pocket = this.pocket = damp(this.pocket, going ? smooth(75, 48, d) * smooth(-60, -30, d) * smooth(1.8, 2.8, s.H) * smooth(2.4, 4.2, u0) * smooth(16, 13.5, u0) : 0, going ? 4 : 7, dt);
    // whoever leans toward the wave from the flats in front of it means to ride it, not to spin round
    const zone = going && up > 0 ? smooth(75, 48, d) * smooth(-60, -30, d) * smooth(1.8, 2.8, s.H) * smooth(0.2, 1.8, u0) * smooth(U.TOP, U.LIP + 0.6, u0) : 0;
    // and whoever leans away down in the trough is finishing a drop: the wave holds on to the turn until they have clearly had enough of it
    const foot = up < -0.05 ? smooth(0.2, 0.6, pocket) * smooth(U.HIGH, U.MID, u0) : 0;
    this._idle = Math.abs(up) < 0.05 ? this._idle + dt : 0;
    // whoever dropped off the face without leaning on it until the wave let go still belongs to it: the turn finishes in the trough and comes back up
    this._home = !going || d < -4 || this._commit > 0.6 ? 0 : Math.max(this._home - dt / 2.6, pocket > 0.5 && u0 > U.TROUGH && u0 < U.LIP ? 1 : 0);
    const waits = smooth(0.8, 2.4, this._idle), hill = smooth(0.9, 2.0, s.H), shore = this._shore(dt);
    // two curls are about to meet: hands off (or away) and the board runs for the light, out in front with all the speed there is
    const shut = smooth(0.4, 0.75, this.closing) * pocket, run = shut * smooth(0.25, -0.05, up); if (shut > 0.9 && !this._ran) { this._ran = true; if (up < 0.1) this.boost += 3.5; } else if (this.closing < 0.05) this._ran = false;
    let vf = this.va * Math.cos(this.th) + this.vb * Math.sin(this.th), vs = -this.va * Math.sin(this.th) + this.vb * Math.cos(this.th); const c = Math.cos(this.th), sn = Math.sin(this.th);

    // --- hold / release
    if (hold) this.charge = Math.min(1, this.charge + dt / 0.45);
    else if (this.holding && this._release(s)) return this._air(dt, input);
    if (!hold) this.charge = 0;
    this.holding = hold;

    // --- where are we on the wave
    const high = smooth(U.MID + 0.6, U.LIP - 0.4, u0) * smooth(U.CREST, U.TIP, u0), low = smooth(U.LOW + 0.3, U.TROUGH - 0.2, u0) * smooth(2, 3.5, s.H);
    const cover = s.cover, slot = Math.max(smooth(0.1, 0.55, cover), 0.75 * this.pull) * (going ? 1 : 0.4);
    const throwing = Math.max(smooth(0.35, 0.6, s.hollow) * smooth(6.5, 4.5, d) * smooth(-24, -16, d), this.pull);
    const face = smooth(U.TROUGH - 1.4, U.TROUGH, u0) * smooth(U.TOP, U.LIP + 0.6, u0), onFace = face * pocket;
    const cap = lerp(U.LIP + 0.05, U.HIGH - 0.2, throwing);     // how high the board may go: a throwing lip leaves less room
    this._up = up > 0.25 ? 0 : (this._up ?? 9) + dt;            // the lip only throws those who ask for it: into the wave (or a pop) flies, hands off floats, away snaps
    const over = this.th > 66 * DEG && this.th < 114 * DEG;       // straight up and over the top is always allowed, unless the lip is throwing
    const lipOn = u0 < U.TIP && ((pocket > 0.45 && !over) || throwing > 0.3), canLaunch = lipOn && throwing < 0.4 && d > -5 && (this._up < 0.12 || hold || this.popT < 0.35);

    // --- steering: on a face choose a target heading and carve toward it, elsewhere just turn
    const line = this._line(dt, up, vf, d, slot, cap, canLaunch, hold, s, lipOn), steepUp = up > 0.05 && !(this._cut > 0) ? 1 - smooth(64, 82, this.th / DEG) : 1;
    const guide = this._reb > 0 || this._round ? 1 : Math.abs(up) < 0.05 ? Math.max((u0 < U.LOW && this.th < 0.3) || this.th > 1.9 ? smooth(0, 0.5, this._home) : 0, Math.max(this.th < 0 ? smooth(0.4, 0.7, pocket) * (1 - this._commit) : 0, smooth(100, 62, Math.abs(this.th) / DEG)) * Math.max(face * Math.max(pocket, 0.5 * hill * lerp(0.4, 1, waits)), 0.3 * waits)) : Math.max(onFace, zone, foot) * steepUp * (1 - this._commit);
    const press0 = clamp(line / 3, -1, 1), press = lerp(up, press0, guide), same = press * this._om > 0 && Math.abs(press) > 0.45;
    // a turn gathers: the rail sinks in over the first quarter second, then bites
    this.rail = damp(this.rail, same ? 1 : 0, same ? 5 : 9, dt);
    let wMax = lerp(T.turn, T.turnFast, smooth(9, 20, vf)) * (0.84 + 0.30 * this.rail) * (1 + 0.12 * this.charge) * lerp(0.46, 1, this._reb > 0 ? 1 : Math.max(Math.abs(up), this._level || 0));  // hands off = glide
    if (this._reb > 0) wMax *= 1.8; else if (line < 0) wMax *= 1 + Math.max(0.80 * high, 0.45 * this._back);                       // whip off the top
    else wMax *= 1 + 0.28 * low * (1 + 0.8 * smooth(-0.9, -1.7, this.th));                                 // drive through the bottom turn
    // out in the open a key held down first carves hard, then opens into a long banked turn that lets the next swell come
    const arc = this._arc, long = smooth(2.4, 4.8, Math.abs(arc)), sea = this.vel.z / Math.max(1, this.speed);
    const wFree = up * lerp(T.free, T.freeFast, smooth(9, 20, vf)) * (0.80 + 0.40 * this.rail) * (1 + 0.25 * this.charge) * (1 - long * (0.42 + 0.25 * sea));
    let want = lerp(wFree, clamp(line, -wMax, wMax), guide); if (run > 0) { want = lerp(want, clamp((-58 * DEG - this.th) * 5, -2.6, 2.6), run); if (run > 0.5) this._commit = Math.max(this._commit, run); }
    const spent = smooth(6.2, 3.2, vf) * face * smooth(40, 62, this.th / DEG); if (spent > 0) want = lerp(want, -3, spent);   // out of speed half way up: the nose falls away and the hill gives it back
    if (shore.c > 0) want = lerp(want, S * shore.turn * 2.8, shore.c); this._want = want;
    this._om = damp(this._om, want, lerp(10, T.turnResp, Math.max(guide, onFace)) + 7 * high * (want < 0 ? 1 : 0) * pocket, dt);
    this.th = wrapPi(this.th + this._om * dt); this._rhythm(dt, S * this._om, guide, vf);

    // --- forces in the board frame
    const open = 1 - onFace, gk = T.g * (1 + T.holdHeavy * (hold ? 1 : 0) * (this.vel.y < 0 ? 1 : 0.35));
    let gU = -gk * s.eU.y; const gX = -gk * s.eX.y * S;
    // water moving up the face carries you; slow boards more than fast ones, so
    // everybody reaches the lip but speed still decides how high you leave it
    if (gU * this.vb < 0) gU *= 1 - lerp(lerp(T.climbHelp + 0.3, 0.55, open), lerp(0, 0.45, open), smooth(8.5, 14, vf));
    const near = smooth(34, 10, d) * 0.75 + 0.35, steep = smooth(0.05, 0.6, Math.abs(s.eU.y)), stall = cover > 0.3 && hold && going ? 1 : 0;
    vf += (gX * c + gU * sn) * dt;
    vs += (-gX * sn + gU * c) * 0.16 * dt;
    vf += T.drive * near * (0.45 + 0.55 * steep) * Math.max(0, 1 - vf / T.cruise) * dt * (stall ? 0.2 : 1) * onFace;
    vf += Math.max(0, T.vMin - vf) * 2.4 * dt;
    const along = face * (1 - pocket) * smooth(0.6, 1.8, s.H) * smooth(U.CREST, U.TIP, u0) * smooth(75, 35, Math.abs(this.th) / DEG);   // the front of a roller carries you like a foil
    vf += Math.max(0, T.roam + T.glide * along - vf) * 0.75 * open * dt;           // open water always has some push in it
    let drag = T.dragL * vf + T.dragQ * vf * vf + 2.0 * stall;
    // a drop from the very top runs out over the flats before the water takes hold again
    this.rush = damp(this.rush, 0, 0.45, dt);
    if (u0 < U.TROUGH) drag += 1.1 * (U.TROUGH - u0) * pocket;   // flats in front of a wave are slow
    vf -= drag * lerp(1, 0.45, open) * (1 - 0.7 * this.rush) * dt; if (shore.c > 0) vf -= Math.max(0, vf - 9.5) * 0.7 * shore.c * dt;
    const give = this.boost * (1 - Math.exp(-T.boostRate * dt)); this.boost -= give; vf = Math.min(vf + give, T.vMax);
    const sp = this._spit * (1 - Math.exp(-3.6 * dt)); this._spit -= sp; vf = Math.min(vf + sp, T.vMax);   // the tube breathes out and takes you with it: a longer, deeper ride leaves faster
    this.drive = damp(this.drive, 0, 0.9, dt);

    // --- rail grip: sideways motion bends into forward motion instead of dying.
    // Just after a snap the fins let go for a moment: the tail slides, then hooks.
    const vsPrev = vs; vs *= Math.exp(-T.grip * (1 - 0.45 * smooth(0.28, 0.05, this.snapT)) * dt);
    vf = Math.sqrt(Math.max(0, vf * vf + T.carveKeep * (vsPrev * vsPrev - vs * vs))) * Math.sign(vf || 1);

    // rotate back using the *old* heading: the heading moved ahead of the
    // velocity by omega*dt, which is what creates slip on the next step.
    this.va = vf * c - vs * sn; this.vb = vf * sn + vs * c;

    // --- water in the trough is sucked toward the wave: it helps those who want to stay
    const suck = smooth(U.TROUGH + 0.5, U.FLAT + 0.8, u0) * pocket * (1 - this._commit) * (up > -0.2 ? 1 : 0.35);
    const vb0 = this.vb; this.vb += suck * (w.flow * 1.1 - Math.min(vb0, w.flow)) * 0.9 * dt;
    if (vb0 < 0) this.va += 0.5 * (this.vb - vb0) * smooth(0.2, 1.5, this._om) * smooth(-2.0, -1.0, this.th);  // a carve keeps what the suck-back takes

    // --- foam: white water shoves you back out into the open face, or jostles you if you head through it
    const inFoam = lerp(smooth(0, -5, d), smooth(-9.5, -14, d), smooth(0.35, 0.6, s.hollow)) * smooth(-75, -45, d) * smooth(U.TROUGH - 2.4, U.TROUGH - 0.6, u0) * smooth(U.BACK, U.TOP, u0);
    this.foam = damp(this.foam, inFoam, 6, dt);
    if (going) this.va += inFoam * 11 * dt; else if (inFoam > 0) { const k = 1 - inFoam * 0.85 * smooth(6.5, 12, vf) * dt; this.va *= k; this.vb *= k; }
    // it is a cobbled road: the board chatters, the nose wanders, the knees work
    const rough = this.foam * (going ? 0.45 : 1) * smooth(5, 10, vf), bump = rough > 0.01 ? noise1(this.dist * 0.42) + 0.45 * noise1(this.dist * 1.13 + 9) : 0; this._bump = 0.17 * rough * bump; this.th += 0.55 * rough * noise1(this.dist * 0.23 + 40) * dt;

    // --- the lip
    if (canLaunch && u0 > cap - 0.05 && this.vb > (hold || this.popT < 0.35 ? 2.0 : 2.7) && up > -0.35) { this._launch(s); return this._air(dt, input); }
    // straight at it: off the lip, high over the back
    if (!lipOn && u0 > U.LIP - 0.5 && u0 < U.TIP && this.vb > 0 && this.vel.y > 3.5 && s.H > 2.6) { this._fly(s, this.popT < 0.35 ? this.pop : hold ? 0.6 * this.charge : 0); return this._air(dt, input); }
    if (lipOn) this._lip(dt, u0, cap, canLaunch, up);

    // --- advance over the surface, with the water's own way added
    this._stream(dt, s, onFace, lipOn); const C = this.carry, X = this._sh;
    const dx = (this.va * S * s.eX.x + C.x + X.x) * dt, D = this._D;
    set3(D, 0, (this.va * S * s.eX.y + this.vb * s.eU.y) * dt - s.Px.y * dx, (this.va * S * s.eX.z + this.vb * s.eU.z + C.z + X.z) * dt - s.Px.z * dx);
    this.x += dx; this.u += dot3(D, s.eU) / s.lu; if (lipOn && u0 <= U.LIP + 0.35) this.u = Math.min(this.u, U.LIP + 0.35);
    this._wrap(); w.sample(this.x, this.u, s, this.k); this._setVel(); at.k = this.k; at.y = s.p.y; at.z = s.p.z;
    // whatever gap was left when the board touched down closes over a few frames
    const k = Math.exp(-15 * dt), o = this._off; o.x *= k; o.y *= k; o.z *= k; set3(this.p, s.p.x + o.x, s.p.y + o.y + this._bump, s.p.z + o.z);

    // --- felt load (curvature + rail)
    const N = this._n, an = -((s.n.x - N.x) * (this.vel.x + C.x) + (s.n.y - N.y) * this.vel.y + (s.n.z - N.z) * (this.vel.z + C.z)) / dt;
    this.carve = damp(this.carve, S * this._om * vf / 9.8, 16, dt); this.omega = S * this._om;
    this.load = damp(this.load, clamp((an + 9.8 * s.n.y) / 9.8, -1, 5) + 0.35 * Math.abs(this.carve), 10, dt);
    this.slip = damp(this.slip, S * vs, 12, dt);
    this.lean = damp(this.lean, clamp(0.5 * S * press + this.carve / 4.4, -1, 1), S === S0 ? 13 : 9, dt);   // the body goes first, the board follows
    this.spray = damp(this.spray, sat((Math.abs(this.carve) - 0.75) / 2.2) * smooth(6, 12, vf), 16, dt);
    this.revert = damp(this.revert, 0, 4.2, dt);
    this.compress = clamp(this.crouch.step(dt, clamp(0.22 + 0.62 * (hold ? 1 : 0) + 0.10 * (this.load - 1) + 0.34 * this.tube + (0.12 + 0.16 * open * this.rail) * Math.abs(this.lean) + 0.5 * rough * (0.4 + bump) + (this._sink = damp(this._sink, 0, 5, dt)), 0.05, 1.05)), -0.1, 1.25);
    this._orient(dt);
    this._moments(dt, d, vf, high, low, cover);

    // --- the water falls away faster than we can follow: fly
    this._try -= dt; if (this._try <= 0 && onFace < 0.5 && this.sinceLand > 0.08 && vf > 7) {
      const drop = -an - gk * s.n.y, spill = (throwing > 0.2 || (s.hollow > 0.2 && d < 13.5 && d > -20)) && this.vb < 0 && u0 > U.TIP && u0 < U.TOP + 0.6;
      if (spill) { this.rush = 1; this._fly(s, 0); return; }   // no riding round the edge of a lip: step off it and fall down the front
      // over the top of a standing wave toward the beach the board tips in and stays with the water, all the way down: a drop. Whoever wants to fly there holds.
      const tips = !hold && this.vel.z < -1.5 && s.H > 2.7 && s.d < 200 && this.u > U.LOW && this.u < U.CREST + 2;
      if (tips && this.u > U.TIP) this.rush = 1;
      if (drop > 0 && !tips) { // is there really air under the board, a moment from now?
        this._try = 0.05; const t = 0.38, q = w.under(this.p.x + (this.vel.x + C.x) * t, this.p.z + (this.vel.z + C.z) * t, this._pr), y = this.p.y + this.vel.y * t - 6.2 * t * t; if (y - q.y > 0.4) { this._fly(s, 0); }
      }
    }
  }

  // What the streaming sea adds. Across the board's heading the water always takes it
  // along, so the wake lies straight behind; along it only where that helps, so a
  // board that heads for the beach is never held back. A breaking face, and white
  // water, travel with the frame: there it is nothing.
  _stream(dt, s, onFace, lipOn) {
    const f = this.wave.flow, v = Math.hypot(this.vel.x, this.vel.z) || 1, c = this.vel.x / v, n = this.vel.z / v, still = 1 - this.foam;
    const across = Wave.open(this.u) * still, ahead = n > 0 ? (1 - onFace) * (lipOn ? 0 : 1) * smooth(0.72, 0.36, Math.abs(s.eU.y)) * still : 0;
    const C = this.carry, p0 = C.x * c + C.z * n; C.x = damp(C.x, f * n * c * (ahead - across), 2.6, dt); C.z = damp(C.z, f * (n * n * ahead + c * c * across), 2.6, dt);
    // whoever runs at a wave from the front brings that way along up the face
    if (n > 0.5 && this.u > U.TROUGH - 1 && this.u < U.LIP) this.boost += 0.7 * Math.max(0, p0 - C.x * c - C.z * n) * smooth(2.0, 3.4, s.H);
  }
  // Coming out of a turn in open water gives back what the rail has gathered: from
  // turn to turn there is a beat, and whoever finds it is faster than straight ahead.
  _rhythm(dt, om, guide, vf) {
    const a = this._arc, same = om * a >= 0; if (Math.abs(om) > 0.7 && same) { this._arc = a + om * dt * (1 - guide); return; }
    if (Math.abs(a) > 0.5 && guide < 0.5) { const pay = smooth(0.5, 1.6, Math.abs(a)) * smooth(5.2, 3.0, Math.abs(a)) * smooth(7, 12, vf) * smooth(21, 15, vf); this.boost += 1.7 * pay; this.crouch.kick(-3.2 * pay); }
    this._arc = 0;
  }
  // Is there land in the way? Looks along the path over the ground for the next two
  // seconds and says which way to turn (+1 right, -1 left), how urgently (c), and
  // pushes (x, z in m/s) if a rock should come closer than a board's length after all.
  _shore(dt) {
    const o = this._sh, w = this.wave; if (!w.world) return o; if ((this._shT -= dt) > 0) return o; this._shT = 0.035;
    const q = this._so, d0 = w.world.shore(this.p.x, this.p.z, q).d, vx = this.vel.x + this.carry.x, vz = this.vel.z + this.carry.z - w.flow; o.x = o.z = 0; o.d = d0; o.nx = q.nx; o.nz = q.nz;
    if (d0 > 95) { o.c = o.turn = 0; return o; }
    if (d0 < TUNE.scrape) { const k = Math.min(16, (TUNE.scrape - d0) * 9) + Math.max(0, -(vx * q.nx + vz * q.nz)) * smooth(TUNE.scrape, 0.8, d0); o.x = q.nx * k; o.z = q.nz * k; }
    const c = this._path(vx, vz); if (c > 0) { // which way is it shortest into the open? Once turning, stay with it; if there is nothing in it, the way the player leans
      let best = 1e9, turn = 1; for (let i = 0; i < 8; i++) { const m = i & 1 ? 1 : -1, a = m * (0.3 + 0.35 * (i >> 1)), k = Math.cos(a), n = Math.sin(a), e = this._path(vx * k - vz * n, vx * n + vz * k) + 0.32 * Math.abs(a) - 0.16 * m * o.turn - 0.10 * m * clamp(this.steer, -1, 1); if (e < best) { best = e; turn = m; } }
      o.turn = turn;
    } else o.turn = 0;
    o.c = c; return o;
  }
  // how badly a way over the ground (m/s) runs into rock: 0 clear .. 1 now
  _path(vx, vz) {
    const w = this.wave.world, q = this._so; let c = 0; for (let t = 0.12; t < 2.5; t += 0.26) { const e = smooth(2.4, 0.8, t); if (e > c) c = Math.max(c, e * smooth(TUNE.shore + 3, TUNE.shore, w.shore(this.p.x + vx * t, this.p.z + vz * t, q).d)); } return c;
  }

  // Steer -> desired turn rate on a face. All the kindness lives here.
  _line(dt, steer, vf, d, slot, cap, canLaunch, hold, s, lipOn) {
    const T = TUNE, u = this.u, th = this.th, big = smooth(2.2, 3.6, s.H);
    // trim: long lazy lines across the middle of the face
    // (left alone for a while it swings wider, down for speed and up to spend it)
    const lazy = smooth(1.5, 5, this._idle) * smooth(9, 13, d) * (1 - slot), weave = (0.62 + 0.75 * lazy) * Math.sin(this.t * 0.83) + 0.25 * Math.sin(this.t * 1.37 + 1.1);
    // (between two waves: a bend toward the one behind, so whoever waits is picked up)
    const trim = lerp(clamp((U.MID - 0.3 + weave - (u > U.CREST + 0.6 ? u - P : u)) * 0.20, -0.45, 0.36) * (0.4 + 0.6 * big), 0.45, Wave.open(u));
    let target = trim;
    if (steer > 0) {
      // at the lip without the speed to fly: float, then fall away and try again
      const stuck = lipOn && u > cap - 0.35 && this.vb < 2.7; if (stuck) this._lipTired = 1; else if (u < U.MID + 0.5 || !lipOn) this._lipTired = 0;
      const climb = lerp(T.climb * DEG, -40 * DEG, this._lipTired);
      target = lerp(trim, climb, steer ** 0.8);
    } else this._lipTired = 0;
    if (steer < 0) {
      // a dive spends itself at the bottom: the trough scoops you up and gives
      // the turn back once you are on the face again
      if (!this._left) { this._left = true; this._leftT = 0; this._heavy = hold ? 1 : 0; this._dive = smooth(U.TROUGH - 0.2, U.LOW + 0.6, u) * 0.8 + 0.2; }
      // with room behind us, a long unweighted turn comes all the way round: a
      // cutback. Weight on (hold) keeps the drop straight and fast instead.
      this._leftT += dt; this._heavy = damp(this._heavy, hold ? 1 : 0, 10, dt);
      const back = this._back = this.pocket * smooth(12.5, 18, d) * smooth(8, 11, vf) * smooth(-0.6, -1, steer) * smooth(0.12, 0.4, this._leftT) * (1 - this._heavy) * (1 - this._commit);
      const want = u > U.MID + 0.1 ? 1 : u < lerp(U.LOW + 0.25, U.LOW - 0.6, back) && this.vb < 1 ? 0 : this._dive > 0.5 ? 1 : 0; this._dive = damp(this._dive, want, want ? 6 : 8, dt);
      const scoop = lerp(38, 15, smooth(U.TROUGH, U.MID - 0.2, u)) * DEG;
      target = lerp(trim, lerp(scoop, -(T.dive + T.cut * back) * DEG, this._dive), (-steer) ** 0.8);
      // still leaning on it past straight down: carry it level across the face, all the way back to the white water
      if (!this._round && back > 0.3 && steer < -0.9 && this._leftT > 0.7 && th < -85 * DEG && slot < 0.1) { this._round = true; this._roundT = 0; }
      if (this._round) { this._back = 1; target = -PI - clamp((U.MID - 0.4 - u) * 0.30, -0.5, 0.35); if (d < 7) this._rebound(vf); else if ((this._roundT += dt) > 1.3) { this._round = false; this._commit = 1; } }
      // and whoever keeps leaning down in the trough means it: the wave lets go, the turn runs out over open water
      else if (u < U.LOW && steer < -0.8 && slot < 0.1) { if ((this._lowT += dt) > 0.8) this._commit = Math.min(1, this._commit + dt / 0.25); } else this._lowT = 0;
    } else {
      this._lowT = 0; this._left = false; this._back = 0; this._commit = damp(this._commit, 0, 3, dt);
      // let go once the board has come all the way round, and it runs on to the white water by itself, which sends it back
      if (this._round) { if (d < 8) this._rebound(vf); else if (steer > 0.25) { this._round = false; this._cut = 1.6; } else if (d > 26 || (this._roundT += dt) > 1.6) this._round = false; else target = -PI - clamp((U.MID - 0.4 - u) * 0.30, -0.5, 0.35); }
    }
    // the foam throws you round: the second half of the figure eight is a gift
    if (this._reb > 0) { this._reb -= dt; this._back = 0; if (th > 20 * DEG && th < 52 * DEG) this._reb = 0; return (38 * DEG - th) * T.headGain; }
    if (slot > 0) {
      // in the tube steering picks a line, high or low, and the board holds it
      const line = U.LOW + 1.0 + (steer > 0 ? 1.15 : 1.25) * steer + 0.22 * Math.sin(this.t * 1.9);
      target = lerp(target, clamp((line - u) * 0.36, -0.62, 0.55), slot);
    }
    // hands off high on the face: the board levels out along the lip by itself
    const level = this._level = (1 - Math.abs(steer)) * smooth(U.HIGH - 1.2, U.LIP - 0.6, u) * smooth(0.0, 0.5, th) * (canLaunch || !lipOn ? 0 : 1);
    // headings live on a circle: a cutback aims past straight back, so measure the way the turn is going
    let e = target - th; if (this._round || this._back > 0.3) { while (e > 0.6) e -= TAU; } else if (this._cut > 0) { while (e < -0.6) e += TAU; } else if (Math.abs(e) > PI) e = wrapPi(e);
    return e * T.headGain * lerp(0.42, 1, Math.max(Math.abs(steer), level));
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
    if (this.pocket > 0.4 && this.u > U.LIP - 0.6 && this.u < U.TIP && Math.abs(this.th) < 0.6) { this.floatT += dt; if (this.floatT > 0.42 && !this._fl) { this._fl = true; this.bus.emit('floater', { p: { ...this.p } }); } }
    else if (this.u < U.HIGH) { this.floatT = 0; this._fl = false; }
    // off the top: the whip, then a slingshot back down the face
    if (Math.abs(this.steer) > 0.2 && this.pocket > 0.3 && high > 0.3 && this._om < -2.4 && this.th < 0.5 && this.snapT > 0.8 && this._wasUp) {
      this.snapT = 0; this._wasUp = false; const power = (1 - Math.exp(-Math.max(0, Math.abs(this._om) * vf - 14) / 40)) * lerp(0.7, 1, high);
      this.boost += 1.4 + 2.4 * power; this.crouch.kick(-2.5 * power); this.bus.emit('snap', { power, p: { ...this.p }, high });
    }
    if (this.th > 0.6) this._wasUp = true; else if (this.u < U.LOW + 0.4) this._wasUp = false;
    if (this.pocket > 0.3 && this.th < -115 * DEG && !this._cb) { this._cb = true; this.bus.emit('cutback', { p: { ...this.p }, power: sat(vf / 16) }); }
    if (Math.abs(this.th) < 60 * DEG) this._cb = false;
    // bottom turn: load banked in the rail comes back as projection up the face
    if (this._om > 0.8) this._bank = Math.min(1, this._bank + low * Math.abs(this.carve) * 0.55 * dt); else this._bank = damp(this._bank, 0, 5, dt);
    if (this._bank > 0.08 && this.th > 0.42) { this.boost += 1.7 * this._bank; this._bank = 0; }
    // carve starts are announced with the size the turn is heading for, carve ends with what it became
    const g = Math.abs(this.carve), carving = g > 1.35, isLow = low > 0.2 || this.u < U.LOW + 0.5;
    if (carving && !this._carving) { this._cd = Math.sign(this.carve); this._cg = g; this._ct = 0; this.bus.emit('carve', { dir: this._cd, power: sat(Math.max(g, Math.abs(this._want) * vf / 9.8) / 5.5), p: { ...this.p }, low: isLow }); }
    const was = this._carving; this._carving = carving || (was && g > 0.8 && Math.sign(this.carve) === this._cd);
    if (was) { this._cg = Math.max(this._cg, g); this._ct += dt; if (!this._carving) this.bus.emit('carveEnd', { dir: this._cd, power: sat(this._cg / 5.5), time: this._ct, p: { ...this.p }, low: isLow }); }
    // tube
    const cov = cover * smooth(U.TROUGH - 1.6, U.TROUGH - 0.4, this.u) * smooth(U.TIP + 0.5, U.LIP + 0.8, this.u);   // under the lip, not on top of it or behind the wave
    this.tube = damp(this.tube, cov, 7, dt);
    if (!this.inTube && cov > 0.6) { this.inTube = true; this.tubeT = 0; this.tubeDeep = 0; this.bus.emit('tubeEnter', { p: { ...this.p } }); }
    if (this.inTube) {
      this.tubeT += dt; this.tubeDeep = Math.max(this.tubeDeep, -d);
      if (cov < 0.18) { this.inTube = false; if (this.tubeT > 1.2) this._spit = 3.4 + 0.35 * Math.min(8, this.tubeT) + 0.38 * Math.min(10, this.tubeDeep); this.bus.emit('tubeExit', { time: this.tubeT, deep: this.tubeDeep, p: { ...this.p } }); }
    }
  }
  // returns true when letting go threw us into the air
  _release(s) {
    const ch = this.charge; if (ch < 0.12) return false;
    if (this.pocket > 0.45 && this.u < U.TIP) { if (this.u > U.HIGH - 0.9 && this.vb > 1.5) { this.pop = ch; this.popT = 0; return false; } }
    else if (this.vel.y > 0.9) { // off the rise of a swell, any swell. The later the better: best when the water ahead is about to fall away
      const t = 0.3, q = this.wave.under(this.p.x + (this.vel.x + this.carry.x) * t, this.p.z + (this.vel.z + this.carry.z) * t, this._pr), late = smooth(-0.35, 0.75, this.p.y + this.vel.y * t - q.y); this._fly(s, ch * lerp(0.5, 1.15, late)); return true; }
    // Best when let go at the bottom as the nose starts to come round. Early or
    // late still pays something, so the sweet spot is found by feel.
    const place = Math.max(smooth(U.MID + 1.1, U.LOW + 0.5, this.u) * smooth(U.FLAT, U.TROUGH - 0.9, this.u), 0.55 * (1 - this.pocket));
    const rising = 0.35 + 0.65 * smooth(-0.85, -0.1, this.th), q = place * rising;
    const fresh = smooth(0.15, 1.1, this.t - this._pumpAt); this._pumpAt = this.t;   // rhythm pays, hammering does not
    this.boost += ch * fresh * (TUNE.pumpBase + TUNE.pumpGain * q) * (this.tube > 0.4 ? 0.7 : 1); if (this.inTube) this.drive = Math.min(1, this.drive + 0.6 * ch);
    this.crouch.kick(-3.4 * ch); this.bus.emit('pump', { q, charge: ch, p: { ...this.p } }); return false;
  }

  // --------------------------------------------------------------------- air
  // off the open water: nothing pulls you home, the arc is yours
  _fly(s, pop) {
    this.mode = 'air'; this._free = true; this._bump = 0; this._airReset(s); const v = Math.hypot(this.va, this.vb);
    // out deep the swell throws harder; whatever adds up, nobody leaves for the moon
    const w = this.wave.world, deep = w ? smooth(1.08, 1.5, w.swell(this.p.x, this.p.z)) : 0, vy = this.vel.y; this._lift = 0.5 + 0.35 * Math.max(0, vy) * smooth(4, 1, vy) + (pop ? 1.1 + 1.9 * pop : 0) + 2.6 * deep * smooth(1.4, 3.6, vy);
    this._lift -= 0.7 * Math.max(0, vy + this._lift - 10.5 - 2 * deep); this._wind = lerp(0, 380, smooth(5.5, 9, this.vel.y + this._lift)) * DEG; this._pending = !pop && this.holding && this.charge > 0.2 ? this.charge : 0; this.holding = false;
    this._pr.u = this.u; this._pr.k = this.k; this.airEta = 0.5; this._foresee(); this._foresee(); this._foresee();
    this.bus.emit('launch', { speed: v, up: Math.max(0, this.vel.y + this._lift), pop, open: true, p: { ...this.p } });
  }
  // where a free arc comes down: guess a time, look at the water there, correct the guess
  _foresee() {
    const w = this.wave, e = this.airEta, C = this.carry, vx = this.vel.x + C.x, q = w.under(this.p.x + vx * e, this.p.z + (this.vel.z + C.z) * e, this._pr); this.airEta = lerp(e, this._eta(q.y), 0.8);
    this._lx = this.p.x + vx * e; w.sample(this._lx, q.u, this.q, q.k); copy3(this._lp, this.q.p);
  }
  _airReset(s) {
    this.airT = 0; this.sinceLaunch = 0; this.spin = this.spinV = this.flip = this.flipV = 0; this.grab = 0; this.grabT = 0; this.y0 = this.p.y; this.airPeak = 0; copy3(this.nLaunch, s.n); copy3(this.nLand, s.n); this.tube = 0; this.popT = 9; this.boost = 0; this._spit = 0;
    this._steerAtLaunch = true; this._keyed = this.steer < 0 ? -1 : 1; this._soft = 0.3; this.crouch.kick(-4.5); copy3(this.airDir, this.vel); this.floatT = 0; this._fl = false; this._round = false; this._reb = 0; this._commit = 0;
  }
  _launch(s) {
    if (this.closing > 0.3) { const c = this.closing; this.closing = 0; this.vel.y = Math.min(this.vel.y + 1.5 + 1.5 * c, 12.5); this.vel.z = Math.max(this.vel.z, 6); return this._fly(s, Math.max(0.5, this.popT < 0.35 ? this.pop : 0)); }   // the last of the wall throws you: over the closing lip and out the back
    if (this._upT > 2.6) { this._upT = 0; this.vel.y += 1.2; this.vel.z = Math.max(this.vel.z, 5.5); return this._fly(s, this.popT < 0.35 ? this.pop : 0.35); }   // kept pointing at the sea through a whole bounce: over the back we go
    const T = TUNE; this._free = false; this._bump = 0; this.vel.x += this.carry.x; this.vel.z += this.carry.z; set3(this.carry, 0, 0, 0); this.mode = 'air'; this.airT = 0; this.sinceLaunch = 0; this.spin = this.spinV = this.flip = this.flipV = 0; this.grab = 0; this.grabT = 0;
    const pop = this.popT < 0.35 ? this.pop : 0; this._pending = this.holding && this.charge > 0.2 ? this.charge : 0;
    const v = Math.hypot(this.va, this.vb);
    // The lip gives small climbs a hand and rounds off the biggest ones; the
    // difference is fed in over the first tenth of a second.
    this._lift = lerp(1.6, -1.3, smooth(2, 11, this.vel.y)) + T.popGain * pop + 0.7 * Math.max(0, s.H - 5.6);   // a set wave throws harder
    this.y0 = this.p.y; this.airPeak = 0; copy3(this.nLaunch, s.n); copy3(this.nLand, s.n); this.tube = 0; this.popT = 9; this.boost = 0;
    this._steerAtLaunch = true; this._keyed = 1; this._wind = lerp(0, 380, smooth(7.0, 10.4, this.vel.y + this._lift)) * DEG; this._soft = 0.3; this.crouch.kick(-4.5); copy3(this.airDir, this.vel); this.floatT = 0; this._fl = false; this._spit = 0; this._aimLand(); this.airEta = this._eta(this._lp.y);
    this.bus.emit('launch', { speed: v, up: this.vel.y + this._lift, pop, p: { ...this.p } });
  }
  _aimLand() { // the patch of face we are coming home to, and the lip we have to clear on the way
    const w = this.wave, eta = this.airEta, S = this.side, k = this.k; this._lx = S * Math.max(S * (this.p.x + this.vel.x * eta), S * w.peelX + w.peelSpeed * eta + 6); w.sample(this._lx, U.HIGH - 1.0, this.q, k); copy3(this._lp, this.q.p);
    const g = w.point(this._lx, U.LIP + 1.5, this._gate, k), z = g.z, y = g.y; w.point(this._lx, U.TIP, g, k); g.z = Math.min(z, g.z) - 0.42; g.y = y;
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
    const q = this.q; let eta;
    if (this._free) {
      this._foresee(); eta = this.airEta;
      // the last moment of a fall bends into the water like the foot of a ramp: what was down becomes ahead
      const n = q.n, vx = this.vel.x, vz = this.vel.z, vy = this.vel.y, C = this.carry, along = -(n.x * (vx + C.x) + n.z * (vz + C.z)) / Math.max(0.4, n.y) - 1.6, flare = smooth(0.42, 0.1, eta);
      if (flare > 0 && vy < along) { const y = this.vel.y = damp(vy, along, 11 * flare, dt), h2 = vx * vx + vz * vz, k = Math.sqrt((h2 + 0.8 * Math.max(0, vy * vy - y * y)) / Math.max(1, h2)); if (h2 * k * k < T.vMax * T.vMax) { this.vel.x *= k; this.vel.z *= k; } }
    }
    else {
      // --- guidance: a cubic that meets the face moving parallel to it
      // First over and around the lip, then down the face.
      this._aimLand(); eta = this.airEta = this._eta(this._lp.y); const G = this._gate, slope = q.eU.z / Math.max(0.35, q.eU.y), above = this.p.y > G.y || this.vel.y > 0;
      const n = Math.max(above ? this._eta(G.y) : eta, 0.1), zT = above ? G.z : this._lp.z, vzT = clamp(this._vyAt(above ? G.y : this._lp.y) * slope, -10, 0) * (above ? 0.78 : 0.95);
      const az = clamp(6 * (zT - this.p.z) / (n * n) - (4 * this.vel.z + 2 * vzT) / n, -30, 30) * smooth(0, 0.12, this.airT); this.vel.z += az * dt;
      const S = this.side, vxw = clamp(w.peelSpeed * 0.95, 8.5, 13); let vx = this.vel.x * S; vx = damp(vx, vxw, vx < vxw ? 1.8 : 0.08, dt); this.vel.x = vx * S;
    }
    // land in the way bends the flight as it bends the ride
    const sh = this._shore(dt), C = this.carry; if (sh.c > 0) {
      if (!this._free && sh.c > 0.15) { this._free = true; this._pr.u = this.u; this._pr.k = this.k; }   // no way home past a rock
      const a = sh.turn * 3 * sh.c * dt, c = Math.cos(a), n = Math.sin(a), x = this.vel.x, z = this.vel.z, k = 9 * sh.c * sh.c * smooth(9, 3, sh.d) * dt, into = Math.min(0, x * sh.nx + (z - w.flow) * sh.nz); this.vel.x = x * c - z * n - k * into * sh.nx; this.vel.z = x * n + z * c - k * into * sh.nz;
    }
    addScaled3(this.p, this.vel, dt); this.p.x += (C.x + sh.x) * dt; this.p.z += (C.z + sh.z) * dt; this.x = this.p.x;
    this.airPeak = Math.max(this.airPeak, this.p.y - this.y0);
    this._tricks(dt, input, hold, eta);
    const near = smooth(0.5, 0.16, eta);
    this.compress = clamp(this.crouch.step(dt, clamp(0.35 + 0.5 * this.grab - 0.25 * near + 0.1 * Math.abs(this.spinV) / 6, 0, 1)), -0.1, 1.2);
    this.lean = damp(this.lean, 0, 4, dt); this.carve = damp(this.carve, 0, 8, dt); this.spray = damp(this.spray, 0, 10, dt); this.load = damp(this.load, 0, 8, dt); this.slip = damp(this.slip, 0, 8, dt); this.foam = damp(this.foam, 0, 5, dt); this.tube = damp(this.tube, 0, 6, dt); this.rail = damp(this.rail, 0, 9, dt); this.omega = this._om = 0; this.pocket = damp(this.pocket, this._free ? 0 : 1, 3, dt);
    this.charge = 0; this.holding = false; this._left = false; this._lipTired = 0;
    // --- orientation: board follows the arc, normal rolls from launch to landing
    this.nLand.x = damp(this.nLand.x, q.n.x, 6, dt); this.nLand.y = damp(this.nLand.y, q.n.y, 6, dt); this.nLand.z = damp(this.nLand.z, q.n.z, 6, dt);
    this._orient(dt);
    // --- touch down
    if (this._free) {
      const S = w.under(this.p.x, this.p.z, this._pr2 || (this._pr2 = { u: 0, k: 0, y: 0 })), st = w.state(this.p.x, S.k);
      if (this.airT > 0.1 && this.vel.y < 1.5) {
        if (st.ho > 0.3 && st.d < 10 && st.d > -22) { // near a throwing lip the water can be above us as well as below
          const pr = w.project(this.p.x, this.p.y, this.p.z, 0, P - 0.01, null, S.k); if (pr.dist < 0.06 || (pr.side < 0 && pr.dist < 1.1)) { this.k = S.k; this._land(pr.u, hold); }
        } else if (this.p.y <= S.y + 0.05) { this.k = S.k; this._land(S.u, hold); }
      } else if (this.p.y < S.y) { const up = Math.min(S.y - this.p.y, 7 * dt); this.p.y += up; this.vel.y = Math.max(this.vel.y, 2); }
      if (this.mode === 'air') this.k = S.k;
    } else if (this.airT > 0.16 && this.vel.y < 0.5) {
      const pr = w.project(this.p.x, this.p.y, this.p.z, U.FLAT, U.LIP, null, this.k);
      const real = pr.u < U.LIP - 0.05;                       // the end of the search range is not a hit
      if (real && (pr.dist < 0.06 || (pr.side < 0 && pr.dist < 1.1))) this._land(pr.u, hold);
      else if (!real && pr.dist < 1.2) this.vel.z -= 22 * dt;  // skim off the lip, back to the face
      else if (this.p.y < 0.05) this._land(pr.u, hold);
    }
  }
  _vyAt(y) { const v = this.vel.y; return -Math.sqrt(Math.max(4, (v > 0 ? 0 : v * v) + 2 * T9 * Math.max(0, this.p.y + (v > 0 ? v * v / (2 * T9) : 0) - y))); }
  _tricks(dt, input, hold, eta) {
    const T = TUNE, steer = this.steer, pitch = clamp(input.pitch || 0, -1, 1);
    if (steer * this._keyed < 0.3) this._steerAtLaunch = false;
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
    const w = this.wave, free = this._free; this.u = free ? u : clamp(u, U.FLAT + 0.2, U.LIP - 0.2); const s = w.sample(this.x, this.u, this.s, this.k);
    // the water takes over again what it carried before
    const v3d = this.vel, C = this.carry; if (free) { const across = Wave.open(this.u), v = Math.hypot(v3d.x, v3d.z) || 1, c = v3d.x / v, n = v3d.z / v, ahead = n > 0 ? 1 : 0, x = w.flow * n * c * (ahead - across), z = w.flow * (n * n * ahead + c * c * across); v3d.x += C.x - x; v3d.z += C.z - z; C.x = x; C.z = z; }
    const vn = dot3(v3d, s.n), ax = dot3(v3d, s.eX), b = dot3(v3d, s.eU); if (free) this.side = ax >= 0 ? 1 : -1; const a = ax * this.side;
    const half = Math.round(this.spin / PI), sErr = Math.abs(this.spin - half * PI), fErr = Math.abs(wrapPi(this.flip)), flips = Math.round(Math.abs(this.flip) / TAU);
    const info = { air: this.airT, peak: this.airPeak, half: Math.abs(half), dir: Math.sign(half), flips, flipDir: Math.sign(this.flip), grabT: this.grabT, grabKind: this.grabKind, grab: GRABS[this.grabKind], impact: -vn, open: free };
    if ((sErr > 62 * DEG || fErr > 70 * DEG) && this.airT > 0.5) return this._wipe(info);
    const q = sat(1 - sErr / (50 * DEG)) * sat(1 - fErr / (62 * DEG)); this.landQ = q;
    // the face is a downhill transition: the fall becomes speed
    const total = len3(v3d), tang = Math.hypot(a, b), v = Math.min(TUNE.vMax, Math.max(tang, total * lerp(0.86, 0.97, q)));
    const th = free ? Math.atan2(b, a) : clamp(Math.atan2(b, a), -68 * DEG, 35 * DEG); this.va = v * Math.cos(th); this.vb = v * Math.sin(th); this.th = th; this.omega = this._om = 0; this._free = false; this.boost = 0.6 * q + (hold ? 0.6 : 0);
    this.revert = (Math.abs(half) % 2) * PI * (Math.sign(half) || 1); this.spin = this.flip = this.spinV = this.flipV = 0; this.grab = 0;
    this.mode = 'ride'; this.sinceLand = 0; this._at.k = NaN; this.holding = hold; this.charge = hold ? 0.4 : 0; this._reb = 0; this._round = false; this._sink = Math.min(0.75, 0.22 + 0.11 * this.airPeak); this.crouch.kick(5.0 + Math.min(8, this.airPeak * 1.3 - vn * 0.5));  // the knees take the whole fall: deep within a tenth, tall again after half a second
    this._wasUp = false; this._pending = 0; this._bank = 0; this._dive = 1; this._lipTired = 1;  // a held climb first falls with the wave, then rises again
   
    set3(this._off, this.p.x - s.p.x, this.p.y - s.p.y, this.p.z - s.p.z); this._setVel(); this._soft = 0.3; this._orient(1 / 120);
    this.bus.emit('land', { ...info, q, p: { ...this.p } });
  }

  // ------------------------------------------------- a dunk, not a punishment
  _wipe(info = {}) { this.mode = 'under'; this.underT = 0; this.bus.emit('wipeout', { ...info, p: { ...this.p } }); this.grab = 0; this.holding = false; this.charge = 0; this.boost = 0; this.wipeSpin = (Math.sign(this.spinV) || 1) * 3; }
  _under(dt) {
    this.underT += dt; const w = this.wave, S = this.side, on = w.dAt(this.x, this.k) < 90 && w.sideAt(this.x, this.k) === S;
    const v = on ? S * w.peelSpeed : this.vel.x * 0.98; this.vel.x = damp(this.vel.x, v, 5, dt); this.x += this.vel.x * dt; this.vel.y = damp(this.vel.y, 0, 3, dt); this.vel.z = damp(this.vel.z, 0, 3, dt);
    if (on) this.x = damp(this.x, w.peelX + S * 13, 1.2, dt);
    const sh = this._shore(dt); if (sh.d < 14) this.x += (sh.nx < 0 ? -1 : 1) * 11 * smooth(14, 5, sh.d) * dt;   // rocks come past while you are down there: out of their way
    if (!(this.u >= 0)) this.u = U.LOW; this.u = damp(this.u, on ? U.LOW - 0.6 : clamp(this.u, U.FLAT, U.BACK + 1), 2.5, dt);
    const s = w.sample(this.x, this.u, this.s, this.k); this.p.x = this.x; const dep = Math.sin(sat(this.underT / 2.1) * PI);
    this.p.y = damp(this.p.y, s.p.y - 1.5 * dep, 5, dt); this.p.z = damp(this.p.z, s.p.z, 4, dt); this.spray = 0; this.tube = damp(this.tube, 0, 4, dt); this.carve = this.lean = 0;
    if (this.underT > 2.1) { const px = this.p.x, py = this.p.y, pz = this.p.z; this.reset(this.x, on ? U.LOW + 0.3 : this.u, 11.5, 0.12, S, this.k); set3(this._off, px - this.s.p.x, py - this.s.p.y, pz - this.s.p.z); set3(this.p, px, py, pz); this.crouch.x = 1; this.sinceLand = 0; this.bus.emit('resurface', { p: { ...this.p } }); }
  }

  // Board frame in world space (before spin/flip/revert, which visuals apply)
  _orient(dt) {
    const F = this.fwd, N = this.up, a = this._f, b = this._u;
    if (this.mode === 'ride') {
      const s = this.s, c = Math.cos(this.th) * this.side, n = Math.sin(this.th);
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
