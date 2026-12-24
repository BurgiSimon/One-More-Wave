// LIFE'S WORKSHOP. The shapes, shaders and little renderers that life.js moves about.
// ---------------------------------------------------------------------------
//   Instanced  one instanced mesh, one draw call: birds, bodies, decals
//   Puffs      breath, splashes, drips
//   Hull       a boat close enough to ride round
import * as THREE from 'three';
import { ENV, SKY_GLSL } from '../env.js';
import { WAVE_GLSL } from '../ocean.js';
import { noiseTexture } from '../noise.js';
import { sat, lerp, smooth, TAU } from '../mathx.js';

export const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

// ------------------------------------------------------------------ geometry
// A tiny mesh builder. Every vertex carries one extra float w whose meaning
// belongs to the shader (signed span along a wing, "this is a fin", ...).
class Build {
  constructor() { this.p = []; this.w = []; this.i = []; }
  v(x, y, z, w = 0) { this.p.push(x, y, z); this.w.push(w); return this.w.length - 1; }
  // rings: [x, yCentre, halfWidth, up, down]; nose first
  loft(rings, seg = 10, w = 0) {
    const base = this.w.length; for (const [x, y, a, u, d] of rings) for (let k = 0; k < seg; k++) { const t = k / seg * TAU, c = Math.cos(t), s = Math.sin(t); this.v(x, y + (s > 0 ? u : d) * s, a * c, w); }
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < seg; k++) { const a = base + r * seg + k, b = base + r * seg + (k + 1) % seg; this.i.push(a, a + seg, b, b, a + seg, b + seg); }
    const cap = (r, flip) => { const [x, y] = rings[r], c = this.v(x, y, 0, w), o = base + r * seg; for (let k = 0; k < seg; k++) flip ? this.i.push(c, o + (k + 1) % seg, o + k) : this.i.push(c, o + k, o + (k + 1) % seg); }; cap(0, true); cap(rings.length - 1, false); return this;
  }
  // a fin: f(t, s) -> [x,y,z] on its mid-plane (t root..tip, s leading..trailing), th = half thickness vector at the root
  fin(f, th, nt = 5, ns = 3, w = 1) {
    for (const side of [1, -1]) { const b = this.w.length; for (let i = 0; i <= nt; i++) for (let j = 0; j <= ns; j++) { const t = i / nt, s = j / ns, p = f(t, s), k = side * (1 - (2 * s - 1) ** 2) * (1 - t * 0.85); this.v(p[0] + th[0] * k, p[1] + th[1] * k, p[2] + th[2] * k, w); }
      for (let i = 0; i < nt; i++) for (let j = 0; j < ns; j++) { const a = b + i * (ns + 1) + j, c = a + ns + 1; side > 0 ? this.i.push(a, c, a + 1, a + 1, c, c + 1) : this.i.push(a, a + 1, c, a + 1, c + 1, c); } } return this;
  }
  // a round bar through points [x,y,z,radius]
  bar(pts, seg = 6, w = 0) {
    const base = this.w.length, n = pts.length; for (let r = 0; r < n; r++) {
      const [x, y, z, R] = pts[r], a = pts[Math.max(0, r - 1)], b = pts[Math.min(n - 1, r + 1)]; let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      // any two directions across the bar
      let ux = dy, uy = -dx, uz = 0; const m = Math.hypot(ux, uy); if (m < 0.1) { ux = 1; uy = 0; } else { ux /= m; uy /= m; } const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
      for (let k = 0; k < seg; k++) { const t = k / seg * TAU, c = Math.cos(t) * R, s = Math.sin(t) * R; this.v(x + ux * c + vx * s, y + uy * c + vy * s, z + uz * c + vz * s, w); }
    }
    for (let r = 0; r < n - 1; r++) for (let k = 0; k < seg; k++) { const a = base + r * seg + k, b = base + r * seg + (k + 1) % seg; this.i.push(a, a + seg, b, b, a + seg, b + seg); } return this;
  }
  ball(x, y, z, r, w = 0, seg = 8, sy = 1) { const R = []; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI; R.push([x + Math.cos(a) * r, y, Math.sin(a) * r + 1e-3, (Math.sin(a) * r + 1e-3) * sy, (Math.sin(a) * r + 1e-3) * sy]); } const o = this.w.length; this.loft(R, seg, w); for (let i = o * 3 + 2; i < this.p.length; i += 3) this.p[i] += z; return this; }
  quad(a, b, c, d, w = 0) { const o = this.w.length; for (const q of [a, b, c, d]) this.v(q[0], q[1], q[2], w); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); return this; }
  // a cabin: four walls that may lean in toward the top, and a lid. Faces keep their own corners, so edges stay crisp
  box(x0, x1, y0, y1, z, w = 0, inX = 0, inZ = 0, back = 0) {
    const A = [[x0, y0, -z], [x1, y0, -z], [x1, y0, z], [x0, y0, z]], B = [[x0 + back, y1, -z + inZ], [x1 - inX, y1, -z + inZ], [x1 - inX, y1, z - inZ], [x0 + back, y1, z - inZ]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], w); } return this.quad(B[0], B[1], B[2], B[3], w).quad(A[0], A[1], A[2], A[3], w);
  }
  // A hull. f(t) -> [x, half beam, rail height, keel height, fullness] from stern (0) to bow (1); bands: [from, to, paint] from the rail
  // down to the keel; the deck lies `sink` below the rail
  hull(f, bands, sink, deck, ns = 16) {
    const at = (t, s) => { const [x, b, y, k, e, rake = 0] = f(t), a = s * Math.PI / 2; return [x - rake * s, y + (k - y) * Math.sin(a), b * Math.pow(Math.max(0, Math.cos(a)), e)]; };
    for (const m of [1, -1]) for (const [s0, s1, w] of bands) { const n = Math.max(1, Math.round((s1 - s0) * 9)), o = this.w.length; for (let i = 0; i <= ns; i++) for (let j = 0; j <= n; j++) { const p = at(i / ns, lerp(s0, s1, j / n)); this.v(p[0], p[1], p[2] * m, w); } for (let i = 0; i < ns; i++) for (let j = 0; j < n; j++) { const a = o + i * (n + 1) + j, b = a + n + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); } }
    const o = this.w.length; for (let i = 0; i <= ns; i++) { const [x, b, y] = f(i / ns); for (let j = 0; j <= 4; j++) this.v(x, y - sink + 0.05 * (1 - (j / 2 - 1) ** 2), b * 0.97 * (j / 2 - 1), deck); } for (let i = 0; i < ns; i++) for (let j = 0; j < 4; j++) { const a = o + i * 5 + j; this.i.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); }
    const c = this.w.length; for (let j = 0; j <= 12; j++) { const s = Math.abs(j / 6 - 1), p = at(0, 1 - s); this.v(p[0], p[1], p[2] * Math.sign(j - 6), j === 6 ? bands[0][2] : bands[1][2]); } for (let j = 0; j < 6; j++) this.i.push(c + j, c + j + 1, c + 12 - j, c + j + 1, c + 11 - j, c + 12 - j); return this;   // the transom
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 1)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
const curve3 = (a, b, c, t) => a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t; // quadratic bezier

