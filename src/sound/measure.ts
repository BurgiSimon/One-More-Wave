// Ears made of numbers: loudness as broadcasters measure it (ITU-R BS.1770),
// peaks, pitch, spectra. Used by the tests and by tools/listen.mjs, never by the game.

import { TAU } from '../core/math.ts';

/** The weighting of BS.1770: a high shelf for the head and a low cut, for any rate. */
function weigh(d: Float32Array, rate: number): Float64Array {
  const shelf = (): number[] => { const K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196, Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K; return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; };
  const cut = (): number[] => { const K = Math.tan((Math.PI * 38.13547087602444) / rate), Q = 0.5003270373238773, a0 = 1 + K / Q + K * K; return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; };
  const y = Float64Array.from(d); for (const [b0, b1, b2, a1, a2] of [shelf(), cut()] as [number, number, number, number, number][]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const x = y[i]!, v = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = v; y[i] = v; } } return y;
}
const lk = (e: number): number => -0.691 + 10 * Math.log10(e + 1e-20);
export interface Loudness { /** Integrated with both gates. */ whole: number; /** Loudest 400 ms. */ moment: number; /** Loudest 3 s. */ short: number; /** Momentary loudness every 100 ms. */ curve: number[] }
/** LUFS. One ear alone counts as both, the way a mono sound is played. */
export function loudness(s: readonly Float32Array[], rate: number, pad = false): Loudness {
  const ears = s.map((d) => { if (!pad) return weigh(d, rate); const p = new Float32Array(d.length + rate); p.set(d, rate / 2); return weigh(p, rate); }), n = ears[0]!.length, h = Math.round(rate / 10), tenths: number[] = [];
  for (let i = 0; i + h <= n; i += h) { let e = 0; for (const y of ears) for (let j = i; j < i + h; j++) e += y[j]! * y[j]!; tenths.push((e / h) * (ears.length === 1 ? 2 : 1)); }
  const over = (k: number): number[] => { const out: number[] = []; for (let i = 0; i + k <= tenths.length; i++) { let e = 0; for (let j = i; j < i + k; j++) e += tenths[j]!; out.push(e / k); } return out; }, m = over(4), t = over(30), mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / (a.length || 1), loud = m.filter((e) => lk(e) > -70), gate = lk(mean(loud)) - 10;
  return { whole: loud.length ? lk(mean(loud.filter((e) => lk(e) > gate))) : -Infinity, moment: lk(Math.max(0, ...m)), short: lk(Math.max(0, ...t)), curve: m.map(lk) };
}
/** Highest sample, looked for between the samples too (4 times as many), dBFS. */
export function truePeak(s: readonly Float32Array[]): number {
  let top = 0; const taps = 12, phases = [0.25, 0.5, 0.75].map((f) => Array.from({ length: 2 * taps }, (_, i) => { const x = i - taps + 1 - f, w = 0.5 + 0.5 * Math.cos((Math.PI * x) / taps); return (Math.sin(Math.PI * x) / (Math.PI * x)) * w; }));
  for (const d of s) { let near = 0; for (const v of d) near = Math.max(near, Math.abs(v)); top = Math.max(top, near); for (let i = taps; i < d.length - taps; i++) { if (Math.abs(d[i]!) < near * 0.7) continue; for (const p of phases) { let v = 0; for (let k = 0; k < 2 * taps; k++) v += d[i - taps + 1 + k]! * p[k]!; top = Math.max(top, Math.abs(v)); } } } return 20 * Math.log10(top + 1e-12);
}
/** Peak over average, dB. */
export function crest(d: Float32Array): number { let p = 0, e = 0; for (const v of d) { p = Math.max(p, Math.abs(v)); e += v * v; } return 20 * Math.log10(p / Math.sqrt(e / d.length)); }
/** What is lost when both ears go into one speaker, dB. */
export function monoLoss(s: readonly Float32Array[]): number { const [l, r = l] = s as [Float32Array, Float32Array?]; let a = 0, b = 0; for (let i = 0; i < l.length; i++) { a += l[i]! ** 2 + r![i]! ** 2; b += (l[i]! + r![i]!) ** 2 / 2; } return 10 * Math.log10(a / (b + 1e-20)); }

/** In-place FFT; the length is a power of two. */
export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = re[i]!; re[i] = re[j]!; re[j] = a; const c = im[i]!; im[i] = im[j]!; im[j] = c; } }
  for (let l = 2; l <= n; l <<= 1) { const wr = Math.cos(TAU / l), wi = -Math.sin(TAU / l), h = l / 2; for (let i = 0; i < n; i += l) { let c = 1, s = 0; for (let k = i; k < i + h; k++) { const x = re[k + h]! * c - im[k + h]! * s, y = re[k + h]! * s + im[k + h]! * c; re[k + h] = re[k]! - x; im[k + h] = im[k]! - y; re[k]! += x; im[k]! += y; const t = c * wr - s * wi; s = c * wi + s * wr; c = t; } } }
}
/** Mean power in `n / 2` equal bands of a stretch of sound. */
export function spectrum(d: Float32Array, n = 8192, from = 0, to = d.length): Float64Array {
  const out = new Float64Array(n / 2), re = new Float64Array(n), im = new Float64Array(n); let count = 0; for (let at = from; at === from || at + n <= to; at += n / 2) { for (let i = 0; i < n; i++) { re[i] = (d[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((TAU * i) / n)); im[i] = 0; } fft(re, im); for (let i = 0; i < n / 2; i++) out[i]! += (re[i]! ** 2 + im[i]! ** 2) / (n * n * 0.09375 * 2); count++; } for (let i = 0; i < out.length; i++) out[i]! /= count; return out;
}
/** Power between two frequencies, dB. */
export function band(p: Float64Array, rate: number, lo: number, hi: number): number { const w = rate / (p.length * 2); let e = 0; for (let i = Math.max(1, Math.round(lo / w)); i <= Math.min(p.length - 1, Math.round(hi / w)); i++) e += p[i]!; return 10 * Math.log10(e + 1e-20); }
/** The note's true pitch near `guess`, Hz: where the turning of its phase says it is. */
export function pitch(d: Float32Array, rate: number, guess: number, from = Math.round(0.25 * rate), long = Math.round(0.5 * rate)): number {
  const phase = (at: number, f: number): number => { let c = 0, s = 0; for (let i = 0; i < long; i++) { const w = 0.5 - 0.5 * Math.cos((TAU * i) / long), a = (TAU * f * (at + i)) / rate; c += d[at + i]! * w * Math.cos(a); s -= d[at + i]! * w * Math.sin(a); } return Math.atan2(s, c); };
  let f = guess; for (let k = 0; k < 4; k++) { const hop = Math.round(0.15 * rate); let t = phase(from + hop, f) - phase(from, f); t -= TAU * Math.round(t / TAU); f += (t / TAU) * (rate / hop); } return f;
}
