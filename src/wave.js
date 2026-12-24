// THE SEA
// ---------------------------------------------------------------------------
// One continuous parametric surface P(x, u) for the whole ocean, used by the
// physics, the water mesh, the particles and the camera alike.
//
//   x : metres along the swell lines. Fixed to the ground.
//   y : up. 0 = still water.
//   z : across them. -z = the way the swell travels, +z = out to sea. This axis
//       travels WITH the swell, so every line of waves stands still in z while the
//       water, and everything fixed to the world, streams toward +z at `flow`.
//       World position of a point: (x, z - drift).
//   u : runs along the cross-section, line after line, toward +z. Line k owns
//       u in [24k, 24k+24): flats, trough, face, lip, crest, back, flats again.
//       Everywhere in the code `u` is local (0..24) together with a line number k;
//       running past either end simply carries on into the neighbouring line.
//
// Real swell arrives as parallel lines, so that is the whole ocean: long rollers
// everywhere, a lower swell in the middle of the flats between two of them, and on
// each line a stretch that stands up and BREAKS. A break has
// white water in the middle and up to two curls running away from it, one toward
// -x and one toward +x. `d` is the distance ahead of the nearer curl:
//   d > 200 rolling swell · d ~ 20 open wall · d ~ 8 pitching lip ·
//   d = 0 lip touches down · -14 < d < 0 inside the tube · d < -18 foam pile
// "hollow" (0..1) chooses between a crumbling wave and a throwing barrel.
import { clamp, sat, lerp, smooth, noise1, v3, set3, cross3, norm3 } from './mathx.js';

export const P = 24;            // control points per line, and the length of a line in u
export const GAP = 128;         // metres from one line to the next
// Semantic positions in u (B-spline: ctrl i peaks at u = i - 1)
export const U = {
  FLAT: 2.4,     // flat water in front
  TROUGH: 5.2,   // bottom of the face
  LOW: 6.6,      // bottom-turn transition
  MID: 8.2,      // middle of the face
  HIGH: 9.8,     // upper face
  LIP: 11.4,     // just under the lip: launch line
  TIP: 14.0,     // the lip tip (falling curtain edge when throwing)
  TOP: 15.6,     // top of the lip
  CREST: 17.0,   // crest / highest point behind the lip
  BACK: 19.5,    // back slope
};

