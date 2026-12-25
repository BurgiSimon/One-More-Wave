// THE DIRECTOR - decides where the ocean breaks, and makes sure something good
// is always about to happen. It never fails you: the curl behind you waits if you
// are slow and chases if you are fast, whichever way you ride.
//
//   Programme  the kind of wave each stretch of one shoulder is going to be
//              (open face, ramp, tube), laid out ahead in metres along the ride
//   Director   one break per swell line near the rider. The one you are riding is
//              tended; the others peel along by themselves until you arrive.
import { clamp, lerp, smooth, damp, noise1, rng, wrapPi } from './mathx.js';
import { Break, GAP } from './wave.js';

const GONE = 1e8;   // further than this is nowhere
const RISE = 4.2;   // s a wave takes to stand up

// hollow: 0 crumbles .. 1 throws a tube · H: face height · star: where the curl
// wants to sit behind you, metres
const KIND = {
  mellow: { hollow: 0.05, H: 3.8, star: 18 },
  wall:   { hollow: 0.20, H: 4.6, star: 14 },
  ramp:   { hollow: 0.30, H: 5.1, star: 13 },
  barrel: { hollow: 1.00, H: 5.0, star: -4.5 },
};
// Sections come in sets: [kind, seconds, height factor]. Every set breathes in
// (open face), lifts (ramp) and ends in a tube.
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
// Some places have a wave of their own.
const PLACES = {
  reef: [[['wall', 4], ['barrel', 14, 0.98]], [['ramp', 5], ['barrel', 17, 1.04]], [['wall', 6], ['barrel', 9, 0.92], ['ramp', 4], ['barrel', 14, 1.06]]],
  bank: [[['ramp', 14, 1.02], ['wall', 4]], [['mellow', 4], ['ramp', 16, 1.12]], [['ramp', 10, 1.08], ['mellow', 4], ['ramp', 12, 1.18]]],
  point: [[['wall', 16], ['ramp', 6]], [['mellow', 9], ['wall', 13, 1.05]], [['wall', 12, 1.08], ['barrel', 8, 0.92]]],
  deep: [[['mellow', 9, 1.2], ['ramp', 8, 1.25], ['barrel', 12, 1.22]], [['wall', 12, 1.25], ['ramp', 9, 1.3]], [['mellow', 8, 1.15], ['barrel', 16, 1.3]]],
};
const HOLD = 30;    // metres of open barrel kept ahead of anyone still inside
const PACE = 12;    // m/s a section is measured with
const ROAM = 8.4;   // m/s a curl peels at when nobody is riding it
const EASY = 6;     // m/s the same, for one that is meant to be met
const LINES = 3;    // lines tended on either side of the rider
const AHEAD = 260;  // metres of programme laid out in front of a curl
const WAKE = 125;   // metres behind a curl after which the water lies clean again, and the next wave may stand up
const LEE = 0.6;    // where less than this much of the swell gets past the land, no wave is worth its name
const SIGHT = 230;  // metres to which somebody out there takes a wave for one to ride to
const WIDE = 230;   // metres between two curls after which they no longer know each other

