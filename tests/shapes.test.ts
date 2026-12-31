import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cameraOffset } from '../src/camera/cameraOffset';
import { tuning } from '../src/config/tuning';
import { block, cylinder, knob, roundedBox, Sculpt, triangleCount } from '../src/render/geometry';
import { dropUnseen } from '../src/render/unseen';

const triangles = (g: THREE.BufferGeometry, count = triangleCount(g)) => Array.from({ length: count }, (_, i) => [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(g.attributes.position!, g.index!.getX(i * 3 + k))) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]);
const key = (t: readonly THREE.Vector3[]) => t.map((p) => p.toArray().map((v) => v.toFixed(4)).join()).join(' ');
const size = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };

describe('dropping what is never seen', () => {
  const sculpt = () => new Sculpt().put(roundedBox(1, 0.6, 0.8), 0xffffff, { rotate: [0, 0.4, 0] }).put(cylinder(0.4, 0.5), 0xffffff, { at: [2, 0, 0] }).build();

  it.each([4 / 3, 1.44, 2.17, 3.5])('leaves out nothing that faces the camera at aspect %f, wherever it is in the picture', (aspect) => {
    const whole = sculpt(), left = new Set(triangles(dropUnseen(sculpt())).map(key)), gone = triangles(whole).filter((t) => !left.has(key(t)));
    expect(gone.length).toBeGreaterThan(20);
    const camera = new THREE.PerspectiveCamera(tuning.camera.fov, aspect), n = new THREE.Vector3(), ray = new THREE.Vector3();
    camera.position.copy(cameraOffset);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    for (let x = -1; x <= 1; x += 0.25) for (let y = -1; y <= 1; y += 0.25) {
      ray.set(x, y, 0.5).unproject(camera).sub(camera.position);
      for (const t of gone) expect(ray.dot(THREE.Triangle.getNormal(...t, n))).toBeGreaterThan(0);
    }
  });

  it('keeps more of shapes that stand turned in all directions, but not their undersides', () => {
    const all = triangleCount(sculpt()), turned = dropUnseen(sculpt(), true), up = new THREE.Vector3();
    expect(triangleCount(turned)).toBeLessThan(all);
    expect(triangleCount(turned)).toBeGreaterThan(triangleCount(dropUnseen(sculpt())));
    expect(triangles(turned).every((t) => THREE.Triangle.getNormal(...t, up).y > -0.99)).toBe(true);
  });

  it('leaves the shape of the shadow alone', () => {
    const shadow = (g: THREE.BufferGeometry) => { const { start, count } = g.userData.shadowRange as { start: number; count: number }; return Array.from({ length: count }, (_, i) => g.index!.getX(start + i)); };
    expect(shadow(dropUnseen(sculpt()))).toEqual(shadow(sculpt()));
  });
});

describe('cheaper shapes', () => {
  it('a block is closed, faces outwards and is as large as a rounded box', () => {
    const g = block(0.7, 0.95, 0.4, 0.07), n = new THREE.Vector3(), middle = new THREE.Vector3(), edges = new Map<string, number>();
    expect(triangleCount(g)).toBe(44);
    expect(size(g).distanceTo(size(roundedBox(0.7, 0.95, 0.4, 0.07)))).toBeLessThan(1e-4);
    for (const t of triangles(g)) {
      expect(THREE.Triangle.getNormal(...t, n).dot(middle.copy(t[0]).add(t[1]).add(t[2]))).toBeGreaterThan(0);
      for (let i = 0; i < 3; i++) { const k = `${key([t[i]!])}>${key([t[(i + 1) % 3]!])}`; edges.set(k, (edges.get(k) ?? 0) + 1); }
    }
    // Every edge is shared by two triangles that run along it in opposite directions, so there are no holes.
    for (const [k, count] of edges) { expect(count).toBe(1); expect(edges.has(k.split('>').reverse().join('>'))).toBe(true); }
  });

  it('a knob is as large as a stud with an underside, without having one', () => {
    const g = knob(0.11, 0.1, 0.03, 10), full = cylinder(0.11, 0.1, 0.03, 10), n = new THREE.Vector3();
    expect(triangleCount(g)).toBe(50);
    expect(triangleCount(full)).toBe(80);
    expect(size(g).distanceTo(size(full))).toBeLessThan(1e-4);
    expect(triangles(g).every((t) => THREE.Triangle.getNormal(...t, n).y > -0.01)).toBe(true);
  });
});
