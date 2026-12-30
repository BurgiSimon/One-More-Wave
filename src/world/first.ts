// A stand-in sea until the real one is drawn: two reefs.
import type { Layout } from './layout.ts';
import { edge } from './layout.ts';
import { island } from './terrain.ts';
const a = [{ secs: 3, speed: 8, hollow: 0.8 }, { secs: 17, speed: 9.5, hollow: 1 }, { secs: 8, speed: 8.5, hollow: 0.2 }, { secs: 10, speed: 10, hollow: 1 }], b = [{ secs: 8, speed: 8, hollow: 0.1 }, { secs: 12, speed: 10, hollow: 1 }, { secs: 8, speed: 8, hollow: 0.2 }];
const SAND = { name: 'First Sand', island: 'First Island', x: 900, z: 928, wide: 60, yaw: -Math.PI / 2, rx: 990, rz: 940 };
export const FIRST: Layout = { reefs: [{ id: 1, x: 300, z: 700, size: 1, right: edge(a), left: edge(a) }, { id: 2, x: 1000, z: 300, size: 0.9, right: edge(b), left: edge(b) }, { id: 3, x: 1700, z: 1500, size: 1.1, right: edge(a), left: edge(b) }, { id: 4, x: 400, z: 1900, size: 0.8, right: edge(b), left: edge(b) }], islands: [island(1, 'First Island', 'cay', 900, 1000, 1, SAND, [{ x: 0, z: 0, r: 72, ax: 20, az: 0, high: 26, peak: [-0.3, 0.2], cliff: 4, soft: 1.1, rough: 0.05 }])], rocks: [], rips: [{ path: [[990, 930], [1000, 1010], [990, 1090]], wide: 24, speed: 3.5 }],
  buoys: [{ x: 360, z: 660, note: 1 }, { x: 1040, z: 330, note: 3 }], beaches: [SAND], names: [{ name: 'First Island', x: 900, z: 1000, top: 26, kind: 'island' }, { name: 'First Reef', x: 300, z: 700, top: 2, kind: 'reef' }], start: { x: 300, z: 600 } };
