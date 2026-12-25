// CAMERA. Two ways of looking, and everything in between.
//
//   on a wave   behind and beach-side of the surfer, looking down the line: a
//               wall of water on one side, light on the other. It tucks under
//               the lip when the lip throws, sits in the tube with you, and
//               hangs back so airs can rise. Worked out as if the wave broke to
//               the right; `m` mirrors it for the other way.
//   at sea      a little higher, behind wherever the board is heading, so the
//               swells come at you and there is always somewhere to go.
//
// Each is a target pose followed by critically damped springs with velocity
// feed-forward, so it never lags on a straight and never jerks in a turn. The two
// are then joined as a bearing, a distance and a height round the surfer, so
// turning off a wave swings the lens round and never through anybody.
import * as THREE from 'three';
import { TAU, clamp, sat, lerp, smooth, damp, wrapPi, Spring } from './mathx.js';
import { Wave, U, P, GAP } from './wave.js';

const SIDES = [1, -1], EDGE = [U.TIP, U.TOP, U.CREST], AXES = ['x', 'y', 'z'];
const VIEWS = [
  { name: 'Close', back: 5.0, side: 2.6, rise: 1.1, fov: 60 },
  { name: 'Classic', back: 5.9, side: 3.1, rise: 1.3, fov: 60 },
  { name: 'Wide', back: 9.4, side: 5.2, rise: 1.9, fov: 60 },
];
// one axis: exact critically damped spring, stable at any frame time
class Axis {
  constructor(p = 0) { this.p = p; this.v = 0; this.t = p; this.V = 0; }
  set(p, v = 0) { this.p = this.t = p; this.v = this.V = v; }
  step(dt, target, w, ff, slow = -40) { // ff: how much of the target's own motion to match, never less than slow
    const V = this.V = damp(this.V, clamp((target - this.t) / Math.max(dt, 1e-3), slow, 40) * ff, 9, dt); this.t = target;
    const e = this.p - target + V * dt, vr = this.v - V, k = (vr + w * e) * dt, x = Math.exp(-w * dt);
    this.v = V + (vr - w * k) * x; this.p = target + (e + k) * x; return this.p;
  }
}

const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
// how far to turn so that `off` stays within `most` of the half angle, starting gently at `knee`
function over(off, half, knee, most) {
  const o = Math.abs(off) - knee * half; if (o <= 0) return 0; const room = (most - knee) * half; return Math.sign(off) * (o - room * (1 - Math.exp(-o / room)));
}

// a quick guess at how high the water stands somewhere: good enough to look over, not to float on
function rough(w, x, z) { const S = w.state(x, Math.round((z - 10) / GAP)), q = (z - S.zc) / S.H; return S.H * (1 + 0.3 * S.ho) * (q < 0 ? smooth(-2.1, -0.1 - 0.5 * S.ho, q) : smooth(2.4, 0.15, q)); }
// white water stands in lumps on top of all that: how high, there
function lumps(w, x, z) { const S = w.state(x, Math.round((z - 10) / GAP)), q = (z - S.zc) / S.H; return S.d > 3 ? 0 : 0.75 * lerp(smooth(2, -5, S.d), smooth(-13, -19, S.d), smooth(0.12, 0.62, S.ho)) * smooth(-2.3, -1.6, q) * smooth(1.5, 0.7, q); }

