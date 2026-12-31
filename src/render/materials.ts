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
  /**
   * The same again for things drawn in great numbers at once, and for figures with joints. three needs another program for
   * each kind, and looks it up anew, which is slow, every time one material goes from one kind to another.
   */
  plasticSwarm: THREE.MeshPhysicalMaterial;
  plasticFigure: THREE.MeshPhysicalMaterial;
  groundSwarm: THREE.MeshStandardMaterial;
}

export function createMaterials(): Materials {
  useLeanShaders();
  const plastic = () => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: CLEARCOAT, clearcoatRoughness: 0.18 });
  const ground = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 });
  return {
    plastic: plastic(), plasticSwarm: plastic(), plasticFigure: plastic(), ground: ground(), groundSwarm: ground(),
    glass: new THREE.MeshPhysicalMaterial({
      color: palette.glass, transparent: true, opacity: 0.5, roughness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.05, envMapIntensity: 0.5,
      depthWrite: false, side: THREE.DoubleSide,
      forceSinglePass: true, // both sides at once; otherwise three switches programs back and forth for every single pane
    }),
  };
}

export function applyMaterialQuality(materials: Materials, quality: Quality): void {
  const clearcoat = quality.clearcoat ? CLEARCOAT : 0;
  for (const material of [materials.plastic, materials.plasticSwarm, materials.plasticFigure]) {
    if (material.clearcoat === clearcoat) continue;
    material.clearcoat = clearcoat;
    material.needsUpdate = true; // the clearcoat code path is compiled in or out
  }
}
