// Headless copy of Game.tick (main.js): same input smoothing, slow motion and
// sub-stepping, plus the real camera and flow. Used by humans.mjs and cam.mjs.
import * as THREE from 'three';
import { damp, smooth, rng, lerp } from '../../src/mathx.js';
import { Bus } from '../../src/bus.js'; import { Wave, U } from '../../src/wave.js'; import { World } from '../../src/world.js'; import { Rider } from '../../src/rider.js';
import { Director } from '../../src/director.js'; import { Autopilot } from '../../src/autopilot.js'; import { Flow } from '../../src/flow.js'; import { Cam } from '../../src/camera.js';
export function makeGame(seed = 7, { aspect = 16 / 9, mode = 'play', titleFor = 0, reduced = false } = {}) {
  const g = { bus: new Bus(), mode: 'title', reduced, slow: 0, time: 0, raw: { s: 0, hold: false, pitch: 0 }, controls: { steer: 0, hold: false, pitch: 0 }, input: { steer: 0 }, quality: { high: true } };
  g.camera = new THREE.PerspectiveCamera(60, aspect, 0.08, 2000);
  g.wave = new Wave(); g.world = g.wave.world = new World(g.wave, g.bus, seed); g.dir = new Director(g.wave, g.bus, seed); g.dir.frame(aspect); g.rider = new Rider(g.wave, g.bus); g.auto = new Autopilot(seed * 13 + 1); g.rider.reset(0, U.HIGH); g.world.update(0, g.rider);
  g.cam = new Cam(g); g.flow = new Flow(g); g.useAuto = false;
  g.start = () => { g.mode = 'play'; g.bus.emit('start', {}); };
  g.tick = (dt, raw = g.raw) => {
    g.time += dt; const a = g.auto.update(dt, g.rider, g.dir), c = g.controls, i = g.input; const r = g.rider;
    i.steer = damp(i.steer, raw.s, 13, dt); if (Math.abs(i.steer) < 0.004) i.steer = 0;
    if (g.useAuto || g.mode === 'title') { c.steer = a.steer; c.hold = a.hold; c.pitch = a.pitch; } else { c.steer = i.steer; c.hold = raw.hold; c.pitch = raw.pitch || 0; }
    const apex = r.mode === 'air' && r.airEta > 0.35 && r.airT > 0.2 && r.airPeak > 2.2 ? smooth(3.2, 0.4, Math.abs(r.vel.y)) : 0; g.slow = damp(g.slow, reduced ? 0 : apex * 0.42, 6, dt);
    const wdt = dt * (1 - g.slow); g.wdt = wdt; const n = Math.max(1, Math.ceil(wdt / (1 / 110))), h = wdt / n;
    for (let k = 0; k < n; k++) { g.dir.step(h, r); r.step(h, c); g.onStep?.(h); }
    g.world.update(wdt, r); g.flow.update(wdt); if (g.lens !== false) g.cam.update(dt);
  };
  if (titleFor) for (let i = 0; i < titleFor * 60; i++) g.tick(1 / 60);
  if (mode === 'play') g.start();
  return g;
}

