// LIFE. The creatures and boats that make the sea feel inhabited.
// ---------------------------------------------------------------------------
// Rewards for staying out: rare enough to feel like luck, a little more often
// as flow rises. Riding a wave you get company: pelicans on the lip, fish and
// dolphins in the lit face. Out in the open there are things to go to: a pod, a
// whale, a flock over a bait ball, a boat, all visible from a long way off.
//
// The frame travels with the swell: x is ground-fixed, still water (and whatever
// lies in it) streams toward +z at wave.flow. So there are three kinds of place:
//   company   goes with the rider: slots round `co`, a smoothed copy of where the
//             rider is, how fast and which way, in 2D (measured from where he
//             really goes, so a push from the water counts too). It feels like
//             company and never like something bolted to the camera
//   on a line x, u and the line number k they were born on
//   at sea    a real spot in the water or on the ground
//
// Nothing may pop. Visitors arrive under water, from behind the lens or from
// beyond the haze, and leave the same way: see _seen() and _gone().
//
//   life.trigger(kind)  begin a visit now: any key of PLAN, or 'boat' | 'flyingfish'
//   life.sight          {kind, x, z, dist} the thing out there worth steering for, or null
//   bus 'life'       {kind, p}        something begins (once per visit)
//   bus 'lifeSplash' {kind, size, p}  a body meets the water (size 0..1)
//   bus 'lifeGreet'  {kind, p}        somebody has noticed you: a wave from a boat, a whale's fin
import * as THREE from 'three';
import { ENV } from './env.js';
import { noiseTexture } from './noise.js';
import { Wave, U, P as LINE, GAP } from './wave.js';
import { clamp, sat, lerp, smooth, damp, wrapPi, noise1, TAU, v3 } from './mathx.js';
import { rnd, Instanced, Puffs, Hull, BIRD, BIRD_VS, BIRD_FS, BODY_VS, BODY_FS, DECAL_VS, DECAL_FS, birdGeometry, dolphinGeometry, whaleGeometry, flyfishGeometry, sloopGeometry, fisherGeometry, silhouettes } from './life/kit.js';

const PI = Math.PI, pick = (a, b) => (rnd() < 0.5 ? a : b), turnTo = (a, b, rate, dt) => a + wrapPi(b - a) * (1 - Math.exp(-rate * dt));

// How long between visits (s) at zero flow and at full flow, and what each needs.
// where: 'wave' counts only the time spent riding one, 'sea' only the time in the open. solo: seconds the stage is theirs.
const PLAN = {
  pelicans:    { gap: [85, 58], first: 9, day: true, solo: 12 },
  jellies:     { gap: [30, 18], first: 4, night: true, solo: 0 },
  fish:        { where: 'wave', gap: [62, 42], first: 26, solo: 9, open: true },
  turtle:      { where: 'wave', gap: [140, 105], first: 64, solo: 12, open: true },
  dolphins:    { where: 'wave', gap: [150, 92], first: 44, flow: 0.16, solo: 24, open: true },
  burst:       { where: 'wave', gap: [210, 125], first: 95, flow: 0.42, solo: 24, open: true },
  breach:      { where: 'wave', gap: [300, 220], first: 130, solo: 18, low: true },
  horizon:     { where: 'wave', gap: [90, 90], first: 2, solo: 0 },
  shearwaters: { where: 'sea', gap: [80, 62], first: 13, day: true, solo: 6 },
  skip:        { where: 'sea', gap: [52, 38], first: 24, solo: 4 },
  pod:         { where: 'sea', gap: [120, 90], first: 36, solo: 22 },
  sail:        { where: 'sea', gap: [170, 150], first: 58, solo: 6 },
  fisher:      { where: 'sea', gap: [210, 180], first: 112, solo: 6 },
  flock:       { where: 'sea', gap: [170, 130], first: 82, day: true, solo: 14 },
  whale:       { where: 'sea', gap: [240, 190], first: 140, solo: 20 },
  meadow:      { where: 'sea', gap: [75, 60], first: 48, solo: 6 },
};
// where each dolphin likes to be in the open: metres ahead of the board and to its right. Never right in front of it.
const FORM = [[6.0, -4.8], [4.0, 5.4], [10.5, 6.6], [9.0, -7.6], [1.5, -8.4]];

export class Life {
  constructor(game) {
    this.game = game; const s = game.scene, hi = game.quality.high, tN = { value: noiseTexture() };
    this.birds = new Instanced(s, birdGeometry(), hi ? 26 : 16, BIRD_VS, BIRD_FS); this.specks = new Instanced(s, birdGeometry(true), hi ? 48 : 34, BIRD_VS, BIRD_FS);   // near ones and far ones
    const body = (geo, max, L, kind, tone) => new Instanced(s, geo, max, BODY_VS, BODY_FS, { uL: { value: L }, uKind: { value: kind }, uTone: { value: new THREE.Vector4(...tone) } });
    this.dolph = body(dolphinGeometry(), 5, 1.3, 0, [0.085, 0.115, 0.15, 4.2]); this.fly = body(flyfishGeometry(), 14, 0.5, 1, [0.06, 0.16, 0.24, 5]); this.wh = body(whaleGeometry(), 2, 6.6, 2, [0.045, 0.055, 0.07, 3.6]);
    const grid = new THREE.PlaneGeometry(2, 2, 14, 4); grid.setAttribute('aW', new THREE.Float32BufferAttribute(new Float32Array(grid.attributes.position.count), 1));
    this.dec = new Instanced(s, grid, 104, DECAL_VS, DECAL_FS, { ...game.ocean.u, tS: { value: silhouettes() }, tN }, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); this.dec.mesh.renderOrder = 1;
    this.puffs = new Puffs(s, hi ? 460 : 260, game.wave.flow);
    this.s = Wave.newSample(); this.q = v3(); this.o = water(); this.t = 0; this.busy = 0; this.frame = 0; this.sight = null; this._sight = { kind: '', x: 0, z: 0, dist: 0 };
    this.co = { x: 0, z: 0, px: 0, pz: 0, rx: 11, rz: 0, mx: 11, mz: 0, vx: 11, vz: 0, h: 0, c: 1, s: 0, S: 1, out: 0, on: false };             // the company's idea of the rider. S: which way along the line. out: 0 riding a wave .. 1 at sea
    this.eye = { x: 0, z: 0, fx: 1, fz: 0, t: 1, far: 700 }; this.nx = 0; this.nz = 1; this.tx = this.tz = this.bx = this.bz = 0;   // answers of _land and _slot
    this.next = {}; for (const k in PLAN) this.next[k] = PLAN[k].first * rnd(0.85, 1.25);
    this.peli = { on: false, t: 0, lead: 0, k: 0, S: 1, n: 0, v: 13, up: 0, rel: 4.6, sea: false, b: Array.from({ length: 7 }, () => ({ x: 0, y: 0, z: 0, vy: 0, vz: 0, ph: 0, amp: 0, roll: 0, sx: 0, sz: 0, dip: 9 })) };
    this.gull = Array.from({ length: 5 }, (_, i) => ({ a: rnd(TAU), r: rnd(9, 19), h: rnd(11, 20), w: rnd(0.32, 0.5) * (i % 2 ? 1 : -1), cx: rnd(-26, 26), cz: rnd(-30, 14), ph: rnd(TAU), amp: 0, k: rnd(9) })); this.gullA = 0; this.gc = { x: 92, z: -26, on: false };
    this.pod = Array.from({ length: 5 }, (_, i) => ({ on: false, i, mode: 'swim', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, th: 0, v: 11, u: 8, dep: 1, t: 0, wait: 0, ph: rnd(TAU), arch: 0, yaw: 0, pitch: 0, roll: 0, size: 1.15, leaps: 0, ox: 0, oz: 0, a: 0, h: -1, inWater: true, drip: 0, wake: 0, top: 0, rough: 0, out: 0, w: water() })); this.pack = { kind: '', t: 0, x: 0, z: 0, vx: 0, vz: 0, k: 0, S: 1, come: 0, stay: 0, lead: 0 };
    this.shoal = { on: false, t: 0, x: 0, z: 0, u: 9.9, k: 0, S: 1, sea: false, flee: 0, a: 0, dim: 1, wide: 1, v: 0, w: water(), f: Array.from({ length: hi ? 34 : 22 }, () => ({ ox: rnd(-1, 1) * rnd(1, 5.5), ou: rnd(-1, 1) * rnd(0.2, 1), s: rnd(0.20, 0.36), ph: rnd(TAU), k: rnd(9) })) };
    this.ff = Array.from({ length: 14 }, () => ({ on: false, x: 0, y: 0, z: 0, u: 9, k: 0, vx: 0, vy: 0, vz: 0, t: 0, s: 0.5, skips: 0, wait: 0, glide: 0, out: false, w: water() })); this.ffCool = 0;
    this.turt = { on: false, x: 0, z: 0, u: 9.4, k: 0, S: 1, sea: false, ph: 0, a: 0, s: 1, w: water() }; this.jel = { on: false, t: 0, a: 0, j: Array.from({ length: hi ? 16 : 10 }, () => ({ x: 0, z: 0, u: 0, k: 0, seed: rnd(), s: 0.4, ph: rnd(TAU), t: 0, f: 1, sea: false, on: false, wait: rnd(3), w: water() })) };
    this.whale = { on: false, kind: 'calm', t: 0, x: 0, z: 0, gx: 0, gz: 0, S: 1, yaw: 0, y: -9, blow: 0, spray: 0, n: 0, q: 0, phase: 'breath', met: 0, turn: 1, left: 0, at: 7.6, size: 1.3, up: false, hit: false, calf: false, rough: 0, wy: 0, w: water() };
    this.shear = { on: false, t: 0, th: 0, side: 1, ahead: 0, off: 0, n: 0, bye: false, b: Array.from({ length: 7 }, (_, i) => ({ i, x: 0, y: 2, z: 0, th: 0, roll: 0, wy: 0, w0: 0, w1: 0, vy: 0, ph: rnd(TAU), amp: 0, lag: i * 0.42 + rnd(0.2), k: rnd(9) })) };
    this.feast = { on: false, t: 0, x: 0, z: 0, gx: 0, gz: 0, y: 0, a: 0, n: 0, met: 0, over: false, away: 0, w: water(), b: Array.from({ length: hi ? 17 : 11 }, (_, i) => ({ i, mode: 'wheel', x: 0, y: 0, z: 0, rx: 0, rz: 0, a: rnd(TAU), r: rnd(9, 24), h: rnd(15, 32), w: rnd(0.34, 0.5), t: 0, wait: 0, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, pitch: 0, fold: 0, ph: rnd(TAU), amp: 0, tx: 0, tz: 0, k: rnd(9) })) };
    const boat = (kind, geo, paint, trim, L, B) => ({ kind, hull: new Hull(s, geo, paint, trim), L, B, on: false, far: false, t: 0, x: 0, z: 0, gx: 0, gz: 0, sx: 0, sz: 0, yaw: 0, y: 0, pitch: 0, roll: 0, a: 0, size: 1, hail: 0, met: 0, dist: 999, dodge: 0, rock: rnd(9), seed: rnd(), guest: null, w: water(), g: Array.from({ length: 5 }, () => ({ a: rnd(TAU), r: rnd(3.5, 9), h: rnd(6, 11), w: rnd(0.5, 0.75), ph: rnd(TAU), amp: 0, k: rnd(9) })) });
    this.boats = [boat('sail', sloopGeometry(), [0.045, 0.075, 0.13], [0.72, 0.68, 0.60], 4.2, 1.4), boat('fisher', fisherGeometry(), [0.10, 0.30, 0.33], [0.66, 0.16, 0.07], 3.6, 1.3)];
    this.rings = Array.from({ length: 12 }, () => ({ on: false, x: 0, u: 0, k: 0, s: 1, t: 0, d: 1, seed: 0 })); this.ri = 0; this.nest = new WeakMap();
    const b = game.bus, near = (e) => { if (e.p) this._startle(e.p, e.power ?? 0.6); }; b.on('carve', near); b.on('snap', near); b.on('cutback', near);
    b.on('launch', (e) => { if (e.open && this.pack.kind === 'along') for (const d of this.pod) if (d.on && d.mode === 'swim' && d.leaps > 0) { d.wait = Math.min(d.wait, 0.04 + 0.13 * d.i); d.high = true; } });   // you fly off a swell, they all fly with you
  }
  get glow() { return smooth(0.3, 0.85, ENV.u.uBio.value); } // below that they are simply shadows
  setLite(on) { this.lite = on; }

  // begin a visit now (testing, photo mode, or the scheduler)
  trigger(kind) {
    if (!this.co.on) { this._company(0); this._lens(); } const sea = this.co.out > 0.5, same = { boat: sea ? pick('sail', 'fisher') : 'horizon', flyingfish: 'skip', whale: sea ? 'whale' : 'breach', dolphins: sea ? 'pod' : 'dolphins', fish: sea ? 'meadow' : 'fish', turtle: sea ? 'meadow' : 'turtle' }; kind = same[kind] || kind;
    const f = this['_go_' + kind]; if (!f) return false; const at = f.call(this); if (at === false) return false;
    if (PLAN[kind]) this.busy = Math.max(this.busy, PLAN[kind].solo); this.last = kind; const c = this.co, say = { skip: 'flyingfish', pod: 'dolphins', breach: 'whale', meadow: 'turtle' }[kind] || kind;
    if (kind !== 'horizon' && kind !== 'jellies') this.game.bus.emit('life', { kind: say, p: at && at.x !== undefined ? { x: at.x, y: 2, z: at.z } : { x: c.x + 14 * c.c, y: 2, z: c.z + 14 * c.s } }); return true;
  }

