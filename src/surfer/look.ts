// How she, her board and their shadow on the water are painted. Light on solids:
// art bible, section 4; rim, backlit shirt and the least light on her: section 6.

import { BONES } from './bones.ts';
import { GRID } from './rider.ts';

/** How many round shapes stand for her body where only its shadow counts. */
export const LUMPS = 10;

const LIGHT = /* glsl */ `
uniform float uSunk; // 0..1 she is seen through water
/** Soft two-step light. By day her light never falls below .70 in its brightest channel, by night below .42, so she reads at every hour and still belongs to it. open: 0 hidden .. 1 free; hit: how much of the key light gets here. */
vec3 lightOn(vec3 n, float open, float hit) {
  vec3 amb = .7 * uAmbient * (.86 + .22 * n.y); float top = max(amb.r, max(amb.g, amb.b)), grey = dot(uAmbient, vec3(.3, .5, .2)); vec3 full = .7 * uAmbient; full = mix(full, vec3(max(full.r, max(full.g, full.b))), .32); amb = max(amb, full * (mix(.7, .42, uNight) / max(full.r, max(full.g, full.b))) * (.86 + .16 * n.y));
  float l = dot(n, uKeyDir), t = .35 * smoothstep(-.08, .08, l) + .4 * smoothstep(.32, .48, l); return amb * mix(.42, 1., open) * mix(1., .55 + .45 * smoothstep(-.7, .5, l), uNight) + uKey.rgb * uKey.a * t * hit * mix(.7, 1., open);
}
uniform float uPixel; // metres of one pixel, one metre away
/** A line of light 1.5 pixels wide where something as round as that many metres turns away from the eye toward the sun or the moon. */
float rimOf(vec3 n, vec3 v, float round, float far) { float nv = sat(dot(n, v)), q = nv * nv * round * .5, w = min(uPixel * far * 1.5, round * .16); vec3 side = uKeyDir - v * dot(uKeyDir, v); return (1. - smoothstep(w * .7, w * 1.35, q)) * smoothstep(.02, .22, dot(n, normalize(side + 1e-4)) * min(1., length(side) * 2.5 + .25)); }
vec3 rimLight() { return uKey.rgb * max(uKey.a, .5) * mix(1.05, 1.5, uNight); }
/** What the eye sees of colours by the moon: little of them, darker and bluer, red least of all. The rim of moonlight goes on top. */
vec3 byMoon(vec3 o) { return mix(o, mix(o, dot(o, vec3(.25, .6, .15)) * vec3(.66, .94, 1.5), .38) * .86, uNight); }
vec3 throughWater(vec3 c, float far) { return mix(c, mix(uFace, uDeep, .45) * 1.1, uSunk * (1. - exp(-far / 7.) * .72)); }
`;
const LUMP = /* glsl */ `
uniform vec4 uLumpA[${LUMPS}], uLumpB[${LUMPS}]; // two ends and a radius: legs, arms, trunk, head
uniform vec3 uHatAt, uHatUp;
/** How much of a ray from p along d is stopped by one lump. */
float stopped(vec3 p, vec3 d, vec3 a, vec3 b, float r, float soft) {
  vec3 u = b - a, w = a - p; float uu = dot(u, u), ud = dot(u, d), uw = dot(u, w), dw = dot(d, w), D = max(uu - ud * ud, 1e-5), s = sat((ud * dw - uw) / D), t = max(dot(a + u * s - p, d), 0.); s = sat(dot(p + d * t - a, u) / uu); t = max(dot(a + u * s - p, d), 0.);
  float e = length(p + d * t - a - u * s), blur = soft * (.012 + .05 * t); return smoothstep(r + blur, r - blur * .8, e) * smoothstep(0., .02, t);
}
float underHat(vec3 p, vec3 d, float soft) { float k = dot(uHatUp, d), t = dot(uHatAt - p, uHatUp) / (abs(k) < .03 ? .03 * (k < 0. ? -1. : 1.) : k); return smoothstep(.235 + soft, .22 - soft, length(p + d * t - uHatAt)) * smoothstep(.0, .012, t); }
`;

