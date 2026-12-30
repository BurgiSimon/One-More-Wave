// How drops and mist look. Art bible, section 5: broken water is white, warm where
// the light meets it and cool in its own shade; it is brighter before the light;
// at night it carries the glow of the water it came from.

import { SKY_READ } from '../chunks.ts';
import { ACROSS } from './shapes.ts';

/** Where it is after its flight so far; the same sums as `Pool.where`. */
const FLIGHT = /* glsl */ `
in vec4 aBorn, aFly, aKind, aMore; uniform float uNow, uPixel; uniform vec2 uWind; uniform vec3 uPan; uniform vec2 uNearFade;
vec3 flight(float age, out vec3 v) { float k = aKind.y, e = exp(-k * age); vec3 end = vec3(uWind.x, 0., uWind.y) * step(0., aKind.z) - vec3(0., aKind.z, 0.); v = end + (aFly.xyz - end) * e; return aBorn.xyz + end * age + (aFly.xyz - end) * (1. - e) / k; }
/** 0..1: how much the eye looks into the light. */
float before(vec3 d) { return smoothstep(.1, .98, dot(d, uKeyDir)); }
`;
const NOWHERE = 'gl_Position = vec4(2., 2., 2., 1.); return;';

export const DROP_VERTEX = SKY_READ + FLIGHT + /* glsl */ `
out vec2 vUv, vSun; out vec4 vCut; out vec3 vLight, vShade, vGlow;
void main() {
  float age = uNow - aBorn.w, life = aFly.w; vUv = vSun = vec2(0.); vCut = vec4(0.); vLight = vShade = vGlow = vec3(0.); if (age < 0. || age >= life) { ${NOWHERE} }
  vec3 v, p = flight(age, v), right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist; float torn = aMore.z, f = age / life;
  // it opens as it flies, and tears while it opens
  float size = aKind.x * mix(.62, 1.25, 1. - exp(-age * 3.2)), px = size * uPixel / dist, alpha = smoothstep(0., .035, age) * smoothstep(1., .80, f) * smoothstep(uNearFade.x, uNearFade.y, dist);
  alpha *= clamp(px / 1.6, .12, 1.); size *= max(1., 1.6 / px); if (alpha <= .004) { ${NOWHERE} }
  vec3 run = v - uPan; vec2 dir = vec2(dot(run, right), dot(run, up)); float fast = length(dir); dir = fast > .05 ? dir / fast : vec2(0., 1.); float longer = 1. + min(fast * .085, 1.1), thinner = 1. / sqrt(longer);
  vec2 sun = vec2(dot(uKeyDir, right), dot(uKeyDir, up)); float seed = aKind.w * 64., turn = (fract(seed * 7.3) - .5) * mix(1.6, .25, smoothstep(1., 6., fast)); dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
  vec2 q = position.xy; vec3 at = p + (right * dir.x + up * dir.y) * q.x * size * longer + (up * dir.x - right * dir.y) * q.y * size * thinner;
  gl_Position = projectionMatrix * viewMatrix * vec4(at + V * size * .5, 1.);
  float row = torn < .3 ? 0. : torn < .6 ? 1. : torn < .9 ? 2. : 3.; q.y *= fract(seed * 3.7) < .5 ? -1. : 1.; vUv = (vec2(floor(fract(seed) * ${ACROSS}.), row) + .5 + q * .5) / ${ACROSS}.;
  vSun = vec2(dot(sun, dir), dot(sun, vec2(-dir.y, dir.x)) * (fract(seed * 3.7) < .5 ? -1. : 1.)) / max(length(sun), .35) * .016; vCut = vec4(mix(.20, .62, smoothstep(0., .85, age * (.6 + .8 * fract(seed * 1.9)))) - .1 * step(.9, torn), .07 + .30 * smoothstep(26., 5., px), alpha, smoothstep(7., 22., px));
  // the side toward the light is bright, the foot of the cloud and whole lumps of it lie in shade
  float back = before(-V), toward = dot(vec2(dot(at - p, right), dot(at - p, up)) / max(size, 1e-3), sun), lumps = noise(vec2(p.x + uOrigin.x + p.z * .6, p.y * 1.3 - uT * .8) * 1.15 + 5.) - .5;
  float lit = clamp(aMore.x + clamp((p.y - aMore.w) * .11, 0., .25) + .15 * toward + .62 * lumps + .24 * (fract(seed * 5.1) - .5), 0., 1.);
  vec3 bright = mix(uFoamTint, uKey.rgb * min(uKey.a, 1.2), .30 * back) * (1. + .14 * back), dark = mix(uFoamShade, uLip, .05 + .13 * back * (1. - uNight)); float dim = mix(1., .72, uNight);
  vLight = airy(mix(dark, bright, smoothstep(.12, .62, lit)) * dim, toEye, 900.); vShade = airy(mix(dark, bright, smoothstep(.45, 1.1, lit)) * dim, toEye, 900.);
  float bio = aMore.y * uGlow * exp(-age * .43); vGlow = vec3(.10, .52, 1.) * bio;
}`;
export const DROP_FRAGMENT = /* glsl */ `
uniform sampler2D uShapes; in vec2 vUv, vSun; in vec4 vCut; in vec3 vLight, vShade, vGlow;
void main() {
  float thick = texture(uShapes, vUv).r, a = smoothstep(max(.03, vCut.x - vCut.y), vCut.x + vCut.y, thick) * vCut.z; if (a < .004) discard;
  // each piece is bright toward the light and holds its own shade on the other side
  float slope = thick - texture(uShapes, vUv + vSun).r; vec3 c = mix(vLight, vShade, smoothstep(.10, -.16, slope) * vCut.w); c = c * (1. - .30 * min(vGlow.b, 1.)) + vGlow * (.30 + .75 * thick) + vec3(.25, .30, .16) * vGlow.b * smoothstep(.55, .95, thick);
  outColor = vec4(c, a);
}`;