// [zH, yH] for control points 4..21 of a line, in face heights
//          4             5              6              7              8              9              10             11             12             13             14             15             16             17             18            19           20           21
const K = {
  swell: [[-3.3, 0], [-2.6, 0.0], [-2.0, 0.03], [-1.55, 0.11], [-1.2, 0.24], [-0.9, 0.42], [-0.66, 0.60], [-0.46, 0.75], [-0.31, 0.85], [-0.2, 0.91], [-0.12, 0.945], [-0.05, 0.965], [0.02, 0.975], [0.14, 0.975], [0.36, 0.93], [0.72, 0.78], [1.3, 0.46], [2.2, 0.14]],
  wall: [[-2.6, 0], [-2.0, -0.01], [-1.5, -0.025], [-1.12, 0.015], [-0.82, 0.13], [-0.58, 0.31], [-0.39, 0.52], [-0.25, 0.72], [-0.15, 0.87], [-0.09, 0.96], [-0.045, 1.01], [0.0, 1.04], [0.05, 1.05], [0.15, 1.035], [0.38, 0.95], [0.74, 0.78], [1.3, 0.46], [2.2, 0.14]],
  pitch: [[-2.5, 0], [-1.85, -0.015], [-1.36, -0.035], [-0.97, -0.01], [-0.64, 0.09], [-0.38, 0.26], [-0.19, 0.48], [-0.08, 0.70], [-0.05, 0.88], [-0.09, 1.0], [-0.17, 1.07], [-0.2, 1.115], [-0.12, 1.14], [0.06, 1.12], [0.36, 1.0], [0.74, 0.8], [1.3, 0.47], [2.2, 0.14]],
  thrw: [[-2.45, 0], [-1.8, -0.015], [-1.3, -0.035], [-0.9, -0.02], [-0.54, 0.06], [-0.24, 0.22], [-0.03, 0.44], [0.05, 0.69], [-0.02, 0.92], [-0.22, 1.09], [-0.5, 1.09], [-0.76, 0.96], [-0.66, 1.08], [-0.3, 1.22], [0.18, 1.11], [0.68, 0.84], [1.3, 0.48], [2.2, 0.14]],
  tube: [[-2.45, 0], [-1.85, -0.01], [-1.4, -0.03], [-0.95, -0.035], [-0.5, 0.02], [-0.12, 0.17], [0.13, 0.42], [0.17, 0.74], [0.02, 1.02], [-0.36, 1.17], [-0.8, 1.02], [-1.16, 0.52], [-1.34, -0.14], [-1.26, 0.66], [-0.66, 1.33], [0.32, 1.13], [1.2, 0.54], [2.2, 0.14]],
  pile: [[-2.9, 0], [-2.5, 0.0], [-2.2, 0.03], [-2.0, 0.10], [-1.86, 0.19], [-1.72, 0.28], [-1.56, 0.36], [-1.38, 0.43], [-1.18, 0.49], [-0.97, 0.54], [-0.75, 0.58], [-0.52, 0.61], [-0.28, 0.63], [-0.02, 0.63], [0.3, 0.59], [0.72, 0.48], [1.3, 0.28], [2.2, 0.08]],
  crumble: [[-2.6, 0], [-2.0, -0.01], [-1.55, 0.0], [-1.22, 0.07], [-0.96, 0.19], [-0.74, 0.34], [-0.55, 0.50], [-0.4, 0.65], [-0.29, 0.77], [-0.21, 0.85], [-0.13, 0.9], [-0.05, 0.93], [0.03, 0.94], [0.15, 0.92], [0.4, 0.84], [0.75, 0.68], [1.3, 0.4], [2.2, 0.12]],
};
const FIRST = 4, SHAPED = 18;
const flat = Object.fromEntries(Object.entries(K).map(([k, a]) => {
  if (a.length !== SHAPED) throw new Error(`profile ${k} has ${a.length} points, want ${SHAPED}`);
  const f = new Float64Array(SHAPED * 2); a.forEach((p, i) => { f[i * 2] = p[0]; f[i * 2 + 1] = p[1]; }); return [k, f];
}));
// key profiles along d for a hollow wave and for a crumbling one
const keys = (a) => a.map(([d, name]) => [d, flat[name]]);
const HOLLOW = keys([[-34, 'pile'], [-21, 'pile'], [-13, 'tube'], [0, 'tube'], [3.4, 'thrw'], [7.5, 'pitch'], [17, 'wall'], [34, 'wall'], [78, 'swell'], [500, 'swell']]);
const SOFT = keys([[-34, 'pile'], [-9, 'pile'], [0, 'crumble'], [8, 'wall'], [17, 'wall'], [34, 'wall'], [78, 'swell'], [500, 'swell']]);
function keyAt(track, d, o, soft) { // finds the two keys around d and the blend between them
  const n = track.length - 1; let i = 0; if (d > track[0][0]) while (i < n && d >= track[i + 1][0]) i++; const p = track[i], q = track[Math.min(i + 1, n)], t = d <= track[0][0] || i === n ? 0 : (d - p[0]) / (q[0] - p[0]), v = t * t * (3 - 2 * t);
  if (soft) { o.sa = p[1]; o.sb = q[1]; o.st = v; } else { o.ha = p[1]; o.hb = q[1]; o.ht = v; }
}
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const LEAN = 20;                 // metres the shoulders run ahead of the curl
const FAR = 999;                 // d where nothing is breaking
const MID = 8.5;                 // half the spread of the control points under the second swell, metres

const GONE = 1e9;                // where a curl is that is not there

