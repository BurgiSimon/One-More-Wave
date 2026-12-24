// THE WATER - loops that follow the board every frame, and one-shots that are
// each built from two or three layers with their own timing.
//
//   on a wave     the curl behind you (field.js), the rail, the lip, the tube
//   out at sea    a wider, quieter place: apparent wind, water chuckling along
//                 the board, every swell a long breath as its crest goes under
//                 you. A wave you are heading for is felt before it is seen
//   near land     gulls, and rocks that answer each line of swell
//
// Slow motion bends these (and only these) down a little; the band keeps time.
import { Dial } from './mixer.js';
import { Ear, Field } from './field.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sat = (v) => clamp(v, 0, 1), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + (b - a) * Math.random(), smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// name: [buffer, filter [type, hz, q] or null, does it have a place left to right]
const LOOPS = {
  foam: ['loop/foam', null, true], rail: ['loop/rail', ['bandpass', 1800, 0.5], true], tear: ['loop/tear', ['highpass', 500, 0.6], true], whoosh: ['loop/roar', ['bandpass', 170, 1.6]], wind: ['loop/wind', ['bandpass', 500, 0.7], true], shore: ['loop/shore', null, true], under: ['loop/under', null],
  sea: ['loop/sea', ['lowpass', 700, 0.4]], hull: ['loop/hull', ['lowpass', 1600, 0.4]], omen: ['loop/roar', ['lowpass', 90, 0.8]],
};
const BREEZE = 8.4; // the offshore wind plus the pace of the swell, in the frame everything is told in (same as the spray's)

// A loop that sleeps: its source only runs while there is something to hear.
class Loop {
  constructor(mix, bank, [name, f, wide], offset = null) {
    const c = mix.ctx, g = c.createGain(); this.mix = mix; this.bank = bank; this.name = name; this.offset = offset; this.s = null; this.rate = null; this.r = 1; this.rest = 0;
    g.gain.value = 0; this.gain = new Dial(g.gain, 0, 0.07); this.head = g; if (f) { const q = c.createBiquadFilter(); q.type = f[0]; q.frequency.value = f[1]; q.Q.value = f[2]; q.connect(g); this.head = q; this.freq = new Dial(q.frequency, f[1], 0.07); }
    let end = g; if (wide && c.createStereoPanner) { end = c.createStereoPanner(); g.connect(end); this.pan = new Dial(end.pan, 0, 0.12); } end.connect(mix.sfx);
  }
  to(v, now, tc = 0.07) {
    if (v > 2e-4) { if (!this.s && !this._wake(now)) return; }
    else { v = 0; if (this.gain.v !== 0) this.rest = now + Math.max(1.5, 9 * tc); else if (this.s && now > this.rest) { this.s.stop(); this.s = this.rate = null; } }
    this.gain.to(v, now, tc);
  }
  speed(v, now, tc = 0.09) { this.r = v; this.rate?.to(v, now, tc); }
  _wake(now) { // from silence, so it can begin anywhere in the tape
    const b = this.bank.get(this.name); if (!b) return false; const s = this.s = this.mix.ctx.createBufferSource(); s.buffer = b; s.loop = true; this.rate = new Dial(s.playbackRate, this.r, 0.09); s.connect(this.head); s.onended = () => s.disconnect(); s.start(now, (this.offset ? this.offset(b.duration) : Math.random() * b.duration) % b.duration); return true;
  }
}

