// What frames the evening: dune grass close to the lens and up the dune, and on
// the beaches that have one the trunk the sea has left there, the same as one
// sees from the sea. Big simple shapes, dark against the light.

import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, type IUniform, type Vector3, type Vector4 } from 'three';
import places from '../../data/places.json' with { type: 'json' };
import { wrapAngle } from '../core/math.ts';
import { makeRng } from '../core/rng.ts';
import type { Shared } from '../gfx/shared.ts';
import { driftwood, TRUNK } from '../places/dress.ts';
import { Shape } from '../places/shape.ts';
import type { World } from '../world/world.ts';
import { SOLID_FRAGMENT, SOLID_VERTEX } from './fire.ts';
import { BLOCKERS, WARM } from './sand.ts';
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

/** The beaches with a trunk, as data/places.json lays them out: how big it is there, and whether it is a crown of two limbs or has a root. */
export const trunksOf = (w: World): { readonly island: string; readonly size: number; readonly forked: boolean }[] => w.layout.islands.flatMap((i) => { const t = (places.sites as unknown as Record<string, { things: { what: string; size?: number; paint?: number }[] }>)[i.look]?.things.find((q) => q.what === 'trunk'); return i.beach && t ? [{ island: i.name, size: t.size ?? 1, forked: !!t.paint }] : []; });

