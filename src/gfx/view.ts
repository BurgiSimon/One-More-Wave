// Puts the picture together: scene, soft light around bright things, tone, and
// how many pixels the device can afford.

import { HalfFloatType, LinearFilter, PerspectiveCamera, RGBAFormat, Scene, WebGLRenderer, WebGLRenderTarget, Vector2, type Texture } from 'three';
import { Brake, CALMED } from './brake.ts';
import { Linger, LINGERED } from './linger.ts';
import { pass, passMaterial, type Shared } from './shared.ts';

const LEVELS = 5;
/** GLSL: `shown(uv, at)`: the finished colour of the scene at `uv`, for a place `at` of the picture, where its edges darken. */
const SHOWN = /* glsl */ `uniform sampler2D uTex, uSoft; uniform float uVignette, uFade; uniform vec2 uSize;
vec3 tone(vec3 c) { return mix(c, .8 + .2 * tanh((c - .8) / .2), step(.8, c)); } // colours stay as they were chosen, only the brightest are bent
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 shown(vec2 uv, vec2 at) { vec3 c = texture(uTex, uv).rgb + texture(uSoft, uv).rgb * .12; vec2 q = (at - .5) * vec2(min(uSize.x / uSize.y, 1.9) * .62, 1.); float v = smoothstep(.35, 1.05, length(q) * 1.45);
  c = mix(c, c * mix(vec3(.55, .60, .78), vec3(.9), .25), v * uVignette); c = srgb(tone(max(c, 0.))); float grey = dot(c, vec3(.3, .55, .15)); c = max(mix(vec3(grey), c, 1.07), 0.); c = mix(c, c * c * (3. - 2. * c), .16); /* a little more body: a soft S, a touch of colour */ return mix(c, vec3(0.), uFade); }
vec3 shown(vec2 uv) { return shown(uv, uv); }
`;

export class View {
  readonly renderer: WebGLRenderer; readonly scene = new Scene(); readonly camera = new PerspectiveCamera(52, 1, 0.12, 20000);
  /** Real pixels per CSS pixel; the governor changes it. */
  scale = 1; samples = 4; width = 1; height = 1;
  /** 0..1: under water, and how much the edges darken. */
  readonly look = { under: { value: 0 }, vignette: { value: 0.18 }, fade: { value: 0 }, /** 1 while the beach leads the eye. */ led: { value: 0 }, /** 1 a new picture stands at once; less: so much of its light comes through and the rest is still that of the old ones, as through a lens that has just been under water. */ fresh: { value: 1 } };
  private target: WebGLRenderTarget | null = null; private readonly glow: WebGLRenderTarget[] = [];
  private readonly down; private readonly up; private readonly last; private readonly brake; private readonly linger;
  constructor(canvas: HTMLCanvasElement, s: Shared) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false }); this.renderer.autoClear = true; this.renderer.info.autoReset = false;
    this.down = passMaterial(s, /* glsl */ `uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst; vec3 t(vec2 o) { vec3 c = min(texture(uTex, vUv + o * uPx).rgb, vec3(12.)); if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1., 2., l); c /= 1. + l * .12; } return c; }
      void main() { vec3 c = t(vec2(0.)) * .25 + (t(vec2(-1.)) + t(vec2(1.)) + t(vec2(1., -1.)) + t(vec2(-1., 1.))) * .1875; outColor = vec4(c, 1.); }`, { uTex: { value: null }, uPx: { value: new Vector2() }, uFirst: { value: 0 } });
    this.up = passMaterial(s, /* glsl */ `uniform sampler2D uTex, uMore; uniform vec2 uPx; uniform float uMix; void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += texture(uMore, vUv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.; outColor = vec4(texture(uTex, vUv).rgb + c * uMix, 1.); }`, { uTex: { value: null }, uMore: { value: null }, uPx: { value: new Vector2() }, uMix: { value: 0.9 } });
    const reads = { uTex: { value: null }, uSoft: { value: null }, uVignette: this.look.vignette, uFade: this.look.fade, uSize: { value: new Vector2() } }, uBrake = { value: null }; this.brake = new Brake(s, SHOWN, reads, this.look.under, this.look.led); this.linger = new Linger(s, SHOWN, { ...reads, uBrake });
    this.last = passMaterial(s, /* glsl */ `${SHOWN}${CALMED}${LINGERED}uniform float uUnder;
      void main() { vec2 uv = vUv; if (uUnder > .01) uv += uUnder * .006 * vec2(sin(uv.y * 17. + uT * 2.1), cos(uv.x * 13. + uT * 1.7));
        outColor = vec4(lingered(calmed(shown(uv, vUv))) + (hash(gl_FragCoord.xy + floor(uT * 12.) * 7.31) - .5) * .012, 1.); }`, { ...reads, ...this.linger.uniforms, uBrake, uUnder: this.look.under });
  }
  /** The last picture before the soft light, for whoever wants to know how bright a place is. */ get frame(): Texture | null { return this.target?.texture ?? null; }
  /** Fits the picture to a box of CSS pixels. */
  resize(w: number, h: number): void {
    const W = Math.max(2, Math.round(w * this.scale)), H = Math.max(2, Math.round(h * this.scale)); if (W === this.width && H === this.height && this.target?.samples === this.samples) return; this.width = W; this.height = H;
    this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.target?.dispose(); for (const g of this.glow) g.dispose(); this.glow.length = 0; this.brake.resize(W, H); this.linger.resize(W, H);
    this.target = new WebGLRenderTarget(W, H, { type: HalfFloatType, format: RGBAFormat, samples: this.samples, minFilter: LinearFilter, magFilter: LinearFilter });
    for (let i = 1; i <= LEVELS; i++) this.glow.push(new WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter })), this.glow.push(new WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter }));
  }
  /** Lets the graphics card prepare everything in the scene, also what is hidden, so that nothing stops the picture when it first appears. Ends after `most` seconds whatever happens. */
  prepare(most = 4): Promise<void> {
    const { renderer: r } = this; r.setRenderTarget(this.target); const all = r.compileAsync(this.scene, this.camera).then(() => {}, () => {}); r.setRenderTarget(null); // the target is part of what a shader is made for
    return Promise.race([all, new Promise<void>((done) => setTimeout(done, most * 1000))]);
  }
  /** Draws the picture, `dt` seconds after the last one. */
  draw(dt: number): void {
    const { renderer: r, target, glow } = this; if (!target) return; this.linger.before(r, this.look.fresh.value); r.setRenderTarget(target); r.render(this.scene, this.camera);
    let from = target; for (let i = 0; i < LEVELS; i++) { const to = glow[i * 2]!, u = this.down.uniforms; u.uTex!.value = from.texture; (u.uPx!.value as Vector2).set(1 / from.width, 1 / from.height); u.uFirst!.value = i ? 0 : 1; pass(r, this.down, to); from = to; }
    let more = glow[(LEVELS - 1) * 2]!; for (let i = LEVELS - 2; i >= 0; i--) { const to = glow[i * 2 + 1]!, u = this.up.uniforms; u.uTex!.value = glow[i * 2]!.texture; u.uMore!.value = more.texture; (u.uPx!.value as Vector2).set(1 / more.width, 1 / more.height); pass(r, this.up, to); more = to; }
    const u = this.last.uniforms; u.uTex!.value = target.texture; u.uSoft!.value = more.texture; (u.uSize!.value as Vector2).set(this.width, this.height); u.uBrake!.value = this.brake.step(r, dt); this.linger.step(r); pass(r, this.last, null);
  }
}
