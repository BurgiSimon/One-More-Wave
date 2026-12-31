// How solid things are painted: clean areas of colour with an edge between them,
// like a silkscreen. Rock in chiselled planes, basalt, wet black and a line of
// salt at the water, meadow and forest in three greens, sand; and the painted
// things people have put there. Light and haze on solids: art bible, section 4.

import { DoubleSide, type ShaderMaterial } from 'three';
import shore from '../../data/shore.json' with { type: 'json' };
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared, Uniforms } from '../gfx/shared.ts';
import { DOWN, SWASH, UP } from '../sea/runup.ts';
import { TIDES } from './tide.ts';

const VERTEX = (floats: boolean): string => /* glsl */ `
in vec4 aPaint, aMore; out vec3 vP, vL, vN; out vec4 vC, vM, vTide; // vTide: height of the water here, and of the wash that has just climbed; lines of swell that have passed; how much the sea works here
uniform float uGale;
${floats ? /* glsl */ `in vec4 aAt, aTurn; in vec4 aLong; // place and size; attitude; stretched along (x, z), the water beside it, its own number
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }` : /* glsl */ `uniform vec4 uTide[${TIDES}]; uniform vec4 uAshore; uniform vec3 uGround; // where she sits (x, z), how near, how far; sand goes down, green comes up, metres between two places of the shore`}
void main() {
  vec3 p = position, n = normal; vC = aPaint; vM = aMore; vTide = vec4(0.);
  ${floats ? /* glsl */ `vec3 q = p * aAt.w; q.xz += aLong.xy * clamp(p.x * aLong.x + p.z * aLong.y > 0. ? 1. : -1., -1., 1.) * smoothstep(0., .35, abs(dot(p.xz, normalize(aLong.xy + 1e-5)))); vL = q + vec3(aLong.w * 17., 0., aLong.w * 29.); vTide = vec4(aLong.zz, 0., 0.); p = turned(aTurn, q); n = turned(aTurn, n); vec4 w = vec4(p + aAt.xyz, 1.);` : /* glsl */ `
  if (aPaint.w < .5) { int k = int(aMore.w); vTide = mix(uTide[k], uTide[min(k + 1, ${TIDES - 1})], fract(aMore.w)); }
  float bends = aPaint.w > 1.5 && aPaint.w < 2.5 || aPaint.w > 5.5 ? aMore.w : 0.; // palms: the trunk gives way slowly, the leaves flutter
  if (bends > 0.) { float ph = aMore.z; vec2 gust = vec2(.35, 1.) * (sin(uT * .9 + ph) * .55 + sin(uT * 2.3 + ph * 2.7) * .22 + .5); p.xz += gust * bends * uGale; if (aPaint.w < 2.5) { float f = aMore.x * aMore.x * uGale; p.y += (sin(uT * 3.1 + ph * 5. + aMore.x * 2.) * .20 + sin(uT * 1.7 + ph * 9.) * .16) * f; } }
  if (aPaint.w > 5.5 || abs(aPaint.w - 2.) < .5) p += n * clamp(distance((modelMatrix * vec4(p, 1.)).xyz, uEye) * .0005 - .1, 0., .35) * (aPaint.w > 5.5 ? 1. : 1.6 * aMore.x); // a far trunk stays a line, a far crown a tuft
  vL = p; if (uAshore.w > 0.) { float r = distance(p.xz, uAshore.xy); p.y += aPaint.w < .5 ? mix(uGround.y, -uGround.x, smoothstep(.35, .65, aMore.y)) * smoothstep(uAshore.w, uAshore.z, r) * step(-1.5, p.y) : 0.; }
  vec4 w = modelMatrix * vec4(p, 1.);`}
  vP = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** How high over the horizon wet sand looks for the sky it mirrors: into the pale band there and never into the blue above, or it is spilt paint. */
const SKYLINE = shore.damp.skyline.toFixed(4);
const FRAGMENT = SKY_READ + /* glsl */ `
in vec3 vP, vL, vN; in vec4 vC, vM, vTide;
uniform vec4 uBlaze; uniform float uUp, uLamp, uGone, uHigh; uniform vec3 uGround; // fire: place, strength; height of the sun, degrees; lamps, 0..1; 0 here .. 1 over the horizon; how high the island is
const vec3 ROCK = vec3(.270, .198, .156), BASALT = vec3(.105, .109, .133), GREEN = vec3(.112, .212, .068), SAND = vec3(.871, .723, .479);
// Hash without Sine, Copyright (c) 2014 David Hoskins, MIT, shadertoy.com/view/4djSRW (three-dimensional)
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Planes of split rock: which piece of stone this is, as three chances, and how near its edge. */
vec4 piece(vec3 p) { vec3 b = floor(p - .5); float d1 = 9., d2 = 9.; vec3 who = vec3(0.); for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = hash3(c + 7.), q = c + .5 + (h - .5) * .72 - p; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; who = h; } else d2 = min(d2, d); } return vec4(who, sqrt(d2) - sqrt(d1)); }
/** Crowns of trees: the way from the middle of the nearest crown; its chance, and 0 at its rim. */
vec3 crown(vec3 p, out vec2 how) { vec3 b = floor(p - .5), way = vec3(0.); float d1 = 9., d2 = 9.; for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = hash3(c + 3.), q = p - c - .5 - (h - .5) * .8; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; way = q; how.x = h.x; } else d2 = min(d2, d); } how.y = sqrt(d2) - sqrt(d1); return way; }
/** The light on a solid, art bible 4: three steps with soft edges. open: how much of the sky it sees. */
vec3 lit(vec3 a, vec3 n, float open, float soft) { float l = dot(n, uKeyDir); soft = clamp(fwidth(l) * 1.4, soft * .5, soft); float t = .35 * smoothstep(-soft, soft, l) + .40 * smoothstep(.4 - soft, .4 + soft, l); return a * (.7 * uAmbient * open + uKey.rgb * uKey.a * t); }
vec3 warm(vec3 p, vec3 n) { vec3 l = uBlaze.xyz - p; float d = length(l); return vec3(1., .36, .09) * uBlaze.w * sat(dot(n, l / d) * 1.3 + .45) / (1. + d * d * .045); }

${SWASH}
/** A net of foam, 1 on its threads. */
float web(vec2 p) { p += .35 * vec2(noise(p * 1.3), noise(p * 1.3 + 40.)); return max(1. - abs(noise(p * 2.1) - .5) * 8., .8 - abs(noise(p * 4.3 + 13.) - .5) * 8.); }
/** The same net as a covering, 0..1, for the parts of it above cut: a thread thinner than one point of the picture is drawn one point wide and as much fainter, so that it fades and never breaks into dots. dx, dy: metres of p from one point to the next. */
float threads(vec2 p, float cut, vec2 dx, vec2 dy) {
  p += .35 * vec2(noise(p * 1.3), noise(p * 1.3 + 40.)); float o = 0.;
  for (int i = 0; i < 2; i++) { float k = i == 0 ? 2.1 : 4.3, high = i == 0 ? 1. : .8; vec3 n = noised(p * k + float(i) * 13.); float w0 = (high - cut) / 8., w1 = w0 - .05, px = .9 * k * (abs(dot(n.yz, dx)) + abs(dot(n.yz, dy))) + 1e-4; if (w0 <= 0.) continue; o = max(o, smoothstep(w0 + px, w1 - px, abs(n.x - .5)) * min(1., (w0 + max(w1, 0.)) / px)); }
  return o;
}
/** White water on the ground, h metres high: rgb and how much of it. On rock one line that is never even, over it the lace of what has climbed and drains; q goes up a wall as well as along it. On sand (sandy 1) the torn rim of the sheet that runs up and the threads behind it: run is what swash() says, px metres of height and pm metres of sand in one point of the picture, dx and dy the way over the ground from one point to the next; from far away it is one calm line, never dashes. */
vec4 white(vec2 q, float h, float px, float pm, vec3 N, float slope, float sandy, vec4 run, vec2 dx, vec2 dy) { // (one of two patterns, never a mixture: between coordinates that far apart it would be hatched)
  float slow = noise(q * .19 + 7.), mid = noise(q * 1.3 + vec2(0., uT * .3)), fine = noise(q * 4.3 - vec2(uT * .2, 0.)), rise = vTide.y - vTide.x, on = 0.;
  if (sandy < .99) {
    float net = web(q * .8), thick = (.03 + .34 * slow * slow + .20 * (mid - .3)) * (.55 + .9 * smoothstep(.1, .8, rise)) + px, solid = smoothstep(.05 + px, -.05, h - vTide.x - thick - .06 * (fine - .5)), up = (h - vTide.x - thick) / max(rise, .1);
    on = max(solid, smoothstep(.10, .45, rise) * smoothstep(-px * 1.5, .35 + px * 2.5, net * .55 + mid * .6 + fine * .25 - .30 - .85 * up) * step(0., 1.2 - up) * .92);
  }
  if (sandy > .01) {
    float young = smoothstep(${(UP + DOWN).toFixed(1)}, 1.2, run.y), behind = (run.x - h) / slope + .35 * (fine - .5), rim = (.09 + .42 * young * mid + .10 * slow) * (1. + .7 * min(pm, 1.5)), w = max(1.7 * pm, .05), edge = sat((min(behind + w * .5, rim) - max(behind - w * .5, 0.)) / w) * mix(.55, 1., young);
    float lace = threads(q * .8, .22 + .75 * smoothstep(.1, 2.2 + 1.6 * young, behind) - .22 * young, dx * .8, dy * .8) * smoothstep(0., .1 + w, behind) * (.30 + .60 * young), calm = .50 * young * (.75 + .5 * mid) * exp(-max(behind, 0.) / 1.4) * smoothstep(-.5 * w, .5 * w, behind), left = smoothstep(.016, .002, abs(h - run.z + .012 * (fine - .5))) * smoothstep(.46, .62, noise(q * 3.1)) * .45 * run.w * smoothstep(0., -.05, behind) * smoothstep(.12, .04, pm);
    on = mix(on, max(max(edge, mix(lace, calm, smoothstep(.05, .30, pm))), left), sandy);
  }
  vec3 fn = normalize(mix(N, vec3(0., 1., 0.), .75 * sandy) + vec3(mid - .5, .35, fine - .5) * .9); float light = sat(dot(fn, uKeyDir) * .5 + .5), lump = mid * .55 + fine * .45;
  vec3 foam = mix(mix(uFoamShade, uFoamTint, .20), uFoamTint, smoothstep(.30, .95, light * .75 + (lump - .5) * .9)) * mix(vec3(1.), vec3(.40, .48, .58), uNight); return vec4(foam + warm(vP, fn) * .5, on * .94);
}
/** The ground: what grows and lies here, and its light. */
vec3 ground(vec3 V, float dist) {
  vec3 N = normalize(vN), F = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(F, N) < 0.) F = -F; float h = vL.y, up = N.y, px = dist * .0013, wide = clamp(uHigh * .11, 2.2, 6.);
  float n1 = noise(vL.xz * .11 + 3.), n2 = noise(vL.xz * .37 + vL.y * .2 + 11.), rough = n1 * .6 + n2 * .4;
  float sandy = smoothstep(.40, .52, vM.y + (rough - .5) * .35) * smoothstep(5.2, 4.2, h + n2) * smoothstep(.70, .84, N.y + (rough - .5) * .1); { float e = fwidth(sandy) * .7 + .02; sandy = smoothstep(.5 - e, .5 + e, sandy); } // sand does not stay on a slope, and ends with an edge
  // rock: tall slabs, each looking its own way, and beds of harder stone lying level
  vec3 slab = vL / vec3(wide, wide * 3.4, wide) + vec3(vL.y * .05, 0., vL.y * -.03) + vec3(n2 - .5, n1 - .5, .5 - n2) * .22; vec4 k = piece(slab), k2 = piece(slab * vec3(2.6, 4.1, 2.6) + 5.); float near = smoothstep(460., 140., dist); vec3 R = normalize(mix(N, F, .35) + (k.xyz - .5) * vec3(.46, .26, .46) + (k2.xyz - .5) * vec3(.38, .3, .38) * near);
  float bed = noise(vec2(vL.y * .62 + n1 * 2.4, 3.)), base = h - (2.2 + uHigh * .03 + (n2 - .5) * 3.4 + (k2.x - .5) * 1.1); base = 1. - smoothstep(-.06 - px, .06 + px, base); vec3 stone = mix(ROCK * mix(.86, 1.12, k.y), BASALT * mix(.88, 1.18, k.z), base); stone *= mix(1., .84, smoothstep(.60, .66, bed) * (1. - base)); stone *= 1. - .24 * smoothstep(.07, .0, k.w + .09 * noise(vL.xz * .5 + vL.y * .7)) * near * smoothstep(-.1, .5, dot(N, uKeyDir)); // cracks show where the light rakes over them
  // green: meadow on the backs, forest in the folds
  float hollow = vM.x + (rough - .5) * .5, wood = smoothstep(.44, .50, hollow + .16 * (1. - up) * 2. - .05), far = smoothstep(260., 620., dist); vec2 t, t2; vec3 w1 = crown(vL / vec3(5., 4., 5.), t), w2 = crown(vL / vec3(2.4, 2., 2.4) + 9., t2);
  vec3 tuft = w1 * vec3(1.25, .8, 1.25) + w2 * .5; vec3 G = normalize(N + tuft * wood * mix(1., .45, far) + vec3(n2 - .5, 0., n1 - .5) * .35 * (1. - wood));
  vec3 meadow = mix(GREEN * vec3(1.35, 1.16, 1.0), GREEN * vec3(1.9, 1.42, 1.05), smoothstep(.46, .52, n1 * .5 + n2 * .5)), forest = GREEN * mix(vec3(.62, .70, .66), vec3(.86, .88, .74), step(.5, t.x)); vec3 plant = mix(meadow, forest, wood); plant *= mix(1., mix(.58, 1.14, smoothstep(.0, .55, t.y + .5 * t2.y - .12)) * mix(.86, 1.06, step(.5, t2.x)), wood * (1. - far * .7)); // it is dark between two crowns, and no crown is round
  float grown = smoothstep(.60, .66, up + (rough - .5) * .34 + .10 * vM.z) * smoothstep(.03, .10, vM.z) * smoothstep(2.4, 3.6, h + (n2 - .5) * 2.); { float e = fwidth(grown) * .7 + .06; grown = smoothstep(.5 - e, .5 + e, grown); }
  vec3 a = mix(stone, plant, grown), n = normalize(mix(R, G, grown)); float open = mix(.80 + .24 * n.y, .72 + .34 * up - .22 * wood, grown);
  vec3 sand = SAND * mix(1., .90, smoothstep(.45, .6, n2)); a = mix(a, sand, sandy); n = normalize(mix(n, N, sandy)); open = mix(open, 1.02, sandy);
  // the water's edge on sand: a sheet of water that runs up and slides back, and behind it wet sand that dries from above, its border never a line
  vec4 run = vec4(0., 9., 0., 0.); vec2 here = vP.xz + uOrigin; float sheet = 0., damp = 0., slope = max(length(N.xz) / max(N.y, .3), .05), ph = fwidth(h), pm; vec2 dx = dFdx(vP.xz), dy = dFdy(vP.xz); pm = max(ph / slope, .6 * max(length(dx), length(dy)));
  if (sandy > .01 && h < 2.2) {
    run = swash(here, vTide.z); float stands = max(vTide.x * .85, 0.), more = 1. + .8 * vTide.w; run.x = run.x * more + stands; run.z = run.z * more + stands * .5 + .25 * vTide.w;
    sheet = smoothstep(-.3 * ph, .010 + .7 * ph, run.x - h); damp = smoothstep(.11 + ph, -.06 - ph, h - run.z - .10 * (n1 - .4) - .07 * (noise(here * .6) - .5) - .04 * (noise(here * 2.3) - .5));
  }
  // on rock: wet as high as the swell climbs, and a line of salt above it, broken
  float wet = mix(smoothstep(.05 + px, -.05 - px, h - 1.35 - .8 * n1), max(sheet, damp), sandy), crust = noise(vec2(vM.w * uGround.z * .55, h * 2.6)), salt = smoothstep(.42, .0, abs(h - 1.75 - .8 * n1 - .7 * n2)) * smoothstep(.46, .78, crust * .62 + noise(vec2(vM.w * uGround.z * 1.7, h * 7.)) * .42) * (1. - sandy) * (1. - grown);
  a = mix(a, mix(a * .36, a * vec3(.50, .47, .50), sandy), wet); a = mix(a, vec3(.60, .56, .50), salt * .42);
  vec3 c = lit(a, n, open, mix(.16, .06 + far * .05, max(grown, sandy)));
  // light that comes back from the water at its foot, and a rim where the light stands behind
  c += a * uFace * .55 * exp(-max(h, 0.) / 7.) * (1. - up) * (1. - wet * .5); float edge = 1. - sat(dot(N, V)), behind = smoothstep(.1, .95, dot(-V, normalize(uKeyDir * vec3(1., .4, 1.)))); c += (a * .7 + .06) * uKey.rgb * uKey.a * behind * smoothstep(.55, .95, edge) * mix(.55, 1.15, grown) * smoothstep(-.35, .25, dot(N, uKeyDir));
  c = mix(c, uShallowTint * mix(1., .3, uNight), (1. - exp(-max(run.x - h, 0.) * ${shore.damp.clear.toFixed(1)})) * sheet * sandy * ${shore.damp.film.toFixed(2)});
  float gloss = mix(pow(1. - sat(dot(n, V)), 3.) * wet * .35, (.03 + ${shore.damp.shine.toFixed(2)} * pow(1. - sat(dot(N, V)), 3.6)) * max(sheet, damp * (.35 + .65 * run.w)), sandy); vec3 mirror = reflect(-V, mix(n, N + vec3(noise(here * 1.3 + uT * .4) - .5, 0., noise(here * 1.3 + 50. - uT * .4) - .5) * .06 * sheet, sandy)); mirror.y = mix(abs(mirror.y) + .04, ${SKYLINE} * length(mirror.xz), sandy); vec3 glass = skyAt(normalize(mirror), 3.); if (sandy > .01) glass = mix(glass, lit(SAND * .8, vec3(0., 1., 0.), 1., .1), .42 * sandy * smoothstep(0., .5, dot(normalize(V.xz), N.xz / max(length(N.xz), .01)))); /* seen from the sea it shows the warm beach behind it as well */ c = mix(c, glass, gloss);
  c += a * warm(vP, N) * mix(1., 1.3, sandy);
  if (h < max(vTide.y, vTide.x) + .8) { vec4 w = white(sandy > .5 ? here : N.y > .68 ? vL.xz : vec2(vM.w * uGround.z, h * 1.2), h, px, pm, N, slope, sandy, run, dx, dy); c = mix(c, w.rgb, w.a); }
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
    } else if (kind == 4) { vec2 t; vec3 q = normalize(n + crown(vL * .9, t) * vec3(.8, .4, .8)); c = lit(a * mix(.8, 1.12, step(.5, t.x)), q, .62 + .42 * vM.y, .06); float edge = 1. - sat(dot(n, V)); c += a * uKey.rgb * uKey.a * smoothstep(.1, .95, dot(-V, uKeyDir)) * smoothstep(.5, .95, edge) * .9; }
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
