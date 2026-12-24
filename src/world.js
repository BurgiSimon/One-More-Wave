// THE WORLD - what lies where, for ever, in every direction.
// ---------------------------------------------------------------------------
// The swell travels toward the beach and everything else in the game is told in
// a frame that travels with it. Places do not: they stand on the ground.
//     ground X = x        ground Z = z - wave.drift
//
// Places sit on a loose honeycomb, one to a cell, nudged about by the cell's own
// seed, so riding back finds the same island again. Neighbours in a honeycomb can
// be told apart with three colours, and that is what keeps the sea well composed:
//
//   colour 0  an island, so wherever you are one stands within a mile
//   colour 1  water with a character of its own, now and then simply open sea
//   colour 2  something slender: sea stacks, an arch, sometimes a bank
//
// No two neighbours are ever the same kind of thing and none crowds another.
// Kind, shape and name are dealt in rotation rather than thrown, so the same
// island or name never turns up twice in a row.
//
//   land    island · stacks · arch    rocks you ride round (the arch: through)
//   water   reef    hollow waves over shallow turquoise
//           bank    wedges that stand up into ramps
//           deep    big rolling swell a long way from anything
//
// A ride begins in open water at `home`, with a few places set by hand around it.
// While the title is up the world is adrift: it keeps pace with the surfer, so the
// opening view is always the one that was composed, however long somebody waits.
//
// near        the places round the rider, nearest first. Each has kind, name, X, Z, r (how
//             far its land or shoal goes), reach (how far you can tell), h (land height),
//             rocks [{X, Z, r, h}] in ground metres, seed, form (what an island looks like),
//             face (radians: an arch is ridden through along this heading, see below), and
//             x, z in the travelling frame plus dist, refreshed every tick
// here        the place the rider is at, or null
// swell(x,z)  how tall the swell stands here: 1 normal, ~0 in the lee of land, up to 1.7 out deep
// shore(x,z)  metres to the nearest rock (negative = inside), with the way out in .nx .nz and that rock's place in .place
// guests      solid things that are not places (a boat at anchor): push {X, Z, r} in ground metres; r = 0 while it is away
// taste(x,z)  the kind of water here ('reef' | 'bank' | 'deep' | 'point' | null), how strongly in .w, and .place
// bus 'place' {place}   the rider has come within reach of somewhere
import { lerp, smooth, rng } from './mathx.js';

export const CELL = 860, ROW = 640;   // metres between places along the swell lines, and from one row of them to the next
const SIGHT = 1500;                   // land further off than this is not drawn, and nothing here asks about it

// what each colour deals, in turn
const LAND = ['volcano', 'cay', 'light', 'karst', 'saddle'];
const WATER = ['reef', 'deep', 'bank', 'reef', null, 'deep', 'bank'];
const SLIM = ['arch', 'stacks', 'bank', 'stacks', 'arch', 'reef', 'stacks'];
const NAMES = {
  volcano: ['Kettle Island', 'The Widow', 'Old Smoke', 'Sleeping Giant', 'Ember Island', 'Cloud Island', 'Thunder Hill'],
  cay: ['Hammock Island', 'Isla Sola', 'Slow Island', 'Sugar Cay', 'Mango Cay', 'Siesta Island', 'Barefoot Cay'],
  light: ['Candle Island', 'Keeper’s Island', 'Last Light', 'Gull Light', 'Homeward Light', 'North Star', 'Matchstick Point'],
  karst: ['Heron Island', 'Moss Towers', 'The Elephants', 'Swallow Rocks', 'Green Lanterns', 'Fern Island', 'The Orchard'],
  saddle: ['Saddle Island', 'Camel Island', 'Two Brothers', 'Goat Island', 'Swayback', 'Turtle Island', 'Teapot Island'],
  stacks: ['Old Teeth', 'The Choir', 'Three Monks', 'Broken Comb', 'The Chessmen', 'Tall Friends', 'The Candles'],
  arch: ['The Needle’s Eye', 'Sea Gate', 'The Keyhole', 'Whale Door', 'Thread the Needle', 'Moon Door', 'The Ring'],
  reef: ['Parrot Reef', 'Mirror Reef', 'Honeycomb', 'Shallow Green', 'Lace Reef', 'Bottle Reef', 'Pearl Reef'],
  bank: ['Long Bank', 'Wedge Bank', 'Sandpiper Bank', 'The Steps', 'Pelican Bank', 'Skipping Stones', 'Seesaw Bank'],
  deep: ['Outer Water', 'Blue Hills', 'The Long Swell', 'Big Quiet', 'Far Blue', 'The Slow Hills', 'Whale Road'],
};
// Round the start, in metres from where the ride begins (+x to the right along the wave, -z the beach). A wave
// ridden to the right carries you 12 m along and 6 m in every second: straight toward the arch, with the sun behind it.
const HOME = {
  '0,0': null,
  '0,-1': { name: 'Sun Gate', kind: 'arch', x: 640, z: -380, face: 0.38 },
  '1,0': { name: 'Lantern Island', kind: 'island', form: 'light', x: 1040, z: -150 },
  '-1,-1': { name: 'The Sisters', kind: 'stacks', x: -620, z: -345 },
  '-1,0': { name: 'Little Palm', kind: 'island', form: 'cay', x: -950, z: -30 },
  '0,1': { name: 'Green Mountain', kind: 'island', form: 'volcano', x: 330, z: 450 },
  '-1,1': { name: 'The Ramps', kind: 'bank', x: -420, z: 590 },
  '0,-2': { name: 'Glass Reef', kind: 'reef', x: 60, z: -1080 },
};
const hash = (a, b, s) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const mod = (a, n) => ((a % n) + n) % n;

