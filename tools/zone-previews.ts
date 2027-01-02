import * as THREE from 'three';
import { createBuster } from '../src/character/busterModel';
import { applyPose } from '../src/character/poses';
import { palette } from '../src/config/palette';
import { tuning } from '../src/config/tuning';
import { createEnvironment, createSky, ENVIRONMENT_INTENSITY } from '../src/render/lighting';
import { createMaterials } from '../src/render/materials';
import { groundHeight, LAWN_HEIGHT } from '../src/world/layout';
import { planWorld } from '../src/world/plan';
import { createScenery } from '../src/world/scenery';
import { dino } from './zones/dino';
import { farm } from './zones/farm';
import { funfair } from './zones/funfair';
import { GATE, Kit } from './zones/kit';
import { winter } from './zones/winter';

const zones = { farm, funfair, winter, dino };
export type ZoneName = keyof typeof zones;

/** Above the lawn that is there today, studs and all. */
const LEVEL = LAWN_HEIGHT + 0.105, HEDGE = 17;

/** Runs in the browser, on behalf of generate-zone-previews.mjs: the town as it is, with a mock-up of a zone south of it. */
export function drawZone(name: ZoneName, width: number, height: number, ratio: number): Record<string, string> {
  const zone = zones[name], renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), materials = createMaterials(), plan = planWorld();
  scene.background = createSky();
  scene.environment = createEnvironment(renderer);
  scene.environmentIntensity = ENVIRONMENT_INTENSITY;

  // The town and its surroundings, just as in the game but for the gate in the southern hedge.
  const inTheWay = (x: number, z: number) => z > 11 && Math.abs(x - GATE.x) < GATE.halfWidth + 0.6;
  const scenery = createScenery(materials, { ...plan.scenery, flowers: plan.scenery.flowers.filter(([x, z]) => !inTheWay(x, z)) });
  scenery.update(0, new THREE.Vector3(0, 9, 30));
  scene.add(scenery.group);
  const town = new Kit(materials);
  for (const { def, spots } of plan.objects) { const { x, z, yaw } = spots[0]!; if (!inTheWay(x, z)) town.def(def, [x, z, yaw, 1, groundHeight(x, z)]); }
  scene.add(town.group);

  const kit = new Kit(materials);
  zone.build(kit);
  kit.finish();
  kit.group.position.set(0, LEVEL, HEDGE);
  scene.add(kit.group);

  const buster = createBuster(materials.plasticFigure), { play } = zone;
  applyPose(buster.rig, play.pose);
  buster.mesh.position.set(play.at[0], LEVEL + 0.1 + (play.lift ?? 0), HEDGE + play.at[1]);
  buster.mesh.rotation.y = play.yaw;
  scene.add(buster.mesh);

  const sun = new THREE.DirectionalLight(0xfff1da, 2.9), direction = new THREE.Vector3(...tuning.sun.direction).normalize();
  sun.castShadow = true;
  sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);

  const pictures: Record<string, string> = {}, { pitch, yaw, distance, fov } = tuning.camera;
  const shoot = (picture: string, at: readonly [number, number, number], far: number, tilt: number, lens: number, reach: number, fog: readonly [number, number]) => {
    const camera = new THREE.PerspectiveCamera(lens, width / height, 1, 300), target = new THREE.Vector3(...at);
    camera.position.set(Math.cos(tilt) * Math.sin(yaw), Math.sin(tilt), Math.cos(tilt) * Math.cos(yaw)).multiplyScalar(far).add(target);
    camera.lookAt(target);
    sun.target.position.copy(target);
    sun.position.copy(target).addScaledVector(direction, 70);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 140 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    sun.shadow.mapSize.set(4096, 4096);
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = ((2 * reach) / 4096) * 1.3;
    scene.fog = new THREE.Fog(palette.skyHorizon, ...fog);
    renderer.render(scene, camera);
    pictures[picture] = renderer.domElement.toDataURL('image/jpeg', 0.86);
  };
  const { at, distance: away } = zone.overview!, [x, z] = play.look ?? play.at;
  shoot('oversikt', [at[0], 0.8, HEDGE + at[1]], away, 40 * (Math.PI / 180), fov, 34, [60, 110]);
  // Exactly what the game's camera sees.
  shoot('spelvy', [x, LEVEL + tuning.follow.height, HEDGE + z], distance * (1 + tuning.follow.zoomOut), pitch, fov, 18, [26, 60]);
  renderer.dispose();
  return pictures;
}
