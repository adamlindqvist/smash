import * as THREE from 'three';
import { createBuster } from '../src/character/busterModel';
import { createHat } from '../src/character/hats';
import { LOOK_NAMES, looks } from '../src/character/looks';
import { applyPose, flex } from '../src/character/poses';
import { HAT_NAMES } from '../src/config/savings';
import { tuning } from '../src/config/tuning';
import { createEnvironment } from '../src/render/lighting';
import { createMaterials } from '../src/render/materials';

/** A little studio with the light of the game. */
function studio(size: number) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff3df, 2.6);
  scene.environment = createEnvironment(renderer, 0);
  scene.environmentIntensity = 0.75;
  sun.position.set(...tuning.sun.direction);
  scene.add(sun);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(33, 1, 0.1, 30), plastic: createMaterials().plastic };
}

/** Runs in the browser, on behalf of generate-portraits.mjs. Returns a data URL for every look. */
export function drawPortraits(size: number): Record<string, string> {
  const { renderer, scene, camera, plastic } = studio(size), buster = createBuster(plastic);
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

/** The same for every hat, each as large as fits. */
export function drawHats(size: number): Record<string, string> {
  const { renderer, scene, camera, plastic } = studio(size), pictures: Record<string, string> = {}, at = new THREE.Vector3();
  camera.position.set(0, 2.2, 6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  for (const name of HAT_NAMES) {
    const hat = new THREE.Mesh(createHat(name), plastic);
    hat.rotation.y = -0.35;
    hat.updateMatrixWorld();
    // How much of the picture it takes up, to put it in the middle and fill it.
    const box = new THREE.Box3(), { position } = hat.geometry.attributes as { position: THREE.BufferAttribute };
    for (let i = 0; i < position.count; i++) box.expandByPoint(at.fromBufferAttribute(position, i).applyMatrix4(hat.matrixWorld).project(camera).setZ(0));
    const middle = box.getCenter(new THREE.Vector3()), wide = box.getSize(new THREE.Vector3()), part = Math.max(wide.x, wide.y) / 2 / 0.94;
    camera.setViewOffset(size, size, size * (0.5 + middle.x / 2 - part / 2), size * (0.5 - middle.y / 2 - part / 2), size * part, size * part);
    scene.add(hat);
    renderer.render(scene, camera);
    pictures[name] = renderer.domElement.toDataURL('image/webp', 0.9);
    scene.remove(hat);
    camera.clearViewOffset();
  }
  renderer.dispose();
  return pictures;
}
