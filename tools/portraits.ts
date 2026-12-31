import * as THREE from 'three';
import { createBuster } from '../src/character/busterModel';
import { LOOK_NAMES, looks } from '../src/character/looks';
import { applyPose, flex } from '../src/character/poses';
import { tuning } from '../src/config/tuning';
import { createEnvironment } from '../src/render/lighting';
import { createMaterials } from '../src/render/materials';

/** Runs in the browser, on behalf of generate-portraits.mjs. Returns a data URL for every look. */
export function drawPortraits(size: number): Record<string, string> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3df, 2.6);
  scene.environment = createEnvironment(renderer, 0);
  scene.environmentIntensity = 0.75;
  sun.position.set(...tuning.sun.direction);
  scene.add(sun);
  const buster = createBuster(createMaterials().plastic), camera = new THREE.PerspectiveCamera(33, 1, 0.1, 30);
  applyPose(buster.rig, flex);
  buster.mesh.rotation.y = -0.22;
  scene.add(buster.mesh);
  camera.position.set(0, 2.1, 6.6);
  camera.lookAt(0, 1.17, 0);

  const pictures: Record<string, string> = {};
  for (const name of LOOK_NAMES) {
    buster.setLook(looks[name]);
    renderer.render(scene, camera);
    pictures[name] = renderer.domElement.toDataURL('image/webp', 0.9);
  }
  renderer.dispose();
  return pictures;
}
