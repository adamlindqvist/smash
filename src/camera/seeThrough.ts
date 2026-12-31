import * as THREE from 'three';
import { damp } from '../core/math';
import type { Destructible } from '../destruction/destructible';
import type { Materials } from '../render/materials';

const FADED = 0.3, TALL = 2;

interface Ghost { material: THREE.MeshPhysicalMaterial; object: Destructible | null; wanted: boolean }

/** Makes houses and trees see-through while they stand between the camera and Buster. */
export class SeeThrough {
  private readonly ghosts: Ghost[];
  private readonly tall: Destructible[];

  constructor(objects: readonly Destructible[], private readonly materials: Materials, count = 10) {
    this.tall = objects.filter((o) => o.def.size.y > TALL);
    this.ghosts = Array.from({ length: count }, () => {
      const material = materials.plastic.clone();
      material.transparent = true;
      return { material, object: null, wanted: false };
    });
  }

  /** `chest` and `feet` are where Buster is: both should be in sight. */
  update(eye: THREE.Vector3, chest: THREE.Vector3, feet: THREE.Vector3, dt: number): void {
    for (const ghost of this.ghosts) ghost.wanted = false;
    const middleX = (eye.x + chest.x) / 2, middleZ = (eye.z + chest.z) / 2, half = Math.hypot(eye.x - chest.x, eye.z - chest.z) / 2;
    for (const object of this.tall) {
      const dx = object.spot.x - middleX, dz = object.spot.z - middleZ, reach = half + object.reach;
      if (dx * dx + dz * dz > reach * reach) continue; // nowhere near
      if (feet.y > object.height) continue; // he stands on it, or is above it
      if (!object.isWhole || !(object.blocksView(eye, chest) || object.blocksView(eye, feet))) continue;
      const ghost = this.ghosts.find((g) => g.object === object) ?? this.ghosts.find((g) => g.object === null);
      if (!ghost) break;
      if (!ghost.object) {
        ghost.object = object;
        ghost.material.opacity = 1;
        ghost.material.clearcoat = this.materials.plastic.clearcoat;
        object.setMaterial(ghost.material);
      }
      ghost.wanted = true;
    }
    for (const ghost of this.ghosts) {
      if (!ghost.object) continue;
      ghost.material.opacity = damp(ghost.material.opacity, ghost.wanted ? FADED : 1, 10, dt);
      if (!ghost.wanted && ghost.material.opacity > 0.97) this.release(ghost);
    }
  }

  /** Draws one object with the see-through material once, so that it is ready when needed. */
  warm(visible: boolean): void {
    const ghost = this.ghosts[0]!;
    if (visible) { ghost.object = this.tall[0]!; ghost.material.opacity = 0.99; ghost.material.clearcoat = this.materials.plastic.clearcoat; ghost.object.setMaterial(ghost.material); } else if (ghost.object) this.release(ghost);
  }

  private release(ghost: Ghost): void {
    ghost.object!.setMaterial(this.materials.plastic);
    ghost.object = null;
  }
}
