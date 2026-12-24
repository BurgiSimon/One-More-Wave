// THE FIELD - every piece of breaking water around you, heard from where it is.
// ---------------------------------------------------------------------------
//   Ear    the lens as a pair of ears: which side, how far, what stands between
//   Field  a handful of voices that follow the loudest sources. A break has
//          three: a curl running each way and the white water between them.
//          Rocks are the fourth kind, they answer every line of swell that
//          arrives. A voice never jumps from one source to another: it fades
//          out where it is, moves while it is silent and comes up again there.
//
// Close to, a wave is a wall of sound with an edge to it; the further off, the
// darker, and a swell standing in the way takes the rest of the edge off. So
// behind the back of a wave the room goes quiet, and from the top of a swell you
// hear the whole sea for a moment.
import { GAP } from '../wave.js';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sat = (v) => clamp(v, 0, 1), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const LEFT = 0, RIGHT = 1, WHITE = 2, ROCK = 3;   // which part of a break (or a rock) a source is

export class Ear {
  constructor() { this.x = 0; this.y = 2; this.z = 0; this.fx = 1; this.fz = 0; this.d = 0; this.side = 0; this.front = 1; }
  // the lens, from its own matrix: + side is the right of the picture, whichever way that points at sea
  follow(cam, r) {
    const e = cam?.matrixWorld?.elements; if (!e) { this.x = r.p.x; this.y = r.p.y + 1.5; this.z = r.p.z; this.fx = r.side || 1; this.fz = 0; return; }
    this.x = e[12]; this.y = e[13]; this.z = e[14]; const l = Math.hypot(e[8], e[10]); if (l > 0.05) { this.fx = -e[8] / l; this.fz = -e[10] / l; }
  }
  // how far a point is, how much to the side (-1 left .. 1 right) and how much in front. Fills d, side, front
  hear(x, z) { const X = x - this.x, Z = z - this.z, d = this.d = Math.hypot(X, Z); this.side = this.across(X, Z) / (d + 5); this.front = (X * this.fx + Z * this.fz) / (d + 1); return this; }
  across(x, z) { return z * this.fx - x * this.fz; }   // of a direction: its share toward the right
}

export class Field {
  constructor(voices) {
    this.voices = voices; this.keep = voices.length - 1;             // one always free to pick up the next source
    this.pool = Array.from({ length: 48 }, () => ({ src: null, part: 0, pow: 0, loud: 0 })); this.n = 0; this.best = [];
    for (const v of voices) Object.assign(v, { src: null, part: 0, x: 0, y: 1, z: 0, pow: 0, shade: 0, free: -9, out: 0, D: 0, side: 0, seen: false, a: Math.random() * 6, b: Math.random() * 6 });
    this._t = 0; this._i = 0; this.near = 0; this.dist = 999; this.side = 0; this.surge = null;
  }
  // how much the swell between here and there takes away, 0..1
  shade(w, e, x, y, z) {
    const dz = z - e.z; if (Math.abs(dz) < 1) return 0; let open = 1; const a = Math.ceil(Math.min(z, e.z) / GAP - 0.2), b = Math.floor(Math.max(z, e.z) / GAP + 0.2);
    for (let k = a; k <= b; k++) {
      const g = (k * GAP - e.z) / dz, S = w.state(lerp(e.x, x, sat(g)), k), t = (S.zc - e.z) / dz; if (t <= 0 || t >= 1) continue;
      const over = S.H - lerp(e.y, y, t), by = Math.min(t, 1 - t) * Math.abs(dz);   // a hill right beside you or right beside the sound hides it better than one half way
      open *= 1 - smooth(-0.6, 2.2, over) * (0.35 + 0.65 / (1 + by / 22));
    }
    return 1 - open;
  }
  _add(src, part, pow, x, z, e, first = 0) { if (pow < 0.004 || this.n >= this.pool.length) return; const c = this.pool[this.n++]; c.src = src; c.part = part; c.pow = pow; c.loud = first + pow / (1 + Math.hypot(x - e.x, z - e.z) / 14); }
  // the white water is long: it is heard from its nearest end
  _white(b, e) { const m = (b.a + b.b) / 2, h = Math.max(0, (b.b - b.a) / 2 - 10); return clamp(e.x, m - h, m + h); }
  _power(src, part, S) { return part === WHITE ? 0.55 * src.amp * src.amp * smooth(24, 70, src.b - src.a) * sat(S.H / 2.4) : src.amp * src.amp * sat(S.H / 4.4) * (0.8 + 0.35 * S.ho); }
  // a line of swell meets a rock: it bursts, climbs, and drains off again until the next one
  _rock(q, w) {
    const z = q.Z + w.drift + q.r * 0.6; let k = Math.floor(z / GAP + 0.15), S = w.state(q.X, k); if (z < S.zc) S = w.state(q.X, --k); const t = (z - S.zc) / w.flow;
    q.hit = k; q.since = t; q.H = S.H; return sat(q.r / 14 + 0.35) * (0.1 + 0.75 * sat(S.H / 2.2) * smooth(0, 0.9, t) * Math.exp(-t / 3.2));
  }
  // everything that can be heard, a few times a second
  _scan(now, e, g) {
    const w = g.wave, own = g.dir?.own, on = (g.dir?.with || 0) > 0.2; this.n = 0;
    for (const L of w.breaks.values()) for (const b of L) for (let p = LEFT; p <= WHITE; p++) {
      if ((p === LEFT && b.hasA === false) || (p === RIGHT && b.hasB === false)) continue;   // a break may have only one curl
      const x = p === LEFT ? b.a : p === RIGHT ? b.b : this._white(b, e), S = w.state(x, b.k); this._add(b, p, this._power(b, p, S), x, S.zc - 2, e, on && b === own && p !== (w.dir > 0 ? LEFT : RIGHT) ? 1 : 0);   // the wave you are riding always has its voices
    }
    if (g.world?.land) for (const P of g.world.land) if (P.dist < P.r + 330) for (const q of P.rocks) this._add(q, ROCK, this._rock(q, w), q.X, q.Z + w.drift, e);
    // the loudest few, with a little loyalty to those already sounding
    const B = this.best; B.length = 0; for (const v of this.voices) v.seen = false;
    for (let i = 0; i < this.n; i++) { const c = this.pool[i]; c.taken = null; for (const v of this.voices) if (v.src === c.src && v.part === c.part) { c.taken = v; c.loud *= 1.35; v.seen = true; } }
    for (let j = 0; j < this.keep; j++) { let m = null; for (let i = 0; i < this.n; i++) { const c = this.pool[i]; if (c.loud > 0.006 && !B.includes(c) && (!m || c.loud > m.loud)) m = c; } if (!m) break; B.push(m); }
    for (const v of this.voices) if (v.src && (!v.seen || !B.some((c) => c.taken === v))) this._drop(v, now);
    for (const c of B) if (!c.taken) { const v = this.voices.find((q) => !q.src && now > q.free); if (!v) break; v.src = c.src; v.part = c.part; v.pow = c.pow; v.fresh = true; }
  }
  _drop(v, now) { v.src = null; v.free = now + 1.4; }