export function dolphinGeometry() { // 2.6 m, nose at +x
  const b = new Build(); b.loft([[1.30, -0.045, 0.012, 0.010, 0.010], [1.27, -0.045, 0.032, 0.024, 0.024], [1.16, -0.038, 0.046, 0.034, 0.036], [1.05, -0.030, 0.060, 0.044, 0.048], [0.99, -0.015, 0.098, 0.092, 0.070], [0.91, 0.0, 0.135, 0.148, 0.100], [0.78, 0.0, 0.180, 0.200, 0.150], [0.55, 0.0, 0.228, 0.245, 0.212], [0.25, 0.0, 0.252, 0.268, 0.250], [-0.05, 0.0, 0.245, 0.265, 0.248], [-0.35, 0.0, 0.200, 0.232, 0.212], [-0.65, 0.0, 0.132, 0.176, 0.152], [-0.90, 0.0, 0.070, 0.118, 0.098], [-1.08, 0.0, 0.036, 0.070, 0.058], [-1.20, 0.0, 0.022, 0.030, 0.028]], 14);
  // dorsal: swept, hooked
  b.fin((t, s) => { const le = curve3(0.10, -0.16, -0.42, t), te = curve3(-0.34, -0.26, -0.42, t); return [lerp(le, te, s), 0.235 + 0.36 * curve3(0, 0.62, 1, t), 0]; }, [0, 0, 0.028], 6, 4);
  for (const m of [1, -1]) {
    b.fin((t, s) => { const le = curve3(0.62, 0.52, 0.16, t), te = curve3(0.36, 0.26, 0.16, t); return [lerp(le, te, s), -0.12 - 0.26 * t, m * (0.17 + 0.32 * curve3(0, 0.6, 1, t))]; }, [0, 0.02, 0], 5, 3);
    b.fin((t, s) => { const le = curve3(-1.02, -1.10, -1.40, t), te = curve3(-1.22, -1.24, -1.40, t); return [lerp(le, te, s), 0.0, m * 0.40 * curve3(0, 0.62, 1, t)]; }, [0, 0.02, 0], 5, 3);
  }
  return b.geometry();
}
export function whaleGeometry() { // humpback, 13 m, same proportions of parameter space as the dolphin (scaled by the instance)
  const b = new Build(); b.loft([[6.6, -0.35, 0.10, 0.05, 0.10], [6.45, -0.35, 0.50, 0.20, 0.42], [5.9, -0.30, 0.95, 0.42, 0.85], [5.0, -0.18, 1.30, 0.72, 1.25], [3.6, 0.0, 1.58, 1.05, 1.62], [2.0, 0.0, 1.66, 1.32, 1.72], [0.2, 0.0, 1.52, 1.40, 1.52], [-1.6, 0.0, 1.16, 1.22, 1.16], [-3.4, 0.0, 0.70, 0.90, 0.76], [-4.8, 0.0, 0.36, 0.58, 0.46], [-5.7, 0.0, 0.17, 0.30, 0.24], [-6.1, 0.0, 0.10, 0.14, 0.12]], 16);
  b.fin((t, s) => [lerp(curve3(-1.3, -1.8, -2.5, t), curve3(-2.5, -2.4, -2.5, t), s), 1.15 + 0.55 * t, 0], [0, 0, 0.12], 4, 3);
  for (const m of [1, -1]) {
    b.fin((t, s) => { const le = curve3(3.7, 3.0, 0.7, t), te = curve3(2.5, 1.7, 0.5, t); return [lerp(le, te, s) + 0.07 * Math.sin(t * 22) * (1 - s), -0.75 - 0.9 * t, m * (1.25 + 3.4 * curve3(0, 0.6, 1, t))]; }, [0, 0.12, 0], 10, 3, 1.4);
    b.fin((t, s) => { const le = curve3(-5.3, -5.7, -7.2, t), te = curve3(-6.3, -6.5, -7.2, t); return [lerp(le, te, s), 0, m * 2.25 * curve3(0, 0.6, 1, t)]; }, [0, 0.10, 0], 7, 3);
  }
  return b.geometry();
}
export function flyfishGeometry() { // unit length ~1
  const b = new Build(); b.loft([[0.50, 0, 0.008, 0.008, 0.008], [0.42, 0, 0.05, 0.05, 0.05], [0.22, 0, 0.075, 0.08, 0.08], [-0.05, 0, 0.065, 0.075, 0.08], [-0.30, 0, 0.03, 0.045, 0.045], [-0.42, 0, 0.012, 0.025, 0.025]], 8);
  for (const m of [1, -1]) { b.fin((t, s) => [lerp(0.20 - 0.22 * t * t, curve3(-0.02, -0.46, -0.06, t), s), 0.04 + 0.10 * t, m * (0.05 + 0.54 * t)], [0, 0.006, 0], 8, 3, 2 * m); b.fin((t, s) => [lerp(-0.18 - 0.08 * t, curve3(-0.25, -0.40, -0.29, t), s), -0.01, m * (0.03 + 0.19 * t)], [0, 0.005, 0], 4, 2, 2 * m); }
  b.fin((t, s) => [lerp(-0.38 - 0.18 * t, -0.42 - 0.17 * t, s), 0.02 + 0.13 * t, 0], [0, 0, 0.008], 3, 2, 1); b.fin((t, s) => [lerp(-0.37 - 0.20 * t, -0.43 - 0.15 * t, s), -0.02 - 0.15 * t, 0], [0, 0, 0.008], 3, 2, 1);
  return b.geometry();
}
// Bird. aW = signed span 0..1 (beyond 1 for the finger tips); z is rebuilt in the shader.
// far: the same bird in 60 triangles, for whoever is only a few pixels wide
export function birdGeometry(far = false) {
  const b = new Build(), rings = [[0.86, 0.000, 0.004, 0.004, 0.006], [0.81, 0.004, 0.015, 0.010, 0.016], [0.62, 0.040, 0.026, 0.016, 0.052], [0.49, 0.080, 0.036, 0.026, 0.056], [0.42, 0.105, 0.056, 0.056, 0.066], [0.35, 0.098, 0.058, 0.060, 0.105], [0.28, 0.050, 0.086, 0.082, 0.110], [0.18, 0.010, 0.112, 0.092, 0.118], [0.0, 0.0, 0.128, 0.098, 0.128], [-0.20, 0.0, 0.104, 0.080, 0.096], [-0.38, 0.010, 0.066, 0.046, 0.046], [-0.50, 0.018, 0.090, 0.014, 0.014], [-0.62, 0.020, 0.105, 0.006, 0.006]]; b.loft(far ? [0, 3, 6, 8, 10, 12].map((i) => rings[i]) : rings, far ? 4 : 8);
  const lead = (s) => 0.24 + 0.085 * Math.sin(Math.min(1, s / 0.45) * Math.PI * 0.5) - 0.24 * Math.max(0, s - 0.42) ** 1.35 * 1.6, chord = (s) => lerp(0.37, 0.31, smooth(0, 0.4, s)) * lerp(1, 0.62, smooth(0.45, 0.95, s));
  for (const m of [1, -1]) {
    const n = far ? 4 : 12, w = far ? 1 : 3, base = b.w.length; for (let i = 0; i <= n; i++) { const s = far ? [0, 0.42, 0.66, 0.86, 1.02][i] : i / n * 0.86, c = chord(s) * (s > 1 ? 0.3 : 1), l = lead(s); for (let j = 0; j <= w; j++) { const q = j / w; b.v(l - c * q, 0.055 + 0.035 * Math.sin(Math.PI * Math.pow(q, 0.6)) * (1 - 0.6 * s), 0, m * Math.max(s, 0.002)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) { const a = base + i * (w + 1) + j, c = a + w + 1; m > 0 ? b.i.push(a, a + 1, c, a + 1, c + 1, c) : b.i.push(a, c, a + 1, a + 1, c, c + 1); }
    if (far) continue; // primaries: five separate finger feathers give the big-bird silhouette
    const s0 = 0.84, c0 = chord(s0), l0 = lead(s0); for (let k = 0; k < 5; k++) { const x0 = l0 - c0 * (k + 0.5) / 5, len = 0.20 - 0.018 * (k - 1) * (k - 1) * 0.6 - 0.018 * k, sw = 0.03 - 0.085 * k * 0.55, hw = c0 * 0.115; const q = b.v(x0 + hw, 0.066, 0, m * s0), r = b.v(x0 - hw, 0.058, 0, m * s0), t = b.v(x0 + sw + hw * 0.55, 0.062, 0, m * (s0 + len * 0.72)), u = b.v(x0 + sw - hw * 0.75, 0.060, 0, m * (s0 + len * 0.68)), v = b.v(x0 + sw * 1.45, 0.061, 0, m * (s0 + len)); m > 0 ? b.i.push(q, r, t, r, u, t, t, u, v) : b.i.push(q, t, r, r, t, u, t, v, u); }
  }
  return b.geometry();
}
// Boats, waterline at y = 0, bow toward +x. Each vertex carries its paint:
// 0 hull · 1 sail · 2 lantern · 4 wood · 5 trim · 6 white · 7 glass and shadow · 8 skin · 9 oilskin · 10 the arm that waves · 11 rope and rigging · 12 below the waterline · 13 net
function person(b, x, y, z, sit) { // faces the bow; the free arm hangs from ARM and is swung up in the shader
  const h = sit ? 0.42 : 0.86; for (const m of [1, -1]) sit ? b.bar([[x, y + h, z + 0.10 * m, 0.10], [x + 0.42, y + h, z + 0.13 * m, 0.09], [x + 0.46, y + 0.02, z + 0.13 * m, 0.07]], 6, 7) : b.bar([[x, y + h, z + 0.10 * m, 0.11], [x + 0.03, y + 0.45, z + 0.12 * m, 0.085], [x, y, z + 0.13 * m, 0.075]], 6, 7);
  b.bar([[x, y + h - 0.12, z, 0.16], [x, y + h + 0.10, z, 0.19], [x + 0.01, y + h + 0.38, z, 0.215], [x + 0.02, y + h + 0.54, z, 0.16], [x + 0.03, y + h + 0.60, z, 0.07]], 8, 9); b.ball(x + 0.05, y + h + 0.75, z, 0.125, 8, 8, 1.15); b.ball(x + 0.03, y + h + 0.80, z, 0.138, 9, 8, 0.95);
  b.bar([[x, y + h + 0.46, z - 0.21, 0.075], [x + 0.10, y + h + 0.20, z - 0.30, 0.065], [x + 0.32, y + h + 0.12, z - 0.24, 0.05]], 6, 9); const A = [x, y + h + 0.46, z + 0.22]; b.bar([[A[0], A[1], A[2], 0.075], [A[0] + 0.02, A[1] - 0.29, A[2] + 0.05, 0.062], [A[0] + 0.05, A[1] - 0.52, A[2] + 0.04, 0.05]], 6, 10); b.ball(A[0] + 0.06, A[1] - 0.60, A[2] + 0.04, 0.065, 10.5, 6); return A;
}
const lantern = (b) => b.quad([-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], 2);
const beam = (t, a, m, p) => (t < p ? lerp(a, m, smooth(-0.35, 1, t / p)) : m * Math.pow(Math.max(0, 1 - ((t - p) / (1 - p)) ** 2.1), 0.8));   // half beam from stern to stem
export function sloopGeometry() { // 11 m
  const b = new Build(); b.hull((t) => [lerp(-4.9, 5.7, t), 0.02 + beam(t, 0.95, 1.55, 0.45), 0.86 + 0.50 * t * t + 0.10 * (1 - t) ** 2, lerp(-0.10, -0.72, Math.sin(Math.min(1, t * 1.25) * Math.PI)), lerp(0.50, 1.05, smooth(0.5, 1, t)), 1.5 * smooth(0.72, 1, t) ** 2], [[0, 0.07, 4], [0.07, 0.13, 5], [0.13, 0.37, 0], [0.37, 0.42, 5], [0.42, 1, 12]], 0.10, 4);
  b.box(-1.7, 1.75, 0.80, 1.36, 0.78, 6, 0.55, 0.14, 0.05); for (const m of [1, -1]) b.quad([-1.25, 1.02, 0.745 * m], [0.85, 1.02, 0.745 * m], [0.72, 1.22, 0.695 * m], [-1.25, 1.22, 0.695 * m], 7); b.box(-1.6, -0.7, 1.36, 1.44, 0.36, 4); b.box(-4.2, -1.85, 0.70, 0.80, 0.62, 7);
  b.bar([[0.45, 0.9, 0, 0.085], [0.45, 7, 0, 0.08], [0.40, 14.1, 0, 0.045]], 6, 11); b.bar([[0.4, 2.15, 0, 0.055], [-4.45, 2.25, 0.98, 0.05]], 6, 11); b.bar([[5.6, 1.4, 0, 0.012], [0.42, 13.4, 0, 0.012]], 3, 11); b.bar([[-4.85, 0.95, 0, 0.012], [0.4, 14.0, 0, 0.012]], 3, 11); for (const m of [1, -1]) b.bar([[0.2, 0.95, 1.5 * m, 0.012], [0.42, 12.9, 0, 0.012]], 3, 11);
  const sail = (p, n, k) => { const o = b.w.length; for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const q = p(i / n, j / k); b.v(q[0], q[1], q[2], 1); } for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = o + i * (k + 1) + j; b.i.push(a, a + k + 1, a + 1, a + 1, a + k + 1, a + k + 2); } };
  sail((h, c) => { const foot = 4.75 * (1 - h) ** 0.82 + 0.12; return [0.36 - foot * c, 2.3 + 11.4 * h, 0.72 * Math.sin(Math.PI * c) * (1 - h * 0.65) * (0.35 + h) + foot * c * 0.21]; }, 12, 6);
  sail((h, c) => { const luff = 5.45 - 5.0 * h, foot = 4.5 * (1 - h) ** 1.05 + 0.04; return [luff - foot * c, 1.45 + 11.4 * h - 0.25 * c * (1 - h), 0.62 * Math.sin(Math.PI * c) * (1 - h * 0.6) * (0.4 + h) + foot * c * 0.26]; }, 12, 6);
  b.arm = person(b, -3.35, 0.72, 0.52, true); b.bar([[-4.75, 1.0, 0, 0.03], [-3.2, 1.12, 0.28, 0.025]], 5, 4); b.lamp = [0.4, 9.2, 0]; lantern(b); const g = b.geometry(); g.userData = { arm: b.arm, lamp: b.lamp }; return g;
}
export function fisherGeometry() { // 9 m: high bow, wheelhouse, two trolling poles
  const b = new Build(); b.hull((t) => [lerp(-4.4, 4.9, t), 0.02 + beam(t, 1.22, 1.50, 0.5), 0.80 + 1.05 * smooth(0.35, 1, t) ** 1.4, lerp(-0.35, -0.75, Math.sin(Math.min(1, t * 1.2) * Math.PI)), lerp(0.42, 1.15, smooth(0.45, 1, t)), 1.2 * smooth(0.7, 1, t) ** 2], [[0, 0.09, 5], [0.09, 0.42, 0], [0.42, 0.47, 6], [0.47, 1, 12]], 0.34, 4);
  b.box(0.15, 2.45, 0.55, 2.55, 0.92, 6, 0.42, 0.10, 0.04); b.box(-0.15, 2.45, 2.55, 2.68, 1.02, 5, 0.1, 0.05); for (const m of [1, -1]) { b.quad([0.45, 1.62, 0.875 * m], [1.15, 1.62, 0.875 * m], [1.15, 2.28, 0.842 * m], [0.45, 2.28, 0.842 * m], 7); b.quad([1.33, 1.62, 0.875 * m], [2.02, 1.62, 0.875 * m], [1.94, 2.28, 0.842 * m], [1.33, 2.28, 0.842 * m], 7); } for (const z of [-0.42, 0.42]) b.quad([2.265, 1.62, z - 0.34], [2.265, 1.62, z + 0.34], [2.125, 2.28, z + 0.32], [2.125, 2.28, z - 0.32], 7);
  b.box(2.75, 3.5, 1.0, 1.42, 0.5, 6, 0.1, 0.05); b.bar([[-0.35, 0.5, 0, 0.075], [-0.35, 3.4, 0, 0.065], [-0.30, 5.7, 0, 0.04]], 6, 4); b.bar([[-0.35, 2.75, 0, 0.05], [-3.7, 3.9, 0, 0.04]], 6, 4); b.bar([[-0.3, 5.6, 0, 0.011], [-3.7, 3.9, 0, 0.011]], 3, 11); b.bar([[-0.3, 5.6, 0, 0.011], [4.7, 1.9, 0, 0.011]], 3, 11); b.bar([[-3.7, 3.9, 0, 0.011], [-4.3, 0.85, 0, 0.011]], 3, 11);
  for (const m of [1, -1]) { b.bar([[-0.2, 0.95, 1.35 * m, 0.05], [-1.0, 4.6, 3.6 * m, 0.035], [-1.6, 6.8, 5.0 * m, 0.018]], 5, 4); b.bar([[-0.33, 4.9, 0, 0.010], [-1.0, 4.6, 3.6 * m, 0.010]], 3, 11); }
  // the working deck: a heap of net with its floats, a couple of crates, fenders along the side
  b.loft([[-2.1, 0.55, 0.05, 0.05, 0.05], [-2.4, 0.62, 0.62, 0.34, 0.1], [-3.0, 0.62, 0.85, 0.52, 0.1], [-3.6, 0.6, 0.72, 0.38, 0.1], [-3.9, 0.55, 0.05, 0.05, 0.05]], 10, 13); for (const [x, y, z] of [[-2.6, 0.98, 0.32], [-3.0, 1.12, -0.18], [-3.35, 1.0, 0.36], [-2.75, 1.05, -0.45], [-3.5, 0.92, -0.35]]) b.ball(x, y, z, 0.13, 5, 7); b.box(-1.75, -1.15, 0.46, 0.80, 0.28, 4); for (const [x, m] of [[1.6, 1], [-1.9, 1], [1.6, -1], [-1.9, -1]]) b.ball(x, 0.62, 1.60 * m, 0.17, 5, 7, 1.4);
  b.arm = person(b, -0.95, 0.48, 0.72, false); b.lamp = [-0.3, 5.75, 0]; lantern(b); const g = b.geometry(); g.userData = { arm: b.arm, lamp: b.lamp }; return g;
}

