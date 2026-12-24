// GOVERNOR. Keeps the ride smooth by trading resolution for time.
//
// The picture is drawn at `scale` times the sharpest size this screen could use.
// We start from a sensible guess, look at the median frame time every
// half second or so, and move straight to the size the measurement asks for
// (cost follows pixel count, so the linear scale follows its square root).
//
//   too slow          -> step down at once
//   room to spare     -> step up, carefully, and remember a ceiling that failed
//   no use stepping   -> if two steps down changed nothing, the limit is not the
//                        GPU (a 30 fps battery cap, a slow main thread): give the
//                        sharpness back and leave it alone for a while
//
// Frame intervals can only say "slow enough to miss a refresh". Where the browser
// has GPU timers we ask the GPU itself, so a 60 Hz screen can also scale back up.
import { clamp } from './mathx.js';

const START_PIXELS = { desktop: 2.3e6, touch: 1.15e6 }; // the opening guess
const MIN_PIXELS = 0.32e6;                              // below this it stops being a picture
const GOAL = 15.2, SLOW = 19.5;                         // ms a frame: aim, and what counts as too slow
const WINDOW = 0.6;                                     // seconds per measurement

export class Governor {
  constructor(game, coarse) {
    this.game = game; this.budget = coarse ? START_PIXELS.touch : START_PIXELS.desktop;
    this.scale = 1; this.lite = false; this.ceiling = 1; this.ceilingAge = 0; this.settle = 2.2; // let the shaders compile first
    this.frames = new Float32Array(240); this.n = 0; this.t = 0; this.calm = 0; this.tries = []; this.hold = 0; this.held = 0; this.gpu = 0;
    this._timer(game.renderer.getContext());
  }
  // sharpest useful drawing buffer for this window, before scaling
  full() { const q = this.game.quality, d = Math.min(devicePixelRatio || 1, q.maxDpr); return [innerWidth * d, innerHeight * d]; }
  floor() { const [w, h] = this.full(); return Math.min(1, Math.sqrt(MIN_PIXELS / Math.max(1, w * h))); }
  // called on boot and whenever the window changes shape: keep the pixel count we know we can afford
  fit() { const [w, h] = this.full(); this.scale = clamp(Math.sqrt(this.budget / Math.max(1, w * h)), this.floor(), 1); this._clear(0.5); return this.scale; }
  _set(s) { const [w, h] = this.full(), was = this.scale; this.scale = clamp(s, this.floor(), 1); this.gpu *= (this.scale / was) ** 2; this.budget = this.scale * this.scale * w * h; this.game.resize(true); this._clear(0.35); }
  _clear(settle = 0) { this.n = 0; this.t = 0; this.settle = Math.max(this.settle, settle); }

  // one call per drawn frame, with the raw time since the last one
  frame(ms, dt) {
    this._poll(); if (document.hidden || ms > 400) { this._clear(0.5); return; }   // a tab switch is not a slow frame
    if (this.settle > 0) { this.settle -= dt; return; }
    if (this.n < this.frames.length) this.frames[this.n++] = ms; this.t += dt; this.ceilingAge += dt; if (this.hold > 0) this.hold -= dt;
    if (this.t < WINDOW || this.n < 10) return;
    const v = this.frames.subarray(0, this.n).sort(), ft = v[this.n >> 1]; this.ft = ft; this._clear(); this._judge(ft);
  }
  _judge(ft) {
    if (this.hold > 0) return;
    if (ft > SLOW) {
      this.calm = 0; const T = this.tries; T.push({ ft, scale: this.scale }); if (T.length > 4) T.shift();
      const a = T[0], down = a.scale / this.scale;
      if (T.length >= 3 && down > 1.3 && ft > a.ft * 0.93) { this.hold = 45 * 2 ** Math.min(4, this.held++); T.length = 0; this._set(a.scale); return; } // resolution is not the problem
      if (this.scale <= this.floor() + 1e-3) { if (!this.lite) this._lite(); return; }
      if (this.up) { this.ceiling = this.scale * 0.98; this.ceilingAge = 0; this.up = false; }                             // the last step up was one too many
      this._set(this.scale * clamp(Math.sqrt(GOAL / ft), 0.62, 0.93)); return;
    }
    // smooth again, but only by going soft: fewer fine layers buy sharpness back
    if (this.tries.length && this.scale < 0.6 && !this.lite) { this.tries.length = 0; this._lite(); return; }
    this.tries.length = 0; if (this.up && this.calm > 2) this.up = false; this.calm += 1; if (this.ceilingAge > 90) this.ceiling = 1;
    if (this.scale >= Math.min(1, this.ceiling) - 0.01) return;
    if (this.gpu > 0) { if (this.gpu < GOAL * 0.62 && this.calm >= 3) this._raise(clamp(Math.sqrt(GOAL * 0.8 / this.gpu), 1.04, 1.22)); }
    else if (ft < 12) { if (this.calm >= 3) this._raise(1.12); }
    else if (this.calm >= 12) this._raise(1.10);                                                                          // blind: try it and see
  }
  _raise(k) { this.up = true; this.calm = 0; this._set(Math.min(this.scale * k, this.ceiling)); }
  // out of resolution to trade: ask the modules to drop their finest layers, once
  _lite() { this.lite = true; this.game.setLite?.(true); this._clear(1.2); }

  // --- GPU timer, one query at a time, a few times a second
  _timer(gl) { try { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch { this.ext = null; } this.gl = gl; this.query = null; this.live = false; this.wait = 0; }
  begin() { if (!this.ext || this.query || this.wait-- > 0) return; const q = this.gl.createQuery(); if (!q) { this.ext = null; return; } this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); this.query = q; this.live = true; }
  end() { if (this.live) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.live = false; } }
  _poll() {
    if (!this.query || this.live) return; const gl = this.gl; if (!gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) return;
    if (!gl.getParameter(this.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6; if (ms > 0.05 && ms < 500) this.gpu = this.gpu ? this.gpu + (ms - this.gpu) * 0.3 : ms; }
    gl.deleteQuery(this.query); this.query = null; this.wait = 9;
  }
  lost() { this.query = null; this.live = false; this.gpu = 0; }
  restored() { this._timer(this.game.renderer.getContext()); this._clear(2); }
}
