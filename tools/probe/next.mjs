// How long until the next wave? Two hands go looking from the ends of real rides, without a picture:
//   node tools/probe/next.mjs [stranger|sitter|bot] [ends, all 240] [--say] [--mute] [--quick] [--white] [--luck=1] [--watch=<sea time of one end>] [--from=<another copy of the project>]
//   node tools/probe/next.mjs --ends     rides through whole games again and writes the ends to tools/probe/ends.json
//   node tools/probe/next.mjs bot 360 --spots=31     from so many random places on open water instead, gliding at 8.5 m/s (the number is the draw)
// The STRANGER knows nothing: it steers at the nearest breaking wave in the picture, crest or back alike, or at white
// water, pushes now and then, turns the way a hint says for 10 s, and with nothing in sight for 3 s turns back to the nearest
// land or wave. The SITTER lets everything go when a wave has let go of her. The BOT knows where to go (World.meet) and
// pushes: decision 50. --mute: nobody hears the hints. --quick: the stranger steers at once, not 1 to 4 s after the wave.
// --white: it steers at the nearest piece of a wave, which is mostly foam, and not at the part that stands.
// --luck: other luck from the same ends.
// Counted are the seconds from where the clock lets go of one ride to where the next one of 3 s or more begins.
import { readFileSync, writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), DT = 1 / 30, GIVE = 150, FILE = new URL('ends.json', import.meta.url), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** What both kinds of work need of the project at `from`. */
async function parts(from) { const load = (f) => import(`${from}/src/${f}`); return { ...(await load('game/game.ts')), ...(await load('ui/hints.ts')), ...(await load('core/store.ts')), ...(await load('world/layout.ts')), ...(await load('core/rng.ts')), ...(await load('sea/field.ts')) }; }
const memory = (kept) => ({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } });

/** Twelve ends of rides from one game that begins somewhere: half of the games ride well, half only lean a little now and then. */
async function gather(from, n) {
  const { Game, Hints, Witness, SEA, makeRng, keepIn } = await parts(from), rnd = makeRng(500 + n), kept = new Map(); keepIn(memory(kept)); const seed = 11 + (n % 6), g = new Game(SEA, seed), b = g.board, h = g.hands, c = g.clock, w = new Witness(), hints = new Hints(), out = [], easy = n % 2 === 1;
  g.flow.go('play'); g.ghostly = false; c.hour = 6 + rnd() * 11; g.parts.push({ update(m) { hints.step(w.look(m), () => 'Hold Space, then let go'); } }); let was = false, ride = 0, jit = 0, lean = 0, until = 0;
  const jump = () => { for (let k = 0; k < 40; k++) { const r = SEA.reefs[Math.floor(rnd() * SEA.reefs.length)]; if (!r.deep && g.startOnWave(r.x, r.z - 60, 200 + rnd() * 600)) return; } }; jump();
  for (let t = 0; t < 900 && out.length < 12; t += DT) {
    h.flip = 0; if (easy && c.carried) { h.low = false; if ((jit -= DT) < 0) { jit = 0.6 + rnd() * 3; lean = rnd() < 0.5 ? 0 : rnd() < 0.5 ? -0.5 : 0.5; } h.lean = jit < 0.4 ? lean : 0; } else g.ghost.think(b, g.world, h, DT); if (c.carried && !c.pulled && b.mode === 'ride') { h.lean = 0; h.low = false; } // whoever has just lost a wave does not know it yet
    g.step(DT); if (c.carried) ride = c.ride;
    if (was && !c.carried && ride >= 3 && b.mode === 'ride' && t > until) { until = t + 20; out.push({ n, seed, t: +g.world.sea.t.toFixed(2), x: +b.p.x.toFixed(1), z: +b.p.z.toFixed(1), way: +Math.atan2(b.nose.z, b.nose.x).toFixed(3), v: +b.speed.toFixed(1), side: b.side, ride: +ride.toFixed(1), hour: +c.hour.toFixed(2), kept: JSON.parse(kept.get('omw.hints') ?? 'null')?.value ?? null }); if (out.length % 3 === 0) { g.step(DT); jump(); c.carried = false; was = false; continue; } } // every third time she begins somewhere else, so that all reefs are seen
    was = c.carried;
  }
  return out;
}

