import { beforeAll, expect, it } from 'vitest';
import { createCarDef } from '../src/destruction/defs/car';
import { initPhysics } from '../src/physics/world';
import { setUp } from './stage';

const SPOTS = [{ x: 1.7, z: 1.2, yaw: -2.6 }, { x: -3.4, z: 1.6, yaw: -0.5 }];

/** Test files run side by side but the tests in them do not, so the 500 cars are shared out among four files. */
export function smashCars(from: number, to: number): void {
  beforeAll(initPhysics);
  it(`smashed cars leave nothing behind (${from + 1}-${to} of 500)`, () => {
    const { scene, world, fragments, player, objects } = setUp({ at: [-12, 0], things: [{ def: createCarDef(), spots: SPOTS }] }), car = objects[0]!;
    const everything = () => { let n = 0; scene.traverse(() => n++); return { bodies: world.bodies.len(), colliders: world.colliders.len(), objects: n }; };
    const before = everything();
    for (let i = from; i < to; i++) {
      const dirX = Math.cos(i), dirZ = Math.sin(i);
      car.hit({ x: car.spot.x - dirX * 0.5, z: car.spot.z - dirZ * 0.5, dirX, dirZ, power: 2, source: 'fist' });
      for (let k = 0; k < 480 && car.state !== 'whole'; k++) { world.step(); fragments.step(player); car.step(player.position); }
      expect(car.state).toBe('whole');
    }
    expect(car.timesDestroyed).toBe(to - from);
    expect(everything()).toEqual(before);
  }, 60_000);
}
