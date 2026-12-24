// THE KITCHEN - every raw sound in the game is cooked here, in plain
// JavaScript, before it is needed: plucked strings, tines, pads, brushes,
// breaking water, bubbles, room impulses. Playing a finished buffer costs two
// audio nodes, so all the richness lives here and the live graph stays tiny.
//
// kitchen() is one self-contained function on purpose: samples.js turns it into
// a Worker with toString(), so it must not touch anything outside its own body.
export function kitchen() {
  const TAU = Math.PI * 2, { sin, cos, exp, pow, abs, min, max, tanh, sqrt, floor, ceil, PI } = Math;
  const mtof = (m) => 440 * pow(2, (m - 69) / 12);
  const F = (n) => new Float32Array(n);
  let R = rng(1); // reseeded per recipe so every build of a sound is identical
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rr = (a, b) => a + (b - a) * R();
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const ss = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------ small tools
  const noise = (n) => { const o = F(n); for (let i = 0; i < n; i++) o[i] = R() * 2 - 1; return o; };
  function biquad(x, sr, type, f, q = 0.707, gain = 0) { // in place, RBJ cookbook
    const w = TAU * min(f, sr * 0.48) / sr, c = cos(w), al = sin(w) / (2 * q), A = pow(10, gain / 40); let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (type === 'pk') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const s = 2 * sqrt(A) * al, S = type === 'hs' ? 1 : -1; b0 = A * (A + 1 + S * (A - 1) * c + s); b1 = -2 * S * A * (A - 1 + S * (A + 1) * c); b2 = A * (A + 1 + S * (A - 1) * c - s); a0 = A + 1 - S * (A - 1) * c + s; a1 = 2 * S * (A - 1 - S * (A + 1) * c); a2 = A + 1 - S * (A - 1) * c - s; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } return x;
  }
  // state-variable filter whose cutoff moves: fn(t01) -> Hz. mode 0 lp, 1 bp, 2 hp
  function sweep(x, sr, mode, fn, q = 0.8) {
    let lo = 0, bp = 0; const n = x.length, k = 1 / q; let g = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < n; i++) { if ((i & 31) === 0) { g = Math.tan(PI * min(0.45, fn(i / n) / sr)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; } const v0 = x[i], v3 = v0 - lo, v1 = a1 * bp + a2 * v3, v2 = lo + a2 * bp + a3 * v3; bp = 2 * v1 - bp; lo = 2 * v2 - lo; x[i] = mode === 0 ? v2 : mode === 1 ? v1 * k : v0 - k * v1 - v2; } return x;
  }
  const env = (x, sr, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / sr); return x; };
  const mix = (o, x, g = 1, at = 0) => { const n = min(x.length, o.length - at); for (let i = 0; i < n; i++) o[i + at] += x[i] * g; return o; };
  const drive = (x, d, bias = 0) => { const z = tanh(bias), k = 1 / tanh(d); for (let i = 0; i < x.length; i++) x[i] = (tanh(x[i] * d + bias) - z) * k; return x; };
  const peak = (a) => { let m = 1e-9; for (const x of a) for (let i = 0; i < x.length; i++) m = max(m, abs(x[i])); return m; };
  const rms = (a) => { let s = 0, n = 0; for (const x of a) { for (let i = 0; i < x.length; i++) s += x[i] * x[i]; n += x.length; } return sqrt(s / n) + 1e-9; };
  const toPeak = (a, p) => { const g = p / peak(a); for (const x of a) for (let i = 0; i < x.length; i++) x[i] *= g; return a; };
  // loops are set to an RMS, then very gently rounded so no stray peak pokes out
  const toRms = (a, p) => { const lim = p * 4.2; for (const x of a) { const g = p / rms([x]); for (let i = 0; i < x.length; i++) x[i] = lim * tanh(x[i] * g / lim); } return a; }; // each side for itself, or a bed leans
  const tail = (x, sr, s = 0.03, head = 0) => { const n = min(x.length, floor(s * sr)); for (let i = 0; i < n; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * cos(PI * i / n); const h = floor(head * sr); for (let i = 0; i < h; i++) x[i] *= i / h; return x; };
  // make a buffer loop without a seam: equal-power fold of the extra tail onto the head
  const seam = (x, n) => { const m = x.length - n, o = x.slice(0, n); for (let i = 0; i < m; i++) { const t = i / m * PI / 2; o[i] = x[i] * sin(t) + x[n + i] * cos(t); } return o; };
  const pink = (n) => { const o = F(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = R() * 2 - 1; a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; o[i] = (a + b + c + w * 0.1848) * 0.2; } return o; };
  // slow wandering 0..1 curve that repeats after n samples: the breathing of water
  const breath = (n, points, floorV = 0) => { const p = []; for (let i = 0; i < points; i++) p.push(R()); const o = F(n); for (let i = 0; i < n; i++) { const x = i / n * points, k = floor(x), f = x - k, u = f * f * (3 - 2 * f); o[i] = floorV + (1 - floorV) * (p[k % points] * (1 - u) + p[(k + 1) % points] * u); } return o; };

  // --------------------------------------------------------------- modal bank
  // Sum of exponentially decaying sines [freq, amp, t60]. Exactly in tune, every
  // partial has its own decay: strings, tines, bars and bells are all this.
  function modal(sr, secs, modes) {
    const n = ceil(secs * sr), o = F(n);
    for (const [f, a, t60] of modes) { if (f > sr * 0.45 || abs(a) < 1e-5) continue; const w = TAU * f / sr, r = exp(-6.91 / (t60 * sr)), k = 2 * r * cos(w), r2 = r * r; let y1 = a * r * sin(w), y2 = 0; const e = min(n, ceil(t60 * 1.5 * sr)); for (let i = 1; i < e; i++) { o[i] += y1; const y = k * y1 - r2 * y2; y2 = y1; y1 = y; } }
    return o;
  }
  // A string: partials shaped by where it is plucked and heard, highs dying
  // first, two slightly mistuned polarisations so the tail breathes.
  function string(f0, o) {
    const m = []; for (let k = 1; k <= o.n; k++) { const f = f0 * k * sqrt(1 + o.B * k * k); if (f > o.cut * 3) break; const a = abs(sin(k * PI * o.pick)) * (o.pu ? 0.25 + abs(sin(k * PI * o.pu)) : 1) / pow(k, o.tilt) / (1 + pow(f / o.cut, 2.4)); const T = o.t60 / (1 + pow(f / o.damp, 1.25)); m.push([f, a * 0.68, T], [f * (1 + o.det), a * 0.32, T * 2.1]); } return m;
  }

  // ------------------------------------------------------------- instruments
  const INST = {
    // clean electric, neck pickup, flat-ish strings through a small warm amp
    gtr(f, m) { const sr = 24000, x = modal(sr, 3.4, string(f, { n: 40, B: 5e-5, pick: 0.17, pu: 0.24, tilt: 0.7, cut: 3300, t60: 5.2 - (m - 40) * 0.055, damp: 2000, det: 0.00035 })); toPeak([x], 1); const p = biquad(noise(floor(sr * 0.012)), sr, 'bp', 1500, 0.8); env(p, sr, (t) => exp(-t * 420)); mix(x, p, 0.35); drive(x, 1.25, 0.12); biquad(x, sr, 'pk', 2500, 0.9, 4); biquad(x, sr, 'lp', 5200, 0.8); biquad(x, sr, 'hp', 70, 0.7); return [sr, x]; },
    // nylon string with a wooden box behind it
    nylon(f, m) { const sr = 24000, md = string(f, { n: 32, B: 2e-5, pick: 0.21, tilt: 0.86, cut: 3300, t60: 3.7 - (m - 40) * 0.035, damp: 1500, det: 0.0005 }); for (const q of md) { let g = 0.72; for (const [bf, bw, bg] of [[105, 40, 0.6], [205, 60, 0.6], [410, 130, 0.5], [1050, 380, 0.5], [2400, 900, 0.6]]) g += bg / (1 + pow((q[0] - bf) / bw, 2)); q[1] *= g; } const x = modal(sr, 2.6, md); toPeak([x], 1); const p = noise(floor(sr * 0.03)); biquad(p, sr, 'bp', 700, 0.7); env(p, sr, (t) => exp(-t * 190)); mix(x, p, 0.42); biquad(x, sr, 'lp', 5200); return [sr, x]; },
    // round flat-wound bass; the drive makes the overtones small speakers need
    bass(f) { const sr = 16000, md = string(f, { n: 16, B: 6e-5, pick: 0.27, pu: 0.33, tilt: 0.75, cut: 850, t60: 2.6, damp: 700, det: 0.0002 }); const x = modal(sr, 2.6, md); toPeak([x], 1); const p = noise(floor(sr * 0.02)); biquad(p, sr, 'lp', 420); env(p, sr, (t) => exp(-t * 240)); mix(x, p, 0.7); drive(x, 1.9, 0.18); biquad(x, sr, 'lp', 1500, 0.7); biquad(x, sr, 'hp', 28); return [sr, x]; },
    // tine piano: sine body, bell tine, and a pickup that bends it into even harmonics
    ep(f, m) { const sr = 24000, x = modal(sr, 3.2, [[f, 0.92, 4.4 - (m - 48) * 0.045], [f * 1.0009, 0.18, 6], [f * 2.002, 0.1, 1.8], [f * 6.27, 0.2, 0.42], [f * 11.4, 0.06, 0.13]]); for (let i = 0; i < x.length; i++) { const v = x[i] * 0.95 + 0.42; x[i] = v / (1 + v * v * 0.9) - 0.42 / (1 + 0.42 * 0.42 * 0.9); } const p = noise(floor(sr * 0.02)); biquad(p, sr, 'bp', 420, 0.8); env(p, sr, (t) => exp(-t * 260)); mix(x, p, 0.16); drive(x, 1.5, 0.1); biquad(x, sr, 'lp', 4600, 0.7); biquad(x, sr, 'hp', 60); return [sr, x]; },
    // --- voices the rider plays ---
    harm(f) { const sr = 32000, x = modal(sr, 3.2, [[f, 0.7, 3.2], [f * 1.0006, 0.3, 4.5], [f * 2.001, 0.26, 1.7], [f * 3.003, 0.1, 0.9], [f * 4.006, 0.05, 0.5], [f * 0.5, 0.06, 0.5]]); const p = noise(floor(sr * 0.008)); biquad(p, sr, 'bp', 2400, 0.9); env(p, sr, (t) => exp(-t * 600)); mix(x, p, 0.22); biquad(x, sr, 'lp', 5600); return [sr, x]; },
    vibes(f) { const sr = 32000, x = modal(sr, 3.4, [[f, 0.85, 3.6], [f * 3.98, 0.15, 0.9], [f * 9.9, 0.03, 0.16]]); env(x, sr, (t) => 1 - 0.22 * (0.5 - 0.5 * cos(TAU * 4.6 * t)) * min(1, t * 3)); const p = noise(floor(sr * 0.015)); biquad(p, sr, 'lp', 900); env(p, sr, (t) => exp(-t * 300)); mix(x, p, 0.22); return [sr, x]; },
    glass(f) { const sr = 32000, x = modal(sr, 3.6, [[f, 0.7, 3.4], [f * 1.0014, 0.28, 3.9], [f * 2.0, 0.12, 1.6], [f * 2.76, 0.09, 1.1], [f * 5.4, 0.05, 0.36]]); return [sr, x, 0.003]; },
    harp(f, m) { const sr = 32000, x = modal(sr, 2.8, string(f, { n: 16, B: 1e-5, pick: 0.42, tilt: 1.45, cut: 3200, t60: 3.4 - (m - 60) * 0.04, damp: 1500, det: 0.0006 })); const p = noise(floor(sr * 0.012)); biquad(p, sr, 'bp', 900, 0.7); env(p, sr, (t) => exp(-t * 380)); toPeak([x], 1); mix(x, p, 0.2); return [sr, x]; },
    kalimba(f) { const sr = 32000, x = modal(sr, 1.9, [[f, 0.95, 1.7], [f * 1.001, 0.2, 2.2], [f * 2.0, 0.1, 0.6], [f * 5.8, 0.12, 0.13], [f * 9.1, 0.04, 0.06]]); const p = noise(floor(sr * 0.03)); biquad(p, sr, 'bp', 340, 1.2); env(p, sr, (t) => exp(-t * 150)); mix(x, p, 0.6); return [sr, x]; },
    // --- leads: long singing tones, bent at play time ---
    slide(f) { const sr = 24000, x = modal(sr, 5, string(f, { n: 16, B: 0, pick: 0.31, pu: 0.27, tilt: 1.05, cut: 1700, t60: 8.5, damp: 2300, det: 0.0003 })); toPeak([x], 1); drive(x, 1.9, 0.15); biquad(x, sr, 'lp', 3000, 0.7); biquad(x, sr, 'hp', 90); env(x, sr, (t) => ss(0, 0.07, t)); return [sr, x]; },
    whistle(f) { const sr = 32000, n = floor(sr * 3.6), x = F(n), b = noise(n); biquad(b, sr, 'bp', f, 9); const g = 0.11 / rms([b]); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * f / sr; const e = ss(0, 0.09, t) * exp(-max(0, t - 1.6) * 0.5); x[i] = e * (0.8 * sin(ph) + 0.09 * sin(2 * ph + 0.4) + 0.03 * sin(3 * ph) + b[i] * g * 0.75); } return [sr, x]; },
  };

  // ------------------------------------------------------------------- pads
  // PADsynth (Nasca): paint each harmonic as a soft-edged band in the spectrum,
  // give every bin a random phase, inverse FFT. The result is an endless, lush,
  // perfectly seamless ensemble. One complex transform gives both channels.
  function ifft(re, im) {
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, a = TAU / len, wr = cos(a), wi = sin(a); for (let k = 0; k < h; k++) { /* twiddles outside, blocks inside: slower per block but exact */ const c = cos(a * k), s = sin(a * k); for (let i = k; i < n; i += len) { const j = i + h, xr = re[j] * c - im[j] * s, xi = re[j] * s + im[j] * c; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; } } }
  }
  function pad(f0, sr, N, bw, amp, corr) {
    const re = new Float64Array(N), im = new Float64Array(N), H = N >> 1, lr = new Float64Array(H), mags = new Float64Array(H);
    for (let k = 1; k < 64; k++) { const f = f0 * k; if (f > sr * 0.44) break; const a = amp(k, f); if (a < 1e-4) continue; const w = (pow(2, bw / 1200) - 1) * f * pow(k, 0.25) * 0.5 + 0.3, c = f / sr * N, s = w / sr * N; const lo = max(1, floor(c - 4 * s)), hi = min(H - 1, ceil(c + 4 * s)); for (let b = lo; b <= hi; b++) { const d = (b - c) / s; mags[b] += a * exp(-d * d) / sqrt(s); } }
    for (let b = 1; b < H; b++) { const m = mags[b]; if (m < 1e-7) continue; const p = TAU * R(), q = TAU * R(), q2 = p + (q - p) * (1 - corr); const lR = m * cos(p), lI = m * sin(p), rR = m * cos(q2), rI = m * sin(q2); re[b] = lR - rI; im[b] = lI + rR; re[N - b] = lR + rI; im[N - b] = -lI + rR; }
    ifft(re, im); return toRms([Float32Array.from(re), Float32Array.from(im)], 0.16);
  }
  const PAD = {
    // slow analogue strings, all chest
    warm: (f) => [16000, ...pad(f, 16000, 65536, 34, (k, h) => pow(k, -1.25) * (k % 2 ? 1 : 0.8) / (1 + pow(h / 950, 2.2)), 0.25)],
    // breath and choir "oo", for the shimmer in the air and the night
    air: (f) => [22050, ...pad(f, 22050, 65536, 58, (k, h) => { let g = 0.12; for (const [a, b, c] of [[380, 160, 1], [820, 260, 0.55], [2500, 500, 0.12]]) g += c * exp(-pow((h - a) / b, 2)); return pow(k, -0.55) * g * (k === 1 ? 1.6 : 1) / (1 + pow(h / 4200, 4)); }, 0.35)],
    // the bottom of a choir, bows rather than breath: what lies under deep water
    deep: (f) => [16000, ...pad(f, 16000, 65536, 22, (k, h) => pow(k, -0.85) * (k % 2 ? 1 : 0.7) / (1 + pow(h / 330, 2.4)), 0.15)],
    // reedy tape strings, a little brighter: dusk and noon choruses
    tape: (f) => [22050, ...pad(f, 22050, 65536, 44, (k, h) => pow(k, -1.0) / (1 + pow(h / 1500, 2)) * (0.75 + 0.25 * cos(k * 1.7)), 0.3)],
  };

  // ------------------------------------------------------------------ drums
  const metal = (sr, secs, lo, hi, n, t60) => { const m = []; for (let i = 0; i < n; i++) { const f = lo * pow(hi / lo, (i + R() * 0.9) / n); m.push([f, rr(0.4, 1) / sqrt(n), t60 * rr(0.5, 1.3) * sqrt(lo / f)]); } return modal(sr, secs, m); };
  const thump = (sr, secs, f1, f0, drop, t60, soft = 0.004) => { const n = floor(secs * sr), o = F(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (f0 + (f1 - f0) * exp(-t / drop)) / sr; o[i] = sin(ph) * exp(-6.91 * t / t60) * ss(0, soft, t); } return o; };
  const DRUM = {
    kick() { const sr = 32000, o = thump(sr, 0.5, 112, 50, 0.028, 0.42); const c = noise(floor(sr * 0.03)); biquad(c, sr, 'lp', 900); env(c, sr, (t) => exp(-t * 200)); mix(o, c, 1.1); mix(o, thump(sr, 0.2, 190, 118, 0.02, 0.13, 0.003), 0.34); drive(o, 1.8, 0.16); biquad(o, sr, 'hp', 32); return [sr, 0.9, o]; },
    heart() { const sr = 16000, o = thump(sr, 0.6, 70, 46, 0.05, 0.5, 0.012); drive(o, 1.4); return [sr, 0.9, o]; },
    // wire brush tapped on a coated head
    tap(v) { const sr = 32000, n = floor(sr * 0.34), o = F(n), w = noise(n); biquad(w, sr, 'bp', rr(2300, 2900), 0.55); biquad(w, sr, 'lp', 6800); env(w, sr, (t) => ss(0, 0.004, t) * (0.75 * exp(-t * 34) + 0.25 * exp(-t * 12)) * (0.7 + 0.3 * sin(TAU * t * 310))); mix(o, w, 1.5); mix(o, modal(sr, 0.3, [[188 + v * 3, 0.34, 0.17], [331 + v * 2, 0.16, 0.12]])); return [sr, 0.8, tail(o, sr)]; },
    // the circle a brush draws: air with a slow swell in the middle
    swirl() { const sr = 32000, L = rr(0.4, 0.5), n = floor(sr * L), o = noise(n); biquad(o, sr, 'bp', rr(2600, 3300), 0.5); biquad(o, sr, 'lp', 6000); const g = breath(n, 40, 0.55); for (let i = 0; i < n; i++) o[i] *= g[i] * pow(sin(PI * pow(i / n, 0.8)), 1.6); return [sr, 0.5, o]; },
    shaker(v) { const sr = 44100, n = floor(sr * 0.13), o = noise(n); biquad(o, sr, 'hp', 3800); biquad(o, sr, 'pk', 5600, 1, 5); biquad(o, sr, 'lp', 9000); const a = v % 2 ? 0.03 : 0.014; env(o, sr, (t) => ss(0, a, t) * exp(-max(0, t - a) * 48)); return [sr, 0.5, tail(o, sr)]; },
    ride() { const sr = 44100, o = metal(sr, 1.7, 2300, 8200, 34, 1.3); const p = modal(sr, 0.4, [[1720, 0.3, 0.2], [2950, 0.2, 0.16]]); mix(o, p, 0.6); biquad(o, sr, 'lp', 7800); tail(o, sr, 0.3); return [sr, 0.5, o]; },
    // felt mallets rolling on a cymbal, rising into a downbeat
    swell() { const sr = 32000, L = 2.6, n = floor(sr * L), a = metal(sr, L, 900, 7600, 60, 9), b = noise(n); biquad(b, sr, 'bp', 3400, 0.5); const g = breath(n, 30, 0.7); const o = F(n); for (let i = 0; i < n; i++) { const t = i / n, e = pow(t / 0.86, 2.4), d = t > 0.86 ? pow(1 - (t - 0.86) / 0.14, 2) : 1; o[i] = (a[i] * 0.7 + b[i] * 0.5) * min(1, e) * d * g[i]; } sweep(o, sr, 0, (t) => 1500 + 5200 * t, 0.7); return [sr, 0.5, o]; },
    crash() { const sr = 32000, o = metal(sr, 2.8, 700, 7800, 60, 2.6), b = noise(o.length); biquad(b, sr, 'bp', 4200, 0.5); env(b, sr, (t) => exp(-t * 7)); mix(o, b, 0.3); env(o, sr, (t) => ss(0, 0.012, t)); biquad(o, sr, 'lp', 7000); tail(o, sr, 0.6); return [sr, 0.55, o]; },
    stick() { const sr = 32000, o = modal(sr, 0.16, [[438, 0.6, 0.05], [1090, 0.5, 0.045], [1760, 0.35, 0.03], [2600, 0.15, 0.02]]); return [sr, 0.7, tail(o, sr)]; },
    conga(v) { const sr = 24000, f = [196, 262, 330][v % 3], o = thump(sr, 0.45, f * 1.12, f, 0.02, 0.3, 0.002); mix(o, modal(sr, 0.2, [[f * 1.59, 0.25, 0.1], [f * 2.14, 0.16, 0.08], [f * 2.65, 0.1, 0.05]])); const c = noise(floor(sr * 0.012)); biquad(c, sr, 'bp', 1600, 0.8); env(c, sr, (t) => exp(-t * 420)); mix(o, c, 0.35); return [sr, 0.8, tail(o, sr)]; },
    // far-off buoy bell, half remembered. Tuned at play time.
    buoy() { const sr = 24000, f = 440; const o = modal(sr, 5, [[f, 0.6, 5], [f * 1.003, 0.4, 5.5], [f * 0.5, 0.25, 6], [f * 1.19, 0.16, 3], [f * 1.5, 0.18, 2.4], [f * 2.0, 0.3, 2.2], [f * 2.52, 0.1, 1.2], [f * 3.02, 0.08, 0.8]]); env(o, sr, (t) => ss(0, 0.006, t)); return [sr, 0.7, tail(o, sr, 0.4)]; },
  };

  // ------------------------------------------------------------------ water
  // One bubble closing (van den Doel): the smaller, the higher and shorter, and
  // the pitch creeps up as it rises. Thousands of these are what water *is*.
  function bubble(o, sr, at, rmm, g, rise = 0.1) {
    const r = rmm / 1000, d = 0.13 / r + 0.0072 * pow(r, -1.5), f = 3 / r; if (f > sr * 0.4) return; const n = min(o.length - at, floor(sr * 4.2 / d)); let ph = 0; const df = f * rise * d / sr;
    let ff = f, e = g; const k = exp(-d / sr), w = TAU / sr; for (let i = 0; i < n; i++) { ph += ff * w; ff += df; o[at + i] += sin(ph) * e * min(1, i * 0.12); e *= k; }
  }
  const bubbles = (o, sr, per, r0, r1, g, dens = null, rise = 0.1) => { const n = floor(per * o.length / sr); for (let i = 0; i < n; i++) { const at = floor(R() * o.length); if (dens && R() > dens(at / o.length)) continue; const r = r0 * pow(r1 / r0, pow(R(), 1.6)); bubble(o, sr, at, r, g * pow(r / r1, 0.6) * rr(0.2, 1), rise); } return o; };
  const LOOP = {
    // the deep body of breaking water: weight below, wash above, always heaving
    roar() { const sr = 32000, n = floor(sr * 11), m = n + sr, ch = []; const lowMono = noise(m); { let a = 0; for (let i = 0; i < m; i++) { a = 0.992 * a + lowMono[i] * 0.12; lowMono[i] = a; } biquad(lowMono, sr, 'hp', 38); biquad(lowMono, sr, 'lp', 210); } const lb = breath(m, 26, 0.35), seedB = [breath(m, 19, 0.35), breath(m, 23, 0.35)];
      for (let c = 0; c < 2; c++) { const p = pink(m), q = pink(m); biquad(p, sr, 'bp', 420, 0.45); biquad(q, sr, 'bp', 1500, 0.5); const fast = breath(m, 170, 0.55), o = F(m); const gl = 1 / rms([lowMono]), gp = 1 / rms([p]), gq = 1 / rms([q]); for (let i = 0; i < m; i++) o[i] = lowMono[i] * gl * 0.62 * lb[i] + p[i] * gp * 0.95 * seedB[c][i] * fast[i] + q[i] * gq * 0.42 * seedB[1 - c][i] * fast[i]; ch.push(seam(o, n)); } return [sr, ...toRms(ch, 0.16)]; },
    // white water up close: a carpet of small bubbles bursting, wide
    foam() { const sr = 32000, n = floor(sr * 7), m = n + floor(sr * 0.5), ch = []; for (let c = 0; c < 2; c++) { const o = F(m); bubbles(o, sr, 2800, 0.42, 1.5, 0.5); bubbles(o, sr, 260, 1.2, 7, 0.26); const w = pink(m); biquad(w, sr, 'bp', 2300, 0.4); const g = breath(m, 260, 0.15); const k = 1.9 * rms([o]) / rms([w]); for (let i = 0; i < m; i++) o[i] += w[i] * k * g[i]; biquad(o, sr, 'lp', 7500); ch.push(seam(o, n)); } return [sr, ...toRms(ch, 0.12)]; },
    // the rail slicing: a silky hiss with a fine grain in it, played faster = higher
    rail() { const sr = 44100, n = floor(sr * 5.3), m = n + floor(sr * 0.4), o = noise(m), b = pink(m); biquad(o, sr, 'bp', 3100, 0.55); biquad(o, sr, 'lp', 7200); biquad(b, sr, 'bp', 900, 0.6); const g = breath(m, 330, 0.5), g2 = breath(m, 31, 0.6), k = 0.55 * rms([o]) / rms([b]); for (let i = 0; i < m; i++) o[i] = (o[i] + b[i] * k) * g[i] * g2[i]; return [sr, ...toRms([seam(o, n)], 0.14)]; },
    // hard carve: canvas tearing. Dense irregular bursts instead of smooth hiss
    tear() { const sr = 32000, n = floor(sr * 4.1), m = n + floor(sr * 0.3), o = pink(m); biquad(o, sr, 'bp', 1900, 0.5); const g = F(m); for (let i = 0; i < m;) { const L = floor(sr * rr(0.004, 0.022)), a = pow(R(), 1.5); for (let j = 0; j < L && i < m; j++, i++) g[i] = 0.28 + a * exp(-4 * j / L); } const sl = breath(m, 44, 0.55); for (let i = 0; i < m; i++) o[i] *= g[i] * sl[i]; bubbles(o, sr, 500, 0.6, 2.4, 0.1); biquad(o, sr, 'lp', 7000); return [sr, ...toRms([seam(o, n)], 0.14)]; },
    // air past the ears
    wind() { const sr = 24000, n = floor(sr * 9.3), m = n + sr, a = pink(m), b = pink(m); sweep(a, sr, 1, ((c) => (t) => 260 + 420 * c[floor(t * (m - 1))])(breath(m, 21)), 1.5); biquad(b, sr, 'bp', 1500, 0.6); const g = breath(m, 27, 0.35), k = 0.4 * rms([a]) / rms([b]); for (let i = 0; i < m; i++) a[i] = (a[i] + b[i] * k * g[i]) * g[i]; return [sr, ...toRms([seam(a, n)], 0.14)]; },
    // the coast, far away: two slow sets breaking and drawing back
    shore() { const sr = 16000, n = floor(sr * 17), m = n + sr * 2, ch = []; const waves = [0.03, 0.37, 0.71]; for (let c = 0; c < 2; c++) { const a = pink(m), b = pink(m); biquad(a, sr, 'bp', 380, 0.5); biquad(b, sr, 'bp', 1700, 0.5); const ka = 1 / rms([a]), kb = 0.55 / rms([b]); for (let i = 0; i < m; i++) { const t = (i % n) / n; let w = 0.16, h = 0.05; for (const s of waves) { let u = t - s - (c ? 0.012 : 0); u -= floor(u); const e = ss(0, 0.07, u) * exp(-max(0, u - 0.07) * 13); w += e; h += ss(0.03, 0.1, u) * exp(-max(0, u - 0.1) * 9); } a[i] = a[i] * ka * w + b[i] * kb * h; } biquad(a, sr, 'lp', 3200); ch.push(seam(a, n)); } return [sr, ...toRms(ch, 0.1)]; },
    // the open sea: no edges, no surf in it, two wide slow breaths that never quite meet
    sea() { const sr = 16000, n = floor(sr * 13.7), m = n + sr * 2, ch = []; for (let c = 0; c < 2; c++) { const a = pink(m), b = pink(m); biquad(a, sr, 'bp', 240, 0.4); biquad(b, sr, 'bp', 1150, 0.45); const ka = 1 / rms([a]), kb = 0.6 / rms([b]), g = breath(m, 7 + c, 0.45), h = breath(m, 13 - c, 0.25), q = breath(m, 90, 0.75); for (let i = 0; i < m; i++) a[i] = a[i] * ka * g[i] + b[i] * kb * h[i] * q[i]; biquad(a, sr, 'hp', 60); ch.push(seam(a, n)); } return [sr, ...toRms(ch, 0.12)]; },
    // water chuckling along a hull: mid-sized bubbles in little runs over a soft wash
    hull() { const sr = 24000, n = floor(sr * 7.3), m = n + floor(sr * 0.5), o = F(m), w = pink(m); bubbles(o, sr, 170, 1.3, 5.4, 0.4, null, 0.14); biquad(w, sr, 'bp', 760, 0.5); const g = breath(m, 95, 0.15), h = breath(m, 41, 0.3), k = 1.2 * rms([o]) / rms([w]); for (let i = 0; i < m; i++) o[i] = (o[i] * (0.3 + 0.7 * g[i]) + w[i] * k * g[i]) * h[i]; biquad(o, sr, 'lp', 4400); return [sr, ...toRms([seam(o, n)], 0.12)]; },
    // head under: slow bubbles and the thud of the sea
    under() { const sr = 16000, n = floor(sr * 5), m = n + floor(sr * 0.5), ch = []; const lo = noise(m); { let a = 0; for (let i = 0; i < m; i++) { a = 0.985 * a + lo[i] * 0.17; lo[i] = a; } } biquad(lo, sr, 'lp', 170); const kl = 0.11 / rms([lo]), lg = breath(m, 9, 0.4); for (let c = 0; c < 2; c++) { const o = F(m); bubbles(o, sr, 26, 3.2, 13, 0.5, null, 0.22); biquad(o, sr, 'lp', 1500); for (let i = 0; i < m; i++) o[i] += lo[i] * kl * lg[i]; ch.push(seam(o, n)); } return [sr, ...toRms(ch, 0.12)]; },
  };
  const curve = (pts) => (t) => { for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; const u = (t - a) / (b - a || 1); return x * pow(y / x, u); } return pts[pts.length - 1][1]; };
  const SHOT = {
    // top turn, part 1: the flat smack of water leaving the lip
    crack() { const sr = 44100, n = floor(sr * 0.42), o = F(n); const a = noise(n); biquad(a, sr, 'hp', 700); biquad(a, sr, 'lp', rr(5600, 6800)); env(a, sr, (t) => ss(0, 0.0012, t) * (exp(-t * 85) + 0.16 * exp(-t * 16))); mix(o, a, 0.7); const b = noise(n); biquad(b, sr, 'bp', rr(380, 470), 0.9); env(b, sr, (t) => ss(0, 0.003, t) * exp(-t * 26)); mix(o, b, 2.0); mix(o, thump(sr, 0.2, 210, 92, 0.03, 0.14, 0.002), 0.4); drive(o, 1.4); return [sr, 0.9, tail(o, sr)]; },
    // part 2: the sheet it throws, falling in pitch as it opens out
    sheet() { const sr = 44100, L = rr(0.85, 1.0), n = floor(sr * L), a = noise(n), g = breath(n, 120, 0.35); const f = curve([[0, 4200], [0.12, 5200], [0.5, 2600], [1, 1500]]); sweep(a, sr, 1, f, 0.6); for (let i = 0; i < n; i++) { const t = i / sr; a[i] *= g[i] * ss(0, 0.018, t) * exp(-t * 5.2); } bubbles(a, sr, 900, 0.5, 1.8, 0.09, (t) => ss(0, 0.05, t) * pow(1 - t, 2)); biquad(a, sr, 'lp', 7200); return [sr, 0.75, tail(a, sr, 0.1)]; },
    // part 3: it all comes back down like a short rain
    rain() { const sr = 32000, L = 1.9, n = floor(sr * L), ch = []; for (let c = 0; c < 2; c++) { const o = F(n), dens = (t) => ss(0, 0.18, t) * pow(1 - t, 1.7); bubbles(o, sr, 1500, 0.42, 1.25, 0.5, dens, 0.14); bubbles(o, sr, 70, 1.2, 3.4, 0.3, dens, 0.14); const w = noise(n); biquad(w, sr, 'bp', 3400, 0.5); const g = breath(n, 260, 0); for (let i = 0; i < n; i++) o[i] += w[i] * 0.5 * pow(g[i], 2) * dens(i / n); biquad(o, sr, 'lp', 7000); ch.push(tail(o, sr, 0.1)); } return [sr, 0.6, ...ch]; },
    // the wave under you simply stops
    thud() { const sr = 32000, n = floor(sr * 0.75), o = thump(sr, 0.75, 98, 41, 0.05, 0.55, 0.006); const b = noise(n); biquad(b, sr, 'lp', 240); env(b, sr, (t) => ss(0, 0.008, t) * exp(-t * 11)); mix(o, b, 1.6); drive(o, 1.5); return [sr, 0.95, tail(o, sr)]; },
    // hull and body into water: slap, cavity, then the crown of the splash
    splash() { const sr = 44100, L = 1.25, n = floor(sr * L), ch = []; const slap = noise(n); biquad(slap, sr, 'bp', 760, 0.6); env(slap, sr, (t) => ss(0, 0.002, t) * exp(-t * 32)); const cav = thump(sr, 0.5, 168, 250, 0.16, 0.3, 0.05); for (let c = 0; c < 2; c++) { const o = F(n), a = noise(n), g = breath(n, 110, 0.3); sweep(a, sr, 1, curve([[0, 1500], [0.08, 3300], [0.4, 2300], [1, 1100]]), 0.55); for (let i = 0; i < n; i++) { const t = i / sr; a[i] *= g[i] * (0.4 * exp(-t * 30) + ss(0, 0.06, t) * exp(-t * 5.5)); } mix(o, a, 1.1); mix(o, slap, 1.3); mix(o, cav, 0.12, floor(sr * 0.03)); bubbles(o, sr, 900, 0.5, 2.2, 0.15, (t) => ss(0.02, 0.12, t) * pow(1 - t, 1.6), 0.14); bubbles(o, sr, 60, 2.2, 6, 0.12, (t) => ss(0.02, 0.12, t) * pow(1 - t, 2.4), 0.16); biquad(o, sr, 'lp', 6800); ch.push(tail(o, sr, 0.12)); } return [sr, 0.85, ...ch]; },
    // tail popped off the lip: hollow board, then a lick of water
    pop() { const sr = 32000, n = floor(sr * 0.32), o = thump(sr, 0.32, 230, 118, 0.022, 0.16, 0.002); mix(o, modal(sr, 0.2, [[318, 0.35, 0.09], [640, 0.2, 0.05], [1030, 0.08, 0.03]])); const w = noise(n); sweep(w, sr, 1, curve([[0, 900], [0.5, 3600], [1, 4200]]), 1); env(w, sr, (t) => ss(0, 0.02, t) * exp(-t * 18)); mix(o, w, 0.35); return [sr, 0.85, tail(o, sr)]; },
    // leaving the water: the hiss is pulled up and away
    lift() { const sr = 32000, L = 0.75, n = floor(sr * L), w = noise(n); sweep(w, sr, 1, curve([[0, 700], [0.35, 2600], [1, 5200]]), 0.9); env(w, sr, (t) => ss(0, 0.05, t) * exp(-t * 6.5)); bubbles(w, sr, 260, 0.6, 1.6, 0.14, (t) => pow(1 - t, 2)); return [sr, 0.6, tail(w, sr, 0.1)]; },
    // a hand closing on the rail
    tapp() { const sr = 32000, n = floor(sr * 0.16), o = thump(sr, 0.16, 260, 190, 0.012, 0.075, 0.0015); const w = noise(n); biquad(w, sr, 'bp', 1300, 0.7); env(w, sr, (t) => ss(0, 0.001, t) * exp(-t * 95)); mix(o, w, 0.6); return [sr, 0.7, tail(o, sr)]; },
    // pump released well: a rubbery swell that rises and lets go
    whoomp() { const sr = 32000, L = 0.72, n = floor(sr * L), o = F(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, u = i / n; ph += TAU * (52 + 34 * ss(0, 0.5, u)) / sr; const e = ss(0, 0.1, t) * exp(-max(0, t - 0.12) * 9); o[i] = 0.42 * sin(ph) * e; } const w = noise(n); const gw = breath(n, 34, 0.35), lo = noise(n); biquad(lo, sr, 'bp', 135, 0.7); sweep(w, sr, 1, curve([[0, 170], [0.45, 620], [1, 1250]]), 0.75); for (let i = 0; i < n; i++) { const t = i / sr, e = ss(0, 0.16, t) * (1 - ss(0.22, 0.7, t)); w[i] *= e * gw[i]; lo[i] *= e; } mix(o, w, 1.0); mix(o, lo, 2.6); drive(o, 1.3, 0.1); biquad(o, sr, 'hp', 38); return [sr, 0.7, tail(o, sr, 0.06)]; },
    // rail set: the short "shhp" that starts a carve
    bite() { const sr = 44100, L = 0.4, n = floor(sr * L), w = noise(n), g = breath(n, 60, 0.4); const up = rr(0.9, 1.15); sweep(w, sr, 1, curve([[0, 1300 * up], [0.25, 3300 * up], [1, 1900 * up]]), 0.7); for (let i = 0; i < n; i++) { const t = i / sr; w[i] *= g[i] * ss(0, 0.045, t) * exp(-t * 9); } biquad(w, sr, 'lp', 7000); return [sr, 0.6, tail(w, sr, 0.05)]; },
    // the curtain comes over: air pressure folding shut
    close() { const sr = 32000, L = 1.5, n = floor(sr * L), ch = []; const b = thump(sr, L, 44, 62, 0.4, 1.4, 0.25); for (let c = 0; c < 2; c++) { const o = noise(n), g = breath(n, 50, 0.4); sweep(o, sr, 0, curve([[0, 4200], [0.35, 1300], [1, 260]]), 1.1); for (let i = 0; i < n; i++) { const t = i / sr; o[i] = o[i] * g[i] * ss(0, 0.28, t) * exp(-max(0, t - 0.3) * 3) + b[i] * 0.5; } ch.push(tail(o, sr, 0.25)); } return [sr, 0.8, ...ch]; },
    // the spit: the tube exhales and throws you into the light
    spit() { const sr = 44100, L = 2.3, n = floor(sr * L), ch = [], mono = noise(n); biquad(mono, sr, 'lp', 300); for (let c = 0; c < 2; c++) { const o = noise(n), g = breath(n, 190, 0.3); sweep(o, sr, 1, curve([[0, 420], [0.1, 1900], [0.18, 3400], [0.5, 2700], [1, 3600]]), 0.5); for (let i = 0; i < n; i++) { const t = i / sr, e = pow(ss(0, 0.3, t), 1.6) * (0.72 * exp(-max(0, t - 0.3) * 4.6) + 0.28 * exp(-max(0, t - 0.3) * 1.7)); o[i] = o[i] * g[i] * e * 1.4 + mono[i] * 1.9 * e * exp(-max(0, t - 0.3) * 4); } bubbles(o, sr, 800, 0.5, 2, 0.1, (t) => ss(0.12, 0.3, t) * pow(1 - t, 1.5)); biquad(o, sr, 'lp', 7200); ch.push(tail(o, sr, 0.4)); } return [sr, 0.85, ...ch]; },
    // going under, and coming back
    plunge() { const sr = 32000, L = 1.7, n = floor(sr * L), ch = []; const b = thump(sr, L, 120, 36, 0.12, 1.0, 0.004); for (let c = 0; c < 2; c++) { const o = noise(n); sweep(o, sr, 0, curve([[0, 5200], [0.1, 1500], [0.35, 420], [1, 200]]), 0.9); env(o, sr, (t) => ss(0, 0.004, t) * (0.7 * exp(-t * 6) + 0.3 * exp(-t * 2))); mix(o, b, 0.7); bubbles(o, sr, 90, 2, 11, 0.3, (t) => ss(0.05, 0.2, t) * (1 - t), 0.2); ch.push(tail(o, sr, 0.3)); } return [sr, 0.9, ...ch]; },
    // a warm breath let go: dolphin (short, high) or whale (slow, low), by playback rate
    blow() { const sr = 32000, L = 0.9, n = floor(sr * L), w = noise(n), t0 = noise(n); sweep(w, sr, 1, curve([[0, 650], [0.12, 1900], [0.5, 1300], [1, 700]]), 0.6); biquad(t0, sr, 'bp', 310, 2.2); for (let i = 0; i < n; i++) { const t = i / sr, e = ss(0, 0.03, t) * (0.75 * exp(-t * 8) + 0.25 * exp(-t * 3.4)); w[i] = (w[i] + t0[i] * 1.6) * e; } biquad(w, sr, 'lp', 5200); return [sr, 0.7, tail(w, sr, 0.15)]; },
    // forty tons, a long way off: no treble left, all chest
    boom() { const sr = 16000, L = 3, n = floor(sr * L), ch = []; const b = thump(sr, L, 74, 36, 0.16, 1.7, 0.03); for (let c = 0; c < 2; c++) { const o = noise(n), g = breath(n, 60, 0.35); sweep(o, sr, 0, curve([[0, 500], [0.06, 1700], [0.4, 700], [1, 260]]), 0.6); for (let i = 0; i < n; i++) { const t = i / sr; o[i] = o[i] * g[i] * ss(0, 0.09, t) * (0.7 * exp(-t * 3.2) + 0.3 * exp(-t * 1.3)) + b[i] * 0.8; } ch.push(tail(o, sr, 0.5)); } return [sr, 0.85, ...ch]; },
    // the bottom of the board meets a bit of chop: a small hollow slap and what it leaves behind
    lap() { const sr = 32000, L = 0.42, n = floor(sr * L), o = thump(sr, L, rr(250, 330), rr(150, 190), 0.02, 0.1, 0.004), w = noise(n), k = rr(38, 58); biquad(w, sr, 'bp', rr(520, 880), 0.8); env(w, sr, (t) => ss(0, 0.005, t) * exp(-t * k)); for (let i = 0; i < n; i++) o[i] = o[i] * 0.4 + w[i] * 1.2; bubbles(o, sr, 240, 1.2, 4.6, 0.11, (t) => ss(0.04, 0.2, t) * pow(1 - t, 2), 0.14); biquad(o, sr, 'lp', 3600); return [sr, 0.7, tail(o, sr, 0.08)]; },
    // a gull, some way off: up quickly, a long fall, and the bit of echo open water gives back.
    // One lazy mew, a short remark, three in a row, and the long laughing call
    gull(v) {
      const sr = 24000, C = [[[0, 0.66, 1]], [[0, 0.34, 1], [0.5, 0.26, 0.6]], [[0, 0.3, 0.8], [0.4, 0.3, 1], [0.78, 0.36, 0.9]], [[0, 0.55, 0.7], [0.68, 0.32, 1], [1.06, 0.29, 1], [1.4, 0.27, 0.85], [1.72, 0.26, 0.7], [2.03, 0.25, 0.5]]][v % 4], e = C[C.length - 1], n = floor(sr * (e[0] + e[1] + 0.9)), o = F(n), base = rr(0.9, 1.08);
      const throat = (f) => 0.16 + exp(-pow((f - 1650) / 700, 2)) + 0.5 * exp(-pow((f - 3100) / 800, 2)), G = F(10);
      for (const [at, len, a] of C) { const m = floor(len * sr), s = floor(at * sr); let ph = 0; for (let i = 0; i < m; i++) { const u = i / m, t = i / sr, f = base * (600 + 560 * ss(0, 0.2, u) - 470 * ss(0.28, 1, u) + 12 * sin(TAU * 31 * t)); ph += TAU * f / sr; if ((i & 63) === 0) for (let h = 1; h < 10; h++) G[h] = f * h < sr * 0.42 ? throat(f * h) : 0; let x = 0; for (let h = 1; h < 10; h++) x += G[h] * sin(h * ph); o[s + i] += x * a * ss(0, 0.09, u) * (1 - ss(0.62, 1, u)) * (0.9 + 0.1 * sin(TAU * 62 * t)); } }
      const dry = o.slice(); biquad(dry, sr, 'lp', 1500); for (let k = 0; k < 16; k++) { const t = 0.05 + 0.6 * pow(R(), 1.4); mix(o, dry, 0.15 * exp(-t * 3.2) * (R() < 0.5 ? -1 : 1), floor(t * sr)); } biquad(o, sr, 'lp', 3800); biquad(o, sr, 'hp', 450); return [sr, 0.6, tail(o, sr, 0.3)];
    },
    gasp() { const sr = 44100, L = 1.7, n = floor(sr * L), ch = []; for (let c = 0; c < 2; c++) { const o = noise(n), g = breath(n, 120, 0.3); sweep(o, sr, 1, curve([[0, 500], [0.12, 2300], [0.3, 3300], [1, 2000]]), 0.5); for (let i = 0; i < n; i++) { const t = i / sr; o[i] *= g[i] * pow(ss(0, 0.16, t), 1.5) * exp(-max(0, t - 0.16) * 4.2); } bubbles(o, sr, 1000, 0.5, 2, 0.14, (t) => ss(0.05, 0.14, t) * pow(1 - t, 2), 0.14); bubbles(o, sr, 50, 2.5, 7, 0.12, (t) => ss(0.05, 0.14, t) * pow(1 - t, 3), 0.16); biquad(o, sr, 'lp', 7000); ch.push(tail(o, sr, 0.3)); } return [sr, 0.75, ...ch]; },
  };

  // ------------------------------------------------------------------ rooms
  const ROOM = { // cooked at 48 kHz; samples.js resamples if the context differs
    // big soft hall: slow bloom, dark tail
    hall() { const sr = 48000, n = floor(sr * 3.1), ch = []; for (let c = 0; c < 2; c++) { const o = F(n); let a = 0, b = 0, h = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = 1 - exp(-TAU * (650 + 6200 * exp(-t * 2.1)) / sr); a += k * (R() * 2 - 1 - a); b += k * (a - b); h += 0.021 * (b - h); o[i] = (b - h) * exp(-t * 2.15) * ss(0.012, 0.075, t) / sqrt(k); } for (let k = 0; k < 9; k++) { const at = floor(sr * rr(0.013, 0.085)), g = rr(0.6, 1.4) * (R() < 0.5 ? -1 : 1); for (let j = 0; j < 40; j++) o[at + j] += g * exp(-j / 9) * 0.5; } ch.push(tail(o, sr, 0.5)); } const g = 1 / sqrt(rms(ch) ** 2 * n); for (const x of ch) for (let i = 0; i < n; i++) x[i] *= g; return [sr, ...ch]; },
    // two springs in a tin tank: every echo is a little falling chirp
    spring() { const sr = 48000, n = floor(sr * 2.1), ch = []; for (let c = 0; c < 2; c++) { const D = floor(sr * (c ? 0.0412 : 0.0367)), M = 5, A = 0.62, S = 58; const o = F(n), W = floor(sr * 0.21); let x = F(W); x[0] = 1; let g = 1, l = 0;
      for (let e = 0; e * D < n - W; e++) { // each trip down the spring smears the chirp a little further
        for (let s = 0; s < (e ? 11 : S); s++) { const y = F(W); for (let i = 0; i < W; i++) y[i] = A * x[i] + (i >= M ? x[i - M] - A * y[i - M] : 0); x = y; }
        mix(o, x, g * (e % 2 ? -1 : 1), e * D); l = 0; for (let i = 0; i < W; i++) { l += 0.72 * (x[i] - l); x[i] = l; } g *= 0.95; }
      biquad(o, sr, 'lp', 3700, 0.7); biquad(o, sr, 'lp', 4200, 0.7); biquad(o, sr, 'hp', 170); env(o, sr, (t) => exp(-t * 0.8)); ch.push(tail(o, sr, 0.4)); } const l = ch[0].slice(), r = ch[1].slice(); for (let i = 0; i < n; i++) { ch[0][i] = l[i] + 0.35 * r[i]; ch[1][i] = r[i] + 0.35 * l[i]; } const g = 1 / sqrt(rms(ch) ** 2 * n); for (const x of ch) for (let i = 0; i < n; i++) x[i] *= g; return [sr, ...ch]; },
    // inside the barrel: a wet cylinder. A cluster of low modes and a flutter
    tube() { const sr = 48000, n = floor(sr * 1.5), ch = []; for (let c = 0; c < 2; c++) { const m = []; for (let k = 0; k < 90; k++) { const f = 165 * pow(1 + k, 0.62) * rr(0.97, 1.03) * (c ? 1.017 : 1); m.push([f, rr(0.4, 1) * (R() < 0.5 ? -1 : 1) * exp(-pow(Math.log(f / 420) / 0.95, 2)), 0.85 / (1 + pow(f / 900, 1.1))]); } const o = modal(sr, 1.5, m), w = noise(n); sweep(w, sr, 0, (t) => 3200 * exp(-t * 3) + 300, 0.7); for (let i = 0; i < n; i++) { const t = i / sr; w[i] *= exp(-t * 5.5) * (0.6 + 0.4 * cos(TAU * 74 * t)); } const k = 0.8 * rms([o]) / rms([w]); mix(o, w, k); biquad(o, sr, 'hp', 90); ch.push(tail(o, sr, 0.3)); } const g = 1 / sqrt(rms(ch) ** 2 * n); for (const x of ch) for (let i = 0; i < n; i++) x[i] *= g; return [sr, ...ch]; },
  };

  // Cook one order: 'inst/gtr/52', 'pad/warm/55', 'drum/tap/1', 'loop/roar',
  // 'shot/crack/0', 'room/hall'. Returns {name, sr, ch:[Float32Array...]}
  return function cook(name) {
    R = rng(hash(name)); const [kind, id, v] = name.split('/'); let sr, ch;
    if (kind === 'inst') { const [s, x, head = 0.0012] = INST[id](mtof(+v), +v); sr = s; ch = [tail(x, s, 0.35, head)]; toPeak(ch, 0.9); }
    else if (kind === 'pad') { [sr, ...ch] = PAD[id](mtof(+v)); }
    else if (kind === 'loop') { [sr, ...ch] = LOOP[id](); }
    else if (kind === 'room') { [sr, ...ch] = ROOM[id](); }
    else { let p; [sr, p, ...ch] = (kind === 'drum' ? DRUM : SHOT)[id](+v || 0); toPeak(ch, p); }
    return { name, sr, ch };
  };
}
