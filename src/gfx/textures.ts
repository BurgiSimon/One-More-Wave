// Small repeating pictures the water is made of, drawn once by the graphics card.

import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { pass, passMaterial, type Shared } from './shared.ts';

function bake(r: WebGLRenderer, s: Shared, size: number, code: string): Texture {
  const t = new WebGLRenderTarget(size, size, { type: UnsignedByteType, format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: Math.min(8, r.capabilities.getMaxAnisotropy()) });
  const m = passMaterial(s, code); pass(r, m, t); m.dispose(); r.setRenderTarget(null); return t.texture;
}
/** How sharp such a picture stays where one looks along it (1, 2, 4, 8 places for one). Only a setting of the card: nothing is drawn or sent again, so it may change between two pictures. */
export function sharpen(r: WebGLRenderer, t: Texture, n: number): void {
  const gl = r.getContext(), can = r.extensions.get('EXT_texture_filter_anisotropic') as EXT_texture_filter_anisotropic | null, own = (r.properties.get(t) as { __webglTexture?: WebGLTexture }).__webglTexture, most = Math.min(n, r.capabilities.getMaxAnisotropy()); if (!can || !own || t.anisotropy === most) return;
  t.anisotropy = most; r.state.bindTexture(gl.TEXTURE_2D, own); gl.texParameterf(gl.TEXTURE_2D, can.TEXTURE_MAX_ANISOTROPY_EXT, most);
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
    outColor = vec4(g * .06 + .5, h * .32 + .5, fine * .2 + .5);
  }`);
/** Flutes of climbing water: lines that run along v, the fine ones torn into short pieces. Slope across them, their height, and the slope of the broad ones alone. */
export const flutes = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  float per(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(mod(i, n)), hash(mod(i + vec2(1, 0), n)), f.x), mix(hash(mod(i + vec2(0, 1), n)), hash(mod(i + vec2(1, 1), n)), f.x), f.y); }
  void main() {
    float g = 0., h = 0., broad = 0.; vec4 part; for (int i = 0; i < 4; i++) part[i] = smoothstep(.42, .72, per(vUv * vec2(14., 22.) + float(i) * vec2(3.3, 7.7), vec2(14., 22.)));
    for (int i = 0; i < 46; i++) {
      float fi = float(i), a = hash(vec2(fi, 5.3)), b = hash(vec2(fi, 14.9)), ph = hash(vec2(fi, 33.1)) * 6.2832;
      vec2 k = vec2(round(mix(5., 74., pow(b, 1.7))), round((a - .5) * 4.4)); float am = pow(k.x, -.12) * mix(1., 1.5 * part[i & 3], smoothstep(16., 30., k.x)), w = dot(k, vUv) * 6.2832 + ph + .7 * sin(6.2832 * (vUv.y + a)) + .5 * sin(6.2832 * (3. * vUv.y + a * 7.)); // each line sways a little on its own
      g += am * cos(w); h += am * sin(w) * 9. / k.x; if (k.x > 7. && k.x < 19.) broad += cos(w);
    }
    outColor = vec4(g * .075 + .5, h * .11 + .5, broad * .11 + .5, 1.);
  }`);
