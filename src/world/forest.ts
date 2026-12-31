import { palette as c } from '../config/palette';
import { createBushDef, createGiantTreeDef, createLogsDef, createMushroomDef, createPineDef, createRockDef, createSignDef, createStumpDef } from '../destruction/defs/forest';
import { createTreeDef } from '../destruction/defs/tree';
import type { DestructibleDef, Spot } from '../destruction/types';
import { FOREST_LINE, HEDGE_LINE, trailDistance } from './layout';
import type { SceneryPlan } from './scenery';
import type { Placement } from './town';

/** Enough for him to pass between two things that are in his way. */
const PASSAGE = 1.35;
/** The clearing with the giant tree. */
const GLADE = { x: 0.6, z: -33.4, radius: 4.6 };

/**
 * The forest north of the town. The landmarks along the trail are placed by hand; the woods around them
 * grow by themselves, the same way every time, but never on the trail or so close that he gets stuck.
 */
export function planForest(): { objects: Placement[]; scenery: SceneryPlan } {
  const objects: Placement[] = [], taken: { x: number; z: number; r: number; solid: boolean }[] = [];
  let seed = 4711;
  const random = (min = 0, max = 1) => min + ((seed = (seed * 16807) % 2147483647) / 2147483647) * (max - min);

  const add = (def: DestructibleDef, x: number, z: number, yaw = 0) => {
    const spot: Spot = { x, z, yaw };
    objects.push({ def, spots: [spot] });
    taken.push({ x, z, r: Math.max(def.size.x, def.size.z) / 2, solid: !def.fragile });
  };
  /** Tries to fit in `count` of them, chosen in turn from `defs`. `room` is how far from the trail they start. */
  const grow = (count: number, defs: readonly DestructibleDef[], room: number, farthest = Infinity) => {
    for (let tries = 0, placed = 0; tries < 4000 && placed < count; tries++) {
      const def = defs[placed % defs.length]!, r = Math.max(def.size.x, def.size.z) / 2, solid = !def.fragile;
      const x = random(-HEDGE_LINE + 1.4 + r, HEDGE_LINE - 1.4 - r), z = random(FOREST_LINE + 1.4 + r, -HEDGE_LINE - 1.8 - r), away = trailDistance(x, z) - r;
      if (away < room || away > farthest || Math.hypot(x - GLADE.x, z - GLADE.z) < GLADE.radius + r) continue;
      if (taken.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + r + (solid && o.solid ? PASSAGE : 0.5))) continue;
      add(def, x, z, random(0, Math.PI * 2));
      placed++;
    }
  };

  const small = createPineDef('small'), tall = createPineDef('tall'), leafy = createTreeDef(), autumn = createTreeDef({ light: c.autumn, dark: c.autumnDark });
  const boulder = createRockDef('big'), stone = createRockDef('small'), logs = createLogsDef(), stump = createStumpDef(), bush = createBushDef();
  const red = createMushroomDef(c.apple), orange = createMushroomDef(c.orange);

  // One sign on each side of the hedge. Both face south, because that is where the camera always is.
  add(createSignDef('forest', 'right'), -5.8, -10.9, 0);
  add(createSignDef('town', 'down'), -1.2, -19.0, -0.2);
  add(createGiantTreeDef(), GLADE.x, GLADE.z, 0.35);
  // Around the giant: things to run through, and a boulder on either side.
  add(boulder, -3.4, -31.6, 0.5);
  add(boulder, 4.4, -35.0, 2.2);
  add(logs, 3.8, -30.2, 0.7);
  add(logs, -2.7, -35.6, -0.5);
  add(red, 1.9, -30.0, 0.4);
  add(red, -1.6, -29.2, 1.9);
  // The first things he meets on the way in.
  add(autumn, -7.4, -20.3, 0.4);
  add(stone, 0.6, -21.0, 0.3);
  add(logs, -5.7, -22.5, 1.2);
  add(boulder, 8.0, -21.4, 0.2);

  grow(9, [boulder, stone, stone], 0.35, 2.6);
  grow(5, [stump], 0.3, 3);
  grow(4, [logs], 0.3, 2.5);
  grow(50, [tall, small, leafy, tall, small, autumn], 0.55);
  grow(16, [red, bush, orange, bush], 0.1, 2.2);

  const flowers: [number, number][] = [];
  for (let tries = 0; tries < 2000 && flowers.length < 13; tries++) {
    const x = random(-15.5, 15.5), z = random(FOREST_LINE + 1.8, -HEDGE_LINE - 1.4), away = trailDistance(x, z);
    if (away < 0.6 || away > 2.6 || taken.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 0.8) || flowers.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 3)) continue;
    flowers.push([x, z]);
  }
  return { objects, scenery: { paving: [], flowers, covered: () => false } };
}
