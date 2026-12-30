// How water in the air looks. Art bible, section 5: white, warm where the light
// meets it and cool in its own shade; it glows when the light stands behind it,
// because small drops throw light forward; at night it carries a little of the
// glow of the water it came from. What she throws is crisp, mist alone is soft;
// nothing is a flat piece or big in the picture: what comes close to the eye fades.

import { SKY_READ } from '../chunks.ts';
import { ACROSS } from './shapes.ts';

/** What the light makes of drops. `back` 0..1: the eye looks into the light. */
export const SPRAY_LIGHT = SKY_READ + /* glsl */ `
float before(vec3 d) { float c = max(dot(d, uKeyDir), 0.); return .45 * c * c + .55 * pow(c, 9.); }
vec3 brightSpray(float back) { return mix(uFoamTint, uKey.rgb * min(uKey.a, 1.15), .42 * back) * mix(1., 1.42, back) * mix(1., .70, uNight); }
vec3 darkSpray(float back) { return mix(mix(uFoamShade, uHaze, .30), uKey.rgb, .30 * back * (1. - uNight)) * mix(1., .74, uNight); }
uniform vec3 uHer[3]; // the tail of her board, her body, the nose
/** She is always seen: how much is left of water that flies between the eye and her or her board. */
float clearOfHer(vec3 toEye) {
  float far = length(toEye); vec3 r = -toEye / far, h = uHer[1] - uEye, a = uHer[0] - uEye, b = uHer[2] - uEye; float dh = dot(h, r), da = dot(a, r), db = dot(b, r); a -= r * da; b -= r * db; vec3 s = b - a; float t = clamp(-dot(a, s) / max(dot(s, s), 1e-4), 0., 1.), deck = mix(da, db, t);
  return (1. - .84 * smoothstep(1.2, .6, length(h - r * dh)) * smoothstep(dh + .3, dh - .3, far)) * (1. - smoothstep(.62, .36, length(a + s * t)) * smoothstep(deck + .4, deck - .1, far)); // nothing at all on the deck, from tail to nose
}
`;

/** Where it is after its flight so far; the same sums as `Pool.where`. */
const FLIGHT = /* glsl */ `
in vec4 aBorn, aFly, aKind, aMore; uniform float uNow, uPixel; uniform vec2 uWind; uniform vec3 uPan; uniform vec2 uNearFade;
vec3 flight(float age, out vec3 v) { float k = aKind.y, e = exp(-k * age); vec3 end = vec3(uWind.x, 0., uWind.y) * step(0., aKind.z) - vec3(0., aKind.z, 0.); v = end + (aFly.xyz - end) * e; return aBorn.xyz + end * age + (aFly.xyz - end) * (1. - e) / k; }
`;
const NOWHERE = 'gl_Position = vec4(2., 2., 2., 1.); return;';

export const DROP_VERTEX = SPRAY_LIGHT + FLIGHT + /* glsl */ `
out vec2 vUv; out vec4 vCut; out vec3 vLight, vShade, vGlow;
void main() {
  float age = uNow - aBorn.w, life = aFly.w; vUv = vec2(0.); vCut = vec4(0.); vLight = vShade = vGlow = vec3(0.); if (age < 0. || age >= life) { ${NOWHERE} }
  vec3 v, p = flight(age, v), right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist; float torn = aMore.z, f = age / life, open = 1. - exp(-age * 3.4);
  // a cluster opens as it flies: its drops draw apart and stay as small as they are
  float size = aKind.x * mix(.45, 1.35, open), seen = size / dist;
  // near the eye a tear hardly grows any more: its drops would turn into flakes. A share of the picture, so the same on every screen
  size = dist * (seen < .016 ? seen : .016 + (seen - .016) * .22); float px = size * uPixel / dist, alpha = smoothstep(0., .04, age) * smoothstep(1., .72, f) * smoothstep(uNearFade.x, uNearFade.y, dist) * smoothstep(.12, .055, aKind.x / dist) * clearOfHer(toEye);
  alpha *= clamp(px / 2.2, .10, 1.); size *= max(1., 2.2 / px); if (alpha <= .004) { ${NOWHERE} }
  vec3 run = v - uPan; vec2 dir = vec2(dot(run, right), dot(run, up)); float fast = length(dir); dir = fast > .05 ? dir / fast : vec2(0., 1.); float longer = 1. + min(fast * .075, .95), thinner = 1. / sqrt(longer);
  float seed = aKind.w * 64., turn = (fract(seed * 7.3) - .5) * mix(1.4, .16, smoothstep(1., 5., fast)); dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
  vec2 q = position.xy; vec3 at = p + (right * dir.x + up * dir.y) * q.x * size * longer + (up * dir.x - right * dir.y) * q.y * size * thinner; gl_Position = projectionMatrix * viewMatrix * vec4(at + V * size * .5, 1.);
  float row = torn < .3 ? 0. : torn < .6 ? 1. : torn < .9 ? 2. : 3., streak = step(.8, torn) * step(torn, .9), cell = row == 2. ? floor(fract(seed) * ${ACROSS / 2}.) + streak * ${ACROSS / 2}. : floor(fract(seed) * ${ACROSS}.); q.y *= fract(seed * 3.7) < .5 ? -1. : 1.; vUv = (vec2(cell, row) + .5 + q * .49) / ${ACROSS}.;
  // the smallest drops go first; seen from far away they are one soft haze
  vCut = vec4(mix(.02, .55, f * f) * step(torn, .9), mix(.95, .70, smoothstep(3., 16., px)) * mix(1., .5, streak), alpha, 0.);
  float back = before(-V), lit = clamp(.30 + .55 * aMore.x + clamp((p.y - aMore.w) * .08, 0., .2), 0., 1.); vec3 bright = brightSpray(back) * (1. + .35 * back * step(.6, torn)), dark = darkSpray(back);
  vLight = airy(mix(dark, bright, lit), toEye, 900.); vShade = airy(mix(dark, bright, lit * .45), toEye, 900.);
  float bio = aMore.y * uGlow * exp(-age * .9); vGlow = vec3(.06, .36, .72) * bio;
}`;
export const DROP_FRAGMENT = /* glsl */ `
uniform sampler2D uShapes; in vec2 vUv; in vec4 vCut; in vec3 vLight, vShade, vGlow;
void main() {
  vec2 t = texture(uShapes, vUv).rg; float a = smoothstep(vCut.x, vCut.x + vCut.y, t.r) * vCut.z; if (a < .004) discard;
  outColor = vec4(mix(vShade, vLight, smoothstep(.12, .75, t.g + .25 * t.r)) + vGlow * (.35 + .65 * t.r), a);
}`;

