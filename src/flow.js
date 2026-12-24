// FLOW & SESSION. Names what you just did and keeps a soft "flow" level that
// the world responds to (music layers, light, wildlife, swell size). There is no
// score and nothing to lose: flow only ever drifts gently.
//
// Everything is told from the board's point of view (r.th = up the face, r.side =
// which way along the line), so a left and a right are the same surfing.
//
// session   what you did since you paddled out, for the menu: time, dist (metres,
//           any direction), waves (different ones, each really ridden), ride (the
//           longest, s), lefts, rights, tube, air, turns, places [names]
import { sat, damp } from './mathx.js';
import { U } from './wave.js';
const SPIN = ['', 'Air reverse', '360', '540', '720', '900', '1080', '1260'];
const COUNT = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const GAP = 1.3;      // s of quiet after a name, so words stay rare
const AGAIN = 14;     // s before the same words are worth saying again (unless it was your best)
const SELDOM = 70;    // the same for things the open sea offers every few seconds
const RIDDEN = 2;     // s on a wave before it counts as one you rode
const LINK = 16;      // s from one wave to the next that still feel like one ride

const still = () => ({ time: 0, dist: 0, waves: 0, ride: 0, lefts: 0, rights: 0, tube: 0, tubeTotal: 0, air: 0, peak: 0, spin: 0, turns: 0, airs: 0, moments: 0, places: [] });

export class Flow {
  constructor(game) {
    this.game = game; this.level = 0; this.target = 0.06; this.t = 0; this._last = -9; this._next = null; this._said = new Map(); this._exitAt = -9; this._cut = null;
    this._up = { open: false, k: 0, H: 0, d: 999 };                       // where the last air began
    this._dist = 0; this._clear();
    this.session = still();
    const b = game.bus, S = this.session;
    b.on('snap', (e) => { this.yours.turns++; this.add(0.022 + 0.03 * e.power); if (e.power > 0.5) this.say(e.high > 0.95 && e.power > 0.72 ? 'Off the lip' : 'Top turn', '', e.power * 0.8); });
    b.on('cutback', (e) => { this.yours.turns++; this.add(0.045); this._cut = { t: this.t, power: e.power, side: game.rider.side, round: false }; });
    b.on('carve', (e) => { this.yours.turns++; this.add(0.004 + 0.008 * e.power); });
    b.on('pump', (e) => this.add(0.02 * e.q * e.charge));
    b.on('floater', () => { this.add(0.03); this.say('Floater', '', 0.4); });
    b.on('launch', (e) => { const r = game.rider, o = this._up; this._fromTube = this.t - this._exitAt < 3.5; o.open = !!e.open; o.k = r.k; o.H = r.s.H; o.d = r.d; });
    b.on('land', (e) => this._land(e));
    b.on('tubeExit', (e) => this._tube(e));
    b.on('place', (e) => { const P = this.yours.places, n = e.place?.name; if (n && !P.includes(n)) { P.push(n); this.add(0.05); } });
    // the ghost's title session is not yours: a player starts from still water
    b.on('start', () => { Object.assign(S, still()); this.target = Math.min(this.target, 0.1); this._next = null; this._said.clear(); this._last = this.t; this._clear(); });
    if (game.mode === 'title') game.dir?.setCalm?.(true);
    b.on('wipeout', () => { this.target *= 0.8; this._next = null; this._band = 0; });
  }
  _clear() {
    this._wave = null; this._on = 0; this._off = 99; this._counted = false; this._ridden = new WeakSet(); this._chain = 0; this._endAt = -99; this._endK = 0;
    this._band = 0; this._bandK = 0; this._bandT = 0; this._white = 0; this._rock = null; this._sides = [];
  }
  // the first steps come quickly, the last ones take real surfing
  add(v) { this.target = sat(this.target + 0.36 * v * (1 - this.target) ** 0.8); }
  // names queue for a breath and the better one wins; nothing is said late
  say(name, detail, power, best = false, again = AGAIN) {
    const last = this._said.get(name); if (!best && last !== undefined && this.t - last < again) return;
    if (this._next && this._next.power >= power) return; this._next = { name, detail, power, best, t: this.t };
  }
  // what the autopilot does while you watch is not your session
  get yours() { const g = this.game; return g.mode === 'play' && !(g.zen > 0.5) && !g.input?.watching ? this.session : this._ghost || (this._ghost = still()); }
  _land(e) {
    const S = this.yours, r = this.game.rider, o = this._up, best = S.airs > 5 && e.peak > S.peak + 0.3; S.airs++; S.air = Math.max(S.air, e.air); S.peak = Math.max(S.peak, e.peak); S.spin = Math.max(S.spin, e.half * 180);
    this.add(0.014 + 0.008 * e.half + 0.03 * e.flips + 0.009 * Math.min(e.peak, 6) + (e.grabT > 0.18 ? 0.008 : 0) + (e.open ? 0.012 : 0));
    const grab = e.grabT > 0.18 ? e.grab : '', half = Math.min(e.half, 7), flip = !e.flips ? '' : half > 1 ? 'Rodeo flip' : (e.flips > 1 ? 'Double ' : '') + (e.flipDir > 0 ? 'Backflip' : 'Front flip');
    // off open water the arc can end anywhere: on the face of a wave, behind the one you left, or just over a swell
    const drop = e.open && breaking(r.s) && r.u > 4 && r.u < U.TIP, back = e.open && !drop && o.H > 2.6 && o.d < 100 && (r.k > o.k || r.u > U.TOP);
    let name, seldom = false;
    if (flip) name = grab ? `${grab} ${flip}` : flip; else if (half) name = grab ? `${grab} ${SPIN[half]}` : half === 2 ? 'Full rotation' : SPIN[half];
    else if (drop) name = 'Air drop'; else if (grab) name = grab + ' air';
    else if (e.open) { if (e.air < 1.1 && !best) return; seldom = true; name = back ? 'Off the back' : e.air > 2.3 ? 'A long way over' : 'Over the swell'; }
    else if (e.air >= 1.5 || best) name = e.peak > 3.6 ? 'Big straight air' : 'Straight air'; else return;
    name = name[0] + name.slice(1).toLowerCase();
    if (this._fromTube && !e.open) name = 'Tube to ' + name.toLowerCase();
    this.say(name, e.air.toFixed(1) + ' s', sat((seldom ? 0.02 : 0.12) + e.air / 3.2 + 0.05 * e.half + (this._fromTube || drop ? 0.2 : 0)), best, seldom ? SELDOM : AGAIN);
  }
  _tube(e) {
    const S = this.yours, best = S.tube > 3 && e.time > S.tube + 1; S.tube = Math.max(S.tube, e.time); S.tubeTotal += e.time; if (e.time < 0.8) return; this._exitAt = this.t;
    this.add(0.06 + 0.012 * Math.min(e.time, 10));
    this.say(e.time < 2.4 ? 'Covered up' : e.deep > 7 ? 'Deep in the tube' : e.time > 8 ? 'Green room' : 'Tube', e.time.toFixed(1) + ' s', sat(0.35 + e.time / 9), best);
  }

