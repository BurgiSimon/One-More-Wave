// What lingers of the old picture while the lens is wet: after a dive, and while the eye goes through a wall of the wave. And at the beach, while it swings up into the sky or down from it. Only its light and its colours do,
// on a coarse grid; the lines of the new picture stand at once. So nothing flashes, and nothing, least of all
// she herself, stands in the picture twice. When, and how long: `comes` in src/lens/lens.ts. Numbers: data/lens.json, wet.

import { HalfFloatType, LinearFilter, RGBAFormat, Vector2, WebGLRenderTarget, type WebGLRenderer } from 'three';
import LENS from '../../data/lens.json' with { type: 'json' };
import { CALMED, cells } from './brake.ts';
import { pass, passMaterial, type Shared, type Uniforms } from './shared.ts';

const W = LENS.wet;
/** What one cell keeps in one picture. fresh: how much of the new one comes through; kept: what lingers; blurred: the new picture, as coarse. GLSL, and JavaScript too, as in brake.ts. */
export const KEEPS = /* glsl */ `kept = kept + (blurred - kept) * fresh;`;
/** What is shown at one place. lines: the new picture there, sharp; kept, blurred: as above. */
export const SHOWS = /* glsl */ `lines = kept + (lines - blurred) * max(fresh, ${W.lines.toFixed(3)});`;
/** GLSL: `lingered(c)`: a colour of the new picture with what lingers of the old ones. */
export const LINGERED = /* glsl */ `uniform sampler2D uKept, uBlurred; uniform float uFresh; vec3 lingered(vec3 lines) { if (uFresh < 1.) { float fresh = uFresh; vec3 kept = texture(uKept, vUv).rgb, blurred = texture(uBlurred, vUv).rgb; ${SHOWS} } return lines; }\n`;

export class Linger {
  /** For the pass that reads `lingered`. */ readonly uniforms = { uKept: { value: null as WebGLRenderTarget['texture'] | null }, uBlurred: { value: null as WebGLRenderTarget['texture'] | null }, uFresh: { value: 1 } };
  private readonly blur; private readonly keep; private blurred: WebGLRenderTarget | null = null; private kept: WebGLRenderTarget | null = null; private next: WebGLRenderTarget | null = null; private wet = false; /** A picture of this size has been drawn. */ private drawn = false;
  /** `shown`: GLSL with a function `vec3 shown(vec2 uv)`, the finished picture at a place; `uniforms`: what it and `calmed` read. */
  constructor(s: Shared, shown: string, uniforms: Uniforms) {
    this.blur = passMaterial(s, /* glsl */ `${shown}${CALMED}uniform vec2 uCells; void main() { vec3 sum = vec3(0.); float all = 0.; for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) { vec2 o = (vec2(i, j) - 3.5) / 4., w = 1. - abs(o); sum += calmed(shown(clamp(vUv + o / uCells, 0., 1.))) * w.x * w.y; all += w.x * w.y; } outColor = vec4(sum / all, 1.); }`, { ...uniforms, uCells: { value: new Vector2() } });
    this.keep = passMaterial(s, /* glsl */ `uniform sampler2D uKept, uBlurred; uniform float uFresh; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec3 kept = texelFetch(uKept, p, 0).rgb, blurred = texelFetch(uBlurred, p, 0).rgb; float fresh = uFresh; ${KEEPS} outColor = vec4(kept, 1.); }`, this.uniforms);
  }
  /** Fits the grid to a picture; what it kept is gone. */
  resize(w: number, h: number): void {
    const [c, r] = cells(w, h), make = (): WebGLRenderTarget => new WebGLRenderTarget(c, r, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });
    for (const t of [this.blurred, this.kept, this.next]) t?.dispose(); this.blurred = make(); this.kept = make(); this.next = make(); this.wet = this.drawn = false; (this.blur.uniforms.uCells!.value as Vector2).set(c, r);
  }
  /** Before the new picture is drawn, as long as the old one still stands there: that is what lingers from the first moment on. `fresh`: 1 nothing lingers. */
  before(r: WebGLRenderer, fresh: number): void { this.uniforms.uFresh.value = fresh; if (fresh >= 1) this.wet = false; else if (!this.wet && this.drawn) { this.wet = true; pass(r, this.blur, this.kept); } }
  /** With the new picture drawn: gets ready what `lingered` reads. */
  step(r: WebGLRenderer): void {
    if (this.uniforms.uFresh.value >= 1 && this.drawn) return; if (!this.wet) pass(r, this.blur, this.kept); this.wet = this.drawn = true; // the first picture goes through it once, so that no shader has to be made when she falls
    const u = this.uniforms, { kept, next } = this; pass(r, this.blur, this.blurred); u.uKept.value = kept!.texture; u.uBlurred.value = this.blurred!.texture; pass(r, this.keep, next); this.kept = next; this.next = kept; u.uKept.value = next!.texture;
  }
}
