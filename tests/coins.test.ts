import * as THREE from 'three';
import { beforeEach, beforeAll, describe, expect, it } from 'vitest';
import { coins as worth } from '../src/config/coins';
import { useScore } from '../src/config/score';
import { tuning } from '../src/config/tuning';
import { Emitter } from '../src/core/events';
import type { Destructible, Hit } from '../src/destruction/destructible';
import { createPhysicsWorld, collision, initPhysics, RAPIER } from '../src/physics/world';
import { LooseCoins } from '../src/toys/coins';
import { triangleCount } from '../src/render/geometry';
import { addGroundColliders } from '../src/world/bounds';
import { planWorld } from '../src/world/plan';
import { materials, setUp, STEP } from './stage';

beforeAll(initPhysics);
beforeEach(() => useScore.getState().clear());
const plan = planWorld();
const blow = { x: 0, z: -1, dirX: 0, dirZ: 1, power: 1, source: 'fist' as const };

/** One thing in the middle of the road, and the coins that come out of it. */
function one(kind: string) {
  const { def } = plan.objects.find((o) => o.def.kind === kind)!, stage = setUp({ at: [-8, -8], things: [{ def, spots: [{ x: 0, z: 0, yaw: 0 }] }] });
  const coins = new LooseCoins(stage.scene, materials, stage.events, stage.objects, []), picked: boolean[] = [];
  stage.context.onSmashed = (object, hit) => coins.drop(object, hit);
  stage.events.on('coin', ({ remote }) => picked.push(!!remote));
  const wait = (seconds: number, at = { x: 50, y: 0, z: 50 }) => { for (let i = Math.round(seconds / STEP); i > 0; i--) coins.step({ position: at }); };
  return { ...stage, thing: stage.objects[0]!, coins, picked, wait };
}

