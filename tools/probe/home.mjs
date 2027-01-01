// Does she get home? Somebody turns toward a beach with a fire and then hardly steers, without a picture:
//   node tools/probe/home.mjs [pump|tap|glide|wave|dab] [starts a beach, 150] [--say] [--from=<another copy of the project>]
// PUMP: turns until the fire is ahead, then only gets low and stands up; two seconds more than 50 degrees off it taps the lean again.
// TAP: the same with a short lean of 0.35 s toward the sand whenever she is 15 degrees off, never a push. GLIDE: hands off once she points at it.
// WAVE: as GLIDE, but a wave has let go of her just now: the clock still counts its ride for 1.5 s, and the board wants to come round to the next one.
// DAB: a thumb close to the sand: 12 to 45 m off, nose 60 to 130 degrees off it, and only short leans of 0.35 s toward it; told is how much further off the sand her nose went than it was at first.
// Told for each distance: seconds until the sand has her, and how far her nose was turned off the whole width of the sand once she had pointed there.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const args = isMainThread ? process.argv.slice(2) : workerData, opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = opt('from') ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), load = (f) => import(`${from}/src/${f}`);
const { Game } = await load('game/game.ts'), { Ashore } = await load('beach/ashore.ts'), { SEA } = await load('world/layout.ts'), { shortest } = await load('sea/field.ts'), { makeRng } = await load('core/rng.ts'), { keepIn } = await load('core/store.ts'), RAD = Math.PI / 180, DT = 1 / 30, MOST = 90, FAR = [30, 45, 60, 80, 100, 120, 150, 180, 200], NEAR = [12, 18, 25, 35, 45], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const box = new Map(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } });
const many = Number(args.find((a) => /^\d+$/.test(a)) ?? 150), who = args.filter((a) => /^(pump|tap|glide|wave|dab)$/.test(a)), games = [3, 7, 21, 41, 77].map((s) => new Game(SEA, s));