// Where a line is breaking. a, b: x of the two curls (a runs toward -x, b toward
// +x); either may be missing, then the white water behind the other just runs out.
// amp 0..1: how much of a wave there is right now. It is `rise` while the wave
// stands up, and `life` while it lies down again. scars: where two curls have met
// and the white water between them is still settling. hollow(x), size(x): what kind
// of wave each stretch is, in ground x.
export class Break {
  constructor(k, x, { H = 4.6, amp = 0, half = 3, hollow = () => 0.2, size = null } = {}) { this.k = k; this.a = x - half; this.b = x + half; this.va = this.vb = 8.5; this.hasA = this.hasB = true; this.rise = amp; this.life = 1; this.amp = amp; this.H = H; this.hollow = hollow; this.size = size; this.age = 0; this.dying = false; this.scars = []; }
  // metres ahead of the nearer curl. A wave that is still standing up is one whose curl is still far away.
  d(x) { const l = 1 - this.rise, e = this.settled(x); return l > 0 ? Math.max(e, -100 + 40 * l) + 360 * l * l : e; }
  // the same once it has stood up
  settled(x) {
    let e = this.hasB ? (this.hasA ? smax(x - this.b, this.a - x, 6) : x - this.b) : this.hasA ? this.a - x : -GONE; const S = this.scars;
    for (let i = 0; i < S.length; i++) { const m = x - S[i].x; e = smax(e, -m * m / Math.sqrt(m * m + 9) - S[i].off, 6); } return e;
  }
  reach(d) { const f = smooth(-95, -42, d) * smooth(250, 140, d); return this.life < 1 ? f * smooth(0, 1, this.life) : f; }   // how much of the wave has stood up there
  side(x) { return this.hasA && this.hasB ? (x - (this.a + this.b) / 2 < 0 ? -1 : 1) : this.hasA ? -1 : 1; }
  curl(side) { return side < 0 ? (this.hasA ? this.a : GONE) : this.hasB ? this.b : -GONE; }   // a missing one is far behind anybody
}

export class Wave {
  constructor() {
    this.t = 0; this.flow = 6.2; this.drift = 0;   // drift: metres the water has streamed past the lines
    this.k = 0; this.dir = 1;                      // the line the rider is on, and which way its nearer curl runs
    this.peelX = -12; this.peelSpeed = 10;         // that curl, in ground x, and its speed along dir
    this.breaks = new Map();                       // line number -> [Break, ...]
    this.world = null;                             // what lies where: swell dies away in the lee of an island and stands up out deep
    this._L = newState(); this._M = newState(); this._c4 = new Float64Array(8); this._F = { x: NaN, k: 0, t: -1, z: 0, h: 0 }; this._K = Array.from({ length: 32 }, () => ({ k: NaN, H: 0, z: 0, a: 0, b: 0, c: 0, m: 0 }));
  }
  // ambient chop on the open water, kept small. GLSL twin lives in SWELL_GLSL.
  static swell(x, z, t) { return 0.10 * Math.sin(x * 0.11 + z * 0.19 + t * 0.9) + 0.07 * Math.sin(-x * 0.17 + z * 0.11 + t * 1.15) + 0.045 * Math.sin(x * 0.31 + z * 0.27 - t * 1.6); }
  // 1 on open water, 0 on the shaped part of a line. In local u, GLSL twin below.
  static open(u) { return u < U.CREST ? smooth(4.9, 3.1, u) : smooth(18.6, 21.4, u); }