/** One search from the end of a ride. */
async function seek(from, who, end, mute, quick, white, luck, watch) {
  const { Game, Hints, Witness, inPicture, keepIn, SEA, makeRng, shortest } = await parts(from), kept = new Map(); if (end.kept) kept.set('omw.hints', JSON.stringify({ version: 1, value: end.kept })); keepIn(memory(kept));
  const rnd = makeRng(Math.round(end.t * 100) + end.n + 7919 * luck), g = new Game(SEA, end.seed), b = g.board, h = g.hands, c = g.clock, w = new Witness(), hints = new Hints(), at = { x: 0, y: 0 };
  g.flow.go('play'); g.ghostly = false; c.hour = end.hour; g.start(end.x, end.z, end.way, end.t); b.speed = end.v; b.u.x = b.nose.x * end.v; b.u.z = b.nose.z * end.v; b.side = end.side; b.own = false; b.asks = 0; b.rode = b.o.st.brk; const first = b.o.st.brk && b.o.st.amp > 0.1 ? b.o.st.brk : null; w.since = 30; w.sinceWave = 0; w.rides = end.kept?.rides ?? 1; hints.rest = 30; let voice = null; g.parts.push({ update(m) { if (!mute) voice = hints.step(w.look(m), () => 'Hold Space, then let go'); } });
  // what a stranger sees: every wave that breaks or is white, up to 400 m away, the one with the nearest piece first; it goes for the standing part of it, or for the white where nothing stands (--white: always for the nearest piece)
  const sight = (all) => { let best = null, near = 400; for (const q of g.world.sea.breaks) { const l = q.powerL > 0.6 && q.reef.left, r = q.powerR > 0.6 && q.reef.right; if (!(q.born && q.last > 0.4) && !l && !r) continue; for (let i = 0; i <= 8; i++) { const x = q.xl - 6 + ((q.xr - q.xl + 12) * i) / 8, z = g.world.sea.crestZ(q.line, x), d = Math.hypot(x - b.p.x, z - b.p.z); if (d < near && (all || (inPicture(g.lens, x, 2, z, at) && at.x > 0.02 && at.x < 0.98))) { near = d; const to = white || !(l || r) ? x : l && (!r || Math.abs(q.xl - b.p.x) < Math.abs(q.xr - b.p.x)) ? q.xl - 12 : q.xr + 12; best = { x: to, z: g.world.sea.crestZ(q.line, to), d, wave: true }; } } } return best; };
  const land = () => { let best = null, near = 1200; for (const i of SEA.islands) { const x = b.p.x + shortest(i.x - b.p.x), z = b.p.z + shortest(i.z - b.p.z), d = Math.hypot(x - b.p.x, z - b.p.z); if (d < near) { near = d; best = { x, z, d }; } } return best; };
  let look = 0, goal = null, blind = 0, push = 2 + rnd() * 4, low = 0, told = null, follow = null, search = false; const wait = quick ? 0 : 1 + rnd() * 3, late = [], o = { s: GIVE, brief: 0, hint: null, giant: false, over: 0, white: 0, chase: 0, blind: 0 }, steer = (a) => { const e = wrap(a - Math.atan2(b.nose.z, b.nose.x)); return Math.abs(e) < 0.14 ? 0 : Math.sign(e); };
  const hands = {
    sitter() { h.lean = 0; h.low = false; },
    bot(t) { if ((look -= DT) < 0) { look = 0.5; const m = g.world.meet(b.p.x, b.p.z, 10); goal = m ? { x: m.x, z: m.z } : null; } late.push(goal ? steer(Math.atan2(goal.z - b.p.z, goal.x - b.p.x)) : 0); h.lean = late.length > 8 ? late.shift() : 0; h.low = t % 1.5 < 0.6; },
    stranger(t) { // decides twice a second, with a quarter of a second between eye and hand
      if (voice && voice !== told) { told = voice; const s = voice.words, turn = /behind|[Tt]urn round/.test(s) ? Math.PI : /left/.test(s) ? -1.3 : /right/.test(s) ? 1.3 : /ahead/.test(s) ? 0 : null; if (voice.id === 'near' && turn !== null) { o.hint ??= t; follow = { till: t + 10, a: g.lens.yaw + turn }; } }
      if ((look -= DT) < 0) { look = 0.5; const s = sight(false); if (s) { goal = s; blind = 0; search = false; } else if (search) { if (goal?.wave) goal = sight(true) ?? goal; } else { goal = null; blind += 0.5; if (blind >= 3) { const l = land(), v = sight(true); goal = v && (!l || v.d < l.d) ? v : l; search = true; } } }
      const a = follow && t < follow.till ? follow.a : goal && t > wait ? Math.atan2(goal.z - b.p.z, goal.x - b.p.x) : null; late.push(a === null ? 0 : steer(a)); h.lean = late.length > 8 ? late.shift() : 0;
      if ((push -= DT) < 0) { low = 0.5; push = 3 + rnd() * 5; } low -= DT; h.low = low > 0;
    },
  };
  let was = false, ride = 0, wasR = 0; for (let t = 0; t < GIVE + 10; t += DT) {
    const st = b.o.st, face = b.mode === 'ride' && st.amp > 0.35 && b.r > -24 && b.r < 3 && st.near < 60 && st.near > -4; if (st.brk?.reef.deep && st.amp > 1.2) o.giant = true; h.flip = 0;
    if (c.carried || face || b.mode === 'under') { h.lean = 0; h.low = false; late.length = 0; } else hands[who](t); // she feels a wave: nobody steers
    if (watch && t % 2 < DT) { const m = g.world.meet(b.p.x, b.p.z), a = (x, z) => (wrap(Math.atan2(z - b.p.z, x - b.p.x) - Math.atan2(b.nose.z, b.nose.x)) * 57.3).toFixed(0); console.log(`${t.toFixed(0).padStart(4)} at ${b.p.x.toFixed(0)},${b.p.z.toFixed(0)} nose ${(Math.atan2(b.nose.z, b.nose.x) * 57.3).toFixed(0)} ${b.speed.toFixed(1)} m/s lean ${h.lean} amp ${st.amp.toFixed(2)} r ${b.r.toFixed(0)} near ${st.near.toFixed(0)} foam ${b.foam.toFixed(1)}; goal ${goal ? `${goal.wave ? 'wave' : 'place'} ${Math.hypot(goal.x - b.p.x, goal.z - b.p.z).toFixed(0)} m, ${a(goal.x, goal.z)} deg, ${goal.z > b.p.z ? 'out at sea' : 'landward'}` : 'none'}; could meet one in ${m ? `${m.t.toFixed(0)} s, ${a(m.x, m.z)} deg` : '-'}${voice ? ` "${voice.words}"` : ''}`); }
    if (b.mode === 'ride' && st.amp > 0.3 && wasR < 0 && b.r >= 0 && b.r < 6 && !c.carried) o[st.near < -4 ? 'white' : 'over']++; wasR = b.r; if (goal?.wave && goal.z < b.p.z && !c.carried) o.chase += DT; else if (!goal) o.blind += DT;
    g.step(DT); if (c.carried) { if (c.ride >= 3) { o.s = Math.max(0, t - c.ride); o.same = first !== null && st.brk === first; o.giant &&= st.brk?.reef.deep === true; break; } ride = c.ride; } else { if (was) { o.brief++; o.giant = false; } if (t > GIVE) break; } was = c.carried;
  }
  return { ...end, kept: undefined, ...o };
}

