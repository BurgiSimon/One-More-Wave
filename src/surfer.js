// THE SURFER. The whole game is watched through this body.
// ---------------------------------------------------------------------------
// How it is built:
//   BODY   a sculpted signed distance field, polygonised once at boot. In the
//          vertex shader every vertex is skinned, then slid back onto the smooth
//          union of the *posed* limbs it belongs to ("implicit skinning"), so
//          knees and elbows stay round and full at any bend.
//   BOARD  a lofted hull with painted designs evaluated in the fragment shader.
//   MOTION a pose is a small vector of numbers (hips, spine, hands, knees).
//          Poses are layered from the rider state, every number then goes through
//          its own spring, and only the result is solved into bones. The order of
//          the spring speeds is the acting: eyes, shoulders, hips, then hands.
//
// Body space matches board space: +x toward the nose (his left hand, regular
// stance), +y up, +z the toe side, which faces the wave.
import * as THREE from 'three';
import { clamp, sat, lerp, smooth, damp, noise1, rng } from './mathx.js';
import { ENV, SKY_GLSL } from './env.js';
import { Wave, U } from './wave.js';

const V3 = THREE.Vector3, Quat = THREE.Quaternion;
const PI = Math.PI;
const steps = (dt) => Math.max(1, Math.ceil(dt / 0.009));  // springs integrate in steps of 9 ms or less
const fin = (v, d) => (Number.isFinite(v) ? v : d);
const soft = (v, m) => m * Math.tanh(v / m);        // limit that is approached, never hit

// ======================================================================= RIG
// Bone indices. Left limbs come first; right = left + ARM / + LEG.
const PEL = 0, SPI = 1, CHE = 2, NEC = 3, HEA = 4, UA = 5, FA = 6, HA = 7, FI = 8, ARM = 4, TH = 13, SH = 14, FO = 15, LEG = 3, NB = 19;
// Rest pose joints (metres, standing, arms out). 1.75 m, about 7.25 heads.
const REST = (() => {
  const v = (x, y, z) => new V3(x, y, z), J = new Array(NB);
  J[PEL] = v(0, 0.945, -0.005); J[SPI] = v(0, 1.05, -0.012); J[CHE] = v(0, 1.205, -0.02); J[NEC] = v(0, 1.462, -0.022); J[HEA] = v(0, 1.548, -0.006);
  const a = v(Math.cos(0.26), -Math.sin(0.26), 0), s = v(0.176, 1.418, -0.018);
  J[UA] = s; J[FA] = s.clone().addScaledVector(a, 0.292); J[HA] = J[FA].clone().addScaledVector(a, 0.262); J[FI] = J[HA].clone().addScaledVector(a, 0.09);
  J[TH] = v(0.09, 0.925, 0); J[SH] = v(0.148, 0.49, 0.014); J[FO] = v(0.196, 0.075, -0.012);
  for (const [o, n, k] of [[UA, 4, ARM], [TH, 3, LEG]]) for (let i = 0; i < n; i++) J[o + k + i] = J[o + i].clone().setX(-J[o + i].x);
  return { J, arm: a };
})();
const J = REST.J, AX = REST.arm;
const L_UA = 0.292, L_FA = 0.262, L_ARM = L_UA + L_FA, L_TH = J[TH].distanceTo(J[SH]), L_SH = J[SH].distanceTo(J[FO]), SOLE = J[FO].y;
const mir = (v) => new V3(-v.x, v.y, v.z);

// One round cone per bone. The vertex shader keeps skin attached to these.
const PRIM = (() => {
  const P = new Array(NB), p = (a, b, ra, rb) => ({ a, b, ra, rb });
  P[PEL] = p(new V3(-0.07, 0.945, -0.012), new V3(0.07, 0.945, -0.012), 0.1, 0.1); P[SPI] = p(J[SPI].clone(), J[CHE].clone(), 0.105, 0.11);
  P[CHE] = p(new V3(-0.1, 1.365, -0.018), new V3(0.1, 1.365, -0.018), 0.085, 0.085); P[NEC] = p(J[NEC].clone(), J[HEA].clone(), 0.054, 0.052);
  P[HEA] = p(new V3(0, 1.62, 0.01), new V3(0, 1.66, 0.0), 0.08, 0.09);
  P[UA] = p(J[UA].clone(), J[FA].clone(), 0.05, 0.036); P[FA] = p(J[FA].clone(), J[HA].clone(), 0.037, 0.025);
  P[HA] = p(J[HA].clone(), J[FI].clone(), 0.026, 0.026); P[FI] = p(J[FI].clone(), J[FI].clone().addScaledVector(AX, 0.07), 0.02, 0.014);
  P[TH] = p(J[TH].clone(), J[SH].clone(), 0.084, 0.052); P[SH] = p(J[SH].clone(), J[FO].clone(), 0.049, 0.032);
  P[FO] = p(J[FO].clone().add(new V3(0, -0.028, -0.01)), J[FO].clone().add(new V3(0, -0.048, 0.12)), 0.036, 0.026);
  for (const [o, n, k] of [[UA, 4, ARM], [TH, 3, LEG]]) for (let i = 0; i < n; i++) { const q = P[o + i]; P[o + k + i] = p(mir(q.a), mir(q.b), q.ra, q.rb); }
  return P;
})();
const SMIN_K = 0.022;

// ================================================================= SCULPTING
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);  // Math.hypot is several times slower, and this runs a million times at boot
const smin = (a, b, k) => { const m = a < b ? a : b, h = k - Math.abs(a - b); return h > 0 ? m - h * h / k * 0.25 : m; };
const cone = (ax, ay, az, bx, by, bz, ra, rb, k = 0.03) => {
  const dx = bx - ax, dy = by - ay, dz = bz - az, il = 1 / (dx * dx + dy * dy + dz * dz);
  return { k, f: (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, t = sat((px * dx + py * dy + pz * dz) * il); return len3(px - dx * t, py - dy * t, pz - dz * t) - (ra + (rb - ra) * t); } };
};
const ell = (cx, cy, cz, rx, ry, rz, k = 0.03, tilt = 0) => { // tilt: rotation about x
  const c = Math.cos(tilt), s = Math.sin(tilt);
  return { k, f: (x, y, z) => { const px = (x - cx) / rx, qy = y - cy, qz = z - cz, py = (c * qy + s * qz) / ry, pz = (-s * qy + c * qz) / rz; const k0 = len3(px, py, pz), k1 = len3(px / rx, py / ry, pz / rz); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; } };
};
const union = (list) => (x, y, z) => { let d = 9; for (const p of list) d = smin(d, p.f(x, y, z), p.k); return d; };
const along = (o, a, t, y = 0, z = 0) => [o.x + a.x * t - a.y * y, o.y + a.y * t + a.x * y, o.z + z];

// Everything is sculpted for the +x side only; |x| mirrors it.
function sculpt() {
  const S = J[UA], E = J[FA], W = J[HA], A = (o, t, y, z) => along(o, AX, t, y, z), H = J[TH], K = J[SH], F = J[FO];
  const leg = (t, dx, dz) => [lerp(H.x, K.x, t) + dx, lerp(H.y, K.y, t), lerp(H.z, K.z, t) + dz], shin = (t, dx, dz) => [lerp(K.x, F.x, t) + dx, lerp(K.y, F.y, t), lerp(K.z, F.z, t) + dz];
  const torso = [
    ell(0, 0.955, -0.004, 0.142, 0.1, 0.1, 0.03), ell(0.068, 0.905, -0.046, 0.082, 0.092, 0.078, 0.05), ell(0, 1.085, -0.004, 0.121, 0.15, 0.09, 0.08),
    ell(0, 1.29, -0.012, 0.142, 0.19, 0.107, 0.07), ell(0.066, 1.33, 0.052, 0.082, 0.058, 0.045, 0.05), ell(0.104, 1.285, -0.04, 0.056, 0.13, 0.058, 0.06),
    cone(0, 1.42, -0.022, 0.16, 1.415, -0.02, 0.066, 0.056, 0.05), cone(0.02, 1.505, -0.026, 0.13, 1.442, -0.026, 0.044, 0.04, 0.05)];
  const neck = [cone(0, 1.44, -0.022, 0, 1.57, -0.004, 0.056, 0.052, 0.045)];
  const arm = [ell(...A(S, 0.03, 0.002, 0), 0.07, 0.058, 0.06, 0.045), cone(...A(S, 0), ...A(E, 0), 0.05, 0.036, 0.03), cone(...A(S, 0.12, 0.002, 0.011), ...A(S, 0.2, 0, 0.009), 0.037, 0.034, 0.03), cone(...A(S, 0.1, 0, -0.014), ...A(S, 0.2, 0, -0.012), 0.036, 0.03, 0.03),
    cone(...A(E, 0), ...A(W, 0), 0.036, 0.024, 0.02), cone(...A(E, 0.045, 0.003, 0.006), ...A(E, 0.12, 0, 0.002), 0.036, 0.031, 0.03)];
  const hand = [cone(...A(W, -0.03), ...A(W, 0.02, 0, 0), 0.026, 0.024, 0.02), ell(...A(W, 0.052, 0, 0), 0.056, 0.0165, 0.042, 0.018)];
  // four fingers, nearly closed, with a little fan; thumb points forward
  for (const [z, len, fan] of [[0.031, 0.07, 0.008], [0.0105, 0.082, 0.002], [-0.0105, 0.076, -0.003], [-0.0305, 0.058, -0.009]]) hand.push(cone(...A(W, 0.085, 0, z), ...A(W, 0.09 + len, -0.006, z + fan), 0.0115, 0.0085, 0.009));
  hand.push(cone(...A(W, 0.018, -0.002, 0.03), ...A(W, 0.055, -0.01, 0.06), 0.017, 0.0135, 0.016), cone(...A(W, 0.055, -0.01, 0.06), ...A(W, 0.092, -0.012, 0.07), 0.0125, 0.0095, 0.008));
  const thigh = [cone(...leg(0, 0, 0), ...leg(1, 0, 0), 0.084, 0.05, 0.05), cone(...leg(0.22, 0.012, 0.022), ...leg(0.68, 0.004, 0.016), 0.066, 0.052, 0.04), cone(...leg(0.2, 0, -0.024), ...leg(0.6, 0, -0.018), 0.062, 0.05, 0.04)];
  const lower = [ell(...shin(0, 0, 0.006), 0.0465, 0.06, 0.047, 0.04), cone(...shin(0, 0, 0), ...shin(1, 0, 0), 0.046, 0.031, 0.03), ell(...shin(0.29, 0.004, -0.024), 0.047, 0.112, 0.046, 0.03), ell(...shin(0.96, 0, 0.0), 0.036, 0.03, 0.036, 0.02)];
  const foot = [cone(F.x, F.y - 0.02, F.z, F.x + 0.002, F.y - 0.046, F.z + 0.115, 0.036, 0.026, 0.03), ell(F.x, F.y - 0.04, F.z - 0.032, 0.031, 0.036, 0.036, 0.03), ell(F.x + 0.003, F.y - 0.052, F.z + 0.118, 0.046, 0.023, 0.05, 0.03), ell(F.x + 0.004, F.y - 0.056, F.z + 0.16, 0.041, 0.0165, 0.034, 0.018), ell(F.x - 0.02, F.y - 0.053, F.z + 0.18, 0.0165, 0.0165, 0.022, 0.01)];
  const head = [ell(0, 1.648, -0.012, 0.075, 0.09, 0.094, 0.03), ell(0, 1.588, 0.026, 0.057, 0.078, 0.064, 0.05), ell(0, 1.527, 0.056, 0.026, 0.02, 0.022, 0.035), cone(0, 1.632, 0.082, 0, 1.592, 0.103, 0.009, 0.0125, 0.02), ell(0.028, 1.643, 0.07, 0.032, 0.011, 0.014, 0.022), ell(0.076, 1.606, -0.006, 0.011, 0.03, 0.019, 0.012, 0.25), ell(0.034, 1.598, 0.062, 0.024, 0.02, 0.018, 0.03), ell(0, 1.558, 0.085, 0.02, 0.008, 0.01, 0.014)];
  const mirror = (f) => (x, y, z) => f(Math.abs(x), y, z);
  const soles = (f) => (x, y, z) => { const d = f(x, y, z), g = 0.004 - y, h = Math.max(0.01 - Math.abs(d - g), 0) / 0.01; return Math.max(d, g) + h * h * 0.0025; };
  return {
    torso: mirror(union([...torso, ...neck, ...arm.slice(0, 4), ...thigh])), head: mirror(union([...neck, ...torso.slice(6), ...head])),
    arm: union([...arm, ...torso.slice(3), ...hand.slice(0, 1)]), hand: union([...arm.slice(4), ...hand]), leg: union([...thigh, ...lower, ...torso.slice(0, 2)]), foot: soles(union([...lower.slice(1), ...foot])),
  };
}
// Hair: a cap set back from the hairline plus chunky wind-blown locks.
function sculptHair() {
  const cap = ell(0, 1.664, -0.022, 0.087, 0.094, 0.104), L = [
    // top, swept from a side parting back and across
    cone(0.035, 1.722, 0.045, -0.02, 1.752, -0.01, 0.034, 0.034), cone(-0.01, 1.728, 0.05, -0.062, 1.718, 0.045, 0.034, 0.022), cone(0.045, 1.718, 0.04, 0.075, 1.688, 0.032, 0.03, 0.018), cone(0.0, 1.742, -0.03, 0.0, 1.715, -0.105, 0.04, 0.03),
    // sides over the ears, swept back
    cone(0.072, 1.68, 0.02, 0.09, 1.6, -0.035, 0.026, 0.013), cone(-0.072, 1.68, 0.02, -0.09, 1.6, -0.035, 0.026, 0.013), cone(0.07, 1.66, -0.045, 0.084, 1.552, -0.085, 0.036, 0.011), cone(-0.07, 1.66, -0.045, -0.084, 1.556, -0.085, 0.036, 0.011),
    // nape: three soft points
    cone(0.03, 1.65, -0.085, 0.046, 1.512, -0.112, 0.044, 0.011), cone(-0.03, 1.65, -0.085, -0.042, 1.505, -0.116, 0.044, 0.011), cone(0, 1.64, -0.09, 0.002, 1.492, -0.12, 0.044, 0.012),
    // a few loose ends that catch the light
    cone(0.03, 1.71, -0.09, 0.052, 1.655, -0.15, 0.03, 0.007), cone(-0.035, 1.715, -0.085, -0.06, 1.672, -0.147, 0.03, 0.007), cone(-0.035, 1.735, 0.03, -0.075, 1.69, 0.082, 0.024, 0.007)];
  L.forEach((l) => { l.k = 0.022; }); const locks = union(L);
  return (x, y, z) => { let d = cap.f(x, y, z); const n = 0.55 * (y - 1.7) - 0.835 * (z - 0.07), h = Math.max(0.02 - Math.abs(d + n), 0) / 0.02; d = Math.max(d, -n) + h * h * 0.005; return smin(d, locks(x, y, z), 0.025); };
}

