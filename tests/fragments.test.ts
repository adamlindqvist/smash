import { beforeAll, expect, it } from 'vitest';
import { tuning } from '../src/config/tuning';
import { initPhysics } from '../src/physics/world';
import { planWorld } from '../src/world/plan';
import { setUp } from './stage';

beforeAll(() => initPhysics());

it('lets the oldest pieces shrink away when there are too many', () => {
  const house = planWorld().objects.find(({ def }) => def.kind === 'house')!, { fragments, objects, run } = setUp({ at: [30, 0], things: [house, { ...house, spots: [{ x: 20, z: 0, yaw: 0 }] }] });
  fragments.limit = 12;
  const smash = (i: number) => { const { x, z } = objects[i]!.spot; objects[i]!.hit({ x, z: z + 1, dirX: 0, dirZ: -1, power: 9, source: 'fist' }); };
  smash(0);
  run(tuning.fragments.shrinkTime + 0.1);
  expect(fragments.activeCount).toBe(12);
  smash(1);
  run(tuning.fragments.shrinkTime + 0.1);
  expect(fragments.activeCount).toBe(12);
  run(8);
  expect(fragments.activeCount).toBeLessThanOrEqual(12);
});
