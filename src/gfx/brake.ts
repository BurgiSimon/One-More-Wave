// A brake against flashing. A coarse grid of square cells follows how bright each place of the finished picture is. Where that swings to and fro too
// often, the picture follows only what goes beyond a little play, so the swings shrink until they are no flashes any more. One change, however great,
// passes untouched: a cut, a cloud of spray, the crest that comes down. Limit and how it is counted: design/accessibility-requirements.md, row 2. Numbers: data/lens.json, brake.

import { HalfFloatType, LinearFilter, NearestFilter, RGBAFormat, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import LENS from '../../data/lens.json' with { type: 'json' };
import { clamp } from '../core/math.ts';
import { pass, passMaterial, type Shared, type Uniforms } from './shared.ts';

const B = LENS.brake, num = (n: number): string => n.toFixed(4), vec = (v: readonly number[]): string => `vec3(${v.map(num).join(', ')})`;
/** What one cell does in one picture; GLSL, and JavaScript too but for the word `float`, so the tests run this very text.
 *  held: how bright the cell is shown; light, was: how bright it is drawn, now and the picture before; edge: the furthest it went since it last turned round; turn: which way it goes, and one more than how many turns it remembers; stir: how much is going on in it; near: the turns it and its neighbours remember. */
export const RULE = /* glsl */ `
  float way = sign(turn), count = max(abs(turn) - 1., 0.) * exp(-dt / ${num(B.memory)}); stir = stir * exp(-dt / ${num(B.rest)}) + abs(light - was);
  float play = min(min(max(near * exp(-dt / ${num(B.memory)}) - ${num(B.from)}, 0.) * ${num(B.per)}, stir * ${num(B.share)}), ${num(B.most)});
  held = clamp(held, light - ${num(1 - B.up)} * play, light + ${num(B.up)} * play);
  float high = way >= 0. ? max(edge, held) : edge, low = way <= 0. ? min(edge, held) : edge;
  if (way >= 0. && high - held >= ${num(B.step)}) { way = -1.; edge = held; count += 1.; } else if (way <= 0. && held - low >= ${num(B.step)}) { way = 1.; edge = held; count += 1.; } else { edge = way > 0. ? high : way < 0. ? low : edge; }
  turn = way * (count + 1.);
`;
const GLOW = /* glsl */ `const vec3 EYE = vec3(.2126, .7152, .0722); vec3 linear(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }\n`;
/** GLSL: `calmed(c)`: a colour of the finished picture as the brake wants it. White that is dimmed goes into blue shade, as foam and sky do, and a colour keeps its own; what is lifted gets a little mist. Needs `uBrake` and `srgb()`. */
export const CALMED = /* glsl */ `${GLOW}uniform sampler2D uBrake;
vec3 calmed(vec3 c) { vec2 k = texture(uBrake, vUv).rg; if (k.x > .998 && k.y < .002) return c; vec3 a = linear(c), b = a * pow(vec3(max(k.x, .01)), mix(vec3(1.), ${vec(B.shade)}, min(c.r, min(c.g, c.b)) / max(max(c.r, max(c.g, c.b)), .001))); return srgb(min(b * (dot(a, EYE) * k.x / max(dot(b, EYE), .00001)) + ${vec(B.mist)} * k.y / dot(${vec(B.mist)}, EYE), 1.)); }
`;
/** Cells across and down a picture: square, so many on its shorter side. */
export const cells = (w: number, h: number): readonly [number, number] => (w < h ? [B.cells, Math.round((B.cells * h) / w)] : [Math.round((B.cells * w) / h), B.cells]);

export class Brake {
  private readonly light; private readonly state; private readonly field; private now: WebGLRenderTarget | null = null; private was: WebGLRenderTarget | null = null; private held: WebGLRenderTarget | null = null; private next: WebGLRenderTarget | null = null; private out: WebGLRenderTarget | null = null;
  /** `shown`: GLSL with a function `vec3 shown(vec2 uv)`, the finished picture at a place; `uniforms`: what it reads. */
  constructor(s: Shared, shown: string, uniforms: Uniforms) {
    this.light = passMaterial(s, /* glsl */ `${shown}${GLOW}uniform vec2 uCells; uniform int uTaps; void main() { vec2 cell = floor(gl_FragCoord.xy); float n = float(uTaps), sum = 0.; for (int j = 0; j < uTaps; j++) for (int i = 0; i < uTaps; i++) sum += dot(linear(shown((cell + (vec2(i, j) + .5) / n) / uCells)), EYE); sum /= n * n; outColor = vec4(sum > 0. && sum < 2. ? sum : 0.); }`, { ...uniforms, uCells: { value: new Vector2() }, uTaps: { value: 8 } });
    this.state = passMaterial(s, /* glsl */ `uniform sampler2D uNow, uWas, uHeld; uniform float uDt; float turns(ivec2 p) { return max(abs(texelFetch(uHeld, clamp(p, ivec2(0), textureSize(uHeld, 0) - 1), 0).b) - 1., 0.); }
      void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 cell = texelFetch(uHeld, p, 0); float held = cell.r, edge = cell.g, turn = cell.b, stir = cell.a, light = texelFetch(uNow, p, 0).r, was = texelFetch(uWas, p, 0).r, dt = uDt, near = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) near += turns(p + ivec2(x, y)) * float((2 - abs(x)) * (2 - abs(y))) / 16.; ${RULE} outColor = vec4(held, edge, turn, stir); }`, { uNow: { value: null }, uWas: { value: null }, uHeld: { value: null }, uDt: { value: 0 } });
    this.field = passMaterial(s, /* glsl */ `uniform sampler2D uNow, uHeld; void main() { ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(uNow, 0) - 1; vec2 sum = vec2(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(p + ivec2(x, y), ivec2(0), last); float light = texelFetch(uNow, q, 0).r, held = texelFetch(uHeld, q, 0).r; sum += vec2(min(held / max(light, .001), 1.), max(held - light, 0.)) * float((2 - abs(x)) * (2 - abs(y))) / 16.; } outColor = vec4(sum, 0., 1.); }`, { uNow: { value: null }, uHeld: { value: null } });
  }
  /** Fits the grid to a picture; what it remembered is gone. */
  resize(w: number, h: number): void {
    const [c, r] = cells(w, h), make = (smooth: boolean): WebGLRenderTarget => new WebGLRenderTarget(c, r, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: smooth ? LinearFilter : NearestFilter, magFilter: smooth ? LinearFilter : NearestFilter });
    for (const t of [this.now, this.was, this.held, this.next, this.out]) t?.dispose(); this.now = make(false); this.was = make(false); this.held = make(false); this.next = make(false); this.out = make(true); const u = this.light.uniforms; (u.uCells!.value as Vector2).set(c, r); u.uTaps!.value = clamp(Math.ceil(Math.min(w / c, h / r) / 2), 2, B.taps);
  }
  /** Looks at the picture that is about to be shown, `dt` seconds after the last one. Returns what `calmed` needs. */
  step(r: WebGLRenderer, dt: number): Texture {
    const light = this.was!, { now: was, held, next, out } = this; this.now = light; this.was = was; this.held = next; this.next = held;
    pass(r, this.light, light); const u = this.state.uniforms; u.uNow!.value = light.texture; u.uWas!.value = was!.texture; u.uHeld!.value = held!.texture; u.uDt!.value = clamp(dt, 0, 0.1); pass(r, this.state, next);
    const f = this.field.uniforms; f.uNow!.value = light.texture; f.uHeld!.value = next!.texture; pass(r, this.field, out); return out!.texture;
  }
}
