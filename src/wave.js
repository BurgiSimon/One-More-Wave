// THE WAVE
// ---------------------------------------------------------------------------
// One continuous parametric surface P(x, u), used by the physics, the ocean
// mesh, the particles and the camera alike.
//
//   x : metres along the wave. The surfer travels toward +x ("down the line").
//   y : up. 0 = still water.
//   z : across the wave. -z = toward the beach (open flat water, left of
//       screen), +z = out to sea (the back of the wave, right of screen).
//       The frame moves with the wave, so the crest always sits near z = 0.
//   u : runs along the cross-section: far flat water on the beach side ->
//       trough -> face -> lip underside -> LIP TIP -> lip top -> crest ->
//       back -> open sea. It is a uniform cubic B-spline parameter, so the
//       surface is C2 smooth everywhere, including through an overhanging tube.
//
// The cross-section at every x is a B-spline over N control points. Those
// control points are blended from hand-shaped key profiles by "d", the
// distance ahead of the curl (d = x - peelX):
//   d > 60 gentle swell · d ~ 20 open wall · d ~ 8 pitching lip ·
//   d = 0 lip touches down · -14 < d < 0 inside the tube · d < -18 foam pile
// "hollow" (0..1) chooses between a crumbling wave and a throwing barrel.
import { clamp, sat, lerp, smooth, noise1, v3, set3, cross3, norm3 } from './mathx.js';

export const N = 25;            // control points per cross-section
export const U_MAX = N - 3;     // u in [0, U_MAX]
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

// [zH, yH, zAbs] for each control point. z = zH*H + zAbs, y = yH*H.
const FRONT = [[0, 0, -520], [0, 0, -190], [0, 0, -62], [-1.2, 0, -12]];
const REAR = [[1.2, 0.02, 16], [0, 0, 70], [0, 0, 420]];
const key = (mid) => [...FRONT, ...mid, ...REAR];

//          4             5              6              7              8              9              10             11             12             13             14             15             16             17             18            19           20           21
const K = {
  swell: key([[-3.3, 0], [-2.6, 0.0], [-2.0, 0.03], [-1.55, 0.11], [-1.2, 0.24], [-0.9, 0.42], [-0.66, 0.60], [-0.46, 0.75], [-0.31, 0.85], [-0.2, 0.91], [-0.12, 0.945], [-0.05, 0.965], [0.02, 0.975], [0.14, 0.975], [0.36, 0.93], [0.72, 0.78], [1.3, 0.46], [2.2, 0.14]]),
  wall: key([[-2.6, 0], [-2.0, -0.01], [-1.5, -0.025], [-1.12, 0.015], [-0.82, 0.13], [-0.58, 0.31], [-0.39, 0.52], [-0.25, 0.72], [-0.15, 0.87], [-0.09, 0.96], [-0.045, 1.01], [0.0, 1.04], [0.05, 1.05], [0.15, 1.035], [0.38, 0.95], [0.74, 0.78], [1.3, 0.46], [2.2, 0.14]]),
  pitch: key([[-2.5, 0], [-1.85, -0.015], [-1.36, -0.035], [-0.97, -0.01], [-0.64, 0.09], [-0.38, 0.26], [-0.19, 0.48], [-0.08, 0.70], [-0.05, 0.88], [-0.09, 1.0], [-0.17, 1.07], [-0.2, 1.115], [-0.12, 1.14], [0.06, 1.12], [0.36, 1.0], [0.74, 0.8], [1.3, 0.47], [2.2, 0.14]]),
  thrw: key([[-2.45, 0], [-1.8, -0.015], [-1.3, -0.035], [-0.9, -0.02], [-0.54, 0.06], [-0.24, 0.22], [-0.03, 0.44], [0.05, 0.69], [-0.02, 0.92], [-0.22, 1.09], [-0.5, 1.09], [-0.76, 0.96], [-0.66, 1.08], [-0.3, 1.22], [0.18, 1.11], [0.68, 0.84], [1.3, 0.48], [2.2, 0.14]]),
  tube: key([[-2.45, 0], [-1.85, -0.01], [-1.4, -0.03], [-0.95, -0.035], [-0.5, 0.02], [-0.12, 0.17], [0.13, 0.42], [0.17, 0.74], [0.02, 1.02], [-0.36, 1.17], [-0.8, 1.02], [-1.16, 0.52], [-1.34, -0.14], [-1.26, 0.66], [-0.66, 1.33], [0.32, 1.13], [1.2, 0.54], [2.2, 0.14]]),
  pile: key([[-2.9, 0], [-2.5, 0.0], [-2.2, 0.03], [-2.0, 0.10], [-1.86, 0.19], [-1.72, 0.28], [-1.56, 0.36], [-1.38, 0.43], [-1.18, 0.49], [-0.97, 0.54], [-0.75, 0.58], [-0.52, 0.61], [-0.28, 0.63], [-0.02, 0.63], [0.3, 0.59], [0.72, 0.48], [1.3, 0.28], [2.2, 0.08]]),
  crumble: key([[-2.6, 0], [-2.0, -0.01], [-1.55, 0.0], [-1.22, 0.07], [-0.96, 0.19], [-0.74, 0.34], [-0.55, 0.50], [-0.4, 0.65], [-0.29, 0.77], [-0.21, 0.85], [-0.13, 0.9], [-0.05, 0.93], [0.03, 0.94], [0.15, 0.92], [0.4, 0.84], [0.75, 0.68], [1.3, 0.4], [2.2, 0.12]]),
};
const flat = Object.fromEntries(Object.entries(K).map(([k, a]) => {
  if (a.length !== N) throw new Error(`profile ${k} has ${a.length} points, want ${N}`);
  const f = new Float64Array(N * 3); a.forEach((p, i) => { f[i * 3] = p[0]; f[i * 3 + 1] = p[1]; f[i * 3 + 2] = p[2] || 0; }); return [k, f];
}));
// key profiles along d for a hollow wave and for a crumbling one
const HOLLOW = [[-34, 'pile'], [-21, 'pile'], [-13, 'tube'], [0, 'tube'], [3.4, 'thrw'], [7.5, 'pitch'], [17, 'wall'], [34, 'wall'], [78, 'swell'], [500, 'swell']];
const SOFT = [[-34, 'pile'], [-9, 'pile'], [0, 'crumble'], [8, 'wall'], [17, 'wall'], [34, 'wall'], [78, 'swell'], [500, 'swell']];

