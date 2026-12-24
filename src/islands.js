// ISLANDS. The places of world.js that rise out of the water, drawn: a green
// volcano, a palm cay, a lighthouse on its rock, limestone towers, a pair of
// hills, sea stacks, and an arch to ride through.
//
// Poster rules: a few big shapes, three values (shade, half light, light) with a
// soft crisp edge between them, a warm rim where the sun is behind, and air in
// front. The colours are one set of six per hour of the day (env.js).
//
// Every place is one mesh, built once from its own seed the first time it comes
// near, far out where the haze has it. The bigger ones take ten milliseconds and
// more, so they are made in small steps over a second or so: whatever builds land is
// a generator, and every `yield` is a place where the next frame may come first. Its waterline stays just inside the
// circles world.js says are solid, so what you see is what you ride round. A
// second small mesh carries its lights and is only drawn after sundown.
//
// ISLAND_GLSL lets the water mirror the land (end of this file).
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, sat, smooth, rng } from './mathx.js';
import { GAP } from './wave.js';
import { ENV, SKY_GLSL } from './env.js';
import { noiseTexture } from './noise.js';

const FAR = 1420, GONE = 1180;     // metres: beyond FAR nothing is drawn, from GONE on it fades into the sky
const KEEP = 14;                   // meshes kept for places we have been to
const LEE = -Math.PI / 2;          // the sheltered side faces the beach (-z): that is where the sand gathers

// ------------------------------------------------------------------ the kit
// what a surface is made of: [leaf, sand, whitewash, timber], the rest is rock
const ROCK = [0, 0, 0, 0], LEAF = [1, 0, 0, 0], SAND = [0, 1, 0, 0], WHITE = [0, 0, 1, 0], WOOD = [0, 0, 0, 1], NOBLADE = [0, 0.5, 0];
const fold = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };

