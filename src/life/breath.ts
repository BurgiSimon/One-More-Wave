// The breath of a whale: a bush of mist, five metres high, that stands in the
// light for a moment and drifts off. A few dozen soft flakes in one draw call.

import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type ShaderMaterial } from 'three';
import { hash2 } from '../core/rng.ts';
import { clamp01, smooth } from '../core/math.ts';
import { SKY_READ } from '../gfx/chunks.ts';
import type { Shared } from '../gfx/shared.ts';
import type { Plume } from './whale.ts';

/** Flakes in one breath, seconds it takes to come out, seconds a flake is seen, metres a second the wind carries it, how dense one is. */
const FLAKES = 40, BLOWN = 0.85, LASTS = 3.4, DRIFT = 1.3, MIST = 0.34;

export class Breath {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; private readonly at: InstancedBufferAttribute; private readonly look: InstancedBufferAttribute;
  constructor(s: Shared) {
    const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (name: string, n: number): InstancedBufferAttribute => { const a = new InstancedBufferAttribute(new Float32Array(FLAKES * 3 * n), n); a.setUsage(DynamicDrawUsage); g.setAttribute(name, a); return a; }; this.at = attr('aAt', 4); this.look = attr('aLook', 3);
    const m = s.material(/* glsl */ `in vec4 aAt; in vec3 aLook; out vec2 vQ; out vec3 vW, vK; void main() { vQ = position.xy; vK = aLook; vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vW = aAt.xyz + (r * position.x + u * position.y) * aAt.w; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      SKY_READ + /* glsl */ `in vec2 vQ; in vec3 vW, vK; void main() { // how dense, which flake, how high in the bush
        float n = noise(vQ * 1.7 + vK.y * 31.) * .7 + noise(vQ * 4.1 - vK.y * 17.) * .3, r = length(vQ), a = smoothstep(1., .25, r + (n - .5) * .7) * vK.x; if (a < .01) discard;
        vec3 to = uEye - vW; float back = smoothstep(.5, 1., dot(-normalize(to), uKeyDir)), side = smoothstep(-.5, .8, dot(normalize(vec3(vQ, .4)), normalize((viewMatrix * vec4(uKeyDir, 0.)).xyz + 1e-4)));
        vec3 c = mix(uFoamShade, uFoamTint, .35 + .65 * max(side, vK.z * .6)) * (1. + .6 * back); outColor = vec4(airy(c, to, 900.), a); }`, {}, { transparent: true, depthWrite: false });
    this.mesh = new Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  update(plumes: readonly Plume[], ox: number, oz: number): void {
    let n = 0; const a = this.at.array, l = this.look.array;
    for (const p of plumes) if (p.age < BLOWN + LASTS) for (let i = 0; i < FLAKES; i++) { // two jets that lean apart, wide at the top
      const late = i / FLAKES, t = p.age - late * BLOWN; if (t < 0 || t > LASTS) continue; const r1 = hash2(i, 1, p.seed) - 0.5, r2 = hash2(i, 2, p.seed) - 0.5, r3 = hash2(i, 3, p.seed), k = n * 4, j = n * 3, h = p.high; n++;
      const rise = 1 - Math.exp(-t * 3), up = h * (1 - 0.72 * late) * (0.78 + 0.3 * r3), y = up * rise - h * 0.035 * t * t, lean = (i % 2 ? 1 : -1) * 0.13 * y + r1 * (0.05 * h + 0.3 * y); a[k] = p.x + lean * 0.7 - ox + 0.4 * t; a[k + 1] = p.y + Math.max(0, y); a[k + 2] = p.z + lean + r2 * 0.2 * y - oz + DRIFT * t; a[k + 3] = h * (0.05 + 0.1 * rise + 0.045 * t); l[j] = MIST * smooth(0, 0.1, t) * smooth(LASTS, 0.2, t) * (1 - 0.5 * late * rise); l[j + 1] = r3; l[j + 2] = clamp01(y / h);
    }
    this.mesh.visible = n > 0; this.mesh.geometry.instanceCount = n; if (n) this.at.needsUpdate = this.look.needsUpdate = true;
  }
}