  // what never changes about a line: remembered for the few lines in sight
  _line(k) { const c = this._K[k & 31]; if (c.k !== k) { c.k = k; c.H = 1.6 + 0.35 * noise1(k * 5.1 + 0.5); c.z = k * GAP + 7 * noise1(k * 3.7); c.a = k * 17.3; c.b = k * 31.7; c.c = 7.3 + k; c.m = k * 11.3 + 0.7; } return c; }
  // Everything one line does at one x: crest position, height, how it breaks.
  // Several breaks can have a say here. They are laid over each other: open faces
  // first, the nearest curl's on top, then white water, what is left of the oldest last.
  _state(x, k, o) {
    const L = this.breaks.get(k), K = this._line(k), Y = o.lay; let n = 0;
    if (L) for (let i = 0; i < L.length; i++) {
      const B = L[i], e = B.d(x); if (e >= 250 || e <= -95) continue; let f = B.reach(e);
      if (L.length > 1) for (let j = 0; j < L.length; j++) if (j !== i) f *= e > 4 ? clear(L[j], x, B.side(x), B) : e < -4 ? tail(L[j], x, B) : lerp(tail(L[j], x, B), clear(L[j], x, B.side(x), B), smooth(-4, 4, e));   // the two do not quite agree at the curl: pass from one to the other, or the wave tears there
      if (f <= 0) continue; const q = Y[n] || (Y[n] = newLayer()); q.e = e; q.f = f; q.l = B.life; q.ho = B.rise < 1 ? smooth(0.55, 1, B.rise) * B.hollow(x) : B.hollow(x); q.H = B.size ? B.size(x) : B.H; n++;
      for (let j = n - 1; j > 0 && under(Y[j], Y[j - 1]); j--) { const t = Y[j]; Y[j] = Y[j - 1]; Y[j - 1] = t; }
    }
    if (n > 1) agree(Y, n);
    let H = K.H + 0.6 * noise1(x * 0.011 + K.a), zc = K.z + 9 * noise1(x * 0.0042 + K.b) + 0.55 * noise1(x * 0.018 + K.c), dry = 1, up = 0, lean = 0, d = FAR, ho = 0, best = 0; o.n = n;
    for (let i = 0; i < n; i++) {
      const q = Y[i], e = q.e, f = q.f; keyAt(HOLLOW, e, q, 0); keyAt(SOFT, e, q, 1); q.mix = smooth(0.12, 0.62, q.ho); const far = Math.max(0, e - 14);
      H += (q.H * lerp(1, 0.42, smooth(55, 210, e)) * lerp(1, 0.55, smooth(-14, -70, e)) - H) * f; up += (smooth(150, 60, e) - up) * f; dry *= 1 - f;
      lean += (LEAN * Math.exp(-far * far / 6400) + (e < 0 ? Math.min(-e, 40) * 0.05 : 0) - lean) * f; if (f > 0.5 || f >= best) { best = f; d = e; ho = q.ho; }
    }
    let w = 1 - dry, lee = 1; zc += lean;   // the breaking part hangs back, its shoulders lean toward the beach
    if (this.world) { lee = this.world.swell(x, zc); H *= w > 0 ? lerp(lee, Math.min(lee, 1.15), w) : lee; if (lee < 1) w *= lee; }
    // an unbroken roller is a long hill whatever its height: only where it stands up does it draw together
    H = Math.max(H, 0.02); o.B = H < 4.8 ? H + (2.4 - 0.5 * H) * (1 - up * Math.min(1, lee)) : H;
    o.x = x; o.k = k; o.zc = zc; o.H = H; o.sw = Math.min(lee, 1); o.w = w; if (w > 0.02) { o.d = d; o.ho = ho; } else { o.d = FAR; o.ho = 0; } return o;
  }
  // control point i (0..23) of the line described by S, as [z, y]
  _ctrl(S, i, out, j) {
    if (i >= FIRST && i < FIRST + SHAPED) {
      const q = (i - FIRST) * 2, r = flat.swell, c = S.sw; let z = r[q], y = r[q + 1];
      for (let l = 0; l < S.n; l++) {
        const Y = S.lay[l], a = Y.sa, b = Y.sb, v = Y.st, m = Y.mix, f = Y.f * c; let Z = a[q] + (b[q] - a[q]) * v, W = a[q + 1] + (b[q + 1] - a[q + 1]) * v;
        if (m > 0) { const g = Y.ha, h = Y.hb, t = Y.ht; Z += (g[q] + (h[q] - g[q]) * t - Z) * m; W += (g[q + 1] + (h[q + 1] - g[q + 1]) * t - W) * m; }
        z += (Z - z) * f; y += (W - y) * f;
      }
      out[j] = S.zc + z * S.B; out[j + 1] = y * S.H; return;
    }
    if (i === 3) { out[j] = S.zc - 1.2 * S.H - 12; out[j + 1] = 0; return; }
    if (i === 22) { out[j] = S.zc + 1.2 * S.H + 16; out[j + 1] = 0.02 * S.H; return; }
    if (i === 23) this._flats(S, this._neighbour(S, 1), 0, out, j); else this._flats(this._neighbour(S, -1), S, i + 1, out, j);
  }
  // The flats between two lines, points 23, 0, 1 and 2: the second swell. It is
  // low and as wide as a few boards, never halfway, never the same height for long.
  _flats(back, front, n, out, j) {
    const F = this._F, x = back.x, b = front.zc - 1.2 * front.H - 12;
    if (F.x !== x || F.k !== back.k || F.t !== this.t) { // the four points come one after the other: work out what they share once
      const q = x * 0.0061 + this._line(back.k).m; F.x = x; F.k = back.k; F.t = this.t;
      F.z = 0.5 * (back.zc + 1.2 * back.H + 16 + b) + 9 * noise1(q * 0.7 + 40.1); F.h = Math.max(0, 0.85 + 0.55 * noise1(q)) * Math.min(back.sw, front.sw);
    }
    if (n === 3) { out[j] = 0.5 * (F.z + MID + b); out[j + 1] = 0; return; }
    out[j] = F.z + (n - 1) * MID; out[j + 1] = n === 1 ? 1.38 * F.h : 0.12 * F.h;
  }
  _neighbour(S, by) { const M = S.near || (S.near = newState()); if (M.x !== S.x || M.k !== S.k + by || M.t !== this.t) { this._state(S.x, S.k + by, M); M.t = this.t; } return M; }

