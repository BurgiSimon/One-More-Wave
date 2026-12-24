// INPUT. Keyboard, mouse, touch and gamepad all reduce to {steer, hold, pitch}.
// ---------------------------------------------------------------------------
// Rules that keep it feeling good:
//  - the device you touched last steers; "hold" is accepted from any device
//  - whatever wakes the game (Paddle out, Resume, taking over from the autopilot)
//    never doubles as a move: a hold must be released once before it counts, and
//    an absolute device like the mouse fades in from neutral
//  - steering is the board's own: right turns right, whichever way it points. Out on
//    open water a turn can be held for as long as you like, and a hand that rests
//    near the middle means straight ahead
//  - in the air the vertical axis flips, but only if it was moved *after* take-off,
//    so crouching with Down through the lip stays a crouch
import { clamp, damp, smooth } from './mathx.js';

const L = ['ArrowLeft', 'KeyA'], R = ['ArrowRight', 'KeyD'], UP = ['ArrowUp', 'KeyW'], DN = ['ArrowDown', 'KeyS'], H = ['Space', 'ShiftLeft', 'ShiftRight', 'KeyJ'];
const GAME_KEYS = new Set([...L, ...R, ...UP, ...DN, ...H]);
const AUTO_AFTER = 25; // main.js hands over to the autopilot after this many idle seconds
const CRUISE = 0.35;   // out at sea they pass more slowly: hands off is how you ride to an island
const curve = (v, dead, full, pow) => { const a = Math.abs(v); return a <= dead ? 0 : Math.sign(v) * Math.min(1, (a - dead) / (full - dead)) ** pow; };

export class Input {
  constructor(game) {
    this.game = game;
    this.steer = 0; this.hold = false; this.pitch = 0; this.kind = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys'; this.idle = 0;
    this.haptics = true;
    this.watching = false;   // "Just watch": autopilot until any input
    this.k = new Map(); this.seq = 0; this.airSeq = 0; this.wasAir = false; this.sinceKey = 9;
    this.block = false;      // true while a hold that began as a wake-up press is still down
    this.mouse = { x: 0, y: 0, c: null, down: false, inside: true, travel: 0, armed: false, gain: 0, wheel: 0, rest: 0, out: 9, last: 0 };
    this.touches = [];       // {id, x0, y0, x, y, ya, age, role: 'steer'|'hold'|'maybe', pull}
    this.pad = { on: false, steer: 0, hold: false, pitch: 0, prev: 0, edge: 0, padY: 0 };
    this.watchT = 0;
    this._listen(); this._feel();
  }

  get playing() { return this.game.mode === 'play' && !this.game.paused; }
  get open() { const r = this.game.rider; return r.pocket < 0.3 && !(this.game.dir?.with > 0.5); }   // nobody is riding a wave just now

  // --- lifecycle, called by the UI ---------------------------------------
  // Start or resume: forget what was held, and require a fresh press.
  settle() { this.touches.length = 0; this.mouse.down = false; this.mouse.armed = false; this.mouse.c = null; this.mouse.gain = 0; this.mouse.travel = 0; this.mouse.wheel = 0; this.block = true; this.steer = 0; this.idle = 0; }
  release() { this.k.clear(); this.touches.length = 0; this.mouse.down = false; this.mouse.wheel = 0; }
  watch() { this.release(); this.watching = true; this.watchT = 0; this.idle = 1e9; this.mouse.travel = 0; }

  // Any genuine input lands here first.
  _real(kind) {
    if (this.idle > AUTO_AFTER || this.watching) { const w = this.watching; this.watching = false; this.settle(); this.game.ui?.onWake?.(w); }
    if (kind && kind !== this.kind) { this.kind = kind; if (kind === 'mouse') { this.mouse.armed = false; this.mouse.c = null; this.mouse.gain = 0; } }
    this.idle = 0;
  }

