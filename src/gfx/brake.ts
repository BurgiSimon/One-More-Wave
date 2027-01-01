// A brake against flashing. A coarse grid of square cells follows how bright each place of the finished picture is. Where that swings to and fro too
// often, the picture follows only what goes beyond a little play, so the swings shrink until they are no flashes any more. One change, however great,
// passes untouched: a cut, a cloud of spray, the crest that comes down; so does what sparkles in a small part of the picture, like the sun on the water. Limit and how it is counted: design/accessibility-requirements.md, row 2. Numbers: data/lens.json, brake.

import { HalfFloatType, LinearFilter, NearestFilter, RGBAFormat, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import LENS from '../../data/lens.json' with { type: 'json' };
import { clamp } from '../core/math.ts';
import { pass, passMaterial, type Shared, type Uniforms } from './shared.ts';

const B = LENS.brake, num = (n: number): string => n.toFixed(4), vec = (v: readonly number[]): string => `vec3(${v.map(num).join(', ')})`;
/** Counts how often a light `v` turns round: edge: the furthest it went since it last did; way: where it goes. */
const turned = (v: string, step: number): string => `float high = way >= 0. ? max(edge, ${v}) : edge, low = way <= 0. ? min(edge, ${v}) : edge;
  if (way >= 0. && high - ${v} >= ${num(step)}) { way = -1.; edge = ${v}; count += 1.; } else if (way <= 0. && ${v} - low >= ${num(step)}) { way = 1.; edge = ${v}; count += 1.; } else { edge = way > 0. ? high : way < 0. ? low : edge; }
  turn = way * (count + 1.);`;
/** What one cell does in one picture; GLSL, and JavaScript too but for the word `float`, so the tests run this very text.
 *  light, was: how bright it is drawn, now and the picture before; held: how bright it is shown; turn: which way that goes, and one more than how many turns it remembers; stir: how much is going on in the cell; near: the turns it and its neighbours remember; gate: 0 while little of the picture flashes, 1 when much does; under: how far the eye is under water. There the brake only dims and lifts nothing: foam stands so bright against the deep that its old light would hang beside it in steps; led: 1 while the beach leads the eye: up into the sky and down to the fire, one swing and then a still picture. There the brake rests, or hut and hill would hang in the sky, and it remembers none of that swing, or grey mist would lie on calm water once the eye is hers again; what keeps that swing from flashing is light that lingers (linger.ts). */
export const RULE = /* glsl */ `
  float way = sign(turn), count = max(abs(turn) - 1., 0.) * exp(-dt / ${num(B.memory)}) * (1. - led); stir = stir * exp(-dt / ${num(B.rest)}) + abs(light - was);
  float play = min(min(max(near * exp(-dt / ${num(B.memory)}) - ${num(B.from)}, 0.) * ${num(B.per)}, stir * ${num(B.share)}), ${num(B.most)}) * gate * (1. - led);
  held = clamp(held, light - ${num(1 - B.up)} * play, light + ${num(B.up)} * play * (1. - under));
  ${turned('held', B.step)}
`;
/** The same count for the light as it is drawn: what the gate asks. */
export const WATCH = /* glsl */ `
  float way = sign(turn), count = max(abs(turn) - 1., 0.) * exp(-dt / ${num(B.memory)}) * (1. - led);
  ${turned('light', 0.1)}
`;
/** How far a cell counts as flashing, by the turns it remembers; and how far the gate opens, by the share of such cells. */
export const FLASHING = `smoothstep(${num(B.busy[0]!)}, ${num(B.busy[1]!)}, max(abs(turn) - 1., 0.))`, GATE = `smoothstep(${num(B.crowd[0]!)}, ${num(B.crowd[1]!)}, crowd)`;
const GLOW = /* glsl */ `const vec3 EYE = vec3(.2126, .7152, .0722); vec3 linear(vec3 c) { return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }\n`;
/** GLSL: `calmed(c)`: a colour of the finished picture as the brake wants it. White that is dimmed goes into blue shade, as foam and sky do, and a colour keeps its own; what is lifted gets a little mist. It is laid over the picture smoothly, over four cells each way, so that no cell can be seen. Needs `uBrake` and `srgb()`. */
export const CALMED = /* glsl */ `${GLOW}uniform sampler2D uBrake;
vec2 soft(vec2 uv) { vec2 n = vec2(textureSize(uBrake, 0)), p = uv * n - .5, f = fract(p), i = floor(p), g = 1. - f, a = g * g * g / 6., b = (4. - 6. * f * f + 3. * f * f * f) / 6., c = (4. - 6. * g * g + 3. * g * g * g) / 6., d = f * f * f / 6., s = a + b, t = c + d, u = (i - .5 + b / s) / n, v = (i + 1.5 + d / t) / n;
  return (texture(uBrake, u).rg * s.x + texture(uBrake, vec2(v.x, u.y)).rg * t.x) * s.y + (texture(uBrake, vec2(u.x, v.y)).rg * s.x + texture(uBrake, v).rg * t.x) * t.y; }
vec3 calmed(vec3 c) { vec2 k = soft(vUv); if (k.x > .998 && k.y < .002) return c; vec3 a = linear(c), b = a * pow(vec3(max(k.x, .01)), mix(vec3(1.), ${vec(B.shade)}, min(c.r, min(c.g, c.b)) / max(max(c.r, max(c.g, c.b)), .001))); return srgb(min(b * (dot(a, EYE) * k.x / max(dot(b, EYE), .00001)) + ${vec(B.mist)} * k.y / dot(${vec(B.mist)}, EYE), 1.)); }
`;
/** Cells across and down a picture: square, so many on its shorter side. */
export const cells = (w: number, h: number): readonly [number, number] => (w < h ? [B.cells, Math.round((B.cells * h) / w)] : [Math.round((B.cells * w) / h), B.cells]);

export class Brake {
  private readonly light; private readonly crowd; private readonly state; private readonly field; private readonly gate = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter }); private now: WebGLRenderTarget | null = null; private was: WebGLRenderTarget | null = null; private held: WebGLRenderTarget | null = null; private next: WebGLRenderTarget | null = null; private out: WebGLRenderTarget | null = null;
  /** `shown`: GLSL with a function `vec3 shown(vec2 uv)`, the finished picture at a place; `uniforms`: what it reads; `under`: how far the eye is under water; `led`: 1 while the beach leads it. */
  constructor(s: Shared, shown: string, uniforms: Uniforms, under: { readonly value: number }, led: { readonly value: number }) {
    this.light = passMaterial(s, /* glsl */ `${shown}${GLOW}uniform sampler2D uWas; uniform vec2 uCells; uniform float uDt, uLed; uniform int uTaps; void main() { vec2 cell = floor(gl_FragCoord.xy); float n = float(uTaps), sum = 0.; for (int j = 0; j < uTaps; j++) for (int i = 0; i < uTaps; i++) sum += dot(linear(shown((cell + (vec2(i, j) + .5) / n) / uCells)), EYE); sum /= n * n; vec4 past = texelFetch(uWas, ivec2(cell), 0); float light = sum > 0. && sum < 2. ? sum : 0., edge = past.g, turn = past.b, dt = uDt, led = uLed; ${WATCH} outColor = vec4(light, edge, turn, 1.); }`, { ...uniforms, uWas: { value: null }, uDt: { value: 0 }, uLed: led, uCells: { value: new Vector2() }, uTaps: { value: 8 } });
    this.crowd = passMaterial(s, /* glsl */ `uniform sampler2D uNow; void main() { ivec2 n = textureSize(uNow, 0); float crowd = 0.; for (int y = 0; y < n.y; y++) for (int x = 0; x < n.x; x++) { float turn = texelFetch(uNow, ivec2(x, y), 0).b; crowd += ${FLASHING}; } crowd /= float(n.x * n.y); outColor = vec4(${GATE}, crowd, 0., 1.); }`, { uNow: { value: null } });
    this.state = passMaterial(s, /* glsl */ `uniform sampler2D uNow, uWas, uHeld, uGate; uniform float uDt, uUnder, uLed; float turns(ivec2 p) { return max(abs(texelFetch(uHeld, clamp(p, ivec2(0), textureSize(uHeld, 0) - 1), 0).b) - 1., 0.); }
      void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 cell = texelFetch(uHeld, p, 0); float held = cell.r, edge = cell.g, turn = cell.b, stir = cell.a, light = texelFetch(uNow, p, 0).r, was = texelFetch(uWas, p, 0).r, dt = uDt, gate = texelFetch(uGate, ivec2(0), 0).r, under = uUnder, led = uLed, near = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) near += turns(p + ivec2(x, y)) * float((2 - abs(x)) * (2 - abs(y))) / 16.; ${RULE} outColor = vec4(held, edge, turn, stir); }`, { uNow: { value: null }, uWas: { value: null }, uHeld: { value: null }, uGate: { value: this.gate.texture }, uDt: { value: 0 }, uUnder: under, uLed: led });
    this.field = passMaterial(s, /* glsl */ `uniform sampler2D uNow, uHeld; void main() { ivec2 p = ivec2(gl_FragCoord.xy); float light = texelFetch(uNow, p, 0).r, held = texelFetch(uHeld, p, 0).r; outColor = vec4(min(held / max(light, .001), 1.), max(held - light, 0.), 0., 1.); }`, { uNow: { value: null }, uHeld: { value: null } });
  }
  /** Fits the grid to a picture; what it remembered is gone. */
  resize(w: number, h: number): void {
    const [c, r] = cells(w, h), make = (smooth: boolean): WebGLRenderTarget => new WebGLRenderTarget(c, r, { type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: smooth ? LinearFilter : NearestFilter, magFilter: smooth ? LinearFilter : NearestFilter });
    for (const t of [this.now, this.was, this.held, this.next, this.out]) t?.dispose(); this.now = make(false); this.was = make(false); this.held = make(false); this.next = make(false); this.out = make(true); const u = this.light.uniforms; (u.uCells!.value as Vector2).set(c, r); u.uTaps!.value = clamp(Math.ceil(Math.min(w / c, h / r) / 2), 2, B.taps);
  }
  /** Looks at the picture that is about to be shown, `dt` seconds after the last one. Returns what `calmed` needs. */
  step(r: WebGLRenderer, dt: number): Texture {
    const light = this.was!, { now: was, held, next, out } = this; this.now = light; this.was = was; this.held = next; this.next = held;
    dt = clamp(dt, 0, 0.1); const l = this.light.uniforms; l.uWas!.value = was!.texture; l.uDt!.value = dt; pass(r, this.light, light); this.crowd.uniforms.uNow!.value = light.texture; pass(r, this.crowd, this.gate); const u = this.state.uniforms; u.uNow!.value = light.texture; u.uWas!.value = was!.texture; u.uHeld!.value = held!.texture; u.uDt!.value = dt; pass(r, this.state, next);
    const f = this.field.uniforms; f.uNow!.value = light.texture; f.uHeld!.value = next!.texture; pass(r, this.field, out); return out!.texture;
  }
}
