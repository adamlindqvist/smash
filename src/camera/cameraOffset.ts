import * as THREE from 'three';
import { tuning } from '../config/tuning';

const { pitch, yaw, distance } = tuning.camera;

/** Fixed vector from the point the camera looks at to the camera. Its heading never changes. */
export const cameraOffset = new THREE.Vector3(
  Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw),
).multiplyScalar(distance);