class Kit {
  constructor(seed) { this.pos = []; this.nor = []; this.mat = []; this.ton = []; this.bla = []; this.idx = []; this.lights = []; this.r = rng(seed); this.seed = seed % 9973; }
  get n() { return this.pos.length / 3; }
  // smooth noise in the plane, -1..1, and the same bent round a circle so that it closes
  noise(x, y) { const s = this.seed, h = (i, j) => { let t = Math.imul(i + s * 131, 374761393) ^ Math.imul(j - s * 57, 668265263); t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) / 2147483648 - 1; }, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }
  ring(a, f, k = 0) { return this.noise(Math.cos(a) * f + 7.3 + k * 11.1, Math.sin(a) * f + 3.1 - k * 5.7); }
  // tone 0..1: how open to the sky (0.5 is plain), sway 0..1, lamp 0..1: lit from inside at night, lime 0..1: limestone
  vert(x, y, z, m = ROCK, tone = 0.5, sway = 0, lamp = 0, lime = 0, b = NOBLADE) { this.pos.push(x, y, z); this.nor.push(0, 0, 0); this.mat.push(...m); this.ton.push(tone, sway, lamp, lime); this.bla.push(b[0], b[1], b[2], this.r()); return this.n - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  // normals of everything drawn since (v0, i0), rounded over shared corners. `out` = a point the surface faces away from
  shade(v0, i0, out = null) {
    const P = this.pos, N = this.nor, I = this.idx; let facing = 0; const f = [];
    for (let i = i0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]; const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; f.push(x, y, z); if (out) facing += x * (P[a] - out[0]) + y * (P[a + 1] - out[1]) + z * (P[a + 2] - out[2]); }
    if (out && facing < 0) { for (let i = i0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } for (let i = 0; i < f.length; i++) f[i] = -f[i]; }
    for (let i = i0, j = 0; i < I.length; i += 3, j += 3) for (let k = 0; k < 3; k++) { const a = I[i + k] * 3; N[a] += f[j]; N[a + 1] += f[j + 1]; N[a + 2] += f[j + 2]; }
    for (let i = v0 * 3; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  }
  // a closed skin: `rows` rings of `cols` points, point(i, j) -> [x, y, z, tone]
  skin(cols, rows, point, how) { const g = this.weave(cols, rows, point, how); for (;;) { const s = g.next(); if (s.done) return s.value; } }
  *weave(cols, rows, point, { m = ROCK, lime = 0, lamp = 0, out = [0, 0, 0] } = {}) {
    const v0 = this.n, i0 = this.idx.length; for (let j = 0; j < rows; j++) { for (let i = 0; i < cols; i++) { const p = point(i, j); this.vert(p[0], p[1], p[2], m, p[3] ?? 0.5, 0, lamp, lime); } if (j % 2) yield; }
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) { const a = v0 + j * cols + i, b = v0 + j * cols + (i + 1) % cols; this.quad(a, b, b + cols, a + cols); } yield; this.shade(v0, i0, out); return v0;
  }
  // go over what was just made and decide what it is made of, now that its slopes are known
  dress(v0, fn) { for (let i = v0; i < this.n; i++) { const k = i * 3, m = fn(this.pos[k], this.pos[k + 1], this.pos[k + 2], this.nor[k + 1], this.ton[i * 4], i - v0); if (m) for (let c = 0; c < 4; c++) this.mat[i * 4 + c] = m[c]; } }
  box(x, y, z, hx, hy, hz, yaw, m, tone = 0.5, lamp = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b, d) => [x + a * hx * c - d * hz * s, y + b * hy, z + a * hx * s + d * hz * c];
    for (const q of [[[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]) this.flat(q.map((p) => at(...p)), m, tone, lamp, [x, y, z]);
  }
  flat(P, m, tone = 0.5, lamp = 0, out = null) { const v0 = this.n, i0 = this.idx.length; for (const p of P) this.vert(p[0], p[1], p[2], m, tone, 0, lamp); for (let i = 1; i < P.length - 1; i++) this.tri(v0, v0 + i, v0 + i + 1); this.shade(v0, i0, out); }

  // ---------------------------------------------------------------- things
  bush(x, y, z, r, h, tone = 0.5) {
    const v0 = this.n, i0 = this.idx.length, a0 = this.r() * 6, N = 7, S = [[-0.30, 0.86], [0.30, 1], [0.76, 0.70]]; for (const [q, w] of S) for (let i = 0; i < N; i++) { const a = a0 + i / N * TAU, k = w * r * (0.86 + 0.28 * this.r()); this.vert(x + Math.cos(a) * k, y + h * q, z + Math.sin(a) * k, LEAF, tone - 0.14 + 0.22 * q, 0.06 * sat(q)); }
    const t = this.vert(x, y + h, z, LEAF, tone + 0.08, 0.08); for (let j = 0; j < 2; j++) for (let i = 0; i < N; i++) { const a = v0 + j * N + i, b = v0 + j * N + (i + 1) % N; this.quad(a, b, b + N, a + N); if (j) this.tri(a + N, b + N, t); } this.shade(v0, i0, [x, y - h, z]);
  }
  // a coconut palm: a trunk that leaves the ground at a slant and straightens, nine drooping fronds
  palm(x, y, z, h, dir, lean) {
    const R = this.r, cx = Math.cos(dir), cz = Math.sin(dir), S = 6, v0 = this.n, i0 = this.idx.length; let tx = 0, tz = 0;
    for (let i = 0; i <= S; i++) { const t = i / S, o = lean * h * (1.35 * t - 0.45 * t * t), w = lerp(0.24, 0.12, t) * (i ? 1 : 1.5); tx = x + cx * o; tz = z + cz * o; for (let k = 0; k < 3; k++) this.vert(tx + Math.cos(k * TAU / 3) * w, y - 0.6 + (h + 0.6) * t, tz + Math.sin(k * TAU / 3) * w, WOOD, 0.42, 0.34 * t * t); }
    for (let i = 0; i < S; i++) for (let k = 0; k < 3; k++) { const a = v0 + i * 3 + k, b = v0 + i * 3 + (k + 1) % 3; this.quad(a, b, b + 3, a + 3); } this.shade(v0, i0, [x, y - 50, z]);
    const n = 9, a0 = R() * TAU, L0 = 1.5 + 0.27 * h, top = y + h;
    for (let f = 0; f < n; f++) {
      const a = a0 + (f + 0.5 * R()) / n * TAU, up = 0.18 + 0.75 * R(), L = L0 * (0.84 + 0.3 * R()), c = Math.cos(a), s = Math.sin(a), v = this.n, M = 4;
      for (let i = 0; i <= M; i++) { const t = i / M, d = L * (t - 0.16 * t * t * t), yy = top + L * (up * t - (0.55 + 0.5 * up) * t * t), w = 0.17 * L * Math.sin(Math.PI * (0.10 + 0.86 * t)) + 0.02, sw = 0.35 + 0.5 * t * t, tone = 0.42 + 0.22 * t;
        for (const q of [-1, 0, 1]) { this.vert(tx + c * d - s * w * q, yy - Math.abs(q) * w * 0.55, tz + s * d + c * w * q, LEAF, tone, sw, 0, 0, [t, 0.5 + 0.5 * q, 1]); const k = this.nor.length - 3; this.nor[k] = c * 0.35 - s * q * 0.45; this.nor[k + 1] = 0.82; this.nor[k + 2] = s * 0.35 + c * q * 0.45; } }
      for (let i = 0; i < M; i++) for (let q = 0; q < 2; q++) { const b = v + i * 3 + q; this.quad(b, b + 1, b + 4, b + 3); }
    }
    this.bush(tx, top - 0.25, tz, 0.42, 0.5, 0.3);
  }
  // umbrella pine: a bare stem and two flat clouds of green
  pine(x, y, z, h, lean = 0) { const v0 = this.n, i0 = this.idx.length, tx = x + lean * h; for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const t = i / 2, w = lerp(0.26, 0.12, t); this.vert(lerp(x, tx, t * t) + Math.cos(k * 2.094) * w, y - 0.5 + (h * 0.8 + 0.5) * t, z + Math.sin(k * 2.094) * w, WOOD, 0.35, 0.1 * t); } for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) { const a = v0 + i * 3 + k, b = v0 + i * 3 + (k + 1) % 3; this.quad(a, b, b + 3, a + 3); } this.shade(v0, i0, [x, y - 50, z]); this.bush(tx, y + h * 0.72, z, h * 0.40, h * 0.26, 0.42); this.bush(tx + h * 0.2, y + h * 0.60, z + h * 0.12, h * 0.26, h * 0.18, 0.36); this.bush(tx - h * 0.24, y + h * 0.64, z - h * 0.08, h * 0.24, h * 0.18, 0.40); }
  // a hut on stilts under a thatched roof, its door toward `yaw`
  hut(x, y, z, yaw, w = 2.2) {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (a, b, d) => [x + a * c - d * s, y + b, z + a * s + d * c], d = w * 0.8, f = 1.1, H = 2.1; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = at(a * w * 0.86, 0, b * d * 0.86); this.box(p[0], y + 0.1, p[2], 0.10, 1.1, 0.10, yaw, WOOD, 0.3); }
    const g = at(0.5, f, 0); this.box(g[0], g[1], g[2], w + 0.75, 0.09, d + 0.15, yaw, WOOD, 0.62); const b = at(0, f + H / 2, 0); this.box(b[0], b[1], b[2], w * 0.9, H / 2, d * 0.9, yaw, WOOD, 0.5);
    const e = w * 1.32, o = d * 1.4, y0 = f + H - 0.35, y1 = f + H + w * 0.95, A = at(e, y0, o), B = at(e, y0, -o), C = at(-e, y0, -o), D = at(-e, y0, o), T0 = at(w * 0.42, y1, 0), T1 = at(-w * 0.42, y1, 0), m = [0, 0.25, 0, 0.75], out = [x, y, z]; this.flat([A, B, T0], m, 0.62, 0, out); this.flat([B, C, T1, T0], m, 0.58, 0, out); this.flat([C, D, T1], m, 0.55, 0, out); this.flat([D, A, T0, T1], m, 0.6, 0, out);
    const pane = (q, a, dir) => { const v = dir ? [at(q, f + 0.15, a - 0.42), at(q, f + 0.15, a + 0.42), at(q, f + 1.75, a + 0.42), at(q, f + 1.75, a - 0.42)] : [at(a - 0.36, f + 0.8, q), at(a + 0.36, f + 0.8, q), at(a + 0.36, f + 1.55, q), at(a - 0.36, f + 1.55, q)]; this.flat(v, WOOD, 0.2, 1, out); }; pane(w * 0.9 + 0.02, 0, true); pane(d * 0.9 + 0.02, 0.2, false); pane(-d * 0.9 - 0.02, -0.2, false);
    const l = at(w * 0.95 + 0.45, f + 1.95, 0.7); this.light(l[0], l[1], l[2], 1, 1);
  }
  // Round things turned on a lathe: [[y, radius], ...]. A repeated y makes a sharp edge.
  turn(x, y, z, prof, N, m, lamp = 0, tone = 0.5) { for (let i = 0; i < prof.length - 1; i++) { const [a, b] = [prof[i], prof[i + 1]]; this.skin(N, 2, (k, j) => { const p = j ? b : a, t = k / N * TAU; return [x + Math.cos(t) * p[1], y + p[0], z + Math.sin(t) * p[1], tone]; }, { m, lamp, out: [x, y + (a[0] + b[0]) / 2 - (Math.abs(a[0] - b[0]) < 0.05 ? 5 : 0), z] }); } }
  lighthouse(x, y, z, h) {
    this.turn(x, y, z, [[-3, 3.3], [0.3, 3.2], [0.3, 2.7], [h * 0.36, 2.3]], 14, WHITE); this.turn(x, y, z, [[h * 0.36, 2.32], [h * 0.62, 2.04]], 14, WOOD, 0, 0.66); this.turn(x, y, z, [[h * 0.62, 2.02], [h, 1.7]], 14, WHITE);
    this.turn(x, y, z, [[h, 1.7], [h + 0.25, 2.5], [h + 0.45, 2.5], [h + 0.45, 1.25]], 14, WOOD, 0, 0.5); this.turn(x, y, z, [[h + 0.45, 1.2], [h + 2.5, 1.2]], 10, WHITE, 1); this.turn(x, y, z, [[h + 2.4, 1.65], [h + 3.6, 0.5], [h + 4.4, 0.12]], 12, WOOD, 0, 0.42);
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; this.box(x + Math.cos(a) * 2.4, y + h + 0.95, z + Math.sin(a) * 2.4, 0.04, 0.5, 0.04, a, WOOD, 0.4); } this.turn(x, y, z, [[h + 1.42, 2.44], [h + 1.5, 2.44]], 14, WOOD, 0, 0.5);
    for (const t of [0.24, 0.72]) { const q = lerp(2.55, 1.75, t) + 0.03; this.box(x + q * 0.7, y + h * t, z + q * 0.7, 0.3, 0.45, 0.3, 0.785, WOOD, 0.2, 0.9); } this.light(x, y + h + 1.5, z, 2, 1);
  }
  light(x, y, z, kind, v) { this.lights.push([x, y, z, kind, v, this.r()]); }

  // ----------------------------------------------------------------- land
  // One body of land under several overlapping circles. height(x, z): the lie of
  // the land. sandy(a) 0..1: beach or cliff in that direction. Rings run from the
  // middle out to the shore, over the edge and down under the water.
  *mass(rocks, { N = 108, I = 15, height, sandy = () => 0, cliff = () => 9, lime = 0, dress = null, valley = () => 0, inner = 1 }) {
    const c0 = rocks[0], shore = new Float64Array(N); for (let i = 0; i < N; i++) shore[i] = this._edge(rocks, i / N * TAU);
    const edge = (a) => { const f = mod1(a / TAU) * N, i = Math.floor(f) % N; return lerp(shore[i], shore[(i + 1) % N], f - Math.floor(f)); };
    const rim = (a) => { const s = sandy(a), x = c0.dx + Math.cos(a) * edge(a) * 0.93, z = c0.dz + Math.sin(a) * edge(a) * 0.93, v = valley(x, z); return { s, c: lerp(0.935 - 0.03 * v, 0.79, s), y: lerp(cliff(a) * (1 - 0.45 * v), 3.0, s) }; };
    const inland = (a, q, R, L) => { const x = c0.dx + Math.cos(a) * q * L, z = c0.dz + Math.sin(a) * q * L; return lerp(Math.max(height(x, z), Math.min(R.y, 3)), R.y, smooth(R.c - lerp(0.12, 0.30, R.s), R.c, q)); };
    const foot = (j, R) => { const A = [[0.945, 0.74], [0.957, 0.42], [0.966, 0.16], [0.982, 0.03], [1.0, -0.16], [1.05, -0.5]][j], B = [[0.815, 2.5], [0.86, 1.95], [0.915, 1.2], [0.965, 0.42], [1.0, -0.12], [1.08, -2.2]][j], ya = j < 3 ? R.y * A[1] + 0.5 * j : A[1] * 11; return [lerp(A[0], B[0], R.s), lerp(ya, B[1], R.s)]; };
    const row = (a, j, R) => { if (j < I) { const q = R.c * Math.pow((j + 0.02) / (I - 1 + 0.02), inner); return [q, inland(a, q, R, edge(a)), R]; } const f = foot(j - I, R); return [f[0], f[1], R]; };
    const rims = Array.from({ length: N }, (_, i) => rim(i / N * TAU)); yield;
    const v0 = yield* this.weave(N, I + 6, (i, j) => { const a = i / N * TAU, L = shore[i], [q, y] = row(a, j, rims[i]), x = c0.dx + Math.cos(a) * q * L, z = c0.dz + Math.sin(a) * q * L; return [x, y, z, 0.62 - 0.5 * valley(x, z)]; }, { lime, out: [c0.dx, -40, c0.dz] }); yield;
    this.dress(v0, (x, y, z, ny, t, i) => { const j = Math.floor(i / N), a = (i % N) / N * TAU, s = sandy(a); if (j >= I - 1) return [0, smooth(0.35, 0.6, s), 0, 0]; const m = dress ? dress(x, y, z, ny, t) : smooth(0.42, 0.72, ny); return j === I - 2 ? [m * (1 - 0.6 * s), 0, 0, 0] : [m, 0, 0, 0]; }); yield;
    // the ground under a point given as direction and share of the way to the shore
    return (a, q) => { const L = edge(a), R = rim(a); let p = row(a, 0, R), y = p[1]; for (let j = 1; j < I + 6; j++) { const n = row(a, j, R); if (n[0] >= q) { y = lerp(p[1], n[1], sat((q - p[0]) / (n[0] - p[0] || 1))); break; } p = n; y = n[1]; } return [c0.dx + Math.cos(a) * q * L, y, c0.dz + Math.sin(a) * q * L]; };
  }
  // how far the land reaches from the middle of its first circle, a little uneven and never outside the circles
  _edge(rocks, a) { const o = rocks[0], c = Math.cos(a), s = Math.sin(a); let R = o.r; for (const q of rocks) { const dx = q.dx - o.dx, dz = q.dz - o.dz, b = c * dx + s * dz, d = q.r * q.r - (dx * dx + dz * dz - b * b); if (d > 0) R = Math.max(R, b + Math.sqrt(d)); } return R * (0.985 - 0.022 * (1 + this.ring(a, 3.1, 4)) - 0.012 * (1 + this.ring(a, 8, 5))); }
  // A tower of rock: straight walls notched by the sea, a round green head (limestone), or a leaning spire (stacks)
  tower(q, { lime = 0, N = 30, tall = q.h, green = 1, lean = 0, flat = 0 }) {
    const P = lime ? [[-5, 0.98], [-0.6, 0.97], [1.2, 0.93], [3.2, 0.97], [0.13, 1.0], [0.25, 0.96], [0.38, 0.95], [0.5, 0.90], [0.61, 0.86], [0.71, 0.80], [0.80, 0.72], [0.88, 0.60], [0.945, 0.43], [0.985, 0.23], [1.0, 0.02]] : flat ? [[-5, 0.98], [-0.6, 0.97], [1.0, 0.93], [2.6, 0.96], [0.15, 0.94], [0.24, 0.86], [0.34, 0.88], [0.45, 0.79], [0.55, 0.82], [0.66, 0.74], [0.76, 0.78], [0.86, 0.71], [0.94, 0.70], [0.985, 0.52], [1.0, 0.03]] : [[-5, 0.98], [-0.6, 0.97], [1.0, 0.93], [2.6, 0.96], [0.15, 0.93], [0.26, 0.82], [0.36, 0.84], [0.47, 0.70], [0.57, 0.71], [0.67, 0.56], [0.76, 0.57], [0.85, 0.40], [0.93, 0.36], [0.98, 0.20], [1.0, 0.02]];
    const a0 = this.r() * TAU, k0 = this.r() * 9, la = this.r() * TAU, squash = 0.11, H = tall;
    const v0 = this.skin(N, P.length, (i, j) => { const a = i / N * TAU, up = j < 4 ? sat(P[j][0] / H) : P[j][0], y = j < 4 ? P[j][0] : P[j][0] * H; let r = q.r * P[j][1] * (1 - squash * (0.5 + 0.5 * Math.cos(2 * (a - a0)))); r *= 1 - (lime ? 0.14 * smooth(0, 0.4, up) + 0.03 : 0.15 * smooth(-0.05, 0.25, up) + 0.02) * (1 + this.ring(a + up * (lime ? 0.5 : 0.2), lime ? 1.7 : 1.5, k0)) - 0.05 * (1 + this.ring(a, 5.5, k0 + up * (lime ? 2 : 5))); const o = lean * H * up * up, top = j > 10 ? 0.05 * H * this.ring(a, 1.6, k0 + 3) * (lime ? 1 : 1.6) : 0; return [q.dx + Math.cos(a) * r + Math.cos(la) * o, y + top, q.dz + Math.sin(a) * r + Math.sin(la) * o, j < 4 ? 0.34 + 0.04 * j : 0.5 + 0.16 * this.ring(a, 5.5, k0 + up * 2)]; }, { lime, out: [q.dx, H * 0.4, q.dz] });
    this.dress(v0, (x, y, z, ny) => { const up = y / H; return [green * (lime ? smooth(0.10, 0.62, ny + 0.80 * smooth(0.45, 0.92, up) + 0.25 * this.noise(x * 0.12, z * 0.12) - 0.10) : smooth(0.5, 0.8, ny) * smooth(0.6, 0.85, up)), 0, 0, 0]; });
    return [q.dx + Math.cos(la) * lean * H, H, q.dz + Math.sin(la) * lean * H];
  }
  *finish() {
    const g = new THREE.BufferGeometry(), n = this.n, N = new Int8Array(n * 4), b8 = (a, k) => { const o = new Uint8Array(n * k); for (let i = 0; i < o.length; i++) o[i] = Math.round(sat(a[i]) * 255); return new THREE.BufferAttribute(o, k, true); }; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) N[i * 4 + c] = Math.round(clamp(this.nor[i * 3 + c], -1, 1) * 127); yield;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 4, true)); yield; g.setAttribute('aM', b8(this.mat, 4)); g.setAttribute('aT', b8(this.ton, 4)); yield; g.setAttribute('aB', b8(this.bla, 4)); g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1)); return g;
  }
}
const mod1 = (a) => a - Math.floor(a);

