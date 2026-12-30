// The water: the sheet bent like the wave, and what light does on it, in it and
// through it. See design/art/art-bible.md section 5.

import { DataTexture, FloatType, Group, HalfFloatType, LinearFilter, Mesh, NearestFilter, PlaneGeometry, RedFormat, RepeatWrapping, RGBAFormat, Vector4, type Material, type Texture, type WebGLRenderer } from 'three';
import { mod } from '../core/math.ts';
import { FAMILIES, S_BACK, S_FRONT, TABLE, TABLE_H, TABLE_W, COLS, ROWS, uAtRest } from '../sea/profile.ts';
import { bakeOptics, OPT_COLS, OPT_H, OPT_ROWS, OPT_W } from '../sea/optics.ts';
import { CHOP, CREST_REST, GAP, LONG, TROUGH, type Sea } from '../sea/sea.ts';
import { SIZE } from '../sea/field.ts';
import type { Ground } from '../sea/ground.ts';
import { SKY_READ } from './chunks.ts';
import type { Shared, Uniforms } from './shared.ts';
import { EPS, linesAround, REACH, Sheet, type Detail } from './sheet.ts';
import { lace, ripples } from './textures.ts';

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
float onWave(Line l, float s) { float g = 1. + (max(l.amp, .35) - 1.) * smoothstep(1., 2.1, l.phase) * (1. - smoothstep(4.6, 5.8, l.phase)), x = clamp((s / g - ${S_FRONT.toFixed(6)}) / ${(S_BACK - S_FRONT).toFixed(6)}, 0., 1.) * (COLS - 1.), i = min(COLS - 2., floor(x)); return mix(texelFetch(uTable, ivec2(int(i), 0), 0).w, texelFetch(uTable, ivec2(int(i) + 1, 0), 0).w, x - i); }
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
uniform sampler2D uTableN, uOptics, uRipple, uLace, uFoam; uniform sampler2D uGround; uniform vec4 uFoamAt; uniform vec4 uHole; uniform vec4 uRider;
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
/** Lozenges of light on the water where it mirrors the sun: long along the swell, joining and parting as two sets of ripples slide over each other. */
float lozenges(vec2 p, float size) { vec2 g = p / (size * vec2(30., 9.)); float a = texture(uRipple, g + uT * vec2(.013, .021)).b + texture(uRipple, g * 1.37 + vec2(.41, .13) - uT * vec2(.017, .012)).b - 1., aa = max(fwidth(a), .02); return smoothstep(.07 - aa, .07 + aa, a); }
float wave0(float a) { return smoothstep(.15, .6, a); }
void main() {
  vec3 toEye = uEye - vP; float dist = length(toEye); vec3 V = toEye / dist; vec2 rest = vRest + uOrigin;
#ifdef FLAT
  if (abs(vP.x - uHole.x) < uHole.z && abs(vP.z - uHole.y) < uHole.w) discard;
  vec3 N = vec3(0, 1, 0), S = vec3(0, 0, 1); float amp = 0., self = 0., h = .25, steep = 0., d = 99., side = 1., sheet = 0., phase = 0.; vec2 mouth = vec2(0., 1.); vec4 o = vec4(0., PI, 4., 9.); vec2 back = vec2(0, 1); vec4 W = vec4(0.);
#else
  vec3 N = normalize(vN), S = normalize(vS); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N; vec4 W = vW; float amp = vW.w, d = vL.x, side = vL.y, phase = vW.y; vec2 back = normalize(vBack), mouth = vec2(max(0., 1.5 - d), side);
  vec4 o = mix(vec4(0., PI, 4., 9.), optics(W.x, W.y, W.z), smoothstep(.05, .5, amp));
  float self = whiteAt(W.x, W.y, W.z) * smoothstep(.05, .45, amp), steep = 1. - abs(N.y), sheet = smoothstep(1.6, .6, o.z) * smoothstep(1.8, 2.5, phase) * smoothstep(.2, .6, W.z), h = max(clamp((vP.y + .6 * amp + .5 * vL.w) / (6. * max(amp, .36)), 0., 1.), sheet);
#endif
#ifndef FLAT
  // the thrown edge tears into fingers
  float tip = abs(W.x - ${uAtRest(7.1).toFixed(4)}) * 58., torn = smoothstep(1.85, 2.3, phase) * smoothstep(4.7, 4.1, phase) * wave0(amp) * smoothstep(.3, .7, W.z), finger = noise(vec2(rest.x * 1.05, 3.)) * .75 + noise(vec2(rest.x * 3.7, uT * .4)) * .35;
  if (tip < torn * finger * .62) discard; self = max(self * (1. - torn), torn * smoothstep(finger * .62 + .50 + .3 * noise(rest * 4.), finger * .62 + .05, tip) * .9);
#endif
  float far = smoothstep(50., 380., dist), wave = smoothstep(.15, .6, amp), face = wave * smoothstep(.10, .45, steep) * (1. - self), L = uKey.a; vec2 lean = vec2(rest.x - side * .25 * max(vP.y, 0.), rest.y);
  // --- the small life of the surface: gentle, the wave draws it out into lines
  float n = noise(rest * .16) * .65 + noise(rest * .41 + 9.) * .35; float close = 1. - smoothstep(30., 190., dist), nearer = 1. - smoothstep(10., 60., dist);
  vec2 q1 = rest / 21.3333333, q2 = rest.yx * vec2(1., -1.) / 9.14285714; vec4 r1 = texture(uRipple, q1 + uT * vec2(.006, .021)), r2 = texture(uRipple, q2 + uT * vec2(.021, -.012)), r0 = texture(uRipple, rest / 64. * vec2(2., 1.) + uT * vec2(-.004, .009));
  vec2 slope = (r0.xy - .5) * .26 * (1. - .6 * far) + (r1.xy - .5) * .30 * mix(.25, 1., close) + vec2(-(r2.y - .5), r2.x - .5) * .30 * nearer; slope += (texture(uRipple, rest / 4.5714286 + uT * vec2(.031, -.044)).xy - .5) * .17 * (1. - smoothstep(5., 26., dist)); slope *= mix(vec2(1.), vec2(.42, .22), wave * smoothstep(.04, .30, steep));
  // long low lines the swell carries with it: the wave bends them up its wall, and that is how one sees its shape
  vec2 lq = vec2(rest.x / 85.3333333 + (noise(rest * vec2(.06, .11)) - .5) * .05, rest.y / 16.); vec2 ribs = texture(uRipple, lq + uT * vec2(.002, .006)).xy * .62 + texture(uRipple, lq * vec2(2., 2.) + vec2(.37, .19) - uT * vec2(.003, -.008)).xy * .38 - .5; float swelling = wave * smoothstep(-.02, .12, h) * (1. - smoothstep(.72, .95, h)) * (1. - self) * (1. - smoothstep(60., 200., dist)); slope += ribs * vec2(.10, .62) * swelling;
  vec2 fl = vec2(lean.x / 21.3333333 + (noise(rest * vec2(.5, .21)) - .5) * .05, rest.y / 32.); float flow = texture(uLace, fl).a, flowB = texture(uLace, fl + vec2(.009, 0.)).a, lines = face * (1. - smoothstep(.62, .85, h)) * (1. - smoothstep(22., 48., dist)); slope.x += (flowB - flow) * .55 * lines;
  vec3 T = normalize(cross(S, N)), nn = normalize(N - T * slope.x - S * slope.y); float NV = max(dot(nn, V), 0.);
  float lee = open(o, normalize(mix(uKeyDir, vec3(0, 1, 0), .3)), back, amp, mouth, .5), sky = open(o, vec3(0, 1, 0), back, amp, mouth, 1.), shade = open(o, uKeyDir, back, amp, mouth, .2), lit = max(lee * .8, sky);
  // --- the body of the water
  float tone = smoothstep(.08, .62, h + .14 * (n - .5)); tone = mix(smoothstep(.25, 1., h) * .34 + .10 * (n - .5), tone, wave); vec3 c = mix(uDeep, uFace, tone);
  float drawn = 1. + .24 * (noise(vec2(lean.x * .13, rest.y * .05)) - .5) * wave + .42 * (flow - .5) * lines; c *= drawn * mix(.72, 1., lit);
  vec2 g = texture(uGround, rest / ${SIZE}.).rg; float depth = mix(11., 1.1, g.r), show = exp(-depth / 2.2) * 1.45 * (1. - smoothstep(.12, .34, h) * wave) * (1. - .55 * far) * mix(.55, 1., smoothstep(.05, .5, abs(V.y)));
  if (show > .01) { vec2 p = rest - V.xz / max(abs(V.y), .25) * min(depth, 4.) * .5; float coral = smoothstep(.47, .60, fbm(p * .19 + 3.)); vec3 ground = uShallowTint * mix(1.06, .60, coral * .85) * (.94 + .16 * noise(p * 1.7)); float net = texture(uLace, p / 12.8 + uT * .008).r * texture(uLace, p / 10.6666667 - uT * .007).r; ground *= 1. + 1.6 * net * smoothstep(.2, .5, uSunDir.y) * exp(-depth / 3.) * nearer; c = mix(c, ground, sat(show)); }
  // light that comes through: the wall glows from inside, most where it is about to break; then the top of the wave, and the thin sheet it throws
  float to = smoothstep(-.2, .7, dot(-V, uKeyDir)), thin = smoothstep(.66, 1., h + .1 * (n - .5)) * smoothstep(.5, 2., phase) * mix(.55, 1., to) * wave * (1. - .35 * smoothstep(4.6, 5.4, phase));
  float glass = sheet * exp(-o.z * .9); float glow = wave * smoothstep(.16, .60, h + .12 * (n - .5)) * mix(.34, 1., smoothstep(46., 5., abs(d))) * mix(.62, 1., to) * smoothstep(.15, .7, L) * lit * (1. - self); c = mix(c, (uFace * 1.55 + uLip * .10) * drawn * (.92 + .16 * to) * mix(1., .8, uNight), .80 * glow); c = mix(c, uLip, sat(.85 * thin));
  // the sheet overhead: drawn out into threads by the throw, cooler where it is thick
  if (glass > .01) { vec2 th = vec2(rest.x / 9. + (noise(rest * vec2(.8, .3)) - .5) * .12, rest.y / 46.); float thread = texture(uLace, th).a * .6 + texture(uLace, th * vec2(2.7, 1.3) + .31).a * .4; vec3 roof = mix(mix(uFace, uLip, .45), uLip, smoothstep(.15, .75, exp(-o.z * 1.5) + .7 * (thread - .5))); c = mix(c, roof * mix(.88, 1.35, to) * (.80 + .42 * thread), glass * .85); }
  // the milk of tiny bubbles behind a broken wave
  vec2 fuv = (vRest - uFoamAt.xy) / uFoamAt.z + .5; float inside = smoothstep(.5, .46, max(abs(fuv.x - .5), abs(fuv.y - .5))); vec4 fm = texture(uFoam, fuv) * inside; c = mix(c, mix(uFace, uFoamTint, .5) * mix(.8, 1., lit), sat(fm.g) * .35);
  // --- the mirror
  vec3 R = reflect(-V, nn); float e = max(R.y, .035); R = normalize(vec3(normalize(R.xz + 1e-5) * sqrt(max(1. - e * e, 0.)), e + .105)); float F = min(.02 + .98 * pow(1. - NV, 5.), .85) * mix(.80, .25, smoothstep(.5, .8, h) * wave);
  float seen = mix(1., open(o, reflect(-V, nn), back, amp, mouth, mix(1.5, .5, smoothstep(.1, .5, steep))), mix(.72, 1., face)); vec3 mirror = mix(mix(mix(uDeep, uFace, .8), uLip, .22 * lit) * .9, skyAt(R, 1.2 + 2.5 * far), seen); c = mix(c, mirror, F * (1. - .6 * glass));
  // --- the sun's own path: small lozenges, never a white blob
  vec3 H = normalize(V + uKeyDir); vec2 across = normalize(vec2(-H.z, H.x) + 1e-5), va = normalize(vec2(-V.z, V.x) + 1e-5); vec3 Hn = H - nn * dot(H, nn); float sideways = abs(dot(Hn, normalize(vec3(va.x, 0., va.y)))), alongV = length(Hn) ; float half_ = mix(.075, .026, smoothstep(6., 260., dist)) * (1. - .30 * wave * smoothstep(.12, .4, steep)) * mix(1., .8, uNight); float road = smoothstep(half_, half_ * .35, sideways) * smoothstep(.34, .10, alongV);
  float oct = max(-3.6, log2(max(dist, 1.) / 20.) - .9 * wave * smoothstep(.12, .4, steep)), o0 = floor(oct), size = .24 * exp2(o0), gl = mix(lozenges(rest, size), lozenges(rest + 3., size * 2.), fract(oct)); float soft = smoothstep(half_ * 1.8, 0., sideways) * smoothstep(.42, .0, alongV); float sun = (road * gl * 3.2 + soft * .16) * shade * (1. - smoothstep(.36, .70, h) * wave) * (1. - self); c += mix(uDisc, uKey.rgb, mix(.75, .35, smoothstep(6., 40., dist))) * L * sun * mix(1., .30, uNight) * mix(.62, 1., smoothstep(4., 30., dist));
  // --- foam: lace that tears, and the broken wave itself
  float w = fm.r; vec4 f1 = texture(uLace, rest / 10.6666667), f2 = texture(uLace, rest.yx / 4.5714286 + .37); vec4 f3 = texture(uLace, rest / 2.2857143 + .11); float fresh = smoothstep(.45, .95, w), net = mix(f1.r * .74 + f2.r * .30 * (1. - far), .30 + f2.r * .42 + f3.r * .36 * nearer + f1.b * .16, fresh); float cover = smoothstep(1.04 - w * 1.10, 1.20 - w * .92, net) * smoothstep(.03, .16, w);
  float boil = self > .01 ? smoothstep(.34, .60, self + (f1.g * .4 + f2.g * .6 - .5) * .7) : 0., mask = sat(max(cover, boil));
  if (mask > .002) {
    vec2 p = rest; float t = uT * .8; vec3 bump = vec3(noise(p * 1.9 + t) - .5, 0., noise(p * 1.9 + 40. - t) - .5) * 1.5 + vec3(noise(p * 6.1 - t) - .5, 0., noise(p * 6.1 + 71.) - .5) * .7 * nearer; vec3 fn = normalize(N + bump * mix(.35, 1., boil));
    float lump = noise(p * 1.9 + t) * .5 + noise(p * 4.7 - t) * .3 + f2.g * .3, dl = sat(dot(fn, uKeyDir) * .5 + .5) * mix(.45, 1., max(shade, lee * .7)); float crown = mix(1., smoothstep(.0, .5, h + lump * .5 - .1), boil);
    vec3 fc = mix(uFoamShade, uFoamTint, smoothstep(.40, .98, dl * .62 + lump * .72 - .10) * crown); fc = mix(fc, uFoamTint * 1.04, .3 * to * boil); fc *= mix(1., .86, uNight * .5);
    float rim = smoothstep(.0, .5, mask) * smoothstep(1., .5, mask) * smoothstep(.6, .8, h) * wave; c *= 1. - .3 * rim; c = mix(c, fc, mask * mix(.90, 1., boil));
  }
  // --- at night the water answers whoever stirs it
  float bio = fm.b * uGlow * (1. - .6 * mask); c += vec3(.028, .456, 1.) * bio * (.25 + .75 * f2.r) + vec3(.48, .88, 1.) * smoothstep(.55, 1., fm.b * (.5 + f2.r)) * uGlow * .55 + vec3(.007, .13, .57) * bio * .5; c += vec3(.028, .456, 1.) * uGlow * .5 * smoothstep(1.7, 2.2, phase) * smoothstep(3.4, 2.4, phase) * smoothstep(.72, .95, h) * wave * f2.g;
  outColor = vec4(airy(c, toEye, 900.), 1.);
}`;

export class Water {
  readonly group = new Group(); readonly near: Sheet; readonly far: Sheet; readonly u: Uniforms;
  private readonly horizon: Mesh; readonly nearU: Uniforms; readonly farU: Uniforms;
  constructor(r: WebGLRenderer, s: Shared, ground: Ground, detail: { near: Detail; far: Detail }) {
    const table = new DataTexture(TABLE, TABLE_W, TABLE_H, RGBAFormat, FloatType); table.minFilter = table.magFilter = NearestFilter; table.needsUpdate = true;
    const white = new DataTexture(Uint8Array.from({ length: TABLE_W * TABLE_H }, (_, i) => TABLE[i * 4 + 2]! * 255), TABLE_W, TABLE_H, RedFormat); white.minFilter = white.magFilter = LinearFilter; white.unpackAlignment = 1; white.needsUpdate = true;
    const opt = new DataTexture(half(bakeOptics()), OPT_W, OPT_H, RGBAFormat, HalfFloatType); opt.minFilter = opt.magFilter = LinearFilter; opt.needsUpdate = true;
    const G = 312, floor = new Uint8Array(G * G * 4); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const o = (j * G + i) * 4; floor[o] = ground.shallow(((i + 0.5) * SIZE) / G, ((j + 0.5) * SIZE) / G) * 255; floor[o + 3] = 255; }
    const map = new DataTexture(floor, G, G, RGBAFormat); map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = RepeatWrapping; map.needsUpdate = true;
    this.near = new Sheet(detail.near); this.far = new Sheet(detail.far);
    this.u = { uTable: { value: table }, uTableN: { value: white }, uOptics: { value: opt }, uGround: { value: map }, uRipple: { value: ripples(r, s) }, uLace: { value: lace(r, s) }, uFoam: { value: null as Texture | null }, uFoamAt: { value: new Vector4(0, 0, 1, 0) }, uHole: { value: new Vector4(0, 0, REACH, 1) }, uRider: { value: new Vector4() }, uChop: { value: CHOP.map(() => new Vector4()) } };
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