export const HER_VERTEX = /* glsl */ `
in vec4 aBone, aShare, aLook; uniform vec4 uBone[${BONES * 2}]; uniform vec3 uWind, uHem; uniform float uFlap; uniform vec4 uLumpA[${LUMPS}], uLumpB[${LUMPS}];
out vec3 vN, vP, vRest, vX, vY; out vec4 vLook; out float vFlat;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  ivec4 b = ivec4(aBone + .5); vec4 r = uBone[b.x * 2], q = r * aShare.x, e = uBone[b.x * 2 + 1] * aShare.x, s;
  float k = aShare.y * sign(dot(r, s = uBone[b.y * 2]) + 1e-6); q += s * k; e += uBone[b.y * 2 + 1] * k; k = aShare.z * sign(dot(r, s = uBone[b.z * 2]) + 1e-6); q += s * k; e += uBone[b.z * 2 + 1] * k; k = aShare.w * sign(dot(r, s = uBone[b.w * 2]) + 1e-6); q += s * k; e += uBone[b.w * 2 + 1] * k;
  float l = length(q); q /= l; e /= l; vec3 p = turn(q, position) + 2. * (q.w * e.xyz - e.w * q.xyz + cross(q.xyz, e.xyz)), n = turn(q, normal);
  float loose = aLook.y; if (loose > .003) { // cloth: blown full on the far side, pressed on the near one, a hem that never rests
    float speed = length(uWind), much = min(speed / 11., 1.3); vec3 w = uWind / max(speed, .01); float lee = dot(n, w), around = atan(position.z, position.x), hat = step(3.5, aLook.x), cloth = (1. - .82 * hat) * loose * (aLook.x > 2.5 && hat < .5 ? .55 : 1.);
    float f1 = around * 5. + position.y * 17. - uT * 9.5, f2 = around * 8. - position.y * 26. - uT * 14.3 + 1.7, wave = sin(f1) * .6 + sin(f2) * .4, push = max(lee, 0.) * .045 + min(lee, 0.) * .014;
    vec3 off = cloth * (w * .028 * much + n * (push * much + wave * uFlap * (.005 + .013 * much)) + uHem * (1. - hat)); p += off - n * min(dot(off, n) + .016, 0.); vec3 up = turn(q, vec3(0., 1., 0.)), t = normalize(cross(n, up) + 1e-4); n = normalize(n - t * cloth * uFlap * much * .34 * (cos(f1) * .6 + cos(f2) * .5));
  }
  // the shirt lies on her thighs, not in them
  if (aLook.x > 1.5 && aLook.x < 2.5 && position.y < 1.1) for (int i = 0; i < 4; i += 2) { vec3 o = uLumpA[i].xyz, u = uLumpB[i].xyz - o, d = p - o - u * clamp(dot(p - o, u) / dot(u, u), 0., 1.); float far = length(d); p += d / max(far, .01) * max(0., .132 - far) * smoothstep(1.1, 1.02, position.y); }
  vN = n; vP = p; vRest = position; vX = turn(q, vec3(1., 0., 0.)); vY = turn(q, vec3(0., 1., 0.)); vLook = aLook; vec4 at = modelMatrix * vec4(p, 1.); gl_Position = projectionMatrix * viewMatrix * at; vFlat = distance(at.xyz, uEye);
  // what cloth covers steps back a little, so it never shows through
  float under = aLook.x > 2.5 && aLook.x < 3.5 ? smoothstep(.84, .9, position.y) : aLook.x < .5 && aLook.w < -.5 ? max((smoothstep(.6, .66, position.y) + smoothstep(.65, .7, position.y)) * smoothstep(.2, .15, abs(position.x)), smoothstep(1.24, 1.28, position.y) * smoothstep(1.46, 1.42, position.y)) : 0.;
  if (under > 0.) { vec4 b = projectionMatrix * viewMatrix * (at + vec4(normalize(at.xyz - uEye) * .045 * under, 0.)); gl_Position.z = b.z / b.w * gl_Position.w; }
}`;
export const HER_FRAGMENT = /* glsl */ `
in vec3 vN, vP, vRest, vX, vY; in vec4 vLook; in float vFlat; uniform vec3 uSkin, uHair, uShirt, uShorts, uStraw, uInk, uAt; ${LIGHT} ${LUMP}
/** Smooth noise and how it grows along both ways. */
vec3 swell(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), g = 6. * f * (1. - f); float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1)); return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, g * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
/** One set of soft folds running along the lean of k: how they tilt the cloth, across and up it at rest. */
vec2 folds(vec2 r, vec2 k, vec2 l) { vec3 h = swell(vec2(dot(r, k), dot(r, l)) + k * .37); return 2. * h.x * (h.y * k + h.z * l); }
float line(float d, float w) { float px = fwidth(d) + 1e-5; return 1. - smoothstep(w - px * .5, w + px * .7, abs(d)); }
void main() {
  int m = int(vLook.x + .5); vec3 v = normalize(uEye - uAt - vP), n = normalize(vN), c; bool inside = !gl_FrontFacing; if (inside) n = -n; vec3 even = n; float open = vLook.z, edge = vLook.w, near = smoothstep(9., 3.5, vFlat), through = 0., thin = 0.; vec3 r = vRest;
  if (m == 0) {
    float w = fwidth(edge) + 1e-4, hair = smoothstep(-w, w, edge); c = uSkin;
    if (r.z > .045 && r.y > 1.49 && abs(r.x) < .07) { // a face in few strokes: brows, lids, lips
      float x = abs(r.x), y = r.y, e = x - .0305; vec3 dark = mix(uHair, uInk, .5); c = mix(c, c * vec3(1.02, .80, .74), .55 * smoothstep(.024, .006, length(vec2((x - .041) * .9, y - 1.566))));
      c = mix(c, vec3(.93, .90, .86) * mix(.75, 1., uSkin.r), .8 * smoothstep(.0014, 0., abs(y - 1.5915) - .0058 * sqrt(sat(1. - e * e / .000196))) * step(abs(e), .0138)); c = mix(c, dark, smoothstep(.0012, -.0008, length(vec2(e - .001, y - 1.592)) - .0052) * step(y, 1.5985));
      c = mix(c, dark, line(y - 1.5985 + 17. * e * e, .0016 + .0008 * smoothstep(0., .014, e)) * step(abs(e), .0165)); c = mix(c, dark, .85 * line(y - 1.6145 + 9. * (x - .034) * (x - .034), .0019) * step(abs(x - .033), .0175));
      float lip = length(vec2(r.x / .0195, (y - 1.5325) / (.0075 * (1. - .25 * abs(r.x) / .019)))); c = mix(c, mix(uSkin * vec3(.86, .46, .42), vec3(.42, .06, .06), .35), smoothstep(1.1, .8, lip) * step(.06, r.z)); c = mix(c, c * .45, line(y - 1.5328 - .9 * r.x * r.x * 40., .0007) * step(abs(r.x), .017));
    }
    if (hair > 0.) { float s = noise(vec2(atan(r.x, r.z + .02) * 22., r.y * 9.)); c = mix(c, uHair * (.82 + .4 * s), hair); }
  } else if (m == 1) { float y = r.y * 19.23; vec2 q = vec2(r.x * 26., y); float lap = abs(fract(y + abs(r.x) * 9.) - .5); c = uHair * (.72 + .55 * smoothstep(.02, .3, lap)); c *= .9 + .25 * noise(vec2(r.x * 260., r.y * 30.)) * near; if (edge < 0.) c = uShorts; }
  else if (m == 2) {
    c = uShirt; float low = smoothstep(1.42, .95, r.y); vec2 g = (folds(r.xy, vec2(21., 11.), vec2(-2., 4.)) + folds(r.xy, vec2(20., -12.), vec2(2., 3.6))) * (.35 + .65 * low) * .017; n = normalize(n - vX * g.x - vY * g.y);
    through = 1.; thin = .45 + .55 * vLook.y; c *= mix(1., .93, line(edge - 1., 0.));
  } else if (m == 3) { c = uShorts; vec2 g = folds(vec2(r.x + r.z * .7, r.y), vec2(20., 6.), vec2(-2., 7.)) * .02; n = normalize(n - vX * g.x - vY * g.y); through = .45; thin = .3 + .7 * vLook.y; }
  else { float ring = length(r.xz - vec2(0., -.012)); c = uStraw * (1. + .07 * sin(ring * 620.) * smoothstep(.006, .002, fwidth(ring))) * (.95 + .1 * noise(vec2(atan(r.x, r.z) * 14., ring * 40.))); float w = fwidth(edge) + 1e-4; c = mix(c, uInk, smoothstep(-w, w, edge)); through = edge > 0. ? 0. : .45; thin = vLook.y; }
  float hit = 1.; if (m < 4 && r.y > 1.02) hit *= 1. - .9 * underHat(vP, uKeyDir, .012); if (m == 4 && inside) open *= .55; if (inside && m != 4) open *= .5;
  vec3 light = lightOn(n, open, hit * (inside ? .4 : 1.)); if (m == 4) light = mix(light, vec3(dot(light, vec3(.4, .4, .2))), .45); vec3 L = uKey.rgb * uKey.a; float behind = smoothstep(.1, .85, dot(-v, uKeyDir)); light += through * .35 * L * behind * thin * (1. - .5 * sat(dot(n, v)));
  if (m == 0) { float l = dot(n, uKeyDir); light += L * vec3(.10, .025, .01) * smoothstep(-.3, .0, l) * smoothstep(.2, .0, l) * hit; } // light bleeds a little through skin
  vec3 o = c * light; if (m == 0) { float turned = 1. - sat(dot(n, v)); o += (uAmbient * (.08 + .38 * turned * turned) + L * .05) * mix(vec3(1.), uSkin / max(uSkin.r, .01), .45) * mix(.45, 1., open) * mix(1., .5, uSkin.r); } // wet skin shines: the darker it is, the more of what one sees is the sky on it
  float brim = m == 4 ? uNight * smoothstep(.212, .224, length(r.xz + vec2(0., .012))) * smoothstep(-.1, .5, dot(normalize(vX * r.x + cross(vX, vY) * (r.z + .012)), uKeyDir)) : 0.;
  o = byMoon(o); o = mix(o, rimLight() * mix(c, vec3(1.), mix(.55, .85, uNight)), rimOf(even, v, m == 2 ? .13 : m == 3 ? .1 : m == 1 ? .05 : r.y > 1.47 ? .09 : r.y < .06 ? .025 : .045, vFlat) * (m == 0 ? hit : m == 1 ? .5 : 1.) * mix(.55, 1., open) * (inside || m == 4 && vLook.y > .001 ? 0. : 1.) + brim * .8); outColor = vec4(throughWater(o + c * fireLight(vP + uAt, n), vFlat), 1.);
}`;

