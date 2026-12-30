// The water: the sheet bent like the wave, and what light does on it, in it and
// through it. See design/art/art-bible.md section 5.

import { DataTexture, FloatType, Group, HalfFloatType, LinearFilter, Mesh, NearestFilter, PlaneGeometry, RedFormat, RepeatWrapping, RGBAFormat, Vector4, type Material, type Texture, type WebGLRenderer } from 'three';
import { clamp, mod } from '../core/math.ts';
import { FAMILIES, S_BACK, S_FRONT, TABLE, TABLE_H, TABLE_W, COLS, ROWS, uAtRest } from '../sea/profile.ts';
import { bakeOptics, OPT_COLS, OPT_H, OPT_ROWS, OPT_W } from '../sea/optics.ts';
import { CHOP, CREST_REST, GAP, LONG, TROUGH, type Sea } from '../sea/sea.ts';
import { SIZE } from '../sea/field.ts';
import type { Ground } from '../sea/ground.ts';
import { SKY_READ } from './chunks.ts';
import type { Shared, Uniforms } from './shared.ts';
import { EPS, linesAround, REACH, Sheet, type Detail } from './sheet.ts';
import { flutes, lace, ripples } from './textures.ts';
import type { Rip } from '../world/layout.ts';

/** How a strip of the sheet finds its place. Shared with the foam's stamp. */
export const WAVE = /* glsl */ `
uniform sampler2D uTable, uState; uniform vec4 uChop[3];
in vec3 aU; in float aLine;
const float COLS = ${COLS}., ROWS = ${ROWS}.;
struct Line { float x, c, b, a, amp, phase, hollow, base; vec2 back; float d, side; };
Line line(int col) { int r = int(aLine) * 3; vec4 p = texelFetch(uState, ivec2(col, r), 0), q = texelFetch(uState, ivec2(col, r + 1), 0), w = texelFetch(uState, ivec2(col, r + 2), 0); return Line(p.x, p.y, p.z, p.w, q.x, q.y, q.z, q.w, w.xy, w.z, w.w); }
vec3 family(float u, float phase, float f) { // reads the table by hand: float pictures cannot be smoothed everywhere
  float x = u * (COLS - 1.), y = clamp(phase, 0., 7.) * 8.; float i = min(COLS - 2., floor(x)), j = min(ROWS - 2., floor(y)); vec2 t = vec2(x - i, y - j); ivec2 o = ivec2(int(i), int(j + f * ROWS));
  return mix(mix(texelFetch(uTable, o, 0).xyz, texelFetch(uTable, o + ivec2(1, 0), 0).xyz, t.x), mix(texelFetch(uTable, o + ivec2(0, 1), 0).xyz, texelFetch(uTable, o + ivec2(1, 1), 0).xyz, t.x), t.y);
}
vec3 profile(float u, float phase, float hollow) { float k = clamp(hollow, 0., 1.) * ${FAMILIES - 1}., f = min(${FAMILIES - 2}., floor(k)); k -= f; if (k <= 0.) return family(u, phase, f); if (k >= 1.) return family(u, phase, f + 1.); return mix(family(u, phase, f), family(u, phase, f + 1.), k); }
/** Where the water resting at s is on the drawn wave: grown() and uAtRest() of src/sea/profile.ts. */
float onWave(Line l, float s) {
  float k = smoothstep(1., 2.1, l.phase) * (1. - smoothstep(4.6, 5.8, l.phase)), e = max(l.amp - 1., 0.), g = 1. + (max(l.amp, .35) - 1.) * k + e * e / (e + .5) * (1. - k), m = s + smoothstep(1., 1.6, l.amp) * (s * (l.b + l.a * s) - s), t = max(m - 12. * g, 0.), r = m / g + max(1. / (1. + (g - 1.) / 6.) - 1. / g, 0.) * t * t / (t + 1.5 * g);
  float x = clamp((r - ${S_FRONT.toFixed(6)}) / ${(S_BACK - S_FRONT).toFixed(6)}, 0., 1.) * (COLS - 1.), i = min(COLS - 2., floor(x)); return mix(texelFetch(uTable, ivec2(int(i), 0), 0).w, texelFetch(uTable, ivec2(int(i) + 1, 0), 0).w, x - i);
}
float chop(vec2 p) { float y = 0.; for (int i = 0; i < 3; i++) y += uChop[i].x * sin(dot(p, uChop[i].yz) + uChop[i].w); return y; }
/** Where the water resting s behind the crest is; w is how white it is. u: uAtRest(s), for the swell that does not break. */
vec4 lift(Line l, float s, float u) {
  float zr = l.c + s * (l.b + l.a * s), dy = .55 * (l.base / .34) * (cos(${LONG.toFixed(9)} * (s - ${CREST_REST.toFixed(1)})) - (${TROUGH.toFixed(9)})), dz = 0., white = 0.;
  if (u > 0. && u < 1.) { vec3 h = family(u, 0., 0.); dz = h.x * l.base; dy += h.y * l.base; }
  if (l.amp > 1e-4) { float v = onWave(l, s); if (v > 0. && v < 1.) { vec3 p = profile(v, l.phase, l.hollow); dz += p.x * l.amp; dy += p.y * l.amp; white = p.z; } }
  return vec4(l.x + dz * l.back.x, dy + chop(vec2(l.x, zr)), zr + dz * l.back.y, white);
}`;

