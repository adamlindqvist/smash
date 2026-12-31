import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BUSTER_SCALE, createBuster, createBusterGeometry } from '../src/character/busterModel';
import { applyPose, punchLeft, rest } from '../src/character/poses';
import { BONES } from '../src/character/rig';
import { budget } from '../src/config/quality';
import { triangleCount } from '../src/render/geometry';

const hasNoNaN = (g: THREE.BufferGeometry) => ['position', 'normal'].every((n) => (g.attributes[n]!.array as Float32Array).every(Number.isFinite));

describe('Buster', () => {
  const geometry = createBusterGeometry();

  it('stays within the triangle budget', () => {
    console.info('Buster triangles:', triangleCount(geometry));
    expect(triangleCount(geometry)).toBeLessThanOrEqual(budget.busterTriangles);
    expect(hasNoNaN(geometry)).toBe(true);
  });

  it('binds geometry to every joint that should move something', () => {
    const used = new Set(geometry.attributes.skinIndex!.array.filter((_, i) => i % 4 === 0));
    const moving = BONES.map((name, i) => [name, i] as const).filter(([name]) => name !== 'root' && name !== 'body');
    for (const [name, i] of moving) expect(used.has(i), name).toBe(true);
  });

  it('is about 2.4 units tall and stands on the ground', () => {
    const { mesh } = createBuster(new THREE.MeshBasicMaterial()); // in the resting pose
    mesh.updateMatrixWorld(true);
    mesh.skeleton.update();
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    expect(min.y).toBeCloseTo(0, 2);
    expect(max.y * BUSTER_SCALE).toBeGreaterThan(1.9);
    expect(max.y * BUSTER_SCALE).toBeLessThan(2.6);
    console.info('Buster height:', (max.y * BUSTER_SCALE).toFixed(2));
  });

  it('reaches out to his left when punching, with both feet on the ground', () => {
    const { mesh, rig } = createBuster(new THREE.MeshBasicMaterial());
    const at = (bone: THREE.Bone) => { mesh.updateMatrixWorld(true); return bone.getWorldPosition(new THREE.Vector3()); };
    applyPose(rig, rest);
    const before = at(rig.fistL);
    applyPose(rig, rest, punchLeft, 1);
    expect(at(rig.fistL).x - before.x).toBeGreaterThan(0.6);
    expect(at(rig.fistL).y).toBeGreaterThan(before.y);
    expect(at(rig.footL).y).toBeCloseTo(0);
    expect(at(rig.footR).y).toBeCloseTo(0);
  });
});
