// What the water remembers: white foam that tears into lace, milk under the
// surface, and at night the glow of water that was stirred. Kept as a picture of
// the water at rest around the rider, so every wave that passes under it lifts
// and stretches it with the water.

import { AddEquation, BufferAttribute, CustomBlending, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, MaxEquation, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, RGBAFormat, Scene, WebGLRenderTarget, ZeroFactor, Vector2, Vector4, type WebGLRenderer } from 'three';
import { pass, passMaterial, type Shared, type Uniforms } from './shared.ts';
import { WAVE, type Water } from './water.ts';

const MOST = 512;

export class Foam {
  readonly size: number; readonly metres: number; /** Her track is kept in the fourth channel as how far a place lies inside its edge: .5 on the edge, 1 this many metres inside, 0 as many outside. So the edge stays smooth although a point of the picture is 30 cm, or 40 on a phone. */ readonly blur: number; private a: WebGLRenderTarget; private b: WebGLRenderTarget;
  private readonly fade; private readonly wave: Scene; private readonly marks: Scene; private readonly cam = new OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private readonly shape: InstancedBufferAttribute; private readonly kind: InstancedBufferAttribute; private readonly turn: InstancedBufferAttribute; private count = 0; private readonly geo = new InstancedBufferGeometry();
  private mx = NaN; private mz = NaN; private readonly at = { value: new Vector4() }; private readonly water: Water;
  constructor(s: Shared, water: Water, size: number, metres: number) {
    this.size = size; this.metres = metres; this.blur = Math.max(0.45, (1.1 * metres) / size); this.water = water;
    const make = (): WebGLRenderTarget => new WebGLRenderTarget(size, size, { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }); this.a = make(); this.b = make();
    this.fade = passMaterial(s, /* glsl */ `uniform sampler2D uWas; uniform vec2 uShift; uniform float uDt, uPx; void main() {
      vec2 p = vUv + uShift; if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) { outColor = vec4(0.); return; }
      vec4 c = texture(uWas, p), m = (texture(uWas, p + vec2(uPx, 0.)) + texture(uWas, p - vec2(uPx, 0.)) + texture(uWas, p + vec2(0., uPx)) + texture(uWas, p - vec2(0., uPx))) * .25;
      float r = min(mix(c.r, m.r, sat(uDt * .35)), 1.15); r = max(0., r * exp(-uDt * mix(.085, .16, smoothstep(.9, .2, r))) - uDt * .012);
      outColor = vec4(r, max(0., mix(c.g, m.g, sat(uDt * 1.2)) * exp(-uDt * .16) - uDt * .004), max(0., min(mix(c.b, m.b, sat(uDt * .8)), 1.1) * exp(-uDt * .55) - uDt * .01), c.a * exp(-uDt * .06)); }`, { uWas: { value: null }, uShift: { value: new Vector2() }, uDt: { value: 0 }, uPx: { value: 1 / size } });
    // the broken wave paints what it passes over
    const white: Uniforms = { ...water.nearU, uAt: this.at };
    const paint = s.material(WAVE + /* glsl */ `uniform vec4 uAt; out vec4 vW; out vec2 vR; void main() { int c = int(position.x); float s = position.y; Line l = line(c); vec4 p = lift(l, s, aU.y); float zr = l.c + s * (l.b + l.a * s);
        vW = vec4(p.w, l.amp, l.phase, l.hollow); vR = vec2(l.x, zr) + uOrigin; vec2 q = (vec2(l.x, zr) - uAt.xy) / uAt.z * 2.; gl_Position = vec4(q, 0., 1.); }`,
      /* glsl */ `in vec4 vW; in vec2 vR; void main() { float w = vW.x * smoothstep(.12, .5, vW.y) * smoothstep(4.15, 4.8, vW.z + (1. - vW.w) * .9); if (w < .02) discard; float n = noise(vR * .55) * .6 + noise(vR * 1.9 + uT) * .4; float f = w * mix(.70, 1.05, n); outColor = vec4(f, w * .95, w * .55, .035 * smoothstep(.3, .8, w)); }`, // the last channel: how much of her track the white water washes out with every picture
      white, { depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, blendEquationAlpha: AddEquation, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor, side: 2 });
    const m = new Mesh(water.near.coarse, paint); m.frustumCulled = false; this.wave = new Scene(); this.wave.add(m);
    // everything else draws soft spots and strokes
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    const attr = (n: number): InstancedBufferAttribute => { const t = new InstancedBufferAttribute(new Float32Array(MOST * n), n); t.setUsage(DynamicDrawUsage); return t; }; this.shape = attr(4); this.kind = attr(4); this.turn = attr(2);
    this.geo.setAttribute('aShape', this.shape); this.geo.setAttribute('aKind', this.kind); this.geo.setAttribute('aTurn', this.turn);
    const spot = s.material(/* glsl */ `uniform vec4 uAt; in vec4 aShape, aKind; in vec2 aTurn; out vec2 vQ; out vec4 vK; out vec2 vR; void main() { vQ = position.xy; vK = aKind; vec2 p = position.xy * aShape.zw; p = vec2(p.x * aTurn.x - p.y * aTurn.y, p.x * aTurn.y + p.y * aTurn.x) + aShape.xy; vR = p + uOrigin; gl_Position = vec4((p - uAt.xy) / uAt.z * 2., 0., 1.); }`,
      /* glsl */ `in vec2 vQ; in vec4 vK; in vec2 vR; void main() { float e = vK.w > 0. ? (1. - smoothstep(.10, 1., abs(vQ.y))) * (1. - smoothstep(.8, 1., abs(vQ.x))) : 1. - smoothstep(.25, 1., length(vQ)); float n = noise(vR * 2.7) * .6 + noise(vR * 6.3) * .4; outColor = vec4(vK.rgb * mix(.55, 1.2, n) * e, min(1., vK.w * (1. - abs(vQ.y)) * ${(0.5 / this.blur).toFixed(3)}) * (1. - smoothstep(.8, 1., abs(vQ.x)))); }`,
      { uAt: this.at }, { depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendEquationAlpha: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor, side: 2 });
    const mm = new Mesh(this.geo, spot); mm.frustumCulled = false; this.marks = new Scene(); this.marks.add(mm);
  }
  /** A soft mark on the water resting at (x, z): half sizes, direction, how much foam, milk and glow. */
  mark(x: number, z: number, along: number, wide: number, angle: number, foam: number, milk: number, glow: number, stroke = false): void {
    if (this.count >= MOST) return; const i = this.count++; this.shape.setXYZW(i, x, z, along, wide); this.kind.setXYZW(i, foam, milk, glow, stroke ? wide : 0); this.turn.setXY(i, Math.cos(angle), Math.sin(angle));
  }
  /** Lets the picture age by `dt` and paints what is new. (x, z) is the middle, (ox, oz) the origin, both in world metres; rides: 0..1, she stands on a board that runs. */
  update(r: WebGLRenderer, dt: number, x: number, z: number, ox: number, oz: number, rides = 0): void {
    const px = this.metres / this.size, mx = Math.round(x / px) * px, mz = Math.round(z / px) * px, first = Number.isNaN(this.mx), f = this.fade.uniforms;
    f.uWas!.value = this.a.texture; (f.uShift!.value as Vector2).set(first ? 9 : (mx - this.mx) / this.metres, first ? 9 : (mz - this.mz) / this.metres); f.uDt!.value = dt; pass(r, this.fade, this.b); this.mx = mx; this.mz = mz; [this.a, this.b] = [this.b, this.a];
    for (let i = 0; i < this.count; i++) this.shape.setXY(i, this.shape.getX(i) - ox, this.shape.getY(i) - oz);
    this.at.value.set(mx - ox, mz - oz, this.metres, rides); (this.water.u.uFoamAt!.value as Vector4).copy(this.at.value); this.water.u.uFoam!.value = null;
    const auto = r.autoClear; r.autoClear = false; r.setRenderTarget(this.a); r.render(this.wave, this.cam);
    if (this.count) { this.geo.instanceCount = this.count; for (const t of [this.shape, this.kind, this.turn]) t.needsUpdate = true; r.render(this.marks, this.cam); }
    r.autoClear = auto; this.count = 0; this.water.u.uFoam!.value = this.a.texture;
  }
  /** Ages the picture quickly, for the first moment and after a jump. */
  forget(): void { this.mx = NaN; }
}