  // Which wave are you on, since when, and what came before it?
  _ride(dt) {
    const g = this.game, r = g.rider, D = g.dir, S = this.yours, b = D.own, on = b && D.with > 0.4 && r.pocket > 0.5 && r.mode !== 'under';
    if (!on) { this._off += dt; if (this._wave && this._off > 1.5) { if (this._counted) { this._endAt = this.t - this._off; this._endK = this._wave.k; } this._wave = null; } return; }
    if (b !== this._wave) { if (this._wave && this._counted) { this._endAt = this.t - this._off; this._endK = this._wave.k; } this._wave = b; this._on = 0; this._counted = false; }
    this._on += dt + (this._off < 1.5 ? this._off : 0); this._off = 0; if (this._on < RIDDEN) return;
    S.ride = Math.max(S.ride, this._on);
    if (this._counted) return; this._counted = true; const other = r.side > 0 ? 'lefts' : 'rights', linked = this.t - this._on - this._endAt < LINK && b.k !== this._endK; this._chain = linked ? this._chain + 1 : 1;
    const first = !S[r.side > 0 ? 'rights' : 'lefts']++; if (!this._ridden.has(b)) { this._ridden.add(b); S.waves++; this.add(0.03); }
    if (linked) { this.add(0.05); this.say(this._chain > 2 ? `${COUNT[this._chain] || 'Many'} waves in a row` : 'Wave to wave', '', Math.min(0.9, 0.5 + 0.1 * this._chain)); }
    if (first && S[other]) this.say('A left and a right', '', 0.7);
  }

