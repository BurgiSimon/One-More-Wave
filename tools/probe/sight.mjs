// Does the wave ever stand between the eye and her? node tools/probe/sight.mjs [seconds a ride] [seeds] [--seed=5] [--on=giants|others|Reef,Reef] [--hands=high,climb,...] [--only=lying|upright,lively|calm] [--list] [--old=path/to/another/lens.ts]
// Every reef is ridden by every kind of hands (tests/helpers/hands.ts), and the same rides are watched by up to four eyes, twenty times a second.
//   hidden      seconds a minute in which the drawn water (wall, thrown lip, standing white water; no spray) cuts the way from the eye to her chest and to her hat; half: to one of them
//   sunk        seconds a minute in which her chest and her hat are in the drawn water themselves: no eye could see her, these are not counted as hidden
//   longest     the longest time hidden without a break; over .3: how many such times were longer than 0.3 s; rides: in how many rides one was
//   in water    seconds a minute the eye itself is in the drawn water while she rides or flies
//   turn, nod   how fast the picture turns, degrees a second: on average and at most; eye: how fast the eye moves against her, metres a second: on average, 99 of 100, at most
//   tall        how much of the picture's height she takes: in the middle, and 1 of 20
//   cut, lost   seconds a minute in which feet, hat or one side of her are outside the picture, or all of her
//   mouth       under the roof: seconds a minute of that in which the way out, the light in the mouth of the tube, is outside the picture; and the longest such time
//   leaps       how often a minute the eye moves by more than 2.5 m against her within a tenth of a second
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { resolve } from 'node:path';
import { Game } from '../../src/game/game.ts'; import { wrapAngle } from '../../src/core/math.ts'; import { SEA } from '../../src/world/layout.ts';
import { drowned, herInPicture, mouthOut, veiled, wet } from '../../tests/helpers/eye.ts'; import { RIDERS } from '../../tests/helpers/hands.ts'; import { putOn } from '../../tests/unit/help/giants.ts';
const DEG = 180 / Math.PI, r1 = (v) => v.toFixed(1), r2 = (v) => v.toFixed(2);

