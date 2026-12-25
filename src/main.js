// ONE MORE WAVE - boot and main loop.
import * as THREE from 'three';
import { clamp, damp, smooth } from './mathx.js';
import { Bus } from './bus.js';
import { Wave, U } from './wave.js';
import { World } from './world.js';
import { Rider } from './rider.js';
import { Director } from './director.js';
import { Autopilot } from './autopilot.js';
import { ENV, Environment } from './env.js';
import { Ocean } from './ocean.js';
import { Surfer } from './surfer.js';
import { FX } from './fx.js';
import { Cam } from './camera.js';
import { Post } from './post.js';
import { Flow } from './flow.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Life } from './life.js';
import { UI } from './ui.js';
import { Governor } from './governor.js';

const STEP = 1 / 110;      // physics never takes a longer stride than this
const IDLE = 25;           // seconds without input before the ride carries on by itself

class Game {
  constructor() {
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.canvas = document.getElementById('c');
    this.quality = { high: !coarse, maxDpr: coarse ? 1.75 : 2 };
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.mode = 'title'; this.paused = false; this.zen = 0; this.slow = 0; this.timeScale = 1; this.wdt = 0;
    this.controls = { steer: 0, hold: false, pitch: 0 };

    this.bus = new Bus(); this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, 2000);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setPixelRatio(1);
    this.gov = new Governor(this, coarse);

    this.wave = new Wave(); this.wave.peelX = -12;
    this.world = this.wave.world = new World(this.wave, this.bus, (Date.now() & 0xffff) || 5);
    this.dir = new Director(this.wave, this.bus, (Date.now() & 0xffff) || 7);
    this.rider = new Rider(this.wave, this.bus); this.rider.reset(0, U.HIGH); this.world.update(0, this.rider);
    this.auto = new Autopilot((Date.now() >> 3) & 0xffff);

    // the order matters: later modules read uniforms and hooks of earlier ones
    this.env = new Environment(this); this.ocean = new Ocean(this); this.surfer = new Surfer(this); this.fx = new FX(this);
    this.life = new Life(this); this.cam = new Cam(this); this.post = new Post(this); this.flow = new Flow(this);
    this.input = new Input(this); this.audio = new Audio(this); this.ui = new UI(this);

    // a clean landing holds its breath for three or four frames
    this.stop = 0; this.held = 1; this.bus.on('land', (e) => { if (!this.reduced && e.q > 0.85 && e.peak > 2) this.stop = 0.04 + 0.007 * Math.min(6, e.peak); });

