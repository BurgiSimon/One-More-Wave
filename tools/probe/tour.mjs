// Does "Just watch" show the sea? The ghost rides on for a long time, without a picture:
//   node tools/probe/tour.mjs [seconds, 1500] [seeds, 6] [--say] [--from=<another copy of the project>]
// Told for each seed: reefs visited, rides, the longest row of rides on the same reef or to and fro between two, and the seconds without a wave between two rides.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const args = isMainThread ? process.argv.slice(2) : workerData, from = args.find((a) => a.startsWith('--from='))?.slice(7) ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), num = args.filter((a) => /^\d+$/.test(a)).map(Number), most = num[0] ?? 1500, many = num[1] ?? 6, DT = 1 / 30, SEEDS = [5, 21, 33, 3, 7, 77, 11, 41, 9, 15, 58, 63].slice(0, many);
if (!isMainThread) {
  const load = (f) => import(`${from}/src/${f}`), { Game } = await load('game/game.ts'), { SEA } = await load('world/layout.ts'), { keepIn } = await load('core/store.ts'), box = new Map(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } });
  parentPort.on('message', (seed) => {
    if (seed === null) process.exit(0); const g = new Game(SEA, seed); g.clock.hour = 16; g.flow.go('watch'); if (!g.startOnWave(300, 600)) g.start(300, 600); const rides = [], gaps = []; let ride = null, gap = 0, falls = 0; g.parts.push({ update(m) { for (const { e } of m.events) if (e === 'fall') falls++; } });
    for (let t = 0; t < most; t += DT) { g.step(DT); const reef = g.board.o.st.brk?.reef; if (g.clock.carried && reef) { ride ??= { reef: reef.name, s: 0, in: false }; ride.s += DT; if (ride.s >= 3 && !ride.in) { ride.in = true; if (rides.length) gaps.push(gap); gap = 0; rides.push(ride); } if (ride.in) gap = 0; } else { gap += DT; ride = null; } }
    let best = 0; for (let i = 0; i < rides.length; i++) { const two = new Set(); let n = 0; for (let k = i; k < rides.length; k++) { two.add(rides[k].reef); if (two.size > 2) break; n++; } best = Math.max(best, n); } parentPort.postMessage({ seed, rides, gaps, best, falls, of: SEA.reefs.length });
  }); parentPort.postMessage(null);
} else {
  const next = SEEDS.values(), out = [], mid = (l, f) => (l[Math.min(l.length - 1, Math.floor(l.length * f))] ?? 0).toFixed(0);
  await Promise.all([0, 1, 2].map(() => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: args }); w.on('error', no); w.on('exit', done); w.on('message', (o) => { if (o) out.push(o); w.postMessage(next.next().value ?? null); }); })));
  const all = new Set(), gaps = out.flatMap((o) => o.gaps).sort((a, b) => a - b); let seen = 0, rides = 0;
  for (const o of out.sort((a, b) => a.seed - b.seed)) { const own = new Set(o.rides.map((r) => r.reef)); for (const n of own) all.add(n); seen += own.size; rides += o.rides.length; console.log(`seed ${String(o.seed).padStart(2)}: ${own.size} of ${o.of} reefs, ${o.rides.length} rides, ${o.rides.reduce((a, r) => a + r.s, 0).toFixed(0)} s on waves, longest row on one or two reefs ${o.best}, falls ${o.falls}`); if (args.includes('--say')) console.log(`   ${o.rides.map((r) => r.reef).join(', ')}`); }
  console.log(`together ${all.size} reefs, ${(seen / out.length).toFixed(1)} a seed, ${(rides / out.length).toFixed(0)} rides a seed; until the next wave ${mid(gaps, 0.5)} s, 90 of 100 ${mid(gaps, 0.9)}, worst ${mid(gaps, 1)}`);
}
