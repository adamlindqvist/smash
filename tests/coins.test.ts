import { beforeEach, beforeAll, describe, expect, it } from 'vitest';
import { coins } from '../src/config/coins';
import { useScore } from '../src/config/score';
import { initPhysics } from '../src/physics/world';
import { planWorld } from '../src/world/plan';
import { setUp } from './stage';

beforeAll(initPhysics);
const { objects } = planWorld();
beforeEach(() => useScore.getState().clear());

describe('coins', () => {
  const one = (kind: string) => { const { def } = objects.find((o) => o.def.kind === kind)!; return setUp({ at: [-8, -8], things: [{ def, spots: [{ x: 0, z: 0, yaw: 0 }] }] }); };
  const blow = { x: 0, z: -1, dirX: 0, dirZ: 1, power: 1, source: 'fist' as const };

  it('come when something falls apart, not for every blow, and again when it has been rebuilt', () => {
    const { events, objects: [car], run } = one('car'), popped: number[] = [];
    events.on('coins', ({ count }) => popped.push(count));
    for (let round = 1; round <= 2; round++) {
      for (let i = 1; i < car!.def.stages.length; i++) car!.hit(blow);
      expect(popped.length).toBe(round - 1);
      car!.hit(blow);
      car!.hit(blow); // nothing is left to hit
      expect(popped).toEqual(Array(round).fill(coins.car));
      run(12);
      expect(car!.state).toBe('whole');
    }
  });

  it('pop out where the thing stood, never out of the picture', () => {
    for (const kind of ['lighthouse', 'house', 'mushroom']) {
      const { events, objects: [thing] } = one(kind);
      let at = { x: NaN, y: NaN, z: NaN };
      events.on('coins', ({ x, y, z }) => { at = { x, y, z }; });
      thing!.hit({ ...blow, power: 9 });
      expect([at.x, at.z], kind).toEqual([0, 0]);
      expect(at.y, kind).toBeGreaterThan(0.4);
      expect(at.y, kind).toBeLessThan(2.6);
    }
  });

  it('are worth more the bigger the thing', () => {
    expect(coins.lighthouse).toBeGreaterThan(coins.house);
    expect(coins.house).toBeGreaterThan(coins.car);
    expect(coins.car).toBeGreaterThan(coins.fence);
    expect(Math.min(...Object.values(coins))).toBe(1);
  });

  it('are added up, and a new round begins without any', () => {
    const { earn, hear, clear } = useScore.getState();
    earn(5); earn(1); hear('b', 3); hear('b', 4);
    expect(useScore.getState()).toMatchObject({ mine: 6, theirs: { b: 4 } });
    clear();
    expect(useScore.getState()).toMatchObject({ mine: 0, theirs: {} });
  });
});