if (!isMainThread) {
  const { sec, kinds, old } = workerData, { Lens } = await import(old ? resolve(old) : '../../src/lens/lens.ts');
  parentPort.on('message', ({ name, who, seed }) => {
    const g = new Game(SEA, seed), b = g.board, { sea } = g.world, think = who === 'ghost' ? null : RIDERS[who](seed * 31 + name.length); g.flow.go('watch'); if (think) { g.flow.go('play'); g.ghostly = false; }
    if (!putOn(g, SEA.reefs.find((r) => r.name === name), 14 + 23 * (seed % 3))) return parentPort.postMessage({ name, who, seed, eyes: null });
    let hit = 0; const heard = b.on; b.on = (e, v) => { heard(e, v); if (e === 'land') hit = v; };
    const eyes = kinds.map(([shape, aspect, lens]) => { const l = new Lens(); l.aspect = aspect; l.calm = lens === 'calm'; l.land = (x, z) => g.world.land(x, z); return { shape, lens, l, yaw: 0, pitch: 0, ex: 0, ey: 0, ez: 0, run: 0, away: 0, past: [], rest: 0, o: { sec: 0, hid: 0, half: 0, long: 0, over: 0, sunk: 0, wet: 0, cut: 0, lost: 0, roof: 0, mouth: 0, mouthLong: 0, leaps: 0, turn: 0, turnMost: 0, nod: 0, nodMost: 0 }, move: [], tall: [], list: [] }; });
    for (let i = 0; i < sec * 60; i++) {
      if (think) think(b, g.hands, i / 60); hit = 0; g.step(1 / 60);
      for (const e of eyes) {
        const { l, o } = e; if (hit) l.nod(hit); l.update(g.moment.dt, b, sea); const turn = Math.abs(wrapAngle(l.yaw - e.yaw)) * DEG * 60, nod = Math.abs(l.pitch - e.pitch) * DEG * 60, ex = l.eye.x - b.p.x, ey = l.eye.y - b.p.y, ez = l.eye.z - b.p.z, move = Math.hypot(ex - e.ex, ey - e.ey, ez - e.ez) * 60; e.yaw = l.yaw; e.pitch = l.pitch; e.ex = ex; e.ey = ey; e.ez = ez; if (i < 6) continue;
        o.sec += 1 / 60; o.turn += turn / 60; o.turnMost = Math.max(o.turnMost, turn); o.nod += nod / 60; o.nodMost = Math.max(o.nodMost, nod); if (b.mode === 'under') { e.run = 0; e.past.length = 0; continue; }
        e.past.push([ex, ey, ez]); const old = e.past.length > 6 ? e.past.shift() : null; if (e.rest-- <= 0 && old && b.under === 0 && Math.hypot(ex - old[0], ey - old[1], ez - old[2]) > 2.5) { o.leaps++; e.rest = 18; }
        if (i % 3) continue; if (b.mode === 'ride' && b.cover > 0.4) { o.roof += 0.05; if (mouthOut(sea, l, b)) { o.mouth += 0.05; e.away += 0.05; o.mouthLong = Math.max(o.mouthLong, e.away); } else e.away = 0; } else e.away = 0; if (b.under === 0) e.move.push(move);
        e.tall.push(1.5 / (2 * Math.hypot(ex, ey, ez) * Math.tan(l.fov / 2 / DEG))); if (wet(sea, l.eye.x, l.eye.y, l.eye.z)) o.wet += 0.05; const how = herInPicture(l, b); if (how !== 'whole') o[how] += 0.05; const hat = veiled(sea, l, b, 1), chest = veiled(sea, l, b, 0.7); if (hat || chest) o.half += 0.05; const sunk = hat && chest && drowned(sea, b); if (sunk) o.sunk += 0.05; if (!(hat && chest) || sunk) { if (e.run > 0.3) { o.over++; e.list.at(-1).run = e.run; } e.run = 0; continue; }
        e.run += 0.05; o.hid += 0.05; o.long = Math.max(o.long, e.run); if (e.run > 0.3 && e.run - 0.05 <= 0.3) { const st = b.o.st; e.list.push({ run: e.run, t: i / 60, what: `${b.mode} r ${r1(b.r)} near ${r1(st.near)} phase ${r1(st.phase)} hollow ${r2(st.hollow)} big ${r1(b.big)} foam ${r1(b.foam)} cover ${r1(b.cover)} dive ${r1(b.dive)} | tube ${r2(l.tube)} hold ${r2(l.hold)} wide ${r2(l.wide)} off ${r1(l.off)} lift ${r1(l.lift)} eye ${r1(ex)} ${r1(ey)} ${r1(ez)} side ${b.side}` }); }
      }
    }
    parentPort.postMessage({ name, who, seed, eyes: eyes.map(({ shape, lens, o, move, tall, list, run }) => { if (run > 0.3) { o.over++; list.at(-1).run = run; } return { shape, lens, o, move, tall, list }; }) });
  });
} else {
  const args = process.argv.slice(2), nums = args.filter((a) => a[0] !== '-').map(Number), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1], sec = nums[0] ?? 34, seeds = nums[1] ?? 1, only = opt('only')?.split(',') ?? [], on = opt('on') ?? 'all';
  const kinds = [['lying', 16 / 9, 'lively'], ['lying', 16 / 9, 'calm'], ['upright', 390 / 844, 'lively'], ['upright', 390 / 844, 'calm']].filter((k) => only.every((o) => k.includes(o))), giants = SEA.reefs.filter((r) => r.deep).map((r) => r.name), others = ['Barn Door', 'Honey', 'Glass House', 'Doorstep', 'Keyhole', 'Low Door', 'Salt Road', 'Organ Pipes', 'The Shoulder', 'Whistler', 'Milk Run', 'Drumskin'];
  const reefs = on === 'all' ? [...giants, ...others] : on === 'giants' ? giants : on === 'others' ? others : on.split(','), who = opt('hands')?.split(',') ?? ['ghost', ...Object.keys(RIDERS)], jobs = [], done = []; for (const name of reefs) for (const h of who) for (let s = 0; s < seeds; s++) jobs.push({ name, who: h, seed: +(opt('seed') ?? 5) + s }); const all = jobs.length;
  const print = () => {
    done.sort((a, b) => reefs.indexOf(a.name) - reefs.indexOf(b.name) || who.indexOf(a.who) - who.indexOf(b.who) || a.seed - b.seed); console.log('waves   picture  lens   | hidden  half  sunk | longest  over .3   rides | in water |  turn most   nod most |  eye  99%  most | tall  1/20 |  cut lost | mouth longest | leaps');
    for (const [group, is] of [['giants', (n) => giants.includes(n)], ['others', (n) => !giants.includes(n)]]) kinds.forEach(([shape, , lens], k) => {
      const rides = done.filter((d) => d.eyes && is(d.name)).map((d) => d.eyes[k]); if (!rides.length) return; const sum = (f) => rides.reduce((a, r) => a + f(r.o), 0), most = (f) => Math.max(...rides.map((r) => f(r.o))), m = sum((o) => o.sec) / 60, move = rides.flatMap((r) => r.move).sort((a, b) => a - b), tall = rides.flatMap((r) => r.tall).sort((a, b) => a - b), at = (l, q) => l[Math.floor(q * (l.length - 1))], c = (v, n) => String(v).padStart(n);
      console.log(`${group}  ${shape.padEnd(8)} ${lens.padEnd(6)} |${c(r2(sum((o) => o.hid) / m), 7)} ${c(r2(sum((o) => o.half) / m), 5)} ${c(r2(sum((o) => o.sunk) / m), 5)} |${c(r2(most((o) => o.long)), 8)} ${c(sum((o) => o.over), 8)} ${c(`${rides.filter((r) => r.o.over).length}/${rides.length}`, 7)} |${c(r2(sum((o) => o.wet) / m), 9)} |${c(r1(sum((o) => o.turn) / m / 60), 6)} ${c(most((o) => o.turnMost).toFixed(0), 4)} ${c(r1(sum((o) => o.nod) / m / 60), 5)} ${c(most((o) => o.nodMost).toFixed(0), 4)} |${c(r1(move.reduce((a, v) => a + v, 0) / move.length), 5)} ${c(r1(at(move, 0.99)), 4)} ${c(r1(at(move, 1)), 5)} |${c((at(tall, 0.5) * 100).toFixed(0), 4)}% ${c((at(tall, 0.05) * 100).toFixed(0), 3)}% |${c(r2(sum((o) => o.cut) / m), 5)} ${c(r2(sum((o) => o.lost) / m), 4)} |${c(r1((sum((o) => o.mouth) / (sum((o) => o.roof) || 1)) * 60), 6)} ${c(r2(most((o) => o.mouthLong)), 7)} |${c(r2(sum((o) => o.leaps) / m), 6)}`);
    });
    if (args.includes('--list')) for (const d of done) { if (!d.eyes) { console.log(`  ${d.name} ${d.who}: no wave`); continue; } for (const e of d.eyes) for (const s of e.list) console.log(`  ${r2(s.run)} s ${d.name}, ${d.who} ${d.seed}, ${e.shape} ${e.lens} t ${r2(s.t)}: ${s.what}`); }
  };
  for (let i = 0; i < Math.min(3, jobs.length); i++) { const w = new Worker(new URL(import.meta.url), { workerData: { sec, kinds, old: opt('old') } }), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else w.terminate(); }; w.on('message', (o) => { done.push(o); next(); if (done.length === all) print(); }); next(); }
}