// s = metres along the ride: dir * x, so it always grows the way the curl runs
class Programme {
  constructor(rand, s, calm, taste = () => null) {
    this.rand = rand; this.calm = calm; this.taste = taste; this.S = []; this.old = null; this.fade = 1; this.end = s - 200; this.set = null; this.i = 0; this.last = -1; this.prev = -1; this.force = null; this.place = null;
    // somebody may arrive at any moment: the first stretch is short and already worth having
    const x = rand(); this.push(calm ? 'mellow' : x < 0.35 ? 'ramp' : x < 0.75 ? 'wall' : 'mellow', 200 + 25 + 45 * rand()); this.fill(s);
  }
  push(kind, len, k = 1) { const K = KIND[kind], v = (0.95 + 0.1 * this.rand()) * k; this.S.push({ kind, x0: this.end, x1: this.end + len, hollow: K.hollow, H: K.H * v, star: K.star }); this.end += len; }
  next() {
    if (this.force) return this.push(this.force, 40 * PACE);
    if (!this.set || this.i >= this.set.length) { const at = this.calm ? null : this.taste(this.end), T = this.calm ? TITLE : PLACES[at] || SETS; if (at !== this.place) { this.place = at; this.last = this.prev = -1; } let i; do i = Math.floor(this.rand() * T.length); while (i === this.last || (T.length > 3 && i === this.prev)); this.prev = this.last; this.last = i; this.set = T[i]; this.i = 0; }
    const [kind, secs, k] = this.set[this.i++]; this.push(kind, secs * lerp(0.9, 1.15, this.rand()) * PACE, k);
  }
  fill(s) { while (this.end < s + AHEAD) this.next(); while (this.S.length > 1 && this.S[0].x1 < s - 260) this.S.shift(); }
  // from here on, play this set: whatever was planned fades out over three seconds
  replan(s, set, force = null, after = 40) { this.old = this.S.map((q) => ({ ...q })); this.fade = 0; const S = this.S; while (S.length > 1 && S[S.length - 1].x0 > s + after - 20) S.pop(); const l = S[S.length - 1]; l.x1 = l.kind === 'barrel' ? Math.min(l.x1, Math.max(l.x0 + 20, s + after + 5)) : after > 40 ? Math.max(l.x0 + 20, s + after) : Math.min(l.x1, s + after); this.end = l.x1; this.set = set; this.i = 0; this.force = force; this.fill(s); }
  at(s) { for (const q of this.S) if (s >= q.x0 && s < q.x1) return q; return this.S[this.S.length - 1]; }
  _blend(S, s, tall, w) {
    let i = 0; const n = S.length - 1; while (i < n && s > S[i].x1) i++; const a = S[i], v0 = tall ? a.H : a.hollow, f = s - a.x0, g = s - a.x1; let v = v0;
    if (i > 0 && f < w) { const p = S[i - 1]; v = lerp(tall ? p.H : p.hollow, v0, smooth(-w, w, f)); } if (i < n && g > -w) { const q = S[i + 1]; v = lerp(v, tall ? q.H : q.hollow, smooth(-w, w, g)); } return v;
  }
  value(s, tall, w) { const v = this._blend(this.S, s, tall, w); return this.fade >= 1 ? v : lerp(this._blend(this.old, s, tall, w), v, smooth(0, 1, this.fade)); }
}