  // ------------------------------------------------------------- where am I?
  // Whoever keeps the rider company goes by this: his place, pace and heading with the wobble taken out.
  _company(dt) {
    const g = this.game, r = g.rider, w = g.wave, c = this.co; if (!c.on || Math.hypot(r.x - c.px, r.p.z - c.pz) > 8) { // he has been put somewhere else
      c.on = true; c.x = r.x; c.z = r.p.z; c.rx = c.mx = c.vx = r.vel.x; c.rz = c.mz = c.vz = r.vel.z; c.S = r.side; c.out = g.dir.with > 0.4 ? 0 : 1;
    } else if (dt > 0) { c.rx = damp(c.rx, (r.x - c.px) / dt, 14, dt); c.rz = damp(c.rz, (r.p.z - c.pz) / dt, 14, dt); c.mx = damp(c.mx, c.rx, 0.9, dt); c.mz = damp(c.mz, c.rz, 0.9, dt); }
    // riding a wave means going along with it. Whoever crosses one is still at sea
    c.px = r.x; c.pz = r.p.z; const wave = g.dir.with > 0.4 && Math.abs(c.mx) > Math.abs(c.mz) * 1.1; c.out = damp(c.out, wave ? 0 : 1, wave ? 1.6 : 1.1, dt); if (wave) c.S = w.dir; else if (Math.abs(c.vx) > 2) c.S = Math.sign(c.vx);
    // on a wave the ups and downs of the line you ride are nobody's business
    const o = smooth(0, 0.6, c.out), k = lerp(0.9, 1.5, o), tz = o < 1 ? lerp(w.crestZ(r.x, r.k) - 5, r.p.z, o) : r.p.z;
    c.vx = damp(c.vx, c.rx, k, dt); c.vz = damp(c.vz, c.rz * o, k, dt); c.x += (c.vx + (r.x - c.x) * 0.7) * dt; c.z += (c.vz + (tz - c.z) * 0.7) * dt;
    const v = Math.hypot(c.vx, c.vz); if (v > 3) { c.h = Math.atan2(c.vz, c.vx); c.c = c.vx / v; c.s = c.vz / v; }
  }
  _lens() {
    const cam = this.game.camera, e = cam.matrixWorld.elements, L = this.eye, l = Math.hypot(e[8], e[10]) || 1; L.x = cam.position.x; L.z = cam.position.z; L.fx = -e[8] / l; L.fz = -e[10] / l; L.t = Math.tan(cam.fov * PI / 360) * cam.aspect * 1.15 / Math.max(0.35, l); L.far = 2.06 / ENV.u.uFogDen.value;   // 93 % haze
  }
  // could the lens see something r metres across there?
  _seen(x, z, r = 2) { const L = this.eye, dx = x - L.x, dz = z - L.z, a = dx * L.fx + dz * L.fz; return a > -r && Math.abs(dx * L.fz - dz * L.fx) < a * L.t + r * 1.5; }
  _gone(x, z, r) { return Math.hypot(x - this.eye.x, z - this.eye.z) > this.eye.far || !this._seen(x, z, r); }
  // metres to the nearest land, with the way out in nx, nz. (world.shore only knows the land close to the rider.)
  _land(x, z) {
    const W = this.game.world, drift = this.game.wave.drift; let d = 1e9; for (const p of W.near) { if (p.dist > 1500) break; if (!p.land) continue; for (const q of p.rocks) { const dx = x - q.X, dz = z - q.Z - drift, l = Math.hypot(dx, dz) || 1e-6; if (l - q.r < d) { d = l - q.r; this.nx = dx / l; this.nz = dz / l; } } } return d;
  }
  // how high somebody has to fly to clear the land there. 0 over water
  _over(x, z) {
    const drift = this.game.wave.drift; let h = 0; for (const p of this.game.world.near) { if (p.dist > 1500) break; if (!p.land) continue; for (const q of p.rocks) { const l = Math.hypot(x - q.X, z - q.Z - drift); if (l < q.r + 32) h = Math.max(h, 11 + (q.h ?? p.h) * smooth(q.r + 12, q.r * 0.2, l)); } } return h;
  }
  // A spot `far` metres off such that whoever just keeps going passes `wide` metres beside it, for something that moves at (vx, vz) in this frame.
  // Null when there is land in the way.
  _ahead(far, wide, vx = 0, vz = this.game.wave.flow, room = 40) {
    const c = this.co, f = this.game.wave.flow, ux = c.vx - vx, uz = c.vz - vz, l = Math.hypot(ux, uz) || 1, T = far / Math.max(l, 3); for (let n = 0; n < 12; n++) { // further and further off to one side
      const m = n % 2 ? -wide : wide, a = ((n + 1) >> 1) * (n % 2 ? 0.22 : -0.22), ca = Math.cos(a), sa = Math.sin(a), rx = (ux * ca - uz * sa) / l, rz = (ux * sa + uz * ca) / l, x = c.x + rx * far - rz * m, z = c.z + rz * far + rx * m;
      if (this._land(x, z) > room && this._land(x + vx * T * 0.5, z + (vz - f) * T * 0.5) > room && this._land(x + vx * T, z + (vz - f) * T) > room) return { x, z, T };
    } return null;
  }
  // the top of the water at a place, and how it slopes. o remembers: {y, u, k, sx, sz, lu}
  _top(o, x, z) { return this.game.wave.under(x, z, o); }
  _tilt(o, x) { const s = this.game.wave.sample(x, o.u, this.s, o.k), dz = Math.abs(s.Pu.z) < 0.05 ? 0.05 : s.Pu.z; o.sz = clamp(s.Pu.y / dz, -1.4, 1.4); o.sx = clamp(s.Px.y - s.Px.z * o.sz, -1.4, 1.4); o.lu = s.lu; o.H = s.H; o.d = s.d; return o; }
  // Something seen through the water. On the line the rider is on it is laid on the wave itself, anywhere else on a small slanted plane.
  _mark(o, x, z, half, head, kind, ph, a, soft, glow, seed, trail) {
    if (a < 0.01) return; if (o.k === this.game.wave.k && o.u > 3 && o.u < 19.6) this.dec.add(x, o.u, half, head, kind, ph, a, soft, glow, seed, trail, o.lu, 0, 0, 0, Math.cos(head) < 0 ? -1 : 1);
    else this._markFlat(o, x, z, half, head, kind, ph, a, soft, glow, seed, trail);
  }
  // a wave nobody is riding backs off before it breaks over somebody who cannot get out of its way
  _hush(x, z) { const w = this.game.wave, k = Math.round((z + 30) / GAP), L = w.breaks.get(k); if (L) for (const b of L) if (b !== this.game.dir.own && !b.dying && b.d(x) < 70) b.dying = true; }
  _look(kind, x, z) { const r = this.game.rider, d = Math.hypot(x - r.x, z - r.p.z); if (d < 620 && d > 20 && (!this.sight || d < this._sight.dist)) { const q = this.sight = this._sight; q.kind = kind; q.x = x; q.z = z; q.dist = d; } }

  // ------------------------------------------------------------- scheduling
  _schedule(dt) {
    const g = this.game, r = g.rider, d = g.dir, c = this.co, fl = g.flow ? g.flow.level : 0, night = ENV.u.uNight.value, S = c.S, w = g.wave; this.busy -= dt; if (r.mode === 'under') return;
    // near things wait for open water: never while the tube is coming or around you
    const open = r.tube < 0.05 && (d.barrelIn === undefined || d.barrelIn > 7 || (d.barrelIn === 0 && r.d > 6)) && w.hollow(r.x + 20 * S) < 0.5 && w.hollow(r.x + 60 * S) < 0.7;
    for (const k in PLAN) {
      const p = PLAN[k]; if (p.where && (p.where === 'sea') !== (c.out > 0.75)) continue; this.next[k] -= dt; if (this.next[k] > 0) continue;
      if ((p.solo && this.busy > 0) || (p.open && !open) || (p.flow && fl < p.flow) || (p.day && night > 0.75) || (p.night && night < 0.6) || (p.low && (ENV.u.uSunDir.value.y > 0.35 || night > 0.6 || r.tube > 0.05)) || this._active(k)) continue;
      this.next[k] = this.trigger(k) ? lerp(p.gap[0], p.gap[1], fl) * rnd(0.75, 1.3) : 6; break;
    }
  }
  _active(k) {
    if (k === 'dolphins' || k === 'burst' || k === 'pod') return this.pack.kind !== ''; if (k === 'horizon') return this.boats[0].on; if (k === 'sail') return this.boats[0].on || (this.boats[1].on && this.boats[1].dist < 400); if (k === 'fisher') return this.boats[1].on || (this.boats[0].on && this.boats[0].dist < 400);
    const v = { pelicans: this.peli, fish: this.shoal, meadow: this.shoal.on ? this.shoal : this.turt, turtle: this.turt, whale: this.whale, breach: this.whale, jellies: this.jel, shearwaters: this.shear, flock: this.feast }[k]; return v ? v.on : false;
  }

  update(dt) {
    dt = clamp(dt, 0, 0.1); // a first frame can arrive with a negative or huge step
    if (dt <= 0) return; this.t += dt; this.frame++; this.puffs.uPx.value = this.game.px || 600; this.sight = null;
    this._company(dt); this._lens(); this._schedule(dt); this.birds.begin(); this.specks.begin(); this.dolph.begin(); this.fly.begin(); this.wh.begin(); this.dec.begin();
    this._whale(dt); this._feast(dt); this._pod(dt); this._shearwaters(dt); this._pelicans(dt); this._sail(this.boats[0], dt); this._sail(this.boats[1], dt); this._colonies(dt); this._gulls(dt);
    this._shoal(dt); this._flyers(dt); this._turtle(dt); this._jellies(dt); this._rings(dt);
    this.birds.end(); this.specks.end(); this.dolph.end(); this.fly.end(); this.wh.end(); this.dec.end(); this.puffs.update(dt);
  }

  // ------------------------------------------------------------------ birds
  _bird(kind, x, y, z, size, yaw, pitch, roll, ph, amp, set = 0, fold = 0) { if (size > 0.02 && this._seen(x, z, size * 2)) (size < 0.021 * Math.hypot(x - this.eye.x, z - this.eye.z) ? this.specks : this.birds).add(x, y, z, size, yaw, pitch, roll, fold, ph, amp, kind, set); }

