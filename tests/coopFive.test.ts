import { beforeAll, describe, expect, it, vi } from 'vitest';
import { initPhysics } from '../src/physics/world';
import { dice, Group, strike } from './group';

/** Several whole towns at once take their time on the small computers that check every change. */
vi.setConfig({ testTimeout: 60_000 });
beforeAll(initPhysics);

describe('several iPads', () => {
  it.each([5, 88])('stay alike with five players, some of whom come and go (%i)', (seed) => {
    const random = dice(seed), group = new Group(random), towns = ['a', 'b', 'c', 'd', 'e'].map((id, i) => group.town(id, i * 1000));
    group.enter('a'); group.enter('b');
    const busy = (i: number) => {
      if (i % 45 === 0) for (const { input } of towns) { const w = random() * 7; input.move.x = Math.cos(w); input.move.y = Math.sin(w); input.smashHeld = random() < 0.8; }
      if (i % 200 === 0) { const n = Math.floor(random() * towns[0]!.objects.length); for (const t of towns) strike(t.objects[n]!); }
      if (i % 170 === 0) towns[Math.floor(random() * 5)]!.balls[0]!.hit({ x: 0, z: 0, dirX: 1, dirZ: 0, power: 1, source: 'fist' });
    };
    group.run(4, busy);
    group.enter('c'); group.enter('d');
    group.run(4, busy);
    group.enter('e');
    group.run(4, busy);
    group.leave('a'); // the one who led
    group.run(4, busy);
    group.enter('a');
    group.run(5, busy);
    for (const { input } of towns) { input.move.x = input.move.y = 0; input.smashHeld = false; }
    group.run(2);
    const same = () => new Set(towns.map((t) => t.condition())).size === 1;
    for (let i = 0; i < 30 && !same(); i++) group.run(0.1);
    expect(same()).toBe(true);
    for (const t of towns) expect(t.coop.friends.length).toBe(4);
    expect(towns.filter((t) => t.coop.leads).map((t) => t.id)).toEqual(['b']);
    // A ball that is still rolling is a little behind on the other iPads.
    const rolling = () => towns.some((t) => t.balls.some((b) => b.mine && Math.hypot(b.velocity.x, b.velocity.z) > 0.5));
    for (let i = 0; i < 50 && rolling(); i++) group.run(0.1);
    group.run(0.3);
    towns[0]!.balls.forEach((_, i) => {
      expect(towns.filter((t) => t.balls[i]!.mine).length).toBe(1);
      for (const t of towns) expect(t.balls[i]!.position.distanceTo(towns[0]!.balls[i]!.position)).toBeLessThan(0.3);
    });
  });
});