export const BOARD_VERTEX = /* glsl */ `
in vec2 aLook; out vec3 vN, vP, vRest; out vec2 vLook; out float vFlat, vFlatness; uniform vec3 uAt; void main() { vec4 at = modelMatrix * vec4(position, 1.); vFlatness = normal.y; vN = mat3(modelMatrix) * normal; vP = at.xyz - uAt; vRest = position; vLook = aLook; gl_Position = projectionMatrix * viewMatrix * at; vFlat = distance(at.xyz, uEye); }`;
export const BOARD_FRAGMENT = /* glsl */ `
in vec3 vN, vP, vRest; in vec2 vLook; in float vFlat, vFlatness; uniform vec3 uAt, uDeck, uRail, uUnderside, uMark; uniform vec2 uHalf; uniform int uKind; uniform float uBody, uWash; ${LIGHT} ${LUMP}
float band(float d, float w) { float p = fwidth(d) + 1e-5; return smoothstep(w + p * .6, w - p * .6, abs(d)); }
void main() {
  vec3 v = normalize(uEye - uAt - vP), n = normalize(vN), r = vRest, c; bool top = vLook.x > 0.; float x = r.x / uHalf.x;
  if (vLook.x > 1.5) c = uMark; else if (top) {
    c = uDeck; if (uKind == 0) c = mix(c, uUnderside, band(r.z, .03)); else if (uKind == 1) c = mix(c, uRail, 1. - smoothstep(.034, .036 + fwidth(vLook.y), vLook.y)); else { c = mix(c, uMark, band(r.z, .006)); c = mix(c, uMark, band(vLook.y - .05, .0035)); }
    c *= 1. - .05 * smoothstep(.35, .6, noise(r.xz * vec2(9., 14.))) * smoothstep(.75, .3, abs(x)); // wax
  } else {
    c = uUnderside; if (uKind == 0) { float bend = .055 * sin(r.x * 4.2 + .6) * smoothstep(.95, .5, abs(x)); for (int i = -1; i < 2; i++) c = mix(c, uMark, band(r.z - bend - float(i) * .062, .011 * smoothstep(.92, .7, abs(x)))); }
    else if (uKind == 1) { float d = length(vec2(r.x - .02, r.z)); c = mix(uDeck, uUnderside, smoothstep(.17, .17 + fwidth(d), d) + step(r.x, .02) > .5 ? 0. : 1.); c = mix(c, uRail, 1. - smoothstep(.024, .026 + fwidth(vLook.y), vLook.y)); }
    else c = mix(c, uMark, max(band(r.x - .82, .055), band(r.x - .66, .028)));
  }
  float hit = 1.; if (top && uBody > .5) { float s = 0.; for (int i = 0; i < ${LUMPS}; i++) s = max(s, stopped(vP, uKeyDir, uLumpA[i].xyz, uLumpB[i].xyz, uLumpA[i].w, 1.)); hit = 1. - .92 * max(s, underHat(vP, uKeyDir, .03)); }
  float close = 0.; if (top && uBody > .5) for (int i = 0; i < 4; i += 2) { vec3 a = uLumpB[i + 1].xyz - vP; close = max(close, exp(-dot(a, a) * 55.)); }
  vec3 o = c * lightOn(n, 1. - .55 * close, hit); float f = pow(1. - sat(dot(n, v)), 4.); o = mix(o, mix(uMid, uNear, .4), f * .3); vec3 h = reflect(-v, n); o += uKey.rgb * uKey.a * .16 * smoothstep(.955, .975, dot(h, uKeyDir)) * hit;
  o = byMoon(o); o = mix(o, rimLight() * mix(c, vec3(1.), mix(.5, .85, uNight)), rimOf(n, v, .04, vFlat) * smoothstep(.86, .5, abs(vFlatness))); o += c * fireLight(vP + uAt, n);
  if (uWash > .01) { // in white water foam runs over it from the rails and the nose, back to the tail and off: soft tongues, most of the board stays to be seen
    float t = noise(vec2(r.x * 2.1 + uT * 1.9, r.z * 3.4 + 7.)) * .52 + noise(vec2(r.x * 6.3 + uT * 3.6, r.z * 10.)) * .30 + noise(vec2(r.x * 21. + uT * 7., r.z * 30.)) * .18 + .20 * smoothstep(.13, .0, vLook.y) + .10 * smoothstep(.6, 1., x);
    o = mix(o, mix(uFoamShade, uFoamTint, sat(.30 + .45 * sat(dot(n, uKeyDir)) + 1.4 * (t - .55))) * mix(1., .56, uNight), uWash * smoothstep(.58, .90, t));
  }
  outColor = vec4(throughWater(o, vFlat), 1.);
}`;

