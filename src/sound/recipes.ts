// How every sound is made: noise through filters, showers of tiny notes, plucked
// strings, bells. Plain numbers in, plain samples out; nothing here knows the
// browser. Each recipe is a generator that stops every millisecond or so, so the
// kitchen can cook in small slices. Numbers: data/audio.json, sound bible 3 to 6.

import { TAU } from '../core/math.ts';
import { between, makeRng, type Rng } from '../core/rng.ts';
import { Biquad, centre, db, gauss, hz, Noise, taper, Wander, type Colour, type Shape } from './dsp.ts';

/** Samples, one array for each ear (or one for both). */
export type Sound = Float32Array[];
export type Cooking = Generator<void, Sound>;
/** Samples between two chances to stop. */
const BITE = 2048;
const empty = (n: number, channels: number): Sound => Array.from({ length: channels }, () => new Float32Array(n));

// --- loops -------------------------------------------------------------------------------------------------------------

/** One kind of noise in a loop. */
export interface Layer {
  of: Colour; gain: number; through: [Shape, number, number?][];
  /** Slow wandering of its loudness: dB, new values a second. */ wander?: [number, number]; /** The same, quicker: water that tumbles. */ tumble?: [number, number];
  /** How much both ears hear the same, 0..1. */ same?: number;
}
/** Layers of filtered noise that join up with themselves: the end is folded over the beginning. */
export function* noiseLoop(rate: number, secs: number, layers: readonly Layer[], channels: number, seed: number): Cooking {
  const n = Math.round(secs * rate), x = Math.round(0.5 * rate), all = empty(n + x, channels), both = new Float32Array(BITE), slow = new Float32Array(BITE), one = new Float32Array(BITE);
  for (const [li, l] of layers.entries()) {
    const id = seed + 101 * li, a = Math.sqrt(l.same ?? 0), b = Math.sqrt(1 - (l.same ?? 0)), common = a ? new Noise(makeRng(id), l.of) : null, wander = l.wander ? new Wander(makeRng(id + 7), rate, l.wander[0], l.wander[1]) : null;
    const ears = all.map((d, c) => ({ d, own: new Noise(makeRng(id + 11 * (c + 1)), l.of), chain: l.through.map(([s, f, q]) => new Biquad(s, rate, f, q)), quick: l.tumble ? new Wander(makeRng(id + 13 * (c + 1)), rate, l.tumble[0], l.tumble[1]) : null }));
    for (let at = 0; at < n + x; at += BITE) {
      const k = Math.min(n + x - at, BITE); slow.fill(l.gain); wander?.run(slow, k); common?.fill(both, k);
      for (const e of ears) { e.own.fill(one, k); for (let i = 0; i < k; i++) one[i] = one[i]! * b + both[i]! * a; for (const q of e.chain) q.run(one, k); e.quick?.run(one, k); const { d } = e; for (let i = 0; i < k; i++) d[at + i]! += one[i]! * slow[i]!; }
      yield;
    }
  }
  const done: Sound = []; for (const d of all) { yield; for (let i = 0; i < x; i++) { const t = ((i / x) * Math.PI) / 2; d[i] = d[i]! * Math.sin(t) + d[n + i]! * Math.cos(t); } const out = d.slice(0, n); yield; centre(out); done.push(out); } yield; return done;
}

