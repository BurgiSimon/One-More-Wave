// Does the light stand on the side she rides to? Whole evenings without a picture:
//   node tools/probe/side.mjs [ghost|push|lean] [minutes a seed, 12] [--seeds=1,2,3] [--say] [--from=<another copy of the project>]
// GHOST is "Just watch". PUSH gets low now and then on open water and touches nothing on a wave. LEAN pushes too, and on a wave leans this way or that
// every 1 to 4 s, 0.3 to 1.9 s long. Told: rides of 8 s and more with the light behind her for most of the time after second 4; how often its side
// changed later than second 2; seconds in the tube, and those with the light behind her. Rule 6 and criterion 11 of design/gdd/clock-and-light.md.
const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3), from = opt('from') ?? new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), load = (f) => import(`${from}/src/${f}`);
const { Game } = await load('game/game.ts'), { SEA } = await load('world/layout.ts'), { makeRng } = await load('core/rng.ts'), { keepIn } = await load('core/store.ts'), DT = 1 / 30, KINDS = ['ghost', 'push', 'lean'], who = args.filter((a) => KINDS.includes(a)), most = 60 * Number(args.find((a) => /^\d+$/.test(a)) ?? 12);
const box = new Map(); keepIn({ getItem: (k) => box.get(k) ?? null, setItem: (k, v) => { box.set(k, v); }, removeItem: (k) => { box.delete(k); } });
for (const kind of who.length ? who : KINDS) {
  const all = []; for (const seed of (opt('seeds') ?? '1,2,3').split(',').map(Number)) {
    const g = new Game(SEA, seed), { board: b, clock: c, hands: h } = g, rnd = makeRng(seed + 100); g.flow.stage = 'play'; g.ghostly = kind === 'ghost'; g.start(rnd() * 2496, rnd() * 2496, rnd() * 6.28, 200 + rnd() * 700); let r = null, low = 0, next = 1, tap = 0, jit = 1, way = 0;
    for (let t = 0; t < most; t += DT) {
      if (kind !== 'ghost') { if ((next -= DT) < 0) { low = 0.6; next = 1.6 + rnd() * 3; } low -= DT; h.low = low > 0 && !c.carried; if ((jit -= DT) < 0) { jit = 1 + rnd() * 3; tap = 0.3 + rnd() * (rnd() < 0.3 ? 1.6 : 0.5); way = rnd() < 0.5 ? -1 : 1; } h.lean = kind === 'lean' && c.carried && (tap -= DT) > 0 ? way : 0; }
      const { side } = c; g.step(DT); if (!c.carried) { if (r && r.n >= 8) all.push(r); r = null; continue; } r ??= { seed, t: Math.round(t), n: 0, behind: 0, tube: 0, lost: 0, late: 0 }; r.n += DT; const off = b.v.x * c.bearing < 0 && Math.abs(b.v.x) > 2; if (r.n > 4 && off) r.behind += DT; if (b.cover > 0.5) { r.tube += DT; if (off) r.lost += DT; } if (r.n > 2 && c.side !== side) r.late++;
    }
  }
  const sum = (k) => all.reduce((a, r) => a + r[k], 0).toFixed(0), bad = all.filter((r) => r.behind > 0.6 * (r.n - 4)); console.log(`${kind.padEnd(5)} ${all.length} rides, ${sum('n')} s: light behind her for most of ${bad.length}, in all ${sum('behind')} s; side changed later than second 2 in ${all.filter((r) => r.late).length}, at most ${Math.max(0, ...all.map((r) => r.late))} times; tube ${sum('tube')} s, light behind in ${sum('lost')}`);
  if (args.includes('--say')) for (const r of all) if (bad.includes(r) || r.late) console.log('  ', JSON.stringify(r, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
}
