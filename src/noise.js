// Tileable noise baked once at boot and shared by every shader. Sampling this
// (mipmapped, so it never shimmers in the distance) is far cheaper than hashing
// in the fragment shader.
//   R fbm clouds (period 1) · G foam cells, worley F1 (0 centre..1 edge)
//   B fine grain fbm · A foam web: thin bright lace between bubbles
import * as THREE from 'three';
import { rng } from './mathx.js';
let tex = null;
export function noiseTexture(size = 256) {
  if (tex) return tex; const n = size, d = new Uint8Array(n * n * 4), R = rng(1977);
  const lattice = (p) => { const g = new Float32Array(p * p * 2); for (let i = 0; i < p * p; i++) { const a = R() * 6.28318; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); } return g; };
  const f5 = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (g, p, x, y) => { x *= p; y *= p; const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = f5(fx), v = f5(fy); const q = (i, j) => { const k = (((yi + j) % p) * p + ((xi + i) % p)) * 2; return g[k] * (fx - i) + g[k + 1] * (fy - j); }; const a = q(0, 0), b = q(1, 0), c = q(0, 1), e = q(1, 1); return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v; };
  const oct = [4, 8, 16, 32].map((p) => [lattice(p), p]), fine = [16, 32, 64].map((p) => [lattice(p), p]);
  const cells = (p) => { const c = new Float32Array(p * p * 2); for (let i = 0; i < c.length; i++) c[i] = R(); return c; };
  const wor = (c, p, x, y) => { x *= p; y *= p; const xi = Math.floor(x), yi = Math.floor(y); let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (((yi + j + p) % p) * p + ((xi + i + p) % p)) * 2; const dx = xi + i + c[k] - x, dy = yi + j + c[k + 1] - y, q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; } return [Math.sqrt(a), Math.sqrt(b)]; };
  const c1 = cells(9), c2 = cells(21);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, k = (j * n + i) * 4; let s = 0, a = 1; for (const [g, p] of oct) { s += perlin(g, p, x, y) * a; a *= 0.5; } let t = 0; a = 1; for (const [g, p] of fine) { t += perlin(g, p, x, y) * a; a *= 0.6; }
    const w = 0.035 * s, [f1, f2] = wor(c1, 9, (x + w + 1) % 1, (y + w + 1) % 1), [h1, h2] = wor(c2, 21, x, y); const lace = Math.max(1 - (f2 - f1) * 3.4, 0) * 0.7 + Math.max(1 - (h2 - h1) * 3.0, 0) * 0.45;
    d[k] = Math.max(0, Math.min(255, 127.5 + s * 150)); d[k + 1] = Math.min(255, f1 * 220); d[k + 2] = Math.max(0, Math.min(255, 127.5 + t * 150)); d[k + 3] = Math.min(255, lace * 230);
  }
  tex = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return tex;
}
