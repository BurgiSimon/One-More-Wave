// Looks at the surfer. Address options besides those of stage.ts:
//   pose=low          holds one pose of data/surfer.json on open water
//   from=180, up=8, far=5, fov=30, aim=.72  the eye: degrees round her (0 before the nose, 90 at the side she faces, 180 behind), degrees up, metres, field of view, height looked at
//   sheet=poses       every pose in a picture, seen from `from`
//   sheet=round       one pose from eight sides;  sheet=hours  one pose through the day
//   sheet=ride        what the player sees, close: count=20 pictures, one every=.25 seconds, after skip=0 seconds; when=air|land|under|tubeIn.. waits for that first; do=fall|flip
//   follow=1          rides, with the eye at from/up/far beside her
//   seat=1            sits on the sand;  run=2  seconds to run before the picture;  board=egg|fish|log, who=0..4
//   lean, low         hands held while it runs (ghost=0)
import { type Mesh, PlaneGeometry } from 'three';
import { Surfer } from '../src/surfer/surfer.ts';
import { POSES, type PoseName } from '../src/surfer/mind.ts';
import { save } from '../src/core/store.ts';
import type { BoardName } from '../src/ride/board.ts';
import { manual, params } from '../src/hook.ts';
import { num, stage } from './stage.ts';

