// EVENING GLASS - boot and main loop.
import * as THREE from 'three';
import { clamp, damp, smooth } from './mathx.js';
import { Bus } from './bus.js';
import { Wave, U } from './wave.js';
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
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.08, 2000);
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setPixelRatio(1);
    this.gov = new Governor(this, coarse);

    this.wave = new Wave(); this.wave.peelX = -12;
    this.dir = new Director(this.wave, this.bus, (Date.now() & 0xffff) || 7);
    this.rider = new Rider(this.wave, this.bus); this.rider.reset(0, U.HIGH);
    this.auto = new Autopilot((Date.now() >> 3) & 0xffff);

    // the order matters: later modules read uniforms and hooks of earlier ones
    this.env = new Environment(this); this.ocean = new Ocean(this); this.surfer = new Surfer(this); this.fx = new FX(this);
    this.life = new Life(this); this.cam = new Cam(this); this.post = new Post(this); this.flow = new Flow(this);
    this.input = new Input(this); this.audio = new Audio(this); this.ui = new UI(this);

    this.gov.fit(); this.resize(); addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.gov.lost(); });
    this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.gov.restored(); });
    this.last = performance.now(); this.loop = this.loop.bind(this);
  }

  resize(keep = false) {
    if (!keep) this.gov.fit();
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), k = Math.min(devicePixelRatio || 1, this.quality.maxDpr) * this.gov.scale;
    const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    if (W === this._W && H === this._H) return; this._W = W; this._H = H;
    this.renderer.setSize(W, H, false); this.px = H; this.post.resize(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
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
    const wdt = this.wdt = dt * this.timeScale * (1 - this.slow);
    const n = Math.max(1, Math.ceil(wdt / STEP)), h = wdt / n;
    for (let k = 0; k < n; k++) { this.dir.step(h, r); r.step(h, c); }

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
    if (this.manual) return;
    if (this.paused) { this.ui.update(dt); this.render(); return; }
    this.tick(dt); this.render(); this.gov.frame(ms, dt);
  }
  // test and photo harness: step the world without drawing, then draw once
  advance(sec, fps = 60) { this.manual = true; const n = Math.round(sec * fps); for (let i = 0; i < n; i++) this.tick(1 / fps); this.render(); }
}

const game = new Game(); window.__surf = game; window.__env = ENV; requestAnimationFrame(game.loop);
