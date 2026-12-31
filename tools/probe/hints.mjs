// Lets strangers play without a picture and tells what was said to them, when, and whether it was true:
//   node tools/probe/hints.mjs [minutes] [--say] [--hour=18.2] [--who=rides] [--from=<another copy of the project>]
// Each line: how often a hint spoke, for how long, how much of that it was wrong (its moment over, or what it
// points at not in the picture), and how long its words lay over her or her board, at 1280 x 720.
const args = process.argv.slice(2), from = args.find((a) => a.startsWith('--from='))?.slice(7) ?? new URL('../..', import.meta.url).pathname, minutes = Number(args.find((a) => /^\d/.test(a)) ?? 8), say = args.includes('--say'), hour = Number(args.find((a) => a.startsWith('--hour='))?.slice(7) ?? 0), only = args.find((a) => a.startsWith('--who='))?.slice(6), load = (f) => import(`${from}/src/${f}`);
const { Game } = await load('game/game.ts'), { Host } = await load('game/host.ts'), { Hints, Witness, inPicture, roomFor } = await load('ui/hints.ts'), { keepIn } = await load('core/store.ts'), { SEA } = await load('world/layout.ts'), { Ashore } = await load('beach/ashore.ts'), { makeRng } = await load('core/rng.ts'), { shortest } = await load('sea/field.ts');
const DT = 1 / 60, at = { x: 0, y: 0 }, RAD = Math.PI / 180, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (p, x, z) => Math.hypot(shortest(x - p.x), shortest(z - p.z));
const inside = (l, x, y, z) => inPicture(l, x, y, z, at) && at.x > 0 && at.x < 1 && at.y > 0 && at.y < 1;
/** Is the sun, or by night the moon, in the picture? */
const disc = (m) => { const l = m.light, d = l.sunUp > l.moonUp ? l.sunDir : l.moonDir, e = m.lens.eye; return Math.max(l.sunUp, l.moonUp) > -0.5 && inside(m.lens, e.x + d.x * 400, e.y + d.y * 400, e.z + d.z * 400); };
/** A fire in the picture on a beach that looks at her. */
const fire = (m, far) => SEA.beaches.some((b) => { const dx = shortest(m.board.p.x - b.x), dz = shortest(m.board.p.z - b.z), d = Math.hypot(dx, dz); return d < far && dx * Math.cos(b.yaw) + dz * Math.sin(b.yaw) > 0.25 * d && inside(m.lens, m.lens.eye.x + shortest(b.x - m.lens.eye.x), 1, m.lens.eye.z + shortest(b.z - m.lens.eye.z)); });
const lane = (m) => m.light.sunUp > 3 && SEA.rips.some((r) => r.path.some(([x, z], i) => { const q = r.path[i + 1]; if (!q) return false; for (let k = 0; k <= 10; k++) { const px = x + (q[0] - x) * k / 10, pz = z + (q[1] - z) * k / 10; if (dist(m.board.p, px, pz) < 90 && inside(m.lens, px, 0, pz)) return true; } return false; }));
const face = (b) => b.mode !== 'under' && b.o.st.amp > 0.3 && b.r > -16 && b.r < 6 && b.o.st.near < 60, free = (m) => !m.clock.carried && !(m.board.cover > 0.3);
/** Her nose points at a beach she is in front of: she is on her way there. */
const homing = (m) => SEA.beaches.some((b) => dist(m.board.p, b.x, b.z) < 400 && Math.abs(toward(m.board, b.x, b.z)) < 0.5 && -Math.cos(b.yaw) * shortest(b.x - m.board.p.x) - Math.sin(b.yaw) * shortest(b.z - m.board.p.z) > 0);
/** Does the next wave come from where the words say, measured from her nose and with room for doubt? */
const place = { x: 0, z: 0 }, comes = (m, w) => { const b = m.board; if (!m.world.next(b.p.x, b.p.z, 0, place, 30)) return false; const e = toward(b, place.x, place.z); return /^Turn left/.test(w) ? e < -0.5 : /^Turn right/.test(w) ? e > 0.5 : /^Turn round/.test(w) ? Math.abs(e) > 1.5 : Math.abs(e) < 1.1; };
const right = {
  lean: (m) => face(m.board), low: (m) => face(m.board) && m.board.cover < 0.4, tube: (m) => m.board.cover > 0.2 || (face(m.board) && m.board.r < 4 && m.board.o.st.near < 22 && m.board.foam < 0.6), fall: () => true, sun: (m, w) => !/^See/.test(w) || disc(m), pale: (m) => free(m) && m.light.sunUp > 0,
  glide: (m) => free(m) && !m.world.beach(m.board.p.x, m.board.p.z, 60), rip: (m) => free(m) && lane(m), fly: (m) => m.clock.carried || m.board.mode === 'air', spin: (m, w) => (/^Next/.test(w) ? m.clock.carried : false) || m.board.mode === 'air', sand: (m) => free(m) && fire(m, 280), home: (m) => free(m) && m.light.sunUp < 0, menu: free, near: (m, w) => free(m) && !homing(m) && comes(m, w), wake: (m) => !(m.board.sitting > 0) || m.world.meet(m.board.p.x, m.board.p.z, 8.5, 14, null, 0, false, 0) !== null,
};
// --- the players ---
const toward = (b, x, z) => wrap(Math.atan2(shortest(z - b.p.z), shortest(x - b.p.x)) - Math.atan2(b.nose.z, b.nose.x)), steer = (e) => (Math.abs(e) < 0.1 ? 0 : Math.sign(e));
const players = {
  /** Never touches anything. */ still: () => () => {},
  /** Presses this and that. */ tries: (rnd) => { let a = 1, b = 3, lean = 0, low = false; return (g, h) => { if ((a -= DT) < 0) { lean = lean ? 0 : rnd() < 0.5 ? -1 : 1; a = lean ? 0.2 + rnd() * 1.1 : 0.8 + rnd() * 3.5; } if ((b -= DT) < 0) { low = !low; b = low ? 0.3 + rnd() : 1.5 + rnd() * 6; } h.lean = lean; h.low = low; }; },
  /** Rides well and looks for waves. */ rides: () => (g, h) => { g.ghost.think(g.board, g.world, h, DT); h.lean = Math.abs(h.lean) < 0.3 ? 0 : Math.sign(h.lean); },
  /** Rides, and between two waves goes to look at a beach without landing there. */ visits: () => { let on = 0; return (g, h) => { const { board: b, clock: c } = g; if (c.carried || b.mode !== 'ride' || (on += DT) % 100 < 30) { g.ghost.think(b, g.world, h, DT); return; } const s = SEA.beaches.reduce((p, q) => (dist(b.p, q.x, q.z) < dist(b.p, p.x, p.z) ? q : p)), d = dist(b.p, s.x, s.z), ox = s.x + 60 * Math.cos(s.yaw), oz = s.z + 60 * Math.sin(s.yaw); h.low = false; h.lean = steer(d < 70 ? -toward(b, s.x, s.z) || 1 : toward(b, ox, oz)); }; },
};
/** Does nothing but what the words say, a second and a half after they begin. */
players.obeys = () => { let heard = null, since = 0; return (g, h, v) => { if (v !== heard) { heard = v; since = 0; } since += DT; if (!v || since < 1.5) return; if (v.id === 'near') { const m = /^Turn (left|right|round)/.exec(v.words); h.lean = m ? (m[1] === 'left' ? -1 : 1) : 0; if (!m) h.low = since < 1.9; } else if (/low/i.test(v.words)) h.low = (since - 1.5) % 1.4 < 0.5 && since < 4; }; };
const all = {}, notes = { fires: 0, told: 0, late: [], first: [] };
for (const [name, make] of Object.entries(players)) for (const seed of [11, 12, 23]) {
  const kept = new Map(); keepIn({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } });
  const g = new Game(SEA, seed), ashore = new Ashore(g), host = new Host(g, { get steering() { return ashore.steering; }, rides: 0, keep: () => [], restore() {} }), w = new Witness(), h = new Hints(), play = make(makeRng(seed)), mine = { lean: 0, low: false, follow: 12, flip: 0, press: false }; if (only && only !== name) continue; host.begin(null, SEA.start); if (hour) g.clock.hour = hour;
  let was = null, open = 0, waits = 0, seen = false, first = false, t = 0; const lines = []; let side = null; g.parts.push({ update: (m) => ashore.update(m) }, { update(m) {
    if (!m.flow.playing) return; const v = h.step(w.look(m), () => 'Hold Space, then let go'), dt = m.dt, b = m.board, l = m.lens; open = !m.clock.carried && b.mode === 'ride' && b.o.st.amp < 0.3 ? open + dt : 0;
    if (v && v !== was) { side = roomFor?.(m) ?? 'middle'; (all[v.id] ??= { n: 0, sec: 0, wrong: 0, began: 0, over: 0 }).n++; if (!right[v.id](m, v.words)) all[v.id].began++; lines.push(`${t.toFixed(0)} ${v.id}`); if (!first && open > 3) { first = true; notes.first.push(`${name}${seed}: ${v.id} ${open.toFixed(0)} s`); } } if (!v && open > 40 && !first) { first = true; notes.first.push(`${name}${seed}: nothing`); }
    if (v) { const a = all[v.id]; a.sec += dt; if (!right[v.id](m, v.words)) a.wrong += dt; if (over(m, side)) a.over += dt; } was = v;
    // a beach that can be seen, while nothing holds her: is it spoken of?
    const f = !m.clock.carried && w.rides >= 1 && (w.sinceWave < 0 || w.sinceWave > 4) && b.mode === 'ride' && !(b.sitting > 0) && fire(m, 250); if (f && !w.sand && !seen) { waits += dt; if (v?.id === 'sand') { seen = true; notes.told++; notes.late.push(waits); } } if (!f && waits > 0) { if (waits > 2) notes.fires++; if (!seen && waits > 2) lines.push(`(fire ${waits.toFixed(0)} s, nothing)`); waits = 0; }
  } });
  for (; t < minutes * 60; t += DT) { if (t > 4 && g.flow.stage === 'title') g.flow.go('play'); if (g.flow.stage === 'print' && g.flow.since > 1) g.flow.go('play'); mine.lean = 0; mine.low = false; if (g.flow.playing) play(g, mine, was); host.drive(DT, (to) => Object.assign(to, { lean: mine.lean, low: mine.low, follow: 12 })); g.step(DT); }
  if (say) console.log(`${name} ${seed}: ${lines.join(', ')}`);
}
/** Do the words lie over her or her board? The box of two lines and a hand line, 344 x 86 of 1280 x 720. */
function over(m, side) { const { lens: l, board: b } = m, hw = 344 / 2560 * 0.95, x = { left: 0.155, middle: 0.5, right: 0.845 }[side], y = 0.88, hh = 0.06; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [k, u] of [[1.1, 0], [-1.1, 0], [0, 0], [0, 1.7]]) { if (!inPicture(l, b.p.x + b.nose.x * k, b.p.y + b.nose.y * k + u, b.p.z + b.nose.z * k, at)) return false; x0 = Math.min(x0, at.x); x1 = Math.max(x1, at.x); y0 = Math.min(y0, at.y); y1 = Math.max(y1, at.y); } return x1 > x - hw && x0 < x + hw && y1 > y - hh && y0 < y + hh; }
let sum = { n: 0, sec: 0, wrong: 0, over: 0, began: 0 }; for (const [id, a] of Object.entries(all)) { console.log(id.padEnd(6), `${String(a.n).padStart(3)} times, ${a.sec.toFixed(0).padStart(4)} s, wrong ${a.wrong.toFixed(0).padStart(3)} s, began wrong ${a.began}, over her ${a.over.toFixed(0)} s`); for (const k of Object.keys(sum)) sum[k] += a[k]; }
console.log(`all    ${sum.n} times, ${sum.sec.toFixed(0)} s, wrong ${sum.wrong.toFixed(0)} s (${(100 * sum.wrong / sum.sec).toFixed(0)} %), began wrong ${sum.began}, over her ${sum.over.toFixed(0)} s (${(100 * sum.over / sum.sec).toFixed(0)} %)`); notes.late.sort((a, b) => a - b);
console.log(`a fire in the picture for more than 2 s while free and nothing said of the sand yet: ${notes.fires} times; first told of in ${notes.told} games, after ${notes.late.map((s) => s.toFixed(1)).join(', ')} s`); console.log(`first word on open water: ${notes.first.join('; ')}`);
