import * as THREE from 'three';
import { tuning } from '../config/tuning';

const sun = new THREE.Vector3(...tuning.sun.direction);
/** How far a shadow moves for every unit it falls. */
const SHIFT = { x: -sun.x / sun.y, z: -sun.z / sun.y };
/** How far below zero the ground goes, out in the sea. */
const DEEPEST = 0.4;

/**
 * Tells which shadows can be seen. The shadow map is a rectangle around the picture, and the things in its
 * corners would be drawn although their shadows fall outside the picture.
 */
export class ShadowCulling {
  private readonly frustum = new THREE.Frustum();
  private readonly m = new THREE.Matrix4();
  private readonly ball = new THREE.Sphere();

  look(camera: THREE.Camera): void {
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  /** For something standing at (x, z) that fits in an upright cylinder: is it, or anything it shades, in the picture? */
  matters(x: number, z: number, height: number, radius: number): boolean {
    // The cylinder is swept down along the light until its top reaches the ground.
    for (const { normal: n, constant } of this.frustum.planes) {
      const r = Math.abs(n.y) * (height / 2) + Math.hypot(n.x, n.z) * radius;
      if (this.isBehind(n, n.x * x + n.y * (height / 2) + n.z * z + constant, height, r)) return false;
    }
    return true;
  }

  /** The same for a single piece, wherever it is and however it is turned. */
  showsShadowOf(mesh: THREE.Mesh): boolean {
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    mesh.updateWorldMatrix(true, false);
    const { center, radius } = this.ball.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
    return this.frustum.planes.every(({ normal, constant }) => !this.isBehind(normal, normal.dot(center) + constant, center.y + radius, radius));
  }

  /** Is something `r` large, at `distance` from a side of the picture, outside it all the way as it falls `height` along the light? */
  private isBehind(n: THREE.Vector3, distance: number, height: number, r: number): boolean {
    return Math.max(distance, distance + (n.x * SHIFT.x - n.y + n.z * SHIFT.z) * Math.max(0, height + DEEPEST)) <= -r;
  }
}