export class World {
  constructor(wave, bus, seed = 5) {
    this.wave = wave; this.bus = bus; this.seed = seed; this.cells = new Map(); this.near = []; this.land = []; this.water = []; this.here = null; this.home = { X: 0, Z: 0 }; this.adrift = false; this.guests = [];
    this._t = 0; this._o = { d: 1e9, nx: 0, nz: 1, place: null }; this._k = { kind: null, w: 0, place: null }; this._lee = new Float64Array(64); this._lees = 0; this._deep = new Float64Array(32); this._deeps = 0;
    bus.on('start', () => { this.adrift = false; });
  }
  // which cell a point of the ground lies in
  _cell(X, Z) { const j = Math.round((Z - this.home.Z) / ROW); return [Math.round((X - this.home.X) / CELL - (j & 1) / 2), j]; }

  // the place in one cell of the comb, or null
  at(i, j) {
    const key = i + ',' + j; let p = this.cells.get(key); if (p !== undefined) return p; const R = rng(hash(i, j, this.seed)); for (let n = 0; n < 4; n++) R();
    // the comb told in its own two axes: neighbours always differ by one in colour
    const q = i - Math.floor(j / 2), colour = mod(q - j + 1, 3), m = (q - j + 1 - colour) / 3, turn = 3 * m + j + this.seed, set = HOME[key];
    let kind = null, form = null; if (colour === 0) { kind = 'island'; form = LAND[mod(turn, LAND.length)]; } else kind = colour === 1 ? WATER[mod(turn, WATER.length)] : SLIM[mod(turn, SLIM.length)];
    if (set !== undefined) { kind = set && set.kind; form = set?.form || null; } if (!kind) { this.cells.set(key, null); return null; }
    const bx = set ? set.x : (i + (j & 1) / 2 + 0.28 * (R() - 0.5)) * CELL, bz = set ? set.z : (j + 0.30 * (R() - 0.5)) * ROW, land = kind === 'island' || kind === 'stacks' || kind === 'arch', N = NAMES[form || kind], rocks = [];
    const rock = (x, z, r, h) => rocks.push({ dx: x, dz: z, X: 0, Z: 0, r, h }); let r = 0, h = 0, face = 0;
    if (kind === 'island') r = this._island(form, R, rock);
    else if (kind === 'stacks') { // a tall one, and company on one side of it
      let a = R() * 6.28; rock(0, 0, lerp(10, 12.5, R()), lerp(30, 38, R())); const n = 3 + Math.floor(R() * 2); for (let k = 0; k < n; k++) { a += 0.75 + 0.9 * R(); const d = 25 + 8 * k + 7 * R(); rock(Math.cos(a) * d, Math.sin(a) * d, lerp(5, 8.5, R()) - 0.7 * k, lerp(14, 27, R()) - 2.5 * k); }
    } else if (kind === 'arch') { // two feet 38 m apart, set so that riding along the wave, and in with it, goes through and into the light
      face = set?.face ?? lerp(0.14, 0.56, R()); const c = Math.sin(face), s = Math.cos(face); rock(-c * 19, -s * 19, 7, 30); rock(c * 19, s * 19, 7, 30); const o = R() < 0.5 ? -1 : 1, d = 46 + 6 * R(), b = 7 * (R() - 0.5); rock(o * c * d + s * b, o * s * d - c * b, 3.4, lerp(11, 17, R()));
    } else r = kind === 'deep' ? 320 : lerp(200, 260, R());
    for (const k of rocks) { r = Math.max(r, Math.hypot(k.dx, k.dz) + k.r); h = Math.max(h, k.h); }
    p = { id: key, kind, form: form || kind, land, name: set?.name || N[mod(m + 2 * j + 3 * colour + this.seed, N.length)], bx, bz, X: 0, Z: 0, r, h, face, reach: land ? r + 150 : r, rocks, seed: hash(i, j, 77 + this.seed), x: 0, z: 0, dist: 1e9 };
    this._put(p); this.cells.set(key, p); return p;
  }
  // The ground plan of an island: overlapping rounds of rock and sand, the biggest first. h: how high each one rises.
  _island(form, R, rock) {
    const a = R() * 6.28, c = Math.cos(a), s = Math.sin(a), out = (b, d, r, h) => rock(Math.cos(b) * d, Math.sin(b) * d, r, h); let r;
    if (form === 'volcano') { r = lerp(72, 90, R()); rock(0, 0, r, lerp(68, 88, R())); out(a, r * 0.66, r * 0.58, 26); out(a + 2.2 + R(), r + 16, lerp(4, 6, R()), 15); }
    else if (form === 'saddle') { r = lerp(56, 68, R()); rock(-c * r * 0.42, -s * r * 0.42, r, lerp(50, 62, R())); rock(c * r * 0.62, s * r * 0.62, r * 0.78, lerp(34, 44, R())); out(a + 1.5, r + 14, 4.5, 11); }
    else if (form === 'cay') { r = lerp(44, 54, R()); rock(0, 0, r, 5); out(a, r * 0.72, r * 0.62, 3.5); }
    else if (form === 'light') { r = lerp(46, 54, R()); rock(0, 0, r, lerp(17, 21, R())); out(a, r * 0.80, r * 0.55, 13); out(a + 0.25, r * 1.62, 5, 8); out(a + 3.4, r + 13, 3.6, 9); }
    else { r = lerp(30, 36, R()); rock(0, 0, r, lerp(60, 74, R())); out(a, r + 13, r * 0.58, lerp(38, 50, R())); out(a + 1.35 + 0.4 * R(), r + 24, r * 0.40, lerp(28, 40, R())); out(a - 1.5 - 0.5 * R(), r + 20, r * 0.30, lerp(18, 28, R())); out(a + 2.9, r + 12, 4.4, 10); }
    return 0;
  }
  _put(p) { const H = this.home; p.X = p.bx + H.X; p.Z = p.bz + H.Z; p.x = p.X; p.z = p.Z + this.wave.drift; for (const k of p.rocks) { k.X = p.X + k.dx; k.Z = p.Z + k.dz; } }

