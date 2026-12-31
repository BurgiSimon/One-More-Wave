// The sand keeps its colour when she sits down on it: beach and camp are painted from one source (S12).
import type { Mesh, ShaderMaterial } from 'three';
import { expect, test } from 'vitest';
import { Sand } from '../../../src/beach/sand.ts';
import { Shared } from '../../../src/gfx/shared.ts';
import { solid } from '../../../src/places/paint.ts';
import { TONE } from '../../../src/places/tone.ts';

test('the sand of the beach and of the camp takes its colour and its evening from one place', () => {
  const s = new Shared(), sand = new Sand(s), camp = (sand.mesh as Mesh).material as ShaderMaterial, beach = solid(s, {});
  for (const m of [camp, beach]) { const own = m.fragmentShader.replace(TONE, ''); expect(m.fragmentShader).toContain(TONE); expect(own).toContain('sand = SAND *'); expect(own).toContain('dusk(c)'); expect(own, 'a second colour for sand').not.toMatch(/SAND = /); }
  sand.update(0, 0, { t: 0, line: 0 }, -7); expect(camp.uniforms.uUp!.value).toBe(-7);
});