// ------------------------------------------------------------------- places
// a stretch of beach facing direction a, as wide as w radians to either side
const cove = (at, w) => (a) => smooth(w + 0.28, w - 0.12, Math.abs(fold(a - at)));
const FORMS = {
  *volcano(k, p) {
    const R = k.r, [m, b] = p.rocks, h = m.h, beach = LEE + (R() - 0.5) * 1.1, far = beach + Math.PI * (0.62 + 0.25 * R()), main = cove(beach, 0.95), small = cove(far, 0.26), sandy = (a) => Math.max(main(a), small(a)), hump = Math.atan2(b.dz, b.dx), o = hump + 2.0 + 0.9 * R();
    // a steep summit, a shoulder on the side of the low land, a lesser peak across from it
    const peaks = [[0, 0, h, 1.04 * m.r, 1.5], [Math.cos(hump) * m.r * 0.32, Math.sin(hump) * m.r * 0.32, h * 0.80, 0.72 * m.r, 1.35], [Math.cos(o) * m.r * 0.36, Math.sin(o) * m.r * 0.36, h * 0.56, 0.62 * m.r, 1.2], [b.dx, b.dz, b.h, b.r, 0.9]];
    const folds = (x, z) => { const a = Math.atan2(z, x), d = Math.hypot(x, z) / m.r, v = Math.abs(k.ring(a + 0.35 * d, 2.1 + 0.5 * d)) * 1.7 + 0.45 * Math.abs(k.ring(a - 0.3 * d, 5.2, 2)); return sat(v) * smooth(0.02, 0.24, d); };
    const height = (x, z) => { let y = 0; for (const [px, pz, ph, pr, e] of peaks) { const d = Math.hypot(x - px, z - pz) / pr; y = smax(y, ph * Math.pow(Math.max(0, 1 - Math.hypot(d, 0.10) + 0.02), e), 7); } y *= (1 - 0.40 * folds(x, z)) * (1 + 0.13 * k.noise(x * 0.045 + 5, z * 0.045)); const over = Math.max(0, y - 0.62 * h); return y - 0.55 * over * over / (over + 0.10 * h); }; // the top is worn down: a broad old mountain, not a hat
    const g = yield* k.mass([m, b], { N: 120, I: 18, height, sandy, valley: folds, cliff: (a) => 9 + 6 * k.ring(a, 2.3, 7), inner: 1.15, dress: (x, y, z, ny) => smooth(0.30, 0.50, ny + 0.10 * k.noise(x * 0.06, z * 0.06) + 0.16 * smooth(0.55, 0.25, y / h)) });
    yield* grove(k, g, beach, 0.95, 15); yield* grove(k, g, far, 0.2, 4); yield* thicket(k, g, beach, 1.05, 16, 0.76); yield* thicket(k, g, hump, 0.8, 10, 0.6); k.tower(p.rocks[2], { N: 14, green: 0.8, lean: 0.06 }); yield;
    village(k, g, beach + 0.25 * (R() - 0.5), 2 + (R() < 0.5 ? 1 : 0));
  },
  *saddle(k, p) {
    const R = k.r, [m, b] = p.rocks, beach = LEE + (R() - 0.5) * 1.4, far = beach + Math.PI * 0.75, main = cove(beach, 0.62), small = cove(far, 0.2), sandy = (a) => Math.max(main(a), small(a));
    const folds = (x, z) => sat(1.5 * Math.abs(k.noise(x * 0.034, z * 0.034)) + 0.5 * Math.abs(k.noise(x * 0.08 + 9, z * 0.08)));
    const hill = (q, x, z, e) => { const d = Math.hypot(x - q.dx, z - q.dz) / (q.r * 1.04); return q.h * Math.pow(Math.max(0, 1 - Math.pow(d, 1.35)), e); };
    const height = (x, z) => smax(hill(m, x, z, 1.35), hill(b, x, z, 1.2), 7) * (1 - 0.20 * folds(x, z));
    const g = yield* k.mass([m, b], { N: 120, I: 17, height, sandy, valley: folds, cliff: (a) => 10 + 7 * k.ring(a, 2.6, 7), dress: (x, y, z, ny) => smooth(0.40, 0.62, ny + 0.10 * k.noise(x * 0.07, z * 0.07)) });
    yield* grove(k, g, beach, 0.6, 11); yield* grove(k, g, far, 0.16, 3); yield* thicket(k, g, beach, 0.7, 12, 0.76); k.tower(p.rocks[2], { N: 14, green: 0.6, lean: 0.08 }); yield; village(k, g, beach, 1 + (R() < 0.6 ? 1 : 0));
    // a few pines along the skyline give the hills their size
    for (let i = 0; i < 4; i++) { const a = R() * TAU, q = 0.12 + 0.2 * R(), c = g(a, q); k.pine(c[0], c[1] - 0.4, c[2], 6 + 4 * R(), 0.12 * (R() - 0.5)); }
  },
  *cay(k, p) {
    const R = k.r, [m, b] = p.rocks, face = LEE + (R() < 0.5 ? -1 : 1) * (0.5 + 0.5 * R());
    const g = yield* k.mass([m, b], { N: 72, I: 7, height: (x, z) => 3.2 + 1.5 * smooth(m.r * 0.8, 0, Math.hypot(x - m.dx, z - m.dz)) + 0.5 * k.noise(x * 0.08, z * 0.08), sandy: () => 1, dress: (x, y, z) => smooth(0.70, 0.45, Math.hypot(x - m.dx, z - m.dz) / m.r + 0.12 * k.noise(x * 0.09, z * 0.09)) });
    for (let i = 0; i < 34; i++) { const a = R() * TAU, q = 0.46 * Math.sqrt(R()), c = g(a, q), r = 2.6 + 2.8 * R(); k.bush(c[0], c[1] - 0.2, c[2], r, r * (0.8 + 0.5 * R()) * (1.25 - q), 0.42 + 0.2 * R()); if (i % 8 === 7) yield; }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.5 * R(), n = 2 + Math.floor(R() * 2); for (let j = 0; j < n; j++) { const c = g(a + 0.16 * (R() - 0.5) * j, 0.40 + 0.24 * R()); k.palm(c[0], c[1], c[2], 6.5 + 6.5 * R(), a + 1.1 * (R() - 0.5), 0.10 + 0.32 * R()); } if (i % 2) yield; }
    const far = g(face + 0.55, 0.88); k.palm(far[0], far[1], far[2], 8.5, face + 0.55, 0.55); village(k, g, face, 3);
    // a jetty from the huts out over the shallows. It ends where the solid circle does, or you could ride through its lamp
    const a = face - 0.42, q = g(a, 0.93), c = Math.cos(a), s = Math.sin(a), end = m.r * 0.07 + 1.4; k.box(q[0] + c * (end - 6), 1.75, q[2] + s * (end - 6), 6.2, 0.08, 0.75, a, WOOD, 0.62);
    for (let i = 0; i < 6; i++) for (const o of [-0.62, 0.62]) { const l = end - i * 2.3; k.box(q[0] + c * l - s * o, 0.2, q[2] + s * l + c * o, 0.09, i ? 1.7 : 2.5, 0.09, a, WOOD, 0.35); } k.light(q[0] + c * end - s * 0.62, 3.0, q[2] + s * end + c * 0.62, 1, 0.9);
  },
  *light(k, p) {
    const R = k.r, [m, b] = p.rocks, side = Math.atan2(b.dz, b.dx), h = m.h, beach = side + 1.35 * (Math.abs(fold(side + 1.35 - LEE)) < Math.abs(fold(side - 1.35 - LEE)) ? 1 : -1), sandy = cove(beach, 0.42);
    const height = (x, z) => { const d = Math.hypot(x - m.dx, z - m.dz) / m.r, e = Math.hypot(x - b.dx, z - b.dz) / b.r; return smax(h * (0.70 + 0.30 * smooth(1, 0, d)) * smooth(1.25, 0.9, d), b.h * (0.75 + 0.25 * smooth(1, 0, e)) * smooth(1.25, 0.85, e), 5) + 0.6 * k.noise(x * 0.07, z * 0.07); };
    const g = yield* k.mass([m, b], { N: 108, I: 12, height, sandy, cliff: (a) => { const x = m.dx + Math.cos(a) * m.r, z = m.dz + Math.sin(a) * m.r; return Math.max(6, height(x * 0.86, z * 0.86) * (0.84 + 0.14 * k.ring(a, 4, 7))); }, valley: (x, z) => sat(1.4 * Math.abs(k.noise(x * 0.10, z * 0.10))) * smooth(0.72, 0.95, Math.hypot(x, z) / m.r), dress: (x, y, z, ny) => smooth(0.45, 0.72, ny) });
    const away = side + Math.PI, t = g(away, 0.34); k.lighthouse(t[0], t[1] - 0.6, t[2], 17); yield; const s = g(away + 0.9, 0.42), yaw = away + 1.9; k.box(s[0], s[1] + 1.4, s[2], 3.6, 1.9, 2.3, yaw, WHITE, 0.55); gable(k, s, 3.6, 2.3, 3.3, yaw); k.light(s[0] + Math.cos(yaw + 1.57) * 2.6, s[1] + 1.8, s[2] + Math.sin(yaw + 1.57) * 2.6, 1, 0.8);
    for (let i = 0; i < 3; i++) { const o = i * 1.6 - 1.6, c = Math.cos(yaw), n = Math.sin(yaw); for (const f of [-1, 1]) k.box(s[0] + c * o - n * f * 2.32, s[1] + 1.8, s[2] + n * o + c * f * 2.32, 0.36, 0.5, 0.04, yaw, WOOD, 0.2, 1); }
    for (const [q, d, l] of [[side - 0.35, 0.45, 8], [side + 0.15, 0.62, 6.5], [side - 0.1, 0.3, 9], [away - 1.1, 0.5, 6]]) { const c = g(q, d); k.pine(c[0], c[1] - 0.3, c[2], l, 0.1 * (R() - 0.5)); }
    yield* thicket(k, g, side, 1.2, 14, 0.62); yield* grove(k, g, beach, 0.3, 3); k.tower(p.rocks[2], { N: 14, green: 0, lean: 0.05 }); k.tower(p.rocks[3], { N: 14, green: 0, lean: 0.07 });
  },
  *karst(k, p) {
    const R = k.r, S = p.rocks; for (let i = 0; i < S.length; i++) { const top = k.tower(S[i], { lime: 1, N: i ? (i > 2 ? 16 : 26) : 38, lean: 0.03 }), q = S[i], n = [16, 11, 7, 4, 1][i]; for (let j = 0; j < n; j++) { const a = R() * TAU, d = q.r * 0.62 * Math.sqrt(R()), e = d / q.r, r = lerp(2, 4.2, R()) * (i > 2 ? 0.6 : 1); k.bush(lerp(q.dx, top[0], 1) + Math.cos(a) * d, q.h * (1 - 0.42 * e * e) - r * 0.5, q.dz + Math.sin(a) * d, r, r * 0.95, 0.5 + 0.1 * R()); } yield; }
  },
  *stacks(k, p) { const R = k.r; p.rocks.forEach((q, i) => { const t = k.tower(q, { N: i ? 18 : 26, green: i < 2 ? 1 : 0.4, lean: 0.10 * (R() - 0.3), flat: i < 2 }); if (i < 1) { k.bush(t[0], t[1] - 1.8, t[2], 2.4, 1.9); k.bush(t[0] + 1.4, t[1] - 2.6, t[2] + 1, 1.8, 1.4); k.pine(t[0] - 0.4, t[1] - 0.8, t[2], 5.2, 0.16); } }); },
  // Feet 38 m apart, twenty metres of air underneath. Drawn as two outlines, the outer edge of the rock and the edge of
  // the opening, joined by a blocky section that is worn into ledges.
  *arch(k, p) {
    const [A, B] = p.rocks, R = k.r, c = (B.dx - A.dx) / 38, s = (B.dz - A.dz) / 38, M = 46, N = 20, tilt = R() < 0.5 ? -1 : 1;
    const OUT = [[-26, -6], [-26.0, 0], [-27.4, 5], [-26.6, 11], [-27.2, 17], [-24.6, 23], [-21.5, 28], [-15, 31.5], [-7, 32.0], [1, 34.0], [8, 33.2], [14, 30], [19.5, 26.5], [22, 21], [24.6, 15], [24.2, 9], [26.0, 4], [26.0, 0], [26, -6]], INN = [[-12, -6], [-12, 0], [-13.2, 4], [-12.8, 9], [-12.2, 13], [-9.8, 17], [-7.0, 19.8], [-4.4, 21.4], [-1.2, 21.9], [2.2, 21.4], [5.4, 20.2], [8.0, 17.8], [10.0, 14.6], [11.0, 11.4], [11.8, 8.4], [12.4, 5.4], [12.2, 2.6], [12, 0], [12, -6]];
    const on = (L, t) => { const f = clamp(t, 0, 1) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(f)), u = f - i, P = L[Math.max(0, i - 1)], Q = L[i], S = L[i + 1], T = L[Math.min(L.length - 1, i + 2)], h = (n) => 0.5 * (2 * Q[n] + (S[n] - P[n]) * u + (2 * P[n] - 5 * Q[n] + 4 * S[n] - T[n]) * u * u + (3 * Q[n] - P[n] - 3 * S[n] + T[n]) * u * u * u); return [h(0) * tilt, h(1)]; };
    const path = (t) => { const o = on(OUT, t), i = on(INN, t); return [(o[0] + i[0]) / 2, (o[1] + i[1]) / 2]; }, sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.62);
    const v0 = k.skin(N, M + 1, (i, j) => {
      const t = j / M, o = on(OUT, t), q = on(INN, t), a = i / N * TAU, up = sq(Math.cos(a)), side = sq(Math.sin(a)), foot = Math.pow(Math.abs(2 * t - 1), 2), mx = (o[0] + q[0]) / 2, my = (o[1] + q[1]) / 2; let x = mx + (o[0] - q[0]) / 2 * up, y = my + (o[1] - q[1]) / 2 * up;
      const ledge = k.noise(y * 0.42 + 3, side * 0.8) * 0.5 + k.noise(y * 0.16 + 40, x * 0.05) * 0.8, low = smooth(-1, 4, y); let d = lerp(4.6, 5.5, foot) * (1 + 0.15 * low * ledge + 0.12 * low * k.noise(x * 0.17, y * 0.17 + 20)); d *= 1 - 0.18 * Math.abs(up) * (1 - foot); y += up > 0 ? 0.9 * (1 - foot) * k.noise(x * 0.3, side * 1.2) : 0; const D = side * d; if (up > 0) x += low * 0.7 * ledge * Math.sign(mx);
      return [c * x - s * D, y, s * x + c * D, 0.54 - 0.26 * smooth(0.1, -0.9, up) * (1 - foot) + 0.10 * ledge]; }, { out: [0, 0, 0] });
    faceOut(k, v0, N, M, path, c, s); k.dress(v0, (x, y, z, ny) => [smooth(0.50, 0.80, ny) * smooth(24, 28, y), 0, 0, 0]); yield;
    const top = (x) => { for (let i = 0; i <= 40; i++) { const o = on(OUT, 0.25 + 0.5 * i / 40); if ((o[0] - x) * tilt >= 0) return o[1]; } return 26; };
    for (let i = 0; i < 12; i++) { const x = -17 + 34 * R(), d = 3.4 * (R() - 0.5), q = 1.0 + 1.5 * R(); k.bush(c * x - s * d, top(x) - 0.5 * q, s * x + c * d, q, q * 0.95, 0.44); }
    for (const x of [-5.5 * tilt, -2.4 * tilt, 9.5 * tilt]) k.pine(c * x, top(x) - 0.3, s * x, 4.4 + 2.8 * R(), 0.2 * (R() - 0.3)); k.tower(p.rocks[2], { N: 16, green: 0.3, lean: 0.07 });
  },
};
// the span faces away from its own middle line, not from any one point
function faceOut(k, v0, N, M, path, c, s) { const P = k.pos, O = k.nor; let sum = 0; for (let j = 4; j < M - 4; j++) for (let i = 0; i < N; i++) { const q = (v0 + j * N + i) * 3, [x, y] = path(j / M); sum += O[q] * (P[q] - c * x) + O[q + 1] * (P[q + 1] - y) + O[q + 2] * (P[q + 2] - s * x); } if (sum < 0) for (let q = v0 * 3; q < O.length; q++) O[q] = -O[q]; }
function gable(k, s, hx, hz, y, yaw) { const c = Math.cos(yaw), n = Math.sin(yaw), at = (a, b, d) => [s[0] + a * c - d * n, s[1] + b, s[2] + a * n + d * c], e = hx + 0.4, o = hz + 0.4, out = [s[0], s[1], s[2]]; k.flat([at(-e, y, o), at(e, y, o), at(e, y + 1.9, 0), at(-e, y + 1.9, 0)], WOOD, 0.62, 0, out); k.flat([at(-e, y, -o), at(e, y, -o), at(e, y + 1.9, 0), at(-e, y + 1.9, 0)], WOOD, 0.58, 0, out); k.flat([at(hx, y, hz), at(hx, y, -hz), at(hx, y + 1.7, 0)], WHITE, 0.5, 0, out); k.flat([at(-hx, y, hz), at(-hx, y, -hz), at(-hx, y + 1.7, 0)], WHITE, 0.5, 0, out); }
// palms along the back of a beach, in twos and threes, leaning out over the sand
function* grove(k, g, at, w, n) { const R = k.r; for (let i = 0; i < n;) { const a = at + w * (2 * R() - 1), m = 1 + Math.floor(R() * 3); for (let j = 0; j < m && i < n; j++, i++) { const b = a + 0.10 * (R() - 0.5) * (j + 1), c = g(b, 0.785 + 0.075 * R()); k.palm(c[0], c[1], c[2], 6.5 + 6 * R(), b + 1.2 * (R() - 0.5), 0.06 + 0.32 * R()); } yield; } }
function* thicket(k, g, at, w, n, q) { const R = k.r; for (let i = 0; i < n; i++) { const a = at + w * (2 * R() - 1), c = g(a, q + 0.05 * (R() - 0.5)), r = 1.8 + 2.4 * R(); k.bush(c[0], c[1] - 0.3, c[2], r, r * (0.8 + 0.4 * R()), 0.36 + 0.2 * R()); if (i % 6 === 5) yield; } }
// huts looking out to sea from under the palms, and a fire on the sand in front of them
function village(k, g, at, n) { const R = k.r; for (let i = 0; i < n; i++) { const a = at + 0.24 * (i - (n - 1) / 2) + 0.05 * (R() - 0.5), c = g(a, 0.80 + 0.02 * R()); k.hut(c[0], c[1] + 0.1, c[2], a + 0.4 * (R() - 0.5), 1.9 + 0.6 * R()); } const f = g(at + 0.14 * n, 0.90); k.light(f[0], f[1] + 0.5, f[2], 0, 1); }

