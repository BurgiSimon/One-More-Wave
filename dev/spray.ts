// Spray by itself. Options besides those of stage.ts:
//   view=ride (the game's lens) | curl | tube | front | back   an eye that travels with the curl she rides
//   ex, ey, ez, yaw, pitch, fov                                 moves that eye: metres ahead of the curl, up, out to sea from the crest; degrees
//   calm=1, phone=1, off=1 (no spray), splash=1 (one every second beside her), fall=2.5 (she falls after so many seconds)
//   do=land,6,2 (the spray hears this event, with this strength, after so many seconds)
import { Spray } from '../src/gfx/spray.ts';
import { params } from '../src/hook.ts';
import { Surfer } from '../src/surfer/surfer.ts';
import { num, stage } from './stage.ts';

const s = stage(), { game, picture } = s, spray = new Spray(picture.shared, 11, params.get('phone') ? 0.5 : 1); game.moment.mark = (x, z, a, w, g, f, k, l) => picture.foam.mark(x, z, a, w, g, f, k, l);
const fit = (): void => { game.lens.aspect = innerWidth / innerHeight; }; fit(); addEventListener('resize', fit);
if (params.get('calm')) { game.settings.now.lens = 'calm'; game.lens.calm = true; }
const surfer = new Surfer(picture.shared); picture.world.add(surfer.group);
const VIEWS: Record<string, number[]> = { curl: [-3, 2.6, -13, 40, 2, 44], tube: [-8.5, 1.7, -3.1, -3, 2, 62], front: [22, 3, -13, 145, 0, 40], back: [6, 9, 16, 250, -14, 50] }, view = VIEWS[params.get('view') ?? '']; let next = 0, fall = num('fall', 0); const told = (params.get('do') ?? '').split(',').filter(Boolean);
game.parts.push({ update(m) {
  const b = m.board;
  const q = b.o.st.brk, see = (window as unknown as { EYE?: number[] | null }).EYE ?? view; if (!see && view === undefined && !params.get('eye')) m.lens.held = null; if (see && q) { const side = b.side, cx = side > 0 ? q.xr : q.xl, [ex, ey, ez, yaw, pitch, fov] = see as [number, number, number, number, number, number], a = num('yaw', yaw), x = cx + side * num('ex', ex); m.lens.held = { x, y: num('ey', ey), z: m.sea.crestZ(q.line, cx) + num('ez', ez), yaw: ((side > 0 ? a : 180 - a) * Math.PI) / 180, pitch: (num('pitch', pitch) * Math.PI) / 180, fov: num('fov', fov) }; m.lens.update(m.dt, b, m.sea); }
  if (fall > 0 && m.t > fall) { fall = 0; (b as unknown as { fall(): void }).fall(); }
  if (told.length && m.t > Number(told[2])) { m.events.push({ e: told[0] as 'land', v: Number(told[1]) }); told.length = 0; }
  if (params.get('splash') && m.t > next) { next = m.t + 1; m.splashes.push({ x: b.p.x + 13 * b.side, y: 0, z: b.p.z - 3, size: 0.6 + (m.t % 3), up: 3 + (m.t % 3) * 1.3, mist: 0.3 }); }
} }, surfer, { update(m) { const t = performance.now(); if (!params.get('off')) spray.update(m); cost += performance.now() - t; n++; } });
let cost = 0, n = 0; if (!params.get('off')) picture.view.scene.add(spray.group); s.start();
Object.assign(window, { spray, look: () => `drops ${spray.thrower.drops.alive} mist ${spray.thrower.mist.alive} refused ${spray.thrower.drops.refused} ${spray.thrower.mist.refused} cpu ${(cost / Math.max(1, n)).toFixed(2)} ms` });
const inner = window.game!, look = (window as unknown as { look(): string }).look; window.game = { scene: 'spray', press() {}, hold() {}, step: (k, d) => inner.step(k, d), get state() { const o = inner.state as Record<string, number>; return { t: o.t, mode: o.mode, d: o.d, s: o.s, cover: o.cover, rail: game.board.rail, surge: game.board.surge, plan: o.plan, spray: look() }; } };