/** A shower of tiny ringing drops: bubbles that burst, or that rise. */
export interface Shower { per: number; f: [number, number]; tau: [number, number]; sigma: number; /** Pitch gained while it rings. */ rise?: number; /** How much weaker the high ones are. */ tilt?: number }
export function* shower(rate: number, secs: number, s: Shower, channels: number, seed: number): Cooking {
  const n = Math.round(secs * rate), out = empty(n, channels), rnd = makeRng(seed), count = Math.round(secs * s.per);
  for (let k = 0; k < count; k++) {
    const f = s.f[0] * (s.f[1] / s.f[0]) ** rnd(), tau = (between(rnd, s.tau[0], s.tau[1]) / 1000) * rate, long = Math.min(n, Math.floor(tau * 6)), amp = 0.05 * db(gauss(rnd) * s.sigma) * (s.f[0] / f) ** (s.tilt ?? 0.35), pan = (rnd() * Math.PI) / 2, at = Math.floor(rnd() * n), die = Math.exp(-1 / tau), rise = 1 + (s.rise ?? 0) / long;
    for (let c = 0; c < channels; c++) { // a turning pair of numbers is a sine; growing the turn a little makes it rise
      const d = out[c]!, g = amp * (channels === 1 ? 1 : c ? Math.sin(pan) : Math.cos(pan)); let e = g, w = (TAU * f) / rate, ph = 0; const turn = 2 * Math.cos(w); let s1 = 0, s2 = -Math.sin(w);
      if (rise === 1) for (let i = 0, j = at; i < long; i++, j++) { if (j === n) j = 0; const v = turn * s1 - s2; s2 = s1; s1 = v; d[j]! += v * e; e *= die; }
      else for (let i = 0, j = at; i < long; i++, j++) { if (j === n) j = 0; d[j]! += Math.sin(ph) * e * Math.min(1, i / 40); ph += w; w *= rise; e *= die; }
    }
    if (k % 24 === 23) yield;
  }
  out.forEach(centre); return out;
}
/** Sand on the rail: short grains of coloured noise. */
export interface Grit { per: number; ms: number; f: [number, number]; q: number; sigma: number }
export function* grit(rate: number, secs: number, s: Grit, channels: number, seed: number): Cooking {
  const n = Math.round(secs * rate), out = empty(n, channels), rnd = makeRng(seed), long = Math.round((s.ms / 1000) * rate), count = Math.round(secs * s.per);
  for (let k = 0; k < count; k++) {
    const q = new Biquad('bp', rate, s.f[0] * (s.f[1] / s.f[0]) ** rnd(), s.q), amp = db(gauss(rnd) * s.sigma), pan = (rnd() * Math.PI) / 2, l = Math.cos(pan) * amp, r = Math.sin(pan) * amp; let j = Math.floor(rnd() * n);
    for (let i = 0; i < long; i++, j++) { if (j >= n) j -= n; const v = q.next(rnd() * 2 - 1) * (0.5 - 0.5 * Math.cos((TAU * i) / long)); out[0]![j]! += v * l; if (channels > 1) out[1]![j]! += v * r; }
    if (k % 24 === 23) yield;
  }
  out.forEach(centre); return out;
}

// --- single sounds -----------------------------------------------------------------------------------------------------

/** One ingredient of a short sound: a note or a noise that may slide, swells in and dies away. */
export interface Part {
  of: 'sine' | Colour; gain: number; /** Hertz from, to: of the note, or of the filter. */ f: [number, number?]; /** Milliseconds of the slide. */ slide?: number;
  shape?: Shape; q?: number; /** Milliseconds to swell in, and to die to a third. */ up?: number; tau: number; /** Milliseconds it stays up before it dies. */ hold?: number; /** Milliseconds it comes later. */ wait?: number; /** Loudness at the start of the slide, dB. */ from?: number; harmonics?: number[];
}
export function* single(rate: number, secs: number, parts: readonly Part[], seed: number): Cooking {
  const n = Math.round(secs * rate), d = new Float32Array(n);
  for (const [k, p] of parts.entries()) {
    const rnd = makeRng(seed + 31 * k), src = p.of === 'sine' ? null : new Noise(rnd, p.of), [f0, f1 = f0] = p.f, slide = ((p.slide ?? 1) / 1000) * rate, up = Math.max(1, ((p.up ?? 2) / 1000) * rate), hold = up + ((p.hold ?? 0) / 1000) * rate, tau = (p.tau / 1000) * rate, start = Math.round(((p.wait ?? 0) / 1000) * rate), q = src ? new Biquad(p.shape ?? 'bp', rate, f0, p.q) : null, tones = p.harmonics ?? [1]; let ph = 0;
    for (let i = 0; i + start < n; i++) {
      const t = Math.min(1, i / slide), f = f0 * (f1 / f0) ** t, e = Math.min(1, i / up) * (i > hold ? Math.exp(-(i - hold) / tau) : 1) * (p.from ? db(p.from * (1 - t)) : 1); let v = 0;
      if (src && q) { if (i % 32 === 0 && i < slide + 32) q.tune(f, p.q); v = q.next(src.next()); } else { ph += (TAU * f) / rate; for (let h = 0; h < tones.length; h++) v += tones[h]! * Math.sin(ph * (h + 1)); }
      d[i + start]! += v * e * p.gain; if (i % BITE === BITE - 1) yield;
    }
  }
  centre(d); taper(d, 0.06); return [d];
}

