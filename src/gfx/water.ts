// The water: the sheet bent like the wave, and what light does on it, in it and
// through it. See design/art/art-bible.md section 5.

import { DataTexture, FloatType, Group, HalfFloatType, LinearFilter, Mesh, NearestFilter, PlaneGeometry, RedFormat, RepeatWrapping, RGBAFormat, Vector2, Vector4, type Material, type Texture, type Vector3, type WebGLRenderer } from 'three';
import { clamp, damp, mod, smooth, type Vec3 } from '../core/math.ts';
import { bears, CALM, HASTE, LUMPS, SUNK, TALL, UNDER } from '../sea/boil.ts';
import { FAMILIES, S_BACK, S_FRONT, TABLE, TABLE_H, TABLE_W, COLS, ROWS } from '../sea/profile.ts';
import { bakeOptics, OPT_COLS, OPT_H, OPT_ROWS, OPT_W } from '../sea/optics.ts';
import { CHOP, CREST_REST, GAP, lineShape, lineState, LONG, spot, TROUGH, type Sea } from '../sea/sea.ts';
import { SIZE } from '../sea/field.ts';
import type { Ground } from '../sea/ground.ts';
import { SKY_READ } from './chunks.ts';
import { Coast, COAST, half } from './coast.ts';
import type { Shared, Uniforms } from './shared.ts';
import { EPS, linesAround, REACH, Sheet, type Detail } from './sheet.ts';
import { flutes, lace, ripples } from './textures.ts';
import type { Board } from '../ride/board.ts';
import type { Rip } from '../world/layout.ts';
import SHORE from '../../data/shore.json' with { type: 'json' };
import SEA from '../../data/sea.json' with { type: 'json' };
import { DONE, DOWN, Mouth, opening, toDrawn } from './mouth.ts';
import { RUSH, Rush } from './rush.ts';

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
/** The place of the water resting at s in metres behind the crest of a wave of size 1: grown() and onTable() of src/sea/profile.ts. */
float inSmall(Line l, float s) {
  float k = smoothstep(1., 2.1, l.phase) * (1. - smoothstep(4.6, 5.8, l.phase)), e = max(l.amp - 1., 0.), g = 1. + (max(l.amp, .35) - 1.) * k + e * e / (e + .5) * (1. - k), m = s + smoothstep(1., 1.6, l.amp) * (s * (l.b + l.a * s) - s), t = max(m - 12. * g, 0.); return m / g + max(1. / (1. + (g - 1.) / 6.) - 1. / g, 0.) * t * t / (t + 1.5 * g);
}
/** Where that is on the drawn wave: uAtRest() there. */
float onWave(Line l, float s) {
  float r = inSmall(l, s), x = clamp((r - ${S_FRONT.toFixed(6)}) / ${(S_BACK - S_FRONT).toFixed(6)}, 0., 1.) * (COLS - 1.), i = min(COLS - 2., floor(x)); return mix(texelFetch(uTable, ivec2(int(i), 0), 0).w, texelFetch(uTable, ivec2(int(i) + 1, 0), 0).w, x - i);
}
float chop(vec2 p) { float y = 0.; for (int i = 0; i < 3; i++) y += uChop[i].x * sin(dot(p, uChop[i].yz) + uChop[i].w); return y; }
/** Where the water resting s behind the crest is; w is how white it is. u: uAtRest(s), for the swell that does not break. */
vec4 lift(Line l, float s, float u) {
  float zr = l.c + s * (l.b + l.a * s), dy = .55 * (l.base / .34) * (cos(${LONG.toFixed(9)} * (s - ${CREST_REST.toFixed(1)})) - (${TROUGH.toFixed(9)})), dz = 0., white = 0.;
  if (u > 0. && u < 1.) { vec3 h = family(u, 0., 0.); dz = h.x * l.base; dy += h.y * l.base; }
  if (l.amp > 1e-4) { float v = onWave(l, s); if (v > 0. && v < 1.) { vec3 p = profile(v, l.phase, l.hollow); dz += p.x * l.amp; dy += p.y * l.amp; white = p.z; } }
  return vec4(l.x + dz * l.back.x, dy + chop(vec2(l.x, zr)), zr + dz * l.back.y, white);
}`;

/** 0..1: the thrown sheet has come down to the water in front of the wave, and stays there until the white water behind it stands as far forward as its edge: let go sooner, the tube has a dark hole for an end. The spray has the same in plain numbers: src/gfx/spray/wave.ts. */
export const LANDED = /* glsl */ `float landed(float phase, float hollow) { return smoothstep(2.5, 3.7, phase) * smoothstep(4.68, 4.46, phase) * smoothstep(.35, .6, hollow); }`;

/** The same for an eye in the tube, which sees the edge come down from above to the water: it comes down as what is thrown does, slowly and then faster, so the mouth is one bow. With landed() alone it ran level and then fell, and there stood a corner. In plain numbers: bowed() in src/gfx/mouth.ts. */
export const BOWED = /* glsl */ `float bowed(float phase, float hollow) { float t = clamp((phase - 2.05) / 1.57, 0., 1.); return t * t * smoothstep(4.68, 4.46, phase) * smoothstep(.35, .6, hollow); }`;

const num = (v: number): string => v.toFixed(4);
/** The moment of breaking in which the thrown sheet is drawn for an eye in the tube, m moments further on, and no crease where it is down. In plain numbers: further() in src/gfx/mouth.ts. */
export const FURTHER = /* glsl */ `float lesser(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k / 4.; }
float further(float phase, float m) { if (m <= 1e-4 || phase <= 1. || phase >= ${num(DONE)}) return phase; float k = min(.8, m); return lesser(phase + m * smoothstep(1., 2.1, phase), -lesser(-${num(DOWN)}, -phase, k), k); }`;
/** What stands in the tube before the eye: the rings of its wall and the white water under the sheet go along with the curl, as the tube does, and the water runs through them: the rings pass the eye at a third of its speed (5), the white water boils nearly at its place (1). Fixed to the water they would flash by (design/accessibility-requirements.md, row 2). uRush: which way the eye goes through the water, how much of what is close flies past, and how fast; uRushAt: how far it has come (rush.ts). */
export const ALONG = /* glsl */ `uniform vec4 uRush; uniform vec2 uRushAt; float along(float x, float k) { return x - uEye.x + sign(uRush.x) * uRushAt.x * k; }`;
/** The lumps of broken water: metres over the smooth sea, and how they climb for a metre of rest along x and z. Written from the list of src/sea/boil.ts, on which she stands. */
export const LUMPY = /* glsl */ `vec3 lumps(vec2 q) { float t = uT * ${num(HASTE)}; vec3 o = vec3(-${num(SUNK)}, 0., 0.), n; ${LUMPS.map(([k, share, x, z]) => `n = noised(q * ${num(k)} + t * vec2(${num(x)}, ${num(z)})); o += n * vec3(1., ${num(k)}, ${num(k)}) * ${num(share)};`).join(' ')} return o * ${num(TALL)}; }`;

/** How near her the lip stands back, metres along the wave for a wave of size 1: wholly, and no more. */
export const AWAY = [1.8, 4.5] as const;
/** Where every point of the sheet is drawn. Exported so that a test can follow its sums. */
export const VERTEX = WAVE + LANDED + BOWED + FURTHER + LUMPY + ALONG + /* glsl */ `
uniform int uCols; uniform vec4 uRider, uFoamAt; uniform vec2 uBears; float lean = 1.; // uRider: where she is, and how near the crest or over it: there it does not lean, or she would stand in the water
/** Where the edge of the lip rests: 7.1 metres behind the crest of a wave of size 1. The way back through inSmall(). */
float edge(Line l) { float w = smoothstep(1., 1.6, l.amp), m = 7.1 * max(l.amp, .35), b = 1. + w * (l.b - 1.), a = w * l.a; return abs(a) < 1e-6 ? m / b : (-b + sqrt(max(1e-6, b * b + 4. * a * m))) / (2. * a); }
/** For an eye in the tube the lip is drawn as it stands some metres further back along the wave (mouth.ts). Only the thrown sheet and the water it falls on, never the wall she rides. */
Line shut(Line l, float s) {
  if (uInner.x > .001 && l.phase > 1. && l.phase < ${num(DONE)}) { float r = inSmall(l, s); l.phase = further(l.phase, uInner.x * smoothstep(.35, .6, l.hollow) * max(smoothstep(-1., 3., r), smoothstep(-6.5, -8.5, r) * smoothstep(2., 4.5, length(vec2(l.x - uRider.x, l.c + s * (l.b + l.a * s) - uRider.y))) /* under her board the water stays where it bears her */) * smoothstep(40., 30., abs(l.c - uRider.y)) * smoothstep(40., 25., abs(l.x - uRider.x) / max(1., l.amp))); } return l;
}
float mound(float x, float amp) { float q = x / mix(1., 2.4, smoothstep(1.2, 2.6, amp)); return noise(vec2(q * .62, uT * .9)) * .55 + noise(vec2(q * 1.25 + 7., -uT * 1.9)) * .45; }
/** What the picture adds to the sums of the sea: a standing crest leans out into a thin lip, and a thrown sheet falls until it meets the water. r: metres of rest for a wave of amplitude 1. */
vec4 drawn(Line l, float s, float u) { l = shut(l, s);
  vec4 p = lift(l, s, u); float on = smoothstep(.15, .5, l.amp), r = inSmall(l, s), big = max(1., l.amp), fall = landed(l.phase, l.hollow) * on, out1 = lean * (1. - uRider.z * smoothstep(${AWAY[1].toFixed(1)} * big, ${AWAY[0].toFixed(1)} * big, abs(l.x - uRider.x)) * smoothstep(40., 30., abs(l.c - uRider.y))) * l.amp * on * smoothstep(.40, .95, l.phase) * smoothstep(2.7, 1.1, l.phase) * smoothstep(.2, 4.2, r) * smoothstep(8., 4.2, r);
  p.xz -= l.back * out1 * .8; p.y += out1 * (lean - .8); p.y = mix(p.y, l.base * 2.5 - .75 * l.amp, mix(fall, bowed(l.phase, l.hollow) * on, uInner.y) * smoothstep(3.2, 7., r) * smoothstep(mix(11., 8.7, smoothstep(4.05, 4.4, l.phase)) /* where the tube closes the top of the wave rests nearer to the edge, and stays up */, 7.2, r));
  // where it lands the water is thrown up: a mound of lumps, and on it a thin ragged wall, both its sides drawn together so that the gaps torn into it show the sea behind
  float off = r + 9.85, land = smoothstep(.25, .8, fall), heap = land * smoothstep(2.4, .5, abs(off)); if (heap > .01) { float away = smoothstep(7., 15., length(p.xz - uEye.xz) / sqrt(big)) /* before the eye it stays flat: up close a thin wall is a fold in paper */, lump = mound(l.x + uOrigin.x, l.amp), near = away < 1. && uInner.y > .0 ? mound(along(l.x, 1.), l.amp) : 0. /* what the eye in the tube has beside it goes along with it */; if (near > 0.) { vec2 to = uRider.xy - uEye.xz, q = p.xz - uEye.xz; near = (.18 + .55 * near) * smoothstep(1.2, 3.8, length(q - to * clamp(dot(q, to) / max(dot(to, to), .01), 0., 1.))); } /* never over her board, nor between it and the eye */ p.xz -= l.back * off * l.amp * smoothstep(2.3, 1.2, abs(off)) * land * 1.06 * away; p.y += l.amp * (away * (heap * (.15 + .80 * lump) + land * max(0., 1. - abs(off) / 1.2) * (.35 + 3. * lump * lump) * (1. - .65 * uInner.y) /* from inside it stands before the light, and high it is a peak of ice */) + (1. - away) * uInner.y * heap * near); }
  return p;
}
out vec3 vP, vN, vS; out vec2 vRest; out vec4 vW; out vec4 vL; out vec4 vBack; // vBack: the way behind the wave, metres to the thrown edge and metres of rest behind the crest, both for a wave of size 1
void main() {
  int c = int(position.x); float s = position.y; Line l = line(c), m0 = line(max(c - 1, 0)), m1 = line(min(c + 1, uCols - 1));
  float lx = l.x + uOrigin.x, tall = max(1., l.amp); lean = mix(.7, 1.1, noise(vec2(lx * .16, 7.))) + smoothstep(26., 9., abs(l.x - uRider.x)) * (.07 * noise(vec2(lx * .60 / tall, uT * .5)) + .11 * noise(vec2(lx * 1.9 / tall, uT * .9)) - .09) / sqrt(tall); lean = mix(lean, .9, .8 * uInner.y); // the edge is never a ruled line, but for the eye in the tube, which has it for the rim of the sky; close by only, where the columns are fine enough for it
  vec4 p = drawn(l, s, aU.y); vec3 es = drawn(l, s + ${EPS}, aU.z).xyz - drawn(l, s - ${EPS}, aU.x).xyz, ex = drawn(m1, s, aU.y).xyz - drawn(m0, s, aU.y).xyz;
  vec3 n = normalize(cross(es, ex)); float zr = l.c + s * (l.b + l.a * s); vRest = vec2(l.x, zr);
  Line q = shut(l, s); // broken water is lumpy and boils. Round her board the lumps lie down to the height it rides at: it goes over the foam in one piece
  float foot = landed(q.phase, l.hollow) * smoothstep(2.3, .5, abs(inSmall(q, s) + 9.9)) * smoothstep(.15, .5, l.amp), w = max(p.w * smoothstep(.0, .5, l.amp), foot * .55); if (w > .01) p.xyz += n * w * mix(s < 0. && foot * uInner.y > .01 ? mix(lumps(vRest + uOrigin).x, lumps(vec2(along(l.x, 1.), s)).x, min(1., 4. * foot) * uInner.y) : lumps(vRest + uOrigin).x, uBears.x, uBears.y * smoothstep(${CALM[1]}, ${CALM[0]}, length(p.xz - uRider.xy))) * min(l.amp, 1.);
  vP = p.xyz; vN = n; vS = normalize(es); vW = vec4(onWave(q, s), q.phase, l.hollow, l.amp); vL = vec4(l.d, l.side, s, l.base); vBack = vec4(l.back, 99., inSmall(q, s));
  // metres to the thrown edge, across it: where the sheet comes down the edge runs up and down, and the way along the wave is the short one
  if (s > 0. && l.phase > (uInner.y > .01 ? .9 : 1.9) && l.phase < 4.6) { float e = edge(l), up = (drawn(m1, e, .5).y - drawn(m0, e, .5).y) / max(m1.x - m0.x, .01); vec2 off = abs(p.yz - drawn(l, e, .5).yz); vBack.z = length(vec2(off.x / sqrt(1. + up * up), max(0., off.y - .5 * off.x))) / max(1., l.amp); }
  gl_Position = projectionMatrix * viewMatrix * vec4(p.xyz, 1.);
  // her board is drawn whole while she rides: the water that washes over it steps back behind it
  float whole = uFoamAt.w * smoothstep(3., 1.8, length(p.xz - uRider.xy)); if (whole > .0) { vec3 e = normalize(p.xyz - uEye); vec4 b = projectionMatrix * viewMatrix * vec4(p.xyz + e * whole * .04 / max(abs(dot(n, e)), .2), 1.); gl_Position.z = b.z / b.w * gl_Position.w; }
}`;

const FLAT_VERTEX = /* glsl */ `out vec3 vP; out vec2 vRest; void main() { vP = vec3(position.x + uEye.x, 0., position.y + uEye.z); vRest = vP.xz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;

/** The paint of the water. Exported so that a test can follow its sums. */
export const FRAGMENT = SKY_READ + LANDED + LUMPY + ALONG + COAST + /* glsl */ `
uniform sampler2D uTableN, uOptics, uRipple, uFlutes, uLace, uFoam; uniform sampler2D uGround; uniform vec4 uFoamAt; uniform vec4 uHole; uniform vec4 uRider;
in vec3 vP; in vec2 vRest;
#ifndef FLAT
in vec3 vN, vS; in vec4 vW; in vec4 vL; in vec4 vBack;
vec4 optics(float u, float phase, float hollow) { float x = (clamp(u, 0., 1.) * ${OPT_COLS - 1}. + .5) / ${OPT_W}., y = clamp(phase, 0., 7.) * 4. + .5; return mix(texture(uOptics, vec2(x, y / ${OPT_H}.)), texture(uOptics, vec2(x, (y + ${OPT_ROWS}.) / ${OPT_H}.)), hollow); }
float whiteAt(float u, float phase, float hollow) { float x = (clamp(u, 0., 1.) * ${COLS - 1}. + .5) / ${COLS}., y = clamp(phase, 0., 7.) * 8. + .5; return mix(texture(uTableN, vec2(x, y / ${TABLE_H}.)).r, texture(uTableN, vec2(x, (y + ${ROWS * (FAMILIES - 1)}.) / ${TABLE_H}.)).r, hollow); }
#endif
/** How much of the light from direction d reaches a spot inside a wave: past the lip, or out through the mouth of the tube, mouth.x metres away toward mouth.y (1 or -1; between them, halfway from one curl to the next, it comes from both). */
float open(vec4 o, vec3 d, vec2 back, float amp, vec2 mouth, float soft) {
  float across = dot(d.xz, back), th = atan(max(d.y, -.2), across); th = th < -1.6 ? PI : max(th, 0.);
  float v = smoothstep(o.x - soft * .6, o.x + soft * .6, th) * (1. - smoothstep(o.y - soft * .4, o.y + soft * .6 + step(3.05, o.y), th)) * smoothstep(0., .22, o.y - o.x);
  float along = dot(d.xz, vec2(back.y, -back.x)), run = o.w * amp * abs(along) / max(length(vec2(across, d.y)), .02);
  float away = smoothstep(mouth.x * .55, mouth.x * 1.25 + 1., run) * sat(1. + sign(along) * mouth.y) * mix(smoothstep(.0, .35, abs(along)) /* before the curl the light of the shoulder comes round softly, or it begins on the flat water at a line */, 1., sat(mouth.x)); return max(v, away);
}
/** What comes back out of the water where it is t thin (0 deep, 1 a glass sheet) and the light behind it is p strong. */
vec3 through(float t, float p) { vec3 c = mix(uDeep * .55, uDeep, smoothstep(0., .22, t)); c = mix(c, uFace, smoothstep(.14, .66, t)); float warm = smoothstep(.02, .30, uLip.r - uLip.g); vec3 green = mix(uLip, uFace * 1.30 + vec3(.03, .17, .07), warm); c = mix(c, green * (.62 + .62 * p), smoothstep(.42, 1.02, t) * (.38 + .55 * p)); c = mix(c, uLip * (.80 + .55 * p), warm * smoothstep(.70, 1.06, t) * (.45 + .50 * p)); return c + /* amber only where the wall is thin: mixed into teal it would be sand */ uKey.rgb * uLip * uKey.a * .20 * p * smoothstep(.74, 1.08, t); }
/** A tile that repeats k times in 64 m and is turned by k, and its slope turned back: crossed at right angles they look woven. */
vec2 tile(vec2 p, vec2 k) { return vec2(dot(p, k), p.y * k.x - p.x * k.y) / 64.; }
vec2 turn(vec2 g, vec2 k) { return vec2(g.x * k.x - g.y * k.y, g.x * k.y + g.y * k.x) / length(k); }
float wave0(float a) { return smoothstep(.15, .6, a); }
void main() {
  vec3 toEye = uEye - vP; float dist = length(toEye); vec3 V = toEye / dist; vec2 rest = vRest + uOrigin;
#ifdef FLAT
  if (abs(vP.x - uHole.x) < uHole.z && abs(vP.z - uHole.y) < uHole.w) discard;
  vec3 N = vec3(0, 1, 0), S = vec3(0, 0, 1); float amp = 0., self = 0., h = .25, s = -50., steep = 0., d = 99., side = 1., sheet = 0., phase = 0.; vec2 mouth = vec2(0., 1.); vec4 o = vec4(0., PI, 4., 9.); float r = s; vec2 back = vec2(0, 1); vec4 W = vec4(0.);
#else
  vec3 N = normalize(vN), S = normalize(vS); if (dot(N, V) < 0. && !gl_FrontFacing) N = -N; vec4 W = vW; float amp = vW.w, d = vL.x, side = vL.y, r = vBack.w, s = amp > 1. ? r : vL.z, phase = vW.y; vec2 back = normalize(vBack.xy), mouth = vec2(max(0., 1.5 - d), side);
  vec4 o = mix(vec4(0., PI, 4., 9.), optics(W.x, W.y, W.z), smoothstep(.05, .5, amp));
  float self = whiteAt(W.x, W.y, W.z) * smoothstep(.05, .45, amp), steep = 1. - abs(N.y), sheet = smoothstep(1.6, .6, o.z) * smoothstep(1.8, 2.5, phase) * smoothstep(.2, .6, W.z), h = max(clamp((vP.y + .6 * amp + .5 * vL.w) / (6. * max(amp, .36)), 0., 1.), sheet);
#endif
  float splash = 0., jets = 0., tear = 9., cover1 = 1., hem = 0., strand1 = 0., low1 = 0., hang = 9., rim1 = 0., inside1 = 0., bank = 0.; vec2 at1 = rest; // bank: the white water under the sheet as the eye in the tube sees it, at1: its place there;  inside1: the eye is in the tube and looks at this wave; hang: metres to the edge as it sees it, rim1: the white of that edge; hem: the foam that hangs from the edge of the thrown sheet, in strands; low1: right before the eye the water that lands stays low; the splash along the line where the sheet lands, and the water that shoots up in it
  // the tube: r metres of rest from the crest for a wave of amplitude 1, 7.1 at the edge of the lip; fall: the sheet has come down; cave: how far inside; drape: the thrown sheet ends where it goes over into the top of the wave, and what is white on it ends there too
  float huge = smoothstep(1.2, 2.6, amp), tip = abs(r - 7.1), fall = landed(phase, W.z) * wave0(amp), cave = smoothstep(2.3, 3.9, phase) * smoothstep(4.6, 4.2, phase) * smoothstep(.35, .7, W.z) * wave0(amp) * smoothstep(20., 14., r), drape = smoothstep(14., 11.5, r);
#ifndef FLAT
  // for an eye in the tube the edge is one clean line, thin and bright, and from it hangs a fringe of short threads, each with a drop that falls from it: fine and even, all the way the water falls. They go along with the eye and drift back slowly: fixed to the water they would flicker by
  inside1 = uInner.y * step(uBelow, .5) * smoothstep(50., 35., dist / max(1., amp)); if (inside1 > .01 && phase > 1. && phase < 4.5) {
    if (r > 7.6 && r < 13. && dot(vN, V) < 0.) discard; // the top of the roof, where it is so thin that it comes through: a dark leaf
    float e1 = vBack.z < 50. ? vBack.z : tip, px = fwidth(e1), here = inside1 * wave0(amp) * smoothstep(.3, .7, W.z) * smoothstep(1.45, 2.1, phase) /* softly, where the edge goes behind the bend of the roof */ * smoothstep(4.5, 4.1, phase), x1 = along(vRest.x, 1.) / max(1., amp) * 7. * sqrt(max(1., amp)) + .6 * noise(vec2(rest.x * 1.3, r * .9)), id = floor(x1), fw = fwidth(x1), one = hash(vec2(id, 3.)), some = .62 * smoothstep(.56, .74, noise(vec2(id * .11, 7.))) + .03 /* how many of them there are here: nearly none, and then a group */, is = step(1. - some, hash(vec2(id, 23.))), deep = here * (.17 + .10 * noise(vec2(rest.x * .5, uT * .5))) / sqrt(max(1., amp)), len1 = .25 + .9 * one * one, down = (deep - e1) / max(deep * len1, .01) /* 0 where the thread hangs from the edge, 1 at its end */, aside = abs(fract(x1) - .5 + .7 * (hash(vec2(id, 11.)) - .5));
    hang = e1 - deep; if (hang < 0.) { if (r > 7.1) discard; /* one skin: with its other side every thread is a loop */ float fell = mix(.9, .8 / len1, fract(uT * (1.1 + one) + one * 7.)), thread = mix(.05, .15, hash(vec2(id, 31.))) * (1. - .6 * down) - aside, bead = .11 - length(vec2(aside, (down - fell) * .9)); thread = max(down < 1. ? thread : -1., bead); cover1 = min(cover1, mix(is * smoothstep(-.6 * fw - .01, .6 * fw + .01, thread), .25 * some * smoothstep(1., .0, down), smoothstep(.35, .9, fw))); cover1 *= (1. - .55 * sat(down)) * smoothstep(.2, .42, e1 / max(deep, .01)) /* nothing of it reaches the end of the sheet, or that shows as a line of dots */; if (cover1 < .02) discard; rim1 = here; }
    else rim1 = here * max(smoothstep(1., .4, hang / clamp(2.4 * px, .05 / max(1., amp), .3)), .85 * smoothstep(.16, .05, abs(dot(N, V))) * smoothstep(1.6, .8, e1) /* and where the sheet turns away before its edge, the line runs on along the bend */);
  }
  // the thrown edge tears into fingers, and foam climbs from it into the sheet; where the sheet lands, white water jumps up
  float torn = smoothstep(1.85, 2.3, phase) * smoothstep(4.7, 4.1, phase) * wave0(amp) * smoothstep(.3, .7, W.z), drop = tip, close1 = 0.;
  if (torn > .0) {
  low1 = torn * smoothstep(-5., -7., r) * smoothstep(13., 6., length(vP.xz - uEye.xz) / sqrt(max(1., amp)));
  // the lens goes through a sheet: round the eye it thins out into the threads it falls in, which run down along it with the water, and closes again once she is inside; a hand's breadth from the eye there is none, or its flat pieces show. Only the thrown sheet, not the top of the wave behind it: there is nothing under that
  float much = torn * max(uRider.w, .12) * smoothstep(-3., 1., r) * smoothstep(12.5, 10., r); float whole1 = dist / (much * mix(7., 11., smoothstep(.5, .15, abs(dot(N, V)))) /* wider where one looks along it: there it is a blade across the picture */ + .01); if (whole1 < 1.) { close1 = smoothstep(1., .6, whole1); float sway = rest.x + .5 * noise(rest * vec2(.9, .4)), fine = noise(vec2(sway * 43., rest.y * 1.1)), fil = mix(fine, noise(vec2(sway * 3.3, rest.y * .35)) * .62 + fine * .38, smoothstep(.15, .7, whole1)) - .35 * smoothstep(.55, .1, whole1) * noise(vec2(sway * 43., rest.y * 6.)), gap = whole1 - .18 - .9 * smoothstep(.75, .25, fil + .4 * step(.5, uBelow) * smoothstep(.6, 1., whole1) /* seen from under water they run out to points before the parting ends, or it ends at a straight cut (in the air that hid more of her) */) - .5 * smoothstep(1.2, .0, tip) * close1 /* toward the edge they run out one by one */ - 1.2 * smoothstep(2.6, .8, dist) * smoothstep(1., .7, whole1), soft1 = max(.04, fwidth(gap)); cover1 = smoothstep(-soft1, soft1, gap) * mix(.25, 1., smoothstep(.15, .7, whole1)) /* right before the lens there is no sharp thread */; if (cover1 < .02) discard; }
  vec2 fp = vec2(rest.x * 1.05 + r * .8, r * .5 + 3.); tip = min(tip * mix(1., 1.6, fall), max(vBack.z * mix(.6, .3, fall), tip * .12));
  float finger = r < 1. ? 0. /* too far from the edge to matter */ : (mix(noise(fp), noise(fp * .3), huge) * .75 + mix(noise(fp * 3.6 + uT * .4), noise(fp * 1.1 + uT * .2), huge) * .35) * .46 * smoothstep(2., 2.9, phase) * smoothstep(4.4, 4.1, phase) /* in the white water it has no edge any more */ * smoothstep(.8, .3, fall) * (1. - close1) * (1. - inside1) * step(uBelow, .5) /* from inside the water it is one skin: what is cut out of it shows the dark deep */; if (tip < torn * finger) discard;
  splash = torn * smoothstep(.12, .3, fall) * smoothstep(2.1, .7, abs(r + 9.85)) * (1. - low1); if (splash > .01) { vec2 jp = vec2(rest.x, vP.y) / max(1., amp); jp.x += .55 * noise(jp * vec2(1.9, 2.6) - vec2(0., uT * 2.2)) + .25 * jp.y; jets = noise(vec2(jp.x * 3.3, jp.y * 2.3 - uT * 2.6)) * .42 + noise(vec2(jp.x * 7.1 + 4., jp.y * 4.6 - uT * 4.2)) * .34 + noise(jp * vec2(23., 14.) - vec2(0., uT * 14.)) * .24; tear = max(.08 + .5 * jets, 1.36 * jets - .14) - smoothstep(.5, .85, fall) /* not before its two sides stand together: there is nothing between them */ + abs(r + 9.85) / 1.2 + 1.5 * low1 /* where it lies flat before the eye it has no holes */; cover1 = min(cover1, smoothstep(-.10, .12, tear + mix(.09, .34, smoothstep(12., 3., dist)) * (noise(jp * vec2(61., 37.) - vec2(0., uT * 30.)) - .5))); if (cover1 < .02) discard; if (dot(vN, V) < 0.) self = 1.; }
  if (inside1 > .5 && r < -5.3 && fall > .1) { at1 = vec2(along(vRest.x, 1.), s); float u = r + 9.85, lobes = noise(at1 * vec2(.9, .22) + vec2(0., uT * .2)) * .55 + noise(at1 * vec2(2.6, .5) + vec2(3., -uT * .5)) * .30 + noise(at1 * vec2(6.3, 1.1) - uT * .7) * .15; bank = smoothstep(.5, .9, inside1) * smoothstep(.10, .45, fall) * smoothstep(-5.3, -6.5, r) * smoothstep(1.1, .0, abs(u) / ((u > 0. ? 4.4 : 2.8) * (.20 + lobes))); }
  if (r < -5. || r > 1.) { /* on the wall between all of this is nothing, and half of the picture is wall */ strand1 = noise(vec2(rest.x * 5.2 + r * .7, r * .8)); float jump = fall > .3 && r > 3. ? .3 + .5 * noise(vec2(rest.x * .9, uT * 1.3)) + .9 * noise(vec2(rest.x * 3.1 + rest.y * .6, 9.)) * noise(vec2(rest.x * 1.3 + 7., uT * 1.7)) : 1.; // how high the splash stands against the sheet, metres
  float churn = noise(rest * 1.7 - uT * .6), grow = huge > 0. ? mix(churn, noise(vec2(rest.x * .9 + r * .7, r * .7 - uT * .3)), huge) : churn /* a giant's sheet turns white in long falls: patches as small as its foam are dashes on it */; self = max(self * (1. - torn * smoothstep(3., 1., drop)), torn * (1. - inside1) * smoothstep(finger + .08 + 1.5 * noise(fp * vec2(2.1, 1.) + 9.) * strand1 * strand1, finger, tip)); hem = torn * smoothstep(4., 5.2, r) * drape * (1. - fall * .5); strand1 = mix(-.2, strand1, smoothstep(.0, .09, tip - finger)); self = max(self, max(smoothstep(3.88, 4.3, phase + .7 * (grow - .5) + .3 * (strand1 - .5) - .24 * inside1 * smoothstep(4.2, 3.95, phase)) * smoothstep(2.5, 4., r) * smoothstep(14., 11., r) /* where the tube closes the sheet goes over into the white water, it has no cut end */, max(smoothstep(.12, .3, fall) * (1. - smoothstep(.4, .8, inside1)) * max(smoothstep(1.5, 1.2, abs(r + 9.85)) * smoothstep(.24, .45, fall), (.60 + .4 * churn) * smoothstep(1.8, .8, abs(r + 9.85) + 1.3 * (noise(rest * 1.3 + uT * .5) - .5))), smoothstep(.3, .7, fall) * smoothstep(3., 4., r) * drape * smoothstep(jump, jump * .2, (vP.y + .5 * amp) / max(1., amp))))) * (1. - .8 * close1 * smoothstep(2., 4., r)) * mix(1., .24 + .62 * churn, low1) /* foam that opens, no solid heap */; }
  }
#endif
  float L = uKey.a, wave = smoothstep(.15, .6, amp), far = smoothstep(14., 150., dist), nearer = 1. - smoothstep(8., 50., dist);
  float wall = wave * smoothstep(-20., -9., s) * (1. - smoothstep(6.2, 8.2, s)) * (1. - self), rising = wave * smoothstep(-13., -8., s) * (1. - smoothstep(6.8, 8., s));

  // --- shape: wind ripples, and the flutes the climbing water draws up the wall. The sun sees all of it (slope), the mirror only what the eye can follow (mild): else the water looks combed
  vec2 K1 = vec2(5., 3.), K2 = vec2(14., -8.), K3 = vec2(50., 14.); vec4 r0 = texture(uRipple, rest / 32. + uT * vec2(.006, .016)), r1 = texture(uRipple, tile(rest, K1) + uT * vec2(.021, -.012)), r2 = texture(uRipple, tile(rest, K2) + uT * vec2(.031, -.044)), r3 = texture(uRipple, tile(rest, K3) + uT * vec2(.05, .06));
  float gust = smoothstep(.30, .72, noise(rest * .021 + uT * .03) * .7 + noise(rest * .055) * .3), calm = mix(mix(.55, 1.25, gust), .40, rising), drove = noise(rest * vec2(.11, .04));
  // a rip: deep, smooth water between two ragged edges, and choppy water along them
  vec4 g = texture(uGround, rest / ${SIZE}.); float lane = g.g + .20 * (drove - .5) + .12 * (r0.b - .5) + .10 * (gust - .5) * step(.01, g.g), near1 = (1. - rising) * smoothstep(260., 130., dist) /* far off it would be a ruled line under the horizon */, rip = smoothstep(.40, .62, lane) * near1, rim = smoothstep(.20, .40, lane) * (1. - rip) * near1; calm *= 1. - .78 * rip + .7 * rim;
  vec2 fq = vec2(rest.x + (drove - .5) * 2.8 + (noise(rest * vec2(.37, .07) + 9.) - .5) * 1.1, rest.y) / vec2(32., 64.); vec4 fl = texture(uFlutes, fq), fl2 = texture(uFlutes, fq * vec2(3., 2.) + .37), fl3 = texture(uFlutes, fq * vec2(8., 4.) + .71); float herd = mix(mix(.25, 1.10, smoothstep(.22, .78, noise(vec2(rest.x * .19, rest.y * .07 + 5.)))), .50, cave) * mix(1., .12 + 1.05 * smoothstep(.34, .74, drove), .85 * huge), top = 1. - .7 * wave * smoothstep(.40, .70, h), ribs = wall * herd * mix(1., .30, smoothstep(30., 140., dist)), close = 1. - smoothstep(3., 18., dist);
  if (inside1 > .01) self = max(bank, self * (1. - inside1 * mix(.25, .62, smoothstep(5., 1., r)))); // the white water that chases her is a few streaks on the wall: many of them are grey stripes over its rings
  float ring = 0., ringed = 0.; // the rings of the tube: 1 on the side of a rib that looks to the mouth, -1 in its furrow; and how much they count here
  if (inside1 > .01) { float ahead = vRest.x - uEye.x, x2 = along(uEye.x + sign(ahead) * 13. * log(1. + abs(ahead) / 13.) /* the further off, the broader they are: each takes its share of the picture, and there are ten of them and not a hundred */, 5.) + (drove - .5) * 3.; x2 += 2.6 * noise(vec2(x2 * .33, rest.y * .05)); /* broad ones and narrow ones, and some run into each other */ ring = (texture(uFlutes, vec2(x2 * 1.5, rest.y * 1.5) / vec2(32., 64.)).b - .5) * -3.4 * side; ring *= 1.15 / sqrt(1. + ring * ring) /* no ring has a hard border */ * mix(.12, 1., smoothstep(.25, .72, noise(vec2(x2 * .23 + 7., rest.y * .11)))); ringed = inside1 * (1. - self) * smoothstep(1.5, 5., dist) * smoothstep(46., 24., dist) * mix(.15, 1., smoothstep(-9.5, -5., r)) * mix(.25, 1., smoothstep(.3, 1.5, phase)) /* the flat sea beside the wave and its shoulder far ahead are bent by nothing */; }
  float quiet = mix(.45, 1., smoothstep(1.5, 7., length(vP.xz - uFoamAt.xy))), crisp = smoothstep(.45, .85, h) * close;
  vec2 w0 = (r0.xy - .5) * .46, w1 = turn(r1.xy - .5, K1) * .46 * nearer, w2 = turn(r2.xy - .5, K2) * .40 * nearer, w3 = turn(r3.xy - .5, K3) * .29 * close, slope = (w0 + w1 + w2 + w3) * vec2(1.15, 1.) * calm + vec2((fl.r - .5) * .56 * top + (fl2.r - .5) * .30 * nearer + (fl3.r - .5) * .22 * close, (fl.g - .5) * .06) * ribs, mild = (w0 * .48 + w1 * .34 + w2 * .36 + w3 * .36) * calm * mix(1., .7, wall) + vec2((fl.b - .5) * mix(.26, .54, rising) * top * (1. + 1.1 * cave) + (fl2.r - .5) * (.05 + .13 * crisp) * nearer + (fl3.r - .5) * .12 * crisp, 0.) * ribs * quiet;
  slope -= (w2 + w3) * calm * inside1 * .70 * smoothstep(18., 5., dist) + vec2(.16 * side * ring * ringed, 0.);
  float facing = mix(.42, 1., smoothstep(.02, .34, dot(N, V))); // seen flat, the ripples that turn away hide behind the others
  vec3 T = normalize(cross(N, S)), nn = normalize(N - (T * slope.x + S * slope.y) * facing), nm = normalize(N - (T * mild.x + S * mild.y) * facing); float NV = dot(nn, V); nn = normalize(nn + V * (.5 * (NV + .05 + sqrt((NV - .05) * (NV - .05) + .006)) - NV)); NV = dot(nm, V); float low = .5 * (NV + .08 + sqrt((NV - .08) * (NV - .08) + .016)); nm = normalize(nm + V * (low - NV)); NV = low;
  float lee = open(o, normalize(mix(uKeyDir, vec3(0, 1, 0), .3)), back, amp, mouth, .5), sky = open(o, vec3(0, 1, 0), back, amp, mouth, 1.), shade = open(o, uKeyDir, back, amp, mouth, .2), lit = max(lee * .8, sky);

  // --- the body: light that comes back out of the water. Dark and deep below, bright where the wave is thin and the sun stands behind it
  float to = max(dot(-V, uKeyDir), 0.), phaseLight = (.34 + .34 * to * to + .50 * pow(to, 8.)) * mix(1., .62, uNight);
  float flung = smoothstep(1.7, 2.2, phase) * smoothstep(.3, .6, W.z), top1 = wave * smoothstep(-13., -8., s) * (1. - smoothstep(mix(4., 6.8, flung), mix(12., 8., flung), s)); // the glow of the crest goes over into the back within 8 m, that of a thrown lip ends with the lip
  float thin = top1 * smoothstep(.02, .86, h) * mix(1., .62, smoothstep(18., 110., abs(d))); thin += top1 * (.13 * (fl.g - .5) + .10 * (r0.b - .5)) * (.35 + thin) * mix(1., .4, far); thin *= 1. - .6 * cave; thin = max(thin, sheet * (1. - cave));
  thin += (1. - top1) * (.10 + .10 * (1. - gust) + .20 * max(vP.y, 0.) + .10 * (r0.b - .5)); // open water, and the back of a wave. Added, not the larger of the two: that sinks to half where the one goes over into the other, a dark road along the crest
  vec3 c = through(thin, phaseLight) * mix(.62, 1., lit) * mix(vec3(1.), vec3(.6, 1.12, 1.28), .8 * cave);
  { vec3 K = normalize(vec3(normalize(uKeyDir.xz + 1e-4) * .9, .45).xzy); float tilt = (fl.b - .5) * .55 * top + ((fl2.r - .5) * .22 + (fl3.r - .5) * .22 * crisp * (1. - cave)) * nearer + (w1.x + w2.x) * .45; c *= 1. + rising * (1. - .7 * far) * herd * (1. + .8 * cave) * clamp(tilt * dot(T, K) * -1.3 - (w1.y + w2.y) * .5 * (1. - .6 * crisp), -.28, .4) * mix(1., .6, smoothstep(.5, .95, h)); } // seen from the front the wall mirrors nothing: there the ribs show in the light that comes through
  float dusk = (1. - uNight) * smoothstep(.45, .2, uSunDir.y), trough = dusk * (1. - rising) * (1. - .7 * far) * smoothstep(.66, .32, r0.b); c = mix(c, uFace * .62, .42 * trough); // between the ribbons of warm light the sea stays blue green
  c += uKey.rgb * L * dusk * phaseLight * rising * (1. - cave) * .20 * smoothstep(.62, 1.05, h); // and the thin top of a wave lets the low sun through
  c *= 1. - mix(.34, .52, uNight) * rip; float bed = mix(11., 1.1, g.r * (1. - rip)), depth = bed + rising * max(vP.y + .5 * amp, 0.) + 1.6 * (r0.b - .5) + 2.4 * rising * (r1.b - .5), show = exp(-max(depth, .4) * (.16 + .16 / max(V.y, .22))) * 1.7 * mix(.3, 1., smoothstep(.1, .45, uSunDir.y)) * (1. - rising * smoothstep(.02, .60, h)) * (1. - smoothstep(120., 320., dist)); // the water of the wave stands over the bed as well: it fades out up the foot
  vec3 over = vec3(0.); float pale = 0.; if (show > .002) { vec2 p = rest - V.xz / max(abs(V.y), .25) * min(bed, 4.) * .5; float big = fbm(p * .13 + 3.), coral = smoothstep(.44, .64, big); p += 2.6 * vec2(big, noise(p * .31)); vec3 ground = uShallowTint * mix(1., .66, coral) * (.94 + .12 * noise(p * 1.7)); float net = texture(uLace, p / 16. + uT * .006).r * texture(uLace, p / 9.1428571 - uT * .007).r; ground *= 1. + mix(.85, 1.3, smoothstep(5., 22., dist)) * net * smoothstep(.2, .5, uSunDir.y) * exp(-depth / 3.) * nearer; pale = sat(show - .002) * .85; c = mix(c, ground, pale); over = ground; pale *= smoothstep(.45, .1, uSunDir.y) * mix(.6, 1., smoothstep(.0, .12, uSunDir.y)) * (1. - uNight); }
  // near a shore: how far it is, the low surf before it, and the last hand's breadth of water, through which the wet sand shows, so that sea and sand have no edge between them
  vec4 sh = shoreAt(vP.xz); vec3 surf1 = vec3(0.); vec2 pxX = dFdx(vP.xz), pxY = dFdy(vP.xz), pxS = vec2(dFdx(sh.x), dFdy(sh.x)); float shorePx = min(abs(pxS.x) + abs(pxS.y), 2.5), seaPx = max(shorePx, .7 * max(length(pxX), length(pxY))) /* metres of water in one point of the picture: toward the shore, and any way */, brim = 0., clear1 = 0., deep1 = 9., shoal = smoothstep(mix(${num(SHORE.mirror.from)}, ${num(SHORE.mirror.night.from)}, uNight), mix(${num(SHORE.mirror.full)}, ${num(SHORE.mirror.night.full)}, uNight), sh.x) * uIsle.w;
  if (sh.x < 18.) { float sandy = smoothstep(.35, .65, sh.z), out1 = max(sh.x + sandy * vP.y / ${num(SHORE.swash.slope)} * smoothstep(9., 0., sh.x), 0.); /* from where the water stands now, which can be some way up the sand */ surf1 = surf(vP.xz + uOrigin, out1, sh, shorePx); float high1 = .35 * smoothstep(-.05, .10, uKeyDir.y) + .40 * smoothstep(.3, .46, uKeyDir.y); if (sh.z > ${num(SHORE.edge.sand[0]!)}) { float flat1 = max(length(V.xz), 1e-3), out2 = (shoreAt(vP.xz - V.xz / flat1 * ${num(SHORE.edge.step)}).x - sh.x) / ${num(SHORE.edge.step)}; clear1 = smoothstep(${num(SHORE.edge.sand[0]!)}, ${num(SHORE.edge.sand[1]!)}, sh.z) * uIsle.w * uAfloat * smoothstep(${num(SHORE.edge.meets[0]!)}, ${num(SHORE.edge.meets[1]!)}, V.y / flat1 - ${num(SHORE.edge.falls)} * clamp(out2, -1., 1.)); } /* only where the look that goes on under the water soon meets the ground: past the tip of a beach it would come out below the island, in the sky. out2: metres it gets away from the shore for each metre it goes on, over one step in the picture of the shore: from one point of the picture to the next a graphics card knows it only in coarse steps */ deep1 = sh.x * ${num(SHORE.swash.slope)} + vP.y; brim = sandy * uIsle.w * max(smoothstep(${num(SHORE.brim.deep)}, .02, out1 * ${num(SHORE.swash.slope)} + .10 * (r0.b - .5)), .8 * smoothstep(${num(SHORE.brim.last)}, .5, sh.x)) /* a wave that comes over the sand is thin as well */; c = mix(c, mix(UNDER * (.7 * uAmbient + uKey.rgb * L * high1), uShallowTint * mix(1., ${num(SHORE.brim.night)}, uNight), ${num(SHORE.brim.tint)}), brim * mix(${num(SHORE.brim.much)}, ${num(SHORE.brim.edge)}, smoothstep(.6, 1., brim))); }
  // the crest that leans out: a bright thin edge, and its shadow on the face below
  vec3 glow = vec3(min(uLip.r, uLip.g * .12), uLip.g, max(uLip.b, uLip.g * .62)); // what thin water lets through: the lip's green even at sunset, amber only at the very edge
  float lean = wave * smoothstep(.40, .95, phase) * smoothstep(2.7, 1.3, phase) * smoothstep(-3.4, -2.6, r), brow = 0.;
  if (lean > .01) {
    float grain = ((r1.b - .5) * .8 + (r2.b - .5) * .6) * nearer + (fl2.b - .5) * .6, rag = r + 1.5 * (mix(noise(vec2(rest.x * .55, 5.)), noise(vec2(rest.x * .13, 5.)), huge) - .5) + 1.2 * grain; brow = lean * smoothstep(.8, 4., rag) * smoothstep(6.4, 4.6, r); c *= 1. - .26 * lean * smoothstep(-3.2, 1.2, rag) * smoothstep(3.6, 1.2, rag);
    c = mix(c, mix(uFace * 1.05, glow * (.75 + .35 * to), smoothstep(1., 4.6, rag)) * (1. + .5 * grain) + uKey.rgb * L * (.08 * to + 1.1 * pow(1. - NV, 3.)) * max(to, .4) * mix(1., .7, uNight), brow * .80);
  }
  // the sheet overhead: dark at its root and far inside, light shines through only where it is thin or stands before the light. Threads of the throw wind through it, thick and thin
  float glass = cave * smoothstep(-.6, 1.6, r) * smoothstep(12., 9.5, r);
  if (glass > .01) {
    vec2 th = vec2(rest.x + .5 * rest.y + (noise(rest * vec2(.8, .3)) - .5) * .9, rest.y) / vec2(8., 32.); vec4 fine = texture(uLace, th * vec2(4., 1.) + .31); float thread = texture(uLace, th).a * .6 + fine.a * .4, rim = 1. - smoothstep(.0, 7.4, min(abs(r - 7.1), tip * 5.)), beam = max(pow(to, 2.4), .7 * smoothstep(.25, .85, uKeyDir.y));
    float clear = sat(.16 + rim * .84 + (thread - .52) * (.46 - .20 * rim)) * mix(.45, 1., beam), lens = smoothstep(.75, .1, tip);
    vec3 roof = mix(mix(uDeep * .8, uFace * .8, smoothstep(.0, .34, clear)), glow, smoothstep(.22, .95, clear) * .92); roof *= 1. - .30 * smoothstep(.45, .75, tip) * smoothstep(1.15, .75, tip); roof = mix(roof, uLip * 1.05 + uKey.rgb * L * .30 * beam, lens * (.35 + .5 * thread)); float climb = fall * smoothstep(.0, .5, .55 + .9 * (thread - .5) + 1.1 * (fine.g - .5) - .42 * (vP.y + .3 * amp) / max(amp, .35)), strand = smoothstep(.62, .95, fine.g + .5 * (thread - .5)) * smoothstep(.45, .8, noise(rest * vec2(.9, .8) + 3.)) * .16; roof = mix(roof, uFoamTint * mix(.62, 1.02, beam), max(climb * .9, strand)); c = mix(c, roof, glass);
  }
  // the milk of tiny bubbles behind a broken wave
  vec2 fuv = (vRest - uFoamAt.xy) / uFoamAt.z + .5; float inside = smoothstep(.5, .46, max(abs(fuv.x - .5), abs(fuv.y - .5))); vec4 fm = texture(uFoam, fuv) * inside; c = mix(c, mix(uFace, uLip, .5) * mix(.72, .95, lit), sat(fm.g) * .42 * (1. - .8 * rip));

  // --- the mirror
  float rough = .06 + .09 * far * mix(.5, 1.2, gust); vec3 R = reflect(-V, nm); float under = smoothstep(.06, -.45, R.y); R = normalize(vec3(R.x, sqrt(R.y * R.y + .004) + rough, R.z)); float F = (.02 + .98 * pow(1. - NV, mix(3.1, 4.6, wall))) * mix(1., .80, max(far, wall));
  vec3 mirror = skyAt(R, mix(4.3, 3.4, far)); mirror /= 1. + .35 * max(max(mirror.r, max(mirror.g, mirror.b)) - .8, 0.); mirror = mix(mirror, uDeep, .5 * under) * mix(uMid / max(uMid.r, uMid.b), vec3(1.), mix(.75, 1., far)); // it rolls off instead of clipping
  float seen = mix(1., open(o, reflect(-V, nm), back, amp, mouth, mix(1.5, .5, smoothstep(.1, .5, steep))), smoothstep(.2, .6, W.z) * wave * smoothstep(80., 25., d) /* far down the shoulder nothing stands before the sky */); mirror = mix(through(mix(.35, .85, lit), phaseLight) * .85, mirror, seen);
  F *= 1. - .40 * trough; float grey = dot(mirror, vec3(.3333)); mirror = max(mix(vec3(grey), mix(mirror, uKey.rgb * grey * 1.35, .45 * dusk * cave), 1. + dusk * (.15 + .42 * cave + .30 * pow(to, 4.))), 0.) * vec3(1., 1. + .26 * dusk * cave, 1.); F *= 1. - .82 * cave * rising * smoothstep(.08, .45, steep) * (1. - pow(max(dot(R, uKeyDir), 0.), 6.)); F *= mix(1., min(1.2, smoothstep(.0, .42, F) * 1.3), .8 * dusk * cave); // the wall of a tube is deep and clear, its foot warm from the mouth
  if (shoal > .004) { vec4 land = landAt(reflect(-V, normalize(mix(N, nm, ${num(SHORE.mirror.breaks)}))), -V.xz); mirror = mix(mirror, land.rgb / max(land.a, .001), land.a * shoal * smoothstep(${num(SHORE.mirror.steep[0]!)}, ${num(SHORE.mirror.steep[1]!)}, V.y) * (1. - .55 * brim) * mix(mix(${num(SHORE.mirror.much)}, ${num(SHORE.mirror.noon)}, smoothstep(${num(SHORE.mirror.low[0]!)}, .8, uSunDir.y)), ${num(SHORE.mirror.night.much)}, uNight)); } // the land stands on its head in the water before it, drawn out and broken by the ripples
  if (inside1 > .01) mirror = mix(mirror, mix(uFar, uMid, .2) * .8, smoothstep(.45, .05, F) * .8 * (1. - .6 * to * to) * inside1 * dusk);
  c = mix(c, mirror, F * (1. - .85 * max(glass, brow * .8)) * (1. - .52 * rip) * (1. - .55 * brim)); // smooth water one looks into: it gives back half the sky
  if (ringed > .01) { float graze = pow(1. - sat(dot(normalize(N), V)), 2.), lay = ringed * mix(.72, 1., smoothstep(5., 18., dist)) * (1. - glass) * mix(.28, 1., smoothstep(3.5, -2., r)) * smoothstep(8., 6., r), floor1 = smoothstep(.4, .0, h), much = min(smoothstep(-.1, .9, ring) * lay * mix(mix(.16, .38, dusk), mix(.36, .76, dusk), smoothstep(.08, .55, graze)) * (1. + .9 * to * to * floor1 * dusk), .9), full = smoothstep(.05, .34, much); vec3 shine = mix(mirror, mix(mix(uFar, uMid, .30), mix(mix(uFar, uMid, .6), mix(uMid, uNear, .55), floor1) /* on the floor the orange of the mouth, higher up the rose above it */, full), mix(.85, .55, full) * dusk); /* a breath of orange over the deep is brown: where it is thin it is violet */
    c = mix(c, uDeep * (1. + lit) + .08 * uFace, lay * mix(.6 * dusk, .85, smoothstep(.25, -.7, ring))); c = mix(c, shine, much); c *= 1. + .22 * ring * ringed * glass; }
  c *= 1. + .30 * surf1.z * (1. - .85 * brim) * smoothstep(1.4, .4, shorePx); c = mix(c, over, mix(.3, 1.05, smoothstep(12., 50., dist)) * pale); // under a low sun the near sides of the ripples still show the bed: lighter than the deep, not only greener

  // --- the sun on it: every facet that tips the right way flashes; far off they run together into one path
  vec3 H = normalize(V + uKeyDir); float sun = 0.;
  if (dot(nn, H) > .82) {
    vec4 fine = texture(uRipple, inside1 > .5 ? vec2(along(vRest.x, 2.), rest.y) / 8. + uT * vec2(.02, .03) : rest / 2.2857143 + uT * vec2(-.06, .05)); vec4 dust = texture(uRipple, rest.yx / .6956522 + uT * vec2(.09, .07)); float tiny = 1. - smoothstep(6., 34., dist); vec2 more = ((fine.xy - .5) * vec2(.58, .46) + (dust.xy - .5) * 1.14 * tiny) * mix(1., .55, rising) * mix(1., mix(.45, .9, smoothstep(4., 20., dist)), inside1); vec3 ns = normalize(nn - T * more.x - S * more.y);
    float nh = max(dot(ns, H), 1e-3), m2 = mix(.0032, .026, smoothstep(3., 110., dist)) * (1. + .8 * inside1), D = exp(-(1. / (nh * nh) - 1.) / m2) / (m2 * nh * nh * nh * nh);
    sun = D * (.02 + .98 * pow(1. - max(dot(V, H), 0.), 5.)) * .10; sun = max(sun - .13 - .9 * sat(uKeyDir.y * 1.3 - .2), 0.); sun *= mix(1., .12 + 1.1 * smoothstep(-.12, .22, r2.b - .5 + .5 * (fine.b - .5) + .4 * (r0.b - .5)), smoothstep(5., 22., dist) * (1. - .7 * far));
    float cap = mix(3.4, 1.4, far) * mix(1., .5, uNight); sun = cap * (1. - exp(-sun / cap)) * shade * (1. - .92 * cave * smoothstep(.30, .55, h)) * (1. - self) * smoothstep(.6, 3.2, dist) * (1. - .92 * rip) * mix(1., 1.5 * smoothstep(-.15, .5, ring), ringed * (1. - .8 * smoothstep(12., 30., dist))) * (1. - .8 * lean * smoothstep(-2.8, -.4, r) * smoothstep(3.4, 2., r)); // no row of glints where the lip begins to lean out
  }
  c += mix(uDisc, uKey.rgb, .6) * min(L, 1.1) * sun;

  // --- foam: solid while it is fresh, then holes open in it, big and small, then torn lace, then lone flecks. How much of it is left moves one threshold through one picture
  float spread = fall > .01 && r < 0. ? smoothstep(.2, .8, fall) * smoothstep(4.6, .6, abs(r + 9.6) + 1.6 * (noise(rest * .7) - .5)) * (1. - inside1) : 0., w = max(max(fm.r, spread * .80), surf1.x), fresh = max(smoothstep(.35, .95, fm.b) * smoothstep(.2, .7, w), surf1.y); vec2 warp = (vec2(noise(rest * .9), noise(rest * .9 + 31.)) - .5) * 1.1;
  // white water that flies past right before the eye is drawn long, the way the eye goes through it: in shreds it would flash (accessibility-requirements.md, row 2). Before the streaks come the lace melts, or its holes and the streaks cross like threads in cloth. Her own track keeps its lace
  float rush = uRush.z * smoothstep(${num(RUSH.near[1]!)}, ${num(RUSH.near[0]!)}, dist / max(uRush.w, 1.)); vec4 f1 = texture(uLace, (rest + warp) / 10.6666667), f2 = texture(uLace, (rest + warp * .5) / 4.5714286 + .37), f3 = texture(uLace, rest / 1.7297297 + .11), g2 = f2, g3 = f3;
  if (rush > .004) { vec2 q = vRest - uEye.xz; q = vec2(dot(q, uRush.xy) * ${num(RUSH.long)}, q.y * uRush.x - q.x * uRush.y) + uRushAt; vec4 l1 = texture(uLace, q * 7. / 32. + .61, ${num(RUSH.soft)}), l2 = texture(uLace, q * 37. / 64. + .83, ${num(RUSH.soft)}); float melt = smoothstep(0., ${num(RUSH.melt)}, rush); f1 = mix(mix(f1, vec4(.5), melt), l1, rush); f2 = mix(mix(f2, vec4(.5), melt), l1, rush); f3 = mix(mix(f3, vec4(.5), melt), l2, rush); }
  float grain1 = min(fwidth(f3.g) * .4 + fwidth(f2.g), .5); /* how much the lace changes from one point to the next: the low surf never breaks into single points */
  float dim = 1. - .62 * cave * rising /* on the dark wall of a tube scraps look like mould */, loose = max(fm.r * (1. - smoothstep(.05, .30, fm.a)), surf1.x), left = max(loose, spread * .80) * mix(.72, 1.10, fresh), holes = min(f1.g + .45 * smoothstep(.45, 1.05, w), f2.g + .12) + (f3.g - .5) * .40 + (f1.b - .5) * .22, soft = mix(.20, .08, sat(w)) + (.16 * smoothstep(.15, .9, seaPx) + .8 * grain1) * smoothstep(.0, .1, surf1.x), body = smoothstep(.95 - left, 1.55 - left, holes); float cover = smoothstep(1. - left - soft, 1. - left + soft, holes) * smoothstep(.02, .20, left) * mix(.70, 1., body) * mix(1., .62, smoothstep(loose, loose + .3, spread)) * /* little of it is thin as well as torn */ mix(mix(.30, .20, rising), 1., smoothstep(.15, .60, left)) * dim; { float calm1 = smoothstep(.3, .9, seaPx) * smoothstep(0., .1, surf1.x); cover = mix(cover, max(surf1.x * (.45 + .5 * f1.g), fm.r * cover), calm1); } cover *= 1. - mix(.7, .94, ringed * rising) * rush; // from far away the low surf is one calm line; and old foam drawn long is only a breath, or it is grey bands
  // her own track: one strip from the tail, dense at the board, bubbles only along its edges; then it opens into lace. It stands on the water: its side toward the light and the sky is bright, the other blue, and it throws a little shadow
  float own = 0., relief = 0.;
  if (fm.a > .02) {
    float young = smoothstep(.34, 1., fm.b); vec2 to2 = vec2(dot(uKeyDir, T), dot(uKeyDir, S) + 1.2 * steep); to2 /= length(to2) + .2; float there = texture(uFoam, fuv + to2 * .42 / uFoamAt.z).a, lace = g3.g * .62 + g2.g * .38; vec4 f4 = texture(uLace, (rest + to2 * (.07 + .008 * dist)) / 1.7297297 + .11);
    float much = (.58 + .58 * young) * smoothstep(.0, .30, fm.r), in1 = smoothstep(.28, .84, fm.a) * much, in2 = smoothstep(.28, .84, there) * much; own = smoothstep(.90 - in1, 1.08 - in1, lace);
    relief = clamp((in1 - in2) * .7 + (g3.b - f4.b) * 1.2 + (g3.g - f4.g) * .30, -.6, .6); c *= 1. - .30 * smoothstep(.86 - in2, 1.25 - in2, f4.g * .62 + g2.g * .38) * (1. - own); fresh = young; cover = max(cover, own * mix(.80, 1., young)); body = max(body, own);
  }
  // old foam the climbing water pulls out: the same lace drawn long up the wall, only its finest threads, in a few places
  float strands = .5; if (wave > .01) { strands = texture(uLace, vec2(rest.x + .4 * warp.x, rest.y) / vec2(3.2, 12.8) + .13).g; if (rising > .0 && h < .95) { /* higher up there are none */ float few = smoothstep(.50, .82, noise(vec2(rest.x * .30, rest.y * .11) + 3.)), threads = rising * few * smoothstep(.86, 1.14, strands + .30 * (f3.g - .5) + .24 * (f2.g - .5)) * (1. - smoothstep(.70, .95, h)) * (1. - smoothstep(25., 70., dist)); threads *= .58 * smoothstep(.42, .70, noise(rest * vec2(.9, .5) + 9.) + .5 * (f2.b - .5)) * mix(1., .5, smoothstep(1.2, 2.6, amp)); /* torn to a board's length: whole, they are scratches */ threads = max(threads, .24 * rising * smoothstep(.36, .66, noise(vec2(rest.x * .22 + 8., rest.y * .10))) * smoothstep(.66, 1.02, strands + .26 * (f3.g - .5) + .20 * (f2.g - .5)) * smoothstep(.05, .25, h) * (1. - smoothstep(.45, .92, h)) * (1. - smoothstep(20., 60., dist))); /* and some as thin as breath */ threads *= 1. - .85 * inside1; /* they would cross the streaks of the white water that flies past */ cover = max(cover, threads * dim); body = max(body, threads); } }
  if (bank > .01) { vec4 b1 = texture(uLace, at1 * vec2(6., 3.) / 32. + .61, 1.), b2 = texture(uLace, at1 * vec2(28., 15.) / 64. + .83, 1.); float own1 = smoothstep(.0, .2, bank); b1 = mix(vec4(.5), b1, .8); f1 = mix(f1, b1, own1); f2 = mix(f2, b1, own1); f3 = mix(f3, b2, own1); } // the white water under the sheet has its own torn lace, which stays with it
  float fly = rush * smoothstep(.2, .0, bank), boil = self > .01 ? smoothstep(.34 - .16 * fly, .60 + .16 * fly, self + (f1.g * .4 + f2.g * .6 - .5) * .7 + (f3.g - .5) * .6 * (1. - self) * max(fly, smoothstep(.15, .45, self))) * mix(1., mix(${num(RUSH.thin)}, 1., smoothstep(.75, 1., self)), fly) : 0., mask = sat(max(cover, boil)); relief *= 1. - boil * mix(.35, 1., smoothstep(7., 24., dist)); /* in water that is white itself her strip has soft sides, and from afar none: there they are stitches */
  // the edge about to go over feathers in the wind
  float feather = wave * smoothstep(1.05, 1.9, phase) * smoothstep(3.6, 2.4, phase) * smoothstep(.90, 1.0, h + .12 * (strands - .5) + .06 * (f2.b - .5)) * mix(1., smoothstep(1., .2, tip), smoothstep(1.7, 2.1, phase));
  if (lean > .01) feather = max(feather, lean * smoothstep(.35, .75, phase) * smoothstep(6.6, 5.2, r) * smoothstep(.0, .30, smoothstep(1.6, mix(2.8, 3.3, huge), r + .5 * (strands - .5)) * mix(.55, 1.15, smoothstep(.30, .70, noise(vec2(rest.x * mix(.42, .2, huge), uT * .4 + 3.)))) - .98 + .50 * f2.g + .55 * f3.g)); mask = max(mask, feather * .85 * (1. - inside1 * smoothstep(1.2, 1.7, phase))); // first a broken white line, whole only near the curl
  if (mask > .002) {
    vec2 p = bank > .01 ? at1 : rest; float t = uT * .8, heap = 0., pit = 0., round1 = .5; vec3 fn = N;
    if (boil < .99) fn += (vec3(noise(p * 1.9 + t) - .5, 0., noise(p * 1.9 + 40. - t) - .5) * .52 + vec3(noise(p * 6.1 - t) - .5, 0., noise(p * 6.1 + 71.) - .5) * .24 * nearer) * (1. - boil);
    if (boil > .01) { // broken water: the light falls on the same lumps the sheet is bent into, and on finer ones it cannot carry: round tops, narrow creases
      vec3 big = lumps(p); if (bank > .01) p.y *= .45; /* seen flat, round lumps are long ones */ vec3 mid = noised(p * 3.1 + vec2(t, -t * .6)), fine = noised(p * 9.7 - t); vec2 k = 2. * vec2(mid.x, fine.x) - 1., a = sqrt(k * k + .02), way = big.yz * 1.2; round1 = .7 * a.x + .3 * a.y; heap = mix(big.x + .28 * (a.x - .4) + .10 * nearer * (a.y - .4), .7 * (f2.g - .5), fly);
      // in its hollows it opens: there the water looks through
      way += (k.x / a.x * mid.yz * 3.1 * .18 + k.y / a.y * fine.yz * 9.7 * .032 * nearer); fn -= (T * way.x + S * way.y) * boil * (1. - .85 * fly); pit = boil * smoothstep(4.4, 5.6, phase) * smoothstep(-.02, -.42, heap - .45 * (f2.g - .5) - .3 * (f3.g - .5)); mask *= 1. - .7 * pit * nearer;
    } fn = normalize(fn);
    float lump = mix(.5 + (f2.b - .5) * .35 + (f3.g - .5) * .35, .42 + .55 * heap + .16 * (f3.g - .5) + .12 * (f2.b - .5), boil), dl = sat(dot(fn, uKeyDir) * .5 + .5) * mix(.45, 1., max(shade, lee * .7)); float crown = mix(1., smoothstep(.0, .5, min(h, 1. - fall + (vP.y + .4) * .7) + lump * .5 - .1 + .4 * low1), boil);
    vec3 fc = mix(mix(uFoamShade, uFoamTint, .20), uFoamTint, smoothstep(.18, .88, dl * .50 + (lump - .5) * 1.1 + mix(.22, .11, boil) + .06 * fresh + 1.5 * relief) * crown); fc = mix(fc, uFoamTint * 1.04, .3 * to * boil + (.2 + .5 * to) * feather + glass * smoothstep(.25, .75, lump)); fc *= mix(mix(vec3(1.), vec3(.70, .76, .88), smoothstep(.0, .5, -relief)), vec3(.40, .48, .58) * (1. + 1.5 * relief), uNight);
    fc = mix((mix(uFoamShade, uFoamTint, .35) * .8 + uFace * .3) * mix(vec3(1.), vec3(.40, .48, .58), uNight), fc, smoothstep(.15, .75, max(mask, splash))); // thin, it lets the water through and is cool: warm white over teal is sand
    if (hem > .01) fc = mix(fc, mix(mix(uFoamShade, uFoamTint, .25), mix(uFoamTint, uKey.rgb, .25 * to) * 1.10, smoothstep(-.25, .50, strand1 + .4 * (f3.g - .5))) * mix(vec3(1.), vec3(.40, .48, .58), uNight), hem * .9); // bright, blue only at its lowest edge
    if (bank > .01) fc = mix(fc, mix(mix(uFoamShade, uFoamTint, .18), mix(uFoamTint, uKey.rgb, .25 * to), smoothstep(.15, .95, .75 * dot(fn, normalize(uKeyDir + vec3(0., .5, 0.))) + 1.5 * (round1 - .45) + .5 * heap)) * mix(vec3(1.), vec3(.44, .52, .62), uNight), smoothstep(.02, .2, bank)); // where the sheet lands before the eye the light of the mouth lies on round lumps, and the sides they turn to her are blue
    if (splash > .01) fc = mix(fc, mix(uFoamShade * vec3(.52, .84, .90), mix(uFoamTint, uKey.rgb, .3 * to) * 1.06, smoothstep(.05, .85, 1.5 * (jets - .5) + 1.1 * (noise(vec2(rest.x, vP.y) / max(1., amp) * vec2(2.1, 2.7) - vec2(0., uT * 1.1)) - .5) + .7 * (lump - .5) + .22 * (vP.y / max(amp, .35) + .5) + .62 * smoothstep(.50, .0, tear) * mix(.6, 1., to))) * mix(vec3(1.), vec3(.40, .48, .58), uNight), splash * .85); // in its own shade blue, bright where the light comes through its torn rim
    c = mix(c, fc, mask * mix(.90, 1., boil));
  }
  if (rim1 > .01) c = mix(c, mix(uFoamTint, uKey.rgb, .35 * to * (1. - uNight)) * mix(1., 1.25, to) * mix(vec3(1.), vec3(.40, .48, .58), uNight), rim1);
  // the haze over the place where the sheet lands takes the edges off both
  if (fall > .01) { vec2 q = vec2(rest.x * .7, vP.y * .9 - uT * .8); float up = vP.y / max(amp, .35) + 1.8 * (noise(q) * .65 + noise(q * 2.7 + 5.) * .35), haze = max(smoothstep(3., 5., r) * drape * smoothstep(2.7, .1, up), smoothstep(2.4, .5, abs(r + 9.85)) * smoothstep(2.3, -.5, up) * .45 * (1. - inside1)); haze = max(haze, inside1 * .9 * smoothstep(.0, .5, bank) * smoothstep(1.3, -.2, r + 9.85 + 1.6 * (noise(vec2(at1.x * .8, r * .6 - uT * .35)) - .5))); c = mix(c, mix(mix(uFoamShade, uFoamTint, .72), uKey.rgb, .4 * to * (1. - uNight)) * mix(vec3(1.), vec3(.40, .48, .58), uNight), fall * haze * smoothstep(1., 4., dist) * .85); }
  // rafts of weed: one now and then along the edges of a rip, drawing out with the water
  if (dist < 70. && lane > .24 && lane < .64 && rising < .5) { vec2 way = normalize(g.ba - .5), q = vec2(dot(rest, way) - ${(0.75 * SEA.rip.speed).toFixed(3)} * uT, rest.y * way.x - rest.x * way.y) / vec2(9., 6.), i = floor(q); float a = hash(i), b = fract(a * 37.); vec2 m = (q - i - vec2(.3 + .4 * b, .3 + .4 * fract(a * 91.))) * vec2(9., 6.); float from1 = length(m * vec2(.7, 1.) + .35 * vec2(sin(m.y * 5. + 9. * b), sin(m.x * 4. + 30. * a)) * .5) / mix(.28, .80, b * b);
    if (a > .5 && from1 < 1.) { float knot = noise(m * vec2(5., 8.) + 40. * a) * .6 + noise(m * vec2(13., 19.) + 40. * a) * .4; c = mix(c, mix(vec3(.030, .032, .012), vec3(.21, .15, .035), smoothstep(.42, .75, knot + .12 * b)) * mix(1., .10, uNight), .9 * smoothstep(.12, .34, knot + .12 - .80 * from1 * from1) * smoothstep(70., 40., dist)); } }
  // --- at night the water answers whoever stirs it: a rim and sparks where it was stirred just now
  fm.b *= mix(1., fm.b, smoothstep(.05, .30, fm.a)) * mix(smoothstep(.2, 2.2, length(vP.xz - uRider.xy)), 1., boil); /* it comes up behind her, not at the straight end of the last stroke */ float stir = smoothstep(.30, 1., fm.b) * uGlow; c += vec3(.012, .30, .62) * (stir * .10 + fm.b * uGlow * (.13 + .20 * f2.g) * (1. - mask)) + vec3(.20, .62, .80) * stir * smoothstep(.70, 1.05, f3.g) * .26 + vec3(.004, .07, .22) * fm.b * uGlow * mix(.42, .25, mask); c += vec3(.02, .30, .62) * uGlow * .35 * smoothstep(1.7, 2.2, phase) * smoothstep(3.4, 2.4, phase) * smoothstep(.72, .95, h) * wave * f2.g;
  // on sand the water has no edge of its own: it thins out, here sooner, there later, until only the film on the sand is left; foam goes a little further. Smooth edges know only four steps of it: the lace tears each of them, and moves with the water (a grain would stand still on the screen). Not for the eye by the fire: it sees the film too flat, as a crowd of specks
  if (clear1 > .004 && deep1 < 1.) { float ends = deep1 - ${num(SHORE.edge.uneven)} * (noise(rest * .9) * .45 + f2.g * .3 + f3.g * .25); cover1 = min(cover1, mix(1., max(smoothstep(${num(SHORE.edge.from)}, ${num(SHORE.edge.full)}, ends), .9 * mask * smoothstep(0., ${num(SHORE.edge.foam)}, ends)), clear1)); }
  outColor = vec4(airy(c, toEye, 900.), cover1);
}`;

/** Cells along one side of the ground picture. */ const G = 312;
/** The ground picture: how shallow (first channel); how near the middle of a rip: 1 there, half at the edge of the lane, 0 as far out again (second); which way that rip runs, half as long and from the middle of the scale (the other two). */
export function groundPicture(ground: Ground, rips: readonly Rip[]): Uint8Array {
  const floor = new Uint8Array(G * G * 4), cell = SIZE / G; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const o = (j * G + i) * 4; floor[o] = ground.shallow((i + 0.5) * cell, (j + 0.5) * cell) * 255; floor[o + 3] = 255; }
  for (const q of rips) q.path.slice(1).forEach(([bx, bz], k) => {
    const [ax, az] = q.path[k]!, l = Math.hypot(bx - ax, bz - az), n = Math.ceil(q.wide / cell) + 1;
    for (let t = 0; t <= l; t += cell / 2) { const x = ax + ((bx - ax) * t) / l, z = az + ((bz - az) * t) / l, end = (k === 0 ? Math.min(1, t / 30) : 1) * (k === q.path.length - 2 ? Math.min(1, (l - t) / 40) : 1);
      for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const gx = Math.floor(x / cell) + i, gz = Math.floor(z / cell) + j, d = Math.hypot((gx + 0.5) * cell - x, (gz + 0.5) * cell - z), o = (mod(gz, G) * G + mod(gx, G)) * 4 + 1, v = 255 * end * clamp(1 - d / q.wide, 0, 1); if (v < floor[o]!) continue; floor[o] = v; floor[o + 1] = 127.5 + (127.5 * (bx - ax)) / l; floor[o + 2] = 127.5 + (127.5 * (bz - az)) / l; } }
  });
  return floor;
}

