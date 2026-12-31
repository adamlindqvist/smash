import * as THREE from 'three';
import { palette } from '../config/palette';
import type { Quality } from '../config/quality';
import { useLeanShaders } from './leanShaders';

const CLEARCOAT = 0.55;

/** Every toy shares `plastic`; colour comes from the vertices. */
export interface Materials {
  plastic: THREE.MeshPhysicalMaterial;
  /** Cheaper version for the large ground surfaces that fill the screen. */
  ground: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
}

export function createMaterials(): Materials {
  useLeanShaders();
  return {
    plastic: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: CLEARCOAT, clearcoatRoughness: 0.18 }),
    ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: palette.glass, transparent: true, opacity: 0.5, roughness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 0.5,
      depthWrite: false, side: THREE.DoubleSide,
    }),
  };
}

export function applyMaterialQuality(materials: Materials, quality: Quality): void {
  const clearcoat = quality.clearcoat ? CLEARCOAT : 0;
  if (materials.plastic.clearcoat === clearcoat) return;
  materials.plastic.clearcoat = clearcoat;
  materials.plastic.needsUpdate = true; // the clearcoat code path is compiled in or out
}