const KA = [null, null, 0], KB = [null, null, 0]; // reused: this runs a thousand times a frame
function keyAt(track, d, o) {
  if (d <= track[0][0]) { o[0] = o[1] = flat[track[0][1]]; o[2] = 0; return o; }
  for (let i = 0; i < track.length - 1; i++) {
    if (d < track[i + 1][0]) {
      const t = (d - track[i][0]) / (track[i + 1][0] - track[i][0]);
      o[0] = flat[track[i][1]]; o[1] = flat[track[i + 1][1]]; o[2] = t * t * (3 - 2 * t); return o;
    }
  }
  o[0] = o[1] = flat[track[track.length - 1][1]]; o[2] = 0; return o;
}

export class Wave {
  constructor() {
    this.t = 0;
    this.peelX = -12;         // ground x of the curl (where the lip lands)
    this.peelSpeed = 10;
    this.flow = 6.2;          // m/s: water drawn toward and up the face (wave speed)
    this.hollowAt = (x) => 0.6; // ground-x functions, replaced by the director
    this.heightAt = (x) => 4.6;
    this._c = new Float64Array(N * 2); this._c2 = new Float64Array(N * 2);
  }
  // ambient swell on the open water, kept tiny. GLSL twin lives in SWELL_GLSL.
  static swell(x, z, t) {
    return 0.10 * Math.sin(x * 0.11 + z * 0.19 + t * 0.9) + 0.07 * Math.sin(-x * 0.17 + z * 0.11 + t * 1.15) + 0.045 * Math.sin(x * 0.31 + z * 0.27 - t * 1.6);
  }
  height(x) { // local face height, metres
    const d = x - this.peelX;
    let h = this.heightAt(x);
    h *= lerp(1, 0.34, smooth(60, 300, d));      // shoulder tapers toward the horizon
    h *= lerp(1, 0.55, smooth(-14, -70, d));     // foam loses height behind
    return h;
  }
  hollow(x) { return sat(this.hollowAt(x)); }
  // crest line in plan: the shoulder bends toward the beach far ahead, so the
  // unbroken wall curves across the view; adds a slow organic wander.
  crestZ(x) {
    const d = x - this.peelX, a = Math.max(0, d - 14);
    return -0.0042 * a * a / (1 + a * 0.010) * 1.0 + 0.55 * noise1(x * 0.018 + 7.3) + (d < 0 ? -d * 0.05 : 0);
  }
  // Fill out[2*i], out[2*i+1] with the (z, y) of control point i at x.
  controls(x, out) {
    const d = x - this.peelX, H = this.height(x), ho = this.hollow(x), cz = this.crestZ(x);
    const A = keyAt(HOLLOW, d, KA), B = keyAt(SOFT, d, KB), a = A[0], b = A[1], t = A[2], p = B[0], q = B[1], s = B[2]; this.cH = H; this.cHo = ho; // kept for whoever needs them at the same x
    const w = smooth(0.12, 0.62, ho);
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      const zh = lerp(lerp(p[j], q[j], s), lerp(a[j], b[j], t), w);
      const yh = lerp(lerp(p[j + 1], q[j + 1], s), lerp(a[j + 1], b[j + 1], t), w);
      const za = a[j + 2];
      const near = i < 3 ? 0 : i > N - 3 ? 0 : 1;
      out[i * 2] = zh * H + za + cz * near;
      out[i * 2 + 1] = yh * H;
    }
    return out;
  }
  // Evaluate position and du-tangent of the cross-section.
  _eval(c, u, out) {
    u = clamp(u, 0, U_MAX - 1e-4);
    const i = Math.floor(u), f = u - i, g = 1 - f, f2 = f * f, f3 = f2 * f;
    const b0 = g * g * g / 6, b1 = (3 * f3 - 6 * f2 + 4) / 6, b2 = (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, b3 = f3 / 6;
    const d0 = -g * g / 2, d1 = (3 * f2 - 4 * f) / 2, d2 = (-3 * f2 + 2 * f + 1) / 2, d3 = f2 / 2;
    const k = i * 2;
    out.z = b0 * c[k] + b1 * c[k + 2] + b2 * c[k + 4] + b3 * c[k + 6];
    out.y = b0 * c[k + 1] + b1 * c[k + 3] + b2 * c[k + 5] + b3 * c[k + 7];
    out.dz = d0 * c[k] + d1 * c[k + 2] + d2 * c[k + 4] + d3 * c[k + 6];
    out.dy = d0 * c[k + 1] + d1 * c[k + 3] + d2 * c[k + 5] + d3 * c[k + 7];
    return out;
  }
  // Position only (cheap). out:{x,y,z}
  point(x, u, out = v3()) {
    this.controls(x, this._c); this._eval(this._c, u, E0);
    return set3(out, x, E0.y + this._swellMask(E0.z) * Wave.swell(x, E0.z, this.t), E0.z);
  }
  _swellMask(z) { return smooth(-9, -26, z) + smooth(14, 40, z); }
  // Full differential sample: p, Pu (d/du), Px (d/dx), n (unit, out of the
  // water, toward the rider), eU (unit up-face), eX (unit, along the wave in
  // the tangent plane), lu = |Pu| (metres per unit u).
  sample(x, u, s) {
    const h = 0.2;
    this.controls(x, this._c); this._eval(this._c, u, E0);
    const m = this._swellMask(E0.z);
    set3(s.p, x, E0.y + m * Wave.swell(x, E0.z, this.t), E0.z);
    set3(s.Pu, 0, E0.dy, E0.dz);
    this.controls(x + h, this._c2); this._eval(this._c2, u, E1);
    this.controls(x - h, this._c2); this._eval(this._c2, u, E2);
    set3(s.Px, 1, (E1.y - E2.y) / (2 * h), (E1.z - E2.z) / (2 * h));
    s.lu = Math.hypot(E0.dy, E0.dz) || 1e-6;
    norm3(cross3(s.n, s.Px, s.Pu)); // see note: Px=(1,..), Pu up-face(+z) => n toward -z/+y
    s.n.x = -s.n.x; s.n.y = -s.n.y; s.n.z = -s.n.z;
    set3(s.eU, 0, E0.dy / s.lu, E0.dz / s.lu);
    norm3(cross3(s.eX, s.eU, s.n)); if (s.eX.x < 0) { s.eX.x *= -1; s.eX.y *= -1; s.eX.z *= -1; }
    s.H = this.height(x); s.d = x - this.peelX; s.hollow = this.hollow(x);
    return s;
  }
  static newSample() { return { p: v3(), Pu: v3(), Px: v3(), n: v3(), eU: v3(), eX: v3(), lu: 1, H: 1, d: 0, hollow: 0 }; }
  // Closest u to a (y,z) at x, searching [u0,u1]. Returns {u, dist, side}
  // side > 0 when the point is on the rider's side of the surface.
  project(x, y, z, u0, u1, hint = null) {
    this.controls(x, this._c); const c = this._c; let bu = u0, bd = 1e9;
    const n = hint === null ? 44 : 14, a = hint === null ? u0 : Math.max(u0, hint - 1.2), b = hint === null ? u1 : Math.min(u1, hint + 1.2);
    for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; this._eval(c, u, E0); const q = (E0.y - y) ** 2 + (E0.z - z) ** 2; if (q < bd) { bd = q; bu = u; } }
    let st = (b - a) / n;
    for (let k = 0; k < 14; k++) { st *= 0.6; for (const u of [bu - st, bu + st]) { if (u < u0 || u > u1) continue; this._eval(c, u, E0); const q = (E0.y - y) ** 2 + (E0.z - z) ** 2; if (q < bd) { bd = q; bu = u; } } }
    this._eval(c, bu, E0);
    const ny = E0.dz, nz = -E0.dy; // left normal of the up-face tangent = rider side
    const side = (y - E0.y) * ny + (z - E0.z) * nz;
    return { u: bu, dist: Math.sqrt(bd), side: Math.sign(side) || 1 };
  }
  // How enclosed is (x) by the tube: 0 outside, 1 fully covered.
  cover(x, ho = this.hollow(x)) { const d = x - this.peelX; return smooth(0.35, 0.7, ho) * smooth(3.0, -0.5, d) * smooth(-19, -13, d); }
}
const E0 = { y: 0, z: 0, dy: 0, dz: 0 }, E1 = { y: 0, z: 0, dy: 0, dz: 0 }, E2 = { y: 0, z: 0, dy: 0, dz: 0 };

export const SWELL_GLSL = /* glsl */`
float waveSwell(float x, float z, float t){
  return 0.10*sin(x*0.11+z*0.19+t*0.9)+0.07*sin(-x*0.17+z*0.11+t*1.15)+0.045*sin(x*0.31+z*0.27-t*1.6);
}
float waveSwellMask(float z){ return smoothstep(9.0,26.0,-z)+smoothstep(14.0,40.0,z); }`;