// -------------------------------------------------------------------- paint
// (functions, because env.js and this file import each other)
const LAND_VS = () => SKY_GLSL + /* glsl */`
attribute vec4 aN,aM,aT,aB; varying vec3 vP,vN,vL; varying vec4 vM,vT,vB; varying float vFade;
void main(){ vec3 q=position; float sw=aT.y; vec3 o=modelMatrix[3].xyz; vM=aM; vT=aT; vB=aB; vN=aN.xyz; vL=q;
  // trade wind: everything leans a little inshore and breathes
  if(sw>0.0){ float t=uTime*1.3+o.x*0.7+q.x*0.10+q.z*0.13; q.xz+=sw*sw*(vec2(0.26,-0.42)+vec2(0.20,0.26)*sin(t)+vec2(0.10,-0.06)*sin(t*2.7+aB.w*6.0)); q.y+=sw*sw*0.12*sin(t*1.9+aB.w*6.3); }
  vP=q+o; vFade=1.0-smoothstep(${GONE.toFixed(1)},${(FAR - 30).toFixed(1)},distance(uCam.xz,o.xz)); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(vP-cameraPosition),1.0); }`;
const LAND_FS = () => SKY_GLSL + /* glsl */`
varying vec3 vP,vN,vL; varying vec4 vM,vT,vB; varying float vFade; uniform sampler2D uNoise; uniform vec3 uRock,uRockLit,uLeaf,uLeafLit,uSand,uSandLit; uniform float uLamps;
#define SAT(x) clamp(x,0.0,1.0)
void main(){
  // a frond is a comb of leaflets: teeth up close, a plain blade once they are finer than a pixel
  if(vB.z>0.5){ float a=abs(vB.y*2.0-1.0),s=vB.x*15.0+a*2.4,w=fwidth(s),tooth=smoothstep(0.0,0.30,abs(fract(s)-0.5)*1.25-0.22*a+0.05); if(tooth<0.5&&w<0.5&&a>0.16) discard; }
  vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 n=normalize(vN); float lime=vT.w,blade=step(0.5,vB.z); 
  float bare=SAT(1.0-dot(vM,vec4(1.0))); vec3 L=uSunDir,ax=abs(n);
  // grain: strata on dark rock, long drips on limestone. Read off the two upright planes, whichever the wall faces more
  vec2 sc=mix(vec2(0.021,0.085),vec2(0.075,0.017),lime); float k=ax.x*ax.x/(ax.x*ax.x+ax.z*ax.z+1e-3); vec4 gx=texture2D(uNoise,vL.zy*sc),gz=texture2D(uNoise,vL.xy*sc+0.37),g=mix(gz,gx,smoothstep(0.2,0.8,k)); vec4 t=texture2D(uNoise,vL.xz*0.023+vL.y*0.011);
  // broad chiselled planes under the rounded form
  vec3 nf=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(nf,V)<0.0) nf=-nf; if(dot(n,nf)<0.0) n=-n; n=normalize(mix(n,nf,0.50*bare*(1.0-blade)));
  float leaf=smoothstep(0.42,0.58,vM.x+0.62*(t.r-0.5)+0.28*(g.b-0.5)+lime*0.9*(g.r-0.5))*step(0.02,vM.x),sand=smoothstep(0.40,0.60,vM.y+0.30*(t.b-0.5)); leaf=max(leaf,blade);
  // blocks: every few metres of bare rock are one chiselled face, lighter on the side toward the light. Seen against the sun it is lit from above instead
  float relief=0.0; if(bare>0.02){ vec2 b=vec2(0.020,0.012),e=vec2(0.0022,0.0030); relief=mix(texture2D(uNoise,vL.xy*b+0.11+e).g-texture2D(uNoise,vL.xy*b+0.11).g,texture2D(uNoise,vL.zy*b+0.53+e).g-texture2D(uNoise,vL.zy*b+0.53).g,smoothstep(0.35,0.65,k))*bare; }
  // canopy: round crowns, each with its own light side
  float crown=0.0; if(leaf>0.0&&blade<0.5){ vec2 c=vL.xz*0.085+vL.y*0.03; crown=texture2D(uNoise,c+normalize(L.xz+1e-3)*0.018).g-texture2D(uNoise,c).g; }
  // from close by the broad patches of shade would read as camouflage: they soften, and a finer grain takes over
  float by=bare*smoothstep(190.0,50.0,dist)*(1.0-blade),fine=0.0; if(by>0.01) fine=mix(texture2D(uNoise,vL.xy*sc*3.7+0.2).r,texture2D(uNoise,vL.zy*sc*3.7+0.6).r,smoothstep(0.2,0.8,k))-0.5;
  float nl=dot(n,L),l=0.46+0.40*nl+0.62*(vT.x-0.5)+mix(0.50*(g.r-0.5)*(1.0-0.55*by)+0.16*(g.b-0.5)+2.1*relief*(1.0-0.45*by)+0.30*fine*by,0.62*crown+0.34*(t.r-0.5),leaf)*(1.0-0.8*max(vM.z,vM.w))*(1.0-blade); l+=0.12*max(uSunDir.y,0.0)*(n.y+0.4);
  float half_=smoothstep(0.42-0.10*by,0.52+0.08*by,l),lit=smoothstep(0.64,0.78,l),val=0.46*half_+0.54*lit;
  // three values of whichever stuff it is
  vec3 rockA=mix(uRock,mix(uRock,uSand,0.24),lime),rockB=mix(uRockLit,mix(uRockLit,uSandLit,0.62),lime); vec3 c=mix(rockA,rockB,val); c=mix(c,mix(uLeaf,uLeafLit,val),leaf); c=mix(c,mix(uSand,uSandLit,SAT(0.35+0.75*val+0.4*(t.b-0.5))),sand);
  c=mix(c,mix(mix(uSand,uFoam*0.5,0.35)*0.92,mix(uSandLit,uFoam,0.55)*1.04,val),vM.z); c=mix(c,mix(uRock*0.75,mix(uRock,uRockLit,0.75)*0.9,val),vM.w*(1.0-sand));
  // shade is never flat: the sky above, the bright water below, and the form of the rock
  c*=1.0+1.5*relief*(1.0-0.6*val); c+=(uTop+uMid)*0.055*max(n.y,0.0)*uAmb+uHor*0.10*uAmb*(1.0-val)*exp(-max(vP.y,0.0)*0.09)*(0.6-0.4*n.y);
  // the sun behind it: a warm edge on whatever stands up into the light, and light through the palms
  float into=max(dot(-V,L),0.0),nv=max(dot(n,V),0.0),rim=pow(1.0-nv,3.0)*smoothstep(-0.12,0.42,nl)*(0.22+0.78*into*into); c+=uSunCol*rim*(0.30-0.16*uNight)*(1.0-0.5*blade); c+=uLeafLit*uSunCol*blade*into*into*0.16;
  // the sea's edge. It climbs as each line of swell goes by and drains off again behind it
  float line=fract(vP.z/128.0+0.5)-0.5,surge=exp(-line*line*420.0),drain=smoothstep(0.0,0.05,line)*smoothstep(0.42,0.04,line); float wl=0.10+0.95*surge+0.10*sin(uTime*0.9+vL.x*0.21+vL.z*0.17),rough=(g.r-0.5)*2.2+(t.b-0.5)*1.4;
  float hard=1.0-sand,wet=smoothstep(max(wl+mix(0.9,1.7+1.1*drain+rough,hard),wl+0.4),wl+0.15,vP.y); c*=mix(vec3(1.0),mix(vec3(0.70,0.66,0.68),vec3(0.40,0.46,0.52),hard),wet); vec3 rf=reflect(-V,n); c+=skyBase(vec3(rf.x,abs(rf.y)+0.05,rf.z))*wet*(0.05+0.45*pow(1.0-nv,4.0));
  float near=smoothstep(420.0,60.0,dist),run=smoothstep(0.50,0.72,texture2D(uNoise,vec2((vL.x+vL.z)*0.53,vL.y*0.16+uTime*0.06)).r+0.7*(g.b-0.5))*drain*smoothstep(2.4,0.2,vP.y+rough)*hard; // white water running back down
  float collar=smoothstep(wl+0.45+clamp(0.45*rough,-0.3,0.6)*hard,wl-0.02,vP.y); float web=smoothstep(0.30,0.62,texture2D(uNoise,vL.xz*0.16+vec2(vL.y*0.2,uTime*0.02)).a+0.9*smoothstep(wl+0.55,wl-0.1,vP.y)); c=mix(c,uFoam*(0.36+0.50*uAmb)+uSunCol*0.05,max(collar*mix(0.62,web,near),run*0.42*near));
  // lamplight, from the windows and on what stands near them
  c=mix(c,vec3(1.0,0.60,0.24)*(1.4+0.15*sin(uTime*1.7+vB.w*9.0)),vT.z*uLamps); c=mix(c,c*0.45,vT.z*(1.0-uLamps)*0.6);
  // air. Land keeps its shape longer than the water does, then melts, foot first
  vec3 p=uCam-V*dist*0.31*min(1.0,0.0034/uFogDen); vec3 air=applyFog(c,p); float low=exp(-max(vP.y,0.0)*0.10)*smoothstep(120.0,900.0,dist); vec3 d=-V; c=mix(air,skyBase(normalize(vec3(d.x,max(d.y,0.012),d.z))),0.36*low);
  gl_FragColor=vec4(c,vFade); }`;