export class Growth {
  readonly group = new Group(); /** What throws a shadow on the sand: place relative to her, radius, height. Read by the sand. */ readonly feet: Vector4[]; private readonly places: { m: Mesh; x: number; y: number; z: number }[] = []; private readonly trunks: { readonly island: string; readonly size: number; readonly m: Mesh; /** It is bent: the straight line nearest to it, metres beside its own x and how it runs away from it. */ readonly off: number; readonly tilt: number }[]; /** The trunk as a thick line for the shadows on the sand: half of it from its middle, how thick, and its middle beside the place of the mesh. */ private readonly log = { x: 0, y: 0, z: 0, r: 0, dx: 0, dz: 0, at: -1 }; private readonly from: Vector4; private readonly to: Vector3;
  constructor(s: Shared, lit: Record<string, IUniform>, w: World) {
    this.feet = lit.uFeet!.value as Vector4[]; this.from = (lit.uBlockA!.value as Vector4[])[BLOCKERS - 1]!; this.to = (lit.uBlockB!.value as Vector3[])[BLOCKERS - 1]!;
    const blades = s.material(VERTEX, FRAGMENT, lit, { side: DoubleSide }), kinds = [tuft(54, 0.86, 3), tuft(40, 0.7, 8), tuft(46, 0.78, 21)];
    for (let i = 0; i < 9; i++) this.add(new Mesh(kinds[i % 3]!, blades));
    const bark = s.material(SOLID_VERTEX, SOLID_FRAGMENT, { ...lit, uLife: { value: 0 } }); this.trunks = trunksOf(w).map(({ island, size, forked }) => { const t = new Shape(); driftwood(t, makeRng(4), TRUNK.long, TRUNK.thick, forked); const g = new BufferGeometry(), paint = new Float32Array(t.paint); for (let i = 3; i < paint.length; i += 4) paint[i] = 0; /* nothing on it burns */ g.setAttribute('position', new BufferAttribute(new Float32Array(t.pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(t.nor), 3)); g.setAttribute('aColor', new BufferAttribute(paint, 4)); g.setIndex(t.index); const m = new Mesh(g, bark); m.visible = false; this.add(m); let zz = 0, xz = 0, xx = 0; for (let i = 0; i < t.pos.length; i += 3) { const x = t.pos[i]!, z = t.pos[i + 2]!; zz += z; xz += x * z; xx += x * x; } return { island, size, m, off: zz / t.count, tilt: xz / xx }; });
  }
  private add(m: Mesh): void { m.frustumCulled = false; this.group.add(m); this.places.push({ m, x: 0, y: 0, z: 0 }); }
  /** Sets the frame for one evening: `eye` is where the lens rests; `half` how far the picture reaches to one side, as an angle. */
  set(w: World, s: Spot, eye: Pose, half: number): void {
    const rng = makeRng(Math.round(Math.abs(s.seat.x) * 3 + Math.abs(s.seat.z)) & 0xffff), land = s.side > 0 ? 1 : -1; // the dune rises on this side of the picture
    /** Something `far` metres away, `share` of the half picture to the side of the dune; never where the water comes. */
    const put = (i: number, share: number, far: number, size: number, turn: number): void => { const p = this.places[i]!, a = eye.yaw + land * half * share; p.x = eye.x + Math.cos(a) * far; p.z = eye.z + Math.sin(a) * far; for (let k = 0; k < 40 && sandAt(w, p.x, p.z) < 0.62; k++) { p.x -= Math.cos(s.out) * 0.5; p.z -= Math.sin(s.out) * 0.5; } p.y = sandAt(w, p.x, p.z); p.m.scale.setScalar(size); p.m.rotation.y = turn; if (i < 9) this.feet[i]!.set(p.x - s.seat.x, p.z - s.seat.z, 0.24 * size, 0.6 * size); };
    /** Lays the trunk as the sand lies under it, into the picture and over the reach of the water; false when no such place is in the picture: the trunk of this beach is out of sight then, never a stub at the edge. */
    const lay = (i: number, { size, off, tilt }: { size: number; off: number; tilt: number }): boolean => {
      const t = this.places[i]!, turn = -eye.yaw + 0.35 * land + (land < 0 ? Math.PI : 0), c = Math.cos(turn), n = Math.sin(turn), l = TRUNK.long * size * 0.42, a = eye.yaw + land * half * 0.66, aside = (d: number): number => land * wrapAngle(Math.atan2(t.z - n * d - eye.z, t.x + c * d - eye.x) - eye.yaw); let far = 12, low = 0, high = 0, fits = false;
      do { t.x = eye.x + Math.cos(a) * far; t.z = eye.z + Math.sin(a) * far; low = sandAt(w, t.x - c * l, t.z + n * l); high = sandAt(w, t.x + c * l, t.z - n * l); far += 1.5; fits = Math.min(low, high) > 0.42 && Math.max(aside(-l), aside(l)) < half; } while (!fits && far < 20); if (!fits) return false;
      t.y = (low + high) / 2 - 0.12 * size; t.m.scale.setScalar(size); t.m.rotation.set(0, turn, Math.atan2(high - low, 2 * l), 'YXZ'); Object.assign(this.log, { x: (c + n * tilt) * l, y: (high - low) / 2, z: (c * tilt - n) * l, r: TRUNK.thick * size * 0.9, dx: n * off * size, dz: c * off * size, at: i }); return true;
    };
    put(0, 0.93, 3.5, 0.95, rng() * 6); put(1, 1.06, 3.9, 1.1, rng() * 6); put(2, 0.99, 4.8, 0.9, rng() * 6); put(3, 0.88, 11.5, 1.05, rng() * 6); put(4, 0.96, 12.4, 1.25, rng() * 6); put(5, 0.79, 13.6, 0.9, rng() * 6); put(6, 0.72, 21, 1.2, rng() * 6); put(7, 0.94, 18, 1.4, rng() * 6); put(8, 0.83, 24, 1.4, rng() * 6); this.log.at = -1; this.log.r = 0; for (const [k, t] of this.trunks.entries()) t.m.visible = t.island === s.beach.island && lay(9 + k, t);
  }
  update(ox: number, oz: number): void { for (const p of this.places) p.m.position.set(p.x - ox, p.y, p.z - oz); const l = this.log, t = this.places[l.at]; if (!t) { this.from.set(0, -99, 0, 0); this.to.set(0, -98, 0); return; } const x = t.m.position.x + l.dx, y = t.y + l.r * 0.6, z = t.m.position.z + l.dz; this.from.set(x - l.x, y - l.y, z - l.z, l.r); this.to.set(x + l.x, y + l.y, z + l.z); }
}