const VERTEX = WAVE + /* glsl */ `
uniform int uCols;
out vec3 vP, vN, vS; out vec2 vRest; out vec4 vW; out vec4 vL; out vec2 vBack;
void main() {
  int c = int(position.x); float s = position.y; Line l = line(c), m0 = line(max(c - 1, 0)), m1 = line(min(c + 1, uCols - 1));
  vec4 p = lift(l, s, aU.y); vec3 es = lift(l, s + ${EPS}, aU.z).xyz - lift(l, s - ${EPS}, aU.x).xyz, ex = lift(m1, s, aU.y).xyz - lift(m0, s, aU.y).xyz;
  vec3 n = normalize(cross(es, ex)); float zr = l.c + s * (l.b + l.a * s); vRest = vec2(l.x, zr);
  // broken water is lumpy and boils; src/sea/boil.ts has the same in plain numbers
  float w = p.w * smoothstep(.0, .5, l.amp); if (w > .01) { vec2 q = vRest + uOrigin; float t = uT * 1.7; float b = noise(q * .9 + vec2(0., t * .5)) * .6 + noise(q * 2.3 - vec2(t * .7, 0.)) * .32 + noise(q * 5.1 + t) * .16; p.xyz += n * w * (b - .42) * 1.15 * min(l.amp, 1.); }
  vP = p.xyz; vN = n; vS = normalize(es); vW = vec4(onWave(l, s), l.phase, l.hollow, l.amp); vL = vec4(l.d, l.side, s, l.base); vBack = l.back;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x, p.y, p.z, 1.);
}`;

