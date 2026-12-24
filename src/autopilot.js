// A relaxed ghost at the controls. Rides behind the title screen, takes over
// when you put the controller down, and doubles as the test rider. It only
// ever produces the same inputs a player has, and it surfs in phrases: come
// down, bottom turn, do one thing at the top, breathe.
import { clamp, damp, rng } from './mathx.js';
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
  constructor(seed = 3) { this.r = rng(seed); this.phase = 'glide'; this.t = 0; this.plan = 'cruise'; this.last = ''; this.len = 1.2; this.s = 0; this.trick = null; this.out = { steer: 0, hold: false, pitch: 0 }; }
  _go(phase, len = 9) { this.phase = phase; this.t = 0; this.len = len; }
  _idea(kind, d, calm) {
    const L = IDEAS[kind] || IDEAS.wall; let sum = 0; const w = ([n, k]) => (n === this.last ? 0.25 : 1) * (calm ? CALM[n] || 1 : 1) * (n === 'cutback' && d < 13 ? 0.1 : 1) * k;
    for (const e of L) sum += w(e); let x = this.r() * sum; for (const e of L) { x -= w(e); if (x <= 0) return (this.last = e[0]); } return 'snap';
  }
  _pickTrick(eta) { // rotation in half turns, or a flip, or just a long grab
    const x = this.r(), dir = this.r() < 0.5 ? -1 : 1, big = eta > 1.75; let half = big ? [0, 1, 2, 3, 3, 4][Math.floor(this.r() * 6)] : [0, 1, 1, 2, 2][Math.floor(this.r() * 5)]; const flip = big && x < 0.14;
    return { half: flip ? 0 : half, dir, flip, grab: half === 0 ? !flip : this.r() < 0.65, from: 0.2 + 0.2 * this.r() };
  }
  update(dt, r, dir) {
    const o = this.out, kind = dir.cur ? dir.cur.kind : 'wall'; this.t += dt; let steer = 0, hold = false, pitch = 0;
    if (r.mode === 'air') {
      const k = this.trick || (this.trick = this._pickTrick(r.airEta)); this.phase = 'air';
      const turned = Math.abs(r.spin) + Math.abs(r.spinV) * 0.42; if (k.half && r.airT > 0.1 && r.airEta > 0.4 && turned < k.half * Math.PI) steer = k.dir;
      if (k.flip && r.airT > 0.12 && Math.abs(r.flip) + Math.abs(r.flipV) * 0.5 < 5.6) pitch = 1;
      hold = k.grab && r.airT > k.from && r.airEta > 0.38;
    } else if (r.mode === 'ride') {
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
          const p = this.plan; steer = p === 'air' ? 1 : p === 'cruise' ? 0.5 : 0.85; hold = r.theta < -0.12 && this.t < 0.5;
          if (p === 'air') { if (r.u > U.MID + 0.2 && r.vb > 5) hold = r.u + r.vb * 0.05 < U.LIP; }
          const lead = r.u + r.vb * 0.07, top = p === 'cruise' ? U.MID + 0.3 : p === 'cutback' ? U.HIGH - 0.4 : p === 'float' ? U.HIGH : U.HIGH + 1.0;
          if (p !== 'air' && lead > top) this._go(p === 'cruise' ? 'glide' : p, p === 'cruise' ? 1.2 + 1.6 * this.r() : p === 'cutback' ? 1.15 : p === 'float' ? 1.0 : 0.46);
          if (this.t > 2.6) this._go('drop'); break; }
        case 'float': steer = clamp((U.LIP - 0.15 - r.u) * 0.5 - r.theta * 1.2 + 0.1, -0.3, 0.8); if (this.t > this.len) this._go('drop'); break;
        default: steer = -1; if (this.t > this.len) this._go(this.phase === 'cutback' ? 'glide' : 'drop', 0.4); // snap, cutback
      }
    }
    // hands, not a machine
    this.s = damp(this.s, steer, 10, dt); o.steer = Math.abs(this.s) < 0.01 ? 0 : this.s; o.hold = hold; o.pitch = pitch; return o;
  }
}
