// Reads data/sea.json: where the reefs, islands, rocks, rips, bells and beaches are.

import { Edge, type Reef, type Section } from '../sea/reef.ts';
import file from '../../data/sea.json' with { type: 'json' };
import { CELERITY } from '../sea/sea.ts';
import { island, type Island, type Look } from './terrain.ts';

/** A round rock, or a long one with half axis (ax, az). */
export interface Rock { readonly x: number; readonly z: number; readonly r: number; readonly ax: number; readonly az: number }
/** Water running out to sea along a path of places, `wide` metres across, at up to `speed` m/s. */
export interface Rip { readonly path: readonly (readonly [x: number, z: number])[]; readonly wide: number; readonly speed: number; /** How much of its pull goes toward its middle, for every metre beside it, where it holds somebody. */ readonly in?: number }
/** A bell on a buoy: it strikes one note of five. */
export interface Buoy { readonly x: number; readonly z: number; readonly note: number }
/** Sand to ride onto. The water's edge is at (x, z), `wide` metres of it; `yaw` looks from the sand out to sea (PI / 2 is +z); the island's rip starts at (rx, rz). */
export interface Beach { readonly name: string; readonly island: string; readonly x: number; readonly z: number; readonly wide: number; readonly yaw: number; readonly rx: number; readonly rz: number }
/** Something with a name: how high its top is above the water, metres. */
export interface Named { readonly name: string; readonly x: number; readonly z: number; readonly top: number; readonly kind: 'island' | 'reef' | 'mark' }
export interface Layout { readonly reefs: readonly Reef[]; readonly islands: readonly Island[]; readonly rocks: readonly Rock[]; readonly rips: readonly Rip[]; readonly buoys: readonly Buoy[]; readonly beaches: readonly Beach[]; readonly names: readonly Named[]; /** How tall one line of swell after the other stands. */ readonly set?: readonly number[]; /** Where the first visit begins. */ readonly start: { readonly x: number; readonly z: number } }

export const edge = (s: readonly Section[] | null): Edge | null => (s ? new Edge(s, CELERITY) : null);

/** How data/sea.json is written. An edge is "seconds/speed/hollow/size seconds/speed/hollow/size ...". Places of an island (rip, beach, rocks) count from its middle, for `turn` 1; its mirror image turns them too. */
export interface SeaFile {
  readonly reefs: readonly { readonly name: string; readonly x: number; readonly z: number; readonly right: string | null; readonly left: string | null; readonly deep?: number; readonly swing?: number }[]; readonly set?: readonly number[];
  readonly islands: readonly { readonly name: string; readonly look: string; readonly x: number; readonly z: number; readonly turn: number; readonly rip?: readonly (readonly number[])[]; readonly beach?: { readonly name: string; readonly x: number; readonly z: number; readonly wide: number; readonly yaw: number } }[];
  readonly rocks: readonly (readonly number[])[]; readonly buoys: readonly (readonly number[])[]; readonly rip: Omit<Rip, 'path'>; /** Rips beside reefs, as places in the sea; those beside an island are written with it. */ readonly rips?: readonly (readonly (readonly number[])[])[]; readonly start: readonly number[];
}
export const sections = (s: string | null): Section[] | null => (s ? s.split(' ').map((q) => { const [secs, speed, hollow, size] = q.split('/').map(Number) as [number, number, number, number]; return { secs, speed, hollow, size }; }) : null);

/** Turns the file into the sea. */
export function readSea(f: SeaFile): Layout {
  const reefs = f.reefs.map((r, i) => ({ id: i + 1, name: r.name, x: r.x, z: r.z, size: 1, right: edge(sections(r.right)), left: edge(sections(r.left)), ...(r.deep ? { deep: r.deep } : {}), swing: r.swing ?? 0.6 })), beaches: Beach[] = [], rips: Rip[] = [];
  const islands = f.islands.map((i, n) => {
    const turn = i.turn < 0 ? -1 : 1, path = i.rip?.map(([x, z]) => [i.x + turn * x!, i.z + z!] as const); if (path) rips.push({ path, ...f.rip }); let beach: Beach | null = null;
    if (i.beach) { const yaw = (i.beach.yaw * Math.PI) / 180; beach = { name: i.beach.name, island: i.name, x: i.x + turn * i.beach.x, z: i.z + i.beach.z, wide: i.beach.wide, yaw: turn > 0 ? yaw : Math.PI - yaw, rx: path ? path[0]![0] : i.x, rz: path ? path[0]![1] : i.z }; beaches.push(beach); }
    return island(n + 1, i.name, i.look as Look, i.x, i.z, turn, beach);
  });
  for (const path of f.rips ?? []) rips.push({ path: path.map(([x, z]) => [x!, z!] as const), ...f.rip });
  const names: Named[] = [...islands.map((i) => ({ name: i.name, x: i.x, z: i.z, top: i.look === 'lamp' ? 28 : i.height, kind: 'island' as const })), ...f.reefs.map((r) => ({ name: r.name, x: r.x, z: r.z - 60, top: r.deep ? 20 : 5, kind: 'reef' as const }))];
  return { reefs, islands, rocks: f.rocks.map(([x, z, r, ax, az]) => ({ x: x!, z: z!, r: r!, ax: ax ?? 0, az: az ?? 0 })), rips, buoys: f.buoys.map(([x, z, note]) => ({ x: x!, z: z!, note: note! })), beaches, names, set: f.set ?? [1], start: { x: f.start[0]!, z: f.start[1]! } };
}
/** The sea of the game: design/gdd/sea-and-places.md. */
export const SEA: Layout = readSea(file as SeaFile);