export const MIST_VERTEX = SKY_READ + FLIGHT + /* glsl */ `
out vec2 vQ; out vec4 vMist; out vec3 vLight, vShade, vGlow; out vec4 vEdge; 
void main() {
  float age = uNow - aBorn.w, life = aFly.w; vQ = vec2(0.); vMist = vEdge = vec4(0.); vLight = vShade = vGlow = vec3(0.); if (age < 0. || age >= life) { ${NOWHERE} }
  vec3 v, p = flight(age, v), right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), toEye = uEye - p; float dist = length(toEye); vec3 V = toEye / dist;
  // a puff that fills a good part of the picture is a stain, not mist: it fades by how big it stands there
  float f = age / life, size = aKind.x * mix(.55, 1.75, 1. - exp(-2.2 * f)), back = before(-V), alpha = aMore.z * mix(.82, 1., back) * smoothstep(0., .12, f) * smoothstep(1., .30, f) * smoothstep(uNearFade.x, uNearFade.y * 2.2, dist - size * .3) * smoothstep(2.6, 7.5, dist / size); if (alpha <= .003) { ${NOWHERE} }
  vec3 run = v - uPan; vec2 dir = vec2(dot(run, right), dot(run, up)); float fast = length(dir); dir = fast > .05 ? dir / fast : vec2(1., 0.); float turn = (fract(aKind.w * 91.7) - .5) * 1.1; dir = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir; float longer = 1. + min(fast * .13, 1.5); vec2 q = position.xy;
  vec3 at = p + (right * dir.x + up * dir.y) * q.x * size * longer + (up * dir.x - right * dir.y) * q.y * size / sqrt(longer); gl_Position = projectionMatrix * viewMatrix * vec4(at + V * size * .9, 1.);
  float seed = aKind.w * 37.; vQ = q; vMist = vec4(fract(seed * 1.3), fract(seed * 2.9), age * .10, alpha); vec2 sun = vec2(dot(uKeyDir, right), dot(uKeyDir, up)); sun /= max(length(sun), .3); vEdge = vec4(dot(sun, dir), dot(sun, vec2(-dir.y, dir.x)), at.y - aMore.w, size * .55 + .12);
  vec3 bright = mix(uFoamTint, uKey.rgb * min(uKey.a, 1.2), .35 * back) * mix(1., 1.4, back) * mix(1., .72, uNight), dark = mix(uFoamShade, uHaze, .35) * mix(1., .8, uNight); float lit = clamp(aMore.x, 0., 1.);
  vLight = airy(mix(dark, bright, .4 + .6 * lit), toEye, 900.); vShade = airy(mix(dark, bright, .25 + .45 * lit), toEye, 900.); vGlow = vec3(.02, .22, .55) * aMore.y * uGlow * exp(-age * .43);
}`;
export const MIST_FRAGMENT = /* glsl */ `
uniform sampler2D uClouds; in vec2 vQ; in vec4 vMist; in vec3 vLight, vShade, vGlow; in vec4 vEdge;
void main() {
  float r = length(vQ); if (r > 1.) discard; vec2 uv = vQ * .21 + vMist.xy + vec2(-vMist.z, 0.); vec2 n = texture(uClouds, uv).rg, m = texture(uClouds, uv + vEdge.xy * .05).rg; float body = n.r * .7 + n.g * .3, there = m.r * .7 + m.g * .3;
  float a = smoothstep(.0, .75, (1. - r * r) * 1.15 - .35 + (body - .5) * 1.7) * (1. - r * r); a *= vMist.w * smoothstep(0., vEdge.w, vEdge.z); if (a < .002) discard;
  float lit = clamp(.5 + dot(vQ, vEdge.xy) * .45 + (body - there) * 2.6, 0., 1.); outColor = vec4(mix(vShade, vLight, lit) + vGlow, a);
}`;
