// HINTS. A friend in the water: one line at a time, at the moment it helps, and
// never again once you have done it.
//
//   on a wave     steer · pump, let go · climb, let go at the lip · spin, grab, flip ·
//                 the tube. When you have had a good ride: that you may leave it
//   at sea        swells are hills to fly off · any line stands up into a wave if you
//                 ride along it · one that is breaking dead ahead: turn along it · and
//                 both ways are open
//   lost?         after a long time without a wave somebody says where one is breaking
//
// This file decides what to say and when. It draws nothing, so it runs without a page.
import { wrapPi } from './mathx.js';
import { U } from './wave.js';

const ARROW = { right: 'M4 10h12M11 5l5 5-5 5', left: 'M16 10H4M9 5l-5 5 5 5', up: 'M10 16V4M5 9l5-5 5 5', down: 'M10 4v12M5 11l5 5 5-5' };
const cap = (k) => (ARROW[k] ? `<kbd class="cap"><span class="sr">${k} arrow</span><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="${ARROW[k]}"/></svg></kbd>` : `<kbd class="cap${k.length > 1 ? ' wide' : ''}">${k}</kbd>`);
export const withCaps = (s) => s.replace(/\{(\w+)\}/g, (_, k) => cap(k));

// <UP> and <DOWN> are toward the wave and away from it: right and left on a wave to the right, the other way round on a left.
const HINTS = {
  steer: { keys: '{<UP>} climbs the wave, {<DOWN>} drops', mouse: 'Move <UP> to climb, <DOWN> to drop', touch: 'Drag <UP> to climb, <DOWN> to drop', pad: 'Stick <UP> climbs, <DOWN> drops' },
  pump: { keys: 'Hold {Space} on the way down', mouse: 'Hold the button on the way down', touch: 'Pull down and hold on the drop', pad: 'Hold {A} on the way down' },
  letgo: { any: 'Let go at the bottom' },
  climb: { keys: 'Hold {Space} and head straight up', mouse: 'Hold and head straight up', touch: 'Pull down and head straight up', pad: 'Hold {A} and head straight up' },
  lip: { any: 'Let go at the lip' },
  spin: { keys: '{left} or {right} to spin, {Space} to grab', mouse: 'Move sideways to spin, press to grab', touch: 'Drag sideways to spin, pull down to grab', pad: 'Stick to spin, {A} to grab' },
  grab: { keys: 'Hold {Space} to grab the board', mouse: 'Hold the button to grab the board', touch: 'Pull down to grab the board', pad: 'Hold {A} to grab the board' },
  flip: { keys: '{up} or {down} to flip', mouse: 'Scroll to flip', touch: 'Swipe up to flip', pad: 'Right stick flips' },
  tube: { any: 'Stay still, let it cover you' },
  off: { keys: 'Keep holding {<DOWN>} to turn off the wave', mouse: 'Stay <DOWN> to turn off the wave', touch: 'Keep dragging <DOWN> to turn off the wave', pad: 'Keep the stick <DOWN> to turn off the wave' },
  cross: { any: 'Ride straight at a swell to fly off it' },
  lift: { keys: 'Hold {Space}, let go as the swell lifts you', mouse: 'Hold the button, let go as the swell lifts you', touch: 'Pull down, let go as the swell lifts you', pad: 'Hold {A}, let go as the swell lifts you' },
  catch: { keys: 'Turn {<ALONG>} along the wave to ride it', mouse: 'Move <ALONG>, along the wave, to ride it', touch: 'Drag <ALONG>, along the wave, to ride it', pad: 'Stick <ALONG>, along the wave, to ride it' },
  stand: { any: 'Ride along a swell’s face and it stands up' },
  ways: { any: 'Waves run to the <OTHER> as well' },
  lee: { any: 'No swell in the lee of the land' },
  call: { any: 'A wave is breaking <WHERE>' },
};
const AGAIN = { steer: 12, pump: 9, climb: 3, flip: 14, tube: 20, grab: 8, off: 24, cross: 13, lift: 6, catch: 8, stand: 12, ways: 45, call: 80 };   // seconds before the same hint may speak again
const STAY = { steer: 10, tube: 2.6, off: 5, cross: 5, lift: 4.5, catch: 3, stand: 5.5, ways: 5, lee: 5, call: 4.5 };                       // these say it once and are quiet, whether or not you do it
const MOST = { pump: 4, climb: 4, spin: 4, grab: 4, flip: 3, off: 4, cross: 3, lift: 5, catch: 5, stand: 4, ways: 2, lee: 1, call: 99 };                            // times in one session
const NOW = new Set(['letgo', 'lip', 'catch']);                                                             // the second half of a move must not wait its turn
const LOST = 38, ROAMING = 80;   // s without a wave before anybody mentions one; those who know how to find one are left in peace for longer

