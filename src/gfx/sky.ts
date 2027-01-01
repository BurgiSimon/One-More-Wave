// The sky: drawn behind everything, and once more very small and soft, so water
// and air can ask what is in any direction.

import { HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RGBAFormat, SphereGeometry, BackSide, WebGLRenderTarget, type ShaderMaterial, type WebGLRenderer } from 'three';
import { SKY } from './chunks.ts';
import { pass, passMaterial, type Shared } from './shared.ts';

/** What is seen of the sun. sun: its colour in the table, sky: what it stands in, edge: 0 in the middle of the disc, 1 at its rim, seen: the disc, pale: how far it is the pale sun of the day, which may burn out to white. A low sun may not: red and green at their most are lemon yellow, whatever the table says. So its red alone goes past what a screen shows, for the soft light to feed on, green and blue stay under it: light gold in the middle, and toward the rim the amber of the sky right around it. GLSL, and JavaScript too. */
export const SUN = /* glsl */ `seen.r = sun.r * 1.5 + sky.r * .5; seen.g = max(max(sun.g * .2 + .53, sky.g * 1.12) * (1. - .34 * edge), sky.g); seen.b = max(max(sun.b * .5 + .24, sky.b * 1.05) * (1. - .7 * edge), sky.b * .8); pale = smoothstep(.45, .65, sun.b);`;
export class Sky {
  readonly mesh: Mesh; readonly map: WebGLRenderTarget; private readonly small: ShaderMaterial; private age = 99; private key = -1;
  constructor(s: Shared) {
    this.map = new WebGLRenderTarget(256, 256, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false });
    s.u.uSky.value = this.map.texture;
    this.small = passMaterial(s, SKY + /* glsl */ `void main() { vec2 p = (vUv - .5) / .496; float r2 = min(dot(p, p), 1.); vec3 d = normalize(vec3(2. * p, 1. - r2)).xzy; vec4 c = clouds(d); outColor = vec4(mix(skyBase(d), c.rgb, c.a), 1.); }`);
    const big = s.material(/* glsl */ `out vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }`, SKY + /* glsl */ `in vec3 vD;
      float star(vec3 d) { vec3 a = abs(d); vec2 q = a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? d.zy / a.x + 7. : d.xy / a.z + 13.; q *= 74.; vec2 i = floor(q), f = fract(q) - .5; float h = hash(i); vec2 o = (vec2(hash(i + 3.), hash(i + 9.)) - .5) * .7;
        float s = smoothstep(.977 - .02 * smoothstep(.3, .7, noise(q * .045)), 1., h), tw = .72 + .28 * sin(uT * (1.1 + 2. * hash(i + 5.)) + h * 90.); return s * tw * smoothstep(.12 + .1 * hash(i + 1.), 0., length(f - o)); }
      void main() {
        vec3 d = normalize(vD); vec3 c = skyBase(d); vec4 cl = clouds(d);
        float a = acos(clamp(dot(d, uSunDir), -1., 1.)), m = acos(clamp(dot(d, uMoonDir), -1., 1.)), px = fwidth(a) + 1e-4, pm = fwidth(m) + 1e-4;
        if (uStars > .01) { // the Milky Way: a torn band across the sky, dust in its middle
          // it hangs over the moon, from high on its side down to the wave: whichever way she rides it is in the picture
          vec3 pole = normalize(vec3(-.21 * clamp(uMoonDir.x * 3., -1., 1.), .69, .69)), east = normalize(cross(pole, vec3(0., 0., 1.))); float off = dot(d, pole), along = atan(dot(d, east), dot(d, cross(pole, east))); vec2 p = vec2(along * 3.2, off * 7.); float cloud = fbm(p * 3.1 + 5.) * .6 + fbm(p * .9 + 2.) * .4, dust = fbm(p * 4.3 + 19.);
          float band = exp(-off * off / (.020 + .040 * cloud)), rift = smoothstep(.40, .62, dust) * exp(-(off + .02) * (off + .02) / .012); vec3 milk = mix(vec3(.16, .24, .50), vec3(.46, .50, .66), band * smoothstep(.30, .75, cloud)); c += milk * band * (.30 + .85 * smoothstep(.25, .75, cloud)) * (1. - .80 * rift) * uStars * smoothstep(.02, .26, d.y) * .62;
          c += vec3(.72, .82, 1.) * (star(d.zxy) + star(d.yzx) + star(normalize(d + .31))) * band * (1. - .7 * rift) * uStars * smoothstep(.04, .22, d.y) * .95;
        }
        c += vec3(.8, .88, 1.) * star(d) * uStars * smoothstep(.04, .22, d.y) * 1.3;
        c = mix(c, cl.rgb, cl.a);
        float day = 1. - uNight, disc = smoothstep(.0218 + px, .0218 - px, a) * smoothstep(-.07, -.03, uSunDir.y), veil = 1. - .7 * cl.a; vec3 sun = uDisc, sky = c, seen; float edge = smoothstep(.5, 1.12, a / .0218), pale; ${SUN} c = mix(c, mix(seen, sun * 1.5 + sky * .5, pale), disc * veil * day * uShown); /* never darker than the sky it stands in */
        float moon = smoothstep(.0218 + pm, .0218 - pm, m), spots = fbm(vec2(dot(d, normalize(cross(uMoonDir, vec3(0, 1, 0)))), d.y - uMoonDir.y) * 90. + vec2(17.6, 8.3)); c = mix(c, uDisc * (1.12 - .30 * smoothstep(.45, .75, spots)), moon * uNight * uShown * veil * smoothstep(-.03, .0, uMoonDir.y));
        if (uBelow > .1) c = mix(c, within(d), max(step(.5, uBelow), smoothstep(-.005, -.02, d.y))); /* under water there is no sky below the surface, nor below the horizon while the eye comes up through it; where the sea ends there, a hair under the horizon, it stays sky, or a dark line lies on the whole of it */ outColor = vec4(c, 1.);
      }`, {}, { side: BackSide, depthWrite: false, depthTest: true });
    this.mesh = new Mesh(new SphereGeometry(1, 24, 12), big); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50;
  }
  /** Keeps the small copy up to date: `key` changes when the light does. False while it is still behind. */
  update(r: WebGLRenderer, key: number): boolean { this.age++; if (Math.abs(key - this.key) < 1e-4) return true; if (this.age < 6) return false; this.age = 0; this.key = key; pass(r, this.small, this.map); return true; }
}
