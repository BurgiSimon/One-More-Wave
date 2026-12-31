// Does the board ever run under the ground beside a beach with a fire? Without a picture:
//   node tools/probe/sand.mjs [rides a beach, 240] [--say] [--from=<another copy of the project>]
// Fast rides that do not want to land: ALONG follows the water line, 0 to 6 m off it, from beside one end of the sand to beside the other, INTO runs at any
// place between 30 m left and 30 m right of the sand and turns along it 0 to 25 m before the water line, HARD runs at it and leans at random. All push.
// Told: how many rides put the board more than 5 cm under the ground, for how long, how deep, and how many went into ground 0.6 m above her.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const args = isMainThread ? process.argv.slice(2) : workerData, opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = opt('from') ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), load = (f) => import(`${from}/src/${f}`);
const { Game } = await load('game/game.ts'), { Ashore } = await load('beach/ashore.ts'), { SEA } = await load('world/layout.ts'), { shortest } = await load('sea/field.ts'), { makeRng } = await load('core/rng.ts'), { keepIn } = await load('core/store.ts'), DT = 1 / 60, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const box = new Map(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } });
const many = Number(args.find((a) => /^\d+$/.test(a)) ?? 240), games = isMainThread ? [] : [3, 7, 21, 41, 77].map((s) => new Game(SEA, s)), KINDS = ['along', 'into', 'hard'];
function one(kind, q, rnd, i) {
  const g = games[i % 5], b = g.board, h = g.hands, shore = new Ashore(g), c = Math.cos(q.yaw), s = Math.sin(q.yaw), way = rnd() < 0.5 ? 1 : -1, off = kind === 'along' ? rnd() * 6 : rnd() * 25, aim = (rnd() - 0.5) * (q.wide + 60), u0 = kind === 'along' ? -way * (q.wide / 2 + 25 + rnd() * 20) : aim + (rnd() - 0.5) * 60, v0 = 18 + rnd() * 30;
  const at = (v, u) => ({ x: q.x + v * c - u * s, z: q.z + v * s + u * c }), p0 = at(v0, u0); if (g.world.land(p0.x, p0.z) > -1) return null; const rock = { d: 99, x: 0, z: 0 }; g.world.rock(p0.x, p0.z, rock); if (rock.d < 6) return null;
  g.flow.stage = 'play'; g.ghostly = g.asleep = g.clock.carried = b.deaf = false; b.own = true; g.world.sea.breaks.length = 0; g.lens.held = null; g.clock.hour = 12; g.parts.length = 0; g.parts.push(shore); const first = at(off, aim), head = kind === 'along' ? q.yaw + way * Math.PI / 2 : Math.atan2(first.z - p0.z, first.x - p0.x), V = 7 + rnd() * 7;
  g.start(p0.x, p0.z, head, 200 + rnd() * 700); b.u = { x: Math.cos(head) * V, y: 0, z: Math.sin(head) * V }; let least = 9, under = 0, rockIn = 0, low = 0, push = rnd(), turned = false, lean = 0, jit = 0, where = '', hops = 0, up = -1; const late = [];
  for (let t = 0; t < 14; t += DT) {
    const dx = shortest(b.p.x - q.x), dz = shortest(b.p.z - q.z), v = dx * c + dz * s, u = -dx * s + dz * c, nose = Math.atan2(b.nose.z, b.nose.x); let want;
    if (kind === 'along' || v < off) turned = true; if (turned && kind !== 'hard') { const a = q.yaw + way * (Math.PI / 2 + Math.max(-0.8, Math.min(0.8, (v - (kind === 'along' ? off : 3)) * 0.12))); want = a; } else want = Math.atan2(first.z - b.p.z, first.x - b.p.x);
    const e = wrap(want - nose); if (kind === 'hard' && turned) { if ((jit -= DT) < 0) { jit = 0.4 + rnd(); lean = rnd() < 0.5 ? -1 : 1; } late.push(lean); } else late.push(Math.abs(e) < 0.08 ? 0 : Math.max(-1, Math.min(1, e * 2.5))); h.lean = late.length > 12 ? late.shift() : 0;
    if ((push -= DT) < 0) { low = 0.5; push = 1.45; } low -= DT; h.low = low > 0;
    const px = b.p.x, pz = b.p.z, vx = b.v.x, vz = b.v.z; g.step(DT); if (shore.state !== 'sea') { const G = shore.groove; for (let f = 0; f <= 1; f += 0.25) up = Math.max(up, g.world.land(b.p.x + (G.x - b.p.x) * f, b.p.z + (G.z - b.p.z) * f)); break; } if (b.mode === 'under') break; if (Math.hypot(b.p.x - px - vx * DT, b.p.z - pz - vz * DT) > 0.35) hops++; const gap = b.p.y - g.world.land(b.p.x, b.p.z); if (gap < -0.05) under += DT; if (gap < -0.6) rockIn += DT; if (gap < least) { least = gap; where = `(${b.p.x.toFixed(0)}, ${b.p.z.toFixed(0)}) ${v.toFixed(1)} m off, ${u.toFixed(0)} beside, ${b.speed.toFixed(1)} m/s, ${b.mode}`; }
  }
  return { kind, least, under, rockIn, where, hops, up };
}
function row(n) { const all = []; for (let i = 0; i < many; i++) { const o = one(KINDS[i % 3], SEA.beaches[n], makeRng(1700 + 1000 * n + i), i); if (o) all.push(o); } return { name: SEA.beaches[n].name, all }; }
if (!isMainThread) { parentPort.on('message', (n) => { if (n === null) process.exit(0); parentPort.postMessage(row(n)); }); parentPort.postMessage(null); }
else {
  const next = SEA.beaches.keys(); await Promise.all([0, 1].map(() => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: args }); w.on('error', no); w.on('exit', done); w.on('message', (o) => {
    if (o) for (const k of KINDS) { const l = o.all.filter((r) => r.kind === k), bad = l.filter((r) => r.least < -0.05).sort((a, c) => a.least - c.least); console.log(`${o.name.padEnd(14)} ${k.padEnd(5)} ${l.length} rides: under the ground ${bad.length}, longest ${Math.max(0, ...l.map((r) => r.under)).toFixed(2)} s, deepest ${Math.max(0, -Math.min(...l.map((r) => r.least))).toFixed(2)} m, inside rock ${l.filter((r) => r.rockIn > 0).length}, set aside in one step ${l.reduce((a, r) => a + r.hops, 0)}; landed ${l.filter((r) => r.up > -1).length}, highest ground in a slide ${Math.max(...l.map((r) => r.up)).toFixed(1)} m`); if (args.includes('--say')) for (const r of bad.slice(0, 6)) console.log('   ', r.least.toFixed(2), 'm', r.under.toFixed(2), 's', r.where); }
    w.postMessage(next.next().value ?? null); }); })));
}
