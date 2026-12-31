import * as THREE from 'three';
import { cameraOffset } from '../camera/cameraOffset';
import { tuning } from '../config/tuning';

/** Wider than any screen. Towards the edges of a wide picture the view is more from the side. */
const WIDEST = 3.6;

/** Along the four corners of the picture. Whatever faces away from all of them faces away from everything in between as well. */
const CORNERS = (() => {
  const camera = new THREE.PerspectiveCamera(tuning.camera.fov, WIDEST);
  camera.position.copy(cameraOffset);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => new THREE.Vector3(x, y, 0.5).unproject(camera).sub(camera.position).normalize());
})();
/** The same from every side, for shapes that stand turned in different ways. */
const ALL_AROUND = Array.from({ length: 48 }, (_, i) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i / 48) * Math.PI * 2)).flatMap((q) => CORNERS.map((d) => d.clone().applyQuaternion(q)));

/**
 * Drops the triangles whose backs are always towards the camera, which is possible because it never turns. Nobody can tell
 * the difference. Only for things that stand still, or, if `turned`, that only differ in which way they are turned.
 */
export function dropUnseen(geometry: THREE.BufferGeometry, turned = false): THREE.BufferGeometry {
  const p = geometry.attributes.position!, index = geometry.index!, { shadowRange } = geometry.userData as { shadowRange?: { start: number; count: number } };
  const visible = shadowRange?.start ?? index.count, views = turned ? ALL_AROUND : CORNERS, kept: number[] = [];
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < visible; i += 3) {
    const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    a.fromBufferAttribute(p, ids[0]); b.fromBufferAttribute(p, ids[1]); c.fromBufferAttribute(p, ids[2]);
    THREE.Triangle.getNormal(a, b, c, n);
    if (views.some((d) => d.dot(n) < 1e-3)) kept.push(...ids);
  }
  const shadow = shadowRange ? Array.from({ length: shadowRange.count }, (_, i) => index.getX(shadowRange.start + i)) : [];
  geometry.setIndex([...kept, ...shadow]);
  if (shadowRange) {
    geometry.setDrawRange(0, kept.length);
    geometry.userData.shadowRange = { start: kept.length, count: shadow.length };
  }
  return geometry;
}