  // all 24 control points of line k at x -> out[2i] = z, out[2i+1] = y
  controls(x, k, out, S = this._M) {
    this._state(x, k, S); if (S.near) S.near.t = -1; this._F.x = NaN; for (let i = 0; i < FIRST; i++) this._ctrl(S, i, out, i * 2); for (let i = FIRST + SHAPED; i < P; i++) this._ctrl(S, i, out, i * 2);
    this._shaped(S, out); return S;
  }
  // the shaped points as in _ctrl, but layer by layer: this runs for every column of the mesh in every frame
  _shaped(S, out) {
    const r = flat.swell, o = FIRST * 2, N = SHAPED * 2; for (let q = 0; q < N; q++) out[o + q] = r[q];
    for (let l = 0; l < S.n; l++) {
      const Y = S.lay[l], f = Y.f * S.sw, m = Y.mix, v = Y.st, t = Y.ht, a = f * (1 - m) * (1 - v), b = f * (1 - m) * v, c = f * m * (1 - t), d = f * m * t, e = 1 - f, sa = Y.sa, sb = Y.sb, ha = Y.ha, hb = Y.hb;
      if (m > 0 && m < 1) for (let q = 0; q < N; q++) out[o + q] = e * out[o + q] + a * sa[q] + b * sb[q] + c * ha[q] + d * hb[q];
      else if (m > 0) for (let q = 0; q < N; q++) out[o + q] = e * out[o + q] + c * ha[q] + d * hb[q];
      else for (let q = 0; q < N; q++) out[o + q] = e * out[o + q] + a * sa[q] + b * sb[q];
    }
    const z = S.zc, B = S.B, H = S.H; for (let q = 0; q < N; q += 2) { out[o + q] = z + out[o + q] * B; out[o + q + 1] *= H; }
  }
  // the same plus the first three points of the next line, so a drawing of this line can run right up to it
  column(x, k, out, S) {
    S = this.controls(x, k, out, S); const N = this._neighbour(S, 1);
    for (let i = 0; i < 3; i++) this._flats(S, N, i + 1, out, 2 * (P + i)); S.side = S.w > 0.02 ? this.sideAt(x, k) : 0; S.cov = coverOf(S); return S;
  }
  // column() for drawing. What the two neighbours have to say barely changes over a few
  // metres, so knot() asks them now and then and the columns in between share the answer:
  //   e[o..]: the gap toward the beach (where it begins, its lee, two noises), the gap
  //   out to sea (where it ends, the same three), then d and crest z of the line on the beach side
  knot(x, k, e, o) {
    const M = this._M; let q = x * 0.0061 + this._line(k - 1).m; this._state(x, k - 1, M); if (M.near) M.near.t = -1; e[o] = M.zc + 1.2 * M.H + 16; e[o + 1] = M.sw; e[o + 2] = 9 * noise1(q * 0.7 + 40.1); e[o + 3] = 0.85 + 0.55 * noise1(q); e[o + 8] = M.d; e[o + 9] = M.zc;
    q = x * 0.0061 + this._line(k).m; this._state(x, k + 1, M); e[o + 4] = M.zc - 1.2 * M.H - 12; e[o + 5] = M.sw; e[o + 6] = 9 * noise1(q * 0.7 + 40.1); e[o + 7] = 0.85 + 0.55 * noise1(q);
  }
  drawn(x, k, out, S, e, o, f) {   // e holds two knots, at o and o + KNOT; f is how far x is from the one to the other
    this._state(x, k, S); if (S.near) S.near.t = -1; this._shaped(S, out); const at = (i) => e[o + i] + (e[o + KNOT + i] - e[o + i]) * f, a = S.zc - 1.2 * S.H - 12, b = S.zc + 1.2 * S.H + 16;
    let z = 0.5 * (at(0) + a) + at(2), h = Math.max(0, at(3)) * Math.min(at(1), S.sw); out[0] = z; out[1] = 1.38 * h; out[2] = z + MID; out[3] = 0.12 * h; out[4] = 0.5 * (z + MID + a); out[5] = 0; out[6] = a; out[7] = 0;
    const c = at(4); z = 0.5 * (b + c) + at(6); h = Math.max(0, at(7)) * Math.min(S.sw, at(5)); out[44] = b; out[45] = 0.02 * S.H; out[46] = z - MID; out[47] = 0.12 * h; out[48] = z; out[49] = 1.38 * h; out[50] = z + MID; out[51] = 0.12 * h; out[52] = 0.5 * (z + MID + c); out[53] = 0;
    S.side = S.w > 0.02 ? this.sideAt(x, k) : 0; S.cov = coverOf(S); return S;
  }
  // position and du-tangent of the section at x
  _eval(x, u, k, out) {
    const U0 = Math.floor(u), f = u - U0, c = this._c4; let S = this._L; const kk = k + Math.floor(U0 / P); if (S.x !== x || S.k !== kk || S.t !== this.t) { this._state(x, kk, S); S.t = this.t; }
    for (let j = 0; j < 4; j++) { const I = U0 + j, l = k + Math.floor(I / P); if (l !== S.k) { S = this._M2 || (this._M2 = newState()); if (S.x !== x || S.k !== l || S.t !== this.t) { this._state(x, l, S); S.t = this.t; } } this._ctrl(S, I - Math.floor(I / P) * P, c, j * 2); }
    return spline(c, 0, f, out);
  }
  state(x, k = this.k) { return this._state(x, k, this._S || (this._S = newState())); }
  height(x, k = this.k) { return this.state(x, k).H; }
  hollow(x, k = this.k) { return this.state(x, k).ho; }
  crestZ(x, k = this.k) { return this.state(x, k).zc; }
  dAt(x, k = this.k) { return this.state(x, k).d; }
  // the break that decides what the water does at x, if any
  breakAt(x, k = this.k) { const L = this.breaks.get(k); let r = null, m = 0; if (L) for (const B of L) { const e = B.d(x), q = B.reach(e) * Math.exp(-e / 12); if (q > m) { m = q; r = B; } } return r; }
  sideAt(x, k = this.k) { const B = this.breakAt(x, k); return B ? B.side(x) : 0; }   // which way its nearer curl runs
  ahead(x) { return (x - this.peelX) * this.dir; }   // metres ahead of the curl the rider is with
  // How enclosed x is by the tube: 0 outside, 1 fully covered.
  cover(x, k = this.k) { return coverOf(this.state(x, k)); }