/** One way home from (x, z): null where the way is not free. */
function home(g0, beach, far, side, off, hand, rnd) {
  const seed = [3, 7, 21, 41, 77][g0], w0 = games[g0].world, a = beach.yaw + side * RAD, x = beach.x + far * Math.cos(a), z = beach.z + far * Math.sin(a), gx = beach.x - 6 * Math.cos(beach.yaw), gz = beach.z - 6 * Math.sin(beach.yaw), rock = { d: 99, x: 0, z: 0 };
  for (let f = 0.12; f <= 1; f += 0.08) { const px = beach.x + (x - beach.x) * f, pz = beach.z + (z - beach.z) * f; w0.rock(px, pz, rock); if (rock.d < 12 || (far * f > 20 && w0.land(px, pz) > -0.8)) return null; }
  const g = games[g0], b = g.board, h = g.hands, shore = new Ashore(g), way = () => wrap(Math.atan2(shortest(gz - b.p.z), shortest(gx - b.p.x)) - Math.atan2(b.nose.z, b.nose.x)), end = (u) => wrap(Math.atan2(shortest(beach.z + Math.cos(beach.yaw) * u - b.p.z), shortest(beach.x - Math.sin(beach.yaw) * u - b.p.x)) - Math.atan2(b.nose.z, b.nose.x)), miss = () => { const l = end(beach.wide / 2), r = end(-beach.wide / 2); return l * r < 0 && Math.abs(l - r) < Math.PI ? 0 : Math.min(Math.abs(l), Math.abs(r)); }; g.flow.stage = 'play'; g.ghostly = g.asleep = g.clock.carried = b.deaf = false; b.own = true; g.world.sea.breaks.length = 0; g.lens.held = null; g.clock.hour = 6 + rnd() * 16; g.parts.length = 0; g.parts.push(shore);
  g.start(x, z, a + Math.PI + (off + Math.sign(off) * 20) * RAD, 200 + rnd() * 700); if (hand === 'wave') { Object.assign(g.clock, { carried: true, ride: 9, without: 0, since: 0 }); b.own = false; b.since = 0; } const dab = hand === 'dab', first = dab ? miss() : 0; let aimed = dab ? 0 : -1, worst = 0, turned = 0, tap = 0, next = 0, push = 1 + rnd() * 3, low = 0, stray = 0, rode = 0, seen = 0;
  for (let t = 0; t < MOST; t += DT) {
    const e = way(), d = Math.hypot(shortest(beach.x - b.p.x), shortest(beach.z - b.p.z)); h.lean = 0; h.low = false; seen = seen * 0.9 + e * 0.1; // a hand is a little later than the eye
    if (aimed < 0) { if (Math.abs(e) < 0.12) aimed = t; else h.lean = Math.sign(e); }
    else {
      const m = miss(); worst = Math.max(worst, m - first); if (m > 45 * RAD) turned += DT; stray = Math.abs(e) > 50 * RAD ? stray + DT : 0;
      if (hand !== 'glide' && hand !== 'wave' && t > next && (hand !== 'pump' ? Math.abs(seen) > 15 * RAD : stray > 2)) { tap = 0.35; next = t + 1.1; } if ((tap -= DT) > 0) h.lean = Math.sign(seen);
      if (hand === 'pump') { if ((push -= DT) < 0) { low = 0.45; push = 2 + rnd() * 3; } low -= DT; h.low = low > 0; }
    }
    g.step(DT); if (g.clock.carried) rode += DT; if (shore.state !== 'sea') return { far, t: t - Math.max(0, aimed), worst: worst / RAD, turned, rode, landed: true, side, off, seed };
  }
  return { far, t: MOST, worst: worst / RAD, turned, rode, landed: false, side, off, seed };
}
const mid = (l, f) => l.length ? l[Math.min(l.length - 1, Math.floor(l.length * f))] : NaN;
/** All starts of one kind of hands at one beach. */
function row([hand, n]) { const beach = SEA.beaches[n], rnd = makeRng(9), all = []; for (let i = 0; i < many; i++) { let o = null; for (let k = 0; k < 8 && !o; k++) o = home(Math.floor(rnd() * 5), beach, hand === 'dab' ? NEAR[i % NEAR.length] : FAR[i % FAR.length], (rnd() - 0.5) * 140, hand === 'dab' ? (rnd() < 0.5 ? -1 : 1) * (40 + 70 * rnd()) : (rnd() - 0.5) * 140, hand, rnd); if (o) all.push(o); } return { hand, name: beach.name, all }; }
if (!isMainThread) { parentPort.on('message', (j) => { if (!j) process.exit(0); parentPort.postMessage(row(j)); }); parentPort.postMessage(null); }
else {
  const jobs = (who.length ? who : ['pump', 'tap', 'glide', 'wave', 'dab']).flatMap((h) => SEA.beaches.map((_, i) => [h, i])), next = jobs.values(), sum = {};
  const tell = (l, name) => { const t = l.map((o) => o.t).sort((a, b) => a - b), w = l.map((o) => o.worst).sort((a, b) => a - b); console.log(`${name}: ${String(l.length).padStart(3)} starts, landed ${((100 * l.filter((o) => o.landed).length) / l.length).toFixed(0).padStart(3)} %, seconds ${mid(t, 0.5).toFixed(0)} / ${mid(t, 0.9).toFixed(0)} / ${mid(t, 1).toFixed(0)}, turned off ${mid(w, 0.5).toFixed(0)} / ${mid(w, 0.9).toFixed(0)} / ${mid(w, 1).toFixed(0)} deg, over 45 deg ${((100 * l.filter((o) => o.worst > 45).length) / l.length).toFixed(0)} %`); };
  await Promise.all([0, 1, 2].map(() => new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: args }); w.on('error', no); w.on('exit', done); w.on('message', (o) => { if (o) { (sum[o.hand] ??= []).push(...o.all); if (args.includes('--say')) for (const q of o.all) if (q.worst > 45 || !q.landed) console.log(o.name, JSON.stringify(q)); } w.postMessage(next.next().value ?? null); }); })));
  for (const [hand, all] of Object.entries(sum)) if (hand === 'dab') { tell(all.filter((o) => o.far < 30), 'dab     12-25 m'); tell(all.filter((o) => o.far > 30), 'dab     35-45 m'); } else { tell(all.filter((o) => o.far <= 60), `${hand.padEnd(5)}   30-60 m`); tell(all.filter((o) => o.far > 60 && o.far <= 150), `${hand.padEnd(5)}  80-150 m`); tell(all.filter((o) => o.far > 150), `${hand.padEnd(5)} 180-200 m`); }
}
