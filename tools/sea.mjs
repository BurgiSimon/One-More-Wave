// Headless check of the open ocean: different hands on the same board.
// node tools/sea.mjs [seconds] [seed] [--bot line|left|right|zig|cross|out|fuzz|all] [--trace]
import { Wave, U, P } from '../src/wave.js'; import { Rider } from '../src/rider.js'; import { World } from '../src/world.js'; import { Director } from '../src/director.js'; import { Bus } from '../src/bus.js'; import { rng } from '../src/mathx.js';
const secs = +process.argv[2] || 60, seed = +process.argv[3] || 7, trace = process.argv.includes('--trace'), arg = process.argv.indexOf('--bot'), which = arg > 0 ? process.argv[arg + 1] : 'all';
const head = (r) => Math.atan2(r.vel.z, r.vel.x), turnTo = (r, h) => { let e = h - head(r); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return Math.max(-1, Math.min(1, e * 1.6)); };
const BOTS = {
  line: () => ({ steer: 0 }), left: () => ({ steer: -1 }), right: () => ({ steer: 1 }),
  zig: (t) => ({ steer: Math.sin(t * 0.9), hold: t % 3 < 1 }),
  sea: (t, r) => ({ steer: turnTo(r, Math.PI / 2), hold: t % 4 < 2.5 }), beach: (t, r) => ({ steer: turnTo(r, -Math.PI / 2) }),
  back: (t, r) => ({ steer: turnTo(r, Math.PI) }), slant: (t, r) => ({ steer: turnTo(r, 2.4) }),
  fuzz: (t, r, R, m) => { if (t > (m.t || 0)) { m.t = t + 0.2 + 1.6 * R(); m.s = [-1, -1, 1, 1, 0, 0, R() * 2 - 1][Math.floor(R() * 7)]; m.h = R() < 0.4; m.p = R() < 0.15 ? (R() < 0.5 ? -1 : 1) : 0; } return { steer: m.s, hold: m.h, pitch: m.p }; },
};
let bad = 0;
for (const name of which === 'all' ? Object.keys(BOTS) : [which]) {
  const bus = new Bus(), wave = new Wave(), world = wave.world = new World(wave, bus, seed), dir = new Director(wave, bus, seed), r = new Rider(wave, bus), R = rng(seed), m = {}, n = {}, dt = 1 / 110, v = [], airs = [], tubes = []; r.reset(0, process.argv.includes('--open') ? 22.5 : U.HIGH, 11, -0.15, 1, 0); dir.begin();
  bus.on('*', (e, d) => { n[e] = (n[e] || 0) + 1; if (e === 'land') airs.push(d.air); if (e === 'tubeExit') tubes.push(d.time); if (trace && !/^(carve|carveEnd|pump)$/.test(e)) console.log('      ', t.toFixed(1), e, d.kind || d.air?.toFixed(2) || ''); });
  let t = 0, px = { ...r.p }, jump = 0, lines = new Set(), ways = [0, 0], open = 0, foam = 0, near = 0, slow = 0, worst = '', flips = 0, side = 1; const t0 = performance.now();
  for (let i = 0; i < secs / dt; i++) {
    t += dt; const c = { steer: 0, hold: false, pitch: 0, ...BOTS[name](t, r, R, m) }; dir.step(dt, r); r.step(dt, c); world.update(dt, r);
    const j = Math.hypot(r.p.x - px.x, r.p.y - px.y, r.p.z - px.z) / dt; if (r.mode !== 'under' && r.sinceLand > 0.01 && j > jump) { jump = j; worst = `t ${t.toFixed(2)} ${r.mode} k ${r.k} u ${r.u.toFixed(2)} d ${r.d.toFixed(1)} dy ${(r.p.y - px.y).toFixed(2)} dz ${(r.p.z - px.z).toFixed(2)}`; } px = { ...r.p };
    if (![r.p.x, r.p.y, r.p.z, r.va, r.th, r.u].every(Number.isFinite)) { bad++; console.log('NaN', name, t); break; }
    v.push(r.speed); lines.add(r.k); ways[r.vel.x > 0 ? 0 : 1] += dt; if (r.pocket < 0.3) open += dt; if (r.foam > 0.4) foam += dt; if (Math.abs(r.d) < 60) near += dt; if (r.side !== side) { flips++; side = r.side; }
    if (trace && i % 55 === 0) console.log(t.toFixed(1), r.mode, 'k', r.k, 'S', r.side, 'x', r.x.toFixed(0), 'u', r.u.toFixed(1), 'd', r.d > 900 ? '--' : r.d.toFixed(0), 'H', r.s.H.toFixed(1), 'y', r.p.y.toFixed(1), 'v', r.speed.toFixed(1), 'th', (r.th * 57.3).toFixed(0), 'pk', r.pocket.toFixed(2), 'cm', r._commit.toFixed(1), 'with', dir.with.toFixed(1), dir.cur?.kind || '');
  }
  v.sort((a, b) => a - b); const q = (p) => v[Math.floor(p * (v.length - 1))].toFixed(1), S = (a) => a.reduce((x, y) => x + y, 0);
  console.log(name.padEnd(6), `speed ${q(0.02)}/${q(0.5)}/${q(0.98)} lines ${lines.size} +x ${ways[0].toFixed(0)}s -x ${ways[1].toFixed(0)}s flips ${flips} open ${open.toFixed(0)}s near ${near.toFixed(0)}s foam ${foam.toFixed(0)}s airs ${airs.length} (${(S(airs) / (airs.length || 1)).toFixed(2)}s, max ${Math.max(0, ...airs).toFixed(1)}) tubes ${tubes.map((x) => x.toFixed(1)).join(' ')} wipe ${n.wipeout || 0} jump ${jump.toFixed(0)} [${worst}] ${((performance.now() - t0) / secs).toFixed(1)} ms/s`);
}
if (bad) process.exit(1);
