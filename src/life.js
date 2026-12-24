// LIFE. The creatures that make the sea feel inhabited.
// ---------------------------------------------------------------------------
// Rewards for staying out: rare enough to feel like luck, a little more often
// as flow rises. Four cheap renderers do all of it, each one draw call:
//
//   Flock   birds: one instanced mesh, wings folded in the vertex shader
//   Bodies  dolphins / flying fish / whale: lofted meshes that bend and beat
//   Decals  what you see THROUGH the water: soft silhouettes laid on the wave
//           surface in (x,u) space, so they glide inside the backlit face, plus
//           glowing trails and jellyfish at night and foam rings after a splash
//   Puffs   breath, splashes, drips
//
// The wave frame: x is ground-fixed, open water streams toward +z at wave.flow.
// Creatures that travel with the rider follow a smoothed copy of their pace, so
// they feel like company and never like something bolted to the camera.
//
//   life.trigger('pelicans'|'dolphins'|'burst'|'fish'|'flyingfish'|'turtle'|'whale'|'boat'|'jellies')
//   bus 'life'       {kind, p}        something begins (once per visit)
//   bus 'lifeSplash' {kind, size, p}  a body meets the water (size 0..1)
import * as THREE from 'three';
import { ENV, SKY_GLSL } from './env.js';
import { WAVE_GLSL } from './ocean.js';
import { noiseTexture } from './noise.js';
import { Wave, U } from './wave.js';
import { clamp, sat, lerp, smooth, damp, noise1, TAU, v3 } from './mathx.js';

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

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
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(this.w, 1)); g.setIndex(this.i); g.computeVertexNormals(); return g; }
}
const curve3 = (a, b, c, t) => a * (1 - t) * (1 - t) + 2 * b * t * (1 - t) + c * t * t; // quadratic bezier

function dolphinGeometry() { // 2.6 m, nose at +x
  const b = new Build(); b.loft([[1.30, -0.045, 0.012, 0.010, 0.010], [1.27, -0.045, 0.032, 0.024, 0.024], [1.16, -0.038, 0.046, 0.034, 0.036], [1.05, -0.030, 0.060, 0.044, 0.048], [0.99, -0.015, 0.098, 0.092, 0.070], [0.91, 0.0, 0.135, 0.148, 0.100], [0.78, 0.0, 0.180, 0.200, 0.150], [0.55, 0.0, 0.228, 0.245, 0.212], [0.25, 0.0, 0.252, 0.268, 0.250], [-0.05, 0.0, 0.245, 0.265, 0.248], [-0.35, 0.0, 0.200, 0.232, 0.212], [-0.65, 0.0, 0.132, 0.176, 0.152], [-0.90, 0.0, 0.070, 0.118, 0.098], [-1.08, 0.0, 0.036, 0.070, 0.058], [-1.20, 0.0, 0.022, 0.030, 0.028]], 14);
  // dorsal: swept, hooked
  b.fin((t, s) => { const le = curve3(0.10, -0.16, -0.42, t), te = curve3(-0.34, -0.26, -0.42, t); return [lerp(le, te, s), 0.235 + 0.36 * curve3(0, 0.62, 1, t), 0]; }, [0, 0, 0.028], 6, 4);
  for (const m of [1, -1]) {
    b.fin((t, s) => { const le = curve3(0.62, 0.52, 0.16, t), te = curve3(0.36, 0.26, 0.16, t); return [lerp(le, te, s), -0.12 - 0.26 * t, m * (0.17 + 0.32 * curve3(0, 0.6, 1, t))]; }, [0, 0.02, 0], 5, 3);
    b.fin((t, s) => { const le = curve3(-1.02, -1.10, -1.40, t), te = curve3(-1.22, -1.24, -1.40, t); return [lerp(le, te, s), 0.0, m * 0.40 * curve3(0, 0.62, 1, t)]; }, [0, 0.02, 0], 5, 3);
  }
  return b.geometry();
}
function whaleGeometry() { // humpback, 13 m, same proportions of parameter space as the dolphin (scaled by the instance)
  const b = new Build(); b.loft([[6.6, -0.35, 0.10, 0.05, 0.10], [6.45, -0.35, 0.50, 0.20, 0.42], [5.9, -0.30, 0.95, 0.42, 0.85], [5.0, -0.18, 1.30, 0.72, 1.25], [3.6, 0.0, 1.58, 1.05, 1.62], [2.0, 0.0, 1.66, 1.32, 1.72], [0.2, 0.0, 1.52, 1.40, 1.52], [-1.6, 0.0, 1.16, 1.22, 1.16], [-3.4, 0.0, 0.70, 0.90, 0.76], [-4.8, 0.0, 0.36, 0.58, 0.46], [-5.7, 0.0, 0.17, 0.30, 0.24], [-6.1, 0.0, 0.10, 0.14, 0.12]], 16);
  b.fin((t, s) => [lerp(curve3(-1.3, -1.8, -2.5, t), curve3(-2.5, -2.4, -2.5, t), s), 1.15 + 0.55 * t, 0], [0, 0, 0.12], 4, 3);
  for (const m of [1, -1]) {
    b.fin((t, s) => { const le = curve3(3.7, 3.0, 0.7, t), te = curve3(2.5, 1.7, 0.5, t); return [lerp(le, te, s) + 0.07 * Math.sin(t * 22) * (1 - s), -0.75 - 0.9 * t, m * (1.25 + 3.7 * curve3(0, 0.6, 1, t))]; }, [0, 0.12, 0], 10, 3);
    b.fin((t, s) => { const le = curve3(-5.3, -5.7, -7.2, t), te = curve3(-6.3, -6.5, -7.2, t); return [lerp(le, te, s), 0, m * 2.25 * curve3(0, 0.6, 1, t)]; }, [0, 0.10, 0], 7, 3);
  }
  return b.geometry();
}
function flyfishGeometry() { // unit length ~1
  const b = new Build(); b.loft([[0.50, 0, 0.008, 0.008, 0.008], [0.42, 0, 0.05, 0.05, 0.05], [0.22, 0, 0.075, 0.08, 0.08], [-0.05, 0, 0.065, 0.075, 0.08], [-0.30, 0, 0.03, 0.045, 0.045], [-0.42, 0, 0.012, 0.025, 0.025]], 8);
  for (const m of [1, -1]) { b.fin((t, s) => [lerp(0.20 - 0.22 * t * t, curve3(-0.02, -0.46, -0.06, t), s), 0.04 + 0.10 * t, m * (0.05 + 0.54 * t)], [0, 0.006, 0], 8, 3, 2 * m); b.fin((t, s) => [lerp(-0.18 - 0.08 * t, curve3(-0.25, -0.40, -0.29, t), s), -0.01, m * (0.03 + 0.19 * t)], [0, 0.005, 0], 4, 2, 2 * m); }
  b.fin((t, s) => [lerp(-0.38 - 0.18 * t, -0.42 - 0.17 * t, s), 0.02 + 0.13 * t, 0], [0, 0, 0.008], 3, 2, 1); b.fin((t, s) => [lerp(-0.37 - 0.20 * t, -0.43 - 0.15 * t, s), -0.02 - 0.15 * t, 0], [0, 0, 0.008], 3, 2, 1);
  return b.geometry();
}
// Bird. aW = signed span 0..1 (beyond 1 for the finger tips); z is rebuilt in the shader.
function birdGeometry() {
  const b = new Build();
  b.loft([[0.86, 0.000, 0.004, 0.004, 0.006], [0.81, 0.004, 0.015, 0.010, 0.016], [0.62, 0.040, 0.026, 0.016, 0.052], [0.49, 0.080, 0.036, 0.026, 0.056], [0.42, 0.105, 0.056, 0.056, 0.066], [0.35, 0.098, 0.058, 0.060, 0.105], [0.28, 0.050, 0.086, 0.082, 0.110], [0.18, 0.010, 0.112, 0.092, 0.118], [0.0, 0.0, 0.128, 0.098, 0.128], [-0.20, 0.0, 0.104, 0.080, 0.096], [-0.38, 0.010, 0.066, 0.046, 0.046], [-0.50, 0.018, 0.090, 0.014, 0.014], [-0.62, 0.020, 0.105, 0.006, 0.006]], 8);
  const lead = (s) => 0.24 + 0.085 * Math.sin(Math.min(1, s / 0.45) * Math.PI * 0.5) - 0.24 * Math.max(0, s - 0.42) ** 1.35 * 1.6, chord = (s) => lerp(0.37, 0.31, smooth(0, 0.4, s)) * lerp(1, 0.62, smooth(0.45, 0.95, s));
  for (const m of [1, -1]) {
    const n = 12, base = b.w.length; for (let i = 0; i <= n; i++) { const s = i / n * 0.86, c = chord(s), l = lead(s); for (let j = 0; j <= 3; j++) { const q = j / 3; b.v(l - c * q, 0.055 + 0.035 * Math.sin(Math.PI * Math.pow(q, 0.6)) * (1 - 0.6 * s), 0, m * Math.max(s, 0.002)); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = base + i * 4 + j, c = a + 4; m > 0 ? b.i.push(a, a + 1, c, a + 1, c + 1, c) : b.i.push(a, c, a + 1, a + 1, c, c + 1); }
    // primaries: five separate finger feathers give the big-bird silhouette
    const s0 = 0.84, c0 = chord(s0), l0 = lead(s0); for (let k = 0; k < 5; k++) { const x0 = l0 - c0 * (k + 0.5) / 5, len = 0.20 - 0.018 * (k - 1) * (k - 1) * 0.6 - 0.018 * k, sw = 0.03 - 0.085 * k * 0.55, hw = c0 * 0.115; const q = b.v(x0 + hw, 0.066, 0, m * s0), r = b.v(x0 - hw, 0.058, 0, m * s0), t = b.v(x0 + sw + hw * 0.55, 0.062, 0, m * (s0 + len * 0.72)), u = b.v(x0 + sw - hw * 0.75, 0.060, 0, m * (s0 + len * 0.68)), v = b.v(x0 + sw * 1.45, 0.061, 0, m * (s0 + len)); m > 0 ? b.i.push(q, r, t, r, u, t, t, u, v) : b.i.push(q, t, r, r, t, u, t, v, u); }
  }
  return b.geometry();
}
function boatGeometry() { // 11 m sloop, waterline at y=0, bow +x. w: 0 hull, 1 sail, 2 lantern billboard, 3 glow path on the water
  const b = new Build(); b.loft([[5.6, 1.25, 0.02, 0.05, 0.10], [4.2, 0.85, 0.75, 0.32, 0.95], [1.5, 0.75, 1.45, 0.28, 1.05], [-2, 0.75, 1.5, 0.28, 1.05], [-4.6, 0.85, 1.15, 0.26, 0.7]], 10); b.loft([[1.4, 1.15, 0.05, 0.05, 0.1], [1.1, 1.2, 0.8, 0.42, 0.1], [-1.8, 1.2, 0.85, 0.42, 0.1], [-2.0, 1.15, 0.8, 0.05, 0.1]], 8);
  b.loft([[0.55, 7.4, 0.07, 6.6, 6.6], [0.41, 7.4, 0.07, 6.6, 6.6]], 6); // mast
  const sail = (p) => { const n = 7, o = b.w.length; for (let i = 0; i <= n; i++) for (let j = 0; j <= 4; j++) { const q = p(i / n, j / 4); b.v(q[0], q[1], q[2], 1); } for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = o + i * 5 + j; b.i.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } };
  sail((h, c) => { const foot = 4.9 * (1 - h) ** 0.86; return [0.4 - foot * c, 2.3 + 11.2 * h, 0.75 * Math.sin(Math.PI * c) * (1 - h * 0.7) + foot * c * 0.22]; });
  sail((h, c) => { const luff = 5.3 - 4.9 * h, foot = 4.3 * (1 - h); return [luff - foot * c, 1.4 + 10.4 * h - 0.2 * c, 0.6 * Math.sin(Math.PI * c) * (1 - h) + foot * c * 0.24]; });
  for (const w of [2, 3]) { const o = b.w.length; b.v(-1, -1, 0, w); b.v(1, -1, 0, w); b.v(1, 1, 0, w); b.v(-1, 1, 0, w); b.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  return b.geometry();
}

// Signed distance silhouettes, baked once: R dolphin, G fish, B turtle
const SX = 1.12, SY = 0.86, SR = 0.24;
function silhouettes(w = 112, h = 86) {
  const dolphin = [1, -0.02, 0.93, 0.0, 0.85, 0.015, 0.79, 0.045, 0.72, 0.115, 0.6, 0.17, 0.4, 0.212, 0.15, 0.225, 0.03, 0.222, -0.05, 0.29, -0.14, 0.365, -0.27, 0.42, -0.235, 0.33, -0.215, 0.245, -0.2, 0.198, -0.4, 0.148, -0.6, 0.088, -0.76, 0.045, -0.86, 0.07, -1.0, 0.15, -0.955, 0.05, -0.925, 0.0, -0.97, -0.06, -1.0, -0.12, -0.86, -0.05, -0.76, -0.022, -0.55, -0.075, -0.3, -0.145, 0, -0.19, 0.2, -0.2, 0.17, -0.29, 0.1, -0.38, 0.24, -0.33, 0.37, -0.205, 0.55, -0.155, 0.7, -0.105, 0.8, -0.066, 0.9, -0.058, 1, -0.045];
  const fish = [1, 0, 0.8, 0.09, 0.5, 0.18, 0.2, 0.225, -0.05, 0.28, -0.12, 0.2, -0.5, 0.085, -0.7, 0.05, -1, 0.27, -0.88, 0, -1, -0.27, -0.7, -0.05, -0.5, -0.085, -0.1, -0.2, 0.05, -0.27, 0.2, -0.215, 0.5, -0.17, 0.8, -0.09];
  const half = [0.7, 0, 0.67, 0.065, 0.57, 0.09, 0.46, 0.085, 0.44, 0.19, 0.42, 0.33, 0.3, 0.58, 0.1, 0.78, 0.03, 0.8, 0.05, 0.7, 0.13, 0.5, 0.17, 0.35, 0.05, 0.325, -0.15, 0.29, -0.32, 0.2, -0.42, 0.24, -0.58, 0.34, -0.63, 0.3, -0.56, 0.18, -0.5, 0.09, -0.62, 0.0]; const turtle = half.slice(); for (let i = half.length / 2 - 2; i > 0; i--) turtle.push(half[i * 2], -half[i * 2 + 1]);
  const sd = (P, x, y) => { let d = 1e9, s = 1; const n = P.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = P[i * 2], ay = P[i * 2 + 1], bx = P[j * 2], by = P[j * 2 + 1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = sat((wx * ex + wy * ey) / (ex * ex + ey * ey)), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy); if ((y >= ay) !== (y >= by) && x < ax + (bx - ax) * (y - ay) / (by - ay)) s = -s; } return -s * Math.sqrt(d); }; // inside > 0
  const D = new Uint8Array(w * h * 4), e = (v) => Math.round(255 * sat(0.5 + v / (2 * SR))); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = ((i + 0.5) / w * 2 - 1) * SX, y = ((j + 0.5) / h * 2 - 1) * SY, k = (j * w + i) * 4; D[k] = e(sd(dolphin, x, y)); D[k + 1] = e(sd(fish, x, y)); D[k + 2] = e(sd(turtle, x, y)); D[k + 3] = 255; }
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

