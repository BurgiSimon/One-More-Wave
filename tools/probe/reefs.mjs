// Rides every reef both ways without a screen, and says what it was like:
//   node tools/probe/reefs.mjs [seconds of ghost riding after each start]
// Three seeds an edge, for one hides faults; what counts is the ride in the middle.
// Fails when a reef cannot be ridden, or when she is left alone too long. Limits: design/gdd/sea-and-places.md.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { Game } from '../../src/game/game.ts';
import * as layouts from '../../src/world/layout.ts';
import { FIRST } from '../../src/world/first.ts';

const layout = layouts.SEA ?? FIRST, LIMITS = { share: 0.85, gap: 40 }, SEEDS = [1, 2, 3];

/** Puts her at the beginning of one edge of one reef, just ahead of the curl. */
function putOn(g, reef, side) {
  const { world: w, board: b } = g; w.settle(reef.x, reef.z); for (let t = 240; t < 370; t += 0.25) { // a whole set and more: a giant waits for the tall line, and its neighbours are silent on some
    w.sea.t = t; w.sea.breaks.length = 0; w.step(0, null); const q = w.sea.breaks.find((k) => k.reef.id === reef.id && (side > 0 ? k.zetaR : k.zetaL) > 14 && (side > 0 ? k.zetaR : k.zetaL) < 40); if (!q) continue;
    const cx = side > 0 ? q.xr : q.xl; const big = Math.max(1, side > 0 ? q.sizeR : q.sizeL); b.place(cx + side * 11 * big, q.line, -4 * big, 10.5, 0.4, side); g.lens.jump(); return true;
  } return false;
}
function ride(reef, side, rest, seed) {
  const g = new Game(layout, seed), b = g.board, o = { name: reef.name ?? String(reef.id), side, ride: 0, tube: 0, falls: 0, gap: 0, rides: 0, end: '', stuck: false }; g.flow.go('watch'); if (!putOn(g, reef, side)) return { ...o, end: 'no wave' };
  b.on = (e, v) => { g.events.push({ e, v }); if (e === 'fall') o.falls++; }; let first = true, alone = 0, still = 0, off = 0; // up to 1.5 s without being carried still is the same ride: out over the lip and back
  for (let i = 0; i < 100 * 60; i++) { g.step(1 / 60); if (!Number.isFinite(b.p.x + b.p.y + b.p.z)) return { ...o, end: 'lost in numbers' };
    if (first) { off = g.clock.carried || b.mode === 'under' ? 0 : off + 1; if (b.mode !== 'under' && (g.clock.carried || off < 90 || i < 120)) { o.ride = (i - off) / 60; if (b.cover > 0.5) o.tube += 1 / 60; } else { first = false; o.end = b.mode === 'under' ? 'fell' : 'rode out'; o.at = i; } }
    else { if (i > o.at + rest * 60) break; if (g.clock.carried) { if (alone > 0) o.rides++; o.gap = Math.max(o.gap, alone); alone = 0; } else alone += 1 / 60; still = b.speed < 1 ? still + 1 : 0; if (still > 600) o.stuck = true; }
  } o.gap = Math.max(o.gap, alone); return o;
}
const jobs = layout.reefs.flatMap((r) => [r.right ? [r.id, 1] : null, r.left ? [r.id, -1] : null].filter(Boolean)), rest = Number(process.argv[2] ?? 60);
const say = (o) => `${o.name.padEnd(14)} ${o.side > 0 ? 'right' : 'left '} ride ${o.ride.toFixed(1).padStart(5)} of ${o.whole.toFixed(0)} s (${o.rides3.map((q) => q.toFixed(0)).join(' ')})  tube ${o.tube.toFixed(1).padStart(4)} s  ${o.end.padEnd(9)}  then ${o.rides} rides, longest alone ${o.gap.toFixed(0)} s, falls ${o.falls}${o.stuck ? '  STUCK' : ''}`;
if (!isMainThread) { parentPort.on('message', (job) => { if (!job) process.exit(0); const reef = layout.reefs.find((r) => r.id === job[0]), edge = job[1] > 0 ? reef.right : reef.left, all = SEEDS.map((q, k) => ride(reef, job[1], k ? 0 : rest, q)); const o = { ...all[0] }; o.rides3 = all.map((q) => q.ride).sort((a, b) => a - b); o.ride = o.rides3[1]; o.stuck = all.some((q) => q.stuck); o.whole = edge.run / 7; parentPort.postMessage(o); }); parentPort.postMessage(null); }
else {
  // each worker asks for the next edge when it is free; every line is said as soon as it is known
  const all = [], next = jobs.values(); await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { argv: [String(rest)] }); w.on('message', (o) => { if (o) { all.push(o); console.log(say(o)); } w.postMessage(next.next().value ?? null); }); w.on('error', no); w.on('exit', ok); }))); all.sort((a, b) => a.ride - b.ride);
  const bad = all.filter((o) => o.ride < LIMITS.share * o.whole || o.stuck), alone = all.map((o) => o.gap).sort((a, b) => a - b), late = alone[Math.floor(alone.length * 0.95)]; console.log(`${all.length} edges; median ride ${all[all.length >> 1].ride.toFixed(1)} s; longest alone: median ${alone[alone.length >> 1].toFixed(0)}, 95 % ${late.toFixed(0)} s; too short or stuck: ${bad.map((o) => `${o.name} ${o.side > 0 ? 'right' : 'left'}`).join(', ') || 'none'}`);
  if (bad.length || late > LIMITS.gap + 20) process.exitCode = 1;
}
