// How many triangles a picture costs without the water, in the real sea and without a browser: docs/architecture/architecture.md, Budgets.
import { Frustum, Matrix4, Mesh, PerspectiveCamera, Sphere, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, test } from 'vitest';
import detail from '../../../data/detail.json' with { type: 'json' };
import { Beach } from '../../../src/beach/beach.ts';
import { Game } from '../../../src/game/game.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { Spray } from '../../../src/gfx/spray.ts';
import { Lens } from '../../../src/lens/lens.ts';
import { Life } from '../../../src/life/life.ts';
import { dolphin, flyingFish, pelican, tern, whale } from '../../../src/life/shapes.ts';
import { Places } from '../../../src/places/places.ts';
import { makeBoard } from '../../../src/surfer/boards.ts';
import { Surfer } from '../../../src/surfer/surfer.ts';
import { SEA } from '../../../src/world/layout.ts';

/** Not among the parts here: the flat water to the horizon, which the page's counter takes for a solid, sky and passes, and the name on the first picture. */
const BESIDE = 3200 + 570, LONG = 120_000, PHONE = 390 / 844, LAPTOP = 16 / 9, KINDS = ['pelicans', 'dolphins', 'whale', 'flyers'] as const;
type Device = 'phone' | 'laptop';

function stage(device: Device, seed: number, hour: number) {
  const small = device === 'phone', much = small ? detail.small : detail.full, game = new Game(SEA, seed), { moment: m, lens } = game, s = new Shared(), life = new Life(s, seed, much.bodies), places = new Places(s, game.world), parts = [new Beach(s, game, small), places, life, new Surfer(s, 3, much.bodies), new Spray(s, 11, much.spray)];
  lens.aspect = small ? PHONE : LAPTOP; game.clock.hour = hour; game.parts.push(...parts); const cam = new PerspectiveCamera(50, 1, 0.12, 20000), ball = new Sphere(), view = new Frustum();
  const triangles = (): number => {
    const a = lens.aim(); cam.position.set(lens.eye.x - m.ox, lens.eye.y, lens.eye.z - m.oz); cam.fov = lens.fov; cam.aspect = lens.aspect; cam.updateProjectionMatrix(); cam.lookAt(a.x - m.ox, a.y, a.z - m.oz); cam.updateMatrixWorld(); view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const count = (o: Object3D): number => { if (!o.visible) return 0; let n = 0; if (o instanceof Mesh) { const g = o.geometry as BufferGeometry & { instanceCount?: number }; if (o.frustumCulled && !g.boundingSphere) g.computeBoundingSphere(); if (!o.frustumCulled || view.intersectsSphere(ball.copy(g.boundingSphere!).applyMatrix4(o.matrixWorld))) n = (Math.min(g.drawRange.count, g.index ? g.index.count : g.getAttribute('position').count) / 3) * (g.instanceCount !== undefined && Number.isFinite(g.instanceCount) ? g.instanceCount : 1); } for (const c of o.children) n += count(c); return n; };
    return BESIDE + parts.reduce((n, p) => { p.group.updateMatrixWorld(true); return n + count(p.group); }, 0);
  };
  return { game, life, places, triangles };
}
/** The dearest picture of `seconds` past a place, two looked at each second, while everybody there is keeps her company. */
function dearest(device: Device, seed: number, hour: number, seconds: number, x: number, z: number): number {
  const { game, life, triangles } = stage(device, seed, hour); game.start(x, z); game.ghostly = true; game.flow.go('watch'); let most = 0;
  for (let i = 0; i < seconds * 2; i++) { if (i % 16 === 2) for (const k of KINDS) life.company.call(k); for (let k = 0; k < 15; k++) game.step(1 / 30); most = Math.max(most, triangles()); } return most;
}
/** The dearest picture of half a minute on a beach, from the last metres of water to the fire. */
function ashore(device: Device, name: string): number {
  const { game, triangles } = stage(device, 5, 12), b = SEA.beaches.find((q) => q.name === name)!; game.start(b.x + 45 * Math.cos(b.yaw), b.z + 45 * Math.sin(b.yaw), b.yaw + Math.PI); game.ghostly = false; game.flow.go('play'); let most = 0, sat = false;
  for (let i = 0; i < 60; i++) { for (let k = 0; k < 15; k++) game.step(1 / 30); most = Math.max(most, triangles()); sat ||= game.moment.seat !== null; } expect(sat).toBe(true); return most;
}
const PAST = [[7, 10, 420, 1180], [5, 17, -260, 440]] as const; // along Long Head, along Gull Island: the two dearest stretches