// One instanced draw. Attributes: iP (position, scale) · iR (yaw, pitch, roll, tint) · iK (shader specific)
class Instanced {
  constructor(scene, geo, max, vert, frag, uniforms = {}, mat = {}) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); this.max = max; this.n = 0;
    for (const k of ['P', 'R', 'K']) { const a = this[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('i' + k, a); }
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...ENV.u, ...uniforms }, vertexShader: SKY_GLSL + 'attribute float aW; attribute vec4 iP,iR,iK;' + TURN + vert, fragmentShader: SKY_GLSL + LIT + frag, side: THREE.DoubleSide, ...mat });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; g.instanceCount = 0; scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  add(x, y, z, s, a, b, c, d, e, f, g, h) { if (this.n >= this.max) return; const k = this.n++ * 4, P = this.P.array, R = this.R.array, K = this.K.array; P[k] = x; P[k + 1] = y; P[k + 2] = z; P[k + 3] = s; R[k] = a; R[k + 1] = b; R[k + 2] = c; R[k + 3] = d; K[k] = e; K[k + 1] = f; K[k + 2] = g; K[k + 3] = h; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.P.needsUpdate = this.R.needsUpdate = this.K.needsUpdate = true; } }
}
// iK: arch (rad per unit length, + = back convex), beat phase, beat amplitude, flutter
const BODY_VS = /* glsl */`varying vec3 vP,vN; varying vec2 vL; varying float vW; uniform float uL; void main(){
  vec3 q=position,n=normal; float x=q.x/uL; float t=clamp((0.45-x)/1.5,0.0,1.0); float k=iK.x; float ph=iK.y+x*2.4; float und=iK.z*t*t*sin(ph),da=iK.z*(1.7*t*t*cos(ph)*2.4*0.5-1.3*t*sin(ph)); // arch + tail beat
  float a=-k*x+da; vec2 c=abs(k)>1e-3?vec2(sin(k*x)/k,-(1.0-cos(k*x))/k):vec2(x,0.0); float ca=cos(a),sa=sin(a); if(abs(aW)>1.5) q.y+=abs(q.z)*iK.w;
  vec2 yy=vec2(-sa,ca)*q.y; q=vec3(c.x*uL+yy.x,(c.y+und)*uL+yy.y,q.z); n=vec3(n.x*ca-n.y*sa,n.x*sa+n.y*ca,n.z);
  vL=position.xy/uL; vW=aW; vP=turn(q*iP.w,iR.xyz)+iP.xyz; vN=turn(n,iR.xyz); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
const BODY_FS = /* glsl */`varying vec3 vP,vN; varying vec2 vL; varying float vW; uniform float uKind; uniform vec4 uTone; void main(){ vec3 n=normalize(vN);
  vec3 dark=mix(uTone.rgb,uDeep,0.35); vec3 belly=vec3(0.40,0.43,0.46); float y=vL.y*uTone.w; float cs=smoothstep(0.02,-0.55,y-0.18*smoothstep(0.2,-0.6,vL.x)); if(vW>0.5&&vW<1.5) cs*=uKind>1.5?0.55:0.15;
  vec3 alb=mix(dark,belly,cs); if(uKind>1.5&&vW<0.5) alb*=1.0-0.35*cs*smoothstep(0.35,0.65,abs(fract(vN.z*0.0+vL.y*46.0)-0.5)*2.0)*step(0.0,vL.x); float thin=0.0; if(abs(vW)>1.5){ alb=mix(uFoam*0.75,uWater,0.25); thin=1.2; }
  vec3 c=lit(alb,n,vP,uKind>0.5&&uKind<1.5?0.7:1.0,thin); vec3 fc=applyFog(c,vP); if(uKind>1.5) fc=mix(c,fc,0.20); gl_FragColor=vec4(fc,1.0); }`;

// iK: wing phase, wing amplitude, kind (0 pelican .. 1 gull), wing set (glide angle)
const BIRD_VS = /* glsl */`varying vec3 vP,vN; varying vec3 vL; varying float vW,vG; void main(){
  vec3 q=position,n=normal; float g=iK.z,s=abs(aW),m=sign(aW); if(aW==0.0){ if(q.x>0.42) q.x=0.42+(q.x-0.42)*mix(1.0,0.34,g); q.yz*=mix(1.0,0.86,g); }
  else { float L=mix(1.22,1.10,g); float a1=mix(0.10,0.30,g)+iK.w+iK.y*0.80*sin(iK.x),a2=mix(-0.13,-0.20,g)+iK.w*0.4+iK.y*0.95*sin(iK.x-0.85); float e=min(s,0.42),o=max(s-0.42,0.0); q.x=mix(q.x,0.10+(q.x-0.10)*0.72-0.16*o,g)-o*iK.y*0.22*max(cos(iK.x-0.4),0.0);
    float a=mix(a1,a2,smoothstep(0.34,0.50,s)); q.z=m*L*(cos(a1)*e+cos(a2)*o)+m*0.05; q.y+=L*(sin(a1)*e+sin(a2)*o)+0.10*o*o; n=vec3(0.05,cos(a),-m*sin(a)); }
  vL=vec3(q.x,q.y,s); vW=aW; vG=g; vP=turn(q*iP.w,iR.xyz)+iP.xyz; vN=turn(n,iR.xyz); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
const BIRD_FS = /* glsl */`varying vec3 vP,vN; varying vec3 vL; varying float vW,vG; void main(){ float s=vL.z; vec3 pel=mix(vec3(0.20,0.175,0.16),vec3(0.10,0.09,0.09),smoothstep(0.45,0.8,s)); if(vW==0.0) pel=mix(pel,vec3(0.62,0.52,0.40),smoothstep(0.30,0.42,vL.x)); vec3 gull=vW==0.0?vec3(0.85):mix(vec3(0.62,0.66,0.70),vec3(0.12),smoothstep(0.86,0.98,s)); vec3 alb=mix(pel,gull,vG);
  vec3 c=lit(alb,normalize(vN),vP,0.10,vW==0.0?0.0:mix(0.16,0.5,vG)); gl_FragColor=vec4(applyFog(c,vP),1.0); }`;

// iP: x, u, half length (m), heading in the face (rad) · iR: kind, beat phase, opacity, softness · iK: glow, seed/age, trail (half lengths), metres per u
// kinds: 0 dolphin 1 fish 2 turtle 3 jellyfish 4 foam ring
const DECAL_VS = WAVE_GLSL + /* glsl */`varying vec2 vL; varying vec4 vR,vK; varying vec3 vP; void main(){ float tr=iK.z; vec2 l=vec2(position.x<0.0?position.x*(1.16+tr):position.x*1.16,position.y*(iR.x>2.5?1.16:0.9)); vL=l; vR=iR; vK=iK; vec2 d=l*iP.z; float c=cos(iP.w),s=sin(iP.w); d=vec2(d.x*c-d.y*s,d.x*s+d.y*c); vec3 p,n; waveAt(iP.x+d.x,iP.y+d.y/max(iK.w,0.05),p,n); vec3 v=uCam-p; if(dot(n,v)<0.0) n=-n; vP=p+n*0.03; vP+=normalize(v)*(0.04+0.004*length(v)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`;
const DECAL_FS = /* glsl */`uniform sampler2D tS,tN; varying vec2 vL; varying vec4 vR,vK; varying vec3 vP;
  float sd(vec2 l,int c){ vec2 q=l/vec2(${SX.toFixed(2)},${SY.toFixed(2)}); vec2 k=clamp(q,-0.985,0.985); vec4 t=texture2D(tS,k*0.5+0.5); float v=c==0?t.r:c==1?t.g:t.b; return (v-0.5)*${(2 * SR).toFixed(2)}-length((q-k)*vec2(1.12,0.86)); }
  void main(){ vec2 l=vL; float kind=vR.x,a=0.0; vec3 glow=vec3(0.0); vec3 bio=vec3(0.035,0.44,0.70); float fade=smoothstep(1.16+vK.z,0.9+vK.z*0.55,-l.x); vec3 col=(uDeep*0.42+uWater*0.05)*(0.35+0.65*uAmb);
  if(kind<2.5){ int c=int(kind+0.5); if(c==2){ float f=max(abs(l.y)-0.17,0.0); l.x+=sin(vR.y)*f*0.75*step(-0.1,l.x+0.2); } else { float t=clamp((0.4-l.x)/1.5,0.0,1.3); l.y-=t*t*0.17*sin(vR.y+l.x*2.4); }
    float d=sd(l,c); float b=vR.w; a=smoothstep(-b,b*0.7,d)*vR.z;
    if(vK.x>0.001){ // living light: a thin skin of sparks around the body and a comet tail that shivers apart
      float body=smoothstep(-0.05,0.13,d); float halo=exp(-pow(min(d,0.0)/0.085,2.0)); vec2 w=vec2(l.x*0.16+vK.y,l.y*0.42+vK.y*3.0); float n=texture2D(tN,w*vec2(3.1,5.2)).b,n2=texture2D(tN,w*vec2(0.55,1.0)+vec2(uTime*0.04,0.3)).r; float back=smoothstep(0.35,-1.1,l.x);
      float wid=0.075+0.06*max(-l.x-0.3,0.0),y=l.y-0.14*(n2-0.5)*back; float tail=exp(-pow(y/wid,2.0))*back*fade*(0.35+0.9*smoothstep(0.35,0.70,n2)); float speck=smoothstep(0.60,0.74,n)*exp(-pow(y/(wid*2.4),2.0))*back*fade*(1.0-body);
      float skin=body*(0.34+0.62*smoothstep(-0.7,1.0,l.x)*(0.7+0.7*(n-0.35))); glow=(mix(bio,vec3(0.20,0.72,0.92),0.55*body)*(skin+0.24*halo*(1.0-body))+bio*(tail*0.26*(1.0-body)+speck*0.34))*vK.x*vR.z; a*=1.0-0.45*vK.x; } }
  else if(kind<3.5){ // jellyfish: bell, rim beads, trailing threads; +y is up the face
    float ph=vR.y,pu=0.5+0.5*sin(ph); vec2 q=l; q.x*=1.0+0.16*pu; q.y-=0.28; float r=length(q*vec2(1.0,1.15-0.12*pu)); float bell=smoothstep(0.50,0.44,r)*smoothstep(-0.16,-0.08,q.y+0.10*cos(q.x*16.0)*0.25); float shell=smoothstep(0.30,0.48,r)*bell; float halo=exp(-r*r*3.4); float tx=q.x+0.05*sin(q.y*9.0+ph*1.3+vK.y*9.0); float th=(smoothstep(0.035,0.0,abs(abs(tx)-0.10))+smoothstep(0.03,0.0,abs(abs(tx)-0.27))*0.7+smoothstep(0.03,0.0,abs(tx))*0.6)*smoothstep(-1.15,-0.12,q.y)*smoothstep(0.02,-0.12,q.y);
    glow=mix(bio,vec3(0.30,0.52,0.80),vK.y)*(shell*1.1+bell*0.35+th*0.42+halo*0.16*(0.6+0.4*pu))*vR.z*vK.x; }
  else { // foam: the pale boil a body leaves behind; it opens, thins into lace and is gone
    float t=vK.y; vec4 n=texture2D(tN,l*0.36+vR.y),m=texture2D(tN,l*0.95+vR.y*1.7); float r=length(l)*(1.0+(n.r-0.5)*0.9); float R=mix(0.30,0.95,1.0-pow(1.0-t,2.0)); float body=smoothstep(R,R*0.35,r)*(1.0-0.55*t*smoothstep(0.5,0.0,r/R)); float f=body*(0.62+m.a*0.45+1.1*(m.b-0.5)+0.5*(n.b-0.5))-0.12-0.80*t; a=smoothstep(0.0,0.75,f)*0.60*vR.z; col=uFoam*(0.38+0.55*uAmb)+uSunCol*0.05; glow=bio*vK.x*a*0.7; }
  float fg=fogOf(vP); col=applyFog(col,vP); gl_FragColor=vec4(col*a+glow*fg,a); if(a<0.003&&dot(glow,vec3(1.0))<0.002) discard; }`;

const PUFF_VS = /* glsl */`attribute vec4 aP; uniform float uPx; varying float vA,vS,vM; varying vec3 vP; void main(){ vec4 m=viewMatrix*vec4(position,1.0); vA=aP.x; vM=aP.z; vS=aP.w; vP=position; float s=aP.y*uPx*projectionMatrix[1][1]*0.5/max(0.3,-m.z); vA*=min(1.0,s*0.8); gl_PointSize=clamp(s,1.5,420.0); gl_Position=projectionMatrix*m; }`;
const PUFF_FS = /* glsl */`uniform sampler2D tN; varying float vA,vS,vM; varying vec3 vP; void main(){ vec2 q=gl_PointCoord*2.0-1.0; float r=dot(q,q); if(r>1.0) discard; vec3 V=normalize(vP-uCam); float b=pow(max(dot(V,uSunDir),0.0),3.0); float a=(1.0-r); if(vM>0.5){ float n=texture2D(tN,q*0.21+vS*7.0).r,n2=texture2D(tN,q*0.55+vS*3.0).b; a=a*a*smoothstep(0.42,0.95,n*0.8+n2*0.35+a*0.22)*0.55; } else a=smoothstep(0.0,0.45,a);
  vec3 c=uFoam*(0.30+0.55*uAmb)+uSunCol*(vM>0.5?0.06+0.30*b*r:0.10+0.60*b); c=mix(c,applyFog(c,vP),vM>0.5?0.45:0.8); gl_FragColor=vec4(c,a*vA); }`;

class Puffs { // drops (mist=0) and vapour (mist=1)
  constructor(scene, n) {
    this.n = n; this.p = new Float32Array(n * 3); this.a = new Float32Array(n * 4); this.v = new Float32Array(n * 3); this.t = new Float32Array(n); this.max = new Float32Array(n); this.s = new Float32Array(n); this.i = 0; this.live = 0;
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aP', new THREE.BufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
    this.uPx = { value: 600 }; this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...ENV.u, uPx: this.uPx, tN: { value: noiseTexture() } }, vertexShader: PUFF_VS, fragmentShader: SKY_GLSL + PUFF_FS, transparent: true, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, life, mist = 0) { const i = this.i = (this.i + 1) % this.n, k = i * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.s[i] = size; this.t[i] = this.max[i] = life; this.a[i * 4 + 2] = mist; this.a[i * 4 + 3] = Math.random(); this.live = Math.max(this.live, life); }
  // a body of size s metres meets the water with velocity v
  splash(x, y, z, vx, vz, s, n) { for (let k = 0; k < n; k++) { const a = rnd(TAU), r = Math.sqrt(rnd()), up = s * rnd(1.2, 3.4) * (1 - 0.45 * r); this.add(x + Math.cos(a) * s * 0.35 * r, y + 0.05, z + Math.sin(a) * s * 0.25 * r, vx * rnd(0.55, 0.85) + Math.cos(a) * s * 1.3 * r, up, vz * rnd(0.3, 0.7) + Math.sin(a) * s * 1.3 * r, s * rnd(0.018, 0.055), rnd(0.45, 0.95)); } for (let k = 0; k < n * 0.16; k++) this.add(x + rnd(-0.6, 0.6) * s, y + 0.1, z + rnd(-0.5, 0.5) * s, vx * 0.55 + rnd(-1, 1), s * rnd(0.6, 2.0), vz * 0.4 + rnd(-0.8, 0.8), s * rnd(0.4, 0.9), rnd(0.5, 1.1), 1); }
  update(dt) { this.live -= dt; if (this.live <= 0) { this.mesh.visible = false; return; } this.mesh.visible = true; for (let i = 0; i < this.n; i++) { const k = i * 3, a = i * 4; if (this.t[i] <= 0) { this.a[a] = 0; continue; } this.t[i] -= dt; const q = Math.max(0, this.t[i] / this.max[i]), m = this.a[a + 2]; this.v[k + 1] -= (m ? 1.1 : 9.4) * dt; const d = Math.exp(-(m ? 1.5 : 0.5) * dt); this.v[k] *= d; this.v[k + 1] *= m ? d : 1; this.v[k + 2] *= d; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt; this.a[a] = m ? smooth(0, 0.6, q) * smooth(1, 0.88, q) * 0.8 : smooth(0, 0.35, q); this.a[a + 1] = this.s[i] * (m ? 1.9 - 0.9 * q : 1); } this.g.attributes.position.needsUpdate = this.g.attributes.aP.needsUpdate = true; }
}

