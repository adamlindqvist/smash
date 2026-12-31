import { palette as c } from '../config/palette';
import { createBoatDef, createBucketDef, createCastleDef, createChairDef, createKioskDef, createLighthouseDef, createPalmDef, createParasolDef } from '../destruction/defs/beach';
import { createRockDef, createSignDef } from '../destruction/defs/forest';
import type { DestructibleDef, Spot } from '../destruction/types';
import type { SceneryPlan } from './scenery';
import type { Placement, Toys } from './town';

const at = (x: number, z: number, yaw = 0): Spot => ({ x, z, yaw });

/**
 * The beach east of the town, placed by hand. As in the town, tall things stand to the north and east, and
 * the middle is left open for running, kicking the ball and bouncing.
 */
export function planBeach(): { objects: Placement[]; scenery: SceneryPlan; toys: Toys } {
  const objects: Placement[] = [];
  const add = (def: DestructibleDef, ...places: Spot[]) => { for (const spot of places) objects.push({ def, spots: [spot] }); };

  add(createSignDef('beach', 'right'), at(11.6, 12.6, -0.15));
  add(createSignDef('town', 'left'), at(19.3, 7.6, -0.15));

  add(createLighthouseDef(), at(27.2, -12.4, 0));
  add(createKioskDef(), at(21.4, 3.2, -0.25));
  add(createBoatDef(), at(29.4, -5.2, -0.35));
  add(createCastleDef('big'), at(28.6, 11.4, -0.3), at(20.6, -9.4, -0.2));
  add(createCastleDef('small'), at(26.4, 13.6, 0.6), at(30.0, 5.2, -0.5), at(22.8, -5.6, 0.3), at(29.2, -0.6, 1.2));
  add(createPalmDef(), at(18.8, -1.4, 0.3), at(18.9, -6.0, 5.6), at(23.6, -14.2, 0.2), at(18.9, -13.6, 0.9), at(30.4, -14.4, 0.5), at(18.9, 13.9, 6.0));

  const red = createParasolDef(c.carRed), blue = createParasolDef(c.blue), yellow = createParasolDef(c.orange);
  const redChair = createChairDef(c.carRed), blueChair = createChairDef(c.blue), yellowChair = createChairDef(c.orange);
  add(red, at(28.3, 7.6, 0.2));
  add(redChair, at(27.0, 8.0, -0.9), at(29.6, 8.4, -0.7));
  add(blue, at(28.0, 2.6, 0.5));
  add(blueChair, at(27.2, 0.9, -1.0), at(28.9, 3.9, -0.8));
  add(yellow, at(21.7, -12.6, 0));
  add(yellowChair, at(23.4, -10.6, -0.6));
  add(createBucketDef(c.yellow, c.carRed), at(26.6, 10.9, 0.4), at(22.9, -8.0, -0.5));
  add(createBucketDef(c.blue, c.yellow), at(30.6, 12.6, 0.9), at(27.6, -7.6, 0.2));
  add(createRockDef('small'), at(31.2, -11.6, 0.4), at(30.9, 15.0, 1.3));

  const toys: Toys = {
    crabs: [{ x: 25.4, z: 11.6 }, { x: 30.8, z: 8.6 }, { x: 30.4, z: 0.8 }, { x: 22.4, z: 6.8 }, { x: 25.6, z: -11.2 }, { x: 30.6, z: -8.8 }],
    trampolines: [{ x: 22.6, z: -1.6 }], balls: [{ x: 23.4, z: 12.6, colors: [c.pink, c.teal, c.orange] }],
  };
  return { objects, toys, scenery: { paving: [], flowers: [], covered: () => false } };
}