  // now and dt in seconds of sound; mix: what the board is doing (see surf.js)
  update(now, dt, e, r, g, st, m) {
    const w = g.wave; if (!w?.breaks) return; this._t -= dt; if (this._t <= 0) { this._t = 0.15; this._scan(now, e, g); }
    const W = g.dir?.own ? g.dir.with : 0, own = g.dir?.own, mine = w.dir > 0 ? RIGHT : LEFT, turn = this._i = (this._i + 1) % this.voices.length; let near = 0, dist = 999, side = 0;
    for (let i = 0; i < this.voices.length; i++) {
      const v = this.voices[i], s = v.src; if (!s) { v.L.to(0, now, 0.3); v.out = 0; continue; }
      const x = v.part === LEFT ? s.a : v.part === RIGHT ? s.b : v.part === WHITE ? this._white(s, e) : s.X; if (v.fresh) v.x = x; else if (Math.abs(x - v.x) > 25) { this._drop(v, now); continue; } v.x = x;   // two breaks became one and the curl is somewhere else: let go here, pick it up there
      if (v.part === ROCK) { v.z = s.Z + w.drift; v.pow = this._rock(s, w); v.y = 1.5; }
      else if (v.fresh || i === turn) { const S = w.state(x, s.k); v.z = S.zc - 0.45 * S.H; v.y = 0.6 * S.H; v.pow = this._power(s, v.part, S); }
      if (v.fresh || i === turn) v.shade = this.shade(w, e, x, v.y, v.z);
      // out in the open: distance, what stands between, and whether it is behind you
      e.hear(x, v.z); const D = e.d, mineNow = s === own && v.part === mine, ride = s === own && (mineNow || v.part === WHITE) ? W : 0, sw = 0.5 + 0.5 * Math.sin(now * 0.57 + v.a + 1.3 * Math.sin(now * 0.171 + v.b)), white = v.part === WHITE;
      const back = 1 - 0.2 * smooth(0.2, -0.8, e.front), hid = 1 - 0.72 * v.shade;
      let G = 0.5 * v.pow * (0.72 + 0.5 * sw) * (white ? 1 / (1 + D / 40) : 1 / (1 + D / 20)) * hid * back, f = (220 + (white ? 1000 : 1500) / (1 + D / 17) ** 1.15 + 120 * sw * v.pow) * (1 - 0.55 * v.shade) * back, pan = 0.8 * e.side;
      // riding it: the curl is always there behind you, and it tells you how close it is
      if (ride > 0) { const n = m.near; G = lerp(G, white ? 0.17 * m.heave : 0.16 * m.heave + 0.34 * n * (0.75 + 0.5 * m.hollow) + 0.12 * m.telegraph, ride); f = lerp(f, white ? 420 + 200 * m.sw : 560 + 1880 * n * n + 260 * m.sw + 260 * m.telegraph, ride); pan *= 1 - 0.4 * ride; }
      else if (v.src !== own) G *= 1 - 0.45 * W;        // and the rest of the sea steps back a little
      v.out = G; v.D = D; v.side = pan; if (D < dist) { dist = D; side = pan; } if (v.part !== ROCK) near = Math.max(near, v.pow / (1 + D / 5.5));
      v.L.to(G * m.air * (1 - 0.52 * m.tube) * m.level, now, v.fresh ? 0.45 : m.quick); v.L.freq.to(Math.max(140, f) * m.dull, now, v.fresh ? 0.01 : 0.15); v.L.pan?.to(clamp(pan, -0.75, 0.75) * (1 - m.tube), now, v.fresh ? 0.01 : 0.14); v.fresh = false;
    }
    this.near = near; this.dist = dist; this.side = side;
  }
}
