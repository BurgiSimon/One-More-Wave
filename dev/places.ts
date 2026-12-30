// Everything that stands in the sea, by itself, in the real sea of the game.
//   ?look=green|cay|head|eye|sisters|lamp   an island from the water: far=300 (metres), from=90 (degrees, where the eye stands seen from it; 90 is out to sea), up=2.4 (eye), fov=40, aside=0 (degrees)
//   ?at=x,z  the eye at a world place, yaw=, pitch=; ?look=buoy|boat|rip&n=0 the same with other things
//   sit=3&n=0 she rides in at beach n and has sat there for 3 seconds (the beach part draws its own sand and fire)
//   run=12 lets the sea live that many seconds first, so that foam lies where it would;
//   rocks=[[x,z,r,ax,az],...] rocks that data/sea.json does not have yet
//   hills={"green":[...]} instead of HILLS of terrain.ts; hour, t, water=plain (quick), ride=1 (the ghost rides from x, z), calm
import { Mesh, PlaneGeometry } from 'three';
import { Game } from '../src/game/game.ts';
import { LIGHT, Picture } from '../src/gfx/picture.ts';
import { Spray } from '../src/gfx/spray.ts';
import { install, manual, params } from '../src/hook.ts';
import { Places } from '../src/places/places.ts';
import { readSea, type SeaFile } from '../src/world/layout.ts';
import { HILLS } from '../src/world/terrain.ts';
import file from '../data/sea.json' with { type: 'json' };

const num = (k: string, d: number): number => (params.has(k) ? Number(params.get(k)) : d), RAD = Math.PI / 180, canvas = document.querySelector('canvas')!;
if (params.has('hills')) Object.assign(HILLS, JSON.parse(params.get('hills')!)); // trying other hills
const game = new Game(readSea({ ...(file as SeaFile), ...(params.has('rocks') ? { rocks: JSON.parse(params.get('rocks')!) as number[][] } : {}) }), num('seed', 7)), picture = new Picture(canvas, game.world.ground, LIGHT), { layout } = game.world; picture.view.samples = 4; picture.listen(game.moment);
if (params.get('water') === 'plain') { picture.water.group.visible = false; const m = new Mesh(new PlaneGeometry(9000, 9000, 60, 60).rotateX(-Math.PI / 2), picture.shared.material('out vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', 'in vec3 vP; uniform sampler2D uS; vec3 air(vec3 c, float d) { return mix(c, mix(uNear, uHaze, .4), .88 * (1. - exp(-pow(d / 900., 1.3)))); } void main() { float d = distance(vP, uEye); outColor = vec4(air(mix(uDeep, uFace, .35), d), 1.); }')); m.frustumCulled = false; picture.view.scene.add(m); }
game.clock.hour = num('hour', 17.5); game.clock.bearing = num('bearing', 76) * RAD; game.flow.go('watch'); game.settings.set('lens', params.has('calm') ? 'calm' : 'lively'); game.lens.calm = params.has('calm'); game.ghostly = params.has('ride');
const look = params.get('look'), places = new Places(picture.shared, game.world, num('seed', 7)); picture.world.add(places.group);
if (params.has('ride')) { if (!game.startOnWave(num('x', layout.start.x), num('z', layout.start.z), num('t', 300))) game.start(num('x', layout.start.x), num('z', layout.start.z), 0, num('t', 300)); }
else {
  const i = layout.islands.find((q) => q.look === look), spot = i ?? layout.buoys[num('n', 0)] ?? layout.start, far = num('far', 300), from = num('from', 90) * RAD, p = params.get('at')?.split(',').map(Number) ?? [spot.x + Math.cos(from) * far, spot.z + Math.sin(from) * far], yaw = params.has('yaw') ? num('yaw', 0) * RAD : Math.atan2(spot.z - p[1]!, spot.x - p[0]!) + num('aside', 0) * RAD;
  game.start(p[0]! - 9, p[1]! - 4, 0, num('t', 300)); game.lens.held = { x: p[0]!, y: num('up', 2.4), z: p[1]!, yaw, pitch: num('pitch', 3) * RAD, fov: num('fov', 40) };
}
const spray = new Spray(picture.shared); picture.view.scene.add(spray.group); game.parts.push(places, spray, picture); const fit = (): void => { game.lens.aspect = innerWidth / innerHeight; picture.resize(innerWidth, innerHeight); }; fit(); addEventListener('resize', fit);
if (params.has('sit')) {
  const { Beach } = await import('../src/beach/beach.ts'), { Surfer } = await import('../src/surfer/surfer.ts'), beach = new Beach(picture.shared, game), she = new Surfer(picture.shared), at = layout.beaches[num('n', 0)]!, ox = Math.cos(at.yaw), oz = Math.sin(at.yaw); picture.world.add(beach.group, she.group); game.parts.splice(0, 0, beach); game.parts.splice(2, 0, she); game.lens.held = null; game.ghostly = false; game.flow.go('play'); game.start(at.x + ox * 14, at.z + oz * 14, at.yaw + Math.PI, num('t', 300)); picture.draws = false; game.parts.push({ update() { picture.view.look.fade.value = beach.fade; } });
  for (let k = 0; k < 2400 && (game.flow.stage === 'play' || (game.flow.stage === 'beach' ? game.flow.since : 9) < num('sit', 3)); k++) game.step(1 / 30); picture.stale = true; picture.draws = true;
}
for (let k = 0; k < num('run', 0) * 30; k++) { picture.draws = false; game.step(1 / 30); } picture.draws = true;
let bells = 0, shown = 0; game.parts.push({ always: true, update(m) { bells += m.heard.filter((h) => h.what === 'bell').length; if (++shown === 3) (window as unknown as { ready: boolean }).ready = true; } });
install({ get scene() { return 'places'; }, get state() { const b = game.board, i = picture.view.renderer.info.render; return { t: game.t, x: b.p.x, z: b.p.z, bells, calls: i.calls, triangles: i.triangles }; }, press() {}, hold() {}, step(n = 1, draw = true) { for (let i = 0; i < n; i++) { picture.draws = draw && i === n - 1; game.step(1 / 60); } picture.draws = true; } });
if (!manual) { let last = performance.now(); const loop = (now: number): void => { game.step((now - last) / 1000); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