  // pelicans, in a line, on the cushion of air along a crest
  _go_pelicans() {
    const P = this.peli, c = this.co, w = this.game.wave, r = this.game.rider; P.sea = c.out > 0.5; P.t = 0; P.up = 0; P.rel = 4.6; P.n = 5 + Math.floor(rnd(3)); P.k = r.k; P.S = c.S;
    if (P.sea) { // out here they come down one of the swells in front of you, across your way
      const up = Math.abs(c.s) > 0.45 ? Math.sign(c.s) : c.s > 0 ? 1 : -1, zc = w.crestZ(r.x, r.k); P.k = r.k + (up > 0 ? (zc > r.p.z + 22 ? 0 : 1) : zc < r.p.z - 22 ? 0 : -1); P.v = rnd(12.5, 14); P.S = Math.abs(c.c) > 0.6 ? c.S : pick(1, -1);
      let x = r.x - P.S * 90; if (this._seen(x, w.crestZ(x, P.k), 12)) x = r.x - P.S * rnd(230, 260); P.lead = x; if (this._land(x, w.crestZ(x, P.k)) < 60 || this._land(r.x, w.crestZ(r.x, P.k)) < 40) return false;
    } else { P.lead = c.x - 9 * P.S; const z = w.crestZ(P.lead, P.k); while (Math.abs(P.lead - c.x) < 90 && this._seen(P.lead, z, 5)) P.lead -= 9 * P.S; if (this._seen(P.lead, z, 5)) return false; }
    P.on = true; for (let i = 0; i < 7; i++) { const b = P.b[i]; b.sx = i * 2.15 + rnd(-0.25, 0.25); b.sz = rnd(-0.35, 0.35) + 0.22 * i; b.x = P.lead - P.S * b.sx; w.point(b.x, U.CREST, this.q, P.k); b.y = this.q.y + (P.sea ? 1.5 : 4) + i * 0.3; b.z = this.q.z + (P.sea ? 0 : 5); b.vy = b.vz = 0; b.amp = 0.2; b.ph = -i * 0.6; b.roll = 0; b.dip = rnd(3, 14); } return { x: P.lead, z: P.b[0].z };
  }
  _pelicans(dt) {
    const P = this.peli; if (!P.on) return; const w = this.game.wave, r = this.game.rider, c = this.co, S = P.S; P.t += dt; const ahead = (P.lead - c.x) * S;
    // on your wave they overtake, settle into the pocket of lift down the line, then slide off into the haze. If you turn away they simply fly on
    if (!P.sea && (r.k !== P.k || c.out > 0.6 || c.S !== S)) { P.sea = true; P.v = Math.max(12, c.vx * S + P.rel); }
    if (P.sea) P.lead += S * P.v * dt; else { P.rel = damp(P.rel, ahead < 20 ? 4.6 : P.t < 24 ? 1.5 : 7, 0.6, dt); P.lead += (c.vx + S * P.rel) * dt; }
    if (Math.abs(P.lead - r.x) > 210 && P.t > 8 && this._gone(P.lead, P.b[0].z, 14)) { P.on = false; return; } if (P.t > 90) { P.on = false; return; }
    const grow = P.sea ? smooth(0, 2, P.t) : 1, land = P.up = damp(P.up, Math.max(this._over(P.lead + S * 8, P.b[0].z), this._over(P.lead + S * 45, P.b[0].z)), 1.1, dt);   // an island in the way: up and over
    const L = this.eye, x0 = Math.min(L.x, r.p.x), x1 = Math.max(L.x, r.p.x), z0 = Math.min(L.z, r.p.z), z1 = Math.max(L.z, r.p.z);   // they pass over the surfer, however high he flies, and over the space between him and the lens
    const flies = r.mode === 'air' || (Math.abs(r.vb) > 2.5 && r.u > U.HIGH && r.u < 21), over = r.p.y + 2.2 + 0.4 * Math.max(0, r.vel.y);
    for (let i = 0; i < P.n; i++) {
      const b = P.b[i], oy = b.y; b.x = P.lead - S * b.sx; w.point(b.x, U.CREST, this.q, P.k); const n = noise1(P.t * 0.31 + i * 0.35 + 5), gap = Math.hypot(Math.max(x0 - b.x, b.x - x1, 0), Math.max(z0 - b.z, b.z - z1, 0)), clearR = flies ? smooth(13, 4, gap) : smooth(6, 1.5, gap) * 0.6, quick = 1 + 2.4 * clearR;
      const ty = this.q.y + 1.15 + 0.42 * n + clamp(over - this.q.y - 1.15, 3.2, 8) * clearR + 0.05 * i + land, tz = this.q.z - 1.5 + b.sz + 0.5 * noise1(P.t * 0.23 + i * 0.3) + 4.4 * clearR; /* over the shoulder of the face, where the lift is: in front of the spindrift, clear of the lip line from below */ const oz = b.vz;
      b.vy += ((ty - b.y) * 3.0 * quick * quick - b.vy * 2.9 * quick) * dt; b.vz += ((tz - b.z) * 2.6 - b.vz * 2.9) * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      // the leader takes a few slow strokes and the stroke travels down the line, bird by bird
      const cyc = (P.t - i * 0.34 + 1.5) % 7.4, beat = smooth(0, 0.3, cyc) * smooth(2.3, 1.6, cyc); b.amp = damp(b.amp, Math.max(beat * 0.85, sat(b.vy * 0.45)), 5, dt); b.ph += dt * (5.6 + b.amp) * (b.amp > 0.05 ? 1 : 0.2);
      b.dip -= dt; if (b.dip < -1.9) b.dip = rnd(7, 18); const dip = b.dip < 0 ? Math.sin(-b.dip / 1.9 * PI) : 0; b.roll = damp(b.roll, S * clamp((b.vz - oz) / Math.max(dt, 1e-3) * 0.05 + b.vz * 0.12, -0.5, 0.5) + dip * 0.62 * (i % 2 ? 1 : -1), 4, dt);
      this._bird(BIRD.pelican, b.x, b.y - dip * 0.12, b.z, 1.28 * grow, Math.atan2(b.vz - 1.6, S * 11), clamp((b.y - oy) / dt * 0.06, -0.3, 0.3), b.roll, b.ph, b.amp, 0.02);
    }
  }
  // a few gulls in the sky ahead. The flock has its own mind and its own pace: it drifts to where you are going, it is not hung from the lens
  _gulls(dt) {
    const want = 1 - smooth(0.35, 0.8, ENV.u.uNight.value); this.gullA = damp(this.gullA, want, 0.5, dt); if (this.gullA < 0.02) return; const c = this.co, G = this.gc, o = smooth(0.2, 0.8, c.out);
    const tx = c.x + lerp(c.S * 92, c.c * 96 + c.s * 18, o), tz = lerp(this.game.wave.crestZ(c.x, this.game.rider.k) - 26, c.z + c.s * 96 - c.c * 18, o); let dx = tx - G.x, dz = tz - G.z; const d = Math.hypot(dx, dz);
    if (!G.on || (d > 170 && this._gone(G.x, G.z, 30) && this._gone(tx, tz, 30)) || d > 600) { G.on = true; G.x = tx; G.z = tz; } else { const v = Math.min(d * 0.5, 19) * dt / (d || 1); G.x += c.vx * dt * smooth(150, 60, d) + dx * v; G.z += c.vz * o * dt * smooth(150, 60, d) + dz * v; }
    for (const b of this.gull) this._circle(b, dt, G.x + b.cx, G.z + b.cz, b.r, b.h, 1.45 * this.gullA, BIRD.gull, 1.4);
  }
  // one bird on its own wobbly round
  _circle(b, dt, cx, cz, R0, h, size, kind, wide = 1) {
    b.a += b.w * dt; const n = noise1(this.t * 0.11 + b.k * 7), R = R0 * (1 + 0.25 * n), x = cx + Math.cos(b.a) * R * wide, z = cz + Math.sin(b.a) * R, y = h + 0.13 * R0 * (noise1(this.t * 0.17 + b.k) + 0.6 * Math.sin(b.a * 2)), frig = kind === BIRD.frigate;
    b.amp = damp(b.amp, noise1(this.t * 0.4 + b.k * 3) > (frig ? 0.72 : 0.25) ? 0.75 : 0.03, 3, dt); b.ph += dt * (frig ? 4.6 : 8.5); this._bird(kind, x, y, z, size, Math.atan2(Math.cos(b.a) * b.w, -Math.sin(b.a) * wide * b.w), 0.02, -Math.sign(b.w) * 0.38, b.ph, b.amp, 0);
  }
  // Every piece of land has its birds: gulls along the shore on your side of it and round the top, frigate birds high above the islands.
  // From far off they are how you find it.
  _nest(p) {
    const isle = p.kind === 'island', tall = p.h > 30, N = { a: 0, th: rnd(TAU), birds: [] }; for (let i = 0; i < (isle ? 10 : 7); i++) {
      const f = isle && i < 3, shore = !f && tall && isle && i < 8; N.birds.push({ f, shore, a: rnd(TAU), r: f ? rnd(26, 60) : shore ? rnd(9, 16) : rnd(12, 24) + p.r * rnd(0.12, 0.3), h: f ? p.h + (tall ? rnd(6, 34) : rnd(26, 52)) : shore ? rnd(13, 25) : p.h + rnd(5, 17), w: (f ? rnd(0.13, 0.2) : rnd(0.28, 0.46)) * pick(1, -1), cx: shore ? rnd(-0.55, 0.55) : rnd(-0.3, 0.3) * p.r, cz: shore ? rnd(12, 30) : rnd(-0.3, 0.3) * p.r, ph: rnd(TAU), amp: 0, k: rnd(9) });
    } this.nest.set(p, N); return N;
  }
  _colonies(dt) {
    if (this.gullA < 0.02) return; let n = 0; const drift = this.game.wave.drift, r = this.game.rider;
    for (const p of this.game.world.near) {
      if (p.dist > 1000 || n > 3) break; if (!p.land) continue; n++; const N = this.nest.get(p) || this._nest(p), Z = p.Z + drift, dx = r.x - p.X, dz = r.p.z - Z; N.a = damp(N.a, n < 3 ? 1 : 0, 0.7, dt); if (N.a < 0.02) continue;
      // come close and they come over to have a look at you
      const near = smooth(p.r + 130, p.r + 30, p.dist) * 0.35, a = this.gullA * N.a * smooth(900, 760, p.dist) * (1 + 0.9 * smooth(150, 450, p.dist)); N.th = turnTo(N.th, Math.atan2(dz, dx), 0.25, dt);
      for (const b of N.birds) { const q = N.th + b.cx, R = p.r + b.cz; this._circle(b, dt, b.shore ? p.X + Math.cos(q) * R : p.X + b.cx + (b.f ? 0 : dx * near), b.shore ? Z + Math.sin(q) * R : Z + b.cz + (b.f ? 0 : dz * near), b.r, b.h, a * (b.f ? 2.1 : 1.5), b.f ? BIRD.frigate : BIRD.gull); }
    }
  }
  // Shearwaters: hardly a wing beat, one long arc after another, belly to the swell and wing tip to the water
  _go_shearwaters() {
    const G = this.shear, c = this.co; G.t = 0; G.th = c.h; G.side = pick(1, -1); G.ahead = -34; G.off = G.side * 24; G.n = 5 + Math.floor(rnd(3)); G.bye = false; const x = c.x - c.c * 34 - c.s * G.off, z = c.z - c.s * 34 + c.c * G.off; if (this._land(x, z) < 50) return false;
    G.on = true; for (const b of G.b) { b.x = x - c.c * b.i * 5 + rnd(-3, 3); b.z = z - c.s * b.i * 5 + rnd(-3, 3); b.th = G.th; b.y = rnd(2, 5); b.roll = 0; b.vy = 0; b.w0 = b.w1 = 0; } return { x, z };
  }
  _shearwaters(dt) {
    const G = this.shear; if (!G.on) return; const c = this.co, w = this.game.wave; G.t += dt; if (G.t > 26 && !G.bye) { G.bye = true; G.t = 26; G.th += G.side * rnd(0.9, 1.4); }
    // from behind, past you, a while weaving in front, then away over the edge of the world. Their course follows yours slowly, like that of someone curious
    if (!G.bye) G.th = turnTo(G.th, c.h, 0.5, dt); G.ahead = damp(G.ahead, G.bye ? 400 : 34, G.bye ? 0.1 : 0.16, dt); G.off = damp(G.off, G.bye ? G.side * 40 : G.ahead > 12 ? 0 : G.side * 24, 0.3, dt); const ct = Math.cos(G.th), st = Math.sin(G.th); let left = 0;
    for (let i = 0; i < G.n; i++) {
      const b = G.b[i], f = (this.t - b.lag) * 0.80, A = 0.95, th = G.th + A * Math.sin(f), turn = A * 0.80 * Math.cos(f), base = Math.max(9, Math.hypot(c.vx, c.vz)), v = (G.bye ? 17 : base) / 0.79;
      // where this bird would like the middle of its arcs to be
      const along = G.ahead - i * 3.2, tx = c.x + ct * along - st * (G.off + 1.4 * i), tz = c.z + st * along + ct * (G.off + 1.4 * i), ex = clamp((tx - b.x) * 0.22, -4.5, 4.5), ez = clamp((tz - b.z) * 0.22, -4.5, 4.5);
      const land = this._land(b.x, b.z), k = G.bye ? 0 : 1, px = land < 40 ? this.nx * (40 - land) * 0.5 : 0, pz = land < 40 ? this.nz * (40 - land) * 0.5 : 0, vx = Math.cos(th) * v + ex * k + px, vz = Math.sin(th) * v + ez * k + pz; b.x += vx * dt; b.z += vz * dt;
      const q = (this.frame + i) % 4; if (q === 0) b.w0 = this._top(this.o, b.x + vx * 0.08, b.z + vz * 0.08).y; else if (q === 2) b.w1 = this._top(this.o, b.x + vx * 0.6, b.z + vz * 0.6).y; b.wy = Math.max(b.w0, b.w1 - 0.3);   // they see the wall of a breaking wave coming
      // low through the middle of each arc, high where it turns back
      const up = 0.5 - 0.5 * Math.cos(2 * f + 0.5), ty = Math.max(b.wy, -0.2) + 0.42 + 4.2 * up * up + (land < 30 ? 14 : 0); b.vy = damp(b.vy, (ty - b.y) * 4, 8, dt); b.y = Math.max(b.y + b.vy * dt, b.w0 + 0.25); b.roll = damp(b.roll, clamp(Math.atan(v * turn / 9.8) * 1.25, -1.25, 1.25), 5, dt);
      const flap = noise1(this.t * 0.5 + b.k * 5) > 0.55 && Math.abs(turn) < 0.35; b.amp = damp(b.amp, flap ? 0.6 : 0.02, 4, dt); b.ph += dt * 13; const far = Math.hypot(b.x - c.x, b.z - c.z); if (far < 460 || this._seen(b.x, b.z)) left++;
      this._bird(BIRD.shearwater, b.x, b.y, b.z, 1.12 * smooth(0, 1.2, G.t) * smooth(54, 44, G.t) * smooth(560, 430, far), Math.atan2(vz, vx), clamp(b.vy * 0.05, -0.3, 0.35), b.roll, b.ph, b.amp, 0);
    }
    if ((G.bye && !left) || G.t > 54) G.on = false;
  }
  // A bait ball: the water boils, and a cloud of gannets falls into it one after the other. You can see it from half a kilometre away.
  _go_flock() {
    const F = this.feast, c = this.co, w = this.game.wave, out = Math.max(0, c.s); const gz = -3.2 * out, at = this._ahead(clamp(Math.hypot(c.vx, c.vz - gz - w.flow) * 24, 250, 360), rnd(16, 34), 0, w.flow + gz, 70); if (!at) return false;   // the fish run toward the land if you are heading out, so you do get there
    F.on = true; F.t = 0; F.over = false; F.x = at.x; F.z = at.z; F.gx = 0; F.gz = gz; F.met = 0; F.a = 0; F.n = this.lite ? 10 : F.b.length; for (const b of F.b) { b.mode = 'wheel'; b.wait = rnd(1.5, 13); b.a = rnd(TAU); b.fold = 0; b.rx = Math.cos(b.a) * b.r; b.rz = Math.sin(b.a) * b.r; b.x = F.x + b.rx; b.z = F.z + b.rz; b.y = b.h + 8; b.vx = b.vy = b.vz = 0; b.amp = 0; } return at;
  }
  _feast(dt) {
    const F = this.feast; if (!F.on) return; const c = this.co, r = this.game.rider, w = this.game.wave, bus = this.game.bus, dist = Math.hypot(r.x - F.x, r.p.z - F.z); F.t += dt; if (this._land(F.x, F.z) < 45) { F.gx = damp(F.gx, this.nx * 2, 0.6, dt); F.gz = damp(F.gz, this.nz * 2, 0.6, dt); } F.x += F.gx * dt; F.z += (F.gz + w.flow) * dt; this._hush(F.x, F.z);
    if (!F.over && (F.t > 100 || F.met > 13 || dist > 520)) { F.over = true; F.away = c.h + pick(1, -1) * rnd(1.3, 2.2); } F.a = damp(F.a, F.over || F.met ? 0 : 1, F.over ? 0.5 : 0.8, dt); if (!F.over) this._look('flock', F.x, F.z);
    if (F.met) F.met += dt; else if (dist < 15 && !F.over) { F.met = 0.01; this._burstOut(F.x, F.z); bus.emit('lifeGreet', { kind: 'flock', p: { x: F.x, y: 2, z: F.z } }); }   // you ride into the middle of it: fish fly, and the birds go up and round you for a while
    const o = this._top(F.w, F.x, F.z), wy = o.y, near = dist < 170;
    if (near && F.a > 0.05) { // the boil
      this._tilt(o, F.x); const n = 26 * dt * F.a; for (let k = 0; k < 3; k++) if (rnd() < n) { const a = rnd(TAU), R = 7.5 * Math.sqrt(rnd()), x = F.x + Math.cos(a) * R, z = F.z + Math.sin(a) * R, y = wy + o.sz * (z - F.z); this.puffs.add(x, y, z, rnd(-1, 1), rnd(1.2, 3.4), w.flow + rnd(-1, 1), rnd(0.05, 0.11), rnd(0.35, 0.7)); if (rnd() < 0.22) this.puffs.add(x, y + 0.1, z, 0, rnd(0.6, 1.6), w.flow, rnd(0.4, 0.9), rnd(0.5, 0.9), 1); }
      if (rnd() < dt * 2.2) { const a = rnd(TAU), R = rnd(1, 7); this._ring(F.x + Math.cos(a) * R, F.z + Math.sin(a) * R, rnd(0.9, 1.7), 1.6); }
      if (dist < 90) for (let i = 0; i < 22; i++) { const a = i * 2.4 + this.t * (0.9 + 0.05 * (i % 5)), R = 1.5 + 5.2 * Math.sqrt((i * 0.618) % 1), x = F.x + Math.cos(a) * R, z = F.z + Math.sin(a) * R; o.y = wy + o.sz * (z - F.z) + o.sx * (x - F.x); this._markFlat(o, x, z, 0.26, a + PI / 2, 1, this.t * 16 + i, F.a * 0.6 * smooth(90, 50, dist), 0.1, this.glow * 0.7, i * 0.37, this.glow > 0.05 ? 1.4 : 0); }
    }
    // the middle of the wheel: over the fish, and for a while over you
    const al = F.met && !F.over ? smooth(0, 5, F.met) : 0, cx = lerp(F.x, c.x + c.c * 18, al), cz = lerp(F.z, c.z + c.s * 18, al); let left = 0;
    for (let i = 0; i < F.n; i++) {
      const b = F.b[i], x0 = b.x, z0 = b.z; b.wait -= dt; b.t += dt;
      if (b.mode === 'wheel') {
        if (F.over) { b.vx = damp(b.vx, Math.cos(F.away + b.k * 0.05) * 13, 0.5, dt); b.vz = damp(b.vz, w.flow * 0.5 + Math.sin(F.away + b.k * 0.05) * 13, 0.5, dt); b.x += b.vx * dt; b.z += b.vz * dt; b.vy = damp(b.vy, clamp((16 + b.h - b.y) * 0.3, -2, 2.5), 1, dt); b.y += b.vy * dt; b.roll = damp(b.roll, 0, 1, dt); }   // it is over: one after the other they lose interest
        else { b.a += b.w * dt; const R = b.r * (1 + 0.2 * noise1(this.t * 0.13 + b.k * 5)); b.rx = damp(b.rx, Math.cos(b.a) * R, 1.1, dt); b.rz = damp(b.rz, Math.sin(b.a) * R, 1.1, dt); b.x = cx + b.rx; b.z = cz + b.rz; b.vx = (b.x - x0) / dt; b.vz = (b.z - z0) / dt; b.vy = damp(b.vy, clamp((Math.max(wy, 0) + b.h + (F.met ? 3 : 0) + 2 * Math.sin(this.t * 0.5 + b.k) - b.y) * 0.8, -4, 4.2), 2, dt); b.y += b.vy * dt; b.roll = damp(b.roll, 0.42, 2, dt); }
        b.fold = damp(b.fold, 0, 5, dt); b.yaw = turnTo(b.yaw, Math.atan2(b.vz - w.flow, b.vx), 6, dt); b.pitch = damp(b.pitch, 0.02, 4, dt); b.amp = damp(b.amp, b.y < b.h * 0.8 ? 0.8 : noise1(this.t * 0.45 + b.k * 3) > 0.15 ? 0.6 : 0.04, 4, dt); b.ph += dt * 8;
        if (!F.met && !F.over && b.wait <= 0 && b.y > b.h * 0.8) { b.mode = 'dive'; b.t = 0; const a = rnd(TAU), q = 5.5 * Math.sqrt(rnd()); b.tx = Math.cos(a) * q; b.tz = Math.sin(a) * q; b.vy = 1.2; }
      } else { // carried along with the water
        b.x += F.gx * dt; b.z += (F.gz + w.flow) * dt;
        if (b.mode === 'dive') { // a wing-over, wings back, straight down
          b.vy -= 13 * dt; const k = Math.min(1, dt / Math.max(0.12, (b.y - F.w.y) / Math.max(4, -b.vy))), sx = F.x + b.tx - b.x, sz = F.z + b.tz - b.z; b.x += sx * k; b.z += sz * k; b.y += b.vy * dt; b.fold = damp(b.fold, smooth(1, -4, b.vy), 7, dt); b.amp = damp(b.amp, 0, 6, dt); if (Math.hypot(sx, sz) > 0.6) b.yaw = turnTo(b.yaw, Math.atan2(sz, sx), 7, dt); b.pitch = damp(b.pitch, Math.max(-1.35, b.vy * 0.16), 7, dt); b.roll = damp(b.roll, 0, 5, dt);
          const wy = b.y < 9 ? this._top(this.o, b.x, b.z).y : F.w.y; if (b.y < wy + 0.2) { b.mode = 'under'; b.wait = rnd(0.9, 2.2); if (dist < 420) { const far = 1 + 1.8 * smooth(50, 280, dist); this.puffs.splash(b.x, wy, b.z, 0, w.flow, 0.95 * Math.sqrt(far), near ? 20 : 9); for (let k = 0; k < 4; k++) this.puffs.add(b.x, wy + 0.3, b.z, rnd(-0.5, 0.5), rnd(2.5, 6) * far, w.flow, rnd(0.4, 0.8) * far, rnd(0.6, 1.1), 1); if (near) this._ring(b.x, b.z, 0.9, 1.2); if (dist < 60) bus.emit('lifeSplash', { kind: 'plunge', size: 0.5, p: { x: b.x, y: wy, z: b.z } }); } }
        } else { // gone, up again with a fish, and laboriously back into the air
          if (b.wait > 0) { left++; continue; } b.mode = 'wheel'; b.y = this._top(this.o, b.x, b.z).y - 0.35; b.fold = 0; b.pitch = 0.25; b.vy = 1.6; b.amp = 0.9; b.rx = b.x - cx; b.rz = b.z - cz; b.a = Math.atan2(b.rz, b.rx) + 0.6; b.t = 0; b.wait = rnd(7, 15);
        }
      }
      const away = Math.hypot(b.x - r.x, b.z - r.p.z); if (!F.over || (away < 420 && (away < 60 || this._seen(b.x, b.z)))) left++; this._bird(BIRD.gannet, b.x, b.y, b.z, (1.5 + 2.6 * smooth(50, 280, away)) * smooth(0, 2.5, F.t) * (F.over ? smooth(430, 340, away) : 1), b.yaw, b.pitch, b.roll, b.ph, b.amp, 0, b.fold);
    }
    if ((F.over && !left) || F.t > 170) F.on = false;
  }

