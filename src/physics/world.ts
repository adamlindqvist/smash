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
  /** Things he runs straight through, breaking them. */
  fragile: groups(FRAGILE, FRAGMENT),
};

export function createPhysicsWorld(): RAPIER.World {
  const world = new RAPIER.World({ x: 0, y: -tuning.physics.gravity, z: 0 });
  world.timestep = tuning.physics.step;
  return world;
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