describe('coins', () => {
  it('come when something falls apart, not for every blow, and again when it has been rebuilt', () => {
    const { thing: car, coins, run } = one('car');
    for (let round = 1; round <= 2; round++) {
      for (let i = 1; i < car.def.stages.length; i++) car.hit(blow);
      expect(coins.places.length).toBe((round - 1) * worth.car);
      car.hit(blow);
      car.hit(blow); // nothing is left to hit
      expect(coins.places.length).toBe(round * worth.car);
      run(12);
      expect(car.state).toBe('whole');
    }
  });

  it('are picked up by running over them, but not before they have landed, nor from high above', () => {
    const { thing, coins, picked, wait } = one('house');
    thing.hit({ ...blow, power: 9 });
    const [first] = coins.places as [{ x: number; z: number }];
    wait(0.3, { ...first, y: 0 });
    expect(picked).toEqual([]);
    wait(1, { ...first, y: 3 });
    expect(picked).toEqual([]);
    for (const { x, z } of coins.places) wait(0.1, { x, y: 0, z });
    expect(picked).toEqual(Array(worth.house).fill(false));
    wait(1);
    expect(coins.places).toEqual([]);
  });

  it('are sucked in by somebody who only comes near, but not from far away', () => {
    const { thing, coins, picked, wait } = one('hydrant');
    thing.hit({ ...blow, power: 9 });
    const { x, z } = coins.places[0]!;
    wait(1);
    wait(0.1, { x, y: 0, z: z - 2.1 });
    const before = picked.length;
    expect(coins.places).toContainEqual(expect.objectContaining({ x, z }));
    wait(0.1, { x, y: 0, z: z - 1.9 });
    expect(picked.length).toBeGreaterThan(before);
    expect(coins.places).not.toContainEqual(expect.objectContaining({ x, z }));
  });

  it('leap up over his head before they are his, also when they were about to disappear', () => {
    const { thing, coins, wait } = one('hydrant'), matrix = new THREE.Matrix4();
    const height = () => { coins.render(0, { x: 0, z: 0 }); coins.mesh.getMatrixAt(0, matrix); return coins.mesh.count ? matrix.elements[13]! : null; };
    thing.hit({ ...blow, power: 9 });
    const at = { ...coins.places[0]!, y: 0 };
    wait(19.78); // blinking, but not gone just now
    expect(height()).toBeLessThan(1);
    wait(0.24, at);
    expect(height()).toBeGreaterThan(2.5);
    wait(0.4, at);
    expect(height()).toBeNull();
  });

  it('that nobody wants disappear, and there are never too many', () => {
    const { thing, coins, wait } = one('lighthouse');
    for (let i = 0; i < 9; i++) { thing.hit({ ...blow, power: 9 }); thing.reset(); }
    expect(coins.places.length).toBe(60);
    wait(21);
    expect(coins.places).toEqual([]);
    expect(triangleCount(coins.mesh.geometry) * 60).toBeLessThan(12_000);
  });

  it('that somebody else picked up are gone, even if that was heard of first', () => {
    const { thing, coins, picked, wait } = one('car'), friend = { x: 1, y: 0, z: 1 };
    coins.take(0, 0, 2, friend);
    thing.hit({ ...blow, power: 9 });
    expect(coins.places.length).toBe(worth.car - 1);
    coins.take(0, 0, 0, friend);
    coins.take(0, 0, 0, friend);
    expect(picked).toEqual([true]);
    wait(1);
    expect(coins.places.length).toBe(worth.car - 2);
  });

  it('always land where Buster can stand, whatever is smashed anywhere, from any side', () => {
    const scene = new THREE.Scene(), world = createPhysicsWorld();
    addGroundColliders(world);
    const { objects } = setUp({ at: [-8, -8], things: plan.objects.map(({ def, spots }) => ({ def, spots: [...spots] })) });
    for (const o of objects) if (!o.isFragile) for (const { x, z, yaw } of o.places) {
      world.createCollider(RAPIER.ColliderDesc.cuboid(o.def.size.x / 2, 2, o.def.size.z / 2).setTranslation(x, 2, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setCollisionGroups(collision.solid));
    }
    world.step();
    const { radius, halfHeight } = tuning.player, buster = new RAPIER.Capsule(halfHeight, radius), upright = { x: 0, y: 0, z: 0, w: 1 };
    let far = 0;
    for (const object of objects) for (let side = 0; side < 6; side++) {
      const a = side * 1.05, coins = new LooseCoins(scene, materials, new Emitter(), objects, plan.toys.trampolines);
      const at = object.nearestPoint(object.spot.x - Math.cos(a) * 9, object.spot.z - Math.sin(a) * 9);
      coins.drop(object, { x: at.x, z: at.z, dirX: Math.cos(a), dirZ: Math.sin(a) });
      expect(coins.places.length, object.def.kind).toBe(worth[object.def.kind] + (object.def.treasure?.length ?? 0));
      for (const { x, z } of coins.places) {
        const inTheWay = world.intersectionWithShape({ x, y: radius + halfHeight + 0.05, z }, upright, buster, undefined, collision.player);
        expect(inTheWay, `${object.def.kind} at ${object.spot.x}, ${object.spot.z}: coin at ${x}, ${z}`).toBeNull();
        far = Math.max(far, Math.hypot(x - at.x, z - at.z));
      }
    }
    expect(far).toBeLessThan(8);
  });

  it('land in the same places on every iPad, although the others get rounded numbers', () => {
    const { objects } = setUp({ at: [-8, -8], things: plan.objects.map(({ def, spots }) => ({ def, spots: [...spots] })) }) as { objects: Destructible[] };
    const lie = (round: (v: number) => number) => {
      const coins = new LooseCoins(new THREE.Scene(), materials, new Emitter(), objects, plan.toys.trampolines);
      const hit: Pick<Hit, 'x' | 'z' | 'dirX' | 'dirZ'> = { x: round(1.23456), z: round(-2.34567), dirX: round(0.6123456), dirZ: round(0.7905678) };
      coins.drop(objects.find((o) => o.def.kind === 'house')!, hit);
      return coins.places.map(({ x, z }) => [x, z]);
    };
    expect(lie((v) => v)).toEqual(lie((v) => Math.round(v * 1000) / 1000));
  });

  it('are worth more the bigger the thing', () => {
    expect(worth.lighthouse).toBeGreaterThan(worth.house);
    expect(worth.house).toBeGreaterThan(worth.car);
    expect(worth.car).toBeGreaterThan(worth.fence);
    expect(Math.min(...Object.values(worth))).toBe(1);
  });

  it('are added up, and a new round begins without any', () => {
    const { earn, hear, clear } = useScore.getState();
    earn(5); earn(1); hear('b', 3); hear('b', 4);
    expect(useScore.getState()).toMatchObject({ mine: 6, theirs: { b: 4 } });
    clear();
    expect(useScore.getState()).toMatchObject({ mine: 0, theirs: {} });
  });
});