export const MIST_VERTEX = SPRAY_LIGHT + FLIGHT + /* glsl */ `
out vec2 vQ; out vec4 vMist, vEdge; out vec3 vLight, vShade, vGlow;
void main() {
  float age = uNow - aBorn.w, life = aFly.w; vQ = vec2(0.); vMist = vEdge = vec4(0.); vLight = vShade = vGlow = vec3(0.); if (age < 0. || age >= life) { ${NOWHERE} }
  vec3 v, p = flight(age, v), right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist;
  // a puff that fills a good part of the picture is a stain, not mist: it fades by how big it stands there
  float f = age / life, size = aKind.x * mix(.6, 1.9, 1. - exp(-2.4 * f)), back = before(-V), alpha = aMore.z * mix(.80, 1., back) * smoothstep(0., .14, f) * smoothstep(1., .25, f) * smoothstep(uNearFade.x, uNearFade.y * 2., dist - size * .4) * smoothstep(3., 9., dist / size) * clearOfHer(toEye); if (alpha <= .003) { ${NOWHERE} }
  vec3 run = v - uPan; vec2 dir = vec2(dot(run, right), dot(run, up)); float fast = length(dir); dir = fast > .05 ? dir / fast : vec2(1., 0.); float turn = (fract(aKind.w * 91.7) - .5) * .8; dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir; float longer = 1.25 + min(fast * .15, 1.5); vec2 q = position.xy;
  vec3 at = p + (right * dir.x + up * dir.y) * q.x * size * longer + (up * dir.x - right * dir.y) * q.y * size / sqrt(longer); gl_Position = projectionMatrix * viewMatrix * vec4(at + V * size * .9, 1.);
  float seed = aKind.w * 37.; vQ = q; vMist = vec4(fract(seed * 1.3), fract(seed * 2.9), f, alpha); vec2 sun = vec2(dot(uKeyDir, right), dot(uKeyDir, up)); sun /= max(length(sun), .3); vEdge = vec4(dot(sun, dir), dot(sun, vec2(-dir.y, dir.x)), at.y - aMore.w, size * .6 + .15);
  vec3 bright = brightSpray(back), dark = mix(darkSpray(back), uFoamShade * mix(1., .74, uNight), .7); float lit = clamp(aMore.x, 0., 1.); // its shade is blue: haze and gold over teal are sand
  vLight = airy(mix(dark, bright, .45 + .55 * lit), toEye, 900.); vShade = airy(mix(dark, bright, .20 + .45 * lit), toEye, 900.); vGlow = vec3(.01, .10, .25) * aMore.y * uGlow * exp(-age * .9);
}`;
export const MIST_FRAGMENT = /* glsl */ `
uniform sampler2D uWeave; in vec2 vQ; in vec4 vMist, vEdge; in vec3 vLight, vShade, vGlow;
void main() {
  float r2 = dot(vQ, vQ); if (r2 > 1.) discard; // threads run along the flight; the cloud eats the rim away long before the circle ends
  vec4 c = texture(uWeave, vQ * .16 + vMist.xy + vec2(-.05 * vMist.z, 0.)), t = texture(uWeave, vec2(vQ.y * .30, vQ.x * .13 - .06 * vMist.z) + vMist.yx); float body = c.b * .62 + t.g * .38;
  float env = 1. - r2, a = smoothstep(.30 + .22 * vMist.z, 1.05, env * .72 + (body - .5) * 1.5 + .12) * env * (.72 + .5 * t.r); a *= vMist.w * smoothstep(0., vEdge.w, vEdge.z); if (a < .002) discard;
  float lit = clamp(.45 + dot(vQ, vEdge.xy) * .4 + (body - .5) * 1.1, 0., 1.); outColor = vec4(mix(vShade, vLight, lit) + vGlow, min(a, vMist.w));
}`;