// Lights. Quads that face the lens, or lie on the water. aL: place, aK: corner, kind, strength.
//   kind 0 fire · 1 lamp · 2 lighthouse lamp · 3 its two beams · 4 the long reflection of any of them
const LIGHT_VS = () => SKY_GLSL + /* glsl */`
attribute vec4 aK; attribute vec2 aS; uniform float uLamps,uSpin,uWall; varying vec2 vQ; varying vec4 vC; varying float vKind;
void main(){ float kind=aK.z; vec3 o=modelMatrix[3].xyz,w=position+o; vec3 v=w-uCam; float D=length(v); vKind=kind; vQ=aK.xy; float fade=(1.0-smoothstep(${GONE.toFixed(1)},${(FAR - 30).toFixed(1)},distance(uCam.xz,o.xz)))*uLamps; vec3 col=vec3(1.0,0.60,0.24); float flick=0.92+0.08*sin(uTime*(1.3+aS.y*2.0)+aS.y*40.0);
  vec2 bd=vec2(cos(uSpin),sin(uSpin)); vec2 to=normalize(uCam.xz-w.xz); float on=abs(dot(bd,to)),flash=pow(on,220.0);
  if(kind>3.5){ // stretched over the water between us and the light, broken up in the fragment
    float h=max(w.y,0.6),c=max(uCam.y,0.6); vec2 a=uCam.xz,b=w.xz; vec2 in_=w.xz-o.xz; float ds=dot(in_,to),f1=1.0-(sqrt(max(aS.x*aS.x-dot(in_,in_)+ds*ds,0.0))-ds)/D,f0=min(16.0/D+0.30*c/(c+h),0.6),e=aK.y*0.5+0.5,f=mix(f0,max(f1,f0+0.02),e); vec2 q=mix(a,b,f),s=normalize(vec2(-v.z,v.x)); float wide=(aK.w>1.5?0.011:0.007)*D*f+0.25; q+=s*wide*aK.x; vC=vec4(col*(aK.w>1.5?0.35+2.0*flash:0.55*aK.w)*flick*fade,1.0); vQ=vec2(aK.x,q.x*0.05+q.y*0.11); vC.w=aK.y*0.5+0.5; vC.rgb*=smoothstep(-0.012,0.012,(w.y-uCam.y)/D-uWall); vec3 W=vec3(q.x,0.42,q.y); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(W-cameraPosition),1.0);
    vec4 n=projectionMatrix*vec4(mat3(viewMatrix)*(mix(uCam,W,mix(0.68,0.98,e))-cameraPosition),1.0); gl_Position.z=n.z/n.w*gl_Position.w; return; } // away from the shore it is as deep as if it lay a third nearer: ordinary swell carries it, only a real wave hides it
  if(kind>2.5){ // two beams turning together. Seen end on they shorten into the flash
    vec2 d=bd*aS.x; float x=aK.x*0.5+0.5,len=330.0; vec3 ax=vec3(d.x,0.0,d.y),q=w+ax*len*x; vec3 s=normalize(cross(ax,normalize(q-uCam))+vec3(0.0,1e-4,0.0)); float wide=0.8+len*0.045*x; q+=s*aK.y*wide; float toward=dot(d,to); vQ=vec2(x,aK.y*wide); vC=vec4(vec3(1.0,0.86,0.62)*fade*(0.35+0.9*max(toward,0.0)*max(toward,0.0)),wide); /* metres across and how wide it is here, divided per pixel: a quad this tapered, told in shares, creases along its diagonal */ gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(q-cameraPosition),1.0); return; }
  float big=kind>1.5?1.0:0.0; float r=mix(mix(2.6,3.4,step(0.5,1.0-kind)),mix(9.0,30.0,flash),big); r=max(r,D*mix(0.0085,0.024,big)); vec3 z=normalize(v),X=normalize(cross(z,vec3(0,1,0))),Y=cross(X,z); w-=z*min(2.5,D*0.3); w+=(X*aK.x+Y*aK.y)*r; if(big>0.5) col=vec3(1.0,0.84,0.58)*(0.7+2.2*flash); vC=vec4(col*aK.w*flick*fade*exp(-D*uFogDen*0.22),big); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*(w-cameraPosition),1.0); }`;
