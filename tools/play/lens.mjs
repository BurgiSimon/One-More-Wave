// Is the lens behaving?  Plays set pieces headless with the real physics and camera and measures the picture.
//   node tools/play/lens.mjs [case,case|all] [--view 0..2] [--aspect 1.78] [--reduced] [--seed n] [--trace] [--worst]
//   node tools/play/lens.mjs --print case      prints the same set piece for tools/shot.mjs --eval
// Columns: size = surfer height as a share of the frame · x y = where the chest is (-1..1) · out = not fully in frame ·
// hid = water between lens and chest · clear = lens above the water, m · acc = lens acceleration, m/s2, against the
// surfer's own · turn = how fast the view turns, deg/s, and how abruptly, deg/s2 · sky = share of the frame above the horizon
import * as THREE from 'three';
import { Wave, U } from '../../src/wave.js'; import { Rider } from '../../src/rider.js'; import { World } from '../../src/world.js'; import { Director } from '../../src/director.js'; import { Autopilot } from '../../src/autopilot.js'; import { Bus } from '../../src/bus.js'; import { Cam } from '../../src/camera.js'; import { damp, smooth } from '../../src/mathx.js';

// Everything in here must stand alone: it is also sent to the browser as text. `h` = helpers.
const HELP = {
  head: (r) => Math.atan2(r.vel.z, r.vel.x) * 57.2958,
  to: (r, deg) => { let e = (deg - Math.atan2(r.vel.z, r.vel.x) * 57.2958) % 360; if (e > 180) e -= 360; if (e < -180) e += 360; return Math.max(-1, Math.min(1, e / 57.3 * 1.6)); },
  // put the rider on line k beside a full grown break running to `side`, `ahead` metres in front of its curl
  ride: (g, side, { x = side * 120, u = 8.2, v = 11, th = -0.15, ahead = 14, kind = null, k = 0, half = 45, amp = 1, face = side } = {}) => { g.wave.breaks.clear(); g.wave.k = k; g.rider.reset(x, u, v, th, face, k); g.dir._leave(); g.wave.dir = side; const b = g.dir.stand(x, side, ahead, amp, k, half); g.dir.own = b; if (kind) { g.wave.dir = side; g.dir._x = x; g.dir.force(kind); } if (u < 12.5 && Math.abs(th) < 1) { g.dir.with = 1; g.rider.pocket = 1; g.cam._on = true; } else g.cam._on = false; g.cam.first = true; },
  // out on the flats of line k, nothing breaking near
  flats: (g, { x = 0, u = 1, v = 12, th = 0, side = 1, k = 0 } = {}) => { g.wave.breaks.clear(); g.wave.k = k; g.dir._leave(); g.rider.reset(x, u, v, th, side, k); g.cam._on = false; g.cam.first = true; },
};
export const CASES = {
  right: { secs: 60, set: (g, h) => h.ride(g, 1), auto: true },
  left: { secs: 60, set: (g, h) => h.ride(g, -1), auto: true },
  tubeR: { secs: 18, set: (g, h) => h.ride(g, 1, { kind: 'barrel', ahead: 16 }), play: (t, r) => ({ steer: 0, hold: r.inTube && r.tubeT < 2 }) },
  tubeL: { secs: 18, set: (g, h) => h.ride(g, -1, { kind: 'barrel', ahead: 16 }), play: (t, r) => ({ steer: 0, hold: r.inTube && r.tubeT < 2 }) },
  airR: { secs: 12, set: (g, h) => h.ride(g, 1, { kind: 'ramp' }), play: (t, r) => ({ steer: r.mode === 'air' ? 0 : r.u < 6.6 ? 1 : r.th > 0.3 ? 1 : t % 4 < 1 ? -1 : 1, hold: r.mode === 'ride' && r.th < 0 }) },
  airL: { secs: 12, set: (g, h) => h.ride(g, -1, { kind: 'ramp' }), play: (t, r) => ({ steer: r.mode === 'air' ? 0 : r.u < 6.6 ? -1 : r.th > 0.3 ? -1 : t % 4 < 1 ? 1 : -1, hold: r.mode === 'ride' && r.th < 0 }) },
  cutR: { secs: 16, set: (g, h) => h.ride(g, 1, { ahead: 24, kind: 'mellow' }), play: (t) => ({ steer: t % 5 < 1.5 ? -1 : t % 5 < 2.2 ? 0 : 0.2 }) },
  cutL: { secs: 16, set: (g, h) => h.ride(g, -1, { ahead: 24, kind: 'mellow' }), play: (t) => ({ steer: t % 5 < 1.5 ? 1 : t % 5 < 2.2 ? 0 : -0.2 }) },
  leaveR: { secs: 12, set: (g, h) => h.ride(g, 1), play: (t, r, g, h) => ({ steer: t < 2 ? 0 : t < 3.6 ? -1 : h.to(r, -90) }) },
  leaveL: { secs: 12, set: (g, h) => h.ride(g, -1), play: (t, r, g, h) => ({ steer: t < 2 ? 0 : t < 3.6 ? 1 : h.to(r, -90) }) },
  aroundR: { secs: 14, set: (g, h) => h.ride(g, 1), play: (t, r, g, h) => ({ steer: t < 2 ? 0 : h.to(r, 180) || -1 }) },          // off the wave and back the other way
  overR: { secs: 14, set: (g, h) => h.ride(g, 1), play: (t, r, g, h) => ({ steer: t < 1.5 ? 0 : h.to(r, 90) }) },                       // over the back, out to sea
  overL: { secs: 14, set: (g, h) => h.ride(g, -1), play: (t, r, g, h) => ({ steer: t < 1.5 ? 0 : h.to(r, 90) }) },
  dropR: { secs: 12, set: (g, h) => { h.ride(g, 1, { u: 20.5, v: 14, th: -1.4, ahead: 22 }); }, play: (t, r, g, h) => ({ steer: r.u > 13 || r.mode === 'air' ? h.to(r, -80) : h.to(r, 0) }) },    // in over the back, then along it
  dropL: { secs: 12, set: (g, h) => { h.ride(g, -1, { u: 20.5, v: 14, th: -1.4, ahead: 22 }); }, play: (t, r, g, h) => ({ steer: r.u > 13 || r.mode === 'air' ? h.to(r, -100) : h.to(r, 180) }) },
  frontR: { secs: 14, set: (g, h) => h.ride(g, 1, { u: 1.2, v: 13, th: 1.5, ahead: 30 }), play: (t, r, g, h) => ({ steer: r.u < 4.6 && r.mode === 'ride' && t < 6 ? h.to(r, 88) : h.to(r, 0) }) },
  frontL: { secs: 14, set: (g, h) => h.ride(g, -1, { u: 1.2, v: 13, th: 1.5, ahead: 30 }), play: (t, r, g, h) => ({ steer: r.u < 4.6 && r.mode === 'ride' && t < 6 ? h.to(r, 92) : h.to(r, 180) }) },
  flatsR: { secs: 16, set: (g, h) => h.ride(g, 1, { u: 3.4, v: 12, th: 0, ahead: 26 }), play: (t, r) => ({ steer: t < 2 ? 0 : 0.5 }) },
  flatsL: { secs: 16, set: (g, h) => h.ride(g, -1, { u: 3.4, v: 12, th: 0, ahead: 26 }), play: (t, r) => ({ steer: t < 2 ? 0 : -0.5 }) },
  face: { secs: 14, set: (g, h) => h.ride(g, 1, { u: 1, v: 15, th: 1.55, ahead: 20 }), play: (t, r, g, h) => ({ steer: h.to(r, 90), hold: r.mode === 'ride' && r.u < 10.5 }) },                 // straight at a big face and over it
  sea: { secs: 60, set: (g, h) => h.flats(g, { th: 1.5 }), play: (t, r, g, h) => ({ steer: h.to(r, 90), hold: r.mode === 'ride' && t % 4 < 2.5 }) },
  beach: { secs: 60, set: (g, h) => h.flats(g, { th: -1.5 }), play: (t, r, g, h) => ({ steer: h.to(r, -90), hold: r.mode === 'ride' && t % 4 < 2.5 }) },
  slant: { secs: 60, set: (g, h) => h.flats(g, { th: 0.8 }), play: (t, r, g, h) => ({ steer: h.to(r, 130 - 80 * (Math.floor(t / 9) % 2)), hold: t % 3 < 1.4 }) },
  circleR: { secs: 24, set: (g, h) => h.flats(g, {}), play: () => ({ steer: 1 }) },
  circleL: { secs: 24, set: (g, h) => h.flats(g, {}), play: () => ({ steer: -1 }) },
  weave: { secs: 40, set: (g, h) => h.flats(g, { th: 1.2 }), play: (t) => ({ steer: Math.sin(t * 0.9) }) },
  foam: { secs: 12, set: (g, h) => h.ride(g, 1, { x: 60, u: 1.5, v: 14, th: 1.5, ahead: -45, half: 90 }), play: (t, r, g, h) => ({ steer: h.to(r, 90) }) },
  hop: { secs: 20, set: (g, h) => h.flats(g, { u: 14, v: 15, th: 1.4 }), play: (t, r, g, h) => ({ steer: r.mode === 'ride' ? h.to(r, 80) : 0, hold: r.mode === 'ride' && !(r.vel.y > 1.4 && r.charge > 0.4) }) },                      // pops off open swells
  wipe: { secs: 9, set: (g, h) => h.ride(g, 1), play: (t, r, g) => { if (t > 2 && !g._wiped) { g._wiped = 1; r._wipe(); } return { steer: 0 }; } },
  wipeSea: { secs: 9, set: (g, h) => h.flats(g, { th: 1.3 }), play: (t, r, g) => { if (t > 2 && !g._wiped) { g._wiped = 1; r._wipe(); } return { steer: 0 }; } },
  isle: { secs: 26, set: (g, h) => { h.flats(g, { th: 1.5 }); const w = g.wave; let p = null; for (let i = -4; i < 5 && !p; i++) for (let j = -4; j < 5 && !p; j++) { const q = w.world.at(i, j); if (q && q.kind === 'island') p = q; } w.drift = -(p.Z - 0) + (p.r + 260); h.flats(g, { x: p.X + 30, th: 1.5 }); }, play: (t, r, g, h) => ({ steer: h.to(r, 90) }) },
  title: { secs: 20, title: true, auto: true, set: () => {}, at: [[6, (g) => g.start()]] },
};
const src = (f) => f.toString().replace(/^(set|play)\(/, 'function (');
if (process.argv.includes('--print')) {
  const c = CASES[process.argv[process.argv.indexOf('--print') + 1]];
  console.log(`const h={${Object.entries(HELP).map(([k, f]) => k + ':' + src(f)).join(',')}}; g.zen=0.51; g.cam._tt=0; (${src(c.set)})(g,h); ${c.auto ? '' : `let T=0; const play=${src(c.play)}; g.auto.update=(dt,r)=>{ T+=dt; const o=play(T,r,g,h); return {steer:o.steer||0,hold:!!o.hold,pitch:o.pitch||0}; };`}`); process.exit();
}

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; }, has = (k) => process.argv.includes('--' + k);
function makeGame(seed, aspect, reduced, title) { // the same slice of time as Game.tick in main.js
  const bus = new Bus(), wave = new Wave(), world = wave.world = new World(wave, bus, seed), dir = new Director(wave, bus, seed), rider = new Rider(wave, bus), g = { bus, wave, world, dir, rider, reduced, mode: title ? 'title' : 'play', slow: 0, held: 1, stop: 0, controls: { steer: 0, hold: false, pitch: 0 }, auto: new Autopilot(seed), quality: { high: true }, camera: new THREE.PerspectiveCamera(60, aspect, 0.08, 2000) };
  g.start = () => { g.mode = 'play'; bus.emit('start', {}); };
  bus.on('land', (e) => { if (!reduced && e.q > 0.85 && e.peak > 2) g.stop = 0.04 + 0.007 * Math.min(6, e.peak); });
  dir.frame(aspect); rider.reset(0, U.HIGH); world.update(0, rider); g.cam = new Cam(g); if (!title) { g.cam._tt = 0; dir.begin(); }
  g.tick = (dt, c) => { const r = rider; Object.assign(g.controls, c);
    const apex = r.mode === 'air' && r.airEta > 0.35 && r.airT > 0.2 && r.airPeak > 2.2 ? smooth(3.2, 0.4, Math.abs(r.vel.y)) : 0; g.slow = damp(g.slow, reduced ? 0 : apex * 0.42, 6, dt); g.held = g.stop > 0 ? 0.15 : damp(g.held, 1, 16, dt); g.stop -= dt;
    const wdt = g.wdt = dt * (1 - g.slow) * g.held, n = Math.max(1, Math.ceil(wdt * 110)), h = wdt / n; for (let k = 0; k < n; k++) { dir.step(h, r); r.step(h, g.controls); } world.update(wdt, r); g.cam.update(dt); };
  return g;
}
const q = (a, p) => { if (!a.length) return NaN; a = [...a].sort((x, y) => x - y); return a[Math.floor(p * (a.length - 1))]; }, f = (v, n = 2) => v.toFixed(n), b = (a, n = 2) => `${f(q(a, 0.02), n)} ${f(q(a, 0.5), n)} ${f(q(a, 0.98), n)}`;
export function run(name, { seed = 7, aspect = 16 / 9, view = 1, reduced = false, trace = 0, onFrame = null } = {}) {
  const C = CASES[name], g = makeGame(seed, aspect, reduced, C.title), r = g.rider, c = g.camera, v = new THREE.Vector3(), feet = new THREE.Vector3(), D = new THREE.Vector3(); g.cam.view = view; Object.assign(g.cam._v, g.cam.constructor.VIEWS?.[view] || {}); C.set(g, HELP);
  const M = { size: [], sizeAir: [], x: [], y: [], sky: [], clr: [], acc: [], turn: [], turnA: [], n: 0, out: 0, hid: 0, land: 1e9 }, W = []; let pp = null, pv = null, rp = null, pd = null, pw = 0, s = 0, t = 0; const at = [...(C.at || [])];
  for (let i = 0; i < C.secs * 60; i++) {
    t = i / 60; while (at.length && at[0][0] <= t) at.shift()[1](g); const o = C.auto ? g.auto.update(1 / 60, r, g.dir) : C.play(t, r, g, HELP); s = damp(s, o.steer || 0, 13, 1 / 60); g.tick(1 / 60, { steer: C.auto ? o.steer : s, hold: !!o.hold, pitch: o.pitch || 0 });
    const P = c.position, tag = () => `t${f(t)} ${r.mode} k${r.k} u${f(r.u, 1)} d${r.d > 900 ? '--' : f(r.d, 0)} side${r.side} head${f(HELP.head(r), 0)} sea${f(g.cam.sea)} y${f(r.p.y, 1)}`;
    c.getWorldDirection(D); const dist = Math.hypot(P.x - r.p.x, P.y - r.p.y, P.z - r.p.z), full = 1.72 / (2 * dist * Math.tan(c.fov * Math.PI / 360)); feet.set(r.p.x, r.p.y, r.p.z).project(c); v.set(r.p.x + r.up.x * 1.6, r.p.y + r.up.y * 1.6, r.p.z + r.up.z * 1.6).project(c); const cx = (v.x + feet.x) / 2, cy = (v.y + feet.y) / 2;
    if (r.mode !== 'under' && i > 12) { (r.mode === 'air' ? M.sizeAir : M.size).push(full); M.x.push(cx); M.y.push(cy); const bad = Math.max(Math.abs(v.x), Math.abs(feet.x)) > 0.95 || Math.max(v.y, feet.y) > 0.97 || Math.min(v.y, feet.y) < -0.97 || feet.z > 1; if (bad) { M.out++; W.push(['OUT', tag() + ` at ${f(cx)} ${f(cy)}`]); } M.n++;
      if (i % 3 === 0) { let hid = 0; const X1 = r.p.x + r.up.x * 0.9, Y1 = r.p.y + r.up.y * 0.9, Z1 = r.p.z + r.up.z * 0.9; for (let j = 1; j < 12 && !hid; j++) { const a = j / 12, X = P.x + (X1 - P.x) * a, Y = P.y + (Y1 - P.y) * a, Z = P.z + (Z1 - P.z) * a, k = g.wave.lineAt(X, Z), pr = g.wave.project(X, Y, Z, -4, 27, null, k); if (pr.side < 0 && pr.dist > 0.06 && Y < g.wave.under(X, Z).y) hid = 1; } if (hid) { M.hid += 3; W.push(['HID', tag()]); } } }
    const k = g.wave.lineAt(P.x, P.z), pr = g.wave.project(P.x, P.y, P.z, -4, 27, null, k), cl = pr.side < 0 && P.y < g.wave.under(P.x, P.z).y ? -pr.dist : pr.dist; M.clr.push(cl); if (i < 12) M.clr.length = 0; else if (cl < 0.3) W.push(['WET', tag() + ' ' + f(cl)]); M.land = Math.min(M.land, g.world.shore(P.x, P.z).d);
    const el = Math.asin(D.y), half = c.fov * Math.PI / 360; M.sky.push((1 + Math.tan(el) / Math.tan(half)) / 2);
    if (pp) { const vel = P.clone().sub(pp).multiplyScalar(60), rv = v.set(r.p.x, r.p.y, r.p.z).sub(rp).multiplyScalar(60).clone(), om = D.angleTo(pd) * 60 * 57.3; if (pv && i > 12) { const acc = vel.clone().sub(pv).length() * 60, tA = Math.abs(om - pw) * 60; M.acc.push(acc); M.turn.push(om); M.turnA.push(tA); if (acc > 60) W.push(['ACC', tag() + ' ' + f(acc, 0)]); if (tA > 350) W.push(['ANG', tag() + ' ' + f(tA, 0)]); if (om > 130) W.push(['SPIN', tag() + ' ' + f(om, 0)]); } pv = vel; pw = om; }
    pp = P.clone(); rp = new THREE.Vector3(r.p.x, r.p.y, r.p.z); pd = D.clone(); onFrame?.(t, g, { cx, cy, full, dist, cl });
    if (trace && i % trace === 0) console.log(tag(), `v${f(r.speed, 1)} steer${f(g.controls.steer, 1)} with${f(g.dir.with)} pk${f(r.pocket)} cm${f(r._commit)} m${g.cam.m} | size ${f(full)} dist ${f(dist, 1)} at ${f(cx)} ${f(cy)} lens y${f(P.y, 1)} clr ${f(cl, 1)} yaw ${f(Math.atan2(D.z, D.x) * 57.3, 0)} pitch ${f(el * 57.3, 0)} fov ${f(c.fov, 0)}`);
  }
  M.W = W; return M;
}
if (process.argv[1]?.endsWith('lens.mjs')) {
  const a = process.argv[2], names = !a || a === 'all' || a[0] === '-' ? Object.keys(CASES) : a.split(',');
  for (const n of names) { const M = run(n, { seed: arg('seed', 7), aspect: arg('aspect', 16 / 9), view: arg('view', 1), reduced: has('reduced'), trace: has('trace') ? arg('trace', 9) || 9 : 0 });
    console.log(`${n.padEnd(8)} size ${b(M.size)} air ${M.sizeAir.length > 5 ? b(M.sizeAir) : '-'} | x ${b(M.x)} y ${b(M.y)} | out ${f(100 * M.out / M.n, 1)}% hid ${f(100 * M.hid / M.n, 1)}% clear ${f(Math.min(...M.clr))}/${f(q(M.clr, 0.01))}${M.land < 60 ? ' land ' + f(M.land, 1) : ''} | acc ${f(q(M.acc, 0.5), 0)}/${f(q(M.acc, 0.99), 0)}/${f(Math.max(...M.acc), 0)} | turn ${f(q(M.turn, 0.5), 0)}/${f(q(M.turn, 0.99), 0)}/${f(Math.max(...M.turn), 0)} by ${f(q(M.turnA, 0.99), 0)}/${f(Math.max(...M.turnA), 0)} | sky ${b(M.sky)}`);
    if (has('worst')) { let last = ''; M.W.filter((w) => { const k = w[0] + w[1].split(' ')[0].slice(0, -1); const ok = k !== last; last = k; return ok; }).slice(0, 14).forEach((w) => console.log('    ', w[0], w[1])); } }
}