/** A struck bell: partials that die at their own pace. */
export function* bell(rate: number, secs: number, midi: number, partials: readonly number[], levels: readonly number[], t60: readonly number[]): Cooking {
  const n = Math.round(secs * rate), d = new Float32Array(n), f = hz(midi);
  for (let k = 0; k < partials.length; k++) { const w = (TAU * f * partials[k]!) / rate, a = levels[k]!, die = 10 ** (-3 / (t60[k]! * rate)); let e = a; for (let i = 0; i < n; i++) { d[i]! += Math.sin(w * i + k) * e * Math.min(1, i / (0.002 * rate)); e *= die; if (i % (BITE * 4) === 0) yield; } }
  taper(d, 0.12); return [d];
}
/** A long voice from the deep, gliding from note to note; an octave sings along. */
export function* song(rate: number, secs: number, notes: readonly number[]): Cooking {
  const n = Math.round(secs * rate), d = new Float32Array(n), legs = notes.length - 1; let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * legs, k = Math.min(legs - 1, Math.floor(t)), u = Math.min(1, Math.max(0, (t - k - 0.55) / 0.45)), s = u * u * (3 - 2 * u), m = notes[k]! + (notes[k + 1]! - notes[k]!) * s, a = Math.min(1, i / (0.5 * rate)) * Math.min(1, (n - i) / (0.9 * rate));
    ph += (TAU * hz(m)) / rate; d[i] = a * a * (3 - 2 * a) * (0.85 + 0.15 * Math.sin((TAU * 5.3 * i) / rate)) * (Math.sin(ph) + 0.35 * Math.sin(2 * ph)); if (i % BITE === 0) yield;
  }
  return [d];
}

// --- the band ----------------------------------------------------------------------------------------------------------