export class Director {
  constructor(wave, bus, seed = 7) {
    this.wave = wave; this.bus = bus; this.rand = rng(seed); this.cur = null; this.calm = false; this.size = 1; this._t = 0; this._x = 0; this._vx = 0; this._vz = 0; this._z = 0;
    this.v = 11; this.star = 13; this.barrelIn = 30; this._stall = 0; this._out = false; this._cov = 0; this.with = 0; this._gone = 0; this._ft = 0; this.own = null; this.closing = 0; this._close = null; this._shutK = NaN; this._lastClose = 0; this._since = 0; this._tt = 0; this._hz = 0; this.eye = rng(seed + 77); this._bare = 0; this._wait = 4; this.cone = 0.72;
    this._dull = 0; for (const e of ['launch', 'snap', 'cutback', 'tubeEnter', 'tubeExit', 'closeout']) bus.on(e, () => { this._dull = 0; });
    this.own = this.stand(0, 1, 12, 1); this._field(0, true); bus.on('start', () => this.begin());
  }
  // a new break on line k whose curl on side `dir` sits `back` metres behind x
  stand(x, dir, back, amp, k = this.wave.k, half = 45) {
    const c = x - dir * (back + half), b = new Break(k, c, { amp, half }); b.right = this._programme(b.b, 1, k); b.left = this._programme(-b.a, -1, k); b.roam = ROAM * lerp(0.85, 1.15, this.rand()); b.was = null; b.mix = 1; this._voice(b);
    const L = this.wave.breaks.get(k); if (L) L.push(b); else this.wave.breaks.set(k, [b]); return b;
  }
  _programme(s, m, k) { return new Programme(this.rand, s, this.calm, (q) => this.taste(q * m, k, Math.max(0, q - s) / 10)); }
  // what the two shoulders of a break are going to be, by ground x. Where breaks have just joined, the old answer fades into the new one.
  _voice(b) {
    const mid = () => (b.hasA && b.hasB ? (b.a + b.b) / 2 : b.hasA ? 1e9 : -1e9), D = this;
    b.hollow = (q) => { const v = q > mid() ? b.right.value(q, false, 9) : b.left.value(-q, false, 9); return b.mix < 1 && b.was ? lerp(b.was(q, false), v, b.mix) : v; };
    b.size = (q) => { const f = smooth(-14, 14, q - mid()), v = (f <= 0 ? b.left.value(-q, true, 26) : f >= 1 ? b.right.value(q, true, 26) : lerp(b.left.value(-q, true, 26), b.right.value(q, true, 26), f)) * D.size * (1 + 0.05 * noise1(q * 0.021)) * (D.closing > 0 && b.k === D._shutK ? 1 + 0.16 * D.closing * smooth(70, 25, Math.abs(q - D._x)) : 1); return b.mix < 1 && b.was ? lerp(b.was(q, true), v, b.mix) : v; };
  }
  // what kind of place the wave will be running into there, so many seconds from now
  taste(x, k, eta = 0) { const w = this.wave, t = w.world?.taste(x, k * GAP - w.flow * Math.min(eta, 25)); return t && t.w > 0.35 ? t.kind : null; }
  setCalm(on) { if (on === this.calm) return; this.calm = on; const p = this.programme(); if (p) { p.calm = on; p.replan(this._x * this.wave.dir, null); } }
  programme() { const b = this.own; return b ? (this.wave.dir > 0 ? b.right : b.left) : null; }
  // a player has just taken over: the first half minute is always open face, a ramp, then a tube
  begin() { this.calm = false; for (const L of this.wave.breaks.values()) for (const b of L) b.left.calm = b.right.calm = false; const p = this.programme(); if (p) p.replan(this._x * this.wave.dir, OPENING); this._since = 0; }
  // debug and photo helper: the whole coming stretch is one kind of wave
  force(kind) { const p = this.programme(); if (!p) return; const s = this._x * this.wave.dir; p.replan(s, null, kind); p.fade = 1; p.old = null; p.S = []; p.end = s - 300; p.push(kind, 4000); this.cur = null; }
  // the set of the day: everything beyond the next hundred metres is relaid, one third bigger
  bigSet() {
    const p = this.programme(), s = this._x * this.wave.dir, at = s + 110; if (!p || this.calm || this.with < 0.8 || p.fade < 1 || p.at(at).kind === 'barrel' || p.at(s).kind === 'barrel') return false;
    p.replan(s, [['wall', 5, 1.15], ['ramp', 15, 1.36], ['barrel', 14, 1.32], ['mellow', 8]], null, 110); this.bus.emit('set', { in: 110 / 12 }); return true;
  }

