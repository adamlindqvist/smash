import type { ObjectKind } from '../destruction/types';
import { tuning } from '../config/tuning';
import { areas } from './bounds';
import { HEDGE_LINE } from './layout';

/** A part of the world where hide and seek can be played. */
export interface Zone {
  name: 'town' | 'city' | 'forest' | 'beach' | 'dino';
  /** Nobody gets out of here during a round. */
  area: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Where the first one stands when a round begins; the others stand beside him. */
  start: readonly [x: number, z: number];
  /** What one can hide in. */
  hideouts: ReadonlySet<ObjectKind>;
}

/** From the middle of a hedge to the middle of somebody who stands right beside it. */
const HEDGE = 0.8, [long, wide] = [areas[0]!, areas[1]!], inner = HEDGE_LINE - HEDGE, outer = HEDGE_LINE + HEDGE;

/** They are known by their number on the line, so new ones go last. */
export const zones: readonly Zone[] = [
  { name: 'town', area: { minX: -inner, maxX: inner, minZ: -inner, maxZ: inner }, start: tuning.player.start, hideouts: new Set<ObjectKind>(['car', 'house', 'tree']) },
  { name: 'city', area: { ...wide, maxX: -outer }, start: [-33, 0], hideouts: new Set<ObjectKind>(['tower', 'shop', 'car', 'bus', 'tree']) },
  // Not in the firs: with all of those as well nobody would ever be found.
  { name: 'forest', area: { ...long, maxZ: -outer }, start: [0.35, -25.25], hideouts: new Set<ObjectKind>(['tree']) },
  { name: 'beach', area: { ...wide, minX: outer }, start: [24.9, 6.3], hideouts: new Set<ObjectKind>(['lighthouse', 'kiosk', 'boat', 'palm']) },
  { name: 'dino', area: { ...long, minZ: outer }, start: [-0.4, 34.2], hideouts: new Set<ObjectKind>(['cave', 'hollow', 'egg', 'skull', 'jungle']) },
];

/** Where the second to fifth player begin, seen from the first. */
export const BESIDE = [[-2, -0.4], [-0.4, 2.4], [-3, 2], [-4.2, 0]] as const;

export const isWithin = ({ area }: Zone, { x, z }: { x: number; z: number }): boolean => x >= area.minX && x <= area.maxX && z >= area.minZ && z <= area.maxZ;
