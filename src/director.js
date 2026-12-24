// THE DIRECTOR - lays out sections of wave ahead of the rider and moves the
// curl so that something good is always about to happen. It never fails you:
// the curl waits if you are slow and chases if you are fast.
import { clamp, lerp, smooth, damp, noise1, rng } from './mathx.js';

// hollow: 0 crumbles .. 1 throws a tube · H: face height · star: where the curl
// wants to sit behind you, metres
const KIND = {
  mellow: { hollow: 0.05, H: 3.8, star: 18 },
  wall:   { hollow: 0.20, H: 4.6, star: 14 },
  ramp:   { hollow: 0.30, H: 5.1, star: 13 },
  barrel: { hollow: 1.00, H: 5.0, star: -4.5 },
};
// The programme comes in sets, like real swell: [kind, seconds, height factor].
// Every set breathes in (open face), lifts (ramp) and ends in a tube.
const OPENING = [['mellow', 6], ['wall', 6.5], ['ramp', 8], ['barrel', 12, 0.96]];
const SETS = [
  [['mellow', 7], ['ramp', 9], ['barrel', 12]],
  [['wall', 8], ['ramp', 8], ['wall', 5], ['barrel', 13.5]],
  [['ramp', 8], ['barrel', 9.5, 0.95], ['wall', 6], ['barrel', 12.5, 1.05]],
  [['mellow', 11], ['wall', 7], ['barrel', 15.5]],
  [['wall', 6], ['ramp', 13, 1.04], ['barrel', 11]],
  [['mellow', 6], ['wall', 6], ['ramp', 9, 1.1], ['barrel', 13, 1.12]],
];
// Behind the title: open faces and slow lines, nothing that swallows the view.
const TITLE = [[['mellow', 10], ['wall', 8], ['ramp', 6, 0.95]], [['wall', 9], ['mellow', 11]], [['mellow', 8], ['ramp', 7], ['wall', 7]]];
const HOLD = 30;   // metres of open barrel kept ahead of anyone still inside
const PACE = 12;   // m/s a section is measured with

