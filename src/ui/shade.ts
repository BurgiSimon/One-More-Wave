// How light the picture is behind words, and what that asks for: ink, paper, or
// paper on a soft shade of ink. A very small copy of the finished picture is read
// back a few times a second, without waiting for it. Rules:
// design/ux/interaction-patterns.md, "Shade" and "Place name".

import { LinearFilter, RGBAFormat, UnsignedByteType, WebGLRenderTarget, type ShaderMaterial, type Texture, type WebGLRenderer } from 'three';
import data from '../../data/words.json' with { type: 'json' };
import { clamp } from '../core/math.ts';
import type { Moment, Part } from '../game/moment.ts';
import { pass, passMaterial, type Shared } from '../gfx/shared.ts';

const S = data.shade;
/** Size of the copy. */
export const COLS = 32, ROWS = 18;
/** What stands behind a box: luminance 0..1 of its darkest and lightest part, and the grey (0..255) that 95 of 100 parts stay under. */
export interface Behind { dark: number; light: number; p95: number }
export type Tone = 'ink' | 'paper' | 'shade';

/** Luminance of a screen colour, each part 0..1: how WCAG counts it. */
export function luminance(r: number, g: number, b: number): number { const f = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
/** Contrast of two luminances, 1 to 21. */
export const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const INK = luminance(11 / 255, 36 / 255, 48 / 255), PAPER = luminance(1, 246 / 255, 230 / 255);

/** How strong the shade behind paper words must be over grey `g`: just enough for 4.5:1. */
export const shadeFor = (g: number): number => (g <= S.ink ? S.least : clamp((g - S.grey) / (g - S.ink), S.least, S.most));
/** What a grey becomes under a shade. */
export const shaded = (g: number, alpha: number): number => g + (S.ink - g) * alpha;
/** Ink or paper for big words that stand free in the picture: always 3:1. */
export const toneFor = (b: Behind): Tone => (b.light <= S.paperUnder ? 'paper' : b.dark >= S.inkOver ? 'ink' : 'shade');

/** Do big words of this tone still stand out from what is behind them? Those on a shade always do: it follows. */
export const stands = (tone: Tone, b: Behind): boolean => tone === 'shade' || (tone === 'ink' ? b.dark >= S.inkOver : b.light <= S.paperUnder);
/** The tone of words that stand there already: paper gets its shade where it no longer stands out; ink stays ink, `litFor` helps it. So no word turns from dark to light while it is read. */
export const toneThen = (tone: Tone, b: Behind): Tone => (tone === 'paper' && !stands(tone, b) ? 'shade' : tone);
/** How strong the light around ink words must be, 0 to 1: over a clear sky none, all of it where something dark (the crown of a palm) comes behind them. */
export const litFor = (b: Behind): number => clamp((S.litFrom - b.dark) / (S.litFrom - S.inkOver), 0, 1);

/** Reads a box out of a copy: rows from the bottom up, four bytes a place (mean colour, grey of the lighter parts), box in shares of the picture from top left. */
export function behind(copy: ArrayLike<number>, x: number, y: number, w: number, h: number): Behind {
  const i0 = clamp(Math.floor(x * COLS), 0, COLS - 1), i1 = clamp(Math.ceil((x + w) * COLS) - 1, i0, COLS - 1), j0 = clamp(Math.floor(y * ROWS), 0, ROWS - 1), j1 = clamp(Math.ceil((y + h) * ROWS) - 1, j0, ROWS - 1); let n = 0, dark = 1, light = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = ((ROWS - 1 - j) * COLS + i) * 4, high = copy[o + 3]!; dark = Math.min(dark, luminance(copy[o]! / 255, copy[o + 1]! / 255, copy[o + 2]! / 255)); light = Math.max(light, luminance(high / 255, high / 255, high / 255)); sorted[n++] = high; }
  const part = sorted.subarray(0, n).sort(); return { dark, light, p95: part[Math.min(n - 1, Math.floor(n * 0.95))]! };
}
const sorted = new Float32Array(COLS * ROWS);

// The last pass of the picture adds the soft light, bends and encodes the colours; the copy does the same, and looks at 64 places in each of its own.
// Colour is their mean; the fourth number is the grey of the lighter ones, so glints on dark water count.
const SMALL = /* glsl */ `uniform sampler2D uTex; uniform float uFade;
float grey(float l) { return l <= .0031308 ? l * 12.92 : 1.055 * pow(l, 1. / 2.4) - .055; }
vec3 at(int i, int j) { return max(texture(uTex, vUv + (vec2(float(i), float(j)) / 8. - .4375) / vec2(${COLS}., ${ROWS}.)).rgb, 0.); }
void main() { vec3 sum = vec3(0.), soft = vec3(0.); float high = 0.;
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) { vec3 c = min(at(i, j), vec3(12.)); soft += c * smoothstep(1., 2., max(c.r, max(c.g, c.b))); }
  for (int j = 0; j < 8; j++) for (int i = 0; i < 8; i++) { vec3 c = at(i, j) + soft / 64. * .12; c = mix(c, .8 + .2 * tanh((c - .8) / .2), step(.8, c)) * (1. - uFade); sum += c; float l = dot(c, vec3(.2126, .7152, .0722)); high += l * l * l * l * l; }
  vec3 c = sum / 64.; outColor = vec4(grey(c.r), grey(c.g), grey(c.b), grey(pow(high / 64., .2))); }`;

/** Keeps the small copy. Add it to the parts after the picture: it copies the one just drawn. */
export class Shade implements Part {
  private readonly renderer: WebGLRenderer; private readonly frame: () => Texture | null; private readonly small: ShaderMaterial; private readonly target = new WebGLRenderTarget(COLS, ROWS, { type: UnsignedByteType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  private readonly next = new Uint8Array(COLS * ROWS * 4); private readonly copy = new Uint8Array(COLS * ROWS * 4); private known = false; private busy = false; private wait = 0;
  /** `frame` gives the picture as it was drawn last, before the last pass bends its colours. */
  constructor(renderer: WebGLRenderer, shared: Shared, frame: () => Texture | null) { this.renderer = renderer; this.frame = frame; this.small = passMaterial(shared, SMALL, { uTex: { value: null }, uFade: { value: 0 } }); }
  update(m: Moment): void {
    this.wait -= m.dt; if (this.wait > 0 || this.busy) return; const t = this.frame(); if (!t) return; this.wait = 1 / S.times; this.busy = true; const r = this.renderer; this.small.uniforms.uTex!.value = t; pass(r, this.small, this.target); r.setRenderTarget(null);
    r.readRenderTargetPixelsAsync(this.target, 0, 0, COLS, ROWS, this.next).then(() => { this.copy.set(this.next); this.known = true; }).catch(() => { this.known = false; }).finally(() => { this.busy = false; });
  }
  /** What stands behind a box of the picture, shares from top left. White when nobody knows yet: words then stand on the strongest shade. */
  readonly bright = (x: number, y: number, w: number, h: number): Behind => (this.known ? behind(this.copy, x, y, w, h) : { dark: 0, light: 1, p95: 255 });
  dispose(): void { this.target.dispose(); this.small.dispose(); }
}