// ------------------------------------------------------------------- the sea
// how long between visits (s) at zero flow and at full flow, and what each needs
const PLAN = {
  pelicans:   { gap: [85, 58], first: 9, day: true, solo: 12 },
  fish:       { gap: [62, 42], first: 26, solo: 9, open: true },
  turtle:     { gap: [140, 105], first: 64, solo: 12, open: true },
  dolphins:   { gap: [150, 92], first: 44, flow: 0.16, solo: 24, open: true },
  burst:      { gap: [210, 125], first: 95, flow: 0.42, solo: 24, open: true },
  whale:      { gap: [300, 220], first: 130, solo: 18, low: true },
  jellies:    { gap: [30, 18], first: 4, night: true, solo: 0 },
  boat:       { gap: [90, 90], first: 2, solo: 0 },
};

export class Life {
  constructor(game) {
    this.game = game; const s = game.scene, hi = game.quality.high, tN = { value: noiseTexture() };
    this.birds = new Instanced(s, birdGeometry(), 14, BIRD_VS, BIRD_FS);
    const body = (geo, max, L, kind, tone) => new Instanced(s, geo, max, BODY_VS, BODY_FS, { uL: { value: L }, uKind: { value: kind }, uTone: { value: new THREE.Vector4(...tone) } });
    this.dolph = body(dolphinGeometry(), 5, 1.3, 0, [0.085, 0.115, 0.15, 4.2]); this.fly = body(flyfishGeometry(), 14, 0.5, 1, [0.06, 0.16, 0.24, 5]); this.wh = body(whaleGeometry(), 1, 6.6, 2, [0.045, 0.055, 0.07, 3.6]);
    const grid = new THREE.PlaneGeometry(2, 2, 14, 4); grid.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(grid.attributes.position.count), 1));
    this.dec = new Instanced(s, grid, 96, DECAL_VS, DECAL_FS, { ...game.ocean.u, tS: { value: silhouettes() }, tN }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); this.dec.mesh.renderOrder = 1;
    this.puffs = new Puffs(s, hi ? 420 : 240); this._boat(s);
    this.s = Wave.newSample(); this.q = v3(); this.x = 0; this.vx = 11; this.t = 0; this.busy = 0; this.inited = false;
    this.next = {}; for (const k in PLAN) this.next[k] = PLAN[k].first * rnd(0.85, 1.25);
    this.peli = { on: false, t: 0, lead: 0, n: 0, b: Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0, vy: 0, vz: 0, ph: 0, amp: 0, roll: 0, sx: 0, sz: 0, dip: 9 })) };
    this.gull = Array.from({ length: 5 }, (_, i) => ({ a: rnd(TAU), r: rnd(9, 19), h: rnd(11, 20), w: rnd(0.32, 0.5) * (i % 2 ? 1 : -1), cx: rnd(-26, 26), cz: rnd(-30, 14), ph: rnd(TAU), amp: 0, k: rnd(9) })); this.gullA = 0;
    this.pod = Array.from({ length: 5 }, (_, i) => ({ on: false, i, mode: 'swim', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, u: 8, t: 0, wait: 0, ph: rnd(TAU), arch: 0, yaw: 0, pitch: 0, roll: 0, size: 1.15, leaps: 0, ox: 0, oz: 0, a: 0, h: -1, inWater: true, drip: 0 })); this.podT = 0; this.podKind = '';
    this.shoal = { on: false, t: 0, x: 0, u: 9.9, flee: 0, a: 0, f: Array.from({ length: hi ? 34 : 22 }, () => ({ ox: rnd(-1, 1) * rnd(1, 5.5), ou: rnd(-1, 1) * rnd(0.2, 1), s: rnd(0.20, 0.36), ph: rnd(TAU), k: rnd(9), dx: 0, du: 0 })) };
    this.ff = Array.from({ length: 14 }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, s: 0.5, skips: 0, wait: 0 })); this.ffCool = 0;
    this.turt = { on: false, x: 0, u: 9.4, ph: 0, a: 0, s: 1 }; this.jel = { on: false, t: 0, a: 0, j: Array.from({ length: hi ? 16 : 10 }, () => ({ x: 0, u: 0, s: 0.4, ph: rnd(TAU), k: rnd(), on: false, wait: rnd(3) })) };
    this.whale = { on: false, t: 0, x: 0, z: 0, side: 1, blow: 0, y: -9, p: 0, r: 0, yaw: 0, down: false }; this.rings = Array.from({ length: 10 }, () => ({ on: false, x: 0, u: 0, s: 1, t: 0, d: 1, k: 0 })); this.ri = 0;
    const b = game.bus, near = (e) => { if (!e.p) return; this._startle(e.p, e.power ?? 0.6); }; b.on('carve', near); b.on('snap', near); b.on('cutback', near);
  }
  get glow() { return smooth(0.3, 0.85, ENV.u.uBio.value); } // below that they are simply shadows
  // begin a visit now (testing, photo mode, or the scheduler)
  trigger(kind) {
    const r = this.game.rider, f = this['_go_' + kind]; if (!f) return false; this._sync(true); f.call(this, r); if (PLAN[kind]) this.busy = Math.max(this.busy, PLAN[kind].solo); this.last = kind; if (kind !== 'boat' && kind !== 'jellies') this.game.bus.emit('life', { kind, p: { x: this.x + 14, y: 2, z: -4 } }); return true;
  }
  _sync(force) { const r = this.game.rider; if (force ? !this.inited : Math.abs(r.x - this.x) > 60) { this.x = r.x; this.vx = r.vel.x; } this.inited = true; }

  // ------------------------------------------------------------- scheduling
  _schedule(dt) {
    const g = this.game, r = g.rider, d = g.dir, fl = g.flow ? g.flow.level : 0, night = ENV.u.uNight.value; this.busy -= dt;
    // near things wait for open water: never while the tube is coming or around you
    const open = r.tube < 0.05 && r.mode !== 'under' && (d.barrelIn === undefined || d.barrelIn > 7 || d.barrelIn === 0 && r.d > 6) && g.wave.hollow(r.x + 20) < 0.5 && g.wave.hollow(r.x + 60) < 0.7;
    for (const k in PLAN) { const p = PLAN[k]; this.next[k] -= dt * (r.mode === 'under' ? 0 : 1); if (this.next[k] > 0) continue; if (p.solo && this.busy > 0) continue; if (p.open && !open) continue; if (p.flow && fl < p.flow) continue; if (p.day && night > 0.75) continue; if (p.night && night < 0.6) continue; if (p.low && (ENV.u.uSunDir.value.y > 0.35 || night > 0.6 || r.tube > 0.05)) continue; if (this._active(k)) continue;
      this.next[k] = lerp(p.gap[0], p.gap[1], fl) * rnd(0.75, 1.3); this.trigger(k); break; }
  }
  _active(k) { return k === 'pelicans' ? this.peli.on : k === 'fish' ? this.shoal.on : k === 'dolphins' || k === 'burst' ? this.pod[0].on || this.pod[1].on || this.pod[2].on : k === 'turtle' ? this.turt.on : k === 'whale' ? this.whale.on : k === 'boat' ? this.boat.on : k === 'jellies' ? this.jel.on : false; }

  update(dt) {
    dt = clamp(dt, 0, 0.1); // a first frame can arrive with a negative or huge step
    if (dt <= 0) return; const g = this.game, r = g.rider; this.t += dt; this._sync(false); this.puffs.uPx.value = g.px || 600;
    this.vx = damp(this.vx, r.vel.x, 0.9, dt); this.x += (this.vx + (r.x - this.x) * 0.55) * dt;
    this._schedule(dt); this.birds.begin(); this.dolph.begin(); this.fly.begin(); this.wh.begin(); this.dec.begin();
    this._pelicans(dt); this._gulls(dt); this._pod(dt); this._shoal(dt); this._flyers(dt); this._turtle(dt); this._jellies(dt); this._whale(dt); this._sail(dt); this._rings(dt);
    this.birds.end(); this.dolph.end(); this.fly.end(); this.wh.end(); this.dec.end(); this.puffs.update(dt);
  }

  // --------------------------------------------------- pelicans on the crest
  _go_pelicans() { const P = this.peli; P.on = true; P.t = 0; P.n = 5 + Math.floor(rnd(3)); P.lead = this.x - 9; P.rel = 4.6; P.away = 0; P.gust = 0; for (let i = 0; i < 7; i++) { const b = P.b[i]; b.sx = i * 2.15 + rnd(-0.25, 0.25); b.sz = rnd(-0.35, 0.35) + 0.22 * i; b.x = P.lead - b.sx; const w = this.game.wave; w.point(b.x, U.CREST, this.q); b.y = this.q.y + 4 + i * 0.3; b.z = this.q.z + 5; b.vy = b.vz = 0; b.amp = 0.2; b.ph = -i * 0.6; b.roll = 0; b.dip = rnd(3, 14); } }
  _pelicans(dt) {
    const P = this.peli; if (!P.on) return; const w = this.game.wave, r = this.game.rider; P.t += dt; const ahead = P.lead - this.x;
    // they overtake, settle into the pocket of lift down the line, then slide off into the haze
    P.rel = damp(P.rel, ahead < 20 ? 4.6 : P.t < 24 ? 1.5 : 7, 0.6, dt); P.lead += (this.vx + P.rel) * dt; if (ahead > 210) { P.on = false; return; }
    for (let i = 0; i < P.n; i++) { const b = P.b[i], oy = b.y; b.x = P.lead - b.sx; w.point(b.x, U.CREST, this.q); const n = noise1(P.t * 0.31 + i * 0.35 + 5), clearR = r.mode === 'air' ? smooth(9, 3, Math.abs(b.x - r.p.x)) : smooth(5, 1, Math.abs(b.x - r.p.x)) * 0.5;
      const ty = this.q.y + 1.15 + 0.42 * n + 3.2 * clearR + 0.05 * i, tz = this.q.z - 1.5 + b.sz + 0.5 * noise1(P.t * 0.23 + i * 0.3) + 4.4 * clearR; /* over the shoulder of the face, where the lift is: in front of the spindrift, clear of the lip line from below */ const oz = b.vz;
      b.vy += ((ty - b.y) * 3.0 - b.vy * 2.9) * dt; b.vz += ((tz - b.z) * 2.6 - b.vz * 2.9) * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      // the leader takes a few slow strokes and the stroke travels down the line, bird by bird
      const cyc = (P.t - i * 0.34 + 1.5) % 7.4, beat = smooth(0, 0.3, cyc) * smooth(2.3, 1.6, cyc); b.amp = damp(b.amp, Math.max(beat * 0.85, sat(b.vy * 0.45)), 5, dt); b.ph += dt * (5.6 + b.amp) * (b.amp > 0.05 ? 1 : 0.2);
      b.dip -= dt; if (b.dip < -1.9) b.dip = rnd(7, 18); const dip = b.dip < 0 ? Math.sin(-b.dip / 1.9 * Math.PI) : 0; b.roll = damp(b.roll, clamp((b.vz - oz) / Math.max(dt, 1e-3) * 0.05 + b.vz * 0.12, -0.5, 0.5) + dip * 0.62 * (i % 2 ? 1 : -1), 4, dt);
      const s = 1.28; this.birds.add(b.x, b.y - dip * 0.12, b.z, s, Math.atan2(b.vz - 1.6, this.vx) , clamp((b.y - oy) / dt * 0.06, -0.3, 0.3), b.roll, 0, b.ph, b.amp, 0, 0.02); }
  }
  // ----------------------------------------------------------- distant gulls
  _gulls(dt) {
    const want = 1 - smooth(0.35, 0.8, ENV.u.uNight.value); this.gullA = damp(this.gullA, want, 0.5, dt); if (this.gullA < 0.02) return;
    for (const b of this.gull) { b.a += b.w * dt; const n = noise1(this.t * 0.11 + b.k * 7); const R = b.r * (1 + 0.25 * n), x = this.x + 92 + b.cx + Math.cos(b.a) * R * 1.4, z = -26 + b.cz + Math.sin(b.a) * R, y = b.h + 2.6 * noise1(this.t * 0.17 + b.k) + 1.5 * Math.sin(b.a * 2); const yaw = Math.atan2(Math.cos(b.a) * b.w, -Math.sin(b.a) * 1.4 * b.w); b.amp = damp(b.amp, noise1(this.t * 0.4 + b.k * 3) > 0.25 ? 0.75 : 0.03, 3, dt); b.ph += dt * 8.5; this.birds.add(x, y, z, 1.45 * this.gullA, yaw, 0.02, -Math.sign(b.w) * 0.38, 0, b.ph, b.amp, 1, 0); }
  }

  // ---------------------------------------------------------------- dolphins
  _surface(x, y, z, d) { const pr = this.game.wave.project(x, y, z, 1.0, U.TIP, null); d.u = pr.u; d.h = pr.dist * pr.side; return d; } // h > 0: above water
  _podBase(n) { for (let i = 0; i < 5; i++) { const d = this.pod[i]; d.on = i < n; d.mode = 'swim'; d.t = 0; d.leaps = 0; d.a = 0; d.arch = 0; d.roll = 0; d.size = rnd(1.18, 1.42); d.drip = 0; d.inWater = true; } this.podT = 0; }
  // alongside: a pod keeps you company in the flat, one hop after the other
  _go_dolphins() { const w = this.game.wave; this._podBase(3 + Math.floor(rnd(2.4))); this.podKind = 'along'; for (const d of this.pod) { d.ox = 13.5 + d.i * 2.5 + rnd(-0.6, 0.6); d.oz = -9.4 - (d.i % 2) * 2.3 - rnd(0, 0.8); d.x = this.x - 3 - d.i * 1.7; d.z = d.oz - 8; d.y = -1; d.vx = this.vx + 6; d.vy = 0; d.vz = 1; d.wait = 1.1 + d.i * 0.30; d.leaps = 4 + (d.i % 2); this._surface(d.x, d.y, d.z, d); } }
  // the gasp: shadows gliding inside the lit wall, then out through it
  _go_burst() { this._podBase(3 + (rnd() < 0.6 ? 1 : 0)); this.podKind = 'burst'; for (const d of this.pod) { d.mode = 'inside'; d.ox = 8.6 - d.i * 3.5; d.u = 7.4 + (d.i % 2) * 0.55; d.x = this.x + d.ox; d.wait = 3.5 + d.i * 0.36 + (d.i > 1 ? 0.16 : 0); d.leaps = 3; d.vx = this.vx; } }
  _pod(dt) {
    const w = this.game.wave, r = this.game.rider, g = this.glow; let any = false; for (const d of this.pod) if (d.on) any = true; if (!any) return; this.podT += dt;
    for (const d of this.pod) { if (!d.on) continue; d.t += dt; d.wait -= dt; let head = 0, dep = 1, lu = 1, show = 1;
      if (d.mode === 'inside') {
        const q = sat(1 - d.wait / 3.5); const tx = this.x + d.ox + 6.4 * smooth(0, 0.95, q) + 0.5 * Math.sin(d.t * 1.7 + d.i); d.vx = damp(d.vx, this.vx + clamp((tx - d.x) * 1.6, -5, 8), 4, dt); d.x += d.vx * dt; const uT = lerp(7.5, 9.0, smooth(0, 0.7, q)) + (d.i % 2 ? 0.42 : -0.36) + 0.34 * Math.sin(d.t * 1.5 + d.i * 1.9) + 1.3 * smooth(0.86, 1, q); const du = (uT - d.u) * 2.6; d.u += du * dt; const s = w.sample(d.x, d.u, this.s); lu = s.lu; head = Math.atan2(du * lu, 7); d.ph += dt * (8.5 + 5 * smooth(0.8, 1, q)); d.a = damp(d.a, 1, 1.6, dt); d.y = s.p.y; d.z = s.p.z;
        if (d.wait <= 0) { d.mode = 'leap'; d.inWater = true; d.t = 0; d.vx = this.vx + 1.4 + rnd(1.2); d.vy = 5.3 + rnd(1.0); d.vz = -6.0 - rnd(1.2); d.x = s.p.x; d.y = s.p.y - s.n.y * 0.7; d.z = s.p.z - s.n.z * 0.7; d.roll = rnd(-0.25, 0.25); this._aim(d, 1, dt); this._surface(d.x, d.y, d.z, d); }
      } else if (d.mode === 'swim') {
        const leaving = d.leaps <= 0, tx = this.x + d.ox + (leaving ? 26 : 0), tz = d.oz + (leaving ? -26 : 0) + 0.8 * Math.sin(this.podT * 0.6 + d.i * 2), rise = leaving ? 0 : smooth(0.42, 0.05, d.wait), flat = this._flat(d.x, d.z);
        d.vx = damp(d.vx, this.vx + clamp((tx - d.x) * 0.8, -5, 9), 2.5, dt); d.vz = damp(d.vz, clamp((tz - d.z) * 0.7, -5, 5), 2.5, dt); const ty = flat - lerp(0.95 + 0.2 * Math.sin(d.t * 2 + d.i), 0.30, rise) - (leaving ? 1.4 * sat(d.t / 3) : 0); d.vy = damp(d.vy, clamp((ty - d.y) * 5, -4, 4), 7, dt); d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; this._aim(d, 6, dt); d.arch = damp(d.arch, 0, 5, dt); d.roll = damp(d.roll, 0, 3, dt); d.ph += dt * (9 + 4 * rise); d.a = damp(d.a, leaving ? 0 : 1, leaving ? 0.9 : 1.8, dt); this._surface(d.x, d.y, d.z, d);
        if (leaving && d.t > 3.4) { d.on = false; continue; }
        if (!leaving && d.wait <= 0) { d.mode = 'leap'; d.t = 0; d.leaps--; d.vy = rnd(4.9, 5.6); d.vz = rnd(-1.4, 0.2); d.vx = this.vx + rnd(0.5, 2); d.roll = rnd(-0.2, 0.2); }
      } else { // in the air: pure ballistics, the body follows its own arc
        d.vy -= 9.6 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.ph += dt * 5; d.arch = damp(d.arch, 0.60 * smooth(5.5, -2.5, d.vy) + 0.1, 6, dt); this._aim(d, 14, dt); this._surface(d.x, d.y, d.z, d);
        // drips stream off the belly
        d.drip += dt * 34; while (d.drip > 1) { d.drip--; if (d.h > 0.2) { const k = rnd(-1.1, 1.0) * d.size; this.puffs.add(d.x + Math.cos(d.yaw) * k, d.y - 0.22 - Math.abs(k) * 0.12, d.z + Math.sin(d.yaw) * k, d.vx * 0.86, d.vy * 0.5, d.vz * 0.8, rnd(0.025, 0.06), rnd(0.35, 0.7)); } }
        if (d.vy < 0 && d.h < -0.35) { d.mode = 'swim'; d.t = 0; d.wait = rnd(1.15, 1.35); if (this.podKind === 'burst') { this.podKind = 'along'; } if (d.z > -8 || d.oz > -8) d.oz = -9.8 - (d.i % 2) * 2.3; d.ox = clamp(d.x - this.x, 13, 24) + rnd(-1, 1); d.vy *= 0.4; }
      }
      // meeting the surface, either way
      const inW = d.mode === 'inside' || d.h < 0; if (d.mode !== 'inside' && inW !== d.inWater) { d.inWater = inW; const p = this.game.wave.point(d.x, d.u, this.q), big = inW ? 0.95 : 0.7; this.puffs.splash(p.x + (inW ? 0.6 : -0.4), p.y, p.z, d.vx, d.vz, big * d.size, inW ? 46 : 34); if (this.game.ocean.stamp) this.game.ocean.stamp(p.x, d.u, inW ? 1.1 : 0.7, 0.6); else this._ring(p.x, d.u, inW ? 1.5 : 1.0, 1.3); this.game.bus.emit('lifeSplash', { kind: 'dolphins', size: inW ? 0.6 : 0.4, p: { x: p.x, y: p.y, z: p.z } }); }
      if (d.mode !== 'inside') { this.dolph.add(d.x, d.y, d.z, d.size, d.yaw, d.pitch, d.roll, 0, d.arch, d.ph, d.mode === 'leap' ? 0.05 : 0.10, 0); this.game.wave.sample(d.x, d.u, this.s); lu = this.s.lu; dep = -d.h; const gv = d.vz - w.flow * 0.55; head = clamp(Math.atan2(gv, d.vx), -0.9, 0.9); show = dep > 0 ? smooth(-0.1, 0.45, dep) * smooth(3.4, 1.2, dep) : 0.30 * smooth(2.6, 0, -dep); }
      // what you see of them through the water
      const inside = d.mode === 'inside', soft = inside ? lerp(0.16, 0.045, smooth(0, 0.9, d.a)) : lerp(0.05, 0.13, smooth(0.3, 1.6, Math.abs(dep))); if (show * d.a > 0.01) this.dec.add(d.x, d.u, 1.32 * d.size, head, 0, d.ph, d.a * show * (inside ? 0.74 : 0.62), soft, g * (dep > -0.05 || inside ? 1 : 0.2), 0.13 * d.i + this.t * 0.02, g > 0.05 ? 1.9 : 0, lu);
    }
  }
  _flat(x, z) { return Wave.swell(x, z, this.game.wave.t) * (smooth(-9, -26, z)); }
  // point the body along its motion relative to the water, turned a little more broadside than strictly true so the silhouette reads
  _aim(d, rate, dt) { const gz = d.vz - this.game.wave.flow * 1.15, gx = d.vx * 0.82, yaw = Math.atan2(gz, gx), pit = Math.atan2(d.vy, Math.hypot(gx, gz)) * 1.25; if (rate === 1) { d.yaw = yaw; d.pitch = pit; } else { d.yaw = damp(d.yaw, yaw, rate, dt); d.pitch = damp(d.pitch, pit, rate, dt); } }

  // ------------------------------------------- fish in the light of the face
  _go_fish() { const S = this.shoal; S.on = true; S.t = 0; S.x = this.x + 36; S.u = 9.6; S.flee = 0; S.a = 0; S.v = this.vx - 5; for (const f of S.f) { f.dx = f.du = 0; } }
  _shoal(dt) {
    const S = this.shoal; if (!S.on) return; const w = this.game.wave, g = this.glow; S.t += dt; S.v = damp(S.v, this.vx - 4.6 + S.flee * 11, 1.5, dt); S.x += S.v * dt; S.flee = damp(S.flee, 0, 0.8, dt); const rel = S.x - this.x; S.a = damp(S.a, rel < -9 || rel > 60 ? 0 : 1, 1.6, dt); if (rel < -16) { S.on = false; return; }
    const c = w.sample(S.x, S.u, this.s), lu = c.lu, open = 1 - smooth(0.35, 0.6, w.hollow(S.x)) * 0.8;
    for (const f of S.f) { const o = this.t * 0.7 + f.k * 9, sp = 1 + S.flee * 0.8; f.ph += dt * (13 + 16 * S.flee); const x = S.x + f.ox * sp + 0.5 * Math.sin(o) + f.dx, du = 0.16 * Math.sin(o * 1.3 + f.ox) + 0.12 * Math.sin(this.t * 1.1 + f.ox * 0.7), u = S.u + f.ou * 0.95 * sp + du; if (u > 11.6 || u < 6.2) continue; this.dec.add(x, u, f.s, 0.35 * Math.cos(o * 1.3 + f.ox) + 0.1, 1, f.ph, S.a * open * 0.80, 0.09, g * 0.8, f.k, g > 0.05 ? 1.6 : 0, lu); }
  }
  // ------------------------------------------------------------- flying fish
  _startle(p, power) { if (this.shoal.on && Math.abs(this.shoal.x - p.x) < 13) { this.shoal.flee = 1; if (this.ffCool <= 0) this._go_flyingfish(null, this.shoal.x + 2); } else if (this.ffCool <= 0 && power > 0.7 && (this.game.flow?.level || 0) > 0.3 && this.busy < 0 && this.game.rider.tube < 0.05 && Math.random() < 0.22) this.trigger('flyingfish'); }
  _go_flyingfish(_, x0) { this.ffCool = 16; const w = this.game.wave, bx = x0 ?? this.x + 13; for (const f of this.ff) { f.on = true; f.wait = rnd(0, 0.65); f.x = clamp(bx, this.x + 6.5, this.x + 11) + rnd(-1.5, 5); f.u = rnd(8.2, 10.4); f.s = rnd(0.62, 0.90); f.t = 0; f.skips = rnd() < 0.55 ? 1 : 0; f.vx = this.vx + rnd(1.5, 5); f.vz = rnd(-8, -4); f.vy = rnd(2.2, 4.2); f.glide = rnd(0.35, 0.8); f.out = false; } }
  _flyers(dt) {
    this.ffCool -= dt; const w = this.game.wave;
    for (const f of this.ff) { if (!f.on) continue; f.wait -= dt; if (f.wait > 0) { f.x += this.vx * dt; continue; } if (!f.out) { f.out = true; w.point(f.x, f.u, this.q); f.y = this.q.y; f.z = this.q.z - 0.05; this.puffs.splash(f.x, f.y, f.z, f.vx, f.vz, 0.34, 7); }
      f.t += dt; // wings catch the updraft: fast fall is bled off into a long flat glide
      const flat = this._flat(f.x, f.z), over = f.y - flat; f.vy += (-9.6 + clamp(-f.vy, 0, 2.2) * 3.4 + (over < 1.1 ? 3.2 * (1.1 - over) : 0) * (f.t < f.glide * 2.4 ? 1 : 0)) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vz = damp(f.vz, -2.5, 0.35, dt);
      if (over < 0.02 && f.z < -4.5 && f.vy < 0) { this.puffs.splash(f.x, flat, f.z, f.vx, f.vz, 0.36, 9); if (f.skips > 0) { f.skips--; f.vy = rnd(1.5, 2.4); f.t = 0; } else { f.on = false; this.game.bus.emit('lifeSplash', { kind: 'flyingfish', size: 0.12, p: { x: f.x, y: flat, z: f.z } }); continue; } }
      if (f.t > 5) { f.on = false; continue; } const yaw = Math.atan2(f.vz - 4, f.vx * 0.9); this.fly.add(f.x, f.y, f.z, f.s, yaw, clamp(f.vy * 0.09, -0.35, 0.5) + 0.06, 0.10 * Math.sin(f.t * 7 + f.s * 40), 0, 0, f.t * 60, f.t < 0.35 ? 0.09 : 0.02, 0.34 + 0.22 * Math.sin(f.t * 46) * smooth(0.5, 0, f.t)); }
  }
  // ------------------------------------------------------------------ turtle
  _go_turtle() { const T = this.turt; T.on = true; T.x = this.x + 44; T.u = 9.1; T.a = 0; T.v = this.vx - 6; T.s = rnd(0.82, 0.98); T.k = rnd(9); }
  _turtle(dt) { const T = this.turt; if (!T.on) return; T.v = damp(T.v, this.vx - 5.6, 1, dt); T.x += T.v * dt; const rel = T.x - this.x; T.a = damp(T.a, rel > 52 || rel < -8 ? 0 : 1, 1.6, dt); if (rel < -14) { T.on = false; return; } T.ph += dt * 2.5; const g = this.glow, stroke = Math.sin(T.ph), u = 9.1 + 0.55 * Math.sin(this.t * 0.5 + T.k) , s = this.game.wave.sample(T.x, u, this.s); this.dec.add(T.x, u, T.s, 0.22 * Math.cos(this.t * 0.5 + T.k), 2, T.ph, T.a * 0.72, 0.06, g * 0.7, T.k, g > 0.05 ? 0.8 : 0, s.lu); }
  // --------------------------------------- jellyfish, drawn up the night face
  _go_jellies() { this.jel.on = true; this.jel.t = rnd(26, 44); for (const j of this.jel.j) { j.on = false; j.wait = rnd(0, 4); } }
  _jellies(dt) {
    const J = this.jel; if (!J.on) return; J.t -= dt; J.a = damp(J.a, J.t > 0 && this.glow > 0.3 ? 1 : 0, 0.8, dt); if (J.t < -5) { J.on = false; return; } const w = this.game.wave;
    for (const j of J.j) { if (!j.on) { j.wait -= dt; if (j.wait > 0 || J.t < 0) continue; j.on = true; j.x = this.x + rnd(14, 78); j.u = rnd(3.2, 4.4); j.s = rnd(0.30, 0.62); j.t = 0; j.k = rnd(); }
      j.t += dt; j.ph += dt * 2.6; const s = w.sample(j.x, j.u, this.s), lu = Math.max(0.05, s.lu); j.u += w.flow * 0.55 / lu * dt; j.x += 1.2 * dt; if (j.u > 10.6 || j.x < this.x - 14) { j.on = false; j.wait = rnd(0, 1.2); continue; } const a = smooth(0, 1.2, j.t) * smooth(10.6, 9.0, j.u) * J.a; this.dec.add(j.x, j.u, j.s, 0.25 * Math.sin(j.ph * 0.3 + j.k * 9), 3, j.ph, a, 0, 0.9, j.k, 0, lu); }
  }
  // -------------------------------------------------------- a whale, far out
  _go_whale() { const W = this.whale; W.on = true; W.t = 0; W.x = this.x + rnd(176, 192); W.z = -rnd(56, 66); W.blow = 0; W.nb = 0; W.breach = 7.6; W.hit = false; W.yaw = -2.2 + rnd(-0.3, 0.3); W.up = false; }
  _whale(dt) {
    const W = this.whale; if (!W.on) return; W.t += dt; W.x += 3 * dt; W.blow -= dt; const p = this.puffs;
    // three breaths, a pause, and then all forty tons
    if (W.nb < 3 && W.blow <= 0) { W.blow = 2.35; W.nb++; W.spray = 0.55; this.game.bus.emit('lifeSplash', { kind: 'spout', size: 0.35, p: { x: W.x, y: 1, z: W.z } }); }
    if (W.spray > 0) { W.spray -= dt; for (let k = 0; k < 3; k++) if (rnd() < dt * 26) p.add(W.x + rnd(-0.4, 0.4), 1.2, W.z + rnd(-0.4, 0.4), 0.8 + rnd(-0.7, 0.7), rnd(7, 11), rnd(-0.7, 0.7), rnd(1.0, 2.1), rnd(1.6, 2.5), 1); }
    if (W.nb >= 3 && W.t < W.breach) { this.wh.add(W.x - 2, -2.1 + 0.6 * Math.sin((W.t - 5) * 1.2), W.z, 1.3, W.yaw, -0.12, 0, 0, 0.25, W.t * 2, 0.04, 0); }
    if (W.t >= W.breach) { const t = W.t - W.breach, y = -8.6 + 14.6 * t - 0.5 * 9.0 * t * t; const pit = lerp(1.32, 0.12, smooth(0.7, 2.5, t)), roll = 2.3 * smooth(0.35, 2.4, t); if (y > -11) this.wh.add(W.x + 1.8 * t, y, W.z, 1.3, W.yaw, pit, roll, 0, -0.10 + 0.3 * smooth(0.6, 2, t), t * 3, 0.03, 0);
      if (!W.up && t > 0.25) { W.up = true; for (let k = 0; k < 26; k++) p.add(W.x + rnd(-2.5, 2.5), 0.3, W.z + rnd(-2.5, 2.5), rnd(-2, 2), rnd(3, 9), rnd(-2, 2), rnd(0.7, 1.8), rnd(0.9, 1.7), 1); } if (t < 1.8 && t > 0.3) for (let k = 0; k < 3; k++) if (rnd() < dt * 22) p.add(W.x + rnd(-2, 2), Math.max(0.5, y + rnd(-3, 3)), W.z + rnd(-2, 2), rnd(-1, 1), rnd(-1, 2), rnd(-1, 1), rnd(0.4, 1.0), rnd(0.7, 1.3), 1);
      if (!W.hit && t > 2.45) { W.hit = true; for (let k = 0; k < 74; k++) { const a = rnd(TAU), r = rnd(1, 5.5); p.add(W.x + 4 + Math.cos(a) * r, 0.4, W.z + Math.sin(a) * r * 0.8, Math.cos(a) * rnd(1, 5), rnd(3, 12) * (1.15 - r / 8), Math.sin(a) * rnd(1, 5), rnd(1.0, 3.2), rnd(1.3, 3.0), 1); } this.game.bus.emit('lifeSplash', { kind: 'whale', size: 1, p: { x: W.x, y: 0, z: W.z } }); } }
    if (W.t > W.breach + 6) W.on = false;
  }
  // ------------------------------------------------------- a sail on the line
  _boat(scene) {
    this.boat = { on: false, x: 0, z: 0, a: 0, v: 3 }; const U1 = this.bu = { uFade: { value: 0 }, uRock: { value: 0 }, uAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uYaw: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: { ...ENV.u, ...U1 }, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute float aW; uniform float uRock,uYaw; uniform vec4 uAt; varying vec3 vP,vN; varying float vW; varying vec2 vQ;' + TURN + /* glsl */`void main(){ vW=aW; vQ=position.xy; vec3 q; if(aW<1.5){ vec3 r=vec3(uYaw,0.012*sin(uRock*1.3),0.13+0.035*sin(uRock)); q=turn(position,r); vN=turn(normal,r); vP=q*uAt.w+uAt.xyz; } else { vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vN=vec3(0,1,0); if(aW<2.5) vP=uAt.xyz+uAt.w*(vec3(0.0,3.4,0.0)+right*position.x*3.2+vec3(0,1,0)*position.y*3.2); else { vec3 t=normalize(vec3(cameraPosition.x-uAt.x,0.0,cameraPosition.z-uAt.z)); vP=uAt.xyz+uAt.w*(right*position.x*1.3+t*(position.y+1.0)*46.0+vec3(0,0.25,0)); } } gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
      fragmentShader: SKY_GLSL + LIT + /* glsl */`uniform float uFade,uRock; varying vec3 vP,vN; varying float vW; varying vec2 vQ; void main(){ vec3 lamp=vec3(1.0,0.56,0.22); if(vW>1.5){ float g=vW<2.5?exp(-dot(vQ,vQ)*34.0)*3.2+exp(-dot(vQ,vQ)*5.0)*0.30:exp(-vQ.x*vQ.x*4.0)*smoothstep(1.0,-1.0,vQ.y)*0.20*(0.55+0.45*sin(vP.x*2.1+vP.z*3.3+uRock*4.0)); g*=smoothstep(1.0,0.7,abs(vQ.x)); gl_FragColor=vec4(lamp*g*uNight*uFade,0.0); return; }
        vec3 c=lit(vW>0.5?vec3(0.80,0.74,0.66):vec3(0.10,0.09,0.10),normalize(vN),vP,0.0,vW>0.5?0.55:0.0); if(vW<0.5) c+=lamp*0.05*uNight; vec3 d=normalize(vP-uCam); vec3 air=mix(uFog,skyBase(vec3(d.x,0.02,d.z)),0.7); c=mix(c,air,vW>0.5?0.36:0.22); gl_FragColor=vec4(c,1.0)*uFade; }` });
    this.sailMesh = new THREE.Mesh(boatGeometry(), m); this.sailMesh.frustumCulled = false; this.sailMesh.visible = false; this.sailMesh.renderOrder = -1; scene.add(this.sailMesh);
  }
  // It lives ~1 km out, drawn nearer and smaller along the same bearing so it stays inside the sea mesh and the far plane.
  _go_boat() { const B = this.boat, first = !this._boated; this._boated = true; B.on = true; const a = (first ? rnd(21, 27) : rnd(9, 12)) * Math.PI / 180, D = 1050; B.x = this.game.camera.position.x + Math.cos(a) * D; B.z = -Math.sin(a) * D; B.a = 0; B.v = rnd(4.5, 6.5); B.yaw = rnd() < 0.5 ? 0.25 : Math.PI - 0.35; if (Math.cos(B.yaw) < 0) B.v = 1; }
  _sail(dt) {
    const B = this.boat, c = this.game.camera.position; if (!B.on) { this.sailMesh.visible = false; return; } B.x += B.v * dt; const dx = B.x - c.x, dz = B.z - c.z, D = Math.hypot(dx, dz), az = Math.atan2(-dz, dx); B.a = damp(B.a, az > 0.98 ? 0 : 1, 0.5, dt); if (az > 1.15 && B.a < 0.02) { B.on = false; return; }
    const R = 410, k = R / D; this.bu.uAt.value.set(c.x + dx * k, 0.0, c.z + dz * k, k * 2.7); this.bu.uRock.value = this.t * 0.8; this.bu.uYaw.value = B.yaw; this.bu.uFade.value = B.a; this.sailMesh.visible = B.a > 0.01;
  }
  // --------------------------------------------------------------- foam rings
  _ring(x, u, size, dur) { const r = this.rings[this.ri = (this.ri + 1) % this.rings.length]; r.on = true; r.x = x; r.u = u; r.s = size; r.t = 0; r.d = dur; r.k = rnd(9); }
  _rings(dt) { const w = this.game.wave; for (const r of this.rings) { if (!r.on) continue; r.t += dt / r.d; if (r.t >= 1) { r.on = false; continue; } const s = w.sample(r.x, r.u, this.s), lu = Math.max(0.05, s.lu); r.u = Math.min(U.TIP - 0.5, r.u + w.flow / lu * dt); this.dec.add(r.x, r.u, r.s, 0, 4, r.k, 0.9, 0, this.glow, r.t, 0, lu); } }
}
