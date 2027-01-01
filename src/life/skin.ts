// How the animals are drawn: one instanced mesh for each kind, the movement of
// wings and backs in the vertex shader, paint as clean areas of colour like a
// silkscreen. Light and haze on solids: art bible, section 4.

import { DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector2, Vector4, type BufferGeometry, type ShaderMaterial, type ShaderMaterialParameters } from 'three';
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared, Uniforms } from '../gfx/shared.ts';
import type { Moment } from '../game/moment.ts';
import type { Pose } from './pose.ts';
import type { Wing } from './shapes.ts';

const TURN = /* glsl */ `
in vec4 aAt, aTurn, aMove, aWater; in vec3 aLimb; // place and size; attitude; beat, stroke, fold, lift; the water beside it
out vec3 vN, vW, vM, vL; out float vDeep;
vec3 turned(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

/** A flying body. The wing has a shoulder and a wrist: the hand follows the arm late, folds a little on the way up and presses the air on the way down. */
const FLIES = TURN + /* glsl */ `
uniform vec4 uWing, uStroke; uniform vec2 uWrist; // shoulder height, side, reach of wrist, of the tip; glide of arm and hand, beat of arm and hand; wrist along the body, bob
vec2 swing(vec2 v, float a) { return vec2(v.x * cos(a) + v.y * sin(a), v.y * cos(a) - v.x * sin(a)); } // in the plane of the wing, + forward
void main() {
  vec3 p = position, n = normal; float side = sign(aLimb.x), reach = abs(aLimb.x), beat = aMove.x, amp = aMove.y, fold = aMove.z, up = cos(beat), high = sin(beat);
  if (reach > 0.) {
    float hand = smoothstep(-.12, .12, (reach - uWing.z) / uWing.w), far = reach / uWing.w;
    float arm = uStroke.x + aMove.w + amp * uStroke.z * high - fold * .25, bend = uStroke.y - amp * uStroke.w * up * (up > 0. ? 1. : .55) + fold * .1, sweep = amp * .55 * max(up, 0.) + fold * 1.25, open = fold * .5;
    vec2 wrist = vec2(uWrist.x, uWing.z), root = vec2(0., 0.), q = vec2(p.x, reach), w1 = swing(wrist, open), a = swing(q, open), b = w1 + swing(q - wrist, open - sweep);
    float hollow = p.y - uWing.x, la = arm, lb = arm + bend, lean = mix(la, lb, hand);
    vec3 pa = vec3(a.x, sin(la) * a.y + cos(la) * hollow, cos(la) * a.y - sin(la) * hollow), pb = vec3(b.x, sin(la) * w1.y + sin(lb) * (b.y - w1.y) + cos(lb) * hollow, cos(la) * w1.y + cos(lb) * (b.y - w1.y) - sin(lb) * hollow);
    p = mix(pa, pb, hand); float twist = amp * up * .55 * far; p.y += (p.x - .02) * twist; n = vec3(n.x - twist, cos(lean) * n.y + sin(lean) * n.z * side, side * (cos(lean) * n.z * side - sin(lean) * n.y)); p.y += uWing.x; p.z = side * (uWing.y + p.z);
  } else if (aLimb.z > 2.5) p.y += amp * .03 * high; // the tail balances
  p.y -= amp * uWrist.y * high; vM = position; vL = aLimb; vN = turned(aTurn, normalize(n)); vW = turned(aTurn, p * aAt.w) + aAt.xyz; vDeep = -1.; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;

/** A swimming body: the spine bends in one curve from nose to tail, and the skin goes with it. */
const SWIMS = TURN + /* glsl */ `
uniform float uHalf;
float lean(float u) { float w = clamp((.45 - u) / 1.45, 0., 1.), t = clamp((-.15 - u) / .85, 0., 1.); return -aMove.z * .5 * u + aMove.y * w * w * .8 * cos(aMove.x + u * 1.9) - aMove.w * t * (2. - t); }
void main() {
  float u = clamp(position.x / uHalf, -1.06, 1.), h = u / 8.; vec2 s = vec2(0.); for (int i = 0; i < 8; i++) { float a = lean((float(i) + .5) * h); s += vec2(cos(a), sin(a)) * h; }
  float a = lean(u); vec2 x = vec2(cos(a), sin(a)); vec3 p = vec3(s * uHalf + vec2(-x.y, x.x) * position.y, position.z), n = vec3(x * normal.x + vec2(-x.y, x.x) * normal.y, normal.z);
  vM = position; vL = aLimb; vN = turned(aTurn, n); vec3 from = turned(aTurn, p * aAt.w); vW = from + aAt.xyz; vDeep = aWater.z - from.y - (aWater.x * from.x + aWater.y * from.z) / sqrt(max(.05, 1. - dot(aWater.xy, aWater.xy)));
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
  // under water it is seen through the surface: it may stand this far behind it
  if (aWater.w > 0.) { vec3 to = uEye - vW; float far = length(to), k = min(aWater.w, far * .7); vec4 near = projectionMatrix * viewMatrix * vec4(vW + to / far * k, 1.); gl_Position.z = near.z / near.w * gl_Position.w; }
}`;

const LIGHT = SKY_READ + /* glsl */ `
in vec3 vN, vW, vM, vL; in float vDeep;
/** The light on a solid: three steps, soft edges. */
vec3 lit(vec3 a, vec3 n) { float l = dot(n, uKeyDir); return a * (.7 * uAmbient + uKey.rgb * uKey.a * (.35 * smoothstep(-.08, .08, l) + .4 * smoothstep(.32, .48, l))); }
float edge(float at, float x) { return smoothstep(at - .02, at + .02, x); }
`;
const FEATHERS = (paint: string): string => LIGHT + paint + /* glsl */ `
void main() {
  vec3 n = normalize(vN), to = uEye - vW; bool under = !gl_FrontFacing; if (under) n = -n; vec3 a = paint(under), c = lit(a, n);
  // light comes through a wing that stands before the sun
  float thin = vL.z > 1.5 ? 1. : 0.; c += thin * a * uKey.rgb * uKey.a * .42 * smoothstep(0., .5, -dot(n, uKeyDir)) * smoothstep(-.2, .8, dot(-normalize(to), uKeyDir)) * (.45 + .55 * vL.y);
  outColor = vec4(airy(c, to, 900.), 1.);
}`;
const HIDE = (paint: string, wet: string): string => LIGHT + paint + /* glsl */ `
void main() {
  vec3 n = normalize(vN), to = uEye - vW, v = normalize(to); if (dot(n, v) < 0. && !gl_FrontFacing) n = -n; vec3 a = paint(), dry = lit(a, n), c = dry;
  // wet skin carries the sky on its back and one clean band of light
  float f = .03 + .5 * pow(1. - sat(dot(n, v)), 4.); vec3 r = reflect(-v, n); r.y = abs(r.y) + .05; c = mix(c, skyAt(normalize(r), 2.), f); c += uKey.rgb * uKey.a * .55 * smoothstep(.955, .975, dot(normalize(uKeyDir + v), n));
  ${wet}
}`;

const PAINT = {
  pelican: /* glsl */ `vec3 paint(bool under) {
    vec3 brown = vec3(.235, .175, .13), dark = vec3(.045, .037, .042), silver = vec3(.40, .335, .27), cream = vec3(.80, .66, .42); float s = abs(vL.x) / 1.06, c = vL.y;
    if (vL.z > 2.5) return mix(brown, dark, edge(.55, c));
    if (vL.z > 1.5) { float hand = edge(.60, s + c * .16), row = edge(.60 - .10 * s, c), slip = edge(.36 - .05 * s, c); vec3 top = mix(mix(silver, brown * 1.15, slip), dark, max(row, hand)), low = mix(mix(brown * .75, vec3(.30, .255, .22), edge(.22, c) * (1. - edge(.55, c))), dark * 1.5, max(edge(.62, c), hand)); return under ? low : top; }
    float back = edge(.60 + .04 * smoothstep(.0, .1, vM.y), vM.x); vec3 bill = mix(vec3(.55, .40, .24), vec3(.17, .115, .09), edge(.018, -vM.y + .07 - (vM.x - .6) * .17)); // bill above, pouch below
    vec3 trunk = mix(brown, dark * 2., edge(.05, -vM.y)); trunk = mix(trunk, silver * .85, edge(.075, vM.y) * (1. - edge(.24, vM.x)));
    float neck = edge(.30 + .55 * max(0., -vM.y - .02), vM.x); trunk = mix(trunk, vec3(.13, .062, .036), neck * (1. - edge(.47, vM.x + vM.y * .5))); trunk = mix(trunk, cream, edge(.47, vM.x + vM.y * .5)); // chestnut nape, straw head
    float eye = 1. - smoothstep(.010, .014, length(vec2(vM.x - .545, vM.y - .135))); return mix(mix(trunk, bill, back), dark * .6, eye * (1. - back)); }`,
  tern: /* glsl */ `vec3 paint(bool under) {
    vec3 pale = vec3(.60, .60, .58), grey = vec3(.36, .39, .43), ink = vec3(.03, .035, .05); float s = abs(vL.x) / .47, c = vL.y;
    if (vL.z > 2.5) return pale; if (vL.z > 1.5) { float tip = edge(.74, s + (under ? c * .10 : c * .16)); return mix(under ? pale : mix(pale, grey, edge(.10, c)), ink * 2.2, tip * (under ? edge(.55, c) : 1.)); }
    if (vM.x > .160) return ink * 1.5; float cap = edge(.0035, vM.y - .004) * edge(.062, vM.x); return mix(mix(pale, grey, edge(.02, vM.y)), ink, cap); }`,
  flyer: /* glsl */ `vec3 paint(bool under) {
    vec3 blue = vec3(.030, .10, .20), silver = vec3(.60, .66, .66); if (vL.z > 1.5) return mix(vec3(.62, .72, .72), vec3(.12, .26, .34), edge(.72, vL.y + abs(vL.x))); return mix(silver, blue, edge(-.002, vM.y)); }`,
  dolphin: /* glsl */ `vec3 paint() {
    vec3 cape = vec3(.030, .046, .068), side = vec3(.125, .175, .225), belly = vec3(.55, .52, .47); if (vL.z > .5) return cape * 1.15;
    float x = vM.x, y = vM.y, top = .075 - .16 * exp(-pow((x + .08) / .30, 2.)) + .05 * smoothstep(.6, 1.2, x), low = -.085 - .05 * sin((x + .2) * 2.6) - .3 * smoothstep(-.5, -1., x);
    vec3 c = mix(belly, side, edge(low, y)); c = mix(c, cape, edge(top, y)); if (x > .98) c = mix(side, cape, edge(-.03, y)); c = mix(c, cape, (1. - smoothstep(.012, .02, abs(y + .048 - .02 * smoothstep(1.1, .85, x)))) * smoothstep(.86, .9, x)); // the mouth
    return mix(c, vec3(.008), 1. - smoothstep(.016, .024, length(vec2(x - .86, y - .022)))); }`,
  whale: /* glsl */ `vec3 paint() {
    vec3 back = vec3(.034, .044, .058), pale = vec3(.46, .47, .46); if (vL.z > .5) return mix(back, pale, (vM.x < -4.8 ? .75 : .55) * step(dot(vN, vec3(0., 1., 0.)), .0) * smoothstep(.15, .5, vL.y)); float low = edge(-.62 - .03 * vM.x, vM.y); return mix(mix(pale * .7, back * 1.6, step(.42, fract(vM.z * 3.4))), back, low); }`,
};

/** A swarm of one kind: one draw call for all of them that the picture can show, none when it shows none. */
export class Herd {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private readonly at: InstancedBufferAttribute; private readonly turn: InstancedBufferAttribute; private readonly move: InstancedBufferAttribute; private readonly water: InstancedBufferAttribute; private readonly most: number; /** Metres from the middle of a life-size body to its furthest tip, and a little more. */ private readonly reach: number; private count = 0;
  constructor(body: BufferGeometry, most: number, material: ShaderMaterial) {
    this.most = most; body.computeBoundingSphere(); this.reach = 1.1 * (body.boundingSphere!.center.length() + body.boundingSphere!.radius); const g = new InstancedBufferGeometry(); g.index = body.index; for (const k of ['position', 'normal', 'aLimb']) g.setAttribute(k, body.getAttribute(k));
    const attr = (name: string): InstancedBufferAttribute => { const a = new InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; }; this.at = attr('aAt'); this.turn = attr('aTurn'); this.move = attr('aMove'); this.water = attr('aWater');
    this.mesh = new Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  /** Begins a new picture. */
  clear(): void { this.count = 0; }
  /** Adds one animal, if it is there and the picture can show it. */
  add(p: Pose, { lens, ox, oz }: Moment): void {
    if (p.size <= 0 || this.count >= this.most || !lens.shows(p.x, p.y, p.z, this.reach * p.size)) return; const i = this.count++ * 4, a = this.at.array, q = this.turn.array, m = this.move.array, w = this.water.array;
    a[i] = p.x - ox; a[i + 1] = p.y; a[i + 2] = p.z - oz; a[i + 3] = p.size; m[i] = p.beat; m[i + 1] = p.stroke; m[i + 2] = p.fold; m[i + 3] = p.lift; w[i] = p.nx; w[i + 1] = p.nz; w[i + 2] = p.over; w[i + 3] = p.through;
    // first roll about its own length, then pitch, then yaw
    const cy = Math.cos(-p.yaw / 2), sy = Math.sin(-p.yaw / 2), cp = Math.cos(p.pitch / 2), sp = Math.sin(p.pitch / 2), cr = Math.cos(p.roll / 2), sr = Math.sin(p.roll / 2);
    q[i] = cy * cp * sr + sy * sp * cr; q[i + 1] = sy * cp * cr + cy * sp * sr; q[i + 2] = cy * sp * cr - sy * cp * sr; q[i + 3] = cy * cp * cr - sy * sp * sr;
  }
  /** Sends what was added to the graphics card. */
  send(): void { this.mesh.visible = this.count > 0; this.mesh.geometry.instanceCount = this.count; if (this.count) for (const t of [this.at, this.turn, this.move, this.water]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.count * 4); t.needsUpdate = true; } }
}

/** Glide angle of arm and hand, beat of arm and hand (radians), and how far the body bobs, metres. */
export interface Beat { readonly arm: number; readonly hand: number; readonly beatArm: number; readonly beatHand: number; readonly bob: number }
/** A swarm that flies. */
export function flock(s: Shared, body: BufferGeometry, most: number, paint: 'pelican' | 'tern' | 'flyer', w: Wing, b: Beat): Herd {
  const u: Uniforms = { uWing: { value: new Vector4(w.y, w.z, w.wrist, w.long) }, uStroke: { value: new Vector4(b.arm, b.hand, b.beatArm, b.beatHand) }, uWrist: { value: new Vector2(w.wristX, b.bob) } };
  return new Herd(body, most, s.material(FLIES, FEATHERS(PAINT[paint]), u, { side: DoubleSide }));
}
/** A swarm that swims. With `clear` it can be seen through the water. */
export function pod(s: Shared, body: BufferGeometry, most: number, paint: 'dolphin' | 'whale', half: number, clear: boolean): Herd {
  const wet = clear ? /* glsl */ `
  float deep = max(vDeep, 0.), way = deep * (1. + .8 / max(.25, v.y)); vec3 sea = mix(uDeep, uFace, .35); // the longer the way through the water, the more it is only a shape
  if (vDeep > 0.) { c = mix(sea * .46 + a * .12, dry * mix(vec3(.8), uShallowTint, .6), exp(-way * .5)); float rim = pow(1. - sat(dot(n, v)), 3.); c = mix(c, c * .45, uGlow) + uGlow * vec3(.03, .42, 1.) * (.015 + .75 * rim) * exp(-deep * .5); } // at night a dark body in a skin of light
  outColor = vec4(airy(c, to, 900.), vDeep > 0. ? .95 * exp(-way * .11) * smoothstep(3.6, 1.2, deep) : 1.);` : 'outColor = vec4(airy(c, to, 900.), 1.);';
  const more: ShaderMaterialParameters = clear ? { transparent: true, side: DoubleSide } : { side: DoubleSide }; const h = new Herd(body, most, s.material(SWIMS, HIDE(PAINT[paint], wet), { uHalf: { value: half } }, more)); if (clear) h.mesh.renderOrder = 1; return h;
}
