// The shadows on a beach. What stands there is known to the paint of the ground
// as a few simple bodies: boxes for huts and boats, a bent line with a star on
// top for a palm. The sand asks each of them whether it stands before the light.
// So shadows lie exactly on the ground, turn with the hours and cost no mesh.

import { Vector4 } from 'three';
import data from '../../data/places.json' with { type: 'json' };
import type { Uniforms } from '../gfx/shared.ts';

/** Most bodies one island can have. */
export const CASTS = 24;
const S = data.shade, f = (n: number): string => n.toFixed(3);

/** What throws the shadows of one island, places in its own metres. */
export class Casts {
  private readonly a = Array.from({ length: CASTS }, () => new Vector4()); private readonly b = Array.from({ length: CASTS }, () => new Vector4()); private readonly many = { value: 0 };
  get count(): number { return this.many.value; }
  /** A box around (x, z) from `low` to `top`, half sizes `hx` along its own way `yaw` and `hz` across. */
  box(x: number, z: number, low: number, top: number, hx: number, hz: number, yaw: number): void { const c = Math.cos(yaw), n = Math.sin(yaw), flip = n < 0 ? -1 : 1; this.put(x, low, z, c * flip, hx, top, hz, Math.abs(n) + 1); }
  /** A trunk from (x, y, z) to the crown at (tx, ty, tz), which is `r` across half; `star` false: a round roof. */
  crown(x: number, y: number, z: number, tx: number, ty: number, tz: number, r: number, star = true): void { this.put(x, y, z, r, tx, ty, tz, star ? -2 : -1); }
  private put(...v: [number, number, number, number, number, number, number, number]): void { const k = this.many.value; if (k >= CASTS) return; this.a[k]!.set(v[0], v[1], v[2], v[3]); this.b[k]!.set(v[4], v[5], v[6], v[7]); this.many.value++; }
  get uniforms(): Uniforms { return { uCastA: { value: this.a }, uCastB: { value: this.b }, uCasts: this.many }; }
}

/** GLSL: `shadeAt(p, px, lies)` gives how much light gets past everything to the place p of the ground (x), and how much of the sky is seen there (y): it is dark under a hut. px: metres in one point of the picture; lies: 1 on level ground, 0 on a wall: there a palm throws none, for its shadow is made to lie beside it and would stand on the rock as a feather. */
export const SHADE = /* glsl */ `
uniform vec4 uCastA[${CASTS}], uCastB[${CASTS}]; uniform int uCasts;
/** How far nine narrow leaves reach at this angle, none as long as the next. */
float leaves(float a) { float s = a * 1.4324, k = floor(s + .5); return .32 + (.54 + .14 * sin(k * 2.7)) * pow(1. - min(abs(s - k) * 2., 1.), .55); }
vec2 shadeAt(vec3 p, float px, float lies) {
  vec3 l = normalize(vec3(uKeyDir.x, max(uKeyDir.y, ${f(Math.tan((S.lowest * Math.PI) / 180))} * length(uKeyDir.xz)), uKeyDir.z)); vec2 run = l.xz / l.y, way = normalize(l.xz + 1e-5); float open = 1., sky = 1., long_ = length(run); vec2 near = run * min(1., ${f(S.palms)} / max(long_, .01)); long_ = min(long_, ${f(S.palms)}); // the shadow of a palm stays by its palm
  for (int i = 0; i < uCasts; i++) {
    vec4 a = uCastA[i], b = uCastB[i];
    if (b.w > 0.) { // a box: how many metres of it the way to the light goes through
      float c = a.w, n = b.w - 1.; vec3 q = vec3(p.x - a.x, p.y, p.z - a.z); q.xz = vec2(q.x * c + q.z * n, q.z * c - q.x * n); vec3 r = vec3(l.x * c + l.z * n, l.y, l.z * c - l.x * n) + 1e-5, t0 = (vec3(-b.x, a.y, -b.z) - q) / r, t1 = (vec3(b.x, b.y, b.z) - q) / r, lo = min(t0, t1), hi = max(t0, t1); float through = min(hi.x, min(hi.y, hi.z)) - max(max(lo.x, max(lo.y, lo.z)), 0.);
      open = min(open, 1. - smoothstep(-px * .5, .12 + px, through)); float off = max(abs(q.x) - b.x, abs(q.z) - b.z); sky = min(sky, mix(1. - ${f(S.under)}, 1., smoothstep(-.9, .5, off + max(a.y - p.y - 2.4, 0.))));
    } else { // a crown on a stem
      float up = b.y - p.y, palm = step(b.w, -1.5); if (up < .3 || palm > lies + .99) continue; float was = open; vec2 top = b.xz - near * up, ab = top - a.xz, q = p.xz - a.xz, e = p.xz - top; float t = clamp(dot(q, ab) / dot(ab, ab), 0., 1.), d = length(q - ab * t - (b.xz - a.xz) * (pow(t, 1.7) - t)), soft = .012 * long_ * t * (b.y - a.y); open = min(open, mix(smoothstep(.10 - soft, .20 + px + soft, d), 1., ${f(S.trunk)} * t)); /* bent as the trunk is, and softer the further it falls */ sky = min(sky, mix(.6, 1., smoothstep(.1, .8, length(q))));
      e -= way * dot(e, way) * (1. - 1. / sqrt(1. + .2 * long_ * long_)); float r = length(e); if (r < a.w * 1.05) open = min(open, smoothstep(-.06 - px, .06 + px, r - a.w * (b.w < -1.5 ? leaves(atan(e.y, e.x) + float(i) * .4) : 1.))); open = mix(was, open, mix(1., lies, palm));
    }
  } return vec2(mix(1., open, ${f(S.dark)}), sky);
}`;
