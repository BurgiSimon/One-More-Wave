// Pieces of shader several materials share.

/** Everything a material may ask about the light and the moment. Filled by `Shared`. */
export const COMMON = /* glsl */ `
precision highp float; precision highp int; precision highp sampler2D;
uniform float uT; uniform vec3 uEye; uniform vec2 uOrigin;
uniform vec3 uKeyDir, uSunDir, uMoonDir; uniform vec4 uKey; // rgb colour, a strength
uniform vec3 uZenith, uMid, uNear, uFar, uDisc, uAmbient, uDeep, uFace, uLip, uShallowTint, uFoamTint, uFoamShade, uHaze;
uniform float uStars, uGlow, uNight, uShown, uDrift, uBelow; // shown: how much of sun and moon; drift: of the clouds, degrees; below: 1 while the eye is under water, .4 as it comes up
uniform vec4 uFire;
uniform vec4 uInner; // for an eye in the tube: how much further on the lip is drawn, in moments of breaking; 0..1 that it is there; where on the wave it begins; and 0..1 that the tube comes to its end (mouth.ts)
#define PI 3.14159265
// what the fire on the beach adds to a surface at p that faces n
vec3 fireLight(vec3 p, vec3 n) { vec3 l = uFire.xyz - p; float d = length(l); return vec3(1., .33, .075) * uFire.w * smoothstep(-.45, .75, dot(n, l / d)) * 4.6 / (1. + d * d * .55); }
float sat(float x) { return clamp(x, 0., 1.); }
// Hash without Sine, Copyright (c) 2014 David Hoskins, MIT, shadertoy.com/view/4djSRW (two-dimensional short form)
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// the same noise, and how it climbs along x and y
vec3 noised(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), k = a - b - c + hash(i + vec2(1, 1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, 6. * f * (1. - f) * (vec2(b, c) - a + k * u.yx)); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 17.; a *= .5; } return v; }
/** The water itself in direction d, for an eye under it: dark below, clear toward the light, whose shafts lean apart from where it stands. */
vec3 within(vec3 d) {
  vec3 to = normalize(vec3(uKeyDir.x, uKeyDir.y * 1.4 + .6, uKeyDir.z)), side = normalize(cross(to, vec3(.31, .2, .93))); float up = smoothstep(-.85, .06, d.y), near = max(dot(d, to), 0.), round = atan(dot(d, side), dot(d, cross(to, side)));
  float shaft = smoothstep(.42, .80, noise(vec2(round * 7., uT * .30)) * .65 + noise(vec2(round * 17. + 5., uT * .45)) * .35); return mix(uDeep * .75, mix(uDeep, uFace, .62), up) * (1. + .55 * near * near + uKey.a * shaft * up * up * (.12 + .42 * near)) + uKey.rgb * uKey.a * shaft * up * up * near * .05;
}
`;

