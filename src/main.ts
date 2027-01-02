// Puts the evening together: every part is made here, told the moment in order,
// and knows nothing of the others (ADR-0006). What happens when is in
// src/game/host.ts; this file only has the page, the clock and the hands.

import { Game } from './game/game.ts';
import { GOLD, Host } from './game/host.ts';
import { recall } from './game/keep.ts';
import { Settings } from './game/settings.ts';
import { Governor, LEVELS } from './gfx/governor.ts';
import { FINE, LIGHT, Picture } from './gfx/picture.ts';
import { Spray } from './gfx/spray.ts';
import { audioContext, install, manual, params, seedFrom } from './hook.ts';
import { Input } from './input/input.ts';
import { Life } from './life/life.ts';
import { mod } from './core/math.ts';
import { load, save } from './core/store.ts';
import { altText, fileName, paint, png } from './print/paint.ts';
import { Shelf } from './print/shelf.ts';
import { Sound } from './sound/sound.ts';
import { Surfer } from './surfer/surfer.ts';
import { canDraw, dissolve, noPicture, watchPicture } from './ui/cover.ts';
import { Name } from './ui/name.ts';
import { Screens } from './ui/screens.ts';
import { Shade } from './ui/shade.ts';
import { Words } from './ui/words.ts';
import { Beach } from './beach/beach.ts';
import { Places } from './places/places.ts';
import { SEA } from './world/layout.ts';
import detail from '../data/detail.json' with { type: 'json' };

const page = document.body, canvas = document.querySelector('canvas')!, has = (q: string): boolean => matchMedia(q).matches, num = (k: string, d: number): number => (params.has(k) ? Number(params.get(k)) : d);