const run = (what, jobs) => new Promise((done, no) => { const all = [], next = jobs.values(); let open = 2; for (let i = 0; i < 2; i++) { const w = new Worker(new URL(import.meta.url), { workerData: what }); w.on('message', (o) => { if (o) all.push(...[o].flat()); w.postMessage(next.next().value ?? null); }); w.on('error', no); w.on('exit', () => { if (--open === 0) done(all); }); } });
/** So many random places on the sea, 20 m and more from rock and never in the shallows, at a random moment and pointing anywhere. */
async function spots(from, draw, many) {
  const { World } = await import(`${from}/src/world/world.ts`), { SEA, makeRng, SIZE } = await parts(from), rnd = makeRng(draw), w = new World(SEA, 3), rock = { d: 0, x: 0, z: 0 }, out = [];
  while (out.length < many) { const x = rnd() * SIZE, z = rnd() * SIZE, t = 200 + rnd() * 600; w.sea.t = t; w.settle(x, z); w.rock(x, z, rock); if (rock.d < 20 || w.land(x, z) > -1) continue; const n = out.length; out.push({ n, seed: 11 + ((n + 1) % 6), t: +t.toFixed(2), x: +x.toFixed(1), z: +z.toFixed(1), way: +((rnd() * 2 - 1) * Math.PI).toFixed(3), v: 8.5, side: 1, ride: 0, hour: 16, kept: null }); }
  return out;
}
if (!isMainThread) { const { from, who, mute, quick, white, luck, watch } = workerData; parentPort.on('message', async (j) => { if (j === null) process.exit(0); parentPort.postMessage(await (who ? seek(from, who, j, mute, quick, white, luck, watch) : gather(from, j))); }); parentPort.postMessage(null); }
else {
  const from = opt('from') ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
  if (args.includes('--ends')) { const all = (await run({ from }, Array.from({ length: 20 }, (_, i) => i))).sort((a, b) => a.n - b.n || a.t - b.t); writeFileSync(FILE, `[\n${all.map((o) => JSON.stringify(o)).join(',\n')}\n]\n`); console.log(all.length, 'ends'); process.exit(0); }
  const asked = args.find((a) => /^\d+$/.test(a)), draw = opt('spots'), ends = draw ? await spots(from, Number(draw), Number(asked ?? 240)) : JSON.parse(readFileSync(FILE, 'utf8')), many = Math.min(ends.length, Number(asked ?? ends.length)), watch = opt('watch'), some = watch ? ends.filter((e) => String(e.t) === watch) : Array.from({ length: many }, (_, i) => ends[Math.floor((i * ends.length) / many)]), who = args.find((a) => /^[a-z]+$/.test(a));
  for (const one of who ? [who] : ['stranger', 'sitter']) {
    const all = (await run({ from, who: one, mute: args.includes('--mute'), quick: args.includes('--quick'), white: args.includes('--white'), luck: Number(opt('luck') ?? 0), watch }, some)).sort((a, b) => a.s - b.s), q = (f) => all[Math.min(all.length - 1, Math.floor(all.length * f))].s.toFixed(1), share = (f) => `${((100 * all.filter(f).length) / all.length).toFixed(0)} %`;
    if (args.includes('--say')) for (const o of all) console.log(`${o.s.toFixed(1).padStart(6)} s  game ${o.n} seed ${o.seed} sea ${o.t} at ${o.x},${o.z} nose ${(o.way * 57.3).toFixed(0)} ${o.v} m/s hour ${o.hour}, hint ${o.hint?.toFixed(0) ?? '-'}, short rides ${o.brief}${o.giant ? ', giant' : ''}`);
    console.log(`${one.padEnd(9)} ${all.length} ends; next ride: middle ${q(0.5)} s, 75 of 100 ${q(0.75)}, 90 of 100 ${q(0.9)}, 95 of 100 ${q(0.95)}, worst ${q(1)}; over 60 s ${share((o) => o.s > 60)}, over 90 s ${share((o) => o.s > 90)}, none in ${GIVE} s ${share((o) => o.s >= GIVE)}, back onto the same wave ${share((o) => o.same)}, onto another in under 5 s ${share((o) => o.s < 5 && !o.same)}; onto a giant ${all.filter((o) => o.giant && o.s < GIVE).length}`); const mean = (k) => (all.reduce((a, o) => a + o[k], 0) / all.length).toFixed(1); if (one !== 'sitter') console.log(`          a search: over a standing crest ${mean('over')} times, over white water ${mean('white')}, short rides ${mean('brief')}; after a wave's back ${mean('chase')} s, nothing in sight ${mean('blind')} s`);
  }
}