  // ---------------------------------------------------------------- dolphins
  _podBase(n, kind) { const P = this.pack; P.kind = kind; P.t = 0; P.S = this.co.S; P.k = this.game.rider.k; P.stay = rnd(26, 38); for (let i = 0; i < 5; i++) { const d = this.pod[i]; d.on = i < n; d.mode = 'swim'; d.t = 0; d.leaps = 9; d.a = 0; d.arch = 0; d.roll = 0; d.size = rnd(1.18, 1.42); d.drip = 0; d.inWater = true; d.dep = 2; d.high = false; d.v = 12; } }
  // beside your wave: a pod keeps you company in the flat, one hop after the other
  _go_dolphins() {
    const c = this.co, S = c.S, w = this.game.wave; this._podBase(3 + Math.floor(rnd(2.4)), 'along'); this.pack.stay = 999;
    for (const d of this.pod) { d.ox = 13.5 + d.i * 2.5 + rnd(-0.6, 0.6); d.oz = -9.4 - (d.i % 2) * 2.3 - rnd(0, 0.8); d.x = c.x - S * (3 + d.i * 1.7); d.z = w.crestZ(d.x, this.game.rider.k) + d.oz - 8; d.th = c.h; d.v = Math.abs(c.vx) + 6; d.wait = 1.1 + d.i * 0.30; d.leaps = 4 + (d.i % 2); d.yaw = d.th; d.pitch = 0; } return this.pod[0];
  }
  // far off, on a course of their own, showing themselves. Steer over and they join you; if you do not, they come by themselves
  _go_pod() {
    const c = this.co, P = this.pack, v = 7.5, a = c.h + pick(1, -1) * rnd(0.7, 1.4), vx = Math.cos(a) * v, vz = Math.sin(a) * v, at = this._ahead(clamp(Math.hypot(c.vx - vx, c.vz - vz) * 13, 110, 190), rnd(24, 50), vx, vz, 60); if (!at) return false;
    this._podBase(4 + (rnd() < 0.5 ? 1 : 0), 'far'); P.x = at.x; P.z = at.z; P.vx = vx; P.vz = vz; P.come = rnd(12, 18); for (const d of this.pod) { this._slot(d, P); d.x = this.tx; d.z = this.tz; d.th = d.yaw = a; d.v = v; d.wait = 0.8 + d.i * 0.42; d.oz = -9.4 - (d.i % 2) * 2.3; d.ox = 13.5 + d.i * 2.5; } return at;
  }
  // the gasp: shadows gliding inside the lit wall, then out through it
  _go_burst() { const c = this.co, S = c.S; this._podBase(3 + (rnd() < 0.6 ? 1 : 0), 'burst'); this.pack.stay = 999; for (const d of this.pod) { d.mode = 'inside'; d.ox = 8.6 - d.i * 3.5; d.oz = -9.8 - (d.i % 2) * 2.3; d.u = 7.4 + (d.i % 2) * 0.55; d.x = c.x + S * d.ox; d.wait = 3.5 + d.i * 0.36 + (d.i > 1 ? 0.16 : 0); d.leaps = 3; d.vx = c.vx; } }
  // where dolphin d wants to be, in tx, tz, and how fast that place moves, in bx, bz
  _slot(d, P) {
    const c = this.co, i = d.i, slim = smooth(0.8, 0.35, this.eye.t); if (P.kind === 'far') { const h = Math.atan2(P.vz, P.vx), f = 3.2 * ((i + 1) >> 1) * -1, s = (i % 2 ? 1 : -1) * 2.6 * ((i + 1) >> 1); this.tx = P.x + Math.cos(h) * f - Math.sin(h) * s; this.tz = P.z + Math.sin(h) * f + Math.cos(h) * s; this.bx = P.vx; this.bz = P.vz; return; }
    const o = smooth(0.25, 0.8, c.out), wx = c.x + c.S * (d.ox + 11 * slim), wz = o < 1 ? this.game.wave.crestZ(wx, this.game.rider.k) + d.oz + 0.8 * Math.sin(P.t * 0.6 + i * 2) : 0, bye = P.kind === 'bye';
    let f = FORM[i][0] + 1.4 * Math.sin(P.t * 0.33 + i * 2.1), s = FORM[i][1] + 1.0 * Math.sin(P.t * 0.41 + i * 1.3); f += 7 * slim; s *= 1 - 0.36 * slim;   /* a phone held upright sees little to the sides */ if (bye) { f += 30; s += Math.sign(s) * 34; }
    this.tx = lerp(wx + (bye ? c.S * 26 : 0), c.x + c.c * f - c.s * s, o); this.tz = lerp(wz - (bye ? 26 : 0), c.z + c.s * f + c.c * s, o); this.bx = c.vx; this.bz = c.vz * o;
  }
  _pod(dt) {
    const P = this.pack; if (!P.kind) return; const w = this.game.wave, r = this.game.rider, c = this.co, g = this.glow, bus = this.game.bus; P.t += dt; let any = false, close = 1e9;
    for (const d of this.pod) if (d.on) { any = true; close = Math.min(close, Math.hypot(d.x - r.x, d.z - r.p.z)); } if (!any) { P.kind = ''; return; }
    if (P.kind === 'far') {
      const land = this._land(P.x, P.z); if (land < 70) { P.vx += this.nx * 5 * dt; P.vz += this.nz * 5 * dt; } P.x += P.vx * dt; P.z += P.vz * dt; this._look('dolphins', P.x, P.z);
      if (close < 48 || P.t > P.come) { P.kind = 'along'; bus.emit('lifeGreet', { kind: 'dolphins', p: { x: P.x, y: 1, z: P.z } }); }
    } else if (P.kind === 'along' && P.stay > 900 && c.out > 0.7) { P.stay = rnd(16, 26); for (const d of this.pod) d.leaps = 9; }   // off the wave together: they come along
    else if (P.kind === 'along' && close < 26 && (P.stay -= dt) < 0) { P.kind = 'bye'; for (const d of this.pod) d.leaps = Math.min(d.leaps, 1); } else if (close > 170 && P.t > 8) P.kind = 'bye';
    for (const d of this.pod) {
      if (!d.on) continue; d.t += dt; d.wait -= dt; const o = d.w; let head = 0, dep = 1, show = 1, S = P.S;
      if (d.mode === 'inside') {
        if (r.k !== P.k || c.S !== S || c.out > 0.7) { d.mode = 'swim'; d.t = 0; d.wait = 2; d.dep = 1.5; d.th = c.h; d.v = Math.abs(d.vx); continue; }   // you have turned off: they drop out of the wave and follow under water
        const q = sat(1 - d.wait / 3.5), tx = c.x + S * (d.ox + 6.4 * smooth(0, 0.95, q)) + 0.5 * Math.sin(d.t * 1.7 + d.i); d.vx = damp(d.vx, c.vx + S * clamp((tx - d.x) * S * 1.6, -5, 8), 4, dt); d.x += d.vx * dt;
        const uT = lerp(7.5, 9.0, smooth(0, 0.7, q)) + (d.i % 2 ? 0.42 : -0.36) + 0.34 * Math.sin(d.t * 1.5 + d.i * 1.9) + 1.3 * smooth(0.86, 1, q), du = (uT - d.u) * 2.6; d.u += du * dt; const s = w.sample(d.x, d.u, this.s, P.k); o.u = d.u; o.k = P.k; o.lu = s.lu; head = Math.atan2(du * s.lu, S * 7); d.ph += dt * (8.5 + 5 * smooth(0.8, 1, q)); d.a = damp(d.a, 1, 1.6, dt); d.y = s.p.y; d.z = s.p.z;
        if (d.wait <= 0) { d.mode = 'leap'; d.inWater = true; d.t = 0; d.vx = c.vx + S * (1.4 + rnd(1.2)); d.vy = 5.3 + rnd(1.0); d.vz = -6.0 - rnd(1.2); d.x = s.p.x; d.y = s.p.y - s.n.y * 0.7; d.z = s.p.z - s.n.z * 0.7; d.roll = rnd(-0.25, 0.25); this._aim(d, 0, dt); this._top(o, d.x, d.z); d.h = -0.7; }
        else { this._mark(o, d.x, d.z, 1.32 * d.size, head, 0, d.ph, d.a * 0.74, lerp(0.16, 0.045, smooth(0, 0.9, d.a)), g, 0.13 * d.i + this.t * 0.02, g > 0.05 ? 1.9 : 0); continue; }
      } else if (d.mode === 'swim') {
        this._slot(d, P); const leaving = P.kind === 'bye' || (d.leaps <= 0 && P.stay > 900); if (leaving && P.kind !== 'bye') { const o2 = smooth(0.25, 0.8, c.out); this.tx += lerp(c.S * 26, c.c * 30, o2); this.tz -= lerp(26, 0, o2); }
        // a body with a heading, not a point on a spring: it swings round toward where it wants to be and swims there
        const ex = (this.tx - d.x) * 0.8, ez = (this.tz - d.z) * 0.8, el = Math.hypot(ex, ez), k = Math.min(1, 9 / (el || 1)), Dx = this.bx + ex * k, Dz = this.bz + ez * k, e = wrapPi(Math.atan2(Dz, Dx) - d.th); d.th = wrapPi(d.th + clamp(e * 3.2, -2.8, 2.8) * dt); d.v = damp(d.v, clamp(Math.hypot(Dx, Dz), 5, 28) * (Math.abs(e) > 1.4 ? 0.65 : 1), 2.4, dt);
        const rx = d.x - r.x, rz = d.z - r.p.z, rl = Math.hypot(rx, rz) || 1, qx = d.vx - c.rx, qz = d.vz - c.rz, tc = clamp(-(rx * qx + rz * qz) / (qx * qx + qz * qz + 1), 0, 1.5), miss = Math.hypot(rx + qx * tc, rz + qz * tc), near = Math.max(smooth(4.6, 2.4, rl), smooth(3.4, 2.4, miss) * smooth(1.2, 0.6, tc)); if (near > 0) { d.x += rx / rl * near * 5 * dt; d.z += rz / rl * near * 5 * dt; }   // never under your board
        const land = this._land(d.x, d.z); if (land < 14) { const p = (14 - land) * dt * 2 + Math.max(0, 4 - land); d.x += this.nx * p; d.z += this.nz * p; } const oy = d.y; d.vx = Math.cos(d.th) * d.v; d.vz = Math.sin(d.th) * d.v; d.x += d.vx * dt; d.z += d.vz * dt; this._tilt(this._top(o, d.x, d.z), d.x);
        // a wave that is breaking is passed underneath, the way they do it
        if ((this.frame + d.i) % 4 === 0) { const q = this._top(this.o, d.x + d.vx * 0.7, d.z + d.vz * 0.7); d.rough = q.y > 1.9 && this._tilt(q, d.x + d.vx * 0.7).d < 60 ? 0.35 : d.rough; } d.rough -= dt; const rough = d.rough > 0 || (o.y > 1.9 && o.d < 60) ? 1 : 0, clash = rl < 3.2 || miss < 3.6, rise = leaving || rough || clash ? 0 : smooth(0.42, 0.05, d.wait), sea = c.out > 0.5 || P.kind === 'far', climb = (o.sx * d.vx + o.sz * d.vz) / Math.max(5, d.v);
        const cruise = sea ? 0.74 + 0.30 * Math.sin(d.t * 1.7 + d.i * 1.3) : 0.95 + 0.2 * Math.sin(d.t * 2 + d.i); d.dep = damp(d.dep, rough ? 2.8 : near > 0.3 ? 1.9 : leaving ? 2.4 : lerp(cruise, 0.30, rise), rough ? 7 : leaving ? 0.9 : 3.2, dt); d.top = Math.min(o.y, d.top + 7 * dt); d.y = d.top - d.dep; d.vy = damp(d.vy, clamp((d.y - oy) / dt, -5, 5), 8, dt); d.h = d.y - o.y; dep = -d.h;
        this._aim(d, 6, dt); d.arch = damp(d.arch, 0.05, 5, dt); d.roll = damp(d.roll, clamp(-e * 0.5, -0.5, 0.5), 3, dt); d.ph += dt * (9 + 4 * rise); d.a = damp(d.a, leaving ? 0 : 1, leaving ? 0.9 : 1.8, dt);
        if (leaving && d.dep > 1.7 && d.a < 0.06) { d.on = false; continue; }
        // a fin that cuts the surface leaves a thread of white
        if (dep < 0.72 * d.size * 0.62 + 0.05 && (d.wake += dt * 26) > 1) { d.wake = 0; this.puffs.add(d.x - Math.cos(d.th) * 0.3, o.y + 0.04, d.z - Math.sin(d.th) * 0.3, d.vx * 0.25 + rnd(-0.5, 0.5), rnd(0.5, 1.2), w.flow + (d.vz - w.flow) * 0.25 + rnd(-0.5, 0.5), rnd(0.03, 0.07), rnd(0.25, 0.5)); }
        // at sea they wait for a swell to lift them and leave from its shoulder
        if (!leaving && !rough && !clash && d.wait <= 0 && (!sea || climb > 0.035 || d.wait < -0.8 || d.high) && this._landing(d)) { const up = sea ? clamp(climb * d.v, 0, 2.5) * 0.7 : 0; d.mode = 'leap'; d.t = 0; d.leaps--; d.vy = rnd(4.9, 5.6) + up + (d.high ? 0.9 : 0); d.high = false; const s = sea ? rnd(-0.5, 0.5) : 0; d.vx += sea ? -Math.sin(d.th) * s : c.S * rnd(0.5, 1.5); d.vz += sea ? Math.cos(d.th) * s : rnd(-1.0, 0.2); d.roll = rnd(-0.2, 0.2); }
      }
      if (d.mode === 'leap') { // in the air: pure ballistics, the body follows its own arc
        d.vy -= 9.6 * dt; this._veer(d, dt); d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.ph += dt * 5; d.arch = damp(d.arch, 0.60 * smooth(5.5, -2.5, d.vy) + 0.1, 6, dt); this._aim(d, 14, dt); this._tilt(this._top(o, d.x, d.z), d.x); d.h = d.y - o.y; dep = -d.h; d.a = damp(d.a, 1, 3, dt);
        // drips stream off the belly
        d.drip += dt * 34; while (d.drip > 1) { d.drip--; if (d.h > 0.2) { const k = rnd(-1.1, 1.0) * d.size; this.puffs.add(d.x + Math.cos(d.yaw) * k, d.y - 0.22 - Math.abs(k) * 0.12, d.z + Math.sin(d.yaw) * k, d.vx * 0.86, d.vy * 0.5, d.vz * 0.8, rnd(0.025, 0.06), rnd(0.35, 0.7)); } }
        if (d.vy < 0 && d.h < -0.35) { d.mode = 'swim'; d.t = 0; d.dep = -d.h; d.top = o.y; d.wait = P.kind === 'far' ? rnd(1.3, 2.4) : c.out > 0.5 ? rnd(1.6, 2.6) : rnd(1.15, 1.35); if (P.kind === 'burst') P.kind = 'along'; d.th = Math.atan2(d.vz, d.vx); d.v = Math.hypot(d.vx, d.vz); if (c.out < 0.5 && P.kind === 'along') d.ox = clamp((d.x - c.x) * c.S, 13, 24) + rnd(-1, 1); }
      }
      // meeting the surface, either way
      const inW = d.h < 0; if (inW !== d.inWater) {
        d.inWater = inW; const big = (inW ? 0.95 : 0.7) * d.size, off = Math.hypot(d.x - r.x, d.z - r.p.z), far = 1 + 0.9 * smooth(40, 150, off), q = inW ? 0.6 : -0.4; this.puffs.splash(d.x + Math.cos(d.th) * q, o.y, d.z + Math.sin(d.th) * q, d.vx, d.vz, big * far, off > 70 ? 16 : inW ? 46 : 34);
        this._foam(d.x, d.z, o, inW ? 1.1 : 0.7, inW ? 1.5 : 1.0); bus.emit('lifeSplash', { kind: 'dolphins', size: inW ? 0.6 : 0.4, p: { x: d.x, y: o.y, z: d.z } });
      }
      d.out = dep < 1.6 ? 0.5 : d.out - dt; if (d.out > 0 && this._seen(d.x, d.z, 4)) this.dolph.add(d.x, d.y, d.z, d.size, d.yaw, d.pitch, d.roll, 0, d.arch, d.ph, d.mode === 'leap' ? 0.05 : 0.10, 0);
      // what you see of them through the water
      const eye = Math.hypot(d.x - this.eye.x, d.z - this.eye.z); if (eye > 80) continue; const gv = d.vz - w.flow * 0.55 * (1 - c.out); head = Math.atan2(gv, d.vx); show = dep > 0 ? smooth(-0.1, 0.45, dep) * smooth(3.4, 1.2, dep) : 0.30 * smooth(2.6, 0, -dep); show *= smooth(80, 55, eye);
      this._mark(o, d.x, d.z, 1.32 * d.size, head, 0, d.ph, d.a * show * 0.62, lerp(0.05, 0.13, smooth(0.3, 1.6, Math.abs(dep))), g * (dep > -0.05 ? 1 : 0.2), 0.13 * d.i + this.t * 0.02, g > 0.05 ? 1.9 : 0);
    }
  }
  // an arc that would come down on you bends away while there is still time
  _veer(d, dt) {
    const r = this.game.rider, c = this.co, x = d.x - r.x, z = d.z - r.p.z, qx = d.vx - c.rx, qz = d.vz - c.rz, qq = qx * qx + qz * qz + 0.5, tc = clamp(-(x * qx + z * qz) / qq, 0, 1.3); let mx = x + qx * tc, mz = z + qz * tc, m = Math.hypot(mx, mz); if (m > 4.2) return;
    if (m < 0.3) { m = Math.sqrt(qq); mx = -qz; mz = qx; } const k = (4.2 - Math.min(m, 4.2) + 0.4) / Math.max(tc, 0.35) * Math.min(1, 7 * dt) / m; d.vx += mx * k; d.vz += mz * k;
  }
  // is there quiet water to come down in?
  _landing(d) { const x = d.x + d.vx * 1.2, z = d.z + d.vz * 1.2; if (this._land(x, z - this.game.wave.flow * 1.2) < 6) return false; const q = this._top(this.o, x, z); return q.y < 1.9 || this._tilt(q, x).d > 60; }
  // point the body along its motion through the water; beside a wave a little more broadside than strictly true, so the silhouette reads
  _aim(d, rate, dt) { const o = this.pack.kind === 'far' ? 1 : this.co.out, gz = d.vz - this.game.wave.flow * lerp(1.15, 0.30, o), gx = d.vx * lerp(0.82, 1, o), yaw = Math.atan2(gz, gx), pit = Math.atan2(d.vy, Math.hypot(gx, gz)) * 1.25; if (!rate) { d.yaw = yaw; d.pitch = pit; } else { d.yaw = turnTo(d.yaw, yaw, rate, dt); d.pitch = damp(d.pitch, pit, rate, dt); } }