  _listen() {
    const g = this.game, el = g.canvas;
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) { this.k.clear(); return; }
      if ((e.code === 'Escape' || e.code === 'KeyP') && (g.mode === 'play' || g.paused)) {
        if (e.repeat) return; e.preventDefault(); if (this.watching) this._real('keys'); else g.setPaused(!g.paused); return;
      }
      if (g.paused) return;                                    // the menu is ordinary HTML: leave its keys alone
      const onButton = e.target instanceof HTMLButtonElement;
      if (g.mode === 'title') {
        if ((e.code === 'Space' || e.code === 'Enter') && !onButton && !e.repeat) { e.preventDefault(); this.kind = 'keys'; g.start(); if (e.code === 'Space') this.k.set('Space', ++this.seq); }
        else if (GAME_KEYS.has(e.code)) { this.kind = 'keys'; if (e.code.startsWith('Arrow')) e.preventDefault(); }
        return;
      }
      if (!GAME_KEYS.has(e.code)) return;
      if (onButton && e.code === 'Space') return;
      e.preventDefault(); if (e.repeat) { if (!this.k.has(e.code) && this.idle < 1) this.k.set(e.code, ++this.seq); return; }
      // flipping with W/S or holding with a key while the mouse steers is a fine way to play
      const steerKey = L.includes(e.code) || R.includes(e.code);
      this._real(this.kind === 'mouse' && !steerKey && this.mouse.armed ? null : 'keys');
      this.k.set(e.code, ++this.seq); this.sinceKey = 0;
    });
    addEventListener('keyup', (e) => { this.k.delete(e.code); if (e.key === 'Meta') this.k.clear(); });
    const drop = () => this.release();
    addEventListener('blur', drop);
    // a hidden tab stops the clock: greet people with the menu, not with a half-finished turn
    document.addEventListener('visibilitychange', () => { if (document.hidden) { drop(); if (this.playing) g.setPaused(true); } });

    // --- mouse: window-level moves, so the menu button does not eat the steering
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') { const t = this._touch(e.pointerId); if (t) { t.x = e.clientX; t.y = e.clientY; } return; }
      const m = this.mouse, dx = e.clientX - m.x, dy = e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; m.inside = true; if (!dx && !dy) return; m.rest = 0;
      m.travel += Math.min(80, Math.abs(dx) + 0.5 * Math.abs(dy)); if (!this.playing) return;
      if (m.c === null) m.c = m.x - dx; else { const to = innerWidth / 2 - m.c, k = 0.35 * Math.abs(dx); m.c += clamp(to, -k, k); }
      if (this.watching) { if (this.watchT > 1.2 && m.travel > 60) this._real('mouse'); return; }
      if (this.kind === 'mouse') { if (m.travel > 10) { this._real(); m.armed = true; } }
      else if (this.kind !== 'touch' && m.travel > 110 && this.sinceKey > 1.4 && !this.k.size) this._real('mouse');
    });
    document.documentElement.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { this.mouse.inside = false; this.mouse.out = 0; } });
    addEventListener('wheel', (e) => { if (!this.playing || e.ctrlKey) return; this._real(); this.mouse.wheel = clamp(this.mouse.wheel + Math.sign(e.deltaY) * 0.3, -0.75, 0.75); }, { passive: true });

    el.addEventListener('click', () => { if (g.paused) g.setPaused(false); });
    el.addEventListener('pointerdown', (e) => {
      if (!this.playing) return;
      if (e.pointerType === 'mouse') { this._real('mouse'); this.mouse.down = true; this.mouse.x = e.clientX; try { el.setPointerCapture(e.pointerId); } catch { /* already gone */ } return; }
      this._real('touch');
      const turned = this.touches.find((t) => t.turned); if (turned && e.clientX < turned.x) { turned.role = 'hold'; turned.turned = false; }   // the left thumb is back: the right one only holds again
      const early = this.touches.find((t) => t.role === 'maybe'); if (early) early.role = e.clientX < early.x ? 'hold' : 'steer';   // both thumbs came down together: the left one steers, whichever was first
      const steering = this.touches.some((t) => t.role !== 'hold'), holding = this.touches.some((t) => t.role === 'hold');
      const role = steering ? 'hold' : holding || e.clientX < innerWidth * 0.46 ? 'steer' : 'maybe';
      this.touches.push({ id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, ya: e.clientY, xr: e.clientX, rest: 0, age: 0, alone: 0, lone: !this.touches.length, role, pull: false, turned: false });
    });
    const up = (e) => { if (e.pointerType === 'mouse') { this.mouse.down = false; return; } const i = this.touches.findIndex((t) => t.id === e.pointerId); if (i >= 0) this.touches.splice(i, 1); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    // no callouts, magnifier, pinch or double-tap zoom while a thumb is on the water
    const still = (e) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', still, { passive: false }); el.addEventListener('touchmove', still, { passive: false });
    document.addEventListener('gesturestart', still); document.addEventListener('selectstart', (e) => { if (!g.paused) e.preventDefault(); });
  }
  _touch(id) { for (let i = 0; i < this.touches.length; i++) if (this.touches[i].id === id) return this.touches[i]; return null; }

  // --- small physical answers: controller rumble, phone ticks ------------
  _feel() {
    const b = this.game.bus;
    b.on('land', (e) => this.buzz(10 + 10 * Math.min(1, e.peak / 4), 0.25 + 0.5 * Math.min(1, e.peak / 4), 0.3, 130 + 40 * Math.min(4, e.peak)));
    b.on('snap', (e) => this.buzz(6 + 8 * e.power, 0.1 + 0.3 * e.power, 0.35 + 0.4 * e.power, 110));
    b.on('pump', (e) => { if (e.q * e.charge > 0.6) this.buzz(7, 0.12, 0.18, 70); });
    b.on('launch', (e) => this.buzz(8, 0.1 + 0.2 * Math.min(1, e.up / 12), 0.35, 90)); b.on('tubeExit', (e) => { if (e.time > 1.2) this.buzz(16, 0.3, 0.5, 340); });
    b.on('tubeEnter', () => this.buzz(8, 0.22, 0.08, 420));
    b.on('wipeout', () => this.buzz(18, 0.5, 0.2, 260));
  }
  buzz(tick, strong, weak, ms) {
    if (!this.haptics || this.game.zen > 0.5 || this.game.mode !== 'play') return;
    try {
      if (this.kind === 'touch') { if (tick) navigator.vibrate?.(Math.round(tick)); }
      else if (this.kind === 'pad') this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
    } catch { /* haptics are a bonus */ }
  }
  get canBuzz() { return this.kind === 'pad' || (typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches); }

  // --- gamepad: polled, also by the menu while the world is paused --------
  pollPad() {
    const P = this.pad; P.edge = 0; P.on = false; let gp = null;
    let list = null; if (!this.noPad) try { list = navigator.getGamepads?.(); } catch { this.noPad = true; } // a frame may not be allowed to look
    if (list) for (let i = 0; i < list.length; i++) if (list[i]?.connected && list[i].mapping === 'standard') { gp = list[i]; if (gp.timestamp > (this.gp?.timestamp || 0)) break; }
    this.gp = gp; if (!gp) { P.steer = P.pitch = 0; P.hold = false; P.prev = 0; return P; }
    const b = gp.buttons, on = (i) => !!b[i] && (b[i].pressed || b[i].value > 0.35), ax = gp.axes;
    let bits = 0; for (let i = 0; i < Math.min(17, b.length); i++) if (on(i)) bits |= 1 << i;
    // the stick doubles as a d-pad for menus
    if (ax[1] < -0.6) bits |= 1 << 17; if (ax[1] > 0.6) bits |= 1 << 18; if (ax[0] < -0.6) bits |= 1 << 19; if (ax[0] > 0.6) bits |= 1 << 20;
    P.edge = bits & ~P.prev; P.prev = bits;
    P.steer = curve(ax[0] || 0, 0.15, 0.95, 1.25) || (on(15) ? 1 : 0) - (on(14) ? 1 : 0);
    P.hold = on(0) || on(7) || on(5) || on(6);
    // flips live on the right stick; the left stick's vertical works too, once it has been re-centred in the air
    const ly = curve(ax[1] || 0, 0.55, 0.95, 1); if (!this.wasAir) P.padY = ly; else if (!ly) P.padY = 0;
    P.pitch = curve(ax[3] || 0, 0.3, 0.9, 1) || (on(13) ? 1 : 0) - (on(12) ? 1 : 0) || (P.padY ? 0 : ly);
    P.on = !!(P.steer || P.pitch || P.hold || P.edge); return P;
  }

  _last(codes) { let s = 0; for (let i = 0; i < codes.length; i++) s = Math.max(s, this.k.get(codes[i]) || 0); return s; }

  update(dt) {
    if (!(dt > 0)) dt = 0; // a first frame can arrive with a clock that ran backwards
    const open = this.open; this.idle += open && this.idle < AUTO_AFTER ? dt * CRUISE : dt; this.sinceKey += dt; this.watchT += dt;
    const g = this.game, air = g.rider.mode === 'air', m = this.mouse; if (air && !this.wasAir) this.airSeq = this.seq; this.wasAir = air;
    m.travel *= Math.exp(-2.2 * dt);

    const P = this.pollPad();
    if (P.on) {
      if (g.mode === 'title') { if (P.edge & (1 | 1 << 9)) { this.kind = 'pad'; g.start(); } }
      else if (P.edge & (1 << 9) && !this.watching) { this._real('pad'); g.setPaused(true); return this; }
      else if (P.hold || P.edge || Math.abs(P.steer) > 0.12 || P.pitch) this._real('pad');
    }

    let s = 0, h = false, p = 0;
    // keyboard: the newest of left/right wins, so rolling from one to the other never stalls
    const l = this._last(L), r = this._last(R), dn = this._last(DN), upk = this._last(UP); let ks = l || r ? (r > l ? 1 : -1) : 0;
    if (this._last(H) || (dn && !(air && dn > this.airSeq))) h = true;
    if (air) { if (dn > this.airSeq) p = 1; if (upk > this.airSeq && upk > dn) p = -1; }
    if (this.k.size) this.idle = 0;

    if (this.kind === 'keys') s = ks;
    else if (this.kind === 'mouse') {
      m.gain = damp(m.gain, m.armed ? 1 : 0, 3.2, dt); m.rest += dt; m.out += dt; const off = ((m.x - (m.c ?? m.x)) / innerWidth) * 2;
      // the middle is wherever the hand comes to rest: a mouse left almost straight becomes straight, so nobody drifts in circles
      if (open && m.c !== null && m.rest > 0.35 && Math.abs(off) < 0.11) m.c = damp(m.c, m.x, 1.8, dt);
      if (m.inside || m.down) s = m.last = curve(off, 0.05, 0.62, 1.3) * m.gain;
      else if (open) s = m.last * smooth(4.5, 3, m.out);   // a long turn may run off the edge of the window and still be a turn
      if (m.wheel) { if (air && Math.abs(m.wheel) > 0.05) p = Math.sign(m.wheel); m.wheel -= Math.sign(m.wheel) * Math.min(Math.abs(m.wheel), dt); }
    } else if (this.kind === 'pad') { s = P.steer; if (P.pitch) p = P.pitch; }
    else if (this.kind === 'touch') { this._thumbs(dt, air); s = this.ts; h = h || this.th; if (this.tp) p = this.tp; }
    if (m.down) { h = true; this.idle = 0; } if (P.hold) h = true;

    if (this.block && !h) this.block = false;
    this.hold = h && !this.block; this.pitch = p;
    // Keys are on/off, so give them an analogue edge: quick to bite, quicker to swap rails, a touch softer to let go.
    const rate = this.kind === 'keys' ? (s === 0 ? 13 : s * this.steer < 0 ? 26 : 16) : this.kind === 'touch' ? 26 : 30;
    this.steer = damp(this.steer, s, rate, dt); if (Math.abs(this.steer) < 0.004) this.steer = 0; if (Math.abs(s - this.steer) < 0.01) this.steer = s;
    return this;
  }

  // Touch. One thumb is enough: drag sideways to steer, pull down to hold, flick up to let go.
  // Two thumbs: one steers, the other presses anywhere to hold.
  _thumbs(dt, air) {
    const span = clamp(Math.min(innerWidth, innerHeight) * 0.15, 46, 72); let s = 0, h = false, p = 0; const T = this.touches;
    let steerer = T[0]; for (let i = T.length - 1; i >= 0; i--) if (T[i].role === 'steer' || (T[i].role === 'maybe' && steerer.role === 'hold')) steerer = T[i];
    for (let i = 0; i < T.length; i++) {
      const t = T[i]; this.idle = 0; t.age += dt; t.alone = T.length === 1 ? t.alone + dt : 0; if (t.role === 'hold' && !t.lone && t.age > 0.14 && t.alone < 0.2) t.x0 = t.x; const dx = t.x - t.x0;
      // a lone thumb on the right: a still press is a hold, setting off soon is steering
      if (t.role === 'maybe') { if (Math.abs(dx) > 9) t.role = 'steer'; else if (t.age > 0.06) t.role = 'hold'; }
      else if (t.role === 'hold' && t.lone && t.age < 0.6 && T.length === 1 && Math.abs(dx) > 12) t.role = 'steer';   // a calm hand takes half a second over a drag, and must not end up holding all the way
      else if (t.role === 'hold' && t.alone > 0.2 && Math.abs(dx) > 26) { t.role = 'steer'; t.turned = t.pull = true; t.y0 = t.y - span * 0.9; } // one-handed: the holding thumb may steer as well, and still holds until it moves up
      if (t.role === 'hold') h = true;
      if (t !== steerer) continue;
      // a thumb that came down close to the edge of the glass gets its full turn in the room it has
      const room = Math.min(span, Math.max(24, (dx < 0 ? t.x0 : innerWidth - t.x0) - 10)); s = curve(dx / room, 0.07, 1, 1.15);
      const lim = room * 1.3; if (Math.abs(dx) > lim) t.x0 = t.x - Math.sign(dx) * lim;             // the anchor follows, so reversing is always short
      // as with the mouse: a thumb left almost straight out at sea becomes straight, so nobody drifts in circles
      if (Math.abs(t.x - t.xr) > 3) { t.xr = t.x; t.rest = 0; } else t.rest += dt; if (!air && t.rest > 0.35 && Math.abs(dx) < room * 0.24 && this.open) t.x0 = damp(t.x0, t.x, 1.8, dt);
      if (t.role !== 'steer') continue;
      t.y0 = Math.min(t.y0, t.y + span * 0.35); t.y0 = Math.max(t.y0, t.y - span * 1.2);
      const vy = (t.y - t.y0) / span; if (!t.pull && vy > 0.75 && vy > 0.45 * Math.abs(dx) / span) t.pull = true; else if (t.pull && vy < 0.45) t.pull = false;
      if (t.pull) h = true;
      if (!air || t.pull || this.game.rider.airT < 0.16) t.ya = t.y; else p = Math.min(0, curve((t.y - t.ya) / span, 0.5, 1, 1));   // down is always hold: on the water it loads the board, in the air it grabs it. Up flips.
    }
    this.ts = s; this.th = h; this.tp = p; this.steerer = steerer; this.span = span;
  }
}