/** A plucked nylon string (Karplus-Strong): a burst goes round a loop as long as the note's period and loses its edge. */
export function* pluck(rate: number, secs: number, midi: number, bright: boolean, seed: number): Cooking {
  const f = hz(midi), n = Math.round(secs * rate), d = new Float32Array(n), rnd = makeRng(seed), whole = rate / f - 0.5, N = Math.floor(whole - 0.2), rest = whole - N, ap = (1 - rest) / (1 + rest), t60 = 3.4 * (165 / f) ** 0.62, keep = 10 ** (-3 / (f * t60)), soft = 1 - Math.exp((-TAU * (bright ? 4500 : 1800)) / rate);
  const burst = new Float32Array(N), ring = new Float32Array(N), nail = Math.max(1, Math.round(0.18 * N)); let lp = 0; for (let k = -N; k < N; k++) { lp += soft * (rnd() * 2 - 1 - lp); if (k >= 0) burst[k] = lp; } for (let i = 0; i < N; i++) ring[i] = burst[i]! - burst[(i - nail + N) % N]!; centre(ring);
  let last = 0, xa = 0, ya = 0, j = 0; for (let i = 0; i < n; i++) { const x = ring[j]!; d[i] = x; const y = keep * 0.5 * (x + last); last = x; const z = ap * y + xa - ap * ya; xa = y; ya = z; ring[j] = z; if (++j === N) j = 0; if (i % (BITE * 4) === 0) yield; }
  // the finger leaves the string, and the wooden body answers
  const nailOut = Math.round(0.0015 * rate); for (let i = 0; i < nailOut; i++) d[i]! *= i / nailOut; const low = new Biquad('pk', rate, 205, 1.6, 4), mid = new Biquad('pk', rate, 410, 2, 2.5); for (let i = 0; i < n; i++) d[i] = mid.next(low.next(d[i]!));
  yield; taper(d); return [d];
}
/** An electric piano with soft hammers. */
export function* keys(rate: number, secs: number, midi: number): Cooking {
  const n = Math.round(secs * rate), d = new Float32Array(n), f = hz(midi), w = (TAU * f) / rate, tine = (TAU * Math.min(14 * f, 9000)) / rate;
  for (let i = 0; i < n; i++) { const t = i / rate, bite = 0.25 + 1.1 * Math.exp(-t / 0.5); d[i] = Math.exp((-6.9 * t) / 3.6) * Math.min(1, t / 0.004) * (Math.sin(w * i + bite * Math.sin(w * i)) + (t < 0.4 ? 0.1 * Math.exp(-t / 0.05) * Math.sin(tine * i) : 0)); if (i % BITE === 0) yield; }
  taper(d); return [d];
}
/** Three soft voices on one note, one of them a little low, one a little high. Every partial fits the loop a whole number of times, so it has no seam. */
export function* choir(rate: number, secs: number, midi: number, seed: number, cents: readonly number[] = [6, 8], outer = 0.5): Cooking {
  const n = Math.round(secs * rate), out = empty(n, 2), rnd = makeRng(seed), f = hz(midi);
  for (let h = 1; h * f < 3200; h++) {
    const g = Math.round(h * f * secs) / secs, phase = rnd() * TAU, a = (1 + 1.2 * Math.exp(-(((g - 480) / 160) ** 2)) + 0.8 * Math.exp(-(((g - 1150) / 300) ** 2))) / h ** 1.45;
    for (let c = 0; c < 2; c++) { // the outer two lie a quarter turn beside the middle one: together they sway in pitch and hardly in loudness
      const away = Math.max(1, Math.round(h * f * (2 ** (cents[c]! / 1200) - 1) * secs)) / secs, p = rnd() * TAU, d = out[c]!;
      for (const [hzs, start, amp] of [[g, phase, a], [g + away, p, a * outer], [g - away, 2 * phase + Math.PI - p, a * outer]] as const) { const w = (TAU * hzs) / rate, turn = 2 * Math.cos(w); let s1 = Math.sin(start) * amp, s2 = Math.sin(start - w) * amp; for (let i = 0; i < n; i++) { d[i]! += s1; const v = turn * s1 - s2; s2 = s1; s1 = v; } }
      yield;
    }
  }
  return out;
}
/** A round bass that small speakers can still draw. */
export function* bass(rate: number, secs: number, midi: number): Cooking {
  const n = Math.round(secs * rate), d = new Float32Array(n), w = (TAU * hz(midi)) / rate;
  for (let i = 0; i < n; i++) { const t = i / rate, e = (1 - Math.exp(-t / 0.006)) * Math.exp((-6.9 * t) / 2.6); d[i] = Math.tanh(1.5 * e * (Math.sin(w * i) + 0.6 * Math.sin(2 * w * i) * Math.exp(-t / 0.9) + 0.35 * Math.sin(3 * w * i) * Math.exp(-t / 0.5))); if (i % BITE === 0) yield; }
  taper(d); return [d];
}
/** How loud the echo is after `share` of its time: 60 dB down at the end. */
export const fading = (share: number): number => Math.exp(-6.9 * share);
/** The echo of a room: noise that darkens as it fades. With `piece` only its first part is made, a little too long: sent round again and again, every time as much quieter, it is whole. The whole has the energy 1. */
export function* room(rate: number, secs: number, from: number, to: number, seed: number, piece = 1, join = 0.012): Cooking {
  const n = Math.round(secs * rate), over = Math.round(join * rate), end = Math.round(n * piece), m = piece < 1 ? end + over : n, out = empty(m, 2);
  for (let c = 0; c < 2; c++) {
    const rnd: Rng = makeRng(seed + c), d = out[c]!; let lp = 0, low = 0, k = 0, sum = 0;
    for (let i = 0; i < m; i++) { const t = i / n; if (i % 64 === 0) k = 1 - Math.exp((-TAU * (to + (from - to) * (1 - t))) / rate); lp += k * (rnd() * 2 - 1 - lp); low += 0.03 * (lp - low); const v = (lp - low) * fading(t) * Math.sqrt(Math.min(1, i / over)) * (i < end ? 1 : Math.sqrt(1 - (i - end) / over)); d[i] = v; sum += v * v; if (i % BITE === 0) yield; }
    const g = Math.sqrt((piece < 1 ? 1 - fading(piece) ** 2 : 1) / sum); for (let i = 0; i < m; i++) d[i]! *= g;
  }
  return out;
}