  // Position only (cheap). out:{x,y,z}
  point(x, u, out = v3(), k = this.k) { this._eval(x, u, k, E0); const l = u - Math.floor(u / P) * P; return set3(out, x, E0.y + Wave.open(l) * Wave.swell(x, E0.z, this.t), E0.z); }
  // Full differential sample: p, Pu (d/du), Px (d/dx), n (unit, out of the water),
  // eU (unit, toward higher u), eX (unit, +x in the tangent plane), lu = |Pu|
  // (metres per unit u), and what the line is doing here (H, d, hollow, cover, open).
  sample(x, u, s, k = this.k) {
    const h = 0.2, l = u - Math.floor(u / P) * P, m = Wave.open(l), t = this.t;
    this._eval(x + h, u, k, E1); this._eval(x - h, u, k, E2); this._eval(x, u, k, E0);
    // chop has a slope too: a fast board on open water should feel it
    const y0 = m ? m * Wave.swell(x, E0.z, t) : 0, yx = m ? m * (Wave.swell(x + h, E0.z, t) - Wave.swell(x - h, E0.z, t)) / (2 * h) : 0, yz = m ? m * (Wave.swell(x, E0.z + h, t) - Wave.swell(x, E0.z - h, t)) / (2 * h) : 0;
    set3(s.p, x, E0.y + y0, E0.z); set3(s.Pu, 0, E0.dy + yz * E0.dz, E0.dz); set3(s.Px, 1, (E1.y - E2.y) / (2 * h) + yx, (E1.z - E2.z) / (2 * h));
    s.lu = Math.hypot(s.Pu.y, s.Pu.z) || 1e-6; norm3(cross3(s.n, s.Pu, s.Px)); set3(s.eU, 0, s.Pu.y / s.lu, s.Pu.z / s.lu);
    norm3(cross3(s.eX, s.eU, s.n)); if (s.eX.x < 0) { s.eX.x *= -1; s.eX.y *= -1; s.eX.z *= -1; }
    const L = this._L.k === k + Math.floor(u / P) && this._L.x === x ? this._L : this.state(x, k + Math.floor(u / P)); s.H = L.H; s.d = L.d; s.hollow = L.ho; s.cover = coverOf(L); s.open = m; s.zc = L.zc; return s;
  }
  static newSample() { return { p: v3(), Pu: v3(), Px: v3(), n: v3(), eU: v3(), eX: v3(), lu: 1, H: 1, d: 0, hollow: 0, cover: 0, open: 0, zc: 0 }; }
  // Closest u to a (y,z) at x, searching [u0,u1]. Returns {u, dist, side}
  // side > 0 when the point is above the water.
  project(x, y, z, u0, u1, hint = null, k = this.k) {
    let bu = u0, bd = 1e9; const n = hint === null ? 44 : 14, a = hint === null ? u0 : Math.max(u0, hint - 1.2), b = hint === null ? u1 : Math.min(u1, hint + 1.2), at = (u) => { this._eval(x, u, k, E0); return (E0.y - y) ** 2 + (E0.z - z) ** 2; };
    for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n, q = at(u); if (q < bd) { bd = q; bu = u; } }
    let st = (b - a) / n; for (let i = 0; i < 14; i++) { st *= 0.6; for (const u of [bu - st, bu + st]) { if (u < u0 || u > u1) continue; const q = at(u); if (q < bd) { bd = q; bu = u; } } }
    at(bu); return { u: bu, dist: Math.sqrt(bd), side: Math.sign((y - E0.y) * E0.dz - (z - E0.z) * E0.dy) || 1 };
  }
  lineAt(x, z) { let k = Math.round(z / GAP), b = 1e9, r = k; for (let i = k - 1; i <= k + 1; i++) { const q = Math.abs(this._state(x, i, SC).zc - z); if (q < b) { b = q; r = i; } } return r; }
  // The top of the water under (or over) a point: {y, u, k}. Where the lip hangs over, the upper surface wins.
  under(x, z, o = {}) {
    const k = o.k = this.lineAt(x, z), N = 52; o.y = -9; o.u = 0; let pz = 0, py = 0;
    for (let i = 0; i <= N; i++) { const u = -4 + 32 * i / N; this._eval(x, u, k, E0); if (i && (pz - z) * (E0.z - z) <= 0 && pz !== E0.z) { const f = (z - pz) / (E0.z - pz), y = lerp(py, E0.y, f); if (y > o.y) { o.y = y; o.u = u - (1 - f) * 32 / N; } } pz = E0.z; py = E0.y; }
    const l = Math.floor(o.u / P); o.k += l; o.u -= l * P; o.y += Wave.open(o.u) * Wave.swell(x, z, this.t); return o;
  }
}
export const KNOT = 10;           // numbers in one knot
export function newState() { return { x: NaN, k: 0, zc: 0, H: 1, B: 1, sw: 1, d: FAR, w: 0, ho: 0, n: 0, lay: [], t: -1, near: null }; }
const newLayer = () => ({ e: 0, f: 0, g: 0, l: 1, ho: 0, H: 0, mix: 0, ha: null, hb: null, ht: 0, sa: null, sb: null, st: 0 });
const under = (p, q) => (p.e < 0 ? q.e < 0 && p.e > q.e : q.e < 0 || p.e > q.e);   // does p lie under q?
// Layers that are equally near describe one and the same wave, and where a curl
// runs through old white water, that is gone a few metres behind it.
function agree(Y, n) {
  for (let i = 0; i < n; i++) {
    const p = Y[i]; let W = 0, H = 0, h = 0; for (let j = 0; j < n; j++) { const q = Y[j], w = (i === j ? 1 : q.l) * Math.exp(-Math.abs(q.e - p.e) / 8); W += w; H += w * q.H; h += w * q.ho; } p.H1 = H / W; p.h1 = h / W;
    p.g = p.f; if (p.e < 0) for (let j = 0; j < n; j++) { const q = Y[j]; if (j !== i && q.e < 0 && q.e > p.e) p.g *= 1 - q.f * smooth(0, 25, -q.e) * smooth(0, 10, q.e - p.e); }
  }
  for (let i = 0; i < n; i++) { const p = Y[i]; p.H = p.H1; p.ho = p.h1; p.f = p.g; }
}
// The open face ahead of a curl ends where another break comes the other way: 1 still open .. 0 beyond it
function clear(q, x, side, p) {
  const m = side > 0 ? (q.hasA ? x - q.a : -1) : q.hasB ? q.b - x : -1; if (m <= 0) return 1;
  const gap = side > 0 ? q.a - p.b : p.a - q.b; return gap < -72 ? 1 : 1 - smooth(0, 42, m) * smooth(-72, -38, gap) * smooth(0.7, 1, q.rise) * smooth(0, 1, q.life);
}
// White water that runs out behind a lone curl ends where another wave's curl comes out of it: ahead of that the face is clean.
function tail(q, x, p) {
  let m = -99, deep = 0; if (p.hasA === p.hasB) return 1; if (!p.hasA && q.hasA) { m = q.a - x; deep = p.b - q.a; } else if (p.hasA && q.hasB) { m = x - q.b; deep = q.b - p.a; }
  return m > -40 && deep > 4 ? 1 - smooth(-40, -15, m) * smooth(4, 30, deep) * smooth(0.7, 1, q.rise) * smooth(0, 1, q.life) : 1;
}
const coverOf = (S) => (S.d > 4 || S.d < -20 ? 0 : smooth(0.35, 0.7, S.ho) * smooth(3.0, -0.5, S.d) * smooth(-19, -13, S.d));
function spline(c, k, f, out) {
  const g = 1 - f, f2 = f * f, f3 = f2 * f, b0 = g * g * g / 6, b1 = (3 * f3 - 6 * f2 + 4) / 6, b2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, b3 = f3 / 6, d0 = -g * g / 2, d1 = (3 * f2 - 4 * f) / 2, d2 = (-3 * f2 + 2 * f + 1) / 2, d3 = f2 / 2;
  out.z = b0 * c[k] + b1 * c[k + 2] + b2 * c[k + 4] + b3 * c[k + 6]; out.y = b0 * c[k + 1] + b1 * c[k + 3] + b2 * c[k + 5] + b3 * c[k + 7];
  out.dz = d0 * c[k] + d1 * c[k + 2] + d2 * c[k + 4] + d3 * c[k + 6]; out.dy = d0 * c[k + 1] + d1 * c[k + 3] + d2 * c[k + 5] + d3 * c[k + 7]; return out;
}
const E0 = { y: 0, z: 0, dy: 0, dz: 0 }, E1 = { y: 0, z: 0, dy: 0, dz: 0 }, E2 = { y: 0, z: 0, dy: 0, dz: 0 }, SC = newState();

export const SWELL_GLSL = /* glsl */`
float waveSwell(float x, float z, float t){
  return 0.10*sin(x*0.11+z*0.19+t*0.9)+0.07*sin(-x*0.17+z*0.11+t*1.15)+0.045*sin(x*0.31+z*0.27-t*1.6);
}
// height and its slope toward +z
vec2 waveSwell2(float x,float z,float t){ vec3 a=vec3(x*0.11+z*0.19+t*0.9,-x*0.17+z*0.11+t*1.15,x*0.31+z*0.27-t*1.6); return vec2(dot(sin(a),vec3(0.10,0.07,0.045)),dot(cos(a),vec3(0.019,0.0077,0.01215))); }
float waveOpen(float u){ return u<17.0?smoothstep(4.9,3.1,u):smoothstep(18.6,21.4,u); }`;
