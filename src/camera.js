// CAMERA. Rides behind and beach-side of the surfer looking down the line:
// wall of water on the right, light on the left. It tucks under the lip when the
// lip throws, sits in the tube with you, and hangs back so airs can rise.
//
// Everything is a target pose followed by critically damped springs with
// velocity feed-forward, so it never lags on a straight, never jerks in a turn.
import * as THREE from 'three';
import { clamp, sat, lerp, smooth, damp, Spring } from './mathx.js';
import { Wave, U } from './wave.js';

const VIEWS = [
  { name: 'Close', back: 5.0, side: 2.6, rise: 1.1, fov: 60 },
  { name: 'Classic', back: 5.9, side: 3.1, rise: 1.3, fov: 60 },
  { name: 'Wide', back: 9.4, side: 5.2, rise: 1.9, fov: 60 },
];
// one axis: exact critically damped spring, stable at any frame time
class Axis {
  constructor(p = 0) { this.p = p; this.v = 0; this.t = p; this.V = 0; }
  set(p) { this.p = this.t = p; this.v = this.V = 0; }
  step(dt, target, w, ff, slow = -40) { // ff: how much of the target's own motion to match, never less than slow
    const V = this.V = damp(this.V, clamp((target - this.t) / Math.max(dt, 1e-3), slow, 40) * ff, 9, dt); this.t = target;
    const e = this.p - target + V * dt, vr = this.v - V, k = (vr + w * e) * dt, x = Math.exp(-w * dt);
    this.v = V + (vr - w * k) * x; this.p = target + (e + k) * x; return this.p;
  }
}

// how far to turn so that `off` stays within `most` of the half angle, starting gently at `knee`
function over(off, half, knee, most) {
  const o = Math.abs(off) - knee * half; if (o <= 0) return 0; const room = (most - knee) * half; return Math.sign(off) * (o - room * (1 - Math.exp(-o / room)));
}

