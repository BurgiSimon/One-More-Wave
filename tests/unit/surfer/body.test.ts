// The body on a small device (QA-35): fewer rows of the same mould, and still the same woman.
import { expect, test } from 'vitest';
import { makeBody } from '../../../src/surfer/body.ts';
import detail from '../../../data/detail.json' with { type: 'json' };
import { BODY } from './helper.ts';

const box = (s: typeof BODY): number[] => { const v = [9, 9, 9, -9, -9, -9]; for (let i = 0; i < s.position.length; i++) { const a = i % 3; v[a] = Math.min(v[a]!, s.position[i]!); v[a + 3] = Math.max(v[a + 3]!, s.position[i]!); } return v; };
/** The bones that carry some of her skin. */
const bones = (s: typeof BODY): string => { const all = new Set<number>(); for (let i = 0; i < s.bone.length; i++) if (s.share[i]! > 0) all.add(s.bone[i]!); return [...all].sort((x, y) => x - y).join(); };
const count = (s: typeof BODY): number => s.index.length / 3;

test('fewer triangles, the same size, every bone has its skin', () => {
  const less = makeBody(detail.small.bodies); expect(count(less)).toBeLessThan(count(BODY) * 0.72); expect(count(less)).toBeGreaterThan(count(BODY) * 0.5);
  const a = box(BODY), b = box(less); for (let k = 0; k < 6; k++) expect(Math.abs(a[k]! - b[k]!)).toBeLessThan(0.02); expect(bones(less)).toBe(bones(BODY));
});