  update(dt, r) {
    const drift = this.wave.drift, X = r.x, Z = r.p.z - drift; this._t -= dt;
    if (this.adrift) { this.home.X = X; this.home.Z = this.wave.k * 128 - drift; for (const p of this.cells.values()) if (p) this._put(p); }
    if (this._t <= 0) {
      this._t = 0.5; const [i, j] = this._cell(X, Z); this.near.length = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const p = this.at(i + a, j + b); if (p) this.near.push(p); }
      if (this.cells.size > 400) for (const key of this.cells.keys()) { const c = key.split(','); if (Math.abs(c[0] - i) > 6 || Math.abs(c[1] - j) > 6) this.cells.delete(key); }
    }
    for (const p of this.near) { p.z = p.Z + drift; p.dist = Math.hypot(p.X - X, p.Z - Z); } this.near.sort(nearer);
    this.land.length = this.water.length = 0; for (const p of this.near) if (p.dist < SIGHT) (p.land ? this.land : this.water).push(p); this._shadows();
    let h = this.here; if (h && !(h.dist < h.reach * 1.2 + 20)) h = null; const n = this.near[0]; if (n && n !== h && n.dist < n.reach) h = n; if (h !== this.here) { this.here = h; if (h) this.bus.emit('place', { place: h }); }
  }
  // Everything swell() needs, laid out flat: it is asked thousands of times a frame. [x, half width, z in the travelling frame, how far in, strength]
  _shadows() {
    const L = this._lee, D = this._deep; let n = 0, m = 0;
    for (const p of this.land) { if (p.kind === 'arch' || p.dist > 1250 || n > 11) continue; const isle = p.kind === 'island', R = isle ? Math.max(p.rocks[0].r, 40) : 13, k = n++ * 5; L[k] = p.X + (isle ? 0.4 * p.rocks[1].dx : 0); L[k + 1] = R; L[k + 2] = p.z + (isle ? 0.4 * p.rocks[1].dz : 0); L[k + 3] = isle ? 6 : 5; L[k + 4] = isle ? 0.95 : 0.5; }
    for (const p of this.water) { if (p.dist > p.r + 900 || m > 5) continue; const k = m++ * 5; D[k] = p.X; D[k + 1] = p.r; D[k + 2] = p.z; D[k + 3] = p.kind === 'deep' ? 0.7 : p.kind === 'bank' ? 0.34 : 0.12; D[k + 4] = p.r * p.r; }
    this._lees = n; this._deeps = m;
  }
  swell(x, z) {
    const L = this._lee, D = this._deep; let s = 1;
    for (let i = 0, k = 0; i < this._lees; i++, k += 5) { // the lee: a shadow on the beach side that slowly closes in from its edges
      const R = L[k + 1], a = Math.abs(x - L[k]) / R; if (a > 1.7) continue; const b = (L[k + 2] - z) / R, far = L[k + 3]; if (b < -1.1 || b > far) continue;
      s *= 1 - L[k + 4] * smooth(1.7 - 0.06 * b, 0.85 - 0.12 * b, a) * smooth(-1.1, -0.1, b) * smooth(far, 1.4, b);
    }
    for (let i = 0, k = 0; i < this._deeps; i++, k += 5) { const dx = x - D[k], dz = z - D[k + 2], q = dx * dx + dz * dz; if (q < D[k + 4]) s *= 1 + D[k + 3] * smooth(1, 0.45, Math.sqrt(q) / D[k + 1]); }
    return s;
  }
  shore(x, z, o = this._o) {
    const Z = z - this.wave.drift; o.d = 1e9; o.nx = 0; o.nz = 1; o.place = null;
    for (const p of this.land) { if (p.dist > p.r + 400) continue; for (const q of p.rocks) { const dx = x - q.X, dz = Z - q.Z, l = Math.hypot(dx, dz) || 1e-6; if (l - q.r < o.d) { o.d = l - q.r; o.nx = dx / l; o.nz = dz / l; o.place = p; } } }
    for (const q of this.guests) { if (!(q.r > 0)) continue; const dx = x - q.X, dz = Z - q.Z, l = Math.hypot(dx, dz) || 1e-6; if (l - q.r < o.d) { o.d = l - q.r; o.nx = dx / l; o.nz = dz / l; o.place = null; } }
    return o;
  }
  taste(x, z, o = this._k) {
    const Z = z - this.wave.drift; o.kind = null; o.w = 0; o.place = null;
    for (const p of this.near) { if (p.dist > 1600) break; const d = Math.hypot(x - p.X, Z - p.Z), w = p.land ? 0.6 * smooth(p.r + 260, p.r + 60, d) : smooth(p.r, p.r * 0.55, d); if (w > o.w) { o.w = w; o.kind = p.land ? 'point' : p.kind; o.place = p; } }
    return o;
  }
}
const nearer = (a, b) => a.dist - b.dist;