  // Keep the lines around the rider breaking somewhere worth looking at, and
  // timed so that whoever heads for one arrives at an open face.
  _field(x, first = false) {
    const w = this.wave, R = this.rand, vx = this._vx, vz = this._vz, way = this._way || Math.sign(vx || 1), brisk = Math.abs(vx) > 6;
    for (const k of w.breaks.keys()) if (Math.abs(k - w.k) > LINES + 1) w.breaks.delete(k);
    for (let k = w.k - LINES; k <= w.k + LINES; k++) {
      const L = w.breaks.get(k) || [], mine = k === w.k, off = k - w.k;
      // when and where would the rider meet this line, carrying on like this?
      const dz = k * GAP - this._z, eta = !mine && vz * dz > 0 && Math.abs(vz) > 2.5 ? Math.abs(dz / vz) : 0, X = x + vx * Math.min(eta, 22); let near = 0, best = null, bs = 0, bd = 1e9;
      for (const b of L) {
        if (b.dying) continue; if (b === this.own) { near++; continue; }
        const right = b.hasB ? x - b.b : -1e9, left = b.hasA ? b.a - x : -1e9, out = Math.max(right, left);     // metres from its curls to the rider, on the open side
        if (out > 420 || out < -420) { b.dying = true; continue; }
        // land in its way: a curl does not run up the beach, that shoulder lies down
        if (w.world) for (const s of [-1, 1]) if ((s > 0 ? b.hasB : b.hasA) && !b.dying && w.world.shore(b.curl(s) + s * 10, k * GAP - 3).d < 0) { if (b.hasA && b.hasB && b.b - b.a < 74) b.dying = true; else this._spend(L, b, s, this.own); }
        if (b.dying) continue;
        // nobody looks back: one that has fallen well behind does not count, so the next can stand up ahead
        if (out > -170 && !(brisk && x * way - (way > 0 ? (b.hasB ? b.b : b.a) : -(b.hasA ? b.a : b.b)) > 130)) near++;
        for (const s of [-1, 1]) if (s > 0 ? b.hasB : b.hasA) { const c = b.curl(s) + s * b.roam * eta, d = (X - c) * s; if (d > -70 && d < 190 && Math.abs(d - 38) < Math.abs(bd - 38)) { best = b; bs = s; bd = d; } }
      }
      if (mine) { if (!near && !this.own && (first || this.with < 0.1)) this._seed(k, x + (R() < 0.5 ? -1 : 1) * (130 + 110 * R()), R() < 0.5 ? -1 : 1, first); continue; }
      if (Math.abs(off) === 1 && eta > 0 && eta < 24) {
        // the one you are heading for: its curl hurries or waits a little, so that it is still ahead of you
        if (best) { const need = best.roam + (bd - 38) / Math.max(eta, 2); if (best.rise >= 1) best[bs > 0 ? 'rb' : 'ra'] = clamp(need, 5.5, 13); }
        // or a new one, that comes in from the side no faster than it can stay in the picture
        else if (eta > 4.6) { const s = R() < 0.75 ? way : -way, c = X - s * (26 + EASY * eta), b = Math.hypot(c - x, dz) > 115 && this._seed(k, c, s, false, 8 + 20 * R()); if (b) b.roam = b.va = b.vb = EASY; }
        continue;
      }
      if (!near) this._seed(k, x + Math.sign(vx || 1) * (R() < (brisk ? 0.9 : 0.65) ? 1 : -1) * (Math.abs(off) >= 2 ? 230 * R() : 120 + 130 * R()), R() < 0.5 ? -1 : 1, first || Math.abs(off) >= LINES, 6 + 50 * R());
    }
  }
  // how wide the picture is, held upright or lying down: what counts as in view follows from that
  frame(aspect) { this.cone = Math.min(0.72, 0.16 + 0.42 * aspect); }
  // People look where they are going. When nothing has been breaking in that part of the sea for a few seconds,
  // the next wave stands up there, a good way off. Anything shorter is the sea drawing breath, and wanted.
  _look(dt, x) {
    const w = this.wave, T = w.world, z = this._z, vz = this._vz, h = Math.atan2(this._hz, this._vx), aside = (dx, dz) => Math.abs(wrapPi(Math.atan2(dz, dx) - h)); let seen = this.calm || this.with > 0.3;
    for (let k = w.k - 2; k <= w.k + 2 && !seen; k++) for (const b of w.breaks.get(k) || []) for (const s of [-1, 1]) {
      if (b.dying || !(s > 0 ? b.hasB : b.hasA)) continue; const X = b.curl(s) + s * 10, dx = X - x, dz = k * GAP - z; if (Math.hypot(dx, dz) < SIGHT && aside(dx, dz) < this.cone && !(T?.swell(X, k * GAP) < LEE)) seen = true;
    }
    if (seen) { this._bare = 0; return; } if ((this._bare += dt) < this._wait) return;
    // the line ahead first, then the one beyond it. Its curl runs toward whoever crosses the lines, and along with whoever follows them
    const R = this.eye, cross = Math.abs(vz) > 2.5, to = this._hz < 0 ? -1 : 1; for (const off of [to, 2 * to, -to, 0]) for (let i = 0; i < 6; i++) {
      const k = w.k + off, dz = k * GAP - z, l = 125 + 110 * R(), far = R() < 0.5 ? -1 : 1, half = 6 + 20 * R(); if (l < Math.abs(dz)) continue; const dx = far * Math.sqrt(l * l - dz * dz); if (aside(dx, dz) > this.cone * 0.83) continue;
      const s = cross ? -far : Math.sign(this._vx || 1), X = x + dx + (s === far ? 2 * s * half : 0), eta = cross ? dz / vz : 0, d = (x + this._vx * eta - X) * s - 7 * eta;
      if (eta > 0 && d > -75 && d < 30) continue;   // it would be all white water by the time they are there
      if (this._seed(k, X, s, false, half)) { this._bare = 0; this._wait = 2.5 + 4 * R(); return; }
    }
  }
  // a wave to come upon: its curl on side s starts at X, unless that is land or its shelter, or either end of it would be on top of another
  _seed(k, X, s, up, half = 6 + 40 * this.rand()) {
    const T = this.wave.world; if (T && (T.shore(X, k * GAP).d < 12 || T.swell(X, k * GAP) < LEE)) return null;
    for (const b of this.wave.breaks.get(k) || []) if (!b.dying) for (const p of [X, X - 2 * s * half]) { const d = b.settled(p); if (d < 170 && d > -WAKE) return null; } return this.stand(X, s, 0, up ? 1 : 0, k, half);
  }

