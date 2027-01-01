import * as THREE from 'three';
import { beforeAll, expect, it } from 'vitest';
import { RestingShadows } from '../src/destruction/restingShadows';
import { initPhysics } from '../src/physics/world';
import { ShadowCulling } from '../src/render/shadowCulling';
import { planWorld } from '../src/world/plan';
import { materials, setUp } from './stage';

beforeAll(() => initPhysics());

const culling = new ShadowCulling(), camera = new THREE.PerspectiveCamera(50, 1.4, 0.1, 500);
camera.position.set(0, 90, 60);
camera.lookAt(0, 0, 0);

/** Every corner of everything that throws a shadow, as the sun sees it. */
function shadows(scene: THREE.Scene): string[] {
  const found: string[] = [], v = new THREE.Vector3();
  scene.updateMatrixWorld();
  scene.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || !o.castShadow || !o.geometry.userData.shadowRange) return;
    const { index, attributes, userData: { shadowRange: { start, count } } } = o.geometry;
    for (let i = start; i < start + count; i += 3) {
      const ids = [0, 1, 2].map((k) => index.getX(i + k));
      if (ids[0] === ids[1]) continue; // left out
      found.push(ids.map((id) => v.fromBufferAttribute(attributes.position, id).applyMatrix4(o.matrixWorld).toArray().map((n) => (Math.round(n * 200) / 200 + 0).toFixed(1)).join()).join(' '));
    }
  });
  return found.sort();
}

it('throws the same shadows together as one by one, whatever happens to the things', () => {
  const things = planWorld().objects.filter(({ spots: [at] }) => Math.hypot(at!.x, at!.z) < 12), game = setUp({ at: [0, 30], things }), { scene, objects, context } = game;
  const all = () => { culling.look(camera); for (const o of objects) { o.render(1); o.cull(culling); } return shadows(scene); };
  const wait = () => { for (let i = 0; i < 6; i++) all(); };
  wait();
  const before = all();
  expect(before.length).toBeGreaterThan(1000);
  const resting = context.resting = new RestingShadows(scene, materials.plastic, objects);
  expect(all()).toEqual(before);
  expect(objects.some((o) => (o.root.children[0]!.children[0] as THREE.Mesh).castShadow)).toBe(false);
  expect(resting.meshes.length).toBeLessThan(objects.length / 4);

  const thing = objects.find((o) => o.def.stages.length > 1 && o.def.parts.length > 10)!, blow = { x: thing.spot.x, z: thing.spot.z + 1, dirX: 0, dirZ: -1, power: 1, source: 'fist' as const };
  thing.hit(blow);
  const damaged = all().length;
  expect(damaged).not.toBe(before.length);
  thing.reset();
  wait();
  expect(all()).toEqual(before);

  // Somewhere else: as many as before, but not in the same places.
  const mover = objects.find((o) => o.places.length > 1)!;
  mover.adopt(1, 0, 1);
  wait();
  const moved = all();
  expect(moved).toHaveLength(before.length);
  expect(moved).not.toEqual(before);
  for (const { geometry } of resting.meshes) {
    const { center, radius } = geometry.boundingSphere!, p = geometry.attributes.position!, v = new THREE.Vector3();
    for (const i of new Set(geometry.index!.array)) if (i) expect(v.fromBufferAttribute(p, i).distanceTo(center)).toBeLessThan(radius);
  }
});
