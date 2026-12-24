// FLOW & SESSION. Names what you just did and keeps a soft "flow" level that
// the world responds to (music layers, light, wildlife, swell size). There is no
// score and nothing to lose: flow only ever drifts gently.
import { sat, damp } from './mathx.js';
const SPIN = ['', 'Air reverse', '360', '540', '720', '900', '1080', '1260'];
const GAP = 1.3;      // s of quiet after a name, so words stay rare
const AGAIN = 14;     // s before the same words are worth saying again (unless it was your best)

export class Flow {
  constructor(game) {
    this.game = game; this.level = 0; this.target = 0.06; this.t = 0; this._last = -9; this._next = null; this._said = new Map(); this._exitAt = -9; this._cut = null;
    this.session = { time: 0, dist: 0, waves: 1, tube: 0, tubeTotal: 0, air: 0, peak: 0, spin: 0, turns: 0, airs: 0, moments: 0 };
    const b = game.bus, S = this.session;
    b.on('snap', (e) => { this.yours.turns++; this.add(0.022 + 0.03 * e.power); if (e.power > 0.5) this.say(e.high > 0.95 && e.power > 0.72 ? 'Off the lip' : 'Top turn', '', e.power * 0.8); });
    b.on('cutback', (e) => { this.yours.turns++; this.add(0.045); this._cut = { t: this.t, power: e.power }; });
    b.on('carve', (e) => { this.yours.turns++; this.add(0.004 + 0.008 * e.power); });
    b.on('pump', (e) => this.add(0.02 * e.q * e.charge));
    b.on('floater', () => { this.add(0.03); this.say('Floater', '', 0.4); });
    b.on('launch', () => { this._fromTube = this.t - this._exitAt < 3.5; });
    b.on('land', (e) => this._land(e));
    b.on('tubeExit', (e) => this._tube(e));
    // the ghost's title session is not yours: a player starts from still water
    b.on('start', () => { for (const k in S) S[k] = k === 'waves' ? 1 : 0; this.target = Math.min(this.target, 0.1); this._next = null; this._said.clear(); this._last = this.t; });
    if (game.mode === 'title') game.dir?.setCalm?.(true);
    b.on('wipeout', () => { this.target *= 0.8; this._next = null; });
  }
  // the first steps come quickly, the last ones take real surfing
  add(v) { this.target = sat(this.target + 0.36 * v * (1 - this.target) ** 0.8); }
  // names queue for a breath and the better one wins; nothing is said late
  say(name, detail, power, best = false) {
    const last = this._said.get(name); if (!best && last !== undefined && this.t - last < AGAIN) return;
    if (this._next && this._next.power >= power) return; this._next = { name, detail, power, best, t: this.t };
  }
  // what the autopilot does while you watch is not your session
  get yours() { const g = this.game; return g.mode === 'play' && !(g.zen > 0.5) && !g.input?.watching ? this.session : this._ghost || (this._ghost = { ...this.session }); }
  _land(e) {
    const S = this.yours, best = S.airs > 5 && e.peak > S.peak + 0.3; S.airs++; S.air = Math.max(S.air, e.air); S.peak = Math.max(S.peak, e.peak); S.spin = Math.max(S.spin, e.half * 180);
    this.add(0.014 + 0.008 * e.half + 0.03 * e.flips + 0.009 * Math.min(e.peak, 6) + (e.grabT > 0.18 ? 0.008 : 0));
    const grab = e.grabT > 0.18 ? e.grab : '', half = Math.min(e.half, 7), flip = !e.flips ? '' : half > 1 ? 'Rodeo flip' : (e.flips > 1 ? 'Double ' : '') + (e.flipDir > 0 ? 'Backflip' : 'Front flip');
    let name;
    if (flip) name = grab ? `${grab} ${flip}` : flip; else if (half) name = grab ? `${grab} ${SPIN[half]}` : half === 2 ? 'Full rotation' : SPIN[half];
    else if (grab) name = grab + ' air'; else if (e.air >= 1.5 || best) name = e.peak > 3.6 ? 'Big straight air' : 'Straight air'; else return;
    name = name[0] + name.slice(1).toLowerCase();
    if (this._fromTube) name = 'Tube to ' + name.toLowerCase();
    this.say(name, e.air.toFixed(1) + ' s', sat(0.12 + e.air / 3.2 + 0.05 * e.half + (this._fromTube ? 0.2 : 0)), best);
  }
  _tube(e) {
    const S = this.yours, best = S.tube > 3 && e.time > S.tube + 1; S.tube = Math.max(S.tube, e.time); S.tubeTotal += e.time; if (e.time < 0.8) return; this._exitAt = this.t;
    this.add(0.06 + 0.012 * Math.min(e.time, 10));
    this.say(e.time < 2.4 ? 'Covered up' : e.deep > 7 ? 'Deep in the tube' : e.time > 8 ? 'Green room' : 'Tube', e.time.toFixed(1) + ' s', sat(0.35 + e.time / 9), best);
  }
  update(dt) {
    const g = this.game, r = g.rider, S = this.yours; this.t += dt; if (g.mode === 'play') { S.time += dt; S.dist += Math.max(0, r.vel.x) * dt; }
    // a cutback becomes a roundhouse when it is carried right back to the curl
    if (this._cut) { const c = this._cut; if (r.mode === 'ride' && r.theta < -2.35) c.round = true; if (r.mode !== 'ride' || r.theta > -0.9) { if (r.mode === 'ride' && this.t - c.t > 0.12) this.say(c.round ? 'Roundhouse' : 'Cutback', '', 0.45 + 0.4 * c.power); this._cut = null; } }
    const n = this._next; if (n) { if (this.t - n.t > 1.1) this._next = null; else if (this.t - this._last >= GAP) { this._next = null; this._last = this.t; this._said.set(n.name, this.t); S.moments++; g.bus.emit('moment', { name: n.name, detail: n.detail, power: n.power, best: n.best }); } }
    if (r.inTube) this.add(0.012 * dt);
    this.target = Math.max(0.05, this.target - (0.0010 + 0.0030 * this.target) * dt); this.level = damp(this.level, this.target, 0.7, dt);
    // surf well for a while and the horizon answers: a set, a third bigger than anything before it
    if (g.mode === 'play' && this.level > 0.6 && this.t - (this._setAt ?? this.t) > 150 && g.dir?.bigSet?.()) this._setAt = this.t; else this._setAt ??= this.t - 60;
    // the swell breathes with you: a little bigger when you are on, never sudden
    const dir = g.dir; if (dir) dir.size += Math.max(-0.02 * dt, Math.min(0.02 * dt, 0.95 + 0.13 * this.level + 0.025 * Math.sin(this.t * 0.045) - dir.size));
  }
}