const LIGHT_FS = () => SKY_GLSL + /* glsl */`
varying vec2 vQ; varying vec4 vC; varying float vKind; uniform sampler2D uNoise;
void main(){ vec3 c;
  if(vKind>3.5){ float n=texture2D(uNoise,vec2(vQ.y,uTime*0.05)).b*0.6+texture2D(uNoise,vec2(vQ.y*2.3+0.4,vQ.x*0.05-uTime*0.09)).b*0.4,w=1.0-vQ.x*vQ.x; c=vC.rgb*w*w*smoothstep(mix(0.50,0.40,vC.w),mix(0.64,0.60,vC.w),n)*smoothstep(0.0,0.25,vC.w)*(0.55+0.45*vC.w); }
  else if(vKind>2.5){ float x=vQ.x,y=vQ.y/vC.w; c=vC.rgb*exp(-y*y*5.0)*pow(1.0-x,1.7)*0.11/(0.10+x); }
  else { float r=length(vQ),f=max(1.0-r,0.0); c=vC.rgb*mix(2.4*exp(-r*r*70.0)+0.42*exp(-r*5.0),3.0*exp(-r*r*120.0)+0.75*exp(-r*7.0),vC.w)*f*f; }
  gl_FragColor=vec4(c,0.0); }`;
function lightGeometry(L, shore) { // shore: how far out the land goes, which is where a reflection can begin
  const pos = [], aK = [], aS = [], idx = [], quad = (l, kind, v, s) => { const o = pos.length / 3; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(l[0], l[1], l[2]); aK.push(x, y, kind, v); aS.push(s, l[5]); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (const l of L) { quad(l, 4, l[3] === 2 ? 2 : l[4], shore); quad(l, l[3], l[4], 0); if (l[3] === 2) { quad(l, 3, 1, 1); quad(l, 3, 1, -1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(aK, 4)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 2)); g.setIndex(idx); return g;
}

export class Islands {
  constructor(game) {
    this.game = game; this.made = new Map(); this.uSpin = { value: 0 }; this.uLamps = { value: 0 }; const u = { ...ENV.u, uNoise: { value: noiseTexture() }, uLamps: this.uLamps, uSpin: this.uSpin };
    const mat = (x) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: LAND_VS(), fragmentShader: LAND_FS(), side: THREE.DoubleSide, ...x });
    this.solid = mat({}); this.haze = mat({ transparent: true });   // up close it hides the sea behind it before that is shaded; far out it fades over the sky
    this.uWall = { value: -1 }; this.glow = new THREE.ShaderMaterial({ uniforms: { ...u, uWall: this.uWall }, vertexShader: LIGHT_VS(), fragmentShader: LIGHT_FS(), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    // what the water may want to know: see ISLAND_GLSL
    this.u = { uRocks: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 1, 0)) }, uRockN: { value: 0 }, uRockUp: { value: 9 } };
    game.world.adrift = game.mode === 'title'; this.update(0); while (this._build()); this.update(0);
    // the haze a place first comes out of is a shader of its own. Nothing wears it yet: this stand-in lets warm() find it, or it would be compiled in the middle of a ride
    for (const m of this.made.values()) { const o = new THREE.Mesh(m.body.geometry.clone(), this.haze); o.visible = false; game.scene.add(o); break; }
  }
  // Work on the nearest place that has no body yet, for about `ms` milliseconds: true while there is more to do. It is begun
  // before it can be seen. If one is already close (somebody was put down next to it) it is finished on the spot.
  _build(ms = Infinity) {
    const t = performance.now(); if (!this.job) for (const p of this.game.world.land) if (!this.made.has(p.id)) { this.job = { p, steps: this._make(p) }; break; } if (!this.job) return false;
    if (this.job.p.dist < GONE - 200) ms = Infinity; do if (this.job.steps.next().done) { this.job = null; break; } while (performance.now() - t < ms); return true;
  }
  *_make(p) {
    const k = new Kit(p.seed); yield* FORMS[p.form](k, p); yield; const g = yield* k.finish(), body = new THREE.Mesh(g, this.solid), lamps = k.lights.length ? new THREE.Mesh(lightGeometry(k.lights, p.rocks[0].r), this.glow) : null; body.visible = false; body.matrixAutoUpdate = false; let top = 0; for (let i = 1; i < k.pos.length; i += 3) top = Math.max(top, k.pos[i]);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, top / 2, 0), Math.hypot(p.r + 14, top / 2 + 4)); this.game.scene.add(body); if (lamps) { lamps.visible = false; lamps.frustumCulled = false; lamps.matrixAutoUpdate = false; lamps.renderOrder = 2; lamps.onBeforeRender = () => { this.uWall.value = m.wall; this.glow.uniformsNeedUpdate = true; }; this.game.scene.add(lamps); } const m = { p, body, lamps, seen: this.t || 0, wall: -1 }; this.made.set(p.id, m);
  }
  setLite(on) { this.lite = on; }   // only the big ones are mirrored in the water
  _drop() { let old = null; for (const m of this.made.values()) if (!m.body.visible && (!old || m.seen < old.seen)) old = m; if (!old) return; for (const o of [old.body, old.lamps]) if (o) { this.game.scene.remove(o); o.geometry.dispose(); } this.made.delete(old.p.id); }

  update(dt) {
    const g = this.game, w = g.world; w.adrift = g.mode === 'title'; if (dt > 0) this._build(1); if (this.made.size > KEEP) this._drop();
    this.t = (this.t || 0) + dt; this.uSpin.value = (this.t * TAU / 13) % TAU; this.uLamps.value = ENV.lamps; const cam = g.camera.position;
    for (const m of this.made.values()) {
      const p = m.p, x = p.X, z = p.Z + g.wave.drift, d = Math.hypot(x - cam.x, z - cam.z), on = d < FAR; m.body.visible = on; if (m.lamps) m.lamps.visible = on && ENV.lamps > 0.02; if (!on) continue; m.seen = this.t; const far = d > GONE - 20;
      m.body.material = far ? this.haze : this.solid; m.body.renderOrder = far ? -8 : 0.005; m.body.position.set(x, 0, z); m.body.updateMatrix(); if (m.lamps) { m.lamps.position.set(x, 0, z); m.lamps.updateMatrix(); if (m.lamps.visible) m.wall = damp(m.wall, this._wall(cam, x, z, d - p.r), 4, dt); }
    }
    this._tell();
  }
  // How steeply we have to look up to see over the waves between here and there: a lamp lower than that lays no light on our side of them
  _wall(cam, x, z, reach) {
    const w = this.game.wave, dz = z - cam.z, d = Math.hypot(x - cam.x, dz); let s = -1; if (Math.abs(dz) < 1) return s;
    for (let k = Math.ceil(Math.min(z, cam.z) / GAP); k * GAP < Math.max(z, cam.z); k++) { const f = (k * GAP - cam.z) / dz, far = f * d; if (far > 6 && far < reach) s = Math.max(s, (0.9 * w.height(cam.x + (x - cam.x) * f, k) - cam.y) / far); } return s;
  }
  // The nearest rocks with their heights, in the travelling frame, for landMirror below. Every pixel of the sea goes through
  // this list, so it holds only what moving water can show: a rock thinner than a degree is lost in the ripples. It grows
  // into the mirror as it comes nearer. uRockUp: no ray from the water within 60 m of the lens can meet a rock if it climbs
  // steeper than this, and most of what fills the screen is such water, looking up into empty sky.
  _tell() {
    const w = this.game.world, r = this.game.rider, cam = this.game.camera.position, drift = this.game.wave.drift, R = this.u.uRocks.value, a = this.lite ? 0.030 : 0.012, b = this.lite ? 0.045 : 0.020; let n = 0, up = 0;
    for (const p of w.land) { if (p.dist > 900) break; for (const q of p.rocks) { const z = q.Z + drift, k = smooth(a, b, q.r / Math.max(1, Math.hypot(q.X - r.x, z - r.p.z))); if (k > 0 && n < R.length) { R[n++].set(q.X, z, q.r * k, q.h * k); up = Math.max(up, q.h * k / Math.max(1, Math.hypot(q.X - cam.x, z - cam.z) - q.r * k - 72)); } } }
    this.u.uRockN.value = n; this.u.uRockUp.value = up;
  }
}