if (params.has('who')) save('omw.her', 1, num('who', 0));
const s = stage(), { game, picture } = s, she = new Surfer(picture.shared, 3), RAD = Math.PI / 180; picture.world.add(she.group); game.parts.push({ update(m) { if (params.has('pose') || (params.has('sheet') && params.get('sheet') !== 'ride')) { const b = m.board; Object.assign(b.nose, { x: 1, y: 0, z: 0 }); Object.assign(b.up, { x: 0, y: 1, z: 0 }); Object.assign(b.v, { x: num('speed', 9), y: 0, z: 0 }); b.lean = 0; Object.assign(m, { sea: flat }); } } }, she); game.board.kind = (params.get('board') ?? 'egg') as BoardName;
/** Still water, for looking at poses. */
const flat = Object.assign(Object.create(game.world.sea) as typeof game.world.sea, { point(x: number, z: number, o: { x: number; y: number; z: number }) { o.x = x; o.y = game.board.p.y; o.z = z; return 0; } });
const plain = params.get('water') === 'plain' ? (picture.view.scene.children[picture.view.scene.children.length - 1]! as Mesh) : null, sheet = params.get('sheet'), pose = params.get('pose') as PoseName | null; she.rider.hold = pose; game.hands.lean = num('lean', 0); game.hands.low = num('low', 0) > 0;
if (plain) plain.geometry = new PlaneGeometry(4000, 4000, 80, 80).rotateX(-Math.PI / 2); // software drawing loses centimetres of depth in triangles of kilometres
/** Puts the eye beside her. */
const look = (from: number, up = num('up', 8), far = num('far', 5), fov = num('fov', 30)): void => {
  const b = game.board, seat = game.moment.seat, h = seat ? seat.yaw : Math.atan2(b.nose.z, b.nose.x), a = (pose || sheet ? 0 : h) + from * RAD, p = seat ?? b.p, y = p.y + num('aim', seat ? 0.5 : 0.72), cu = Math.cos(up * RAD), x = p.x + Math.cos(a) * cu * far, z = p.z + Math.sin(a) * cu * far; game.lens.held = { x, y: y + Math.sin(up * RAD) * far, z, yaw: a + Math.PI, pitch: -up * RAD, fov };
};
if (num('seat', 0)) game.moment.seat = { x: game.board.p.x, y: 0.4, z: game.board.p.z, yaw: Math.PI / 2, board: { x: game.board.p.x - 1.3, y: 0.4, z: game.board.p.z + 0.35, yaw: Math.PI / 2, lean: 8 * RAD } };
if (num('follow', 0) || pose || num('seat', 0) || (sheet && sheet !== 'ride')) { const at = num('from', 160); look(at); game.parts.push({ update() { if (!sheet) look(at); if (plain) plain.position.y = game.moment.seat ? 0.4 : game.board.p.y - 0.004; } }); }
s.start();
const run = (sec: number): void => { for (let i = 0; i < Math.round(sec * 60); i++) { picture.draws = false; game.step(1 / 60); } picture.draws = true; };
if (sheet === 'ride') {
  const cols = num('cols', 5), n = num('count', 20), w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / Math.ceil(n / cols)), big = document.createElement('canvas'), c = big.getContext('2d')!, when = params.get('when'); big.width = innerWidth; big.height = innerHeight; big.style.cssText = 'position:fixed;inset:0'; picture.resize(w, h); game.lens.held = null; game.lens.aspect = 16 / 9; picture.draws = false;
  const parts = game.parts.splice(0), others = parts.filter((p) => p !== picture), quick = (sec: number): boolean => { for (let i = 0; i < Math.round(sec * 60); i++) { game.step(1 / 60); if (game.board.mode === when || heard) return true; } return false; }; let heard = false; const was = game.board.on; game.board.on = (e, v) => { was(e, v); if (e === when) heard = true; }; game.parts.push(...others); quick(num('skip', 0)); if (when) { heard = false; quick(200); heard = true; } game.board.on = was; if (params.get('do') === 'fall') (game.board as unknown as { fall(): void }).fall();
  if (params.get('do') === 'flip') game.parts.unshift({ update(m) { const b = m.board; if (b.mode === 'air' && !b.flipping && b.airLeft > 0.8) b.flipping = 1; } });
  const slow = (sec: number): void => { for (let i = 0; i < Math.round(sec * 60); i++) game.step(1 / 60); };
  for (let i = 0; i < n; i++) { slow(i ? num('every', 0.25) : 0); const b = game.board, at = { x: b.p.x, y: b.p.y + 0.6, z: b.p.z }, l = Object.create(game.lens, { fov: { value: num('fov', 16) }, aim: { value: () => at } }) as typeof game.lens; picture.draws = true; picture.update({ ...game.moment, lens: l, dt: 0 }); const x = (i % cols) * w, y = Math.floor(i / cols) * h; c.drawImage(picture.view.renderer.domElement, x, y, w, h); c.fillStyle = '#fff'; c.font = '10px sans-serif'; c.fillText(`${game.t.toFixed(2)} ${Object.entries(she.rider.mind.much).filter((q) => q[1] > 0.25).map((q) => q[0]).join(' ')}`, x + 4, y + 12); }
  document.body.append(big); (window as unknown as { ready: boolean }).ready = true;
} else if (sheet) {
  const names = sheet === 'poses' ? (Object.keys(POSES) as PoseName[]).filter((n) => n !== 'seat') : [], hours = [0, 4.5, 5.8, 7.5, 9.5, 12, 15, 17, 18.4, 19.2, 20.2, 22], n = sheet === 'poses' ? names.length : sheet === 'round' ? 8 : hours.length, cols = num('cols', sheet === 'poses' ? 7 : 4), rows = Math.ceil(n / cols), w = Math.floor(innerWidth / cols), h = Math.floor(innerHeight / rows);
  const big = document.createElement('canvas'); big.width = innerWidth; big.height = innerHeight; big.style.cssText = 'position:fixed;inset:0'; const c = big.getContext('2d')!; picture.resize(w, h); game.lens.aspect = w / h; run(num('run', 0.5));
  for (let i = 0; i < n; i++) { if (names[i]) she.rider.hold = names[i]!; if (sheet === 'hours') game.clock.hour = hours[i]!; look(num('from', 160) + (sheet === 'round' ? i * 45 : 0)); picture.draws = false; game.step(1 / 60); picture.draws = true; look(num('from', 160) + (sheet === 'round' ? i * 45 : 0)); game.step(1 / 600); const x = (i % cols) * w, y = Math.floor(i / cols) * h; c.drawImage(picture.view.renderer.domElement, x, y, w, h); c.fillStyle = '#fff'; c.font = '11px sans-serif'; c.fillText(names[i] ?? (sheet === 'round' ? `${num('from', 160) + i * 45}` : `${hours[i]}`), x + 6, y + 14); }
  document.body.append(big); (window as unknown as { ready: boolean }).ready = true;
} else if (manual && num('run', 0)) { run(num('run', 0)); game.step(1 / 600); (window as unknown as { ready: boolean }).ready = true; }