/** The net of water points, drawn as one smooth sheet. */
export const SHADE_VERTEX = /* glsl */ `
uniform vec3 uNet[${GRID * GRID}]; uniform vec3 uAt; out vec3 vP, vN; out vec2 vAt;
void basis(float t, out float w[${GRID}], out float d[${GRID}]) { for (int i = 0; i < ${GRID}; i++) { float a = 1., s = 0.; for (int j = 0; j < ${GRID}; j++) if (j != i) { a *= (t - float(j)) / float(i - j); } for (int k = 0; k < ${GRID}; k++) if (k != i) { float q = 1. / float(i - k); for (int j = 0; j < ${GRID}; j++) if (j != i && j != k) q *= (t - float(j)) / float(i - j); s += q; } w[i] = a; d[i] = s; } }
void main() {
  float a[${GRID}], da[${GRID}], b[${GRID}], db[${GRID}]; basis(uv.x * ${GRID - 1}., a, da); basis(uv.y * ${GRID - 1}., b, db); vec3 p = vec3(0.), x = vec3(0.), z = vec3(0.);
  for (int r = 0; r < ${GRID}; r++) for (int c = 0; c < ${GRID}; c++) { vec3 q = uNet[r * ${GRID} + c]; p += q * a[c] * b[r]; x += q * da[c] * b[r]; z += q * a[c] * db[r]; }
  vP = p; vN = normalize(cross(z, x)); vAt = uv; vec3 at = p + uAt, e = uEye - at; float far = length(e); at += e / far * min(.3, far * .1); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
export const SHADE_FRAGMENT = /* glsl */ `
in vec3 vP, vN; in vec2 vAt; uniform vec3 uAt, uDeckAt, uNose, uUp, uRight, uShirt, uShorts, uSkin, uDeck; uniform vec2 uHalf; uniform float uTouch, uSand, uRun, uFast; ${LUMP}
/** Inside the outline of the board, 0..1, for a point in its own axes. */
float outline(vec2 q, float soft) { q = abs(q) / uHalf; float f = pow(pow(q.x, 2.4) + pow(q.y, 2.4), .4167); return smoothstep(1. + soft, 1. - soft, f); }
/** Water turned white by the board, 0..1. A thin bright line where it cuts in, from the nose back; behind it streaks that run along the rail and leave over the tail; round the front half a small bow wave, thrown aside, only threads of it where the rail stands clear. q: along and across the board, metres; over: how far the water stands over the deck. */
float cut(vec2 q, float over) {
  float along = q.x / uHalf.x, back = smoothstep(.62, -.9, along); vec2 a = abs(q) / uHalf; float f = pow(pow(a.x, 2.4) + pow(a.y, 2.4), .4167), out_ = (f - 1.) * uHalf.y, wide = mix(.012, .075, back * back);
  float streak = noise(vec2(q.x * 5.5 + uRun, q.y * 34.)) * .6 + noise(vec2(q.x * 14. + uRun * 2.6, q.y * 60. + 7.)) * .4, low = smoothstep(.09, .02, abs(over));
  float rail = smoothstep(wide, 0., out_) * smoothstep(-.03, -.004, out_), wet = f < 1. ? smoothstep(0., .004, over) * exp(-over * 26.) : 0., tail = smoothstep(-.9, -1.02, along) * smoothstep(-1.75, -1.02, along) * smoothstep(.95, .3, a.y + .25 * smoothstep(-1., -1.6, along));
  float much = max(max(rail * low, wet * .8), tail * .7) * smoothstep(.62, .3, along), line = max(smoothstep(.022, .008, out_) * smoothstep(-.022, -.008, out_) * smoothstep(.07, .03, abs(over)), f < 1. ? smoothstep(0., .003, over) * smoothstep(.022, .008, over) : 0.) * smoothstep(.98, .86, along) * (.55 + .6 * streak);
  float thrown = .09 + .11 * smoothstep(.95, .3, along), dry = smoothstep(-.02, -.08, over), bow = smoothstep(-.36, -.22, over) * smoothstep(.42, .26, over) * smoothstep(-.02, .0, out_) * smoothstep(thrown, thrown * .3, out_ + .05 * streak) * smoothstep(1.02, .9, along) * smoothstep(-.8, .1, along);
  return max(max(smoothstep(.45, .8, streak * .78 + much * .42) * smoothstep(0., .35, much) * .92, min(line, .95)), bow * smoothstep(.22 + .18 * dry, .55 + .35 * dry, streak) * (.9 - .5 * dry)) * uFast;
}
void main() {
  vec3 p = vP + vN * .01, d = uKeyDir, v = normalize(uEye - uAt - vP); vec2 e = abs(vAt - .5) * 2.; float fade = smoothstep(1., .72, max(e.x, e.y)), s = 0.;
  for (int i = 0; i < ${LUMPS}; i++) s = max(s, stopped(p, d, uLumpA[i].xyz, uLumpB[i].xyz, uLumpA[i].w, 3.2) * exp(-.35 * length(p - uLumpA[i].xyz))); s = max(s, underHat(p, d, .09) * .6);
  vec3 o = p - uDeckAt, l = vec3(dot(o, uNose), dot(o, uUp) + .03, dot(o, uRight)), k = vec3(dot(d, uNose), dot(d, uUp), dot(d, uRight)); float t = -l.y / (abs(k.y) < .02 ? .02 : k.y); if (t > 0.) s = max(s, outline(l.xz + k.xz * t, .06 + .5 * t));
  float seen = s * mix(.26, .46, sat(uKey.a / 1.3)) * smoothstep(-.02, .12, dot(vN, d));
  float under = max(0., -l.y), line = uTouch * max(outline(l.xz, .16) * exp(-abs(l.y) * 9.), .95 * outline(l.xz * vec2(.95, mix(.84, .6, smoothstep(.02, .2, under))), .32 + 1.3 * under) * exp(-under * 1.7 - max(l.y, 0.) * 12.)); // the dark where board and water meet, softer the higher the rail stands over it
  vec3 c = uDeep * .35; float a = max(seen * .9, line * .72);
  if (uSand < .5) { // she stands in the water once more, upside down
    float wob = (noise(vP.xz * 3.1 + vec2(uT * .7, uOrigin.x * .1)) - .5) * .3; vec3 n = normalize(vN + vec3(wob, 0., wob * .6)), h = reflect(-v, n); vec4 b = vec4(0.);
    for (int i = 0; i < ${LUMPS}; i++) { float q = stopped(p, h, uLumpA[i].xyz, uLumpB[i].xyz, uLumpA[i].w, 2.); vec3 w = i == 4 ? uShirt : i == 0 || i == 2 ? uShorts : uSkin; if (q > b.a) b = vec4(w, q); }
    vec3 m = vec3(dot(h, uNose), dot(h, uUp), dot(h, uRight)); float g = -l.y / (abs(m.y) < .02 ? .02 : m.y); if (g > 0.) { float q = outline(l.xz + m.xz * g, .1); if (q > b.a) b = vec4(uDeck * .8, q); }
    float f = (.04 + .5 * pow(1. - sat(dot(n, v)), 3.5)) * exp(-1.1 * length(o)); vec3 m2 = b.rgb * (.7 * uAmbient + .12); float r = b.a * f * uTouch; c = (c * a * (1. - r) + m2 * r) / max(1. - (1. - a) * (1. - r), 1e-4); a = 1. - (1. - a) * (1. - r);
  }
  if (uSand < .5 && uFast > .01) { float x = l.x / uHalf.x, high = (x > 0. ? .11 : .045) * pow(abs(x), 2.6), w = cut(l.xz, l.y - .03 - high) * uTouch; c = (c * a * (1. - w) + (mix(uFoamShade, uFoamTint, .5 + .5 * sat(dot(vN, d) + .3)) * mix(1., .56, uNight) + vec3(.02, .14, .27) * uGlow) * w) / max(1. - (1. - a) * (1. - w), 1e-4); a = 1. - (1. - a) * (1. - w); }
  outColor = vec4(c * a, a) * fade; if (outColor.a < .004) discard;
}`;