// Surface nets: one vertex per crossed cell, relaxed onto the true surface.
function polygonise(f, box, cell, keep = null) {
  const [x0, y0, z0, x1, y1, z1] = box, nx = Math.ceil((x1 - x0) / cell[0]), ny = Math.ceil((y1 - y0) / cell[1]), nz = Math.ceil((z1 - z0) / cell[2]);
  const hx = cell[0], hy = cell[1], hz = cell[2], sx = 1, sy = nx + 1, sz = (nx + 1) * (ny + 1), g = new Float32Array(sz * (nz + 1)), id = new Int32Array(sz * (nz + 1)).fill(-1), pos = [], idx = [], nor = [];
  for (let k = 0, q = 0; k <= nz; k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx;) { const d = f(x0 + i * hx, y0 + j * hy, z0 + k * hz); let n = 1 + Math.max(0, Math.floor(Math.abs(d) * 0.55 / hx - 1)); for (; n > 0 && i <= nx; n--, i++) g[q++] = d; } // far from the skin: stride
  const e = 0.0015, G = [0, 0, 0], grad = (x, y, z) => { G[0] = f(x + e, y, z) - f(x - e, y, z); G[1] = f(x, y + e, z) - f(x, y - e, z); G[2] = f(x, y, z + e) - f(x, y, z - e); const l = len3(G[0], G[1], G[2]) || 1; G[0] /= l; G[1] /= l; G[2] /= l; return l / (2 * e); };
  const C = [0, sx, sy, sx + sy, sz, sz + sx, sz + sy, sz + sx + sy], EDGE = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = i + j * sy + k * sz; let m = 0; for (let c = 0; c < 8; c++) if (g[q + C[c]] < 0) m |= 1 << c; if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0; for (const [a, b] of EDGE) if (((m >> a) & 1) !== ((m >> b) & 1)) { const ga = g[q + C[a]], gb = g[q + C[b]], t = ga / (ga - gb); px += (a & 1) + ((b & 1) - (a & 1)) * t; py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; pz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; }
    let x = x0 + (i + px / n) * hx, y = y0 + (j + py / n) * hy, z = z0 + (k + pz / n) * hz;
    for (let s = 0; s < 3; s++) { const d = f(x, y, z), l = Math.max(grad(x, y, z), 0.5), w = clamp(d / l, -hx * 0.6, hx * 0.6); x -= G[0] * w; y -= G[1] * w; z -= G[2] * w; }
    grad(x, y, z); id[q] = pos.length / 3; pos.push(x, y, z); nor.push(G[0], G[1], G[2]);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (keep && !(keep(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]) && keep(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]))) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz; k++) for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) {
    const q = i + j * sy + k * sz, s = g[q] < 0; // look along the three edges leaving this corner
    if (s !== g[q + sx] < 0) quad(id[q - sy - sz], id[q - sz], id[q], id[q - sy], !s); if (s !== g[q + sy] < 0) quad(id[q - sx - sz], id[q - sx], id[q], id[q - sz], !s); if (s !== g[q + sz] < 0) quad(id[q - sx - sy], id[q - sy], id[q], id[q - sx], !s);
  }
  return { pos, nor, idx };
}

// Skin weights from planes through the joints: compact, smooth, symmetrical.
const W8 = new Float32Array(NB);
function weigh(x, y, z) {
  W8.fill(0); const side = x >= 0 ? 0 : 1, ax = Math.abs(x), S = J[UA], K = J[SH], F = J[FO], H = J[TH];
  const t = (ax - S.x) * AX.x + (y - S.y) * AX.y, r = Math.abs((y - S.y) * AX.x - (ax - S.x) * AX.y); // along and away from the arm
  const arm = smooth(-0.05, 0.075, t - 0.55 * Math.max(0, r - 0.05)) * smooth(0.14, 0.07, r) * smooth(1.18, 1.3, y + (t > 0.1 ? 1 : 0));
  // the groin line: outer hip belongs to the pelvis higher up than the inner thigh
  const leg = smooth(0.05, -0.125, (y - H.y) + 0.36 * (ax - H.x) - 0.12 * z) * smooth(-0.012, 0.075, ax);
  const o = side ? ARM : 0, q = side ? LEG : 0;
  const el = smooth(-0.05, 0.05, t - L_UA), wr = smooth(-0.03, 0.03, t - L_ARM), kn = smooth(-0.012, 0.012, t - L_ARM - 0.092) * (z > 0.047 ? 0 : 1);
  W8[UA + o] = arm * (1 - el); W8[FA + o] = arm * el * (1 - wr); W8[HA + o] = arm * wr * (1 - kn); W8[FI + o] = arm * wr * kn;
  const ke = smooth(0.06, -0.06, y - K.y), an = smooth(0.05, -0.02, y - F.y - 0.25 * Math.max(0, z - F.z - 0.03) * 2);
  W8[TH + q] = leg * (1 - ke); W8[SH + q] = leg * ke * (1 - an); W8[FO + q] = leg * ke * an;
  const c = (1 - arm) * (1 - leg), sp = smooth(0.985, 1.1, y), ch = smooth(1.12, 1.27, y), nk = smooth(1.43, 1.5, y - 0.25 * ax), hd = smooth(1.515, 1.575, y + z * 0.25);
  W8[PEL] = c * (1 - sp); W8[SPI] = c * sp * (1 - ch); W8[CHE] = c * ch * (1 - nk); W8[NEC] = c * nk * (1 - hd); W8[HEA] = c * hd;
  return W8;
}
const primDist = (P, x, y, z) => { const a = P.a, dx = P.b.x - a.x, dy = P.b.y - a.y, dz = P.b.z - a.z, px = x - a.x, py = y - a.y, pz = z - a.z, t = sat((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)); return len3(px - dx * t, py - dy * t, pz - dz * t) - lerp(P.ra, P.rb, t); };