const FLAT_VERTEX = /* glsl */ `out vec3 vP; out vec2 vRest; void main() { vP = vec3(position.x + uEye.x, 0., position.y + uEye.z); vRest = vP.xz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

const FRAGMENT = SKY_READ + /* glsl */ `
uniform sampler2D uTableN, uOptics, uRipple, uFlutes, uLace, uFoam; uniform sampler2D uGround; uniform vec4 uFoamAt; uniform vec4 uHole; uniform vec4 uRider;
in vec3 vP; in vec2 vRest;
#ifndef FLAT
in vec3 vN, vS; in vec4 vW; in vec4 vL; in vec2 vBack;
vec4 optics(float u, float phase, float hollow) { float x = (clamp(u, 0., 1.) * ${OPT_COLS - 1}. + .5) / ${OPT_W}., y = clamp(phase, 0., 7.) * 4. + .5; return mix(texture(uOptics, vec2(x, y / ${OPT_H}.)), texture(uOptics, vec2(x, (y + ${OPT_ROWS}.) / ${OPT_H}.)), hollow); }
float whiteAt(float u, float phase, float hollow) { float x = (clamp(u, 0., 1.) * ${COLS - 1}. + .5) / ${COLS}., y = clamp(phase, 0., 7.) * 8. + .5; return mix(texture(uTableN, vec2(x, y / ${TABLE_H}.)).r, texture(uTableN, vec2(x, (y + ${ROWS * (FAMILIES - 1)}.) / ${TABLE_H}.)).r, hollow); }
#endif
/** How much of the light from direction d reaches a spot inside a wave: past the lip, or out through the mouth of the tube, mouth.x metres away toward mouth.y. */
float open(vec4 o, vec3 d, vec2 back, float amp, vec2 mouth, float soft) {
  float across = dot(d.xz, back), th = atan(max(d.y, -.2), across); th = th < -1.6 ? PI : max(th, 0.);
  float v = smoothstep(o.x - soft * .6, o.x + soft * .6, th) * (1. - smoothstep(o.y - soft * .4, o.y + soft * .6 + step(3.05, o.y), th)) * smoothstep(0., .22, o.y - o.x);
  float along = dot(d.xz, vec2(back.y, -back.x)), run = o.w * amp * abs(along) / max(length(vec2(across, d.y)), .02);
  float away = along * mouth.y > 0. ? smoothstep(mouth.x * .55, mouth.x * 1.25 + 1., run) : 0.; return max(v, away);
}
/** What comes back out of the water where it is t thin (0 deep, 1 a glass sheet) and the light behind it is p strong. */
vec3 through(float t, float p) { vec3 c = mix(uDeep * .55, uDeep, smoothstep(0., .22, t)); c = mix(c, uFace, smoothstep(.14, .66, t)); float warm = smoothstep(.02, .30, uLip.r - uLip.g); vec3 green = mix(uLip, uFace * 1.30 + vec3(.03, .17, .07), warm); c = mix(c, green * (.62 + .62 * p), smoothstep(.42, 1.02, t) * (.38 + .55 * p)); c = mix(c, uLip * (.80 + .55 * p), warm * smoothstep(.70, 1.06, t) * (.45 + .50 * p)); return c + /* amber only where the wall is thin: mixed into teal it would be sand */ uKey.rgb * uLip * uKey.a * .20 * p * smoothstep(.74, 1.08, t); }
float wave0(float a) { return smoothstep(.15, .6, a); }
void main() {
  vec3 toEye = uEye - vP; float dist = length(toEye); vec3 V = toEye / dist; vec2 rest = vRest + uOrigin;
#ifdef FLAT
  if (abs(vP.x - uHole.x) < uHole.z && abs(vP.z - uHole.y) < uHole.w) discard;
  vec3 N = vec3(0, 1, 0), S = vec3(0, 0, 1); float amp = 0., self = 0., h = .25, s = -50., steep = 0., d = 99., side = 1., sheet = 0., phase = 0.; vec2 mouth = vec2(0., 1.); vec4 o = vec4(0., PI, 4., 9.); vec2 back = vec2(0, 1); vec4 W = vec4(0.);
#else
  vec3 N = normalize(vN), S = normalize(vS); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N; vec4 W = vW; float amp = vW.w, d = vL.x, side = vL.y, s = vL.z, phase = vW.y; vec2 back = normalize(vBack), mouth = vec2(max(0., 1.5 - d), side);
  vec4 o = mix(vec4(0., PI, 4., 9.), optics(W.x, W.y, W.z), smoothstep(.05, .5, amp));
  float self = whiteAt(W.x, W.y, W.z) * smoothstep(.05, .45, amp), steep = 1. - abs(N.y), sheet = smoothstep(1.6, .6, o.z) * smoothstep(1.8, 2.5, phase) * smoothstep(.2, .6, W.z), h = max(clamp((vP.y + .6 * amp + .5 * vL.w) / (6. * max(amp, .36)), 0., 1.), sheet);
#endif
#ifndef FLAT
  // the thrown edge tears into fingers
  float tip = abs(W.x - ${uAtRest(7.1).toFixed(4)}) * 58., torn = smoothstep(1.85, 2.3, phase) * smoothstep(4.7, 4.1, phase) * wave0(amp) * smoothstep(.3, .7, W.z), finger = noise(vec2(rest.x * 1.05, 3.)) * .75 + noise(vec2(rest.x * 3.7, uT * .4)) * .35;
  if (tip < torn * finger * .62) discard; self = max(self * (1. - torn), torn * smoothstep(finger * .62 + .50 + .3 * noise(rest * 4.), finger * .62 + .05, tip) * .9);
#endif
  float L = uKey.a, wave = smoothstep(.15, .6, amp), far = smoothstep(14., 150., dist), nearer = 1. - smoothstep(8., 50., dist);
  float wall = wave * smoothstep(-21., -10., s) * (1. - smoothstep(6.2, 8.2, s)) * (1. - self), rising = wave * smoothstep(-13., -8., s) * (1. - smoothstep(6.8, 8., s));

  // --- shape: wind ripples, and the flutes the climbing water draws up the wall. They are what shows how it curves
  vec4 r0 = texture(uRipple, rest / 32. + uT * vec2(.006, .016)), r1 = texture(uRipple, rest.yx * vec2(1., -1.) / 10.6666667 + uT * vec2(.021, -.012)), r2 = texture(uRipple, rest / 4. + uT * vec2(.031, -.044));
  float gust = smoothstep(.30, .72, noise(rest * .021 + uT * .03) * .7 + noise(rest * .055) * .3), calm = mix(mix(.55, 1.25, gust), .40, rising); vec2 g = texture(uGround, rest / ${SIZE}.).rg; float rip = g.g * (1. - rising); calm *= 1. - .72 * rip;
  vec2 fq = vec2(rest.x + (noise(rest * vec2(.11, .05)) - .5) * 1.4, rest.y) / vec2(32., 64.); vec4 fl = texture(uFlutes, fq), fl2 = texture(uFlutes, fq * vec2(3., 2.) + .37); float herd = mix(.45, 1.25, smoothstep(.25, .75, noise(vec2(rest.x * .16, rest.y * .03 + 5.))));
  float ribs = wall * herd * mix(1., .30, smoothstep(30., 140., dist)); vec4 r3 = texture(uRipple, rest.yx * vec2(1., -1.) / 1.2307692 + uT * vec2(.05, .06)); vec2 slope = ((r0.xy - .5) * .26 + (vec2(-r1.y, r1.x) + vec2(.5, -.5)) * .26 * nearer + (r2.xy - .5) * .22 * nearer + (vec2(-r3.y, r3.x) + vec2(.5, -.5)) * .16 * (1. - smoothstep(3., 18., dist))) * calm;
  vec4 fl3 = texture(uFlutes, fq * vec2(8., 4.) + .71); slope += vec2((fl.r - .5) * .56 + (fl2.r - .5) * .30 * nearer + (fl3.r - .5) * .22 * (1. - smoothstep(4., 16., dist)), (fl.g - .5) * .06) * ribs;
  slope *= mix(.42, 1., smoothstep(.02, .34, dot(N, V))); // seen flat, the ripples that turn away hide behind the others
  vec3 T = normalize(cross(S, N)), nn = normalize(N - T * slope.x - S * slope.y); float NV = dot(nn, V), low = .5 * (NV + .05 + sqrt((NV - .05) * (NV - .05) + .006)); nn = normalize(nn + V * (low - NV)); NV = low;
  float lee = open(o, normalize(mix(uKeyDir, vec3(0, 1, 0), .3)), back, amp, mouth, .5), sky = open(o, vec3(0, 1, 0), back, amp, mouth, 1.), shade = open(o, uKeyDir, back, amp, mouth, .2), lit = max(lee * .8, sky);

  // --- the body: light that comes back out of the water. Dark and deep below, bright where the wave is thin and the sun stands behind it
  float to = max(dot(-V, uKeyDir), 0.), phaseLight = (.34 + .34 * to * to + .50 * pow(to, 8.)) * mix(1., .62, uNight);
  float thin = rising * smoothstep(.02, .86, h) * mix(1., .62, smoothstep(18., 110., abs(d))); thin += rising * (.20 * (fl.g - .5) + .10 * (r0.b - .5)) * (.35 + thin) * mix(1., .4, far); thin = max(thin, sheet);
  thin = max(thin, (1. - rising) * (.05 + .10 * (1. - gust) + .20 * max(vP.y, 0.) + .10 * (r0.b - .5)));
  vec3 c = through(thin, phaseLight) * mix(.62, 1., lit);
  c *= 1. - .22 * rip; float depth = mix(11., 1.1, g.r), show = exp(-depth * (.16 + .16 / max(V.y, .22))) * 1.7 * (1. - rising * smoothstep(.0, .25, h)) * (1. - smoothstep(120., 320., dist));
  if (show > .01) { vec2 p = rest - V.xz / max(abs(V.y), .25) * min(depth, 4.) * .5; float coral = smoothstep(.44, .64, fbm(p * .13 + 3.)); vec3 ground = uShallowTint * mix(1., .66, coral) * (.94 + .12 * noise(p * 1.7)); float net = texture(uLace, p / 12.8 + uT * .008).r * texture(uLace, p / 10.6666667 - uT * .007).r; ground *= 1. + 1.3 * net * smoothstep(.2, .5, uSunDir.y) * exp(-depth / 3.) * nearer; c = mix(c, ground, sat(show) * .85); }
  // the sheet overhead: green glass, drawn out into threads by the throw, bright where the light stands behind it
  float glass = sheet * exp(-o.z * .8);
  if (glass > .01) { vec2 th = vec2(rest.x + (noise(rest * vec2(.8, .3)) - .5) * 1.1, rest.y) / vec2(8., 32.); float thread = texture(uLace, th).a * .6 + texture(uLace, th * vec2(3., 1.) + .31).a * .4; vec3 roof = mix(uFace * 1.05, uLip, smoothstep(.10, .80, exp(-o.z * 1.4) * (.55 + .6 * thread))); roof += uKey.rgb * uLip * L * .55 * pow(to, 3.) * exp(-o.z * 1.8) * (.5 + thread); c = mix(c, roof * (.74 + .5 * thread) * mix(.80, 1.12, to), glass * .88); }
  // the milk of tiny bubbles behind a broken wave
  vec2 fuv = (vRest - uFoamAt.xy) / uFoamAt.z + .5; float inside = smoothstep(.5, .46, max(abs(fuv.x - .5), abs(fuv.y - .5))); vec4 fm = texture(uFoam, fuv) * inside; c = mix(c, mix(uFace, uLip, .5) * mix(.72, .95, lit), sat(fm.g) * .42);

  // --- the mirror
  float rough = .02 + .13 * far * mix(.5, 1.2, gust); vec3 R = reflect(-V, nn); float under = smoothstep(.06, -.45, R.y); R = normalize(vec3(R.x, sqrt(R.y * R.y + .004) + rough, R.z)); float F = (.02 + .98 * pow(1. - NV, 4.6)) * mix(1., .80, far);
  vec3 mirror = skyAt(R, mix(4.3, 3.4, far)); mirror /= 1. + .35 * max(max(mirror.r, max(mirror.g, mirror.b)) - .8, 0.); mirror = mix(mirror, uDeep, .5 * under); // it rolls off instead of clipping
  float seen = mix(1., open(o, reflect(-V, nn), back, amp, mouth, mix(1.5, .5, smoothstep(.1, .5, steep))), smoothstep(.2, .6, W.z) * wave); mirror = mix(through(mix(.35, .85, lit), phaseLight) * .85, mirror, seen);
  c = mix(c, mirror, F * (1. - .55 * glass));

  // --- the sun on it: every facet that tips the right way flashes; far off they run together into one path
  vec3 H = normalize(V + uKeyDir); float sun = 0.;
  if (dot(nn, H) > .82) {
    vec4 fine = texture(uRipple, rest / 2.2857143 + uT * vec2(-.06, .05)); vec4 dust = texture(uRipple, rest.yx / .6956522 + uT * vec2(.09, .07)); float tiny = 1. - smoothstep(6., 34., dist); vec2 more = ((fine.xy - .5) * vec2(.34, .26) + (dust.xy - .5) * .62 * tiny) * mix(1., .55, rising); vec3 ns = normalize(nn - T * more.x - S * more.y);
    float nh = max(dot(ns, H), 1e-3), m2 = mix(.0018, .026, smoothstep(3., 110., dist)), D = exp(-(1. / (nh * nh) - 1.) / m2) / (m2 * nh * nh * nh * nh);
    sun = D * (.02 + .98 * pow(1. - max(dot(V, H), 0.), 5.)) * .10; sun = max(sun - .20 - .9 * sat(uKeyDir.y * 1.3 - .2), 0.); sun *= mix(1., .12 + 1.1 * smoothstep(-.12, .22, r2.b - .5 + .5 * (fine.b - .5) + .4 * (r0.b - .5)), smoothstep(5., 22., dist) * (1. - .7 * far));
    float cap = mix(3.4, 1.4, far) * mix(1., .5, uNight); sun = cap * (1. - exp(-sun / cap)) * shade * (1. - self) * smoothstep(.6, 3.2, dist) * (1. - .8 * rip);
  }
  c += mix(uDisc, uKey.rgb, .6) * min(L, 1.1) * sun;

  // --- foam: torn sheets and threads, never a net
  float w = fm.r; vec2 warp = (vec2(noise(rest * .9), noise(rest * .9 + 31.)) - .5) * 1.1; vec4 f1 = texture(uLace, (rest + warp) / 10.6666667), f2 = texture(uLace, (rest.yx - warp * .6) / 4.5714286 + .37); vec4 f3 = texture(uLace, rest / 2.2857143 + .11);
  float strands = texture(uLace, vec2(rest.x + .5 * warp.x, rest.y) / vec2(5.3333333, 32.) + .13).a, few = smoothstep(.50, .80, noise(vec2(rest.x * .30, rest.y * .07) + 3.)), threads = rising * smoothstep(.70, .90, strands + .22 * (f1.b - .5) + .06 * (f3.g - .5)) * few * (1. - smoothstep(.70, .95, h)) * (1. - smoothstep(25., 70., dist)); // old foam, pulled out long by the climbing water
  float fresh = smoothstep(.45, .95, w), torn2 = f1.b * .55 + f2.b * .45, ridge = 1. - abs(2. * noise(rest * 1.7 + warp * 1.8) - 1.), net = mix(torn2 * .52 + ridge * .30 + f1.r * .10 + f3.g * .22 * nearer, .34 + f2.b * .42 + f3.g * .34 * nearer, fresh); float cover = smoothstep(1.02 - w * 1.05, 1.24 - w * .92, net) * smoothstep(.03, .16, w); cover = max(cover, threads * .62);
  float boil = self > .01 ? smoothstep(.34, .60, self + (f1.g * .4 + f2.g * .6 - .5) * .7) : 0., mask = sat(max(cover, boil));
  // the edge about to go over feathers in the wind
  float feather = wave * smoothstep(1.05, 1.9, phase) * smoothstep(3.6, 2.4, phase) * smoothstep(.90, 1.0, h + .12 * (strands - .5) + .06 * (f2.b - .5)); mask = max(mask, feather * .8);
  if (mask > .002) {
    vec2 p = rest; float t = uT * .8; vec3 bump = vec3(noise(p * 1.9 + t) - .5, 0., noise(p * 1.9 + 40. - t) - .5) * 1.5 + vec3(noise(p * 6.1 - t) - .5, 0., noise(p * 6.1 + 71.) - .5) * .7 * nearer; vec3 fn = normalize(N + bump * mix(.35, 1., boil));
    float lump = noise(p * 1.9 + t) * .5 + noise(p * 4.7 - t) * .3 + f2.g * .3, dl = sat(dot(fn, uKeyDir) * .5 + .5) * mix(.45, 1., max(shade, lee * .7)); float crown = mix(1., smoothstep(.0, .5, h + lump * .5 - .1), boil);
    vec3 fc = mix(uFoamShade, uFoamTint, smoothstep(.40, .98, dl * .62 + lump * .72 - .10) * crown); fc = mix(fc, uFoamTint * 1.04, .3 * to * max(boil, feather)); fc *= mix(vec3(1.), vec3(.50, .60, .74), uNight);
    c = mix(c, fc, mask * mix(.86, 1., boil));
  }
  // --- at night the water answers whoever stirs it
  float bio = fm.b * uGlow * (1. - .6 * mask); c += vec3(.012, .30, .62) * bio * (.10 + .75 * f2.b * f3.g * 2.) + vec3(.30, .75, .85) * smoothstep(.70, 1., fm.b * (.4 + f3.g)) * uGlow * .30 + vec3(.004, .07, .26) * bio * .6; c += vec3(.02, .30, .62) * uGlow * .35 * smoothstep(1.7, 2.2, phase) * smoothstep(3.4, 2.4, phase) * smoothstep(.72, .95, h) * wave * f2.g;
  outColor = vec4(airy(c, toEye, 900.), 1.);
}`;

export class Water {
  readonly group = new Group(); readonly near: Sheet; readonly far: Sheet; readonly u: Uniforms;
  private readonly horizon: Mesh; readonly nearU: Uniforms; readonly farU: Uniforms;
  constructor(r: WebGLRenderer, s: Shared, ground: Ground, detail: { near: Detail; far: Detail }, rips: readonly Rip[] = []) {
    const table = new DataTexture(TABLE, TABLE_W, TABLE_H, RGBAFormat, FloatType); table.minFilter = table.magFilter = NearestFilter; table.needsUpdate = true;
    const white = new DataTexture(Uint8Array.from({ length: TABLE_W * TABLE_H }, (_, i) => TABLE[i * 4 + 2]! * 255), TABLE_W, TABLE_H, RedFormat); white.minFilter = white.magFilter = LinearFilter; white.unpackAlignment = 1; white.needsUpdate = true;
    const opt = new DataTexture(half(bakeOptics()), OPT_W, OPT_H, RGBAFormat, HalfFloatType); opt.minFilter = opt.magFilter = LinearFilter; opt.needsUpdate = true;
    const G = 312, floor = new Uint8Array(G * G * 4); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const o = (j * G + i) * 4; floor[o] = ground.shallow(((i + 0.5) * SIZE) / G, ((j + 0.5) * SIZE) / G) * 255; floor[o + 3] = 255; }
    // rips: how smooth the running water is, in the second channel
    for (const q of rips) q.path.slice(1).forEach(([bx, bz], k) => { const [ax, az] = q.path[k]!, l = Math.hypot(bx - ax, bz - az), cell = SIZE / G; for (let t = 0; t <= l; t += cell / 2) { const x = ax + ((bx - ax) * t) / l, z = az + ((bz - az) * t) / l, end = (k === 0 ? Math.min(1, t / 30) : 1) * (k === q.path.length - 2 ? Math.min(1, (l - t) / 40) : 1); for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const gx = Math.floor(x / cell) + i, gz = Math.floor(z / cell) + j, d = Math.hypot((gx + 0.5) * cell - x, (gz + 0.5) * cell - z), o = (mod(gz, G) * G + mod(gx, G)) * 4 + 1; floor[o] = Math.max(floor[o]!, 255 * end * clamp((q.wide / 2 + 5 - d) / 9, 0, 1)); } } });
    const map = new DataTexture(floor, G, G, RGBAFormat); map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = RepeatWrapping; map.needsUpdate = true;
    this.near = new Sheet(detail.near); this.far = new Sheet(detail.far);
    this.u = { uTable: { value: table }, uTableN: { value: white }, uOptics: { value: opt }, uGround: { value: map }, uRipple: { value: ripples(r, s) }, uFlutes: { value: flutes(r, s) }, uLace: { value: lace(r, s) }, uFoam: { value: null as Texture | null }, uFoamAt: { value: new Vector4(0, 0, 1, 0) }, uHole: { value: new Vector4(0, 0, REACH, 1) }, uRider: { value: new Vector4() }, uChop: { value: CHOP.map(() => new Vector4()) } };
    this.nearU = { ...this.u, uState: { value: this.near.texture }, uCols: { value: detail.near.cols } }; this.farU = { ...this.u, uState: { value: this.far.texture }, uCols: { value: detail.far.cols } };
    const add = (sheet: Sheet, u: Uniforms): void => { const m = new Mesh(sheet.geometry, s.material(VERTEX, FRAGMENT, u, { side: 2 })); m.frustumCulled = false; this.group.add(m); };
    add(this.near, this.nearU); add(this.far, this.farU);
    this.horizon = new Mesh(new PlaneGeometry(26000, 26000, 40, 40), s.material(FLAT_VERTEX, '#define FLAT\n' + FRAGMENT, this.u, { side: 2 })); this.horizon.frustumCulled = false; this.horizon.renderOrder = 5; this.group.add(this.horizon);
  }
  /** Bends the sheet for this moment, finest around (x, z). `ox, oz` is the origin of the picture. */
  update(sea: Sea, x: number, z: number, ox: number, oz: number): void {
    const n = this.near.d.lines, m = this.far.d.lines, all = linesAround(sea, x, z, n + m); this.near.fill(sea, all.slice(0, n), x, ox, oz); this.far.fill(sea, all.slice(n), x, ox, oz);
    CHOP.forEach(([a, kx, kz, w], i) => (this.u.uChop!.value as Vector4[])[i]!.set(a, kx, kz, mod(ox * kx + oz * kz + sea.t * w, Math.PI * 2)));
    let lo = 1e9, hi = -1e9; for (const k of all) { const c = sea.crestZ(k, x); lo = Math.min(lo, c); hi = Math.max(hi, c); } const pad = GAP / 2 - 45; (this.u.uHole!.value as Vector4).set(x - ox, (lo + hi) / 2 - oz, REACH - 2, (hi - lo) / 2 + pad);
  }
  /** A lighter mesh for slow devices. */
  set thin(on: boolean) { this.near.thin = this.far.thin = on; }
  dispose(): void { for (const m of this.group.children) ((m as Mesh).material as Material).dispose(); }
}
/** Rounds to half floats, which every graphics card can smooth. */
function half(a: Float32Array): Uint16Array {
  const f = new Float32Array(1), b = new Uint32Array(f.buffer);
  return Uint16Array.from(a, (v) => { f[0] = v; const x = b[0]!, s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 112, m = (x >>> 13) & 0x3ff; return e <= 0 ? s : s | (e << 10) | m; });
}