  // ------------------------------------------- fish in the light of the face
  _go_fish() { const S = this.shoal, c = this.co; S.on = true; S.sea = false; S.t = 0; S.S = c.S; S.k = this.game.rider.k; S.x = c.x + c.S * 36; S.u = 9.6; S.flee = 0; S.a = 0; S.dim = 1; S.v = c.vx - c.S * 5; }
  // out at sea: over the reefs and the banks the bottom comes up, and you glide across somebody's meadow
  _go_meadow() {
    const c = this.co, w = this.game.wave, at = this._ahead(46, rnd(1.5, 4), 0, w.flow, 12); if (!at) return false; const T = this.turt, S = this.shoal; if (!S.on && rnd() < 0.55) { S.on = true; S.sea = true; S.t = 0; S.x = at.x; S.z = at.z; S.flee = 0; S.a = 0; return at; }
    if (T.on) return false; T.on = true; T.sea = true; T.x = at.x; T.z = at.z; T.a = 0; T.s = rnd(1.1, 1.35); T.k = rnd(9); T.th = c.h + pick(1, -1) * rnd(0.3, 1.2); return at;
  }
  _shoal(dt) {
    const S = this.shoal; if (!S.on) return; const w = this.game.wave, g = this.glow, c = this.co, r = this.game.rider; S.t += dt; S.flee = damp(S.flee, 0, 0.8, dt); S.wide = damp(S.wide, 1 + (S.sea ? 1.5 : 0.8) * S.flee, 4, dt); const seed = g > 0.05 ? 1.6 : 0;
    if (S.sea) {
      S.z += w.flow * dt; const dist = Math.hypot(r.x - S.x, r.p.z - S.z), past = (S.x - c.x) * c.c + (S.z - c.z) * c.s < -12; S.a = damp(S.a, past || S.t > 14 ? 0 : 1, 1.3, dt); if ((past && S.a < 0.05) || S.t > 20) { S.on = false; return; } if (dist < 5 && S.flee < 0.2) { S.flee = 1; if (this.ffCool <= 0 && rnd() < 0.5) this._burstOut(S.x, S.z); }
      const o = this._tilt(this._top(S.w, S.x, S.z), S.x), wy = o.y; S.dim = damp(S.dim, wy < 1.5 && Math.abs(o.sz) < 0.7 ? 1 : 0, 8, dt); if (S.dim < 0.03) return;   // a swell going over hides them
      for (const f of S.f) { const a = this.t * 0.35 + f.k * 9, x = S.x + (f.ox * 1.1 + 0.6 * Math.sin(a)) * S.wide, z = S.z + (f.ou * 4 + 0.7 * Math.cos(a * 1.2)) * S.wide; f.ph += dt * (12 + 16 * S.flee); o.y = wy + o.sx * (x - S.x) + o.sz * (z - S.z); this._markFlat(o, x, z, f.s * 1.3, 0.5 * Math.sin(a) + 0.8 + S.flee * f.k, 1, f.ph, S.a * S.dim * 0.66, 0.10, g * 0.8, f.k, seed); } return;
    }
    const lost = r.k !== S.k || c.S !== S.S || c.out > 0.75;   // you have turned off: they stay with their wave, and sink away
    S.v = damp(S.v, c.vx + S.S * (S.flee * 11 - 4.6), 1.5, dt); S.x += S.v * dt; const rel = (S.x - c.x) * S.S; S.a = damp(S.a, lost || rel < -9 || rel > 60 ? 0 : 1, lost ? 3 : 1.6, dt); if (rel < -16 || (lost && S.a < 0.03)) { S.on = false; return; }
    S.w.u = S.u; S.w.k = S.k; const o0 = this._tilt(S.w, S.x), mid = this.s.p, zc = mid.z, yc = mid.y, lu = o0.lu, mine = S.k === w.k; S.dim = damp(S.dim, 1 - smooth(0.35, 0.6, w.hollow(S.x, S.k)) * 0.8, 3, dt);
    for (const f of S.f) { const o = this.t * 0.7 + f.k * 9, sp = S.wide; f.ph += dt * (13 + 16 * S.flee); const x = S.x + S.S * (f.ox * sp + 0.5 * Math.sin(o)), du = 0.16 * Math.sin(o * 1.3 + f.ox) + 0.12 * Math.sin(this.t * 1.1 + f.ox * 0.7), u = S.u + f.ou * 0.95 * sp + du; if (u > 11.6 || u < 6.2) continue; const h = 0.35 * Math.cos(o * 1.3 + f.ox) + 0.1, a = S.a * S.dim * 0.80; if (mine) this.dec.add(x, u, f.s, S.S > 0 ? h : PI - h, 1, f.ph, a, 0.09, g * 0.8, f.k, seed, lu, 0, 0, 0, S.S); else { const z = zc + (u - S.u) * lu * 0.6; o0.y = yc + o0.sx * (x - S.x) + o0.sz * (z - zc); this._markFlat(o0, x, z, f.s, S.S > 0 ? h : PI - h, 1, f.ph, a, 0.09, g * 0.8, f.k, seed); } }
  }
  _markFlat(o, x, z, half, head, kind, ph, a, soft, glow, seed, trail) { a *= smooth(1.35, 0.8, Math.abs(o.sz)); /* nothing lies flat on a wall */ if (a > 0.01 && this._seen(x, z, half)) this.dec.add(x, z, half, head, kind, ph, a, soft, glow, seed, trail, o.y, 1, o.sx, o.sz, -Math.sin(head) * (x - this.eye.x) + Math.cos(head) * (z - this.eye.z) < 0 ? -1 : 1); }

