// Lets the ghost ride for a while and tells how it goes: node tools/probe/ghost.mjs [minutes] [seed]
import { Game } from '../../src/game/game.ts';
import { spot } from '../../src/sea/sea.ts';
import { FIRST } from '../../src/world/first.ts';
const min = Number(process.argv[2] ?? 5), seed = Number(process.argv[3] ?? 7), layout = await import('../../src/world/layout.ts').then((m) => (m.SEA ?? FIRST));
const g = new Game(layout, seed); g.clock.hour = 16; g.flow.go('watch'); if (!g.startOnWave(300, 600)) g.start(300, 600);
const log = {}, o = spot(); g.parts.push({ update(m) { for (const { e } of m.events) log[e] = (log[e] ?? 0) + 1; } });
let rides = [], ride = null, gap = 0, gaps = [], t0 = performance.now(), out = 0, stray = 0, tube = 0, frames = 0, wet = 0, jump = 0, ly = g.lens.yaw, turnMax = 0;
for (let i = 0; i < min * 3600; i++) { g.step(1 / 60); frames++; const b = g.board, l = g.lens; if (g.clock.pulled) { if (!ride) { ride = { t: g.t, x: b.p.x, z: b.p.z }; if (gap > 1) gaps.push(gap); } ride.end = g.t; gap = 0; } else { gap += 1 / 60; if (ride && g.t - ride.end > 1.5) { rides.push(ride.end - ride.t); ride = null; } }
  if (b.cover > 0.5) tube++; const h = g.world.sea.heightAt(l.eye.x, l.eye.z, o), roof = o.st.hollow > 0.25 && o.st.phase > 1.5 && o.st.phase < 4.75 && o.st.amp > 0.4 && l.eye.z < o.sh.c + 1.5; if (l.eye.y < h + 0.25 && l.under < 0.1 && !roof) { wet++; if (process.argv[4]) console.log(g.t.toFixed(1), b.mode, 'under', b.under.toFixed(1), 's', b.s.toFixed(1), 'd', b.d.toFixed(1), 'eye', l.eye.y.toFixed(1), 'water', h.toFixed(1), 'eye s', o.s.toFixed(1), 'ph', o.st.phase.toFixed(1), 'plan', g.ghost.plan); }
  const dx = b.p.x - l.eye.x, dz = b.p.z - l.eye.z, a = Math.atan2(dz, dx) - l.yaw, ax = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), ay = Math.atan2(b.p.y + 0.8 - l.eye.y, Math.hypot(dx, dz)) - l.pitch, half = Math.tan((l.fov * Math.PI) / 360); if (ax > Math.atan(half * 16 / 9) || Math.abs(ay) > Math.atan(half)) out++;
  const dy = Math.abs(Math.atan2(Math.sin(l.yaw - ly), Math.cos(l.yaw - ly))) * 60 * 57.3; if (i > 5) turnMax = Math.max(turnMax, dy); ly = l.yaw; }
gaps.sort((a, b) => a - b); rides.sort((a, b) => a - b);
console.log(`${min} min in ${((performance.now() - t0) / 1000).toFixed(1)} s; ${((performance.now() - t0) / frames).toFixed(3)} ms a picture; hour ${g.clock.hour.toFixed(2)}`); console.log('events', JSON.stringify(log));
console.log(`rides ${rides.length}, median ${rides[rides.length >> 1]?.toFixed(1)} s, longest ${rides.at(-1)?.toFixed(1)}; gap median ${gaps[gaps.length >> 1]?.toFixed(1)}, worst ${gaps.at(-1)?.toFixed(1)}; tube ${(tube / 60).toFixed(0)} s; she is out of the picture ${(100 * out / frames).toFixed(2)} %, eye in the water ${(100 * wet / frames).toFixed(2)} %, fastest pan ${turnMax.toFixed(0)} deg/s`);