    this.gov.fit(); this.resize(); addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.gov.lost(); this.canvas.style.visibility = 'hidden'; if (this.mode === 'play') this.setPaused(true); });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.gov.restored(); this.canvas.style.visibility = ''; });
    this.last = performance.now(); this.loop = this.loop.bind(this);
  }

  resize(keep = false) {
    const w = innerWidth, h = innerHeight; if (!(w > 0 && h > 0)) return;   // a frame can be zero wide while a page is still laying itself out
    if (!keep) this.gov.fit(); this.dpr = devicePixelRatio || 1;
    const k = Math.min(devicePixelRatio || 1, this.quality.maxDpr) * this.gov.scale;
    const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    if (W === this._W && H === this._H) return; this._W = W; this._H = H;
    // edge smoothing follows the pixel density: 4 samples on a sharp screen, 2 in the middle, a cheap filter when every pixel counts
    if (this.quality.high) { const was = this.quality.aa ?? 4; this.quality.aa = k > (was === 4 ? 1.55 : 1.75) ? 4 : k > (was === 0 ? 1.1 : 0.95) ? 2 : 0; this.post.setQuality(this.quality); }
    this.renderer.setSize(W, H, false); this.px = H; this.post.resize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dir.frame(w / h);
  }
  // the governor asks for this once, when resolution alone is not enough
  setLite(on) { this.quality.lite = on; for (const m of [this.ocean, this.fx, this.post, this.life, this.env]) m.setLite?.(on); }

  start() {
    if (this.mode === 'play') return;
    this.mode = 'play'; this.input.idle = 0; this.audio.unlock(); this.ui.onMode('play'); this.bus.emit('start', {});
  }
  setPaused(p) {
    if (this.paused === p) return;
    this.paused = p; this.audio.setPaused(p); this.ui.onMode(p ? 'pause' : this.mode);
  }

  // Link every program the game can ever need behind the curtain, then draw one hidden frame with the rare
  // things in it (dolphins, boat, splashes), so nothing is compiled or uploaded in the middle of a ride.
  async warm() {
    const R = this.renderer, all = this.scene, P = this.post;
    R.setRenderTarget(P.main); const jobs = [R.compileAsync(all, this.camera)];
    R.setRenderTarget(P.half); jobs.push(R.compileAsync(P.kit(), P.c), R.compileAsync(P.lens.scene, P.c)); R.setRenderTarget(null);
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 8000))]);
    if (this.manual || this.lost) return;
    const shy = [];
    all.traverse((o) => { const n = o.geometry?.instanceCount; if (o.visible && n !== 0) return; shy.push([o, o.visible, n]); o.visible = true; if (n === 0) o.geometry.instanceCount = 1; });
    this.tick(0.016); for (const [o] of shy) o.visible = true; this.render();
    for (const [o, v, n] of shy) { o.visible = v; if (n !== undefined) o.geometry.instanceCount = n; }
    // that frame is only queued so far, and the first draw is where phones really build their shaders: wait until it is done, or the curtain rises on a frozen picture
    const gl = R.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return; gl.flush();
    for (const t = performance.now(); performance.now() - t < 5000 && gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.UNSIGNALED;) await new Promise((r) => setTimeout(r, 12));
    gl.deleteSync(f);
  }

  // one slice of world time
  tick(dt) {
    const r = this.rider, c = this.controls, i = this.input; i.update(dt);
    // the autopilot rides behind the title, and takes over gently when the player drifts off
    const wantAuto = this.mode === 'title' || i.idle > IDLE;
    this.zen = damp(this.zen, wantAuto ? 1 : 0, wantAuto ? 1.5 : 8, dt);
    const a = this.auto.update(dt, r, this.dir), from = this.zen > 0.5 ? a : i;
    c.steer = from.steer; c.hold = from.hold; c.pitch = from.pitch;

    // slow the world a touch at the top of big airs
    const apex = r.mode === 'air' && r.airEta > 0.35 && r.airT > 0.2 && r.airPeak > 2.2 ? smooth(3.2, 0.4, Math.abs(r.vel.y)) : 0;
    this.slow = damp(this.slow, this.reduced ? 0 : apex * 0.42, 6, dt);
    this.held = this.stop > 0 ? 0.15 : damp(this.held, 1, 16, dt); this.stop -= dt;
    const wdt = this.wdt = dt * this.timeScale * (1 - this.slow) * this.held;
    const n = Math.max(1, Math.ceil(wdt / STEP)), h = wdt / n;
    for (let k = 0; k < n; k++) { this.dir.step(h, r); r.step(h, c); }
    this.world.update(wdt, r);

    // the world runs on slowed time; lens, sound and interface on real time
    this.flow.update(wdt); ENV.u.uFlow.value = this.flow.level;
    this.cam.update(dt); this.env.update(wdt); this.ocean.update(wdt); this.surfer.update(wdt); this.fx.update(wdt); this.life.update(wdt);
    this.post.update(dt); this.audio.update(dt); this.ui.update(dt);
  }
  render() { if (this.lost) return; this.gov.begin(); this.post.render(this.scene, this.camera); this.gov.end(); }

  loop(now) {
    requestAnimationFrame(this.loop);
    const ms = now - this.last; this.last = now;
    // the first timestamp can predate boot and make dt negative; a zero would divide by nothing
    const dt = clamp(ms / 1000, 0.001, 0.05);
    if (this.manual || !(innerWidth > 0 && innerHeight > 0)) return;
    // resizing empties the canvas, so it always happens before drawing, never after
    if ((devicePixelRatio || 1) !== this.dpr) this.resize(); else if (!this.paused) this.gov.frame(ms, dt);
    if (this.paused) this.ui.update(dt); else this.tick(dt);
    this.render();
  }
  // test and photo harness: step the world without drawing, then draw once
  advance(sec, fps = 60) { this.manual = true; const n = Math.round(sec * fps); for (let i = 0; i < n; i++) this.tick(1 / fps); this.render(); }
}

const game = new Game(); window.__surf = game; window.__env = ENV; game.warm().catch(() => {}).finally(() => { game.last = performance.now(); requestAnimationFrame(game.loop); });
