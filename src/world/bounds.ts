import { clamp } from '../core/math';
import { addSolidBox, collision, RAPIER } from '../physics/world';
import { beachOpening, BUOY_LINE, FOREST_LINE, groundHeight, HEDGE_LINE, LAWN_HEIGHT, opening } from './layout';

/** Room for half a hedge and his fists. */
const INSET = 0.75;

interface Area { minX: number; maxX: number; minZ: number; maxZ: number }
/** Where Buster can run: the town with the forest north of it, and the town with the beach east of it. They overlap in the town. */
export const areas: readonly Area[] = [
  { minX: -HEDGE_LINE + INSET, maxX: HEDGE_LINE - INSET, minZ: FOREST_LINE + INSET, maxZ: HEDGE_LINE - INSET },
  { minX: -HEDGE_LINE + INSET, maxX: BUOY_LINE - INSET, minZ: -HEDGE_LINE + INSET, maxZ: HEDGE_LINE - INSET },
];

/** All of it, and the corner between forest and beach that nobody can get to. */
export const area: Area = { ...areas[0]!, maxX: areas[1]!.maxX };

export const isInside = (x: number, z: number, margin = 0) =>
  areas.some((a) => x >= a.minX + margin && x <= a.maxX - margin && z >= a.minZ + margin && z <= a.maxZ - margin);

/** The view stops here, so the bare edge of the world stays out of the picture. Eases over from one area to the next. */
export function viewLimits(x: number, z: number): Area {
  const ease = (v: number) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
  const inForest = ease((-z - 14) / 6), onBeach = ease((x - 13.5) / 6);
  return { minX: -13.2, maxX: 33 - 19.8 * inForest, minZ: -45 + 32 * onBeach, maxZ: 13 };
}

/** The outer edge of the world cannot be crossed, however high he jumps. */
const WALL = 14;
/** From where, to where, and how tall. */
type Stretch = readonly [from: number, to: number, height: number];
/**
 * The hedges inside the world. They are low enough to jump over, except behind houses, where he would land
 * in a gap too narrow to stand in.
 */
const GATE = [opening.x - opening.halfWidth, opening.x + opening.halfWidth] as const;
/** Between town and forest, from west to east. */
const FOREST_HEDGE: readonly Stretch[] = [
  [-HEDGE_LINE, -12.2, 0.8], [-12.2, GATE[0], WALL], [GATE[1], 3.8, WALL], [3.8, HEDGE_LINE, 0.8],
];
/** Between town and beach, from north to south. */
const BEACH_HEDGE: readonly Stretch[] = [
  [-HEDGE_LINE, -3, 0.8], [-3, 3.4, WALL], [3.4, beachOpening.z - beachOpening.halfWidth, 0.8], [beachOpening.z + beachOpening.halfWidth, HEDGE_LINE, 0.8],
];

/** The ground of one area, for loose pieces. */
function addTerrain(world: InstanceType<typeof RAPIER.World>, centreX: number, centreZ: number, width: number, depth: number, cells: number): void {
  const heights = new Float32Array((cells + 1) ** 2);
  // Measured a hair inside the edges, where one kind of ground takes over from another.
  const at = (i: number, size: number) => ((i / cells) - 0.5) * (size - 0.002);
  for (let column = 0; column <= cells; column++) for (let row = 0; row <= cells; row++) {
    heights[column * (cells + 1) + row] = groundHeight(centreX + at(column, width), centreZ + at(row, depth));
  }
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(cells, cells, heights, { x: width, y: 1, z: depth }).setTranslation(centreX, 0, centreZ).setFriction(0.7).setCollisionGroups(collision.terrain),
  );
}

/**
 * Buster runs on a perfectly flat floor; the rise onto the lawns and the slope into the sea are only added
 * when he is drawn, so no kerb can ever trip him. Loose pieces do land on the real, uneven ground.
 */
export function addGroundColliders(world: InstanceType<typeof RAPIER.World>): void {
  const T = 2, L = HEDGE_LINE, inner = L - INSET, east = BUOY_LINE - INSET, north = FOREST_LINE + INSET;
  /** A tall wall whose near side runs along the given edge. */
  const wall = (minX: number, maxX: number, minZ: number, maxZ: number) => addSolidBox(world, [(minX + maxX) / 2, WALL / 2, (minZ + maxZ) / 2], [maxX - minX, WALL, maxZ - minZ]);
  addSolidBox(world, [10, -1, (FOREST_LINE + L) / 2], [2 * L + 80, 2, L - FOREST_LINE + 46]);
  wall(-inner - T, -inner, north - T, inner + T); // west
  wall(-inner - T, inner + T, north - T, north); // north of the forest
  wall(inner, inner + T, north - T, -inner - 0.02); // east of the forest
  wall(inner, east + T, -inner - T, -inner); // north of the beach
  wall(east, east + T, -inner - T, inner + T); // the buoys
  wall(-inner - T, east + T, inner, inner + T); // south
  for (const [from, to, height] of FOREST_HEDGE) addSolidBox(world, [(from + to) / 2, height / 2, -L], [to - from, height, 0.76]);
  for (const [from, to, height] of BEACH_HEDGE) addSolidBox(world, [L, height / 2, (from + to) / 2], [0.76, height, to - from]);

  addTerrain(world, 0, 0, 2 * L, 2 * L, 80);
  addTerrain(world, (L + BUOY_LINE + 3) / 2, 0, BUOY_LINE + 3 - L, 2 * L, 40);
  // The forest floor is level.
  addSolidBox(world, [0, LAWN_HEIGHT - 0.5, (FOREST_LINE - L) / 2], [2 * L, 1, -L - FOREST_LINE], 0, collision.terrain).setFriction(0.7);
}
