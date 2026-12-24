// THE WATER - loops that follow the board every frame, and one-shots that are
// each built from two or three layers with their own timing.
// Slow motion bends these (and only these) down a little; the band keeps time.
import { Dial } from './mixer.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sat = (v) => clamp(v, 0, 1), rnd = (a, b) => a + (b - a) * Math.random(), smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// name, buffer, filter [type, hz, q] or null, pan
const LOOPS = { roar: ['loop/roar', ['lowpass', 900, 0.5]], foam: ['loop/foam', null], rail: ['loop/rail', ['bandpass', 1800, 0.5]], tear: ['loop/tear', ['highpass', 500, 0.6]], whoosh: ['loop/roar', ['bandpass', 170, 1.6]], wind: ['loop/wind', ['bandpass', 500, 0.7]], shore: ['loop/shore', null], under: ['loop/under', null] };
const PANNED = ['rail', 'tear', 'roar'];

export class Surf {
  constructor(mix, bank) { this.mix = mix; this.bank = bank; this.L = {}; this.duck = 0; }
  _loops(now) { // each loop starts the moment its buffer has been cooked
    const c = this.mix.ctx; this.full = true;
    for (const k in LOOPS) { if (this.L[k]) continue; const [name, f] = LOOPS[k], b = this.bank.get(name); if (!b) { this.full = false; continue; } const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; let o = { s, g, gain: new Dial(g.gain, 0, 0.07), rate: new Dial(s.playbackRate, 1, 0.09) }, tail = s; if (f) { const q = c.createBiquadFilter(); q.type = f[0]; q.frequency.value = f[1]; q.Q.value = f[2]; s.connect(q); tail = q; o.freq = new Dial(q.frequency, f[1], 0.07); } tail.connect(g); let end = g; if (PANNED.includes(k) && c.createStereoPanner) { end = c.createStereoPanner(); g.connect(end); o.pan = new Dial(end.pan, 0, 0.12); } end.connect(this.mix.sfx); s.start(now, Math.random() * b.duration); this.L[k] = o; }
  }
  shot(name, gain, o = {}, at = 0) { const m = this.mix; return m.play(this.bank.any('shot/' + name), o.bus || m.sfx, m.ctx.currentTime + at, gain * rnd(0.9, 1.08), (o.rate || 1) * rnd(0.955, 1.045) * (1 - 0.3 * this.slow), { pan: o.pan || 0 }); }

  update(now, dt, r, game, st) {
    if (!this.full) this._loops(now); const L = this.L, slow = this.slow = game.slow || 0; this.duck = Math.max(0, this.duck - dt * 2.6); st.duck = this.duck;
    const ride = r.mode === 'ride' ? 1 : 0, air = r.mode === 'air' ? 1 : 0, under = r.mode === 'under' ? 1 : 0, tube = st.tube, sp = sat((r.speed - 6.5) / 12.5), c = Math.abs(r.carve), carve = ride * smooth(0.25, 5.2, c), bend = 1 - 0.36 * slow, level = st.sfx;
    const near = 1 / (1 + Math.max(0, r.d + 1.5) / 5.5), hollow = game.wave?.hollow ? sat(game.wave.hollow(r.x)) : 0.3, telegraph = smooth(5, 0.5, game.dir?.barrelIn ?? 99) * (1 - tube);
    let k;
    // the curl: it is always there behind you, and it tells you how close it is
    if ((k = L.roar)) { const g = (0.06 + 0.4 * near * (0.75 + 0.5 * hollow) + 0.06 * telegraph) * (air ? 0.36 : 1) * (1 - 0.52 * tube); k.gain.to(g * level, now, air ? 0.12 : 0.16); k.freq.to((340 + 2100 * near * near + 260 * telegraph) * (air ? 0.55 : 1) * (1 - 0.35 * tube), now, 0.15); k.rate.to((0.9 + 0.14 * near) * bend, now); k.pan.to(0.22 * (1 - near) * (1 - tube), now); }
    if ((k = L.foam)) { k.gain.to((0.02 + 0.3 * near * near + 0.35 * r.foam) * (air ? 0.25 : 1) * (1 - 0.55 * tube) * level, now, air ? 0.09 : 0.14); k.rate.to((0.88 + 0.2 * near) * bend, now); }
    // the rail: hiss climbs with speed, opens and tears as the turn loads up
    if ((k = L.rail)) { const g = ride * (0.05 + 0.19 * sp * sp + 0.4 * carve + 0.04 * sat(Math.abs(r.slip) / 3)) * (1 - 0.35 * tube); k.gain.to(g * level, now, ride ? 0.05 : 0.022); k.freq.to(950 + 1700 * sp + 1500 * carve, now); k.rate.to((0.72 + 0.34 * sp + 0.2 * carve) * bend, now); k.pan.to(clamp(r.lean * 0.3, -0.35, 0.35), now); }
    if ((k = L.tear)) { const g = ride * smooth(2, 6.5, c) * (0.35 + 0.65 * r.spray); k.gain.to(0.5 * g * level, now, ride ? 0.045 : 0.02); k.rate.to((0.8 + 0.34 * smooth(1.8, 7, c)) * bend, now); k.pan.to(clamp(r.lean * 0.4, -0.45, 0.45), now); }
    // the bottom turn: weight, felt more than heard
    if ((k = L.whoosh)) { const w = ride * smooth(1.6, 4.4, r.load) * (0.5 + 0.5 * sp) * smooth(9.4, 6.4, r.u); k.gain.to((0.85 * w + 0.12 * ride * r.charge) * level, now, 0.09); k.freq.to(115 + 45 * r.load + 60 * carve + 40 * r.charge, now, 0.08); }
    // air past your ears; in flight it is almost the only thing left
    if ((k = L.wind)) { const v = r.vel?.y || 0, g = air * (0.03 + 0.15 * smooth(0.1, 0.9, r.airT) + 0.05 * sat(-v / 8)) + ride * (0.012 + 0.075 * sp * sp) * (1 - tube) * (1 - carve * 0.5); k.gain.to(g * level, now, air ? 0.22 : 0.12); k.freq.to((air ? 620 - 26 * clamp(v, -9, 9) + 14 * r.speed : 330 + 420 * sp) * bend, now, 0.12); k.rate.to((air ? 1.12 : 0.92) * bend, now); }
    if ((k = L.shore)) k.gain.to((0.09 + 0.06 * (1 - st.level)) * (1 - 0.8 * tube) * (1 - under) * st.amb, now, 0.4);
    if ((k = L.under)) k.gain.to(under * 0.6 * st.fx, now, under ? 0.12 : 0.07);
  }

