// A small stage for looking at one part by itself. Not part of the game.
//   dev/<name>.html loads dev/<name>.ts, which calls stage() and adds its parts.
// Address options: hour, t (seconds of sea before the start), x, z, water=plain (a flat sheet: quick), ghost=0,
// eye=x,y,z,yawDeg,pitchDeg,fov (world metres; holds the lens there), at=ride|sea.
import { Mesh, PlaneGeometry } from 'three';
import { Game } from '../src/game/game.ts';
import { LIGHT, Picture } from '../src/gfx/picture.ts';
import { install, manual, params } from '../src/hook.ts';
import { FIRST } from '../src/world/first.ts';
import type { Part } from '../src/game/moment.ts';

export const num = (k: string, d: number): number => (params.has(k) ? Number(params.get(k)) : d);
export interface Stage { game: Game; picture: Picture; start(): void }

export function stage(): Stage {
  let canvas = document.querySelector('canvas'); if (!canvas) { canvas = document.createElement('canvas'); document.body.style.margin = '0'; document.body.append(canvas); }
  const game = new Game(FIRST, num('seed', 7)), picture = new Picture(canvas, game.world.ground, LIGHT), plain = params.get('water') === 'plain'; picture.view.samples = 4; picture.listen(game.moment);
  if (plain) { picture.water.group.visible = false; const m = new Mesh(new PlaneGeometry(4000, 4000, 80, 80).rotateX(-Math.PI / 2), picture.shared.material('void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', 'void main() { outColor = vec4(uDeep, 1.); }')); m.frustumCulled = false; picture.view.scene.add(m); }
  game.clock.hour = num('hour', 17.5); game.flow.go('watch'); game.ghostly = params.get('ghost') !== '0';
  if (params.get('at') === 'sea' || !game.startOnWave(num('x', 300), num('z', 600), num('t', 300))) game.start(num('x', 300), num('z', 600), 0, num('t', 300));
  const eye = params.get('eye')?.split(',').map(Number); if (eye) game.lens.held = { x: eye[0]!, y: eye[1]!, z: eye[2]!, yaw: (eye[3]! * Math.PI) / 180, pitch: (eye[4]! * Math.PI) / 180, fov: eye[5]! };
  const fit = (): void => picture.resize(innerWidth, innerHeight); fit(); addEventListener('resize', fit);
  return { game, picture, start() {
    game.parts.push(picture as Part); // drawn last
    install({ get scene() { return 'stage'; }, get state() { const b = game.board; return { t: game.t, mode: b.mode, x: b.p.x, y: b.p.y, z: b.p.z, s: b.s, d: b.d, speed: b.speed, low: b.low, lean: b.lean, cover: b.cover, plan: game.ghost.plan }; }, press() {}, hold() {},
      step(n = 1, draw = true) { for (let i = 0; i < n; i++) { picture.draws = draw && i === n - 1; game.step(1 / 60); } picture.draws = true; } });
    if (!manual) { let last = performance.now(); const loop = (now: number): void => { game.step((now - last) / 1000); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  } };
}
