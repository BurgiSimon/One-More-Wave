// SOUND. Everything you hear is synthesised: audio/kitchen.js cooks the raw
// sounds, audio/bank.js serves them, audio/mixer.js is the desk, audio/surf.js
// the water, audio/field.js where every wave is heard from, and audio/music.js
// the band. This file wires them to the game and looks after the browser's audio
// context.
import { Bank, SURF, FIRST, openers, band } from './audio/bank.js';
import { Mixer } from './audio/mixer.js';
import { Surf } from './audio/surf.js';
import { Music } from './audio/music.js';
import { SCORES } from './audio/scores.js';
import { GAP } from './wave.js';

const sat = (v) => (v < 0 ? 0 : v > 1 ? 1 : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); }, num = (v, d = 0) => (Number.isFinite(v) ? v : d), taper = (v) => v * v; // sliders feel even with a square law
const TRIM = { music: 0.8, sfx: 1.35 }; // the balance between the band and the sea

export class Audio {
  constructor(game, { ctx = null } = {}) {
    this.game = game; this.ready = false; this.paused = false; this.hidden = false; this.ctx = null; this.dead = false;
    this._v = 1; this._m = 1; this._s = 1; this.st = { level: 0, tube: 0, airUp: 0, duck: 0, calm: false, title: true, sfx: 1, amb: 1, fx: 1, sea: 0, omen: 0, haven: 0, deep: 0, dt: 0 }; this.level = 0; this.riding = 1; this._free = 0; this._been = new Map(); this._since = 0; this._last = -1; this._spin = 0;
    this.bank = new Bank(); this._given = ctx; this._bus();
    // wake on any gesture: browsers hand out sound only then, and phones take it
    // back whenever they like (calls, lock screen), so keep listening
    if (!ctx && typeof addEventListener === 'function') {
      const wake = () => { if (!this.dead && (!this.ctx || this.ctx.state !== 'running') && !document.hidden) this.unlock(); }; for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, wake, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => this._visible(!document.hidden)); addEventListener('pagehide', () => this._visible(false)); addEventListener('pageshow', () => this._visible(true));
      setTimeout(() => this._order(), 120); // let the first frames of the game through, then start cooking
    }
  }
  _order() { if (this._ordered) return; this._ordered = true; const s = SCORES[this.game.env?.name] || SCORES.golden; const b = band(s), late = (n) => n === 'loop/foam' || n === 'loop/shore' || n === 'room/spring' || n.startsWith('pad/air'); this.bank.want(FIRST); this.bank.want(openers(s)); this.bank.want(b.filter((n) => n.startsWith('inst/' + s.rider) || n.startsWith('inst/bass') || n.startsWith('drum/'))); this.bank.want(['room/hall', 'room/tube', ...SURF.filter((n) => !late(n))]); this.bank.want(b.filter((n) => !late(n))); this.bank.want(SURF); this.bank.want(b); }

  // Call from a click or key press. Never throws; safe to call again and again.
  async unlock() {
    if (this.dead) return; this._order();
    try {
      if (!this.ctx) { // must happen synchronously inside the gesture for Safari
        const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!this._given && !C) { this.dead = true; return; }
        this.ctx = this._given || new C({ latencyHint: 'interactive' }); this._open();
      }
      const c = this.ctx; if (this._given || c.state === 'running' || c.state === 'closed') return; if (this.hidden) return;
      const p = c.resume(); try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(c.destination); s.start(0); } catch { /* old iOS nudge, optional */ }
      await Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
    } catch (e) { if (!this.mix) { this.dead = true; this.ready = false; } }
  }
  _open() {
    this.mix = new Mixer(this.ctx, this.bank); this.surf = new Surf(this.mix, this.bank, this.game.quality?.high !== false); this.band = new Music(this.mix, this.bank, this.log); this.ready = true;
    // the clock that keeps the band going when frames stop (pause menu, a stall)
    if (!this._given) this.timer = setInterval(() => { if (this.ctx.state === 'running' && this.ctx.currentTime - this._last > 0.09) this._tick(0.1); }, 60);
  }
  _visible(v) { // a background tab fades to silence and then sleeps
    this.hidden = !v; clearTimeout(this._sleep); const c = this.ctx; if (!c) return;
    if (!v) { this.mix.out.gain.setTargetAtTime(0, c.currentTime, 0.12); this.mix.d.out.v = 0; this._sleep = setTimeout(() => { if (this.hidden) c.suspend?.().catch(() => {}); }, 700); }
    else { c.resume?.().catch(() => {}); this.mix.d.out.at = -1; }
  }

  get volume() { return this._v; } get music() { return this._m; } get sfx() { return this._s; }
  setVolume(v) { this._v = sat(num(v, 1)); } setMusic(v) { this._m = sat(num(v, 1)); } setSfx(v) { this._s = sat(num(v, 1)); }
  setPaused(p) { this.paused = !!p; }

  // ------------------------------------------------------------------ events
  _bus() {
    const b = this.game.bus; if (!b?.on) return; const on = (n, f) => b.on(n, (e) => { if (!this.ready || this.paused || this.hidden) return; try { f(e || {}, this.ctx.currentTime, this.band, this.surf); } catch (x) { if (!this._warned) { this._warned = true; console.warn('audio:', n, x); } } });
    on('carve', (e, t, m, s) => { s.carve(e); const p = sat((num(e.power, 0.4) - 0.3) / 0.6); m.turn(t, (this.game.rider.pocket > 0.3 ? e.dir * this.game.rider.side : e.dir) >= 0, 0.42 + 0.26 * p); }); // toward the wave takes the lower line, off the top the upper
    on('carveEnd', (e, t, m, s) => s.carveEnd({ power: num(e.power), time: num(e.time), dir: e.dir }));
    on('snap', (e, t, m, s) => { const p = num(e.power, 0.5); s.snap({ ...e, power: p }); m.accent(t, p); });
    on('cutback', (e, t, m, s) => { s.cutback({ power: num(e.power, 0.6) }); m.step(t, -2, 0.5); });
    on('floater', (e, t, m, s) => { s.floater(); m.step(t, 1, 0.5); });
    on('pump', (e, t, m, s) => { const q = num(e.q), c = num(e.charge); s.pump({ q, charge: c }); if (q * c > 0.6) m.step(t, -3, 0.42); });
    on('launch', (e, t, m, s) => { s.launch({ speed: num(e.speed, 10), pop: num(e.pop), open: !!e.open }); m.launch(t); this._spin = 0; this._over = !!e.open; });
    on('pop', (e, t, m, s) => s.pop({ pop: num(e.pop, 0.5) }));
    on('grab', (e, t, m, s) => { s.grab(); m.step(t, 2, 0.42); });
    on('land', (e, t, m, s) => { // weight: how hard, and from how high. Flat water stops you far more suddenly than a face does
      const r = this.game.rider, w = e.open ? sat(0.12 + 0.34 * sat((num(e.impact, 8) - 5) / 10) + 0.42 * sat(num(e.peak, 2) / 6)) : sat(0.2 + 0.45 * sat((num(e.impact, 2.4) - 1) / 3.2) + 0.4 * sat(num(e.peak, 3) / 6)); s.land(w, !!e.open, sat(-3 * num(r.vel?.y) / Math.max(5, num(r.speed, 10)))); m.land(t, w);
    });
    on('tubeEnter', (e, t, m) => { m.inTube = true; });
    on('tubeExit', (e, t, m, s) => { s.tubeExit({ time: num(e.time, 1) }); m.inTube = false; this._out = true; });
    on('wipeout', (e, t, m, s) => { s.wipeout(); m.dunk(); });
    on('resurface', (e, t, m, s) => { s.resurface(); m.surface(t); });
    on('moment', (e, t, m) => { const p = num(e.power, 0.5), [shape, gap] = figure(e.name || ''); m.flourish(t, shape, 0.42 + 0.4 * p, gap); });
    on('place', (e, t, m) => { const p = e.place || {}, now = this.ctx.currentTime, was = this._been.get(p.id); this._been.set(p.id, now); this._since = now; if (was === undefined || now - was > 90) m.arrive(t, p.kind); });
    on('life', (e, t, m) => m.sighting(t, e.kind, e.p ? this._where(e.p).pan : undefined)); on('lifeSplash', (e, t, m, s) => s.lifeSplash(e, this._where(e.p))); on('greenFlash', (e, t, m) => m.glow(t));
    on('lifeGreet', (e, t, m, s) => { if (e.p) { if (e.kind === 'flock') s.cries(e.p); else if (e.kind === 'fluke') { s.fluke(e.p); m.sighting(t, 'hello fluke', this._where(e.p).pan); } else m.sighting(t, 'hello ' + e.kind, this._where(e.p).pan); } });
    on('closeout', (e, t, m, s) => { const w = this.game.wave; if (Number.isFinite(e.x) && w) s.closeout(e.x, w.k * GAP - 2); });
    b.on('start', () => { this._hello = true; });
  }

  // --------------------------------------------------------------- per frame
  update(dt) { if (this.ready && (this._given || this.ctx.state === 'running')) this._tick(dt); }
  _tick(dt) {
    try { this._work(Math.min(dt, 0.1)); } catch (x) { if (!this._warned) { this._warned = true; console.warn('audio:', x); } }
  }
  _work(dt) {
    const g = this.game, now = this.ctx.currentTime, r = g.rider, m = this.mix, d = m.d, st = this.st, gap = this._last < 0 ? 0.016 : now - this._last; this._last = now; this._gap = Math.max(gap, (this._gap || 0) * 0.97); m.rooms();
    // hop to the tune of the hour once its players are ready
    this.band.setMood(g.env?.name || 'golden');
    if (!this.band.on) this.band.start(now + 0.12); else if (this._hello) { this._hello = false; this.band.flourish(now, [0, 1, 2, 4], 0.6, 1); }
    const title = g.mode === 'title'; this._energy(dt, now, g, r, title); st.dt = dt; st.title = title; st.level = this.level; st.slow = sat(num(g.slow) / 0.42); st.calm = this.paused; const lens = sat(num(g.cam?.tube)) * (g.dir ? sat(num(g.dir.with)) : 1) * smooth(-22, -13, num(r?.d)); if (lens < 0.1) this._out = false; st.tube = Math.max(sat(num(r?.tube)), this._out ? 0 : 0.8 * lens); if (st.tube > 0.3 && !this._in) { this._in = true; if (!this.paused) this.surf.tubeEnter(); } else if (st.tube < 0.1) this._in = false; st.airUp = r?.mode === 'air' ? sat(num(r.airPeak) / 5) : 0; st.sfx = this.paused ? 0 : title ? 0.45 : 1; st.fx = this.paused ? 0 : 1; st.amb = this.paused ? 0.55 : title ? 1.5 : 1;
    if (r) { this.surf.update(now, dt, r, g, st); if (!this.paused) this._follow(now, r); }
    this.band.update(now, st); this.band.pump(now, Math.min(1, 0.16 + 2.2 * this._gap));
    // the desk
    const under = r?.mode === 'under' && !this.paused; d.sea.to(under ? 360 : m.top, now, under ? 0.045 : 0.11); d.tube.to(Math.max(0.34 * st.tube, 0.16 * num(this.surf.cave)) * (this.paused ? 0 : 1), now); d.sfxLP.to(st.tube > 0.05 ? m.top + (3400 - 1500 * sat(-num(r?.d) / 11) - m.top) * Math.min(1, st.tube * 1.2) : m.top, now, st.tube > 0.5 ? 0.12 : 0.05);
    d.music.to(TRIM.music * taper(this._m) * (under ? 0.6 : 1) * (1 - 0.22 * this.surf.duck) * (st.pulse || 1) * (1 - 0.2 * st.tube) * (1 - 0.34 * st.sea), now, this.surf.duck > 0.25 ? 0.03 : 0.1); d.sfx.to(TRIM.sfx * taper(this._s), now); d.tubeRet.to(0.5 + 0.5 * taper(this._s), now); d.out.to(this.hidden ? 0 : taper(this._v) * (this.paused ? 0.7 : 1), now, this.paused ? 0.35 : 0.14);
  }
  // How much is going on. Riding, the band follows flow with a little extra in the pocket; in the open it
  // relaxes to a few players and stays there. Quick to arrive with a wave, slow to let one go.
  _energy(dt, now, g, r, title) {
    // (flying over a line that happens to break nearby is not riding it)
    const st = this.st, L = sat(num(g.flow?.level)), W = r?.mode === 'air' && this._over ? 0 : g.dir ? sat(num(g.dir.with)) : 1; this.riding += (W - this.riding) * (1 - Math.exp(-dt * (W > this.riding ? 1.3 : 0.3))); st.sea = title ? 0 : 1 - this.riding;
    const want = title ? Math.min(L, 0.12) : lerp(0.05 + Math.min(0.4 * L, 0.1), sat(L + 0.03 * num(r?.pocket) + 0.05 * num(r?.tube)), this.riding); this.level += (want - this.level) * (1 - Math.exp(-dt * 1.5));
    // where we are: close to land or over a bank the choir comes in and slowly steps back again; deep water has a floor of its own
    let haven = 0, deep = 0; if (g.world && !title) for (let i = 0; i < 4; i++) { const p = g.world.near[i]; if (!p) break; if (p.kind === 'deep') deep = Math.max(deep, smooth(p.r, 0.5 * p.r, p.dist)); else haven = Math.max(haven, smooth(p.reach, 0.6 * p.reach, p.dist)); }
    st.haven = haven * (0.35 + 0.65 * Math.exp(-Math.max(0, now - this._since - 25) / 30)); st.deep = deep;
  }
  _where(p) { const e = this.surf.ear; if (!p) return { d: 20, pan: 0 }; e.hear(p.x, p.z); return { d: e.d, pan: Math.max(-0.7, Math.min(0.7, e.side)) }; }
  // the parts of a trick that have no event of their own
  _follow(now, r) {
    if (r.mode === 'air') { const q = Math.floor(Math.abs(num(r.spin)) / Math.PI + 0.3); if (q > this._spin && this._spin < 7) { this._spin = q; this.band.step(now, 1, 0.42 + 0.04 * q); } } // one note per half turn: a spin is a rising run
    // a wave picks you up after a while out in the open
    const W = this.game.dir ? num(this.game.dir.with) : 1; if (W < 0.25) this._free += Math.min(0.1, now - (this._at ?? now)); this._at = now; if (W > 0.6 && r.mode === 'ride' && r.pocket > 0.5) { if (this._free > 3.5 && this.game.mode !== 'title') { this.surf.caught(); this.band.caught(now); } this._free = 0; }
  }
}

// each kind of move has its own little figure (steps up the chord, note spacing)
function figure(name) {
  if (/covered/i.test(name)) return [[0, 2, 4], 1]; if (/room|tube/i.test(name)) return [[0, 1, 2, 3, 4, 6], 1]; if (/round|cutback/i.test(name)) return [[4, 3, 1, 0], 1]; if (/lip/i.test(name)) return [[1, 2, 4], 1]; if (/turn/i.test(name)) return [[2, 3], 1]; if (/float/i.test(name)) return [[2, 3, 2], 2];
  if (/flip/i.test(name)) return [[0, 3, 2, 5], 1]; if (/540|720|900|1080|1260|rotation/.test(name)) return [[0, 1, 3, 2, 4], 1]; if (/360/.test(name)) return [[0, 2, 1, 3], 1]; if (/reverse/i.test(name)) return [[2, 1, 3], 1]; return [[0, 2, 4], 2];
}
