// Is anybody drawn onto a beach who does not want to land? Without a picture:
//   node tools/probe/shy.mjs [seeker|next|sitter|rider|leaner] [starts a beach, 60] [--say] [--from=<another copy of the project>]
// All begin 25 to 200 m off a beach with a fire. SEEKER knows where the next wave is that no land hides (World.meet), steers at it with a hand a
// quarter of a second late, hands off within 9 degrees, and pushes. NEXT does the same, but a wave has only just let go of her: its ride still
// counts for 1.5 s. SITTER touches nothing. RIDER is put onto a wave that passes a beach, leans a little now and then on it and lets everything
// go when it ends. LEANER taps left or right at random every 2 to 6 s.
// Told: how many end on the sand within 120 s, and for the seeker the seconds until a wave has carried her 3 s.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const args = isMainThread ? process.argv.slice(2) : workerData, opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = opt('from') ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), load = (f) => import(`${from}/src/${f}`);
const { Game } = await load('game/game.ts'), { Ashore } = await load('beach/ashore.ts'), { SEA } = await load('world/layout.ts'), { shortest } = await load('sea/field.ts'), { makeRng } = await load('core/rng.ts'), { keepIn } = await load('core/store.ts'), DT = 1 / 30, MOST = 120, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const box = new Map(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } });
const many = Number(args.find((a) => /^\d+$/.test(a)) ?? 60), KINDS = ['seeker', 'next', 'sitter', 'rider', 'leaner'], who = args.filter((a) => KINDS.includes(a)), SEEDS = [3, 7, 21, 41, 77], games = new Map(), gameOf = (s) => { let g = games.get(s); if (!g) games.set(s, g = new Game(SEA, s)); return g; };
function one(name, beach, rnd, i) {
  const kind = name === 'next' ? 'seeker' : name, seed = SEEDS[i % SEEDS.length], g = gameOf(seed), b = g.board, h = g.hands, w = g.world, c = g.clock, shore = new Ashore(g), rock = { d: 99, x: 0, z: 0 }; g.flow.stage = 'play'; g.ghostly = g.asleep = c.carried = b.deaf = false; w.sea.breaks.length = 0; g.lens.held = null; c.hour = 6 + rnd() * 16; g.parts.length = 0; g.parts.push(shore); let t0 = 200 + rnd() * 700;
  if (kind === 'rider') { const a = beach.yaw + (rnd() - 0.5) * 2, r = 60 + rnd() * 160; for (let k = 0; ; k++, t0 += 3) { if (k > 60) return null; if (!g.startOnWave(beach.x + r * Math.cos(a), beach.z + r * Math.sin(a), t0)) continue; if (Math.hypot(shortest(b.p.x - beach.x), shortest(b.p.z - beach.z)) < 260) break; } }
  else for (let k = 0; ; k++) { if (k > 40) return null; const a = beach.yaw + (rnd() - 0.5) * 2.6, r = 25 + rnd() * 175, x = beach.x + r * Math.cos(a), z = beach.z + r * Math.sin(a); if (w.land(x, z) > -1.2) continue; w.rock(x, z, rock); if (rock.d < 15) continue; g.start(x, z, kind === 'seeker' ? beach.yaw + Math.PI + (rnd() - 0.5) * 2 : rnd() * 6.28, t0); break; }
  b.own = kind !== 'sitter'; b.since = 0; if (name === 'next') { Object.assign(c, { carried: true, ride: 0, without: 0, since: 0 }); b.own = false; } let look = 0, goal = null, tap = 0, jit = 1 + rnd() * 3, lean = 0, was = false, first = MOST; const late = [];
  for (let t = 0; t < MOST; t += DT) {
    h.lean = 0; h.low = false; const st = b.o.st, face = b.mode === 'ride' && st.amp > 0.35 && b.r > -24 && b.r < 3 && st.near < 60 && st.near > -4;
    if (kind === 'seeker') { if (c.carried || face || b.mode === 'under') late.length = 0; else { if ((look -= DT) < 0) { look = 0.5; goal = w.meet(b.p.x, b.p.z, 8.5, 45, null, 0, false, 0); } const e = goal ? wrap(Math.atan2(goal.z - b.p.z, goal.x - b.p.x) - Math.atan2(b.nose.z, b.nose.x)) : 0; late.push(Math.abs(e) < 0.16 ? 0 : Math.sign(e)); h.lean = late.length > 8 ? late.shift() : 0; h.low = t % 1.5 < 0.6; } }
    else if (kind === 'leaner' || (kind === 'rider' && c.carried)) { if ((jit -= DT) < 0) { jit = 2 + rnd() * 4; tap = 0.3 + rnd() * 0.4; lean = rnd() < 0.5 ? -0.8 : 0.8; } if ((tap -= DT) > 0) h.lean = lean; }
    g.step(DT); if (shore.state !== 'sea') return { sand: true, t, first, seed, t0: +t0.toFixed(1) }; if (c.carried && c.ride >= 3 && first === MOST) { first = Math.max(0, t - c.ride); if (kind === 'seeker') return { sand: false, t, first, seed }; }
  }
  return { sand: false, t: MOST, first, seed };
}
function row([kind, n]) { const rnd = makeRng(31 + n), all = []; for (let i = 0; i < many; i++) { const o = one(kind, SEA.beaches[n], rnd, i); if (o) all.push(o); } return { kind, name: SEA.beaches[n].name, all }; }
if (!isMainThread) { parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(row(j)); }); parentPort.postMessage(null); }
else {
  const jobs = (who.length ? who : KINDS).flatMap((k) => SEA.beaches.map((_, i) => [k, i])), next = jobs.values(), sum = {};
  await Promise.all([0, 1, 2].map(() => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: args }); w.on('error', no); w.on('exit', done); w.on('message', (o) => { if (o) { (sum[o.kind] ??= []).push(...o.all); if (args.includes('--say')) for (const q of o.all) if (q.sand) console.log(o.kind, o.name, JSON.stringify(q)); } w.postMessage(next.next().value ?? null); }); })));
  for (const [k, all] of Object.entries(sum)) { const f = all.map((o) => o.first).sort((a, b) => a - b), q = (s) => f[Math.min(f.length - 1, Math.floor(f.length * s))].toFixed(0); console.log(`${k.padEnd(7)} ${all.length} starts: on the sand ${all.filter((o) => o.sand).length}; next ride after ${q(0.5)} / ${q(0.9)} / ${q(1)} s`); }
}
