// How long does the open sea leave you with nothing? People with different hands
// and different ideas are put down in random spots, and every satisfying thing that
// happens to them is timed.
// node tools/play/roam.mjs [seconds each] [spots] [idea,idea] [keys|mouse|thumb|all] [--trace] [--seed n]
import { makeGame, HANDS, U, rng, wrap } from './sim.mjs'; import { GAP } from '../../src/wave.js';
const secs = +process.argv[2] || 60, spots = +process.argv[3] || 10, arg = (i, d) => (process.argv[i] && process.argv[i][0] !== '-' ? process.argv[i] : d), trace = process.argv.includes('--trace'), si = process.argv.indexOf('--seed'), seed0 = si > 0 ? +process.argv[si + 1] : 1;
const { PI } = Math;
// what people out there want to do. Returns a heading, or null: hands off
const IDEAS = {
  sea: () => () => PI / 2, beach: () => () => -PI / 2, plusX: () => () => 0, minusX: () => () => PI,
  slant: (R) => { const a = (R() - 0.5) * 2 * PI; return () => a; },
  wander: (R) => { let a = 0, n = 0; return (t) => { if (t > n) { n = t + 2 + 6 * R(); a = R() < 0.25 ? null : (R() - 0.5) * 2 * PI; } return a; }; },
  // S-turns down whatever is there
  weave: (R) => { const a = (R() - 0.5) * 2 * PI; return (t) => a + 1.1 * (Math.floor(t / 1.6) % 2 ? 1 : -1); },
  // goes for the nearest wave it can see breaking, rides it for a while, turns off
  hunter: (R) => { let off = 0, on = 0; return (t, v, r, g) => {
    if (r.pocket > 0.6) { on += 1 / 60; if (on > 14) { off = t + 5; on = 0; } } if (t < off) return r.side > 0 ? -PI / 3 : -2 * PI / 3;
    if (r.pocket > 0.35 && Math.abs(r.d) < 70) return null;
    let b = null, m = 1e9; for (const [k, L] of g.wave.breaks) for (const q of L) for (const s of [-1, 1]) { const X = q.curl(s) + s * 28, Z = k * GAP - 6, dx = X - r.x, dz = Z - r.p.z, e = Math.hypot(dx, dz) * (q.dying ? 9 : 1); if (e < m) { m = e; b = [dx, dz, s]; } }
    if (!b) return null; if (m < 16) return b[2] > 0 ? 0 : PI; return Math.atan2(b[1], b[0]); }; },
};
const names = arg(4, 'all') === 'all' ? Object.keys(IDEAS) : process.argv[4].split(','), hands = arg(5, 'all') === 'all' ? Object.keys(HANDS) : [process.argv[5]];
const q = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))] : 0), f = (v, n = 1) => v.toFixed(n).padStart(5);
console.log('idea    hands | first p50 p90 max | gap p50 p90 max  >8s%  >8s% off a wave | per min: drop turn air tube snap | speed p10 p50 p90 | on a wave% | wipes | worst');
const ALL = [];
for (const name of names) for (const hand of hands) {
  const A = { first: [], gaps: [], long: 0, longOpen: 0, T: 0, drop: 0, turn: 0, air: 0, tube: 0, snap: 0, v: [], on: 0, wipe: 0, at: [], worst: [0, ''] };
  for (let i = 0; i < spots; i++) {
    const seed = seed0 * 1000 + i, R = rng(seed * 31 + 7); for (let n = 0; n < 5; n++) R(); const g = makeGame(seed); g.lens = false; const r = g.rider, w = g.wave; g.useAuto = false;
    // anywhere: any line, any point between two of them, any heading, any part of the world
    w.drift = (R() - 0.5) * 9000; const k = Math.floor(R() * 5) - 2, X = (R() - 0.5) * 9000, h = (R() - 0.5) * 2 * PI, side = Math.cos(h) >= 0 ? 1 : -1; r.reset(X, R() * 24, 11.5, side > 0 ? h : wrap(PI - h), side, k); w.breaks.clear(); g.dir._leave(); g.dir._x = X; w.k = k; g.world._t = 0; g.world.update(0, r); g.dir._field(X, true);
    const want = IDEAS[name](R), hands1 = HANDS[hand](R); let t = 0, last = 0, first = null, hold = false, charge = 0, hist = [], lastDrop = -9, onT = 0, h0 = 0;
    const joy = (what) => { if (trace) console.log('   ', t.toFixed(1), what, 'k', r.k, 'u', r.u.toFixed(1), 'v', r.speed.toFixed(1), 'H', r.s.H.toFixed(1)); A[what]++; if (first === null) first = t; const gap = t - last; if (gap > 0.3) A.gaps.push(gap); if (gap > A.worst[0]) A.worst = [gap, `seed ${seed} t ${t.toFixed(0)}`]; if (gap > 8) A.long += gap; last = t; };
    g.bus.on('land', (e) => { A.at.push(e.air); if (e.air > 0.7) joy('air'); }); g.bus.on('snap', () => joy('snap')); g.bus.on('cutback', () => joy('snap')); g.bus.on('tubeEnter', () => joy('tube')); g.bus.on('carve', () => { h0 = Math.atan2(r.vel.z, r.vel.x); }); g.bus.on('carveEnd', (e) => { if (e.power * 5.5 > 1.9 && Math.abs(wrap(Math.atan2(r.vel.z, r.vel.x) - h0)) > 0.9) joy('turn'); });  g.bus.on('wipeout', () => A.wipe++);   // only a turn that goes somewhere counts, not a correction
    for (let n = 0; n < secs * 60; n++) {
      t = n / 60; const s = r.mode === 'air' ? 0 : hands1(t, r, (a, v, b) => want(a, v, b, g));
      // whoever has understood the board crouches on the way down and lets go on the way up; most people do it now and then
      const vy = r.vel.y; if (r.mode === 'ride') { if (!hold && vy < -0.8 && R() < 0.06) hold = true; else if (hold && (vy > 0.9 + R() || (charge += 1 / 60) > 2.5)) { hold = false; charge = 0; } } else hold = r.airT > 0.3 && r.airEta > 0.4;
      g.tick(1 / 60, { s, hold }); A.v.push(r.speed); A.T += 1 / 3600; if (r.pocket > 0.5) { A.on++; onT = t; }
      hist.push([r.p.y, r.speed]); if (hist.length > 150) hist.shift(); if (r.mode === 'ride' && t - lastDrop > 2) { let y = -9, v0 = 99; for (const [a, b] of hist) { if (a > y) { y = a; v0 = b; } } if (y - r.p.y > 1.3 && r.speed - v0 > 2.2) { lastDrop = t; hist.length = 0; joy('drop'); } }
      if (t - last > 8 && t - onT > 8) A.longOpen += 1 / 60;
      if (trace && n % 30 === 0) console.log(t.toFixed(1), r.mode, 'k', r.k, 'S', r.side, 'x', r.x.toFixed(0), 'u', r.u.toFixed(1), 'd', r.d > 900 ? '--' : r.d.toFixed(0), 'H', r.s.H.toFixed(1), 'y', r.p.y.toFixed(1), 'v', r.speed.toFixed(1), 'th', (r.th * 57.3).toFixed(0), 'pk', r.pocket.toFixed(2), 's', s.toFixed(1), +hold);
      if (![r.p.x, r.p.y, r.p.z, r.va, r.th].every(Number.isFinite)) { console.log('NaN', name, hand, seed, t); process.exit(1); }
    }
    A.gaps.push(secs - last); if (secs - last > 8) A.long += secs - last; if (secs - last > A.worst[0]) A.worst = [secs - last, `seed ${seed} end`]; A.first.push(first ?? secs);
  }
  ALL.push(A); const m = (n) => f(n / A.T, 1), S = secs * spots;
  console.log(name.padEnd(8), hand.padEnd(5), '|', f(q(A.first, .5)), f(q(A.first, .9)), f(q(A.first, 1)), '|', f(q(A.gaps, .5)), f(q(A.gaps, .9)), f(q(A.gaps, 1)), f(100 * A.long / S), f(100 * A.longOpen / S), '|', m(A.drop), m(A.turn), m(A.air), m(A.tube), m(A.snap), '|', f(q(A.v, .1)), f(q(A.v, .5)), f(q(A.v, .9)), '|', f(100 * A.on / (S * 60)), '|', A.wipe, '|', A.worst[0].toFixed(1), A.worst[1], '| air s', f(q(A.at, .5)), f(q(A.at, 1)));
}
const F = ALL.flatMap((a) => a.first), G = ALL.flatMap((a) => a.gaps); console.log('everybody: first', [.5, .9, .98].map((p) => f(q(F, p))).join(' '), ' gap', [.5, .9, .98].map((p) => f(q(G, p))).join(' '), ' long% ', f(100 * ALL.reduce((a, b) => a + b.long, 0) / (ALL.length * secs * spots)), 'open', f(100 * ALL.reduce((a, b) => a + b.longOpen, 0) / (ALL.length * secs * spots)));