export class Cam {
  constructor(game) {
    this.game = game; this.pos = new THREE.Vector3(-8, 3, -6); this.look = new THREE.Vector3(6, 2, 0);
    this.views = VIEWS.map((v) => v.name); this.view = 1; this._v = { ...VIEWS[1] };
    this.a = { x: new Axis(), y: new Axis(), z: new Axis(), lx: new Axis(), ly: new Axis(), lz: new Axis() };
    this.fov = 60; this.roll = 0; this.tube = 0; this._in = 0; this.air = 0; this.title = 1; this._tt = 0; this.first = true; this.time = 0; this.push = new THREE.Vector3();
    this.dip = new Spring(0, 95, 13); this.hit = 0; this.s = Wave.newSample(); this.T = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, fov: 60 }; this._m = new THREE.Vector3(); this._tip = { x: 0, y: 0, z: 0 };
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
    this._aim(cam.aspect, dt); const T = this.T, a = this.a;
    if (this.first) { for (const k in a) a[k].set(T[k]); this.first = false; this.fov = T.fov; }
    a.x.step(dt, T.x, 6.5, 1, 1.5); a.y.step(dt, T.y, 5.2, 0.45); a.z.step(dt, T.z, 5.2, 0.45); a.lx.step(dt, T.lx, 7, 1); a.ly.step(dt, T.ly, 6.5, 0.5); a.lz.step(dt, T.lz, 6.5, 0.5);
    this.pos.set(a.x.p, a.y.p, a.z.p); this.look.set(a.lx.p, a.ly.p, a.lz.p); this._clear(dt); this._frame(cam.aspect, r.p);
    const calm = g.reduced ? 0 : 1; this.roll = damp(this.roll, clamp(-r.carve * 0.017, -0.075, 0.075) * calm * (1 - 0.7 * this.title), 3.6, dt); this.fov = damp(this.fov, T.fov, 2.6, dt); this.hit = damp(this.hit, 0, 9, dt); this.dip.step(dt, this.hit);
    this._apply(cam);
  }

  // where the lens would like to be
  _aim(aspect, dt) {
    const g = this.game, r = g.rider, w = g.wave, V = this._v, T = this.T, A = this.air, p = r.p, H = w.height(p.x), sp = smooth(9, 20, r.speed), tall = sat((1.25 - aspect) / 0.75);   // tall: phone held upright
    // --- open face
    const back = V.back + 0.9 * sp + 0.9 * A, side = lerp(V.side, V.side * 0.55, tall) + 0.7 * A;
    // the lens follows about half of every climb and stops at lip height, so the
    // face stays tall and airs go up into the sky instead of up with the camera
    const lift = p.y < 2 ? p.y * 0.62 : 1.24 + 2.0 * (1 - Math.exp(-(p.y - 2) * 0.31));
    let x = p.x - back, y = V.rise + lift + 0.3 * sp, z = Math.min(p.z - side - 0.10 * p.y, -H * 0.60);
    let lx = p.x + 6, ly = p.y * lerp(0.70, 0.86, A) + 1.0 + 0.06 * r.vel.y * (1 - A), lz = lerp(p.z * 0.62 - 0.55, z + ((p.z - z) / (p.x - x) - 0.09) * (lx - x), tall) + 0.05 * r.vel.z * (1 - tall);
    // --- never hang back far enough to be behind the curtain: as the curl closes in, so do we
    const tuck = smooth(8, 0, x - w.peelX); x = lerp(x, Math.max(x, p.x - 5.6), tuck); z = lerp(z, Math.max(z, p.z - 3.4 - 0.1 * p.y), tuck);
    // --- what is the wave doing around the lens itself?
    const dc = x - w.peelX, throwing = smooth(0.35, 0.7, w.hollow(x)), wantIn = throwing * smooth(10.5, 3.2, dc) * (1 - A * smooth(1, 4, dc));
    this._in = damp(this._in, wantIn, 7, dt); const inside = this.tube = clamp(this._in, this.tube - 2.6 * dt, this.tube + 2.6 * dt);
    if (inside > 0) { // under the lip: centred in the room, looking out at the light
      const cz = w.crestZ(x), Hx = w.height(x), bx = p.x - 3.9, k = inside, eye = smooth(4, -5, r.d);
      x = lerp(x, bx, k * smooth(6, 0, dc)); y = lerp(y, 0.31 * Hx, k); z = lerp(z, cz - lerp(0.53, 0.44, tall) * Hx, k);
      const mx = Math.max(p.x + 5, w.peelX + 3), mz = w.crestZ(mx) - 0.72 * Hx; lx = lerp(lx, mx, k); ly = lerp(ly, 0.37 * Hx + 0.85 * Math.max(0, p.y - 0.42 * Hx), k); lz = lerp(lz, lerp(p.z, mz, (0.35 + 0.3 * eye) * (1 - 0.6 * tall)), k);
    }
    // --- lip in the air and you above it: stay well outside the falling curtain
    const hang = (1 - inside) * smooth(12, 7, dc) * smooth(0.1, 0.32, w.hollow(x)); if (hang > 0) { const tip = w.point(x, U.TIP, this._tip); z = lerp(z, Math.min(z, tip.z - 1.6), hang); }
    // --- white water piling up behind a soft wave: stay above it
    const pile = (1 - throwing) * smooth(4.5, -4, dc); y += 1.7 * pile; z -= 1.6 * pile;
    T.fov = V.fov + (g.reduced ? 0 : 6.5 * sp - 5 * A) + 13 * inside;
    // --- title: further out and slower, big quiet sky up left
    const K = this.title * (1 - 0.85 * inside); if (K > 0) {
      const t = this.time, s1 = Math.sin(t * 0.071), s2 = Math.sin(t * 0.047 + 1.3), bk = 11.5 + 2.5 * s2; const tx = p.x - bk, ty = 2.3 + 0.9 * s1 + 0.25 * p.y, tz = -7.8 - 1.6 * s2 - 0.4 * H;
      x = lerp(x, tx, K); y = lerp(y, ty, K); z = lerp(z, tz, K); lx = lerp(lx, p.x + 9, K); ly = lerp(ly, 5.0 + 0.12 * p.y, K); lz = lerp(lz, -4.6 - 0.8 * s1, K); T.fov = lerp(T.fov, 52, K);
    }
    if (r.mode === 'under') { ly = p.y * 0.4 + 0.9; y = Math.max(0.9, y - 0.5); }
    T.x = x; T.y = y; T.z = z; T.lx = lx; T.ly = ly; T.lz = lz;
  }

  // the surfer never leaves the frame, however narrow the screen or sharp the
  // turn: past a soft knee the lens pans with them
  _frame(aspect, p) {
    const P = this.pos, L = this.look, dx = L.x - P.x, dy = L.y - P.y, dz = L.z - P.z, R = Math.hypot(dx, dz), rx = p.x - P.x, rz = p.z - P.z, tv = Math.tan(this._vfov(aspect) * Math.PI / 360);
    const yaw = Math.atan2(dz, dx), turn = over(Math.atan2(rz, rx) - yaw, Math.atan(tv * aspect), 0.32, 0.66), pitch = Math.atan2(dy, R), tilt = over(Math.atan2(p.y + 0.7 - P.y, Math.hypot(rx, rz)) - pitch, Math.atan(tv), 0.42, 0.66);
    if (turn) { L.x = P.x + Math.cos(yaw + turn) * R; L.z = P.z + Math.sin(yaw + turn) * R; } if (tilt) L.y = P.y + Math.tan(pitch + tilt) * R;
  }
  _vfov(asp) { return asp < 1.25 ? clamp(2 * Math.atan(Math.tan(this.fov * Math.PI / 360) * lerp(1.36, 1, sat((asp - 0.45) / 0.8))) * 180 / Math.PI, 40, 92) : this.fov; }

  // never let the lens cut through the wave: a soft cushion, then a hard floor
  _clear(dt) {
    const w = this.game.wave, P = this.pos, q = this._m.copy(P).add(this.push), pr = w.project(q.x, q.y, q.z, U.FLAT, U.TOP, null), sd = pr.side < 0 ? -pr.dist : pr.dist, want = 0.85;
    if (sd < want) { w.sample(q.x, pr.u, this.s); const k = want - sd, n = this.s.n; const e = 1 - Math.exp(-lerp(34, 9, smooth(0, 0.6, sd)) * dt); this.push.x += n.x * k * e; this.push.y += n.y * k * e; this.push.z += n.z * k * e; }
    this.push.multiplyScalar(Math.exp(-2.2 * dt)); P.add(this.push);
  }

  _apply(cam) {
    cam.position.copy(this.pos); cam.position.y += this.dip.x; cam.up.set(0, 1, 0); cam.lookAt(this.look); cam.rotateZ(this.roll);
    cam.fov = this._vfov(cam.aspect); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
}