  // which programmes and curls each break has left. Curls that meet close the wave out; ones that have run far apart part company.
  _weather(dt, Q, own) {
    for (let i = Q.length - 1; i >= 0; i--) {
      const q = Q[i]; q.age += dt; q.rise = Math.min(1, q.rise + dt / RISE); q.life = clamp(q.life + (q.dying ? -dt / 4.5 : dt / 4.5), 0, 1); q.amp = q.rise * q.life; if (q.mix < 1 && (q.mix = Math.min(1, q.mix + dt / 1.2)) >= 1) q.was = null;
      for (let j = q.scars.length - 1; j >= 0; j--) { const c = q.scars[j]; c.off += dt * (6 + 0.45 * c.off); if (c.off > 100) q.scars.splice(j, 1); }
      if ((q.dying && q.life <= 0) || !(q.hasA || q.hasB || q.scars.length)) { Q.splice(i, 1); continue; }
      if (q.hasA && q.hasB && q.b - q.a > WIDE && !q.scars.length && !q.dying) this._part(Q, q, own);
    }
    for (let i = 0; i < Q.length; i++) for (let j = 0; j < Q.length; j++) {
      const p = Q[i], q = Q[j]; if (p === q || !p || !q || p.dying || q.dying) continue; const meet = p.hasB && q.hasA && p.b >= q.a && p.b - q.a < 40 && p.b < (q.hasB ? q.b : GONE) && q.a > (p.hasA ? p.a : -GONE);
      // one that comes up behind another curl, in its white water, stays behind it: once past, the two waves would have to meet all at once
      if (p.hasB && q.hasB && p.b < q.b && p.b > q.b - 5 && (p !== own || this.wave.dir < 0)) p.vb = Math.min(p.vb, q.vb);
      if (p.hasA && q.hasA && q.a > p.a && q.a < p.a + 5 && (q !== own || this.wave.dir > 0)) q.va = Math.min(q.va, p.va);
      if (p.rise < 1 || q.rise < 1) { // one is still standing up: they wait for each other nose to nose
        if (meet) { // a new one that appears across an old one gives way: only what nobody can see yet may move at once
          const g = p.b - q.a, stay = g > 1 ? p.rise / (p.rise + q.rise + 1e-6) : p === own && this.wave.dir > 0 ? 1 : q === own && this.wave.dir < 0 ? 0 : 0.5; p.b = q.a = q.a + g * stay;
        } continue;
      }
      if (meet) { this._join(Q, p, q, own); return; }
      // run into the back of the white water of the one ahead: this curl is spent, and lies down
      if (p.hasB && q.hasB && p.b < q.b && p.b > (q.hasA ? Math.max(q.a, q.b - 84) : q.b - 84)) { this._spend(Q, p, 1, own); return; } if (p.hasA && q.hasA && q.a > p.a && q.a < (p.hasB ? Math.min(p.b, p.a + 84) : p.a + 84)) { this._spend(Q, q, -1, own); return; }
    }
  }
  _spend(Q, q, side, own) { let o = q; if (q.rise < 1) { q.dying = true; return; }   // still standing up: half of it cannot be told apart from the sea behind it yet
    if (q.hasA && q.hasB) { if (q.b - q.a < 74) return;   // too narrow to be told apart yet
    o = this._part(Q, q, own); if (!(side > 0 ? o.hasB : o.hasA)) o = q; } o.dying = true; }
  _part(Q, q, own) { // two curls that have lost sight of each other go on as two waves
    const o = new Break(q.k, 0, { amp: 1 }); o.a = q.a; o.b = q.b; o.va = q.va; o.vb = q.vb; o.age = q.age; o.life = q.life; o.amp = q.amp; o.roam = q.roam; o.ra = q.ra; o.rb = q.rb; o.left = q.left; o.right = q.right; o.was = null; o.mix = 1; const left = q === own && this.wave.dir < 0; o[left ? 'hasA' : 'hasB'] = false; q[left ? 'hasB' : 'hasA'] = false; this._voice(o); Q.push(o); return o;
  }
  _join(Q, p, q, own) { // p's right curl and q's left one have met: a closeout, and one wave where there were two
    const keep = q === own ? q : p, go = keep === p ? q : p, m = (p.b + q.a) / 2, ghost = (b) => ({ ...b, left: b.left, right: b.right }), P0 = ghost(p), Q0 = ghost(q); this._voice(P0); this._voice(Q0);
    // what each was fades into the other across the seam, by the same measure as `agree` in wave.js has blended them up to now
    keep.was = (x, tall) => { const f = 1 / (1 + Math.exp((m - x) / 4)); if (f < 0.002) return tall ? P0.size(x) : P0.hollow(x); if (f > 0.998) return tall ? Q0.size(x) : Q0.hollow(x); return tall ? lerp(P0.size(x), Q0.size(x), f) : lerp(P0.hollow(x), Q0.hollow(x), f); }; keep.mix = 0; keep.scars = [...p.scars, ...q.scars, { x: p.b, off: 0 }]; if (p.b - q.a > 2) keep.scars.push({ x: q.a, off: 0 });
    if (keep === p) { p.b = q.b; p.vb = q.vb; p.hasB = q.hasB; p.right = q.right; p.rb = q.rb; } else { q.a = p.a; q.va = p.va; q.hasA = p.hasA; q.left = p.left; q.ra = p.ra; }
    Q.splice(Q.indexOf(go), 1); if (keep === own || go === own) this._shut(m);
  }