// Signed distance silhouettes, baked once: R dolphin, G fish, B turtle, A the dolphin from above
const SX = 1.12, SY = 0.86, SR = 0.24;
export function silhouettes(w = 112, h = 86) {
  const dolphin = [1, -0.02, 0.93, 0.0, 0.85, 0.015, 0.79, 0.045, 0.72, 0.115, 0.6, 0.17, 0.4, 0.212, 0.15, 0.225, 0.03, 0.222, -0.05, 0.29, -0.14, 0.365, -0.27, 0.42, -0.235, 0.33, -0.215, 0.245, -0.2, 0.198, -0.4, 0.148, -0.6, 0.088, -0.76, 0.045, -0.86, 0.07, -1.0, 0.15, -0.955, 0.05, -0.925, 0.0, -0.97, -0.06, -1.0, -0.12, -0.86, -0.05, -0.76, -0.022, -0.55, -0.075, -0.3, -0.145, 0, -0.19, 0.2, -0.2, 0.17, -0.29, 0.1, -0.38, 0.24, -0.33, 0.37, -0.205, 0.55, -0.155, 0.7, -0.105, 0.8, -0.066, 0.9, -0.058, 1, -0.045];
  const fish = [1, 0, 0.8, 0.09, 0.5, 0.18, 0.2, 0.225, -0.05, 0.28, -0.12, 0.2, -0.5, 0.085, -0.7, 0.05, -1, 0.27, -0.88, 0, -1, -0.27, -0.7, -0.05, -0.5, -0.085, -0.1, -0.2, 0.05, -0.27, 0.2, -0.215, 0.5, -0.17, 0.8, -0.09];
  const half = [0.7, 0, 0.67, 0.065, 0.57, 0.09, 0.46, 0.085, 0.44, 0.19, 0.42, 0.33, 0.3, 0.58, 0.1, 0.78, 0.03, 0.8, 0.05, 0.7, 0.13, 0.5, 0.17, 0.35, 0.05, 0.325, -0.15, 0.29, -0.32, 0.2, -0.42, 0.24, -0.58, 0.34, -0.63, 0.3, -0.56, 0.18, -0.5, 0.09, -0.62, 0.0]; 
  const mirror = (half) => { const p = half.slice(); for (let i = half.length / 2 - 2; i > 0; i--) p.push(half[i * 2], -half[i * 2 + 1]); return p; }, turtle = mirror(half), over = mirror([1, 0, 0.99, 0.03, 0.80, 0.045, 0.74, 0.10, 0.58, 0.165, 0.36, 0.20, 0.30, 0.21, 0.16, 0.36, 0.02, 0.45, 0.06, 0.32, 0.12, 0.21, -0.1, 0.19, -0.4, 0.13, -0.68, 0.055, -0.80, 0.04, -0.88, 0.13, -1.02, 0.29, -0.99, 0.14, -0.93, 0]);
  const sd = (P, x, y) => { let d = 1e9, s = 1; const n = P.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = P[i * 2], ay = P[i * 2 + 1], bx = P[j * 2], by = P[j * 2 + 1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = sat((wx * ex + wy * ey) / (ex * ex + ey * ey)), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy); if ((y >= ay) !== (y >= by) && x < ax + (bx - ax) * (y - ay) / (by - ay)) s = -s; } return -s * Math.sqrt(d); }; // inside > 0
  const D = new Uint8Array(w * h * 4), e = (v) => Math.round(255 * sat(0.5 + v / (2 * SR))); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = ((i + 0.5) / w * 2 - 1) * SX, y = ((j + 0.5) / h * 2 - 1) * SY, k = (j * w + i) * 4; D[k] = e(sd(dolphin, x, y)); D[k + 1] = e(sd(fish, x, y)); D[k + 2] = e(sd(turtle, x, y)); D[k + 3] = e(sd(over, x, y)); }
  const t = new THREE.DataTexture(D, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// ------------------------------------------------------------------- shaders
const LIT = /* glsl */`
// everything alive is dark against the sun with a bright wet edge
vec3 lit(vec3 alb,vec3 n,vec3 P,float wet,float thin){ vec3 V=normalize(uCam-P); if(dot(n,V)<0.0) n=-n; float ndv=max(dot(n,V),0.0),nl=dot(n,uSunDir),back=max(dot(-V,uSunDir),0.0); vec3 sky=mix(uWater*0.5+uHor*0.10,mix(uMid,uTop,0.45),n.y*0.5+0.5);
  vec3 c=alb*(sky*(0.20+0.62*uAmb)+uSunCol*(max(nl*0.8+0.2,0.0)*0.34)); vec3 R=reflect(-V,n); float fr=0.03+0.97*pow(1.0-ndv,5.0); vec3 rs=min(skyBase(vec3(R.x,abs(R.y),R.z)),vec3(1.4)); c=mix(c,rs,fr*wet*0.42); c+=uSunCol*(pow(max(dot(R,uSunDir),0.0),70.0)*1.1*wet);
  c+=uSunCol*pow(1.0-ndv,4.5)*back*back*(0.12+0.30*wet); c+=alb*uSunCol*thin*back*max(0.0,-nl*0.6+0.5)*0.9; return c; }
float fogOf(vec3 P){ return exp(-pow(length(P-uCam)*uFogDen,1.35)); }`;
const TURN = /* glsl */`
vec3 turn(vec3 q,vec3 r){ float a=sin(r.z),b=cos(r.z); q=vec3(q.x,q.y*b-q.z*a,q.y*a+q.z*b); a=sin(r.y);b=cos(r.y); q=vec3(q.x*b-q.y*a,q.x*a+q.y*b,q.z); a=sin(r.x);b=cos(r.x); return vec3(q.x*b-q.z*a,q.y,q.x*a+q.z*b); }`;

// One instanced draw. Attributes: iP (position, scale) · iR (yaw, pitch, roll, spare) · iK (shader specific) · iW (decals only)
export class Instanced {
  constructor(scene, geo, max, vert, frag, uniforms = {}, mat = {}) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); this.max = max; this.n = 0;
    for (const k of ['P', 'R', 'K', 'W']) { const a = this[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, a); }
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...ENV.u, ...uniforms }, vertexShader: SKY_GLSL + 'attribute float aW; attribute vec4 iP,iR,iK,iW;' + TURN + vert, fragmentShader: SKY_GLSL + LIT + frag, side: THREE.DoubleSide, ...mat });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; g.instanceCount = 0; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, s, a, b, c, d, e, f, g, h, i = 0, j = 0, l = 0, m = 1) { if (this.n >= this.max) return; const k = this.n++ * 4, P = this.P.array, R = this.R.array, K = this.K.array, W = this.W.array; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = s; R[k] = a; R[k + 1] = b; R[k + 2] = c; R[k + 3] = d; K[k] = e; K[k + 1] = f; K[k + 2] = g; K[k + 3] = h; W[k] = i; W[k + 1] = j; W[k + 2] = l; W[k + 3] = m; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.P.needsUpdate = this.R.needsUpdate = this.K.needsUpdate = this.W.needsUpdate = true; } }
}
// iK: arch (rad per unit length, + = back convex), beat phase, beat amplitude, flutter
export const BODY_VS = /* glsl */`varying vec3 vP,vN; varying vec2 vL; varying float vW; uniform float uL; void main(){
  vec3 q=position,n=normal; float x=q.x/uL; float t=clamp((0.45-x)/1.5,0.0,1.0); float k=iK.x; float ph=iK.y+x*2.4; float und=iK.z*t*t*sin(ph),da=iK.z*(1.7*t*t*cos(ph)*2.4*0.5-1.3*t*sin(ph)); // arch + tail beat
  float a=-k*x+da; vec2 c=abs(k)>1e-3?vec2(sin(k*x)/k,-(1.0-cos(k*x))/k):vec2(x,0.0); float ca=cos(a),sa=sin(a); if(abs(aW)>1.5) q.y+=abs(q.z)*iK.w;
  vec2 yy=vec2(-sa,ca)*q.y; q=vec3(c.x*uL+yy.x,(c.y+und)*uL+yy.y,q.z); n=vec3(n.x*ca-n.y*sa,n.x*sa+n.y*ca,n.z);
  vL=position.xy/uL; vW=aW; vP=turn(q*iP.w,iR.xyz)+iP.xyz; vN=turn(n,iR.xyz); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(vP-cameraPosition),1.0); }`;
