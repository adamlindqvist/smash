import { palette as c } from '../config/palette';
import { createPalmDef } from '../destruction/defs/beach';
import { createCaveDef, createEggDef, createFernDef, createGateDef, createHollowDef, createJungleDef, createNestDef, createPillarDef, createSkeletonDef, createSkullDef, createVolcanoDef, HALF_GATE } from '../destruction/defs/dino';
import { createRockDef, createSignDef } from '../destruction/defs/forest';
import type { DestructibleDef, Spot } from '../destruction/types';
import { dinoOpening } from './layout';
import type { SceneryPlan } from './scenery';
import type { Placement, Toys } from './town';

const at = (x: number, z: number, yaw = 0): Spot => ({ x, z, yaw });
/** Bare ground where nothing grows: around the volcano, and where the bones were dug out. */
const BARE = [{ x: 6.4, z: 27.6, width: 9.6, depth: 9.4, color: c.ash }, { x: 6.9, z: 40.5, width: 10.6, depth: 4.6, color: c.sandLight }] as const;

/**
 * The land of the dinosaurs south of the town, placed by hand. Nothing tall stands right behind the town's hedge: from there it
 * would be in front of whoever plays in town, since the camera looks in from the south.
 */
export function planDino(): { objects: Placement[]; scenery: SceneryPlan; toys: Toys } {
  const objects: Placement[] = [];
  const add = (def: DestructibleDef, ...places: Spot[]) => { for (const spot of places) objects.push({ def, spots: [spot] }); };

  add(createSignDef('dino', 'down'), at(-7.6, 12.4, -0.15));
  add(createSignDef('town', 'up'), at(-2.2, 21.9, -0.15));
  add(createGateDef(), at(dinoOpening.x - HALF_GATE, 19.3, 0), at(dinoOpening.x + HALF_GATE, 19.3, Math.PI));

  add(createVolcanoDef(), at(6.4, 27.6));
  add(createSkeletonDef(), at(5.2, 40.6, -0.1));
  add(createSkullDef(), at(10.8, 40.2, -0.45));
  add(createCaveDef(), at(-11.3, 39.2, -0.15));
  add(createHollowDef(), at(-0.6, 45.0, 0.2), at(-8.4, 31.0, 1.25), at(-13.3, 21.9, 0.15));
  add(createJungleDef(), at(-14.9, 26.4, 0.2), at(-15.1, 34.9, 1.1), at(-15.0, 45.4, 2.3), at(-8.2, 46.5, 0.7), at(15.3, 34.0, 1.6), at(-0.6, 40.4, 2.9), at(7.6, 46.9, 0.4), at(15.4, 25.4, 2.0));

  const teal = createEggDef(0xfff2cf, c.teal), purple = createEggDef(0xffd9e6, c.purple), orange = createEggDef(0xd9f0ff, c.orange);
  add(createNestDef(), at(-11.9, 30.6));
  add(teal, at(-12.7, 30.2, 0.2), at(10.4, 37.3, 0.5));
  add(purple, at(-11.1, 30.5, 0.9), at(-7.2, 36.7, 1.4));
  add(orange, at(-5.0, 32.3, 0.4), at(-9.5, 24.9, 2.1));

  add(createPillarDef(4), at(15.3, 30.4, 0.4), at(-5.2, 37.0, 0.9));
  add(createPillarDef(3), at(-10.9, 19.9, 1.0), at(4.4, 37.5, 0.3));
  add(createPillarDef(2), at(0.9, 18.9, 2.0), at(-3.9, 46.9, 0.2), at(-5.3, 29.8, 0.6));
  add(createPalmDef(), at(14.9, 20.3, 2.4), at(-15.1, 19.6, 0.4), at(-15.1, 41.0, 1.4), at(1.3, 47.3, 0.6));
  add(createRockDef('big'), at(-11.6, 47.0, 0.5), at(-13.5, 43.0, 1.4));
  add(createRockDef('small'), at(1.7, 25.4, 0.5), at(1.0, 30.9, 0.5), at(-12.2, 27.6, 1.4), at(11.6, 47.1, 0.3), at(12.4, 18.5, 0.9), at(-3.6, 43.3, 2.0));
  const pink = createFernDef(c.pink), yellow = createFernDef(c.yellow);
  add(pink, at(-8.9, 21.8, 0), at(2.6, 23.4, 1), at(-10.0, 27.9, 2), at(10.6, 18.7, 0.5), at(3.0, 36.8, 2), at(-9.9, 44.5, 1), at(14.9, 47.2, 0.3));
  add(yellow, at(4.6, 18.0, 1), at(-2.4, 31.6, 0), at(-13.3, 36.4, 2), at(7.6, 37.2, 1), at(-6.3, 43.6, 0), at(1.6, 42.9, 2), at(15.3, 39.9, 1));

  const toys: Toys = {
    crabs: [], balls: [],
    dinos: [{ x: -2.0, z: 27.6 }, { x: 0.8, z: 37.9 }, { x: -6.6, z: 34.0 }, { x: 11.6, z: 20.9 }, { x: -6.3, z: 41.2 }, { x: 10.9, z: 32.6 }],
    trampolines: [{ x: -6.7, z: 26.9, geyser: true }, { x: 4.4, z: 44.4, geyser: true }, { x: 13.9, z: 36.9, geyser: true }],
  };
  return {
    objects, toys,
    scenery: { paving: [], flowers: [[-7.4, 17.9], [8.9, 21.9], [-11.6, 36.0], [-3.9, 41.3], [13.0, 41.2], [2.6, 32.2]], covered: (x, z) => BARE.some((b) => Math.hypot((x - b.x) / (b.width / 2), (z - b.z) / (b.depth / 2)) < 1.08), bare: BARE },
  };
}
