import type { ObjectKind } from '../destruction/types';

/** What everything is worth when it falls apart. As many coins as this jump out of it, to be picked up, so that even somebody who cannot count sees that a house is more than a fence. */
export const coins: Record<ObjectKind, number> = {
  lighthouse: 10, volcano: 10, tower: 8, crane: 8, frame: 6, house: 5, shop: 5, bus: 5, kiosk: 5, car: 3, boat: 3,
  tree: 2, pine: 2, palm: 2, rock: 2, lamp: 2, castle: 2,
  signal: 2, pipes: 2,
  cave: 4, skeleton: 4, skull: 3, egg: 2, gate: 2, hollow: 2, jungle: 2, pillar: 1, nest: 1, fern: 1,
  hydrant: 1, bin: 1, cone: 1, barrier: 1, fence: 1, bricks: 1, bush: 1, stump: 1, logs: 1, mushroom: 1, sign: 1, parasol: 1, chair: 1, bucket: 1,
};