// ------------------------------------------------------------------ people
// Every player sees the rider about 0.2 s late, like a person does, and only
// ever presses keys. `see` is the delayed view.
const delayed = (sec) => { const q = []; return (t, r) => { q.push({ t, mode: r.mode, u: r.u, d: r.d, th: r.th, side: r.side, vb: r.vb, speed: r.speed, airT: r.airT, airEta: r.airEta, tube: r.tube, inTube: r.inTube, vy: r.vel.y }); while (q.length > 2 && q[1].t <= t - sec) q.shift(); return q[0]; }; };
export const PEOPLE = {
  beginner: (rnd) => { let s = 0, hold = false, next = 0; return (t) => { if (t > next) { const k = rnd(); s = k < 0.38 ? 1 : k < 0.7 ? -1 : 0; hold = rnd() < 0.12; next = t + 0.12 + rnd() * rnd() * 1.6; } return { s, hold }; }; },
  onlyRight: () => () => ({ s: 1, hold: false }),
  onlyLeft: () => () => ({ s: -1, hold: false }),
  onlyHold: () => () => ({ s: 0, hold: true }),
  rightAndHold: () => () => ({ s: 1, hold: true }),
  masher: (rnd) => { let s = 0, hold = false, a = 0, b = 0; return (t) => { if (t > a) { s = [-1, 0, 1][Math.floor(rnd() * 3)]; a = t + 0.06 + rnd() * 0.16; } if (t > b) { hold = !hold; b = t + 0.05 + rnd() * 0.14; } return { s, hold }; }; },
  nothing: () => () => ({ s: 0, hold: false }),
  metronome: () => (t) => ({ s: Math.floor(t) % 2 ? -1 : 1, hold: false }),
  slowmetro: () => (t) => ({ s: Math.floor(t / 1.8) % 2 ? -1 : 1, hold: false }),
  // sits in the tube: deep stall, then pumps for daylight
  tubehound: () => (t, r) => r.inTube ? (r.tubeT < 3.5 ? { s: 0, hold: true } : { s: Math.sin(t * 5) > 0 ? 0.6 : -0.6, hold: (t * 1.7) % 1 < 0.6 }) : { s: 0, hold: false },
  // spins every air until the water arrives, whatever its size
  greedy: (rnd) => { const L = PEOPLE.expert(rnd); let re = 0; return (t, r, dir) => { const o = L(t, r, dir); if (r.mode === 'air') { if (r.airT < 0.1) return { s: 0, hold: false }; return { s: 1, hold: true }; } return o; }; },
  flipper: (rnd) => { const L = PEOPLE.expert(rnd); return (t, r, dir) => { const o = L(t, r, dir); return r.mode === 'air' ? { s: 0, hold: false, pitch: r.airT > 0.1 ? 1 : 0 } : o; }; },
  // knows: hold on the way down, let go at the bottom, steer up, hold+release at the lip
  learner: (rnd) => { const see = delayed(0.23); let ph = 'down', slop = 0; return (t, r) => { const v = see(t, r); if (v.mode === 'air') { ph = 'down'; slop = (rnd() - 0.5) * 0.9; return { s: v.airT > 0.2 && v.airEta > 0.7 ? 1 : 0, hold: false }; } if (v.tube > 0.4) return { s: 0, hold: false }; if (ph === 'down') { if (v.u < U.LOW + 0.5 + slop) { ph = 'up'; slop = (rnd() - 0.5) * 0.9; } return { s: -v.side, hold: true }; } if (v.u > U.HIGH + 1.0 && v.th < 0.25) ph = 'down'; return { s: v.side, hold: (v.u < U.LOW + 0.5 && v.th < -0.5) || (v.u > U.MID && v.u < U.HIGH + 0.9 + slop) }; }; },
  // reads the wave early, times everything, adds a spin and a grab
  expert: (rnd) => { const see = delayed(0.13); let ph = 'down', plan = 0, dirS = 1; return (t, r, dir) => { const v = see(t, r); const lead = v.u + v.vb * 0.13 / 0.95;
    if (v.mode === 'air') { ph = 'down'; if (v.airT < 0.06) { dirS = rnd() < 0.5 ? -1 : 1; plan = rnd(); } const go = v.airT > 0.1 && v.airEta > 0.55; return { s: go ? dirS : 0, hold: v.airT > 0.3 && v.airEta > 0.45 }; }
    if (v.tube > 0.3) return { s: 0, hold: v.d > -5 };
    if (ph === 'down') { if (lead < U.LOW + 0.35) { ph = 'up'; plan = rnd(); } return { s: -v.side, hold: true }; }
    if (ph === 'up') { if (plan < 0.25 && lead > U.HIGH + 0.4) { ph = 'cut'; plan = t; } return { s: v.side, hold: (v.u < U.MID + 0.5 && v.th < -0.3 && v.vb < 0) || (plan >= 0.25 && lead > U.MID && lead < U.LIP - 0.3) }; }
    if (t - plan > 0.5) ph = 'down'; return { s: -v.side, hold: false }; }; },
};

// ------------------------------------------------------------- hands at sea
// Somebody who wants to go that way: `want(t, view)` gives a heading in the
// (x, z) plane (0 = +x, PI/2 = out to sea) or null for hands off. Three kinds of
// hands carry it out, each late and each wrong in its own way.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const HANDS = {
  // on or off, noticed 0.2 s late, held a little too long
  keys: (rnd) => { const see = sight(0.2); let s = 0, till = 0; return (t, r, want) => { const v = see(t, r); if (t < till) return s; const h = want(t, v, r); if (h === null) return (s = 0); const e = wrap(h - v.head); if (Math.abs(e) < (s ? 0.3 : 0.42)) return (s = 0); const n = e > 0 ? 1 : -1; if (n !== s) { s = n; till = t + 0.08 + 0.22 * rnd(); } return s; }; },
  // smooth, but it drifts and swings through
  mouse: (rnd) => { const see = sight(0.17); let s = 0, off = 0; return (t, r, want) => { const v = see(t, r), h = want(t, v, r); off += (rnd() - 0.5) * 0.05 - off * 0.02; const to = h === null ? off : Math.max(-1, Math.min(1, wrap(h - v.head) * 1.9 + off)); s += (to - s) * 0.13; return Math.abs(s) < 0.05 ? 0 : s; }; },
  // a thumb: slow to let go, big moves
  thumb: (rnd) => { const see = sight(0.24); let s = 0, next = 0, to = 0; return (t, r, want) => { const v = see(t, r); if (t > next) { next = t + 0.12 + 0.2 * rnd(); const h = want(t, v, r); to = h === null ? 0 : Math.max(-1, Math.min(1, wrap(h - v.head) * 2.6 * (0.8 + 0.4 * rnd()))); if (Math.abs(to) < 0.15) to = 0; } s += (to - s) * 0.22; return s; }; },
};
const sight = (sec) => { const q = []; return (t, r) => { q.push({ t, head: Math.atan2(r.vel.z, r.vel.x), mode: r.mode, u: r.u, th: r.th, side: r.side, d: r.d, pocket: r.pocket, vy: r.vel.y, H: r.s.H, eta: r.airEta, airT: r.airT, tube: r.tube, x: r.x, z: r.p.z }); while (q.length > 2 && q[1].t <= t - sec) q.shift(); return q[0]; }; };
export { U, rng, lerp, wrap };
