// What is going on right now, for everyone who draws, sounds or writes.
// The contract between the parts: docs/architecture/architecture.md.

import type { DayClock } from '../light/clock.ts';
import type { Light } from '../light/light.ts';
import type { Lens } from '../lens/lens.ts';
import type { Board, RideEvent } from '../ride/board.ts';
import type { DayPrint } from '../print/print.ts';
import type { Sea } from '../sea/sea.ts';
import type { World } from '../world/world.ts';
import type { Flow } from './flow.ts';
import type { Settings } from './settings.ts';

/** Something in the world made a sound since the last picture. World place, metres. */
export interface Heard { what: 'bell' | 'gull' | 'dolphin' | 'whale' | 'whaleSong' | 'splash'; x: number; y: number; z: number; /** Which of its notes, 0.. */ note?: number; /** 0..1 */ strength?: number }
/** Water thrown up at a world place: `size` metres across, `up` m/s, drifting with (vx, vz). */
export interface Splash { x: number; y: number; z: number; size: number; up: number; vx?: number; vz?: number; /** Mist instead of drops, 0..1. */ mist?: number }
/** She is not on her board: where she sits, and where the board stands. World place; yaw 0 looks along +x, PI/2 along +z. */
export interface Seat { x: number; y: number; z: number; yaw: number; board: { x: number; y: number; z: number; yaw: number; lean: number } | null }

export interface Moment {
  /** Seconds since the last picture, and since the start. */ dt: number; t: number;
  /** The picture's origin in the world: a thing at world (x, z) is drawn at (x - ox, z - oz). It jumps by steps of 64 m. */ ox: number; oz: number;
  readonly board: Board; readonly sea: Sea; readonly world: World; readonly lens: Lens; readonly light: Light; readonly clock: DayClock; readonly flow: Flow; readonly settings: Settings;
  /** What happened on the board since the last picture. */ readonly events: { e: RideEvent; v: number }[];
  /** What was heard in the world since the last picture: places and animals write it, the sound and the captions read it. */ readonly heard: Heard[];
  /** Water thrown up since the last picture: places and animals write it, the spray reads it. */ readonly splashes: Splash[];
  /** Set by the beach while she sits there. */ seat: Seat | null;
  /** The day that just ended, from the sand until the next wave; null before the first. Set by the beach. */ day: DayPrint | null;
  /** Leaves foam on the water: centre, half length along `angle`, half width, metres; foam, milk and night glow 0..1. */ mark: (x: number, z: number, along: number, wide: number, angle: number, foam: number, milk: number, glow: number) => void;
}
/** A part of the picture, the sound or the screens. */
export interface Part { update(m: Moment): void; /** Also runs while the menu or a hidden tab stops the sea. */ readonly always?: boolean }
