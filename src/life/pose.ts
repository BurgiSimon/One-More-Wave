// Between behaviour and picture: the one thing the two agree on.

/** How one animal stands in the world, and how it holds itself. */
export interface Pose {
  /** World place, metres. */ x: number; y: number; z: number;
  /** Radians. Yaw 0 looks along +x, PI/2 along +z; pitch lifts the nose; roll lowers the right side. */ yaw: number; pitch: number; roll: number;
  /** 1 is life size, 0 not there. */ size: number;
  /** Where in the beat of wing or tail it is, radians, and how strong the beat is, 0..1. */ beat: number; stroke: number;
  /** Wings drawn in, 0..1; or for a swimmer how far the back is arched, radians from nose to tail. */ fold: number;
  /** Wings held higher, radians; or the tail lifted, radians. */ lift: number;
  /** The water beside a swimmer: how it leans (x and z of its normal), how high it stands above the middle of the body, metres, and how many metres of water one can look through. */ nx: number; nz: number; over: number; through: number;
}
export const pose = (): Pose => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, size: 0, beat: 0, stroke: 0, fold: 0, lift: 0, nx: 0, nz: 0, over: 0, through: 0 });