function begin(): void {
  // a small device gets a lighter sea from the start; the governor does the rest while playing
  const small = has('(pointer: coarse)') || (navigator.hardwareConcurrency || 8) < 4, much = small ? detail.small : detail.full, settings = new Settings(has('(prefers-reduced-motion: reduce)')), seed = seedFrom(1 + (Math.floor(performance.timeOrigin) % 9973)), game = new Game(SEA, seed, settings), { flow, moment } = game;
  const picture = new Picture(canvas, game.world.ground, small ? LIGHT : FINE, SEA.rips), { shared, view } = picture, input = new Input(canvas, settings), shelf = new Shelf(), sound = new Sound(audioContext, settings, { small }), governor = new Governor();
  const beach = new Beach(shared, game, small), places = new Places(shared, game.world, 7, small ? detail.small.islands : undefined) /* the same huts, palms and boats on every visit: they are how one finds the way */, life = new Life(shared, seed, much.bodies), surfer = new Surfer(shared, undefined, much.bodies), spray = new Spray(shared, 11, much.spray), name = new Name(shared), shade = new Shade(view.renderer, shared, () => view.frame);
  const words = new Words(page, { settings, handLine: (id) => input.handLine(id), bright: shade.bright }), host = new Host(game, beach);
  const screens = new Screens(page, { flow, settings, input, shelf, press: { paint, png, fileName, altText }, sound, hurry: () => beach.hurry(), hintsAgain: () => words.hintsAgain(), menuTold: () => words.speaking === 'menu' });
  for (const p of [beach, places, life, surfer, name]) picture.world.add(p.group); view.scene.add(spray.group);
  game.parts.push(beach, places, life, surfer, spray, name, sound, screens, words, picture, shade); picture.listen(moment); // the picture is drawn last, and then the small copy of it: what a picture draws is counted from its beginning

  // --- how many pixels -------------------------------------------------------------------------------------------------------
  const LEVEL = 'omw.picture', kept = load(LEVEL, 1, (v) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < LEVELS.length ? v : null)); if (kept !== null && !manual) governor.level = kept; if (params.has('level')) governor.level = Math.min(LEVELS.length - 1, Math.max(0, num('level', 0) | 0));
  const fit = (): void => { const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), most = small ? 1.5e6 : 2.6e6, { scale, samples, thin, sharp } = governor.now; picture.water.thin = thin; picture.sharp = Math.min(sharp, small ? 2 : 8); view.scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / (w * h))) * scale; view.samples = Math.min(samples, small ? 2 : 4); picture.resize(w, h); game.lens.aspect = w / h; };
  let shown = manual; /** Another window, or the phone turned: the very next picture has the new shape, with her in it, also while the sea stands still. */ const reshape = (): void => { fit(); if (!shown) return; game.lens.update(0, game.board, game.world.sea); moment.dt = 0; places.update(moment, true); life.show(moment); spray.show(moment); picture.update(moment); };
  fit(); addEventListener('resize', reshape); watchPicture(canvas, screens.el, (there) => { if (there) location.reload(); });

  // --- the evening -----------------------------------------------------------------------------------------------------------
  const last = params.has('fresh') ? null : recall(); host.keeper.off = !window.GAME_KEEPS && ['fresh', 'hour', 'at'].some((k) => params.has(k)); // a shared link with these never writes over somebody's evening
  host.onAgain = () => dissolve(canvas); host.begin(last, SEA.start); const asked = num('hour', NaN); game.clock.hour = Number.isFinite(asked) ? mod(asked, 24) : last?.hour ?? GOLD;
  const sand = SEA.beaches.find((b) => b.name === params.get('at')); if (sand) { game.start(sand.x + 45 * Math.cos(sand.yaw), sand.z + 45 * Math.sin(sand.yaw), sand.yaw + Math.PI); flow.go('play'); } // for checks: just in front of a beach, heading in
  const wake = (): void => sound.start(); for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(e, wake, true); input.onPress(() => { wake(); return false; }); // browsers allow sound only inside a press
  document.addEventListener('visibilitychange', () => { if (document.hidden) host.keeper.now(); sound.hush(document.hidden || flow.over === 'hidden'); /* also with the menu open */ });
  addEventListener('pagehide', () => host.keeper.now());

  const step = (dt: number): void => { const { board: b } = game; input.update(dt, b.mode === 'air', b.mode === 'under'); host.drive(dt, (to) => input.give(to)); view.look.fade.value = beach.fade; game.step(dt); host.after(dt); };
  const key = (type: 'keydown' | 'keyup', code: string): void => { dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, cancelable: true })); };
  install({
    get scene() { return flow.over === 'none' ? flow.stage : flow.over; },
    get state() { const { board: b, clock: c, lens: l } = game; return { t: game.t, hour: c.hour, bearing: c.bearing, pull: c.pull, carried: c.carried, mode: b.mode, x: b.p.x, y: b.p.y, z: b.p.z, s: b.s, d: b.d, speed: b.speed, lean: b.lean, low: b.low, cover: b.cover, rides: beach.rides, ghostly: game.ghostly, amp: b.o.st.amp, eye: { ...l.eye }, yaw: l.yaw, level: governor.level, beat: governor.beat, calls: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles }; },
    press(code) { key('keydown', code); key('keyup', code); }, hold(code, on) { key(on ? 'keydown' : 'keyup', code); },
    step(n = 1, draw = true) { for (let i = 0; i < n; i++) { picture.draws = draw && i === n - 1; step(1 / 60); } picture.draws = true; },
  });
  if (manual) return;
  let before = performance.now(); const loop = (now: number): void => { const ms = now - before; before = now; if (!flow.still && governor.note(ms)) { fit(); save(LEVEL, 1, governor.usual); } step(Math.max(0, ms) / 1000); requestAnimationFrame(loop); };
  // the first evening on the page stays until everything can be drawn; meanwhile the screen shows its beat
  let ready = false; void view.prepare().then(() => { ready = true; }); const wait = (now: number): void => { governor.learn(now - before); before = now; if (ready && governor.knows) { shown = true; loop(now + 16); } else requestAnimationFrame(wait); }; requestAnimationFrame(wait);
}
let begun = false; const start = (): void => { if (begun) return; begun = true; if (canDraw()) begin(); else noPicture(page); };
// one picture later: until this script is through the browser shows nothing, and in the one-file page not even the first evening
if (document.hidden) start(); else requestAnimationFrame(() => setTimeout(start));
// a graphics card in trouble may keep that picture back for half a minute, and just then the page has something to say
setTimeout(() => { if (!begun && !canDraw()) start(); }, 500);
