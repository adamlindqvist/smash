import { palette as c } from '../config/palette';
import { createCarDef } from '../destruction/defs/car';
import { createHouseDef } from '../destruction/defs/house';
import { createFenceDef, createHydrantDef, createLampDef, createStackDef, FENCE_LENGTH } from '../destruction/defs/street';
import { createTreeDef } from '../destruction/defs/tree';
import type { DestructibleDef, Spot } from '../destruction/types';
import type { PadPlace } from '../toys/trampoline';
import type { SceneryPlan } from './scenery';

export interface Placement { def: DestructibleDef; spots: Spot[] }
/** Toys that are played with rather than smashed. */
export interface Toys { crabs: { x: number; z: number }[]; trampolines: PadPlace[]; balls: { x: number; z: number; colors: readonly number[] }[]; /** Where the small dinosaurs live. */ dinos?: { x: number; z: number }[] }

const SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2, NORTH = Math.PI;
const at = (x: number, z: number, yaw = 0): Spot => ({ x, z, yaw });

const HOUSES = [
  { ...at(-9, -13.6, SOUTH), wall: 0xffcb14, roof: 0xd81f1f, door: 0xd3201c, flowers: [c.pink, c.yellow] },
  { ...at(0.6, -13.6, SOUTH), wall: 0x4aaee8, roof: 0xff8a14, door: 0xffc21a, flowers: [c.white, c.pink] },
  { ...at(14.8, 0.2, WEST), wall: 0xff8fb0, roof: 0x7a4fd0, door: 0x19a59a, flowers: [c.yellow, c.white] },
] as const;

/** Fence sections side by side, starting at (x, z). */
const fenceRow = (x: number, z: number, count: number, yaw = 0): Spot[] =>
  Array.from({ length: count }, (_, i) => at(x + Math.cos(yaw) * (i + 0.5) * FENCE_LENGTH, z - Math.sin(yaw) * (i + 0.5) * FENCE_LENGTH, yaw));

/**
 * The town, placed by hand. Tall things stand north and east of where he runs, so they are behind him
 * as seen from the camera; the south and west are kept low and open.
 */
export function planTown(): { objects: Placement[]; scenery: SceneryPlan; toys: Toys } {
  const objects: Placement[] = [];
  const add = (def: DestructibleDef, ...places: Spot[]) => { for (const spot of places) objects.push({ def, spots: [spot] }); };

  // Five cars. The red one waits next to Buster at the start; each has a second place in case he blocks the first.
  objects.push(
    { def: createCarDef(), spots: [at(-0.3, -5.9, -2.6), at(-6.6, -6.2, -0.4), at(3.2, -7.8, 3.2)] },
    { def: createCarDef(c.blue), spots: [at(8.5, -2.0, 1.75), at(9.8, 3.8, 1.5)] },
    { def: createCarDef(c.yellow), spots: [at(3.2, 9.2, 0.15), at(-2.2, 7.4, 3.0)] },
    { def: createCarDef(c.orange), spots: [at(-9.8, 4.6, -1.45), at(-8.2, 0.4, 1.7)] },
    { def: createCarDef(c.purple), spots: [at(6.2, -14.2, -1.57), at(6.3, -6.2, 0.2)] },
  );
  for (const { x, z, yaw, wall, roof, door, flowers } of HOUSES) add(createHouseDef({ wall, roof, door, flowers }), at(x, z, yaw));

  add(createTreeDef(),
    at(-14.6, -12.2, 0.4), at(12.7, -15.2, 1.2), at(10.2, -13.8, 2.0), at(14.6, -11.6, 0.8), at(14.9, -5.4, 2.6),
    at(-14.6, -5.2, 1.7), at(-3.6, -1.6, 0.3), at(4.6, -0.9, 2.2), at(14.7, 7.4, 1.1), at(-14.8, 11.8, 0.6));
  add(createLampDef(), at(-13.7, -10.35, SOUTH), at(4.1, -10.35, SOUTH), at(12.4, -4.2, WEST), at(12.4, 4.6, WEST), at(-6.2, 1.6, WEST), at(1.6, 4.9, SOUTH));
  add(createHydrantDef(), at(-2.5, -10.4), at(12.4, 7.0, WEST), at(-12.4, 4.6, EAST), at(5.6, 2.2, EAST));
  add(createFenceDef(),
    ...fenceRow(-13.1, -10.75, 2), ...fenceRow(-8.0, -10.75, 1), ...fenceRow(-1.9, -10.75, 1), ...fenceRow(1.7, -10.75, 1),
    ...fenceRow(12.55, -3.2, 1, WEST), ...fenceRow(12.55, 1.7, 1, WEST), ...fenceRow(-3.0, 11.9, 4), ...fenceRow(-13.4, 6.6, 2, WEST));
  add(createStackDef(0), at(0.6, 2.2, 0.35), at(9.6, 13.4, -0.4));
  add(createStackDef(1), at(-4.4, 2.6, -0.3), at(-14.6, 7.0, 0.8));
  add(createStackDef(2), at(3.6, 1.6, 0.6), at(-8.6, 13.6, 0.2), at(-0.6, 0.4, 1.0));

  return {
    objects,
    // Both can be seen from where he starts.
    toys: { crabs: [], trampolines: [{ x: -1.5, z: -2.7 }], balls: [{ x: -6.9, z: -5.0, colors: [c.carRed, c.yellow, c.blue] }] },
    scenery: {
      paving: [
        { x: -9, z: -11.1, yaw: SOUTH, length: 1.0 }, { x: 0.6, z: -11.1, yaw: SOUTH, length: 1.0 }, { x: 12.0, z: 0.2, yaw: WEST + NORTH, length: 0.2 },
      ],
      flowers: [
        [-12.4, -15.4], [-5.9, -16.0], [-2.4, -15.9], [3.9, -15.6], [8.6, -11.4], [8.6, -15.8], [15.4, -8.6], [15.4, 14.2], [12.4, 13.6], [5.4, 13.2], [0.6, 15.2], [-2.2, 14.7],
        [-11.8, 15.0], [-15.2, 5.4], [-15.4, -7.6], [-5.6, -3.0], [2.2, -2.6], [5.4, 3.6], [-2.0, 4.2], [15.6, 4.6],
      ],
      covered: (x, z) => HOUSES.some((h) => {
        const across = h.yaw === SOUTH ? [2.65, 2.3] : [2.3, 2.65];
        return Math.abs(x - h.x) < across[0]! && Math.abs(z - h.z) < across[1]!;
      }),
    },
  };
}
