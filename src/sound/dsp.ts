// Small tools for making sound out of numbers: decibels, pitch, noise, filters.
// No Web Audio in here, so everything runs and is tested in plain Node.

import { clamp, TAU } from '../core/math.ts';
import type { Rng } from '../core/rng.ts';

/** Decibels to a factor, and back. */
export const db = (x: number): number => 10 ** (x / 20);
export const toDb = (x: number): number => 20 * Math.log10(Math.max(1e-9, x));
/** Hertz of a note number; 69 is A4. */
export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
/** Chance around 0 with a spread of 1. */
export const gauss = (r: Rng): number => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());

export type Colour = 'white' | 'pink' | 'brown';
/** Endless noise. Pink falls 3 dB an octave, brown 6. */
export class Noise {
  private readonly rnd: Rng; private readonly colour: Colour; private a = 0; private b = 0; private c = 0;
  constructor(rnd: Rng, colour: Colour) { this.rnd = rnd; this.colour = colour; }
  next(): number {
    const w = this.rnd() * 2 - 1; if (this.colour === 'white') return w;
    if (this.colour === 'brown') return (this.a = 0.9965 * this.a + w * 0.0592);
    this.a = 0.99765 * this.a + w * 0.099046; this.b = 0.963 * this.b + w * 0.2965164; this.c = 0.57 * this.c + w * 1.0526913; return (this.a + this.b + this.c + w * 0.1848) * 0.25;
  }
  /** Fills the first `n` places of `d`. */
  fill(d: Float32Array, n: number): void {
    const { rnd } = this; let { a, b, c } = this;
    if (this.colour === 'white') for (let i = 0; i < n; i++) d[i] = rnd() * 2 - 1; else if (this.colour === 'brown') for (let i = 0; i < n; i++) d[i] = a = 0.9965 * a + (rnd() * 2 - 1) * 0.0592;
    else for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; d[i] = (a + b + c + w * 0.1848) * 0.25; }
    this.a = a; this.b = b; this.c = c;
  }
}

export type Shape = 'lp' | 'hp' | 'bp' | 'pk';
/** The filter every mixing desk has. Low and high pass are Butterworth unless `q` says otherwise. */
export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0; private readonly shape: Shape; private readonly rate: number;
  constructor(shape: Shape, rate: number, f: number, q = Math.SQRT1_2, gain = 0) { this.shape = shape; this.rate = rate; this.tune(f, q, gain); }
  tune(f: number, q = Math.SQRT1_2, gain = 0): this {
    const w = TAU * clamp(f / this.rate, 1e-5, 0.49), c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40); let b0 = al, b1 = 0, b2 = -al, a0 = 1 + al, a2 = 1 - al;
    if (this.shape === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (this.shape === 'hp') { b1 = -1 - c; b0 = b2 = -b1 / 2; } else if (this.shape === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = (-2 * c) / a0; this.a2 = a2 / a0; return this;
  }
  next(x: number): number { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
  /** The same for the first `n` samples of `d`, in place. */
  run(d: Float32Array, n = d.length): void {
    const { b0, b1, b2, a1, a2 } = this; let { x1, x2, y1, y2 } = this;
    for (let i = 0; i < n; i++) { const x = d[i]!, y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
    this.x1 = x1; this.x2 = x2; this.y1 = y1; this.y2 = y2;
  }
}

/** A gain that wanders `spread` dB (1 sigma), with `pace` new values a second and straight lines between. */
export class Wander {
  private readonly rnd: Rng; private readonly spread: number; private readonly step: number; private v = 0; private from = 1; private to = 1; private f = 0;
  constructor(rnd: Rng, rate: number, spread: number, pace: number) { this.rnd = rnd; this.spread = spread; this.step = pace / rate; this.f = 1; }
  /** Multiplies the first `n` samples of `d` by it. */
  run(d: Float32Array, n: number): void {
    let { f, from, to } = this; const { step } = this;
    for (let i = 0; i < n; i++) { f += step; if (f >= 1) { f -= 1; from = to; this.v = 0.5 * this.v + 0.87 * gauss(this.rnd); to = db(clamp(this.v, -2.2, 2.2) * this.spread); } d[i]! *= from + (to - from) * f; }
    this.f = f; this.from = from; this.to = to;
  }
}

/** Fades the last `share` of a sound to nothing, so its end is never heard. */
export function taper(d: Float32Array, share = 0.1): void { const n = d.length, k = Math.max(1, Math.floor(n * share)); for (let i = 0; i < k; i++) d[n - 1 - i]! *= i / k; }
/** Takes out what does not swing around zero. */
export function centre(d: Float32Array): void { let m = 0; for (const v of d) m += v; m /= d.length; for (let i = 0; i < d.length; i++) d[i]! -= m; }
