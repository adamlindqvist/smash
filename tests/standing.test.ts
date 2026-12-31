import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Emitter } from '../src/core/events';
import { Destructible } from '../src/destruction/destructible';
import { FragmentPool } from '../src/destruction/fragments';
import { LooseBricks } from '../src/destruction/looseBricks';
import { Standing } from '../src/destruction/standing';
import type { DestructibleDef } from '../src/destruction/types';
import { createPhysicsWorld, initPhysics } from '../src/physics/world';
import { planWorld } from '../src/world/plan';
import { materials } from './stage';

beforeAll(initPhysics);

const defs = [...new Map(planWorld().objects.map((o) => [o.def.kind, o.def])).values()].filter((d) => d.stages.length > 1);
const spot = { x: 0, z: 0, yaw: 0.7 }, blow = { x: 0.4, z: 0.9, dirX: 0, dirZ: -1, power: 1, source: 'fist' as const };

function setUp(def: DestructibleDef, count = 1) {
  const scene = new THREE.Scene(), world = createPhysicsWorld(), events = new Emitter(), fragments = new FragmentPool(world, events);
  const bricks = new LooseBricks(scene, materials, fragments, def.bits), standing = new Standing(Array<DestructibleDef>(count).fill(def), materials);
  const things = Array.from({ length: count }, () => new Destructible({ scene, world, fragments, bricks, events, materials, standing }, def, [spot]));
  /** Everything a camera sees of the thing itself: how many draw calls, and the corners of all triangles. */
  const seen = (thing: Destructible, range: 'seen' | 'shadow' = 'seen') => {
    const corners: THREE.Vector3[] = [], camera = new THREE.Layers();
    let calls = 0;
    scene.updateMatrixWorld(true);
    thing.root.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || !o.layers.test(camera) || o.material === materials.glass && o.geometry === def.glass?.geometry || (range === 'shadow' && !o.castShadow)) return;
      calls++;
      const g = o.geometry as THREE.BufferGeometry, { start, count } = range === 'seen' ? g.drawRange : (g.userData.shadowRange as { start: number; count: number });
      for (let i = start; i < start + count; i++) corners.push(new THREE.Vector3().fromBufferAttribute(g.attributes.position!, g.index!.getX(i)).applyMatrix4(o.matrixWorld));
    });
    return { calls, corners };
  };
  return { things, standing, seen };
}

describe('what still stands of a damaged thing', () => {
  it.each(defs.map((d) => [d.kind, d] as const))('%s: is drawn in one go and looks the same as its parts', (_, def) => {
    const { things: [thing], standing, seen } = setUp(def), spare = standing.meshes.length;
    expect(spare).toBe(1);
    thing!.hit(blow);
    expect(thing!.state).toBe('damaged');
    for (const range of ['seen', 'shadow'] as const) {
      const joined = seen(thing!, range);
      expect(joined.calls).toBe(1);
      const internals = thing as unknown as { separate(): void; join(): void };
      internals.separate();
      const apart = seen(thing!, range);
      internals.join();
      expect(joined.corners.length).toBe(apart.corners.length);
      expect(Math.max(0, ...joined.corners.map((p, i) => p.distanceTo(apart.corners[i]!)))).toBeLessThan(1e-4);
    }
  });

  it('is made of parts again when it falls apart, mends or is put back, and the mesh can be used again', () => {
    const def = defs.find((d) => d.kind === 'car')!, { things: [thing], standing, seen } = setUp(def), mesh = standing.meshes[0]!;
    for (let round = 0; round < 3; round++) {
      thing!.hit(blow);
      expect(mesh.parent).toBe(thing!.root);
      if (round === 0) thing!.hit({ ...blow, power: 9 });
      else if (round === 1) thing!.followRebuild(thing!.round + 1, 0);
      expect(mesh.parent === null).toBe(round < 2);
      thing!.reset();
      expect(mesh.parent).toBeNull();
      expect(seen(thing!).calls).toBe(1);
    }
  });

  it('is drawn part by part when too many are damaged at once', () => {
    const def = defs.find((d) => d.kind === 'pine')!, { things, seen } = setUp(def, 5);
    for (const thing of things) thing.hit(blow);
    expect(things.map((t) => seen(t).calls > 1)).toEqual([false, false, false, true, true]);
  });
});