/** How far the thrown sheet parts before the lens, 0 whole, 1 wide open, `dt` seconds after it was `was`: open while the eye still has to go through it, closed once she is in the tube (`cover`) and the eye well behind the falling water (`in1` metres), and open again when the eye falls back through it while she is still inside: she is what one looks for. */
export const parted = (was: number, cover: number, in1: number, dt: number): number => was + clamp((cover > 0.6 ? smooth(1.8, 0.5, in1) : 1) - was, -2.4 * dt, 5 * dt);

/** How far the lip stands back from her, 0 .. 1, `dt` seconds after it was `was`; `up`: how far behind the crest she rides, for a wave of size 1. It is gone before she comes to it, and comes back only when she is down again: else it swallows her head as she takes off. */
export const held = (was: number, up: number, dt: number): number => { const to = smooth(-1, 0.4, up); return damp(was, to, to > was ? 25 : 3, dt); };

/** Where she is against the crest, as held() asks: high over it while she flies, nowhere while she is under water. */
export const upOf = (b: Board): number => (b.mode === 'air' ? 9 : b.mode !== 'ride' ? -9 : b.big > 1 ? b.r : b.s / Math.max(b.o.st.amp, 0.35));

/** How much of the water that washes over her deck steps back behind the board, 0 .. 1, seen from `eye`: only while the board runs and the eye sees the deck. In a hard turn the rail away from the thrown water (railSide) goes down. An eye on that side has the deck before the fins; any other sees under the raised rail, and there the water stays hard, or it would bare the fins. */
export function dry(b: Board, eye: Vec3): number {
  if (b.mode !== 'ride') return 0; const { nose: n, up: u, p } = b, x = eye.x - p.x, y = eye.y - p.y, z = eye.z - p.z, far = Math.max(1, Math.hypot(x, y, z)), low = (-b.railSide * (x * (n.y * u.z - n.z * u.y) + y * (n.z * u.x - n.x * u.z) + z * (n.x * u.y - n.y * u.x))) / far;
  return smooth(2.5, 5, b.speed) * (1 - smooth(0.6, 0.85, b.rail) * smooth(0.35, 0.05, low)) * smooth(0.04, 0.12, (x * u.x + y * u.y + z * u.z) / far);
}