export class Cam {
  constructor(game) {
    this.game = game; this.pos = new THREE.Vector3(-8, 3, -6); this.look = new THREE.Vector3(6, 2, 0);
    this.views = VIEWS.map((v) => v.name); this.view = 1; this._v = { ...VIEWS[1] };
    this.a = { x: new Axis(), y: new Axis(), z: new Axis(), lx: new Axis(), ly: new Axis(), lz: new Axis() }; this.o = { x: new Axis(), y: new Axis(), z: new Axis(), c: new Axis(), d: new Axis(), off: new Axis(), pan: new Axis(), at: new Axis(), up: new Axis() };
    this.fov = 60; this.roll = 0; this.tube = 0; this._in = 0; this.air = 0; this.title = 1; this._tt = 0; this.first = true; this.time = 0; this.push = new THREE.Vector3(); this._eased = new THREE.Vector3(); this._ev = new THREE.Vector3(); this._fresh = true;
    this.dip = new Spring(0, 95, 13); this.hit = 0; this.s = Wave.newSample(); this.T = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, fov: 60 }; this._m = new THREE.Vector3(); this._tip = { x: 0, y: 0, z: 0 };
    // sea: 0 riding a wave .. 1 out in the open · m, k: the way that wave runs and the line it is · yaw: where the open view points
    this.sea = 0; this._sea = 0; this._rate = 0; this.m = 1; this.k = 0; this.yaw = 0; this._yv = 0; this._on = true; this._far = false; this._away = 0; this._turn = 0; this._slip = new Axis(); this._O = 0; this._mid = false;
    this.off = 1; this._side = 1; this.pan = 0; this._top = 0; this._see = 0; this._front = true; this._sp = 0; this._pr = { u: 0, k: 0, y: 0 }; this._pq = { u: 0, k: 0, y: 0 }; this._rock = { d: 1e9, nx: 0, nz: 1 }; this._by = { x: 0, z: 0, vx: 0, vz: 0, go: false }; this._keep = { x: 0, z: 0 };
    this.W = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 60, on: false }; this.S = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 62, on: false };   // the two views, each already smooth
    game.bus.on('launch', (e) => { this._far = !!e.open; });   // off a swell or over the back: this one does not come home to the face
    game.bus.on('land', (e) => { this.hit = -Math.min(0.75, 0.25 + 0.09 * e.peak) * (game.reduced ? 0.3 : 1); });
    game.bus.on('snap', (e) => { if (!game.reduced) this.hit = 0.16 * e.power; });
  }
  setView(i) { this.view = ((i % VIEWS.length) + VIEWS.length) % VIEWS.length; return this.views[this.view]; }

  update(dt) {
    const g = this.game, r = g.rider, cam = g.camera; if (dt <= 0 && !this.first) return this._apply(cam); dt = Math.max(dt, 1e-4); this.time += dt;
    // the three views and the title shot all blend, nothing ever cuts
    const V = this._v, G = VIEWS[this.view]; for (const k of ['back', 'side', 'rise', 'fov']) V[k] = damp(V[k], G[k], 2.6, dt);
    const title = g.mode === 'title'; this._tt = title ? Math.min(1, this._tt + dt / 3) : Math.max(0, this._tt - dt / 2.8); if (this.first && title) this._tt = 1; this.title = smooth(0, 1, this._tt);
    this.air = damp(this.air, r.mode === 'air' ? 1 : 0, r.mode === 'air' ? 3.2 : 2.0, dt);
    this._sense(dt); const O = this.sea; if (O < 1) this._ride(cam.aspect, dt); else this.W.on = false; if (O > 0) this._open(cam.aspect, dt); else this.S.on = false;
    const fov = this._join(r.p, O, dt, cam.aspect); if (this.first) { this.fov = fov; this._fresh = true; } this.first = false; this._clear(dt); this._frame(cam.aspect, r.p);
    const calm = g.reduced ? 0 : 1; this.roll = damp(this.roll, clamp(-r.carve * 0.017, -0.075, 0.075) * calm * (1 - 0.7 * this.title), 3.6, dt); this.fov = damp(this.fov, fov, 2.6, dt); this.hit = damp(this.hit, 0, 9, dt); this.dip.step(dt, this.hit);
    this._apply(cam);
  }

  // From one view to the other round the surfer: the short way, and once well under way the same way to the end.
  // The way into a tube leads in under the lip. So on its way there the lens comes down and close before it comes round,
  // and does not rise over the water in between: that water is the lip, and from above it hides whoever is inside.
  _join(p, O, dt, aspect) {
    const W = this.W, S = this.S, P0 = this.pos, L = this.look, was = this._mid && !this.first; this._mid = (O > 0 && O < 1) || (was && Math.abs(this._slip.p) > 0.002); const near = lerp(O, O * O * O, this.tube); let x, y, z, yaw, pitch, fov;
    if (!this._mid) ({ x, y, z, yaw, pitch, fov } = O > 0 ? S : W);
    else {
      const wx = W.x - p.x, wz = W.z - p.z, sx = S.x - p.x, sz = S.z - p.z, a = Math.atan2(wz, wx), raw = wrapPi(Math.atan2(sz, sx) - a), turn = this._way(was ? this._turn + wrapPi(raw - this._turn) : raw, O, was, dt), d = lerp(Math.hypot(wx, wz), Math.hypot(sx, sz), near), b = a + turn * O + this._slip.p;
      x = p.x + Math.cos(b) * d; z = p.z + Math.sin(b) * d; y = lerp(W.y, S.y, near); y += (smax(y, rough(this.game.wave, x, z) + 0.9, 1.2) - y) * smooth(0, 0.3, O) * smooth(1, 0.7, O) * (1 - this.tube);
      yaw = W.yaw + (turn + wrapPi(S.yaw - W.yaw - turn)) * O + this._slip.p; pitch = lerp(W.pitch, S.pitch, O); fov = lerp(W.fov, S.fov, O);
    }
    if (O <= 0 || this.first) this.o.up.set(-1.2);
    if (O > 0) { // looking down as far as it goes up, so he stays where he is in the picture, as long as the horizon stays in it too
      const D = Math.hypot(p.x - x, p.z - z), e = p.y + 0.95 - y, up = this._over(x, y, z, dt) * smooth(0, 0.3, O), low = -0.8 * this._vfov(aspect) * Math.PI / 360;
      y += up; pitch += Math.min(0, smax(Math.atan2(e - up, D) - Math.atan2(e, D), Math.min(0, low - pitch), 0.25));
    }
    const c = Math.cos(pitch) * 10; P0.set(x, y, z); L.set(x + Math.cos(yaw) * c, y + Math.sin(pitch) * 10, z + Math.sin(yaw) * c); return fov;
  }

  // A board that keeps turning takes the open view round with it, until the way that was short is the long one, over the
  // top of the wave and behind it, where the surfer is out of sight. So as long as the lens has hardly set out it may still
  // go the other way round. A turn is taken to go on for a moment, so that it mostly knows before it leaves; slip eases
  // what is left of a change of mind on the way, slowly: the lens is already moving, and is not to be yanked back.
  _way(turn, O, was, dt) {
    const r = this.game.rider, slip = this._slip, gone = this._rate > 0 ? O : 1 - O, back = -TAU * Math.sign(turn), on = turn + 0.8 * (1 - gone) * (r.mode === 'ride' ? clamp(r.omega, -2.5, 2.5) : 0);
    if (was) slip.step(dt, 0, 2.6, 0); else slip.set(0);
    if (gone < 0.2 && on * turn > 0 && Math.abs(on) > Math.PI + 0.25) { if (was) { slip.p -= wrapPi(back * O); slip.v -= back * (O - this._O) / Math.max(dt, 0.001); } turn += back; }
    this._O = O; return this._turn = turn;
  }

  // Whoever drops in over the crest is gone behind it for as long as the lens is still on the far side. So it rises just
  // enough to look over the edge, and is on its way up before he goes over: how far, for now and for the next moments.
  // On a tall wave the board goes down with the water; anywhere else, and whenever he holds, it may fly off the edge, and
  // whoever flies stays in sight without any help.
  _over(x, y, z, dt) {
    const r = this.game.rider, w = this.game.wave, p = r.p, v = r.vel, flies = r.mode === 'air' || r.holding || w.height(p.x, r.k) < 2.7, q = this._tip, up = this.o.up; let need = -1.2;
    if (r.mode !== 'under') for (let t = 0; t < 0.8; t += 0.18) {
      const X = p.x + v.x * t, Z = p.z + v.z * t, zc = w.crestZ(X, r.k), far = z + v.z * t - Z; if (Z >= zc || Z + far < zc) continue;
      const feet = !t ? p.y : Math.max(w.under(X, Z, this._pq).y, flies ? p.y + v.y * t - 6.2 * t * t : -9), eye = feet + 0.85, x1 = X + (x - p.x) * (zc - Z) / far;
      for (const u of EDGE) { w.point(x1, u, q, r.k); const s = (q.z - Z) / far; if (s > 0.05 && s < 1) need = Math.max(need, (eye + (q.y + lumps(w, x1, q.z) + 0.05 - eye) / s - y) * (1 - t / 0.9)); }
    }
    need = Math.min(need, 4); return smax(0, up.step(dt, damp(up.t, need, need > up.t ? 20 : 4, dt), 10, 0), 1.2);
  }

  // Are we riding a wave or out at sea, and which way is the board heading?
  _sense(dt) {
    const g = this.game, r = g.rider, w = g.wave, was = this._on, calm = g.reduced, title = this.title > 0.5, first = this.first, near = g.dir.with > 0.25 && Math.abs(r.d) < 80;
    // easy to stay on a wave (a cutback is still the same ride), a little harder to get on one, and gone the moment we fly or roll over the back of it
    let on = was; if (first) on = title || (was && r.side === w.dir); else if (r.mode === 'air') on = was && !this._far; else if (title) on = r.side === w.dir && Math.abs(r.d) < 95; else if (r.mode === 'ride') { this._away = r.pocket > 0.22 ? 0 : this._away + dt; on = near && r.side === w.dir && (was ? this._away < 0.9 : r.pocket > 0.45 && Math.abs(r.th) < 1.15) && r._commit < 0.7 && !(r.vb > 0 && (r.u > U.LIP + 1.2 || (r.u > U.MID && r.th > 1.2 && r.th < 2))); } else on = was && near;
    this._on = on; if (first || (on && this.sea >= 1)) { this.m = r.side; this.k = r.k; }       // only ever turns over while nobody is looking through it
    // whoever is covered stays in the wave view, even if he turns round in there or stalls: from out in the open the lip hides him. And whoever comes back into a tube is followed in quickly, before the curtain is down between him and the lens
    const want = (on && this.m === r.side && this.k === r.k) || (this.tube > 0.5 && r.tube > 0.5 && r.mode === 'ride' && this.m === w.dir && this.k === r.k) ? 0 : 1, secs = (want ? (this._far && r.mode === 'air' ? 0.9 : 1.2) : lerp(1.5, 0.95, this.tube)) * clamp(Math.abs(this._turn) / 1.9, 0.85, 1.5) * (calm ? 1.4 : 1);
    this._rate = damp(this._rate, (want ? 1 : -1) / secs, 9, dt); this._sea = first ? want : clamp(this._sea + this._rate * dt, 0, 1); this.sea = smooth(0, 1, this._sea);
    // the view turns with the board, a little behind it, and never spins with a trick
    const h = Math.atan2(r.vel.z, r.vel.x), sp = Math.hypot(r.vel.x, r.vel.z); if (first || this.sea <= 0) { this.yaw = h; this._yv = 0; }
    else if (sp > 2 && r.mode !== 'under') { const e = wrapPi(h - this.yaw), k = calm ? 2.0 : 2.9; this._yv = damp(this._yv, clamp((e + clamp(r.omega * 0.12, -0.3, 0.3)) * k, -2.5, 2.5), 6, dt); this.yaw = wrapPi(this.yaw + this._yv * dt); } else this._yv = damp(this._yv, 0, 6, dt);
  }

  // On a wave: springs behind the pose worked out in _aim.
  _ride(aspect, dt) {
    const T = this.T, a = this.a, W = this.W, m = this.m, v = this.game.rider.vel.x * m; this._aim(aspect, dt);
    if (!W.on) { W.on = true; for (const k in a) a[k].set(T[k], this.first ? 0 : k === 'x' || k === 'lx' ? v : 0); }
    a.x.step(dt, T.x, 6.5, 1, 1.5); a.y.step(dt, T.y, 5.2, 0.45); a.z.step(dt, T.z, 5.2, 0.45); a.lx.step(dt, T.lx, 7, 1); a.ly.step(dt, T.ly, 6.5, 0.5); a.lz.step(dt, T.lz, 6.5, 0.5);
    W.x = a.x.p * m; W.y = a.y.p; W.z = a.z.p; const dx = a.lx.p * m - W.x, dz = a.lz.p - W.z; W.yaw = Math.atan2(dz, dx); W.pitch = Math.atan2(a.ly.p - W.y, Math.hypot(dx, dz)); W.fov = T.fov;
  }

  // Out in the open: low, close and just off the shoulder, so the water rushes
  // by, the next line of swell stands up against the sky and the way ahead stays clear.
  _open(aspect, dt) {
    const g = this.game, r = g.rider, w = g.wave, S = this.S, o = this.o, V = this._v, A = this.air, p = r.p, v = r.vel, calm = g.reduced ? 0 : 1, tall = sat((1.25 - aspect) / 0.75), air = r.mode === 'air', fresh = !S.on, vh = Math.hypot(v.x, v.z) || 1, sp = this._sp = fresh ? smooth(9, 20, vh) : damp(this._sp, smooth(9, 20, vh), 3, dt);
    const tv = Math.tan(this._vfov(aspect) * Math.PI / 360), tx = tv * aspect, back = (V.back + 0.2 + 0.7 * sp + (air ? 1.3 : 0)) * lerp(1, 1.1, tall); if (fresh) o.d.set(back); const D = o.d.step(dt, back, air ? 3 : 2.2, 0), y0 = r.mode === 'under' ? Math.max(p.y, 0) : p.y; S.on = true;
    if (fresh) { o.x.set(p.x, v.x); o.z.set(p.z, v.z); } const ox = o.x.step(dt, p.x, 9, 1), oz = o.z.step(dt, p.z, 9, 1);
    this._regard(dt, Math.atan(tx), fresh); const f = this.yaw, c = Math.cos(f), n = Math.sin(f), b = this.off * 0.17 * D * tx; let X = ox - c * D - n * b, Z = oz - n * D + c * b;
    // keep off the rocks
    const R = w.world?.shore(X, Z, this._rock), K = this._keep, k = R ? sat((4 - R.d) / 4) * 5 : 0; K.x = damp(K.x, k ? R.nx * k : 0, 6, dt); K.z = damp(K.z, k ? R.nz * k : 0, 6, dt); X += K.x; Z += K.z;
    // stay over the water that is really there; a swell between lens and surfer lifts the lens
    const q = this._pr; w.under(X, Z, q); const hx = p.x - c * D * 0.5, hz = p.z - n * D * 0.5, half = rough(w, hx, hz), white = lumps(w, hx, hz), under = Math.max(q.y + lumps(w, X, Z), half + white + Math.min(0.5, white * Math.max(0, half - y0))); this._top = fresh ? under : damp(this._top, under, under > this._top ? 11 : 2.6, dt);
    // near the top of a swell, and in the air, rise until the water behind it can be seen
    const far = air ? clamp(vh * r.airEta, 9, 34) : 17, ex = air ? v.x / vh : c, ez = air ? v.z / vh : n, yT = rough(w, p.x + ex * far, p.z + ez * far); let see = 0, crest = 0.8;
    for (let i = 0; i < 3; i++) { const a = far * 0.27 * i, h = rough(w, p.x + ex * a, p.z + ez * a); crest = Math.max(crest, h); see = Math.max(see, yT + (h + 0.4 - yT) * (far + D) / (far - a)); }
    see = Math.min(see, crest + 2.4) * (air ? 1 : smooth(0.35, 0.85, p.y / crest)); this._see = fresh ? see : damp(this._see, see, see > this._see ? 6 : 2.4, dt);
    const lift = y0 < 2 ? y0 * 0.7 : 1.4 + 2.8 * (1 - Math.exp(-(y0 - 2) * 0.25)), Y = Math.max(V.rise + 0.25 + lift + 0.2 * sp, this._top + 1.1, this._see); if (fresh) { o.y.set(Y); o.c.set(y0 + 0.95); o.at.set(-0.3); }
    const y = o.y.step(dt, Y, 5.2, 0.6), chest = o.c.step(dt, y0 + 0.95, 9, 0.8);
    // the surfer stands a little below the middle, higher once in the air: the sky above, the landing below. When he
    // drops away, down the back of a swell or out of the sky, he drops through a picture that hardly tips
    const at = o.at.step(dt, lerp(air ? 0.1 : -0.3, -0.44, Math.max(smooth(1.3, 3.4, y - chest), air ? smooth(-1, -6, v.y) : 0)), air ? 5 : 3.5, 0); S.x = X; S.y = y; S.z = Z; S.yaw = f + this.pan; S.pitch = clamp(Math.atan2(chest - y, D) - Math.atan(at * tv), -0.5, 0.42); S.fov = V.fov + 2 + 7 * tall + calm * (6.5 * sp - 1.5 * A);
  }
  // What is worth looking at out here? off: which side the open room is on, -1..1. pan: a small turn of the
  // head toward the next good wave, or into the turn. Slow, small, and it never touches where the board goes.
  _regard(dt, half, fresh) {
    const g = this.game, r = g.rider, w = g.wave, p = r.p, n = Math.sin(this.yaw); let ang = 0, W = 0;
    // the line we are heading for; riding along the lines, the one whose face we are in front of
    const k = w.lineAt(p.x, p.z), ahead = p.z < w.crestZ(p.x, k) ? k : k + 1, kk = n < -0.3 ? ahead - 1 : ahead, L = w.breaks.get(kk);
    if (L) for (const B of L) for (const s of SIDES) { // the open face in front of each of its curls
      if (B.amp < 0.35 || B.dying) continue; const x = B.curl(s) + s * 14, dx = x - p.x, dz = w.crestZ(x, kk) - 3 - p.z, d = Math.hypot(dx, dz), a = wrapPi(Math.atan2(dz, dx) - this.yaw), q = smooth(170, 45, d) * smooth(6, 20, d) * smooth(1.5, 0.5, Math.abs(a)) * B.amp; if (q > W) { W = q; ang = a; }
    }
    // riding along an island: a glance toward it, or it only ever slides past the edge of the picture
    const h = g.world?.here; let room = 0.30; if (h?.land) { const a = wrapPi(Math.atan2(h.z - p.z, h.x - p.x) - this.yaw), q = 0.7 * smooth(h.r + 170, h.r + 60, h.dist) * smooth(2.5, 1.7, Math.abs(a)); if (q > W) { W = q; ang = a; room = 0.42; } }
    const turn = Math.abs(r.omega) > 0.5 ? r.omega * 0.5 : 0, sig = turn + W * clamp(ang * 2, -1, 1); if (Math.abs(sig) > 0.3) this._side = Math.sign(sig);
    if (fresh) { this.o.off.set(this._side); this.o.pan.set(0); } this.off = this.o.off.step(dt, this._side, 1.6, 0);
    const most = room * half, want = clamp(W * ang * 0.4, -most, most) * (1 - 0.7 * sat(Math.abs(r.omega))) + clamp(r.omega * 0.05, -0.12, 0.12); this.pan = this.o.pan.step(dt, want, 2.4, 0);
  }

  // where the lens would like to be
  _aim(aspect, dt) {
    const g = this.game, r = g.rider, w = g.wave, V = this._v, T = this.T, A = this.air, m = this.m, p = this._p || (this._p = { x: 0, y: 0, z: 0 }), k0 = this.k, peel = w.breakAt(r.x, k0)?.curl(m) * m; p.x = r.p.x * m; p.y = r.p.y; p.z = r.p.z;   // from here on +x is down the line
    const px0 = Number.isFinite(peel) ? peel : p.x - 300, H = w.height(r.p.x, k0), c0 = w.crestZ(r.p.x, k0), sp = smooth(9, 20, r.speed), tall = sat((1.25 - aspect) / 0.75);   // tall: phone held upright
    // --- open face
    const back = V.back + 0.9 * sp + 0.9 * A, side = lerp(V.side, V.side * 0.55, tall) + 0.7 * A;
    // the lens follows about half of every climb and stops at lip height, so the
    // face stays tall and airs go up into the sky instead of up with the camera
    const lift = p.y < 2 ? p.y * 0.62 : 1.24 + 2.0 * (1 - Math.exp(-(p.y - 2) * 0.31));
    let x = p.x - back, y = V.rise + lift + 0.3 * sp, z = Math.min(p.z - side - 0.10 * p.y, c0 - H * 0.60);
    let lx = p.x + 6, ly = p.y * lerp(0.70, 0.86, A) + 1.0 + 0.06 * r.vel.y * (1 - A), lz = lerp(c0 + (p.z - c0) * 0.62 - 0.55, z + ((p.z - z) / (p.x - x) - 0.09) * (lx - x), tall) + 0.05 * r.vel.z * (1 - tall);
    // --- never hang back far enough to be behind the curtain: as the curl closes in, so do we
    const tuck = smooth(8, 0, x - px0); x = lerp(x, Math.max(x, p.x - 5.6), tuck); z = lerp(z, Math.max(z, p.z - 3.4 - 0.1 * p.y), tuck);
    // --- what is the wave doing around the lens itself?
    const dc = x - px0, throwing = smooth(0.35, 0.7, w.hollow(x * m, k0)); let wantIn = throwing * smooth(1.9, 2.6, w.height(x * m, k0)) * smooth(10.5, 3.2, dc) * smooth(-30, -20, dc) * (1 - A * smooth(1, 4, dc));   // a tube no higher than the surfer is no room for a lens: over its lip he can be seen from outside
    if (wantIn > 0) wantIn *= 1 - this._shut(p, m, k0);
    this._in = damp(this._in, wantIn, 7, dt); const inside = this.tube = clamp(this._in, this.tube - 2.6 * dt, this.tube + 2.6 * dt);
    if (inside > 0) { // under the lip: centred in the room, looking out at the light; where the tube closes, what is left of the room is high up
      const cz = w.crestZ(x * m, k0), Hx = w.height(x * m, k0), bx = p.x - 3.9, k = inside, eye = smooth(4, -5, r.d);
      x = lerp(x, bx, k * smooth(6, 0, dc)); y = lerp(y, (0.31 + 0.35 * smooth(-13, -19, dc)) * Hx, k); z = lerp(z, cz - lerp(0.53, 0.44, tall) * Hx, k);
      const mx = Math.max(p.x + 5, px0 + 3), mz = w.crestZ(mx * m, k0) - 0.72 * Hx; lx = lerp(lx, mx, k); ly = lerp(ly, 0.37 * Hx + 0.85 * Math.max(0, p.y - 0.42 * Hx), k); lz = lerp(lz, lerp(p.z, mz, (0.35 + 0.3 * eye) * (1 - 0.6 * tall)), k);
    }
    // --- lip in the air and you above it: stay well outside the falling curtain
    const hang = (1 - inside) * smooth(12, 7, dc) * smooth(0.1, 0.32, w.hollow(x * m, k0)); if (hang > 0) { const tip = w.point(x * m, U.TIP, this._tip, k0); z = lerp(z, Math.min(z, tip.z - 1.6), hang); }
    // --- white water piling up behind a soft wave: stay above it
    const pile = (1 - throwing) * smooth(4.5, -4, dc); y += 1.7 * pile; z -= 1.6 * pile;
    T.fov = V.fov + (g.reduced ? 0 : 6.5 * sp - 5 * A) + 13 * inside;
    // --- title: further out and slower, big quiet sky up left
    const K = this.title * (1 - 0.85 * inside); if (K > 0) {
      const t = this.time, s1 = Math.sin(t * 0.071), s2 = Math.sin(t * 0.047 + 1.3), bk = 11.5 + 2.5 * s2; const tx = p.x - bk, ty = 2.3 + 0.9 * s1 + 0.25 * p.y, tz = c0 - 7.8 - 1.6 * s2 - 0.4 * H;
      x = lerp(x, tx, K); y = lerp(y, ty, K); z = lerp(z, tz, K); lx = lerp(lx, p.x + 9, K); ly = lerp(ly, 5.0 + 0.12 * p.y, K); lz = lerp(lz, c0 - 4.6 - 0.8 * s1, K); T.fov = lerp(T.fov, 52, K);
    }
    if (r.mode === 'under') { ly = p.y * 0.4 + 0.9; y = Math.max(0.9, y - 0.5); }
    T.x = x; T.y = y; T.z = z; T.lx = lx; T.ly = ly; T.lz = lz;   // still as if it broke to the right: _ride turns it round
  }

  // How much hangs between a lens in the tube and the surfer? Whoever rides out through the falling curtain is followed out
  // of the tube, and nobody far in front of the wave is looked at from inside it.
  _shut(p, m, k) {
    const w = this.game.wave, q = this._tip, x = (p.x - 3.9) * m, H = w.height(x, k); w.point(x, U.TIP + 1, q, k); const y = q.y, f = w.crestZ(x, k) - 0.48 * H - q.z;   // the curtain beside the lens
    w.point(p.x * m, U.TIP + 1, q, k); const g = q.z - p.z - 0.5 * Math.max(0, this.game.rider.vel.z), far = smooth(1.2, 2.2, g / H); if (f <= 0 || g <= 0) return far;   // on his way back in he counts as inside a moment early
    const s = f / (f + g); return Math.max(far, smooth(0.5, -0.3, lerp(y, q.y, s) - lerp(0.31 * H, p.y + 0.85, s)) * smooth(0, 0.8, g));   // and its lower edge against the line from one to the other
  }

  // the surfer never leaves the frame, however narrow the screen or sharp the
  // turn: past a soft knee the lens pans with them
  _frame(aspect, p) {
    const P = this.pos, L = this.look, dx = L.x - P.x, dy = L.y - P.y, dz = L.z - P.z, R = Math.hypot(dx, dz), rx = p.x - P.x, rz = p.z - P.z, tv = Math.tan(this._vfov(aspect) * Math.PI / 360);
    const yaw = Math.atan2(dz, dx), turn = over(wrapPi(Math.atan2(rz, rx) - yaw), Math.atan(tv * aspect), 0.32, 0.66), pitch = Math.atan2(dy, R), tilt = over(Math.atan2(p.y + 0.7 - P.y, Math.hypot(rx, rz)) - pitch, Math.atan(tv), 0.42, 0.66);
    if (turn) { L.x = P.x + Math.cos(yaw + turn) * R; L.z = P.z + Math.sin(yaw + turn) * R; } if (tilt) L.y = P.y + Math.tan(pitch + tilt) * R;
  }
  _vfov(asp) { return asp < 1.25 ? clamp(2 * Math.atan(Math.tan(this.fov * Math.PI / 360) * lerp(1.36, 1, sat((asp - 0.45) / 0.8))) * 180 / Math.PI, 40, 92) : this.fov; }

  // Nor through a rock: round it. It remembers how far it has had to step aside, so when its place moves on behind the rock
  // it slides along the side it is on, and then swings back in, instead of turning up on the other side.
  _round(dt) {
    const T = this.game.wave.world, P0 = this.pos, b = this._by; if (!T) return; if (this._fresh) { b.x = b.z = b.vx = b.vz = 0; b.go = false; }
    if (b.x || b.z) { const W = 5, e = Math.exp(-W * dt), jx = (b.vx + W * b.x) * dt, jz = (b.vz + W * b.z) * dt; b.vx = (b.vx - W * jx) * e; b.vz = (b.vz - W * jz) * e; b.x = (b.x + jx) * e; b.z = (b.z + jz) * e; if (Math.hypot(b.x, b.z, b.vx, b.vz) < 0.002) b.x = b.z = b.vx = b.vz = 0; }
    // In the corner between two rounds of an island the way out of one leads into the other: a few steps in turn settle it. And whoever
    // goes under beside an island may come up on its far side and leave the lens caught in such a corner: from that far off it goes home
    // straight through, until its place is clear of the rock
    for (let i = 0; i < 8; i++) {
      const R = T.shore(P0.x + b.x, P0.z + b.z, this._rock), g = 1.6 - R.d; if (g <= 0) { if (!i) b.go = false; break; } if (b.go ||= Math.hypot(b.x, b.z) > 16) break;
      b.x += R.nx * g; b.z += R.nz * g; const v = Math.min(0, b.vx * R.nx + b.vz * R.nz); b.vx -= v * R.nx; b.vz -= v * R.nz;
    }
    P0.x += b.x; P0.z += b.z;
  }

  // never let the lens cut through the water: a soft cushion, then a hard floor
  _clear(dt) {
    const w = this.game.wave, P0 = this.pos; this._round(dt);
    const q = this._m.copy(P0).add(this.push), k = w.lineAt(q.x, q.z), S = w.state(q.x, k), H = S.H, e = (q.z - S.zc) / H;
    // search only the part of the line that can be nearest, and a good bit more: the end of a search is not a surface
    let pr = e < -3.4 ? w.project(q.x, q.y, q.z, -5, U.LOW, null, k) : e > 2.6 ? w.project(q.x, q.y, q.z, U.BACK, P + 5, null, k) : w.project(q.x, q.y, q.z, 0, P, null, k);
    if (pr.side < 0 && q.y > w.under(q.x, q.z, this._pq).y) pr.side = 1;   // at the very edge of a folding lip inside and outside are easily mistaken: nothing above the top of the water is under it
    if (pr.side > 0) this._front = pr.u < U.TOP; else if (this._front !== pr.u < U.TOP && Math.abs(e) < 2) pr = this._front ? w.project(q.x, q.y, q.z, 0, U.TOP, null, k) : w.project(q.x, q.y, q.z, U.TOP, P, null, k);   // caught in the lip: back out the way we came
    const sd = pr.side < 0 ? -pr.dist : pr.dist, want = lerp(0.85, Math.min(0.85, 0.2 * H), this.tube); let free = 0;   // a small tube has no room for a thick cushion: it would press the lens into the lip
    // pushed out through the curtain, the outside of the lip would hold the lens there for good. Once its own place under the lip is clear nothing holds it, and it goes back in
    if (this.tube > 0 && this.push.lengthSq() > 0.01 && w.under(P0.x, P0.z, this._pq).y > P0.y) { const h = w.project(P0.x, P0.y, P0.z, 0, P, null, k); free = this.tube * smooth(0.3, 0.9, h.side * h.dist); }
    if (free < 1 && sd < want) { w.sample(q.x, pr.u, this.s, k); const g = Math.min(want - sd, 3), n = this.s.n, e = 1 - Math.exp(-lerp(34, 9, smooth(0, 0.6, sd)) * (1 - free) * dt); this.push.x += n.x * g * e; this.push.y += n.y * g * e; this.push.z += n.z * g * e; }
    this.push.multiplyScalar(Math.exp(-lerp(2.2, 7, free) * dt));
    // caught between two curls the way out can turn over from one frame to the next: the lens itself follows on a spring, so it slides out instead of shaking
    const o = this._eased, v = this._ev, W = 24, x = Math.exp(-W * dt); if (this._fresh) { o.copy(this.push); v.set(0, 0, 0); this._fresh = false; }
    for (const a of AXES) { const e = o[a] - this.push[a], j = (v[a] + W * e) * dt; v[a] = (v[a] - W * j) * x; o[a] = this.push[a] + (e + j) * x; } P0.add(o);
    // a tube that closes from behind squeezes the lens out toward its mouth, but never into the surfer
    P0.x -= this.m * (1 - this.sea) * smooth(0.35, 0.7, w.hollow(P0.x, this.k)) * smax(0, (P0.x - this.game.rider.p.x) * this.m + 2.2, 0.8);
  }

  _apply(cam) {
    cam.position.copy(this.pos); cam.position.y += this.dip.x; cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.rotateZ(this.roll);
    cam.fov = this._vfov(cam.aspect); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