export class Surf {
  constructor(mix, bank, rich = true) {
    this.mix = mix; this.bank = bank; this.L = {}; this.duck = 0; this.slow = 0; this.live = 1; this.m = 1; this.tape = 0; this.ear = new Ear();
    for (const k in LOOPS) this.L[k] = new Loop(mix, bank, LOOPS[k]);
    // the breaking water shares one tape, each voice reading it seconds away from the others, so no two ever phase
    const N = rich ? 5 : 4; this.field = new Field(Array.from({ length: N }, (_, i) => ({ L: new Loop(mix, bank, ['loop/roar', ['lowpass', 600, 0.5], true], (d) => this.tape + (i * d) / N) })));
    this.k = { near: 0, heave: 1, sw: 0, hollow: 0.3, telegraph: 0, tube: 0, air: 1, dull: 1, level: 1, quick: 0.16 };
    this.omen = 0; this.crest = 0; this._side = 0; this._lap = 1; this._gull = 5; this._foam = false; this._foamAt = -9; this._hit = -9; this.cave = 0;
  }
  shot(name, gain, o = {}, at = 0) { const m = this.mix; return m.play(this.bank.any('shot/' + name), o.bus || m.sfx, m.ctx.currentTime + at, gain * this.live * rnd(0.9, 1.08), (o.rate || 1) * rnd(0.955, 1.045) * (1 - 0.3 * this.slow), { pan: o.pan || 0, lp: o.lp || 0 }); }
  // the same from somewhere out there: quieter, darker and a little late
  far(name, gain, p, reach, o = {}, at = 0) { const e = this.ear.hear(p.x, p.z); return this.shot(name, gain / (1 + e.d / reach), { ...o, pan: clamp(0.85 * e.side, -0.75, 0.75), lp: 900 + 9000 / (1 + e.d / 60) }, at + Math.min(0.7, e.d / 340)); }