  // ------------------------------------------------------------- one-shots
  carve(e) { const p = sat((e.power - 0.3) / 0.6), pan = 0.22 * Math.sign(e.dir || 1); this.shot('bite', 0.26 + 0.18 * p, { rate: e.low ? 0.84 : 1.08, pan }); }
  snap(e) { const p = e.power, r = 1.1 - 0.16 * p; this.shot('crack', 0.4 + 0.5 * p, { rate: r, pan: 0.08 }); this.shot('sheet', 0.38 + 0.42 * p, { rate: r * 0.98, pan: 0.18 }, 0.012); this.shot('rain', 0.2 + 0.3 * p, { rate: 1.04 - 0.1 * p }, 0.24 + 0.3 * p); this.shot('thud', 0.06 + 0.2 * p, { rate: 1.35 }); this.hit(0.3 * p); }
  cutback(e) { this.shot('sheet', 0.22 + 0.16 * e.power, { rate: 0.82, pan: -0.25 }, 0.05); this.shot('rain', 0.12, { rate: 0.95, pan: -0.2 }, 0.5); }
  floater() { this.shot('sheet', 0.14, { rate: 0.9 }); this.shot('rain', 0.12, { rate: 1.05 }, 0.1); }
  pump(e) { const g = sat(e.q) * e.charge; if (e.charge < 0.25) return; this.shot('whoomp', 0.03 + 0.2 * g, { rate: 0.86 + 0.24 * g }); if (g > 0.25) this.shot('bite', 0.16 * g, { rate: 1.2 }, 0.13); }
  launch(e) { const p = sat((e.speed - 9) / 9); this.shot('lift', 0.26 + 0.16 * p, { rate: 0.95 + 0.12 * p, pan: 0.1 }); this.shot('rain', 0.12 + 0.08 * p, { rate: 0.92, pan: 0.15 }, 0.16); if (e.pop > 0.15) this.pop(e); }
  pop(e) { this.shot('pop', 0.2 + 0.24 * e.pop); }
  grab() { this.shot('tapp', 0.26); }
  land(p) { this.shot('thud', 0.2 + 0.42 * p, { rate: 1.12 - 0.2 * p }); this.shot('splash', 0.16 + 0.36 * p, { rate: 1.1 - 0.18 * p }, 0.004); this.shot('bite', 0.24, { rate: 0.9 }, 0.05); if (p > 0.35) this.shot('rain', 0.07 + 0.14 * p, { rate: 0.94 }, 0.3); this.hit(0.35 + 0.65 * p); }
  tubeEnter() { this.shot('close', 0.5); }
  tubeExit(e) { const p = sat(e.time / 3); if (e.time < 0.5) return; this.shot('spit', 0.3 + 0.42 * p, { rate: 1.05 - 0.1 * p }); this.shot('rain', 0.16 + 0.12 * p, { rate: 0.95 }, 0.55); this.hit(0.3); }
  wipeout() { this.shot('splash', 0.42, { rate: 0.86 }); this.shot('plunge', 0.62, {}); this.hit(0.8); }
  resurface() { this.shot('gasp', 0.44); this.shot('rain', 0.24, { rate: 0.95 }, 0.25); }
  hit(a) { this.duck = Math.min(1, Math.max(this.duck, a)); }
}