/** The sky as a function of direction (art bible, section 4); `skyAt` reads the small blurred copy made of it, for reflections and haze. */
export const SKY = /* glsl */ `
#define DEG .01745329
vec3 skyBase(vec3 d) {
  float e = asin(clamp(d.y, 0., 1.)) / DEG, a = acos(clamp(dot(normalize(d.xz + 1e-6), normalize(uSunDir.xz + 1e-6)), -1., 1.)) / DEG, w = exp(-(a / 42.) * (a / 42.));
  vec3 m = mix(mix(uMid, uZenith, .5), uMid, w), c = mix(mix(uFar, uNear, w), m, smoothstep(0., 1., pow(e / 13., .8))); c = mix(c, uZenith, smoothstep(9., 50., e));
  float r = acos(clamp(dot(d, uSunDir), -1., 1.)) / DEG, q = acos(clamp(dot(d, uMoonDir), -1., 1.)) / DEG;
  return c + uKey.rgb * uKey.a * (mix(.14 * exp(-r / 24.) + .16 * exp(-r / 9.) + .35 * exp(-r / 2.6), .17 * exp(-q / 20.) + .30 * exp(-q / 6.) + .42 * exp(-q / 2.), uNight));
}
float bars(vec2 p) { float w = fbm(p * vec2(.045, .22)); return fbm(p * vec2(.055, .62) + vec2(w * 1.6, 0.)); }
/** The same, joined where east meets west behind the wave. */
float around(vec2 p) { float t = bars(p); return p.x > 130. ? mix(t, bars(p - vec2(360., 0.)), smoothstep(130., 180., p.x)) : t; }
/** High thin ice clouds: a few torn tufts, each with its own bend, seen nearly flat so that they do not all run to one point. How solid, 0..1. */
float cirrus(vec3 d) { if (d.y < .02) return 0.; vec2 p = d.xz / (d.y + .55) * 2.4 + vec2(uDrift * .02, 3.); float bend = fbm(p * vec2(.8, .6)); p = mat2(.42, .91, -.91, .42) * p + vec2(bend * .8, bend * 2.2); float body = fbm(p * vec2(.42, .60) + 11.), comb = fbm(p * vec2(.9, 3.6)); return smoothstep(.50, .80, body) * smoothstep(.28, .72, comb) * smoothstep(.05, .20, d.y) * smoothstep(1., .62, d.y); }
/** Towers by day, long bars when the light is low. rgb and how solid. */
vec4 clouds(vec3 d) {
  float e = asin(clamp(d.y, -1., 1.)) / DEG, az = mod(atan(d.x, -d.z) / DEG + uDrift + 180., 360.) - 180., day = smoothstep(9., 24., uSunDir.y / DEG); vec4 o = vec4(0.); if (e < -.5) return o;
  { float thin = cirrus(d), r = acos(clamp(dot(d, uSunDir), -1., 1.)) / DEG; vec3 c = mix(mix(uFoamTint, uHaze, .35), uFoamTint * 1.08 + uKey.rgb * .10, exp(-r / 34.)); float a = thin * mix(mix(.42, .30, day), .05, uNight); o = vec4(mix(c, mix(uMid, uFoamTint, .30), uNight) * a, a); } if (e > 26.) return vec4(o.rgb / max(o.a, .001), o.a);
  if (day > .01) for (int i = 0; i < 6; i++) {
    float fi = float(i), at = (fi + .5) * 60. - 180. + (hash(vec2(fi, 2.)) - .5) * 34., big = .6 + .7 * hash(vec2(fi, 5.)); vec2 p = vec2(mod(az - at + 180., 360.) - 180., e - 2.4) / big; if (abs(p.x) > 17. || p.y > 12.) continue;
    vec2 from = normalize(vec2(clamp((uSunDir.x - d.x) * 3., -.5, .5), 1.)); float near = 9., lit = 0., all = 1e-6; for (int k = 0; k < 9; k++) { float fk = float(k), x = (fk / 8. - .5) * 23. + (hash(vec2(fi, fk)) - .5) * 3., hgt = (1. - abs(x) / 15.) * (3. + 6.5 * hash(vec2(fk, fi + 7.))), r = 1.9 + 1.9 * hash(vec2(fk + 3., fi)); vec2 q = p - vec2(x, max(hgt - r * .6, 0.)); float u = length(q) - r, much = exp2(-4. * max(u, -9.)); near = min(near, u); all += much; lit += much * dot(q / r, from); } lit /= all; /* the light of all balls, each as much as it stands in front: with the nearest alone every change is a seam */
    float ragged = (fbm(p * .9 + fi * 7.) - .5) * 1.7 + (fbm(p * 2.7) - .5) * .7, solid = smoothstep(.45, -.35, near + ragged) * smoothstep(-.6, .9, p.y + ragged * .5); vec3 c = mix(mix(uFoamShade, uFoamTint, .42), uFoamTint * 1.02, max(smoothstep(-.35, .55, lit + ragged * .4), smoothstep(-.9, .1, near + ragged) * smoothstep(.5, 3., p.y))); c = mix(c, vec3(1., .74, .54), .20 * smoothstep(1.8, 0., p.y));
    c = mix(c, uHaze, .28 + .2 * smoothstep(3., 0., p.y)); c = mix(uFoamTint * 1.02, c, smoothstep(.55, 1., solid)); /* light at the rim, never a line round it */ o = mix(o, vec4(c, 1.), solid * day * .95);
  }
  if (day < .99) {
    float band = smoothstep(1.2, 3.2, e) * smoothstep(17., 6., e); vec2 p = vec2(az, e); float t = around(p), under = around(p - vec2(0., .55)); float solid = smoothstep(.50, .74, t) * band; float a = acos(clamp(dot(normalize(d.xz + 1e-6), normalize(uSunDir.xz + 1e-6)), -1., 1.)) / DEG, w = exp(-(a / 55.) * (a / 55.));
    vec3 c = mix(mix(uFar, uMid, .55) * .92, mix(uMid, uNear, .35), w); c = mix(c, mix(uNear, uKey.rgb, .3) * 1.05, sat((t - under) * 7. + .15) * (.25 + .75 * w)); o = mix(o, vec4(c, 1.), solid * (1. - day) * mix(.66, .40, uNight));
  }
  return vec4(o.rgb / max(o.a, .001), o.a); // the colour itself: whoever paints with it multiplies by a
}
`;
export const SKY_READ = /* glsl */ `
uniform sampler2D uSky;
vec3 skyAt(vec3 d, float lod) { return textureLod(uSky, d.xz / (1. + abs(d.y)) * .496 + .5, lod).rgb; }
/** What the air does to a colour seen from far away; under water, what the water does to it, and that is soon. */
const float SIGHT = .12;
vec3 airy(vec3 c, vec3 toEye, float far) {
  float dist = length(toEye), f = 1. - exp(-pow(dist / far, 1.3)); vec3 d = -toEye / dist; if (uBelow > .5) return mix(c * mix(vec3(.45, .86, .96), vec3(1.), exp(-dist * .2)), within(d), 1. - exp(-dist * SIGHT)); vec3 h = skyAt(normalize(vec3(d.x, .02, d.z)), 2.); return mix(c, mix(h, uHaze, .4), f * .88);
}
`;

export const QUAD = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