  update(now, dt, r, game, st) {
    const L = this.L, k = this.k, slow = this.slow = game.slow || 0; this.duck = Math.max(0, this.duck - dt * 2.6); st.duck = this.duck;
    const ride = r.mode === 'ride' ? 1 : 0, air = r.mode === 'air' ? 1 : 0, under = r.mode === 'under' ? 1 : 0, tube = st.tube, sp = sat((r.speed - 6.5) / 12.5), c = Math.abs(r.carve), carve = ride * smooth(0.25, 5.2, c), bend = 1 - 0.62 * slow, hush = st.slow, whirl = air * sat((Math.abs(r.spinV || 0) + Math.abs(r.flipV || 0)) / 6) * (0.5 + 0.5 * Math.cos(2 * (r.spin || 0) + (r.flip || 0))), level = st.sfx; this.live = level || 1;
    const w = game.wave, W = game.dir ? game.dir.with : 1, O = 1 - W, e = this.ear; e.follow(game.camera, r); this.m = r.side || 1;   // m: which side of the picture the wave is on
    const near = k.near = lerp(this.field.near, 1 / (1 + Math.max(0, r.d + 1.5) / 5.5), W), telegraph = k.telegraph = W * smooth(5, 0.5, game.dir?.barrelIn ?? 99) * (1 - tube); k.hollow = w?.hollow ? sat(w.hollow(r.x, r.k)) : 0.3;
    // the sea heaves on its own: a set every ~11 s with a shorter chop inside it, never twice the same
    const sw = k.sw = 0.5 + 0.5 * Math.sin(now * 0.57 + 1.3 * Math.sin(now * 0.171)), gust = 0.5 + 0.5 * Math.sin(now * 0.43 + 2.1 * Math.sin(now * 0.119)); k.heave = 0.62 + 0.6 * sw * sw + 0.14 * Math.sin(now * 1.9 + 2 * Math.sin(now * 0.31));
    k.tube = tube; k.level = level; k.air = air ? 0.36 * (1 - 0.6 * hush) : 1; k.dull = (air ? 0.55 : 1) * (1 - 0.35 * tube); k.quick = air ? 0.09 : 0.16;
    this._swell(now, dt, r, w, ride * O);
    const tape = (0.9 + 0.14 * near) * bend; this.tape += tape * dt; for (const v of this.field.voices) v.L.speed(tape, now); this.field.update(now, dt, e, r, game, st, k);
    // white water: a carpet of bubbles all round you when you are in it
    L.foam.to((0.02 * W + 0.3 * near * near + 0.35 * r.foam) * (air ? 0.25 : 1) * (1 - 0.55 * tube) * level, now, air ? 0.09 : 0.14); L.foam.speed((0.88 + 0.2 * near) * bend, now); L.foam.pan?.to(0.6 * this.field.side * (1 - near) * (1 - tube) * (1 - r.foam), now);
    // the rail: hiss climbs with speed, opens and tears as the turn loads up
    L.rail.to(ride * ((0.05 + 0.19 * sp * sp) * (1 - 0.35 * O) + 0.4 * carve + 0.04 * sat(Math.abs(r.slip) / 3)) * (1 - 0.35 * tube) * level, now, ride ? 0.05 : 0.022); L.rail.freq.to(950 - 200 * O + 1700 * sp + 1500 * carve, now); L.rail.speed((0.72 + 0.34 * sp + 0.2 * carve) * bend, now); L.rail.pan?.to(clamp(r.lean * 0.3, -0.35, 0.35), now);
    L.tear.to(0.5 * ride * smooth(2, 6.5, c) * (0.35 + 0.65 * r.spray) * level, now, ride ? 0.045 : 0.02); L.tear.speed((0.8 + 0.34 * smooth(1.8, 7, c)) * bend, now); L.tear.pan?.to(clamp(r.lean * 0.4, -0.45, 0.45), now);
    // the bottom turn: weight, felt more than heard
    { const q = ride * smooth(1.6, 4.4, r.load) * (0.5 + 0.5 * sp) * smooth(9.4, 6.4, r.u) * (1 - 0.5 * O); L.whoosh.to((0.85 * q + 0.12 * ride * r.charge) * level, now, 0.09); L.whoosh.freq.to(115 + 45 * r.load + 60 * carve + 40 * r.charge, now, 0.08); }
    // the wind is the air you meet: a rush in your face on the way to the beach, hardly a breath with it behind you on the way out.
    // In flight it is almost the only thing left
    { const v = r.vel?.y || 0, ax = r.vel?.x || 0, az = (r.vel?.z || 0) - BREEZE, ap = Math.hypot(ax, az), rush = sat((ap - 3) / 18), up = this.crest, on = (0.012 + 0.075 * sp * sp) * (1 - tube) * (1 - carve * 0.5), out = (0.04 + 0.13 * rush ** 1.3) * (0.72 + 0.55 * up) * (0.78 + 0.4 * gust);
      L.wind.to((air ? (0.03 + 0.15 * smooth(0.1, 0.9, r.airT) + 0.05 * sat(-v / 8)) * (1 - 0.55 * hush) * (1 + 1.2 * whirl) : ride * lerp(on, out, O)) * level, now, air ? 0.07 : lerp(0.12, 0.3, O)); L.wind.freq.to((air ? 620 - 26 * clamp(v, -9, 9) + 14 * r.speed + 420 * whirl : lerp(330 + 420 * sp, 270 + 420 * rush + 130 * gust + 90 * up, O)) * bend, now, air ? 0.05 : 0.12); L.wind.speed((air ? 1.12 : 0.92) * bend, now); L.wind.pan?.to(0.42 * e.across(ax, az) / (ap + 2) * (air ? 0.4 : 1) * (1 - tube), now, 0.2); }
    // the open sea: wide and low. Each crest is a breath: it fills as the swell lifts you and runs out behind you
    { const calm = (1 - 0.85 * tube) * (1 - under) * st.amb, a = air ? 0.45 : 1; L.sea.to((0.03 + 0.11 * O + 0.24 * O * this.crest) * (0.8 + 0.35 * sw) * a * calm, now, air ? 0.12 : 0.35); L.sea.freq.to(380 + 260 * O + 1500 * O * this.crest, now, 0.3); L.sea.speed(0.92 + 0.12 * this.crest, now, 0.4);
      L.shore.to((0.09 + 0.06 * (1 - st.level)) * calm, now, 0.4); L.shore.pan?.to(0.3 * e.across(0, -1), now, 0.3); }
    // water chuckling along the bottom of the board
    L.hull.to(ride * O * (0.045 + 0.12 * sp) * (1 - 0.6 * carve) * (1 - r.foam) * level, now, ride ? 0.12 : 0.03); L.hull.freq.to(800 + 2000 * sp, now, 0.12); L.hull.speed((0.78 + 0.4 * sp) * bend, now);
    // a wave you are about to meet, or one that is only now standing up behind you
    this._ahead(dt, r, game, W); L.omen.to(0.6 * this.omen * (air ? 0.4 : 1) * (1 - tube) * level, now, 0.35); L.omen.freq.to(80 + 95 * this.omen, now, 0.4); L.omen.speed(0.72 + 0.16 * this.omen, now, 0.4); st.omen = this.omen;
    L.under.to(under * 0.6 * st.fx, now, under ? 0.12 : 0.07);
    if (level > 0 && !st.calm) { if (ride) this._board(now, dt, r, sp, O); this._coast(now, dt, r, game); }
  }