describe('triangles without the water', () => {
  test('a phone stays under 40,000 past the big islands, with everybody there', () => { for (const [seed, hour, x, z] of PAST) expect(dearest('phone', seed, hour, 24, x, z), `${x}, ${z}`).toBeLessThan(40_000); }, LONG);
  test('a phone stays under 40,000 on every beach', () => { for (const b of SEA.beaches) expect(ashore('phone', b.name), b.name).toBeLessThan(40_000); }, LONG);
  test('a laptop stays under 60,000', () => { const [seed, hour, x, z] = PAST[1]; expect(dearest('laptop', seed, hour, 24, x, z)).toBeLessThan(60_000); }, LONG);
});

test('boards and animals of fewer corners are as long, wide and high as before', () => {
  const box = (p: ArrayLike<number>): number[] => { const o = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < p.length; i++) { const k = i % 3; o[k] = Math.min(o[k]!, p[i]!); o[k + 3] = Math.max(o[k + 3]!, p[i]!); } return o; }, at = (g: BufferGeometry): ArrayLike<number> => g.getAttribute('position').array;
  const bodies: ((fine: number) => ArrayLike<number>)[] = [(f) => at(pelican(f)), (f) => at(tern(f)), (f) => at(flyingFish(f)), (f) => at(dolphin(f)), (f) => at(whale(f)), ...(['egg', 'fish', 'log'] as const).map((k) => (f: number) => makeBoard(k, f).position)];
  for (const [n, make] of bodies.entries()) { const whole = make(1), less = make(detail.small.bodies), a = box(whole), b = box(less), long = a[3]! - a[0]!; expect(less.length, String(n)).toBeLessThan(whole.length); for (let k = 0; k < 6; k++) expect(Math.abs(a[k]! - b[k]!) / long, `${n} ${k}`).toBeLessThan(0.02); }
});

describe('what stands outside the picture', () => {
  const lens = new Lens(); lens.eye.x = 40; lens.eye.y = 6; lens.eye.z = -12;
  test('is told from what can be seen in it, never the other way round', () => {
    const cam = new PerspectiveCamera(50, 1, 0.001, 20000), view = new Frustum(), ball = new Sphere(); let inside = 0, left = 0, kept = 0;
    for (const [yaw, pitch, fov, aspect] of [[0.4, 0, 57, LAPTOP], [-2.1, -0.5, 60, PHONE], [3, 0.3, 78, PHONE], [1.2, -0.9, 82, 1]] as const) {
      Object.assign(lens, { yaw, pitch, fov, aspect }); const a = lens.aim(); Object.assign(cam, { fov, aspect }); cam.updateProjectionMatrix(); cam.position.set(lens.eye.x, lens.eye.y, lens.eye.z); cam.lookAt(a.x, a.y, a.z); cam.updateMatrixWorld(); view.setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (let i = 0; i < 40; i++) for (let j = -8; j <= 8; j++) for (const [far, r] of [[4, 2], [30, 1], [200, 9]] as const) { const t = (i / 40) * 2 * Math.PI, h = (j / 8) * 1.5, x = lens.eye.x + far * Math.cos(t) * Math.cos(h), y = lens.eye.y + far * Math.sin(h), z = lens.eye.z + far * Math.sin(t) * Math.cos(h); ball.center.set(x, y, z); ball.radius = r; const in3 = view.intersectsSphere(ball), here = lens.shows(x, y, z, r); if (in3) { inside++; expect(here).toBe(true); } else if (here) kept++; else left++; }
    } expect(inside).toBeGreaterThan(300); expect(left).toBeGreaterThan(3000); expect(kept).toBeLessThan(0.1 * inside);
  });
  test('is not drawn, and is there again in the very next picture after the phone is turned in the menu', () => {
    const { game, places, life } = stage('phone', 7, 10), { lens, moment: m } = game, drawn = (): number => [...places.group.children, ...life.group.children].reduce((n, o) => { const g = (o as Mesh).geometry as BufferGeometry & { instanceCount?: number }; return n + (o.visible && o.name !== 'glow' && g.instanceCount !== undefined && Number.isFinite(g.instanceCount) ? g.instanceCount : 0); }, 0);
    game.start(300, 1090); game.ghostly = true; game.flow.go('watch'); for (let i = 0; i < 300; i++) game.step(1 / 30); const tall = drawn(); lens.yaw += Math.PI; life.show(m); places.update(m, true); const behind = drawn(); lens.yaw -= Math.PI; lens.aspect = 844 / 390; life.show(m); places.update(m, true); expect(behind).not.toBe(tall); expect(drawn()).toBeGreaterThan(tall);
  });
});