  step(dt, r) {
    const w = this.wave; w.t += dt; w.drift += w.flow * dt; this._t += dt; this._since += dt; const x = this._x = r.x; this._vx = r.vel.x; this._z = r.p.z; this._hz = r.vel.z; this._vz = r.vel.z + r.carry.z; if (Math.abs(r.vel.x) > 3) this._way = Math.sign(r.vel.x);
    // which line is the rider with, which break on it, and which shoulder of that?
    if (r.k !== w.k) { w.k = r.k; this._leave(); }
    const L = w.breaks.get(w.k), on = r.mode === 'ride' && r.u > 4.4 && r.u < 13 && Math.abs(Math.sin(r.th)) < 0.92, way = r.side; let b = this.own;
    if (b && (b.k !== w.k || b.dying || !L || !L.includes(b))) { this._leave(); b = null; }
    const at = w.breakAt(x); const rising = b && b.rise < 1 && way === w.dir && b.settled(x) > -5 && b.settled(x) < 95;   // a wave that is standing up for the rider stays theirs
    const free = b && b.d(x) < -95 && at && at.d(x) > 0 && at.d(x) < 95;   // ours has run off, and the open face of the next one is right here: no need for yet another to stand up
    if (at && at !== b && !rising && !at.dying && (at.hasA || at.hasB) && (!b || free || at.d(x) < b.d(x) - 12)) { this._leave(); b = this.own = at; w.dir = at.side(x); }
    if (b && !b.hasA && !b.hasB) { this._leave(); b = null; }
    if (b) { const s = b.side(x); if (s !== w.dir && (this.with < 0.25 || !(w.dir < 0 ? b.hasA : b.hasB) || Math.abs(x - (b.a + b.b) / 2) > 10)) { w.dir = s; this.with = 0; this.cur = null; } }
    const going = b && way === w.dir, dNow = b ? (b.rise < 1 ? b.settled(x) : b.d(x)) : 999;
    // riding along a line with nothing breaking near, or away from what does: let it stand up behind you
    if (on && !(this.closing > 0.3) && !(w.world && w.world.swell(x + way * 30, w.k * GAP) < 0.6) && (!b || dNow > 95 || dNow < (going ? -80 : -46) || (!going && dNow > 60))) { this._gone += dt; if (this._gone > 0.45) { this._gone = 0; if (b && dNow > 60) b.dying = true; this._leave(); b = this.own = this.stand(x, way, 30, 0, w.k, dNow < -46 ? clamp(-dNow / 2 - 16, 5, 10) : 10); w.dir = way; } } else this._gone = 0;
    const tend = this.own && way === w.dir && this.own.d(x) < 95 && r.u > 2.5 && (r.u < 14 || r.mode !== 'ride') ? 1 : 0; this.with = damp(this.with, tend, tend ? 3 : 0.7, dt); this._dull += this.with > 0.6 ? dt : 0.5 * dt;

    this._ft -= dt; if (this._ft <= 0) { this._ft = 0.5; this._field(x); this._look(0.5, x); this._ahead(x); this._stir(x); b = this.own; }
    for (const [k, Q] of w.breaks) {
      for (let i = 0; i < Q.length; i++) {
        const q = Q[i], own = q === b; for (const p of [q.left, q.right]) if (p.fade < 1) { p.fade += dt / 3; if (p.fade >= 1) p.old = null; }
        if (q.hasB && (!own || w.dir < 0)) { q.b += (q.vb = damp(q.vb, q.rb ?? q.roam, 1, dt)) * dt; q.right.fill(q.b); } if (q.hasA && (!own || w.dir > 0)) { q.a -= (q.va = damp(q.va, q.ra ?? q.roam, 1, dt)) * dt; q.left.fill(-q.a); }
        if (own) (w.dir > 0 ? q.right : q.left).fill(Math.max(q.curl(w.dir) * w.dir, x * w.dir));
      }
      this._weather(dt, Q, b); if (!Q.length) w.breaks.delete(k);
    }
    if (b && this.own === b) { this._tend(dt, r, b); w.peelX = b.curl(w.dir); w.peelSpeed = w.dir > 0 ? b.vb : b.va; } else { w.peelX = x - w.dir * 300; w.peelSpeed = ROAM; this.barrelIn = 99; r.pull = damp(r.pull || 0, 0, 5, dt); this.closing = damp(this.closing, 0, 2, dt); }
    r.closing = this.closing; r.d = b ? b.d(x) : 999;
  }
  // Somebody is only gliding along, and nothing has happened for a while: whatever was planned here, the wave lifts and covers them.
  _stir(x) {
    const p = this.programme(), s = x * this.wave.dir; if (this._dull < 19 || !p || this.calm || p.force || p.fade < 1 || this._close || this.with < 0.85) return;
    for (const q of p.S) if (q.kind === 'barrel' && q.x1 > s && q.x0 < s + 110) return; this._dull = 0; p.replan(s, [['ramp', 3], ['barrel', 12.5, 0.97], ['wall', 5]]);
  }
  _leave() { this.own = null; this.with = 0; this.cur = null; this._cov = 0; this._close = null; }

