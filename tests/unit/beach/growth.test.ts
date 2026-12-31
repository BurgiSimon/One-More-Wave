// What frames the evening agrees with the beach it stands on: the trunk of this beach or none, whole in the picture, on dry sand (S5).
import { Vector3, type Mesh, type Vector4 } from 'three';
import { describe, expect, test } from 'vitest';
import places from '../../../data/places.json' with { type: 'json' };
import { Growth } from '../../../src/beach/growth.ts';
import { BLOCKERS, Sand } from '../../../src/beach/sand.ts';
import { lensFor, sandAt, spotFor } from '../../../src/beach/spot.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { SEA } from '../../../src/world/layout.ts';
import { World } from '../../../src/world/world.ts';

const w = new World(SEA, 7), shared = new Shared(), sand = new Sand(shared), growth = new Growth(shared, sand.u, w), TUFTS = 9, eye = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: 40 };
const lies = (island: string): boolean => { const look = SEA.islands.find((i) => i.name === island)!.look; return (places.sites as unknown as Record<string, { things: { what: string }[] }>)[look]!.things.some((t) => t.what === 'trunk'); };
/** Every evening there can be: the disc all round, in a wide and in an upright picture. */
const evenings = SEA.beaches.flatMap((b) => [1.78, 1.33, 0.46].flatMap((aspect) => Array.from({ length: 60 }, (_, k) => ({ b, aspect, disc: (k / 60) * Math.PI * 2 }))));
const set = ({ b, aspect, disc }: (typeof evenings)[number]): { trunks: Mesh[]; half: number } => { const s = spotFor(w, b, b.x, b.z, disc, 4, aspect), e = lensFor(w, s, aspect, eye), half = Math.atan(Math.tan((e.fov * Math.PI) / 360) * aspect); growth.set(w, s, e, half); growth.update(e.x, e.z); return { trunks: (growth.group.children.slice(TUFTS) as Mesh[]).filter((m) => m.visible), half }; };

describe('the trunk beside the fire', () => {
  test('is the one of this beach, and there is none where the beach has none', () => { const seen = new Map<string, number>(); for (const q of evenings) { const { trunks } = set(q); expect(trunks.length, q.b.name).toBeLessThanOrEqual(lies(q.b.island) ? 1 : 0); if (trunks.length) seen.set(q.b.name, trunks[0]!.id); } expect(seen.size).toBeGreaterThan(0); expect(new Set(seen.values()).size, 'each beach its own shape').toBe(seen.size); });
  test('lies in the picture and on dry sand, and its shadow begins where it lies', () => {
    const p = new Vector3(), from = (sand.u.uBlockA!.value as Vector4[])[BLOCKERS - 1]!, to = (sand.u.uBlockB!.value as Vector3[])[BLOCKERS - 1]!; for (const q of evenings) {
      const { trunks: [m], half } = set(q); if (!m) { expect(from.w).toBe(0); continue; } m.updateMatrixWorld(); const at = m.geometry.attributes.position!; let inside = 0, low = 9, wide = 0; for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i).applyMatrix4(m.matrixWorld); const a = Math.atan2(p.z, p.x) - eye.yaw; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < half) inside += 1 / at.count; low = Math.min(low, p.y - sandAt(w, p.x + eye.x, p.z + eye.z)); const l = Math.hypot(to.x - from.x, to.z - from.z), k = Math.abs((p.x - from.x) * (to.z - from.z) - (p.z - from.z) * (to.x - from.x)) / l; wide = Math.max(wide, k); }
      expect(inside, `${q.b.name}: how much of it is in the picture`).toBeGreaterThan(0.6); expect(low).toBeLessThan(0); expect(low).toBeGreaterThan(-1); expect(sandAt(w, m.position.x + eye.x, m.position.z + eye.z)).toBeGreaterThan(0.35); expect(wide).toBeLessThan(1.6);
    }
  });
});