  // Crossing a line that is breaking, from its back to its face or the other way round.
  _cross(dt) {
    const r = this.game.rider, u = r.u, band = r.mode !== 'ride' ? 0 : u > 4 && u < U.HIGH ? 1 : u > U.TOP && u < 22 ? 2 : 0; this._bandT += dt; if (r.foam > 0.4) this._white += dt;
    if (r.mode === 'air' && r.airT > 0.3) this._band = 0;   // flown over it: the landing has its own name
    if (!band) return; if (band !== this._band || r.k !== this._bandK) {
      if (this._band && r.k === this._bandK && this._bandT < 3 && r.s.H > 1.6) {
        if (this._white > 0.5) this.say('Through the white water', '', 0.5, false, SELDOM);
        else if (breaking(r.s)) { if (band === 1) { this.add(0.03); this.say(r.d < 7 ? 'Late drop' : 'Dropping in', '', 0.42 + 0.04 * r.s.H); } else if (r.d < 26) this.say('Over the shoulder', '', 0.4, false, SELDOM); }
      }
      this._white = 0; this._band = band; this._bandK = r.k;
    }
    this._bandT = 0;
  }

  // Between two rocks that stand close together: which side of the line joining them are we on?
  _thread() {
    const g = this.game, w = g.world, p = w?.near[0], r = g.rider; if (!p || !p.land || p.dist > p.r + 60 || !p.rocks) { this._rock = null; return; }
    const R = p.rocks, X = r.p.x, Z = r.p.z - g.wave.drift, fresh = this._rock !== p; this._rock = p; let q = 0;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++, q++) {
      const a = R[i], b = R[j], ex = b.X - a.X, ez = b.Z - a.Z, l = Math.hypot(ex, ez), gap = l - a.r - b.r, side = Math.sign((Z - a.Z) * ex - (X - a.X) * ez), was = this._sides[q]; this._sides[q] = side;
      if (fresh || !was || side === was || gap < 2 || gap > 40) continue; const s = ((X - a.X) * ex + (Z - a.Z) * ez) / l; if (s < a.r - 1 || s > l - b.r + 1) continue;
      this.add(0.08); this.say(p.kind === 'arch' ? `Through ${p.name.replace(/^The /, 'the ')}` : 'Between the rocks', '', 0.85);
    }
  }

  update(dt) {
    const g = this.game, r = g.rider, S = this.yours; this.t += dt; const run = r.dist - this._dist; this._dist = r.dist; if (g.mode === 'play') { S.time += dt; if (run > 0) S.dist += run; }
    this._ride(dt); this._cross(dt); this._thread();
    // a cutback becomes a roundhouse when it is carried right back to the curl. Carried off the other way it is just a turn
    if (this._cut) { const c = this._cut; if (r.side !== c.side && r.mode === 'ride') this._cut = null; else { if (r.mode === 'ride' && r.th < -2.35) c.round = true; if (r.mode !== 'ride' || r.th > -0.9) { if (r.mode === 'ride' && this.t - c.t > 0.12) this.say(c.round ? 'Roundhouse' : 'Cutback', '', 0.45 + 0.4 * c.power); this._cut = null; } } }
    const n = this._next; if (n) { if (this.t - n.t > 1.1) this._next = null; else if (this.t - this._last >= GAP) { this._next = null; this._last = this.t; this._said.set(n.name, this.t); S.moments++; g.bus.emit('moment', { name: n.name, detail: n.detail, power: n.power, best: n.best }); } }
    if (r.inTube) this.add(0.012 * dt); else if (r.pocket < 0.3 && r.mode === 'ride' && r.speed > 9) this.add(0.006 * dt);   // being out there, moving, is worth something too
    this.target = Math.max(0.05, this.target - (0.0010 + 0.0030 * this.target) * dt); this.level = damp(this.level, this.target, 0.7, dt);
    // surf well for a while and the horizon answers: a set, a third bigger than anything before it
    if (g.mode === 'play' && this.level > 0.6 && this.t - (this._setAt ?? this.t) > 150 && g.dir?.bigSet?.()) this._setAt = this.t; else this._setAt ??= this.t - 60;
    // the swell breathes with you: a little bigger when you are on, never sudden
    const dir = g.dir; if (dir) dir.size += Math.max(-0.02 * dt, Math.min(0.02 * dt, 0.95 + 0.13 * this.level + 0.025 * Math.sin(this.t * 0.045) - dir.size));
  }
}
const breaking = (s) => s.d < 70 && s.d > -4 && s.H > 2.6;   // a wave that has stood up, ahead of its curl
