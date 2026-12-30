// Parts never import each other: docs/architecture/adr-0006-parts-and-moment.md.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, normalize, dirname } from 'node:path';
import { expect, test } from 'vitest';

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : []; });
const PARTS = ['surfer', 'places', 'life', 'beach', 'sound', 'input', 'ui'], NODE = ['core', 'sea', 'light', 'ride', 'world', 'lens', 'print'];
const imports = (f: string): { to: string; type: boolean }[] => [...readFileSync(f, 'utf8').matchAll(/(import|export)\s+(type\s+)?[^'"]*?from\s+['"](\.[^'"]+)['"]/g)].map((m) => ({ to: normalize(join(dirname(f), m[3]!)), type: !!m[2] }));

test('a part imports no other part', () => { const bad: string[] = []; for (const f of files('src')) { const mine = f.split('/')[1]!; if (!PARTS.includes(mine)) continue; for (const i of imports(f)) { const other = i.to.split('/')[1]!; if (PARTS.includes(other) && other !== mine && !i.type) bad.push(`${f} -> ${i.to}`); } } expect(bad).toEqual([]); });
test('the simulation needs no page', () => { const bad: string[] = []; for (const f of files('src')) if (NODE.includes(f.split('/')[1]!)) for (const i of imports(f)) if (['gfx', 'ui', 'input'].includes(i.to.split('/')[1]!) && !i.type) bad.push(`${f} -> ${i.to}`); expect(bad).toEqual([]); });
