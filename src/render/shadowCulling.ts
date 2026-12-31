import * as THREE from 'three';
import { tuning } from '../config/tuning';

const sun = new THREE.Vector3(...tuning.sun.direction);
/** How far a shadow moves for every unit it falls. */
const SHIFT = { x: -sun.x / sun.y, z: -sun.z / sun.y };

/**
 * Tells which shadows can be seen. The shadow map is a rectangle around the picture, and the things in its
 * corners would be drawn although their shadows fall outside the picture.
 */
export class ShadowCulling {
  private readonly frustum = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();

  look(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  /** For something standing at (x, z) that fits in an upright cylinder: is it, or anything it shades, in the picture? */
  matters(x: number, z: number, height: number, radius: number): boolean {
    // A ball around it, swept down along the light until its top reaches the ground.
    const r = Math.hypot(height / 2, radius);
    for (const { normal: n, constant } of this.frustum.planes) {
      const near = n.x * x + n.y * (height / 2) + n.z * z + constant;
      if (Math.max(near, near + (n.x * SHIFT.x - n.y + n.z * SHIFT.z) * height) <= -r) return false;
    }
    return true;
  }
}
