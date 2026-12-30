// Small repeating pictures the water is made of, drawn once by the graphics card.

import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { pass, passMaterial, type Shared } from './shared.ts';

function bake(r: WebGLRenderer, s: Shared, size: number, code: string): Texture {
  const t = new WebGLRenderTarget(size, size, { type: UnsignedByteType, format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()) });
  const m = passMaterial(s, code); pass(r, m, t); m.dispose(); r.setRenderTarget(null); return t.texture;
}
/** Wind ripples: slope along x and z, height, and a second finer height. */
export const ripples = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  void main() {
    vec2 g = vec2(0.); float h = 0., fine = 0.;
    for (int i = 0; i < 64; i++) {
      float fi = float(i), a = hash(vec2(fi, 3.7)), b = hash(vec2(fi, 9.1)), ph = hash(vec2(fi, 21.3)) * 6.2832;
      float len = mix(3., 34., pow(b, 1.5)), ang = (a - .5) * 2.6 + 1.5708; vec2 k = round(vec2(cos(ang), sin(ang)) * len); float l = max(length(k), 1.), am = .9 / pow(l, 1.12);
      float w = dot(k, vUv) * 6.2832 + ph; float sh = sin(w); h += am * sh; g += am * k * cos(w); if (l > 14.) fine += sh * .2;
    }
    outColor = vec4(g * .11 + .5, h * .32 + .5, fine * .2 + .5);
  }`);
/** Flutes of climbing water: lines that run along v. Slope across them, and their height; finer in b. */
export const flutes = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  void main() {
    float g = 0., h = 0., fine = 0.;
    for (int i = 0; i < 46; i++) {
      float fi = float(i), a = hash(vec2(fi, 5.3)), b = hash(vec2(fi, 14.9)), ph = hash(vec2(fi, 33.1)) * 6.2832;
      vec2 k = vec2(round(mix(5., 74., pow(b, 1.7))), round((a - .5) * 4.4)); float am = pow(k.x, -.12), w = dot(k, vUv) * 6.2832 + ph + .7 * sin(6.2832 * (vUv.y + a)); // each line sways a little on its own
      g += am * cos(w); h += am * sin(w) * 9. / k.x; if (k.x > 24.) fine += am * sin(w);
    }
    outColor = vec4(g * .075 + .5, h * .11 + .5, fine * .1 + .5, 1.);
  }`);
/** Foam: a net of bubbles in two sizes, soft clouds, and long streaks. */
export const lace = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  vec2 cell(vec2 i, float n) { i = mod(i, n); return vec2(hash(i + 1.7), hash(i + 41.3)); }
  float edges(vec2 p, float n) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec2 q = o + cell(i + o, n) * .92 - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
  float per(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(mod(i, n)), hash(mod(i + vec2(1, 0), n)), f.x), mix(hash(mod(i + vec2(0, 1), n)), hash(mod(i + vec2(1, 1), n)), f.x), f.y); }
  float cloud2(vec2 u, vec2 n) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * per(u * n + float(i) * 13., n); n *= 2.; a *= .5; } return v; }
  float cloud(vec2 u, float n) { return cloud2(u, vec2(n)); }
  void main() {
    vec2 w = vUv + .06 * (vec2(cloud(vUv, 3.), cloud(vUv + .37, 3.)) - .5) + .022 * (vec2(cloud(vUv + .2, 11.), cloud(vUv + .61, 11.)) - .5); float c = cloud(vUv, 5.), c2 = cloud(vUv + .43, 13.);
    // strands: thin and thick, torn where the noise is low
    float big = 1. - smoothstep(.02, .20 + .30 * c, edges(w * 7., 7.)), mid = 1. - smoothstep(.0, .22 + .32 * c2, edges(w * 17. + .5, 17.)), tiny = 1. - smoothstep(.0, .55, edges(w * 47., 47.));
    float net = max(big * (.62 + .55 * c2), mid * (.30 + .75 * c)) + tiny * .13 + (c2 - .5) * .28;
    outColor = vec4(sat(net), sat(tiny * .45 + mid * .25 + c2 * .4), sat((c - .2) * 1.6), sat((cloud2(vUv, vec2(24., 2.)) - .2) * 1.7));
  }`);