export class Hints {
  // el: where the line appears · learned: what this player has done before · save: called when that grows
  constructor(game, el, learned, save) {
    this.game = game; this.el = el; this.done = learned; this.save = save; this.seen = {}; this.last = {}; this.clock = 0; this.cur = null; this.t = 0; this.gap = -1.2; this.hush = false;
    this.upT = this.downT = 0;
    this.rode = 0; this.on = 0; this.free = 0; this.way = [0, 0]; this.k = null; this.calls = 0; this.other = ''; this.where = ''; this.along = 'right'; this._look = 0;
    const b = game.bus, me = () => game.ui.mine; let flew = false; // only what the player did counts, never a trick the autopilot began
    b.on('pump', (e) => { if (me() && e.q > 0.4) this.learn('pump'); });
    b.on('launch', (e) => { flew = me(); if (!flew) return; if (!e.open) this.learn('air'); else { this.learn('cross'); if (e.pop > 0.2) this.learn('lift'); } });
    b.on('land', (e) => { if (!me() || !flew) return; if (e.half > 0) this.learn('spin'); if (e.grabT > 0.18) this.learn('grab'); if (e.flips) this.learn('flip'); }); b.on('tubeExit', (e) => { if (me() && e.time > 1.8) this.learn('tube'); });
  }
  learn(k) { if (this.done[k]) return; this.done[k] = 1; this.save(); }