export class Director {
  constructor(wave, bus, seed = 7) {
    this.wave = wave; this.bus = bus; this.rand = rng(seed); this.sections = []; this.cur = null;
    this.size = 1;             // slow swell in face height, driven by flow
    this.v = 11; this.star = 13; this.barrelIn = 30; this._stall = 0; this._t = 0; this._old = null; this._fade = 1; this._set = null; this._si = 0; this._last = -1; this._out = false;
    this.reset(0);
    wave.hollowAt = (x) => this._at(x, 'hollow', 9); wave.heightAt = (x) => this._at(x, 'H', 26) * this.size * (1 + 0.05 * noise1(x * 0.021));
    this.calm = false; bus.on('start', () => this.begin());
  }
  // calm programme for the title screen, until a player starts
  setCalm(on) { if (on === this.calm) return; this.calm = on; this.reset(this._x || 0); }
  reset(x) { this.sections = []; this.end = x - 200; this._set = null; this._push('wall', 200 + 90); this.cur = null; while (this.end < x + 700) this._next(); }
  // a player has just taken over: whatever the title was doing, the first half
  // minute is always open face, a ramp, then a tube
  begin() {
    this.calm = false; const x = this._x || 0; this._old = this.sections.slice(); this._fade = 0; const S = this.sections; while (S.length > 1 && S[S.length - 1].x0 > x + 20) S.pop();
    const last = S[S.length - 1]; if (last.kind === 'barrel') last.x1 = Math.min(last.x1, Math.max(last.x0 + 20, x + 45)); else last.x1 = Math.min(last.x1, x + 40); this.end = last.x1; this._set = OPENING; this._si = 0; while (this.end < x + 700) this._next();
  }
  // the set of the day: everything beyond the next hundred metres is relaid, one third bigger
  bigSet() {
    const x = this._x || 0, S = this.sections, at = x + 110; if (this.calm || this._fade < 1 || this.sectionAt(at).kind === 'barrel' || this.sectionAt(x).kind === 'barrel') return false;
    this._old = S.map((q) => ({ ...q })); this._fade = 0; while (S.length > 1 && S[S.length - 1].x0 > at) S.pop(); const last = S[S.length - 1]; last.x1 = Math.max(last.x0 + 20, at); this.end = last.x1;
    this._set = [['wall', 5, 1.15], ['ramp', 15, 1.36], ['barrel', 14, 1.32], ['mellow', 8]]; this._si = 0; while (this.end < x + 700) this._next(); this.bus.emit('set', { in: 110 / 12 }); return true;
  }
  _push(kind, len, k = 1) { const K = KIND[kind], v = (0.95 + 0.1 * this.rand()) * k; this.sections.push({ kind, x0: this.end, x1: this.end + len, hollow: K.hollow, H: K.H * v, star: K.star }); this.end += len; }
  _next() {
    if (this.forceNext) { const k = this.forceNext; this.forceNext = null; return this._push(k, 10 * PACE); }
    if (!this._set || this._si >= this._set.length) { const P = this.calm ? TITLE : SETS; let i; do i = Math.floor(this.rand() * P.length); while (i === this._last || (P.length > 3 && i === this._last2)); this._last2 = this._last; this._last = i; this._set = P[i]; this._si = 0; }
    const [kind, secs, k] = this._set[this._si++]; this._push(kind, secs * lerp(0.9, 1.15, this.rand()) * PACE, k);
  }
  // debug / photo helper: make the whole coming stretch one kind of wave
  force(kind, x) { this.sections = []; this._old = null; this._fade = 1; this.end = x - 300; this._push(kind, 4000); this.cur = null; }
  _blend(S, x, f, w) {
    if (!S.length) return 0.3; let i = 0; while (i < S.length - 1 && x > S[i].x1) i++;
    let v = S[i][f]; const a = S[i]; if (i > 0) v = lerp(S[i - 1][f], v, smooth(-w, w, x - a.x0)); if (i < S.length - 1) v = lerp(v, S[i + 1][f], smooth(-w, w, x - a.x1)); return v;
  }
  _at(x, f, w) { const v = this._blend(this.sections, x, f, w); return this._fade >= 1 ? v : lerp(this._blend(this._old, x, f, w), v, smooth(0, 1, this._fade)); }
  sectionAt(x) { for (const s of this.sections) if (x >= s.x0 && x < s.x1) return s; return this.sections[this.sections.length - 1]; }
  step(dt, rider) {
    const w = this.wave; w.t += dt; this._t += dt; this._x = rider.x; if (this._fade < 1) { this._fade += dt / 3; if (this._fade >= 1) this._old = null; }
    while (this.end < rider.x + 700) this._next();
    while (this.sections.length > 1 && this.sections[0].x1 < rider.x - 220) this.sections.shift();
    const s = this.sectionAt(rider.x + 5); if (s !== this.cur) { this.cur = s; this._out = false; this._cov = 0; this.bus.emit('section', { kind: s.kind }); }
    // next barrel, for telegraphing (audio swell, birds, camera)
    let nb = 1e9; for (const q of this.sections) if (q.kind === 'barrel' && q.x1 > rider.x) { nb = Math.max(0, q.x0 - rider.x); break; } this.barrelIn = nb / 12;

    // --- where should the curl sit?
    const d = rider.x - w.peelX, barrel = s.kind === 'barrel', air = rider.mode === 'air';
    // a tube never backs off on top of you: the end of it keeps its distance until you are out
    // and it never runs out before it has covered you: fast surfers cross the metres quicker, not the tube
    if (rider.inTube) this._cov += dt; const owed = barrel && this._cov < (s.least ??= 1 + 3 * this.rand()) && !(this._out && d > 6);
    const more = barrel ? (owed ? 48 : HOLD) - (s.x1 - rider.x) : 0; if (more > 0 && (owed || d < 9) && rider.mode !== 'under') { let on = false; for (const q of this.sections) { if (on) q.x0 += more; if (q === s) on = true; if (on) q.x1 += more; } this.end += more; }
    const left = s.x1 - rider.x;
    this._stall = damp(this._stall, rider.holding ? 1 : 0, rider.holding ? 1.1 : 1.6, dt);
    let star = s.star;
    const leaving = barrel && left < 42 && !owed;                     // let the curl drop back before the wave backs off: out of the mouth, into the light
    if (leaving) star = 13; else if (barrel) { const go = rider.drive || 0; star += -4.5 * this._stall * (1 - go) + 14 * go; if (rider.inTube) this._out = true; if (air) star = 15; star = lerp(Math.max(star, 14), star, smooth(0.5, 0.95, w.hollow(w.peelX + 2))); }   // the curl closes in only once it is throwing itself. hold: sink back into it. pump: drive for daylight
    else { star += 2.6 * noise1(this._t * 0.16 + 3.1); if (air) star = Math.max(star, 15); }                                  // the curl breathes, nearer and farther
    this.star = damp(this.star, star, star < this.star ? 1.5 : barrel ? 2.0 : 1.0, dt);
    // while the lip throws, launches wait and the board leans toward the slot.
    // Once you have been in and pumped out ahead of it, the lip is yours again.
    const want = barrel && w.hollow(rider.x) > 0.45 ? 1 - smooth(6, 10, d) * (this._out || left < 30 ? 1 : 0) : 0;
    rider.pull = damp(rider.pull || 0, want, want ? 3.5 : 5, dt);

    // the curl follows the rider's *average* pace, so pumping gets you ahead of
    // it and stalling lets it come over you
    const vx = rider.mode === 'under' ? w.peelSpeed : rider.vel.x; this.v = damp(this.v, vx, 0.55, dt);
    const e = d - this.star; let c = this.v + clamp(e * 0.62, -5.5, barrel ? 9 : 7.5);
    if (d < -10.5) c = Math.min(c, vx + (d + 10.5) * 1.6);   // never swallowed
    if (d > 34) c = Math.max(c, vx + (d - 34) * 0.8);        // never lonely
    if (air) c = Math.min(c, vx + (d - 15) * 1.6);           // the curl waits while you are up
    c = clamp(c, -6, 30); w.peelSpeed = damp(w.peelSpeed, c, 3.5, dt); w.peelX += w.peelSpeed * dt;
  }
}