function buildBody(high) {
  const s = sculpt(), hair = sculptHair(), k = high ? 1 : 1.22, c = (x, y, z) => [x * k, y * k, z * k], S = J[UA], W = J[HA], F = J[FO];
  const tA = (x, y) => (x - S.x) * AX.x + (y - S.y) * AX.y, parts = [], add = (m, kind, mirror) => { parts.push({ m, kind, flip: false }); if (mirror) parts.push({ m, kind, flip: true }); };
  // Parts share one field, so their overlapping edges coincide.
  add(polygonise(s.torso, [-0.34, 0.7, -0.19, 0.34, 1.55, 0.17], c(0.0245, 0.029, 0.0235), (x, y) => y < 1.525 && (y < 1.1 || tA(Math.abs(x), y) < 0.115) && y > 0.75), 0, false);
  add(polygonise(s.arm, [0.18, 1.2, -0.1, 0.8, 1.5, 0.08], c(0.027, 0.0155, 0.0155), (x, y) => tA(x, y) > 0.055 && tA(x, y) < L_ARM + 0.005), 0, true);
  add(polygonise(s.hand, [0.66, 1.18, -0.07, 0.94, 1.34, 0.1], c(0.0125, 0.0095, 0.0092), (x, y) => tA(x, y) > L_ARM - 0.03), 0, true);
  add(polygonise(s.leg, [0.0, 0.03, -0.14, 0.28, 0.87, 0.13], c(0.019, 0.033, 0.019), (x, y) => y < 0.81 && y > 0.09), 0, true);
  add(polygonise(s.foot, [F.x - 0.08, -0.03, F.z - 0.1, F.x + 0.08, 0.15, F.z + 0.22], c(0.0128, 0.0125, 0.0155), (x, y) => y < 0.13), 0, true);
  add(polygonise(s.head, [-0.12, 1.44, -0.15, 0.12, 1.78, 0.14], c(0.0148, 0.016, 0.0148), (x, y) => y > 1.475), 0, false);
  add(polygonise(hair, [-0.14, 1.47, -0.19, 0.14, 1.81, 0.14], c(0.0155, 0.017, 0.016)), 1, false);
  let nv = 0, ni = 0; for (const p of parts) { nv += p.m.pos.length / 3; ni += p.m.idx.length; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), bone = new Float32Array(nv * 4), wt = new Float32Array(nv * 4), misc = new Float32Array(nv * 4), idx = new Uint16Array(ni); let v0 = 0, i0 = 0;
  for (const { m, kind, flip } of parts) {
    const n = m.pos.length / 3; for (let i = 0; i < n; i++) {
      const v = v0 + i, x = m.pos[i * 3] * (flip ? -1 : 1), y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; pos.set([x, y, z], v * 3); nor.set([m.nor[i * 3] * (flip ? -1 : 1), m.nor[i * 3 + 1], m.nor[i * 3 + 2]], v * 3);
      if (kind === 1) { bone[v * 4] = HEA; wt[v * 4] = 1; misc[v * 4 + 1] = 1; misc[v * 4 + 2] = Math.max(smooth(1.64, 1.51, y) * smooth(-0.0, -0.09, z), 0.55 * smooth(0.05, 0.09, z) * smooth(1.74, 1.68, y), 0.35 * smooth(1.745, 1.775, y), smooth(-0.1, -0.15, z) * 0.7); continue; }
      const w = weigh(x, y, z), top = []; for (let b = 0; b < NB; b++) if (w[b] > 0.004) top.push(b); top.sort((a, b) => w[b] - w[a]); top.length = Math.min(4, top.length); let sum = 0; for (const b of top) sum += w[b];
      let f = 0; top.forEach((b, j) => { bone[v * 4 + j] = b; wt[v * 4 + j] = w[b] / sum; f += smooth(0, 0.1, w[b] / sum) * Math.exp(-primDist(PRIM[b], x, y, z) / SMIN_K); });
      misc[v * 4] = -SMIN_K * Math.log(Math.max(f, 1e-30)); misc[v * 4 + 3] = top.some((b) => b >= UA) ? 1 : 0;
    }
    for (let i = 0; i < m.idx.length; i += 3) { idx[i0 + i] = m.idx[i] + v0; idx[i0 + i + 1] = m.idx[i + (flip ? 2 : 1)] + v0; idx[i0 + i + 2] = m.idx[i + (flip ? 1 : 2)] + v0; } v0 += n; i0 += m.idx.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aBone', new THREE.BufferAttribute(bone, 4)); g.setAttribute('aW', new THREE.BufferAttribute(wt, 4)); g.setAttribute('aM', new THREE.BufferAttribute(misc, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

// ===================================================================== BOARD
// 6'2" fish-ish shortboard: wide point just ahead of centre, soft swallow tail.
const BOARD = { L: 1.88, tail: -0.92, wide: 0.255 };
const BX = (s) => BOARD.tail + s * BOARD.L;                       // s: 0 tail .. 1 nose
const halfWidth = (s) => { const q = s < 0.52 ? (0.52 - s) / 0.52 : (s - 0.52) / 0.48; return s < 0.52 ? BOARD.wide * (0.50 + 0.5 * Math.pow(Math.max(0, 1 - q ** 2.5), 0.62)) : BOARD.wide * Math.pow(Math.max(0, 1 - q ** 2.15), 0.78); };
const rocker = (s) => { const n = Math.max(0, (s - 0.42) / 0.58), t = Math.max(0, (0.42 - s) / 0.42); return 0.135 * n ** 2.6 + 0.05 * t ** 2.2; };
const thick = (s) => 0.062 * Math.pow(Math.max(0, 1 - Math.abs((s - 0.5) / 0.52) ** 2.6), 0.6) + 0.012;
const deckY = (x) => { const s = sat((x - BOARD.tail) / BOARD.L); return rocker(s) + thick(s) * 0.5; };
const FEET = { fx: 0.145, bx: -0.585 }; FEET.mid = (FEET.fx + FEET.bx) / 2; // front foot, back foot (on the pad), centre of stance

function buildBoard(high) {
  const pos = [], nor = [], uv = [], idx = [], ns = high ? 52 : 34, na = high ? 30 : 20; // uv: (edge 0..1 signed, part)  part 0 deck, 1 bottom, 2 fins
  for (let i = 0; i <= ns; i++) {
    const s = 0.5 - 0.5 * Math.cos(PI * i / ns), cap = Math.sqrt(sat(1 - (1 - Math.min(1, s / 0.022)) ** 2)), w = Math.max(0.0006, halfWidth(s) * (s < 0.022 ? 0.55 + 0.45 * cap : 1) * (i === 0 ? 0.02 : 1)), t = thick(s) * (i === 0 || i === ns ? 0.1 : 1), y0 = rocker(s);
    for (let j = 0; j <= na; j++) {
      const a = 2 * PI * j / na, c = Math.cos(a), n = Math.sin(a), e = Math.sign(c) * Math.pow(Math.abs(c), 0.62); let z = e * w, y = Math.sign(n) * Math.pow(Math.abs(n), n > 0 ? 0.9 : 0.55) * t * (n > 0 ? 0.5 : 0.42);
      if (n < 0) y += 0.009 * (1 - e * e) * smooth(0, 0.25, s) * smooth(1, 0.7, s);           // single concave
      const notch = 0.105 * Math.max(0, 1 - Math.abs(z) / 0.115) * smooth(0.13, 0.0, s);       // swallow tail
      pos.push(BX(s) + notch, y0 + y, z); uv.push(e, n > -0.02 ? 0 : 1); nor.push(0, 0, 0);
    }
  }
  for (let i = 0; i < ns; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  // fins: two keels and a small trailer, each a thin lens
  const fin = (x, z, h, chord, cant, toe) => {
    const nu = 6, nv = 8, base = pos.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j < nv * 2; j++) {
      const u = i / nu, a = PI * j / nv, cx = Math.cos(a), th = Math.sin(a) * 0.0055 * (1 - 0.75 * u) * (i === nu ? 0.2 : 1), ch = chord * (1 - 0.62 * u ** 1.6) * (i === nu ? 0.75 : 1), sweep = -0.085 * (h / 0.12) * u ** 1.35;
      const lx = cx * ch * 0.5 + sweep, out = u * h * Math.sin(cant); pos.push(x + lx, rocker(sat((x - BOARD.tail) / BOARD.L)) - 0.012 - u * h * Math.cos(cant), z + out + th + lx * toe); uv.push(u, 2); nor.push(0, 0, 0);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv * 2; j++) { const j1 = (j + 1) % (nv * 2), a = base + i * nv * 2 + j, b = base + i * nv * 2 + j1, c = a + nv * 2, d = b + nv * 2; idx.push(a, b, c, b, d, c); }
  };
  fin(-0.63, 0.155, 0.115, 0.125, 0.12, -0.05); fin(-0.63, -0.155, 0.115, 0.125, -0.12, 0.05); fin(-0.745, 0, 0.085, 0.09, 0, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= ns; i++) { const a = i * (na + 1), b = a + na, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}

const lin = (h) => new THREE.Color(h);
// Painted designs. kind selects the artwork in the shader, a..d are its paints.
export const BOARDS = [
  { name: 'Marmalade', kind: 0, a: '#e9a23b', b: '#c4501f', c: '#fbeccb', d: '#7a2c14', fin: '#d9641f' },        // resin tint, darker lap, cream pinline
  { name: 'Sun stripe', kind: 1, a: '#fbf1da', b: '#f0b13c', c: '#ea6a35', d: '#8f2f2a', fin: '#ea6a35' },       // three stripes sweeping from the tail
  { name: 'Peach fade', kind: 2, a: '#f4603f', b: '#ffd9a8', c: '#fff4e2', d: '#8e2b3a', fin: '#ffb072' },        // nose-to-tail airbrush
  { name: 'Low tide', kind: 3, a: '#cfeadb', b: '#2f8f8b', c: '#fbf6e6', d: '#17505a', fin: '#f2b64a' },          // hand-drawn contour lines
  { name: 'Moonrise', kind: 4, a: '#23315f', b: '#f7ecd2', c: '#e9825e', d: '#101a3a', fin: '#f7ecd2' },          // disc over a banded horizon
];

// =================================================================== SHADING
const LIGHT_GLSL = /* glsl */`
float aa(float e,float v){ float w=fwidth(v)*0.75+1e-5; return smoothstep(e-w,e+w,v); }
float band(float a,float b,float v){ return aa(a,v)*(1.0-aa(b,v)); }
// soft light from the sky dome above, water-coloured bounce from below
vec3 hemi(vec3 n){ vec2 sh=normalize(uSunDir.xz+1e-4); float to=dot(n.xz,sh)*0.5+0.5;
  vec3 sky=mix(mix(uMid,uTop,0.35),uTop,smoothstep(0.1,1.0,n.y)); sky=mix(sky,uHor,0.55*to*to*(1.0-0.6*abs(n.y)));
  sky=mix(sky,vec3(dot(sky,vec3(0.33))),0.35)*1.15; vec3 sea=mix(uDeep,uWater,0.75)*0.8+uLit*0.04*uAmb; sea=mix(sea,vec3(dot(sea,vec3(0.33))),0.25)+uHor*0.10*uAmb;
  return mix(sea,sky,smoothstep(-0.75,0.3,n.y)); }
vec3 lit(vec3 alb,vec3 n,vec3 v,float ao,float gloss,float wet,float glow){
  float nl=dot(n,uSunDir),nv=clamp(dot(n,v),0.0,1.0),back=smoothstep(-0.1,0.9,dot(-v,uSunDir)); float fr=1.0-nv;
  vec3 c=alb*(hemi(n)*(0.40+0.70*uAmb)*ao+vec3(0.12,0.18,0.28)*uNight*ao+uSunCol*0.30*clamp((nl+0.22)/1.22,0.0,1.0)*mix(1.0,ao,0.5));
  c+=alb*(uHor*0.6+uMid*0.4)*uAmb*0.10*nv*nv*ao; // a little fill from the lens side, so backlit limbs keep their form
  // rim: the low sun ahead wraps the silhouette and separates it from the wave
  float edge=smoothstep(0.34,0.92,fr)*smoothstep(-0.6,0.3,nl); c+=uSunCol*edge*edge*(0.14+0.72*back)*(0.30+0.70*alb)*(0.5+0.5*ao)*(1.0+1.4*uNight);
  c+=alb*uSunCol*glow*back*0.35*smoothstep(0.2,0.9,fr);
  vec3 h=normalize(v+uSunDir); float nh=max(dot(n,h),0.0),F=0.035+0.965*pow(fr,5.0); c+=uSunCol*(pow(nh,gloss)*gloss*0.0045+pow(nh,gloss*0.18)*0.05)*wet*smoothstep(-0.1,0.2,nl);
  vec3 r=reflect(-v,n); c+=(r.y>0.0?skyBase(r):mix(uHor,uWater,smoothstep(0.0,-0.35,r.y)))*F*wet*ao*0.8; return min(c,vec3(1.8)); }
`;
const BODY_VS = /* glsl */`
#define NB ${NB}
attribute vec4 aBone,aW,aM; uniform vec4 uB[NB*3],uPA[NB],uPB[NB]; uniform vec3 uHair,uWind; uniform float uClock;
varying vec3 vR,vN,vP,vK;
const int OC[10]=int[10](${[PEL, SPI, CHE, HEA, UA, UA + ARM, TH, TH + LEG, SH, SH + LEG].join(',')});
vec3 xf(int b,vec4 p){ b*=3; return vec3(dot(uB[b],p),dot(uB[b+1],p),dot(uB[b+2],p)); }
void main(){
  vec4 r=vec4(position,1.0),rn=vec4(normal,0.0); vec3 p=vec3(0.0),n=vec3(0.0); float hi=0.0;
  for(int i=0;i<4;i++){ if(aW[i]>0.0){ int b=int(aBone[i]+0.5); p+=aW[i]*xf(b,r); n+=aW[i]*xf(b,rn); hi=max(hi,aW[i]); } }
  n=normalize(n);
  if(aM.w>0.5&&hi<0.995){ // slide back onto the posed limbs: joints keep their volume
    vec3 g=n; for(int k=0;k<4;k++){ float s=0.0; vec3 gs=vec3(0.0);
      for(int i=0;i<4;i++){ if(aW[i]>0.0){ int b=int(aBone[i]+0.5); vec4 A=uPA[b],B=uPB[b]; vec3 d=B.xyz-A.xyz,q=p-A.xyz; float t=clamp(dot(q,d)/dot(d,d),0.0,1.0); q-=d*t; float l=length(q)+1e-5; float e=smoothstep(0.0,0.1,aW[i])*exp(-(l-mix(A.w,B.w,t))/${SMIN_K}); s+=e; gs+=e*q/l; } }
      if(s<1e-20) break; g=gs/s; float f=-${SMIN_K}*log(s); float gl=max(length(g),0.35); g/=gl; p+=g*clamp((aM.x-f)/gl,-0.03,0.03); }
    n=normalize(mix(n,normalize(g),smoothstep(0.0,0.35,1.0-hi)*0.85)); }
  if(aM.y>0.5){ float h=aM.z; vec3 w=vec3(sin(uClock*13.0+position.x*40.0),sin(uClock*17.0+position.y*50.0),sin(uClock*11.0+position.x*70.0)); p+=(uHair+w*length(uWind)*0.006)*h*h; }
  float ao=1.0; for(int i=0;i<10;i++){ vec4 A=uPA[OC[i]],B=uPB[OC[i]]; vec3 d=B.xyz-A.xyz; float t=clamp(dot(p-A.xyz,d)/dot(d,d),0.0,1.0); vec3 q=A.xyz+d*t-p; float l=length(q)+1e-4,R=mix(A.w,B.w,t); ao*=1.0-0.8*max(0.0,dot(n,q)/l)*min(1.0,R*R/(l*l)); }
  vR=position; vN=n; vK=vec3(aM.y,ao,aM.z); vec4 wp=modelMatrix*vec4(p,1.0); vP=wp.xyz; gl_Position=projectionMatrix*(modelViewMatrix*vec4(p,1.0)); }`;
const S0 = J[UA];
const BODY_FS = SKY_GLSL + LIGHT_GLSL + /* glsl */`
varying vec3 vR,vN,vP,vK; uniform vec3 uSkin,uSuitA,uSuitB,uSuitC,uSuitD,uHairA,uHairB; uniform float uGhost;
void main(){ vec3 n=normalize(vN),v=normalize(cameraPosition-vP); float ax=abs(vR.x),y=vR.y,z=vR.z; vec3 alb; float gloss=60.0,wet=0.55,glow=0.0,ao=vK.y;
  if(vK.x>0.5){ float an=atan(vR.x,-(z+0.02)); float s=(sin(an*13.0+y*17.0+sin(y*27.0+an*4.0)*1.3)*0.6+sin(an*31.0-y*21.0)*0.4)*smoothstep(0.02,0.08,length(vR.xz+vec2(0.0,0.02))); float tip=clamp(vK.z*1.05+0.14*s+smoothstep(1.70,1.77,y)*0.35,0.0,1.0); alb=mix(uHairA,uHairB,tip); n=normalize(n+0.16*s*normalize(vec3(n.z,0.0,-n.x)+1e-4)); gloss=22.0; wet=0.32; glow=1.0; ao*=0.86+0.14*s; }
  else {
    float t=(ax-${S0.x.toFixed(4)})*${AX.x.toFixed(5)}+(y-${S0.y.toFixed(4)})*${AX.y.toFixed(5)}; bool armR=ax>0.2&&y>1.15;
    alb=uSkin;
    float sleeve=armR?1.0-aa(0.172,t):1.0; float collar=1.0-aa(1.487-0.28*z,y); float hem=aa(0.655+0.10*(ax-0.1),y); float suit=sleeve*collar*hem;
    // retro chest bands run around the back and out onto the sleeves
    vec3 su=uSuitA;
    if(!armR||t<0.03){ su=mix(su,uSuitB,band(1.262,1.294,y)); su=mix(su,uSuitD,band(1.294,1.306,y)); su=mix(su,uSuitC,aa(1.306,y)); } else su=uSuitC;
    if(armR){ su=mix(su,uSuitD,band(0.108,0.118,t)); su=mix(su,uSuitB,aa(0.118,t)); }
    su=mix(su,uSuitD,1.0-aa(0.672+0.10*(ax-0.1),y));
    float seam=armR?abs(t-0.172):(y<0.8?abs(y-0.655-0.10*(ax-0.1)):abs(y-1.487+0.28*z)); ao*=1.0-0.45*(1.0-suit)*smoothstep(0.016,0.0,seam);
    // face: a few calm marks, no more
    if(y>1.5&&z>0.03){ vec2 e=vec2(ax-0.029,y-1.622)/vec2(0.0125,0.0058); alb=mix(vec3(0.035,0.02,0.015),alb,aa(1.0,length(e))); vec2 b=vec2(ax-0.031,y-1.6455+0.16*(ax-0.031))/vec2(0.018,0.0036); alb=mix(uHairA*0.8,alb,aa(1.0,length(b))); vec2 m=vec2(ax,y-1.5565-ax*ax*7.0)/vec2(0.022,0.0042); alb=mix(uSkin*vec3(0.72,0.42,0.38),alb,aa(1.0,length(m)));
      float zc=1.0-aa(1.0,length(vec2(ax/0.026,(y-1.606+0.25*ax)/0.014))); alb=mix(alb,uSuitC*1.05,zc*0.9); }
    if(vR.x>0.0&&armR) alb=mix(alb,uSuitB,band(${(L_ARM - 0.034).toFixed(3)},${(L_ARM - 0.016).toFixed(3)},t));           // wristband
    if(vR.x<0.0&&y<0.3) alb=mix(alb,vec3(0.03,0.05,0.07),band(0.118,0.165,y));                                           // leash cuff
    alb=mix(alb,su,suit); gloss=mix(46.0,26.0,suit); wet=mix(0.42,0.36,suit);
  }
  vec3 c=lit(alb,n,v,ao,gloss,wet,glow); c+=vec3(0.05,0.32,0.38)*uBio*smoothstep(0.2,-0.9,n.y)*0.35;
  c=applyFog(c,vP); if(uGhost>0.0) c=mix(mix(uDeep,uWater,0.8),c*1.8,0.75); gl_FragColor=vec4(c,uGhost>0.0?uGhost:1.0); }`;
const BOARD_VS = /* glsl */`attribute vec2 aE; uniform vec4 uOA[6],uOB[6]; varying vec3 vL,vN,vP,vNl; varying vec2 vE;
void main(){ vL=position; vE=aE; vNl=normal; vN=mat3(modelMatrix)*normal; vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const BOARD_FS = SKY_GLSL + LIGHT_GLSL + /* glsl */`
varying vec3 vL,vN,vP,vNl; varying vec2 vE; uniform vec3 uA,uBc,uC,uD,uFin; uniform int uKind; uniform float uGhost; uniform vec4 uOA[6],uOB[6];
float hs(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y); }
vec3 art(vec2 p,float e){ vec3 c; float edge=aa(0.80,e);
  if(uKind==0){ float m=ns(p*vec2(3.0,7.0)+3.0)*0.6+ns(p*vec2(7.0,19.0))*0.4; c=mix(uA,uBc,smoothstep(0.25,0.95,m)*0.28+0.30*smoothstep(0.2,-0.9,p.x)); c=mix(c,mix(uBc,uD,0.35),edge*0.85); c=mix(c,uC,band(0.775,0.81,e)); }
  else if(uKind==1){ float q=p.y+0.10*sin(p.x*2.1+0.4)+0.02; c=uA; c=mix(c,uBc,band(-0.012,0.040,q)); c=mix(c,uC,band(0.052,0.104,q)); c=mix(c,uD,band(0.116,0.168,q)); }
  else if(uKind==2){ float g=smoothstep(0.75,-0.7,p.x+0.06*sin(p.y*9.0)); c=mix(uBc,uA,g); c=mix(c,uC,smoothstep(0.35,0.95,p.x)*0.8); c=mix(c,uD,band(0.86,0.885,e)); }
  else if(uKind==3){ float h=sin(p.x*2.6+1.3*sin(p.y*7.0+p.x*1.7))+0.6*sin(p.y*11.0-p.x*3.1)+0.35*sin(p.x*7.0+p.y*5.0); float l=abs(fract(h*2.2)-0.5)*2.0; float w=fwidth(h*2.2)*2.2; c=mix(uA,uC,smoothstep(-1.2,1.4,h)); c=mix(c,uBc,(1.0-smoothstep(0.10,0.10+w,l))*(1.0-smoothstep(0.5,1.4,w))); c=mix(c,uBc,edge*0.9); c=mix(c,uD,band(0.795,0.815,e)); }
  else { float d=length(p-vec2(0.40,0.0)); c=mix(uA,uD,smoothstep(0.7,-0.5,p.x)); for(int i=0;i<4;i++){ float x0=0.12-float(i)*0.085,th=0.030-float(i)*0.006; c=mix(c,mix(uC,uA,float(i)*0.2),band(x0-th,x0,p.x)); } c=mix(uBc,c,aa(0.135,d)); c=mix(c,uBc,band(0.875,0.895,e)); }
  return c; }
void main(){ vec3 n=normalize(vN),v=normalize(cameraPosition-vP),N=normalize(vNl); if(!gl_FrontFacing&&vE.y>1.5) n=-n; vec2 p=vec2(vL.x,vL.z); float e=abs(vE.x),ao=1.0,gloss=150.0,wet=1.0,glow=0.0; vec3 alb;
  if(vE.y>1.5){ alb=uFin*mix(1.0,0.75,vE.x); glow=2.2; }
  else { alb=art(vE.y<0.5?p:p*vec2(1.0,-1.0),e);
    alb=mix(alb,vec3(0.30,0.17,0.08),(1.0-aa(0.0028,abs(p.y)))*0.75*step(-0.80,p.x));                                     // stringer
    if(vE.y<0.5&&N.y>0.3){ // traction pad with grooves and a kick at the tail; wax under the front foot
      float px=band(-0.80,-0.44,p.x+0.10*abs(p.y))*(1.0-aa(0.155+0.05*(p.x+0.8),abs(p.y))); float gap=band(0.004,1.0,abs(p.y))*(1.0-0.9*band(-0.625,-0.617,p.x)); float pad=px*gap; float gr=0.5+0.5*sin((p.x+abs(p.y)*0.6)*260.0); float fade=clamp(1.5-fwidth(p.x)*260.0*0.35,0.0,1.0);
      vec3 pc=mix(uD,vec3(0.05,0.06,0.075),0.72); alb=mix(alb,pc*(1.0-0.45*gr*fade),pad); wet=mix(wet,0.18,pad); gloss=mix(gloss,14.0,pad);
      float wax=smoothstep(0.55,-0.1,p.x)*smoothstep(-0.44,-0.36,p.x)*smoothstep(0.9,0.6,e)*(1.0-pad); float wn=ns(p*vec2(70.0,85.0))*0.6+ns(p*31.0)*0.4; alb=mix(alb,vec3(0.92,0.9,0.85),wax*0.13*smoothstep(0.35,0.8,wn)); wet*=1.0-0.45*wax*wn;
      for(int i=0;i<6;i++){ vec3 d=uOB[i].xyz-uOA[i].xyz,q=vL-uOA[i].xyz; float t=clamp(dot(q,d)/dot(d,d),0.0,1.0); q-=d*t; float R=mix(uOA[i].w,uOB[i].w,t); ao*=1.0-0.85*max(0.0,-dot(q,N)/length(q))*min(1.0,R*R/dot(q,q)); } } }
  vec3 c=lit(alb,n,v,ao,gloss,wet,glow); c+=vec3(0.05,0.35,0.42)*uBio*smoothstep(0.1,-0.9,n.y)*0.5; c=applyFog(c,vP); if(uGhost>0.0) c=mix(mix(uDeep,uWater,0.8),c*1.8,0.75); gl_FragColor=vec4(c,uGhost>0.0?uGhost:1.0); }`;

// ===================================================================== POSES
// One pose = these numbers. Lengths in metres, angles in rad, hands in arm
// lengths from their shoulder, in body space (x nose, y up, z toward the wave).
//   hx hy hz  hips over the middle of the stance      py pp pr  pelvis yaw / tip forward / roll
//   sf ss st  spine flex / side bend / twist (+ opens toward the nose)
//   lx.. rx.. front and back hand                     le re  elbow lift 0 down .. 1 out
//   lw rw     wrist (+ cocked up)   lc rc  finger curl   kf kb  knees in(-) / out(+)
//   bh        back heel lift        by bp br  board tweak under the feet: yaw, nose up, roll
const KEYS = 'hx hy hz py pp pr sf ss st lx ly lz rx ry rz le re lw rw lc rc kf kb bh by bp br'.split(' ');
const K = Object.fromEntries(KEYS.map((k, i) => [k, i])), NK = KEYS.length;
const TRIM = { hx: -0.055, hy: 0.735, hz: -0.07, py: 0.34, pp: 0.25, pr: 0.05, sf: 0.28, ss: -0.06, st: 0.4, lx: 0.7, ly: -0.42, lz: 0.32, rx: -0.6, ry: -0.6, rz: 0.22, le: 0.25, re: 0.3, lw: 0.25, rw: 0.2, lc: 0.35, rc: 0.4, kf: 0, kb: -0.15, bh: 0, by: 0, bp: 0, br: 0 };
const pose = (o) => Float32Array.from(KEYS, (k) => o[k] ?? TRIM[k]);
const POSE = {
  trim: pose({}),
  coil: pose({ hx: -0.03, hy: 0.42, hz: -0.18, pp: 0.62, sf: 0.6, st: 0.3, lx: 0.66, ly: -0.42, lz: 0.45, rx: -0.62, ry: -0.2, rz: 0.12, re: 0.6, kb: -0.3 }),
  drop: pose({ hx: 0.07, hy: 0.62, hz: -0.1, pp: 0.36, sf: 0.26, st: 0.35, lx: 0.8, ly: 0.12, lz: 0.35, rx: -0.72, ry: 0.3, rz: 0.12, le: 0.5, re: 0.6, lw: 0.4, rw: 0.4, lc: 0.15, rc: 0.15 }),
  bottom: pose({ hx: 0.02, hy: 0.5, hz: -0.03, py: 0.45, pp: 0.2, sf: 0.14, ss: 0.12, st: 0.5, lx: 0.86, ly: 0.34, lz: 0.2, rx: -0.3, ry: -0.72, rz: 0.55, le: 0.35, lw: 0.2, rw: 0.3, lc: 0.05, rc: 0.1, kb: -0.4, bh: 0.2 }),
  climb: pose({ hx: 0.09, hy: 0.68, hz: 0.0, py: 0.42, pp: 0.3, pr: -0.12, sf: 0.2, ss: -0.2, st: 0.42, lx: 0.84, ly: 0.34, lz: 0.36, rx: -0.82, ry: -0.34, rz: 0.1, le: 0.4, re: 0.45, lc: 0.12, rc: 0.2 }),
  snap: pose({ hx: 0.08, hy: 0.62, hz: -0.02, py: 0.7, pp: 0.3, sf: 0.3, ss: 0.12, st: 0.95, lx: 0.3, ly: -0.05, lz: -0.75, rx: 0.12, ry: 0.42, rz: 0.72, le: 0.6, re: 0.8, lw: 0.3, rw: 0.5, lc: 0.1, rc: 0.1, kb: -0.1, bp: 0.1 }),
  cutback: pose({ hx: 0.02, hy: 0.58, hz: -0.07, py: 0.55, pp: 0.34, sf: 0.32, ss: 0.1, st: 0.8, lx: 0.42, ly: 0.0, lz: -0.72, rx: -0.3, ry: 0.3, rz: 0.68, le: 0.5, re: 0.7, lw: 0.35, rw: 0.35, lc: 0.1, rc: 0.15, kb: -0.1 }),
  floater: pose({ hx: 0.05, hy: 0.64, hz: -0.08, pp: 0.32, sf: 0.28, st: 0.3, lx: 0.8, ly: 0.3, lz: 0.28, rx: -0.8, ry: 0.38, rz: 0.12, le: 0.6, re: 0.6, lw: 0.4, rw: 0.4, lc: 0.1, rc: 0.1 }),
  tube: pose({ hx: 0.04, hy: 0.38, hz: -0.15, py: 0.55, pp: 0.72, sf: 0.68, st: 0.35, lx: 0.86, ly: -0.05, lz: 0.22, rx: -0.45, ry: 0.0, rz: 0.75, le: 0.4, re: 0.4, lw: 0.3, rw: 0.3, lc: 0.1, rc: 0.1, kb: -0.55, bh: 0.4 }),
  pop: pose({ hx: 0.02, hy: 0.78, hz: -0.02, pp: 0.12, sf: 0.04, st: 0.3, lx: 0.72, ly: 0.52, lz: 0.3, rx: -0.68, ry: 0.62, rz: 0.12, le: 0.6, re: 0.6, lw: 0.4, rw: 0.4, lc: 0.15, rc: 0.15 }),
  air: pose({ hx: 0, hy: 0.47, hz: -0.12, pp: 0.42, sf: 0.42, st: 0.35, lx: 0.76, ly: 0.18, lz: 0.4, rx: -0.68, ry: 0.42, rz: 0.12, le: 0.5, re: 0.6, lw: 0.3, rw: 0.4, lc: 0.2, rc: 0.2, kb: -0.3 }),
  reach: pose({ hx: 0, hy: 0.76, hz: -0.06, pp: 0.26, sf: 0.24, st: 0.35, lx: 0.78, ly: 0.12, lz: 0.4, rx: -0.74, ry: 0.22, rz: 0.2, le: 0.5, re: 0.5, lw: 0.4, rw: 0.4, lc: 0.1, rc: 0.1 }),
  absorb: pose({ hx: 0.0, hy: 0.36, hz: -0.17, pp: 0.6, sf: 0.5, st: 0.3, lx: 0.78, ly: -0.12, lz: 0.42, rx: -0.74, ry: 0.05, rz: 0.3, le: 0.5, re: 0.6, lw: 0.5, rw: 0.5, lc: 0.1, rc: 0.1, kb: -0.3 }),
  // Riding the other way he has his back to the wave: hips open to the nose, the front arm leads over the
  // heel side and he looks down the line over his front shoulder.
  btrim: pose({ hx: -0.03, hy: 0.715, hz: -0.05, py: 0.62, pp: 0.22, pr: 0.03, sf: 0.24, ss: 0.02, st: 0.62, lx: 0.78, ly: -0.26, lz: 0.02, rx: -0.5, ry: -0.5, rz: 0.46, le: 0.35, re: 0.35, kb: -0.3 }),
  bbottom: pose({ hx: 0.03, hy: 0.47, hz: -0.12, py: 0.7, pp: 0.42, sf: 0.3, ss: 0.05, st: 0.78, lx: 0.72, ly: 0.32, lz: -0.34, rx: -0.42, ry: -0.42, rz: 0.62, le: 0.5, re: 0.35, lw: 0.25, rw: 0.3, lc: 0.08, rc: 0.15, kb: -0.55, bh: 0.25 }),
  bclimb: pose({ hx: 0.1, hy: 0.66, hz: -0.02, py: 0.66, pp: 0.26, pr: 0.06, sf: 0.18, ss: 0.1, st: 0.66, lx: 0.86, ly: 0.36, lz: -0.12, rx: -0.62, ry: -0.3, rz: 0.5, le: 0.45, re: 0.4, lc: 0.12, rc: 0.2, kb: -0.3 }),
  bsnap: pose({ hx: 0.08, hy: 0.52, hz: -0.06, py: 0.16, pp: 0.52, pr: -0.06, sf: 0.46, ss: -0.1, st: -0.12, lx: 0.5, ly: -0.12, lz: 0.78, rx: -0.74, ry: 0.5, rz: -0.12, le: 0.5, re: 0.75, lw: 0.35, rw: 0.45, lc: 0.1, rc: 0.1, kb: -0.35, bh: 0.2, bp: 0.1 }),
  bcut: pose({ hx: 0.02, hy: 0.53, hz: -0.05, py: 0.22, pp: 0.36, sf: 0.3, ss: 0.08, st: 0.02, lx: 0.6, ly: 0.12, lz: 0.66, rx: -0.72, ry: 0.22, rz: 0.2, le: 0.45, re: 0.6, lw: 0.3, rw: 0.35, lc: 0.1, rc: 0.15, kb: -0.35, bh: 0.2 }),
  btube: pose({ hx: 0.03, hy: 0.36, hz: -0.1, py: 0.62, pp: 0.62, sf: 0.5, ss: 0.1, st: 0.42, lx: 0.9, ly: 0.06, lz: 0.02, rx: -0.2, ry: -0.8, rz: 0.5, le: 0.45, re: 0.2, lw: 0.35, lc: 0.08, rc: 0.3, kb: -0.85, bh: 0.55 }),
  // out in the open: tall and loose, arms low, just going somewhere
  cruise: pose({ hx: -0.045, hy: 0.775, hz: -0.045, py: 0.52, pp: 0.13, pr: 0.04, sf: 0.17, ss: -0.04, st: 0.46, lx: 0.5, ly: -0.68, lz: 0.26, rx: -0.46, ry: -0.76, rz: 0.12, le: 0.22, re: 0.26, kb: -0.12 }),
  // a long toe side carve: laid over with the hips inside the turn, the back straight
  carve: pose({ hx: 0.0, hy: 0.52, hz: 0.05, py: 0.42, pp: 0.06, sf: 0.08, ss: 0.12, st: 0.42, lx: 0.86, ly: 0.36, lz: 0.16, rx: -0.3, ry: -0.72, rz: 0.55, le: 0.35, lw: 0.2, rw: 0.3, lc: 0.05, rc: 0.1, kb: -0.4, bh: 0.2 }),
  // and on the heels: sitting back against the turn, chest open to where it leads, the front arm showing the way
  heel: pose({ hx: 0.0, hy: 0.63, hz: -0.05, py: 0.62, pp: 0.2, sf: 0.2, ss: 0.02, st: 0.78, lx: 0.62, ly: -0.16, lz: -0.5, rx: -0.2, ry: -0.36, rz: 0.72, le: 0.4, re: 0.45, lw: 0.25, rw: 0.3, lc: 0.1, rc: 0.15, kb: -0.15 }),
  // grabs: Indy, Method, Mute, Stalefish. The grabbing hand is pinned to the rail.
  grab0: pose({ hx: -0.05, hy: 0.38, hz: -0.14, py: 0.2, pp: 0.7, sf: 0.6, ss: 0.22, st: 0.1, lx: 0.72, ly: 0.6, lz: -0.1, le: 0.7, lw: 0.5, lc: 0.1, kf: 0.25, kb: -0.1, br: 0.12, by: 0.1 }),
  grab1: pose({ hx: 0.0, hy: 0.36, hz: 0.27, py: 0.3, pp: -0.05, sf: -0.36, ss: -0.36, st: 0.35, rx: -0.6, ry: 0.68, rz: 0.2, re: 0.7, rw: 0.5, rc: 0.1, kf: -0.1, kb: -0.15, br: 0.95, by: -0.15, bp: 0.1 }),
  grab2: pose({ hx: 0.02, hy: 0.39, hz: -0.14, py: 0.1, pp: 0.74, sf: 0.66, ss: -0.16, st: -0.05, rx: -0.75, ry: 0.55, rz: -0.05, re: 0.7, rw: 0.5, rc: 0.1, kf: 0.3, kb: 0.1, br: 0.1, by: -0.12 }),
  grab3: pose({ hx: 0.0, hy: 0.36, hz: -0.02, py: -0.1, pp: 0.3, sf: 0.3, ss: 0.5, st: -0.4, lx: 0.82, ly: 0.42, lz: 0.25, le: 0.6, lw: 0.5, lc: 0.1, kf: 0.1, kb: -0.45, br: 0.4, by: 0.16, bp: 0.08 }),
  loose: pose({ hx: 0, hy: 0.6, hz: 0, py: 0, pp: 0.3, sf: 0.5, st: 0, lx: 0.55, ly: 0.35, lz: 0.55, rx: -0.6, ry: 0.4, rz: 0.4, le: 0.6, re: 0.6, lc: 0.4, rc: 0.4 }),
  popup: pose({ hx: 0, hy: 0.4, hz: -0.16, pp: 0.75, sf: 0.6, st: 0.3, lx: 0.45, ly: -0.75, lz: 0.35, rx: -0.45, ry: -0.75, rz: 0.35 }),
};
const mix = (T, p, w) => { if (w > 0.001) { w = Math.min(w, 1); for (let i = 0; i < NK; i++) T[i] += (p[i] - T[i]) * w; } };
const to = (T, w, name, v) => { const i = K[name]; T[i] += (v - T[i]) * w; };
const FLOURISH = [1.7, 1.9, 3.2];                         // seconds: hair, wave, arm float
// Where each grab holds the board (board space x, z) and with which hand.
const GRAB = [{ hand: 1, x: -0.2, z: 1 }, { hand: 0, x: -0.1, z: -1 }, { hand: 0, x: -0.12, z: 1 }, { hand: 1, x: -0.36, z: -1 }];
// spring speed and damping ratio per number: shoulders lead, hips follow
const SPR = (() => { const k = new Float32Array(NK).fill(130), z = new Float32Array(NK).fill(0.8), set = (names, a, b) => names.split(' ').forEach((n) => { k[K[n]] = a; z[K[n]] = b; }); set('st', 190, 0.62); set('sf ss', 150, 0.68); set('py', 120, 0.72); set('pp pr', 130, 0.72); set('hy', 230, 0.6); set('hx hz', 130, 0.7); set('lx ly lz rx ry rz', 210, 0.85); set('by bp br', 150, 0.6); return { k, c: k.map((v, i) => 2 * z[i] * Math.sqrt(v)) }; })();

const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const frame = (a, s) => { const e1 = a.clone().normalize(), e3 = e1.clone().cross(s).normalize(); return [e1, e3.clone().cross(e1), e3]; };
const RB = new Array(NB); // rest frames of the limb bones: axis, bend side
for (const k of [0, ARM]) { const a = k ? mir(AX) : AX; RB[UA + k] = RB[FA + k] = frame(a, new V3(0, 0, -1)); }
for (const k of [0, LEG]) { RB[TH + k] = frame(J[SH + k].clone().sub(J[TH + k]), Z); RB[SH + k] = frame(J[FO + k].clone().sub(J[SH + k]), Z); }

export class Surfer {
  constructor(game) {
    this.game = game; this.boards = BOARDS; this.board = 0; this.t = 0; this.rand = rng(11);
    // --- shared state other modules may read
    this.hand = { p: { x: 0, y: 0, z: 0 }, drag: 0, x: 0, u: 0 };   // hand trailing in the water: world point, 0..1, wave coordinates
    // --- pose numbers and their springs
    this.P = POSE.trim.slice(); this.v = new Float32Array(NK); this.T = POSE.trim.slice(); this.S = new Quat(); this.org = new V3(); this.off = new V3(); this.pp = new V3();
    this.h = [0, 1].map(() => ({ p: new V3(), v: new V3(), c: new V3(), tgt: new V3(), palmT: new V3(), last: new V3(), w: 0, want: 0, grip: 0, live: false })); // hands: sprung position, contact point, contact weight
    this.hair = new V3(); this.hairV = new V3(); this.hl = new V3(); this.hw = new V3(); this.idle = { t: 0, kind: -1, next: 7, w: 0, a: 0 }; this.smp = Wave.newSample(); this.warm = 0;
    this.O = J.map((j) => j.clone()); this.Q = J.map(() => new Quat()); this.elev = [new V3(), new V3()]; // bones: position and rotation from rest
    this._reset();
    this._build(game); this.setBoard(0);
    const b = game.bus, kick = (k, a) => { this.v[K[k]] += a; };
    b.on('pump', (e) => { kick('hy', 1.5 * e.charge); kick('ly', 5 * e.charge); kick('ry', 6 * e.charge); });
    b.on('snap', (e) => { kick('st', 3 + 5 * e.power); kick('rz', 4 * e.power); kick('ry', 3 * e.power); });
    b.on('launch', () => { kick('hy', 2.2); kick('ly', 6); kick('ry', 7); });
    b.on('land', (e) => { this.fell = smooth(0.0, 1.5, e.peak + 0.12 * Math.max(0, e.impact || 0)); const i = Math.min(1, 0.35 + e.peak * 0.12) * (0.4 + 0.6 * this.fell); kick('hy', -3.4 * i); kick('sf', 2.6 * i); this.h[0].v.y -= 2.2 * i; this.h[1].v.y -= 2.2 * i; });
  }
  _build(game) {
    const high = game.quality.high, arr = (n) => Array.from({ length: n }, () => new THREE.Vector4());
    this.uB = arr(NB * 3); this.uPA = arr(NB); this.uPB = arr(NB); this.uOA = arr(6); this.uOB = arr(6);
    const bodyU = { ...ENV.u, uB: { value: this.uB }, uPA: { value: this.uPA }, uPB: { value: this.uPB }, uHair: { value: this.hair }, uWind: { value: new V3() }, uClock: { value: 0 }, uGhost: { value: 0 },
      uSkin: { value: lin('#c4845a') }, uSuitA: { value: lin('#e8472a') }, uSuitB: { value: lin('#f2a93b') }, uSuitC: { value: lin('#f8ead0') }, uSuitD: { value: lin('#17303f') }, uHairA: { value: lin('#2e1a10') }, uHairB: { value: lin('#b87a3e') } };
    const boardU = { ...ENV.u, uA: { value: lin('#fff') }, uBc: { value: lin('#fff') }, uC: { value: lin('#fff') }, uD: { value: lin('#fff') }, uFin: { value: lin('#fff') }, uKind: { value: 0 }, uGhost: { value: 0 }, uOA: { value: this.uOA }, uOB: { value: this.uOB } };
    this.u = bodyU; this.bu = boardU;
    const mat = (U, vs, fs, side) => new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs, side });
    const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; game.scene.add(o); return o; };
    const bg = buildBody(high), hg = buildBoard(high); this.tris = bg.index.count / 3;
    this.body = mesh(bg, mat(bodyU, BODY_VS, BODY_FS, THREE.FrontSide)); this.hull = mesh(hg, mat(boardU, BOARD_VS, BOARD_FS, THREE.DoubleSide));
    // seen through the water while under: the same meshes, drawn only where the sea hides them
    this.ghosts = [[this.body, bodyU, BODY_VS, BODY_FS], [this.hull, boardU, BOARD_VS, BOARD_FS]].map(([o, U, vs, fs]) => { const m = mat({ ...U, uGhost: { value: 0.0001 } }, vs, fs, THREE.FrontSide); m.transparent = true; m.depthWrite = false; m.depthFunc = THREE.GreaterDepth; const k = mesh(o.geometry, m); k.renderOrder = 5; k.matrixAutoUpdate = false; k.src = o; return k; });
  }
  setBoard(i) { const n = BOARDS.length; this.board = ((i % n) + n) % n; const b = BOARDS[this.board], u = this.bu; u.uKind.value = b.kind; u.uA.value.set(b.a); u.uBc.value.set(b.b); u.uC.value.set(b.c); u.uD.value.set(b.d); u.uFin.value.set(b.fin); return b; }

  // every spring at rest, in trim
  _reset() {
    this.P.set(POSE.trim); this.v.fill(0); this.first = true; this.S.identity(); this.off.set(0, 0, 0); this.hair.set(0, 0, 0); this.hairV.set(0, 0, 0); this.hw.set(0, 0, 0);
    this.roll = this.rollV = this.pitch = this.pitchV = this.bRoll = this.bRollV = this.bPitch = this.lift = this.ly = this.lyV = this.lp = this.lpV = this.loose = this.tuck = this.clear = this.idle.w = this.syV = 0; this.sy = 1e9; this.fell = 1;
    for (const h of this.h) { h.v.set(0, 0, 0); h.w = h.want = 0; h.live = false; } for (const e of this.elev) e.set(0, 0, 0);
  }
  update(dt) {
    dt = Math.max(0, dt); if (!(dt > 0) && !this.first) return; this._place(dt); this._act(dt); this._solve(dt);
    if (!Number.isFinite(this.O[HEA].x + this.O[HA].x + this.O[HA + ARM].x + this.O[FO].x + this.hair.x + this.roll)) this._reset(); // springs never forget a NaN: start them afresh instead of vanishing
  }

  // --------------------------------------------------------------- where he is
  // Board and body orientation from the rider state. The body leans to stay
  // balanced against the g-force it feels, the board rolls only part of the way.
  _place(dt) {
    const r = this.game.rider, w = this.game.wave, s = this.smp, air = r.mode === 'air', under = r.mode === 'under', first = this.first; this.t += dt; this.first = false;
    w.sample(r.x, r.u, s, r.k);
    if (under) M4.makeBasis(a1.set(r.side, 0, 0), a2.set(0, 1, 0), a3.set(0, 0, r.side)); else M4.makeBasis(a1.copy(r.fwd), a2.copy(r.up), a3.copy(r.right));
    this.S.slerp(q1.setFromRotationMatrix(M4), first ? 1 : 1 - Math.exp(-dt * (under ? 4 : 32)));
    // physics may snap the position on touch down: absorb jumps into an offset that melts away
    const p = r.p, o = this.off; if (!first) { a1.set(p.x - this.pp.x - r.vel.x * dt, p.y - this.pp.y - r.vel.y * dt, p.z - this.pp.z - r.vel.z * dt); if (a1.lengthSq() > 0.006 && !under) o.sub(a1).clampLength(0, 1.4); o.multiplyScalar(Math.exp(-13 * dt)); }
    this.pp.copy(p); this.org.set(p.x + o.x, p.y + o.y, p.z + o.z);
    const up = a2.copy(Y).applyQuaternion(this.S), fwd = a1.copy(X).applyQuaternion(this.S), right = a3.copy(Z).applyQuaternion(this.S);

    // the wave face is curved, the board is not: bridge the hollow, tip with it
    let lift = 0, tip = 0; if (r.mode === 'ride') { const n = this._water(0.62, 0, t1).add(o).dot(up), t = this._water(-0.66, 0, t2).add(o).dot(up); lift = Math.max(-0.02, 0.5 * (n + t)) * 0.6; tip = clamp((n - t) / 1.28, -0.35, 0.35) * 0.75; }
    this.lift = damp(this.lift, clamp(lift, -0.03, 0.22), 20, dt); this.bPitch = damp(this.bPitch, tip + (r.mode === 'ride' ? 0.025 + 0.05 * Math.abs(r.lean) + 0.07 * sat(-r.carve / 2.5) : 0), 14, dt);

    // balance: stand along (gravity + turn) in the plane across the board
    let roll = 0, pitch = 0; if (r.mode === 'ride') { const g = Math.max(0.6, fin(r.load, 1)); const side = lerp(r.omega * r.speed / 9.8, r.carve, 0.4) + 1.15 * right.y; roll = soft(Math.atan2(side, g), side > 0 ? 1.2 : 0.85); const lim = Math.atan2(right.y, up.y) - 1.12; if (roll < lim) roll = lerp(roll, lim, 0.8); else if (roll > lim + 2.24) roll = lerp(roll, lim + 2.24, 0.8); pitch = -soft(Math.atan2(0.6 * fwd.y, g) + 0.3 * Math.atan2(fwd.y, Math.max(0.4, up.y)), 0.6); }
    else if (air) { const a = 0.55 * smooth(0, 0.25, r.airT) * Math.max(0, Math.cos(r.flip)) * (1 - 0.35 * r.grab); roll = a * soft(Math.atan2(right.y, Math.max(0.25, up.y)), 1.1); pitch = -a * soft(Math.atan2(fwd.y, Math.max(0.25, up.y)), 1.1); } // stay upright over a banked board
    if (first) this.roll = roll; this._spring('roll', 'rollV', roll, 210, 0.7, dt); this._spring('pitch', 'pitchV', pitch, 110, 0.8, dt); this._spring('bRoll', 'bRollV', r.mode === 'ride' ? 0.24 * roll + 0.48 * r.lean : 0, 170, 0.7, dt);

    const T = r.underT; this.loose = under ? smooth(0, 0.22, T) * (1 - smooth(1.4, 1.95, T)) : damp(this.loose, 0, 14, dt); this.tuck = air ? smooth(0, 0.3, r.airT) * smooth(0.06, 0.4, r.airEta) * sat(fin(r.compress, 0.25)) : damp(this.tuck, 0, 18, dt);
    const yaw = -(r.spin + r.revert), P = this.P;
    // in the air everything turns about the hips, not the board
    const spin = q2.setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(Z, r.flip)); bodyO.copy(Y).applyQuaternion(spin).multiplyScalar(-0.55).add(t1.set(0, 0.55, 0)).applyQuaternion(this.S).addScaledVector(up, this.lift - 0.012 + 0.24 * this.tuck);
    boardQ.copy(this.S).multiply(q1.setFromAxisAngle(X, this.bRoll)).multiply(q1.setFromAxisAngle(Z, this.bPitch)).multiply(spin);
    bodyQ.copy(this.S).multiply(q1.setFromAxisAngle(X, this.roll)).multiply(q1.setFromAxisAngle(Z, this.pitch)).multiply(spin);
    armQ.copy(this.S).multiply(q1.setFromAxisAngle(X, this.roll * 0.45)).multiply(q1.setFromAxisAngle(Z, this.pitch * 0.5)).multiply(spin); // arms seek the horizon
    const dy = deckY(FEET.mid); bodyO.add(t1.set(FEET.mid, dy, 0).applyQuaternion(boardQ));
    boardQ.multiply(q1.setFromEuler(eu.set(P[K.br], P[K.by], P[K.bp], 'YZX')));
    boardP.copy(bodyO).sub(t1.set(FEET.mid, dy, 0).applyQuaternion(boardQ));
    if (this.loose > 0.001) this._tumble(T, dt);
    this.hull.position.copy(this.org).add(boardP); this.hull.quaternion.copy(boardQ); this.body.position.copy(this.org);
  }
  // damped spring on this[k], in small steps so slow frames stay stable
  _spring(k, kv, target, stiff, zeta, dt) { const n = steps(dt), h = dt / n, c = 2 * zeta * Math.sqrt(stiff); for (let i = 0; i < n; i++) { this[kv] += (stiff * (target - this[k]) - c * this[kv]) * h; this[k] += this[kv] * h; } }
  // a dunk: body and board drift apart just under the surface, then find each other
  _tumble(T, dt) {
    const L = this.loose, r = this.game.rider, sy = this.smp.p.y - this.org.y, dep = Math.sin(sat(T / 2.1) * PI) ** 0.7, a = r.mode === 'under' ? T : 2.1, d = r.wipeSpin > 0 ? 1 : -1;
    bodyO.y = lerp(bodyO.y, sy - 0.42 * dep, L); q1.setFromEuler(eu.set(0.9 + 0.5 * Math.sin(a * 2.1), d * a * 1.7, 0.5 * Math.sin(a * 1.6 + 1), 'YXZ')); bodyQ.slerp(q1, L); armQ.copy(bodyQ);
    boardP.x += r.side * L * 0.55 * smooth(0, 0.9, a); boardP.z -= L * 0.75 * smooth(0, 0.7, a); boardP.y = lerp(boardP.y, sy - 0.05 + 0.05 * Math.sin(a * 5), L);
    q1.setFromEuler(eu.set(d * 1.1 * Math.sin(a * 2.4), d * 0.7 * Math.sin(a * 1.9), 0.35 * Math.sin(a * 3.1 + 0.6), 'YZX')); boardQ.slerp(q1, L);
  }

  // --------------------------------------------------------------- what he does
  // Layer poses by what the board is doing, then let the springs act it out.
  _act(dt) {
    const r = this.game.rider, c = this.game.controls, P = this.P, V = this.v, T = this.T;
    const steer = clamp(c?.steer || 0, -1, 1), cv = r.carve, S = r.side, th = r.th, comp = clamp(fin(r.compress, 0.25), -0.1, 1.2), H = this.h; H[0].want = H[1].want = H[0].grip = H[1].grip = 0;
    let look = 0, lookUp = 0, down = 0.35; T.set(POSE.trim);
    if (r.mode === 'ride') {
      // W: riding a wave, or out in the open? front: facing it, or with his back to it? tw: the turn, + = toward the wave
      const W = smooth(0.12, 0.65, r.pocket), O = 1 - W, front = S > 0, tw = cv * S, back = front ? 0 : W;
      const high = W * smooth(U.MID + 0.5, U.LIP - 0.4, r.u), low = lerp(1, 1 - smooth(U.LOW + 0.3, U.HIGH - 0.3, r.u), W), tube = smooth(0.1, 0.7, r.tube), slope = r.fwd.y;
      const bottom = smooth(0.7, 2.5, tw) * (1 - 0.7 * high) * W, turnBack = smooth(0.6, 2.2, -tw) * W, snap = turnBack * high, cut = Math.max(turnBack * (1 - high), smooth(1.45, 2.1, -th) * W), toe = O * smooth(0.7, 2.5, cv), heel = O * smooth(0.6, 2.2, -cv);
      mix(T, POSE.cruise, O); if (back) mix(T, POSE.btrim, back);
      mix(T, front ? POSE.climb : POSE.bclimb, lerp(smooth(0.2, 0.5, slope), smooth(0.3, 0.8, th), W) * (1 - bottom) * (1 - toe - heel)); mix(T, POSE.drop, lerp(0.7 * smooth(-0.14, -0.4, slope), smooth(0.25, 0.9, -th) * smooth(2.1, 1.4, -th), W) * (1 - toe - heel));
      mix(T, front ? POSE.bottom : POSE.bbottom, bottom); mix(T, POSE.carve, toe); mix(T, POSE.heel, heel); mix(T, front ? POSE.cutback : POSE.bcut, cut * 0.95); mix(T, front ? POSE.snap : POSE.bsnap, snap);
      mix(T, POSE.floater, smooth(0.05, 0.4, r.floatT || 0) * (1 - turnBack)); mix(T, front ? POSE.tube : POSE.btube, tube);
      // shoulders wind the other way just before a top turn, and lead every other turn
      T[K.st] += -0.28 * steer * (1 - tube) - S * 0.35 * high * smooth(0.4, 0.9, th) * sat(1 - turnBack * 2); T[K.py] += -0.12 * steer;
      T[K.pp] += (this.roll < 0 ? -0.42 : -0.3) * this.roll; T[K.sf] += this.roll < 0 ? -0.2 * this.roll : -0.12 * this.roll;
      const deep = Math.max(bottom, toe, 0.6 * heel, back * cut), cr = sat((comp - 0.24) / 0.7) * (1 - 0.6 * tube); if (cr > 0) { const q = POSE.coil; for (const k of COILED) T[k] += (q[k] - T[k]) * cr * (k === K.pp || k === K.sf ? 1 - 0.8 * deep : 1); for (const k of ARMS) T[k] += (q[k] - T[k]) * cr * 0.45 * (1 - deep); } T[K.hy] += 0.09 * sat(0.22 - comp) * 3;
      const ab = smooth(0.42, 0.06, r.sinceLand) * (r.t > 1 ? this.fell : 0); mix(T, POSE.absorb, ab);
      // the board follows every lump of water, the hips do not: knees come up over a crest and reach down behind it
      if (!(Math.abs(r.p.y - this.sy) < 3)) { this.sy = r.p.y; this.syV = 0; } this._spring('sy', 'syV', r.p.y, 26, 1.0, dt); const lump = r.p.y - this.sy - this.syV * 0.27; T[K.hy] -= clamp(lump * 0.8, -0.07, 0.2) * (1 - 0.5 * W) * (1 - ab);
      // landed backwards: shoulders already face down the line while the board slides round
      T[K.st] += clamp(r.revert * 0.32, -0.8, 0.8);
      look = clamp(steer * 0.6 + r.omega * 0.2, -1.2, 1.1) * (1 - tube) - S * 0.7 * cut * (1 - high); lookUp = 0.12 * bottom; down = 0.55 * (1 - cut) * (S > 0 || O > 0.5 ? 1 : -1) * W + 0.35 * tube * S;
      // hands on the water: low in a toe side turn, along the wall in the tube; with the wave behind him he holds the rail instead
      const lowEnough = smooth(0.25, 0.6, this.roll) * Math.max(front ? bottom : cut * 0.8, toe) * low, dw = Math.max(lowEnough, front ? tube : 0); if (dw > 0.02) { const h = H[1], tb = front ? tube : 0, wob = 0.03 * noise1(this.t * 5); this._water(lerp(-0.12, -0.34, tb), lerp(0.92, 0.98 + wob, tb), h.tgt); h.want = dw; a2.copy(this.smp.n); h.tgt.addScaledVector(a2, 0.065); h.palmT.copy(a2).negate(); this.hand.x = this.hand._x; this.hand.u = this.hand._u; }
      if (!front && tube > 0.02) this._hold(H[1], -0.02, 1, tube);
    } else if (r.mode === 'air') {
      const a = r.airT, e = r.airEta, g = r.grab, sp = clamp(r.spinV || 0, -8, 8), near = smooth(0.55, 0.2, e);
      mix(T, POSE.pop, 1); mix(T, POSE.air, smooth(0.1, 0.42, a)); { const w = smooth(0.3, 0.8, a), q = this.t * 5.2; T[K.lx] += 0.10 * w * Math.cos(q); T[K.ly] += 0.17 * w * Math.sin(q); T[K.rx] += 0.10 * w * Math.cos(q + 2.2); T[K.ry] += 0.19 * w * Math.sin(q + 2.2); T[K.hy] += 0.05 * w * Math.sin(this.t * 3.1); T[K.hx] += 0.04 * w * Math.sin(this.t * 2.3); T[K.ss] += 0.09 * w * Math.sin(q * 0.5); } // small circles for balance
      mix(T, POSE.reach, near * (1 - 0.7 * g));
      const gp = GRABP[r.grabKind] || POSE.air; mix(T, gp, smooth(0.0, 0.75, g)); T[K.hy] = lerp(T[K.hy], Math.min(T[K.hy], 0.42), 0.5 * smooth(0.45, 0.9, comp) * (1 - near));
      T[K.st] -= clamp(sp * 0.09, -0.6, 0.6) * (1 - near * 0.6); T[K.ss] += clamp(sp * 0.02, -0.15, 0.15); const wrap = smooth(2, 6, Math.abs(sp)) * (1 - g); T[K.lx] *= 1 - 0.4 * wrap; T[K.rx] *= 1 - 0.4 * wrap; // pull in to spin faster
      const fl = sat(Math.abs(r.flipV || 0) / 4); T[K.sf] += 0.25 * fl * Math.sign(-(r.flipV || 0)); look = -clamp(sp * 0.25, -1.1, 1.1) * smooth(0.3, 0.6, e); down = 0;
      if (g > 0.03) { const G = GRAB[r.grabKind] || GRAB[0]; this._hold(H[G.hand], G.x, G.z, smooth(0.05, 0.7, g)); }
    } else {
      const u = r.underT, back = smooth(1.35, 1.8, u); mix(T, POSE.loose, 1); T[K.lx] += 0.25 * Math.sin(u * 4.1); T[K.ly] += 0.35 * Math.sin(u * 3.2 + 1); T[K.rx] += 0.25 * Math.sin(u * 3.7 + 2); T[K.ry] += 0.35 * Math.sin(u * 2.9); T[K.sf] += 0.25 * Math.sin(u * 2.6); mix(T, POSE.popup, back); down = 0.3;
    }
    if (r.mode === 'ride') this._flourish(dt, r, T, H); else this.idle.w = damp(this.idle.w, 0, 10, dt);
    // life: breath, drifting hands, legs soaking up chop
    const t = this.t, sp = smooth(8, 18, r.speed) * (r.mode === 'ride' ? 1 : 0); T[K.sf] += 0.018 * Math.sin(t * 1.9); T[K.ly] += 0.07 * noise1(t * 0.9); T[K.lz] += 0.06 * noise1(t * 0.7 + 40); T[K.ry] += 0.08 * noise1(t * 0.8 + 80); T[K.rx] += 0.06 * noise1(t * 0.6 + 120); T[K.hy] += 0.012 * sp * noise1(t * 7.3); T[K.hx] += 0.012 * noise1(t * 1.1 + 9);
    if (r.mode === 'ride' && r.tube > 0.2) { const w = r.tube; T[K.hy] += w * 0.035 * noise1(t * 1.3 + 3); T[K.hx] += w * 0.05 * noise1(t * 0.8 + 17); T[K.ly] += w * 0.16 * noise1(t * 0.9 + 31); T[K.lz] += w * 0.14 * noise1(t * 1.1 + 57); T[K.st] += w * 0.14 * noise1(t * 0.7 + 71); T[K.sf] += w * 0.08 * noise1(t * 1.2 + 90); } // never frozen in the tube
    const n = steps(dt), h = dt / n, k = SPR.k, d = SPR.c; for (let j = 0; j < n; j++) for (let i = 0; i < NK; i++) { V[i] += (k[i] * (T[i] - P[i]) - d[i] * V[i]) * h; P[i] += V[i] * h; } P[K.hy] = clamp(P[K.hy], 0.3, 0.84);
    this._gaze(dt, r, look, lookUp, down);
  }
  // a hand round the rail of the board, x metres from its middle, on side z
  _hold(h, x, z, w) { const s = sat((x - BOARD.tail) / BOARD.L); h.want = w; h.grip = 1; h.tgt.set(x, rocker(s) + 0.035, z * (halfWidth(s) + 0.035)).applyQuaternion(boardQ).add(boardP); h.palmT.set(0, -0.35, -z).normalize().applyQuaternion(boardQ); }
  // Now and then, when nothing is happening: hair out of the eyes, a lazy wave, arms floating.
  _flourish(dt, r, T, H) {
    const I = this.idle, calm = Math.abs(r.carve) < 0.7 && r.tube < 0.05 && (r.pocket < 0.3 || Math.abs(r.th) < 0.55) && !r.holding && r.sinceLand > 1.5; I.t = calm ? I.t + dt : Math.min(I.t, 2);
    if (I.kind < 0 && calm && I.t > I.next) { I.kind = Math.floor(this.rand() * 3); I.a = 0; I.t = 0; I.next = 7 + 9 * this.rand(); } if (I.kind < 0) { I.w = damp(I.w, 0, 6, dt); return; }
    I.a += dt; const len = FLOURISH[I.kind]; if (!calm || I.a > len) { I.kind = -1; return; } I.w = damp(I.w, 1, 6, dt); const w = I.w * smooth(0, 0.3, I.a) * smooth(len, len - 0.4, I.a);
    if (I.kind === 0) { const s = smooth(0.35, 1.25, I.a), h = H[1]; h.want = w; h.tgt.set(-0.125, 0.155 - 0.05 * s, 0.075 - 0.2 * s).applyQuaternion(this.Q[HEA]).add(this.O[HEA]); h.palmT.set(0.9, -0.3, -0.2).applyQuaternion(this.Q[HEA]); to(T, w, 're', 1.1); to(T, w, 'rc', 0.3); to(T, w, 'ss', 0.08); }
    else if (I.kind === 1) { to(T, w, 'rx', -0.35); to(T, w, 'ry', 0.55); to(T, w, 'rz', 0.35); to(T, w, 're', 0.35); to(T, w, 'rw', 0.15); to(T, w, 'rc', 0.12); T[K.rx] += 0.13 * w * Math.sin(I.a * 9); }
    else { to(T, w, 'lx', 0.88); to(T, w, 'ly', 0.12 + 0.16 * Math.sin(I.a * 3)); to(T, w, 'lz', 0.3); to(T, w, 'rx', -0.88); to(T, w, 'ry', 0.12 + 0.16 * Math.sin(I.a * 3 - 1.4)); to(T, w, 'rz', 0.2); to(T, w, 'lc', 0.05); to(T, w, 'rc', 0.05); to(T, w, 'hy', 0.82); }
  }
  // Eyes first. Direction in the world, turned into neck angles.
  _gaze(dt, r, lead, upward, level) {
    if (r.mode === 'air') { a1.set(r.vel.x, Math.min(0.6, r.vel.y) * 0.6 - 0.8, r.vel.z * 0.6).normalize(); a1.y -= 0.35 * smooth(0.9, 0.2, r.airEta); }
    else if (r.mode === 'under') a1.set(0.8 * r.side, 0.5, 0);
    else { const c = Math.cos(lead), s = Math.sin(lead); a1.set(r.fwd.x * c + r.right.x * s + level * 0.9, (r.fwd.y * c + r.right.y * s) * 0.62 - 0.05 + upward, r.fwd.z * c + r.right.z * s); }
    a1.normalize().applyQuaternion(q1.copy(this.Q[CHE]).invert()); let yaw = Math.atan2(a1.x, a1.z); const pitch = Math.asin(clamp(a1.y / (a1.length() || 1), -1, 1)); if (yaw < -1.9) yaw += 2 * PI; if (r.mode === 'air') yaw = lerp(yaw, lead, sat(Math.abs(lead) * 1.2));
    const Y0 = clamp(yaw, -1.25, 1.35), P0 = clamp(pitch, -0.75, 0.7), n = steps(dt), h = dt / n; for (let i = 0; i < n; i++) { this.lyV += (170 * (Y0 - this.ly) - 20 * this.lyV) * h; this.ly += this.lyV * h; this.lpV += (170 * (P0 - this.lp) - 21 * this.lpV) * h; this.lp += this.lpV * h; }
  }

  // ------------------------------------------------------------ how it looks
  _solve(dt) {
    const P = this.P, O = this.O, Q = this.Q, r = this.game.rider, L = this.loose;
    // feet first: they are bolted to the deck, everything else adapts
    for (let i = 0; i < 2; i++) {
      const b = i ? LEG : 0, x = i ? FEET.bx : FEET.fx, yaw = i ? 0.16 : 0.62, lift = i ? P[K.bh] : 0, A = O[FO + b]; Q[FO + b].copy(boardQ).multiply(q1.setFromAxisAngle(Y, yaw)); A.set(0, 0.052, -0.118).applyAxisAngle(X, lift).add(t1.set(0, SOLE - 0.052, 0.118)).applyAxisAngle(Y, yaw).add(t1.set(x, deckY(x) - 0.002, -0.055)).applyQuaternion(boardQ).add(boardP); if (lift > 0.001) Q[FO + b].multiply(q1.setFromAxisAngle(X, lift));
    }
    const hip = O[PEL].set(P[K.hx], P[K.hy] + 0.5 * this.clear, P[K.hz] - 0.75 * this.clear); if (L > 0.001) hip.multiplyScalar(1 - 0.75 * L); hip.applyQuaternion(bodyQ).add(bodyO);
    Q[PEL].copy(bodyQ).multiply(q1.setFromEuler(eu.set(P[K.pp], P[K.py], P[K.pr], 'YXZ')));
    if (L > 0.001) for (let i = 0; i < 2; i++) { const b = i ? LEG : 0, s = i ? -1 : 1, k = this.t * 3.4 + i * 2.4; t1.set(s * 0.2, -0.62 + 0.1 * Math.sin(k), -0.12 + 0.24 * Math.sin(k + 0.7)).applyQuaternion(Q[PEL]).add(hip); O[FO + b].lerp(t1, L); Q[FO + b].slerp(q1.copy(Q[PEL]).multiply(q2.setFromAxisAngle(X, 0.7)), L); }
    // spine: twist mostly high up, bend shared. If a hand has something to hold
    // that is out of reach, the back bends and the hips come along.
    bendQ.identity(); for (let k = 0; ; k++) {
      Q[SPI].copy(Q[PEL]).multiply(q1.setFromEuler(eu.set(P[K.sf] * 0.45, P[K.st] * 0.35, P[K.ss] * 0.45, 'YXZ'))); if (k) Q[SPI].premultiply(q2.identity().slerp(bendQ, 0.5)); this._joint(SPI, PEL);
      Q[CHE].copy(Q[SPI]).multiply(q1.setFromEuler(eu.set(P[K.sf] * 0.55, P[K.st] * 0.65, P[K.ss] * 0.55, 'YXZ'))); if (k) Q[CHE].premultiply(q2.identity().slerp(bendQ, 0.5)); this._joint(CHE, SPI); if (k === 4) break;
      const i = this.h[0].w > this.h[1].w ? 0 : 1, h = this.h[i]; if (h.w < 0.02) break; this._joint(UA + (i ? ARM : 0), CHE); const sh = O[UA + (i ? ARM : 0)]; a1.copy(h.tgt).sub(sh); const over = a1.length() - L_ARM * 0.96; if (over <= 0.002) break;
      a1.normalize(); a2.copy(sh).sub(O[SPI]).cross(a1); if (a2.lengthSq() > 1e-6) bendQ.premultiply(q1.setFromAxisAngle(a2.normalize(), Math.min(over * 1.4, 0.22) * h.w)); hip.addScaledVector(a1, Math.min(over * 0.45, 0.07) * h.w);
    }
    a3.copy(hip); for (let k = 0; k < 3; k++) for (let i = 0; i < 2; i++) { const b = i ? LEG : 0; this._joint(TH + b, PEL); t1.copy(O[FO + b]).sub(O[TH + b]); const over = t1.length() - 0.985 * (L_TH + L_SH); if (over > 0) hip.addScaledVector(t1.normalize(), over); }
    a3.subVectors(hip, a3); O[SPI].add(a3); O[CHE].add(a3); // legs win: the trunk follows any correction
    this._joint(NEC, CHE);
    // head: look, then keep the eyes level
    const hq = Q[HEA].copy(Q[CHE]).multiply(q1.setFromEuler(eu.set(-this.lp, this.ly, 0, 'YXZ'))); a1.copy(Z).applyQuaternion(hq); a2.copy(Y).applyQuaternion(hq); a3.copy(Y).addScaledVector(a1, -a1.y); if (a3.lengthSq() > 0.05) { a3.normalize(); const an = Math.atan2(t1.copy(a2).cross(a3).dot(a1), a2.dot(a3)); hq.premultiply(q1.setFromAxisAngle(a1, clamp(an, -0.6, 0.6) * 0.8 * (1 - L) * (r.mode === 'air' ? 0.5 : 1))); }
    Q[NEC].copy(Q[CHE]).slerp(hq, 0.45); this._joint(HEA, NEC);
    for (let i = 0; i < 2; i++) this._leg(i); this._knees(dt); for (let i = 0; i < 2; i++) this._arm(i, dt);
    this._hair(dt); this._upload();
  }
  _joint(b, parent) { this.O[b].copy(J[b]).sub(J[parent]).applyQuaternion(this.Q[parent]).add(this.O[parent]); }
  // Two-bone solve. Writes the middle joint; out-of-reach targets just straighten the limb.
  _ik(S, T, l1, l2, pole, mid) { t1.copy(T).sub(S); let d = t1.length(); t1.multiplyScalar(1 / (d || 1)); d = clamp(d, Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.995); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); pole.addScaledVector(t1, -pole.dot(t1)).normalize(); T.copy(S).addScaledVector(t1, d); return mid.copy(S).addScaledVector(t1, a).addScaledVector(pole, h); }
  _aim(b, axis, sec) { axis.normalize(); e3.copy(axis).cross(sec).normalize(); e2.copy(e3).cross(axis); M4.makeBasis(axis, e2, e3); const R = RB[b]; M5.makeBasis(R[0], R[1], R[2]).transpose(); return this.Q[b].setFromRotationMatrix(M4.multiply(M5)); }
  _leg(i) {
    const O = this.O, b = i ? LEG : 0, P = this.P; a3.set(0, 0.12, 1).applyAxisAngle(Y, i ? 0.25 - P[K.kb] : 0.45 + P[K.kf]).applyQuaternion(q1.copy(boardQ).slerp(bodyQ, 0.5)); if (this.loose > 0.01) a3.lerp(t1.copy(Z).applyQuaternion(this.Q[PEL]), this.loose);
    this._ik(O[TH + b], O[FO + b], L_TH, L_SH, a3, O[SH + b]); a2.copy(a3); this._aim(TH + b, a1.copy(O[SH + b]).sub(O[TH + b]), a2); this._aim(SH + b, a1.copy(O[FO + b]).sub(O[SH + b]), a2);
  }
  // leaning hard, the knees must skim the water, not sink into it: hips give way
  _knees(dt) {
    let deep = 0; if (this.game.rider.mode === 'ride' && Math.abs(this.roll) > 0.25) for (let i = 0; i < 2; i++) { const k = this.O[SH + (i ? LEG : 0)]; a1.copy(X).applyQuaternion(this.S); a2.copy(Z).applyQuaternion(this.S); a3.copy(Y).applyQuaternion(this.S); this._water(a1.dot(k), a2.dot(k), t1); deep = Math.max(deep, 0.07 - t1.sub(k).dot(a3) * -1); }
    this.clear = clamp(this.clear + (deep > 0 ? deep * 26 : -this.clear * 3) * dt, 0, 0.24);
  }
  _arm(i, dt) {
    const O = this.O, Q = this.Q, P = this.P, b = i ? ARM : 0, s = i ? -1 : 1, H = this.h[i], el = this.elev[i], sh = O[UA + b];
    // the shoulder blade follows the arm
    sh.copy(J[UA + b]).sub(J[CHE]); const up = smooth(-0.15, 0.95, el.y); sh.x -= s * 0.022 * up; sh.y += 0.05 * up; sh.z += 0.04 * el.z; sh.applyQuaternion(Q[CHE]).add(O[CHE]);
    // the hand is a weight on a spring: it lags, swings through and settles
    const k0 = i ? K.rx : K.lx; t2.set(P[k0], P[k0 + 1], P[k0 + 2]).multiplyScalar(L_ARM).applyQuaternion(armQ).add(sh); if (!H.live) { H.live = true; H.p.copy(t2); H.last.copy(t2); }
    if (dt > 0) { a1.copy(t2).sub(H.last).multiplyScalar(0.72 / dt).clampLength(0, 9); const n = steps(dt), h = dt / n; for (let j = 0; j < n; j++) { a2.copy(t2).sub(H.p).multiplyScalar(190).addScaledVector(a3.copy(H.v).sub(a1), -15.5); H.v.addScaledVector(a2, h); H.p.addScaledVector(H.v, h); } } H.last.copy(t2);
    a1.copy(H.p).sub(sh); const l = a1.length(); if (l > L_ARM * 0.985) H.p.copy(sh).addScaledVector(a1, L_ARM * 0.985 / l);
    a1.copy(O[CHE]).sub(O[PEL]); a2.copy(H.p).sub(O[PEL]); const tt = clamp(a2.dot(a1) / a1.lengthSq(), 0, 1.5); a2.addScaledVector(a1, -tt); const dd = a2.length(); if (dd < 0.2) H.p.addScaledVector(a2, (0.2 - dd) / (dd || 1)); // keep out of the ribs
    // something to hold or touch
    H.w = damp(H.w, H.want || 0, H.want > H.w ? 13 : 9, dt); H.c.copy(H.tgt); const wr = O[HA + b].copy(H.p), cw = H.w; if (cw > 0.002) { wr.lerp(H.c, cw); if (cw > 0.5) H.p.lerp(H.c, cw - 0.5); }
    a3.set(s * (0.3 + 0.9 * P[i ? K.re : K.le]), -0.95 + 1.15 * P[i ? K.re : K.le], -0.5).applyQuaternion(Q[CHE]); this._ik(sh, wr, L_UA, L_FA, a3, O[FA + b]);
    a2.copy(a3); this._aim(UA + b, a1.copy(O[FA + b]).sub(sh), a2); el.copy(a1).applyQuaternion(q1.copy(Q[CHE]).invert()); this._aim(FA + b, a1.copy(wr).sub(O[FA + b]), a2);
    // hand: palm toward the water or the rail, roll shared with the forearm
    const f = a1; a2.set(-s * 0.4, -0.85, -0.25).applyQuaternion(Q[CHE]); if (cw > 0.002) a2.lerp(H.palmT, cw); a2.addScaledVector(f, -a2.dot(f)).normalize(); a3.set(-s * AX.y, -AX.x, 0).applyQuaternion(Q[FA + b]); const tau = clamp(Math.atan2(t1.copy(a3).cross(a2).dot(f), a3.dot(a2)), -1.7, 1.7);
    Q[HA + b].copy(Q[FA + b]).premultiply(q1.setFromAxisAngle(f, tau)); Q[FA + b].premultiply(q1.setFromAxisAngle(f, tau * 0.55)); const bend = lerp(P[i ? K.rw : K.lw], H.grip ? -0.35 : 0.1, cw); t1.copy(f).cross(a2).normalize(); Q[HA + b].premultiply(q1.setFromAxisAngle(t1, -bend));
    this._joint(FI + b, HA + b); const curl = lerp(P[i ? K.rc : K.lc], H.grip ? 1.15 : 0.25, cw); Q[FI + b].copy(Q[HA + b]).multiply(q1.setFromAxisAngle(Z, -s * curl));
    if (i === 1) { const g = this.hand, tipOn = this.game.rider.mode === 'ride' && !H.grip ? cw : 0; g.drag = tipOn; g.p.x = this.org.x + O[FI + b].x; g.p.y = this.org.y + O[FI + b].y; g.p.z = this.org.z + O[FI + b].z; if (tipOn > 0.6) this.game.ocean?.stamp?.(g.x, g.u, 0.16, 0.35 * dt * 60 * 0.12); }
  }
  _hair(dt) { // tips trail behind the head on a loose spring, and stream in the wind of the ride
    const h = this.hair, v = this.hairV, r = this.game.rider; a1.copy(this.O[HEA]); if (dt > 0) { a2.copy(a1).sub(this.hl).multiplyScalar(1 / dt); a2.x += r.vel.x; a2.y += r.vel.y; a2.z += r.vel.z; a3.copy(a2).sub(this.hw).clampLength(0, 3); this.hw.copy(a2); v.addScaledVector(a3, -0.55); this.u.uWind.value.copy(a2).multiplyScalar(0.07); a2.multiplyScalar(-0.0038); const n = steps(dt), k = dt / n; for (let i = 0; i < n; i++) { v.x += (230 * (a2.x - h.x) - 11 * v.x) * k; v.y += (230 * (a2.y - h.y) - 11 * v.y) * k; v.z += (230 * (a2.z - h.z) - 11 * v.z) * k; h.addScaledVector(v, k); } h.clampLength(0, 0.075); } this.hl.copy(a1); this.u.uClock.value = this.t;
  }
  _upload() {
    const { Q, O, uB, uPA, uPB } = this;
    for (let b = 0; b < NB; b++) { M4.makeRotationFromQuaternion(Q[b]); const m = M4.elements, j = J[b], o = O[b], p = PRIM[b]; for (let i = 0; i < 3; i++) { const e = i === 0 ? o.x : i === 1 ? o.y : o.z; uB[b * 3 + i].set(m[i], m[4 + i], m[8 + i], e - m[i] * j.x - m[4 + i] * j.y - m[8 + i] * j.z); } a1.copy(p.a).sub(j).applyQuaternion(Q[b]).add(o); uPA[b].set(a1.x, a1.y, a1.z, p.ra); a1.copy(p.b).sub(j).applyQuaternion(Q[b]).add(o); uPB[b].set(a1.x, a1.y, a1.z, p.rb); }
    q1.copy(boardQ).invert(); for (let i = 0; i < 6; i++) { const b = OCB[i]; toBoard(uPA[b], this.uOA[i]); toBoard(uPB[b], this.uOB[i]); }
    const under = this.game.rider.mode === 'under' || this.loose > 0.05; this.warm++; for (const g of this.ghosts) { g.visible = under || this.warm < 4; if (!g.visible) continue; g.material.uniforms.uGhost.value = under ? 0.85 : 0.0001; g.src.updateMatrixWorld(); g.matrix.copy(g.src.matrixWorld); }
  }

  // A point of the water surface, a metres ahead and b metres to the right of
  // the board, relative to the drawing origin.
  _water(a, b, o) {
    const r = this.game.rider, s = this.smp, c = Math.cos(r.theta), n = Math.sin(r.theta), x = r.x + (a * c - b * n) * s.eX.x, v = r.u + (a * n + b * c) / s.lu, u = r.u < U.TIP - 0.4 ? Math.min(v, U.TIP - 0.4) : v;
    this.game.wave.point(x, u, W1, r.k); this.hand._x = x; this.hand._u = u; return o.set(W1.x - this.org.x, W1.y - this.org.y, W1.z - this.org.z);
  }
}
// scratch, reused every frame
const W1 = { x: 0, y: 0, z: 0 }, a1 = new V3(), a2 = new V3(), a3 = new V3(), t1 = new V3(), t2 = new V3(), e2 = new V3(), e3 = new V3(), q1 = new Quat(), q2 = new Quat(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), eu = new THREE.Euler();
const bendQ = new Quat(), bodyQ = new Quat(), armQ = new Quat(), boardQ = new Quat(), bodyO = new V3(), boardP = new V3();
const GRABP = [POSE.grab0, POSE.grab1, POSE.grab2, POSE.grab3], COILED = ['hx', 'hy', 'hz', 'pp', 'sf', 'kb'].map((k) => K[k]), ARMS = ['lx', 'ly', 'lz', 'rx', 'ry', 'rz'].map((k) => K[k]), OCB = [FO, FO + LEG, SH, SH + LEG, TH, TH + LEG];
const toBoard = (s, o) => { a1.set(s.x, s.y, s.z).sub(boardP).applyQuaternion(q1); o.set(a1.x, a1.y, a1.z, s.w); }; // q1 holds the inverse board rotation
