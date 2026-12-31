import { addSolidBox, collision, RAPIER } from '../physics/world';
import { FOREST_LINE, groundHeight, HEDGE_LINE, LAWN_HEIGHT, opening } from './layout';

/** Room for half a hedge and his fists. */
const INSET = 0.75;

/** The area Buster can run in: the town and the forest north of it. */
export const area = { minX: -HEDGE_LINE + INSET, maxX: HEDGE_LINE - INSET, minZ: FOREST_LINE + INSET, maxZ: HEDGE_LINE - INSET };

export const isInside = (x: number, z: number, margin = 0) =>
  x >= area.minX + margin && x <= area.maxX - margin && z >= area.minZ + margin && z <= area.maxZ - margin;

/** The outer edge of the world cannot be crossed, however high he jumps. */
const WALL = 14;
/**
 * The hedge between town and forest, from west to east. It is low enough to jump over, except behind the
 * two houses, where he would land in a gap too narrow to stand in.
 */
const GATE = [opening.x - opening.halfWidth, opening.x + opening.halfWidth] as const;
const MIDDLE_HEDGE = [
  [-HEDGE_LINE, -12.2, 0.8], [-12.2, GATE[0], WALL], [GATE[1], 3.8, WALL], [3.8, HEDGE_LINE, 0.8],
] as const;

/**
 * Buster runs on a perfectly flat floor; the rise onto the lawns is only added when he is drawn, so no
 * kerb can ever trip him. Loose pieces do land on the real, uneven ground.
 */
export function addGroundColliders(world: InstanceType<typeof RAPIER.World>): void {
  const T = 2, middle = (FOREST_LINE + HEDGE_LINE) / 2, width = 2 * HEDGE_LINE + 6, depth = HEDGE_LINE - FOREST_LINE + 6;
  addSolidBox(world, [0, -1, middle], [width + 40, 2, depth + 40]);
  addSolidBox(world, [area.minX - T / 2, WALL / 2, middle], [T, WALL, depth]);
  addSolidBox(world, [area.maxX + T / 2, WALL / 2, middle], [T, WALL, depth]);
  addSolidBox(world, [0, WALL / 2, area.minZ - T / 2], [width, WALL, T]);
  addSolidBox(world, [0, WALL / 2, area.maxZ + T / 2], [width, WALL, T]);
  for (const [from, to, height] of MIDDLE_HEDGE) addSolidBox(world, [(from + to) / 2, height / 2, -HEDGE_LINE], [to - from, height, 0.76]);

  const cells = 80, size = 2 * HEDGE_LINE, heights = new Float32Array((cells + 1) ** 2);
  for (let column = 0; column <= cells; column++) for (let row = 0; row <= cells; row++) {
    heights[column * (cells + 1) + row] = groundHeight((column / cells - 0.5) * size, (row / cells - 0.5) * size);
  }
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(cells, cells, heights, { x: size, y: 1, z: size }).setFriction(0.7).setCollisionGroups(collision.terrain),
  );
  // The forest floor is level.
  addSolidBox(world, [0, LAWN_HEIGHT - 0.5, (FOREST_LINE - HEDGE_LINE) / 2], [size, 1, -HEDGE_LINE - FOREST_LINE], 0, collision.terrain).setFriction(0.7);
}