  // ------------------------------------------------------------- flying fish
  _startle(p, power) {
    const S = this.shoal, c = this.co; if (this.ffCool > 0) { if (S.on && Math.hypot(S.x - p.x, S.sea ? S.z - p.z : 0) < 13) S.flee = 1; return; }
    if (S.on && !S.sea && Math.abs(S.x - p.x) < 13) { S.flee = 1; this._go_skip(S.x + 2 * S.S); } else if (power > 0.7 && (this.game.flow?.level || 0) > 0.3 && this.busy < 0 && this.game.rider.tube < 0.05 && Math.random() < 0.22) this.trigger('skip');
  }
  // a handful of them, off the face in front of you or from under the bow
  _go_skip(x0) {
    const c = this.co, w = this.game.wave, r = this.game.rider, sea = c.out > 0.5; if (this._land(c.x + c.c * 16, c.z + c.s * 16) < 26) return false; this.ffCool = 16;
    for (const f of this.ff) {
      f.on = true; f.wait = rnd(0, 0.65); f.s = rnd(0.62, 0.90); f.t = 0; f.skips = rnd() < 0.55 ? 1 : 0; f.vy = rnd(2.2, 4.2); f.glide = rnd(0.35, 0.8); f.out = false;
      if (sea) { const m = pick(1, -1), a = c.h + m * rnd(0.12, 0.6), v = Math.hypot(c.vx, c.vz) + rnd(1.5, 5), F = rnd(7, 13), s = m * rnd(1.2, 5); f.x = c.x + c.c * F - c.s * s; f.z = c.z + c.s * F + c.c * s; f.vx = Math.cos(a) * v; f.vz = Math.sin(a) * v; f.k = 1e9; }
      else { f.x = (x0 !== undefined ? clamp((x0 - c.x) * c.S, 6.5, 11) : rnd(7, 11)) * c.S + c.x + c.S * rnd(-1.5, 5); f.u = rnd(8.2, 10.4); f.k = r.k; f.vx = c.vx + c.S * rnd(1.5, 5); f.vz = rnd(-8, -4); }
    }
  }
  // the same, but out of the middle of a shoal and in every direction
  _burstOut(x, z) { this._go_skip(); for (const f of this.ff) { const a = rnd(TAU), v = rnd(6, 11), q = rnd(1, 5); f.x = x + Math.cos(a) * q; f.z = z + Math.sin(a) * q; f.vx = Math.cos(a) * v; f.vz = this.game.wave.flow + Math.sin(a) * v; f.k = 1e9; f.wait *= 0.6; } }
  _flyers(dt) {
    this.ffCool -= dt; const w = this.game.wave, c = this.co;
    for (const f of this.ff) {
      if (!f.on) continue; f.wait -= dt; if (f.wait > 0) { f.x += c.vx * dt; f.z += c.vz * c.out * dt; continue; }
      if (!f.out) { f.out = true; if (f.k < 1e9) { w.point(f.x, f.u, this.q, f.k); f.y = this.q.y; f.z = this.q.z - 0.05; } else f.y = this._top(f.w, f.x, f.z).y; f.wy = f.y; this.puffs.splash(f.x, f.y, f.z, f.vx, f.vz, 0.34, 7); }
      f.t += dt; f.wy = this._top(f.w, f.x, f.z).y; // wings catch the updraft: fast fall is bled off into a long flat glide
      const over = f.y - f.wy; f.vy += (-9.6 + clamp(-f.vy, 0, 2.2) * 3.4 + (over < 1.1 ? 3.2 * (1.1 - over) : 0) * (f.t < f.glide * 2.4 ? 1 : 0)) * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.k < 1e9) f.vz = damp(f.vz, -2.5, 0.35, dt);
      if (over < 0.02 && f.vy < 0 && f.t > 0.18) { this.puffs.splash(f.x, f.wy, f.z, f.vx, f.vz, 0.36, 9); if (f.skips > 0) { f.skips--; f.vy = rnd(1.5, 2.4); f.y = f.wy + 0.05; f.t = 0; } else { f.on = false; this.game.bus.emit('lifeSplash', { kind: 'flyingfish', size: 0.12, p: { x: f.x, y: f.wy, z: f.z } }); continue; } }
      if (f.t > 9) { f.on = false; continue; } const yaw = Math.atan2(f.vz - (f.k < 1e9 ? 4 : 1.5), f.vx * 0.9); if (this._seen(f.x, f.z)) this.fly.add(f.x, f.y, f.z, f.s, yaw, clamp(f.vy * 0.09, -0.35, 0.5) + 0.06, 0.10 * Math.sin(f.t * 7 + f.s * 40), 0, 0, f.t * 60, f.t < 0.35 ? 0.09 : 0.02, 0.34 + 0.22 * Math.sin(f.t * 46) * smooth(0.5, 0, f.t));
    }
  }
  // ------------------------------------------------------------------ turtle
  _go_turtle() { const T = this.turt, c = this.co; T.on = true; T.sea = false; T.S = c.S; T.line = this.game.rider.k; T.x = c.x + c.S * 44; T.a = 0; T.v = c.vx - c.S * 6; T.s = rnd(0.82, 0.98); T.k = rnd(9); }
  _turtle(dt) {
    const T = this.turt; if (!T.on) return; const w = this.game.wave, c = this.co, g = this.glow; T.ph += dt * 2.5;
    if (T.sea) { T.th += 0.25 * Math.sin(this.t * 0.3 + T.k) * dt; T.x += Math.cos(T.th) * 1.6 * dt; T.z += (Math.sin(T.th) * 1.6 + w.flow) * dt; const past = (T.x - c.x) * c.c + (T.z - c.z) * c.s < -12; T.a = damp(T.a, past ? 0 : 1, 1.2, dt); if (past && T.a < 0.05 || Math.hypot(T.x - c.x, T.z - c.z) > 140) { T.on = false; return; } const o = this._tilt(this._top(T.w, T.x, T.z), T.x); this._markFlat(o, T.x, T.z, T.s, T.th, 2, T.ph, T.a * 0.70, 0.07, g * 0.7, T.k, g > 0.05 ? 0.8 : 0); return; }
    const S = T.S, lost = this.game.rider.k !== T.line || c.S !== S || c.out > 0.75;
    T.v = damp(T.v, c.vx - S * 5.6, 1, dt); T.x += T.v * dt; const rel = (T.x - c.x) * S; T.a = damp(T.a, lost || rel > 52 || rel < -8 ? 0 : 1, lost ? 3 : 1.6, dt); if (rel < -14 || (lost && T.a < 0.03)) { T.on = false; return; } const o = T.w, h = 0.22 * Math.cos(this.t * 0.5 + T.k);
    o.u = 9.1 + 0.55 * Math.sin(this.t * 0.5 + T.k); o.k = T.line; this._tilt(o, T.x); o.y = this.s.p.y; this._mark(o, T.x, this.s.p.z, T.s, S > 0 ? h : PI - h, 2, T.ph, T.a * 0.72, 0.06, g * 0.7, T.k, g > 0.05 ? 0.8 : 0);
  }
  // ---------------------- jellyfish, drawn up the night face or lit under the bow
  _go_jellies() { this.jel.on = true; this.jel.t = rnd(26, 44); for (const j of this.jel.j) { j.on = false; j.wait = rnd(0, 4); } }
  _jellies(dt) {
    const J = this.jel; if (!J.on) return; J.t -= dt; J.a = damp(J.a, J.t > 0 && this.glow > 0.3 ? 1 : 0, 0.8, dt); if (J.t < -5) { J.on = false; return; } const w = this.game.wave, c = this.co, r = this.game.rider; let i = 0;
    for (const j of J.j) {
      i++; if (!j.on) { j.wait -= dt; if (j.wait > 0 || J.t < 0) continue; j.on = true; j.t = 0; j.f = 1; j.seed = rnd(); j.sea = c.out > 0.6; j.k = r.k; if (j.sea) { const F = rnd(20, 52), s = rnd(-1, 1) * (3 + F * 0.32); j.x = c.x + c.c * F - c.s * s; j.z = c.z + c.s * F + c.c * s; j.s = rnd(0.5, 1.0); j.w.y = -99; } else { j.x = c.x + c.S * rnd(14, 78); j.u = rnd(3.2, 4.4); j.s = rnd(0.30, 0.62); } }
      j.t += dt; j.ph += dt * 2.6; const tilt = 0.25 * Math.sin(j.ph * 0.3 + j.seed * 9);
      if (j.sea) { j.z += w.flow * dt; const past = (j.x - c.x) * c.c + (j.z - c.z) * c.s < -14; if ((past && j.f < 0.03) || j.t > 14) { j.on = false; j.wait = rnd(0, 1.2); continue; } if (j.w.y < -90 || (this.frame + i) % 3 === 0) this._tilt(this._top(j.w, j.x, j.z), j.x); j.f = damp(j.f, !past && j.w.y < 1.3 && Math.abs(j.w.sz) < 0.7 ? 1 : 0, past ? 3 : 9, dt); this._markFlat(j.w, j.x, j.z, j.s, tilt + j.seed * TAU, 3, j.ph, smooth(0, 1.6, j.t) * smooth(14, 12, j.t) * J.a * j.f, 0, 0.9, j.seed, 0); continue; }
      const o = j.w; o.u = j.u; o.k = j.k; this._tilt(o, j.x); o.y = this.s.p.y; const z = this.s.p.z, lu = Math.max(0.05, o.lu); j.f = damp(j.f, j.k === r.k && (j.x - c.x) * c.S > -14 ? 1 : 0, 2.5, dt); j.u += w.flow * 0.55 / lu * dt; j.x += 1.2 * c.S * dt; if (j.u > 10.6 || j.f < 0.03) { j.on = false; j.wait = rnd(0, 1.2); continue; }
      this._mark(o, j.x, z, j.s, tilt, 3, j.ph, smooth(0, 1.2, j.t) * smooth(10.6, 9.0, j.u) * J.a * j.f, 0, 0.9, j.seed, 0);
    }
  }

  // ------------------------------------------------------------------ whales
  // a breach, far down the line, while you ride
  _go_breach() { const W = this.whale, c = this.co, S = c.S; if (this._land(c.x + S * 184, c.z - 56) < 60) return false; W.on = true; W.kind = 'breach'; W.t = 0; W.S = S; W.x = c.x + S * rnd(176, 192); W.z = this.game.wave.crestZ(c.x, this.game.rider.k) - rnd(56, 66); W.gx = 3 * S; W.gz = -this.game.wave.flow; const a = -2.2 + rnd(-0.3, 0.3); W.yaw = S > 0 ? a : PI - a; W.blow = 0; W.n = 0; W.up = W.hit = false; W.size = 1.3; W.at = 7.6; return W; }
  // out at sea one lies resting: you see it breathe from a long way off
  _go_whale() {
    const W = this.whale, c = this.co, a = c.h + pick(1, -1) * rnd(0.5, 1.3), v = 2.2, f = this.game.wave.flow, gx = Math.cos(a) * v, gz = Math.sin(a) * v, at = this._ahead(clamp(Math.hypot(c.vx - gx, c.vz - gz - f) * 19, 150, 300), rnd(18, 30), gx, gz + f, 80); if (!at) return false;
    W.on = true; W.kind = 'calm'; W.t = 0; W.x = at.x; W.z = at.z; W.gx = gx; W.gz = gz; W.S = 1; W.yaw = a; W.n = 0; W.q = -0.6; W.phase = 'breath'; W.met = 0; W.calf = rnd() < 0.5; W.rough = 0; W.spray = 0; W.size = 1.25; W.y = -6; return W;
  }
  _spout(x, y, z, dt, k = 1) { k *= 1 + 0.9 * smooth(70, 260, Math.hypot(x - this.eye.x, z - this.eye.z)); const p = this.puffs, f = this.game.wave.flow; for (let i = 0; i < 3; i++) if (rnd() < dt * 26) p.add(x + rnd(-0.4, 0.4) * k, y, z + rnd(-0.4, 0.4) * k, 0.8 + rnd(-0.7, 0.7), rnd(7, 11) * k, f + rnd(-0.7, 0.7), rnd(1.0, 2.1) * k, rnd(1.6, 2.5), 1); }
  _whale(dt) {
    const W = this.whale; if (!W.on) return; const w = this.game.wave; W.t += dt; W.x += W.gx * dt; W.z += (W.gz + w.flow) * dt; if (W.kind === 'breach') this._breach(W, dt); else this._rest(W, dt);
  }
  // will the water stay low where it is going to be, that long?
  _smooth(W, T) { for (let t = 0; t <= T; t += 0.9) if (this._top(this.o, W.x + W.gx * t, W.z + (W.gz + this.game.wave.flow) * t).y > 1.7) return false; return true; }
  _rest(W, dt) {
    const w = this.game.wave, r = this.game.rider, bus = this.game.bus, o = this._tilt(this._top(W.w, W.x, W.z), W.x), dist = Math.hypot(r.x - W.x, r.p.z - W.z), k = W.size, c = Math.cos(W.yaw), n = Math.sin(W.yaw); W.wy = W.t < 0.1 ? o.y : Math.min(damp(W.wy, o.y, 2.2, dt), o.y + 0.5); W.q += dt; this._hush(W.x, W.z); if (W.phase !== 'last') this._look('whale', W.x, W.z);
    W.rough = damp(W.rough, !this._smooth(W, 1.7) || (dist < 15 && this._under(W, r)) ? 1 : 0, 3, dt); const head = (m, y, dt2, s) => this._spout(W.x + c * 3.6 * m * s, y, W.z + n * 3.6 * m * s, dt2, s);
    let y = -4, pitch = 0, roll = 0, arch = 0.05, out = 0, tail = 0;
    if (W.phase === 'breath' && !W.up && W.q > 0 && !this._smooth(W, 4.6)) W.q = 0;   // waits below until the swell has gone over
    if (!W.met && dist < 46 && W.phase === 'breath' && (W.q > 5 || (W.q >= 0 && W.q < 0.2)) && this._smooth(W, 6.4)) { W.met = 1; W.phase = 'hail'; W.q = 0; W.turn = (r.x - W.x) * -n + (r.p.z - W.z) * c > 0 ? 1 : -1; bus.emit('lifeGreet', { kind: 'whale', p: { x: W.x, y: 1, z: W.z } }); }
    if (W.phase === 'breath') { // up, a breath, and the long back rolls over and under
      const q = W.q, rise = smooth(0, 1.3, q) * smooth(5.0, 3.4, q); y = lerp(-3.9, -0.95, rise); out = rise; pitch = 0.12 * smooth(0, 0.8, q) * smooth(2.0, 1.0, q) - 0.17 * smooth(1.8, 4.2, q) * smooth(5.4, 4.4, q); arch = 0.05 + 0.16 * smooth(1.6, 3.6, q) * smooth(5.6, 4.4, q);
      if (q > 0.7 && !W.up) { W.up = true; W.n++; W.spray = 0.6; if (W.rough < 0.5) bus.emit('lifeSplash', { kind: 'spout', size: 0.35, p: { x: W.x, y: 1, z: W.z } }); }
      if (q > 6.1) { W.q = 0; W.up = false; } if (!W.up && W.q >= 0 && ((W.met ? W.n > W.left : W.n >= 7 || (W.n > 3 && dist > 330)) || W.t > 75) && (W.t > 110 || this._smooth(W, 7))) { W.phase = 'last'; W.q = 0; }
    } else if (W.phase === 'hail') { // it rolls on its side to look at you, and one long white fin goes up
      const q = W.q, up = smooth(0, 1.6, q) * smooth(6.6, 5.0, q); y = lerp(-3.4, -0.95, up); roll = -W.turn * (1.35 * up + 0.20 * Math.sin(q * 2.1) * up); out = up * 0.8; if (up > 0.5) for (let i = 0; i < 2; i++) if (rnd() < dt * 40) { const m = rnd(1.5, 4.5); this.puffs.add(W.x + c * 2.6 * k - n * W.turn * rnd(0.6), W.wy + m, W.z + n * 2.6 * k + c * W.turn * rnd(0.6), 0, 0, w.flow, rnd(0.04, 0.09), 0.7); } if (q > 6.8) { W.phase = 'breath'; W.q = -0.4; W.up = false; W.left = W.n + 1; }
    } else { // the last one: the back arches, and the fluke lifts clear and slides away
      const q = W.q, dive = smooth(1.5, 4.2, q); y = lerp(-3.9, -0.8, smooth(0, 1.2, q)) - 4.1 * dive - 1.1 * Math.max(0, q - 5.0) - 1.3 * Math.max(0, q - 6.2) ** 2; pitch = 0.10 * smooth(0, 0.8, q) * smooth(1.8, 1.0, q) - 1.12 * dive; arch = 0.05 + 0.24 * smooth(1.0, 2.4, q) * smooth(5.6, 4.0, q); out = smooth(0, 1.2, q) * smooth(3.6, 2.6, q); tail = smooth(2.8, 3.8, q) * smooth(7.4, 6.4, q);
      if (q > 0.7 && !W.up) { W.up = true; W.spray = 0.7; bus.emit('lifeSplash', { kind: 'spout', size: 0.35, p: { x: W.x, y: 1, z: W.z } }); }
      if (tail > 0) { const tx = W.x - c * 3.0 * k, tz = W.z - n * 3.0 * k; for (let i = 0; i < 4; i++) if (rnd() < dt * 30 * tail) this.puffs.add(tx + rnd(-2, 2) * n * k - c * rnd(1.5), W.wy + rnd(1.0, 4.0) * tail, tz + rnd(-2, 2) * c * k - n * rnd(1.5), 0, -rnd(1.5, 3.5), w.flow, rnd(0.03, 0.075), rnd(0.35, 0.7)); if (!W.hit) { W.hit = true; bus.emit('lifeGreet', { kind: 'fluke', p: { x: W.x, y: 2, z: W.z } }); } }
      if (q > 7.8) { W.on = false; if (rnd() < 0.5) this.next.breach = Math.min(this.next.breach, 14); return; }
    }
    if (W.phase !== 'last') W.hit = false; if (W.spray > 0) { W.spray -= dt; head(1, W.wy + 1.0, dt, 1); if (W.calf && W.spray < 0.35) head(1, W.wy + 0.6, dt, 0.5); }
    y -= 3 * W.rough; if (this._seen(W.x, W.z, 14)) {
      this.wh.add(W.x, W.wy + y, W.z, k, W.yaw, pitch + 0.5 * Math.atan(o.sx * c + o.sz * n), roll, 0, arch, this.t * 1.6, 0.05, 0);
      if (W.calf) { const q = Math.max(0, W.q - 0.5), rise = W.phase === 'last' ? smooth(0, 1, q) * smooth(3.5, 2.2, q) : smooth(0, 1, q % 6) * smooth(4.4, 3.2, q % 6), m = W.turn > 0 ? -1 : 1, cx = W.x - n * 5.4 * m - c * 1.5, cz = W.z + c * 5.4 * m - n * 1.5; this.wh.add(cx, W.wy + lerp(-2.6, -0.42, rise) - 3 * W.rough, cz, k * 0.42, W.yaw + 0.06, -0.12 * smooth(1.8, 3.8, q % 6), 0, 0, 0.12, this.t * 2.6, 0.08, 0); }
      const down = tail > out, a = Math.max(out, tail * 0.8) * (1 - W.rough) * smooth(260, 200, dist), m = down ? -2.6 : 1.1, mx = W.x + c * m, mz = W.z + n * m; this._tiltAt(o, mx, mz); this._mark(o, mx, mz, down ? 2.3 : 6.4, W.yaw, 5, W.S * 3.1, a, down ? 0.8 : 0.34, this.glow, 0.8, 0);
    }
    if (dist > 520 && W.t > 20) W.on = false;
  }
  // are you about to ride over its back?
  _under(W, r) { const c = Math.cos(W.yaw), n = Math.sin(W.yaw), x = r.x + this.co.rx * 0.4 - W.x, z = r.p.z + (this.co.rz - this.game.wave.flow) * 0.4 - W.z; return Math.abs(x * c + z * n) < 10 && Math.abs(z * c - x * n) < 4.4; }
  _tiltAt(o, x, z) { return this._tilt(this._top(o, x, z), x); }
  _breach(W, dt) { // three breaths, a pause, and then all forty tons
    const p = this.puffs, S = W.S, f = this.game.wave.flow, bus = this.game.bus, wy = 0; W.blow -= dt;
    if (W.n < 3 && W.blow <= 0) { W.blow = 2.35; W.n++; W.spray = 0.55; bus.emit('lifeSplash', { kind: 'spout', size: 0.35, p: { x: W.x, y: 1, z: W.z } }); }
    if (W.spray > 0) { W.spray -= dt; this._spout(W.x, wy + 1.2, W.z, dt); }
    if (W.n >= 3 && W.t < W.at) this.wh.add(W.x - 2 * S, wy - 2.1 + 0.6 * Math.sin((W.t - 5) * 1.2), W.z, W.size, W.yaw, -0.12, 0, 0, 0.25, W.t * 2, 0.04, 0);
    if (W.t >= W.at) {
      const t = W.t - W.at, y = -8.6 + 14.6 * t - 0.5 * 9.0 * t * t, pit = lerp(1.32, 0.12, smooth(0.7, 2.5, t)), roll = S * 2.3 * smooth(0.35, 2.4, t); if (y > -11) this.wh.add(W.x + S * 1.8 * t, y, W.z, W.size, W.yaw, pit, roll, 0, -0.10 + 0.3 * smooth(0.6, 2, t), t * 3, 0.03, 0);
      if (!W.up && t > 0.25) { W.up = true; for (let k = 0; k < 26; k++) p.add(W.x + rnd(-2.5, 2.5), 0.3, W.z + rnd(-2.5, 2.5), rnd(-2, 2), rnd(3, 9), f + rnd(-2, 2), rnd(0.7, 1.8), rnd(0.9, 1.7), 1); } if (t < 1.8 && t > 0.3) for (let k = 0; k < 3; k++) if (rnd() < dt * 22) p.add(W.x + rnd(-2, 2), Math.max(0.5, y + rnd(-3, 3)), W.z + rnd(-2, 2), rnd(-1, 1), rnd(-1, 2), f + rnd(-1, 1), rnd(0.4, 1.0), rnd(0.7, 1.3), 1);
      if (!W.hit && t > 2.45) { W.hit = true; for (let k = 0; k < 74; k++) { const a = rnd(TAU), r = rnd(1, 5.5); p.add(W.x + S * 4 + Math.cos(a) * r, 0.4, W.z + Math.sin(a) * r * 0.8, Math.cos(a) * rnd(1, 5), rnd(3, 12) * (1.15 - r / 8), f + Math.sin(a) * rnd(1, 5), rnd(1.0, 3.2), rnd(1.3, 3.0), 1); } bus.emit('lifeSplash', { kind: 'whale', size: 1, p: { x: W.x, y: 0, z: W.z } }); }
    }
    if (W.t > W.at + 6) W.on = false;
  }

  // ------------------------------------------------------------------- boats
  // While you ride a wave there is a sail on the horizon, going your way.
  _go_horizon() {
    const B = this.boats[0], c = this.co, first = !this._boated; this._boated = true; const a = (first ? rnd(21, 27) : rnd(9, 12)) * PI / 180, D = 1050; this._launchBoat(B, this.eye.x + c.S * Math.cos(a) * D, this.eye.z - Math.sin(a) * D, 0); B.far = true; B.S = c.S; const back = rnd() < 0.5, h = back ? PI + 0.35 : 0.25; B.gx = c.S * (back ? 1 : rnd(4.5, 6.5)); B.gz = -this.game.wave.flow; B.yaw = c.S > 0 ? h : PI - h; return B;
  }
  _go_sail() { return this._anchor(this.boats[0], rnd(1.6, 2.4)); }
  _go_fisher() { return this._anchor(this.boats[1], 0.5); }
  // a boat you can go to and ride round
  _anchor(B, v) {
    const c = this.co, a = c.h + pick(1, -1) * rnd(0.6, 2.2), f = this.game.wave.flow, gx = Math.cos(a) * v, gz = Math.sin(a) * v, at = this._ahead(clamp(Math.hypot(c.vx - gx, c.vz - gz - f) * 34, 330, 620), rnd(24, 46), gx, gz + f, 75); if (!at) return false; this._launchBoat(B, at.x, at.z, a); B.gx = gx; B.gz = gz; return B;
  }
  _launchBoat(B, x, z, yaw) { B.on = true; B.far = false; B.t = 0; B.x = x; B.z = z; B.yaw = yaw; B.a = 0; B.sx = B.sz = 0; B.y = 0; B.pitch = B.roll = 0; B.hail = 0; B.met = 0; B.v0 = 0; }
  _sail(B, dt) {
    const H = B.hull, u = H.u; if (!B.on) { H.mesh.visible = false; return; } const w = this.game.wave, r = this.game.rider, cam = this.game.camera.position, c = this.co; B.t += dt;
    // steer over to the sail on the horizon and it turns out to be a real one, lying to
    if (B.far && c.out > 0.9) { B.gz = damp(B.gz, -1.0, 0.25, dt); B.gx = damp(B.gx, 1.8 * Math.cos(B.yaw), 0.25, dt); if (B.gz > -1.3) B.far = false; }
    // it gives way to anyone about to run into it
    const qx = B.x - r.x, qz = B.z - r.p.z, vx = c.rx - B.gx, vz = c.rz - B.gz - w.flow, vv = Math.hypot(vx, vz) + 0.5, tc = (qx * vx + qz * vz) / (vv * vv), miss = (qx * -vz + qz * vx) / vv, risk = tc > 0 && tc < 6 ? smooth(11, 7, Math.abs(miss)) : 0; if (!risk) B.dodge = 0; else if (!B.dodge) B.dodge = miss < 0 ? -1 : 1; B.sx = damp(B.sx, B.dodge * risk * 2.6 * -vz / vv, 1.4, dt); B.sz = damp(B.sz, B.dodge * risk * 2.6 * vx / vv, 1.4, dt);
    const room = B.far ? 110 : 60, land = this._land(B.x, B.z); if (land < room) { // bears away and follows the shore
      const p = Math.min(room - land, 60) * (B.far ? 0.2 : 0.05) * dt, into = Math.min(0, B.gx * this.nx + B.gz * this.nz); B.x += this.nx * p; B.z += this.nz * p; if (!B.far) { B.gx -= this.nx * into * 0.5 * dt; B.gz -= this.nz * into * 0.5 * dt; B.yaw = turnTo(B.yaw, Math.atan2(B.gz, B.gx), 0.25, dt); }
    } B.x += (B.gx + B.sx) * dt; B.z += (B.gz + B.sz + w.flow) * dt; const dx = B.x - cam.x, dz = B.z - cam.z, D = B.dist = Math.hypot(dx, dz), cy = Math.cos(B.yaw), sy = Math.sin(B.yaw); if (!B.far) this._hush(B.x, B.z);
    // in sight as long as it is anywhere near. It fades only in the thickest haze, or when nobody is looking
    const off = B.far && c.out < 0.5 ? Math.atan2(-dz, dx * B.S) : 0, bye = off > 0.98 || off < -0.4 || D > 1250 || (!B.far && B.t > 45 && ((D > 640) || (D > 150 && !this._seen(B.x, B.z, 12)))); B.a = damp(B.a, bye ? 0 : 1, bye ? 0.7 : 0.5, dt); if (bye && B.a < 0.02) { B.on = false; H.mesh.visible = false; if (B.guest) B.guest.r = 0; return; }
    // The hull sits on the water it is really in, bow, stern and both sides, with the slowness of a few tons
    B.rock += dt * 0.8; let y = 0, pit = 0, rol = 0; const L = B.L, W = B.B; if (D < 330) { const o = this.o, h = this._top(o, B.x + cy * L, B.z + sy * L).y, a = this._top(o, B.x - cy * L, B.z - sy * L).y, p = this._top(o, B.x + sy * W, B.z - cy * W).y, q = this._top(o, B.x - sy * W, B.z + cy * W).y; y = (h + a + p + q) / 4; pit = Math.atan2(h - a, 2 * L); rol = Math.atan2(q - p, 2 * W); }
    B.y = damp(B.y, y, 3.4, dt); B.pitch = damp(B.pitch, pit * 0.9 + 0.012 * Math.sin(B.rock * 1.3), 3, dt); B.roll = damp(B.roll, -rol * 0.7 + (B.kind === 'sail' ? 0.13 : 0) + 0.035 * Math.sin(B.rock), 2.4, dt);
    // whoever is on board sees you coming and lifts an arm
    const see = Math.hypot(qx, qz); if (see < 62 && !B.met) { B.met = 0.01; if (!B.hail++) this.game.bus.emit('lifeGreet', { kind: 'boat', p: { x: B.x, y: 2, z: B.z } }); } if (B.met) { B.met += dt; if (B.met > 40) B.met = 0; } const up = B.met ? smooth(0.2, 0.8, B.met) * smooth(5.4, 4.6, B.met) : 0; u.uHail.value = up * (2.55 + 0.42 * Math.sin(B.met * 7.5));
    // far off it is a little larger than life
    const size = 1.12 + 0.55 * smooth(90, 320, D) + 0.8 * smooth(300, 800, D); u.uAt.value.set(B.x, B.y, B.z, size); u.uR.value.set(B.yaw, B.pitch, B.roll); u.uFade.value = smooth(0, 0.92, B.a); u.uFar.value = smooth(380, 1000, D); H.mesh.visible = B.a > 0.01 && this._seen(B.x, B.z, 16); if (!B.far) this._look(B.kind === 'sail' ? 'sail' : 'fisher', B.x, B.z);
    if (D < 150 && H.mesh.visible) {
      const o = this._tiltAt(B.w, B.x, B.z), a = smooth(150, 105, D) * B.a, lamp = ENV.u.uNight.value * a; this._mark(o, B.x, B.z, L * 1.34, B.yaw, 5, B.seed * 9, 0.85 * a * smooth(1.0, 0.4, Math.abs(o.y - B.y)), 0.37, this.glow, 1, 0);
      if (lamp > 0.05) for (let i = 0; i < 3; i++) { const m = Math.min(4.6, D * 0.14), f = -m * (1.4 + 2 * i) / D, x = B.x + dx * f, z = B.z + dz * f; this._markFlat(this._tiltAt(o, x, z), x, z, m, Math.atan2(-dz, -dx), 6, B.seed * 5 + B.t * 0.02, lamp * 0.5, 0.26, 0, i, 0); }
    }
    const G = this.game.world.guests; if (G) { if (!B.guest) G.push(B.guest = { X: 0, Z: 0, r: 0 }); B.guest.X = B.x; B.guest.Z = B.z - w.drift; B.guest.r = 4.6; }   // solid, for whoever keeps the rider off the rocks
    if (B.kind === 'fisher' && this.gullA > 0.02 && D < 520) for (const b of B.g) this._circle(b, dt, B.x - cy * 4, B.z - sy * 4, b.r, B.y + b.h, 1.3 * this.gullA * smooth(520, 420, D), BIRD.gull);
  }

  // --------------------------------------------------------------- foam rings
  // white where a body went in: painted into the sea's own memory close to the rider, a ring of lace anywhere else
  _foam(x, z, o, r, size) { const g = this.game, q = g.rider; if (g.ocean.stamp && o.k === g.wave.k && Math.abs(x - q.x) < 14 && Math.abs(z - q.p.z) < 10) g.ocean.stamp(x, o.u, r, 0.6); else this._ring(x, z, size, 1.3, o); }
  _ring(x, z, size, dur, o) { if (!o) o = this._top(this.o, x, z); const r = this.rings[this.ri = (this.ri + 1) % this.rings.length]; r.on = true; r.x = x; r.u = o.u; r.k = o.k; r.s = size; r.t = 0; r.d = dur; r.seed = rnd(9); }
  _rings(dt) {
    const w = this.game.wave, o = this.o; for (const r of this.rings) {
      if (!r.on) continue; r.t += dt / r.d; if (r.t >= 1) { r.on = false; continue; } o.k = r.k; o.u = r.u; this._tilt(o, r.x); const s = this.s; o.y = s.p.y; if (r.u > U.LIP && r.u < U.CREST && s.hollow > 0.3) r.t += 5 * dt;   // carried over the falls: gone in a moment
      this._mark(o, r.x, s.p.z, r.s, 0, 4, r.seed, 0.9, 0, this.glow, r.t, 0); r.u += w.flow / Math.max(0.05, o.lu) * dt; if (r.u >= LINE) { r.u -= LINE; r.k++; }
    }
  }
}
const water = () => ({ y: 0, u: 0, k: 0, sx: 0, sz: 0, lu: 1, H: 1, d: 999 });