export class Water {
  /** What flies past the eye. */ readonly rush = new Rush(); /** The mouth of the tube. */ readonly mouth: Mouth; private readonly at = lineState(); private readonly lies = lineShape(); readonly group = new Group(); readonly near: Sheet; readonly far: Sheet; readonly u: Uniforms;
  private readonly horizon: Mesh; private readonly coast: Coast; readonly nearU: Uniforms; readonly farU: Uniforms;
  constructor(r: WebGLRenderer, s: Shared, ground: Ground, detail: { near: Detail; far: Detail }, rips: readonly Rip[] = []) {
    this.eye = s.u.uEye.value; this.key = s.u.uKeyDir.value; this.mouth = new Mouth(s.u.uInner.value); const table = new DataTexture(TABLE, TABLE_W, TABLE_H, RGBAFormat, FloatType); table.minFilter = table.magFilter = NearestFilter; table.needsUpdate = true;
    const white = new DataTexture(Uint8Array.from({ length: TABLE_W * TABLE_H }, (_, i) => TABLE[i * 4 + 2]! * 255), TABLE_W, TABLE_H, RedFormat); white.minFilter = white.magFilter = LinearFilter; white.unpackAlignment = 1; white.needsUpdate = true;
    const opt = new DataTexture(half(bakeOptics()), OPT_W, OPT_H, RGBAFormat, HalfFloatType); opt.minFilter = opt.magFilter = LinearFilter; opt.needsUpdate = true;
    const map = new DataTexture(groundPicture(ground, rips), G, G, RGBAFormat); map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = RepeatWrapping; map.needsUpdate = true;
    this.near = new Sheet(detail.near); this.far = new Sheet(detail.far); this.coast = new Coast(r, s, ground);
    this.u = { uTable: { value: table }, uTableN: { value: white }, uOptics: { value: opt }, uGround: { value: map }, uRipple: { value: ripples(r, s) }, uFlutes: { value: flutes(r, s) }, uLace: { value: lace(r, s) }, uFoam: { value: null as Texture | null }, uFoamAt: { value: new Vector4(0, 0, 1, 0) }, uHole: { value: new Vector4(0, 0, REACH, 1) }, uRider: { value: new Vector4() }, uRush: { value: this.rush.way }, uRushAt: { value: this.rush.at }, uBears: { value: new Vector2() }, uChop: { value: CHOP.map(() => new Vector4()) }, ...this.coast.u };
    this.nearU = { ...this.u, uState: { value: this.near.texture }, uCols: { value: detail.near.cols } }; this.farU = { ...this.u, uState: { value: this.far.texture }, uCols: { value: detail.far.cols } };
    const add = (sheet: Sheet, u: Uniforms): void => { const m = new Mesh(sheet.geometry, s.material(VERTEX, FRAGMENT, u, { side: 2, alphaToCoverage: true })); m.frustumCulled = false; this.group.add(m); };
    add(this.near, this.nearU); add(this.far, this.farU);
    this.horizon = new Mesh(new PlaneGeometry(26000, 26000, 40, 40), s.material(FLAT_VERTEX, '#define FLAT\n' + FRAGMENT, this.u, { side: 2 })); this.horizon.frustumCulled = false; this.horizon.renderOrder = 5; this.group.add(this.horizon);
  }
  private high = 0; private t = 0; /** 1 while the thrown sheet parts before the lens, 0 while it is whole: see parted(). */ private torn = 1; private readonly lip = spot(); private readonly eye: Vector3; /** Where the sun or the moon stands. */ private readonly key: Vector3; private ox = 0; private oz = 0;
  /** Broken water bears her board: how high at the place (x, z) of the water at rest, the nose pointing along (nx, nz), and how much of that counts, 0 when she is not on it. As calm as her own height over it (surfer/rider.ts). */
  bear(sea: Sea, x: number, z: number, nx: number, nz: number, much: number): void { const u = this.u.uBears!.value as Vector2, to = bears(x, z, nx, nz, sea.t) - UNDER, dt = clamp(sea.t - this.t, 0, 1); u.set(u.y > 0.01 ? damp(u.x, to, 10, dt) : to, damp(u.y, much, 8, dt)); }
  /** Bends the sheet for this moment, finest around (x, z). `ox, oz` is the origin of the picture; `up` how far behind the crest she rides, for a wave of size 1, and far more than that while she flies; `cover` how deep she is in a tube; `wide` half the width of the picture one metre away; `tube` how much the lens looks as in a tube. */
  update(sea: Sea, x: number, z: number, ox: number, oz: number, up = -9, cover = 0, wide = 1, tube = 0): void {
    const n = this.near.d.lines, m = this.far.d.lines, all = linesAround(sea, x, z, n + m), dt = clamp(sea.t - this.t, 0, 1), e = this.eye; this.t = sea.t; this.high = held(this.high, up, dt);
    this.torn = parted(this.torn, cover, cover > 0.6 ? e.z + this.oz - toDrawn(sea, e.x + this.ox, sea.atLip(e.x + this.ox, all[0]!, this.lip), this.mouth.now.x).p.z : 0, dt); /* the eye of the last picture */ sea.shape(x, all[0]!, this.lies); sea.state(x, all[0]!, this.lies.c, this.at); const side = this.at.side < 0 ? -1 : 1; this.mouth.step(sea, all[0]!, side, e.x + this.ox, e.z + this.oz, opening(wide, this.key, side), tube, dt); this.ox = ox; this.oz = oz; (this.u.uRider!.value as Vector4).set(x - ox, z - oz, this.high, smooth(0, 1, this.torn));
    this.coast.update(sea, x, z, ox, oz, dt); this.near.fill(sea, all.slice(0, n), x, ox, oz); this.far.fill(sea, all.slice(n), x, ox, oz);
    CHOP.forEach(([a, kx, kz, w], i) => (this.u.uChop!.value as Vector4[])[i]!.set(a, kx, kz, mod(ox * kx + oz * kz + sea.t * w, Math.PI * 2)));
    let lo = 1e9, hi = -1e9; for (const k of all) { const c = sea.crestZ(k, x); lo = Math.min(lo, c); hi = Math.max(hi, c); } const pad = GAP / 2 - 45; (this.u.uHole!.value as Vector4).set(x - ox, (lo + hi) / 2 - oz, REACH - 2, (hi - lo) / 2 + pad);
  }
  /** Draws what lies mirrored in the water, once the eye stands where this picture is seen from: at (x, z). */
  reflect(x: number, z: number): void { this.coast.reflect(x, z); }
  /** A lighter mesh for slow devices. */
  set thin(on: boolean) { this.near.thin = this.far.thin = on; }
  dispose(): void { this.coast.dispose(); for (const m of this.group.children) ((m as Mesh).material as Material).dispose(); }
}