  // the one thing worth saying right now, or null
  want() {
    const g = this.game, r = g.rider, D = this.done; if (g.mode !== 'play' || g.zen > 0.5 || g.input.watching || r.mode === 'under') return null;
    if (r.mode === 'air') { if (r.airEta < 0.3 || !D.steer) return null; return !D.spin ? (r.airEta + r.airT > 0.9 ? 'spin' : null) : !D.grab ? 'grab' : !D.flip && r.airEta + r.airT > 1.3 ? 'flip' : null; }
    if (r.tube > 0.3) return D.tube ? null : 'tube';
    return r.pocket > 0.4 ? this._wave(r, D) : this._sea(r, D);
  }
  _wave(r, D) {
    if (!D.steer) return 'steer';
    const drop = r.th < -0.25 && r.u > U.LOW - 0.3;
    if (!D.pump) { if (r.holding && r.u < U.LOW + 1 && r.th < 0.3) return 'letgo'; if (drop && !r.holding && r.u > U.MID - 0.6) return 'pump'; if (drop && r.holding) return this.cur === 'pump' ? 'pump' : null; }
    else if (!D.air && r.d > 5 && r.tube < 0.1 && r.th > 0.45 && r.u > U.LOW) return r.holding ? 'lip' : r.u < U.HIGH ? 'climb' : null;
    // whoever knows the wave hears about the sea after one good ride, a beginner gets longer
    if (!D.off && this.rode > (D.pump && D.air ? 20 : 50) && this.gap > 4 && r.u < U.HIGH + 0.5 && r.steer * r.side < 0.3 && this.game.dir.barrelIn > 5) return 'off';
    return null;
  }
  _sea(r, D) {
    if (this.free < 2.2) return null;                                  // let them look round first
    if (!D.stand && this._meets(r)) return 'catch';
    if (this.cur === 'call') return 'call';
    const g = this.game, w = g.wave, across = Math.abs(Math.sin(r.th)) > 0.6, green = this.rode < 30 && !D.pump, seen = this.seen;   // green: turned off by accident in the first minute, so the way back comes first
    if (green && this.free > 3 && !this.calls && this._where(r)) return 'call';
    if (across && !(D.lift && D.stand)) { // what a swell is good for is worth saying two or three seconds before it arrives. How far is the next one, the way we are going?
      if (this.cur === 'lift' || this.cur === 'stand') return this.cur;
      const s = Math.sign(r.vel.z) || 1, k = r.k + (s > 0 ? (r.u > 14 ? 1 : 0) : r.u < 14 ? -1 : 0), m = (w.crestZ(r.x, k) - r.p.z) * s;
      if (m > 16 && m < 42 && w.height(r.x, k) > 0.9) { const ride = !D.stand && (green || D.lift || (seen.stand || 0) < (seen.lift || 0)); if (!ride) return 'lift'; if (w.dAt(r.x, k) > 90) return 'stand'; }
    }
    if (!D.cross && !across && this.free > 4) return 'cross';
    if (g.world && this.free > 16 && !D.lee && g.world.swell(r.x, r.p.z) < 0.3) return 'lee';
    if (D.stand && !D.ways && this.free > 6 && this.rode > 60) return 'ways';
    if (this.free > (D.stand ? ROAMING : LOST) && this.calls < 2 && this._where(r)) return 'call';
    return null;
  }
  // Heading straight for a wave that is standing up, two or three seconds away? Whoever has not caught one out here would sail over the top of it.
  _meets(r) {
    const w = this.game.wave, k = r.k + (r.u > 14 ? 1 : 0), vz = r.vel.z, m = vz > 4 ? w.crestZ(r.x, k) - r.p.z : 0; if (m < 13 || m > 40) return false;
    const x = r.x + (r.vel.x * m) / vz, d = w.dAt(x, k); if (w.height(x, k) < 2.8 || d < 0 || d > 90) return false;
    this.along = wrapPi((w.sideAt(x, k) > 0 ? 0 : Math.PI) - Math.atan2(vz, r.vel.x)) > 0 ? 'right' : 'left'; return true;
  }
  // Which way to look for the nearest wave that has stood up, seen from the board.
  _where(r) {
    if (this.clock < this._look) return false; this._look = this.clock + 0.7;
    const g = this.game, w = g.wave; let best = 260, at = null;
    for (const [k, L] of w.breaks) for (const b of L) if (b.amp > 0.8 && !b.dying) for (let s = -1; s < 2; s += 2) { const x = b.curl(s) + s * 14, z = w.crestZ(x, k), q = Math.hypot(x - r.p.x, z - r.p.z); if (q > 30 && q < best && w.height(x, k) > 2.6) { best = q; at = { b, s, k }; } }
    if (!at) return false; this.mark = at; this.where = this._bearing(r); return true;
  }
  // The words follow the board while they are on screen: turn until it says ahead. Swinging past it changes nothing any more.
  _bearing(r) {
    const { b, s, k } = this.mark; if (b.dying || !(s > 0 ? b.hasB : b.hasA)) return this.where; const x = b.curl(s) + s * 14, a = wrapPi(Math.atan2(this.game.wave.crestZ(x, k) - r.p.z, x - r.p.x) - Math.atan2(r.vel.z, r.vel.x)), m = Math.abs(a);   // + = to the rider's right
    return m < 0.6 ? 'ahead' : m > (this.cur === 'call' && this.where === 'behind you' ? 2.2 : 2.5) ? 'behind you' : a > 0 ? 'on your right' : 'on your left';
  }
  // what the player has found out by doing it
  _watch(dt) {
    const g = this.game, r = g.rider, i = g.input; if (!g.ui.mine || r.mode === 'under') { this.k = r.k; return; }
    if (!this.done.steer && i.idle < 1 && r.mode === 'ride') { if (i.steer > 0.5) this.upT += dt; if (i.steer < -0.5) this.downT += dt; if (this.upT > 0.35 && this.downT > 0.35) this.learn('steer'); }
    if (r.pocket > 0.6 && g.dir.with > 0.5) {
      this.rode += dt; this.on += dt; const s = r.side > 0 ? 0 : 1; this.way[s] += dt; if (this.way[0] > 2 && this.way[1] > 2) this.learn('ways');
      if (this.on > 1.2) { if (this.free > 3) this.learn('stand'); this.free = 0; this.calls = 0; }
    } else if (r.pocket < 0.25) { this.on = 0; this.free += dt; if (this.free > 1.5 && this.rode > 3) this.learn('off'); if (this.k !== null && r.k !== this.k) this.learn('cross'); }
    this.k = r.k;
  }
  // Every time a line has to be said again it waits longer. The second half of a move (let go) follows its first half, or stands alone once.
  _rest(w) {
    const n = this.seen[w] || 0, first = w === 'letgo' ? 'pump' : w === 'lip' ? 'climb' : null;
    if (first && n) return this.clock - (this.last[first] ?? -99) < 3 ? 0 : 20;
    return (AGAIN[w] || 5) * Math.min(3, Math.max(1, n));
  }
  update(dt) {
    const g = this.game; if (g.paused) return; this._watch(dt);
    const w = this.want(), air = g.rider.mode === 'air'; this.t += dt; this.gap += dt; this.clock += dt;
    if (this.cur) {
      const urgent = w && w !== this.cur && this.t > 0.35 && (NOW.has(w) || air);
      if (urgent) this.show(w); else if (STAY[this.cur] ? this.t > STAY[this.cur] || (w !== this.cur && this.t > 2.6) : w !== this.cur && this.t > (air ? 0.8 : 1.5)) this.hide();
    } else if (w && !(this.hush && !air && !NOW.has(w)) && (this.gap > 1.1 || air || NOW.has(w)) && this.gap > 0.25 && (this.seen[w] || 0) < (MOST[w] || 9) && this.clock - (this.last[w] ?? -99) > this._rest(w)) this.show(w);
    if (this.cur === 'call' && this.t > 0.9 && this.where !== 'ahead') { const at = this._bearing(g.rider); if (at !== this.where) { this.where = at; this.show('call'); } }
    // turned round and off the wave before the steering line was understood: nothing climbs out here, so it goes rather than swapping its arrows
    if (this.cur === 'steer' && this.side !== g.rider.side && g.rider.pocket < 0.6) this.hide();
    // the other hand picked up, or the ride turned round: say it the new way. Not while turning off: the board faces about half way through and the same key is still right
    if (this.cur && (this.kind !== g.input.kind || (this.side !== g.rider.side && !air && this.cur !== 'off' && this.cur !== 'catch'))) this.show(this.cur);
  }
  show(k) {
    const g = this.game, kind = this.kind = g.input.kind, right = (this.side = g.rider.side) > 0; if (this.cur !== k) { if (this.cur) this.last[this.cur] = this.clock; this.seen[k] = (this.seen[k] || 0) + 1; this.t = 0; if (k === 'call') this.calls++; if (k === 'lee') this.learn(k); } this.cur = k;
    if (k === 'ways') this.other = this.way[0] > this.way[1] ? 'left' : 'right';
    const up = right ? 'right' : 'left', down = right ? 'left' : 'right', H = HINTS[k], s = (H[kind] || H.any).replace('<UP>', up).replace('<DOWN>', down).replace('<OTHER>', this.other).replace('<WHERE>', this.where).replace('<ALONG>', this.along);
    if (s !== this.said || !this.lit) { this.said = s; this.el.innerHTML = `<span>${withCaps(s)}</span>`; } this.lit = true; this.el.classList.add('on');
  }
  hide() { if (!this.cur) return; this.last[this.cur] = this.clock; this.cur = null; this.gap = 0; this.lit = false; this.el.classList.remove('on'); }
}
