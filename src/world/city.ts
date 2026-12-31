import { palette as c } from '../config/palette';
import { createParasolDef } from '../destruction/defs/beach';
import { createCarDef } from '../destruction/defs/car';
import { BARRIER_LENGTH, createBarrierDef, createBinDef, createBusDef, createConeDef, createCraneDef, createFrameDef, createPipesDef, createSignalDef } from '../destruction/defs/city';
import { createSignDef } from '../destruction/defs/forest';
import { createHydrantDef, createLampDef, createStackDef } from '../destruction/defs/street';
import { createShopDef, createTowerDef, type TowerStyle } from '../destruction/defs/tower';
import { createTreeDef } from '../destruction/defs/tree';
import type { DestructibleDef, Spot } from '../destruction/types';
import type { SceneryPlan } from './scenery';
import type { Base } from './streets';
import type { Placement, Toys } from './town';

const SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI;
const at = (x: number, z: number, yaw = 0): Spot => ({ x, z, yaw });

/** Two blocks of them north of the main street, with an alley behind the front row. */
const TOWERS: readonly (readonly [TowerStyle, Spot])[] = [
  ['orange', at(-28.9, -5.4)], ['sky', at(-23.2, -5.4)], ['cream', at(-28.2, -12.6)], ['red', at(-22.4, -12.6)],
  ['mint', at(-40.4, -5.4)], ['cream', at(-46.2, -5.4)], ['orange', at(-40.9, -12.6)], ['sky', at(-46.9, -12.6)],
];
/** Each has a trampoline in front of it, on the side of the camera: up the screen and he lands on the roof. */
const SHOPS = [['donut', at(-28.7, 7.7)], ['pizza', at(-22.6, 7.7)], ['burger', at(-41.2, 7.7)]] as const;
const BOUNCE = 4.2;

/**
 * The city west of the town, placed by hand. What is tall stands north of the main street, and what is low south of it, so
 * that nothing is between him and the camera when he runs along it.
 */
export function planCity(): { objects: Placement[]; scenery: SceneryPlan; toys: Toys } {
  const objects: Placement[] = [], bases: Base[] = [];
  const add = (def: DestructibleDef, ...places: Spot[]) => { for (const spot of places) objects.push({ def, spots: [spot] }); };
  const build = (def: DestructibleDef, spot: Spot) => { add(def, spot); bases.push({ ...spot, width: def.size.x + 0.4, depth: def.size.z + 0.4 }); };

  const towers = new Map<TowerStyle, DestructibleDef>();
  for (const [style, spot] of TOWERS) { if (!towers.has(style)) towers.set(style, createTowerDef(style)); build(towers.get(style)!, spot); }
  for (const [ware, spot] of SHOPS) build(createShopDef(ware), spot);

  // Parked, on the right-hand side of the street. Each has a second place in case he blocks the first.
  const taxi = createCarDef(c.yellow, 'taxi');
  objects.push(
    { def: taxi, spots: [at(-24.4, 2.35, SOUTH), at(-20.8, -1.15, NORTH)] },
    { def: taxi, spots: [at(-42.2, -1.15, NORTH), at(-49.2, 2.35, SOUTH)] },
    { def: taxi, spots: [at(-32.75, 9.6, EAST), at(-36.25, -13.4, WEST)] },
    { def: createCarDef(c.purple), spots: [at(-36.25, -8.6, WEST), at(-32.75, -7.4, EAST)] },
    { def: createCarDef(c.teal), spots: [at(-27.2, -1.15, NORTH), at(-20.4, 2.35, SOUTH)] },
    { def: createBusDef(), spots: [at(-43.6, 2.2, SOUTH), at(-47.4, -1.05, NORTH)] },
  );

  add(createSignalDef(), at(-31.05, -2.85), at(-37.95, -2.85), at(-31.05, 4.05), at(-37.95, 4.05));
  add(createLampDef(),
    at(-26.05, -2.75, SOUTH), at(-19.4, -2.75, SOUTH), at(-43.3, -2.75, SOUTH), at(-49.4, -2.75, SOUTH), at(-25.6, 3.95, NORTH), at(-44.6, 3.95, NORTH),
    at(-31.15, -9.2, WEST), at(-37.85, -9.2, EAST), at(-31.15, 12.4, WEST), at(-37.85, 13.0, EAST));
  add(createHydrantDef(), at(-20.6, -3.0), at(-38.05, 9.2, EAST), at(-31.0, 10.4, WEST));
  add(createBinDef(), at(-26.0, -4.4), at(-43.3, -4.4), at(-31.25, 5.4), at(-25.6, 5.6), at(-38.3, 5.8), at(-19.0, -9.4), at(-49.9, -9.0));
  add(createTreeDef(), at(-18.9, -6.2, 0.7), at(-19.2, 13.8, 1.9), at(-29.9, 14.9, 0.4), at(-49.8, -6.2, 2.4));
  // A place to sit outside, between the shops.
  add(createParasolDef(c.carRed), at(-18.8, 9.4, 0.3));
  add(createParasolDef(c.yellow), at(-26.0, 12.4, 0.9));
  add(createStackDef(1), at(-22.4, 14.9, 0.1));

  // The building site takes up the south-western corner. The crane swings its load over the house that is not finished.
  add(createFrameDef(), at(-48.3, 7.4));
  add(createCraneDef(), at(-45.6, 12.9, 2.45));
  add(createPipesDef(), at(-49.6, 13.6, 0.25));
  add(createStackDef(0), at(-41.2, 15.2, 0.05));
  add(createBarrierDef(), ...[0, 1, 2].map((i) => at(-49.8 + i * (BARRIER_LENGTH + 0.1), 4.5)), at(-44.3, 9.6, WEST), at(-43.2, 14.2, 0.15));
  add(createConeDef(), at(-44.4, 5.0), at(-44.5, 7.6), at(-38.6, 14.6), at(-47.4, 15.4), at(-51.0, 10.9), at(-43.4, 15.6));

  add(createSignDef('city', 'left'), at(-14.2, -3.2, -0.15));
  add(createSignDef('town', 'right'), at(-18.6, 4.3, -0.15));

  return {
    objects,
    toys: { crabs: [], trampolines: SHOPS.map(([, { x, z }]) => ({ x, z: z + BOUNCE })), balls: [] },
    scenery: { paving: [], flowers: [], bases, covered: () => false },
  };
}
