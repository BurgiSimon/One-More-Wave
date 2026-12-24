// does the tube obey you?  same tube, four sets of hands
import { makeGame, rng } from './sim.mjs';
const hands = { nothing: () => ({ s: 0, hold: false }), hold: (T) => ({ s: 0, hold: T > 0.5 }), pump: (T, t) => ({ s: Math.sin(t * 5) > 0 ? 0.6 : -0.6, hold: (t * 1.7) % 1 < 0.6 }), slowpump: (T, t) => ({ s: 0, hold: (t * 1.1) % 1 < 0.45 }), up: () => ({ s: 0.6, hold: false }), down: () => ({ s: -0.6, hold: false }) };
for (const k in hands) { const g = makeGame(11), r = g.rider; let on = 0, log = [], T = 0, exit = 0, vx = 0; g.useAuto = false; g.bus.on('tubeExit', (e) => { exit ||= T; vx ||= r.speed; });
  for (let i = 0; i < 60 * 48 && !exit; i++) { const t = i / 60; if (r.inTube) on = 1; if (on) T += 1 / 60; g.tick(1 / 60, on ? hands[k](T, t) : { s: 0, hold: false }); if (on && Math.abs((T % 1) - 0.5) < 0.008) log.push(`${T.toFixed(0)}s d${r.d.toFixed(1)} u${r.u.toFixed(1)}`); }
  console.log(k.padEnd(8), 'exit', exit.toFixed(1), 's at v', vx.toFixed(1), '|', log.join('  ')); }
