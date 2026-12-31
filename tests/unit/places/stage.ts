// The places on the real sea, without a picture: an eye that stands where a test puts it.
import { BufferAttribute, Frustum, Matrix4, Mesh, PerspectiveCamera, Sphere, Vector3, type BufferGeometry, type InstancedBufferGeometry } from 'three';
import { Game } from '../../../src/game/game.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { Places } from '../../../src/places/places.ts';
import { SEA } from '../../../src/world/layout.ts';

export const SEED = 7;
export interface Shine { kind: number; x: number; y: number; z: number; size: number; strength: number; toX: number; toZ: number }
export interface Mark { x: number; z: number; along: number; wide: number; angle: number; foam: number; milk: number }
export interface Stage { readonly game: Game; readonly places: Places; /** Every mark since the last `clear`. */ marks: Mark[]; readonly splashes: { x: number; y: number; z: number; t: number }[]; readonly bells: { x: number; z: number; t: number; note: number | undefined; strength: number }[]; stand(x: number, z: number, hour?: number, yaw?: number): void; run(seconds: number, each?: () => void, fps?: number): void; /** What shines in this picture, world places. */ shines(): Shine[]; /** Draw calls and triangles of a picture with this lens. */ cost(fov?: number, aspect?: number): { calls: number; triangles: number } }

export function stage(): Stage {
  const game = new Game(SEA, SEED), places = new Places(new Shared(), game.world, SEED), m = game.moment; game.ghostly = false; game.flow.go('watch');
  const s: Stage = {
    game, places, marks: [], splashes: [], bells: [],
    stand(x, z, hour = 12, yaw = 0) { game.clock.hour = hour; game.start(x, z); game.lens.held = { x, y: 2.2, z, yaw, pitch: 0, fov: 50 }; },
    run(seconds, each, fps = 60) { for (let k = 0; k < Math.round(seconds * fps); k++) { game.step(1 / fps); each?.(); } },
    shines() { const g = (places as unknown as { glow: { mesh: { geometry: InstancedBufferGeometry } } }).glow.mesh.geometry, a = (n: string): BufferAttribute => g.getAttribute(n) as BufferAttribute; return Array.from({ length: g.instanceCount }, (_, i) => ({ kind: a('aHow').getX(i), x: a('aAt').getX(i) + m.ox, y: a('aAt').getY(i), z: a('aAt').getZ(i) + m.oz, size: a('aAt').getW(i), strength: a('aHow').getZ(i), toX: a('aTo').getX(i) + m.ox, toZ: a('aTo').getZ(i) + m.oz })); },
    cost(fov = 50, aspect = 16 / 9) {
      const h = game.lens.held!, cam = new PerspectiveCamera(fov, aspect, 0.1, 5000), ball = new Sphere(); cam.position.set(h.x - m.ox, h.y, h.z - m.oz); cam.lookAt(cam.position.clone().add(new Vector3(Math.cos(h.yaw), 0, Math.sin(h.yaw)))); cam.updateMatrixWorld(); const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let calls = 0, triangles = 0;
      for (const o of places.group.children) { if (!(o instanceof Mesh) || !o.visible) continue; const g = o.geometry as BufferGeometry & { instanceCount?: number }; if (o.frustumCulled) { ball.copy(g.boundingSphere!).translate(o.position); if (!view.intersectsSphere(ball)) continue; } calls++; triangles += (Math.min(g.drawRange.count, g.index!.count) / 3) * (g.instanceCount !== undefined && Number.isFinite(g.instanceCount) ? g.instanceCount : 1); } return { calls, triangles };
    },
  };
  m.mark = (x, z, along, wide, angle, foam, milk) => { s.marks.push({ x, z, along, wide, angle, foam, milk }); };
  game.parts.push(places, { update(q) { for (const h of q.heard) if (h.what === 'bell') s.bells.push({ x: h.x, z: h.z, t: game.t, note: h.note, strength: h.strength ?? 0 }); for (const p of q.splashes) s.splashes.push({ x: p.x, y: p.y, z: p.z, t: game.t }); } }); return s;
}
export const islandOf = (look: string): (typeof SEA.islands)[number] => SEA.islands.find((i) => i.look === look)!;