export const BODY_FS = /* glsl */`varying vec3 vP,vN; varying vec2 vL; varying float vW; uniform float uKind; uniform vec4 uTone; void main(){ vec3 n=normalize(vN);
  vec3 dark=mix(uTone.rgb,uDeep,0.35); vec3 belly=vec3(0.40,0.43,0.46); float y=vL.y*uTone.w; float cs=smoothstep(0.02,-0.55,y-0.18*smoothstep(0.2,-0.6,vL.x)); if(vW>0.5&&vW<1.5) cs*=uKind>1.5?0.55:0.15;
  vec3 alb=mix(dark,belly,cs); if(uKind>1.5&&vW<0.5) alb*=1.0-0.35*cs*smoothstep(0.35,0.65,abs(fract(vN.z*0.0+vL.y*46.0)-0.5)*2.0)*step(0.0,vL.x); if(uKind>1.5&&vW>1.2) alb=mix(alb,belly,0.62); float thin=0.0; if(abs(vW)>1.5){ alb=mix(uFoam*0.75,uWater,0.25); thin=1.2; }
  vec3 c=lit(alb,n,vP,uKind>0.5&&uKind<1.5?0.7:1.0,thin); vec3 fc=applyFog(c,vP); if(uKind>1.5) fc=mix(c,fc,0.20); gl_FragColor=vec4(fc,1.0); }`;

