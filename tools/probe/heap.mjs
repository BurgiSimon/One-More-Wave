// How much garbage the simulation leaves in each picture, and who leaves it: node tools/probe/heap.mjs [parts]
// `parts` adds places, life, surfer and spray. Limit: docs/architecture/control-manifest.md.
import { Session } from 'node:inspector/promises';
import { Game } from '../../src/game/game.ts';
import { SEA } from '../../src/world/layout.ts';

const g = new Game(SEA, 7), PICTURES = 1800; g.flow.go('watch');
if (process.argv[2] === 'parts') {
  const { Shared } = await import('../../src/gfx/shared.ts'), { Places } = await import('../../src/places/places.ts'), { Life } = await import('../../src/life/life.ts'), { Surfer } = await import('../../src/surfer/surfer.ts'), { Spray } = await import('../../src/gfx/spray.ts'), s = new Shared();
  g.parts.push(new Places(s, g.world), new Life(s, 7), new Surfer(s), new Spray(s, 11, 1));
}
g.startOnWave(SEA.start.x, SEA.start.z, 300, 1); for (let i = 0; i < 1800; i++) g.step(1 / 60);
const look = new Session(); look.connect(); await look.post('HeapProfiler.enable');
await look.post('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
for (let i = 0; i < PICTURES; i++) g.step(1 / 60);
const { profile } = await look.post('HeapProfiler.stopSampling'), by = new Map(); let all = 0;
const walk = (n) => { const c = n.callFrame, k = `${c.functionName || '?'} ${c.url.split('/src/')[1] ?? c.url.split('/').at(-1)}:${c.lineNumber + 1}`; by.set(k, (by.get(k) ?? 0) + n.selfSize); all += n.selfSize; n.children.forEach(walk); }; walk(profile.head);
const kb = (v) => v / PICTURES / 1024; console.log(`${kb(all).toFixed(0)} KB a picture, ${((kb(all) * 60) / 1024).toFixed(1)} MB a second`);
for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(kb(v).toFixed(1).padStart(7), 'KB', k);
if (process.argv[2] !== 'parts' && kb(all) > 200) process.exitCode = 1;
