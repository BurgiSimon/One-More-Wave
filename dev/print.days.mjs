// Lets the ghost ride whole days and keeps their prints, to look at them on dev/print.html: node dev/print.days.mjs
import { writeFileSync } from 'node:fs';
import { Game } from '../src/game/game.ts';
import { Recorder } from '../src/print/recorder.ts';
import { edge } from '../src/world/layout.ts';
import { FIRST } from '../src/world/first.ts';

const long = [{ secs: 6, speed: 9, hollow: 0.2 }, { secs: 9, speed: 10.5, hollow: 1 }, { secs: 9, speed: 9, hollow: 0.2 }, { secs: 8, speed: 10.5, hollow: 1 }, { secs: 8, speed: 8.5, hollow: 0.1 }], reef = (id, x, z, size, way) => ({ id, x, z, size, right: way >= 0 ? edge(long) : null, left: way <= 0 ? edge(long) : null });
const SEA = { ...FIRST, reefs: [reef(1, 300, 700, 1, 0), reef(2, 900, 300, 0.9, 1), reef(3, 1700, 1500, 1.1, -1), reef(4, 400, 1900, 0.8, 0), reef(5, 300, 1300, 1, 0)], islands: [], beaches: [] };
/** From wave to wave without the way between them, `most` seconds on each. */
function day(rides, hour, place, seed, date, most) {
  const g = new Game(SEA, seed), r = new Recorder(); g.parts.push(r); g.clock.hour = hour; g.flow.go('play'); g.ghost.mood = 0.9; let t = 300; const spots = [[300, 600], [900, 200], [1700, 1400], [300, 1250], [420, 1850]];
  for (let i = 0; r.rides < rides && i < rides * 6; i++) { const [x, z] = spots[(i * 3 + seed) % 5]; if (!g.startOnWave(x, z, t)) { t += 7; continue; } for (let s = 0, off = 0; s < most(i) && off < 1.6; s += 1 / 60) { g.step(1 / 60); off = g.clock.carried ? 0 : off + 1 / 60; } if (g.clock.carried) { g.flow.go('watch'); g.step(1 / 60); g.flow.go('play'); } t = g.moment.sea.t + 11; }
  return r.end(place, new Date(date));
}
const days = {}; for (const [name, ...a] of [['1', 1, 17.7, 'Gull Island', 7, '2026-12-30', () => 40], ['6', 6, 17, 'Gull Island', 3, '2026-12-30', (i) => 16 + ((i * 7) % 5) * 7], ['18', 18, 5.6, 'Lantern Rock', 5, '2027-01-02', (i) => 10 + ((i * 5) % 7) * 5], ['24', 24, 16.2, 'Long Sand', 11, '2027-01-04', (i) => 9 + ((i * 5) % 9) * 4]]) {
  const t = performance.now(), d = day(...a); days[name] = d; console.log(name, d?.rides.length, d?.from.toFixed(2), d?.to.toFixed(2), d?.rides.map((r) => `${r.way > 0 ? '>' : '<'}${r.n}`).join(' '), JSON.stringify(d).length, 'letters', Math.round(performance.now() - t), 'ms');
}
writeFileSync(new URL('./print.days.json', import.meta.url), JSON.stringify(days));