// iR.w: how far the wings are folded back for a dive · iK: wing phase, wing amplitude, kind, wing set (glide angle)
// kinds: 0 pelican · 1 gull · 2 shearwater, long stiff wings · 3 frigate bird, crooked wings and a forked tail · 4 gannet
export const BIRD = { pelican: 0, gull: 1, shearwater: 2, frigate: 3, gannet: 4 };
export const BIRD_VS = /* glsl */`varying vec3 vP,vN; varying vec3 vL; varying float vW,vG; void main(){
  vec3 q=position,n=normal; float g=min(iK.z,1.0),lng=step(1.5,iK.z),fr=lng*step(2.5,iK.z)*step(iK.z,3.5),f=iR.w,s=abs(aW),m=sign(aW);
  if(aW==0.0){ if(q.x>0.42) q.x=0.42+(q.x-0.42)*mix(1.0,mix(0.34,0.52,fr),g); q.yz*=mix(1.0,0.86,g); if(q.x<-0.38) q.x=-0.38+(q.x+0.38)*(1.0+fr*(0.3+16.0*abs(q.z))); }
  else { float L=mix(1.22,1.10,g)*(1.0+0.16*lng+0.22*fr); float a1=mix(0.10,mix(0.30,mix(0.10,0.34,fr),lng),g)+iK.w+iK.y*0.80*sin(iK.x),a2=mix(-0.13,mix(-0.20,mix(-0.10,-0.34,fr),lng),g)+iK.w*0.4+iK.y*0.95*sin(iK.x-0.85); float e=min(s,0.42),o=max(s-0.42,0.0);
    q.x=mix(q.x,0.10+(q.x-0.10)*mix(0.72,0.52,lng)-0.16*o,g)-o*iK.y*0.22*max(cos(iK.x-0.4),0.0); float tip=lng*smoothstep(0.62,1.03,s); q.x=mix(q.x,0.12-0.30*(s-0.62),tip*0.92)-lng*0.12*o+fr*(0.34*e-0.62*o);
    float a=mix(a1,a2,smoothstep(0.34,0.50,s)),in1=1.0-0.62*f,in2=1.0-0.80*f; q.z=m*L*(cos(a1)*e*in1+cos(a2)*o*in2)+m*0.05; q.x-=f*(0.30*e+1.25*o); q.y+=(L*(sin(a1)*e+sin(a2)*o)+0.10*o*o)*(1.0-f); n=vec3(0.05,cos(a),-m*sin(a)); }
  vL=vec3(q.x,q.y,s); vW=aW; vG=iK.z; vP=turn(q*iP.w,iR.xyz)+iP.xyz; vN=turn(n,iR.xyz); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(vP-cameraPosition),1.0); }`;
