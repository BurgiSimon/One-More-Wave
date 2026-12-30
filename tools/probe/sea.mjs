// Runs the sea on its own and looks for holes, jumps and water that is upside down.
import { Sea, spot, GAP, CELERITY } from '../../src/sea/sea.ts';
import { Breaks } from '../../src/sea/breaks.ts';
import { Edge } from '../../src/sea/reef.ts';
import { Ground } from '../../src/sea/ground.ts';
const secs = [{ secs: 5, speed: 7, hollow: 0.5 }, { secs: 6, speed: 9, hollow: 0.9 }, { secs: 8, speed: 7.5, hollow: 0.2 }, { secs: 6, speed: 9.5, hollow: 1 }];
const reefs = [{ id: 1, x: 300, z: 700, size: 1, right: new Edge(secs, CELERITY), left: new Edge(secs, CELERITY) }];
const t0 = performance.now(), g = new Ground(reefs, [{ id: 2, name: 'a', x: 900, z: 900, rx: 60, rz: 40, height: 20 }]);
console.log('ground', (performance.now() - t0).toFixed(0), 'ms', 'run', reefs[0].right.run);
const sea = new Sea(7), br = new Breaks(sea); sea.delay = (x, z) => g.held.read(x, z); sea.swellAt = (x, z) => g.tall.read(x, z); br.step(0, reefs);
let maxTilt = 0, maxCurv = 0;
for (let z = 0; z < 2496; z += 24) for (let x = 0; x < 2496; x += 12) { const a = g.held.read(x - 6, z), b = g.held.read(x + 6, z), c = g.held.read(x, z); maxTilt = Math.max(maxTilt, Math.abs(b - a) / 12); maxCurv = Math.max(maxCurv, Math.abs(a + b - 2 * c) / 36); }
console.log('steepest crest', (Math.atan(maxTilt) * 57.3).toFixed(1), 'deg; tightest bend', (1 / maxCurv).toFixed(0), 'm');
const o = spot(), q = spot(); let jump = 0, nan = 0, n = 0, ms = 0, top = 0, vmax = 0, err = 0;
const p0 = { x: 0, y: 0, z: 0 };
for (let i = 0; i < 1500; i++) {
  sea.t += 1 / 60; br.step(1 / 60, reefs);
  if (i % 50) continue;
  for (const b of sea.breaks) for (let j = -30; j < 40; j++) {
    const x = b.xr + j * 1.3; let py = null;
    for (let s = -52; s <= 52; s += 0.25) { const h = sea.point(x, sea.crestZ(b.line, x) + s, p0); n++; if (!Number.isFinite(p0.y)) nan++; if (py) { const d = Math.hypot(p0.y - py.y, p0.z - py.z); jump = Math.max(jump, d); } py = { ...p0 }; top = Math.max(top, p0.y); }
  }
  const b = sea.breaks[0]; if (b) { const t1 = performance.now(); for (let j = 0; j < 200; j++) sea.at(b.xr + 5, b.line, -3 + j * 0.05, o); ms += performance.now() - t1; const h = sea.heightAt(b.xr + 12, b.reef.z - b.zetaR + 1, q); err = Math.max(err, Math.hypot(q.p.x - b.xr - 12, q.p.z - (b.reef.z - b.zetaR + 1))); }
}
console.log({ breaks: sea.breaks.length, n, nan, jump, top, usPerSpot: (ms / 30 / 200) * 1000, heightErr: err });
console.log(sea.breaks.map((b) => `${b.line}: zeta ${b.zetaR.toFixed(0)} x ${b.xl.toFixed(0)}..${b.xr.toFixed(0)} v ${b.vr.toFixed(1)} pow ${b.powerR.toFixed(2)} hol ${b.hollowR.toFixed(2)}`).join('\n'));