  // where we are on the swell: 1 as its crest goes under the board
  _swell(now, dt, r, w, open) {
    if (!w?.state) return; const S = w.state(r.x, r.k), z = r.p.z - S.zc, c = Math.exp(-((z / 12) ** 2)) * smooth(0.35, 2.2, S.H); this.crest = damp(this.crest, c, 4, dt);
    const side = z > 0 ? 1 : -1; if (side !== this._side) { if (this._side && open > 0.5 && Math.abs(r.vb) > 2.5 && S.H > 0.6 && Math.abs(z) < 9) this._over(sat(S.H / 3.5) * sat(Math.abs(r.vb) / 11)); this._side = side; }
  }
  // the next line of swell on the way we are going: how tall will it be, and how soon are we there?
  _ahead(dt, r, g, W) {
    const w = g.wave, own = g.dir?.own; let o = 0; if (!w?.breaks) return;
    if (own && own.amp < 1 && !own.dying && Math.min(Math.abs(r.x - own.a), Math.abs(r.x - own.b)) < 130) o = smooth(0, 0.3, own.amp) * (1 - 0.35 * smooth(0.7, 1, own.amp));
    const to = r.vel.z < 0 ? -1 : 1, x = r.x + r.vel.x * 1.5; let k = r.k, S = w.state(x, k); if ((S.zc - r.p.z) * to < 5) S = w.state(x, k += to); const soon = Math.abs(S.zc - r.p.z) / Math.max(2, Math.abs(r.vel.z)); o = Math.max(o, smooth(1.9, 4.3, S.H) * smooth(10, 1.5, soon));
    o *= (1 - W) * (r.mode === 'under' ? 0 : 1); this.omen = damp(this.omen, o, o > this.omen ? 1.1 : 1.6, dt);
  }
  // small things the hull says by itself: a slap where the chop meets it, and the foam it runs into
  _board(now, dt, r, sp, O) {
    this._lap -= dt * (0.35 + 0.9 * sp) * (1 + 0.5 * sat((8 - r.vel.z) / 16)); if (this._lap <= 0) { this._lap = rnd(0.35, 1.7); if (O > 0.4) { const g = (0.05 + 0.13 * sp) * O * rnd(0.4, 1) * (1 - r.foam); this.shot('lap', g, { rate: rnd(0.8, 1.25), pan: rnd(-0.22, 0.22) }); if (Math.random() < 0.3) this.shot('lap', 0.6 * g, { rate: rnd(1.1, 1.4), pan: rnd(-0.22, 0.22) }, rnd(0.09, 0.16)); } }
    if (r.foam > 0.4 && !this._foam) { this._foam = true; if (now - this._foamAt > 2) this.push(sat((r.speed - 6) / 10) * (0.45 + 0.55 * O) * (0.35 + 0.65 * sat(1.5 * Math.abs(r.vel.z) / Math.max(4, r.speed)))); this._foamAt = now; } else if (r.foam < 0.12 && this._foam) { this._foam = false; if (O > 0.4) this.shot('rain', 0.16, { rate: 0.9 }); }
  }
  // land: gulls over it by day, swell bursting on it. Between two rocks the whole world echoes
  _coast(now, dt, r, g) {
    const W = g.world; this._gull -= dt; if (!W?.land) return; let P = null; for (const p of W.land) if (p.dist < p.r + 260) { P = p; break; }
    if (P && this._gull <= 0) { const night = g.env?.name === 'night'; this._gull = rnd(3.5, 13) * (night ? 6 : 1); const a = rnd(0, 6.28), q = this._p || (this._p = { x: 0, z: 0 }); q.x = P.x + Math.cos(a) * P.r * 0.8; q.z = P.z + Math.sin(a) * P.r * 0.8; if (!night) this.far('gull', rnd(0.2, 0.36), q, 90, { rate: rnd(0.9, 1.12) }); }
    let near = 99; if (P) for (const q of P.rocks) {
      near = Math.min(near, Math.hypot(r.x - q.X, r.p.z - g.wave.drift - q.Z) - q.r);
      if (q.since >= 0 && q.since < 1 && q.last !== q.hit) { q.last = q.hit; if (q.H > 0.7 && now - this._hit > 0.6) { this._hit = now; const h = sat(q.H / 3), p = this._p || (this._p = { x: 0, z: 0 }); p.x = q.X; p.z = q.Z + g.wave.drift; this.far('boom', 0.2 + 0.4 * h, p, 45, { rate: rnd(1.15, 1.4) }); this.far('rain', 0.14 + 0.2 * h, p, 45, { rate: 0.8 }, 0.45); } }
    }
    this.cave = P?.kind === 'arch' ? smooth(16, 4, near) : 0.35 * smooth(9, 1, near);
  }

