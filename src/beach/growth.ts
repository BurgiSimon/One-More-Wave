// What frames the evening: dune grass close to the lens and up the dune, and
// one bleached trunk the sea has left. Big simple shapes, dark against the light.

import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, Matrix4, Mesh, SphereGeometry, TubeGeometry, Vector3, type Vector4, type IUniform } from 'three';
import { makeRng } from '../core/rng.ts';
import type { Shared } from '../gfx/shared.ts';
import type { World } from '../world/world.ts';
import { gather, SOLID_FRAGMENT, SOLID_VERTEX } from './fire.ts';
import { WARM } from './sand.ts';
import { sandAt, type Pose, type Spot } from './spot.ts';

const STEPS = 6;
/** A tuft: `n` bent blades from one foot, a third of them standing nearly upright. */
function tuft(n: number, tall: number, seed: number): BufferGeometry {
  const rng = makeRng(seed), pos: number[] = [], how: number[] = [], index: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = rng() * 6.283, r = 0.17 * Math.sqrt(rng()), long = tall * (0.5 + 0.5 * rng()), bend = (0.18 + 0.75 * rng() ** 1.6) * long, wide = 0.0045 + 0.005 * rng(), c = Math.cos(a), s = Math.sin(a), turn = a + 1.57 + (rng() - 0.5), from = pos.length / 3, tone = rng();
    for (let k = 0; k <= STEPS; k++) { const f = k / STEPS, w = wide * (1 - f ** 1.7) + 0.0006, out = r + bend * f * f, y = long * (f - 0.28 * f ** 3 * (bend / long)) - 0.03; for (const e of [-1, 1]) { pos.push(c * out + Math.cos(turn) * w * e, y, s * out + Math.sin(turn) * w * e); how.push(f, tone, i * 0.37); } if (k < STEPS) { const o = from + k * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('aHow', new BufferAttribute(new Float32Array(how), 3)); g.setIndex(index); return g;
}
const VERTEX = /* glsl */ `in vec3 aHow; out vec3 vP, vHow; void main() { vHow = aHow; vec4 w = modelMatrix * vec4(position, 1.); float f = aHow.x * aHow.x; vec2 gust = vec2(.055, .025) * (sin(uT * 1.3 + w.x * .7 + aHow.z) + .6 * sin(uT * 2.9 + aHow.z * 3.) + .9); w.xz += gust * f * length(modelMatrix[0].xyz); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAGMENT = /* glsl */ `in vec3 vP, vHow; ${WARM} void main() { vec3 a = mix(vec3(.115, .150, .045), vec3(.42, .37, .13), smoothstep(.25, 1., vHow.x) * (.45 + .55 * vHow.y)); a = mix(a, vec3(.50, .38, .17), step(.86, vHow.y) * .8); vec3 V = normalize(uEye - vP), L = uKey.rgb * uKey.a; float through = pow(sat(dot(-V, uKeyDir)), 5.) * smoothstep(.1, .8, vHow.x); vec3 c = a * (.62 * uAmbient * (.35 + .65 * vHow.x) + L * (.14 + .30 * step(.5, vHow.y) * vHow.x + .9 * through)); c += a * warm(vP, V) * 1.6; outColor = vec4(c, 1.); }`;

export class Growth {
  readonly group = new Group(); /** What throws a shadow on the sand: place relative to her, radius, height. Read by the sand. */ readonly feet: Vector4[]; private readonly places: { m: Mesh; x: number; y: number; z: number }[] = [];
  constructor(s: Shared, lit: Record<string, IUniform>) {
    this.feet = lit.uFeet!.value as Vector4[];
    const blades = s.material(VERTEX, FRAGMENT, lit, { side: DoubleSide }), kinds = [tuft(54, 0.86, 3), tuft(40, 0.7, 8), tuft(46, 0.78, 21)];
    for (let i = 0; i < 9; i++) this.add(new Mesh(kinds[i % 3]!, blades));
    const line = new CatmullRomCurve3([new Vector3(-1.5, 0.02, 0.16), new Vector3(-0.8, 0.06, -0.04), new Vector3(0, 0.03, 0.06), new Vector3(0.8, 0.02, -0.05), new Vector3(1.6, 0.05, -0.34)]), stub = new CatmullRomCurve3([new Vector3(0.2, 0.05, 0), new Vector3(0.42, 0.18, 0.1), new Vector3(0.74, 0.27, 0.3)]), pale = [0.42, 0.33, 0.25] as const;
    const thin = (g: TubeGeometry, c: CatmullRomCurve3, to: number, segs: number, round: number): TubeGeometry => { const p = g.attributes.position!, v = new Vector3(), q = new Vector3(); for (let i = 0; i <= segs; i++) { c.getPointAt(i / segs, q); const k = 1 + (to - 1) * (i / segs) + 0.05 * Math.sin(i * 0.9); for (let j = 0; j <= round; j++) { const o = i * (round + 1) + j; v.fromBufferAttribute(p, o).sub(q).multiplyScalar(k).add(q); p.setXYZ(o, v.x, v.y, v.z); } } g.computeVertexNormals(); return g; };
    const id = new Matrix4(), end = (c: CatmullRomCurve3, f: number, r: number): Matrix4 => { const q = c.getPointAt(f); return new Matrix4().makeScale(r, r, r).setPosition(q); };
    this.add(new Mesh(gather([{ g: thin(new TubeGeometry(line, 22, 0.15, 12), line, 0.34, 22, 12), m: id, c: pale }, { g: thin(new TubeGeometry(stub, 10, 0.06, 8), stub, 0.4, 10, 8), m: id, c: pale }, { g: new SphereGeometry(1, 12, 8), m: end(line, 0, 0.145), c: pale }, { g: new SphereGeometry(1, 10, 8), m: end(line, 1, 0.052), c: pale }, { g: new SphereGeometry(1, 8, 6), m: end(stub, 1, 0.022), c: pale }]), s.material(SOLID_VERTEX, SOLID_FRAGMENT, { ...lit, uLife: { value: 0 } })));
  }
  private add(m: Mesh): void { m.frustumCulled = false; this.group.add(m); this.places.push({ m, x: 0, y: 0, z: 0 }); }
  /** Sets the frame for one evening: `eye` is where the lens rests; `half` how far the picture reaches to one side, as an angle. */
  set(w: World, s: Spot, eye: Pose, half: number): void {
    const rng = makeRng(Math.round(Math.abs(s.seat.x) * 3 + Math.abs(s.seat.z)) & 0xffff), land = s.side > 0 ? 1 : -1; // the dune rises on this side of the picture
    /** Something `far` metres away, `share` of the half picture to the side of the dune; never where the water comes. */
    const put = (i: number, share: number, far: number, size: number, turn: number): void => { const p = this.places[i]!, a = eye.yaw + land * half * share; p.x = eye.x + Math.cos(a) * far; p.z = eye.z + Math.sin(a) * far; for (let k = 0; k < 40 && sandAt(w, p.x, p.z) < 0.62; k++) { p.x -= Math.cos(s.out) * 0.5; p.z -= Math.sin(s.out) * 0.5; } p.y = sandAt(w, p.x, p.z); p.m.scale.setScalar(size); p.m.rotation.y = turn; if (i < 9) this.feet[i]!.set(p.x - s.seat.x, p.z - s.seat.z, 0.24 * size, 0.6 * size); };
    put(0, 0.93, 3.5, 0.95, rng() * 6); put(1, 1.06, 3.9, 1.1, rng() * 6); put(2, 0.99, 4.8, 0.9, rng() * 6); put(3, 0.88, 11.5, 1.05, rng() * 6); put(4, 0.96, 12.4, 1.25, rng() * 6); put(5, 0.79, 13.6, 0.9, rng() * 6); put(6, 0.72, 21, 1.2, rng() * 6); put(7, 0.94, 18, 1.4, rng() * 6); put(8, 0.83, 24, 1.4, rng() * 6); put(9, 0.70, half < 0.35 ? 19 : 10.2, 1, -eye.yaw + 0.35 * land + (land < 0 ? Math.PI : 0)); const t = this.places[9]!, c = Math.cos(t.m.rotation.y), n = Math.sin(t.m.rotation.y), high = (l: number): number => sandAt(w, t.x + c * l, t.z - n * l); t.m.rotation.order = 'YXZ'; t.m.rotation.z = Math.atan2(high(1.3) - high(-1.3), 2.6); t.y = (high(1.3) + high(-1.3)) / 2; for (let i = 0; i < 5; i++) { const x = -0.9 + i * 0.5; this.feet[9 + i]!.set(t.x + c * x - s.seat.x, t.z - n * x - s.seat.z, 0.3, 0.2 + 0.02 * i); }
  }
  update(ox: number, oz: number): void { for (const p of this.places) p.m.position.set(p.x - ox, p.y, p.z - oz); }
}
