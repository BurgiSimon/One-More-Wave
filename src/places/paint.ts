// How solid things are painted: clean areas of colour with an edge between them,
// like a silkscreen. Rock in chiselled planes, basalt, wet black and a line of
// salt at the water, meadow and forest in three greens, sand; and the painted
// things people have put there. Light and haze on solids: art bible, section 4.

import { DoubleSide, type ShaderMaterial } from 'three';
import data from '../../data/places.json' with { type: 'json' };
import shore from '../../data/shore.json' with { type: 'json' };
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared, Uniforms } from '../gfx/shared.ts';
import { DOWN, SWASH, UP } from '../sea/runup.ts';
import { SHADE } from './shade.ts';
import { TIDES } from './tide.ts';
import { TONE } from '../gfx/tone.ts';
import { TURF } from './turf.ts';

const { planes: P, turf: T, drift: D } = data, num = (n: number): string => n.toFixed(4), list = (v: readonly number[]): string => `vec${v.length}(${v.map(num).join(', ')})`;

const VERTEX = (floats: boolean): string => /* glsl */ `
in vec4 aPaint, aMore; out vec3 vP, vL, vN; out vec4 vC, vM, vTide; // vTide: height of the water here, and of the wash that has just climbed; lines of swell that have passed; how much the sea works here
uniform float uGale;
${floats ? /* glsl */ `in vec4 aAt, aTurn; in vec4 aLong; // place and size; attitude; stretched along (x, z), the water beside it, its own number
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }` : /* glsl */ `uniform vec4 uTide[${TIDES}]; uniform vec4 uAshore; uniform vec3 uGround; // where she sits (x, z), how near, how far; sand goes down, green comes up, metres between two places of the shore`}
void main() {
  vec3 p = position, n = normal; vC = aPaint; vM = aMore; vTide = vec4(0.);
  ${floats ? /* glsl */ `vec3 q = p * aAt.w; q.xz += aLong.xy * clamp(p.x * aLong.x + p.z * aLong.y > 0. ? 1. : -1., -1., 1.) * smoothstep(0., .35, abs(dot(p.xz, normalize(aLong.xy + 1e-5)))); vL = q + vec3(aLong.w * 17., 0., aLong.w * 29.); vTide = vec4(aLong.zz, 0., 0.); p = turned(aTurn, q); n = turned(aTurn, n); vec4 w = vec4(p + aAt.xyz, 1.);` : /* glsl */ `
  if (aPaint.w < .5 || abs(aPaint.w - 10.) < .5 && aMore.w > 0.) { int k = int(aMore.w); vTide = mix(uTide[k], uTide[min(k + 1, ${TIDES - 1})], fract(aMore.w)); }
  bool leaf = abs(aPaint.w - 2.) < .5, wood = abs(aPaint.w - 6.) < .5, cloth = abs(aPaint.w - 9.) < .5; float bends = leaf || wood || cloth ? aMore.w : 0.; // palms: the trunk gives way slowly, the leaves flutter; cloth swings on its line
  if (bends > 0.) { float ph = aMore.z; vec2 gust = vec2(.35, 1.) * (sin(uT * .9 + ph) * .55 + sin(uT * 2.3 + ph * 2.7) * .22 + .5); p.xz += gust * bends * uGale; if (leaf) { float f = aMore.x * aMore.x * uGale; p.y += (sin(uT * 3.1 + ph * 5. + aMore.x * 2.) * .20 + sin(uT * 1.7 + ph * 9.) * .16) * f; } }
  if (wood || leaf) p += n * clamp(distance((modelMatrix * vec4(p, 1.)).xyz, uEye) * .0005 - .1, 0., .35) * (wood ? 1. : 1.6 * aMore.x); // a far trunk stays a line, a far crown a tuft
  if (abs(aPaint.w - 4.) < .5) { vec3 c = (modelMatrix * vec4(p, 1.)).xyz, f = normalize(uEye - c), a = normalize(vec3(f.z, 0., -f.x)); vec4 w = vec4(c + (a * n.x * 1.32 + cross(f, a) * (n.y > 0. ? 1.18 : -1.5)) * aMore.y, 1.); vL = p; vN = c; vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; return; } // a bush: its card turns to the eye
  vL = p; if (uAshore.w > 0.) { float r = distance(p.xz, uAshore.xy); p.y += aPaint.w < .5 ? mix(uGround.y, -uGround.x, smoothstep(.35, .65, aMore.y)) * smoothstep(uAshore.w, uAshore.z, r) * step(-1.5, p.y) : 0.; }
  vec4 w = modelMatrix * vec4(p, 1.);`}
  vP = w.xyz; vN = n; gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** How high over the horizon wet sand looks for the sky it mirrors: into the pale band there and never into the blue above, or it is spilt paint. */
const SKYLINE = shore.damp.skyline.toFixed(4);
const FRAGMENT = SKY_READ + /* glsl */ `
in vec3 vP, vL, vN; in vec4 vC, vM, vTide;
uniform vec4 uBlaze; uniform float uLamp, uGone, uHigh; uniform vec3 uGround; // fire: place, strength; height of the sun, degrees; lamps, 0..1; 0 here .. 1 over the horizon; how high the island is
uniform vec4 uPath; uniform vec2 uInland; // the path from the fire to a hut: along the water, inland, and the same at its end; the way inland
const vec3 ROCK = vec3(.270, .198, .156), BASALT = vec3(.105, .109, .133), GREEN = vec3(.112, .212, .068);
// Hash without Sine, Copyright (c) 2014 David Hoskins, MIT, shadertoy.com/view/4djSRW (three-dimensional)
vec3 hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
/** Planes of split rock: which piece of stone this is, as three chances, and how near its edge. */
vec4 piece(vec3 p) { vec3 b = floor(p - .5); float d1 = 9., d2 = 9.; vec3 who = vec3(0.); for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = hash3(c + 7.), q = c + .5 + (h - .5) * .72 - p; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; who = h; } else d2 = min(d2, d); } return vec4(who, sqrt(d2) - sqrt(d1)); }
/** Crowns of trees: the way from the middle of the nearest crown; its chance, and 0 at its rim. */
vec3 crown(vec3 p, out vec2 how) { vec3 b = floor(p - .5), way = vec3(0.); float d1 = 9., d2 = 9.; for (int i = 0; i < 8; i++) { vec3 c = b + vec3(i & 1, (i >> 1) & 1, (i >> 2) & 1), h = hash3(c + 3.), q = p - c - .5 - (h - .5) * .8; float d = dot(q, q); if (d < d1) { d2 = d1; d1 = d; way = q; how.x = h.x; } else d2 = min(d2, d); } how.y = sqrt(d2) - sqrt(d1); return way; }
float gSun = 1.; // how much of the light of sun and moon gets here past what stands before it
float gThere = 1.; // how much of this point of the picture is filled: threads of a net are thinner than one from some distance on
/** Threads that lie at every whole x, a fifth of the way to the next broad: how much of a strip of width w at x they fill. */
float strands(float x, float w) { vec2 e = vec2(x + w * .5, x - w * .5), n = floor(e + .5), i = n * .2 + clamp(e - n, -.1, .1); return (i.x - i.y) / w; }
/** The light on a solid, art bible 4: three steps with soft edges. open: how much of the sky it sees. */
vec3 lit(vec3 a, vec3 n, float open, float soft) { float l = dot(n, uKeyDir); soft = clamp(fwidth(l) * 1.4, soft * .5, soft); float t = (.35 * smoothstep(-soft, soft, l) + .40 * smoothstep(.4 - soft, .4 + soft, l)) * gSun; return a * (.7 * uAmbient * open + uKey.rgb * uKey.a * t); }
vec3 warm(vec3 p, vec3 n) { vec3 l = uBlaze.xyz - p; float d = length(l); return vec3(1., .36, .09) * uBlaze.w * sat(dot(n, l / d) * 1.3 + .45) / (1. + d * d * .045); }

${SWASH}
/** When the light is low everything would take its one colour: sand, hill, rock and what people built each keep their light and shade and take back a share of their own hue (art bible 4). */
${TONE}/** While the sun stands over a few degrees the side it shines on keeps its gold: only the other side goes cool. */
vec3 lee(vec3 c, vec3 hue, float gain, float gainNight, float low, float sunny) { float gold = ${num(P.gold)} * sunny * smoothstep(${num(P.goldFrom[0]!)}, ${num(P.goldFrom[1]!)}, uUp), k = low * (1. - gold) * mix(${num(P.share[0]!)}, ${num(P.share[1]!)}, uNight); return mix(c, dot(c, vec3(.2126, .7152, .0722)) * hue, k) * mix(1., mix(mix(gain, ${num(P.gainGold)}, gold), gainNight, uNight), low); }
${TURF}${SHADE}
/** Feet have gone this way: small hollows left and right of the middle of the path, and all round the fire. 0..1, only near by. */
float treads(float u, float v, float off) { float s = v / .62, k = floor(s), foot = mod(k, 2.) * 2. - 1.; vec2 d = vec2(off - foot * .17 - .10 * (hash(vec2(k, 4.)) - .5), (fract(s) - .5) * .62) / vec2(.085, .17); float r = dot(d, d); vec2 q = vec2(u, v) * 1.25, c = floor(q); float turn = hash(c + 5.) * 3.14; vec2 e = fract(q) - .5 - (vec2(hash(c), hash(c + 7.)) - .5) * .7; e = vec2(e.x * cos(turn) + e.y * sin(turn), e.y * cos(turn) - e.x * sin(turn)) / vec2(.10, .20); return max(smoothstep(1.3, .6, r), smoothstep(1.3, .6, dot(e, e)) * step(.5 + .12 * distance(vec2(u, v), uPath.xy), hash(c + 3.) + .25)); }

/** A net of foam as a covering, 0..1, for the parts of it above cut: a thread thinner than one point of the picture is drawn one point wide and as much fainter, so that it fades and never breaks into dots. dx, dy: metres of p from one point to the next. */
float threads(vec2 p, float cut, vec2 dx, vec2 dy) {
  p += .35 * vec2(noise(p * 1.3), noise(p * 1.3 + 40.)); float o = 0.;
  for (int i = 0; i < 2; i++) { float k = i == 0 ? 2.1 : 4.3, high = i == 0 ? 1. : .8; vec3 n = noised(p * k + float(i) * 13.); float w0 = (high - cut) / 8., w1 = w0 - .05, px = .9 * k * (abs(dot(n.yz, dx)) + abs(dot(n.yz, dy))) + 1e-4; if (w0 <= 0.) continue; o = max(o, smoothstep(w0 + px, w1 - px, abs(n.x - .5)) * min(1., (w0 + max(w1, 0.)) / px)); }
  return o;
}
/** White water on the ground, h metres high: rgb and how much of it. On rock one line that is never even, over it what has climbed and drains, torn at its upper edge, from some 50 m on an even pale line; q goes up a wall as well as along it. On sand (sandy 1) the torn rim of the sheet that runs up and the threads behind it: run is what swash() says, px metres of height and pm metres of sand in one point of the picture, dx and dy the way over the ground from one point to the next; from far away it is one calm line, never dashes. */
vec4 white(vec2 q, float h, float px, float pm, vec3 N, float slope, float sandy, vec4 run, vec2 dx, vec2 dy) { // (one of two patterns, never a mixture: between coordinates that far apart it would be hatched)
  float slow = noise(q * .19 + 7.), mid = noise(q * 1.3 + vec2(0., uT * .3)), calm1 = smoothstep(.040, .075, px) * (1. - sandy), fine = mix(noise(q * 4.3 - vec2(uT * .2, 0.)), .5, calm1), rise = vTide.y - vTide.x, on = 0.;
  float near1 = smoothstep(.018, .006, px) * (1. - sandy), grit = near1 > 0. ? (noise(q * 13. - vec2(uT * .1, 0.)) - .5) * near1 : 0., high1 = smoothstep(.10, .45, rise); // from 14 m on nearer one finer step of the tear and edges as clear as those of the foam on the water: else it looks out of focus
  if (sandy < .99) {
    float thick = (.03 + .34 * slow * slow + .20 * (mid - .3)) * (.55 + .9 * smoothstep(.1, .8, rise)) + px, solid = smoothstep(.05 + px - .04 * near1, -.05 + .04 * near1, h - vTide.x - thick - .06 * (fine - .5) - .06 * grit), up = (h - vTide.x - thick) / max(rise, .1);
    float torn = smoothstep(-.04 - px + .14 * near1, .30 + px * 2.5 - .16 * near1, mid * .72 + fine * .34 + grit * .32 - .14 - .74 * up - near1 * (1. - high1)), line1 = smoothstep(1.1, .1, up); // it hangs together below and is torn above: single threads are scribble on dark rock
    on = max(solid, mix(high1, 1., near1) * mix(torn * .92, .60 * line1, calm1) * step(0., 1.2 - up)); // from some 50 m on an even pale line, never dots
  }
  if (sandy > .01) {
    float young = smoothstep(${(UP + DOWN).toFixed(1)}, 1.2, run.y), behind = (run.x - h) / slope + .35 * (fine - .5), rim = (.09 + .42 * young * mid + .10 * slow) * (1. + .7 * min(pm, 1.5)), w = max(1.7 * pm, .05), edge = sat((min(behind + w * .5, rim) - max(behind - w * .5, 0.)) / w) * mix(.55, 1., young);
    float lace = threads(q * .8, .22 + .75 * smoothstep(.1, 2.2 + 1.6 * young, behind) - .22 * young, dx * .8, dy * .8) * smoothstep(0., .1 + w, behind) * (.30 + .60 * young), calm = .50 * young * (.75 + .5 * mid) * exp(-max(behind, 0.) / 1.4) * smoothstep(-.5 * w, .5 * w, behind), left = smoothstep(.016, .002, abs(h - run.z + .012 * (fine - .5))) * smoothstep(.46, .62, noise(q * 3.1)) * .45 * run.w * smoothstep(0., -.05, behind) * smoothstep(.12, .04, pm);
    on = mix(on, max(max(edge, mix(lace, calm, smoothstep(.05, .30, pm))), left), sandy);
  }
  vec3 fn = normalize(mix(N, vec3(0., 1., 0.), .75 * sandy) + vec3(mid - .5, .35, fine - .5) * .9); float light = sat(dot(fn, uKeyDir) * .5 + .5), lump = mid * .55 + fine * .45 + grit * .45;
  vec3 foam = mix(mix(uFoamShade, uFoamTint, .20), uFoamTint, smoothstep(.30, .95, light * .75 + (lump - .5) * .9)) * mix(vec3(1.), vec3(.40, .48, .58), uNight); return vec4(foam + warm(vP, fn) * .5, on * .94);
}
/** The ground: what grows and lies here, and its light. */
vec3 ground(vec3 V, float dist) {
  vec3 N = normalize(vN), F = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(F, N) < 0.) F = -F; float h = vL.y, up = N.y, px = dist * .0013, wide = clamp(uHigh * .11, 2.2, 6.);
  float n1 = noise(vL.xz * .11 + 3.), n2 = noise(vL.xz * .37 + vL.y * .2 + 11.), rough = n1 * .6 + n2 * .4;
  // sand lies where the land is no higher than the slope of the beach: it drifts against the rock at both ends and runs out there toward the water, and stones look out of it; inland it ends in the torn edge of the grass
  float n0 = noise(vL.xz * .034 + 21.), strip = min(vC.z, 1.), cay = step(1.5, vC.z), inland = mix(vC.y, h * 12., cay), over = (h - vC.y / 12.) * (1. - cay), off = 99., dent = 0., rim = 0., sky = 1.; gSun = 1.;
  float drift = min(max(mix(${num(D.least)}, ${num(D.most)}, n1) + (n2 - .5) * .7, .5) - ${num(D.taper)} * smoothstep(.95, .12, strip + (n2 - .5) * .22) - over, (strip - .13 + (rough - .5) * .2) * 6.), sandy, turf = 0.; { float e = fwidth(drift) * .7 + .03; sandy = smoothstep(-e, e, drift); }
  if (strip > .01) {
    turf = turfAt(vL.xz, vC.x, inland); off = pathAt(uPath, vC.x, vC.y); float cut = 14. * smoothstep(${num(T.pathWide * 1.5)}, ${num(T.pathWide * 0.6)}, off), near_ = smoothstep(70., 25., dist); turf -= cut; turf += (noise(vL.xz * 5.3) - .5) * ${num(T.blades)} * near_;
    vec2 to = normalize(uKeyDir.xz + 1e-5) * min(${num(T.stands)} * length(uKeyDir.xz) / max(uKeyDir.y, .07), 1.7); float next = turfAt(vL.xz + to, vC.x, inland + dot(to, uInland)) - cut, e = max(fwidth(turf) * .7, .04), grass = smoothstep(-e, e, turf);
    vec2 shade = shadeAt(vL, px * 2.5, smoothstep(${num(data.shade.wall[0]!)}, ${num(data.shade.wall[1]!)}, up)); gSun = shade.x * mix(1. - .85 * smoothstep(-e, e, next) * (1. - cay * .3) * sandy, 1., grass); sky = shade.y; rim = grass * (smoothstep(.1, -.2, next) - .8 * smoothstep(1.1, .2, turf) * step(turf, next)); sandy *= 1. - grass; turf = grass * strip * smoothstep(.56, .66, up); if (dist < 60.) dent = treads(vC.x, vC.y, off) * smoothstep(60., 25., dist);
  }
  // rock: tall slabs, each looking its own way, and beds of harder stone lying level
  vec3 slab = vL / vec3(wide, wide * 3.4, wide) + vec3(vL.y * .05, 0., vL.y * -.03) + vec3(n2 - .5, n1 - .5, .5 - n2) * .22; vec4 k = piece(slab), k2 = piece(slab * vec3(2.6, 4.1, 2.6) + 5.); float near = smoothstep(460., 140., dist); vec3 R = normalize(mix(N, F, .35) + (k.xyz - .5) * vec3(.46, .26, .46) + (k2.xyz - .5) * vec3(.27, .22, .27) * near);
  float bed = noise(vec2(vL.y * .62 + n1 * 2.4, 3.)), base = h - (2.2 + uHigh * .03 + (n2 - .5) * 3.4 + (k2.x - .5) * 1.1); base = 1. - smoothstep(-.06 - px, .06 + px, base); vec3 stone = mix(ROCK * mix(.86, 1.12, k.y), BASALT * mix(.88, 1.18, k.z), base); stone *= mix(1., .84, smoothstep(.60, .66, bed) * (1. - base)); stone *= 1. - .24 * smoothstep(.07, .0, k.w + .09 * noise(vL.xz * .5 + vL.y * .7)) * near * smoothstep(-.1, .5, dot(N, uKeyDir)); // cracks show where the light rakes over them
  // green: meadow on the backs, forest in the folds; none at the two ends of a beach, where it would be a dark smooth patch beside bushes with leaves
  float ends = smoothstep(46., 28., abs(vC.x)) * smoothstep(64., 44., vC.y) * step(.01, abs(vC.x) + abs(vC.y)), hollow = vM.x + (n0 - .5) * .55 + (n1 - .5) * .22 + (n2 - .5) * .05, wood = smoothstep(.455, .485, hollow + .16 * (1. - up) * 2. - .05) * (1. - turf) * (1. - ends), far = smoothstep(260., 620., dist); vec2 t, t2; vec3 w1 = crown(vL / vec3(6.4, 5., 6.4), t), w2 = crown(vL / vec3(3., 2.4, 3.) + 9., t2);
  vec3 tuft = w1 * vec3(1.1, .8, 1.1) + w2 * .3; vec3 G = normalize(N + tuft * wood * mix(.9, .30, smoothstep(80., 300., dist)) + vec3(n2 - .5, 0., n1 - .5) * .35 * (1. - wood));
  vec3 meadow = mix(GREEN * vec3(1.35, 1.16, 1.0), GREEN * vec3(1.9, 1.42, 1.05), smoothstep(.47, .51, n0 * .55 + n1 * .37 + n2 * .08)), forest = GREEN * mix(vec3(.60, .70, .68), vec3(.90, .92, .74), smoothstep(.47, .52, noise(vL.xz * .05 + 47.) * .8 + t.x * .2)); vec3 plant = mix(meadow, forest, wood); plant *= mix(1., mix(.62, 1.08, smoothstep(.0, .42, t.y + .5 * t2.y - .10)), wood * (1. - far * .7)); plant = mix(plant, GREEN * mix(vec3(1.75, 1.25, 1.1), vec3(2.35, 1.55, 1.2), smoothstep(.46, .52, n2 * .4 + n1 * .6)) * (1. + .30 * rim), turf); // it is dark between two crowns, and no crown is round; the grass behind the beach is dry
  float grown = smoothstep(.60, .66, min(up, F.y + .10 + ends * .4) - .14 * smoothstep(90., 60., abs(vC.x)) * smoothstep(70., 50., vC.y) * step(.01, abs(vC.x) + abs(vC.y)) * smoothstep(7., 11., h) - .30 * ends * smoothstep(.72, .58, up) + (rough - .5) * mix(.20, .34, smoothstep(.55, .8, F.y)) + .10 * vM.z) * smoothstep(.03, .10, vM.z) * smoothstep(2.4, 3.6, h + (n2 - .5) * 2.); { float e = fwidth(grown) * .7 + .06; grown = max(smoothstep(.5 - e, .5 + e, grown), turf); }
  vec3 a = mix(stone, plant, grown), n = normalize(mix(R, G, grown)); float open = mix(.80 + .24 * n.y, .72 + .34 * up - .22 * wood, grown);
  float worn = smoothstep(${num(T.pathWide * 1.3)}, ${num(T.pathWide * 0.7)}, off + (n2 - .5) * .5); vec3 sand = SAND * mix(1., .92, smoothstep(.49, .53, n1 * .6 + n2 * .4)) * (1. - .09 * worn) * (1. - .30 * dent); a = mix(a, sand, sandy); open = mix(open, 1.02, sandy) * sky;
  float dune = min(uKeyDir.y * 4., 1.); n = normalize(mix(n, normalize(vec3(N.x * .35 + ((n2 - .5) * .16 + (n0 - .5) * .2) * dune, 1., N.z * .35 + (n1 - .5) * .3 * dune)), sandy)); // low dunes, not the corners of the mesh; flatter for a sun on the horizon, or they lie on the sand as dark spots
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
  c += a * uFace * .55 * exp(-max(h, 0.) / 7.) * (1. - up) * (1. - wet * .5); float edge = 1. - sat(dot(N, V)), behind = smoothstep(.1, .95, dot(-V, normalize(uKeyDir * vec3(1., .4, 1.)))); c += (a * .7 + .06) * uKey.rgb * uKey.a * behind * smoothstep(.55, .95, edge) * mix(.55, 1.15, grown) * smoothstep(-.35, .25, dot(N, uKeyDir)) * gSun;
  { float sunny = smoothstep(-.05, .3, dot(n, uKeyDir)) * gSun; vec3 hill = mix(lee(c, ${list(P.rock)}, ${num(P.gain[2]!)}, ${num(P.gainNight[2]!)}, low(${num(P.lowRock[0]!)}, ${num(P.lowRock[1]!)}), sunny), lee(c, ${list(P.green)}, ${num(P.gain[1]!)}, ${num(P.gainNight[1]!)}, low(${num(P.low[0]!)}, ${num(P.low[1]!)}), sunny), grown); c = mix(hill, dusk(c), sandy); }
  c = mix(c, uShallowTint * mix(1., .3, uNight), (1. - exp(-max(run.x - h, 0.) * ${shore.damp.clear.toFixed(1)})) * sheet * sandy * ${shore.damp.film.toFixed(2)});
  float gloss = mix(pow(1. - sat(dot(n, V)), 3.) * wet * .35, (.03 + ${shore.damp.shine.toFixed(2)} * pow(1. - sat(dot(N, V)), 3.6)) * max(sheet, damp * (.35 + .65 * run.w)), sandy); vec3 mirror = reflect(-V, mix(n, N + vec3(noise(here * 1.3 + uT * .4) - .5, 0., noise(here * 1.3 + 50. - uT * .4) - .5) * .06 * sheet, sandy)); mirror.y = mix(abs(mirror.y) + .04, ${SKYLINE} * length(mirror.xz), sandy); vec3 glass = skyAt(normalize(mirror), 3.); if (sandy > .01) glass = mix(glass, lit(SAND * .8, vec3(0., 1., 0.), 1., .1), .42 * sandy * smoothstep(0., .5, dot(normalize(V.xz), N.xz / max(length(N.xz), .01)))); /* seen from the sea it shows the warm beach behind it as well */ c = mix(c, glass, gloss);
  c += a * warm(vP, N) * mix(1., 1.3, sandy);
  if (h < max(vTide.y, vTide.x) + .8) { vec4 w = white(sandy > .5 ? here : N.y > .68 ? vL.xz : vec2(vM.w * uGround.z, h * 1.2), h, px, pm, N, slope, sandy, run, dx, dy); c = mix(c, w.rgb, w.a); }
  return c;
}
/** One clump of a bush: where its middle is and how big it is, in sizes of the bush. */
vec4 clump(int i, float who) { float f = float(i), h = hash(vec2(f * 7. + 3., who)), k = hash(vec2(f * 5. + 11., who + 9.)), a = who + f * 1.047 + h * .8; return i == 0 ? vec4(0., .12, 0., .72) : vec4(cos(a) * .62, -.22 + .55 * k, sin(a) * .62, .40 + .20 * h); }
/** The middle of a bush goes down into the ground, the clumps round it end in a curve. */
float foot(vec4 s) { return s.w > .7 ? .36 : .72; }
/** A bush on its card. The clumps nearest to the eye are found first; the rim of each has lobes and notches of leaf, and through a notch one sees the clump behind it or past the bush. Then three tones, and every border between two of them runs along dabs of leaf. */
vec3 bush(vec3 V, float dist, out float sunny) {
  float r = vM.y, who = floor(vM.z + .5), z1 = -9., z2 = -9., near = smoothstep(.42, .16, dist * .0013); vec3 o = (vP - vN) / r, w = V; float up = o.y + ${num(data.groves.up)} - clamp(dot(vC.xy, o.xz), -.9, .9); /* height over the ground */ vec4 s1 = vec4(0.), s2 = vec4(0.); vec2 t;
  for (int i = 0; i < 7; i++) { vec4 s = clump(i, who); vec3 q = o - s.xyz; q -= V * dot(q, V); q.y *= q.y < 0. ? foot(s) : 1.; float d = s.w * s.w - dot(q, q); if (d < 0.) continue; float z = dot(s.xyz, V) + sqrt(d); if (z > z1) { z2 = z1; s2 = s1; z1 = z; s1 = s; } else if (z > z2) { z2 = z; s2 = s; } }
  vec3 out_ = o - V * dot(o, V); bool found = false, core = length(out_ - vec3(0., .1, 0.)) < .62; for (int k = 0; k < 2 && z1 > -8.; k++) {
    vec3 q = o - s1.xyz; q -= V * dot(q, V); q.y *= q.y < 0. ? foot(s1) : 1.; float d = length(q) / s1.w; w = q / s1.w + V * sqrt(max(1. - d * d, 0.));
    if (d < .72 || up < .24 || (core && z2 < -8.) || d < 1. - .28 * smoothstep(.22, .62, length(crown(normalize(q) * s1.w * r * 1.5 + s1.xyz * 9. + who, t)))) { found = true; break; } z1 = z2; s1 = s2; z2 = -9.;
  }
  if (!found || vC.z > .5 && up < .22 * noise(vec2(dot(o, vec3(V.z, 0., -V.x)) * r * 2.1, who)) - .03) discard;
  vec3 at = (w * s1.w + s1.xyz) * r; float dab = (.45 - length(crown(at * 1.55 + who, t))) * near, fine = (.45 - length(crown(at * 3.4 + who + 5., t))) * near, l = dot(normalize(w + o * .4), normalize(uKeyDir + vec3(0., .55, 0.))) - .06 + dab * .8 + fine * .5 - .8 * smoothstep(.26, .0, z1 - z2) - .6 * smoothstep(.55, -.1, up);
  vec3 a = GREEN * mix(vec3(.66, .74, .72), vec3(1.16, 1.06, .86), smoothstep(.3, .7, vM.x)) * mix(.82, 1.12, smoothstep(-.02, .06, dab * .7 + fine)); float e = fwidth(l) * .5 + .02, one = smoothstep(-e, e, l), two = smoothstep(.45 - e, .45 + e, l); sunny = one;
  vec3 c = mix(a, a * vec3(1.35, 1.2, .95), two) * (.7 * uAmbient * (.42 + .30 * one + .22 * sat(up)) + uKey.rgb * uKey.a * (.35 * one + .40 * two));
  float edge = 1. - sat(dot(w, V)); return c + a * uKey.rgb * uKey.a * smoothstep(.1, .95, dot(-V, uKeyDir)) * smoothstep(.45, .9, edge + dab) * .7;
}
void main() {
  vec3 to = uEye - vP; float dist = length(to); vec3 V = to / dist, c; int kind = int(vC.w + .5);
  if (kind == 0) c = ground(V, dist);
  else {
    vec3 a = vC.rgb, n = normalize(vN); if (dot(n, V) < 0.) n = -n;
    if (kind == 2) { // a palm leaf: cut into fingers near by, light comes through it
      float across = abs(vM.y), cut = smoothstep(110., 45., dist); if (cut > .01 && across > .22 && fract(vM.x * 13. + across * 1.1) < .42 * cut * smoothstep(.2, .7, across) + .1 * cut) discard;
      vec3 k = normalize(vN); float through = smoothstep(-.1, .9, dot(-V, uKeyDir)) * smoothstep(-.6, .3, -dot(n, uKeyDir)); c = lit(a, n, .85, .1) + a * vec3(1.5, 1.3, .6) * uKey.rgb * uKey.a * .5 * through;
    } else if (kind == 4) {
      float sunny; c = bush(V, dist, sunny); c = lee(c, ${list(P.green)}, ${num(P.gain[1]!)}, ${num(P.gainNight[1]!)}, low(${num(P.low[0]!)}, ${num(P.low[1]!)}), sunny);
    } else {
      gSun = 1.; float open = .84 + .2 * n.y;
      if (kind == 7) { // boards side by side, and the shadow of the roof on them, as deep as the sun is high
        float close = smoothstep(110., 30., dist), b = vM.x / .38, id = floor(b); a *= mix(1., (.86 + .28 * hash(vec2(id, 3.))) * (1. - .45 * smoothstep(.40, .47, abs(fract(b) - .5))), close); float drop = vM.z * max(uKeyDir.y, .07) / max(dot(uKeyDir, n), .05), e = fwidth(vM.y) + .02; gSun = smoothstep(-e, e, vM.y - drop); open *= mix(.62, 1., smoothstep(.0, 1.5, vM.y));
      } else if (kind == 8) { // grass in courses: each begins dark under the one above it; the eaves are torn
        if (vM.z < .30 * noise(vec2(vM.x * 4.3, 3.)) + .12 * noise(vec2(vM.x * 11., 8.)) - .06) discard;
        float close = smoothstep(150., 45., dist), row = vM.y / .66 + .22 * noise(vec2(vM.x * 1.9, floor(vM.y / .66))), id = floor(row); a *= mix(.93, .66 + .42 * smoothstep(0., .45, fract(row)), close) * mix(1., .84 + .32 * noise(vec2(vM.x * 1.3, id * 7.)), close) * mix(1.06, .88, smoothstep(.9, .1, vM.z)); a = mix(a, a * vec3(1.18, 1.22, 1.45), smoothstep(.5, .75, noise(vec2(vM.x * .5, vM.y * .7 + 9.))) * .6);
      } else if (kind == 9 && vM.y > 1.5) { float w = max(dist * .0095, .02); gThere = 1. - (1. - strands(vM.y * 14. + vM.x * 5., w)) * (1. - strands(vM.y * 14. - vM.x * 5., w)); if (gThere < .04) discard; a = mix(a, ${list(data.nets.salt)}, ${num(data.nets.night)} * uNight); } // a net, not a cloth: near by threads, from afar a veil one looks through. By night dark threads are lost before a dark hill: the salt that has dried on them takes what the moon and the fire give
      else if (kind == 11) { float top = smoothstep(-.1, .55, n.y + .3 * (noise(vL.xz * 2.3) - .5)); a *= mix(.55, 1.25, top) * mix(1., .72, smoothstep(.52, .60, noise(vec2(vM.x * 3.1, dot(n, vec3(2., 5., 3.)) + 7.))) * smoothstep(90., 40., dist)); } // old wood: silver above, dark below, cracked along the grain
      else if (kind == 10) a *= mix(.50, 1.22, smoothstep(.05, .85, dot(n, normalize(uKeyDir + vec3(0., .35, 0.))))) * mix(.84, 1.06, smoothstep(.46, .54, noise(vL.xz * .9 + vec2(vL.y * 1.7, vM.x)))) * mix(.78, 1., sat(n.y + .4)) * mix(.42, 1., smoothstep(.55, .75, vL.y + .5 * noise(vL.xz * .7) - (vM.w > 0. ? max(vTide.y, 0.) : 0.)));
      c = lit(a, n, open, .06); float edge = 1. - sat(dot(n, V)); c += (a * .6 + .03) * uKey.rgb * uKey.a * smoothstep(.1, .95, dot(-V, uKeyDir)) * smoothstep(.6, .95, edge) * .6 * gSun;
      if (kind == 9) c += a * uKey.rgb * uKey.a * .45 * smoothstep(-.05, .55, -dot(n, uKeyDir));
    }
    if (kind == 1 && vM.x > .5) c += a * uKey.rgb * uKey.a * .42 * smoothstep(-.05, .55, -dot(n, uKeyDir)); // the sun shines through a sail
    if (kind != 4) c = kind == 10 || kind == 11 ? lee(c, ${list(P.rock)}, ${num(P.gain[2]!)}, ${num(P.gainNight[2]!)}, low(${num(P.lowRock[0]!)}, ${num(P.lowRock[1]!)}), kind == 10 ? smoothstep(-.05, .3, dot(n, uKeyDir)) : 0.) : kind == 2 ? plane(c, ${list(P.green)}, ${num((P.gain[1]! + 1) / 2)}, ${num((P.gainNight[1]! + 1) / 2)}, low(${num(P.low[0]!)}, ${num(P.low[1]!)})) : uCasts > 0 ? plane(c, ${list(P.made)}, ${num(P.gain[3]!)}, ${num(P.gainNight[3]!)}, low(${num(P.low[0]!)}, ${num(P.low[1]!)})) : c;
    if (kind == 3) c = mix(c, vec3(1.35, .62, .17), smoothstep(vM.x + .35, vM.x - .35, uUp)); // somebody lights a lamp
    if (kind == 5) c = mix(c, vec3(1.9, 1.25, .55), uLamp);
    c += a * warm(vP, kind == 4 ? V : n); if (kind == 10 && vM.w > 0. && vL.y < max(vTide.y, vTide.x) + .8) { vec4 w = white(vL.xz + vec2(vL.y, -vL.y) * .8, vL.y, dist * .0013, 1., n, 1., 0., vec4(0.), vec2(0.), vec2(0.)); c = mix(c, w.rgb, w.a); } // the line of white at a rock's foot goes round the stones that lie there
  }
  c = airy(c, to, 900.); { float veil = ${num(P.veil)} * mix(1., ${num(P.veilGold)}, smoothstep(${num(P.goldFrom[0]!)}, ${num(P.goldFrom[1]!)}, uUp)) * smoothstep(${num(P.low[0]!)}, ${num(P.low[1]!)}, uUp) * smoothstep(${num(P.veilFrom[0]!)}, ${num(P.veilFrom[1]!)}, dist) * smoothstep(${num(P.veilTo[1]!)}, ${num(P.veilTo[0]!)}, dist) * (1. - uBelow); c = mix(c, mix(uFar, uAmbient, .4) * .7, veil); } /* what stands behind the beach steps back */ if (uGone > 0.) { vec3 d = -V; c = mix(c, skyAt(normalize(vec3(d.x, max(d.y, .012), d.z)), 1.), uGone); }
  outColor = vec4(c, gThere);
}`;

/** The paint of everything solid. With `floats` it is for many copies, each with its own place and attitude. */
export const solid = (s: Shared, u: Uniforms, floats = false): ShaderMaterial => s.material(VERTEX(floats), FRAGMENT, u, { side: DoubleSide, alphaToCoverage: !floats });
