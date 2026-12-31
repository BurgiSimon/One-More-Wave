// How solid things are painted: clean areas of colour with an edge between them,
// like a silkscreen. Rock in chiselled planes, basalt, wet black and a line of
// salt at the water, meadow and forest in three greens, sand; and the painted
// things people have put there. Light and haze on solids: art bible, section 4.

import { DoubleSide, type ShaderMaterial } from 'three';
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared, Uniforms } from '../gfx/shared.ts';

/** Most places along one island's shore. */
export const SPOTS = 40;

const VERTEX = (floats: boolean): string => /* glsl */ `
in vec4 aPaint, aMore; out vec3 vP, vL, vN; out vec4 vC, vM; out float vWater;
uniform float uGale;
${floats ? /* glsl */ `in vec4 aAt, aTurn; in vec4 aLong; // place and size; attitude; stretched along (x, z), the water beside it, its own number
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }` : /* glsl */ `uniform float uSurge[${SPOTS}]; uniform vec4 uAshore; uniform vec2 uGround; // where she sits (x, z), how near, how far; sand goes down, green comes up`}
void main() {
  vec3 p = position, n = normal; vC = aPaint; vM = aMore; vWater = 0.;
  ${floats ? /* glsl */ `vec3 q = p * aAt.w; q.xz += aLong.xy * clamp(p.x * aLong.x + p.z * aLong.y > 0. ? 1. : -1., -1., 1.) * smoothstep(0., .35, abs(dot(p.xz, normalize(aLong.xy + 1e-5)))); vL = q + vec3(aLong.w * 17., 0., aLong.w * 29.); vWater = aLong.z; p = turned(aTurn, q); n = turned(aTurn, n); vec4 w = vec4(p + aAt.xyz, 1.);` : /* glsl */ `
  if (aPaint.w < .5) { int k = int(aMore.w); vWater = mix(uSurge[k], uSurge[min(k + 1, ${SPOTS - 1})], fract(aMore.w)); }
  float bends = aPaint.w > 1.5 && aPaint.w < 2.5 || aPaint.w > 5.5 ? aMore.w : 0.; // palms: the trunk gives way slowly, the leaves flutter
  if (bends > 0.) { float ph = aMore.z; vec2 gust = vec2(.35, 1.) * (sin(uT * .9 + ph) * .55 + sin(uT * 2.3 + ph * 2.7) * .22 + .5); p.xz += gust * bends * uGale; if (aPaint.w < 2.5) { float f = aMore.x * aMore.x * uGale; p.y += (sin(uT * 3.1 + ph * 5. + aMore.x * 2.) * .20 + sin(uT * 1.7 + ph * 9.) * .16) * f; } }
  if (aPaint.w > 5.5 || abs(aPaint.w - 2.) < .5) p += n * clamp(distance((modelMatrix * vec4(p, 1.)).xyz, uEye) * .0005 - .1, 0., .35) * (aPaint.w > 5.5 ? 1. : 1.6 * aMore.x); // a far trunk stays a line, a far crown a tuft
  vL = p; if (uAshore.w > 0.) { float r = distance(p.xz, uAshore.xy); p.y += aPaint.w < .5 ? mix(uGround.y, -uGround.x, smoothstep(.35, .65, aMore.y)) * smoothstep(uAshore.w, uAshore.z, r) * step(-1.5, p.y) : 0.; }
  vec4 w = modelMatrix * vec4(p, 1.);`}
  vP = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = SKY_READ + /* glsl */ `
in vec3 vP, vL, vN; in vec4 vC, vM; in float vWater;
uniform vec4 uBlaze; uniform float uUp, uLamp, uGone, uHigh; // fire: place, strength; height of the sun, degrees; lamps, 0..1; 0 here .. 1 over the horizon; how high the island is
const vec3 ROCK = vec3(.270, .198, .156), BASALT = vec3(.105, .109, .133), GREEN = vec3(.112, .212, .068), SAND = vec3(.871, .723, .479);
// Hash without Sine, Copyright (c) 2014 David Hoskins, MIT, shadertoy.com/view/4djSRW (three-dimensional)
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Planes of split rock: which piece of stone this is, as three chances, and how near its edge. */
vec4 piece(vec3 p) { vec3 b = floor(p - .5); float d1 = 9., d2 = 9.; vec3 who = vec3(0.); for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = hash3(c + 7.), q = c + .5 + (h - .5) * .72 - p; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; who = h; } else d2 = min(d2, d); } return vec4(who, sqrt(d2) - sqrt(d1)); }
/** Crowns of trees on a slope: the way from the middle of the nearest crown, its chance, 0 at its rim. */
vec4 crown(vec2 p) { vec2 b = floor(p); float d1 = 9., d2 = 9.; vec2 way = vec2(0.); float who = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = b + vec2(x, y); float h = hash(c + 3.); vec2 q = p - c - .5 - (vec2(h, fract(h * 57.3)) - .5) * .8; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; way = q; who = h; } else d2 = min(d2, d); } return vec4(way, who, sqrt(d2) - sqrt(d1)); }
/** The light on a solid, art bible 4: three steps with soft edges. open: how much of the sky it sees. */
vec3 lit(vec3 a, vec3 n, float open, float soft) { float l = dot(n, uKeyDir), t = .35 * smoothstep(-soft, soft, l) + .40 * smoothstep(.4 - soft, .4 + soft, l); return a * (.7 * uAmbient * open + uKey.rgb * uKey.a * t); }
vec3 warm(vec3 p, vec3 n) { vec3 l = uBlaze.xyz - p; float d = length(l); return vec3(1., .36, .09) * uBlaze.w * sat(dot(n, l / d) * 1.3 + .45) / (1. + d * d * .045); }

/** The ground: what grows and lies here, and its light. */
vec3 ground(vec3 V, float dist) {
  vec3 N = normalize(vN), F = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(F, N) < 0.) F = -F; float h = vL.y, up = N.y, px = dist * .0013, wide = clamp(uHigh * .11, 2.2, 6.);
  float n1 = noise(vL.xz * .11 + 3.), n2 = noise(vL.xz * .37 + vL.y * .2 + 11.), rough = n1 * .6 + n2 * .4;
  float sandy = smoothstep(.40, .52, vM.y + (rough - .5) * .35) * smoothstep(5.2, 4.2, h + n2) * smoothstep(.70, .84, N.y + (rough - .5) * .1); // sand does not stay on a slope
  // rock: tall slabs, each looking its own way, and beds of harder stone lying level
  vec3 slab = vL / vec3(wide, wide * 3.4, wide) + vec3(vL.y * .05, 0., vL.y * -.03); vec4 k = piece(slab), k2 = piece(slab * vec3(2.6, 4.1, 2.6) + 5.); float near = smoothstep(460., 140., dist); vec3 R = normalize(mix(N, F, .35) + (k.xyz - .5) * vec3(.80, .35, .80) + (k2.xyz - .5) * vec3(.42, .3, .42) * near);
  float bed = noise(vec2(vL.y * .62 + n1 * 2.4, 3.)), base = 1. - smoothstep(-.5, .5, h - (2.2 + uHigh * .03 + (n2 - .5) * 3.4)); vec3 stone = mix(ROCK * mix(.86, 1.12, k.y), BASALT * mix(.88, 1.18, k.z), base); stone *= mix(1., .84, smoothstep(.60, .66, bed) * (1. - base)); stone *= 1. - .22 * smoothstep(.05, .0, k.w) * near * smoothstep(-.1, .5, dot(N, uKeyDir)); // cracks show where the light rakes over them
  // green: meadow on the backs, forest in the folds
  float hollow = vM.x + (rough - .5) * .5, wood = smoothstep(.44, .50, hollow + .16 * (1. - up) * 2. - .05), far = smoothstep(260., 620., dist); vec4 t = crown(vL.xz / 4.6), t2 = crown(vL.xz / 2.3 + 9.);
  vec3 tuft = vec3(t.x, .0, t.y) * 1.25 + vec3(t2.x, 0., t2.y) * .5; vec3 G = normalize(N + tuft * wood * mix(1., .45, far) + vec3(n2 - .5, 0., n1 - .5) * .35 * (1. - wood));
  vec3 meadow = mix(GREEN * vec3(1.35, 1.16, 1.0), GREEN * vec3(1.9, 1.42, 1.05), smoothstep(.46, .52, n1 * .5 + n2 * .5)), forest = GREEN * mix(vec3(.62, .70, .66), vec3(.86, .88, .74), step(.5, t.z)); vec3 plant = mix(meadow, forest, wood); plant *= 1. - .38 * wood * smoothstep(.16, .0, t.w) * (1. - far);
  float grown = smoothstep(.60, .66, up + (rough - .5) * .34 + .10 * vM.z) * smoothstep(.03, .10, vM.z) * smoothstep(2.4, 3.6, h + (n2 - .5) * 2.);
  vec3 a = mix(stone, plant, grown), n = normalize(mix(R, G, grown)); float open = mix(.80 + .24 * n.y, .72 + .34 * up - .22 * wood, grown);
  vec3 sand = SAND * mix(1., .90, smoothstep(.45, .6, n2)); a = mix(a, sand, sandy); n = normalize(mix(n, N, sandy)); open = mix(open, 1.02, sandy);
  // the water's edge: wet as high as the swell climbs, a line of salt above it, white where it washes now
  float tide = vWater, wash = tide - .15 + .8 * noise(vec2(vM.w * 2.1 + vL.x * .3, vL.z * .3 + uT * .35)) * (1. - sandy * .8), wet = smoothstep(.12, -.12, h - (sandy > .5 ? .38 + .2 * n1 : 1.35 + .8 * n1)), salt = smoothstep(.17 + px * .3, .05, abs(h - 1.75 - .8 * n1 - .25 * n2)) * smoothstep(.35, .55, n2 + .2) * (1. - sandy) * (1. - grown);
  a = mix(a, mix(a * .36, a * vec3(.50, .47, .50), sandy), wet); a = mix(a, vec3(.60, .56, .50), salt * .55);
  vec3 c = lit(a, n, open, .06 + far * .05);
  // light that comes back from the water at its foot, and a rim where the light stands behind
  c += a * uFace * .55 * exp(-max(h, 0.) / 7.) * (1. - up) * (1. - wet * .5); float edge = 1. - sat(dot(N, V)), behind = smoothstep(.1, .95, dot(-V, normalize(uKeyDir * vec3(1., .4, 1.)))); c += (a * .7 + .06) * uKey.rgb * uKey.a * behind * smoothstep(.55, .95, edge) * mix(.55, 1.15, grown) * smoothstep(-.35, .25, dot(N, uKeyDir));
  float gloss = pow(1. - sat(dot(n, V)), 3.) * wet; vec3 mirror = reflect(-V, n); mirror.y = abs(mirror.y) + .04; c = mix(c, skyAt(normalize(mirror), 3.), gloss * mix(.35, .75, sandy));
  c += a * warm(vP, N) * mix(1., 1.3, sandy);
  float foam = smoothstep(.16, -.05, h - wash) * smoothstep(-1.2, .1, h - tide + .5); vec2 q = vL.xz + N.xz * h; /* up a wall as well as along it, else its holes are upright cuts; and none where it meets the water */ foam *= smoothstep(.30, .62, noise(q * 1.1 + vec2(0., uT * .5)) * .6 + noise(q * 2.9 + h * 2. * N.y) * .5 + .12 + .5 * smoothstep(.1, .5, wash - h) * (1. - sandy)); c = mix(c, mix(uFoamShade, uFoamTint, .35 + .5 * sat(dot(N, uKeyDir) + .3)), foam * .92);
  return c;
}
void main() {
  vec3 to = uEye - vP; float dist = length(to); vec3 V = to / dist, c; int kind = int(vC.w + .5);
  if (kind == 0) c = ground(V, dist);
  else {
    vec3 a = vC.rgb, n = normalize(vN); if (dot(n, V) < 0.) n = -n;
    if (kind == 2) { // a palm leaf: cut into fingers near by, light comes through it
      float across = abs(vM.y), cut = smoothstep(110., 45., dist); if (cut > .01 && across > .22 && fract(vM.x * 13. + across * 1.1) < .42 * cut * smoothstep(.2, .7, across) + .1 * cut) discard;
      vec3 k = normalize(vN); float through = smoothstep(-.1, .9, dot(-V, uKeyDir)) * smoothstep(-.6, .3, -dot(n, uKeyDir)); c = lit(a, n, .85, .1) + a * vec3(1.5, 1.3, .6) * uKey.rgb * uKey.a * .5 * through;
    } else if (kind == 4) { vec4 t = crown(vL.xz * .9 + vL.y * .5); vec3 q = normalize(n + vec3(t.x, .1, t.y) * .8); c = lit(a * mix(.8, 1.12, step(.5, t.z)), q, .62 + .42 * vM.y, .06); float edge = 1. - sat(dot(n, V)); c += a * uKey.rgb * uKey.a * smoothstep(.1, .95, dot(-V, uKeyDir)) * smoothstep(.5, .95, edge) * .9; }
    else { c = lit(a, n, .84 + .2 * n.y, .06); float edge = 1. - sat(dot(n, V)); c += (a * .6 + .03) * uKey.rgb * uKey.a * smoothstep(.1, .95, dot(-V, uKeyDir)) * smoothstep(.6, .95, edge) * .6; }
    if (kind == 1 && vM.x > .5) c += a * uKey.rgb * uKey.a * .42 * smoothstep(-.05, .55, -dot(n, uKeyDir)); // the sun shines through a sail
    if (kind == 3) c = mix(c, vec3(1.35, .62, .17), smoothstep(vM.x + .35, vM.x - .35, uUp)); // somebody lights a lamp
    if (kind == 5) c = mix(c, vec3(1.9, 1.25, .55), uLamp);
    c += a * warm(vP, n);
  }
  c = airy(c, to, 900.); if (uGone > 0.) { vec3 d = -V; c = mix(c, skyAt(normalize(vec3(d.x, max(d.y, .012), d.z)), 1.), uGone); }
  outColor = vec4(c, 1.);
}`;

/** The paint of everything solid. With `floats` it is for many copies, each with its own place and attitude. */
export const solid = (s: Shared, u: Uniforms, floats = false): ShaderMaterial => s.material(VERTEX(floats), FRAGMENT, u, { side: DoubleSide });