/** Foam: a net of light, when old foam opens where (holes of many sizes, never a grid), soft clouds, and long streaks. */
export const lace = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  vec2 cell(vec2 i, float n) { i = mod(i, n); return vec2(hash(i + 1.7), hash(i + 41.3)); }
  float edges(vec2 p, float n) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec2 q = o + cell(i + o, n) * .92 - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return sqrt(b) - sqrt(a); }
  float per(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(mod(i, n)), hash(mod(i + vec2(1, 0), n)), f.x), mix(hash(mod(i + vec2(0, 1), n)), hash(mod(i + vec2(1, 1), n)), f.x), f.y); }
  float cloud2(vec2 u, vec2 n) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * per(u * n + float(i) * 13., n); n *= 2.; a *= .5; } return v; }
  float cloud(vec2 u, float n) { return cloud2(u, vec2(n)); }
  // holes strewn over n by n cells, few big, most small, each a little long up v, the way the water climbs, and turned its own way: 1 far from all of them, 0 in the middle of one
  float holes(vec2 p, float n) { vec2 i = floor(p), f = fract(p); float v = 1.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = vec2(x, y), c = cell(i + o, n), e = cell(i + o + 7., n); float a = (e.x - .5) * 1.7, r = mix(.24, 1.0, e.y * e.y * e.y), l = 1.1 + .6 * c.x; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * (o + c - f); v = min(v, length(q * vec2(l, 1. / l)) / r); } return v; }
  void main() {
    vec2 w = vUv + .06 * (vec2(cloud(vUv, 3.), cloud(vUv + .37, 3.)) - .5) + .022 * (vec2(cloud(vUv + .2, 11.), cloud(vUv + .61, 11.)) - .5); float c = cloud(vUv, 5.), c2 = cloud(vUv + .43, 13.);
    // strands: thin and thick, torn where the noise is low
    float big = 1. - smoothstep(.02, .20 + .30 * c, edges(w * 7., 7.)), mid = 1. - smoothstep(.0, .22 + .32 * c2, edges(w * 17. + .5, 17.)), tiny = 1. - smoothstep(.0, .55, edges(w * 47., 47.));
    float net = max(big * (.62 + .55 * c2), mid * (.30 + .75 * c)) + tiny * .13 + (c2 - .5) * .28;
    vec2 q = vUv + .05 * (vec2(cloud(vUv + .11, 4.), cloud(vUv + .53, 4.)) - .5) + .030 * (vec2(cloud(vUv + .29, 13.), cloud(vUv + .77, 13.)) - .5) + .011 * (vec2(cloud(vUv + .13, 41.), cloud(vUv + .67, 41.)) - .5); float foam = .84 * min(min(holes(q * 7., 7.), holes(q * 13. + .3, 13.) + .06), min(holes(q * 27. + .6, 27.) + .16, holes(q * 53., 53.) + .30));
    outColor = vec4(sat(net), sat(foam), sat((c - .2) * 1.6), sat((cloud2(vUv, vec2(24., 2.)) - .2) * 1.7));
  }`);
/** Old foam the climbing water has drawn up: two sets of threads that run along v, each swaying on its own, here and there not there at all; where it swells it is lace with long holes, where two cross they leave a long gap. 1 along the middle of a thread, 0 at its border. */
export const threads = (r: WebGLRenderer, s: Shared): Texture => bake(r, s, 512, /* glsl */ `
  float per(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(mod(i, n)), hash(mod(i + vec2(1, 0), n)), f.x), mix(hash(mod(i + vec2(0, 1), n)), hash(mod(i + vec2(1, 1), n)), f.x), f.y); }
  float way(float y, float n, float id) { y *= n; float i = floor(y), f = fract(y); f = f * f * (3. - 2. * f); return mix(hash(vec2(mod(i, n), id)), hash(vec2(mod(i + 1., n), id)), f); }
  float holes(vec2 p, vec2 n) { p *= n; vec2 i = floor(p), f = fract(p); float v = 1.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = mod(i + o, n); float a = (hash(c + 8.7) - .5) * .5, e = hash(c + 48.3); v = min(v, length(mat2(cos(a), -sin(a), sin(a), cos(a)) * (o + vec2(hash(c + 1.7), hash(c + 41.3)) - f)) / mix(.24, 1., e * e * e)); } return v; }
  float set(vec2 u, float seed) {
    float thin = 0., wide = 0.; u.x += .005 * per(u * vec2(18., 30.) + seed, vec2(18., 30.)) + .014 * per(u * vec2(9., 11.) + seed, vec2(9., 11.));
    for (int i = 0; i < 28; i++) {
      float fi = float(i) + seed * 31.7, a = hash(vec2(fi, 5.3)), b = hash(vec2(fi, 14.9)), c = hash(vec2(fi, 33.1)), d = hash(vec2(fi, 51.7)), e = hash(vec2(fi, 71.3)), much = i % 3 == 0 ? 1. : .6;
      float x = (float(i) + .8 * a) / 28. + .040 * sin(6.2832 * (u.y + b)) + .026 * sin(6.2832 * (2. * u.y + c)) + .010 * sin(6.2832 * ((3. + floor(3. * d)) * u.y + e)), off = abs(fract(u.x - x + .5) - .5);
      float swell = smoothstep(.45, .85, .55 * way(u.y, 5., fi + .1) + .45 * way(u.y, 13., fi + .7)), here = smoothstep(.30, .60, .6 * way(u.y, 5., fi + .3) + .4 * way(u.y, 14., fi + .9) + .25 * (d - .5));
      thin = max(thin, (1. - off / (.0034 * much)) * (.6 + .4 * much) * here); wide = max(wide, (1. - off / ((.0034 + .010 * swell) * much)) * smoothstep(.05, .3, swell) * here);
    } return max(thin, min(wide * 1.3, 1.) - 1. + min(holes(u, vec2(34., 24.)), holes(u + .3, vec2(73., 52.)) + .10));
  }
  void main() { outColor = vec4(sat(set(vUv, 0.)), sat(set(vUv, 1.)), 0., 1.); }`);
