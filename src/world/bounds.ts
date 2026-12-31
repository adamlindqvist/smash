import { addSolidBox, collision, RAPIER } from '../physics/world';
import { groundHeight, HEDGE_LINE } from './layout';

/** Room for half a hedge and his fists. */
const INSET = 0.75;

/** The area Buster can run in. */
export const area = { minX: -HEDGE_LINE + INSET, maxX: HEDGE_LINE - INSET, minZ: -HEDGE_LINE + INSET, maxZ: HEDGE_LINE - INSET };

export const isInside = (x: number, z: number, margin = 0) =>
  x >= area.minX + margin && x <= area.maxX - margin && z >= area.minZ + margin && z <= area.maxZ - margin;

/**
 * Buster runs on a perfectly flat floor; the rise onto the lawns is only added when he is drawn, so no
 * kerb can ever trip him. Loose pieces do land on the real, uneven ground.
 */
export function addGroundColliders(world: InstanceType<typeof RAPIER.World>): void {
  const FAR = 40, WALL = 14, T = 2, SPAN = 2 * HEDGE_LINE + 6;
  addSolidBox(world, [0, -1, 0], [FAR * 2, 2, FAR * 2]);
  addSolidBox(world, [area.minX - T / 2, WALL / 2, 0], [T, WALL, SPAN]);
  addSolidBox(world, [area.maxX + T / 2, WALL / 2, 0], [T, WALL, SPAN]);
  addSolidBox(world, [0, WALL / 2, area.minZ - T / 2], [SPAN, WALL, T]);
  addSolidBox(world, [0, WALL / 2, area.maxZ + T / 2], [SPAN, WALL, T]);

  const cells = 80, size = 2 * HEDGE_LINE, heights = new Float32Array((cells + 1) ** 2);
  for (let column = 0; column <= cells; column++) for (let row = 0; row <= cells; row++) {
    heights[column * (cells + 1) + row] = groundHeight((column / cells - 0.5) * size, (row / cells - 0.5) * size);
  }
  world.createCollider(
    RAPIER.ColliderDesc.heightfield(cells, cells, heights, { x: size, y: 1, z: size }).setFriction(0.7).setCollisionGroups(collision.terrain),
  );
}
