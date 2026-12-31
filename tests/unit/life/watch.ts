// Somebody who watches the animals for a while and writes down what they do:
// the whole game without a picture, the ghost riding, everything seeded.
import { Game } from '../../../src/game/game.ts';
import type { Heard, Splash } from '../../../src/game/moment.ts';
import { Company } from '../../../src/life/company.ts';
import type { Pose } from '../../../src/life/pose.ts';
import type { Layout } from '../../../src/world/layout.ts';
import { FIRST } from '../../../src/world/first.ts';
import { putOn } from '../help/giants.ts';

export type Kind = 'pelicans' | 'terns' | 'dolphins' | 'whale' | 'flyers';
export const KINDS: readonly Kind[] = ['pelicans', 'terns', 'dolphins', 'whale', 'flyers'];
/** Everyone of one kind, also those that are not there now (size 0). */
export function poses(c: Company, k: Kind): Pose[] {
  switch (k) { case 'pelicans': return c.pelicans.birds.map((b) => b.pose); case 'terns': return c.terns.colonies.flatMap((q) => q.birds.map((b) => b.pose)); case 'dolphins': return c.dolphins.pod.map((d) => d.pose); case 'whale': return [c.whale.pose]; case 'flyers': return c.flyers.fish.map((f) => f.pose); }
}
export interface Plan { seconds: number; hour?: number; seed?: number; fps?: number; /** On a breaking wave, on the wave of a reef by its name, or floating in open water at a place. */ at?: 'wave' | { readonly reef: string } | readonly [number, number]; call?: readonly Kind[]; layout?: Layout; each?: (c: Company, g: Game, i: number) => void }
export interface Notes {
  readonly game: Game; readonly life: Company; readonly heard: Heard[]; readonly splashes: Splash[]; marks: number;
  /** Somebody appeared or was gone from one picture to the next while the lens could see that place. */ readonly pops: string[]; /** Somebody was somewhere else at once. */ readonly leaps: string[];
  /** Least distance to her and to the lens, metres. */ readonly toHer: Record<Kind, number>; readonly toLens: Record<Kind, number>; /** Seconds in the picture. */ readonly seen: Record<Kind, number>;
}
const all = (v: number): Record<Kind, number> => ({ pelicans: v, terns: v, dolphins: v, whale: v, flyers: v });

/** Lets the sea run and watches. */
export function watch(p: Plan): Notes {
  const { seconds, hour = 9.5, seed = 7, fps = 30, at = 'wave', call = [], layout = FIRST } = p, game = new Game(layout, seed), life = new Company(seed); game.clock.hour = hour; game.flow.go('watch'); game.clock.update = () => {}; /* the ghost rides as it does under Just watch; the hour moves only when a test moves it */ if (at === 'wave') game.startOnWave(300, 600); else if ('reef' in at) { const r = layout.reefs.find((q) => q.name === at.reef); if (!r) throw new Error(at.reef); game.start(r.x, r.z); game.step(1 / fps); if (!putOn(game, r)) throw new Error(`no wave on ${at.reef}`); } else game.start(at[0], at[1]); for (const k of call) life.call(k);
  const n: Notes = { game, life, heard: [], splashes: [], marks: 0, pops: [], leaps: [], toHer: all(999), toLens: all(999), seen: all(0) }, was = new Map<Pose, { x: number; y: number; z: number; size: number; seen: boolean }>(); game.moment.mark = () => { n.marks++; };
  let step = 0; game.parts.push({ update(m) {
    life.update(m); const s = life.senses, b = m.board.p; n.heard.push(...m.heard.map((h) => ({ ...h }))); n.splashes.push(...m.splashes.map((q) => ({ ...q })));
    for (const k of KINDS) { let any = false; for (const [i, o] of poses(life, k).entries()) {
      // what is well under water or a mere speck in the haze cannot be seen
      const there = o.size > 0.1, under = there && (k === 'dolphins' ? o.over > 2.6 : o.y < s.water(o.x, o.z) - (k === 'whale' ? 4 : 0.2)), seen = there && !under && s.seen(o.x, o.y, o.z, k === 'whale' ? 5 : 0.6), q = was.get(o);
      if (there) { n.toHer[k] = Math.min(n.toHer[k], Math.hypot(o.x - b.x, o.y - b.y - 0.9, o.z - b.z)); n.toLens[k] = Math.min(n.toLens[k], s.far(o.x, o.y, o.z)); }
      if (q && !s.moved) { if (Math.abs(o.size - q.size) > 0.3 && (seen || q.seen)) n.pops.push(`${m.t.toFixed(1)} ${k} ${i} at ${s.far(o.x, o.y, o.z).toFixed(0)} m`); const v = Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) / m.dt; if (seen && q.seen && v > 45) n.leaps.push(`${m.t.toFixed(1)} ${k} ${i} ${v.toFixed(0)} m/s`); }
      any ||= seen; was.set(o, { x: o.x, y: o.y, z: o.z, size: o.size, seen });
    } if (any) n.seen[k] += m.dt; }
    p.each?.(life, game, step++);
  } });
  for (let i = 0; i < seconds * fps; i++) game.step(1 / fps); return n;
}