export const BIRD_FS = /* glsl */`varying vec3 vP,vN; varying vec3 vL; varying float vW,vG; void main(){ float s=vL.z,body=vW==0.0?1.0:0.0; vec3 n=normalize(vN); float below=body>0.5?smoothstep(0.03,-0.04,vL.y):step(dot(n,uCam-vP),0.0); vec3 alb;
  if(vG<0.5){ alb=mix(vec3(0.20,0.175,0.16),vec3(0.10,0.09,0.09),smoothstep(0.45,0.8,s)); if(body>0.5) alb=mix(alb,vec3(0.62,0.52,0.40),smoothstep(0.30,0.42,vL.x)); }
  else if(vG<1.5) alb=body>0.5?vec3(0.85):mix(vec3(0.62,0.66,0.70),vec3(0.12),smoothstep(0.86,0.98,s));
  else if(vG<2.5) alb=mix(vec3(0.105,0.095,0.095),mix(vec3(0.80),vec3(0.13),smoothstep(0.62,0.95,s)*(1.0-body)),below);
  else if(vG<3.5) alb=mix(vec3(0.045,0.045,0.055),vec3(0.50),body*below*smoothstep(0.05,0.2,vL.x)*smoothstep(0.42,0.3,vL.x));
  else { alb=mix(vec3(0.88),vec3(0.08),smoothstep(0.60,0.68,s)); alb=mix(alb,vec3(0.86,0.72,0.42),body*smoothstep(0.30,0.40,vL.x)); }
  // far off a bird is only a dark stroke on the sky, and the haze leaves a little more of it than it should: these are signposts
  float far=smoothstep(35.0,150.0,length(vP-uCam)); alb*=1.0-0.80*far; vec3 c=lit(alb,n,vP,0.10,body>0.5?0.0:vG<0.5?0.16:vG>1.5&&vG<3.5?0.10:0.5*(1.0-far)); gl_FragColor=vec4(mix(applyFog(c,vP),c,0.40*far),1.0); }`;

// Laid on the line the rider is on (iW.x = 0): iP x, u, half length (m), heading in the face (rad) · iK glow, seed/age, trail (half lengths), metres per u
// Laid on open water anywhere      (iW.x = 1): iP x, z, half length, heading in (x, z)             · iK glow, seed/age, trail, height of the water
// iR: kind, beat phase, opacity, softness (collar: how narrow) · iW: flat?, slope along x, slope along z, -1 to mirror
// kinds: 0 dolphin 1 fish 2 turtle 3 jellyfish 4 foam ring 5 the collar of foam round something big lying in the water
export const DECAL_VS = WAVE_GLSL + /* glsl */`varying vec2 vL; varying vec4 vR,vK; varying vec3 vP; varying float vF,vU; void main(){ float tr=iK.z; vec2 l=vec2(position.x<0.0?position.x*(1.16+tr):position.x*1.16,position.y*(iR.x>2.5?1.16:0.9)); vL=l; vR=iR; vK=iK; vF=iW.x; vec2 d=vec2(l.x,l.y*iW.w*(iR.x>4.5?iR.w:1.0))*iP.z; float c=cos(iP.w),s=sin(iP.w); d=vec2(d.x*c-d.y*s,d.x*s+d.y*c); vec3 p,n; float lift=0.004;
  if(iW.x>0.5&&iR.x<3.5){ vec2 e=vec2(iP.x,iP.y)-uCam.xz; float l=length(e); e/=max(l,0.1); d+=e*dot(d,e)*clamp(0.30*l/max(uCam.y-iK.w,0.5)-1.0,0.0,1.7); }   // drawn out away from the eye, like letters painted on a road, or flat water would hide them
  if(iW.x<0.5) waveAt(iP.x+d.x,iP.y+d.y/max(iK.w,0.05),p,n); else { p=vec3(iP.x+d.x,iK.w+dot(d,iW.yz)+waveSwell(iP.x+d.x,iP.y+d.y,uWT)-waveSwell(iP.x,iP.y,uWT)-dot(d,vec2(waveSwell(iP.x+0.5,iP.y,uWT)-waveSwell(iP.x-0.5,iP.y,uWT),waveSwell2(iP.x,iP.y,uWT).y)),iP.y+d.y); n=normalize(vec3(-iW.y,1.0,-iW.z)); lift=0.006; }
  vU=smoothstep(0.62,0.90,abs(n.y)); if(iW.x>0.5&&iR.x>2.5&&iR.x<3.5) vL.y*=iW.w; vec3 v=uCam-p; if(dot(n,v)<0.0) n=-n; vP=p+n*0.03; vP+=normalize(v)*(0.04+lift*length(v)); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(vP-cameraPosition),1.0); }`;