  // ------------------------------------------------------------- one-shots
  carve(e) { const p = sat((e.power - 0.3) / 0.6), pan = 0.22 * Math.sign(e.dir || 1); this.shot('bite', 0.26 + 0.18 * p, { rate: e.low ? 0.84 : 1.08, pan }); }
  snap(e) { const p = e.power, r = 1.1 - 0.16 * p, m = this.m; this.shot('crack', 0.4 + 0.5 * p, { rate: r, pan: 0.08 * m }); this.shot('sheet', 0.38 + 0.42 * p, { rate: r * 0.98, pan: 0.18 * m }, 0.012); this.shot('rain', 0.2 + 0.3 * p, { rate: 1.04 - 0.1 * p }, 0.24 + 0.3 * p); this.shot('thud', 0.06 + 0.2 * p, { rate: 1.35 }); this.hit(0.3 * p); }
  cutback(e) { const p = e.power, m = this.m; this.shot('crack', 0.22 + 0.16 * p, { rate: 0.78, pan: -0.2 * m }); this.shot('thud', 0.2 + 0.16 * p, { rate: 1.05 }); this.shot('sheet', 0.5 + 0.32 * p, { rate: 0.74, pan: -0.25 * m }, 0.03); this.shot('rain', 0.24 + 0.12 * p, { rate: 0.92, pan: -0.2 * m }, 0.42); this.hit(0.35); }
  // the rail lets go: what the turn threw comes down behind it
  carveEnd(e) { const w = sat((e.power - 0.45) / 0.5) * sat(e.time / 0.45); if (w > 0.2) this.shot('rain', 0.05 + 0.15 * w, { rate: 1.06 - 0.1 * w, pan: -0.3 * Math.sign(e.dir || 1) }, 0.06); }
  floater() { this.shot('sheet', 0.14, { rate: 0.9 }); this.shot('rain', 0.12, { rate: 1.05 }, 0.1); }
  pump(e) { const g = sat(e.q) * e.charge; if (e.charge < 0.25) return; this.shot('whoomp', 0.05 + 0.3 * g, { rate: 0.86 + 0.24 * g }); if (g > 0.25) this.shot('bite', 0.16 * g, { rate: 1.2 }, 0.13); }
  launch(e) {
    const p = sat((e.speed - 9) / 9), m = this.m; if (e.open) { this.shot('lift', 0.2 + 0.12 * p, { rate: 0.8 + 0.1 * p }); this.shot('rain', 0.12 + 0.06 * p, { rate: 0.84 }, 0.22); }   // off a swell: rounder, and the board drips
    else { this.shot('lift', 0.26 + 0.16 * p, { rate: 0.95 + 0.12 * p, pan: 0.1 * m }); this.shot('rain', 0.12 + 0.08 * p, { rate: 0.92, pan: 0.15 * m }, 0.16); }
    if (e.pop > 0.15) this.pop(e);
  }
  pop(e) { this.shot('pop', 0.2 + 0.24 * e.pop); }
  grab() { this.shot('tapp', 0.5); }
  // a face takes you back like a slide. Flat water does not give: a slap, a crown of water, a long skid
  land(p, open = false, down = 0) {
    if (open) { const f = 1 - 0.55 * down; this.shot('lap', (0.2 + 0.2 * p) * f, { rate: 0.74 }); this.shot('thud', (0.14 + 0.36 * p) * f, { rate: 1.22 - 0.16 * p }); this.shot('splash', (0.2 + 0.36 * p) * f, { rate: 0.98 - 0.14 * p }, 0.004); this.shot('sheet', 0.12 + 0.2 * p, { rate: 0.72 }, 0.05); this.shot('rain', 0.08 + 0.14 * p, { rate: 0.88 }, 0.36); this.hit(0.25 + 0.55 * p); return; }
    this.shot('thud', 0.2 + 0.42 * p, { rate: 1.12 - 0.2 * p }); this.shot('splash', 0.16 + 0.36 * p, { rate: 1.1 - 0.18 * p }, 0.004); this.shot('bite', 0.24, { rate: 0.9 }, 0.05); if (p > 0.35) this.shot('rain', 0.07 + 0.14 * p, { rate: 0.94 }, 0.3); this.hit(0.35 + 0.65 * p);
  }
  // over the top of a swell: the nose drops and the water lets go of the board
  _over(p) { this.shot('lap', 0.1 + 0.18 * p, { rate: 0.7 + 0.1 * Math.random() }); this.shot('sheet', 0.05 + 0.14 * p, { rate: 0.62 }, 0.03); this.shot('rain', 0.04 + 0.1 * p, { rate: 0.85 }, 0.3); }
  // into white water: it comes over the nose, then it is all round you
  push(p) { this.shot('thud', 0.1 + 0.2 * p, { rate: 1.25 }); this.shot('splash', 0.16 + 0.3 * p, { rate: 0.78 }); this.shot('sheet', 0.14 + 0.24 * p, { rate: 0.7 }, 0.06); this.hit(0.2 + 0.25 * p); }
  // two curls run into each other: the whole wall comes down at once
  closeout(x, z) { const p = this._p || (this._p = { x: 0, z: 0 }); p.x = x; p.z = z; this.far('boom', 0.6, p, 40, { rate: 0.82 }); this.far('splash', 0.34, p, 40, { rate: 0.66 }, 0.05); this.far('rain', 0.3, p, 40, { rate: 0.72 }, 0.5); this.hit(0.25); }
  // birds over a shoal, all talking at once
  cries(p) { for (let i = 0; i < 4; i++) this.far('gull', rnd(0.16, 0.3), p, 60, { rate: rnd(0.95, 1.2) }, i * rnd(0.5, 0.9)); }
  // the great tail goes up, streaming, and slides under without a splash
  fluke(p) { this.far('rain', 0.5, p, 70, { rate: 0.62 }, 0.2); this.far('boom', 0.22, p, 70, { rate: 0.8 }, 1.6); }
  // a wave picks you up: the push arrives under your feet
  caught() { this.shot('whoomp', 0.26, { rate: 0.74 }); this.shot('sheet', 0.14, { rate: 0.66, pan: 0.2 * this.m }, 0.12); }
  tubeEnter() { this.shot('close', 0.5); }
  tubeExit(e) { const p = sat(e.time / 3); if (e.time < 0.5) return; this.shot('spit', 0.3 + 0.42 * p, { rate: 1.05 - 0.1 * p }); this.shot('rain', 0.16 + 0.12 * p, { rate: 0.95 }, 0.55); this.hit(0.3); }
  wipeout() { this.shot('splash', 0.42, { rate: 0.86 }); this.shot('plunge', 0.62, {}); this.hit(0.8); }
  resurface() { this.shot('gasp', 0.44); this.shot('rain', 0.24, { rate: 0.95 }, 0.25); }
  // company: near things splash, far things arrive late and dull. w: {d, pan} from the lens
  lifeSplash(e, w) {
    const now = this.mix.ctx.currentTime, late = Math.min(0.8, w.d / 340); if (e.kind === 'whale') { this.shot('boom', 0.34, { pan: w.pan }, late); this.shot('rain', 0.1, { rate: 0.6, pan: w.pan }, late + 0.7); return; }
    if (e.kind === 'spout') { this.shot('blow', 0.17, { rate: 0.62, pan: w.pan }, late); return; }
    if (now - (this._ls || -9) < (e.kind === 'flyingfish' ? 0.15 : 0.09)) return; this._ls = now; const g = e.size / (1 + w.d / 16);
    if (e.kind === 'flyingfish') { this.shot('splash', 0.5 * g, { rate: rnd(1.45, 2.2), pan: w.pan }); return; }
    if (e.size < 0.5) this.shot('blow', 0.75 * g, { rate: rnd(1.05, 1.5), pan: w.pan }, 0.05); else this.shot('splash', 1.05 * g, { rate: rnd(1.25, 1.45), pan: w.pan });
  }
  // for tests: what is sounding right now
  probe() { return { crest: this.crest, omen: this.omen, cave: this.cave, voices: this.field.voices.map((v) => v.src ? { part: v.part, k: v.src.k, x: v.x, d: v.D, g: v.out, shade: v.shade, side: v.side } : null) }; }
  hit(a) { this.duck = Math.min(1, Math.max(this.duck, a)); }
}
