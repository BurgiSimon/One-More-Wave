// How long from finger to board? Presses one key while trimming and prints the first frames.
import { makeGame } from './sim.mjs';
for (const [name, s] of [['right', 1], ['left', -1]]) for (const seed of [7]) {
  const g = makeGame(seed), r = g.rider; g.raw = { s: 0, hold: false }; for (let i = 0; i < 260; i++) g.tick(1 / 60); const head = () => (r.side > 0 ? r.th : Math.PI - r.th), t0 = head(), l0 = r.lean, f0 = { ...r.fwd }; g.raw = { s, hold: false }; const row = []; const mark = {};
  for (let i = 1; i <= 24; i++) { g.tick(1 / 60); const dth = (head() - t0) * 57.3, roll = (r.lean - l0) * 0.7 * 57.3; if (i <= 12) row.push(`${(i * 16.7).toFixed(0)}ms ${dth.toFixed(1)}/${roll.toFixed(0)}`); for (const [k, v] of [['2deg', 2], ['5deg', 5], ['15deg', 15], ['30deg', 30]]) if (!mark[k] && Math.abs(dth) > v) mark[k] = Math.round(i * 16.7); }
  console.log(name, 'd heading/roll deg:', row.join('  '), JSON.stringify(mark));
  g.raw = { s: 0, hold: false }; const om = []; for (let i = 1; i <= 14; i++) { g.tick(1 / 60); om.push(r.omega.toFixed(1)); } console.log('   release omega', om.join(' '));
}