export const DECAL_FS = /* glsl */`uniform sampler2D tS,tN; varying vec2 vL; varying vec4 vR,vK; varying vec3 vP; varying float vF,vU;
  float sd(vec2 l,int c){ vec2 q=l/vec2(${SX.toFixed(2)},${SY.toFixed(2)}); vec2 k=clamp(q,-0.985,0.985); vec4 t=texture2D(tS,k*0.5+0.5); float v=c==0?t.r:c==1?t.g:c==2?t.b:t.a; return (v-0.5)*${(2 * SR).toFixed(2)}-length((q-k)*vec2(1.12,0.86)); }
  void main(){ vec2 l=vL; float kind=vR.x,a=0.0; vec3 glow=vec3(0.0); vec3 bio=vec3(0.035,0.44,0.70); float fade=smoothstep(1.16+vK.z,0.9+vK.z*0.55,-l.x); vec3 col=(uDeep*0.42+uWater*0.05)*(0.35+0.65*uAmb);
  if(kind<2.5){ int c=int(kind+0.5); if(c==2){ float f=max(abs(l.y)-0.17,0.0); l.x+=sin(vR.y)*f*0.75*step(-0.1,l.x+0.2); } else { float t=clamp((0.4-l.x)/1.5,0.0,1.3); if(c==0&&vF>0.5){ c=3; l.y-=t*t*0.05*sin(vR.y*0.5+l.x*2.4); } else l.y-=t*t*0.17*sin(vR.y+l.x*2.4); }
    float d=sd(l,c); float b=vR.w; a=smoothstep(-b,b*0.7,d)*vR.z;
    if(vK.x>0.001){ // living light: a thin skin of sparks around the body and a comet tail that shivers apart
      float body=smoothstep(-0.05,0.13,d); float halo=exp(-pow(min(d,0.0)/0.085,2.0)); vec2 w=vec2(l.x*0.16+vK.y,l.y*0.42+vK.y*3.0); float n=texture2D(tN,w*vec2(3.1,5.2)).b,n2=texture2D(tN,w*vec2(0.55,1.0)+vec2(uTime*0.04,0.3)).r; float back=smoothstep(0.35,-1.1,l.x);
      float wid=0.075+0.06*max(-l.x-0.3,0.0),y=l.y-0.14*(n2-0.5)*back; float tail=exp(-pow(y/wid,2.0))*back*fade*(0.35+0.9*smoothstep(0.35,0.70,n2)); float speck=smoothstep(0.60,0.74,n)*exp(-pow(y/(wid*2.4),2.0))*back*fade*(1.0-body);
      float skin=body*(0.34+0.62*smoothstep(-0.7,1.0,l.x)*(0.7+0.7*(n-0.35))); glow=(mix(bio,vec3(0.20,0.72,0.92),0.55*body)*(skin+0.24*halo*(1.0-body))+bio*(tail*0.26*(1.0-body)+speck*0.34))*vK.x*vR.z; a*=1.0-0.45*vK.x; } }
  else if(kind<3.5){ // jellyfish. Up a face it is seen from the side: bell, rim beads, trailing threads, +y is up. On level water we look down on it: a soft moon with a clover in it, and a few threads lying behind
    float ph=vR.y,pu=0.5+0.5*sin(ph),I=0.0; vec2 q=l; q.x*=1.0+0.16*pu; q.y-=0.28; float r=length(q*vec2(1.0,1.15-0.12*pu)),halo=exp(-r*r*3.4);
    float tx=q.x+0.05*sin(q.y*9.0+ph*1.3+vK.y*9.0),th=(smoothstep(0.035,0.0,abs(abs(tx)-0.10))+smoothstep(0.03,0.0,abs(abs(tx)-0.27))*0.7+smoothstep(0.03,0.0,abs(tx))*0.6)*smoothstep(-1.15,-0.12,q.y)*smoothstep(0.02,-0.12,q.y);
    if(vU<1.0){ float bell=smoothstep(0.50,0.44,r)*smoothstep(-0.16,-0.08,q.y+0.10*cos(q.x*16.0)*0.25),shell=smoothstep(0.30,0.48,r)*bell; I=shell*1.1+bell*0.35+th*0.42; }
    if(vU>0.0){ vec2 e=l-vec2(0.0,0.22); float d=length(e),R=(0.56+0.09*pu)*(1.0+0.025*cos(8.0*atan(e.y,e.x+1e-4))),px=fwidth(d),w=0.075+px; vec2 g=abs(mat2(0.8,0.6,-0.6,0.8)*e)-0.155*(0.85+0.3*pu); float k=(length(g)-0.095)/(0.035+px);
      float disc=smoothstep(R+0.05+px,R-0.16,d),rim=exp(-pow((d-R*0.93)/w,2.0))*0.075/w,clover=exp(-k*k)*0.035/(0.035+px); I=mix(I,(disc*(0.07+0.15*smoothstep(0.0,R,d))+rim*0.30+clover*0.50+th*0.16*smoothstep(R-0.1,R+0.1,d))*mix(1.0,0.6,smoothstep(0.02,0.10,px)),vU); }
    glow=mix(bio,vec3(0.30,0.52,0.80),vK.y)*(I+halo*0.16*(0.6+0.4*pu))*vR.z*vK.x; }
  else if(kind>5.5){ // a lantern's path on the water, laid toward the eye in pieces: vK.y of them come before this one
    float t=(vK.y+0.5+0.5*l.x)/3.0,n=texture2D(tN,vec2(l.x*0.30,l.y*0.10)+vR.y+vec2(uTime*0.06,0.0)).b; if(abs(l.x)<1.0) glow=vec3(1.0,0.56,0.22)*exp(-l.y*l.y*5.0)*pow(max(1.0-t,0.0),1.6)*smoothstep(0.0,0.04,t)*smoothstep(0.40,0.66,n)*vR.z; }
  else if(kind>4.5){ // foam worked up where a hull or a flank breaks the surface: a torn rim round a dark lee
    vec4 n=texture2D(tN,vec2(l.x*0.55+uTime*0.05,l.y*0.22)+vR.y),m=texture2D(tN,vec2(l.x*1.7+uTime*0.09,l.y*0.8)+vR.y*1.7); float r=length(l*vec2(1.0,1.02))+(n.r-0.5)*0.34; float rim=smoothstep(0.30,0.60,r)*smoothstep(1.02,0.66,r); float f=rim*(0.55+0.75*m.a+0.9*(m.b-0.5))-0.24; float w=smoothstep(0.0,0.6,f)*0.72*vR.z,dk=smoothstep(0.98,0.35,length(l))*0.42*vR.z*vK.y;
    vec3 fo=uFoam*(0.38+0.55*uAmb)+uSunCol*0.05; a=w+dk*(1.0-w); col=(fo*w+col*dk*(1.0-w))/max(a,1e-3); glow=bio*vK.x*w*0.8; }
  else { // foam: the pale boil a body leaves behind; it opens, thins into lace and is gone
    float t=vK.y; vec4 n=texture2D(tN,l*0.36+vR.y),m=texture2D(tN,l*0.95+vR.y*1.7); float r=length(l)*(1.0+(n.r-0.5)*0.9); float R=mix(0.30,0.95,1.0-pow(1.0-t,2.0)); float body=smoothstep(R,R*0.35,r)*(1.0-0.55*t*smoothstep(0.5,0.0,r/R)); float f=body*(0.62+m.a*0.45+1.1*(m.b-0.5)+0.5*(n.b-0.5))-0.12-0.80*t; a=smoothstep(0.0,0.75,f)*0.60*vR.z; col=uFoam*(0.38+0.55*uAmb)+uSunCol*0.05; glow=bio*vK.x*a*0.7; }
  float fg=fogOf(vP); col=applyFog(col,vP); gl_FragColor=vec4(col*a+glow*fg,a); if(a<0.003&&dot(glow,vec3(1.0))<0.002) discard; }`;

const PUFF_VS = /* glsl */`attribute vec4 aP; uniform float uPx; varying float vA,vS,vM; varying vec3 vP; void main(){ vec4 m=vec4(mat3(viewMatrix)*(position-cameraPosition),1.0); vA=aP.x; vM=aP.z; vS=aP.w; vP=position; float s=aP.y*uPx*projectionMatrix[1][1]*0.5/max(0.3,-m.z); vA*=min(1.0,s*0.8); gl_PointSize=clamp(s,1.5,420.0); gl_Position=projectionMatrix*m; }`;
const PUFF_FS = /* glsl */`uniform sampler2D tN; varying float vA,vS,vM; varying vec3 vP; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0) discard; vec3 V=normalize(vP-uCam); float b=pow(max(dot(V,uSunDir),0.0),3.0); float a=(1.0-r); if(vM>0.5){ float n=texture2D(tN,q*0.21+vS*7.0).r,n2=texture2D(tN,q*0.55+vS*3.0).b; a=a*a*smoothstep(0.42,0.95,n*0.8+n2*0.35+a*0.22)*0.42; } else a=smoothstep(0.0,0.45,a);
  vec3 c=uFoam*(0.30+0.62*uAmb)+uSunCol*(vM>0.5?0.10+0.30*b*r:0.10+0.60*b); c=mix(c,applyFog(c,vP),vM>0.5?0.45:0.8); gl_FragColor=vec4(c,a*vA); }`;

