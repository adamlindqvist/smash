import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cameraOffset } from '../src/camera/cameraOffset';
import { createBusterGeometry } from '../src/character/busterModel';
import { qualityLevels } from '../src/config/quality';
import { tuning } from '../src/config/tuning';
import { castSimpleShadow, triangleCount } from '../src/render/geometry';
import { createLighting } from '../src/render/lighting';
import { ShadowCulling } from '../src/render/shadowCulling';
import { planWorld } from '../src/world/plan';

const { fov, near, far } = tuning.camera;

/** Everything about the real set-up except drawing it. */
function setUp(aspect: number) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, aspect, near, far), lighting = createLighting(scene, qualityLevels.medium);
  const lookFrom = (x: number, y: number, z: number, zoom = 1) => {
    camera.position.set(x, y, z).addScaledVector(cameraOffset, zoom);
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
    lighting.follow(camera);
    scene.updateMatrixWorld();
    lighting.sun.shadow.updateMatrices(lighting.sun);
  };
  lookFrom(0, tuning.follow.height, 0);
  lighting.fit(camera);
  /** Where a point lands in the shadow map; inside means 0-1 on every axis. */
  const inShadowMap = (p: THREE.Vector3) => p.clone().project(lighting.sun.shadow.camera);
  return { camera, lighting, lookFrom, inShadowMap };
}