  // What comes at you along your own line? Mostly nothing: it lies down before you meet.
  // Once in a while it is let through, and the wave closes out: see _tend.
  _ahead(x) {
    const w = this.wave, b = this.own, L = w.breaks.get(w.k); if (!b || !L || this.with < 0.4) return; const dir = w.dir, due = !this.calm && !this._close && this.with > 0.85 && this._since > 90 && this._t - this._lastClose > 170 && this.programme()?.at(x * dir + 90).kind !== 'barrel';
    if (due) { const q = this._seed(w.k, x + dir * (225 + 30 * this.rand()), -dir, false, 14); if (q) { this._close = q; this._lastClose = this._t; } }
    for (const q of L) {
      if (q === b || q.dying) continue; const face = q.curl(-dir), same = q.curl(dir), gap = (face - x) * dir, lead = (same - x) * dir;
      if (Math.abs(face) < GONE && gap > -30) {
        if (this._close === q) continue; if (due && gap > 95 && gap < 260) { this._close = q; this._lastClose = this._t; } else q.dying = true;
      } else if (Math.abs(same) < GONE && lead > -20 && lead < 330) { if (lead < 150) q.dying = true; else q[dir > 0 ? 'rb' : 'ra'] = clamp((dir > 0 ? b.vb : b.va) + 2, 8, 16); }
    }
  }
  _shut(x) { this._close = null; this.bus.emit('closeout', { x }); this._leave(); }

