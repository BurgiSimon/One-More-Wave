// Nobody ever hits land. People ride straight at rocks from every side, on a wave,
// over the flats and through the air, and some of them mean it.
// node tools/play/land.mjs [seed] [--trace]
import { makeGame, U, rng, wrap } from './sim.mjs'; import { GAP } from '../../src/wave.js';
const seed = +process.argv[2] || 5, trace = process.argv.includes('--trace'), { PI } = Math, f = (v, n = 1) => v.toFixed(n).padStart(5);
const g0 = makeGame(seed), found = { island: [], stacks: [], arch: [] }; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const p = g0.world.at(i, j); if (p?.land && found[p.kind].length < 4) found[p.kind].push([i, j]); }
// steering of somebody who goes for (X, Z) whatever the water thinks of it, late like a person
const aim = (r, g, X, Z) => { const h = Math.atan2(Z + g.wave.drift - r.p.z, X - r.x), e = wrap(h - Math.atan2(r.vel.z, r.vel.x)); return Math.abs(e) < 0.12 ? 0 : Math.max(-1, Math.min(1, e * 2)); };
const put = (g, p, a, dist) => { const X = p.X + Math.cos(a) * dist, Z = p.Z + Math.sin(a) * dist, k = Math.round(Z / GAP) || 0; g.wave.drift = k * GAP - 34 - Z + 68 * g.dir.rand(); const h = a + PI, side = Math.cos(h) >= 0 ? 1 : -1, zl = Z + g.wave.drift, q = g.wave.under(X, zl); g.rider.reset(X, q.u, 14, side > 0 ? wrap(h) : wrap(PI - h), side, q.k); g.wave.breaks.clear(); g.dir._leave(); g.wave.k = q.k; g.world._t = 0; g.world.update(0, g.rider); g.dir._x = X; g.dir._field(X, true); };
let bad = 0, missed = 0, gaps = 0;
for (const kind of ['island', 'stacks', 'arch']) for (const how of ['hands off', 'aims at it', 'aims, jumps', 'on a wave']) {
  let least = 1e9, where = '', slow = 99, turn = 0, n = 0, inside = 0, stuck = 0; const v = [];
  for (const [i, j] of found[kind]) for (let a = 0; a < 12; a++) {
    const g = makeGame(seed); g.lens = false; const p = g.world.at(i, j), r = g.rider, R = rng(a * 7 + i), rock = p.rocks[Math.floor(R() * p.rocks.length)]; put(g, p, a / 12 * 2 * PI, p.r + 95 + 40 * R());
    if (how === 'on a wave') { r.reset(p.X - 190, U.MID, 12, -0.1, 1, 0); g.wave.k = 0; g.wave.drift = (a - 4) * 14 - p.Z; g.wave.breaks.clear(); g.dir._leave(); g.world._t = 0; g.world.update(0, r); g.dir.stand(r.x, 1, 14, 1); }
    let low = 0; n++;
    for (let t = 0; t < 16; t += 1 / 60) {
      const s = how === 'hands off' || how === 'on a wave' ? 0 : aim(r, g, rock.X, rock.Z), hold = how === 'aims, jumps' ? t % 1.1 < 0.8 : false; g.tick(1 / 60, { s, hold }); const d = g.world.shore(r.p.x, r.p.z).d;
      if (d < least) { least = d; where = `${p.name} from ${a * 30} t ${t.toFixed(1)} ${r.mode}`; } if (d < 0.6) inside++; if (r.mode === 'ride') { v.push(r.speed); turn = Math.max(turn, Math.abs(r.omega)); if (d < 40) slow = Math.min(slow, r.speed); low = r.speed < 5 ? low + 1 / 60 : 0; if (low > 2) stuck++; }
      if (trace && how === 'aims at it' && a === 0) console.log(t.toFixed(1), r.mode, 'd', d.toFixed(1), 'v', r.speed.toFixed(1), 'th', r.theta.toFixed(2), 's', s.toFixed(1), 'turn', r._sh.turn, r._sh.c.toFixed(2));
    }
  }
  if (inside) bad++; console.log(kind.padEnd(7), how.padEnd(12), `${n} runs  nearest ${f(least)} m (${where})  slowest near land ${f(slow)}  hardest turn ${f(turn)} rad/s ${inside ? 'INSIDE ' + inside : ''} ${stuck ? 'STUCK' : ''}`);
}
// the gap of an arch, at speed, both ways, a little off the middle
for (const [i, j] of found.arch) for (const way of [1, -1]) for (const off of [-6, 0, 6]) {
  const g = makeGame(seed); g.lens = false; const p = g.world.at(i, j), r = g.rider, [A, B] = p.rocks, ax = Math.atan2(B.Z - A.Z, B.X - A.X) + PI / 2 * way, mx = (A.X + B.X) / 2, mz = (A.Z + B.Z) / 2; put(g, { X: mx, Z: mz }, ax + PI, 120);
  let through = false, v = 0, least = 99; for (let t = 0; t < 14 && !through; t += 1 / 60) { const Z = r.p.z - g.wave.drift, l = (r.x - mx) * Math.cos(ax) + (Z - mz) * Math.sin(ax), c = -(r.x - mx) * Math.sin(ax) + (Z - mz) * Math.cos(ax); if (l > 0) { through = Math.abs(c) < 12; v = r.speed; break; } const look = Math.min(-2, l + 26); g.tick(1 / 60, { s: aim(r, g, mx + Math.cos(ax) * look - Math.sin(ax) * off, mz + Math.sin(ax) * look + Math.cos(ax) * off), hold: false }); least = Math.min(least, g.world.shore(r.p.x, r.p.z).d); }
  gaps++; if (!through) missed++; console.log('gap', p.name.padEnd(18), way > 0 ? 'there' : 'back ', 'off', f(off, 0), through ? 'through' : 'MISSED ', 'at', f(v), 'm/s, clear by', f(least), 'm');
}
if (bad || missed > gaps * 0.2) process.exit(1);   // a wave may well carry one or two of them off elsewhere