// How the water sees the land. For a reflected ray r from the point p: what colour the land shows there, and in .a how
// much of the sky it hides. Every rock is one rounded peak, which is as much as moving water lets through. Needs the
// uniforms in `islands.u` next to those of ENV.u, and SKY_GLSL in front of it.
export const ISLAND_GLSL = /* glsl */`
uniform vec4 uRocks[8]; uniform int uRockN; uniform float uRockUp; uniform vec3 uRock,uRockLit,uLeaf;
vec4 landMirror(vec3 p,vec3 r){
  float l=max(length(r.xz),1e-4),up=max(r.y,0.0)/l,cov=0.0,at=0.0,big=0.0; vec2 d=r.xz/l,o=p.xz-uCam.xz; if(up>uRockUp&&dot(o,o)<3600.0) return vec4(0.0);
  for(int i=0;i<8;i++){ if(i>=uRockN) break; vec4 q=uRocks[i]; vec2 v=q.xy-p.xz; float t=dot(v,d); if(t<=0.0||up*t>q.w) continue;
    float y=up*t/q.w,wide=q.z*(1.0-pow(y,clamp(q.w/q.z,0.9,5.0))),soft=0.6+0.012*t+0.34*q.z*smoothstep(0.0,0.5,y),k=smoothstep(wide+soft,wide-soft,abs(v.x*d.y-v.y*d.x))*smoothstep(1.0,0.4,y); /* it dissolves upward: a ripple that catches only the top of the hill must not cut a hole in the sky */ if(k>cov){ cov=k; at=t; big=q.z; } }
  if(cov<0.004) return vec4(0.0);
  float lit=0.5-0.5*dot(d,normalize(uSunDir.xz)); vec3 c=mix(uRock*uAmb,uRockLit*(0.35+0.4*uAmb),lit*lit); c=mix(c,uLeaf*uAmb,0.55*smoothstep(26.0,50.0,big)); vec3 h=p+vec3(d.x,up,d.y)*at; return vec4(applyFog(c,uCam+(h-uCam)*0.7),cov); }`;
