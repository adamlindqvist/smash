import type * as THREE from 'three';

export interface PartDef {
  name: string;
  /** Authored around the part's own centre. */
  geometry: THREE.BufferGeometry;
  /** Where the part sits on the intact object, which stands on y = 0. */
  at: THREE.Vector3;
  /** Wheels roll (around their local z axis); everything else collides as a box fitted to the geometry. */
  shape: 'box' | 'wheel';
}

/** Speeds in units per second. Speed rather than force, so tuning does not depend on mass. */
export interface LaunchDef { forward: number; up: number; spread: number; spin: number }

/** What one hit does. */
export interface StageDef {
  /** Named parts, everything that is left, or the given number of parts closest to the fist. */
  release: readonly string[] | 'all' | { nearest: number };
  /** Also release the part whose name starts with this and that is farthest from the fist. */
  releaseFarthest?: string;
  /** Damaged versions of parts that stay on. */
  replace?: Readonly<Record<string, THREE.BufferGeometry>>;
  launch: LaunchDef;
  /** Loose bricks thrown out as real physical pieces. */
  bricks?: number;
  /** Leaves the object standing at an angle, in radians, away from the hit. */
  lean?: number;
  /** What is left drops this far, for a storey knocked out from under it. Not for things with `remains`. */
  sink?: number;
}

/** One step of something that can be climbed, solid all the way down to the ground. */
export interface TerraceDef {
  top: number;
  /** Seen from above, around its middle; it has no dents. */
  outline: readonly { x: number; z: number }[];
  /** It is gone after this many. */
  blows: number;
}

export type ObjectKind =
  | 'car' | 'house' | 'tree' | 'lamp' | 'hydrant' | 'fence' | 'bricks'
  | 'pine' | 'bush' | 'rock' | 'stump' | 'logs' | 'mushroom' | 'sign'
  | 'lighthouse' | 'kiosk' | 'palm' | 'parasol' | 'chair' | 'castle' | 'bucket' | 'boat'
  | 'tower' | 'shop' | 'bus' | 'signal' | 'bin' | 'crane' | 'frame' | 'pipes' | 'cone' | 'barrier'
  | 'volcano' | 'skeleton' | 'skull' | 'egg' | 'nest' | 'pillar' | 'gate' | 'cave' | 'hollow' | 'jungle' | 'fern';

/** Everything the destruction system needs to know about a kind of object. New kinds are data, not code. */
export interface DestructibleDef {
  kind: ObjectKind;
  whole: THREE.BufferGeometry;
  parts: readonly PartDef[];
  /** Transparent panes that follow one of the parts. */
  glass?: { geometry: THREE.BufferGeometry; part: string };
  /** Solid footprint of the intact object: full size, centred on it. */
  size: { x: number; y: number; z: number };
  /** What he can climb on, instead of one solid box as large as that. */
  terraces?: readonly TerraceDef[];
  /** How wide it is higher up, if that is much more than its footprint: decides when it hides Buster from view. */
  crown?: number;
  /** Height where the fist lands. */
  hitHeight: number;
  /** Colours of the small debris. For things with leaves, the first three are the colours of those. */
  bits: readonly number[];
  /** One entry per hit it takes to destroy it. */
  stages: readonly StageDef[];
  /** Parts that stay behind when the rest is gone, such as a foundation. */
  remains?: readonly string[];
  /** Coins that lie on its flat top, seen from its middle, until somebody gets up there or it falls apart. */
  treasure?: readonly { x: number; z: number }[];
  /** Breaks when Buster simply runs into it. */
  fragile?: boolean;
  /** A flying piece must be at least this fast to damage it. */
  toughness: number;
  /** Seconds that water shoots up from where it stood. */
  fountain?: number;
  fragmentLifetime: number;
  /** From the last hit until it starts to come back. */
  rebuildDelay: number;
  rebuildTime: number;
}

/** A place where the object can stand. */
export interface Spot { x: number; z: number; yaw: number }
