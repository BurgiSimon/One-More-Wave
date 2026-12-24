// A relaxed ghost at the controls. Rides behind the title screen, takes over
// when you put the controller down, and doubles as the test rider. It only
// ever produces the same inputs a player has, and it surfs in phrases: come
// down, bottom turn, do one thing at the top, breathe. Behind the title it stays
// with its wave. In play it wanders: after a while on a wave it turns off, crosses
// the swell, over the back or down and out in front, and takes the next one the
// other way.
import { clamp, damp, lerp, rng, smooth, wrapPi } from './mathx.js';
import { U } from './wave.js';

// what to do at the top of the next climb, by kind of wave: [name, weight]
const IDEAS = {
  mellow: [['cutback', 5], ['cruise', 3], ['snap', 2], ['air', 3]],
  wall: [['snap', 4], ['cutback', 2], ['cruise', 2], ['float', 1.5], ['air', 5]],
  ramp: [['air', 11], ['snap', 2], ['float', 1]],
  barrel: [['cruise', 3], ['snap', 1]],
};
const CALM = { air: 0.45, cruise: 1.8, cutback: 1.6 };   // behind the title: longer lines, fewer fireworks

export class Autopilot {
  constructor(seed = 3) { this.r = rng(seed); this.phase = 'glide'; this.t = 0; this.plan = 'cruise'; this.last = ''; this.len = 1.2; this.s = 0; this.trick = null; this.out = { steer: 0, hold: false, pitch: 0 }; this.way = 0; this.led = 0; this.f = 0; this.ridden = 0; this.dry = 0; this.trip = null; this.stay = 24 + 20 * this.r(); }
  _go(phase, len = 9) { this.phase = phase; this.t = 0; this.len = len; }
  _idea(kind, d, calm) {
    const L = IDEAS[kind] || IDEAS.wall; let sum = 0; const w = ([n, k]) => (n === this.last ? 0.25 : 1) * (calm ? CALM[n] || 1 : 1) * (n === 'cutback' && d < 13 ? 0.1 : 1) * k;
    for (const e of L) sum += w(e); let x = this.r() * sum; for (const e of L) { x -= w(e); if (x <= 0) return (this.last = e[0]); } return 'snap';
  }
  _pickTrick(eta) { // rotation in half turns, or a flip, or just a long grab
    const x = this.r(), dir = this.r() < 0.5 ? -1 : 1, big = eta > 1.75; let half = big ? [0, 1, 2, 3, 3, 4][Math.floor(this.r() * 6)] : [0, 1, 1, 2, 2][Math.floor(this.r() * 5)]; const flip = big && x < 0.14;
    return { half: flip ? 0 : half, dir, flip, grab: half === 0 ? !flip : this.r() < 0.65, from: 0.2 + 0.2 * this.r() };
  }
  // Turn off: `to` +1 out to sea, -1 toward the beach; `over` lines are jumped on the way before one is taken
  _off(r, to, way, over = 0) { this.trip = { to, way, over, k: r.k, t: 0, set: false }; this.phase = 'home'; this.ridden = 0; this.stay = 26 + 24 * this.r(); }
  // across the lines until there is a face to take. Returns what to hold, or null once it is over
  _cross(dt, r, dir) {
    const T = this.trip, w = dir.wave, b = w.breakAt(r.x, r.k), d = b ? b.d(r.x) : 999, face = r.u > 5.4 && r.u < 12.5, there = T.to * (r.k - T.k) > 0; T.t += dt;
    if (!T.set && b && d > 0 && d < 55 && there) { T.way = b.side(r.x); T.set = true; }     // something is standing there already: go its way, and stay with that
    const along = T.way > 0 ? 0 : Math.PI, take = there && d > -4 && (T.over < 1 || T.to < 0);
    if (take && face && Math.abs(wrapPi(along - r.theta)) < 0.8) { this.trip = null; this.way = T.way; this.dry = -4; return null; }
    if (T.t > 24) { this.trip = null; this.way = r.side; return null; }
    if (there && T.to > 0 && r.u > 17 && r.mode === 'ride') { T.k = r.k; T.over--; T.set = false; }       // jumped that one
    // straight across, bending into the wave's own direction where it is to be taken: in the trough coming in, down the face coming over
    const turn = take ? (T.to > 0 ? smooth(0.2, 3.6, r.u) * (r.u < U.LIP ? 1 : 0) : smooth(U.CREST, U.HIGH, r.u) * (r.u > U.TROUGH ? 1 : 0)) : 0, lead = lerp(T.to > 0 ? 1.2 : 1.05, 0.2, turn), off = wrapPi((T.way > 0 ? T.to * lead : Math.PI - T.to * lead) - r.theta), top = d < 60 && d > 0 ? U.LIP : 15.4, own = T.to > 0 && !there && r.pocket > 0.3;   // leaving our own wave over the top takes conviction
    this.s = damp(this.s, own ? r.side : clamp(off * 1.5, -1, 1), 8, dt); return T.to > 0 && r.u > 5.4 && r.u < 15.4 && r.vb > 3 ? r.u + r.vb * 0.05 < top : false;
  }
  update(dt, r, dir) {
    const o = this.out, kind = dir.cur ? dir.cur.kind : 'wall'; this.t += dt; let steer = 0, hold = false, pitch = 0;
    // Somebody else has the board? Then keep the hands where theirs are, so that taking over is never felt.
    if (r.mode !== 'under') { this.f = damp(this.f, o.steer, 13, dt); this.led = Math.abs(r._sf - this.f) > 0.3 ? 0 : this.led + dt; }
    if (this.led < 0.5) { this.s = this.f = r._sf; this.way = r.side; this.trip = null; this.ridden = this.dry = 0; this.phase = 'home'; this.trick = null; o.steer = this.s; o.hold = false; o.pitch = 0; return o; }
    if (r.mode === 'air') {
      const k = this.trick || (this.trick = this._pickTrick(r.airEta)); this.phase = 'air';
      const turned = Math.abs(r.spin) + Math.abs(r.spinV) * 0.42; if (k.half && r.airT > 0.1 && r.airEta > 0.4 && turned < k.half * Math.PI) steer = k.dir;
      if (k.flip && r.airT > 0.12 && Math.abs(r.flip) + Math.abs(r.flipV) * 0.5 < 5.6) pitch = 1;
      hold = k.grab && r.airT > k.from && r.airEta > 0.38;
      if (this.trip && !r._free && this.trip.to > 0) { steer = r.side; pitch = 0; hold = false; }   // still on our own wave: keep pointing at the sea
    } else if (r.mode === 'ride') {
      // stay true to the wave: if a turn went too far, or it is behind or far in front of us, come back to the line first
      if (this.trip) { this.trick = null; const h = this._cross(dt, r, dir); if (h !== null) { o.steer = this.s; o.hold = h; o.pitch = 0; return o; } }
      const way = this.way = dir.with > 0.4 && r.pocket > 0.5 ? dir.wave.dir : this.way || r.side, off = wrapPi((way > 0 ? 0 : Math.PI) - r.theta);
      if (r.side !== way || (r.pocket < 0.2 && Math.abs(off) > 1.2)) { this.trick = null; if (this.phase !== 'home') this._go('home'); this.s = damp(this.s, clamp(off * 1.6, -1, 1), 10, dt); o.steer = this.s; o.hold = false; o.pitch = 0; return o; }
      if (this.phase === 'home') this._go('glide', 0.6);
      if (r.pocket > 0.5) { this.ridden += dt; this.dry = 0; } else this.dry += dt;
      if (!dir.calm && !(r.closing > 0.1)) {
        if (this.dry > 3.5) { this.dry = 0; this._off(r, 1, way); }                            // nothing here: go and look
        else if (this.ridden > this.stay && this.phase === 'glide' && kind !== 'barrel' && !(r.pull > 0.1) && r.tube < 0.05) this._off(r, this.r() < 0.55 ? 1 : -1, -way, this.r() < 0.5 ? 1 : 0);
      }
      if (r.pocket < 0.2) { this.trick = null; this._go('glide', 0.4); this.s = damp(this.s, 0, 6, dt); o.steer = Math.abs(this.s) < 0.01 ? 0 : this.s; o.hold = false; o.pitch = 0; return o; }   // out on the flats: hands off, a wave will come
      this.trick = null; if (this.phase === 'air') this._go(this.r() < 0.4 ? 'glide' : 'drop', 0.5 + 0.7 * this.r());
      if (r.tube > 0.2 || (r.pull || 0) > 0.4) { // tube: sit still, sink back, drift on the line, stand tall for the exit
        if (this.phase !== 'tube') { this._go('tube'); this.sink = 1.2 + 1.8 * this.r(); }
        steer = 0.28 * Math.sin(r.t * 0.9); hold = r.inTube && r.tubeT > 0.7 && r.tubeT < 0.7 + this.sink;
      } else switch (this.phase) {
        case 'tube': this._go('glide', 1.0); break;
        case 'glide': steer = 0.22 * Math.sin(this.t * 1.7); if (this.t > this.len) { this.plan = this._idea(kind, r.d, dir.calm); this._go(r.u < U.MID ? 'climb' : 'drop'); } break;
        case 'drop': // down the face with weight on, off again as the nose comes round
          steer = -0.8; hold = this.t > 0.08; if (r.u < U.LOW + 0.45 || this.t > 2.2) { this._go('climb'); this.plan = this._idea(kind, r.d, dir.calm); } break;
        case 'climb': {
          const p = this.plan; steer = p === 'air' ? 1 : p === 'cruise' ? 0.5 : 0.85; hold = r.th < -0.12 && this.t < 0.5;
          if (p === 'air') { if (r.u > U.MID + 0.2 && r.vb > 5) hold = r.u + r.vb * 0.05 < U.LIP; }
          const lead = r.u + r.vb * 0.07, top = p === 'cruise' ? U.MID + 0.3 : p === 'cutback' ? U.HIGH - 0.4 : p === 'float' ? U.HIGH : U.HIGH + 1.0;
          if (p !== 'air' && lead > top) this._go(p === 'cruise' ? 'glide' : p, p === 'cruise' ? 1.2 + 1.6 * this.r() : p === 'cutback' ? 1.15 : p === 'float' ? 1.0 : 0.46);
          if (this.t > 2.6) this._go('drop'); break; }
        case 'float': steer = clamp((U.LIP - 0.15 - r.u) * 0.5 - r.th * 1.2 + 0.1, -0.3, 0.8); if (this.t > this.len) this._go('drop'); break;
        default: steer = -1; if (this.t > this.len || r.u < U.LOW || r.th < -1.75 || (r.th < -1 && r.d < 9)) this._go(this.phase === 'cutback' ? 'glide' : 'drop', 0.4); // snap, cutback
      }
    }
    // hands, not a machine
    this.s = damp(this.s, steer * (r.mode === 'ride' ? r.side : 1), 10, dt); o.steer = Math.abs(this.s) < 0.01 ? 0 : this.s; o.hold = hold; o.pitch = pitch; return o;
  }
}
