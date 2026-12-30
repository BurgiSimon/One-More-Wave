// A small sea and hands that ride it, for tests: nothing random, nothing drawn.
import { Board, hands, type Around, type Hands, type RideEvent } from '../../src/ride/board.ts';
import { Breaks } from '../../src/sea/breaks.ts';
import { Edge, type Reef, type Section } from '../../src/sea/reef.ts';
import { CELERITY, Sea } from '../../src/sea/sea.ts';

export interface Trial { sea: Sea; breaks: Breaks; reefs: Reef[]; board: Board; hands: Hands; t: number; log: { e: RideEvent; t: number; v: number }[]; run(sec: number, think?: (b: Board, h: Hands, t: number) => void, hz?: number): void }

/** One reef with a curl of one speed that runs to +x (`way` 1) or -x, and a board on it. */
export function trial(sections: readonly Section[] = [{ secs: 40, speed: 9.5, hollow: 0.2 }], way = 1, size = 0.95, fps = 60, around: Partial<Pick<Around, 'rock' | 'rip'>> = {}): Trial {
  const sea = new Sea(7), breaks = new Breaks(sea), edge = (): Edge => new Edge(sections, CELERITY), reefs: Reef[] = sections.length ? [{ id: 1, x: 0, z: 0, size, right: way > 0 ? edge() : null, left: way < 0 ? edge() : null }] : [];
  for (let i = 0; i < 180; i++) { sea.t += 1 / 60; breaks.step(1 / 60, reefs); }
  const board = new Board({ sea, rock: (_x, _z, o) => { o.d = 99; }, rip: () => {}, ...around }), h = hands(), log: Trial['log'] = [];
  const me: Trial = { sea, breaks, reefs, board, hands: h, t: 0, log, run(sec, think, hz = fps) {
    const n = Math.round(sec * hz), sub = Math.ceil(120 / hz), dt = 1 / hz / sub;
    for (let i = 0; i < n; i++) { think?.(board, h, me.t); for (let j = 0; j < sub; j++) { const w = board.wants; breaks.ridden = w.riding ? board.o.st.brk : null; breaks.riddenSide = board.side; breaks.riderX = board.x; breaks.comfort = w.comfort; board.step(dt, h, () => { sea.t += dt; breaks.step(dt, reefs); }); me.t += dt; } }
  } };
  board.on = (e, v) => log.push({ e, t: me.t, v }); return me;
}
/** Puts the board on the youngest breaking wave, `ahead` metres before its curl. */
export function onWave(t: Trial, ahead: number, s = -3, speed = 11, dive = 0.3): void {
  const b = [...t.sea.breaks].filter((q) => Math.max(q.zetaR, q.zetaL) > 5).sort((p, q) => Math.max(p.zetaR, p.zetaL) - Math.max(q.zetaR, q.zetaL))[0]!, way = t.reefs[0]!.right ? 1 : -1; t.board.place(way > 0 ? b.xr + ahead : b.xl - ahead, b.line, s, speed, dive, way);
}

/** Hands that drop, turn low at the bottom and stand up climbing, again and again. */
export function turner(way: number): (b: Board, h: Hands, t: number) => void {
  let stage: 'down' | 'bottom' | 'up' = 'down'; return (b, h) => {
    if (b.mode === 'air') { h.lean = 0; h.low = false; stage = 'down'; return; }
    if (stage === 'down') { h.lean = way * (b.dive < 1.1 ? -0.8 : 0.09); h.low = b.s < -4; if (b.s < -6.2) stage = 'bottom'; }
    if (stage === 'bottom') { h.lean = way; h.low = true; if (b.dive < -0.1) stage = 'up'; }
    if (stage === 'up') { h.lean = way * (b.dive > -0.5 ? 0.5 : 0.1); h.low = false; if (b.s > -1.2 && b.dive > 0) stage = 'down'; }
  };
}
/** Small pumps in the middle of the face, all the way along. */
export function pumper(way: number): (b: Board, h: Hands, t: number) => void {
  let down = true; return (b, h) => { if (b.mode === 'air') { h.lean = 0; h.low = false; return; } if (down && (b.s < -4.5 || b.dive > 0.6)) down = false; else if (!down && b.dive < 0.05) down = true; h.lean = down ? -way : way; h.low = !down; };
}