describe('the shadow area', () => {
  // iPads, a wide phone, and an iPad with Safari's address bar showing.
  it.each([4 / 3, 1.44, 1.6, 2.17])('covers everything in the picture at aspect %f, wherever Buster is', (aspect) => {
    const { camera, lookFrom, inShadowMap } = setUp(aspect), ray = new THREE.Vector3(), p = new THREE.Vector3(), missed: string[] = [];
    for (const [x, y, z, zoom] of [[0, 0.8, 0, 1], [13.2, 0.8, -13, 1], [-13.2, 0.94, 13, 1], [4, 1.5, -6, 1], [-7, 0.9, 3, 1.1]] as const) {
      lookFrom(x, y, z, zoom);
      for (let sx = -1; sx <= 1.001; sx += 0.1) for (let sy = -1; sy <= 1.001; sy += 0.1) for (const height of [0, 0.14, 2, 4]) {
        ray.set(sx, sy, 0.5).unproject(camera).sub(camera.position).normalize();
        const distance = (height - camera.position.y) / ray.y;
        if (distance < 0 || distance > 28) continue; // sky, or far outside the hedges
        const s = inShadowMap(p.copy(camera.position).addScaledVector(ray, distance));
        if (Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) > 1) missed.push(`${sx.toFixed(1)},${sy.toFixed(1)} at height ${height}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('is no larger than it has to be, so that shadows stay sharp', () => {
    const { lighting } = setUp(1.44), { camera: { left, right, top, bottom }, mapSize } = lighting.sun.shadow;
    expect((right - left) / mapSize.x).toBeLessThan(0.009);
    expect((top - bottom) / mapSize.y).toBeLessThan(0.009);
    expect(Math.max(mapSize.x, mapSize.y)).toBeLessThanOrEqual(qualityLevels.medium.shadowMapSize + 1);
  });

  it('moves in whole pixels, so that the edges of shadows do not crawl', () => {
    const { lighting, lookFrom, inShadowMap } = setUp(1.44), { mapSize } = lighting.sun.shadow, still = new THREE.Vector3(1, 0, 2);
    const pixel = () => { const s = inShadowMap(still); return [(s.x * mapSize.x) / 2, (s.y * mapSize.y) / 2] as const; };
    lookFrom(0, 0.8, 0);
    const [x0, y0] = pixel();
    for (let i = 1; i < 60; i++) {
      lookFrom(i * 0.0137, 0.8 + i * 0.003, -i * 0.0091);
      const [x, y] = pixel();
      expect(Math.abs(x - x0 - Math.round(x - x0))).toBeLessThan(0.02);
      expect(Math.abs(y - y0 - Math.round(y - y0))).toBeLessThan(0.02);
    }
  });
});

describe('leaving out shadows', () => {
  const { camera, lookFrom } = setUp(1.44), culling = new ShadowCulling(), sun = new THREE.Vector3(...tuning.sun.direction), p = new THREE.Vector3();
  lookFrom(-1.6, 0.94, -24);
  culling.look(camera);
  const seen = (at: THREE.Vector3) => { const s = at.clone().project(camera); return Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) <= 1; };
  /** Is any of these points in the picture, or any place between them and the ground that they shade? */
  const visible = (points: THREE.Vector3[]) => points.some((point) => {
    for (let k = 0; k <= 10; k++) if (seen(p.copy(point).addScaledVector(sun, -(Math.max(point.y, 0) / sun.y) * (k / 10)))) return true;
    return false;
  });
  const places: [number, number][] = [];
  for (let x = -20; x <= 17; x += 1.5) for (let z = -48; z <= -6; z += 1.5) places.push([x, z]);

  it('never touches a piece whose shadow is in the picture, and spares many others', () => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6)), corners = mesh.geometry.attributes.position!, wrong: string[] = [];
    let left = 0;
    for (const [x, z] of places) for (const y of [0.3, 2, 5]) {
      mesh.position.set(x, y, z);
      if (culling.showsShadowOf(mesh)) continue;
      left++;
      if (visible(Array.from({ length: corners.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(corners, i).add(mesh.position)))) wrong.push(`${x},${y},${z}`);
    }
    expect(wrong).toEqual([]);
    expect(left).toBeGreaterThan(places.length); // of three times as many
  });

  it('never touches a tree that is in the picture or shades something there', () => {
    const height = 4, radius = 1.2, wrong: string[] = [];
    let left = 0;
    for (const [x, z] of places) {
      if (culling.matters(x, z, height, radius)) continue;
      left++;
      const rim = Array.from({ length: 48 }, (_, i) => new THREE.Vector3(x + Math.cos(i) * radius, (i % 3) * (height / 2), z + Math.sin(i) * radius));
      if (visible(rim)) wrong.push(`${x},${z}`);
    }
    expect(wrong).toEqual([]);
    expect(left).toBeGreaterThan(places.length / 4);
  });
});

describe('simple shadow shapes', () => {
  const shapes = [['buster', createBusterGeometry()] as const, ...new Map(planWorld().objects.map((o) => [o.def.kind, o.def.whole])).entries()];

  it.each(shapes)('%s: cheap, and inside the real shape', (_, geometry) => {
    const { start, count } = geometry.userData.shadowRange as { start: number; count: number };
    expect(count).toBeGreaterThan(0);
    expect(count / 3).toBeLessThan(triangleCount(geometry) * 0.35);
    const box = (from: number, to: number) => {
      const b = new THREE.Box3(), p = new THREE.Vector3();
      for (let i = from; i < to; i++) b.expandByPoint(p.fromBufferAttribute(geometry.attributes.position!, geometry.index!.getX(i)));
      return b;
    };
    const real = box(0, start), shadow = box(start, start + count);
    expect(real.expandByScalar(0.03).containsBox(shadow)).toBe(true);
    expect(shadow.getSize(new THREE.Vector3()).y).toBeGreaterThan(real.getSize(new THREE.Vector3()).y * 0.85);
  });

  it('are used for the shadow only', () => {
    const geometry = shapes[1]![1], mesh = castSimpleShadow(new THREE.Mesh(geometry)), usual = { ...geometry.drawRange }, none = null as never, object = mesh as never;
    mesh.onBeforeShadow(none, object, none, none, geometry, none, none);
    expect(geometry.drawRange).toEqual(geometry.userData.shadowRange);
    mesh.onAfterShadow(none, object, none, none, geometry, none, none);
    expect(geometry.drawRange).toEqual(usual);
  });
});