export class Puffs { // drops (mist=0) and vapour (mist=1). Speeds go in as seen from the travelling frame; drag pulls everything toward still air, which streams past at `flow`
  constructor(scene, n, flow = 6.2) {
    this.flow = flow;
    this.n = n; this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 4); this.v = new Float32Array(n * 3); this.t = new Float32Array(n); this.max = new Float32Array(n); this.s = new Float32Array(n); this.i = 0; this.live = 0;
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aP', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.uPx = { value: 600 }; this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...ENV.u, uPx: this.uPx, tN: { value: noiseTexture() } }, vertexShader: PUFF_VS, fragmentShader: SKY_GLSL + PUFF_FS, transparent: true, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, life, mist = 0) { const i = this.i = (this.i + 1) % this.n, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz - this.flow; this.s[i] = size; this.t[i] = this.max[i] = life; this.a[i * 4 + 2] = mist; this.a[i * 4 + 3] = Math.random(); this.live = Math.max(this.live, life); }
  // a body of size s metres meets the water with velocity v: some of its motion goes on in the drops
  splash(x, y, z, vx, vz, s, n) {
    const wz = this.flow, rz = vz - wz;
    for (let k = 0; k < n; k++) { const a = rnd(TAU), r = Math.sqrt(rnd()), up = s * rnd(1.2, 3.4) * (1 - 0.45 * r), q = rnd(0.40, 0.72); this.add(x + Math.cos(a) * s * 0.3 * r, y + 0.05, z + Math.sin(a) * s * 0.3 * r, vx * q + Math.cos(a) * s * 1.3 * r, up, wz + rz * q + Math.sin(a) * s * 1.3 * r, s * rnd(0.018, 0.055), rnd(0.45, 0.95)); }
    for (let k = 0; k < n * 0.13; k++) this.add(x + rnd(-0.7, 0.7) * s, y + 0.1, z + rnd(-0.7, 0.7) * s, vx * 0.45 + rnd(-1.4, 1.4), s * rnd(0.6, 2.2), wz + rz * 0.45 + rnd(-1.4, 1.4), s * rnd(0.3, 0.75), rnd(0.4, 0.9), 1);
  }
  update(dt) { this.live -= dt; if (this.live <= 0) { this.mesh.visible = false; return; } this.mesh.visible = true; for (let i = 0; i < this.n; i++) { const k = i * 3, a = i * 4; if (this.t[i] <= 0) { this.a[a] = 0; continue; } this.t[i] -= dt; const q = Math.max(0, this.t[i] / this.max[i]), m = this.a[a + 2]; this.v[k + 1] -= (m ? 1.1 : 9.4) * dt; const d = Math.exp(-(m ? 1.5 : 0.5) * dt); this.v[k] *= d; this.v[k + 1] *= m ? d : 1; this.v[k + 2] *= d; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += (this.v[k + 2] + this.flow) * dt; this.a[a] = m ? smooth(0, 0.6, q) * smooth(1, 0.88, q) * 0.8 : smooth(0, 0.35, q); this.a[a + 1] = this.s[i] * (m ? 1.9 - 0.9 * q : 1); } this.g.attributes.position.needsUpdate = this.g.attributes.aP.needsUpdate = true; }
}


// One boat, one draw, placed by uniforms: uAt place and scale · uR yaw, pitch, roll · uHail how far the arm is up (rad) · uFar 0..1 extra haze
export class Hull {
  constructor(scene, geo, paint, trim) {
    const u = this.u = { uFade: { value: 0 }, uAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uR: { value: new THREE.Vector3() }, uHail: { value: 0 }, uFar: { value: 0 }, uArm: { value: new THREE.Vector3(...geo.userData.arm) }, uLamp: { value: new THREE.Vector3(...geo.userData.lamp) }, uPaint: { value: new THREE.Color(...paint) }, uTrim: { value: new THREE.Color(...trim) } };
    const m = new THREE.ShaderMaterial({ uniforms: { ...ENV.u, ...u }, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float aW; uniform float uHail; uniform vec3 uR,uArm,uLamp; uniform vec4 uAt; varying vec3 vP,vN; varying float vW; varying vec2 vQ;' + TURN + /* glsl */`void main(){ vW=aW; vQ=position.xy; vN=vec3(0,1,0); vec3 q=position,n=normal;
        if(aW>1.5&&aW<2.5) vP=uAt.xyz+uAt.w*(turn(uLamp,uR)+(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])*q.x+vec3(0,1,0)*q.y)*(2.2+0.010*length(uAt.xyz-cameraPosition)));
        else { if(aW>9.5&&aW<10.6){ q-=uArm; float a=uHail,c=cos(a),s=sin(a); q=vec3(q.x,q.y*c+q.z*s,q.z*c-q.y*s); n=vec3(n.x,n.y*c+n.z*s,n.z*c-n.y*s); q+=uArm; } vP=turn(q,uR)*uAt.w+uAt.xyz; vN=turn(n,uR); }
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(vP-cameraPosition),1.0); }`,
      fragmentShader: SKY_GLSL + LIT + /* glsl */`uniform float uFade,uFar; uniform vec3 uPaint,uTrim; varying vec3 vP,vN; varying float vW; varying vec2 vQ; const vec3 lamp=vec3(1.0,0.56,0.22);
      void main(){ int w=int(vW+0.25);
        if(w==2){ float r=dot(vQ,vQ),g=(exp(-r*110.0)*3.4+exp(-r*7.0)*0.26)*smoothstep(1.0,0.5,r)*uNight*uFade; if(g<0.002) discard; gl_FragColor=vec4(lamp*g,0.0); return; }
        vec3 alb=uPaint; float wet=0.12,thin=0.0; if(w==1){ alb=vec3(0.80,0.75,0.67)*(1.0-0.10*smoothstep(0.06,0.0,abs(fract(vQ.y*0.62)-0.5))); wet=0.0; thin=0.55; } else if(w==4){ alb=vec3(0.36,0.25,0.155); wet=0.05; } else if(w==5) alb=uTrim; else if(w==6) alb=vec3(0.76,0.74,0.69); else if(w==7){ alb=vec3(0.035,0.045,0.055); wet=0.6; } else if(w==8||vW>10.25&&vW<10.75){ alb=vec3(0.42,0.25,0.17); wet=0.0; } else if(w==9||w==10){ alb=vec3(0.78,0.43,0.07); wet=0.08; } else if(w==11){ alb=vec3(0.20,0.18,0.16); wet=0.0; } else if(w==12){ alb=vec3(0.16,0.05,0.04); wet=0.5; } else if(w==13){ alb=vec3(0.05,0.16,0.15)*(0.75+0.5*step(0.5,fract(vQ.x*5.0+vQ.y*3.0))); wet=0.0; }
        vec3 c=lit(alb,normalize(vN),vP,wet,thin); c+=alb*lamp*0.55*uNight*exp(-0.06*dot(vP-uLampW(),vP-uLampW()));
        // haze, but never so much that a sail on the horizon is lost: it is an invitation
        vec3 v=vP-uCam,d=normalize(v); vec3 air=mix(uFog,skyBase(vec3(d.x,0.02,d.z)),0.7); float f=1.0-exp(-pow(length(v)*uFogDen,1.35)); c=mix(c,air,min(f,w==1?0.42:0.34)+uFar*0.20); gl_FragColor=vec4(c,1.0)*uFade; }`.replace('void main(){ int w', 'uniform vec4 uAt; uniform vec3 uLamp; vec3 uLampW(){ return uAt.xyz+uAt.w*uLamp*vec3(0.0,0.75,0.0); }\n      void main(){ int w') });
    const h = this.mesh = new THREE.Mesh(geo, m); h.frustumCulled = false; h.visible = false; h.renderOrder = -1; scene.add(h);
  }
}