  // The curl you are riding with. s, d and speeds are all measured along the ride.
  _tend(dt, r, b) {
    const w = this.wave, dir = w.dir, p = dir > 0 ? b.right : b.left, sx = r.x * dir, S = p.S, curl = b.curl(dir) * dir, s = p.at(sx + 5), W = this.with;
    if (s !== this.cur) { this.cur = s; this._out = false; this._cov = 0; if (W > 0.3) this.bus.emit('section', { kind: s.kind }); }
    let nb = 1e9; for (const q of S) if (q.kind === 'barrel' && q.x1 > sx) { nb = Math.max(0, q.x0 - sx); break; } this.barrelIn = W > 0.3 ? nb / 12 : 99;
    const d = sx - curl, barrel = s.kind === 'barrel', air = r.mode === 'air', left = s.x1 - sx, hollowAt = (q) => w.hollow(q * dir);
    // a tube never backs off on top of you: the end of it keeps its distance until you are out
    // and it never runs out before it has covered you: fast surfers cross the metres quicker, not the tube
    if (r.inTube) this._cov += dt; const owed = barrel && this._cov < (s.least ??= 1 + 3 * this.rand()) && !(this._out && d > 6);
    const more = barrel ? Math.min((owed ? 48 : HOLD) - left, 40 * dt) : 0; if (more > 0 && (owed || d < 9) && r.mode !== 'under' && W > 0.5) { let on = false; for (const q of S) { if (on) q.x0 += more; if (q === s) on = true; if (on) q.x1 += more; } p.end += more; }
    this._stall = damp(this._stall, r.holding ? 1 : 0, r.holding ? 1.1 : 1.6, dt);
    let star = s.star; const leaving = barrel && left < 42 && !owed;                     // let the curl drop back before the wave backs off: out of the mouth, into the light
    if (leaving) star = 13; else if (barrel) { const go = r.drive || 0; star += -4.5 * this._stall * (1 - go) + 14 * go; if (r.inTube) this._out = true; if (air) star = 15; star = lerp(Math.max(star, 14), star, smooth(0.5, 0.95, hollowAt(curl + 2))); }   // the curl closes in only once it is throwing itself. hold: sink back into it. pump: drive for daylight
    else { star += 2.6 * noise1(this._t * 0.16 + 3.1); if (air) star = Math.max(star, 15); }                                  // the curl breathes, nearer and farther
    this.star = damp(this.star, star, star < this.star ? 1.5 : barrel ? 2.0 : 1.0, dt);
    // while the lip throws, launches wait and the board leans toward the slot.
    // Once you have been in and pumped out ahead of it, the lip is yours again.
    const want = barrel && hollowAt(sx) > 0.45 ? W * (1 - smooth(6, 10, d) * (this._out || left < 30 ? 1 : 0)) : 0; r.pull = damp(r.pull || 0, want, want ? 3.5 : 5, dt);
    // the curl follows the rider's *average* pace, so pumping gets you ahead of
    // it and stalling lets it come over you
    const V = dir > 0 ? 'vb' : 'va', v0 = b[V], vs = r.mode === 'under' ? v0 : r.vel.x * dir; this.v = damp(this.v, clamp(vs, 0, 24), 0.55, dt);
    const q = this._close, gap = q && !q.dying && q.k === b.k ? (q.curl(-dir) - r.x) * dir : 1e9; this.closing = damp(this.closing, smooth(80, 30, gap) * smooth(0.4, 0.8, W), 5, dt); if (q) this._shutK = b.k;   // the whole line swells for it, both walls alike, whichever of them the rider ends up on
    const e = d - this.star; let c = this.v + clamp(e * 0.62, -5.5, barrel ? 9 : 7.5);
    if (d < -10.5) c = Math.min(c, vs + (d + 10.5) * 1.6);   // never swallowed
    if (d > 34) c = Math.max(c, vs + (d - 34) * 0.8);        // never lonely
    if (air) c = Math.min(c, vs + (d - 15) * 1.6);           // the curl waits while you are up
    c = lerp(b.roam || ROAM, clamp(c, -6, 30), smooth(0.15, 0.85, W)); b[V] = damp(v0, c, 3.5, dt); if (dir > 0) b.b += b[V] * dt; else b.a -= b[V] * dt;
  }
}
