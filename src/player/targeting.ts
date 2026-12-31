import { angleDelta } from '../core/math';
import { tuning } from '../config/tuning';
import type { Hit } from '../destruction/destructible';

/** Something that can be punched. */
export interface Target {
  readonly canBeHit: boolean;
  /** Small stuff he can also just run through. */
  readonly isFragile?: boolean;
  /** Somebody else's Buster, who may run away. */
  readonly isFriend?: boolean;
  nearestPoint(x: number, z: number): { x: number; z: number; distance: number };
  hit(hit: Hit): boolean;
}

export interface Aim<T extends Target = Target> { target: T; x: number; z: number; distance: number; angle: number }

/**
 * Picks what the child most likely means: close things win, and of those the ones he is facing.
 * Anything within range will do, even behind him, unless it has to be within `widest` of straight ahead. Nobody has to aim.
 */
export function chooseTarget<T extends Target>(targets: readonly T[], x: number, z: number, heading: number, widest = Infinity): Aim<T> | null {
  let best: Aim<T> | null = null, lowest = Infinity;
  for (const target of targets) {
    if (!target.canBeHit) continue;
    const p = target.nearestPoint(x, z);
    if (p.distance > tuning.smash.range) continue;
    // Nobody aims for the fence when there is a house behind it.
    const angle = Math.atan2(p.x - x, p.z - z), aside = Math.abs(angleDelta(heading, angle)), cost = p.distance + aside * 0.7 + (target.isFragile ? 1.6 : 0);
    if (cost < lowest && aside <= widest) { lowest = cost; best = { target, x: p.x, z: p.z, distance: p.distance, angle }; }
  }
  return best;
}
