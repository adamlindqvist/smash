import RAPIER from '@dimforge/rapier3d-compat';
import { tuning } from '../config/tuning';

export { RAPIER };
export const initPhysics = () => RAPIER.init();

/** Who collides with whom. Loose fragments never block the player. */
const PLAYER = 1, SOLID = 2, FRAGMENT = 4, TERRAIN = 8, FRAGILE = 16;
const groups = (member: number, collidesWith: number) => ((member << 16) | collidesWith) >>> 0;
export const collision = {
  player: groups(PLAYER, SOLID),
  solid: groups(SOLID, PLAYER | FRAGMENT),
  fragment: groups(FRAGMENT, SOLID | FRAGMENT | TERRAIN | FRAGILE),
  /** The uneven ground, which only loose pieces notice. */
  terrain: groups(TERRAIN, FRAGMENT),
  /** The big ball meets everything but Buster and the things that he runs through; those two are worked out by hand. */
  ball: groups(FRAGMENT, SOLID | FRAGMENT | TERRAIN),
  /** Right after breaking something, while the pieces are still where the ball is. */
  ballPassing: groups(FRAGMENT, SOLID | TERRAIN),
  /** Things he runs straight through, breaking them. */
  fragile: groups(FRAGILE, FRAGMENT),
};

export function createPhysicsWorld(): RAPIER.World {
  const world = new RAPIER.World({ x: 0, y: -tuning.physics.gravity, z: 0 });
  world.timestep = tuning.physics.step;
  return world;
}

/** Immovable and upright, standing on the ground, with the given outline seen from above. */
export function addSolidPrism(world: RAPIER.World, outline: readonly { x: number; z: number }[], height: number, group = collision.solid): RAPIER.Collider {
  return world.createCollider(RAPIER.ColliderDesc.convexHull(new Float32Array(outline.flatMap(({ x, z }) => [x, 0, z, x, height, z])))!.setCollisionGroups(group));
}

/** Immovable box given by its centre and full size. */
export function addSolidBox(
  world: RAPIER.World, [x, y, z]: readonly [number, number, number], [w, h, d]: readonly [number, number, number], yaw = 0, group = collision.solid,
): RAPIER.Collider {
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setCollisionGroups(group),
  );
}
